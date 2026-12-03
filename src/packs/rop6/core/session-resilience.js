/**
 * [p6-RB] A LONG PHONE SESSION MUST NOT DIE — the pure host-robustness
 * helpers the pack-6 host wires (src/app.js `// [p6-RB]` hunks). Record:
 * .analysis/rop6/audit/RB1-robustness.md (risk ids from PH1-phone-reality.md).
 *
 * Nothing here models the guest. These are PORT-host guards for things a
 * browser does and the device does not (a throwing localStorage, a failed
 * fetch, a rAF chain an exception can end, a tab the OS discards). Where the
 * device HAS a counterpart it is cited (THEATER build
 * libmyst2.theater.5579f076.arm32):
 *  - suspend: cGfMain::HandleAppSuspend @0x149398 -> cGameManager::NotifySuspend
 *    @0x18faec -> cSoundEngineController::NotifySuspend @0x18d588 (the sound
 *    engine's vtbl+0xc: audio stops with the app) and every state's
 *    NotifySuspend (vtbl+0x1c; IngameMain::NotifySuspend @0x1c7728 pauses
 *    IngameEvent @0x1b2f9c and sets [+0x17]); NO save call in that lane.
 *  - resume: cGameManager::NotifyResume @0x18fab8 ->
 *    cSoundEngineController::NotifyResume @0x18d598 (vtbl+0x10).
 * So pausing the media on hide / resuming on show is device-true; the SAVE on
 * hide is a port addition (a browser discards hidden tabs), and it writes
 * only a state the device itself could have written (boot.js lifecycleSave:
 * the block-start snapshot, never a mid-block store).
 *
 * The notice strings below are PORT-UI strings (like the host's own notify()
 * lines), never shipped game text.
 *
 * [p6-INT4] INT4b (the INT4-B1 product decision, recorded in
 * .analysis/rop6/audit/INT41-int4b-storage.md): a MEMORY session keeps BOTH
 * the PH2 behaviour (the game boots, plays, saves for this session) and the
 * RB behaviour (the named notice is raised loudly, every save result says
 * session-only). A memory session starts either at boot — PH2 installed its
 * in-memory store (marked `rop6Ph2Memory`) because web storage was
 * denied/null/zero-quota — or mid-session, when a write throws
 * QuotaExceededError: the safe storage then seeds a memory store from the
 * readable raw store and redirects the session to it from that write on
 * (that write lands in memory; the origin is never retried). The latched
 * refusal is `storage-denied` (boot) or `storage-full` (failover): it drives
 * notice(), describe() (`memory:<refusal>:...`), the save legs'
 * persistent:false (via the handle's rop6MemoryRefusal), and the DC
 * transfer guards (a transfer that cannot persist refuses by name).
 */

import { createRoP6MemoryStorage, ROP6_PH2_STORAGE_NOTICE } from './storage-fallback.js'; // [p6-INT4] INT4b: the mid-session quota failover seeds the same memory store PH2 installs at boot
import { PackError } from '../../../platform/primitives/errors.js';

/** PH-06: the probe key read once to catch stores that throw lazily. */
export const ROP6_RB_STORAGE_PROBE = 'roomofprey6.probe';

/** PH-10: per-key exponential backoff (ms): base x 2^(n-1), capped. */
export const ROP6_RB_BACKOFF = Object.freeze({ baseMs: 500, capMs: 30000 });

/** PH-09 / PH-01: the live host's caps for its two growing logs (the audio
 *  controller call log and the loop's cross path). A cap keeps between cap
 *  and 2 x cap entries (amortised splice); counters keep the totals. */
export const ROP6_RB_AUDIO_LOG_CAP = 512;
export const ROP6_RB_CROSS_LOG_CAP = 256;

/** The in-canvas notices, highest priority first (PORT-UI strings). */
export const ROP6_RB_NOTICE_ORDER = Object.freeze(['storage-denied', 'storage-full', 'storage-failed', 'offline', 'fetch-failed']);
export const ROP6_RB_NOTICE_TEXT = Object.freeze({
  'storage-denied': ROP6_PH2_STORAGE_NOTICE,
  'storage-full': '저장 공간이 부족해 저장하지 못했습니다.',
  'storage-failed': '저장하지 못했습니다.',
  offline: '연결이 끊겼습니다. 다시 연결하는 중…',
  'fetch-failed': '자료를 불러오지 못했습니다. 다시 시도하는 중…',
});

