// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — title frame-error, delete-notice, pre-owner and terminal keys.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isPhoneKeyEvent } from '../../presentation/ui/native-phone-keys.js';
import { quickSaveHashKeyRoute } from '../../presentation/ui/native-quick-save.js';
import { shouldInterceptGameAction } from '../../presentation/ui/native-terminal-controller.js';
import {
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent,
} from '../../presentation/ui/native-title-menu.js';
import {
  laneState,
  laneSession,
  laneScreen,
  lanePackId,
  callLane,
  nativeMenuOf,
  minimapIsOpen,
  titleMenuOf,
  terminalCreditsOf,
  documentOf,
  requestTitlePaintLane,
  keyActionOf,
  isEditableKeyTarget,
  isDirectionAction,
  isEnterOrSpaceEvent,
} from './shared.js';
import {
  markFrameErrorSelection,
  handlePack1GateKey,
  handleTitleReturnKey,
  handleSplashKey,
} from './confirm-gates.js';

/**
 * @param {any} el
 * @param {any} retry
 * @param {any} cont
 * @returns {any}
 */
export function pickTitleFrameErrorConfirmBtn(el, retry, cont) {
  const retryVis = Boolean(retry && retry.hidden !== true);
  const contVis = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  // S15-V02 r3: the is-selected marking is the visible selection, so
  // OK activates the marked button even if browser focus disagrees
  // (focusin normally keeps them in sync). Focus is a fallback.
  if (retrySel && retryVis) return retry;
  if (contSel && contVis) return cont;
  const ae = el?.ownerDocument?.activeElement ?? null;
  const aeInside = ae && el && typeof el.contains === 'function' && el.contains(ae)
    && ae.hidden !== true && typeof ae.click === 'function';
  if (aeInside) return ae;
  if (retryVis && contVis) return retry;
  if (contVis) return cont;
  if (retryVis) return retry;
  return cont ?? null;
}

/**
 * @param {any} el
 * @param {string} action
 * @returns {void}
 */
export function toggleTitleFrameErrorSelection(el, action) {
  const retry = el?.querySelector?.('[data-frame-error-retry]');
  const cont = el?.querySelector?.('[data-frame-error-continue]');
  if (!retry || retry.hidden === true || !cont || cont.hidden === true) return;
  const ae = el?.ownerDocument?.activeElement ?? null;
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
 * @returns {void}
 */
export function activateTitleFrameErrorAction(c, action) {
  callLane(c, 'unlockAudio');
  try {
    const doc = documentOf(c);
    const el = doc?.getElementById?.('frame-error') ?? null;
    const retry = el?.querySelector?.('[data-frame-error-retry]');
    const cont = el?.querySelector?.('[data-frame-error-continue]');
    let btn = null;
    if (action === 'confirm') {
      try {
        btn = pickTitleFrameErrorConfirmBtn(el, retry, cont);
      } catch {
        /* expected: a malformed panel keeps the default continue action */
        btn = null;
      }
    } else if (cont && typeof cont.click === 'function') {
      btn = cont;
    }
    if (btn && typeof btn.click === 'function') btn.click();
    else {
      callLane(c, 'hideFrameError');
      requestTitlePaintLane(c);
    }
  } catch {
    /* expected: dismiss is best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleTitleFrameErrorKey(c, event) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title') return false;
  if (callLane(c, 'frameErrorOwnsGameplay') !== true) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return true;
  if (isEditableKeyTarget(c, event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (event.defaultPrevented) return true;
  const titleMapped = keyActionOf(c, event);
  if (!titleMapped) return true;
  if (titleMapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (titleMapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  event.preventDefault();
  // S15-V02 follow-up: OK activates the marked action (Retry first) and
  // Escape chooses Continue; arrows toggle the visible selection when retry
  // is visible. Pack 1 draws no focus ring, so the is-selected marking is
  // the visible selection.
  if (titleMapped.action === 'confirm' || titleMapped.action === 'cancel') {
    activateTitleFrameErrorAction(c, titleMapped.action);
    return true;
  }
  if (isDirectionAction(titleMapped.action)) {
    // S15-V02 follow-up: holding an arrow must not auto-repeat the toggle.
    if (event.repeat) {
      try {
        event.preventDefault();
      } catch {
        /* expected: best-effort */
      }
      return true;
    }
    try {
      const doc = documentOf(c);
      toggleTitleFrameErrorSelection(doc?.getElementById?.('frame-error') ?? null, titleMapped.action);
    } catch {
      /* expected: focus toggle is best-effort */
    }
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleTitleConfirmRenderKey(c, event) {
  const titleMenu = titleMenuOf(c);
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title' || !titleMenu?.isConfirmRenderActive) return false;
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey
    || event.isComposing || isEditingTarget(event.target)) return false;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return false;
  const key = keyForEvent(event, true);
  if (key === null) return false;
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a key whose toWipiKey 0x3d634 result is
  // nonzero. A browser-only key resolves to the 'any' wildcard; it must
  // not enter the confirm-render FIFO, because that FIFO replays after
  // NewGameSub_Render and the freshly painted delete notice consumes the
  // next delivered key (NewGameSub_keyPressDelete 0x596fc, no key test).
  if (lanePackId(c) === 1 && key === 'any' && !isPhoneKeyEvent(event)) return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dispatchTitleKey', key);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleDeleteNoticeKey(c, event) {
  const titleMenu = titleMenuOf(c);
  if (laneScreen(c) !== 'title' || !titleMenu) return false;
  const route = callLane(c, 'deleteNoticeBodyKeyRoute', event, titleMenu.state.view, lanePackId(c) === 1);
  if (route !== 'ack') return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dispatchTitleKey', 'ok');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleMenuAcquireKey(c, event) {
  const menu = nativeMenuOf(c);
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (laneScreen(c) !== 'game' || !menu || menu.isOpen() !== true || queue.length === 0) return false;
  if (minimapIsOpen(c)) return false;
  if (lanePackId(c) === 1 && callLane(c, 'isFrameErrorVisible') === true) return false;
  if (callLane(c, 'isAcquisitionConfirmEvent', event) !== true) return false;
  if (event.repeat && (lanePackId(c) !== 1 || event.ctrlKey || event.altKey || event.metaKey
    || event.isComposing || isEditableKeyTarget(c, event))) return true;
  event.preventDefault();
  callLane(c, 'ackMenuAcquire');
  return true;
}

