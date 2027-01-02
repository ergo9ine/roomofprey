// @ts-check
/** Typed inventory, item-use, transfer and cursor-actor player actions. */
import { changeNextUseItem, getSwitchChar, initOtherUser } from '../../../../platform/classic/state.js';
import { getCharacterProfile, getItemDsc, getItemName, getRowCount } from '../../../../resources/catalogs.js';
import { PackError } from '../../../../platform/primitives/errors.js';
import {
  isRoomIdle,
  effectivePolicyFor,
  requireSession,
  clearNativeUseData,
  confirmNativeUseCursor,
  requireCatalogs,
  requireOccupiedSlot,
  snapshotToState,
  popupArmedTuples,
} from './shared.js';
import { hitTest } from './scene-layout.js';

/**
 * Inspect/confirm the object at a world point. Requires room idle;
 * throws while a script, title, camera, dialogue, or popup waits.
  * @param {any} session
  * @param {any} world
  * @param {any} snapshot
  * @param {any} mapRecord
 */
export function inspectAt(session, world, snapshot, mapRecord, spriteDefs = null, policy = null) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `inspectAt: room busy (wait=${snap.wait}, queued=${snap.queue?.length ?? 0})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  const hit = hitTest(world, snap, mapRecord, spriteDefs, effectivePolicy);
  if (hit === null) return { hit: null, dispatched: false };
  const dispatched = session.inspect(hit.eventId);
  return { hit, dispatched };
}

/**
 * Acquired items in actual slot order: [{ slot, type, name, dsc }].
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function listInventory(snapshot, catalogs) {
  requireCatalogs(catalogs);
  const slots = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  const out = [];
  for (let slot = 0; slot < slots.length; slot++) {
    const type = slots[slot];
    if (type === null || type === undefined) continue;
    out.push({ slot, type, name: getItemName(catalogs, type), dsc: getItemDsc(catalogs, type) });
  }
  return out;
}


/**
 * Exact catalog text for one inventory slot (inspect view).
 * @param {any} session
 * @param {any} slot
 * @param {any} catalogs
 */
export function inspectItem(session, slot, catalogs) {
  requireSession(session);
  requireCatalogs(catalogs);
  const type = requireOccupiedSlot(session, slot);
  return { slot, type, name: getItemName(catalogs, type), dsc: getItemDsc(catalogs, type) };
}

/**
 * Normal item 使用 (menu index 0, RTGM7; ItemPopupList_select 0x4b79c
 * clears the tuple, then 0x4b7f4..804): clear the prior tuple, set the
 * slot/type, reset the actor to protagonist profile 0, and arm item-use
 * cursor downstream. Does NOT preserve a previously selected other
 * character — that is the separate 전달 workflow below.
  * @param {any} session
  * @param {any} slot
 */
export function pickUseSlot(session, slot) {
  requireSession(session);
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(0);
  // ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc stores
  // cursor type 1 at menu confirm (unless idx == -1).
  confirmNativeUseCursor(session);
  return session.snapshot();
}

/**
 * One-shot normal use of the item in `slot` on `eventId`: same clear +
 * actor-0 selection as pickUseSlot, then item-use cursor (type 1) and
 * inspect with trigger type 1 so condition 14 can match useData[0].
 * Requires room idle. Transferred (nonzero-actor) uses must go through
 * transferItemTo + useTransferredItemOn so the chosen profile survives.
  * @param {any} session
  * @param {any} slot
  * @param {any} eventId
 */
export function useItemOn(session, slot, eventId) {
  requireSession(session);
  if (!Number.isInteger(eventId) || eventId < 0) {
    throw new RangeError(`player-actions: bad target event ${String(eventId)}`);
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `useItemOn: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(0);
  confirmNativeUseCursor(session);
  const dispatched = session.inspect(eventId);
  return { slot, type: session.game.useData[0], eventId, dispatched };
}

/**
 * Native menu action-confirm tuple adapters.
 *
 * `ItemPopupList_select` 0x4b784 calls `GameData_initUseData` 0x3c298
 * before the action jump table: all three useData bytes go to -1.
 * Merely viewing the bag/popup or moving selection never touches the
 * tuple; these adapters run only when an action is CONFIRMED. Removal
 * itself still never adjusts useData (opcodes 12/13 reset it
 * explicitly); the menu caller clears at these boundaries instead.
 */

