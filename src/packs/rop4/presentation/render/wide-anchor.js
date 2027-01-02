// @ts-check
/** RoP4 wide-part anchor rule (V2-WIDE / job H9): the engine CENTRES every
 *  wide sprite part; this module is the single place the pack states the rule.
 *
 *  Guest authority (`libroomofprey4.arm32`, full derivation + every word in
 *  `.analysis/rop4/audit/H9-wide.md`; rule pinned green by
 *  `tests/rop4-audit-H9-wide.test.js`):
 *  - `GrpMgr::DrawEffectClip 0x9e63c` dispatches scale 100/100
 *    (`cmp r4,#0x64 0x9e658 / cmpeq ip,#0x64 0x9e65c`) to
 *    `GrpMgr::DrawImageRotateClip 0x9e49c`, anything else to
 *    `GrpMgr::DrawImageRotateExClip 0x9e2f0`. Both bake the leaf anchor
 *    HARD: `mov r3,#0x12; str r3,[sp,#0x14] 0x9e5c0/0x9e5c4` (angle 0/180
 *    via vtable slot 0 = `SDKGraphics::drawRegion 0x682a4`, slot word
 *    0xf0fd8) and `mov ip,#0x12; str ip,[sp,#0x14] 0x9e618/0x9e628`
 *    (`bl SDKGraphics::drawRegionRoatate 0x64b74 0x9e62c`, angle 90/270);
 *    the ExClip twins bake `#0x12 0x9e428/0x9e42c` (bl 0x64150 0x9e430)
 *    and `#0x12 0x9e484/0x9e488` (bl 0x6368c 0x9e48c).
 *  - Anchor 0x12 (bits 0x02|0x10) centring at the plain leaf:
 *    `tst r2,#2 0x6834c → subne sl,r3,sl,asr #1 0x6835c` (x -= W>>1),
 *    `tst r2,#0x10 0x68364 → subne r1,r1,sb,asr #1 0x68368` (y -= H>>1).
 *  - At 90/270 the rotate leaf centres the TRANPOSED footprint:
 *    `tst r2,#2 0x64c1c → subne r7,r0,r7,asr #1 0x64c28` (x -= H>>1),
 *    `tst r2,#0x10 0x64c30 → subne r3,r1,r3,asr #1 0x64c34` (y -= W>>1).
 *  - Scaled parts centre on the SCALED box (0x64150: dst = img*scale/100
 *    built 0x641b8-0x641e4, then `subne r0,r0,r7,asr #1 0x64328` /
 *    `subne r1,r1,r3,asr #1 0x64344`). The port currently scales nothing;
 *    the arm is stated for completeness and pinned by the test.
 *  - 180 = plain leaf with a FLIP mode byte (`ldrbeq r5,[r3,r1] 0x9e580`);
 *    blend = byte args into `graphics+0x19/+0x1a` (`strb 0x9e594/0x9e598`)
 *    consumed by the palette/alpha ops (`ProcMixRGB 0x9b454`,
 *    `ChangeBlendingPal 0x9c2d4`); gray = palette conversion
 *    (`SP_SetGrayScale 0xca514 -> ChangeGrayPal 0x9c6b8`). None of them
 *    touches geometry: ALL wide parts centre, uniform rule.
 *  - `GrpMgr::CalcAnchor 0x9b248` has the same 0x12 semantics but ZERO
 *    callers (dead); `GrpMgr::CalcAnchorR 0x9b2ac` (the only live pre-shift,
 *    callers 0x9e3a0/0x9e550) tests bits 1/4/8/0x20 only. Callers that pass
 *    anchor 9 (`Map::DrawMapImg` bg `mov lr,#9 0xa943c`, popup kind-3
 *    `mov ip,#9 0x95ba4`, timer digits `mov lr,#9 0x9257c`) get
 *    `x += W>>1 0x9b3ec-0x9b3f4` / `y += H>>1 0x9b3a8-0x9b3b0` PRE-shifted,
 *    cancelling the leaf — those parts land TOP-LEFT and must NOT be passed
 *    through this module (callers of this rule are the 0x12 sites only).
 *  - The sprite join adds the def extents before the centring:
 *    `SP_DrawSpriteEff 0xc9f2c`: `add r2,sl,r2,asr #16 0xca150` (X = X0 +
 *    s16 extentX read 0xca02c via leaf 0xd2818), `add r3,r0,r3,asr #16
 *    0xca170`, anchor hard `mov ip,#0x12 0xca17c` — so a sprite part's box
 *    top-left = word + extent - half footprint.
 *
 *  Fail-closed like the rest of the pack: non-integer geometry throws; a
 *  negative size throws; nothing is ever guessed.
 */

import {
  ANCHOR_CENTER,
  ANCHOR_TOP_LEFT,
  scaledExtent,
  wideCenteredBox,
  wideFootprint,
} from '../../../../platform/primitives/anchors.js';

/** The engine anchor every wide leaf bakes (centre/centre, §0 of H9-wide.md). */
export const ROP4_WIDE_ANCHOR = ANCHOR_CENTER;
/** The anchor-9 pre-shift family (bg/kind-3/timer) — documented, never used here. */
export const ROP4_TL_ANCHOR_PRE = ANCHOR_TOP_LEFT;

/** Leaf C scaled extent arithmetic (`drawRegion 0x64150`): dst = src*scale/100. */
/**
* @param {any} srcPx
* @param {any} scalePct
* @returns {any}
*/
export function rop4ScaledExtent(srcPx, scalePct) {
  return scaledExtent(srcPx, scalePct, 'rop4 wide-anchor');
}

/** The post-scale, post-transpose FOOTPRINT of a wide part (H9 rule). */
/**
* @param {any} opts
* @returns {any}
*/
export function rop4WideFootprint(opts = {}) {
  return wideFootprint(opts, 'rop4 wide-anchor');
}

/** The DRAWN BOX of a wide part at anchor word (x, y). */
/**
* @param {any} x
* @param {any} y
* @param {any} dims
* @returns {any}
*/
export function rop4WideBox(x, y, dims = {}) {
  return wideCenteredBox(x, y, dims, 'rop4 wide-anchor');
}
