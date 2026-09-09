// Approved ROP1-B245 (S16-03): releaseMap 0x50b70 -> SM_ReleaseBgSnd 0x5c63c
// frees the clip unconditionally, so SM_CheckReloadBg 0x5c2e0 (called from
// EventMgr_onMsgMapEvent 0x397f4) can never keep an equal index in the APK;
// a different index reloads and plays at 0x3980c/0x39814. The port keeps the
// element and playhead when the destination selects the live clip, and keeps
// the old release+reload for a different or freed clip. A kept clip owns
// only the BGM decision: the entry batch's synchronous C0 record loads
// (Map_changeMapImg 0x4eff0 -> DM_LoadImage 0x34b70, called at 0x4f058,
// and friends, inside C0 before 0x3980c/0x39814) still join the pack-1
// native frame-load barrier
// on every mapEnter, the way the pre-B245 port queued them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import { inspectAt, isRoomIdle } from '../src/game/player-actions.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { INITIAL_BG_RESOLUTION } from '../src/resources/maps.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const functions = extractHostFunctions(source, [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
  'trackKeyFor', 'ensureTrack', 'processEffects', 'gameStep', 'consumeEntryEffects', 'afterCoreResume',
  'desiredTrackKey', 'unlockAudio', 'gameTouchClock', 'nativeMapBgmKey', 'serviceNativeMapBgm', 'mountMinigame',
]).source;
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const constants = ['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION'].map(name => {
  const declarations = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .filter(n => n?.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === name));
  assert.equal(declarations.length, 1); return source.slice(...declarations[0].range);
}).join('\n');
const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')), { base: '/' });
const map = (id, musicId, entry, func = '') => ({
  id, musicId, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: entry }] }, functions: { chunks: [{ id: 0, hex: func }] }, strings: { entries: [] },
});
const maps = [map(105, 7, 'fd0701'), map(106, 7, '00', '2f00051c'), map(0, 2, 'fd0201'),
  map(1, 2, '00', '2f00051c'), map(2, 2, '00', '2f00051c')];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

// Shipped-data image dimensions for the barrier test (same derivation as the
// native replays: manifest mt/_IMG_M_* sizes plus INITIAL_BG_RESOLUTION).
let cachedShippedDims = null;
function shippedDims() {
  if (cachedShippedDims) return cachedShippedDims;
  const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
  const dims = {};
  for (const r of manifestJson.records) {
    if (!r.name?.startsWith('mt/_IMG_M_')) continue;
    const id = Number(r.name.slice(10));
    const f = manifest.imageById.get(r.imageIds[0]);
    if (Number.isInteger(id) && f) dims[id] = { w: f.width, h: f.height };
  }
  for (const [i, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[i] === undefined && dims[rule.raw] !== undefined) dims[i] = { ...dims[rule.raw] };
  }
  cachedShippedDims = dims;
  return dims;
}

function idleRoom(session) {
  for (let i = 0; i < 400; i++) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(snap.error.message);
    if (isRoomIdle(snap)) return snap;
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup(snap.popup?.type ?? 0);
    else { session.didRender(); session.tick(); }
    session.drainEffects();
  }
  throw new Error('room did not idle');
}

