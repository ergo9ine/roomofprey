// @ts-check
/* GAME-PACK 3 (RoP3) content catalogs: the raw `d/DI_%02d` record reader with
 *  the native CSV accessors, the proven getter -> column table (incl. the NEW
 *  keyword `getChar` column), the served-content index (goals / missions /
 *  timeline added over RoP2's shape, room titles keyed by MINI-MAP idx), the
 *  three new banks' state, and the ending -> mission -> clear cascade.
 *
 * Native framing (identical to the RoP1/RoP2 family):
 *  - CSV_getOffset @0x6a47c: row N starts at Σ_{k<N} ((u16LE) size_k + 2); the
 *    row header is the u16 size, the body is `size` bytes.
 *  - CSV_getByte @0x6a6b8: (s8) buf[getOffset(row) + col], i.e. body[col-2];
 *    signed (ldrsb), so 0xFF reads as -1.
 *  - CSV_getText @0x6a4dc: start at body[col-2] (the length byte), skip `skip`
 *    whole [u8 len][len bytes CP949] strings, return that string. No NUL.
 *  - Names are ZERO-PADDED `d/DI_%02d` (MC_knlSprintk "%s%02d" @0x9fb68 +
 *    "d/DI_" @0xa01e0, ItemData_loadItemData @0x6a95c loop to 0xb) — RoP2 used
 *    `d/DI_%d`. Load timing (cache-miss must show nothing, not throw):
 *    eager 0..6 + 8..9, lazy 7 (MiniMap_loadRes @0x86ddc) and 10
 *    (TimeLine_Init @0x54edc).
 *
 * Getter -> column table (accessors3.txt @0x6a53c..0x6a888, all re-derived):
 *  g0 chars 12    age col2  sex col3  height col4 | name/job/talent col5 skip 0/1/2
 *                 (getCharTalent @0x6a654: ZERO callers — dead text, carried only)
 *  g1 profiles 100 subject col2 skip0 | dsc col2 skip1   (pid = char*10 + trait)
 *  g2 items 174   mix col=slot+2 for FOUR slots (Item_setMergedItem @0x6a04c
 *                 loop cmp r4,#0x4 — RoP2 had 3) | disAsm col6 | name col7 skip0
 *                 | dsc col7 skip1
 *  g3 recipes 77  in0 col2  in1 col3  result0 col4  result1 col5 (rows 56..76 pad)
 *  g4 disAsm 142  out slot col=slot+2 (rows 16..141 pad)
 *  g5 endings 30  SECTION col2 (NEW byte) | title/summary/dsc/hint col3 skip 0..3
 *                 (hint drawn by EndDscMenu_drawText — NEW 4th string)
 *  g6 keywords 210 category col2 | GETCHAR col3 (NEW) | roomIdx col4 | imgIdx col5
 *                 | subject col6 skip0 | dsc col6 skip1   (getKeywordGetChar @0x6a710)
 *  g7 goals 93    title col2 skip0 | dsc col2 skip1                       (NEW)
 *  g8 roomTitles 45 name col2 skip0 + exactly ONE reserved 0x00 byte/row
 *                 (indexed by _iMiniMapIdx @0xbe365 — Map_drawMapTitle @0x74b34 —
 *                 NOT _curMapNum: the 45-vs-50 question is resolved, not a defect)
 *  g9 missions 20 title col2 skip0 | dsc col2 skip1                       (NEW)
 *  g10 timeline 118 dsc col2 skip0                                        (NEW)
 *
 * Bank packings (GameData_getSwitch @0x4c5e8 / getBitSwitch @0x4c674):
 *  - 1-bit banks LSB-first: byte = id>>3, bit = id&7  (_switchMission 3B/20,
 *    _switchEnd 4B/30, _switchEvent 94B).
 *  - 2-bit banks MSB-FIRST: byte = id>>2, shift = (3-(id&3))*2, values 0..3
 *    (_switchKeyword 53B/210, _switchProfile 26B/100, _switchChar 4B/12).
 *    Same shape as RoP2's bits2Get/bits2Set (state2.js @0x3fec0 form) — order
 *    VERIFIED identical before reuse.
 *  - Timeline bank _iTimeLData @0xbccc8 is 4 chars x 33 slots = 132 BYTES
 *    (st_size 132; saveDGameData memcpy 0x84), columns = chars [0,2,4,9]
 *    (_iTimeCharData @0xa8084), 0xFF = empty slot, rows addressed BY VALUE
 *    into g10. op106 writes it (TimeLine_setTimeLineData @0x522d8, cursor
 *    latch @0x522a8); the port REJECTS out-of-range col/slot/dsc instead of
 *    reproducing the native unchecked store (spec-port step 6).
 *
 * Cascade (GameData_setSwitchEndOn @0x4f458): guard id<=0x1D; set bit in
 * _switchEnd; section = getEndSection(id); section 0 -> mission 4, 1 ->
 * mission 5, 2 -> mission 14 AND setClearCnt(1); sections 3/4 cascade
 * nothing. GameData_setMissionSwitch @0x4eda4: guard id<=0x13, val==1
 * idempotent, real set pushes the toast FIFO (MissionData_pushData @0x34338,
 * 20-ring) then, if ids 0..18 are ALL set, auto-awards mission 19.
 *
 * Reused VERBATIM from src/resources/rop2/catalogs2.js (framing-identical
 * layer, generic over the content handle): the byId-map indexing pattern and
 * loadRoP2Content validation via loadRoP3Content below, plus mixCandidates
 * (its `for (const recipeId of item.mix)` loop widens to 4 slots on RoP3 data
 * with zero code change), disassemblyOutputs, enabledKeywordIds,
 * enabledProfileIds and keywordsByCategory.
 *
 * No DOM, no fs: pure over the staged `public/assets3/catalogs.json` /
 * `content.json` payloads (Uint8Array/TextDecoder only).
 */

