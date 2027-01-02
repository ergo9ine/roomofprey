// @ts-check
/** room shared — split module (see facade for the full native-source header). */
import { applyObjectEffect as platformApplyObjectEffect } from '../../../../../platform/primitives/raster565.js';


/** @type {(id: number) => string} */
export const pad2 = (id) => String(id).padStart(2, '0');

/** @type {(v: number) => number} */
export const signed16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);


/** Resolve a placed-sprite / overlay reference to its def + container names.
 * @param {number} id
 * @returns {{definition:string, container:string}} */
export function spriteResourceNames(id) {
  return { definition: `sno/SPR_NO_${pad2(id)}`, container: `ino/IMG_NO_${pad2(id)}` };
}

/**
 * @param {Record<string, any>} object
 * @param {number[]} imageResources
 * @returns {{definition:string, container:string}|null}
 */
export function overlayResourceNames(object, imageResources) {
  // The byte is the id, and the pool is a membership set — not a lookup table.
  // If this ever becomes `imageResources[object.resourceIndex]` again, 21 pack-2
  // rooms and 12 pack-3 rooms silently stop drawing their overlays.
  const AOid = imageResources?.includes(object.resourceIndex) ? object.resourceIndex : null;
  if (!Number.isInteger(AOid) || AOid === 0) return null; // id 0 = none
  const idx = AOid - 1; // native `sub r4,ip,#1`
  return { definition: `sao/SPR_AO_${pad2(idx)}`, container: `iao/IMG_AO_${pad2(idx)}` };
}


/** Build the `images` array a `SP_loadSprite` caller supplies (slot 0 holds the
 *  paired container's children with their pixel sizes). */
/**
 * @param {Array<{width:number, height:number}>} childMeta
 * @returns {Array<{children:Array<{width:number, height:number}>}>}
 */
export function containerImages(childMeta) {
  return [{ children: childMeta.map((c) => ({ width: c.width, height: c.height })) }];
}


/* Map_drawMap's reverse arm: Objects_drawObject(..., 0x11, 0xff, 0)
 *  (@0x5f26c/@0x5f270) → blend 17 (invert), alpha 255. */
export const ROP2_REVERSE_EFFECT = Object.freeze({ blend: 0x11, alpha255: 0xff });


/*
 * SP_drawSpriteEff @0x71a20 with effect != -1: every part goes through
 * DM_DrawEffect with blend = effect (@0x71d5c `ldreq lr,[sp,#0x34]` → ip;
 * narrow @0x71ea8) and alpha = the effect alpha (@0x71d70 `andeq lr,fp,#0xff`
 * / @0x71e84 `andeq lr,sl,#0xff`). Narrow parts: flip from the part type
 * (0x10/8/4 @0x71e88-0x71e9c), angle 0, scale 100/100 (@0x71eac `mov r0,#0x64`),
 * anchor 0x12 → the same centred box. Wide parts keep flip/angle/scale. */
/**
 * @param {Record<string, any>} part
 * @param {{blend:number, alpha255:number}} opts
 * @returns {Record<string, any>}
 */
export function applyObjectEffect(part, opts) {
  return /** @type {Record<string, any>} */ (platformApplyObjectEffect(part, opts));
}


/* ------------------------------------------------------ Map_drawMap cull */

/** @type {(v: number) => number} */
export const u16 = (v) => v & 0xffff;

/** @type {(v: number) => number} */
export const s16v = (v) => ((v & 0xffff) << 16) >> 16;


/*
 * The culling box Map_drawMap builds per list node (tests/fixtures/
 * rop2-parity-room-visuals: Unicorn-executed Map_drawMap + the REAL
 * Objects_getEvtObjCol @0x6d3f8). getEvtObjCol already adds the base record
 * x/y to the collision X/Y (@0x6d67c/@0x6d634) and Map_drawMap adds the node
 * x/y AGAIN (@0x5f39c `add fp,r0,r6`, @0x5f3b8 `add sl,r0,sl`) — the box sits
 * at 2x + colX / 2y + colY (native quirk, kept). All sums wrap to u16 and
 * compare as s16.
 *   kind 3 (sno sprites): colX/Y/W/H of the LIVE action (SP_getColX/Y/W/H
 *     @0x719e0.., the arrays SP_loadSprite fills — every placed sno record
 *     carries them);
 *   kind 2/4 (doors/zones): x/y then the record +0x16/+0x18 w/h;
 *   kind 1 (top-list overlays): getEvtObjCol returns 0xffff for every field
 *     (@0x6d50c) → x-1, y-1, x-2, y-2 (@0x5f59c-0x5f62c). */
/**
 * @param {number} kind
 * @param {number} x
 * @param {number} y
 * @param {{colX:number, colY:number, colW:number, colH:number}|null} [col]
 * @param {{w:number, h:number}|null} [wh]
 * @returns {{left:number, top:number, right:number, bottom:number}}
 */
export function rop2ObjectCullBounds(kind, x, y, col = null, wh = null) {
  const X = u16(x);
  const Y = u16(y);
  if (kind === 1) {
    const left = u16(X - 1);
    const top = u16(Y - 1);
    return { left: s16v(left), top: s16v(top), right: s16v(left - 1), bottom: s16v(top - 1) };
  }
  let cx; let cy; let cw; let ch;
  if (kind === 3) {
    cx = s16v(u16((col?.colX ?? 0) + X));
    cy = s16v(u16((col?.colY ?? 0) + Y));
    cw = s16v(col?.colW ?? 0);
    ch = s16v(col?.colH ?? 0);
  } else {
    cx = s16v(X);
    cy = s16v(Y);
    cw = s16v(wh?.w ?? 0);
    ch = s16v(wh?.h ?? 0);
  }
  const left = u16(cx + X);
  const top = u16(cy + Y);
  return { left: s16v(left), top: s16v(top), right: s16v(u16(cw + left)), bottom: s16v(u16(ch + top)) };
}


/*
 * Map_drawMap's draw test (def list @0x5f2d8-0x5f328, top list
 * @0x5f600-0x5f654, Map_EffdrawMap @0x5e854-0x5e890 the same), verbatim:
 *   draw  ⇔  camX <= left
 *         ||  (camX + showW > right  &&  camY <= top)
 *         ||  camY + showH > bottom
 * camX/camY = the live [camera+0x14]/[+0x16]; the two far edges are the
 * u16 sums [sp+0x5c]/[sp+0x58] (@0x5f19c/@0x5f1a0) read back as s16.
 * Returns true when the object is SKIPPED (no draw, no cell walk). */
/**
 * @param {{left:number, top:number, right:number, bottom:number}} b
 * @param {{camX?:number, camY?:number, showW?:number, showH?:number}} [cam]
 * @returns {boolean}
 */
export function rop2ObjectCulled(b, { camX = 0, camY = 0, showW = 0, showH = 0 } = {}) {
  const cx = s16v(camX);
  const cy = s16v(camY);
  if (cx <= b.left) return false;
  if (!(s16v(camX + showW) <= b.right) && cy <= b.top) return false;
  return s16v(camY + showH) <= b.bottom;
}
