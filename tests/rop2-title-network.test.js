/** Pack-2 secondary-menu surface fixes, group 4 (title network):
 *  F-07 the cash chain 30 -> 31/32 -> 33 -> 34 -> 35, TST-03 the ranking
 *  connection step 0 -> 2 -> 1. Each behavior test FAILS on the pre-fix
 *  port (which jumps shop -> offline and consent -> retry with no
 *  intermediate screens).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  describeRoP2CashShopDraw, describeRoP2CashDetailDraw,
  describeRoP2CashConfirmDraw, describeRoP2CashOfflineDraw, describeRoP2NetConnectingDraw,
  ROP2_MAIN_MENU_ROWS, ROP2_CASH_OFFLINE,
} from '../src/render/rop2/title.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { parseSpriteRecord, getMaxFrame } from '../src/render/rop2/sprite.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const spriteRec = (name) => {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), e.name);
};
const bankStubs = (name) => {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
};
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { CONN: spriteRec('s/SPR_CONN'), TITLE: spriteRec('s/SPR_TITLE'), MAIN: spriteRec('s/SPR_MAIN'), M_SUB: spriteRec('s/SPR_M_SUB') },
  spriteImages: { CONN: bankStubs('i/IMG_CONN'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), M_SUB: bankStubs('i/IMG_M_SUB') },
  font: null,
};
const drawCtx = {
  canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
  save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
  getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }), putImageData() {},
};
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);
const cash = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';

function harness() {
  const bag = [];
  let collSwitch = 0;
  let now = 100000;
  const itemSlots = [];
  const adapter = createRoP2TitleAdapter({
    ctx: drawCtx,
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    assets: () => hostAssets,
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      // NetMenu state-30 ownership is Item_haveItem @0x57178 over the live
      // u8 bag; MTX_Result_CB @0x696f8 result 0 inserts the bought key
      // (NetMenu_buySuc @0x6ab28 -> Item_insertItem @0x56eb4 + SaveItemData).
      saveItemState: () => ({ itemSlots, collSwitch }),
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!itemSlots.some((v) => Number.isInteger(v) && (v & 0xff) === type)) itemSlots.push(type);
        collSwitch |= 1 << item;
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const openRow = (row) => {
    const o = ROP2_MAIN_MENU_ROWS[row].origin;
    for (let k = 0; k < 3; k += 1) {
      const r = adapter.handlePointer(o.x, o.y);
      if (adapter.status().phase !== 'menu') return r;
      adapter.tick(50);
    }
    return 'move';
  };
  const advance = (ms) => { now += ms; return adapter.tick(ms); };
  return { adapter, openRow, advance };
}

/* ---------------- F-07 guest words ---------------- */

test('F-07 guest words: the 30 -> 31/32 -> 33 -> 34 -> 35 key chain', () => {
  assert.equal(u32(0x6395c), 0xe3a0101e, 'mov r1,#30 (shop entry) @0x6395c');
  assert.equal(u32(0x6ce98), 0xe283301f, 'add r3,r3,#0x1f (cursor+31) @0x6ce98');
  assert.equal(u32(0x6d17c), 0xe3a00021, 'mov r0,#33 @0x6d17c');
  assert.equal(u32(0x6d188), 0xe3a00022, 'mov r0,#34 @0x6d188');
  assert.equal(u32(0x6d14c), 0xe3a0001e, 'mov r0,#30 (CLR/cursor-0 back) @0x6d14c');
});

test('F-07 guest words: detail header + confirm msg rows', () => {
  assert.equal(u32(0x6b534), 0xe2411047, 'box x = CX-0x47 @0x6b534');
  assert.equal(u32(0x6b540), 0xebff21f3, 'bl FillRectAlphaRGB @0x6b540');
  assert.equal(u32(0x6b5e4), 0xe288802d, 'price x = CX+0x2d @0x6b5e4');
  assert.equal(u32(0x6b6f8), 0xe243e00f, 'state-33 msgY = CY-0xf @0x6b6f8');
  assert.equal(u32(0x6b780), 0xe243e009, 'state-34 msgY = CY-9 @0x6b780');
  assert.equal(cash(12), '확인');
  assert.equal(cash(13), '취소');
  assert.equal(cash(28), '*확인');
});

