/** GAME-PACK 4 (RoP4) C-band textbanks: whole-band proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback), mirroring `tests/rop4-image-codec.test.js`:
 *  a declared corpus record that is absent is a FAILURE, never a skip.
 *  Owns ONLY `src/resources/rop4/textbanks.js` + this file +
 *  `tests/fixtures/rop4-textbanks/` — P1 (`src/game/rop4/**`) is never
 *  imported; the grammar here is walked independently from raw bytes with
 *  every field cited to the guest in `textbanks.js`.
 *
 *  Covers: (a) exact-EOF across all 139 C-band banks (344..482) with the
 *  `[w0][w1][w2][map:4][cond][func][text]` grammar — 139/139, zero
 *  failures; (b) the df483 edge is an image container, not a bank;
 *  (c) the degenerate df436 empty triple; (d) text encoding = CP949
 *  NUL-terminated (4,420/4,420 strict-decode, zero interior NULs —
 *  neither the catalog `[u8 len]` framing nor UTF-16BE); (e) width/chunk
 *  census; (f) the 10-family assignment for all 139 banks; (g) five
 *  byte-exact spot checks spanning five families, incl. Korean strings.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP4_C_BAND_LO,
  ROP4_C_BAND_HI,
  ROP4_C_BAND_IMAGE_EDGE,
  ROP4_C_BAND_COUNT,
  ROP4_C_BAND_FAMILY,
  ROP4_C_FAMILIES,
  ROP4_TEXTBANK_FORMAT,
  cBandAssetName,
  cBandFamilyCensus,
  decodeCP949,
  decodeRoP4TextBank,
  isCp949NulTerminated,
  buildRoP4TextBanks,
  wrapRoP4TextBanksBundle,
  loadRoP4TextBanks,
  getRoP4BankStrings,
} from '../src/resources/rop4/textbanks.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is absent from the manifest although the RoP4 corpus is declared present`);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  return bytes;
}

function decodeBank(assetId) {
  return decodeRoP4TextBank(readRecord(cBandAssetName(assetId)), assetId);
}

/* ------------------- (a) exact-EOF across all 139 banks ------------------- */

test('rop4 textbanks: all 139 C-band banks (344..482) frame exact-EOF, zero failures', () => {
  assert.equal(ROP4_C_BAND_LO, 344);
  assert.equal(ROP4_C_BAND_HI, 482);
  assert.equal(ROP4_C_BAND_COUNT, 139);
  const failures = [];
  let cond = 0;
  let func = 0;
  let text = 0;
  const widths = new Map();
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    let rec;
    try {
      rec = decodeBank(assetId);
    } catch (err) {
      failures.push({ assetId, error: String(err && err.message ? err.message : err) });
      continue;
    }
    assert.equal(rec.exactEof, true, `df${assetId} exact EOF`);
    assert.equal(rec.consumedBytes, rec.byteLength, `df${assetId} fully consumed`);
    cond += rec.conditions.count;
    func += rec.functions.count;
    text += rec.strings.count;
    const key = rec.header.widths.join(',');
    widths.set(key, (widths.get(key) ?? 0) + 1);
  }
  assert.deepEqual(failures, [], 'no bank fails to frame (a bank that cannot frame is reported here)');
  assert.equal(cond, 1027, 'C-band condition chunk census');
  assert.equal(func, 1400, 'C-band function chunk census');
  assert.equal(text, 4420, 'C-band text chunk census');
  assert.deepEqual(
    [...widths.entries()].sort(),
    [['0,0,0', 1], ['1,1,0', 20], ['1,1,1', 105], ['1,2,1', 13]],
    'width-triple census (df436 is the lone 0,0,0)',
  );
});

test('rop4 textbanks: df436 degenerate empty triple + df483 image-container edge', () => {
  const empty = decodeBank(436);
  assert.deepEqual(empty.header.widths, [0, 0, 0]);
  assert.deepEqual([empty.conditions.count, empty.functions.count, empty.strings.count], [0, 0, 0]);
  assert.equal(empty.byteLength, 10, '3 widths + 4 map + 3 zero counts');
  assert.equal(empty.exactEof, true);
  // df483 is NOT a bank: [u32 childCount=182][u32 len,bytes]x182 container.
  const edge = readRecord(cBandAssetName(ROP4_C_BAND_IMAGE_EDGE));
  const view = new DataView(edge.buffer, edge.byteOffset, edge.byteLength);
  assert.equal(view.getUint32(0, true), 182, 'df483 child count');
  let off = 4;
  for (let i = 0; i < 182; i += 1) {
    const len = view.getUint32(off, true);
    off += 4 + len;
    assert.ok(off <= edge.length, `df483 child #${i} inside bounds`);
  }
  assert.equal(off, edge.length, 'df483 container walks exact-EOF');
  assert.throws(() => decodeRoP4TextBank(edge, 483), /outside C band/, 'df483 refuses bank decode');
});

