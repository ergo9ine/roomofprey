/** S23-04 (round 3) — resumed input stays closed until the first resumed frame.
 *
 *  Native (shipped classes.dex / libmidas_bridge.so):
 *   - MainActivity$GameSurface.lambda$queueKey$2 (code 0x3cea8) reads
 *     guestPaused at file 0x3cec8 and if-nez branches straight to return
 *     (0x3cecc -> 0x3ceea): keys queued while paused are dropped.
 *   - resumeGuestForActivity (0x3d224) sets resumeRequested and clears
 *     activityPauseRequested (0x3d240/0x3d246) but never clears guestPaused.
 *   - GameSurface.onDrawFrame calls resumeGuestOnGlThreadIfNeeded at 0x3cfac
 *     and NativeBridge.frame at 0x3cfb2 back-to-back; resume clears
 *     guestPaused at 0x3d296. No queued key can interpose.
 *   - On ARM64 the bridge frame loop runs timerLoop at 0x1aa978 and then the
 *     queued MTX result at 0x1aa988..0x1aaa40, so the first resumed frame
 *     commits the purchase success before guest keys become live.
 *
 *  The test executes the real src/app.js owners: rop2OnAppShow (hold),
 *  rop2InputLive (the gate the key/pointer boundary consults) and
 *  rop2ResumeInputFrameDone (called from the admitted-frame finally AFTER
 *  flushHostFrameTail). On the base it fails because show makes input live
 *  immediately.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

import { exprSource, fnSource } from './helpers/host-input-source.js';

function host() {
  const ctx = vm.createContext({
    gate: { isCurrent: () => true },
    token: 1,
    document: { hidden: false },
    Date,
    rop2AppHidden: true,
    rop2ResumeInputHeld: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2GameStarted: false,
    rop2WorldSaveStep: 0,
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2: {
      session: null,
      menuLoading: null,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      gameplayResumeAt: 0,
      playtimePaused: false,
    },
    rop2Host: {
      title: { showNotify: () => {} },
      audio: { resume: () => {} },
    },
    setRoP2FrameSliceMs: () => {},
    hostCtx: {},
    canvas: { dataset: {} },
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2VmFn: () => ({ call: () => {} }),
  });
  vm.runInContext(fnSource('hostKeyDeliveryAllowed'), ctx);
  vm.runInContext(`rop2InputLive = (${exprSource('rop2InputLive')});`, ctx);
  vm.runInContext(fnSource('rop2OnAppShow'), ctx);
  return ctx;
}

test('S23-04: keys are refused between show and the first admitted resumed frame', () => {
  const ctx = host();
  assert.equal(ctx.rop2InputLive(), false, 'hidden app swallows input');

  ctx.rop2OnAppShow();
  assert.equal(ctx.rop2AppHidden, false, 'the visibility handler is live again');
  assert.equal(ctx.rop2InputLive(), false, 'guestPaused: keys before the first resumed frame are dropped');

  vm.runInContext(fnSource('rop2ResumeInputFrameDone'), ctx);
  ctx.rop2ResumeInputFrameDone();
  assert.equal(ctx.rop2InputLive(), true, 'the resumed frame committed its queued result; keys are live');
});

test('S23-04 wiring: the resumed frame releases only AFTER the bridge tail', () => {
  const frame = fnSource('rop2FrameOwnerOnce');
  const flush = frame.indexOf('flushHostFrameTail');
  const release = frame.indexOf('rop2ResumeInputFrameDone');
  assert.ok(flush >= 0 && release > flush, 'the gate opens after the queued MTX result is flushed');
});

test('S23-04: first completed resumed host frame without due timer releases input gate', async () => {
  const log = [];
  class FixedDate extends Date { static now() { return 1000; } }
  const ctx = vm.createContext({
    gate: { isCurrent: () => true },
    token: 1,
    document: { hidden: false },
    Date: FixedDate,
    Promise,
    rop2AppHidden: true,
    rop2ResumeInputHeld: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2GameStarted: false,
    rop2WorldSaveStep: 0,
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2: {
      session: null,
      menuLoading: null,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      gameplayResumeAt: 0,
      playtimePaused: false,
    },
    rop2Host: {
      title: { showNotify: () => {}, flushHostFrameTail: () => log.push('bridge-tail') },
      audio: { resume: () => {}, handle: () => {} },
    },
    setRoP2FrameSliceMs: () => {},
    getRoP2FrameSliceMs: () => 50,
    hostCtx: {},
    canvas: { dataset: {} },
    renderer: { present: () => {} },
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2VmFn: () => ({ call: () => {} }),
    rop2GameSlice: () => true,
    rop2PaintFrame: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2OptOverlay: null,
  });
  for (const name of ['hostKeyDeliveryAllowed', 'rop2OnAppShow', 'rop2ResumeInputFrameDone', 'rop2FrameOwnerOnce']) {
    vm.runInContext(fnSource(name), ctx);
  }
  vm.runInContext(`rop2InputLive = (${exprSource('rop2InputLive')});`, ctx);

  ctx.rop2OnAppShow(); // rop2FrameDue = 1000 + 10 = 1010
  assert.equal(ctx.rop2InputLive(), false, 'input held immediately after show');

  // Callback at same millisecond as show (nowMs=1000, deadline=1010): no timer due
  const admitted = await ctx.rop2FrameOwnerOnce(1000);
  assert.equal(admitted, false, 'timerLoop admitted no timer (1000 + 10 <= 1010)');
  assert.equal(log.length, 1, 'flushHostFrameTail ran once in frame tail');
  assert.equal(ctx.rop2InputLive(), true, 'input gate opened after completed host frame');
});
