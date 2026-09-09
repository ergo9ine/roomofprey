// GameFrame_ShowNotify 0x3d748: bl SM_PlayBg 0x5c76c at 0x3d750, then
// PlaytimePause(0) at 0x3d758, tail GameFrame_TimerPause(0) 0x3d6d8.
// SM_PlayBg tails PlayBgmSound 0x5c6c4; the music branch bl MC_mdaPlay
// 0x62b5c at 0x5c718, which calls clipPlayMusic 0x65ef4 at 0x62b9c and
// does not return until that prepare/start finishes.
// MainFrame_ShowNotify 0x4e234 calls the owner ShowNotify at 0x4e260, then
// bl MyTimer_setTimer 0x56818 at 0x4e264. MyTimer_setTimer moves 30 at
// 0x56848. MC_knlSetTimer 0x620cc samples currentTime at 0x62104 and adds
// the delay at 0x62114, so the first deadline is settleTime+30.
// EventMgr's Show callback blocks in the same SM_PlayBg without clock calls
// (see the EventMgr cases below); MiniGame Show callbacks are not held.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { hostFunctions, settle } from './helpers/s07-host.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { bgmAudio } from '../src/resources/assets.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const appSource = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' });

function fnText(name) {
  for (const item of ast.body) {
    const node = item.type === 'ExportNamedDeclaration' ? item.declaration : item;
    if (node?.type === 'FunctionDeclaration' && node.id?.name === name) {
      return appSource.slice(node.start, node.end);
    }
  }
  return '';
}

function blockFrom(at) {
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, 'visibility guard present');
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

const marker = "document.addEventListener('visibilitychange'";
const firstAt = appSource.indexOf(marker);
const secondAt = appSource.indexOf(marker, firstAt + marker.length);
assert.ok(firstAt > 0 && secondAt > firstAt, 'both visibility listeners are present');

const HOST = [
  'createAudioGuard', 'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'installFirstGestureHooks', 'createAudioOwner',
  'isOptionsAudioHeld', 'pack1MinigameTrackKey',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'nativeFrameLoadOwner', 'queueNativeBgmPrepare', 'ensureTrack',
  'onAppHidden', 'onAppVisible', 'frameLoop',
];

