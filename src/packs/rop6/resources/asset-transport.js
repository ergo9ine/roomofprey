/**
 * [p6-PH2] PH-03 / PH-05 / PH-13 (PH1-phone-reality.md §3, §5.3, §9.3):
 * how pack 6 gets its bytes to a phone. Record:
 * .analysis/rop6/audit/PH2-boot-reality.md §4.
 *
 * Measured on master ff152060 (phone profile, 4x CPU): 20.44 MB / 375
 * requests before the title, 115 s (Slow 4G) / 130 s (Fast 3G) to the title;
 * the title container `image46.png` (7,080,441 B) is fetched WHOLE although
 * the title draws only child /3 (2,748,156 B; set 463 -> image46 sub 3 by the
 * image index), and fetched + decoded AGAIN by a second loader for ScreenRate
 * (set 465 -> child /5, 1,598,296 B). Three `createRop6AssetLoader` instances
 * (boot, title hosts, collection) each kept their own container cache.
 *
 * A PROFILE registered for the host's `fetchBytes` transport (by function
 * identity, so every loader built over it — boot.js, the title hosts, the
 * collection screen — shares it without a call-site change) carries:
 *  - `fetchRange`: HTTP Range reads. A container >= `rangeMinBytes` is read
 *    as its HEAD (the 12-byte header + root dir table; <= 56 B in all 199
 *    shipped containers, read as the first 4 KiB) and then only the CHILD
 *    spans a caller decodes. A server that ignores Range (200) hands the
 *    whole file, which is then used as-is. Every byte count is still checked
 *    against the manifest pin (Content-Range total == manifest bytes).
 *  - ONE shared container store (one LRU budget, in-flight joins), so a
 *    container child is fetched and decoded once per page, not per loader.
 *  - `decoder`: the decode client (./decode-client.js): child LZMA + image
 *    RGBA run in a Worker when there is one, in-process otherwise.
 *  - `scheduler`: foreground fetches (what the screen in front of the player
 *    needs) run at once; BACKGROUND work (the boot's deferred script/index,
 *    prefetches) waits for the 'title' milestone and for an idle foreground,
 *    then runs at most `bgConcurrency` at a time, lowest priority number
 *    first.
 * Without a profile `createRop6AssetLoader` is byte-for-byte the pre-PH2
 * loader (`?rop6load=legacy` in the host, every node test).
 */
import {
  parseFttContainer,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  FTT_ATLASFLAG_FORCE_RGBA,
  FTT_HEADER_SIZE,
  FTT_TAG_DIR,
} from '../../../platform/primitives/ftt-container.js';
import { PackError, isPackError } from '../../../platform/primitives/errors.js';
import { rop6FetchManifest } from './slim-manifest.js'; // [p6-PH3] the title's own manifest part (dist bundle only)

/** Containers below this size are read whole (one round trip beats two). */
export const ROP6_PH2_RANGE_MIN_BYTES = 256 * 1024;
/** The head read: header + root dir table (shipped max 56 B; 4 KiB covers 1,020 children). */
export const ROP6_PH2_HEAD_BYTES = 4096;
/** Bytes read past a child span (an engine read may cross the tiled span by align4 + checksum). */
export const ROP6_PH2_SPAN_SLACK = 8;
/** Main-thread budget for compressed container bytes in the shared store. */
export const ROP6_PH2_STORE_BUDGET = 48 * 1024 * 1024;
/** Per-key failure backoff of the Range transport (PH-10 discipline: never a per-frame storm). */
export const ROP6_PH2_BACKOFF = Object.freeze({ baseMs: 500, capMs: 30000 });
/** Default timeout for a Range fetch + body read so a half-open socket never pins scheduler.fg > 0. */
export const ROP6_PH2_RANGE_TIMEOUT_MS = 30000;
/**
 * Adaptive deferral: the boot defers the script + image index behind the title only when the link is
 * SLOW, measured by the 1.75 MB manifest's own fetch (>= this many ms = under about 0.7 MB/s). On a fast
 * link they cost about a second before the title and the first title tap is never held.
 */
export const ROP6_PH2_DEFER_AFTER_MS = 2500;

// ---------------------------------------------------------------------------
// the profile registry (keyed by the host transport function)
// ---------------------------------------------------------------------------

const profiles = new WeakMap();

export function rop6Ph2RegisterProfile(fetchBytes, profile) {
  if (typeof fetchBytes !== 'function') throw new TypeError('rop6Ph2RegisterProfile: fetchBytes must be the host transport function');
  profiles.set(fetchBytes, profile);
  return profile;
}

export function rop6Ph2ProfileOf(fetchBytes) {
  return (typeof fetchBytes === 'function' && profiles.get(fetchBytes)) || null;
}

// ---------------------------------------------------------------------------
// errors (same names as the legacy loader: rop6-asset-<code>)
// ---------------------------------------------------------------------------

function rop6AssetError(kind, message, info) {
  return new PackError(`rop6-asset-${kind}`, `rop6-asset-${kind}: ${message}`, {
    kind,
    info: info || {},
    detail: info ?? null,
    ...(info && Object.hasOwn(info, 'cause') && info.cause !== undefined ? { cause: info.cause } : {}),
  });
}

const isRop6AssetError = (err) => err instanceof PackError && err.code.startsWith('rop6-asset-');

const asU8 = (x, what) => {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  throw rop6AssetError('bad-record', `${what}: not bytes (${String(x && x.constructor && x.constructor.name)})`);
};
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

// ---------------------------------------------------------------------------
// the Range transport (browser fetch)
// ---------------------------------------------------------------------------

