// @ts-check
/**
 * Pack-neutral browser shell kernel (Rewrite Wave 1 Step 1A).
 *
 * Cohesive DOM/viewport/input/orientation/fullscreen/error-boundary helpers for
 * the shared runtime. Contains ZERO pack imports: it talks only to the shared
 * shell UI helpers, the pure viewport primitive, and the game registry's
 * orientation/active-pack accessors. `host-shell.js` stays the legacy browser
 * host for Packs 1-6 until Waves 2-4 cut over.
 */

import { getPackOrientation } from '../game/active-pack.js';
import { frameErrorText } from '../ui/frame-shell.js';
import { clientToLogical } from '../platform/primitives/viewport.js';

/**
 * Request-generation gate: guards every post-await state commit so a stale
 * async boot/render/action can never overwrite newer host state.
 * @returns {{
 *   issue: () => number,
 *   isCurrent: (token: number) => boolean,
 *   current: () => number,
 * }}
 */
export function createGate() {
  let generation = 0;
  return {
    issue() {
      generation += 1;
      return generation;
    },
    isCurrent(token) {
      return Number.isInteger(token) && token === generation && token > 0;
    },
    current() {
      return generation;
    },
  };
}

/**
 * Synchronously stamp `html[data-inspect]` and (when `setDataPack === true`)
 * `html[data-pack]` before first paint so pack-scoped layout CSS applies with
 * zero flash. Packs 1, 2, 4, 5, 6 set `data-pack`; Pack 3 omits it.
 * @param {{
 *   pack?: any,
 *   inspect?: boolean,
 *   setDataPack?: boolean,
 *   doc?: any,
 * }} [options]
 * @returns {boolean}
 */
export function applyPackDocumentAttributes({
  pack = null,
  inspect = false,
  setDataPack = true,
  doc = globalThis.document ?? null,
} = {}) {
  try {
    const root = doc?.documentElement;
    if (!root || typeof root.setAttribute !== 'function') return false;
    root.setAttribute('data-inspect', inspect ? '1' : '0');
    if (setDataPack === true && pack && Number.isInteger(pack.id)) {
      root.setAttribute('data-pack', String(pack.id));
    }
    return true;
  } catch {
    /* expected: non-DOM harness or read-only documentElement */
    return false;
  }
}

/**
 * Halt/error boundary message: explicit not-ported-yet halt errors get the
 * boundary notice; every other runtime exception gets the generic error notice.
 * @param {any} error
 * @returns {string}
 */
export function boundaryMessage(error) {
  const name = typeof error?.name === 'string' ? error.name : '';
  if (name === 'OpeningHaltError' || name === 'GameHaltError' || error?.isHaltBoundary === true) {
    return '미구현 구간에서 멈췄습니다';
  }
  return '오류가 발생했습니다';
}

/**
 * Native `onWindowFocusChanged` (classes.dex offset 0x3dacc) pauses nothing when the
 * page remains visible; only an actual hidden state pauses packs 1-5.
 * @param {number | { id?: number } | null} [packOrId]
 * @param {{ hidden?: boolean } | null} [doc]
 * @returns {boolean}
 */
export function shouldSkipVisibleBlurForFocusLoss(
  packOrId = null,
  doc = globalThis.document ?? null,
) {
  try {
    const packId = typeof packOrId === 'number'
      ? (Number.isInteger(packOrId) ? packOrId : null)
      : (packOrId && typeof packOrId === 'object' && Number.isInteger(packOrId.id) ? packOrId.id : null);
    if (packId !== 1 && packId !== 2 && packId !== 3 && packId !== 4 && packId !== 5) {
      return false;
    }
    return Boolean(doc && doc.hidden === false);
  } catch {
    /* expected: non-DOM harness */
    return false;
  }
}

/**
 * Clamp a logical point into `[0, logicalW - 1] x [0, logicalH - 1]`.
 * Accepts either `(point, logicalW = 240, logicalH = 400)` or
 * `(x, y, logicalW = 240, logicalH = 400)`. Returns `null` for non-finite inputs.
 * @param {any} pointOrX
 * @param {any} [arg2]
 * @param {any} [arg3]
 * @param {any} [arg4]
 * @returns {{ x: number, y: number } | null}
 */