/* ------------------- (d) text encoding: CP949 NUL-terminated -------------- */

test('rop4 textbanks: all 4,420 strings are NUL-terminated CP949 (not len-prefix, not UTF-16BE)', () => {
  let strings = 0;
  let hiByte = 0;
  let asciiOnly = 0;
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const rec = decodeBank(assetId);
    for (const e of rec.strings.entries) {
      strings += 1;
      assert.ok(e.length >= 1, `df${assetId} text #${e.id} wire length covers the NUL`);
      assert.equal(e.hex.slice(-2), '00', `df${assetId} text #${e.id} ends NUL`);
      assert.equal(e.hex.slice(0, -2).includes('00'), false, `df${assetId} text #${e.id} has no interior NUL`);
      const wire = Buffer.from(e.hex, 'hex');
      assert.equal(isCp949NulTerminated(wire), true, `df${assetId} text #${e.id} structural verdict`);
      // The decoder already strict-decodes; re-assert the body round-trips.
      assert.equal(decodeCP949(Buffer.from(e.bodyHex, 'hex'), 'recheck'), e.text);
      if (/[\u0080-\uffff]/.test(e.text)) hiByte += 1;
      else asciiOnly += 1;
    }
  }
  assert.equal(strings, 4420, 'every C-band string checked, none skipped');
  assert.ok(hiByte > 4000, `Korean-bearing strings dominate (${hiByte})`);
  assert.ok(asciiOnly > 100, `pure-ASCII control rows exist (${asciiOnly})`);
  // UTF-16BE would interleave 00 bytes through every ASCII run and would put
  // a 00 byte inside most bodies; the corpus has ZERO interior NULs, and the
  // catalog [u8 len] framing has no terminator at all — both excluded above.
});

/* --------------------------- (f) family census ---------------------------- */

test('rop4 textbanks: 10-family assignment covers all 139 banks', () => {
  assert.equal(Object.keys(ROP4_C_FAMILIES).length, 10);
  assert.equal(ROP4_C_BAND_FAMILY.size, 139, 'every C-band bank has a family');
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    assert.ok(ROP4_C_BAND_FAMILY.has(assetId), `df${assetId} has a family`);
    assert.ok(ROP4_C_FAMILIES[ROP4_C_BAND_FAMILY.get(assetId)], `df${assetId} family is known`);
  }
  assert.deepEqual(
    [...cBandFamilyCensus().entries()].sort(),
    [
      ['credits-page', 3], ['dialogue-event', 46], ['menu-labels', 1],
      ['qte', 1], ['script-only', 21], ['staff-roll', 1], ['system-note', 10],
      ['text-heavy', 9], ['twin-dialogue', 2], ['uniform-event', 45],
    ].sort(),
    'family census (21+46+10+45+9+2+1+3+1+1 = 139)',
  );
  // Duplicate-bank findings: nine full-record-identical banks + one twin pair
  // (df368/df369 differ ONLY in map byte 3: mapFile 151 vs 152 — the same
  // event bank reachable from two map files).
  const sha256 = (assetId) => createHash('sha256').update(readRecord(cBandAssetName(assetId))).digest('hex');
  const dup9 = [471, 472, 473, 474, 476, 477, 478, 479, 480].map(sha256);
  assert.equal(new Set(dup9).size, 1, 'nine 2,354 B banks are full-record identical');
  const t368 = decodeBank(368).strings.entries.map((e) => e.hex).join('|');
  const t369 = decodeBank(369).strings.entries.map((e) => e.hex).join('|');
  assert.equal(t368, t369, 'df368/df369 share byte-identical text');
  const r368 = readRecord(cBandAssetName(368));
  const r369 = readRecord(cBandAssetName(369));
  const diffs = [];
  for (let i = 0; i < r368.length; i += 1) if (r368[i] !== r369[i]) diffs.push(i);
  assert.deepEqual(diffs, [3], 'df368/df369 differ only in mapFile (151 vs 152)');
  assert.notEqual(sha256(368), sha256(369), 'twin records hash distinctly');
});

