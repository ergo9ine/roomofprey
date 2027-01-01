/** Browser-native static game catalogs (i/RDI0..6 + t/RTGM).
 *
 * Native framing (ARM, this APK):
 * - Each i/RDI* record is [u16LE rowSize][rowSize bytes] repeated to exact
 *   EOF. CSV_getOffset(group,row) = sum_{k<row} (rowSize[k] + 2); row 0 = 0.
 * - CSV_getText(group,row,byteOffset,stringIndex) addresses the length byte
 *   of the selected length-prefixed CP949 string: base + rowStart +
 *   byteOffset, then skip stringIndex strings (each +u8 length + 1).
 * - CSV_getByte(group,row,byteOffset) is the signed byte (ldrsb) at
 *   base + rowStart + byteOffset.
 * - Group 6 served natively is i/RDI6_touch (ItemData_loadItemData 0x4aa40
 *   formats "i/RDI%d" for 0..5 then loads "i/RDI6_touch"); i/RDI6 is kept
 *   only as provenance (sources.6.alternate), never served as group 6.
 * - t/RTGM is a separate generic table: [u16 size][u16 count]
 *   [u16 offsets[count]][NUL-terminated CP949 strings].
 *
 * Proven byte offsets (base includes the 2-byte row length prefix):
 * - 0 items: mixIdx base+2 (i8), disAsmIdx base+3 (i8), strings base+4
 *   [name idx0, dsc idx1].
 * - 1 endings: strings base+2 [title idx0, outline idx1, dsc idx2].
 * - 2 combinations: in(slot) base+2+slot (i8), result base+4 (i8),
 *   extra raw base+5 (i8, preserved; native processItemMerge 0x4b4b0 does
 *   not read it, so no prerequisite semantics are invented).
 * - 3 disassembly: three result slots base+2+slot (i8) for slot 0|1|2;
 *   -1 means absent (ItemData_getItemIdxDisAsm 0x4a9d8 reads offset 2+slot,
 *   ItemData_getCountDisAsm 0x4a9e8 counts present slots). All current rows
 *   hold -1 in slot 2. The stored field is `raw2` (alias `slot2` accepted).
 * - 4 profiles: sex base+2 (i8), height base+3 (u8), weight base+4 (u8),
 *   strings base+5 [name idx0, job idx1, skill idx2].
 * - 5 character notes: profile base+2 (i8) directly indexes RDI4 (it is not
 *   a rowId and must not be decremented for profile text; only
 *   CharInfo_getImgIdx 0x4a5c4 uses s8(profileId - 1), for the portrait
 *   image index), strings base+3 [dsc idx0].
 * - 6 keywords: category base+2 (i8), strings base+3
 *   [subject idx0, dsc idx1]. Category labels are RTGM 31..33
 *   (31 + selectedCategory).
 * - Mix codes (documented contract, no new UI): ItemData_getCountMixedNote
 *   0x4a550 maps negative => 0 recipes, 0..99 => 1, >99 => 2;
 *   ItemData_getMixedNoteIdx 0x4a56c maps code <=99 to itself, larger codes
 *   to floor(code/10) and code%10 (item 40 code 115 => recipes 11 and 5).
 *
 * This module is browser-safe: Uint8Array/TextDecoder only, never Buffer,
 * process, or fs. All catalog inputs are frozen on load; lookups never
 * fabricate content and throw RangeError/TypeError on missing rows/fields.
 */

import { lookupCatalogOverlay } from '../platform/contracts/patch-overlays.js';

export const CATALOG_FORMAT = 'roomofprey-catalogs-v1';
export const GROUP_IDS = [0, 1, 2, 3, 4, 5, 6];

function assertGroupId(groupId) {
  if (!Number.isInteger(groupId) || !GROUP_IDS.includes(groupId)) {
    throw new RangeError(`catalogs: unknown group ${String(groupId)}`);
  }
}

function groupOf(catalogs, groupId) {
  assertGroupId(groupId);
  const group = catalogs.groups[String(groupId)];
  if (!group) throw new RangeError(`catalogs: missing group ${groupId}`);
  return group;
}

