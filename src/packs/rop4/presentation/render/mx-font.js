// @ts-check
/* RoP4 MXFont face-sheet decoder (P2c: assets 1683/1684).
 *
 *  Guest authority: `libroomofprey4.arm32` (`r4dis.py` symbol lookups):
 *  - `EFont::LoadFont 0x7dbc4` loads asset 0x693 (1683) FIRST via
 *    `UM_LoadRes 0xd2a80` (`add r0,r8,#3` with r8=0x690 0x7dbf8), then
 *    asset 0x694 (1684) (`add r0,r8,#4` 0x7dc04), and calls
 *    `SDKUtils::loadMXFont 0x77698` with (r0=1683bytes, r1=1684bytes)
 *    (0x7dc18-0x7dc28), then `EFont::SetFont 0x7db9c`, frees both
 *    (`UM_FreeRes 0xd2a74`), and `setMXFontProperty(3,1) 0x77664`.
 *  - `SDKUtils::loadMXFont 0x77698` shuffles (r1,r2) into
 *    `SDKImpl::loadMXFont 0x70d98` (0x776b4-0x776c0), which calls
 *    `MXFont::Create 0x6144c` (0x70da4) -> ctor `MXFontC1 0x6135c` ->
 *    `MXFont::load 0x61210` (0x613c0).
 *  - `MXFont::load 0x61210` keeps a 0x94-byte static template at +0x48
 *    (0x6123c-0x6124c), a malloc copy of its FIRST arg (1683) at +0x50
 *    (0x61258-0x6126c, length from `[buf,#-4]`), a malloc copy of its
 *    SECOND arg (1684) at +0x4c (0x61270-0x61284), then calls
 *    `MX::fntOpen 0x428ec` (0x61290) with (r0=[+0x48], r1=[+0x4c]=1684,
 *    r2=[+0x50]=1683) and stores the handle at +0x44 (0x61298).
 *  - `MX::fntOpen 0x428ec` rejects already-opened faces whose first u32
 *    equals 0x67667467 (both magics compare against the same pool word
 *    0x42918/0x42928 -> error path 0x42abc). Otherwise:
 *    block 1 (0x4296c) parses r1 = the SECOND-loaded asset (1684):
 *    base -> font+0x2c; n = ([4]==8 ? [5] : [5]*2, 0x42970-0x4298c) ->
 *    font+0x30; [5] -> font+8 (0x42998-0x429a0); [6],[7],[8] ->
 *    font+0x34/0x35/0x36 (0x429a4-0x429b8); then sb/2 iterations
 *    (sb = n*([6]*20+[7]*22+[8]*28), 0x429bc-0x429dc) of
 *    `FntGetDotWidth 0x37f5c` over byte [base,#9] (0x429ec) with a
 *    per-step lookahead flag [base,#4] (0x429f0, +8 when >8 0x429fc)
 *    max-tracked into font+4 (0x42a0c-0x42a18).
 *    block 2 (0x42a2c) parses r2 = the FIRST-loaded asset (1683):
 *    base -> font+0x38; n -> font+0x3c; [5] -> font+0x10 (0x42a54-0x42a64);
 *    then (n*58)/2 iterations (0x3a 0x42a34-0x42a54) of FntGetDotWidth
 *    over [base,#6] (0x42a74) against the FIXED flag [base,#4]
 *    (sb set once 0x42a38) max-tracked into font+0xc (0x42a94-0x42aa0).
 *    Finally font+0x40 = 0x00ffffff (0x42aac) and the handle returns.
 *  - Render chain out: `EFont::DrawSDKString 0x7c6d8` lays out UTF-16 via
 *    `GetRealHanWidth 0x7bd2c` (constant 10) / `GetRealEngWidth 0x7bf9c`
 *    and draws through `SDKUtils::drawSubString 0x78704`, reaching
 *    `SDKGraphics::drawMXFont 0x67ed8` -> `MX::fntDrawString 0x449dc` ->
 *    `FntGroup_RowModule 0x3f54c`, which reads the two face blobs.
 *
 *  What distinguishes the two assets (established from the code above):
 *  load ORDER into asymmetric fntOpen slots — 1684 (loaded second) is the
 *  PRIMARY face (font+0x2c base, +0x30 count, +8/+0x34-36 dims, max-width
 *  +4, metric weights 20/22/28); 1683 (loaded first) is the SECONDARY
 *  face (font+0x38 base, +0x3c count, +0x10 dim, max-width +0xc, metric
 *  weight 58). There is NO codepoint-range split anywhere in the chain
 *  (no Latin/Hangul branch; both faces share identical sheet geometry),
 *  so this is a two-face (regular/bold-style: `fntSetBoldColor 0x37bc4`
 *  is armed on the same handle by `SDKUtils::loadMXFont` 0x776e8-0x77714)
 *  distinction, not a script split.
 *
 *  Sheet bytes (this module's decode): each face asset is one raw GBM
 *  type-B sheet (`LoadSDKImage 0x6f34c` dispatch -> `gbm2native 0x719a8`;
 *  field layout shared with `src/render/rop4/image-codec.js`, imported
 *  here, not re-derived): b0>=0x80, bpp=b0&0x3F, b1=0xff sentinel, s16le
 *  w/h, u16le paletteCount, palette, rows. Both faces: 8bpp, 100x100,
 *  255-entry RGB565 palette, 8+510+10000 = 10518 B exact.
 *
 *  FntOpen metric outcome on THESE bytes (reported, not hidden): both
 *  faces have [4]=0x64 (!=8) and [5]=0x00, hence n=0 and both
 *  FntGetDotWidth loops are skipped; the runtime font holds the two blob
 *  bases, dims ([6],[7],[8] = ff,00,00), zero counts, and the 0x00ffffff
 *  sentinel. Glyph metrics are therefore NOT precomputed in fntOpen for
 *  this pair — the blobs are consumed at draw time by RowModule.
 *
 *  Deliberately NOT decoded here:
 *  - codepoint -> sheet-cell mapping: no lookup table for the MXFont
 *    faces exists in the traced chain (the only code->index binary
 *    search, `getCodePos 0x703a4`, serves the separate single-chunk
 *    `SDKFont`/`loadFontChunk 0x70b70` domain via `getCharOffset 0x704dc`,
 *    which `EFont::LoadFont` never calls). Cell assignment is UNKNOWN.
 *  - `charmap`/`index` feed: UNKNOWN — neither record is referenced by
 *    the EFont/MXFont call graph above (see font.js: zero movw/movt
 *    sites for their hashes/ids). No connection is manufactured.
 *  - transparency: neither face palette contains 0xF81F
 *    (`transparentIndex -1`), so the `gbm2native 0x71ab8` key rewrite
 *    has no target; black 0x0000 stays opaque per RoP4 rule.
 *
 *  Fail-closed: every entry point THROWS (`RangeError`/`TypeError`) on
 *  short reads, bad bpp/dims/sentinel, or trailing residue — never a
 *  partial decode.
 */

