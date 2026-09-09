/** S01-UNREL — Remove unrelated gameFrameCount OR fallback in select fade counters.
 *
 *  Native:
 *    EventMgr_drawSelect @0x493f8 reads only MainFrame_Get() and checks bit 0:
 *    0x493f8 bl MainFrame_Get
 *    0x493fc ldr r3, [r0]
 *    0x49400 tst r3, #1
 *    0x49404 bne #0x4942c (skip on odd MainFrame)
 *    There is no second counter or fallback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

test('S01-UNREL: timeout select does not set closePhase=2 on odd MainFrame even if gameFrameCount is even', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });
  s.select.selected = 0;
  s.select.timerPaused = false;
  s.advanceSelectTimer(11000);

  // Odd MainFrame (1) with gameFrameCount 1 (incremented to even 2 in advanceGameTime):
  // Native EventMgr_drawSelect @0x493f8-0x4941c only tests bit 0 of MainFrame_Get()[0].
  // On an odd MainFrame, timeout sets closePhase to 1, not 2.
  s._mainFrameCount = 1;
  s.gameFrameCount = 1;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 1, 'odd MainFrame timeout retains phase 1 until an even MainFrame');
});
