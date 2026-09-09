// S08-01 regression fix: for minigames 0 and 2, which INHERIT the room BGM,
// unmute after a muted entry must restore the inherited selection.
//
// Native APK:
// - MiniGame_LoadRes 0x561d0 calls releaseMap 0x50b70 at 0x561d8 (releasing
//   the room BGM handle via SM_ReleaseBgSnd 0x50bdc -> res_freeBGMSound 0x5c62c).
// - ID0 (wall) and ID2 (picture) select no new music; both join MiniGame_Initialize
//   at 0x56270 and SM_PlayBg(1) at 0x56274..0x56278.
// - SM_PlayBg 0x5c76c tail-calls PlayBgmSound 0x5c6c4 with the retained _iBgIdx.
//   With no live clip, 0x5c724..0x5c748 records pending playback for _iBgIdx.
// - Every minigame frame, MiniGame_Render 0x55728 calls SM_checkAndPlayBgm 0x5cab8
//   -> CheckAndPlayBGM 0x5c9f0.
// - CheckAndPlayBGM 0x5ca8c..0x5ca9c reloads the pending clip on the first check
//   via res_loadBGMSound 0x5ca88; the next check at 0x5ca3c..0x5ca54 calls
//   PlayBgmSound -> MC_mdaPlay 0x5c718, starting looping playback in 2 checks.
// - For room transitions while muted, LoadBGMSound 0x5c8f4 stores the new selection in _iBgIdx
//   at 0x5c9a4/0x5c9ac even when playback is not initiated; entering an inherited minigame
//   retains that room's selected BGM index.
// - Approved ROP1-B110 preserves an already-live inherited clip across unmuted entry.
// - S16-V01 continues to ensure minigames that select their own track (e.g. ID4 BG02)
//   play that track.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { installHostInputState } from './helpers/host-input-source.js';
import { parse } from 'espree';
import { GameSession } from '../src/game/vm.js';
import * as registry from '../src/game/registry.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const functions = extractHostFunctions(source, [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf', 'createAudioOwner',
  'trackKeyFor', 'ensureTrack', 'processEffects', 'gameStep', 'consumeEntryEffects', 'afterCoreResume',
  'desiredTrackKey', 'unlockAudio', 'toggleSoundMuted', 'gameTouchClock', 'nativeMapBgmKey', 'serviceNativeMapBgm',
  'mountMinigame', 'pack1MinigameTrackKey',
]).source;

const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const constants = ['NATIVE_EFFECT_HANDLES', 'SFX_GATED_BY_SFX_OPTION'].map(name => {
  const declarations = ast.body.map(n => n.type === 'ExportNamedDeclaration' ? n.declaration : n)
    .filter(n => n?.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === name));
  assert.equal(declarations.length, 1);
  return source.slice(...declarations[0].range);
}).join('\n');

const manifest = loadManifest(JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')), { base: '/' });
const map = (id, musicId, entry, func = '') => ({
  id, musicId, imageId: 0, doors: [],
  conditions: { chunks: [{ id: 0, hex: entry }] },
  functions: { chunks: [{ id: 0, hex: func }] },
  strings: { entries: [] },
});
const maps = [map(0, 2, 'fd0201'), map(1, 3, 'fd0301'), map(105, 7, 'fd0701')];
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

function fixture(pack = 1) {
  let now = 100000, noticeSeq = 0;
  const calls = [], players = [], notices = [];
  const session = new GameSession({
    gamePack: registry[`ROP${pack}_PACK`],
    mapsJson: { maps },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } },
  });
  const noop = () => {};
  const c = {
    session, GAME_PACK: { id: pack, audio: null }, manifest, bgmAudio, isRoomIdle,
    request: 1, gate: { isCurrent: token => token === c.request }, screen: 'game', muted: false, bgmEnabled: true,
    playingBgmKey: null, bgmPlayOk: false, pendingScriptBgm: null, installFirstGestureHooks: noop,
    notify: message => { noticeSeq++; notices.push({ clock: now, message }); },
    soundBtn: { textContent: '', setAttribute: noop },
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
    MiniGameSession, panelMinigame: null, slateLimits: () => undefined, minigameAssets: () => ({}),
    destroyMinigame() {}, closeNativeMenuSilent() {}, pauseTimer() {},
    mountMiniGame: (_panel, deps) => {
      if (typeof deps.onResourcesReady === 'function') {
        deps.onResourcesReady();
      }
      return { session: deps.session, controller: {} };
    },
  };
  vm.createContext(c);
  installHostInputState(c);
  vm.runInContext(functions + '\n' + constants, c);
  c.audioOwner = c.createAudioOwner({
    notify: c.notify,
    noticeSeqOf: () => noticeSeq,
    createPlayer(src) {
      let resolve, reject;
      const promise = new Promise((ok, bad) => { resolve = ok; reject = bad; });
      const player = {
        src, originalSrc: src, currentTime: 37, paused: true, loop: false, resolve, reject,
        play() {
          this.paused = false;
          calls.push({ clock: now, op: 'play', src });
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          calls.push({ clock: now, op: 'stop', src });
        },
        removeAttribute(name) {
          assert.equal(name, 'src');
          this.src = '';
          calls.push({ clock: now, op: 'free', src });
        },
        load() {},
      };
      players.push(player);
      calls.push({ clock: now, op: 'load', src });
      return player;
    },
  });
  return {
    c, session, calls, players, notices,
    set: time => { now = time; },
    enter(id, time) {
      now = time;
      session.enterMap(id);
      c.afterCoreResume();
      assert.equal(session.error, null);
    },
    step(time) {
      now = time;
      c.gameStep(c.request);
      c.serviceNativeMapBgm(c.request);
      assert.equal(session.error, null);
    },
    at(time) {
      return calls.filter(row => row.clock === time).map(({ op, src }) => ({ op, src }));
    },
  };
}

