// Actual direction/input owners and VM map lifecycle under controlled unit
// inputs. This does not execute the APK or establish rendered-pixel parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { GameSession } from '../src/game/vm.js';
import { NativeCursorInput, isRoomIdle } from '../src/game/player-actions.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

function make() {
  const map = { id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 200, h: 180 } } });
  session.loadMap(900);
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode('examine');
  return { session, input };
}
const receipt = input => ({ ...input.snapshot().movement });

test('motion3 survives keyup and retires only after four matching successful paint receipts', () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.setMovement(3, 4, 'examine');
  const first = receipt(input);
  input.releaseKey();
  // Approved ROP1-B90 (S05-12): the press was never seen by KeyProcess, so the
  // key-up does not discard it; the motion receipt is untouched either way.
  assert.notEqual(input.key, null);
  input.takeKey();
  assert.equal(input.key, null); assert.deepEqual(receipt(input), first);
  for (const frame of [0, 1, 2, 3]) {
    assert.equal(input.movement.frame, frame);
    assert.equal(input.movementPainted(receipt(input)), true);
    assert.equal(input.movementPainted(first), false, 'old frame cannot count twice');
    if (frame < 3) assert.equal(input.movement.frame, frame + 1);
  }
  assert.equal(input.movement, null); assert.equal(input.snapshot(), null);
});

test('motion2 saves frame 2 after each successful paint while held, then keyup ends it', () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 0, dy: -1, startedAt: 1000 });
  const move = input.directionMove(1501);
  assert.equal(move.step, 9); assert.equal(move.beforeMotion, 2);
  input.setMovement(move.beforeMotion, move.direction, 'examine');
  for (let i = 0; i < 4; i++) {
    assert.equal(input.movementPainted(receipt(input)), true);
    // Cursor_drawCursor 0x30b78..0x30ba8 saves normalized frame 0 + 2;
    // SS_DrawSpriteColl 0x5cf74..0x5cf94 normalizes it to 0 on the next paint.
    assert.equal(input.movement.frame, 2);
  }
  input.releaseKey(); assert.equal(input.movement, null);
  assert.equal(input.directionKeys.fastMotionSet, false);
});

for (const motion of [2, 3]) test(`foot entry saves motion${motion}, exit restores it with a fresh frame and sequence`, () => {
  const { input } = make();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.directionMove(1501);
  input.lastDirection = 4; // Cursor_MoveAndCheck epilogue 0x31704..0x31710 follows movement/contact checks.
  input.setMovement(motion, 4, 'examine');
  if (motion === 3) input.movementPainted(receipt(input));
  const before = receipt(input);
  input.syncMovementMode('foot');
  // Approved ROP1-B341 (S05-02): the APK saves motion 3 and replays it; the port saves a motion-3 as ended motion 0.
  const expectedMotion = motion === 3 ? 0 : motion;
  const expectedBefore = { ...before, motion: expectedMotion };
  assert.deepEqual(input.beforeFootMovement, expectedBefore); assert.equal(input.movement, null);
  assert.equal(input.directionKeys.fastMotionSet, false, 'new foot bank can acquire its own fast motion');
  input.syncMovementMode('foot'); assert.deepEqual(input.beforeFootMovement, expectedBefore);
  input.setMovement(2, 1, 'foot');
  input.syncMovementMode('examine');
  assert.equal(input.movement.motion, expectedMotion); assert.equal(input.movement.frame, 0);
  assert.equal(input.movement.mode, 'examine'); assert.equal(input.movement.direction, 4);
  assert.ok(input.movement.sequence > before.sequence);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.movementPainted(before), false, 'pre-foot paint cannot consume restored animation');
});

test('keyup while foot is active cancels saved motion2 but preserves saved motion3', () => {
  for (const motion of [2, 3]) {
    const { input } = make(); input.setMovement(motion, 1, 'examine');
    input.syncMovementMode('foot'); input.setMovement(2, 1, 'foot');
    input.releaseKey(); assert.equal(input.movement, null);
    input.syncMovementMode('examine');
    if (motion === 2) assert.equal(input.movement, null);
    // Approved ROP1-B341 (S05-02): a saved motion-3 is ended to motion 0, so restore is motion 0, not a replay of motion 3.
    else { assert.equal(input.movement.motion, 0); assert.equal(input.movement.frame, 0); }
  }
});

// Approved ROP1-B340 (S05-01): the APK keeps the item cursor's motion 3 forever; the port retires it after the same 4 paints as the hand.
test('Approved ROP1-B340 (S05-01): item motion 3 retires after 4 paints like the hand', () => {
  const { input } = make(); input.syncMovementMode('item'); input.setMovement(3, 2, 'item');
  const before = receipt(input);
  for (let i = 0; i < 4; i++) assert.equal(input.movementPainted(receipt(input)), true);
  assert.equal(input.movement, null, 'item motion 3 is retired');
  // keyup retains nothing (already retired)
  input.releaseKey();
  assert.equal(input.movement, null);
  // A fresh item motion that was not retired yet keeps its behaviour when leaving item mode: sync to examine retains frame 0
  const { input: input2 } = make(); input2.syncMovementMode('item'); input2.setMovement(3, 2, 'item');
  input2.syncMovementMode('examine');
  assert.equal(input2.movement.frame, 0); assert.equal(input2.movement.mode, 'examine');
  assert.equal(input2.movementPainted(receipt(input2)), true); assert.equal(input2.movement.frame, 1);
});

