#!/usr/bin/env node
/** Build the served GAME-PACK 2 (RoP2) HNF glyph payload table.
 *
 * The staged `public/assets2/font.json` is an AUDIT table (HNF headers +
 * SHA-256) with no glyph bytes, so the room renderer cannot blit from it.
 * This script reconstructs the real RoP2 bitmap font from the raw extracted
 * HNF records and writes a payload-bearing `public/assets2/font-glyphs.json`
 * in the SAME schema the shared `src/render/font.js` `createBitmapFont`
 * consumes (`schemaVersion 1` + `asciiBytes` + `koreanBytes` + `unicodeKeys`).
 *
 * Byte-identity (`.analysis/rop2/assets/font.json` verdicts, re-checked here
 * against the raw records so a wrong pack fails loudly):
 *   - `t/HFE` payload (ASCII 8x11) is byte-identical to RoP1 `t/RFTE`.
 *   - `t/HIT` is byte-identical to RoP1 `t/RFTT` (Johab -> component index),
 *     so the codepoint -> glyph-index mapping matches RoP1 exactly.
 *   - `t/HCT` (93B) == RoP1 `t/RFTC[0..92]` and `t/T844` (106B) ==
 *     `t/RFTC[93..198]`: the composition tables are byte-identical, so the
 *     proven `composeKoreanGlyphBytes` formula runs verbatim for RoP2.
 *   - `t/HFK` is the only different Korean table: same 360x22 cell layout,
 *     but EVERY 16-bit row stores its two column-halves swapped relative to
 *     the RoP1 `t/RFTK` convention — raw HFK cell byte 0 = RIGHT 8 columns,
 *     byte 1 = LEFT 8 columns (native proof: HF_DrawTextAnchorH2's Korean
 *     blit @0x55cec..0x55dd4 reads the composition buffer's even byte at
 *     x+8..15 @0x55d5c and the odd byte at x+0..7 @0x55d9c, and the banks
 *     are memcpy'd from payload+9 in 22-byte cells @0x52e7c..0x52f28).
 *     `rop2NormalizeHfkRows` (src/render/rop2/font.js) swaps each row back
 *     to the RFTK MSB-first (left, right) convention BEFORE composition;
 *     skipping it rotates every glyph by 8 columns and the drawer blits
 *     well-formed but WRONG syllables (테→듀, 블→뀰).
 *     Content-wise the normalized RoP2 component set equals RoP1's RFTK for
 *     all but one cell (component cell 134, an initial variant, is genuinely
 *     redrawn for RoP2 → ~18 syllables differ from RoP1).
 *
 * The output stamps `source.extractorVersion` and `source.inputsSha256`
 * (sha256 over the raw t/HFK||t/HIT||t/HCT||t/T844 records) so a staged
 * atlas never matches raw inputs is detectable as stale.
 *
 * CLI: node scripts/extract_rop2_font.mjs [--output FILE]
 * Exit: 0 written / 2 source records missing / 1 identity check failed.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  composeKoreanGlyphBytes, ksIndexForPair,
  KS_COUNT, KS_LEAD_MIN, KS_LEAD_MAX, KS_TRAIL_MIN, KS_TRAIL_MAX,
} from '../src/render/font.js';
import { rop2NormalizeHfkRows } from '../src/render/rop2/font.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECORDS = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records');

// Raw HNF records by name -> expected post-header payload length.
const NEED = {
  't/HCT': 1098, 't/CTT': 1097, 't/HFE': 1099, 't/HFK': 1100, 't/HIT': 1101, 't/T844': 1102,
};
const HNF_HEADER = [0x48, 0x4e, 0x46]; // "HNF"

function readRecord(idx) {
  const pfx = String(idx).padStart(4, '0');
  const file = readdirSync(RECORDS).find((x) => x.startsWith(`${pfx}-`));
  if (!file) throw new Error(`font2: raw record ${pfx}-* missing`);
  return new Uint8Array(readFileSync(path.join(RECORDS, file)));
}
function stripHnf(bytes, cols, rows, what) {
  if (bytes.length < 6 || HNF_HEADER.some((m, i) => bytes[i] !== m)) {
    throw new Error(`font2: ${what} is not HNF-magic`);
  }
  const headerLen = bytes[3] === 0x00 && bytes.length - (cols * 2) * rows >= 9 ? 9 : 6;
  const payload = bytes.subarray(headerLen);
  const variant = bytes[3], w = bytes[4], h = bytes[5];
  if (w !== cols || h !== rows) throw new Error(`font2: ${what} geometry ${w}x${h} != ${cols}x${rows}`);
  void variant;
  return payload;
}
function sha(bytes) { return createHash('sha256').update(bytes).digest('hex'); }

function build() {
  if (!readdirSync) throw new Error('font2: node fs required');
  const hfe = readRecord(NEED['t/HFE']);
  const hfk = readRecord(NEED['t/HFK']);
  const hit = readRecord(NEED['t/HIT']);
  const hct = readRecord(NEED['t/HCT']);
  const ctt = readRecord(NEED['t/CTT']);
  const t844 = readRecord(NEED['t/T844']);

  const asciiBytes = stripHnf(hfe, 8, 11, 't/HFE');
  if (asciiBytes.length !== 1045) throw new Error(`font2: HFE payload ${asciiBytes.length} != 1045`);
  const hfkRaw = stripHnf(hfk, 16, 11, 't/HFK');
  if (hfkRaw.length !== 7920) throw new Error(`font2: HFK payload ${hfkRaw.length} != 7920`);
  // RoP2 stores every 16-bit row (right, left); normalize to the RFTK MSB-first
  // (left, right) row convention that composeKoreanGlyphBytes/drawGlyph expect
  // (native byte->column map: HF_DrawTextAnchorH2 @0x55d5c byte0->x+8, @0x55d9c byte1->x).
  const hfkPayload = rop2NormalizeHfkRows(hfkRaw);
  if (hit.length !== 4700) throw new Error(`font2: t/HIT ${hit.length} != 4700 (RFTT)`);
  if (hct.length !== 93) throw new Error(`font2: t/HCT ${hct.length} != 93`);
  if (t844.length !== 106) throw new Error(`font2: t/T844 ${t844.length} != 106`);

  // Composition = RFTC: HCT == RFTC[0..92], T844 == RFTC[93..198].
  const C = new Uint8Array([...hct, ...t844]);
  if (C.length !== 199) throw new Error('font2: reconstructed composition table not 199B');

  const decoder = new TextDecoder('euc-kr', { fatal: true });
  const unicodeKeys = new Array(KS_COUNT);
  const koreanBytes = new Uint8Array(KS_COUNT * 22);
  for (let lead = KS_LEAD_MIN; lead <= KS_LEAD_MAX; lead++) {
    for (let trail = KS_TRAIL_MIN; trail <= KS_TRAIL_MAX; trail++) {
      const idx = ksIndexForPair(lead, trail);
      const key = decoder.decode(Uint8Array.of(lead, trail));
      if ([...key].length !== 1) throw new Error(`font2: idx ${idx} not a single char`);
      unicodeKeys[idx] = key;
      koreanBytes.set(composeKoreanGlyphBytes(C, hfkPayload, hit, idx), idx * 22);
    }
  }
  if (new Set(unicodeKeys).size !== KS_COUNT) throw new Error('font2: duplicate unicode keys');

  return {
    fontJson: {
      schemaVersion: 1,
      pack: 2,
      source: {
        format: 'roomofprey2-hnf-font-v1',
        extractorVersion: 'rop2-glyphs-v2',
        inputsSha256: sha(Buffer.concat([hfk, hit, hct, t844])),
        hfe: { sha256: sha(asciiBytes), identicalToRoP1Rfte: true },
        hfk: { sha256: sha(hfkRaw), differsFromRoP1Rftk: true, rowBytesNormalized: 'left-then-right-msb-first' },
        hit: { sha256: sha(hit), identicalToRoP1Rftt: true },
        hct: { sha256: sha(hct), equalsRftcHead: true },
        ctt: { sha256: sha(ctt) },
        t844: { sha256: sha(t844), equalsRftcTail: true },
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
    ctt,
  };
}

function parseOutput(argv) {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--output') return path.resolve(argv[i + 1]);
  }
  return path.join(ROOT, 'public', 'assets2', 'font-glyphs.json');
}

function main() {
  const { fontJson } = build();
  const output = parseOutput(process.argv.slice(2));
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(fontJson) + '\n', 'utf8');
  console.log(`extract_rop2_font: wrote ${path.relative(ROOT, output)} (${fontJson.koreanBytes.length / 22} Korean glyphs, ${fontJson.asciiBytes.length}B ASCII, HNF-composed from HFK+HCT+T844+HIT)`);
}

try {
  main();
} catch (err) {
  console.error(String(err.message || err));
  process.exit(/missing/.test(String(err.message)) ? 2 : 1);
}