export function clampTouchToFrame(pointOrX, arg2, arg3, arg4) {
  let x;
  let y;
  let logicalW;
  let logicalH;
  if (pointOrX && typeof pointOrX === 'object') {
    x = pointOrX.x;
    y = pointOrX.y;
    logicalW = Number.isFinite(arg2) && arg2 > 0 ? arg2 : 240;
    logicalH = Number.isFinite(arg3) && arg3 > 0 ? arg3 : 400;
  } else {
    x = pointOrX;
    y = arg2;
    logicalW = Number.isFinite(arg3) && arg3 > 0 ? arg3 : 240;
    logicalH = Number.isFinite(arg4) && arg4 > 0 ? arg4 : 400;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.min(logicalW - 1, Math.max(0, Math.floor(x))),
    y: Math.min(logicalH - 1, Math.max(0, Math.floor(y))),
  };
}

/**
 * @param {number | null} packId
 * @param {number} logicalW
 * @param {number} logicalH
 * @param {any} surface
 * @returns {boolean}
 */
function hasNativeRop2DisplayAdapter(packId, logicalW, logicalH, surface) {
  return packId === 2 && logicalW === 240 && logicalH === 400
    && typeof surface?.rop2DisplayPoint === 'function';
}

/**
 * Pack 2's installed display adapter owns the native float32 projection at
 * the native logical size. Honor it duck-typed (no pack import in this
 * shared kernel), failing closed on invalid rect/coordinates/result.
 * @param {any} event
 * @param {any} surface
 * @param {number} logicalW
 * @param {number} logicalH
 * @returns {{ x: number, y: number } | null}
 */
function projectWithRop2DisplayAdapter(event, surface, logicalW, logicalH) {
  const rect = surface?.getBoundingClientRect?.();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
  const adapted = surface.rop2DisplayPoint(event);
  if (!adapted || !Number.isFinite(adapted.x) || !Number.isFinite(adapted.y)) return null;
  return clampTouchToFrame(adapted, logicalW, logicalH);
}

/**
 * Project a pointer event onto integer logical coordinates `(logicalW x logicalH)`.
 * Fails closed to `null` when the surface rect is zero/invalid or coordinates
 * are non-finite. Packs 1-3 (and explicit `clamp`) clamp to the frame. Pack 2
 * at the native 240x400 size delegates to the surface's installed
 * `rop2DisplayPoint` adapter when present; all other callers keep the
 * generic projection.
 * @param {any} event
 * @param {number} [logicalW]
 * @param {number} [logicalH]
 * @param {{ surface?: any, clamp?: boolean, packId?: number | null }} [options]
 * @returns {{ x: number, y: number } | null}
 */
export function eventLogicalPoint(event, logicalW = 240, logicalH = 400, options = {}) {
  if (!event) return null;
  const surface = options.surface ?? event.currentTarget ?? event.target ?? null;
  const packId = typeof options.packId === 'number' && Number.isInteger(options.packId) ? options.packId : null;
  if (hasNativeRop2DisplayAdapter(packId, logicalW, logicalH, surface)) {
    return projectWithRop2DisplayAdapter(event, surface, logicalW, logicalH);
  }
  const rect = surface?.getBoundingClientRect?.();
  const point = clientToLogical(event.clientX, event.clientY, rect, logicalW, logicalH);
  if (!point) return null;
  const clamp = options.clamp === true || packId === 1 || packId === 2 || packId === 3;
  if (clamp) return clampTouchToFrame(point, logicalW, logicalH);
  return { x: Math.floor(point.x), y: Math.floor(point.y) };
}

/** Primary pointer button only (touch and left click carry button 0). @param {any} event @returns {boolean} */
export function isPrimaryPointerButton(event) {
  return Boolean(event && event.button === 0);
}