/* ---------------- F-07 behavior ---------------- */

test('F-07 cash chain: shop -> detail -> A -> B -> bridge success -> owned shop', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(4), 'activate-cash-shop');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(30) leaves _isCashBuy at the seeded 1');
  assert.equal(adapter.handleKey('OK'), 'cash-detail', 'shop OK opens detail, not offline');
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(31) writes _isCashBuy=1 @0x6aabc');
  assert.equal(adapter.handleKey('left'), 'move', 'L/R toggle the TwoSel cursor');
  assert.equal(adapter.status().cash.cashBuy, 0);
  assert.equal(adapter.handleKey('OK'), 'cash-shop', 'cursor-0 OK returns to the shop');
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'reopening the detail resets _isCashBuy to Yes');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a', 'cursor-1 OK advances to 33');
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(33) writes 1');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b', '33 OK advances to 34');
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.status().cash.cashBuy, 0, 'ChangeNetState(34) writes 0 (No is selected)');
  // Final confirmation opens on No; select Yes then submit. The shipped APK
  // bridge returns result 0 on the next host frame -> NetMenu_buySuc (37/38).
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');
  adapter.tick(50); // NativeBridge_frame @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) on the first host frame
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.status().cash.successItem, 0);
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.status().cash.shopSel, 1, 'owned row 0 is no longer selectable');
  assert.equal(adapter.handleKey('down'), 'none', 'shop cursor is frozen while an item is owned');
});

test('F-07 cash CLR: detail/confirms return to the shop, success ignores CLR, shop exits', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  adapter.handleKey('OK'); // detail
  assert.equal(adapter.handleKey('CLR'), 'dismiss', 'detail CLR -> shop (@0x6d14c)');
  assert.deepEqual([adapter.status().phase, adapter.status().cash.screen], ['cash', 'shop']);
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // A
  assert.equal(adapter.handleKey('CLR'), 'dismiss', 'confirmA CLR -> shop');
  assert.equal(adapter.status().cash.screen, 'shop');
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // A
  adapter.handleKey('OK'); // B
  assert.equal(adapter.handleKey('CLR'), 'dismiss', 'confirmB CLR -> shop');
  assert.equal(adapter.status().cash.screen, 'shop');
  // Final 예 -> pending -> success; states 37/38 ignore CLR (@0x6d004).
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  adapter.handleKey('left'); adapter.handleKey('OK');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.handleKey('CLR'), 'none', 'success CLR is ignored');
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.handleKey('CLR'), 'dismiss', 'shop CLR -> main menu');
  assert.equal(adapter.status().phase, 'menu');
});

test('F-07 cash taps: shop activate opens detail; confirms two-tap (render-time dispatch)', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  // S23-19: NetMenu presses park until the render-time checkTouchPoint.
  assert.equal(adapter.handlePointer(120, 160), 'latched', 'selected row 0 tap opens detail (31)');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail');
  const yes = { x: ROP2_CASH_OFFLINE.zones.yes.x + 32, y: ROP2_CASH_OFFLINE.zones.yes.y + 8 };
  const no = { x: ROP2_CASH_OFFLINE.zones.no.x + 32, y: ROP2_CASH_OFFLINE.zones.no.y + 8 };
  assert.equal(adapter.handlePointer(no.x, no.y), 'latched', 'first tap selects');
  adapter.tick(50);
  assert.equal(adapter.status().cash.cashBuy, 0);
  assert.equal(adapter.handlePointer(no.x, no.y), 'latched', 'second tap confirms cursor-0 -> shop');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'shop');
  adapter.handlePointer(120, 160); // detail again (cursor persists on 0)
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail');
  // The detail opens on Yes: one tap confirms -> 33, the next -> 34.
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.status().cash.cashBuy, 0, 'state 34 opens on No');
  adapter.handleKey('left');
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50); // NetMenu_Render tail dispatches touch -> MTX_Result_CB(0) fires in same host-frame tail
  assert.equal(adapter.status().cash.screen, 'success');
});

