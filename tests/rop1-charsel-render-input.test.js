// Actual CharSel functions with synthetic state and the recording unit harness.
// No game, art decoding, browser, guest CPU, save loading or public PASS claim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { createNativeMenu, resolveMenuAction, menuQueueEntryValid,
  slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent } from '../src/ui/native-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets, paintNativeMenu } from '../src/render/native-menu.js';
import { buildCharacterRows } from '../src/ui/native-secondary-menu.js';
import { loadCatalogs, getProfileSex, getProfileSkill, getProfileName, getItemName, getItemDsc } from '../src/resources/catalogs.js';
import { unlockedCharacters } from '../src/game/player-actions.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const hostSource = extractHostFunctions(source, [
  'createPaintOwner', 'runAction', 'takeOwnedAction', 'runItemMenuEffectAction',
  'handleMenuEffect', 'applyMenuUseSlot', 'closeNativeMenu', 'clearMenuDrafts',
  'requestMenuPaint', 'stampMenuPaintIdentity', 'itemMenuOwnsPoint',
  'queueItemMenuPoint', 'itemMenuRenderPoint', 'itemMenuAcquireAfterPoint',
  'charSelOwnsPoint', 'queueCharSelPoint', 'charSelRenderPoint', 'runCharSelTransferAction',
  'handleNativeMenuPointer', 'commitMenuComposition',
  'preflightMenuComposition', 'resolveNativeMenuAssets', 'loadMenuImagesBounded',
  'overviewMenuOwnsPoint', 'overviewPointPaintTab', 'decodePacked2', 'menuRecipients',
]).source;
const noop = () => {};
const plain = value => JSON.parse(JSON.stringify(value));
const recipients = Array.from({ length: 8 }, (_, row) => ({ row, profile: row + 1 }));
const fixture = readFileSync(resolve(root, 'tests/rop1-item-menu-render-input.test.js'), 'utf8');
let harnessSource = fixture.slice(fixture.indexOf('function make('), fixture.indexOf("\ntest('queued point"));
assert.ok(harnessSource.startsWith('function make('));
const one = (old, next) => {
  assert.equal(harnessSource.split(old).length, 2, old.slice(0, 90));
  harnessSource = harnessSource.replace(old, next);
};
one('getTransferRecipients: () => [{ row: 0, profile: 1 }]',
  'getTransferRecipients: () => c.transferTestRecipients ?? recipients');
one("menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,", `
    menuUiText: (_id, fallback) => fallback, menuTransferDisabled: () => false,
    transferItemTo: (owner, _snap, _catalogs, slot, row) => {
      owner.useData = [13, slot, row + 1]; trace.push({ event: 'confirm-transfer', slot, row });
      return { slot, profile: row + 1 };
    },
    getProfileName: (_catalogs, profile) => 'profile' + profile,`);
one('assets: {}, texts: {}', 'assets: { transferEntries: recipients, charSelCancelEntries: recipients }, texts: {}');
const make = new Function('vm', 'assert', 'createNativeMenu', 'resolveMenuAction', 'menuQueueEntryValid',
  'slotAt', 'popupAt', 'inCancel', 'overviewTabAt', 'inOverviewContent', 'describeNativeMenuDraw',
  'hostSource', 'noop', 'recipients', 'installHostInputState', harnessSource + '\nreturn make;')(
  vm, assert, createNativeMenu, resolveMenuAction, menuQueueEntryValid,
  slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent, describeNativeMenuDraw,
  hostSource, noop, recipients, installHostInputState);

function chooser() {
  const h = make();
  h.c.transferDraft = { slot: 0 };
  h.session.useData = [13, 0, -1];
  h.menu.syncExternal({ transferOpen: true });
  h.trace.length = 0;
  return h;
}

