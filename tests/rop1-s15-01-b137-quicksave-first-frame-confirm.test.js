// Approved ROP1-B137 (S15-01, round 15): when a cursor OK-confirmation finishes
// during the FIRST quick-save frame, the checkpoint must still be written
// (QuitMenu_ProcessSave step 3 -> 2 -> GameData_SaveGame) and the normal saved
// notice presented before the event owner takes over.
//
// Native ground truth (libroomofprey1.arm32):
// - QuikSave_OnMsgOpen (0x5b774): sets _saveStep = 3 (0x5b780/0x5b794), calls
//   setPopupMsg(0, 0x1d, 0x50) (0x5b7a0), and installs QuikSave_Render via
//   MainFrame_ElementAt (0x5b7dc).
// - QuitMenu_ProcessSave (0x5b8d4): step 3 -> 2 (0x5b900..0x5b908) performs no
//   I/O; step 2 (0x5b90c..0x5b928) calls GameData_SaveGame (0x3be64), calls
//   setPopupMsg(0, 0x1e, 0x50), and sets _saveStep = 1.
// - QuikSave_Render (0x5b934): calls QuitMenu_ProcessSave (0x5b948), then
//   GameFrame_Render (0x5b94c -> drawMap 0x4f71c -> Cursor_drawCursor 0x30a98),
//   and tail-calls drawPopupMsg (0x51ab0 at 0x5b954) without reinstalling QuikSave.
// - Cursor_drawCursor (0x30a98): when confirmation state (+0x2c == 1) reaches
//   SS_getMaxFrame (0x30be4..0x30bfc), 0x30c08 tail-calls Cursor_doingOkKey
//   (0x309e4), which dispatches edge move (0x309b8) or EventMgr_OnEventMsgOkKey
//   (0x394e8 at 0x30a20), replacing QuikSave_Render in MainFrame_ElementAt.
// - In the APK, a confirmation finishing on the first QuikSave_Render (step 3 -> 2)
//   replaces QuikSave before step 2's GameData_SaveGame ever runs.
// - Approved ROP1-B137 holds the completing confirmation frame on the first
//   QuikSave_Render so step 2 writes the pre-event checkpoint and presents the
//   normal saved notice, while preserving S05-03 (retireQuickSaveOnCursorEvent)
//   for every subsequent frame.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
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
import { QUICK_SLOT, canSaveAt, fingerprintOf, loadGame, peekSave, saveGame } from '../src/storage/saves.js';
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
  'openNativeMenu', 'nativeTitleReturnOwnsInput', 'processNativeTitleReturn',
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
  assert.equal(session.wait, null, 'opening reached room idle');
}

function makeHost({ mapId = 0, customMapsJson = null } = {}) {
  const mapEntry = (customMapsJson ?? modules.originalContext.mapsJson).maps.find((m) => m.id === mapId);
  const dims = modules.originalContext.imageDimensions[mapEntry.imageId];
  const { ctx: c } = makeRoomHost(roomHost, modules, dims.w, dims.h);
  const session = new GameSession({
    ...modules.originalContext,
    ...(customMapsJson ? { mapsJson: customMapsJson } : {}),
  });
  session.loadMap(mapId);
  drainOpeningToIdle(session);
  session.drainEffects();

  let now = 1000;
  let queuedFrame = null;
  const localStorage = memoryStorage();
  const pending = [];
  const notices = [];
  const noticePaints = [];
  const frameErrors = [];
  const presents = [];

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
      noticePaints.push({ clock: now, text: notice.text, phase: c.quickSaveState?.phase ?? null });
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
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    canvas: { setAttribute: noop, focus: noop, dataset: {} },
    pack1Gesture: { pointerDown: () => ({ admitted: true, flushed: [] }) },
    noteGameTouchForGhostClick: noop,
    backGestureInstalled: false,
    unlockAudio: noop,
    hideFrameError: noop,
    showFrameError: (msg) => frameErrors.push(msg),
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
  const origPresent = c.renderer.present.bind(c.renderer);
  c.renderer.present = () => {
    origPresent();
    presents.push(now);
  };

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
  const key = (value, code) => {
    const event = {
      key: value,
      code,
      target: { tagName: 'BODY' },
      repeat: false,
      cancelable: true,
      defaultPrevented: false,
      preventDefault() { this.defaultPrevented = true; },
    };
    c.auditKeydown(event);
    return event;
  };
  const tapCanvas = (point) => {
    const event = { type: 'pointerdown', pointerType: 'touch', cancelable: true, preventDefault: noop };
    c.routeCanvasPointer(point, event);
    return event;
  };

  return {
    c,
    session,
    localStorage,
    notices,
    noticePaints,
    frameErrors,
    presents,
    frame,
    flush,
    key,
    tapCanvas,
    setTime: (time) => { now = time; },
  };
}

