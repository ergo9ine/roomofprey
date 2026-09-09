import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { appSource, hostContext } from './helpers/s07-host.js';

function fixture() {
  let wall = 1000;
  const listeners = [], effects = [], frame = createBusyFrame();
  // Model the real createAudioOwner settlement: hold-pause makes the
  // delivered snapshot silent, so delivered HideNotify never double-pauses.
  let audioPaused = false;
  const doc = { hidden: false, addEventListener: (type, fn) => listeners.push([type, fn]) };
  const session = { gamePack: { id: 1 }, snapshot: () => ({ wait: null }) };
  const c = hostContext(['onAppHidden', 'onAppVisible', 'pauseTimerForAppHide',
    'resumeTimerAfterAppShow', 'pauseTimer', 'resumeTimer', 'shouldResumeTimer'], {
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    document: doc, pack1FrameDelivery: frame, appHidden: false, paused: false,
    halt: null, mg: null, secondary: null, lastSnap: { wait: null },
    pendingAppTimerResume: null, pendingRoomTimerResume: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false, isRoomIdle: snap => snap.wait === null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: 1000,
    lastPlaytimeTick: 1000, playtimeMs: 0, lastTick: 1000, gameTickMs: 55,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    timerRun: { minutes: 1, running: true, endsAt: 61000, remainingMs: 60000 },
    frameLoop: Object.assign(() => {}, { nativeTimer: { period: 55, deadline: 1055, epoch: 0 } }),
    audioOwner: { snapshot: () => audioPaused ? { held: true, ok: false } : { ok: true },
      pauseBgm: () => { audioPaused = true; effects.push('audio-hide'); } },
    pack1HostBoundary: { flush: () => effects.push('touch-up') },
    isOptionsAudioHeld: () => false, desiredTrackKey: () => 'bgm:0',
    ensureTrack: () => effects.push('audio-show'),
  });
  const block = parse(appSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .find(n => n.type === 'IfStatement' && appSource.slice(n.start, n.end).includes('let bgmHiddenLive'));
  vm.runInContext(appSource.slice(block.start, block.end), c);
  return { c, frame, effects, time(value) { wall = value; },
    visibility(hidden) {
      doc.hidden = hidden;
      for (const [type, fn] of listeners) if (type === 'visibilitychange') fn();
      if (hidden) c.onAppHidden(); else c.onAppVisible();
    } };
}

// S21-02: GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c before
// PlaytimePause(1) 0x3d774 / TimerPause(1) 0x3d780, so a busy Hide silences
// audio at the request (before the flush at delivery) and never pauses a
// second time.
test('S21-07: both actual hide callback families bank playtime and armed gas through completion', () => {
  const h = fixture(), token = h.frame.begin();
  h.time(1020); h.visibility(true);
  assert.equal(h.frame.pauseRequested, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true, 'S21-02: playtime banked at Hide request');
  assert.equal(h.c.timerRun.running, false, 'S21-02: gas banked at Hide request'); assert.deepEqual(h.effects, ['audio-hide']);
  h.time(1080); h.frame.finish(token);
  assert.equal(h.c.playtimeMs, 20); assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.equal(h.c.timerRun.bankedElapsedMs, 20); assert.equal(h.c.timerRun.remainingMs, 59980);
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
  h.time(2000); h.visibility(false);
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.playtimeMs, 20); assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.equal(h.c.timerRun.endsAt, 61980); assert.equal(h.c.frameLoop.nativeTimer.deadline, 2030);
});

// DEX pause198 0x3d1b4..0x3d1ca queues cancelActiveTouches before pause;
// lambda188 rejects requested-pause keys, lambda189 still delivers touches.
test('S21-07: queued key drops but prior touch reaches the owner before touch-UP and Hide', () => {
  const h = fixture(), token = h.frame.begin(), events = [];
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  h.visibility(true); h.frame.input('touch', () => events.push('late-touch'));
  h.frame.finish(token);
  assert.deepEqual(events, ['touch']);
  // S21-02: audio is silenced at the Hide request, ahead of the touch-UP at finish.
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
});

test('S21-07: rapid Hide/Show drops queued paused input before the next GL Show', () => {
  const h = fixture(), token = h.frame.begin(), events = [];
  h.visibility(true); h.visibility(false);
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  h.time(1080); h.frame.finish(token);
  assert.deepEqual(events, []);
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up']);
  assert.equal(h.frame.guestPaused, true);
  h.frame.retry();
  assert.deepEqual(h.effects, ['audio-hide', 'touch-up', 'audio-show']);
  assert.equal(h.c.appHidden, false); assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1110);
});

// DEX resumeGuestOnGlThreadIfNeeded 0x3d264..0x3d2a4 returns on failed
// readiness without clearing guestResumeRequested; onDrawFrame 0x3cfac
// retries it before NativeBridge.frame (0x3cfb2).
test('S21-07: pending Show survives rejected retries and resumes once when ready', () => {
  let ready = true;
  const events = [], frame = createBusyFrame({ ready: () => ready });
  const token = frame.begin();
  frame.notify(true, () => events.push('hide'));
  frame.notify(false, () => events.push('show'));
  ready = false;
  frame.finish(token);
  frame.retry(); frame.retry();
  assert.deepEqual(events, ['hide']);
  assert.equal(frame.guestPaused, true);
  ready = true;
  frame.retry(); frame.retry();
  assert.deepEqual(events, ['hide', 'show']);
  assert.equal(frame.guestPaused, false);
});

// MainActivity$GameSurface.resumeGuestForActivity 0x3d224: sets guestResumeRequested=true
// and activityPauseRequested=false via requestRender, leaving guestPaused=true.
// lambda$queueKey$2 0x3cea8 and lambda$queueTouch$3 0x3cf18 reject inputs while guestPaused.
// resumeGuestOnGlThreadIfNeeded 0x3d254 clears guestPaused and calls resume only in onDrawFrame.
test('S21-R4-02: app resume is a pending request; guest stays paused and rejects input until onDraw retry', () => {
  const h = fixture(), events = [];
  h.visibility(true);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide']);
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.c.appHidden, true);

  // Return to app while idle (no frame in flight)
  h.time(1500);
  h.visibility(false);
  // Guest stays paused; ShowNotify has not rearmed timer or unpaused playtime
  assert.equal(h.frame.guestPaused, true);
  assert.equal(h.frame.pauseRequested, false);
  assert.equal(h.c.appHidden, true);
  assert.equal(h.c.retainedNativePlaytimePaused, true);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide']);

  // Key and touch arriving ahead of onDrawFrame are dropped
  h.frame.input('key', () => events.push('key'));
  h.frame.input('touch', () => events.push('touch'));
  assert.deepEqual(events, []);

  // onDrawFrame boundary (retry) processes resume and unpauses guest
  h.frame.retry();
  assert.equal(h.frame.guestPaused, false);
  assert.equal(h.c.appHidden, false);
  assert.equal(h.c.retainedNativePlaytimePaused, false);
  assert.deepEqual(h.effects, ['touch-up', 'audio-hide', 'audio-show']);
  assert.equal(h.c.frameLoop.nativeTimer.deadline, 1530);
});