/** Editable controls keep keyboard input so typing is never stolen by gameplay. @param {any} target @returns {boolean} */
export function isEditableKeyTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable === true;
}

/**
 * Plain unmodified non-repeat Escape press outside editable inputs.
 * @param {any} event
 * @param {any} [doc]
 * @returns {boolean}
 */
export function isPlainEscapeKey(event, doc = globalThis.document ?? null) {
  if (!event || event.repeat || event.key !== 'Escape') return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  if (isEditableKeyTarget(event.target)) return false;
  return !(doc && isEditableKeyTarget(doc.activeElement));
}

/** Selector-owned key remembering the last played series entry (see `src/ui/game-select.js`). */
const SERIES_LAST_KEY = 'roomofprey.series.last';

/**
 * Parse a pack id candidate into a valid series id (`1..99`), else `null`.
 * @param {any} value
 * @returns {number | null}
 */
function parseSeriesPackId(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const id = Number(value);
  return Number.isInteger(id) && id >= 1 && id <= 99 ? id : null;
}

/**
 * Best-effort: remember the pack being left as the series selector's last
 * entry, so returning from any pack marks its card `최근 플레이`. Skipped
 * for `?inspect` diagnostics and whenever no valid pack id can be resolved
 * (explicit `packId`, else `html[data-pack]`, else `?game=`); storage
 * failures (sandboxed/restricted) never block navigation.
 * @param {{ locationObj: any, doc: any, storage: any, packId: any }} args
 * @returns {void}
 */
function recordSeriesLastPack({ locationObj, doc, storage, packId }) {
  try {
    const search = typeof locationObj?.search === 'string' ? locationObj.search : '';
    const params = new URLSearchParams(search);
    if (params.has('inspect')) return;
    const explicit = Number.isInteger(packId) ? parseSeriesPackId(packId) : null;
    const resolved = explicit
      ?? parseSeriesPackId(doc?.documentElement?.dataset?.pack)
      ?? parseSeriesPackId(params.get('game'));
    if (resolved === null || !storage || typeof storage.setItem !== 'function') return;
    storage.setItem(SERIES_LAST_KEY, String(resolved));
  } catch {
    /* expected: sandboxed/restricted storage never blocks navigation */
  }
}

/**
 * Navigate cleanly back to the pack selector (`/` or subpath `/roomofprey/`),
 * clearing `?game=...` without closing the browser tab. Before navigating,
 * records the departing pack under `roomofprey.series.last` (see
 * `recordSeriesLastPack`); existing `{ locationObj }` callers keep working.
 * @param {{
 *   locationObj?: any,
 *   doc?: any,
 *   storage?: any,
 *   packId?: number | null,
 * }} [options]
 * @returns {boolean}
 */
export function navigateToPackSelector({
  locationObj = globalThis.location ?? null,
  doc = globalThis.document ?? null,
  storage = globalThis.localStorage ?? null,
  packId = null,
} = {}) {
  if (!locationObj || typeof locationObj !== 'object') return false;
  recordSeriesLastPack({ locationObj, doc, storage, packId });
  const target = typeof locationObj.pathname === 'string' && locationObj.pathname.length > 0
    ? locationObj.pathname
    : '?select=1';
  try {
    if (typeof locationObj.assign === 'function') {
      locationObj.assign(target);
      return true;
    }
    if ('href' in locationObj) {
      locationObj.href = target;
      return true;
    }
    return false;
  } catch {
    /* expected: restricted location in sandboxed/mocked environment */
    return false;
  }
}

/**
 * @param {any} doc
 * @param {string} id
 * @returns {any}
 */
function getDomRef(doc, id) {
  try {
    return typeof doc?.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    /* expected: non-DOM harness */
    return null;
  }
}

/**
 * @param {any} doc
 * @param {string} selector
 * @returns {any}
 */
function queryDomRef(doc, selector) {
  try {
    return typeof doc?.querySelector === 'function' ? doc.querySelector(selector) : null;
  } catch {
    /* expected: non-DOM harness */
    return null;
  }
}

