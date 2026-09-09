/** S09-05: Special-ending garbled text consumes raw CP949 control bytes.
 *
 *  HF_DrawTextAnchorH2ForPanicR @0x6631c:
 *    - 0x66600 dispatches speed control byte 0x27 ("'").
 *    - 0x669a4 loads the next unsigned raw byte from [r6, #1], subtracts 0x30,
 *      sign-extends, and calls EventMgr_setTextSpeed @0x41818.
 *    - EventMgr_setTextSpeed @0x41818 (0x41828) stores the low byte to em+0x8a.
 *    - EventMgr_setCurLineLength @0x48288-0x482a8 indexes TALK_SPEED @0xa805c
 *      unboundedly by em+0x8a.
 *    - 0x66840 advances two bytes past the control and its operand byte; an
 *      orphan CP949 trail byte >= 0x80 re-enters the Hangul KS-index path
 *      (@0x66604 -> @0x66778 -> @0x669d4).
 *
 *  Shipped SCR_M_131 text 32:
 *    "깜빡 잠이 들었'S'하'보넨fddg'네'seld요"
 *    CP949 bytes for '하 (0xc7, 0xcf) and '네 (0xb3, 0xd7):
 *    - 'S' writes speed 35 (0x53 - 0x30)
 *    - '하 writes speed 151 (0xc7 - 0x30); orphan trail 0xcf swallows "'"
 *    - '네 writes speed 131 (0xb3 - 0x30); orphan trail 0xd7 swallows "'"
 *    TALK_SPEED[131] is 5 (advances 1 glyph / 6 ticks), NOT TALK_SPEED[244] = 49.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP3_TALK_SPEED,
  rop3Cells,
  rop3DrawWalk,
  rop3OpenTextBox,
  rop3TextBoxTick,
} from '../src/render/rop3/textbox.js';

test('S09-05: Special-ending garbled text consumes raw CP949 control bytes (HF_DrawTextAnchorH2ForPanicR @0x669a4)', () => {
  const raw = "깜빡 잠이 들었'S'하'보넨fddg'네'seld요";
  const cells = rop3Cells(raw);

  // 1. Direct rop3DrawWalk over the cells
  const walk = rop3DrawWalk(cells, { start: 0, end: cells.length, width: 220, pauseSkip: 0x7f });
  const speedControls = walk.controls.filter((c) => c.kind === 'speed');
  assert.equal(speedControls.length, 3);
  assert.deepEqual(
    speedControls.map((c) => c.value & 0xff),
    [35, 151, 131],
    'speed controls must consume raw CP949 byte operands: [35, 151, 131]'
  );

  // 2. Production rop3OpenTextBox and tick path
  const tb = rop3OpenTextBox({ raw, op: 56, width: 220 });
  // Tick once to measure page length
  rop3TextBoxTick(tb);
  assert.ok(tb.pageLen > 0, 'textbox measured pageLen');

  // Reveal to end of page (like pressing OK during typing)
  tb.cursor = tb.pageLen;
  rop3TextBoxTick(tb);

  assert.equal(tb.speed, 131, 'final speed byte in tb.speed must be 131');
  assert.equal(ROP3_TALK_SPEED[tb.speed], 5, 'TALK_SPEED[131] must be 5');
});
