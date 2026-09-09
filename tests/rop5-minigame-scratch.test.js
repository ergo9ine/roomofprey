/** RoP5 scratch minigame (P5-C32, G-MG-4): form-38 controller proofs.
 *
 * Expectations are native-derived this session from
 * libmyst.original.arm32 (Run @0x168a24, SetScratchParam @0x167ef0,
 * __ChangeState @0x167df4, __Update @0x1683c8, __ProcImageScratch
 * @0x1680ec, cancel @0x167e84, exit @0x168830) and the shipped SET_29
 * rows in city1.offline.pack. The VM dispatch (P5-C06) and boot mount
 * are the serial lane's; this suite pins the controller they mount.
 *
 * Conventions: `node --test tests/rop5-minigame-scratch.test.js`.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { referencePackEntry } from './helpers/rop5-reference-pack.js';
import { rop5ScratchFormGeometry } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';
import {
  ROP5_SCRATCH_COMPLETE_AVG,
  ROP5_SCRATCH_DISC_BOX,
  ROP5_SCRATCH_FORM,
  ROP5_SCRATCH_RADIUS,
  ROP5_SCRATCH_RUN_ADDR,
  ROP5_SCRATCH_SOUND_CANCEL,
  ROP5_SCRATCH_SOUND_COMPLETE,
  ROP5_SCRATCH_STATE,
  ROP5_SCRATCH_STEP_DIST,
  cancelRoP5Scratch,
  createRoP5Scratch,
  handleRoP5ScratchPointer,
  roP5ScratchActivate,
  roP5ScratchDiscAlpha,
  roP5ScratchPlan,
  roP5ScratchRowFromTables,
  roP5ScratchRows,
  roP5ScratchSurface,
  stepRoP5Scratch,
} from '../src/ui/rop5/mg-scratch.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACK = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');

function readStoredZipEntry(zipPath, wantName) {
  if (!fs.existsSync(zipPath)) return referencePackEntry(wantName);
  const buf = fs.readFileSync(zipPath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  const lo = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= lo; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD found');
  const count = view.getUint16(eocd + 10, true);
  const cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for (let i = 0; i < count; i += 1) {
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nlen = view.getUint16(p + 28, true);
    const elen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nlen));
    const localOff = view.getUint32(p + 42, true);
    if (name === wantName) {
      const llen = view.getUint16(localOff + 26, true);
      const xlen = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + llen + xlen;
      return new Uint8Array(buf.buffer, buf.byteOffset + start, usize);
    }
    p += 46 + nlen + elen + clen;
  }
  assert.fail(`entry ${wantName} not found in pack`);
}

const TABLES = parseRoP5Tables(readStoredZipEntry(PACK, 'xlsx.png').slice());
// Real fore geometry from the shipped image data (cuts 2/3 of sets
// 496/1355): 274x300 each, matching the 548x300 Proc panel.
const FORE_SIZES = [{ w: 274, h: 300 }, { w: 274, h: 300 }];

function newGame(rowIndex = 1, success = 157, cancel = 158) {
  const row = roP5ScratchRowFromTables(TABLES, rowIndex);
  return createRoP5Scratch({ row, success, cancel, foreSizes: FORE_SIZES });
}

function toPlay(game) {
  for (let i = 0; i < 11; i += 1) stepRoP5Scratch(game);
  assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
}

function scratchAll(game) {
  // Sweep both fores (x 0..548 in form coords) line by line; each move
  // is followed by a frame step (the native samples once per frame).
  // Stops the moment the held mean check completes the card.
  for (let y = 10; y < 300 && game.state === ROP5_SCRATCH_STATE.PLAY; y += 18) {
    handleRoP5ScratchPointer(game, { phase: 'down', x: 0, y });
    for (let x = 20; x <= 548 && game.state === ROP5_SCRATCH_STATE.PLAY; x += 20) {
      handleRoP5ScratchPointer(game, { phase: 'move', x, y });
      stepRoP5Scratch(game);
    }
    handleRoP5ScratchPointer(game, { phase: 'up', x: 548, y });
  }
}

function stepsUntil(game, state, cap = 500) {
  let n = 0;
  while (game.state !== state && n < cap) { stepRoP5Scratch(game); n += 1; }
  assert.equal(game.state, state, `reached state ${state} in ${n} steps`);
  return n;
}

describe('rop5-minigame-scratch: native constants and SET_29 rows', () => {
  test('form/run/threshold constants match the bytes', () => {
    assert.equal(ROP5_SCRATCH_FORM, 38); // movs r1,#0x26 @0x168a38
    assert.equal(ROP5_SCRATCH_RUN_ADDR, 0x168a24);
    assert.equal(ROP5_SCRATCH_COMPLETE_AVG, 80.0); // literal @0x16866e
    assert.equal(ROP5_SCRATCH_STEP_DIST, 17.5); // literal @0x168664
    assert.equal(ROP5_SCRATCH_RADIUS, 35); // 0x23 @0x168140
    assert.equal(ROP5_SCRATCH_DISC_BOX, 70); // 0x46 @0x168128
    assert.equal(ROP5_SCRATCH_SOUND_COMPLETE, 46); // movs r1,#0x2e @0x167e2e
    assert.equal(ROP5_SCRATCH_SOUND_CANCEL, 47); // movs r1,#0x2f @0x167ec4
  });

  test('shipped SET_29 rows decode as SetScratchParam reads them', () => {
    const row0 = roP5ScratchRowFromTables(TABLES, 0);
    assert.equal(row0.imageId, 496);
    assert.equal(row0.foreCount, 2);
    assert.deepEqual(row0.foreOffsets, [{ x: 0, y: 0 }, { x: 274, y: 0 }]);
    const row1 = roP5ScratchRowFromTables(TABLES, 1);
    assert.equal(row1.imageId, 1355); // block 121156 op242 row (codex MG-004)
    assert.equal(row1.foreCount, 2);
    assert.throws(() => roP5ScratchRowFromTables(TABLES, 2), /empty/);
    assert.throws(() => roP5ScratchRowFromTables(TABLES, 36), /out of range/);
  });

  test('disc alpha curve reproduces the native feather (35-dist)*255/10', () => {
    assert.equal(roP5ScratchDiscAlpha(0), 255);
    assert.equal(roP5ScratchDiscAlpha(624), 255); // d2<=624 @0x168206
    assert.equal(roP5ScratchDiscAlpha(625), 255); // trunc((35-25)*255/10) @0x16822c-250
    assert.equal(roP5ScratchDiscAlpha(900), 127); // trunc((35-30)*255/10)=127
    assert.equal(roP5ScratchDiscAlpha(1156), 25); // trunc((35-34)*255/10)=25
    assert.equal(roP5ScratchDiscAlpha(1224), 0);
    assert.equal(roP5ScratchDiscAlpha(1225), 0); // d2>1224 @0x168200
  });
});

describe('rop5-minigame-scratch: state machine (form 38)', () => {
  test('install lands in INTRO fade 100 and decays 10/frame into PLAY', () => {
    const game = newGame();
    assert.equal(game.state, ROP5_SCRATCH_STATE.INTRO); // __ChangeState(4) @0x1680ca
    assert.equal(game.fade, 100);
    for (let i = 0; i < 10; i += 1) stepRoP5Scratch(game);
    assert.equal(game.fade, 0);
    assert.equal(game.state, ROP5_SCRATCH_STATE.INTRO);
    stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
  });

  test('pointer records outside PLAY never scratch', () => {
    const game = newGame();
    handleRoP5ScratchPointer(game, { phase: 'down', x: 10, y: 10 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 200, y: 10 });
    assert.equal(roP5ScratchSurface(game).avgRevealedPct, 0);
  });

  test('scratching past the 80% mean completes and fires the success script', () => {
    const game = newGame(1, 157, 158); // block 121156 operands (1,157,158)
    toPlay(game);
    scratchAll(game);
    const surface = roP5ScratchSurface(game);
    assert.ok(surface.avgRevealedPct >= 80, `mean revealed ${surface.avgRevealedPct} >= 80`);
    assert.ok(surface.fores.every((f) => f.revealedPct > 0));
    if (game.state === ROP5_SCRATCH_STATE.PLAY) {
      handleRoP5ScratchPointer(game, { phase: 'down', x: 10, y: 10 });
      stepRoP5Scratch(game); // held mean check @0x1685da
    }
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
    // COMPLETE: check-before-increment @0x1685fc — 11 frames to SUCCESS,
    // and __ProcAlphaTrans has raised every fore pixel to 255 by then.
    assert.equal(stepsUntil(game, ROP5_SCRATCH_STATE.SUCCESS), 11);
    assert.ok(game.fores.every((f) => f.alpha.every((a) => a === 255)),
      'completion reveal raised all fore alphas to 255');
    assert.equal(game.fadeColor, 0xffffffff); // [0xcc]=-1 white veil @0x167e46
    assert.equal(game.resultScript, 157); // [0xc8]=[0xc0] @0x167e40
    stepsUntil(game, ROP5_SCRATCH_STATE.HOLD);
    stepsUntil(game, ROP5_SCRATCH_STATE.EXIT);
    let lastFx = [];
    for (let i = 0; i < 11 && !game.finished; i += 1) lastFx = stepRoP5Scratch(game);
    assert.equal(game.finished, true); // SetDead(1) @0x1a0634
    assert.equal(game.firedScript, 157);
    assert.ok(lastFx.some((f) => f.type === 'fire-script' && f.script === 157));
    assert.ok(lastFx.some((f) => f.type === 'close-form' && f.formId === 38));
  });

  test('a light scratch stays in PLAY (no fabricated completion)', () => {
    const game = newGame(0, 11, 12); // test block 27081 operands (0,11,12)
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 5, y: 5 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 60, y: 5 });
    handleRoP5ScratchPointer(game, { phase: 'up', x: 60, y: 5 });
    stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
    assert.ok(roP5ScratchSurface(game).avgRevealedPct < 80);
  });

  test('a stationary first press paints a dab; release never completes', () => {
    const game = newGame(0, 11, 12);
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 30, y: 30 });
    stepRoP5Scratch(game); // dist 0 <= 17.5 stamps the current point @0x1684ae
    assert.ok(roP5ScratchSurface(game).avgRevealedPct > 0, 'stationary dab revealed');
    handleRoP5ScratchPointer(game, { phase: 'up', x: 30, y: 30 });
    // Seed the revealed mean directly (the native harness sets the
    // fore counters the same way): released frames must NOT complete —
    // the 80.0 check lives in the held leg only @0x1683c8.
    for (const f of game.fores) f.revealed = 85;
    for (let i = 0; i < 5; i += 1) stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY, 'no completion while released');
    handleRoP5ScratchPointer(game, { phase: 'down', x: 30, y: 30 });
    const fx = stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
    assert.deepEqual(fx, [{ type: 'sound', id: 46 }]);
  });

  test('a fast stroke stamps interpolated centres plus the endpoint', () => {
    const game = newGame(0, 11, 12);
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 100, y: 100 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 150, y: 100 });
    stepRoP5Scratch(game);
    const fore = game.fores[0];
    // Endpoint pixel (fore-local 150,100) is fully revealed.
    assert.equal(fore.alpha[100 * fore.w + 150], 255);
    // Interpolated centres 117/133 (50px at dist/(2+1) spacing) too.
    assert.equal(fore.alpha[100 * fore.w + 117], 255);
    assert.equal(fore.alpha[100 * fore.w + 133], 255);
  });

  test('cancel bridge fires the cancel script through the exit fade', () => {
    const game = newGame(1, 157, 158);
    toPlay(game);
    const fx = cancelRoP5Scratch(game);
    assert.deepEqual(fx, [{ type: 'sound', id: 47 }]);
    assert.equal(game.state, ROP5_SCRATCH_STATE.EXIT);
    assert.equal(game.resultScript, 158); // [0xc8]=[0xc4] @0x167eb2
    let lastFx = [];
    for (let i = 0; i < 11 && !game.finished; i += 1) lastFx = stepRoP5Scratch(game);
    assert.equal(game.finished, true);
    assert.equal(game.firedScript, 158);
    assert.ok(lastFx.some((f) => f.type === 'fire-script' && f.script === 158));
  });

  test('cancel after completion is refused (form already leaving)', () => {
    const game = newGame();
    toPlay(game);
    scratchAll(game);
    stepRoP5Scratch(game); // -> COMPLETE
    assert.deepEqual(cancelRoP5Scratch(game), []);
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
  });
});

describe('rop5-minigame-scratch: surface, rows, plan', () => {
  test('surface names the art refusal when fore sizes are host-missing', () => {
    const row = roP5ScratchRowFromTables(TABLES, 0);
    const game = createRoP5Scratch({ row, success: 11, cancel: 12 });
    const surface = roP5ScratchSurface(game);
    assert.equal(surface.phase, 'intro');
    assert.ok(surface.refusals.some((r) => r.includes('rop5-scratch-art-unsettled')));
    const sized = roP5ScratchSurface(newGame());
    assert.deepEqual(sized.refusals, []);
  });

  test('rows and activation hand data back, never a verdict', () => {
    const game = newGame();
    const surface = roP5ScratchSurface(game);
    const rows = roP5ScratchRows(surface, 960, 640, { x: 880, y: 580, w: 64, h: 44 });
    assert.equal(rows[0].kind, 'scratch-field');
    assert.equal(rows[1].kind, 'scratch-cancel');
    assert.deepEqual(roP5ScratchActivate(game, rows[1], [900, 600]).fx,
      [{ type: 'scratch-cancel' }]);
    assert.deepEqual(roP5ScratchActivate(game, rows[0], [12, 34]).fx,
      [{ type: 'scratch-point', point: [12, 34] }]);
    const plan = roP5ScratchPlan(surface);
    assert.equal(plan.ops.filter((o) => o.kind === 'fore').length, 2);
    assert.equal(plan.ops.at(-1).alpha, 1); // intro fade [0xd0]=100
  });

  test('missing pointer point is a named refusal, not a throw', () => {
    const game = newGame();
    toPlay(game);
    const fx = handleRoP5ScratchPointer(game, { phase: 'move' });
    assert.equal(fx[0].type, 'refusal');
    assert.throws(() => createRoP5Scratch({}), /scratch-shape/);
  });
});

test('scratch native COMPLETE -> SUCCESS frame already ramps 5/10; intro cancel is hidden', () => {
  const game = newGame();
  assert.deepEqual(cancelRoP5Scratch(game), []);
  game.state = ROP5_SCRATCH_STATE.COMPLETE;
  game.completeRamp = 100;
  stepRoP5Scratch(game);
  assert.equal(game.state, ROP5_SCRATCH_STATE.SUCCESS);
  assert.equal(game.fade, 5);
  assert.equal(game.successRamp, 10);
});

test('form 38 positions cover + fores at (200,169), and samples once per frame through the app host', async () => {
  const geometry = await rop5ScratchFormGeometry(readMinigameBytes, { width: 960, height: 640 });
  assert.deepEqual(geometry.origin, { x: 200, y: 169 });
  assert.deepEqual(geometry.cancelRect, { x: 850, y: 0, w: 110, h: 110 });
  const { play, art, loader } = await minigameHost(242, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], { scratchGeometry: geometry });
  let frame = play.frame();
  await art.drain();
  for (let i = 0; i < 12 && frame.runner.scratch.state !== 0; i += 1) frame = play.frame();
  assert.equal(frame.runner.scratch.state, 0);
  assert.deepEqual(frame.runner.scratch.origin, geometry.origin);
  const covers = await Promise.all([0, 1].map((i) => loader.loadImage(frame.runner.scratch.imageId, i)));
  const plan = roP5ScratchPlan({ ...frame.runner.scratch, coverSizes: covers });
  assert.equal(plan.ops[0].alpha, 0.5);
  assert.deepEqual(plan.ops.filter((op) => op.role === 'scratch-cover').map((op) => [op.el.imgNo, op.el.box.x, op.el.box.y]),
    [[0, 200, 169], [1, 200 + covers[0].w, 169]]);
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', x: 300, y: 230 },
    { seq: 2, kind: 'touch', phase: 'release', x: 900, y: 50 },
  ]);
  frame = play.frame();
  assert.equal(frame.runner.scratch.avgRevealedPct, 0, 'down+up between frames never stamps');
  assert.equal(frame.runner.scratch.state, 0, 'release on Cancel without its press never cancels');
  // Actual fore dimensions and origin, with held scan lines through the card.
  let seq = 3;
  for (let y = 180; y <= 480 && frame.runner.scratch?.state === 0; y += 16) {
    for (const x of [205, 750]) {
      frame = play.frame([{ seq: seq++, kind: 'touch', phase: x === 205 ? 'press' : 'moved', x, y }]);
    }
    play.frame([{ seq: seq++, kind: 'touch', phase: 'release', x: 750, y }]);
  }
  for (let i = 0; i < 120 && !play.status().events.includes('scratch:1506'); i += 1) frame = play.frame();
  assert.ok(play.status().events.includes('scratch:1506'));
  play.frame();
  assert.ok(!play.status().waits.includes('minigame-scratch'));
});
