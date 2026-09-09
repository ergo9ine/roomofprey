// S21-V02: a same-Render 0-opcode hotspot event resets MainFrame._iFrame.
//
// Native ground truth (libroomofprey1.arm32):
// - Cursor_doingOkKey 0x309e4: at 0x30a1c..0x30a20 calls EventMgr_OnEventMsgOkKey
//   0x394e8, which queues the matched function and calls EventMgr_tickEvent 0x39510.
// - EventMgr_tickEvent 0x39510: at 0x3960c calls EventMgr_tick 0x39380; when the
//   function has no yielding opcode the tick returns 0 and 0x39654 calls
//   EventMgr_endEvent 0x3800c plus GameFrame_SetElementFunc in the same Render.
// - EventMgr_endEvent 0x3800c -> EventMgr_initTemp 0x37f64 -> EventMgr_initTextBox
//   0x36000, which at 0x36088 calls MainFrame_Get 0x5693c and at 0x360b4 stores 0
//   into MainFrame._iFrame. That shifts EventMgr_drawDnArrow 0x36114 (%6) and
//   portrait lip-sync (%3) in the room.
// The port now applies the same reset (gameFrame, flashlightPhase, lastDialogueKey,
// portraits) when finishNativeCursorPaint dispatches an instant event that is idle
// again in the same room. The tick began idle, so gameStep's retiredEvent branch
// never runs for this case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { setSwitchEvent } from '../src/game/state.js';
import { createProfile, importProfile } from '../src/game/profile.js';
import { isUnconfirmedChoiceSnapshot, shortMenuLeafFor } from '../src/game/native-choice-host.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { createBitmapFont } from '../src/render/font.js';
import { describeCommonNoticeDraw, paintCommonNotice } from '../src/render/native-common-notice.js';
import * as rendererModule from '../src/render/renderer.js';
import * as cursorModule from '../src/render/native-cursor.js';
import * as catalogModule from '../src/resources/catalogs.js';
import * as quick from '../src/ui/native-quicksave.js';
import { isOrdinaryPopupAckEvent } from '../src/ui/native-acquisition.js';
import { isNativeActivatableTarget } from '../src/ui/native-title-menu.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { QUICK_SLOT, canSaveAt, fingerprintOf, saveGame } from '../src/storage/saves.js';
import { installHostInputState } from './helpers/host-input-source.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { loadDialogueChoiceModules } from '../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import {
  catalogCharacterData,
  extractRoomHost,
  makeRecordingRenderer,
  makeRoomHost,
} from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

async function loadTrackedRoomModules(repoRoot) {
  const m = await loadDialogueChoiceModules(repoRoot);
  m.renderer = rendererModule;
  m.cursor = cursorModule;
  m.catalog = catalogModule;
  m.spritesJson = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/sprites.json'), 'utf8'));
  m.catalogs = m.catalog.loadCatalogs(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/catalogs.json'), 'utf8')));
  m.bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/font.json'), 'utf8')));
  const rawManifest = JSON.parse(readFileSync(resolve(repoRoot, 'public/assets/manifest.json'), 'utf8'));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  m.fingerprint = fingerprintOf(rawManifest);
  m.originalContext = {
    mapsJson: m.mapsJson,
    spritesJson: m.spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(m),
  };
  return m;
}

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadTrackedRoomModules(root);
const roomHost = extractRoomHost(source);
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const keydownNode = ast.body.find((n) => n.type === 'ExpressionStatement'
  && n.expression.type === 'CallExpression'
  && n.expression.callee.type === 'MemberExpression'
  && n.expression.callee.object.name === 'document'
  && n.expression.callee.property.name === 'addEventListener'
  && n.expression.arguments[0]?.value === 'keydown');
assert.ok(keydownNode, 'top-level gameplay keydown listener exists');
const keydownSource = source.slice(keydownNode.expression.arguments[1].start, keydownNode.expression.arguments[1].end);

const extraHostSource = extractHostFunctions(source, [
  'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame',
  'currentNativeCursorOwner', 'queueNativeWorldPoint', 'consumeNativeWorldPoint',
  'processNativeCursorInput', 'syncNativeCursorMovementMode', 'nativeCursorPaintReceipt',
  'finishNativeCursorPaint', 'confirmAt', 'consumeEntryEffects', 'moveSessionCursor',
  'tapUsesItem', 'shouldPauseTimerOnConfirm', 'advanceInput',
  'releaseNativeRoomKey', 'resetActorAction', 'cycleItemAction',
  'frameLoop', 'nextTickAnchor', 'startTimer', 'stopTimer', 'pauseTimer', 'resumeTimer',
  'shouldResumeTimer', 'timerRemainingMs', 'tickTimer', 'finishNativeRoomTimerPaint',
  'gameTouchClock', 'requestQuickSave', 'processQuickSaveOpen', 'processQuickSaveRender',
  'quickSaveIsCurrent', 'pendingQuickSaveIsCurrent', 'failQuickSave', 'quickSaveOwnsInput',
  'quickSavePhase', 'requestQuickSavePaint', 'ackQuickSave', 'stampQuickSavePaint',
  'quickSaveRetryDue', 'saveToSlot', 'keyContextAllows', 'openReferenceShortcut',
  'openNativeMenu', 'commitNativeMenuOpen', 'closeNativeMenuSilent', 'nativeMenuArtAvailable',
  'composeMenuFrame',
  'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
  'pack1InputLive', 'dispatchHudAction', 'routeCanvasPointer', 'mapTitleText', 'menuUiText',
]).source;

const noop = () => {};

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function drainOpeningToIdle(session) {
  let guard = 0;
  while ((session.wait !== null || session.funcQueue.length > 0) && guard++ < 400) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      session.tick();
      if (session.wait !== 'loader') session.didRender();
    }
  }
  assert.equal(session.wait, null, 'map reached room idle');
}

