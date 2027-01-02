// @ts-check
/** RoP4 room particle blit: the paint callback `DrawParticleObject 0xbdb00`
 *  (`SpriteMgr::SP_DrawSprite_Res 0xca404` over the par record's sprite) on the
 *  400x240 RGB565 room surface.
 *
 *  The record's sprite is `SP_LoadSpriteRes(def 1470 + id, image container 1460 + id)`
 *  (`Objects::LoadObject 0xbd29c-0xbd2bc`): action 0, dir 0, frame byte = record+0x44,
 *  anchor 0x12, override mode -1, override opacity = `UM_change255Alpha(percent)`.
 *  `SpriteMgr::SP_DrawSpriteEff 0xc9f2c` (ported by uisprite.js `spDrawEff`) turns
 *  every part of the frame into a `GrpMgr::DrawEffect 0x9e6d4` (the override alpha
 *  replaces the part's own alpha byte, the part's byte4 >> 2 stays the blend mode),
 *  `uigfx.js` normalizes that into the `SDKGraphics::drawRegion` leaf and
 *  `ui565.js` `Fb565` rasters it byte-exact (blend table lerped by the alpha).
 *
 *  Verified against the shipped routine on a real 565 surface by
 *  tests/rop4-parity-resources.test.js (tools/rop-audit/rop4-particle-cpu.py paint).
 */
import { Gfx } from './ui-gfx.js';
import { spDrawEff } from './ui-sprite.js';
import { Fb565, prepareImage } from './ui565.js';
import { ROP4_PAR_IMG_BASE } from '../../domain/room-particles.js';

/**
 * @param {Map<string, {children: object[]}>} pixels staged pixel assets by name
 *   (`df<1460 + id>_0`)
 * @param {Map<number, object>|((id:number)=>object|null)} defs parsed sprite definitions
 *   (`parseRoP4SpriteDef` of df(1470 + id)_0) by par id
 * @returns {{ paint(surface:{w:number,h:number,px:Uint16Array}, item:object, x:number, y:number, alpha255:number): boolean }}
 */
/**
* @param {any} pixels
* @param {any} defs
* @returns {any}
*/
export function createParRaster4(pixels, defs) {
  const defOf = typeof defs === 'function' ? defs : /** @param {any} id @returns {any} */ (id) => defs.get(id) ?? null;
  const prepared = new Map();
  const preparedChild = /** @param {any} name @param {any} child @returns {any} */ (name, child) => {
    const key = `${name}#${child}`;
    if (!prepared.has(key)) {
      const doc = pixels.get(name);
      const staged = doc?.children?.[child];
      if (!staged) throw new RangeError(`rop4 parpaint: ${name} child ${child} is not staged`);
      prepared.set(key, prepareImage(staged));
    }
    return prepared.get(key);
  };
  const handleOf = /** @param {any} name @param {any} child @returns {any} */ (name, child) => {
    const doc = pixels.get(name);
    const staged = doc?.children?.[child];
    if (!staged) throw new RangeError(`rop4 parpaint: ${name} child ${child} is not staged`);
    return { w: staged.w, h: staged.h, rec: name, child };
  };
  const views = new WeakMap();
  const fbOf = /** @param {any} surface @returns {any} */ (surface) => {
    let fb = views.get(surface);
    if (!fb) {
      fb = new Fb565(surface.w, surface.h, surface.px);
      views.set(surface, fb);
    }
    return fb;
  };
  return {
    /** @param {any} surface @param {any} item @param {any} x @param {any} y @param {any} alpha255 @returns {any} */ paint(surface, item, x, y, alpha255) {
      const def = defOf(item.id);
      if (!def) return false;
      const fb = fbOf(surface);
      const g = new Gfx({
        width: surface.w,
        height: surface.h,
        sink: {
          /** @param {any} op @returns {any} */ op(op) {
            if (op.op !== 'region' && op.op !== 'region2') throw new RangeError(`rop4 parpaint: leaf ${op.op} is not used by the par sprites`);
            const img = preparedChild(op.rec, op.child);
            fb.alpha = op.alpha;
            fb.blendMode = op.mode;
            if (op.op === 'region') fb.drawRegion(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.anchor);
            else fb.drawRegionScaled(img, op.sx, op.sy, op.w, op.h, op.t, op.x, op.y, op.pctW, op.pctH, op.anchor);
            fb.alpha = 0xff;
            fb.blendMode = 0;
          },
        },
      });
      const ref = { value: item.ctr };
      // spriteResource(def, imgId): one relative image -> the container IS imgId (@0xcb0f4)
      const n = def.relImages.length;
      const gbm = /** @param {any} child @param {any} sub @returns {any} */ (child, sub) => {
        const rel = def.relImages[child];
        if (rel === undefined) throw new RangeError(`rop4 parpaint: part child ${child} has no relative image`);
        return handleOf(`df${n === 1 ? ROP4_PAR_IMG_BASE + item.id : rel + ROP4_PAR_IMG_BASE + item.id}_0`, sub);
      };
      spDrawEff(g, def, gbm, 0, 0, ref, x, y, -1, alpha255, false);
      item.ctr = ref.value;
      return true;
    },
  };
}