function rowOf(catalogs, groupId, rowId) {
  const group = groupOf(catalogs, groupId);
  if (!Number.isInteger(rowId) || rowId < 0 || rowId >= group.rows.length) {
    throw new RangeError(`catalogs: group ${groupId} has no row ${String(rowId)}`);
  }
  const row = group.rows[rowId];
  if (!row || row.id !== rowId) throw new RangeError(`catalogs: group ${groupId} row ${rowId} mismatch`);
  return row;
}

function isCatalogJson(json) {
  return Boolean(json)
    && json.format === CATALOG_FORMAT
    && json.schemaVersion === 1
    && json.groups && typeof json.groups === 'object'
    && json.rtgm && typeof json.rtgm === 'object';
}

function assertText(value, what) {
  if (typeof value !== 'string') throw new Error(`catalogs: ${what} must be a string`);
  return value;
}

function assertI8(value, what) {
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new Error(`catalogs: ${what} must be a signed i8`);
  }
  return value;
}

function assertU8(value, what) {
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new Error(`catalogs: ${what} must be an unsigned u8`);
  }
  return value;
}

function assertRowOffset(row, what) {
  if (!row || !Number.isInteger(row.byteOffset) || row.byteOffset < 0
    || !Number.isInteger(row.size) || row.size <= 0) {
    throw new Error(`catalogs: ${what} offset mismatch`);
  }
}

/** Third disassembly slot: stored as `raw2`, forward alias `slot2` accepted. */
function thirdDisasmSlot(row, what) {
  const hasRaw = Object.hasOwn(row, 'raw2');
  const hasSlot = Object.hasOwn(row, 'slot2');
  if (!hasRaw && !hasSlot) throw new Error(`catalogs: ${what} missing third disassembly slot`);
  const value = hasSlot ? row.slot2 : row.raw2;
  assertI8(value, `${what} third disassembly slot`);
  if (hasRaw && hasSlot && row.raw2 !== row.slot2) {
    throw new Error(`catalogs: ${what} raw2/slot2 mismatch`);
  }
  return value;
}

/** Per-group required decoded text/numeric fields with native widths. */
function validateRowFields(groupId, row, index) {
  const what = `group ${groupId} row ${index}`;
  switch (groupId) {
    case 0:
      assertI8(row.mixIdx, `${what} mixIdx`);
      assertI8(row.disAsmIdx, `${what} disAsmIdx`);
      assertText(row.name, `${what} name`);
      assertText(row.dsc, `${what} dsc`);
      break;
    case 1:
      assertText(row.title, `${what} title`);
      assertText(row.outline, `${what} outline`);
      assertText(row.dsc, `${what} dsc`);
      break;
    case 2:
      assertI8(row.in0, `${what} in0`);
      assertI8(row.in1, `${what} in1`);
      assertI8(row.result, `${what} result`);
      assertI8(row.raw3, `${what} raw3`);
      break;
    case 3:
      assertI8(row.slot0, `${what} slot0`);
      assertI8(row.slot1, `${what} slot1`);
      thirdDisasmSlot(row, what);
      break;
    case 4:
      assertI8(row.sex, `${what} sex`);
      assertU8(row.height, `${what} height`);
      assertU8(row.weight, `${what} weight`);
      assertText(row.name, `${what} name`);
      assertText(row.job, `${what} job`);
      assertText(row.skill, `${what} skill`);
      break;
    case 5:
      assertI8(row.profile, `${what} profile`);
      assertText(row.dsc, `${what} dsc`);
      break;
    case 6:
      assertI8(row.category, `${what} category`);
      assertText(row.subject, `${what} subject`);
      assertText(row.dsc, `${what} dsc`);
      break;
    default:
      break;
  }
}

