// Consolidated unit suite (28 source files): tests/unit/rop1/rop1-host-input-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { cursorCollisionRect } from '../../../src/game/cursor-geometry.js';
import { isChoiceSoftkeyPoint, shortMenuLeafFor } from '../../../src/game/native-choice-host.js';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { armCombineSlot, checkNativeCursorContact, combineItems, cycleUseItem, disassembleItem, dismissAcquisition, inspectAt, inspectItem, isRoomIdle, movePlayerCursor, NativeCursorInput, pickUseSlot, resetUseActor, resolveSceneLayout } from '../../../src/game/player-actions.js';
import * as playerActions from '../../../src/game/player-actions.js';
import { insertItem } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { createMiniGame, createMiniGameController } from '../../../src/minigames/index.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { describeCursor, EXAMINE_HOVER_PARTS } from '../../../src/render/native-cursor.js';
import { hitTestHudBottom } from '../../../src/render/native-hud.js';
import { initOverviewPresentation, overviewKeyboardTabChange } from '../../../src/render/native-menu-overview.js';
import { quitMenuPlan } from '../../../src/render/native-secondary-menu.js';
import { dialogueLayout, exactIconAdvances } from '../../../src/render/scene.js';
import { layoutText } from '../../../src/render/text.js';
import { viewportGeometry } from '../../../src/render/viewport.js';
import { loadCatalogs } from '../../../src/resources/catalogs.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { canSaveAt } from '../../../src/storage/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import { acquisitionIdentityOf, describeAcquisitionDraw, isOrdinaryPopupAckEvent, mountNativeAcquisitionLayer, popupAckStillValid } from '../../../src/ui/native-acquisition.js';
import { createNativeMenu, mountNativeMenuLayer } from '../../../src/ui/native-menu.js';
import { isPhoneKeyEvent } from '../../../src/ui/native-phone-keys.js';
import { QUICKSAVE_PHASE_DONE, quickSaveHashKeyRoute, quickSaveKeyDecision } from '../../../src/ui/native-quicksave.js';
import * as quick from '../../../src/ui/native-quicksave.js';
import * as model from '../../../src/ui/native-secondary-menu.js';
import { SPLASH_COUNTER_LIMIT, splashReceiptCurrent } from '../../../src/ui/native-startup-splash.js';
import { createNativeTitleMenu, isEditingTarget, isNativeActivatableTarget, keyForEvent, mountNativeTitleMenu } from '../../../src/ui/native-title-menu.js';
import { loadRoomModules } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { fnSource, installHostInputState, listenerSource, loadExpressions, loadFunctions, pointer } from '../../helpers/host-input-source.js';
import { makeS05Host } from '../../helpers/s05-input-host.js';
import { menuDocument as __imp_1_menuDocument } from '../../helpers/s07-dom.js';
import { followupBrowser } from '../../helpers/s08-followup-browser.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument as __imp_0_menuDocument } from '../../helpers/s11-menu-dom.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-quit-done-press.test.js ---
await __suiteDescribe("rop1-quit-done-press", async () => {
  const menuDocument = __imp_0_menuDocument;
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
});

// --- tests/rop1-s01-acquisition-space-down.test.js ---
await __suiteDescribe("rop1-s01-acquisition-space-down", async () => {
  const menuDocument = __imp_0_menuDocument;
// S01-01: Automatically focused acquisition OK button must deliver native OK
// on Space key-DOWN identically to Enter and Digit5, closing the descriptor
// immediately without waiting for key release, while preventing the browser's
// default button activation.
//
// Native ground truth:
// - EventMgr_KeyPressed 0x378fc:
//   0x37994..0x379a0 recognizes OK (-5 or 53); 0x379d0 checks for an active
//   textbox (isTalkState 0x353c0); 0x379dc..0x379e4 tests isNtPopup (0x35508)
//   and branches through 0x379c8 to EventMgr_closeEvtPopup (0x354dc). This runs
//   entirely in the key-DOWN callback, with no release or key-UP requirement.
// - EventMgr_closeEvtPopup 0x354dc:
//   0x354ec..0x354f8 writes -1 (0xFF) to the descriptor's type (+0x1c), id (+0x1d)
//   and phase (+0x1e) bytes immediately. EventMgr_tickMovie 0x37da4..0x37dac
//   observes isNtPopup false, reaches 0x37d50, clears _lastFuncIndex and returns 0
//   on the following tick without requiring key-UP.
// - onHandleEvent 0x56964:
//   0x56974..0x56990 dispatches event 2 (key-DOWN) to MainFrame_KeyPressed 0x4d924;
//   event 3 (key-UP) dispatches separately to MainFrame_KeyReleased 0x4d94c.
//   EventMgr_OnMsgEvent installs the EventMgr key-DOWN owner and null key-UP callback.
//
// Port rule:
// In Pack 1, when an acquisition popup is active and its transparent OK button
// holds focus, Space and Enter key-DOWN must be routed through keyActionFor
// (nativeMenuConfirm) to advanceInput(-5), closing the descriptor on key-DOWN
// and preventing browser default button activation. Genuine host buttons outside
// the game image retain their own browser activation.


const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));

class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    this.immediatePropagationStopped = false;
    for (const [key, value] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(key)) {
        Object.defineProperty(this, key, { value });
      }
    }
  }
  stopImmediatePropagation() {
    this.immediatePropagationStopped = true;
  }
}

// ARM32 instruction words at EventMgr_closeEvtPopup (0x354dc):
// 0x354dc: ldr r3, [pc, #0x1c]   -> 0xe59f301c
// 0x354e0: ldr r2, [pc, #0x1c]   -> 0xe59f201c
// 0x354e4: mvn r1, #0            -> 0xe3e01000 (-1)
// 0x354f0: strb r1, [r2, #0x1e]  -> 0xe5c2101e
// 0x354f4: strb r1, [r2, #0x1c]  -> 0xe5c2101c
// 0x354f8: strb r1, [r2, #0x1d]  -> 0xe5c2101d
// 0x354fc: bx lr                 -> 0xe12fff1e
const closeBytes = Buffer.from('1c309fe51c209fe50010e0e303308fe0022093e71e10c2e51c10c2e51d10c2e51eff2fe1', 'hex');

test('S01-01 native ARM words: EventMgr_closeEvtPopup writes -1 to descriptor bytes immediately', () => {
  assert.equal(closeBytes.readUInt32LE(8), 0xe3e01000); // mvn r1, #0 (-1)
  assert.equal(closeBytes.readUInt32LE(20), 0xe5c2101e); // strb r1, [r2, #0x1e]
  assert.equal(closeBytes.readUInt32LE(24), 0xe5c2101c); // strb r1, [r2, #0x1c]
  assert.equal(closeBytes.readUInt32LE(28), 0xe5c2101d); // strb r1, [r2, #0x1d]
  assert.equal(closeBytes.readUInt32LE(32), 0xe12fff1e); // bx lr
});

function map(id, command = []) {
  return {
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  };
}

function createHarness(options = 2) {
  const popupType = typeof options === 'number' ? options : (options.popupType ?? 2);
  const isDialogue = typeof options === 'object' && options.isDialogue === true;
  const command = isDialogue
    ? [34, 7, 34, 8]
    : (popupType === 0 ? [23, 0] : popupType === 1 ? [53, 0, 1] : [56, 0, 2]);
  const session = new GameSession({
    mapsJson: { maps: [map(106, [...command, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);

  const { doc, layer: acquireLayer } = menuDocument();
  acquireLayer.isConnected = true;
  acquireLayer.nodeType = 1;

  // Strict DOM Node.prototype.contains behavior: throws TypeError if argument is not a DOM Node
  const originalContains = acquireLayer.contains.bind(acquireLayer);
  acquireLayer.contains = function(node) {
    if (!node || typeof node.nodeType !== 'number') {
      throw new TypeError("Failed to execute 'contains' on 'Node': parameter 1 is not of type 'Node'.");
    }
    return originalContains(node);
  };

  const controlsLayer = doc.createElement('div');
  controlsLayer.nodeType = 1;
  const hostButton = doc.createElement('button');
  hostButton.nodeType = 1;
  hostButton.setAttribute('id', 'btn-host');
  controlsLayer.append(hostButton);

  let okButton = null;
  let mount = null;
  if (!isDialogue) {
    assert.equal(session.snapshot().wait, 'popup');
    assert.equal(session.popup.type, popupType);

    const model = describeAcquisitionDraw({
      type: popupType,
      itemId: popupType === 0 ? 0 : undefined,
      characterRow: popupType === 1 ? 0 : undefined,
      keywordId: popupType === 2 ? 0 : undefined,
      name: popupType === 0 ? 'cutter' : popupType === 1 ? 'ha-eun' : 'keyword2',
      common: popupType === 0 ? 'item' : popupType === 1 ? 'char' : 'keyword',
    });

    mount = mountNativeAcquisitionLayer(doc, acquireLayer, model, {
      onAck: () => {
        c.dismissPopupOfType(popupType);
      },
    });
    okButton = acquireLayer.children[0];
    okButton.nodeType = 1;
    okButton.focus();
    assert.equal(doc.activeElement, okButton);
  } else {
    assert.equal(session.snapshot().wait, 'dialogue');
    acquireLayer.hidden = true;
  }

  const notices = [];
  const errors = [];
  const c = {
    document: doc,
    acquireLayer,
    ensureAcquireLayer: () => acquireLayer,
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent: () => false,
    keyContextAllows: () => true,
    isRoomIdle: () => false,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => { action(1); },
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify: (msg) => { notices.push(msg); },
    lastPanelSig: null,
    syncChrome: () => {},
    unlockAudio: () => {},
  };

  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
  ].join('\n'), c);

  const rawKeydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  const keydown = event => {
    try {
      rawKeydown(event);
    } catch (err) {
      errors.push(err);
      throw err;
    }
  };

  const owner = doc.createElement('div');
  owner.nodeType = 1;
  owner.defaultView = { KeyboardEvent: InputEvent };
  owner.dispatchEvent = function(event) {
    const list = [...(this.listeners[event.type] ?? [])];
    for (const l of list) {
      if (event.immediatePropagationStopped) break;
      l(event);
    }
  };

  const frame = createBusyFrame({ ready: () => true });
  installBusyFrameInput({
    owner,
    frame,
    isGuestKey: () => true,
    pointerTarget: () => null,
  });

  owner.addEventListener('keydown', keydown);

  return { session, doc, acquireLayer, okButton, hostButton, c, keydown, mount, owner, frame, errors };
}

test('S01-01 focused acquisition OK button acknowledges on Space key-DOWN without release wait', () => {
  const h = createHarness(2);
  assert.equal(h.session.popup?.type, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), false);

  const eventSpace = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };

  h.keydown(eventSpace);

  // Must acknowledge immediately on key-DOWN
  assert.equal(eventSpace.defaultPrevented, true, 'Space key-DOWN must call preventDefault to stop browser button activation');
  assert.equal(h.session.popup, null, 'popup descriptor must be cleared on key-DOWN');
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'native wait ack must be set on key-DOWN');
  assert.equal(h.session.wait, 'popup');

  // Next tick completes the wait and advances to delay without requiring key-UP
  h.session.tick();
  assert.equal(h.session.hasPendingNativeWaitAck(), false);
  assert.equal(h.session.wait, 'delay');
  assert.equal(h.session.delayTicks, 4);
});

test('S01-01 focused acquisition OK button acknowledges Enter and Digit5 on key-DOWN identically', () => {
  for (const key of ['Enter', 'Digit5']) {
    const h = createHarness(2);
    const event = {
      key: key === 'Digit5' ? '5' : 'Enter',
      code: key,
      target: h.okButton,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(event);

    assert.equal(event.defaultPrevented, true, `${key} key-DOWN must call preventDefault`);
    assert.equal(h.session.popup, null, `${key} must clear popup on key-DOWN`);
    assert.equal(h.session.hasPendingNativeWaitAck(), true, `${key} must arm wait ack on key-DOWN`);

    h.session.tick();
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
    assert.equal(h.session.wait, 'delay');
  }
});

test('S01-01 genuine host buttons outside the game image keep their own activation', () => {
  const h = createHarness(2);
  h.hostButton.focus();
  assert.equal(h.doc.activeElement, h.hostButton);

  for (const [key, code] of [[' ', 'Space'], ['Enter', 'Enter']]) {
    const event = {
      key, code, target: h.hostButton, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(event);

    assert.equal(event.defaultPrevented, false, `host button ${key} must not be prevented by game`);
    assert.notEqual(h.session.popup, null, 'host button must not dismiss game popup');
    assert.equal(h.session.hasPendingNativeWaitAck(), false);
  }
});

test('S01-01 held Space repeats are consumed cleanly and do not duplicate dismissal', () => {
  const h = createHarness(2);
  const eventFirst = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true, repeat: false,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };
  h.keydown(eventFirst);
  assert.equal(eventFirst.defaultPrevented, true);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);

  // Repeated key-down while Space is held
  const eventRepeat = {
    key: ' ', code: 'Space', target: h.okButton, cancelable: true, repeat: true,
    defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
  };
  h.keydown(eventRepeat);
  assert.equal(eventRepeat.defaultPrevented, true);
  assert.equal(h.session.hasPendingNativeWaitAck(), true);

  h.session.tick();
  assert.equal(h.session.wait, 'delay');
});

test('S01-01 Space key-DOWN acknowledges all three acquisition types (item 0, char 1, keyword 2)', () => {
  for (const popupType of [0, 1, 2]) {
    const h = createHarness(popupType);
    const eventSpace = {
      key: ' ', code: 'Space', target: h.okButton, cancelable: true,
      defaultPrevented: false, preventDefault() { this.defaultPrevented = true; },
    };

    h.keydown(eventSpace);

    assert.equal(eventSpace.defaultPrevented, true);
    assert.equal(h.session.popup, null, `type ${popupType} must clear popup on Space key-DOWN`);
    assert.equal(h.session.hasPendingNativeWaitAck(), true);

    h.session.tick();
    assert.equal(h.session.wait, 'delay');
  }
});

test('S01-01 production busy-frame replay acknowledges acquisition popup on key-DOWN without errors', () => {
  const h = createHarness({ popupType: 2 });
  const token = h.frame.begin();
  h.owner.dispatchEvent(new InputEvent('keydown', {
    key: ' ', code: 'Space', cancelable: true,
  }));
  assert.equal(h.session.popup?.type, 2, 'event is queued while frame is busy');
  assert.equal(h.session.hasPendingNativeWaitAck(), false);

  // Finishing the frame triggers drain() and replays with activeElement = { tagName: '' }
  h.frame.finish(token);
  assert.deepEqual(h.errors, []);
  assert.equal(h.session.popup, null, 'popup must be dismissed on replayed key-DOWN');
  assert.equal(h.session.hasPendingNativeWaitAck(), true, 'wait ack armed');
  h.session.tick();
  assert.equal(h.session.wait, 'delay');
});

test('S01-01 production busy-frame replay in ordinary dialogue does not throw TypeError on non-Node focus sentinel', () => {
  const h = createHarness({ isDialogue: true });
  assert.equal(h.session.snapshot().wait, 'dialogue');
  assert.equal(h.acquireLayer.isConnected, true);
  assert.equal(h.acquireLayer.hidden, true);

  const token = h.frame.begin();
  h.owner.dispatchEvent(new InputEvent('keydown', {
    key: 'Enter', code: 'Enter', cancelable: true,
  }));
  assert.equal(h.session.snapshot().wait, 'dialogue', 'event is queued while frame is busy');

  // Finishing the frame triggers drain() and replays with activeElement = { tagName: '' }
  h.frame.finish(token);
  assert.deepEqual(h.errors, []);
});

test('S01-01 non-DOM replay focus sentinel { tagName: "" } is rejected before acquireLayer.contains', () => {
  const h = createHarness({ isDialogue: true });
  assert.equal(h.acquireLayer.isConnected, true);

  // Deliver a direct event with the replay activeElement sentinel
  const event = {
    key: 'Enter',
    code: 'Enter',
    target: h.owner,
    activeElement: { tagName: '' },
    cancelable: true,
    defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
  };

  assert.doesNotThrow(() => {
    h.keydown(event);
  });
  assert.deepEqual(h.errors, []);
});
});

// --- tests/rop1-s05-01-owner-return-icon-rect.test.js ---
await __suiteDescribe("rop1-s05-01-owner-return-icon-rect", async () => {
// S05-01 (round 36): the owner-return / event-end contact rescan must measure
// an armed item with the B342 icon rect, not a hybrid of the foot entry
// origin and the icon size.
//
// Native (libroomofprey1.arm32):
// - Cursor_CheckObject 0x30510 calls getCursorColX 0x303c0 at 0x30524 and
//   getCursorColY 0x30368 at 0x3052c once on entry (sp+0x20/sp+0x1c), and
//   re-reads getCursorColW 0x30314 / getCursorColH 0x302c0 per candidate
//   (doors 0x305e0/0x305e8, sprites 0x306d8/0x306e0, zones 0x307d0/0x307d8).
//   Every missed or skipped door runs setBeforeCursor 0x3013c (0x3062c). The
//   getters index the sprite bank by (type>0 ? type-1 : type)*0x38 and add
//   cursor+0x18/+0x1c, so motion 0 is (x-4,y-4,14,14) common to both banks,
//   foot motion 1 is (x-3,y-5,13,18), examine/item motion 1 is
//   (x-4,y-4,14,14) and examine/item motions 2/3 are (x-4,y-4,18,14);
//   X/Y stay cached across motion changes and only W/H
//   follow the restored motion (e.g. (97,95,13,18) then (97,95,18,14) at
//   (100,100)). The full valid-icon rect is the B342-only override.
// - Approved ROP1-B342-only: the port measures the armed item with the
//   painted icon rect (x,y,iconW,iconH) while the APK measures the hand
//   box. The port entry origin (foot, x-4,y-4) must not be reused for an
//   item-icon candidate measured after the door-0 miss switched foot->item
//   inside a checkEdge=false rescan (owner return via notebook/minimap/
//   quick save, event end, opcode 32); every non-icon candidate keeps the
//   native cached-origin + re-read-size hybrid.

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);
const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const spriteDefs = loadSprites(spriteData);

function makeMap7Host() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor']);
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return h;
}

test('S05-01 map 7: owner-return rescan (checkEdge false) keeps the B342 door contact', () => {
  const h = makeMap7Host();
  const session = h.session;
  session.game.itemSlots = [0]; // item 0: 13x13 icon
  pickUseSlot(session, 0);
  session.moveCursorImmediate(63, 100, 's05-01');

  // Cursor-move path (checkEdge true): the B342 reference contact.
  const moveInput = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = moveInput;
  moveInput.syncMovementMode('item');
  const move = checkNativeCursorContact(moveInput, session.snapshot(),
    session.mapsById.get(7), h.c.sprites, { checkEdge: true });
  assert.equal(move.mode ?? moveInput.visualMode, 'foot');
  assert.deepEqual(move.hit, { kind: 'door', index: 1, eventId: 4 });

  // Owner-return path (checkEdge false) starting in foot mode over door 1.
  const returnInput = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = returnInput;
  returnInput.syncMovementMode('item');
  returnInput.syncMovementMode('foot');
  const rescan = checkNativeCursorContact(returnInput, session.snapshot(),
    session.mapsById.get(7), h.c.sprites, { checkEdge: false });
  assert.equal(returnInput.visualMode, 'foot');
  assert.deepEqual(rescan.hit, { kind: 'door', index: 1, eventId: 4 },
    'the rescan keeps door 1 instead of dropping to the item icon with no target');
});

test('S05-01 discriminate: icon-only door hits and phantom-only zone misses on a foot-start rescan', () => {
  const snap = (doors, zones) => ({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [0, 0, -1],
    doors, zones,
    objPos: {}, objShow: {}, spriteMotions: {},
  });
  const map = { sprites: [] };
  const farDoor = { x: 300, y: 300, w: 20, h: 20, state: 0, eventId: 10, imageIndex: -1 };
  // Door 1 rect covers only 111..113: inside the icon rect (100..113),
  // outside the old phantom (96..109).
  const iconOnlyDoor = { x: 113, y: 105, w: 2, h: 2, state: 1, eventId: 42, imageIndex: -1 };
  // Zone covers only 96..99: inside the old phantom, outside the icon.
  const phantomZone = { x: 96, y: 96, w: 3, h: 3, eventId: 9, enabled: true };

  const footStart = () => {
    const input = new NativeCursorInput();
    input.syncMovementMode('item');
    input.syncMovementMode('foot');
    return input;
  };

  const doorInput = footStart();
  const doorHit = checkNativeCursorContact(doorInput, snap([farDoor, iconOnlyDoor], []),
    map, spriteDefs, { checkEdge: false });
  assert.deepEqual(doorHit.hit, { kind: 'door', index: 1, eventId: 42 },
    'the icon-only door is measured with the full icon rect');

  const zoneInput = footStart();
  const zoneHit = checkNativeCursorContact(zoneInput, snap([farDoor], [phantomZone]),
    map, spriteDefs, { checkEdge: false });
  assert.equal(zoneHit.hit, null,
    'the phantom-only zone is not selected after the foot-start rescan');
});

