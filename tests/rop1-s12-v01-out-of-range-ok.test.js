import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
import {
  createMenuOwner, advanceOwner, restampState, isLiveFor,
  createKeywordMenu, buildKeywordEnabledIds, keywordKey, keywordTouch, keywordCellZone,
  createKeywordDetail, keywordDetailKey, keywordDetailTouch,
} from '../src/ui/native-secondary-menu.js';
import {
  keywordMenuPlan, keywordDetailComposedPlan, createRecordingAdapter, paintPlan,
} from '../src/render/native-secondary-menu.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const names = [
  'secondaryTouchAt', 'secondaryKey', 'secondaryKeyCode',
  'secondaryRenderPoint', 'commitSecondaryRenderPoint', 'closeSecondaryDetail',
  'runSecondaryEffect', 'openKeywordDetail', 'keywordEntryState', 'rebuildKeywordCategory',
  'keywordPlanContext', 'decodePacked2', 'buildSecondaryPlan',
  'commitMenuComposition', 'stampMenuPaintIdentity', 'requestMenuPaint',
  'charSelRenderPoint', 'charSelOwnsPoint', 'openSecondary',
];
const hostSource = extractHostFunctions(source, names).source;
const noop = () => {};

function openingKeywordStates() {
  const states = Array(80).fill(0);
  for (const id of [0, 1, 4, 2, 3, 79]) states[id] = 2;
  return states;
}

function makeHost(packId = 1, keywordStates = openingKeywordStates()) {
  const c = vm.createContext({});
  const states = [...keywordStates];
  const packed = Array(20).fill(0);
  states.forEach((state, id) => {
    packed[id >> 2] |= state << (6 - 2 * (id & 3));
  });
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
    keywordDetailComposedPlan, paintPlan, createKeywordMenu, buildKeywordEnabledIds, isLiveFor,
    paintOwner: { busy: () => false }, renderGame: noop,
    markKeywordRead: (_session, _catalogs, id) => {
      states[id] = 3;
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

test('ROP1-B98 (S12-V01) shipped opening empty-category sequence ignores Left+OK and keeps keyword 0 unread', () => {
  // Native KeywordMenu_KeyPressed 0x4c8ec (0x4c9a0..0x4c9dc) + KeywordDscMenu_OnMsgOpen 0x4bd44
  // (0x4bdb0..0x4bde8) + shiftCurSel 0x51570 read unsigned _enAbledKeywordIdx[sel & 0xff] (0x8bd24)
  // with no count/bounds check, so sel=-1 read 0x8be23 (=0) and opened/marked keyword 0.
  // Approved ROP1-B39 + ROP1-B98 keep selection in range and ignore OK on empty/out-of-range slots.
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');

  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 1);
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  // Approved ROP1-B125: Left rebuilds category 0 (empty) at once, so Down stays in category focus (ROP1-B39).
  h.c.secondaryKey('left');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.equal(h.c.secondary.leaf.category, 0);
  assert.equal(h.c.secondary.leaf.count, 0);
  assert.equal(h.c.secondary.leaf.focus, 'category');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  // Empty-category grid focus is no longer reachable by keys; force it to keep the ROP1-B98 OK guard covered.
  h.c.secondary.leaf = { ...h.c.secondary.leaf, focus: 'grid' };

  h.c.secondaryKey('left');
  h.c.secondaryKey('confirm');
  assert.equal(h.c.secondary.leaf.selectedIndex, 0);
  assert.equal(h.c.secondary.detail, null);
  assert.equal(h.states[0], 2, 'keyword 0 keeps unread state 2');
});

test('ROP1-B98 (S12-V01) host openKeywordDetail rejects out-of-range signed/unsigned listIndex and slot mismatches', () => {
  // Cite: KeywordMenu_KeyPressed 0x4c8ec (0x4c9c0..0x4c9cc), KeywordDscMenu_OnMsgOpen 0x4bd44
  // (0x4bdb0..0x4bde8), _enAbledKeywordIdx 0x8bd24.
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  for (const outOfRange of [-1, -2, -128, 3, 81, 127, 255]) {
    h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: outOfRange, markRead: true });
    assert.equal(h.c.secondary.detail, null, `openKeywordDetail rejects listIndex=${outOfRange}`);
    assert.equal(h.states[0], 2, `keyword 0 stays state 2 after rejected listIndex=${outOfRange}`);
  }

  // Slot/id mismatch (id 0 claimed for listIndex 0 where enabledIds[0] is 4) is rejected.
  h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: 0, markRead: true });
  assert.equal(h.c.secondary.detail, null);
  assert.equal(h.states[0], 2);

  // Valid in-range slot (listIndex 2 -> enabledIds[2] === 0) opens and marks read (2 -> 3).
  h.c.runSecondaryEffect({ type: 'open-keyword-detail', id: 0, listIndex: 2, markRead: true });
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, 0);
  assert.equal(h.c.secondary.detail.listIndex, 2);
  assert.equal(h.states[0], 3);
});