/**
 * Clear the whole tuple (initUseData): action-confirm entry and failure.
 * @param {any} session
 */
export function clearMenuTuple(session) {
  requireSession(session);
  clearNativeUseData(session);
  return session.snapshot();
}

// Approved ROP1-B148 (S11-01): the APK clears the armed tuple at
// ItemPopupList_select 0x4b79c (GameData_initUseData 0x3c298) before its
// action jump table, so a cancelled/failed popup action still drops the
// item in use. The port keeps the native clear but remembers the tuple at
// action confirmation and restores it when the action changes no item.

/**
 * Approved ROP1-B148 (S11-01): remember the item tuple an item-popup action
 * found (useData, _iSelCursorIdx and cursor mode, plus the host's room item
 * cursor flags) so a cancel/failure can put it back exactly.
 *
 * Approved ROP1-B166 (S12-02): `includeCleared` also snapshots the native
 * cleared tuple [-1,-1,-1] (and its cursor state), so leaving the 전달
 * recipient picker restores exactly what the room had before the popup.
  * @param {any} session
  * @param {any} [host]
  * @param {Record<string, any>} [options]
 */
export function savePopupArmedTuple(session, host = null, { includeCleared = false } = {}) {
  requireSession(session);
  const game = session.game;
  const useData = game?.useData;
  if (session.gamePack?.id !== 1 || !Array.isArray(useData)
    || (!includeCleared && !(useData[0] >= 0))) {
    popupArmedTuples.delete(session);
    return null;
  }
  // The entry clear also runs setUseCursorIdx(-1) 0x2fecc on the live
  // NativeCursorInput: under the foot cursor it only rewrites the saved
  // before-type, and under the item cursor it rewrites the visible mode and
  // an in-flight OK confirmation. Keep that transient state so the rollback
  // puts the room cursor back exactly as the popup action found it.
  const input = session.nativeCursorInput ?? null;
  const saved = {
    useData: [...useData],
    useCursorIdx: game.useCursorIdx ?? -1,
    cursorType: game.cursorType ?? 0,
    armedUseSlot: host?.armedUseSlot ?? null,
    useCursorArmed: host?.useCursorArmed === true,
    cursor: input === null ? null : {
      visualMode: input.visualMode,
      beforeFootMode: input.beforeFootMode,
      beforeFootMovement: input.beforeFootMovement === null ? null : { ...input.beforeFootMovement },
      contactMode: input.contact?.mode,
      movementMode: input.movement?.mode,
      confirmation: input.confirmation === null ? null : {
        mode: input.confirmation.mode,
        frameCount: input.confirmation.frameCount,
      },
    },
  };
  popupArmedTuples.set(session, saved);
  return saved;
}

/**
 * Approved ROP1-B148 (S11-01): roll back the item-popup clear when the
 * confirmed action changed no item. setUseCursorIdx 0x2fecc stores the item
 * type into _iSelCursorIdx and re-enters item cursor mode; the mode byte is
 * restored exactly as found.
  * @param {any} session
 */
export function restorePopupArmedTuple(session) {
  requireSession(session);
  const saved = popupArmedTuples.get(session) ?? null;
  popupArmedTuples.delete(session);
  if (!saved || session.gamePack?.id !== 1) return null;
  const game = session.game;
  game.useData = [...saved.useData];
  session.setUseCursorIndex(saved.useCursorIdx);
  if (game.cursorType !== saved.cursorType) session.setCursorType(saved.cursorType);
  // setUseCursorIdx re-enters the item visual; put the captured transient
  // cursor state (foot visual, saved before-type, contact/motion mode and an
  // in-flight confirmation) back on top of it.
  const input = session.nativeCursorInput ?? null;
  if (saved.cursor !== null && input !== null) {
    input.visualMode = saved.cursor.visualMode;
    input.beforeFootMode = saved.cursor.beforeFootMode;
    input.beforeFootMovement = saved.cursor.beforeFootMovement === null
      ? null : { ...saved.cursor.beforeFootMovement };
    if (input.contact && saved.cursor.contactMode !== undefined) input.contact.mode = saved.cursor.contactMode;
    if (input.movement && saved.cursor.movementMode !== undefined) input.movement.mode = saved.cursor.movementMode;
    if (input.confirmation && saved.cursor.confirmation !== null) {
      Object.assign(input.confirmation, saved.cursor.confirmation);
    }
  }
  return saved;
}