/**
 * Collect the shared page refs the runtime shell owns.
 * @param {any} doc
 * @returns {{
 *   canvas: any,
 *   ctx: any,
 *   statusEl: any,
 *   liveEl: any,
 *   frameWrap: any,
 *   frameErrorEl: any,
 *   startBtn: any,
 *   newcycleBtn: any,
 *   inspectorEl: any,
 * }}
 */
export function collectShellDomRefs(doc) {
  const canvas = getDomRef(doc, 'game');
  let ctx = null;
  try {
    ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  } catch {
    /* expected: headless stub canvas without 2d context */
    ctx = null;
  }
  return {
    canvas,
    ctx,
    statusEl: getDomRef(doc, 'status'),
    liveEl: getDomRef(doc, 'dialogue-live'),
    frameWrap: queryDomRef(doc, '.frame-wrap'),
    frameErrorEl: getDomRef(doc, 'frame-error'),
    startBtn: getDomRef(doc, 'btn-start'),
    newcycleBtn: getDomRef(doc, 'btn-newcycle'),
    inspectorEl: getDomRef(doc, 'inspector'),
  };
}

/**
 * @param {any} title
 * @param {any} detail
 * @returns {string}
 */
function normalizeErrorDetail(title, detail) {
  if (typeof detail === 'string' && detail.trim().length > 0) {
    return `${String(title ?? '').trim()}: ${detail.trim()}`;
  }
  return String(title ?? '');
}

/**
 * @param {any} el
 * @param {any} win
 * @returns {void}
 */
function bindReloadRetryControl(el, win) {
  const retry = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null;
  if (!retry) return;
  retry.hidden = false;
  try {
    retry.textContent = '다시 불러오기';
  } catch {
    /* expected: read-only label in stub */
  }
  if (retry.dataset && !retry.dataset.bound) {
    retry.dataset.bound = '1';
    retry.addEventListener?.('click', () => {
      try {
        (win?.location ?? globalThis.location)?.reload?.();
      } catch {
        /* expected: non-browser harness */
      }
    });
  }
}

/**
 * In-frame boundary controller (show/hide/report) over `#frame-error`.
 * @param {{
 *   doc: any,
 *   win: any,
 *   frameErrorEl?: any,
 *   gate: { isCurrent: (token: number) => boolean },
 *   notify: (message: string) => void,
 * }} options
 * @returns {{
 *   showFrameError: (title: string, detail?: any) => boolean,
 *   hideFrameError: () => boolean,
 *   reportError: (error: unknown, token?: number) => void,
 * }}
 */
export function createFrameErrorController({ doc, win, frameErrorEl, gate, notify }) {
  /** @param {any} title @param {any} [detail] @returns {boolean} */
  function showFrameError(title, detail = null) {
    try {
      getDomRef(doc, 'boot-loading')?.remove?.();
    } catch {
      /* expected: boot loading node already removed */
    }
    try {
      const el = frameErrorEl ?? getDomRef(doc, 'frame-error');
      if (!el) return false;
      const recovery = typeof detail === 'object' && detail !== null
        ? (detail.retryAction ?? detail.recovery ?? 'reload')
        : 'reload';
      const combined = normalizeErrorDetail(title, detail);
      const textNode = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-text]') : null;
      if (textNode) textNode.textContent = frameErrorText(combined, { recovery });
      el.hidden = false;
      bindReloadRetryControl(el, win);
      const cont = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null;
      if (cont) cont.hidden = recovery === 'reload';
      return true;
    } catch {
      /* expected: non-DOM harness */
      return false;
    }
  }

  function hideFrameError() {
    try {
      const el = frameErrorEl ?? getDomRef(doc, 'frame-error');
      if (!el) return false;
      el.hidden = true;
      return true;
    } catch {
      /* expected: non-DOM harness */
      return false;
    }
  }

  /** @param {unknown} error @param {number} [token] @returns {void} */
  function reportError(error, token) {
    if (token !== undefined && !gate.isCurrent(token)) return;
    const prefix = boundaryMessage(error);
    const detail = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : (error !== undefined && error !== null ? String(error) : '');
    notify(detail ? `${prefix}: ${detail}` : prefix);
    showFrameError(prefix, detail);
  }

  return { showFrameError, hideFrameError, reportError };
}

