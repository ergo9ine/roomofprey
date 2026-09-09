#!/usr/bin/env node
/** Build the served GAME-PACK 3 (RoP3 / 검은방 3) HNF glyph payload table.
 *
 * Sibling of scripts/extract_rop2_font.mjs, same output schema (so the shared
 * `createBitmapFont` consumes both), rebuilt on RoP3's native evidence:
 *
 *  - The RoP3 HNF header geometry (HF_Initialize @0x63a5c) is PARAMETRIC: the
 *    9-byte t/HFK header `48 4e 46 00 10 0b 0a 0b 05` declares the component
 *    banks as 10x20 initial (4400B) | 11x22 vowel (5324B) | 5x28 final
 *    (3080B) = 582 cells x 22 = 12804 = the exact post-header payload (the
 *    RoP2 constants 8/4/4 -> 160/88/112 cells were a degenerate case of the
 *    same loader).
 *  - The composition fetch (HF_DrawTextAnchorH2 @0x67d78, block
 *    @0x682cc..0x684f0) keeps the RoP2 SHAPE —
 *      idx=(lead-0xb0)*94+(trail-0xa1); j=BE16(HIT[2*idx]);
 *      cho=C[(j>>10)&31]; jung=C[31+((j>>5)&31)]; jong=C[62+(j&31)];
 *      OR of three 22-byte cells at
 *        initial 22*(cho + 20*I[22*hasFinal + jung])
 *        vowel    4400 + 22*(jung + 22*V[row])   row: no-final 0; jong<=7 or
 *                 >=28 -> 1; else G4[jong-8] (20-entry int32 table at the
 *                 GOT-0x68e0 area +0xa0/+0xf0/+0x140 = 0xa00c0/0xa0110/0xa0160,
 *                 read statically from guest3.arm32: [2,1,2,2,2,2,2,2,2,1,2,1,1,1,1,1,
 *                 2,1,2,1])
 *        final    9724 + 22*(jong + 28*F[22*(cho==6||cho==0x11) + jung])
 *    with C = the 93-byte t/HCT head, and the former single 199B table now
 *    split by t/T10115(148B) into I=[0..43] | V=[44..103] | F=[104..147]
 *    (three separate memcpys @0x63de0/@0x63df4/@0x63e08, sizes 0x2c/0x3c/0x2c).
 *  - t/HFK rows keep RoP2's (right,left) byte order per 16-bit row
 *    (@0x68848 byte0 -> x+8..15, @0x68880 byte1 -> x+0..7): the SAME
 *    `rop2NormalizeHfkRows` swap (imported from src/render/rop2/font.js) puts
 *    cells into the RFTK MSB-first (left,right) convention the shared
 *    `createBitmapFont` draws. Skipping it is exactly the RoP2 byte-swap
 *    lesson: well-formed but WRONG syllables.
 *  - CONTENT is NOT shared: every component cell is redrawn vs RoP2
 *    (0/2350 syllables match the RoP1/RoP2 served bitmaps; 344/360 RoP2 cells
 *    are absent from the 582-cell bank). The HIT/HCT byte-identity proves the
 *    code MAPPING is shared, not the pixels — tests/rop3-font-atlas.test.js
 *    pins that measured rate instead of RoP2's shared-glyph equality.
 *
 * Output stamps `source.extractorVersion` + `source.inputsSha256` (over the
 * raw t/HFK||t/HIT||t/HCT||t/T10115 records) so a staged atlas that never
 * matches raw inputs is detectable as stale (same guard as RoP2).
 *
 * CLI: node scripts/extract_rop3_font.mjs [--output FILE]
 * Exit: 0 written / 2 source records missing / 1 identity check failed.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ksIndexForPair, KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX,
  RFTT_LENGTH,
} from '../src/render/font.js';
import { rop2NormalizeHfkRows } from '../src/render/rop2/font.js';

export const ROP3_GLYPHS_EXTRACTOR_VERSION = 'rop3-glyphs-v2';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECORDS = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records');
const MANIFEST = path.join(ROOT, '.analysis', 'rop3', 'assets', 'manifest.json');
const HNF_MAGIC = [0x48, 0x4e, 0x46]; // "HNF"

/** Native RoP3 bank geometry (HF_Initialize @0x63a5c, header-declared). */
const BANKS = {
  initial: { base: 0, cells: 200, variantStride: 20, cellBytes: 22 },
  vowel: { base: 4400, cells: 242, variantStride: 22, cellBytes: 22 },
  final: { base: 9724, cells: 140, variantStride: 28, cellBytes: 22 },
};

