/** S10-10: Reference-menu taps during paper motion are retained and executed upon settling.
 *
 *  Native citations:
 *  - CharMenu_OnMsgOpen @0x34064: 0x340a8-0x340ac starts opening paper motion 0;
 *    0x34148-0x34174 installs td/T_D_GM pages 3 and 4 before the paper settles.
 *  - MainFrame_PointPress @0x6e464: 0x6e48c-0x6e498 sends the point to stuOnEvent
 *    immediately; stuOnEvent 0x8fd84-0x8fda4 stores the hit act independently of paper motion.
 *  - CharMenu_Render @0x33f34: 0x33fd0-0x33fe4 returns while paper motion != 6,
 *    leaving the stored act untouched; once settled, 0x33fc0-0x33fec consumes it.
 *    CharMenu_checkTouchPoint @0x33c0c posts CLR for act 15004 then clears the point/act
 *    at 0x33cdc-0x33ce0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { isMovingPaperMot } from '../src/render/rop3/menu.js';
import { nbCharOpen, nbCharTap, nbCharKey, nbKeywordOpen, nbKeywordKey, nbKeywordLatchAfterPress, nbChangeCmEff } from '../src/render/rop3/notebook.js';
import { createRequire } from 'node:module';

const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const functions = new Map();
function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type === 'FunctionDeclaration') functions.set(n.id.name, source.slice(...n.range));
  for (const v of Object.values(n)) {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') walk(v);
  }
}
walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createHarness(initialPaperMot = 0) {
  const events = [];
  const menu = {
    tab: 0,
    snapshot: {},
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: initialPaperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const leaf = {
    kind: 'char',
    cursor: 0,
    nb: {
      view: 'char',
      char: nbCharOpen({ ids: [0], inGame: true }),
      charTouchPage: 4,
    },
    touchGen: 0,
    detail: null,
    subLeaf: null,
  };
  const shell = { menu, leaf, titleLeaf: null, collection: null, front: null };

  const nbCode = slice('    /** The native checkTouchPoint of the active notebook view', '    function rop3LeafTap(');
  const tapFn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const sliceCode = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');

  function closeLeaf(via) {
    events.push(`closeLeaf:${via}`);
    shell.leaf = null;
    return 'closed';
  }

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:paper=${menu.paper.paperMot}`);
        return { events: [], state: 5, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3GameStarted: true,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3WallNow: () => performance.now(),
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3CloseLeaf: closeLeaf,
    rop3BankAct: (_bank, _page, lx, ly) => {
      // Act 15004 (character close button) at (220, 120)
      if (lx === 220 && ly === 120) return 15004;
      return -1;
    },
    rop3LeafBankAct: () => ({ act: -1, page: -1 }),
    rop3NbPublish() {},
    nbCharTap,
    nbCharKey,
    rop3NbKey(key, via) {
      events.push(`nbKey:${key}:${via}`);
      if (key === -16) return closeLeaf(`key:${key}`);
      return 'none';
    },
    isMovingPaperMot,
    events,
  });

  const api = vm.runInContext(`
${nbCode}
${tapFn}
${sliceCode}
({
  tap: rop3LeafTap,
  slice: rop3GameMenuSlice,
  shell: rop3Shell,
  getPending: () => rop3ShellPendingTap,
  events,
  canvas,
});
`, context);

  return api;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('S10-10: tap during reference-paper motion is stored and consumed when paper reaches motion 6', async () => {
  const h = createHarness(0); // paperMot 0: moving

  // Tap at character close button (220, 120) during paper motion
  const tapResult = h.tap(220, 120);
  assert.equal(tapResult, 'paper-moving', 'returns paper-moving during motion');
  assert.ok(h.shell.leaf, 'leaf remains open while moving');
  assert.equal(h.getPending()?.act, 15004, 'tap with act 15004 is queued into rop3ShellPendingTap');

  // Frame slice while paper is still moving (paperMot = 1)
  h.shell.menu.paper.paperMot = 1;
  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'leaf remains open during intermediate moving frame');
  assert.equal(h.getPending()?.act, 15004, 'tap remains queued in rop3ShellPendingTap across frame');

  // Next frame slice: paper settles at motion 6 (gate for character tab)
  h.shell.menu.paper.paperMot = 6;
  h.slice();
  await flush();


  assert.equal(h.shell.leaf, null, 'leaf is closed once paper settles at motion 6');
  assert.equal(h.getPending(), null, 'queued tap is consumed and cleared');
  assert.ok(h.events.includes('nbKey:-16:tap:15004'), 'native act 15004 emits key -16');
  assert.ok(h.events.includes('closeLeaf:key:-16'), 'closeLeaf called with key:-16');
});

test('S10-10: miss during paper motion clears queued act slot', async () => {
  const h = createHarness(0);

  // First tap hit close button -> queued
  h.tap(220, 120);
  assert.equal(h.getPending()?.act, 15004);

  // Second tap misses (lx=0, ly=0) during motion
  const missResult = h.tap(0, 0);
  assert.equal(missResult, 'miss', 'miss during paper motion returns miss');
  assert.equal(h.getPending(), null, 'miss clears rop3ShellPendingTap (stuOnEvent @0x8fd74 writes -1 to act slot)');

  // Paper settles at 6
  h.shell.menu.paper.paperMot = 6;
  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'leaf remains open because queued tap was cleared by the miss');
});

test('S10-10: notebook page replacement advances generation and clears queued tap (native KeywordDscMenu_OnMsgOpen 0x6b778 -> stuSetPage 0x9017c clears act)', async () => {
  const kw = nbKeywordOpen({ inGame: true, getSwitchKeyword: (id) => (id === 24 ? 3 : 0), categoryOf: () => 0 });
  const menu = {
    tab: 1,
    snapshot: {},
    ui: { gmUiState: 7, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 13, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const leaf = {
    kind: 'keyword',
    nb: { view: 'keyword', kw, kwTouchPages: [8, 9] },
    touchGen: 0,
  };
  const noop = () => {};
  const c = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf, front: null, collection: null, titleLeaf: null },
    rop3: {
      session: { game: {} },
      paintGameMenuFrame: async () => ({ events: [], state: 7, paperMot: menu.paper.paperMot }),
    },
    rop3NbHold: null,
    rop3ShellPendingTap: null,
    rop3GameMenuBusy: false,
    rop3GameStarted: true,
    rop3NbKwCtx: () => ({ getSwitchKeyword: (id) => (id === 24 ? 3 : 0), categoryOf: () => 0 }),
    rop3NbKwDsc: () => ({ pt: {}, img: -1 }),
    rop3NbPublish: noop,
    rop3NbLeafPlan: () => null,
    rop3BankAct: () => 15004,
    rop3ShellText: () => '',
    rop3CloseGameMenu: noop,
    rop3WallNow: () => 1000,
    performance,
    isMovingPaperMot,
    nbKeywordOpen,
    nbKeywordKey,
    nbKeywordLatchAfterPress,
    nbChangeCmEff,
  });

  const fnNames = ['rop3NbKey', 'rop3NbHoldStep', 'rop3NbSetView', 'rop3NbTap', 'rop3LeafTap', 'rop3DeferShellTap', 'rop3GameMenuSlice'];
  for (const name of fnNames) {
    assert.ok(functions.has(name), `function ${name} found in app.js`);
    vm.runInContext(functions.get(name), c);
  }

  // Hold OK on keyword list (KeyPressed latches action 'dsc' until KeyProc frame)
  c.rop3NbKey(-5, 'key:Enter');
  // Tap close area before next frame: queued into rop3ShellPendingTap with gen 0
  c.rop3DeferShellTap(220, 120);
  assert.equal(c.rop3ShellPendingTap?.act, 15004);
  assert.equal(c.rop3ShellPendingTap?.gen, 0);

  // Dispatch frame: rop3NbHoldStep runs and changes view to keyworddsc (OnMsgOpen)
  c.rop3GameMenuSlice();
  await flush();

  // Page replacement must have advanced generation and dropped pending tap
  assert.equal(leaf.nb.view, 'keyworddsc');
  assert.equal(leaf.touchGen, 1, 'view change advanced touch generation');
  assert.equal(c.rop3ShellPendingTap, null, 'pending tap cleared on page change');

  // Next frame: paper settles at 14 (settled gate for keyworddsc)
  menu.paper.paperMot = 14;
  c.rop3GameMenuSlice();
  await flush();

  // View must remain keyworddsc, NOT return to keyword
  assert.equal(leaf.nb.view, 'keyworddsc', 'description remains open; old tap was dropped');
});
