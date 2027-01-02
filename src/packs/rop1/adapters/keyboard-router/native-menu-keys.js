// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — notebook combine/notice/secondary/core menu keys.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { choiceTabAvailable } from '../../presentation/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../presentation/ui/native-phone-keys.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import {
  laneState,
  lanePackId,
  callLane,
  nativeMenuOf,
  secondaryOf,
  syncChromeLane,
  resetPanelSig,
  requestMenuPaintLane,
  isDirectionAction,
} from './shared.js';
import { consumeLiteralSevenNine } from './repeat-title-keys.js';

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
export function handleCombineNoticeKey(c, event, mapped, menu) {
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01):
  // dismissing the combine instruction only closes it; cursor stays on
  // slot 0 and merge mode stays armed — except cancel (CLR), which also
  // cancels the combine in the same press (keyPressed_SelectMerger
  // 0x4b5f8). Direction keys keep their native cursor move.
  // Decisions ride itemNoticeKeyDecision: direction keys ack-move,
  // cancel ack-cancel, other keys (incl. confirm/OK) ack-once.
  let decision = callLane(c, 'itemNoticeKeyDecision', 'combine-instruction', mapped.action);
  if (decision === undefined || decision === null) {
    if (mapped.action === 'cancel') decision = 'ack-cancel';
    else if (isDirectionAction(mapped.action)) decision = 'ack-move';
    else decision = 'ack-once';
  }
  const effect = typeof menu.confirm === 'function' ? menu.confirm() : null;
  if (decision === 'ack-move') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
    menu.move?.(mapped.action);
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
  } else if (decision === 'ack-cancel') {
    // S11-V01: the same CLR that closes RTGM14 continues to keyPressed_SelectMerger 0x4b5f8 (combine-cancel); Escape and the phone BACK CLR share this route.
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
    callLane(c, 'handleMenuEffect', typeof menu.cancel === 'function' ? menu.cancel() : null);
  } else {
    // 'ack-once': confirm and other delivered native keys dismiss
    // the instruction once; the merge selector stays armed on slot 0.
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
  }
  rop1FirePatch(c, 'ROP1-B128', 'keydown.combineInstruction', { action: mapped.action });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {boolean}
 */
