// @ts-check
/**
 * Pack-2 host world input — Cursor/camera nav state, VM-block binding, publishing, reset and idle cursor step.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import {
  ROP2_EDGE_NONE,
  cursorHandoffRescanRoP2,
  cursorInitRoP2,
  cursorRefreshRoP2,
  cursorStepRoP2,
  rop2MapViewRect,
  worldInputEnabledRoP2,
} from '../../domain/cursor.js';
import { rop2SceneBackdropId } from '../boot.js';
import { rop2CursorMoveStep } from '../../presentation/ui/key-latch.js';
import { readRop2WallMs } from '../state.js';
import { ROP2_FALLBACK_POLICY } from './shared.js';
import { rop2WorldData } from './world-objects.js';

/**
 * Cursor_setShow: the world cursor is drawn only while the GameFrame owns the
 * frame — GameMenu_OnMsgOpen @ 0x4a004 / QuickMenu_OnMsgOpen @ 0x709d4 hide it
 * (boot also hides it while an event runs, @ 0x39bac).
 * S10-R4-02: GameMenu_Process @ 0x45988 is a bare `bx lr`; freeze EventMgr
 * textbox typing while in-game notebook is open.
 *
 * Map_getCameraState @ 0x5d1e4 = s8 [GOT+0x7d4], the byte Map_setCameraState
 * at 0x5c4b8 writes — the VM mirrors it as camFx.state (op49..62 ramps, op54
 * fade: 3..20). Any non-zero state closes GameFrame_KeyProc @ 0x44d64.
 * @param {any} c
 * @returns {number}
 */