function boot({ wait, timerRunning }) {
  const listeners = [];
  const plays = [];
  const frameLoads = [];
  const snap = { error: null, wait, queue: [] };
  const remainingMs = 599000;
  const clock = { wall: 131000 };
  const frame = createBusyFrame();
  const sandbox = {
    plays, frameLoads, listeners, clock, snap,
    GAME_PACK: { id: 1 },
    NATIVE_EFFECT_HANDLES: 11,
    SFX_GATED_BY_SFX_OPTION: false,
    screen: 'game',
    request: 7,
    paused: false,
    halt: null,
    appHidden: false,
    mg: null,
    secondary: null,
    rankingOverlay: null,
    titleMenu: null,
    muted: false,
    bgmEnabled: true,
    playingBgmKey: null,
    bgmPlayOk: false,
    nativeShowBgmHold: null,
    nativeFramePrepareAtStart: null,
    pendingAppTimerResume: null,
    pendingNativeTitleReturn: null,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    quickSaveState: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    playtimeMs: 0,
    lastPlaytimeTick: 131000,
    lastTick: 131000,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    timerExpired: false,
    inputRan: false,
    inputSawRunning: null,
    pumpError: null,
    session: { gamePack: { id: 1 }, wait, snapshot: () => snap },
    lastSnap: snap,
    timerRun: {
      running: timerRunning, remainingMs, minutes: 10,
      endsAt: 131000 + remainingMs,
    },
    gate: { isCurrent: (token) => token === 7 },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    processNativeTitleReturn: () => false,
    paintOwner: { busy: () => false },
    tickTimer() {},
    isRoomIdle,
    bgmAudio,
    desiredTrackKey: () => 'bgm:2',
    manifest: { audioByName: new Map([['snd/_S_BG_02.ogg', { src: '/snd/_S_BG_02.ogg' }]]) },
    notify() {},
    queueNativeFrameLoad(...args) { frameLoads.push(args); return null; },
    requestAnimationFrame() {},
    gameStep() { throw new Error('Process ran before PlayBgmSound returned'); },
    Date: { now() { return clock.wall; } },
    gameTouchClock() { return clock.wall; },
    performance: { now() { return clock.wall; } },
    pack1FrameDelivery: frame,
    document: {
      hidden: false,
      addEventListener(type, fn) {
        if (type === 'visibilitychange') listeners.push(fn);
      },
    },
    window: { addEventListener() {} },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext([
    hostFunctions(HOST),
    fnText('deferRoomShowClocksForBgm'),
    blockFrom(firstAt),
    blockFrom(secondAt),
  ].filter(Boolean).join('\n'), ctx);
  vm.runInContext(`
    audioOwner = createAudioOwner({
      createPlayer(src) {
        const el = {
          src, volume: 1, currentTime: 0, loop: false, paused: true,
          play() {
            let resolve, reject;
            const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
            plays.push({ resolve, reject, el });
            el.paused = false;
            return promise;
          },
          pause() { el.paused = true; },
          load() {},
          removeAttribute() { this.src = ''; },
        };
        return el;
      },
      notify() {},
      noticeSeqOf: () => 0,
      nativeSoundPool: true,
    });
    audioOwner.markRoomTransition({ nativePack1: true, key: 'bgm:2' });
    audioOwner.startBgm('bgm:2', '/snd/_S_BG_02.ogg', { nativeRoom: true, nativeMapLoad: true });
    frameLoop.nativeTimer = { epoch: 0, busy: false, deadline: null, period: 55 };
  `, ctx);
  return { ctx, frame, listeners, plays, frameLoads, clock };
}

async function prime(host) {
  assert.equal(host.plays.length, 1, 'map load starts one clip');
  host.plays[0].resolve();
  await settle();
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the clip is playing before hide');
  assert.equal(host.ctx.audioOwner.nativeBgmPrepareProgress(), null, 'the first prepare has settled');
}

function fire(host, hidden) {
  host.ctx.document.hidden = hidden;
  for (const fn of host.listeners) fn();
}

test('S18-V01: room Show prepares BGM before gas, playtime and the 30 ms deadline', async () => {
  const host = boot({ wait: null, timerRunning: true });
  await prime(host);
  fire(host, true);
  assert.equal(host.ctx.timerRun.running, false, 'HideNotify pauses gas before the show');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'HideNotify pauses playtime');
  assert.equal(host.ctx.playtimeMs, 0, 'a zero-length hide adds no playtime');
  fire(host, false);
  assert.equal(host.plays.length, 1, 'Show stays queued until the frame pump delivers it');
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'delivered ShowNotify calls PlayBgmSound');
  // The base host resumes gas inside this Show, before play() settles.
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: gas stays paused until PlayBgmSound returns');
  assert.equal(host.ctx.pumpError, null, 'frameLoop returns while the prepare is in flight');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'S18-V01: playtime stays paused until PlayBgmSound returns');
  assert.equal(host.ctx.playtimeMs, 0, 'hidden playtime is not counted while prepare is in flight');
  assert.notEqual(host.ctx.frameLoop.nativeTimer.deadline, 131030, 'S18-V01: now+30 is not reserved at show time');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, true, 'timerCB does not Process during PlayBg');
  assert.equal(host.frame.busy, true, 'the Show transaction still owns the GL queue');
  assert.equal(host.frameLoads.length, 0, 'Show prepare is not a later Process frame barrier');
  host.ctx.pack1FrameDelivery.input('key', () => {
    host.ctx.inputRan = true;
    host.ctx.inputSawRunning = host.ctx.timerRun.running;
  });
  assert.equal(host.ctx.inputRan, false, 'input waits until PlayBg returns');
  host.clock.wall = 131300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.timerRun.running, true, 'TimerPause(0) runs after the clip starts');
  assert.equal(host.ctx.timerRun.remainingMs, 599000, 'the banked span is preserved');
  assert.equal(host.ctx.timerRun.endsAt, 131300 + 599000, 'gas re-anchors at prepare settlement');
  assert.equal(host.ctx.retainedNativePlaytimePaused, false, 'PlaytimePause(0) runs after the clip starts');
  assert.equal(host.ctx.lastPlaytimeTick, 131300, 'playtime re-anchors at prepare settlement');
  assert.equal(host.ctx.playtimeMs, 0, 'no hidden interval was added');
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the room owner 55 ms period');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released');
  assert.equal(host.frame.busy, false, 'the Show transaction has finished');
  assert.equal(host.ctx.inputRan, true, 'queued input runs after the clocks resume');
  assert.equal(host.ctx.inputSawRunning, true, 'input is not delivered ahead of TimerPause(0)');
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the room clip is playing');
});