// Review round 3: the 14x14 box is common to both banks in motion 0
// (ordinary hover) and examine/item motion 1 confirmation. Native getters at
// (100,100) yield (97,95,13,18) for foot motion 1 and (96,96,18,14) for
// examine/item motions 2/3; examine/item motion 1 is (96,96,14,14) as
// executed via Cursor_pressOkKey 0x2fe80; X/Y stay cached (0x30524/0x3052c) while W/H
// follow the restored motion, giving the hybrid (97,95,18,14). The full
// valid-icon rect (100,100,13,13) is the B342-only override; non-icon
// candidates keep the native cached-origin hybrid.
test('S05-01 review: motion-specific bank boxes and cached-origin hybrid vs B342 icon', () => {
  const at100 = { x: 100, y: 100 };
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'foot', motion: 0, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'ordinary foot hover is 14x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'foot', motion: 1, spriteDefs }),
    { x: 97, y: 95, w: 13, h: 18 },
    'foot motion 1 is 13x18 at (97,95)');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 0, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'motion 0 examine bank shares the common 14x14 hover box');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'examine motion 1 confirmation is 14x14 via Cursor_pressOkKey 0x2fe80');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'item motion 1 confirmation is also 14x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 2, spriteDefs }),
    { x: 96, y: 96, w: 18, h: 14 },
    'examine motion 2 is 18x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', iconIndex: 0 }),
    { x: 100, y: 100, w: 13, h: 13 },
    'valid icon uses the B342 painted rect');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 2, spriteDefs }),
    { x: 96, y: 96, w: 18, h: 14 },
    'item without a valid icon reuses the hand bank at the current motion');

  // Non-icon hybrid: foot-motion-1 entry cached at (97,95), first-door miss
  // restores examine motion 2, second door hits only at the hybrid edge.
  const hybridInput = new NativeCursorInput();
  hybridInput.syncMovementMode('examine');
  hybridInput.setMovement(2, 4, 'examine');
  hybridInput.syncMovementMode('foot');
  hybridInput.pressOk('foot', 8);
  const hybridSnap = {
    cursor: { x: 100, y: 100, type: 0, visible: true },
    useData: [-1, -1, -1],
    doors: [
      { x: 300, y: 300, w: 20, h: 20, state: 1, eventId: 10, imageIndex: -1 },
      { x: 117, y: 100, w: 10, h: 10, state: 1, eventId: 42, imageIndex: -1 },
    ],
    zones: [], objPos: {}, objShow: {}, spriteMotions: {},
  };
  const hybridHit = checkNativeCursorContact(hybridInput, hybridSnap, { sprites: [] },
    spriteDefs, { checkEdge: false });
  assert.deepEqual(hybridHit.hit, { kind: 'door', index: 1, eventId: 42 },
    'cached (97,95) + re-read 18 hits the hybrid-only door edge 115');

  // Non-icon keeps the hybrid for the phantom zone; valid icon drops it.
  const zoneSnap = (useData) => ({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData,
    doors: [{ x: 300, y: 300, w: 20, h: 20, state: 0, eventId: 10, imageIndex: -1 }],
    zones: [{ x: 96, y: 96, w: 3, h: 3, eventId: 9, enabled: true }],
    objPos: {}, objShow: {}, spriteMotions: {},
  });
  const nonIconInput = new NativeCursorInput();
  nonIconInput.syncMovementMode('item');
  nonIconInput.syncMovementMode('foot');
  const nonIconHit = checkNativeCursorContact(nonIconInput, zoneSnap([-1, -1, -1]),
    { sprites: [] }, spriteDefs, { checkEdge: false });
  assert.deepEqual(nonIconHit.hit, { kind: 'zone', index: 0, eventId: 9 },
    'without a valid icon the phantom zone hits via the cached-origin hybrid');
});

// Review round 3 pin: regression guard for the native motion-1
// confirmation rects (Cursor_pressOkKey 0x2fe80): foot motion 1 rect
// (97,95,13,18), pinned by the motion-specific test above, and
// examine/item motion 1 rect (96,96,14,14), pinned here. Motion 0 shares
// the (96,96,14,14) hover box across both banks.
test('S05-01 review round 3: motion 0 shared box and confirmation pin', () => {
  const at100 = { x: 100, y: 100 };
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'examine motion 1 is the native 14x14 confirmation control');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'item motion 1 confirmation matches the same box');
});
});

// --- tests/rop1-s05-03-choice-ref-release.test.js ---
await __suiteDescribe("rop1-s05-03-choice-ref-release", async () => {
// S05-03 (round 36): Approved ROP1-B06 must also apply while the
// choice-reference notebook is open over an event wait.
//
// Native (libroomofprey1.arm32):
// - GMenuFrame_SetElementFunc 0x3af28 passes GOT+0x358 = 0x4d978
//   MainFrame_NullKey (a bare `bx lr`) as the key-release callback to
//   MainFrame_ElementAt 0x4da70 (0x3af84..0x3af8c); EventMgr_OnMsgEvent
//   0x377f0 installs the same NullKey. A direction held into a choice event
//   and released inside the reference notebook therefore stays in _iKeyCode.
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 (0x3d048/0x3d064) on ANY
//   key-up, but it is never reached while EventMgr or the menu frame owns
//   the key-release callback, so the APK's held -4 replays as held movement
//   on room return and the cursor keeps stepping.
// - Approved ROP1-B06 corrects that original bug for ANY event wait: the
//   port ends a matching held direction when its key-up arrives during a
//   non-idle event wait. This test pins the same drop while the
//   choice-reference notebook (choiceRef) is open over the select wait, for
//   both releaseNativeRoomKey and the focus-loss blur path, and pins that
//   the room notebook outside an event wait keeps its guard.

const BODY = { tagName: 'BODY' };

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode', 'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

/** Hold ArrowRight into the select wait, reference notebook open (as committed). */
function holdInSelectWithChoiceRef(h) {
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction');
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = 'select'; // unconfirmed choice: isRoomIdle false
  h.menu.open(1, { choiceRef: true }); // the commitNativeMenuOpen production state
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().choiceRef, true);
  return input;
}

function closeToIdle(h) {
  h.menu.close();
  h.session.wait = null;
}

test('S05-03 a direction released inside the choice-reference notebook is dropped', () => {
  const h = host();
  const input = holdInSelectWithChoiceRef(h);
  // Real browser key-up path: releaseNativeRoomKey via the app.js listener.
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  // Approved ROP1-B06: the dropped UP ends the hold immediately.
  assert.equal(input.key, null, 'the held direction ends on its key-up inside the choice-reference notebook');
  assert.equal(input.directionKeys.currentRawKey, null);
  assert.equal(input.directionKeys.currentDownTime, 0);
  closeToIdle(h);
  const x0 = h.session.snapshot().cursor.x;
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not run by itself after the event');
});

test('S05-03 a direction lost on focus loss inside the choice-reference notebook is dropped', () => {
  const h = host();
  const input = holdInSelectWithChoiceRef(h);
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(input.key, null, 'the blur cancel ends the hold inside the choice-reference notebook');
  assert.equal(input.directionKeys.currentRawKey, null);
  closeToIdle(h);
  const x0 = h.session.snapshot().cursor.x;
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not run by itself after the event');
});

test('S05-03 the room notebook in room idle keeps its menu guard', () => {
  const h = host();
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = null;
  h.menu.open(1, { choiceRef: false });
  assert.equal(h.menu.isOpen(), true);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(input.key?.kind, 'direction', 'the room-idle notebook still suppresses the room release');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

test('S05-03 a choiceRef menu in room idle keeps its menu guard', () => {
  const h = host();
  h.press();
  const input = h.session.nativeCursorInput;
  assert.equal(input.directionKeys.currentRawKey, -4);
  h.session.wait = null;
  h.menu.open(1, { choiceRef: true });
  assert.equal(h.menu.isOpen(), true);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(input.key?.kind, 'direction', 'no event wait: B06 does not run');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

// Review round 2 branch regression: reach shipped map 31 door 1/event 3,
// admit the reference notebook through the live choice host (openNativeMenu
// over the pending select:31:7:24:1 owner, never a direct menu.open), release
// the held direction inside the choice-reference notebook, finish the event,
// and assert the key cleared and the next idle frames stay at the same X.
// Native: EventMgr_OnMsgEvent 0x377f0 and GMenuFrame_SetElementFunc 0x3af28
// install 0x4d978 MainFrame_NullKey; GameFrame_KeyReleased 0x3cfe4 would
// store -9999 (0x3d048/0x3d064) but is unreachable while the menu owns the
// callback, so B06 drops the matching release here instead.
test('S05-03 map 31 live-choice: held Right cleared on key-up inside the choice-reference notebook and idle frames stay put', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3, 'map 31 door 1/event 3 contact');
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  assert.equal(session.select.options.length, 3);
  const choiceId = session.select.id;
  assert.equal(choiceId, 'select:31:7:24:1');
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true,
    'the live choice host admits the reference notebook');
  assert.equal(h.menu.snapshot().choiceRef, true);
  const keyup = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  keyup({ type: 'keyup', target: BODY, repeat: false, preventDefault() {},
    key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(session.nativeCursorInput.key, null,
    'B06 cleared the held direction on its key-up inside the live choice notebook');
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, null);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null, 'the shipped event finishes after the choice');
  const xs = [];
  for (let i = 0; i < 4; i += 1) { h.step(); xs.push(session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(4).fill(before),
    'the cursor does not run by itself after the live choice event');
  assert.equal(before, 220);
});

test('S05-03 map 31 live-choice: held Right cleared on blur inside the choice-reference notebook and idle frames stay put', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live-blur');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3);
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  const choiceId = session.select.id;
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
  assert.equal(session.nativeCursorInput.key, null);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, null);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null);
  const xs = [];
  for (let i = 0; i < 4; i += 1) { h.step(); xs.push(session.snapshot().cursor.x); }
  assert.deepEqual(xs, Array(4).fill(before));
  assert.equal(before, 220);
});

test('S05-03 map 31 live-choice: still-held Right keeps stepping after the event as a control', () => {
  const maps = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')).maps;
  const map31 = maps.find(map => map.id === 31);
  const h = makeS05Host({ map: map31, imageDimensions: { [map31.imageId]: { w: 240, h: 240 } } });
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'releasePack1KeysOnVisibleBlur']);
  Object.assign(h.c, { movePlayerCursor });
  const { session } = h;
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  session.setSkipEvent(false);
  assert.equal(session.wait, null);
  session.moveCursorImmediate(220, 120, 's05-03-live-held');
  const contact = session.refreshNativeCursorContact();
  assert.equal(contact.hit?.eventId, 3);
  vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(session.inspect(contact.hit.eventId), true);
  session.setSkipEvent(true);
  for (let i = 0; i < 25 && session.wait !== 'select'; i += 1) session.tick();
  assert.equal(session.wait, 'select');
  const choiceId = session.select.id;
  h.c.choiceOwner = { session, id: choiceId };
  assert.equal(h.c.openNativeMenu(1, { choiceRef: true }), true);
  // No release: the hold stays.
  assert.equal(session.nativeCursorInput.directionKeys.currentRawKey, -4);
  h.menu.close();
  session.respondSelect(0);
  const before = session.snapshot().cursor.x;
  for (let i = 0; i < 25 && (session.wait || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    session.tick();
  }
  assert.equal(session.wait, null);
  for (let i = 0; i < 4; i += 1) h.step();
  assert.equal(session.snapshot().cursor.x, before + 10,
    'still-held Right steps 220 -> 230 after the live choice event');
});
});

// --- tests/rop1-s05-focused-cancel-enter.test.js ---
await __suiteDescribe("rop1-s05-focused-cancel-enter", async () => {
  const menuDocument = __imp_0_menuDocument;
// S05-01 / S06-V01: Focused notebook Cancel button must not convert Enter/Space
// from native OK into Cancel.
//
// Native ground truth:
// - MainActivity.dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634 (classes.dex):
//   KEYCODE_ENTER (66) maps through toWipiKey at 0x3d64a..0x3d64e to 0x3d6b4,
//   which returns -5 (native OK). dispatchKeyEvent at 0x3d5ae..0x3d5e2 queues
//   event 2 (key-DOWN) with key -5. There is no DOM focus concept in native APK.
//   Space is the accepted web platform alias for that same OK key.
// - MainFrame_KeyPressed 0x4d924:
//   0x4d934..0x4d93c forwards the unmodified key to the installed callback.
// - GMenuFrame_KeyPressed 0x3b144:
//   0x3b1b8 compares key with -5 (cmn r4, #5 -> 0xe3740005);
//   0x3b1c0..0x3b1d0 reads current tab from _gameMenu+3 (0x3b1c8 -> 0xe1d300d3)
//   and tail-calls GMenuFrame_select 0x3b0a8 (0x3b1d0 -> 0xeaffffb4).
//   Only -16 (0x3b1b0 -> 0xe3740010) branches to the cancel arm at 0x3b1e4..0x3b1fc.
// - GMenuFrame_select 0x3b0a8:
//   Current tab 0 at 0x3b0dc..0x3b0e0 tail-calls ItemMenu_OnMsgOpen(1).
//
// Port rule:
// In Pack 1, when the notebook menu is open and a transparent overlay control
// (such as the overview Cancel button) holds focus, Enter and Space key-DOWN
// must be routed through keyActionFor (nativeMenuConfirm) to deliver the native OK
// to the live menu owner, opening the current tab (for tab 0, entering item leaf)
// and preventing the browser's default button activation (which would otherwise
// click Cancel and close the notebook). Genuine host buttons outside the game
// image retain their own browser button activation.


// ARM32 instruction words at GMenuFrame_KeyPressed (0x3b1b0..0x3b1d0):
// 0x3b1b0: cmn r4, #0x10         -> 0xe3740010 (compare with -16 / CLR)
// 0x3b1b4: beq #0x3b1e4          -> 0x0a00000a (branch to cancel handler)
// 0x3b1b8: cmn r4, #5            -> 0xe3740005 (compare with -5 / OK)
// 0x3b1bc: bne #0x3b170          -> 0x1affffeb (branch if not OK)
// 0x3b1c0: ldr r2, [pc, #0x3c]   -> 0xe59f203c (load offset)
// 0x3b1c4: ldr r3, [r3, r2]      -> 0xe7933002 (load _gameMenu base)
// 0x3b1c8: ldrsb r0, [r3, #3]    -> 0xe1d300d3 (load selected tab from _gameMenu+3)
// 0x3b1cc: pop {r4, r5, r6, lr}  -> 0xe8bd4070 (restore registers)
// 0x3b1d0: b #0x3b0a8            -> 0xeaffffb4 (tail-call GMenuFrame_select)
const gmenuKeyBytes = Buffer.from('100074e30a00000a050074e3ebffff1a3c209fe5023093e7d300d3e17040bde8b4ffffea', 'hex');

test('S05-01 native ARM words: GMenuFrame_KeyPressed delivers -5 to GMenuFrame_select with no focus guard', () => {
  assert.equal(gmenuKeyBytes.readUInt32LE(0), 0xe3740010);  // cmn r4, #0x10 (-16)
  assert.equal(gmenuKeyBytes.readUInt32LE(4), 0x0a00000a);  // beq to cancel
  assert.equal(gmenuKeyBytes.readUInt32LE(8), 0xe3740005);  // cmn r4, #5 (-5 / OK)
  assert.equal(gmenuKeyBytes.readUInt32LE(24), 0xe1d300d3); // ldrsb r0, [r3, #3]
  assert.equal(gmenuKeyBytes.readUInt32LE(32), 0xeaffffb4); // b #0x3b0a8 (GMenuFrame_select)
});

function createOverviewHost({ pack = 1, tab = 0 } = {}) {
  const h = inventoryHost({ pack });
  const { doc, layer: nativeLayer } = menuDocument();
  nativeLayer.nodeType = 1;

  // Strict DOM Node.prototype.contains behavior: throws TypeError if argument is not a DOM Node
  const originalContains = nativeLayer.contains.bind(nativeLayer);
  nativeLayer.contains = function(node) {
    if (!node || typeof node.nodeType !== 'number') {
      throw new TypeError("Failed to execute 'contains' on 'Node': parameter 1 is not of type 'Node'.");
    }
    return originalContains(node);
  };

  const createEl = doc.createElement;
  doc.createElement = (tag) => {
    const el = createEl(tag);
    el.nodeType = 1;
    return el;
  };

  const hostButton = doc.createElement('button');
  hostButton.setAttribute('id', 'btn-host');

  // Close initial leaf opened by inventoryHost, open requested tab in overview
  h.menu.close();
  h.menu.open(tab);
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().leaf, false);
  assert.equal(h.menu.snapshot().tab, tab);

  let secondaryOpened = null;
  Object.assign(h.c, {
    document: doc,
    nativeMenuLayer: nativeLayer,
    ensureNativeMenuLayer: () => nativeLayer,
    syncFrameErrorOwnership() {},
    mountNativeMenuLayer,
    menuRecipients: () => [],
    overviewMenuOwnsPoint: () => false,
    queueOverviewMenuPoint: () => false,
    overviewPresentation: initOverviewPresentation(),
    overviewKeyboardTabChange,
    openSecondary: (kind) => { secondaryOpened = kind; return true; },
    console,
  });

  loadFunctions(h.c, ['overviewPresentationOnKeyboardTabChange']);
  vm.runInContext([
    fnSource('syncNativeMenuLayer'),
    fnSource('itemMenuRenderPoint'),
    fnSource('handleNativeMenuPointer'),
  ].join('\n'), h.c);

  h.c.syncNativeMenuLayer();

  const cancelBtn = nativeLayer.children.find(c => c.attrs?.['data-menu-action'] === 'cancel');
  assert.ok(cancelBtn, 'Cancel button exists in nativeMenuLayer');

  const pressKey = (key, extra = {}) => {
    const target = extra.target ?? doc.activeElement ?? doc.body;
    const event = h.send(key, false, { target, ...extra });
    // The real browser default button click activation, if keydown did not prevent it
    if (!event.defaultPrevented && target && typeof target.fire === 'function'
      && (key === 'Enter' || key === ' ') && target.tagName === 'BUTTON' && !target.disabled) {
      target.fire('click', { detail: 0 });
    }
    return event;
  };

  return {
    ...h,
    doc,
    nativeLayer,
    cancelBtn,
    hostButton,
    pressKey,
    secondaryOpened: () => secondaryOpened,
  };
}

for (const key of ['Enter', ' ']) {
  test(`S05-01 focused notebook Cancel button delivers native OK on ${JSON.stringify(key)} without converting into Cancel`, () => {
    const h = createOverviewHost({ pack: 1, tab: 0 });
    h.doc.activeElement = h.cancelBtn;

    const ev = h.pressKey(key, { target: h.cancelBtn });

    assert.equal(ev.defaultPrevented, true, `${key} key-DOWN must call preventDefault to stop browser Cancel activation`);
    assert.equal(h.menu.isOpen(), true, 'menu must remain open');
    assert.equal(h.menu.snapshot().leaf, true, 'delivering native OK must open the tab 0 item leaf');
    assert.equal(h.menu.snapshot().tab, 0);
  });

  test(`S05-01 focused notebook Cancel button on tab 1 delivers native OK on ${JSON.stringify(key)} without closing overview`, () => {
    const h = createOverviewHost({ pack: 1, tab: 1 });
    h.doc.activeElement = h.cancelBtn;

    const ev = h.pressKey(key, { target: h.cancelBtn });

    assert.equal(ev.defaultPrevented, true);
    assert.equal(h.menu.isOpen(), true, 'menu must not close on Enter/Space');
    assert.equal(h.secondaryOpened(), 'char', 'tab 1 confirm opens character secondary');
  });
}

test('S05-01 focused notebook Cancel button still allows Escape to cancel cleanly', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  h.doc.activeElement = h.cancelBtn;

  const ev = h.pressKey('Escape', { target: h.cancelBtn });

  assert.equal(ev.defaultPrevented, true);
  assert.equal(h.menu.isOpen(), false, 'native CLR (Escape) closes the notebook');
});

test('S05-01 focused notebook Cancel button allows ArrowDown/ArrowUp to move tab selection', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  h.doc.activeElement = h.cancelBtn;

  h.pressKey('ArrowDown', { target: h.cancelBtn });
  assert.equal(h.menu.snapshot().tab, 1, 'ArrowDown moves selection from tab 0 to tab 1');

  h.pressKey('ArrowUp', { target: h.cancelBtn });
  assert.equal(h.menu.snapshot().tab, 0, 'ArrowUp moves selection from tab 1 back to tab 0');
});

test('S05-01 genuine host buttons outside the game image keep their own activation', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  let hostClicks = 0;
  h.hostButton.addEventListener('click', () => { hostClicks += 1; });
  h.doc.activeElement = h.hostButton;

  for (const key of ['Enter', ' ']) {
    const ev = h.pressKey(key, { target: h.hostButton });
    assert.notEqual(ev.defaultPrevented, true, `host button ${key} must not be prevented by game`);
    assert.equal(h.menu.isOpen(), true, 'menu remains open');
    assert.equal(h.menu.snapshot().leaf, false, 'overview did not confirm');
  }
  assert.equal(hostClicks, 2, 'host button received both clicks');
});

test('S05-01 non-DOM replay focus sentinel { tagName: "" } is rejected before nativeMenuLayer.contains', () => {
  const h = createOverviewHost({ pack: 1, tab: 0 });
  assert.equal(h.nativeLayer.isConnected, true);

  assert.doesNotThrow(() => {
    h.send('Enter', false, {
      activeElement: { tagName: '' },
      target: h.doc.body,
    });
  });
});

const browserProbe = `
  globalThis.s05OverviewClicks = { cancel: 0, tab: 0 };
  globalThis.document.addEventListener('click', (event) => {
    const nLayer = globalThis.document.getElementById('native-menu-layer');
    if (nLayer && event.target && nLayer.contains(event.target)) {
      const action = event.target.getAttribute?.('data-menu-action');
      if (action === 'cancel') globalThis.s05OverviewClicks.cancel += 1;
      if (action === 'tab') globalThis.s05OverviewClicks.tab += 1;
    }
  }, true);
  globalThis.s05Overview = {
    state: () => {
      const active = globalThis.document.activeElement;
      const nLayer = globalThis.document.getElementById('native-menu-layer');
      return {
        screen,
        request,
        busy: Boolean(pack1FrameDelivery?.busy || paintOwner?.busy?.()),
        room: session?.snapshot() ?? null,
        menuOpen: nativeMenu?.isOpen?.() ?? false,
        menuTab: nativeMenu?.snapshot?.()?.tab ?? null,
        menuLeaf: nativeMenu?.snapshot?.()?.leaf ?? null,
        clicks: { ...globalThis.s05OverviewClicks },
        active: active ? {
          tag: active.tagName,
          action: active.getAttribute?.('data-menu-action') ?? null,
          outline: globalThis.window.getComputedStyle(active).outlineStyle,
          inNativeMenu: nLayer?.contains?.(active) === true,
        } : null,
      };
    },
  };
`;