export function rop2WorldCameraState(c) {
  const s = c.rop2.session;
  const camState = (s.camFx?.state ?? 0) | 0;
  if (camState !== 0) return camState;
  return (s.wait === 'camera' || s.cameraEffOn === true || s.cameraPhase !== null) ? 1 : 0;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function rop2WorldNavStale(c) {
  const nav = c.state.world.nav;
  const session = c.rop2.session;
  return !nav || nav.mapId !== session.mapId || nav.block !== (session.camFx ?? null);
}

/**
 * The nav must be reseeded: the live camera/cursor are the VM's blocks; a
 * scripted move re-runs the Cursor_moveX/Y tail through these getters.
 * @param {any} c
 * @param {any} nav
 * @param {any} session
 * @returns {void}
 */
export function rop2BindNavToVmBlocks(c, nav, session) {
  if (typeof session.getRoomCamera !== 'function' || typeof session.getRoomCursor !== 'function') return;
  let held = nav.cursor;
  Object.defineProperty(nav, 'camera', {
    enumerable: true,
    get: () => session.getRoomCamera(),
    set: (camera) => { session.setRoomCamera(camera.x, camera.y); },
  });
  Object.defineProperty(nav, 'cursor', {
    enumerable: true,
    get: () => {
      const live = session.getRoomCursor();
      // ORIGINAL-BUG P2-S05-R3-01: Cursor_moveCenter @ 0x311d0 tail-calls only Cursor_checkObject @ 0x306fc, preserving any prior cursor[+0x1e] edge across camera recentering.
      const recenteredObjectOnly = live.recentered === true;
      if (recenteredObjectOnly || live.x !== held.x || live.y !== held.y) {
        session.clearRoomCursorRecentered?.();
        if (recenteredObjectOnly) {
          const r = cursorHandoffRescanRoP2({ ...held, x: live.x, y: live.y }, rop2WorldData(c));
          held = r.cursor;
          nav.hover = r.hover;
          c.rop2.setRoomCursor?.({
            sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
            refreshed: { edgeDir: r.edgeDir, hover: r.hover, objectOnly: true },
            doors: session.game.doors ?? [],
            keyLatch: c.state.input.keyLatch,
          });
        } else {
          const r = cursorRefreshRoP2({ ...held, x: live.x, y: live.y }, session.getRoomCamera(), nav.view, rop2WorldData(c));
          held = r.cursor;
          nav.hover = r.hover;
          c.rop2.setRoomCursor?.({
            sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
            refreshed: { edgeDir: r.edgeDir, hover: r.hover }, doors: session.game.doors ?? [],
            keyLatch: c.state.input.keyLatch,
          });
        }
      }
      return held;
    },
    set: (cursor) => { held = cursor; session.clearRoomCursorRecentered?.(); session.setRoomCursor(cursor.x, cursor.y); },
  });
}

/**
 * Hand the cursor sprite its new position + the visual verb (the
 * checkMapEdge/checkObject tail of a move, Cursor_pressOkKey, or the
 * synchronous Cursor_doingOkKey) — boot owns the per-frame cells.
 * @param {any} c
 * @param {any} nav
 * @param {string} verb
 * @param {any} [extra]
 * @returns {any}
 */
export function rop2PublishRoomCursor(c, nav, verb, extra = {}) {
  if (typeof c.rop2.setRoomCursor !== 'function' || !nav) return null;
  // cursor[+0x1b]: only a moveAndCheck step stamps the direction — the step
  // publish carries nav.cursor.lastDir (written by cursorStepRoP2 alone) and
  // the motion publish its own dir; tap/scripted/press verbs carry none, so
  // the foot→examine restore keeps the last step's
  // (pointer moves never write it: moveDirectY tails to moveY @ 0x315f0).
  const dir = verb === 'motion' ? extra.motion?.dir ?? null : verb === 'refresh' ? nav.cursor.lastDir ?? null : null;
  return c.rop2.setRoomCursor({
    sceneId: nav.mapId, x: nav.cursor.x, y: nav.cursor.y, verb,
    refreshed: extra.refreshed ?? null, doors: c.rop2.session.game.doors ?? [],
    motion: extra.motion ?? null, dir,
    // Cursor_changeFootCursor @ 0x30178/@ 0x30180 clears the held-move latch
    // together with the visual half-rate byte.
    keyLatch: c.state.input.keyLatch,
  });
}

/**
 * Hand the LIVE camera to the room painter (Map_drawMap @ 0x5f190-0x5f198
 * reads [camera+0x14]/[+0x16] every frame). Returns true when it changed.
 * @param {any} c
 * @param {any} nav
 * @returns {boolean}
 */
export function rop2PublishRoomCamera(c, nav) {
  if (typeof c.rop2.setRoomCamera !== 'function' || !nav) return false;
  const prev = c.state.world.cameraPainted;
  c.rop2.setRoomCamera({ sceneId: nav.mapId, x: nav.camera.x, y: nav.camera.y });
  c.state.world.cameraPainted = { mapId: nav.mapId, x: nav.camera.x, y: nav.camera.y };
  return !prev || prev.mapId !== nav.mapId || prev.x !== nav.camera.x || prev.y !== nav.camera.y;
}

/**
 * @param {any} c
 * @param {any} nav
 * @returns {void}
 */
export function rop2PublishNavCursor(c, nav) {
  // [tick-fix] the inspect anchor keeps the view words on every publish
  // (a cursor move used to drop them, so a harness reading showY after a
  // key/tap saw undefined).
  const view = nav.view ?? {};
  c.state.world.navPublished = `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`;
  c.canvas.dataset.rop2WorldCursor = JSON.stringify({
    mapId: nav.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
    mapW: view.mapW, mapH: view.mapH,
    edgeDir: nav.cursor.edgeDir ?? ROP2_EDGE_NONE,
  });
}

/**
 * Cursor_initValue @ 0x3126c + Map_initVar @ 0x5c34c on a map load/re-entry.
 * S11-05: an event dispatched from Cursor_doingOkKey @ 0x30dd4 runs INSIDE
 * GameFrame_Render @ 0x45850 (Cursor_drawCursor @ 0x31170). The renderer already
 * loaded into MainFrame_Render @ 0x5b81c is the GameFrame one, so the new
 * EventMgr layer (dialogue/popup/select) must wait for the next native render.
 *
 * GameFrame_Process first-draw flag [+0x4]: set by SetFirstDraw @ 0x4328c
 * (called from SetElementFunc @ 0x432f4 on every element-reinstall handoff),
 * cleared after the one checkObject rescan @ 0x4592c. The rescan re-runs
 * Cursor_checkObject at the stationary cursor once on the first idle
 * GameFrame — NOT every frame (S05-06).
 * @param {any} c
 * @returns {void}
 */
export function rop2ResetWorldNav(c) {
  c.state.world.firstDrawPending = true;
  const session = c.rop2.session;
  // [p2-F5] F1 deferred-1: a map load re-arms the GameFrame element
  // (GameFrame_changeLoadRes @ 0x44c2c / Map_initVar @ 0x5c41c clears the
  // camera cells) — the quick bag never survives it.
  if (c.state.qm.active?.open) {
    c.state.qm.active.open = false;
    c.rop2QmPublish?.({ verdict: 'map-load' });
  }
  const scene = c.rop2.pack2.scenario.byScene.get(session.mapId);
  const dims = scene ? c.rop2.pack2.imageDimensions.get(rop2SceneBackdropId(scene)) : null; // [map+4] room id (@ 0x60fe8)
  if (!scene || !dims) {
    c.state.world.nav = null;
    c.canvas.dataset.rop2WorldCursor = '';
    return;
  }
  const view = rop2MapViewRect(dims.w, dims.h); // Map_initVar 0x5c34c
  const nav = {
    mapId: session.mapId,
    // The Map_initVar block this nav was seeded from: the VM replaces
    // session.camFx on EVERY map load (enterMap = Map_initVar
    // @ 0x5c41c-0x5c438), so a re-entry of the same map id re-seeds too.
    block: session.camFx ?? null,
    view,
    cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1), // @ 0x3126c
    camera: { x: view.camX, y: view.camY }, // Map_initVar seed @ 0x5c3f0/@ 0x5c414
  };
  c.state.world.nav = nav;
  rop2BindNavToVmBlocks(c, nav, session);
  rop2PublishRoomCamera(c, nav);
  // Cursor_initValue @ 0x3126c: the cursor sprite restarts idle/examine (at the
  // VM cursor position; a move the entry script made re-derives edge/hover on
  // the next nav.cursor read, after this init).
  const seedPos = typeof session.getRoomCursor === 'function' ? session.getRoomCursor() : nav.cursor;
  c.rop2.setRoomCursor?.({ sceneId: nav.mapId, x: seedPos.x, y: seedPos.y, verb: 'init' });
  c.canvas.dataset.rop2WorldCursor = JSON.stringify({
    mapId: session.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
    mapW: view.mapW, mapH: view.mapH,
  });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function rop2WorldInputOpenAtIdle(c) {
  const g = c.rop2.session.game;
  return worldInputEnabledRoP2({
    titleBannerStep: g.titleBannerStep ?? -1,
    cameraState: rop2WorldCameraState(c),
    keyLatched: true,
  });
}

/**
 * One GameFrame_KeyProc direction arm = Cursor_moveAndCheck @ 0x31c94 in a
 * native dir code with the LATCH's step.
 * @param {any} c
 * @param {number} dirCode
 * @param {number} [nowMs]
 * @returns {string}
 */
export function rop2IdleCursorStep(c, dirCode, nowMs = readRop2WallMs(c)) {
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) return 'world:no-geometry';
  // [+0x21] && motion 1 (the OK press still animating) swallows the move.
  const step = rop2CursorMoveStep(c.state.input.keyLatch, dirCode, nowMs, {
    okAnimating: c.rop2.roomCursorOkBusy?.() === true,
    // S18-13: Cursor_moveAndCheck samples currentTime AGAIN on the slow path
    // (@ 0x32068 and the other arms); a crossing 500 ms boundary around
    // 0x3208c returns without moving. Feed the independent read.
    secondNowMs: readRop2WallMs(c),
    policy: c.patchPolicy ?? ROP2_FALLBACK_POLICY,
  });
  if (step.blocked) return 'world:step-blocked:ok-anim'; // @ 0x31cc8: the OK press still animates
  if (step.motion && step.motion.act === 2) rop2PublishRoomCursor(c, nav, 'motion', { motion: step.motion });
  const stepped = cursorStepRoP2(dirCode, { ...nav.cursor, step: Math.abs(step.delta) }, nav.camera, nav.view, rop2WorldData(c));
  const cursor = { ...stepped.cursor };
  delete (/** @type {any} */ (cursor)).step;
  nav.cursor = cursor;
  nav.camera = stepped.camera;
  nav.hover = stepped.hover;
  rop2PublishNavCursor(c, nav);
  // Cursor_moveX/Y's dead band moved the LIVE camera (@ 0x31774/@ 0x31428): the
  // room painter scrolls with it, and Cursor_drawCursor moved with the step.
  rop2PublishRoomCamera(c, nav);
  rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: stepped.edgeDir, hover: stepped.hover } });
  if (step.motion && step.motion.act === 3) rop2PublishRoomCursor(c, nav, 'motion', { motion: step.motion });
  void Promise.resolve(c.rop2RepaintAfterTap?.()).catch((error) => {
    c.canvas.dataset.rop2HostError = String(error?.message ?? error);
  });
  const dirName = ['up', 'down', 'left', 'right'][dirCode] ?? String(dirCode);
  return `world:step:${dirName}:${Math.abs(step.delta)}:${stepped.edgeDir !== ROP2_EDGE_NONE ? 'edge' : (stepped.hover?.latched ? 'latch' : 'open')}`;
}