function readRecord(name, manifest) {
  const rec = manifest.records.find((r) => r.name === name);
  if (!rec) throw new Error(`font3: manifest record ${name} missing (extraction dump not run?)`);
  const prefix = String(rec.index).padStart(4, '0');
  const file = readdirSync(RECORDS).find((x) => x.startsWith(`${prefix}-`));
  if (!file) throw new Error(`font3: raw record ${prefix}-* for ${name} missing`);
  return new Uint8Array(readFileSync(path.join(RECORDS, file)));
}

function stripHnf(bytes, cols, rows, what) {
  if (bytes.length < 6 || HNF_MAGIC.some((m, i) => bytes[i] !== m)) {
    throw new Error(`font3: ${what} is not HNF-magic`);
  }
  const headerLen = bytes[3] === 0x00 ? 9 : 6;
  if (bytes.length < headerLen) throw new Error(`font3: ${what} shorter than its header`);
  const payload = bytes.subarray(headerLen);
  if (bytes[4] !== cols || bytes[5] !== rows) {
    throw new Error(`font3: ${what} geometry ${bytes[4]}x${bytes[5]} != ${cols}x${rows}`);
  }
  return payload;
}
function sha(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** One 22-byte composed cell, RAW bank bytes (right,left rows), from the
 *  @0x682cc..0x684f0 fetch. Pure; out-of-range addresses throw. */
export function rop3NativeGlyphBytes(tables, idx) {
  const { c, hit, t } = tables;
  if (!(c instanceof Uint8Array) || c.length !== 93) throw new RangeError('font3: tables.c must be the 93B t/HCT');
  if (!(hit instanceof Uint8Array) || hit.length !== RFTT_LENGTH) throw new RangeError('font3: tables.hit must be the 4700B t/HIT');
  if (!(t instanceof Uint8Array) || t.length !== 148) throw new RangeError('font3: tables.t must be the 148B t/T10115');
  const I = t.subarray(0, 44); const V = t.subarray(44, 104); const F = t.subarray(104, 148);
  const j = (hit[2 * idx] << 8) | hit[2 * idx + 1];
  const cho = c[(j >> 10) & 31];
  const jung = c[31 + ((j >> 5) & 31)];
  const jong = c[62 + (j & 31)];
  const hasFinal = jong ? 1 : 0;
  const ii = I[22 * hasFinal + jung];
  const vi = !hasFinal ? V[cho]
    : (jong >= 28 || jong <= 7) ? V[20 + cho]
      : V[20 * rop3FinalVowelRow(tables, jong) + cho];
  const fi = F[22 * ((cho === 6 || cho === 17) ? 1 : 0) + jung];
  const ini = tables.hfk.subarray(BANKS.initial.base + BANKS.initial.cellBytes * (cho + 20 * ii),
    BANKS.initial.base + BANKS.initial.cellBytes * (cho + 20 * ii) + 22);
  const vow = jung ? tables.hfk.subarray(BANKS.vowel.base + 22 * (jung + 22 * vi),
    BANKS.vowel.base + 22 * (jung + 22 * vi) + 22) : new Uint8Array(22);
  const fin = hasFinal ? tables.hfk.subarray(BANKS.final.base + 22 * (jong + 28 * fi),
    BANKS.final.base + 22 * (jong + 28 * fi) + 22) : new Uint8Array(22);
  if (ini.length !== 22 || vow.length !== 22 || fin.length !== 22) {
    throw new RangeError(`font3: cell out of range at idx ${idx}`);
  }
  const out = new Uint8Array(22);
  for (let b = 0; b < 22; b++) out[b] = ini[b] | vow[b] | fin[b];
  return out;
}

function rop3FinalVowelRow(tables, jong) {
  const g4 = tables.g4 || ROP3_G4;
  return g4[jong - 8];
}

/** The statically-initialised font-struct table at GOT-area+0x140
 *  (guest3.arm32 0xa00c0 / 0xa0110 / 0xa0160 — the three drawers' identical
 *  copies, read as int32 words for jong-8 = 0..19; the former 0xa0154 read
 *  was 12 bytes early). */
export const ROP3_G4 = Object.freeze([2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2]);

function build() {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const hfe = readRecord('t/HFE', manifest);
  const hfk = readRecord('t/HFK', manifest);
  const hit = readRecord('t/HIT', manifest);
  const hct = readRecord('t/HCT', manifest);
  const t10115 = readRecord('t/T10115', manifest);

  const asciiBytes = stripHnf(hfe, 8, 11, 't/HFE');
  if (asciiBytes.length !== 1045) throw new Error(`font3: HFE payload ${asciiBytes.length} != 1045`);
  const hfkRaw = stripHnf(hfk, 16, 11, 't/HFK');
  if (hfkRaw.length !== 12804) throw new Error(`font3: HFK payload ${hfkRaw.length} != 582*22`);
  if (hit.length !== RFTT_LENGTH) throw new Error(`font3: t/HIT ${hit.length} != ${RFTT_LENGTH}`);
  if (hct.length !== 93) throw new Error(`font3: t/HCT ${hct.length} != 93`);
  if (t10115.length !== 148) throw new Error(`font3: t/T10115 ${t10115.length} != 148`);
  // Banks must tile the payload exactly (10x20 | 11x22 | 5x28 cells x 22).
  if (BANKS.vowel.base !== 4400 || BANKS.final.base !== 9724
    || BANKS.final.base + 140 * 22 !== hfkRaw.length) {
    throw new Error('font3: bank geometry inconsistent with the payload');
  }

  const tables = { c: hct, hit, t: t10115, hfk: hfkRaw, g4: ROP3_G4 };
  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const unicodeKeys = new Array(KS_COUNT);
  const koreanBytes = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) {
    for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
      const idx = ksIndexForPair(lead, trail);
      const key = decoder.decode(Uint8Array.of(lead, trail));
      if ([...key].length !== 1) throw new Error(`font3: idx ${idx} not a single char`);
      unicodeKeys[idx] = key;
      koreanBytes.set(rop2NormalizeHfkRows(rop3NativeGlyphBytes(tables, idx)), idx * 22);
    }
  }
  if (new Set(unicodeKeys).size !== KS_COUNT) throw new Error('font3: duplicate unicode keys');

  return {
    fontJson: {
      schemaVersion: 1,
      pack: 3,
      source: {
        format: 'roomofprey3-hnf-font-v1',
        extractorVersion: ROP3_GLYPHS_EXTRACTOR_VERSION,
        inputsSha256: sha(concat(hfk, hit, hct, t10115)),
        hfe: { sha256: sha(asciiBytes), differsFromRoP1Rfte: true, differsFromRoP2Hfe: true },
        hfk: {
          sha256: sha(hfkRaw),
          cells: hfkRaw.length / 22,
          rowBytesNormalized: 'left-then-right-msb-first',
          redrawnVsRoP2: true,
        },
        hit: { sha256: sha(hit), identicalToRoP2: true },
        hct: { sha256: sha(hct), identicalToRoP2: true },
        t10115: { sha256: sha(t10115), role: 'I[0..43] initialIdx | V[44..103] vowelIdx | F[104..147] finalIdx' },
        geometry: {
          banks: BANKS,
          initialCells: 200, vowelCells: 242, finalCells: 140,
          headerBytes: [...hfk.subarray(0, 9)],
          finalVowelRowG4: [...ROP3_G4],
        },
      },
      metrics: {
        koreanAdvance: 11, koreanRows: 11, koreanCols: 16,
        asciiAdvance: 7, asciiRows: 11, asciiCols: 8, asciiBaselineShift: 2,
        lineHeight: 15, dialogueWidth: 218, dialogueMaxLines: 3,
        glyphCount: KS_COUNT, asciiCount: 95,
      },
      asciiBytes: [...asciiBytes],
      koreanBytes: [...koreanBytes],
      unicodeKeys,
    },
  };
}

function parseOutput(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--output') return path.resolve(argv[i + 1]);
  }
  return path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
}

function main() {
  const { fontJson } = build();
  const output = parseOutput(process.argv.slice(2));
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(fontJson) + '\n', 'utf8');
  console.log(`extract_rop3_font: wrote ${path.relative(ROOT, output)} (${fontJson.koreanBytes.length / 22} Korean glyphs, ${fontJson.asciiBytes.length}B ASCII, HNF-composed from HFK 582-cell banks + HCT + T10115[I|V|F] + HIT)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    main();
  } catch (err) {
    console.error(String(err.message || err));
    process.exit(/missing/.test(String(err.message)) ? 2 : 1);
  }
}
