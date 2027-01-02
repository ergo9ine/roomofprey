// @ts-check
/** GAME-PACK 4 (RoP4) room `par` objects: the native particle layer of a room
 *  (`Objects::LoadObject 0xbcf78` kind 5, `Objects::DrawObject 0xbbb34`).
 *
 *  Native shape:
 *   - LoadObject builds, per `par` placement i of the A-band map file (x, y, id),
 *     one `Particle::CreateFrom 0xc1768` over the `ptb2` table df(1481 + id)_0
 *     (`add r0,#1472; add r0,#9` 0xbd260-264) with the callback `DrawParticleObject
 *     0xbdb00` and a 76-byte record whose sprite is `SP_LoadSpriteRes(def 1470 + id,
 *     image container 1460 + id)` (0xbd29c-0xbd2bc). A table that lacks the magic
 *     yields no particle.
 *   - Map::DrawMap -> DrawObjects 0xbc4bc runs the kinds 1..5 in order; for kind 5
 *     every par record whose cull test passes (see parDrawn4) reaches DrawObject:
 *     the particle option byte `_cVar[0x17]` must be set (0xbbb98), the record's
 *     show byte (`BaseObj::GetObjShow 0xbb10c`) must be set, the record's sprite
 *     loaded; then `[Objects+0x24] := idx`, `Particle::ResetTarget` when the +0xd
 *     flag is set, `Particle::Process`, `Particle::Paint(x + offX + shakeX,
 *     y + offY + shakeY)` (0xbbbf8-0xbbc14).
 *   - The paint callback `DrawParticleObject` converts the percent opacity with
 *     `UtilMgr::UM_change255Alpha 0xd28fc`, draws the record's sprite (action 0,
 *     dir 0, frame byte = record+0x44, anchor 0x12, override mode -1, override alpha
 *     = the converted opacity) through `SP_DrawSprite_Res 0xca404` and bumps the
 *     frame byte (0xbdbb0).
 *
 *  Pure: no DOM, no images. The host supplies the table bytes and the paint sink.
 */
import { createParticle, processParticle, paintParticle, resetTarget, ROP4_FX } from './particles.js';

export const ROP4_PAR_TABLE_BASE = 1481; // df(1481 + id)_0, the ptb2 table
export const ROP4_PAR_DEF_BASE = 1470; // sprite definition df(1470 + id)_0
export const ROP4_PAR_IMG_BASE = 1460; // image container df(1460 + id)_0

const s16 = /** @param {any} v */ (v) => ((v & 0xffff) << 16) >> 16;
const u16 = /** @param {any} v */ (v) => v & 0xffff;

/** UtilMgr::UM_change255Alpha 0xd28fc: pct * 255 / 100 (truncating), & 0xff. */
/** @param {any} pct */
export function change255Alpha4(pct) {
  const x = Math.imul(s16(pct), 255);
  return (Math.trunc(x / 100)) & 0xff;
}

/** The kind-5 cull of Objects::DrawObjects 0xbc59c-0xbc608. A par record has no
 *  collision cell: GetEvtObjectCol(5, 0..3) returns (the record's own x, y, 3, 3)
 *  (0xbc1c4 -> BaseObj::GetX, 0xbc1c8 -> GetY, 0xbc264 -> 3), so the box is
 *  (2x, 2y, 3, 3). The record is SKIPPED iff curX > left AND (right <= left + 3 OR
 *  curY > top) AND bottom <= top + 3, all on s16 values. `cam` carries the camera
 *  cells (curX [cam+0x16], curY [cam+0x18], ldrsh 0xbc59c / 0xbc5d4); right / bottom are
 *  the DrawObjects arguments (curX + viewW, curY + viewH; ldrsh 0xbc4d0 / 0xbc4e0). */
/** @param {any} cam @param {any} right @param {any} bottom @param {any} x @param {any} y */
export function parDrawn4(cam, right, bottom, x, y) {
  const left = s16(u16(x) + s16(x));
  const top = u16(u16(y) + s16(y));
  if (s16(cam.curX) <= left) return true; // @0xbc5a8 ble
  const xr = s16(u16(left) + 3);
  if (!(s16(right) <= xr) && s16(cam.curY) <= s16(top)) return true; // @0xbc5e0 ble
  return !(s16(bottom) <= s16(top + 3)); // @0xbc5f4: ble -> skip
}

/**
 * Builds the particle set of a room.
 * @param {{x:number,y:number,imgIdx:number}[]} placements `parOf(mapFile)`
 * @param {(id:number)=>Uint8Array|null} tableOf bytes of df(1481 + id)_0
 * @param {(item:object, x:number, y:number, alpha255:number)=>void} paint the
 *   SP_DrawSprite_Res sink: `item.ctr` is the record's frame byte (read before
 *   the call, bumped after it by this module)
 */
export function createParObjects4(placements, tableOf, paint, fx = ROP4_FX) {
  /** @type {any[]} */
  const items = [];
  for (const [index, pl] of placements.entries()) {
    const item = /** @type {any} */ ({ index, x: pl.x, y: pl.y, id: pl.imgIdx, show: 0, ctr: 0, particle: null });
    const raw = tableOf(pl.imgIdx);
    if (raw) {
      item.particle = createParticle(raw, /** @param {any} it @param {any} _j @param {any} x @param {any} y @param {any} _b1f @param {any} alpha */ (it, _j, x, y, _b1f, alpha) => {
        paint(it, x, y, change255Alpha4(alpha));
        it.ctr = (it.ctr + 1) & 0xff; // @0xbdbb0
      }, item, fx);
    }
    items.push(item);
  }
  return { items, fx };
}

/**
 * Objects::DrawObject kind 5 for every record (DrawObjects order).
 * @param {any} po createParObjects4 result
 * @param {any} view { enabled: _cVar[0x17] != 0, show(idx) -> 0|1, cam:{curX,curY},
 *   right, bottom, offX, offY, shakeX, shakeY } (the DrawObjects arguments + the camera)
 * @returns {number} the number of records that ran
 */
export function drawParObjects4(po, view) {
  let ran = 0;
  for (const item of po.items) {
    if (!parDrawn4(view.cam, view.right, view.bottom, item.x, item.y)) continue;
    if (!view.enabled) continue; // @0xbbb98
    if (!view.show(item.index)) continue; // GetObjShow @0xbbbb0
    const p = item.particle;
    if (!p) continue;
    if (p.b[0xd] !== 0) resetTarget(p); // @0xbbed8
    processParticle(p); // @0xbbbf8
    paintParticle(p, s16(item.x + view.offX + view.shakeX), s16(item.y + view.offY + view.shakeY)); // @0xbbc14
    ran += 1;
  }
  return ran;
}