function makeMenuDouble() {
  let state = { open: false, epoch: 0, rev: 0, tab: 0, leaf: false, notice: null, choiceRef: false };
  return {
    isOpen: () => state.open,
    snapshot: () => ({ ...state }),
    open(tab = 0) {
      state = { ...state, open: true, tab, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    close() {
      state = { ...state, open: false, leaf: false, epoch: state.epoch + 1, rev: state.rev + 1 };
    },
    syncExternal() {},
    setBagSel() {},
  };
}

function makeHost({ mapId = 0 } = {}) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const { ctx: c } = makeRoomHost(roomHost, modules, dims.w, dims.h);
  const session = new GameSession({ ...modules.originalContext });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];
  const menu = makeMenuDouble();

  Object.assign(c, modules.actions, quick, {
    GAME_PACK: session.gamePack,
    session,
    maps: session.mapsById,
    sprites: modules.sprites,
    catalogs: modules.catalogs,
    getUiText: catalogModule.getUiText,
    imageDimensions: modules.originalContext.imageDimensions,
    fingerprint: modules.fingerprint,
    QUICK_SLOT,
    localStorage,
    saveGame,
    canSaveAt,
    describeCommonNoticeDraw,
    paintCommonNotice,
    hitTestHudBottom,
    isUnconfirmedChoiceSnapshot,
    shortMenuLeafFor,
    isOrdinaryPopupAckEvent,
    isNativeActivatableTarget,
    isPhoneKeyEvent,
    ackFocusedItemNoticeEnter: () => false,
    ackFocusedCombineInstructionEnter: () => false,
    isEditableKeyTarget: () => false,
    lastSnap: session.snapshot(),
    lastMapId: mapId,
    request: 1,
    screen: 'game',
    splash: null,
    titleMenu: null,
    appHidden: false,
    paused: false,
    halt: false,
    mg: null,
    secondary: null,
    terminalGo: null,
    nativeCursorOwner: null,
    pendingActions: [],
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuitSave: null,
    pendingRoomTimerResume: null,
    menuAcquireQueue: [],
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    menuRepaintWanted: null,
    miniLoaderOwner: null,
    gameTickMs: 55,
    gameFrame: 7,
    lastTick: 1000,
    lastPlaytimeTick: 1000,
    lastMenuTick: 0,
    playtimeMs: 2500,
    menuTickCount: 0,
    MENU_CADENCE_MS: 50,
    lastGeometry: null,
    armedUseSlot: null,
    useCursorArmed: false,
    profile: createProfile(),
    mergeProfile: (_prev, exported) => importProfile(exported),
    loadProfile: () => createProfile(),
    storeProfile: noop,
    timerRun: { running: true, minutes: 10, endsAt: 601000, remainingMs: 600000, runningRemainingMs: 600000, bankedElapsedMs: 0 },
    timerExpired: false,
    Date: { now: () => now },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { queuedFrame = callback; return 1; },
    gate: { isCurrent: (token) => token === c.request },
    frameErrorOwnsGameplay: () => false,
    isFrameErrorVisible: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    ensureGameOverOwner: () => null,
    nativeMenu: menu,
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => notices.push(msg),
    playEffectSound: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
    notify: (msg) => notices.push(msg),
    focusCanvas: noop,
    paintSessionAcquisitionOverlay: async () => {},
    INSPECT: false,
    runAction: (_name, action) => action(c.request),
    takeOwnedAction: (action) => action,
    pauseWithBoundary: (error) => { throw error; },
    reportError: (error) => { throw error; },
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: () => 'painted',
    processNativeQuitSaveRender: () => true,
    acquireModelForPopup: () => null,
    resetOverviewPresentation: noop,
    closeSecondary: () => { c.secondary = null; },
    clearMenuDrafts: noop,
    ensureNativeMenuLayer: () => null,
    mountNativeMenuLayer: noop,
    syncNativeMenuLayer: Object.assign(() => {}, { coveredInert: new Set() }),
  });

  installHostInputState(c);
  vm.runInContext(extraHostSource, c);
  c.auditKeydown = vm.runInContext(`(${keydownSource})`, c);
  if (typeof c.createPortraitTracker === 'function') {
    c.portraits = c.createPortraitTracker({ nativePack1: true });
  }

  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const rec = makeRecordingRenderer(modules);
  const composeRec = makeRecordingRenderer(modules);
  rec.renderer.setFont(modules.bitmapFont);
  rec.renderer.composeCanvas = composeRec.renderer.canvas;
  rec.renderer.compositionFrame = () => rec.renderer.composeCanvas;
  c.renderer = rec.renderer;

  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const task = origRenderGame(...args);
    pending.push(task);
    return task;
  };

  c.requestAnimationFrame(c.frameLoop);

  const flush = async () => {
    while (pending.length) await Promise.all(pending.splice(0));
  };
  const frame = async (time) => {
    now = time;
    assert.equal(typeof queuedFrame, 'function', `expected queued RAF at ${time}`);
    const callback = queuedFrame;
    queuedFrame = null;
    callback(time);
    await flush();
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return { c, session, menu, notices, frame, flush, tapCanvas, setTime: (time) => { now = time; } };
}

