// Actual GMenu app helpers/models;
// art decoding, base paint and room-render result are explicit unit doubles.
// No app bootstrap, game/CPU runtime, DOM framework or framebuffer assertion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { getRtcm } from '../src/resources/native-menu-text.js';
import { createNativeMenu, resolveMenuAction, inCancel, overviewTabAt,
  inOverviewContent } from '../src/ui/native-menu.js';
import { createMenuOwner, advanceOwner, restampState, buildCharacterRows,
  createCharacterList, createKeywordMenu, keywordKey } from '../src/ui/native-secondary-menu.js';
import { createRecordingAdapter } from '../src/render/native-secondary-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import { initOverviewPresentation, buildCharacterOverviewOps, buildKeywordOverviewOps,
  buildOptionsOverviewOps, overviewCommitValid, paintOverviewPreview,
  validateOverviewArt, captureKeywordLeafForOverview } from '../src/render/native-menu-overview.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const hostSource = extractHostFunctions(source, ['createPaintOwner',
  'overviewMenuOwnsPoint', 'queueOverviewMenuPoint', 'overviewPointPaintTab',
  'beginOverviewMenuRender', 'currentOverviewPreview', 'preflightMenuComposition',
  'composeMenuFrame', 'commitMenuComposition', 'stampMenuPaintIdentity',
  'handleNativeMenuPointer', 'handleMenuEffect', 'openSecondary', 'requestMenuPaint',
  'itemMenuOwnsPoint', 'itemMenuRenderPoint', 'charSelRenderPoint', 'charSelOwnsPoint',
  'decodePacked2', 'sanitizeOptionValues']).source;
const noop = () => {};

function make(tab = 0) {
  const c = vm.createContext({}), menu = createNativeMenu(); menu.open(tab);
  const snap = { mapId: 22, inventory: [13, 4], switches: { char: [64], keywords: [64] } };
  const session = { gamePack: { id: 1 }, snapshot: () => snap };
  const trace = [], notices = [], attrs = {}, adapter = createRecordingAdapter();
  const groups = new Map();
  const safeGroup = name => {
    if (!groups.has(name)) groups.set(name, Array.from({ length: 64 }, (_, i) => ({ group: name, child: i })));
    return groups.get(name);
  };
  Object.assign(c, { nativeMenu: menu, session, request: 1, secondary: null,
    transferDraft: null, pendingOverviewMenuPoint: null, pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    menuAcquireQueue: [], menuAcquireGen: 0, armedCombineSlot: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 }, menuRepaintWanted: null,
    nativeMenuLayer: { setAttribute: (key, value) => { attrs[key] = value; } },
    lastSnap: snap, lastPanelSig: null, lastPreflightFailure: null, halt: false,
    screen: 'game', catalogs, GAME_PACK: { id: 1 },
    gate: { isCurrent: token => token === c.request }, nativeTitleReturnOwnsInput: () => false,
    resolveMenuAction, inCancel, overviewTabAt, inOverviewContent,
    createMenuOwner, advanceOwner, restampState, createCharacterList,
    buildCharacterRows, describeNativeMenuDraw, validateNativeMenuAssets,
    initOverviewPresentation, buildCharacterOverviewOps, buildKeywordOverviewOps,
    buildOptionsOverviewOps, overviewCommitValid, paintOverviewPreview, validateOverviewArt,
    captureKeywordLeafForOverview,
    overviewPresentation: initOverviewPresentation(),
    menuRecipients: () => [], menuTransferDisabled: () => false,
    menuUiText: (_id, fallback) => fallback, syncChrome: noop,
    notify: text => notices.push(text), notifyPreflightFailure: text => notices.push(text),
    closeSecondary: () => { c.secondary = null; },
    secondarySourceIngame: () => ({ charStates: [1, ...new Array(24).fill(0)] }),
    currentProfileSafe: () => ({ options: [5, 1, 1, 3, 0] }),
    secondaryRtcm: () => Array.from({ length: 15 }, (_, i) => getRtcm(i)),
    sprites: { get: () => ({}) }, directionParts: () => new Array(81).fill({}),
    resolveNativeMenuAssets: () => ({ safeGroup, loadUrls: items => c.loadArt(items) }),
    loadArt: async items => items,
    paintNativeMenu: (_r, ops) => trace.push({ event: 'base', tab: ops.tab, leaf: ops.leaf }),
    secondaryCanvasAdapter: () => adapter,
    commitSecondaryRenderPoint: point => assert.equal(point, null),
    renderer: { font: {}, present: () => trace.push({ event: 'present' }) },
  });
  vm.runInContext(hostSource, c);
  c.paintOwner = c.createPaintOwner();
  return { c, menu, session, trace, notices, attrs, adapter };
}

