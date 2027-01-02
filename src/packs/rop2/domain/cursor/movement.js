// @ts-check
/** Cursor movement, camera follow, refresh tail and world-tap resolution. */
import { ROP2_DIR, ROP2_EDGE_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, liveCamera } from './shared.js';
import { hitTestRoP2 } from './hit-test.js';
import { checkMapEdgeRoP2 } from './geometry.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2Rect
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2DpRect
 * @typedef {{ dp: Rop2DpRect, mapW: number, mapH: number, showX: number, showY: number, showW: number, showH: number, camX: number, camY: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number }} Rop2ViewRect
 * @typedef {{ x: number, y: number, step: number, limits: { minX: number, maxX: number, minY: number, maxY: number }, eventId: number, edgeDir: number, lastDir: number, type: number, itemType: number, itemSlot: number, armed: number, visible: number, [key: string]: any }} Rop2CursorState
 * @typedef {{ x: number, y: number }} Rop2CameraPos
 * @typedef {{ x: number, y: number, w?: number, h?: number, eventId?: number, state?: number, [key: string]: any }} Rop2DoorHit
 * @typedef {{ x: number, y: number, eventId?: number, enabled?: boolean, rect?: Rop2Rect | null, colX?: number, [key: string]: any }} Rop2AniObject
 * @typedef {{ x: number, y: number, w: number, h: number, eventId: number, enabled?: boolean, [key: string]: any }} Rop2Zone
 * @typedef {{ latched: boolean, eventId: number, kind: string | null, index: number, footCursor: boolean }} Rop2HitResult
 * @typedef {{ doors?: Rop2DoorHit[], objects?: Rop2AniObject[], zones?: Rop2Zone[], edgeMap?: number[], policy?: Rop2Policy | null, [key: string]: any }} Rop2World
 * @typedef {{ policy?: Rop2Policy | null }} Rop2WorldOpts
 * @typedef {{ cursor: Rop2CursorState, camera: Rop2CameraPos, edgeDir: number, hover: Rop2HitResult }} Rop2RefreshResult
 * @typedef {{ type: number, motion: number, dir: number, cells: number[], hover: number, savedType: number, savedMotion: number, lastDir: number, halfToggle: number, okLatch: number, [key: string]: any }} Rop2VisualState
 * @typedef {{ fastMotion: boolean, [key: string]: any }} Rop2KeyLatch
 * @typedef {{ type: string, [key: string]: any }} Rop2TapVerdict
 */

/**
 * Cursor_moveX 0x316b0 / Cursor_moveY 0x31364 (mode-0 camera scroll, the
 * only mode reachable with the scroll-mode byte at its BSS zero):
 *  - camera moves first when the POST-move viewport-relative coordinate
 *    leaves the dead band and the camera has room (0x31728/0x31748):
 *    right: rel > maxX && camX !== maxCamX; left: rel < minX && camX !== 0
 *    (and the analogous Y pairs), clamped to [0, maxCam];
 *  - cursor clamps x∈[9, mapW-8] (0x31838/0x3178c), y∈[8, mapH-8]
 *    (0x314ec/0x31454);
 *  - ALWAYS finishes with checkMapEdge then checkObject (0x316f4/0x316fc).
 * Pure: returns the new {cursor, camera, edgeDir, hover}; never mutates.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {number} targetX target cursor X (world)
 * @param {number} targetY target cursor Y (world)
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for the refresh tail
 * @returns {Rop2RefreshResult} refreshed cursor/camera/edge/hover
 */
export function cursorMoveToRoP2(cursor, camera, view, targetX, targetY, world = {}) {
  const dx = targetX - cursor.x;
  const dy = targetY - cursor.y;
  const lim = cursor.limits ?? {
    minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20,
  };
  let camX = camera.x;
  let camY = camera.y;
  if (view.scrollX && dx !== 0) {
    const rel = cursor.x + dx - camX;
    if (dx > 0 && rel > lim.maxX && camX !== view.maxCamX) {
      camX = Math.max(0, Math.min(view.maxCamX, camX + dx));
    } else if (dx < 0 && rel < lim.minX && camX !== 0) {
      camX = Math.max(0, Math.min(view.maxCamX, camX + dx));
    }
  }
  if (view.scrollY && dy !== 0) {
    const rel = cursor.y + dy - camY;
    if (dy > 0 && rel > lim.maxY && camY !== view.maxCamY) {
      camY = Math.max(0, Math.min(view.maxCamY, camY + dy));
    } else if (dy < 0 && rel < lim.minY && camY !== 0) {
      camY = Math.max(0, Math.min(view.maxCamY, camY + dy));
    }
  }
  const hiX = Math.max(9, view.mapW - 8);
  const hiY = Math.max(8, view.mapH - 8);
  const next = {
    ...cursor,
    x: Math.max(9, Math.min(hiX, cursor.x + dx)),
    y: Math.max(8, Math.min(hiY, cursor.y + dy)),
  };
  return cursorRefreshRoP2(next, { ...camera, x: camX, y: camY }, view, world);
}