import {
  csvGetByte,
  csvGetText,
  indexCatalogContent,
  parseCsvGroupRows,
} from '../../../../platform/primitives/catalog-csv.js';

/**
 * @param {any} v
 * @returns {any}
 */
const asArray = (v) => (Array.isArray(v) ? v : []);

export const ROP3_CATALOG_FORMAT = 'roomofprey3-catalogs-v1';
export const ROP3_GROUP_NAMES = Object.freeze(
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((g) => `d/DI_${String(g).padStart(2, '0')}`),
);
export const ROP3_EXPECTED_ROWS = Object.freeze({
  0: 12, 1: 100, 2: 174, 3: 77, 4: 142, 5: 30, 6: 210, 7: 93, 8: 45, 9: 20, 10: 118,
});

// Table order follows d/DI_00..10. A successful JSON parse alone does not
// ensure that inventory references and ending rewards can be resolved.
const BOOT_TABLES = [
  ['chars', 'name', 'job', 'talent'], ['profiles', 'subject', 'dsc'],
  ['items', 'name', 'dsc'], ['recipes'], ['disassembly'],
  ['endings', 'title', 'summary', 'dsc', 'hint'], ['keywords', 'subject', 'dsc'],
  ['goals', 'title', 'dsc'], ['roomTitles', 'name'], ['missions', 'title', 'dsc'], ['timeline', 'dsc'],
];
/**
 * @param {any} id
 * @returns {any}
 */
const isItemId = (id) => Number.isInteger(id) && id >= 0 && id < /** @type {any} */ (ROP3_EXPECTED_ROWS)[2];

/**
 * @param {any} item
 * @param {any} doc
 * @returns {any}
 */
function validItemLinks(item, doc) {
    /**
   * @param {any} id
   * @returns {any}
   */
  const mix = (id) => id === -1 || (Number.isInteger(id) && doc.recipes[id]?.reachable === true
    && [doc.recipes[id].in0, doc.recipes[id].in1].includes(item.id));
  return Array.isArray(item.mix) && item.mix.length === 4 && item.mix.every(mix)
    && (item.disAsm === -1 || (Number.isInteger(item.disAsm) && doc.disassembly[item.disAsm]?.padding === false));
}

/**
 * @param {any} doc
 * @returns {any}
 */
function validateBootItems(doc) {
  if (!doc.items.every((/** @type {any} */ item) => validItemLinks(item, doc))) throw new Error('content.json — items');
  if (!doc.recipes.every((/** @type {any} */ r) => [r.in0, r.in1, r.result0].every(isItemId)
    && (r.result1 === -1 || isItemId(r.result1)))) throw new Error('content.json — recipes');
  if (!doc.disassembly.every((/** @type {any} */ r) => Array.isArray(r.outputs) && r.outputs.every(isItemId)
    && r.outputs.length === (r.padding ? 0 : r.count))) throw new Error('content.json — disassembly');
}

/**
 * @param {any} doc
 * @returns {any}
 */
export function validateRoP3BootContent(doc) {
  if (doc?.format !== 'roomofprey3-content-v1') throw new Error('content.json — format');
  BOOT_TABLES.forEach(([name, ...fields], group) => {
    const rows = doc[name];
    if (!Array.isArray(rows) || rows.length !== /** @type {any} */ (ROP3_EXPECTED_ROWS)[group]
      || !rows.every((row, id) => row?.id === id && fields.every((k) => typeof row[k] === 'string' && row[k]))) {
      throw new Error(`content.json — ${name}`);
    }
  });
  validateBootItems(doc);
  if (!doc.endings.every((/** @type {any} */ r) => Number.isInteger(r.section) && r.section >= 0 && r.section <= 4)) {
    throw new Error('content.json — endings');
  }
  for (const [key, count] of Object.entries({ 't/T_SYS': 37, 't/T_CASH': 40, 't/T_NET': 12, 't/T_SURVEY': 40 })) {
    const lines = doc.textBanks?.[key]?.entries;
    if (!Array.isArray(lines) || lines.length !== count || !lines.every((s) => typeof s === 'string' && s)) {
      throw new Error(`content.json — ${key}`);
    }
  }
  return doc;
}

/** [fixedBodyBytes, stringCount, reservedTrailingBytes] per group (shape walk
 *  must consume the body exactly — the independent re-parse proved all 11
 *  groups exact-EOF under this table; g8 alone reserves 1 byte per row). */
export const ROP3_ROW_SHAPES = Object.freeze({
  0: [3, 3, 0], 1: [0, 2, 0], 2: [5, 2, 0], 3: [4, 0, 0], 4: [3, 0, 0],
  5: [1, 4, 0], 6: [4, 2, 0], 7: [0, 2, 0], 8: [0, 1, 1], 9: [0, 2, 0], 10: [0, 1, 0],
});
export const ROP3_EAGER_GROUPS = Object.freeze([0, 1, 2, 3, 4, 5, 6, 8, 9]);
export const ROP3_LAZY_GROUPS = Object.freeze({ 7: 'minimap', 10: 'timeline' });

/* ------------------------------ raw catalog ------------------------------ */

/** Validate + index the staged catalogs.json (row bodies verbatim).
 *  FAIL-CLOSED: every shape/count/framing mismatch throws — a group can never
 *  degrade into silently-empty getters. */
/**
 * @param {any} json
 * @returns {any}
 */
