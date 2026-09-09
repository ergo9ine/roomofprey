// Production Keyword helpers with a synthetic bank and explicit recording doubles.
// Input ordering and mounted callback routing only; no whole-game or pixel claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs, getKeywordCategory } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import { createMenuOwner, advanceOwner, restampState, isLiveFor,
  createKeywordMenu, keywordKey, keywordTouch, createKeywordDetail,
  keywordDetailKey, keywordDetailTouch } from '../src/ui/native-secondary-menu.js';
import { keywordMenuPlan, createRecordingAdapter, paintPlan } from '../src/render/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const names = ['secondaryTouchAt', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'commitSecondaryRenderPoint', 'closeSecondaryDetail',
  'runSecondaryEffect', 'openKeywordDetail', 'keywordEntryState',
  'keywordPlanContext', 'decodePacked2', 'buildSecondaryPlan',
  'commitMenuComposition', 'stampMenuPaintIdentity', 'requestMenuPaint',
  'charSelRenderPoint', 'charSelOwnsPoint'];
const hostSource = extractHostFunctions(source, names).source;
const noop = () => {};
const categoryIds = category => Array.from({ length: 80 }, (_, id) => id)
  .filter(id => getKeywordCategory(catalogs, id) === category);

function make({ focus = 'category', category = 0, unread = false, allKeywords = false } = {}) {
  const c = vm.createContext({}), owner = createMenuOwner('keyword-unit');
  const states = new Array(80).fill(0);
  // Distinct counts expose immediate-touch-before-Right regressions.
  for (const id of [...categoryIds(0).slice(0, 1), ...categoryIds(1).slice(0, 4), ...categoryIds(2).slice(0, 2)]) states[id] = 3;
  if (allKeywords) states.fill(2);
  if (unread) {
    states.fill(0);
    states[4] = 1; states[48] = 2; states[1] = 2; states[0] = 2;
  }
  const packed = new Array(20).fill(0);
  states.forEach((state, id) => { packed[id >> 2] |= state << (6 - 2 * (id & 3)); });
  const session = { gamePack: { id: 1 }, snapshot: () => ({ switches: { keywords: packed } }) };
  const leaf = createKeywordMenu({ keywordStates: states, catalogs, category, focus, owner });
  const target = { kind: 'keyword', phase: 'ingame', owner, leaf, detail: null, renderPoint: null };
  const menu = createNativeMenu(); menu.open(2);
  Object.assign(c, { secondary: target, nativeMenu: menu, session, catalogs,
    request: 1, GAME_PACK: { id: 1 }, halt: false, lastSnap: session.snapshot(),
    lastPanelSig: null, menuRepaintWanted: null, menuAcquireQueue: [], menuAcquireGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, nativeMenuLayer: null,
    pendingCharSelPoint: null,
    gate: { isCurrent: token => token === c.request }, nativeTitleReturnOwnsInput: () => false,
    syncChrome: noop, notify: message => { throw new Error(message); },
    itemMenuRenderPoint: () => null, paintNativeMenu: noop,
    secondaryCanvasAdapter: () => c.adapter, assertSecondaryArtReady: noop,
    createMenuOwner, advanceOwner, restampState, isLiveFor, keywordKey, keywordTouch,
    createKeywordDetail, keywordDetailKey, keywordDetailTouch, keywordMenuPlan, paintPlan,
    adapter: createRecordingAdapter(), renderer: { present: noop },
  });
  vm.runInContext(hostSource, c);
  const plan = () => {
    const live = menu.snapshot();
    return { epoch: live.epoch, rev: live.rev, tab: live.tab, acquireGen: 0,
      acquireHead: null, acquire: null, secondary: target, notice: null,
      ops: null, assets: {}, texts: {}, secondaryPre: { status: 'ready', live: owner, groups: {} } };
  };
  return { c, target, owner, plan, packed };
}

test('Approved ROP1-B125 (S12-01): raw category point then Right updates category 1 immediately and commits painted at Render', () => {
  const h = make();
  h.c.secondaryTouchAt(119, 117); // category1 rectangle, delivered before Right
  assert.equal(h.target.leaf.category, 0, 'raw point must not eagerly select category1');
  assert.equal(h.target.leaf.count, 1);
  assert.equal(h.target.renderPoint.x, 119);
  h.c.secondaryKey('right');
  assert.equal(h.target.leaf.category, 1);
  // Approved ROP1-B125 (S12-01, round 14): Right updates category list, count and selection immediately.
  assert.equal(h.target.leaf.count, 4);
  assert.equal(h.target.leaf.pendingCategory, null);
  assert.equal(h.target.renderPoint.x, 119);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.deepEqual([h.target.leaf.category, h.target.leaf.count, h.target.leaf.selectedIndex, h.target.leaf.page], [1, 4, 0, 0]);
  assert.equal(h.target.renderPoint, null);
  assert.ok(h.c.adapter.calls.length > 0);
});