/** Arrow-key step (Cursor_moveAndCheck 0x31c94: 5px per press, dir codes
 *  0=UP,1=DOWN,2=LEFT,3=RIGHT recorded at cursor[+0x1b]), same tail.
 * @param {number} dir native direction code (0=UP,1=DOWN,2=LEFT,3=RIGHT)
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for the refresh tail
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2RefreshResult} refreshed result with lastDir stamped
 */
export function cursorStepRoP2(dir, cursor, camera, view, world = {}, opts = null) {
  const step = cursor.step ?? 5;
  const dx = dir === ROP2_DIR.LEFT ? -step : dir === ROP2_DIR.RIGHT ? step : 0;
  const dy = dir === ROP2_DIR.UP ? -step : dir === ROP2_DIR.DOWN ? step : 0;
  const worldWithPolicy = opts?.policy ? { ...world, policy: opts.policy } : world;
  const moved = cursorMoveToRoP2(cursor, camera, view, cursor.x + dx, cursor.y + dy, worldWithPolicy);
  return { ...moved, cursor: { ...moved.cursor, lastDir: dir } };
}

/**
 * GameFrame_Process first-draw rescan (0x45908-0x4592c): every
 * element-reinstall handoff (event drain to idle, menu/quickmenu close,
 * quicksave ack — all funnel through SetElementFunc 0x432f4, which sets
 * [+0x4] via SetFirstDraw 0x4328c) makes the next GameFrame run
 * SM_PlayBg(1) + Cursor_checkObject 0x45910 at the STATIONARY cursor, then
 * clear the flag (0x4592c). No edge re-run (no checkMapEdge call in that
 * path — the scan keeps the CURRENT [+0x1e] gate) and no cursor move: a
 * pickup consumed under the cursor clears its hover on the first idle frame.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2World} [world] doors/objects/zones for the rescan
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {{ cursor: Rop2CursorState, edgeDir: number, hover: Rop2HitResult, objectOnly: boolean }} stationary rescan result
 */
export function cursorHandoffRescanRoP2(cursor, world = {}, opts = null) {
  const edgeDir = cursor.edgeDir ?? ROP2_EDGE_NONE;
  const hover = hitTestRoP2(cursor, {
    doors: world.doors ?? [],
    objects: world.objects ?? [],
    zones: world.zones ?? [],
    edgeDir,
  }, opts ?? (world?.policy ? { policy: world.policy } : null));
  return {
    cursor: { ...cursor, eventId: edgeDir !== ROP2_EDGE_NONE ? cursor.eventId : hover.eventId },
    edgeDir,
    hover,
    objectOnly: true,
  };
}

/** checkMapEdge → checkObject, exactly the Cursor_moveX/Y tail order.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for edge + hover
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2RefreshResult} refreshed cursor/camera/edge/hover
 */
export function cursorRefreshRoP2(cursor, camera, view, world = {}, opts = null) {
  const edgeDir = checkMapEdgeRoP2(cursor, view.mapW, view.mapH, world.edgeMap ?? []);
  const hover = hitTestRoP2(cursor, {
    doors: world.doors ?? [],
    objects: world.objects ?? [],
    zones: world.zones ?? [],
    edgeDir,
  }, opts ?? (world?.policy ? { policy: world.policy } : null));
  return {
    cursor: { ...cursor, edgeDir, eventId: hover.eventId },
    camera,
    edgeDir,
    hover,
  };
}

/**
 * GameFrame_KeyProc 0x44d58-0x44d80 acceptance gate, verbatim:
 *   accept  ⇔  key latched (_iKeyCode !== -9999)
 *          AND  Map_getCameraState() === 0
 *          AND  (_eventManager[0x370] & 0x80) !== 0   (banner step < 0)
 *   else   the key does not run this frame — NO hotspot, NO menu key, NO OK
 *   (the gate sits ABOVE the key jump table). The early returns 0x44d84
 *   do NOT store -9999: a latched key survives the gate (only
 *   GameFrame_KeyReleased 0x450c8 or a processed key clears it), which is
 *   why a camera-gated touch OK runs later (resolveWorldTapRoP2 okPending).
 * @param {object} [args] gate inputs
 * @param {number} [args.titleBannerStep] signed banner counter (-1 = accepted)
 * @param {number} [args.cameraState] Map camera state (0 = idle)
 * @param {boolean} [args.keyLatched] whether a key is latched
 * @returns {boolean} true when world input is accepted this frame
 */
