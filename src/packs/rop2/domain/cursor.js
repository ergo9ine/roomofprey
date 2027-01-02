// @ts-check
/** GAME-PACK 2 (RoP2) WORLD INPUT PIPELINE — pure functions, no DOM, no VM.
 *
 * The RoP2 equivalent of RoP1's `src/packs/rop1/application/player-actions.js` hit test + the
 * `Cursor_*` world machinery, written from `libroomofprey2.arm32` per
 * `.analysis/rop2/spec-port/input.md` and the resolved-unknowns answers.
 * The RoP1 files stay read-only references and byte-identical.
 *
 * What lives here (all cited):
 *  - the RoP2 DP viewport (Map_initVar 0x5c34c/0x5c36c: DPX=0, DPY=50,
 *    DPW=240, DPH=lcdH-100=300 — NOT RoP1's 52/296) and the per-map
 *    show/camera derivation (showX/showY/scroll flags/cam init);
 *  - screen→world tap mapping, Y FIRST with the X test skipped on a Y miss
 *    (GameFrame_checkTouchPoint 0x42e5c → Cursor_forTouchMoveY 0x315fc →
 *    Cursor_forTouchMoveX 0x321a4), inclusive bounds on both edges;
 *  - the cursor move/clamp/camera-follow rule and the 5px step
 *    (Cursor_moveX 0x316b0 clamp x∈[9,mapW-8], Cursor_moveY 0x31364 clamp
 *    y∈[8,mapH-8], dead-band limits minX=40/maxX=showW-40/minY=20/
 *    maxY=showH-20 from Cursor_initValue 0x3126c), ALWAYS finishing with
 *    checkMapEdge then checkObject;
 *  - the hit test (Cursor_checkObject 0x306fc): edge gate FIRST (no scan
 *    while an edge is held), then doors → ani sprites → zones, first hit
 *    wins, miss sentinel -999; the cursor collision rect is
 *    (x-9, y-8, 17, 16) INCLUSIVE on all four sides (Cursor_getCursorCol*
 *    0x304bc/0x304ec/0x3051c/0x30524 + Cursor_checkCollision 0x30328);
 *  - map-edge bands (Cursor_checkMapEdge 0x30c7c: 15px inclusive, priority
 *    LEFT(2)→RIGHT(3)→UP(0)→DOWN(1)) with the GATE FIRST per edge
 *    (EventMgr_canMoveMap 0x398e8: s8(edgeMap[dir]) > 0), so an ungated
 *    band never shadows a later gated one;
 *  - the dispatch verbs: an eligible edge wins over any latched hotspot
 *    (Cursor_doingOkKey 0x30dd4) — edge dispatches with TRIGGER_ENTRY 255
 *    (EventMgr_onMsgMoveEdge 0x3f9c0 `mvn r0,#0`), a hotspot with
 *    ROP2_TRIGGER_OK 2 (EventMgr_OnEventMsgOkKey 0x3f9e8 `mov r0,#2`, NOT
 *    RoP1's 1); and
 *  - the world-input enable gate: `_eventManager[0x370] 0xa1190` is a
 *    SIGNED map-title banner counter — input is accepted iff it is
 *    negative (bit 0x80 set, GameFrame_KeyProc 0x44d78 `tst #0x80`), plus
 *    `Map_getCameraState() === 0` (0x44d64) and a latched key (0x44d58).
 *    The gate guards the KEY (the OK press), not the touch move:
 *    GameFrame_checkTouchPoint runs before KeyProc (0x45934) and moves the
 *    cursor/camera ungated; a camera-gated -5 stays latched (KeyProc
 *    0x44d84 returns without clearing it) and presses once the camera
 *    state is 0. The banner bit is only clear while op48 parks the
 *    interpreter (EventMgr owns the touch), so a banner tap moves nothing.
 *
 * Coordinate spaces: everything except the logical tap point is MAP/WORLD
 * pixels (Cursor_drawCursor 0x30f40 proves the camera/show offsets are
 * applied only at draw time — the hit test compares world vs world).
 */

export { ROP2_TRIGGER_OK, ROP2_TRIGGER_ENTRY, ROP2_DP, ROP2_CURSOR_COLLISION, ROP2_EDGE_BAND, ROP2_DIR, ROP2_EDGE_PRIORITY, ROP2_EVENT_NONE, ROP2_EDGE_NONE } from './cursor/shared.js';
export { rop2DpRect, rop2MapViewRect, cursorStartPointRoP2, cursorInitRoP2, cursorCollisionRectRoP2, rectsOverlapInclusiveRoP2, edgeGateOpenRoP2, checkMapEdgeRoP2, screenToWorldRoP2, worldToScreenRoP2, cursorScreenOriginRoP2 } from './cursor/geometry.js';
export { hitTestRoP2 } from './cursor/hit-test.js';
export { cursorMoveToRoP2, cursorStepRoP2, cursorHandoffRescanRoP2, cursorRefreshRoP2, worldInputEnabledRoP2, resolveWorldTapRoP2 } from './cursor/movement.js';
export { ROP2_CURSOR_ART, cursorVisualInitRoP2, cursorSetMotRoP2, cursorVisualAfterRefreshRoP2, cursorVisualReleaseRoP2, cursorVisualPressRoP2, cursorVisualOkDoneRoP2, cursorOkMotionBusyRoP2, cursorVisualMoveRoP2, cursorVisualFrameRoP2 } from './cursor/visual.js';