function fixture({ playMode = 'resolve', shipped = false } = {}) {
  let now = 100000, noticeSeq = 0;
  const calls = [], players = [], notices = [];
  const frameLoads = [], barrierTasks = [];
  const session = shipped ? new GameSession({
    gamePack: registry.ROP1_PACK,
    mapsJson: JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8')),
    spritesJson: JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')),
    imageDimensions: shippedDims(),
  }) : new GameSession({
    gamePack: registry.ROP1_PACK, mapsJson: { maps }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  const noop = () => {};
  const c = {
    ...(shipped ? {
      // Record the loads the entry batch queues into the pack-1 native
      // frame-load barrier. The map preflight is stubbed to null so only
      // the C0 record loads (bgImage/loadSprite/portrait) are observed.
      renderer: { loadImage: (src) => { frameLoads.push(src); return Promise.resolve(src); } },
      queueNativeFrameLoad: (_s, _t, task) => {
        if (task && typeof task.then === 'function') barrierTasks.push(task);
        return task;
      },
      preflightNativeMapLoad: () => null,
    } : {}),
    session, GAME_PACK: { id: 1, audio: null }, manifest, bgmAudio, isRoomIdle,
    request: 1, gate: { isCurrent: token => token === c.request }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { noticeSeq++; notices.push({ clock: now, message }); },
    timerRun: { running: false, remainingMs: 0, minutes: 0 }, mg: null, paused: false, halt: false, secondary: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false }, paintOwner: { busy: () => false },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false, pendingQuickSaveIsCurrent: () => false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, miniLoaderOwner: null,
    nativeTitleDismissOwnsInput: () => false, isOptionsAudioHeld: () => false,
    consumeNativeChoicePoint: noop,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 0, pendingCheckpointPlaytimeResume: null,
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false, timerExpired: false,
    placedSprites: { reset: noop }, portraits: { reset: noop }, lastPlacedMapId: null, lastSnap: null, lastMapId: null,
    lastDialogueKey: null, gameFrame: 0, pageIndex: 0, revealShown: 0, lastPanelSig: null, pagesCache: { key: null, pages: [] },
    Date: { now: () => now }, performance: { now: () => now }, resumeTimer: noop, syncChrome: noop, syncPlacedBank: noop,
    dialogueKeyOf: () => null, tickDialogueReveal: () => false, mapTitleText: () => null,
    renderGame() { session.didRender(); },
    pauseWithBoundary: error => { throw error; }, wrapHalt: error => error,
  };
  vm.createContext(c); installHostInputState(c); vm.runInContext(functions + '\n' + constants, c);
  c.audioOwner = c.createAudioOwner({
    notify: c.notify, noticeSeqOf: () => noticeSeq,
    createPlayer(src) {
      let resolve, reject; const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      const player = {
        src, originalSrc: src, currentTime: 37, paused: true, loop: false, resolve, reject,
        play() { this.paused = false; calls.push({ clock: now, op: 'play', src }); if (playMode === 'resolve') return Promise.resolve(); return promise; },
        pause() { this.paused = true; calls.push({ clock: now, op: 'stop', src }); },
        removeAttribute(name) { assert.equal(name, 'src'); this.src = ''; calls.push({ clock: now, op: 'free', src }); }, load() {},
      };
      players.push(player); calls.push({ clock: now, op: 'load', src }); return player;
    },
  });
  return {
    c, session, calls, players, notices, frameLoads, barrierTasks, set: time => { now = time; },
    enter(id, time) { now = time; session.enterMap(id); c.afterCoreResume(); assert.equal(session.error, null); },
    step(time) { now = time; c.gameStep(c.request); c.serviceNativeMapBgm(c.request); assert.equal(session.error, null); },
    at(time) { return calls.filter(row => row.clock === time).map(({ op, src }) => ({ op, src })); },
  };
}

const src = id => bgmAudio(manifest, id).src;
const events = (id, ...ops) => ops.map(op => ({ op, src: src(id) }));

test('ROP1-B245: same-index doors keep one element and its playhead across 0 -> 1 -> 2', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  assert.deepEqual(f.at(135915), events(2, 'load', 'play'));
  const live = f.players.at(-1);
  live.currentTime = 12.5;
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), [], 'room 1 selects the live BG02 clip');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 12.5);
  f.enter(2, 176120); await flush();
  assert.deepEqual(f.at(176120), [], 'room 2 selects the live BG02 clip');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 12.5);
  assert.equal(f.players.length, 1);
});

test('ROP1-B245: a different destination index still releases and reloads at entry', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  const live = f.players.at(-1); live.currentTime = 9.25;
  f.enter(105, 156155); await flush();
  assert.deepEqual(f.at(156155), [...events(2, 'stop', 'free'), ...events(7, 'load', 'play')],
    'releaseMap 0x50bdc frees BG02 and the different index plays at entry');
  assert.equal(f.players.at(-1).src, src(7));
  assert.equal(f.players.at(-1).currentTime, 0);
});

test('ROP1-B245: a same-index door after a Hide hold keeps the held element', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  const live = f.players.at(-1); live.currentTime = 21.5;
  assert.equal(f.c.audioOwner.pauseBgm({ holdPosition: true }), 'paused-held');
  f.set(156155);
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), [], 'the held BG02 clip is not released by the door');
  assert.equal(f.players.at(-1), live);
  assert.equal(f.c.audioOwner.snapshot().held, true);
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  f.set(156210);
  f.c.ensureTrack('bgm:2', 1, { retry: true, nativeShow: true });
  await flush();
  assert.deepEqual(f.at(156210), events(2, 'play'), 'Show resumes the same element');
  assert.equal(f.players.at(-1), live); assert.equal(live.currentTime, 21.5);
});

test('ROP1-B245: BGM off still stops at a same-index door and never plays', async () => {
  const f = fixture(); f.enter(0, 135915); await flush();
  f.c.bgmEnabled = false;
  f.enter(1, 156155); await flush();
  assert.deepEqual(f.at(156155), events(2, 'stop', 'free'), 'BGM off releases the clip');
  assert.equal(f.players.at(-1).paused, true);
  const before = f.calls.length;
  f.set(156210); f.c.serviceNativeMapBgm(1, true); f.c.serviceNativeMapBgm(1);
  await flush();
  assert.equal(f.calls.length, before, 'nothing starts while BGM stays off');
});

