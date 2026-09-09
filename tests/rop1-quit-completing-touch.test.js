import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'espree';
import { createNativeMenu, choiceTabAvailable } from '../src/ui/native-menu.js';
import * as model from '../src/ui/native-secondary-menu.js';
import { quitMenuPlan } from '../src/render/native-secondary-menu.js';
const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const functions = ['quitMenuSave', 'processNativeQuitSaveRender', 'handleNativeMenuPointer',
  'secondaryTouchAt', 'secondaryRenderPoint', 'buildSecondaryPlan', 'commitSecondaryRenderPoint',
  'commitMenuComposition', 'runSecondaryEffect', 'itemNoticeKeyDecision'].map(name => {
  const n = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .find(n => n?.type === 'FunctionDeclaration' && n.id.name === name);
  assert.ok(n, name); return source.slice(...n.range);
}).join('\n');
function fixture() {
  const menu = createNativeMenu(); menu.open(4);
  const owner = model.createMenuOwner('quit-touch');
  const target = { owner, kind: 'quit', phase: 'ingame', detail: null, renderPoint: null,
    leaf: model.createQuitMenu({ owner, selectedIndex: 1 }) };
  const writes = [], notices = [];
  const c = vm.createContext({ ...model, quitMenuPlan, choiceTabAvailable,
    GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    session: { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0 }) }, request: 1,
    screen: 'game', paused: false, halt: false, mg: null, gate: { isCurrent: t => t === 1 },
    pendingNativeQuitSave: null, quitSaveGen: 0, QUICK_SLOT: 'quick',
    timerRun: {}, localStorage: {}, fingerprint: 'test', playtimeMs: 123,
    canSaveAt: () => ({ ok: true }), pauseTimer() {}, timerRemainingMs: () => 5000,
    mapTitleText: () => 'map', saveGame(...args) { writes.push(args); },
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    menuAcquireQueue: [], menuAcquireGen: 0, admittedCharSelRender: null,
    menuUiText: id => `RTGM${id}`, syncChrome() {}, requestMenuPaint() {}, requestTitlePaint() {},
    ensureSavingCommit: async () => true, notify() {}, lastPanelSig: null,
    handleMenuEffect() {}, nativeTitleReturnOwnsInput: () => false,
    itemMenuRenderPoint: () => null, charSelRenderPoint: () => null,
    paintNativeMenu() {}, quitRowLabels: () => Array(31).fill('label'),
    assertSecondaryArtReady() {}, secondaryCanvasAdapter() {}, paintPlan() {},
    stampMenuPaintIdentity() {}, renderer: { present() {} },
    describeCommonNoticeDraw: ({ text }) => ({ text }),
    paintCommonNotice(_renderer, plan) { notices.push(plan.text); },
  });
  vm.runInContext(functions, c);
  const paint = () => c.commitMenuComposition({ ...menu.snapshot(), tab: 4,
    acquire: null, acquireGen: 0, acquireHead: null, secondary: target, assets: {}, texts: {}, ops: {},
    notice: menu.snapshot().notice ? { text: menu.snapshot().notice } : null,
    secondaryPre: { status: 'ready', live: owner, groups: {} } }, 1, true);
  return { c, menu, target, writes, notices, paint };
}

// Approved ROP1-B20 (S06-07): secondaryTouchAt keeps the first X>=0 render point.
test('Approved ROP1-B20 (S06-07): secondaryTouchAt keeps pending X=0', () => {
  const h = fixture();
  h.c.secondaryTouchAt(0, 40);
  h.c.secondaryTouchAt(120, 200);
  assert.deepEqual({ ...h.target.renderPoint }, { x: 0, y: 40 });
});

