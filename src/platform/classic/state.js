// @ts-check
/**
 * Shared persistent game state for the generic VM (GameSession).
 *
 * Pure browser-safe module: no DOM, Audio, Buffer, process, or fs. All
 * containers are plain arrays/objects of numbers; every accessor validates
 * its inputs and throws TypeError/RangeError on malformed use instead of
 * reproducing native out-of-bounds memory access.
 *
 * Native packing (see .analysis/opencode/full-vm-conditions.md):
 * - Event, under and minimap banks are 1-bit LSB-first:
 *   byte[id>>3] >>> (id&7) & 1. Setters set iff value === 1 else clear.
 * - Char-info, quest and keyword banks are 2-bit MSB-first:
 *   byte[id>>2] >>> (6-2*(id&3)) & 3.
 * - `_useData` is three signed bytes [selectedItemType, inventorySlot,
 *   selectedCharacter]; initUseData sets all three to -1 (native 0xff).
 * - `_cntClear` is a signed byte; condition 7 compares it signed.
 */

export const STATE_VERSION = 1;

/**
 * Native inventory capacity (Item slots, 0xff-terminated save array).
 * Removal compacts toward the front; there are no stable holes.
 */
export const INVENTORY_MAX_SLOTS = 15;

/**
 * Fresh persistent state; transient script/queue state lives in vm.js.
 * @param {any} [opts]
 */
export function createGameState(opts = {}) {
  const { clearCount = 0 } = opts;
  if (!Number.isInteger(clearCount)) {
    throw new TypeError('createGameState: clearCount must be an integer');
  }
  return {
    version: STATE_VERSION,
    clearCount,
    triggerType: 255,
    eventBytes: [],
    underBytes: [],
    charBytes: [],
    questBytes: [],
    keywordBytes: [],
    minimapBytes: [],
    /** Compact inventory item-type slots (dense, never holes). */
    itemSlots: [],
    /** [selectedItemType, inventorySlot, selectedCharacter], -1 = none. */
    useData: [-1, -1, -1],
    cursorType: 0,
    cursorVisible: true,
    cursorDefSpd: 5,
    cursorFastSpd: 9,
    useCursorIdx: -1,
    /** Map-space cursor position. */
    cursor: { x: 0, y: 0 },
    /** Edge slot -> event id mapping (condition 0); -1 = unmapped. */
    edgeMap: [-1, -1, -1, -1],
    /** Doors of the current map (rebuilt on map load). */
    doors: [],
    /** Event zones of the current map (rebuilt on map load). */
    zones: [],
    /** "kind:index" -> { x, y } world-coordinate overrides (opcode 31). */
    objPos: Object.create(null),
    /** "kind:index" -> boolean visibility (opcode 33). */
    objShow: Object.create(null),
    /** Sprite index -> motion (opcode 30). */
    spriteMotions: Object.create(null),
    /** mapId -> { spriteIndex: motion } NPC persistence (opcode 30). */
    npcSwitches: Object.create(null),
    /** Selected BGM byte; 255 = stopped/disabled (condition 1). */
    selectedBgm: 255,
    bgmId: null,
    bgmEnabled: 1,
    /** { minutes, running } in game minutes; countdown is host-owned. */
    timer: { minutes: 0, running: false },
    /** Signed map-title frame counter; null when no title is showing. */
    titleCounter: null,
    flashlight: false,
    mapInverted: false,
    /** Cumulative opcode-27 inversion ops since the current background
     *  loaded (native framebuffer mutation count; exact replay ops). */
    bgInvertCount: 0,
    /** Raw background image id override (condition 4 / opcode 26). */
    bgImageId: null,
    /** Focus object { kind, index } or null (opcodes 0/4). */
    focus: null,
    /** Focus move request { direct, x, y } or null (opcode 3). */
    focusMove: null,
    /** Map blind { mode, type } or null (opcode 41). */
    blind: null,
    /** Map cover { inward, type, speed } or null (opcode 45). */
    cover: null,
    /** Persistent "screen stays covered" flag (native camera+0x4c): set by a
     *  skipped CoverOut/BlindOut, cleared by any CoverIn/BlindIn; survives
     *  map loads (drawMap 0x4f7a8 returns early while set). */
    covered: false,
    /** Map flash { param } or null (opcode 48). */
    flash: null,
    /** Screen shake { count, callsLeft, seed } or null (opcode 49). */
    shake: null,
    /** Colored alpha { direction, r, g, b, tail, alpha, dx } (opcode 44). */
    screenAlpha: null,
    /** Status-change latch for condition-chunk-1 recheck; never auto-set. */
    statusChanged: false,
  };
}

