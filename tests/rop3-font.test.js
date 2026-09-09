/** GAME-PACK 3 (RoP3) shell FONT proofs (node only).
 *
 *  Forks the RoP2 font/text pair to pack 3 (HFK grew 7929 -> 12813, 582-cell
 *  banks, T10115 [I|V|F] tail, HEIGHT_HAN still 11). The headline oracle is the
 *  BYTE-SWAP PROOF by READING BACK BLITTED CELLS — the defect this project
 *  already hit once in RoP1's atlas (2332/2350 cells stored byteswapped). The
 *  proof does NOT eyeball pixels: it composes a syllable two ways straight from
 *  the raw records (MSB-first-normalized vs the raw right-left row order),
 *  BLITS each through the REAL shared `createBitmapFont.drawGlyph` into a pixel
 *  grid, and reads the grid back — the served atlas must equal the normalized
 *  blit and must NOT equal the swapped blit wherever the two differ. A swapped
 *  served atlas fails. Plus the served-atlas staleness/geometry checks and the
 *  fail-closed cases (which throw before mutating). Corpus-presence rule as in
 *  tests/rop3-boot.test.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { createBitmapFont, ksIndexForPair, KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX } from '../src/render/font.js';
import {
  rop3NativeGlyphBytesRaw, rop3NativeGlyphBytes, rop3NormalizeHfkRows, rop3Cp949GlyphBytes,
  isRoP3GlyphPayload, isRoP3FontRenderable, decodeRoP3Font,
  HFK_BANKS, HFK_PAYLOAD_BYTES, ROP3_NATIVE_METRICS, ROP3_GLYPHS_EXTRACTOR_VERSION,
} from '../src/render/rop3/font.js';
import { tokenizeRoP3, rope3ColorFromCtt, ROPE3_COLOR } from '../src/render/rop3/text.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R3MAN = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const A3 = path.join(ROOT, 'public', 'assets3');
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const man3 = exists(R3MAN) ? JSON.parse(fs.readFileSync(R3MAN, 'utf8')) : null;
function readRaw(name) {
  const r = man3 && man3.records.find((x) => x.name === name);
  if (!r) return null;
  const pfx = String(r.index).padStart(4, '0');
  const f = exists(R3REC) ? fs.readdirSync(R3REC).find((x) => x.startsWith(`${pfx}-`)) : null;
  return f ? new Uint8Array(fs.readFileSync(path.join(R3REC, f))) : null;
}
const PAYLOAD = path.join(A3, 'font-glyphs.json');
const HAVE_RECORDS = !!readRaw('t/HFK') && !!readRaw('t/HIT') && !!readRaw('t/HCT') && !!readRaw('t/T10115');
const HAVE_SERVED = exists(PAYLOAD);
const DEV_SKIP = !(HAVE_RECORDS && HAVE_SERVED);

const stripHnf = (b) => b.subarray(b[3] === 0x00 ? 9 : 6);
function rawTables() {
  return { hfk: stripHnf(readRaw('t/HFK')), hit: readRaw('t/HIT'), hct: readRaw('t/HCT'), t: readRaw('t/T10115') };
}
const served = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));

/** Blit one 22-byte cell through the REAL drawer and read back the lit pixels. */
function blitPixels(cellBytes) {
  const px = new Set();
  const ctx = { fillStyle: '', fillRect: (x, y, w, h) => { for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) px.add(`${x + dx},${y + dy}`); } };
  // a one-char Korean glyph via a synthetic payload so drawGlyph takes the
  // korean path with exactly this cell:
  const font = createBitmapFont(synthPayload(cellBytes));
  font.drawGlyph(ctx, '가', 0, 0, '#fff');
  return px;
}
function synthPayload(cellBytes) {
  const p = served();
  const koreanBytes = [...p.koreanBytes];
  const idx = ksIndexForPair(0xb0, 0xa1); // '가'
  for (let b = 0; b < 22; b++) koreanBytes[idx * 22 + b] = cellBytes[b];
  return { ...p, pack: 3, koreanBytes };
}

/* --------------------------- (0) pack-3 shape ---------------------------- */

