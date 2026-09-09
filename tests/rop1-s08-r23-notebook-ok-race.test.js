// Round 23 S08 notebook/OK race (Approved ROP1-B253 / S08-Y02 and S08-Y05).
//
// Native ground truth (libroomofprey1.arm32):
// - GameFrame_KeyProcess 0x3d784 tests only _iKeyCode != -9999 and
//   getCameraState() == 0 (0x3d7a4..0x3d7b4). CLR/MENU/7/9 reach 0x3d8f4:
//   GameFrame_TimerPause(1) 0x3d0cc, GameFrame_PlaytimePause(1) 0x3d6d8,
//   GMenuFrame_OnMsgGameMenu 0x3b2b8, with no running-cursor-OK check.
// - GMenuFrame_Initialize 0x3b208 tail-calls MyTimer_setFrameRateMenu
//   0x56760 (20 fps). Every notebook Render draws the room
//   (GMenuFrame_drawMap 0x3b030 -> drawMap 0x4fb38 -> Cursor_drawCursor
//   0x30a98); when the motion-1 counter reaches SS_getMaxFrame
//   (0x30be4..0x30c08) it tails into Cursor_doingOkKey 0x309e4 ->
//   EventMgr_OnEventMsgOkKey 0x394e8; EventMgr_OnMsgEvent 0x377f0 installs
//   the event owner without restoring the frame rate or resuming play time.
// - GameFrame_SetElementFunc 0x3dbbc -> MyTimer_setFrameRateDefault 0x56740
//   restores the selected room cadence; the next GameFrame_Process 0x3ddd8
//   resumes play time. The APK therefore runs the event at the notebook's
//   20 fps with play time frozen until it returns to GameFrame.
//
// Approved ROP1-B253 (S08-Y02) keeps the APK flow (the OK still completes
// under the notebook at the same paint) and corrects only what is lost:
// from that paint the event runs exactly like the same OK started from the
// room without a notebook (selected room cadence, play time running).
// S08-Y05: an event that ends at once must close the notebook like the APK
// (EventMgr_tickEvent 0x39654 -> GameFrame_SetElementFunc in the same tick),
// with the clocks resuming on the next room Process.
//
// This drives the production host: the real openNativeMenu /
// commitNativeMenuOpen / renderGame menu paint / sceneState.map.nativeCursorPaint
// / finishNativeCursorPaint / closeNativeMenuSilent / frameLoop / gameStep
// extracted from src/app.js, a real GameSession on the shipped maps, and a
// real RAF admission clock. The notebook's own pixel composition is doubled
// (preflight/commit), because this finding is about owner/cadence, not art.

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

/** Real Pack1 notebook owner state: only open/epoch/rev/tab, no paint. */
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
    // Notebook composition doubles: this finding owns ownership/cadence,
    // not the menu art. The room paint below is the real renderer.
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: () => 'painted',
    processNativeQuitSaveRender: () => true,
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

function doorTap(c, session) {
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[0].w,
    modules.originalContext.imageDimensions[0].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  return modules.viewport.worldToScreen(80, 105, geom);
}

async function runDoorConfirmation(h) {
  h.tapCanvas(doorTap(h.c, h.session));
  await h.frame(1055); // consumes the point and queues OK
  assert.equal(h.session.snapshot().cursor.x, 80);
  assert.equal(h.session.snapshot().cursor.y, 105);
  await h.frame(1110); // paint 1/4
  await h.frame(1165); // paint 2/4
  await h.frame(1220); // paint 3/4
  assert.equal(h.session.nativeCursorInput.confirmation?.mode, 'examine');
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(h.session.wait, null);
}

test('control: the same Map 0 door OK without a notebook starts the event at the selected room cadence with play time running', async () => {
  const h = makeHost({ mapId: 0 });
  await runDoorConfirmation(h);
  await h.frame(1275); // paint 4/4 dispatches the door event
  assert.notEqual(h.session.wait, null, 'door event 2 replaced the room');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.timerRun.running, false, 'Cursor_doingOkKey 0x30a44 TimerPause(1)');
  const before = h.c.playtimeMs;
  await h.frame(1330);
  await h.frame(1385);
  assert.ok(h.c.playtimeMs > before, 'play time advances during the event in the room control');
});

