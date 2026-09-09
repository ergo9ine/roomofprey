import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { loadFunctions, loadExpressions, settle } from './helpers/host-input-source.js';

function fixture(pack = 1) {
  const players = [], events = [];
  const lastSnap = { wait: 'credits', bgm: { id: 7, enabled: 1 } };
  const session = { gamePack: { id: pack }, wait: 'credits', snapshot: () => lastSnap };
  const c = vm.createContext({
    GAME_PACK: { id: pack }, screen: 'game', request: 7, session, lastSnap,
    muted: false, bgmEnabled: true, playingBgmKey: null, bgmPlayOk: false,
    manifest: {}, bgmAudio: (_manifest, id) => ({ src: `bgm${id}.ogg` }),
    gate: { isCurrent: token => token === 7 }, nativeTitleDismissOwnsInput: () => false,
    isOptionsAudioHeld: () => false, notify() {},
    pauseTimerForAppHide() {}, resumeTimerAfterAppShow() {},
    pack1HostBoundary: null, mg: null, paused: false, bgmHiddenLive: false,
    lastPlaytimeTick: 0, secondary: null,
    appHidden: false, now: 1000, Date: { now: () => c.now },
    // Approved ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => c.now,
    gameTickMs: 55, lastTick: 1000, gameFrame: 10, halt: false,
    nativeMenu: { isOpen: () => false }, retainedNativePlaytimePaused: true,
    lastTerminalReceipts: [],
    terminalCredits: { ready: true, sessionRef: session, sessionToken: 1, occurrenceBound: 1, paintSerial: 0 },
    paintOwner: { busy: () => false, begin: () => true, finish() {} },
    processNativeTitleReturn: () => false, requestAnimationFrame() {},
    ensureCreditsOwner: () => c.terminalCredits,
    stepCreditsOwner() {
      events.push('flush');
      if (c.terminalCredits) {
        c.terminalCredits.paintSerial++;
        c.lastTerminalReceipts.push({
          family: 'credits',
          request: c.request,
          sessionToken: c.terminalCredits.sessionToken ?? 1,
          occurrence: c.terminalCredits.occurrenceBound ?? 1,
          paintSerial: c.terminalCredits.paintSerial,
          wait: 'credits',
          pending: { type: 'credits', gameOverId: 2 },
        });
      }
    },
    drainCreditsCompletion() {}, syncChrome() {},
  });
  loadFunctions(c, ['createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'desiredTrackKey', 'unlockAudio', 'trackKeyFor',
    'frameLoop', 'serviceNativeMapBgm']);
  c.audioOwner = c.createAudioOwner({ noticeSeqOf: () => 0, createPlayer(src) {
    const player = { src, currentTime: 0, paused: true,
      play() { this.paused = false; events.push('play'); return Promise.resolve(); },
      pause() { this.paused = true; events.push('pause'); },
      removeAttribute() { this.src = ''; events.push('release'); }, load() {},
    };
    players.push(player); return player;
  } });
  loadExpressions(c, ['onAppHidden', 'onAppVisible']);
  return { c, players, events };
}

test('S17-03 rejected: credits Null Hide still clears the guest playing byte through common Hide', () => {
  // GameOver_SetElementFunc 0x3e5f0..614 installs Null in BOTH notification
  // slots. MainFrame_HideNotify's unconditional tail 0x4e2e0 -> Stop0x5c644
  // -> StopBgmSound0x5c5e4 -> timeBgmInit0x5c398 clears _bBgmPlaying0x87051.
  // timerCB 0x568c4 flushes, then 0x568c8 calls CheckPlayBGM0x5cabc ->
  // CheckAndPlayBGM0x5c9f0; 0x5ca54 replays the retained clip after failed
  // ResumeSound. The Null OWNER Hide does not bypass this common tail.
  // DEX playMusic code_off0x3bbd4 units2c..53 rebuilds and starts the player.
  const env = { ...process.env }; delete env.PYTHONPATH;
  const output = execFileSync(process.execPath,
    ['../../scripts/run-python.mjs', 's17-native-credits.py', '--audio'],
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000 });
  const { callbacks, null: nullOwner, trace, androidReleaseVerified } = JSON.parse(output);
  assert.equal(nullOwner, 0x4d974);
  assert.deepEqual(callbacks, { nBASE_HideNotify: nullOwner, nBASE_ShowNotify: nullOwner });
  assert.equal(androidReleaseVerified, true);
  assert.deepEqual(trace.map(row => [row.player, row.playing]), [[false, 0], [false, 0], [true, 1], [true, 1]]);
  assert.deepEqual(trace[1].events, [{ call: 'clipStopMusic', handle: 123 }, { call: 'clipResumeMusic', result: -1 }]);
  assert.deepEqual(trace[2].events.slice(-2), [{ call: 'flush' },
    { call: 'clipPlayMusic', handle: 123, repeat: 1, recreated: true }]);
  assert.equal(trace[3].events.filter(event => event.call === 'clipPlayMusic').length, 1);
});