// A kept same-index door whose C0 emits a bgImage still queues that record
// into the pack-1 native frame-load barrier (C0 runs synchronously inside
// EventMgr_onMsgMapEvent 0x397d0 before the 0x3980c/0x39814 BGM load/play).
// Shipped-data walk: map 2 F13 sets background 6, then map 1 -> map 2 (both
// header BGM 2) keeps the live BG02 element and queues mt/_IMG_M_06.
test('ROP1-B245: a kept same-index door still queues the entry C0 bgImage load', async () => {
  const f = fixture({ shipped: true });
  f.enter(2, 135915); await flush();
  idleRoom(f.session);
  const snap = f.session.snapshot();
  const hit = inspectAt(f.session, { x: 166, y: 135 }, snap, f.session.mapsById.get(2));
  f.session.drainEffects();
  assert.equal(hit.dispatched, true, 'F13 inspect dispatches');
  assert.equal(idleRoom(f.session).bgImageId, 6, 'map 2 F13 sets background 6');
  f.enter(1, 156155); await flush();
  idleRoom(f.session);
  const live = f.players.at(-1);
  live.currentTime = 12.5;
  f.calls.length = 0; f.frameLoads.length = 0; f.barrierTasks.length = 0;
  f.enter(2, 176120); await flush();
  assert.deepEqual(f.at(176120), [], 'the live BG02 clip is not restarted by the door');
  assert.equal(f.players.at(-1), live);
  assert.equal(live.currentTime, 12.5);
  const record = manifest.recordByName.get('mt/_IMG_M_06');
  const expected = record.imageIds.map((id) => manifest.imageById.get(id).src);
  assert.deepEqual(f.frameLoads, expected, 'the C0 bgImage record joins the frame barrier');
  assert.ok(f.barrierTasks.length >= 1, 'the load is queued behind the native frame');
});

// The same decoupling for the other C0 record effects: a kept entry batch
// carrying bgImage/loadSprite/portrait queues every record (the pre-B245
// port queued them on every pack-1 mapEnter; queueEntryRecordLoad serves all
// four effect types through the one entry-batch window).
test('ROP1-B245: a kept entry batch queues bgImage/loadSprite/portrait records', async () => {
  const f = fixture({ shipped: true });
  f.c.audioOwner.startBgm('bgm:2', src(2));
  await flush();
  const live = f.players.at(-1);
  live.currentTime = 7.75;
  f.calls.length = 0; f.frameLoads.length = 0; f.barrierTasks.length = 0;
  // Shipped map 1 selects header BGM 2, the live clip: BGM restarts nothing.
  f.c.processEffects([
    { type: 'mapEnter', mapId: 1 },
    { type: 'bgImage', mapId: 1, imageId: 6, resource: 'mt/_IMG_M_06' },
    { type: 'loadSprite', spriteId: 0 },
    { type: 'portrait', faceId: 1 },
  ], 1);
  await flush();
  assert.deepEqual(f.calls.map(({ op, src }) => ({ op, src })), [], 'no BGM restart on a kept entry');
  assert.equal(f.players.at(-1), live);
  assert.equal(live.currentTime, 7.75);
  const names = ['mt/_IMG_M_06', 's/RMES0', 's/RMC1'];
  const expected = names.flatMap((name) => (manifest.recordByName.get(name)?.imageIds ?? [])
    .map((id) => manifest.imageById.get(id).src));
  assert.deepEqual(f.frameLoads, expected, 'every C0 record joins the frame barrier');
  assert.equal(f.barrierTasks.length, 3, 'one barrier task per record');
});

// Shipped-data rule for the BG03 basement (Approved ROP1-B245): maps 34..49
// all carry header BGM 3 (VFS mf/_FILE_M_34..49 byte 0 = 0x03), so walking
// the basement keeps the one live BG03 element and its playhead at every
// door: no stop/free/load/play after the first room's load.
test('ROP1-B245: the shipped BG03 basement walk keeps one element and its playhead', async () => {
  const f = fixture({ shipped: true });
  f.enter(34, 135915); await flush();
  assert.deepEqual(f.at(135915), events(3, 'load', 'play'));
  const live = f.players.at(-1);
  live.currentTime = 4.25;
  let now = 135915;
  for (const id of [35, 36, 37, 38, 39, 40, 41, 42, 47, 34]) {
    now += 20000;
    f.enter(id, now); await flush();
    assert.deepEqual(f.at(now), [], `map ${id} selects the live BG03 clip`);
    assert.equal(f.players.length, 1);
    assert.equal(f.players.at(-1), live);
    assert.equal(live.currentTime, 4.25);
  }
});
