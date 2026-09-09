/** Pack-2 secondary-menu surface fixes, group 1 (layout/pixel):
 *  F-04 quit-question pitch, F-09/SM-03 title help arrow zones, SM-08 cash
 *  unselected-row color, SM-05 cash-offline subtitle, SM-10 in-game help
 *  scrollbar, SM-02 help page wrap. Each test pins a native word and FAILS
 *  on the pre-fix port.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { describeRoP2MenuDraw, rop2HelpPageLines, ROP2_DRAW_BACK } from '../src/render/rop2/menu.js';
import {
  ROP2_QUIT_CONFIRM, describeRoP2QuitConfirmDraw, describeRoP2NetManageDraw,
  describeRoP2OptMenuDraw, validateRoP2SecondaryAssets, paintRoP2SecondaryPlan, ROP2_OPTMENU,
} from '../src/render/rop2/secondary.js';
import {
  paintRoP2HostBackdrop, paintRoP2HostSubTitle, paintRoP2HostCancel,
} from '../src/ui/rop2/host/backdrop.js';
import {
  ROP2_TITLE_HELP_TOUCH, titleHelpPageAt,
  describeRoP2CashShopDraw, describeRoP2CashOfflineDraw,
  ROP2_MAIN_MENU_ROWS, describeRoP2QuitAppDraw,
  describeRoP2ResReqDraw, paintRoP2TitlePlan,
} from '../src/render/rop2/title.js';
import {
  helpKeyOutcome, secondarySubtitleAt, optMenuKeyVerdict, secondaryCursorShift,
} from '../src/ui/rop2/secondary.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { fnSource } from './helpers/host-input-source.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2NetManage, netManageTap, netManageKey } from '../src/ui/rop2/netmanage.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import {
  createRoP2Options, cycleOption, synchOptions, ifChangeThenSave,
} from '../src/game/rop2/options.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8')));
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', import.meta.url));
const u32 = (va) => BIN.readUInt32LE(va);

/* ---------------- F-04: quit-question line pitch is 16, not 15 ---------------- */

test('F-04 guest words: both HF writers advance HEIGHT_HAN+5', () => {
  assert.equal(u32(0x55360), 0xe2822005, 'add r2,r2,#5 @0x55360');
  assert.equal(u32(0x54a70), 0xe2833005, 'add r3,r3,#5 @0x54a70');
  assert.equal(u32(0x2e6c8), 0xe3a0c00b, 'mov ip,#0xb HEIGHT_HAN @0x2e6c8');
});

test('F-04 in-game quit plan: question lines 16px apart and retain line-0 origin (S06-V03)', () => {
  // QuitGame_Render @0x483fc (0x48458-0x48488) calls HF_DrawTextAnchorH @0x55f00
  // once for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures
  // paragraph originX (120 - (162>>1) = 39). Both lines share originX=39 with
  // 16px vertical pitch (y=189, y=205).
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 5, installed: 5, sel: 3, quitConfirm: { v: 0 } },
    { inventory: [] }, content,
  );
  const q = content.textBanks['t/T_GM'].entries[40].split(';').filter((s) => s.length > 0);
  assert.ok(q.length >= 2, 'shipped T_GM[40] has 2 lines');
  const lines = ops.draws.filter((d) => d.kind === 'text' && q.includes(d.text));
  assert.equal(lines.length, q.length);
  assert.deepEqual(lines.map((d) => [d.x, d.y]), q.map((_, i) => [39, 189 + i * 16]));
});

test('F-04 secondary quit planner: question lines 16px apart and retain line-0 origin (S06-V03)', () => {
  const ops = describeRoP2QuitConfirmDraw({ variant: 'quit-game', sel: 0 });
  const body = ops.draws.filter((d) => d.kind === 'text' && d.strWidth === ROP2_QUIT_CONFIRM.question.strWidth);
  assert.ok(body.length >= 2);
  for (let i = 1; i < body.length; i += 1) assert.equal(body[i].y - body[i - 1].y, 16);
  assert.deepEqual(body.map((d) => [d.x, d.y]), [[39, 189], [39, 205]]);
});

/* ---------------- F-09/SM-03: title help arrow zones 6px down ---------------- */

test('F-09 guest words: arrow-zone immediates off the (222,222,80) scroll triple', () => {
  assert.equal(u32(0x61ed0), 0xe2427004, 'sub r7,r2,#4 (x 222-4=218) @0x61ed0');
  assert.equal(u32(0x61ed8), 0xe2433009, 'sub r3,r3,#9 (y 222-9=213) @0x61ed8');
  assert.equal(u32(0x61f28), 0xe0823003, 'add r3,r2,r3 @0x61f28');
  assert.equal(u32(0x61f2c), 0xe243300b, 'sub r3,r3,#0xb (80+222-11=291) @0x61f2c');
});

test('F-09 title help zones: up (218,213,10,20), down (218,291,10,20)', () => {
  assert.deepEqual({ ...ROP2_TITLE_HELP_TOUCH.up }, { x: 218, y: 213, w: 10, h: 20 });
  assert.deepEqual({ ...ROP2_TITLE_HELP_TOUCH.down }, { x: 218, y: 291, w: 10, h: 20 });
  assert.equal(titleHelpPageAt(220, 210), -1, '(220,210) misses above the up zone');
  assert.equal(titleHelpPageAt(220, 214), 'up', '(220,214) hits the up zone');
  assert.equal(titleHelpPageAt(220, 286), -1, '(220,286) misses above the down zone');
  assert.equal(titleHelpPageAt(220, 292), 'down', '(220,292) hits the down zone');
});

/* ---------------- SM-08: cash unselected-row color ---------------- */

test('SM-08 guest words: clear-owned unselected loads #383c32, owned #333333', () => {
  assert.equal(u32(0x6b370), 0xe5d33000, 'ldrb owned byte @0x6b370');
  assert.equal(u32(0x6b378), 0x0a000181, 'beq clear-owned arm @0x6b378');
  assert.equal(BIN.readUInt32LE(0x6b9c8), 0x00333333, 'owned-unselected literal @0x6b9c8');
  assert.equal(BIN.readUInt32LE(0x6b9d4), 0x007a7d6d, 'selected literal @0x6b9d4');
  assert.equal(BIN.readUInt32LE(0x6b9dc), 0x00383c32, 'clear-owned literal @0x6b9dc');
});

test('SM-08 cash shop: unowned rows use #383c32, owned keep #333333', () => {
  const base = { sel: 0, labels: ['a', 'b'], price: 'p', descriptions: ['d0', 'd1'] };
  const fresh = describeRoP2CashShopDraw(base);
  assert.deepEqual(
    fresh.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb),
    ['#7a7d6d', '#383c32'],
    'first-visit/unowned: selected #7a7d6d, other #383c32',
  );
  const owned = describeRoP2CashShopDraw({ ...base, owned: [false, true] });
  assert.deepEqual(
    owned.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb),
    ['#7a7d6d', '#333333'],
    'owned unselected row keeps #333333',
  );
});

/* ---------------- SM-05: cash-offline subtitle strip ---------------- */

test('SM-05 guest words: drawCash calls the subtitle drawer, state 35 lands there', () => {
  assert.equal(u32(0x6b164), 0xebff6f2f, 'bl drawSubMenuTitle @0x6b164');
  assert.equal(u32(0x6ba98), 0xea000086, 'state-35 slot -> drawCash @0x6ba98');
  assert.equal(u32(0x63950), 0xe3a0200a, 'subtitle byte 10 from the row-4 arm @0x63950');
});

test('SM-05 cash-offline plan carries the M_SUB action-10 strip', () => {
  const plan = describeRoP2CashOfflineDraw({ cashBuy: 1, bodyText: 'x', labels: ['예', '아니오'] });
  const subs = plan.draws.filter((d) => d.kind === 'sprite' && d.sprite === 'M_SUB');
  assert.equal(subs.length, 1);
  assert.equal(subs[0].action, 10);
});

/* ---------------- SM-10: in-game help scrollbar ---------------- */

test('SM-10 guest words: drawPageText draws the scrollbar iff maxPage>0', () => {
  assert.equal(u32(0x624a0), 0xe3520000, 'cmp maxPage,#0 @0x624a0');
  assert.equal(u32(0x624a4), 0xda000007, 'ble skip @0x624a4');
  assert.equal(u32(0x624b8), 0xe2822001, 'add total,#1 @0x624b8');
  assert.equal(u32(0x624bc), 0xe2833001, 'add cur,#1 @0x624bc');
});

test('SM-10 in-game help plan emits the scrollbar on multi-page sections', () => {
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0, 'section 0 is multi-page');
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 5, installed: 5, sel: 2, help: { section: 0, page: 0 } },
    { inventory: [] }, content,
  );
  const bars = ops.draws.filter((d) => d.kind === 'scrollbar');
  assert.equal(bars.length, 1);
  assert.deepEqual([bars[0].x, bars[0].y, bars[0].len], [222, 222, 80]);
  assert.deepEqual([bars[0].total, bars[0].cur], [maxPage + 1, 1], 'one-based total/cur');
});

