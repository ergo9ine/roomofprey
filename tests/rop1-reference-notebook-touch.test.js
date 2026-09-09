// Approved ROP1-B165 (S10-03): the choice-reference notebook overview.
//
// Native APK reference (libroomofprey1.arm32):
// - GMenuFrame_checkTouchPoint 0x3b368, choice branch 0x3b39c..0x3b3e0:
//   EventMgr_isSelectPopup 0x35534 (type 3, phase > 0) selects
//   MainFrame_checkPointSelectList 0x4dd04 with (13, 95, 15, 15, 22, 5) and
//   accepts only tab indices 1/2; it never runs GMenuFrame_checkPointGameMenuNote
//   0x3a914 (67,120,130,130) and never uses the ordinary overview tab zones.
// - GMenuFrame_Render 0x3b484 paints exactly the ordinary overview: drawNoteBg
//   0x3ad0c for the current tab, its 130x130 preview (CharMenu_drawBg 0x2f738 /
//   KeywordMenu_drawBg 0x4caac) and the 17x16 selected-tab arrow p/RMGM[0] at
//   x 9..25 (the ordinary 30x22 icon zone x4..34 that GMenuFrame_checkTouchPoint
//   0x3b3ec -> Menu_ProcessTouchMenuList 0x51c64 tests). GMenuFrame_KeyPressed
//   0x3b144 accepts OK to enter the painted tab.
// The APK therefore paints controls its choice branch cannot touch: the preview
// page is dead and the left arrow tip x9..12 is dead, while the same taps work
// in the ordinary overview. Approved ROP1-B165 (owner rule 2026-11-07, original
// bugs are corrected) makes the choice-reference overview accept the ordinary
// overview tab zones for tabs 1/2 and the preview page like OK. Tabs 0/3/4 stay
// locked, the leaf strips are unchanged, and Approved ROP1-B136's strict upper
// bounds stay (MainFrame_isPointInZone 0x4db3c is inclusive in the APK).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { NATIVE_MENU, createNativeMenu, overviewTabAt, inCancel, inOverviewContent, mountNativeMenuLayer } from '../src/ui/native-menu.js';
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['overviewMenuOwnsPoint', 'queueOverviewMenuPoint', 'overviewPointPaintTab', 'handleNativeMenuPointer'].map(name => {
  const n = ast.body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  return source.slice(...n.range);
}).join('\n');
function fixture(tab = 1, packId = 1) {
  const menu = createNativeMenu(); menu.open(tab, { choiceRef: true }); const effects = [];
  const c = vm.createContext({ session: { gamePack: { id: packId } }, request: 1, GAME_PACK: { id: packId },
    nativeMenu: menu, secondary: null, menuAcquireQueue: [], pendingOverviewMenuPoint: null,
    admittedCharSelRender: null, handleMenuEffect: out => effects.push(out),
    overviewTabAt, inCancel, inOverviewContent });
  vm.runInContext(functions, c); return { c, menu, effects };
}

test('ROP1-B165 (S10-03): predicted and rendered reference tabs use the ordinary 30x22 overview zones with strict upper bounds', () => {
  const zone = NATIVE_MENU.overviewTabTouch;
  for (const x of [3, 4, 12, 20, 28, 33, 34]) {
    for (const y of [90, 91, 112, 113, 124, 134, 135, 146, 156, 157, 179, 200]) {
      const inX = x >= zone.x && x < zone.x + zone.w;
      const expected = inX && y >= 113 && y < 135 ? 1
        : inX && y >= 135 && y < 157 ? 2 : 1;
      const h = fixture(); h.c.queueOverviewMenuPoint({ x, y });
      assert.equal(h.c.overviewPointPaintTab(h.menu.snapshot(), h.c.pendingOverviewMenuPoint), expected, `prediction ${x},${y}`);
      h.c.handleNativeMenuPointer(h.c.pendingOverviewMenuPoint);
      assert.equal(h.menu.snapshot().tab, expected, `render ${x},${y}`);
    }
  }
  // Locked rows stay inert: 0 (91..112), 3 (157..178), 4 (179..200).
  for (const y of [91, 100, 112, 157, 168, 179, 190, 200]) {
    assert.equal(overviewTabAt(20, y, true), -1, `locked row y=${y}`);
  }
  // The shared row belongs to the next icon (Approved ROP1-B136).
  assert.equal(overviewTabAt(20, 134, true), 1);
  assert.equal(overviewTabAt(20, 135, true), 2);
  assert.equal(overviewTabAt(34, 124, true), -1);
});

