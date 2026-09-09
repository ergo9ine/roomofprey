/** GAME-PACK 3 (RoP3) shell text banks — the `t/` reader.
 *
 *  Every shell string (start menu rows, the Yes/No + save-modal messages, the
 *  in-game menu rows, the staff roll) lives in a `t/T_*` record. The framing is
 *  the same one the extraction audit recorded for the RoP1/RoP2 `t/T_*` family
 *  (scripts/build_rop3_assets.py `bank()` + public/assets3/linked-text.json),
 *  verified here against real RoP3 records (t/T_S 1 entry, t/T_SYS 37,
 *  t/T_GM 24, t/T_MAINM 46, t/T_SKL 19, t/T_GAME 14, t/T_HELP 9):
 *
 *    [ u16 totalSize @0 ][ u16 count @2 ][ u16 offsets[count] @4 ]
 *    [ NUL-terminated CP949 strings to exact EOF ]
 *
 *  Invariants the reader ENFORCES (fail closed — throw, never return ''):
 *   - totalSize @0 == the record's byte length;
 *   - the first string begins exactly where the offset table ends (4 + 2*count);
 *   - offsets are strictly ascending and CONTIGUOUS (entry i's NUL, +1 is the
 *     start of entry i+1), so a gap or an overlap is a corrupt bank;
 *   - every entry is a NUL-terminated CP949 string and the LAST NUL is the
 *     final byte of the record (no residue past the strings).
 *  A bank that fails any of these throws: a malformed bank must never degrade
 *  into a silent '' (which the native shell would paint as blank).
 *
 *  Text bank ids map to the native Text_getText bank numbers (catalogs3.js
 *  ROP3_TEXT_BANKS @0x8f49c: bank 0 = t/T_SYS, 1 = t/T_GM, 5 = t/T_MAINM,
 *  7 = t/T_S). This module reads BY RECORD NAME and by (bank -> id), and the
 *  bank->record map is provided so callers can resolve a Text_getText number.
 *
 *  t/HIT and t/HCT are the CP949->Johab index + composition-head font tables;
 *  they are stated (shell-surfaces.md) and VERIFIED (see the test: recomputed
 *  SHA-256 over the raw record dumps equals RoP2's) to be byte-identical to
 *  RoP2 — that identity lives in src/render/rop3/font.js, not in this bank
 *  reader, but the identity hashes are recorded here for the report.
 */

export const TEXT_FRAMING = '[u16 totalSize][u16 count][u16 offsets[count]][NUL CP949 to exact EOF]';

/** The RoP3 Text_getText bank number -> record name (catalogs3.js @0x8f49c). */
export const ROP3_TEXT_BANK_RECORDS = Object.freeze({
  0: 't/T_SYS',
  1: 't/T_GM',
  5: 't/T_MAINM',
  7: 't/T_S',
});

/** The shell banks this pack stages + their native entry counts (measured). */
export const ROP3_SHELL_TEXT_BANKS = Object.freeze({
  't/T_SYS': 37,
  't/T_MAINM': 46,
  't/T_GM': 24,
  't/T_S': 1,
  't/T_SKL': 19,
  't/T_HELP_Android': 9, // HelpMenu_loadRes @0x527c4 (Text bank 2): title + 8 pages
  't/T_GAME': 14, // GameFrame_loadRes @0x50e48 (Text bank 3): QuickMenu state 7 notice id 0xd
});

/** t/HIT + t/HCT are byte-identical to RoP2 (SHA-256 of the raw record). */
export const ROP3_FONT_IDENTITY_TO_ROP2 = Object.freeze({
  't/HIT': 'a6ec38dffa5a50f5bdb0a58940783194d596f59a4561e7663c1bc5f1d4491246',
  't/HCT': 'b32de095dbae10a2de31939014f2c9b33059b92aa9108db1873f818f3f11e44c',
});

let CP949 = null;
function decodeCP949(bytes, what) {
  if (!CP949) CP949 = new TextDecoder('euc-kr', { fatal: true });
  try {
    return CP949.decode(bytes);
  } catch (err) {
    throw new Error(`rop3 texts: CP949 decode failed for ${what}: ${err.message}`);
  }
}

function fail(bytes, pos, msg) {
  const error = new Error(`rop3 texts: ${msg}${pos >= 0 ? ` at byte ${pos}/${bytes ? bytes.length : '?'}` : ''}`);
  error.pos = pos;
  return error;
}

/**
 * Decode one raw `t/` record payload into its ordered entries. `expectCount`
 * (when given) is cross-checked against the in-record u16 count; a
 * disagreement throws with both real numbers. Returns
 * `{ name, size, count, entries:[string], byteLength, exactEof:true }`.
 */
