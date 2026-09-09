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

export const ROP6_DECODE_READY_TIMEOUT_MS = 30000;

const compact = (u8) => (u8 instanceof Uint8Array && (u8.byteOffset !== 0 || u8.byteLength !== u8.buffer.byteLength) ? u8.slice() : u8);

function rebuildError(err) {
  const e = new Error((err && err.message) || 'rop6-decode failed');
  e.name = (err && err.name) || 'Error';
  e.info = (err && err.info) || {};
  return e;
}

export function createRoP6DecodeClient({
  mode = 'auto',
  workerUrl = null,
  WorkerCtor = (typeof Worker === 'function' ? Worker : null),
  readyTimeoutMs = ROP6_DECODE_READY_TIMEOUT_MS,
  coreOpts = {},
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
} = {}) {
  const st = { mode: 'main', reason: null, sent: 0, answered: 0, mainRuns: 0, replayed: 0, lost: 0, readyMs: null, t0: Date.now() };
  let core = null;
  let worker = null;
  let starting = false;
  let readyTimer = 0;
  const queue = []; // [{msg, resolve, reject}] waiting for the worker to be ready
  const inflight = new Map(); // id -> {resolve, reject, msg}
  let seq = 0;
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
  const toMain = (reason) => {
    if (st.mode === 'main' && !starting) return;
    starting = false;
    st.mode = 'main';
    st.reason = reason;
    if (readyTimer) { clearTimer(readyTimer); readyTimer = 0; }
    try { if (worker) worker.terminate(); } catch { /* gone */ }
    worker = null;
    // queued requests were never handed over: replay them in-process
    while (queue.length) {
      const q = queue.shift();
      st.replayed += 1;
      try { q.resolve(runMain(q.msg)); } catch (e) { q.reject(e); }
    }
    // in-flight requests went to a worker that died: their inputs were copies, replay them too
    for (const [id, f] of [...inflight.entries()]) {
      inflight.delete(id);
      st.replayed += 1;
      try { f.resolve(runMain(f.msg)); } catch (e) { f.reject(e); }
    }
    settledResolve(st.mode);
  };
  const send = (msg, resolve, reject) => {
    const transfer = [];
    inflight.set(msg.id, { resolve, reject, msg });
    st.sent += 1;
    try {
      worker.postMessage(msg, transfer);
    } catch (e) {
      inflight.delete(msg.id);
      toMain(`post:${e && e.name}`);
      try { resolve(runMain(msg)); } catch (e2) { reject(e2); }
    }
  };

  if (mode !== 'main' && WorkerCtor && workerUrl) {
    try {
      worker = new WorkerCtor(workerUrl, { type: 'module', name: 'rop6-decode' });
      starting = true;
      st.mode = 'starting';
      worker.onmessage = (ev) => {
        const m = ev.data || {};
        if (m.ready) {
          if (!starting) return;
          starting = false;
          st.mode = 'worker';
          st.readyMs = Date.now() - st.t0;
          if (readyTimer) { clearTimer(readyTimer); readyTimer = 0; }
          while (queue.length) { const q = queue.shift(); send(q.msg, q.resolve, q.reject); }
          settledResolve(st.mode);
          return;
        }
        const f = inflight.get(m.id);
        if (!f) return;
        inflight.delete(m.id);
        st.answered += 1;
        if (m.ok) f.resolve(m); else f.reject(rebuildError(m.error));
      };
      worker.onerror = (ev) => {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        toMain(`error:${String((ev && ev.message) || 'worker failed').slice(0, 80)}`);
      };
      worker.onmessageerror = () => toMain('messageerror');
      readyTimer = setTimer(() => { if (starting) toMain('ready-timeout'); }, readyTimeoutMs);
    } catch (e) {
      worker = null;
      starting = false;
      st.mode = 'main';
      st.reason = `construct:${(e && e.name) || 'Error'}`;
      settledResolve(st.mode);
    }
  } else {
    st.reason = mode === 'main' ? 'forced' : (!WorkerCtor ? 'no-worker' : 'no-url');
    settledResolve(st.mode);
  }

  function request(op, body) {
    seq += 1;
    const msg = { id: seq, op, ...body };
    if (st.mode === 'worker' && worker) return new Promise((resolve, reject) => send(msg, resolve, reject));
    if (starting) return new Promise((resolve, reject) => queue.push({ msg, resolve, reject }));
    try { return Promise.resolve(runMain(msg)); } catch (e) { return Promise.reject(e); }
  }

  return {
    /** Decode one container child span (kept resident under `key`); `want` also returns its bytes. */
    child: (key, name, span, { want = false } = {}) => request('child', { key, name, span: compact(span), want }),
    /** One image's RGBA out of a resident child. */
    image: (key, { info, offset, byteLength, atlasBit12 = false }) => request('image', { key, info, offset, byteLength, atlasBit12 }),
    /** LZMA-alone payloads (xlsx leaves, script chunks): [{key, bytes}] -> [{key, out}]. */
    alone: (items) => request('alone', { items: items.map((it) => ({ key: it.key, bytes: compact(it.bytes) })) }).then((m) => m.items),
    drop: (key = null) => request('drop', { key }),
    remoteStats: () => request('stats', {}).then((m) => m.stats),
    settled: () => settled,
    mode: () => st.mode,
    stats: () => ({ ...st, queued: queue.length, inflight: inflight.size }),
    /** Oracle string: `<mode>[:<reason>]:s<sent>/a<answered>/m<mainRuns>/r<replayed>`. */
    describe: () => `${st.mode}${st.reason ? `:${st.reason}` : ''}:s${st.sent}/a${st.answered}/m${st.mainRuns}/r${st.replayed}`,
    terminate: () => { try { if (worker) worker.terminate(); } catch { /* gone */ } worker = null; },
  };
}

let pageDecoder = null;

/** The page's ONE decode client (a re-entered pack-6 boot reuses the worker instead of starting another). */
export function rop6Ph2PageDecoder(opts = {}) {
  if (!pageDecoder) pageDecoder = createRoP6DecodeClient(opts);
  return pageDecoder;
}
