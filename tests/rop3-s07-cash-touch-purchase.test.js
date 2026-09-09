/** S07-13: Purchase rows can be selected and activated by touch.
 *
 * Native evidence:
 * - CashMain_checkTouchPoint @ 0x6f4f8:
 *   Acts 15001..15005 map to rows 0..4 (row = act - 15001).
 *   If curSel == row: dispatches key -5 (OK) @ 0x6f57c.
 *   If curSel != row: updates curSel to row, resets CMEFF slots to 16/14 @ 0x6f558..0x6f570.
 * - CashMain_OnMsgOpen @ 0x6fbe4 installs td/T_D_MM page 32 (zone [17, 220) x [177, 198) for act 15002).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createCashMain, openCashMain, cashMainCheckTouchByAct } from '../src/render/rop3/frontmenu.js';
import { createRoP3FrontAdapter } from '../src/ui/rop3/index.js';
import { createPaperMachine } from '../src/render/rop3/menu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

function getLayouts() {
  const file = new URL('../public/assets3/shell-records.json', import.meta.url);
  return loadTouchLayouts(JSON.parse(fs.readFileSync(file, 'utf8')));
}

test('S07-13: cashMainCheckTouchByAct selects different row and activates selected row', () => {
  const st = createCashMain();
  openCashMain(st, true);
  assert.equal(st.menu.curSel, 0, 'initial row must be 0');

  // 1. Touching row 1 (act 15002) moves selection from row 0 to row 1
  const r1 = cashMainCheckTouchByAct(st, 15002);
  assert.equal(r1.outcome, 'move', 'touching unselected row must move selection');
  assert.equal(r1.row, 1);
  assert.equal(st.menu.curSel, 1, 'curSel must update to 1');
  assert.deepEqual([st.cm[0].action, st.cm[1].action], [0x10, 0xe], 'CMEFF must reset to 16/14');

  // 2. Touching row 1 again (now selected) activates it (key -5)
  const r2 = cashMainCheckTouchByAct(st, 15002);
  assert.equal(r2.outcome, 'activate', 'touching selected row must activate');
  assert.equal(r2.row, 1);
  assert.equal(r2.key, -5);

  // 3. Act 15000 cancels
  const c = cashMainCheckTouchByAct(st, 15000);
  assert.equal(c.outcome, 'cancel');
  assert.equal(c.key, -16);
});

test('S07-13: Front adapter handles live touch selection and activation on cash surface', () => {
  const layouts = getLayouts();
  const events = [];
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const front = createRoP3FrontAdapter({
    canvas: { dataset: {} },
    session: {
      frontPaper: () => paper,
      frontAudio: () => {},
      frontExit: (to) => events.push(`exit:${to}`),
      frontCashBank: () => ({ cash: [0, 0, 0, 0, 0], collItem: [0, 0, 0, 0], itemSlots: [0, 0, 0, 0, 0] }),
    },
    touch: () => layouts,
  });

  front.mount();
  front.open('cash', 0);

  // In page 32, row 1 zone is [17, 220) x [177, 198), act 15002.
  // Tap (120, 185) lands in row 1; MainFrame_PointPress queues touch-pending,
  // and CashMain_Render's tail (frame().consume()) runs CashMain_checkTouchPoint.
  assert.equal(front.handlePointer(120, 185), 'touch-pending');
  const tap1 = front.frame().consume();
  assert.equal(tap1, 'move', 'first tap on row 1 must move selection');

  // Second tap at same row: activates row 1
  assert.equal(front.handlePointer(120, 185), 'touch-pending');
  const tap2 = front.frame().consume();
  assert.notEqual(tap2, 'none', 'second tap on row 1 must activate');
});