test('S12-R3-03 the accepted overview Render consumes the pending keyword rebuild once', async () => {
  // GMenuFrame_Render 0x3b514..0x3b51c -> drawBg(0,1), then
  // 0x4cdc4..0x4cdd0 initializes the raw category and retains the ID tail.
  for (const allEnabled of [false, true]) {
    const h = make(2), keywordStates = Array(80).fill(allEnabled ? 2 : 0);
    for (const id of [0, 1, 2, 79]) keywordStates[id] = 2;
    const context = { catalogs, keywordStates, packId: 1 };
    let leaf = createKeywordMenu({ ...context, category: allEnabled ? 1 : 2,
      selectedIndex: allEnabled ? 31 : 1, enabledSlots: Array(81).fill(77) });
    for (const key of allEnabled ? [-4, -4, -16] : [-4, -16]) leaf = keywordKey(leaf, key, context).state;
    const bank = Array(21).fill(0);
    keywordStates.forEach((state, id) => { bank[id >> 2] |= state << ((3 - (id & 3)) * 2); });
    h.session.snapshot().switches.keywords = bank;
    h.c.overviewPresentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
    h.menu.keywordEnabledSlots = leaf.enabledSlots;
    h.menu.keywordCategory = leaf.category;
    const retained = h.c.overviewPresentation;
    const pre = await h.c.preflightMenuComposition(1, h.menu.snapshot());
    assert.equal(pre.status, 'ready');
    const preview = pre.prepared.overview.preview;
    assert.equal(preview.count, allEnabled ? 26 : 0);
    assert.equal(preview.selectedIndex, 0);
    assert.equal(preview.page, 0);
    assert.equal(h.c.overviewPresentation, retained, 'preflight cannot consume the rebuild');
    assert.equal(h.menu.keywordEnabledSlots, leaf.enabledSlots);
    h.c.paintOwner.begin(1);
    assert.equal(h.c.beginOverviewMenuRender(pre.prepared, 1, true), true);
    assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'painted');
    h.c.paintOwner.finish(1);
    assert.equal(h.c.overviewPresentation.keyword.pendingCategory, undefined);
    assert.deepEqual(h.c.overviewPresentation.keyword.enabledIds, preview.enabledIds);
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(preview.count), leaf.enabledSlots.slice(preview.count));
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(0, preview.count), preview.enabledIds);
    assert.equal(h.menu.keywordCategory, 0);
    bank.fill(255); // A later draw of normalized type10 must keep the snapshot.
    const repeated = h.c.currentOverviewPreview(2, h.session.snapshot());
    assert.deepEqual(repeated.enabledIds, preview.enabledIds);
    assert.equal(repeated.renderState, undefined);
  }
});

test('S12-R3-03 a stale overview Render leaves the pending category and backing bytes intact', async () => {
  const h = make(2), keywordStates = Array(80).fill(2);
  const context = { catalogs, keywordStates, packId: 1 };
  let leaf = createKeywordMenu({ ...context, category: 2, selectedIndex: 7 });
  leaf = keywordKey(leaf, -4, context).state;
  h.c.overviewPresentation = captureKeywordLeafForOverview(initOverviewPresentation(), leaf);
  h.menu.keywordEnabledSlots = leaf.enabledSlots;
  const retained = h.c.overviewPresentation;
  const pre = await h.c.preflightMenuComposition(1, h.menu.snapshot());
  assert.equal(pre.status, 'ready');
  h.c.request = 2;
  assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'stale');
  assert.equal(h.c.overviewPresentation, retained);
  assert.equal(h.menu.keywordEnabledSlots, leaf.enabledSlots);
});

