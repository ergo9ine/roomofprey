// @ts-check
/** minigame shared — split module (see facade for the full native-source header). */
import { alphaFraction } from '../../../../../platform/primitives/alpha-domains.js';
import { blitRop2Image } from '../rop2-draw.js';

/**
 * @typedef {Record<string, any>} MiniDrawOp
 * @typedef {Record<string, any>} MiniPlan
 * @typedef {Record<string, any>} MiniAssets
 * @typedef {Record<string, any>} MiniEnv
 * @typedef {Record<string, any>} MiniRun
 *
 * @typedef {object} EffectBlitSpec
 * @property {number} sx
 * @property {number} sy
 * @property {number} w
 * @property {number} h
 * @property {number} left
 * @property {number} top
 * @property {number} blend
 * @property {number} alpha255
 * @property {number} mirror
 * @property {number} rot
 *
 * @typedef {object} EffectBlitOptions
 * @property {number} [sx]
 * @property {number} [sy]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} left
 * @property {number} top
 * @property {number} [blend]
 * @property {number} [alpha255]
 * @property {number} [mirror]
 * @property {number} [rot]
 */


/* MiniGame_Render 0x686e0 `mov ip,#0x50` → DM_FillRectAlphaRGB @0x33d14 is a
 *  PERCENT slot (inlined ×255/100 divide 0x33d64..0x33de0, no clamp —
 *  _alpha-scales.md): the wash is 80% black. The value and its domain live in
 *  ONE place: contract.WASH_ALPHA_PCT (= 0x50, percent); the canvas fraction is
 *  always resolved through alphaFraction(op) from the FIELD NAME. */

/** The ONE alpha reader in this painter: returns the canvas fraction from the
 *  op's `*Pct`/`*255` field via the shared guard, or 1 when the op carries no
 *  alpha field (the native primitive has no alpha slot: DM_FillRectRGB
 *  0x36abc, DM_DrawImageClip, Gbm_DrawGbmImg). A bare legacy `alpha` field
 *  hits no name match and silently defaults — the tests pin that such fields
 *  are GONE from every emitted op.
 * @param {MiniDrawOp} d
 * @returns {number} */
export function alphaOf(d) {
  return Object.keys(d).some((k) => (k.endsWith('Pct') || k.endsWith('255')) && d[k] != null)
    ? alphaFraction(d, `rop2 minigame op ${d.op}`)
    : 1;
}


/** @type {(color: any) => string} */
export const rgbHex = (color) => {
  const n = Number.isInteger(color) ? color : 0xffffff;
  return `#${((n >> 16) & 255).toString(16).padStart(2, '0')}${((n >> 8) & 255).toString(16).padStart(2, '0')}${(n & 255).toString(16).padStart(2, '0')}`;
};


/* MiniGame_DrawPopUp @0x6573c frozen card geometry.
 *  Frame: MenuFrame_drawPopupFrame_XYWH(0, y, lcdW, h, mode 1, alpha% 0x50)
 *  (0x65818 `str r6(=1),[sp]` / 0x65810 `str ip(=0x50),[sp,#4]`) — the shared
 *  style-1 band frame (title.js paintRoP2PopupFrameStyle1).
 *  intro (popup 0): y = oy−0x5c (0x657c8), h 0xb9 (0x657b8);
 *  result (1|2):    y = oy−0x24 (0x65a44), h 0x3d (0x65a34).
 *  For BOTH, title y = y+0x11 and divider y = y+0x1e (0x657d0 `add ip,r1,
 *  #0x110000` / 0x657d4 `add r0,ip,#0xd0000`) — intro oy−0x4b / oy−0x3e,
 *  result oy−0x13 / oy−6 (the old result pair −0x1e/−0x18 was not derived
 *  from these instructions).
 *  Title: HF_SetColor(0xb67f4f) + HF_DrawTextAnchorH(ox, titleY, mode 1).
 *  Divider (0x65880..0x658d8, colour 0x343434): FillRect(ox−0x32, dY, 1, 3),
 *  FillRect(ox−0x31, dY+1, 0x61, 1), FillRect(ox+0x30, dY, 1, 3).
 *  intro body: HF_SetColor(0xab9576) + HF_DrawTextAnchorH2(ox, dY+0x14, wrap
 *  0x8c, mode 1) of text base+1 (0x658f0..0x65960), then white
 *  HF_DrawTextAnchorH2(ox, dY+0x14+10+lines·(HEIGHT_HAN+5), 0x8c) of base+2
 *  (lines = HF_GetLineCount(base+1, 0x8c) @0x65988; 0x659a4..0x659b0) and
 *  EventMgr_drawDnArrow(lcdW−0x14, oy+0x4d) (0x65adc..0x65ae8).
 *  result body: white HF_DrawTextAnchorH(ox, dY+6, mode 1) of base+3 (win) /
 *  base+4 (loss) (0x65a4c..0x65b90), arrow at (lcdW−0x14, oy+0xb). */
