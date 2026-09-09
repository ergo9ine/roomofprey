import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import {
  createMenuOwner, advanceOwner, restampState, isLiveFor,
  createKeywordMenu, keywordKey, keywordTouch,
  createKeywordDetail, keywordDetailKey, keywordDetailTouch,
} from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan, keywordDetailComposedPlan, createRecordingAdapter, paintPlan } from '../src/render/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const names = ['secondaryTouchAt', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'commitSecondaryRenderPoint', 'closeSecondaryDetail',
  'runSecondaryEffect', 'openKeywordDetail', 'keywordEntryState',
  'keywordPlanContext', 'decodePacked2', 'buildSecondaryPlan',
  'commitMenuComposition', 'stampMenuPaintIdentity', 'requestMenuPaint',
  'charSelRenderPoint', 'charSelOwnsPoint', 'openSecondary'];
const hostSource = extractHostFunctions(source, names).source;
const noop = () => {};

function makeHost(packId = 1, keywordStates = null) {
  const c = vm.createContext({});
  const states = keywordStates ? [...keywordStates] : Array(80).fill(2);
  const packed = Array(20).fill(0);
  states.forEach((state, id) => { packed[id >> 2] |= state << (6 - 2 * (id & 3)); });
  const session = { gamePack: { id: packId }, snapshot: () => ({ switches: { keywords: packed } }) };
  const menu = createNativeMenu();
  menu.open(2);
  Object.assign(c, {
    secondary: null, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: packId }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null, pendingOverviewMenuPoint: null, screen: 'game',
    gate: { isCurrent: token => token === c.request }, nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, notify: message => { throw new Error(message); },
    itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    createMenuOwner, advanceOwner, restampState, keywordKey, keywordTouch,
    createKeywordDetail, keywordDetailKey, keywordDetailTouch, keywordMenuPlan,
    keywordDetailComposedPlan, paintPlan,
    createKeywordMenu, isLiveFor,
    markKeywordRead: (_session, _catalogs, id) => {
      const shift = 6 - 2 * (id & 3);
      packed[id >> 2] = (packed[id >> 2] & ~(3 << shift)) | (3 << shift);
    },
    closeSecondary: () => {
      if (c.secondary) {
        c.secondary.owner.detach();
        c.secondary = null;
      }
    },
    ensureSecondaryLayer: () => null,
    secondarySourceIngame: () => ({ keywordStates: [...states] }),
    adapter: createRecordingAdapter(), renderer: { present: noop },
  });
  vm.runInContext(hostSource, c);
  const plan = () => {
    const live = menu.snapshot();
    return {
      epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: c.secondary, notice: null,
      ops: null, assets: {}, texts: {},
      secondaryPre: { status: 'ready', live: c.secondary?.owner, groups: {} },
    };
  };
  return { c, menu, plan, packed, states };
}

test('ROP1-B41 (S12-R4-V01) createKeywordMenu sets pendingCategory:null on fresh pack1 category 0', () => {
  // Native KeywordMenu_OnMsgOpen 0x4cec4 left raw category 0 unnormalized;
  // approved ROP1-B41 initializes pendingCategory as null.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates };

  const freshPack1 = createKeywordMenu({ ...context, packId: 1 });
  assert.equal(freshPack1.category, 0);
  assert.equal(freshPack1.pendingCategory, null);
  assert.equal(freshPack1.focus, 'category');
  assert.equal(freshPack1.selectedIndex, 0);

  const pack2 = createKeywordMenu({ ...context, packId: 2 });
  assert.equal(pack2.category, 0);
  assert.equal(pack2.pendingCategory, null);

  const cat1 = createKeywordMenu({ ...context, packId: 1, category: 1 });
  assert.equal(cat1.pendingCategory, null);

  const grid = createKeywordMenu({ ...context, packId: 1, focus: 'grid' });
  assert.equal(grid.pendingCategory, null);
});

test('ROP1-B41 (S12-R4-V01) pre-render selection is preserved on first drawBg', () => {
  // Native KeywordMenu_drawBg 0x4caac reset selection to 0 through setMenu 0x5152c / setSelMenu 0x51508;
  // approved ROP1-B41 preserves pre-render selection.
  const keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  let leaf = createKeywordMenu(context);
  assert.equal(leaf.pendingCategory, null);

  leaf = keywordKey(leaf, -5, context).state;
  assert.equal(leaf.focus, 'grid');
  assert.equal(leaf.selectedIndex, 0);
  assert.equal(leaf.pendingCategory, null);

  leaf = keywordKey(leaf, -4, context).state;
  assert.equal(leaf.focus, 'grid');
  assert.equal(leaf.selectedIndex, 1);
  assert.equal(leaf.pendingCategory, null);

  const plan = keywordMenuPlan(leaf, context);
  assert.equal(plan.renderState.pendingCategory, null);
  assert.equal(plan.renderState.selectedIndex, 1, 'first drawBg preserves pre-render selection');
  assert.equal(plan.renderState.focus, 'grid', 'focus remains in grid');

  const marker = plan.ops.find(op => op.art === 'p/RMGM');
  assert.ok(marker);
  assert.deepEqual([marker.x, marker.y], [88, 138]);

  const next = keywordKey(plan.renderState, -4, context).state;
  assert.equal(next.selectedIndex, 2);
  const nextPlan = keywordMenuPlan(next, context);
  assert.equal(nextPlan.renderState.selectedIndex, 2, 'normalized category retains navigation');
});