/**
 * Screen-orientation lock controller mirroring the pack's native lock.
 * @param {{ pack: any, win: any }} options
 * @returns {{
 *   lockActiveOrientation: () => Promise<boolean>,
 *   isOrientationLockHeld: () => boolean,
 * }}
 */
export function createOrientationController({ pack, win }) {
  let held = false;

  function lockActiveOrientation() {
    const wanted = getPackOrientation(pack);
    try {
      const api = win?.screen?.orientation ?? null;
      if (!api || typeof api.lock !== 'function') return Promise.resolve(false);
      const result = api.lock(wanted);
      if (result && typeof result.then === 'function') {
        return result.then(
          () => {
            held = true;
            return true;
          },
          () => false,
        );
      }
      held = true;
      return Promise.resolve(true);
    } catch {
      /* expected: Screen Orientation API unsupported or rejected */
      return Promise.resolve(false);
    }
  }

  return {
    lockActiveOrientation,
    isOrientationLockHeld: () => held,
  };
}

/**
 * @param {any} doc
 * @returns {boolean}
 */
function isDocumentFullscreen(doc) {
  try {
    return Boolean(doc?.fullscreenElement || doc?.webkitFullscreenElement);
  } catch {
    /* expected: non-DOM harness */
    return false;
  }
}

/**
 * @param {any} pack
 * @param {any} win
 * @returns {void}
 */
function lockEscapeWhileFullscreen(pack, win) {
  try {
    if (pack?.id !== 1) return;
    const kbd = win?.navigator?.keyboard ?? null;
    if (kbd && typeof kbd.lock === 'function') {
      const held = kbd.lock(['Escape']);
      if (held && typeof held.catch === 'function') held.catch(() => {});
    }
  } catch {
    /* expected: Keyboard Lock API unsupported */
  }
}

/**
 * @param {{ pack: any, doc: any, win: any }} options
 * @returns {void}
 */
function bindFullscreenEscapeGuard({ pack, doc, win }) {
  if (pack?.id !== 1 || !doc || typeof doc.addEventListener !== 'function') return;
  try {
    doc.addEventListener('fullscreenchange', () => {
      if (isDocumentFullscreen(doc)) return;
      try {
        const kbd = win?.navigator?.keyboard ?? null;
        if (kbd && typeof kbd.unlock === 'function') kbd.unlock();
      } catch {
        /* expected: Keyboard Lock unlock best-effort */
      }
    });
  } catch {
    /* expected: non-DOM harness */
  }
}

/**
 * @param {any} doc
 * @param {() => void} failNotice
 * @returns {any}
 */
function exitDocumentFullscreen(doc, failNotice) {
  const done = typeof doc.exitFullscreen === 'function'
    ? doc.exitFullscreen()
    : (typeof doc.webkitExitFullscreen === 'function' ? doc.webkitExitFullscreen() : null);
  if (done && typeof done.catch === 'function') done.catch(failNotice);
  return done ?? null;
}

/**
 * @param {any} doc
 * @param {() => void} failNotice
 * @param {() => Promise<boolean>} lockActiveOrientation
 * @param {any} pack
 * @param {any} win
 * @returns {any}
 */
function enterDocumentFullscreen(doc, failNotice, lockActiveOrientation, pack, win) {
  const root = doc.documentElement;
  const canFull = doc.fullscreenEnabled === true
    || doc.webkitFullscreenEnabled === true
    || typeof root?.requestFullscreen === 'function'
    || typeof root?.webkitRequestFullscreen === 'function';
  if (!canFull) {
    failNotice();
    return null;
  }
  const attempt = typeof root.requestFullscreen === 'function'
    ? root.requestFullscreen()
    : root.webkitRequestFullscreen();
  if (attempt && typeof attempt.then === 'function') {
    attempt.then(() => {
      lockActiveOrientation();
      lockEscapeWhileFullscreen(pack, win);
    }, failNotice);
    return attempt;
  }
  lockActiveOrientation();
  lockEscapeWhileFullscreen(pack, win);
  return attempt ?? null;
}

