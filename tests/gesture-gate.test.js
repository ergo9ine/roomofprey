/** Packs 1-4 host gesture gate: v6 GameSurface admission contract.
 *
 * Each case pins one decoded v6 word (pack-1..4 dex, mid 197 @0x3c878 and
 * mid 181 @0x3cad0; bodies byte-identical across packs). The gate is the
 * single admission point in front of every packs 1-4 room/menu/minigame
 * pointer dispatch; packs 5/6 never construct it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGestureGate } from '../src/ui/gesture-gate.js';

test('primary DOWN opens a gesture; its UP delivers once and closes it', () => {
  const gate = createGestureGate();
  assert.equal(gate.accepting, false);
  // 197@0x26-0x2b + 0x67-0xa4: admitted DOWN delivers DOWN(19).
  assert.deepEqual(gate.down(7, 90, 175, true), { admitted: true, flushed: [] });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.trackedIds, [7]);
  // 197@0x72-0xa4 + 0xae-0xb2: tracked UP delivers UP(20), then closes.
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 90, y: 175 });
  assert.equal(gate.accepting, false);
  assert.deepEqual(gate.trackedIds, []);
});

test('bare MOVE/UP with no gesture are dropped', () => {
  const gate = createGestureGate();
  // 197@0x2e-0x32: nothing is accepted before a primary DOWN.
  assert.deepEqual(gate.move(7, 90, 175), { deliver: false });
  assert.deepEqual(gate.up(7, true), { deliver: false, x: null, y: null });
  assert.deepEqual(gate.up(7, false), { deliver: false, x: null, y: null });
  assert.equal(gate.accepting, false);
});

test('non-primary DOWN needs an open gesture; the third finger is dropped', () => {
  const gate = createGestureGate();
  // 197@0x26/0x2e: POINTER_DOWN with no gesture is dropped.
  assert.deepEqual(gate.down(8, 150, 175, false), { admitted: false, flushed: [] });
  gate.down(7, 90, 175, true);
  // 197@0x67-0x71: the second DOWN is admitted, the third is dropped.
  assert.deepEqual(gate.down(8, 150, 175, false), { admitted: true, flushed: [] });
  assert.deepEqual(gate.down(9, 200, 175, false), { admitted: false, flushed: [] });
  assert.deepEqual(gate.trackedIds, [7, 8]);
});

test('MOVE/UP for untracked ids are dropped; MOVE refreshes the last point', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  // 197@0x72-0x7c: the id must be tracked, even inside an open gesture.
  assert.deepEqual(gate.move(8, 150, 175), { deliver: false });
  assert.deepEqual(gate.up(8, false), { deliver: false, x: null, y: null });
  // 197@0x9d-0xa1: an admitted MOVE stores its point for the later UP.
  assert.deepEqual(gate.move(7, 95, 180), { deliver: true });
  assert.deepEqual(gate.lastPoint(7), { x: 95, y: 180 });
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 95, y: 180 });
});

test('stale primary DOWN flushes tracked UPs before re-admitting', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  // 197@0x26-0x2b: the lost UP is synthesized (UP first), then the DOWN delivers.
  assert.deepEqual(gate.down(7, 150, 175, true), {
    admitted: true,
    flushed: [{ id: 7, x: 90, y: 175 }],
  });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.lastPoint(7), { x: 150, y: 175 });
});

test('cancel emits UP per tracked id in ascending order, then closes', () => {
  const gate = createGestureGate();
  gate.down(9, 90, 175, true);
  gate.down(2, 150, 175, false);
  // 181@0x0c-0x22: keyAt ascending order with each id's last point ...
  assert.deepEqual(gate.cancel(), [
    { id: 2, x: 150, y: 175 },
    { id: 9, x: 90, y: 175 },
  ]);
  // ... 181@0x25-0x28: ... then the map is cleared and the gesture closes.
  assert.equal(gate.accepting, false);
  assert.deepEqual(gate.trackedIds, []);
  assert.deepEqual(gate.up(9, true), { deliver: false, x: null, y: null });
  assert.deepEqual(gate.cancel(), []);
});

test('Android POINTER_UP keeps the gesture open; final ACTION_UP closes it', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  gate.down(8, 150, 175, false);
  assert.deepEqual(gate.up(8, false), { deliver: true, x: 150, y: 175 });
  assert.equal(gate.accepting, true);
  assert.deepEqual(gate.trackedIds, [7]);
  assert.deepEqual(gate.up(7, true), { deliver: true, x: 90, y: 175 });
  assert.equal(gate.accepting, false);
});

test('UP after Android final ACTION_UP is dropped even for a stale tracked id', () => {
  const gate = createGestureGate();
  gate.down(7, 90, 175, true);
  gate.down(8, 150, 175, false);
  gate.up(7, true);
  // 197@0x2e: the gesture gate runs before the tracked-id check.
  assert.deepEqual(gate.up(8, false), { deliver: false, x: null, y: null });
});

test('untracked final Android ACTION_UP closes admission (197 pc 0xb0)', () => {
  const gate = createGestureGate();
  gate.down(7, 10, 20, true); gate.down(8, 30, 40, false); gate.down(9, 50, 60, false);
  gate.up(7, false); gate.up(8, false);
  assert.equal(gate.up(9, true).deliver, false);
  assert.equal(gate.accepting, false);
  assert.equal(gate.down(10, 70, 80, false).admitted, false);
});
