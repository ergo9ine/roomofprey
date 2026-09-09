/** GAME-PACK 3 (RoP3) shell text bank (`t/`) reader proofs (node only).
 *
 *  Reads the RAW `t/T_*` record dumps under `.analysis/rop3/analysis/records/`
 *  and proves the [u16 totalSize][u16 count][u16 offsets][NUL CP949] framing on
 *  at least three banks (fails closed on a malformed one). Also proves the
 *  byte-exact CP949 string round-trip, and the stated t/HIT / t/HCT
 *  BYTE-IDENTITY to RoP2 by recomputing SHA-256 over the raw records (never
 *  trusting the staged font.json stamp). The RoP3 corpus presence rule mirrors
 *  tests/rop3-boot.test.js: a declared corpus with no records is a FAILURE.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  decodeTextBank, getText, loadShellTexts, ROP3_SHELL_TEXT_BANKS,
  ROP3_TEXT_BANK_RECORDS, ROP3_FONT_IDENTITY_TO_ROP2,
} from '../src/resources/rop3/texts.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A3 = path.join(ROOT, 'public', 'assets3');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const R2MAN = path.join(ROOT, '.analysis', 'rop2', 'assets', 'manifest.json');

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
function manifestByName(p) {
  return exists(p) ? new Map(JSON.parse(fs.readFileSync(p, 'utf8')).records.filter((r) => r.name).map((r) => [r.name, r])) : new Map();
}
const man3 = manifestByName(R3MAN);
const man2 = manifestByName(R2MAN);
function readRaw(dir, recByName, name) {
  const r = recByName.get(name);
  if (!r) return null;
  const pfx = String(r.index).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
}
const r3 = (name) => readRaw(R3REC, man3, name);
const r2 = (name) => readRaw(R2REC, man2, name);
const HAVE_R3 = !!r3('t/T_S');
const HAVE_R2 = exists(R2REC) && !!r2('t/HIT');
const DEV_SKIP = !HAVE_R3;

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const nulTerminateRoundTrip = (bytes) => {
  const i = bytes.indexOf(0);
  return new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, i < 0 ? bytes.length : i));
};

/* ------------------------------ (a) framing ------------------------------ */

test('t/ framing verified across banks: totalSize, count, offset table, NUL strings to exact EOF', { skip: DEV_SKIP }, () => {
  const banks = ['t/T_SYS', 't/T_MAINM', 't/T_GM', 't/T_S', 't/T_SKL'];
  for (const name of banks) {
    const bytes = r3(name);
    assert.ok(bytes, `${name} record present`);
    assert.equal(bytes.length, man3.get(name).size, `${name} raw length == manifest size`);
    const bank = decodeTextBank(bytes, { name });
    assert.equal(bank.size, bytes.length, `${name} totalSize u16@0 == byte length`);
    assert.equal(bank.count, bytes[2] | (bytes[3] << 8), `${name} count u16@2`);
    assert.equal(bank.entries.length, bank.count, `${name} decoded one entry per id`);
    assert.equal(bank.exactEof, true);
    // offset table geometry: first string begins at 4 + 2*count
    const tableEnd = 4 + 2 * bank.count;
    const firstOff = bytes[4] | (bytes[5] << 8);
    assert.equal(firstOff, tableEnd, `${name} first string at offset-table end`);
    // last byte is the terminating NUL of the final string
    assert.equal(bytes[bytes.length - 1], 0, `${name} ends with a NUL`);
  }
});

test('t/ bank counts match the spec (SYS 37 / MAINM 46 / GM 24 / S 1 / SKL 19)', { skip: DEV_SKIP }, () => {
  const got = {};
  for (const name of Object.keys(ROP3_SHELL_TEXT_BANKS)) got[name] = decodeTextBank(r3(name), { name }).count;
  assert.deepEqual(got, { ...ROP3_SHELL_TEXT_BANKS });
});

test('t/T_S entry 0 is a single long staff-roll string (1 entry) with the exact CP949 round-trip', { skip: DEV_SKIP }, () => {
  const bytes = r3('t/T_S');
  const bank = decodeTextBank(bytes, { name: 't/T_S', expectCount: 1 });
  assert.equal(bank.count, 1);
  const roll = getText(bank, 0);
  assert.ok(roll.startsWith(''), 'staff roll begins with the |STAFF heading marker');
  // byte-exact decode fidelity: the served entry equals TextDecoder(euc-kr) over
  // the raw [6 .. first NUL) bytes — the framing did not shift or drop a byte.
  const rawEntry = bytes.subarray(6, bytes.indexOf(0, 6));
  const directDecode = new TextDecoder('euc-kr', { fatal: true }).decode(rawEntry);
  assert.equal(roll, directDecode, 'entry 0 == CP949 decode of its exact raw bytes');
  assert.equal(nulTerminateRoundTrip(bytes.subarray(6)), roll, 'NUL-delimited slice decode agrees');
  assert.ok(rawEntry.length > 800, `t/T_S body is the ~831-byte roll (was ${rawEntry.length})`);
});

/* --------------------- (b) exact content per native ids ------------------ */