/* ---------------- SM-02: help pages wrap ---------------- */

test('SM-02 guest words: keyPageText wraps both ends', () => {
  assert.equal(u32(0x61e10), 0xd1d321b4, 'UP at page 0 loads maxPage @0x61e10');
  assert.equal(u32(0x61e48), 0xd3a02000, 'DOWN at end stores page 0 @0x61e48');
});

test('SM-02 helpKeyOutcome wraps modulo maxPage+1', () => {
  assert.deepEqual(helpKeyOutcome(-1, 0, 0, 1), { action: 'page', page: 1 }, 'UP on page 0 -> last');
  assert.deepEqual(helpKeyOutcome(-2, 0, 1, 1), { action: 'page', page: 0 }, 'DOWN on last -> page 0');
  assert.deepEqual(helpKeyOutcome(0x32, 2, 0, 4), { action: 'page', page: 4 }, "'2' on page 0 -> last");
  assert.deepEqual(helpKeyOutcome(0x38, 2, 4, 4), { action: 'page', page: 0 }, "'8' on last -> page 0");
  assert.deepEqual(helpKeyOutcome(-1, 0, 0, 0), { action: 'page', page: 0 }, 'single page stays');
});

test('SM-02 in-game help keys wrap at both ends', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.key('down'); m.key('down'); // sel 2 = help row
  m.key('OK');
  assert.ok(m.snapshot().help, 'help opened');
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0);
  m.key('up'); // page 0 + UP wraps to last
  assert.equal(m.snapshot().help.page, maxPage);
  m.key('down'); // last + DOWN wraps to 0
  assert.equal(m.snapshot().help.page, 0);
});

const fakeSprite = (frames) => ({
  header: { actionCount: frames.length },
  actions: frames.map((maxFrame) => ({ maxFrame, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }] })),
});
const fakeAssets = {
  banks: { CMENU: Array(25).fill({ width: 1, height: 1 }) },
  sprites: {
    TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
  },
  spriteImages: {
    TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
  },
};

function titleHarness() {
  const adapter = createRoP2TitleAdapter({
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {},
      beginPath() {}, stroke() {}, fillText() {}, measureText() { return { width: 10 }; },
    },
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => fakeAssets,
    session: { titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {} },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  return adapter;
}

test('SM-02 title help keys and taps wrap at both ends', () => {
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0);
  assert.equal(adapter.handleKey('up'), 'help-page');
  assert.equal(adapter.status().help.page, maxPage, 'UP on page 0 wraps to last');
  assert.equal(adapter.handleKey('down'), 'help-page');
  assert.equal(adapter.status().help.page, 0, 'DOWN on last wraps to 0');
  assert.equal(adapter.handlePointer(223, 223), 'help-page'); // up zone -> prev wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, maxPage);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(223, 301), 'help-page'); // down zone -> next wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, 0);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(100, 240), 'help-page'); // body -> next wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, maxPage > 0 ? 1 : 0);
});

test('F-09 title adapter: taps just above the zones miss', () => {
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  adapter.handleKey('down'); // page 1 (multi-page section 0)
  assert.equal(adapter.handlePointer(220, 210), 'none', '(220,210) is above the up zone');
  adapter.paint();
  assert.equal(adapter.handlePointer(220, 214), 'help-page', '(220,214) pages up');
});

test('S08-02 Help body pagination preserves inline highlight colours', () => {
  // HelpMenu_setText @0x45f28 sets up MenuFrame_drawPageText @0x62458
  // which forwards raw strings with colour escapes (| -> #7ea74a, & -> #ffffff)
  // to HF_DrawTextAnchorH2 @0x55188 (colour escape arm @0x55cb0).
  const page0 = rop2HelpPageLines(content, 0, 0);
  assert.ok(page0.lines.length >= 1);
  assert.equal(page0.lines[0], '|[1.밀실탈출:검은방2]', 'section 0 header preserves green escape');

  const page1 = rop2HelpPageLines(content, 1, 0);
  assert.ok(page1.lines.length >= 3);
  assert.equal(page1.lines[0], '|[2.기본 조작]');
  assert.equal(page1.lines[1], '|1& 일반/아이템 커서 변경');
  assert.equal(page1.lines[2], '|3& 인벤토리 단축 메뉴');
});

test('S08-07 title quit question retains block left edge (x=70 for both lines)', () => {
  // QuitApp_Render @0x6371c passes t/T_MAINM[37] to HF_DrawTextAnchorH @0x55f00.
  // OriginX is computed from line 0 (120 - (101>>1) = 70); newline advances y by 16
  // and retains originX=70 for all lines.
  const body = content.textBanks['t/T_MAINM'].entries[37];
  const plan = describeRoP2QuitAppDraw({ quitV: 0, bodyText: body });
  const lines = plan.draws.filter((d) => d.kind === 'text');
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((d) => [d.x, d.y, d.mode]), [[70, 189, 'left'], [70, 205, 'left']]);
});

test('S08-06 paintRoP2TitlePlan centers anchor-H labels using native HF_GetWidth2 (x=67 for 예, x=150 for 아니오)', () => {
  // HF_GetWidth2 @0x523fc starts at pen=1, advances Korean syllables by 11 (@0x52464..74).
  // HF_DrawTextAnchorH @0x55f00 shifts centered text by width>>1.
  // QuitApp Yes button (CX=73): 73 - (12 >> 1) = 67.
  // QuitApp No button (CX=167): 167 - (34 >> 1) = 150.
  const plan = describeRoP2QuitAppDraw({ quitV: 0, bodyText: '종료하시겠습니까?', labels: ['예', '아니오'] });
  const dummyCtx = {
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    fillRect() {},
    clearRect() {},
    fillText() {},
    strokeRect() {},
    beginPath() {},
    stroke() {},
    drawImage() {},
  };
  const { audit } = paintRoP2TitlePlan(dummyCtx, plan, {});
  const labelDraws = audit.filter((d) => d.kind === 'text' && (d.text === '예' || d.text === '아니오'));
  assert.equal(labelDraws.length, 2);
  assert.deepEqual(labelDraws.map((d) => ({ text: d.text, x: d.x })), [
    { text: '예', x: 67 },
    { text: '아니오', x: 150 },
  ]);
});

