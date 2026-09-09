/** S10-12: Keyword and Timeline reference key release clears stored touch act (stuInitActCode).
 *
 *  Native citations:
 *  - KeywordMenu_KeyReleased @0x6b7ec: 0x6b818-0x6b81c clears held key and timestamp,
 *    0x6b824 tail-calls stuInitActCode (0x8fe18), clearing the stored touch act.
 *  - TimeLine_KeyReleased @0x53f2c: 0x53f58-0x53f5c clears held key and timestamp,
 *    0x53f64 tail-calls stuInitActCode (0x8fe18).
 *  - stuInitActCode @0x8fe18: stores -1 into the stu act slot.
 *  - Other notebook owners (e.g. CharMenu) have no KeyReleased routine and preserve the touch.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { isMovingPaperMot } from '../src/render/rop3/menu.js';
import { nbKeywordOpen, nbKeywordTap } from '../src/render/rop3/notebook.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createHarness(view = 'keyword') {
  const events = [];
  const menu = {
    tab: 1,
    snapshot: {},
    ui: { gmUiState: 3, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 0xd, changePaperState(next) { this.paperMot = next; return next; } },
  };

  const kw = nbKeywordOpen({ inGame: true, total: 20, getSwitchKeyword: () => 1, categoryOf: () => -1 });
  const leaf = {
    kind: view === 'timeline' ? 'timeline' : view === 'char' ? 'char' : 'keyword',
    cursor: 0,
    nb: {
      view,
      kw,
      kwTouchPages: [8, 9],
      char: { mm: { count: 1, cur: 0, curRow: 0, pages: 1, perPage: 7, rows: 0 }, ids: [0], inGame: true },
    },
    touchGen: 0,
    detail: null,
    subLeaf: null,
  };
  const shell = { menu, leaf, titleLeaf: null, collection: null, front: null };

  const nbHoldCode = slice('    function rop3NbHoldStep(nowMs) {', '    function rop3NbKey(');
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
        return { events: [], state: 3, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => performance.now(),
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3CloseLeaf: closeLeaf,
    rop3BankAct: (_bank, _page, lx, ly) => {
      // Act 15004 (close button) at (220, 120)
      if (lx === 220 && ly === 120) return 15004;
      return -1;
    },
    rop3LeafBankAct: () => ({ act: -1, page: -1 }),
    rop3NbPublish() {},
    nbKeywordTap,
    rop3NbKwCtx: () => ({ getSwitchKeyword: () => 1 }),
    rop3NbKey(key, via) {
      events.push(`nbKey:${key}:${via}`);
      if (key === -16) return closeLeaf(`key:${key}`);
      return 'none';
    },
    isMovingPaperMot,
    events,
  });

  const api = vm.runInContext(`
let rop3NbHold = null;
${nbHoldCode}
${tapFn}
${sliceCode}
function queueTap(lx, ly, act) {
  rop3ShellPendingTap = { menu: rop3Shell.menu, leaf: rop3Shell.leaf, gen: rop3Shell.leaf?.touchGen ?? 0, act, lx, ly };
}
({
  keyRelease: rop3NbKeyRelease,
  slice: rop3GameMenuSlice,
  shell: rop3Shell,
  queueTap,
  getPending: () => rop3ShellPendingTap,
  events,
  canvas,
});
`, context);

  return api;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('S10-12: keyword key release clears pending touch action (KeywordMenu_KeyReleased @0x6b7ec)', async () => {
  const h = createHarness('keyword');

  // A tap on close button (220, 120) is queued into rop3ShellPendingTap with act 15004
  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'close tap is queued');

  // Physical key release occurs before frame slice
  h.keyRelease();

  // KeywordMenu_KeyReleased tail-calls stuInitActCode, clearing the stored touch act
  assert.equal(h.getPending(), null, 'rop3NbKeyRelease clears rop3ShellPendingTap for keyword view');

  // Next menu frame slice runs
  h.slice();
  await flush();

  // Leaf was NOT closed because the touch was cancelled by key release
  assert.ok(h.shell.leaf, 'keyword leaf remains open');
  assert.equal(h.events.includes('closeLeaf:tap:keyclear'), false, 'no close event emitted');
});

test('S10-12: timeline key release clears pending touch action (TimeLine_KeyReleased @0x53f2c)', async () => {
  const h = createHarness('timeline');

  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'tap is queued');

  h.keyRelease();
  assert.equal(h.getPending(), null, 'rop3NbKeyRelease clears rop3ShellPendingTap for timeline view');

  h.slice();
  await flush();
  assert.ok(h.shell.leaf, 'timeline leaf remains open');
});

test('S10-12: char view key release preserves pending touch action (no native CharMenu_KeyReleased)', async () => {
  const h = createHarness('char');

  h.queueTap(220, 120, 15004);
  assert.equal(h.getPending()?.act, 15004, 'tap is queued');

  h.keyRelease();
  // Native CharMenu has no KeyReleased routine: touch act is not cleared
  assert.equal(h.getPending()?.act, 15004, 'char view preserves queued tap across key release');
});