// ---- validation ----

/**
 * @param {any} id
 * @param {string} label
 * @returns {number}
 */
function requireBitId(id, label) {
  if (!Number.isInteger(id) || id < 0) {
    throw new RangeError(`${label}: expected non-negative integer id, got ${id}`);
  }
  return id;
}

/**
 * @param {any} slot
 * @param {string} label
 * @returns {number}
 */
function requireSlot2(slot, label) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 3) {
    throw new RangeError(`${label}: expected edge slot 0..3, got ${slot}`);
  }
  return slot;
}

// ---- 1-bit LSB-first banks (event / under / minimap) ----

/**
 * @param {any} bytes
 * @param {number} id
 * @returns {number}
 */
function readBit1(bytes, id) {
  const byte = bytes[id >> 3] ?? 0;
  return (byte >>> (id & 7)) & 1;
}

/**
 * @param {any} bytes
 * @param {number} id
 * @param {any} value
 */
function writeBit1(bytes, id, value) {
  const index = id >> 3;
  const mask = 1 << (id & 7);
  // Keep banks dense (no holes): gaps fill with 0 so snapshots and
  // saves stay JSON-stable without null-punning.
  for (let i = bytes.length; i < index; i++) bytes.push(0);
  const byte = bytes[index] ?? 0;
  bytes[index] = value === 1 ? (byte | mask) : (byte & ~mask);
  bytes[index] &= 0xff;
}

/**
 * Event switch bit (getSwitchEvent 0x3b858).
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchEvent(state, id) {
  requireBitId(id, 'getSwitchEvent');
  return readBit1(state.eventBytes, id);
}

/**
 * setSwitchEvent 0x3b884: set iff value === 1, otherwise clear.
 * @param {any} state
 * @param {number} id
 * @param {any} value
 */
export function setSwitchEvent(state, id, value) {
  requireBitId(id, 'setSwitchEvent');
  writeBit1(state.eventBytes, id, value);
}

/**
 * Under switch bit (getSwitchUnder 0x3bbac).
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchUnder(state, id) {
  requireBitId(id, 'getSwitchUnder');
  return readBit1(state.underBytes, id);
}

/**
 * setSwitchUnder 0x3bb68: set iff value === 1, otherwise clear.
 * @param {any} state
 * @param {number} id
 * @param {any} value
 */
export function setSwitchUnder(state, id, value) {
  requireBitId(id, 'setSwitchUnder');
  writeBit1(state.underBytes, id, value);
}

/**
 * Minimap bit (setSwitchMiniMapFloor 0x3b9a8, flattened floor*10+room).
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchMiniMap(state, id) {
  requireBitId(id, 'getSwitchMiniMap');
  return readBit1(state.minimapBytes, id);
}

/**
 * Minimap setter takes a normalized boolean (packed<=99).
 * @param {any} state
 * @param {number} id
 * @param {any} on
 */
export function setSwitchMiniMap(state, id, on) {
  requireBitId(id, 'setSwitchMiniMap');
  writeBit1(state.minimapBytes, id, on ? 1 : 0);
}

// ---- 2-bit MSB-first banks (char-info / quest / keyword) ----

/**
 * @param {any} bytes
 * @param {number} id
 * @returns {number}
 */
function readBits2(bytes, id) {
  const byte = bytes[id >> 2] ?? 0;
  return (byte >>> (6 - 2 * (id & 3))) & 3;
}

/**
 * @param {any} bytes
 * @param {number} id
 * @param {any} value
 */
