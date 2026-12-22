/**
 * [p6-PH2] PH-05: the main-thread side of the decode worker. One client per
 * page (the pack-6 host creates it once). `mode`:
 *  - 'auto'  : a module Worker (./decode-worker.js) when `Worker` exists and
 *              the module loads; otherwise — or if it fails before it said
 *              ready — the SAME core runs in-process on the main thread
 *              (the pre-PH2 behaviour, synchronous decode),
 *  - 'main'  : always in-process (`?rop6decode=main`, node tests).
 * Requests made while the worker is starting are QUEUED, not sent, so a
 * worker that never becomes ready loses nothing: the queue replays on the
 * main-thread core. Inputs are always sent as compact copies (a subarray's
 * whole backing buffer would otherwise be cloned), so the caller keeps its
 * bytes; outputs (decoded data, RGBA) come back transferred. `coreOpts`
 * `budgetBytes` is split evenly over the pool slots and delivered to each
 * worker (URL parameter + init message on ready, ./decode-worker.js); the
 * in-process fallback core keeps the full total.
 * `stats()` / `describe()` publish what happened (rop6Ph2Decode oracle).
 *
 * The client state lives in one explicit `d` object so the pool/main/client
 * lanes below stay small module functions (the createRop6AssetsHost pattern).
 */
import { createRoP6DecodeCore } from './decode-core.js';
import { PackError } from '../../../platform/primitives/errors.js';

export const ROP6_DECODE_READY_TIMEOUT_MS = 30000;
export const ROP6_DECODE_MAX_WORKERS = 2;

const compact = (u8) => (u8 instanceof Uint8Array && (u8.byteOffset !== 0 || u8.byteLength !== u8.buffer.byteLength) ? u8.slice() : u8);

function resolveWorkerCount(workers) {
  if (workers === 'auto') {
    const hc = typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency) : 0;
    return Number.isFinite(hc) && hc >= 4 ? ROP6_DECODE_MAX_WORKERS : 1;
  }
  const n = Number(workers);
  if (!Number.isFinite(n) || n <= 1) return 1;
  return Math.min(ROP6_DECODE_MAX_WORKERS, Math.floor(n));
}

function hashSlot(key, count) {
  if (count <= 1 || key == null) return 0;
  const s = String(key);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h % count;
}

function rebuildError(err) {
  if (err && typeof err.code === 'string' && err.code) {
    return new PackError(err.code, err.message || 'rop6-decode failed', {
      info: (err && err.info) || {},
      detail: (err && err.info) || null,
    });
  }
  const e = new Error((err && err.message) || 'rop6-decode failed');
  e.name = (err && err.name) || 'Error';
  e.info = (err && err.info) || {};
  return e;
}

function terminatedError() {
  const e = new Error('rop6-decode-terminated: decode client was terminated');
  e.name = 'Rop6DecodeTerminated';
  e.info = {};
  return e;
}

/**
 * The per-worker share of `coreOpts.budgetBytes`: the total budget is split
 * evenly across the worker pool (each slot's decoded-child cache gets its
 * own slice, so poolSize workers never hold poolSize * total). Null when the
 * caller gave no usable total — the core then keeps its default budget.
 * @param {any} coreOpts @param {number} count @returns {number | null}
 */
function splitCoreBudgetBytes(coreOpts, count) {
  const total = coreOpts && typeof coreOpts === 'object' ? Number(coreOpts.budgetBytes) : NaN;
  if (!Number.isFinite(total) || total <= 0) return null;
  const slots = Math.max(1, Math.floor(Number(count) || 1));
  return Math.max(1, Math.floor(total / slots));
}

/**
 * The worker URL carrying its budget slice as `?budgetBytes=…` (the worker
 * reads it at startup). A URL instance stays a URL; anything else keeps its
 * original form with the parameter appended.
 * @param {any} workerUrl @param {number | null} budgetBytes
 */
function workerUrlWithBudget(workerUrl, budgetBytes) {
  if (!workerUrl || budgetBytes == null) return workerUrl;
  if (typeof URL !== 'undefined' && workerUrl instanceof URL) {
    const u = new URL(workerUrl.href);
    u.searchParams.set('budgetBytes', String(budgetBytes));
    return u;
  }
  const s = String(workerUrl);
  return s.includes('?') ? `${s}&budgetBytes=${budgetBytes}` : `${s}?budgetBytes=${budgetBytes}`;
}

/** @param {any} d */
function decodeMainCore(d) {
  if (!d.core) d.core = createRoP6DecodeCore(d.coreOpts);
  return d.core;
}