export function decodeTextBank(bytes, { name = '', expectCount = null } = {}) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop3 texts: bytes must be a Uint8Array');
  if (bytes.length < 4) throw fail(bytes, 0, `${name || 'bank'}: shorter than the 4-byte header`);
  const totalSize = bytes[0] | (bytes[1] << 8);
  const count = bytes[2] | (bytes[3] << 8);
  if (totalSize !== bytes.length) {
    throw fail(bytes, 0, `${name || 'bank'}: declared totalSize ${totalSize} != record length ${bytes.length}`);
  }
  if (count < 0) throw fail(bytes, 2, `${name || 'bank'}: negative count ${count}`);
  if (expectCount !== null && count !== expectCount) {
    throw fail(bytes, 2, `${name || 'bank'}: count ${count} != expected ${expectCount}`);
  }
  const tableEnd = 4 + 2 * count;
  if (tableEnd > bytes.length) {
    throw fail(bytes, 4, `${name || 'bank'}: offset table (${count} u16) runs past the record`);
  }
  const offsets = new Array(count);
  for (let i = 0; i < count; i += 1) offsets[i] = bytes[4 + 2 * i] | (bytes[5 + 2 * i] << 8);
  if (count > 0 && offsets[0] !== tableEnd) {
    throw fail(bytes, 4, `${name || 'bank'}: first string at ${offsets[0]} != offset-table end ${tableEnd}`);
  }
  let prevEnd = -1;
  for (let i = 0; i < count; i += 1) {
    const o = offsets[i];
    if (!(o >= tableEnd && o < bytes.length)) throw fail(bytes, o, `${name || 'bank'}: entry ${i} offset ${o} out of range`);
    if (i > 0 && o !== prevEnd + 1) {
      throw fail(bytes, o, `${name || 'bank'}: entry ${i} not contiguous (starts ${o}, previous NUL at ${prevEnd})`);
    }
    let nul = -1;
    for (let p = o; p < bytes.length; p += 1) { if (bytes[p] === 0) { nul = p; break; } }
    if (nul < 0) throw fail(bytes, o, `${name || 'bank'}: entry ${i} has no NUL terminator`);
    prevEnd = nul;
  }
  if (count > 0 && prevEnd !== bytes.length - 1) {
    throw fail(bytes, prevEnd, `${name || 'bank'}: last string ends at ${prevEnd}, not the final byte ${bytes.length - 1}`);
  }
  const entries = new Array(count);
  for (let i = 0; i < count; i += 1) {
    const o = offsets[i];
    let nul = o;
    while (nul < bytes.length && bytes[nul] !== 0) nul += 1;
    entries[i] = decodeCP949(bytes.subarray(o, nul), `${name || 'bank'} entry ${i}`);
  }
  return {
    name, size: totalSize, count, entries: Object.freeze(entries), byteLength: bytes.length, exactEof: true,
  };
}

/** Entry text by id; throws (never returns '') on a missing/empty-lookup id. */
export function getText(bank, id) {
  if (!bank || !Array.isArray(bank.entries)) throw new TypeError('rop3 texts: getText expects a decoded bank');
  if (!Number.isInteger(id) || id < 0 || id >= bank.entries.length) {
    throw new RangeError(`rop3 texts: bank ${bank.name || '?'} has no entry ${String(id)}`);
  }
  return bank.entries[id];
}

/** Decode every staged shell bank (from a `shell-records.json` handle). */
export function loadShellTexts(shellRecordsJson) {
  if (!shellRecordsJson || shellRecordsJson.format !== 'roomofprey3-shell-records-v1' || !shellRecordsJson.records) {
    throw new Error('rop3 texts: unexpected shell-records.json');
  }
  const banks = {};
  for (const [name, count] of Object.entries(ROP3_SHELL_TEXT_BANKS)) {
    const rec = shellRecordsJson.records[name];
    if (!rec || typeof rec.payloadHex !== 'string') throw new RangeError(`rop3 texts: shell-records.json has no ${name}`);
    const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
    if (bytes.length !== rec.size) throw new Error(`rop3 texts: ${name} staged ${bytes.length} != ${rec.size}`);
    banks[name] = decodeTextBank(bytes, { name, expectCount: count });
  }
  return {
    framing: TEXT_FRAMING,
    banks,
    /** Text_getText(bankNumber, id): resolve by native bank number. */
    text(bankNumber, id) {
      const record = ROP3_TEXT_BANK_RECORDS[bankNumber];
      if (!record || !banks[record]) {
        throw new RangeError(`rop3 texts: no staged bank for Text_getText number ${String(bankNumber)}`);
      }
      return getText(banks[record], id);
    },
  };
}
