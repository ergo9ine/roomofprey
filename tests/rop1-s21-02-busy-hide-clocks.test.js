// S21-02: a Hide that arrives while a pack-1 frame is busy (timer.busy /
// nativeInputHold / tailLoad) must bank playtime and the gas countdown at the
// Hide request, not at delivery. Native ground truth (libroomofprey1.arm32):
// - GameFrame_HideNotify 0x3d768: SM_StopSound 0x3d76c, PlaytimePause(1) 0x3d774
//   -> GameFrame_PlaytimePause 0x3d6d8 (pause branch 0x3d714..0x3d738 banks via
//   MC_knlCurrentTime 0x620bc sampled inside the call), TimerPause(1) 0x3d780
//   -> GameFrame_TimerPause 0x3d0cc (pause branch 0x3d10c..0x3d128 banks
//   [G+0x18] = [G+0x18] - [G+0x10] + MC_knlCurrentTime()). MainFrame_HideNotify
//   0x4e294 queues behind at most the running synchronous guest callback
//   (pauseClet 0x22d9c -> onPauseApp 0x56960). Port approved behaviour
//   (ROP1-B77/B80/B112): hidden time is never billed.
// Port paths driven: exported onAppHidden (src/app.js) behind the real
// src/ui/busy-frame.js createBusyFrame, plus the R17 lifecycle block
// (visibilitychange/pagehide listeners) with the real createAudioOwner, so
// audio silencing (SM_StopSound 0x3d76c) is pinned through production code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { GameSession } from '../src/game/vm.js';
import { createGate } from '../src/render/scene.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { appSource, hostContext, settle } from './helpers/s07-host.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const imageDimensions = Object.fromEntries(Array.from({ length: 120 }, (_, i) => [i, { w: 275, h: 206 }]));

function makeHost({ busy = false, nowStart = 1000 } = {}) {
  let now = nowStart;
  const map = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, strings: { entries: [] } };
  const session = new GameSession({ mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 206 } } });
  session.gamePack = { ...session.gamePack, id: 1 };
  session.loadMap(105);
  session.drainEffects();
  const gate = createGate();
  // Real busy-frame delivery: begin() holds the frame open (timer.busy /
  // nativeFrameLoadBarrier equivalent); notify(true) queues behind it.
  const pack1FrameDelivery = createBusyFrame({ ready: () => true });
  const busyFrame = busy ? pack1FrameDelivery.begin() : null;
  let pauseCalls = 0;
  const bindings = {
    GAME_PACK: { id: 1 },
    session,
    gate,
    request: gate.issue(),
    screen: 'game',
    halt: false,
    paused: false,
    mg: null,
    secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    isRoomIdle: snap => snap?.wait === null,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:5',
    ensureTrack() {},
    frameLoop: { nativeTimer: { busy: true }, nativeInputHold: { suspended: false }, wallPlaytimeSampled: true },
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingNativeTitleReturn: null,
    timerRun: { running: true, minutes: 5, endsAt: nowStart + 5000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 },
    timerExpired: false,
    appHidden: false,
    pack1FrameDelivery,
    audioOwner: {
      snapshot: () => ({ ok: true, held: false, bgmKey: 'bgm:5' }),
      pauseBgm() { pauseCalls += 1; },
      deferBgmToRender: () => ({ id: 'x' }),
      finishBgmRender: () => true,
      suspendNativeBgmPrepare() {},
      nativeBgmPrepareSuspended: () => false,
      nativeBgmPrepareProgress: () => null,
    },
    bgmHiddenLive: false,
  };
  const c = hostContext(['pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'pauseTimerForAppHide', 'resumeTimerAfterAppShow', 'onAppHidden', 'onAppVisible', 'timerRemainingMs', 'frameLoop'], bindings);
  // Host functions close over let/var in bindings; sync time-dependent vars.
  return {
    c,
    session,
    pack1FrameDelivery,
    busyFrame,
    get now() { return now; },
    at(ms) { now = ms; return now; },
    advance(deltaMs) { now += deltaMs; return now; },
    get pauseCalls() { return pauseCalls; },
    finishBusy() {
      if (busyFrame) pack1FrameDelivery.finish(busyFrame);
    },
  };
}

test('S21-02 (exported onAppHidden): Hide during busy frame banks playtime and gas at the request', () => {
  // t=1000 start, visible 1000ms to t=2000 Hide while busy, hidden 12000ms.
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  h.at(2000); // Hide at t=2000, 1000ms visible
  // Production path: real exported onAppHidden behind real createBusyFrame that is busy.
  c.onAppHidden();
  assert.equal(c.pack1FrameDelivery.busy, true, 'frame still busy after queued Hide');
  assert.equal(c.retainedNativePlaytimePaused, true, 'native PlaytimePause(1) 0x3d774 banks at Hide request even while busy');
  assert.equal(c.playtimeMs, 1000, 'playtime banks only the visible 1000ms');
  assert.equal(c.lastPlaytimeTick, 2000, 'playtime anchor sampled at Hide, not delivery');
  assert.equal(c.timerRun.running, false, 'native TimerPause(1) 0x3d780 banks gas at Hide request');
  assert.equal(c.pendingAppTimerResume?.pausedPlaytime, true);
  // Hidden span 12000ms: gas must not advance (still paused, not expired).
  h.advance(12000); // t=14000
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.timerRun.running, false, 'gas stays paused through hidden span');
  // Deliver the queued HideNotify by finishing the busy frame; it must not re-bank.
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'delivered HideNotify does not bill hidden span or double-bank');
  // Show resumes (frameLoop calls retry() each rAF; drive it explicitly).
  h.at(14000);
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, false, 'Show resumes playtime');
  assert.equal(c.playtimeMs, 1000, 'hidden 12000ms excluded after Show');
  assert.equal(c.timerRun.running, true, 'Show resumes gas paused at Hide (GameFrame_ShowNotify 0x3d764 TimerPause(0) when no modal)');
});