/** @param {any} d @param {any} msg */
function decodeRunMain(d, msg) {
  d.st.mainRuns += 1;
  const { message } = decodeMainCore(d).handle(msg);
  if (!message.ok) throw rebuildError(message.error);
  return message;
}

/** @param {any} d */
function decodeKillPool(d) {
  for (const entry of d.pool) {
    try { entry.worker.terminate(); } catch { /* expected: the worker is already gone */ }
  }
  d.pool.length = 0;
  d.st.workers = 0;
}

/** @param {any} d @param {any} reason */
function decodeToMain(d, reason) {
  if (d.terminated || (d.st.mode === 'main' && !d.starting)) return;
  d.starting = false;
  d.st.mode = 'main';
  d.st.reason = reason;
  if (d.readyTimer) { d.clearTimer(d.readyTimer); d.readyTimer = 0; }
  decodeKillPool(d);
  // queued requests were never handed over: replay them in-process
  while (d.queue.length) {
    const q = d.queue.shift();
    d.st.replayed += 1;
    try { q.resolve(decodeRunMain(d, q.msg)); } catch (e) { q.reject(e); }
  }
  // in-flight requests went to a worker that died: SAFE Transferable rule keeps
  // their input buffers non-detached, so every request replays cleanly in-process.
  for (const [id, f] of [...d.inflight.entries()]) {
    d.inflight.delete(id);
    d.st.replayed += 1;
    try { f.resolve(decodeRunMain(d, f.msg)); } catch (e) { f.reject(e); }
  }
  d.settledResolve(d.st.mode);
}

/** @param {any} d @param {any} slotIdx @param {any} msg @param {any} resolve @param {any} reject */
function decodeSendToSlot(d, slotIdx, msg, resolve, reject) {
  const entry = d.pool[slotIdx] || d.pool[0];
  if (!entry) {
    decodeToMain(d, 'no-worker');
    try { resolve(decodeRunMain(d, msg)); } catch (e2) { reject(e2); }
    return;
  }
  // SAFE Transferable rule: NEVER transfer/detach caller input buffers (e.g. rec.spans)
  // so toMain() crash replay always has intact bytes.
  const transfer = [];
  d.inflight.set(msg.id, { resolve, reject, msg, slot: entry.index });
  d.st.sent += 1;
  try {
    entry.worker.postMessage(msg, transfer);
  } catch (e) {
    d.inflight.delete(msg.id);
    decodeToMain(d, `post:${e && e.name}`);
    try { resolve(decodeRunMain(d, msg)); } catch (e2) { reject(e2); }
  }
}

// Hand every slot its budget slice before any queued request is flushed.
// Id 0 is outside the request sequence (seq starts at 1), so the ack is
// never mistaken for a request answer; it is also not counted as sent.
/** @param {any} d */
function decodeSendInitToPool(d) {
  if (d.workerBudgetBytes == null) return;
  for (const entry of d.pool) {
    try {
      entry.worker.postMessage({ id: 0, op: 'init', coreOpts: { budgetBytes: d.workerBudgetBytes } }, []);
    } catch { /* expected: the slot's own error path owns a dead worker */ }
  }
}

/** @param {any} d @param {any} WorkerCtor @param {any} workerUrl */
function decodeStartPool(d, WorkerCtor, workerUrl) {
  try {
    for (let i = 0; i < d.poolSize; i += 1) {
      const w = new WorkerCtor(workerUrlWithBudget(workerUrl, d.workerBudgetBytes), { type: 'module', name: i === 0 ? 'rop6-decode' : `rop6-decode-${i}` });
      const entry = { worker: w, ready: false, index: i };
      d.pool.push(entry);
      w.onmessage = (ev) => {
        if (d.terminated) return;
        const m = ev.data || {};
        if (m.ready) {
          if (entry.ready) return;
          entry.ready = true;
          if (d.starting && d.pool.every((p) => p.ready)) {
            d.starting = false;
            d.st.mode = 'worker';
            d.st.workers = d.pool.length;
            d.st.readyMs = Date.now() - d.st.t0;
            if (d.readyTimer) { d.clearTimer(d.readyTimer); d.readyTimer = 0; }
            decodeSendInitToPool(d);
            while (d.queue.length) {
              const q = d.queue.shift();
              decodeSendToSlot(d, q.slot, q.msg, q.resolve, q.reject);
            }
            d.settledResolve(d.st.mode);
          }
          return;
        }
        const f = d.inflight.get(m.id);
        if (!f) return;
        d.inflight.delete(m.id);
        d.st.answered += 1;
        if (m.ok) f.resolve(m); else f.reject(rebuildError(m.error));
      };
      w.onerror = (ev) => {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        decodeToMain(d, `error:${String((ev && ev.message) || 'worker failed').slice(0, 80)}`);
      };
      w.onmessageerror = () => decodeToMain(d, 'messageerror');
    }
    d.starting = true;
    d.st.mode = 'starting';
    d.readyTimer = d.setTimer(() => { if (d.starting) decodeToMain(d, 'ready-timeout'); }, d.readyTimeoutMs);
  } catch (e) {
    decodeKillPool(d);
    d.starting = false;
    d.st.mode = 'main';
    d.st.reason = `construct:${(e && e.name) || 'Error'}`;
    d.settledResolve(d.st.mode);
  }
}

