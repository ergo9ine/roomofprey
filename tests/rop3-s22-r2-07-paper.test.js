/**
 * S22-07 — a touch during paper motion stays latched until the settled Render.
 *
 * MissionMenu_Render @0x87898 returns while the motion is not 0x11 and does
 * not clear the point. MainFrame_setTouchPoint @0x6e0f4 already stored it.
 * The first settled frame (@0x878f0) calls MissionMenu_checkTouchPoint
 * @0x866d4. Shipped td/T_D_IG page 10 cell (75,193) is act 15004, which
 * selects cursor 1 (@0x8671c). KeywordMenu_Render @0x6c920 likewise keeps
 * the point until motion 0x0d.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { loadFunctions } from './helpers/host-input-source.js';
import { nbMissionOpen, nbMissionTap } from '../src/render/rop3/notebook.js';

function loadRoute(ctx, names) {
  try {
    loadFunctions(ctx, names);
  } catch (error) {
    if (!String(error?.message ?? error).includes('rop3DeferNbTap')) throw error;
    loadFunctions(ctx, ['routeRoP3LogicalTap', 'rop3LeafTap', 'rop3NbTap']);
  }
}

function host(leaf, menu) {
  const ctx = vm.createContext({
    rop3GameStarted: true,
    rop3NotebookPendingTap: null,
    rop3ShellPendingTap: null,
    rop3NotebookBusy: false,
    rop3Mini: null,
    rop3FramePeriodMs: 50,
    rop3Catalogs: null,
    rop3Shell: { menu, leaf },
    canvas: { dataset: {} },
    isRoP3SkipPoint: () => false,
    rop3Host: {
      audio: { noteGesture() {} },
      menu: {
        status: () => ({ popup: false }),
        handlePointer(lx, ly) { return ctx.rop3LeafTap(lx, ly); },
      },
      saves: {},
    },
    rop3: {
      session: { snapshot: () => ({ error: false, wait: null, skipping: false }), game: {} },
      paintNotebookHud: () => Promise.resolve({ calls: [] }),
    },
    rop3BankAct: () => 15004,
    nbMissionTap,
    rop3NotebookTextOf() { return ''; },
    rop3ShellCatalog() { return null; },
    getMissionTitle() { return null; },
    getSwitchMissionRop3() { return 0; },
    rop3SafeSwitch(fn) { try { return fn(); } catch { return 0; } },
    console,
    Math,
    Number,
  });
  loadRoute(ctx, ['rop3DeferNbTap', 'rop3DeferShellTap', 'rop3MissionSync', 'rop3LeafTap', 'rop3NbTap', 'rop3NotebookSlice', 'routeRoP3LogicalTap']);
  return ctx;
}

test('S22-07 a Mission tap during paper 15 selects cursor 1 on the settled frame', async () => {
  const nb = nbMissionOpen({ getSwitch: () => 1, inGame: true });
  const leaf = { kind: 'mission', nb, paper: { paperMot: 0x0f }, firstPaint: false };
  const ctx = host(leaf, null);
  assert.equal(nb.mm.cur, 0);
  await ctx.routeRoP3LogicalTap(75, 193);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '75,193:shell:queued');
  assert.equal(ctx.rop3ShellPendingTap.lx, 75);
  assert.equal(ctx.rop3ShellPendingTap.ly, 193);
  assert.equal(nb.mm.cur, 0);
  leaf.paper.paperMot = 0x11;
  ctx.rop3NotebookSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(nb.mm.cur, 1);
  assert.equal(ctx.rop3ShellPendingTap, null);
});

test('S22-07 a Keyword tap during opening motion 9 stays queued', async () => {
  const leaf = { kind: 'keyword', nb: { view: 'keyword' }, paper: { paperMot: 9 } };
  const menu = { paper: { paperMot: 9 } };
  const ctx = host(leaf, menu);
  await ctx.routeRoP3LogicalTap(20, 40);
  assert.equal(ctx.canvas.dataset.rop3SoftkeyTap, '20,40:shell:queued');
  assert.equal(ctx.rop3ShellPendingTap.lx, 20);
  assert.equal(ctx.rop3ShellPendingTap.ly, 40);
});

test('S22-07 an Options row tap during the opening sheet is consumed at the settled Render', () => {
  const menu = { paper: { paperMot: 0x09 } };
  const leaf = { kind: 'opt', st: { page: 'main' }, touchGen: 0 };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf },
    rop3: { session: { game: {} } },
    rop3LeafBankAct: () => ({ act: 15004, page: 14 }),
    rop3BankAct: () => 15004,
    rop3OptTap: () => [],
    rop3OptExec: () => 'opt-tap',
    rop3CloseLeaf: () => 'closed',
    rop3LeafLeftRight: () => 'tabbed',
    rop3CloseSysSheet: () => 'closed-sheet',
  });
  loadFunctions(ctx, ['rop3DeferShellTap', 'rop3LeafTap']);
  // OptMainMenu_Render returns before its touch scan until motion 0x0d.
  assert.equal(ctx.rop3DeferShellTap(10, 20), 'queued', 'MainFrame_setTouchPoint stores the act');
  assert.equal(ctx.rop3LeafTap(10, 20, 15004), 'paper-moving', 'the Render gate returns without consuming it');
  menu.paper.paperMot = 0x0d;
  assert.equal(ctx.rop3LeafTap(10, 20, 15004), 'opt-tap', 'the first settled Render consumes it');
});

test('S22-07 a System help cancel during the opening sheet is consumed at the settled Render', () => {
  const menu = { paper: { paperMot: 0x09 } };
  const leaf = { kind: 'sys', subLeaf: 'help' };
  let key = null;
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf },
    rop3: { session: { game: {} } },
    rop3LeafBankAct: () => ({ act: 15004, page: 22 }),
    rop3BankAct: () => 15004,
    leafPagePlan: () => ({ bank: 'td/T_D_GM', pages: [0x16] }),
    rop3HelpTap: () => ({ kind: 'key', key: -16 }),
    rop3HelpSetText: (h) => h,
    rop3SysHelpKeyNative: (k) => { key = k; return 'help-close'; },
    rop3CloseLeaf: () => 'closed',
    rop3LeafLeftRight: () => 'tabbed',
    rop3CloseSysSheet: () => 'closed-sheet',
  });
  loadFunctions(ctx, ['rop3DeferShellTap', 'rop3SysSubLeafTap', 'rop3LeafTap']);
  // HelpMenu_Render @0x56ee8 returns before its touch scan until motion 0x0e.
  assert.equal(ctx.rop3DeferShellTap(10, 20), 'queued');
  assert.equal(ctx.rop3LeafTap(10, 20, 15004), 'paper-moving');
  assert.equal(key, null, 'no key at the moving frame');
  menu.paper.paperMot = 0x0e;
  assert.equal(ctx.rop3LeafTap(10, 20, 15004), 'help-close');
  assert.equal(key, -16, 'HelpMenu_checkTouchPoint @0x529e8 sends the cancel once the sheet settled');
});