test('S21-02: idle Hide (no busy frame) behaves as before', () => {
  const h = makeHost({ busy: false, nowStart: 1000 });
  const { c } = h;
  h.at(2000);
  c.onAppHidden();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000);
  assert.equal(c.timerRun.running, false);
  h.advance(12000); // t=14000 hidden
  assert.equal(c.playtimeMs, 1000);
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.equal(c.playtimeMs, 1000, 'idle hidden span excluded as before');
});

test('S21-02: busy Hide does not re-bank on delivery (exported path owns clocks only)', () => {
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  h.at(2000);
  c.onAppHidden();
  assert.equal(c.retainedNativePlaytimePaused, true);
  // The exported J2 handler owns clocks only and never pauses audio itself;
  // the R17 handler below owns the SM_StopSound 0x3d76c silencing at the
  // Hide request (preload clocks here still go through the same busy FIFO).
  assert.equal(h.pauseCalls, 0, 'exported handler alone never touches BGM');
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'delivery does not bill hidden span or double-bank');
});

test('S21-02: busy Hide then Show with gas running excludes hidden from remaining', () => {
  // Gas 5 minutes from t=1000: endsAt 6000. Hide busy at 2000, hidden 12000 to 14000.
  const h = makeHost({ busy: true, nowStart: 1000 });
  const { c } = h;
  c.timerRun = { running: true, minutes: 5, endsAt: 6000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 };
  h.at(2000);
  c.onAppHidden();
  assert.equal(c.timerRun.running, false);
  // After hide, remaining banked should be 4000 (6000-2000), not negative.
  assert.equal(c.timerRun.remainingMs, 4000);
  h.advance(12000); // 14000
  assert.equal(c.timerRemainingMs(), 4000, 'remaining frozen while hidden');
  h.finishBusy();
  c.pack1FrameDelivery.retry();
  c.onAppVisible();
  c.pack1FrameDelivery.retry();
  assert.equal(c.playtimeMs, 1000);
});

