/** S16-R4-01: BGM restarts at the first resumed host frame boundary,
 *  not inside the visibility/focus show notification handler.
 *
 *  Native (classes.dex, libroomofprey2.arm32, libmidas_bridge.so):
 *   - MainActivity$GameSurface.resumeGuestForActivity @0x3d224 (classes.dex):
 *     0x3d23e..0x3d246 sets guestResumeRequested=1 and activityPauseRequested=0;
 *     0x3d24a calls glSurfaceView.requestRender(), leaving guestPaused set and
 *     the stopped BGM silent.
 *   - MainActivity$GameSurface.onDrawFrame / resumeGuestOnGlThreadIfNeeded @0x3cfac:
 *     0x3cfac calls resumeGuestOnGlThreadIfNeeded immediately before NativeBridge.frame
 *     at 0x3cfb2. The helper invokes NativeBridge.resume at 0x3d29a, running the show
 *     callback on the first resumed GL frame.
 *   - MainFrame_GameShowNotifySM @0x5bfe8 (guest ARM):
 *     0x5bff8..0x5c000 gates on _bInGame; 0x5c004..0x5c008 calls SM_PlayBg(1) @0x71618,
 *     which restarts the retained _pBgmClip from offset 0.
 *   - NativeBridge.resume @0x1a8bb4 (libmidas_bridge.so):
 *     invokes guest export nativeResumeApp @0x7cfd4 -> resumeClet @0x22f90 -> MainFrame_ShowNotify.
 *
 *  Port:
 *   - src/app.js: rop2OnAppShow queues audio resume to execute on the first resumed host frame
 *     (rop2FrameOwnerOnce), immediately before its guest/frame work, while rop2ResumeInputHeld
 *     is still true.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { exprSource, fnSource } from './helpers/host-input-source.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

test('S16-R4-01: stopped BGM remains silent inside rop2OnAppShow and restarts at the first resumed frame', async () => {
  const players = [];
  const log = [];
  let nowMs = 1000;
  class MockDate extends Date {
    static now() { return nowMs; }
  }

  const audio = createRoP2AudioAdapter({
    inGame: () => true,
    elementOwner: () => 'GameFrame',
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauseCount: 0,
        play() { this.plays += 1; log.push(`play:${this.initialSrc}`); },
        pause() { this.pauseCount += 1; log.push(`pause:${this.initialSrc}`); },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  // Play in-game BGM 1
  audio.playIntent({ play: 'bgm', id: 1, loop: 1 });
  assert.equal(players.length, 1);
  assert.equal(players[0].plays, 1);
  assert.equal(players[0].initialSrc, bgmSrc(1));

  const ctx = vm.createContext({
    gate: { isCurrent: () => true },
    token: 1,
    document: { hidden: false },
    Date: MockDate,
    Promise,
    rop2HostBoundary: null,
    rop2AppHidden: false,
    rop2ResumeInputHeld: false,
    rop2ResumeAudioPending: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: { isOpen: () => false },
    rop2: {
      session: { snapshot: () => null, funcQueue: [], wait: null },
      menuLoading: null,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      gameplayResumeAt: 0,
      playtimePaused: false,
      resumeAudioPending: false,
    },
    rop2Host: {
      title: { showNotify: () => {}, flushHostFrameTail: () => {} },
      audio,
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

  for (const name of ['hostKeyDeliveryAllowed', 'rop2OnAppHide', 'rop2OnAppShow', 'rop2ResumeInputFrameDone', 'rop2FrameOwnerOnce']) {
    vm.runInContext(fnSource(name), ctx);
  }
  vm.runInContext(`rop2InputLive = (${exprSource('rop2InputLive')});`, ctx);

  // 1. Hide app
  nowMs = 1200;
  ctx.rop2OnAppHide();
  assert.equal(ctx.rop2AppHidden, true);
  assert.equal(players[0].pauseCount, 1, 'BGM 1 paused on hide');

  // 2. Show app
  nowMs = 2000;
  log.length = 0;
  ctx.rop2OnAppShow();
  assert.equal(ctx.rop2AppHidden, false);
  assert.equal(ctx.rop2ResumeInputHeld, true, 'input held immediately after show');
  assert.equal(ctx.rop2InputLive(), false, 'input live is false while held');

  // NATIVE: classes.dex resumeGuestForActivity (0x3d224) requests render only;
  // stopped BGM remains silent until resumeGuestOnGlThreadIfNeeded (0x3cfac).
  // On the unpatched base, audio.resume() ran synchronously inside rop2OnAppShow.
  const playsInsideShow = players.filter(p => p.plays > (p === players[0] ? 1 : 0));
  assert.equal(
    playsInsideShow.length,
    0,
    'stopped BGM must remain silent inside rop2OnAppShow before the first resumed host frame',
  );

  // 3. First resumed host frame executes (P2L9-NAT-01: MainFrame_ShowNotify arms
  // MyTimer at 2010 -> 2020; timerLoop fresh sample 2010 is not > 2010, so not admitted)
  nowMs = 2010;
  const admitted = await ctx.rop2FrameOwnerOnce(nowMs);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(ctx.rop2ResumeInputHeld, false, 'input hold released after frame completes');
  assert.equal(ctx.rop2InputLive(), true, 'input is live after frame completes');

  // BGM restarts at the frame boundary
  const bgm1Players = players.filter(p => p.initialSrc === bgmSrc(1));
  assert.equal(bgm1Players.length, 2, 'second player created for fresh BGM 1 restart from offset 0');
  assert.equal(bgm1Players[1].plays, 1, 'fresh BGM 1 player played on resumed frame');

  // 4. Subsequent host frame at >= arm + 1 ms is admitted
  nowMs = 2011;
  const admittedLater = await ctx.rop2FrameOwnerOnce(nowMs);
  assert.equal(admittedLater, true, 'subsequent host frame at >= arm + 1 ms is admitted');
  assert.equal(bgm1Players.length, 2, 'no second BGM restart on subsequent frame');
});

test('S16-R4-01: rop2GameSlice has no redundant audioResumePending drain before rop2EventTouchFrameHead', () => {
  // onDrawFrame @0x3cfac drains resume once per resume on the GL thread before NativeBridge.frame;
  // timerLoop @0x80a98 / GameFrame_Process do not duplicate resume. rop2FrameOwnerOnce is the
  // single host frame boundary that drains resumeAudioPending.
  const root = path.resolve(fileURLToPath(import.meta.url), '..', '..');
  const appSrc = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
  const sliceMatch = /function rop2GameSlice\([\s\S]*?\{([\s\S]*?)rop2EventTouchFrameHead/.exec(appSrc);
  assert.ok(sliceMatch, 'rop2GameSlice and rop2EventTouchFrameHead found');
  assert.doesNotMatch(
    sliceMatch[1],
    /audioResumePending/,
    'rop2GameSlice must not contain redundant audioResumePending drain before rop2EventTouchFrameHead',
  );
});