/** Parse `bytes a-b/total` (RFC 9110 §14.4). */
export function rop6Ph2ParseContentRange(v) {
  const m = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(String(v || '').trim());
  if (!m) return null;
  return { start: Number(m[1]), end: Number(m[2]) + 1, total: m[3] === '*' ? null : Number(m[3]) };
}

/** @param {any} signal @returns {boolean} */
function signalAborted(signal) {
  try { return !!(signal && signal.aborted); } catch { return false; }
}

/** @param {any} signal @returns {any} the signal's abort reason, or a fresh AbortError */
function abortErrorOf(signal) {
  try {
    const reason = signal && signal.reason;
    if (reason && typeof reason === 'object') return reason;
    if (reason instanceof Error) return reason;
  } catch { /* expected: a hostile reason getter falls through to a fresh AbortError */ }
  return Object.assign(new Error('aborted'), { name: 'AbortError' });
}

/**
 * Forward one external AbortSignal to `onAbort`: fires immediately when the
 * signal is already aborted, otherwise on its (one-shot) `abort` event.
 * @param {any} signal @param {(err: any) => void} onAbort @returns {() => void} detach (removeEventListener)
 */
function linkAbortSignal(signal, onAbort) {
  if (!signal || (typeof signal !== 'object' && typeof signal !== 'function')) return () => {};
  if (signalAborted(signal)) {
    onAbort(abortErrorOf(signal));
    return () => {};
  }
  if (typeof signal.addEventListener !== 'function') return () => {};
  const handler = () => onAbort(abortErrorOf(signal));
  try {
    signal.addEventListener('abort', handler, { once: true });
  } catch {
    return () => {};
  }
  return () => {
    try {
      if (typeof signal.removeEventListener === 'function') signal.removeEventListener('abort', handler);
    } catch { /* expected: forwarding-listener cleanup is best-effort */ }
  };
}

/** @param {any} callOpts @returns {any} a per-call signal from `{signal}` or a bare signal, else null */
function callSignalOf(callOpts) {
  if (!callOpts || (typeof callOpts !== 'object' && typeof callOpts !== 'function')) return null;
  try {
    if (callOpts.signal && typeof callOpts.signal === 'object') return callOpts.signal;
  } catch { return null; }
  return typeof callOpts.addEventListener === 'function' ? callOpts : null;
}

/**
 * One Range read's abort wiring: the external signals (construction +
 * per-call) forwarded onto the request's own AbortController — the signal
 * fetch sees, and the one aborted on timeout — plus the race reject an
 * external abort settles through. `detachAll` removes every forwarding
 * listener (no leak past the read).
 * @param {any} opts {constructionSignal, callSignal, useTimeout}
 */
function setupRangeAbort(opts) {
  const extSignals = [opts.constructionSignal, opts.callSignal].filter((s) => s && (typeof s === 'object' || typeof s === 'function'));
  const ac = (opts.useTimeout || extSignals.length > 0) && typeof AbortController === 'function' ? new AbortController() : null;
  let rejectRace = null;
  const onExternalAbort = (err) => {
    try { if (ac) ac.abort(err); } catch { try { ac?.abort(); } catch { /* expected: aborting the request controller is best-effort */ } }
    if (rejectRace) {
      const reject = rejectRace;
      rejectRace = null;
      reject(err instanceof Error ? err : Object.assign(new Error('aborted'), { name: 'AbortError' }));
    }
  };
  const detachAbortLinks = extSignals.map((extSignal) => linkAbortSignal(extSignal, onExternalAbort));
  return {
    ac,
    extSignals,
    /** @param {any} fn */
    setRaceReject(fn) { rejectRace = fn; },
    clearRaceReject() { rejectRace = null; },
    detachAll() {
      for (const detach of detachAbortLinks) { try { detach(); } catch { /* expected: forwarding-listener cleanup is best-effort */ } }
    },
  };
}

/** @param {any} opts {res, bytes, rel, start, end, st} */
function rangeResultOf(opts) {
  const { res, bytes, rel, start, end, st } = opts;
  if (res.status === 200) {
    st.whole += 1;
    return { bytes, whole: true, total: bytes.length, start: 0, end: bytes.length };
  }
  st.partial += 1;
  const cr = rop6Ph2ParseContentRange(res.headers && res.headers.get('content-range'));
  if (!cr || cr.start !== start || cr.end !== start + bytes.length) {
    throw rop6AssetError('bad-record', `${rel}: 206 with Content-Range '${res.headers && res.headers.get('content-range')}' for [${start},${end}) (${bytes.length} B)`, { rel });
  }
  return { bytes, whole: false, total: cr.total, start: cr.start, end: cr.end };
}

/** @param {any} opts {fetchImpl, readBody, url, init, extSignals} @returns {Promise<{r: any, body: any}>} */
async function rangeFetchWork(opts) {
  for (const extSignal of opts.extSignals) {
    if (signalAborted(extSignal)) throw abortErrorOf(extSignal);
  }
  const r = await opts.fetchImpl(opts.url, opts.init);
  if (r.status !== 206 && r.status !== 200) throw Object.assign(new Error(`HTTP ${r.status}`), { rop6Status: r.status });
  const body = opts.readBody ? await opts.readBody(r) : new Uint8Array(await r.arrayBuffer());
  return { r, body };
}

/**
 * `fetchRange(rel, start, endExclusive, {signal}?)` -> {bytes, whole, total, start, end}.
 * 206 -> the slice (Content-Range checked); 200 -> the whole file (`whole`).
 * A key that failed backs off (no request) for base x 2^(n-1) ms (cap 30 s);
 * an `online` event forgets every backoff. An external `signal` (this
 * transport's construction option, or a per-call one) is forwarded onto the
 * request's AbortController — the signal fetch sees — and raced against the
 * timeout, so an external abort settles the read at once; forwarding
 * listeners are removed when the read settles.
 */
