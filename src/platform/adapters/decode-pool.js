/**
 * Bounded multi-worker decode pool adapter (`E12`, `PORT_COMPLETION_PLAN` §3.2
 * & §4 Phase 3, `BUG-09` timer/promise cleanup discipline).
 *
 * Safe `Transferable` discipline:
 * - Inputs are compacted/copied if backed by a larger shared buffer, and NEVER
 *   detached from caller-owned `rec.spans` so crash replay (`toMain`) always
 *   succeeds without `DataCloneError` or zeroed buffers.
 * - `terminate()` clears every pending ready timer and rejects every queued and
 *   in-flight promise immediately with a typed `PackError('DECODE_POOL_TERMINATED')`.
 */

import { PackError } from '../primitives/errors.js';

export const DEFAULT_DECODE_READY_TIMEOUT_MS = 30000;

function compactBytes(value) {
  if (!(value instanceof Uint8Array)) return value;
  if (value.byteOffset === 0 && value.byteLength === value.buffer.byteLength) return value;
  return value.slice();
}

function rebuildError(err) {
  return new PackError(
    err?.code || 'DECODE_FAILED',
    err?.message || 'decode worker failed',
    { detail: err?.info ?? err?.detail ?? null },
  );
}

class DecodePoolRuntime {
  constructor({
    mode,
    maxWorkers,
    workerUrl,
    WorkerCtor,
    fallbackHandler,
    readyTimeoutMs,
    setTimer,
    clearTimer,
  }) {
    this.poolSize = Math.max(1, Math.min(4, Number.isInteger(maxWorkers) ? maxWorkers : 1));
    this.workerUrl = workerUrl;
    this.WorkerCtor = WorkerCtor;
    this.fallbackHandler = fallbackHandler;
    this.readyTimeoutMs = readyTimeoutMs;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.stats = {
      mode: 'main',
      reason: null,
      sent: 0,
      answered: 0,
      mainRuns: 0,
      replayed: 0,
      lost: 0,
    };
    this.terminated = false;
    this.seq = 0;
    this.nextSlot = 0;
    this.slots = [];
    this.queue = [];

    if (mode !== 'main' && WorkerCtor && workerUrl) {
      this.stats.mode = 'starting';
      for (let i = 0; i < this.poolSize; i += 1) this.spawnSlot(i);
      if (!this.slots.some((s) => s.state === 'starting' || s.state === 'ready')) {
        this.stats.mode = 'main';
      }
    } else {
      this.stats.reason = mode === 'main' ? 'forced' : (!WorkerCtor ? 'no-worker' : 'no-url');
    }
  }

  runMain(msg) {
    if (typeof this.fallbackHandler !== 'function') {
      throw new PackError('DECODE_NO_FALLBACK', 'decode pool has no main-thread fallback handler');
    }
    this.stats.mainRuns += 1;
    const res = this.fallbackHandler(msg);
    if (res && res.ok === false) throw rebuildError(res.error);
    return res;
  }

  replayQueueOnMain() {
    while (this.queue.length > 0) {
      const item = this.queue.shift();
      this.stats.replayed += 1;
      try {
        item.resolve(this.runMain(item.msg));
      } catch (err) {
        item.reject(err);
      }
    }
  }

  dispatchToSlot(slot, item) {
    slot.inflight.set(item.msg.id, item);
    this.stats.sent += 1;
    try {
      // Never transfer caller-owned buffers so crash replay remains intact.
      slot.worker.postMessage(item.msg);
    } catch (err) {
      slot.inflight.delete(item.msg.id);
      this.failSlot(slot, `post:${err?.name ?? 'Error'}`);
      this.stats.replayed += 1;
      try {
        item.resolve(this.runMain(item.msg));
      } catch (err2) {
        item.reject(err2);
      }
    }
  }

  drainQueueToReadySlots() {
    const readySlots = this.slots.filter((s) => s.state === 'ready');
    if (readySlots.length === 0) return;
    while (this.queue.length > 0) {
      const slot = readySlots[this.nextSlot % readySlots.length];
      this.nextSlot = (this.nextSlot + 1) % readySlots.length;
      this.dispatchToSlot(slot, this.queue.shift());
    }
  }

  failSlot(slot, reason) {
    if (this.terminated || slot.state === 'dead') return;
    slot.state = 'dead';
    if (slot.readyTimer) {
      this.clearTimer(slot.readyTimer);
      slot.readyTimer = 0;
    }
    try {
      if (slot.worker) slot.worker.terminate();
    } catch {
      /* expected: worker already terminated */
    }
    slot.worker = null;
    for (const [id, item] of [...slot.inflight.entries()]) {
      slot.inflight.delete(id);
      this.stats.replayed += 1;
      try {
        item.resolve(this.runMain(item.msg));
      } catch (err) {
        item.reject(err);
      }
    }
    const anyAlive = this.slots.some((s) => s.state === 'ready' || s.state === 'starting');
    if (!anyAlive) {
      this.stats.mode = 'main';
      this.stats.reason = reason;
      this.replayQueueOnMain();
    }
  }

