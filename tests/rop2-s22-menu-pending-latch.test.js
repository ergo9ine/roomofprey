/** Pack-2 Surface S22: Menu and title pending-point latch and frame boundary.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_SetElementFunc @0x45ce4 installs MainFrame_ElementPointXY @0x5bec8.
 *  - MenuFrame_SetElementFunc @0x633c4 tails MainFrame_ElementPointXY @0x63410.
 *  - MainFrame_setTouchPoint @0x5be18 refuses another point when pending signed X > 0.
 *  - GameMenu_checkTouchPoint @0x47208 consumes the point during the menu frame
 *    and ends with MainFrame_initTouchPoint @0x472d4.
 *  - MenuFrame_checkTouchPoint @0x63244 consumes the point during the title menu
 *    frame and ends with MainFrame_initTouchPoint @0x63324.
 *
 * Parity rule (S22-07):
 *  Every owner installed with MainFrame_ElementPointXY stores the tap into the
 *  pending latch, refusing subsequent positive-X taps before consumption.
 *  The owner frame consumes the pending point exactly once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Function ${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Function ${name} body is not closed`);
}

function makeMenuHarness(customSrc = appSrc, { wireLatch = true, menuHost = {}, hasSave = false } = {}) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({
    ...(wireLatch ? {
      keyLatch: latch,
      onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    } : {}),
    ...menuHost,
  });
  let gameStarted = true;

  const titleCtx = {
    publish(k, v) { dataset[k] = String(v); },
    gameTickMs: 50,
    session: { titleActivate() {}, titleHasSave: () => hasSave, titleOnPhase() {} },
    ...(wireLatch ? {
      keyLatch: latch,
      onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    } : {}),
  };
  const title = createRoP2TitleAdapter(titleCtx);
  title.mount();

  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    createRoP2KeyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    get rop2GameStarted() { return gameStarted; },
    set rop2GameStarted(v) { gameStarted = v; },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2OptOverlay: false,
    rop2CollectionHub: { status: () => ({ mounted: false }) },
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title,
    },
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    document: { getElementById: () => null },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400
      ? { key: 'CLR', action: 'notebook' } : null),
    rop2MenuTouchBusy: false,
    rop2: { session: { snapshot: () => ({ wait: null, queue: [] }) } },
  };

  const fns = [
    extractFunction(customSrc, 'routeRoP2LogicalTap'),
  ];
  if (customSrc.includes('function rop2MenuTouchFrame')) {
    fns.push(extractFunction(customSrc, 'rop2MenuTouchFrame'));
  }
  if (customSrc.includes('function rop2PreGameTouchFrameHead')) {
    fns.push(extractFunction(customSrc, 'rop2PreGameTouchFrameHead'));
  }

  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    if (typeof rop2MenuTouchFrame === 'function') this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    if (typeof rop2PreGameTouchFrameHead === 'function') this.rop2PreGameTouchFrameHead = rop2PreGameTouchFrameHead;
    `,
    sandbox,
  );

  return {
    sandbox,
    latch,
    dataset,
    menu,
    title,
    set gameStarted(v) { gameStarted = v; },
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepMenuFrame() {
      if (typeof sandbox.rop2MenuTouchFrame === 'function') {
        const parked = sandbox.rop2TakeTouchPoint(sandbox.rop2KeyLatch);
        if (parked) await sandbox.rop2MenuTouchFrame(parked.x, parked.y);
      }
    },
    stepPreGameFrame() {
      if (typeof sandbox.rop2PreGameTouchFrameHead === 'function') {
        sandbox.rop2PreGameTouchFrameHead();
      }
    },
  };
}

test('S22-07: in-game notebook retains first tap (70,200) and drops second (100,200) before frame', async () => {
  const h = makeMenuHarness();
  h.menu.open();
  assert.equal(h.menu.isOpen(), true);
  // Root notebook tab is 0 (first tab / item leaf)
  assert.equal(h.menu.snapshot().tab, 0);

  // First tap on tab 1 zone (70, 200)
  await h.tap(70, 200);
  assert.equal(h.dataset.rop2SoftkeyTap, '70,200:menu:touch-pending');
  // Latch is occupied, but menu has NOT processed yet (awaits frame)
  assert.equal(h.menu.snapshot().tab, 0);

  // Second tap on tab 2 zone (100, 200) before frame
  await h.tap(100, 200);
  assert.equal(h.dataset.rop2SoftkeyTap, '100,200:menu:touch-dropped');
  assert.equal(h.menu.snapshot().tab, 0);

  // Owner frame consumes pending touch
  await h.stepMenuFrame();

  // Tab 1 was selected; tab 2 was dropped and never selected
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.dataset.rop2SoftkeyTap, '70,200:menu-strip-tab-move');
});

test('S22-07: title menu retains first tap (105,164) and drops second (121,184) before frame', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.title.status().cursor, 0);

  // First tap on row 1 zone (105, 164)
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.equal(h.title.status().cursor, 0, 'cursor unchanged before frame');

  // Second tap on row 2 zone (121, 184) before frame
  await h.tap(121, 184);
  assert.equal(h.dataset.rop2SoftkeyTap, '121,184:title:touch-dropped');
  assert.equal(h.title.status().cursor, 0);

  // Frame consumes first tap
  h.stepPreGameFrame();
  assert.equal(h.title.status().cursor, 1, 'row 1 selected');
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:move');
});

test('S22-06: keyword list ignores the world right-softkey corner (220,384)', async () => {
  const h = makeMenuHarness();
  h.menu.open(2);
  assert.equal(h.menu.state.overview, false, 'keyword leaf is installed');

  await h.tap(220, 384); // world right-softkey corner, not the keyword band
  assert.equal(h.dataset.rop2SoftkeyTap, '220,384:menu:touch-pending',
    'the router stores the press for the GameMenu owner instead of synthesising CLR');
  assert.equal(h.menu.state.overview, false, 'no press-time CLR');
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false,
    'KeywordMenu_checkTouchPoint @0x5a580 has no corner zone: the leaf stays open');
  assert.equal(h.menu.state.installed, 2);

  await h.tap(220, 391); // the keyword band y=391..399
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true,
    'only the y=391..399 band reaches KeywordMenu_KeyClear and backs out');
});

test('S22-07 base comparison: at base commit, both taps execute immediately and end on second selection', async () => {
  const baseSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8')
    .replace(
      /const verdict = rop2SetTouchPoint\(rop2KeyLatch, lx, ly\)\s*\? 'menu:touch-pending' : 'menu:touch-dropped';[\s\S]*?return;\n {6}\}/,
      `const res = rop2Menu.touch(lx, ly);\n        canvas.dataset.rop2SoftkeyTap = \`\${lx},\${ly}:menu-\${res.verdict}\`;\n        return;\n      }`,
    );

  const baseHarness = makeMenuHarness(baseSrc);
  baseHarness.menu.open();

  await baseHarness.tap(70, 200);
  assert.equal(baseHarness.menu.snapshot().tab, 1, 'at base, first tap changes cursor immediately');

  await baseHarness.tap(100, 200);
  assert.equal(baseHarness.menu.snapshot().tab, 2, 'at base, second tap immediately changes cursor to tab 2');
});

test('S22-07 owner handoff: leaf install clears pending touch point (root -> leaf sequence)', async () => {
  const h = makeMenuHarness();
  h.menu.open();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.state.overview, true, 'root notebook is open');

  // Tap on cancel band (220, 391) stores a pending point for the menu
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'pending touch is latched');

  // OK key installs the item leaf (overview = false).
  // Native MainFrame_ElementPointXY @0x5bec8 calls MainFrame_initTouchPoint,
  // clearing the pending touch point upon installing the new element.
  h.menu.key('OK');
  assert.equal(h.menu.state.overview, false, 'item leaf is installed');
  assert.equal(h.latch.touch, null, 'installing leaf clears the pending touch point');

  // Next menu frame does not consume stale touch
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false, 'leaf stays open instead of bouncing back to overview');
});

test('S22-07 owner handoff: title phase transitions clear pending touch point', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Park a pending tap
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked');

  // Transitioning phase clears pending touch
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.latch.touch, null, 'title phase transition clears pending touch');
});

test('S22-07 owner handoff base comparison: without latch clearing, pending cancel bounces leaf back to overview', async () => {
  // At base commit, createRoP2NativeMenu was not wired with keyLatch, so leaf install
  // did not clear the pending touch point.
  const h = makeMenuHarness(appSrc, { wireLatch: false });
  h.menu.open();
  assert.equal(h.menu.state.overview, true);

  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null);

  h.menu.key('OK');
  assert.equal(h.menu.state.overview, false);
  // Without latch wiring, pending point remains in latch
  assert.notEqual(h.latch.touch, null, 'at base, leaf install failed to clear pending point');

  // Frame consumes stale point as cancel, bouncing back to overview
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, 'at base, stale tap bounces back to overview');
});

test('S22-07: SysMenu help and quit stay open on next frame with parked tap (HelpMenu_OnMsgOpen @0x46148, QuitGame_OnMsgOpen @0x45bd8)', async () => {
  const h = makeMenuHarness();
  h.menu.open(5); // SysMenu (tab 5)
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.state.overview, false);
  assert.equal(h.menu.state.installed, 5);

  // 1. Help: select row 2 ('help')
  h.menu.move('down');
  h.menu.move('down');
  assert.equal(h.menu.state.sel, 2);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Confirm ('OK') opens help
  h.menu.confirm();
  assert.notEqual(h.menu.state.help, null, 'help is open');
  assert.equal(h.latch.touch, null, 'HelpMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame does not shut help with stale tap
  await h.stepMenuFrame();
  assert.notEqual(h.menu.state.help, null, 'help stays open on next frame');

  // Back out of help
  h.menu.key('CLR');
  assert.equal(h.menu.state.help, null);

  // 2. Quit: select row 3 ('quit')
  h.menu.move('down');
  assert.equal(h.menu.state.sel, 3);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Confirm ('OK') opens quit popup
  h.menu.confirm();
  assert.notEqual(h.menu.state.quitV, null, 'quit popup is open');
  assert.equal(h.latch.touch, null, 'QuitGame_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame does not close quit popup
  await h.stepMenuFrame();
  assert.notEqual(h.menu.state.quitV, null, 'quit popup stays open on next frame');
});

test('S22-07: CharInfo and KeywordDsc entry by key clears latch and keeps sub-screen (CharInfoMenu_OnMsgOpen @0x2f53c, KeywordDscMenu_OnMsgOpen @0x59410)', async () => {
  const h = makeMenuHarness(appSrc, {
    menuHost: {
      getCharRoster: () => [0, 1],
      getContent: () => ({ keywords: [{ id: 1, category: 0 }], profiles: [{ id: 10, char: 0 }] }),
      getKeywordSwitch: () => 1,
      isKeywordEnabled: () => true,
    },
  });

  // 1. CharInfo: open menu at tab 1 (CharMenu)
  h.menu.open(1);
  assert.equal(h.menu.state.installed, 1);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Press OK to enter CharInfo
  h.menu.confirm();
  assert.equal(h.menu.state.sub, 'char-info', 'char-info sub-screen open');
  assert.equal(h.latch.touch, null, 'CharInfoMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame keeps char-info
  await h.stepMenuFrame();
  assert.equal(h.menu.state.sub, 'char-info', 'char-info stays open');

  // 2. KeywordDsc: open menu at tab 2 (KeywordMenu)
  h.menu.open(2);
  h.menu.syncExternal({ kwAccess: [2, 2, 2, 2] });
  assert.equal(h.menu.state.installed, 2);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Press OK on keyword enters keyword-dsc
  h.menu.confirm();
  assert.equal(h.menu.state.sub, 'keyword-dsc', 'keyword-dsc sub-screen open');
  assert.equal(h.latch.touch, null, 'KeywordDscMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame keeps keyword-dsc
  await h.stepMenuFrame();
  assert.equal(h.menu.state.sub, 'keyword-dsc', 'keyword-dsc stays open');
});

test('S22-07: title confirm->start by key clears pending latch (StartMenu_OnMsgOpen(0) @0x75610 / ElementPointXY)', async () => {
  const h = makeMenuHarness(appSrc, { hasSave: true });
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Enter start phase
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');

  // Select new game (opens confirm popup)
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'confirm');

  // Park a tap before answering
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Answer "아니오" (No) by key: confirmResolve(false) returns to 'start'
  // Native: NewGame_KeyPressed @0x75610 tails StartMenu_OnMsgOpen(0) -> ElementPointXY
  h.title.handleKey('right'); // cursor to 아니오
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.latch.touch, null, 'answering No to return to start clears pending latch');
});

test('S22-07: CLR in title menu phase keeps a parked tap (MenuFrame_KeyPressed @0x63980 swallows CLR)', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Park a tap in menu phase
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked');

  // CLR is swallowed in menu phase
  const res = h.title.handleKey('CLR');
  assert.equal(res, 'none', 'CLR produces no action in title menu');
  assert.notEqual(h.latch.touch, null, 'parked tap is preserved and NOT lost');
  assert.equal(h.latch.touch.x, 105);
  assert.equal(h.latch.touch.y, 164);
});

test('S22-07: cash success OK clears pending latch and keeps shop screen (NetMenu_KeyPressed @0x6d004 -> NetMenu_OnStateMsgOpen @0x6c934 / ElementPointXY)', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;

  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Navigate to cash shop (row 4)
  h.title.handleKey('down');
  h.title.handleKey('down');
  h.title.handleKey('down');
  h.title.handleKey('down');
  assert.equal(h.title.status().cursor, 4);
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'cash');
  assert.equal(h.title.status().cash.screen, 'shop');

  // shop -> detail -> confirmA -> confirmB -> pending -> tick -> success
  h.title.handleKey('OK'); // -> detail
  assert.equal(h.title.status().cash.screen, 'detail');
  h.title.handleKey('OK'); // -> confirmA
  assert.equal(h.title.status().cash.screen, 'confirmA');
  h.title.handleKey('OK'); // -> confirmB
  assert.equal(h.title.status().cash.screen, 'confirmB');
  assert.equal(h.title.status().cash.cashBuy, 0); // starts on 아니오
  h.title.handleKey('right'); // toggle to 예
  assert.equal(h.title.status().cash.cashBuy, 1);
  h.title.handleKey('OK'); // -> pending
  assert.equal(h.title.status().cash.screen, 'pending');

  h.title.tick(50);
  h.title.tick(50);
  assert.equal(h.title.status().cash.screen, 'success');

  // Park tap while on success screen
  await h.tap(120, 150);
  assert.equal(h.dataset.rop2SoftkeyTap, '120,150:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // OK on success screen returns to shop
  // Native: NetMenu_KeyPressed @0x6d004 tails NetMenu_OnStateMsgOpen(1,30)
  // which rejoins 0x6c94c -> NetMenu_SetElementFunc -> MainFrame_ElementPointXY -> MainFrame_initTouchPoint
  h.title.handleKey('OK');
  assert.equal(h.latch.touch, null, 'returning to shop from success popup clears pending latch');

  // Step pre-game frame: with latch cleared, the shop screen is preserved and stale tap does not activate detail
  h.stepPreGameFrame();
  h.title.tick(50);
  assert.equal(h.title.status().cash.screen, 'shop', 'screen remains shop after pre-game frame');
});