export function worldInputEnabledRoP2({ titleBannerStep = -1, cameraState = 0, keyLatched = true } = {}) {
  if (!keyLatched) return false;
  if (cameraState !== 0) return false;
  return (titleBannerStep | 0) >= 0 ? false : true;
}

/**
 * The full idle-world tap verdict — the pure decision GameFrame_Process
 * (0x458b4 checkTouchPoint→KeyProc) + Cursor_pressOkKey (0x30c2c, re-runs
 * checkObject at the CURRENT position) + Cursor_doingOkKey (0x30dd4) make
 * for one tap. The HOST owns all state application and dispatch:
 *   { type: 'consume-gated', reason: 'banner' }  op48 banner: EventMgr owns
 *                                                 the touch → nothing moves
 *   { type: 'consume-outside-map' }  Y outside the show rect → cursor stays
 *   { type: 'consume-outside-map', partial: 'y', cursor, camera, ... }
 *                                    Y inside, X outside: the Y half of the
 *                                    move STANDS (forTouchMoveY already ran
 *                                    Cursor_moveDirectY 0x3169c), no OK
 *   { type: 'consume-gated', reason: 'camera', okPending: true, cursor, ... }
 *                                    moved (checkTouchPoint is NOT behind the
 *                                    KeyProc gate), the -5 OK stays LATCHED
 *                                    until Map_getCameraState() returns 0
 *   { type: 'move', cursor, camera, edgeDir, hover }   moved, nothing under
 *                                                       the cursor to press
 *   { type: 'move', latchBusy: true, ... }  keyLatched: the Y-then-X move
 *                                    stands (forTouchMoveY/X test the OK latch,
 *                                    not _iKeyCode) but GameFrame_KeyPressed
 *                                    refuses the touch's -5 (0x43468 returns
 *                                    without the 0x43478 store while occupied)
 *                                    — no OK press, no dispatch, the slot
 *                                    untouched (even behind the camera gate:
 *                                    no okPending either)
 *   { type: 'edge', dir, edge, eventId, ... }          edge WINS: dispatch
 *                                                       moveEdge(edge) =
 *                                                       checkAndDoEvent(255,
 *                                                       edgeMap[dir])
 *   { type: 'hotspot', trigger: 2, eventId, ... }      dispatchEvent(2, id)
 * Every moved verdict carries the LIVE camera Cursor_moveX/Y left behind
 * (Map_moveCameraX/Y 0x31774/0x31428) — the host renders and converts the
 * next tap with it. Edge-before-hotspot is 0x30dd8 (an eligible edge
 * swallows the latched object id; the two are never both dispatched).
 * The verdict is taken at the PRESS (Cursor_pressOkKey 0x30c50 runs
 * checkObject then; the [+0x1e] edge / [+0x1c] id it latched are what
 * Cursor_doingOkKey reads), but the dispatch waits for the OK motion:
 * Cursor_drawCursor calls Cursor_doingOkKey only when the drawn action-1 cell
 * reaches SP_getMaxFrame (0x31108-0x31124 — s/SPR_C_0 = 4 frames, the foot
 * s/SPR_C_1 = 10-11 at half rate, the item icon on the next frame; Unicorn
 * vectors in tests/fixtures/rop2-parity-room-visuals). The host arms the press
 * (cursorVisualPressRoP2) and dispatches on the okDone frame the room walk
 * reports; while the motion plays the [+0x21] latch swallows touches and moves
 * (cursorOkMotionBusyRoP2).
 * @param {object} args tap inputs
 * @param {any} args.g session game (titleBannerStep source)
 * @param {number} args.logicalX logical tap X
 * @param {number} args.logicalY logical tap Y
 * @param {Rop2CursorState} args.cursor cursor state
 * @param {Rop2CameraPos | null | undefined} [args.camera] live camera position
 * @param {Rop2ViewRect} args.view per-map view rect
 * @param {Rop2World} args.world doors/objects/zones/edgeMap
 * @param {number} [args.cameraState] Map camera state (0 = idle)
 * @param {boolean} [args.keyLatched] whether _iKeyCode is occupied
 * @param {Rop2Policy | null} [args.policy] patch policy
 * @param {Rop2WorldOpts | null} [opts] optional patch policy override
 * @returns {Rop2TapVerdict} idle-world tap verdict
 */