export const ROP2_MINI_POPUP = Object.freeze({
  titleRgb: '#b67f4f', bodyRgb: '#ffffff', introBodyRgb: '#ab9576', dividerRgb: '#343434', wrapW: 0x8c,
  lineStep: 11 + 5, // HEIGHT_HAN (0xa18ec = 11, onStartApp 0x2e6c8) + 5 (0x659ac)
  intro: Object.freeze({ x: 0, yRel: -0x5c, w: 240, h: 0xb9, alphaPct: 0x50, titleYRel: -0x4b, dividerYRel: -0x3e, bodyDy: 0x14, body2Dy: 10, arrowYRel: 0x4d }), // alphaPct PERCENT — drawPopupFrame_XYWH 0x62520 slot is 0..100 (0x657fc mov ip,#0x50 = 80%)
  result: Object.freeze({ x: 0, yRel: -0x24, w: 240, h: 0x3d, alphaPct: 0x50, titleYRel: -0x13, dividerYRel: -0x06, bodyDy: 6, arrowYRel: 0x0b }),
  divider: Object.freeze([
    Object.freeze({ dx: -0x32, dy: 0, w: 1, h: 3 }),
    Object.freeze({ dx: -0x31, dy: 1, w: 0x61, h: 1 }),
    Object.freeze({ dx: 0x30, dy: 0, w: 1, h: 3 }),
  ]),
  /* EventMgr_drawDnArrow @0x39ec4: i/IMG_GUI (_cGUIImage) child 0xe at x+4
   *  then 0xd at x, anchor 9, only while MainFrame[0] % 10 ≤ 4 (0x39efc). */
  arrow: Object.freeze({ record: 'i/IMG_GUI', glowChild: 0x0e, glowDx: 4, baseChild: 0x0d, anchor: 0x09, xFromRight: 0x14, blinkMod: 10, blinkVisibleMax: 4 }),
});


/** Balance art: i/IMG_MINI_06 child 1 (204×12) is the 17-frame countdown
 *  GAUGE clip and child 0 the 7×7 cursor (balance.js emits both); the two
 *  40×24 arrow buttons ARE i/IMG_MINI_06_T (child 0/1). */

/** Digi Press(0x64)/Press(0x65) = the OK/CLR button flashes, RESOLVED
 *  (Digi_Render 0x67714..0x67750 → DIGI_PRESS_GEOMETRY.ok()/.clr()): child 5
 *  25×14 @ (ox+0x0a, oy+0x36) and child 4 20×11 @ (ox−0x0d, oy+0x38), anchor 9
 *  TOP-LEFT — coinciding exactly with their checkTouchPoint zones (0x64668/
 *  0x6469c). Fallback for bare-digit flash ops; the module's own ops carry the
 *  fields directly (single source of truth: digi.js DIGI_PRESS_GEOMETRY). */