test('S05-01 browser: shipped opening -> map 0 -> Escape opens notebook -> Tab to Cancel -> Enter opens tab 0 leaf', async () => {
  await followupBrowser(async (page, errors) => {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const s = await page.evaluate(() => globalThis.s05Overview.state());
      if (s.screen === 'game') break;
      await page.keyboard.press('5');
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => globalThis.s05Overview.state().screen === 'game');
    await page.waitForLoadState('networkidle');

    // Reach ordinary map 0 idle room using native '#' (Shift+Digit3) skip across prologue maps 105 and 106.
    for (let i = 0; i < 160; i += 1) {
      const room = await page.evaluate(() => globalThis.s05Overview.state().room);
      if (room?.mapId === 0 && room.status === 'done' && room.wait === null) break;
      await page.keyboard.press('Shift+Digit3');
      await page.waitForTimeout(80);
    }
    assert.equal(await page.evaluate(() => globalThis.s05Overview.state().room?.mapId), 0);
    assert.equal(await page.evaluate(() => globalThis.s05Overview.state().room?.wait), null);

    // Escape opens notebook overview at tab 0
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => {
      const s = globalThis.s05Overview.state();
      return s.menuOpen === true && s.menuLeaf === false && !s.busy;
    });

    const overview = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(overview.menuOpen, true);
    assert.equal(overview.menuTab, 0);
    assert.equal(overview.menuLeaf, false);

    // Press Tab repeatedly until Cancel button is focused
    for (let t = 0; t < 10; t += 1) {
      const act = await page.evaluate(() => globalThis.s05Overview.state().active);
      if (act?.action === 'cancel') break;
      await page.keyboard.press('Tab');
      await page.waitForTimeout(50);
    }

    const cancelFocused = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(cancelFocused.active?.action, 'cancel', 'Cancel button is focused');
    assert.equal(cancelFocused.active?.outline, 'none', 'focused button retains outline:none');

    // Press Enter while Cancel is focused: must open tab 0 leaf, not close menu!
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => {
      const s = globalThis.s05Overview.state();
      return s.menuLeaf === true && !s.busy;
    });

    const leafOpened = await page.evaluate(() => globalThis.s05Overview.state());
    assert.equal(leafOpened.menuOpen, true, 'menu remains open');
    assert.equal(leafOpened.menuTab, 0, 'tab 0 is active');
    assert.equal(leafOpened.menuLeaf, true, 'item leaf is opened');
    assert.equal(leafOpened.clicks.cancel, 0, 'Cancel button was never clicked');
    assert.deepEqual(errors, []);
  }, { extraProbe: browserProbe });
});
});

// --- tests/rop1-s05-r18-event-wait-direction-release.test.js ---
await __suiteDescribe("rop1-s05-r18-event-wait-direction-release", async () => {
// Native rule: while an event owns input, EventMgr_OnMsgEvent 0x377f0
// installs MainFrame_NullKey 0x4d978 (GOT slot 0x76a08; `bx lr`) as the
// key-up callback, so an UP delivered during a camera/delay/shake/fade/popup/
// effect wait is dropped. GameFrame_KeyProcess 0x3d7ac still returns early
// before the 0x3d950 clear while the camera is busy, leaving the direction in
// _iKeyCode; after GameFrame_SetElementFunc reinstalls the room callbacks the
// cursor keeps stepping. GameFrame_KeyReleased 0x3cfe4 clears the slot for ANY
// key (0x3cfe8 overwrites the argument with the getCursorMotion result, then
// 0x3d048/0x3d064 store -9999), which is the APK's only cure.
// Approved ROP1-B06 (S05-V01, round 18): the port ends a matching held
// direction when its key-up arrives during ANY event wait, so the room
// resumes with no movement. Keep B69 for the idle room (only the held key
// matches) and keep an active OK motion.

const BODY = { tagName: 'BODY' };

// Event 11 = camera smooth pan to (116,61) (map 1's event-11 tail, op 2);
// event 12 = five blocking delay ticks (op 14).
function host() {
  const h = makeS05Host({ events: { 11: '0274003d00', 12: '0e05' } });
  h.c.audioOwner = { markNativeRoomReturn() {} };
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: BODY, repeat: false, preventDefault() {}, ...event,
  });
  const press = () => vm.runInContext('moveSessionCursor(1, 0, false)', h.c);
  return { ...h, press, keyup };
}

function runWaitOut(h) {
  let guard = 0;
  while (h.session.wait !== null && guard < 200) { h.step(); guard += 1; }
  assert.equal(h.session.wait, null, `the scripted wait ended (${guard} frames)`);
}

for (const [label, eventId, wait] of [
  ['camera pan', 11, 'camera'],
  ['delay', 12, 'delay'],
]) {
  test(`S05-V01 a direction released during the ${label} wait does not run after the event`, () => {
    const h = host();
    h.press();
    const input = h.session.nativeCursorInput;
    assert.equal(input.key?.kind, 'direction');
    assert.equal(input.directionKeys.currentRawKey, -4);
    assert.equal(h.session.dispatchEvent(255, eventId), true);
    assert.equal(h.session.wait, wait);
    const x0 = h.session.snapshot().cursor.x;
    // Real browser key-up path: releaseNativeRoomKey via the app.js listener.
    h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
    // Approved ROP1-B06 (S05-V01): the dropped UP ends the hold immediately.
    assert.equal(input.key, null, 'the held direction ends on its key-up inside the event wait');
    assert.equal(input.directionKeys.currentRawKey, null);
    assert.equal(input.directionKeys.currentDownTime, 0);
    runWaitOut(h);
    const xs = [];
    for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
    assert.deepEqual(xs, Array(5).fill(x0), 'the cursor does not keep running after the event');
  });
}

test('S05-V01 a direction still physically held at the event end keeps moving', () => {
  const h = host();
  h.press();
  h.session.dispatchEvent(255, 11);
  assert.equal(h.session.wait, 'camera');
  const x0 = h.session.snapshot().cursor.x;
  runWaitOut(h);
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction', 'no key-up was delivered; the hold survives');
  assert.equal(input.directionKeys.currentRawKey, -4);
  const xs = [];
  for (let i = 0; i < 5; i += 1) { h.step(); xs.push(h.session.snapshot().cursor.x); }
  assert.ok(xs.every((x, i) => x === x0 + (i + 1) * 6), `held direction keeps stepping: ${xs}`);
});

test('S05-V01 a different key-up during the camera wait leaves the held direction', () => {
  // Approved ROP1-B69: the idle room (and an event wait) still only clears the
  // matching held key; the APK's any-key cure is not ported.
  const h = host();
  h.press();
  h.session.dispatchEvent(255, 11);
  h.keyup({ key: 'Enter', code: 'Enter' });
  const input = h.session.nativeCursorInput;
  assert.equal(input.key?.kind, 'direction');
  assert.equal(input.directionKeys.currentRawKey, -4);
});

test('S05-V01 the dialogue-wait direction release is unchanged', () => {
  const h = host();
  h.press();
  h.session.wait = 'dialogue';
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
});
});

// --- tests/rop1-s05-r24-pan-quicktap-drop.test.js ---
await __suiteDescribe("rop1-s05-r24-pan-quicktap-drop", async () => {
// S05-01 (round 24): a room key pressed and released between two Process ticks
// while the cursor camera pans does nothing in the APK, whatever the tap speed.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode on BOTH exit paths
//   (0x3d038..0x3d048 and 0x3d054..0x3d064) with no test of the key or camera.
// - GameFrame_KeyProcess 0x3d784 returns at 0x3d7a4..0x3d7a8 when _iKeyCode is
//   -9999, before the camera gate 0x3d7ac..0x3d7b4; with the UP already stored,
//   no quick save/menu/minimap/reset/cycle/step can run when the pan ends.
// - Cursor_moveX 0x31324..0x31334 setSmoothCameraPixel arms the walking pan.
// Approved ROP1-B90 latches a sub-frame press until a Process has seen it;
// S05-01: that Process is the camera-gated one, so the latch and its
// quick-save/menu reservation die there, like the native slot the UP cleared.

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);

/** Real map 7 room-idle host: real VM, app.js owners, quicksave/menu owners. */
function makeHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput']);
  h.c.movePlayerCursor = movePlayerCursor;
  const effects = { resets: 0, cycles: 0, opens: 0, writes: 0 };
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const realOpen = h.c.processQuickSaveOpen;
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.processQuickSaveOpen = (...args) => { effects.opens += 1; return realOpen(...args); };
  h.c.saveGame = () => { effects.writes += 1; };
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return { ...h, effects };
}

/** Walk the cursor into the right dead zone: the real VM arms a camera pan. */
function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

const CASES = {
  '0': {
    down: h => h.c.requestQuickSave({ keyboard: true }),
    acted: h => h.c.quickSaveState !== null || h.effects.opens > 0 || h.effects.writes > 0,
  },
  CLR: { down: h => h.c.openNativeMenu(0, { keyboard: true }), acted: h => h.menu.isOpen() },
  '7': { down: h => h.c.openReferenceShortcut('chars', { keyboard: true }), acted: h => h.menu.isOpen() },
  '9': { down: h => h.c.openReferenceShortcut('keywords', { keyboard: true }), acted: h => h.menu.isOpen() },
  '*': { down: h => h.c.toggleMinimap({ keyboard: true }), acted: h => h.minimapOpen.value === true },
  '1': { down: h => h.c.resetActorAction(), acted: h => h.effects.resets > 0 },
  '3': { down: h => h.c.cycleItemAction(), acted: h => h.effects.cycles > 0 },
  LEFT: {
    down: h => h.c.moveSessionCursor(-1, 0, false, -3),
    acted: (h, before) => h.session.snapshot().cursor.x !== before.x,
    direction: true,
  },
};

/** The key-up the browser delivers for each case's key-down. */
const RELEASE = {
  '0': { key: '0', code: 'Digit0' },
  CLR: { key: 'Escape', code: 'Escape' },
  '7': { key: '7', code: 'Digit7' },
  '9': { key: '9', code: 'Digit9' },
  '*': { key: '*', code: 'NumpadMultiply' },
  '1': { key: '1', code: 'Digit1' },
  '3': { key: '3', code: 'Digit3' },
  LEFT: { key: 'ArrowLeft', code: 'ArrowLeft' },
};

function release(h, name) {
  const action = h.c.keyActionFor(RELEASE[name], { release: true })?.action;
  h.c.releaseNativeRoomKey(action, RELEASE[name]);
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

for (const [name, c] of Object.entries(CASES)) {
  test(`S05-01 ${name} tapped during the camera pan is dropped even before its first Process`, () => {
    const h = makeHost();
    armPan(h);
    const before = h.session.snapshot().cursor;
    assert.notEqual(c.down(h), false, `${name} takes the native key slot`);
    release(h, name);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'no Process has seen the press yet, so ROP1-B90 latches the key-up');
    finishPan(h);
    assert.equal(c.acted(h, before), false, `the released ${name} tap does nothing after the pan`);
    if (c.direction) {
      assert.deepEqual(h.session.snapshot().cursor, before, 'the dropped direction never steps');
    }
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
  });

  test(`S05-01 ${name} held through the camera pan is processed when it ends`, () => {
    const h = makeHost();
    armPan(h);
    const before = h.session.snapshot().cursor;
    assert.notEqual(c.down(h), false, `${name} takes the native key slot`);
    finishPan(h);
    assert.equal(c.acted(h, before), true, `the held ${name} key acts after the pan`);
  });
}

test('ROP1-B90 a sub-frame tap outside a pan still acts once', () => {
  const h = makeHost();
  assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
  const before = h.session.snapshot().cursor;
  h.c.moveSessionCursor(-1, 0, false, -3);
  h.c.releaseNativeRoomKey('left', { key: 'ArrowLeft', code: 'ArrowLeft' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  h.step();
  assert.equal(h.session.snapshot().cursor.x, before.x - 6, 'the latched tap moves once');
  assert.equal(h.session.nativeCursorInput.key, null);
});
});

// --- tests/rop1-s05-r24-v01-shortcut-keyup-pan.test.js ---
await __suiteDescribe("rop1-s05-r24-v01-shortcut-keyup-pan", async () => {
// S05-V01 (round 24): every room shortcut's key-up releases the native key its
// key-down produced.
//
// Native (libroomofprey1.arm32):
// - GameFrame_KeyReleased 0x3cfe4 stores -9999 into _iKeyCode on both exit
//   paths (0x3d038..0x3d048 / 0x3d054..0x3d064) with no test of the key; the
//   Android UP carries only the toWipiKey result (classes.dex 0x3d634), never a
//   browser character, so the physical key that stored the slot selects it.
// - GameFrame_KeyProcess 0x3d784 then keeps the menu/minimap table at 0x3d7b8
//   unreachable for the cleared key, so nothing opens when the pan ends.
// Port: nativeKeyForRoomRelease must resolve Shift+8 ('*' on code Digit8), KeyI,
// KeyC and KeyT to the raw key their key-down stored (42 / -16 / 55 / -16).
// Round 2 (S05-V01 re-check): the port records the key-down's KeyboardEvent.code
// (and character) with the stored room key and matches the key-up by that code,
// like the Android keycode toWipiKey maps. A '*' typed as Shift+BracketRight on a
// German layout reports key '*' on DOWN and key '+' on UP after Shift is released
// first, but the same code BracketRight must still release native 42.

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);

/** Real map 7 room-idle host plus the real document key-up owner. */
function makeHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput']);
  h.c.movePlayerCursor = movePlayerCursor;
  const realReset = h.c.resetUseActor;
  const realCycle = h.c.cycleUseItem;
  const effects = { resets: 0, cycles: 0 };
  h.c.resetUseActor = (...args) => { effects.resets += 1; return realReset(...args); };
  h.c.cycleUseItem = (...args) => { effects.cycles += 1; return realCycle(...args); };
  h.c.saveGame = () => {};
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = ev => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...ev,
  });
  return { ...h, effects, keyup };
}

function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

function finishPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
}

const SHORTCUTS = [
  {
    name: 'minimap Shift+8',
    down: h => h.c.toggleMinimap({ keyboard: true }),
    downEv: { key: '*', code: 'Digit8' },
    upEv: { key: '*', code: 'Digit8' },
    raw: 42,
    opened: h => h.minimapOpen.value === true,
  },
  {
    name: 'minimap Shift+8 released as 8',
    down: h => h.c.toggleMinimap({ keyboard: true }),
    downEv: { key: '*', code: 'Digit8' },
    upEv: { key: '8', code: 'Digit8' },
    raw: 42,
    opened: h => h.minimapOpen.value === true,
  },
  {
    name: 'notebook KeyI',
    down: h => h.c.openNativeMenu(0, { keyboard: true }),
    downEv: { key: 'i', code: 'KeyI' },
    upEv: { key: 'i', code: 'KeyI' },
    raw: -16,
    opened: h => h.menu.isOpen(),
  },
  {
    name: 'notebook KeyC',
    down: h => h.c.openReferenceShortcut('chars', { keyboard: true }),
    downEv: { key: 'c', code: 'KeyC' },
    upEv: { key: 'c', code: 'KeyC' },
    raw: 55,
    opened: h => h.menu.isOpen(),
  },
  {
    name: 'notebook KeyT',
    down: h => h.c.openNativeMenu(0, { keyboard: true }),
    downEv: { key: 't', code: 'KeyT' },
    upEv: { key: 't', code: 'KeyT' },
    raw: -16,
    opened: h => h.menu.isOpen(),
  },
];

const CONTROLS = [
  { name: 'phone *', down: h => h.c.toggleMinimap({ keyboard: true }),
    ev: { key: '*', code: 'NumpadMultiply' }, raw: 42 },
  { name: 'quicksave 0', down: h => h.c.requestQuickSave({ keyboard: true }),
    ev: { key: '0', code: 'Digit0' }, raw: 48 },
  { name: 'cursor-reset 1', down: h => h.c.resetActorAction(),
    ev: { key: '1', code: 'Digit1' }, raw: 49 },
  { name: 'cycle-item 3', down: h => h.c.cycleItemAction(),
    ev: { key: '3', code: 'Digit3' }, raw: 51 },
  { name: 'chars 7', down: h => h.c.openReferenceShortcut('chars', { keyboard: true }),
    ev: { key: '7', code: 'Digit7' }, raw: 55 },
  { name: 'keywords 9', down: h => h.c.openReferenceShortcut('keywords', { keyboard: true }),
    ev: { key: '9', code: 'Digit9' }, raw: 57 },
  { name: 'notebook CLR', down: h => h.c.openNativeMenu(0, { keyboard: true }),
    ev: { key: 'Escape', code: 'Escape' }, raw: -16 },
];

function rawOf(h) {
  const key = h.session.nativeCursorInput?.key;
  if (!key) return null;
  if (Number.isInteger(key.nativeKey)) return key.nativeKey;
  return ({ reset: 49, cycle: 51, hash: 35, quicksave: 48 })[key.kind] ?? -5;
}

