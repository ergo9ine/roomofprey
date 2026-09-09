/** RoP3 SERVED glyph-atlas oracles — independent of the extraction script.
 *
 * These read the served `public/assets3/font-glyphs.json` directly (the exact
 * artifact src/game/rop3/boot.js feeds createBitmapFont), so a stale staged
 * atlas or a rotated row byte order can never pass them. The three oracles
 * mirror tests/rop2-font-atlas.test.js, adapted to what RoP3 actually is
 * (measured, not assumed):
 *
 *  (a) GEOMETRY: all 2350 syllable cells non-empty and no ink beyond the
 *      Korean advance (columns 11..15 of any row must be 0 — the
 *      unnormalized (right,left) T10115-era rows put ink there);
 *  (b) CONTENT: the mapping layer IS shared and proven bit-for-bit:
 *      raw t/HIT and t/HCT are byte-identical to the RoP2 records (recomputed
 *      here from the raw dumps, never trusting the stamp) and the served
 *      unicodeKeys equal RoP2's served keys. The PIXELS are NOT: RoP3 ships
 *      a fully redrawn 582-cell component bank — 0/2350 syllables match the
 *      RoP1/RoP2 served bitmaps (pinned here as a measured value, mirroring
 *      how RoP2 pinned "component cell 134 differs"). The served atlas must
 *      also NOT be a stale copy of RoP2's bytes (negative control), and the
 *      RAW (unnormalized) recomposition must match nothing (the RoP2
 *      byte-swap defect guard).
 *      The reference recomposition below is written straight from the guest3
 *      disassembly (HF_Initialize @0x63a5c, HF_DrawTextAnchorH2
 *      @0x682cc..0x684f0 + blit @0x687dc) — independent of
 *      scripts/extract_rop3_font.mjs:
 *        idx  = (lead-0xb0)*94 + (trail-0xa1)
 *        j    = BE16(HIT[2*idx]); cho=HCT[(j>>10)&31];
 *             jung=HCT[31+((j>>5)&31)]; jong=HCT[62+(j&31)]
 *        banks (header-declared 0a 0b 05): initial 22*(cho+20*I[22*hf+jung])
 *             @0 (200 cells) | vowel 4400+22*(jung+22*V[row]) (242 cells)
 *             | final 9724+22*(jong+28*F[22*(cho==6||cho==17)+jung]) (140 cells)
 *        V row: 0 no-final; 1 when jong<=7 or >=28; else G4[jong-8],
 *             G4 = the statically initialised int32 table at the font GOT
 *             area 0xa0020+0xa0/+0xf0/+0x140 (three identical drawer copies) = [2,2,2,2,2,2,2,2,1,2,1,1,1,1,1,2,1,2,1,2]
 *             read from libroomofprey3.arm32; I|V|F = t/T10115 split 44/60/44
 *             by the @0x63de0/@0x63df4/@0x63e08 memcpys;
 *        glyph = OR of the three 22-byte cells, each 16-bit row stored
 *             (right,left) (@0x68848 byte0 -> x+8, @0x68880 byte1 -> x) and
 *             swapped to the RFTK (left,right) convention the drawer uses.
 *  (c) STALENESS: `source.extractorVersion` + `source.inputsSha256` over the
 *      raw t/HFK||t/HIT||t/HCT||t/T10115 records, recomputed here from the
 *      extraction dump.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  createBitmapFont, ksIndexForPair,
  KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX,
} from '../src/render/font.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R3REC = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const R2REC = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');
const A3 = path.join(ROOT, 'public', 'assets3');
const A2 = path.join(ROOT, 'public', 'assets2');
const R1FONT = path.join(ROOT, 'public', 'assets', 'font.json');
const PAYLOAD = path.join(A3, 'font-glyphs.json');
const ROP3_GLYPHS_EXTRACTOR_VERSION = 'rop3-glyphs-v2';

const readRec = (dir, idx) => {
  const pfx = String(idx).padStart(4, '0');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(`${pfx}-`));
  return f ? new Uint8Array(fs.readFileSync(path.join(dir, f))) : null;
};
const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };

/** Record indices by NAME (not hardcoded): resolved from the extraction
 *  manifest, the same way scripts/build_rop3_assets.py resolves them. */
function recByName(dirManifest, recDir, name) {
  const man = JSON.parse(fs.readFileSync(dirManifest, 'utf8'));
  const r = man.records.find((x) => x.name === name);
  return r ? readRec(recDir, r.index) : null;
}