test('S08-10 Menu taps respect single-point latch and end-of-render input phase', async () => {
  // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
  // overwriting any pending point whose X is positive.
  // MainFrame_initTouchPoint @0x5be94 clears x and y to -1.
  // MainFrame_ElementPointXY @0x5becc calls initTouchPoint.
  // GameMenu_Close @0x4997c -> GameFrame_SetElementFunc @0x43378 -> MainFrame_ElementPointXY @0x5becc clears touch point.
  // HelpMenu_Render @0x485d8: 0x4876c-0x48788 tests pending touch after
  // drawing, calling HelpMenu_checkTouchPoint @0x45fc4 at render tail.
  assert.equal(u32(0x5be28), 0xe1d2c0f0, 'ldrsh ip, [r2] @0x5be28');
  assert.equal(u32(0x5be2c), 0xe35c0000, 'cmp ip, #0 @0x5be2c');
  assert.equal(u32(0x5be30), 0xc12fff1e, 'bxgt lr @0x5be30');
  assert.equal(u32(0x5be94), 0xe59f3020, 'ldr r3, [pc, #0x20] @0x5be94');
  assert.equal(u32(0x5becc), 0xebfffff0, 'bl MainFrame_initTouchPoint @0x5becc');
  assert.equal(u32(0x4997c), 0xeaffe65c, 'b GameFrame_SetElementFunc @0x4997c');
  assert.equal(u32(0x43378), 0xea0062d2, 'b MainFrame_ElementPointXY @0x43378');
  assert.equal(u32(0x4876c), 0xeb004dfb, 'bl MainFrame_isTouchState @0x4876c');
  assert.equal(u32(0x48788), 0xeafff60d, 'b HelpMenu_checkTouchPoint @0x48788');
  // HelpMenu_KeyPressed CLR at 0x464d8..0x46504 reinstalls SysMenu_OnMsgOpen(0)
  assert.equal(u32(0x46504), 0xeaffff3e, 'b SysMenu_OnMsgOpen @0x46504');
  // SysMenu_OnMsgOpen tail at 0x46290 and HelpMenu_OnMsgOpen at 0x461dc call MainFrame_ElementPointXY -> initTouchPoint
  assert.equal(u32(0x46290), 0xea00570c, 'b MainFrame_ElementPointXY @0x46290');
  assert.equal(u32(0x461dc), 0xea005739, 'b MainFrame_ElementPointXY @0x461dc');

  // Sequence 1: in-game Help reopen with queued Escape then Enter discards pending touch
  const menuReopen = createRoP2NativeMenu({ getContent: () => content });
  menuReopen.open(5); // SysMenu
  menuReopen.key('down'); // row 1
  menuReopen.key('down'); // row 2 (help)
  menuReopen.key('OK'); // enter Help
  assert.equal(menuReopen.snapshot().help.section, 0);
  assert.equal(menuReopen.snapshot().help.page, 0);

  // Tap body at (30, 250)
  const latched = menuReopen.setTouchPoint(30, 250);
  assert.equal(latched, true);

  // Queued Escape (CLR) then Enter (OK) before scheduled frame
  menuReopen.key('CLR'); // Help -> SysMenu
  assert.equal(menuReopen.snapshot().help, null);

  menuReopen.key('OK'); // SysMenu -> Help
  assert.ok(menuReopen.snapshot().help !== null);
  assert.equal(menuReopen.snapshot().help.page, 0);

  // Next scheduled frame runs
  menuReopen.beginRender({ scheduled: true });
  menuReopen.endRender();
  // Help page must NOT advance to 1
  assert.equal(menuReopen.snapshot().help.page, 0, 'reopened Help must remain on page 0, not advance from stale touch');

  // Sequence 2: production routeRoP2LogicalTap with real hitTestRoP2IdleBottom:
  // body tap then cancel tap before scheduled frame drops cancel tap
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5); // system menu
  menu.key('down'); // row 1: 저장하기
  menu.key('down'); // row 2: 도움말
  menu.key('OK'); // open Help overlay
  menu.key('right');
  menu.key('right');
  menu.key('right'); // section 3
  assert.equal(menu.snapshot().help.section, 3);
  assert.equal(menu.snapshot().help.page, 0);

  const canvas = { dataset: {} };
  const ctx = vm.createContext({
    rop2: { dialogueInputBlocked: () => false }, // S21-13 loader owner (not loading here)
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuOpen: () => false,
    rop2Qm: { open: false },
    rop2Menu: menu,
    hitTestRoP2IdleBottom,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    installRoP2DefaultFrameRate: () => {},
    rop2Host: { audio: { handle() {} } },
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    canvas,
    document: { getElementById: () => null },
  });
  vm.runInContext(fnSource('routeRoP2LogicalTap'), ctx);

  // Host tap 1 parks in the shared latch (MainFrame_setTouchPoint); the
  // menu frame head consumes it into the menu's own pending point.
  await vm.runInContext('routeRoP2LogicalTap(30, 250)', ctx);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '30,250:menu:touch-pending');
  assert.equal(menu.snapshot().help.page, 0, 'page unchanged prior to render tail');

  // Host tap 2 (cancel zone 220, 390) before scheduled frame is dropped by the
  // MainFrame single-point latch (rop2SetTouchPoint refuses while x > 0).
  await vm.runInContext('routeRoP2LogicalTap(220, 390)', ctx);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:menu:touch-dropped');
  assert.ok(menu.snapshot().help !== null, 'Help must not close immediately on dropped second tap');
  assert.equal(menu.snapshot().help.page, 0, 'page unchanged after dropped tap');

  // Frame head: MainFrame's one parked point moves into the menu; the
  // Render tail then consumes it and advances exactly 1 page.
  const parked = rop2TakeTouchPoint(ctx.rop2KeyLatch);
  assert.deepEqual(parked, { x: 30, y: 250 }, 'the first point survives, the dropped tap never replaced it');
  menu.setTouchPoint(parked.x, parked.y);
  menu.beginRender({ scheduled: true });
  const res = menu.endRender();
  assert.equal(res?.verdict, 'help-page');
  assert.equal(menu.snapshot().help.page, 1, 'advanced exactly 1 page');

  // Subsequent render tail without new tap does not advance
  assert.equal(menu.endRender(), null);
  assert.equal(menu.snapshot().help.page, 1, 'page stays at 1');

  // Owner-transition regression test:
  // Deferred notebook tap (180, 200), then Escape before the frame, then reopen:
  // pendingTouch must NOT survive close/open, so the first new frame does NOT change tab 0 to 5.
  const menuNotebook = createRoP2NativeMenu({ getContent: () => content });
  menuNotebook.open(0); // tab 0 (item)
  assert.equal(menuNotebook.snapshot().tab, 0);
  menuNotebook.setTouchPoint(180, 200);
  assert.ok(menuNotebook.getTouchPoint()?.x > 0);
  menuNotebook.close();
  assert.equal(menuNotebook.getTouchPoint(), null, 'menu close clears pendingTouch');
  menuNotebook.open(0);
  assert.equal(menuNotebook.getTouchPoint(), null, 'reopened menu has no stale pendingTouch');
  menuNotebook.beginRender({ scheduled: true });
  menuNotebook.endRender();
  assert.equal(menuNotebook.snapshot().tab, 0, 'tab remains 0; stale tap was discarded on close');

  // Title Help touch: latching, misses, scheduled owner draw, and pump tests:
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  adapter.handleKey('right');
  adapter.handleKey('right');
  adapter.handleKey('right'); // section 3
  assert.equal(adapter.status().help.section, 3);
  assert.equal(adapter.status().help.page, 0);

  // Miss occupies the latch before hit testing:
  const missResult = adapter.handlePointer(10, 10);
  assert.equal(missResult, 'none');
  assert.ok(adapter.getTouchPoint()?.x > 0, 'miss occupies the touch latch');

  // Second tap while miss is pending is dropped:
  const droppedTap = adapter.handlePointer(30, 250);
  assert.equal(droppedTap, 'none', 'tap while miss is pending is dropped');
  assert.equal(adapter.status().help.page, 0);

  // Scheduled draw consumes the miss:
  adapter.paint({ scheduled: true });
  assert.equal(adapter.getTouchPoint(), null, 'scheduled draw consumes the miss');
  assert.equal(adapter.status().help.page, 0);

  // Valid tap latches:
  const t1 = adapter.handlePointer(30, 250);
  assert.equal(t1, 'help-page');
  assert.equal(adapter.status().help.page, 0, 'tap 1 leaves page 0 until scheduled draw');

  // Second tap before draw is dropped:
  const t2 = adapter.handlePointer(30, 250);
  assert.equal(t2, 'none', 'second tap before draw is dropped');

  // tick-without-paint must NOT consume:
  adapter.tick(50);
  assert.equal(adapter.status().help.page, 0, 'tick without scheduled draw does NOT consume');

  // Display-only paint ({ scheduled: false }) must NOT consume:
  adapter.paint({ scheduled: false });
  assert.equal(adapter.status().help.page, 0, 'display-only paint does NOT consume');

  // Scheduled draw consumes and advances page 0 -> 1:
  adapter.paint({ scheduled: true });
  assert.equal(adapter.status().help.page, 1, 'scheduled draw advances page to 1');
  assert.equal(adapter.getTouchPoint(), null, 'touch latch is now clear');

  // Actual rop2Pump execution test:
  // Tapping at 16 ms and 32 ms with zero game slices does NOT advance page!
  let pumpCarry = 0;
  let pumpLastTs = 0;
  function pumpSim(ts, tapCoord = null) {
    if (tapCoord) adapter.handlePointer(tapCoord.x, tapCoord.y);
    const rawDt = pumpLastTs ? Math.max(ts - pumpLastTs, 0) : ts;
    pumpLastTs = ts;
    pumpCarry += rawDt;
    let didSlice = false;
    while (pumpCarry >= 50) {
      pumpCarry -= 50;
      adapter.tick(50);
      didSlice = true;
    }
    adapter.paint({ scheduled: didSlice });
  }

  // At 16 ms: tap arrives, zero game slices execute, page stays 1:
  pumpSim(16, { x: 30, y: 250 });
  assert.equal(adapter.status().help.page, 1, '16 ms pump: zero slices, page stays 1');

  // At 32 ms: tap arrives, zero game slices execute, page stays 1:
  pumpSim(32, { x: 30, y: 250 });
  assert.equal(adapter.status().help.page, 1, '32 ms pump: zero slices, page stays 1');

  // At 50 ms: pumpCarry reaches 50 ms, slice executes, scheduled draw advances 1 -> 2:
  pumpSim(50);
  assert.equal(adapter.status().help.page, 2, '50 ms pump: slice executes, page advances to 2');
});

