import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { createNativeMenu, choiceTabAvailable } from '../src/ui/native-menu.js';
import * as model from '../src/ui/native-secondary-menu.js';
import { characterListPlan, keywordMenuPlan } from '../src/render/native-secondary-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['secondaryRenderPoint', 'buildSecondaryPlan', 'commitSecondaryRenderPoint', 'commitMenuComposition']
  .map(name => source.slice(...ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name).range)).join('\n');
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

function fixture(kind) {
  const owner = model.createMenuOwner('notebook-retiring');
  const keywordStates = Array(80).fill(0);
  for (const id of [0, 1, 4]) keywordStates[id] = 2;
  const context = { keywordStates, catalogs, packId: 1 };
  const rows = model.buildCharacterRows(Array.from({ length: 25 }, (_, id) => id < 7 ? 1 : 0), catalogs);
  const leaf = kind === 'char' ? model.createCharacterList({ rows, selectedIndex: 6, owner })
    : model.createKeywordMenu({ ...context, category: 1, focus: 'grid', selectedIndex: 1, owner });
  const tab = kind === 'char' ? 1 : 2;
  const touchedTab = kind === 'char' ? 2 : 1;
  const target = { kind, phase: 'ingame', owner, leaf, detail: null,
    renderPoint: { x: 20, y: 100 + 22 * touchedTab } };
  const menu = createNativeMenu(); menu.open(tab);
  const live = menu.snapshot(), trace = [];
  const c = vm.createContext({ ...model, characterListPlan, keywordMenuPlan, choiceTabAvailable,
    describeNativeMenuDraw, GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    request: 1, session: {}, lastSnap: {}, catalogs, pendingNativeQuitSave: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    nativeTitleReturnOwnsInput: () => false, gate: { isCurrent: t => t === 1 },
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    keywordPlanContext: () => ({ ...context, keywordStates: [...keywordStates] }),
    assertSecondaryArtReady() {}, secondaryCanvasAdapter() {},
    paintPlan(_adapter, plan) { trace.push({ body: plan }); },
    paintNativeMenu(_renderer, ops) { trace.push({ base: ops }); },
    renderer: { present() { trace.push({ presented: true, selectedIndex: target.leaf.selectedIndex, tab: menu.snapshot().tab }); } },
    stampMenuPaintIdentity() {}, syncChrome() {}, notify(message) { throw new Error(message); },
    runSecondaryEffect() {}, secondaryTabIconTo(t) { trace.push({ committedTab: t }); c.secondary = null; },
  });
  vm.runInContext(functions, c);
  const prepared = { ...live, acquireGen: 0, acquireHead: null, acquire: null,
    secondary: target, notice: null, assets: {}, texts: {},
    ops: describeNativeMenuDraw(live, {}, catalogs, { activeSecondary: { kind } }),
    secondaryPre: { status: 'ready', live: owner, groups: {} } };
  return { c, target, trace, prepared, rows };
}

test('ROP1-B38 (S12-R2-02) Keyword retiring frame preserves its state and old heading before handing off', () => {
  // Native KeywordMenu_Render 0x4ce88..0x4ceb8 handled touch before drawBack/body.
  // Approved ROP1-B38 preserves the current leaf state and heading on the retiring frame.
  const h = fixture('keyword');
  const projected = h.c.secondaryRenderPoint().result.state;
  assert.deepEqual([projected.category, projected.focus, projected.selectedIndex], [1, 'grid', 1]);
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.trace[0].base.draws.find(op => op.op === 'tab-title').child, 2);
  const body = h.trace.find(t => t.body).body;
  assert.equal(body.renderState.count, 3);
  assert.equal(body.renderState.focus, 'grid');
  assert.equal(h.trace.find(t => t.presented).selectedIndex, 1);
  assert.deepEqual(h.trace.at(-1), { committedTab: 1 });
});

test('ROP1-B38 (S12-R2-02) Character retiring frame preserves selection and page before handing off', () => {
  // Native CharMenu_drawBg handled touch at 0x2f918..0x2f924 before its page query at 0x2f774..0x2f7a4.
  // Approved ROP1-B38 preserves selection 6 and page 1 until new tab mounts.
  const h = fixture('char');
  assert.equal(h.target.leaf.page, 1);
  const projected = h.c.secondaryRenderPoint().result.state;
  assert.deepEqual([projected.selectedIndex, projected.page], [6, 1]);
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.trace[0].base.draws.find(op => op.op === 'tab-title').child, 1);
  const body = h.trace.find(t => t.body).body;
  assert.deepEqual([body.selectedIndex, body.page], [6, 1]);
  assert.deepEqual(body.ops.filter(op => op.op === 'text' && op.x === 68).map(op => op.text),
    h.rows.slice(5, 10).map(row => row.name));
  assert.equal(h.trace.find(t => t.presented).selectedIndex, 6);
  assert.deepEqual(h.trace.at(-1), { committedTab: 2 });
});

test('S12-R2-02 same notebook icon preserves the retiring leaf state', () => {
  for (const kind of ['char', 'keyword']) {
    const h = fixture(kind);
    h.target.renderPoint = { x: 20, y: 100 + 22 * h.prepared.tab };
    assert.equal(h.c.secondaryRenderPoint().result.state, h.target.leaf);
  }
});