const have3 = exists(path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json'))
  && !!recByName(path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json'), R3REC, 't/HFK');
const have2 = exists(R2REC) && !!readRec(R2REC, 1098) && !!readRec(R2REC, 1100);
const PAYLOAD_STAGED = exists(PAYLOAD);
const PACK_EXPECTED = exists(path.join(ROOT, '.analysis', 'rop3', 'assets'));
function assertPackStaged() {
  assert.ok(PAYLOAD_STAGED,
    'public/assets3/font-glyphs.json is missing although this environment declares the RoP3 pack should exist '
    + '(.analysis/rop3/assets source corpus present). Silently skipping the served-atlas oracles is forbidden: '
    + 'run scripts/stage-rop3-pack.mjs (exit 2 = missing source corpus, 0 = staged) and re-run.');
}
const DEV_SKIP = !have3 || (!PACK_EXPECTED && !PAYLOAD_STAGED);
const HAVE_ROP2 = have2; // the (b) cross-pack anchors need the RoP2 dumps too

const payload = () => JSON.parse(fs.readFileSync(PAYLOAD, 'utf8'));
const stripHnf = (bytes) => bytes.subarray(bytes[3] === 0x00 ? 9 : 6);
const swapRows = (cell) => {
  const out = new Uint8Array(cell.length);
  for (let i = 0; i < cell.length; i += 2) { out[i] = cell[i + 1]; out[i + 1] = cell[i]; }
  return out;
};
const G4 = [2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2];
// G4 is read from the guest itself where present (the PanicR / Item / AnchorH2
// drawers each index their own copy: ldr r0,[r2,#0xa0|#0xf0|#0x140] off
// GOT 0xa6900 + 0xffff9720 = 0xa0020).
test('G4 equals all three drawer copies in guest3.arm32 (0xa00c0 / 0xa0110 / 0xa0160)', (t) => {
  const bin = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
  if (!exists(bin)) return t.skip('guest3.arm32 not present');
  const b = fs.readFileSync(bin);
  for (const base of [0xa00c0, 0xa0110, 0xa0160]) {
    assert.deepEqual(Array.from({ length: 20 }, (_, k) => b.readInt32LE(base + 4 * k)), G4, `G4 copy @0x${base.toString(16)}`);
  }
  assert.equal(b.readUInt32LE(0x66dc8), 0xe59200a0, 'ldr r0,[r2,#0xa0] @0x66dc8 (PanicR drawer)');
  assert.equal(b.readUInt32LE(0x68390), 0xe5920140, 'ldr r0,[r2,#0x140] @0x68390 (HF_DrawTextAnchorH2)');
});

/** Independent reference composition (from the disassembly header of this
 *  file). Returns {normalized, raw} 22-byte cells. */
function referenceGlyph(tables, idx) {
  const { hfk, hit, hct, t } = tables;
  const I = t.subarray(0, 44); const V = t.subarray(44, 104); const F = t.subarray(104, 148);
  const j = (hit[2 * idx] << 8) | hit[2 * idx + 1];
  const cho = hct[(j >> 10) & 31];
  const jung = hct[31 + ((j >> 5) & 31)];
  const jong = hct[62 + (j & 31)];
  const hf = jong ? 1 : 0;
  const ii = I[22 * hf + jung];
  const vi = !hf ? V[cho] : (jong >= 28 || jong <= 7) ? V[20 + cho] : V[20 * G4[jong - 8] + cho];
  const fi = F[22 * ((cho === 6 || cho === 17) ? 1 : 0) + jung];
  const ini = hfk.subarray(22 * (cho + 20 * ii), 22 * (cho + 20 * ii) + 22);
  const vow = jung ? hfk.subarray(4400 + 22 * (jung + 22 * vi), 4400 + 22 * (jung + 22 * vi) + 22) : new Uint8Array(22);
  const fin = hf ? hfk.subarray(9724 + 22 * (jong + 28 * fi), 9724 + 22 * (jong + 28 * fi) + 22) : new Uint8Array(22);
  const out = new Uint8Array(22);
  for (let b = 0; b < 22; b++) out[b] = ini[b] | vow[b] | fin[b];
  return { normalized: swapRows(out), raw: out };
}

function rawTables() {
  const man3 = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
  return {
    hfk: stripHnf(recByName(man3, R3REC, 't/HFK')),
    hfkRecord: recByName(man3, R3REC, 't/HFK'),
    hit: recByName(man3, R3REC, 't/HIT'),
    hct: recByName(man3, R3REC, 't/HCT'),
    t: recByName(man3, R3REC, 't/T10115'),
  };
}

/* ------------------------------ (a) geometry ----------------------------- */

test('rop3 served atlas geometry: 2350 syllable cells, non-empty, no ink beyond column 10', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.pack, 3, 'served atlas is pack 3');
  assert.equal(p.asciiBytes.length, 1045);
  assert.ok(Array.isArray(p.unicodeKeys) && p.unicodeKeys.length === KS_COUNT);
  const k = Uint8Array.from(p.koreanBytes);
  assert.equal(k.length, KS_COUNT * 22);
  let empty = 0;
  let inkBeyondAdvance = 0;
  const badIdx = [];
  for (let i = 0; i < KS_COUNT; i++) {
    let hasInk = false;
    for (let r = 0; r < 11; r++) {
      const hi = k[i * 22 + r * 2];
      const lo = k[i * 22 + r * 2 + 1];
      if ((hi | lo) !== 0) hasInk = true;
      if (lo & 0x1f) { inkBeyondAdvance++; badIdx.push(p.unicodeKeys[i]); break; }
    }
    if (!hasInk) empty++;
  }
  assert.equal(empty, 0, 'every syllable cell carries ink');
  assert.equal(inkBeyondAdvance, 0, `no cell has ink in columns 11..15 (offenders: ${badIdx.slice(0, 8).join(' ')})`);
});

