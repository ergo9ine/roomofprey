// @ts-check
/**
 * Notebook draft restore, close ownership and use-slot seams.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  rop1WallNow,
} from '../state.js';
import {
  inspectItem,
  isRoomIdle,
  pickUseSlot,
  restorePopupArmedTuple,
} from '../../application/player-actions.js';
import {
  mountNativeMenuLayer,
} from '../../presentation/ui/native-menu.js';
import {
  sessionOf,
  menuBucket,
  patchOn,
  firePatch,
  acquireBucket,
  nativeMenuOf,
  stateOf,
  timersBucket,
  docOf,
  lastSnapOf,
  catalogsOf,
  paintOwnerOf,
  frameLoopOf,
  optionsBucket,
  MENU_CADENCE_MS,
  playtimeNow,
  requestOf,
  syncChromeLane,
  packIdOf,
  notifyLane,
  screenOf,
  nativeTitleReturnOwnsInputLane,
  minimapOf,
  MENU_ACTION_ALLOW,
} from './shared.js';
import {
  closeSecondary,
} from './leaf-lifecycle.js';
import {
  runAction,
  handleActionError,
} from './notebook-open.js';
import {
  itemMenuOwnsPoint,
  charSelOwnsPoint,
} from './menu-points.js';
import {
  coveredInertStore,
} from './menu-layer.js';

/**
 * Restore the pre-action armed tuple (B148/B166/B226 helper).
 * @param {any} c
 * @returns {void}
 */
export function restoreArmedTuple(c) {
  const restored = restorePopupArmedTuple(sessionOf(c));
  if (!restored) return;
  const menu = menuBucket(c);
  menu.armedUseSlot = restored.armedUseSlot;
  menu.useCursorArmed = restored.useCursorArmed;
}

/** Drop stale menu drafts whenever the owner closes (never leak a modal).
 * @param {any} c
 * @returns {void}
 */
export function clearMenuDrafts(c) {
  const menu = menuBucket(c);
  const session = sessionOf(c);
  // Approved ROP1-B166 (S12-02): closing the notebook while the 전달 picker
  // is up transfers nothing, so the pre-전달 item state comes back. A halted
  // session is left untouched (teardown may run after a VM error).
  if (patchOn(c, 'ROP1-B166') && menu.transferDraft !== null && session?.error == null
    && session?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B166', 'clearMenuDrafts.transfer', null);
  }
  menu.transferDraft = null;
  // Approved ROP1-B226 (S11-V01): the APK drops the room's armed item when the notebook closes over the armed 조합 picker; the port restores it.
  // The APK needs the CLR that leaves the picker first
  // (keyPressed_SelectMerger 0x4b5d8 -16 -> 0x4b620), which changes no
  // item, so the pre-조합 armed item comes back on this no-change exit too.
  if (patchOn(c, 'ROP1-B226') && menu.armedCombineSlot !== null && session?.error == null
    && session?.gamePack?.id === 1) {
    restoreArmedTuple(c);
    firePatch(c, 'ROP1-B226', 'clearMenuDrafts.combine', null);
  }
  // Approved ROP1-B33 (S11-R4-01): the APK retains armed combine state across close and reopen; the port clears it.
  if (patchOn(c, 'ROP1-B33')) {
    if (menu.armedCombineSlot !== null) firePatch(c, 'ROP1-B33', 'clearMenuDrafts.clearCombine', null);
    menu.armedCombineSlot = null;
  }
  const acquire = acquireBucket(c);
  acquire.menuAcquireQueue = [];
  // Invalidate any pending acquisition draw/callback bound to the old
  // queue: a close/reopen must never let them touch the new owner.
  acquire.menuAcquireGen += 1;
  c?.api?.retireAcquireMount?.();
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: menu.armedCombineSlot, transferOpen: false });
}

/**
 * Publish a new menu-owned acquisition queue (bumps its identity).
 * @param {any} c
 * @param {Array<any>} entries
 * @returns {void}
 */
export function setMenuAcquireQueue(c, entries) {
  const acquire = acquireBucket(c);
  acquire.menuAcquireQueue = entries;
  acquire.menuAcquireGen += 1;
  c?.api?.retireAcquireMount?.();
}

