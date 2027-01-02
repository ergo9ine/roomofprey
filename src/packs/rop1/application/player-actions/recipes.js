// @ts-check
/** Room-edge dispatch, combination/disassembly recipes, acquisition dismissal and unlocked character/keyword views. */
import { getSwitchChar, getSwitchKeyword, insertItem, removeItemAt, setSwitchKeyword } from '../../../../platform/classic/state.js';
import {
  getCharacterDsc,
  getCharacterProfile,
  getCombinationInput,
  getCombinationResult,
  getDisasmInput,
  getItemDisAsmIdx,
  getItemDsc,
  getItemMixIdx,
  getItemName,
  getKeywordCategory,
  getKeywordDsc,
  getKeywordSubject,
  getProfileJob,
  getProfileName,
  getProfileSkill,
  getRowCount,
  getUiText,
} from '../../../../resources/catalogs.js';
import { PackError } from '../../../../platform/primitives/errors.js';
import {
  INVENTORY_CAPACITY,
  POPUP_ITEM,
  POPUP_CHAR,
  POPUP_KEYWORD,
  isRoomIdle,
  effectivePolicyFor,
  requireSession,
  clearNativeUseData,
  requireCatalogs,
  requireOccupiedSlot,
  isOccupiedSlot,
  snapshotToState,
  eligibleRoomEdge,
  popupArmedTuples,
} from './shared.js';

/**
 * Native edge confirmation (Cursor_doingOkKey 0x309e8 ->
 * Cursor_ChangeMapCursorDir 0x309b8 -> EventMgr_onMsgMoveEdge 0x3949c):
 * select the eligible edge FIRST, then dispatch exactly ONE
 * low-level session.moveEdge(edge). When the mapped action returns
 * false no other edge is attempted (native dispatches one chosen edge).
 * Requires room idle. Never touches hotspot/item state: with no
 * eligible edge nothing is dispatched and the armed tuple survives.
  * @param {any} session
  * @param {any} snapshot
 */
export function tryRoomEdge(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `tryRoomEdge: room busy (wait=${snap.wait})`);
  }
  const edge = eligibleRoomEdge(snap);
  if (edge === 0) return { edge: null, dispatched: false };
  const dispatched = session.moveEdge(edge);
  return { edge, dispatched };
}

// ---- combination (RDI0 mixCode -> RDI2 rows) ----

/**
 * Native ItemData_getCountMixedNote: negative -> 0, 0..99 -> 1, >99 -> 2.
 * @param {any} mixCode
 */
export function recipeCountForMixCode(mixCode) {
  if (!Number.isInteger(mixCode)) throw new TypeError('player-actions: mixCode must be an integer');
  if (mixCode < 0) return 0;
  if (mixCode <= 99) return 1;
  return 2;
}

/**
 * Native ItemData_getMixedNoteIdx mapping for one recipe slot (0 or 1).
 * @param {any} mixCode
 * @param {any} slot
 */
export function recipeIdForMixCode(mixCode, slot) {
  if (mixCode <= 99) {
    if (slot !== 0) throw new RangeError('player-actions: single-recipe code has only slot 0');
    return mixCode;
  }
  if (slot === 0) return Math.floor(mixCode / 10);
  if (slot === 1) return mixCode % 10;
  throw new RangeError('player-actions: recipe slot must be 0 or 1');
}

/**
 * Recipe ids an item type participates in (possibly empty).
 * @param {any} catalogs
 * @param {any} itemType
 */
export function recipesForItem(catalogs, itemType) {
  requireCatalogs(catalogs);
  const mixCode = getItemMixIdx(catalogs, itemType);
  const count = recipeCountForMixCode(mixCode);
  const out = [];
  for (let slot = 0; slot < count; slot++) out.push(recipeIdForMixCode(mixCode, slot));
  return out;
}

/**
 * Combination lookup for two item types. processItemMerge 0x4b4b0 searches
 * only the originally selected item's mix-code list (0x4b4d0, 0x4b510), so
 * recipe 7 (52+55 -> 56) succeeds when 55 is selected and fails when 52 is
 * selected (52 lists only recipe 6). Approved ROP1-B31 (S11-03) searches
 * both items' candidate lists. Returns { mixId, result } or null.
  * @param {any} catalogs
  * @param {any} selectedType
  * @param {any} otherType
 */
