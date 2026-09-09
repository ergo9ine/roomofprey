/** RoP4 room object runtime: `Objects::DrawObjects @0xbc4bc` / `DrawObject @0xbbb34`
 *  for the animated sprite kinds (1 colAni, 2 ncolAni), with the object records the
 *  native keeps (0x1c bytes each) and the per-draw animation state machine.
 *
 *  Guest authority `libroomofprey4.arm32`; replayed against the ORIGINAL ARM code by
 *  tests/rop4-parity-room-objects.test.js (tools/rop-audit/rop4-room-cpu.py objects).
 *
 *  Records (`BaseObj` / `AniObj`): +0 x s16, +2 y s16, +4 imgIdx, +6 type, +0xa show,
 *  +0x16 action (motion), +0x17 dir, +0x18 stop (1 loop, 0 play once, -1 finished),
 *  +0x19 frame. `Scene::ObjectAutoSet @0xa7ba0` (GameData::SetColAniObjIdx @0x934d0,
 *  SetColAniObjMotIdx @0x9337c and the ncol twins) loads show + motion from the
 *  GameData bit arrays through `Objects::SetMotion @0xbb3bc` (frame := 0, action :=
 *  mot, stop := 1).
 *
 *  Draw order: kinds 1..5 in turn (`DrawObjects` loop r4 = 1..5, counts `[map+0]
 *  colAni, [map+1] ncolAni, [map+2] zones, [map+3] doors, [map+4] par`); only kinds
 *  1, 2 and 5 reach pixels (`DrawObject` @0xbbb74/@0xbbb78/@0xbbb80 return for zones
 *  and doors). Kind 5 (particles, `Particle::Process/Paint`) is NOT modelled here.
 *
 *  The sprite parts themselves are `SP_DrawSpriteEff @0xc9f2c` (the plain path
 *  SP_DrawSprite @0xca4bc passes effect = -1): the part walk is the same code the UI
 *  uses (`uisprite.js spDrawAuto`), with the image container `imgBase + relImage`.
 */
import { spDrawEff, spMaxFrame, spriteResource } from './uisprite.js';
import { Gfx } from './uigfx.js';
import { prepareImage } from './ui565.js';
import { spriteActionCount, spriteColRect } from './spritedef.js';
import { createObjects4, objectAutoSet4, objectsSetMotion4, objectsSetShow4 } from '../../game/rop4/objstate4.js';

export { createObjects4, objectAutoSet4, objectsSetMotion4, objectsSetShow4 };

const S8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
const S16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const U16 = (v) => v & 0xffff;

export const OBJ4_COL_IMG_BASE = 614; // colAni image container 614 + imgIdx (@0xbd038-06c)
export const OBJ4_NCOL_IMG_BASE = 1262; // ncolAni image container 1262 + imgIdx (@0xbd130-164)

/** `Objects::GetEvtObjectCol(which, kind, idx) @0xbc164` for kinds 1 / 2 / 5 (zones and
 *  doors are rectangles that never draw). `spr` = the sprite resource (or null). */
function evtObjectCol(which, kind, rec, spr) {
  if (kind === 1 || kind === 2) {
    const rect = spr && spr.def ? spriteColRect(spr.def, S8(rec.action)) : null;
    if (kind === 1) {
      const c = rect ?? { x: 0, y: 0, w: 0, h: 0 };
      if (which === 0) return S16(rec.x + c.x);
      if (which === 1) return S16(rec.y + c.y);
      if (which === 2) return c.w;
      return c.h;
    }
    if (which === 0) return rec.x;
    if (which === 1) return rec.y;
    return 0;
  }
  return 0;
}

/**
 * `Objects::DrawObjects(g, offX, offY, right, bottom, kindArg, alpha) @0xbc4bc`.
 * @param {object} rt     createObjects4()
 * @param {object} cam    camera cells (shakeX / shakeY / mapReverse)
 * @param {object} args   { offX, offY, right, bottom, kindArg = -1, alpha = 0xff }
 * @param {object} env    { sprite(kind, imgIdx) -> {def, containers} | null (uisprite.js spriteResource),
 *                          gfx: Gfx (uigfx.js), images: {handle(container, subIdx)},
 *                          cvar: {colAni: s8, par: s8, flags: u8} }
 * @returns {number} sprites drawn (parts submitted)
 */