/** Validate and freeze a catalog JSON payload; returns an immutable handle. */
export function loadCatalogs(json) {
  if (!isCatalogJson(json)) throw new Error('catalogs: unexpected schema');
  for (const groupId of GROUP_IDS) {
    const group = json.groups[String(groupId)];
    if (!group || group.groupId !== groupId || !Array.isArray(group.rows)) {
      throw new Error(`catalogs: group ${groupId} malformed`);
    }
    if (group.rowCount !== group.rows.length) throw new Error(`catalogs: group ${groupId} count mismatch`);
    group.rows.forEach((row, index) => {
      if (!row || row.id !== index) throw new Error(`catalogs: group ${groupId} row ${index} id mismatch`);
      assertRowOffset(row, `group ${groupId} row ${index}`);
      validateRowFields(groupId, row, index);
    });
  }
  const rtgm = json.rtgm;
  if (!Number.isInteger(rtgm.count) || rtgm.count !== rtgm.entries.length) {
    throw new Error('catalogs: rtgm count mismatch');
  }
  if (!Array.isArray(rtgm.offsets) || rtgm.offsets.length !== rtgm.count) {
    throw new Error('catalogs: rtgm offsets mismatch');
  }
  rtgm.offsets.forEach((offset, index) => {
    if (!Number.isInteger(offset) || offset < 0) throw new Error(`catalogs: rtgm offset ${index} malformed`);
  });
  rtgm.entries.forEach((entry, index) => {
    if (!entry || entry.id !== index || typeof entry.text !== 'string') {
      throw new Error(`catalogs: rtgm entry ${index} malformed`);
    }
    if (!Number.isInteger(entry.byteOffset) || entry.byteOffset < 0
      || !Number.isInteger(entry.size) || entry.size <= 0) {
      throw new Error(`catalogs: rtgm entry ${index} offset mismatch`);
    }
  });
  // Deep-freeze rows/entries without mutating caller data shape beyond freezing.
  const frozen = {
    format: json.format,
    schemaVersion: json.schemaVersion,
    sources: Object.freeze({ ...json.sources }),
    groups: Object.freeze(Object.fromEntries(
      Object.entries(json.groups).map(([key, group]) => [
        key,
        Object.freeze({ ...group, rows: Object.freeze(group.rows.map((row) => Object.freeze({ ...row }))) }),
      ]),
    )),
    rtgm: Object.freeze({
      ...rtgm,
      offsets: Object.freeze([...rtgm.offsets]),
      entries: Object.freeze(rtgm.entries.map((entry) => Object.freeze({ ...entry }))),
    }),
    diagnostics: Object.freeze({ ...(json.diagnostics || {}) }),
  };
  return Object.freeze(frozen);
}

/** Alias matching other resource loaders; identical strict validation. */
export function createCatalogs(json) {
  return loadCatalogs(json);
}

/** Generic row lookup by native group/row IDs. */
export function getRow(catalogs, groupId, rowId) {
  return rowOf(catalogs, groupId, rowId);
}

/** Row count for a native CSV group. */
export function getRowCount(catalogs, groupId) {
  return groupOf(catalogs, groupId).rows.length;
}

/**
 * Mirror of native CSV_getByte: signed byte column at a native byte offset
 * (offsets include the 2-byte row length prefix). Only offsets proven by a
 * native caller are accepted, and the stored field must hold an integer in
 * native width; missing/wrong-type/out-of-range fields throw RangeError.
 */
export function getByteField(catalogs, groupId, rowId, byteOffset) {
  const row = rowOf(catalogs, groupId, rowId);
  if (!Number.isInteger(byteOffset) || byteOffset < 2) {
    throw new RangeError(`catalogs: group ${groupId} row ${rowId} bad byte offset ${String(byteOffset)}`);
  }
  return getByteColumn(row, groupId, byteOffset);
}

function signedField(row, groupId, field) {
  const value = row[field];
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new RangeError(`catalogs: group ${groupId} row ${row.id} has no signed field ${field}`);
  }
  return value;
}

function unsignedField(row, groupId, field) {
  const value = row[field];
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`catalogs: group ${groupId} row ${row.id} has no unsigned field ${field}`);
  }
  return value;
}

function textColumn(row, groupId, field) {
  const value = row[field];
  if (typeof value !== 'string') {
    throw new RangeError(`catalogs: group ${groupId} row ${row.id} has no text field ${field}`);
  }
  return value;
}