export function findRecipe(catalogs, selectedType, otherType, policy = null) {
  requireCatalogs(catalogs);
  // Approved ROP1-B31 (S11-03): the APK searches only the first item's recipes (55 then 52 succeeded, 52 then 55 failed); the port searches both items' candidate recipes.
  const effectivePolicy = effectivePolicyFor(null, policy);
  const b31 = effectivePolicy.isEnabled('ROP1-B31');
  const selectedRecipes = recipesForItem(catalogs, selectedType);
  const candidateRecipes = new Set(b31
    ? [...selectedRecipes, ...recipesForItem(catalogs, otherType)]
    : selectedRecipes);
  for (const mixId of candidateRecipes) {
    if (mixId < 0 || mixId >= getRowCount(catalogs, 2)) continue;
    const in0 = getCombinationInput(catalogs, mixId, 0);
    const in1 = getCombinationInput(catalogs, mixId, 1);
    const pair = (in0 === selectedType && in1 === otherType)
      || (in0 === otherType && in1 === selectedType);
    if (pair) {
      if (b31 && !selectedRecipes.includes(mixId)) {
        // Patched divergence: the other item's list supplied this recipe.
        effectivePolicy.patchFired({
          id: 'ROP1-B31',
          site: 'player-actions.findRecipe',
          detail: Object.freeze({ selectedType, otherType, mixId }),
        });
      }
      return { mixId, result: getCombinationResult(catalogs, mixId) };
    }
  }
  return null;
}

/**
 * Recipes available for one occupied slot (native pairs only).
 * @param {any} catalogs
 * @param {any} snapshot
 * @param {any} slot
 */
export function combinableWith(catalogs, snapshot, slot, policy = null) {
  requireCatalogs(catalogs);
  const slots = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  const type = slots[slot];
  if (type === null || type === undefined) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `player-actions: slot ${slot} is empty`);
  }
  const out = [];
  for (let other = 0; other < slots.length; other++) {
    if (other === slot) continue;
    const otherType = slots[other];
    if (otherType === null || otherType === undefined) continue;
    const recipe = findRecipe(catalogs, type, otherType, policy);
    if (recipe) {
      out.push({
        withSlot: other,
        withType: otherType,
        ...recipe,
        resultName: getItemName(catalogs, recipe.result),
      });
    }
  }
  return out;
}

/**
 * @param {any} slots
 */
function occupiedCount(slots) {
  return slots.filter((/** @type {any} */ s) => s !== null && s !== undefined).length;
}

/**
 * Native combine (processItemMerge 0x4b4b0): both entries removed
 * through the shared compact helper (higher slot first so the lower
 * index stays valid), only the RDI2 result appended. `slotA` is the
 * originally selected slot. Requires room idle; validates recipe,
 * selection, and capacity. Never forces flags or shows inaccessible
 * items. Removal itself never adjusts useData (opcodes 12/13 reset it
 * explicitly); but the menu-confirm entry clears the tuple first:
 * ItemPopupList_select 0x4b79c begins EVERY item popup action with
 * GameData_initUseData 0x3c298, unconditionally — even when the armed
 * item is not consumed, and even when the action then fails. That entry
 * clear carries the native armed-only cursor reset (see initUseData).
 * Merge-confirm same/empty slots never reach this entry: silent no-op.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} slotA
  * @param {any} slotB
 */