export function loadRoP3Catalogs(json) {
  if (!json || json.format !== ROP3_CATALOG_FORMAT || !json.groups || typeof json.groups !== 'object') {
    throw new Error('rop3 catalogs: unexpected catalogs.json schema');
  }
  const groups = [];
  for (let g = 0; g <= 10; g += 1) {
    const name = `d/DI_${String(g).padStart(2, '0')}`;
    const raw = json.groups[String(g).padStart(2, '0')];
    if (!raw || raw.name !== name || !Array.isArray(raw.rows)) {
      throw new Error(`rop3 catalogs: group ${name} missing or mislabelled`);
    }
    if (raw.count !== /** @type {any} */ (ROP3_EXPECTED_ROWS)[g] || raw.rows.length !== raw.count) {
      throw new Error(`rop3 catalogs: group ${name} count ${raw.count}/${raw.rows.length} != ${/** @type {any} */ (ROP3_EXPECTED_ROWS)[g]}`);
    }
    const rows = parseCsvGroupRows(raw.rows, /** @type {any} */ (ROP3_ROW_SHAPES)[g], {
      groupName: name,
      expectedCount: /** @type {any} */ (ROP3_EXPECTED_ROWS)[g],
      declaredByteLength: raw.byteLength,
      label: 'rop3 catalogs',
    });
    groups.push(Object.freeze({ name, rows, byteLength: raw.byteLength }));
  }
  return Object.freeze({ raw: json, groups: Object.freeze(groups) });
}

/**
 * @param {any} cat
 * @param {any} groupId
 * @returns {any}
 */
export function roP3RowCount(cat, groupId) {
  const group = cat?.groups?.[groupId];
  if (!group) throw new RangeError(`rop3 catalogs: no group ${String(groupId)}`);
  return group.rows.length;
}

/**
 * @param {any} cat
 * @param {any} groupId
 * @param {any} rowId
 * @returns {any}
 */
function roP3Row(cat, groupId, rowId) {
  const group = cat?.groups?.[groupId];
  if (!group) throw new RangeError(`rop3 catalogs: no group ${String(groupId)}`);
  if (!Number.isInteger(rowId) || rowId < 0 || rowId >= group.rows.length) {
    throw new RangeError(`rop3 catalogs: group ${group.name} has no row ${String(rowId)}`);
  }
  return group.rows[rowId];
}

/* Mirror of CSV_getByte @0x6a6b8: SIGNED byte at body[col-2]. */
/**
 * @param {any} cat
 * @param {any} groupId
 * @param {any} rowId
 * @param {any} col
 * @returns {any}
 */
export function csvByte(cat, groupId, rowId, col) {
  if (!Number.isInteger(col) || col < 2) {
    throw new RangeError(`rop3 catalogs: byte col ${String(col)}`);
  }
  return csvGetByte(roP3Row(cat, groupId, rowId), col, 'rop3 catalogs', `group ${groupId} row ${rowId} `);
}

/* Mirror of CSV_getText @0x6a4dc: skip `skip` length-prefixed strings from
 *  body[col-2] and decode the selected one as CP949. */
/**
 * @param {any} cat
 * @param {any} groupId
 * @param {any} rowId
 * @param {any} col
 * @param {any} skip
 * @returns {any}
 */
export function csvText(cat, groupId, rowId, col, skip = 0) {
  if (!Number.isInteger(col) || col < 2 || !Number.isInteger(skip) || skip < 0) {
    throw new RangeError(`rop3 catalogs: text col ${String(col)}/${String(skip)}`);
  }
  return csvGetText(roP3Row(cat, groupId, rowId), col, skip, 'rop3 catalogs', `group ${groupId} row ${rowId} `);
}

/* ---------------------- getters, native spelling ------------------------- */