// Approved ROP1-B20 (S06-07): queueCharSelPoint keeps the first X>=0 point.
test('Approved ROP1-B20 (S06-07): char-select X=0 is not replaced', () => {
  const h = chooser();
  assert.equal(h.c.queueCharSelPoint({ x: 0, y: 146 }), true);
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 146 }), true, 'the owner still accepts the call');
  assert.equal(h.c.pendingCharSelPoint.x, 0);
  assert.equal(h.c.pendingCharSelPoint.y, 146);
});

test('row point stays raw; Down precedes scheduled SAME-row confirm and retiring selection1', () => {
  const h = chooser(), old = h.prepared();
  assert.equal(h.c.queueCharSelPoint({ x: 110, y: 146 }), true);
  assert.equal(h.menu.snapshot().transferSel, 0);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  h.menu.move('down'); h.c.requestMenuPaint(1);
  assert.equal(h.menu.snapshot().transferSel, 1);
  assert.equal(h.commit(old), 'stale');
  assert.equal(h.c.pendingCharSelPoint.x, 110, 'rev move keeps live owner point');
  const current = h.prepared();
  assert.equal(h.commit(current, false), 'painted');
  assert.equal(h.menu.isOpen(), true, 'incidental Render cannot execute raw point');
  assert.equal(h.c.pendingCharSelPoint.x, 110);
  h.trace.length = 0;
  assert.equal(h.commit(current), 'painted');
  assert.deepEqual(h.trace.filter(x => x.event === 'confirm-transfer'), [{ event: 'confirm-transfer', slot: 0, row: 1 }]);
  assert.deepEqual(h.session.useData, [13, 0, 2]);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.admittedCharSelRender, null);
  const body = h.trace.find(x => x.event === 'paint' && x.part === 'item').ops;
  assert.equal(body.draws.filter(x => x.op === 'transfer-row').length, 5);
  assert.deepEqual(body.draws.filter(x => x.op === 'transfer-row' && x.selected).map(x => x.index), [1]);
  assert.equal(body.draws.at(-1).op, 'cancel');
  assert.equal(h.c.menuPaintIdentity.epoch, -1);
  assert.equal(h.c.menuPaintIdentity.rev, -1);
  assert.notEqual(h.c.menuPaintIdentity.epoch, h.menu.snapshot().epoch);
  assert.ok(h.trace.findIndex(x => x.event === 'confirm-transfer') < h.trace.findIndex(x => x.part === 'item'));
});

test('standalone different row selects during Render; later same row confirms exactly once', () => {
  const h = chooser();
  h.c.queueCharSelPoint({ x: 110, y: 146 });
  assert.equal(h.commit(), 'painted');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().transferSel, 1);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  assert.equal(h.c.menuPaintIdentity.rev, h.menu.snapshot().rev);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 0);
  h.c.queueCharSelPoint({ x: 110, y: 146 });
  assert.equal(h.commit(), 'painted');
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
});

test('queued cancel returns to ItemMenu but entered CharSel still draws reset selection0 and cancel', () => {
  const h = chooser(); h.menu.move('down');
  const entered = h.prepared();
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  assert.notEqual(h.c.transferDraft, null, 'input alone keeps CharSel owner');
  assert.equal(h.commit(entered), 'painted');
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.deepEqual(h.session.useData, [13, 0, -1]);
  const body = h.trace.find(x => x.event === 'paint' && x.part === 'item').ops;
  assert.deepEqual(body.draws.filter(x => x.op === 'transfer-row' && x.selected).map(x => x.index), [0]);
  assert.equal(body.draws.at(-1).op, 'cancel');
  assert.equal(h.c.menuPaintIdentity.epoch, -1);
  assert.equal(h.c.menuPaintIdentity.rev, -1);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.admittedCharSelRender, null);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 0);
});