test('S08-11 reproduce original first-frame grey text glitch in ResReQ', () => {
  // ResReQ_Render @0x74a34:
  // In state 0, at 0x74ba8..0x74c00:
  //   If Yes selected (0x74bb0/0x74bb8 sets white for Yes, 0x74bfc sets 0x4c4c4c for No),
  //   pen is left at #4c4c4c (grey).
  //   If No selected (0x74bac sets 0x4c4c4c for Yes, 0x74bfc sets white for No),
  //   pen is left at #ffffff (white).
  // In state 1, at 0x74cf8 draws T_MAINM[36] ("저장했습니다.") with NO HF_SetColor call,
  // inheriting whatever prior HF pen color was left.
  // At 0x74d28..0x74d2c, pen is set to white (#ffffff) for OK button, so subsequent frames draw in white.

  // 1. Direct describeRoP2ResReqDraw tests with explicit penColor and fallbacks:
  const doneGrey = describeRoP2ResReqDraw({
    resState: 1, isRestart: 1, bodyText: '저장했습니다.', labels: ['OK'], frame: 0, penColor: '#4c4c4c',
  });
  const bodyTextGrey = doneGrey.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(bodyTextGrey.color, '#4c4c4c', 'explicit grey pen produces grey body');

  const doneWhite = describeRoP2ResReqDraw({
    resState: 1, isRestart: 1, bodyText: '저장했습니다.', labels: ['OK'], frame: 0, penColor: '#ffffff',
  });
  const bodyTextWhite = doneWhite.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(bodyTextWhite.color, '#ffffff', 'explicit white pen produces white body');

  // 2. Full title adapter tests covering both event/render orderings and paint-gated frame advance:
  const fakeSprite = (frames) => ({
    header: { actionCount: frames.length },
    actions: frames.map((maxFrame) => ({ maxFrame, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }] })),
  });
  const fakeAssets = {
    sprites: {
      TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
    },
    spriteImages: {
      TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
    },
  };
  const ctx2d = {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    drawImage() {}, getImageData() { return { data: new Uint8Array(4) }; }, putImageData() {},
    fillText() {}, measureText() { return { width: 10 }; },
  };

  function createResReqAdapter() {
    const adapter = createRoP2TitleAdapter({
      ctx: ctx2d,
      publish: () => {},
      gameTickMs: 50,
      content: () => content,
      assets: () => fakeAssets,
      session: { titleActivate: () => {}, titleHasSave: () => true, titleOnPhase: () => {} },
    });
    adapter.mount();
    adapter.handlePointer(120, 200);
    adapter.handlePointer(120, 200);
    adapter.tick(50 * 40);
    adapter.handleKey('OK'); // start menu
    adapter.handleKey('down'); // row 2 (restart)
    adapter.handleKey('OK'); // confirm restart
    adapter.handleKey('left'); // select Yes
    adapter.handleKey('OK'); // enter ResReQ
    assert.equal(adapter.status().phase, 'resreq');
    assert.equal(adapter.status().resreq.resState, 0);
    assert.equal(adapter.status().resreq.isRestart, 0);
    return adapter;
  }

  // Sequence 1: No-selected question rendered -> Left then OK without intervening render
  // Native leaves white after No-selected render; fast Left then OK produces white first completion body.
  const a1 = createResReqAdapter();
  a1.paint(); // render state 0 with No selected -> sets pen to #ffffff
  assert.equal(a1.status().resreq.penColor, '#ffffff');

  a1.handleKey('left'); // isRestart = 1 (Yes)
  a1.handleKey('OK'); // enter state 1 (without intervening paint!)
  assert.equal(a1.status().resreq.resState, 1);
  assert.equal(a1.status().resreq.frame, 0);
  assert.equal(a1.status().resreq.penColor, '#ffffff', 'pen color preserved from last render');

  // Verify multiple plan queries do not advance frame count
  const p1Plan1 = a1.plan();
  assert.equal(a1.status().resreq.frame, 0, 'plan query must not advance frame');
  const p1Plan2 = a1.plan();
  assert.equal(a1.status().resreq.frame, 0, 'second plan query must not advance frame');
  const p1Body = p1Plan1.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p1Body.color, '#ffffff', 'fast Left-then-OK sequence produces white first completion body');

  // Render advances frame count to 1 and preserves white pen
  a1.paint();
  assert.equal(a1.status().resreq.frame, 1, 'successful paint advances frame count');
  assert.equal(a1.status().resreq.penColor, '#ffffff');
  const p1Next = a1.plan();
  const p1NextBody = p1Next.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p1NextBody.color, '#ffffff');

  // Sequence 2: Yes-selected question rendered -> OK
  // Native leaves grey (#4c4c4c) after Yes-selected render; OK produces grey first completion body, then white.
  const a2 = createResReqAdapter();
  a2.handleKey('left'); // isRestart = 1 (Yes)
  a2.paint(); // render state 0 with Yes selected -> sets pen to #4c4c4c
  assert.equal(a2.status().resreq.penColor, '#4c4c4c');

  a2.handleKey('OK'); // enter state 1
  assert.equal(a2.status().resreq.resState, 1);
  assert.equal(a2.status().resreq.frame, 0);
  assert.equal(a2.status().resreq.penColor, '#4c4c4c');

  const p2Plan = a2.plan();
  assert.equal(a2.status().resreq.frame, 0, 'plan query must not advance frame');
  const p2Body = p2Plan.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p2Body.color, '#4c4c4c', 'Yes-selected render produces grey first completion body');

  // Successful render advances frame count to 1 and sets pen to white (0x74d28)
  a2.paint();
  assert.equal(a2.status().resreq.frame, 1, 'successful paint advances frame count');
  assert.equal(a2.status().resreq.penColor, '#ffffff');

  const p2Next = a2.plan();
  const p2NextBody = p2Next.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p2NextBody.color, '#ffffff', 'subsequent frame draws body in white');
});

test('S08-14 Title Options and in-game menu title animations advance with rendered frames', () => {
  // GameMenu_drawSubMenuTitle @0x46e28: 0x46e88 passes stored frame to SP_drawSprite and
  // 0x46eac writes returned frame+1 to sprite frame counter after render.
  // SP_drawSprite @0x72020..58 resets and returns 0 on overrun (> maxFrame=15), cycling 0..15.
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5);
  assert.equal(menu.snapshot().anim, 0, 'initial cell is 0 before drawing');

  // Each stepAnim advances the menu animation counter by 1, wrapping 0..15 loop
  for (let i = 1; i <= 15; i++) {
    menu.stepAnim();
    assert.equal(menu.snapshot().anim, i, `step ${i} steps anim counter`);
  }
  menu.stepAnim();
  assert.equal(menu.snapshot().anim, 16);
  menu.stepAnim();
  assert.equal(menu.snapshot().anim, 1, 'wraps after maxFrame 15 overrun to 1');
});

test('S08-20 Reset main-menu cursor to Start on NetManage state 6 cancellation', () => {
  // NetMenu_clearKey @0x6c910-0x6c918: state 6 CLR calls MenuFrame_OnMsgOpen(1),
  // which freshly initializes main menu with cursor 0 (Start).
  const adapter = titleHarness();
  adapter.handleKey('down'); // move to row 1 (Options)
  assert.equal(adapter.status().cursor, 1);

  // Unmount when options opens
  adapter.unmount();

  // Ordinary remount preserves cursor 1
  adapter.mount();
  assert.equal(adapter.status().cursor, 1);
  adapter.unmount();

  // On exit-root from state 6 CLR / state 23 OK, mount({ resetCursor: true }) resets to 0
  adapter.mount({ resetCursor: true });
  assert.equal(adapter.status().cursor, 0, 'main-menu cursor reset to Start (row 0)');
});

test('S08-21 reproduce data-management cancel touch as OK', async () => {
  // ORIGINAL-BUG P2-S08-21: NetMenu_checkTouchPoint @0x6a368 branches 4 and 6
  // jump to 0x6a654 (MainFrame_KeyPressed(-5)), posting OK for ANY point on screen,
  // including the Cancel label zone at (220, 395).
  const tap4 = netManageTap({ netState: 4 }, 220, 395);
  assert.equal(tap4.state.netState, 6, 'Cancel tap on state 4 advances to state 6 as OK');

  const tap6 = netManageTap({ netState: 6 }, 220, 395);
  assert.equal(tap6.state.netState, 20, 'Cancel tap on state 6 advances to state 20 as OK');

  // Hardware CLR key still cancels (NetMenu_clearKey @0x6c858)
  const key4 = netManageKey({ netState: 4 }, 'CLR');
  assert.equal(key4.effect, 'options');
  const key6 = netManageKey({ netState: 6 }, 'CLR');
  assert.equal(key6.effect, 'exit-root');

  // Host routing: routeRoP2LogicalTap must not intercept (220, 395) as GameFrame idle
  // notebook softkey when NetMenu is open; NetMenu consumes touch as OK.
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(4);
  for (let i = 0; i < 7; i += 1) menu.key('down');
  menu.key('OK');
  assert.equal(menu.snapshot().netmanage?.netState, 4);

  const canvas = { dataset: {} };
  const ctx = vm.createContext({
    rop2: { dialogueInputBlocked: () => false }, // S21-13 loader owner (not loading here)
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuOpen: () => false,
    rop2Qm: { open: false },
    rop2Menu: menu,
    hitTestRoP2IdleBottom: () => ({ action: 'notebook' }),
    rop2Hud: {},
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    installRoP2DefaultFrameRate: () => {},
    rop2Host: { audio: { handle() {} } },
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    canvas,
    document: { getElementById: () => null },
  });
  vm.runInContext(fnSource('routeRoP2LogicalTap'), ctx);

  await vm.runInContext('routeRoP2LogicalTap(220, 395)', ctx);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,395:menu:touch-pending');
  const tap1 = rop2TakeTouchPoint(ctx.rop2KeyLatch);
  menu.setTouchPoint(tap1.x, tap1.y);
  menu.endRender();
  assert.equal(menu.snapshot().netmanage?.netState, 6, 'host tap 1 at (220, 395) advances state 4 to 6');

  await vm.runInContext('routeRoP2LogicalTap(220, 395)', ctx);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,395:menu:touch-pending');
  const tap2 = rop2TakeTouchPoint(ctx.rop2KeyLatch);
  menu.setTouchPoint(tap2.x, tap2.y);
  const tail2 = menu.endRender();
  // S23-01: state-6 OK with a fresh SMS count opens consent 20 in place.
  assert.equal(tail2?.verdict, 'netmanage');
  assert.equal(menu.snapshot().netmanage?.netState, 20, 'host tap 2 at (220, 395) opens consent state 20');
  assert.equal(menu.isOpen(), true, 'the in-game menu keeps the frame');
});