export function combineItems(session, catalogs, slotA, slotB, policy = null) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `combineItems: room busy (wait=${snap.wait})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  // Merge-confirm guards (keyPressed_SelectMerger at 0x4b5d8): confirming
  // the armed slot itself (isSelectedMergeItem -> bne @0x4b61c) or an
  // empty slot (ItemMenu_existItem 0 -> beq @0x4b61c) returns SILENTLY
  // with the merge still armed — no notice, no disarm, no tuple write.
  // Checked BEFORE the entry clear so a no-op mutates nothing.
  if (slotA === slotB) return { noop: true };
  if (!isOccupiedSlot(session, slotB)) return { noop: true };
  clearNativeUseData(session);
  const typeA = requireOccupiedSlot(session, slotA);
  const typeB = requireOccupiedSlot(session, slotB);
  const recipe = findRecipe(catalogs, typeA, typeB, effectivePolicy);
  if (!recipe) throw new PackError('ROP1_PLAYER_ACTIONS', `combineItems: no native recipe for ${typeA}+${typeB}`);
  if (occupiedCount(session.game.itemSlots) - 2 + 1 > INVENTORY_CAPACITY) {
    throw new PackError('ROP1_PLAYER_ACTIONS', 'combineItems: inventory full');
  }
  const first = Math.max(slotA, slotB);
  const second = Math.min(slotA, slotB);
  removeItemAt(session.game, first);
  removeItemAt(session.game, second);
  if (!insertItem(session.game, recipe.result)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', 'combineItems: inventory full');
  }
  // Approved ROP1-B148 (S11-01): a successful combine re-arms nothing; the
  // native clear stands and any pending rollback snapshot is dropped.
  popupArmedTuples.delete(session);
  return {
    mixId: recipe.mixId,
    consumed: [
      { slot: slotA, type: typeA },
      { slot: slotB, type: typeB },
    ],
    result: recipe.result,
    resultName: getItemName(catalogs, recipe.result),
    heading: getUiText(catalogs, 12),
  };
}

// ---- disassembly (RDI3 slots 0..2, -1 sentinel) ----

/**
 * Native disassembly outputs for an item type ([-1] absent filtered by caller).
 * @param {any} catalogs
 * @param {any} itemType
 */
export function disassemblyFor(catalogs, itemType) {
  requireCatalogs(catalogs);
  const disId = getItemDisAsmIdx(catalogs, itemType);
  if (disId < 0) return null;
  return {
    disId,
    outputs: [0, 1, 2].map((slot) => getDisasmInput(catalogs, disId, slot)),
  };
}

/**
 * Disassembly (processItemDisAsm 0x4b67c). The APK removes the source
 * at 0x4b6b0 and ignores each Item_insertItem result at 0x4b6e0, so a
 * full bag drops the outputs that do not fit. Approved ROP1-B30 (S11-02)
 * refuses before removeItemAt when every output would not fit, and leaves
 * the source in place. Requires room idle. Removal itself never adjusts
 * useData; but the menu-confirm entry clears the tuple first (with the
 * native armed-only cursor reset — see initUseData).
  * @param {any} session
  * @param {any} catalogs
  * @param {any} slot
 */
export function disassembleItem(session, catalogs, slot, policy = null) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `disassembleItem: room busy (wait=${snap.wait})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  clearNativeUseData(session);
  const type = requireOccupiedSlot(session, slot);
  const plan = disassemblyFor(catalogs, type);
  if (!plan) throw new PackError('ROP1_PLAYER_ACTIONS', `disassembleItem: ${getItemName(catalogs, type)} cannot be disassembled`);
  const present = plan.outputs.filter((v) => v !== -1);
  if (present.length === 0) throw new PackError('ROP1_PLAYER_ACTIONS', 'disassembleItem: empty disassembly row');
  if (effectivePolicy.isEnabled('ROP1-B30')
    && occupiedCount(session.game.itemSlots) - 1 + present.length > INVENTORY_CAPACITY) {
    effectivePolicy.patchFired({
      id: 'ROP1-B30',
      site: 'player-actions.disassembleItem',
      detail: Object.freeze({ slot, type, outputs: present.length }),
    });
    throw new PackError('ROP1_PLAYER_ACTIONS', 'disassembleItem: inventory full');
  }
  removeItemAt(session.game, slot);
  for (const output of present) {
    // Approved ROP1-B30 (S11-02): the APK drops excess disassembly outputs on full bag; the port refuses disassembly before consuming the source when capacity is insufficient.
    insertItem(session.game, output);
  }
  // Approved ROP1-B148 (S11-01): a successful disassemble re-arms nothing;
  // the native clear stands and any pending rollback snapshot is dropped.
  popupArmedTuples.delete(session);
  return {
    disId: plan.disId,
    consumed: { slot, type },
    outputs: present.map((t) => ({ type: t, name: getItemName(catalogs, t) })),
    heading: getUiText(catalogs, 11),
  };
}

// ---- acquisitions / choices / unlocked views ----

/**
 * Dismiss an acquisition popup, validating the expected popup type.
 * Returns exact catalog/RTGM text for the dismissed acquisition.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} expectedType
 */
