// @ts-check
/** GAME-PACK 4 (RoP4) op81 title card: the draw half of `EventMgr::DrawShowTitle 0x8290c` as leaf calls, and their 565 paint.
 *
 *  Native (libroomofprey4.arm32; B-S10 design, section 1):
 *  - LoadShowTitle 0x81058 loads the card as a sprite resource: `SP_LoadSpriteRes(+0x190, def 0x600, image 0x5dc)` 0x8108c, i.e.
 *    the definition df1536_0 over its single relative image, the container df1500_0 (`spriteResource(def, 0x5dc)`).
 *  - DrawShowTitle (EventMgr::PostRender 0x8a540, once per frame while +0x18c != 0xff) draws ONE frame:
 *    `SP_DrawSprite_Res(g, +0x190, action, 0, &frame, x = s16[view+0xa], y = s16[view+0xc] + s16[view+0x10], 0x12, -1, -1)` 0x82990,
 *    view = the camera struct `[_cGVar+0x98]` (viewX / viewY / viewH); then, on the action motion + 1 only (0x829b0-0x829c0),
 *    `EFont::SetColor(0xdcd3b5)` 0x82a84 (literal 0x82adc) and `EFont::DrawText(viewX + 0xd, viewY + viewH - 0x14, name)` 0x82ac0,
 *    the name being the char* at +4 of the room's 12-byte CSV row (`mla` 0x82aa4, `ldr [r3,#4]` 0x82abc).
 *  - The phase / action / frame step is the VM's (vm-rop4 drawShowTitle4); this module only draws a frame it is given.
 *  The leaf records equal the original's draw list under unicorn (tests/rop4-showtitle-paint.test.js). Pure: no DOM, no fetch.
 */
import { Gfx } from './ui-gfx.js';
import { spDrawEff } from './ui-sprite.js';
import { drawSDKString } from './e-font.js';
import { paintOps565 } from './mx-text.js';

/** The card's resource ids (`mov r2,#0x600` 0x81088; `mov r3,#0x5d0` 0x81074 + `add #0xc` 0x8107c) and its one container. */
export const ROP4_SHOWTITLE_DEF = 0x600;
export const ROP4_SHOWTITLE_IMG = 0x5dc;
export const ROP4_SHOWTITLE_CONTAINER = 'df1500_0';
/** `EFont::SetColor` literal of the name line (0x82adc). */
export const ROP4_SHOWTITLE_TEXT_COLOR = 0xdcd3b5;

const hexOf = /** @param {any} bytes @returns {any} */ (bytes) => Array.from(bytes, /** @param {any} b @returns {any} */ (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The leaf calls of one DrawShowTitle draw.
 * @param {object} p
 * @param {object} p.def the parsed df1536_0 definition (render/rop4/spritedef.js)
 * @param {object[]} p.children the staged df1500_0 children (`{ w, h, ... }`)
 * @param {number} p.action the card action of the frame (+0x18d)
 * @param {number} p.frame the card frame of the frame (+0x1d0)
 * @param {{x:number, y:number, h:number}} p.view the live camera view (viewX, viewY, viewH)
 * @param {Uint8Array|null} [p.name] the room name's CP949 bytes when the frame draws it (action motion + 1), else null
 * @returns {object[]} `{ op: 'region' | 'region2' | 'rot', rec, child, sx, sy, w, h, t, x, y, [pctW, pctH,] anchor, alpha, mode }`
 *   records (uigfx.js), then `{ op: 'text', x, y, w, hex, args }` (the uitext.js DrawText leaf) when a name is drawn.
 */
/**
* @param {any} opts
* @returns {any}
*/
export function showTitleCardOps({ def, children, action, frame, view, name = null }) {
  if (!def || !Array.isArray(def.actions)) throw new TypeError('rop4 showtitle: the df1536_0 definition is required');
  if (!Array.isArray(children)) throw new TypeError(`rop4 showtitle: the ${ROP4_SHOWTITLE_CONTAINER} children are required`);
  for (const k of ['x', 'y', 'h']) {
    if (!Number.isInteger(view?.[k])) throw new TypeError(`rop4 showtitle: view.${k} must be an integer (the live camera view)`);
  }
  const g = new Gfx();
  const gbm = /** @param {any} child @param {any} sub @returns {any} */ (child, sub) => {
    if (child !== 0) throw new RangeError(`rop4 showtitle: part image ${child} is past the single relative image of df1536_0`);
    const c = children[sub];
    if (!c) throw new RangeError(`rop4 showtitle: ${ROP4_SHOWTITLE_CONTAINER} has no child ${sub}`);
    return { rec: ROP4_SHOWTITLE_CONTAINER, child: sub, w: c.w, h: c.h };
  };
  spDrawEff(g, def, gbm, action, 0, { value: frame }, view.x, view.y + view.h, -1, -1, false);
  const ops = g.ops.map(/** @param {any} o @returns {any} */ (o) => ({ ...o }));
  if (name !== null && name !== undefined) {
    ops.push({
      op: 'text', x: view.x + 0xd, y: view.y + view.h - 0x14, w: 1000, hex: hexOf(name),
      args: [0, 0, name.length, 0, ROP4_SHOWTITLE_TEXT_COLOR, 0, 0, 0, 0],
    });
  }
  return ops;
}

/**
 * Paint the leaf calls of one card frame onto a 565 framebuffer (render/rop4/ui565.js Fb565): the region / rotate / stretch leaves
 * with their alpha and blend slot (as the event presenter paints them), the name through the MX glyphs.
 * @param {object} fb the Fb565 (its `data` is the frame's 565 surface)
 * @param {object[]} ops showTitleCardOps
 * @param {{ imageOf: (child:number)=>object, font?: object|null }} env `imageOf` = prepareImage of the df1500_0 child
 * @returns {{ parts: number, glyphs: number }}
 */
/**
* @param {any} fb
* @param {any} ops
* @param {any} opts
* @returns {any}
*/
export function paintShowTitleCard565(fb, ops, { imageOf, font = null }) {
  let parts = 0;
  let glyphs = 0;
  for (const op of ops) {
    if (op.op === 'region' || op.op === 'region2' || op.op === 'rot') {
      fb.alpha = op.alpha;
      fb.blendMode = op.mode;
      const img = imageOf(op.child);
      if (op.op === 'region') fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
      else if (op.op === 'rot') fb.drawRegionRotate(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
      else fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
      fb.alpha = 0xff;
      fb.blendMode = 0;
      parts += 1;
    } else if (op.op === 'text') {
      if (!font) throw new Error('rop4 showtitle: the native MX font is not installed (the room name cannot be drawn)');
      const bytes = Uint8Array.from(op.hex.match(/../g) ?? [], /** @param {any} x @returns {any} */ (x) => parseInt(x, 16));
      const [start, , end, mode, fcolor, bcolor, sb, fp, b3] = op.args;
      const d = drawSDKString(bytes, {
        x: op.x, y: op.y, width: op.w, start, end, mode, fcolor, bcolor, sb, fp, b3, mx: { mode: 0, fore: fcolor, bold: bcolor },
      });
      glyphs += paintOps565(fb.data, fb.width, fb.height, font, bytes, d.ops, null, 0xff);
    } else {
      throw new RangeError(`rop4 showtitle: the card has no ${op.op} leaf (df1536_0 parts are unscaled)`);
    }
  }
  return { parts, glyphs };
}