import { decodeChild } from './image-codec.js';

/* UM asset ids wired by `EFont::LoadFont 0x7dbc4` (r8=0x690, +3 / +4). */
export const MXFONT_ASSET_FIRST = 0x693; // record 1683, df533_0, secondary face
export const MXFONT_ASSET_SECOND = 0x694; // record 1684, df534_0, primary face
/* VFS record indices (task premise; manifest names df533_0/df534_0). */
export const MXFONT_RECORD_FIRST = 1683;
export const MXFONT_RECORD_SECOND = 1684;
/* Both face blobs are this size; `MXFont::load` copies them verbatim. */
export const MXFONT_FACE_SIZE = 10518;
/* Sheet geometry shared by both faces (GBM type-B fields). */
export const MXFONT_SHEET = Object.freeze({
  kind: 'gbmB', bpp: 8, flag: 0, w: 100, h: 100, paletteCount: 255,
  headerBytes: 8, stride: 100, pixelBytes: 10000,
});
/* `EFont::GetRealHanWidth 0x7bd2c` constant: the only code-set cell pitch. */
export const MXFONT_HAN_ADVANCE = 10;

/**
 * @param {any} bytes
 * @param {any} what
 */
function needU8(bytes, what) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`rop4 mxfont: ${what} needs Uint8Array`);
  return bytes;
}