/* ------------------- (g) byte-exact spot checks (5 families) -------------- */

test('rop4 textbanks spot: df348 staff-roll entry 0 = |Team;PanicRoom& + NUL', () => {
  const rec = decodeBank(348);
  assert.equal(ROP4_C_BAND_FAMILY.get(348), 'staff-roll');
  assert.equal(rec.strings.count, 11);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 17);
  assert.equal(e0.hex, '7c5465616d3b50616e6963526f6f6d2600');
  assert.equal(e0.text, '|Team;PanicRoom&');
  assert.ok(rec.strings.entries.every((e) => e.text.startsWith('|')), 'all 11 rows pipe-led');
});

test('rop4 textbanks spot: df347 system bank opens with bare SYSTEM', () => {
  const rec = decodeBank(347);
  assert.equal(ROP4_C_BAND_FAMILY.get(347), 'system-note');
  assert.deepEqual(rec.header.widths, [1, 1, 1]);
  assert.deepEqual([rec.conditions.count, rec.functions.count, rec.strings.count], [3, 3, 2]);
  assert.equal(rec.strings.entries[0].hex, '53595354454d00');
  assert.equal(rec.strings.entries[0].text, 'SYSTEM');
});

test('rop4 textbanks spot: df378 qte row 0 (Korean string, byte-exact)', () => {
  const rec = decodeBank(378);
  assert.equal(ROP4_C_BAND_FAMILY.get(378), 'qte');
  assert.equal(rec.strings.count, 12);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 11);
  assert.equal(e0.hex, '71746520bfacc5b8203400');
  assert.ok(e0.text.startsWith('qte '), 'ASCII qte lead survives CP949 decode');
  assert.ok(/[가-힣]/.test(e0.text), 'Korean syllable present after strict decode');
  assert.ok(rec.strings.entries.every((e) => e.text.startsWith('qte ')), 'all 12 rows qte-led');
});

test('rop4 textbanks spot: df346 dialogue entry 0 (Korean, byte-exact)', () => {
  const rec = decodeBank(346);
  assert.equal(ROP4_C_BAND_FAMILY.get(346), 'dialogue-event');
  assert.deepEqual([rec.conditions.count, rec.functions.count, rec.strings.count], [2, 2, 11]);
  const e0 = rec.strings.entries[0];
  assert.equal(e0.length, 26);
  assert.equal(e0.hex, '7bc4fbc1ee20bcee26b8a620c7cfc0da2e20b7f9c5c2c7f62100');
  assert.ok(/[가-힣]/.test(e0.text), 'Korean syllables present after strict decode');
  assert.equal(e0.bodyHex, '7bc4fbc1ee20bcee26b8a620c7cfc0da2e20b7f9c5c2c7f621');
});

test('rop4 textbanks spot: df383 uniform-event tail = $IMPRISON legal line', () => {
  const rec = decodeBank(383);
  assert.equal(ROP4_C_BAND_FAMILY.get(383), 'uniform-event');
  assert.deepEqual([rec.conditions.count, rec.functions.count], [6, 7]);
  const last = rec.strings.entries[rec.strings.entries.length - 1];
  assert.ok(last.hex.startsWith('24494d505249534f4e'), 'last row opens $IMPRISON');
  assert.equal(last.text, '$IMPRISON 4(TM)&;2011 (C)Electronic Arts Inc.');
});

/* ------------------- served bundle (public/assets4/textbanks.json) ------ */

const TB_BUNDLE = path.join(ROOT, 'public', 'assets4', 'textbanks.json');

function decodeAllBanks() {
  const out = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    out.push(decodeBank(assetId));
  }
  return out;
}