function writeBits2(bytes, id, value) {
  const index = id >> 2;
  const shift = 6 - 2 * (id & 3);
  for (let i = bytes.length; i < index; i++) bytes.push(0);
  const byte = bytes[index] ?? 0;
  bytes[index] = (byte & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
}

/**
 * Char-info row state (getSwitchChar 0x3b684); row ids are not profiles.
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchChar(state, id) {
  requireBitId(id, 'getSwitchChar');
  return readBits2(state.charBytes, id);
}

/**
 * setSwitchChar 0x3c260 (without the same-profile clearing; vm owns that).
 * @param {any} state
 * @param {number} id
 * @param {any} value
 */
export function setSwitchChar(state, id, value) {
  requireBitId(id, 'setSwitchChar');
  if (!Number.isInteger(value)) throw new TypeError(`setSwitchChar: value must be an integer, got ${value}`);
  writeBits2(state.charBytes, id, value);
}

/**
 * Quest state (getSwitchQuest 0x3b800, shared getSwitch 0x3b5f8 packing).
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchQuest(state, id) {
  requireBitId(id, 'getSwitchQuest');
  return readBits2(state.questBytes, id);
}

/**
 * setQuestSwitch 0x3b830.
 * @param {any} state
 * @param {number} id
 * @param {any} value
 */
export function setSwitchQuest(state, id, value) {
  requireBitId(id, 'setSwitchQuest');
  if (!Number.isInteger(value)) throw new TypeError(`setSwitchQuest: value must be an integer, got ${value}`);
  writeBits2(state.questBytes, id, value);
}

/**
 * Keyword state (getSwitchKeyword 0x3b784).
 * @param {any} state
 * @param {number} id
 * @returns {number}
 */
export function getSwitchKeyword(state, id) {
  requireBitId(id, 'getSwitchKeyword');
  return readBits2(state.keywordBytes, id);
}

/**
 * setSwitchKeyword 0x3b7b4.
 * @param {any} state
 * @param {number} id
 * @param {any} value
 */
export function setSwitchKeyword(state, id, value) {
  requireBitId(id, 'setSwitchKeyword');
  if (!Number.isInteger(value)) throw new TypeError(`setSwitchKeyword: value must be an integer, got ${value}`);
  writeBits2(state.keywordBytes, id, value);
}

// ---- condition 11/12 predicates ----

/**
 * @param {any} ids
 * @param {any} read
 * @returns {boolean}
 */
function allSet(ids, read) {
  for (const id of ids) {
    if (!Number.isInteger(id) || id < 0 || id > 255) {
      throw new RangeError(`condition 11/12: expected u8 id, got ${id}`);
    }
    if (id === 255) continue;
    if (read(id) !== 1) return false;
  }
  return true;
}

/**
 * onCondDefaultSw 0x386d8: every non-255 event-bit id must be 1;
 * all-255 returns 1.
 * @param {any} state
 * @param {any} ids
 * @returns {boolean}
 */
export function condDefaultSw(state, ids) {
  if (!Array.isArray(ids) || ids.length !== 3) {
    throw new TypeError('condDefaultSw: expected exactly 3 ids');
  }
  return allSet(ids, (/** @type {any} */ id) => getSwitchEvent(state, id));
}

/**
 * onCondUnderSw 0x3867c: same over the under-bit bank.
 * @param {any} state
 * @param {any} ids
 * @returns {boolean}
 */
export function condUnderSw(state, ids) {
  if (!Array.isArray(ids) || ids.length !== 3) {
    throw new TypeError('condUnderSw: expected exactly 3 ids');
  }
  return allSet(ids, (/** @type {any} */ id) => getSwitchUnder(state, id));
}

// ---- edge map (condition 0) ----

/**
 * Condition 0 [edgeSlot, eventId]: `_idxEdgeMap[edgeSlot] = eventId`
 * (0x38d48). Slots are 0..3; values are event/condition-chunk indices,
 * not map ids. Always succeeds.
 * @param {any} state
 * @param {number} slot
 * @param {number} eventId
 */
export function setEdgeMap(state, slot, eventId) {
  requireSlot2(slot, 'setEdgeMap');
  if (!Number.isInteger(eventId) || eventId < 0 || eventId > 255) {
    throw new RangeError(`setEdgeMap: expected u8 eventId, got ${eventId}`);
  }
  state.edgeMap[slot] = eventId;
}

/**
 * canMoveMap 0x35474: edge 0 never moves; otherwise the signed mapped
 * event id must be strictly greater than 0 (mapping to 0 or 128..255
 * does not enable an edge transition).
 * @param {any} state
 * @param {number} edge
 * @returns {number}
 */
export function edgeEventFor(state, edge) {
  if (!Number.isInteger(edge) || edge < 0) {
    throw new RangeError(`edgeEventFor: expected non-negative edge, got ${edge}`);
  }
  if (edge === 0) return -1;
  const mapped = state.edgeMap[edge - 1] ?? -1;
  const signed = mapped > 127 ? mapped - 256 : mapped;
  return signed > 0 ? mapped : -1;
}

// ---- use-data tuple ----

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
    throw new Error(`setUseItemSlot: slot ${slot} is empty`);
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
    throw new Error('changeNextUseItem: inventory empty');
  }
  const cur = state.useData[1];
  const next = (!Number.isInteger(cur) || cur < 0 || cur >= slots.length) ? 0 : (cur + 1) % slots.length;
  const type = slots[next];
  if (type === null || type === undefined) {
    throw new Error(`changeNextUseItem: slot ${next} is empty`);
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

/**
 * @param {any} value
 * @returns {any}
 */
function cloneNullableObject(value) {
  return value === null ? null : { ...value };
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedArray(out, state, key) {
  if (state[key] !== undefined) out[key] = [...state[key]];
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedScalar(out, state, key) {
  if (state[key] !== undefined) out[key] = state[key];
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedObject(out, state, key) {
  if (state[key] !== undefined) out[key] = { ...state[key] };
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedMap(out, state, key) {
  if (state[key] !== undefined) out[key] = new Map(state[key]);
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedNullableObject(out, state, key) {
  if (state[key] !== undefined) out[key] = cloneNullableObject(state[key]);
}

/**
 * Base (pack-shared) clone fields, in the frozen snapshot key order.
 * @param {any} state
 * @returns {any}
 */
function cloneStateBase(state) {
  return {
    version: STATE_VERSION,
    clearCount: state.clearCount,
    triggerType: state.triggerType,
    eventBytes: [...state.eventBytes],
    underBytes: [...state.underBytes],
    charBytes: [...state.charBytes],
    questBytes: [...state.questBytes],
    keywordBytes: [...state.keywordBytes],
    minimapBytes: [...state.minimapBytes],
    itemSlots: [...state.itemSlots],
    useData: [...state.useData],
    cursorType: state.cursorType,
    cursorVisible: state.cursorVisible,
    cursorDefSpd: state.cursorDefSpd,
    cursorFastSpd: state.cursorFastSpd,
    useCursorIdx: state.useCursorIdx ?? -1,
    cursor: { ...state.cursor },
    edgeMap: [...state.edgeMap],
    doors: state.doors.map((/** @type {any} */ d) => ({ ...d })),
    zones: state.zones.map((/** @type {any} */ z) => ({ ...z })),
    objPos: Object.assign(Object.create(null), state.objPos),
    objShow: Object.assign(Object.create(null), state.objShow),
    spriteMotions: Object.assign(Object.create(null), state.spriteMotions),
    npcSwitches: Object.fromEntries(
      Object.entries(state.npcSwitches).map((/** @type {any} */ pair) => [pair[0], { ...pair[1] }]),
    ),
    selectedBgm: state.selectedBgm,
    bgmId: state.bgmId,
    bgmEnabled: state.bgmEnabled,
    timer: { ...state.timer },
    titleCounter: state.titleCounter,
    flashlight: state.flashlight,
    mapInverted: state.mapInverted,
    bgInvertCount: state.bgInvertCount,
    bgImageId: state.bgImageId,
    focus: cloneNullableObject(state.focus),
    focusMove: cloneNullableObject(state.focusMove),
    blind: cloneNullableObject(state.blind),
    cover: cloneNullableObject(state.cover),
    covered: state.covered === true,
    flash: cloneNullableObject(state.flash),
    shake: cloneNullableObject(state.shake),
    screenAlpha: cloneNullableObject(state.screenAlpha),
    statusChanged: state.statusChanged,
  };
}

/**
 * Carry the RoP4 run banks only when present, in the original key order
 * (absent on RoP1 snapshots, so the shared frozen shape never changes).
 * @param {any} out
 * @param {any} state
 */
function putRoP4CloneFields(out, state) {
  putClonedArray(out, state, 'selectBytes4');
  putClonedArray(out, state, 'situBytes4');
  putClonedArray(out, state, 'situBBytes4');
  putClonedScalar(out, state, 'situSelect4');
  putClonedArray(out, state, 'charBytes4');
  putClonedArray(out, state, 'charMirrorBytes4');
  putClonedArray(out, state, 'keywordBytes4');
  putClonedArray(out, state, 'paramBytes4');
  putClonedArray(out, state, 'buyItems');
  putClonedArray(out, state, 'menuFlags4');
  putClonedScalar(out, state, 'menuByte4');
  putClonedScalar(out, state, 'showTitleBusy4');
  putClonedScalar(out, state, 'contextFlag');
  putClonedScalar(out, state, 'contextByte');
  putClonedObject(out, state, 'timer4');
  putClonedNullableObject(out, state, 'insTimer4');
  putClonedScalar(out, state, 'timerLatch4');
  putClonedMap(out, state, 'objSwitch4');
  putClonedMap(out, state, 'objMotion4');
  putClonedArray(out, state, 'opaqueDGameBytes');
  putClonedArray(out, state, 'opaqueCommonBytes');
  putClonedScalar(out, state, 'frameDelay4');
  putClonedScalar(out, state, 'toneLeft4');
  putClonedScalar(out, state, 'toneBusy4');
  putClonedScalar(out, state, 'toneMode4');
}

/**
 * @param {any} state
 * @returns {any}
 */
function cloneState(state) {
  /** @type {any} */
  const out = cloneStateBase(state);
  putRoP4CloneFields(out, state);
  return out;
}

/**
 * Deep copy safe to retain or JSON-serialize.
 * @param {any} state
 * @returns {any}
 */
export function snapshotState(state) {
  return cloneState(state);
}

/**
 * Restore a snapshot produced by snapshotState; validates the version.
 * @param {any} data
 * @returns {any}
 */
export function restoreState(data) {
  if (data === null || typeof data !== 'object' || data.version !== STATE_VERSION) {
    throw new TypeError(`restoreState: unsupported state version ${data?.version ?? 'missing'}`);
  }
  const fresh = createGameState({ clearCount: data.clearCount ?? 0 });
  const out = { ...fresh, ...cloneState(data) };
  out.version = STATE_VERSION;
  // Cumulative inversion count: strict u16-range integer; legacy saves
  // without the field derive exactly from the boolean (true == 1 op).
  if (data.bgInvertCount === undefined || data.bgInvertCount === null) {
    if (typeof data.mapInverted !== 'boolean' && data.mapInverted !== undefined) {
      throw new TypeError('restoreState: mapInverted must be a boolean');
    }
    out.bgInvertCount = data.mapInverted === true ? 1 : 0;
    out.mapInverted = out.bgInvertCount > 0;
  } else {
    if (!Number.isInteger(data.bgInvertCount) || data.bgInvertCount < 0) {
      throw new RangeError(`restoreState: bgInvertCount must be an integer >= 0, got ${data?.bgInvertCount}`);
    }
    if (typeof out.mapInverted !== 'boolean') {
      throw new TypeError('restoreState: mapInverted must be a boolean');
    }
    if (out.mapInverted !== (out.bgInvertCount > 0)) {
      throw new RangeError('restoreState: mapInverted must equal (bgInvertCount > 0)');
    }
  }
  return out;
}
