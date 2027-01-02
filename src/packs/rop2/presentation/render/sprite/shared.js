// @ts-check
/** sprite shared — split module (see facade for the full native-source header). */
import { ANCHOR_CENTER } from '../../../../../platform/primitives/anchors.js';


/** GbmImage child records inside an image container are 16 bytes apart. */
export const IMAGE_CHILD_STRIDE = 16;


/** Narrow part b0 value marking a 4-byte skip record (no draw op). */
export const PART_SKIP_BYTE = 0x7F;


/** Caller flag byte (SP_drawSprite stack arg 8, tested at 0x72060-0x72338). */
export const DRAW_FLAGS = {
  EXTENT_Y_POS: 0x01,  // y += s16(extentY(word)) >> 1   (0x72074-0x72088)
  EXTENT_Y_NEG: 0x04,  // y -= (extentY >> 1)            (0x7230c-0x7232c)
  EXTENT_X_POS: 0x08,  // x += s16(extentX(word)) >> 1   (0x7208c-0x720ac)
  EXTENT_X_NEG: 0x20,  // x -= (extentX >> 1)            (0x72330-0x72358)
};


/** Room objects always draw plain-positioned (Objects_drawObject passes
 * #0x12 at 0x6d7e0/0x6d960; extent bits stay clear so extents are unused). */
export const ROOM_DRAW_FLAGS = 0x12;


/** DM_DrawEffect mode/scale selector for wide parts. The grammar doc says
 * "p4&3"; the disasm reads the wide part's FINAL byte (p8): SP_drawSprite
 * 0x72124 `ldrb r0,[r4,lr]` with lr = partStart+8, 0x72134 `ands r0,#3` ->
 * mode, 0x72154 `lsr r0,#2` -> scale. Effect size/offset args are
 * p4<<2 (0x7213c), p5<<2 (0x72140), p6<<1 (0x72150), p7 verbatim (0x7214c). */
/** @type {Record<number, number>} */
export const EFFECT_MODE = { 0: 0x10, 1: 8, 2: 4, 3: 4 };


/* Anchor SP_drawSprite hardcodes for EVERY part path into the GM/DM blit
 * family (RoP2: `mov r0,#0x12 @0x72184 / str r0,[sp,#0x28] @0x72194` and
 * `mov r0,#0x12 @0x7228c / str r0,[sp,#0x10] @0x72290`): 0x12 =
 * HCENTER|VCENTER in GM_CalcAnchor — each part is centred on its own anchor
 * point (per-part `-(w>>1), -(h>>1)`; at scale != 100 the *StretchClip565
 * blitters centre on the SCALED destination box). NOT a mode word:
 * DM_DrawImage's flip slot is the hardcoded 0x10. */
export const PART_ANCHOR = ANCHOR_CENTER;


/** Narrow part render type (b0>>5)&3 -> blit op + DM flip slot. Type 0's
 * value is DM_DrawImage's hardcoded flip word (0x10), NOT the 0x12 anchor
 * (that is the hardcoded a9, modelled as PART_ANCHOR on every part). */
/** @type {Record<number, {op: string, mode: number}>} */
export const NARROW_OPS = {
  0: { op: 'drawImage', mode: 0x10 },
  1: { op: 'drawImageMirror', mode: 8 },
  2: { op: 'drawImageMirror', mode: 4 },
  3: { op: 'drawImageMirror', mode: 4 }, // never observed in data
};


/** @type {(v: number) => number} */
export const s8 = (v) => (v >= 128 ? v - 256 : v);

/** @type {(v: number) => number} */
const s16 = (v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);


/** @type {(bytes: Uint8Array) => string} */
export const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');


/** Runtime cell-word index of a cell (SP_loadSprite writes the u32 blob
 * offset at block+4+4*word; words >=50 spill into the NEXT dir's region —
 * 117 such cells exist, max cellCount 76, harmless while that dir is unused).
 * @param {number} dir
 * @param {number} cell
 * @returns {number} */
export function cellWordIndex(dir, cell) {
  return dir * 50 + cell;
}


/**
 * @param {Uint8Array} bytes
 * @param {number} pos
 * @param {string} msg
 * @returns {Error & {pos: number}}
 */
export function fail(bytes, pos, msg) {
  const error = /** @type {Error & {pos: number}} */ (new Error(`rop2 sprite: ${msg} at byte ${pos}/${bytes.length}`));
  error.pos = pos;
  return error;
}


/* ------------------------------------------------------- room scene layers */