test('ROP1-B41 (S12-R4-V01) host openSecondary installs pendingCategory:null and first render preserves pre-render keys', () => {
  // openSecondary(keyword) installs fresh leaf with pendingCategory:null.
  // Intervening keys (OK, RIGHT) advance focus and selection; first render preserves selection 1.
  const h = makeHost(1);
  assert.equal(h.c.openSecondary('keyword'), true);
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
  assert.equal(h.c.secondary.leaf.focus, 'grid');

  assert.equal(h.c.secondaryRenderPoint(), null, 'subsequent idle frame needs no rebuild');
});

test('ROP1-B41 (S12-R4-V01) detail opened before first render keeps detail and underlying leaf selection', () => {
  // Detail opened before first render retains selection 1 on underlying leaf.
  const h = makeHost(1);
  assert.equal(h.c.openSecondary('keyword'), true);
  const targetId = h.c.secondary.leaf.enabledIds[1];

  h.c.secondaryKey('confirm');
  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.selectedIndex, 1);

  h.c.secondaryKey('confirm');
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, targetId);
  assert.equal(h.c.secondary.leaf.pendingCategory, null);

  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.ok(h.c.secondary.detail, 'detail remains open');
  assert.equal(h.c.secondary.detail.id, targetId);
  assert.equal(h.c.secondary.leaf.selectedIndex, 1, 'underlying leaf selection preserved');
  assert.equal(h.c.secondary.leaf.pendingCategory, null);
});

test('ROP1-B41 (S12-R4-V01) all packs retain pre-render keyword navigation', () => {
  for (const packId of [1, 2]) {
    const keywordStates = Array(80).fill(2);
    const context = { catalogs, keywordStates, packId };
    let leaf = createKeywordMenu(context);
    assert.equal(leaf.pendingCategory, null);
    leaf = keywordKey(leaf, -5, context).state;
    leaf = keywordKey(leaf, -4, context).state;
    assert.equal(leaf.selectedIndex, 1);
    const plan = keywordMenuPlan(leaf, context);
    assert.equal(plan.renderState.selectedIndex, 1);
    const marker = plan.ops.find(op => op.art === 'p/RMGM');
    assert.deepEqual([marker.x, marker.y], [88, 138]);
  }
});

test('ROP1-B39 (S12-R7-01) empty category grid ignores horizontal keys and cannot open stale slot', () => {
  // Native KeywordMenu_KeyPressed 0x4c940..0x4c95c / shiftCurSel 0x51570 moved selection via (0+1)%0 = 1;
  // approved ROP1-B39 ignores horizontal navigation in empty categories and ignores confirm on empty list.
  const keywordStates = Array(80).fill(0);
  keywordStates[0] = 2; // 의문의 초대, category 1
  keywordStates[1] = 2; // 각자의 사연, category 1
  const h = makeHost(1, keywordStates);
  assert.equal(h.c.openSecondary('keyword'), true);
  // Fresh category0 is empty; Right updates immediately under Approved ROP1-B125.
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 1);
  assert.equal(h.c.secondary.leaf.count, 2);
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [1, 0]);
  // Left switches back to category 0 immediately (count 0); Down does not enter grid under Approved ROP1-B125.
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  // Grid focus in empty category (e.g. from restored state or direct setup) ignores navigation.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };
  // Horizontal key in empty category does not move selection; OK produces no detail.
  h.c.secondaryKey('right');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.detail, null);
  // Packs 2-6 keep their existing zero-count no-op (no shared change).
  const emptyPack2 = createKeywordMenu({ keywordStates, catalogs, category: 0, focus: 'grid', packId: 2 });
  assert.deepEqual([...emptyPack2.enabledIds], []);
  assert.equal(keywordKey(emptyPack2, 6, { catalogs, keywordStates, packId: 2 }).state, emptyPack2);
});

test('ROP1-B39 (S12-R7-01) empty category Left does not move selection to -1', () => {
  // Native KeywordMenu_KeyPressed 0x4c970..0x4c988 / shiftCurSel 0x51570 created selection -1;
  // approved ROP1-B39 keeps selection at 0.
  const keywordStates = Array(80).fill(0);
  keywordStates[0] = 2; // 의문의 초대, category 1
  keywordStates[1] = 2; // 각자의 사연, category 1
  const h = makeHost(1, keywordStates);
  assert.equal(h.c.openSecondary('keyword'), true);

  // Switch to category 1 (count 2), then switch to category 0 (count 0).
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('left');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  // Set focus to grid for empty category navigation test.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  // Production host path: Left does not step selection to -1.
  h.c.secondaryKey('left');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);

  // Up key on selection 0 enters category focus.
  h.c.secondaryKey('up');
  assert.equal(h.c.secondary.leaf.focus, 'category');

  // Verify pack 1 via keywordKey:
  const ctx1 = { catalogs, keywordStates, packId: 1 };
  const baseGrid = Object.freeze({
    kind: 'keyword-menu',
    focus: 'grid',
    category: 0,
    count: 0,
    enabledIds: Object.freeze([]),
    enabledSlots: Object.freeze([0]),
    page: 0,
    pageCount: 1,
  });

  // Step Left and Right from 0: stay at 0
  assert.equal(keywordKey({ ...baseGrid, selectedIndex: 0 }, 4, ctx1).state.selectedIndex, 0);
  assert.equal(keywordKey({ ...baseGrid, selectedIndex: 0 }, 6, ctx1).state.selectedIndex, 0);
});