/** Close without restoring a new session (lifecycle teardown).
 * @param {any} c
 * @returns {boolean}
 */
export function closeNativeMenuSilent(c) {
  const menu = menuBucket(c);
  stateOf(c).quicksave.pendingNativeQuitSave = null;
  stateOf(c).quicksave.quitSaveGen += 1;
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  stateOf(c).title.pendingNativeTitleReturn = null;
  timersBucket(c).pendingRoomTimerResume = null;
  menu.pendingNativeMenuOpen = null;
  menu.menuRepaintWanted = null;
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return false;
  closeSecondary(c);
  clearMenuDrafts(c);
  nativeMenu.close(false);
  c?.renderer?.invalidate?.();
  const layer = c?.api?.ensureNativeMenuLayer?.();
  const doc = docOf(c);
  if (layer && doc) {
    try {
      coveredInertStore().delete(layer);
      mountNativeMenuLayer(doc, layer, nativeMenu.snapshot(), lastSnapOf(c), catalogsOf(c), {});
    } catch {
      /* expected: teardown is best-effort */
    }
  }
  stateOf(c).chrome.lastPanelSig = null;
  return true;
}

/**
 * Menu input changes state immediately. Pack1 retains the old picture until
 * the scheduled menu Render; other packs keep their immediate/busy retry.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function requestMenuPaint(c, token) {
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return;
  if (sessionOf(c)?.gamePack?.id === 1) {
    const snap = nativeMenu.snapshot();
    menuBucket(c).menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
    return;
  }
  if (!paintOwnerOf(c)?.busy?.()) {
    c?.api?.renderGame?.(token);
    return;
  }
  const snap = nativeMenu.snapshot();
  menuBucket(c).menuRepaintWanted = { epoch: snap.epoch, rev: snap.rev };
}

/**
 * Restore the selected game period (B27/B82) after a notebook close.
 * @param {any} c
 * @returns {void}
 */
function restoreMenuPeriod(c) {
  const loop = frameLoopOf(c);
  if (sessionOf(c)?.gamePack?.id !== 1 || !loop?.nativeTimer) return;
  const patched = patchOn(c, 'ROP1-B27') || patchOn(c, 'ROP1-B82');
  // Approved ROP1-B27 (S10-03): the APK keeps the notebook's 50ms period when returning to a choice; the port restores gameTickMs.
  // Approved ROP1-B82 (S21-09): APK reference cancel keeps the menu rate; restore the selected game period.
  loop.nativeTimer.period = patched ? optionsBucket(c).gameTickMs : MENU_CADENCE_MS;
  if (patched) firePatch(c, 'ROP1-B27', 'closeNativeMenu.restorePeriod', { period: optionsBucket(c).gameTickMs });
}

/**
 * Finish the play-time side of an ordinary notebook close (B233).
 * @param {any} c
 * @param {boolean} [resumeChoiceRefPlaytime=false] Pre-close choice-reference return captured before nativeMenu.close(true) clears choiceRef.
 * @returns {boolean}
 */
function closeMenuPlaytime(c, resumeChoiceRefPlaytime = false) {
  // Approved ROP1-B233 (S18-V02): GMenuFrame_KeyPressed CLR 0x3b1b0 ->
  // EventMgr_OnMsgEvent 0x377f0 returns to the unconfirmed choice without a
  // clock call. Restart a play-time clock this notebook paused so only the
  // dwell is excluded; a pause already in force at open stays in force.
  const timers = timersBucket(c);
  const closeWall = sessionOf(c)?.gamePack?.id === 1
    ? playtimeNow(c)
    : Math.trunc(rop1WallNow(c));
  if (resumeChoiceRefPlaytime) {
    timers.retainedNativePlaytimeAnchor = closeWall;
    timers.retainedNativePlaytimePaused = false;
    timers.retainedNativeChoiceRefPlaytime = false;
    firePatch(c, 'ROP1-B233', 'closeNativeMenu.resumeChoiceRefPlaytime', null);
  }
  timers.lastPlaytimeTick = closeWall;
  return Boolean(resumeChoiceRefPlaytime);
}

