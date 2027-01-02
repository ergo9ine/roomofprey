// @ts-check
/** Persistent switch banks and condition helpers. */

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