export function drawObjects4(rt, cam, args, env) {
  const offX = U16(args.offX);
  const offY = U16(args.offY);
  const right = S16(args.right);
  const bottom = S16(args.bottom);
  const kindArg = S8(args.kindArg ?? -1);
  let alpha = S16(args.alpha ?? 0xff);
  let mode;
  if (kindArg !== -1) mode = kindArg & 0xff;
  else if (cam.mapReverse === 0) { alpha = 0xff; mode = 0xff; } else { alpha = 0xff; mode = 0x11; }
  mode = S8(mode);
  const sx = S8(cam.shakeX);
  const sy = S8(cam.shakeY);
  const curX = S16(cam.curX);
  let drawn = 0;
  for (let kind = 1; kind <= 5; kind += 1) {
    const count = rt.counts[kind === 1 ? 0 : kind === 2 ? 1 : kind === 3 ? 2 : kind === 4 ? 3 : 4];
    const recs = kind === 1 ? rt.col : kind === 2 ? rt.ncol : null;
    for (let i = 0; i < count; i += 1) {
      const rec = recs ? recs[i] : null;
      if (!rec) continue; // zones / doors / par: no pixels from this port
      const spr = env.sprite(kind, rec.imgIdx);
      const X = U16(rec.x);
      const Y = U16(rec.y);
      const rX = U16(evtObjectCol(0, kind, rec, spr) + X); // r8 = col0 + X (@0xbc674)
      const c1 = U16(evtObjectCol(1, kind, rec, spr));
      const c2 = U16(evtObjectCol(2, kind, rec, spr));
      const c3 = U16(evtObjectCol(3, kind, rec, spr));
      // the cull test @0xbc59c-0xbc608 (kinds 1/2/5 are draw-eligible @0xbc5f8)
      let draw = true;
      if (!(curX <= S16(rX))) {
        const rXW = S16(rX + c2);
        const yTop = S16(Y + c1);
        let toBottomCheck = true;
        if (right > rXW) {
          if (S16(cam.curY) <= yTop) toBottomCheck = false; // -> @0xbc5f8
        }
        if (toBottomCheck) {
          if (bottom <= S16(Y + c1 + c3)) draw = false; // @0xbc5e4-0xbc5f4 -> @0xbc608
        }
      }
      if (!draw) continue;
      const x = S16(X + S16(offX + sx));
      const y = S16(Y + S16(offY + sy));
      drawn += drawObject4(rt, rec, kind, x, y, mode, alpha, false, spr, env);
    }
  }
  return drawn;
}

/** `Objects::DrawObject(g, kind, idx, x, y, mode, alpha, noAdvance) @0xbbb34`, kinds 1 and 2. */
export function drawObject4(rt, rec, kind, x, y, mode, alpha, noAdvance, spr, env) {
  if (!rec.show) return 0;
  // kind 2 (ncolAni, arm @0xbbc18) carries the `_cVar+0x18` gate @0xbbc44; kind 1 (colAni, arm @0xbbd68) does not
  if (kind === 2 && S8(env.cvar.colAni) === 0) return 0;
  if (!spr || !spr.def) return 0;
  const def = spr.def;
  if (kind === 1 && S8(rec.action) >= spriteActionCount(def)) return 0; // @0xbbdb4-0xbbdd4
  const frameRef = { value: S8(rec.frame) };
  let parts = 0;
  const gbm = (child, subIdx) => {
    const name = spr.containers[child];
    if (name === undefined) throw new RangeError(`rop4 objectrt: part child ${child} has no image container`);
    parts += 1;
    return env.images.handle(name, subIdx);
  };
  // SP_DrawSprite (effect -1/-1) when mode == -1, else SP_DrawSpriteEff(mode, alpha) (map-reverse 0x11)
  spDrawEff(env.gfx, def, gbm, S8(rec.action), S8(rec.dir), frameRef, x, y, mode === -1 ? -1 : mode, mode === -1 ? -1 : alpha, false);
  rec.frame = frameRef.value & 0xff; // Eff stores the reset frame back through the pointer
  if (noAdvance) return parts;
  if (kind === 2) {
    if (((env.cvar.flags ?? 0) & 1) === 0) rec.frame = (rec.frame + 1) & 0xff; // `_cVar+0xc` bit 0 @0xbbcf0
    if (S8(rec.stop) !== 0) return parts;
    const maxF = spMaxFrame(def, S8(rec.action), S8(rec.dir));
    if (S8(rec.frame) <= maxF) return parts;
    rec.stop = 0xff; // @0xbbd60: latch only (no clamp, no skip once latched)
    return parts;
  }
  if (S8(rec.stop) === -1) return parts; // @0xbbe4c
  rec.frame = (rec.frame + 1) & 0xff; // @0xbbe58
  if (S8(rec.stop) !== 0) return parts;
  const maxF = spMaxFrame(def, S8(rec.action), S8(rec.dir));
  if (S8(rec.frame) <= maxF) return parts;
  rec.stop = 0xff;
  rec.frame = maxF & 0xff; // @0xbbed0 strb r0,[r4,#0x19]
  return parts;
}