/* ------------------------------- (b) content ----------------------------- */

test('rop3 served atlas content: mapping layer equals RoP2 (HIT/HCT bytes + 2350 keys), pixels are the measured redraw', { skip: DEV_SKIP || !HAVE_ROP2 }, () => {
  assertPackStaged();
  const p = payload();
  // Recomputed from the RAW dumps, never trusting the staged stamp:
  const raw3 = rawTables();
  const hit2 = readRec(R2REC, 1101);
  const hct2 = readRec(R2REC, 1098);
  assert.deepEqual([...raw3.hit], [...hit2], 't/HIT is byte-identical to the RoP2 record (CP949->Johab mapping shared)');
  assert.deepEqual([...raw3.hct], [...hct2], 't/HCT is byte-identical to the RoP2 record (composition head shared)');
  // Shared mapping -> shared keys, bit-for-bit against the RoP2 SERVED file.
  const a2 = JSON.parse(fs.readFileSync(path.join(A2, 'font-glyphs.json'), 'utf8'));
  assert.deepEqual(p.unicodeKeys, a2.unicodeKeys, '2350 codepoint keys identical to the RoP2 atlas');
  // The pixels: measured and pinned — RoP3's component set is a full redraw.
  const k3 = Uint8Array.from(p.koreanBytes);
  const k2 = Uint8Array.from(a2.koreanBytes);
  let same = 0;
  for (let i = 0; i < KS_COUNT; i++) {
    let eq = true;
    for (let b = 0; b < 22; b++) if (k3[i * 22 + b] !== k2[i * 22 + b]) { eq = false; break; }
    if (eq) same += 1;
  }
  assert.equal(same, 0, 'measured: 0/2350 syllables equal the RoP2 served bitmaps (redrawn HFK generation)');
  // The RoP1 served atlas: the redraw guard must hold there too.
  const a1 = JSON.parse(fs.readFileSync(R1FONT, 'utf8'));
  assert.deepEqual(p.unicodeKeys, a1.unicodeKeys, 'keys also match the RoP1 atlas slot-for-slot');
});

test('rop3 served atlas content: disassembly reference recomposition matches every cell; raw (unrotated-fix) rows match none', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const tables = rawTables();
  const served = Uint8Array.from(payload().koreanBytes);
  let mismatch = 0;
  let rawMatches = 0;
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
    const idx = ksIndexForPair(lead, trail);
    const ref = referenceGlyph(tables, idx);
    let eq = true; let eqRaw = true;
    for (let b = 0; b < 22; b++) {
      const s = served[idx * 22 + b];
      if (s !== ref.normalized[b]) eq = false;
      if (s !== ref.raw[b]) eqRaw = false;
    }
    if (!eq) mismatch++;
    if (eqRaw) rawMatches++;
  }
  assert.equal(mismatch, 0, 'every served syllable cell equals the independent disassembly recomposition');
  assert.equal(rawMatches, 0, 'negative control: the unnormalized (pre-swap) composition matches NO served cell');
});

/* ------------------------------ (c) staleness ---------------------------- */

test('rop3 served atlas staleness: extractor version + inputs hash match the raw records', { skip: DEV_SKIP }, () => {
  assertPackStaged();
  const p = payload();
  const tables = rawTables();
  assert.equal(p.source?.extractorVersion, ROP3_GLYPHS_EXTRACTOR_VERSION, 'extractor version stamped');
  const inputs = new Uint8Array(tables.hfkRecord.length + tables.hit.length + tables.hct.length + tables.t.length);
  let o = 0;
  for (const r of [tables.hfkRecord, tables.hit, tables.hct, tables.t]) { inputs.set(r, o); o += r.length; }
  assert.equal(p.source?.inputsSha256, createHash('sha256').update(inputs).digest('hex'),
    'inputsSha256 matches the raw t/HFK||t/HIT||t/HCT||t/T10115 records (stale staged atlas fails here)');
  assert.equal(p.source?.geometry?.banks?.vowel?.base, 4400, 'bank geometry stamped (10x20|11x22|5x28)');
  // And the atlas must be consumable by the shared drawer with real glyphs.
  const font = createBitmapFont(p);
  assert.equal(font.glyphForChar('가').kind, 'korean');
  assert.ok(font.glyphForChar('감').bytes.some((b) => b !== 0));
});
