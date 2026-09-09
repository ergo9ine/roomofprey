/**
 * RoP6 (grey-city 2) hub shop screens: ShopMenu (form 30), CashShopMenu
 * (form 26), PostboxMenu (form 27) on the bridge's free economy.
 * Real gameui blobs, real SET_26/SET_07 rows, real net legs (T21/T24/T26/
 * T27/T28/T38/T40) against the in-process offline server; every behaviour
 * cites the guest binary (see src/ui/rop6/{shop,cashshop,postbox}.js).
 * Forms 26/27 are popup-frame (design = author + (640,384), EB form-37
 * precedent); form 30 is authored absolute. Tap coords below are DESIGN
 * (screen) coords with the author rect in the comment.
 * Run: node --test tests/rop6-shop.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { createRoP6Net } from '../src/game/rop6/net.js';
import { createRoP6OfflineServer } from '../src/game/rop6/offline-server.js';
import {
  mountRoP6ShopMenu, rop6ShopSlots, closeTarget, ROP6_SHOP_FORM_ID,
  ROP6_SHOP_REFUSALS,
} from '../src/ui/rop6/shop.js';
import {
  mountRoP6CashShopMenu, rop6CashShopItemsFromT21, rop6CashShopSlotTexts,
  runRoP6CashShopBuy, ROP6_CASHSHOP_FORM_ID, ROP6_CASHSHOP_REFUSALS,
  ROP6_CASHSHOP_ORIGIN, ROP6_CASHSHOP_CASH_CAP,
} from '../src/ui/rop6/cashshop.js';
import {
  mountRoP6PostboxMenu, rop6PostboxTexts, ROP6_POSTBOX_FORM_ID,
  ROP6_POSTBOX_ORIGIN,
} from '../src/ui/rop6/postbox.js';
import { planRoP6ShopMenu } from '../src/render/rop6/shop-paint.js';
import { planRoP6CashShopMenu } from '../src/render/rop6/cashshop-paint.js';
import { planRoP6PostboxMenu } from '../src/render/rop6/postbox-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const GUI = path.join(A6, 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GUI, '0.bin')));
const F26 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_25.bin')));
const F27 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_26.bin')));
const F30 = new Uint8Array(fs.readFileSync(path.join(GUI, '1_29.bin')));
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

function ffds(s) {
  return [...s].filter((c) => c === '�').length;
}

function t21Items() {
  const net = createRoP6Net({ tables: T });
  const rec = net.shopStatus();
  assert.equal(rec.result, 0, 'T21 shop/status @0x175fc2 answers 0');
  return { net, rec, items: rop6CashShopItemsFromT21(rec.json) };
}

test('rop6 shop: form 30 mounts; the 8 slots are the SET_26 rows', () => {
  assert.equal(F30.length, 6248);
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '0' });
  assert.equal(screen.formId, ROP6_SHOP_FORM_ID);
  assert.equal(screen.elements.length, 101);
  const slots = rop6ShopSlots(T);
  assert.equal(slots.length, 8);
  assert.deepEqual(slots.map((s) => s.idx), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(slots.map((s) => s.name), [
    '포인트 충전', '무료 포인트', '에피소드패키지', '쿠폰번호 입력',
    '에피소드 선택', '복장 변경', '회색 극장', '브랜드 샵',
  ]);
  assert.equal(ffds(slots.map((s) => s.name + s.desc).join('')), 0);
  assert.ok(slots[2].desc.includes('할인가'), 'package row carries the discount text');
  assert.deepEqual(slots.map((s) => s.iconSet), [333, 333, 333, 333, 333, 333, 333, 333]);
  assert.deepEqual(slots.map((s) => s.iconImg), [31, 37, 68, 34, 40, 43, 46, 49]);
  // lo16 buyKind (@0x175680): row 2 buys, the rest link. hi16 linkType
  // (@0x174cb4): 0 cashshop 1 CPA -3 dead 2 coupon 3 episode 4 costume...
  assert.deepEqual(slots.map((s) => s.buyKind), [1, 1, 0, 1, 1, 1, 1, 1]);
  assert.deepEqual(slots.map((s) => s.linkType), [0, 1, -3, 2, 3, 4, 5, 6]);
  // Hub entry (selectType 0) lands on row 0 (@0x1757f8-0e, last-match-wins).
  assert.equal(screen.selected, 0);
  assert.deepEqual(screen.visible, [
    'm_pnlTouch_Slot0', 'm_pnlTouch_Slot1', 'm_pnlTouch_Slot2', 'm_pnlTouch_Slot3',
    'm_pnlTouch_Slot4', 'm_pnlTouch_Slot5', 'm_pnlTouch_Slot6', 'm_pnlTouch_Slot7',
    'm_pnlTouch_Banner', 'm_pnlTouch_CloseBtn', 'm_pnlCashBuyBtn', 'm_pnlTouch_LinkBtn',
  ]);
});

test('rop6 shop: slot select, re-tap actions, buy popup + the dead season-pass YES', () => {
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '777' });
  assert.equal(screen.cash, '777');
  // Slot 2 twin (867,94,198,198): first tap selects + plays the slot sound.
  const sel = screen.tap(966, 193);
  assert.equal(sel.slot, 2);
  assert.equal(sel.intents[0].type, 'shop-select');
  assert.equal(sel.intents[0].sound, 'shop_menu_item_slot', 'pc literal @0x7b1ad0 via @0x13e0d8 @0x175672');
  assert.equal(screen.selected, 2);
  assert.ok(screen.visible.includes('m_pnlTouch_BuyBtn'), 'buyKind 0 shows Buy (@0x1755a0)');
  assert.ok(!screen.visible.includes('m_pnlTouch_LinkBtn'));
  // Re-tap fires the Buy leg (@0x175686-8e): the confirm popup.
  const buy = screen.tap(966, 193);
  assert.equal(buy.intents[0].type, 'shop-popup');
  assert.equal(screen.popup.kind, 'buy-confirm');
  assert.equal(screen.popup.title, '구입 확인', 'SET_07 row 218 (content-matched)');
  assert.equal(screen.popup.body, '이 항목을 구입하시겠습니까?', 'SET_07 row 219 (content-matched)');
  // YES with shipped type -3 exits silently (@0x174cc0): the season-pass
  // buy is dead in this build, device-true; busy never sets.
  assert.deepEqual(screen.answerPopup(true), [{ type: 'shop-noop', reason: 'buyconfirm-type-exit' }]);
  assert.equal(screen.busy, false);
  assert.equal(screen.popup, null);
  // NO closes the popup with no purchase (cbz r1 @0x174ca0).
  screen.tap(966, 193);
  assert.deepEqual(screen.answerPopup(false), [{ type: 'shop-popup-closed', kind: 'buy-confirm' }]);
  // Direct Buy-twin tap (1035,496,234,167) opens the popup too.
  const direct = screen.tap(1150, 580);
  assert.equal(direct.button, 'buy');
  assert.equal(direct.intents[0].type, 'shop-popup');
  screen.answerPopup(false);
  assert.equal(screen.settleBuy(0).type, 'shop-bought', 'NetCB clear [0x4d0] @0x174392');
});

test('rop6 shop: the 7 LinkBtn legs + close/banner/cashbuy coverage', () => {
  const screen = mountRoP6ShopMenu(F30, INFO, { tables: T });
  const legs = [];
  // Tap each slot twin twice (select, then re-tap = link leg @0x175696-a0).
  // Twins: row 0 (471/669/867/1065,94,198,198), row 1 (y 293).
  const twins = [
    [570, 193], [768, 193], [966, 193], [1164, 193],
    [570, 392], [768, 392], [966, 392], [1164, 392],
  ];
  twins.forEach(([x, y]) => {
    screen.tap(x, y); // select (slot 0 already selected: fires link at once)
    const t = screen.tap(x, y); // re-tap fires the action
    legs.push(t.intents[0]);
  });
  assert.equal(legs[0].type, 'shop-open', 'type 0 -> CashShopMenu::Create @0x180968 @0x17531c');
  assert.equal(legs[0].screen, 'cashshop');
  assert.deepEqual([legs[1].type, legs[1].name], ['shop-refused', 'shop-link-cpa-server'], 'type 1 -> CPA @0x1583dc @0x175312');
  assert.equal(legs[2].type, 'shop-popup', 'row 2 re-tap = Buy leg (buyKind 0)');
  screen.answerPopup(false);
  assert.deepEqual([legs[3].type, legs[3].name], ['shop-refused', 'shop-link-coupon-webview'], 'type 2 -> WebView @0x193d24');
  assert.deepEqual([legs[4].type, legs[4].mode, legs[4].target], ['shop-close', 2, 'episode'], 'type 3 -> EpisodeMenu::Create(-1) @0x17539e');
  assert.deepEqual([legs[5].type, legs[5].mode, legs[5].target], ['shop-close', 3, 'character'], 'type 4 -> CharacterMenu::Create(0,1) @0x175394');
  assert.equal(legs[6].type, 'shop-popup', 'type 5 -> OnlyText @0x18f980 @0x1752a2');
  assert.equal(legs[6].popup.stringsRefused, 'shop-theater-guide-strings');
  screen.answerPopup(false);
  assert.deepEqual([legs[7].type, legs[7].name], ['shop-refused', 'shop-link-external'], 'type 6 -> external @0x1ed42c @0x17522a');
  // Close (0,0,116,110) -> CheckClose mode 0 -> MainMenu (hub entry from=0).
  const close = screen.tap(58, 55);
  assert.equal(close.button, 'close');
  assert.deepEqual(close.intents, [{ type: 'shop-close', mode: 0, target: 'mainmenu' }]);
  assert.equal(closeTarget({ from: 1 }, 0), 'episode', 'CheckClose [0x4c0]==1 @0x17537a');
  // Banner twin (authored shown, no bind): hit, no intent.
  const banner = screen.tap(200, 400);
  assert.equal(banner.hit, 'm_pnlTouch_Banner');
  assert.deepEqual(banner.intents, []);
  // H-AS7a: the Buy/Link twins share one rect; only the shown one wins.
  assert.equal(screen.tap(1150, 580).button, 'link', 'slot 7 selected -> Link wins, hidden Buy never');
  // Device-true coverage: Close (0,0,116,110 @6216) covers the CashBuy
  // panel (0,0,80,80 @6184), so Close wins; the shop->cashshop path rides
  // LinkBtn type 0 (legs[0] above).
  assert.equal(screen.tap(40, 40).button, 'close', 'shop-cashbuy-covered');
  assert.deepEqual(ROP6_SHOP_REFUSALS.map((r) => r.name), [
    'shop-link-cpa-server', 'shop-link-coupon-webview', 'shop-link-external', 'shop-theater-guide-strings',
    'shop-cashbuy-covered', 'shop-slot-marks-unmapped', 'shop-cost-unmapped',
  ]);
});

test('rop6 cashshop: form 26 mounts the bridge T21 catalog at price text', () => {
  assert.equal(F26.length, 4360);
  assert.deepEqual(ROP6_CASHSHOP_ORIGIN, { x: 640, y: 384 }, 'popup-frame origin (EB form-37 precedent)');
  const { net, rec, items } = t21Items();
  assert.equal(rec.json.result_point, 0, 'fresh server cash (server+0x40)');
  assert.equal(items.length, 5, 'IAP_TABLE 5 x 0x38 @0x44e198');
  assert.deepEqual(items.map((i) => i.idx), [0, 1, 2, 3, 4]);
  assert.deepEqual(items.map((i) => i.amount), [3000, 10000, 30000, 50000, 80000]);
  assert.deepEqual(items.map((i) => i.bonus), [0, 0, 1500, 3500, 8000]);
  assert.deepEqual(items.map((i) => i.priceText), ['3300원', '11000원', '33000원', '55000원', '88000원']);
  assert.deepEqual(items.map((i) => i.pid), [
    'myst2.local.points.3000', 'myst2.local.points.10000', 'myst2.local.points.30000',
    'myst2.local.points.50000', 'myst2.local.points.80000',
  ]);
  assert.equal(ffds(items.map((i) => i.priceText).join('')), 0);
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0' });
  assert.equal(screen.formId, ROP6_CASHSHOP_FORM_ID);
  assert.equal(screen.elements.length, 69);
  assert.equal(screen.visible.length, 10, '5 buy twins + close/coupon/freecash/help/subnotice');
  assert.ok(!screen.visible.includes('m_pnlTouch_PurchaseRestoreBtn'), 'restore hidden: no txn data @0x17f8b5');
  const t0 = rop6CashShopSlotTexts(T, items[0]);
  assert.equal(t0.name, '3000포인트', 'fmt SET_07 row 156, composed');
  assert.equal(t0.nameComposed, 'amount+point-suffix');
  assert.equal(t0.bonus, '', 'slot 0 has no bonus');
  assert.equal(rop6CashShopSlotTexts(T, items[2]).bonus, '+1500');
  assert.equal(t0.price, '3300원', 'bridge price_text verbatim');
  assert.equal(net.server.state.cash, 0);
});

test('rop6 cashshop: a real press+release buys; cash follows the server (saturates at 1e9)', () => {
  const { net, items } = t21Items();
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: String(net.server.state.cash) });
  // Slot-0 buy twin author (-505,-167,191,293) -> design (135,217): press+release -> T27 intent.
  const tap = screen.tap(230, 363);
  assert.equal(tap.slot, 0);
  assert.equal(tap.button, 'buy');
  const buy0 = tap.intents[0];
  assert.equal(buy0.type, 'cashshop-buy');
  assert.equal(buy0.slot, 0);
  assert.equal(buy0.pid, 'myst2.local.points.3000');
  assert.equal(buy0.amount, 3000);
  assert.equal(buy0.bonus, 0);
  assert.equal(buy0.task, 27);
  // The IAP exchange: T27 begin (txn id) -> T28 end (grant), price 0.
  const first = runRoP6CashShopBuy(net, 0, items);
  assert.equal(first.bought.result, 0);
  assert.equal(first.bought.txn, '0', 'first txn id 0: +0xc2c zero-alloc @0x225220');
  assert.equal(first.bought.grant, 3000, 'grant = amount+bonus @0x225394');
  assert.equal(first.bought.cash, 3000);
  assert.equal(net.server.state.cash, 3000, 'server+0x40 moved');
  assert.equal(net.sd.point, 3000, 'T28 readPoint lands in the mirror');
  assert.deepEqual(first.tail, { type: 'cashshop-refused', name: 'cashshop-account-register-server' });
  const second = runRoP6CashShopBuy(net, 2, items);
  assert.equal(second.bought.txn, '1');
  assert.equal(second.bought.grant, 31500);
  assert.equal(net.server.state.cash, 34500);
  // The shipped free design: the CASH fn tails answer PRICE 0 (@0x11c4da).
  const server = createRoP6OfflineServer();
  const body = server.request('https://vip-myst2-gs.433live.kr:12011/fn', 'fn=BuyCash2&dealid=3').body;
  assert.ok(body.includes('"PRICE":"0"'), `free mint is shipped bytes: ${body.slice(0, 80)}`);
  // The saturating cap (server+0x40): the bridge stores min(cash+grant,
  // 1e9) — w9 = 0x3B9ACA00 @0x2253c8/@0x2253cc, cmp @0x2253d8 + csel min
  // @0x2253dc — so the player never sees above 1,000,000,000. (EA's CAP999
  // line is handed the exact 1-line fix; this test pins clamping + the
  // bridge-max bound, which hold under either constant.)
  assert.equal(ROP6_CASHSHOP_CASH_CAP, 1000000000, 'bridge truth: stored max is 1e9, not 999,999,999');
  net.server.state.cash = 999999000;
  const capped = runRoP6CashShopBuy(net, 4, items);
  assert.ok(capped.bought.cash <= 1000000000, 'saturated: never above the bridge max');
  assert.ok(capped.bought.cash > 999999000, 'saturated: the grant still landed, clamped');
  assert.ok(capped.bought.grant < 88000, '88000 grant was clamped by the cap');
  assert.throws(() => runRoP6CashShopBuy(net, 9, items), /rop6-cashshop-unknown-slot/);
  assert.deepEqual(ROP6_CASHSHOP_REFUSALS.map((r) => r.name), [
    'cashshop-coupon-webview', 'cashshop-cpa-server', 'cashshop-restore-billing', 'cashshop-account-register-server',
  ]);
});

test('rop6 cashshop: coupon/freecash/help/restore/subnotice/close + hidden-twin rule', () => {
  const { items } = t21Items();
  const screen = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0' });
  // Design coords = author + (640,384).
  assert.deepEqual(screen.tap(380, 568).intents, [{ type: 'cashshop-refused', name: 'cashshop-coupon-webview' }], 'coupon (-509,128,492,113) -> WebView @0x193d24');
  assert.equal(screen.tap(380, 568).button, 'coupon');
  assert.deepEqual(screen.tap(875, 568).intents, [{ type: 'cashshop-refused', name: 'cashshop-cpa-server' }], 'freecash (-20,128,510,113) -> CPA @0x1583dc');
  assert.deepEqual(screen.tap(1088, 172).intents, [{ type: 'cashshop-help' }], 'help (406,-253,84,82) -> Tutorial::Run @0x1548b8');
  // Restore author (-290,0,568,68) overlaps the slot buys but is hidden:
  // the slot twin wins (H-AS7a bit15 rule @0x10f2f4).
  const over = screen.tap(400, 420);
  assert.equal(over.slot, 1, 'hidden restore never wins the overlap');
  assert.equal(over.button, 'buy');
  assert.equal(screen.tap(170, 160).button, 'close', 'close (-528,-273,123,102)');
  assert.deepEqual(screen.tap(170, 160).intents, [{ type: 'cashshop-close' }], 'close -> owner callback @0x17ffc0');
  const sub = screen.tap(1066, 648);
  assert.equal(sub.hit, 'm_pnlTouch_SubScriptionNotice', 'subnotice (373,245,107,38), no Btn suffix');
  assert.deepEqual(sub.intents, [], 'no bind: dead twin');
  // With a pending transaction the restore twin shows and refuses billing.
  // Restore design (350,384,568,68); (600,420) also sits on slot 2's buy
  // twin, but restore @4296 is later than the slot twins, so it wins.
  const restoring = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '0', restorePending: true });
  const rtap = restoring.tap(600, 420);
  assert.equal(rtap.button, 'restore');
  assert.deepEqual(rtap.intents, [{ type: 'cashshop-refused', name: 'cashshop-restore-billing' }]);
  // Busy swallows buys ([0x391] cbnz @0x17ffea / [0x394] ldrb @0x17ffec).
  screen.setBusy(true);
  assert.deepEqual(screen.tap(230, 363).intents, []);
  screen.setBusy(false);
});

test('rop6 postbox: form 27 mounts; T38 lists gift_count 0 and the screen closes', () => {
  assert.equal(F27.length, 1176);
  assert.deepEqual(ROP6_POSTBOX_ORIGIN, { x: 640, y: 384 });
  const net = createRoP6Net({ tables: T });
  const list = net.giftList();
  assert.equal(list.result, 0, 'T38 giftbox/list @0x16d130 answers 0');
  assert.equal(list.json.result.count, 0, 'bridge serves no gifts');
  assert.deepEqual(list.json.result.list, []);
  const screen = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [], cash: String(net.server.state.cash) });
  assert.equal(screen.formId, ROP6_POSTBOX_FORM_ID);
  assert.equal(screen.elements.length, 21);
  assert.equal(screen.empty, true);
  assert.deepEqual(screen.visible, ['m_pnlTouch_CloseBtn', 'm_pnlTouch_ReceiveAllBtn']);
  const texts = rop6PostboxTexts(T);
  assert.equal(texts.title, '우편함', 'SET_07 row 79 (content-matched)');
  assert.equal(texts.bottom, '우편함의 선물은 보관 기한이 지나면 자동으로 삭제됩니다.', 'row 80');
  assert.equal(texts.empty, '우편함이 비어 있습니다.', 'row 81');
  assert.equal(texts.receiveTitle, '우편물 수령 ', 'row 86');
  assert.equal(ffds(texts.title + texts.bottom + texts.empty), 0);
  // Receive-all author (181,-256,310,86) -> design (821,128): T40; the bridge echoes cash.
  const all = screen.tap(976, 171);
  assert.equal(all.button, 'receive-all');
  assert.deepEqual(all.intents, [{ type: 'postbox-receive-all', task: 40 }]);
  const done = net.giftReceiveAll();
  assert.equal(done.result, 0, 'T40 giftbox/receiveAll @0x16bdec answers 0');
  // The row-receive twin stays hidden with no rows (H-AS7a).
  const hidden = screen.tap(230, 257);
  assert.equal(hidden.hit, null, 'hidden receive twin (-474,-161,135,68) never wins');
  // Close author (-528,-273,123,122) -> design (112,111): owner callback [0x250] @0x16c8ae.
  const close = screen.tap(170, 170);
  assert.equal(close.button, 'close');
  assert.deepEqual(close.intents, [{ type: 'postbox-close' }]);
  // Busy swallows taps ([0x23d] @0x16bd76/@0x16c628).
  screen.setBusy(true);
  assert.deepEqual(screen.tap(976, 171).intents, []);
  screen.setBusy(false);
  // One synthetic row pins the pure row-receive intent shape (the bridge
  // never feeds rows, so this path is unit-only, flagged here).
  const rowed = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [{ id: 7, name: 'n', count: '1', days: '1일 남음' }], cash: '0' });
  assert.deepEqual(rowed.tap(230, 257).intents, [{ type: 'postbox-receive', row: 0, id: 7, task: 39 }]);
});

test('rop6 shop screens: paint plans carry device sets + texts; only placed art is real', async () => {
  const shop = mountRoP6ShopMenu(F30, INFO, { tables: T, cash: '34500' });
  const plan = planRoP6ShopMenu(shop, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '' } });
  assert.ok(plan.some((o) => o.op === 'bg'));
  const skins = plan.filter((o) => o.op === 'sprite' && o.set === 333);
  assert.ok(skins.length >= 8 + 8, `${skins.length} set-333 sprites planned (skin + slots + icons)`);
  assert.ok(skins.every((o) => o.art === 'stand-in'), 'stand-in until art loads');
  assert.ok(plan.some((o) => o.op === 'text' && o.name === 'm_pnlNotice_Name' && o.text === '포인트 충전'));
  assert.ok(plan.some((o) => o.op === 'text' && o.name === 'm_pnlCashPoint' && o.text === '34500'));
  assert.ok(plan.some((o) => o.op === 'banner' && o.assetRoute === 'ea-banner-bytes'));
  assert.equal(plan.filter((o) => o.op === 'twin').length, shop.visible.length);
  // D3: the plan consumes served banner names when present (concrete names
  // shaped by the SET_07 rows 140-147 patterns; the bridge serves none, so
  // this half is fed pattern-derived names, flagged synthetic-served).
  const s7 = T.sheets.SET_07;
  const dv7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const pat = (row) => getRoP6Text(T, dv7.getUint32(row * s7.stride, true)).replace('%d', '1');
  const named = planRoP6ShopMenu(shop, { texts: {}, banners: [pat(141), pat(143)] });
  const bannerOp = named.find((o) => o.op === 'banner');
  assert.equal(bannerOp.art, 'named');
  assert.deepEqual(bannerOp.names, ['shop_1.png', 'shop_left_1.png']);
  const unnamed = planRoP6ShopMenu(shop, { texts: {}, banners: [] });
  assert.equal(unnamed.find((o) => o.op === 'banner').art, 'stand-in', 'empty list keeps the flagged stand-in');
  // Real art where the staged tree ships it: 333/0-1 only.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = {
    get(set, frame) {
      return null;
    },
  };
  try {
    const img = await loader.loadImage(333, 1);
    let n = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) n += 1;
    assert.ok(n > 1000, `333/1 ships pixels (${n})`);
    art.get = (set, frame) => (set === 333 && frame === 1 ? { pixels: n } : null);
  } catch {
    assert.fail('333/1 must ship (LeftFrame, measured 200x75)');
  }
  const real = planRoP6ShopMenu(shop, { art, texts: {} });
  assert.equal(real.find((o) => o.name === 'm_sgLeftFrame').art, 'real');
  // Cashshop + postbox plans: texts + twins + stand-ins (sets 243/244 ship nothing).
  const { items } = t21Items();
  const cash = mountRoP6CashShopMenu(F26, INFO, { tables: T, items, cash: '3000' });
  const cplan = planRoP6CashShopMenu(cash, { tables: T, texts: { title: '포인트 구입하기' } });
  assert.ok(cplan.some((o) => o.op === 'text' && o.text === '포인트 구입하기'), 'title row 77');
  assert.ok(cplan.some((o) => o.op === 'text' && o.text === '3000포인트' && o.slot === 0));
  assert.ok(cplan.some((o) => o.op === 'text' && o.text === '33000원' && o.slot === 2));
  assert.ok(cplan.filter((o) => o.op === 'sprite').every((o) => o.art === 'stand-in'));
  // Popup-frame rects land on-screen (author + origin).
  const twin0 = cplan.find((o) => o.op === 'twin' && o.name === 'm_pnlTouch_Slot0_BuyBtn');
  assert.deepEqual(twin0.rect, { x: 135, y: 217, w: 191, h: 293 });
  const post = mountRoP6PostboxMenu(F27, INFO, { tables: T, list: [], cash: '0' });
  const ptexts = rop6PostboxTexts(T);
  const pplan = planRoP6PostboxMenu(post, { texts: ptexts });
  assert.ok(pplan.some((o) => o.op === 'text' && o.text === '우편함이 비어 있습니다.'));
  assert.ok(pplan.filter((o) => o.op === 'sprite').every((o) => o.art === 'stand-in'));
});