export function resolveWorldTapRoP2({
  g, logicalX, logicalY, cursor, camera, view, world, cameraState = 0, keyLatched = false, policy = null,
}, opts = null) {
  const tapPolicy = opts?.policy ?? policy;
  const tapWorld = tapPolicy ? { ...world, policy: tapPolicy } : world;
  const bannerStep = g?.titleBannerStep ?? -1;
  // _eventManager+0x370 bit 0x80 is clear only while op48 parks the
  // interpreter (EventMgr_tickMovie case 48 @0x3df70): EventMgr, not
  // GameFrame, owns the touch, so GameFrame_checkTouchPoint never runs.
  if ((bannerStep | 0) >= 0) {
    return { type: 'consume-gated', reason: 'banner' };
  }
  const cam0 = liveCamera(view, camera);
  // Cursor_forTouchMoveY @0x31638-0x31674: the Y band (live show rect),
  // tested FIRST; a miss returns 0 before anything moves.
  if (logicalY < view.showY || logicalY > view.showY + view.showH) {
    return { type: 'consume-outside-map' };
  }
  // @0x31678-0x3169c: Cursor_moveDirectY(ty + camY - showY) → Cursor_moveY —
  // the Y half LANDS (camera Y dead band, clamp, checkMapEdge+checkObject)
  // BEFORE GameFrame_checkTouchPoint @0x42f5c even looks at X.
  const worldY = logicalY - view.showY + cam0.y;
  const afterY = cursorMoveToRoP2(cursor, cam0, view, cursor.x, worldY, tapWorld);
  // Cursor_forTouchMoveX @0x321e0-0x3221c: X band; a miss returns 0 → no
  // KeyPressed(-5) (@0x42f64 beq), but the Y move above stands.
  if (logicalX < view.showX || logicalX > view.showX + view.showW) {
    return { ...afterY, type: 'consume-outside-map', partial: 'y' };
  }
  // @0x32220-0x32244: worldX = tx + Map_getCameraX() - showX (re-read live).
  const worldX = logicalX - view.showX + afterY.camera.x;
  const moved = cursorMoveToRoP2(afterY.cursor, afterY.camera, view, worldX, afterY.cursor.y, tapWorld);
  // KeyPressed(-5) @0x42f6c → GameFrame_KeyProc @0x44d64: while
  // Map_getCameraState() != 0 KeyProc returns @0x44d84 WITHOUT the -9999
  // store (only KeyReleased @0x450c8 and the post-dispatch stores clear
  // _iKeyCode; a touch never releases -5): the OK stays latched and runs
  // (Cursor_pressOkKey, checkObject at the THEN-current cursor) once the
  // camera state is back to 0. The move itself is not gated.
  if (cameraState !== 0) {
    // An occupied _iKeyCode refuses the touch's -5 (@0x43468) even here: the
    // move stands, but nothing latches and nothing pends (below).
    if (keyLatched) {
      return { ...moved, afterY, type: 'move', latchBusy: true };
    }
    return { ...moved, afterY, type: 'consume-gated', reason: 'camera', okPending: true };
  }
  // GameFrame_KeyPressed @0x43460 latches the touch-posted -5 only while
  // _iKeyCode is empty (@0x43468 returns without storing when occupied; the
  // store is @0x43478). The move above stands either way.
  if (keyLatched) {
    return { ...moved, afterY, type: 'move', latchBusy: true };
  }
  if (moved.edgeDir !== ROP2_EDGE_NONE) {
    const dir = moved.edgeDir;
    // checkMapEdge only reports an edge whose gate is open, so the mapped
    // id is by construction s8 > 0; take the raw byte for the dispatch.
    const raw = world.edgeMap?.[dir];
    const eventId = typeof raw === 'number' && Number.isInteger(raw) ? raw & 0xff : -1;
    return {
      ...moved,
      afterY,
      type: 'edge',
      dir,
      edge: dir + 1, // edgeEventFor/moveEdge is 1-keyed (UP=1..RIGHT=4)
      eventId,
      trigger: ROP2_TRIGGER_ENTRY,
    };
  }
  if (moved.hover.latched) {
    return { ...moved, afterY, type: 'hotspot', trigger: ROP2_TRIGGER_OK, eventId: moved.hover.eventId & 0xff };
  }
  return { ...moved, afterY, type: 'move' };
}
