// @ts-check
/** RoP4 room frame composition: `Map::DrawMap 0xa9dfc` run on a 400x240 RGB565
 *  surface (the native SDKGraphics surface) and converted to RGBA for the 2d
 *  canvas. The op plan, the photo/bgi arithmetic and every fill/mask raster are
 *  the verified ports in ./mapdraw.js + ./prim565.js (tests/rop4-parity-room-*).
 *
 *  `paintRoom4` is the single entry the boot paint uses:
 *   - the surface starts black (DrawMap's first op clears it, 0xa9e24);
 *   - the room photo lands at (viewX - curX, viewY - curY) inside the 360x240
 *     GameFrame (`Scene::InitVar 0xa7a04`: frameW = lcdW - 0x28), centred when
 *     the photo is narrower than the frame, scrolled otherwise;
 *   - object sprites are painted by the caller's `objects(fb, op)` hook in the
 *     565 domain so later map effects (fade/cover/tone/mask) land over them in
 *     the native order;
 *   - `cursor(fb, op)` is invoked at the native DrawCursor slot (before the
 *     state-arm effects, 0xaa700);
 *   - [P4-C28] `spriteRes(fb, op, frame)` paints DrawMap's slot sprite (the op89 cover wipe's edge, `roomSpriteRes4`) with the frame
 *     the call draws (`spriteMaxFrame` settles SP_DrawSpriteEff's clamp in the plan, mapdraw.js spriteResFrame4).
 *  `paintOutOfFrame4` is GameFrame::PreRender's out-of-frame fill, which the caller runs after its own room-layer draws.
 */
import { drawMap4, runMapOps4, stagedChildToBlitImage4, outOfFrameRects4 } from './map-draw.js';
import { createSurface4, pack565v4, fillRectColor4 } from './prim565.js';
import { Gfx } from './ui-gfx.js';
import { spDrawEff, spMaxFrame, spriteResource } from './ui-sprite.js';
import { prepareImage } from './ui565.js';
import { paintEvtSprUnit565 } from './effect-sprites.js';

export const ROP4_ROOM_LCD = Object.freeze({ w: 400, h: 240 });

/** [P4-C28] The cover wipe's sprite slot `[cam+0x28]` (its frame byte `[cam+0x68]` = slot + 0x40, its merger `[cam+0x6c]` = slot +
 *  0x44): Camera::SetEffCoverIn 0xa7d64 / SetEffCoverOut 0xa7e14 load it with SP_LoadSpriteRes(+0x28, def 0x5f8, image 0x5d4)
 *  (`mov r2,#0x5f0` / `add r2,r2,#8`, `mov r3,#0x5d0` / `add r3,r3,#4`: 0xa7da0-0xa7db8 and 0xa7e50-0xa7e68). */
export const ROP4_COVER_SPRITE = Object.freeze({ slot: 0x28, frameCell: 0x68, def: 0x5f8, img: 0x5d4 });

/** GameFrame rect (`GameFrame::InitValue 0x968c8`): 360x240 at the origin. */
/**
* @param {any} fx
* @returns {any}
*/
export function roomFrame4(fx) {
  const w = fx.frameW | 0;
  const h = fx.frameH | 0;
  return { x: fx.frameX | 0, y: fx.frameY | 0, w, h, cx: w >> 1, cy: h >> 1 };
}

/**
 * [P4-C28] The wipe slot's resource from the staged documents: the parsed definition `df1528_0` and the container its one relative
 * image names (`SP_LoadSpriteRes 0xcb094`: one relative image -> the image id itself, `cmp r3,#1` / `moveq` 0xcb0f4 / 0xcb10c ->
 * `df1492_0`). `gbm(child, sub)` is the part's image handle (GrpMgr::getGbm of the merger), `imageOf(rec, child)` the prepared 565
 * image (ui565.js prepareImage, cached).
 * @param {object} def the parsed `df1528_0` (spritedef.js)
 * @param {object} doc the staged `images/df1492_0.json`
 */
