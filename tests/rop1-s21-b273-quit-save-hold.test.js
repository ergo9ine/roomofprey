// Approved ROP1-B273 (S21-V01, round 25): the notebook Quit-tab save must not be
// lost when a room confirmation completes inside QuitMenu_Render.
//
// Native ground truth (libroomofprey1.arm32):
// - QuitMenu_Select 0x5b958: confirming row 1 when _saveStep is 0/1 stores 3
//   (0x5b9d0 mov r3,#3; 0x5b9dc strb) and tail-calls setPopupMsg 0x516d8 with
//   RTGM 29 (저장중, width 80) at 0x5b9d4..0x5b9e4, without writing yet.
// - QuitMenu_Render 0x5bbe0 calls QuitMenu_ProcessSave 0x5b8d4 first (0x5bbe4),
//   then GMenuFrame_drawBack 0x3b07c -> drawMap -> Cursor_drawCursor 0x30a98 ->
//   Cursor_doingOkKey 0x309e4, then Menu_Draw and drawPopupMsg 0x51ab0.
// - QuitMenu_ProcessSave 0x5b8d4: step 3 -> 2 at 0x5b900..0x5b908 performs no
//   I/O; step 2 at 0x5b90c calls GameData_SaveGame 0x3be64, arms RTGM 30
//   (저장완료) at 0x5b914..0x5b91c, and sets _saveStep = 1 at 0x5b920.
// - QuitMenu_OnMsgMenu 0x5b80c stores 0 into _saveStep at 0x5b840 without
//   clearing _popMsg; a completion inside Render #1 replaces QuitMenu before
//   Render #2 ever writes.
//
// Approved ROP1-B273 extends the ROP1-B137 one-frame completion hold to the
// notebook Quit-tab save: while pendingNativeQuitSave is in phase 3 or 2 the
// owner-replacing room completion is held until GameData_SaveGame writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { createProfile, importProfile } from '../src/game/profile.js';
import { createNativeMenu } from '../src/ui/native-menu.js';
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
import { QUICK_SLOT, canSaveAt, fingerprintOf, saveGame, peekSave } from '../src/storage/saves.js';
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
  'quitMenuSave', 'processNativeQuitSaveRender', 'composeMenuFrame',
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
  const menu = createNativeMenu();
  const noticePaints = [];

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
    paintCommonNotice: (target, notice) => {
      paintCommonNotice(target, notice);
      noticePaints.push({ clock: now, text: notice.text, kind: menu.snapshot().noticeKind });
    },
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
    menuAcquireGen: 0,
    transferDraft: null,
    quickSaveGen: 0,
    quickSaveState: null,
    quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_RETRY_MS: 120,
    lastQuickRetry: 0,
    quitSaveGen: 0,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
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
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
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
    requestMenuPaint: noop,
    requestTitlePaint: noop,
    acquireModelForPopup: () => null,
    preflightMenuComposition: async () => ({
      status: 'ready',
      prepared: { epoch: menu.snapshot().epoch, rev: menu.snapshot().rev, tab: menu.snapshot().tab },
    }),
    beginOverviewMenuRender: () => true,
    commitMenuComposition: (prepared) => {
      c.menuPaintIdentity = {
        epoch: prepared?.epoch ?? menu.snapshot().epoch,
        rev: prepared?.rev ?? menu.snapshot().rev,
        seq: c.menuPaintIdentity.seq + 1,
      };
      return 'painted';
    },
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

  return { c, session, menu, notices, noticePaints, frame, flush, tapCanvas, setTime: (time) => { now = time; } };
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

test('Approved ROP1-B273 (S21-V01): 4-frame Map 0 door completion held on the Quit save first frame still writes and then runs the event', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 0, 80, 105));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 1);

  // Open the notebook while the 4-frame OK motion runs.
  h.setTime(1130);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  assert.ok(c.pendingNativeMenuOpen, 'the menu key is admitted behind the running OK');
  await h.frame(1165); // commits the notebook; its Render paints examine 2/4
  assert.equal(menu.isOpen(), true, 'notebook is open under the running OK');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 2);
  assert.equal(session.wait, null);
  await h.frame(1220); // notebook Render paints examine 3/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(menu.isOpen(), true);

  // Confirm Quit row 1 so the pending Quit save is staged before the final frame.
  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-4f' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave, 'Quit save staged');
  assert.equal(c.pendingNativeQuitSave.phase, 3);
  assert.equal(menu.snapshot().noticeKind, 'save-saving');
  assert.equal(peekSave(c.localStorage ?? h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

  // Save Render #1 (3 -> 2): presents saving only, holds the 4/4 completion.
  await h.frame(1275);
  assert.equal(c.pendingNativeQuitSave?.phase, 2, 'processNativeQuitSaveRender advanced 3 -> 2 without writing');
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null,
    'first QuitMenu_Render performs no I/O');
  assert.equal(session.wait, null, 'room event has not replaced the notebook before GameData_SaveGame');
  assert.equal(menu.isOpen(), true, 'held completion keeps the notebook open');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3, 'final confirmation frame is held');

  // Save Render #2 (2 -> 1): writes the pre-event checkpoint, then dispatches.
  await h.frame(1330);
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'checkpoint file must be written to QUICK_SLOT');
  assert.equal(saved.envelope.checkpoint.mapId, 0, 'saved checkpoint is Map 0 before the event');
  assert.equal(menu.snapshot().noticeKind, null, 'save-done notice retired with the notebook');
  assert.equal(menu.isOpen(), false, 'dispatched event replaced the notebook after the write');
  assert.notEqual(session.wait, null, 'door event 2 dispatched after checkpoint write');
  assert.equal(c.pendingNativeQuitSave, null, 'Quit save retired after the write');

  // The room event still runs afterwards.
  let t = 1330;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue', 'Map 0 door event runs normally after the Quit save');
});

