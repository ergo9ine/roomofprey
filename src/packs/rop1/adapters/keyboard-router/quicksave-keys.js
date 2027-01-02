// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — quick-save ownership, gameplay frame-error and ordinary popup keys.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isOrdinaryPopupAckEvent } from '../../presentation/ui/native-acquisition.js';
import { isPhoneKeyEvent } from '../../presentation/ui/native-phone-keys.js';
import { quickSaveKeyDecision } from '../../presentation/ui/native-quick-save.js';
import { isNativeActivatableTarget } from '../../presentation/ui/native-title-menu.js';
import {
  laneState,
  laneSession,
  laneScreen,
  lanePackId,
  callLane,
  nativeMenuOpen,
  minimapIsOpen,
  minigameOf,
  domOf,
  documentOf,
  isEditableKeyTarget,
  isDirectionAction,
  isEnterOrSpaceEvent,
} from './shared.js';
import { markFrameErrorSelection } from './confirm-gates.js';
import { handleQuickSaveHashKey } from './title-keys.js';

/**
 * S05-02: an AltGr/Option '#' or '*' is the phone #/* key (toWipiKey
 * 0x3d634); keep Meta chords, Ctrl-only chords and every other key's
 * guard exactly as before.
 * @param {any} c
 * @param {any} event
 * @param {boolean} pack1
 * @returns {boolean}
 */
export function quickSaveInputBlocked(c, event, pack1) {
  const altChordHashStar = pack1
    && (event.key === '#' || event.key === '*')
    && event.altKey === true && event.metaKey !== true && event.isComposing !== true;
  if ((event.ctrlKey || event.altKey || event.metaKey || event.isComposing)
    && !altChordHashStar) return true;
  if (isEditableKeyTarget(c, event)) return true;
  return event.defaultPrevented === true;
}

/**
 * QuikSave_KeyPressed 0x5b73c..0x5b754 dismisses state 1 for any key
 * that reaches the guest. MainActivity.toWipiKey 0x3d634 returns 0 for
 * I/T/C/M/F, and dispatchKeyEvent 0x3d574 (if-eqz at insn 0x19) never
 * queues them. Pack 1 leaves the DONE popup up; M/F stay chrome.
 * Packs 2-6 keep the mapped-key acknowledgement.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {boolean} pack1
 * @param {any} phase
 * @returns {boolean}
 */
export function handleQuickSavePhaseOneKey(c, event, mapped, pack1, phase) {
  if (!(pack1 && phase === 1) || isPhoneKeyEvent(event)) return false;
  if (mapped.action === 'sound') callLane(c, 'toggleSoundMuted');
  if (mapped.action === 'fullscreen') callLane(c, 'toggleFullscreen');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} phase
 * @returns {void}
 */
export function applyQuickSaveDecision(c, event, mapped, phase) {
  const decision = quickSaveKeyDecision(phase, mapped.action);
  if (decision === 'ack-once') {
    event.preventDefault();
    callLane(c, 'unlockAudio');
    callLane(c, 'ackQuickSave');
  } else if (decision === 'consume') {
    event.preventDefault();
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleQuickSaveOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'game' || callLane(c, 'quickSaveOwnsInput') !== true) return false;
  const pack1 = lanePackId(c) === 1;
  if (quickSaveInputBlocked(c, event, pack1)) return true;
  const phase = callLane(c, 'quickSavePhase');
  if (handleQuickSaveHashKey(c, event, phase)) return true;
  if (!mapped) return true;
  // Only native completed state1 accepts these repeated acknowledgements.
  if (event.repeat && !mapped.allowRepeat && !(pack1 && phase === 1)) {
    event.preventDefault();
    return true;
  }
  if (handleQuickSavePhaseOneKey(c, event, mapped, pack1, phase)) return true;
  applyQuickSaveDecision(c, event, mapped, phase);
  return true;
}

/**
 * @param {any} c
 * @returns {any}
 */
export function resolveGameFrameErrorEl(c) {
  const direct = domOf(c)?.frameError ?? null;
  if (direct !== null) return direct;
  return documentOf(c)?.getElementById?.('frame-error') ?? null;
}

/**
 * @param {any} errEl
 * @param {any} node
 * @param {any} retry
 * @param {any} cont
 * @returns {boolean}
 */
export function isClickableErrorTarget(errEl, node, retry, cont) {
  if (!node || (node !== retry && node !== cont)) return false;
  if (!errEl || typeof errEl.contains !== 'function') return false;
  return errEl.contains(node) && node.hidden !== true && typeof node.click === 'function';
}

/**
 * @param {any} errEl
 * @param {any} retry
 * @param {any} cont
 * @param {any} target
 * @returns {any}
 */
export function pickGameFrameErrorFocusBtn(errEl, retry, cont, target) {
  const retryVis = Boolean(retry && retry.hidden !== true);
  const contVis = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  // S15-V02 r3: the is-selected marking is the visible selection, so
  // OK/5 activates the marked button even if browser focus
  // disagrees (focusin normally keeps them in sync). Focus and the
  // key target are fallbacks.
  if (retrySel && retryVis) return retry;
  if (contSel && contVis) return cont;
  const ae = errEl?.ownerDocument?.activeElement ?? null;
  if (isClickableErrorTarget(errEl, ae, retry, cont)) return ae;
  if (isClickableErrorTarget(errEl, target, retry, cont)) return target;
  return null;
}

/**
 * @param {any} retry
 * @param {any} cont
 * @param {any} doc
 * @returns {any}
 */