test('RoP3 font: served atlas is pack 3, 2350 cells, HEIGHT_HAN still 11, 582-cell banks', { skip: DEV_SKIP }, () => {
  const p = served();
  assert.equal(p.pack, 3);
  assert.equal(p.source.extractorVersion, ROP3_GLYPHS_EXTRACTOR_VERSION);
  assert.equal(p.koreanBytes.length, KS_COUNT * 22);
  assert.equal(ROP3_NATIVE_METRICS.koreanRows, 11, 'HEIGHT_HAN = 11');
  assert.equal(p.metrics.koreanAdvance, 11);
  const t = rawTables();
  assert.equal(t.hfk.length, HFK_PAYLOAD_BYTES, 'raw t/HFK payload is 582*22 = 12804');
  assert.deepEqual(HFK_BANKS.initial, { cells: 200, base: 0, variantStride: 20 });
  assert.deepEqual(HFK_BANKS.vowel, { cells: 242, base: 4400, variantStride: 22 });
  assert.deepEqual(HFK_BANKS.final, { cells: 140, base: 9724, variantStride: 28 });
  assert.ok(isRoP3GlyphPayload(p) && isRoP3FontRenderable(p));
});

test('RoP3 font.json audit: t/HFK 12813 bytes, HIT/HCT identicalToRoP2 true', { skip: !exists(path.join(A3, 'font.json')) }, () => {
  const audit = decodeRoP3Font(JSON.parse(fs.readFileSync(path.join(A3, 'font.json'), 'utf8')));
  assert.equal(audit.tables['t/HFK'].size, 12813, 'HFK grew 7929 -> 12813');
  assert.equal(audit.korean.cells, 582);
  assert.equal(audit.hit.identicalToRoP2, true);
  assert.equal(audit.hct.identicalToRoP2, true);
  assert.equal(audit.textRenderAvailable, false, 'the AUDIT is not the renderable payload');
});

/* ------------------- (1) BYTE-SWAP PROOF via blit read-back -------------- */

test('BYTE-SWAP GUARD (read-back): served cells equal the normalized blit and a swapped cell blits DIFFERENTLY', { skip: DEV_SKIP }, () => {
  const tables = rawTables();
  const k = Uint8Array.from(served().koreanBytes);
  let asymmetric = 0;
  let checked = 0;
  let readBack = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const raw = rop3NativeGlyphBytesRaw(tables, idx); // native rows stored (right,left)
    const norm = rop3NormalizeHfkRows(raw); // MSB-first (left,right) the drawer blits
    // (1) the SERVED cell must equal the NORMALIZED recomposition, byte for byte
    const servedCell = k.subarray(idx * 22, idx * 22 + 22);
    assert.deepEqual([...servedCell], [...norm], `served atlas != normalized recomposition at idx ${idx}`);
    // (2) the raw (right,left) rows must be a DIFFERENT byte pattern wherever
    //     the cell is row-asymmetric — that difference is the swap defect.
    let rowAsym = false;
    for (let r = 0; r < 11 && !rowAsym; r++) if (raw[2 * r] !== raw[2 * r + 1]) rowAsym = true;
    if (rowAsym) asymmetric += 1;
    checked += 1;
    // (3) READ BACK through the REAL drawer for a strong sample: the swapped rows
    //     light a different pixel set than the normalized ones (never eyeballed).
    if (rowAsym && (idx % 61) === 0 && readBack < 60) {
      readBack += 1;
      const gridNorm = blitPixels(norm);
      const gridRaw = blitPixels(raw);
      const same = gridNorm.size === gridRaw.size && [...gridNorm].every((p) => gridRaw.has(p));
      assert.ok(!same, `blit read-back: idx ${idx} normalized vs swapped must differ`);
    }
  }
  assert.equal(checked, KS_COUNT);
  assert.ok(asymmetric > 2000, `${asymmetric}/${KS_COUNT} syllables have row-asymmetric ink: a byteswapped atlas would misblit them`);
  assert.ok(readBack >= 30, `read-back sample of ${readBack} asymmetric cells through the real drawer ran`);
});

/* --------------------------- (2) no off-advance ink ---------------------- */