export function createRoP6RangeFetch({
  base,
  fetchImpl = (typeof fetch === 'function' ? fetch.bind(globalThis) : null),
  onBytes = null,
  readBody = null,
  timeoutMs = ROP6_PH2_RANGE_TIMEOUT_MS,
  onFailure = null,
  onSuccess = null,
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
  win = (typeof window !== 'undefined' ? window : null),
  signal = null,
} = {}) {
  // `readBody(response)` -> Uint8Array: a host reader that also counts bytes (e.g. a loading indicator's
  // streaming reader) instead of the plain arrayBuffer() read.
  if (typeof fetchImpl !== 'function') throw new TypeError('createRoP6RangeFetch: fetch is required');
  const backoff = new Map();
  const st = { requests: 0, bytes: 0, partial: 0, whole: 0, failures: 0, backoffRefusals: 0 };
  const onOnline = () => backoff.clear();
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', onOnline, signal ? { signal } : undefined);
  }
  const fr = async (rel, start, end, callOpts = null) => {
    const key = rel;
    const b = backoff.get(key);
    if (b && now() < b.next) {
      st.backoffRefusals += 1;
      throw rop6AssetError('missing', `cannot fetch ${rel}: backing off after ${b.n} failure(s) (retry in ${b.next - now()} ms)`, { rel, backoff: true });
    }
    st.requests += 1;
    let res;
    let rawBytes;
    const useTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0;
    // External signals (the construction `signal`, plus a per-call
    // `{signal}`) are forwarded onto this request's own AbortController —
    // the one handed to fetch and aborted on timeout — so an external abort
    // and a timeout race the same fetch. Without an AbortController the
    // external signal itself goes to fetch.
    const linked = setupRangeAbort({ constructionSignal: signal, callSignal: callSignalOf(callOpts), useTimeout });
    const ac = linked.ac;
    const extSignals = linked.extSignals;
    let timer = 0;
    try {
      const fetchSignal = ac ? ac.signal : (extSignals[0] || undefined);
      const init = fetchSignal
        ? { headers: { Range: `bytes=${start}-${end - 1}` }, signal: fetchSignal }
        : { headers: { Range: `bytes=${start}-${end - 1}` } };
      const work = rangeFetchWork({ fetchImpl, readBody, url: new URL(rel, base).href, init, extSignals });
      let out;
      if (useTimeout || extSignals.length > 0) {
        work.catch(() => {});
        out = await new Promise((resolve, reject) => {
          linked.setRaceReject(reject);
          if (useTimeout) {
            timer = setTimer(() => {
              timer = 0;
              linked.clearRaceReject();
              try { if (ac) ac.abort(); } catch { /* expected: aborting on timeout is best-effort */ }
              reject(Object.assign(new Error(`timeout after ${timeoutMs} ms`), { name: 'TimeoutError' }));
            }, timeoutMs);
          }
          work.then(
            (v) => { linked.clearRaceReject(); resolve(v); },
            (e) => { linked.clearRaceReject(); reject(e); },
          );
        });
      } else {
        out = await work;
      }
      res = out.r;
      rawBytes = out.body;
    } catch (err) {
      st.failures += 1;
      const n = (b ? b.n : 0) + 1;
      backoff.set(key, { n, next: now() + Math.min(ROP6_PH2_BACKOFF.capMs, ROP6_PH2_BACKOFF.baseMs * 2 ** (n - 1)) });
      if (typeof onFailure === 'function') { try { onFailure(rel, err); } catch { /* observer never fails a read */ } }
      throw rop6AssetError('missing', `cannot fetch ${rel} [${start},${end}): ${err && err.message ? err.message : err}`, { rel, cause: err });
    } finally {
      if (timer) { clearTimer(timer); timer = 0; }
      linked.clearRaceReject();
      linked.detachAll();
    }
    const bytes = asU8(rawBytes, rel);
    backoff.delete(key);
    if (typeof onSuccess === 'function') { try { onSuccess(rel); } catch { /* observer never fails a read */ } }
    st.bytes += bytes.length;
    if (onBytes) { try { onBytes(bytes.length, rel); } catch { /* a counter never fails a read */ } }
    return rangeResultOf({ res, bytes, rel, start, end, st });
  };
  fr.stats = () => ({ ...st, backingOff: backoff.size });
  fr.dispose = () => {
    if (win && typeof win.removeEventListener === 'function') {
      try { win.removeEventListener('online', onOnline); } catch { /* best-effort */ }
    }
    backoff.clear();
  };
  return fr;
}

// ---------------------------------------------------------------------------
// the scheduler: foreground now, background after the title, bounded
// ---------------------------------------------------------------------------

