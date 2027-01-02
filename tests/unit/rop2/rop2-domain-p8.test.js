// Consolidated unit suite (3 source files): tests/unit/rop2/rop2-domain-p8.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd } from '../../../src/platform/classic/profile.js';
import { ROP2_PACK, ROP3_PACK } from '../../../src/game/registry.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { FAIL_SWITCH, SUC_SWITCH, validateCreateCtx } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { CONDITION_WIDTHS_ROP2, FUNCTION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import { decodeRoP2Function as __imp_0_decodeRoP2Function, loadRoP2Scenario, walkSceneFunctions } from '../../../src/packs/rop2/domain/scenario.js';
import { getSwitchNpcRow, setSwitchNpcRow } from '../../../src/packs/rop2/domain/state.js';
import { assertRouteWidths, ROP2_FUNCTION_ROUTES, Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { getMaxFrame, parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../../../src/packs/rop2/presentation/render/text.js';
import { describeRoP2CashConfirmDraw, describeRoP2CashDetailDraw, describeRoP2CashOfflineDraw, describeRoP2CashShopDraw, describeRoP2NetConnectingDraw, ROP2_CASH_OFFLINE, ROP2_MAIN_MENU_ROWS } from '../../../src/packs/rop2/presentation/render/title.js';
import { disassemblyOutputs, loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop2-title-network.test.js ---
await __suiteDescribe("rop2-title-network", async () => {
/** Pack-2 secondary-menu surface fixes, group 4 (title network):
 *  F-07 the cash chain 30 -> 31/32 -> 33 -> 34 -> 35, TST-03 the ranking
 *  connection step 0 -> 2 -> 1. Each behavior test FAILS on the pre-fix
 *  port (which jumps shop -> offline and consent -> retry with no
 *  intermediate screens).
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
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
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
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
  const sprites = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', __TESTS_URL), 'utf8'));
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

  const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', __TESTS_URL), 'utf8'));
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
      if (f.h === 1 && f.w >= 1 && f.w <= 16 && f.y >= 180 && f.y < 300) {
        counts[f.color] = (counts[f.color] ?? 0) + f.w;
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
});

// --- tests/rop2-vm.test.js ---
await __suiteDescribe("rop2-vm", async () => {
/** GAME-PACK 2 (RoP2) VM tests: the `ff` condition interpreter + 78-op dispatch.
 *
 * Proves the pack-scoped RoP2 execution layer WITHOUT touching game 1 (RoP1's
 * vm.js/state.js/script.js stay byte-identical):
 *  - the corrected condition widths (funcwidths[2]->6, [4]->1) let a SINGLE
 *    RoP2 parser walk the whole native corpus to exact EOF: 1912/1912 condition
 *    chunks (`src/game/rop2/cond.js`) and 2595/2595 function chunks (the
 *    native doInterpreteScript byte model, `decodeRoP2FunctionBytes`, on the
 *    ONE global width table — no per-chunk exemption).
 *  - the 78-opcode route table is complete (every op routed, widths match the
 *    geometry, the divergent ops cite their native @0x3e9c0 case addresses).
 *  - the condition interpreter (predicate codes, ff func-ref/skip model) and
 *    the action dispatch DRIVEN OVER REAL SCENE-0 DATA: game 2's opening entry
 *    event (SCR_M_00 C0 -> fn0) drains through the VM to first-room idle
 *    (map 0, 14 event zones registered by C0, the native opening textbox
 *    published), and a first-room investigation dispatches its event and drains.
 * No invented scenes; everything is the analysed RoP2 corpus.
 */


const root = new URL('..', __TESTS_URL);
const primary = fileURLToPath(new URL('public/assets2/maps.json', root));
const fallback = fileURLToPath(new URL('.analysis/rop2/assets/maps.json', root));
const mapsFile = [primary, fallback].find((p) => fs.existsSync(p));

function loadCorpus() {
  if (!mapsFile) return null;
  return JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
}
function loadManifest() {
  for (const p of ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']) {
    const abs = fileURLToPath(new URL(p, root));
    if (fs.existsSync(abs)) return JSON.parse(fs.readFileSync(abs, 'utf8'));
  }
  return null;
}
const hex = (s) => Uint8Array.from(Buffer.from(s, 'hex'));

const LAYOUT = { bankBytes: 4, maxId: 31 };

function buildImageDimensions() {
  const dims = new Map();
  const manifest = loadManifest();
  if (manifest) {
    const byId = new Map(manifest.images.map((im) => [im.id, im]));
    for (const r of manifest.records) {
      const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
      if (!m) continue;
      const first = (r.imageIds || [])[0];
      if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
    }
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

/** Real RoP2 scenario, keyed by unique scene id (each scene's banks + room link). */
function buildSessionMaps(json) {
  const scenario = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return { scenario, maps };
}

function freshSession(maps) {
  return new Rop2GameSession({
    maps, sprites: [], imageDimensions: buildImageDimensions(), gamePack: ROP2_PACK, clearCount: 0,
  });
}

function driveToIdle(session, limit = 2000) {
  let n = 0;
  while (session.busy) {
    if (n++ > limit) throw new Error(`drive stall: wait=${session.wait} map=${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
  return session.snapshot();
}

test('rop2 funcwidths fix: cond code 2 = 6 (defaultSwTriple), code 4 = 1 (haveItem)', () => {
  assert.equal(CONDITION_WIDTHS_ROP2.length, 16);
  assert.equal(CONDITION_WIDTHS_ROP2[2], 6);
  assert.equal(CONDITION_WIDTHS_ROP2[4], 1);
  assert.ok(CONDITION_WIDTHS_ROP2.every((w) => Number.isInteger(w) && w >= 0));
});

test('rop2 route table: all 78 opcodes routed, widths match the geometry', () => {
  assert.equal(ROP2_FUNCTION_ROUTES.length, 78);
  assert.equal(assertRouteWidths(FUNCTION_WIDTHS_ROP2), true);
  // Divergent handlers cite their native @0x3e9c0 case-body addresses.
  assert.equal(ROP2_FUNCTION_ROUTES[15].addr, 0x3ed9c); // GAMEOVER + setSwitchEndOn
  assert.equal(ROP2_FUNCTION_ROUTES[70].addr, 0x3eb9c); // END-UNLOCK (setSwitch subtype)
  assert.equal(ROP2_FUNCTION_ROUTES[10].route, 'reuse'); // script-frame latch (not the transition)
  // G1: op46 @0x3f084 is the scene transition (`_mapToLoad` store).
  assert.equal(ROP2_FUNCTION_ROUTES[46].addr, 0x3f084);
  assert.equal(ROP2_FUNCTION_ROUTES[46].route, 'new');
  assert.equal(ROP2_FUNCTION_ROUTES[63].addr, 0x3ebc8); // the real Map_setUdada
  // every route has a callee + a disposition
  for (const r of ROP2_FUNCTION_ROUTES) {
    assert.equal(typeof r.callee, 'string');
    assert.equal(typeof r.addr, 'number');
    assert.ok(['reuse', 'new', 'deferred-P2'].includes(r.route), `route disposition: ${r.route}`);
  }
});

test('rop2 condition corpus: 1912 condition chunks parse to exact EOF', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario } = buildSessionMaps(json);
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.count;
    for (const chunk of scene.conditions.chunks) {
      total += 1;
      try {
        const nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
        // exact EOF: the parser consumed the whole chunk (no throw + nodes cover
        // the byte stream; empty chunks legitimately yield []).
        assert.ok(Array.isArray(nodes));
        exact += 1;
      } catch (error) {
        failures.push({ sceneId: scene.sceneId, chunkId: chunk.id, message: error.message });
      }
    }
  }
  assert.equal(total, 1912, 'RoP2 condition chunk count');
  assert.equal(exact, 1912, 'all RoP2 condition chunks parse exact-EOF under the ff/signed model');
  assert.deepEqual(failures, [], 'no condition parse failures');
});

test('rop2 function corpus: 2595/2595 chunks exact-EOF on the one global table', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario } = buildSessionMaps(json);
  let total = 0;
  let exact = 0;
  let failures = 0;
  for (const id of scenario.byScene.keys()) {
    const walk = walkSceneFunctions(scenario, id);
    total += walk.total;
    exact += walk.exact;
    failures += walk.failures.length;
  }
  assert.equal(total, 2595);
  assert.equal(exact, 2595, 'every function chunk walks to exact EOF (global widths; 90:53 needs no exemption)');
  assert.equal(failures, 0);
});

test('rop2 interpreter: entry condition C0 gates the opening via the branch model', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario } = buildSessionMaps(json);
  const scene = scenario.byScene.get(0);
  const c0 = scene.conditions.chunks[0];
  const nodes = parseRoP2ConditionChunk(hex(c0.hex), scene.functions.count, { mapId: 0, chunkId: 0 }, ROP2_GEOMETRY);
  // A 5-alternative branch table (the new-cycle / chapter gates) followed by
  // fgi / doorWH / event-zone setup commands.
  const branch = nodes.find((n) => n.kind === 'branch');
  assert.ok(branch && branch.branches.length === 5, 'C0 opens with a 5-alternative branch table');
  // The last alternative is an unconditional function reference (fresh-game
  // default = the opening fn0).
  const lastAlt = branch.branches[branch.branches.length - 1];
  assert.equal(lastAlt.length, 1);
  assert.equal(lastAlt[0].kind, 'func');
  assert.equal(lastAlt[0].id, 0, 'fresh-game default queues fn0');
  assert.ok(nodes.some((n) => n.kind === 'cond' && n.code === 15), 'C0 registers event zones (code 15)');
});

test('rop2 VM: game 2 opening drains through the interpreter to first-room idle', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.loadMap(0);
  // fn0 = op53 (screen effect) + op21 — op21 is the CONDITION-CHUNK PARK
  // (@0x3ec78 `Token_get(1)` into +0xe, return 0), NOT show-text: after load it
  // holds a `yield` and latches pendingEventDispatch = 19 (the condition chunk
  // it hands to checkAndDoEvent(-1,·) from postDrain).
  assert.equal(session.wait, 'yield', 'op21 parks the interpreter (yield), not a textbox');
  assert.equal(session.pendingEventDispatch, 19, 'op21 latches its operand as the dispatched chunk id');
  const snap = driveToIdle(session);
  assert.equal(snap.wait, null, 'opening drains to room idle (not busy)');
  assert.equal(snap.mapId, 0, 'first playable room is map 0');
  const effectTypes = session.effects.map((e) => e.type);
  assert.ok(effectTypes.includes('mapEnter'), 'VM emitted the map-entry effect');
  assert.ok(effectTypes.includes('eventDispatch'), 'op21 emitted the park-and-dispatch effect');
  assert.ok(effectTypes.includes('textbox'), 'the dispatched chunk chain shows text via a 37-45 text op');
  assert.ok(effectTypes.includes('screenEffect'), 'VM drove op53 (opening screen effect)');
  assert.equal(session.game.zones.length, 14, 'C0 registered the room event zones via the condition interpreter');
});

test('rop2 VM: a first-room investigation dispatches its event and drains', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.loadMap(0);
  driveToIdle(session);
  assert.equal(session.wait, null, 'idle before investigating');
  // Scene 0 sprite event 3 -> C3 -> fn4 (camera/move/text ops).
  const dispatched = session.inspect(3);
  assert.equal(dispatched, true, 'inspect(3) dispatched the event through the VM');
  const result = driveToIdle(session);
  assert.equal(result.wait, null, 'the investigation drained back to idle');
  const after = session.effects.slice();
  const types = after.map((e) => e.type);
  // The event ran real RoP2 opcodes (op2/3 movePos, op10 store, op43 text, op4 zoom).
  assert.ok(types.includes('movePos') || types.includes('textbox') || types.includes('zoom'),
    'the investigation executed its function through the 78-op dispatch');
});

test('rop2 VM: divergent op handlers behave per native disasm (op70/op15/op16/op71)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 0;
  const call = (opcode, operands) => {
    const entry = { id: 0, pc: 0, instructions: [] };
    const ret = session.execute(entry, { opcode, operands: Uint8Array.from(operands), offset: 0 });
    return { ret, pc: entry.pc };
  };
  // op70 END-UNLOCK: sets the 4-byte profile bank, emits profileSave + quicksave.
  let r = call(70, [25]);
  // [vm-parity] op70 → EventMgr_onFunctions @0x3eb9c `bl setSwitch; mov r0,#0`:
  // it ALWAYS yields (the QuikSave frame swap), it never continues.
  assert.equal(r.ret, 0, 'op70 yields (@0x3eba4 mov r0,#0)');
  assert.equal(session.wait, 'yield');
  assert.equal(getSwitchEnd(session.profile, 25, LAYOUT), 1, 'op70 unlocks ending 25');
  assert.equal(session.game.clearCount, 1, 'ending 25 (true ending) sets clearCnt=1');
  assert.ok(session.effects.some((e) => e.type === 'quicksavePrompt'), 'op70 raises the QuikSave prompt');
  // op15 GAMEOVER: id = arg % 100, unlocks, requests gameover, never auto-succeeds.
  r = call(15, [3]);
  assert.equal(r.ret, 0, 'op15 yields (gameover wait)');
  assert.equal(session.wait, 'gameover');
  assert.equal(session.pendingRequest.type, 'gameover');
  assert.equal(session.pendingRequest.id, 3, 'gameover keeps only arg%100 as the ending id');
  assert.equal(getSwitchEnd(session.profile, 3, LAYOUT), 1, 'op15 unlocks its ending');
  // op16 HERO CHAR, op71 EVENT switch [u16][s8].
  r = call(16, [2]);
  assert.equal(r.ret, 1);
  assert.equal(session.game.heroChar, 2);
  r = call(71, [1, 0, 1]); // event id 1 = set (LSB-first bank: byte0 bit1)
  assert.equal(r.ret, 1);
  assert.equal(session.game.eventBytes[0] & 0x02, 0x02, 'op71 set the event bit');
  // op77 situ / op76 select switches write their pack banks.
  r = call(76, [9, 2]);
  assert.equal(r.ret, 1);
});

test('rop2 VM: an out-of-table opcode takes the NATIVE default arm (zero-width epilogue yield), never a halt', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 0;
  // [vm-parity] EventMgr_onFunctions @0x3e9e4 `cmp r0,#0x4d; addls pc,pc,r0,
  // lsl #2` → @0x3e9ec `b #0x3eb4c`: no operand, the skip-byte epilogue (0
  // unless skipping), tickMovie's `cmp r3,#0x4a` not-busy arm → next frame.
  const entry = { id: 0, pc: 0, instructions: [] };
  assert.equal(session.execute(entry, { opcode: 78, operands: new Uint8Array(0), offset: 0 }), 0);
  assert.equal(session.wait, 'yield', 'op78: a one-frame park, not a halt');
  assert.equal(session.error, null);
  assert.ok(session.effects.some((e) => e.type === 'unknownOpcode' && e.opcode === 78), 'the default arm is journalled');
  session.wait = null;
  session.skipping = true;
  assert.equal(session.execute(entry, { opcode: 200, operands: new Uint8Array(0), offset: 0 }), 1, 'skipping: the epilogue continues');
  session.skipping = false;
  // doInterpreteScript @0x3f190: `ff xx yy` with yy != 0 never reaches
  // onFunctions (continue); `ff xx 00` calls onFunctions(-1) → default arm.
  assert.equal(session.execute(entry, { opcode: 0xff, operands: Uint8Array.from([1, 2]), offset: 0 }), 1, 'ff xx yy (yy!=0): skip marker');
  assert.equal(session.execute(entry, { opcode: 0xff, operands: Uint8Array.from([1, 0]), offset: 0 }), 0, 'ff xx 00: onFunctions(-1) default arm');
  assert.equal(session.wait, 'yield');
  assert.equal(session.error, null);
});

// ---- gap-closure regression tests (C1/C2/C3/C4/C6/G2) ----

const { getSwitchSelect, setSwitchSelect, getSwitchSitu, setSwitchSitu, getSwitchListUpChar, getSwitchPassChar, setSwitchPassChar, getSwitchProfile } = await import("../../../src/packs/rop2/domain/state.js");
const { getSwitchEvent, getSwitchChar, getSwitchKeyword } = await import("../../../src/platform/classic/state.js");
const { FUNCTION_WIDTH_VARIANTS_ROP2, rop2GeometryFor } = await import("../../../src/packs/rop2/domain/opcode.js");
const { decodeRoP2Function } = await import("../../../src/packs/rop2/domain/scenario.js");

test('C4: op77 setSwitchSitu executes (bit-packed @0x41b8c), clears on v!=1', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 19; // real op77 site: 19/F0@102 op77[..] (the route-miner halt)
  const call = (opcode, operands) => session.execute({ id: 0, pc: 0, instructions: [] },
    { opcode, operands: Uint8Array.from(operands), offset: 0 });
  // [vm-parity] op77 @0x3eb64-0x3eb84: `bl GameData_setSwitchSitu; mov r0,#0`
  // — it routes (no unsupported halt) and YIELDS one frame.
  assert.equal(call(77, [2, 1]), 0, 'op77 routes and yields (@0x3eb84 mov r0,#0)');
  assert.equal(getSwitchSitu(session.game, 2), 1);
  assert.equal(session.game.situBytes.length, 1, 'bit-packed bank: id 2 lives in byte 0');
  call(77, [3, 1]);
  assert.equal(getSwitchSitu(session.game, 3), 1);
  call(77, [3, 0]);
  assert.equal(getSwitchSitu(session.game, 3), 0, 'value 0 clears the bit (@0x41bbc bic)');
  call(77, [2, 2]);
  assert.equal(getSwitchSitu(session.game, 2), 0, 'value != 1 clears (native cmp #1 gate)');
});

test('C1: op65/op64 keep the trailing select ids; confirm writes selectSwitchEq (bit-packed @0x406f8)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario, maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 8;
  // Real corpus instruction: 8/F5@64 op65[15,19,20,21,14,15] — scene 8 C15 gates
  // (14,15) on these ids; choice 0 must satisfy selectSwitchEq(14), choice 1 (15).
  const scene8 = scenario.byScene.get(8);
  const f5 = scene8.functions.chunks.find((c) => c.id === 5);
  const ins = decodeRoP2Function(f5.hex, { mapId: 8, chunkId: 5 })
    .find((i) => i.opcode === 65 && [...i.operands].join(',') === '15,19,20,21,14,15');
  assert.ok(ins, '8/F5 op65[15,19,20,21,14,15] present in the corpus');
  const entry = { id: 5, pc: 0, instructions: [ins] };
  assert.equal(session.execute(entry, ins), 0, 'op65 yields for the host');
  assert.equal(session.wait, 'select');
  assert.equal(session.select.options.length, 2, 'op65 builds 2 bars (EventMgr_setSelect @0x3c6b8 r6=2)');
  assert.deepEqual(session.select.selectIds, [14, 15]);
  session.respondSelect(0);
  assert.equal(session.error, null);
  assert.equal(getSwitchSelect(session.game, 14), 1, 'choice 0 writes setSelectSwitch(14, 1) @0x3d3d4');
  assert.equal(getSwitchSelect(session.game, 15), 0, 'the other option stays cleared');
  assert.equal(session.game.selectBytes.length, 2, 'bit-packed: ids 14/15 live in bytes 1..2');
});

test('C1: op64 builds 3 bars + 3 trailing ids; evaluateCondition(7) reads the bit bank', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario, maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 67;
  const scene67 = scenario.byScene.get(67);
  const f17 = scene67.functions.chunks.find((c) => c.id === 17);
  const ins = decodeRoP2Function(f17.hex, { mapId: 67, chunkId: 17 })
    .find((i) => i.opcode === 64);
  assert.ok(ins, '67/F17 op64 present');
  const entry = { id: 17, pc: 0, instructions: [ins] };
  session.execute(entry, ins);
  assert.equal(session.select.options.length, 3, 'op64 builds 3 bars (r6=3)');
  assert.deepEqual(session.select.selectIds, [35, 36, 37]);
  assert.equal(session.evaluateCondition({ code: 7, operands: Uint8Array.from([35]), offset: 0 }, 12), false);
  session.respondSelect(1);
  assert.equal(session.evaluateCondition({ code: 7, operands: Uint8Array.from([35]), offset: 0 }, 12), false);
  assert.equal(session.evaluateCondition({ code: 7, operands: Uint8Array.from([36]), offset: 0 }, 12), true);
  // op76 clears (death-tail 67/F16: op76[35,0]/[36,0]/[37,0])
  session.execute(entry, { opcode: 76, operands: Uint8Array.from([36, 0]), offset: 0 });
  assert.equal(session.evaluateCondition({ code: 7, operands: Uint8Array.from([36]), offset: 0 }, 12), false);
});

test('op65 operand fact (scene 0): funcs 2/24/21 decode to the full 6 operands with trailing select ids', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario } = buildSessionMaps(json);
  const scene0 = scenario.byScene.get(0);
  const want = new Map([
    [2, [0, 9, 10, 11, 4, 5]],
    [24, [0, 118, 10, 11, 2, 3]],
    [21, [0, 72, 10, 11, 6, 7]],
  ]);
  for (const [funcId, expected] of want) {
    const chunk = scene0.functions.chunks.find((c) => c.id === funcId);
    const ins = decodeRoP2Function(chunk.hex, { mapId: 0, chunkId: funcId })
      .find((i) => i.opcode === 65);
    assert.ok(ins, `0/F${funcId} carries op65`);
    assert.equal(ins.operands.length, 6, `0/F${funcId} op65 has 6 operands (FUNCTION_WIDTHS_ROP2[65]=6)`);
    assert.deepEqual([...ins.operands], expected, `0/F${funcId} op65 operand bytes`);
    assert.deepEqual([...ins.operands].slice(4), expected.slice(4), `0/F${funcId} trailing select ids`);
  }
});

test('disassemblyOutputs returns the VM-ready row object (item 10 = row id 0, the falsy trap)', (t) => {
  const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
    .map((p) => fileURLToPath(new URL(p, root)))
    .find((p) => fs.existsSync(p));
  if (!contentFile) return t.skip('RoP2 content.json not staged');
  const content = loadRoP2Content(JSON.parse(fs.readFileSync(contentFile, 'utf8')));
  const dis = disassemblyOutputs(content, 10);
  assert.ok(dis && typeof dis.row === 'object', 'row is an object, never the bare numeric id');
  assert.deepEqual(dis.row, { id: 0, parentItem: 10, outputs: [11], itemDisAsm: 0 });
  assert.deepEqual(dis.outputs, [11]);
  assert.equal(disassemblyOutputs(content, 9999), null, 'unknown item has no row');
  const { maps } = buildSessionMaps(loadCorpus());
  const session = freshSession(maps);
  session.game.itemSlots = [10];
  session.disassembleSlot(0, dis.row);
  assert.deepEqual(session.game.itemSlots, [11], 'row 0 disassembles 10 -> 11 through the session');
  assert.equal(session.game.useData[0], 11, 'the output arms the item cursor type');
});

test('C3: op42 carries the text id at operands[1] (116/F0@201 op42[3,24,50] → 24, not 50)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { scenario, maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 116;
  const scene = scenario.byScene.get(116);
  const f0 = scene.functions.chunks.find((c) => c.id === 0);
  const ins = decodeRoP2Function(f0.hex, { mapId: 116, chunkId: 0 })
    .find((i) => i.opcode === 42 && [...i.operands].join(',') === '3,24,50');
  assert.ok(ins, '116/F0@201 op42[3,24,50] present');
  // op42 IS the show-and-park now (@0x3e588 `setTextBox(op[1], s8(op[0])+5)` →
  // id 24, mode 3+5=8): it reads the text from the SAME scene bank and never
  // halts on the trailing missing id 50 (a show op no longer needs a following
  // op21 — op21 is the condition-chunk park, one opcode, one yield).
  const ret = session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  assert.equal(ret, 0, 'a text op parks on the dialogue wait');
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 24, 'text id slot per @0x3e598 (setTextBox(op[1], s8(op[0])+5))');
  assert.equal(session.dialogue.mode, 8);
  assert.ok(session.dialogue.rawText.length > 0, 'non-empty text, no unknown-string halt');
  assert.equal(session.error, null);
  // op21 is the CONDITION-CHUNK PARK (@0x3ec78): a yield + latch, NOT a textbox.
  session.advanceDialogue();
  const op21 = { opcode: 21, operands: Uint8Array.from([0]), offset: 204 };
  assert.equal(session.execute({ id: 0, pc: 0, instructions: [op21] }, op21), 0, 'op21 returns 0 (yield)');
  assert.equal(session.wait, 'yield', 'op21 yields (park), does not publish a textbox');
  assert.equal(session.pendingEventDispatch, 0, 'op21 latches its operand as the dispatched chunk id');
});

