/** S01-02 — Resuming an expired timed choice commits the answer in draw phase, not show.
 *
 *  Native rule (guest3.arm32):
 *    MainFrame_GameShowNotifySM @0x6e534 only calls SM_PlayBg on show (0x6e540-0x6e554).
 *    MainFrame_ShowNotify @0x6e5b4-0x6e5c4 calls that callback, then rearms MyTimer;
 *    it does not call drawSTimer or commit a choice.
 *    EventMgr_drawSTimer @0x48e88-0x48ea4 tests close phase == 0 and calls EventMgr_setSelectOkKey.
 *    EventMgr_KeyPressed @0x496b0-0x49724 still permits a row change before that draw while the phase is zero.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const bankGet2 = (bank, id) => ((bank[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;

test('S01-02: advanceSelectTimer retains phase 0 on show; next draw commits after any input', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };

  // Shipped SCR_M_13 F6 byte 6 op89(10, 1, 10, 11, 12, 13, 17)
  // 3 choices, 10-second timer, switch group 17
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });

  // Select row 0 to start the timer (as in normal play)
  s.select.selected = 0;
  s.select.timerPaused = false;

  // App is hidden for 11 seconds (exceeding 10s limit)
  s.advanceSelectTimer(11000);

  // Native rule: show callback must NOT commit choice or advance closePhase
  assert.equal(s.select.closePhase, 0, 'closePhase remains 0 until drawSTimer');
  assert.equal(s.select.confirmed, false, 'selection is not confirmed during show');

  // Input between show and first draw: DOWN key moves cursor to row 1
  const moveRes = s.moveSelectCursor(1);
  assert.equal(moveRes.moved, true, 'moveSelectCursor succeeds while closePhase is 0');
  assert.equal(s.select.selected, 1, 'selected row moved to 1');

  // First post-show draw frame: advanceGameTime (drawSTimer @0x48e88-0x48ea4) detects expiration
  // and commits the currently selected row 1
  const stepRes = s.advanceGameTime(50);
  assert.equal(stepRes, 'timeout');
  assert.equal(s.select.confirmed, true, 'committed by draw frame');
  assert.equal(s.select.confirmedIndex, 1, 'committed row 1');
  assert.equal(bankGet2(s.game.swSelectBytes, 69), 1, 'switch 69 (group 17, row 1) committed');
  assert.equal(bankGet2(s.game.swSelectBytes, 68), 0, 'switch 68 not committed');
});

test('S01-02: choice closePhase advances on even MainFrame only, ignoring gameFrameCount', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });
  s.select.closePhase = 2;

  // Odd MainFrame (1) with gameFrameCount 1 (which advanceGameTime increments to even 2):
  // Native EventMgr_drawSelect @0x493f8-0x4941c tests bit 0 of MainFrame_Get()[0] only.
  // Odd MainFrame skips the closePhase increment even though gameFrameCount is even.
  s._mainFrameCount = 1;
  s.gameFrameCount = 1;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 2, 'odd MainFrame (1) must not advance closePhase');

  // Even MainFrame (2): Native EventMgr_drawSelect increments closePhase
  s._mainFrameCount = 2;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 3, 'even MainFrame (2) advances closePhase 2 -> 3');
});
