// @ts-check
/* GAME-PACK 3 (RoP3) HNF font-pack decoder + native CP949 glyph mapping.
 *
 *  Fork of src/render/rop2/font.js — REUSABLE AS-IS for every RoP3 shell string
 *  (RoP3 keeps the same HNF container + the shared `createBitmapFont` and the
 *  same 22-byte MSB-first RFTK cell convention). The only RoP3-specific facts
 *  are the atlas geometry and the composition tail:
 *   - t/HFE (ASCII) and t/HFK (Korean) keep the 8x11 / 16x11 HNF geometry and
 *     HEIGHT_HAN = 11 (the Korean row/advance count is still 11).
 *   - t/HIT (CP949->packed-Johab index, 4700 B) and t/HCT (93 B composition
 *     head) are BYTE-IDENTICAL to RoP2 (verified by SHA-256 in this job's
 *     report) — so the CODE MAPPING is shared, unchanged from RoP2.
 *   - t/HFK GREW: 7929 -> 12813 B. RoP3's header `48 4e 46 00 10 0b 0a 0b 05`
 *     declares a PARAMETRIC component geometry: 10x20 initial | 11x22 vowel |
 *     5x28 final = 200 + 242 + 140 = 582 cells of 22 B = 12804 B payload (the
 *     RoP2 constants 160/88/112 were a degenerate case of the same loader).
 *   - The composition TAIL moved: RoP2's single 199 B RFTC-style table is
 *     replaced by t/T10115 (148 B) split by the @0x63de0/@0x63df4/@0x63e08
 *     memcpys into I=[0..43] (initialIdx) | V=[44..103] (vowelIdx) |
 *     F=[104..147] (finalIdx). t/CTT shrank 33 -> 25 (six escape chars).
 *
 *  The native glyph fetch (HF_DrawTextAnchorH2 @0x67d78, block
 *  @0x682cc..0x684f0 — reproduced independently by
 *  tests/rop3-font-atlas.test.js and this job's rop3NativeGlyphBytes):
 *    idx   = (lead-0xb0)*94 + (trail-0xa1)
 *    j     = BE16(HIT[2*idx])
 *    cho   = HCT[(j>>10)&31]; jung = HCT[31+((j>>5)&31)]; jong = HCT[62+(j&31)]
 *    hasF  = jong != 0
 *    ii    = I[22*hasF + jung]                       -> initial  22*(cho + 20*ii)
 *    vi    = no-final: V[cho] | jong<=7|>=28: V[20+cho] | else V[20*G4[jong-8]+cho]
 *                                                  -> vowel    4400 + 22*(jung + 22*vi)
 *    fi    = F[22*(cho==6||cho==0x11) + jung]       -> final    9724 + 22*(jong + 28*fi)
 *    glyph = OR of the three 22-byte cells (jung==0 -> no vowel, !hasF -> no final)
 *  with G4 = the statically initialised int32 row table [2,2,2,2,2,2,2,2,1,
 *  2,1,1,1,1,1,2,1,2,1,2].
 *
 *  ROW BYTE ORDER: like RoP2, raw t/HFK rows store each 16-bit row as
 *  (right,left) halves (HF_DrawTextAnchorH2 @0x68848 byte0 -> x+8..15,
 *  @0x68880 byte1 -> x+0..7). The shared `createBitmapFont` blits MSB-first
 *  (left,right), so the served payload (scripts/extract_rop3_font.mjs) feeds
 *  every composed cell through `rop3NormalizeHfkRows` (this file) — the same
 *  row-pair swap RoP2 needed. Skipping it is the byte-swap defect: well-formed
 *  syllables rotated 8 columns. tests/rop3-font.test.js PROVES the RoP3 served
 *  atlas is not swapped by blitting the cell back through the real drawer and
 *  comparing to the disassembly recomposition (a swapped atlas fails).
 *
 *  CONTENT is NOT shared with RoP1/RoP2: every Korean component cell is redrawn
 *  (0/2350 syllables match the RoP1/RoP2 served bitmaps — measured). HIT/HCT
 *  identity proves the mapping, not the pixels. The font.json audit stays the
 *  header+SHA record; renderability lives in font-glyphs.json (pack 3).
 */