  spawnSlot(index) {
    const slot = { index, state: 'starting', worker: null, readyTimer: 0, inflight: new Map() };
    try {
      const worker = new this.WorkerCtor(this.workerUrl, { type: 'module', name: `rop-decode-${index}` });
      slot.worker = worker;
      worker.onmessage = (ev) => this.handleMessage(slot, ev);
      worker.onerror = (ev) => {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        this.failSlot(slot, `error:${String(ev?.message || 'worker failed').slice(0, 80)}`);
      };
      worker.onmessageerror = () => this.failSlot(slot, 'messageerror');
      slot.readyTimer = this.setTimer(() => {
        if (slot.state === 'starting') this.failSlot(slot, 'ready-timeout');
      }, this.readyTimeoutMs);
    } catch (err) {
      slot.state = 'dead';
      this.stats.reason = `construct:${err?.name ?? 'Error'}`;
    }
    this.slots.push(slot);
  }

  handleMessage(slot, ev) {
    if (this.terminated) return;
    const m = ev?.data || {};
    if (m.ready) {
      if (slot.state !== 'starting') return;
      slot.state = 'ready';
      this.stats.mode = 'worker';
      if (slot.readyTimer) {
        this.clearTimer(slot.readyTimer);
        slot.readyTimer = 0;
      }
      this.drainQueueToReadySlots();
      return;
    }
    const pending = slot.inflight.get(m.id);
    if (!pending) return;
    slot.inflight.delete(m.id);
    this.stats.answered += 1;
    if (m.ok === false) pending.reject(rebuildError(m.error));
    else pending.resolve(m);
  }

  submit(op, payload = {}) {
    if (this.terminated) {
      return Promise.reject(new PackError('DECODE_POOL_TERMINATED', 'decode pool was terminated'));
    }
    this.seq += 1;
    const safePayload = {};
    for (const [k, v] of Object.entries(payload)) safePayload[k] = compactBytes(v);
    const msg = { id: this.seq, op, ...safePayload };
    const readySlots = this.slots.filter((s) => s.state === 'ready');
    if (readySlots.length > 0) {
      const slot = readySlots[this.nextSlot % readySlots.length];
      this.nextSlot = (this.nextSlot + 1) % readySlots.length;
      return new Promise((resolve, reject) => {
        this.dispatchToSlot(slot, { msg, resolve, reject });
      });
    }
    if (this.slots.some((s) => s.state === 'starting')) {
      return new Promise((resolve, reject) => {
        this.queue.push({ msg, resolve, reject });
      });
    }
    try {
      return Promise.resolve(this.runMain(msg));
    } catch (err) {
      return Promise.reject(err);
    }
  }

  terminate() {
    if (this.terminated) return;
    this.terminated = true;
    this.stats.mode = 'terminated';
    this.stats.reason = 'terminated';
    const err = new PackError('DECODE_POOL_TERMINATED', 'decode pool was terminated');
    while (this.queue.length > 0) {
      this.stats.lost += 1;
      this.queue.shift().reject(err);
    }
    for (const slot of this.slots) {
      slot.state = 'dead';
      if (slot.readyTimer) {
        this.clearTimer(slot.readyTimer);
        slot.readyTimer = 0;
      }
      try {
        if (slot.worker) slot.worker.terminate();
      } catch {
        /* expected: worker gone */
      }
      slot.worker = null;
      for (const [id, item] of [...slot.inflight.entries()]) {
        slot.inflight.delete(id);
        this.stats.lost += 1;
        item.reject(err);
      }
    }
  }

  snapshot() {
    let inflight = 0;
    for (const slot of this.slots) inflight += slot.inflight.size;
    return Object.freeze({
      ...this.stats,
      queued: this.queue.length,
      inflight,
      poolSize: this.poolSize,
    });
  }
}

/**
 * Create a bounded worker decode pool with transparent main-thread fallback.
 */
export function createDecodePool({
  mode = 'auto',
  maxWorkers = 2,
  workerUrl = null,
  WorkerCtor = (typeof Worker === 'function' ? Worker : null),
  fallbackHandler = null,
  readyTimeoutMs = DEFAULT_DECODE_READY_TIMEOUT_MS,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
} = {}) {
  const pool = new DecodePoolRuntime({
    mode,
    maxWorkers,
    workerUrl,
    WorkerCtor,
    fallbackHandler,
    readyTimeoutMs,
    setTimer,
    clearTimer,
  });
  return Object.freeze({
    submit: (op, payload) => pool.submit(op, payload),
    terminate: () => pool.terminate(),
    mode: () => pool.stats.mode,
    stats: () => pool.snapshot(),
  });
}