export function createRoP6FetchScheduler({
  bgConcurrency = 2,
  fgConcurrency = 6,
  fgTimeoutMs = 0,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
} = {}) {
  const maxFg = Number.isFinite(fgConcurrency) && fgConcurrency > 0 ? Math.floor(fgConcurrency) : 6;
  const maxBg = Number.isFinite(bgConcurrency) && bgConcurrency > 0 ? Math.floor(bgConcurrency) : 2;
  const useFgTimeout = Number.isFinite(fgTimeoutMs) && fgTimeoutMs > 0;
  let fg = 0;
  let bg = 0;
  let seq = 0;
  const fgQueue = [];
  const queue = [];
  let queueDirty = false;
  const reached = new Set();
  const waiters = new Map();
  const st = { fgRuns: 0, fgPeak: 0, bgRuns: 0, bgPeak: 0, order: [] };
  const runWithOptionalTimeout = (fn) => {
    if (!useFgTimeout) return Promise.resolve().then(fn);
    let timer = 0;
    const work = Promise.resolve().then(fn);
    work.catch(() => {});
    return new Promise((resolve, reject) => {
      timer = setTimer(() => {
        timer = 0;
        reject(Object.assign(new Error(`fg fetch timeout after ${fgTimeoutMs} ms`), { name: 'TimeoutError' }));
      }, fgTimeoutMs);
      work.then(
        (v) => { if (timer) { clearTimer(timer); timer = 0; } resolve(v); },
        (e) => { if (timer) { clearTimer(timer); timer = 0; } reject(e); },
      );
    });
  };
  const pump = () => {
    while (fg < maxFg && fgQueue.length) {
      const job = fgQueue.shift();
      fg += 1;
      st.fgRuns += 1;
      st.fgPeak = Math.max(st.fgPeak, fg);
      runWithOptionalTimeout(job.run)
        .then(job.resolve, job.reject)
        .finally(() => { fg -= 1; pump(); });
    }
    if (!reached.has('title')) return;
    if (fg === 0 && fgQueue.length === 0 && bg < maxBg && queue.length) {
      if (queueDirty) {
        queue.sort((a, b) => a.prio - b.prio || a.seq - b.seq);
        queueDirty = false;
      }
      while (fg === 0 && fgQueue.length === 0 && bg < maxBg && queue.length) {
        const job = queue.shift();
        bg += 1;
        st.bgRuns += 1;
        st.bgPeak = Math.max(st.bgPeak, bg);
        if (st.order.length < 64) st.order.push(job.label);
        Promise.resolve()
          .then(job.run)
          .then(job.resolve, job.reject)
          .finally(() => { bg -= 1; pump(); });
      }
    }
  };
  return {
    /** Foreground: runs with bounded concurrency (`DL-01`); holds background work back while in flight. */
    fg(run) {
      if (fg < maxFg && fgQueue.length === 0) {
        fg += 1;
        st.fgRuns += 1;
        st.fgPeak = Math.max(st.fgPeak, fg);
        return runWithOptionalTimeout(run).finally(() => { fg -= 1; pump(); });
      }
      return new Promise((resolve, reject) => {
        fgQueue.push({ run, resolve, reject });
        pump();
      });
    },
    /** Background: queued until 'title' + an idle foreground; lower prio first. */
    bg(run, { prio = 5, label = 'bg' } = {}) {
      return new Promise((resolve, reject) => {
        seq += 1;
        queue.push({ prio, seq, run, resolve, reject, label });
        queueDirty = true;
        pump();
      });
    },
    milestone(name) {
      if (reached.has(name)) return;
      reached.add(name);
      const w = waiters.get(name);
      if (w) { waiters.delete(name); for (const r of w) r(); }
      pump();
    },
    reached: (name) => reached.has(name),
    when(name) {
      if (reached.has(name)) return Promise.resolve();
      return new Promise((r) => { const w = waiters.get(name) || []; w.push(r); waiters.set(name, w); });
    },
    stats: () => ({ ...st, fgInFlight: fg, fgQueued: fgQueue.length, bgInFlight: bg, queued: queue.length, milestones: [...reached] }),
  };
}

// ---------------------------------------------------------------------------
// the shared container store
// ---------------------------------------------------------------------------

/** Read the root dir table out of a container head (header + table). Null = not covered / not a dir. */
export function rop6Ph2ParseHead(head, size) {
  if (head.length < FTT_HEADER_SIZE + 4) return null;
  const type = head[FTT_HEADER_SIZE];
  if (type !== FTT_TAG_DIR) return null;
  const count = head[FTT_HEADER_SIZE + 2] | (head[FTT_HEADER_SIZE + 3] << 8);
  const tableAt = FTT_HEADER_SIZE + 4;
  const base = tableAt + count * 4;
  if (base > head.length || base > size) return null;
  const offsets = [];
  for (let i = 0; i < count; i += 1) offsets.push(u32(head, tableAt + i * 4));
  for (let i = 0; i < count; i += 1) {
    const s = base + offsets[i];
    const e = i + 1 < count ? base + offsets[i + 1] : size;
    if ((i > 0 && offsets[i] < offsets[i - 1]) || s < base || s >= size || e < s || e > size) return null;
  }
  return { count, base, offsets };
}