for (const c of SHORTCUTS) {
  test(`S05-V01 ${c.name} released after one gated Process clears its slot and opens nothing`, () => {
    const h = makeHost();
    armPan(h);
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    assert.equal(rawOf(h), c.raw, `${c.name} stores its native raw key`);
    h.step(); // GameFrame_KeyProcess returns at the camera gate, having seen it
    assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the pan is still in force');
    h.keyup(c.upEv);
    assert.equal(h.session.nativeCursorInput.key, null,
      'GameFrame_KeyReleased 0x3cfe4 clears the key the key-down stored');
    assert.equal(h.c.pendingNativeMenuOpen, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
    finishPan(h);
    assert.equal(c.opened(h), false, `the released ${c.name} key opens nothing after the pan`);
  });

  test(`S05-V01 ${c.name} tapped and released before the first gated Process opens nothing`, () => {
    const h = makeHost();
    armPan(h);
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    h.keyup(c.upEv);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up resolves to the held raw key and latches like ROP1-B90');
    finishPan(h);
    assert.equal(c.opened(h), false, `the released ${c.name} tap opens nothing after the pan`);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
}

for (const c of CONTROLS) {
  test(`S05-V01 ${c.name} key-up resolves to the held raw key outside a pan`, () => {
    const h = makeHost();
    assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
    assert.notEqual(c.down(h), false, `${c.name} takes the native key slot`);
    assert.equal(rawOf(h), c.raw);
    h.keyup(c.ev);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up matched the held native key');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

test('S05-V01 a held minimap key still opens when the pan ends', () => {
  const h = makeHost();
  armPan(h);
  h.c.toggleMinimap({ keyboard: true });
  finishPan(h);
  assert.equal(h.minimapOpen.value, true, 'a key still held at the pan end acts');
  assert.equal(h.session.nativeCursorInput.key, null);
});

// ---------------------------------------------------------------------------
// Round 2: the real document key-down stores the event's physical identity and
// the real key-up owner releases the held native key by that code.
const roomEventHelpers = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const keydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const keyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

/** Real map 7 host driven only through the production keydown/keyup owners. */
function makeEventHost() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  const { c } = h;
  let now = 1000;
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
    gameTouchClock: () => now,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    toggleSoundMuted: () => {},
    toggleFullscreen: () => {},
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
    runAction: (_label, action) => action(1),
    cycleUseItem,
    isPhoneKeyEvent,
    quickSaveHashKeyRoute,
    quickSaveKeyDecision,
  });
  roomEventHelpers.runInContext(c);
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  const keydownOwner = keydownScript.runInContext(c);
  const keyupOwner = keyupScript.runInContext(c);
  const down = (key, code, extra = {}) => keydownOwner({
    type: 'keydown', key, code, repeat: false, shiftKey: false,
    target: { tagName: 'BODY' }, activeElement: null, preventDefault() {}, ...extra,
  });
  const up = (key, code, extra = {}) => keyupOwner({
    type: 'keyup', key, code, repeat: false, shiftKey: false,
    target: { tagName: 'BODY' }, preventDefault() {}, ...extra,
  });
  return {
    ...h, c, down, up,
    step() { now += 55; return c.gameStep(c.request); },
    armPan() {
      h.session.moveCursorImmediate(250, 103, 'test');
      c.moveSessionCursor(1, 0, false, 54);
      this.step();
      assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
    },
  };
}

test('S05-V01 a "*" typed as Shift+BracketRight and released Shift-first opens nothing after the pan', () => {
  const h = makeEventHost();
  h.armPan();
  // German QWERTZ: Shift+BracketRight is '*' on DOWN; the stored key is 42.
  h.down('*', 'BracketRight', { shiftKey: true });
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 42);
  assert.equal(h.session.nativeCursorInput.key?.code, 'BracketRight');
  h.step(); // GameFrame_KeyProcess returns at the camera gate, having seen it
  // Shift comes up first, so the browser reports '+' for the same physical key.
  h.up('+', 'BracketRight');
  assert.equal(h.session.nativeCursorInput.key, null,
    'the matching physical code releases the held native 42');
  assert.equal(h.c.pendingNativeMenuOpen, null);
  finishPan(h);
  assert.equal(h.minimapOpen.value, false, 'the released German * key opens nothing after the pan');
});

test('S05-V01 the same Shift+BracketRight "*" held through the pan end opens the minimap', () => {
  const h = makeEventHost();
  h.armPan();
  h.down('*', 'BracketRight', { shiftKey: true });
  h.step();
  finishPan(h);
  assert.equal(h.minimapOpen.value, true, 'a key still held at the pan end acts');
  assert.equal(h.session.nativeCursorInput.key, null);
});

for (const c of [
  { name: 'notebook KeyI', key: 'i', code: 'KeyI', tab: 0 },
  { name: 'notebook KeyC', key: 'c', code: 'KeyC', tab: 1 },
  { name: 'notebook KeyT', key: 't', code: 'KeyT', tab: 0 },
]) {
  test(`S05-V01 ${c.name} held through the pan end opens its notebook tab`, () => {
    const h = makeEventHost();
    h.armPan();
    h.down(c.key, c.code);
    h.step();
    assert.equal(h.session.nativeCursorInput.key?.code, c.code, 'the key-down records its physical code');
    finishPan(h);
    assert.equal(h.menu.isOpen(), true, 'a key still held at the pan end opens the notebook');
    assert.equal(h.menu.snapshot().tab, c.tab, 'the same tab the key-down reserved');
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

for (const c of [
  { name: 'Shift+8', key: '*', code: 'Digit8', shiftKey: true },
  { name: 'KeyI', key: 'i', code: 'KeyI' },
  { name: 'KeyC', key: 'c', code: 'KeyC' },
  { name: 'KeyT', key: 't', code: 'KeyT' },
]) {
  test(`S05-V01 ${c.name} pressed and released outside a pan leaves no stuck key`, () => {
    const h = makeEventHost();
    assert.equal(h.session.snapshot().cursorCameraTarget, null, 'no camera pan');
    h.down(c.key, c.code, { shiftKey: c.shiftKey === true });
    assert.notEqual(h.session.nativeCursorInput.key, null, 'the key-down takes the slot');
    h.up(c.key, c.code);
    assert.equal(h.session.nativeCursorInput.pendingRelease, true,
      'the key-up matched the recorded physical code');
    h.step();
    assert.equal(h.session.nativeCursorInput.key, null, 'the next Process consumes the B90 latch');
    assert.equal(h.session.nativeCursorInput.pendingRelease, false);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
}

test('S05-V01 a key-up of another physical key never releases the held room key', () => {
  const h = makeEventHost();
  h.armPan();
  h.down('*', 'Digit8', { shiftKey: true });
  h.step();
  h.up('i', 'KeyI');
  assert.equal(h.session.nativeCursorInput.key?.nativeKey, 42,
    'an unrelated physical key-up leaves the stored room key alone');
  h.up('*', 'Digit8');
  assert.equal(h.session.nativeCursorInput.key, null, 'the matching Digit8 key-up releases it');
  finishPan(h);
  assert.equal(h.minimapOpen.value, false);
});
});

// --- tests/rop1-s05-r26-altchord-hash.test.js ---
await __suiteDescribe("rop1-s05-r26-altchord-hash", async () => {
/** S05-02 (round 26): '#' and '*' typed through AltGr/Option work like
 * the APK's KEYCODE_POUND/STAR; Cmd/Meta and Ctrl-only chords stay ignored.
 *
 * Native rule: MainActivity.toWipiKey (classes.dex code 0x3d634) maps
 * KEYCODE_POUND (18) -> 35 ('#') and KEYCODE_STAR (17) -> 42 ('*') by the
 * key code alone, and dispatchKeyEvent (0x3d574) reads only getKeyCode /
 * getAction / getRepeatCount (no getMetaState), so the character produced
 * through any layout chord is the phone #/* key. EventMgr_KeyPressed
 * 0x379ac..0x379c4 stores the skip latch only for native 35; MiniMap
 * takes native 42. The port keeps the modifier guard for real Ctrl/Meta
 * shortcuts and accepts '#'/'*' when Alt is set and Meta is clear (AltGr
 * reports Ctrl+Alt, macOS Option reports Alt). Pack 1 only.
 *
 * Fails at the base (alt chords map to null); passes with the fix.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const BODY = { tagName: 'BODY' };
const base = (overrides = {}) => ({
  ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
  shiftKey: false, target: BODY, activeElement: null,
  defaultPrevented: false, repeat: false, preventDefault() { this.defaultPrevented = true; },
  ...overrides,
});
const alt = { altKey: true };
const altGr = { ctrlKey: true, altKey: true };
const ctrlOnly = { ctrlKey: true };
const meta = { metaKey: true };
// keyActionFor runs inside a vm realm; deepStrictEqual would compare
// cross-realm prototypes, so normalize through JSON (same lesson as
// tests/rop1-s05-command-repeat).
const norm = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
const SKIP = { action: 'skip', allowRepeat: false };
const MINIMAP = { action: 'minimap', allowRepeat: false };

function keyActionForByExtraction() {
  const c = { document: { activeElement: null }, GAME_PACK: { id: 1 } };
  vm.createContext(c);
  vm.runInContext([
    fnSource('isEditableKeyTarget'),
    fnSource('keyActionFor'),
    fnSource('keyContextAllows'),
    fnSource('skipEntryAllows'),
  ].join('\n'), c);
  return c.keyActionFor;
}

describe('S05-02 keyActionFor accepts AltGr/Option # and *', () => {
  it('alt and altgr # map to skip; alt and altgr * map to minimap', () => {
    const f = keyActionForByExtraction();
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', ...alt }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', ...altGr }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', ...alt }))), MINIMAP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', ...altGr }))), MINIMAP);
  });
  it('plain shift chars still map (control)', () => {
    const f = keyActionForByExtraction();
    assert.deepEqual(norm(f(base({ key: '#', code: 'Digit3', shiftKey: true }))), SKIP);
    assert.deepEqual(norm(f(base({ key: '*', code: 'Digit8', shiftKey: true }))), MINIMAP);
  });
  it('ctrl-only, meta, composing and editing targets stay ignored', () => {
    const f = keyActionForByExtraction();
    assert.equal(f(base({ key: '#', code: 'Digit3', ...ctrlOnly })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', ...meta })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, metaKey: true })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, isComposing: true })), null);
    assert.equal(f(base({ key: '#', code: 'Digit3', altKey: true, target: { tagName: 'INPUT' } })), null);
    assert.equal(f(base({ key: '*', code: 'Digit8', ...ctrlOnly })), null);
    assert.equal(f(base({ key: '*', code: 'Digit8', ...meta })), null);
  });
  it('alt with any other key keeps the modifier guard', () => {
    const f = keyActionForByExtraction();
    assert.equal(f(base({ key: '7', code: 'Digit7', ...alt })), null);
    assert.equal(f(base({ key: '5', code: 'Digit5', ...alt })), null);
    assert.equal(f(base({ key: 'ArrowLeft', code: 'ArrowLeft', ...alt })), null);
    assert.equal(f(base({ key: 'Enter', code: 'Enter', ...alt })), null);
  });
});

function dialogueHost() {
  const map = (id, command) => ({
    id, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from(command).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }, { id: 8, text: 'YES' }, { id: 9, text: 'NO' }] },
  });
  const session = new GameSession({
    mapsJson: { maps: [map(106, [34, 7, 34, 8, 14, 4]), map(2, [14, 5])] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } },
    nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(106);
  const c = {
    document: { activeElement: null },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    catalogs,
    request: 1,
    gate: { isCurrent: token => token === 1 },
    sessionPopupSeq: 0,
    lastSnap: session.snapshot(),
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ noticeKind: null }) },
    minimapController: { isOpen: () => false, toggle() {} },
    menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false,
    quickSavePhase: () => null,
    ackQuickSave() {},
    quickSaveHashKeyRoute,
    quickSaveKeyDecision,
    isPhoneKeyEvent,
    frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent,
    isRoomIdle,
    transferDraft: null,
    paintOwner: { busy: () => false },
    pendingActions: [],
    runAction: (_label, action) => action(1),
    acquisitionIdentityOf,
    popupAckStillValid,
    dismissAcquisition,
    notify() {},
    lastPanelSig: null,
    syncChrome() {},
    requestMenuPaint() {},
    handleMenuEffect() {},
    unlockAudio() {},
    toggleSoundMuted() {},
    toggleFullscreen() {},
    pageIndex: 0,
    revealShown: 0,
    pagesCache: { key: '', pages: [] },
    tickDialogueReveal() {},
  };
  vm.createContext(c);
  vm.runInContext([
    fnSource('dismissPopupOfType'),
    fnSource('advanceInput'),
    fnSource('keyActionFor'),
    fnSource('isEditableKeyTarget'),
    fnSource('keyContextAllows'),
    fnSource('skipEntryAllows'),
  ].join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return {
    session,
    press(key, code, extra = {}) { keydown(base({ type: 'keydown', key, code, ...extra })); },
  };
}

const roomHelperScript = new vm.Script([
  'keyActionFor', 'isEditableKeyTarget', 'keyContextAllows',
  'moveSessionCursor', 'syncNativeCursorMovementMode',
  'openReferenceShortcut', 'escapeArming', 'toggleMinimap',
  'minimapToggleDecision', 'minimapModalPreventDefault', 'skipEntryAllows',
  'cycleItemAction', 'resetActorAction',
].map(name => fnSource(name)).join('\n'));
const roomKeydownScript = new vm.Script(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`);
const roomKeyupScript = new vm.Script(`(${listenerSource('keyup', 'releaseNativeRoomKey')})`);

function roomHost() {
  const h = makeS05Host({ w: 350, h: 206, pack: 1 });
  const { c } = h;
  let minimapOpen = false;
  const minimapToggles = [];
  Object.assign(c, {
    GAME_PACK: { id: 1 },
    catalogs,
    document: { activeElement: null },
    cursorHoldState: { dir: null, startTime: 0, lastTime: 0 },
    movePlayerCursor,
    menuAcquireQueue: [],
    shortMenuLeafFor,
    playtimeMs: 0,
    minimapController: {
      isOpen: () => minimapOpen,
      toggle: () => { minimapOpen = !minimapOpen; minimapToggles.push(minimapOpen); },
    },
    toggleSoundMuted() {},
    toggleFullscreen() {},
    nativeTitleReturnOwnsInput: () => false,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isOrdinaryPopupAckEvent: () => false,
    isNativeActivatableTarget: () => false,
    isEditingTarget: () => false,
    QUICK_SLOT: 0,
    saveToSlot() {},
    runAction: (_label, action) => action(1),
    isPhoneKeyEvent,
  });
  roomHelperScript.runInContext(c);
  const keydown = roomKeydownScript.runInContext(c);
  const keyup = roomKeyupScript.runInContext(c);
  return {
    ...h,
    c,
    minimapToggles,
    down(key, code, extra = {}) {
      keydown(base({ type: 'keydown', key, code, ...extra, shiftKey: false }));
    },
    up(key, code, extra = {}) {
      keyup(base({ type: 'keyup', key, code, ...extra, shiftKey: false }));
    },
    process(t = 1010) { c.processNativeCursorInput(); },
  };
}

describe('S05-02 alt chords drive the real owners', () => {
  it('dialogue: alt and altgr # set the native skip latch', () => {
    for (const extra of [alt, altGr]) {
      const h = dialogueHost();
      h.press('#', 'Digit3', extra);
      assert.equal(h.session.snapshot().skipping, true, JSON.stringify(extra));
    }
  });
  it('dialogue: ctrl-only and meta # stay ignored', () => {
    for (const extra of [ctrlOnly, meta]) {
      const h = dialogueHost();
      h.press('#', 'Digit3', extra);
      assert.equal(h.session.snapshot().skipping, false, JSON.stringify(extra));
    }
  });
  it('room: alt and altgr * queue the native minimap command', () => {
    for (const extra of [alt, altGr]) {
      const h = roomHost();
      h.down('*', 'Digit8', extra);
      assert.equal(h.c.pendingNativeMenuOpen?.kind, 'minimap', JSON.stringify(extra));
    }
  });
  it('room: ctrl-only * stays ignored', () => {
    const h = roomHost();
    h.down('*', 'Digit8', ctrlOnly);
    assert.equal(h.c.pendingNativeMenuOpen, null);
  });
});

describe('S05-02 raw hash routes keep Cmd/Meta and Ctrl-only guards', () => {
  it('quicksave: alt # acks a done notice, ctrl-only and meta stay null', () => {
    const hashBase = { key: '#', code: 'Digit3', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
    // S05-02 fix round 2: the alt chord is the pack-1 phone # key only with
    // pack1CodeKeys; the default non-pack-1 call keeps altKey -> null.
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, ctrlKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, metaKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...hashBase, altKey: true, isComposing: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    // Alt+NumpadSubtract (key '-') is not '#' and never acks via the chord.
    const subBase = { key: '-', code: 'NumpadSubtract', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
    assert.equal(quickSaveHashKeyRoute({ ...subBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
    assert.equal(quickSaveHashKeyRoute({ ...subBase }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  });
  it('popup ack (pack-1 flags): alt # acks, ctrl-only and meta stay false', () => {
    const hash = { key: '#', code: 'Digit3', target: null };
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, altKey: true }, true, true), true);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, ctrlKey: true, altKey: true }, true, true), true);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, ctrlKey: true }, true, true), false);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, metaKey: true }, true, true), false);
    assert.equal(isOrdinaryPopupAckEvent({ ...hash, altKey: true, isComposing: true }, true, true), false);
    // ArrowDown with alt keeps its own guard.
    assert.equal(isOrdinaryPopupAckEvent({ key: 'ArrowDown', code: 'ArrowDown', altKey: true }, true, true), false);
  });
});

// Extraction-safety pin (review round for S05-02): the S05-02 alt-chord gate
// read GAME_PACK.id directly, so slices extracted without GAME_PACK in scope
// (tests/rop1-s21-frame-input.test.js) threw ReferenceError. Native rule
// unchanged: toWipiKey 0x3d634 maps key code alone, dispatchKeyEvent 0x3d574
// never reads meta state, and the chord is pack-1-only -- so without the
// pack in scope the modifier guard must stay (alt chord -> null) while
// pack-independent mappings (Enter -> confirm, '#' -> skip, '#' -> ack)
// keep working.
function keyActionForWithoutPack() {
  const c = { document: { activeElement: null } };
  vm.createContext(c);
  vm.runInContext([
    fnSource('isEditableKeyTarget'),
    fnSource('keyActionFor'),
    fnSource('combineInstructionHashKeyRoute'),
  ].join('\n'), c);
  c.isNativeActivatableTarget = () => false;
  c.isEditingTarget = () => false;
  return c;
}

describe('S05-02 extracted slices without GAME_PACK must not throw', () => {
  it('keyActionFor Enter maps to confirm with no GAME_PACK in scope', () => {
    const c = keyActionForWithoutPack();
    assert.deepEqual(
      norm(c.keyActionFor(base({ key: 'Enter', code: 'Enter' }))),
      { action: 'confirm', allowRepeat: false });
  });
  it('keyActionFor plain # maps to skip, alt # keeps the modifier guard', () => {
    const c = keyActionForWithoutPack();
    assert.deepEqual(norm(c.keyActionFor(base({ key: '#', code: 'Digit3' }))), SKIP);
    assert.equal(c.keyActionFor(base({ key: '#', code: 'Digit3', ...alt })), null);
    assert.equal(
      c.keyActionFor(base({ key: '-', code: 'NumpadSubtract' })), null);
  });
  it('combineInstructionHashKeyRoute acks plain # with no GAME_PACK in scope', () => {
    const c = keyActionForWithoutPack();
    const ev = { key: '#', code: 'Digit3', target: BODY };
    assert.equal(c.combineInstructionHashKeyRoute(ev, { noticeKind: 'combine-instruction' }), 'ack');
    assert.equal(
      c.combineInstructionHashKeyRoute(
        { key: '-', code: 'NumpadSubtract', target: BODY },
        { noticeKind: 'combine-instruction' }), null);
  });
});
});

// --- tests/rop1-s05-r35-touch-blur-camera.test.js ---
await __suiteDescribe("rop1-s05-r35-touch-blur-camera", async () => {
// S05-01 (round 35): a visible window blur during a touch-triggered camera pan
// must not drop the queued touch key (world-tap OK or HUD softkey).
//
// Native (libroomofprey1.arm32 + classes.dex):
// - GameFrame_checkTouchPoint 0x3c700 stores touch keys via nBASE_KeyPressed:
//   -5 at 0x3c864 (world-tap OK after Cursor_forTouchMoveY/X accept), -16 at
//   0x3c90c and 48/49/51/55/57/42 for HUD softkeys, directly into _iKeyCode.
// - GameFrame_KeyProcess 0x3d784 first reads the key at 0x3d7a0 (ldr r2, [r6])
//   to compare it against the -9999 sentinel (mvn r3, #0x2700; sub r3, #0xe;
//   cmp r2, r3; beq 0x3d954 returns when no key is stored). The camera gate is
//   next: bl getCameraState (0x3d7ac), cmp r0, #0, bne 0x3d954 (0x3d7ac..
//   0x3d7b4). The taken branch jumps straight to the pop-return with no store,
//   so a stored touch key waits across pan ticks, unmodified, and runs when
//   the pan ends (EventMgr_OnEventMsgOkKey / GMenuFrame_OnMsgGameMenu).
// - MainActivity.onWindowFocusChanged (classes.dex 0x3dacc) sends no key
//   event on focus loss; only InputDispatcher's ACTION_UP|FLAG_CANCELED for
//   physically held hardware keys becomes guest event 3 via
//   MainActivity.dispatchKeyEvent (0x3d574) -> GameFrame_KeyReleased 0x3cfe4.
// Port: releasePack1KeysOnVisibleBlur (src/app.js) must synthesize a release
// for a key only when a physically held keyboard key produced it. A
// touch-synthesized key carries no physical code/keyChar, so it and its
// pendingNativeMenuOpen / pendingNativeQuickSave reservation survive the
// blur and run after the pan, exactly like the APK.

const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const manifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);
const map0 = mapsJson.maps.find(m => m.id === 0);
const dimsById = new Map(manifest.images.map(i => [i.id, i]));
const map0Dims = Object.fromEntries(manifest.records.flatMap(r => {
  const match = /^mt\/_IMG_M_(\d+)$/.exec(r.name);
  const image = dimsById.get(r.imageIds?.[0]);
  return match && image ? [[Number(match[1]), { w: image.width, h: image.height }]] : [];
}));

/** Real map 7 room-idle host with the real visible-blur host function. */
function makeMap7Host() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor',
    'requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'quickSaveOwnsInput',
    'releasePack1KeysOnVisibleBlur']);
  h.c.movePlayerCursor = movePlayerCursor;
  const frame = createBusyFrame({ ready: () => h.c.screen !== 'loading' && !h.c.halt });
  h.c.pack1FrameDelivery = frame;
  h.c.document = { hidden: false };
  h.c.appHidden = false;
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return { ...h, frame };
}

/** Real shipped map 0 host drained to room idle, with the production touch
 * queue (queueNativeWorldPoint + consumeNativeWorldPoint) loaded. */
function makeMap0Host() {
  const h = makeS05Host({ map: map0, imageDimensions: map0Dims, hud: true });
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions: map0Dims });
  session.loadMap(0);
  h.session = session;
  Object.assign(h.c, { session, maps: session.mapsById, canSaveAt, hitTestHudBottom,
    viewportGeometry, inspectAt, appHidden: false,
    document: { hidden: false }, timerRemainingMs: () => 10000, requestQuickSavePaint: () => {} });
  loadFunctions(h.c, ['consumeNativeWorldPoint', 'releasePack1KeysOnVisibleBlur', 'keyActionFor',
    'isEditableKeyTarget', 'quickSaveOwnsInput']);
  h.c.pack1FrameDelivery = createBusyFrame({ ready: () => true });
  for (let i = 0; i < 1500 && !isRoomIdle(session.snapshot()); i++) {
    const { wait } = session.snapshot();
    if (wait === 'dialogue') session.advanceDialogue();
    else if (wait === 'popup') session.dismissPopup();
    else if (wait === 'select') session.respondSelect(1);
    else {
      if (wait === 'animation' || wait === 'title') session.didRender();
      session.tick();
    }
  }
  assert.ok(isRoomIdle(h.session.snapshot()), JSON.stringify(h.session.snapshot().wait));
  assert.equal(h.session.snapshot().mapId, 0);
  session.touchMoveTo(40, 73);
  for (let i = 0; i < 20 && session.cursorCameraTarget !== null; i++) session.tick();
  assert.equal(h.session.snapshot().camera.x, 0);
  return h;
}

function tap(h, x, y) {
  assert.ok(h.c.queueNativeWorldPoint({ x, y }));
  h.c.consumeNativeWorldPoint();
}

function visibleBlur(h) {
  h.c.releasePack1KeysOnVisibleBlur({ type: 'blur' });
}

function drainPan(h) {
  let ticks = 0;
  while (h.session.snapshot().cursorCameraTarget !== null) {
    assert.ok(++ticks < 100, 'the camera pan finishes');
    h.step();
  }
  h.step(); // first Process that can accept a still-held key
  return ticks;
}

function completePaint(h) {
  for (let n = 0; n < 12 && h.session.nativeCursorInput.confirmation; n++) {
    const snap = h.session.snapshot();
    const plan = describeCursor(snap, { layout: resolveSceneLayout(map0, snap), spriteDefs: h.c.sprites });
    const receipt = h.c.nativeCursorPaintReceipt({ map: { cursor: plan } }, true);
    h.c.finishNativeCursorPaint(receipt, h.c.request);
  }
}

/** Walk the cursor into the right dead zone: the real VM arms a camera pan. */
function armPan(h) {
  h.session.moveCursorImmediate(250, 103, 'test');
  h.c.moveSessionCursor(1, 0, false, 54);
  h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null, 'the camera pan is armed');
}

function finishPan(h) {
  drainPan(h);
}

test('S05-01 map 0 world-tap OK (210,170) survives the blur and dispatches event 11 after the 0->35 pan', () => {
  const h = makeMap0Host();
  const seen = [];
  const inspect = h.session.inspect.bind(h.session);
  h.session.inspect = id => { seen.push(id); return inspect(id); };
  tap(h, 210, 170);
  const target = h.session.snapshot().cursorCameraTarget;
  assert.equal(target.x, 35, 'the world tap arms the camera pan 0->35');
  assert.equal(h.session.snapshot().camera.x, 0);
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the touch OK latches no synthetic release');
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok',
    'the touch OK stays queued across the blur');
  assert.deepEqual(seen, [], 'nothing dispatched yet');
  drainPan(h);
  assert.ok(h.session.nativeCursorInput.confirmation,
    'the touch OK starts its motion when the pan ends');
  completePaint(h);
  assert.deepEqual(seen, [11], 'event 11 runs after the pan');
});

test('S05-01 HUD MENU tap (215,390) during a pan survives the blur and opens the notebook', () => {
  const h = makeMap0Host();
  h.session.touchMoveTo(210, 73, { axis: 'x' });
  drainPan(h);
  assert.equal(h.session.snapshot().camera.x, 35);
  h.session.touchMoveTo(50, 73, { axis: 'x' });
  assert.equal(h.session.snapshot().cursorCameraTarget.x, 0, 'the reverse pan is armed');
  tap(h, 215, 390);
  assert.equal(h.session.nativeCursorInput?.key?.nativeKey, -16, 'the HUD MENU key is stored');
  const token = h.c.pendingNativeMenuOpen;
  assert.ok(token, 'the menu reservation is pending');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the touch menu latches no synthetic release');
  assert.equal(h.session.nativeCursorInput?.key?.nativeKey, -16,
    'the touch menu stays queued across the blur');
  assert.equal(h.c.pendingNativeMenuOpen, token,
    'the menu reservation survives the blur');
  drainPan(h);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  assert.equal(h.menu.isOpen(), true, 'the notebook opens when the pan ends');
});

test('S05-01 a held keyboard key on blur is still released during the camera pan', () => {
  const h = makeMap7Host();
  armPan(h);
  // Physically held keyboard OK: the key-down carries its physical code, so
  // the focus-loss ACTION_UP|FLAG_CANCELED must still cancel it.
  h.c.advanceInput(-5, { code: 'Enter', key: 'Enter' });
  assert.equal(h.session.nativeCursorInput?.key?.kind, 'ok');
  assert.equal(h.session.nativeCursorInput?.key?.code, 'Enter');
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'the held keyboard OK latches its cancelled release');
  finishPan(h);
  assert.equal(h.menu.isOpen(), false, 'no notebook opens');
  assert.equal(h.session.nativeCursorInput.confirmation, null,
    'the cancelled keyboard OK never starts its motion');
  assert.equal(h.session.nativeCursorInput.key, null);
});

