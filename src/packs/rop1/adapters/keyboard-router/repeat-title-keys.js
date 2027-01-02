// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — repeat gates, minimap/wait pads and native title owner keys.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isRoomIdle } from '../../application/player-actions.js';
import { isPhoneKeyEvent } from '../../presentation/ui/native-phone-keys.js';
import {
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent,
} from '../../presentation/ui/native-title-menu.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  laneState,
  laneSession,
  laneScreen,
  lanePackId,
  callLane,
  nativeMenuOf,
  nativeMenuOpen,
  minimapControllerOf,
  minimapIsOpen,
  secondaryOf,
  titleMenuOf,
  rankingOverlayOf,
  exitOverlayOf,
  minigameOf,
  unlockAudioLane,
  isEnterOrSpaceEvent,
  isArrowDownEvent,
  waitDigitOf,
  isLiteralSevenOrNine,
  REPEAT_IDLE_ACTIONS,
} from './shared.js';
import {
  isRankingOwnedControl,
  nativeConfirmRepeatOf,
} from './confirm-gates.js';

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
export function repeatAllowedCursorCycle(c, action) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game' && !minigameOf(c)
    && !nativeMenuOpen(c) && (action === 'cursor-reset' || action === 'cycle-item');
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
export function repeatAllowedRoomIdle(c, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || minigameOf(c) || nativeMenuOpen(c)) return false;
  if (minimapIsOpen(c)) return action === 'minimap' || action === 'cancel';
  if (action === 'skip') return true;
  if (!REPEAT_IDLE_ACTIONS.includes(action)) return false;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return isRoomIdle(session.snapshot());
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
export function repeatAllowedChoiceCancel(c, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || action !== 'cancel') return false;
  if (minigameOf(c) || minimapIsOpen(c)) return false;
  const menu = nativeMenuOf(c);
  if (menu?.isOpen?.() === true) return menu.snapshot?.().choiceRef === true;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return session.snapshot().wait === 'select';
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {string} action
 * @returns {boolean}
 */
export function repeatAllowedLiteralChoice(c, event, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || minigameOf(c)) return false;
  if (minimapIsOpen(c) || nativeMenuOpen(c)) return false;
  if (action !== 'chars' && action !== 'keywords') return false;
  if (!isLiteralSevenOrNine(event)) return false;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return session.snapshot().wait === 'select';
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
export function repeatAllowedTitleSecondary(c, action) {
  if (lanePackId(c) !== 1) return false;
  if (laneScreen(c) !== 'title' && !(laneScreen(c) === 'game' && secondaryOf(c) !== null)) return false;
  return action !== 'sound' && action !== 'fullscreen';
}

/**
 * @param {any} c
 * @param {string} action
 * @param {any} menu
 * @returns {boolean}
 */
