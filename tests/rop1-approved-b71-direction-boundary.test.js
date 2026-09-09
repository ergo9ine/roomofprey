import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { NativeDirectionKeyState } from '../src/game/native-direction-key.js';
import { NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout } from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { describeCursor } from '../src/render/native-cursor.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const actual = extractHostFunctions(source, [
  'currentNativeCursorOwner', 'gameTouchClock', 'moveSessionCursor', 'processNativeCursorInput',
  'syncNativeCursorMovementMode',
]).source;

function makeSession() {
  const context = {
    mapsJson: { maps: [{ id: 0, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
      conditions: { chunks: [{ id: 0, hex: '01' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } },
  };
  const session = new GameSession(context, { gamePack: ROP1_PACK });
  session.loadMap(0);
  session.drainEffects();
  return session;
}

// Cursor_MoveAndCheck 0x3162c (and 0x31a44..0x31a84):
// The APK sampled MC_knlCurrentTime at 0x31878 (<=500ms) then sampled again at
// 0x31a54; if the second sample was >500ms, it skipped both slow and fast moves (step 0).
// Approved ROP1-B71 (S18-10): Port samples the clock once and selects step 6 when <= 500ms.
test('ROP1-B71: directionMove samples once and selects step 6 when elapsed <= 500ms', () => {
  for (const raw of [-1, -2, -3, -4]) {
    const key = new NativeDirectionKeyState();
    key.accept(raw, 10000);
    const samples = [10500, 10501];
    const move = key.directionMove(() => samples.shift());
    assert.equal(move.step, 6, `direction ${raw} must execute step 6 instead of dropping the frame`);
    assert.equal(samples.length, 1, 'directionMove must read the clock exactly once');
    assert.equal(move.beforeMotion, null);
    assert.equal(move.afterMotion, null);
    assert.equal(key.fastMotionSet, false);
    assert.equal(key.currentRawKey, raw);

    // Following frame past 500ms advances to fast movement (step 9, motion 2)
    const next = key.directionMove(10502);
    assert.equal(next.step, 9);
    assert.equal(next.beforeMotion, 2);
  }
});

test('ROP1-B71: NativeCursorInput directionMove preserves slow step across 500ms boundary', () => {
  const input = new NativeCursorInput();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, nativeKey: -4, clock: () => 10000 });
  const samples = [10500, 10501];
  const move = input.directionMove(() => samples.shift());
  assert.equal(move.step, 6);
  assert.equal(samples.length, 1);
});

test('ROP1-B71: production processNativeCursorInput moves cursor 6px across 500ms boundary', () => {
  const session = makeSession();
  let clock = () => 1000;
  const c = vm.createContext({
    session, screen: 'game', request: 7, nativeCursorOwner: null,
    NativeCursorInput, isRoomIdle, movePlayerCursor, resolveSceneLayout, describeCursor,
    paused: false, halt: null, mg: null,
    pendingNativeMenuOpen: null, lastSnap: session.snapshot(),
    Date: { now: () => clock() },
    gameTouchClock: () => clock(),
    gate: { isCurrent: token => token === c.request },
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
  });
  vm.runInContext(actual, c);

  const startX = session.snapshot().cursor.x;
  c.moveSessionCursor(1, 0, false);
  const samples = [1500, 1501];
  clock = () => samples.shift();
  c.processNativeCursorInput();

  const movedX = session.snapshot().cursor.x;
  assert.equal(movedX - startX, 6, 'cursor must move 6px on 500ms boundary frame');
  assert.equal(samples.length, 1, 'only one clock sample consumed during direction process');
});