// R17 lifecycle block (the block that declares bgmHiddenLive): owns the
// visibilitychange/pagehide Hide silencing via the real createAudioOwner.
function lifecycleBlockSource() {
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes('let bgmHiddenLive'));
  assert.ok(block, 'R17 lifecycle block present');
  return appSource.slice(block.start, block.end);
}

// R17 host with the real createAudioOwner: held first room-BGM response,
// saved playtime, gas countdown in a timed segment, both handlers firing.
function makeR17Host({ screen = 'game', busy = true, nowStart = 1000 } = {}) {
  let now = nowStart;
  const docListeners = {};
  const plays = [];
  const playerState = { pauseCalls: 0 };
  const pack1FrameDelivery = createBusyFrame({ ready: () => true });
  const busyFrame = busy ? pack1FrameDelivery.begin() : null;
  let minimapOpen = false;
  let snapWait = null;
  const bindings = {
    GAME_PACK: { id: 1 },
    screen,
    request: 1,
    session: {
      gamePack: { id: 1 },
      wait: null,
      snapshot: () => ({ wait: snapWait, mapId: 17, bgm: { id: 2, enabled: 1 } }),
    },
    lastSnap: { wait: null, mapId: 17 },
    halt: null,
    mg: null,
    secondary: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => minimapOpen },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    charSelOwnsPoint: () => false,
    isRoomIdle: snap => snap?.wait === null,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => 'bgm:2',
    ensureTrack: () => {},
    frameLoop: Object.assign(() => {}, { nativeTimer: { epoch: 0, deadline: null, period: 55, busy: false } }),
    Date: { now: () => now },
    performance: { now: () => now },
    gameTouchClock: () => now,
    requestAnimationFrame() {},
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 1000,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    pendingNativeTitleDismiss: null,
    timerRun: { running: true, minutes: 5, endsAt: nowStart + 5000, remainingMs: 5000, bankedElapsedMs: 0, runningRemainingMs: 5000, paintRemainingMs: 5000 },
    timerExpired: false,
    appHidden: false,
    gameTickMs: 55,
    lastTick: 1000,
    pack1FrameDelivery,
    pack1HostBoundary: { flush: () => {} },
    rankingOverlay: null,
    lastPanelSig: null,
    titleMenu: null,
    document: {
      hidden: false,
      addEventListener(type, fn) { (docListeners[type] ??= []).push(fn); },
    },
    window: { addEventListener() {} },
    gate: { isCurrent: token => token === 1 },
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
  };
  const c = hostContext([
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'serviceNativeMapBgm',
    'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
    'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
    'onAppHidden', 'onAppVisible', 'timerRemainingMs',
  ], bindings);
  vm.runInContext(lifecycleBlockSource(), c);
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: true,
    notify: () => {},
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 0,
        volume: 1,
        readyState: 4,
        paused: true,
        removed: false,
        loop: false,
        play() {
          this.paused = false;
          let resolve, reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const entry = { player: this, promise, resolve, reject };
          plays.push(entry);
          return promise;
        },
        pause() { this.paused = true; playerState.pauseCalls += 1; },
        removeAttribute() { this.removed = true; this.paused = true; },
        load: () => {},
      };
      return player;
    },
  });
  const fireVisibility = hidden => {
    c.document.hidden = hidden;
    for (const fn of docListeners.visibilitychange ?? []) fn();
  };
  return {
    c,
    pack1FrameDelivery,
    busyFrame,
    plays,
    playerState,
    get now() { return now; },
    at(ms) { now = ms; return now; },
    setMinimapOpen(v) { minimapOpen = v; },
    setSnapWait(v) { snapWait = v; },
    hideR17() { fireVisibility(true); },
    finishBusy() { if (busyFrame) pack1FrameDelivery.finish(busyFrame); },
  };
}