test('same epoch/rev selected0 cancel invalidates receipt before a retiring body paint failure', () => {
  const h = chooser(), entered = h.prepared();
  h.c.menuPaintIdentity = { epoch: entered.epoch, rev: entered.rev, seq: 7 };
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  const recordingPaint = h.c.paintNativeMenu;
  h.c.paintNativeMenu = (...args) => {
    if (args[4].part === 'item') {
      assert.equal(h.c.transferDraft, null);
      assert.equal(h.menu.snapshot().epoch, entered.epoch);
      assert.equal(h.menu.snapshot().rev, entered.rev);
      assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 7 });
      throw new Error('explicit retiring CharSel body painter failure');
    }
    return recordingPaint(...args);
  };
  assert.equal(h.commit(entered), 'failed');
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 7 });
  assert.equal(h.attrs['data-paint-epoch'], '-1');
  assert.equal(h.attrs['data-paint-rev'], '-1');
  assert.equal(h.trace.some(x => x.event === 'present'), false);
  assert.equal(h.c.admittedCharSelRender, null);
});

// CharSelMenu_KeyPressed 0x2fbf0..0x2fc04 commits its actor and installs
// GameFrame before returning, without waiting for another Render.
test('keyboard transfer commits during paint; lookalike Render context cannot execute', () => {
  const h = chooser(); h.c.paintOwner.begin(1);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.menu.isOpen(), false);
  h.c.paintOwner.finish(1);
  const guarded = chooser(); guarded.c.paintOwner.begin(1);
  const live = { request: 1, session: guarded.session, epoch: guarded.menu.snapshot().epoch, draft: guarded.c.transferDraft };
  guarded.c.admittedCharSelRender = live;
  let effects = 0;
  guarded.c.runCharSelTransferAction(() => effects++, { ...live });
  assert.equal(effects, 0);
  guarded.c.runCharSelTransferAction(() => effects++, live);
  assert.equal(effects, 1);
  guarded.c.admittedCharSelRender = null; guarded.c.paintOwner.finish(1);
});

test('confirmed transfer cannot be replayed by finishing its old paint', () => {
  const h = chooser(), entered = h.prepared();
  h.c.paintOwner.begin(h.c.request);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.c.commitMenuComposition(entered, h.c.request, true), 'stale');
  assert.equal(h.c.paintOwner.finish(h.c.request), true);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.menu.isOpen(), false);
});

test('keyboard transfer retires a pending Cancel point before the old CharSel Render', () => {
  const h = chooser(), entered = h.prepared(), draft = h.c.transferDraft;
  assert.equal(h.c.queueCharSelPoint({ x: 213, y: 383 }), true);
  h.c.paintOwner.begin(h.c.request);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.equal(h.c.commitMenuComposition(entered, h.c.request, true), 'stale');
  assert.equal(h.c.paintOwner.finish(h.c.request), true);
  assert.equal(h.c.pendingActions.length, 0);
  assert.equal(h.trace.filter(x => x.event === 'confirm-transfer').length, 1);
  assert.equal(h.menu.isOpen(), false);
  assert.deepEqual(h.session.useData, [13, draft.slot, 1]);
  assert.equal(h.c.armedUseSlot, draft.slot);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(h.trace.some(x => x.event === 'present'), false, 'old Cancel cannot paint over GameFrame');
});

test('actual positioned row and scrollbar callbacks carry different logical zones', async () => {
  const { mountNativeMenuLayer } = await import('../src/ui/native-menu.js');
  const uiFixture = readFileSync(resolve(root, 'tests/native-menu.test.js'), 'utf8');
  const start = uiFixture.indexOf('function stubDoc() {'), end = uiFixture.indexOf('\nfunction menuHost(', start);
  const stubDoc = new Function('return (' + uiFixture.slice(start, end) + ')')();
  const doc = stubDoc(), layer = doc.createElement('div'), h = chooser(), calls = [];
  mountNativeMenuLayer(doc, layer, h.menu.snapshot(), h.session.snapshot(), null, {
    isTransfer: () => true, listRecipients: () => recipients,
    onTransferRow: (...args) => calls.push(args),
  });
  for (const selector of ['button[data-menu-action="transfer-row"][data-index="1"]',
    'button[data-menu-action="transfer-scroll-down"]']) {
    const button = layer.querySelector(selector); assert.ok(button);
    button.listeners.click({ stopPropagation() {} });
  }
  assert.deepEqual(calls[0], [1, { x: 114, y: 146 }]);
  assert.equal(calls[1][0], 1, 'same semantic abs; actual position must distinguish it');
  assert.ok(calls[1][1].x >= 175, 'scrollbar point remains in its own zone');
});