function worldTap(session, mapId, wx, wy) {
  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === mapId);
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[mapEntry.imageId].w,
    modules.originalContext.imageDimensions[mapEntry.imageId].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  return modules.viewport.worldToScreen(wx, wy, geom);
}

test('S21-V02: Map 5 zone event 3 (function 8, 0-opcode) zeroes gameFrame in the dispatching Render', async () => {
  const h = makeHost({ mapId: 5 });
  setSwitchEvent(h.session.game, 37, 1);
  h.session.drainEffects();
  // Tap world (13, 25) hits Map 5 zone event 3 (zone box 6..21, 18..32).
  h.tapCanvas(worldTap(h.session, 5, 13, 25));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  await h.frame(1165); // paints examine 2/4
  await h.frame(1220); // paints examine 3/4
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(h.session.wait, null);
  assert.equal(isRoomIdle(h.session.snapshot()), true);

  // Seed the per-event phases the native initTextBox zeroes.
  let portraitResets = 0;
  const origReset = h.c.portraits.reset;
  h.c.portraits.reset = () => { portraitResets += 1; return origReset.call(h.c.portraits); };
  h.c.gameFrame = 8;
  h.c.flashlightPhase = 2;
  h.c.lastDialogueKey = '5:0:0:0:sentinel';

  await h.frame(1275); // paints examine 4/4 and dispatches function 8 (0-opcode, ends at once)
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'function 8 ended inside the same dispatch');
  assert.equal(h.c.gameFrame, 0, 'EventMgr_initTextBox 0x360b4 zeroes MainFrame._iFrame in the dispatching Render');
  assert.equal(h.c.flashlightPhase, 0, 'Approved ROP1-B234 phase resets with the counter');
  assert.equal(h.c.lastDialogueKey, null, 'dialogue key resets with the counter');
  assert.equal(portraitResets, 2, 'gameStep sentinel + same-Render instant reset both call portraits.reset');

  // The next dialogue starts from phase 0: one more Process makes gameFrame 1
  // (EventMgr_drawDnArrow 0x36114 bounces when _iFrame % 6 == 1 on its first frame).
  await h.frame(1330);
  assert.equal(h.c.gameFrame, 1, 'next dialogue first arrow bounce falls on its first frame');
});

test('S21-V02 control: an ordinary Map 0 door event does not reset at dispatch, only at retire', async () => {
  const h = makeHost({ mapId: 0 });
  h.tapCanvas(worldTap(h.session, 0, 80, 105));
  await h.frame(1055);
  await h.frame(1110);
  await h.frame(1165);
  await h.frame(1220);
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  h.c.gameFrame = 8;
  h.c.flashlightPhase = 2;

  await h.frame(1275); // dispatches door event 2 (not instant, stays busy)
  assert.notEqual(h.session.wait, null, 'ordinary door event stays busy after dispatch');
  assert.notEqual(h.c.gameFrame, 0, 'no same-Render reset for a yielding function');
  const afterDispatch = h.c.gameFrame;
  // While the yielding event is busy, the counter keeps advancing (never zeroed
  // at dispatch); the existing retiredEvent path still zeroes it when the
  // event later finishes.
  await h.frame(1330);
  await h.frame(1385);
  assert.notEqual(h.c.gameFrame, 0, 'yielding event does not zero at dispatch or while busy');
  assert.ok(h.c.gameFrame > afterDispatch, 'MainFrame keeps counting while the ordinary event runs');
});
