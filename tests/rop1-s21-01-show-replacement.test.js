// Native evidence (libroomofprey1.arm32 & classes.dex):
// - MainFrame_ShowNotify 0x4e234 calls the installed owner Show at 0x4e260,
//   then MyTimer_setTimer 0x56818 at 0x4e264, then tail-calls ResumeSound
//   0x5c3c8 at 0x4e280.
// - GameFrame_ShowNotify 0x3d748 calls SM_PlayBg(1) at 0x3d750, then
//   PlaytimePause(0) at 0x3d758 and TimerPause(0) at 0x3d764.
// - MiniGame_ShowNotify 0x53b08 returns immediately for IDs 0/2 (bxne lr at
//   0x53b3c) and calls SM_PlayBg at 0x53b44 for IDs 1/3/4/5/6.
// - TitleFrame_ShowNotify 0x5dd20 only clears a flag (no SM_PlayBg);
//   TitleFrame_SetElementFunc 0x5dd80 stores GOT 0x7701c -> 0x5dd20 as Show,
//   MainFrame_HideNotifySM 0x4e230 (stop) as Hide.
// - AudioBridge.playMusic (classes.dex 0x3bbd4) runs MediaPlayer.prepare at
//   0x3bc84 and start at 0x3bc8a synchronously before returning at 0x3bc90.
//   The owner Show completes after that current call, never behind an
//   abandoned browser promise.
//
// S21-01 defect (second Hide/Show while a non-Null Show is delivering):
// The inner Show subscribed to its own raw play() promise. A later
// visibility wake replaced that suspended attempt, but the already-waiting
// Show kept awaiting the obsolete promise: audio ok/pending settled while
// frame.busy and nativeTimer.busy stayed true, queued Hide/Show never
// delivered and input/frames stalled. Resolving the obsolete promise first
// instead delivered too early while the replacement was still pending.
// Fix: the Show queues its own media for a replacement-aware logical task,
// so it follows the active attempt (success, async failure and sync throw)
// while a stale settlement stays ignored. Non-Null owners keep waiting;
// Null/mini0/mini2 stay exempt.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { parse } from 'acorn';
import { fnSource, exprSource } from './helpers/host-input-source.js';

function lifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const marker = "addEventListener('pagehide'";
  const at = appSource.indexOf(marker);
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  const open = appSource.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < appSource.length; i += 1) {
    const ch = appSource[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return appSource.slice(start, i + 1);
    }
  }
  throw new Error('lifecycle block unbalanced');
}

function exportLifecycleBlockSource() {
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });
  const node = ast.body.find(n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes("window.addEventListener('pageshow', onAppVisible)"));
  if (!node) throw new Error('export lifecycle block not found');
  return appSource.slice(node.start, node.end);
}

const settle = async () => { for (let i = 0; i < 48; i += 1) await Promise.resolve(); };