/** Map_drawMap per-frame layer order (see the file header for the sites).
 * `objects` = LinkedList def list: sno sprite instances (kind 3, drawn) merged
 * with door descs (kind 2, Objects_drawObject returns without drawing),
 * ascending s16 y. `overlays` = top list: sao overlays (kind 1), ascending
 * s16 y, half-rate gated advance. fgi/flashlight/cursor then screens. */
export const ROOM_DRAW_SEQUENCE = Object.freeze({
  layers: Object.freeze(['bgFill', 'bgi', 'objects', 'overlays', 'fgi', 'cursor', 'screenFx']),
  spriteKind: 3,
  doorKind: 2,
  overlayKind: 1,
});


/** LinkedList_sort key 0x5b194-0x5b1f0: node+2 (the placement's u16 y read
 * as s16) ASCENDING; addNodes inserts at the tail of equal keys, so equal-y
 * entries keep their load-order (wire) sequence. `keyOf` extracts the u16 y
 * (default: the entry's own `y`).
 * @template T
 * @param {T[]} entries
 * @param {(e: T) => number} [keyOf]
 * @returns {T[]} */
export function sortByNativeDrawOrder(entries, keyOf = /** @type {(e: any) => number} */ ((e) => e.y)) {
  return entries
    .map((entry, seq) => ({ entry, seq }))
    .sort((a, b) => (s16(keyOf(a.entry)) - s16(keyOf(b.entry))) || (a.seq - b.seq))
    .map((w) => w.entry);
}


/**
 * Native room draw order for one mf room (Objects_loadObject inserts sprites
 * then doors into the def list 0x6e1f0-0x6e244, overlays into the top list
 * 0x6e29c-0x6e2c4; Map_drawMap walks def 0x5f1f0 before top 0x5f4b8).
 * `sprites` = maps.json room.sprites (kind 3), `doors` = room.doors (kind 2,
 * emitted but NEVER drawn by Objects_drawObject 0x6d6e0-0x6d6ec),
 * `overlays` = room.objects.default ++ room.objects.top ++ room.objects.bottom
 * in THAT wire order (all three 5B lists feed the single kind-1 overlay
 * table, Objects_loadObject 0x6dd70 list-index loop).
 * Returns the ordered draw plan entries { layer, kind, entry }.
 * @param {{sprites?: any[], doors?: any[], overlays?: any[]}} plan
 * @returns {Array<{layer:string, kind:number, entry:any}>}
 */
export function nativeRoomDrawOrder({ sprites = [], doors = [], overlays = [] }) {
  const yOf = (/** @type {any} */ plan) => plan.entry.y;
  const objects = sortByNativeDrawOrder([
    ...sprites.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.spriteKind, entry })),
    ...doors.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.doorKind, entry })),
  ], yOf);
  const overlayList = sortByNativeDrawOrder(
    overlays.map((entry) => ({ layer: 'overlays', kind: ROOM_DRAW_SEQUENCE.overlayKind, entry })),
    yOf,
  );
  return [...objects, ...overlayList];
}


/**
 * Native room-object draw ORIGIN (the `x`/`y` arguments Map_drawMap passes to
 * Objects_drawObject): screenX = u16 world x + s8 mapState+0x22 +
 * (showX - cameraX), screenY = u16 world y + s8 mapState+0x23 +
 * (showY - cameraY), s16-wrapped at the call (0x5f190-0x5f198 computes
 * showX-camX / showY-camY from Map_getShowX/CameraX (ms+8 / ms+0x14);
 * 0x5f338-0x5f354 adds rec.x + mapState s8 bytes; overlays use the identical
 * formula at 0x5f664-0x5f688; Cursor_drawCursor 0x30ee8-0x30f78 likewise).
 * `view` carries showX/showY/camX/camY (see rop2MapView in ../viewport.js);
 * `mapStateOffset` is { x, y } s8 (usually 0,0).
 * @param {number} worldX
 * @param {number} worldY
 * @param {{showX:number, showY:number, camX:number, camY:number}} view
 * @param {{x:number, y:number}} [mapStateOffset]
 * @returns {{x:number, y:number}}
 */
export function roomObjectDrawOrigin(worldX, worldY, view, mapStateOffset = { x: 0, y: 0 }) {
  return {
    x: s16((worldX & 0xffff) + s8(mapStateOffset.x) + (s16(view.showX) - s16(view.camX))),
    y: s16((worldY & 0xffff) + s8(mapStateOffset.y) + (s16(view.showY) - s16(view.camY))),
  };
}
