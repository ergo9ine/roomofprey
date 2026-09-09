/** RoP4 codepoint -> glyph-cell map (P4: the hop between pack-4 strings and pixels).
 *
 *  Guest authority: `libroomofprey4.arm32` (`r4dis.py` lookups + BL/B scans):
 *  - Draw chain: `EFont::DrawSDKString @0x7c6d8` lays out UTF-16 (calls
 *    `drawSubString @0x78704` @0x7ced8, `GetRealHanWidth @0x7bd2c` = const 10,
 *    `GetRealEngWidth @0x7bf9c`), while the MXFont draw path is
 *    `SDKGraphics::drawMXFont @0x67ed8` (live: slot 4 of the `SDKGraphics`
 *    vtable @0xf0fd0; zero BL callers because it is reached by virtual
 *    dispatch) -> `MX::fntDrawString @0x449dc` (bl @0x67f68; other BL
 *    callers `imeLocal_DrawString+0x7c @0x44bc0`,
 *    `imeLocal_DrawButton+0x13c @0x44d10`) -> `FntGroup_RowModule @0x3f54c`
 *    (tail-B @0x44b24; also BL-called from `MX_fntGetStringLength+0x180
 *    @0x3fd44` and `MX_fntGetStringWidth+0x188 @0x3fee8`, i.e. RowModule
 *    doubles as the measurer).
 *  - RowModule reads each code as a u16 pair (`ldrb`+`orr lsl #8`
 *    @0x3f700-0x3f710), advances silently on U+0020 space (@0x3f748-0x3f750
 *    `beq` space arm: no cell), then resolves every other code through
 *    `FntGroup_GetEIMF @0x379c0` (bl @0x3f7fc) -> `FntGroup_GetEIMFEx
 *    @0x375d0` (bl @0x379d8) -> `FntGroup_Draw @0x3f328` (bl @0x3fa6c /
 *    @0x3fadc region; draws up to 3 parts via `FntImage` part tables).
 *  - THE MAP (`GetEIMFEx @0x375d0`, all in-guest):
 *    . ASCII 0x21..0x7E -> cell = code - 0x21 (@0x3761c-0x3763c:
 *      `sub r6,r5,#0x21; and r7,r6,#0xff; cmp r7,#0x5d; strls [r1]`).
 *    . U+00B7 -> 0x5e, U+2025 -> 0x5f (@0x37720-0x3774c).
 *    . other u16 codes -> `HanCodeTable @0x1013f4` (4700 B) lookup
 *      (@0x37758-0x3779c: `mvn r1,#0x3100; sub r1,#0x30` base adjust,
 *      `ldrb [r5,r1]` off the table).
 *    . EUC-KR two-byte sequences (lead 0xA1..0xAC) -> KS X 1001 jump
 *      table (@0x377a0-0x377a8: `sub r0,r5,#0xa1; cmp r0,#8;
 *      addls pc,pc,r0,lsl #2`) whose arms yield (cho,jung,jong)-style
 *      pairs resolved by `FntGet3Syllable @0x3756c` (bl @0x3769c; bit
 *      fields `&0x3e0>>5`, `&0x1f`, `&0x7c00>>10` off the Cho/Jung/Jong
 *      tables whose runtime pointers live at `@0xfd308/0xfd30c/0xfd310`).
 *    . U+AC00.. range -> arithmetic cho/jung/jong decomposition
 *      (@0x377d4-0x37834: `sub r5,#0xac00` + smull divmod; stores to
 *      [r2]/[r3]/[r4]).
 *  - Face/sheet selection is NOT a codepoint split: `fntDrawString`
 *    @0x44a4c-0x44a70 sets sb=2 when `[r5,#0xc]==0x10` else sb=4
 *    (a style/bold flag on the string, stored to the globals) — both
 *    faces share geometry; 1684 loads into the PRIMARY slot
 *    (`fntOpen @0x428ec` block 1, font+0x2c), 1683 into SECONDARY
 *    (block 2, font+0x38). See mxfont.js.
 *  - `fntOpen`'s per-glyph `FntGetDotWidth @0x37f5c` loops are skipped
 *    for this pair because the raw GBM sheets are not `gft2` files
 *    (`FntGroup_Load @0x42674` demands magic 'g','f','t','2'
 *    @0x42688-0x426c4; our bytes start 0x88 0xff): [4]=0x64 [5]=0x00
 *    give n=0, so no advance table is built — metrics live at draw
 *    time in RowModule/GetEIMFEx, not in fntOpen.
 *  - The SDKFont binary search (`getCodePos @0x703a4`, via
 *    `getCharOffset @0x704dc`) serves ONLY the chunk domain
 *    (`loadFontChunk @0x70b70`; callers @0x70438/0x704dc/0x70588/0x70d0c;
 *    `drawSubString`/`wrapSubString` use `getCharOffset @0x70450` /
 *    `getCharAdvance @0x70364`). It never feeds MXFont. WRONG system,
 *    eliminated by caller scan.
 *
 *  Deliberately NOT decoded here (UNKNOWN, not guessed):
 *  - sheet GRID geometry: 100x100 px with Han advance 10 is consistent
 *    with 10x10 cells of 10x10 px, and every probed ASCII cell under
 *    that grid is non-uniform and pairwise distinct on both faces — but
 *    the `FntImage` EachPos/EachSize part tables are runtime-built
 *    (`FntGroup_Load` never runs for these blobs), so the grid remains
 *    a HYPOTHESIS. Refute/prove: dump runtime part tables or find a
 *    second consumer pinning cell pitch; a collision (two codes, same
 *    non-uniform block) or uniform blocks would refute it.
 *  - jamo-triple -> sheet-cell placement for Hangul: the triples come
 *    from guest arithmetic, but which sheet cells hold cho/jung/jong
 *    parts needs the runtime Cho/Jung/JongInfo tables. Not synthesized.
 *  - CP949 catalog bytes -> draw-time u16 codes: the converter is not
 *    in this path (RowModule already sees u16 pairs); Java-side or an
 *    untraced bridge step. Not claimed.
 *
 *  Fail-closed: every entry point THROWS on out-of-range codes, bad
 *  bytes, or OOB cells — never a default cell.
 */