function roomFixture({ view = 'main', screen = 'game', wait = null, failAttempt = 0 } = {}) {
  let clock = 1000;
  const listeners = {};
  const events = [];
  const plays = [];
  const players = [];
  const addEventListener = (type, fn) => { (listeners[type] ??= []).push(fn); };
  const frame = createBusyFrame();
  const c = vm.createContext({
    GAME_PACK: { id: 1, audio: null },
    screen,
    request: 7,
    titleMenu: { state: { view } },
    rankingOverlay: null,
    exitOverlay: null,
    session: screen === 'game' ? { wait, gamePack: { id: 1 }, snapshot() { return { wait: this.wait }; } } : null,
    secondary: null,
    mg: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    manifest: {},
    bgmAudio: () => ({ src: 'bgm8.ogg' }),
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: true,
    gate: { isCurrent: t => t === 7 },
    notify(message) { events.push({ op: 'notice', message }); },
    reportError(error) { throw error; },
    requestAnimationFrame() {},
    gameTickMs: 55,
    pack1FrameDelivery: frame,
    nativeFrameLoad: null,
    gameTouchClock: () => clock,
    Date: { now: () => clock },
    document: { hidden: false, addEventListener },
    window: { addEventListener },
    pack1HostBoundary: { flush() { events.push({ op: 'flush' }); } },
    pack1MinigameTrackKey: () => null,
    appHidden: false,
    lastTick: 1000,
    lastMenuTick: 1000,
    lastPlaytimeTick: 1000,
    playtimeMs: 0,
    retainedNativePlaytimePaused: true,
    retainedNativePlaytimeAnchor: 1000,
    TITLE_CADENCE_MS: 50,
    MENU_CADENCE_MS: 50,
    pendingAppTimerResume: null,
    timerRun: { running: false },
    paused: false,
    halt: null,
    processNativeTitleContinue: () => false,
    processNativeTitleDismiss: () => false,
    nativeTitleDismissOwnsInput: () => false,
    pendingNativeTitleDismiss: null,
    gameFrame: 0,
    titleMount: null,
    paintTitleMenuOverlay: () => {},
    refreshTitleMount() {},
    syncChrome() {},
    nativeMenu: { isOpen: () => false },
    pendingCheckpointPlaytimeResume: null,
    pendingRoomTimerResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
  });
  const names = [
    'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
    'createAudioOwner', 'ensureTrack', 'titleTrackKeyForView', 'desiredTrackKey',
    'queueNativeFrameLoad', 'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'awaitNativeFrameLoad',
    'nativeFrameLoadOwner', 'queueNativeBgmPrepare', 'frameLoop', 'nextTickAnchor',
    'releaseNativeInputHold', 'onAppHidden', 'onAppVisible', 'pauseTimerForAppHide',
    'resumeTimerAfterAppShow', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  ];
  vm.runInContext(names.map(name => fnSource(name)).join('\n'), c);
  const pause = c.pauseTimerForAppHide;
  const resume = c.resumeTimerAfterAppShow;
  c.pauseTimerForAppHide = () => { events.push({ op: 'hide', clock }); return pause(); };
  c.resumeTimerAfterAppShow = () => { events.push({ op: 'show', clock }); return resume(); };
  vm.runInContext(`nativeTitleFrameLoadOwner = (${exprSource('nativeTitleFrameLoadOwner')});`, c);
  c.audioOwner = c.createAudioOwner({
    notify(message) { events.push({ op: 'notice', message }); },
    noticeSeqOf: () => 0,
    createPlayer(src) {
      const player = {
        src,
        currentTime: 17,
        readyState: 4,
        paused: true,
        loop: false,
        play() {
          const n = plays.length + 1;
          if (n === failAttempt) {
            events.push({ op: 'play-throw', clock });
            throw new Error('controlled sync failure');
          }
          let resolve;
          let reject;
          const promise = new Promise((a, b) => { resolve = a; reject = b; });
          const p = { promise, reject, resolved: false, rejected: false, resolve() { p.resolved = true; resolve(); } };
          plays.push(p);
          players.push(player);
          events.push({ op: 'play', clock, n });
          return promise;
        },
        pause() { this.paused = true; events.push({ op: 'pause-media', clock }); },
        removeAttribute() {},
        load() {},
      };
      return player;
    },
  });
  c.frameLoop.nativeTimer = { epoch: 0, period: 50, deadline: 1050, busy: false };
  vm.runInContext(lifecycleBlockSource(), c);
  vm.runInContext(exportLifecycleBlockSource(), c);
  return {
    c,
    frame,
    plays,
    events,
    setClock(t) { clock = t; },
    fire(type) {
      for (const fn of listeners[type] ?? []) fn({ type, isTrusted: true, target: { tagName: 'DIV' } });
    },
    hide(t) { clock = t; this.fire('pagehide'); },
    show(t) { clock = t; this.fire('pageshow'); frame.retry(); },
    snapshot() {
      return {
        clock,
        busy: frame.busy,
        timerBusy: c.frameLoop.nativeTimer.busy,
        guestPaused: frame.guestPaused,
        deadline: c.frameLoop.nativeTimer.deadline,
        frames: c.gameFrame,
        ok: c.audioOwner.snapshot().ok,
        pending: c.audioOwner.snapshot().pending,
        plays: plays.length,
      };
    },
  };
}

async function startRoomSecondShow(h) {
  // Play1 succeeds; room Hide1800/Show2000 starts retained Play2 and holds
  // Show; Hide2010/Show2020 replaces suspended Play2 with Play3.
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.hide(1800);
  h.show(2000);
  await settle();
  assert.equal(h.plays.length, 2);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  h.hide(2010);
  h.show(2020);
  await settle();
  return h.snapshot();
}

