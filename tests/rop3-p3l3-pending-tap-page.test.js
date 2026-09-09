/** P3L3-INT-01 R2: the stored touch act of the in-game GameMenu element dies with the touch page.
 *
 *  Native: every Options page / owner switch calls stuSetPage @0x90154 ->
 *  MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 ->
 *  stuInitActCode, and stuSetPage then runs stuClear @0x8fe3c (HelpMenu_OnMsgOpen
 *  @0x52cdc tail-calls it with 0x17 in game, @0x52d68 with 0x14 out of game).
 *  MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 only STORES the act; the
 *  owner's Render draws and then consumes it (OptMainMenu_Render @0x58f24). So
 *  "tap Back on Options-main, press OK (-> Sound) before the next render" leaves
 *  the Sound page standing: the Back act was cleared by the page switch.
 *
 *  The test runs the REAL app.js sources (rop3DeferShellTap, rop3OptKeyNative,
 *  rop3GameMenuSlice) with the real Options state machine (optmenu.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { isMovingPaperMot } from '../src/render/rop3/menu.js';
import { createRoP3OptState, rop3OptKey } from '../src/render/rop3/optmenu.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

function build({ gate } = {}) {
  const events = [];
  const st = createRoP3OptState({ sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], inGame: true });
  const leaf = { kind: 'opt', st };
  const menu = {
    tab: 3, box: { tab: 3 }, uiFrom: 3, snapshot: {},
    ui: { gmUiState: 5, changeGmUiState() {} },
    paper: { paperMot: 0x0d },
  };
  const shell = { menu, leaf };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => st.sel,
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => 1000,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3LeafBankAct: () => ({ act: 15004, page: 0 }), // Back zone
    rop3GameMenuTap: () => 'strip',
    rop3LeafTap: (lx, ly, act) => {
      events.push(`act:${act}@${st.page}`);
      return 'leaf';
    },
    rop3OptExec: (_calls, via) => `opt:${via}`,
    rop3OptKey,
    isMovingPaperMot,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:${st.page}`);
        if (gate) await gate.promise;
        return { events: [], state: 5, paperMot: 0x0d };
      },
    },
  });
  const code = `${slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8')}\n${slice('    function rop3OptKeyNative(key, via) {', '    // [rop3-parity-title-menu] QuickMenu (HUD')}`;
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, key: rop3OptKeyNative });`, context);
  return { api, st, leaf, shell, events, menu, context };
}

test('control: a stored act on an unchanged page is consumed at the next render tail', async () => {
  const { api, events } = build();
  assert.equal(api.defer(214, 110), 'queued');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:main', 'act:15004@main']);
});

test('R2: Options-main Back tap queued, OK key opens Sound before the render -> the stored act is dropped', async () => {
  const { api, st, events } = build();
  assert.equal(api.defer(214, 110), 'queued'); // Back act stored on Options-main
  api.key(-5, 'key:OK'); // OptMainMenu_KeyPressed OK -> OptSndMenu_OnMsgOpen (stuSetPage)
  assert.equal(st.page, 'snd');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd'], 'the Back act of the old page must not run on the Sound page');
  assert.equal(st.page, 'snd', 'APK stays on Sound (main -> snd, never snd -> main)');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd', 'paint:snd'], 'and it is not resurrected on a later render');
});

test('R2: an in-flight paint of the old page cannot consume the act queued on the new page', async () => {
  let release;
  const gate = { promise: new Promise((resolve) => { release = resolve; }) };
  const { api, st, events } = build({ gate });
  api.slice(); // paint begins on Options-main and is still in flight
  await flush();
  assert.deepEqual(events, ['paint:main']);
  api.key(-5, 'key:OK'); // page -> snd while the paint is in flight
  assert.equal(st.page, 'snd');
  assert.equal(api.defer(214, 110), 'queued'); // a fresh act on the Sound page
  release();
  await flush();
  assert.deepEqual(events, ['paint:main'], 'the stale render tail does not consume the new page\'s act');
  gate.promise = Promise.resolve();
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:main', 'paint:snd', 'act:15004@snd'], 'the next render of the Sound page consumes it');
});

test('R2: the Sound page back-and-forth (snd -> main -> snd) before a render still drops the act', async () => {
  const { api, st, events } = build();
  api.key(-5, 'key:OK');
  assert.equal(st.page, 'snd');
  assert.equal(api.defer(214, 110), 'queued');
  api.key(-16, 'key:CLR'); // back to main (OptMainMenu_OnMsgOpen(0)) ...
  assert.equal(st.page, 'main');
  api.key(-5, 'key:OK'); // ... and into Sound again: same page name, new touch-page generation
  assert.equal(st.page, 'snd');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd'], 'the act stored before the double page switch is gone');
});

test('S12-V03: a pending character-list tap is discarded when opening profile page (CharInfoMenu_OnMsgOpen @0x329c4, stuInitActCode @0x6e228)', async () => {
  // A tap queued on character list followed by OK before next render opens profile page.
  // In native APK:
  // - CharMenu_KeyPressed @0x33e38 on OK calls CharInfoMenu_OnMsgOpen @0x329c4.
  // - CharInfoMenu_OnMsgOpen sets touch page 6 via stuSetPage @0x9017c -> MainFrame_initTouchPoint @0x6e2bc -> stuInitActCode @0x6e228,
  //   clearing the stored action code.
  // - The profile page stays open when its paper settles.
  const events = [];
  const nb = {
    view: 'char',
    char: { ids: [0, 1], mm: { cur: 0, perPage: 8 }, cm: [[0, 0], [0, 0]] },
  };
  const leaf = { kind: 'char', nb };
  const menu = {
    tab: 0, box: { tab: 0 }, uiFrom: 9, snapshot: {},
    ui: { gmUiState: 9, changeGmUiState(s) { this.gmUiState = s; } },
    paper: { paperMot: 0x01, changePaperState(mot) { this.paperMot = mot; } }, // moving paper to profile
  };
  const shell = { menu, leaf };
  let api = null;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => 1000,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3NbProfile: () => 0,
    rop3NbCharDsc: () => ({}),
    rop3NbKwDsc: () => ({}),
    rop3NbLineCount: () => 1,
    nbCharInfoOpen: ({ ch }) => ({ ch, mm: { cur: 0 }, cm: [[0, 0], [0, 0]] }),
    nbChangeCmEff: () => {},
    rop3CloseGameMenu() {},
    rop3LeafBankAct: () => ({ act: 15004, page: 3 }),
    rop3GameMenuTap: () => 'strip',
    rop3LeafTap: (lx, ly, act) => {
      events.push(`act:${act}@${nb.view}`);
      if (nb.view === 'charinfo') {
        api.setView(leaf, 'char');
        return 'back';
      }
      return 'leaf';
    },
    isMovingPaperMot: (mot) => mot === 1, // mot 1 is moving, mot 7 is settled
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:${nb.view}`);
        return { events: [], state: 7, paperMot: menu.paper.paperMot };
      },
    },
  });
  const code = `${slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8')}\n${slice('    function rop3NbSetView(leaf, view) {', '    function rop3NbCharDsc(nb) {')}`;
  api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, setView: rop3NbSetView });`, context);

  // 1. Queue a tap on the character list
  assert.equal(api.defer(210, 120), 'queued');

  // 2. Open profile page via rop3NbSetView (equivalent to OK press calling CharInfoMenu_OnMsgOpen)
  api.setView(leaf, 'charinfo');
  assert.equal(nb.view, 'charinfo');

  // 3. Slice 1: paper is still moving (mot 1), slice paints charinfo
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:charinfo']);

  // 4. Slice 2: paper settles to motion 7
  menu.paper.paperMot = 7;
  api.slice();
  await flush();

  // With the fix: the old character-list tap was discarded by rop3NbSetView,
  // so no act runs, and view remains 'charinfo' (profile stays open).
  assert.equal(nb.view, 'charinfo', 'S12-V03: profile page must stay open after paper settles');
  assert.deepEqual(events, ['paint:charinfo', 'paint:charinfo'], 'no tap was delivered to charinfo');
});