/**
* @param {any} def
* @param {any} doc
* @returns {any}
*/
export function coverResource4(def, doc) {
  const name = spriteResource(def, ROP4_COVER_SPRITE.img).containers[0];
  const children = Array.isArray(doc?.children) ? doc.children : null;
  if (!children || !children[0] || doc.asset !== name) throw new Error(`rop4 cover wipe: ${name} is not staged`);
  const prepared = new Map();
  return Object.freeze({
    def,
    children,
    name,
    gbm: /** @param {any} child @param {any} sub @returns {any} */ (child, sub) => {
      if (child !== 0) throw new RangeError(`rop4 cover wipe: part image ${child} is past the one relative image of df${ROP4_COVER_SPRITE.def}_0`);
      const c = children[sub];
      if (!c) throw new RangeError(`rop4 cover wipe: ${name} has no child ${sub}`);
      return { rec: name, child: sub, w: c.w, h: c.h };
    },
    imageOf: /** @param {any} rec @param {any} child @returns {any} */ (rec, child) => {
      if (rec !== name || !children[child]) throw new RangeError(`rop4 cover wipe: no ${rec} child ${child} in the slot`);
      if (!prepared.has(child)) prepared.set(child, prepareImage(children[child]));
      return prepared.get(child);
    },
  });
}

/**
 * [P4-C28] Map::DrawMap's slot sprites for paintRoom4. The cover wipe of op89 (states 5 / 6, `[cam+0x28]`) only: the state-21 slot
 * `[cam+0x70]` is loaded solely by Camera::SetEffScroll 0xa7ec4 (op 99: SetScreenEffect entry 0x8805c -> 0x88178 -> `b` 0x881c4;
 * no shipped script has op 99 and vm-rop4 has no case 99), so here it is never loaded: SP_DrawSpriteEff's null-merger exit (`cmp
 * r3,#0` 0xc9f44, `beq` 0xc9f64) draws nothing and leaves its frame byte alone.
 * @param {object} fx camera cells; `fx.coverLoaded === 1` while `[cam+0x28]` holds its merger (vm-rop4 cameraEnv4: SP_LoadSpriteRes
 *   0xcb094 sets it, ProcCamera's SP_FreeAll 0xa89b0 clears it)
 * @param {object|null} res coverResource4(...) (the staged df1528_0 + df1492_0); null while not fetched
 * @returns {{ coverWidth: number, spriteMaxFrame: Function, spriteRes: Function, receipt: () => (object|null) }}
 */
/**
* @param {any} fx
* @param {any} res
* @returns {any}
*/
export function roomSpriteRes4(fx, res) {
  const loaded = fx.coverLoaded === 1 && res !== null && res !== undefined;
  /** @type {any} */ let receipt = null;
  return {
    // DrawMap @0xaa444-@0xaa458: `ldr r0,[fp,#0x6c]` (the slot's merger) -> GrpMgr::getGbm(merger, 0) @0x9ad80 -> `ldrh r1,[r0]`: the
    // width of child 0 of the slot's first image (df1492_0: 58), read from the staged image, never a literal
    coverWidth: loaded ? res.children[0].w : 0,
    // SpriteMgr::SP_GetMaxFrame @0xc993c of the loaded slot: the clamp of mapdraw.js spriteResFrame4
    spriteMaxFrame: /** @param {any} slot @param {any} action @param {any} dir @returns {any} */ (slot, action, dir) => (loaded && slot === ROP4_COVER_SPRITE.slot ? spMaxFrame(res.def, action, dir) : null),
    // SP_DrawSprite_Res(g, cam + 0x28, action = s8 [cam+0xc0], dir 0, cam + 0x68, x, y, 0x12, -1, -1) @0xaa5b8 = SP_DrawSpriteEff(g,
    // slot, [slot+0x44], ..., flip 0) @0xca458: the verified uisprite.js spDrawEff player, its leaves painted by effect-sprites.js
    // paintEvtSprUnit565 (region / turned leaves with their alpha and blend slot); byte-exact against the original
    // (tests/rop4-parity-room-drawmap.test.js)
    spriteRes: /** @param {any} fb @param {any} op @param {any} frame @returns {any} */ (fb, op, frame) => {
      if (!loaded || op[1] !== ROP4_COVER_SPRITE.slot) return;
      const g = new Gfx();
      spDrawEff(g, res.def, res.gbm, op[2], op[3], { value: frame }, op[5], op[6], op[8], op[9], false);
      const done = paintEvtSprUnit565(fb, g.ops, res.imageOf);
      receipt = {
        slot: ROP4_COVER_SPRITE.slot, def: `df${ROP4_COVER_SPRITE.def}_0`, image: res.name, width: res.children[0].w,
        action: op[2], frame, x: op[5], y: op[6], parts: done.parts, painted: true,
      };
    },
    receipt: () => receipt,
  };
}

/**
 * @param {any} color
 * @returns {any}
 */
