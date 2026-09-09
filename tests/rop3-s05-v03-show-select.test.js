/** S05-V03 — Returning to an expired choice commits its answer in first choice frame, not in ShowNotify.
 *
 *  Native:
 *    EventMgr_OnMsgEvent @0x41f54 installs audio-only MainFrame_GameShowNotifySM @0x6e534.
 *    0x6e544-0x6e554 only tests in-game and calls SM_PlayBg(1). It does not poll STimer or commit a selection.
 *    EventMgr_drawSelect @0x491e0 calls drawSTimer in Render; expiry check 0x48e88-0x48ea4 calls setSelectOkKey.
 *    Input delivered after ShowNotify and before choice Render changes the cursor, and that Render commits it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

test('S05-V03: expired choice commits during first choice render, not ShowNotify', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };

  // Shipped SCR_M_01 function 2 op90(10, 1, 44, 45, 46, 1) timed choice
  s.execute(entry, { opcode: 90, operands: [10, 1, 44, 45, 46, 1] });
  s.select.selected = 0;
  s.select.timerPaused = false;

  // Background for longer than 10 seconds: ShowNotify banks elapsed time
  s.advanceSelectTimer(12000);

  // Native rule: ShowNotify only resumes sound; phase remains 0 and confirmed is false
  assert.equal(s.select.closePhase, 0, 'ShowNotify must leave closePhase 0');
  assert.equal(s.select.confirmed, false, 'ShowNotify must not commit choice');

  // Input delivered after ShowNotify but before first choice Render: move cursor to row 1
  const move = s.moveSelectCursor(1);
  assert.equal(move.moved, true, 'cursor can move before first Render');
  assert.equal(s.select.selected, 1, 'cursor moved to row 1');

  // First choice Render: timeout commits row 1
  const step = s.advanceGameTime(50);
  assert.equal(step, 'timeout', 'choice Render detects timeout');
  assert.equal(s.select.confirmed, true, 'choice Render confirms selection');
  assert.equal(s.select.confirmedIndex, 1, 'committed selected row 1');
});