test('rop4 textbanks bundle: public/assets4/textbanks.json is a fresh decode (content.json pattern)', () => {  assert.ok(fs.existsSync(TB_BUNDLE), 'served bundle exists inside owned public/assets4');
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  assert.equal(served.format, ROP4_TEXTBANK_FORMAT, 'format header');
  assert.equal(served.schemaVersion, 1);
  assert.ok(served.source && typeof served.source === 'object', 'source header present');
  assert.ok(served.verification && typeof served.verification === 'object', 'verification header present');
  // Record hashes pin the exact wire bytes (content.json recordSha256 pattern).
  assert.equal(Object.keys(served.source.recordSha256 || {}).length, 139, 'sha256 per C-band record');
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const rec = byName.get(cBandAssetName(assetId));
    assert.equal(served.source.recordSha256[cBandAssetName(assetId)], rec.sha256, `df${assetId} sha256 = manifest`);
  }
  const fresh = wrapRoP4TextBanksBundle(buildRoP4TextBanks(decodeAllBanks()), {
    source: served.source,
    verification: served.verification,
  });
  assert.deepEqual(served.counts, fresh.counts, 'counts == fresh decode');
  assert.deepEqual(served.counts, { banks: 139, conditions: 1027, functions: 1400, strings: 4420 });
  assert.deepEqual(served.familyCensus, fresh.familyCensus, 'family census == fresh');
  assert.deepEqual(served.families, fresh.families, 'family glossary == module');
  assert.equal(served.banks.length, 139, 'all banks served, none skipped');
  assert.deepEqual(served.banks, fresh.banks, 'served banks == fresh decode (incl. CP949 text + wire hex)');
  // The C band is NOT folded into the catalogs bundle.
  const catalogs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(catalogs.format, 'roomofprey4-content-v1', 'content.json untouched');
  assert.ok(!('banks' in catalogs), 'C band not folded into content.json');
  // Loader exposes the bankById map every browser case expects.
  const content = loadRoP4TextBanks(served);
  assert.equal(content.bankById.size, 139);
  assert.equal(content.bankById.get(348).family, 'staff-roll');
  assert.equal(getRoP4BankStrings(content, 347)[0].text, 'SYSTEM');
  assert.throws(() => loadRoP4TextBanks({}), /unexpected textbanks\.json/);
  assert.throws(() => buildRoP4TextBanks(decodeAllBanks().slice(1)), /missing/, 'a dropped bank is a FAILURE');
});

/* ------------- duplicate banks are waste, twins are aliases ------------ */

test('rop4 textbanks context: dup9 are zero-header spares, 368/369 walk the map', () => {
  const served = JSON.parse(fs.readFileSync(TB_BUNDLE, 'utf8'));
  const byId = new Map(served.banks.map((b) => [b.id, b]));
  // The nine 2,354 B duplicates carry an ALL-ZERO map record (never assigned
  // map context), unlike every configured scene bank. Real aliases differ in
  // the map byte (see the twins below); these differ in nothing.
  for (const id of [471, 472, 473, 474, 476, 477, 478, 479, 480]) {
    const b = byId.get(id);
    assert.deepEqual(b.header, { widths: [1, 1, 1], mapFile: 0, bgm: 0, entry: 0, bg: 0 }, `df${id} zero map header`);
    assert.deepEqual([b.conditions.count, b.functions.count, b.strings.count], [10, 16, 45], `df${id} shape`);
    assert.equal(b.byteLength, 2354, `df${id} size`);
  }
  // The only other zero-header banks are zero-header BY ROLE: df378 qte
  // (overlay UI needs no map) and df436 (the empty triple). The dup9 are
  // dialogue-event banks (map-bound `}`/`&`-sigiled location text), so for
  // them a zero header means unconfigured spare slots, not a role.
  assert.deepEqual(byId.get(378).header, { widths: [1, 1, 1], mapFile: 0, bgm: 0, entry: 0, bg: 0 });
  assert.equal(byId.get(378).family, 'qte');
  // The twins sit inside a walking mapFile sequence (149..154 across scenes
  // 194..199): one 12-string dialogue event spanning two map cells, with the
  // bank duplicated per scene so each carries its own mapFile.
  const mapFiles = [366, 367, 368, 369, 370, 371].map((id) => byId.get(id).header.mapFile);
  assert.deepEqual(mapFiles, [149, 150, 151, 152, 153, 154], 'mapFile walks with the scene');
  assert.equal(byId.get(368).header.bgm, byId.get(369).header.bgm, 'twins share BGM/entry/bg');
  assert.equal(byId.get(368).header.entry, 74);
  assert.equal(byId.get(368).header.bg, 37);
});