export function handleNativeMenuNoticeKey(c, event, mapped, menu) {
  const noticeKind = menu.snapshot?.().noticeKind ?? null;
  if (noticeKind === 'save-saving') {
    // Save states 3/2: the real write runs; every input is consumed
    // and nothing acknowledges until completion replaces the notice.
    return true;
  }
  if (noticeKind === 'save-done') {
    // QuitMenu_KeyPressForSave 0x5ba34..0x5ba54 calls QuitMenu_Select(1)
    // 0x5b9e8..0x5ba08 (keyPressPopupMsg -5, step 0) for any key that
    // reaches the guest. toWipiKey 0x3d634 drops browser-only aliases,
    // so Pack 1 must not ack them. Packs 2-6 keep the mapped-key ack.
    if (lanePackId(c) === 1 && !isPhoneKeyEvent(event)) return true;
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    return true;
  }
  if (noticeKind === 'combine-instruction') {
    // MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose
    // toWipiKey 0x3d634 result is nonzero, so ItemMenu_KeyPressed
    // 0x4b228..0x4b25c never sees the browser I/T/C aliases; those keep
    // their ordinary alias handling below instead of acknowledging.
    const pack1 = lanePackId(c) === 1;
    if (pack1 && !isPhoneKeyEvent(event)) return false;
    if (pack1 && !rop1PatchEnabled(c, 'ROP1-B128')) {
      // Strict original: ItemMenu_KeyPressed's notice wrapper closes the
      // instruction for the delivered key, then continues to the ordinary
      // notebook owner with the SAME key (selection/cancel/move runs next).
      event.preventDefault();
      callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
      return false;
    }
    handleCombineNoticeKey(c, event, mapped, menu);
    return true;
  }
  if (noticeKind === 'general') {
    // Item general notice: keyboard OK-only closes (common primitive
    // keyPressPopupMsg 0x51734..51778); keyboard cancel and all other
    // keys are consumed while pending (never a nested cancel chain).
    const decision = callLane(c, 'itemNoticeKeyDecision', 'general', mapped.action);
    if (decision === 'ack-once') {
      event.preventDefault();
      callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    } else if (mapped.action === 'cancel') {
      event.preventDefault();
    }
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
export function handleNativeMenuSecondaryKey(c, event, mapped, menu) {
  if (mapped.action === 'confirm' || mapped.action === 'cancel'
    || mapped.action === 'up' || mapped.action === 'down'
    || mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    callLane(c, 'secondaryKey', mapped.action, event);
    return;
  }
  // Native leaf tab-icon strip: remaining tab aliases use the same
  // icon seam (same key inert; different key tears down with no
  // commit, then full Initialize to the overview). Literal native
  // 7/9 are ignored above and never reach this seam; physical icon
  // strip semantics unchanged. Forbidden choice tabs are rejected
  // BEFORE any secondary teardown so the current leaf
  // owner/selection/page survives.
  if (mapped.action !== 'inventory' && mapped.action !== 'chars' && mapped.action !== 'keywords') return;
  let tab = 2;
  if (mapped.action === 'inventory') tab = 0;
  else if (mapped.action === 'chars') tab = 1;
  if (!choiceTabAvailable(menu.snapshot(), tab)) return;
  callLane(c, 'secondaryTabIconTo', tab);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
export function handleNativeMenuCoreKey(c, event, mapped, menu) {
  if (mapped.action === 'confirm') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    return;
  }
  if (mapped.action === 'cancel') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.cancel === 'function' ? menu.cancel() : null);
    return;
  }
  if (mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    menu.move?.(mapped.action);
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
    return;
  }
  // Overview keyboard 2/8: GMenu_initTemp runs on the OLD tab before
  // the outer selected moves (character selection0; keyword
  // category0/focus1). Pointer tab changes retain: no reset there.
  // Leaf bag moves never touch overview presentation.
  if (mapped.action === 'up' || mapped.action === 'down') {
    event.preventDefault();
    const before = menu.snapshot();
    const overviewMove = !before.leaf && !secondaryOf(c);
    const oldTab = before.tab;
    menu.move?.(mapped.action);
    if (overviewMove) {
      const after = menu.snapshot();
      if (after.tab !== oldTab) callLane(c, 'overviewPresentationOnKeyboardTabChange', oldTab);
    }
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
    return;
  }
  if (mapped.action === 'inventory') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(0));
    return;
  }
  if (mapped.action === 'chars') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(1));
    return;
  }
  if (mapped.action === 'keywords') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(2));
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
export function handleNativeMenuOwnerKey(c, event, mapped) {
  const menu = nativeMenuOf(c);
  if (!menu || typeof menu.isOpen !== 'function' || menu.isOpen() !== true) return false;
  // Exclusive notebook owner: arrows/2/4/6/8 navigate, 5/Enter/Space
  // confirm, Escape cancels, I/7/9 switch tabs. Chrome keys (sound/
  // fullscreen) pass through; every other room action stays blocked.
  // Pack1 inventory Enter/Space runs the current key callback even when
  // its transparent button has focus; preventDefault below spends it once.
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  // Menu-owned acquisition queue: one OK acknowledges one output;
  // cancel and every other key return without closing it (native
  // ItemMenu_KeyPressed while EventMgr_isNtPopup). The raw Enter/Space
  // check below is deliberate: keyActionFor maps Enter/Space on any
  // focused BUTTON to null (native activation), and the underlying
  // bag slot keeps focus from the overview remount — without this,
  // natural keys would target the blocked slot instead of the modal
  // OK. preventDefault stops the underlying slot activation; the
  // identity guard in ackMenuAcquire keeps a key plus its native
  // button click to exactly one acknowledgment.
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (queue.length > 0) {
    if (mapped.action === 'confirm') {
      event.preventDefault();
      callLane(c, 'ackMenuAcquire');
    }
    return true;
  }
  if (handleNativeMenuNoticeKey(c, event, mapped, menu)) return true;
  if (consumeLiteralSevenNine(c, event)) return true;
  if (secondaryOf(c)) {
    handleNativeMenuSecondaryKey(c, event, mapped, menu);
    return true;
  }
  handleNativeMenuCoreKey(c, event, mapped, menu);
  return true;
}