test('F-07 detail plan: selected-row header + T_CASH[6] TwoSel at frame 181', () => {
  const plan = describeRoP2CashDetailDraw({
    item: 1, name: cash(1), price: cash(2), msgText: cash(6), labels: [sys(0), sys(1)], cashBuy: 1,
  });
  assert.equal(plan.kind, 'rop2-cash-detail');
  assert.equal(plan.cashState, 32);
  const rows = plan.draws.filter((d) => d.kind === 'alpha-rect');
  assert.deepEqual(rows.map((d) => [d.x, d.y, d.w, d.h, d.alphaPct, d.rgb]), [[49, 144, 142, 22, 0x46, '#7a7d6d']]);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'image').map((d) => [d.bank, d.child, d.x, d.y, d.anchor]), [['I', 131, 68, 155, 0x12]], 'ItemData_DrawItemIcon @0x56794 passes anchor 0x12');
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 181, 240, 108], 'frame (0,CY-0x13,W,0x6c)');
  const subs = plan.draws.filter((d) => d.kind === 'sprite' && d.sprite === 'M_SUB');
  assert.equal(subs.length, 1);
  assert.equal(subs[0].action, 10);
  const selRects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(selRects.map((d) => [d.x, d.y, d.w, d.h]), [[82, 311, 64, 17], [158, 311, 64, 17]], 'S07-29: detail buttons at Y 311');
  const labels = plan.draws.filter((d) => d.kind === 'text' && (d.text === sys(0) || d.text === sys(1)));
  assert.deepEqual(labels.map((d) => [d.text, d.y]), [[sys(0), 314], [sys(1), 314]], 'S07-29: detail labels at Y 314');
});

test('F-07 confirm plans: 33/34 share the 35 frame with msgY 185/191', () => {
  for (const [variant, state, msgId, yesId, msgY] of [[33, 33, 7, 12, 185], [34, 34, 8, 28, 191]]) {
    const plan = describeRoP2CashConfirmDraw({
      variant, msgText: cash(msgId), labels: [cash(yesId), cash(13)], cashBuy: 1,
    });
    assert.equal(plan.kind, 'rop2-cash-confirm');
    assert.equal(plan.cashState, state);
    const band = plan.draws.find((d) => d.kind === 'popup-frame');
    assert.deepEqual([band.x, band.y, band.w, band.h], [0, 156, 240, 122], `state ${state} frame`);
    const msg = plan.draws.filter((d) => d.kind === 'text');
    assert.equal(msg[0].y, msgY, `state ${state} msgY`);
    assert.deepEqual(plan.draws.filter((d) => d.kind === 'sel-rect').map((d) => [d.x, d.y, d.w, d.h]), [[82, 312, 64, 17], [158, 312, 64, 17]]);
  }
});