test('S05-01 a held keyboard direction on blur is still released', () => {
  const h = makeMap7Host();
  h.c.moveSessionCursor(1, 0, false, null);
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, -4);
  assert.equal(h.session.nativeCursorInput.keySeenByProcess, false);
  visibleBlur(h);
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'the unseen idle direction latches its release');
  const xBefore = h.session.snapshot().cursor.x;
  h.step();
  assert.equal(h.session.snapshot().cursor.x, xBefore + 6, 'the latched tap steps once');
  assert.equal(h.session.nativeCursorInput.directionKeys.currentRawKey, null);
});
});

// --- tests/rop1-s05-r8-key-slot.test.js ---
await __suiteDescribe("rop1-s05-r8-key-slot", async () => {
// GameFrame_KeyPressed 0x3dc44 stores at 0x3dc8c only when _iKeyCode is -9999
// (0x3dc70 ldr, 0x3dc74 cmp, 0x3dc78 beq). GameFrame_KeyReleased 0x3cfe4
// writes -9999 at 0x3d048 and 0x3d064 with no compare against the released key.
// Approved ROP1-B88 (S05-01): the port replaces a different key-down and
// clears the slot only when the released code is the one held.

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode', 'requestQuickSave']);
  Object.assign(h.c, { movePlayerCursor, canSaveAt: () => ({ ok: true }),
    quickSaveState: null, quickSaveGen: 0 });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...event,
  });
  return { ...h, keyup };
}

test('ROP1-B88 a later direction replaces the held slot and only its keyup ends the hold', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false);
  assert.equal(h.session.nativeCursorInput.key.dx, 1);
  h.c.moveSessionCursor(0, -1, false, -1);
  const key = h.session.nativeCursorInput.key;
  assert.equal(key.nativeKey, -1);
  assert.equal(key.dy, -1);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, -1);
  h.keyup({ key: 'Enter', code: 'Enter' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: 'i', code: 'KeyI' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: '8', code: 'Digit8' });
  assert.equal(h.session.nativeCursorInput.key, key);
  h.keyup({ key: 'ArrowUp', code: 'ArrowUp' });
  // Approved ROP1-B90 (S05-12): the unprocessed press stays latched; the next
  // Process performs it and ends the hold.
  assert.equal(h.session.nativeCursorInput.key, key);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
});

test('ROP1-B88 the same raw key does not restart the held slot', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  const key = h.session.nativeCursorInput.key;
  const down = h.session.nativeDirectionKeys.currentDownTime;
  h.c.moveSessionCursor(1, 0, false, -4);
  assert.equal(h.session.nativeCursorInput.key, key);
  assert.equal(h.session.nativeDirectionKeys.currentDownTime, down);
});

test('ROP1-B88 menu and confirm replace a held direction and drop the displaced reservation', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  assert.equal(h.session.nativeCursorInput.key.kind, 'menu');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  h.c.advanceInput(53);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 53);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  h.c.moveSessionCursor(-1, 0, false, -3);
  assert.equal(h.session.nativeCursorInput.key.kind, 'direction');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -3);
  assert.equal(h.c.pendingNativeMenuOpen, null);
});

// GameFrame_checkTouchPoint 0x3c938..0x3c948 emits 0x30 ('0') into
// GameFrame_KeyPressed 0x3dc44 just like the other HUD icons (0x3c8c0..0x3c960).
test('ROP1-B88 HUD quick-save replaces a pending menu or held direction like keyboard 0', async () => {
  const h = host();
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1);
  await h.c.requestQuickSave({ keyboard: false });
  assert.equal(h.session.nativeCursorInput.key.kind, 'quicksave');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
  assert.equal(h.c.pendingNativeMenuOpen, null);
  const first = h.c.pendingNativeQuickSave;
  assert.equal(first.keyboard, false);
  await h.c.requestQuickSave({ keyboard: false });
  assert.equal(h.c.pendingNativeQuickSave, first, 'duplicate HUD 0 keeps the existing reservation');
});
});

// --- tests/rop1-s05-r8-press-release-latch.test.js ---
await __suiteDescribe("rop1-s05-r8-press-release-latch", async () => {
// GameFrame_KeyPressed 0x3dc44 stores at 0x3dc8c; GameFrame_KeyReleased 0x3cfe4
// writes -9999 at 0x3d038..0x3d048/0x3d054..0x3d064 without asking whether
// KeyProcess 0x3d784 ever saw the press, so a press+release delivered between
// two Process ticks does nothing.
// Approved ROP1-B90 (S05-12): the port latches that unprocessed press and ends
// the hold in the Process that consumes it (Cursor_MoveAndCheck 0x3162c).

function host() {
  const h = makeS05Host();
  h.c.GAME_PACK = { id: 1 };
  loadFunctions(h.c, ['isEditableKeyTarget', 'keyActionFor', 'moveSessionCursor',
    'syncNativeCursorMovementMode']);
  Object.assign(h.c, { movePlayerCursor });
  const keyupOwner = vm.runInContext(listenerSource('keyup', 'releaseNativeRoomKey'), h.c);
  const keyup = event => keyupOwner({
    type: 'keyup', target: { tagName: 'BODY' }, repeat: false, preventDefault() {}, ...event,
  });
  return { ...h, keyup };
}

test('ROP1-B90 a direction released before Process still moves once, then the hold ends', () => {
  const h = host();
  const before = h.session.snapshot().cursor;
  h.c.moveSessionCursor(1, 0, false, -4);
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -4, 'the unprocessed press stays latched');
  h.c.processNativeCursorInput();
  const after = h.session.snapshot().cursor;
  assert.equal(after.x, before.x + 6, 'Cursor_MoveAndCheck 0x3162c runs once for the latched press');
  assert.equal(after.y, before.y);
  assert.equal(h.session.nativeCursorInput.key, null, 'the Process end releases the latched key');
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, before.x + 6, 'no second move');
});

test('ROP1-B90 a notebook key released before Process still opens on the next Process', () => {
  const h = host();
  assert.equal(h.c.openNativeMenu(1, { keyboard: true }), true);
  h.keyup({ key: '7', code: 'Digit7' });
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 55, 'the unprocessed menu key stays latched');
  assert.equal(h.c.pendingNativeMenuOpen.tab, 1, 'the reservation survives the key-up');
  h.step();
  assert.equal(h.c.nativeMenu.isOpen(), true);
  assert.equal(h.session.nativeCursorInput.key, null);
});

test('ROP1-B90 a held direction still stops on its key-up after Process consumed it', () => {
  const h = host();
  h.c.moveSessionCursor(1, 0, false, -4);
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.key.nativeKey, -4, 'a processed direction stays held');
  const held = h.session.snapshot().cursor.x;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.key, null, 'KeyReleased clears a processed key immediately');
  assert.equal(h.session.nativeDirectionKeys.currentRawKey, null);
  h.c.processNativeCursorInput();
  assert.equal(h.session.snapshot().cursor.x, held);
});

// S15-03: GameFrame_KeyProcess 0x3d7ac..0x3d7b4 returns while getCameraState()
// 0x4e60c != 0, so a Process HAS seen the direction key; GameFrame_KeyReleased
// 0x3d038..0x3d048/0x3d054..0x3d064 then stores -9999, and the tap never moves.
test('S15-03 a short direction tap released after a camera-gated Process is dropped', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  now = 1055; h.step();
  now = 1110; h.step();
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null);

  now = 1150;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'KeyReleased clears a key the camera-gated Process has seen');
  assert.equal(h.session.nativeCursorInput.key, null);

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 60;
    h.step();
  }
  assert.equal(h.session.snapshot().cursor.x, before.x, 'no cursor move while camera glides');

  now += 60;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'the dropped tap never steps after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.movement, null);
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.c.maps.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  assert.deepEqual(plan.parts.map(({ image, x, y }) => ({ image, x, y })), EXAMINE_HOVER_PARTS);
});

test('S15-03 a >500ms direction hold released after a camera-gated Process is dropped', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  for (let i = 0; i < 10; i++) {
    now += 55;
    h.step();
  }
  assert.notEqual(h.session.snapshot().cursorCameraTarget, null);

  now = 1600; // 600ms held before key-up
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, false,
    'the gated Process already saw the key, so KeyReleased drops it');
  assert.equal(h.session.nativeCursorInput.key, null);

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 55;
    h.step();
  }
  now += 55;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'no fast step after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.movement, null, 'no motion 2 is left behind');
  assert.equal(h.session.nativeCursorInput.beforeFootMovement, null);
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.c.maps.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  assert.deepEqual(plan.parts.map(({ image, x, y }) => ({ image, x, y })), EXAMINE_HOVER_PARTS);
});

// S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
// a direction released before any Process saw it is already gone when the
// first camera-gated Process 0x3d7ac..0x3d7b4 runs; the B90 latch cannot
// survive the pan.
test('S05-01 a direction tap released before any camera-gated Process is dropped by the pan', () => {
  const h = host();
  let now = 1000;
  h.c.Date = { now: () => now };
  h.c.gameTouchClock = () => now;
  assert.notEqual(h.reserve(), null);
  const before = h.session.snapshot().cursor;

  h.c.moveSessionCursor(1, 0, false, -4);
  now = 1055;
  h.keyup({ key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(h.session.nativeCursorInput.pendingRelease, true,
    'no Process has seen this press, so ROP1-B90 latches it for the next Process');

  while (h.session.snapshot().cursorCameraTarget != null) {
    now += 60;
    h.step();
  }
  now += 60;
  h.step();
  const snap = h.session.snapshot();
  assert.equal(snap.cursor.x, before.x, 'the dropped tap never moves after the pan');
  assert.equal(h.session.nativeCursorInput.key, null);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false);
});
});

// --- tests/rop1-s05-r8-touch-window.test.js ---
await __suiteDescribe("rop1-s05-r8-touch-window", async () => {
// GameFrame_checkTouchPoint 0x3c700: 0x3c844 bl Cursor_forTouchMoveY 0x3109c,
// then 0x3c854 bl Cursor_forTouchMoveX 0x31b3c, and only then KeyPressed(-5).
// Cursor_forTouchMoveY 0x310d0/0x310e8 and Cursor_forTouchMoveX 0x31b70/0x31b88
// accept Show <= point <= Show+size (bgt reject).
// Approved ROP1-B89 (S05-06): the port tests both axes before either move.

function host() {
  const h = makeS05Host({ w: 176, h: 206 });
  Object.assign(h.c, { hitTestHudBottom, viewportGeometry, dispatchHudAction() {} });
  loadFunctions(h.c, ['consumeNativeWorldPoint']);
  const snap = h.session.snapshot();
  const geometry = viewportGeometry(176, 206, snap.camera.x, snap.camera.y);
  return { ...h, geometry, before: { x: snap.cursor.x, y: snap.cursor.y } };
}

function tap(h, x, y) {
  h.c.currentNativeCursorOwner(true).input.queuePoint({ x, y });
  h.c.consumeNativeWorldPoint();
}

test('ROP1-B89 a side-margin tap does not move Y and does not queue OK', () => {
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  const showX = originX + camX;
  const showY = originY + camY;
  tap(h, showX - 1, showY + 20);
  assert.deepEqual({ x: h.session.snapshot().cursor.x, y: h.session.snapshot().cursor.y }, h.before);
  assert.equal(h.session.nativeCursorInput.key, null);
  const h2 = host();
  const g2 = h2.geometry;
  tap(h2, g2.originX + g2.camX + 10, g2.originY + g2.camY - 1);
  assert.deepEqual({ x: h2.session.snapshot().cursor.x, y: h2.session.snapshot().cursor.y }, h2.before);
  assert.equal(h2.session.nativeCursorInput.key, null);
});

test('ROP1-B89 a tap inside both axes still moves Y then X and queues OK', () => {
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  tap(h, originX + camX + 10, originY + camY + 20);
  const cursor = h.session.snapshot().cursor;
  assert.equal(cursor.x, camX + 10);
  assert.equal(cursor.y, camY + 20);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
});

test("ROP1-B93 the one-pixel row and column past the picture are rejected", () => {
  // Cursor_forTouchMoveY 0x310e8 / Cursor_forTouchMoveX 0x31b88 compare with
  // bgt, so the APK also accepts Show+size; the picture covers Show..Show+size-1.
  // Approved ROP1-B93 (S05-17): the port uses the exclusive upper bound.
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  tap(h, originX + camX + 10, originY + camY + 206);
  assert.deepEqual({ x: h.session.snapshot().cursor.x, y: h.session.snapshot().cursor.y }, h.before);
  assert.equal(h.session.nativeCursorInput.key, null);
  const h2 = host();
  const g2 = h2.geometry;
  tap(h2, g2.originX + g2.camX + 176, g2.originY + g2.camY + 20);
  assert.deepEqual({ x: h2.session.snapshot().cursor.x, y: h2.session.snapshot().cursor.y }, h2.before);
  assert.equal(h2.session.nativeCursorInput.key, null);
  // The last picture pixel is still accepted on both axes.
  const h3 = host();
  const g3 = h3.geometry;
  tap(h3, g3.originX + g3.camX + 175, g3.originY + g3.camY + 205);
  assert.equal(h3.session.nativeCursorInput.key.kind, "ok");
});
});

// --- tests/rop1-s06-02-dialogue-mirror.test.js ---
await __suiteDescribe("rop1-s06-02-dialogue-mirror", async () => {
// S06-02 (r36 S06 part b): the pack-1 #dialogue-live mirror carries the
// page's own characters. Native rule: EventMgr_drawText 0x370fc calls
// HF_DrawTextAnchorH3 0x47b1c, which draws the raw script bytes; icon
// codes draw c/RPT1 pictures at 0x48480 with no added characters, and a
// soft wrap adds no space. So in pack 1 an icon contributes no word, a
// soft wrap joins with no space, and only a literal ';' hard break
// becomes one space. Packs 2-6 keep the port word '［그림］' and the
// ' ' join. This test executes the ACTUAL production laidOutPageText
// and slicePageForReveal extracted from src/app.js over the REAL
// layoutText from src/render/text.js (never re-typed), on shipped
// map 0 text 36 (an icon page) and a soft-wrapped synthetic page.

const ROOT = path.resolve(__TESTS_DIR, '..');

function productionMirror() {
  const src = [fnSource('laidOutPageText'), fnSource('slicePageForReveal')]
    .map((s) => s.replace(/^export\s+/, ''))
    .join('\n');
  const ctx = vm.createContext({});
  vm.runInContext(src, ctx);
  return ctx;
}

test('S06-02 pack-1 icon page 0:36 mirrors source with no icon word and no soft-wrap spaces; pack 2 keeps the port text', async () => {
  const mods = await loadRoomModules(ROOT);
  const raw036 = mods.mapsJson.maps.find((m) => m.id === 0).strings.entries[36].text;
  const laid = layoutText(raw036, { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const ctx = productionMirror();
  assert.ok(laid.pages.length >= 2, '0:36 paginates (icon lands on a later page)');
  // Page 1 carries the 'b' icon (c/RPT1[1]) and soft wraps.
  const page = laid.pages[1];
  const flat = page.lines.flatMap((l) => l.items);
  assert.ok(flat.some((it) => it.kind === 'icon'), '0:36 page 1 really has an icon');
  const pack1 = ctx.laidOutPageText(page, 1);
  const pack2 = ctx.laidOutPageText(page, 2);
  assert.ok(!pack1.includes('［그림］'), `pack1 has no icon word: ${pack1}`);
  assert.ok(pack2.includes('［그림］'), 'pack2 keeps the port icon word');
  // Soft wrap with no added space: line texts concatenated (all soft here
  // except the final hard break) equal pack1. In particular the wrap must
  // not split words: the pack1 line join equals the glyph concatenation.
  const lineTexts = page.lines.map((l) => l.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join(''));
  const softConcat = lineTexts.join('');
  // The last line ends with '.' + hard break is on the same line; every
  // inter-line break on this page except before the last line is soft, and
  // the last line is the page tail, so pack1 equals the soft concat when
  // no hard break falls inside the page. Handle the general hard case by
  // recomputing from the hardBreak flags independently of the production
  // join: this still pins that soft wraps add nothing.
  let expected = lineTexts[0];
  for (let i = 1; i < lineTexts.length; i += 1) {
    expected += (page.lines[i - 1].hardBreak === true ? ' ' : '') + lineTexts[i];
  }
  void softConcat;
  assert.equal(pack1, expected, 'pack1 soft wraps add no space; hard breaks are one space');
  assert.ok(pack2.length > pack1.length, 'pack2 drawn with icon words and extra spaces is longer');
  // Void unused vars for lint (softConcat intentional empty-line marker).
  assert.ok(typeof raw036 === 'string' && raw036.length > 0);
});

test('S06-02 pack-1 soft-wrapped synthetic page mirrors the source exactly; pack 2 splits it', () => {
  const ctx = productionMirror();
  // Korean-only raw with no ';', no color markers and no icon letters:
  // every wrap is soft, so the pack-1 mirror per page concatenates to the
  // source exactly. At the base the ' ' join inserts spaces at wraps.
  const raw = '가나다라마바사아자차카타파하';
  const laid = layoutText(raw, { width: 30, maxLines: 3, packId: 1, mode: 0 });
  assert.ok(laid.pages.length >= 2, 'synthetic raw wraps (non-vacuous soft wraps)');
  const joinedPack1 = laid.pages.map((p) => ctx.laidOutPageText(p, 1)).join('');
  const joinedPack2 = laid.pages.map((p, i) => (i === 0 ? ctx.laidOutPageText(p, 2) : ctx.laidOutPageText(p, 2))).join('');
  assert.equal(joinedPack1, raw, 'pack1 soft wraps add no spaces: pages mirror the source');
  assert.notEqual(joinedPack2, raw, 'pack2 inserts spaces at soft wraps');
  assert.ok(joinedPack2.includes(' '), 'pack2 soft join is a space');
});

test('S06-02 pack-1 hard breaks become one space; reveal slicing stays; pack 2 keeps soft spaces', () => {
  const ctx = productionMirror();
  // ';' hard break between two lines on one wide page: one space in both,
  // but icons differ. Use glyph-only raw so the hard rule is isolated.
  const laidHard = layoutText('AAA;BBB', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const hardPage = laidHard.pages[0];
  assert.equal(ctx.laidOutPageText(hardPage, 1), 'AAA BBB', 'pack1 hard break is one space');
  assert.equal(ctx.laidOutPageText(hardPage, 2), 'AAA BBB', 'pack2 hard break is also one space here');
  // Icon hard page: pack1 drops the icon word, pack2 keeps it.
  const laidIcon = layoutText('가나 b 다라', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const iconPage = laidIcon.pages[0];
  assert.ok(iconPage.lines.flatMap((l) => l.items).some((it) => it.kind === 'icon'), 'icon page really has an icon');
  assert.ok(!ctx.laidOutPageText(iconPage, 1).includes('［그림］'), 'pack1 icon contributes no word');
  assert.ok(!ctx.laidOutPageText(iconPage, 1).includes('b'), 'pack1 icon letter is not text');
  assert.ok(ctx.laidOutPageText(iconPage, 2).includes('［그림］'), 'pack2 icon word kept');
  // Reveal slicing: a partial prefix still mirrors only the revealed
  // glyphs, with no added soft space before the unrevealed tail.
  const laidSoft = layoutText('가나다라마바사아자차카타파하', { width: 30, maxLines: 3, packId: 1, mode: 0 });
  const softPage = laidSoft.pages[0];
  const sliced = ctx.slicePageForReveal(softPage, 3);
  assert.equal(ctx.laidOutPageText(sliced, 1), '가나다', 'reveal prefix mirrors source prefix');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(softPage, 3), 2), '가나 다 ', 'pack2 keeps the soft space in the same prefix');
});

test('S06-02 pack-1 keeps a source space at a soft wrap (map 0 text 10) and fullscreen text 36 literally', async () => {
  // Native rule: EventMgr_drawTextFrame 0x36dbc -> HF_DrawTextAnchorH3
  // 0x47b1c with a bounded raw range. The 0x20 branch at 0x47df8..0x47e00
  // consumes a literal source space at a line start without ink, the
  // width wrap at 0x47e14 -> 0x48318 inserts no character, and a-i draw
  // pictures at 0x484ac. The mirror keeps each revealed source space,
  // omits icons/controls, and maps each revealed ';' to one space.
  // Map 0 text 10 is opened by native function 7 opcode 35; its soft
  // wrap sits between source offsets 21 and 23, consuming the ASCII
  // space at offset 22. Map 0 text 36 is an icon fullscreen page
  // (mode 1) and must be laid out in its real fullscreen geometry.
  const readAsset = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'));
  const font = createBitmapFont(readAsset('font'));
  const maps = readAsset('maps').maps;
  const manifest = readAsset('manifest');
  const rpt = manifest.records.find((r) => r.name === 'c/RPT1');
  const iconAdvances = exactIconAdvances(rpt.imageIds.slice(0, 9)
    .map((id) => manifest.images.find((im) => im.id === id).width));
  const ctx = productionMirror();
  const layoutReal = (raw, mode, opts = {}) => {
    const { wrapWidth: width, maxLines, lineHeight } = dialogueLayout({ dialogue: { mode, profileId: 255 } }, false);
    return layoutText(raw, { font, width, maxLines, lineHeight, packId: 1, mode, iconAdvance: iconAdvances, ...opts });
  };
  const map0 = maps.find((m) => m.id === 0);
  const text10 = map0.strings.entries.find((e) => e.id === 10).text;
  const laid10 = layoutReal(text10, 0, { mapId: 0, textId: 10 });
  const page10 = laid10.pages[0];
  assert.ok(page10.lines.length >= 2, 'text 10 really soft-wraps');
  const left = page10.lines[0].items.at(-1);
  const right = page10.lines[1]?.items[0];
  assert.equal(laid10.sourceText.slice(left.rawIndex + 1, right.rawIndex), ' ', 'the shipped break consumes one source space');
  assert.equal(ctx.laidOutPageText(page10, 1), '어이, 생각해보니 우리 일행 중에 흥신소 아저씨가 있잖아? 그 사람에게 맡기자고.', 'pack1 keeps 흥신소 아저씨가 with its space');
  const text36 = map0.strings.entries.find((e) => e.id === 36).text;
  const laid36 = layoutReal(text36, 1, { mapId: 0, textId: 36 });
  assert.equal(laid36.pages.length, 1, 'fullscreen text 36 fits one page');
  assert.equal(
    ctx.laidOutPageText(laid36.pages[0], 1),
    '[SYSTEM : 인물 파일]  등장인물의 프로필이 등록 및 갱신된다. 단축아이콘으로 메뉴를 연 뒤 두 번째 [인물 파일] 항목으로 들어가서 확인할 수 있다. 단축아이콘  -위 내용은 키워드로 다시 확인할 수 있습니다.',
    'fullscreen text 36 literal mirror',
  );
});

test('S06-02 pack-1 partial reveal maps a hard break only when revealed', () => {
  // 'AAA;BBB' at reveal offset 1 must be 'A', not 'A ', and birth is ''.
  const ctx = productionMirror();
  const laid = layoutText('AAA;BBB', { width: 218, maxLines: 3, packId: 1, mode: 0 });
  const page = laid.pages[0];
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 0), 1), '');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 1), 1), 'A');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 2), 1), 'AA');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 3), 1), 'AAA');
  assert.equal(ctx.laidOutPageText(ctx.slicePageForReveal(page, 4), 1), 'AAA B');
  assert.equal(ctx.laidOutPageText(page, 1), 'AAA BBB');
});
});

