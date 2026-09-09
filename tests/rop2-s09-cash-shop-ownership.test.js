/** S09-20 — RoP2 bonus-item shop ownership (NetMenu state 30).
 *
 *  Native rule:
 *  - NetMenu_OnStateMsgOpen @0x6c988-0x6ca1c seeds `_iCashItemSel` from
 *    Item_haveItem(0x82=130) / Item_haveItem(0x83=131):
 *      own 130 only -> cursor 1 (select the other key),
 *      own 131 only -> cursor 0,
 *      both         -> cursor 0xff (-1, no selection),
 *      neither      -> cursor 0.
 *  - NetMenu_OnStateMsgOpen @0x6c988 calls GameData_LoadItemData @0x40d64,
 *    loading the saved "ia" bag before checking Item_haveItem(130/131).
 *  - NetMenu_drawCash @0x6b448-0x6b4ac: an owned UNSELECTED row draws
 *    Text_getText(7,3) (보유, t/T_CASH[3]) at CX+0x2d with
 *    HF_SetColor(0x7b986b) instead of the price; its name uses the grey
 *    #565656 pen (@0x6b3fc/0x6b9cc). The selected row keeps #fdff9a +
 *    white price (@0x6b870/0x6b8c0).
 *  - NetMenu_drawCash 0x6b90c (`cmn r3,#1`) skips the description box/body
 *    when the cursor is -1.
 *  - NetMenu_KeyPressed @0x6d020-0x6d044 refuses moving cursor on up/down
 *    if either ownership byte is set.
 *  - NetMenu_checkTouchPoint @0x6a820-0x6a844 refuses moving the cursor on touch
 *    while either ownership byte is set, and 0x6a870-0x6a8b4 refuses activating
 *    an owned row.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2SavesAdapter } from '../src/ui/rop2/host/saves.js';
import { ROP2_MAIN_MENU_ROWS, describeRoP2CashShopDraw } from '../src/render/rop2/title.js';
import { encodeItemSave } from '../src/game/rop2/saves.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const CASH = content.textBanks['t/T_CASH'].entries;
const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });

const textsOf = (plan) => plan.draws.filter((d) => d.kind === 'text');
const rectsOf = (plan) => plan.draws.filter((d) => d.kind === 'alpha-rect');
const textAt = (plan, y, x) => textsOf(plan).find((d) => d.y === y && d.x === x);

function openCash({ owned = { keywordKey: false, profileKey: false } } = {}) {
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleCashOwned: () => owned,
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const { x, y } = ROW(4); // ROP2_MAIN_MENU_TARGETS[4] = 'cash-shop'
  assert.equal(adapter.handlePointer(x, y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate-cash-shop');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'cash');
  return adapter;
}

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function harnessWithIa(itemSlots) {
  const storage = fakeStorage();
  const rawBytes = encodeItemSave({ itemSlots, collSwitch: 1 });
  const hex = Buffer.from(rawBytes).toString('hex');
  storage.setItem('roomofprey2.save.at', JSON.stringify({ format: 'roomofprey2-native-save-v1', ia: hex }));

  const liveGame = { itemSlots: [] };
  const saves = createRoP2SavesAdapter({
    storage,
    publish: () => {},
    session: { saveGameState: () => liveGame },
  });

  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => saves.hasRunSave(),
      titleLoadItemData: () => saves.loadItemRecord(),
      saveItemState: () => ({ itemSlots: liveGame.itemSlots }),
      titleCashOwned: () => {
        const has = (id) => liveGame.itemSlots.some((s) => Number.isInteger(s) && (s & 0xff) === id);
        return { keywordKey: has(130), profileKey: has(131) };
      },
      titleOnPhase: () => {},
    },
  });

  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const o = ROP2_MAIN_MENU_ROWS[4].origin;
  for (let k = 0; k < 3; k += 1) {
    adapter.handlePointer(o.x, o.y);
    if (adapter.status().phase !== 'menu') break;
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'cash');
  return { adapter, liveGame, saves };
}

test('shop cursor seeds from Item_haveItem 130/131 (NetMenu_OnStateMsgOpen @0x6c9a8/0x6c9c0)', () => {
  assert.equal(openCash().status().cash.shopSel, 0);
  assert.equal(openCash({ owned: { keywordKey: true, profileKey: false } }).status().cash.shopSel, 1);
  assert.equal(openCash({ owned: { keywordKey: false, profileKey: true } }).status().cash.shopSel, 0);
  assert.equal(openCash({ owned: { keywordKey: true, profileKey: true } }).status().cash.shopSel, -1);
});

test('owned unselected rows draw 보유 in 0x7b986b over the price column (@0x6b448-0x6b4ac)', () => {
  const cash = openCash({ owned: { keywordKey: true, profileKey: false } });
  const plan = cash.plan();
  assert.equal(plan.sel, 1); // own 130 -> cursor selects the other key
  const rows = rectsOf(plan);
  assert.equal(rows[0].rgb, '#333333'); // owned unselected body @0x6b9c8
  assert.equal(rows[1].rgb, '#7a7d6d'); // selected body @0x6b9d4
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  const owned = textAt(plan, row0Y, priceX);
  assert.equal(owned.text, CASH[3]);
  assert.equal(owned.text, '보유');
  assert.equal(owned.color, '#7b986b'); // HF_SetColor 0x7b986b @0x6b464
  assert.equal(textAt(plan, row0Y, 120 - 7).color, '#565656'); // name grey @0x6b3fc/0x6b9cc
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).text, CASH[2]); // unowned row still shows 500원
});

test('both keys owned: cursor -1, both rows say 보유 and the footer is not drawn (0x6b90c)', () => {
  const cash = openCash({ owned: { keywordKey: true, profileKey: true } });
  const plan = cash.plan();
  assert.equal(plan.sel, -1);
  assert.ok(!plan.draws.some((d) => d.kind === 'dsc-box'));
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  assert.equal(textAt(plan, row0Y, priceX).text, '보유');
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).text, '보유');
  for (const r of rectsOf(plan)) assert.equal(r.rgb, '#333333');
});

test('unowned fresh shop keeps the native price and grey unselected row', () => {
  const cash = openCash();
  const plan = cash.plan();
  assert.equal(plan.sel, 0);
  const row0Y = 200 - 0x33 + 6;
  const priceX = 120 + 0x2d;
  assert.equal(textAt(plan, row0Y, priceX).text, CASH[2]);
  assert.equal(textAt(plan, row0Y, priceX).color, '#ffffff'); // selected white price
  assert.equal(textAt(plan, row0Y + 0x1c, priceX).color, '#565656'); // unselected grey
  assert.ok(plan.draws.some((d) => d.kind === 'dsc-box'));
});

test('renderer rejects a cursor outside -1..1 and keeps -1 legal', () => {
  const base = { labels: [CASH[0], CASH[1]], price: CASH[2], descriptions: [CASH[4], CASH[5]], ownedLabel: CASH[3] };
  assert.throws(() => describeRoP2CashShopDraw({ ...base, sel: 2 }), /cash shop cursor/);
  assert.doesNotThrow(() => describeRoP2CashShopDraw({ ...base, sel: -1 }));
});

test('S09-20: cold launch loads saved ia; row 0 owned guards up/down and touch moves', () => {
  // Saved ia has item 130 (keywordKey)
  const { adapter } = harnessWithIa([130]);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [true, false]);
  assert.equal(adapter.status().cash.shopSel, 1, 'cursor seeds to unowned row 1');

  // Up and down keys are ignored while either item is owned (@0x6d020-0x6d044)
  assert.equal(adapter.handleKey('up'), 'none', 'up key ignored');
  assert.equal(adapter.status().cash.shopSel, 1);
  assert.equal(adapter.handleKey('down'), 'none', 'down key ignored');
  assert.equal(adapter.status().cash.shopSel, 1);

  // Touch tap on owned row 0 (y=155) is rejected (@0x6a820-0x6a844 / 0x6a870-0x6a8b4)
  assert.equal(adapter.handlePointer(120, 155), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, 1, 'cursor remains on row 1');

  // OK on unowned row 1 opens detail
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.screen, 'detail');
});

test('S09-20: both items owned selects cursor -1 and refuses all movement and activation', () => {
  const { adapter } = harnessWithIa([130, 131]);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.deepEqual(adapter.status().cash.owned, [true, true]);
  assert.equal(adapter.status().cash.shopSel, -1, 'both owned seeds cursor -1');

  // Arrow keys ignored
  assert.equal(adapter.handleKey('up'), 'none');
  assert.equal(adapter.handleKey('down'), 'none');
  assert.equal(adapter.status().cash.shopSel, -1);

  // OK ignored
  assert.equal(adapter.handleKey('OK'), 'none');

  // Touch taps on both rows refused
  assert.equal(adapter.handlePointer(120, 155), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, -1);
  assert.equal(adapter.status().cash.screen, 'shop');

  assert.equal(adapter.handlePointer(120, 187), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.shopSel, -1);
  assert.equal(adapter.status().cash.screen, 'shop');
});