function bgColorToGray24(color) {
  const c = color & 0xffffff;
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  const y = Math.min(255, ((r * 3) + (g * 4) + b) >> 3);
  return (y << 16) | (y << 8) | y;
}

/**
 * @param {object} p
 * @param {object} p.fx        camera cells (`createRoP4CameraFx` / CAM4_CELLS)
 * @param {object} p.bgChild   staged photo child (palette + pixelsB64)
 * @param {number} [p.bgColor] `[map+0x74]` (DrawBgi fill colour)
 * @param {Function} [p.objects] (fb, op) object-layer painter
 * @param {Function} [p.cursor]  (fb, op) cursor painter
 * @param {Function} [p.spriteRes] (fb, op, frame) cover/state-21 sprite painter, called only for a call that draws (frame !== null)
 * @param {Function} [p.spriteMaxFrame] (slot, action, dir) -> SP_GetMaxFrame of a loaded slot, or null (mapdraw.js spriteResFrame4)
 * @param {number} [p.coverWidth] cover-wipe sprite width (SP_DrawSprite_Res art)
 * @param {{x:number,y:number}} [p.cursorPos] world cursor (flash-light centre)
 * @param {boolean} [p.gray]     apply ARM32 ChangeGrayPal (0x9c6b8) to room image & bgColor
 */
/**
* @param {any} opts
* @returns {any}
*/
export function paintRoom4({
  fx, bgChild, bgColor = 0, objects = null, cursor = null, spriteRes = null, spriteMaxFrame = null,
  coverWidth = 0, cursorPos = { x: 0, y: 0 }, drawCursor = false, gray = false, patchPolicy = null,
}) {
  const isGray = Boolean(gray || fx?.grayScale);
  const fb = createSurface4(ROP4_ROOM_LCD.w, ROP4_ROOM_LCD.h);
  const bgImage = bgChild ? stagedChildToBlitImage4(bgChild, { gray: isGray }) : null;
  const effectiveBgColor = isGray && bgColor ? bgColorToGray24(bgColor) : bgColor;
  const map = { imgW: bgChild ? bgChild.w : 0, imgH: bgChild ? bgChild.h : 0, bgColor: effectiveBgColor };
  /** @type {any[]} */ const spriteFrames = [];
  const ops = drawMap4(fx, {
    lcdW: ROP4_ROOM_LCD.w, lcdH: ROP4_ROOM_LCD.h, frame: roomFrame4(fx),
    imageReady: bgImage !== null, drawCursor, cursor: cursorPos, coverWidth, spriteMaxFrame, spriteFrames,
    patchPolicy,
  });
  let k = 0;
  const paintSprite = spriteRes === null ? null : /** @param {any} surface @param {any} op @returns {any} */ (surface, op) => {
    const frame = spriteFrames[k];
    k += 1;
    if (frame !== null && frame !== undefined) spriteRes(surface, op, frame);
  };
  runMapOps4(fb, ops, fx, map, { bgImage, objects, cursor, spriteRes: paintSprite });
  return { fb, ops, spriteFrames };
}

/** [P4-C28] GameFrame::PreRender's out-of-frame fills 0x96664-0x966e8 (mapdraw.js outOfFrameRects4) on a 565 surface. */
/**
* @param {any} fb
* @param {any} fx
* @param {any} lcd
* @returns {any}
*/
export function paintOutOfFrame4(fb, fx, lcd = ROP4_ROOM_LCD) {
  for (const [x, y, w, h] of outOfFrameRects4(roomFrame4(fx), lcd)) fillRectColor4(fb, x, y, w, h, 0xff000000);
}

/** RGB565 surface -> RGBA bytes (alpha 255), 5/6-bit replicate expansion. */
/**
* @param {any} fb
* @param {any} out
* @returns {any}
*/
export function surface565ToRgba4(fb, out) {
  const n = fb.w * fb.h;
  for (let i = 0; i < n; i += 1) {
    const v = fb.px[i];
    const r = (v >> 11) & 0x1f; const g = (v >> 5) & 0x3f; const b = v & 0x1f;
    const o = i * 4;
    out[o] = (r << 3) | (r >> 2);
    out[o + 1] = (g << 2) | (g >> 4);
    out[o + 2] = (b << 3) | (b >> 2);
    out[o + 3] = 255;
  }
  return out;
}

/** RGBA sprite pixel -> 565 word (the inverse of the staged expansion). */
/**
* @param {any} r
* @param {any} g
* @param {any} b
* @returns {any}
*/
export function rgbaTo565(r, g, b) { return pack565v4(r, g, b); }