test('B03 approved: option edits survive the data-management round trip', () => {
  // Native NetMenu_clearKey @0x6c8e4 state 4 CLR calls OptMenu_OnMsgOpen(1,7)
  // and OptMenu_synch @0x45a38 overwrites the before-values, so the APK drops
  // the edit at the later ifChangeThenSave @0x46724. Owner-approved deviation
  // ROP2-B03 keeps the dirty snapshot; the host branch is pinned in
  // tests/rop2-own-b03-options-persist.test.js.
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(4); // installed 4 (options)
  // Navigate to row 7 (Data Management)
  for (let i = 0; i < 7; i++) {
    menu.key('down');
  }
  assert.equal(menu.snapshot().sel, 7);
  // Open data management
  menu.key('OK');
  assert.ok(menu.snapshot().netmanage);
  assert.equal(menu.snapshot().netmanage.netState, 4);

  // CLR from netmanage returns netmanage-options intent
  const clrRes = menu.key('CLR');
  assert.equal(clrRes.verdict, 'netmanage');
  assert.deepEqual(clrRes.intent, { type: 'netmanage-options' });
  assert.equal(menu.snapshot().netmanage, null);

  // The menu model only exits the leaf; the native RAM value and the original
  // dirty snapshot stand so the ordinary Options close persists the edit.
  let opt = synchOptions(createRoP2Options());
  opt = cycleOption(opt, 0, 'right').state;
  assert.equal(ifChangeThenSave(opt).changed, true, 'options modified before netmanage');
  assert.equal(opt.values[0], 0, 'the edit itself is never rolled back');
});

test('S08-23 Any phone key dismisses system save-complete popup', () => {
  // SysMenu_KeyPressed @0x49dc8: 0x49dd0 bl SysMenu_KeyPressForSave @0x49a28
  // runs at the very beginning of the key handler before key filtering.
  // When saveStep === 1 (완료), 0x49a60 bl SysMenu_select(1) resets step to 0
  // and returns 1, dismissing the popup for ANY phone key.
  assert.equal(u32(0x49dd0), 0xebffff14, 'bl SysMenu_KeyPressForSave @0x49dd0');
  assert.equal(u32(0x49a40), 0xe3540001, 'cmp r4, #1 @0x49a40');
  assert.equal(u32(0x49a60), 0xebffffca, 'bl SysMenu_select @0x49a60');

  const testKeys = ['7', '9', '0', '#', '1', '3', 'left', 'right', 'up', 'down', 'OK', 'CLR'];
  for (const k of testKeys) {
    const m = createRoP2NativeMenu({ getContent: () => content });
    m.open(5); // System menu
    m.key('down'); // row 1: save
    assert.equal(m.snapshot().sel, 1);
    m.key('OK'); // start save
    assert.equal(m.snapshot().saveStep, 3);
    m.advanceSave(); // step 2
    assert.equal(m.snapshot().saveStep, 2);

    // Busy state swallows key
    const busyRes = m.key(k);
    assert.equal(busyRes.verdict, 'save-busy');
    assert.equal(m.snapshot().saveStep, 2);

    // Step 1: save complete popup up
    m.advanceSave();
    assert.equal(m.snapshot().saveStep, 1);

    // Any phone key dismisses the save message and resets saveStep to 0
    const ackRes = m.key(k);
    assert.equal(ackRes.verdict, 'save-ack', `key ${k} produces save-ack verdict`);
    assert.deepEqual(ackRes.intent, { type: 'save-ack' });
    assert.equal(m.snapshot().saveStep, 0, `key ${k} dismisses popup back to step 0`);
    assert.equal(m.snapshot().sel, 1, `row 1 remains selected after key ${k}`);
  }
});

test('S08-24 Vibration setting affects normal game shake events', () => {
  // Map_SetEffShake @0x5df7c:
  // 0x5dfa8: mov r0, #0x1f4 (500ms)
  // 0x5dfac: bl #0x7196c (SM_Vibrator)
  // SM_Vibrator @0x7196c:
  // 0x7197c: ldrb r3, [r2] (_isVibrator / option 5)
  // 0x71980: cmp r3, #0
  // 0x71984: bxeq lr (early out if OFF)
  assert.equal(u32(0x5dfa8), 0xe3a00f7d, 'mov r0, #0x1f4 @0x5dfa8');
  assert.equal(u32(0x5dfac), 0xeb004e6e, 'bl SM_Vibrator @0x5dfac');
  assert.equal(u32(0x7197c), 0xe5d23000, 'ldrb r3, [r2] (_isVibrator) @0x7197c');
  assert.equal(u32(0x71980), 0xe3530000, 'cmp r3, #0 @0x71980');
  assert.equal(u32(0x71984), 0x012fff1e, 'bxeq lr @0x71984');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });

  // Default options has option 5 (vibration) ON (1)
  assert.equal(s.rop2Options[5], 1);
  s.effects = [];
  s.setEffShake(5);
  const vibEffect = s.effects.find((e) => e.type === 'vibrate');
  assert.ok(vibEffect, 'vibrate effect emitted when vibration is ON');
  assert.equal(vibEffect.ms, 500);

  // Vibration turned OFF (0)
  s.rop2Options[5] = 0;
  s.effects = [];
  s.setEffShake(5);
  assert.equal(s.effects.filter((e) => e.type === 'vibrate').length, 0, 'vibrate suppressed when vibration is OFF');

  // Skipping suppresses shake and vibrate
  s.rop2Options[5] = 1;
  s.skipping = true;
  s.effects = [];
  s.setEffShake(5);
  assert.equal(s.effects.filter((e) => e.type === 'vibrate').length, 0, 'skipping suppresses vibrate');
});

test('S08-25 Title submenus and collection hub drawBack steps use continuous global frame count', () => {
  // GameMenu_drawBack @0x47fd4:
  // 0x4801c: bl MainFrame_Get (0x2e61c)
  // 0x48020: ldr r3, [r0] (reads global frame counter)
  // 0x48024: ands r3, r3, #1
  // 0x48028: beq #0x48384 (even frames branch past backdrop scanline/wave step)
  // MainFrame_Process @0x5bf9c counts every frame (wraps > 1000 to 0).
  assert.equal(u32(0x48024), 0xe2133001, 'ands r3, r3, #1 @0x48024');
  assert.equal(u32(0x48028), 0x0a0000d5, 'beq #0x48384 @0x48028');
  assert.equal(u32(0x5bfac), 0xe3530ffa, 'cmp r3, #0x3e8 @0x5bfac');
  assert.equal(u32(0x5bfb0), 0xe2833001, 'add r3, r3, #1 @0x5bfb0');

  // 1. Title submenus:
  // Waiting 199 vs 200 main-menu frames: next scheduled frame in Help is 200 (even) vs 201 (odd).
  function openHelpAfter(menuFrames) {
    const adapter = createRoP2TitleAdapter({
      ctx: { canvas: { width: 240, height: 400 }, save() {}, restore() {} },
      publish: () => {},
      gameTickMs: 50,
      content: () => content,
      assets: () => ({}),
    });
    adapter.mount();
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    adapter.tick(50 * menuFrames); // Frame 1 runs LoadFrame(5) + 1st MenuFrame_Render; total main-menu frames = menuFrames
    adapter.handleKey('down');
    adapter.handleKey('down');
    adapter.handleKey('OK');
    assert.equal(adapter.status().phase, 'help');
    return adapter;
  }

  // 199 main-menu frames -> next scheduled frame in Help is frame 200 (even).
  // Even frame advances lineFrm (0x48024).
  const titleA = openHelpAfter(199);
  ROP2_DRAW_BACK.lineFrm = 0;
  titleA.tick(50);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'even global frame (200) advances lineFrm to 1');

  // 200 main-menu frames -> next scheduled frame in Help is frame 201 (odd).
  // Odd frame does not advance lineFrm.
  const titleB = openHelpAfter(200);
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'odd global frame (201) leaves lineFrm at 0');

  // Direct globalFrame parameter into title.tick:
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50, 200);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'explicit even globalFrame (200) advances lineFrm');
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50, 201);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'explicit odd globalFrame (201) does not advance lineFrm');

  // 2. Collection hub:
  const hub = createRoP2CollectionHubAdapter({
    ctx: { canvas: { width: 240, height: 400 }, save() {}, restore() {} },
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => ({}),
  });
  assert.equal(hub.mount(), true);

  ROP2_DRAW_BACK.lineFrm = 0;
  hub.tick(50, 200);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'collection hub tick with even globalFrame advances lineFrm');

  ROP2_DRAW_BACK.lineFrm = 0;
  hub.tick(50, 201);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'collection hub tick with odd globalFrame does not advance lineFrm');
});