test('S21-02 (R17 game): busy Hide silences audible room BGM at the request before clocks, once', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'room BGM audible before Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.pack1FrameDelivery.busy, true, 'Hide queued behind the busy frame');
  assert.equal(h.playerState.pauseCalls, 1, 'SM_StopSound 0x3d76c: media paused at the Hide request');
  assert.equal(c.audioOwner.snapshot().ok, false, 'no media reports playing while hidden');
  assert.equal(c.retainedNativePlaytimePaused, true, 'PlaytimePause(1) banks after the audio silence');
  assert.equal(c.playtimeMs, 1000, 'playtime banks only the visible 1000ms');
  assert.equal(c.timerRun.running, false, 'TimerPause(1) banks gas after the audio silence');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'delivered HideNotify does not pause a second time');
  assert.equal(c.retainedNativePlaytimePaused, true);
  h.at(14000);
  assert.equal(c.timerRemainingMs() >= 0, true);
  assert.equal(c.playtimeMs, 1000, 'hidden 12000ms never billed');
});

test('S21-02 (R17 + exported): firing both production hide handlers silences audio once and banks clocks once', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  // Production fires both visibilitychange listeners back-to-back.
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.playerState.pauseCalls, 1, 'audio silenced once before the clock bank');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000, 'clocks banked once at the request');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'still exactly one pause after delivery through both handlers');
  assert.equal(c.playtimeMs, 1000, 'delivery never double-banks');
});

test('S21-02 (R17 title): busy Hide silences audible title BGM at the request', async () => {
  const h = makeR17Host({ screen: 'title', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:8', 'b8.ogg');
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'title BGM audible before Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 1, 'title BGM silenced at the busy Hide request');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'no second pause at delivery');
});

test('S21-02 (R17): a BGM prepare settling while hidden never plays out loud', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  assert.equal(c.audioOwner.snapshot().pending, true, 'room BGM prepare pending at Hide');
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 0, 'no pause yet: only a suspension mark (S21-01 intact)');
  assert.equal(c.audioOwner.snapshot().pending, true, 'pending prepare preserved across the busy Hide');
  h.at(2500);
  plays[0].resolve();
  await settle();
  assert.equal(c.document.hidden, true);
  assert.equal(c.audioOwner.snapshot().ok, false, 'settled attempt stays silent while hidden');
  assert.equal(c.audioOwner.snapshot().pending, false);
  // Zero media elements may be playing while hidden.
  for (const entry of plays) assert.equal(entry.player.paused, true, 'every media element paused while hidden');
  h.finishBusy();
  await settle();
  assert.equal(h.playerState.pauseCalls, 1, 'exactly one hold-pause across request, settlement and delivery');
});

test('S21-02 (R17): post-await owner transition re-pauses playtime at delivery without billing hidden time', async () => {
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c } = h;
  // Minimap modal owns the frame at the Hide request; its B132 pause holds
  // playtime already (pending { roomOwner: false, pausedPlaytime: false }).
  h.setMinimapOpen(true);
  c.retainedNativePlaytimePaused = true;
  c.playtimeMs = 0;
  c.lastPlaytimeTick = 1000;
  h.at(2000);
  h.hideR17();
  // The busy frame's post-await commit closes the modal into EventMgr/room
  // (production src/app.js:8438-8444 cursor-OK lines).
  h.at(2050);
  c.retainedNativePlaytimeAnchor = 2050;
  c.retainedNativePlaytimePaused = false;
  c.lastPlaytimeTick = 2050;
  h.setMinimapOpen(false);
  h.setSnapWait('dialogue');
  h.finishBusy();
  assert.equal(c.retainedNativePlaytimePaused, true, 'delivered HideNotify re-pauses playtime unpaused by the completing frame');
  assert.equal(c.playtimeMs, 0, 'hidden span never billed by the reconcile');
  // Gas countdown in the timed segment: hidden time must stay out.
  const frozen = c.timerRun.remainingMs;
  assert.equal(c.timerRun.running, false, 'gas paused for the post-frame owner');
  h.at(14050);
  assert.equal(c.playtimeMs, 0, 'a 12,000 ms hidden span bills nothing');
  assert.equal(c.timerRun.remainingMs, frozen, 'gas remaining frozen while hidden');
});

