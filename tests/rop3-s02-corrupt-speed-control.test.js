/** ORIGINAL-BUG P3-S02-R2-02: A reachable corrupt speed control reads CP949 operand byte.
 *
 * Native references:
 *  - HF_DrawTextOutlineH2ForPanicR @0x64850 / HF_DrawTextAnchorH2ForPanicR @0x6631c loads
 *    the unsigned byte after the apostrophe from [r6+1], subtracts 0x30, sign-extends, and
 *    calls EventMgr_setTextSpeed @0x41818.
 *  - EventMgr_setTextSpeed stores the byte at eventManager+0x8a.
 *  - EventMgr_setCurLineLength @0x48288-0x482a8 reads TALK_SPEED+speed without bounds guard.
 *  - TALK_SPEED @0xa805c: index 131 (from CP949 lead byte 0xb3 for '네' minus 0x30) has divider 5.
 *  - String 32 from scene 131 ("깜빡 잠이 들었'S'하'보넨fddg'네'seld요"):
 *    At call 20, cursor=33, speed=131, speedCount=0, divider=5; complete line revealed at call 44.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  rop3OpenTextBox,
  rop3TextBoxTick,
  rop3TextBoxDrawPlan,
  ROP3_TALK_SPEED,
} from '../src/render/rop3/textbox.js';

test('S02-02: corrupt speed control derives speed from CP949 byte and reveals line in 44 calls', () => {
  // Shipped scene 131 string 32
  const text = "깜빡 잠이 들었'S'하'보넨fddg'네'seld요";
  const tb = rop3OpenTextBox({ raw: text, op: 56, mode: 0, maxLines: 3, textAuto: false, width: 240 });

  assert.equal(ROP3_TALK_SPEED[131], 5, 'TALK_SPEED[131] must be 5');

  let call20State = null;
  let completeCall = null;

  for (let frame = 1; frame <= 300; frame++) {
    rop3TextBoxTick(tb);
    rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });

    if (frame === 20) {
      call20State = {
        cursor: tb.cursor,
        speed: tb.speed,
        speedCount: tb.speedCount,
      };
    }

    if (tb.cursor >= tb.pageLen && completeCall === null) {
      completeCall = frame;
      break;
    }
  }

  assert.ok(call20State, 'call 20 reached');
  // Native parity: at call 20, cursor is 33 and speed is 131 (from CP949 lead byte 0xb3 - 0x30)
  assert.equal(call20State.speed, 131, `speed at call 20 must be 131 (got ${call20State.speed})`);
  assert.equal(call20State.cursor, 33, `cursor at call 20 must be 33 (got ${call20State.cursor})`);
  assert.equal(completeCall, 44, `complete line revealed at call 44 (got ${completeCall})`);
});