test('ROP2-B04: the drawn connecting cancel control and CLR cancel to the native timeout screen', () => {
  // Approved ROP2-B04 (owner 2026-10-26). Native: NetMenu_Render @0x6c2a4
  // paints GameMenu_drawCancel @0x6c324; the state-2 key arm @0x6cd78 ignores
  // CLR and the state-2 touch arm @0x6a868 only posts selectClear (-16).
  // The approved deviation cancels the attempt and lands exactly where the
  // native offline timeout lands: state 1, the T_MAINM[26] retry popup.
  const { adapter, openRow, advance } = harness();
  openRow(3);
  adapter.handleKey('left');
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.status().net.netState, 2);

  // CLR cancels.
  assert.equal(adapter.handleKey('CLR'), 'net-cancel');
  assert.equal(adapter.status().net.netState, 1, 'CLR lands on the native timeout screen');
  assert.equal(adapter.plan().kind, 'rop2-net-popup');

  // Retry returns to connecting; the lower-right drawn cancel corner cancels.
  assert.equal(adapter.handleKey('OK'), 'net-retry');
  assert.equal(adapter.status().net.netState, 2);
  advance(50);
  // NetMenu presses only PARK the point (MainFrame_setTouchPoint @0x5be18);
  // NetMenu_Render's checkTouchPoint tail consumes it (@0x6bca0).
  assert.equal(adapter.handlePointer(220, 395), 'latched', 'the drawn cancel control is parked');
  advance(200); // NetMenu Render runs at its 5 fps cadence and consumes the point
  assert.equal(adapter.status().net.netState, 1, 'the parked cancel tap cancels at the render tail');

  // Everything else on state 2 stays native: non-cancel keys and taps are
  // inert, and the 60 s / 300-frame wall timeout still lands on the retry
  // screen (Network_CheckConnTime @0x6978c: elapsed > 60000 ms, 5 fps).
  assert.equal(adapter.handleKey('OK'), 'net-retry');
  advance(200); // connecting frame 1
  assert.equal(adapter.handleKey('OK'), 'none');
  assert.equal(adapter.handleKey('up'), 'none');
  assert.equal(adapter.handlePointer(120, 300), 'latched');
  advance(200); // connecting frame 2 consumes the parked non-cancel tap
  assert.equal(adapter.status().net.netState, 2, 'non-cancel tap is inert');
  for (let i = 0; i < 298; i += 1) advance(200); // frames 3..300 = 60000 ms
  assert.equal(adapter.status().net.netState, 2, 'elapsed == 60000 ms is still connecting (strict >)');
  advance(200); // frame 301
  assert.equal(adapter.status().net.netState, 1, 'timeout is the native 60000 ms / 300 frames');
});

/* ---------------- TST-03 guest words ---------------- */

test('TST-03 guest words: consent init, rank connect, connecting frame', () => {
  assert.equal(u32(0x6c7f0), 0xe3a02000, 'mov r2,#0 (_isAskConn) @0x6c7f0');
  assert.equal(u32(0x6c7f8), 0xe5c32000, 'strb r2,[r3] @0x6c7f8');
  assert.equal(u32(0x6a314), 0xe3a05003, 'mov r5,#3 (rank type) @0x6a314');
  assert.equal(u32(0x6a338), 0xeaffff23, 'b Network_Connect @0x6a338');
  assert.equal(u32(0x6c2bc), 0xe3a0306a, 'frame h = 0x6a @0x6c2bc');
  assert.equal(u32(0x6c2cc), 0xe241103f, 'frame y = CY-0x3f @0x6c2cc');
});

test('TST-03 bundle: s/SPR_CONN exists with a 4-cell action 0', () => {
  const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
  const rec = sprites.sprites.find((s) => s.name === 's/SPR_CONN');
  assert.ok(rec, 's/SPR_CONN in the bundle');
  const parsed = parseSpriteRecord(new Uint8Array(Buffer.from(rec.payloadHex, 'hex')));
  assert.equal(parsed.actions.length, 1);
  assert.equal(getMaxFrame(parsed, 0, 0), 3, 'action 0 cells 0..3');
});

/* ---------------- TST-03 behavior ---------------- */

test('TST-03 ranking: consent -> connecting -> retry on offline timeout', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'net-attempt', '예 starts the connection, not the retry');
  assert.equal(adapter.status().net.netState, 2);
  let plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-net-connecting');
  // > 60000 ms (300 x 200 ms frames; Network_CheckConnTime 0x69808-0x69814) timeout, then the state-1 retry screen.
  for (let i = 0; i < 299; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 2, 'still connecting below 60 s');
  advance(200); // elapsed == 60000: strict > keeps connecting
  assert.equal(adapter.status().net.netState, 2, 'elapsed == 60000 is still connecting');
  advance(200);
  assert.equal(adapter.status().net.netState, 1, 'offline failure lands on the retry screen');
  adapter.paint(); // the timeout render still painted the connecting strip
  plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-net-popup');
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').slice(0, 2).map((d) => d.text),
    content.textBanks['t/T_MAINM'].entries[26].split(';'));
  // Retry loops back through connecting.
  assert.equal(adapter.handleKey('OK'), 'net-retry');
  assert.equal(adapter.status().net.netState, 2);
  for (let i = 0; i < 301; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 1);
});

