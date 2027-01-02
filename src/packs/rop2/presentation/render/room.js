// @ts-check
/* GAME-PACK 2 (RoP2) room sprite planner — pack-scoped scene path (pure).
 *
 * Turns a `mf` room record's placed sprites + overlay objects into ordered
 * draw commands via the byte-verified `src/render/rop2/sprite.js` frame/motion
 * model, mirroring how RoP1's `scene.js` emits `{op:'sprite', parts}` and the
 * renderer blits child images (renderer.js `drawSpriteParts`).
 *
 * Binding (sprite-grammar.md §3–§4):
 *   - placed sprite `sprites[].resourceId` = ABSOLUTE `sno/SPR_NO_%02d` def +
 *     `ino/IMG_NO_%02d` container (imageIds in order = children, 16B Gbm stride);
 *   - `object.resourceIndex` = the overlay id BYTE ITSELF (0 = none), which must
 *     be PRESENT in `imageResources`, else `sao/SPR_AO_%02d` +
 *     `iao/IMG_AO_%02d` with (idByte-1). It is NOT an index into the pool:
 *     `Objects_loadObject` stores byte-1 (@0x6dc7c/@0x6de30) and
 *     `Objects_drawObject` matches by VALUE SCAN (@0x6d8cc-0x6d8f0), and a scan
 *     never indexes. Reading it as a subscript nulled 51 of 58 overlays;
 *   - z-order: Y-sorted sprites (def list) first, then Y-sorted overlays
 *     (default/top/bottom all feed the one kind-1 top list), stable —
 *     Map_drawMap walks def @0x5f1f0 before top @0x5f4b8.
 * Room objects draw plain-positioned (ROOM_DRAW_FLAGS 0x12): no extents, no
 * per-part transform guessing. The animation cell comes from the per-object
 * motion state (0 for the first frame).
 *
 * No DOM, no canvas: returns `[{ recordName, parts:[{child,x,y,op,mode,w,h}] }]`
 * in z-order; the host resolves each `child` to its container child canvas.
 */

export { signed16, spriteResourceNames, overlayResourceNames, containerImages, ROP2_REVERSE_EFFECT, applyObjectEffect, rop2ObjectCullBounds, rop2ObjectCulled } from './room/shared.js';
export { planRoomSprites } from './room/planner.js';
export { ROP2_FGI, createRoP2FgiState, planRoP2FgiFrame } from './room/fgi.js';
export { ROP2_TIMER_HUD, rop2TimerReadout, timerHudOriginX, planTimerHud, paintRoP2TimerHud, isRoP2IdleRoomOwner } from './room/timer-hud.js';
export { ROP2_VIEWPORT, rop2MapView, rop2WorldToScreen, rop2ScreenToWorld } from '../../../../platform/classic/viewport.js';