test('raw overview touch then Enter installs the current bag and clears the old GMenu point', () => {
  const h = make();
  h.c.queueOverviewMenuPoint({ x: 20, y: 145 }); // keyword tab queued, current tab remains0
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, false);
  assert.equal(h.trace.length, 0);
  h.c.handleMenuEffect(h.menu.confirm()); // same Enter seam as actual app key listener
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, true);
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  assert.equal(h.c.overviewMenuOwnsPoint(), false);
  assert.equal(h.trace.length, 0, 'installing owner does not paint or process the earlier tab touch');
});

test('Approved ROP1-B20 (S06-07): negative X is replaceable and X=0 locks until Render', async () => {
  const negative = make();
  negative.c.queueOverviewMenuPoint({ x: -8, y: 123 });
  negative.c.queueOverviewMenuPoint({ x: 10, y: 10 });
  negative.c.queueOverviewMenuPoint({ x: 20, y: 145 });
  assert.equal(negative.c.pendingOverviewMenuPoint.x, 10);
  const negPre = await negative.c.preflightMenuComposition(1, negative.menu.snapshot());
  assert.equal(negPre.status, 'ready');
  assert.equal(negPre.prepared.overviewPaintTab, 0);
  negative.c.paintOwner.begin(1);
  assert.equal(negative.c.beginOverviewMenuRender(negPre.prepared, 1, true), true);
  negative.c.paintOwner.finish(1);
  assert.equal(negative.c.pendingOverviewMenuPoint, null);
  assert.equal(negative.menu.snapshot().tab, 0, 'outside first positive point prevents later keyword tab hit');
  const zero = make();
  zero.c.queueOverviewMenuPoint({ x: 0, y: 123 });
  zero.c.queueOverviewMenuPoint({ x: 10, y: 10 });
  zero.c.queueOverviewMenuPoint({ x: 20, y: 145 });
  assert.equal(zero.c.pendingOverviewMenuPoint.x, 0);
  assert.equal(zero.c.pendingOverviewMenuPoint.y, 123);
  const zeroPre = await zero.c.preflightMenuComposition(1, zero.menu.snapshot());
  assert.equal(zeroPre.status, 'ready');
  zero.c.paintOwner.begin(1);
  assert.equal(zero.c.beginOverviewMenuRender(zeroPre.prepared, 1, true), true);
  zero.c.paintOwner.finish(1);
  assert.equal(zero.c.pendingOverviewMenuPoint, null, 'the locked X=0 point is consumed');
  assert.equal(zero.menu.snapshot().tab, 0, 'the later keyword tab hit does not replace X=0');
  const idleNegative = make(); idleNegative.c.queueOverviewMenuPoint({ x: -8, y: 123 });
  const neg = await idleNegative.c.preflightMenuComposition(1, idleNegative.menu.snapshot());
  idleNegative.c.paintOwner.begin(1);
  assert.equal(idleNegative.c.beginOverviewMenuRender(neg.prepared, 1, true), true);
  idleNegative.c.paintOwner.finish(1);
  assert.equal(idleNegative.c.pendingOverviewMenuPoint.x, -8, 'negative X is not consumed');
  const idleZero = make(); idleZero.c.queueOverviewMenuPoint({ x: 0, y: 123 });
  const z = await idleZero.c.preflightMenuComposition(1, idleZero.menu.snapshot());
  idleZero.c.paintOwner.begin(1);
  assert.equal(idleZero.c.beginOverviewMenuRender(z.prepared, 1, true), true);
  idleZero.c.paintOwner.finish(1);
  assert.equal(idleZero.c.pendingOverviewMenuPoint, null, 'X0 is consumed even outside a hitbox');
});