test('Approved ROP1-B137 (S15-01): shipped Map 0 door OK-confirmation finishing on the first quick-save frame writes the pre-event checkpoint, presents the saved notice, and then runs the door event', async () => {
  const h = makeHost({ mapId: 0 });
  const { c, session, localStorage } = h;

  // Aim at shipped Map 0's door hotspot (x=69..98, y=84..132 -> eventId 2) via real world-point touch.
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[0].w,
    modules.originalContext.imageDimensions[0].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  const doorTap = modules.viewport.worldToScreen(80, 105, geom);
  h.tapCanvas(doorTap);

  await h.frame(1055); // consumes point -> moves cursor onto door (80, 105) and queues OK
  assert.equal(session.snapshot().cursor.x, 80);
  assert.equal(session.snapshot().cursor.y, 105);
  assert.equal(session.wait, null);

  await h.frame(1110); // Process starts 4-frame examine confirmation; Render paints frame 1/4 -> advances to 1
  await h.frame(1165); // Render paints frame 2/4 -> advances to 2
  await h.frame(1220); // Render paints frame 3/4 -> advances to 3 (next paint completes confirmation!)
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'examine');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);
  assert.equal(session.wait, null);

  // Press '0' right before the Process that opens QuikSave so the confirmation's 4th frame
  // lands inside the FIRST QuikSave_Render (QuitMenu_ProcessSave 0x5b8d4 step 3 -> 2).
  h.setTime(1240);
  h.key('0', 'Digit0');
  assert.ok(c.pendingNativeQuickSave, 'Digit0 reserves pendingNativeQuickSave for next Process');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

  // First QuikSave frame: step 3 -> 2 presents '저장중' and holds the completing confirmation frame.
  await h.frame(1275);
  assert.ok(c.quickSaveState, 'Approved ROP1-B137 keeps quickSaveState alive across the first QuikSave frame');
  assert.equal(c.quickSaveState.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중']);
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null,
    'first QuikSave_Render (step 3 -> 2) still performs no I/O');
  assert.equal(session.wait, null, 'door event has not replaced the room before GameData_SaveGame');

  // Second QuikSave frame: step 2 -> GameData_SaveGame (0x3be64) writes pre-event Map 0 checkpoint,
  // presents '저장완료', finishes Cursor_doingOkKey (0x309e4) to start door event 2, and retires QuikSave (S05-03).
  await h.frame(1330);
  assert.deepEqual(h.frameErrors, []);
  const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'checkpoint file must be written to QUICK_SLOT');
  assert.equal(saved.envelope.checkpoint.mapId, 0, 'saved checkpoint is Map 0 before the event');
  assert.equal(saved.envelope.playtimeMs, 2500 + (1275 - 1000), 'saved playtime matches paused QuikSave open');
  assert.equal(saved.envelope.checkpoint.timerRemainingMs, 601000 - 1275, 'saved gas remainder matches paused QuikSave open');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료'], 'player sees normal saving -> saved notice');
  assert.ok(h.notices.some((msg) => msg.includes('저장 완료')), 'host emits normal saved notification');
  assert.equal(c.quickSaveState, null, 'S05-03 retires quickSaveState once the second frame dispatches the event');
  assert.equal(c.quickSaveOwnsInput(), false);
  assert.notEqual(session.wait, null, 'door event 2 dispatched after checkpoint write');

  // Restoring the written checkpoint resumes idle Map 0 cleanly.
  const restored = loadGame(localStorage, QUICK_SLOT, modules.originalContext, { fingerprint: modules.fingerprint });
  drainOpeningToIdle(restored.session);
  assert.equal(restored.mapId, 0);

  // Subsequent frames service EventMgr normally (camera glide -> door dialogue) without save acknowledgement.
  let t = 1330;
  let guard = 0;
  while (session.wait !== 'dialogue' && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.wait, 'dialogue', 'Map 0 door event runs normally after QuikSave retires');
  assert.ok(session.dialogue, 'door dialogue textbox is active');
});

