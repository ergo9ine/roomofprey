// @ts-check
/* GAME-PACK 2 (RoP2) sprite frame/motion model — `SP_loadSprite @0x72440`
 * grammar, `SP_drawSprite @0x71fc4` / `SP_drawSpriteEff @0x71a20` addressing
 * and `Objects_drawObject @0x6d6b4` motion.
 *
 * Grammar is byte-verified against `.analysis/rop2/spec-sprites/`
 * (sprite-grammar.md; 351/351 definitions parse to exact EOF, see
 * tests/rop2-sprite-render.test.js which reproduces sprites-parsed.json from
 * wire bytes parsed by THIS module).
 *
 *   record := flags u8 (bit7=hasCollision, low7=N) | table[N] | G u8 actions
 *            | per action: dirCount s8 (<=4; <=0 = empty)
 *            | per dir: cellCount u8
 *            | per cell: partCount s8 | parts (4B narrow / 9B wide bit7 /
 *              4B 0x7F skip) | collision box when hasCollision
 *              (colX s8 == -1 ? 1B : colX,colY,colW,colH 4B s8)
 *
 * Motion: action -> direction (<=4) -> cell (anim frame; word index
 * 50*dir+cell inside a per-action 401-word region at block+0x1c+action*0x644
 * — SP_drawSprite 0x7203c-0x7205c, cells >=50 spill into the next dir's
 * 50-word region, native quirk preserved, see `wordIndex`) -> parts.
 *
 * Tick rule (Objects_drawObject @0x6d6b4, driver GameFrame_Render 0x45854-0x45858
 * -> Map_drawMap walk calling with animate=0 at 0x5f284/0x5f36c/0x5f550/0x5f694):
 *   - kind 3 (room `sno` sprites, cell counter at record+0x44, 0x6d7cc/0x6d7f4):
 *     the cell advances +1 on EVERY drawn frame;
 *   - kind 1 (`sao` overlays + cursors, cell counter at desc+0x1A, 0x6d948):
 *     the advance is gated by `MainFrame_Get()->counter & 1` (0x6d97c-0x6d9a8;
 *     the counter increments once per main frame at 0x5bfa4-0x5bfb4, resetting
 *     past 1000), so the cell advances once every 2nd frame.
 * The old "cell advances every 2nd tick" note is therefore only true on the
 * kind-1 path; room sprites animate at full rate.
 *
 * Hold byte (desc+0x19; 0x6d814/0x6d9c0): 0 = animate with end detection,
 * 1 = animate but NEVER detect the end (infinite loop — this is what
 * Objects_loadObject writes for every loaded object, 0x6de0c kind1 /
 * 0x6e1cc kind3), 0xFF = frozen (no advance; only reached from hold=0 at the
 * end). End: kind 3 sets hold=0xFF AND clamps the counter to maxFrame (single
 * playback freezes on the last cell, 0x6d84c-0x6d870); kind 1 sets hold=0xFF
 * WITHOUT rewriting the counter (0x6d9e0-0x6d9ec) so the overrun cell clamps
 * to 0 in the next draw and the animation loops from cell 0. There is no
 * automatic action fallback: state is only reset by Objects_setMotion
 * @0x6d2b4 (desc+0x17=action, +0x19=hold, +0x1A=0, record+0x44=0), driven by
 * EventMgr_setObjScript 0x3ae68 / GameData_setNpcObjectIdx 0x41d9c.
 *
 * Out-of-range action (s8 desc+0x17 >= s8 block+0x10 action count,
 * 0x6d7a0-0x6d7c0): Objects_drawObject returns BEFORE drawing — no parts,
 * counter not stored, no advance (see `resolveRuntimeTarget`). A zeroed
 * runtime word (unused dir / empty action / cell 0 of a cellCount-0 dir in
 * the calloc'd 401-word region) is a valid blob offset 0: the draw emits the
 * record's FIRST parsed cell (SP_drawSprite 0x72050-0x720b0; grammar §0).
 *
 * Room scene draw order (Map_drawMap @0x5f0a8): background fill
 * (DM_FillRectRGB 0x5f0d0) -> bgi room image (Map_drawMapImg 0x5f1e0) ->
 * def list = sprites+doors Y-sorted (0x5f1f0, LinkedList_sort key node+2,
 * 0x5b194-0x5b1f0) -> top list = overlays Y-sorted (0x5f4b8) -> fgi
 * (Map_drawFgi via 0x603f8) / flashlight mask (0x603ac) + cursor
 * (Cursor_drawCursor 0x5f6e4) -> screen effects (EventMgr_Render:
 * drawSkyImg/drawScreenEffect 0x3fbd8-0x3fbe8, GameFrame UI afterwards).
 * Sprite screen origin = u16 world x + s8 mapState+0x22 + (Map_getShowX
 * [ms+8] - Map_getCameraX [ms+0x14]) (0x5f190-0x5f198 + 0x5f338-0x5f354;
 * identical formula in Cursor_drawCursor 0x30ee8-0x30f78) — see
 * `roomObjectDrawOrigin`.
 *
 * Nothing here touches the DOM: `drawSpriteCell()` returns the ordered
 * draw-command list a canvas renderer consumes, mirroring how RoP1's scene
 * emits `{op:'sprite', parts:[{image,x,y}]}` and `renderer.drawSpriteParts`
 * (src/render/renderer.js:322) executes it.
 */


export { IMAGE_CHILD_STRIDE, PART_SKIP_BYTE, DRAW_FLAGS, ROOM_DRAW_FLAGS, EFFECT_MODE, PART_ANCHOR, NARROW_OPS, cellWordIndex, ROOM_DRAW_SEQUENCE, sortByNativeDrawOrder, nativeRoomDrawOrder, roomObjectDrawOrigin } from './sprite/shared.js';
export { parseSpriteRecord, getMaxFrame, getCell, cellHasDrawables, firstNonEmptyCell, simulateRuntimeCollision, resolvePlacedSpriteCollision } from './sprite/parse-record.js';
export { MOTION_HOLD, createLoadedMotionState, createMotionState, resolveDrawnCell, firstParsedCell, resolveRuntimeTarget, advanceMotion, resolvePartImage } from './sprite/motion.js';
export { computeCellExtents, drawSpriteCell, stepSprite } from './sprite/draw-cell.js';