test('S17-03 rejected: the actual credits host recovers BG07 after app return and coalesces gestures', async () => {
  const h = fixture(); h.c.ensureTrack('bgm:7', 7); await settle();
  assert.equal(h.players.length, 1); assert.equal(h.c.audioOwner.snapshot().ok, true);
  h.players[0].currentTime = 23; h.c.onAppHidden(); h.c.onAppHidden();
  assert.equal(h.players[0].paused, true);
  h.c.onAppVisible(); h.c.onAppVisible(); await settle();
  // MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
  // With Approved ROP1-B95, the retained BG07 player resumes inside ShowNotify.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 23);
  assert.equal(h.players[0].paused, false);
  h.c.unlockAudio(); await settle();
  assert.equal(h.players.length, 1, 'gesture coalesces with already resumed player');
  h.c.now = 2030; h.c.frameLoop(2030); await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 23);
  assert.equal(h.players[0].paused, false);
  assert.ok(h.events.lastIndexOf('play') < h.events.indexOf('flush'));
  h.c.unlockAudio(); h.c.unlockAudio(); await settle();
  assert.equal(h.players.length, 1); assert.equal(h.events.filter(event => event === 'play').length, 2);
});

test('S17-03: Packs2-6 keep the same visibility recovery', async () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = fixture(pack); h.c.ensureTrack('bgm:7', 7); await settle();
    h.c.onAppHidden(); h.c.onAppVisible(); await settle();
    assert.equal(h.players.length, 2); assert.equal(h.players[1].paused, false);
  }
});

test('S17-V01: resuming on the final credits fade plays BGM7 before loader5 menu BGM8', async () => {
  // GameOver_StepDraw 0x3e160..0x3e17c compares the painted phase2 counter with 10
  // and calls GameOver_StepRelease 0x3def4..0x3df1c after that paint.
  // GameOver_StepRelease reserves loader5 (0x4d548 LoadFrame_setLoadWhat) and unloads
  // linked text 6 (0x5dc98), freeing step data (0x5e528 UM_knlFree) without releasing
  // the loaded BGM clip (_pBgmClip).
  // timerCB 0x56894..0x568d0: after MainFrame_Render (0x56898), 0x568c4 flushes LCD
  // (CUSTOM_grpFlushLcd 0x2b808), then 0x568c8 calls CheckPlayBGM (0x5cabc -> 0x5c9f0)
  // unconditionally, which calls PlayBgmSound (0x5c6c4) with the retained clip.
  // MainFrame_HideNotify 0x4e294 / ShowNotify 0x4e234: Null Show leaves recovery
  // to timerCB 0x568c8 CheckPlayBGM (0x5ca28..0x5ca54) after flush.
  const h = fixture();
  h.c.ensureTrack('bgm:7', 7);
  await settle();
  assert.equal(h.players.length, 1);
  assert.equal(h.c.audioOwner.snapshot().ok, true);

  // Position the credits owner at phase 2 counter 9 (paintSerial 9)
  const owner = h.c.terminalCredits;
  owner.paintSerial = 9;

  // Background during phase 2 counter 9 and return
  h.players[0].currentTime = 42;
  h.c.onAppHidden();
  assert.equal(h.players[0].paused, true);
  h.c.onAppVisible();
  await settle();
  // MainFrame_ShowNotify 0x4e234..0x4e280 tail-calls ResumeSound 0x5c3c8.
  // With Approved ROP1-B95, the retained BG07 player resumes inside ShowNotify.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].currentTime, 42);
  assert.equal(h.players[0].paused, false);

  // In the counter 9 -> 10 frame, stepCreditsOwner paints counter 10,
  // emits receipt, and drainCreditsCompletion retires credits into loader 5
  h.c.drainCreditsCompletion = function () {
    h.c.terminalCredits = null;
    h.c.session.resolveCredits();
  };
  h.c.session.resolveCredits = function () {
    this.wait = 'loader';
    this.pendingLoader = { kind: 5, reason: 'credits-menu', originMapId: 33, gameOverId: 2 };
  };

  // Run the final credits frame (counter 9 -> 10)
  h.c.now = 2030;
  h.c.frameLoop(2030);
  await settle();

  // Approved ROP1-B95 (S16-02): the held BG07 continues playing across the flush.
  // Pack 1 keeps the paused element at 42s.
  assert.equal(h.players.length, 1);
  assert.equal(h.players[0].src, 'bgm7.ogg');
  assert.equal(h.players[0].currentTime, 42);
  assert.equal(h.players[0].paused, false);
  assert.ok(h.events.lastIndexOf('play') < h.events.indexOf('flush'), 'replayed inside Show before final frame flush');
  assert.ok(!h.c.frameLoop.nativeBgmResume, 'no pending deferred resume');
  assert.equal(h.c.session.wait, 'loader');
  assert.equal(h.c.session.pendingLoader.kind, 5);

  // Negative guards:
  // 1. A stopped clip cannot replay
  const hStopped = fixture();
  hStopped.c.ensureTrack('bgm:7', 7);
  await settle();
  hStopped.c.terminalCredits.paintSerial = 9;
  hStopped.c.onAppHidden();
  hStopped.c.audioOwner.stopBgm();
  hStopped.c.onAppVisible();
  await settle();
  hStopped.c.now = 2030;
  hStopped.c.frameLoop(2030);
  await settle();
  assert.equal(hStopped.players.filter(p => !p.paused && p.src === 'bgm7.ogg').length, 0);

  // 2. Replaced request generation cannot consume previous recovery
  const hReq = fixture();
  hReq.c.ensureTrack('bgm:7', 7);
  await settle();
  hReq.c.terminalCredits.paintSerial = 9;
  hReq.c.onAppHidden();
  hReq.c.onAppVisible();
  await settle();
  hReq.c.request = 999;
  hReq.c.now = 2030;
  hReq.c.frameLoop(2030);
  await settle();
  assert.equal(hReq.players.length, 1);
});
