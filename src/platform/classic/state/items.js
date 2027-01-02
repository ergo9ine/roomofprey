// @ts-check
/** Use-data, inventory and NPC-switch accessors. */
import { PackError } from '../../primitives/errors.js';
import { INVENTORY_MAX_SLOTS } from './shared.js';

/**
 * GameData_initUseData 0x3c298: all three bytes to 255 (signed -1), plus
 * the armed-only cursor write: setUseCursorIdx(-1) @ 0x2fecc runs only
 * when [use+0] >= 0 (@ 0x3c2ac-0x3c2bc), clearing item-use cursor mode.
 * @param {any} state
 */
export function initUseData(state) {
  const armed = Array.isArray(state.useData) && state.useData[0] >= 0;
  state.useData = [-1, -1, -1];
  if (armed) {
    state.useCursorIdx = -1;
    if (typeof state.cursorType === 'number' && state.cursorType === 1) {
      state.cursorType = 0;
    }
  }
}

/**
 * @param {any} id
 * @param {string} label
 * @returns {number}
 */
function requireItemType(id, label) {
  if (!Number.isInteger(id) || id < -128 || id > 127) {
    throw new RangeError(`${label}: expected signed item type -128..127, got ${id}`);
  }
  return id;
}

/**
 * Host inventory selection (ItemPopupList_setUseItem 0x4b3bc): the slot
 * index goes to +1 and that slot's item type to +0.
 * @param {any} state
 * @param {number} slot
 */
export function setUseItemSlot(state, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.itemSlots.length) {
    throw new RangeError(`setUseItemSlot: slot ${slot} out of range`);
  }
  const type = state.itemSlots[slot];
  if (type === null || type === undefined) {
    throw new PackError('STATE_ERROR', `setUseItemSlot: slot ${slot} is empty`);
  }
  state.useData[1] = slot;
  state.useData[0] = type;
}

/**
 * GameData_setUseChar 0x3b5d8: selected character goes to +2.
 * @param {any} state
 * @param {number} charId
 */
export function setUseChar(state, charId) {
  requireItemType(charId, 'setUseChar');
  state.useData[2] = charId;
}

/**
 * GameData_initOtherUser 0x3b5b4 (numeric key 1 path): clear only the
 * actor byte (+2) before toggling cursor mode. Selected item type and
 * inventory slot (+0/+1) are preserved. Distinct from GameData_initUseData,
 * which clears the whole tuple (ordinary menu 使用 resets actor to 0).
 */
/**
 * @param {any} state
 */
export function initOtherUser(state) {
  state.useData[2] = -1;
}

/**
 * GameData_changeNextUseItem 0x3c2e0 (Cursor_changeItem 0x30c84 path,
 * numeric key 3): advance to the next occupied inventory slot with wrap,
 * resolve that slot's item type into useData[0..1]; clear the actor (+2)
 * unless exactly one item is held (0x3c35c..36c). The flag1
 * preserve-current fast path (0x3c310..328) has no recovered selector
 * evidence here and is not modeled.
 * Empty bag: native takes ble @ 0x3c30c to mov r0,#0 @ 0x3c388 (zero
 * stores; the caller writes the cursor type only strne @ 0x30ce8), so
 * Pack 1 passes { silentEmpty: true } and gets a silent null no-op.
 * The default throw is the legacy packs 2..6 contract.
 * @param {any} state
 * @param {any} [opts]
 * @returns {{slot:number,type:any}|null}
 */
export function changeNextUseItem(state, opts = {}) {
  const { silentEmpty = false } = opts;
  const slots = state.itemSlots;
  const count = slots.filter((/** @type {any} */ s) => s !== null && s !== undefined).length;
  if (count === 0) {
    if (silentEmpty === true) return null;
    throw new PackError('STATE_ERROR', 'changeNextUseItem: inventory empty');
  }
  const cur = state.useData[1];
  const next = (!Number.isInteger(cur) || cur < 0 || cur >= slots.length) ? 0 : (cur + 1) % slots.length;
  const type = slots[next];
  if (type === null || type === undefined) {
    throw new PackError('STATE_ERROR', `changeNextUseItem: slot ${next} is empty`);
  }
  state.useData[1] = next;
  state.useData[0] = type;
  if (count !== 1) state.useData[2] = -1;
  return { slot: next, type };
}

// ---- inventory ----