/** @param {any} d @param {any} slot @param {any} op @param {any} body */
function decodeRequestSlot(d, slot, op, body) {
  if (d.terminated) return Promise.reject(terminatedError());
  d.seq += 1;
  const msg = { id: d.seq, op, ...body };
  if (d.st.mode === 'worker' && d.pool.length > 0) {
    return new Promise((resolve, reject) => { decodeSendToSlot(d, slot, msg, resolve, reject); });
  }
  if (d.starting) {
    return new Promise((resolve, reject) => { d.queue.push({ msg, slot, resolve, reject }); });
  }
  try { return Promise.resolve(decodeRunMain(d, msg)); } catch (e) { return Promise.reject(e); }
}

/** @param {any} d @param {any} op @param {any} body @param {any} key */
function decodeRequest(d, op, body, key = null) {
  const count = d.pool.length || d.poolSize;
  const slot = key !== null ? hashSlot(key, count) : ((d.rr++) % Math.max(1, count));
  return decodeRequestSlot(d, slot, op, body);
}

/** @param {any} d */
function decodeActiveWorkers(d) {
  return (d.st.mode === 'worker' || d.starting) ? d.pool.length : 1;
}

/** @param {any} d @param {any} items */
function decodeAlone(d, items) {
  const packed = items.map((it) => ({ key: it.key, bytes: compact(it.bytes) }));
  const activeWorkers = decodeActiveWorkers(d);
  if (activeWorkers > 1 && packed.length >= 2) {
    const chunkSize = Math.ceil(packed.length / activeWorkers);
    const parts = [];
    for (let i = 0; i < activeWorkers; i += 1) {
      const slice = packed.slice(i * chunkSize, (i + 1) * chunkSize);
      if (slice.length > 0) {
        parts.push(decodeRequestSlot(d, i, 'alone', { items: slice }).then((m) => m.items));
      }
    }
    return Promise.all(parts).then((groups) => groups.flat());
  }
  return decodeRequest(d, 'alone', { items: packed }).then((m) => m.items);
}

/** @param {any} d @param {any} key */
function decodeDrop(d, key) {
  const activeWorkers = decodeActiveWorkers(d);
  if (activeWorkers > 1) {
    return Promise.all(
      Array.from({ length: activeWorkers }, (_, i) => decodeRequestSlot(d, i, 'drop', { key })),
    ).then((res) => ({
      id: res[res.length - 1]?.id ?? 0,
      ok: true,
      dropped: res.reduce((acc, r) => acc + (r?.dropped || 0), 0),
    }));
  }
  return decodeRequest(d, 'drop', { key });
}

/** @param {any} d */
function decodeRemoteStats(d) {
  const activeWorkers = decodeActiveWorkers(d);
  if (activeWorkers > 1) {
    return Promise.all(
      Array.from({ length: activeWorkers }, (_, i) => decodeRequestSlot(d, i, 'stats', {}).then((m) => m.stats)),
    ).then((list) => list.reduce((acc, one) => ({
      child: acc.child + (one.child || 0),
      image: acc.image + (one.image || 0),
      alone: acc.alone + (one.alone || 0),
      evictions: acc.evictions + (one.evictions || 0),
      decodeMs: acc.decodeMs + (one.decodeMs || 0),
      held: acc.held + (one.held || 0),
      resident: acc.resident + (one.resident || 0),
      workers: activeWorkers,
    }), { child: 0, image: 0, alone: 0, evictions: 0, decodeMs: 0, held: 0, resident: 0, workers: activeWorkers }));
  }
  return decodeRequest(d, 'stats', {}).then((m) => m.stats);
}

