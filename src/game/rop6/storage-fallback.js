/**
 * [p6-PH2] PH-06 (PH1-phone-reality.md §6.2): a phone player whose browser
 * refuses web storage must still get the game. Record:
 * .analysis/rop6/audit/PH2-boot-reality.md §2.
 *
 * Measured on master (PH1 t-denied2.mjs / s4b-modes.mjs): a `localStorage`
 * getter that throws SecurityError (Chrome "block all cookies", Safari
 * "Block All Cookies", a sandboxed iframe, some in-app WebViews) ended the
 * pack-6 boot in a refusal with 0 lit pixels (`typeof localStorage` itself
 * invokes the throwing getter); `localStorage === null` (WebView DOM storage
 * off) and an always-throwing `setItem` (legacy Safari private mode, zero
 * quota) played but never saved and never said so.
 *
 * The device itself has no such failure mode (its save lane writes app-private
 * files), so this is a PORT-host guard, never a guest behaviour:
 *  - `rop6Ph2ProbeStorage(win)` classifies the live store: ok | denied (the
 *    getter throws) | null | read (getItem throws) | quota / write (a 1-byte
 *    probe write throws).
 *  - `rop6Ph2EnsureStorage({ win })`: when the probe fails, an IN-MEMORY
 *    Storage replaces `window.localStorage` for this page (an own,
 *    configurable accessor; read back to prove it took). Every existing
 *    reader (`typeof localStorage`, readRoP6Save, the play loop's autosave,
 *    the transfer legs, the theater .dat) then works unchanged for the
 *    session: the game boots, plays and saves IN MEMORY (Continue works until
 *    the page closes). A readable-but-unwritable store (zero quota, a full
 *    origin) seeds the memory copy, so an existing save can still continue.
 *  - the player is TOLD: a port-UI notice over the top of the frame
 *    (pointer-events none: it never eats a canvas touch), shown on every
 *    non-play screen, for the first seconds of play, and briefly after each
 *    in-memory autosave. Published as canvas.dataset.rop6Ph2Store /
 *    rop6Ph2Notice. The wording is a PORT-UI string (like the host's own
 *    notify() lines), never shipped game text.
 * Pack 6 uses no IndexedDB and no sessionStorage (grep of src/app.js pack-6
 * host, src/game/rop6, src/render/rop6, src/ui/rop6), so their denial cannot
 * stop it; nothing here adds either.
 */

export const ROP6_PH2_STORAGE_PROBE_KEY = 'roomofprey6.ph2.probe';

/** PORT-UI notice (Korean, the pack's language). */
export const ROP6_PH2_STORAGE_NOTICE = '이 브라우저는 저장소를 쓸 수 없어 이번 접속 동안만 저장됩니다. 창을 닫으면 진행 상황이 사라집니다.';

/** How long the notice stays up after entering play / after an in-memory autosave (ms). */
export const ROP6_PH2_NOTICE_PLAY_MS = 8000;
export const ROP6_PH2_NOTICE_SAVE_MS = 4000;

const errName = (e) => String((e && (e.name || e.code)) || 'Error').slice(0, 40);

/** A write that failed because the origin's quota is full or zero
 *  (Chrome/Safari QuotaExceededError / legacy code 22; Firefox code 1014). */
export function rop6Ph2IsQuotaError(e) {
  if (!e) return false;
  const n = String(e.name || '');
  return n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014;
}

/**
 * A Web-Storage-shaped in-memory store (getItem/setItem/removeItem/clear/key/
 * length; values are stringified like Web Storage; insertion order is the key
 * order). `seed` (optional) is a readable store whose keys are copied once.
 */
export function createRoP6MemoryStorage(seed = null) {
  const map = new Map();
  if (seed) {
    try {
      const n = Number(seed.length) || 0;
      for (let i = 0; i < n; i += 1) {
        const k = seed.key(i);
        if (k === null || k === undefined || k === ROP6_PH2_STORAGE_PROBE_KEY) continue;
        const v = seed.getItem(k);
        if (v !== null && v !== undefined) map.set(String(k), String(v));
      }
    } catch { /* a store that cannot even be listed seeds nothing */ }
  }
  const store = {
    getItem(k) {
      const key = String(k);
      return map.has(key) ? map.get(key) : null;
    },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    key(i) {
      const n = Number(i);
      if (!Number.isInteger(n) || n < 0 || n >= map.size) return null;
      let j = 0;
      for (const k of map.keys()) { if (j === n) return k; j += 1; }
      return null;
    },
    get length() { return map.size; },
  };
  Object.defineProperty(store, 'rop6Ph2Memory', { value: true });
  return store;
}

/**
 * Classify the live store (never throws).
 * @returns {{ok: boolean, kind: 'ok'|'denied'|'null'|'read'|'quota'|'write', reason: string|null, store: object|null, readable: object|null}}
 */
export function rop6Ph2ProbeStorage(win) {
  let s;
  try {
    s = win ? win.localStorage : undefined;
  } catch (e) {
    return { ok: false, kind: 'denied', reason: `denied:${errName(e)}`, store: null, readable: null };
  }
  if (!s || typeof s.getItem !== 'function' || typeof s.setItem !== 'function') {
    return { ok: false, kind: 'null', reason: s === null || s === undefined ? 'null' : 'not-a-store', store: null, readable: null };
  }
  try {
    s.getItem(ROP6_PH2_STORAGE_PROBE_KEY);
  } catch (e) {
    return { ok: false, kind: 'read', reason: `read:${errName(e)}`, store: null, readable: null };
  }
  try {
    s.setItem(ROP6_PH2_STORAGE_PROBE_KEY, '1');
    s.removeItem(ROP6_PH2_STORAGE_PROBE_KEY);
  } catch (e) {
    const quota = rop6Ph2IsQuotaError(e);
    return { ok: false, kind: quota ? 'quota' : 'write', reason: `${quota ? 'quota' : 'write'}:${errName(e)}`, store: null, readable: s };
  }
  return { ok: true, kind: 'ok', reason: null, store: s, readable: s };
}

