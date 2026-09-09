/**
 * Round-10 Surface S05 approved original-bug improvement:
 * Approved ROP1-B113 (S05-01, round 10) — Wall (ID0) and dryer (ID1) keyboard
 * latch across activity Hide/Show when a physical release is dropped hidden.
 *
 * Native reference (`libroomofprey1.arm32` + `classes.dex`):
 * - `MiniGame_KeyPressed` (`0x53ff0`): `0x54010..0x5401c` checks shared
 *   `_iKeyCode` (`0x8bdf0`) `== -9999` and rejects any new DOWN while occupied;
 *   `0x5402c` stores the first raw key and `0x5403c..0x5408c` stamps
 *   `_lMouseCTime` (`0x8bde0`), backdating by existing heat for ID1 OK
 *   (`GameFrame_IsOkKey` `0x3c47c`).
 * - `MiniGame_KeyReleased` (`0x53f20`): `0x53f5c..0x53f60` clears
 *   `_lMouseCTime = 0` and `_iKeyCode = -9999`, and `0x53f6c..0x53fd8` stamps
 *   warm (`3000ms`) or hot (`10000ms`) release grace for ID1 OK.
 * - `MiniGame_KeyProc` (`0x542ac`): in popup `0` (`0x542f0..0x54310`) and
 *   result popups `2..3` (`0x54318..0x54320`, `0x54360..0x5438c`), admits only
 *   `-5`, `53`, `-16` and returns without clearing ignored keys; in active ID1
 *   (`popup == -1`), `0x543ac..0x54424` updates heat from `now - _lMouseCTime`
 *   and `0x54c68..0x54ca0` retains `_iKeyCode` while OK is held.
 * - `MiniGame_HideNotify` (`0x53b50..0x53b8c`) & `MiniGame_ShowNotify`
 *   (`0x53b08..0x53b44`): `HideNotify` stops sound and resets only IDs `4..6`
 *   lock direction `+6`, leaving `_iKeyCode` and `_lMouseCTime` intact.
 * - DEX `MainActivity$GameSurface.lambda$queueKey$2` (method `188`, `0x3cea8`,
 *   insns `0x3ceb8..0x3ceea`): drops physical `KEY_UP` while paused/hidden.
 *
 * Approved ROP1-B113 clears ignored ID0/ID1 popup keys on Hide and terminates
 * a live ID1 keyboard hold at the hide clock before deactivating, while
 * keeping admitted popup `OK`/`CLR`, `ROP1-B45` released taps, `ROP1-B97`
 * foreground dryer release matching, `ROP1-B84` gas pause, `ROP1-B103` S14
 * families, and Packs 2-6 unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { appSource, hostFunctions, settle } from './helpers/s07-host.js';
import { miniHost } from './helpers/s21-mini-host.js';
import { createBusyFrame, installBusyFrameInput } from '../src/ui/busy-frame.js';
import { createGestureGate, installHostGestureBoundary, observeHostLayout } from '../src/ui/gesture-gate.js';
import { loadManifest, bgmAudio } from '../src/resources/assets.js';
import { isPhoneKeyEvent } from '../src/ui/native-phone-keys.js';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';

const manifest = loadManifest(JSON.parse(
  fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

const HOST_FNS = [
  'isAutoplayBlockError', 'releaseAudioElement', 'mediaErrorOf',
  'createAudioGuard', 'createAudioOwner', 'ensureTrack',
  'queueNativeBgmPrepare', 'nativeFrameLoadOwner', 'pack1MinigameTrackKey',
  'hostKeyDeliveryAllowed', 'pack1InputLive', 'bindPackHostInput',
  'isEditableKeyTarget', 'keyActionFor',
  'pauseTimerForAppHide', 'resumeTimerAfterAppShow',
  'pauseTimer', 'resumeTimer', 'shouldResumeTimer', 'timerRemainingMs',
  'onAppHidden', 'onAppVisible', 'frameLoop',
];

function extractLifecycleBlock(occurrence) {
  const marker = "document.addEventListener('visibilitychange'";
  let searchFrom = 0;
  let at = -1;
  for (let n = 0; n < occurrence; n += 1) {
    at = appSource.indexOf(marker, searchFrom);
    assert.ok(at > 0, `lifecycle marker #${n + 1} present in src/app.js`);
    searchFrom = at + marker.length;
  }
  const guard = 'if (typeof document !== ';
  const start = appSource.lastIndexOf(guard, at);
  assert.ok(start >= 0 && start < at, `lifecycle guard #${occurrence} present`);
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
  throw new Error(`lifecycle block #${occurrence} unbalanced`);
}

class SyntheticKeyEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.key = init.key ?? '';
    this.code = init.code ?? (/^\d$/.test(this.key) ? `Digit${this.key}` : this.key);
    this.repeat = init.repeat ?? false;
    this.location = init.location ?? 0;
    this.ctrlKey = init.ctrlKey ?? false;
    this.altKey = init.altKey ?? false;
    this.metaKey = init.metaKey ?? false;
    this.shiftKey = init.shiftKey ?? false;
    this.isComposing = init.isComposing ?? false;
  }
}

class SyntheticPointerEvent extends Event {
  constructor(type, init = {}) {
    super(type, {
      bubbles: init.bubbles ?? true,
      cancelable: init.cancelable ?? true,
      composed: init.composed ?? true,
    });
    this.pointerId = init.pointerId ?? 1;
    this.isPrimary = init.isPrimary ?? true;
    this.button = init.button ?? 0;
    this.clientX = init.clientX ?? 120;
    this.clientY = init.clientY ?? 200;
  }
}

async function createProductionMiniHarness(t, id, { packId = 1, gasArmed = false, bgmEnabled = true } = {}) {
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevPerf = globalThis.performance;
  let clock = 100000;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.performance = { now: () => clock };
  t.after(() => {
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
    globalThis.performance = prevPerf;
  });

  const h = await miniHost(t, id);
  const { c } = h;
  const doc = globalThis.document;
  doc.defaultView = { KeyboardEvent: SyntheticKeyEvent, Event };

  const pendingPlays = [];
  const exits = [];
  const errors = [];
  const gesture = createGestureGate();
  const frame = packId === 1
    ? createBusyFrame({ ready: () => c.screen !== 'loading' && !c.halt })
    : undefined;

  Object.assign(c, {
    GAME_PACK: { id: packId, audio: null },
    manifest,
    bgmAudio,
    isPhoneKeyEvent,
    installHostGestureBoundary,
    observeHostLayout,
    screen: 'game',
    request: 1,
    session: {
      gamePack: { id: packId },
      wait: 'minigame',
      nativeRandom: null,
      snapshot: () => ({ wait: 'minigame', mapId: id === 0 ? 17 : 19 }),
    },
    lastSnap: { wait: 'minigame', mapId: id === 0 ? 17 : 19 },
    paused: false,
    halt: null,
    appHidden: false,
    muted: false,
    bgmEnabled,
    playingBgmKey: null,
    bgmPlayOk: false,
    pack1Gesture: gesture,
    pack1FrameDelivery: frame,
    pack1HostBoundary: null,
    rankingOverlay: null,
    terminalCredits: null,
    titleMenu: null,
    secondary: null,
    charSelOwnsPoint: () => false,
    isOptionsAudioHeld: () => false,
    desiredTrackKey: () => (id === 1 ? 'bgm:2' : null),
    shouldSkipVisibleBlurForFocusLoss: () => false,
    menuPaintIdentity: { seq: 0 },
    eventLogicalPoint: e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintOwner: { busy: () => false },
    quickSaveState: null,
    processNativeTitleReturn: () => false,
    isRoomIdle: snap => snap?.wait === null,
    pendingAppTimerResume: null,
    pendingRoomTimerResume: null,
    pendingCheckpointPlaytimeResume: null,
    pendingNativeMenuOpen: null,
    pendingNativeQuickSave: null,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: clock,
    lastPlaytimeTick: clock,
    playtimeMs: 0,
    lastTick: clock,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    timerExpired: false,
    timerRun: gasArmed
      ? { running: true, minutes: 5, endsAt: clock + 300000, remainingMs: 300000, bankedElapsedMs: 0 }
      : { running: false, minutes: 0, endsAt: 0, remainingMs: 0, bankedElapsedMs: 0 },
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    requestAnimationFrame() {},
    notify() {},
    reportError: err => errors.push(err),
    checkMiniRoomExpiry() {},
    onMiniExit: (result, _err, meta) => exits.push({ result, meta }),
    INSPECT: false,
    window: globalThis.window,
  });

  vm.runInContext(hostFunctions(HOST_FNS), c);
  c.audioOwner = c.createAudioOwner({
    nativeSoundPool: packId === 1,
    noticeSeqOf: () => 0,
    notify() {},
    createPlayer(src) {
      return {
        src,
        currentTime: 0,
        paused: true,
        loop: false,
        volume: 1,
        play() {
          this.paused = false;
          return new Promise((resolve, reject) => {
            pendingPlays.push({ src, resolve, reject });
          });
        },
        pause() { this.paused = true; },
        removeAttribute() { this.src = ''; },
        load() {},
      };
    },
  });

  c.frameLoop.nativeTimer = { period: 50, deadline: clock + 50, busy: false, epoch: 0 };

  if (packId === 1) {
    installBusyFrameInput({
      owner: doc,
      frame,
      isGuestKey: () => true,
      pointerTarget: () => c.mg?.view?.currentCanvas?.() ?? h.container,
      gesture,
    });
    c.pack1HostBoundary = c.bindPackHostInput(
      gesture,
      () => c.pack1InputLive(),
      e => ({ x: e.clientX ?? 0, y: e.clientY ?? 0 }),
      entry => c.mg?.controller?.deliverTouchUp(entry.id),
    );
  }

  vm.runInContext(extractLifecycleBlock(1), c);
  vm.runInContext(extractLifecycleBlock(2), c);

  const loading = c.mountMinigame(id);
  await h.release();
  await loading;
  await settle();

  if (id === 1 && bgmEnabled && packId === 1) {
    c.ensureTrack('bgm:2', c.request, {});
    while (pendingPlays.length > 0) pendingPlays.shift().resolve();
    await settle();
  }

  const canvas = c.mg?.view?.currentCanvas?.();
  assert.ok(canvas, `expected mounted minigame ${id} canvas`);

  return {
    c,
    doc,
    canvas,
    exits,
    errors,
    pendingPlays,
    get session() { return c.mg?.session; },
    get controller() { return c.mg?.controller; },
    now: () => clock,
    advance(dt) { clock += dt; },
    pump(dt = 50) {
      clock += dt;
      c.frameLoop(clock);
    },
    keyDown(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keydown', { key, code }));
    },
    keyUp(key, code = /^\d$/.test(key) ? `Digit${key}` : key) {
      doc.dispatchEvent(new SyntheticKeyEvent('keyup', { key, code }));
    },
    tap(x = 120, y = 200) {
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { clientX: x, clientY: y }));
      canvas.dispatchEvent(new SyntheticPointerEvent('pointerup', { clientX: x, clientY: y }));
    },
    hideApp() {
      doc.hidden = true;
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    async showApp(hiddenMs = 1500) {
      clock += hiddenMs;
      doc.hidden = false;
      doc.dispatchEvent(new Event('visibilitychange'));
      c.frameLoop(clock);
      while (pendingPlays.length > 0) {
        pendingPlays.shift().resolve();
        await settle();
      }
    },
  };
}

test('Approved ROP1-B113 (S05-01, round 10): Pack 1 ID0 Wall popups 0/2/3 clear ignored held keys on host Hide so a dropped hidden keyup never blocks post-Show Enter or touch', async t => {
  for (const popup of [0, 2, 3]) {
    for (const confirmMode of ['key', 'touch']) {
      const h = await createProductionMiniHarness(t, 0);
      if (popup !== 0) {
        // Dismiss popup 0 -> active wall gameplay.
        h.keyDown('Enter');
        h.pump(50);
        h.keyUp('Enter');
        assert.equal(h.session.snapshot().popup, -1);
        if (popup === 2) {
          // Earn victory popup 2 through real hits on all 6 regions + Process.
          for (let region = 0; region < 6; region += 1) {
            if (region > 0) {
              const moveKey = region % 2 === 1 ? 'ArrowRight' : 'ArrowDown';
              h.keyDown(moveKey);
              h.pump(50);
              h.keyUp(moveKey);
              if (region % 2 === 0) {
                h.keyDown('ArrowLeft');
                h.pump(50);
                h.keyUp('ArrowLeft');
              }
            }
            for (let hit = 0; hit < 15; hit += 1) {
              h.keyDown('Enter');
              h.pump(50);
              h.keyUp('Enter');
            }
          }
          assert.equal(h.session.snapshot().popup, 2);
        } else {
          h.session.openPopup(3);
          assert.equal(h.session.snapshot().popup, 3);
        }
      }

      // Hold ignored ArrowLeft through a Render: foreground OK is blocked while held.
      h.keyDown('ArrowLeft');
      h.pump(50);
      assert.equal(h.session.snapshot().popup, popup);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      h.keyDown('Enter');
      h.pump(50);
      h.keyUp('Enter');
      assert.equal(h.session.snapshot().popup, popup, 'foreground held ArrowLeft still blocks Enter before release');

      // Re-latch ArrowLeft, hide app, release ArrowLeft while hidden (dropped by DEX lambda$queueKey$2 0x3cea8), then show app.
      h.keyDown('ArrowLeft');
      h.pump(50);
      assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');

      h.hideApp();
      assert.equal(h.controller.active, false);
      const hiddenKeyAfterHide = h.controller._pendingNativeKey;
      h.keyUp('ArrowLeft');

      await h.showApp(1500);
      assert.equal(h.controller.active, true);

      if (confirmMode === 'key') h.keyDown('Enter');
      else h.tap(120, 200);
      h.pump(50);

      if (popup === 0) {
        assert.equal(h.session.snapshot().popup, -1, `ID0 popup 0 ${confirmMode} confirms immediately after Show`);
      } else {
        assert.equal(h.exits.length, 1, `ID0 popup ${popup} ${confirmMode} exits immediately after Show`);
        assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
      assert.equal(hiddenKeyAfterHide, null, `ID0 popup ${popup} clears ignored ArrowLeft on Hide`);
      assert.deepEqual(h.errors, []);
    }
  }
});

test('Approved ROP1-B113 (S05-01, round 10): Pack 1 ID1 Dryer popups 0/2/3 clear ignored held keys on host Hide while keeping Approved ROP1-B97 in foreground', async t => {
  for (const popup of [0, 2, 3]) {
    for (const confirmMode of ['key', 'touch']) {
      const h = await createProductionMiniHarness(t, 1);
      if (popup !== 0) {
        h.keyDown('Enter');
        h.pump(50);
        h.keyUp('Enter');
        assert.equal(h.session.snapshot().popup, -1);
        if (popup === 2) {
          for (const idx of [0, 1, 2, 5]) {
            h.controller.press(idx);
            for (let step = 0; step < 32; step += 1) h.pump(50);
            if (h.session.snapshot().popup !== 2) h.controller.release({ keyRelease: true });
          }
          if (h.session.snapshot().popup !== 2) h.pump(50);
          assert.equal(h.session.snapshot().popup, 2);
          assert.equal(h.controller._pendingNativeKey, null);
        } else {
          h.session.openPopup(3);
          assert.equal(h.session.snapshot().popup, 3);
        }
      }

      // Hold an ignored key ('ArrowLeft' in popup 0/3; in solved popup 2 hold before next Render).
      h.keyDown('ArrowLeft');
      if (popup !== 2) {
        h.pump(50);
        assert.equal(h.session.snapshot().popup, popup);
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
        // Approved ROP1-B97: a mismatched foreground Enter UP does NOT clear latched ArrowLeft.
        h.keyDown('Enter');
        h.keyUp('Enter');
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft', 'Approved ROP1-B97 remains intact in foreground');
        assert.equal(h.session.snapshot().popup, popup);
      } else {
        assert.equal(h.controller._pendingNativeKey?.key, 'ArrowLeft');
      }

      h.hideApp();
      assert.equal(h.controller.active, false);
      const hiddenKeyAfterHide = h.controller._pendingNativeKey;
      h.keyUp('ArrowLeft');

      await h.showApp(1500);
      assert.equal(h.controller.active, true);

      if (confirmMode === 'key') h.keyDown('Enter');
      else h.tap(120, 200);
      h.pump(50);

      if (popup === 0) {
        assert.equal(h.session.snapshot().popup, -1, `ID1 popup 0 ${confirmMode} confirms immediately after Show`);
      } else {
        assert.equal(h.exits.length, 1, `ID1 popup ${popup} ${confirmMode} exits immediately after Show`);
        assert.equal(h.exits[0].result.outcome, popup === 2 ? 'success' : 'failure');
      }
      assert.equal(hiddenKeyAfterHide, null, `ID1 popup ${popup} clears ignored ArrowLeft on Hide`);
      assert.deepEqual(h.errors, []);
    }
  }
});

test('Approved ROP1-B113 (S05-01, round 10): Active Pack 1 ID1 Dryer terminates held Enter and Digit5 on host Hide so 5000ms hidden span keeps heat at 600 instead of 4000', async t => {
  for (const okKey of ['Enter', '5']) {
    const h = await createProductionMiniHarness(t, 1, { gasArmed: true });
    // Dismiss intro popup 0 -> -1.
    h.keyDown('Enter');
    h.pump(50);
    h.keyUp('Enter');
    assert.equal(h.session.snapshot().popup, -1);
    assert.equal(h.c.timerRun.running, true);

    // Hold OK through 12 x 50ms = 600ms (> 400ms gate -> stage 0 warm, heat 600).
    h.keyDown(okKey);
    for (let i = 0; i < 12; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.equal(h.session.snapshot().stages[0], 0);
    assert.notEqual(h.session.snapshot().holding, null);

    // Hide app via production visibilitychange -> onAppHidden -> setActive(false, { appNotification: true }).
    h.hideApp();
    const hideNowMs = h.controller.nowMs;
    const hideSnap = h.session.snapshot();
    const hiddenKeyAfterHide = h.controller._pendingNativeKey;
    assert.equal(h.controller.active, false);
    assert.equal(h.c.timerRun.running, false, 'Approved ROP1-B84 pauses armed gas on Hide');

    // Physical release while hidden is dropped by DEX lambda$queueKey$2 (0x3cea8).
    h.keyUp(okKey);

    // Return after 5000ms hidden and run the first resumed Render (+30ms reservation -> +50ms pump).
    await h.showApp(5000);
    assert.equal(h.controller.active, true);
    assert.equal(h.c.timerRun.remainingMs, 299400, 'Approved ROP1-B84 preserves armed gas remainder across hidden 5000ms');
    h.pump(50);
    assert.equal(h.c.timerRun.running, true, 'first resumed MiniGame_Render tail (0x55084..0x55094) resumes armed gas');

    const afterFirstResumedRender = h.session.snapshot();
    assert.equal(afterFirstResumedRender.heat[0], 600,
      `terminated ${okKey} hold stays at 600 instead of charging hidden 5000ms to 4000`);
    assert.equal(afterFirstResumedRender.stages[0], 0);
    assert.equal(afterFirstResumedRender.holding, null);
    assert.equal(afterFirstResumedRender.decayDelay[0], 3000, 'Approved ROP1-B379 (S18-01): hidden span does not burn the 3000ms warm grace');
    assert.equal(hiddenKeyAfterHide, null, `Hide clears latched ${okKey}`);
    assert.equal(hideSnap.holding, null, 'Hide terminates live keyboard heat hold');
    assert.equal(hideSnap.releasedAt[0], hideNowMs);
    assert.equal(hideSnap.decayDelay[0], 3000);

    // 3000ms of VISIBLE time burns the warm grace (the expiry pass subtracts nothing),
    // then the next frame cools normally from 600 -> 550, and a fresh OK press reheats cleanly.
    for (let i = 0; i < 59; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().decayDelay[0], 0, 'grace expires after 3000ms visible');
    assert.equal(h.session.snapshot().heat[0], 600, 'expiry pass subtracts nothing');
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 550);
    h.keyDown(okKey);
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    h.keyUp(okKey);
    assert.deepEqual(h.errors, []);
  }
});

test('Approved ROP1-B113 (S05-01, round 10): preserves admitted popup OK/CLR, B45 released taps, B42 abandoned-hold stamp, and non-Pack-1 controller behavior', async t => {
  // 1) Admitted popup OK/CLR held across Hide and B45 released tap before Hide still confirm on resume for ID0 and ID1.
  for (const id of [0, 1]) {
    for (const [ackKey, releaseBeforeHide] of [['Enter', false], ['5', false], ['Escape', false], ['Enter', true]]) {
      const h = await createProductionMiniHarness(t, id);
      h.keyDown(ackKey);
      if (releaseBeforeHide) h.keyUp(ackKey);
      h.hideApp();
      assert.notEqual(h.controller._pendingNativeKey, null,
        `ID${id} preserves admitted ${ackKey} (released=${releaseBeforeHide}) across Hide`);
      h.keyUp('ArrowRight');
      await h.showApp(1000);
      h.pump(50);
      assert.equal(h.session.snapshot().popup, -1,
        `ID${id} admitted ${ackKey} (released=${releaseBeforeHide}) dismisses popup 0 on first resumed Render`);
      assert.deepEqual(h.errors, []);
    }
  }

  // 2) ID1 abandonedHold (from cancelPress) also stamps release cooldown on app Hide so it never freezes forever.
  {
    let now = 50000;
    const session = new MiniGameSession({ id: 1 });
    session.dispatch({ type: 'confirm' });
    const ctl = createMiniGameController(session, {
      nativeDryerInput: true,
      autoStart: false,
      now: () => now,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    try {
      ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
      now += 600;
      ctl.step();
      assert.equal(session.heat[0], 600);
      ctl.cancelPress();
      assert.equal(session.holding, null);
      assert.equal(session.abandonedHold, 0);
      assert.equal(session.releasedAt[0], null);

      ctl.setActive(false, { appNotification: true });
      assert.equal(session.abandonedHold, null);
      assert.equal(session.releasedAt[0], 600);
      assert.equal(session.decayDelay[0], 3000);
    } finally {
      ctl.destroy();
    }
  }

  // 3) Active ID1 tracked touch hold keeps its single pre-hide UP flush stamp without double-release.
  {
    const h = await createProductionMiniHarness(t, 1);
    h.keyDown('Enter');
    h.pump(50);
    h.keyUp('Enter');
    assert.equal(h.session.snapshot().popup, -1);

    h.canvas.dispatchEvent(new SyntheticPointerEvent('pointerdown', { pointerId: 7, clientX: 80, clientY: 145 }));
    for (let i = 0; i < 12; i += 1) h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.notEqual(h.session.snapshot().holding, null);

    h.hideApp();
    const hideNowMs = h.controller.nowMs;
    assert.equal(h.session.snapshot().holding, null);
    assert.equal(h.session.snapshot().releasedAt[0], hideNowMs);
    assert.equal(h.session.snapshot().decayDelay[0], 3000);

    await h.showApp(5000);
    h.pump(50);
    assert.equal(h.session.snapshot().heat[0], 600);
    assert.deepEqual(h.errors, []);
  }

  // 4) Packs 2-6 (non-Pack-1) keep nativeKeyRender=false and nativeDryerInput=false unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = await createProductionMiniHarness(t, 1, { packId, bgmEnabled: false });
    assert.equal(h.controller.nativeKeyRender, false);
    assert.equal(h.controller.nativeDryerInput, false);
    h.canvas.dispatchEvent(new SyntheticKeyEvent('keydown', { key: 'Enter', code: 'Enter' }));
    assert.equal(h.session.snapshot().popup, -1, `Pack ${packId} semantic confirm remains immediate`);
    assert.deepEqual(h.errors, []);
  }
});