const errName = (e) => String((e && (e.name || e.code)) || 'Error').slice(0, 40);
const errText = (e) => String((e && e.message) || e).slice(0, 160);

/** A write that failed because the origin's quota is full (Chrome/Safari
 *  name it QuotaExceededError, legacy code 22; Firefox NS_ERROR_DOM_QUOTA_REACHED / 1014). */
export function rop6IsQuotaError(e) {
  if (!e) return false;
  const n = String(e.name || '');
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

/**
 * PH-06: a localStorage-like handle that never throws on ACCESS.
 * `getStorage` is called ONCE inside a try (the `window.localStorage` getter
 * itself throws SecurityError under "block all cookies", a sandboxed iframe
 * or some WebViews) and the store is probed once (a lazily-throwing store
 * throws on the first getItem). Unavailable -> `handle()` is null, which the
 * play loop already answers BY NAME (`rop6-save-no-storage`). Available ->
 * a wrapper: getItem / key / length failures read as missing (counted), a
 * failed setItem / removeItem / clear is RECORDED and RE-THROWN (the loop's
 * autosave/doSave and the transfer legs record their own named refusal — a
 * write or a removal must never look like it landed) — EXCEPT a QUOTA write
 * failure [p6-INT4]: that fails the session OVER to a seeded memory store
 * (see the module header) instead of throwing. `notice()` names what
 * the player must be told: storage-denied | storage-full | storage-failed | null.
 */
export function createRoP6SafeStorage(getStorage) {
  const st = { available: false, denied: false, reason: null, writes: 0, writeFails: 0, readFails: 0, removeFails: 0, lastRemove: null, lastWrite: null, lastError: null, quota: false, memoryRefusal: null }; // [p6-INT4] memoryRefusal: null | 'storage-denied' (boot) | 'storage-full' (failover)
  let raw = null;
  try {
    const s = typeof getStorage === 'function' ? getStorage() : null;
    if (s && typeof s.getItem === 'function' && typeof s.setItem === 'function') {
      s.getItem(ROP6_RB_STORAGE_PROBE);
      raw = s;
      st.available = true;
      if (s.rop6Ph2Memory === true) st.memoryRefusal = 'storage-denied'; // [p6-INT4] INT4b(a): PH2's boot-installed memory store — the session plays AND the notice stays loud
    } else {
      st.reason = s === null || s === undefined ? 'storage-null' : 'storage-not-a-store';
    }
  } catch (e) {
    raw = null;
    st.denied = true;
    st.reason = `${errName(e)}:${errText(e)}`;
  }
  const handle = raw ? {
    getItem(k) {
      try { return raw.getItem(k); } catch (e) { st.readFails += 1; st.lastError = `read:${errName(e)}`; return null; }
    },
    setItem(k, v) {
      try {
        raw.setItem(k, v);
      } catch (e) {
        // [p6-INT4] INT4b(b): a quota write fails the session OVER to memory (seeded
        // from the readable raw store) and lands there — the save reports
        // saved:true/persistent:false/refusal:'storage-full'. Only quota fails
        // over, once; any other write error still records + rethrows.
        if (rop6IsQuotaError(e) && !st.memoryRefusal) {
          const mem = createRoP6MemoryStorage(raw);
          mem.setItem(k, v); // a memory store never throws
          raw = mem;
          st.writeFails += 1;
          st.lastError = `write:${errName(e)}`;
          st.quota = true;
          st.memoryRefusal = 'storage-full';
          st.writes += 1;
          st.lastWrite = 'ok';
          return;
        }
        st.writeFails += 1;
        st.lastWrite = 'failed';
        st.quota = rop6IsQuotaError(e);
        st.lastError = `write:${errName(e)}`;
        throw e;
      }
      st.writes += 1;
      st.lastWrite = 'ok';
      st.quota = false;
    },
    removeItem(k) {
      try { raw.removeItem(k); } catch (e) { st.removeFails += 1; st.lastRemove = `remove:${errName(e)}`; st.lastError = st.lastRemove; throw e; }
    },
    key(i) {
      try { return raw.key(i); } catch (e) { st.readFails += 1; st.lastError = `read:${errName(e)}`; return null; }
    },
    get length() {
      try { return raw.length | 0; } catch (e) { st.readFails += 1; st.lastError = `read:${errName(e)}`; return 0; }
    },
    clear() {
      try { raw.clear(); } catch (e) { st.removeFails += 1; st.lastRemove = `clear:${errName(e)}`; st.lastError = st.lastRemove; throw e; }
    },
    /** [p6-INT4] INT4b: the live session refusal — null on a persisting store, 'storage-denied' / 'storage-full' on a memory session. The save legs read it (boot.js) so every save result says whether it persists. */
    get rop6MemoryRefusal() { return st.memoryRefusal; },
  } : null;
  return {
    handle: () => handle,
    state: () => ({ ...st }),
    notice() {
      if (!handle) return 'storage-denied';
      if (st.memoryRefusal) return st.memoryRefusal; // [p6-INT4] INT4b: a memory session is LOUD for the session (the writes land, but only here)
      if (st.lastWrite === 'failed') return st.quota ? 'storage-full' : 'storage-failed';
      return null;
    },
    /** Oracle string: `ok:w<writes>/f<fails>[/r<readFails>][/x<removeFails>:<lastRemove>]` | `denied:<reason>` | `full|failed:w<ok>/f<fails>:<lastError>` | [p6-INT4] `memory:<storage-denied|storage-full>:w<ok>/f<fails>[:<lastError>][…]`. */
    describe() {
      if (!handle) return `denied:${String(st.reason || 'unavailable').slice(0, 80)}`;
      if (st.memoryRefusal) return `memory:${st.memoryRefusal}:w${st.writes}/f${st.writeFails}${st.writeFails && st.lastError ? `:${st.lastError}` : ''}${st.readFails ? `/r${st.readFails}` : ''}${st.removeFails ? `/x${st.removeFails}:${st.lastRemove}` : ''}`; // [p6-INT4] INT4b
      if (st.lastWrite === 'failed') return `${st.quota ? 'full' : 'failed'}:w${st.writes}/f${st.writeFails}:${st.lastError}`;
      return `ok:w${st.writes}/f${st.writeFails}${st.readFails ? `/r${st.readFails}` : ''}${st.removeFails ? `/x${st.removeFails}:${st.lastRemove}` : ''}`;
    },
  };
}

/** PH-10: an HTTP failure the gate classifies as `http` (not a lost link). */
export function rop6HttpError(status, message) {
  const e = new Error(message);
  e.rop6Status = status;
  return e;
}

/** PH-10: the refusal a backing-off key answers with (no request is made). */
function rop6BackoffError(key, entry) {
  return new PackError(
    'ROP6_BACKOFF',
    `rop6-fetch-backoff:${key} (failed ${entry ? entry.n : 0}x, retry in ${entry ? Math.max(0, entry.next - entry.at) : 0} ms)`,
    { pack: 'rop6', kind: 'backoff', props: { key } },
  );
}

/**
 * PH-10: per-key exponential backoff for the host's fetches. Five host sites
 * treat a failed fetch as "not loaded yet" and retry on the NEXT FRAME
 * (PH1 §8.2: 200 failed fetches/s offline, a 404 retried at 60 Hz forever);
 * routed through `run(key, fn)`, a key that failed n times answers a
 * RoP6BackoffError WITHOUT a request until base x 2^(n-1) ms (cap 30 s) have
 * passed. `ok` clears a key; `reset()` (the `online` event) FORGETS every
 * failed key (all re-open; one that fails again re-enters with a fresh
 * backoff). Never gives up (a permanent 404 costs one request per 30 s).
 * `notice()`: 'offline' while a network-level failure is LIVE, 'fetch-failed'
 * while only HTTP failures are, else null. A failed key is live while the
 * host still asks for it — a run() call (blocked or not), its failure, a
 * request in flight — within `idleMs` = cap + base (30.5 s; a site that keeps
 * asking re-requests within cap of its last failure, so it never goes idle).
 * [verify:RB mustFix 1] A ONE-SHOT site (rop6FetchForm caches 'refused', the
 * boot prefetches) never asks again: its failure used to pin 'offline' for
 * the session after the link was back (reset() only zeroed `next`). Now the
 * online event forgets it and, with no event, it goes idle (`/idle<n>` on
 * describe()) — still failed, no longer announced.
 */
export function createRoP6FetchGate({ now = () => Date.now(), baseMs = ROP6_RB_BACKOFF.baseMs, capMs = ROP6_RB_BACKOFF.capMs } = {}) {
  const keys = new Map(); // key -> { n, next, at, asked, inflight, kind, why }
  const stats = { requests: 0, failures: 0, blocked: 0, recovered: 0, resets: 0 };
  const idleMs = capMs + baseMs;
  const live = (s, t) => s.inflight > 0 || t - s.asked <= idleMs;
  const gate = {
    idleMs,
    delayOf: (n) => Math.min(capMs, baseMs * 2 ** Math.max(0, n - 1)),
    may(key) {
      const s = keys.get(key);
      return !s || now() >= s.next;
    },
    failed(key, kind, why) {
      const s = keys.get(key) || { n: 0, inflight: 0 };
      s.n += 1;
      s.kind = kind === 'http' ? 'http' : 'network';
      s.why = String(why ?? '').slice(0, 80);
      s.at = now();
      s.asked = s.at; // a failure is an ask: live for idleMs from here
      s.next = s.at + gate.delayOf(s.n);
      keys.set(key, s);
      stats.failures += 1;
      return s.next;
    },
    ok(key) {
      if (keys.delete(key)) stats.recovered += 1;
    },
    reset() {
      keys.clear(); // [verify:RB mustFix 1] forget, not just re-open: a one-shot key is never asked again
      stats.resets += 1;
    },
    /** Run one fetch under the gate; rejects without a request while backing off. */
    async run(key, fn) {
      const s = keys.get(key); // a failed key's entry (reset() may detach it while a request is in flight: harmless)
      if (s) s.asked = now(); // every ask, blocked or not, keeps a failed key live
      if (!gate.may(key)) {
        stats.blocked += 1;
        throw rop6BackoffError(key, s);
      }
      stats.requests += 1;
      if (s) s.inflight += 1; // a retry in flight is the host still asking
      let out;
      try {
        out = await fn();
      } catch (e) {
        if (s) s.inflight -= 1;
        const status = e && Number.isInteger(e.rop6Status) ? e.rop6Status : null;
        gate.failed(key, status === null ? 'network' : 'http', status === null ? errText(e) : status);
        throw e;
      }
      if (s) s.inflight -= 1;
      gate.ok(key);
      return out;
    },
    notice() {
      const t = now();
      let network = 0;
      let http = 0;
      for (const s of keys.values()) {
        if (!live(s, t)) continue; // idle: nobody has asked for it for idleMs (a one-shot site)
        if (s.kind === 'http') http += 1; else network += 1;
      }
      if (network) return 'offline';
      return http ? 'fetch-failed' : null;
    },
    /** Failed keys nobody has asked for within idleMs (not announced). */
    idle() {
      const t = now();
      let n = 0;
      for (const s of keys.values()) if (!live(s, t)) n += 1;
      return n;
    },
    failing: () => keys.size,
    entry: (key) => (keys.has(key) ? { ...keys.get(key) } : null),
    stats: () => ({ ...stats, failing: keys.size }),
    /** Oracle string: `req<r>/fail<f>/blk<b>/open<k>[/idle<i>]` (open = failed keys, idle = those not announced). */
    describe: () => {
      const idle = gate.idle();
      return `req${stats.requests}/fail${stats.failures}/blk${stats.blocked}/open${keys.size}${idle ? `/idle${idle}` : ''}`;
    },
  };
  return gate;
}

/**
 * PH-11: the frame-fault recorder. frame() catches, calls record(), and
 * keeps going; the fault is published (describe() -> the canvas oracle) and
 * logged through `log` (console.error in the host — the QA harness fails a
 * lane on it, exactly as it failed on the uncaught throw before) on the
 * first sighting of a message and every `every`-th repeat. Never throws.
 */
export function createRoP6FrameFaults({ log = null, every = 100 } = {}) {
  const st = { count: 0, last: null, where: null };
  const seen = new Map(); // message -> count (bounded)
  return {
    record(err, where = 'frame') {
      const msg = errText(err);
      st.count += 1;
      st.last = msg;
      st.where = String(where);
      if (seen.size > 64 && !seen.has(msg)) seen.clear();
      const n = (seen.get(msg) || 0) + 1;
      seen.set(msg, n);
      if (typeof log === 'function' && (n === 1 || n % every === 0)) {
        try { log(`[rop6] frame fault caught (${st.where}, x${n}) — the loop keeps running: ${msg}`, err); } catch { /* the recorder never throws */ }
      }
      return st.count;
    },
    describe: () => (st.count ? `${st.count}:${st.where}:${st.last}` : ''),
    state: () => ({ ...st, distinct: seen.size }),
  };
}

/**
 * P6-C14 (HL-05/HL-06): the guest-stop latch. On device, GameSurface.fail
 * (@0x41c50) latches `failed`, beginStorageMaintenance (@0x432a2) latches
 * `storageMaintenance`, and onDrawFrame (@0x41e40-0x41e50) exits while either
 * holds; a thrown frame operation enters fail (@0x41f60) for every later
 * frame. The latch is one-way for its owner: the first reason wins and only
 * a fresh owner (the port's reload/restart) clears it by construction.
 */
export function createRoP6GuestStop() {
  let reason = null;
  return {
    stop(next) {
      const value = String(next || 'stopped').slice(0, 40);
      if (reason !== null) return false;
      reason = value;
      return true;
    },
    stopped: () => reason !== null,
    reason: () => reason,
  };
}

/** PH-14: pause every playing element; returns the ones this call paused.
 *  An element that throws (pause() never does per the HTML spec; a broken
 *  element or getter might) never blocks the others and is never swallowed:
 *  `onError(el, err)` reports it (the host publishes it as a frame fault). */
export function pauseRoP6Media(elements, onError = null) {
  const paused = [];
  for (const el of elements || []) {
    try {
      if (el && el.paused === false && typeof el.pause === 'function') {
        el.pause();
        paused.push(el);
      }
    } catch (e) {
      if (typeof onError === 'function') { try { onError(el, e); } catch { /* the reporter never throws */ } }
    }
  }
  return paused;
}

/** PH-14: resume exactly the elements a hide paused (still-paused ones).
 *  Returns the number of play() requests issued (a synchronous throw is not
 *  counted; an async rejection is — it is reported). A refusal (an autoplay policy
 *  that wants a new gesture — PH-16 on iOS [I] — or a synchronous throw)
 *  never throws into the host and is never swallowed: `onRefused(el, err)`
 *  reports it (the host publishes rop6LifeRefused and warns). */
export function resumeRoP6Media(elements, onRefused = null) {
  let n = 0;
  const refused = (el, e) => { if (typeof onRefused === 'function') { try { onRefused(el, e); } catch { /* the reporter never throws */ } } };
  for (const el of elements || []) {
    try {
      if (el && el.paused !== false && typeof el.play === 'function') {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch((e) => refused(el, e));
        n += 1;
      }
    } catch (e) { refused(el, e); }
  }
  return n;
}

/**
 * PH-14: the hide/show edges. A page goes away through `visibilitychange`
 * (hidden), `pagehide` (navigation/unload/bfcache) or `freeze` (Chrome
 * discards a frozen tab without another event); it comes back through
 * `visibilitychange` (visible), `pageshow` or `resume`. Edges are deduped
 * (one onHide per stay in the background). Listeners remove themselves once
 * `isCurrent()` turns false (a newer boot session owns the page).
 */
export function createRoP6Lifecycle({ doc, win, onHide = null, onShow = null, isCurrent = () => true } = {}) {
  let hidden = false;
  let hides = 0;
  let shows = 0;
  const guard = () => {
    if (isCurrent()) return true;
    detach();
    return false;
  };
  const hide = (via) => {
    if (!guard() || hidden) return;
    hidden = true;
    hides += 1;
    if (typeof onHide === 'function') onHide(via);
  };
  const show = (via) => {
    if (!guard() || !hidden) return;
    hidden = false;
    shows += 1;
    if (typeof onShow === 'function') onShow(via);
  };
  const onVis = () => {
    if (doc.visibilityState === 'hidden' || doc.hidden === true) hide('visibilitychange');
    else show('visibilitychange');
  };
  const onPageHide = () => hide('pagehide');
  const onPageShow = () => show('pageshow');
  const onFreeze = () => hide('freeze');
  const onResume = () => show('resume');
  doc.addEventListener('visibilitychange', onVis);
  doc.addEventListener('freeze', onFreeze);
  doc.addEventListener('resume', onResume);
  win.addEventListener('pagehide', onPageHide);
  win.addEventListener('pageshow', onPageShow);
  function detach() {
    doc.removeEventListener('visibilitychange', onVis);
    doc.removeEventListener('freeze', onFreeze);
    doc.removeEventListener('resume', onResume);
    win.removeEventListener('pagehide', onPageHide);
    win.removeEventListener('pageshow', onPageShow);
  }
  return { detach, state: () => ({ hidden, hides, shows }) };
}

/** Paint one notice strip over the top of the frame (canvas px). */
export function paintRoP6Notice(ctx, width, height, kind) {
  const text = ROP6_RB_NOTICE_TEXT[kind];
  if (!ctx || !text || !(width > 0) || !(height > 0)) return false;
  const h = Math.max(16, Math.round(height * 0.07));
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(0, 0, width, h);
  ctx.fillStyle = '#ffd479';
  ctx.font = `${Math.max(9, Math.round(h * 0.56))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, h / 2, Math.max(1, width - 8));
  ctx.restore();
  return true;
}

/** A refused boot paints its message into the canvas instead of leaving it
 *  black (PH1 §6.2: the refusal lived only in a 1x22 px clipped #status box
 *  and a hidden shell). `title` is the host's own notify() line; `detail`
 *  the named refusal. Never throws. A paint that cannot happen is never
 *  silent: canvas.dataset.rop6RefusalPaint names why (the refusal itself
 *  stays on rop6State/rop6Refusal and the host's notify() line). */
export function paintRoP6Refusal(canvas, title, detail = '') {
  const unpainted = (why) => {
    try { if (canvas && canvas.dataset) canvas.dataset.rop6RefusalPaint = String(why).slice(0, 120); } catch { /* a canvas without a writable dataset */ }
    return false;
  };
  try {
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return unpainted('no-2d-context');
    if (!(canvas.width > 0) || !(canvas.height > 0)) return unpainted(`no-size:${canvas.width}x${canvas.height}`);
    const w = canvas.width;
    const h = canvas.height;
    const big = Math.max(10, Math.round(h * 0.07));
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd479';
    ctx.font = `${big}px sans-serif`;
    ctx.fillText(String(title || ''), w / 2, h * 0.42, Math.max(1, w - 16));
    ctx.fillStyle = '#cfd6e4';
    ctx.font = `${Math.max(8, Math.round(big * 0.55))}px sans-serif`;
    ctx.fillText(String(detail || '').slice(0, 120), w / 2, h * 0.58, Math.max(1, w - 16));
    ctx.restore();
    return true;
  } catch (e) {
    return unpainted(`error:${errName(e)}:${errText(e)}`);
  }
}

/**
 * The bundle the host wires: one safe storage, one fetch gate, one fault
 * recorder, the `online` reset, the per-frame notice paint + oracle publish,
 * and (attach) the lifecycle: on hide -> play.lifecycleSave() + pause the
 * playing media; on show -> resume exactly those. Oracle keys (canvas
 * dataset): rop6Notice, rop6Storage, rop6Net, rop6FrameErr, rop6Life,
 * rop6LifeRefused (a resume the browser refused).
 */
export function createRoP6RobustHost({ win, doc, canvas = null, isCurrent = () => true, now, log } = {}) {
  const storage = createRoP6SafeStorage(() => win.localStorage);
  const net = createRoP6FetchGate(now ? { now } : {});
  const faults = createRoP6FrameFaults({
    log: log ?? ((m, e) => { try { win.console.error(m, e); } catch { /* no console */ } }),
  });
  const guestStop = createRoP6GuestStop(); // [p6-HL] P6-C14: fatal / maintenance / frame-fault latch
  const onOnline = () => {
    if (!isCurrent()) { win.removeEventListener('online', onOnline); return; }
    net.reset();
  };
  win.addEventListener('online', onOnline);
  const published = new Map();
  const set = (k, v) => {
    if (!canvas || published.get(k) === v) return;
    published.set(k, v);
    canvas.dataset[k] = v;
  };
  let life = null;
  let pausedMedia = [];
  let resumeRefused = 0;
  const host = {
    storage,
    net,
    faults,
    guestStop, // [p6-HL] P6-C14
    guestStopped: () => guestStop.stopped(), // [p6-HL] P6-C14
    stopGuest(reason) { // [p6-HL] P6-C14: latch + publish; true only for the call that stopped the guest
      const first = guestStop.stop(reason);
      if (first) set('rop6GuestStop', guestStop.reason() || '');
      return first;
    },
    notice: () => {
      const kinds = [storage.notice(), net.notice()].filter(Boolean);
      for (const k of ROP6_RB_NOTICE_ORDER) if (kinds.includes(k)) return k;
      return null;
    },
    /** Once per frame, last: paint the active notice and publish the keys. */
    paint(ctx) {
      const kind = host.notice();
      set('rop6Notice', kind || '');
      set('rop6Storage', storage.describe());
      set('rop6Net', net.describe());
      const domNoticeShown = canvas?.dataset?.rop6Ph2Notice === 'shown';
      if (kind && ctx && canvas && !(domNoticeShown && kind === 'storage-denied')) {
        paintRoP6Notice(ctx, canvas.width, canvas.height, kind);
      }
      return kind;
    },
    frameFault(err, where) {
      faults.record(err, where);
      set('rop6FrameErr', faults.describe());
    },
    /** PH-14 wiring: getPlay() -> the live loop (or null), media() -> the elements to pause.
     *  [p6-INT2] onHide(via)/onShow(via) (optional): the host's own work on the SAME
     *  deduped edges, run first — the pack-6 host passes the TK guest clock's
     *  suspend/resume here, so this lifecycle is the one listener of each DOM event.
     *  A hook that throws is published (rop6FrameErr lifecycle-hook) and logged; the
     *  save and the media legs still run for a live guest. Failed/destroyed
     *  guests receive no lifecycle work (pauseGuest @0x422b4..0x422cc). */
    attach({ getPlay, media, onHide: hookHide = null, onShow: hookShow = null }) {
      if (life) life.detach();
      const hook = (fn, via) => {
        if (typeof fn !== 'function') return;
        try { fn(via); } catch (e) { host.frameFault(e, 'lifecycle-hook'); } // published (rop6FrameErr) and logged, never swallowed
      };
      life = createRoP6Lifecycle({
        doc,
        win,
        isCurrent,
        onHide: (via) => {
          if (!host.guestStopped()) hook(hookHide, via); // [p6-INT2] e.g. the TK stepper suspends (no guest ticks while away)
          let saved = host.guestStopped() ? 'guest-stopped' : 'no-play';
          try {
            const play = !host.guestStopped() && typeof getPlay === 'function' ? getPlay() : null;
            if (play && typeof play.lifecycleSave === 'function') {
              const r = play.lifecycleSave({ via });
              saved = r.saved ? `saved:${r.block}` : String(r.refusal || r.skip || 'skipped').split(' ')[0];
            }
          } catch (e) { saved = `error:${errText(e).slice(0, 60)}`; host.frameFault(e, 'lifecycle-save'); } // published (rop6Life + rop6FrameErr) and logged
          let list = [];
          try { list = typeof media === 'function' ? Array.from(media() || []) : []; } catch (e) { list = []; host.frameFault(e, 'lifecycle-media'); } // published (rop6FrameErr) and logged; nothing to pause
          pausedMedia = pauseRoP6Media(list, (el, e) => host.frameFault(e, 'lifecycle-pause')); // an element that throws: published + logged, the others still pause
          set('rop6Life', `hidden:${via}:${saved}:paused${pausedMedia.length}`);
        },
        onShow: (via) => {
          if (host.guestStopped()) {
            pausedMedia = [];
            set('rop6Life', `visible:${via}:guest-stopped`);
            return;
          }
          hook(hookShow, via); // [p6-INT2] e.g. the TK stepper resumes (re-anchors: one tick at the first visible frame)
          const n = host.guestStopped() ? 0 : resumeRoP6Media(pausedMedia, (el, e) => {
            // an element the browser refused to resume stays paused: published
            // (rop6LifeRefused = <count>:<element id>:<error name>) and warned, never swallowed
            resumeRefused += 1;
            const id = String((el && el.id) || 'audio');
            set('rop6LifeRefused', `${resumeRefused}:${id}:${errName(e)}`);
            try { win.console.warn(`[rop6] ${id}: play() after the page came back was refused (${errName(e)}: ${errText(e)}) — it stays paused`); } catch { /* no console */ }
          });
          pausedMedia = [];
          set('rop6Life', `visible:${via}:resumed${n}`);
        },
      });
      return life;
    },
    lifecycle: () => (life ? life.state() : null),
  };
  return host;
}