/**
 * Make `win.localStorage` usable for this page. Idempotent per window.
 * @returns {{mode: 'local'|'memory'|'unavailable', kind: string, reason: string|null, store: object|null}}
 */
export function rop6Ph2EnsureStorage({ win } = {}) {
  if (win && win.__rop6Ph2Storage) return win.__rop6Ph2Storage;
  const probe = rop6Ph2ProbeStorage(win);
  let result;
  if (probe.ok) {
    result = { mode: 'local', kind: 'ok', reason: null, store: probe.store };
  } else {
    const mem = createRoP6MemoryStorage(probe.readable);
    let took = false;
    try {
      Object.defineProperty(win, 'localStorage', { configurable: true, enumerable: true, get: () => mem });
      took = win.localStorage === mem;
    } catch { took = false; }
    result = took
      ? { mode: 'memory', kind: probe.kind, reason: probe.reason, store: mem }
      : { mode: 'unavailable', kind: probe.kind, reason: `${probe.reason}:redefine-refused`, store: null };
  }
  if (win) {
    try { Object.defineProperty(win, '__rop6Ph2Storage', { value: result, configurable: true }); } catch { /* frozen window: the probe re-runs */ }
  }
  return result;
}

/**
 * Notice visibility as a pure function of what the canvas oracle shows.
 * @param {{mode: string, state: string, playSinceMs: number|null, saveSinceMs: number|null}} s
 */
export function rop6Ph2NoticeVisible({ mode, state, playSinceMs = null, saveSinceMs = null } = {}) {
  if (mode !== 'memory' && mode !== 'unavailable') return false;
  if (state !== 'play') return true;
  if (playSinceMs !== null && playSinceMs < ROP6_PH2_NOTICE_PLAY_MS) return true;
  if (saveSinceMs !== null && saveSinceMs < ROP6_PH2_NOTICE_SAVE_MS) return true;
  return false;
}

/**
 * Mount the notice over the top of the canvas frame (the `.frame-wrap` parent
 * is position:relative). It reacts to canvas.dataset.rop6State / rop6Save
 * through a filtered MutationObserver (no per-frame work in the host loop).
 * @returns {{el: HTMLElement|null, update: Function, stop: Function}}
 */
export function rop6Ph2MountStorageNotice({ doc, canvas, storage, now = () => Date.now(), text = ROP6_PH2_STORAGE_NOTICE } = {}) {
  const none = { el: null, update: () => false, stop: () => {} };
  if (!doc || !canvas || !storage || storage.mode === 'local') return none;
  const host = canvas.parentElement;
  if (!host) return none;
  let el = doc.getElementById('rop6-ph2-notice');
  if (!el) {
    el = doc.createElement('div');
    el.id = 'rop6-ph2-notice';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.style.cssText = 'position:absolute;left:0;right:0;top:0;z-index:6;pointer-events:none;'
      + 'padding:4px 8px;font:13px/1.35 sans-serif;color:#fff;background:rgba(150,40,40,0.86);'
      + 'text-align:center;word-break:keep-all;transition:opacity .3s;';
    host.appendChild(el);
  }
  el.textContent = text;
  let playAt = null;
  let saveAt = null;
  let lastSave = canvas.dataset.rop6Save || '';
  let lastShown = null;
  let timer = 0;
  // The host re-assigns rop6Save every frame once a save landed (same value),
  // so this runs per frame: it only READS until the visibility changes.
  const update = () => {
    const state = canvas.dataset.rop6State || 'boot';
    const t = now();
    if (state === 'play' && playAt === null) playAt = t;
    if (state !== 'play') playAt = null;
    const save = canvas.dataset.rop6Save || '';
    if (save !== lastSave) { lastSave = save; if (save) saveAt = t; }
    const shown = rop6Ph2NoticeVisible({ mode: storage.mode, state, playSinceMs: playAt === null ? null : t - playAt, saveSinceMs: saveAt === null ? null : t - saveAt });
    if (shown !== lastShown) {
      lastShown = shown;
      el.style.opacity = shown ? '1' : '0';
      el.setAttribute('data-rop6-ph2-notice', shown ? 'shown' : 'hidden');
      canvas.dataset.rop6Ph2Notice = shown ? 'shown' : 'hidden';
    }
    // a timed window closes without any attribute change: re-check while one is open
    if (shown && state === 'play' && !timer) timer = setTimeout(() => { timer = 0; update(); }, 500);
    return shown;
  };
  let mo = null;
  try {
    const MO = doc.defaultView && doc.defaultView.MutationObserver;
    if (typeof MO === 'function') {
      mo = new MO(update);
      mo.observe(canvas, { attributes: true, attributeFilter: ['data-rop6-state', 'data-rop6-save'] });
    }
  } catch { mo = null; }
  update();
  return {
    el,
    update,
    stop() { if (mo) mo.disconnect(); if (timer) clearTimeout(timer); timer = 0; },
  };
}