test('S08-26 Data management checks run save presence and displays state 5 prompt', () => {
  // NetMenu_select @0x6ca30: 0x6ca8c bl GameData_isExistKGData @0x40cd0
  // checks whether 'at' (run save) exists.
  // 0x6ca90: cmp r0, #0
  // 0x6ca94: beq 0x6cbf4 (if no save, branch to state 6)
  // 0x6ca98: mov r0, #5 (if save exists, branch to state 5)
  assert.equal(u32(0x6ca8c), 0xebff508f, 'bl GameData_isExistKGData @0x6ca8c');
  assert.equal(u32(0x6ca90), 0xe3500000, 'cmp r0, #0 @0x6ca90');
  assert.equal(u32(0x6ca94), 0x0a000056, 'beq 0x6cbf4 @0x6ca94');
  assert.equal(u32(0x6ca98), 0xe3a00005, 'mov r0, #5 @0x6ca98');

  // Without run save: state 4 OK -> state 6
  const sNoSave = createRoP2NetManage({ hasRunSave: false });
  const to6 = netManageKey(sNoSave, 'OK');
  assert.equal(to6.state.netState, 6);

  // With run save: state 4 OK -> state 5 (T_SKT[1], Yes/No prompt).
  // NetMenu_ChangeNetState(5) @0x6aa68 stores 1 to _isAskConn -> Yes selected.
  const sWithSave = createRoP2NetManage({ hasRunSave: true });
  const to5 = netManageKey(sWithSave, 'OK');
  assert.equal(to5.state.netState, 5);
  assert.equal(to5.state.cursor, 1, 'state 5 defaults cursor to Yes (1)');

  // State 5: Left/Right toggles cursor; CLR has no arm (6cfd8).
  const toggled = netManageKey(to5.state, 'left');
  assert.equal(toggled.state.cursor, 0, 'cursor toggles to No (0)');
  const toggledBack = netManageKey(toggled.state, 'right');
  assert.equal(toggledBack.state.cursor, 1, 'cursor toggles back to Yes (1)');
  const clrFrom5 = netManageKey(to5.state, 'CLR');
  assert.equal(clrFrom5.state.netState, 5, 'CLR is ignored on state 5');
  assert.equal(clrFrom5.effect, 'none');

  // State 5: OK on No (0) returns to state 4; OK on Yes (1) -> state 7
  const okNoFrom5 = netManageKey(toggled.state, 'OK');
  assert.equal(okNoFrom5.state.netState, 4);
  const okYesFrom5 = netManageKey(to5.state, 'OK');
  assert.equal(okYesFrom5.state.netState, 7);
  assert.equal(okYesFrom5.state.cursor, 0, 'state 7 defaults cursor to No (0)');

  // State 7: CLR is ignored; No -> 4; Yes -> 8 (DSP upload softlock).
  const clrFrom7 = netManageKey(okYesFrom5.state, 'CLR');
  assert.equal(clrFrom7.state.netState, 7, 'CLR is ignored on state 7');
  const okNoFrom7 = netManageKey(okYesFrom5.state, 'OK');
  assert.equal(okNoFrom7.state.netState, 4);
  const toggled7 = netManageKey(okYesFrom5.state, 'left');
  assert.equal(toggled7.state.cursor, 1);
  const okYesFrom7 = netManageKey(toggled7.state, 'OK');
  assert.equal(okYesFrom7.state.netState, 8, 'Yes starts DSP_Connect @0x32664');
  // ORIGINAL-BUG S23-02: state 8 ignores every key and touch forever.
  assert.equal(netManageKey(okYesFrom7.state, 'OK').state.netState, 8);
  assert.equal(netManageKey(okYesFrom7.state, 'CLR').state.netState, 8);
  assert.equal(netManageTap(okYesFrom7.state, 120, 200).state.netState, 8);

  // TwoSel touch interaction on state 5 (Yes is the default selection):
  // tapping No first moves the cursor; tapping the cursor row confirms.
  const tapNo = netManageTap(to5.state, 150, 290);
  assert.equal(tapNo.state.netState, 5);
  assert.equal(tapNo.state.cursor, 0, 'tap on 아니오 moves the cursor there');
  const tapNo2 = netManageTap(tapNo.state, 150, 290);
  assert.equal(tapNo2.state.netState, 4, 'second tap on 아니오 returns to state 4');
  const tapYes = netManageTap(to5.state, 50, 290);
  assert.equal(tapYes.state.netState, 7, 'tap on the already-selected 예 confirms to state 7');

  // Integration with createRoP2NativeMenu
  const menuWithSave = createRoP2NativeMenu({
    getContent: () => content,
    hasRunSave: () => true,
  });
  menuWithSave.open(4);
  for (let i = 0; i < 7; i += 1) menuWithSave.key('down');
  assert.equal(menuWithSave.snapshot().sel, 7);
  menuWithSave.key('OK'); // opens netmanage state 4
  assert.equal(menuWithSave.snapshot().netmanage.netState, 4);
  menuWithSave.key('OK'); // advances to state 5 because hasRunSave is true
  assert.equal(menuWithSave.snapshot().netmanage.netState, 5);
  assert.equal(menuWithSave.snapshot().netmanage.cursor, 1, 'in-game menu netmanage state 5 defaults to cursor 1 (Yes)');
});