test('Approved ROP1-B125 (S12-01): production right/down/right updates category and steps grid immediately', () => {
  const h = make({ allKeywords: true });
  const oldIds = h.target.leaf.enabledIds;
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryKey('right');
  assert.notEqual(h.target.leaf.enabledIds, oldIds);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.count, 43);
  assert.equal(h.target.leaf.selectedIndex, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.target.leaf.enabledIds[0], 74);
  assert.equal(h.target.leaf.enabledIds[1], 73);
  assert.equal(h.c.secondaryRenderPoint(), null, 'no pending category rebuild needed');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.leaf.count, 43);
  assert.equal(h.target.leaf.selectedIndex, 1);
});

test('Approved ROP1-B125 (S12-01): a retained cell point confirms the newly selected category', () => {
  const h = make();
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(66, 138);
  const receipt = h.c.secondaryRenderPoint();
  // In category 1, first enabled ID is 16.
  assert.equal(receipt.result.effect.id, 16);
  assert.equal(receipt.result.state.count, 4);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail.id, 16);
  assert.equal(h.target.leaf.count, 4);
});

test('Approved ROP1-B125 (S12-01): returning to the same category via keyboard updates immediately without pending category', () => {
  const h = make({ allKeywords: true });
  const oldIds = h.target.leaf.enabledIds;
  assert.equal(oldIds[0], 78);
  const readCalls = [], notices = [];
  const state78 = () => (h.packed[19] >>> 2) & 3;
  h.c.markKeywordRead = (_session, _catalogs, id) => {
    readCalls.push(id);
    const shift = 6 - 2 * (id & 3);
    h.packed[id >> 2] = (h.packed[id >> 2] & ~(3 << shift)) | (3 << shift);
  };
  h.c.notify = message => notices.push(message);
  h.c.secondaryKey('right');
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(66, 138);
  const point = h.target.renderPoint;
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.id, 78, 'touch confirms selected ID');
  assert.equal(receipt.result.effect.markRead, true);
  assert.deepEqual([...receipt.result.state.enabledIds], oldIds);
  assert.equal(receipt.result.state.selectedIndex, 0);
  assert.equal(state78(), 2, 'projection does not mutate the live keyword bank');
  h.c.renderer.present = () => { throw Error('intentional failed present'); };
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'failed');
  assert.equal(notices.length, 1);
  assert.equal(state78(), 2);
  assert.deepEqual(readCalls, []);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.target.detail, null);
  h.c.renderer.present = () => {
    assert.equal(state78(), 2, 'live read mark commits after successful present');
    assert.equal(h.target.detail, null);
  };
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.detail.id, 78);
  assert.equal(state78(), 3);
  assert.deepEqual(readCalls, [78]);
  assert.equal(h.target.renderPoint, null);
  h.c.commitSecondaryRenderPoint(receipt);
  assert.deepEqual(readCalls, [78], 'a stale projection cannot mark read twice');
});

test('Approved ROP1-B125 (S12-01): a detail opened before Render opens the newly selected category keyword', () => {
  const h = make();
  h.c.secondaryKey('right');
  h.c.secondaryKey('down');
  h.c.secondaryTouchAt(99, 117);
  const point = h.target.renderPoint;
  h.c.secondaryKey('confirm');
  // Category 1 first keyword is 16.
  assert.equal(h.target.detail.id, 16);
  assert.equal(h.target.leaf.count, 4);
  assert.equal(h.c.secondaryRenderPoint(), null, 'no pending background rebuild needed');
  assert.equal(h.target.detail.id, 16);
  assert.equal(isLiveFor(h.target.detail, h.owner), true);
  assert.equal(h.target.renderPoint, point);
});

test('keyboard detail keeps the pending list point until returning to the list clears it', () => {
  const h = make({ focus: 'grid', category: 1 });
  const id = h.target.leaf.enabledIds[0];
  h.c.secondaryTouchAt(99, 117); // pending category0 point should never leak from detail
  const point = h.target.renderPoint;
  h.c.secondaryKey('confirm');
  assert.equal(h.target.detail.kind, 'keyword-detail');
  assert.equal(h.target.detail.id, id);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.renderPoint, point);
  assert.equal(h.c.secondaryRenderPoint(), null);
  h.c.closeSecondaryDetail();
  assert.equal(h.target.detail, null);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.leaf.category, 1);
  assert.equal(h.target.leaf.focus, 'grid');
  assert.equal(h.c.secondaryRenderPoint(), null);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.target.leaf.category, 1, 'old category0 point cannot run in the returned list');
  assert.equal(h.target.detail, null);
});