// EventMgr_OnMsgEvent 0x377f0 loads GOT[0x76cb0] = MainFrame_ShowNotifySM
// 0x4e228 (0x3780c/0x3781c) and passes it as MainFrame_ElementAt's sixth
// argument, stored as the frame Show callback at 0x4dac4..0x4dac8.
// MainFrame_ShowNotifySM is `mov r0,#1; b SM_PlayBg` (0x4e228/0x4e22c): it
// blocks in the same PlayBgmSound prepare, has no PlaytimePause/TimerPause,
// and MainFrame_ShowNotify 0x4e260 calls it before MyTimer_setTimer 0x4e264.
test('S18-V01: an EventMgr show arms the 30 ms deadline only after PlayBg returns, keeping inherited clocks', async () => {
  const host = boot({ wait: 'dialogue', timerRunning: false });
  await prime(host);
  const pausedTimer = host.ctx.timerRun;
  fire(host, true);
  // Approved ROP1-B80 (S21-03): Hide pauses playtime across every live game owner.
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'Approved ROP1-B80 (S21-03): EventMgr Hide pauses playtime');
  fire(host, false);
  assert.equal(host.plays.length, 1, 'EventMgr Show stays queued until the frame pump delivers it');
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'the dialogue show still restarts BGM');
  assert.equal(host.ctx.pumpError, null, 'frameLoop returns while EventMgr PlayBg is in flight');
  assert.equal(host.ctx.timerRun, pausedTimer, 'EventMgr Show leaves the paused gas object alone');
  assert.equal(host.ctx.timerRun.running, false, 'an audio-only Show does not unpause gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'playtime stays paused while EventMgr PlayBg prepares');
  // The base host stores Date.now()+30 = 131030 inside this Show.
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, null,
    'S18-V01: MyTimer_setTimer does not sample now+30 while SM_PlayBg is blocked');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, true, 'S18-V01: timerCB does not Process during PlayBg');
  assert.equal(host.frame.busy, true, 'S18-V01: the EventMgr Show transaction still owns the GL queue');
  host.ctx.pack1FrameDelivery.input('key', () => {
    host.ctx.inputRan = true;
    host.ctx.inputSawRunning = host.ctx.timerRun.running;
  });
  assert.equal(host.ctx.inputRan, false, 'S18-V01: input waits until PlayBg returns');
  host.clock.wall = 131300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the 55 ms period');
  assert.equal(host.ctx.frameLoop.nativeTimer.scheduledShowTick, undefined, 'show marker is cleaned up after release');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released');
  assert.equal(host.frame.busy, false, 'the Show transaction has finished');
  assert.equal(host.ctx.inputRan, true, 'queued input runs after the Show returns');
  assert.equal(host.ctx.timerRun, pausedTimer, 'EventMgr Show still leaves the gas object alone');
  assert.equal(host.ctx.timerRun.running, false, 'no TimerPause(0) on the EventMgr path');
  assert.equal(host.ctx.timerRun.endsAt, 131000 + 599000, 'the inherited gas anchor is unchanged');
  assert.equal(host.ctx.inputSawRunning, false, 'input sees the inherited paused gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, false, 'Approved ROP1-B80 (S21-03): playtime resumes after PlayBg settles');
  assert.equal(host.ctx.lastPlaytimeTick, 131300, 'Approved ROP1-B80 (S21-03): playtime re-anchors at prepare settlement');
  assert.equal(host.ctx.playtimeMs, 0, 'the EventMgr Show adds no playtime');
  assert.equal(host.ctx.audioOwner.snapshot().ok, true, 'the dialogue clip is playing');
});