import { ksIndexForPair, KS_COUNT, RFTT_LENGTH } from '../../../../platform/classic/font.js';
import {
  HFK_CELL_BYTES,
  cp949PayloadGlyphBytes,
  decodeHnfHeader,
  isHnfFontRenderable,
  isHnfGlyphPayload,
  normalizeHfkRows,
  parseHnfAuditTables,
} from '../../../../platform/primitives/hnf-font.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

export { HFK_CELL_BYTES, decodeHnfHeader };

/** OOB Hangul '쫒' (U+CCAC, CP949 a6 69) — idx=(0xa6-0xb0)*94+(0x69-0xa1)=-996.
 *  ROP3-B31 authentic 22-byte bitmap (16x11, raw t/HFK composition). */
export const ROP3_OOB_JJOCH_LEAD = 0xa6;
export const ROP3_OOB_JJOCH_TRAIL = 0x69;
export const ROP3_OOB_JJOCH_CHAR = '쫒';
export const ROP3_OOB_JJOCH_IDX = -996;
export const ROP3_OOB_JJOCH_BYTES_RAW = Object.freeze([
  0x7f, 0x80, 0x12, 0x00, 0x6d, 0x80, 0x04, 0x00, 0xff, 0xc0, 0x00, 0x00,
  0x00, 0x00, 0x7f, 0x80, 0x04, 0x00, 0x1a, 0x00, 0x61, 0x80,
]);

/** RoP3 component bank geometry inside the 12804-byte t/HFK payload (Pack 3 FF-07 582 cells). */
export const HFK_BANKS = Object.freeze({
  initial: { cells: 200, base: 0, variantStride: 20 },
  vowel: { cells: 242, base: 4400, variantStride: 22 },
  final: { cells: 140, base: 9724, variantStride: 28 },
});

/* Final-vowel row LUT (the int32 row table at the font-struct GOT area
 *  GOT 0xa6900 + 0xffff9720 = 0xa0020, +0xa0 / +0xf0 / +0x140 for the three drawers
 *  — 0xa00c0 (PanicR @0x66dc8), 0xa0110 (Item @0x67674), 0xa0160 (AnchorH2
 *  @0x68390), three identical copies). Indexed by (jong - 8), 0..19. The
 *  former 0xa0154 read was 12 bytes early and mis-composed 61 syllables
 *  (룸 붙 흙 ...) — proven by tests/rop3-parity-dialogue.test.js. */
export const ROP3_G4 = Object.freeze([2, 2, 2, 2, 2, 2, 2, 2, 1, 2, 1, 1, 1, 1, 1, 2, 1, 2, 1, 2]);

/** t/HFK payload length after the 9-byte header (582 cells x 22). */
export const HFK_PAYLOAD_BYTES = 12804;

/** Current extractor stamp (a staged atlas whose source does not carry the
 *  matching extractorVersion + recomputed inputsSha256 is STALE). */
export const ROP3_GLYPHS_EXTRACTOR_VERSION = 'rop3-glyphs-v2';

/* Native RoP3 pen geometry (HF_Initialize @0x63a5c args + t/HFE/t/HFK headers):
 *  Korean advance 11 / rows 11 / cols 16 (HEIGHT_HAN still 11); ASCII RoP3
 *  advance 7 / extent 6 / baseline shift 1 (HF_DrawTextAnchorH2 @0x6861c
 *  add sb,r3,#1; HF_DrawTextAnchorH2ForPanicR @0x68758 family).
 *  LINE PITCH is `HEIGHT_HAN + 5 = 11 + 5 = 16`, NOT 15: the row drawers add 5
 *  themselves — `add r3,r3,#5 @0x6810c` (HF_DrawTextAnchorH2) and
 *  `add r3,r3,#5 @0x66524` (HF_DrawTextAnchorH2ForPanicR) read HEIGHT_HAN from
 *  GOT+0x7b4 (0x000bce8c), initialised 11 by `mov ip,#0xb @0x84ec8` ->
 *  `strb r8,[r3] @0x63ba4`. 15 was the RoP1 advance. */