test('C3: gallery entry scenes 116/120/149 drain through the VM (were ENTRY-HALT unknown string 50)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  for (const sceneId of [116, 120, 149]) {
    const session = freshSession(maps);
    session.loadMap(0);
    session.tick(); // resolve op21's entry park (a cond-chunk dispatch, not a dialogue)
    // The faithful op54 camera-state ramps add 10/21-frame blocking spans to
    // the opening, and op10's native tickMovie case-10 delay (@0x3df9c) holds
    // its full frame count (the drain is ~615 steps); retain a guard, but do
    // not truncate map 0 at its title.
    for (let n = 0; session.busy && n < 3000; n++) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick();
    }
    assert.equal(session.error, null, `map 0 drains before scene ${sceneId}`);
    session.loadMap(sceneId);
    for (let n = 0; session.busy && n < 3000; n++) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else if (session.wait === 'gameover') break;
      else if (session.wait === 'minigame') { session.resolveMinigame({ id: session.pendingRequest.slot, outcome: 'success' }); }
      else session.tick();
    }
    assert.equal(session.error, null, `scene ${sceneId} entry no longer halts on unknown string 50`);
  }
});

test('C2/C5: op20 slot verdicts set the SUC/FAIL event bits (MiniGame_ExitMiniGame @0x67ee8 tables)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 89;
  // 89/F4@67 op20[9,255]: slot 9 → SUC 63 / FAIL 64 (@0x8642c/0x86438)
  const ins = { opcode: 20, operands: Uint8Array.from([9, 255]), offset: 67 };
  session.execute({ id: 4, pc: 0, instructions: [ins] }, ins);
  assert.equal(session.wait, 'yield', 'op20 @0x3ec94 parks on its parse frame');
  session.tick(0);
  assert.equal(session.wait, 'minigame');
  session.resolveMinigame({ id: 9, outcome: 'failure' });
  assert.equal(getSwitchEvent(session.game, 64), 1, 'FAIL_SWITCH[9]=64 set (ending-18 gate)');
  assert.equal(session.mapId, 89, 'origin room re-enters through its entry');
  session.mapId = 41;
  const ins4 = { opcode: 20, operands: Uint8Array.from([4, 255]), offset: 93 };
  session.execute({ id: 12, pc: 0, instructions: [ins4] }, ins4);
  assert.equal(session.wait, 'yield', 'op20 @0x3ec94 parks on its parse frame');
  session.tick(0);
  session.resolveMinigame({ id: 4, outcome: 'failure' });
  assert.equal(getSwitchEvent(session.game, 56), 1, 'FAIL_SWITCH[4]=56 set (ending-9 gate)');
});