test('Approved ROP1-B137 (S15-01): shipped Map 1 foot edge confirmation finishing on the first HUD-0 quick-save frame writes Map 1 before transitioning maps', async () => {
  const h = makeHost({ mapId: 1 });
  const { c, session, localStorage } = h;

  // Shipped Map 1 enables bottom edge (edgeMap[1] = event 2 -> loadMap(0)). Tap inside the bottom edge band so foot cursor confirms.
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[1].w,
    modules.originalContext.imageDimensions[1].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  const edgeTap = modules.viewport.worldToScreen(120, 202, geom);
  h.tapCanvas(edgeTap);

  await h.frame(1055); // consumes point -> moves cursor to bottom edge and queues OK
  for (let i = 1; i <= 6; i += 1) {
    await h.frame(1055 + i * 55); // advances 8-frame foot confirmation through frames 1..6
  }
  assert.equal(session.nativeCursorInput.confirmation?.mode, 'foot');
  assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
  assert.equal(session.mapId, 1);
  assert.equal(session.wait, null);

  // Tap the Pack-1 HUD '0' quicksave zone ([152,172] x [380,400]).
  // MainFrame_setTouchPoint 0x4df20 queues the HUD tap; the next Render (frame 7/8)
  // runs GameFrame_checkTouchPoint 0x3c700 to reserve pendingNativeQuickSave while
  // advancing confirmation 6 -> 7, so the following Process opens QuikSave on frame 8/8.
  h.setTime(1400);
  h.tapCanvas({ x: 160, y: 390 });
  await h.frame(1440);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
  assert.ok(c.pendingNativeQuickSave, 'HUD 0 zone reserves pendingNativeQuickSave on Render');

  await h.frame(1495); // First QuikSave frame: step 3 -> 2, holds foot confirmation 7/8
  assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);
  assert.equal(session.wait, null);

  await h.frame(1550); // Second QuikSave frame: writes Map 1 checkpoint, shows '저장완료', dispatches moveEdge(2)
  const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
  assert.ok(saved?.ok, 'Map 1 checkpoint written before edge transition');
  assert.equal(saved.envelope.checkpoint.mapId, 1);
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
  assert.equal(c.quickSaveState, null, 'S05-03 retires QuikSave after edge dispatch');
  assert.equal(session.wait, 'mapEffect', 'edge transition event started after checkpoint write');

  // Edge fade-out + loader transitions out of Map 1 back into Map 0 on subsequent frames.
  let t = 1550;
  let guard = 0;
  while (session.mapId === 1 && guard++ < 25) {
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.mapId, 0);
});