/**
 * @param {{
 *   pack: any,
 *   doc: any,
 *   win: any,
 *   notify: (message: string) => void,
 *   lockActiveOrientation: () => Promise<boolean>,
 * }} options
 * @returns {(options?: { silent?: boolean }) => any}
 */
export function createFullscreenController({ pack, doc, win, notify, lockActiveOrientation }) {
  bindFullscreenEscapeGuard({ pack, doc, win });

  return function toggleFullscreen(options = {}) {
    const silent = options?.silent === true;
    const failNotice = () => {
      if (silent) return;
      try {
        notify('전체화면을 사용할 수 없습니다.');
      } catch {
        /* expected: status element absent */
      }
    };
    try {
      if (!doc) {
        failNotice();
        return null;
      }
      if (isDocumentFullscreen(doc)) return exitDocumentFullscreen(doc, failNotice);
      return enterDocumentFullscreen(doc, failNotice, lockActiveOrientation, pack, win);
    } catch {
      /* expected: fullscreen rejected outside user gesture or unsupported */
      failNotice();
      return null;
    }
  };
}

/**
 * @param {any} win
 * @returns {boolean}
 */
function isCoarsePointerDevice(win) {
  try {
    return win?.matchMedia?.('(pointer: coarse)')?.matches === true;
  } catch {
    /* expected: matchMedia unsupported in test harness */
    return false;
  }
}

/**
 * Immersive first-gesture fullscreen + orientation lock (coarse pointers only).
 * @param {{
 *   doc: any,
 *   win: any,
 *   orientation: { isOrientationLockHeld: () => boolean, lockActiveOrientation: () => Promise<boolean> },
 *   toggleFullscreen: (options?: { silent?: boolean }) => any,
 * }} options
 * @returns {(options?: { signal?: any }) => boolean}
 */
export function createFirstGestureImmersive({ doc, win, orientation, toggleFullscreen }) {
  let installed = false;
  let fullscreenRequested = false;

  /** @param {any} event @returns {void} */
  const attemptImmersive = (event) => {
    try {
      if (event && event.isTrusted === false) return;
      if (orientation.isOrientationLockHeld()) return;
      if (isDocumentFullscreen(doc)) {
        const held = orientation.lockActiveOrientation();
        if (held && typeof held.catch === 'function') held.catch(() => {});
        return;
      }
      if (fullscreenRequested) return;
      fullscreenRequested = true;
      const done = toggleFullscreen({ silent: true });
      if (done && typeof done.catch === 'function') done.catch(() => {});
    } catch {
      /* expected: user-gesture fullscreen or orientation lock rejected */
    }
  };

  const onFullscreenChange = () => {
    if (!isDocumentFullscreen(doc)) {
      fullscreenRequested = false;
      return;
    }
    if (!orientation.isOrientationLockHeld()) {
      const held = orientation.lockActiveOrientation();
      if (held && typeof held.catch === 'function') held.catch(() => {});
    }
  };

  return function installFirstGestureImmersive({ signal = null } = {}) {
    if (installed || signal?.aborted) return false;
    if (!doc || typeof doc.addEventListener !== 'function') return false;
    if (!isCoarsePointerDevice(win)) return false;
    installed = true;
    const opts = signal ? { signal } : undefined;
    try { doc.addEventListener('pointerup', attemptImmersive, opts); } catch { /* expected: non-DOM harness */ }
    try { doc.addEventListener('click', attemptImmersive, opts); } catch { /* expected: non-DOM harness */ }
    try { doc.addEventListener('fullscreenchange', onFullscreenChange, opts); } catch { /* expected: non-DOM harness */ }
    if (signal && typeof signal.addEventListener === 'function') {
      signal.addEventListener('abort', () => {
        installed = false;
        fullscreenRequested = false;
      }, { once: true });
    }
    return true;
  };
}