test('C2: equipping arms the ITEM cursor (Cursor_setItemCursor @0x30280: mode byte +0x12 := 1, type -> +0x16, slot -> +0x18/_useData)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 89;
  // 89 inserts item 104 via op31 (89/F12@0) — raw s8 type, RoP2 convention.
  // The corrected VM ALSO pops the acquisition popup (EventMgr_increaseItem
  // @0x3b00c: stopSkip + setEvtPopup(0,0,itemId) + sfx + BLOCK) — the equip
  // can only happen after the player dismisses it (closeEvtPopup @0x39780).
  const give = { opcode: 31, operands: Uint8Array.from([104]), offset: 0 };
  session.execute({ id: 12, pc: 0, instructions: [give] }, give);
  assert.deepEqual(session.game.itemSlots, [104], 'op31 stores the raw s8 type (no %100)');
  assert.equal(session.wait, 'popup', 'op31 produces the native wait');
  assert.equal(session.popup.type, 0, 'type 0 = item acquisition');
  assert.equal(session.popup.itemId, 104, 'param = s8 item id');
  session.dismissPopup();
  assert.equal(session.wait, 'yield', 'dismiss parks on yield (EventMgr_closeEvtPopup @0x39780 defers interpreter)');
  session.tick(50); // next event frame resumes the interpreter
  session.selectUseSlot(0);
  assert.equal(session.game.cursorType, 1, 'equip → cursor MODE byte armed with the constant 1, not the item type');
  assert.deepEqual([...session.game.useData], [104, 0, -1], 'the armed item type/slot live in _useData (+0/+1)');
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([104]), offset: 0 }, 3), false,
    'cond 1 (cursorTypeEq) compares the MODE byte {0,1,2}: 104 never matches (old alias removed)');
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), true,
    'cond 1(1) — the armed-but-wrong-item refusal arm (all 852 corpus sites use operand 1) now FIRES');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), true,
    'cond 11 (useItemEq): armed gate + _useData[0] match — "the player is using item 104"');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([0]), offset: 0 }, 3), false,
    'cond 11(0) must not leak to another item type');
  // op30 removes by raw type, then Cursor_setItemCursor(-1,0) @0x3b078 DISARMS
  // (mode byte +0x12 -> 0) and GameData_initUseData resets the tuple.
  const remove = { opcode: 30, operands: Uint8Array.from([104]), offset: 0 };
  session.execute({ id: 12, pc: 0, instructions: [remove] }, remove);
  assert.deepEqual(session.game.itemSlots, []);
  assert.equal(session.game.cursorType, 0, 'op30 clears the cursor mode byte — nothing stays armed');
  assert.deepEqual([...session.game.useData], [-1, -1, -1], 'op30 re-inits _useData');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([104]), offset: 0 }, 3), false,
    'the consumed item can no longer fire a "using item N" arm');
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 3), false,
    'cond 1(1) closes again once nothing is armed');
});

test('C6: SCR_M_90 func#53 decodes with the NATIVE 4-byte op33 and ends op15[19]+ret at 118', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  // [vm-parity] EventMgr_setObjScript @0x3ae40-0x3ae54 `mov r2,#4; bl
  // Token_get`: op33 has ONE width. The old per-chunk {33:1} exemption (a
  // relic of the width-3 op55 parse) dropped dialogue 134 and invented
  // op14/op6/op1 from operand bytes (docs/rop2-scene90-decode-direct-audit).
  assert.deepEqual(FUNCTION_WIDTH_VARIANTS_ROP2, {}, 'no per-chunk exemption');
  assert.equal(rop2GeometryFor(90, 53).functionWidths[33], 4, '90:53 reads op33 with the global width');
  const { scenario } = buildSessionMaps(json);
  const chunk = scenario.byScene.get(90).functions.chunks.find((c) => c.id === 53);
  const ins = decodeRoP2Function(chunk.hex, { mapId: 90, chunkId: 53 });
  assert.deepEqual(ins.filter((i) => i.offset >= 34 && i.offset <= 53).map((i) => [i.offset, i.opcode, [...i.operands]]), [
    [34, 33, [3, 14, 1, 0]], [39, 10, [2]], [41, 43, [4, 134]], [44, 66, [6]],
    [46, 55, [5, 1]], [49, 67, [21]], [51, 10, [2]], [53, 55, [5, 1]],
  ], 'the native token run of the formerly exempted span');
  const go = ins.filter((i) => i.opcode === 15);
  assert.equal(go.length, 1, 'exactly one gameover in the recovered chunk');
  assert.equal(go[0].operands[0], 19, 'op15[19] — ending 19');
  assert.equal(go[0].offset, 118, 'the recovered site: op15[19] @118 (suffix 0f 13 18)');
  const last = ins[ins.length - 1];
  assert.equal(last.opcode, 24, 'chunk ends on op24 (ret)');
  assert.equal(last.offset, 120, 'op24 at 120 → 121 bytes = exact EOF');
  // The VM itself walks it too (scene-keyed map ids, as boot/harness wire them):
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const session = freshSession(maps);
  const decoded = session.decodeFunction(session.mapsById.get(90), 53);
  assert.ok(!session.error, 'VM decode of 90/53 succeeds on the global geometry');
  assert.equal(decoded[decoded.length - 1].opcode, 24);
  assert.deepEqual([...decoded.find((i) => i.offset === 34).operands], [3, 14, 1, 0], 'the VM decode agrees');
});

test('G2: hasEnding/exportProfile accept the 4-byte bank (RoP1 3-byte default would throw)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 0;
  session.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 70, operands: Uint8Array.from([29]), offset: 0 });
  assert.equal(session.hasEnding(29), true);
  // Phantom ids 30/31 are outside the native id space (getOpenEndCnt
  // @0x40234 loops exactly 0..29): hasEnding fails closed on them.
  // Move-back-means line: if hasEnding(30) ever returns false again, the
  // phantom ids are back — fix src/game/registry.js (maxId 29), not this
  // assertion.
  assert.throws(() => session.hasEnding(30), /0\.\.29/);
  const out = session.exportProfile();
  assert.equal(out.endings.length, 4, 'pack-scoped 4-byte bank exports cleanly');
  assert.equal((out.endings[3] >> 5) & 1, 1);
});

// ---- G7: the corrected cond-6 model (cond6-determination.md, landed) ----

test('G7 cond-6 = item-use ACTOR byte (_useData+3 @0xa1613): not a room id', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  // Cold new game: _iCurPlayerIdx 0 (newGame @0x45974) and the loader
  // initUseData @0x42018 mirror puts the actor there too.
  session.mapId = 0;
  assert.equal(session.game.heroChar, 0, 'hero starts as char 0 (native newGame)');
  assert.equal(session.game.useDataChar, 0, '_useData+3 mirrors the hero on load');
  assert.equal(session.evaluateCondition({ code: 6, operands: Uint8Array.from([0]), offset: 0 }, 0), true,
    'cond 6 compares the ACTOR byte (operand 0 == actor 0)');
  assert.equal(session.evaluateCondition({ code: 6, operands: Uint8Array.from([1]), offset: 0 }, 0), false,
    'cond 6(1) is FALSE for actor 0 no matter which room is loaded');
  session.rop2RoomId = 1;
  assert.equal(session.evaluateCondition({ code: 6, operands: Uint8Array.from([1]), offset: 0 }, 0), false,
    'the old room-link model is GONE: roomId never satisfies cond 6');
});

test('G7 op22 setSwitchPassChar @0x40b90 arms the CharSelMenu roster (getCountEnableChar @0x40a20 mode 0)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 0;
  assert.deepEqual(session.charMenuRoster(), [], 'nothing roster-enabled before any op22');
  const call = (opcode, operands) => session.execute({ id: 0, pc: 0, instructions: [] },
    { opcode, operands: Uint8Array.from(operands), offset: 0 });
  call(22, [2]);
  call(22, [3]);
  call(22, [1]);
  assert.deepEqual(session.charMenuRoster(), [1, 2, 3],
    'roster = ids with a non-zero _switchPassCharIdx row, ascending (@0x40b18-@0x40b40)');
  // 2-bit MSB-first row (getSwitch @0x3fec0): id1 -> bits 5..4 of byte 0.
  assert.equal((session.game.passCharBytes[0] >> 4) & 3, 1, 'op22 writes value 1 (handler @0x3ec54 mov r1,#1)');
});

test('G7 charMenuSelect (CharSelMenu OK @0x2ffdc -> setUseChar @0x400d0) legality: armed item + roster', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 15;
  const call = (opcode, operands) => session.execute({ id: 0, pc: 0, instructions: [] },
    { opcode, operands: Uint8Array.from(operands), offset: 0 });
  call(22, [1]); call(22, [2]); call(22, [3]);
  assert.throws(() => session.charMenuSelect(2), /no item selected for use/,
    'the menu only opens from ItemPop_select case 1 @0x58910 (a selected item)');
  // Equip (ItemPop_select @0x5896c): useData arms + the actor re-homes on the hero.
  const give = { opcode: 32, operands: Uint8Array.from([26]), offset: 0 }; // crowbar/axe-type item
  session.execute({ id: 0, pc: 0, instructions: [give] }, give);
  session.game.itemSlots = [26];
  session.selectUseSlot(0);
  assert.equal(session.game.useDataChar, 0, 'equipping re-homes the actor on the hero (@0x5897c setUseChar(_iCurPlayerIdx))');
  assert.equal(session.game.cursorType, 1, 'the equip arms the cursor MODE byte with the constant 1');
  assert.equal(session.game.useData[0], 26, 'the armed item type lives in _useData+0');
  assert.throws(() => session.charMenuSelect(5), /not roster-enabled/,
    'an id no op22 wrote is not a menu row (getCountEnableChar mode 0)');
  const snap = session.charMenuSelect(2);
  assert.equal(session.game.useDataChar, 2, 'setUseChar: the item-use actor becomes char 2');
  assert.equal(session.game.cursorType, 1, 'ItemPop_setUseItemMode @0x5888c tail keeps the equipped item armed');
  assert.equal(session.game.useData[0], 26, 'and keeps _useData[0] on the equipped type');
  assert.equal(session.evaluateCondition({ code: 6, operands: Uint8Array.from([2]), offset: 0 }, 4), true,
    '15/C4-style gate cond6(2) now reads TRUE for the switched actor');
  assert.equal(session.evaluateCondition({ code: 1, operands: Uint8Array.from([1]), offset: 0 }, 4), true,
    'the cond-1 companion of that gate is the armed-mode check (cursorTypeEq(1)), not the item type');
  assert.equal(session.evaluateCondition({ code: 11, operands: Uint8Array.from([26]), offset: 0 }, 4), true,
    'cond 11(26): armed + _useData[0]==26 — the real 15/C4@-class "using item 26" arm');
  void snap;
  // Loader re-entry mirrors the actor back to the hero (initUseData @0x42018).
  session.loadMap(15);
  driveToIdle(session);
  assert.equal(session.game.useDataChar, session.game.heroChar,
    'every map load re-homes the actor on _iCurPlayerIdx');
});

test('G7 op16 setHeroChar @0x400e0 tail-mirrors the actor (b initUseChar @0x40090) — corridor char swaps', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 6;
  const ins = { opcode: 16, operands: Uint8Array.from([4]), offset: 8 };
  session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  assert.equal(session.game.heroChar, 4, 'op16 sets _iCurPlayerIdx');
  assert.equal(session.game.useDataChar, 4, 'and the tail call re-mirrors _useData+3');
  assert.equal(session.evaluateCondition({ code: 10, operands: Uint8Array.from([4]), offset: 0 }, 0), false,
    'cond 10 is triggerKindEq — the HERO is NOT its subject (old heroCharEq label gone); triggerType is the entry default 255 here');
  assert.equal(session.evaluateCondition({ code: 10, operands: Uint8Array.from([255]), offset: 0 }, 0), true,
    'cond 10(255) matches _eventManager+0 = 0xFF (checkAndDoEvent @0x3f950 entry kind)');
  assert.equal(session.evaluateCondition({ code: 6, operands: Uint8Array.from([4]), offset: 0 }, 0), true,
    'cond6(4) opens for the switched hero (scene-105-class gate) without any item');
});

test('G7 real corpus: scene 15 entry runs its own 15/F0 op22 beats -> roster [1,2,3]', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.loadMap(0);
  driveToIdle(session);
  session.loadMap(15);
  driveToIdle(session);
  assert.deepEqual(session.charMenuRoster(), [1, 2, 3],
    'the cold scene-15 entry armed chars 1/2/3 via its own 15/F0@56-60 op22[1],[2],[3]');
  assert.equal(session.game.useDataChar, session.game.heroChar, 'actor still mirrors the hero until a beat diverts it');
});

test('G7 op68/69 setSwitchChar @0x3ffd4 mirrors a written 1 into _switchListUpChar @0xa145c', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const session = freshSession(maps);
  session.mapId = 0;
  const call = (opcode, operands) => session.execute({ id: 0, pc: 0, instructions: [] },
    { opcode, operands: Uint8Array.from(operands), offset: 0 });
  call(69, [2, 1]);
  assert.equal(getSwitchChar(session.game, 2), 1, 'char-reg row 2 = 1 (in-game roster row, @0x40ab8 reads it)');
  assert.equal(getSwitchListUpChar(session.game, 2), 1, '@0x40008-@0x40028: a written 1 mirrors into the listUp bank');
  call(68, [2, 2]);
  assert.equal(getSwitchChar(session.game, 2), 2, 'op68 writes the char row value');
  assert.equal(getSwitchListUpChar(session.game, 2), 1, 'only value 1 mirrors (cmp r4,#1 @0x3fffc)');
});

