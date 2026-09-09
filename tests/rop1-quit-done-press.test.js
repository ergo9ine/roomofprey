import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createNativeMenu, mountNativeMenuLayer } from '../src/ui/native-menu.js';
import * as model from '../src/ui/native-secondary-menu.js';
import { quitMenuPlan } from '../src/render/native-secondary-menu.js';
import { menuDocument } from './helpers/s11-menu-dom.js';
import { fnSource } from './helpers/host-input-source.js';

// Native APK:
// QuitMenu_OnMsgMenu 0x5b80c -> 0x5b890 installs MainFrame_ElementPointXY 0x4df7c.
// MainFrame_ElementPointXY 0x4df90..0x4df98 installs MainFrame_setTouchPoint 0x4df0c
// as the press callback; MainFrame_PointPress 0x4d994..0x4d998 invokes it on DOWN.
// MainFrame_PointRelease 0x4d9a8 is inert for this callback.
// QuitMenu_Render 0x5bbe0: drawBg 0x5bb18 checks MainFrame_isTouchState 0x4e014 ->
// checkTouchPoint 0x5ba68 -> KeyPressForSave 0x5ba1c. For step1 (DONE/RTGM30),
// KeyPressForSave calls QuitMenu_Select(1) 0x5b958 which clears the popup/step
// before drawBg draws its body.
// S08-R4-03: DOWN during DONE latches guest point; QuitMenu Render clears DONE
// even while the finger is held; release is inert.
function fixture({ pack = 1, withStage = false } = {}) {
  const { doc, layer } = menuDocument();
  const stageLayer = doc.createElement('div');
  let menuHandlers = null;
  const menu = createNativeMenu({
    isPack1: () => pack === 1,
    getSnapshot: () => ({ mapId: 0 }),
  });
  menu.open(4);
  const owner = model.createMenuOwner('quit-done-press');
  const target = {
    owner,
    kind: 'quit',
    phase: 'ingame',
    detail: null,
    renderPoint: null,
    leaf: model.createQuitMenu({ owner, selectedIndex: 1 }),
  };
  const notices = [];
  const c = vm.createContext({
    ...model,
    quitMenuPlan,
    GAME_PACK: { id: pack },
    document: doc,
    canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) },
    nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer,
    syncFrameErrorOwnership() {},
    menuRecipients: () => [],
    menuTransferDisabled: () => false,
    nativeMenu: menu,
    secondary: target,
    session: { gamePack: { id: pack }, snapshot: () => ({ mapId: 0 }) },
    request: 1,
    screen: 'game',
    paused: false,
    halt: false,
    mg: null,
    gate: { isCurrent: t => t === 1 },
    pendingNativeQuitSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedCharSelRender: null,
    itemMenuOwnsPoint: () => false,
    queueItemMenuPoint: () => false,
    charSelOwnsPoint: () => false,
    queueCharSelPoint: () => false,
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    transferDraft: null,
    lastSnap: { mapId: 0 },
    catalogs: {},
    lastPanelSig: null,
    mountNativeMenuLayer: (...args) => {
      menuHandlers = args[5];
      return mountNativeMenuLayer(...args);
    },
    secondaryLayer: stageLayer,
    secondaryMount: null,
    secondaryMountSig: null,
    unlockAudio() {},
    mountQuitMenu: model.mountQuitMenu,
    frameWrap: null,
    menuUiText: id => `RTGM${id}`,
    syncChrome() { c.syncNativeMenuLayer(); },
    requestMenuPaint() {},
    requestTitlePaint() {},
    notify() {},
    handleMenuEffect() {},
    nativeTitleReturnOwnsInput: () => false,
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    paintNativeMenu() {},
    quitRowLabels: () => Array(31).fill('label'),
    assertSecondaryArtReady() {},
    secondaryCanvasAdapter() {},
    paintPlan() {},
    stampMenuPaintIdentity() {},
    renderer: { present() {} },
    describeCommonNoticeDraw: ({ text }) => ({ text }),
    paintCommonNotice(_renderer, plan) { notices.push(plan.text); },
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    console,
  });

  const fns = [
    'syncNativeMenuLayer',
    'eventLogicalPoint',
    'secondaryTouchAt',
    'secondaryRenderPoint',
    'buildSecondaryPlan',
    'commitSecondaryRenderPoint',
    'commitMenuComposition',
    'runSecondaryEffect',
    'handleNativeMenuPointer',
    ...(withStage ? ['syncSecondaryLayer', 'secondarySignature', 'ensureSecondaryLayer'] : []),
  ].map(name => fnSource(name)).join('\n');
  vm.runInContext(fns, c);

  const paint = () => c.commitMenuComposition({
    ...menu.snapshot(),
    tab: 4,
    acquire: null,
    acquireGen: 0,
    acquireHead: null,
    secondary: target,
    assets: {},
    texts: {},
    ops: {},
    notice: menu.snapshot().notice ? { text: menu.snapshot().notice } : null,
    secondaryPre: { status: 'ready', live: owner, groups: {} },
  }, 1, true);

  return { c, doc, layer, menu, target, notices, paint, secondaryLayer: stageLayer, handlers: () => menuHandlers };
}