export function pickGameFrameErrorFallbackBtn(retry, cont, doc) {
  const retryVisible = Boolean(retry && retry.hidden !== true);
  const contVisible = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  if (retrySel && retryVisible) return retry;
  if (contSel && contVisible) return cont;
  if (retryVisible && contVisible) {
    try {
      const ae = doc?.activeElement ?? null;
      return ae === cont ? cont : retry;
    } catch {
      /* expected: a detached document keeps the native retry-first fallback */
      return retry;
    }
  }
  if (contVisible) return cont;
  if (retryVisible) return retry;
  return cont || retry;
}

/**
 * @param {any} errEl
 * @param {string} action
 * @param {any} doc
 * @param {boolean} repeat
 * @returns {void}
 */
export function toggleGameFrameErrorSelection(errEl, action, doc, repeat) {
  const retry = errEl?.querySelector?.('[data-frame-error-retry]');
  const cont = errEl?.querySelector?.('[data-frame-error-continue]');
  if (!retry || retry.hidden === true || !cont || cont.hidden === true || repeat) return;
  const ae = doc?.activeElement ?? null;
  const retrySel = retry.classList && retry.classList.contains('is-selected') === true;
  const contSel = cont.classList && cont.classList.contains('is-selected') === true;
  let next = null;
  if (contSel) next = retry;
  else if (retrySel) next = cont;
  else if (ae === retry) next = cont;
  else if (ae === cont) next = retry;
  else next = (action === 'left' || action === 'up') ? retry : cont;
  try {
    markFrameErrorSelection(retry, cont, next);
  } catch {
    /* expected: marking is best-effort */
  }
  if (next && typeof next.focus === 'function') next.focus({ preventScroll: true });
}

/**
 * @param {any} c
 * @param {string} action
 * @param {any} target
 * @returns {void}
 */
export function activateGameFrameErrorAction(c, action, target) {
  try {
    const doc = documentOf(c);
    const errEl = resolveGameFrameErrorEl(c);
    const retry = errEl?.querySelector?.('[data-frame-error-retry]');
    const cont = errEl?.querySelector?.('[data-frame-error-continue]');
    let btn = null;
    if (action === 'confirm') {
      try {
        btn = pickGameFrameErrorFocusBtn(errEl, retry, cont, target);
      } catch {
        /* expected: a malformed panel falls back to the marked action */
        btn = null;
      }
      if (!btn) btn = pickGameFrameErrorFallbackBtn(retry, cont, doc);
    } else {
      btn = cont || (retry && retry.hidden !== true ? retry : null);
    }
    if (btn && btn.hidden !== true && typeof btn.click === 'function') btn.click();
    else if (action === 'confirm' && errEl && errEl.hidden === false) {
      try {
        callLane(c, 'hideFrameError');
      } catch {
        /* expected: best-effort */
      }
    }
  } catch {
    /* expected: panel clicks are best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleGameFrameErrorKey(c, event, mapped) {
  if (laneScreen(c) !== 'game' || callLane(c, 'frameErrorOwnsGameplay') !== true) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return true;
  if (isEditableKeyTarget(c, event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (event.defaultPrevented) return true;
  if (!mapped) return true;
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  // S24-04 (pack 1 only): OK retries and CLR continues (the native quick-save
  // popup is acked with OK, QuikSave_KeyPressed 0x5b724).
  // S15-V02 follow-up: OK activates the marked action (Retry first) and
  // Escape chooses Continue; the is-selected marking is the visible
  // selection because pack 1 draws no focus ring.
  if ((mapped.action === 'confirm' || mapped.action === 'cancel') && lanePackId(c) === 1) {
    activateGameFrameErrorAction(c, mapped.action, event.target);
  }
  // S15-V02 follow-up: arrows move the visible selection between retry and
  // continue when both are visible. Holding an arrow must not auto-repeat.
  if (isDirectionAction(mapped.action) && lanePackId(c) === 1) {
    try {
      toggleGameFrameErrorSelection(resolveGameFrameErrorEl(c), mapped.action, documentOf(c), event.repeat);
    } catch {
      /* expected: selection move is best-effort */
    }
  }
  if (event.cancelable) event.preventDefault();
  return true;
}

/**
 * @param {any} session
 * @returns {number | null}
 */
export function waitingPopupType(session) {
  try {
    const live = session.snapshot();
    if (live.wait === 'popup' && live.popup !== null) return live.popup.type;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return null;
  }
  return null;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleOrdinaryPopupKey(c, event) {
  const session = laneSession(c);
  const state = laneState(c);
  const pack1 = lanePackId(c) === 1;
  if (laneScreen(c) !== 'game' || !session || state?.session?.halt || state?.session?.paused || minigameOf(c)) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  // Ordinary story acquisition (genuine session popup, notebook
  // closed): native EventMgr_KeyPressed accepts OK (the existing
  // confirm path below via advanceInput), native -2 (host ArrowDown)
  // and ASCII35 '#'. Numeric 8, ArrowUp, Escape and cancel never
  // acknowledge it — and key_UpDown's shared downward shift is NOT
  // reused here, so Digit8/Numpad8 keep meaning cursor movement only.
  // Modified/editable guards live in the helper. Pack 1 delivers repeats
  // too (onHandleEvent 0x56974..0x56990). The menu-owned queue above and below
  // stays OK-only (ItemMenu_KeyPressed); '#' stays unmapped everywhere
  // else (keyActionFor returns null for it).
  if (!isOrdinaryPopupAckEvent(event, pack1, pack1)) return false;
  const waiting = waitingPopupType(session);
  if (waiting !== 0 && waiting !== 1 && waiting !== 2) return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dismissPopupOfType', waiting);
  return true;
}