/* ================= WAVE-1 VM CRITICAL PATH =================
 * Chapter clock (arm/decay/pause policy/persistence/expiry), cond-9,
 * acquisition popups + skip stop-points, the select countdown + timeout
 * branch, and the op20 mount seam against the frozen contract.
 * Everything cited to .analysis/rop2/spec-port/{timer,popups,select,minigame,
 * input}.md + _resolved-unknowns.md. */

function unitSession() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}
function cond(session, code, operands) {
  return session.evaluateCondition({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 }, 0);
}
function settle(session, limit = 9000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}
function bitOf(bytes, id) { return ((bytes[id >> 3] ?? 0) >> (id & 7)) & 1; }

test('timer op28 @0x3b124: arms the VM clock in ms; op28[0] before any arm is the G+0x44 no-op; after an arm it stops + disarms the alarms', () => {
  const s = unitSession();
  // op5/66/67 stay pure param1 stores; only op28 touches the clock.
  run(s, 5, [7]);
  assert.equal(s.game.param1, 7);
  assert.equal(s.game.timer2.limitMs, 0, 'op5 does NOT arm the chapter timer');
  // op28[10]: minutes*60000, elapsed 0, running (TimerOn tail TimerPause(0)).
  run(s, 28, [10]);
  assert.deepEqual({ ...s.game.timer2 }, {
    limitMs: 600000, elapsedMs: 0, paused: false, loaded: true, tickAlarmMinutes: -1, tickAlarmEventId: -1,
  });
  assert.deepEqual(s.game.timer, { minutes: 10, running: true }, 'compat mirror stays honest');
  assert.ok(s.effects.some((e) => e.type === 'timer' && e.running === true && e.limitMs === 600000), 'a timer effect IS emitted (the app.js drain case can finally fire)');
  // op29 @0x3ef08: writes BOTH alarm globals (s8), no other state change.
  run(s, 29, [8, 18]);
  assert.equal(s.game.timer2.tickAlarmMinutes, 8);
  assert.equal(s.game.timer2.tickAlarmEventId, 18);
  // Negative minutes (byte 200 -> s8 -56) <= 0 -> TimerOff (loaded -> real
  // off, both alarm bytes back to -1 per @0x43258/0x43260).
  run(s, 28, [200]);
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(s.game.timer2.loaded, false);
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
  // Fresh session (never armed): op28[0] is the G+0x44 early-return no-op —
  // native still stored the param byte (@0x3b0d8 strb before the branch), but
  // NOTHING touches the timer and no 'timer' effect is emitted.
  const t = unitSession();
  run(t, 28, [0]);
  assert.equal(t.game.timer2.loaded, false);
  assert.equal(t.game.timer2.limitMs, 0);
  assert.equal(t.effects.some((e) => e.type === 'timer'), false, 'no timer effect for the no-op');
});

test('timer cond-9 @0x3f218/@0x3f528: two-byte decode, timer-off false, DIRECTION mode0 = remain < N*60000, mode1 complement, no clamping', () => {
  const s = unitSession();
  run(s, 28, [10]); // 600000 ms
  const t = s.game.timer2;
  // Timer off -> false for EVERY minutes value (the 0x3f234 guard; the old
  // port returned `0 >= minutes` = TRUE for minutes <= 0).
  const off = unitSession();
  for (const m of [-1, 0, 1, 3, 8]) {
    assert.equal(cond(off, 9, [m & 0xff, 0]), false, `timer off, minutes ${m}`);
  }
  // Boundary: threshold is MINUTES*60000 ms and mode 0 is STRICT '<'.
  t.elapsedMs = 119999; // remain 480001
  assert.equal(cond(s, 9, [8, 0]), false, '480001 < 480000 is false');
  t.elapsedMs = 120001; // remain 479999
  assert.equal(cond(s, 9, [8, 0]), true, '479999 < 480000 true');
  t.elapsedMs = 120000; // remain EXACTLY 480000 — strict less-than
  assert.equal(cond(s, 9, [8, 0]), false, 'remain == threshold is NOT less');
  t.elapsedMs = 420001; // remain 179999
  assert.equal(cond(s, 9, [3, 0]), true);
  t.elapsedMs = 419999; // remain 180001
  assert.equal(cond(s, 9, [3, 0]), false);
  // mode != 0 (dead branch, fidelity): the EXACT complements.
  assert.equal(cond(s, 9, [3, 1]), true, 'mode1: remain >= threshold');
  t.elapsedMs = 420001;
  assert.equal(cond(s, 9, [3, 1]), false);
  // The operands are TWO INDEPENDENT signed bytes (not one s16):
  // [8, 1] = minutes 8 mode 1 — the old s16 decode would have read 264.
  t.elapsedMs = 120000; // remain exactly 480000
  assert.equal(cond(s, 9, [8, 1]), true, 'minutes=8, mode=1 -> >=');
  t.elapsedMs = 0; // remain 600000: the OLD mis-decode would compare 264 min
  assert.equal(cond(s, 9, [4, 0]), false, '600000 < 240000 false');
  assert.equal(cond(s, 9, [11, 0]), true, '600000 < 660000 true (minutes byte, not s16)');
  // Negative remain between expiry-detection frames: NOT clamped.
  t.elapsedMs = 700000; // remain -100000
  assert.equal(cond(s, 9, [1, 0]), true);
});

test('timer clock: advanceGameClock accrual + pause policy + limits; room-idle tick resumes (GameFrame_Process @0x45948)', () => {
  const s = unitSession();
  run(s, 28, [10]);
  assert.equal(s.advanceGameClock(100000, 0), null, 'below the alarm: nothing fires');
  assert.equal(s.game.timer2.elapsedMs, 100000);
  s.pauseGameTimer(true);
  assert.equal(s.advanceGameClock(100000, 0), null);
  assert.equal(s.game.timer2.elapsedMs, 100000, 'paused clock does not accrue');
  s.pauseGameTimer(false);
  s.advanceGameClock(100000, 0);
  assert.equal(s.game.timer2.elapsedMs, 200000);
  const off = unitSession();
  assert.equal(off.advanceGameClock(100000, 0), null, 'limit 0 -> no-op');
  assert.equal(off.game.timer2.elapsedMs, 0);
  assert.throws(() => s.advanceGameClock(-1, 0), RangeError);
  assert.throws(() => s.advanceGameClock(Number.NaN, 0), RangeError);
  // The resume edge: a paused clock is lifted by the FIRST room-idle tick
  // (nothing else lifts it — menu/dialogue/select owners never resume).
  s.pauseGameTimer(true);
  assert.equal(s.game.timer2.paused, true);
  s.tick(0);
  assert.equal(s.game.timer2.paused, false, 'idle tick = GameFrame_Process resume');
  // Default-tick decay under normal ticking: 50 ms synthetic frames (20 fps,
  // MyTimer @0x68b4c mov r0,#0x14).
  const before = s.game.timer2.elapsedMs;
  s.tick();
  assert.equal(s.game.timer2.elapsedMs, before + 50);
  s.tick(1000);
  assert.equal(s.game.timer2.elapsedMs, before + 1050, 'accelerated ticking moves the SAME clock');
});

test('timer pollTimer ordering @0x45744/@0x457c0: alarm fires once (pauses, dispatches 255, disarms both bytes), then expiry (bit 44 + TimerOff + chunk 13 trigger 255); mode 1 suppresses the alarm only', () => {
  const s = unitSession();
  run(s, 28, [10]);
  run(s, 29, [8, 18]);
  // Stay ABOVE the alarm line first: poll with remain 481000 > 480000.
  s.game.timer2.elapsedMs = 119000;
  assert.equal(s.pollTimer(0), null);
  s.game.timer2.elapsedMs = 121000; // remain 479000 <= 480000
  assert.equal(s.pollTimer(0), 'alarm');
  assert.equal(s.game.timer2.paused, true, '@0x45790 TimerPause(1) before dispatch');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
  assert.equal(s.game.timer2.tickAlarmEventId, -1);
  // No map on this unit session, so the dispatch itself rejected (id 18 not
  // found) — ordering + arming is what this unit pins; the corpus test below
  // drives a REAL chunk-18 dispatch.
  assert.equal(s.pollTimer(0), null, 'disarmed: never fires a second time');
  // pollTimer(1) (minigame HUD) must NEVER fire the alarm: re-arm on a fresh
  // session and advance past the threshold there.
  const m = unitSession();
  run(m, 28, [3]);
  run(m, 29, [1, 5]);
  m.game.timer2.elapsedMs = 121000; // remain 59000 <= 60000 (alarm) — but mode 1
  assert.equal(m.pollTimer(1), null);
  assert.equal(m.game.timer2.tickAlarmMinutes, 1, 'alarm bytes untouched in the minigame path');
  assert.equal(m.game.timer2.paused, false);
  // EXPIRY fires in BOTH modes (MiniGame_Render drawTimer(1) keeps it live).
  m.game.timer2.elapsedMs = 180000;
  assert.equal(m.pollTimer(1), 'expiry', 'expiry is live in MiniGame_Render drawTimer(1)');
  assert.equal(m.game.timer2.limitMs, 0);
  assert.equal(m.game.timer2.tickAlarmMinutes, -1, 'TimerOff disarms');
});

test('timer exact-boundary split (fresh-chain-rop2-fast-ending3 divergence point): the alarm waits past remain == threshold (strict <, bls @0x45784/@0x45788) exactly like cond-9 mode-0, so scene-24 chunk 18 takes no branch there; 1 ms under takes branch 2 (func 41 -> map 25)', () => {
  const s = unitSession();
  run(s, 28, [10]);
  run(s, 29, [8, 18]);
  // cond 9 mode 0: remainMs < minutes*60000 (@0x3f218/@0x3f528; timer.md).
  s.game.timer2.elapsedMs = 120000; // remain == 480000 exactly
  assert.equal(cond(s, 9, [8, 0]), false, 'remain == 8min is NOT < 8min: chunk-18 branch 2 silent on the exact grid');
  assert.equal(cond(s, 9, [3, 0]), false, 'branch 1 likewise silent');
  s.game.timer2.elapsedMs = 120001; // remain == 479999
  assert.equal(cond(s, 9, [8, 0]), true, '1 ms under: branch 2 fires (the browser/native off-grid phase)');
  assert.equal(cond(s, 9, [3, 0]), false, 'branch 1 still closed (remain !< 3min)');
  assert.equal(cond(s, 9, [8, 1]), false, 'mode != 0 inverts: 479999 !>= 480000');
  s.game.timer2.elapsedMs = 0;
  assert.equal(cond(s, 9, [8, 1]), true, 'mode != 0: 600000 >= 480000');
  // timer off: unconditional false without even reading remain.
  s.game.timer2.limitMs = 0;
  assert.equal(cond(s, 9, [8, 0]), false);
  assert.equal(cond(s, 9, [0, 0]), false);
  // ME-2: the alarm itself waits past the line (strict <): fresh arm,
  // exact remain. Native `cmp r2,lr; bls skip` @0x45784/@0x45788 skips at
  // equality — the old `<=` read of @0x4576c was the remain-hi LOAD, not the
  // compare. (The old assertion fired here; corrected per the native words.)
  const a = unitSession();
  run(a, 28, [10]);
  run(a, 29, [8, 18]);
  a.game.timer2.elapsedMs = 120000;
  assert.equal(a.pollTimer(0), null, 'GameFrame_drawTimer waits at remain == threshold');
  assert.equal(a.game.timer2.tickAlarmMinutes, 8, 'still armed at equality');
  a.game.timer2.elapsedMs = 120001;
  assert.equal(a.pollTimer(0), 'alarm', 'fires once below the line');
  assert.equal(a.game.timer2.tickAlarmMinutes, -1, 'firing disarms both bytes');
});

test('timer EXPIRY ROUTING corpus scene 24: honest 10-min clock -> 8-min alarm (chunk 18, trigger 255) -> preserved across 24->25->26 -> bit 44 + TimerOff + chunk 13 trigger 255 -> GAMEOVER 3 at 26/F35@63 — no door verb anywhere', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(24);
  settle(s);
  assert.equal(s.mapId, 24);
  assert.equal(s.game.timer2.limitMs, 600000, 'scene 24 F0 tail `1c 0a` armed exactly 10 min');
  assert.deepEqual([s.game.timer2.tickAlarmMinutes, s.game.timer2.tickAlarmEventId], [8, 18], '`1d 08 12` armed the 8-min alarm on chunk 18');
  // Burn to just under 8 min: the alarm fires ONCE, with trigger 255.
  s.advanceGameClock(600000 - 479000, 0);
  const alarm = s.effects.find((e) => e.type === 'timerAlarm');
  assert.deepEqual({ minutes: alarm.minutes, eventId: alarm.eventId, remainMs: alarm.remainMs }, { minutes: 8, eventId: 18, remainMs: 479000 });
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent(-1, 18) — NOT the inspect trigger');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1);
  settle(s); // the chunk-18 warning drains; 25/26 re-arm the 3-min alarm + preserve
  // SP4 (old pins corrected): loadWhat 4 (@0x5b734 -> @0x5b7dc) never rebases
  // — limit/elapsed ride the transition untouched; the pause is the alarm's
  // own TimerPause(1), still standing because no idle frame ran since.
  assert.equal(s.game.timer2.limitMs, 600000, 'scene transition PRESERVED the limit');
  assert.equal(s.game.timer2.elapsedMs, 121000, 'and the elapsed ms');
  assert.equal(s.game.timer2.paused, true, 'the alarm pause still stands');
  assert.deepEqual([s.game.timer2.tickAlarmMinutes, s.game.timer2.tickAlarmEventId], [3, 18], 'scene 25 re-armed (3,18)');
  // Run the clock honestly to zero (advance + settle; resume edges via tick).
  for (let guard = 0; guard < 2000; guard += 1) {
    const tt = s.game.timer2;
    if (tt.limitMs === 0) break;
    if (s.wait === 'gameover') break;
    if (tt.paused) { s.tick(0); continue; }
    s.advanceGameClock(Math.max(1, Math.min(tt.limitMs - tt.elapsedMs, 1000)), 0);
    settle(s);
  }
  const expiry = s.effects.find((e) => e.type === 'timerExpiry');
  assert.ok(expiry, 'the VM clock reached zero and the expiry tail ran');
  assert.equal(s.game.timer2.limitMs, 0);
  assert.equal(getSwitchEvent(s.game, 44), 1, 'event BIT 44 (0x2c), not RoP1 bit 110');
  assert.equal(s.game.triggerType, 255, 'chunk 13 dispatched with the native trigger');
  assert.equal(s.wait, 'gameover');
  assert.equal(s.pendingRequest.id, 3, 'ending 3 via cond chunk 13 -> func -> op15(3)');
  assert.equal(s.profile.endings[0] & 8, 8, 'profile ending bank byte0 |= 8');
  const head = s.funcQueue[0] ?? null;
  const termIns = head ? head.instructions[head.pc - 1] : null;
  assert.ok(termIns && termIns.opcode === 15, 'terminal instruction is an op15');
  // endings.json records ending 3 at sc26/rm9/fn35/cc13 — the terminal site
  // lands there on the honest route (the last warning chain moved 25 -> 26).
  assert.ok([24, 25, 26].includes(s.mapId), `expired inside the countdown scene group (map ${s.mapId})`);
});