test('ROP1-B165 (S10-03): reference preview page confirms the selected tab and icons switch or confirm like the ordinary overview', () => {
  for (const [x, y] of [[67, 120], [100, 150], [196, 249]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().leaf, false, `${x},${y}`);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}`);
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `${x},${y} page tap acts like OK`);
  }
  const keywordPage = fixture(2); keywordPage.c.handleNativeMenuPointer({ x: 100, y: 150 });
  assert.deepEqual(keywordPage.effects.map(e => e.effect), ['open-keywords-fallback'], 'page 2 confirms its keyword tab');

  // One tap = one action: the page confirm is handled once (no B147 second pass).
  const once = fixture(); once.c.handleNativeMenuPointer({ x: 100, y: 150 });
  assert.equal(once.effects.length, 1);

  // The painted left arrow tip x9..12 (p/RMGM[0] anchor 17,17x16) now acts on tab 1.
  for (const [x, y] of [[9, 121], [12, 121], [4, 124], [33, 124]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `${x},${y} acts on tab 1`);
  }
  // Tab row 2 switches; a same-tab icon confirms.
  const other = fixture(); other.c.handleNativeMenuPointer({ x: 10, y: 147 });
  assert.deepEqual(other.effects.map(e => e.effect), ['select-tab']);
  assert.equal(other.menu.snapshot().tab, 2);
  const same = fixture(); same.c.handleNativeMenuPointer({ x: 13, y: 117 });
  assert.deepEqual(same.effects.map(e => e.effect), ['open-chars-fallback']);
  const cancel = fixture(); cancel.c.handleNativeMenuPointer({ x: 188, y: 368 });
  assert.ok(cancel.effects.length > 0);

  // Locked rows 0/3/4 and outside points stay inert.
  for (const [x, y] of [[20, 100], [20, 166], [20, 188], [197, 250]]) {
    const h = fixture(); h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.effects.length, 0, `${x},${y} inert`);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y} keeps tab`);
  }
});

test('ROP1-B165 (S10-03): mounted reference controls expose the ordinary tab zones and the preview target', () => {
  const doc = { createElement() { return { style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {}, append(n) { this.children.push(n); }, querySelector() { return null; } }; } };
  const el = doc.createElement('div'), menu = createNativeMenu({ isPack1: () => true }); menu.open(1, { choiceRef: true });
  mountNativeMenuLayer(doc, el, menu.snapshot(), {}, null, { pack1: () => true });
  const rect = node => [Math.round(parseFloat(node.style.left) * 2.4), Math.round(parseFloat(node.style.top) * 4),
    Math.round(parseFloat(node.style.width) * 2.4), Math.round(parseFloat(node.style.height) * 4)];
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '1')), [4, 113, 30, 22]);
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '2')), [4, 135, 30, 22]);
  const locked = el.children.filter(n => n.attrs['data-menu-action'] === 'tab' && n.disabled === true)
    .map(n => n.attrs['data-tab']);
  assert.deepEqual(locked, ['0', '3', '4']);
  const confirm = el.children.find(n => n.attrs['data-menu-action'] === 'overview-confirm');
  assert.ok(confirm, 'the preview page is mounted as a confirm target');
  // Approved ROP1-B216 (S05-T09): the character preview (tab 1) target is the
  // union with the drawn sex-symbol top, x67..196 y116..249.
  assert.deepEqual(rect(confirm), [67, 116, 130, 134]);

  // The ordinary overview mount is unchanged.
  const normalEl = doc.createElement('div'), normal = createNativeMenu({ isPack1: () => true }); normal.open(1);
  mountNativeMenuLayer(doc, normalEl, normal.snapshot(), {}, null);
  assert.deepEqual(rect(normalEl.children.find(n => n.attrs['data-tab'] === '1')), [4, 113, 30, 22]);
  assert.ok(normalEl.children.some(n => n.attrs['data-menu-action'] === 'overview-confirm'));
});

test('ROP1-B165 stays Pack 1 only: packs 2-6 keep the APK leaf strip and inert page', () => {
  const doc = { createElement() { return { style: {}, attrs: {}, children: [],
    setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
    addEventListener() {}, append(n) { this.children.push(n); }, querySelector() { return null; } }; } };
  const el = doc.createElement('div'), menu = createNativeMenu({ isPack1: () => false }); menu.open(1, { choiceRef: true });
  mountNativeMenuLayer(doc, el, menu.snapshot(), {}, null, { pack1: () => false });
  const rect = node => [Math.round(parseFloat(node.style.left) * 2.4), Math.round(parseFloat(node.style.top) * 4),
    Math.round(parseFloat(node.style.width) * 2.4), Math.round(parseFloat(node.style.height) * 4)];
  assert.deepEqual(rect(el.children.find(n => n.attrs['data-tab'] === '1')), [13, 117, 15, 15]);
  assert.equal(el.children.some(n => n.attrs['data-menu-action'] === 'overview-confirm'), false);
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(overviewTabAt(9, 121, true, packId), -1, `pack ${packId} keeps the leaf strip`);
    assert.equal(overviewTabAt(20, 132, true, packId), -1, `pack ${packId} keeps the strict leaf bounds`);
    assert.equal(overviewTabAt(20, 131, true, packId), 1, `pack ${packId} keeps the leaf hit`);
    const h = fixture(1, packId); h.c.handleNativeMenuPointer({ x: 100, y: 150 });
    assert.equal(h.effects.length, 0, `pack ${packId} keeps the inert reference page`);
    assert.equal(h.c.handleNativeMenuPointer({ x: 20, y: 124 }), true);
    assert.deepEqual(h.effects.map(e => e.effect), ['open-chars-fallback'], `pack ${packId} leaf icon still confirms`);
  }
});
