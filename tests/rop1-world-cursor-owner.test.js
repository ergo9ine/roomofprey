// Unit contracts for the actual transient input owner, not an original-game
// replay or rendered-pixel proof. Native anchors: MainFrame_setTouchPoint
// 0x4df20..34 (positive-X latch), Cursor_pressOkKey 0x2fe98..2fec0
// (duplicate OK inert), Cursor_drawCursor 0x30be4..30c08 (paint completion).
// The saved worldtouch-menu-original-26dc1dd probe additionally confirms that
// an in-flight OK survives menu entry and completes from real menu renders.
// Scene ownership, visibility, map bounds and authenticity of paint receipts
// are app-level policies; this class does not decide them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeCursorInput } from '../src/game/player-actions.js';

const receiptOf = owner => ({ ...owner.snapshot().confirmation });

test('idle cursor input owner has no pending state', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.pending, false);
  assert.equal(owner.snapshot(), null);
  assert.equal(owner.takePoint(), null);
  assert.equal(owner.takeKey(), null);
  assert.equal(owner.painted(null), false);
  owner.releaseKey();
  assert.equal(owner.snapshot(), null);
});

test('first positive X is retained until Render consumes its point', () => {
  const owner = new NativeCursorInput();
  const input = { x: 94, y: 207 };
  assert.equal(owner.queuePoint(input), true);
  input.x = 200;
  input.y = 300;
  assert.equal(owner.queuePoint({ x: 120, y: 180 }), false);
  assert.deepEqual(owner.snapshot().point, { x: 94, y: 207 });
  assert.deepEqual(owner.takePoint(), { x: 94, y: 207 });
  assert.equal(owner.pending, false);
  assert.equal(owner.queuePoint({ x: 120, y: 180 }), true);
  assert.deepEqual(owner.takePoint(), { x: 120, y: 180 });
});

// Approved ROP1-B20 (S06-07): MainFrame_setTouchPoint 0x4df20 protects only
// X>0. NativeCursorInput.queuePoint keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): X zero locks the touch slot against replacement', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.queuePoint({ x: 0, y: 100 }), true);
  assert.equal(owner.queuePoint({ x: 0, y: 150 }), false);
  assert.deepEqual(owner.snapshot().point, { x: 0, y: 100 });
  assert.equal(owner.queuePoint({ x: 1, y: 200 }), false);
  assert.equal(owner.queuePoint({ x: 0, y: 250 }), false);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 100 });
});

test('malformed points cannot replace a pending point', () => {
  const owner = new NativeCursorInput();
  for (const point of [null, {}, { x: 1.5, y: 2 }, { x: 1, y: NaN }, { x: '1', y: 2 }]) {
    assert.equal(owner.queuePoint(point), false);
    assert.equal(owner.snapshot(), null);
  }
  owner.queuePoint({ x: 0, y: 100 });
  assert.equal(owner.queuePoint({ x: 10, y: Infinity }), false);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 100 });
});

test('negative X is retained but inactive until a nonnegative point replaces it', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.queuePoint({ x: -1, y: 200 }), true);
  assert.equal(owner.pending, false);
  assert.equal(owner.snapshot(), null);
  assert.equal(owner.takePoint(), null);
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  assert.deepEqual(owner.snapshot().point, { x: -1, y: 200 }, 'inactive raw point was not consumed');
  assert.equal(owner.takePoint(), null);
  assert.deepEqual(owner.snapshot().point, { x: -1, y: 200 });
  owner.releaseKey();
  // Approved ROP1-B90 (S05-12): the stored confirm was never seen by the next
  // KeyProcess, so the port keeps it latched instead of clearing it.
  assert.equal(owner.pending, true);
  owner.takeKey();
  assert.equal(owner.pending, false);
  assert.equal(owner.queuePoint({ x: 0, y: 210 }), true);
  assert.equal(owner.pending, true);
  assert.deepEqual(owner.takePoint(), { x: 0, y: 210 });
  assert.equal(owner.snapshot(), null);
});

test('stored keys are single-consumption copies and do not start OK by themselves', () => {
  const owner = new NativeCursorInput();
  const key = { action: 'confirm', nativeKey: -5 };
  assert.equal(owner.queueKey(key), true);
  key.nativeKey = 53;
  // Approved ROP1-B88 (S05-01): a later key replaces the stored copy. The caller's object stays independent.
  const cancel = { action: 'cancel', nativeKey: -16 };
  assert.equal(owner.queueKey(cancel), true);
  cancel.nativeKey = 99;
  assert.equal(owner.snapshot().confirmation, null);
  assert.deepEqual(owner.takeKey(), { action: 'cancel', nativeKey: -16 });
  assert.equal(owner.takeKey(), null);
  assert.equal(owner.pending, false);
});