test('S21-01: already-delivering room Show completes when its replacement succeeds, then the queued Show follows its own Play4', async () => {
  // Native: GameFrame_ShowNotify 0x3d750 runs SM_PlayBg synchronously and
  // MainFrame_ShowNotify 0x4e260 completes after it at 0x4e264. The browser
  // Play2 suspended across Hide never settles; the already-waiting Show must
  // follow the active Play3, then the queued Hide/Show delivers and its own
  // Play4 settles. Play2 stays pending forever.
  const h = roomFixture();
  await startRoomSecondShow(h);
  assert.equal(h.plays.length, 3);

  h.setClock(2500);
  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  // Show1 followed Play3: its Hides/Shows delivered and the queued second
  // Show started its own Play4 and waits for it.
  assert.equal(h.plays.length, 4);
  assert.equal(h.events.filter(e => e.op === 'show').length >= 2, true);
  assert.equal(h.events.filter(e => e.op === 'hide').length >= 4, true);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);

  h.setClock(2600);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false, 'obsolete Play2 never settles');
  assert.equal(h.c.audioOwner.snapshot().ok, true);
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);

  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1, 'queued GL input delivers after both Shows complete');
});

test('S21-01: stale obsolete success does not advance an already-delivering Show', async () => {
  // Native: the owner Show at 0x4e260 blocks on its current synchronous
  // playMusic call (prepare 0x3bc84/start 0x3bc8a), not on an abandoned
  // attempt. Resolving Play2 while Play3 is pending must not deliver
  // Hide/Show, must not start Play4 and must keep the timer held.
  const h = roomFixture();
  await startRoomSecondShow(h);
  h.setClock(2500);
  h.plays[1].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 3, 'no Play4 while the active replacement is pending');
  assert.equal(h.events.some(e => e.op === 'show' && e.clock === 2500), false);
  assert.equal(h.frame.busy, true);
  assert.equal(h.c.frameLoop.nativeTimer.busy, true);
  assert.equal(h.c.audioOwner.snapshot().pending, true);

  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 4);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});

test('S21-01: already-delivering Show completes when its replacement fails asynchronously', async () => {
  // Native: a failed playMusic start still returns to the owner Show at
  // 0x4e260, which completes at 0x4e264. The port surfaces the failure with
  // a notice and releases the timer/frame; the failed clip is not live, so
  // the queued second Show completes without starting Play4.
  const h = roomFixture();
  await startRoomSecondShow(h);
  h.setClock(2500);
  h.plays[2].reject(new Error('controlled async failure'));
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.plays.length, 3, 'failed audio is not live: no Play4');
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.events.some(e => e.op === 'show'), true);
  assert.equal(h.events.some(e => e.op === 'hide'), true);
  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1);
});

test('S21-01: already-delivering Show completes when its replacement throws synchronously', async () => {
  // Native: playMusic prepare/start 0x3bc84/0x3bc8a run inside the JNI call;
  // a synchronous throw still completes the attempt, so the waiting Show at
  // 0x4e260 must retire its obsolete subscription instead of hanging on it.
  const h = roomFixture({ failAttempt: 3 });
  h.c.ensureTrack('bgm:8', 7);
  h.plays[0].resolve();
  await settle();
  h.hide(1800);
  h.show(2000);
  await settle();
  assert.equal(h.plays.length, 2);
  h.hide(2010);
  h.show(2020);
  await settle();
  assert.equal(h.events.some(e => e.op === 'play-throw'), true);
  assert.equal(h.plays.length, 2, 'the sync throw creates no new preparation');
  h.setClock(2500);
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.c.audioOwner.snapshot().pending, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  let deliveredKeys = 0;
  h.frame.input('key', () => { deliveredKeys += 1; });
  await settle();
  assert.equal(deliveredKeys, 1);
});

test('S21-01: ending-gallery Show follows its replacement across a second Hide/Show', async () => {
  // Native: KeywordMenu_OnMsgOpen 0x4cec4 installs MainFrame_ShowNotifySM
  // 0x4e228, which starts SM_PlayBg(1); its timer arms at 0x4e264 only after
  // the owner callback completes. Same suspended-replacement rule as the
  // room owner, plus later title frames advance.
  const h = roomFixture({ screen: 'title', view: 'endings' });
  await startRoomSecondShow(h);
  assert.equal(h.plays.length, 3);
  h.setClock(2500);
  h.plays[2].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays.length, 4);
  h.setClock(2600);
  h.plays[3].resolve();
  await settle();
  h.frame.retry();
  await settle();
  assert.equal(h.plays[1].resolved, false);
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  const frames = h.c.gameFrame;
  for (let t = 2650; t <= 2850; t += 50) {
    h.setClock(t);
    h.c.frameLoop();
    await settle();
  }
  assert.ok(h.c.gameFrame > frames, 'later title Processes run after both Shows complete');
  assert.equal(h.frame.busy, false);
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
});