test('S08-28 reproduce inherited grey instruction text on fast data-management entry', () => {
  // ORIGINAL-BUG P2-S08-28:
  // OptMenu_Render @0x49110 draws rows 0..7. Row 7 unselected sets pen to 0x4c4c4c
  // (0x49230 ldr r3, [pc, #0x36c] @0x495a4 = 0x4c4c4c, 0x49250 bl HF_SetColor).
  // NetMenu_drawBox @0x6abb8 draws T_SKT[0] without HF_SetColor (0x6ac4c bl HF_DrawTextAnchorH2).
  // Up then OK without intervening render leaves pen 0x4c4c4c on every state 4 frame.
  assert.equal(u32(0x495a4), 0x4c4c4c, 'OptMenu unselected row color 0x4c4c4c @0x495a4');
  assert.equal(u32(0x49250), 0xeb00267e, 'bl HF_SetColor @0x49250');
  assert.equal(u32(0x6ac4c), 0xebffa94d, 'bl HF_DrawTextAnchorH2 @0x6ac4c');
  assert.equal(u32(0x493b8), 0x03e034ff, 'mvneq r3, #0xff000000 @0x493b8');
  assert.equal(u32(0x6c8e4), 0xebff691d, 'bl OptMenu_OnMsgOpen @0x6c8e4');

  // Scenario A: Fast entry (render at row 0 -> Up to row 7 -> OK without render)
  const menuFast = createRoP2NativeMenu({ getContent: () => content });
  menuFast.open(4); // Options
  menuFast.beginRender(); // Renders with row 0 selected; row 7 unselected leaves #4c4c4c
  menuFast.key('up'); // Cursor moves to row 7, but no render yet!
  assert.equal(menuFast.snapshot().sel, 7);
  menuFast.key('OK'); // Enters netmanage state 4
  assert.ok(menuFast.snapshot().netmanage);
  assert.equal(menuFast.snapshot().netmanage.netState, 4);
  assert.equal(menuFast.snapshot().netmanage.fontColor, '#4c4c4c', 'fast entry inherits grey pen');

  const fastDraw = describeRoP2MenuDraw(menuFast.snapshot(), { inventory: [] }, content);
  const fastLabels = fastDraw.draws.filter((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(fastLabels.length > 0);
  assert.equal(fastLabels[0].color, '#4c4c4c', 'inherited grey text rendered');

  // Scenario B: Ordinary entry (render with row 7 selected -> OK)
  const menuNormal = createRoP2NativeMenu({ getContent: () => content });
  menuNormal.open(4);
  menuNormal.key('up'); // Cursor moves to row 7
  menuNormal.beginRender(); // Renders with row 7 selected; leaves pen #ffffff
  menuNormal.key('OK'); // Enters netmanage state 4
  assert.ok(menuNormal.snapshot().netmanage);
  assert.equal(menuNormal.snapshot().netmanage.netState, 4);
  assert.equal(menuNormal.snapshot().netmanage.fontColor ?? '#ffffff', '#ffffff', 'normal entry has white pen');

  const normalDraw = describeRoP2MenuDraw(menuNormal.snapshot(), { inventory: [] }, content);
  const normalLabels = normalDraw.draws.filter((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(normalLabels.length > 0);
  assert.equal(normalLabels[0].color, '#ffffff', 'white text rendered');

  // Secondary standalone planner verifies fontColor attribute
  const planGrey = describeRoP2NetManageDraw({ netState: 4, fontColor: '#4c4c4c', bodyText: '1. 데이타 저장하기' });
  const greyText = planGrey.draws.find((d) => d.kind === 'text' && d.text.includes('데이타 저장하기'));
  assert.equal(greyText.color, '#4c4c4c');

  const planWhite = describeRoP2NetManageDraw({ netState: 4, fontColor: '#ffffff', bodyText: '1. 데이타 저장하기' });
  const whiteText = planWhite.draws.find((d) => d.kind === 'text' && d.text.includes('데이타 저장하기'));
  assert.equal(whiteText.color, '#ffffff');

  // Host dispatch timing: title overlay uses real paintRoP2TitleOptions
  const bankCMENU = Array(25).fill(null).map((_, i) => (i === 23 || i === 24 ? { width: 5, height: 7 } : { width: 1, height: 1 }));
  const hostCtx = vm.createContext({
    rop2OptOverlay: null,
    rop2: { content, session: { getRoP2Options: () => null } },
    describeRoP2NetManageDraw,
    describeRoP2OptMenuDraw,
    validateRoP2SecondaryAssets,
    rop2SecondaryDims: () => ({ banks: { CMENU: bankCMENU } }),
    rop2MenuArt: { banks: { CMENU: bankCMENU }, sprites: { M_SUB: null }, spriteImages: { M_SUB: [] }, font: null },
    rop2Host: { title: { paintMenuFrameBack: () => true }, saves: { hasRunSave: () => true, readSmsAgreeCount: () => 0 } },
    renderer: { ctx: { save() {}, restore() {}, fillRect() {}, clearRect() {} } },
    paintRoP2HostBackdrop: () => ({}),
    ROP2_OPTMENU,
    paintRoP2HostSubTitle: () => ({}),
    paintRoP2SecondaryPlan: () => ({}),
    paintRoP2HostCancel: () => ({}),
    canvas: { dataset: {}, width: 240, height: 400 },
    createRoP2NetManage,
    optMenuKeyVerdict,
    secondaryCursorShift,
    closeRoP2TitleOptions: () => {},
    cycleRoP2TitleOption: () => {},
    applyRoP2TitleNetManage: () => {},
    netManageKey: () => {},
    netManageBodyPen: () => '#ffffff',
    rop2GetSmsCount: () => 0,
    ROP2_SUBTITLE_PHASE: { cell: 0 },
  });
  vm.runInContext(fnSource('paintRoP2TitleOptions'), hostCtx);
  vm.runInContext(fnSource('rop2TitleOptionsKey'), hostCtx);

  // Fast Up + OK with 16ms display-only pump: renderedSel stays 0, enters state 4 with #4c4c4c
  hostCtx.rop2OptOverlay = { sel: 0, renderedSel: 0, state: synchOptions(createRoP2Options(null)) };
  hostCtx.paintRoP2TitleOptions({ scheduled: true }); // initial scheduled frame
  assert.equal(hostCtx.rop2OptOverlay.renderedSel, 0);
  const rMove = hostCtx.rop2TitleOptionsKey('up');
  assert.equal(rMove, 'options:move');
  assert.equal(hostCtx.rop2OptOverlay.sel, 7);
  hostCtx.paintRoP2TitleOptions({ scheduled: false }); // 16-ms rAF display-only pump frame
  assert.equal(hostCtx.rop2OptOverlay.renderedSel, 0, 'presentation-only paint must not advance renderedSel');
  const rNet = hostCtx.rop2TitleOptionsKey('OK');
  assert.equal(rNet, 'options:net-manage');
  assert.equal(hostCtx.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'host fast Up+OK inherits grey pen');

  // Delayed sequence: scheduled pump frame runs while on row 7, updates renderedSel to 7 -> white
  hostCtx.rop2OptOverlay = { sel: 0, renderedSel: 0, state: synchOptions(createRoP2Options(null)) };
  hostCtx.paintRoP2TitleOptions({ scheduled: true });
  hostCtx.rop2TitleOptionsKey('up');
  hostCtx.paintRoP2TitleOptions({ scheduled: true }); // scheduled native frame while on row 7
  assert.equal(hostCtx.rop2OptOverlay.renderedSel, 7);
  hostCtx.rop2TitleOptionsKey('OK');
  assert.equal(hostCtx.rop2OptOverlay.netmanage.fontColor ?? '#ffffff', '#ffffff', 'scheduled render leaves white pen');

  // In-game menu key queue and presentation-only paint test:
  const menuQueue = createRoP2NativeMenu({ getContent: () => content });
  menuQueue.open(4);
  menuQueue.beginRender({ scheduled: true }); // scheduled native frame at row 0
  assert.equal(menuQueue.snapshot().renderedSel, 0);

  // Fast sequence in key queue: Up key moves cursor, presentation-only render (scheduled: false)
  // does not advance renderedSel; then OK key confirms immediately and inherits grey #4c4c4c
  menuQueue.key('up');
  assert.equal(menuQueue.snapshot().sel, 7);
  menuQueue.beginRender({ scheduled: false }); // presentation-only render from key callback
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'in-game presentation-only render retains renderedSel 0');
  menuQueue.key('OK');
  assert.equal(menuQueue.snapshot().netmanage.fontColor, '#4c4c4c', 'in-game fast key sequence inherits grey pen');

  // Allow one scheduled NetMenu frame: while netmanage owns the frame, renderedSel MUST NOT change to 7!
  menuQueue.beginRender({ scheduled: true });
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'NetMenu scheduled frame must not overwrite renderedSel');

  // Queued CLR+OK before an Options frame: NetMenu_clearKey @0x6c8e4 calls OptMenu_OnMsgOpen without render
  menuQueue.key('CLR');
  assert.equal(menuQueue.snapshot().netmanage, null);
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'renderedSel stays 0 after NetMenu CLR');
  menuQueue.key('OK');
  assert.equal(menuQueue.snapshot().netmanage.fontColor, '#4c4c4c', 'immediate re-entry retains grey pen #4c4c4c');

  // Delayed sequence: scheduled frame (scheduled: true) runs after Up key before OK
  const menuDelayed = createRoP2NativeMenu({ getContent: () => content });
  menuDelayed.open(4);
  menuDelayed.beginRender({ scheduled: true });
  menuDelayed.key('up');
  menuDelayed.beginRender({ scheduled: true }); // scheduled frame while on row 7
  assert.equal(menuDelayed.snapshot().renderedSel, 7, 'in-game scheduled frame advances renderedSel to 7');
  menuDelayed.key('OK');
  assert.equal(menuDelayed.snapshot().netmanage.fontColor ?? '#ffffff', '#ffffff', 'in-game delayed sequence has white pen');
});

test('S08-V01 Collection keyword scrollbar handles lower arrow tap', () => {
  // MenuFrame_touchScrollBar @0x61820:
  // 0x61838: sub r4, r0, #4 (x - 4)
  // 0x61850: sub r3, r7, #0x90000 (y - 9)
  // 0x61860: mov r8, #0xa (width 10)
  // 0x61864: mov sl, #0x14 (height 20)
  // 0x61880: sub r7, r7, #0xb (y - 11 + len)
  assert.equal(u32(0x61838), 0xe2404004, 'sub r4, r0, #4 @0x61838');
  assert.equal(u32(0x61860), 0xe3a0800a, 'mov r8, #0xa @0x61860');
  assert.equal(u32(0x61864), 0xe3a0a014, 'mov sl, #0x14 @0x61864');
  assert.equal(u32(0x61880), 0xe247700b, 'sub r7, r7, #0xb @0x61880');

  const ds = {};
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { ds[k] = String(v); },
    content: () => content,
    assets: () => ({}),
    session: {
      game: { switches: new Uint8Array(100) },
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  hub.mount();
  // Open keyword view: on hub, navigate down to keywords (row 2) and press OK
  hub.handleKey('down');
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 2);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().sel, 0); // page 0

  // Lower scrollbar arrow at (222, 255) advances page to 32
  const tapLower = hub.handlePointer(222, 255);
  assert.equal(tapLower, 'move');
  assert.equal(hub.status().sel, 32, 'tapping lower scrollbar arrow advances to page 1 (sel 32)');

  // Tapping lower arrow again wraps modulo pages back to 0
  hub.tick(50); // one pending point per rendered frame (MainFrame_setTouchPoint @0x5be18)
  const tapLowerWrap = hub.handlePointer(222, 255);
  assert.equal(tapLowerWrap, 'move');
  assert.equal(hub.status().sel, 0, 'tapping lower arrow wraps back to page 0 (sel 0)');
});

