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
 * bytes; outputs (decoded data, RGBA) come back transferred.
 * `stats()` / `describe()` publish what happened (rop6Ph2Decode oracle).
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
  const st = { mode: 'main', reason: null, workers: 0, sent: 0, answered: 0, mainRuns: 0, replayed: 0, lost: 0, readyMs: null, t0: Date.now() };
  let core = null;
  const pool = []; // Array<{ worker, ready, index }>
  let starting = false;
  let terminated = false;
  let readyTimer = 0;
  const queue = []; // [{msg, slot, resolve, reject}] waiting for the worker pool to be ready
  const inflight = new Map(); // id -> {resolve, reject, msg, slot}
  let seq = 0;
  let rr = 0;
  let settledResolve;
  const settled = new Promise((r) => { settledResolve = r; });

  const mainCore = () => {
    if (!core) core = createRoP6DecodeCore(coreOpts);
    return core;
  };
  const runMain = (msg) => {
    st.mainRuns += 1;
    const { message } = mainCore().handle(msg);
    if (!message.ok) throw rebuildError(message.error);
    return message;
  };
  const killPool = () => {
    for (const entry of pool) {
      try { entry.worker.terminate(); } catch { /* gone */ }
    }
    pool.length = 0;
    st.workers = 0;
  };
  const toMain = (reason) => {
    if (terminated || (st.mode === 'main' && !starting)) return;
    starting = false;
    st.mode = 'main';
    st.reason = reason;
    if (readyTimer) { clearTimer(readyTimer); readyTimer = 0; }
    killPool();
    // queued requests were never handed over: replay them in-process
    while (queue.length) {
      const q = queue.shift();
      st.replayed += 1;
      try { q.resolve(runMain(q.msg)); } catch (e) { q.reject(e); }
    }
    // in-flight requests went to a worker that died: SAFE Transferable rule keeps
    // their input buffers non-detached, so every request replays cleanly in-process.
    for (const [id, f] of [...inflight.entries()]) {
      inflight.delete(id);
      st.replayed += 1;
      try { f.resolve(runMain(f.msg)); } catch (e) { f.reject(e); }
    }
    settledResolve(st.mode);
  };
  const sendToSlot = (slotIdx, msg, resolve, reject) => {
    const entry = pool[slotIdx] || pool[0];
    if (!entry) {
      toMain('no-worker');
      try { resolve(runMain(msg)); } catch (e2) { reject(e2); }
      return;
    }
    // SAFE Transferable rule: NEVER transfer/detach caller input buffers (e.g. rec.spans)
    // so toMain() crash replay always has intact bytes.
    const transfer = [];
    inflight.set(msg.id, { resolve, reject, msg, slot: entry.index });
    st.sent += 1;
    try {
      entry.worker.postMessage(msg, transfer);
    } catch (e) {
      inflight.delete(msg.id);
      toMain(`post:${e && e.name}`);
      try { resolve(runMain(msg)); } catch (e2) { reject(e2); }
    }
  };

  if (mode !== 'main' && WorkerCtor && workerUrl) {
    try {
      for (let i = 0; i < poolSize; i += 1) {
        const w = new WorkerCtor(workerUrl, { type: 'module', name: i === 0 ? 'rop6-decode' : `rop6-decode-${i}` });
        const entry = { worker: w, ready: false, index: i };
        pool.push(entry);
        w.onmessage = (ev) => {
          if (terminated) return;
          const m = ev.data || {};
          if (m.ready) {
            if (entry.ready) return;
            entry.ready = true;
            if (starting && pool.every((p) => p.ready)) {
              starting = false;
              st.mode = 'worker';
              st.workers = pool.length;
              st.readyMs = Date.now() - st.t0;
              if (readyTimer) { clearTimer(readyTimer); readyTimer = 0; }
              while (queue.length) {
                const q = queue.shift();
                sendToSlot(q.slot, q.msg, q.resolve, q.reject);
              }
              settledResolve(st.mode);
            }
            return;
          }
          const f = inflight.get(m.id);
          if (!f) return;
          inflight.delete(m.id);
          st.answered += 1;
          if (m.ok) f.resolve(m); else f.reject(rebuildError(m.error));
        };
        w.onerror = (ev) => {
          if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          toMain(`error:${String((ev && ev.message) || 'worker failed').slice(0, 80)}`);
        };
        w.onmessageerror = () => toMain('messageerror');
      }
      starting = true;
      st.mode = 'starting';
      readyTimer = setTimer(() => { if (starting) toMain('ready-timeout'); }, readyTimeoutMs);
    } catch (e) {
      killPool();
      starting = false;
      st.mode = 'main';
      st.reason = `construct:${(e && e.name) || 'Error'}`;
      settledResolve(st.mode);
    }
  } else {
    st.reason = mode === 'main' ? 'forced' : (!WorkerCtor ? 'no-worker' : 'no-url');
    settledResolve(st.mode);
  }

  function requestSlot(slot, op, body) {
    if (terminated) return Promise.reject(terminatedError());
    seq += 1;
    const msg = { id: seq, op, ...body };
    if (st.mode === 'worker' && pool.length > 0) {
      return new Promise((resolve, reject) => sendToSlot(slot, msg, resolve, reject));
    }
    if (starting) {
      return new Promise((resolve, reject) => queue.push({ msg, slot, resolve, reject }));
    }
    try { return Promise.resolve(runMain(msg)); } catch (e) { return Promise.reject(e); }
  }

  function request(op, body, key = null) {
    const count = pool.length || poolSize;
    const slot = key !== null ? hashSlot(key, count) : ((rr++) % Math.max(1, count));
    return requestSlot(slot, op, body);
  }

  const client = {
    /** Decode one container child span (kept resident under `key`); `want` also returns its bytes. */
    child: (key, name, span, { want = false } = {}) => request('child', { key, name, span: compact(span), want }, key),
    /** One image's RGBA out of a resident child (pinned to the same worker slot as `child(key)`). */
    image: (key, { info, offset, byteLength, atlasBit12 = false }) => request('image', { key, info, offset, byteLength, atlasBit12 }, key),
    /** LZMA-alone payloads (xlsx leaves, script chunks): [{key, bytes}] -> [{key, out}]. */
    alone: (items) => {
      const packed = items.map((it) => ({ key: it.key, bytes: compact(it.bytes) }));
      const activeWorkers = (st.mode === 'worker' || starting) ? pool.length : 1;
      if (activeWorkers > 1 && packed.length >= 2) {
        const chunkSize = Math.ceil(packed.length / activeWorkers);
        const parts = [];
        for (let i = 0; i < activeWorkers; i += 1) {
          const slice = packed.slice(i * chunkSize, (i + 1) * chunkSize);
          if (slice.length > 0) {
            parts.push(requestSlot(i, 'alone', { items: slice }).then((m) => m.items));
          }
        }
        return Promise.all(parts).then((groups) => groups.flat());
      }
      return request('alone', { items: packed }).then((m) => m.items);
    },
    drop: (key = null) => {
      const activeWorkers = (st.mode === 'worker' || starting) ? pool.length : 1;
      if (activeWorkers > 1) {
        return Promise.all(
          Array.from({ length: activeWorkers }, (_, i) => requestSlot(i, 'drop', { key })),
        ).then((res) => ({
          id: res[res.length - 1]?.id ?? 0,
          ok: true,
          dropped: res.reduce((acc, r) => acc + (r?.dropped || 0), 0),
        }));
      }
      return request('drop', { key });
    },
    remoteStats: () => {
      const activeWorkers = (st.mode === 'worker' || starting) ? pool.length : 1;
      if (activeWorkers > 1) {
        return Promise.all(
          Array.from({ length: activeWorkers }, (_, i) => requestSlot(i, 'stats', {}).then((m) => m.stats)),
        ).then((list) => list.reduce((acc, s) => ({
          child: acc.child + (s.child || 0),
          image: acc.image + (s.image || 0),
          alone: acc.alone + (s.alone || 0),
          evictions: acc.evictions + (s.evictions || 0),
          decodeMs: acc.decodeMs + (s.decodeMs || 0),
          held: acc.held + (s.held || 0),
          resident: acc.resident + (s.resident || 0),
          workers: activeWorkers,
        }), { child: 0, image: 0, alone: 0, evictions: 0, decodeMs: 0, held: 0, resident: 0, workers: activeWorkers }));
      }
      return request('stats', {}).then((m) => m.stats);
    },
    settled: () => settled,
    mode: () => st.mode,
    stats: () => ({ ...st, queued: queue.length, inflight: inflight.size }),
    /** Oracle string: `<mode>[:<reason>]:s<sent>/a<answered>/m<mainRuns>/r<replayed>`. */
    describe: () => `${st.mode}${st.reason ? `:${st.reason}` : ''}:s${st.sent}/a${st.answered}/m${st.mainRuns}/r${st.replayed}`,
    terminate: () => {
      if (terminated) return;
      terminated = true;
      starting = false;
      if (readyTimer) { clearTimer(readyTimer); readyTimer = 0; }
      killPool();
      if (core) {
        try { core.handle({ id: 0, op: 'drop', key: null }); } catch { /* best-effort */ }
        core = null;
      }
      st.mode = 'terminated';
      st.reason = 'terminated';
      const err = terminatedError();
      while (queue.length) {
        const q = queue.shift();
        st.lost += 1;
        q.reject(err);
      }
      for (const [id, f] of [...inflight.entries()]) {
        inflight.delete(id);
        st.lost += 1;
        f.reject(err);
      }
      if (typeof onTerminate === 'function') {
        try { onTerminate(client); } catch { /* best-effort */ }
      }
      settledResolve(st.mode);
    },
  };
  return client;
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