test('S02-02: every Map_loadMap disarms the op29 tick alarm (EventMgr_initValue @0x3e6f0/@0x3e700) — only the NEW entry chunk re-arms it', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  const alarm = () => [s.game.timer2.tickAlarmMinutes, s.game.timer2.tickAlarmEventId];
  // Scene 31 opens the second timed section: its entry chunk runs op29(8,17),
  // the only in-game arm (@0x3ef38/@0x3ef3c).
  s.loadMap(31);
  settle(s);
  assert.deepEqual(alarm(), [8, 17], 'scene 31 entry chunk armed (8,17)');
  s.loadMap(35);
  settle(s);
  assert.deepEqual(alarm(), [8, 17], 'scene 35 entry chunk armed (8,17) too');
  // Scene 37 (room 10) is reached from armed scene 35 by condition chunk 3 ->
  // op46(37); neither 37 nor 38 carries an op29. Map_loadMap @0x60f60 ->
  // EventMgr_setEventData @0x3fe88 -> EventMgr_initValue writes 0xFF to
  // _iTimerTickTime @0xa132c (0x3e700) and _iTimerTickEvtNum @0xa133c
  // (0x3e6f0) BEFORE the new entry chunk runs, so the armed pair must NOT
  // survive the transition.
  s.loadMap(37);
  settle(s);
  assert.deepEqual(alarm(), [-1, -1], 'scene 37 load dropped the (8,17) armed in scene 35');
  s.loadMap(38);
  settle(s);
  assert.deepEqual(alarm(), [-1, -1], 'scene 38 load keeps it disarmed (its entry chunk arms nothing)');
  // A scene whose entry chunk DOES arm gets its fresh pair after the reset.
  s.loadMap(35);
  settle(s);
  assert.deepEqual(alarm(), [8, 17], 'scene 35 entry re-arms after the load reset');
});

test('timer QA seam fireTimerExpiry(): only fires when the VM clock has actually reached zero (RoP1 110/11 constants never used)', () => {
  const s = unitSession();
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/);
  run(s, 28, [1]);
  s.advanceGameClock(30000, 0);
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/);
  s.advanceGameClock(30001, 0); // crossing zero makes the poll consume the expiry first
  assert.equal(s.game.timer2.limitMs, 0, 'pollTimer consumed the expiry honestly');
  // A hand-set clock at exact zero CAN fire the seam (host-latched path):
  const q = unitSession();
  run(q, 28, [1]);
  q.game.timer2.paused = true;
  q.game.timer2.elapsedMs = 60000;
  q.pauseGameTimer(false); // resume only — poll is not implied
  assert.equal(q.game.timer2.limitMs, 60000);
  assert.equal(q.fireTimerExpiry(), false, 'no chunk 13 on a unit session (bounds reject) — but it ran');
  assert.equal(q.game.timer2.limitMs, 0);
});

test('chunk bounds rule (@0x3f7a8 id < entryCount-1, REJECT — never clamp/wrap): a scene with 13 chunks ignores the expiry chunk 13, yet bit 44 + TimerOff still happen', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  const s111 = scenario.byScene.get(111);
  assert.equal(s111.conditions.count, 13, 'scene 111 declares N = 13 chunks (accepted ids 0..12)');
  assert.equal(s111.conditions.chunks.some((c) => c.id === 13), false, 'and chunk 13 does not exist there');
  // Synthetic same-shape scene to exercise the REJECTED dispatch side effects.
  const chunks = [];
  for (let id = 0; id < 13; id += 1) chunks.push({ id, hex: id === 0 ? '' : 'ff00' });
  const maps = [{
    id: 900, sceneId: 900, roomId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 13, chunks }, functions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] },
  }];
  const s = new Rop2GameSession({ maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
  s.loadMap(900);
  settle(s);
  run(s, 28, [1]);
  const fired = s.advanceGameClock(60001, 0);
  assert.equal(fired, 'expiry');
  assert.equal(getSwitchEvent(s.game, 44), 1, 'the switch write survives the rejected dispatch');
  assert.equal(s.game.timer2.limitMs, 0, 'and TimerOff');
  assert.equal(s.funcQueue.length, 0, 'but NOTHING was clamped/wrapped into chunk 12');
  assert.equal(s.wait, null, 'no gameover from a rejected expiry');
});

test('cond-9 real corpus replay: scene 16 chunk 2 (ff03040401 f5030008 f5080007 06) — timer OFF picks func 6, 7 min picks func 7, 2 min picks func 8 (the inverted-comparison regression)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const scen16 = loadRoP2Scenario(json).byScene.get(16);
  const c2 = scen16.conditions.chunks.find((c) => c.id === 2).hex;
  assert.equal(c2, 'ff03040401f5030008f508000706', 'the frozen corpus bytes the spec cites');
  for (const [label, setup, want] of [
    ['off', (s) => { s.game.timer2.limitMs = 0; }, 6],
    ['7min', (s) => { s.game.timer2.limitMs = 600000; s.game.timer2.elapsedMs = 180000; }, 7],
    ['2min', (s) => { s.game.timer2.limitMs = 600000; s.game.timer2.elapsedMs = 480001; }, 8],
  ]) {
    const s = freshSession(maps);
    s.loadMap(16);
    settle(s);
    setup(s);
    const chunk = s.mapsById.get(16).conditions.chunks.find((c) => c.id === 2);
    const appended = s.evaluateAndQueue(s.mapsById.get(16), chunk, 2);
    assert.deepEqual(appended.map((a) => a.id), [want], `remain-window ${label} queues func ${want}`);
    s.funcQueue = [];
  }
});

test('corpus parity @0x3f220: every cond-9 site is 2 bytes with mode 0 and minutes in {1,3,5,8}; every scene carrying one (or an op29) owns a cond chunk 13 — the lone exception is scene 111', async (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { decodeRoP2Function } = await import("../../../src/packs/rop2/domain/scenario.js");
  const scenario = loadRoP2Scenario(json);
  let sites = 0;
  const exceptions = [];
  for (const scene of scenario.byScene.values()) {
    const fc = scene.functions.count;
    let has9 = false;
    for (const chunk of scene.conditions.chunks) {
      const nodes = parseRoP2ConditionChunk(hex(chunk.hex), fc, { mapId: scene.sceneId, chunkId: chunk.id }, ROP2_GEOMETRY);
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'cond' && n.code === 9) {
            sites += 1;
            has9 = true;
            assert.equal(n.operands.length, 2, 'cond 9 = Token_get(2) @0x3f220');
            assert.equal(n.operands[1], 0, 'mode 0 everywhere in RoP2');
            assert.ok([1, 3, 5, 8].includes(n.operands[0]), `minutes ${n.operands[0]}`);
          } else if (n.kind === 'branch') {
            for (const sub of n.branches) walk(sub);
          }
        }
      };
      walk(nodes);
    }
    const eventIds = [];
    let has29 = false;
    for (const chunk of scene.functions.chunks) {
      let ins;
      try { ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 29) {
          has29 = true;
          eventIds.push(i.operands[1]);
          const minutes = i.operands[0] > 127 ? i.operands[0] - 256 : i.operands[0];
          assert.ok(minutes >= 1, `op29 alarm minutes ${minutes} in ${scene.sceneId}/F${chunk.id}`);
        }
      }
    }
    if (has9 || has29) {
      const has13 = scene.conditions.count > 13 && scene.conditions.chunks.some((c) => c.id === 13);
      if (!has13) exceptions.push(scene.sceneId);
      for (const e of eventIds) {
        assert.ok(e < scene.conditions.count && scene.conditions.chunks.some((c) => c.id === e),
          `op29 eventId ${e} names an existing cond chunk in scene ${scene.sceneId}`);
      }
    }
  }
  assert.equal(sites, 50, '50 cond-9 sites across the corpus');
  // spec step 15: every scene containing a cond-9 or op29 node owns a
  // dispatchable chunk 13 — the corpus holds with NO exceptions (scene 111,
  // the N=13 outlier, contains neither node type; its expiry would simply
  // reject, which the bounds test pins separately).
  assert.deepEqual(exceptions, [], 'no cond-9/op29 scene lacks its expiry chunk');
});

/* ---------------- minigame mount seam (minigame.md + contract.js) ---------------- */

test('op20 @0x3fa6c handoff: BOTH operands read s8 (255 -> -1), chapter timer pauses (MiniGame_LoadMiniGame @0x67cf4), the request carries the contract mount fields', () => {
  const s = unitSession();
  run(s, 28, [3]); // armed + running first, to prove the handoff pauses it
  assert.equal(s.game.timer2.paused, false);
  assert.equal(run(s, 20, [3, 255]), 0);
  assert.equal(s.wait, 'yield', 'EventMgr_onFunctions @0x3ec94-@0x3ecac parks op20 on the parse frame');
  assert.equal(s.game.timer2.paused, false, 'parse frame leaves chapter timer untouched until @0x3fa6c handoff');
  assert.equal(s.pendingRequest, null, 'parse frame has not called MiniGame_LoadMiniGame yet');
  s.tick(0);
  assert.equal(s.wait, 'minigame');
  assert.equal(s.game.timer2.paused, true, 'load pauses the chapter clock');
  const req = s.pendingRequest;
  assert.equal(req.type, 'minigame');
  assert.equal(req.slot, 3);
  assert.equal(req.id, 3);
  assert.equal(req.backImgIdx, -1, 'ldrsb @0x3fa70: byte 255 is -1, NEVER imb/IMG_MB_255');
  assert.equal(req.bgRecord, 'i/IMG_MINI_02'); // SLOT_BG_INDEX[3] = 2 via contract
  assert.equal(req.imbRecord, null, 'backImgIdx -1 -> no imb layer');
  assert.equal(req.originMap, null);
  const t = unitSession();
  run(t, 20, [2, 1]);
  assert.equal(t.wait, 'yield');
  t.tick(0);
  assert.equal(t.pendingRequest.backImgIdx, 1);
  assert.equal(t.pendingRequest.imbRecord, 'imb/IMG_MB_01', 'contract record for observed (2,1)');
  assert.throws(() => run(unitSession(), 20, [70, 0]), /outside 0..9/, 'a slot beyond the 10-slot table halts, never launches garbage');
});

test('minigame corpus scene 92 entry: op20 slot 8 with contract art records; resolve success writes SUC[8]=61 via the frozen tables and re-enters the ORIGIN scene (tail discarded)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  run(s, 28, [3]); // arm a chapter clock BEFORE the scene load: it must ride
  s.loadMap(92); // the transition untouched (SP4: no rebase) and the mount freeze it
  settle(s);
  assert.equal(s.wait, 'minigame');
  const req = s.pendingRequest;
  assert.equal(req.slot, 8);
  assert.equal(req.backImgIdx, -1);
  assert.equal(req.originMap, 92);
  assert.equal(req.bgRecord, 'i/IMG_MINI_04');
  assert.equal(req.roomBackRecord, 'mt/IMG_M_37', 'the origin scene background resolves through the contract record');
  assert.equal(s.game.timer2.paused, true, 'chapter clock frozen while mounted (MiniGame_LoadMiniGame @0x67cf4)');
  assert.equal(s.game.timer2.limitMs, 180000);
  s.resolveMinigame({ id: 8, outcome: 'success' });
  assert.equal(SUC_SWITCH[8], 61, 'the frozen contract table');
  assert.equal(getSwitchEvent(s.game, 61), 1);
  assert.equal(s.mapId, 92, 'origin-room re-entry through the entry chunk (never a resume of the parked tail)');
  settle(s);
  // With op21 corrected to a CONDITION-CHUNK PARK, scene 92's entry replay after
  // resolve branches on the just-set SUC bit 61 (fn31 ends op21[13] → dispatches
  // cond 13), so the exact terminal of the re-entry is a scene-ROUTE property
  // (owned by route re-derivation), not a minigame-contract fact. What stays
  // pinned here: the run reached the origin map clean and never RESUMED the
  // discarded parked op20 tail.
  assert.equal(s.error, null, 'origin re-entry replay does not halt');
  assert.equal(s.mapId, 92, 'still on the origin scene (no stray transition)');
  assert.notEqual(s.wait, 'minigame', 'the parked op20 tail is discarded, never resumed');
  const fail = freshSession(maps);
  fail.loadMap(92);
  settle(fail);
  assert.equal(fail.wait, 'minigame', 'a fresh (SUC-61 unset) scene-92 entry still reaches op20 slot 8');
  fail.resolveMinigame({ id: 8, outcome: 'failure' });
  assert.equal(FAIL_SWITCH[8], 62, 'slot 8 has a real FAIL bit');
  assert.equal(getSwitchEvent(fail.game, 62), 1);
  assert.equal(getSwitchEvent(fail.game, 61), 0, 'failure never sets SUC');
});