// Synthetic packed bank with genuine production catalogs/row builder; no game or save loading.
const mode1Catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
const mode1States = Array(25).fill(0); mode1States[0] = 2;
for (const row of [2, 6, 9, 13, 15, 19]) mode1States[row] = 1;
const mode1Rows = buildCharacterRows(mode1States, mode1Catalogs);
const mode1Recipients = mode1Rows.filter(row => row.state === 1);

function state2Chooser() {
  const h = chooser(), loaded = [], art = new Map(), groups = {};
  h.c.transferTestRecipients = mode1Recipients;
  const packed = Array(7).fill(0);
  for (let row = 0; row < mode1States.length; row++) packed[row >> 2] |= mode1States[row] << (6 - (row % 4) * 2);
  h.session.snapshot = () => ({ mapId: 22, inventory: [13, 4], wait: null, switches: { char: packed } });
  h.c.lastSnap = h.session.snapshot();
  for (const [group, count] of Object.entries({ 'p/RMGM': 7, 'p/RMNI': 10, 'p/RMNT': 6,
    'p/RMI': 17, 'p/RMGC': 8, 'c/RPT1': 10, 's/RMNO': 19 })) {
    groups[group] = Array.from({ length: count }, (_, child) => {
      const url = group + ':' + child;
      art.set(url, { tag: url, w: 10, h: 10 });
      return { url, format: 'recording-art' };
    });
  }
  const glyphs = [], anchors = [], bodyOps = [];
  Object.assign(h.c, { catalogs: mode1Catalogs, buildCharacterRows, getProfileSex, getProfileSkill,
    getProfileName, getItemName, getItemDsc, unlockedCharacters, validateNativeMenuAssets,
    MENU_IMAGE_LOAD_CONCURRENCY: 8, pendingOverviewMenuPoint: null, lastPreflightFailure: null,
    childItems: group => groups[group], sprites: { get: () => ({ recording: true }) },
    directionParts: () => Array(81).fill({ recording: true }),
    notifyPreflightFailure: message => h.notices.push(message) });
  Object.assign(h.c.renderer, { loadImage: async url => { loaded.push(url); return art.get(url) ?? null; },
    ctx: { save: noop, restore: noop, fillRect: noop, strokeRect: noop }, font: {},
    drawSpriteParts: noop,
    drawAnchored: (image, x, y, anchor, scale) => anchors.push({ tag: image.tag, x, y, anchor, scale }),
    drawRunText: (text, x, y, color, align) => glyphs.push({ text, x, y, color, align }) });
  h.c.paintNativeMenu = (renderer, ops, assets, texts, options) => {
    h.trace.push({ event: 'paint', part: options.part, ops });
    if (options.part === 'item') {
      bodyOps.push(ops);
      paintNativeMenu(renderer, ops, assets, texts, options);
    }
  };
  return { ...h, loaded, art, groups, glyphs, anchors, bodyOps };
}