/**
 * Approved ROP1-B166 (S12-02): a completed 전달 keeps the native
 * [type,slot,profile] result, so its pre-popup snapshot is dropped without
 * rolling anything back (a later popup action must not restore it).
  * @param {any} session
 */
export function discardPopupArmedTuple(session) {
  requireSession(session);
  popupArmedTuples.delete(session);
}

/**
 * Combine arm (menu index 1 confirm; `setStateSelectMergedItem` 0x4b44c):
 * validate the occupied first slot, then clear the tuple and enter merge
 * selection. The caller opens the RTGM14 instruction notice and moves
 * grid selection to 0 through the menu owner.
  * @param {any} session
  * @param {any} slot
 */
export function armCombineSlot(session, slot) {
  requireSession(session);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `armCombineSlot: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  return { slot, type: session.game.itemSlots[slot] };
}

/**
 * Transfer open (menu index 3 confirm; 0x4b808 then CharSelMenu):
 * clear the tuple, then `ItemPopupList_setUseItem` 0x4b3bc stores the
 * chosen slot/type while the actor byte stays -1, yielding
 * [type,slot,-1] while the chooser is open and after cancellation.
 * No removal, quest, or dispatch here.
  * @param {any} session
  * @param {any} slot
 */
export function openTransferSlot(session, slot) {
  requireSession(session);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `openTransferSlot: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  return { slot, type: session.game.useData[0] };
}

/**
 * Explicit item 전달 (menu index 3, RTGM10; 0x4b808 then CharSelMenu):
 * clear the tuple, set the owned slot/type, then map the chosen ACQUIRED
 * RDI5 row (char state exactly 1 — transfer candidates exclude state 2)
 * through CharListInfo_getProfile into useData[2]. No removal, quest, or
 * dispatch here; the caller investigates with useTransferredItemOn.
 * Requires room idle.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} catalogs
  * @param {any} slot
  * @param {any} row
 */