test('S21-02 review: frame-tail serviceNativeMapBgm between busy Hide and finish stays silent; delivered Hide stays silent with one pause', async () => {
  // Native: GameFrame_HideNotify 0x3d768 BL SM_StopSound 0x3d76c before
  // PlaytimePause(1) 0x3d774/TimerPause(1); MainFrame_HideNotify 0x4e294
  // tail-calls Stop at 0x4e2e0. The busy-frame tail is production
  // serviceNativeMapBgm (timerCB CheckPlayBGM 0x568c8): in the pre-Hide
  // frame it sees the playing clip and does nothing, so the port must not
  // restart the Hide-held clip while the Hide is pending.
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  const audible = () => plays.filter(p => !p.player.paused && !p.player.removed).map(p => p.player.src);
  c.audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
  c.audioOwner.startBgm('bgm:2', 'b2.ogg', { nativeRoom: true, nativeMapLoad: true });
  plays[0].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'native room clip audible before Hide');
  h.at(2000);
  // Production fires both hide handlers at the request (R17 visibility + exported).
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.pack1FrameDelivery.pauseRequested, true, 'Hide queued behind the busy frame');
  assert.equal(h.playerState.pauseCalls, 1, 'early SM_StopSound hold-pauses once at the request');
  assert.deepEqual(audible(), [], 'silent right after the busy Hide request');
  assert.equal(c.audioOwner.snapshot().held, true, 'room clip hold-paused for Show resume (ROP1-B95)');
  // Frame-tail CheckPlayBGM between the request and finish().
  c.serviceNativeMapBgm(1);
  for (const entry of plays) entry.resolve();
  await settle();
  assert.deepEqual(audible(), [], 'frame tail does not restart the Hide-held clip while hidden');
  h.finishBusy();
  await settle();
  assert.deepEqual(audible(), [], 'no element plays after delivered HideNotify while hidden');
  assert.equal(c.audioOwner.snapshot().ok, false, 'nothing reports playing while hidden');
  assert.equal(c.audioOwner.snapshot().held, true, 'held clip remains so delivered Show resumes it');
  assert.equal(h.playerState.pauseCalls, 1, 'at most one pause per audible clip: tail restart plus delivered skip, no double pause');
});

test('S21-02 review: destination clip started after the early silence is silenced at delivered Hide', async () => {
  // Production finishEntryBgm path: the busy frame starts the destination
  // clip after the load barrier, before delivery. Native Stop at
  // MainFrame_HideNotify 0x4e2e0 must silence it at delivery.
  const h = makeR17Host({ screen: 'game', busy: true, nowStart: 1000 });
  const { c, plays } = h;
  const audible = () => plays.filter(p => !p.player.paused && !p.player.removed).map(p => p.player.src);
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  h.hideR17();
  c.onAppHidden();
  assert.equal(h.playerState.pauseCalls, 1, 'early pause at the busy Hide request');
  c.audioOwner.startBgm('bgm:3', 'b3.ogg');
  plays[plays.length - 1].resolve();
  await settle();
  assert.equal(c.audioOwner.snapshot().ok, true, 'destination clip settled before delivery');
  h.finishBusy();
  await settle();
  assert.deepEqual(audible(), [], 'delivered Hide silences the destination clip');
  assert.equal(c.audioOwner.snapshot().held, true, 'destination clip hold-paused for Show resume');
});

test('S21-02 (R17 idle control): idle Hide pauses at delivery exactly once', async () => {
  const h = makeR17Host({ screen: 'game', busy: false, nowStart: 1000 });
  const { c, plays } = h;
  c.audioOwner.startBgm('bgm:2', 'b2.ogg');
  plays[0].resolve();
  await settle();
  h.at(2000);
  h.hideR17();
  assert.equal(h.playerState.pauseCalls, 1, 'idle Hide pauses synchronously at delivery');
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 1000);
});