test('Cancel preflights mode1 rows and paints state2 row0 red glyphs/icon while retiring CharSel', async () => {
  const h = state2Chooser(), before = h.menu.snapshot();
  const pre = await h.c.preflightMenuComposition(h.c.request, before);
  assert.equal(pre.status, 'ready', h.notices.join('\n'));
  assert.deepEqual(pre.prepared.assets.transferEntries.map(row => row.row), [2, 6, 9, 13, 15, 19]);
  assert.deepEqual(pre.prepared.assets.charSelCancelEntries.map(row => row.row), [0, 2, 6, 9, 13, 15, 19]);
  assert.equal(h.bodyOps.length, 0, 'preflight does not paint');
  const loadsBeforeCommit = h.loaded.length;
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  assert.equal(h.commit(pre.prepared), 'painted');
  assert.equal(h.loaded.length, loadsBeforeCommit, 'Cancel commit loads no new art');
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.c.itemMenuOwnsPoint(), true);
  assert.equal(h.menu.snapshot().epoch, before.epoch);
  assert.equal(h.menu.snapshot().rev, before.rev);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
  assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row), [0, 2, 6, 9, 13]);
  assert.equal(h.bodyOps[0].draws.find(op => op.op === 'scrollbar').totalPages, 2);
  const state2 = mode1Rows[0], iconChild = getProfileSex(mode1Catalogs, state2.profile) + 6;
  assert.ok(h.glyphs.some(g => g.text === state2.name && g.x === 68 && g.y === 120 && g.color === 'rgb(206,52,33)'));
  assert.ok(h.glyphs.some(g => g.text === state2.skill && g.x === 128 && g.y === 120 && g.color === 'rgb(206,52,33)'));
  assert.ok(h.anchors.some(a => a.tag === 'p/RMGC:' + iconChild && a.x === 108 && a.y === 125));
  assert.ok(h.glyphs.some(g => g.text === mode1Recipients[0].name && g.y === 141 && g.color === 'rgb(65,65,65)'));
});

test('Confirm retains mode0 recipients and entered selection; prepared Cancel rows stay unused', async () => {
  const h = state2Chooser(), pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(pre.status, 'ready');
  h.c.queueCharSelPoint({ x: 110, y: 125 });
  assert.equal(h.commit(pre.prepared), 'painted');
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.trace.filter(event => event.event === 'confirm-transfer').length, 1);
  assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row), [2, 6, 9, 13, 15]);
  assert.equal(h.glyphs.some(g => g.color === 'rgb(206,52,33)'), false);
  assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
});

test('different tab resets the retiring character rows while the current tab remains inert', async () => {
  for (const tab of [0, 1]) {
    const h = state2Chooser(), pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
    assert.equal(pre.status, 'ready');
    h.c.queueCharSelPoint({ x: 20, y: 102 + 22 * tab });
    assert.equal(h.commit(pre.prepared), 'painted');
    assert.equal(h.menu.snapshot().tab, tab);
    assert.equal(h.menu.snapshot().leaf, tab === 0);
    assert.equal(h.c.transferDraft === null, tab === 1);
    assert.deepEqual(h.bodyOps[0].draws.filter(op => op.op === 'transfer-row').map(op => op.row),
      tab === 1 ? [0, 2, 6, 9, 13] : [2, 6, 9, 13, 15]);
    assert.equal(h.glyphs.some(g => g.color === 'rgb(206,52,33)'), tab === 1);
    assert.equal(h.trace.filter(event => event.event === 'confirm-transfer').length, 0);
    if (tab === 1) assert.deepEqual(plain(h.c.menuPaintIdentity), { epoch: -1, rev: -1, seq: 1 });
  }
});

test('missing mode1 icon fails preflight before either owner paints or raw Cancel is consumed', async () => {
  const h = state2Chooser(), state2 = mode1Rows[0], child = getProfileSex(mode1Catalogs, state2.profile) + 6;
  h.art.delete('p/RMGC:' + child);
  h.c.queueCharSelPoint({ x: 213, y: 383 });
  const pre = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(pre.status, 'failed');
  assert.equal(h.bodyOps.length, 0);
  assert.equal(h.trace.some(x => x.event === 'paint' || x.event === 'present'), false);
  assert.notEqual(h.c.transferDraft, null);
  assert.equal(h.c.pendingCharSelPoint.x, 213);
  assert.match(h.notices.join('\n'), /rmgc/);
});