/**
 * Branches that run before the shared key mapping is resolved.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handlePreOwnerKey(c, event) {
  if (handlePack1GateKey(c, event)) return true;
  if (handleTitleReturnKey(c, event)) return true;
  if (handleSplashKey(c, event)) return true;
  if (handleTitleFrameErrorKey(c, event)) return true;
  if (handleTitleConfirmRenderKey(c, event)) return true;
  if (handleDeleteNoticeKey(c, event)) return true;
  if (handleMenuAcquireKey(c, event)) return true;
  if (callLane(c, 'ackFocusedItemNoticeEnter', event) === true) return true;
  if (callLane(c, 'ackFocusedCombineInstructionEnter', event) === true) return true;
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function terminalCreditsCanPress(c) {
  const credits = terminalCreditsOf(c);
  return Boolean(credits && credits.ready && credits.sessionRef === laneSession(c)
    && !credits.failed && !credits.retainedPlan);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function pressTerminalKey(c) {
  const credits = terminalCreditsOf(c);
  try {
    credits.controller.pressKey();
  } catch {
    /* expected: credits input is best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleTerminalOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'game') return false;
  if (callLane(c, 'terminalOwnsCanvas') !== true && callLane(c, 'hasTypedTerminalPending') !== true) return false;
  const pack1 = lanePackId(c) === 1;
  if (!mapped) {
    // MainActivity.dispatchKeyEvent 0x3d574 queues only keys with a
    // nonzero toWipiKey 0x3d634; every phone key has a mapped action
    // above, except ENTER/SPACE while a button or link owns browser
    // focus: keyActionFor returns null there to preserve native
    // activation, but the Android host still forwards KEYCODE_ENTER
    // (66 -> -5) and GameOver_StepKeyPress 0x3de60 accepts any delivered
    // key. Deliver those phone keys (repeats included), keeping the
    // existing modifier/composition/editing guards. Other unmapped
    // browser keys (Q/F5/Backspace/letters) stay home. Packs 2-6 keep
    // their pre-existing any-key impulse. Consume it so the page keeps
    // ownership of the frame.
    const pack1PhoneKey = pack1 && isPhoneKeyEvent(event)
      && !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing
      && !isEditableKeyTarget(c, event);
    if ((!pack1 || pack1PhoneKey) && terminalCreditsCanPress(c)
      && (!event.repeat || pack1)) pressTerminalKey(c);
    if (event.cancelable) event.preventDefault();
    return true;
  }
  if (!shouldInterceptGameAction(mapped.action)) return false;
  if (event.cancelable) event.preventDefault();
  // GameOver_StepKeyPress 0x3de74..8c re-arms step15 on every key-down.
  if (event.repeat && !pack1) return true;
  // GO input is inert; credits per-frame impulse / center-only ack,
  // only to the current ready owner and, for Pack 1, only for a
  // forwarded phone key (browser letter aliases have no Android key
  // code). Packs 2-6 keep their existing impulse. Held while a failed
  // plan is retained.
  if ((!pack1 || isPhoneKeyEvent(event)) && terminalCreditsCanPress(c)) pressTerminalKey(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} phase
 * @returns {boolean}
 */
export function handleQuickSaveHashKey(c, event, phase) {
  const pack1 = lanePackId(c) === 1;
  if (event.key !== '#' && !(pack1 && event.code === 'NumpadSubtract')) return false;
  // QuikSave_KeyPressed 0x5b724 receives the same native ASCII35 key; pack 1
  // also forwards the NumpadSubtract physical code as that phone key.
  // S22-K01 rule (1): the literal '#' character is the phone # key on
  // key-down (Shift+3); the plain Digit3 keeps its digit identity.
  const route = quickSaveHashKeyRoute(event, { phase, allowRepeat: pack1, pack1CodeKeys: pack1 });
  if (route === 'ack') {
    event.preventDefault();
    callLane(c, 'unlockAudio');
    callLane(c, 'ackQuickSave');
  } else if (route === 'consume') {
    event.preventDefault();
  }
  return true;
}
