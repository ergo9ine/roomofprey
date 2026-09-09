/** Pack-2 S18 clock-sampling seams.
 *
 *  The guest samples MC_knlCurrentTime independently at several sites in one
 *  frame; the port used to thread one timestamp through them. These tests
 *  drive the real production helpers with two independent samples.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP2KeyLatch,
  rop2CursorMoveStep,
  rop2GameFrameKeyPressed,
  rop2MiniGameKeyReleased,
} from '../src/ui/rop2/keylatch.js';
import { cursorInitRoP2, cursorStepRoP2, rop2MapViewRect } from '../src/game/rop2/cursor2.js';
import { createMiniGame } from '../src/game/rop2/minigames/index.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (buf, va) => buf.readUInt32LE(va);

function freshRoP2() {
  return new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
}

test('S18-13: Cursor_moveAndCheck re-samples and drops the move when the second read crosses 500 ms', () => {
  // UP arm: first sample 0x31e94, slow path second sample 0x32068; a
  // second elapsed > 0x1f4 branches to 0x31ed0 (no Cursor_moveY) while the
  // first sample <= 0x1f4 selected the slow path.
  const held = () => {
    const latch = createRoP2KeyLatch();
    latch.ctime = 1000;
    return latch;
  };

  const inBoundary = held();
  assert.deepEqual(rop2CursorMoveStep(inBoundary, 0, 1500, { secondNowMs: 1500 }), { delta: -6, motion: null, blocked: false },
    'both reads at 1500: the 6 px slow step');
  const crossed = held();
  assert.deepEqual(rop2CursorMoveStep(crossed, 0, 1500, { secondNowMs: 1501 }), { delta: 0, motion: null, blocked: false },
    'reads 1500/1501: the native drops this frame\'s displacement');
  assert.equal(crossed.fastMotion, false, 'the no-move arm leaves _isFastMotionSet unchanged (false -> false)');

  const fast = held();
  assert.deepEqual(rop2CursorMoveStep(fast, 0, 1501, { secondNowMs: 1501 }), { delta: -9, motion: { act: 2, dir: 0 }, blocked: false },
    'the NEXT frame uses the accelerated 9 px path');

  for (const [dir, sign] of [[0, -1], [1, 1], [2, -1], [3, 1]]) {
    const l = held();
    assert.equal(rop2CursorMoveStep(l, dir, 1499, { secondNowMs: 1501 }).delta, 0, `dir ${dir} drops the crossing frame`);
    assert.equal(rop2CursorMoveStep(l, dir, 1501, { secondNowMs: 1501 }).delta, sign * 9, `dir ${dir} accelerates next frame`);
  }
});

test('S18-04: Cursor_moveAndCheck 500 ms straddle stamps cursor+0x1b without clearing _isFastMotionSet', () => {
  // Native ground (libroomofprey2.arm32, Cursor_moveAndCheck @0x31c94):
  // - Slow-path second MC_knlCurrentTime sample on DOWN (@0x32018), UP (@0x32068),
  //   LEFT (@0x31fc8), RIGHT (@0x320b8): when elapsed > 0x1f4 (@0x32038/0x3203c),
  //   the arm skips Cursor_moveX/Y and lands at 0x31d24/0x31dac/0x31df0/0x31d68,
  //   writing `strb dir, [cursor, #0x1b]` (@0x31d30/0x31db8/0x31dfc/0x31d74).
  // - `_isFastMotionSet` (@0x9c460) is only written by the fast arms (@0x32104/
  //   @0x32120/@0x3213c/@0x32158) and cleared by GameFrame_KeyReleased @0x4509c /
  //   Cursor_changeFootCursor @0x30180; the straddle branch never writes it.
  assert.equal(u32(P2BIN, 0x32018), 0xeb011ed3, 'bl MC_knlCurrentTime @0x32018 (DOWN second sample)');
  assert.equal(u32(P2BIN, 0x32038), 0xe3500f7d, 'cmp r0, #0x1f4 @0x32038');
  assert.equal(u32(P2BIN, 0x3203c), 0x8affffd9, 'bhi 0x31fa8 @0x3203c');
  assert.equal(u32(P2BIN, 0x31db0), 0xe3a02000, 'mov r2, #0 @0x31db0 (UP dir=0)');
  assert.equal(u32(P2BIN, 0x31db8), 0xe5c3201b, 'strb r2, [r3, #0x1b] @0x31db8 (cursor+0x1b := 0)');
  assert.equal(u32(P2BIN, 0x31d28), 0xe3a02001, 'mov r2, #1 @0x31d28 (DOWN dir=1)');
  assert.equal(u32(P2BIN, 0x31d30), 0xe5c3201b, 'strb r2, [r3, #0x1b] @0x31d30 (cursor+0x1b := 1)');
  assert.equal(u32(P2BIN, 0x32158), 0xe5c73000, 'strb r3, [r7] @0x32158 (_isFastMotionSet := 1 on fast arm)');

  const view = rop2MapViewRect(240, 300);
  const keyForDir = [-1, -2, -3, -4]; // UP, DOWN, LEFT, RIGHT
  for (const [dir, sign] of [[0, -1], [1, 1], [2, -1], [3, 1]]) {
    const latch = createRoP2KeyLatch();
    // 1. Prior hold in GameFrame reaches fast motion (>500 ms -> _isFastMotionSet = 1).
    assert.equal(rop2GameFrameKeyPressed(latch, keyForDir[dir], 100, 100), true);
    assert.deepEqual(rop2CursorMoveStep(latch, dir, 601, { secondNowMs: 601 }), {
      delta: sign * 9,
      motion: { act: 2, dir },
      blocked: false,
    });
    assert.equal(latch.fastMotion, true);

    // 2. Handoff through MiniGame: MiniGame_KeyReleased @0x64104 clears _iKeyCode
    //    only, leaving _isFastMotionSet stale-true upon return to GameFrame.
    rop2MiniGameKeyReleased(latch);
    assert.equal(latch.fastMotion, true, 'MiniGame_KeyReleased leaves _isFastMotionSet untouched');

    // 3. New press at t=1000 followed by a 500 ms straddle frame (1500 / 1501):
    //    0 px displacement, cursor+0x1b stamped with dir, _isFastMotionSet stays true.
    assert.equal(rop2GameFrameKeyPressed(latch, keyForDir[dir], 1000, 1000), true);
    const straddle = rop2CursorMoveStep(latch, dir, 1500, { secondNowMs: 1501 });
    assert.deepEqual(straddle, { delta: 0, motion: null, blocked: false });
    assert.equal(latch.fastMotion, true, `dir ${dir}: straddle preserves stale _isFastMotionSet`);

    const cur0 = cursorInitRoP2(view);
    const stepped = cursorStepRoP2(dir, { ...cur0, step: Math.abs(straddle.delta) }, { x: view.camX, y: view.camY }, view);
    assert.equal(stepped.cursor.x, cur0.x);
    assert.equal(stepped.cursor.y, cur0.y);
    assert.equal(stepped.cursor.lastDir, dir, `dir ${dir}: cursor+0x1b (lastDir) stamped on 0 px straddle`);

    // 4. Subsequent >500 ms frame keeps moving 9 px WITHOUT re-issuing setCursorMot(100,2,dir).
    assert.deepEqual(rop2CursorMoveStep(latch, dir, 1552, { secondNowMs: 1552 }), {
      delta: sign * 9,
      motion: null,
      blocked: false,
    }, `dir ${dir}: preserved _isFastMotionSet suppresses duplicate setCursorMot(100,2,${dir})`);
  }
});

test('S18-12: GameFrame_KeyPressed keeps the first press stamp but compares against a second read', () => {
  // 0x43470 samples and stores _lMouseCTime; 0x43488 samples again into [sp]
  // and 0x434d4 subtracts _lBeforClickTime from THAT value; 0x434c4 copies
  // the first sample into beforeTime. Threshold 0xc7 (199) at 0x43524.
  const latch = createRoP2KeyLatch();
  latch.code = -9999;
  latch.bKey = -1;
  latch.beforeTime = 1000;
  assert.equal(rop2GameFrameKeyPressed(latch, -1, 1199, 1200), true);
  assert.equal(latch.ctime, 1199, 'ctime keeps the first read');
  assert.equal(latch.beforeTime, 1199, 'beforeTime copies the first read');
  assert.equal(latch.doubleClick, false, 'first=1199 second=1200 is 200 ms: not a double click');

  const same = createRoP2KeyLatch();
  same.bKey = -1;
  same.beforeTime = 1000;
  assert.equal(rop2GameFrameKeyPressed(same, -1, 1199, 1199), true);
  assert.equal(same.doubleClick, true, 'both reads at 1199 is 199 ms: double click');
});

test('S18-12: MiniGame_TimerSet banks the TimerPause re-sample, not zero', () => {
  // MiniGame_TimerSet @0x64d54: clear +0x58 (0x64d78), start = first sample
  // (0x64d70), tail TimerPause(1) re-samples (0x64d18) and banks the delta.
  const crossed = createMiniGame(4, { nowMs: 1000, pauseNowMs: 1001, rng: () => 0 });
  assert.equal(crossed.timer.startMs, 1000);
  assert.equal(crossed.timer.accumMs, 1, '1001 - 1000 is banked before the intro pause');
  assert.equal(crossed.timer.paused, true);
  const aligned = createMiniGame(4, { nowMs: 1000, pauseNowMs: 1000, rng: () => 0 });
  assert.equal(aligned.timer.accumMs, 0, 'reads in the same millisecond bank zero');
  assert.equal(createMiniGame(4, { nowMs: 1000, rng: () => 0 }).timer.accumMs, 0,
    'a caller without a second read keeps the old single-sample path');
});

test('S18-12: drawTimer expiry uses its second clock sample, digits keep the first', () => {
  // GameFrame_drawTimer @0x45108: getCurRemainTime @0x4511c gives the digits
  // (1 ms left), the running arm re-reads currentTime at 0x45800 for the
  // 0x457c0 expiry compare.
  const s = freshRoP2();
  s.execute({ id: 0, pc: 0 }, { opcode: 28, operands: [1], offset: 0 }); // 60 s chapter
  s.game.timer2.elapsedMs = 59999;
  s.tick(0);
  assert.equal(s.game.timer2.limitMs, 60000, 'no expiry when both reads are the entry sample');
  const before = s.game.timer2.limitMs;
  s.tick(0, () => 1); // second read reaches the deadline
  assert.equal(before, 60000);
  assert.equal(s.game.timer2.limitMs, 0, 'the second sample expires the chapter on this draw');
});