test('S08-V02 Main-menu selection animation draws cell before advancing', () => {
  // MenuFrame_Render @0x63e24:
  // 0x63eec: bl SP_drawSprite (@0x71fc4) draws current sprite cell
  // 0x63ef0: add r0, r0, #1 advances returned cell
  // 0x63ef4: strb r0, [r6, r4] stores cell + 1
  // 0x63f80: cmp r3, r1, asr #24 compares cell against maxFrame (21)
  // 0x63f88: mov r1, #1 (selectedStatic)
  // 0x63f8c: bl MenuFrame_setMainSprMotion (@0x610e8)
  assert.equal(u32(0x63eec), 0xeb003834, 'bl SP_drawSprite @0x63eec');
  assert.equal(u32(0x63ef0), 0xe2800001, 'add r0, r0, #1 @0x63ef0');
  assert.equal(u32(0x63ef4), 0xe7c60004, 'strb r0, [r6, r4] @0x63ef4');
  assert.equal(u32(0x63f88), 0xe3a01001, 'mov r1, #1 @0x63f88');
  assert.equal(u32(0x63f8c), 0xebfff455, 'bl MenuFrame_setMainSprMotion @0x63f8c');

  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');

  // Move cursor down to row 1 (Options)
  adapter.handleKey('down');
  assert.equal(adapter.status().cursor, 1);

  // Native draws cells 0..20 (21 animation frames) during selectIn action 4, then settles on static action 5 cell 0
  for (let t = 1; t <= 21; t += 1) {
    adapter.tick(50);
    const row1 = adapter.plan().draws.filter((d) => d.sprite === 'MAIN')[1];
    assert.equal(row1.action, 4, `tick ${t} draws selectIn action 4`);
    assert.equal(row1.cell, t - 1, `tick ${t} draws cell ${t - 1}`);
  }

  // Tick 22: selectIn animation completed, settled on selectedStatic (action 5) cell 0
  adapter.tick(50);
  const row1Settled = adapter.plan().draws.filter((d) => d.sprite === 'MAIN')[1];
  assert.equal(row1Settled.action, 5, 'tick 22 draws selectedStatic action 5');
  assert.equal(row1Settled.cell, 0, 'tick 22 draws cell 0');
});

test('S08-18 NetMenu states 4 and 6 dispatch any screen tap to OK, including subtitle zone (120, 110)', () => {
  // NetMenu_checkTouchPoint @0x6a368:
  // Jump table @0x6a388 cases 4 and 6 jump to 0x6a654:
  // 0x6a654: mvn r0, #4 (0xe3e00004) -> key -5 (OK)
  // 0x6a658: bl MainFrame_KeyPressed (0xebffc475)
  // Neither state checks coordinates: any point on screen posts OK.
  assert.equal(u32(0x6a654), 0xe3e00004, 'mvn r0, #4 @0x6a654');
  assert.equal(u32(0x6a658), 0xebffc475, 'bl MainFrame_KeyPressed @0x6a658');

  // Verify secondarySubtitleAt covers (120, 110)
  assert.equal(secondarySubtitleAt(120, 110), true, '(120, 110) falls in secondary subtitle zone');

  // Reducer advances state 4 -> 6 -> 20 on tap at (120, 110)
  const tap4 = netManageTap({ netState: 4 }, 120, 110);
  assert.equal(tap4.state.netState, 6, 'tap at (120, 110) on state 4 advances to state 6');
  const tap6 = netManageTap({ netState: 6 }, 120, 110);
  assert.equal(tap6.state.netState, 20, 'tap at (120, 110) on state 6 advances to state 20');

  // Title host rop2TitleOptionsTap executes netManageTap without phantom subtitle guard
  const ctx = vm.createContext({
    rop2OptOverlay: { netmanage: { netState: 4 } },
    rop2Host: { audio: { noteGesture() {} } },
    netManageTap,
    secondarySubtitleAt,
    paintRoP2TitleOptions() {},
    closeRoP2TitleOptions() {},
  });
  vm.runInContext(fnSource('applyRoP2TitleNetManage'), ctx);
  vm.runInContext(fnSource('rop2TitleOptionsTap'), ctx);

  const res1 = vm.runInContext('rop2TitleOptionsTap(120, 110)', ctx);
  assert.equal(res1, 'options:netmanage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6, 'host tap at (120, 110) advances state 4 to 6');

  const res2 = vm.runInContext('rop2TitleOptionsTap(120, 110)', ctx);
  assert.equal(res2, 'options:netmanage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 20, 'host tap at (120, 110) advances state 6 to 20');
});

test('S08-15 SysMenu save advances only from scheduled render, not input-triggered repaints', async () => {
  // SysMenu_ProcessSave @0x46514:
  // 0x4652c: cmp r3, #3
  // 0x465ac: mov r3, #2 (strb r3, [r2] -> sets step 2, no save yet)
  // 0x46534: cmp r3, #2
  // 0x4659c: bl GameData_SaveGame (@0x41750)
  // 0x46590: mov r2, #1 (strb r2, [r3] -> sets step 1)
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac');
  assert.equal(u32(0x46534), 0xe3530002, 'cmp r3, #2 @0x46534');
  assert.equal(u32(0x4659c), 0xebffec6b, 'bl GameData_SaveGame @0x4659c');
  assert.equal(u32(0x46590), 0xe3a02001, 'mov r2, #1 @0x46590');

  // SysMenu_Render @0x49c04 calls SysMenu_ProcessSave @0x46514:
  assert.equal(u32(0x49c04), 0xebfff242, 'bl SysMenu_ProcessSave in SysMenu_Render @0x49c04');

  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5); // SysMenu
  menu.key('down'); // row 1 (Save)

  let writes = 0;
  let rop2MenuSaveRunner = null;
  const canvas = { dataset: {} };

  function executeRoP2MenuIntent(intent) {
    if (intent?.facade === 'saveProfile') {
      rop2MenuSaveRunner = () => {
        const tick = menu.advanceSave();
        if (tick.effect) { writes += 1; }
      };
    }
  }

  const ctx = vm.createContext({
    rop2: {
      session: { snapshot: () => ({ error: false }) },
      renderRoom: async () => null,
      content,
      routeGameMenuCharRoster: () => [],
    },
    rop2Menu: menu,
    rop2MenuOpt: null,
    rop2Host: {
      audio: { handle() {} },
      saves: { saveRun: () => { writes += 1; return true; } },
    },
    publishRoP2BandAudit() {},
    syncRoP2MenuChrome() {},
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    runDigest: () => ({ ok: true }),
    rop2Status() {},
    canvas,
    ensureRoP2MenuArt: async () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    renderer: { ctx: { globalAlpha: 1, fillRect() {}, drawImage() {} } },
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 0, w: 0, h: 0 } },
    describeRoP2MenuDraw: () => ({ draws: [] }),
    paintRoP2Menu: () => ({ leaf: {}, text: [] }),
    executeRoP2MenuIntent,
    readKeywords: () => [],
    keywordSwitches: new Map(),
    keywordSwitchEnabled: () => true,
    rop2KeywordAccessBytes: () => [],
    rop2MenuOptValues: () => [],
    rop2MiniMapExtras: () => ({}),
    rop2ProfileSwitchOf: () => 0,
    validateRoP2MenuAssets: () => {},
    roP2MenuBandAudit: () => ({}),
  });

  vm.runInContext(fnSource('renderRoP2MenuFrame'), ctx);
  vm.runInContext(fnSource('rop2MenuScheduledStep'), ctx);
  vm.runInContext(fnSource('rop2MenuSaveCommitFrame'), ctx);

  // Input 1: OK confirms save, setting saveStep to 3
  const res1 = menu.key('OK');
  executeRoP2MenuIntent(res1.intent);
  ctx.rop2MenuSaveRunner = rop2MenuSaveRunner;
  await vm.runInContext('renderRoP2MenuFrame()', ctx);
  assert.equal(menu.snapshot().saveStep, 3, 'input-triggered repaint does not advance saveStep');
  assert.equal(writes, 0, 'writes count remains 0');

  // Input 2: '#' delivered in same frame (0 scheduled ticks elapsed)
  const res2 = menu.key('#');
  executeRoP2MenuIntent(res2.intent);
  ctx.rop2MenuSaveRunner = rop2MenuSaveRunner;
  await vm.runInContext('renderRoP2MenuFrame()', ctx);
  assert.equal(menu.snapshot().saveStep, 3, 'second input in same frame does not consume save dwell');
  assert.equal(writes, 0, 'writes count remains 0');

  // Scheduled frame tick 1: advances 3 -> 2 (저장중 stands, no write yet)
  ctx.rop2MenuSaveRunner = rop2MenuSaveRunner;
  vm.runInContext('rop2MenuScheduledStep();', ctx);
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: true })', ctx);
  assert.equal(menu.snapshot().saveStep, 2, 'scheduled frame tick 1 advances saveStep to 2');
  assert.equal(writes, 0, 'writes count remains 0');

  // Scheduled frame tick 2: advances 2 -> 1, executes save runner
  ctx.rop2MenuSaveRunner = rop2MenuSaveRunner;
  vm.runInContext('rop2MenuScheduledStep();', ctx);
  await vm.runInContext('renderRoP2MenuFrame({ scheduled: true })', ctx);
  assert.equal(menu.snapshot().saveStep, 1, 'scheduled frame tick 2 advances saveStep to 1');
  assert.equal(writes, 1, 'save write performed on scheduled frame tick 2');
});