test('Approved ROP1-B273 (S21-V01): 8-frame Map 1 foot confirmation held on the Quit save first frame still writes and then transitions', async () => {
  const h = makeHost({ mapId: 1 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 1, 120, 202));
  await h.frame(1055); // consumes point and queues OK
  for (let i = 1; i <= 6; i += 1) {
    await h.frame(1055 + i * 55); // advances foot 1/8..6/8
  }
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'foot');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
  assert.equal(session.mapId, 1);
  assert.equal(session.wait, null);

  h.setTime(1400);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1440); // commits the notebook; its Render paints foot 7/8
  assert.equal(menu.isOpen(), true);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
  assert.equal(session.wait, null);

  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-8f' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave);
  assert.equal(c.pendingNativeQuitSave.phase, 3);

  await h.frame(1495); // save Render #1 (3 -> 2), holds foot 8/8
  assert.equal(c.pendingNativeQuitSave?.phase, 2);
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  assert.equal(session.wait, null);
  assert.equal(menu.isOpen(), true);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7, 'final foot frame is held');

  await h.frame(1550); // save Render #2 (2 -> 1, write) then dispatches the edge
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'Map 1 checkpoint written before edge transition');
  assert.equal(saved.envelope.checkpoint.mapId, 1);
  assert.equal(menu.isOpen(), false);
  assert.equal(session.wait, 'mapEffect', 'edge transition event started after checkpoint write');

  let t = 1550;
  let guard = 0;
  while (session.mapId === 1 && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.mapId, 0, 'edge transition reaches Map 0 after the Quit save');
});

test('Approved ROP1-B273 (S21-V01) control: Quit save without a running confirmation saves as now', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, menu } = h;
  h.setTime(1050);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1105); // commits the notebook
  assert.equal(menu.isOpen(), true);
  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-control' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave);
  assert.equal(c.pendingNativeQuitSave.phase, 3);
  await h.frame(1155); // save Render #1 (3 -> 2)
  assert.equal(c.pendingNativeQuitSave?.phase, 2);
  assert.equal(peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  await h.frame(1210); // save Render #2 (2 -> 1, write)
  const saved = peekSave(h.c.localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'control Quit save writes without a running confirmation');
  assert.equal(saved.envelope.checkpoint.mapId, 0);
  assert.equal(c.pendingNativeQuitSave, null);
});

test('Approved ROP1-B273 (S21-V01) negative (round 25 review): Quit save interrupted by closeNativeMenuSilent in phase 3 leaves the room confirmation unheld', async () => {
  // QuitMenu_ProcessSave 0x5b8d4 holds _saveStep 3 -> 2 on Render #1 without
  // writing; the port must not let a stale phase 3/2 hold survive a menu close.
  const h = makeHost({ mapId: 0 });
  const { c, session, menu } = h;
  h.tapCanvas(worldTap(session, 0, 80, 105));
  await h.frame(1055); // consumes point and queues OK
  await h.frame(1110); // paints examine 1/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 1);

  h.setTime(1130);
  assert.equal(c.openNativeMenu(0, { keyboard: true }), true);
  await h.frame(1165); // commits the notebook; its Render paints examine 2/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 2);
  await h.frame(1220); // notebook Render paints examine 3/4
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(menu.isOpen(), true);

  c.secondary = { kind: 'quit', owner: { id: 'quit-b273-negative' } };
  await c.quitMenuSave();
  assert.ok(c.pendingNativeQuitSave, 'Quit save staged');
  assert.equal(c.pendingNativeQuitSave.phase, 3);

  // Interrupt before Render #1 through the production silent close.
  assert.equal(c.closeNativeMenuSilent(), true);
  assert.equal(menu.isOpen(), false);
  assert.equal(c.pendingNativeQuitSave, null, 'closed QuitMenu must clear pendingNativeQuitSave');

  // The final confirmation frame now dispatches through the ordinary idle render.
  await h.frame(1275);
  assert.notEqual(session.wait, null, 'room confirmation dispatches after the QuitMenu was closed');
});