test('resolveMinigame honors the frozen contract outcomes (no return/timeout) and 0xFF FAIL skips (puzzle CLR latches nothing)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(92);
  settle(s);
  assert.throws(() => s.resolveMinigame({ id: 8, outcome: 'return' }), /unsupported outcome/);
  assert.throws(() => s.resolveMinigame({ id: 8, outcome: 'timeout' }), /unsupported outcome/);
  assert.throws(() => s.resolveMinigame({ id: 7, outcome: 'failure' }), /does not match pending slot/);
  s.resolveMinigame({ id: 8, outcome: 'failure' });
  // puzzle-slot shape: a 0xFF FAIL entry must write no bit at all
  assert.equal(FAIL_SWITCH[7], 0xFF);
  assert.equal(FAIL_SWITCH[3], 0xFF);
});

test('persisted minigame answers generate at event bit 50 ONLY (Ana/Digi @0x64b34/@0x64ca4), never at launch; minigameCreateCtx feeds the frozen contract', () => {
  const s = unitSession();
  // Before bit 50: unset stores = all -1 (native 0xFF cells) — never fabricated.
  assert.deepEqual(s.game.analogKey0, [-1, -1, -1, -1]);
  assert.deepEqual(s.game.digitKey0, [-1, -1, -1]);
  const before = s.minigameCreateCtx(3);
  assert.deepEqual(before.answer, [-1, -1, -1], 'no launch-time generation');
  validateCreateCtx(3, before); // an honest unset array (never matches), not a throw
  assert.throws(() => s.minigameCreateCtx(10), /outside 0..9/);
  // op71[50,0,1] = GameData_setSwitchEvent(50,1): the @0x41c90 tail fires BOTH generators.
  run(s, 71, [50, 0, 1]);
  assert.equal(getSwitchEvent(s.game, 50), 1);
  const [b0, b1, b2, b3] = s.game.analogKey0;
  assert.ok([0, 1].includes(b0) && (b0 === 1 ? [0, 1, 2].includes(b1) : b1 >= 1 && b1 <= 9), 'Ana b0/b1 draw (@0x64b38-0x64b9c)');
  assert.ok(b2 >= 0 && b2 <= 5 && b3 >= 0 && b3 <= 9, 'Ana b2/b3');
  assert.equal(new Set(s.game.digitKey0).size, 3, 'Digi rejection sampler: three DISTINCT digits');
  assert.ok(s.game.digitKey0.every((d) => d >= 1 && d <= 9), 'Digi range 1..9');
  assert.ok(s.effects.some((e) => e.type === 'minigameAnswers'));
  // ctx wiring per the contract: 1/5 -> analog, 3 -> digit, timed slots -> rng
  assert.deepEqual(s.minigameCreateCtx(1).answer, s.game.analogKey0);
  assert.deepEqual(s.minigameCreateCtx(5).answer, s.game.analogKey0);
  assert.deepEqual(s.minigameCreateCtx(3).answer, s.game.digitKey0);
  for (const slot of [4, 8, 6, 9]) assert.equal(typeof s.minigameCreateCtx(slot).rng, 'function');
  validateCreateCtx(1, s.minigameCreateCtx(1));
  validateCreateCtx(3, s.minigameCreateCtx(3));
});

test('time-reset game over (ids 3..9, GameFrame_freeGameOver @0x43754): clears npc/door map slots 7..15, event bits 88..185 + 51..64, item types 16..51, TimerOff, reloads scene 15 — event bit 44 SURVIVES', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  run(s, 15, [3]); // ending 3 via the honest expiry elsewhere; here drive the resolver
  assert.equal(s.wait, 'gameover');
  // seed state that must be cleared
  s.game.eventBytes[11] = 0xff; // bits 88..95
  s.game.eventBytes[7] = 0xff; // bit 56 (51..64 range)
  s.game.eventBytes[5] |= 1 << 4; // bit 44 (the expiry flag) — must NOT clear
  s.game.eventBytes[5] &= ~(1 << 7); // bit 47 clear baseline
  s.game.eventBytes[5] |= 1 << 7; // bit 47 outside both ranges — survives
  // setSwitchNpc's m (@0x435f0-0x43638) is the folded BACKDROP slot: scene 23
  // draws backdrop 9 (in 7..15), scene 9 draws backdrop 1 (outside).
  assert.equal(s.mapsById.get(23).imageId, 9, 'corpus: scene 23 sits on backdrop 9');
  assert.equal(s.mapsById.get(9).imageId, 1, 'corpus: scene 9 sits on backdrop 1');
  // [round-2 item 3] The live store is the raw 251-byte `_switchNPC` bank
  // (row = getMapSwitchNpc(m)*20 + index, @0x40448 / @0x4046c) — not a
  // per-scene container. Backdrop 9's index 20 IS row 200 = backdrop 10
  // index 0 (the bank has no per-backdrop bound), so the m=10 pass of the
  // wipe clears it; rows 139 (backdrop 6 idx 19) and 320 (backdrop 16 idx 0)
  // sit outside the wiped 140..319 span.
  setSwitchNpcRow(s.game, 9 * 20 + 3, 2);
  setSwitchNpcRow(s.game, 9 * 20 + 20, 1);
  setSwitchNpcRow(s.game, 1 * 20 + 3, 2);
  setSwitchNpcRow(s.game, 6 * 20 + 19, 3);
  setSwitchNpcRow(s.game, 16 * 20 + 0, 1);
  s.game.itemSlots = [14, 15, 16, 50, 51, 52];
  s.game.doorSwitchBytes[8] = 0xff; // bits 64..71: map 6 doors 4..9 (64..69) + map 7 doors 0..1 (70..71)
  s.game.doorSwitchBytes[9] = 0xff; // bits 72..79: map 7 doors 2..9 — all in the [0..9] clear range
  s.game.doorSwitchBytes[4] = 0xff; // map 3 door bits 30..39 — OUTSIDE the range, must survive
  run(s, 28, [5]);
  s.resolveGameOver();
  assert.equal(s.mapId, 15, '_mapToLoad := 15 + loader 4');
  assert.equal(bitOf(s.game.eventBytes, 88), 0, '88..185 cleared');
  assert.equal(bitOf(s.game.eventBytes, 8 * 11), 0);
  assert.equal(bitOf(s.game.eventBytes, 56), 0, '51..64 cleared');
  assert.equal(bitOf(s.game.eventBytes, 44), 1, 'bit 44 sits OUTSIDE both ranges (write-only, deliberate)');
  assert.equal(bitOf(s.game.eventBytes, 47), 1, 'bits outside the ranges survive');
  assert.equal(getSwitchNpcRow(s.game, 9 * 20 + 3), 0, 'setSwitchNpc[0..0x13] for backdrop slots 7..15 cleared');
  assert.equal(getSwitchNpcRow(s.game, 9 * 20 + 20), 0, 'backdrop 9 index 20 aliases backdrop 10 index 0 (row 200) — wiped with it');
  assert.equal(getSwitchNpcRow(s.game, 1 * 20 + 3), 2, 'scene 9 (backdrop slot 1) is outside the wiped slots');
  assert.equal(getSwitchNpcRow(s.game, 6 * 20 + 19), 3, 'row 139 (below slot 7) survives');
  assert.equal(getSwitchNpcRow(s.game, 16 * 20), 1, 'row 320 (above slot 15) survives');
  assert.deepEqual(s.game.itemSlots, [14, 15, 52], 'item types 16..51 removed (@0x436e0-0x43704 calls 51..16), neighbors kept');
  assert.equal(bitOf(s.game.doorSwitchBytes, 70), 0, 'map 7 door 0 bit cleared');
  assert.equal(bitOf(s.game.doorSwitchBytes, 79), 0, 'map 7 door 9 bit cleared');
  assert.equal(bitOf(s.game.doorSwitchBytes, 69), 1, 'map 6 door 9 (bit 69) is OUTSIDE [7..15]*10 and survives');
  assert.equal(s.game.doorSwitchBytes[4], 0xff, 'map 3 (outside 7..15) survives');
  assert.equal(s.game.timer2.limitMs, 0, 'TimerOff ran');
});

/* ---------------- per-map decode regressions (input.md steps 11-13) ---------------- */

test('door hotspot data: scene 0 cond-14 [0,19,51] sets w AND h (the missing h killed every door); op34 writes state + the save bit; cond-13 stores SLOT-DIRECT; cond-15 unsigned w/h + signed eventId', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(0);
  settle(s);
  const door = s.game.doors[0];
  assert.equal(door.eventId, 4, 'the hub door (map byte eventId)');
  assert.deepEqual({ w: door.w, h: door.h }, { w: 19, h: 51 }, 'scene 0 / map 0 emits [0,19,51] -> a 19x51 hotspot (spec _resolved-unknowns)');
  assert.equal(s.game.edgeMap[0], -1, 'scene 0 sets no UP edge');
  // cond 15 widths are UNSIGNED bytes and the id is SIGNED (corpus-safe today,
  // native-exact for anything 128..255):
  const node = { kind: 'cond', code: 15, operands: Uint8Array.from([0x34, 0x01, 0x00, 0x40, 200, 250, 0x80]), offset: 0 };
  const before = s.game.zones.length;
  assert.equal(s.evaluateCondition(node, 3), true);
  const z = s.game.zones[before];
  assert.deepEqual({ x: z.x, y: z.y, w: z.w, h: z.h, eventId: z.eventId }, { x: 308, y: 16384, w: 200, h: 250, eventId: -128 });
  s.game.zones.length = before;
  // op34 [idx, sel]: state = (sel===0)?1:0 (rsbs/movlo @0x3af48), plus the save bit
  const r = run(s, 34, [0, 0]);
  assert.equal(r, 1);
  assert.equal(s.game.doors[0].state, 1, 'b=0 -> state 1');
  assert.equal(bitOf(s.game.doorSwitchBytes, 0), 1, 'map 0 (m<=49) door 0 bit set');
  run(s, 34, [0, 1]);
  assert.equal(s.game.doors[0].state, 0, 'b=1 -> state 0');
  assert.equal(bitOf(s.game.doorSwitchBytes, 0), 0);
  // cond-13 slot-direct write (scene 1 entry proves it in the nav tests);
  // unit pin: slot 3 = RIGHT at edgeMap[3]:
  assert.equal(s.evaluateCondition({ kind: 'cond', code: 13, operands: Uint8Array.from([3, 21]), offset: 0 }, 0), true);
  assert.equal(s.game.edgeMap[3], 21, 'native direction code stored directly');
});

/* ---------------- persistence + routing seams ---------------- */

test('checkpoint round-trip persists the chapter timer + alarm bytes and restores PAUSED (record +0x1E2/+0x1FA/+0x1FB); first idle tick resumes', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(24);
  settle(s);
  assert.equal(s.game.timer2.limitMs, 600000);
  s.advanceGameClock(100000, 0); // remain 500000 (> 480000 alarm — no dispatch)
  const cp = s.exportCheckpoint();
  assert.equal(cp.timerRemainingMs, 500000, 'native record+0x1E2 analogue from the VM clock');
  assert.equal(cp.rop2.timer.remainingMs, 500000);
  assert.deepEqual([cp.rop2.timer.tickAlarmMinutes, cp.rop2.timer.tickAlarmEventId], [8, 18], 'the two alarm bytes ride the record (+0x1FA/1FB)');
  const s2 = freshSession(maps);
  s2.importCheckpoint(cp);
  assert.equal(s2.game.timer2.limitMs, 500000, 'loadTimer: the saved REMAINING becomes the fresh limit');
  assert.equal(s2.game.timer2.elapsedMs, 0);
  assert.equal(s2.game.timer2.paused, true, 'a restored chapter timer starts frozen (@0x431dc)');
  assert.deepEqual([s2.game.timer2.tickAlarmMinutes, s2.game.timer2.tickAlarmEventId], [8, 18]);
  s2.tick(0);
  assert.equal(s2.game.timer2.paused, false, 'GameFrame_Process @0x45948 resume edge');
  // a zero-remaining checkpoint leaves the timer off (loadTimer ble path)
  const s3 = freshSession(maps);
  const dead = { ...cp, timerRemainingMs: 0, rop2: { ...cp.rop2, timer: { ...cp.rop2.timer, remainingMs: 0 } } };
  s3.importCheckpoint(dead);
  assert.equal(s3.game.timer2.limitMs, 0);
  assert.equal(s3.game.timer2.loaded, false);
});

