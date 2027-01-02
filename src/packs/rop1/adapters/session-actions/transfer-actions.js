// @ts-check
/**
 * Item transfer, character-use selection, and room-edge probe actions.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { describeTransfer } from '../../presentation/ui/panels.js';
import { getProfileName } from '../../../../resources/catalogs.js';
import { discardPopupArmedTuple, inspectItem, isRoomIdle, restorePopupArmedTuple, selectUseCharacter, transferItemTo, tryRoomEdge } from '../../application/player-actions.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import { catalogsOf, lastSnapOf, menuState, minimapOf, notifyLane, sessionOf, stateOf, syncChromeLane } from './shared.js';
import { nativeMenuIsOpen } from './native-menu.js';

/**
 * Open the 전달 recipient menu for an owned item (no VM effects yet).
 * @param {any} h
 * @param {number} slot
 */
export function startTransferAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  if (minimapOf(h.c)?.isOpen?.() === true) {
    notifyLane(h, '미니맵을 먼저 닫으세요.');
    return;
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    notifyLane(h, '지금은 전달을 시작할 수 없습니다.');
    return;
  }
  try {
    inspectItem(session, slot, catalogs);
  } catch (error) {
    notifyLane(h, `전달할 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  menuState(h).transferDraft = { slot };
  menuState(h).armedCombineSlot = null;
  stateOf(h).chrome.lastPanelSig = null;
  syncChromeLane(h);
  const model = describeTransfer(session.snapshot(), catalogs, menuState(h).transferDraft);
  notifyLane(h, model ? `${model.name}: 전달할 인물을 고르세요.` : '전달할 인물을 고르세요.');
}

/**
 * Confirm 전달 (native 0x4b808 + CharSelMenu): clear the tuple, apply the
 * owned slot/type plus the chosen transferable row's mapped profile.
 * @param {any} h
 * @param {number} row
 */
export function confirmTransferAction(h, row) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const draft = menuState(h).transferDraft;
  if (!draft) return;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('transfer', () => {
    const applied = transferItemTo(session, session.snapshot(), catalogs, draft.slot, row);
    if (rop1PatchEnabled(h.c, 'ROP1-B166')) {
      // Approved ROP1-B166 (S12-02): a chosen recipient keeps the native
      // [type,slot,profile] result; the picker snapshot is not rolled back.
      if (typeof discardPopupArmedTuple === 'function') discardPopupArmedTuple(session);
      rop1FirePatch(h.c, 'ROP1-B166', 'confirmTransfer:discard-armed-tuple', {
        slot: applied.slot,
        profile: applied.profile,
      });
    }
    menuState(h).armedUseSlot = applied.slot;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = true;
    const detail = inspectItem(session, applied.slot, catalogs);
    const recipient = getProfileName(catalogs, applied.profile);
    notifyLane(h, `선택: ${detail.name} + ${recipient} — 조사 지점을 터치하세요.`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
    if (typeof h.c.api?.focusCanvas === 'function') h.c.api.focusCanvas();
  });
}

/**
 * Leave the 전달 recipient picker without a recipient. Approved ROP1-B166
 * restores the pre-전달 tuple; the APK leaves its stale [type,slot,-1].
 * @param {any} h
 */
export function cancelTransferAction(h) {
  if (!menuState(h).transferDraft) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const session = sessionOf(h);
  if (session?.gamePack?.id === 1 && rop1PatchEnabled(h.c, 'ROP1-B166')) {
    // Approved ROP1-B166 (S12-02): leaving the picker transfers nothing, so
    // restore the item tuple/flags the room had before 전달 was selected.
    if (typeof restorePopupArmedTuple === 'function') {
      const restored = restorePopupArmedTuple(session);
      if (restored) {
        menuState(h).armedUseSlot = restored.armedUseSlot;
        menuState(h).useCursorArmed = restored.useCursorArmed;
      }
    }
    rop1FirePatch(h.c, 'ROP1-B166', 'cancelTransfer:restore-armed-tuple');
  }
  menuState(h).transferDraft = null;
  stateOf(h).chrome.lastPanelSig = null;
  // S06-sweep: CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4 cancel shows no text;
  // pack 1 writes no #status sentence, packs 2-6 keep it.
  if (session?.gamePack?.id !== 1) notifyLane(h, '전달을 취소했습니다.');
  syncChromeLane(h);
}

/**
 * Clear local arming without touching VM busy waits (Escape path).
 * @param {any} h
 */
export function clearLocalArmingAction(h) {
  const menu = menuState(h);
  let changed = false;
  if (menu.transferDraft) {
    const session = sessionOf(h);
    if (session?.gamePack?.id === 1 && rop1PatchEnabled(h.c, 'ROP1-B166')) {
      // Approved ROP1-B166 (S12-02): a draft cancel rolls the item state back.
      if (typeof restorePopupArmedTuple === 'function') {
        const restored = restorePopupArmedTuple(session);
        if (restored) {
          menu.armedUseSlot = restored.armedUseSlot;
          menu.useCursorArmed = restored.useCursorArmed;
        }
      }
      rop1FirePatch(h.c, 'ROP1-B166', 'clearLocalArming:restore-armed-tuple');
    }
    menu.transferDraft = null;
    changed = true;
  }
  if (menu.armedUseSlot !== null) { menu.armedUseSlot = null; changed = true; }
  if (menu.armedCombineSlot !== null) { menu.armedCombineSlot = null; changed = true; }
  if (menu.useCursorArmed) { menu.useCursorArmed = false; changed = true; }
  if (changed) {
    stateOf(h).chrome.lastPanelSig = null;
    notifyLane(h, '선택을 해제했습니다.');
    syncChromeLane(h);
  }
}

/**
 * Pick an unlocked character row for use (useData[2] holds the profile).
 * @param {any} h
 * @param {number} row
 */
export function selectCharUseAction(h, row) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('char-select', () => {
    selectUseCharacter(session, lastSnapOf(h), catalogs, row);
    notifyLane(h, '인물을 선택했습니다. 조사 지점을 터치하세요.');
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
  });
}

/**
 * Confirm the native eligible edge at the session cursor, if any.
 * @param {any} h
 */
export function probeRoomEdgeAction(h) {
  const session = sessionOf(h);
  if (!session) return;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('edge', /** @param {any} token */ (token) => {
    const result = tryRoomEdge(session, session.snapshot());
    if (!result.dispatched) {
      notifyLane(h, '그 쪽으로는 갈 수 없습니다.');
      return;
    }
    h.c.api?.afterResume?.(token);
  });
}