test('movement receipts bind sequence, frame, mode, motion and direction without advancing stale data', () => {
  const { input } = make(); input.setMovement(3, 4, 'examine');
  const before = receipt(input);
  for (const invalid of [null, {}, { ...before, sequence: before.sequence + 1 },
    { ...before, frame: 1 }, { ...before, mode: 'foot' }, { ...before, motion: 2 }, { ...before, direction: 1 }]) {
    assert.equal(input.movementPainted(invalid), false); assert.deepEqual(receipt(input), before);
  }
  const copy = input.snapshot(); copy.movement.frame = 3; copy.movement.direction = 1;
  assert.deepEqual(receipt(input), before);
  input.setMovement(3, 4, 'examine'); assert.equal(input.movementPainted(before), false);
  input.pressOk('examine', 4); assert.equal(input.movement, null);
  assert.equal(input.movementPainted(before), false, 'confirmation replacement owns the visual');
});

test('same-map reload resets live times/latches but retains the previous raw key on the real session', () => {
  const { session, input } = make(), keys = session.nativeDirectionKeys;
  assert.equal(input.directionKeys, keys);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1000 });
  input.releaseKey();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1100 });
  assert.equal(keys.pendingDouble, true); input.setMovement(3, 4, 'examine');
  session.loadMap(900);
  assert.notEqual(session.nativeCursorInput, input);
  assert.equal(session.nativeCursorInput.directionKeys, keys);
  assert.equal(session.nativeCursorInput.pending, false);
  assert.equal(session.nativeCursorInput.movement, null);
  assert.equal(session.nativeDirectionKeys, keys);
  assert.equal(keys.previousRawKey, 54);
  assert.equal(keys.currentRawKey, null); assert.equal(keys.currentDownTime, 0);
  assert.equal(keys.previousDownTime, 0); assert.equal(keys.pendingDouble, false);
  assert.equal(keys.fastMotionSet, false);
  const next = new NativeCursorInput(session.nativeDirectionKeys);
  next.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: 54, startedAt: 1200 });
  assert.equal(next.directionMove(1250).step, 6, 'old pre-load down time cannot create a double tap');
});

test('approved dialogue direction release stops the hold while preserving OK motion and other input owners', () => {
  const { session, input } = make();
  const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const c = vm.createContext({ session, screen: 'game', mg: null, isRoomIdle,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: { keyboard: true }, pendingNativeQuickSave: { keyboard: true } });
  installHostInputState(c);
  vm.runInContext(extractHostFunctions(source, ['releaseNativeRoomKey']).source, c);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.setMovement(3, 4, 'examine');
  const movement = receipt(input), key = input.key;
  session.wait = 'select'; c.releaseNativeRoomKey();
  assert.equal(input.key, key); assert.equal(session.nativeDirectionKeys.currentDownTime, 1000);
  assert.deepEqual(receipt(input), movement); assert.notEqual(c.pendingNativeMenuOpen, null);
  session.wait = 'dialogue';
  c.releaseNativeRoomKey('confirm'); c.releaseNativeRoomKey('left');
  assert.equal(input.key, key, 'releasing another action must not stop the held direction');
  c.releaseNativeRoomKey('right');
  assert.equal(input.key, null); assert.equal(session.nativeDirectionKeys.currentDownTime, 0);
  assert.equal(session.nativeDirectionKeys.previousRawKey, -4);
  assert.equal(session.nativeDirectionKeys.previousDownTime, 1000);
  assert.deepEqual(receipt(input), movement); assert.notEqual(c.pendingNativeMenuOpen, null);
  assert.notEqual(c.pendingNativeQuickSave, null);
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 2000 });
  const menuKey = input.key;
  session.wait = null; c.nativeMenu.isOpen = () => true; c.releaseNativeRoomKey();
  assert.equal(input.key, menuKey);
  c.nativeMenu.isOpen = () => false; c.releaseNativeRoomKey();
  // Approved ROP1-B90 (S05-12): the press is still unprocessed, so this key-up
  // is latched and the next Process performs the move before ending the hold.
  assert.equal(input.key, menuKey, 'the unprocessed direction stays latched');
  assert.equal(input.directionMove(2050).step, 6);
  assert.equal(input.key, null); assert.equal(session.nativeDirectionKeys.currentDownTime, 0);
  assert.equal(session.nativeDirectionKeys.previousRawKey, -4);
  assert.equal(session.nativeDirectionKeys.previousDownTime, 2000);
  assert.deepEqual(receipt(input), movement);
  // Approved ROP1-B90 (S05-12): the latched key-up keeps the reservations for
  // the Process that will read them; a release of a processed key clears them.
  assert.deepEqual(c.pendingNativeMenuOpen, { keyboard: true });
  assert.deepEqual(c.pendingNativeQuickSave, { keyboard: true });
  c.releaseNativeRoomKey();
  assert.equal(c.pendingNativeMenuOpen, null); assert.equal(c.pendingNativeQuickSave, null);
  input.queueKey({ kind: 'confirm', startedAt: 3000 });
  const confirmKey = input.key;
  session.wait = 'dialogue'; c.releaseNativeRoomKey();
  assert.equal(input.key, confirmKey, 'dialogue release exception only changes held directions');
});