test('importCheckpoint reads the envelope, never takes it: one parsed envelope into two sessions does not alias (timer/alarm)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(24);
  settle(s);
  assert.equal(s.game.timer2.limitMs, 600000);
  // ONE parsed envelope, imported twice with NO caller clone — the old
  // by-reference install aliased s2.game to cp.rop2.state, so driving the
  // timer through s2 silently disarmed s3 (and mutated the envelope).
  const cp = s.exportCheckpoint();
  const s2 = freshSession(maps);
  const s3 = freshSession(maps);
  s2.importCheckpoint(cp);
  s3.importCheckpoint(cp);
  // Mutate THROUGH the first session the way play does: accrue the VM-owned
  // game clock, then disarm the tick alarm via the real op29 handler
  // (unconditional store, no dispatch — deterministic). Under the old
  // by-reference install both writes bled into s3 AND the envelope.
  s2.tick(0); // GameFrame_Process @0x45948 resume edge: the restored timer starts paused
  s2.advanceGameClock(1000, 0); // remain 599000 > 480000 alarm line: accrual only, no dispatch
  run(s2, 29, [251, 253]); // tickAlarmMinutes := -5 (s8), tickAlarmEventId := 253 (u8)
  assert.deepEqual(
    [s2.game.timer2.elapsedMs, s2.game.timer2.tickAlarmMinutes, s2.game.timer2.tickAlarmEventId],
    [1000, -5, 253],
    's2 drove its own clock + alarm line',
  );
  // The second session and the envelope must be untouched.
  assert.deepEqual(
    [s3.game.timer2.limitMs, s3.game.timer2.elapsedMs, s3.game.timer2.tickAlarmMinutes, s3.game.timer2.tickAlarmEventId],
    [600000, 0, 8, 18],
    's3 keeps its own armed timer (limitMs/elapsedMs/tickAlarmMinutes/tickAlarmEventId)',
  );
  assert.deepEqual(
    [cp.rop2.state.timer2.elapsedMs, cp.rop2.state.timer2.tickAlarmMinutes, cp.rop2.state.timer2.tickAlarmEventId],
    [0, 8, 18],
    'the envelope state survives play on an importing session',
  );
  assert.equal(s3.game.timer2.limitMs - s3.game.timer2.elapsedMs, 600000);
  assert.notEqual(s2.game, s3.game, 'sessions own independent state objects');
  assert.notEqual(s2.game.timer2, s3.game.timer2, 'timers are independent objects');
});

test('scene-transition carry: burn 4 min in 24 (alarm drains + re-arms), carry the remainder into scene 27, and its cond-9 windows evaluate against the CARRIED ms', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(24);
  settle(s);
  s.advanceGameClock(121000, 0); // cross the 8-min alarm line (fires + pauses)
  settle(s); // the 24->25 warning chain rebases the clock
  const t24 = s.game.timer2;
  const carried = t24.limitMs - t24.elapsedMs;
  assert.ok(carried > 0 && carried <= 479000, `carry ${carried}`);
  s.loadMap(27);
  settle(s);
  const t27 = s.game.timer2;
  // SP4 (old pins corrected): loadWhat 4 (@0x5b734 -> @0x5b7dc) preserves
  // limit/elapsed untouched — no rebase, no entry pause. The pause here is
  // the 24-alarm's own TimerPause(1), still standing (settle ends idle
  // without ticking a resume frame).
  assert.ok(t27.limitMs > 0, 'the timer survived the scene load');
  assert.equal(t27.limitMs, 600000, 'the limit rode the transition untouched');
  assert.equal(t27.elapsedMs, 121000, 'and so did the elapsed ms');
  assert.equal(t27.limitMs - t27.elapsedMs, carried, 'remaining == carried');
  assert.equal(t27.paused, true);
  // cond 9 in scene 27 reads the carried ms exactly (the spec's
  // "360000 -> the 8-min branch" shape, data-driven here):
  assert.equal(cond(s, 9, [8, 0]), t27.limitMs - t27.elapsedMs < 480000, 'cond9(8) == (remain < 8 min)');
  assert.equal(cond(s, 9, [3, 0]), t27.limitMs - t27.elapsedMs < 180000, 'cond9(3) == (remain < 3 min)');
});

test('route plan validator: {door:13} is REJECTED for every scene (façade ban); honest waitTimer/advanceGameMs shapes pass', async () => {
  const { assertRoP2PlanStep } = await import("../../../src/packs/rop2/adapters/boot.js");
  assert.throws(() => assertRoP2PlanStep({ door: 13 }, 0), /timer-expiry facade/);
  assert.throws(() => assertRoP2PlanStep({ enter: 16 }, 0) && assertRoP2PlanStep({ door: 13 }, 1), /step 1/);
  assert.equal(assertRoP2PlanStep({ door: 12 }), true, '12 is a legal door id elsewhere');
  assert.equal(assertRoP2PlanStep({ door: 4 }), true);
  assert.equal(assertRoP2PlanStep({ waitTimer: 'expire' }), true);
  assert.equal(assertRoP2PlanStep({ advanceGameMs: 60000 }), true);
  assert.throws(() => assertRoP2PlanStep({ waitTimer: 'skip' }), /only supports 'expire'/);
  assert.throws(() => assertRoP2PlanStep({ advanceGameMs: -5 }), /finite non-negative/);
});

test('inspect triggers with RoP2 OK trigger 2 (EventMgr_OnEventMsgOkKey @0x3f9e8), NOT RoP1 trigger 1', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(0);
  settle(s);
  assert.equal(s.game.triggerType, 255, 'entry dispatch kept TRIGGER_ENTRY');
  assert.equal(s.inspect(11), true);
  assert.equal(s.game.triggerType, 2, 'the OK-key dispatch stores 2 in _eventManager[0]');
  settle(s);
});

test('SP4: scene-126 entry charges the chapter clock across event frames (loadWhat-4 arm touches nothing)', (t) => {
  // LoadFrame_Process loadWhat 4 (@0x5b734 -> @0x5b7dc) calls ONLY
  // changeFreeRes/changeLoadRes: no TimerInit, no TimerPause. Event waits
  // likewise hold no pause (pauses live only at the 18 TimerPause @0x430c0
  // callers), so the entry chunk's op28[3] runs through its event frames:
  // 1200 x 50 ms charge exactly 60000 ms with no poll and no dispatch.
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(126);
  let guard = 0;
  while (s.game.timer2.limitMs === 0 && guard++ < 200) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.game.timer2.limitMs, 180000, 'entry op28[3] armed');
  assert.equal(s.game.timer2.elapsedMs, 0, 'nothing accrued before the arm');
  assert.equal(s.game.timer2.paused, false, 'no pause owner on the entry path');
  for (let i = 0; i < 1200; i++) s.tick(50);
  assert.equal(s.game.timer2.elapsedMs, 60000, '1200 event frames x 50 ms charged');
  assert.equal(s.game.timer2.limitMs - s.game.timer2.elapsedMs, 120000, 'native remaining after 60 s');
  assert.equal(s.game.timer2.paused, false);
  assert.deepEqual([s.game.timer2.tickAlarmMinutes, s.game.timer2.tickAlarmEventId], [1, 5], 'no drawTimer poll on event frames: still armed');
});

test('S02-V02 / S18-03 / skip-drive neutrality: a real frame carrying _bSkipEvent accrues wall time (@0x43058), deltaMs=0 stays neutral, the idle terminus clears skipping, and select countdown refuses to accrue while skipping (@0x3fb6c)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(24); // arms 10 min + the 8-min alarm inside the opening beat
  settle(s);
  assert.equal(s.game.timer2.limitMs, 600000);
  const before = s.game.timer2.elapsedMs;
  // Synthetic QA skip-drive ticks pass deltaMs=0 to stay chapter-clock neutral:
  s.setSkipEvent(true);
  s.tick(0);
  assert.equal(s.game.timer2.elapsedMs, before, 'a synthetic deltaMs=0 skip-drive tick accrues nothing');
  assert.equal(s.skipping, false, 'the idle terminus clears skipping');
  // S02-V02 / S18-03: GameFrame_getCurRemainTime @0x43058 reads MC_knlCurrentTime() with
  // no _bSkipEvent (em[0x17]) gate, so a real frame carrying skipping accrues d:
  s.setSkipEvent(true);
  s.tick(5000);
  assert.equal(s.game.timer2.elapsedMs, before + 5000, 'a real 5000 ms frame carrying _bSkipEvent accrues 5000 ms (@0x43058)');
  assert.equal(s.skipping, false, 'the idle terminus clears it (base tickSkipping case null == initTemp @0x37fbc)');
  const afterSkip = s.game.timer2.elapsedMs;
  s.tick(5000);
  assert.equal(s.game.timer2.elapsedMs, afterSkip + 5000, 'the following frame is an ordinary room frame');
  const q = unitSession();
  run(q, 65, [15, 3, 4, 5, 14, 15]);
  q.setSkipEvent(true);
  q.advanceGameTime(60000);
  assert.equal(q.select.timerElapsedMs, 0, 'drawSelect/drawSTimer never runs while skipping');
});

/* ================= VM-FUNCTION HANDOFF PARITY (op20/op21/op33/op69) ======
 * The script-VM queue-lifetime + motion-record rules, each pinned to
 * libroomofprey2.arm32 words and driven through the real session. */

test('op20 @0x3fa6c handoff: the queue is EMPTY while the minigame owns the screen (initTemp Queue_reset @0x3bd04)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(5);
  settle(s);
  assert.equal(s.dispatchEvent(255, 8), true, 'cond 8 dispatches func 14 on fresh state');
  settle(s); // func 14 = op2 + op43 + op20[2,1]; settle stops at the minigame wait
  assert.equal(s.wait, 'minigame', 'op20 parked the minigame handoff');
  assert.deepEqual(s.funcQueue, [], 'initTemp reset the queue at the handoff (tickEvent op20 arm @0x3fa78 bl 0x3bcbc)');
  assert.deepEqual(s.snapshot().queue, [], 'the snapshot exposes the empty queue');
  assert.equal(s.pendingRequest?.type, 'minigame');
  assert.equal(s.pendingRequest.slot, 2, 'the slot operand survives (s8 @0x3fa6c)');
  assert.equal(s.pendingRequest.backImgIdx, 1, 'the backdrop operand survives (s8 @0x3fa70)');
  assert.equal(s.pendingRequest.originMap, 5, 'the origin map survives for the return');
  // The return path still works: resolve re-enters the origin scene.
  s.resolveMinigame({ id: 2, outcome: 'success' });
  assert.equal(s.mapId, 5, 'resolveMinigame re-enters the origin scene');
  assert.notEqual(s.wait, 'minigame', 'the parked op20 tail is discarded, never resumed');
});

test('op33 @0x3ae58 carries the hold operand into the live motion record (Objects_setMotion @0x6d2b4 desc+0x19)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(69);
  settle(s);
  assert.equal(s.dispatchEvent(1, 13), true, 'sprite-0 event 13 dispatches func 19 on fresh state');
  // Func 19 runs op33[3,0,2,0]@26 (action 2, hold 0 = play-once). Stop the
  // drive the moment that write lands (other funcs write other actions).
  let n = 0;
  while (s.game.objMotion?.['3:0']?.action !== 2) {
    if (n++ > 800) throw new Error(`op33 stall: wait=${s.wait} map=${s.mapId}`);
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === null && s.funcQueue.length === 0) throw new Error('op33[3,0,2,0] never executed');
    s.tick();
  }
  const mot = s.game.objMotion['3:0'];
  assert.equal(mot.action, 2, 'action byte (desc+0x17, strb @0x6d30c)');
  assert.equal(mot.hold, 0, 'hold byte (desc+0x19, ldrsb @0x3ae58 → strb @0x6d308): play-once, not the loader loop');
  assert.ok(Number.isInteger(mot.gen) && mot.gen >= 1, 'a reset generation rides the record for the room walk');
  assert.equal(s.game.spriteMotions[0], 2, 'the kind-3 live/collision action still lands (existing behavior)');
});

test('op33 kind-1 writes the live overlay motion (Objects_setMotion kind-1 arm @0x6d32c)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  // Fresh state (bits 30/29/27/79 unset): entry cond 0 falls back to func 0,
  // whose first beats are op33[1,0,4,1]@8 + op33[1,1,5,1]@13 — both run before
  // the first park (op43@18), so the records land during loadMap itself.
  s.loadMap(2);
  assert.deepEqual(
    { a0: s.game.objMotion?.['1:0']?.action, h0: s.game.objMotion?.['1:0']?.hold, a1: s.game.objMotion?.['1:1']?.action, h1: s.game.objMotion?.['1:1']?.hold },
    { a0: 4, h0: 1, a1: 5, h1: 1 },
    'overlay slots 0/1 (top[0..1]) carry actions 4/5 with hold 1 (strb @0x6d35c/@0x6d360)',
  );
  assert.ok(Number.isInteger(s.game.objMotion['1:0'].gen) && Number.isInteger(s.game.objMotion['1:1'].gen), 'generations ride both records');
  assert.equal(s.game.objMotion['1:1'].gen > s.game.objMotion['1:0'].gen, true, 'the second write is the newer generation');
});

test('skip drain preserves a fresh yield: op69/73/75 advance exactly one per event frame (movieSkip 0 @0x3b5d8)', () => {
  const s = unitSession();
  const ins = (opcode, operands = [], offset = 0) => ({ opcode, operands: Uint8Array.from(operands), offset });
  s.funcQueue = [{
    id: 0, pc: 0, instructions: [ins(10, [2]), ins(69, [5, 1]), ins(73, [20, 1]), ins(75, [7]), ins(71, [30, 0, 1])],
  }];
  s.pump();
  assert.equal(s.wait, 'delay', 'op10 parks the delay first');
  s.setSkipEvent(true);
  // Frame 1 clears the delay (movieSkip case 10 returns 1: same-frame) and
  // runs op69, which parks (onFunctions @0x3eb9c mov r0,#0, always 0).
  s.tick();
  assert.equal(s.wait, 'yield', 'exactly one always-yield op per frame under skip (doInterpreteScript stops @0x3f174)');
  assert.equal(s.funcQueue[0].pc, 2, 'only op69 ran past the delay');
  assert.equal(getSwitchChar(s.game, 5), 1, 'op69 wrote its char row');
  assert.equal(getSwitchKeyword(s.game, 20), 0, 'op73 waits for its frame');
  assert.equal(getSwitchProfile(s.game, 7), 0, 'op75 waits for its frame');
  assert.equal(getSwitchEvent(s.game, 30), 0, 'the marker waits');
  assert.equal(s.skipping, true, 'skip holds across the yield frames');
  s.tick();
  assert.equal(getSwitchKeyword(s.game, 20), 1, 'frame 2 runs op73 (same @0x3eb9c epilogue)');
  assert.equal(s.funcQueue[0].pc, 3);
  assert.equal(s.wait, 'yield');
  s.tick();
  assert.equal(getSwitchProfile(s.game, 7), 2, 'frame 3 runs op75 (constant 2 @0x3a9e0)');
  assert.equal(s.funcQueue[0].pc, 4);
  assert.equal(s.wait, 'yield');
  s.tick();
  assert.equal(getSwitchEvent(s.game, 30), 1, 'frame 4 runs the marker and drains');
  assert.equal(s.wait, null);
  assert.deepEqual(s.funcQueue, []);
  assert.equal(s.skipping, false, 'the terminus clears skip (initTemp)');
});