test('Approved ROP1-B137 (S15-01) & S05-03 guards: 1-frame item confirmation, non-first-frame retirements, and non-dispatching floor confirmations', async () => {
  // 1. Item cursor (1-frame icon confirmation) pending on the first QuikSave frame writes pre-use inventory first.
  {
    const orig0 = modules.originalContext.mapsJson.maps.find((m) => m.id === 0);
    const customMapsJson = {
      ...modules.originalContext.mapsJson,
      maps: modules.originalContext.mapsJson.maps.map((m) => (m.id === 0 ? orig0 : m)),
    };
    const h = makeHost({ mapId: 0, customMapsJson });
    const { c, session, localStorage } = h;
    session.game.itemSlots[0] = 1;
    c.cycleItemAction(true);
    c.currentNativeCursorOwner(true);
    session.nativeCursorInput.visualMode = 'item';
    session.nativeCursorInput.contact = { mode: 'item', hit: { kind: 'door', eventId: 2, index: 0 }, edge: 0 };
    session.nativeCursorInput.pressOk('item', 1);
    c.lastSnap = session.snapshot();

    h.key('0', 'Digit0');
    await h.frame(1055); // First QuikSave frame holds 1-frame item confirmation
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1110); // Second QuikSave frame writes checkpoint (with item 1 intact), paints '저장완료', then dispatches
    const saved = peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint });
    assert.ok(saved?.ok);
    assert.equal(saved.envelope.checkpoint.inventory[0], 1);
    // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
    assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
    assert.equal(c.quickSaveState, null);
  }

  // 2. S05-03 preserved on non-first frames: foot confirmation started earlier finishes during DONE dwell (frame 4 of QuikSave)
  //    without extra holds and without writing twice.
  {
    const h = makeHost({ mapId: 1 });
    const { c, session, localStorage } = h;
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[1].w,
      modules.originalContext.imageDimensions[1].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    h.tapCanvas(modules.viewport.worldToScreen(120, 202, geom));
    await h.frame(1055); // consumes point
    for (let i = 1; i <= 4; i += 1) {
      await h.frame(1055 + i * 55); // confirmation reaches 4/8
    }
    assert.equal(session.nativeCursorInput.confirmation?.frame, 4);

    h.key('0', 'Digit0');
    await h.frame(1330); // QuikSave frame 1 (step 3->2): non-final 4->5 advances naturally
    assert.equal(session.nativeCursorInput.confirmation?.frame, 5);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);

    await h.frame(1385); // QuikSave frame 2 (step 2->1): writes once, non-final 5->6 advances, stays in DONE
    assert.equal(session.nativeCursorInput.confirmation?.frame, 6);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);
    // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
    assert.equal(h.notices.filter((m) => m.includes('저장 완료')).length, 1);

    await h.frame(1440); // QuikSave frame 3 (DONE dwell): 6->7 advances, stays in DONE
    assert.equal(session.nativeCursorInput.confirmation?.frame, 7);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);

    await h.frame(1495); // QuikSave frame 4 (DONE dwell): 7->8 finishes, dispatches edge, S05-03 retires QuikSave
    assert.equal(c.quickSaveState, null);
    assert.equal(session.wait, 'mapEffect');
    // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
    assert.equal(h.notices.filter((m) => m.includes('저장 완료')).length, 1, 'still only one checkpoint write');
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
  }

  // 3. Empty-floor confirmation finishing on the first QuikSave frame completes natively on Frame 1
  //    (Cursor_doingOkKey 0x30a18 -> 0x30a48..0x30a60 calls setGCurMotion(-1, 0, 1) 0x2fc88 and clears latch
  //    without calling EventMgr or replacing QuikSave_Render 0x5b934 in MainFrame_ElementAt), then writes
  //    once on Frame 2 without repeating confirmation frame 3 and stays in DONE waiting for acknowledgement.
  {
    const h = makeHost({ mapId: 0 });
    const { c, session, localStorage } = h;
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[0].w,
      modules.originalContext.imageDimensions[0].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    // (160, 160) on Map 0 is empty floor (outside every door and zone).
    h.tapCanvas(modules.viewport.worldToScreen(160, 160, geom));
    await h.frame(1055);
    await h.frame(1110);
    await h.frame(1165);
    await h.frame(1220);
    assert.equal(session.nativeCursorInput.contact.hit, null);
    assert.equal(session.nativeCursorInput.contact.edge, 0);
    assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

    h.key('0', 'Digit0');
    await h.frame(1275); // Frame 1 completes 4/4 natively on empty floor, paints '저장중'
    assert.equal(session.nativeCursorInput.confirmation, null,
      'native no-event completion (Cursor_doingOkKey 0x30a18 -> 0x30a48..0x30a60) must not be held by ROP1-B137');
    assert.equal(session.nativeCursorInput.bankFrames.examine, 0,
      'setGCurMotion(-1, 0, 1) (0x2fc88) resets examine bank frame to 0 on Frame 1');
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1330); // Frame 2 writes once, paints '저장완료', draws ordinary idle examine frame -> stays DONE!
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
    assert.equal(session.nativeCursorInput.confirmation, null);
    assert.equal(session.nativeCursorInput.bankFrames.examine, 2,
      'Frame 2 draws ordinary idle examine cursor rather than repeating confirmation frame 3');
    assert.equal(session.wait, null);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE, 'no event dispatched -> QuikSave stays in DONE');
    assert.equal(c.ackQuickSave(), true, 'normal user acknowledgement closes DONE popup');
    assert.equal(c.quickSaveState, null);
  }

  // 4. Rejected-event hotspot confirmation finishing on the first QuikSave frame also completes natively on Frame 1
  //    (EventMgr_checkAndDoEvent 0x3943c -> EventMgr_checkEvent 0x392a8 returns 0 at 0x39468..0x39474 without calling
  //    EventMgr_tickEvent 0x39510 or EventMgr_OnMsgEvent 0x377f0, so QuikSave_Render remains installed).
  //    Approved ROP1-B270 (S02-04): Map 3 sprite 1 (event 18) no longer rejects
  //    ordinary examine after the wall-numbers fallback, so this case uses
  //    Map 19 zone event 8 (bare-hand queues nothing, item gets F7).
  {
    const h = makeHost({ mapId: 19 });
    const { c, session, localStorage } = h;
    const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === 19);
    const geom = modules.viewport.viewportGeometry(
      modules.originalContext.imageDimensions[mapEntry.imageId].w,
      modules.originalContext.imageDimensions[mapEntry.imageId].h,
      session.snapshot().camera.x,
      session.snapshot().camera.y,
    );
    h.tapCanvas(modules.viewport.worldToScreen(45, 35, geom));
    await h.frame(1055);
    await h.frame(1110);
    await h.frame(1165);
    await h.frame(1220);
    assert.deepEqual(session.nativeCursorInput.contact.hit, { kind: 'zone', index: 6, eventId: 8 });
    assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

    h.key('0', 'Digit0');
    await h.frame(1275); // Frame 1 completes 4/4 natively because EventMgr_checkEvent returns 0
    assert.equal(session.nativeCursorInput.confirmation, null,
      'rejected-event hotspot completion must complete on the first QuikSave frame');
    assert.equal(session.nativeCursorInput.bankFrames.examine, 0);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_SAVING_WRITE);
    assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint }), null);

    await h.frame(1330); // Frame 2 writes checkpoint and enters DONE
    assert.ok(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok);
    assert.equal(session.nativeCursorInput.confirmation, null);
    assert.equal(session.nativeCursorInput.bankFrames.examine, 2);
    assert.equal(session.wait, null);
    // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
    assert.deepEqual(h.noticePaints.map((p) => p.text), ['저장 중', '저장 완료']);
    assert.equal(c.quickSaveState?.phase, quick.QUICKSAVE_PHASE_DONE);
  }
});