const src = id => bgmAudio(manifest, id).src;
const events = (id, ...ops) => ops.map(op => ({ op, src: src(id) }));

test('S08-01 ID0 wall minigame: muted entry, unmute restores inherited BGM across 2 checks (Order 1)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute before entering minigame
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter minigame 0 (wall minigame: inherits room BGM2)
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1 (SM_checkAndPlayBgm 0x5cab8): reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(2, 'load'));

  // Check 2 (SM_checkAndPlayBgm 0x5cab8): plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.at(100220), events(2, 'play'));
});

test('S08-01 ID0 wall minigame: unmuted entry preserves live clip (ROP1-B110), mute then unmute replays (Order 2)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Enter minigame 0 unmuted
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing', 'ROP1-B110 preserves live playing clip');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().bgmKey, null);

  // Unmute inside minigame
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('S08-01 ID2 picture minigame: muted entry, unmute restores inherited BGM across 2 checks (Order 1)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();

  // Mute before entering minigame
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Enter minigame 2 (picture minigame: inherits room BGM2)
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested');

  // Check 1: reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(2, 'load'));

  // Check 2: plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.deepEqual(f.at(100220), events(2, 'play'));
});

test('S08-01 ID2 picture minigame: unmuted entry preserves live clip (ROP1-B110), mute then unmute replays (Order 2)', async () => {
  const f = fixture();
  f.enter(0, 100000);
  await flush();

  // Enter minigame 2 unmuted
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');

  // Mute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Unmute inside minigame
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
});

test('S08-01 ID4 lock minigame: selects own track BG02 and unmute replays it (S16-V01)', async () => {
  const f = fixture();
  f.enter(105, 100000);
  await flush();

  // Enter minigame 4 (lock minigame: selects BG02)
  f.session.fireYieldAction({ op: 19, id: 4 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100055);
  f.c.mountMinigame(4);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute inside mini4
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);

  // Unmute inside mini4: S16-V01 restores explicit selection BG02
  f.set(100165);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');
});

test('S08-01 ID0 wall minigame: muted room transition (BG02 -> BG03), unmute in mini0 restores destination room BG03 across 2 checks', async () => {
  const f = fixture();
  // Start in room 0 playing BG02
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute while in room 0
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter room 1 (BG03) while muted
  f.enter(1, 100055);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // Enter minigame 0 (wall minigame: inherits current room BGM, BG03)
  f.session.fireYieldAction({ op: 19, id: 0 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100090);
  f.c.mountMinigame(0);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1 (SM_checkAndPlayBgm 0x5cab8): reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(3, 'load'));

  // Check 2 (SM_checkAndPlayBgm 0x5cab8): plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.deepEqual(f.at(100220), events(3, 'play'));
});

test('S08-01 ID2 picture minigame: muted room transition (BG02 -> BG03), unmute in mini2 restores destination room BG03 across 2 checks', async () => {
  const f = fixture();
  // Start in room 0 playing BG02
  f.enter(0, 100000);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:2');

  // Mute while in room 0
  f.set(100020);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, true);
  assert.equal(f.c.audioOwner.snapshot().muted, true);

  // Enter room 1 (BG03) while muted
  f.enter(1, 100055);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'selected');

  // Enter minigame 2 (picture minigame: inherits current room BGM, BG03)
  f.session.fireYieldAction({ op: 19, id: 2 });
  f.session.tick();
  assert.equal(f.session.wait, 'minigame');
  f.set(100090);
  f.c.mountMinigame(2);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'released', 'muted entry releases room clip');

  // Unmute inside minigame
  f.set(100110);
  f.c.toggleSoundMuted();
  assert.equal(f.c.muted, false);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'requested', 'unmute restores phase to requested');
  assert.equal(f.c.audioOwner.snapshot().nativeRoomKey, 'bgm:3');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'stop');

  // Check 1: reloads missing clip
  f.set(100165);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'loaded');
  assert.deepEqual(f.at(100165), events(3, 'load'));

  // Check 2: plays reloaded clip
  f.set(100220);
  f.c.serviceNativeMapBgm(f.c.request);
  await flush();
  assert.equal(f.c.audioOwner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(f.c.audioOwner.snapshot().bgmKey, 'bgm:3');
  assert.deepEqual(f.at(100220), events(3, 'play'));
});