// --- tests/rop1-s06-acquire-combine-status.test.js ---
await __suiteDescribe("rop1-s06-acquire-combine-status", async () => {
/**
 * S06-V03/S11-R30-01 (pack-1 status-line sweep): dismissing an acquisition
 * popup and a combine/disassembly success write no port-only sentence
 * into the aria-live #status line in pack 1; packs 2-6 keep theirs.
 *
 * Native (EventMgr_KeyPressed 0x378fc -> EventMgr_closeEvtPopup 0x354dc,
 * a 44-byte leaf with three byte stores; processItemMerge 0x4b4b0 ->
 * ItemMenu_setNotifyItem -> EventMgr_setEvtPopup; processItemDisAsm
 * 0x4b67c -> ItemMenu_setNotifyItem, one output per OK via
 * ItemMenu_checkGetItemList 0x4aca4): no post-dismiss or success toast
 * exists; the only player-visible result is the in-frame '입수' box.
 */

const json = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(json('catalogs'));
const noop = () => {};

// --------------------------------------------------------------- dismiss
function popupSession(pack) {
  const map = {
    id: 900, imageId: 0, musicId: 0, doors: [], sprites: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: Buffer.from([23, 0]).toString('hex') }] },
    strings: { entries: [{ id: 7, text: 'NEXT BODY' }] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 320 } }, nativeRandom: createPack1NativeRandom(),
  });
  session.loadMap(900);
  session.drainEffects();
  assert.equal(session.snapshot().wait, 'popup', 'the fixture waits on an acquisition popup');
  session.gamePack = { ...session.gamePack, id: pack };
  return session;
}

function dismissHost(pack) {
  const session = popupSession(pack);
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session, catalogs, request: 1, gate: { isCurrent: (token) => token === 1 },
    acquisitionIdentityOf, popupAckStillValid, dismissAcquisition,
    screen: 'game', halt: null, paused: false, mg: null,
    sessionPopupSeq: 0, lastSnap: session.snapshot(), lastPanelSig: 'before',
    notify: (message) => notices.push(String(message)), syncChrome: noop,
    runAction: (_label, thunk) => thunk(1),
    pageIndex: 2, revealShown: 3, lastDialogueKey: 'old', gameFrame: 10,
    portraits: { reset: noop }, pagesCache: { key: 'p', pages: [] },
    consumeEntryEffects: noop, syncPlacedBank: noop, ensureTrack: noop,
    trackKeyFor: () => null, dialogueKeyOf: () => null,
    paintOwner: { busy: () => false }, renderGame: noop,
  });
  loadFunctions(c, ['dismissPopupOfType']);
  return { c, session, notices };
}

test('acquisition dismiss writes no status sentence in pack 1, keeps it in other packs', () => {
  const p1 = dismissHost(1);
  p1.c.dismissPopupOfType(0);
  assert.equal(p1.session.popup, null, 'the descriptor still closes');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing after dismiss');

  // The nativeOwner arm serves packs 1-2, but its capturedRequest guard
  // (request !== capturedRequest for non-pack-1) keeps pack 2 out of it in
  // production; the legacy dismiss arm (packs 3-6, untouched) is the live
  // other-pack path and must still announce.
  const p3 = dismissHost(3);
  p3.c.dismissPopupOfType(0);
  assert.equal(p3.session.popup, null, 'the descriptor still closes');
  assert.equal(p3.notices.length, 1, 'other packs still announce the dismissal');
  assert.match(p3.notices[0], /^[^:]+: .+/, 'the heading/subject sentence is unchanged');
});

// --------------------------------------------------------------- combine
function inventory(pack, items) {
  const h = inventoryHost({ pack, item: items[0] });
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  Object.assign(h.c, {
    combineItems, disassembleItem, armCombineSlot,
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
    syncPlacedBank: noop, requestMenuPaint: noop,
    isPhoneKeyEvent: () => false,
    menuAcquireQueue: [], menuAcquireGen: 0, retireAcquireMount: noop,
  });
  loadFunctions(h.c, ['closeNativeMenu', 'setMenuAcquireQueue']);
  return h;
}
const bag = (h) => h.session.snapshot().inventory;

function combine(h) {
  h.send('Enter'); // item popup for slot 0
  h.send('ArrowRight'); // popup row 1: 합치기
  h.send('Enter'); // arm the merge
  h.send('Enter'); // close the merge instruction notice
  h.send('ArrowRight'); // move to slot 1 (second ingredient)
  h.send('Enter'); // confirm the merge
}

test('combine success writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = inventory(1, [1, 2]); // 라이터 + 초 -> 녹은 초
  combine(p1);
  assert.ok(bag(p1).includes(3), 'the merged item is in the bag');
  assert.ok(
    p1.notices.some((n) => n.includes('조합템을 선택하세요.')),
    'the in-frame merge instruction still mirrors to #status',
  );
  assert.ok(
    !p1.notices.some((n) => n.includes('조합 성공!')),
    'pack 1 announces no combine-success sentence',
  );

  const p2 = inventory(2, [1, 2]);
  combine(p2);
  assert.ok(bag(p2).includes(3), 'the merged item is in the bag');
  assert.ok(
    p2.notices.some((n) => n.includes('조합 성공!')),
    'pack 2 still announces the combine success',
  );
});

test('disassembly success writes no status sentence in pack 1, keeps it in pack 2', () => {
  const disItem = catalogs.groups['0'].rows.findIndex((row) => row.disAsmIdx >= 0);
  assert.ok(disItem >= 0, 'a disassemblable catalog row exists');
  const drive = (pack) => {
    const h = inventory(pack, [disItem]);
    h.send('Enter'); // item popup for slot 0
    h.send('ArrowRight'); // popup row 1
    h.send('ArrowRight'); // popup row 2: 분해
    h.send('Enter'); // disassemble
    return h;
  };
  const p1 = drive(1);
  assert.ok(!bag(p1).includes(disItem), 'the source item is consumed');
  assert.ok(
    !p1.notices.some((n) => n.includes('분해 성공!')),
    'pack 1 announces no disassembly-success sentence',
  );

  const p2 = drive(2);
  assert.ok(!bag(p2).includes(disItem), 'the source item is consumed');
  assert.ok(
    p2.notices.some((n) => n.includes('분해 성공!')),
    'pack 2 still announces the disassembly success',
  );
});
});

// --- tests/rop1-s06-camera-quicksave.test.js ---
await __suiteDescribe("rop1-s06-camera-quicksave", async () => {
function host() {
  const h = makeS05Host();
  Object.assign(h.c, quick, {
    quickSaveState: null, quickSaveGen: 0, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    playtimeMs: 100, canSaveAt: () => ({ ok: true }),
    hideFrameError() {}, stampQuickSavePaint() {}, timerRemainingMs: () => 10000,
  });
  loadFunctions(h.c, ['requestQuickSave', 'pendingQuickSaveIsCurrent', 'processQuickSaveOpen',
    'quickSaveOwnsInput']);
  return h;
}

// GameFrame_KeyPressed 0x3dc70..0x3dc8c admits raw48 without checking
// camera state. KeyProcess 0x3d7ac..0x3d7b4 retains it while moving;
// 0x3da18..0x3da28 pauses and opens QuikSave after camera state becomes0.
// QuikSave_OnMsgOpen 0x5b780..0x5b7a0 installs state3 and notice29/width80.
for (const keyboard of [false, true]) {
  test(`S06-V01 ${keyboard ? 'keyboard' : 'HUD'} quicksave survives a real camera pan`, () => {
    const h = host(); h.reserve();
    h.c.requestQuickSave({ keyboard });
    assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
    assert.ok(h.c.pendingNativeQuickSave);
    assert.equal(h.c.quickSaveState, null);
    // Exercise GameFrame_Process's own timer identity replacement too.
    h.c.timerRun = h.c.pendingNativeQuickSave.timer = { running: false, remainingMs: 10000 };
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) {
      assert.ok(++ticks < 100);
      h.step();
      assert.equal(h.c.quickSaveState, null);
      assert.equal(h.session.nativeCursorInput.key.nativeKey, 48);
      assert.ok(h.c.pendingNativeQuickSave, 'same-owner reservation survives the blocked Process');
      assert.equal(h.c.pendingNativeQuickSave.timer, h.c.timerRun);
    }
    h.step();
    assert.equal(h.c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_OPEN);
    assert.equal(h.c.quickSaveState.nativePack1, true);
    assert.equal(h.c.timerRun.running, false);
    assert.equal(h.c.pendingNativeQuickSave, null);
    assert.equal(h.session.nativeCursorInput.key, null);
  });
}

test('S06-V01 stale session/request/map/timer cannot open a deferred save', () => {
  for (const invalidate of [
    h => { h.c.request++; },
    h => { h.c.timerRun = { ...h.c.timerRun }; },
    h => { h.c.pendingNativeQuickSave.mapId++; },
    h => { h.c.pendingNativeQuickSave.session = {}; },
  ]) {
    const h = host(); h.reserve(); h.c.requestQuickSave({ keyboard: true });
    invalidate(h);
    let ticks = 0;
    while (h.session.cursorCameraTarget !== null) { assert.ok(++ticks < 100); h.step(); }
    h.step();
    assert.equal(h.c.quickSaveState, null);
    assert.equal(h.c.pendingNativeQuickSave, null);
  }
});

// S05-01: GameFrame_KeyReleased 0x3cfe4 stores -9999 on the key-up itself, so
// a save key released before the first camera-gated Process is gone when that
// Process (0x3d7ac..0x3d7b4) runs; the deferred save never opens.
test('S05-01 a keyup before the camera gate drops a HUD-generated save key', () => {
  const h = host(); h.reserve(); h.c.requestQuickSave({ keyboard: false });
  const key = h.session.nativeCursorInput.key, owner = h.c.pendingNativeQuickSave;
  h.c.releaseNativeRoomKey('confirm');
  assert.equal(h.session.nativeCursorInput.key, key);
  assert.equal(h.session.nativeCursorInput.pendingRelease, false);
  assert.equal(h.c.pendingNativeQuickSave, owner);
  h.c.releaseNativeRoomKey('quicksave');
  assert.equal(h.session.nativeCursorInput.key.nativeKey, 48, 'the unprocessed save key is latched');
  assert.equal(h.session.nativeCursorInput.pendingRelease, true);
  assert.ok(h.c.pendingNativeQuickSave);
  h.step();
  assert.equal(h.session.nativeCursorInput.key, null, 'the gate Process dropped the latch');
  assert.equal(h.c.pendingNativeQuickSave, null);
  let ticks = 0;
  while (h.session.cursorCameraTarget !== null) { assert.ok(++ticks < 100); h.step(); }
  h.step();
  assert.equal(h.c.quickSaveState, null, 'nothing opens after the pan');
});
});

// --- tests/rop1-s06-event-touch.test.js ---
await __suiteDescribe("rop1-s06-event-touch", async () => {
function host(pack = 1) {
  const h = makeS05Host({ pack, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  const tickSkip = [], acks = [];
  const tick = h.session.tick.bind(h.session);
  h.session.tick = (...args) => { tickSkip.push(h.session.skipping); return tick(...args); };
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick() {},
    backGestureInstalled: false, isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint, choiceOwnerLive: () => false, INSPECT: false,
    lastGeometry: null, dismissPopupOfType: type => acks.push(type),
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  return { ...h, tickSkip, acks, tap(x, y = 390) {
    const event = pointer(7, x, y, true);
    h.c.routeCanvasPointer({ x, y }, event);
    h.c.pack1Gesture?.pointerUp(event);
  } };
}

// EventMgr_OnMsgEvent 0x3784c installs the shared XY slot. Touch ingress
// only stores it (MainFrame_setTouchPoint 0x4df0c). EventMgr_Render
// 0x39694..0x39748 consumes it BEFORE tickEvent 0x396a8. Non-select
// checkTouchPoint 0x357bc..0x357dc sends softkeys through 0x4dc1c:
// left '*' is inert; right '#' reaches EventMgr_KeyPressed 0x379ac.
test('S06-V02 SKIP starts at the scheduled EventMgr Render before its tick', () => {
  const h = host(); h.tap(215);
  assert.equal(h.session.skipping, false, 'pointer ingress only reserves XY');
  h.c.renderGame(h.c.request); // an incidental paint cannot dispatch input
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], true, 'scheduled Render consumes before text/event service');
});

test('S06-V02 inert left touch blocks right SKIP until the next Render', () => {
  const h = host(); h.tap(20); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false);
  h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[1], true);
});

// Approved ROP1-B20 (S06-07): routeCanvasPointer keeps EventMgr pending X>=0,
// so the later SKIP zone cannot replace the first point.
test('Approved ROP1-B20 (S06-07): X=0 is kept and does not start SKIP', () => {
  const h = host(); h.tap(0); h.tap(215);
  assert.equal(h.session.nativeEventPoint.x, 0);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false, 'the first X=0 point is kept and is not SKIP');
});

test('S06-V02 an ordinary positive-X event touch also blocks a later SKIP', () => {
  const h = host(); h.tap(100, 200); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.step();
  assert.equal(h.tickSkip[0], false, 'the first point becomes OK, not SKIP');
});

test('S06-V02 a busy compositor retains the first event point', () => {
  const h = host(); h.tap(20);
  h.c.paintOwner.busy = () => true;
  h.step();
  h.tap(215);
  assert.equal(h.session.nativeEventPoint.x, 20);
  h.c.paintOwner.busy = () => false;
  h.step();
  assert.equal(h.tickSkip[0], false);
  assert.equal(h.session.nativeEventPoint, null);
});

test('S06-V02 stale event point cannot act in a replacement request', () => {
  const h = host(); h.tap(215);
  assert.equal(h.session.skipping, false);
  h.c.request++;
  h.step();
  assert.equal(h.tickSkip[0], false);
});

test('S06-V02 other packs retain immediate event softkeys', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host(pack); h.tap(215);
    assert.equal(h.session.skipping, true);
  }
});
});

// --- tests/rop1-s06-gate-status.test.js ---
await __suiteDescribe("rop1-s06-gate-status", async () => {
/**
 * S06 sweep extras (pack-1 status-line sweep): the advanceInput button
 * hints, the locked new-cycle refusal and the minimap-owned ignored
 * inputs write no port-only sentence into the aria-live #status line
 * in pack 1; packs 2-6 keep theirs.
 *
 * Native (EventMgr_KeyPressed 0x378fc returns silently for the
 * select/gameover/credits waits, select 0x37940 ble to 0x37920;
 * NewGameSub_KeyPressed new-cycle bit gate 0x5a254..0x5a264 -> 0x5a15c
 * silent return; minimap-owned keys are ignored by the minimap owner):
 * none of these paths emits text.
 */

const noop = () => {};

// ------------------------------------------------------------------ hints
function advanceHost(pack, wait) {
  const notices = [];
  const session = {
    gamePack: { id: pack },
    snapshot: () => ({ wait, error: null, mapId: 105, select: wait === 'select' ? { id: 1 } : null, dialogue: null }),
    hasPendingNativeWaitAck: () => false,
  };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, request: 1,
    session, screen: 'game', halt: null, paused: false, mg: null,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    paintOwner: { busy: () => false },
    isRoomIdle: () => false,
    notify: (message) => notices.push(String(message)),
    runAction: () => { throw new Error('no runAction on a panel wait'); },
    syncChrome: noop,
  });
  loadFunctions(c, ['advanceInput']);
  return { c, notices };
}

const HINTS = [
  ['select', '선택지에서 직접 고르세요.'],
  ['minigame', '미니게임을 진행하세요.'],
  ['gameover', '게임 오버 확인 버튼으로 계속하세요.'],
  ['credits', '크레딧 메뉴 버튼으로 계속하세요.'],
];

test('advanceInput panel hints write no status sentence in pack 1, keep them in pack 2', () => {
  for (const [wait, sentence] of HINTS) {
    const p1 = advanceHost(1, wait);
    p1.c.advanceInput();
    assert.deepEqual(p1.notices, [], `pack 1 stays silent on the ${wait} wait`);

    const p2 = advanceHost(2, wait);
    p2.c.advanceInput();
    assert.deepEqual(p2.notices, [sentence], `pack 2 still hints on the ${wait} wait`);
  }
});

// ------------------------------------------------------------- new cycle
function newCycleHost(pack) {
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    currentProfileSafe: () => ({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
    canStartNewCycle: () => false,
    enterGame: () => { throw new Error('locked new-cycle never enters'); },
    notify: (message) => notices.push(String(message)),
  });
  loadFunctions(c, ['titleNewCycleFlow']);
  return { c, notices };
}

test('locked new-cycle writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const p1 = newCycleHost(1);
  await p1.c.titleNewCycleFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to a locked new cycle');

  const p2 = newCycleHost(2);
  await p2.c.titleNewCycleFlow();
  assert.deepEqual(p2.notices, ['2주차 시작은 엔딩 1 해금이 필요합니다.'], 'pack 2 still refuses with a sentence');
});

// ------------------------------------------------------------- minimap
function minimapHost(pack, target) {
  const notices = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 105, wait: null }) };
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    screen: 'game', session, halt: null, mg: null,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => true },
    notify: (message) => notices.push(String(message)),
  });
  loadFunctions(c, [target]);
  return { c, notices };
}

test('notebook open with the minimap up writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = minimapHost(1, 'openNativeMenu');
  assert.equal(p1.c.openNativeMenu(0), false);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to an ignored notebook input');

  const p2 = minimapHost(2, 'openNativeMenu');
  assert.equal(p2.c.openNativeMenu(0), false);
  assert.deepEqual(p2.notices, ['미니맵을 먼저 닫으세요.'], 'pack 2 still explains the refusal');
});

test('quicksave with the minimap up writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const p1 = minimapHost(1, 'requestQuickSave');
  await p1.c.requestQuickSave();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing to an ignored quicksave input');

  const p2 = minimapHost(2, 'requestQuickSave');
  await p2.c.requestQuickSave();
  assert.deepEqual(p2.notices, ['미니맵을 먼저 닫으세요.'], 'pack 2 still explains the refusal');
});
});

// --- tests/rop1-s06-hud-staging.test.js ---
await __suiteDescribe("rop1-s06-hud-staging", async () => {
function host() {
  const h = makeS05Host();
  const actions = [];
  Object.assign(h.c, {
    hitTestHudBottom, nativeTitleReturnOwnsInput: () => false,
    noteGameTouchForGhostClick() {}, backGestureInstalled: false,
    isFrameErrorVisible: () => false, choiceOwnerLive: () => false,
    dispatchHudAction: action => actions.push(action),
  });
  loadFunctions(h.c, ['queueNativeWorldPoint', 'consumeNativeWorldPoint',
    'eventZoneTapDecision', 'routeCanvasPointer']);
  return { ...h, actions, tap(x, y = 390) {
    const event = pointer(7, x, y, true);
    h.c.routeCanvasPointer({ x, y }, event);
    h.c.pack1Gesture.pointerUp(event);
  } };
}

// MainFrame_setTouchPoint 0x4df0c only stores XY. GameFrame_Render
// 0x3dad8..0x3daec consumes it; GameFrame_checkTouchPoint 0x3c8c0..0x3c960
// emits the key for the following GameFrame_KeyProcess 0x3d784.
for (const [x, action] of [[20, 'minimap'], [78, 'cursor-reset'], [99, 'cycle-item'],
  [120, 'chars'], [141, 'keywords'], [162, 'quicksave'], [215, 'notebook']]) {
  test(`S06-02 ${action} touch waits for Render`, () => {
    const h = host();
    h.tap(x);
    assert.deepEqual(h.actions, []);
    assert.equal(h.session.nativeCursorInput.key, null);
    assert.deepEqual({ ...h.session.nativeCursorInput.point }, { x, y: 390 });
    h.c.processNativeCursorInput();
    assert.deepEqual(h.actions, []);
    h.c.consumeNativeWorldPoint();
    assert.deepEqual(h.actions, [action]);
    assert.equal(h.session.nativeCursorInput.point, null);
    h.c.consumeNativeWorldPoint();
    assert.deepEqual(h.actions, [action]);
  });
}

// MainFrame_setTouchPoint 0x4df20/0x4df24 rejects the second point when
// the first X is positive, including a gap with no GameFrame HUD key.
test('S06-02 an inert gap owns the touch slot ahead of MENU', () => {
  const h = host();
  h.tap(50); h.tap(215);
  assert.deepEqual({ ...h.session.nativeCursorInput.point }, { x: 50, y: 390 });
  h.c.consumeNativeWorldPoint();
  assert.deepEqual(h.actions, []);
  assert.equal(h.menu.isOpen(), false);
});
});