/**
 * Native GameFrame return bookkeeping for a Pack-1 notebook close.
 * @param {any} c
 * @param {any} menu
 * @returns {void}
 */
function finishPack1MenuClose(c, menu) {
  // GameFrame's pause byte is process-lifetime BSS: title return and Continue
  // keep it (Approved ROP1-B120 clears it only when loader6 starts a new game).
  // Native GameFrame_Process @0x3dde4..0x3dde8 resumes on its next
  // scheduled process, not on the menu's input/close callback. Keep the
  // frozen value through this input; gameStep's guarded entry below
  // resumes once. Modal owners must remain paused.
  // Playtime also stays paused until Process when no gas timer is armed.
  // Installing GameFrame changes the period, not the outstanding menu
  // callback. Its next Process retains that already scheduled deadline.
  timersBucket(c).lastTick = timersBucket(c).lastMenuTick + MENU_CADENCE_MS - optionsBucket(c).gameTickMs;
  sessionOf(c).nativeCursorNeedsCheck = true;
  const idle = isRoomIdle(sessionOf(c).snapshot());
  // Ordinary GameFrame return re-arms its native firstDraw BGM call;
  // closing a choice reference menu does not install that room owner.
  if (idle) c?.api?.audioOwnerMarkNativeRoomReturn?.();
  timersBucket(c).pendingRoomTimerResume = idle && !timersBucket(c).timerRun.running
    ? { session: sessionOf(c), request: requestOf(c), timer: timersBucket(c).timerRun, playtime: true } : null;
  // Keep the notebook picture even without a gas timer. An unrelated
  // asset/input callback cannot paint the returned room before its tick.
  menu.menuRepaintWanted = { returnToRoom: true, session: sessionOf(c), request: requestOf(c) };
}

/**
 * Clear every pending notebook owner before a close.
 * @param {any} c
 * @param {any} menu
 * @param {any} nativeMenu
 * @returns {void}
 */
function clearMenuCloseState(c, menu, nativeMenu) {
  menu.pendingOverviewMenuPoint = null;
  menu.pendingItemMenuPoint = null;
  menu.pendingCharSelPoint = null;
  if (sessionOf(c)?.nativeCursorInput) sessionOf(c).nativeCursorInput.point = null;
  closeSecondary(c);
  clearMenuDrafts(c);
  nativeMenu.close(true);
  menu.menuRepaintWanted = null;
  c?.renderer?.invalidate?.();
  if (sessionOf(c)?.gamePack?.id === 1) finishPack1MenuClose(c, menu);
  else if (timersBucket(c).timerRun.remainingMs > 0 || timersBucket(c).timerRun.running) c?.api?.resumeTimer?.();
}

/** Ordinary close restores the same session; its next GameFrame_Process resumes the timer.
 * @param {any} c
 * @returns {boolean}
 */
export function closeNativeMenu(c) {
  const menu = menuBucket(c);
  stateOf(c).quicksave.pendingNativeQuitSave = null;
  stateOf(c).quicksave.quitSaveGen += 1;
  const nativeMenu = nativeMenuOf(c);
  if (!nativeMenu?.isOpen()) return false;
  const timers = timersBucket(c);
  const choiceRefReturn = sessionOf(c)?.gamePack?.id === 1 && nativeMenu?.snapshot?.()?.choiceRef === true;
  const resumeChoiceRefPlaytime = Boolean(choiceRefReturn) && patchOn(c, 'ROP1-B233')
    && timers.retainedNativeChoiceRefPlaytime === true;
  restoreMenuPeriod(c);
  clearMenuCloseState(c, menu, nativeMenu);
  closeMenuPlaytime(c, resumeChoiceRefPlaytime);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (sessionOf(c)?.gamePack?.id !== 1 && !paintOwnerOf(c)?.busy?.()) c?.api?.renderGame?.(requestOf(c));
  c?.api?.focusCanvas?.();
  return true;
}

/**
 * The same USE facade for keyboard/DOM and an admitted ItemMenu Render.
 * @param {any} c
 * @param {number} slot
 * @returns {void}
 */