test('mounted Character/Keyword Cancel dispatches raw Pack1 cancel point and preserves legacy fallback', () => {
  const mountSource = extractHostFunctions(source, ['secondarySignature', 'syncSecondaryLayer']).source;
  for (const kind of ['char', 'keyword']) for (const pack of [1, 2]) {
    const calls = [], layer = { hidden: false }; let actions;
    const capture = (_document, _layer, _leaf, handlers) => { actions = handlers; return { unmount: noop }; };
    const c = vm.createContext({ GAME_PACK: { id: pack }, secondary: { kind, phase: 'ingame',
      owner: createMenuOwner(kind), leaf: { selectedIndex: 0 }, detail: null },
      ensureSecondaryLayer: () => layer, secondaryMount: null, secondaryMountSig: null,
      document: {}, mountCharacterList: capture, mountKeywordMenu: capture,
      secondaryTouchAt: (...point) => calls.push({ route: 'point', point }),
      secondaryCancel: () => calls.push({ route: 'legacy-cancel' }),
      console: { error: error => { throw error; } } });
    vm.runInContext(mountSource, c);
    c.syncSecondaryLayer();
    assert.equal(typeof actions?.onCancel, 'function');
    actions.onCancel();
    assert.deepEqual(calls, pack === 1 ? [{ route: 'point', point: [230, 390] }] : [{ route: 'legacy-cancel' }]);
  }
});


test('unread selected-cell retiring list omits the read marker before present, without early bank write or reorder', () => {
  const h = make({ focus: 'grid', category: 1, unread: true });
  h.c.secondaryKey('right');
  const ids = h.target.leaf.enabledIds;
  assert.deepEqual([...ids], [4, 48, 1, 0]);
  assert.equal(h.target.leaf.selectedIndex, 1);
  const state48 = () => (h.packed[12] >>> 6) & 3;
  const marker48 = op => op.art === 'p/RMGC' && op.x === 86 && op.y === 146;
  const liveBefore = [...h.packed];
  assert.equal(h.c.buildSecondaryPlan(null).ops.some(marker48), true, 'unread live list has the selected-cell marker');
  h.c.secondaryTouchAt(89, 139);
  const receipt = h.c.secondaryRenderPoint();
  assert.equal(receipt.result.effect.type, 'open-keyword-detail');
  assert.equal(receipt.result.effect.id, 48);
  assert.equal(receipt.result.effect.markRead, true);
  const retiring = h.c.buildSecondaryPlan(receipt);
  assert.equal(retiring.kind, 'keyword-menu');
  assert.equal(retiring.ops.some(marker48), false, 'native markRead precedes the retiring list picture');
  assert.deepEqual(h.packed, liveBefore, 'paint projection never writes the actual bank');
  assert.equal(h.target.detail, null);
  assert.equal(h.target.leaf.enabledIds, ids, 'projection leaves the frozen category ordering intact');
  const presented = [], readCalls = [];
  h.c.renderer.present = () => presented.push({ state: state48(), detail: h.target.detail,
    marker: h.c.adapter.calls.some(marker48), draws: h.c.adapter.calls.length });
  h.c.markKeywordRead = (_session, _catalogs, id) => {
    readCalls.push(id);
    assert.equal(presented.length, 1, 'actual read mutation remains after a successful present');
    const shift = 6 - 2 * (id & 3);
    h.packed[id >> 2] = (h.packed[id >> 2] & ~(3 << shift)) | (3 << shift);
  };
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(presented.length, 1);
  assert.equal(presented[0].state, 2);
  assert.equal(presented[0].detail, null);
  assert.equal(presented[0].marker, false, 'real recording adapter drew no stale unread marker');
  assert.ok(presented[0].draws > 0);
  assert.deepEqual(readCalls, [48]);
  assert.equal(state48(), 3);
  assert.equal(h.target.detail.id, 48);
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.target.leaf.enabledIds, ids);
  assert.deepEqual([...ids], [4, 48, 1, 0], 'reading cannot resort or jump selection');
  assert.equal(h.target.leaf.selectedIndex, 1);
  h.c.commitSecondaryRenderPoint(receipt);
  assert.deepEqual(readCalls, [48], 'a replayed receipt cannot reapply the read effect');
});
