import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeDirectionKeyState } from '../src/game/native-direction-key.js';
import { NativeCursorInput } from '../src/game/player-actions.js';
import { appSource, hostContext } from './helpers/s07-host.js';
import { parse } from 'acorn';
import vm from 'node:vm';

// GameFrame_KeyPressed0x3dc84 stores sampleA;0x3dc9c compares sampleB
// with the previous accepted down, then stores A into history at0x3dcd8.
test('S18-09: double tap uses the second clock read while hold/history retain the first', () => {
  const key = new NativeDirectionKeyState(); key.accept(-1, 9801); key.release();
  const samples = [10000, 10001]; key.accept(-1, () => samples.shift());
  assert.equal(key.currentDownTime, 10000); assert.equal(key.previousDownTime, 10000);
  assert.equal(key.pendingDouble, false); assert.equal(key.directionMove(10002).step, 6);
  // Approved ROP1-B88 (S05-01): a different raw key replaces the slot and samples both clocks (0x3dc84, 0x3dc9c).
  let reads = 0; assert.equal(key.accept(-4, () => { reads += 1; return 10003; }), true);
  assert.equal(reads, 2);
  assert.equal(key.currentRawKey, -4);
  assert.equal(key.currentDownTime, 10003);
});

// Approved ROP1-B71 (S18-10): Cursor_MoveAndCheck0x31a04..28 APK sampled twice and dropped
// the 500ms boundary frame (step 0); port samples once and keeps step 6 slow move.
for (const raw of [-1, -2, -3, -4]) test(`Approved ROP1-B71 (S18-10): direction ${raw} executes step 6 on 500ms crossing frame`, () => {
  const key = new NativeDirectionKeyState(); key.accept(raw, 10000);
  const samples = [10500, 10501], move = key.directionMove(() => samples.shift());
  assert.equal(move.step, 6); assert.equal(move.beforeMotion, null); assert.equal(move.afterMotion, null);
  assert.equal(key.fastMotionSet, false); assert.equal(key.currentRawKey, raw);
  const next = key.directionMove(10502); assert.equal(next.step, 9); assert.equal(next.beforeMotion, 2);
});

// Approved ROP1-B91 (S05-13): GameFrame_KeyProcess 0x3d9f0 only toggles the
// unread debug byte _bDrawCollision 0x8f5ac, so idle '#' no longer owns the slot.
test('S21-24: an idle hash reserves nothing and the following arrow is unaffected', () => {
  const input = new NativeCursorInput();
  const c = hostContext(['moveSessionCursor'], {
    GAME_PACK: { id: 1 }, screen: 'game', idle: true, choiceInputState: null,
    session: { gamePack: { id: 1 }, snapshot: () => ({ wait: null }) },
    paused: false, halt: null, mg: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, skipEntryAllows: () => false,
    event: { preventDefault() {} }, unlockAudio() {}, mapped: { action: 'skip' },
    quickSaveOwnsInput: () => false, isRoomIdle: () => true, pendingNativeMenuOpen: null,
    currentNativeCursorOwner: () => ({ input }), Date: { now: () => 10001 },
  });
  let skip;
  function walk(n) { if (!n || typeof n !== 'object') return;
    if (n.type === 'SwitchCase' && n.test?.value === 'skip') skip = n;
    for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') walk(v);
  }
  walk(parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }));
  assert.ok(skip);
  vm.runInContext(`switch(mapped.action){${appSource.slice(skip.start, skip.end)}}`, c);
  assert.equal(input.key, null, 'the actual idle hash handler reserves nothing');
  assert.equal(input.directionKeys.currentRawKey, null);
  c.moveSessionCursor(1, 0, false, -4);
  assert.equal(input.directionKeys.currentRawKey, -4);
  assert.equal(input.key.kind, 'direction');
  assert.equal(input.key.nativeKey, -4);
});
