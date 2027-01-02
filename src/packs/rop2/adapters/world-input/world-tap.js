// @ts-check
/**
 * Pack-2 host world input — World tap verdict/move/gate publishing and the world-tap press owner.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { resolveWorldTapRoP2 } from '../../domain/cursor.js';
import { rop2GameFrameKeyPressed } from '../../presentation/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY } from '../../presentation/ui/keys.js';
import {
  rop2WorldCameraState,
  rop2WorldNavStale,
  rop2PublishRoomCursor,
  rop2PublishRoomCamera,
  rop2PublishNavCursor,
  rop2ResetWorldNav,
} from './world-nav.js';
import { rop2WorldData } from './world-objects.js';

/**
 * Publish the +0x370 banner/camera gate state for a refused tap.
 * @param {any} c
 * @param {string | null} reason
 * @param {{ accepted?: boolean }} [options]
 * @returns {void}
 */
export function rop2PublishWorldGate(c, reason, { accepted = false } = {}) {
  const g = c.rop2.session.game;
  c.canvas.dataset.rop2WorldGate = JSON.stringify({
    accepted,
    reason: accepted ? null : reason,
    titleBannerStep: g.titleBannerStep ?? -1, // signed: -1 open, 0..25 banner
    cameraState: rop2WorldCameraState(c),
    wait: c.rop2.session.wait ?? null,
  });
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {number} cameraState
 * @returns {any}
 */
export function readRop2WorldTapVerdict(c, nav, lx, ly, cameraState) {
  const session = c.rop2.session;
  // The screen<->world conversion reads the LIVE camera (Map_getCameraY
  // @ 0x31684 / Map_getCameraX @ 0x3222c) and the renderer paints with the
  // same words (boot.roomOrigin, Map_drawMap @ 0x5f190-0x5f198): a tap near
  // the dead band scrolls the camera (Cursor_moveX/Y → Map_moveCameraX/Y
  // @ 0x31774/@ 0x31428) and the next tap converts through the moved one.
  return resolveWorldTapRoP2({
    g: session.game, logicalX: lx, logicalY: ly,
    cursor: nav.cursor, camera: nav.camera, view: nav.view,
    world: rop2WorldData(c), cameraState,
    keyLatched: c.state.input.keyLatch.code !== ROP2_NOKEY,
  });
}

/**
 * Every moved verdict (the partial Y-only one, the camera-gated one and the
 * dispatching ones) leaves the cursor AND the camera where
 * GameFrame_checkTouchPoint put them — the touch move is not gated.
 * @param {any} c
 * @param {any} nav
 * @param {any} verdict
 * @returns {boolean}
 */
export function applyRop2WorldTapMove(c, nav, verdict) {
  if (!verdict.cursor) return false;
  // GameFrame_checkTouchPoint @ 0x42e5c runs Cursor_forTouchMoveY @ 0x42ef0
  // (full Y move + checkMapEdge + checkObject tail) BEFORE Cursor_forTouchMoveX
  // @ 0x42f5c (full X move + checkMapEdge + checkObject tail), so any
  // intermediate foot transition at (oldX,newY) resets half-rate/fast-motion.
  if (verdict.afterY) {
    nav.cursor = verdict.afterY.cursor;
    nav.camera = { x: verdict.afterY.camera.x, y: verdict.afterY.camera.y };
    nav.hover = verdict.afterY.hover ?? null;
    rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: verdict.afterY.edgeDir, hover: verdict.afterY.hover } });
  }
  nav.cursor = verdict.cursor;
  nav.camera = { x: verdict.camera.x, y: verdict.camera.y };
  nav.hover = verdict.hover ?? null;
  rop2PublishRoomCamera(c, nav);
  // the cursor sprite moved too (its foot/hover look follows the
  // checkMapEdge + checkObject tail): the frame owes a repaint.
  rop2PublishRoomCursor(c, nav, 'refresh', { refreshed: { edgeDir: verdict.edgeDir, hover: verdict.hover } });
  rop2PublishNavCursor(c, nav);
  return true;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