test('ROP1-B98 (S12-V01) host OK and render ignore out-of-range signed/unsigned selections without OOB slot read', () => {
  // Cite: KeywordMenu_KeyPressed 0x4c8ec (0x4c9c0..0x4c9cc), KeywordMenu_drawBg 0x4caac (0x4ccb4..0x4cccc).
  const h = makeHost(1, openingKeywordStates());
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.equal(h.c.secondary.leaf.focus, 'grid');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1, 0]);

  for (const outOfRange of [-1, -2, -128, 3, 81, 127, 255]) {
    advanceOwner(h.c.secondary.owner);
    h.c.secondary.leaf = restampState(
      Object.freeze({ ...h.c.secondary.leaf, selectedIndex: outOfRange }),
      h.c.secondary.owner,
    );
    h.c.secondaryKey('confirm');
    assert.equal(h.c.secondary.detail, null, `OK ignored for selectedIndex=${outOfRange}`);
    assert.equal(h.states[0], 2, `keyword 0 unread preserved for selectedIndex=${outOfRange}`);

    assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted',
      `render succeeds without OOB slot read for selectedIndex=${outOfRange}`);
    const plan = keywordMenuPlan(h.c.secondary.leaf, {
      keywordStates: h.states, catalogs, packId: 1,
    });
    const footer = plan.ops.find(op => op.op === 'text');
    assert.equal(footer.text, catalogs.rtgm.entries[25].text,
      `out-of-range selection ${outOfRange} renders RTGM25 instead of a stale slot subject`);
  }

  // Valid in-range slot (selectedIndex 2 -> enabledIds[2] === 0) still opens and marks read (2 -> 3).
  advanceOwner(h.c.secondary.owner);
  h.c.secondary.leaf = restampState(
    Object.freeze({ ...h.c.secondary.leaf, selectedIndex: 2 }),
    h.c.secondary.owner,
  );
  h.c.secondaryKey('confirm');
  assert.ok(h.c.secondary.detail);
  assert.equal(h.c.secondary.detail.id, 0);
  assert.equal(h.c.secondary.detail.listIndex, 2);
  assert.equal(h.states[0], 3);
});

test('ROP1-B98 (S12-V01) Pack 1 touch confirm reads enabledIds rather than stale enabledSlots; Pack 2 unchanged', () => {
  // Cite: KeywordMenu_checkTouchPoint 0x4c0f4 / KeywordDscMenu_OnMsgOpen 0x4bd44.
  const states = Array(80).fill(0);
  states[1] = 2;
  states[4] = 2;
  const h = makeHost(1, states);
  assert.equal(h.c.openSecondary('keyword'), true);
  h.c.secondaryKey('right');
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  h.c.secondaryKey('down');
  assert.deepEqual([...h.c.secondary.leaf.enabledIds], [4, 1]);

  // Inject stale backing slots (id 0 at slot 0) while enabledIds has [4, 1].
  advanceOwner(h.c.secondary.owner);
  h.c.secondary.leaf = restampState(Object.freeze({
    ...h.c.secondary.leaf,
    enabledSlots: Object.freeze(Array(81).fill(0)),
    selectedIndex: 0,
  }), h.c.secondary.owner);

  const cell0 = keywordCellZone(0);
  h.c.secondaryTouchAt(cell0.x + 1, cell0.y + 1);
  assert.equal(h.c.commitMenuComposition(h.plan(), 1, true), 'painted');
  assert.ok(h.c.secondary.detail, 'touch confirm opens the valid enabledIds[0] detail');
  assert.equal(h.c.secondary.detail.id, 4);
  assert.equal(h.states[4], 3);
  assert.equal(h.states[0], 0);

  // Pack 2 behaviour remains identical.
  const h2 = makeHost(2, openingKeywordStates());
  assert.equal(h2.c.openSecondary('keyword'), true);
  h2.c.secondaryKey('right');
  h2.c.secondaryKey('down');
  assert.deepEqual([...h2.c.secondary.leaf.enabledIds], [4, 1, 0]);
  h2.c.secondaryKey('confirm');
  assert.equal(h2.c.secondary.detail?.id, 4);
});