test('skip drain, real corpus scene 6: ONE tick past the op10[10]@435 park runs a single op69 (native one-per-frame)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  s.loadMap(6);
  // Drive func 0 to the op10[10]@435 park (instruction index 133 → pc 134).
  let n = 0;
  const atPark = () => s.wait === 'delay' && s.delayTicks === 10 && s.funcQueue[0]?.id === 0 && s.funcQueue[0]?.pc === 134;
  while (!atPark()) {
    if (n++ > 6000) throw new Error(`drive stall: wait=${s.wait} pc=${s.funcQueue[0]?.pc} map=${s.mapId}`);
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') { s.advanceDialogue(); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    s.tick();
  }
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'yield', 'one op69 per event frame (doInterpreteScript stops on the op69 return 0 @0x3f174)');
  assert.equal(s.funcQueue[0]?.pc, 137, 'delay cleared + op17/op17 + exactly op69@443 ran (op69@446 is next)');
  assert.equal(s.skipping, true, 'skip holds across the yield frames');
});

test('op21 keeps the queue through the parked frame; the NEXT tick resets-then-dispatches (initTemp @0x3fa4c before @0x3fa58)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const { maps } = buildSessionMaps(json);
  const s = freshSession(maps);
  // Scene 0 func 0 = op53 + op21[19]: the park lands during loadMap itself.
  s.loadMap(0);
  assert.equal(s.wait, 'yield', 'op21 stops the interpreter on a yield (doInterpreteScript return 0)');
  assert.equal(s.pendingEventDispatch, 19, 'the operand latches as the dispatched condition-chunk id');
  assert.equal(s.funcQueue.length, 1, 'the running chunk stays queued through the parked frame (the op21 body @0x3ec78 touches no queue)');
  assert.equal(s.funcQueue[0].id, 0, '...still function chunk 0');
  assert.deepEqual(s.snapshot().queue, [0], 'the snapshot exposes the retained entry');
  s.tick();
  assert.equal(s.pendingEventDispatch, null, 'the park latch is one-shot (initTemp resets it)');
  assert.equal(s.game.triggerType, 255, 'checkAndDoEvent ran with the -1/0xFF entry trigger');
  assert.equal(s.error, null, 'the dispatch drained without a halt');
});

test('P2-PC-01: gameMenuCharRoster is getCountEnableChar mode 1 (SwitchChar 1|2 in game, ListUp 1|2 out of game)', () => {
  const s = unitSession();
  // SCR_M_15 func0 shape, driven through the real ops: op69(0..3,1)
  // registers chars (mirroring ListUp 1 via setSwitchChar @0x3ffd4),
  // op22(1..3) passes them; no op22(0) ships on this path.
  for (const id of [3, 1, 0, 2]) run(s, 69, [id, 1]);
  for (const id of [1, 2, 3]) run(s, 22, [id]);
  assert.deepEqual(s.charMenuRoster(), [1, 2, 3],
    'mode 0 (CharSel/QuickMenu/ItemPop) stays pass-only: id 0 has no op22 write');
  assert.deepEqual(s.gameMenuCharRoster(), [0, 1, 2, 3],
    'mode 1 in-game lists SwitchChar==1, including ListUp-only id 0 (_enAbledCharIdx store @0x40ad8)');
  // ==2 rows are stored UNCOUNTED (shared tail @0x40a74 via bne @0x40ad4);
  // ==0/==3 rows are skipped (cmp#1 beq @0x40a6c in the ListUp leg, cmp#1
  // @0x40ad0 + cmp#2 @0x40a74 in the in-game leg).
  run(s, 69, [4, 2]);
  run(s, 69, [5, 3]);
  assert.deepEqual(s.gameMenuCharRoster(), [0, 1, 2, 3, 4],
    'SwitchChar==2 is listed uncounted; ==3 is skipped');
  // The out-of-game arm reads ListUp, not SwitchChar (beq @0x40ab4 into the
  // ListUp block @0x40a54): op69(4,2) wrote no ListUp mirror (mirror only on
  // value 1), so id 4 drops out of game while 0..3 stay.
  assert.deepEqual(s.gameMenuCharRoster({ inGame: false }), [0, 1, 2, 3],
    'mode 1 out-of-game lists ListUp==1 (the op69(…,1) mirror)');
});

test('S02-05: EventMgr_setEffectImage @0x3e970 op14 returns 1 without stopping skip, advancing immediately in same tick', () => {
  // EventMgr_setEffectImage @0x3e8b0, op14 @0x3e930-0x3e974 returns 1 (no stopSkip).
  // EventMgr_onFunctions @0x3edf4 tests r0; bne 0x3eb4c tests _bSkip (returns 1 if skipping, 0 if not).
  // EventMgr_doInterpreteScript @0x3f170 loops immediately on r0 != 0 (no yield frame inserted).
  const s = unitSession();
  // Case 1: Not skipping -> yields (wait === 'yield', returns 0)
  s.skipping = false;
  const resNotSkip = run(s, 14, [1, 0, 0, 0, 2, 0, 0, 0]);
  assert.equal(resNotSkip, 0, 'op14 returns 0 and yields when not skipping');
  assert.equal(s.wait, 'yield');
  assert.equal(s.evtSprFlag, 1);

  // Case 2: Skipping -> does not yield (returns 1, wait is not 'yield')
  const s2 = unitSession();
  s2.skipping = true;
  const resSkip = run(s2, 14, [1, 0, 0, 0, 2, 0, 0, 0]);
  assert.equal(resSkip, 1, 'op14 returns 1 without yielding when skipping');
  assert.equal(s2.wait, null);
  assert.equal(s2.evtSprFlag, 1);
  assert.equal(s2.skipping, true, 'op14 does not clear skipping flag');
});
});

// --- tests/rop2-zeros.test.js ---
await __suiteDescribe("rop2-zeros", async () => {
  const decodeRoP2Function = __imp_0_decodeRoP2Function;
/** GAME-PACK 2 (RoP2) PINNED ZEROS — the four corpus-absent opcodes.
 *
 * Pack 3 already publishes its zeros (`tests/rop3-vm.test.js:140-158`,
 * `tests/rop3-cond.test.js:157`); this is pack 2's equivalent, shaped alike:
 * over `public/assets2/maps.json` (156 scenes) decoded with the pack's own
 * `decodeRoP2Function` (incl. the documented `90:53` op33 1-byte variant),
 * exactly 2,595 chunks walk to exact EOF and the zero-site opcode set is
 * exactly [0, 9, 35, 47].
 *
 * All four are CORPUS-ABSENT, not native-dead — each native case body is real
 * (read directly in `.analysis/rop2/native/dispatch-bodies.txt`):
 *  - op0  `Map_setFocusObject` @0x3eec8: Token_get:2 + `bl Map_setFocusObject`.
 *  - op9  `Cursor_moveCenter`  @0x3ee28: `mov r0,#0` + `bl Cursor_moveCenter`.
 *  - op35 `EventMgr_setObjScript` @0x3f01c: shared body with LIVE siblings
 *    op33/34/36 (640/134/185 sites) — the same bytes run daily.
 *  - op47 `Map_changeMapImage` @0x3f058: Token_get:1 + `bl Map_changeMapImage`.
 * None is a bare return or stub; the port's execute arms have real counterparts.
 *
 * CAVEAT (same shape as pack 4's drain caveat): the 2,595/2,595 exact-EOF
 * walk proves bytes are consumed, NOT that conds pass or that play reaches
 * each chunk. Zero sites is a static corpus fact, not proof the native game
 * never runs the opcode.
 */


const root = new URL('..', __TESTS_URL);
const maps2File = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const maps3File = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function loadScenario2() {
  return loadRoP2Scenario(JSON.parse(fs.readFileSync(maps2File, 'utf8')));
}

// The pinned zero-site set. Per-op one-liner: what a future move would mean.
// (A pin that gains a site means the corpus changed or the decoder did —
// both deserve a look before the pin is touched.)
//  - op0  @0x3eec8 (Map_setFocusObject, w2): a site means a focus-object beat
//    entered the corpus or the width-2 parse drifted — check the stager first.
//  - op9  @0x3ee28 (Cursor_moveCenter, w0): a site means a cursor-centering
//    beat entered the corpus — width 0 cannot drift, so suspect data first.
//  - op35 @0x3f01c (setObjScript, w6): shares its body with live op33/34/36,
//    so a site almost certainly means the corpus changed, not the decoder.
//  - op47 @0x3f058 (Map_changeMapImage, w1): a site means a map-image swap
//    beat entered the corpus or the width-1 parse drifted.
const ROP2_ZEROS = [0, 9, 35, 47];

test('rop2 func corpus: usage histogram + pinned zero-site opcodes match the census', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadScenario2();
  const hist = new Map();
  let total = 0;
  let exact = 0;
  let sites = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      total += 1;
      try {
        for (const ins of decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id })) {
          hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
          sites += 1;
        }
        exact += 1;
      } catch (error) {
        failures.push({ scene: scene.sceneId, chunk: chunk.id, why: String(error.message).slice(0, 120) });
      }
    }
  }
  assert.equal(total, 2595, 'function chunk count');
  assert.equal(exact, 2595, `all func chunks exact-EOF under the one frozen table; failures: ${JSON.stringify(failures.slice(0, 5))}`);
  // F4 p2a-op55-width: op55's token is 2 bytes (Token_get `mov r2,#2` @0x3a748),
  // not 3. Re-walking the 7 chunks that held the `37 xx yy 0a 05` op55->op10
  // pattern turns 28 fabricated garbage instructions into 48 real ones: +20 net
  // sites (26105->26125) and op2 1571->1564 (7 garbage op2 setMovePos removed).
  // MOVE-BACK-MEANS (26105 / 1571): revert FUNCTION_WIDTHS_ROP2[55] to 3.
  // [vm-parity] 26128 = 26125 + 3: SCR_M_90 func#53 bytes 34..52 decode as the
  // native op33[3,14,1,0] op10 op43 op66 op55 op67 op10 (7) instead of the
  // removed exemption's op33[3] op14 op6 op1 (4) — op33 is `mov r2,#4` @0x3ae48.
  assert.equal(sites, 26128, 'total decoded sites');
  assert.equal(hist.get(2) ?? 0, 1564, 'op2 movePos (largest bucket)');
  assert.equal(hist.get(33) ?? 0, 640, 'op33 setObjScript (live sibling of zero-site op35)');
  assert.equal(hist.get(46) ?? 0, 399, 'op46 scene transition (live neighbour of zero-site op47)');
  for (const dead of ROP2_ZEROS) assert.equal(hist.get(dead) ?? 0, 0, `op${dead} must be corpus-absent`);
  let live = 0;
  for (let op = 0; op <= 77; op += 1) if ((hist.get(op) ?? 0) > 0) live += 1;
  assert.equal(live, 74, '74 live of 78 (zero-site set {0,9,35,47})');
  assert.equal(ROP2_FUNCTION_ROUTES.length, 78, 'all four zeros stay routed/implemented');
});

test('rop2 op20 slot guard: 12 corpus sites all inside 0..9 — the guard never fires', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadScenario2();
  const slots = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id })) {
        if (ins.opcode === 20) slots.push(ins.operands[0]);
      }
    }
  }
  assert.equal(slots.length, 12, 'op20 site count');
  assert.deepEqual([...slots].sort((a, b) => a - b), [1, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9], 'op20 slot domain (slot 0 = the dead Ana variant, never launched)');
  for (const s of slots) assert.ok(s >= 0 && s <= 9, `slot ${s} inside the guard bound`);
  // The guard exists (vm-rop2.js `case 20` halts outside 0..9) — prove it
  // without loosening it: an out-of-range slot must fail closed.
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const session = new Rop2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.mapId = maps[0].id;
  assert.throws(
    () => session.execute(
      { id: 0, pc: 0, instructions: [] },
      { opcode: 20, operands: Uint8Array.from([10, 255]), offset: 0 },
    ),
    /outside 0\.\.9/,
    'slot 10 fails closed (guard bound matches the 10-entry native SUC/FAIL tables @0x8642c/@0x86438)',
  );
});

test('rop3 op23 slot guard spot-check: 35 corpus sites all inside 0..15 — the guard never fires', async (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const { loadRoP3Scenario } = await import("../../../src/packs/rop3/domain/scenario.js");
  const { decodeRoP3FunctionChunk, ROP3_GEOMETRY } = await import("../../../src/packs/rop3/domain/opcode.js");
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(maps3File, 'utf8')));
  const slots = [];
  for (const scene of scenario.byScene.values()) {
    for (const chunk of scene.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(Buffer.from(chunk.hex, 'hex'), { mapId: scene.sceneId, chunkId: chunk.id }, ROP3_GEOMETRY)) {
        if (!ins.escape && ins.opcode === 23) slots.push(ins.operands[0]);
      }
    }
  }
  assert.equal(slots.length, 35, 'op23 site count');
  for (const s of slots) assert.ok(s >= 0 && s <= 15, `slot ${s} inside the 16-slot bound`);
  assert.deepEqual([...new Set(slots)].sort((a, b) => a - b), [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], 'op23 slot domain (slot 5 simply never requested)');
});
});