/**
 * @param {any} packed
 * @param {string} label
 * @returns {number|null}
 */
function normalizePackedItem(packed, label) {
  if (!Number.isInteger(packed) || packed < 0 || packed > 255) {
    throw new RangeError(`${label}: expected u8 packed item, got ${packed}`);
  }
  if (packed > 199) return null;
  return packed % 100;
}

/**
 * EventMgr_increaseItem 0x364e0 / Item_insertItem 0x4a3b8 path: append
 * to the compact slot list. Packed values above 199 are ignored. A full
 * inventory returns false and leaves state unchanged (never throws);
 * the caller still runs its notification path.
 *
 * Defensive healing: null/undefined holes (which native removal never
 * produces, but an external direct slot writer may leave) are dropped
 * first so the dense invariant holds for every reader. Combine flows
 * should use removeItemAt instead of writing holes directly.
 * @param {any} state
 * @param {number} packed
 * @returns {boolean}
 */
export function insertItem(state, packed) {
  const type = normalizePackedItem(packed, 'insertItem');
  if (type === null) return false;
  if (state.itemSlots.some((/** @type {any} */ s) => s === null || s === undefined)) {
    state.itemSlots = state.itemSlots.filter((/** @type {any} */ s) => s !== null && s !== undefined);
  }
  if (state.itemSlots.length >= INVENTORY_MAX_SLOTS) return false;
  state.itemSlots.push(type);
  return true;
}

/**
 * EventMgr_removeItem 0x364b0 path: Item_removeItemAll over all slots,
 * then compact toward the front (Item_removeItem 0x4a22c). Removal never
 * adjusts useData; opcode 12/13 callers reset it explicitly.
 * @param {any} state
 * @param {number} packed
 * @returns {boolean}
 */
export function removeItemAll(state, packed) {
  const type = normalizePackedItem(packed, 'removeItemAll');
  if (type === null) return false;
  const before = state.itemSlots.length;
  state.itemSlots = state.itemSlots.filter((/** @type {any} */ slot) => slot !== type);
  return state.itemSlots.length !== before;
}

/**
 * Slot-based single-entry removal for combine/disassembly flows
 * (processItemMerge removes selected entries, higher slot first).
 * Compacts toward the front and returns the removed item type.
 * @param {any} state
 * @param {number} slot
 * @returns {any}
 */
export function removeItemAt(state, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= state.itemSlots.length) {
    throw new RangeError(`removeItemAt: slot ${slot} out of range for ${state.itemSlots.length} items`);
  }
  const [type] = state.itemSlots.splice(slot, 1);
  return type;
}

/**
 * Item_haveItem 0x4a444: scans occupied slots for the signed type id.
 * @param {any} state
 * @param {number} itemTypeId
 * @returns {boolean}
 */
export function haveItem(state, itemTypeId) {
  requireItemType(itemTypeId, 'haveItem');
  return state.itemSlots.some((/** @type {any} */ slot) => slot === itemTypeId);
}

// ---- NPC motion bank (2-bit values, opcode 30) ----

/**
 * setSwitchNpc path: the persistent bank keeps the motion masked to the
 * native two-bit store (motion value 2 remains 2, never booleanized).
 * The live sprite motion itself is kept separately by the caller.
 * @param {any} state
 * @param {number} mapId
 * @param {number} index
 * @param {number} motion
 */
export function writeNpcSwitch(state, mapId, index, motion) {
  if (!Number.isInteger(mapId)) throw new TypeError(`writeNpcSwitch: mapId must be an integer, got ${mapId}`);
  if (!Number.isInteger(index) || index < 0) {
    throw new RangeError(`writeNpcSwitch: index must be a non-negative integer, got ${index}`);
  }
  if (!Number.isInteger(motion)) throw new TypeError(`writeNpcSwitch: motion must be an integer, got ${motion}`);
  const key = String(mapId);
  const bank = state.npcSwitches[key] ?? {};
  bank[index] = motion & 3;
  state.npcSwitches[key] = bank;
}

/**
 * Read a persistent NPC motion (0 when never written).
 * @param {any} state
 * @param {any} mapId
 * @param {any} index
 * @returns {any}
 */
export function readNpcSwitch(state, mapId, index) {
  return state.npcSwitches[String(mapId)]?.[index] ?? 0;
}

// ---- serialization ----