const touchDown = (x, y) => ({
  pointerType: 'touch',
  pointerId: 1,
  button: 0,
  clientX: x,
  clientY: y,
  detail: 1,
  preventDefault() {},
  stopPropagation() {},
});

const touchClick = (x, y) => ({
  pointerType: 'touch',
  pointerId: 1,
  button: 0,
  clientX: x,
  clientY: y,
  detail: 1,
  preventDefault() {},
  stopPropagation() {},
});

test('S08-R4-03: notice-ok pointerdown latches point and swallows click; Render clears DONE while held', () => {
  const h = fixture({ pack: 1 });
  h.menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  h.c.syncNativeMenuLayer();

  const okBtn = h.layer.querySelector('button[data-menu-action="notice-ok"]');
  assert.ok(okBtn, 'notice-ok button mounted in common notice layer');
  assert.equal(h.layer.hidden, false, 'notice layer visible');

  // 1. Pointerdown on notice-ok latches guest point for QuitMenu Render
  okBtn.fire('pointerdown', touchDown(120, 200));
  assert.deepEqual({ ...h.target.renderPoint }, { x: 120, y: 200 });
  assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'notice remains active before Render');

  // 2. Trailing click is swallowed (inert) while finger is held/released
  okBtn.fire('click', touchClick(120, 200));
  assert.equal(h.menu.snapshot().noticeKind, 'save-done', 'click swallowed; not dismissed outside Render');

  // 3. QuitMenu Render clears DONE while finger held
  assert.equal(h.paint(), 'painted');
  assert.equal(h.target.renderPoint, null, 'point consumed by Render');
  assert.equal(h.menu.snapshot().notice, null, 'DONE cleared by Render');
  assert.equal(h.menu.snapshot().tab, 4, 'remains on quit tab');
});

test('S08-R4-03: underlying notice-intercepting controls latch point on DOWN and swallow click', () => {
  const h = fixture({ pack: 1 });
  h.menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  h.c.syncNativeMenuLayer();

  const cancelBtn = h.layer.querySelector('button[data-menu-action="cancel"]');
  assert.ok(cancelBtn, 'cancel button mounted under notice layer');

  // Pointerdown on cancel button latches point for QuitMenu Render instead of immediate cancel
  cancelBtn.fire('pointerdown', touchDown(200, 380));
  assert.deepEqual({ ...h.target.renderPoint }, { x: 200, y: 380 });
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');

  // Trailing click is swallowed
  cancelBtn.fire('click', touchClick(200, 380));
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');

  // Render clears DONE; save acknowledgement takes priority over cancel coordinates
  assert.equal(h.paint(), 'painted');
  assert.equal(h.target.renderPoint, null);
  assert.equal(h.menu.snapshot().notice, null);
  assert.equal(h.menu.snapshot().tab, 4);
});

