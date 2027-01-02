// @ts-check
/**
 * Pack-1 halt boundary and in-frame error recovery surface: ownership inerting, retry/continue actions, and panel styling.
 */

import { GameHaltError } from '../../application/vm.js';
import {
  frameErrorText,
  rop1PatchEnabled,
} from '../state.js';
import {
  chromeState,
  docOf,
  domOf,
  frameErrorElement,
  packIdOf,
  nativeMenuIsOpen,
  nativeMenuSnapshot,
  paintOwnerBusy,
  GAMEPLAY_OWNING_MODES,
  chromeWiring,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * Halt boundary and the in-frame failure surface
 * ------------------------------------------------------------------ */

/** Halt/error boundary message: halt errors are the explicit
  * @param {any} error
 *  not-ported-yet boundary; every other runtime exception is an error. */
export function boundaryMessage(error) {
  return (error?.isHaltBoundary === true || error instanceof GameHaltError)
    ? '미구현 구간에서 멈췄습니다'
    : '오류가 발생했습니다';
}

/** @param {any} c @returns {any} */
function loadOwner(c) {
  return c?.state?.session?.session ?? null;
}

/** @param {any} c @returns {number} */
function loadToken(c) {
  return Number.isFinite(c?.state?.session?.request) ? c.state.session.request : 0;
}

/** Pure resave-ownership decision (consumed by the retry control below). */
export function frameErrorResaveDecision({ sameSession, gateCurrent, menuOpen } = /** @type {any} */ ({})) {
  if (!sameSession || !gateCurrent) return 'retire';
  if (menuOpen) return 'retire';
  return 'resave';
}

/** @param {any} c @returns {boolean} */
export function isFrameErrorVisible(c = null) {
  try {
    const el = frameErrorElement(c);
    return !!el && el.hidden === false;
  } catch {
    return false;
  }
}

/**
 * True while the visible resave recovery owns gameplay input AND clocks.
 * @param {any} [c]
 * @returns {boolean}
 */
export function frameErrorOwnsGameplay(c = null) {
  try {
    // S15-04: the Quit-tab save failure uses the same modal in-frame recovery as a failed quick save.
    // S15-01: dismiss-only reports (S15-01/S15-V01/S15-V02) are modal too: only the visible Continue control acts.
    return isFrameErrorVisible(c) && GAMEPLAY_OWNING_MODES.includes(chromeState(c).frameErrorRetryMode);
  } catch {
    return false;
  }
}

/** Mark the selected recovery action for pack 1 (inverted colours, no focus ring).
 * @param {any} retry
 * @param {any} cont
 * @param {any} selected
 */
function markFrameErrorSelected(retry, cont, selected) {
  try {
    if (retry) retry.classList?.toggle?.('is-selected', selected === retry);
  } catch {
    /* expected: selection marking is best-effort */
  }
  try {
    if (cont) cont.classList?.toggle?.('is-selected', selected === cont);
  } catch {
    /* expected: selection marking is best-effort */
  }
}

/** @param {any} el @param {boolean} inert */
function setLayerInert(el, inert) {
  try {
    if (el && 'inert' in el) el.inert = inert;
  } catch {
    /* expected: inert is best-effort */
  }
}

/** @param {any} doc @param {string} id */
function layerById(doc, id) {
  try {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    return null;
  }
}

/** Apply the current recovery and acquisition owners to the transparent
 *  controls. Closing a higher modal must leave any lower modal in charge.
 *  S15-04: the live secondary leaf (QuitMenu etc.) is a transparent layer
 *  under the recovery panel exactly like the notebook overview layer, so it
 *  must be inert too: a failed Quit-tab save leaves QuitMenu open beneath
 *  #frame-error (Approved ROP1-B08 recovery), and neither its rows nor the
 *  cancel rim in the 8-px frame border may take hits or focus while the
 *  error is visible. */
/** @param {any} c @param {any} els */
function restoreFrameErrorLayers(c, els) {
  const pack1 = packIdOf(c) === 1;
  const menuOpen = pack1 && nativeMenuIsOpen(c);
  const secondary = c?.state?.secondary?.secondary ?? null;
  // The bag syncs before the acquisition DOM. Use the queue to cover
  // the bag and to restore it before autofocus on the final ack.
  const menuAcquirePending = menuOpen && (c?.state?.acquire?.menuAcquireQueue?.length ?? 0) > 0;
  const acquireVisible = els.acquireLayerEl?.hidden === false && (!menuOpen || menuAcquirePending);
  const coveredBySecondary = menuOpen && secondary !== null
    && (nativeMenuSnapshot(c)?.notice ?? null) == null;
  setLayerInert(els.layer, coveredBySecondary || menuAcquirePending);
  setLayerInert(els.secondaryLayerEl, acquireVisible);
  try {
    if (els.acquireLayerEl?.inert) {
      els.acquireLayerEl.inert = false;
      if (acquireVisible) {
        els.acquireLayerEl.querySelector('button[data-menu-action="acquire-ok"]')?.focus({ preventScroll: true });
      }
    }
  } catch {
    /* expected: acquisition focus restore is best-effort */
  }
  setLayerInert(els.titleLayerEl, false);
}

/** @param {any} c @param {any} els */
function inertFrameErrorLayers(c, els) {
  // S15-V02: dismiss reports can sit over the title confirmation, so its layer is inert beneath them too (pack 1 only).
  if (packIdOf(c) === 1 && chromeState(c).frameErrorRetryMode === 'dismiss') {
    setLayerInert(els.titleLayerEl, true);
  }
  setLayerInert(els.layer, true);
  setLayerInert(els.secondaryLayerEl, true);
  setLayerInert(els.acquireLayerEl, true);
}

/**
 * Apply the current recovery and acquisition owners to the transparent
 * controls.
 * @param {any} c
 */
export function syncFrameErrorOwnership(c) {
  try {
    const doc = docOf(c);
    if (!doc) return;
    const dom = domOf(c);
    const frameWrap = dom?.frameWrap
      ?? (typeof doc.querySelector === 'function' ? doc.querySelector('.frame-wrap') : null);
    const el = frameErrorElement(c);
    if (!el || !frameWrap) return;
    const pack1 = packIdOf(c) === 1;
    const els = {
      layer: layerById(doc, 'native-menu-layer'),
      secondaryLayerEl: layerById(doc, 'secondary-menu-layer'),
      acquireLayerEl: pack1 ? layerById(doc, 'acquire-layer') : null,
      titleLayerEl: pack1 ? layerById(doc, 'title-layer') : null,
    };
    if (el.hidden !== false) {
      restoreFrameErrorLayers(c, els);
      return;
    }
    try {
      if (el.parentElement === frameWrap && frameWrap.lastElementChild !== el) frameWrap.append(el);
    } catch {
      /* expected: panel ordering is best-effort */
    }
    inertFrameErrorLayers(c, els);
  } catch {
    /* expected: ownership sync is best-effort */
  }
}

/** @param {any} c @param {any} mode @returns {any} */
function frameErrorOwnerFor(c, mode) {
  if (mode === 'reload' || mode === 'dismiss') return null;
  return { session: loadOwner(c), token: loadToken(c) };
}

/** @param {any} c @param {string} mode @returns {boolean} */
function frameErrorCoveredFocus(c, mode) {
  try {
    const doc = docOf(c);
    if (!doc) return false;
    const active = doc.activeElement ?? null;
    /**
     * @param {any} node
     * @returns {any}
     */
    const inside = (node) => Boolean(node && active
      && (node === active || (typeof node.contains === 'function' && node.contains(active))));
    const pack1 = packIdOf(c) === 1;
    return inside(layerById(doc, 'native-menu-layer'))
      || inside(layerById(doc, 'secondary-menu-layer'))
      || (pack1 && inside(layerById(doc, 'acquire-layer')))
      // S15-V02: a dismiss report can also cover the title confirmation layer (dismiss only:
      // a reload-mode error leaves title focus alone).
      || (pack1 && mode === 'dismiss' && inside(layerById(doc, 'title-layer')));
  } catch {
    return false;
  }
}

/** @param {any} c
 * @param {any} error
 */
function reportChromeError(c, error) {
  try {
    c?.api?.reportError?.(error, loadToken(c));
  } catch {
    /* expected: error reporting must never throw twice */
  }
}

/** Retire a stale recovery view without writing into a newer owner.
 * @param {any} c
 */
function retireFrameErrorView(c) {
  try {
    chromeState(c).lastPanelSig = null;
    chromeWiring.syncChrome?.(c);
  } catch {
    /* expected: retire is best-effort */
  }
}

/** The live quit owner still owns the same session/frame/menu.
 * @param {any} c
 * @param {any} owner
 */
function quitSaveOwnerCurrent(c, owner) {
  if (!owner) return false;
  const state = c?.state;
  const secondary = state?.secondary?.secondary ?? null;
  if (owner.session !== state?.session?.session) return false;
  if (c?.gate?.isCurrent?.(owner.token) !== true) return false;
  if (state?.screen?.screen !== 'game' || state?.session?.halt) return false;
  if (!secondary || secondary.kind !== 'quit') return false;
  return nativeMenuIsOpen(c);
}

/** S15-04: the Quit-tab retry starts a NEW legitimate save over the same owner.
 * @param {any} c
 */
function retryQuitSave(c) {
  const owner = chromeState(c).frameErrorOwner;
  hideFrameError(c);
  let decision = 'retire';
  try {
    decision = quitSaveOwnerCurrent(c, owner) ? 'resave' : 'retire';
  } catch {
    decision = 'retire';
  }
  if (decision !== 'resave') {
    retireFrameErrorView(c);
    return;
  }
  try {
    const pending = c?.api?.quitMenuSave?.();
    if (pending && typeof pending.catch === 'function') pending.catch(/** @type {(error: any) => any} */ ((error) => reportChromeError(c, error)));
  } catch (error) {
    reportChromeError(c, error);
  }
}

/** Retry a failed quick save through the production entry (single-write rules).
 * @param {any} c
 */
function retryQuickSave(c) {
  const owner = chromeState(c).frameErrorOwner;
  hideFrameError(c);
  let decision = 'resave';
  try {
    decision = frameErrorResaveDecision({
      sameSession: !!owner && owner.session === loadOwner(c),
      gateCurrent: !!owner && c?.gate?.isCurrent?.(owner.token) === true,
      menuOpen: nativeMenuIsOpen(c),
    });
  } catch {
    decision = 'retire';
  }
  if (decision !== 'resave') {
    retireFrameErrorView(c);
    return;
  }
  try {
    c?.api?.requestQuickSave?.();
  } catch (error) {
    reportChromeError(c, error);
  }
}

/** Repaint the current view without discarding unsaved gameplay.
 * @param {any} c
 */
function continueFromFrameError(c) {
  hideFrameError(c);
  try {
    // S15-V01/S15-V02: a title dismiss repaints the title, never the game scene.
    if (c?.state?.screen?.screen === 'title' && typeof c?.api?.requestTitlePaint === 'function') {
      c.api.requestTitlePaint(loadToken(c));
    } else if (!paintOwnerBusy(c)) {
      c?.api?.renderGame?.(loadToken(c));
    }
  } catch {
    /* expected: repaint is best-effort */
  }
}

/** Shared retry-click dispatcher (reads the live mode at click time).
 * @param {any} c
 */
function onFrameErrorRetry(c) {
  const mode = chromeState(c).frameErrorRetryMode;
  if (mode === 'resave-quit') {
    retryQuitSave(c);
    return;
  }
  if (mode === 'resave') {
    retryQuickSave(c);
    return;
  }
  try {
    docOf(c)?.location?.reload?.();
  } catch {
    /* expected: explicit user gesture */
  }
}

/** @param {any} c @param {any} retry */
function bindFrameErrorRetry(c, retry) {
  if (!retry || retry.dataset?.bound) return;
  try {
    retry.dataset.bound = '1';
    retry.addEventListener('click', () => onFrameErrorRetry(c));
  } catch {
    /* expected: retry binding is best-effort */
  }
}

/** @param {any} c @param {any} cont */
function bindFrameErrorContinue(c, cont) {
  if (!cont || cont.dataset?.bound) return;
  try {
    cont.dataset.bound = '1';
    cont.addEventListener('click', () => continueFromFrameError(c));
  } catch {
    /* expected: continue binding is best-effort */
  }
}

/** Focusin listener: Tab and pointer focus move the pack-1 inverted marking.
 * @param {any} c
 * @param {any} el
 */
function bindFrameErrorFocusIn(c, el) {
  try {
    if (packIdOf(c) !== 1 || !el || typeof el.addEventListener !== 'function') return;
    if (el.dataset?.boundFocusIn) return;
    try {
      if (el.dataset) el.dataset.boundFocusIn = '1';
    } catch {
      /* expected: dataset is best-effort */
    }
    el.addEventListener('focusin', /** @type {(event: any) => any} */ ((event) => {
      try {
        if (packIdOf(c) !== 1) return;
        if (!GAMEPLAY_OWNING_MODES.includes(chromeState(c).frameErrorRetryMode)) return;
        const target = event && typeof event === 'object' ? (event.target ?? null) : null;
        const retry = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null;
        const cont = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null;
        if (target && ((target === retry && retry && retry.hidden !== true)
          || (target === cont && cont && cont.hidden !== true))) {
          markFrameErrorSelected(retry, cont, target);
        }
      } catch {
        /* expected: marking is best-effort */
      }
    }));
  } catch {
    /* expected: focusin binding is best-effort */
  }
}

/** Mark the visible recovery control from the moment the panel opens.
 * @param {any} c
 * @param {any} el
 * @param {any} retry
 * @param {any} cont
 * @param {any} mode
 */
function syncFrameErrorSelection(c, el, retry, cont, mode) {
  try {
    if (packIdOf(c) !== 1) return;
    if (mode === 'reload') {
      try {
        if (retry && retry.classList) retry.classList.remove('is-selected');
      } catch {
        /* expected: selection clearing is best-effort */
      }
      try {
        if (cont && cont.classList) cont.classList.remove('is-selected');
      } catch {
        /* expected: selection clearing is best-effort */
      }
      return;
    }
    const retryVisible = retry && retry.hidden !== true;
    const contVisible = cont && cont.hidden !== true;
    const selected = retryVisible ? retry : (contVisible ? cont : null);
    if (selected) markFrameErrorSelected(retry, cont, selected);
  } catch {
    /* expected: selection marking is best-effort */
  }
}

/** Style/focus the retry control and hand it to the visible recovery owner.
 * @param {any} c
 * @param {any} el
 * @param {any} mode
 * @param {any} options
 * @param {any} focusWasCovered
 */
function styleFrameErrorRetry(c, el, mode, options, focusWasCovered) {
  const retry = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null;
  bindFrameErrorRetry(c, retry);
  if (!retry) return;
  // S15-01: dismiss offers only the way back: the retry control stays hidden.
  retry.hidden = mode === 'dismiss';
  try {
    retry.textContent = mode === 'reload' ? '다시 불러오기' : (options.retryLabel || '다시 저장하기');
  } catch {
    /* expected: label sync is best-effort */
  }
  // S15-01: a hidden retry is never the focus target; Continue takes it below.
  // S24-04: for pack 1, resave modes always hand focus to Retry (also from
  // the room, where the browser focus sits on the body/canvas), so
  // Enter/Space activate Retry and the panel is keyboard-operable like the
  // Quit tab. Packs 2-6 keep focus where it is.
  const resavePack1 = packIdOf(c) === 1;
  if ((focusWasCovered || ((mode === 'resave' || mode === 'resave-quit') && resavePack1)) && mode !== 'dismiss') {
    try {
      retry.focus({ preventScroll: true });
    } catch {
      /* expected: focus is best-effort */
    }
  }
}

/** Style/focus the Continue control (usable return without discarding play).
 * @param {any} c
 * @param {any} el
 * @param {any} mode
 * @param {any} options
 */
function styleFrameErrorContinue(c, el, mode, options) {
  const cont = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null;
  bindFrameErrorContinue(c, cont);
  if (!cont) return;
  try {
    cont.hidden = mode === 'reload' || options.showContinue === false;
  } catch {
    /* expected: visibility is best-effort */
  }
  // S15-01: dismiss hands focus to the only visible control (Continue).
  // S15-V01/S15-V02: always (even from the page body): the title report must be OK-closable.
  if (!cont.hidden && mode === 'dismiss') {
    try {
      cont.focus({ preventScroll: true });
    } catch {
      /* expected: focus is best-effort */
    }
  }
}

/**
 * Visible in-frame failure surface (inside .frame-wrap, never 1px).
 * Real message + explicit storage-preserving recovery. Stale async errors
 * never touch a newer owner: callers gate on token/owner first.
 *
 * Modes (default preserves the proven asset-failure reload path):
 * - reload (default): single `다시 불러오기` button performs an explicit
 *   location.reload; the continue action stays hidden.
 * - resave (quicksave paint/write failure): retry button becomes
 *   `다시 저장하기` and starts a NEW legitimate quicksave request only; a
 *   usable `계속하기` button dismisses and repaints the current frame.
 * @param {string} message
 * @param {{ retryAction?: string, retryLabel?: string, showContinue?: boolean }} [options]
 * @param {any} [c]
 * @returns {boolean}
 */
export function showFrameError(message, options = {}, c = null) {
  const requested = options?.retryAction;
  // Approved ROP1-B08: the APK shows "저장완료" regardless of the save write
  // outcome, so the Quit-tab failure surface only exists in patched mode.
  // The Quit-save owner (options-saves lane) fires the B08 telemetry for the
  // failed write; this gate only decides whether the recovery surface exists.
  if (requested === 'resave-quit' && !rop1PatchEnabled(c, 'ROP1-B08')) return false;
  const doc = docOf(c);
  if (doc) {
    // S24-08: the error panel is another route out of loading; drop the
    // boot text with it (it retires on every route, not only in
    // enterStartupSplash).
    try {
      layerById(doc, 'boot-loading')?.remove?.();
    } catch {
      /* expected: boot text removal is best-effort */
    }
  }
  const el = frameErrorElement(c);
  if (!el) return false;
  try {
    // S15-04: `resave-quit` is the Quit-tab caller of the Approved ROP1-B08 failure path.
    // S15-01: `dismiss` is the return-only report for the B73/B10/B56 refusals (no retry, no re-save, no reload).
    const mode = (requested === 'resave-quit' || requested === 'resave' || requested === 'dismiss')
      ? requested
      : 'reload';
    chromeState(c).frameErrorRetryMode = mode;
    // Capture the failed attempt's owner for resave recovery: stale controls
    // must retire (never write into) a newer session/gate/menu owner.
    try {
      chromeState(c).frameErrorOwner = frameErrorOwnerFor(c, mode);
    } catch {
      chromeState(c).frameErrorOwner = null;
    }
    const text = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-text]') : null;
    if (text) text.textContent = frameErrorText(message, { recovery: mode });
    // S15-04: capture whether browser focus sits on the layer that is about to
    // be covered BEFORE inert() blurs it, then hand it to the visible Retry control.
    const focusWasCovered = frameErrorCoveredFocus(c, mode);
    el.hidden = false;
    syncFrameErrorOwnership(c);
    styleFrameErrorRetry(c, el, mode, options, focusWasCovered);
    styleFrameErrorContinue(c, el, mode, options);
    // S15-V02 follow-up r3: pack 1 marks the selected recovery action from
    // the moment the panel opens, but only in the keyboard-owned modes.
    bindFrameErrorFocusIn(c, el);
    syncFrameErrorSelection(c, el,
      typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null,
      typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null,
      mode);
    return true;
  } catch {
    return false;
  }
}

/** @param {any} [c] @returns {boolean} */
export function hideFrameError(c = null) {
  try {
    const el = frameErrorElement(c);
    if (!el) return false;
    el.hidden = true;
    syncFrameErrorOwnership(c);
    return true;
  } catch {
    return false;
  }
}