function findEntry(parsed, path) {
  let target = null;
  const walk = (list) => {
    for (const e of list) {
      if (e.file && e.path === path) target = e;
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  return target;
}

/** Bytes the engine worker reads for one file chunk (decodeFttEntry's rule), from its 12-byte header. */
function readNeedOf(lo, hi) {
  const codec = lo & 0x7f;
  const compSize = lo >>> 8;
  const sum = (lo & 0x80) !== 0 ? 4 : 0;
  if (codec === 0) return hi + sum;
  return (((compSize + 3) & ~3) + sum) >>> 0;
}

/**
 * Whole-container access for the shared container store.
 * @param {any} deps {scheduler, fetchBytes, fetchRange, rangeMinBytes, st, recs, touch, hold, evict}
 * @returns {{fetchWhole: any, adoptWhole: any, container: any}}
 */
function createContainerAccess(deps) {
  const {
    scheduler, fetchBytes, fetchRange, rangeMinBytes,
    st, recs, touch, hold, evict,
  } = deps;

  // DL-02: coalesce concurrent whole-container downloads on the same record.
  const fetchWhole = (rec) => {
    if (rec.pendingWhole) return rec.pendingWhole;
    const p = (async () => {
      const bytes = asU8(await scheduler.fg(() => fetchBytes(rec.rel)), rec.rel);
      st.wholeFetches += 1;
      st.wholeBytes += bytes.length;
      return bytes;
    })();
    rec.pendingWhole = p;
    p.then(
      () => { if (rec.pendingWhole === p) rec.pendingWhole = null; },
      () => { if (rec.pendingWhole === p) rec.pendingWhole = null; },
    );
    return p;
  };
  const adoptWhole = (rec, bytes) => {
    if (bytes.length !== rec.size) {
      throw rop6AssetError('bad-record', `container ${rec.name}: fetched ${bytes.length} B, manifest pins ${rec.size} B`, { name: rec.name });
    }
    let parsed;
    try {
      parsed = parseFttContainer(bytes, { name: rec.name });
    } catch (err) {
      if (isPackError(err, 'FTT_ERROR')) {
        throw rop6AssetError('refused', `container ${rec.name}: ${err.message}`, { name: rec.name, cause: err });
      }
      throw err;
    }
    rec.mode = 'whole';
    rec.whole = bytes;
    rec.parsed = parsed;
    rec.head = null;
    rec.spans.clear();
    if (recs.get(rec.name) === rec) {
      st.held -= rec.held; // the spans it held are released with the switch to the whole file
      rec.held = 0;
      hold(rec, bytes.length);
      evict(rec);
    } else {
      rec.held = 0;
    }
  };

  /** The store record of one container (head or whole bytes resident). */
  function container(name, rel, size) {
    const have = recs.get(name);
    if (have) { touch(have); return have.ready; }
    const rec = { name, rel, size, mode: null, whole: null, parsed: null, head: null, spans: new Map(), pendingSpans: new Map(), pendingWhole: null, decoded: new Map(), touched: 0, held: 0, ready: null };
    touch(rec);
    recs.set(name, rec);
    rec.ready = (async () => {
      if (fetchRange && size >= rangeMinBytes) {
        const r = await scheduler.fg(() => fetchRange(rel, 0, Math.min(size, ROP6_PH2_HEAD_BYTES)));
        if (r.whole) {
          st.rangeIgnored += 1;
          st.wholeFetches += 1;
          st.wholeBytes += r.bytes.length;
          adoptWhole(rec, r.bytes);
          return rec;
        }
        if (r.total !== size) {
          throw rop6AssetError('bad-record', `container ${name}: Content-Range total ${r.total} B, manifest pins ${size} B`, { name });
        }
        st.headFetches += 1;
        st.headBytes += r.bytes.length;
        const head = rop6Ph2ParseHead(r.bytes, size);
        if (!head) {
          adoptWhole(rec, await fetchWhole(rec)); // a head this reader cannot frame: the whole-file reader names it
          return rec;
        }
        rec.mode = 'sparse';
        rec.head = head;
        return rec;
      }
      adoptWhole(rec, await fetchWhole(rec));
      return rec;
    })();
    rec.ready.catch(() => { if (recs.get(name) === rec) recs.delete(name); });
    return rec.ready;
  }

  return { fetchWhole, adoptWhole, container };
}

/**
 * Child decode and image extraction for the shared container store.
 * @param {any} deps {decoder, st, spanOf, changed}
 * @returns {{decodeChild: any, image: any}}
 */
function createContainerDecoder(deps) {
  const { decoder, st, spanOf, changed } = deps;

  /** Decode one child into the decoder (resident under `name+path`); `want` returns its bytes too. */
  function decodeChild(rec, path, { want = false } = {}) {
    const key = `${rec.name}${path}`;
    if (!want) {
      const have = rec.decoded.get(path);
      if (have) return have;
    }
    const p = (async () => {
      const span = await spanOf(rec, path);
      const meta = await decoder.child(key, rec.name, span, { want });
      st.childDecodes += 1;
      changed();
      return meta;
    })();
    if (!want) {
      rec.decoded.set(path, p);
      p.catch(() => { if (rec.decoded.get(path) === p) rec.decoded.delete(path); });
    }
    return p;
  }

  /**
   * One image RGBA value from a decoded child.
   * An eviction gets one restore retry when the decoder offers it.
   * Legacy decoders retry through `decodeChild` once instead.
   */
  async function image(rec, path, req) {
    const key = `${rec.name}${path}`;
    const pending = decodeChild(rec, path);
    await pending;
    try {
      const out = await decoder.image(key, req);
      st.imageDecodes += 1;
      return out;
    } catch (err) {
      if (!err || err.name !== 'Rop6DecodeEvicted') throw err;
      st.reDecodes += 1;
      if (typeof decoder.restoreImage === 'function') {
        const span = await spanOf(rec, path);
        const restoredOut = await decoder.restoreImage(key, rec.name, span, req);
        if (restoredOut.restored) {
          st.childDecodes += 1;
          changed();
        }
        st.imageDecodes += 1;
        if (!Object.hasOwn(restoredOut, 'restored')) return restoredOut;
        const clean = { ...restoredOut };
        delete clean.restored;
        return clean;
      }
      if (rec.decoded.get(path) === pending) rec.decoded.delete(path);
      await decodeChild(rec, path);
      const out = await decoder.image(key, req);
      st.imageDecodes += 1;
      return out;
    }
  }

  return { decodeChild, image };
}

export function createRoP6ContainerStore({ fetchBytes, fetchRange = null, decoder, scheduler, rangeMinBytes = ROP6_PH2_RANGE_MIN_BYTES, budgetBytes = ROP6_PH2_STORE_BUDGET, onChange = null } = {}) {
  const changed = () => { if (onChange) { try { onChange(); } catch { /* expected: a failing progress observer cannot abort an asset load */ } } };
  const recs = new Map();
  const st = { wholeFetches: 0, wholeBytes: 0, headFetches: 0, headBytes: 0, spanFetches: 0, spanBytes: 0, rangeIgnored: 0, upgrades: 0, childDecodes: 0, imageDecodes: 0, reDecodes: 0, evictions: 0, held: 0 };
  let clock = 0;
  const touch = (rec) => { clock += 1; rec.touched = clock; };
  const hold = (rec, n) => { rec.held += n; st.held += n; };
  const evict = (keep) => {
    if (st.held <= budgetBytes) return;
    const victims = [...recs.values()].filter((r) => r !== keep && r.held > 0).sort((a, b) => a.touched - b.touched);
    for (const r of victims) {
      if (st.held <= budgetBytes) break;
      st.held -= r.held;
      r.held = 0;
      r.whole = null;
      r.parsed = null;
      r.spans.clear();
      r.decoded.clear();
      // MEM-10 / WK-01: keep decode worker cache synchronized with main-thread eviction.
      if (decoder && typeof decoder.drop === 'function') {
        Promise.resolve(decoder.drop(`${r.name}/*`)).catch(() => {});
      }
      // Keep evicted 'whole' records in `recs` (with whole/parsed cleared) so any
      // in-flight or subsequent `spanOf` re-read stays tracked by LRU eviction.
      st.evictions += 1;
    }
  };
  const { fetchWhole, adoptWhole, container } = createContainerAccess({
    scheduler, fetchBytes, fetchRange, rangeMinBytes,
    st, recs, touch, hold, evict,
  });

  /** The byte span of one FILE child (12-byte chunk header + payload [+ read slack]). */
  async function spanOf(rec, path) {
    touch(rec);
    if (rec.mode === 'whole' && !rec.whole) {
      // evicted: re-read
      adoptWhole(rec, await fetchWhole(rec));
    }
    if (rec.mode === 'whole') {
      const e = findEntry(rec.parsed, path);
      if (!e) throw rop6AssetError('missing', `container ${rec.name} has no file child ${path}`, { name: rec.name, path });
      const need = readNeedOf(e.file.lo, e.file.hi);
      const end = Math.min(rec.whole.length, Math.max(e.offset + e.spanBytes, e.file.payloadAt + need));
      return rec.whole.subarray(e.offset, end);
    }
    const m = /^\/(\d+)$/.exec(path);
    const i = m ? Number(m[1]) : -1;
    if (!m) {
      // nested path: the sparse reader only frames root children -> read the whole container
      st.upgrades += 1;
      adoptWhole(rec, await fetchWhole(rec));
      return spanOf(rec, path);
    }
    if (i >= rec.head.count) throw rop6AssetError('missing', `container ${rec.name} has no file child ${path}`, { name: rec.name, path });
    const have = rec.spans.get(path);
    if (have) return have;
    let p = rec.pendingSpans.get(path);
    if (!p) {
      const start = rec.head.base + rec.head.offsets[i];
      const tiled = i + 1 < rec.head.count ? rec.head.base + rec.head.offsets[i + 1] : rec.size;
      const end = Math.min(rec.size, tiled + ROP6_PH2_SPAN_SLACK);
      p = (async () => {
        const r = await scheduler.fg(() => fetchRange(rec.rel, start, end));
        if (r.whole) {
          st.rangeIgnored += 1;
          adoptWhole(rec, r.bytes);
          return spanOf(rec, path);
        }
        if (r.bytes.length !== end - start) throw rop6AssetError('bad-record', `container ${rec.name} ${path}: span ${r.bytes.length} B, want ${end - start} B`, { name: rec.name, path });
        st.spanFetches += 1;
        st.spanBytes += r.bytes.length;
        // a chunk whose engine read reaches past the span + slack decodes from the whole container
        if (r.bytes.length >= 12 && r.bytes[0] === 1) {
          const need = readNeedOf(u32(r.bytes, 4), u32(r.bytes, 8));
          if (12 + need > r.bytes.length && end < rec.size) {
            st.upgrades += 1;
            adoptWhole(rec, await fetchWhole(rec));
            return spanOf(rec, path);
          }
        }
        if (rec.mode === 'sparse' && recs.get(rec.name) === rec) {
          rec.spans.set(path, r.bytes);
          hold(rec, r.bytes.length);
          evict(rec);
        }
        return r.bytes;
      })();
      rec.pendingSpans.set(path, p);
      p.then(() => rec.pendingSpans.delete(path), () => rec.pendingSpans.delete(path));
    }
    return p;
  }

  const { decodeChild, image } = createContainerDecoder({ decoder, st, spanOf, changed });

  return {
    container,
    decodeChild,
    image,
    stats: () => ({ ...st, containers: recs.size }),
    heldBytes: () => st.held,
    clear() {
      for (const r of recs.values()) {
        r.held = 0;
        r.whole = null;
        r.parsed = null;
        r.spans.clear();
        r.decoded.clear();
        r.pendingWhole = null;
      }
      recs.clear();
      st.held = 0;
      if (decoder && typeof decoder.drop === 'function') {
        Promise.resolve(decoder.drop(null)).catch(() => {});
      }
    },
  };
}

// ---------------------------------------------------------------------------
// the profile
// ---------------------------------------------------------------------------

export function createRoP6Ph2Profile({
  fetchBytes,
  fetchJson = null,
  fetchRange = null,
  decoder,
  scheduler = null,
  defer = false,
  deferAfterMs = ROP6_PH2_DEFER_AFTER_MS,
  rangeMinBytes = ROP6_PH2_RANGE_MIN_BYTES,
  storeBudget = ROP6_PH2_STORE_BUDGET,
  bgConcurrency = 2,
  publish = null,
} = {}) {
  if (typeof fetchBytes !== 'function') throw new TypeError('createRoP6Ph2Profile: fetchBytes required');
  if (!decoder) throw new TypeError('createRoP6Ph2Profile: decoder required');
  const sched = scheduler || createRoP6FetchScheduler({ bgConcurrency });
  let profile = null;
  const onChange = () => { if (publish && profile) publish(profile); };
  const store = createRoP6ContainerStore({ fetchBytes, fetchRange, decoder, scheduler: sched, rangeMinBytes, budgetBytes: storeBudget, onChange });
  profile = {
    fetchBytes,
    fetchJson,
    fetchRange,
    decoder,
    scheduler: sched,
    store,
    defer: !!defer,
    deferAfterMs,
    /** What the boot decided: 'off' | 'on:<manifest ms>' (slow link) | 'fast:<manifest ms>' (not deferred). */
    deferState: defer ? 'pending' : 'off',
    milestone: (name) => { sched.milestone(name); onChange(); },
    changed: onChange,
    /** Oracle string for canvas.dataset.rop6Ph2Load. */
    describe() {
      const s = store.stats();
      const q = sched.stats();
      return `range:${fetchRange ? 'on' : 'off'}:h${s.headFetches}/s${s.spanFetches}/w${s.wholeFetches}/i${s.rangeIgnored}`
        + `:${Math.round((s.headBytes + s.spanBytes + s.wholeBytes) / 1024)}k:defer:${profile.deferState}`
        + `:bg${q.bgRuns}/${q.queued}:ms:${q.milestones.join('+') || '-'}`;
    },
  };
  return profile;
}

// ---------------------------------------------------------------------------
// the loader over a profile (same public API as createRop6AssetLoader)
// ---------------------------------------------------------------------------

const imageRel = (set, img) => `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`;

function b64ToU8(b64, what) {
  let out;
  const nodeBuffer = globalThis.Buffer;
  if (typeof nodeBuffer !== 'undefined' && typeof nodeBuffer.from === 'function') {
    out = new Uint8Array(nodeBuffer.from(b64, 'base64'));
  } else {
    const bin = globalThis.atob(b64);
    out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  }
  if (out.length === 0) throw rop6AssetError('bad-record', `${what}: empty base64 payload`);
  return out;
}

/**
 * The PH2 loader: the legacy loader's contract (loadImage -> {w,h,rgba,path,
 * src}; refusals named rop6-asset-*), its bytes from the profile's shared
 * store and decoder. Index children (image.png /0, /1) come back as bytes; set
 * children stay in the decoder and answer one image at a time.
 */
export function createRop6Ph2AssetLoader(opts, profile) {
  const { fetchJson, manifest: manifestOpt, bypassHot = false } = opts || {};
  const json = fetchJson || profile.fetchJson || (async (rel) => JSON.parse(new TextDecoder().decode(asU8(await profile.fetchBytes(rel), rel))));
  const store = profile.store;
  const stats = { containerFetches: 0, containerFetchBytes: 0, childDecodes: 0, evictions: 0, ph2: true };
  let manifest = manifestOpt || null;
  let manifestP = null;
  let hotSets = null;
  let refusedNames = null;
  let indexP = null;

  function seedFromManifest(doc) {
    if (!doc || doc.kind !== 'rop6.manifest') throw rop6AssetError('bad-manifest', `manifest kind '${doc?.kind}' (want 'rop6.manifest')`);
    if (!doc.delivery || !Array.isArray(doc.delivery.hotSets) || !doc.delivery.containerDir) {
      throw rop6AssetError('bad-manifest', 'manifest.delivery{hotSets,containerDir} missing (stage with scripts/rop6-stage.mjs first)');
    }
    hotSets = new Set(doc.delivery.hotSets);
    refusedNames = new Set((doc.refused || []).map((r) => r.name));
  }
  async function manifestOf() {
    if (manifest) {
      if (!hotSets) seedFromManifest(manifest);
      return manifest;
    }
    if (!manifestP) {
      manifestP = (async () => {
        let doc;
        try {
          doc = await rop6FetchManifest(json); // [p6-PH3] the slim part in the dist bundle, manifest.json everywhere else
        } catch (err) {
          if (isRop6AssetError(err)) throw err;
          throw rop6AssetError('missing', `cannot fetch manifest.json: ${err?.message ?? err}`, { cause: err });
        }
        seedFromManifest(doc);
        return doc;
      })();
    }
    const pending = manifestP;
    try {
      manifest = await pending;
      return manifest;
    } catch (err) {
      if (manifestP === pending) manifestP = null;
      throw err;
    }
  }

  async function recOf(name) {
    const m = await manifestOf();
    const rel = `${m.delivery.containerDir}${name}`;
    const pin = m.files && m.files[rel];
    if (!pin) {
      if (refusedNames.has(name)) {
        const why = (m.refused.find((r) => r.name === name) || {}).reason || 'refused at staging';
        throw rop6AssetError('refused', `container ${name}: ${why}`, { name });
      }
      if (name === 'xlsx.png') throw rop6AssetError('refused', 'xlsx.png is the opaque tables container (staged whole under blobs/xlsx.png/)', { name });
      throw rop6AssetError('missing', `container ${name} is not staged (no manifest.files[${rel}])`, { rel });
    }
    const before = store.stats();
    const rec = await store.container(name, rel, pin.bytes);
    const after = store.stats();
    stats.containerFetches += (after.headFetches + after.wholeFetches) - (before.headFetches + before.wholeFetches);
    stats.containerFetchBytes += (after.headBytes + after.wholeBytes) - (before.headBytes + before.wholeBytes);
    return rec;
  }

  async function indexOf() {
    if (indexP) return indexP;
    const p = (async () => {
      const rec = await recOf('image.png');
      const [mapRes, infoRes] = await Promise.all([
        store.decodeChild(rec, '/0', { want: true }),
        store.decodeChild(rec, '/1', { want: true }),
      ]);
      const mapBlob = mapRes.data;
      const infoBlob = infoRes.data;
      stats.childDecodes += 2;
      const mappings = parseImageMappings(mapBlob);
      const { sets } = parseImageInfos(infoBlob, mappings.count);
      const byIndex = new Map();
      for (const s of sets) byIndex.set(s.index, s);
      const m = await manifestOf();
      if (m.counts && m.counts.imageSets !== sets.length) {
        throw rop6AssetError('bad-manifest', `image.png infos ${sets.length} sets, manifest pins ${m.counts.imageSets}`);
      }
      return { mappings, sets: byIndex };
    })();
    indexP = p;
    try {
      return await p;
    } catch (err) {
      indexP = null;
      throw err;
    }
  }

  async function loadViaContainer(setIndex, img) {
    const { mappings, sets } = await indexOf();
    const set = sets.get(setIndex);
    if (!set) throw rop6AssetError('missing', `set ${setIndex} not in the image index`, { set: setIndex, img });
    const src = setPixelSource(mappings, setIndex);
    const rec = await recOf(src.file);
    const path = `/${src.sub}`;
    const meta = await store.decodeChild(rec, path);
    const split = splitSetPixels(set, meta.outSize);
    const placement = split.placements.find((p) => p.imageIndex === img);
    if (!placement) {
      throw rop6AssetError('missing', `set ${setIndex} img ${img}: no placement in ${src.file} /${src.sub} (${split.placements.length} placed)`, { set: setIndex, img, src });
    }
    const info = set.images[img];
    let atlasBit12 = false;
    for (const atl of set.atlases) {
      for (const s of atl.subs) if (s.img === img) atlasBit12 = (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0;
    }
    const out = await store.image(rec, path, { info, offset: placement.offset, byteLength: placement.byteLength, atlasBit12 });
    if (out.rgba.length !== out.width * out.height * 4) {
      throw rop6AssetError('bad-record', `set ${setIndex} img ${img}: ${out.rgba.length} B for ${out.width}x${out.height}`);
    }
    return {
      w: out.width,
      h: out.height,
      rgba: out.rgba,
      path: 'container',
      src: { container: src.file, child: path, blobOffset: placement.offset, blobBytes: placement.byteLength },
    };
  }

  async function loadViaHotJson(setIndex, img) {
    const rel = imageRel(setIndex, img);
    let doc;
    try {
      doc = await json(rel);
    } catch (err) {
      if (isRop6AssetError(err)) throw err;
      throw rop6AssetError('missing', `cannot fetch ${rel}: ${err?.message ?? err}`, { rel, cause: err });
    }
    if (!doc || doc.kind !== 'rop6.image') throw rop6AssetError('bad-record', `${rel}: kind '${doc?.kind}' (want 'rop6.image')`, { rel });
    if (doc.set !== setIndex || doc.index !== img) throw rop6AssetError('bad-record', `${rel}: set/index ${doc.set}/${doc.index} mismatches ${setIndex}/${img}`, { rel });
    if (!Number.isInteger(doc.w) || !Number.isInteger(doc.h) || doc.w <= 0 || doc.h <= 0) throw rop6AssetError('bad-record', `${rel}: bad dims ${String(doc.w)}x${String(doc.h)}`, { rel });
    const rgba = b64ToU8(doc.rgba, rel);
    if (rgba.length !== doc.w * doc.h * 4) throw rop6AssetError('bad-record', `${rel}: ${rgba.length} RGBA bytes for ${doc.w}x${doc.h}`, { rel });
    return { w: doc.w, h: doc.h, rgba, path: 'hot-json', src: doc.src };
  }

  async function loadImage(setIndex, img) {
    if (!Number.isInteger(setIndex) || !Number.isInteger(img) || setIndex < 0 || img < 0) {
      throw rop6AssetError('bad-record', `loadImage(${String(setIndex)}, ${String(img)}): non-negative ints required`);
    }
    await manifestOf();
    if (!bypassHot && hotSets.has(setIndex)) return loadViaHotJson(setIndex, img);
    return loadViaContainer(setIndex, img);
  }

  /** Warm one set's container child in the background (no RGBA): the scheduler's bg lane. */
  function prefetchSet(setIndex, { prio = 5 } = {}) {
    return profile.scheduler.bg(async () => {
      const { mappings, sets } = await indexOf();
      if (!sets.get(setIndex)) return null;
      const src = setPixelSource(mappings, setIndex);
      const rec = await recOf(src.file);
      return store.decodeChild(rec, `/${src.sub}`);
    }, { prio, label: `set${setIndex}` });
  }

  return {
    loadImage,
    stats,
    prefetchSet,
    cachedBytes: () => store.heldBytes(),
    hotSets: async () => [...(await manifestOf(), hotSets)].sort((a, b) => a - b),
    clearCache() {
      store.clear();
      indexP = null;
    },
  };
}