test('TST-03 connecting ignores input and freezes the subtitle cell', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  adapter.handleKey('left');
  adapter.handleKey('OK');
  assert.equal(adapter.status().net.netState, 2);
  const frozen = adapter.status().subCell;
  assert.equal(adapter.handleKey('up'), 'none');
  assert.equal(adapter.handleKey('OK'), 'none', 'keys ignored on state 2 (@0x6cd78)');
  assert.equal(adapter.handlePointer(120, 300), 'latched', 'tap parked on state 2');
  adapter.tick(50);
  assert.equal(adapter.status().net.netState, 2, 'taps ignored on state 2');
  advance(200);
  assert.equal(adapter.status().subCell, frozen, 'state 2 draws no strip: cell frozen');
  assert.equal(adapter.status().net.connCell, 1, 'SPR_CONN cell advances once per 200 ms frame');
});

test('TST-03 connecting plan: frame (0,137,240,106) + SPR_CONN, no strip', () => {
  const plan = describeRoP2NetConnectingDraw({ connCell: 2 });
  assert.equal(plan.kind, 'rop2-net-connecting');
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 137, 240, 106], 'NetMenu_Render @0x6c2cc: CY-0x3f');
  const spr = plan.draws.filter((d) => d.kind === 'sprite');
  assert.equal(spr.length, 1);
  assert.deepEqual([spr[0].sprite, spr[0].action, spr[0].dir, spr[0].cell, spr[0].x, spr[0].y, spr[0].flags], ['CONN', 0, 0, 2, 120, 200, 0x12]);
});

test('S07-24: Cash confirmation and offline popups wrap text at 200px (NetMenu_drawTwoSel @0x6af3c)', () => {
  // Variant 33 (T_CASH[7]) wraps 686px into 4 lines
  const plan33 = describeRoP2CashConfirmDraw({
    variant: 33, msgText: cash(7), labels: [cash(12), cash(13)], cashBuy: 1,
  });
  const text33 = plan33.draws.filter((d) => d.kind === 'text' && d.x === 20);
  assert.equal(text33.length, 4, 'state 33 body wraps into 4 lines');
  assert.deepEqual(text33.map((t) => t.y), [185, 201, 217, 233]);

  // Variant 34 (T_CASH[8]) wraps 597px into 3 lines
  const plan34 = describeRoP2CashConfirmDraw({
    variant: 34, msgText: cash(8), labels: [cash(28), cash(13)], cashBuy: 1,
  });
  const text34 = plan34.draws.filter((d) => d.kind === 'text' && d.x === 20);
  assert.equal(text34.length, 3, 'state 34 body wraps into 3 lines');
  assert.deepEqual(text34.map((t) => t.y), [191, 207, 223]);

  // State 35 offline (T_CASH[11]) wraps 300px into 2 lines
  const plan35 = describeRoP2CashOfflineDraw({
    cashBuy: 1, bodyText: cash(11), labels: [sys(0), sys(1)],
  });
  const text35 = plan35.draws.filter((d) => d.kind === 'text' && d.x === 20);
  assert.equal(text35.length, 2, 'state 35 body wraps into 2 lines');
  assert.deepEqual(text35.map((t) => t.y), [197, 213]);
});