function getByteColumn(row, groupId, byteOffset) {
  switch (groupId) {
    case 0:
      if (byteOffset === 2) return signedField(row, groupId, 'mixIdx');
      if (byteOffset === 3) return signedField(row, groupId, 'disAsmIdx');
      break;
    case 2:
      if (byteOffset === 2) return signedField(row, groupId, 'in0');
      if (byteOffset === 3) return signedField(row, groupId, 'in1');
      if (byteOffset === 4) return signedField(row, groupId, 'result');
      if (byteOffset === 5) return signedField(row, groupId, 'raw3');
      break;
    case 3:
      if (byteOffset === 2) return signedField(row, groupId, 'slot0');
      if (byteOffset === 3) return signedField(row, groupId, 'slot1');
      if (byteOffset === 4) {
        if (Object.hasOwn(row, 'slot2') && !Object.hasOwn(row, 'raw2')) {
          return signedField(row, groupId, 'slot2');
        }
        if (Object.hasOwn(row, 'raw2')) {
          const value = signedField(row, groupId, 'raw2');
          if (Object.hasOwn(row, 'slot2') && row.slot2 !== value) {
            throw new RangeError(`catalogs: group 3 row ${row.id} raw2/slot2 mismatch`);
          }
          return value;
        }
      }
      break;
    case 4:
      if (byteOffset === 2) return signedField(row, groupId, 'sex');
      if (byteOffset === 3) {
        // Native CSV_getByte returns signed i8; CharInfo_getHeight masks
        // with 255, so the signed getter converts while the stored helper
        // value stays unsigned. Validate the stored unsigned byte first.
        const stored = unsignedField(row, groupId, 'height');
        return stored > 127 ? stored - 256 : stored;
      }
      if (byteOffset === 4) {
        const stored = unsignedField(row, groupId, 'weight');
        return stored > 127 ? stored - 256 : stored;
      }
      break;
    case 5:
      if (byteOffset === 2) return signedField(row, groupId, 'profile');
      break;
    case 6:
      if (byteOffset === 2) return signedField(row, groupId, 'category');
      break;
    default:
      break;
  }
  throw new RangeError(`catalogs: group ${groupId} row ${row.id} has no byte column ${byteOffset}`);
}

/**
 * Mirror of native CSV_getText: length-prefixed string at a native byte
 * offset plus string index. Only (offset,index) pairs proven by native
 * callers are accepted; anything else throws instead of guessing.
 */
export function getTextField(catalogs, groupId, rowId, byteOffset, stringIndex) {
  const row = rowOf(catalogs, groupId, rowId);
  if (!Number.isInteger(byteOffset) || !Number.isInteger(stringIndex) || stringIndex < 0) {
    throw new RangeError('catalogs: bad text coordinates');
  }
  const key = `${byteOffset}:${stringIndex}`;
  switch (groupId) {
    case 0:
      if (key === '4:0') return textColumn(row, groupId, 'name');
      if (key === '4:1') return textColumn(row, groupId, 'dsc');
      break;
    case 1:
      if (key === '2:0') return textColumn(row, groupId, 'title');
      if (key === '2:1') return textColumn(row, groupId, 'outline');
      if (key === '2:2') return textColumn(row, groupId, 'dsc');
      break;
    case 4:
      if (key === '5:0') return textColumn(row, groupId, 'name');
      if (key === '5:1') return textColumn(row, groupId, 'job');
      if (key === '5:2') return textColumn(row, groupId, 'skill');
      break;
    case 5:
      if (key === '3:0') return textColumn(row, groupId, 'dsc');
      break;
    case 6:
      if (key === '3:0') return textColumn(row, groupId, 'subject');
      if (key === '3:1') return textColumn(row, groupId, 'dsc');
      break;
    default:
      break;
  }
  throw new RangeError(`catalogs: group ${groupId} row ${rowId} has no text column ${key}`);
}

// --- Role helpers below exist only where a native caller proves the column. ---

// Group 0 items (ItemData_*).
export function getItemName(catalogs, id, opts) {
  const name = getTextField(catalogs, 0, id, 4, 0);
  return lookupCatalogOverlay(name, { group: 0, field: 'name', id, policy: opts?.policy ?? null });
}
export function getItemDsc(catalogs, id, opts) {
  const dsc = getTextField(catalogs, 0, id, 4, 1);
  return lookupCatalogOverlay(dsc, { group: 0, field: 'dsc', id, policy: opts?.policy ?? null });
}
export function getItemMixIdx(catalogs, id) {
  return getByteField(catalogs, 0, id, 2);
}
export function getItemDisAsmIdx(catalogs, id) {
  return getByteField(catalogs, 0, id, 3);
}

// Group 1 endings (EndData_*).
export function getEndingTitle(catalogs, id) {
  return getTextField(catalogs, 1, id, 2, 0);
}
export function getEndingOutline(catalogs, id, opts) {
  const outline = getTextField(catalogs, 1, id, 2, 1);
  return lookupCatalogOverlay(outline, { group: 1, field: 'outline', id, policy: opts?.policy ?? null });
}
export function getEndingDsc(catalogs, id, opts) {
  const dsc = getTextField(catalogs, 1, id, 2, 2);
  return lookupCatalogOverlay(dsc, { group: 1, field: 'dsc', id, policy: opts?.policy ?? null });
}