export const ROP3_NATIVE_METRICS = Object.freeze({
  koreanAdvance: 11, koreanExtent: 10,
  asciiAdvance: 7, asciiExtent: 6,
  koreanRows: 11, koreanCols: 16, asciiCols: 8, asciiRows: 11, asciiBaselineShift: 1,
  lineAdvance: 16,
});

/** Swap the two column-half bytes of every 16-bit row of a raw t/HFK cell. */
export function rop3NormalizeHfkRows(/** @type {any} */ payload) {
  return normalizeHfkRows(payload, 'rop3 font');
}

/** Validate a RoP3 font.json AUDIT table (headers + SHA-256, no glyph bytes). */
export function decodeRoP3Font(/** @type {any} */ fontJson) {
  /** @type {any} */ const { tables, ascii, korean } = parseHnfAuditTables(fontJson, 'rop3 font');
  return {
    format: fontJson.format ?? 'roomofprey3-font-audit-v1',
    tables,
    ascii: { width: 8, height: 11, identicalToRoP2: ascii.identicalToRoP2 === true },
    korean: { width: 16, height: 11, cells: (korean.size - 9) / HFK_CELL_BYTES, identicalToRoP2: korean.identicalToRoP2 === true },
    hit: { identicalToRoP2: tables['t/HIT']?.identicalToRoP2 === true },
    hct: { identicalToRoP2: tables['t/HCT']?.identicalToRoP2 === true },
    glyphPayloadsPresent: false,
    textRenderAvailable: false,
  };
}

/** True when a table is a payload-bearing RoP3 glyph font (font-glyphs.json). */
export function isRoP3GlyphPayload(/** @type {any} */ value) {
  return isHnfGlyphPayload(value, { expectedPack: 3, ksCount: KS_COUNT });
}

/** True only when a table is consumable by the HF_* drawer. */
export function isRoP3FontRenderable(/** @type {any} */ font) {
  return isHnfFontRenderable(font, 3, KS_COUNT);
}

/** True for the OOB pair a6 69 ('쫒'). */
function isOobJjochPair(/** @type {any} */ lead, /** @type {any} */ trail) {
  return lead === ROP3_OOB_JJOCH_LEAD && trail === ROP3_OOB_JJOCH_TRAIL;
}
function oobJjochRawCopy() {
  return new Uint8Array(ROP3_OOB_JJOCH_BYTES_RAW);
}
function oobJjochNormalizedCopy() {
  return rop3NormalizeHfkRows(oobJjochRawCopy());
}

/** Native CP949 lead/trail -> glyph index (identical to ksIndexForPair). */
export function rop3Cp949GlyphIndex(/** @type {any} */ lead, /** @type {any} */ trail, /** @type {any} */ policy = null) {
  if (isOobJjochPair(lead, trail) && applyRoP3Patch(policy, 'ROP3-B31', 'font:oobGlyphJjoch', { char: ROP3_OOB_JJOCH_CHAR, lead, trail })) {
    return ROP3_OOB_JJOCH_IDX;
  }
  return ksIndexForPair(lead, trail);
}

function requireTables(/** @type {any} */ tables) {
  const { hfk, hit, hct, t } = tables || {};
  if (!(hfk instanceof Uint8Array) || hfk.length !== HFK_PAYLOAD_BYTES) {
    throw new RangeError(`rop3 font: tables.hfk must be the ${HFK_PAYLOAD_BYTES}B raw t/HFK payload`);
  }
  if (!(hit instanceof Uint8Array) || hit.length !== RFTT_LENGTH) {
    throw new RangeError(`rop3 font: tables.hit must be the ${RFTT_LENGTH}B t/HIT index table`);
  }
  if (!(hct instanceof Uint8Array) || hct.length !== 93) {
    throw new RangeError('rop3 font: tables.hct must be the 93B t/HCT composition head');
  }
  if (!(t instanceof Uint8Array) || t.length !== 148) {
    throw new RangeError('rop3 font: tables.t must be the 148B t/T10115 [I|V|F] table');
  }
  return { hfk, hit, hct, t, g4: tables.g4 || ROP3_G4 };
}