export const DIGI_FLAG_FLASH = Object.freeze({
  0x64: Object.freeze({ src: 'i/IMG_MINI_02', child: 5, x: 0x0a, y: 0x36, anchor: 0x09, mirror: 0x10, rot: 0 }),
  0x65: Object.freeze({ src: 'i/IMG_MINI_02', child: 4, x: -0x0d, y: 0x38, anchor: 0x09, mirror: 0x10, rot: 0 }),
});


/** i/IMG_STIMER (1 child, 77×9) = eleven 7×9 cells (width/11, 0x669a8):
 *  the timed renderers emit the tens/ones/cell-10 clips themselves
 *  (contract stimerDigitOps). Sprite record → atlas bindings: */
export const SPRITE_ATLAS = Object.freeze({
  's/SPR_MINI_00_0': 'i/IMG_MINI_00_0',
  's/SPR_MINI_04_0': 'i/IMG_MINI_04_0',
});


/* GameFrame_drawUI @0x42b0c (MiniGame_Render step 4 @0x686f0): early-returns
 *  while lcdH ≤ 300 (@0x42b2c `cmp r2,#0x12c0000 / ble`), then paints
 *  FillRectRGB bottom (0, lcdH−0x32, lcdW, 0x32, black) @0x42b34..0x42b60 and
 *  top (0, 0, lcdW, 0x32, black) @0x42b64..0x42b7c (live [r4,#0x4c]/#0x4e
 *  words), then the i/IMG_SPACE strip ONCE in the top bar (@0x42be8..0x42c10:
 *  x = [r4,#0x48] half-width, y = 0x32 − u16(GF+4) = the art's own height,
 *  anchor 0x11, effect-mirror byte 0x10) and ONCE V-mIRRORED in the bottom bar
 *  (@0x42c14..0x42c7c: y = [sp,#0x34] = lcdH−0x32, mirror byte 4 = vertical).
 *  The alpha slot is `(255 − 40·n) & 0xff` from the shared flash counter
 *  _iSpaceFrm (@0x42ba0..0x42bb8, decremented @0x42c80..0x42c90): the .bss
 *  starts 0 → the steady frame is fully opaque; the host feeds the live
 *  counter through env.spaceFrm (describeRoP2MinigameDraw) and steps it once
 *  per painted HUD frame. i/IMG_SPACE is host-owned art (GameFrame_loadRes
 *  @0x44ce8 loads it under the SAME H>300 guard): the painter DEGRADES
 *  silently when the bank is absent (like the font), because MiniGame_Render
 *  never fails the frame without it. */
export const ROP2_MINI_HUD = Object.freeze({
  cite: 'GameFrame_drawUI @0x42b0c, called by MiniGame_Render @0x686f0',
  minLcdH: 300, // @0x42b2c — drawUI paints NOTHING at or below this height
  bandH: 0x32, // the letterbox bars' height
  iconRecord: 'i/IMG_SPACE', // 240×24 (manifest record 91) — the strip is the icon
  iconAnchor: 0x11, // @0x42bc4/0x42c34 str ip — bit 0x10 centre-X, no vertical bit
  iconMirrorTop: 0x10, // @0x42bc8 identity
  iconMirrorBottom: 0x04, // @0x42c24 `mov r2,#4` — vertical flip (sprite.js mode table: 4=V, 8=H)
  iconAlpha255: 0xff, // the steady state (= the formula at frm 0; the live alpha rides the plan icons)
});


/**
 * @param {any} ctx
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
export function blit(ctx, image, x, y) {
  if (!image) return false;
  return blitRop2Image(ctx, image, x, y);
}


/** @type {(ctx: any) => boolean} */
export const canReadPixels = (ctx) => typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';


/** @type {(assets: any, src: string, child: number) => any} */
export const imgOf = (assets, src, child) => assets?.images?.[src]?.[child] ?? assets?.banks?.[src]?.[child] ?? null;