test('release never clears an already-started OK or the stored point', () => {
  const owner = new NativeCursorInput();
  owner.queuePoint({ x: 94, y: 207 });
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  owner.pressOk('examine', 4);
  owner.painted(receiptOf(owner));
  const prior = owner.snapshot().confirmation;
  owner.releaseKey();
  // Approved ROP1-B90 (S05-12): the confirm was never seen by KeyProcess, so it
  // stays latched; the OK motion and the stored point are untouched either way.
  assert.equal(owner.takeKey().nativeKey, -5);
  assert.deepEqual(owner.snapshot().point, { x: 94, y: 207 });
  assert.deepEqual(owner.snapshot().confirmation, prior);
  assert.equal(owner.pending, true);
});

test('duplicate OK cannot restart or replace the active motion', () => {
  const owner = new NativeCursorInput();
  assert.equal(owner.pressOk('examine', 4), true);
  assert.equal(owner.painted(receiptOf(owner)), false);
  const before = owner.snapshot();
  assert.equal(owner.pressOk('examine', 4), false);
  assert.equal(owner.pressOk('foot', 8), false);
  assert.equal(owner.pressOk('item', 1), false);
  assert.deepEqual(owner.snapshot(), before);
});

for (const [mode, frameCount] of [['examine', 4], ['foot', 8], ['item', 1]]) {
  test(`${mode} completes once, only after exactly ${frameCount} accepted paint receipts`, () => {
    const owner = new NativeCursorInput();
    assert.equal(owner.pressOk(mode, frameCount), true);
    const sequence = receiptOf(owner).sequence;
    for (let frame = 0; frame < frameCount; frame++) {
      assert.deepEqual(owner.snapshot().confirmation, { sequence, mode, frame, frameCount });
      const receipt = receiptOf(owner);
      assert.equal(owner.painted(receipt), frame === frameCount - 1);
      assert.equal(owner.painted(receipt), false, 'same paint cannot advance or finish twice');
    }
    assert.equal(owner.pending, false);
    assert.equal(owner.snapshot(), null);
    assert.equal(owner.pressOk(mode, frameCount), true);
    assert.ok(receiptOf(owner).sequence > sequence, 'next motion has a distinct sequence');
  });
}

test('null, stale sequence, wrong frame or wrong mode never advances confirmation', () => {
  const owner = new NativeCursorInput();
  owner.pressOk('examine', 4);
  const valid = receiptOf(owner);
  const before = owner.snapshot();
  for (const bad of [null, {}, { ...valid, sequence: valid.sequence - 1 },
    { ...valid, sequence: valid.sequence + 1 }, { ...valid, frame: -1 },
    { ...valid, frame: 1 }, { ...valid, mode: 'foot' }]) {
    assert.equal(owner.painted(bad), false);
    assert.deepEqual(owner.snapshot(), before);
  }
  assert.equal(owner.painted(valid), false);
  const advanced = owner.snapshot();
  assert.equal(advanced.confirmation.frame, 1);
  assert.equal(owner.painted(valid), false);
  assert.deepEqual(owner.snapshot(), advanced);
  while (owner.pending) owner.painted(receiptOf(owner));
  owner.pressOk('examine', 4);
  const next = owner.snapshot();
  assert.equal(owner.painted(valid), false);
  assert.deepEqual(owner.snapshot(), next);
});

test('snapshot copies every nested record of the supported scalar input schema', () => {
  const owner = new NativeCursorInput();
  owner.queuePoint({ x: 94, y: 207 });
  owner.queueKey({ action: 'confirm', nativeKey: -5 });
  owner.pressOk('examine', 4);
  const expected = structuredClone(owner.snapshot());
  const snapshot = owner.snapshot();
  snapshot.point.x = 200;
  snapshot.point.y = 350;
  snapshot.key.action = 'cancel';
  snapshot.key.nativeKey = -16;
  snapshot.confirmation.sequence = 999;
  snapshot.confirmation.frame = 3;
  snapshot.confirmation.mode = 'item';
  snapshot.confirmation.frameCount = 1;
  assert.deepEqual(owner.snapshot(), expected);
  assert.notEqual(owner.snapshot().point, snapshot.point);
  assert.notEqual(owner.snapshot().key, snapshot.key);
  assert.notEqual(owner.snapshot().confirmation, snapshot.confirmation);
});

test('unsupported motion specifications are rejected without reserving a sequence', () => {
  const owner = new NativeCursorInput();
  for (const [mode, count] of [['unknown', 4], ['examine', 0], ['foot', 1.5], ['item', Infinity]]) {
    assert.throws(() => owner.pressOk(mode, count), TypeError);
    assert.equal(owner.snapshot(), null);
  }
  owner.pressOk('examine', 4);
  assert.equal(owner.snapshot().confirmation.sequence, 1);
});
