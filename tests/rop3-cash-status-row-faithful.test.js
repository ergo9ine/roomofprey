/** S09-17 — purchase prices/status labels sit on their row's title origin.
 *
 *  CashMain_drawCashMain @0x6ebd4 uses one textY sb per 0x16 row. The
 *  unselected calls @0x6ed54 (title) and @0x6ed80 (status), and the selected
 *  calls @0x6eeec / @0x6ef10, all receive the SAME sb: Y=160,182,204,226,248.
 *  The status is centred at X=191 (@0x6eca8). The port used the background
 *  fill's rowY-4, five pixels too high.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import * as fm from '../src/render/rop3/frontmenu.js';

const LCD = { CX: 120, CY: 200, W: 240, H: 400 };

test('cash rows: title and status share Y=rowY+1, status centred at X=191', () => {
  const st = fm.createCashMain();
  fm.openCashMain(st, 1);
  const labels = ['a', 'b', 'c', 'd', 'e'];
  const descs = ['da', 'db', 'dc', 'dd', 'de'];
  const data = {
    mainSel: 0, title: 'buy', labels, descs,
    switches: [0, 0, 0, 0, 0], won: '원', purchased: ['구매완료', '구매불가', '적용'],
  };
  for (const cur of [0, 3]) {
    st.menu.curSel = cur;
    const plan = fm.describeRoP3Cash(st, data, () => 3, LCD);
    const rows = plan.draws.filter((d) => d.kind === 'hftext' && d.anchor === 1);
    const titles = labels.map((t) => plan.draws.find((d) => d.kind === 'hftext' && d.text === t));
    assert.deepEqual(titles.map((d) => d.y), [160, 182, 204, 226, 248], 'title origins');
    assert.deepEqual(rows.map((d) => d.y), [160, 182, 204, 226, 248], `status origins, curSel=${cur}`);
    assert.deepEqual(rows.map((d) => d.x), [191, 191, 191, 191, 191], 'status anchor X=191');
    assert.deepEqual(titles.map((d) => d.y), rows.map((d) => d.y), 'title/status share one textY sb');
  }
});
