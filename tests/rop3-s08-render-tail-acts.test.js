/** S08-05: menu acts are consumed at the native Render tail, after drawing.
 *
 *  Native MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 only STORES the
 *  act; the owner's Render draws its current state and then tests
 *  stuExistActCode (OptMainMenu_Render @0x58f10 -> checkTouchPoint @0x58f24,
 *  HelpMenu_Render @0x56ee8 -> @0x56efc, SysMenu_Render @0x57190 -> @0x571b0).
 *  stuInitTouchPoint @0x8fe18 clears the one stored act. Consequences: the
 *  render after the press still paints the pre-press state, the press applies
 *  for the NEXT render, and two presses inside one frame leave only the last
 *  act.
 *
 *  The port ran rop3TitleLeafTap / rop3LeafTap at pointerdown. This test runs
 *  the REAL deferral + slice-tail sources extracted from app.js and records the
 *  paint/act order.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import {
  isMovingPaperMot, rop3HelpKey, rop3HelpTap, rop3HelpPageScroll, ROP3_HELP_TD_PAGE_OUT,
} from '../src/render/rop3/menu.js';
import { rope3LineCount } from '../src/render/rop3/text.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';
import { loadShellTexts } from '../src/resources/rop3/texts.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('a title-leaf press paints one frame late and collapses to one act', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0 }, sel: [], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    let rop3TitleLeafBusy = false;', '    /* ---------------- [SB-19]');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { titleLeaf: leaf, menu: null, leaf: null },
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, _p, _x, _y) => -1,
    rop3TitleLeafPendingTap: null,
    rop3: {
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.cur.main}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
    rop3TitleLeafTap(lx, ly) {
      events.push(`act:${lx},${ly}:paintCount=${events.filter((e) => e.startsWith('paint:')).length}`);
      st.cur.main = 1;
      return 'title-opt:cursor:1';
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice });`, context);

  assert.equal(api.defer(50, 220), 'queued');
  assert.equal(api.defer(60, 230), 'queued', 'the second press replaces the stored act');
  assert.deepEqual(events, [], 'no act runs at the press instant');
  assert.equal(st.cur.main, 0);

  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:0', 'act:60,230:paintCount=1'],
    'the first render draws the old cursor, then consumes the (last) act');
  assert.equal(st.cur.main, 1);

  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:0', 'act:60,230:paintCount=1', 'paint:1'],
    'the changed cursor is painted by the next render; no second act');
});

test('an in-game GameMenu press is also consumed after its draw', async () => {
  const events = [];
  const menu = { tab: 1, box: { tab: 1 }, ui: { gmUiState: 3, changeGmUiState() {} }, uiFrom: 3, paper: { paperMot: 0x0d }, snapshot: {} };
  const code = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf: null },
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3LeafTap: () => 'leaf',
    isMovingPaperMot,
    rop3: {
      async paintGameMenuFrame() {
        events.push(`paint:${menu.tab}`);
        return { events: [], state: 3, paperMot: 0x0d };
      },
    },
    rop3GameMenuTap(lx, ly) {
      events.push(`act:${lx},${ly}:paintCount=${events.filter((e) => e.startsWith('paint:')).length}`);
      menu.tab = 3;
      return 'tab:3';
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, settled: rop3ShellMenuSettled });`, context);
  assert.equal(api.settled(), true, 'paper 0x0d is settled');
  menu.paper.paperMot = 9;
  assert.equal(api.settled(), false, 'paper 9 is moving (act stays on today\'s refusal path)');
  menu.paper.paperMot = 0x0d;

  api.defer(100, 350);
  api.defer(120, 350);
  assert.deepEqual(events, []);
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:1', 'act:120,350:paintCount=1']);
  assert.equal(menu.tab, 3);
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:1', 'act:120,350:paintCount=1', 'paint:3']);
});

test('cancel Options before render discards queued tap (stuSetPage 0x90154); reopen starts fresh', async () => {
  const events = [];
  const st1 = { page: 'main', cur: { main: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf1 = { kind: 'opt', st: st1, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf1, menu: null, leaf: null };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, _p, _x, _y) => 15002, // Graphics row
    ROP3_OPT_TD_PAGES_OUT: { main: 1 },
    rop3TitleLeafPendingTap: null,
    rop3OptTap: (st, act) => { events.push(`optTap:${act}`); st.cur.main = 1; return []; },
    rop3: {
      resetMainMenu() {},
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.cur.main}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, close: rop3CloseTitleLeaf });`, context);

  assert.equal(api.defer(50, 200), 'queued');
  api.close('cancel');
  assert.equal(shell.titleLeaf, null);

  const st2 = { page: 'main', cur: { main: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf2 = { kind: 'opt', st: st2, paper: { paperMot: 0x11 }, mainSel: 0 };
  shell.titleLeaf = leaf2;

  api.slice();
  await flush();

  assert.deepEqual(events, ['paint:0'], 'stale tap was discarded on close (stuSetPage 0x90154)');
  assert.equal(st2.cur.main, 0, 'new visit cursor remains 0 without a new press');
});

test('Options subpage transition (OptSndMenu_OnMsgOpen 0x53c28 stuSetPage) clears queued Options-main tap', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0, snd: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf, menu: null, leaf: null };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => st.sel,
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, page) => (page === 1 ? 15000 : 15001), // cancel on main (page 1), hit on snd (page 2)
    ROP3_OPT_TD_PAGES_OUT: { main: 1, snd: 2 },
    ROP3_OPT_NATIVE_KEY: { OK: -5, CLR: -16 },
    isMovingPaperMot: () => false,
    rop3OptKey: (optSt, key) => {
      if (key === -5 && optSt.page === 'main') {
        optSt.page = 'snd';
        return [['res_freeBGMSound'], ['SM_StopSound']];
      }
      return [];
    },
    rop3OptTap: (optSt, act) => {
      events.push(`optTap:${act}:page=${optSt.page}`);
      if (act === 15000 && optSt.page === 'snd') {
        optSt.page = 'main'; // cancel on Sound returns to main!
      }
      return [];
    },
    rop3TitleLeafPendingTap: null,
    rop3: {
      resetMainMenu() {},
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.page}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, key: rop3TitleLeafKey });`, context);

  // 1. On Options-main: cancel touch at (214, 110)
  assert.equal(api.defer(214, 110), 'queued');
  assert.equal(st.page, 'main');

  // 2. Keyboard OK before rendering opens Sound page
  api.key('OK');
  assert.equal(st.page, 'snd');

  // 3. Render tail of Sound page must NOT consume the stale Options-main cancel
  api.slice();
  await flush();

  assert.equal(st.page, 'snd', 'stays in Sound; native discards stale cancel act on page change (stuSetPage)');
  assert.deepEqual(events, ['paint:snd'], 'painted Sound; no stale cancel tap consumed');
});

test('old in-flight Options-main paint cannot consume tap queued on Sound subpage (stuSetPage 0x90154)', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0, snd: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf, menu: null, leaf: null };
  let resolvePaint = null;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => st.sel,
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, page) => (page === 1 ? 15000 : 15001),
    ROP3_OPT_TD_PAGES_OUT: { main: 1, snd: 2 },
    ROP3_OPT_NATIVE_KEY: { OK: -5, CLR: -16 },
    isMovingPaperMot: () => false,
    rop3OptKey: (optSt, key) => {
      if (key === -5 && optSt.page === 'main') {
        optSt.page = 'snd';
        return [];
      }
      return [];
    },
    rop3OptTap: (optSt, act) => {
      events.push(`optTap:${act}:page=${optSt.page}`);
      return [];
    },
    rop3TitleLeafPendingTap: null,
    rop3: {
      resetMainMenu() {},
      paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.page}`);
        return new Promise((resolve) => { resolvePaint = () => resolve({ paperMot: 0x11, helpLines: null }); });
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, key: rop3TitleLeafKey });`, context);

  // 1. Slice starts painting Options-main (in flight)
  api.slice();
  assert.deepEqual(events, ['paint:main']);

  // 2. Page transitions to Sound, and a new tap is queued on Sound
  api.key('OK');
  assert.equal(st.page, 'snd');
  api.defer(100, 200);

  // 3. Old in-flight paint for 'main' finishes: it must NOT consume Sound's queued tap
  resolvePaint();
  await flush();
  assert.deepEqual(events, ['paint:main'], 'in-flight main paint did not consume Sound tap');

  // 4. Now Sound slice runs and paints Sound, consuming Sound's tap at render tail
  api.slice();
  resolvePaint();
  await flush();
  assert.deepEqual(events, ['paint:main', 'paint:snd', 'optTap:15001:page=snd']);
});

function titleHelpHost({ deferredPaint = false } = {}) {
  const shellRecords = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8'));
  const texts = loadShellTexts(shellRecords).banks;
  const leaf = { kind: 'help', help: {}, paper: { paperMot: 0x11 }, mainSel: 0 };
  const paints = [];
  let finishPaint;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { titleLeaf: leaf },
    rop3TitleLeafPendingTap: null,
    rop3TouchLayouts: loadTouchLayouts(shellRecords),
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: (bank, id) => texts[bank]?.entries[id] ?? '',
    rope3LineCount,
    rop3HelpKey,
    rop3HelpTap,
    rop3HelpPageScroll,
    ROP3_HELP_TD_PAGE_OUT,
    isMovingPaperMot,
    rop3: {
      paintTitleLeafFrame({ leaf: plan }) {
        paints.push(plan.page);
        const result = { paperMot: 0x11, helpLines: null };
        if (!deferredPaint) return Promise.resolve(result);
        return new Promise((resolve) => { finishPaint = () => resolve(result); });
      },
    },
  });
  const bank = slice('    function rop3BankAct(', '    /** First bank hit');
  const helpText = slice('    function rop3HelpLines(', '    /** SysMenu_select row 2');
  const host = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const api = vm.runInContext(`${bank}\n${helpText}\n${host}\n
    rop3HelpSetText(rop3Shell.titleLeaf.help, 0);
    ({ defer: rop3DeferTitleLeafTap, key: rop3TitleLeafKeyNative,
       tap: rop3TitleLeafTap, slice: rop3TitleLeafSlice, bank: rop3BankAct });`, context);
  return { ...api, leaf, paints, context, finishPaint: () => finishPaint() };
}

// HelpMenu_KeyPressed 0x59444 -> 0x595c4/0x595d4 changes the page through
// MenuFrame_keyLeftRight 0x77378 + HelpMenu_setText 0x527fc, without stuSetPage
// or stuInitActCode. HelpMenu_Render 0x56d30 -> 0x56ee8/0x56efc still consumes
// the stored act in HelpMenu_checkTouchPoint 0x528d0 (page store 0x52968).
test('Help page key preserves a queued page-dot act until the render tail', async () => {
  const host = titleHelpHost();
  assert.equal(host.bank('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, 88, 185), 15005,
    'the shipped third page dot publishes page-2 act 15005');
  assert.equal(host.defer(88, 185), 'queued');
  host.key(-4, 'key:RIGHT');
  assert.equal(host.leaf.help.page, 1, 'RIGHT updates Help immediately');

  host.slice();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'Help page key must preserve the queued page-2 tap');
  assert.deepEqual(host.paints, [1], 'the key-selected page is drawn before the tap');
  assert.equal(host.context.canvas.dataset.rop3TitleLeafTap, '88,185:title-help:page:2');
  host.slice();
  await flush();
  assert.deepEqual(host.paints, [1, 2], 'the next render draws the tap-selected page');
});

test('Help render in flight still consumes a page-dot act after a page key', async () => {
  const host = titleHelpHost({ deferredPaint: true });
  host.slice();
  assert.deepEqual(host.paints, [0]);
  host.defer(88, 185);
  host.key(-4, 'key:RIGHT');
  assert.equal(host.leaf.help.page, 1);
  host.finishPaint();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'the in-flight Help render must consume the stored page-2 act');
  assert.equal(host.context.rop3TitleLeafPendingTap, null, 'the render tail consumes the act once');
});

test('Help dot act is independent of the page on which its paint started', async () => {
  const host = titleHelpHost({ deferredPaint: true });
  host.slice();
  host.key(-4, 'key:RIGHT');
  host.defer(88, 185);
  host.finishPaint();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'Help retains one touch page while its text page changes');
});