test('Approved ROP1-B253 (S08-Y02): a door OK completed under the notebook starts the event at the room cadence with the control timer/play-time state', async () => {
  const h = makeHost({ mapId: 0 });
  await runDoorConfirmation(h);

  // The player opens the notebook (CLR/MENU/7/9) while the OK motion runs.
  // GameFrame_KeyProcess 0x3d8f4..0x3d924 checks no cursor state.
  h.setTime(1240);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  assert.ok(h.c.pendingNativeMenuOpen, 'the menu key is admitted behind the running OK');

  await h.frame(1275); // Process commits the notebook; its Render completes the OK
  assert.equal(h.menu.isOpen(), false, 'the event replaced the notebook');
  assert.notEqual(h.session.wait, null, 'door event 2 started under the notebook paint');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs,
    'the event runs at the selected room cadence, not the notebook 50 ms');
  assert.equal(h.c.retainedNativePlaytimePaused, false,
    'play time runs during the event exactly as in the no-notebook control');
  assert.equal(h.c.timerRun.running, false, 'the gas timer stays paused during the event');

  const before = h.c.playtimeMs;
  await h.frame(1330);
  await h.frame(1385);
  assert.ok(h.c.playtimeMs > before, 'play time advances during the event');
});

test('S08-Y05: a notebook paint whose OK starts an instantly ending event closes the notebook and resumes the room clocks', async () => {
  const h = makeHost({ mapId: 5 });
  // Map 5 event 3 (zone 6,18,15,14) is selected only after its bit 37 is set
  // by the shipped event 10; function 8 has length 0 (EventMgr_tick empties
  // the queue and EventMgr_tickEvent 0x39654 installs GameFrame at once).
  setSwitchEvent(h.session.game, 37, 1);
  h.session.drainEffects();
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[modules.originalContext.mapsJson.maps.find((m) => m.id === 5).imageId].w,
    modules.originalContext.imageDimensions[modules.originalContext.mapsJson.maps.find((m) => m.id === 5).imageId].h,
    h.session.snapshot().camera.x,
    h.session.snapshot().camera.y,
  );
  h.tapCanvas(modules.viewport.worldToScreen(13, 25, geom));
  await h.frame(1055);
  await h.frame(1110);
  await h.frame(1165);
  await h.frame(1220);
  assert.equal(h.session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(h.session.snapshot().wait, null);

  h.setTime(1240);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1275); // Process commits the notebook; its Render dispatches the empty function

  assert.equal(h.menu.isOpen(), false, 'the instant event replaced the notebook (GameFrame_SetElementFunc)');
  assert.equal(isRoomIdle(h.session.snapshot()), true, 'the empty function ended inside the same dispatch');
  assert.equal(h.c.frameLoop.nativeTimer.period, h.c.gameTickMs, 'GameFrame cadence restored in that tick');

  await h.frame(1330); // next room Process resumes the clocks
  assert.equal(h.c.timerRun.running, true, 'GameFrame_Process 0x3dd68 resumes the gas timer');
  assert.equal(h.c.retainedNativePlaytimePaused, false, 'GameFrame_Process 0x3ddd8 resumes play time');
  const before = h.c.playtimeMs;
  await h.frame(1385);
  assert.ok(h.c.playtimeMs > before, 'play time advances again on the room cadence');
});

test('S08-Y05 control: a notebook opened with no running OK motion stays open at 20 fps and paused', async () => {
  const h = makeHost({ mapId: 0 });
  h.setTime(1050);
  assert.equal(h.c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1105); // Process commits the notebook
  assert.equal(h.menu.isOpen(), true);
  await h.frame(1155); // first notebook Render, no cursor completion
  assert.equal(h.menu.isOpen(), true, 'no OK dispatch -> the notebook stays open');
  assert.equal(h.c.frameLoop.nativeTimer.period, 50);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
});