/*
 * Decode one MXFont face blob: strict GBM type-B sheet + MXFont slot tag.
 * `which` is 'secondary' (asset 0x693/record 1683, fntOpen block 2,
 * font+0x38) or 'primary' (asset 0x694/record 1684, fntOpen block 1,
 * font+0x2c). Exact EOF: decoded byteLength must equal input length.
 */
/**
 * @param {any} bytes
 * @param {any} which
 */
export function decodeMXFontFace(bytes, { which = 'secondary', name = 'mxfont-face' } = {}) {
  needU8(bytes, name);
  if (which !== 'primary' && which !== 'secondary') {
    throw new TypeError(`rop4 mxfont: ${name} bad face ${which}`);
  }
  if (bytes.length !== MXFONT_FACE_SIZE) {
    throw new RangeError(`rop4 mxfont: ${name} bad size ${bytes.length} (want ${MXFONT_FACE_SIZE})`);
  }
  const sheet = decodeChild(bytes, { name });
  if (sheet.kind !== MXFONT_SHEET.kind) throw new RangeError(`rop4 mxfont: ${name} kind ${sheet.kind}`);
  for (const k of ['bpp', 'flag', 'w', 'h', 'paletteCount', 'stride', 'headerBytes']) {
    if ((/** @type {any} */ (sheet))[k] !== (/** @type {any} */ (MXFONT_SHEET))[k]) {
      throw new RangeError(`rop4 mxfont: ${name} ${k}=${(/** @type {any} */ (sheet))[k]} (want ${(/** @type {any} */ (MXFONT_SHEET))[k]})`);
    }
  }
  if (sheet.pixelBytes.length !== MXFONT_SHEET.pixelBytes) {
    throw new RangeError(`rop4 mxfont: ${name} pixels ${sheet.pixelBytes.length}`);
  }
  // fntOpen metric fields, read exactly as the native blocks read them.
  const mode = bytes[4];
  const dimA = bytes[5];
  const n = mode === 8 ? dimA : dimA * 2;
  return Object.freeze({
    kind: 'mxfont-face',
    which,
    assetId: which === 'primary' ? MXFONT_ASSET_SECOND : MXFONT_ASSET_FIRST,
    recordIndex: which === 'primary' ? MXFONT_RECORD_SECOND : MXFONT_RECORD_FIRST,
    // fntOpen slot addresses (offsets into the MX:: font struct).
    slotBase: which === 'primary' ? 0x2c : 0x38,
    slotCount: which === 'primary' ? 0x30 : 0x3c,
    // GBM sheet (every byte accounted: 8 + 510 + 10000).
    sheet,
    // fntOpen metric outcome for these bytes (both n=0; loops skipped).
    metrics: Object.freeze({
      mode, dimA, dimB: bytes[6], dimC: bytes[7], dimD: bytes[8], count: n,
    }),
    byteLength: sheet.byteLength,
    exactEof: sheet.byteLength === bytes.length,
  });
}

/*
 * Decode the wired pair. `first` = record 1683 bytes (secondary face),
 * `second` = record 1684 bytes (primary face), matching
 * `EFont::LoadFont 0x7dbc4` load order (0x693 then 0x694).
 */
/**
 * @param {any} first
 * @param {any} second
 * @param {any} name
 */
export function decodeMXFontPair(first, second, { name = 'mxfont-pair' } = {}) {
  const secondary = decodeMXFontFace(first, { which: 'secondary', name: `${name}.secondary` });
  const primary = decodeMXFontFace(second, { which: 'primary', name: `${name}.primary` });
  return Object.freeze({
    kind: 'mxfont-pair',
    secondary,
    primary,
    faces: Object.freeze([secondary, primary]),
    byteLength: secondary.byteLength + primary.byteLength,
    exactEof: secondary.exactEof && primary.exactEof,
  });
}