// d/DI_00 chars — getCharAge/Sex/Height @0x6a760/0x6a750/0x6a740 (cols 2..4),
// getCharName/Job/Talent @0x6a67c/0x6a668/0x6a654 (col 5, skip 0/1/2).
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharAge = (cat, id) => csvByte(cat, 0, id, 2);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharSex = (cat, id) => csvByte(cat, 0, id, 3);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharHeight = (cat, id) => csvByte(cat, 0, id, 4);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharName = (cat, id) => csvText(cat, 0, id, 5, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharJob = (cat, id) => csvText(cat, 0, id, 5, 1);
/** DEAD TEXT: zero call sites in the whole .text scan — carried, never surfaced. */
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getCharTalent = (cat, id) => csvText(cat, 0, id, 5, 2);

// d/DI_01 profiles — getProfileSubect @0x6a640 / getProfileDsc @0x6a62c (col 2).
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getProfileSubect = (cat, id) => csvText(cat, 1, id, 2, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getProfileDsc = (cat, id) => csvText(cat, 1, id, 2, 1);

// d/DI_02 items — getMixIdx @0x6a888 col=slot+2 (FOUR slots), getDisAsmIdx
// @0x6a868 col6, getName @0x6a6a4 / getDsc @0x6a690 col7 skip 0/1.
/**
 * @param {any} cat
 * @param {any} id
 * @param {any} slot
 * @returns {any}
 */
export const getMixIdx = (cat, id, slot) => {
  if (slot !== 0 && slot !== 1 && slot !== 2 && slot !== 3) {
    throw new RangeError(`rop3 catalogs: bad mix slot ${String(slot)}`);
  }
  return csvByte(cat, 2, id, slot + 2);
};
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getDisAsmIdx = (cat, id) => csvByte(cat, 2, id, 6);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getRoP3ItemName = (cat, id) => csvText(cat, 2, id, 7, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getRoP3ItemDsc = (cat, id) => csvText(cat, 2, id, 7, 1);

// d/DI_03 recipes — getMixedItemIdx @0x6a7a4 cols 2/3, getMixedResultIdx
// @0x6a770 cols 4/5 (native callers mask +0xff; the raw accessor stays signed).
/**
 * @param {any} cat
 * @param {any} id
 * @param {any} slot
 * @returns {any}
 */
export const getRecipeInput = (cat, id, slot) => {
  if (slot !== 0 && slot !== 1) throw new RangeError(`rop3 catalogs: bad recipe input ${String(slot)}`);
  return csvByte(cat, 3, id, slot + 2);
};
/**
 * @param {any} cat
 * @param {any} id
 * @param {any} slot
 * @returns {any}
 */
export const getRecipeResult = (cat, id, slot) => {
  if (slot !== 0 && slot !== 1) throw new RangeError(`rop3 catalogs: bad recipe result ${String(slot)}`);
  return csvByte(cat, 3, id, slot + 4);
};

// d/DI_04 disAsm — getItemIdxDisAsm @0x6a810 col=slot+2.
/**
 * @param {any} cat
 * @param {any} id
 * @param {any} slot
 * @returns {any}
 */
export const getItemIdxDisAsm = (cat, id, slot) => {
  if (slot !== 0 && slot !== 1 && slot !== 2) throw new RangeError(`rop3 catalogs: bad disasm slot ${String(slot)}`);
  return csvByte(cat, 4, id, slot + 2);
};

// d/DI_05 endings — getEndSection @0x6a730 col2 (NEW), title/summary/dsc/hint
// @0x6a618/0x6a604/0x6a5f0/0x6a5dc col3 skip 0..3.
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getEndSection = (cat, id) => csvByte(cat, 5, id, 2);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getEndTitle = (cat, id) => csvText(cat, 5, id, 3, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getEndSummary = (cat, id) => csvText(cat, 5, id, 3, 1);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getEndDsc = (cat, id) => csvText(cat, 5, id, 3, 2);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getEndHint = (cat, id) => csvText(cat, 5, id, 3, 3);

// d/DI_06 keywords — getKeywordCategory @0x6a720 col2, getKeywordGetChar
// @0x6a710 col3 (NEW), getKeywordRoomIdx @0x6a700 col4 (MINI-MAP space 0..44,
// KeywordMenu_drawBg @0x6c3b0 compares it against _iMiniMapIdx @0xbe365),
// getKeywordImgIdx @0x6a6f0 col5, subject/dsc @0x6a5c8/0x6a5b4 col6 skip 0/1.
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordCategory = (cat, id) => csvByte(cat, 6, id, 2);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordGetChar = (cat, id) => csvByte(cat, 6, id, 3);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordRoomIdx = (cat, id) => csvByte(cat, 6, id, 4);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordImgIdx = (cat, id) => csvByte(cat, 6, id, 5);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordSubect = (cat, id) => csvText(cat, 6, id, 6, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getKeywordDsc = (cat, id) => csvText(cat, 6, id, 6, 1);

// d/DI_07 goals (NEW) — getGoalTitle @0x6a5a0 / getGoalDsc @0x6a58c col2.
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getGoalTitle = (cat, id) => csvText(cat, 7, id, 2, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getGoalDsc = (cat, id) => csvText(cat, 7, id, 2, 1);

// d/DI_08 room titles — getRoomTitle @0x6a578 col2, indexed by MINI-MAP idx
// (0..44), NOT the map-file number (Map_drawMapTitle @0x74b34).
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getRoomTitle = (cat, id) => csvText(cat, 8, id, 2, 0);

/* [P3-C31] ItemData_getRoomTitle @0x6a578 over the SIGNED `_iMiniMapIdx`, the
 *  reader every native title consumer uses (Map_drawMapTitle @0x74b64,
 *  MiniMap_drawMinimap @0x869cc, RestartMenu_drawReadData @0x8e798):
 *  CSV_getText(8, row, 2, 0), whose CSV_getOffset @0x6a484 maps every row <= 0
 *  to offset 0 (`subs r6,r1,#0` / `movle r4,#0` @0x6a490), so the SCR[5] = 255
 *  sentinel (-1) reads row 0's name. Takes the d/DI catalogs (loadRoP3Catalogs)
 *  like every other ItemData getter; rows past 44 throw (getRoomTitle). */
/**
 * @param {any} cat
 * @param {any} miniMapIdx
 * @returns {any}
 */
export function getRoP3RoomTitleNative(cat, miniMapIdx) {
  return getRoomTitle(cat, Number.isInteger(miniMapIdx) && miniMapIdx > 0 ? miniMapIdx : 0);
}

// d/DI_09 missions (NEW) — getMissionTitle @0x6a564 / getMissionDsc @0x6a550.
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getMissionTitle = (cat, id) => csvText(cat, 9, id, 2, 0);
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getMissionDsc = (cat, id) => csvText(cat, 9, id, 2, 1);

// d/DI_10 timeline (NEW) — getTimeLineDsc @0x6a53c col2; rows addressed BY
// VALUE from the 132-byte bank, no native bound (the port bounds at load).
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export const getTimeLineDsc = (cat, id) => csvText(cat, 10, id, 2, 0);

/* ----------------------------- served content ----------------------------- */

/** Validate + index the staged `content.json` (RoP2 shape + the three new
 *  banks; room titles re-keyed to the mini-map index space). Reuses
 *  loadRoP2Content verbatim for the shared 8 groups' validation/indexing. */
/**
 * @param {any} contentJson
 * @returns {any}
 */
export function loadRoP3Content(contentJson) {
  if (!contentJson || !Array.isArray(contentJson.goals) || !Array.isArray(contentJson.missions)
    || !Array.isArray(contentJson.timeline)) {
    throw new Error('rop3 content: unexpected content.json (goals/missions/timeline)');
  }
  const base = indexCatalogContent(contentJson, 'rop3 content');
  const goals = asArray(contentJson.goals);
  const missions = asArray(contentJson.missions);
  const timeline = asArray(contentJson.timeline);
  const need = [[goals, 93], [missions, 20], [timeline, 118], [base.roomTitles, 45]];
  for (const [rows, expected] of need) {
    if (rows.length !== expected) {
      throw new Error(`rop3 content: bank has ${rows.length} rows, expected ${expected}`);
    }
  }
    /**
   * @param {any} rows
   * @returns {any}
   */
  const byId = (rows) => new Map(rows.map((/** @type {any} */ r) => [r.id, r]));
  return {
    ...base,
    goals,
    missions,
    timeline,
    goalById: byId(goals),
    missionById: byId(missions),
    timelineById: byId(timeline),
    roomTitleByMiniMapIdx: byId(base.roomTitles), // mini-map space 0..44
  };
}

/**
 * @param {any} content
 * @param {any} id
 * @returns {any}
 */
export function getRoP3Goal(content, id) {
  return content?.goalById?.get(id) ?? null;
}
/**
 * @param {any} content
 * @param {any} id
 * @returns {any}
 */
export function getRoP3Mission(content, id) {
  return content?.missionById?.get(id) ?? null;
}
/**
 * @param {any} content
 * @param {any} id
 * @returns {any}
 */
export function getRoP3TimelineDsc(content, id) {
  return content?.timelineById?.get(id)?.dsc ?? null;
}
/** d/DI_08 lookup by _iMiniMapIdx (NOT curMapNum). Content-shaped (loadRoP3Content); on the d/DI catalogs object it always returns null — the host uses getRoP3RoomTitleNative. */
/**
 * @param {any} content
 * @param {any} miniMapIdx
 * @returns {any}
 */
export function getRoP3RoomTitleByMiniMapIdx(content, miniMapIdx) {
  return content?.roomTitleByMiniMapIdx?.get(miniMapIdx)?.name ?? null;
}

/* --------------------- mini-map floor partition (errata §11) -------------- */

/* `_iFloorMapCnt @0xa8228 = {5,8,14,22,31,34,42}` — the cumulative last room
 *  index per floor 0..6 (floor 7 is everything above 42). Partitions rooms
 *  0..44 into 6+3+6+8+9+3+8+2 = 45, exactly the `d/DI_08` row count. */
export const ROP3_FLOOR_MAP_CNT = Object.freeze([5, 8, 14, 22, 31, 34, 42]);

/* MiniMap_getCurFloor @0x865a8: smallest k in 0..6 with tbl[k] >= idx, else 7. */
/**
 * @param {any} idx
 * @returns {any}
 */
export function miniMapFloor(idx) {
  for (let k = 0; k < ROP3_FLOOR_MAP_CNT.length; k += 1) {
    if (ROP3_FLOOR_MAP_CNT[k] >= idx) return k;
  }
  return 7;
}

/* MiniMap_getCurMapMot @0x86534: the "you are here" SPRITE ACTION within the
 *  floor's s/SPR_MAP_%02d — idx for floor 0, `idx - tbl[floor-1] - 1` for
 *  floors 1..6, `min(idx - 43, 1)` for floor 7. */
/**
 * @param {any} floor
 * @param {any} idx
 * @returns {any}
 */
export function miniMapMot(floor, idx) {
  if (floor === 0) return idx;
  if (floor === 7) return Math.min(idx - 43, 1);
  return idx - ROP3_FLOOR_MAP_CNT[floor - 1] - 1;
}

/* Convenience pair used by the MiniMap leaf open path (MiniMap_OnMsgOpen
 *  @0x86ea0/@0x86ec0 stores both before MiniMap_loadRes picks the record). */
/**
 * @param {any} idx
 * @returns {any}
 */
export function miniMapFloorMot(idx) {
  const floor = miniMapFloor(idx);
  return { floor, mot: miniMapMot(floor, idx) };
}

/* Text_getText bank map @0x8f49c call sites (bank 0xB still UNRESOLVED).
 *  Banks 6/8/10 come from NetMenu_init @0x82574 (`mov r0,#8/#0xa/#6` +
 *  record pointers @0xa0810=t/T_NET, @0xa0298=t/T_CASH, @0xa02e0=t/T_SKL);
 *  NetMenu_freeRes @0x82434 unloads 8+10 (T_SKL stays: shared shell bank).
 *  Bank 9 re-confirmed via SurveyQ_loadRes (mov r0,#9 @0x80988). */
export const ROP3_TEXT_BANKS = Object.freeze({
  0: 't/T_SYS', 1: 't/T_GM', 2: 't/T_HELP_Android', 3: 't/T_GAME', 4: 't/T_MINI',
  5: 't/T_MAINM', 6: 't/T_SKL', 7: 't/T_S', 8: 't/T_NET', 9: 't/T_SURVEY', 10: 't/T_CASH',
});
// Bank proofs: 6 = "t/T_SKL" (NetMenu_init Text_loadText(6) name @0xa02e0;
// MainMenu_loadRes loads the same record); 10 = "t/T_CASH" (NetMenu_init
// Text_loadText(0xa) name @0xa0298, same as CashMain_loadRes); 8 = "t/T_NET"
// (NetMenu_init Text_loadText(8) name @0xa0810; the PB-N1 first draft read
// it as T_CASH, corrected to T_NET by the PB-N1 bank-8 fix; t/T_NET is not
// staged yet and has no PB-N1 consumer).
export const ROP3_ENDING_SECTION_LABEL = Object.freeze({ bank: 5, firstId: 0x14 }); // 20+section
export const ROP3_TIMELINE_LOCKED_LABEL = Object.freeze({ bank: 3, id: 0 });

/* ---------------------------- bit-pack accessors --------------------------- */

/* 1-bit LSB-first (GameData_getBitSwitch/setBitSwitch @0x4c674/0x4c6a4):
 *  byte = id>>3, bit = id&7; val===1 sets, anything else clears. */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
export function bits1Get(bank, id) {
  return ((bank[id >> 3] ?? 0) >>> (id & 7)) & 1;
}
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function bits1Set(bank, id, value) {
  const index = id >> 3;
  while (bank.length <= index) bank.push(0);
  const mask = 1 << (id & 7);
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : (bank[index] & ~mask) & 0xff;
}

/* 2-bit MSB-FIRST (GameData_getSwitch/setSwitch @0x4c5e8/0x4c620):
 *  byte = id>>2, shift = (3-(id&3))*2 — identical order to RoP2's
 *  bits2Get/bits2Set (state2.js, @0x3fec0 form) — values 0..3. */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
export function bits2Get(bank, id) {
  const byte = bank[id >> 2] ?? 0;
  return (byte >>> (6 - 2 * (id & 3))) & 3;
}
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function bits2Set(bank, id, value) {
  const index = id >> 2;
  const shift = 6 - 2 * (id & 3);
  while (bank.length <= index) bank.push(0);
  bank[index] = (bank[index] & ~(3 << shift)) | ((value & 3) << shift);
  bank[index] &= 0xff;
}

/* ops 99/100 (keyword set, @0x44f98/0x45118): write only when the CURRENT
 *  2-bit state is <= 1 and differs from the operand. Returns whether it wrote. */
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function acquireKeywordSwitch(bank, id, value) {
  const cur = bits2Get(bank, id);
  if (cur > 1 || cur === value) return false;
  bits2Set(bank, id, value);
  return true;
}

/* ops 102/103 (@0x45010): guard `getSwitchProfile(pid) > 1` bails, else the
 *  value is the constant 2 (mov r1,#2). op102's acquisition popup belongs to
 *  the VM/event layer, not this bank rule. */
/**
 * @param {any} bank
 * @param {any} id
 * @returns {any}
 */
export function acquireProfileSwitch(bank, id) {
  if (bits2Get(bank, id) > 1) return false;
  bits2Set(bank, id, 2);
  return true;
}

/* --------------------------- new banks + cascade --------------------------- */

export const ROP3_END_CAPACITY = 30; // setSwitchEndOn guard id<=0x1D
export const ROP3_MISSION_CAPACITY = 20; // setMissionSwitch guard id<=0x13
export const ROP3_MISSION_ALL_AWARD_ID = 19; // auto meta-award, never engine-set
export const ROP3_TIMELINE_COLS = 4; // chars [0,2,4,9] (_iTimeCharData @0xa8084)
export const ROP3_TIMELINE_SLOTS = 33; // setSelMenu(0x21,1,0x21) @0x54e54
export const ROP3_TIMELINE_BANK_BYTES = ROP3_TIMELINE_COLS * ROP3_TIMELINE_SLOTS; // 132
export const ROP3_TIMELINE_TAB_CHARS = Object.freeze([0, 2, 4, 9]);
/* charId -> tab LUT @0x9FEC4 (getShowCharArrayIdx @0x4c740; charId>9 -> -1). */
export const ROP3_TIMELINE_CHAR_TO_TAB = Object.freeze([0, -1, 1, -1, 2, -1, -1, -1, -1, 3]);

/**
 * @param {any} tab
 * @returns {any}
 */
export function timelineTabToChar(tab) {
  return tab >= 0 && tab < ROP3_TIMELINE_COLS ? ROP3_TIMELINE_TAB_CHARS[tab] : -1;
}
/**
 * @param {any} charId
 * @returns {any}
 */
export function timelineCharToTab(charId) {
  return Number.isInteger(charId) && charId >= 0 && charId < ROP3_TIMELINE_CHAR_TO_TAB.length
    ? ROP3_TIMELINE_CHAR_TO_TAB[charId] : -1;
}

/* New-game content-bank defaults, initDGameData @0x4d87c / initKGameData
 *  @0x4d5dc: timeline 132x0xFF, tabs all locked, goalIdx **-1** (`mvn r7,#0`
 *  @0x4d8bc → `strb r7,[ip]` @0x4d984 — errata §7 corrects "inits to 0"),
 *  miniMapIdx 0, hero 0, clearCnt 0, mission/end banks zeroed. */
/**
 * @returns {any}
 */
export function createRoP3ContentState() {
  return {
    clearCnt: 0, // kg_h +0x00
    endSwitchBytes: new Array(4).fill(0), // _switchEnd 4B, 1-bit (kg_h +0x0E)
    missionSwitchBytes: new Array(3).fill(0), // _switchMission 3B, 1-bit (kg_h +0x12)
    missionToasts: { data: new Array(20).fill(0xFF), push: 0, pop: 0, pending: 0 }, // @0xb7890
    goalIdx: -1, // _iGoalIdx @0xbf29d, dg_u +0x20 — -1 at new game (NOT 0)
    miniMapIdx: 0, // _iMiniMapIdx @0xbe365, dg_u +0x19 — the room-title space
    heroChar: 0,
    timelineBank: new Array(132).fill(0xFF), // _iTimeLData @0xbccc8, dg_u +0x3C3
    timelineSwitchBytes: new Array(4).fill(0), // _switchTimeLineChar @0xb3324, dg_u +0x447
    timelineCursorCol: 0, // _iTimeCharCurIdx @0xbcbe0, dg_u +0x1E
    timelineCursorSlot: 0, // _iTimeTimeCurIdx @0xbcbe1, dg_u +0x1F
  };
}

/**
 * @param {any} state
 * @param {any} id
 * @returns {any}
 */
export function getEndSwitch(state, id) {
  return bits1Get(state.endSwitchBytes, id);
}
/**
 * @param {any} state
 * @param {any} id
 * @returns {any}
 */
export function getMissionSwitch(state, id) {
  return bits1Get(state.missionSwitchBytes, id);
}
/* GameData_getOpenMissionCnt @0x4d000 (counts bits over ids 0..19) and
 *  GameData_getOpenEndCnt @0x4ce50 (bits 0..29). */
/**
 * @param {any} state
 * @returns {any}
 */
export function getOpenMissionCnt(state) {
  let n = 0;
  for (let id = 0; id < ROP3_MISSION_CAPACITY; id += 1) n += bits1Get(state.missionSwitchBytes, id);
  return n;
}
/**
 * @param {any} state
 * @returns {any}
 */
export function getOpenEndCnt(state) {
  let n = 0;
  for (let id = 0; id < ROP3_END_CAPACITY; id += 1) n += bits1Get(state.endSwitchBytes, id);
  return n;
}

/* MissionData push/pop FIFO @0x34338/0x34394: 20-ring, pop drains to -1,
 *  stamps 0xFF, resets indices when they meet. */
/**
 * @param {any} state
 * @returns {any}
 */
export function isMissionToastPending(state) {
  return state.missionToasts.pending > 0;
}
/**
 * @param {any} state
 * @returns {any}
 */
export function popMissionToast(state) {
  const q = state.missionToasts;
  if (q.pending <= 0) return -1;
  const id = q.data[q.pop];
  q.data[q.pop] = 0xFF;
  q.pop = (q.pop + 1) % 20;
  q.pending -= 1;
  if (q.push === q.pop) {
    q.push = 0;
    q.pop = 0;
  }
  return id;
}
/**
 * @param {any} state
 * @param {any} id
 * @returns {any}
 */
function pushMissionToast(state, id) {
  const q = state.missionToasts;
  if (q.pending >= 20) return;
  q.data[q.push] = id;
  q.push = (q.push + 1) % 20;
  q.pending += 1;
}

/* GameData_setMissionSwitch @0x4eda4 — idempotent award, toast push, and the
 *  0..18 all-set rescan that auto-awards id 19. Guard id<=0x13 MIRRORS the
 *  native silent return (op101 may pass a bad script id). Returns
 *  {applied, awarded} so the VM can log/report without re-deriving. */
/**
 * @param {any} state
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
export function setMissionSwitch(state, id, value) {
  if (!Number.isInteger(id) || id < 0 || id > ROP3_MISSION_CAPACITY - 1) {
    return { applied: false, awarded: 0 }; // native `cmp r0,#0x13 / bgt return`
  }
  if (value === 1) {
    if (getMissionSwitch(state, id)) return { applied: false, awarded: 0 }; // idempotent
    pushMissionToast(state, id);
    bits1Set(state.missionSwitchBytes, id, 1);
    let all = true;
    for (let i = 0; i <= 18; i += 1) all = all && !!getMissionSwitch(state, i);
    if (all && id !== ROP3_MISSION_CAPACITY - 1 && !getMissionSwitch(state, ROP3_MISSION_CAPACITY - 1)) {
      pushMissionToast(state, ROP3_MISSION_CAPACITY - 1);
      bits1Set(state.missionSwitchBytes, ROP3_MISSION_CAPACITY - 1, 1);
      return { applied: true, awarded: ROP3_MISSION_CAPACITY - 1 };
    }
    return { applied: true, awarded: 0 };
  }
  bits1Set(state.missionSwitchBytes, id, value); // clear path (no toast)
  return { applied: true, awarded: 0 };
}

/* GameData_setSwitchEndOn @0x4f458 — THE cascade the ending screens and
 *  op95 drive: end bit, then section 0 -> m4 | 1 -> m5 | 2 -> m14 +
 *  clearCnt=1 | 3/4 -> nothing. `cat` may be the raw catalogs handle or the
 *  indexed content handle (sections read from d/DI_05 col2 / endings[].section).
 *  Guard id<=0x1D mirrors the native silent reject. */
/**
 * @param {any} state
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export function setSwitchEndOn(state, cat, id) {
  if (!Number.isInteger(id) || id < 0 || id > ROP3_END_CAPACITY - 1) {
    return { applied: false, section: null, missions: [], clearArmed: false };
  }
  const section = endSectionOf(cat, id);
  bits1Set(state.endSwitchBytes, id, 1);
  const missions = [];
  let clearArmed = false;
  if (section === 0) missions.push(4);
  else if (section === 1) missions.push(5);
  else if (section === 2) {
    missions.push(14);
    state.clearCnt = 1; // GameData_setClearCnt @0x4d4a4
    clearArmed = true;
  }
  const awarded = missions.map((mid) => ({ mission: mid, ...setMissionSwitch(state, mid, 1) }));
  return { applied: true, section, missions: awarded };
}

/** d/DI_05 col2 via the raw handle, or endings[].section via content.json. */
/**
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export function endSectionOf(cat, id) {
  if (cat && Array.isArray(cat.groups)) return getEndSection(cat, id);
  const row = cat?.endings?.find?.((/** @type {any} */ e) => e.id === id) ?? cat?.endById?.get?.(id);
  if (!row || !Number.isInteger(row.section)) {
    throw new RangeError(`rop3 content: ending ${String(id)} has no section`);
  }
  return row.section;
}

/* op97 -> MiniMap_setGoalIdx @0x86514: one unvalidated signed byte store
 *  (`strb r0,[r2]` @0x86524). -1 does NOT hide the panel (errata §7): the
 *  goal chrome draws unconditionally and -1 only swaps the title/desc for
 *  two 8x2 dashes. Native stores garbage; the port validates (-1 or a real
 *  d/DI_07 row) and throws otherwise — fail closed, never clamp silently. */
/**
 * @param {any} state
 * @param {any} cat
 * @param {any} id
 * @returns {any}
 */
export function setGoalIdx(state, cat, id) {
  const rows = cat && Array.isArray(cat.groups)
    ? roP3RowCount(cat, 7)
    : asArray(cat?.goals).length || 93;
  if (id !== -1 && (!Number.isInteger(id) || id < 0 || id >= rows)) {
    throw new RangeError(`rop3 goal: id ${String(id)} outside -1..${rows - 1}`);
  }
  state.goalIdx = id;
  return id;
}
/* MiniMap_drawMinimap @0x86964 goal panel model (errata §7): the 215x39
 *  blend background (0x86a3c) and the 2px divider (0x86a70) draw BEFORE the
 *  `cmn r0,#1` test at 0x86ac4 — the panel is chrome-always, text-conditional.
 *  goalIdx === -1 is NOT a hidden panel: it is the same chrome with the
 *  title/description swapped for two 8x2 `0x404040` dashes at (116,301) and
 *  (116,321) (the 0x86b4c branch). Returning `null` for -1 was the wrong
 *  render model this replaces. */
export const ROP3_GOAL_PLACEHOLDER_DASHES = Object.freeze([
  Object.freeze({ x: 116, y: 301, w: 8, h: 2, rgb: '#404040' }),
  Object.freeze({ x: 116, y: 321, w: 8, h: 2, rgb: '#404040' }),
]);
/**
 * @param {any} cat
 * @param {any} goalIdx
 * @returns {any}
 */
export function getGoalPanel(cat, goalIdx) {
  if (goalIdx === -1) {
    return { goalIdx, chrome: true, placeholder: true, title: null, dsc: null, dashes: ROP3_GOAL_PLACEHOLDER_DASHES };
  }
  return {
    goalIdx, chrome: true, placeholder: false,
    title: getGoalTitle(cat, goalIdx), dsc: getGoalDsc(cat, goalIdx), dashes: null,
  };
}

/* op106 -> TimeLine_setTimeLineData @0x522d8 (+ cursor latch @0x522a8).
 *  Stream [col s8][slot s8][dscId u8]; PORT POLICY (spec step 6): reject the
 *  native's unchecked store — col outside 0..3, slot outside 0..32 or a dscId
 *  that names no g10 row throws. dscId 0xFF clears the slot to empty. */
/**
 * @param {any} state
 * @param {any} cat
 * @param {any} col
 * @param {any} slot
 * @param {any} dscId
 * @returns {any}
 */
export function setTimelineEntry(state, cat, col, slot, dscId) {
  if (!Number.isInteger(col) || col < 0 || col >= ROP3_TIMELINE_COLS) {
    throw new RangeError(`rop3 timeline: col ${String(col)} outside 0..${ROP3_TIMELINE_COLS - 1}`);
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP3_TIMELINE_SLOTS) {
    throw new RangeError(`rop3 timeline: slot ${String(slot)} outside 0..${ROP3_TIMELINE_SLOTS - 1}`);
  }
  if (!Number.isInteger(dscId) || dscId < 0 || dscId > 255) {
    throw new RangeError(`rop3 timeline: dscId ${String(dscId)} not a u8`);
  }
  const rows = cat && Array.isArray(cat.groups) ? roP3RowCount(cat, 10) : asArray(cat?.timeline).length || 118;
  if (dscId !== 0xFF && dscId >= rows) {
    throw new RangeError(`rop3 timeline: dscId ${dscId} has no d/DI_10 row (0..${rows - 1})`);
  }
  state.timelineBank[col * ROP3_TIMELINE_SLOTS + slot] = dscId;
  state.timelineCursorCol = col; // TimeLine_setTimeLine latch
  state.timelineCursorSlot = slot;
  return col * ROP3_TIMELINE_SLOTS + slot;
}
/* TimeLine_drawTimeLine @0x54cbc: 0xFF renders nothing, else the byte is the
 *  g10 row id read BY VALUE. */
/**
 * @param {any} state
 * @param {any} cat
 * @param {any} col
 * @returns {any}
 */
export function timelineColumnEntries(state, cat, col) {
  if (!Number.isInteger(col) || col < 0 || col >= ROP3_TIMELINE_COLS) {
    throw new RangeError(`rop3 timeline: col ${String(col)}`);
  }
  const out = [];
  for (let slot = 0; slot < ROP3_TIMELINE_SLOTS; slot += 1) {
    const v = state.timelineBank[col * ROP3_TIMELINE_SLOTS + slot];
    out.push(v === 0xFF ? null : { rowId: v, dsc: getTimeLineDsc(cat, v) });
  }
  return out;
}
/* GameData_setSwitchTimeCharOn @0x4c870 (called from setHeroChar @0x4c8bc):
 *  a tab unlocks iff its char has been the hero. Returns the unlocked tab or -1. */
/**
 * @param {any} state
 * @param {any} charId
 * @returns {any}
 */
export function setHeroCharOnTimeline(state, charId) {
  state.heroChar = charId;
  const tab = timelineCharToTab(charId);
  if (tab >= 0) state.timelineSwitchBytes[tab] = 1;
  return tab;
}
/**
 * @param {any} state
 * @param {any} tab
 * @returns {any}
 */
export function isTimelineTabUnlocked(state, tab) {
  return (state.timelineSwitchBytes[tab] ?? 0) !== 0;
}

/* ------------------------- keyword enumeration order ------------------------ */

/* _enAbledKeywordIdx build order @0x4f634: within a category tab the rows
 *  are three accumulating id-ordered passes over switch states 1, 2, 3
 *  (state 0 = unknown, never listed). getSwitch is a (id)=>0..3 function. */
/**
 * @param {any} content
 * @param {any} category
 * @param {any} getSwitch
 * @returns {any}
 */
export function keywordIdsByStateTier(content, category, getSwitch) {
  const ids = asArray(content?.keywords).filter((/** @type {any} */ k) => k.category === category).map((/** @type {any} */ k) => k.id);
  const passes = [1, 2, 3];
  return passes.flatMap((state) => ids.filter((/** @type {any} */ id) => getSwitch(id) === state));
}