// Approved ROP1-B20 (S06-07): queueOverviewMenuPoint keeps pending X>=0, so a
// char-tab point queued during the keyword preflight does not replace it.
test('Approved ROP1-B20 (S06-07): X=0 stays through the RMKW await', async () => {
  const h = make(2); h.c.queueOverviewMenuPoint({ x: 0, y: 140 });
  const oldPoint = h.c.pendingOverviewMenuPoint;
  let signal, release;
  const reached = new Promise(resolve => { signal = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  let heldOnce = false;
  h.c.loadArt = async items => {
    if (!heldOnce && items[0].group === 'p/RMKW') {
      heldOnce = true; signal(); await held;
    }
    return items;
  };
  const pending = h.c.preflightMenuComposition(1, h.menu.snapshot());
  await reached;
  const rev = h.menu.snapshot().rev;
  h.c.queueOverviewMenuPoint({ x: 20, y: 123 });
  assert.equal(h.c.pendingOverviewMenuPoint, oldPoint);
  assert.equal(h.menu.snapshot().rev, rev, 'a rejected point does not invalidate via the logical revision');
  release();
  const pre = await pending;
  assert.equal(pre.status, 'ready');
  assert.equal(pre.prepared.overviewPoint, oldPoint);
  assert.equal(pre.prepared.overviewPaintTab, 2);
  assert.equal(pre.prepared.overview.preview.kind, 'keyword-overview');
  assert.equal(h.trace.length, 0, 'preflight never paints');
  h.c.paintOwner.begin(1);
  assert.equal(h.c.beginOverviewMenuRender(pre.prepared, 1, true), true);
  assert.equal(h.c.commitMenuComposition(pre.prepared, 1, true), 'painted');
  h.c.paintOwner.finish(1);
  assert.equal(h.menu.snapshot().tab, 2);
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  assert.equal(h.trace.filter(x => x.event === 'present').length, 1);
});

test('retiring GMenu invalidates unchanged outer receipt before a failed room Render or a successful old callback', async () => {
  for (const roomPainted of [false, true]) {
    const h = make(1), outer = h.menu.snapshot();
    h.c.menuPaintIdentity = { epoch: outer.epoch, rev: outer.rev, seq: 7 };
    h.c.stampMenuPaintIdentity();
    h.c.queueOverviewMenuPoint({ x: 80, y: 150 }); // open the current character leaf
    h.c.paintOwner.begin(1);
    const result = await h.c.composeMenuFrame({
      preflight: () => h.c.preflightMenuComposition(1, h.menu.snapshot()),
      renderRoom: async prepared => {
        assert.equal(h.c.beginOverviewMenuRender(prepared, 1, true), true);
        assert.equal(h.c.secondary.kind, 'char');
        assert.equal(h.menu.snapshot().epoch, outer.epoch);
        assert.equal(h.menu.snapshot().rev, outer.rev, 'secondary installation can retain both outer fields');
        assert.deepEqual([h.c.menuPaintIdentity.epoch, h.c.menuPaintIdentity.rev, h.c.menuPaintIdentity.seq], [-1, -1, 7]);
        assert.equal(h.attrs['data-paint-epoch'], '-1');
        assert.equal(h.attrs['data-paint-rev'], '-1');
        await Promise.resolve(); // pending room renderer; no composition commit yet
        return roomPainted;
      },
      commit: prepared => h.c.commitMenuComposition(prepared, 1, true),
    });
    h.c.paintOwner.finish(1);
    assert.equal(result, roomPainted ? 'painted' : 'stale');
    assert.deepEqual([h.c.menuPaintIdentity.epoch, h.c.menuPaintIdentity.rev], [-1, -1]);
    assert.equal(h.c.menuPaintIdentity.seq, roomPainted ? 8 : 7);
    assert.equal(h.trace.filter(x => x.event === 'present').length, roomPainted ? 1 : 0);
    assert.equal(h.c.pendingOverviewMenuPoint, null);
  }
});