/** `GetRealHanWidth @0x7bd2c`: the only code-set cell pitch. */
export const GLYPHMAP_HAN_ADVANCE = 10;
/** Sheet stride/geometry shared by faces 1683/1684 (see mxfont.js). */
export const GLYPHMAP_SHEET = Object.freeze({ w: 100, h: 100, stride: 100 });
/**
 * HYPOTHESIS grid (see header): 10 columns x 10 rows of 10x10 px cells.
 * Labeled because only the pitch (10) is guest-pinned, not the stride
 * tiling. All cell helpers take it explicitly so callers see it.
 */
export const GLYPHMAP_GRID_HYPOTHESIS = Object.freeze({
  cols: 10, rows: 10, cellW: 10, cellH: 10, status: 'HYPOTHESIS',
});
/** `GetEIMFEx` special cells (@0x37720-0x3774c). */
export const GLYPHMAP_SPECIAL = Object.freeze(new Map([
  [0x00b7, 0x5e],
  [0x2025, 0x5f],
]));
/** Hangul syllable block served by the arithmetic arm (@0x377d4). */
export const HANGUL_BASE = 0xac00;
export const HANGUL_COUNT = 11172; // 19*21*28; guest divmod constant set

function needCode(code, what) {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) {
    throw new RangeError(`rop4 glyphmap: ${what} bad codepoint ${code}`);
  }
  return code;
}

/**
 * ASCII arm of `GetEIMFEx @0x3761c-0x3763c`: cell = code - 0x21.
 * U+0020 (space) takes RowModule's advance-only arm (@0x3f748-0x3f750)
 * and resolves to NO cell -> null. Anything outside 0x20..0x7E is not
 * this arm -> null (use specialCell/hangulDecompose, else UNKNOWN).
 */
export function asciiCell(code) {
  needCode(code, 'asciiCell');
  if (code === 0x20) return null;
  if (code < 0x21 || code > 0x7e) return null;
  return code - 0x21;
}

/** Special-symbol arm (@0x37720-0x3774c); null when not special. */
export function specialCell(code) {
  needCode(code, 'specialCell');
  const v = GLYPHMAP_SPECIAL.get(code);
  return v === undefined ? null : v;
}

/**
 * Hangul arithmetic arm (@0x377d4-0x37834): SIndex = code-0xAC00,
 * cho = SIndex/588, jung = (SIndex%588)/28, jong = SIndex%28.
 * Returns null outside U+AC00..U+D7A3. The triple itself is guest-exact;
 * triple -> sheet-cell placement is UNKNOWN (runtime jamo tables).
 */
export function hangulDecompose(code) {
  needCode(code, 'hangulDecompose');
  const s = code - HANGUL_BASE;
  if (s < 0 || s >= HANGUL_COUNT) return null;
  const cho = Math.floor(s / 588);
  const rem = s % 588;
  return Object.freeze({ cho, jung: Math.floor(rem / 28), jong: rem % 28 });
}

/**
 * Extract one cell's raw pixel bytes under the HYPOTHESIS grid.
 * `pixels` is the 10000-byte sheet (Uint8Array); returns a 100-byte copy.
 * Throws on OOB cell (fail-closed: no default cell).
 */
export function cellBytes(pixels, cell, grid = GLYPHMAP_GRID_HYPOTHESIS) {
  if (!(pixels instanceof Uint8Array)) throw new TypeError('rop4 glyphmap: cellBytes needs Uint8Array');
  if (!Number.isInteger(cell) || cell < 0 || cell >= grid.cols * grid.rows) {
    throw new RangeError(`rop4 glyphmap: cellBytes cell OOB ${cell}`);
  }
  const { cols, cellW, cellH } = grid;
  const stride = GLYPHMAP_SHEET.stride;
  const r = Math.floor(cell / cols);
  const c = cell % cols;
  const out = new Uint8Array(cellW * cellH);
  let k = 0;
  for (let y = 0; y < cellH; y += 1) {
    for (let x = 0; x < cellW; x += 1) {
      out[k] = pixels[(r * cellH + y) * stride + (c * cellW + x)];
      k += 1;
    }
  }
  return out;
}

/**
 * Assumption-free block metrics: distinct byte values + full-block hex.
 * No background/filler guess — "non-empty" means >1 distinct value,
 * "distinct" means unequal hex. (A mapping resolving every char to one
 * cell, or to an empty cell, fails these.)
 */
export function blockStats(block) {
  if (!(block instanceof Uint8Array)) throw new TypeError('rop4 glyphmap: blockStats needs Uint8Array');
  let hex = '';
  for (const v of block) hex += v.toString(16).padStart(2, '0');
  return Object.freeze({ length: block.length, distinct: new Set(block).size, hex });
}
