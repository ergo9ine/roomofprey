import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeCursorInput } from '../src/game/player-actions.js';
import { hostContext } from './helpers/s07-host.js';
import { listenerSource, invoke } from './helpers/host-input-source.js';

function fixture() {
  const input = new NativeCursorInput();
  const c = hostContext(['moveSessionCursor', 'releaseNativeRoomKey', 'keyActionFor'], {
    GAME_PACK: { id: 1 }, screen: 'game', session: {
      gamePack: { id: 1 }, nativeCursorInput: input, snapshot: () => ({ wait: null }),
    }, paused: false, halt: null, mg: null, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    currentNativeCursorOwner: () => ({ input }), isRoomIdle: () => true,
    pack1InputLive: () => true, Date: { now: () => 1000 },
  });
  const up = listenerSource('keyup', 'releaseNativeRoomKey');
  return { c, input, up: (key, code = key) => invoke(c, up, { key, code }) };
}

// GameFrame_KeyReleased 0x3d020..48 clears time/key without comparing r0;
// KeyPressed 0x3dc70..80 admits only the first down. The approved minimum
// correction preserves that admission rule but releases only the matching key.
test('ROP1-B69: production keyup of another key preserves the direction hold and acceleration', () => {
  const h = fixture();
  h.c.moveSessionCursor(1, 0, false);
  h.up('Escape'); h.up('Enter'); h.up('ArrowLeft');
  assert.equal(h.input.directionKeys.currentRawKey, -4);
  assert.equal(h.input.directionKeys.currentDownTime, 1000);
  assert.equal(h.input.directionMove(1600).step, 9);
  h.up('ArrowRight');
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentDownTime, 0);
  assert.equal(h.input.directionKeys.fastMotionSet, false);
});

test('ROP1-B69: numeric and arrow releases retain their distinct raw-key identities', () => {
  const h = fixture();
  h.c.moveSessionCursor(1, 0, false, 54);
  h.up('ArrowRight');
  assert.equal(h.input.directionKeys.currentRawKey, 54);
  assert.equal(h.input.pendingRelease, false);
  h.up('6', 'Digit6');
  // Approved ROP1-B90 (S05-12): the matching UP latches on an unprocessed press until Process runs.
  assert.equal(h.input.pendingRelease, true);
  h.input.directionMove(1050);
  assert.equal(h.input.key, null);
  assert.equal(h.input.directionKeys.currentRawKey, null);
  h.c.moveSessionCursor(0, -1, false, 50);
  h.up('2', 'Numpad2');
  assert.equal(h.input.directionKeys.currentRawKey, 50, 'PC2 releases native down56');
  assert.equal(h.input.pendingRelease, false);
  h.up('8', 'Numpad8');
  assert.equal(h.input.pendingRelease, true, 'PC8 latches release on native up50');
  h.input.directionMove(1100);
  assert.equal(h.input.key, null, 'PC8 releases native up50');
  assert.equal(h.input.directionKeys.currentRawKey, null);
});

test('ROP1-B69: mismatched class release preserves fast-motion visuals and key history', () => {
  const input = new NativeCursorInput();
  input.queueKey({ kind: 'direction', dx: 1, dy: 0, startedAt: 1000 });
  input.directionMove(1600); input.setMovement(2, 4, 'examine');
  input.releaseKey(-5);
  assert.equal(input.directionKeys.currentRawKey, -4);
  assert.equal(input.movement.motion, 2);
  input.releaseKey(-4);
  assert.equal(input.movement, null);
  assert.equal(input.directionKeys.previousRawKey, -4);
  assert.equal(input.directionKeys.previousDownTime, 1000);
});
