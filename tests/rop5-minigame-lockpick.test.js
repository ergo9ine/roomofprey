/**
 * Pack-5 LockPick (op239, form 36) controller proofs — G-MG-2 / P5-C30.
 *
 * Every expectation is derived from the guest bytes re-read for this
 * batch (`libmyst.original.arm32`): Run @0x165624, SetLockPickParam
 * @0x16524c, __SetCylinderData @0x164b80, __ChangeState @0x164e98,
 * __Update @0x16504c, OnDraw @0x165380, Proc @0x164acc,
 * CheckCollision_BoxToBox @0x164a94. Shipped launcher witness:
 * block 16031 op239 (row 0, scrA 38, scrB 39).
 *
 * Suite by name: `node --test tests/rop5-minigame-lockpick.test.js`.
 * @module tests/rop5-minigame-lockpick
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { rop5LockPickFormGeometry } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';

import {
  ROP5_LOCKPICK_CYLINDER_SLOTS,
  ROP5_LOCKPICK_FORM,
  ROP5_LOCKPICK_OP,
  ROP5_LOCKPICK_PICK_HOME_DX,
  ROP5_LOCKPICK_SET,
  ROP5_LOCKPICK_SPEED_NUM,
  ROP5_LOCKPICK_STATE,
  createRoP5LockPick,
  failRoP5LockPick,
  roP5LockPickBoxesOverlap,
  roP5LockPickChangeState,
  roP5LockPickCylinders,
  roP5LockPickProcDone,
  stepRoP5LockPick,
  roP5LockPickPlan,
} from '../src/ui/rop5/mg-lockpick.js';

// SET_27-shaped row: types [0,-1,2,5,...], periods in the second half.
const ROW = [0, -1, 2, 5, -1, -1, -1, -1, -1, -1, 300, 0, 60, 30, 0, 0, 0, 0, 0, 0];
const GEO = {
  pickHome: { x: 100, y: 200 },
  pickFrame: { x: 0, y: 0, w: 20, h: 10 },
  cylinders: {
    0: { x: 200, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
    2: { x: 300, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
    3: { x: 400, y: 200, frame: { x: 0, y: 0, w: 10, h: 10 }, cuts: 3 },
  },
  endBox: { x: 500, y: 190, w: 40, h: 30 },
  clipFrames: 2,
};

function liveGame(overrides = {}) {
  return createRoP5LockPick(
    { rowIndex: 0, successScript: 38, failScript: 39 },
    { row: ROW, rowCount: 4, geometry: GEO, ...overrides },
  );
}

function toPlay(game) {
  for (let i = 0; i < 12 && game.state !== ROP5_LOCKPICK_STATE.PLAY; i += 1) {
    stepRoP5LockPick(game, {});
  }
  assert.equal(game.state, ROP5_LOCKPICK_STATE.PLAY);
  return game;
}

test('op239 identity: form 36, SET_27, shipped (0,38,39) operands', () => {
  assert.equal(ROP5_LOCKPICK_OP, 239);
  assert.equal(ROP5_LOCKPICK_FORM, 36); // movs r1,#0x24 @0x165638
  assert.equal(ROP5_LOCKPICK_SET, 27); // GetXlsCount(0x1b) @0x165258
  const g = liveGame();
  assert.equal(g.successScript, 38); // [0x108] @0x165288
  assert.equal(g.failScript, 39); // [0x10c] @0x16528e
  assert.equal(g.state, ROP5_LOCKPICK_STATE.INTRO); // tail ChangeState(4)
  assert.equal(g.alpha, 100);
  assert.equal(g.pickX, 100 + ROP5_LOCKPICK_PICK_HOME_DX); // [0x234]=x+0x14
  assert.equal(g.pickY, 200); // [0x236]
});

test('cylinder decode: a<0 installs nothing, a>=3 stores type 1, speed 30/b', () => {
  const cyl = roP5LockPickCylinders(ROW);
  assert.equal(cyl.length, 3); // slots 1,4..9 have a<0 (@0x164b88)
  assert.deepEqual(cyl.map((c) => c.index), [0, 2, 3]);
  assert.equal(cyl[0].type, 0);
  assert.equal(cyl[1].type, 2);
  assert.equal(cyl[2].type, 1); // raw 5 -> 1 (@0x164c06)
  assert.equal(cyl[2].rawType, 5);
  assert.equal(cyl[0].speed, ROP5_LOCKPICK_SPEED_NUM / 300);
  assert.equal(cyl[1].speed, ROP5_LOCKPICK_SPEED_NUM / 60);
  assert.equal(ROP5_LOCKPICK_CYLINDER_SLOTS, 10); // cmp #0xa @0x165328
});

test('out-of-range row dies at once and never fires (SetDead leg)', () => {
  const g = createRoP5LockPick(
    { rowIndex: 9, successScript: 38, failScript: 39 },
    { rowCount: 4 },
  );
  assert.equal(g.dead, true);
  assert.equal(g.done, true);
  assert.equal(g.fired, null);
  assert.equal(roP5LockPickProcDone(g), true); // Proc @0x164acc
});

test('strict box overlap: touching edges do not collide (@0x164a94)', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 9, y: 0, w: 10, h: 10 }), true);
  assert.equal(roP5LockPickBoxesOverlap(a, { x: 0, y: 10, w: 10, h: 10 }), false);
});

test('intro fade: alpha -10 per frame, then play (@0x16548e)', () => {
  const g = liveGame();
  for (let i = 0; i < 10; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.alpha, 0);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.INTRO);
  stepRoP5LockPick(g, {});
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY);
});

test('touch grab, drag and release follow [0x238]/[0x23a]/[0x234]', () => {
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] }); // inside pick box (120..140)
  assert.equal(g.grabbed, true);
  assert.equal(g.grabOffset, 5);
  stepRoP5LockPick(g, { pointer: [165, 205] });
  assert.equal(g.pickX, 160);
  stepRoP5LockPick(g, { released: true });
  assert.equal(g.grabbed, false);
  // A press outside the pick box never grabs.
  stepRoP5LockPick(g, { press: [10, 10] });
  assert.equal(g.grabbed, false);
});

test('cylinder collision pushes back AND fails (ChangeState(2) @0x165196)', () => {
  // Audit A-01: the collide leg loads r1=2 and branches to the shared
  // ChangeState tail @0x165244 — it is FAIL_A, not a plain block. The
  // Unicorn vector on the original returns state 2 / result 39.
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [205, 205] }); // pick 200..220 vs cyl 200..210
  assert.equal(g.pickX, 180); // push-back @0x16518e-a2 still happens first
  assert.equal(g.progress, 0);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.FAIL_A);
  assert.equal(g.resultScript, 39); // [0x110]=[0x10c] @0x164fcc-d2
  stepRoP5LockPick(g, {}); // collision frame already drew cut 0; cut 1 ends now
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10);
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.fired, null);
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 39);
  assert.equal(g.done, true);
});

test('form 36 / SET_40 / sprite 449 publish native per-cut geometry and art', async () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const getGeometry = await rop5LockPickFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const geo = getGeometry({ row: 0 });
  assert.deepEqual(geo.pickHome, { x: 132, y: 332, w: 746, h: 82 });
  assert.deepEqual(geo.pickHitFrame, { x: -734, y: 23, w: 734, h: 36 });
  assert.deepEqual(geo.pickGrabFrame, { x: -733, y: -85, w: 732, h: 266 });
  assert.deepEqual(geo.endBox, { x: 834, y: 347, w: 26, h: 49 });
  assert.equal(geo.endCapCentre, 839); // parent, not overlap box (centre 847)
  assert.deepEqual(geo.endClipHome, { x: 834, y: 372 });
  assert.deepEqual(Object.entries(geo.cylinders).map(([i, c]) => [Number(i), c.x, c.y, c.cuts]),
    [[1, 208, 154, [30, 4, 6]], [4, 403, 154, [30, 4, 6]], [8, 663, 154, [30, 4, 6]]]);
  assert.notDeepEqual(geo.cylinders[1].frames[0][0], geo.cylinders[1].frames[0][1], 'area changes with cut');
  const game = createRoP5LockPick({ rowIndex: 0, successScript: 38, failScript: 39 },
    { row: [ -1, 0, -1, -1, 0, -1, -1, -1, 0, -1, 0, 100, 0, 0, 100, 0, 0, 0, 100, 0 ], geometry: geo });
  assert.deepEqual(game.refusals, []);
  toPlay(game);
  assert.deepEqual(game.sounds, [37]);
  const ops = roP5LockPickPlan(game, 960, 640);
  assert.ok(ops.some((p) => p.role === 'lockpick-pick' && p.sprite.dataIdx === 4));
  assert.ok(ops.some((p) => p.role === 'lockpick-finger' && p.sprite.dataIdx === 8));
  game.cylinders[0].subState = 1; game.cylinders[0].cut = 3; game.progress = 1;
  stepRoP5LockPick(game);
  assert.equal(game.cylinders[0].speed, 0, 'compact slot 0 is already passed despite row index 1');
});

test('shipped app host geometry makes op239 playable through boot, paint, touch and fail release', async () => {
  const { play, sounds } = await minigameHost(239, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], async (boot) => ({
    lockpickGeometry: await rop5LockPickFormGeometry(readMinigameBytes, boot.tables, boot.surface),
  }));
  let frame = play.frame();
  for (let n = 0; n < 12 && frame.lockpick.state !== 0; n += 1) frame = play.frame();
  assert.equal(frame.phase, 'scene');
  assert.ok(frame.ops.filter((kind) => kind === 'sprite').length >= 5, 'original rail, pins, end and pick enter the scene plan');
  assert.deepEqual(sounds, [37]);
  play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 100, y: 355 });
  frame = play.frame();
  for (let n = 0; n < 200 && !(frame.lockpick.pins[0].subState === 0 && frame.lockpick.pins[0].cut < 4); n += 1) frame = play.frame();
  assert.ok(frame.lockpick.pins[0].subState === 0 && frame.lockpick.pins[0].cut < 4);
  play.handleTouch({ seq: 2, kind: 'touch', phase: 'moved', x: 200, y: 355 });
  for (let n = 0; n < 80 && !play.status().events.includes('lockpick:1507'); n += 1) frame = play.frame();
  assert.ok(play.status().events.includes('lockpick:1507'));
  assert.ok(sounds.includes(39));
  assert.equal(frame.lockpick, null);
  play.frame(); // native Proc observes the dead form on its next poll
  assert.ok(!play.status().waits.includes('minigame-lockpick'));
});

test('native geometry succeeds with timed drags, freezes passed slots and plays success 40', async () => {
  const tables = parseRoP5Tables(readMinigameBytes('blobs/xlsx.png/container.bin'));
  const getGeometry = await rop5LockPickFormGeometry(readMinigameBytes, tables, { width: 960, height: 640 });
  const sheet = tables.sheets.SET_27;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const row = Array.from({ length: 20 }, (_, i) => dv.getInt16(i * 2, true));
  const g = toPlay(createRoP5LockPick({ rowIndex: 0, successScript: 38, failScript: 39 },
    { row, geometry: getGeometry({ row: 0 }) }));
  stepRoP5LockPick(g, { press: [100, 355] });
  assert.equal(g.grabbed, true);
  for (let n = 0; n < 1000 && g.state === 0; n += 1) {
    const c = g.cylinders[g.progress];
    const pin = c && g.geometry.cylinders[c.index];
    if (!c) stepRoP5LockPick(g, { pointer: [835 + g.grabOffset, 355] });
    else if (c.subState === 1) {
      stepRoP5LockPick(g, { pointer: [pin.x + pin.frames[1][c.cut].x + 1 + g.grabOffset, 355] });
    } else stepRoP5LockPick(g);
  }
  assert.equal(g.state, 1);
  assert.equal(g.progress, 3);
  assert.ok(g.sounds.includes(40));
  assert.ok(roP5LockPickPlan(g, 960, 640).some((p) => p.role === 'lockpick-success' && p.sprite.dataIdx === 18));
  for (let n = 0; n < 40 && !g.done; n += 1) stepRoP5LockPick(g);
  assert.equal(g.fired, 38);
});

test('leftward drag re-anchors the grab offset and never retreats (@0x16512e)', () => {
  const g = toPlay(liveGame());
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [165, 205] });
  assert.equal(g.pickX, 160);
  stepRoP5LockPick(g, { pointer: [125, 205] }); // leftward sample
  assert.equal(g.pickX, 160); // pick does not move
  assert.equal(g.grabOffset, -35); // [0x23a] = curX - pickX = 125-160
  stepRoP5LockPick(g, { pointer: [130, 205] }); // rightward again, no jump
  assert.equal(g.pickX, 165);
});

test('passing the last pin can succeed on the same frame (@0x1651be)', () => {
  const g = toPlay(liveGame());
  for (const c of g.cylinders) c.subState = 1;
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [225, 205] });
  stepRoP5LockPick(g, { pointer: [325, 205] });
  assert.equal(g.progress, 2);
  stepRoP5LockPick(g, { pointer: [525, 205] }); // passes pin 3 + overlaps end
  assert.equal(g.progress, 3);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.SUCCESS); // same step, not +1 frame
});

test('pin cycle: cut clamps, sub-state moves only at clip end, speeds swap', () => {
  const g = liveGame();
  const cyl = g.cylinders[1]; // slot index 2, period 60 -> speed 0.5
  cyl.cuts = [3, 2, 2];
  cyl.speed = 1; // drive deterministically: 1 cut per frame at speed 1
  stepRoP5LockPick(g, {}); // INTRO frame still draws pins (@0x165392)
  assert.equal(cyl.cut, 1);
  assert.equal(cyl.subState, 0);
  stepRoP5LockPick(g, {});
  assert.equal(cyl.cut, 2);
  assert.equal(cyl.subState, 0); // transition needs PREVIOUS cut == last
  stepRoP5LockPick(g, {});
  assert.equal(cyl.subState, 1); // 0->1 @0x164d3e
  assert.equal(cyl.cut, 0);
  assert.equal(cyl.speed, 1.0);
  // Passed pins freeze retracted at speed 0 (@0x164d64-70).
  const passed = g.cylinders[0];
  passed.cuts = [2, 2, 2];
  passed.subState = 1;
  passed.cut = 1;
  passed.speed = 1;
  g.progress = 3; // every pin passed
  stepRoP5LockPick(g, {});
  assert.equal(passed.subState, 1);
  assert.equal(passed.speed, 0);
});

test('grab and hit boxes are different sprite frames (frame=1 vs frame=0)', () => {
  const geo = {
    ...GEO,
    pickGrabFrame: { x: 0, y: -80, w: 20, h: 100 }, // tall grab area
    pickHitFrame: { x: 0, y: 0, w: 20, h: 10 }, // thin hit area
  };
  const g = toPlay(liveGame({ geometry: geo }));
  // A press in the grab-only band (above the thin hit box) still grabs.
  stepRoP5LockPick(g, { press: [125, 150] });
  assert.equal(g.grabbed, true);
});

test('retracted pin (sub-state 1) is skipped and can be passed', () => {
  const g = toPlay(liveGame());
  g.cylinders[0].subState = 1; // [slot+6]==1 leg @0x165180
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [215, 205] });
  assert.equal(g.progress, 1); // right edge past cylinder left @0x1651b4
});

test('passing every cylinder and reaching the end zone fires scrA 38', () => {
  const g = toPlay(liveGame());
  for (const c of g.cylinders) c.subState = 1; // pins retracted: timing window
  stepRoP5LockPick(g, { press: [125, 205] });
  stepRoP5LockPick(g, { pointer: [225, 205] });
  stepRoP5LockPick(g, { pointer: [325, 205] });
  stepRoP5LockPick(g, { pointer: [425, 205] });
  assert.equal(g.progress, 3);
  stepRoP5LockPick(g, { pointer: [525, 205] }); // overlaps end box
  assert.equal(g.state, ROP5_LOCKPICK_STATE.SUCCESS);
  assert.equal(g.resultScript, 38); // [0x110]=[0x108] @0x164f8c
  // The success frame already drew the clip once (OnDraw draws the
  // new [0x244] sprite in the same call that ran __Update), so one
  // more frame ends the 2-cut clip.
  stepRoP5LockPick(g, {}); // clip end -> OUTRO
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10, 'OnDraw falls through on the clip-end frame');
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.alpha, 100);
  assert.equal(g.fired, null); // fires only at the alpha-100 frame
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 38); // RunEventScript([0x110]) @0x1654c0
  assert.equal(g.done, true);
  assert.equal(roP5LockPickProcDone(g), true);
});

test('host fail entry writes scrB 39 and fires it after the outro', () => {
  const g = toPlay(liveGame());
  failRoP5LockPick(g, ROP5_LOCKPICK_STATE.FAIL_B);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.FAIL_B);
  assert.equal(g.resultScript, 39); // [0x110]=[0x10c] @0x164fd2
  stepRoP5LockPick(g, {});
  stepRoP5LockPick(g, {});
  assert.equal(g.state, ROP5_LOCKPICK_STATE.OUTRO);
  assert.equal(g.alpha, 10);
  for (let i = 0; i < 9; i += 1) stepRoP5LockPick(g, {});
  assert.equal(g.fired, null);
  stepRoP5LockPick(g, {});
  assert.equal(g.fired, 39);
  assert.equal(g.done, true);
});

test('ChangeState same-state is a no-op and result survives (@0x164ea6)', () => {
  const g = toPlay(liveGame());
  roP5LockPickChangeState(g, ROP5_LOCKPICK_STATE.PLAY);
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY);
  assert.equal(g.resultScript, null);
});

test('missing host art is named, never guessed', () => {
  const g = createRoP5LockPick(
    { rowIndex: 0, successScript: 38, failScript: 39 },
    { row: ROW, rowCount: 4 },
  );
  assert.ok(g.refusals.some((r) => r.includes('pick-frame')));
  assert.ok(g.refusals.some((r) => r.includes('endbox')));
  toPlay(g);
  stepRoP5LockPick(g, { press: [1, 1], pointer: [999, 1] });
  assert.equal(g.state, ROP5_LOCKPICK_STATE.PLAY); // no verdict from absent art
  assert.equal(g.fired, null);
});
