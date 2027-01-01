// @ts-check
/**
 * Shared Browser Host Shell (`E5` §2.3, Phase 2C Wave 1).
 *
 * Pack-neutral DOM/viewport/input/orientation/fullscreen/error boundary for
 * lazily booted packs (`src/packs/rop{1..6}/index.js`). Contains ZERO pack
 * imports; communicates only with pure platform modules, shared shell UI
 * helpers, and `src/game/registry.js` orientation/active-pack accessors.
 */

import { getPackOrientation, setActiveGamePack } from '../../game/active-pack.js';
import { frameErrorText, isInspectMode } from '../../ui/frame-shell.js';
import { installHostGestureBoundary, observeHostLayout } from '../../ui/gesture-gate.js';

/**
 * @typedef {{x: number, y: number}} LogicalPoint
 * @typedef {{clientX?: number, clientY?: number, button?: number, type?: string, target?: unknown, currentTarget?: unknown, rop1GuestPoint?: LogicalPoint | null, rop2GuestPoint?: LogicalPoint | null, rop3GuestPoint?: LogicalPoint | null}} PointerEventLike
 * @typedef {{id?: number, orientation?: string, logical?: {width?: number, height?: number}}} HostPackLike
 * @typedef {{packId?: number | null, surface?: any, clamp?: boolean}} EventLogicalOptions
 */

/**
 * Request-generation gate: guards every post-await state commit so a stale
 * async boot/render/action can never overwrite newer host state.
 */