// Group 2 combinations (ItemData_getMixedItemIdx/ResultIdx).
export function getCombinationInput(catalogs, mixId, slot) {
  if (slot !== 0 && slot !== 1) throw new RangeError(`catalogs: bad combination slot ${String(slot)}`);
  return getByteField(catalogs, 2, mixId, slot + 2);
}
export function getCombinationResult(catalogs, mixId) {
  return getByteField(catalogs, 2, mixId, 4);
}
export function getCombinationRaw(catalogs, mixId) {
  return getByteField(catalogs, 2, mixId, 5);
}

// Group 3 disassembly results (ItemData_getItemIdxDisAsm reads 2+slot;
// ItemData_getCountDisAsm counts present slots; -1 means absent).
export function getDisasmInput(catalogs, disId, slot) {
  if (slot !== 0 && slot !== 1 && slot !== 2) {
    throw new RangeError(`catalogs: bad disasm slot ${String(slot)}`);
  }
  return getByteField(catalogs, 3, disId, slot + 2);
}
/** Alias for the third disassembly result slot (base+4). */
export function getDisasmRaw(catalogs, disId) {
  return getByteField(catalogs, 3, disId, 4);
}

// Group 4 profiles (CharInfo_*).
export function getProfileName(catalogs, id) {
  return getTextField(catalogs, 4, id, 5, 0);
}
export function getProfileJob(catalogs, id) {
  return getTextField(catalogs, 4, id, 5, 1);
}
export function getProfileSkill(catalogs, id) {
  return getTextField(catalogs, 4, id, 5, 2);
}
export function getProfileSex(catalogs, id) {
  return getByteField(catalogs, 4, id, 2);
}
export function getProfileHeight(catalogs, id) {
  const row = rowOf(catalogs, 4, id);
  return unsignedField(row, 4, 'height');
}
export function getProfileWeight(catalogs, id) {
  const row = rowOf(catalogs, 4, id);
  return unsignedField(row, 4, 'weight');
}

// Group 5 character notes (CharListInfo_*; 25 rows, not truncated).
export function getCharacterDsc(catalogs, id, opts) {
  const dsc = getTextField(catalogs, 5, id, 3, 0);
  return lookupCatalogOverlay(dsc, { group: 5, field: 'dsc', id, policy: opts?.policy ?? null });
}
export function getCharacterProfile(catalogs, id) {
  return getByteField(catalogs, 5, id, 2);
}

// Group 6 keywords (KeywordData_*; touch variant selected natively).
export function getKeywordSubject(catalogs, id, opts) {
  const subject = getTextField(catalogs, 6, id, 3, 0);
  return lookupCatalogOverlay(subject, { group: 6, field: 'subject', id, policy: opts?.policy ?? null });
}
export function getKeywordDsc(catalogs, id, opts) {
  const dsc = getTextField(catalogs, 6, id, 3, 1);
  return lookupCatalogOverlay(dsc, { group: 6, field: 'dsc', id, policy: opts?.policy ?? null });
}
export function getKeywordCategory(catalogs, id) {
  return getByteField(catalogs, 6, id, 2);
}

// t/RTGM generic UI table.
export function getUiText(catalogs, id, opts) {
  if (!catalogs || !catalogs.rtgm) throw new TypeError('catalogs: missing rtgm table');
  if (!Number.isInteger(id) || id < 0 || id >= catalogs.rtgm.entries.length) {
    throw new RangeError(`catalogs: rtgm has no entry ${String(id)}`);
  }
  const text = catalogs.rtgm.entries[id].text;
  return lookupCatalogOverlay(text, { group: 'rtgm', field: 'text', id, policy: opts?.policy ?? null });
}

export function getUiEntry(catalogs, id) {
  if (!catalogs || !catalogs.rtgm) throw new TypeError('catalogs: missing rtgm table');
  const entry = catalogs.rtgm.entries[id];
  if (!entry || entry.id !== id) throw new RangeError(`catalogs: rtgm has no entry ${String(id)}`);
  return entry;
}