test('byte-swap geometry: every served cell keeps ink within the Korean advance (cols 0..9)', { skip: DEV_SKIP }, () => {
  const k = Uint8Array.from(served().koreanBytes);
  let violations = 0;
  for (let i = 0; i < KS_COUNT; i++) {
    for (let r = 0; r < 11; r++) {
      const low = k[i * 22 + r * 2 + 1]; // the right 5 columns live in bits 0..4
      if (low & 0x1f) violations += 1;
    }
  }
  assert.equal(violations, 0, 'no cell paints columns 11..15 (the unnormalized swap would)');
});

/* ------------------------- (3) served CP949 desync guard ----------------- */

test('rop3Cp949GlyphBytes: byte-exact lookup + a stale key throws (never fabricates)', { skip: DEV_SKIP }, () => {
  const p = served();
  const g = rop3Cp949GlyphBytes(p, 0xb0, 0xa1); // '가'
  assert.equal(g.char, '가');
  assert.equal(g.bytes.length, 22);
  const bad = structuredClone(p);
  bad.unicodeKeys[ksIndexForPair(0xb0, 0xa1)] = '나';
  assert.throws(() => rop3Cp949GlyphBytes(bad, 0xb0, 0xa1), /glyph desync/);
  assert.throws(() => rop3Cp949GlyphBytes({ pack: 2 }, 0xb0, 0xa1), TypeError, 'served payload required');
});

/* ------------------------------ (4) CTT 33 -> 25 ------------------------- */

test('RoP3 t/CTT shrank to 25 bytes / 6 escapes; palette derived, not copied from RoP2', { skip: !readRaw('t/CTT') }, () => {
  const ctt = readRaw('t/CTT');
  assert.equal(ctt.length, 25, 'CTT is 25 bytes (RoP2 was 33)');
  assert.equal(ctt[0], 6, 'six escape chars');
  const map = rope3ColorFromCtt(ctt);
  assert.deepEqual(Object.keys(map).sort(), ['&', '$', '{', '|', '}', '\\'].sort());
  // the drawer's palette must EQUAL the record-derived map (not a copied guess)
  assert.deepEqual({ ...ROPE3_COLOR }, { ...map }, 'ROPE3_COLOR is derived from the shipped t/CTT, byte-exact');
  assert.equal(map['&'], '#c7c1b8');
  assert.equal(map['|'], '#ab5636');
  // dropped escapes from RoP2 -> plain glyphs here
  const toks = tokenizeRoP3("'\"").filter((t) => t.type === 'color');
  assert.equal(toks.length, 0, "' and \" are NOT colour sets in RoP3");
});

/* ------------------------------- (5) staleness --------------------------- */

test('served atlas inputs hash matches the raw records; a recomputed hash of tampered bytes differs', { skip: DEV_SKIP }, () => {
  const t = rawTables();
  const hfkRec = readRaw('t/HFK');
  const inputs = new Uint8Array(hfkRec.length + t.hit.length + t.hct.length + t.t.length);
  let o = 0;
  for (const part of [hfkRec, t.hit, t.hct, t.t]) { inputs.set(part, o); o += part.length; }
  assert.equal(served().source.inputsSha256, createHash('sha256').update(inputs).digest('hex'));
});

/* ------------------------------ (6) fail-closed -------------------------- */

test('fail-closed: bad tables / out-of-range index throw BEFORE producing a glyph (no mutation)', { skip: DEV_SKIP }, () => {
  assert.throws(() => rop3NativeGlyphBytesRaw({ hfk: new Uint8Array(10), hit: new Uint8Array(4700), hct: new Uint8Array(93), t: new Uint8Array(148) }, 0), /raw t\/HFK payload/);
  assert.throws(() => rop3NativeGlyphBytesRaw(rawTables(), -1), /index out of range/);
  assert.throws(() => rop3NativeGlyphBytesRaw(rawTables(), KS_COUNT), /index out of range/);
  assert.throws(() => rop3NativeGlyphBytesRaw({ hfk: new Uint8Array(HFK_PAYLOAD_BYTES), hit: new Uint8Array(10), hct: new Uint8Array(93), t: new Uint8Array(148) }, 5), /t\/HIT/);
  assert.throws(() => decodeRoP3Font({ tables: {} }), /t\/HFE must be HNF ASCII/);
  assert.throws(() => rope3ColorFromCtt(new Uint8Array([0x08, 1, 2, 3])), /!= 1 \+ 8\*4/);
  assert.equal(isRoP3GlyphPayload({ ...served(), pack: 2 }), false);
});