// QuitMenu_Render 0x5bbe4 calls ProcessSave BEFORE drawBg(1) 0x5bbf0.
// ProcessSave 0x5b90c..0x5b924 writes once and installs step1/DONE;
// drawBg 0x5bb18 checks the retained point, checkTouchPoint 0x5ba74
// first calls KeyPressForSave, and Select(1) 0x5b9e8..0x5ba08 clears it.
// Approved ROP1-B25 (S08-V01): the port drops step2 touch rather than retaining it into DONE.
test('ROP1-B25 (S08-V01): a touch queued in step2 does not dismiss DONE in the completing render', async () => {
  for (const point of [{ x: 10, y: 10 }, { x: 20, y: 100 }, { x: 230, y: 390 }]) {
    const h = fixture(); await h.c.quitMenuSave();
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    assert.equal(h.writes.length, 0);
    h.c.handleNativeMenuPointer(point);
    assert.equal(h.target.renderPoint, null, 'step2 touch is consumed without being retained into DONE');
    h.c.handleNativeMenuPointer({ x: 70, y: 125 });
    assert.equal(h.target.renderPoint, null, 'further step2 touch is also not retained');
    h.c.processNativeQuitSaveRender(1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done');
    assert.equal(h.paint(), 'painted');
    assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'DONE remains visible after completing render');
    assert.deepEqual(h.notices, ['RTGM29', 'RTGM30'], 'both saving and done notices are presented');
    // A new touch after DONE is presented dismisses it
    h.c.handleNativeMenuPointer(point);
    assert.deepEqual({ ...h.target.renderPoint }, point, 'touch during DONE is latched');
    assert.equal(h.paint(), 'painted');
    assert.equal(h.menu.snapshot().notice, null, 'DONE is dismissed by new touch');
    assert.equal(h.target.renderPoint, null);
    assert.equal(h.menu.snapshot().tab, 4, 'save acknowledgement wins over tab/cancel coordinates');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.writes.length, 1);
  }
});

test('S08-V01: keys during SAVING and touches consumed by the first render do not dismiss later DONE', async () => {
  for (const earlyTouch of [false, true]) {
    const h = fixture(); await h.c.quitMenuSave();
    if (earlyTouch) h.c.handleNativeMenuPointer({ x: 10, y: 10 });
    assert.equal(h.c.itemNoticeKeyDecision('save-saving', 'confirm'), 'consume');
    h.menu.confirm(); assert.equal(h.menu.snapshot().noticeKind, 'save-saving');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    h.c.processNativeQuitSaveRender(1); assert.equal(h.paint(), 'painted');
    assert.equal(h.writes.length, 1);
    assert.equal(h.menu.snapshot().noticeKind, 'save-done');
    assert.deepEqual(h.notices, ['RTGM29', 'RTGM30']);
  }
});

// S08-R4-03: QuitMenu_OnMsgMenu 0x5b80c -> MainFrame_ElementPointXY 0x4df7c
// installs MainFrame_setTouchPoint 0x4df0c on DOWN.
// After save reaches step1 (RTGM30 / save-done), a new DOWN anywhere in the game
// view latches its guest point. QuitMenu_Render 0x5bbe0 calls drawBg 0x5bae8,
// which checks MainFrame_isTouchState 0x4e014 -> QuitMenu_checkTouchPoint 0x5ba68 ->
// QuitMenu_KeyPressForSave 0x5ba1c -> QuitMenu_Select(1) 0x5b958 (clears
// popup/step1 to 0). The next Render clears DONE even while the finger is held.
test('S08-R4-03: DOWN during DONE latches point and QuitMenu Render clears DONE while held; release is inert', async () => {
  const h = fixture();
  await h.c.quitMenuSave();
  h.c.processNativeQuitSaveRender(1);
  assert.equal(h.paint(), 'painted');
  h.c.processNativeQuitSaveRender(1);
  assert.equal(h.paint(), 'painted');
  assert.equal(h.writes.length, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  assert.deepEqual(h.notices, ['RTGM29', 'RTGM30']);

  // 1. A new DOWN arrives anywhere (e.g. 120, 200) while DONE is showing.
  // It latches secondary.renderPoint; notice remains active before Render.
  h.c.handleNativeMenuPointer({ x: 120, y: 200 });
  assert.deepEqual({ ...h.target.renderPoint }, { x: 120, y: 200 }, 'DOWN latches point for QuitMenu Render');
  assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'DONE popup is NOT dismissed prematurely outside Render');

  // A repeated touch while finger held does not overwrite first point
  h.c.handleNativeMenuPointer({ x: 230, y: 390 });
  assert.deepEqual({ ...h.target.renderPoint }, { x: 120, y: 200 }, 'first positive-X point retained');

  // 2. Scheduled QuitMenu Render consumes the point and clears DONE while finger is held
  assert.equal(h.paint(), 'painted');
  assert.equal(h.target.renderPoint, null, 'point consumed by QuitMenu Render');
  assert.equal(h.menu.snapshot().notice, null, 'DONE popup cleared by QuitMenu Render');
  assert.equal(h.menu.snapshot().tab, 4, 'remains on tab 4 (save ack takes priority over tab coordinates)');

  // Subsequent render draws the normal QuitMenu without notice popup
  assert.equal(h.paint(), 'painted');
  assert.equal(h.menu.snapshot().notice, null);
});