export function applyMenuUseSlot(c, slot) {
  applyUseSlotState(c, slot);
  closeNativeMenu(c);
  if (sessionOf(c)?.gamePack?.id === 1) nativeMenuOf(c)?.setBagSel?.(0);
}

/**
 * @param {any} c
 * @param {number} slot
 * @returns {void}
 */
function applyUseSlotState(c, slot) {
  pickUseSlot(sessionOf(c), slot);
  const menu = menuBucket(c);
  menu.armedUseSlot = slot;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = true;
  nativeMenuOf(c)?.syncExternal?.({ mergeFirst: null, transferOpen: false });
  const detail = inspectItem(sessionOf(c), slot, catalogsOf(c));
  // S06-R30-01/S10-02/S11-R30-01/S05-V01: ItemPopupList_setUseItemMode 0x4b750 (setUseCursorIdx 0x2fecc + GameFrame_SetElementFunc 0x3dbbc + closeItemPopupList + ItemMenu_init) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1 && detail) notifyLane(c, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
}

/**
 * Inventory key callbacks commit synchronously, including while image
 * preflight is awaiting. Their changed epoch/revision retires that paint.
 * @param {any} c
 * @param {string} label
 * @param {(token: number) => void} thunk
 * @param {any} context
 * @returns {void}
 */
export function runItemMenuEffectAction(c, label, thunk, context) {
  if (context == null) {
    runAction(c, label, thunk, {
      menuOwned: true,
      // ItemPopupList_select 0x4b7f4..0x4b804 and CharSelMenu_KeyPressed
      // 0x2fbf0..0x2fc04 commit Use and return to GameFrame in this callback.
      immediateMenu: packIdOf(c) === 1 && (itemMenuOwnsPoint(c) || charSelOwnsPoint(c)),
    });
    return;
  }
  if (!itemMenuActionAllowed(c, context, label)) return;
  try {
    thunk(context.request);
  } catch (error) {
    handleActionError(c, error, context.request, label);
  }
}

/**
 * @param {any} c
 * @param {any} context
 * @param {number} token
 * @returns {boolean}
 */
function menuActionLive(c, context, token) {
  const menu = nativeMenuOf(c);
  return context.request === token && context.session === sessionOf(c)
    && c?.gate?.isCurrent(context.request) === true
    && paintOwnerOf(c)?.isOwner?.(context.request) === true
    && context.epoch === menu.snapshot().epoch;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function menuActionInputFree(c) {
  return screenOf(c) === 'game' && !stateOf(c).session.halt && !stateOf(c).session.paused
    && !nativeTitleReturnOwnsInputLane(c) && !c?.api?.quickSaveOwnsInput?.()
    && !c?.api?.terminalOwnsCanvas?.() && !c?.api?.hasTypedTerminalPending?.()
    && !stateOf(c).minigame?.mg && !minimapOf(c)?.isOpen();
}

/**
 * @param {any} c
 * @param {any} context
 * @param {string} label
 * @returns {boolean}
 */
function itemMenuActionAllowed(c, context, label) {
  if (context !== menuBucket(c).admittedItemMenuRender || context == null) return false;
  if (!menuActionLive(c, context, requestOf(c))) return false;
  return itemMenuOwnsPoint(c) && MENU_ACTION_ALLOW.has(label) && menuActionInputFree(c);
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function charSelActionAllowed(c, context) {
  if (context !== menuBucket(c).admittedCharSelRender || context == null) return false;
  if (context.draft !== menuBucket(c).transferDraft) return false;
  if (!menuActionLive(c, context, requestOf(c))) return false;
  return charSelOwnsPoint(c) && menuActionInputFree(c);
}

/**
 * Only transfer-confirm inside an admitted CharSel Render bypasses paintbusy.
 * @param {any} c
 * @param {(token: number) => void} thunk
 * @param {any} context
 * @returns {void}
 */
export function runCharSelTransferAction(c, thunk, context) {
  if (!charSelActionAllowed(c, context)) return;
  try {
    thunk(context.request);
  } catch (error) {
    handleActionError(c, error, context.request, 'transfer');
  }
}
