/** Pack-2 title rows 1..5: every main-menu row opens its native surface.
 *
 *  Row 0 (start) already worked; rows 1..5 were silent (help/network/
 *  cash-shop/quit threw "no wired surface" into the pre-game router).
 *  Native arms (MenuFrame_selectMainMenu @0x6389c, table @0x638bc):
 *   1 options   -> OptMenu_OnMsgOpen(1,0) @0x46d60 (app-owned overlay;
 *                  the adapter forwards 'options' to the seam)
 *   2 help      -> HelpMenu_OnMsgOpen(1) @0x46148 (8 sections, T_HELP)
 *   3 network   -> NetMenu_OnMsgOpen(1,0) @0x6c818 (state-0 consent
 *                  T_MAINM[23]; 예 attempts, offline failure -> state-1
 *                  T_MAINM[26]; the port has no radio so the attempt
 *                  resolves synchronously to state 1)
 *   4 cash-shop -> NetMenu state 30 @0x6b30c: two local catalog rows;
 *                  activating one attempts billing and the unavailable web
 *                  carrier path then reaches state 35 (T_CASH[11])
 *   5 quit      -> QuitApp_OnMsgOpen @0x63350 (T_MAINM[37] + 예/아니오;
 *                  NATIVE 예 = MC_knlExit(0x1b) @0x63ce8, the process
 *                  terminates; the web port returns to the title splash)
 *  Every close returns to the menu with the row cursor where the native
 *  leaves it (MenuFrame_OnMsgOpen(0) preserves _mainMenu[0]).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import {
  ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION, ROP2_NET_POPUP, ROP2_CASH_OFFLINE, ROP2_QUIT_APP,
  paintRoP2TitlePlan,
} from '../src/render/rop2/title.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/font-glyphs.json', import.meta.url), 'utf8'));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    // .px: SPR_TITLE/SPR_MAIN/SPR_M_SUB carry wide (t1/t2) parts and the
    // title painter now routes them through the shared 565 rasterizer
    // (paintWidePartOp, room-paint §1.1 — DM_DrawEffect is ONE path for
    // every painter). The staged-pixel fast path keeps this node lane
    // canvas-free; all-zero px means every sample key-skips (native
    // staged-alpha-0), exactly what the browser would draw for empty art.
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I'),
  },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

const ROW = (i) => ({ x: ROP2_MAIN_MENU_ROWS[i].origin.x, y: ROP2_MAIN_MENU_ROWS[i].origin.y });
const ZONE_CENTER = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 }, // the rasterizer clips to the live LCD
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

function harness({ mapper = null, hasSave = false } = {}) {
  const calls = [];
  const phases = [];
  const exitCalls = [];
  const bag = [];
  let collSwitch = 0;
  let now = 100000;
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    now: () => now,
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => hostAssets,
    mapper,
    session: {
      titleActivate: (t, r) => calls.push([t, r]),
      titleHasSave: () => hasSave,
      titleOnPhase: (p) => phases.push(p),
      titleExit: (code) => exitCalls.push(code),
      saveItemState: () => ({ itemSlots: [...bag], collSwitch }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!bag.includes(type)) bag.push(type);
        collSwitch |= 1 << item;
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const openRow = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  const advance = (ms) => { now += ms; return adapter.tick(ms); };
  return { adapter, calls, phases, exitCalls, openRow, advance };
}

const textsOf = (plan) => plan.draws.filter((d) => d.kind === 'text');
const rectsOf = (plan) => plan.draws.filter((d) => d.kind === 'sel-rect');

test('row 1 options still forwards to the app-owned title OptMenu overlay', () => {
  const { adapter, calls } = harness();
  const { x, y } = ROW(1);
  assert.equal(adapter.handlePointer(x, y), 'move');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(x, y), 'activate:options');
  assert.deepEqual(calls, [['options', 1]]);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 1);
  // The overlay unmounts/remounts the adapter around itself; the row cursor
  // survives the round trip (native: OnMsgOpen(0) keeps _mainMenu[0]).
  adapter.unmount();
  adapter.mount();
  assert.equal(adapter.status().cursor, 1);
});

test('row 0 start still opens the start menu (guard)', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(0), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
});

test('row 2 help opens the HelpMenu surface with T_HELP texts', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(2), 'activate-help-menu');
  assert.equal(adapter.status().phase, 'help');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-title-help');
  assert.deepEqual(plan.notes, []);
  assert.equal(plan.draws[0].kind, 'menu-backdrop');
  const sub = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(sub.sprite, 'M_SUB');
  assert.equal(sub.action, 2); // HelpMenu_OnMsgOpen strb 2 (subtitle 'help')
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 145, 240, 180]);
  const header = textsOf(plan)[0];
  assert.equal(header.text, content.textBanks['t/T_HELP'].entries[0]);
  assert.deepEqual([header.x, header.y], [120, 156]);
  const tabs = plan.draws.filter((d) => d.kind === 'image');
  assert.equal(tabs.length, 8);
  assert.deepEqual(tabs.map((t) => t.child), [16, 17, 17, 17, 17, 17, 17, 17]);
  assert.deepEqual([tabs[0].x, tabs[0].y], [74, 180]);
  assert.deepEqual([tabs[7].x, tabs[7].y], [74 + 12 * 7, 180]);
  // Body lines come from T_HELP[section+1] (HelpMenu_setText @0x45f28).
  const raw = content.textBanks['t/T_HELP'].entries[1];
  const body = textsOf(plan).slice(1);
  assert.ok(body.length > 0 && body.length <= 6);
  assert.deepEqual([body[0].x, body[0].y], [24, 212]);
  for (const line of body) {
    assert.ok(raw.replace(/;/g, '').includes(line.text.replace(/ /g, '')) || raw.includes(line.text));
  }
});

test('row 2 help: tabs switch, body/arrows page, subtitle + CLR close to row 2', () => {
  const { adapter, openRow } = harness();
  openRow(2);
  assert.equal(adapter.handlePointer(74 + 12 + 4, 180 + 7), 'help-section');
  adapter.paint();
  assert.deepEqual([adapter.status().help.section, adapter.status().help.page], [1, 0]);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(74 + 12 + 4, 180 + 7), 'none'); // same tab: no-op
  adapter.paint();
  assert.equal(adapter.handleKey('right'), 'help-section');
  assert.equal(adapter.status().help.section, 2);
  assert.equal(adapter.handleKey('left'), 'help-section');
  assert.equal(adapter.status().help.section, 1);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(30, 220), 'help-page'); // body box -> next
  adapter.paint();
  assert.equal(adapter.handleKey('down'), 'help-page');
  assert.equal(adapter.handleKey('up'), 'help-page');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(223, 217), 'help-page'); // up arrow -> prev
  adapter.paint();
  assert.equal(adapter.handlePointer(223, 295), 'help-page'); // down arrow -> next
  adapter.paint();
  // selectClear @0x45fcc is not a sink: it posts -16 through
  // MainFrame_KeyPressed (@0x61cb4) and HelpMenu_KeyPressed's CLR arm
  // (@0x464d8) closes to the menu — the cancel band IS the CLR key.
  assert.equal(adapter.handlePointer(120, 395), 'dismiss');
  adapter.paint();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
  openRow(2);
  assert.equal(adapter.handlePointer(120, 114), 'dismiss'); // subtitle band -> menu
  adapter.paint();
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
  openRow(2);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 2);
});

test('row 3 network opens the state-0 consent popup (T_MAINM[23])', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(3), 'activate-net-menu');
  assert.equal(adapter.status().phase, 'net');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-net-popup');
  assert.equal(plan.netState, 0);
  assert.equal(plan.askConn, 0); // ChangeNetState(0) seeds cursor on 아니오
  assert.deepEqual(plan.notes, []);
  const sub = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(sub.action, 3); // selectMainMenu arm strb 3 (subtitle 'network')
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 137, 240, 84]);
  const body = textsOf(plan).slice(0, 3);
  assert.deepEqual(body.map((t) => t.text), content.textBanks['t/T_MAINM'].entries[23].split(';'));
  assert.deepEqual(body.map((t) => [t.x, t.y]), [[120, 158], [120, 174], [120, 190]]); // msgY0 + i*16 (HEIGHT_HAN+5 @0x55360, audit popup-multiline-pitch-15 — was 15)
  const rects = rectsOf(plan);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]), [
    [75, 246, 66, 16, false],
    [165, 246, 66, 16, true],
  ]);
  const labels = textsOf(plan).slice(3);
  assert.deepEqual(labels.map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_SYS'].entries[0], 75, 249, '#4c4c4c'],
    [content.textBanks['t/T_SYS'].entries[1], 165, 249, '#ffffff'],
  ]);
});

test('row 3 network: 아니오 closes, 예 attempts -> connecting -> state-1 retry, cursor stays 3', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  const no = ZONE_CENTER(ROP2_NET_POPUP.zones.no);
  assert.equal(adapter.handlePointer(no.x, no.y), 'latched'); // S23-19: park until Render
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 3);
  openRow(3);
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // first tap moves
  adapter.tick(50);
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // second tap = -5
  adapter.tick(50);
  // -5 with 예 runs Network_Rank_Use -> Network_Connect(3,0) (@0x6d0dc):
  // the state-2 connecting screen, not the retry popup.
  assert.deepEqual([adapter.status().phase, adapter.status().net.netState], ['net', 2]);
  assert.equal(adapter.plan().kind, 'rop2-net-connecting');
  for (let i = 0; i < 301; i += 1) advance(200); // strict 60 s wall deadline (S18-17)
  assert.equal(adapter.status().net.netState, 1);
  adapter.paint(); // the timeout invocation still paints the connecting strip
  const plan = adapter.plan();
  assert.deepEqual(textsOf(plan).slice(0, 2).map((t) => t.text), content.textBanks['t/T_MAINM'].entries[26].split(';'));
  assert.deepEqual(textsOf(plan).slice(0, 2).map((t) => [t.x, t.y]), [[120, 168], [120, 184]]); // msgY1 + i*16 (@0x55360, audit popup-multiline-pitch-15 — was 15)
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched'); // 예 again: retry loops through connecting
  adapter.tick(50);
  assert.equal(adapter.status().net.netState, 2);
  for (let i = 0; i < 301; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 3);
  openRow(3);
  assert.equal(adapter.handleKey('left'), 'move'); // L/R toggle _isAskConn
  assert.equal(adapter.status().net.askConn, 1);
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.handleKey('up'), 'none'); // every key ignored on state 2 (@0x6cd78)
});

test('row 4 cash-shop opens the native state-30 two-item list', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(4), 'activate-cash-shop');
  assert.equal(adapter.status().phase, 'cash');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-cash-shop');
  assert.equal(plan.cashState, 30);
  assert.equal(plan.sel, 0);
  assert.deepEqual(plan.notes, []);
  const strip = plan.draws.find((d) => d.kind === 'sprite');
  assert.deepEqual([strip.action, strip.cell], [10, 0]);
  const rows = plan.draws.filter((d) => d.kind === 'alpha-rect');
  assert.deepEqual(rows.map((d) => [d.x, d.y, d.w, d.h, d.rgb]), [
    [49, 149, 142, 22, '#7a7d6d'],
    [49, 177, 142, 22, '#383c32'], // clear-owned unselected: literal @0x6b9dc (owned rows keep #333333 @0x6b9c8)
  ]);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'image').map((d) => [d.bank, d.child, d.x, d.y]), [
    ['I', 130, 68, 160], ['I', 131, 68, 188],
  ]);
  assert.deepEqual(textsOf(plan).map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_CASH'].entries[0], 113, 155, '#fdff9a'],
    [content.textBanks['t/T_CASH'].entries[2], 165, 155, '#ffffff'],
    [content.textBanks['t/T_CASH'].entries[1], 113, 183, '#565656'],
    [content.textBanks['t/T_CASH'].entries[2], 165, 183, '#565656'],
    [content.textBanks['t/T_CASH'].entries[4], 10, 350, '#ffffff'],
  ]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'dsc-box'), { kind: 'dsc-box', x: 0, y: 341, w: 240, h: 59 });
});

test('row 4 cash-shop: row attempt opens detail, final 예 completes the bridge purchase; 아니오/CLR return to the shop', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  // S23-19: a NetMenu press only parks the point; the next render dispatches
  // it (MainFrame_setTouchPoint @0x5be18 -> NetMenu_Render @0x6bca0).
  assert.equal(adapter.handlePointer(120, 160), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail'); // selected shop row 0 -> state 31 (@0x6ce98)
  const yes = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.yes);
  const no = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.no);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmA'); // cursor on 예 -> 33 (@0x6d17c)
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmB'); // -> 34 (@0x6d188), _isCashBuy reset to No
  assert.equal(adapter.status().cash.cashBuy, 0);
  // 34/35 default cursor is No: the first 예 tap only moves, the second
  // submits Network_Cash_Use -> state 2 pending.
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.cashBuy, 1);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'latched');
  adapter.tick(50);
  // S07-10: touch dispatched at NetMenu_Render tail queues requestMTX and
  // NativeBridge_frame (@0x1aa988..0x1aaa40) delivers MTX_Result_CB(0) @0x696f8
  // in that same host-frame tail.
  assert.equal(adapter.status().cash.screen, 'success'); // 37/38: MTX_Result_CB @0x696f8
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('OK'), 'cash-shop'); // state 37 OK -> shop, owned row disabled
  assert.equal(adapter.status().cash.shopSel, 1);
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('down'), 'none'); // owned bytes freeze the shop cursor (@0x6ce90)
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 30 -> main menu
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 4);
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, 1, 'shop entry reloads ownership and selects the unowned row');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(32) resets _isCashBuy to Yes');
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 32 -> state 30 (@0x6d14c)
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // state 30 -> menu
  assert.equal(adapter.status().cursor, 4);
  openRow(4);
  // selectClear first (@0x6a778 state 30 / @0x6a574 states 31-35) posts -16:
  // the cancel band closes exactly like the CLR key (31 -> 30 -> menu).
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.handlePointer(120, 395), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handlePointer(215, 385), 'latched'); // the (W-50,H-30,50,30) corner zone @0x61c94
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 4);
});

test('row 5 quit opens the QuitApp popup (T_MAINM[37], no subtitle strip)', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(5), 'activate-quit-app');
  assert.equal(adapter.status().phase, 'quit');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-quit-app');
  assert.equal(plan.quitV, 0); // OnMsgOpen seeds cursor on 아니오
  assert.deepEqual(plan.notes, []);
  assert.equal(plan.draws.some((d) => d.kind === 'sprite'), false); // subtitle byte -1: no strip
  const band = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([band.x, band.y, band.w, band.h], [0, 173, 240, 56]);
  const body = textsOf(plan).slice(0, 2);
  assert.deepEqual(body.map((t) => t.text), content.textBanks['t/T_MAINM'].entries[37].split(';'));
  assert.deepEqual(body.map((t) => [t.x, t.y, t.color]), [[70, 189, '#ffffff'], [70, 205, '#ffffff']]); // CY-0x0b + i*16 (@0x55360), HF_DrawTextAnchorH measures line 0 for block originX=70 (S08-07)
  const rects = rectsOf(plan);
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.selected]), [
    [73, 251, 66, 16, false],
    [167, 251, 66, 16, true],
  ]);
  const labels = textsOf(plan).slice(2);
  assert.deepEqual(labels.map((t) => [t.text, t.x, t.y, t.color]), [
    [content.textBanks['t/T_SYS'].entries[0], 73, 254, '#5c6050'],
    [content.textBanks['t/T_SYS'].entries[1], 167, 254, '#ffffff'],
  ]);
});

test('row 5 quit: 아니오 + CLR back to row 5, 예 exits host session (MC_knlExit @0x63ce8)', () => {
  const { adapter, phases, exitCalls, openRow } = harness();
  openRow(5);
  const yes = ZONE_CENTER(ROP2_QUIT_APP.zones.yes);
  const no = ZONE_CENTER(ROP2_QUIT_APP.zones.no);
  assert.equal(adapter.handlePointer(no.x, no.y), 'quit-back'); // cursor on 아니오
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  openRow(5);
  assert.equal(adapter.handlePointer(120, 114), 'none'); // QuitApp has NO subtitle band
  adapter.tick(50);
  // selectClear first @0x63140: its -16 reaches QuitApp_KeyPressed's CLR arm
  // (@0x63d08) — the cancel band closes to the menu like the CLR key.
  assert.equal(adapter.handlePointer(120, 395), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  openRow(5);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 5);
  assert.equal(adapter.handleKey('right'), 'none'); // menu phase: right is unmapped here

  // Pointer-driven Quit confirmation: tap Yes moves cursor to 1, second tap confirms
  openRow(5);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'move');
  assert.equal(adapter.status().quit.quitV, 1);
  adapter.tick(50);
  // NATIVE 예 = MC_knlExit(0x1b) @0x63ce8 (process terminates); the host session terminates
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'quit-exit');
  assert.equal(adapter.status().phase, 'exited');
  assert.equal(adapter.status().mounted, false);
  assert.deepEqual(exitCalls, [0x1b]);
  assert.ok(phases.includes('exited'));
  assert.ok(!phases.slice(phases.indexOf('quit')).includes('title'), 'quit does not restart title presentation');

  // Remount and test keyboard-driven Quit confirmation:
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) {
    adapter.handlePointer(120, 200);
    adapter.tick(50);
  }
  openRow(5);
  assert.equal(adapter.handleKey('right'), 'move'); // L/R toggle _isQuitGame
  assert.equal(adapter.status().quit.quitV, 1);
  assert.equal(adapter.handleKey('OK'), 'quit-exit');
  assert.equal(adapter.status().phase, 'exited');
  assert.equal(adapter.status().mounted, false);
  assert.deepEqual(exitCalls, [0x1b, 0x1b]);
});

test('popup anchors stay live at 320x480 client pixels (mapper path)', () => {
  // Non-uniform scale: client 320x480 -> logical 240x400.
  const toClient = (lx, ly) => ({ x: Math.round((lx * 320) / 240), y: Math.round((ly * 480) / 400) });
  const mapper = { toLogical: (cx, cy) => ({ x: Math.floor((cx * 240) / 320), y: Math.floor((cy * 400) / 480) }) };
  const { adapter, advance } = harness({ mapper });
  const tap = (lx, ly) => {
    const c = toClient(lx, ly);
    return adapter.handleClientPointer(c.x, c.y);
  };
  const openRowClient = (i) => {
    const { x, y } = ROW(i);
    let verdict = null;
    for (let k = 0; k < 3; k += 1) {
      verdict = tap(x, y);
      if (adapter.status().phase !== 'menu') break;
      adapter.tick(50);
    }
    return verdict;
  };
  assert.equal(openRowClient(3), 'activate-net-menu');
  const yes = ZONE_CENTER(ROP2_NET_POPUP.zones.yes);
  const no = ZONE_CENTER(ROP2_NET_POPUP.zones.no);
  // S23-19: NetMenu parks the press and dispatches it on the owner Render.
  assert.equal(tap(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(tap(yes.x, yes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.netState, 2);
  for (let i = 0; i < 301; i += 1) advance(200); // state 2 -> offline retry (CLR is dead on state 2)
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRowClient(4), 'activate-cash-shop');
  assert.equal(tap(120, 160), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'detail');
  const cyes = ZONE_CENTER(ROP2_CASH_OFFLINE.zones.yes);
  adapter.tick(50);
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'confirmB');
  // 34 opens on No: select Yes, then the bridge success lands next frame.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(tap(cyes.x, cyes.y), 'latched');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().cursor, 4);
  assert.equal(openRowClient(5), 'activate-quit-app');
  const qno = ZONE_CENTER(ROP2_QUIT_APP.zones.no);
  assert.equal(tap(qno.x, qno.y), 'quit-back');
  assert.equal(adapter.status().cursor, 5);
  assert.equal(openRowClient(2), 'activate-help-menu');
  assert.equal(tap(74 + 24 + 4, 180 + 7), 'help-section');
  adapter.paint();
  assert.equal(adapter.status().help.section, 2);
  adapter.tick(50);
  assert.equal(tap(30, 220), 'help-page');
  adapter.paint();
  assert.equal(tap(120, 114), 'dismiss');
  adapter.paint();
  assert.equal(adapter.status().cursor, 2);
});

test('help/net/cash/quit paint over the host backdrop + cancel (no ghost)', () => {
  for (const [row, kind, ownChrome] of [[2, 'rop2-title-help', 'scrollbar'], [3, 'rop2-net-popup', 'popup-frame'], [4, 'rop2-cash-shop', 'dsc-box'], [5, 'rop2-quit-app', 'popup-frame']]) {
    const { adapter, openRow } = harness();
    openRow(row);
    const composed = adapter.paint();
    assert.ok(composed, `row ${row} paints`);
    assert.equal(composed.kind, kind);
    assert.ok(composed.backdrop, `row ${row} paints the menu backdrop underneath`);
    assert.ok(composed.cancel, `row ${row} paints the cancel band on top`);
    assert.deepEqual(composed.notes, []);
    const kinds = composed.audit.map((op) => op.kind);
    assert.ok(kinds.includes(ownChrome), `row ${row} audits its own chrome`);
    assert.ok(kinds.includes('text'), `row ${row} audits its texts`);
  }
});

test('app seam routes options/collection; help/net/cash/quit are adapter-internal', () => {
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes("if (target === 'options') { void openRoP2TitleOptions(); return; }"));
  assert.ok(app.includes("if (target === 'collection') { openRoP2CollectionHub(); return; }"));
  assert.ok(app.includes('adapter-internal title phases'));
  assert.ok(!app.includes('belong to the secondary-menu job'), 'the stale unwired-rows claim is gone');
});

const mainActions = (adapter) => adapter.plan().draws.filter((d) => d.sprite === 'MAIN').map((d) => d.action);

test('menu CLR is swallowed (MenuFrame_KeyPressed @0x63980 acts only on -1/-2/-5/2/5/8)', () => {
  const { adapter } = harness();
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  adapter.handlePointer(z4.x + 27, z4.y + 7); // move to row 4
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.dismiss(), false);
  assert.deepEqual([adapter.status().phase, adapter.status().cursor], ['menu', 4]);
});

test('title CLR advances like every other title key (Title_KeyPressed ignores the code)', () => {
  const mk = () => {
    const a = createRoP2TitleAdapter({
      publish: () => {}, gameTickMs: 50,
      session: { titleActivate: () => {}, titleHasSave: () => false },
    });
    a.mount();
    return a;
  };
  const tapActs = [];
  const keyActs = [];
  const t = mk();
  tapActs.push(t.handlePointer(0, 0), t.status().mot);
  tapActs.push(t.handlePointer(0, 0), t.status().mot);
  const k = mk();
  keyActs.push(k.handleKey('CLR'), k.status().mot);
  keyActs.push(k.handleKey('CLR'), k.status().mot);
  assert.deepEqual(keyActs, tapActs); // intro -> idle -> exit, identical returns
  assert.deepEqual(keyActs, ['title-idle', 'idle', 'title-exit', 'exit']);
  assert.equal(k.dismiss(), false); // nothing to dismiss on the splash
});

test('paint mirrors motion + cursor keys (rop2TitleMot/rop2TitleSel) for headless reads', () => {
  const published = {};
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    content: () => content,
    assets: () => hostAssets,
    session: { titleActivate: () => {}, titleHasSave: () => true, titleOnPhase: () => {} },
  });
  adapter.mount();
  adapter.paint();
  assert.equal(published.rop2TitleMot, 'intro');
  assert.equal(published.rop2TitleSel, 'title:-');
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'menu:0');
  const { x, y } = ROW(0);
  adapter.handlePointer(x, y); // row 0 is the cursor: straight to start
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'start:1');
  adapter.handlePointer(120, 150); // saved default cursor 1 -> move to row 0
  adapter.tick(50);
  adapter.handlePointer(120, 150); // row 0 -> confirm (newGame cursor 1)
  adapter.paint();
  assert.equal(published.rop2TitleSel, 'confirm:1');
  adapter.handleKey('CLR'); // confirm -> start
  adapter.handleKey('CLR'); // start -> menu
  const openRow = (i) => {
    const r = ROW(i);
    for (let k = 0; k < 3; k += 1) {
      adapter.handlePointer(r.x, r.y);
      adapter.tick(50);
      if (adapter.status().phase !== 'menu') break;
    }
  };
  openRow(2); adapter.paint();
  assert.equal(published.rop2TitleSel, 'help:0,0');
  adapter.handleKey('CLR');
  openRow(3); adapter.paint();
  assert.equal(published.rop2TitleSel, 'net:0,0');
  adapter.handleKey('CLR');
  openRow(4); adapter.paint();
  assert.equal(published.rop2TitleSel, 'cash:30,0');
  adapter.handleKey('CLR');
  openRow(5); adapter.paint();
  assert.equal(published.rop2TitleSel, 'quit:0');
});

test('menu entry shows row 0 static with a fresh counter — no select-in on entry (OnMsgOpen walk @0x63be0)', () => {
  const { adapter } = harness();
  // Immediate, zero ticks run: cursor row base 1, the rest base 3.
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]);
  for (let k = 0; k < 29; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // 29 frames: still static
  adapter.tick(50);
  assert.equal(mainActions(adapter)[0], ROP2_MAIN_MENU_MOTION.actionFor(0, 2)); // 30th frame: pulse (action 2)
  for (let k = 0; k < 6; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // pulse ran its 6 cells, back to static
});

test('cursor change snaps the old row to static synchronously (changeMenuMot)', () => {
  const { adapter } = harness();
  const z4 = ROP2_MAIN_MENU_ROWS[4].zone;
  assert.equal(adapter.handlePointer(z4.x + 27, z4.y + 7), 'move');
  // Row 0 is already base 3 with ZERO ticks run (the old code snapped it on
  // the next tick, painting one stale animated frame).
  assert.deepEqual(mainActions(adapter), [3, 7, 11, 15, 36, 19]);
});

test('submenu close re-walks row motions; rows freeze while a submenu owns the screen', () => {
  const { adapter, openRow } = harness();
  openRow(2); // help
  assert.equal(adapter.status().phase, 'help');
  for (let k = 0; k < 100; k += 1) adapter.tick(50); // MenuFrame_Process is replaced: rows must not advance
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  // Cursor kept at 2, re-walked static: actionFor(2,1) = 1 + 2*4 = 9.
  assert.deepEqual(mainActions(adapter), [3, 7, 9, 15, 39, 19]);
  for (let k = 0; k < 29; k += 1) adapter.tick(50);
  assert.deepEqual(mainActions(adapter), [3, 7, 9, 15, 39, 19]); // fresh counter: no early pulse
  adapter.tick(50);
  assert.equal(mainActions(adapter)[2], ROP2_MAIN_MENU_MOTION.actionFor(2, 2)); // 30th frame: row-2 pulse (10)
});

test('start-menu CLR re-walks too (StartMenu CLR -> MenuFrame_OnMsgOpen(0))', () => {
  const { adapter, openRow } = harness();
  assert.equal(openRow(0), 'activate-start-menu');
  for (let k = 0; k < 40; k += 1) adapter.tick(50);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  assert.deepEqual(mainActions(adapter), [1, 7, 11, 15, 39, 19]); // cursor 0, static, fresh counter
});

test('subtitle strip cell advances per frame only in strip-drawing phases (including cash state 30)', () => {
  // A save exists: the continue popup only opens over a real save file
  // (Continue_OnMsgOpen @0x74ed8 — with no file every load row starts a new
  // game directly), and the start cursor then seeds on row 1 (@0x75194).
  const { adapter, openRow } = harness({ hasSave: true });
  const stripCell = () => adapter.plan().draws.find((d) => d.kind === 'sprite')?.cell ?? null;
  assert.equal(openRow(0), 'activate-start-menu');
  assert.equal(stripCell(), 0);
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [0, 1]);
  assert.equal(adapter.handlePointer(120, 178), 'confirm:continue'); // cursor row 1: one tap
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [1, 2]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // confirm -> start
  assert.equal(adapter.handleKey('CLR'), 'dismiss'); // start -> menu
  const frozen = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, frozen); // menu draws no strip: frozen
  assert.equal(openRow(2), 'activate-help-menu');
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [frozen, (frozen + 1) % 16]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(3), 'activate-net-menu');
  adapter.tick(50);
  assert.deepEqual([stripCell(), adapter.status().subCell], [(frozen + 1) % 16, (frozen + 2) % 16]);
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(5), 'activate-quit-app');
  const q = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, q); // quit draws no strip: frozen
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(openRow(4), 'activate-cash-shop');
  const c = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, (c + 1) % 16); // state 30 draws subtitle 10
  assert.equal(stripCell(), c);
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  let frozenCash = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, (frozenCash + 1) % 16); // states 31-35 draw subtitle 10 too (drawCash @0x6b164 runs before the state switch)
  assert.equal(stripCell(), frozenCash);
  for (const step of ['cash-confirm-a', 'cash-confirm-b']) {
    assert.equal(adapter.handleKey('OK'), step);
    frozenCash = adapter.status().subCell;
    adapter.tick(50);
    assert.equal(adapter.status().subCell, (frozenCash + 1) % 16);
    assert.equal(stripCell(), frozenCash);
  }
  // 34 opens on No (ChangeNetState(34) @0x6aa08 writes 0): select Yes, then
  // the request parks in NetMenu state 2, which draws NO subtitle strip.
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  frozenCash = adapter.status().subCell;
  adapter.tick(50);
  assert.equal(adapter.status().subCell, frozenCash, 'state 2 connecting draws no strip');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success'); // 37/38 draws subtitle 10 again
  assert.equal(adapter.status().subCell, (frozenCash + 1) % 16);
  assert.equal(stripCell(), frozenCash);
});

test('S07-10: GameMenu_drawSubMenuTitle @0x46e28 draws current cell before advance; first 17 frames paint 0..15, 0', () => {
  const { adapter, openRow } = harness({ hasSave: true });
  openRow(0); // enter start menu
  const painted = [];
  for (let i = 0; i < 17; i += 1) {
    adapter.tick(50);
    painted.push(adapter.plan().draws.find((d) => d.kind === 'sprite')?.cell);
  }
  assert.deepEqual(painted, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0]);
});

test('S07-02: Title_Render @0x3863c draws current cell before advance; intro 0,0,1,1 at ticks 1..4; tick 40 draws intro 19', () => {
  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  const cells = [];
  for (let i = 1; i <= 4; i += 1) {
    adapter.tick(50);
    cells.push(adapter.plan().cell);
  }
  // Native draws cells 0,0,1,1 at MainFrame ticks 1,2,3,4 (Title_Render @0x38698/0x386cc draw before 0x38730 ++):
  assert.deepEqual(cells, [0, 0, 1, 1]);

  for (let i = 5; i <= 40; i += 1) {
    adapter.tick(50);
  }
  // Tick 40 still draws intro cell 19, overlays not yet present:
  const plan40 = adapter.plan();
  assert.equal(plan40.mot, 0, 'tick 40 paints intro cell 19');
  assert.equal(plan40.cell, 19);
  assert.equal(plan40.draws.some((d) => d.kind === 'text'), false, 'intro draws no prompt overlays');

  // Tick 41 paints idle cell 0 with prompt:
  adapter.tick(50);
  const plan41 = adapter.plan();
  assert.equal(plan41.mot, 1, 'tick 41 paints idle cell 0');
  assert.equal(plan41.cell, 0);
  assert.equal(plan41.draws.some((d) => d.kind === 'text'), true, 'idle draws prompt overlays');

  // Exit handoff: tap to exit; tick 19 after tap (frame 60) still paints outgoing exit frame (cell 9), then transitions to menu on tick 20:
  adapter.handlePointer(120, 200); // tap to exit
  for (let i = 1; i <= 18; i += 1) {
    adapter.tick(50);
  }
  const planExit18 = adapter.plan();
  assert.equal(planExit18.mot, 2, 'exit mot 2');

  adapter.tick(50); // tick 19 after tap (frame 60)
  const planExit19 = adapter.plan();
  assert.equal(planExit19.mot, 2, 'tick 19 paints outgoing exit cell 9');
  assert.equal(planExit19.cell, 9);
  assert.equal(adapter.status().phase, 'title');

  adapter.tick(50); // tick 20 after tap (frame 61) runs LoadFrame(5) -> MenuFrame_OnMsgOpen + MenuFrame_Render
  assert.equal(adapter.status().phase, 'menu');
  // S07-V01: timerCB @0x68c60 runs LoadFrame_Process (lw5 -> MenuFrame_OnMsgOpen @0x63bb0)
  // and MainFrame_Render (MenuFrame_Render @0x63e24) on that same callback.
  assert.equal(adapter.plan().kind, 'rop2-main-menu');
});

test('S07-05: MainFrame_setTouchPoint @0x5be18 latches one touch per frame and drops rapid zero-frame taps', () => {
  const { adapter } = harness();
  // We are at main menu phase with cursor on 0
  assert.equal(adapter.status().phase, 'menu');
  assert.equal(adapter.status().cursor, 0);

  // First tap on row 1 (options) moves cursor from 0 to 1
  const row1 = ROW(1);
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'move');
  assert.equal(adapter.status().cursor, 1);

  // A rapid second tap in the exact same event turn (no tick(50) in between) is dropped
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'dropped');
  assert.equal(adapter.status().cursor, 1);

  // After a tick(50), the pending touch is cleared, so the next tap activates
  adapter.tick(50);
  assert.equal(adapter.handlePointer(row1.x, row1.y), 'activate:options');
});

test('S07-14: paintRoP2TitlePlan centers text with rop2HfGetWidth odd advance bias (HF_GetWidth2 @0x523cc, HF_DrawTextAnchorH @0x55f00)', () => {
  const plan = {
    kind: 'test',
    draws: [
      { kind: 'text', text: '예', x: 120, y: 100, mode: 'center', color: '#ffffff' },
      { kind: 'text', text: '아니오', x: 120, y: 120, mode: 'center', color: '#ffffff' },
      { kind: 'text', text: '불러오기', x: 120, y: 140, mode: 'center', color: '#ffffff' },
    ],
  };
  const fakeCtx = { save: () => {}, restore: () => {}, fillStyle: '', textBaseline: '', fillText: () => {} };
  const { audit } = paintRoP2TitlePlan(fakeCtx, plan, {});
  const texts = audit.filter((a) => a.kind === 'text');
  // '예': native width 12, 120 - 6 = 114 (port previously 115)
  // '아니오': native width 34, 120 - 17 = 103 (port previously 104)
  // '불러오기': native width 45, 120 - 22 = 98 (port previously 98)
  assert.deepEqual(texts.map((t) => [t.text, t.x]), [
    ['예', 114],
    ['아니오', 103],
    ['불러오기', 98],
  ]);
});