export function repeatAllowedNativeMenu(c, action, menu) {
  if (lanePackId(c) !== 1 || !menu || menu.isOpen() !== true) return false;
  // ItemMenu_KeyPressed 0x4b228 and CharSelMenu_KeyPressed 0x2fb80
  // dispatch every delivered OK/CLR to the current inventory substate.
  if (action === 'confirm' || action === 'cancel') return true;
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (queue.length > 0) return true;
  const kind = menu.snapshot?.()?.noticeKind;
  return kind === 'general' || kind === 'combine-instruction' || kind === 'save-done';
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function repeatAllowedByNative(c, event, mapped) {
  return repeatAllowedCursorCycle(c, mapped.action)
    || repeatAllowedRoomIdle(c, mapped.action)
    || repeatAllowedChoiceCancel(c, mapped.action)
    || repeatAllowedLiteralChoice(c, event, mapped.action)
    || repeatAllowedTitleSecondary(c, mapped.action)
    || repeatAllowedNativeMenu(c, mapped.action, nativeMenuOf(c));
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleRepeatKey(c, event, mapped) {
  if (!event.repeat || mapped.allowRepeat) return false;
  if (nativeConfirmRepeatOf(c, mapped)) return false;
  return !repeatAllowedByNative(c, event, mapped);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleMinimapOwnerKey(c, event, mapped) {
  if (!minimapIsOpen(c)) return false;
  // Minimap modal owns input: toggle/close, chrome keys only. Consume
  // modal-owned defaults so blocked arrows/Space never scroll the page.
  if (callLane(c, 'minimapModalPreventDefault', mapped.action) === true) event.preventDefault();
  if (mapped.action === 'minimap' || mapped.action === 'cancel') {
    minimapControllerOf(c)?.toggle?.();
    return true;
  }
  if (mapped.action === 'sound') callLane(c, 'toggleSoundMuted');
  if (mapped.action === 'fullscreen') callLane(c, 'toggleFullscreen');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function waitPadDownFor(c, event) {
  // Hardware guard (ROP1-B198): acquisition/save settlement is async in
  // browser storage; native synchronous file state is not observable.
  // Approved ROP1-B198 (S22-K05): the APK accepts only OK, raw DPAD_DOWN (-2)
  // and '#' here and ignores the keypad digit that is DOWN on every menu
  // ('8' = 0x38 next to -2 in key_UpDown 0x515f0). The port also lets the
  // keypad DOWN digit acknowledge: browser 2 = down under the approved PC
  // numpad map, so Digit2/Numpad2 in both NumLock forms act like ArrowDown.
  if (lanePackId(c) === 1 && rop1PatchEnabled(c, 'ROP1-B198')) {
    const digit = waitDigitOf(event);
    if (digit === '2') {
      rop1FirePatch(c, 'ROP1-B198', 'keydown.waitPadDown', { digit });
      return true;
    }
    if (digit === null && isArrowDownEvent(event)) return true;
    return false;
  }
  return isArrowDownEvent(event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} snap
 * @returns {boolean}
 */
export function handleSkipWaitKey(c, event, mapped, snap) {
  if (laneScreen(c) !== 'game' || snap?.skipping !== true || minigameOf(c)) return false;
  if (mapped.action === 'sound' || mapped.action === 'fullscreen') return false;
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} snap
 * @returns {boolean}
 */
export function handleWaitPadKey(c, event, mapped, snap) {
  if (mapped.action !== 'down' || laneScreen(c) !== 'game' || minigameOf(c)) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  if (!snap || snap.error || (snap.wait !== 'dialogue' && snap.wait !== 'delay')) return false;
  if (!waitPadDownFor(c, event)) return false;
  event.preventDefault();
  unlockAudioLane(c);
  callLane(c, 'advanceInput');
  return true;
}

/**
 * Ranking/exit overlays relinquish underlying title ownership:
 * body keys must not move the hidden title; focus stays in the
 * actual ranking/exit controls. Stale detached events are dropped
 * by the mount/token guards.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleTitleRankingKey(c, event) {
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)
    && !isRankingOwnedControl(c, event.target)) return true;
  if (isEditingTarget(event.target)) return true;
  event.preventDefault();
  event.stopPropagation?.();
  callLane(c, 'routeRankingKey', event);
  return true;
}

/**
 * S23-V01: MainActivity.toWipiKey 0x3d634 forwards KEYCODE_BACK as the
 * native CLR -16. MenuFrame_KeyPressed 0x51fdc has no panel to close,
 * so the browser-only exit adapter gives CLR the same local return
 * path as its 돌아가기 button. Packs 2-6 keep the adapter button-only.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} exitOverlay
 * @returns {boolean}
 */
export function handleTitleExitKey(c, event, mapped, exitOverlay) {
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (lanePackId(c) === 1 && mapped?.action === 'cancel') {
    event.preventDefault();
    if (typeof exitOverlay.returnFromExit === 'function') exitOverlay.returnFromExit();
    return true;
  }
  // Exit adapter is button-only; body keys other than chrome stay inert.
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleTitleSecondaryKey(c, event, mapped) {
  if (mapped.action === 'confirm' || mapped.action === 'cancel'
    || mapped.action === 'up' || mapped.action === 'down'
    || mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    callLane(c, 'secondaryKey', mapped.action, event);
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function dispatchTitleKeyEvent(c, event) {
  const key = keyForEvent(event, lanePackId(c) === 1);
  if (key === null) return true;
  // MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose
  // toWipiKey 0x3d634 result is nonzero. Browser-only keys resolve to
  // the 'any' wildcard, but they never reach TitleFrame_KeyPressed
  // 0x5e1e8 or NewGameSub_keyPressDelete 0x596fc. Pack 1 therefore
  // ignores 'any' unless the event is a forwarded phone key, in every
  // title view. Packs 2-6 keep their existing wildcard behaviour.
  if (lanePackId(c) === 1 && key === 'any' && !isPhoneKeyEvent(event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (isEditingTarget(event.target)) return true;
  event.preventDefault();
  unlockAudioLane(c);
  callLane(c, 'dispatchTitleKey', key);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleTitleOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'title' || !titleMenuOf(c)) return false;
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  const rankingOverlay = rankingOverlayOf(c);
  if (rankingOverlay) return handleTitleRankingKey(c, event);
  const exitOverlay = exitOverlayOf(c);
  if (exitOverlay) return handleTitleExitKey(c, event, mapped, exitOverlay);
  if (secondaryOf(c)) return handleTitleSecondaryKey(c, event, mapped);
  return dispatchTitleKeyEvent(c, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function consumeLiteralSevenNine(c, event) {
  // Literal native 7/9 while a notebook owner holds input: the original
  // overview/list/detail/options/help/quit/bag handlers ignore ASCII7/9
  // (no selection/page/detail/epoch/leaf change, no touchTab). Consume
  // here so mapped chars/keywords from Digit7/Numpad7/Digit9/Numpad9
  // (or key '7'/'9') never reach the icon seam below. The KeyC web alias
  // still maps to 'chars' and routes below; physical icon strip semantics
  // via secondaryTabIconTo/touchTab are unchanged.
  if (!isLiteralSevenOrNine(event)) return false;
  event.preventDefault();
  return true;
}