export function transferItemTo(session, snapshot, catalogs, slot, row) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `transferItemTo: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  if (!Number.isInteger(row) || row < 0 || row >= getRowCount(catalogs, 5)) {
    throw new RangeError(`transferItemTo: bad character row ${String(row)}`);
  }
  if (getSwitchChar(snapshotToState(snap), row) !== 1) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `transferItemTo: row ${row} is not transferable`);
  }
  const profile = getCharacterProfile(catalogs, row);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(profile);
  // ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc stores
  // cursor type 1 at menu confirm (unless idx == -1).
  confirmNativeUseCursor(session);
  return { slot, type: session.game.useData[0], row, profile };
}

/**
 * Investigate `eventId` with an already-transferred tuple: switch to
 * item-use cursor and inspect WITHOUT reselecting (ItemPopupList_
 * setUseItemMode 0x4b764 path preserves [itemType,slot,selectedProfile]).
 * Requires room idle and a selected item type.
  * @param {any} session
  * @param {any} eventId
 */
export function useTransferredItemOn(session, eventId) {
  requireSession(session);
  if (!Number.isInteger(eventId) || eventId < 0) {
    throw new RangeError(`player-actions: bad target event ${String(eventId)}`);
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `useTransferredItemOn: room busy (wait=${snap.wait})`);
  }
  if (!Number.isInteger(session.game.useData[0]) || session.game.useData[0] < 0) {
    throw new PackError('ROP1_PLAYER_ACTIONS', 'useTransferredItemOn: no transferred item selected');
  }
  // Cursor_doingOkKey only dispatches its saved event. Item selection was
  // already committed by the menu, and the live cursor may now be foot.
  if (session.gamePack?.id !== 1) session.setCursorType(1);
  const dispatched = session.inspect(eventId);
  return { type: session.game.useData[0], profile: session.game.useData[2], eventId, dispatched };
}

/**
 * [audit-J1] Numeric key 3 item-cursor cycle (Cursor_changeItem 0x30c84 ->
 * GameData_changeNextUseItem 0x3c2e0). Flag = (useCursorIdx != -1 && cursorType == 0) ? 1 : 0.
 * With flag == 1 and useData[0] != -1, native returns 1 immediately, preserving
 * the currently armed item without advancing to the next slot.
 * Requires room idle. Pack 1 returns null on an empty bag (native return 0
 * changes nothing: no tuple/cursor write); other packs keep the legacy throw.
 * Never removes items or touches quest state.
  * @param {any} session
  * @param {any} [snapshot]
 */
export function cycleUseItem(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `cycleUseItem: room busy (wait=${snap.wait})`);
  }
  const curType = session.game?.cursorType ?? snap.cursorType ?? 0;
  const currentUseSlot = session.game?.useCursorIdx ?? -1;
  const currentItem = session.game?.useData?.[0] ?? -1;
  if (curType === 0 && currentUseSlot !== -1 && currentItem >= 0) {
    session.setCursorType(1);
    return { type: currentItem, slot: session.gamePack?.id === 1 ? session.game.useData[1] : currentUseSlot, preserved: true };
  }
  const moved = changeNextUseItem(session.game, { silentEmpty: session.gamePack?.id === 1 });
  if (moved === null) return null;
  // Cursor_changeItem 0x30c84 keeps item-use cursor mode for a selection.
  // GameData_changeNextUseItem calls setUseCursorIdx(new item type) before
  // Cursor_changeItem writes type1; the preserved branch above does not.
  confirmNativeUseCursor(session);
  return moved;
}

/**
 * [audit-J1] Numeric key 1 cursor/actor reset (GameData_initOtherUser 0x3b5b4 +
 * Cursor_changeCursor(0) at 0x2fdd0): clear only the actor byte and cycle
 * cursorType backwards mod N where N = (useCursorIdx == -1) ? 1 : 2.
 * With an item armed, this toggles between 1 and 0. Item type/slot stay selected.
 * Requires room idle.
  * @param {any} session
  * @param {any} [snapshot]
 */
export function resetUseActor(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `resetUseActor: room busy (wait=${snap.wait})`);
  }
  const n = (session.game?.useCursorIdx ?? -1) === -1 ? 1 : 2;
  const curType = session.game?.cursorType ?? snap.cursorType ?? 0;
  session.setCursorType(((curType - 1) + n) % n);
  initOtherUser(session.game);
  return session.snapshot();
}

/**
 * [audit-J1] Validated player direction step through the session's native
 * deadzone-follow movement (Cursor_MoveAndCheck, ordinary option 0).
 * Native Cursor_MoveAndCheck at 0x31644: cursorShow == 0 bails immediately.
 * dirX/dirY are -1/0/1; fast selects the 9px step (else 5px).
 * Requires room idle; edge probing stays with the caller.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} dirX
  * @param {any} dirY
 */
export function movePlayerCursor(session, snapshot, dirX, dirY, { fast = false, nativeKeyStep = null } = {}) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `movePlayerCursor: room busy (wait=${snap.wait})`);
  }
  const visible = session.game?.cursorVisible ?? snap.cursorVisible;
  if (visible === false) {
    return { snapshot: snap, atEdge: false };
  }
  return session.movePlayer(dirX, dirY, { fast, nativeKeyStep });
}

/**
 * Clear item-use mode (cursor type 0 + native use-data init).
 * @param {any} session
 */
export function clearUse(session) {
  requireSession(session);
  session.setCursorType(0);
  clearNativeUseData(session);
  return session.snapshot();
}

/**
 * Player picks an unlocked character for use
 * (GameData_setUseChar 0x3b5d8): the ROW's RDI5 profile id goes to
 * useData[2] (native condition 9 compares useData[2] against a profile
 * id; RDI5 profile directly indexes RDI4). Only natively unlocked rows
 * (char value 1) are selectable; requires room idle. The lock gate stays
 * on the row; the stored value is the profile.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} catalogs
  * @param {any} row
 */
export function selectUseCharacter(session, snapshot, catalogs, row) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `selectUseCharacter: room busy (wait=${snap.wait})`);
  }
  if (!Number.isInteger(row) || row < 0 || row >= getRowCount(catalogs, 5)) {
    throw new RangeError(`selectUseCharacter: bad character row ${String(row)}`);
  }
  if (getSwitchChar(snapshotToState(snap), row) !== 1) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `selectUseCharacter: row ${row} is not unlocked`);
  }
  const profile = getCharacterProfile(catalogs, row);
  return session.selectUseChar(profile);
}

/**
 * Native 15px room-edge eligibility band (Cursor_CheckMapEdge
 * 0x3089c..309ac: cursorX <= 15, cursorX >= mapW - 15,
 * cursorY <= 15, cursorY >= mapH - 15, all inclusive).
 */