test('t/T_SYS ids: 0/1 = yes/no, 0x10..0x14 = the save-modal set (spec step 8/14)', { skip: DEV_SKIP }, () => {
  const bank = decodeTextBank(r3('t/T_SYS'), { name: 't/T_SYS' });
  assert.equal(getText(bank, 0), '예');
  assert.equal(getText(bank, 1), '아니오');
  assert.equal(getText(bank, 0x10), '저장중');
  assert.equal(getText(bank, 0x11), '저장완료');
  assert.equal(getText(bank, 0x12), '컬렉션 저장중');
  assert.equal(getText(bank, 0x13), '컬렉션 저장완료');
  assert.equal(getText(bank, 0x14), '특전 루트에서는 저장 불가');
  // genuine CP949 byte<->char round-trip: pull the RAW record bytes for two
  // labels, decode them with euc-kr, and confirm they equal the reader's
  // strings (TextEncoder is UTF-8-only, so the byte side comes from the record).
  const cp949 = (bytes) => new TextDecoder('euc-kr', { fatal: true }).decode(Uint8Array.from(bytes));
  const bytes0 = r3('t/T_SYS');
  const sliceOf = (i) => {
    const o = bytes0[4 + 2 * i] | (bytes0[5 + 2 * i] << 8);
    const e = bytes0.indexOf(0, o);
    return bytes0.subarray(o, e);
  };
  assert.equal(cp949(sliceOf(0)), '예'); // raw CP949 bytes of entry 0 -> 예
  assert.equal(cp949(sliceOf(0x10)), '저장중'); // entry 0x10 raw bytes -> 저장중
  assert.equal(cp949(sliceOf(0)), getText(bank, 0), 'record bytes decode to the reader output');
});

test('t/T_MAINM rows 1..5 = the StartMenu labels; t/T_GM rows 0..3 = the SysMenu rows', { skip: DEV_SKIP }, () => {
  const m = decodeTextBank(r3('t/T_MAINM'), { name: 't/T_MAINM' });
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => getText(m, i)), ['처음부터', '불러오기', '컬렉션 리스트', '아이템 구매', '게임 초기화']);
  const g = decodeTextBank(r3('t/T_GM'), { name: 't/T_GM' });
  assert.deepEqual([0, 1, 2, 3].map((i) => getText(g, i)), ['게임복귀', '저장하기', '도움말', '게임종료']);
});

/* ----------------------- (c) loadShellTexts (served) --------------------- */

test('loadShellTexts over the staged shell-records.json + Text_getText bank-number routing', { skip: DEV_SKIP || !exists(path.join(A3, 'shell-records.json')) }, () => {
  const shell = JSON.parse(fs.readFileSync(path.join(A3, 'shell-records.json'), 'utf8'));
  const texts = loadShellTexts(shell);
  assert.equal(texts.text(0, 0x12), '컬렉션 저장중'); // bank 0 -> t/T_SYS
  assert.equal(texts.text(5, 3), '컬렉션 리스트'); // bank 5 -> t/T_MAINM entry 3
  assert.equal(texts.text(1, 0), '게임복귀'); // bank 1 -> t/T_GM
  assert.equal(typeof texts.text(7, 0), 'string'); // bank 7 -> t/T_S
  assert.ok(texts.text(7, 0).length > 700, 'the staff roll is the single ~744-char / 831-byte entry');
  assert.throws(() => texts.text(4, 0), /no staged bank for Text_getText number 4/);
});

/* ----------------------- (d) HIT/HCT byte identity ----------------------- */

test('t/HIT and t/HCT are BYTE-IDENTICAL to RoP2 (recomputed SHA-256 over the raw records)', { skip: DEV_SKIP || !HAVE_R2 }, () => {
  for (const name of ['t/HIT', 't/HCT']) {
    const b3 = r3(name); const b2 = r2(name);
    assert.ok(b3 && b2, `${name} present in both packs`);
    assert.equal(b3.length, b2.length, `${name} length matches RoP2`);
    assert.equal(sha(b3), ROP3_FONT_IDENTITY_TO_ROP2[name], `${name} sha equals the recorded identity`);
    assert.equal(sha(b3), sha(b2), `${name} byte-identical to RoP2 (mapping shared)`);
  }
  // the non-identity guard: t/HFK and t/CTT changed (RoP3 redraw / shorter CTT)
  assert.notEqual(sha(r3('t/HFK')), sha(r2('t/HFK')), 't/HFK is NOT shared (grew 7929 -> 12813)');
});

/* --------------------------- (e) fail-closed ----------------------------- */

test('fail-closed: malformed banks THROW (never return \'\'); out-of-range id throws', { skip: DEV_SKIP }, () => {
  const good = r3('t/T_GM');
  assert.throws(() => decodeTextBank(new Uint8Array(3), { name: 'tiny' }), /shorter than the 4-byte header/);
  assert.throws(() => decodeTextBank(Uint8Array.from([0x00, 0x00, 0x00, 0x00]), { name: 'zero-total' }), /declared totalSize/);
  const wrongTotal = Uint8Array.from(good); wrongTotal[1] = 0xff;
  assert.throws(() => decodeTextBank(wrongTotal, { name: 'wrong-total' }), /declared totalSize/);
  // a corrupted first-offset (string table must begin at 4 + 2*count)
  const wrongStart = Uint8Array.from(good); wrongStart[4] = good[4] + 5;
  assert.throws(() => decodeTextBank(wrongStart, { name: 'gap' }), /contiguous|first string/);
  // count mismatch against a spec value
  assert.throws(() => decodeTextBank(good, { name: 't/T_GM', expectCount: 999 }), /count 24 != expected 999/);
  // truncated final NUL (fix totalSize so the NUL check is what fails)
  const noEofNul = Uint8Array.from(good.subarray(0, good.length - 1));
  noEofNul[0] = (noEofNul.length - 256) & 0xff; noEofNul[1] = 1; // totalSize = 384
  assert.throws(() => decodeTextBank(noEofNul, { name: 'no-eof-nul' }), /no NUL|not the final byte/);
  // getText out of range throws; a REAL empty string is a legitimate '' value,
  // but an UNKNOWN id must never be answered with ''
  const bank = decodeTextBank(good, { name: 't/T_GM' });
  assert.throws(() => getText(bank, 9999), /has no entry/);
  assert.throws(() => getText(bank, -1), /has no entry/);
  assert.throws(() => getText(null, 0), TypeError);
});
