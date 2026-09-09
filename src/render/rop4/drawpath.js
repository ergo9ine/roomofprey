/** RoP4 live-draw-path verdict (P4b: does the live renderer reach GetEIMFEx?).
 *
 *  Guest authority: `libroomofprey4.arm32` (file offsets == vaddrs for code;
 *  data segment fileoff = vaddr - 0x1000). All edges below were verified by
 *  decoding the actual instruction words / vtable words, not by trusting
 *  symbol names. The regression test (`tests/rop4-drawpath.test.js`)
 *  re-checks every load-bearing word.
 *
 *  VERDICT (1 of 3): the live path DOES reach `FntGroup_GetEIMFEx @0x375d0`,
 *  so the committed codepoint->cell mapping (`src/render/rop4/glyphmap.js`)
 *  is the real one. The `TextRenderer::drawMXFont @0x62374` stub is real
 *  (`mvn r0,#0; bx lr`) but belongs to a class that is never instantiated
 *  natively (no `SDKTextRenderer` constructor exists in the binary — only
 *  D1/D0 + the 5 stub methods + `_ZTV15SDKTextRenderer @0xf0fa8`).
 *
 *  Chain (each edge byte-verified, see test):
 *  - 95 game-UI call sites (popups, inventory, keyword, mission, endings,
 *    `EventMgr::DrawStaff`, ...) BL-call `EFont::DrawSDKString @0x7c6d8`,
 *    which BL-calls `SDKUtils::drawSubString @0x78704` (@0x7ced8).
 *  - drawSubString @0x78868-0x788a0: `r6=[SDKobj,#0x158]`, `r3=[r6]`
 *    (vtable), `r4=[r3,#0x10]`, `blx r4` — a virtual call through the
 *    drawMXFont slot (slot +0x10 from the object vtable pointer).
 *  - Objects built by the `SDKGraphics` ctors
 *    (`_ZN11SDKGraphicsC2Ev @0x6eb48`: GOT slot + 8 stored to `[obj]`)
 *    carry `_ZTV11SDKGraphics @0xf0fd0` + 8, whose +0x10 slot holds the
 *    LIVE `SDKGraphics::drawMXFont @0x67ed8` (vtable word @0xf0fe8).
 *    The sibling `_ZTV15SDKTextRenderer @0xf0fa8` + 8 holds the STUB
 *    @0x62374 at the same slot (word @0xf0fc0) — selected only if the
 *    graphics object were an SDKTextRenderer, which is never constructed.
 *  - `SDKGraphics::drawMXFont` BL-calls `MX::fntDrawString @0x449dc`
 *    (@0x67f68) after a null check; the only other BL-callers are the IME
 *    keyboard painters `imeLocal::DrawString @0x44b44` (@0x44bc0) and
 *    `imeLocal::DrawButton @0x44bd4` (@0x44d10), themselves called from
 *    `imeLocal::QWERTY_Paint` — same dispatch, same map.
 *  - `MX::fntDrawString` ends in one of two tail branches: `B RowModule
 *    @0x3f54c` (@0x44b24, the MX-backend arm, taken when the backend tag
 *    is 1) or `B _midas_funcFntDrawString @0x3ff18` (@0x44ad8, the legacy
 *    arm, taken when the tag is 0 AND `FntInvalidate @0x37e4c` says draw).
 *  - `RowModule` BL-calls `FntGroup_GetEIMF @0x379c0` (@0x3f7fc), which
 *    BL-calls `FntGroup_GetEIMFEx @0x375d0` (@0x379d8). Both have exactly
 *    one caller each — the chain is linear, no alternative feeder.
 *  - The legacy arm cannot fire for the shipped faces: the only
 *    `FntGroup_Load @0x42674` callers are `MX::fntOpen`'s gft2 re-load
 *    arms (@0x42b34/@0x42b44); the shipped 1683/1684 blobs are not gft2
 *    (open `0x88 0xff`, `FntGetDotWidth` loops skipped with n=0), and the
 *    boot loader (`EFont::LoadFont @0x7dbc4` -> `loadMXFont` ->
 *    `MXFont::load @0x61210` -> `fntOpen`) loads ONLY the MX faces. The
 *    draw path additionally forces the font init flag to 1 immediately
 *    before the virtual call (`drawSubString` @0x78844-0x78854:
 *    `cmp #1 / movne #1 / str [r3,#0x54]`). A tag-0 draw would take a
 *    renderer whose font was never loaded — none of the 95 UI text sites
 *    could render. Elimination, stated as such (see RESIDUAL).
 *  - The measurers agree: `MX::fntGetStringWidth @0x3fd60` /
 *    `fntGetStringLength` BL-call `RowModule` unconditionally (measurers
 *    never touch the legacy arm), so widths and raster share the map.
 *
 *  RESIDUAL (honest, not load-bearing for the verdict): the exact store
 *  that sets `fntDrawString`'s tag word (`[[0xf2008]]`) to 1 was identified
 *  by idiom (the `cmp #1 / movne #1` sequence at `drawSubString` @0x78844
 *  and the `+0x54` flag lifecycle in `MXFont::load`), not by a proven
 *  store-to-load alias — the slot lives in `.data` (zero in the file) and
 *  its runtime value needs a memory dump to observe. What a dump would
 *  show: `[[0xf2008]] == 1` during any game-text draw.
 *
 *  Deliberately NOT claimed here: CP949->u16 conversion (RowModule already
 *  sees u16 pairs; bridge/Java-side step, still untraced), sheet grid
 *  geometry beyond pitch 10 (HYPOTHESIS in glyphmap.js).
 *
 *  No DOM, no fs: pure over numbers / Uint8Array guest bytes.
 */