test('Approved ROP1-B137 (S15-01) + ROP1-B116, S15-V01 B73 extension: shipped Map 17 confirmation finishing on the first quick-save frame at the gas deadline refuses the expired quick save (no checkpoint, frame dismiss) while still running F23 first and delivering pending timeout event 11', async () => {
  // Native ground truth + approved interactions:
  // - GameFrame_KeyProcess (0x3da18) calls GameFrame_TimerPause(1) (0x3d0cc) before QuikSave_OnMsgOpen (0x5b774).
  //   At the exact gas deadline, TimerPause banks elapsed == limit (expiredWhilePaused = true, remainingMs = 0).
  // - Approved ROP1-B137 holds the owner-replacing confirmation (Map 17 zone event 6 -> F23) AND its same-frame
  //   post-cursor GameFrame_drawTimer expiry tail (0x3d620) across Frame 1 (step 3 -> 2) so QuitMenu_ProcessSave
  //   (0x5b8d4 -> GameData_SaveGame 0x3be64) writes the pre-event checkpoint on Frame 2 and presents '저장완료'
  //   before F23 starts and Approved ROP1-B116 queues timeout event 11 behind F23.
  // - S15-V01 Approved ROP1-B73 extension: an armed timer at 0 ms (GameFrame_getTimerLimit 0x3d094 ≤0, GameFrame_loadTimer 0x3d190 disables on Continue) refuses the quick save at open and before SAVING_WRITE with the same in-frame dismiss as Quit-tab, writing no checkpoint; the timer then expires as usual.
  const h = makeHost({ mapId: 17 });
  const { c, session, localStorage } = h;

  for (const eventId of [5, 5, 2]) {
    assert.equal(session.inspect(eventId), true);
    drainOpeningToIdle(session);
    for (const ef of session.drainEffects()) {
      if (ef.type === 'timer') c.startTimer(ef.minutes);
    }
  }
  assert.deepEqual(session.game.timer, { minutes: 10, running: true });
  assert.equal(c.timerRun.endsAt, 601000);

  // Advance host clocks just before the 10-minute deadline so examine confirmation 4/4 lands at t = 601000.
  c.lastTick = 600725;
  c.lastPlaytimeTick = 600725;
  c.lastSnap = session.snapshot();
  h.setTime(600725);

  const mapEntry = modules.originalContext.mapsJson.maps.find((m) => m.id === 17);
  const geom = modules.viewport.viewportGeometry(
    modules.originalContext.imageDimensions[mapEntry.imageId].w,
    modules.originalContext.imageDimensions[mapEntry.imageId].h,
    session.snapshot().camera.x,
    session.snapshot().camera.y,
  );
  h.tapCanvas(modules.viewport.worldToScreen(65, 185, geom));
  for (let i = 1; i <= 4; i += 1) {
    await h.frame(600725 + i * 55);
  }
  assert.equal(session.nativeCursorInput.contact.hit?.eventId, 6);
  assert.equal(session.nativeCursorInput.confirmation?.frame, 3);

  let writes = 0;
  const origSetItem = localStorage.setItem;
  localStorage.setItem = (...args) => {
    writes += 1;
    return origSetItem(...args);
  };

  h.key('0', 'Digit0');

  // Frame 1 at exact gas deadline (t = 601000): S15-V01 B73 refuses the expired quick save at open
  // (GameFrame_getTimerLimit 0x3d094 ≤ 0) with the in-frame dismiss, creating no SAVING state and writing nothing.
  await h.frame(601000);
  assert.equal(c.quickSaveState, null, 'S15-V01: expired quick save must not create quickSaveState');
  assert.equal(writes, 0, 'S15-V01: no checkpoint at exact deadline');
  assert.ok(h.frameErrors.some((m) => String(m).includes('만료')), `in-frame refusal must be shown, got ${JSON.stringify(h.frameErrors)}`);
  assert.deepEqual(h.noticePaints.map((p) => p.text), [], 'no SAVING notice on refusal');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok ?? false, false, 'no saved checkpoint');

  // Frame 2 (t = 601055): still refused before SAVING_WRITE (no timerRemainingMs:0 write), F23 still runs first and pending timeout is queued under ROP1-B116.
  await h.frame(601055);
  assert.equal(writes, 0, 'S15-V01: still no write at SAVING_WRITE with banked 0');
  assert.equal(c.quickSaveState, null, 'still no quickSaveState after refusal');
  assert.equal(peekSave(localStorage, QUICK_SLOT, { fingerprint: modules.fingerprint })?.ok ?? false, false, 'still no checkpoint after second frame');
  // Approved ROP1-B381 (S08-02) retarget: production paints now serve spaced text.
  assert.deepEqual(h.noticePaints.map((p) => p.text), [], 'no 저장 완료 on refusal');
  assert.equal(session.snapshot().funcId, 23, 'confirmed zone event 6 (F23) runs before timeout event 11 even without checkpoint');
  assert.equal(session.pendingTimerExpiry, true, 'ROP1-B116 holds timeout event 11 pending while F23 runs');
  assert.equal(getSwitchEvent(session.game, 110), 1, 'drawTimer expiry tail set event bit 110 without checkpoint write');

  // Drain F23 through real host frames and dialogue advances; when F23 ends, pending timeout event 11 fires.
  let t = 601055;
  let guard = 0;
  while (session.pendingTimerExpiry && guard++ < 60) {
    if (session.wait === 'dialogue') {
      c.advanceInput();
    } else if (session.wait === 'popup') {
      session.dismissPopup();
    }
    t += 55;
    await h.frame(t);
  }
  assert.equal(session.pendingTimerExpiry, false, 'pending timeout event 11 delivered once F23 completes');
  assert.notEqual(session.wait, null, 'timeout event 11 is now running');
});