// --- tests/rop1-s06-notice-repeat.test.js ---
await __suiteDescribe("rop1-s06-notice-repeat", async () => {
function host(kind, { pack = 1, focused = false, phase = quick.QUICKSAVE_PHASE_DONE } = {}) {
  const menu = createNativeMenu({ getSnapshot: () => ({ inventory: [1, 2] }) });
  if (kind !== 'quicksave') {
    menu.open(0); menu.confirm();
    if (kind === 'combine-instruction') menu.syncExternal({ mergeFirst: 0, transferOpen: false });
    if (kind !== 'acquisition') menu.showNotice('notice', 'leaf', kind, 80);
  }
  const target = focused ? { tagName: 'BUTTON', isConnected: true } : null;
  const snap = { error: null, wait: null, queue: [], mapId: 1 };
  const acks = [], effects = [];
  const c = vm.createContext({ ...quick,
    GAME_PACK: { id: pack }, document: { activeElement: target },
    session: { gamePack: { id: pack }, snapshot: () => snap }, lastSnap: snap,
    screen: 'game', halt: null, paused: false, mg: null, secondary: null,
    transferDraft: null, request: 7, gate: { isCurrent: token => token === 7 },
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: menu, nativeMenuLayer: { querySelector: () => target },
    minimapController: { isOpen: () => false }, menuAcquireQueue: kind === 'acquisition' ? [{ itemId: 1 }] : [],
    quickSaveState: kind === 'quicksave' ? { phase, nativePack1: pack === 1 } : null,
    frameErrorOwnsGameplay: () => false, keyContextAllows: () => true,
    isPhoneKeyEvent,
    isOrdinaryPopupAckEvent: () => false, isRoomIdle: () => false,
    isNativeActivatableTarget: value => value?.tagName === 'BUTTON',
    handleMenuEffect: effect => effects.push(effect),
    ackMenuAcquire: () => { acks.push('acquisition'); c.menuAcquireQueue = []; },
    ackQuickSave: () => { acks.push('quicksave'); c.quickSaveState = null; },
    unlockAudio() {}, lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget', 'isAcquisitionConfirmEvent',
    'itemMenuOwnsPoint', 'ackFocusedItemNoticeEnter', 'ackFocusedCombineInstructionEnter',
    'quickSaveOwnsInput', 'quickSavePhase', 'combineInstructionHashKeyRoute',
    'itemNoticeKeyDecision'].map(name => fnSource(name)).join('\n'), c);
  c.isEditingTarget = c.isEditableKeyTarget;
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { c, menu, acks, effects, send(key, repeat = true, extras = {}) {
    keydown({ key, code: /^\d$/.test(key) ? `Digit${key}` : key === ' ' ? 'Space' : key,
      repeat, target, cancelable: true, preventDefault() { this.defaultPrevented = true; }, ...extras });
  } };
}

// ItemMenu_KeyPressed 0x4b228 calls keyPressPopupMsg 0x51734 for each
// delivered key. General notices accept raw -5/53, and menu acquisition
// 0x4b2ac..0x4b2cc accepts the same OKs, without a repeat gate.
for (const kind of ['general', 'acquisition']) {
  for (const key of ['Enter', ' ', '5']) {
    test(`S06-09 repeated ${JSON.stringify(key)} acknowledges ${kind}`, () => {
      const h = host(kind); h.send(key);
      if (kind === 'general') assert.equal(h.menu.snapshot().noticeKind, null);
      else assert.deepEqual(h.acks, ['acquisition']);
    });
  }
  test(`S06-09 repeated cancel does not acknowledge ${kind}`, () => {
    const h = host(kind); h.send('Escape');
    if (kind === 'general') assert.equal(h.menu.snapshot().noticeKind, 'general');
    assert.deepEqual(h.acks, []);
  });
}

// ItemMenu_KeyPressed state2 forces -5 at 0x4b25c..0x4b260, then sends
// the original key to the merge selector. QuikSave_KeyPressed state1
// 0x5b73c..0x5b754 restores GameFrame and forces -5 for ANY delivered key.
for (const kind of ['combine-instruction', 'quicksave']) {
  for (const key of ['Enter', ' ', '5', 'Escape', '#', 'ArrowDown', '7', '0']) {
    test(`S06-09 repeated ${JSON.stringify(key)} acknowledges ${kind}`, () => {
      const h = host(kind); h.send(key);
      if (kind === 'quicksave') assert.deepEqual(h.acks, ['quicksave']);
      else assert.equal(h.menu.snapshot().noticeKind, null);
    });
  }
}

// Approved ROP1-B128 (S11-01, round 14): the APK's state2 wrapper
// ItemMenu_KeyPressed 0x4b25c..0x4b260 forces -5 for the combine
// instruction and then sends the same key on to keyPressed_SelectMerger,
// selecting slot 0 immediately. The port correction acknowledges the
// instruction exactly once and leaves the merge selection to the next
// input, so both focused notices now produce one acknowledgment effect.
for (const kind of ['general', 'combine-instruction']) {
  test(`S06-09 focused ${kind} OK receives repeated Enter exactly once`, () => {
    const h = host(kind, { focused: true });
    h.send('Enter');
    assert.equal(h.menu.snapshot().noticeKind, null);
    assert.equal(h.effects.length, 1, `${kind}: the focused Enter produces one effect`);
    assert.equal(h.effects[0]?.effect, 'dismiss-notice',
      `${kind}: the single effect is the acknowledgement`);
    assert.equal(h.effects.filter(effect => effect?.effect === 'combine-confirm').length, 0,
      `${kind}: no merge selection runs while dismissing`);
  });
}

test('S06-09 saving phases, editor/modifier guards and other packs remain unchanged', () => {
  for (const phase of [quick.QUICKSAVE_PHASE_SAVING_OPEN, quick.QUICKSAVE_PHASE_SAVING_WRITE]) {
    for (const key of ['Enter', '5', 'Escape', '#']) {
      const h = host('quicksave', { phase }); h.send(key);
      assert.deepEqual(h.acks, []);
    }
  }
  for (const kind of ['general', 'combine-instruction', 'quicksave']) {
    for (const extras of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
      const h = host(kind); h.send('5', true, extras);
      assert.deepEqual(h.acks, []);
      if (kind !== 'quicksave') assert.equal(h.menu.snapshot().noticeKind, kind);
    }
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    for (const kind of ['general', 'combine-instruction', 'quicksave', 'acquisition']) {
      const h = host(kind, { pack }); h.send('Enter');
      assert.deepEqual(h.acks, []);
      if (kind !== 'quicksave' && kind !== 'acquisition') assert.equal(h.menu.snapshot().noticeKind, kind);
    }
  }
});

// MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose toWipiKey
// 0x3d634 result is nonzero; ItemMenu_KeyPressed 0x4b228 closes an armed
// combine instruction through keyPressPopupMsg(-5) 0x4b25c for such a key.
// The browser I/T/C aliases have no Android phone code, so the APK never
// delivers them and they must not acknowledge the notice.
test("S05-10 browser tab aliases do not acknowledge the armed combine instruction", () => {
  for (const [key, code] of [["i", "KeyI"], ["t", "KeyT"], ["c", "KeyC"]]) {
    const h = host("combine-instruction");
    h.send(key, false, { code });
    assert.equal(h.menu.snapshot().noticeKind, "combine-instruction", `${key} leaves the instruction armed`);
    assert.equal(h.menu.snapshot().notice, "notice");
    assert.deepEqual(h.effects.filter(effect => effect?.effect === "dismiss-notice"), []);
  }
  // Forwarded phone keys still close it exactly once.
  for (const [key, code] of [["5", "Digit5"], ["Enter", "Enter"], ["7", "Digit7"], ["#", "Digit3"]]) {
    const h = host("combine-instruction");
    h.send(key, false, { code });
    assert.equal(h.menu.snapshot().noticeKind, null, `${key} acknowledges`);
  }
});
});

// --- tests/rop1-s06-popup-repeat.test.js ---
await __suiteDescribe("rop1-s06-popup-repeat", async () => {
function host(pack, type) {
  const acks = [];
  const snap = { error: null, wait: 'popup', popup: { type }, queue: [] };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, document: { activeElement: null }, screen: 'game',
    session: { gamePack: { id: pack }, snapshot: () => snap }, lastSnap: snap,
    halt: null, paused: false, mg: null, pack1InputLive: () => true,
    nativeTitleReturnOwnsInput: () => false, terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false, nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false }, menuAcquireQueue: [],
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    isOrdinaryPopupAckEvent, keyContextAllows: () => false, isRoomIdle: () => false,
    transferDraft: null, unlockAudio() {}, dismissPopupOfType: value => acks.push(value),
  });
  vm.runInContext(['keyActionFor', 'isEditableKeyTarget'].map(name => fnSource(name)).join('\n'), c);
  const keydown = vm.runInContext(`(${listenerSource('keydown', 'hasTypedTerminalPending()')})`, c);
  return { acks, send(key, repeat, extras = {}) {
    keydown({ key, code: key === '#' ? 'Digit3' : key, repeat,
      target: null, cancelable: true, preventDefault() {}, ...extras });
  } };
}

// onHandleEvent 0x56974..0x56990 dispatches every delivered key-down,
// ignoring repeat count. EventMgr_KeyPressed 0x379a4..0x379e4 accepts
// raw -2 (after textbox ownership ends) and 35 for ordinary popups.
for (const type of [0, 1, 2]) {
  for (const key of ['ArrowDown', '#']) {
    test(`S06-08 ${key} acknowledges popup ${type} on every delivered repeat`, () => {
      const h = host(1, type);
      for (const repeat of [false, true, true]) h.send(key, repeat);
      assert.deepEqual(h.acks, [type, type, type]);
    });
  }
}

test('S06-08 repeats preserve editable/modifier/IME guards and other-pack behavior', () => {
  for (const extras of [{ ctrlKey: true }, { metaKey: true },
    { isComposing: true }, { target: { tagName: 'INPUT' } }, { target: { isContentEditable: true } }]) {
    const h = host(1, 0);
    h.send('#', true, extras);
    assert.deepEqual(h.acks, [], JSON.stringify(extras));
  }
  // S05-02: an AltGr (Ctrl+Alt) or Option (Alt) '#' is the phone # key
  // (dispatchKeyEvent 0x3d574 / toWipiKey 0x3d634) and acknowledges.
  for (const extras of [{ altKey: true }, { ctrlKey: true, altKey: true }]) {
    const h = host(1, 0);
    h.send('#', true, extras);
    assert.deepEqual(h.acks, [0], JSON.stringify(extras));
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = host(pack, 0);
    h.send('#', true);
    assert.deepEqual(h.acks, []);
    h.send('#', false);
    assert.deepEqual(h.acks, [0]);
  }
});
});

// --- tests/rop1-s06-process-effects-status.test.js ---
await __suiteDescribe("rop1-s06-process-effects-status", async () => {
/**
 * S06-R30-02/S05-V01/S06-V04/S17-01 (pack-1 status-line sweep): a room
 * change, the ending-credits start and a blocked room edge write no
 * port-only sentence into the aria-live #status line in pack 1; packs
 * 2-6 keep theirs.
 *
 * Native (EventMgr_tickEvent 0x39618 -> LoadFrame_setLoadWhat(7),
 * LoadFrame_Process 0x4d6d4 loader 7 -> onMsgLoadMap; LoadFrame_Process
 * 0x4d800 loader 10 -> GameOver_StepLoad 0x3e1b8 + GameOver_Render
 * 0x3eafc; Cursor_doingOkKey 0x309e4 edge branch 0x30a64): none of
 * these paths emits text.
 */

const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });

function attach(c, names) {
  vm.createContext(c);
  installHostInputState(c);
  for (const name of names) {
    const node = ast.body.map((n) => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
      .find((n) => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}
const noop = () => {};

function fixture(pack) {
  const notices = [];
  const session = { gamePack: { id: pack }, snapshot: () => ({ mapId: 42 }) };
  const c = attach({
    session, request: 1, gate: { isCurrent: (token) => token === 1 },
    GAME_PACK: { id: pack }, ensureTrack: noop, notify: (message) => notices.push(String(message)),
  }, ['processEffects']);
  return { c, session, notices };
}

test('mapLoad writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'mapLoad', mapId: 42, targetMapId: 43 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on a room change');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'mapLoad', mapId: 42, targetMapId: 43 }], 1);
  assert.deepEqual(p2.notices, ['맵을 이동합니다…'], 'pack 2 still announces the room change');
});

test('credits writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on credits start');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'credits', mapId: 33, gameOverId: 2 }], 1);
  assert.deepEqual(p2.notices, ['엔딩 크레딧을 표시합니다.'], 'pack 2 still announces credits');
});

test('edgeBlocked writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = fixture(1);
  p1.c.processEffects([{ type: 'edgeBlocked', mapId: 42, edge: 1 }], 1);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on a blocked edge');

  const p2 = fixture(2);
  p2.c.processEffects([{ type: 'edgeBlocked', mapId: 42, edge: 1 }], 1);
  assert.deepEqual(p2.notices, ['그 쪽으로는 갈 수 없습니다.'], 'pack 2 still announces the blocked edge');
});
});

// --- tests/rop1-s06-status-sweep-item.test.js ---
await __suiteDescribe("rop1-s06-status-sweep-item", async () => {
/**
 * S06-R30-01/S10-02/S11-R30-01/S05-V01: the pack-1 HUD '1'/'3' keys, the
 * bag 사용 option and the armed-item OK write no port-only sentence into
 * the aria-live #status line; packs 2-6 keep theirs.
 *
 * Native (GameFrame_KeyProcess 0x3d784: key '1' 0x3da40 ->
 * GameData_initOtherUser 0x3b5b4 + Cursor_changeCursor 0x2fd94, key '3'
 * 0x3da58 -> Cursor_changeItem 0x30c84 -> GameData_changeNextUseItem
 * 0x3c2e0; Cursor_doingOkKey 0x309e4; ItemPopupList_setUseItemMode
 * 0x4b750): each action changes only the cursor/use tuple; no text,
 * popup or notice call exists on any of these paths.
 */

const json = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
const mapsJson = json('maps'), spritesJson = json('sprites'), catalogs = loadCatalogs(json('catalogs'));

// applyMenuUseSlot runs through the real bag item popup (inventory host):
// Enter opens the popup, the next Enter confirms 사용.
test('bag 사용 writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = inventoryHost({ pack: 1, item: 13 });
  p1.send('Enter');
  p1.send('Enter');
  assert.deepEqual([...p1.session.game.useData], [13, 0, 0], 'the armed tuple still changes');
  assert.deepEqual(
    p1.notices.filter((n) => n.includes('사용 선택')),
    [],
    'pack 1 announces no item-selection sentence',
  );

  const p2 = inventoryHost({ pack: 2, item: 13 });
  p2.send('Enter');
  p2.send('Enter');
  assert.deepEqual([...p2.session.game.useData], [13, 0, 0], 'the armed tuple still changes');
  assert.ok(
    p2.notices.some((n) => n.includes('사용 선택: 조사 지점을 터치하세요.')),
    'pack 2 still announces the item-selection sentence',
  );
});

// Keys 1 and 3 run through the queued room keys (resetActorAction /
// cycleItemAction). The queue is drained here by calling the production
// functions with fromProcess=true (pack 1) / false (other packs); the
// thunk state changes (real player-actions facades) are unchanged.
function makeActorHost(pack) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 13);
  session.gamePack = { ...session.gamePack, id: pack };
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session, catalogs,
    notify: (message) => notices.push(String(message)),
    syncChrome: () => {},
    isRoomIdle: () => true,
    runAction: (_label, thunk) => thunk(1),
    resetUseActor, cycleUseItem, inspectItem,
    describeCursor: () => ({ mode: 'examine' }),
    resolveSceneLayout: () => ({}),
    maps: new Map(), sprites: new Map(),
  });
  loadFunctions(c, ['resetActorAction', 'cycleItemAction']);
  return { c, session, notices };
}

test('key 1 (cursor-reset) writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = makeActorHost(1);
  p1.c.resetActorAction(true);
  assert.equal(p1.session.game.useData[2], -1, 'the actor clears like the native key 1');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on key 1');

  const p2 = makeActorHost(2);
  p2.c.resetActorAction(false);
  assert.equal(p2.session.game.useData[2], -1, 'the actor clears like the native key 1');
  assert.deepEqual(p2.notices, ['커서를 되돌렸습니다.'], 'pack 2 still announces the reset');
});

test('key 3 (item cycle) writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = makeActorHost(1);
  pickUseSlot(p1.session, 0);
  assert.deepEqual([...p1.session.game.useData], [13, 0, 0], 'item armed');
  p1.c.resetActorAction(true); // back to the examine cursor, item retained
  p1.c.cycleItemAction(true);
  assert.equal(p1.c.useCursorArmed, true, 'key 3 still arms the item cursor');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on key 3');

  const p2 = makeActorHost(2);
  pickUseSlot(p2.session, 0);
  p2.c.resetActorAction(false);
  p2.c.cycleItemAction(false);
  assert.equal(p2.c.useCursorArmed, true, 'key 3 still arms the item cursor');
  assert.ok(
    p2.notices.some((n) => n.includes('사용 선택: 조사 지점을 터치하세요.')),
    'pack 2 still announces the item-selection sentence',
  );
});
});

// --- tests/rop1-s06-sweep-extra.test.js ---
await __suiteDescribe("rop1-s06-sweep-extra", async () => {
// S06-sweep extra (pack-1 status-line sweep on L85, after the L83 sweep):
// the no-checkpoint Continue fallback into a fresh start, the title-list
// refresh rebuilds, the transfer-picker Escape cancel and the panel-choice
// answer write no port-only sentence into the aria-live #status line in
// pack 1; packs 2-6 keep theirs.
//
// Native (GameData_LoadGame 0x3be20 -> _mapToLoad = 105: the fallback goes
// straight into loader6/map105 with no text; CharSelMenu_KeyPressed
// 0x2fbb8..0x2fbd4 cancel and EventMgr_KeyPressed select 0x37944..0x37988
// show no text; MainFrame/MenuFrame title reinstall shows no
// announcement): none of these paths emits a message.


const noop = () => {};

// ------------------------------------------------------- title flows
function titleHost(pack, { checkpoint = null, noCheckpoint, checkpointDecision } = {}) {
  const notices = [];
  const events = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    fingerprint: 'fp',
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    titleCheckpoint: checkpoint,
    notify: (message) => notices.push(String(message)),
    nativeTitleContinueOwnsInput: () => false,
    decideNoCheckpointContinue: noCheckpoint,
    decideCheckpointContinue: checkpointDecision,
    reserveNativeTitleContinue: () => events.push('reserve'),
    loadFromSlot: () => events.push('load'),
    enterGame: () => events.push('enter'),
    buildTitleMenu: () => events.push('rebuild'),
    refreshTitleMount: noop,
    showFrameError: () => events.push('frame-error'),
    console: { error: noop },
  });
  loadFunctions(c, ['titleContinueFlow']);
  return { c, notices, events };
}

test('no-checkpoint fallback writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const fallback = () => ({ type: 'fallback-fresh', reason: 'unreadable: denied' });
  const p1 = titleHost(1, { noCheckpoint: fallback });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the fallback into a fresh start');
  assert.deepEqual(p1.events, ['enter'], 'pack 1 still starts the fresh run');

  const p2 = titleHost(2, { noCheckpoint: fallback });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['불러오기 실패: unreadable: denied'], 'pack 2 still announces the fallback');
  assert.deepEqual(p2.events, ['enter'], 'pack 2 still starts the fresh run');
});

test('no-checkpoint refresh writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const refresh = () => ({ type: 'refresh', reason: 'new-checkpoint' });
  const p1 = titleHost(1, { noCheckpoint: refresh });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the title refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = titleHost(2, { noCheckpoint: refresh });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

test('checkpoint refresh writes no status sentence in pack 1, keeps it in pack 2', async () => {
  const refresh = () => ({ type: 'refresh' });
  const checkpoint = { slot: 'manual:0' };
  const p1 = titleHost(1, { checkpoint, checkpointDecision: refresh });
  await p1.c.titleContinueFlow();
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the checkpoint refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = titleHost(2, { checkpoint, checkpointDecision: refresh });
  await p2.c.titleContinueFlow();
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

// ---------------------------------------------- native title continue
function nativeContinueHost(pack, decision) {
  const notices = [];
  const events = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    fingerprint: 'fp',
    titlePaintBusy: false, paintOwner: { busy: () => false },
    lastTick: 900, TITLE_CADENCE_MS: 50,
    nextTickAnchor: (anchor, now) => now,
    pendingNativeTitleContinue: { slot: 'manual:0', checkpoint: { slot: 'manual:0' } },
    nativeTitleContinueOwnsInput: () => true,
    decideCheckpointContinue: () => decision,
    localStorage: { getItem: () => null },
    buildTitleMenu: () => events.push('rebuild'),
    refreshTitleMount: noop, showFrameError: () => events.push('frame-error'),
    notify: (message) => notices.push(String(message)),
    console: { error: noop },
  });
  loadFunctions(c, ['processNativeTitleContinue']);
  return { c, notices, events };
}

test('native title-continue refresh writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = nativeContinueHost(1, { type: 'refresh', reason: 'changed' });
  p1.c.processNativeTitleContinue(1000);
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the refresh');
  assert.deepEqual(p1.events, ['rebuild'], 'pack 1 still rebuilds the title list');

  const p2 = nativeContinueHost(2, { type: 'refresh', reason: 'changed' });
  p2.c.processNativeTitleContinue(1000);
  assert.deepEqual(p2.notices, ['저장 데이터가 변경되어 목록을 새로고침합니다.'], 'pack 2 still announces the refresh');
  assert.deepEqual(p2.events, ['rebuild'], 'pack 2 still rebuilds the title list');
});

// ------------------------------------------------- transfer cancel
function escapeHost(pack) {
  const notices = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    transferDraft: { slot: 0 },
    session: { gamePack: { id: pack } },
    nativeMenu: { isOpen: () => false },
    lastPanelSig: 'old',
    notify: (message) => notices.push(String(message)),
    syncChrome: noop,
    isRoomIdle: () => true,
  });
  loadFunctions(c, ['escapeArming', 'cancelTransfer']);
  return { c, notices };
}

test('Escape during the transfer picker writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = escapeHost(1);
  p1.c.escapeArming();
  assert.equal(p1.c.transferDraft, null, 'pack 1 still cancels the picker');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the cancel');

  const p2 = escapeHost(2);
  p2.c.escapeArming();
  assert.equal(p2.c.transferDraft, null, 'pack 2 still cancels the picker');
  assert.deepEqual(p2.notices, ['전달을 취소했습니다.'], 'pack 2 still announces the cancel');
});

