import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { createNativeMenu, choiceTabAvailable } from '../src/ui/native-menu.js';
import * as model from '../src/ui/native-secondary-menu.js';
import { optionsPlan, helpPlan } from '../src/render/native-secondary-menu.js';
import { describeNativeMenuDraw } from '../src/render/native-menu.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const names = ['secondaryRenderPoint', 'buildSecondaryPlan', 'commitSecondaryRenderPoint', 'commitMenuComposition'];
const functions = names.map(name => {
  const n = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(n, name); return source.slice(...n.range);
}).join('\n');

function fixture(kind, { tab = kind === 'options' ? 3 : 4, phase = 'ingame' } = {}) {
  const owner = model.createMenuOwner('system-retiring');
  const leaf = kind === 'options'
    ? model.createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], selectedRow: 4, owner, phase })
    : model.createHelpMenu({ topic: 1, page: 2, renderCached: true, owner, phase });
  const target = { kind, phase, owner, leaf, detail: null, renderPoint: { x: 20, y: 100 } };
  const menu = createNativeMenu(); menu.open(tab); const live = menu.snapshot();
  const trace = [];
  const c = vm.createContext({ ...model, optionsPlan, helpPlan, choiceTabAvailable,
    describeNativeMenuDraw, GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    request: 1, session: {}, lastSnap: {}, catalogs: null, pendingNativeQuitSave: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    nativeTitleReturnOwnsInput: () => false, gate: { isCurrent: t => t === 1 },
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    secondaryRtcm: () => Array(15).fill('label'),
    assertSecondaryArtReady() {}, secondaryCanvasAdapter() {},
    paintPlan(_adapter, plan) { trace.push({ body: plan }); },
    paintNativeMenu(_renderer, ops) { trace.push({ base: ops }); },
    renderer: { present() { trace.push({ presentedRow: target.leaf.selectedRow, tab: menu.snapshot().tab }); } },
    stampMenuPaintIdentity() {}, syncChrome() {}, notify(message) { throw new Error(message); },
    runSecondaryEffect() {}, secondaryTabIconTo(t) { trace.push({ committedTab: t }); c.secondary = null; },
  });
  vm.runInContext(functions, c);
  const prepared = { ...live, acquireGen: 0, acquireHead: null, acquire: null,
    secondary: target, notice: null, assets: {}, texts: {},
    ops: describeNativeMenuDraw(live, {}, null, { activeSecondary: { kind } }),
    secondaryPre: { status: 'ready', live: owner, groups: {} } };
  return { c, target, menu, trace, prepared };
}

// OptionMenu_Render 0x5af0c draws drawNote before drawBg(1); drawBg
// checks the touch at 0x5aed4..0x5aee8 before the row marker at 0x5aeb0.
// GMenuFrame_Initialize 0x3b22c -> OptionMenu_init 0x5b4ac -> setMenu
// 0x5152c resets row0 when a different tab installs the next callback.
test('S08-05: retiring options body uses row0 under the old tab3 base', () => {
  const h = fixture('options');
  const point = h.c.secondaryRenderPoint();
  assert.equal(point.result.state.selectedRow, 0);
  assert.equal(h.target.leaf.selectedRow, 4, 'planning preserves the live owner until presentation');
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.trace[0].base.tab, 3);
  const body = h.trace.find(t => t.body).body;
  const marker = body.ops.find(o => o.op === 'image' && o.art === 'p/RMGM' && o.child === 3);
  assert.deepEqual([marker.x, marker.y], [87, 130]);
  assert.equal(h.trace.find(t => 'presentedRow' in t).presentedRow, 4);
  assert.deepEqual(h.trace.at(-1), { committedTab: 0 });
});

// HelpMenu_Render 0x49d70/0x4a018 processes the point BEFORE
// GMenuFrame_drawNote(5) at 0x49d88. drawNoteBg 0x3ada8..0x3ae2c
// reads the new outer tab for its five icons and marker.
test('S08-05: retiring Help retains its body with the new tab0 notebook icons', () => {
  const h = fixture('help');
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  const base = h.trace[0].base;
  assert.deepEqual(Array.from(base.draws.filter(o => o.op === 'tab-icon'), o => o.child), [5, 1, 2, 3, 4]);
  assert.equal(base.draws.find(o => o.op === 'tab-marker').y, 97);
  assert.equal(base.draws.find(o => o.op === 'tab-title').child, 5);
  assert.equal(h.trace.find(t => t.body).body.kind, 'help-menu');
  assert.equal(h.target.leaf.topic, 1);
  assert.equal(h.menu.snapshot().tab, 4, 'live tab ownership changes only after a successful paint');
});

test('S08-05: same options icon preserves row4 and title options have no notebook tabs', () => {
  const same = fixture('options'); same.target.renderPoint = { x: 20, y: 168 };
  assert.equal(same.c.secondaryRenderPoint().result.state.selectedRow, 4);
  const title = fixture('options', { phase: 'nogame' });
  assert.equal(title.c.secondaryRenderPoint().result.state.selectedRow, 4);
});