/* RAW (pre-swap) 22-byte cell for one glyph INDEX via the @0x682cc..0x684f0
 *  fetch, straight from the raw HNF tables. Pure. */
export function rop3NativeGlyphBytesRaw(/** @type {any} */ tables, /** @type {any} */ idx, /** @type {any} */ policy = null) {
  const { hfk, hit, hct, t, g4 } = requireTables(tables);
  if (idx === ROP3_OOB_JJOCH_IDX && applyRoP3Patch(policy, 'ROP3-B31', 'font:oobGlyphJjoch', { char: ROP3_OOB_JJOCH_CHAR, index: idx })) {
    return oobJjochRawCopy();
  }
  if (!Number.isInteger(idx) || idx < 0 || idx >= KS_COUNT) throw new RangeError('rop3 font: glyph index out of range');
  const I = t.subarray(0, 44); const V = t.subarray(44, 104); const F = t.subarray(104, 148);
  const j = (hit[2 * idx] << 8) | hit[2 * idx + 1];
  const cho = hct[(j >> 10) & 31];
  const jung = hct[31 + ((j >> 5) & 31)];
  const jong = hct[62 + (j & 31)];
  const hf = jong ? 1 : 0;
  const ii = I[22 * hf + jung];
  const vi = !hf ? V[cho] : (jong >= 28 || jong <= 7) ? V[20 + cho] : V[20 * g4[jong - 8] + cho];
  const fi = F[22 * ((cho === 6 || cho === 17) ? 1 : 0) + jung];
  const iniOff = HFK_BANKS.initial.base + 22 * (cho + 20 * ii);
  const vowOff = jung ? HFK_BANKS.vowel.base + 22 * (jung + 22 * vi) : -1;
  const finOff = hf ? HFK_BANKS.final.base + 22 * (jong + 28 * fi) : -1;
  if (iniOff < 0 || iniOff + 22 > hfk.length
    || (vowOff >= 0 && vowOff + 22 > hfk.length)
    || (finOff >= 0 && finOff + 22 > hfk.length)) {
    throw new RangeError(`rop3 font: cell out of range at idx ${idx}`);
  }
  const out = new Uint8Array(22);
  for (let b = 0; b < 22; b += 1) {
    let v = hfk[iniOff + b];
    if (vowOff >= 0) v |= hfk[vowOff + b];
    if (finOff >= 0) v |= hfk[finOff + b];
    out[b] = v;
  }
  return out;
}

/** The NATIVE (normalized, MSB-first) 22-byte cell for a CP949 pair. Pure. */
export function rop3NativeGlyphBytes(/** @type {any} */ tables, /** @type {any} */ lead, /** @type {any} */ trail, /** @type {any} */ policy = null) {
  if (isOobJjochPair(lead, trail) && applyRoP3Patch(policy, 'ROP3-B31', 'font:oobGlyphJjoch', { char: ROP3_OOB_JJOCH_CHAR, lead, trail })) {
    return oobJjochNormalizedCopy();
  }
  return rop3NormalizeHfkRows(rop3NativeGlyphBytesRaw(tables, rop3Cp949GlyphIndex(lead, trail)));
}

/** The glyph the SERVED payload table would blit for one CP949 code, with desync guard. */
export function rop3Cp949GlyphBytes(/** @type {any} */ payload, /** @type {any} */ lead, /** @type {any} */ trail, /** @type {any} */ policy = null) {
  const patched = isOobJjochPair(lead, trail) && isRoP3GlyphPayload(payload);
  if (patched && applyRoP3Patch(policy, 'ROP3-B31', 'font:oobGlyphJjoch', { char: ROP3_OOB_JJOCH_CHAR, lead, trail })) {
    return { index: ROP3_OOB_JJOCH_IDX, char: ROP3_OOB_JJOCH_CHAR, bytes: oobJjochNormalizedCopy() };
  }
  return cp949PayloadGlyphBytes(payload, lead, trail, {
    ksIndexForPair,
    expectedPack: 3,
    ksCount: KS_COUNT,
    label: 'rop3 font',
  });
}