export function dismissAcquisition(session, catalogs, expectedType, { nativeOwner = null } = {}) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (snap.wait !== 'popup' || snap.popup === null) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `dismissAcquisition: no popup waits (wait=${snap.wait})`);
  }
  if (snap.popup.type !== expectedType) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `dismissAcquisition: popup type ${snap.popup.type} is not ${expectedType}`);
  }
  let detail;
  if (expectedType === POPUP_ITEM) {
    detail = {
      itemId: snap.popup.itemId,
      heading: getUiText(catalogs, 26),
      subject: getItemName(catalogs, snap.popup.itemId),
      text: getItemDsc(catalogs, snap.popup.itemId),
    };
  } else if (expectedType === POPUP_CHAR) {
    const row = snap.popup.characterRow;
    const profile = getCharacterProfile(catalogs, row);
    detail = {
      characterRow: row,
      heading: getUiText(catalogs, 27),
      subject: getProfileName(catalogs, profile),
      text: getCharacterDsc(catalogs, row),
    };
  } else if (expectedType === POPUP_KEYWORD) {
    const id = snap.popup.keywordId;
    detail = {
      keywordId: id,
      heading: getUiText(catalogs, 28),
      subject: getKeywordSubject(catalogs, id),
      text: getKeywordDsc(catalogs, id),
    };
  } else {
    throw new RangeError(`dismissAcquisition: unknown popup type ${String(expectedType)}`);
  }
  if (nativeOwner !== null) session.requestPopupDismiss(nativeOwner);
  else session.dismissPopup();
  return detail;
}

/**
 * Blocking choice options with original label text (never autoselects).
 * @param {any} snapshot
 */
export function choiceOptions(snapshot) {
  if (snapshot?.wait !== 'select' || snapshot.select === null) {
    throw new PackError('ROP1_PLAYER_ACTIONS', `choiceOptions: no selection waits (wait=${snapshot?.wait})`);
  }
  return snapshot.select.options.map((/** @type {any} */ option, /** @type {any} */ index) => ({ index, ...option }));
}

/**
 * Answer a blocking choice with the original option index.
 * @param {any} session
 * @param {any} index
 */
export function answerChoice(session, index) {
  requireSession(session);
  return session.respondSelect(index);
}

/**
 * Unlocked character rows only (native value 1), with exact catalog text.
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function unlockedCharacters(snapshot, catalogs) {
  return characterFileEntries(snapshot, catalogs, { transferableOnly: true });
}

/**
 * General character-file reference (CharMenu_init(1) /
 * getCountEnableChar(1)): rows whose state is 1 OR 2, with exact catalog
 * text and their state. 전달 candidacy is strictly state 1
 * (getCountEnableChar(0)); pass { transferableOnly: true } — the
 * unlockedCharacters alias — for the transfer list. Unregistered rows (0)
 * stay hidden in both views. Selection/use gates always require state 1.
  * @param {any} snapshot
  * @param {any} catalogs
 */
export function characterFileEntries(snapshot, catalogs, { transferableOnly = false } = {}) {
  requireCatalogs(catalogs);
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const count = getRowCount(catalogs, 5);
  const out = [];
  for (let row = 0; row < count; row++) {
    const state = getSwitchChar(snapshotToState(snapshot), row);
    if (transferableOnly ? state !== 1 : (state !== 1 && state !== 2)) continue;
    const profile = getCharacterProfile(catalogs, row);
    out.push({
      row,
      profile,
      state,
      name: getProfileName(catalogs, profile),
      job: getProfileJob(catalogs, profile),
      skill: getProfileSkill(catalogs, profile),
      dsc: getCharacterDsc(catalogs, row),
    });
  }
  return out;
}

/**
 * Acquired keywords only (native value 2), with exact catalog text.
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function unlockedKeywords(snapshot, catalogs) {  requireCatalogs(catalogs);
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const count = getRowCount(catalogs, 6);
  const out = [];
  for (let id = 0; id < count; id++) {
    if (getSwitchKeyword(snapshotToState(snapshot), id) !== 2) continue;
    const category = getKeywordCategory(catalogs, id);
    out.push({
      id,
      category,
      categoryLabel: getUiText(catalogs, 31 + category),
      subject: getKeywordSubject(catalogs, id),
      dsc: getKeywordDsc(catalogs, id),
    });
  }
  return out;
}

/**
 * Keyword read-on-open (native keyword detail entry): an unread
 * acquired keyword (value 2) becomes read (value 3) synchronously on
 * detail open. Any other state is left untouched. The menu's frozen
 * enabled-id order never changes here; ordering is the caller's job.
 * Returns { marked, state }.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} id
 */
export function markKeywordRead(session, catalogs, id) {
  requireSession(session);
  requireCatalogs(catalogs);
  const count = getRowCount(catalogs, 6);
  if (!Number.isInteger(id) || id < 0 || id >= count) {
    throw new RangeError(`markKeywordRead: keyword id 0..${count - 1} required`);
  }
  const before = getSwitchKeyword(snapshotToState(session.snapshot()), id);
  if (before !== 2) return { marked: false, state: before };
  setSwitchKeyword(session.game, id, 3);
  return { marked: true, state: 3 };
}