test('S08-R4-03: pack 2 is unchanged and does not attach onPointDown for quit notice', () => {
  let handlers = null;
  const { doc, layer } = menuDocument();
  const menu = createNativeMenu({ isPack1: () => false });
  menu.open(4);
  menu.showNotice('저장완료', 'leaf', 'save-done', 80);

  const owner = model.createMenuOwner('quit-pack2');
  const target = {
    owner,
    kind: 'quit',
    phase: 'ingame',
    detail: null,
    renderPoint: null,
    leaf: model.createQuitMenu({ owner, selectedIndex: 1 }),
  };

  const c = vm.createContext({
    ...model,
    quitMenuPlan,
    GAME_PACK: { id: 2 },
    document: doc,
    nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer,
    syncFrameErrorOwnership() {},
    menuRecipients: () => [],
    menuTransferDisabled: () => false,
    nativeMenu: menu,
    secondary: target,
    session: { gamePack: { id: 2 }, snapshot: () => ({ mapId: 0 }) },
    request: 1,
    screen: 'game',
    paused: false,
    halt: false,
    mg: null,
    gate: { isCurrent: t => t === 1 },
    pendingNativeQuitSave: null,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedCharSelRender: null,
    itemMenuOwnsPoint: () => false,
    queueItemMenuPoint: () => false,
    charSelOwnsPoint: () => false,
    queueCharSelPoint: () => false,
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    transferDraft: null,
    lastSnap: { mapId: 0 },
    catalogs: {},
    lastPanelSig: null,
    mountNativeMenuLayer: (...args) => {
      handlers = args[5];
      mountNativeMenuLayer(...args);
    },
    menuUiText: id => `RTGM${id}`,
    syncChrome() {},
    requestMenuPaint() {},
    requestTitlePaint() {},
    notify() {},
    handleMenuEffect() {},
    nativeTitleReturnOwnsInput: () => false,
    console,
  });

  const fns = ['syncNativeMenuLayer', 'eventLogicalPoint'].map(name => fnSource(name)).join('\n');
  vm.runInContext(fns, c);
  c.syncNativeMenuLayer();

  assert.equal(handlers.onPointDown, undefined, 'pack 2 has no onPointDown');
  assert.equal(handlers.pressOnPointerDown, false, 'pack 2 has pressOnPointerDown false');
  assert.equal(handlers.pointForEvent, undefined, 'pack 2 has pointForEvent undefined');
});

// QuitMenu_Render 0x5bbe4 calls ProcessSave 0x5b8d4 before drawBg 0x5bb18.
// A touch latched in step 2 is still pending when step becomes 1, and
// KeyPressForSave 0x5ba34 then runs Select(1) with no coordinate test.
// Approved ROP1-B25 (S08-V01): mounted notice and stage routes must drop
// that touch while the notice is still save-saving. A later save-done
// Render therefore keeps 저장완료 until a new touch arrives.
test('ROP1-B25 (S08-V01): mounted quit touches during save-saving do not latch or dismiss DONE', () => {
  const stageDown = {
    type: 'pointerdown', pointerType: 'touch', pointerId: 2, button: 0,
    clientX: 36, clientY: 72, preventDefault() {}, stopPropagation() {},
  };
  for (const route of ['notice-ok', 'onPoint', 'stage']) {
    const h = fixture({ pack: 1, withStage: true });
    h.menu.showNotice('저장중', 'leaf', 'save-saving', 80);
    h.c.syncNativeMenuLayer();
    h.c.syncSecondaryLayer();
    if (route === 'notice-ok') {
      const okBtn = h.layer.querySelector('button[data-menu-action="notice-ok"]');
      assert.ok(okBtn, 'notice-ok is mounted during save-saving');
      okBtn.fire('pointerdown', touchDown(120, 200));
    } else if (route === 'onPoint') {
      assert.equal(typeof h.handlers().onPoint, 'function');
      assert.equal(h.handlers().onPoint({ x: 48, y: 64 }), true);
    } else {
      const stage = h.secondaryLayer.children[0];
      assert.equal(stage?.getAttribute('data-menu'), 'native-quit-menu');
      stage.fire('pointerdown', stageDown);
    }
    assert.equal(h.target.renderPoint, null, `${route} during save-saving does not latch a point`);
    h.menu.showNotice('저장완료', 'leaf', 'save-done', 80);
    assert.equal(h.paint(), 'painted');
    assert.equal(h.menu.snapshot().noticeKind, 'save-done', `${route} leaves DONE up after the completing render`);
    assert.equal(h.target.renderPoint, null);
  }
});
