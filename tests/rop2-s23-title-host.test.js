/** Surface S23 title-side network/purchase surfaces: connecting frame and
 *  clock, purchase confirmation resets, detail icon anchor, owned shop,
 *  render-time touch dispatch, shared subtitle phase and the offline bridge
 *  purchase result.
 *
 *  Native anchors:
 *   - NetMenu_Render state 2 @0x6c2a4: popup (0,CY-0x3f,W,0x6a) + SPR_CONN
 *     (CX,CY) + drawCancel; the cell is drawn then advanced @0x6c318/0x6c31c.
 *   - Network_CheckConnTime @0x6978c: elapsed > 60000 ms -> state 1;
 *     MyTimer_setFrameRateNet @0x68b58 = 5 fps (200 ms).
 *   - NetMenu_ChangeNetState @0x6a8f0: 31/32/33 write _isCashBuy=1
 *     (0x6aabc), 34/35 write 0 (0x6aa08).
 *   - ItemData_DrawItemIcon @0x56794 passes anchor 0x12 (@0x567c0).
 *   - NetMenu_OnStateMsgOpen @0x6c934 chooses the first unowned shop row or
 *     -1 when both keys are owned (0x6c9ac-0x6c9f4); drawCash prints T_CASH[3]
 *     for owned rows (@0x6b454) and suppresses the description when both are
 *     owned (@0x6b8e4).
 *   - NetMenu_Render dispatches the parked point AFTER drawing (@0x6bca0).
 *   - GameMenu_drawSubMenuTitle @0x46e28 uses ONE process-wide M_SUB frame.
 *   - MTX_Result_CB @0x696f8 -> NetMenu_buySuc @0x6ab28 -> states 37/38.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  ROP2_MAIN_MENU_ROWS, ROP2_NET_CONNECTING,
  ROP2_SUBTITLE, paintRoP2TitlePlan,
  describeRoP2CashDetailDraw, describeRoP2NetConnectingDraw,
} from '../src/render/rop2/title.js';
import { ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import { rop2HostBackdropDraws } from '../src/ui/rop2/host/backdrop.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { parseSpriteRecord, drawSpriteCell } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page, rop2HfGetWidth, rope2TextWidth } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const root = new URL('..', import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));
const cash = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};
function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function harness({ bag = [], subTitlePhase = null } = {}) {
  const itemSlots = [...bag];
  let collSwitch = 0;
  let now = 100000;
  const purchases = [];
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    assets: () => hostAssets,
    ...(subTitlePhase ? { subTitlePhase } : {}),
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      saveItemState: () => ({ itemSlots: [...itemSlots], collSwitch }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!itemSlots.includes(type)) itemSlots.push(type);
        collSwitch |= 1 << item;
        purchases.push({ item, itemSlots: [...itemSlots], collSwitch });
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const openRow = (i) => {
    const { x, y } = ROP2_MAIN_MENU_ROWS[i].origin;
    for (let k = 0; k < 3; k += 1) {
      const r = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') return r;
      adapter.tick(50);
    }
    return 'move';
  };
  return { adapter, openRow, purchases, itemSlots, advance: (ms) => { now += ms; return adapter.tick(ms); } };
}

const spriteCell = (plan) => plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'M_SUB')?.cell;

test('S23-08: the ranking/purchase connecting frame is (0,137,240,106) with SPR_CONN at (120,200)', () => {
  assert.deepEqual({ ...ROP2_NET_CONNECTING.band }, { x: 0, y: 137, w: 240, h: 106, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NET_CONNECTING.sprite }, { sprite: 'CONN', action: 0, dir: 0, x: 120, y: 200, flags: 0x12 });
  const plan = describeRoP2NetConnectingDraw({ connCell: 2 });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 137, 240, 106], 'NetMenu_Render @0x6c2cc');
});

test('S23-09: 5 fps CONN phase, strict 60000 ms failure and a retry that keeps the stored cell', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(adapter.status().net.drawConnCell, 0, 'first network render draws cell 0');
  // Network_Connect selects MyTimer_setFrameRateNet(5) = a 200 ms owner
  // frame (@0x68b58): the 50 ms menu slices in between run no NetMenu_Render.
  for (let i = 0; i < 3; i += 1) advance(50);
  assert.equal(adapter.status().net.drawConnCell, 0, 'still cell 0 before 200 ms');
  advance(50); // 200 ms render: draws 0, advances the stored byte
  assert.equal(adapter.status().net.drawConnCell, 0, 'draw-before-advance on the 200 ms frame');
  assert.equal(adapter.status().net.connCell, 1);
  for (let i = 0; i < 3; i += 1) advance(50);
  assert.equal(adapter.status().net.drawConnCell, 0, 'no render between 200 ms windows');
  advance(50); // 400 ms render
  assert.equal(adapter.status().net.drawConnCell, 1, 'next 200 ms window draws cell 1 (5 fps, not 20 fps)');

  // Already 400 ms in; 298 more 200 ms renders reach exactly 60000 ms.
  for (let i = 0; i < 298; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 2, 'still connecting at exactly 60000 ms (strict >)');
  advance(200); // 60200 ms: Network_Error switches to state 1
  // The first render past 60000 runs Network_Error/ChangeNetState(1) at the
  // Render head (0x6c2a4) but still draws the CONN strip in this arm.
  assert.equal(adapter.status().net.netState, 1, 'Network_CheckConnTime @0x6978c lands on state 1');
  assert.equal(adapter.plan().kind, 'rop2-net-connecting', 'the timeout render still paints the strip');
  adapter.paint();
  assert.equal(adapter.plan().kind, 'rop2-net-popup', 'the next render paints the retry popup');
  const stored = adapter.status().net.connCell;
  assert.equal(adapter.handleKey('OK'), 'net-retry');
  assert.equal(adapter.status().net.connCell, stored, 'ChangeNetState(2) does not reset the CONN phase');
});

test('S23-11: hiding the app while a ranking request is pending selects the failure screen', () => {
  const { adapter, openRow } = harness();
  openRow(3);
  adapter.handleKey('left');
  adapter.handleKey('OK');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(adapter.hideNotify(), 'net-fail', 'NetMenu_HideNotify @0x6aae8 -> Network_Error');
  assert.equal(adapter.status().net.netState, 1);
});

test('S23-04: every cash screen applies its own native _isCashBuy reset', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(31) writes 1 @0x6aabc');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.status().cash.cashBuy, 0);
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'reopening detail resets Yes');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(33) writes 1');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
  assert.equal(adapter.status().cash.cashBuy, 0, 'ChangeNetState(34) writes 0 @0x6aa08');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.status().cash.owned[0], true);
});

test('S23-15: the detail icon carries anchor 0x12 and the full plan paints', () => {
  const plan = describeRoP2CashDetailDraw({
    item: 0, name: cash(0), price: cash(2), msgText: cash(6), labels: [sys(0), sys(1)], cashBuy: 1,
  });
  const icon = plan.draws.find((d) => d.kind === 'image');
  assert.deepEqual([icon.bank, icon.child, icon.x, icon.y, icon.anchor], ['I', 130, 68, 155, 0x12]);
  const ctx = makeCtxDraw();
  const audit = paintRoP2TitlePlan(ctx, plan, { ...hostAssets, font: null }); // text falls back to fillText in this stub
  assert.ok(audit.audit.some((op) => op.kind === 'image' && op.child === 130), 'the icon blits');
  assert.ok(audit.audit.some((op) => op.kind === 'text'), 'the prompt texts paint');
});

test('S23-17: the shop reloads ownership: owned rows show 보유 and cannot be selected', () => {
  const { adapter, openRow } = harness({ bag: [130] });
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, 1, 'row 0 owned -> first unowned row 1');
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('up'), 'none', 'owned bytes freeze the shop cursor');
  const plan = adapter.plan();
  const fills = plan.draws.filter((d) => d.kind === 'alpha-rect');
  assert.deepEqual(fills.map((d) => d.rgb), ['#333333', '#7a7d6d'], 'owned row fill #333333; selected row #7a7d6d');
  const prices = plan.draws.filter((d) => d.kind === 'text' && d.x === 165);
  assert.deepEqual(prices.map((d) => d.text), [cash(3), cash(2)], 'owned row prints T_CASH[3] 보유 instead of the price');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.shopSel, 1);
});

test('S23-17: both owned leaves no selected row and no description box', () => {
  const { adapter, openRow } = harness({ bag: [130, 131] });
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, -1, 'both keys owned -> cursor -1 @0x6c9ec');
  const plan = adapter.plan();
  assert.equal(plan.sel, -1);
  assert.equal(plan.draws.some((d) => d.kind === 'dsc-box'), false, 'description suppressed @0x6b8e4');
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb), ['#333333', '#333333']);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text' && d.x === 165).map((d) => d.text), [cash(3), cash(3)]);
  assert.equal(adapter.handleKey('OK'), 'none');
});

test('S23-19: a shop press only parks; Enter before the next render opens the old selection', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.handlePointer(120, 187), 'latched', 'MainFrame_setTouchPoint @0x5be18 latches only');
  assert.equal(adapter.status().cash.shopSel, 0, 'the render-time touch dispatch has not run yet');
  assert.equal(adapter.handleKey('OK'), 'cash-detail', 'OK still sees row 0 selected');
  assert.equal(adapter.status().cash.shopSel, 0, 'detail item is the old selection');
  adapter.tick(50); // Render: dispatch the parked point (state 31 has no zone at y187)
  assert.equal(adapter.status().cash.screen, 'detail');
});

test('S23-19: tap on selected shop row paints old shop frame before detail appears on next frame (NetMenu_Render @0x6bca0)', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.status().cash.shopSel, 0);

  // Tap on the already-selected row 0 (y=155):
  assert.equal(adapter.handlePointer(120, 155), 'latched');

  // Next frame: tick then paint
  adapter.tick(50);
  const frame1 = adapter.paint();
  assert.equal(frame1.kind, 'rop2-cash-shop', 'first paint after tap still renders cash shop');

  // The detail appears on the NEXT render:
  adapter.tick(50);
  const frame2 = adapter.paint();
  assert.equal(frame2.kind, 'rop2-cash-detail', 'detail appears on next render');
});

test('S23-20: one shared M_SUB frame across title owners (Settings renders move the shop phase)', () => {
  const shared = { cell: 0 };
  const a = harness({ subTitlePhase: shared });
  a.openRow(0); // start menu draws the strip
  for (let i = 0; i < 5; i += 1) a.adapter.tick(50);
  assert.equal(a.adapter.status().subCell, 5, 'five rendered title frames advance the shared cell');
  assert.equal(shared.cell, 5, 'the host-owned overlay reads the same object');
  const c = harness({ subTitlePhase: shared });
  c.openRow(4); // shop: first plan draws the shared cell before advancing
  assert.equal(spriteCell(c.adapter.plan()), 5, 'opening the shop after Settings paints M_SUB frame 5');
});

test('S23-21: the shipped bridge result awards the key, shows its success notice and disables the row', () => {
  const { adapter, openRow, purchases } = harness();
  openRow(4);
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA
  adapter.handleKey('OK'); // confirmB (No)
  adapter.handleKey('left'); // Yes
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success', 'NativeBridge_frame @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) on the first host frame');
  assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }], 'NetMenu_buySuc @0x6ab28 inserts 130 + coll bit 0');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-cash-success');
  assert.equal(plan.item, 0);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').map((d) => [d.text, d.x, d.y]), [
    [cash(0), 130, 172], [cash(9), 130, 188], [cash(10), 120, 318],
  ]);
  assert.equal(plan.draws.find((d) => d.text === cash(0)).color, '#e8ad4a', 'success item name color 0xe8ad4a @0x6b218');
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 161, 240, 49], 'drawCash states 37/38 frame @0x6b1c8');
  assert.ok(plan.draws.some((d) => d.kind === 'alpha-rect' && d.y === 309 && d.h === 28), 'black 80% notice band');
  assert.equal(adapter.handleKey('CLR'), 'none', 'states 37/38 ignore CLR');
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.status().cash.shopSel, 1, 'OK returns to state 30 with owned row 0 disabled');
});

test('P2L3b-INT-01 / S23-21: purchase hide queued result preserved across pause/hide (both keys)', () => {
  // Row 0 (item 130)
  {
    const { adapter, openRow, purchases } = harness();
    openRow(4);
    adapter.handleKey('OK'); // detail
    adapter.handleKey('OK'); // confirmA
    adapter.handleKey('OK'); // confirmB (No)
    adapter.handleKey('left'); // Yes
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');
    assert.equal(adapter.status().cash.screen, 'pending');

    // HideNotify while pending:
    adapter.hideNotify();
    assert.equal(adapter.status().cash.screen, 'offline');

    // Resumed host frame consumes queued bridge result:
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success', 'row 0 queued result resolves to success');
    assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }]);
  }

  // Row 1 (item 131)
  {
    const { adapter, openRow, purchases } = harness();
    openRow(4);
    adapter.handleKey('down'); // select row 1
    adapter.handleKey('OK'); // detail
    adapter.handleKey('OK'); // confirmA
    adapter.handleKey('OK'); // confirmB (No)
    adapter.handleKey('left'); // Yes
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');
    assert.equal(adapter.status().cash.screen, 'pending');

    // HideNotify while pending:
    adapter.hideNotify();
    assert.equal(adapter.status().cash.screen, 'offline');

    // Resumed host frame consumes queued bridge result:
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success', 'row 1 queued result resolves to success');
    assert.deepEqual(purchases, [{ item: 1, itemSlots: [131], collSwitch: 2 }]);
  }
});

test('S23-22: idle main-menu frames change the first network frame scanline phase', () => {
  const scanOffset = (idle) => {
    ROP2_DRAW_BACK.sweepY = 0;
    ROP2_DRAW_BACK.lineFrm = 0;
    ROP2_DRAW_BACK.frame = 0;
    const { adapter, openRow } = harness();
    for (let i = 0; i < idle; i += 1) adapter.tick(50);
    openRow(3);
    const draws = rop2HostBackdropDraws(ROP2_DRAW_BACK, false);
    return {
      frame: ROP2_DRAW_BACK.frame,
      offset: draws.find((d) => d.kind === 'backdrop-scanlines2').offset,
    };
  };
  // Native scanline start = globalFrame % 3 === 0 ? 0 : 1; LoadFrame(5) renders
  // main-menu frame 1, openRow(3) ticks once after the move tap, and idle 0..5
  // shifts globalFrame through 2..7 -> offsets 1,0,1,1,0,1. Idle main-menu frames count.
  const runs = [0, 1, 2, 3, 4, 5].map(scanOffset);
  assert.deepEqual(runs.map((r) => r.frame), [2, 3, 4, 5, 6, 7], 'idle frames count in the MainFrame phase');
  assert.deepEqual(runs.map((r) => r.offset), [1, 0, 1, 1, 0, 1], 'extra main-menu frames change the scanline start (globalFrame % 3)');
});

test('S23-V01/V02: pack-2 centred width includes the native +1 and subtitle sprites apply cell extents', () => {
  // HF_GetWidth @0x524dc starts the accumulator at 1 for a nonempty line
  // (HF_GetWidth2 @0x52400 `mov sl,#1`); the painters use rop2HfGetWidth.
  assert.equal(rope2TextWidth('가'), 11, 'advance sum only');
  assert.equal(rop2HfGetWidth('가'), 12, 'native nonempty measured width = 1 + advance sum');
  assert.equal(rop2HfGetWidth(''), 0);

  // SP_drawSprite flags 0x11 (bit0 = Y extent positive): the origin shifts
  // by floor(loaded cell extentY/2) before the part offsets.
  const rec = hostAssets.sprites.M_SUB;
  const images = [{ children: hostAssets.spriteImages.M_SUB.map((c) => ({ width: c.width, height: c.height })) }];
  const withExtents = drawSpriteCell(rec, images, { action: 10, dir: 0, cell: 0, x: 120, y: 122, flags: 0x11 });
  const without = drawSpriteCell(rec, images, { action: 10, dir: 0, cell: 0, x: 120, y: 122, flags: 0x10 });
  assert.equal(ROP2_SUBTITLE.flags, 0x11);
  assert.equal(withExtents.parts[0].top - without.parts[0].top, 17, 'shop M_SUB extentY 34 -> +17 (S23-V02)');
});