export function createGate() {
  let generation = 0;
  return {
    issue() {
      generation += 1;
      return generation;
    },
    /** @param {number} token @returns {boolean} */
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
 * @param {{pack?: HostPackLike | null, inspect?: boolean, setDataPack?: boolean, doc?: Document | null}} [options]
 * @returns {boolean}
 */
export function applyPackDocumentAttributes({
  pack = null,
  inspect = false,
  setDataPack = true,
  doc = typeof document !== 'undefined' ? document : null,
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
 * @param {unknown} error
 * @returns {string}
 */
export function boundaryMessage(error) {
  const errLike = /** @type {{name?: unknown, isHaltBoundary?: unknown}} */ (error);
  const name = typeof errLike?.name === 'string' ? errLike.name : '';
  if (name === 'OpeningHaltError' || name === 'GameHaltError' || errLike?.isHaltBoundary === true) {
    return '미구현 구간에서 멈췄습니다';
  }
  return '오류가 발생했습니다';
}

/*
 * Native `onWindowFocusChanged` (classes.dex @0x3dacc) pauses nothing when the
 * page remains visible; only an actual hidden state pauses packs 1–5.
 */
/**
 * @param {number | { id?: number } | null} [packOrId]
 * @param {{ hidden?: boolean } | null} [doc]
 * @returns {boolean}
 */
export function shouldSkipVisibleBlurForFocusLoss(
  packOrId = null,
  doc = typeof document !== 'undefined' ? document : null,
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
 * @param {{x: number, y: number} | number} pointOrX
 * @param {number} [arg2]
 * @param {number} [arg3]
 * @param {number} [arg4]
 * @returns {LogicalPoint | null}
 */
export function clampTouchToFrame(pointOrX, arg2, arg3, arg4) {
  let x;
  let y;
  let logicalW;
  let logicalH;
  if (pointOrX && typeof pointOrX === 'object') {
    x = pointOrX.x;
    y = pointOrX.y;
    logicalW = Number.isFinite(arg2) && (/** @type {number} */ (arg2)) > 0 ? arg2 : 240;
    logicalH = Number.isFinite(arg3) && (/** @type {number} */ (arg3)) > 0 ? arg3 : 400;
  } else {
    x = pointOrX;
    y = arg2;
    logicalW = Number.isFinite(arg3) && (/** @type {number} */ (arg3)) > 0 ? arg3 : 240;
    logicalH = Number.isFinite(arg4) && (/** @type {number} */ (arg4)) > 0 ? arg4 : 400;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    x: Math.min((/** @type {number} */ (logicalW)) - 1, Math.max(0, Math.floor(/** @type {number} */ (x)))),
    y: Math.min((/** @type {number} */ (logicalH)) - 1, Math.max(0, Math.floor(/** @type {number} */ (y)))),
  };
}

/** @param {PointerEventLike} event @param {number | null | undefined} packId @returns {LogicalPoint | null} */
function cachedGuestPoint(event, packId) {
  if (packId === 1 || packId === 2) return event.rop1GuestPoint ?? event.rop2GuestPoint ?? null;
  if (packId === 3) return event.rop3GuestPoint ?? null;
  return null;
}

/** @param {PointerEventLike} event @param {any} surface @param {number | null | undefined} packId @returns {LogicalPoint | null | undefined} */
function projectViaDisplayAdapter(event, surface, packId) {
  let adapter = null;
  let prop = null;
  if (packId === 1) {
    adapter = surface?.rop1DisplayPoint;
    prop = 'rop1GuestPoint';
  } else if (packId === 2) {
    adapter = surface?.rop2DisplayPoint ?? surface?.rop1DisplayPoint;
    prop = 'rop2GuestPoint';
  } else if (packId === 3) {
    adapter = surface?.rop3DisplayPoint;
    prop = 'rop3GuestPoint';
  }
  if (typeof adapter !== 'function') return undefined;
  const point = adapter(event);
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  if (event.type === 'pointerdown' && Object.isExtensible(event)) {
    const frozen = Object.freeze({ x: point.x, y: point.y });
    Object.defineProperty(event, /** @type {string} */ (prop), { value: frozen });
  }
  return point;
}

/**
 * Project a pointer event onto integer logical coordinates `(logicalW x logicalH)`.
 * Fails closed to `null` when the surface rect is zero/invalid or coordinates
 * are non-finite.
 * @param {PointerEventLike | null | undefined} event
 * @param {number} [logicalW]
 * @param {number} [logicalH]
 * @param {EventLogicalOptions} [options]
 * @returns {LogicalPoint | null}
 */
export function eventLogicalPoint(event, logicalW = 240, logicalH = 400, options = {}) {
  if (!event) return null;
  const packId = Number.isInteger(options.packId) ? options.packId : null;
  const cached = cachedGuestPoint(event, packId);
  if (cached) return cached;

  const surface = options.surface ?? event.currentTarget ?? event.target ?? null;
  const adapted = projectViaDisplayAdapter(event, surface, packId);
  if (adapted !== undefined) return adapted;

  const rect = surface?.getBoundingClientRect?.();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return null;
  if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
  const clamp = options.clamp === true || packId === 1 || packId === 2 || packId === 3;
  const rawX = clamp
    ? (((/** @type {number} */ (event.clientX)) - rect.left) * logicalW) / rect.width
    : (((/** @type {number} */ (event.clientX)) - rect.left) / rect.width) * logicalW;
  const rawY = clamp
    ? (((/** @type {number} */ (event.clientY)) - rect.top) * logicalH) / rect.height
    : (((/** @type {number} */ (event.clientY)) - rect.top) / rect.height) * logicalH;
  if (clamp) {
    return clampTouchToFrame({ x: rawX, y: rawY }, logicalW, logicalH);
  }
  return { x: Math.floor(rawX), y: Math.floor(rawY) };
}

/** Primary pointer button only (touch and left click carry button 0). @param {{button?: number} | null | undefined} event @returns {boolean} */
export function isPrimaryPointerButton(event) {
  return Boolean(event && event.button === 0);
}

/** Editable controls keep keyboard input so typing is never stolen by gameplay. @param {unknown} target @returns {boolean} */
export function isEditableKeyTarget(target) {
  if (!target) return false;
  const t = /** @type {{tagName?: unknown, isContentEditable?: boolean}} */ (target);
  const tag = String(t.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return t.isContentEditable === true;
}

/**
 * Plain unmodified non-repeat Escape press outside editable inputs.
 *
 * @param {KeyboardEvent | { key?: string, repeat?: boolean, ctrlKey?: boolean, altKey?: boolean, metaKey?: boolean, shiftKey?: boolean, target?: EventTarget | null } | null | undefined} event
 * @param {Document | null | undefined} [doc]
 * @returns {boolean}
 */
export function isPlainEscapeKey(event, doc = globalThis.document) {
  if (!event || event.repeat || event.key !== 'Escape') return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return false;
  if (isEditableKeyTarget(event.target)) return false;
  return !(doc && isEditableKeyTarget(doc.activeElement));
}

/** @param {Document | null | undefined} doc @param {string} id @returns {Element | null} */
function getDomRef(doc, id) {
  try {
    return typeof doc?.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    /* expected: non-DOM harness */
    return null;
  }
}

/** @param {Document | null | undefined} doc @param {string} selector @returns {Element | null} */
function queryDomRef(doc, selector) {
  try {
    return typeof doc?.querySelector === 'function' ? doc.querySelector(selector) : null;
  } catch {
    /* expected: non-DOM harness */
    return null;
  }
}

/** @param {Document | null | undefined} doc @returns {{canvas: Element | null, ctx: CanvasRenderingContext2D | null, statusEl: Element | null, liveEl: Element | null, frameWrap: Element | null, frameErrorEl: HTMLElement | null, startBtn: Element | null, newcycleBtn: Element | null, inspectorEl: Element | null}} */
function collectShellDomRefs(doc) {
  const canvas = getDomRef(doc, 'game');
  let ctx = null;
  try {
    ctx = canvas && typeof (/** @type {HTMLCanvasElement} */ (canvas)).getContext === 'function' ? (/** @type {HTMLCanvasElement} */ (canvas)).getContext('2d') : null;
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
    frameErrorEl: /** @type {HTMLElement | null} */ (getDomRef(doc, 'frame-error')),
    startBtn: getDomRef(doc, 'btn-start'),
    newcycleBtn: getDomRef(doc, 'btn-newcycle'),
    inspectorEl: getDomRef(doc, 'inspector'),
  };
}

/** @param {unknown} target @param {unknown} canvas @returns {boolean} */
function isNonMarginControlTarget(target, canvas) {
  if (!target || target === canvas) return true;
  const t = /** @type {{tagName?: unknown, isContentEditable?: boolean, closest?: unknown}} */ (target);
  const tag = String(t.tagName ?? '').toUpperCase();
  if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'TEXTAREA'
    || tag === 'SELECT' || tag === 'CANVAS') {
    return true;
  }
  if (t.isContentEditable === true) return true;
  if (typeof t.closest === 'function') {
    try {
      return (/** @type {(selector: string) => unknown} */ (t.closest))(
        'button, a, input, textarea, select, canvas, #frame-error,'
        + ' #panels, #panel-minigame, [data-choice], [data-acquire-pending],'
        + ' [role="alert"], [role="dialog"]',
      ) !== null;
    } catch {
      /* expected: partial DOM shim without selector engine */
      return false;
    }
  }
  return tag !== 'BODY' && tag !== 'MAIN' && tag !== 'DIV' && tag !== 'HTML';
}

/** @param {unknown} title @param {unknown} detail @returns {string} */
function normalizeErrorDetail(title, detail) {
  if (typeof detail === 'string' && detail.trim().length > 0) {
    return `${String(title ?? '').trim()}: ${detail.trim()}`;
  }
  return String(title ?? '');
}

/** @param {HTMLElement} el @param {any} win */
function bindReloadRetryControl(el, win) {
  const retry = /** @type {HTMLElement | null} */ (typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null);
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

/** @param {{doc: Document | null | undefined, win: any, frameErrorEl: HTMLElement | null | undefined, gate: {isCurrent: (token: number) => boolean}, notify: (message: string) => void}} deps */
function createFrameErrorController({ doc, win, frameErrorEl, gate, notify }) {
  /** @param {unknown} title @param {string | {retryAction?: unknown, recovery?: unknown} | null} [detail] @returns {boolean} */
  function showFrameError(title, detail = null) {
    try {
      getDomRef(doc, 'boot-loading')?.remove?.();
    } catch {
      /* expected: boot loading node already removed */
    }
    try {
      const el = frameErrorEl ?? /** @type {HTMLElement | null} */ (getDomRef(doc, 'frame-error'));
      if (!el) return false;
      const recovery = typeof detail === 'object' && detail !== null
        ? (detail.retryAction ?? detail.recovery ?? 'reload')
        : 'reload';
      const combined = normalizeErrorDetail(title, detail);
      const textNode = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-text]') : null;
      if (textNode) textNode.textContent = frameErrorText(combined, { recovery: /** @type {string} */ (recovery) });
      el.hidden = false;
      bindReloadRetryControl(el, win);
      const cont = /** @type {HTMLElement | null} */ (typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null);
      if (cont) cont.hidden = recovery === 'reload';
      return true;
    } catch {
      /* expected: non-DOM harness */
      return false;
    }
  }

  function hideFrameError() {
    try {
      const el = frameErrorEl ?? /** @type {HTMLElement | null} */ (getDomRef(doc, 'frame-error'));
      if (!el) return false;
      el.hidden = true;
      return true;
    } catch {
      /* expected: non-DOM harness */
      return false;
    }
  }

  /** @param {unknown} error @param {number} [token] */
  function reportError(error, token) {
    if (token !== undefined && !gate.isCurrent(token)) return;
    const prefix = boundaryMessage(error);
    const errObj = /** @type {{message?: unknown}} */ (error);
    const detail = error && typeof error === 'object' && typeof errObj.message === 'string'
      ? errObj.message
      : (error !== undefined && error !== null ? String(error) : '');
    notify(detail ? `${prefix}: ${detail}` : prefix);
    showFrameError(prefix, detail);
  }

  return { showFrameError, hideFrameError, reportError };
}

/** @param {{pack?: HostPackLike | null, win: any}} deps @returns {{lockActiveOrientation: () => Promise<boolean>, isOrientationLockHeld: () => boolean}} */
function createOrientationController({ pack, win }) {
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

/** @param {{pack?: HostPackLike | null, doc: Document | null, win: any, notify: (message: string) => void, lockActiveOrientation: () => any}} deps @returns {(options?: {silent?: boolean}) => any} */
function createFullscreenController({ pack, doc, win, notify, lockActiveOrientation }) {
  const lockEscapeWhileFullscreen = () => {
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
  };

  if (pack?.id === 1 && doc && typeof doc.addEventListener === 'function') {
    try {
      doc.addEventListener('fullscreenchange', () => {
        try {
          if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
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

  /** @type {(options?: {silent?: boolean}) => any} */ const toggleFullscreen = function (options = {}) {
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
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        const done = typeof doc.exitFullscreen === 'function'
          ? doc.exitFullscreen()
          : (typeof doc.webkitExitFullscreen === 'function' ? doc.webkitExitFullscreen() : null);
        if (done && typeof done.catch === 'function') done.catch(failNotice);
        return done ?? null;
      }
      const el = doc.documentElement;
      const canFull = doc.fullscreenEnabled === true
        || doc.webkitFullscreenEnabled === true
        || typeof el?.requestFullscreen === 'function'
        || typeof el?.webkitRequestFullscreen === 'function';
      if (!canFull) {
        failNotice();
        return null;
      }
      const attempt = typeof el.requestFullscreen === 'function'
        ? el.requestFullscreen()
        : (/** @type {any} */ (el)).webkitRequestFullscreen();
      if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
          lockActiveOrientation();
          lockEscapeWhileFullscreen();
        }, failNotice);
        return attempt;
      }
      lockActiveOrientation();
      lockEscapeWhileFullscreen();
      return attempt ?? null;
    } catch {
      /* expected: fullscreen rejected outside user gesture or unsupported */
      failNotice();
      return null;
    }
  };
  return toggleFullscreen;
}

/** @param {{pack?: HostPackLike | null, doc: Document | null, canvas: any, defaultW: number, defaultH: number}} deps */
function createInputHelpers({ pack, doc, canvas, defaultW, defaultH }) {
  /** @type {((point: LogicalPoint, event: any) => void) | null} */ let marginTapHandler = null;
  /** @type {((event: any) => void) | null} */ let marginListener = null;

  /** @param {any} optionsOrGesture @param {any} isLiveArg @param {any} pointArg @param {any} releaseArg @returns {any} */
  function bindPackHostInput(optionsOrGesture, isLiveArg, pointArg, releaseArg) {
    const opts = optionsOrGesture && typeof optionsOrGesture === 'object'
      && ('gesture' in optionsOrGesture || 'isLive' in optionsOrGesture)
      ? optionsOrGesture
      : { gesture: optionsOrGesture, isLive: isLiveArg, point: pointArg, release: releaseArg };
    const owner = opts.owner ?? doc;
    const surface = opts.canvas ?? canvas;
    const isLive = typeof opts.isLive === 'function' ? opts.isLive : () => true;
    /** @type {(ev: any) => any} */ const pointFn = typeof opts.point === 'function'
      ? opts.point
      : (ev) => eventLogicalPoint(ev, defaultW, defaultH, { surface, packId: pack?.id ?? null });
    const releaseFn = typeof opts.release === 'function' ? opts.release : () => {};
    /** @type {any} */ let layout = null;
    /** @param {any} ev @returns {any} */
    const pointWithLayout = (ev) => {
      layout?.sample();
      return pointFn(ev);
    };
    const boundary = installHostGestureBoundary({
      owner,
      gesture: opts.gesture,
      frame: opts.frame,
      isLive,
      release: releaseFn,
      ignore: opts.ignore ?? null,
      signal: opts.signal,
      point: pointWithLayout,
    });
    if (surface) {
      layout = observeHostLayout(surface, () => {
        boundary.flush();
      }, { signal: opts.signal });
    }
    if (owner && typeof owner.addEventListener === 'function') {
      const isChromeKey = typeof opts.isChromeKey === 'function' ? opts.isChromeKey : () => false;
      for (const type of ['keydown', 'keyup']) {
        /** @param {any} event */
        const chromeKeyGuard = (event) => {
          if (type === 'keydown' && isChromeKey(event)) return;
          if (isLive()) return;
          event.stopImmediatePropagation?.();
        };
        owner.addEventListener(type, chromeKeyGuard, { capture: true, signal: opts.signal });
      }
    }
    return boundary;
  }

  /** @param {any} fn */
  function setMarginTapHandler(fn) {
    marginTapHandler = typeof fn === 'function' ? fn : null;
    if (!marginTapHandler) {
      if (marginListener && doc && typeof doc.removeEventListener === 'function') {
        try { doc.removeEventListener('pointerdown', marginListener); } catch { /* expected: mocked document during teardown */ }
      }
      marginListener = null;
      return;
    }
    if (marginListener) return;
    if (!doc || typeof doc.addEventListener !== 'function') return;
    marginListener = (event) => {
      try {
        if (!marginTapHandler) return;
        if ((pack?.id === 1 || pack?.id === 3) && !isPrimaryPointerButton(event)) return;
        if (isNonMarginControlTarget(event.target, canvas)) return;
        const rect = canvas?.getBoundingClientRect?.();
        if (!rect || !(rect.width > 0) || !(rect.height > 0)) return;
        const rawX = ((event.clientX - rect.left) * defaultW) / rect.width;
        const rawY = ((event.clientY - rect.top) * defaultH) / rect.height;
        const clamped = clampTouchToFrame({ x: rawX, y: rawY }, defaultW, defaultH);
        if (clamped) marginTapHandler(clamped, event);
      } catch {
        /* expected: margin tap routing is best-effort */
      }
    };
    doc.addEventListener('pointerdown', marginListener);
  }

  function dispose() {
    setMarginTapHandler(null);
  }

  return { bindPackHostInput, setMarginTapHandler, dispose };
}

/** @param {unknown} doc @returns {boolean} */
function isDocumentFullscreen(doc) {
  try {
    const legacyDoc = /** @type {Document & { webkitFullscreenElement?: Element | null }} */ (doc);
    return Boolean(legacyDoc?.fullscreenElement || legacyDoc?.webkitFullscreenElement);
  } catch {
    /* expected: non-DOM harness */
    return false;
  }
}

/** @param {any} win @returns {boolean} */
function isCoarsePointerDevice(win) {
  try {
    return win?.matchMedia?.('(pointer: coarse)')?.matches === true;
  } catch {
    /* expected: matchMedia unsupported in test harness */
    return false;
  }
}

/** @param {{doc: Document | null, win: any, orientation: {isOrientationLockHeld: () => boolean, lockActiveOrientation: () => any}, toggleFullscreen: (options?: {silent?: boolean}) => any}} deps */
function createFirstGestureImmersive({ doc, win, orientation, toggleFullscreen }) {
  let installed = false;
  let fullscreenRequested = false;

  /** @param {any} event */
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

  /** @type {(opts?: {signal?: AbortSignal | null}) => boolean} */ const installFirstGestureImmersive = function ({ signal = null } = {}) {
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
  return installFirstGestureImmersive;
}

/**
 * Create a pack-scoped browser host shell over the shared page DOM (`#game`,
 * `#status`, `#dialogue-live`, `.frame-wrap`, `#frame-error`, etc.).
 * @param {{
 *   pack?: HostPackLike | null,
 *   search?: string,
 *   setDataPack?: boolean,
 *   doc?: Document | null,
 *   win?: (Window & typeof globalThis) | null,
 * }} [options]
 */
export function createHostShell({
  pack,
  search = typeof location !== 'undefined' ? location.search : '',
  setDataPack = true,
  doc = typeof document !== 'undefined' ? document : null,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  const inspect = isInspectMode(search);
  applyPackDocumentAttributes({ pack, inspect, setDataPack, doc });
  if (pack && Number.isInteger(pack.id)) {
    try {
      setActiveGamePack(pack);
    } catch {
      /* expected: unregistered or non-standard pack descriptor in test harness */
    }
  }

  const dom = collectShellDomRefs(doc);
  const gate = createGate();
  let noticeSeq = 0;
  const packWidth = pack?.logical?.width;
  const packHeight = pack?.logical?.height;
  const defaultW = Number.isInteger(packWidth) && (/** @type {number} */ (packWidth)) > 0 ? (/** @type {number} */ (packWidth)) : 240;
  const defaultH = Number.isInteger(packHeight) && (/** @type {number} */ (packHeight)) > 0 ? (/** @type {number} */ (packHeight)) : 400;

  /** @param {unknown} message */
  function notify(message) {
    noticeSeq += 1;
    try {
      if (dom.statusEl) dom.statusEl.textContent = String(message ?? '');
    } catch {
      /* expected: status element absent in test harness */
    }
  }

  const errors = createFrameErrorController({
    doc,
    win,
    frameErrorEl: dom.frameErrorEl,
    gate,
    notify,
  });
  const orientation = createOrientationController({ pack, win });
  const toggleFullscreen = createFullscreenController({
    pack,
    doc,
    win,
    notify,
    lockActiveOrientation: orientation.lockActiveOrientation,
  });
  const input = createInputHelpers({
    pack,
    doc,
    canvas: dom.canvas,
    defaultW,
    defaultH,
  });
  const installFirstGestureImmersive = createFirstGestureImmersive({
    doc,
    win,
    orientation,
    toggleFullscreen,
  });

  return {
    pack,
    inspect,
    ...dom,
    gate,
    issueRequest: () => gate.issue(),
    /** @param {number} token @returns {boolean} */
    isCurrent: (token) => gate.isCurrent(token),
    notify,
    noticeSeqOf: () => noticeSeq,
    ...errors,
    shouldSkipVisibleBlurForFocusLoss: () => shouldSkipVisibleBlurForFocusLoss(pack, doc),
    ...orientation,
    toggleFullscreen,
    installFirstGestureImmersive,
    ...input,
    /** @param {any} event @param {number} [logicalW] @param {number} [logicalH] @returns {LogicalPoint | null} */
    eventLogicalPoint: (event, logicalW = defaultW, logicalH = defaultH) => eventLogicalPoint(
      event,
      logicalW,
      logicalH,
      { surface: dom.canvas, packId: pack?.id ?? null },
    ),
    /** @param {any} pointOrX @param {number} [arg2] @param {number} [arg3] @param {number} [arg4] @returns {LogicalPoint | null} */
    clampTouchToFrame: (pointOrX, arg2, arg3, arg4) => (
      pointOrX && typeof pointOrX === 'object'
        ? clampTouchToFrame(pointOrX, arg2 ?? defaultW, arg3 ?? defaultH)
        : clampTouchToFrame(pointOrX, arg2, arg3 ?? defaultW, arg4 ?? defaultH)
    ),
    isPrimaryPointerButton,
    isEditableKeyTarget,
  };
}