/** @param {any} d */
function decodeTerminate(d) {
  if (d.terminated) return;
  d.terminated = true;
  d.starting = false;
  if (d.readyTimer) { d.clearTimer(d.readyTimer); d.readyTimer = 0; }
  decodeKillPool(d);
  if (d.core) {
    try { d.core.handle({ id: 0, op: 'drop', key: null }); } catch { /* expected: the drop is best-effort */ }
    d.core = null;
  }
  d.st.mode = 'terminated';
  d.st.reason = 'terminated';
  const err = terminatedError();
  while (d.queue.length) {
    const q = d.queue.shift();
    d.st.lost += 1;
    q.reject(err);
  }
  for (const [id, f] of [...d.inflight.entries()]) {
    d.inflight.delete(id);
    d.st.lost += 1;
    f.reject(err);
  }
  if (typeof d.onTerminate === 'function') {
    try { d.onTerminate(d.client); } catch { /* expected: the terminate hook is best-effort */ }
  }
  d.settledResolve(d.st.mode);
}

/** @param {any} d */
function buildDecodeClient(d) {
  return {
    /** Decode one container child span (kept resident under `key`); `want` also returns its bytes. */
    child: (key, name, span, { want = false } = {}) => decodeRequest(d, 'child', { key, name, span: compact(span), want }, key),
    /** One image's RGBA out of a resident child (pinned to the same worker slot as `child(key)`). */
    image: (key, { info, offset, byteLength, atlasBit12 = false }) => decodeRequest(d, 'image', { key, info, offset, byteLength, atlasBit12 }, key),
    /** Image retry with a compact span copy for restoring a missing child. */
    restoreImage: (key, name, span, { info, offset, byteLength, atlasBit12 = false }) =>
      decodeRequest(d, 'image', { key, name, span: compact(span), info, offset, byteLength, atlasBit12 }, key),
    /** LZMA-alone payloads (xlsx leaves, script chunks): [{key, bytes}] -> [{key, out}]. */
    alone: (items) => decodeAlone(d, items),
    drop: (key = null) => decodeDrop(d, key),
    remoteStats: () => decodeRemoteStats(d),
    settled: () => d.settled,
    mode: () => d.st.mode,
    stats: () => ({ ...d.st, queued: d.queue.length, inflight: d.inflight.size }),
    /** Oracle string: `<mode>[:<reason>]:s<sent>/a<answered>/m<mainRuns>/r<replayed>`. */
    describe: () => `${d.st.mode}${d.st.reason ? `:${d.st.reason}` : ''}:s${d.st.sent}/a${d.st.answered}/m${d.st.mainRuns}/r${d.st.replayed}`,
    terminate: () => decodeTerminate(d),
  };
}

export function createRoP6DecodeClient({
  mode = 'auto',
  workerUrl = null,
  WorkerCtor = (typeof Worker === 'function' ? Worker : null),
  workers = 1,
  readyTimeoutMs = ROP6_DECODE_READY_TIMEOUT_MS,
  coreOpts = {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
  onTerminate = null,
} = {}) {
  const poolSize = resolveWorkerCount(workers);
  // Each worker slot gets an even slice of the caller's total decode budget;
  // the in-process fallback core keeps the full total (it replaces the whole
  // pool). The slice reaches a worker via its URL (startup) and via the init
  // message posted on ready (./decode-worker.js), never just the main core.
  const d = {
    coreOpts,
    poolSize,
    workerBudgetBytes: splitCoreBudgetBytes(coreOpts, poolSize),
    readyTimeoutMs,
    setTimer,
    clearTimer,
    onTerminate,
    st: { mode: 'main', reason: null, workers: 0, sent: 0, answered: 0, mainRuns: 0, replayed: 0, lost: 0, readyMs: null, t0: Date.now() },
    core: null,
    pool: [],
    starting: false,
    terminated: false,
    readyTimer: 0,
    queue: [],
    inflight: new Map(),
    seq: 0,
    rr: 0,
    client: null,
    settledResolve: null,
    settled: null,
  };
  d.settled = new Promise((r) => { d.settledResolve = r; });
  if (mode !== 'main' && WorkerCtor && workerUrl) {
    decodeStartPool(d, WorkerCtor, workerUrl);
  } else {
    d.st.reason = mode === 'main' ? 'forced' : (!WorkerCtor ? 'no-worker' : 'no-url');
    d.settledResolve(d.st.mode);
  }
  d.client = buildDecodeClient(d);
  return d.client;
}

let pageDecoder = null;

/** The page's ONE decode client (a re-entered pack-6 boot reuses the worker instead of starting another). */
export function rop6Ph2PageDecoder(opts = {}) {
  if (!pageDecoder || pageDecoder.mode() === 'terminated') {
    pageDecoder = createRoP6DecodeClient({
      ...opts,
      onTerminate: (c) => {
        if (pageDecoder === c) pageDecoder = null;
        if (typeof opts.onTerminate === 'function') opts.onTerminate(c);
      },
    });
  }
  return pageDecoder;
}
