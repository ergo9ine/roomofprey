/** S08-V01: the System sheet ignores cancel and row touches while opening.
 *
 *  Native SysMenu_KeyPressed 0x59600 calls GameMenu_isMovingPaperMot 0x520b4
 *  first (0x59608) and a nonzero result branches to the plain return at
 *  0x59750 before the -16 dispatch. SysMenu_OnMsgOpen 0x555cc starts a normal
 *  open with paper motion 9 (@0x55698..0x5569c), which is a moving motion in
 *  the 0x520b4 table. SysMenu_Render 0x5700c compares the paper with 0x0d at
 *  0x57028 and returns at 0x57034 before its touch scan, so row taps stay
 *  unread until the sheet settles.
 *
 *  The port's generic CLR arm closed the leaf immediately and rop3LeafTap
 *  moved/activated rows mid-open.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { isMovingPaperMot } from '../src/render/rop3/menu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function common(paperMot) {
  const menu = {
    tab: 4,
    snapshot: {},
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  return { menu, shell: { menu, leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, nb: null, detail: null }, titleLeaf: null, collection: null, front: null } };
}

function loadKey(paperMot) {
  const { menu, shell } = common(paperMot);
  // Only the moving-paper gate is exercised here, so the settled-cancel helper
  // (S08-01) is deliberately not depended on: this proof runs on the base too.
  const code = slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const method = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} } },
    rop3: { session: { world3: { cur: new Uint8Array(0x30) } } },
    ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
    rop3GameFrameSetElement() {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
    isMovingPaperMot,
    rop3CloseSysHelp: () => 'help-close',
    rop3NbKey: () => 'nb',
    rop3NotebookKeyNative: () => 'nb',
    rop3SysHelpKeyNative: () => 'help',
    rop3SysActivate: () => 'sys',
    rop3OptKeyNative: () => 'opt',
    rop3QmKeyNative: () => 'qm',
    ROP3_OPT_NATIVE_KEY: { 1: 0x31, 3: 0x33 },
    ROP3_QM_NATIVE_KEY: {},
    ROP3_NB_NATIVE_KEY: {},
    ROP3_MISSION: { total: 20 },
  });
  const api = vm.runInContext(`${code}\nconst __menu = { ${method} };\n({ key: __menu.menuKey });`, context);
  return { call: api.key, menu, shell };
}

function loadTap(paperMot, act) {
  const { menu, shell } = common(paperMot);
  const fn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: { session: { game: {} } },
    rop3LeafBankAct: () => ({ act, page: 20 }),
    rop3SysActivate: () => 'activated',
    rop3BankAct: () => -1,
    rop3OpenTabLeaf: () => 'tab',
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    rop3CloseSysSheet: () => 'closed-sheet',
  });
  const api = vm.runInContext(`${fn}\n({ tap: rop3LeafTap });`, context);
  return { tap: api.tap, menu, shell };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadMovingLifecycle() {
  const events = [];
  const { menu, shell } = common(9); // paper 9: opening motion
  const tapFn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const sliceCode = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
  const routerEnd = source.includes('\r\n')
    ? '      }\r\n      canvas.dataset.rop3SoftkeyTap ='
    : '      }\n      canvas.dataset.rop3SoftkeyTap =';
  const routerCode = slice('        const hud = (rop3Shell.menu || rop3Shell.leaf)', routerEnd);
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:paper=${menu.paper.paperMot}:cursor=${shell.leaf.cursor}`);
        return { events: [], state: 5, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3LeafBankAct: (_k, lx, ly) => (lx === 0 && ly === 60 ? { act: -1, page: 20 } : { act: 15006, page: 20 }),
    rop3BankAct: (_b, _p, lx, ly) => (lx === 0 && ly === 60 ? -1 : 15006),
    rop3SysActivate: () => 'activated',
    rop3OpenTabLeaf: () => 'tab',
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    rop3CloseSysSheet: () => 'closed-sheet',
    handleRoP3WorldTap: () => 'world',
    isMovingPaperMot,
    events,
  });
  const api = vm.runInContext(`
${tapFn}
${sliceCode}
rop3Host.menu.handlePointer = (lx, ly) => rop3LeafTap(lx, ly);
async function routeTap(lx, ly) {
  let verdict = 'none';
  ${routerCode}
  return verdict;
}
({ route: routeTap, slice: rop3GameMenuSlice, leaf: rop3Shell.leaf, menu: rop3Shell.menu, events, canvas });
`, context);
  return api;
}

test('CANCEL during the paper-9 opening is ignored (SysMenu_KeyPressed 0x59608)', () => {
  const host = loadKey(9);
  assert.equal(host.call('CLR'), 'paper-moving');
  assert.ok(host.shell.leaf, 'the System leaf stays mounted');
  assert.equal(host.menu.paper.paperMot, 9, 'the opening motion continues');
  assert.equal(host.menu.ui.gmUiState, 5);
});

test('a Save-row touch during the paper-9 opening does not move the cursor', () => {
  const host = loadTap(9, 15006);
  assert.equal(host.tap(100, 230), 'paper-moving');
  assert.equal(host.shell.leaf.cursor, 0, 'the row cursor is untouched');
  assert.equal(host.shell.leaf.cm.cell, 0);
});

test('the settled sheet (paper 0x0d) consumes the same row touch', () => {
  const host = loadTap(0x0d, 15006);
  assert.equal(host.tap(100, 230), 'sys:move:1');
  assert.equal(host.shell.leaf.cursor, 1);
});

test('Save-row touch during paper-9 opening is queued via router and consumed when settled', async () => {
  const host = loadMovingLifecycle();

  // Tap Save while sheet is opening (paper 9)
  const verdict = await host.route(100, 230);
  assert.equal(verdict, 'shell:queued', 'router returns shell:queued and defers the tap (MainFrame_PointPress @0x6e464)');
  assert.equal(host.leaf.cursor, 0, 'cursor stays 0 while opening');

  // Next frame: sheet is still moving (paper 9)
  host.slice();
  await flush();
  assert.equal(host.leaf.cursor, 0, 'cursor stays 0 during moving render tail');

  // Sheet settles (paper reaches 0x0d)
  host.menu.paper.paperMot = 0x0d;
  host.slice();
  await flush();
  // First settled render draws with old cursor 0, then consumes the queued act
  assert.equal(host.leaf.cursor, 1, 'first settled render tail consumes Save row act (15006), moving cursor to 1');

  // Next frame draws with Save selected
  host.slice();
  await flush();
  assert.deepEqual(host.events, [
    'paint:paper=9:cursor=0',
    'paint:paper=13:cursor=0',
    'paint:paper=13:cursor=1',
  ]);
});

test('hit then miss during paper-9 opening: miss overwrites act slot with -1 (stuOnEvent 0x8fd74) and cancels queued tap', async () => {
  const host = loadMovingLifecycle();

  // 1. Press Save at (118, 227) while sheet is opening (paper 9)
  const v1 = await host.route(118, 227);
  assert.equal(v1, 'shell:queued', 'hit is queued during moving paper');
  assert.equal(host.leaf.cursor, 0);

  // 2. Press empty space at (0, 60) while still moving (paper 9): miss overwrites act with -1
  const v2 = await host.route(0, 60);
  assert.equal(v2, 'shell:queued', 'miss queued');

  // Next frame: sheet still moving, consumes the queued miss and clears the act slot
  host.slice();
  await flush();
  assert.equal(host.canvas.dataset.rop3MenuKey, 'leaf:sys:miss');
  assert.equal(host.leaf.cursor, 0);

  // Sheet settles (paper reaches 0x0d): since act was overwritten by miss, selection remains Resume (0)
  host.menu.paper.paperMot = 0x0d;
  host.slice();
  await flush();
  assert.equal(host.leaf.cursor, 0, 'settled sheet leaves cursor at 0 because miss cleared queued act');

  // Next frame draws with Resume (cursor 0) still selected
  host.slice();
  await flush();
  assert.deepEqual(host.events, [
    'paint:paper=9:cursor=0',
    'paint:paper=13:cursor=0',
    'paint:paper=13:cursor=0',
  ]);
});