// --------------------------------------------------- panel choice
function choiceHost(pack) {
  const messages = [];
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    session: { gamePack: { id: pack } },
    runAction: (_label, thunk) => thunk(1),
    answerChoice: noop,
    afterResume: (_token, message) => messages.push(message),
  });
  loadFunctions(c, ['chooseOption']);
  return { c, messages };
}

test('panel-choice answer writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = choiceHost(1);
  p1.c.chooseOption(0);
  assert.deepEqual(p1.messages, [null], 'pack 1 passes no sentence to the resume');

  const p2 = choiceHost(2);
  p2.c.chooseOption(0);
  assert.deepEqual(p2.messages, ['선택을 반영했습니다.'], 'pack 2 still announces the answer');
});
});

// --- tests/rop1-s06-title-status.test.js ---
await __suiteDescribe("rop1-s06-title-status", async () => {
/**
 * S06-V02/S15-01/S17-01/S06-R30-02 (pack-1 status-line sweep): the
 * splash-to-title handoff, the Quit/main-menu title return and the
 * fresh-commit publish write no port-only sentence into the aria-live
 * #status line in pack 1; packs 2-6 keep theirs.
 *
 * Native (HandsOnFrame_Finalize 0x49098 -> TitleFrame_SetElementFunc
 * 0x5dd44; QuitMenu_Select 0x5b9a0 -> LoadFrame_setLoadWhat(5)
 * (LoadFrame_Process 0x4d758 loader 5 -> MenuFrame_SetElementFunc
 * 0x51ee4); LoadFrame_Process 0x4d774 loader 6): none of these paths
 * shows or emits any message.
 */

const noop = () => {};
const source = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });

function attach(c, names) {
  vm.createContext(c);
  for (const name of names) {
    const node = ast.body.map((n) => (n.type === 'ExportNamedDeclaration' ? n.declaration : n))
      .find((n) => n?.type === 'FunctionDeclaration' && n.id.name === name);
    assert.ok(node, name);
    vm.runInContext(source.slice(node.start, node.end), c);
  }
  return c;
}

// ------------------------------------------------------------ backToTitle
function backHost(pack) {
  const notices = [];
  const el = () => ({ hidden: false });
  const c = attach({
    GAME_PACK: { id: pack }, request: 1,
    gate: { issue: () => 1, isCurrent: () => true },
    quickSaveGen: 1, pendingNativeQuitSave: null, quitSaveGen: 1, quickSaveState: null,
    detachChoiceOwner: noop, screen: 'game', halt: null,
    hideFrameError: noop, lastSnap: null, paintOwner: { reset: noop },
    pendingActions: [], menuRepaintWanted: null,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    lastPlacedMapId: 1, lastDialogueKey: null, revealShown: 0, lastTick: 0,
    paused: false, stopTimer: noop, destroyMinigame: noop,
    closeNativeMenuSilent: noop, armedUseSlot: null, armedCombineSlot: null,
    transferDraft: null, useCursorArmed: false,
    minimapController: { forceClose: noop }, lastPanelSig: noop,
    titleBtn: el(), startBtn: el(), nextBtn: el(), pauseBtn: el(),
    liveEl: { textContent: 'stale' }, session: null,
    notify: (message) => notices.push(String(message)),
    ensureTrack: noop, syncChrome: noop,
    drawTitle: () => Promise.resolve(), reportError: () => { throw new Error('no title draw on the scheduled path'); },
    buildTitleMenu: noop, titleMenu: null, INSPECT: false,
  }, ['backToTitle']);
  return { c, notices };
}

test('title return writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = backHost(1);
  p1.c.backToTitle({ mainMenu: true, scheduledLoader: true });
  assert.equal(p1.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on title return');

  const p2 = backHost(2);
  p2.c.backToTitle({ mainMenu: true, scheduledLoader: true });
  assert.equal(p2.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(
    p2.notices, ['타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'],
    'pack 2 still announces the title return',
  );
});

// ------------------------------------------------------ handoffSplash
function handoffHost(pack) {
  const notices = [];
  const splash = { presented: true, counter: SPLASH_COUNTER_LIMIT + 1, token: 1, retire() { this.retired = true; }, markFinished: () => true };
  const c = vm.createContext({
    GAME_PACK: { id: pack },
    splash, splashArt: {}, splashTitleReady: true, screen: 'splash',
    titleFrame: 0, titleBlinkTick: 0, gameFrame: 0, flashlightPhase: 2, lastTick: 0,
    renderer: { invalidate: noop }, gate: { isCurrent: () => true },
    SPLASH_COUNTER_LIMIT, splashReceiptCurrent,
    startBtn: { disabled: true },
    gameTouchClock: () => 1000,
    lastPanelSig: null, syncChrome: noop, buildTitleMenu: noop,
    ensureTrack: noop, drawTitle: () => Promise.resolve(),
    reportError: (error) => { throw error; }, INSPECT: false,
    notify: (message) => notices.push(String(message)),
  });
  // splashLive is a production predicate; load the real one with the fakes.
  vm.runInContext(fnSource('splashLive'), c);
  vm.runInContext(fnSource('handoffSplashToTitle'), c);
  return { c, notices, splash };
}

test('splash handoff writes no status sentence in pack 1, keeps it in pack 2', () => {
  // The pack-1 arm also runs titleReady (which arms the start button).
  const p1 = handoffHost(1);
  assert.equal(p1.c.handoffSplashToTitle(1), true);
  assert.equal(p1.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on the handoff');

  const p2 = handoffHost(2);
  assert.equal(p2.c.handoffSplashToTitle(1), true);
  assert.equal(p2.c.screen, 'title', 'the title installs either way');
  assert.deepEqual(
    p2.notices, ['타이틀 화면입니다. 시작하면 이야기가 재생됩니다.'],
    'pack 2 still announces the handoff',
  );
});

// -------------------------------------------------- fresh commit publish
function freshHost(pack) {
  const notices = [];
  const staged = {
    startNewGame() { this.started = true; },
    snapshot: () => ({ mapId: 105, wait: 'loader' }),
    started: false,
  };
  const el = () => ({ hidden: false });
  const c = vm.createContext({
    GAME_PACK: { id: pack }, request: 1,
    gate: { issue: () => 1, isCurrent: () => true },
    pendingFreshCommit: { stagedSession: staged },
    halt: null, lastSnap: null, lastMapId: null, pageIndex: 0, pagesCache: { key: null, pages: [] },
    lastGeometry: null, pendingActions: [], menuRepaintWanted: null,
    lastDialogueKey: null, portraits: { reset: noop }, placedSprites: { reset: noop },
    lastPlacedMapId: null, revealShown: 0, paused: false,
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    terminalOccurrence: 1, playtimeMs: 123, lastPlaytimeTick: 456,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
    minimapController: { forceClose: noop }, lastPanelSig: 'x',
    screen: 'title', titleBtn: el(), startBtn: el(), newcycleBtn: el(), pauseBtn: el(),
    syncChrome: noop, notify: (message) => notices.push(String(message)),
    dialogueKeyOf: () => null, ensureTrack: noop, trackKeyFor: () => 'bgm:1',
    pauseWithBoundary: (error) => { throw error; }, INSPECT: false,
  });
  loadFunctionsFresh(c);
  return { c, staged, notices };
}

function loadFunctionsFresh(c) {
  vm.runInContext(fnSource('commitPendingFreshCommit'), c);
}

test('fresh-commit publish writes no status sentence in pack 1, keeps it in pack 2', () => {
  const p1 = freshHost(1);
  p1.c.commitPendingFreshCommit();
  assert.equal(p1.staged.started, true, 'the staged session still publishes');
  assert.deepEqual(p1.notices, [], 'pack 1 announces nothing on publish');

  const p2 = freshHost(2);
  p2.c.commitPendingFreshCommit();
  assert.equal(p2.c.session, p2.staged, 'the staged session still publishes (packs 2-6 publish without startNewGame)');
  assert.deepEqual(p2.notices, [
    '이야기를 시작합니다…',
    '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.',
  ], 'pack 2 still announces the publish');
});
});

// --- tests/rop1-s06-zero-touch-original.test.js ---
await __suiteDescribe("rop1-s06-zero-touch-original", async () => {
// MainFrame_setTouchPoint 0x4df20/0x4df24 and the timed variant
// 0x4e15c..0x4e164 refuse replacement only for stored X > 0 in APK.
// Approved ROP1-B20 (S06-07): port refuses replacement for stored X >= 0.
for (const firstX of [0, 1, 50]) {
  test(`Approved ROP1-B20 (S06-07): room first X=${firstX} refuses subsequent touch replacement`, () => {
    const input = new NativeCursorInput();
    assert.equal(input.queuePoint({ x: firstX, y: 390 }), true);
    assert.equal(input.queuePoint({ x: 99, y: 200 }), false);
    assert.deepEqual(input.takePoint(), { x: firstX, y: 390 });
    assert.equal(input.takePoint(), null);
    const zero = new NativeCursorInput();
    zero.queuePoint({ x: 0, y: 200 });
    assert.deepEqual(zero.takePoint(), { x: 0, y: 200 }, 'X=0 alone is a consumable point');
  });

  for (const [id, name] of [[0, 'Wall'], [2, 'Puzzle'], [3, 'Slate'], [4, 'Lock'], [5, 'Lock'], [6, 'Lock']]) {
    test(`Approved ROP1-B20 (S06-07): mini${id} first X=${firstX} refuses subsequent touch replacement`, () => {
      const controller = createMiniGameController(createMiniGame(id), {
        nativeKeyRender: true, now: () => 1000,
        scheduler: { requestFrame: () => 1, cancelFrame() {} },
      });
      assert.equal(controller[`queueNative${name}Point`]({ x: firstX, y: 390 }), true);
      assert.equal(controller[`queueNative${name}Point`]({ x: 99, y: 200 }), false);
      // S24-01: lock queued points carry their admitting pointer id. One
      // normalisation (missing pointerId is 1, as in the gesture gate).
      const expected = [4, 5, 6].includes(id) ? { x: firstX, y: 390, pointerId: 1 } : { x: firstX, y: 390 };
      assert.deepEqual(controller[`_pendingNative${name}Point`], expected);
      controller.destroy();
    });
  }
}

// EventMgr_checkTouchPoint stores one MainFrame point. routeCanvasPointer
// (app.js, the production ingress) keeps pending X>=0. MainFrame_setTouchPoint
// 0x4df20/0x4df24 protects only X>0.
function eventHost() {
  const h = makeS05Host({ pack: 1, script: '25ff070e02', strings: [{ id: 7, text: 'Line' }] });
  Object.assign(h.c, {
    nativeTitleReturnOwnsInput: () => false, noteGameTouchForGhostClick() {},
    backGestureInstalled: false, isFrameErrorVisible: () => false,
    isChoiceSoftkeyPoint, choiceOwnerLive: () => false, INSPECT: false,
    lastGeometry: null, dismissPopupOfType() {},
    runAction: (_label, run) => run(h.c.request),
    audioOwner: { markNativeRoomReturn() {} },
    tickDialogueReveal() {},
  });
  loadExpressions(h.c, ['LEFT_SOFTKEY_ZONE']);
  loadFunctions(h.c, ['routeCanvasPointer', 'eventZoneTapDecision', 'isLeftSoftkeyPoint']);
  return h;
}

test('Approved ROP1-B20 (S06-07): EventMgr routeCanvasPointer keeps pending X=0', () => {
  const h = eventHost();
  const tap = (x, y) => h.c.routeCanvasPointer({ x, y }, pointer(7, x, y, true));
  tap(0, 100);
  assert.equal(h.session.nativeEventPoint.x, 0);
  assert.equal(h.session.nativeEventPoint.y, 100);
  tap(50, 150);
  assert.equal(h.session.nativeEventPoint.x, 0, 'routeCanvasPointer rejects replacement of X=0');
  assert.equal(h.session.nativeEventPoint.y, 100);
});

// MiniGame ID1 queueNativeDryerPoint (controller.js). MainFrame_setTouchPointTime
// 0x4e15c stores while X<=0. Approved ROP1-B20 keeps the first X>=0 point.
for (const firstX of [0, 1, 50]) {
  test(`Approved ROP1-B20 (S06-07): dryer first X=${firstX} refuses subsequent touch replacement`, () => {
    const controller = createMiniGameController(createMiniGame(1), {
      nativeDryerInput: true, now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      assert.equal(controller.queueNativeDryerPoint({ x: firstX, y: 390 }), true);
      assert.equal(controller.queueNativeDryerPoint({ x: 99, y: 200 }), false);
      // S24-01: queued points carry their admitting pointer id (missing is 1, as in the gate).
      assert.deepEqual(controller._pendingNativeDryerPoint, { x: firstX, y: 390, pointerId: 1 });
    } finally { controller.destroy(); }
  });
}
});

// --- tests/rop1-s07-boot-status.test.js ---
await __suiteDescribe("rop1-s07-boot-status", async () => {
/** S07-02: enterStartupSplash clears pack-1 #status at native startup.
 * LoadFrame_Render 0x4d574 fills black for load types 2/3 with no text;
 * HandsOnFrame_Render 0x490cc draws two logos with no text; the boot-fetch
 * sentence "자료를 불러오는 중입니다…" exists in neither the ELF nor the VFS.
 * The loading text is a web adaptation only while assets download (S24-08),
 * so the native startup sequence begins with an empty #status. Packs 2-6
 * keep the old text.
 */

function runSplash(packId) {
  let removed = 0;
  const bootEl = {
    remove() { removed += 1; },
  };
  const statusEl = { textContent: '자료를 불러오는 중입니다…' };
  const sandbox = {
    document: {
      getElementById: (id) => (id === 'boot-loading' ? bootEl : id === 'status' ? statusEl : null),
    },
    createStartupSplash: () => ({ retired: false }),
    paintStartupLoader: () => {},
    renderer: { invalidate() {} },
    syncChrome: () => {},
    statusEl,
    halt: false,
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(`
    var splash = null;
    var splashArt = null;
    var splashTitleReady = false;
    var splashShownThisBoot = false;
    var lastSplashTick = 0;
    var screen = 'loading';
    var titleFrame = 0;
    var titleBlinkTick = 0;
    var lastPanelSig = null;
    var startBtn = { disabled: false };
    var GAME_PACK = { id: ${packId} };
    function gameTouchClock() { return 0; }
    ${fnSource('enterStartupSplash')}
    enterStartupSplash(1);
    var __screen = screen;
  `, context);
  return { removed, status: statusEl.textContent, screen: vm.runInContext('__screen', context) };
}

describe('S07-02 stale boot status', () => {
  it('pack 1: #status is empty when the native splash begins', () => {
    const result = runSplash(1);
    assert.equal(result.removed, 1, 'the boot text is removed');
    assert.equal(result.status, '', 'status line carries nothing the frame shows');
    assert.equal(result.screen, 'splash', 'the splash takes over');
  });

  it('packs 2-6: #status text is kept', () => {
    const result = runSplash(2);
    assert.equal(result.status, '자료를 불러오는 중입니다…', 'packs 2-6 keep the seed text');
  });
});
});

// --- tests/rop1-s07-numpad5-title-confirm.test.js ---
await __suiteDescribe("rop1-s07-numpad5-title-confirm", async () => {
  const menuDocument = __imp_1_menuDocument;
// Pack 1 host phone-key admission and the title-menu routing of the same key.
//
// MainActivity.toWipiKey (classes.dex code_item 0x3d634) maps KEYCODE_5 (12)
// to ASCII '5' (0x35) and KEYCODE_DPAD_CENTER (23) / KEYCODE_ENTER (66) to
// -5. MenuFrame_KeyPressed 0x51fdc confirms on ASCII '5' (0x51ff0 -> 0x5203c
// -> MenuFrame_select 0x51f54); its row 0 enters NewGame_SetElementFunc
// (0x51f8c -> 0x59ed4). The browser numpad is the host stand-in for the phone
// digit keys (host decision: PC numpad direction 2 = DOWN, 8 = UP), so a
// physical Numpad5 with NumLock off (Chromium key='Clear', code='Numpad5')
// must reach the menu as the same phone '5', not as the title-only wildcard.

const NUMPAD5_NUMLOCK_OFF = { key: 'Clear', code: 'Numpad5', location: 3 };
const SHIFT_DIGIT8_STAR = { key: '*', code: 'Digit8', shiftKey: true };
const SHIFT_DIGIT3_POUND = { key: '#', code: 'Digit3', shiftKey: true };

function mounted(pack1CodeKeys) {
  const doc = menuDocument();
  const container = doc.createElement('div');
  const controller = createNativeTitleMenu({ endings: [0, 0, 0] });
  controller.skipTitleGate();
  controller.pressKey('ok'); // title -> main (row 0 selected)
  const mount = mountNativeTitleMenu(doc, container, controller, { pack1CodeKeys });
  return { controller, mount, stage: container.children[0] };
}

test('S07-R8-02: the phone-key gate and the title router agree on Numpad5', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 queues exactly the keys toWipiKey
  // accepts; the port's phone-key gate is the same admission boundary.
  assert.equal(isPhoneKeyEvent(NUMPAD5_NUMLOCK_OFF), true);
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF, true), 'ok',
    'pack 1 normalizes the physical numpad code to the phone digit 5');
  assert.equal(keyForEvent(NUMPAD5_NUMLOCK_OFF), 'any',
    'packs 2-6 keep the event.key-only mapping');
  // MainActivity.toWipiKey 0x3d634 maps KEYCODE_STAR (17) -> 0x2a ('*') and
  // KEYCODE_POUND (18) -> 0x23 ('#'); MenuFrame_KeyPressed 0x51fdc ignores
  // both (0x52008). Shift+8 on Digit8 must stay the '*' wildcard, never 'up'.
  assert.equal(keyForEvent(SHIFT_DIGIT8_STAR, true), 'any',
    'typed star on Digit8 stays the wildcard, never UP');
  assert.equal(keyForEvent(SHIFT_DIGIT3_POUND, true), 'any',
    'typed pound on Digit3 stays the wildcard');
});

test('S07-R8-02: Numpad5 with NumLock off confirms main row 0 and the New-game row 0', () => {
  const h = mounted(true);
  try {
    assert.equal(h.controller.state.view, 'main');
    const first = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(first.defaultPrevented, true);
    assert.equal(h.controller.state.view, 'new', 'row 0 opens the New-game submenu');
    const second = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(second.defaultPrevented, true);
    assert.equal(h.controller.state.view, 'confirm', 'row 0 opens its confirmation');
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: numpad 8/2 keep the approved PC direction and 4/6 stay lateral', () => {
  const h = mounted(true);
  try {
    h.stage.fire('keydown', { key: 'ArrowUp', code: 'Numpad8', location: 3 });
    assert.equal(h.controller.state.mainSelected, 4, 'numpad 8 is UP');
    h.stage.fire('keydown', { key: 'ArrowDown', code: 'Numpad2', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'numpad 2 is DOWN');
    h.stage.fire('keydown', { key: 'ArrowLeft', code: 'Numpad4', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'left is ignored in main');
    h.stage.fire('keydown', { key: 'ArrowRight', code: 'Numpad6', location: 3 });
    assert.equal(h.controller.state.mainSelected, 0, 'right is ignored in main');
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: packs 2-6 keep the wildcard for a NumLock-off Numpad5', () => {
  const h = mounted(false);
  try {
    const event = h.stage.fire('keydown', { ...NUMPAD5_NUMLOCK_OFF });
    assert.equal(event.defaultPrevented, false);
    assert.equal(h.controller.state.view, 'main');
    assert.equal(h.controller.state.mainSelected, 0);
  } finally {
    h.mount.unmount();
  }
});

test('S07-R8-02: Shift+8 (*) stays inert in title main and body-focus keydown confirms Numpad5', () => {
  const h = mounted(true);
  try {
    const starStage = h.stage.fire('keydown', { ...SHIFT_DIGIT8_STAR });
    assert.equal(starStage.defaultPrevented, false);
    assert.equal(h.controller.state.view, 'main');
    assert.equal(h.controller.state.mainSelected, 0, 'Shift+8 does not move selection 0 -> 4 on stage');
  } finally {
    h.mount.unmount();
  }

  // Production src/app.js body-focus title keydown route (app.js:18355).
  const menu = createNativeTitleMenu({ endings: [0, 0, 0] });
  menu.skipTitleGate();
  menu.pressKey('ok'); // title -> main (row 0)
  const context = vm.createContext({
    GAME_PACK: { id: 1 }, screen: 'title', titleMenu: menu, splash: null,
    session: null, lastSnap: null, request: 0, lastPanelSig: null,
    pack1InputLive: () => true, nativeTitleReturnOwnsInput: () => false,
    nativeTitleDismissOwnsInput: () => false, nativeTitleContinueOwnsInput: () => false,
    deleteNoticeBodyKeyRoute: () => null,
    keyForEvent, isNativeActivatableTarget, isEditingTarget, isPhoneKeyEvent,
    unlockAudio() {}, toggleSoundMuted() {}, toggleFullscreen() {},
    rankingOverlay: null, exitOverlay: null, secondary: null,
    ackFocusedItemNoticeEnter: () => false, ackFocusedCombineInstructionEnter: () => false,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    refreshTitleMount() {}, syncChrome() {}, syncTitleDestinationMusic() {},
    requestTitlePaint() {}, handleTitleIntent() { return null; },
  });
  loadFunctions(context, ['keyActionFor', 'isEditableKeyTarget', 'dispatchTitleKey']);
  const handle = vm.runInContext(`(${listenerSource('keydown', 'nativeConfirmRepeat')})`, context);
  const fireBody = (spec) => {
    const event = {
      ...spec, target: { tagName: 'BODY' }, cancelable: true,
      ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
      defaultPrevented: false, repeat: false,
      preventDefault() { this.prevented = true; }, stopPropagation() {},
    };
    handle(event);
    return event;
  };

  fireBody(SHIFT_DIGIT8_STAR);
  assert.equal(menu.state.view, 'main');
  assert.equal(menu.state.mainSelected, 0, 'Shift+8 on body leaves main selection at 0');

  const first = fireBody(NUMPAD5_NUMLOCK_OFF);
  assert.equal(first.prevented, true);
  assert.equal(menu.state.view, 'new', 'body-focus Numpad5 confirms main row 0 -> new');
  const second = fireBody(NUMPAD5_NUMLOCK_OFF);
  assert.equal(second.prevented, true);
  assert.equal(menu.state.view, 'confirm', 'body-focus Numpad5 confirms new row 0 -> confirm');
});
});
