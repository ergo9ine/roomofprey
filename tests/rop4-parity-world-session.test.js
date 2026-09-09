/** The world cursor session (cursor4.js `makeCursor4({ world })`) over the live
 *  boot camera: the shipped Touch_Proc arms through the parity-tested
 *  cursormove4.js routines (tests/rop4-parity-world.test.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { initCameraVar4 } from '../src/game/rop4/camera4.js';
import {
  makeCursor4, pressCursor4, dragCursor4, releaseCursor4, pressOkKey4, doingOkKey4,
  resetCursorForSceneLoad4, resetCursorForOp4,
} from '../src/game/rop4/cursor4.js';
import { cursorTapAction4 } from '../src/game/rop4/events4.js';
import { procCursorFrame4 } from '../src/game/rop4/cursor4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

async function world(imgW, imgH, { edgeMap = [0, 0, 0, 0] } = {}) {
  const canvas = { width: 0, height: 0, getContext: () => null };
  const boot = await createRoP4Boot({ fetchJson, canvas });
  const fx = boot.session.game.cameraFx4;
  initCameraVar4(fx, { lcdW: 400, lcdH: 240, imgW, imgH });
  const map = { imgW, imgH };
  const cur = makeCursor4({
    frame: { x0: 0, y0: 0, w: 400, h: 240 },
    bg: { w: imgW, h: imgH },
    world: { camera: () => fx, map: () => map, canMoveMap: (d) => edgeMap[d] > 0, screen: { w: 400, h: 240 } },
  });
  return { fx, cur, map };
}

test('rop4 world session: the cursor starts at the MoveCenter point of the room view (map space)', async () => {
  const w = await world(324, 240); // view 324 wide at viewX 18, no scroll
  assert.deepEqual({ ...w.cur.cursor }, { x: 162, y: 120 }, 'frameX + curX + (viewW >> 1)');
  const wide = await world(421, 240); // scrolls: curX = (421>>1) - 180 = 30
  assert.equal(wide.fx.curX, 30);
  assert.deepEqual({ ...wide.cur.cursor }, { x: 30 + 180, y: 120 });
});

test('rop4 world session: a press WARPS the cursor to the finger through viewX/curX (MoveTouchX @0x6040c)', async () => {
  const w = await world(324, 240);
  const press = pressCursor4(w.cur, { x: 18 + 100, y: 60 });
  assert.equal(press.kind, 'tracked');
  assert.deepEqual({ ...w.cur.cursor }, { x: 100, y: 60 }, 'world = screen - viewX + curX');
  // outside the room view (the pillar bar): the press is dropped, the cursor stays
  const out = pressCursor4(w.cur, { x: 5, y: 60 });
  assert.equal(out.kind, 'dropped');
  assert.deepEqual({ ...w.cur.cursor }, { x: 100, y: 60 });
});

test('rop4 world session: release within 4px confirms at the RELEASE point (MoveTouchXY @0x6030c + PressOkKey)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const rel = releaseCursor4(w.cur, { x: 18 + 10, y: 10 });
  assert.equal(rel.kind, 'moved');
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'Y floor 12');
  const miss = releaseCursor4(w.cur, { x: 18 + 5, y: 5 });
  assert.equal(miss.kind, 'dropped', 'no press gesture left');
  assert.equal(miss.why, 'no-press-gesture');
  // the full-frame gate still fires when the tap is small but the release
  // leaves the view (press/release 3px apart, release past the edge)
  pressCursor4(w.cur, { x: 18 + 323, y: 100 });
  const out = releaseCursor4(w.cur, { x: 18 + 326, y: 100 });
  assert.equal(out.kind, 'dropped');
  assert.equal(out.why, 'outside-frame', 'selectable @0x94d78 passes (|dx|=3), frame gate @0x95068 drops');
  // ... and the selectable gate fires BEFORE the frame gate (native order)
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const far = releaseCursor4(w.cur, { x: 390, y: 100 });
  assert.equal(far.kind, 'dropped');
  assert.equal(far.why, 'release-too-far', 'selectable @0x94d78 runs before the frame gate @0x95068');
});

test('rop4 world session: release >4px from the press is a drag — silent cancel (Touch_IsInGameSelectable @0x97e78)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'the press warps the cursor (MoveTouchX/Y @0x94fcc/@0x94fd8; Y floor 12)');
  const rel = releaseCursor4(w.cur, { x: 18 + 200, y: 150 });
  assert.equal(rel.kind, 'dropped', '|dx|=190 > 4: no MoveTouchXY/PressOkKey @0x94d84');
  assert.equal(rel.why, 'release-too-far');
  assert.deepEqual({ ...w.cur.cursor }, { x: 10, y: 12 }, 'the cancel moves nothing: the cursor keeps the press warp');
  assert.deepEqual({ ...w.cur.touch }, {
    pressX: -1, pressY: -1, releaseX: -1, releaseY: -1,
    dragX: -1, dragY: -1, dragPrevX: -1, dragPrevY: -1,
  }, 'InitTouchAll @0x97d98 clears every touch cell');
  // end-to-end: the tap seam reports the drop, never a confirm (no ripple,
  // no OK-counter bump — the caller only bumps on confirm/edge/pending)
  pressCursor4(w.cur, { x: 18 + 10, y: 10 });
  const tap = cursorTapAction4(w.cur, { doors: [], zones: [], colAni: [], ncolAni: [], par: [] }, { header: {} }, { x: 18 + 200, y: 150 });
  assert.equal(tap.kind, 'dropped');
  assert.equal(tap.tap, null);
  assert.equal(w.cur.latched, false, 'PressOkKey @0x5f178 never ran: the +0x25 latch stays clear');
});

test('rop4 world session: the 4px tap gate is inclusive per axis (|d|<=4 on both axes @0x97e9c/@0x97ebc)', async () => {
  const w = await world(324, 240);
  const PX = 18 + 100; const PY = 100; // press point; the cursor lands on (100,100)
  const cases = [
    // [dx, dy, confirms]
    [0, 0, true], [4, 0, true], [-4, 0, true], [0, 4, true], [0, -4, true],
    [4, 4, true], [-4, -4, true], [4, -4, true],
    [5, 0, false], [-5, 0, false], [0, 5, false], [0, -5, false],
    [4, 5, false], [5, 4, false], [5, 5, false],
  ];
  for (const [dx, dy, confirms] of cases) {
    pressCursor4(w.cur, { x: PX, y: PY });
    const rel = releaseCursor4(w.cur, { x: PX + dx, y: PY + dy });
    assert.equal(rel.kind, confirms ? 'moved' : 'dropped', `dx=${dx} dy=${dy}`);
    if (!confirms) assert.equal(rel.why, 'release-too-far', `dx=${dx} dy=${dy}`);
  }
  // a confirming edge release still lands MoveTouchXY at the release point
  pressCursor4(w.cur, { x: PX, y: PY });
  releaseCursor4(w.cur, { x: PX + 4, y: PY - 4 });
  assert.deepEqual({ ...w.cur.cursor }, { x: 104, y: 96 });
});

test('rop4 world session: drag-then-release cancels the tap but keeps the drag-side camera pan (Touch_Proc @0x94fe0 vs @0x94d78)', async () => {
  const w = await world(421, 240);
  const x0 = 100;
  pressCursor4(w.cur, { x: x0, y: 100 });
  const curBefore = w.fx.curX;
  dragCursor4(w.cur, { x: x0 + 20, y: 100 });
  assert.equal(w.fx.curX, curBefore + 20, 'the drag pans the camera (MoveCameraX @0x950bc)');
  const atDrag = { ...w.cur.cursor };
  const rel = releaseCursor4(w.cur, { x: x0 + 20, y: 100 });
  assert.equal(rel.kind, 'dropped', '|dx|=20: the release cancels');
  assert.equal(rel.why, 'release-too-far');
  assert.equal(w.fx.curX, curBefore + 20, 'the cancel keeps the drag-side pan');
  assert.deepEqual({ ...w.cur.cursor }, atDrag, 'the cancel runs no MoveTouchXY: the cursor keeps the drag warp');
});

test('rop4 world session: a drag pans the camera by (drag - previous) after warping (Touch_Proc @0x94fe0)', async () => {
  const w = await world(421, 240);
  const x0 = 100;
  pressCursor4(w.cur, { x: x0, y: 100 });
  const curBefore = w.fx.curX;
  dragCursor4(w.cur, { x: x0 + 12, y: 100 });
  assert.equal(w.fx.curX, curBefore + 12, 'MoveCameraX(drag.x - prev.x) @0x950bc');
  dragCursor4(w.cur, { x: x0 + 5, y: 100 });
  assert.equal(w.fx.curX, curBefore + 12 - 7);
  dragCursor4(w.cur, { x: x0 + 400, y: 100 }); // past the press band
  assert.equal(w.fx.curX, curBefore + 12 - 7, 'outside the band: the flag clears, the camera stays');
});

test('rop4 world session: an armed map edge (CanMoveMap) turns the confirm into the edge event', async () => {
  const w = await world(324, 240, { edgeMap: [0, 0, 5, 0] }); // left edge armed
  pressCursor4(w.cur, { x: 18 + 4, y: 100 });
  assert.equal(w.cur.edgeHeld, true, 'CheckMapEdge @0x5f254 -> [+0x22] = 2');
  assert.equal(w.cur.scanGate, 2);
  const out = cursorTapAction4(w.cur, { doors: [], zones: [], colAni: [], ncolAni: [], par: [] }, { header: {} }, { x: 18 + 4, y: 100 });
  // [rop4-parity-room] the armed edge puts the FOOT cursor up (type 2, ChangeFootCursor @0x5e2e8): `ProcCursor @0x5f418` takes its
  // type-2 arm and DoingOkKey (-> OnMsgMoveEdge) waits until the press animation (sprite slot 1) reached its last frame
  // (`cmp r3,r0,asr #24; bge @0x5f4b8`; the pre-audit pin expected the edge on the release itself - non-native, see
  // tests/rop4-parity-room-cursor.test.js for the ARM replay of ProcCursor).
  assert.equal(out.kind, 'pending');
  assert.equal(w.cur.latched, true, 'PressOkKey latched @0x5f1e8, DoingOkKey has not run');
  assert.equal(procCursorFrame4(w.cur, () => 6), null, 'frame 0 of the press animation: still waiting');
  w.cur.blk[0xb4] = 6; // DrawCursor's per-draw frame counter reached SP_GetMaxFrame
  const edge = procCursorFrame4(w.cur, () => 6);
  assert.equal(edge.edge, true);
  assert.equal(edge.dir, 2);
  assert.equal(w.cur.latched, false, 'DoingOkKey unlatches @0x5f408');
  // off the edge the gate re-opens
  pressCursor4(w.cur, { x: 18 + 150, y: 100 });
  assert.equal(w.cur.edgeHeld, false);
  assert.equal(w.cur.scanGate, 0x64);
});

test('rop4 world session: scene-load InitValue and op14 MoveCenter(flag)', async () => {
  const w = await world(324, 240);
  pressCursor4(w.cur, { x: 18 + 40, y: 30 });
  resetCursorForOp4(w.cur, 14, 1); // flag 1: the cursor is inside the inner box -> kept
  assert.deepEqual({ ...w.cur.cursor }, { x: 40, y: 30 }, 'CheckCursorInsideMap @0x5e4d0 keeps an inside cursor');
  resetCursorForOp4(w.cur, 14, 0);
  assert.deepEqual({ ...w.cur.cursor }, { x: 162, y: 120 });
  pressOkKey4(w.cur, null, null);
  assert.equal(w.cur.latched, true);
  resetCursorForSceneLoad4(w.cur); // Cursor::InitValue @0x5f02c clears the latch
  assert.equal(w.cur.latched, false);
  assert.equal(doingOkKey4(w.cur).kind, 'idle');
});