test('S18-V01 / Approved ROP1-B108 (S21-01): EventMgr running gas pauses on Hide and resumes only after Show BGM hold settles (including opcode-28 title wait)', async () => {
  const host = boot({ wait: 'title', timerRunning: true });
  host.ctx.retainedNativePlaytimePaused = true;
  await prime(host);
  const runningTimer = host.ctx.timerRun;
  fire(host, true);
  assert.equal(host.ctx.timerRun.running, false, 'Approved ROP1-B108 (S21-01): EventMgr Hide pauses running gas');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'EventMgr HideNotifySM keeps inherited playtime pause');
  host.clock.wall = 141000;
  fire(host, false);
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.plays.length, 2, 'EventMgr Show restarts BGM');
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: EventMgr gas stays paused while PlayBg prepares');
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, null, 'S18-V01: deadline stays unset while PlayBg prepares');
  // A RAF at +25 ms would cross 141030 - 10 if Show had armed 141030 early.
  host.clock.wall = 141025;
  try { host.ctx.frameLoop(0); } catch (error) { host.ctx.pumpError = error; }
  assert.equal(host.ctx.pumpError, null, 'S18-V01: frameLoop does not admit Process while PlayBg is pending');
  assert.equal(host.ctx.timerRun.running, false, 'S18-V01: EventMgr gas stays paused across pending PlayBg RAF');
  host.clock.wall = 141300;
  host.plays[1].resolve();
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 141330, 'MC_knlSetTimer stores settleTime+30');
  // Approved ROP1-B19 (S06-06) / ROP1-B68 (S18-03) / ROP1-B79 (S21-02): Show retains the owner's 55 ms period.
  assert.equal(host.ctx.frameLoop.nativeTimer.period, 55, 'MyTimer_setTimer retains the 55 ms period');
  assert.notEqual(host.ctx.timerRun, runningTimer, 'Approved ROP1-B108 (S21-01): paused/resumed gas timer is re-anchored');
  assert.equal(host.ctx.timerRun.running, true, 'Approved ROP1-B108 (S21-01): EventMgr Show resumes the gas timer this Hide paused');
  assert.equal(host.ctx.timerRun.endsAt, 141300 + 599000, 'Approved ROP1-B108 (S21-01): running gas re-anchors at Show PlayBg settlement');
  assert.equal(host.ctx.retainedNativePlaytimePaused, true, 'paused playtime is not unpaused by EventMgr Show');
  assert.equal(host.ctx.retainedNativePlaytimeAnchor, 0, 'playtime anchor is not rewritten by EventMgr Show');
});

test('S18-V01: an EventMgr show whose PlayBg fails still arms settleTime+30', async () => {
  const host = boot({ wait: 'dialogue', timerRunning: false });
  await prime(host);
  fire(host, true);
  fire(host, false);
  host.ctx.pack1FrameDelivery.retry();
  assert.equal(host.plays.length, 2, 'the dialogue show still restarts BGM');
  assert.equal(host.frame.busy, true, 'the Show holds the GL queue while prepare is pending');
  host.clock.wall = 131450;
  host.plays[1].reject(Object.assign(new Error('decode'), { name: 'NotSupportedError' }));
  await settle();
  assert.equal(host.ctx.frameLoop.nativeTimer.deadline, 131480, 'a failed prepare still returns to MyTimer_setTimer');
  assert.equal(host.ctx.frameLoop.nativeTimer.busy, false, 'the held callback is released after failure');
  assert.equal(host.frame.busy, false, 'the Show transaction finishes after failure');
  assert.equal(host.ctx.timerRun.running, false, 'failure does not unpause the inherited gas');
});