/** Verdict string: which of the three outcomes this module reports. */
export const ROP4_DRAWPATH_VERDICT = 'live-path-reaches-GetEIMFEx';

/** The decoded drawMXFont stub: `mvn r0,#0; bx lr` (8 B, dead class). */
export const DRAWPATH_STUB_ADDR = 0x62374;
export const DRAWPATH_STUB_WORDS = Object.freeze([0xe3e00000, 0xe12fff1e]);
/** The live renderer slot owner. */
export const DRAWPATH_LIVE_ADDR = 0x67ed8;
/** Vtable bases (ELF `_ZTV*` symbols) and the drawMXFont slot offset. */
export const DRAWPATH_VT_GRAPHICS = 0xf0fd0;
export const DRAWPATH_VT_TEXTRENDERER = 0xf0fa8;
/** drawMXFont slot, relative to the OBJECT vtable pointer (base + 8, past
 *  the two header words) — the `ldr r4,[r3,#0x10]` in drawSubString. */
export const DRAWPATH_VT_SLOT_DRAWMXFONT = 0x10;
/** Chain addresses (file offsets). */
export const DRAWPATH_CHAIN = Object.freeze({
  drawSDKString: 0x7c6d8,
  drawSubString: 0x78704,
  drawSubStringBl: 0x7ced8,
  virtualCall: 0x788a0,
  fntDrawString: 0x449dc,
  drawMXFontBl: 0x67f68,
  imeDrawStringBl: 0x44bc0,
  imeDrawButtonBl: 0x44d10,
  rowModule: 0x3f54c,
  rowModuleTailB: 0x44b24,
  legacyFntDrawString: 0x3ff18,
  legacyTailB: 0x44ad8,
  getEIMF: 0x379c0,
  getEIMFBl: 0x3f7fc,
  getEIMFEx: 0x375d0,
  getEIMFExBl: 0x379d8,
  fntGroupLoad: 0x42674,
  fntOpen: 0x428ec,
});

/**
 * Decode an ARM `BL <addr>` word at `at` to its target address.
 * Throws on a non-BL word (fail-closed: never resolve a wrong edge).
 */
export function blTarget(word, at) {
  if (((word >>> 24) & 0xf) !== 0xb) {
    throw new Error(`rop4 drawpath: word @${at.toString(16)} is not a BL/B`);
  }
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/**
 * Decode an ARM `B <addr>` (no link) word at `at` to its target.
 * Throws on a BL word or any non-B (the tail calls must be link-free).
 */
export function bTarget(word, at) {
  if (((word >>> 24) & 0xf) !== 0xa) {
    throw new Error(`rop4 drawpath: word @${at.toString(16)} is not a link-free B`);
  }
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Vtable word address for the drawMXFont slot of a `_ZTV*` vtable base. */
export function drawMXFontSlot(vtableBase) {
  if (!Number.isInteger(vtableBase) || vtableBase < 0) {
    throw new RangeError(`rop4 drawpath: bad vtable base ${vtableBase}`);
  }
  return vtableBase + 8 + DRAWPATH_VT_SLOT_DRAWMXFONT;
}

/**
 * Backend arm selected by `MX::fntDrawString` for a tag value:
 * 1 -> RowModule (the committed GetEIMFEx map), 0 -> legacy FntDrawString.
 * Anything else takes the early-return path (fail-closed: no invented arm).
 */
export function backendArm(tag) {
  if (tag === 1) return 'rowmodule-geteimfex';
  if (tag === 0) return 'legacy-fntdrawstring';
  throw new RangeError(`rop4 drawpath: unknown backend tag ${tag}`);
}
