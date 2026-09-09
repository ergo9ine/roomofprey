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
export function getItemName(catalogs, id) {
  const name = getTextField(catalogs, 0, id, 4, 0);
  // Approved ROP1-B318 (S20-04): the APK ItemData_getName 0x4a8cc serves the shipped i/RDI0 rows verbatim, so items 49, 50 read '리모콘'; the port serves '리모컨' for those rows only.
  // Approved ROP1-B335 (S11-R30-03): the APK ItemData_getName 0x4a8cc serves i/RDI0 rows 6, 7, 11, 16 '초바른 장갑', '이빠진 톱', '치약바른 칫솔', '빈상자' verbatim against the game's own '이 빠진' and '빈 상자' spacing; the port serves '초 바른 장갑', '이 빠진 톱', '치약 바른 칫솔', '빈 상자' for those rows only.
  switch (id) {
    case 6:
      return name.replaceAll('초바른 장갑', '초 바른 장갑');
    case 7:
      return name.replaceAll('이빠진 톱', '이 빠진 톱');
    case 11:
      return name.replaceAll('치약바른 칫솔', '치약 바른 칫솔');
    case 16:
      return name.replaceAll('빈상자', '빈 상자');
    case 49:
    case 50:
      return name.replaceAll('리모콘', '리모컨');
    // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (비닐뭉치->비닐 뭉치).
    case 47:
      return name === '비닐뭉치' ? '비닐 뭉치' : name;
    default:
      return name;
  }
}
export function getItemDsc(catalogs, id) {
  const dsc = getTextField(catalogs, 0, id, 4, 1);
  // Approved ROP1-B318 (S20-04): the APK ItemData_getDsc 0x4a8b8 serves the shipped i/RDI0 rows verbatim, so item 48 reads '리모콘'; the port serves '리모컨' for that row only.
  // Approved ROP1-B334 (S11-R30-02): the APK ItemData_getDsc 0x4a8b8 serves i/RDI0 row 16 '쇠막대를 분해하고 남은 상자' verbatim, saying the rod was disassembled while the rod is itself a recipe output; the port serves '쇠막대를 꺼내고 남은 상자' for that row only.
  // Approved ROP1-B335 (S11-R30-03): the APK ItemData_getDsc 0x4a8b8 serves i/RDI0 row 7 '오래되어 이빠진 톱' and rows 67, 68 '붉은빛깔이 돈다' / '푸른빛깔이 돈다' verbatim; the port serves '오래되어 이 빠진 톱', '붉은 빛깔이 돈다', '푸른 빛깔이 돈다' for those rows only.
  switch (id) {
    case 7:
      return dsc.replaceAll('이빠진', '이 빠진');
    case 16:
      return dsc.replaceAll('쇠막대를 분해하고 남은 상자', '쇠막대를 꺼내고 남은 상자');
    // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (비닐뭉치->비닐 뭉치).
    case 48:
      return dsc === '리모콘을 꺼내고 남은 비닐뭉치'
        ? '리모컨을 꺼내고 남은 비닐 뭉치'
        : dsc.replaceAll('리모콘', '리모컨');
    case 67:
      return dsc.replaceAll('붉은빛깔이', '붉은 빛깔이');
    case 68:
      return dsc.replaceAll('푸른빛깔이', '푸른 빛깔이');
    default:
      return dsc;
  }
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
export function getEndingOutline(catalogs, id) {
  const outline = getTextField(catalogs, 1, id, 2, 1);
  // Approved ROP1-B339 (S12-V01): the APK EndData_getOutline 0x4a818 serves endings 7, 11 '팀웍' verbatim (standard 팀워크); the port serves '팀워크' for those rows only.
  // Approved ROP1-B345 (S17-V02): the APK EndData_getOutline 0x4a818 serves ending 12 '헛된 시간낭비' verbatim (standard 시간 낭비); the port serves '헛된 시간 낭비' for that row only.
  switch (id) {
    case 12:
      return outline.replaceAll('시간낭비', '시간 낭비');
    case 7:
    case 11:
      return outline.replaceAll('팀웍', '팀워크');
    default:
      return outline;
  }
}
export function getEndingDsc(catalogs, id) {
  const dsc = getTextField(catalogs, 1, id, 2, 2);
  // Approved ROP1-B264 (S11-V02): the APK EndData_getDsc 0x4a804 serves the shipped i/RDI1 rows verbatim, so endings 14, 15 show two typos; the port serves the corrected wording for those rows only.
  // Approved ROP1-B319 (S20-05): the APK EndData_getDsc 0x4a804 serves ending 1 '두번째' verbatim; the port serves '두 번째' for that row only.
  // Approved ROP1-B337 (S12-01): the APK EndData_getDsc 0x4a804 serves ending 10 '격양될수록' / '격양된' verbatim (standard 격앙); the port serves '격앙될수록' / '격앙된' for that row only.
  // Approved ROP1-B338 (S12-02): the APK EndData_getDsc 0x4a804 serves ending 7 '안된다' verbatim (prohibitive 안 된다) and ending 10 '상처입히는' verbatim; the port serves '안 된다' and '상처 입히는' for those rows only.
  // Approved ROP1-B345 (S17-V02): the APK EndData_getDsc 0x4a804 serves ending 12 '시간낭비' verbatim (standard 시간 낭비); the port serves '시간 낭비' for that row only.
  switch (id) {
    case 1:
      return dsc.replaceAll('두번째', '두 번째');
    case 7:
      return dsc.replaceAll('안된다', '안 된다');
    case 10:
      return dsc.replaceAll('격양될수록', '격앙될수록').replaceAll('격양된', '격앙된').replaceAll('상처입히는', '상처 입히는');
    case 12:
      return dsc.replaceAll('시간낭비', '시간 낭비');
    case 14:
      return dsc.replaceAll('위기를 해쳐 나가는', '위기를 헤쳐 나가는');
    case 15:
      return dsc.replaceAll('당신의 눈에 보인 마지막으로 보인 사람은', '당신의 눈에 마지막으로 보인 사람은');
    default:
      return dsc;
  }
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
export function getCharacterDsc(catalogs, id) {
  const dsc = getTextField(catalogs, 5, id, 3, 0);
  // Approved ROP1-B318 (S20-04): the APK CharListInfo_getDsc 0x4a868 serves the shipped i/RDI5 rows verbatim, so rows 17, 18 read '알콜'; the port serves '알코올' for those rows only.
  // Approved ROP1-B336 (S11-V01): the APK CharListInfo_getDsc 0x4a868 serves i/RDI5 row 11 '둘째딸' and rows 12, 22 '천정' verbatim against the game's own '둘째 딸' (keyword 67) and standard '천장'; the port serves '둘째 딸' and '천장' for those rows only.
  switch (id) {
    case 11:
      return dsc.replaceAll('둘째딸', '둘째 딸');
    case 12:
    case 22:
      return dsc.replaceAll('천정', '천장');
    // Approved ROP1-B372 (S20-V05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (알코올냄새->알코올 냄새).
    case 17:
      return dsc === '알콜냄새 나는 방 안에서 목이 졸려 질식사.'
        ? '알코올 냄새 나는 방 안에서 목이 졸려 질식사.'
        : dsc.replaceAll('알콜', '알코올');
    case 18:
      return dsc.replaceAll('알콜', '알코올');
    default:
      return dsc;
  }
}
export function getCharacterProfile(catalogs, id) {
  return getByteField(catalogs, 5, id, 2);
}

// Group 6 keywords (KeywordData_*; touch variant selected natively).
export function getKeywordSubject(catalogs, id) {
  const subject = getTextField(catalogs, 6, id, 3, 0);
  // Approved ROP1-B319 (S20-05): the APK KeywordData_getSubject 0x4a854 serves keyword 42 '두사람' verbatim; the port serves '두 사람' (heading follows the corrected subject).
  // Approved ROP1-B336 (S11-V01): the APK KeywordData_getSubject 0x4a854 serves keywords 14, 69 '낙서뒤 단어', '벽의 긁힌자국' verbatim against the game's own '긁힌 자국' spacing; the port serves '낙서 뒤 단어', '벽의 긁힌 자국' for those rows only (heading follows the corrected subject).
  switch (id) {
    case 14:
      return subject.replaceAll('낙서뒤 단어', '낙서 뒤 단어');
    case 42:
      return subject.replaceAll('두사람', '두 사람');
    case 69:
      return subject.replaceAll('벽의 긁힌자국', '벽의 긁힌 자국');
    default:
      return subject;
  }
}
export function getKeywordDsc(catalogs, id) {
  const dsc = getTextField(catalogs, 6, id, 3, 1);
  // Approved ROP1-B263 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves the shipped i/RDI6_touch rows verbatim, so keywords 13, 27, 52, 65, 67, 73 show six misspellings; the port serves the corrected words for those rows only.
  // Approved ROP1-B265 (S11-V03): the APK draws keyword 38/54/79 page headings with a different spelling than the list/popup names; the port heads those pages with the list/popup name.
  switch (id) {
    // Approved ROP1-B294 (S19-04): the APK KeywordData_getDsc 0x4a840 serves keyword 47's i/RDI6_touch text verbatim, naming '[2회차 재시작]'; the port serves '[2회차 재도전]' like the drawn menu item.
    // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 47 '이 곳' verbatim; the port serves '이곳' for that row only.
    case 47:
      return dsc.replaceAll('[2회차 재시작]', '[2회차 재도전]').replaceAll('이 곳', '이곳');
    // Approved ROP1-B301 (S20-02): the APK KeywordData_getDsc 0x4a840 serves keyword 17/49 '여러가지' verbatim; the port serves '여러 가지' for those rows only.
    // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '듯 하다' verbatim; the port serves '듯하다' for that row only.
    // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '질나쁜' verbatim; the port serves '질 나쁜' for that row only.
    // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 17 '서류뭉치에' verbatim; the port serves '서류 뭉치에' for that row only.
    case 17:
      return dsc.replaceAll('여러가지', '여러 가지').replaceAll('듯 하다', '듯하다').replaceAll('질나쁜', '질 나쁜').replaceAll('서류뭉치에', '서류 뭉치에');
    case 49:
      return dsc.replaceAll('여러가지', '여러 가지');
    // Approved ROP1-B311 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 6 '전환할때는' verbatim; the port serves '전환할 때는' for that row only.
    case 6:
      return dsc.replaceAll('전환할때는', '전환할 때는');
    // Approved ROP1-B311 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 62 '해 줄것을' verbatim; the port serves '해 줄 것을' for that row only.
    case 62:
      return dsc.replaceAll('해 줄것을', '해 줄 것을');
    // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 45 '[2층 샤워장]' verbatim; the port serves '[2층 샤워실]' and '2층 샤워실을' for that row only.
    // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 45 '빠져 나갈' verbatim; the port serves '빠져나갈' for that row only.
    case 45:
      return dsc.replaceAll('[2층 샤워장]', '[2층 샤워실]').replaceAll('2층 샤워장을', '2층 샤워실을').replaceAll('빠져 나갈', '빠져나갈');
    // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 48 '[5층 시작의관]' verbatim; the port serves '[5층 시작의 관]' for that row only.
    // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keyword 48 '듯 하다' verbatim; the port serves '듯하다' for that row only.
    case 48:
      return dsc.replaceAll('[5층 시작의관]', '[5층 시작의 관]').replaceAll('듯 하다', '듯하다');
    // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 68 '[3층 작은방]' verbatim; the port serves '[3층 회전하는방]' for that row only.
    case 68:
      return dsc.replaceAll('[3층 작은방]', '[3층 회전하는방]');
    // Approved ROP1-B307 (S20-V03): the APK KeywordData_getDsc 0x4a840 serves keyword 69 '아랫쪽' verbatim; the port serves '아래쪽' for that row only.
    // Approved ROP1-B310 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 69 '[3층 작은방]' verbatim; the port serves '[3층 회전하는방]' for that row only.
    // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 69 heading '벽의 긁힌자국' and '천정' verbatim; the port serves '벽의 긁힌 자국' (heading follows the corrected subject) and '천장' for that row only.
    case 69:
      return dsc.replaceAll('아랫쪽', '아래쪽').replaceAll('[3층 작은방]', '[3층 회전하는방]').replaceAll('벽의 긁힌자국', '벽의 긁힌 자국').replaceAll('천정', '천장');
    case 13:
      return dsc.replaceAll('벗기가나', '벗기거나');
    // Approved ROP1-B319 (S20-05): the APK KeywordData_getDsc 0x4a840 serves keyword 8 '진행중인' verbatim; the port serves '진행 중인' for that row only.
    // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 8 '단 한번이라도' verbatim; the port serves '단 한 번이라도' for that row only.
    case 8:
      return dsc.replaceAll('진행중인', '진행 중인').replaceAll('단 한번이라도', '단 한 번이라도');
    // Approved ROP1-B319 (S20-05): the APK KeywordData_getDsc 0x4a840 serves keyword 42 '두사람' verbatim; the port serves '두 사람' (heading follows the corrected subject).
    // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 42 '천정' verbatim for the falling ceiling; the port serves '천장' for that row only.
    case 42:
      return dsc.replaceAll('두사람', '두 사람').replaceAll('천정', '천장');
    // Approved ROP1-B336 (S11-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 14 heading '낙서뒤 단어' verbatim; the port serves '낙서 뒤 단어' for that row only (heading follows the corrected subject).
    case 14:
      return dsc.replaceAll('낙서뒤 단어', '낙서 뒤 단어');
    // Approved ROP1-B337 (S12-01): the APK KeywordData_getDsc 0x4a840 serves keyword 9 '아래부분' verbatim (standard 아랫부분); the port serves '아랫부분' for that row only.
    case 9:
      return dsc.replaceAll('아래부분', '아랫부분');
    // Approved ROP1-B339 (S12-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 66 '브랜드샵' verbatim (standard 브랜드숍); the port serves '브랜드숍' for that row only.
    case 66:
      return dsc.replaceAll('브랜드샵', '브랜드숍');
    // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 1 '알고있다는' verbatim (보조용언 -고 있다 is always spaced); the port serves '알고 있다는' for that row only.
    case 1:
      return dsc.replaceAll('알고있다는', '알고 있다는');
    // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 16 '방안으로' verbatim (방 안); the port serves '방 안으로' for that row only.
    case 16:
      return dsc.replaceAll('방안으로', '방 안으로');
    // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 22 '불꺼진' verbatim; the port serves '불 꺼진' for that row only.
    case 22:
      return dsc.replaceAll('불꺼진', '불 꺼진');
    // Approved ROP1-B320 (S20-06): the APK KeywordData_getDsc 0x4a840 serves keywords 5/43/74/75 split '듯 하다' forms verbatim; the port serves the joined '듯하다' forms for those rows only.
    // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 74 '복도쪽으로' verbatim; the port serves '복도 쪽으로' for that row only.
    case 5:
      return dsc.replaceAll('듯 하다', '듯하다');
    case 43:
      return dsc.replaceAll('듯 한데', '듯한데');
    case 74:
      return dsc.replaceAll('듯 하다', '듯하다').replaceAll('복도쪽으로', '복도 쪽으로');
    // Approved ROP1-B366 (S20-05): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (어둠속->어둠 속).
    // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 75 '] 라고' verbatim; the port serves ']라고' for that row only.
    case 75:
      return dsc === '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠속으로 돌아가라 - 검은 물 밑으로] 라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯 한데 [검은 물 밑으로]는 무엇일까?'
        ? '}벽의 글자;[1층 자동문의방]&;벽에는 [지나온 어둠 속으로 돌아가라 - 검은 물 밑으로]라고 쓰여 있었다. [지나온 어둠]은 2층을 말하는 듯한데 [검은 물 밑으로]는 무엇일까?'
        : dsc.replaceAll('듯 한데', '듯한데').replaceAll('] 라고', ']라고');
    // Approved ROP1-B322 (S20-08): the APK KeywordData_getDsc 0x4a840 serves keyword 27 '장대같은' verbatim; the port serves '장대 같은' for that row only.
    // Approved ROP1-B338 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 27 '방안에서' verbatim; the port serves '방 안에서' for that row only.
    case 27:
      return dsc.replaceAll('발견했. 손이', '발견했다. 손이').replaceAll('장대같은', '장대 같은').replaceAll('방안에서', '방 안에서');
    // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 65 '화이트 보드' verbatim; the port serves '화이트보드' for that row only.
    case 65:
      return dsc.replaceAll('웬지', '왠지').replaceAll('화이트 보드', '화이트보드');
    case 52:
    case 67:
      return dsc.replaceAll('웬지', '왠지');
    case 73:
      return dsc.replaceAll('3층에 맡았던', '3층에서 맡았던');
    case 38:
      return dsc.replaceAll('}움직인 작은 방;', '}움직인 작은방;');
    case 54:
      return dsc.replaceAll('}지애의 비밀;', '}지애의 비밀?;');
    case 79:
      return dsc.replaceAll('}퀵 세이브;', '}퀵세이브;');
    // Approved ROP1-B318 (S20-04): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '알콜중독' verbatim (reachable in the port via ROP1-B126); the port serves '알코올중독' for that row only.
    // Approved ROP1-B389 (S12-03): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '그만 두었을' verbatim; the port serves '그만두었을' for that row only.
    // Approved ROP1-B391 (S12-V01): the APK KeywordData_getDsc 0x4a840 serves keyword 64 '오래 전에' verbatim; the port serves '오래전에' for that row only.
    case 64:
      return dsc.replaceAll('알콜중독', '알코올중독').replaceAll('그만 두었을', '그만두었을').replaceAll('오래 전에', '오래전에');
    // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 39 '한 쪽' verbatim; the port serves '한쪽' for that row only.
    case 39:
      return dsc.replaceAll('한 쪽', '한쪽');
    // Approved ROP1-B321 (S20-07): the APK KeywordData_getDsc 0x4a840 serves keyword 0 '이 곳' verbatim; the port serves '이곳' for that row only.
    case 0:
      return dsc.replaceAll('이 곳', '이곳');
    // Approved ROP1-B364 (S20-03): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (몇달간->몇 달간).
    case 50:
      return dsc === '}주환의 근황;[5층 복도]&;주환씨는 지난 몇달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.'
        ? '}주환의 근황;[5층 복도]&;주환씨는 지난 몇 달간 진행하던 일의 마무리를 짓지 못한 채 이곳으로 왔다고 한다. 그 때문인지 다급하게 서두르는 듯한 느낌도 든다.'
        : dsc;
    // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (내리는데까진->내리는 데까진).
    case 21:
      return dsc === '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?'
        ? '}스위치 고정;[5층 창고]&;장치에 막대를 꽂아 내리는 데까진 되었지만 손을 떼면 자동으로 오프되어 버린다. 가진 것 중에 스위치를 지탱할만한 무언가가 없을까?'
        : dsc;
    // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only ([그 일]때->[그 일] 때).
    case 30:
      return dsc === '}그날의 사건;[4층 침대방4]&;[그 일]때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.'
        ? '}그날의 사건;[4층 침대방4]&;[그 일] 때 승아를 구하다 한 아이를 놓치고 말았다. 직접 사인은 후송된 병원에서의 의료사고였지만 죄책감은 오래 남아 괴로운 시간을 보내야 했다.'
        : dsc;
    // Approved ROP1-B371 (S20-V04): the APK serves the shipped spelling verbatim via CSV_getText 0x4a7a4; the port serves the standard spelling for that row only (범인[들]중의->범인[들] 중의).
    case 70:
      return dsc === '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들]중의 하나일 것으로 추측하는데..'
        ? '}의문의 시체;[3층 어항의방]&;주환씨와 유사한 최후를 맞은 안면훼손의 시체가 발견되었다. 무열씨는 범인[들] 중의 하나일 것으로 추측하는데..'
        : dsc;
    // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 34 '취침전' verbatim; the port serves '취침 전' for that row only.
    case 34:
      return dsc.replaceAll('취침전', '취침 전');
    // Approved ROP1-B388 (S12-02): the APK KeywordData_getDsc 0x4a840 serves keyword 51 '어긋난데다' verbatim; the port serves '어긋난 데다' for that row only.
    case 51:
      return dsc.replaceAll('어긋난데다', '어긋난 데다');
    // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 31 '다음날' verbatim; the port serves '다음 날' for that row only.
    case 31:
      return dsc.replaceAll('다음날', '다음 날');
    // Approved ROP1-B390 (S12-04): the APK KeywordData_getDsc 0x4a840 serves keyword 56 '단독행동을' verbatim; the port serves '단독 행동을' for that row only.
    case 56:
      return dsc.replaceAll('단독행동을', '단독 행동을');
    // Approved ROP1-B396 (S09-04): the APK KeywordData_getDsc 0x4a840 serves keyword 23 '음이라고' verbatim; the port serves '[음]이라고' for that row only.
    case 23:
      return dsc.replaceAll('음이라고', '[음]이라고');
    default:
      return dsc;
  }
}
export function getKeywordCategory(catalogs, id) {
  return getByteField(catalogs, 6, id, 2);
}

// t/RTGM generic UI table.
export function getUiText(catalogs, id) {
  if (!catalogs || !catalogs.rtgm) throw new TypeError('catalogs: missing rtgm table');
  if (!Number.isInteger(id) || id < 0 || id >= catalogs.rtgm.entries.length) {
    throw new RangeError(`catalogs: rtgm has no entry ${String(id)}`);
  }
  const text = catalogs.rtgm.entries[id].text;
  // Approved ROP1-B335 (S11-R30-03): the APK serves t/RTGM entry 5 '빈슬롯' verbatim in the bag leaf empty-slot detail (drawDscBox 0x4adfc getLinkedText(0,5)); the port serves '빈 슬롯' for that entry only.
  if (id === 5 && text === '빈슬롯') return '빈 슬롯';
  // Approved ROP1-B381 (S08-02): the APK serves t/RTGM 0 '게임복귀', 3 '게임종료', 6 '아이템가방', 29 '저장중' and 30 '저장완료' verbatim (QuitMenu_drawBg 0x5bb48..0x5bb6c, QuikSave_OnMsgOpen 0x5b798..0x5b7a0 setPopupMsg(0,0x1d,0x50), QuitMenu_ProcessSave 0x5b910..0x5b91c setPopupMsg(0,0x1e,0x50), drawDscBox 0x4add8..0x4adf8 getLinkedText(0,6)); the port serves the spaced standard ('게임 복귀', '게임 종료', '아이템 가방', '저장 중', '저장 완료') for these entries only. The corrected strings keep their layout (popup 80px: 41/52px; quit rows 50x18: ink ends x115/116; detail box 218px).
  if (id === 0 && text === '게임복귀') return '게임 복귀';
  if (id === 3 && text === '게임종료') return '게임 종료';
  if (id === 6 && text === '아이템가방') return '아이템 가방';
  if (id === 29 && text === '저장중') return '저장 중';
  if (id === 30 && text === '저장완료') return '저장 완료';
  return text;
}

export function getUiEntry(catalogs, id) {
  if (!catalogs || !catalogs.rtgm) throw new TypeError('catalogs: missing rtgm table');
  const entry = catalogs.rtgm.entries[id];
  if (!entry || entry.id !== id) throw new RangeError(`catalogs: rtgm has no entry ${String(id)}`);
  return entry;
}