/** The 0x1c-byte record block (for the parity compare): x y imgIdx type idx show .. evt action dir stop frame. */
export function objectRecordsHex4(recs) {
  let s = '';
  for (const r of recs) {
    const b = new Uint8Array(0x1c);
    const dv = new DataView(b.buffer);
    dv.setInt16(0, r.x, true);
    dv.setInt16(2, r.y, true);
    dv.setUint16(4, r.imgIdx, true);
    b[6] = r.kind;
    b[0xa] = r.show;
    b[0x16] = r.action & 0xff;
    b[0x17] = r.dir & 0xff;
    b[0x18] = r.stop & 0xff;
    b[0x19] = r.frame & 0xff;
    for (const v of b) s += v.toString(16).padStart(2, '0');
  }
  return s;
}

/**
 * The draw environment `drawObjects4` needs, bound to a 565 surface.
 * @param {object} p
 * @param {object} p.fb      Fb565 (ui565.js) over the room surface
 * @param {Function} p.defOf (kind, imgIdx) -> parsed sprite definition | null
 * @param {Function} p.docOf (container name) -> staged image document {children} | null
 * @param {object} [p.cvar]  `_cVar` gates: colAni (+0x18), par (+0x17), flags (+0xc)
 * @returns {object} env for drawObjects4 plus `stats` ({ unsupported, missing })
 */
export function makeObjectEnv4({ fb, defOf, docOf, cvar = { colAni: 1, par: 1, flags: 0 }, imageCache = new Map() }) {
  const stats = { unsupported: 0, missing: [] };
  const childOf = (name, child) => {
    const doc = docOf(name);
    const c = doc?.children?.[child];
    if (!c) { stats.missing.push(`${name}#${child}`); return null; }
    return c;
  };
  const prepared = (name, child) => {
    const key = `${name}#${child}`;
    if (!imageCache.has(key)) {
      const c = childOf(name, child);
      imageCache.set(key, c ? prepareImage(c) : null);
    }
    return imageCache.get(key);
  };
  const sink = {
    op: (o) => {
      const img = prepared(o.rec, o.child);
      if (!img) return;
      fb.alpha = o.alpha; fb.blendMode = o.mode;
      if (o.op === 'region') fb.drawRegion(img, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.anchor);
      else if (o.op === 'region2') fb.drawRegionScaled(img, o.sx, o.sy, o.w, o.h, o.t, o.x, o.y, o.pctW, o.pctH, o.anchor);
      else stats.unsupported += 1; // drawRegionRotate (90 / 270 parts) is not rendered
      fb.alpha = 0xff; fb.blendMode = 0;
    },
  };
  return {
    cvar,
    gfx: new Gfx({ sink }),
    stats,
    images: {
      handle: (name, child) => {
        const c = childOf(name, child);
        return { rec: name, child, w: c ? c.w : 0, h: c ? c.h : 0 };
      },
    },
    sprite: (kind, imgIdx) => {
      const def = defOf(kind, imgIdx);
      return def ? spriteResource(def, (kind === 1 ? OBJ4_COL_IMG_BASE : OBJ4_NCOL_IMG_BASE) + imgIdx) : null;
    },
  };
}