export async function publishRop2WorldGatedTap(c, nav, lx, ly, verdict, cameraMoved) {
  const d = c.canvas.dataset;
  rop2PublishWorldGate(c, verdict.reason);
  // Camera gate: the -5 stays latched (KeyProc @ 0x44d84 returns without the
  // -9999 store) — the pump presses it once the state is 0.
  if (verdict.okPending === true) c.state.world.okLatch = { mapId: nav.mapId };
  d.rop2WorldTap = JSON.stringify({
    x: lx, y: ly, type: verdict.type, reason: verdict.reason, mapId: c.rop2.session.mapId,
    okPending: verdict.okPending === true,
    ...(verdict.cursor ? { cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
  });
  d.rop2WorldVerb = verdict.okPending === true ? `latched:${verdict.reason}` : `refused:${verdict.reason}`;
  if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
  return `world:consume-gated:${verdict.reason}`;
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
export async function publishRop2WorldOutsideTap(c, nav, lx, ly, verdict, cameraMoved) {
  const d = c.canvas.dataset;
  // Cursor_forTouchMoveY @ 0x31618-@ 0x31634 clears a stale [+0x21] latch
  // BEFORE testing the Y band (@ 0x31638).
  if (!verdict.cursor) rop2PublishRoomCursor(c, nav, 'touchGate');
  d.rop2WorldTap = JSON.stringify({
    x: lx, y: ly, type: verdict.type, mapId: c.rop2.session.mapId,
    ...(verdict.partial ? { partial: verdict.partial, cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
  });
  d.rop2WorldVerb = 'none:outside-map';
  if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
  return 'world:consume-outside-map';
}

/**
 * @param {any} nav
 * @param {number} lx
 * @param {number} ly
 * @param {any} verdict
 * @returns {any}
 */
export function buildRop2WorldTapBase(nav, lx, ly, verdict) {
  return {
    x: lx, y: ly, type: verdict.type, kind: verdict.hover?.kind ?? null,
    eventId: verdict.eventId ?? null,
    mapId: nav.mapId,
    cursorX: nav.cursor.x, cursorY: nav.cursor.y,
    camX: nav.camera.x, camY: nav.camera.y,
    edgeDir: verdict.edgeDir ?? null,
    dir: verdict.dir ?? null, edge: verdict.edge ?? null,
  };
}

/**
 * @param {any} c
 * @param {any} nav
 * @param {any} verdict
 * @param {any} tapBase
 * @param {boolean} cameraMoved
 * @returns {Promise<string>}
 */
export async function runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved) {
  const d = c.canvas.dataset;
  const hoverKind = verdict.hover?.kind ?? null;
  if (verdict.latchBusy === true) {
    // GameFrame_KeyPressed @ 0x43468: the touch-posted -5 is refused while a
    // key stands in _iKeyCode — the Y-then-X move above stands (and its
    // hover), but no OK press runs, nothing dispatches, and the slot is
    // untouched (a camera-gated earlier touch keeps its pending press).
    d.rop2WorldTap = JSON.stringify({ ...tapBase, latchBusy: true });
    d.rop2WorldVerb = 'cursor-move:latch-busy';
    if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
    return 'world:move:latch-busy';
  }
  // Gate open: this frame's KeyProc presses the ONE latched -5 (a
  // camera-gated earlier touch shares the same key slot — never twice).
  c.state.world.okLatch = null;
  // GameFrame_checkTouchPoint @ 0x42f68-@ 0x42f78 posts -5 via nBASE_KeyPressed:
  // updates _iBKeyCode = -5 and _lBeforClickTime, breaking double-click chain
  // (S05-05).
  rop2GameFrameKeyPressed(c.state.input.keyLatch, ROP2_KEY.OK, performance.now(), performance.now());
  // Cursor_pressOkKey @ 0x30c2c: the OK motion (action 1) starts and the
  // [+0x21] latch is set; the verb it latched runs when the motion ends
  // (Cursor_doingOkKey, the room frame's okDone) — with nothing latched
  // the motion just plays out back to idle (@ 0x30e5c).
  rop2PublishRoomCursor(c, nav, 'press');
  c.state.world.okSeq += 1;
  tapBase.okSeq = c.state.world.okSeq;
  rop2PublishWorldGate(c, null, { accepted: true });
  d.rop2WorldTap = JSON.stringify(tapBase);
  if (verdict.type === 'move') {
    c.state.world.okPending = null;
    d.rop2WorldVerb = 'cursor-move';
    if (cameraMoved) await Promise.resolve(c.rop2RepaintAfterTap?.());
    return 'world:move';
  }
  if (verdict.type !== 'edge' && verdict.type !== 'hotspot') {
    throw new Error(`rop2 world input MISSING: no VM verb for tap verdict type ${String(verdict.type)}`);
  }
  c.state.world.okPending = {
    okSeq: c.state.world.okSeq, mapId: nav.mapId, block: nav.block, type: verdict.type, kind: hoverKind,
    edge: verdict.edge ?? null, trigger: verdict.trigger ?? null, eventId: verdict.eventId ?? null,
    verbLabel: verdict.type === 'edge'
      ? `moveEdge(${verdict.edge}):${verdict.trigger}`
      : `dispatchEvent(${verdict.trigger},${verdict.eventId})`,
  };
  d.rop2WorldVerb = `ok-anim:${verdict.type}`;
  await Promise.resolve(c.rop2RepaintAfterTap?.());
  return `world:press:${verdict.type}:${hoverKind ?? '-'}:${verdict.eventId ?? '-'}`;
}

/**
 * One idle-world canvas tap through the cursor2 pipeline. Returns the verdict
 * label published into dataset.rop2SoftkeyTap.
 * @param {any} c
 * @param {number} lx
 * @param {number} ly
 * @returns {Promise<string>}
 */
export async function handleRoP2WorldTap(c, lx, ly) {
  const session = c.rop2.session;
  const d = c.canvas.dataset;
  if (rop2WorldNavStale(c)) rop2ResetWorldNav(c);
  const nav = c.state.world.nav;
  if (!nav) {
    d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'no-geometry', mapId: session.mapId });
    d.rop2WorldVerb = 'none:no-geometry';
    return 'world:no-geometry';
  }
  // Cursor_forTouchMoveY @ 0x31618-@ 0x3162c: while the OK motion plays
  // ([+0x21] set, motion 1) the touch returns 0 before anything moves —
  // no cursor/camera move and no -5 (GameFrame_checkTouchPoint @ 0x42ef4
  // → MainFrame_initTouchPoint).
  if (c.rop2.roomCursorOkBusy?.() === true) {
    d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-ok-anim', mapId: session.mapId, okSeq: c.state.world.okSeq });
    d.rop2WorldVerb = 'none:ok-anim';
    return 'world:consume-ok-anim';
  }
  const cameraState = rop2WorldCameraState(c);
  const verdict = readRop2WorldTapVerdict(c, nav, lx, ly, cameraState);
  const cameraMoved = applyRop2WorldTapMove(c, nav, verdict);
  if (verdict.type === 'consume-gated') return publishRop2WorldGatedTap(c, nav, lx, ly, verdict, cameraMoved);
  if (verdict.type === 'consume-outside-map') return publishRop2WorldOutsideTap(c, nav, lx, ly, verdict, cameraMoved);
  const tapBase = buildRop2WorldTapBase(nav, lx, ly, verdict);
  return runRop2WorldTapPress(c, nav, verdict, tapBase, cameraMoved);
}
