/** S09-29 — RoP2 purchase dialogs reset their default selection.
 *
 *  Native NetMenu_ChangeNetState @0x6a8f0:
 *  - states 31/32/33 (table entries @0x6a990/0x6a994/0x6a998) branch to
 *    @0x6aabc, which writes `_isCashBuy = 1` (예 selected);
 *  - states 34/35 (entries @0x6a99c/0x6a9a0) branch to @0x6aa08, which
 *    writes `_isCashBuy = 0` (취소/아니오 selected).
 *  So the detail question always starts on 예, the first confirmation on 예,
 *  the final confirmation on 취소, and the offline retry question on 아니오,
 *  regardless of the previous dialog's cursor.
 *
 *  NetMenu_KeyPressed state 30 @0x6ce58 opens the detail with
 *  ChangeNetState(31+row); states 31-33 Yes advance via @0x6d17c/@0x6d188.
 *  All of these transitions are local and precede Network_Cash_Use.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { ROP2_MAIN_MENU_ROWS } from '../src/render/rop2/title.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

function openCash() {
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      titleCashOwned: () => ({ keywordKey: false, profileKey: false }),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const { x, y } = ROW(4);
  adapter.handlePointer(x, y);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-cash-shop');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'cash');
  return adapter;
}

const cash = (a) => a.status().cash;

test('detail + confirmA always start on 예, confirmB/offline on 취소 (NetMenu_ChangeNetState 0x6aabc/0x6aa08)', () => {
  const a = openCash();
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-detail');
  assert.equal(cash(a).screen, 'detail');
  assert.equal(cash(a).cashBuy, 1);

  // Choose 아니오 in the detail, then re-enter: native 31/32 re-enters via
  // ChangeNetState (1), not the retained 0.
  assert.equal(a.handleKey('left'), 'move');
  assert.equal(cash(a).cashBuy, 0);
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
  assert.equal(a.handleKey('OK'), 'cash-detail');
  assert.equal(cash(a).cashBuy, 1);

  // detail -> 33 keeps 예; 33 -> 34 resets to 취소.
  assert.equal(a.handleKey('OK'), 'cash-confirm-a');
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-confirm-b');
  assert.equal(cash(a).cashBuy, 0);

  // The final confirmation's default is 취소: immediate OK returns to the shop.
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
});

test('offline retry question starts on 아니오 (ChangeNetState(35) @0x6a9a0 -> 0x6aa08)', () => {
  const a = openCash();
  a.handleKey('OK'); // detail (1)
  a.handleKey('OK'); // 33 (1)
  a.handleKey('OK'); // 34 (0)
  assert.equal(cash(a).cashBuy, 0);
  assert.equal(a.handleKey('right'), 'move');
  assert.equal(cash(a).cashBuy, 1);
  assert.equal(a.handleKey('OK'), 'cash-attempt');
  // S23-17: the final confirm parks in the state-2 pending frame; the APK
  // bridge resolves next frame (success) or Network_Error on hide.
  assert.equal(cash(a).screen, 'pending');
  a.hideNotify();
  assert.equal(cash(a).screen, 'offline');
  assert.equal(cash(a).cashBuy, 0);
  // Immediate OK on the retry question -> 아니오 -> back to the shop, not a
  // second purchase attempt.
  assert.equal(a.handleKey('OK'), 'cash-shop');
  assert.equal(cash(a).screen, 'shop');
});