// S09-02: NetMenu_drawCash @0x6b150 resolves t/T_CASH[6] on states 31/32
// (@0x6b610..0x6b61c, bl NetMenu_drawTwoSel @0x6b698), t/T_CASH[7] on state 33
// (@0x6b6b8..0x6b6c0), and t/T_CASH[8] on state 34 (@0x6b73c..0x6b748).
// NetMenu_drawTwoSel @0x6af3c (@0x6b004..0x6b038) passes the raw string to
// HF_DrawTextAnchorH2 @0x55188, whose CTT escape arm (@0x55cb0..0x55ce8)
// applies $ -> RGB565 0xc142 (#c62810), { -> RGB565 0xd406 (#d68231), and
// & -> RGB565 0xffff (#ffffff).
test('S09-02: special-item detail and purchase confirmations paint scripted CTT warning colours', () => {
  assert.equal(u32(0x6b610), 0xe3a01006, 'NetMenu_drawCash states 31/32 @0x6b610 -> T_CASH[6]');
  assert.equal(u32(0x6b698), 0xebfffe27, 'NetMenu_drawCash @0x6b698 -> bl NetMenu_drawTwoSel @0x6af3c');
  assert.equal(u32(0x6b6b8), 0xe3a00007, 'NetMenu_drawCash state 33 @0x6b6b8 -> bank 7');
  assert.equal(u32(0x6b6bc), 0xe1a01000, 'NetMenu_drawCash state 33 @0x6b6bc -> entry 7');
  assert.equal(u32(0x6b73c), 0xe3a01008, 'NetMenu_drawCash state 34 @0x6b73c -> T_CASH[8]');
  assert.equal(u32(0x6b038), 0xebffa852, 'NetMenu_drawTwoSel @0x6b038 -> bl HF_DrawTextAnchorH2 @0x55188');
  assert.equal(u32(0x55cb0), 0xebfff370, 'HF_DrawTextAnchorH2 @0x55cb0 -> bl HF_GetColorBy @0x52a78');

  const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', import.meta.url), 'utf8'));
  const font = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
  const fills = [];
  const recCtx = {
    ...drawCtx,
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, color: String(this.fillStyle) });
    },
  };
  let now = 100000;
  const adapter = createRoP2TitleAdapter({
    ctx: recCtx,
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    assets: () => ({ ...hostAssets, font }),
    session: {
      titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {},
      saveItemState: () => ({ itemSlots: [], collSwitch: 0 }),
      titlePurchaseItem: () => true,
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') { now += 50; adapter.tick(50); }
  const o = ROP2_MAIN_MENU_ROWS[4].origin;
  for (let k = 0; k < 3 && adapter.status().phase === 'menu'; k += 1) {
    adapter.handlePointer(o.x, o.y);
    if (adapter.status().phase === 'menu') { now += 50; adapter.tick(50); }
  }
  assert.equal(adapter.status().cash.screen, 'shop');

  const bodyColorCounts = () => {
    const counts = {};
    for (const f of fills) {
      if (f.w === 1 && f.h === 1 && f.y >= 180 && f.y < 300) {
        counts[f.color] = (counts[f.color] ?? 0) + 1;
      }
    }
    return counts;
  };

  // State 31 (item 0 detail, T_CASH[6]): red 0xc142 (#c62810), white 0xffff, orange 0xd406 (#d68231)
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.screen, 'detail');
  fills.length = 0;
  adapter.paint();
  assert.deepEqual(bodyColorCounts(), { '#c62810': 415, '#ffffff': 933, '#d68231': 353 },
    'state 31 detail paints red ($ -> 0xc142), white (&), and orange ({ -> 0xd406)');

  // State 32 (item 1 detail, T_CASH[6]) shares the identical coloured body
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.handleKey('down'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.plan().cashState, 32);
  fills.length = 0;
  adapter.paint();
  assert.deepEqual(bodyColorCounts(), { '#c62810': 415, '#ffffff': 933, '#d68231': 353 },
    'state 32 detail paints identical warning colours');

  // State 33 (confirmA, T_CASH[7]): orange 0xd406 (#d68231) on 실제 현금 500원, then white
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
  assert.equal(adapter.status().cash.screen, 'confirmA');
  fills.length = 0;
  adapter.paint();
  assert.deepEqual(bodyColorCounts(), { '#d68231': 234, '#ffffff': 1573 },
    'state 33 confirmation highlights 실제 현금 500원 in orange 0xd406');

  // State 34 (confirmB, T_CASH[8]): orange 0xd406 (#d68231) across all 3 soft-wrapped lines
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
  assert.equal(adapter.status().cash.screen, 'confirmB');
  fills.length = 0;
  adapter.paint();
  assert.deepEqual(bodyColorCounts(), { '#d68231': 1504 },
    'state 34 confirmation carries orange 0xd406 across all wrapped warning lines');
});
