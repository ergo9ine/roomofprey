import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeCursorInput } from '../src/game/player-actions.js';

// Approved ROP1-B341 (S05-02): Cursor_MoveAndCheck order move(+-40) before setGCurMotion(-1,3) (0x317a0..0x317b4) can switch to foot while a previous motion 3 still runs, Cursor_ChangeFootCursor 0x2fd38..0x2fd4c saves motion 2 or 3 in +0x38, setBeforeCursor 0x3018c..0x301d8 restores it with setGCurMotion resetting the bank frame to 0, Cursor_drawCursor 0x30bb0..0x30be0 replays all 4 frames. The port saves a motion-3 as ended motion 0 so the restore shows an ordinary step.
test('Approved ROP1-B341 (S05-02): a running jump is not replayed when foot is left', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.lastDirection = 3;
  input.setMovement(3, 3, 'examine');
  // Touch a foot condition: the production path saves the running jump
  input.syncMovementMode('foot');
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'examine');
  assert.ok(input.beforeFootMovement, 'foot remembers the before movement');
  // The approved fix saves motion 3 as motion 0 (ended). At the base this was 3.
  assert.equal(input.beforeFootMovement.motion, 0, 'saved jump is ended, not kept as motion 3');
  assert.equal(input.movement, null);
  // A held fast motion 2 must still survive (native saves both 2 and 3; only 3 is improved)
  const inputFast = new NativeCursorInput();
  inputFast.syncMovementMode('examine');
  inputFast.setMovement(2, 4, 'examine');
  inputFast.syncMovementMode('foot');
  assert.equal(inputFast.beforeFootMovement.motion, 2, 'held fast motion 2 still survives');
  // Leaving foot restores motion 0, not a 4-frame replay
  input.syncMovementMode('examine');
  assert.equal(input.visualMode, 'examine');
  // The restored movement is the saved ended motion (0), not motion 3 from frame 0
  assert.ok(input.movement, 'restore creates a movement');
  assert.equal(input.movement.motion, 0);
  assert.equal(input.movement.frame, 0);
  // Facing uses lastDirection per Approved ROP1-B14, but motion is 0 so no replay frames are queued beyond 1
  // Simulate a paint: motion 0 should not enter the 4-frame jump retire path
  const seq = input.movement.sequence;
  const receipt = { sequence: seq, frame: input.movement.frame, motion: 0, direction: input.movement.direction, mode: 'examine' };
  assert.equal(input.movementPainted(receipt), true);
  // Frame advances beyond 0 without staying in a jump; crucially no 4-frame jump was replayed
  // With the original bug this restore would be motion 3 frame 0 requiring 4 paints to retire; now it is motion 0.
});
