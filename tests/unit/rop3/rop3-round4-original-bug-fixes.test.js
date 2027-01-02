/**
 * Pack 3 Round-4 original-bug regression suite (`ROP3-B23`..`ROP3-B32`).
 *
 * Every rule is proven in BOTH policy modes against the real Pack 3 modules:
 *  - `strict-original`: reproduces the shipped ARM32 defect and emits ZERO
 *    `onPatchFired` telemetry.
 *  - `patched`: applies the approved fix and emits the exact `ROP3-Bxx` event.
 *
 * The host-wiring seams are exercised through the REAL extracted host modules:
 * `createRop3HostState()` + `createRop3FrameLoopHost(c)` for the hide/show and
 * notebook lanes, and the public `createRoP3Boot().paintDialogue` facade for
 * the cold-speaker S01-V02 side. No pack-entry source is read or evaluated;
 * all decision logic is imported from the production modules directly.
 *
 * Pure JavaScript only: no ARM32 emulation, no APK, no analysis tree, no browser,
 * no skips, no policy leakage.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP3PatchPolicy,
  setActiveRoP3PatchPolicy,
  STRICT_ROP3_PATCH_POLICY,
} from '../../../src/packs/rop3/domain/patches/policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { createRop3FrameLoopHost } from '../../../src/packs/rop3/adapters/frame-loop.js';
import {
  clampRoP3ClockDelta,
  createRop3HostState,
  guardKdscAct15000Pages,
  handleBlockedSaveTouch,
  recoverGatedItemPause,
  resetRop3PlayClockPause,
  shouldSkipRop3CleanupFrame,
  syncRoP3CharTouchPage,
  syncRoP3KdscTouchPage,
} from '../../../src/packs/rop3/adapters/state.js';

import {
  createRoP3World, CAM, CUR, __bytes,
  cursorMoveCenter, cursorMoveAndCheck,
  mapProcCamera, mapSetToneAlpha, mapSetEffScroll,
  mapDrawMap, mapEffdrawMap,
} from '../../../src/packs/rop3/domain/world.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { ROP3_PACK } from '../../../src/game/registry.js';
import {
  createEvtFx, EVTFX, evtSetPTone, evtSetSTone, evtProcEvt,
} from '../../../src/packs/rop3/domain/event-effects.js';
import {
  createRoP3PlayClock, playtimePauseRoP3, playtimeAdvanceRoP3,
} from '../../../src/packs/rop3/domain/saves.js';
import {
  advanceRoP3Audio, createRoP3AudioAdapter, initialRoP3AudioState,
} from '../../../src/packs/rop3/application/audio-policy.js';
import { rop3NetKey } from '../../../src/packs/rop3/presentation/render/net-menu.js';
import { rop3ClockDigits, planRoP3TimerHud, paintRoP3TimerHud } from '../../../src/packs/rop3/presentation/render/timer-hud.js';
import {
  rop3QmKey, rop3QmTap, rop3QmSetState, describeRoP3QuickMenu, ROP3_QM_SPECIAL_ITEMS,
} from '../../../src/packs/rop3/presentation/render/quick-menu.js';
import { disassembleSlotRoP3 } from '../../../src/packs/rop3/domain/items.js';
import {
  nbSetMenu, nbSetPage, nbCollCreate, nbCollProc, nbTimeLineKey,
  nbTimeLineRelease, describeRoP3KeywordNative, rop3NativeWrap,
} from '../../../src/packs/rop3/presentation/render/notebook.js';
import {
  RoP3QuickSaveMachine, SAVE_STEP,
} from '../../../src/packs/rop3/presentation/ui/quick-save.js';
import { createRoP3OptState, rop3OptSelect } from '../../../src/packs/rop3/presentation/render/option-menu.js';
import { surveyQIds } from '../../../src/packs/rop3/presentation/render/front-menu.js';
import {
  rop3SurveyQIdx, rop3SetMyData, rop3ApplyCashSwitch,
} from '../../../src/packs/rop3/application/net-packet-codec.js';
import { advanceMotion3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { createRoP3CreditsState, describeRoP3CreditsDraw } from '../../../src/packs/rop3/presentation/render/credits.js';
import {
  createRoP3GameOverState, advanceRoP3GameOver, roP3GameOverRenderFrame,
} from '../../../src/packs/rop3/presentation/render/game-over.js';
import {
  rop3Cells, rop3DrawWalk, rop3GetWidth2, rop3GetLineWidth,
  rop3OpenTextBox, rop3TextBoxTick, rop3TextBoxKey, rop3TextBoxDrawPlan,
} from '../../../src/packs/rop3/presentation/render/textbox.js';
import { rop3SelectPopup, rop3SelectTouchRects } from '../../../src/packs/rop3/presentation/render/select-bar.js';
import { describeHudTitleBannerDraw } from '../../../src/packs/rop3/presentation/render/hud.js';
import { describeRoP3MissionPopDraw } from '../../../src/packs/rop3/presentation/render/mission-popup.js';
import { describeRoP3StartConfirmDraw } from '../../../src/packs/rop3/presentation/render/start-confirm.js';
import { describeRoP3NetMenuCalls } from '../../../src/packs/rop3/presentation/render/net-menu-draw.js';
import {
  rop3Cp949GlyphIndex, rop3NativeGlyphBytesRaw,
  ROP3_OOB_JJOCH_IDX, ROP3_OOB_JJOCH_BYTES_RAW,
} from '../../../src/packs/rop3/presentation/render/font.js';
import {
  createMiniGame, miniFrame, miniKeyPressed, miniPauseTimer, timerRemaining, NOKEY,
} from '../../../src/packs/rop3/domain/minigames/index.js';
import { createRoP3KeywordAdapter } from '../../../src/packs/rop3/presentation/ui/keyword.js';
import { createRoP3FrontAdapter } from '../../../src/packs/rop3/presentation/ui/index.js';

after(() => setActiveRoP3PatchPolicy(null));

/* ---------------------------------------------------------------- helpers -- */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');

/**
 * Install the real frame-clock / hide-show / notebook lane on a minimal host
 * context. Every clock seam below is the production `host/frame-loop.js`
 * implementation over the canonical `createRop3HostState()` containers; no
 * pack-entry source is read or evaluated.
 * @param {any} policy
 * @returns {any}
 */
function createHostHarness(policy) {
  const c = {
    patchPolicy: policy,
    canvas: { dataset: {} },
    rop3: { session: null },
    state: createRop3HostState(),
  };
  createRop3FrameLoopHost(c);
  return c;
}

function makeHideHarness(policy, init = {}) {
  const c = createHostHarness(policy);
  const rop3State = init.rop3State ?? {
    session: {
      game: { playTimeMs: 0, swMissionBytes: [0, 0, 0] },
      wait: null,
      funcQueue: [],
    },
  };
  c.rop3.session = rop3State.session;
  c.state.session.gameStarted = init.started ?? true;
  c.state.session.loadingRes = init.loading ?? false;
  c.state.mini.active = init.mini ?? null;
  if (init.shell) c.state.shell.shell = init.shell;
  c.state.frame.playClock = init.playClock ?? createRoP3PlayClock();
  c.state.frame.playWallPendingMs = init.playWall ?? 0;
  const api = {
    hide: () => c.handleRoP3AppHideClocks(),
    show: (hiddenGap) => c.handleRoP3AppShowClocks(hiddenGap),
    resumeRoom: (sess) => c.resumeShowRoomTimersIfAllowed(sess),
    flags: () => ({
      loadPlay: c.state.frame.hiddenLoadPlayPaused,
      eventPlay: c.state.frame.hiddenEventPlayPaused,
      select: c.state.frame.hiddenSelectPaused,
    }),
    pendingWall: () => c.state.frame.playWallPendingMs,
  };
  const env = {
    get playClock() { return c.state.frame.playClock; },
    started: c.state.session.gameStarted,
  };
  return { api, env, c, rop3State };
}

function makeNotebookHarness(policy, init = {}) {
  const c = createHostHarness(policy);
  c.state.nb.hold = init.hold ?? null;
  if (init.shell) c.state.shell.shell = init.shell;
  c.state.shell.shellPendingTap = init.shellPending ?? null;
  c.state.shell.collTapPending = init.collPending ?? null;
  c.state.session.host = init.host ?? { audio: { handle() {} } };
  const api = {
    clearHold: () => c.clearRop3NotebookHold(),
    restoreBgm: () => c.restoreCloseFrontBgm(),
    clearNbPending: () => c.clearNbPendingOnRelease(),
    clearCollPending: () => c.clearCollPendingOnRelease(),
    hold: () => c.state.nb.hold,
    pending: () => ({ nb: c.state.shell.shellPendingTap, coll: c.state.shell.collTapPending }),
  };
  return { api, c };
}

/**
 * S01-V02: drive the REAL boot controller's dialogue painter to observe the
 * cold-boot speaker side. `resolveColdSpeakerPdir` is a private boot closure;
 * its public effect is the name-box side of the first op52 speaker (id 0):
 * strict-original keeps side 0 (left), patched starts at pdir -1 -> side 1.
 * @param {any} policy
 * @returns {Promise<number|null>}
 */
async function coldSpeakerSide(policy) {
  const assets = path.join(ROOT, 'public', 'assets3');
  const readJson = (name) => JSON.parse(readFileSync(path.join(assets, name), 'utf8'));
  const manifestJson = readJson('manifest.json');
  const dimensions = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      globalAlpha: 1,
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      save() {},
      restore() {},
      beginPath() {},
      rect() {},
      roundRect() {},
      clip() {},
      translate() {},
      scale() {},
      fill() {},
      fillRect() {},
      drawImage() {},
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    },
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const session = boot.session;
  session.wait = 'dialogue';
  session.dialogue = { rawText: 'x', opcode: 52, mode: 0 };
  session.game.printPDir = 0;
  session.patchPolicy = policy;
  boot.paintDialogue('x', { opcode: 52, revealed: null }); // first pass schedules i/MGR_GUI
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  const plan = boot.paintDialogue('x', { opcode: 52, revealed: null });
  const side = plan?.name?.side ?? null;
  boot.dispose();
  return side;
}

const STRICT_MODE = 'strict-original';
const PATCHED_MODE = 'patched';

function policyCase(mode) {
  const events = [];
  return {
    mode,
    events,
    policy: createRoP3PatchPolicy(mode, null, (evt) => events.push(evt)),
  };
}

function assertStrictClean(c, label) {
  assert.equal(c.events.length, 0, `${label}: strict-original must emit 0 onPatchFired events`);
}

function assertFired(c, id, label) {
  assert.ok(c.events.some((e) => e.id === id), `${label}: expected ${id} onPatchFired telemetry`);
  for (const e of c.events) assert.match(e.id, /^ROP3-B\d{2}$/);
}

function dual(label, body) {
  const strict = policyCase(STRICT_MODE);
  const patched = policyCase(PATCHED_MODE);
  body(strict, patched);
  assertStrictClean(strict, label);
  return { strict, patched };
}

function minimalMap() {
  return {
    id: 0,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f000000' }] },
    strings: { count: 0, entries: [] },
  };
}

function makeSession(policy) {
  return new RoP3GameSession({
    maps: [minimalMap()],
    sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    policy,
  });
}

const { rd8, rs8, rd16, rs16, rd32, wr8, wr16, wr32 } = __bytes;

function makeWorld(policy) {
  const w = createRoP3World();
  w.policy = policy;
  wr16(w.cam, CAM.SHOW_W, 240);
  wr16(w.cam, CAM.SHOW_H, 400);
  return w;
}

function makeItemsSession(policy) {
  return {
    wait: null,
    funcQueue: [],
    mapId: 0,
    effects: [],
    roP3ItemNotices: [],
    patchPolicy: policy,
    game: {
      itemSlots: new Array(16).fill(1).map((_, i) => 10 + i),
      useData: [-1, -1],
      useDataChar: 0,
      swMissionBytes: [0, 0, 0],
      cursorType: 0,
    },
    throwIfBlocked() {},
    _openRoP3Popup() {},
    snapshot() { return { ok: true }; },
  };
}

function makeQm(overrides = {}) {
  return {
    bag: [1, 2, 3, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    state: 3, sel: 0, count4: 3, passCur: 0, chars: 2,
    cm: [[0, 0], [0, 0]], menuCur: 0, cur0: 0, held6: 0,
    mergeItem: -1, partner: -1, anim: 0, loop: 0,
    ...overrides,
  };
}

/* --------------------------------------------------------------- ROP3-B23 -- */

test('ROP3-B23: app-hide pauses playtime, STimer/select, and minigame clocks across every owner', () => {
  try {
    dual('ROP3-B23', (strict, patched) => {
      // LoadFrame / Minigame loader owner (S02-01, S18-09).
      {
        const clock = { ...createRoP3PlayClock(), runMs: 500, started: true };
        const rop3State = {
          session: {
            game: { playTimeMs: 0, swMissionBytes: [0, 0, 0] },
            wait: null, funcQueue: [],
          },
        };
        const { api, env } = makeHideHarness(strict.policy, {
          loading: true, playClock: clock, rop3State,
        });
        api.hide();
        assert.equal(env.playClock.paused, 0, 'strict-original keeps the LoadFrame playtime running');
        assert.equal(rop3State.session.game.playTimeMs, 0);
        assert.equal(env.started, true);
      }
      {
        const clock = { ...createRoP3PlayClock(), runMs: 500, started: true };
        const rop3State = {
          session: {
            game: { playTimeMs: 0, swMissionBytes: [0, 0, 0] },
            wait: null, funcQueue: [],
          },
        };
        const { api, env } = makeHideHarness(patched.policy, {
          loading: true, playClock: clock, rop3State,
        });
        api.hide();
        assert.equal(env.playClock.paused, 1, 'patched ROP3-B23 pauses the LoadFrame playtime');
        assert.equal(rop3State.session.game.playTimeMs, 500, 'the accrued run is folded on hide');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B23' && e.site === 'index:hideLoadFramePlaytime'));
      }

      // EventMgr / QuickMenu / MiniMap owner (S02-05, S06-26, S18-02).
      {
        const rop3State = {
          session: {
            game: { playTimeMs: 0, swMissionBytes: [0, 0, 0] },
            wait: 'select', funcQueue: [],
            pauseSelectTimer(flag) { this.selectPaused = flag; },
            resumeSelectTimer() { this.selectResumed = true; },
          },
        };
        const strictRun = makeHideHarness(strict.policy, {
          rop3State, playClock: { ...createRoP3PlayClock(), runMs: 250, started: true },
        });
        strictRun.api.hide();
        assert.equal(strictRun.env.playClock.paused, 0, 'strict-original keeps the event/menu playtime running');
        assert.equal(rop3State.session.selectPaused, undefined, 'strict-original does not pause the STimer');
      }
      {
        const rop3State = {
          session: {
            game: { playTimeMs: 0, swMissionBytes: [0, 0, 0] },
            wait: 'select', funcQueue: [],
            pauseSelectTimer(flag) { this.selectPaused = flag; },
            resumeSelectTimer() { this.selectResumed = true; },
          },
        };
        const harness = makeHideHarness(patched.policy, {
          rop3State, playClock: { ...createRoP3PlayClock(), runMs: 250, started: true },
        });
        harness.api.hide();
        assert.equal(harness.env.playClock.paused, 1, 'patched ROP3-B23 pauses event/menu playtime');
        assert.equal(rop3State.session.selectPaused, true, 'patched ROP3-B23 pauses the select/STimer clock');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B23' && e.site === 'index:hidePauseEventAndMenuClocks'));
        harness.api.show(1000);
        assert.equal(harness.env.playClock.paused, 0, 'show resumes the playtime clock');
        assert.equal(rop3State.session.selectResumed, true, 'show resumes the STimer');
      }

      // Minigame clock (S18-01): the real native pause seam.
      {
        const strictState = createMiniGame(6, { policy: strict.policy, nowMs: 0 });
        strictState.popup = 'play';
        strictState.timer = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
        strictState.nowMs = 1000;
        const strictPaused = miniPauseTimer(strictState, true, 1000);
        assert.equal(strictPaused.timer.paused, false, 'strict-original ignores the minigame host pause');
        assert.equal(timerRemaining(strictPaused, 9000), 1000, 'strict minigame clock keeps running');

        const patchedState = createMiniGame(6, { policy: patched.policy, nowMs: 0 });
        patchedState.popup = 'play';
        patchedState.timer = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
        patchedState.nowMs = 1000;
        const patchedPaused = miniPauseTimer(patchedState, true, 1000);
        assert.equal(patchedPaused.timer.paused, true, 'patched ROP3-B23 pauses the minigame clock');
        assert.equal(timerRemaining(patchedPaused, 9000), 9000, 'patched minigame clock is frozen');
        assertFired(patched, 'ROP3-B23', 'minigame host pause');
      }

      // Real VM timer freeze semantics used by the EventMgr/GameFrame owners.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session.game.timer2.limitMs = 5000;
        session.game.timer2.elapsedMs = 0;
        session.game.timer2.paused = false;
        session.game.timer2.loaded = true;
        session.pauseRoP3Timers(true);
        session.advanceGameClock(1000);
        assert.equal(session.game.timer2.elapsedMs, 0, `${c.mode}: pauseRoP3Timers freezes the chapter clock`);
        session.pauseRoP3Timers(false);
        session.advanceGameClock(1000);
        assert.equal(session.game.timer2.elapsedMs, 1000, `${c.mode}: resume restarts the chapter clock`);
      }

      // The EventMgr select/STimer path uses advanceGameTime; a paused clock stays put.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session.wait = 'select';
        session.select = {
          closePhase: 0, timerTotalSec: 10, timerLimitMs: 10000, timerElapsedMs: 0,
          timerPaused: false, timerLastSampleMs: 0, timerDrawAtMs: 0,
          timerPendingStartMs: null, selected: 0, options: ['a', 'b'],
          displaySeconds: 10, id: 1,
        };
        assert.equal(session.pauseSelectTimer(1000), true, `${c.mode}: STimer pause`);
        assert.equal(session.select.timerElapsedMs, 1000);
        session.advanceGameTime(500, 1500);
        assert.equal(session.select.timerElapsedMs, 1000, `${c.mode}: advanceGameTime leaves a paused clock frozen`);
      }

      // Hide/show of the minigame through the real hide wiring.
      {
        const mini = {
          loading: false,
          clockMs: 1000,
          wallPendingMs: 100,
          state: createMiniGame(6, { policy: patched.policy, nowMs: 0 }),
        };
        mini.state.popup = 'play';
        mini.state.timer = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
        mini.state.nowMs = 1000;
        const harness = makeHideHarness(patched.policy, { mini });
        harness.api.hide();
        assert.equal(mini.state.timer.paused, true, 'patched hide pauses the live minigame state');
        assert.equal(mini.hiddenPausedTimer, true);
        harness.api.show(300);
        assert.equal(mini.state.timer.paused, false, 'patched show resumes the live minigame state');
        assert.equal(mini.hiddenPausedTimer, false);
        assert.equal(mini.wallPendingMs, 0, 'the hidden gap is removed from the pending wall credit');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B23' && e.site === 'index:hidePauseMinigameTimer'));
      }
      {
        const mini = {
          loading: false,
          clockMs: 1000,
          wallPendingMs: 100,
          state: createMiniGame(6, { policy: strict.policy, nowMs: 0 }),
        };
        mini.state.popup = 'play';
        mini.state.timer = { durationMs: 10000, startMs: 0, accumMs: 0, paused: false };
        mini.state.nowMs = 1000;
        const harness = makeHideHarness(strict.policy, { mini });
        harness.api.hide();
        assert.equal(mini.state.timer.paused, false, 'strict-original hide leaves the minigame running');
        assert.equal(mini.hiddenPausedTimer, undefined);
      }

      // Show must not resume the room timers while a minigame result popup owns the frame.
      {
        let strictResumed = 0;
        const strictHarness = makeHideHarness(strict.policy, { mini: { state: { popup: 'success' }, loading: false } });
        strictHarness.api.resumeRoom({ pauseRoP3Timers: () => { strictResumed += 1; } });
        assert.equal(strictResumed, 1, 'strict-original resumes room timers under the popup');
      }
      {
        let patchedResumed = 0;
        const patchedHarness = makeHideHarness(patched.policy, { mini: { state: { popup: 'success' }, loading: false } });
        patchedHarness.api.resumeRoom({ pauseRoP3Timers: () => { patchedResumed += 1; } });
        assert.equal(patchedResumed, 0, 'patched ROP3-B23 keeps room timers paused under the popup');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B23' && e.site === 'index:showKeepMiniPopupPaused'));
      }

      // QuickMenu (item leaf) and MiniMap leaf owners are EventMgr-frame owners too.
      for (const leafKind of ['item', 'minimap']) {
        const strictHarness = makeHideHarness(strict.policy, {
          shell: { leaf: { kind: leafKind } },
          playClock: { ...createRoP3PlayClock(), runMs: 100, started: true },
        });
        strictHarness.api.hide();
        assert.equal(strictHarness.env.playClock.paused, 0, `strict ${leafKind} leaf keeps playtime running`);
        const patchedHarness = makeHideHarness(patched.policy, {
          shell: { leaf: { kind: leafKind } },
          playClock: { ...createRoP3PlayClock(), runMs: 100, started: true },
        });
        patchedHarness.api.hide();
        assert.equal(patchedHarness.env.playClock.paused, 1, `patched ${leafKind} leaf pauses playtime`);
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B23' && e.site === 'index:hidePauseEventAndMenuClocks'));
      }
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B24 -- */

test('ROP3-B24: non-negative elapsed deltas and a 00:00 countdown HUD clamp', () => {
  try {
    dual('ROP3-B24', (strict, patched) => {
      // S06-14: negative countdown digits.
      const strictDigits = rop3ClockDigits(-1234, strict.policy);
      assert.equal(strictDigits.secOnes, -1, 'strict-original paints a negative countdown digit');
      const patchedDigits = rop3ClockDigits(-1234, patched.policy);
      assert.deepEqual(patchedDigits, {
        minTens: 0, minOnes: 0, secTens: 0, secOnes: 0, csTens: 0, csOnes: 0,
      }, 'patched ROP3-B24 clamps the countdown to 00:00');
      const strictPlan = planRoP3TimerHud({
        lcd: { CX: 120, CY: 200, W: 240, H: 400 }, remainingMs: -1234, visible: true, policy: strict.policy,
      });
      const patchedPlan = planRoP3TimerHud({
        lcd: { CX: 120, CY: 200, W: 240, H: 400 }, remainingMs: -1234, visible: true, policy: patched.policy,
      });
      assert.ok(strictPlan.glyphs.some((g) => g.kind === 'digit' && g.digit < 0), 'strict HUD carries the negative digit');
      assert.ok(strictPlan.glyphs.some((g) => g.cropX < 0), 'strict HUD carries a negative source crop');
      assert.ok(patchedPlan.glyphs.filter((g) => g.kind === 'digit').every((g) => g.digit === 0), 'patched HUD paints only zeros');
      assert.ok(patchedPlan.glyphs.every((g) => g.cropX >= 0), 'patched HUD never crops at a negative x');
      const timerPixels = (w, h) => {
        const data = new Uint8ClampedArray(w * h * 4);
        for (let i = 0; i < data.length; i += 4) {
          data[i] = 120; data[i + 1] = 140; data[i + 2] = 160; data[i + 3] = 255;
        }
        return data;
      };
      const plate = { width: 50, height: 21, px: timerPixels(50, 21) };
      const strip = { width: 99, height: 14, px: timerPixels(99, 14) };
      const paintCtx = {
        canvas: { width: 240, height: 400 },
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        drawImage() {},
      };
      const strictPaint = paintRoP3TimerHud(paintCtx, strictPlan, { banks: { 'i/MGR_TIMER': [plate, strip] } });
      const patchedPaint = paintRoP3TimerHud(paintCtx, patchedPlan, { banks: { 'i/MGR_TIMER': [plate, strip] } });
      assert.equal(strictPaint.painted, 10, 'strict paints both plate passes and all eight glyph cells');
      assert.equal(patchedPaint.painted, 10, 'patched paints the same cells');
      assert.ok(strictPaint.images.some((i) => i.srcX < 0), 'strict paint carries the negative source crop');
      assert.ok(patchedPaint.images.every((i) => i.srcX === undefined || i.srcX >= 0), 'patched paint never uses a negative crop');
      assertFired(patched, 'ROP3-B24', 'timer HUD clamp');

      // S18-07: backward wall clocks in the scheduler, playtime, select timer, particles.
      assert.equal(clampRoP3ClockDelta(-5, strict.policy), -5);
      assert.equal(clampRoP3ClockDelta(-5, patched.policy), 0);
      assertFired(patched, 'ROP3-B24', 'scheduler clamp');

      const strictClock = { paused: 0, runMs: 100 };
      playtimeAdvanceRoP3(strictClock, -30, strict.policy);
      assert.equal(strictClock.runMs, 70, 'strict-original folds a backward wall step into playtime');
      const patchedClock = { paused: 0, runMs: 100 };
      playtimeAdvanceRoP3(patchedClock, -30, patched.policy);
      assert.equal(patchedClock.runMs, 100, 'patched playtime ignores the backward step');
      assertFired(patched, 'ROP3-B24', 'playtime monotonic');

      const strictSession = makeSession(strict.policy);
      strictSession.gameTimeMs = 500;
      strictSession.advanceGameTime(-100);
      assert.equal(strictSession.gameTimeMs, 400, 'strict select scheduler folds the negative delta');
      const patchedSession = makeSession(patched.policy);
      patchedSession.gameTimeMs = 500;
      patchedSession.advanceGameTime(-100);
      assert.equal(patchedSession.gameTimeMs, 500, 'patched select scheduler clamps the negative delta');
      assertFired(patched, 'ROP3-B24', 'select scheduler');

      const strictParticle = makeSession(strict.policy);
      strictParticle._particleWallNow = (() => { const v = [900, 900]; return () => v.shift(); })();
      strictParticle._particleWallAt = 1000;
      assert.equal(strictParticle._particleAdvanceMs(0), -100, 'strict particles take the backward wall delta');
      const patchedParticle = makeSession(patched.policy);
      patchedParticle._particleWallNow = (() => { const v = [900, 900]; return () => v.shift(); })();
      patchedParticle._particleWallAt = 1000;
      assert.equal(patchedParticle._particleAdvanceMs(0), 0, 'patched particles clamp the backward delta');
      assertFired(patched, 'ROP3-B24', 'particle monotonic');
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B25 -- */

test('ROP3-B25: silent-room BGM latches, freed-BGM reload, SFX tails, options exit, and NetMenu BGM restore', () => {
  try {
    dual('ROP3-B25', (strict, patched) => {
      const base = {
        ...initialRoP3AudioState(),
        loadedBgmIdx: 1,
        requestedBgmIdx: 1,
        clipLoaded: true,
        bgmArmed: true,
        playingBgmIdx: 1,
        currentBgmIdx: 1,
      };
      const silent = { ...base, requestedBgmIdx: -1, playingBgmIdx: null };

      // S16-10: in-game show must not resurrect the stale loaded latch.
      const strictShow = advanceRoP3Audio(silent, { type: 'show', inGame: true, callback: 'gamesm' }, { policy: strict.policy });
      assert.deepEqual(strictShow.intents, [{ play: 'bgm', id: 1, loop: 1 }], 'strict show restarts the silenced track');
      const patchedShow = advanceRoP3Audio(silent, { type: 'show', inGame: true, callback: 'gamesm' }, { policy: patched.policy });
      assert.deepEqual(patchedShow.intents, [], 'patched ROP3-B25 keeps the silent stretch silent');
      assertFired(patched, 'ROP3-B25', 'silent show');

      // S16-13: firstDraw after op91(-1) must not restart the stale latch.
      const strictFirst = advanceRoP3Audio({ ...silent }, { type: 'firstDraw' }, { policy: strict.policy });
      assert.deepEqual(strictFirst.intents, [{ play: 'bgm', id: 1, loop: 1 }], 'strict first-draw restarts the released track');
      const patchedFirst = advanceRoP3Audio({ ...silent }, { type: 'firstDraw' }, { policy: patched.policy });
      assert.deepEqual(patchedFirst.intents, [], 'patched first-draw keeps the silence');

      // S12-R2-07: out-of-game CharMenu show must not force title BGM.
      const strictCharMenu = advanceRoP3Audio({ ...base, playingBgmIdx: null }, {
        type: 'show', inGame: false, charMenu: true, callback: 'sm',
      }, { policy: strict.policy });
      assert.deepEqual(strictCharMenu.intents, [{ play: 'bgm', id: 1, loop: 1 }], 'strict CharMenu replays title BGM');
      const patchedCharMenu = advanceRoP3Audio({ ...base, playingBgmIdx: null }, {
        type: 'show', inGame: false, charMenu: true, callback: 'sm',
      }, { policy: patched.policy });
      assert.deepEqual(patchedCharMenu.intents, [], 'patched CharMenu stays silent out of game');

      // S16-05: closing Sound options must not resurrect script-released BGM.
      const released = { ...base, requestedBgmIdx: -1, bgmSilencedByScript: true, clipLoaded: false, bgmArmed: false, playingBgmIdx: null };
      const strictClose = advanceRoP3Audio(released, { type: 'menu', menu: 'options', phase: 'close' }, { policy: strict.policy });
      assert.deepEqual(strictClose.intents, [{ play: 'bgm', id: 1, loop: 1 }], 'strict options close restores the freed loaded latch');
      const patchedClose = advanceRoP3Audio(released, { type: 'menu', menu: 'options', phase: 'close' }, { policy: patched.policy });
      assert.deepEqual(patchedClose.intents, [], 'patched options close respects the silence');

      // S16-R2-04: duplicate close must not double-restart an already-playing track.
      const strictCoalesce = advanceRoP3Audio(base, {
        type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2,
      }, { policy: strict.policy });
      assert.deepEqual(strictCoalesce.intents, [{ stop: 'bgm' }, { play: 'bgm', id: 1, loop: 1 }], 'strict duplicate close restarts');
      const patchedCoalesce = advanceRoP3Audio(base, {
        type: 'menu', menu: 'options', phase: 'close', duplicateCount: 2,
      }, { policy: patched.policy });
      assert.deepEqual(patchedCoalesce.intents, [], 'patched duplicate close coalesces');

      // S16-16 / S16-13: a freed same-ID PlayBg request reloads immediately.
      const freedSame = { ...base, clipLoaded: false, bgmArmed: false, playingBgmIdx: null };
      const strictReload = advanceRoP3Audio(freedSame, { type: 'opcode', opcode: 91, operand: 1 }, { policy: strict.policy });
      assert.deepEqual(strictReload.intents, [], 'strict same-ID request only arms the freed latch');
      const patchedReload = advanceRoP3Audio(freedSame, { type: 'opcode', opcode: 91, operand: 1 }, { policy: patched.policy });
      assert.deepEqual(patchedReload.intents, [{ play: 'bgm', id: 1, loop: 1 }], 'patched reloads the freed same-ID track');
      assertFired(patched, 'ROP3-B25', 'freed-BGM reload');

      // S16-R4-01: NetMenu dspClear must restore Title/Options BGM.
      const net = { state: 30, connType: 7, menuSel: 0, surveyRow: 0 };
      const strictNet = rop3NetKey(net, -16, { policy: strict.policy });
      assert.deepEqual(strictNet.calls.map((c) => c[0]), ['NetMenu_freeRes'], 'strict NetMenu clear only frees resources');
      const patchedNet = rop3NetKey(net, -16, { policy: patched.policy });
      assert.deepEqual(patchedNet.calls.map((c) => c[0]), [
        'SM_getPlayBgIdx', 'SM_loadBgSoundClip', 'SM_PlayBg', 'NetMenu_freeRes',
      ], 'patched NetMenu clear reloads and plays the menu BGM');
      assertFired(patched, 'ROP3-B25', 'NetMenu BGM restore');

      // The same clear through the real front adapter (ui/index.js) restores Title/Options BGM.
      for (const c of [strict, patched]) {
        const audio = [];
        const front = createRoP3FrontAdapter({
          session: {
            frontPaper: () => ({ paperMot: 0x11, changePaperState() {} }),
            frontAudio: (kind) => audio.push(kind),
          },
          policy: c.policy,
        }, {});
        front.mount();
        front.enterNet({ conn: 7, init: true, state: 30 });
        assert.equal(front.handleKey(-16), 'exit:optmain');
        assert.equal(front.status().surface, null);
        assert.equal(
          audio.includes('restore'),
          c.mode === PATCHED_MODE,
          `${c.mode}: NetMenu clear BGM restore through the front adapter`,
        );
        if (c.mode === PATCHED_MODE) assert.equal(audio[audio.length - 1], 'restore');
        front.unmount();
      }
      assertFired(patched, 'ROP3-B25', 'front NetMenu BGM restore');

      // S16-18: every retained overlapping SFX tail receives the volume update.
      for (const c of [strict, patched]) {
        const players = [];
        const adapter = createRoP3AudioAdapter({
          policy: c.policy,
          createPlayer: (src) => {
            const el = { src, volume: 1, play: () => Promise.resolve(), pause() {} };
            players.push(el);
            return el;
          },
        });
        adapter.mount();
        const before = players.length;
        adapter.playIntent({ play: 'sfx', id: 0 });
        adapter.playIntent({ play: 'sfx', id: 0 });
        const tails = players.slice(before);
        assert.equal(tails.length, 2, `${c.mode}: two overlapping SFX streams exist`);
        adapter.setVolumeLevel(1);
        if (c.mode === STRICT_MODE) {
          assert.deepEqual(tails.map((t) => t.volume), [1, 0.2], 'strict only updates the latest stream id');
        } else {
          assert.deepEqual(tails.map((t) => t.volume), [0.2, 0.2], 'patched updates every live SFX tail');
        }
      }
      assertFired(patched, 'ROP3-B25', 'all SFX tails');

      // The front Options -> NetMenu return helper (S16-R4-01) in the entry module.
      {
        let strictBg = 0;
        const strictHarness = makeNotebookHarness(strict.policy, { host: { audio: { handle: () => { strictBg += 1; } } } });
        strictHarness.api.restoreBgm();
        assert.equal(strictBg, 0, 'strict-original does not restore BGM on the optmain return');
      }
      {
        let patchedBg = 0;
        const patchedHarness = makeNotebookHarness(patched.policy, { host: { audio: { handle: () => { patchedBg += 1; } } } });
        patchedHarness.api.restoreBgm();
        assert.equal(patchedBg, 1, 'patched restores the menu BGM on the optmain return');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B25' && e.site === 'index:closeFrontOptMainBgm'));
      }
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B26 -- */

test('ROP3-B26: DPY centering, LAST_DIR order, double-click clear, edge bag pause, and HUD/world touch sync', () => {
  try {
    dual('ROP3-B26', (strict, patched) => {
      // S05-R4-03: Cursor_moveCenter must not add the DPY viewport offset.
      for (const c of [strict, patched]) {
        const w = makeWorld(c.policy);
        wr16(w.cam, CAM.DPX, 7);
        wr16(w.cam, CAM.DPY, 45);
        wr16(w.cam, CAM.CAM_X, 10);
        wr16(w.cam, CAM.CAM_Y, 20);
        cursorMoveCenter(w, 0);
        if (c.mode === STRICT_MODE) {
          assert.equal(rs16(w.cur, CUR.X), 137, 'strict adds DPX to the centred cursor');
          assert.equal(rs16(w.cur, CUR.Y), 265, 'strict adds DPY to the centred cursor');
        } else {
          assert.equal(rs16(w.cur, CUR.X), 130, 'patched omits DPX');
          assert.equal(rs16(w.cur, CUR.Y), 220, 'patched omits DPY');
        }
      }
      assertFired(patched, 'ROP3-B26', 'cursor centering');

      // S05-R4-02: LAST_DIR is stored BEFORE the move, so the same-frame hover reset uses it.
      for (const c of [strict, patched]) {
        const w = makeWorld(c.policy);
        w.mapW = 1000;
        w.mapH = 1000;
        wr16(w.cam, CAM.MAX_CAM_X, 760);
        wr16(w.cam, CAM.MAX_CAM_Y, 600);
        wr16(w.cam, CAM.SCROLL_X, 1);
        wr16(w.cur, CUR.X, 500);
        wr16(w.cur, CUR.Y, 500);
        wr8(w.cur, CUR.SHOW, 1);
        wr8(w.cur, CUR.EDGE, 0x64);
        wr8(w.cur, CUR.SAVED_TYPE, 0);
        wr8(w.cur, CUR.SAVED_MOT, 2);
        wr8(w.cur, CUR.LAST_DIR, 0);
        w.env.objects = () => ({
          doors: [{ col: [0, 0, 1, 1], exist: 1, img: 0, state: 1, event: 1 }],
          nors: [], zones: [],
        });
        cursorMoveAndCheck(w, 3);
        if (c.mode === STRICT_MODE) {
          assert.equal(rd8(w.cur, CUR.DIR), 0, 'strict move sees the old LAST_DIR');
          assert.equal(rd8(w.cur, CUR.LAST_DIR), 3);
        } else {
          assert.equal(rd8(w.cur, CUR.DIR), 3, 'patched move sees the newly stored LAST_DIR');
          assert.equal(rd8(w.cur, CUR.LAST_DIR), 3);
        }
      }
      assertFired(patched, 'ROP3-B26', 'LAST_DIR order');

      // S05-R4-01: keyup clears the double-click latch.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session.world3.isDoubleClick = 1;
        session.world3.cur[CUR.MOT] = 0;
        session.world3KeyUp();
        assert.equal(
          session.world3.isDoubleClick,
          c.mode === STRICT_MODE ? 1 : 0,
          `${c.mode}: keyup double-click latch`,
        );
      }
      assertFired(patched, 'ROP3-B26', 'keyup double-click clear');

      // S05-V02: a rejected edge bag-key must not leak the timer pause.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session.game.timer2.limitMs = 5000;
        session.game.timer2.paused = false;
        session.game.rTimer.paused = false;
        session.world3Hooks.keyArm = () => 'rejected';
        session._world3KeyProcHudArm(0x33);
        assert.equal(
          session.game.timer2.paused,
          c.mode === STRICT_MODE,
          `${c.mode}: edge bag-key pause state`,
        );
      }
      assertFired(patched, 'ROP3-B26', 'edge bag-key pause');

      // S05-10 / S22-05: a rejected second press must not overwrite the live HUD act.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session._world3PendingTouch = { x: 100, y: 100 };
        session._world3PendingAct = -1;
        session.world3Hooks.hudTouch = () => ({
          onEvent: () => 15000,
          page: () => ({ zones: [] }),
        });
        const out = session.world3Touch(120, 380);
        assert.equal(out.queued, false);
        assert.equal(
          session._world3PendingAct,
          c.mode === STRICT_MODE ? 15000 : -1,
          `${c.mode}: HUD act vs world touch sync`,
        );
      }
      assertFired(patched, 'ROP3-B26', 'HUD/world touch sync');

      // The gated-item arm resumes the timers it paused.
      {
        let strictResumed = 0;
        recoverGatedItemPause('gated', { pauseRoP3Timers: () => { strictResumed += 1; } }, strict.policy);
        assert.equal(strictResumed, 0);
        let patchedResumed = 0;
        recoverGatedItemPause('gated', { pauseRoP3Timers: () => { patchedResumed += 1; } }, patched.policy);
        assert.equal(patchedResumed, 1);
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B26' && e.site === 'index:key33GatedSkipPause'));
      }
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B27 -- */

test('ROP3-B27: Pass blocklist, page-9 carousel touch, merge/empty index, and full-bag disassembly', () => {
  try {
    dual('ROP3-B27', (strict, patched) => {
      const ctx = {
        nt: false,
        disasmOf: () => 0,
        mainFrameReset() {},
        charAt: () => 5,
        checkGetItemList: () => 0,
      };

      // S11-R4-01: special transfer items are blocked in Pass mode.
      const strictQm = makeQm({ state: 3, bag: [0x36, 2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1] });
      const strictCalls = rop3QmKey(strictQm, -5, { ...ctx, policy: strict.policy });
      assert.equal(strictQm.state, 3, 'strict Pass accepts a blocked special item');
      assert.ok(strictCalls.some((c) => c[0] === 'Cursor_changeItem' && c[1] === 0x36));
      const patchedQm = makeQm({ state: 3, bag: [0x36, 2, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1] });
      const patchedCalls = rop3QmKey(patchedQm, -5, { ...ctx, policy: patched.policy });
      assert.equal(patchedQm.state, 6, 'patched Pass shows the blocklist notice');
      assert.deepEqual(patchedCalls, []);
      assert.ok(ROP3_QM_SPECIAL_ITEMS.includes(0x36));
      assertFired(patched, 'ROP3-B27', 'pass blocklist');

      // S11-R4-02: page-9 carousel acts forward the arrow/OK keys.
      const strictCarousel = makeQm({ state: 3 });
      assert.deepEqual(rop3QmTap(strictCarousel, 15012, { ...ctx, policy: strict.policy }), []);
      assert.equal(strictCarousel.loop, 0, 'strict ignores the page-9 slot');
      assert.deepEqual(rop3QmTap(strictCarousel, 15010, { ...ctx, policy: strict.policy }), []);
      const patchedCarousel = makeQm({ state: 3 });
      assert.deepEqual(rop3QmTap(patchedCarousel, 15012, { ...ctx, policy: patched.policy }), []);
      assert.equal(patchedCarousel.loop, -1, 'patched page-9 slot arms one carousel step');
      assert.deepEqual(rop3QmTap(patchedCarousel, 15010, { ...ctx, policy: patched.policy }), [['MainFrame_KeyPressed', -4]]);
      assertFired(patched, 'ROP3-B27', 'pass carousel touch');

      // S11-R4-03: live merge counter and the empty-bag index.
      const c = {
        lcd: { W: 240, H: 400, CX: 120 }, nt: false, maxFrame: () => 0,
        text: () => '', itemName: () => '', itemDsc: () => '',
        charAt: () => 0, charName: () => '', charJob: () => '',
      };
      const strictDraw = describeRoP3QuickMenu(makeQm({ state: 2, cur0: 5, sel: 2 }), { ...c, policy: strict.policy });
      const strictCounter = strictDraw.draws.find((d) => d.kind === 'hftext' && d.y === 0x24 && d.x === 120 - 0x6e);
      assert.equal(strictCounter.text, '03', 'strict merge counter keeps the stale sel');
      const patchedDraw = describeRoP3QuickMenu(makeQm({ state: 2, cur0: 5, sel: 2 }), { ...c, policy: patched.policy });
      const patchedCounter = patchedDraw.draws.find((d) => d.kind === 'hftext' && d.y === 0x24 && d.x === 120 - 0x6e);
      assert.equal(patchedCounter.text, '06', 'patched merge counter follows cur0');
      const emptyStrict = { bag: new Array(16).fill(-1), state: 0, sel: 0, cursorItem: -1, cm: [[0, 0], [0, 0]], menuCur: 0, anim: 0 };
      rop3QmSetState(emptyStrict, 2, true, { policy: strict.policy, disasmOf: () => 0 });
      assert.equal(emptyStrict.sel, -1, 'strict empty bag keeps index -1');
      const emptyPatched = { bag: new Array(16).fill(-1), state: 0, sel: 0, cursorItem: -1, cm: [[0, 0], [0, 0]], menuCur: 0, anim: 0 };
      rop3QmSetState(emptyPatched, 2, true, { policy: patched.policy, disasmOf: () => 0 });
      assert.equal(emptyPatched.sel, 0, 'patched empty bag shows 00');
      assertFired(patched, 'ROP3-B27', 'merge/empty counter');

      // S11-R4-04 / H3: a full bag must not eat either output.
      const strictItems = makeItemsSession(strict.policy);
      const strictOut = disassembleSlotRoP3(strictItems, 0, { id: 0, outputs: [30, 31] }, 16, { policy: strict.policy });
      assert.equal(strictOut.disassembled, true);
      assert.equal(strictItems.game.itemSlots.length, 16, 'strict bag stays full');
      assert.ok(!strictItems.game.itemSlots.includes(31), 'strict silently drops the second output');
      const patchedItems = makeItemsSession(patched.policy);
      const patchedOut = disassembleSlotRoP3(patchedItems, 0, { id: 0, outputs: [30, 31] }, 16, { policy: patched.policy });
      assert.equal(patchedOut.disassembled, false);
      assert.equal(patchedOut.fullBag, true);
      assert.equal(patchedOut.notice, 5);
      assert.deepEqual(patchedItems.game.itemSlots, makeItemsSession(patched.policy).game.itemSlots, 'patched keeps the bag intact');
      assertFired(patched, 'ROP3-B27', 'full-bag disassembly');
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B28 -- */

test('ROP3-B28: notebook touch pages, KeywordDsc guard, keyword footer, Pascal lines, and pointer isolation', () => {
  try {
    dual('ROP3-B28', (strict, patched) => {
      // S12-06: keyboard paging syncs the touch page.
      const strictNbs = { char: { mm: { cur: 21, perPage: 21 } }, charTouchPage: 4 };
      const strictCss = { char: { mm: { cur: 21, perPage: 21 } }, charTouchPage: 0x10 };
      assert.equal(syncRoP3CharTouchPage(strictNbs, strictCss, strict.policy, 'move'), false);
      assert.equal(strictNbs.charTouchPage, 4, 'strict leaves the in-game CharMenu touch page stale');
      assert.equal(strictCss.charTouchPage, 0x10, 'strict leaves the collection CharMenu touch page stale');
      const patchedNbs = { char: { mm: { cur: 21, perPage: 21 } }, charTouchPage: 4 };
      const patchedCss = { char: { mm: { cur: 21, perPage: 21 } }, charTouchPage: 0x10 };
      assert.equal(syncRoP3CharTouchPage(patchedNbs, patchedCss, patched.policy, 'move'), true);
      assert.equal(patchedNbs.charTouchPage, 5, 'patched syncs the in-game CharMenu page');
      assert.equal(patchedCss.charTouchPage, 0x11, 'patched syncs the collection CharMenu page');
      assertFired(patched, 'ROP3-B28', 'CharMenu page sync');

      // S12-15: close-up exit syncs the KeywordDsc touch page.
      const strictDscNb = { kdscTouchPage: 0 };
      const strictDscCs = { kdscTouchPage: 0 };
      assert.equal(syncRoP3KdscTouchPage(strictDscNb, strictDscCs, strict.policy, 'imgclose'), false);
      assert.equal(strictDscNb.kdscTouchPage, 0);
      const patchedDscNb = { kdscTouchPage: 0 };
      const patchedDscCs = { kdscTouchPage: 0 };
      assert.equal(syncRoP3KdscTouchPage(patchedDscNb, patchedDscCs, patched.policy, 'imgclose'), true);
      assert.equal(patchedDscNb.kdscTouchPage, 0xa);
      assert.equal(patchedDscCs.kdscTouchPage, 0xb);
      assertFired(patched, 'ROP3-B28', 'KeywordDsc page sync');

      // S12-R4-01: act 15000 must not overwrite the parent KeywordMenu page 8/9 set.
      const strictGuard = { view: 'keyword', kdscTouchPage: 0xa, kwTouchPages: [8, 9] };
      guardKdscAct15000Pages(strictGuard, strict.policy);
      assert.deepEqual(strictGuard.kwTouchPages, [0xa], 'strict collapses the parent keyword pages');
      const patchedGuard = { view: 'keyword', kdscTouchPage: 0xa, kwTouchPages: [8, 9] };
      guardKdscAct15000Pages(patchedGuard, patched.policy);
      assert.deepEqual(patchedGuard.kwTouchPages, [8, 9], 'patched keeps the parent KeywordMenu pages');
      const patchedCloseUp = { view: 'keyword', kdscTouchPage: 0xb, kwTouchPages: [8, 9] };
      guardKdscAct15000Pages(patchedCloseUp, patched.policy);
      assert.deepEqual(patchedCloseUp.kwTouchPages, [0xa], 'the close-up page still restores the list page');
      assertFired(patched, 'ROP3-B28', 'KeywordDsc act guard');

      // S12-K01: footer ink and the untruncated byte length.
      const keywordInputs = (policy) => {
        const st = {
          mm: nbSetPage(nbSetMenu(3, 7, 1), 21),
          tab: 0, cat: 0, ids: [5], cm: [[0, 0], [0, 0]], policy,
        };
        return describeRoP3KeywordNative({
          st, inGame: false, paperMot: 0x11, lcd: { CX: 120, CY: 200, W: 240 },
          getSwitchKeyword: () => 3, roomOf: () => 3, charOf: () => 4, miniMapIdx: 3,
          textOf: (tok) => (tok === 'RoomTitle:3' ? 'AB' : tok === 'CharName:4' ? 'CD' : ''),
          maxFrame: () => 0, textWidth: () => 10,
        });
      };
      const strictKeyword = keywordInputs(strict.policy);
      const strictFooter = strictKeyword.find((c) => c[0] === 'HF_DrawItemTextAnchorH2' && typeof c[5] === 'string' && c[5].startsWith('S:'));
      assert.equal(strictFooter[strictFooter.length - 2], 4, 'strict truncates the footer by one byte');
      assert.ok(strictKeyword.some((c) => c[0] === 'HF_SetColor' && c[1] === 0x353535), 'strict overwrites the footer colour');
      const patchedKeyword = keywordInputs(patched.policy);
      const patchedFooter = patchedKeyword.find((c) => c[0] === 'HF_DrawItemTextAnchorH2' && typeof c[5] === 'string' && c[5].startsWith('S:'));
      assert.equal(patchedFooter[patchedFooter.length - 2], 5, 'patched keeps the full byte length');
      assert.ok(!patchedKeyword.some((c) => c[0] === 'HF_SetColor' && c[1] === 0x353535), 'patched keeps the highlight colour');
      assertFired(patched, 'ROP3-B28', 'keyword footer');

      // S10-13: Pascal line count measures only the string bytes (len, not len+1).
      const wrapRaw = { bytes: new TextEncoder().encode('a'), next: 65 };
      assert.equal(rop3NativeWrap(wrapRaw, 12, { policy: strict.policy }).pageLineCount, 2, 'strict reads one byte past the string');
      assert.equal(rop3NativeWrap(wrapRaw, 12, { policy: patched.policy }).pageLineCount, 1, 'patched measures exactly len');
      assertFired(patched, 'ROP3-B28', 'Pascal line count');

      // S06-R2-10 / S22-10: a short TimeLine tap executes on release; pending taps survive.
      const tlState = () => ({
        quick: false, timeStart: 0, timeMenu: { cur: 0 }, charStart: 0,
        charMenu: { cur: 0 }, cm: [[0, 0], [0, 0]],
      });
      const strictTl = tlState();
      const strictDeferred = nbTimeLineKey(strictTl, -3, { paperMoving: false, defer: true, policy: strict.policy });
      assert.equal(strictDeferred, 'deferred-move');
      assert.equal(nbTimeLineRelease(strictTl, { key: -3, t0: 0, deferred: strictDeferred }, { policy: strict.policy }), null, 'strict loses the short tap');
      const patchedTl = tlState();
      assert.equal(nbTimeLineKey(patchedTl, -3, { paperMoving: false, defer: true, policy: patched.policy }), 'move');
      assertFired(patched, 'ROP3-B28', 'short TimeLine tap');

      {
        const strictHarness = makeNotebookHarness(strict.policy, {
          hold: { key: 1 },
          shell: { leaf: { nb: { view: 'keyword' } }, collection: { view: 'KeywordMenu' } },
          shellPending: 'tap', collPending: 'coll-tap',
        });
        strictHarness.api.clearNbPending();
        strictHarness.api.clearCollPending();
        assert.deepEqual(strictHarness.api.pending(), { nb: null, coll: null }, 'strict clears the pending taps on release');
        strictHarness.api.clearHold();
        assert.deepEqual(strictHarness.api.hold(), { key: 1 }, 'strict leaves the notebook hold alone');
      }
      {
        const patchedHarness = makeNotebookHarness(patched.policy, {
          hold: { key: 1 },
          shell: { leaf: { nb: { view: 'keyword' } }, collection: { view: 'KeywordMenu' } },
          shellPending: 'tap', collPending: 'coll-tap',
        });
        patchedHarness.api.clearNbPending();
        patchedHarness.api.clearCollPending();
        assert.deepEqual(patchedHarness.api.pending(), { nb: 'tap', coll: 'coll-tap' }, 'patched preserves the pending taps');
        patchedHarness.api.clearHold();
        assert.equal(patchedHarness.api.hold(), null, 'patched clears the notebook hold');
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B28' && e.site === 'index:preservePendingTapOnKeyRelease'));
        assert.ok(patched.events.some((e) => e.id === 'ROP3-B28' && e.site === 'index:clearNotebookHold'));
      }
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B29 -- */

test('ROP3-B29: full-bag guards, blocked-save touch, opt-net save, stride-2 survey, and non-death cleanup', () => {
  try {
    dual('ROP3-B29', (strict, patched) => {
      // S07-R4-01 / S15-R4-01: full-bag collection keys are preserved.
      const strictColl = nbCollCreate();
      strictColl.flags.compChar = 1;
      const strictOut = nbCollProc(strictColl, { haveItem: () => false, bagCount: 16, policy: strict.policy });
      assert.equal(strictColl.state, 1, 'strict consumes the completion flag');
      assert.deepEqual(strictOut, [['item', 0xa6], ['mission', 0x10], ['collItem', 0], ['cash', 1]]);
      const patchedColl = nbCollCreate();
      patchedColl.flags.compChar = 1;
      const patchedOut = nbCollProc(patchedColl, { haveItem: () => false, bagCount: 16, policy: patched.policy });
      assert.equal(patchedColl.state, 0, 'patched leaves the completion pending');
      assert.deepEqual(patchedOut, [], 'patched emits no lost key grant');
      assertFired(patched, 'ROP3-B29', 'collection full bag');

      // S07-R4-02: the cashshop tail grants only what fits.
      const strictCash = { cash: [0, 0, 0, 0, 0], collItem: [0, 0] };
      const strictCashOut = rop3ApplyCashSwitch(strictCash, 3, 1, { itemSlots: new Array(16).fill(1), policy: strict.policy });
      assert.deepEqual(strictCashOut.popups, [0xa6, 0xa7], 'strict drops both awarded keys on a full bag');
      assert.deepEqual(strictCash.collItem, [1, 1], 'strict marks both permanently lost');
      const patchedCash = { cash: [0, 0, 0, 0, 0], collItem: [0, 0] };
      const patchedCashOut = rop3ApplyCashSwitch(patchedCash, 3, 1, { itemSlots: new Array(16).fill(1), policy: patched.policy });
      assert.deepEqual(patchedCashOut.popups, [], 'patched refuses the impossible grant');
      assert.deepEqual(patchedCash.collItem, [0, 0], 'patched leaves the keys re-acquirable');
      assertFired(patched, 'ROP3-B29', 'cashshop full bag');

      // S15-R4-02: SAVE_STEP.BLOCKED accepts a touch dismiss in patched mode.
      for (const c of [strict, patched]) {
        const qs = new RoP3QuickSaveMachine({
          policy: c.policy,
          session: { isNoSave: () => true, pauseRoP3Timers() {} },
          textFor: () => 'no-save',
        });
        qs.requestQuickSave({ mode: 0 });
        assert.equal(qs.saveStep, SAVE_STEP.BLOCKED);
        const r = qs.tap(10, 10);
        if (c.mode === STRICT_MODE) {
          assert.equal(r.closed, false, 'strict blocked notice ignores the tap');
          assert.equal(qs.saveStep, SAVE_STEP.BLOCKED);
          assert.ok(qs.popup);
        } else {
          assert.equal(r.closed, true, 'patched blocked notice dismisses on tap');
          assert.equal(qs.saveStep, SAVE_STEP.IDLE);
          assert.equal(qs.popup, null);
        }
      }
      assertFired(patched, 'ROP3-B29', 'blocked-save tap');

      // S15-R4-03: OptMainMenu row 4 saves changed options before NetMenu.
      const strictOpt = createRoP3OptState({ inGame: false });
      strictOpt.sel[0] = 3;
      const strictCalls = rop3OptSelect(strictOpt, 4, [], strict.policy);
      assert.ok(!strictCalls.some((c) => c[0] === 'GameData_saveType'), 'strict loses the changed option');
      const patchedOpt = createRoP3OptState({ inGame: false });
      patchedOpt.sel[0] = 3;
      const patchedCalls = rop3OptSelect(patchedOpt, 4, [], patched.policy);
      assert.deepEqual(patchedCalls[0], ['GameData_saveType', 4], 'patched saves the option lane first');
      assertFired(patched, 'ROP3-B29', 'opt-net option save');

      // S07-R4-01 / S07-R4-02: stride-2 SurveyQ question and answer indexing.
      assert.deepEqual(surveyQIds({ surveySel: 2, num: 1 }, strict.policy), { qid: 12, aids: [13, 14, 15] });
      assert.deepEqual(surveyQIds({ surveySel: 2, num: 1 }, patched.policy), { qid: 20, aids: [21, 22, 23] });
      assert.equal(rop3SurveyQIdx(2, strict.policy), 6, 'strict answer base is sel*3');
      assert.equal(rop3SurveyQIdx(2, patched.policy), 4, 'patched answer base is sel*2');
      const strictMyData = { records: [{}, {}, {}], svAnswers: new Array(10).fill(9) };
      rop3SetMyData(strictMyData, {
        clearCnt: 0, connType: 8, surveySel: 2, selectAnswer0: 3, selectAnswer1: 4,
      }, strict.policy);
      assert.deepEqual(strictMyData.svAnswers.slice(3, 9), [9, 9, 9, 3, 4, 9], 'strict writes the skipped answer slots');
      const patchedMyData = { records: [{}, {}, {}], svAnswers: new Array(10).fill(9) };
      rop3SetMyData(patchedMyData, {
        clearCnt: 0, connType: 8, surveySel: 2, selectAnswer0: 3, selectAnswer1: 4,
      }, patched.policy);
      assert.deepEqual(patchedMyData.svAnswers.slice(3, 9), [9, 3, 4, 9, 9, 9], 'patched writes the contiguous answer pair');
      assertFired(patched, 'ROP3-B29', 'survey stride');

      // S17-03: non-death QuickSave cleanup skips the spurious black frame.
      assert.equal(shouldSkipRop3CleanupFrame(4, 'dialogue', strict.policy), false);
      assert.equal(shouldSkipRop3CleanupFrame(4, 'dialogue', patched.policy), true);
      assert.equal(shouldSkipRop3CleanupFrame(4, 'gameover', patched.policy), false, 'death keeps the cleanup frame');
      assert.equal(shouldSkipRop3CleanupFrame(3, 'dialogue', patched.policy), false, 'only type 4 is skipped');
      assertFired(patched, 'ROP3-B29', 'non-death cleanup');

      // S15-R4-01 helper and load pause reset.
      for (const c of [strict, patched]) {
        const saves = { handleKey: () => ({ closed: true }) };
        const r = handleBlockedSaveTouch(saves, c.policy);
        assert.equal(r, c.mode === STRICT_MODE ? 'quicksave:blocked-ignore' : 'quicksave:ok-close');
      }
      const strictPaused = { paused: 1, runMs: 0 };
      resetRop3PlayClockPause(strictPaused, strict.policy);
      assert.equal(strictPaused.paused, 1);
      const patchedPaused = { paused: 1, runMs: 0 };
      resetRop3PlayClockPause(patchedPaused, patched.policy);
      assert.equal(patchedPaused.paused, 0);
      assertFired(patched, 'ROP3-B29', 'play clock reset');
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B30 -- */

test('ROP3-B30: camera tone terminal, skip color/target, scroll frame, sao freeze, particles, credits, gameover', () => {
  try {
    dual('ROP3-B30', (strict, patched) => {
      // S03-R4-01: tone-proc states 18/19 must return on the terminal frame.
      for (const cameraState of [18, 19]) {
        for (const c of [strict, patched]) {
          const w = makeWorld(c.policy);
          w.cameraState = cameraState;
          wr8(w.cam, CAM.EFF_ON, 1);
          wr8(w.cam, CAM.COUNT, 0);
          wr8(w.cam, CAM.TONE_STEP, 100);
          wr8(w.cam, CAM.TONE_TARGET, 100);
          wr8(w.cam, CAM.TONE_ALPHA, 100);
          mapProcCamera(w);
          assert.equal(
            rd8(w.cam, CAM.TONE_ALPHA),
            c.mode === STRICT_MODE ? 200 : 100,
            `${c.mode}: state ${cameraState} terminal tone alpha`,
          );
          assert.equal(w.cameraState, 0);
        }
      }
      assertFired(patched, 'ROP3-B30', 'camera tone terminal');

      // S03-R4-02: # skip op80/83/86 keep COLOR and TARGET.
      for (const c of [strict, patched]) {
        const fx = createEvtFx();
        fx.policy = c.policy;
        evtSetPTone(fx, true, 1, 0x123456, 80, 5, 3);
        assert.equal(fx.r32(EVTFX.P_COLOR), c.mode === STRICT_MODE ? 0 : 0x123456);
        assert.equal(fx.r8(EVTFX.P_TARGET), c.mode === STRICT_MODE ? 0 : 80);
        assert.equal(fx.r8(EVTFX.P_ALPHA), 80);

        const fx2 = createEvtFx();
        fx2.policy = c.policy;
        evtSetSTone(fx2, true, 1, 0xabcdef, 90, 3, 2);
        assert.equal(fx2.r32(EVTFX.S_COLOR), c.mode === STRICT_MODE ? 0 : 0xabcdef);
        assert.equal(fx2.r8(EVTFX.S_TARGET), c.mode === STRICT_MODE ? 0 : 90);

        const w = makeWorld(c.policy);
        w.env.skip = () => true;
        mapSetToneAlpha(w, 1, 0x123456, 80, 5, 3);
        assert.equal(rd32(w.cam, CAM.TONE_COLOR), c.mode === STRICT_MODE ? 0 : 0x123456);
        assert.equal(rd8(w.cam, CAM.TONE_TARGET), c.mode === STRICT_MODE ? 0 : 80);
      }
      assertFired(patched, 'ROP3-B30', 'skip color/target');

      // S03-R4-03: op82 resets CAM.SCROLL_FRAME before the wipe-in.
      for (const c of [strict, patched]) {
        const w = makeWorld(c.policy);
        w.mapW = 1000;
        wr8(w.cam, CAM.SCROLL_FRAME, 7);
        mapSetEffScroll(w, 100, 200, 0);
        assert.equal(rd8(w.cam, CAM.SCROLL_FRAME), c.mode === STRICT_MODE ? 7 : 0, `${c.mode}: scroll frame reset`);
      }
      assertFired(patched, 'ROP3-B30', 'scroll frame');

      // S03-R4-04: kind-1 sao hold=0xffff freezes instead of wrapping.
      for (const c of [strict, patched]) {
        const state = { cell: 3, hold: 0xff };
        advanceMotion3(state, { header: { actionCount: 4 }, actions: [] }, 0, 0, 3, {
          kind: 'cursor', policy: c.policy,
        });
        assert.equal(state.cell, c.mode === STRICT_MODE ? 4 : 3, `${c.mode}: sao hold freeze`);
        assert.equal(state.hold, 0xff);
      }
      assertFired(patched, 'ROP3-B30', 'sao freeze');

      // S03-01: kind-3 placement reset clears the RESOURCE slot, not the placement slot.
      for (const c of [strict, patched]) {
        const session = makeSession(c.policy);
        session.game.spritePool = {
          ids: [10, 20, 30], cells: [1, 2, 3], placementResourceIds: [30, 10, 20],
        };
        session._objSetMotion3(3, 0, 4, 1, 3);
        assert.deepEqual(
          session.game.spritePool.cells,
          c.mode === STRICT_MODE ? [0, 2, 3] : [1, 2, 0],
          `${c.mode}: kind-3 placement pool clear`,
        );
      }
      assertFired(patched, 'ROP3-B30', 'kind-3 placement');

      // S03-04: the sTone ramp clamps on its OWN step byte.
      for (const c of [strict, patched]) {
        const fx = createEvtFx();
        fx.w8(EVTFX.STATE, 5);
        fx.w8(EVTFX.S_TARGET, 100);
        fx.w8(EVTFX.S_STEP, 10);
        fx.w8(EVTFX.P_STEP, 0);
        fx.w8(EVTFX.S_ALPHA, 100);
        evtProcEvt(fx, false, c.policy);
        assert.equal(fx.r8(EVTFX.S_ALPHA), c.mode === STRICT_MODE ? 110 : 100, `${c.mode}: sTone own-step clamp`);
      }
      assertFired(patched, 'ROP3-B30', 'sTone clamp');

      // S08-10: 기타효과 OFF gates cursor particles.
      for (const c of [strict, patched]) {
        const w = makeWorld(c.policy);
        const ops = mapDrawMap(w, 0, {}, { particles: true, parObjects: 0 });
        assert.equal(
          ops.filter((o) => o.op === 'particles').length,
          c.mode === STRICT_MODE ? 1 : 0,
          `${c.mode}: misc-effect particle gate`,
        );
      }
      assertFired(patched, 'ROP3-B30', 'particle gate');

      // S03-R4-05: op20 Map_EffdrawMap passes the hold flag to the par sims.
      for (const c of [strict, patched]) {
        const w = makeWorld(c.policy);
        const seen = [];
        w.env.parObject = (...args) => seen.push(args[5]);
        mapEffdrawMap(w, 0, 0, { par: 2 }, {});
        assert.deepEqual(
          seen,
          c.mode === STRICT_MODE ? [undefined, undefined] : [{ hold: true }, { hold: true }],
          `${c.mode}: op20 par hold`,
        );
      }
      assertFired(patched, 'ROP3-B30', 'op20 hold');

      // S17-R4-01: credits bottom gradient 70..100.
      for (const c of [strict, patched]) {
        const plan = describeRoP3CreditsDraw(createRoP3CreditsState({ text: 'x', lineCount: 4 }), { policy: c.policy });
        const bands = plan.draws.filter((d) => d.kind === 'band');
        const bottom = [bands[1], bands[3], bands[5], bands[7]].map((d) => d.alphaPct);
        assert.deepEqual(
          bottom,
          c.mode === STRICT_MODE ? [50, 60, 70, 80] : [70, 80, 90, 100],
          `${c.mode}: credits bottom gradient`,
        );
      }
      assertFired(patched, 'ROP3-B30', 'credits gradient');

      // S17-R4-01: gameover state-0 fade reaches 20% instead of snapping 60 -> 0.
      for (const c of [strict, patched]) {
        let state = createRoP3GameOverState(1, { policy: c.policy });
        const alphas = [];
        for (let i = 0; i < 8 && state.state === 0; i += 1) {
          const frame = roP3GameOverRenderFrame(state, {
            maxFrames: [3, 3, 3], lcd: { CX: 120, CY: 200, W: 240, H: 400 },
          });
          const overlay = frame.draws.find((d) => d.kind === 'overlay');
          if (frame.phase === 'fade-in' && overlay) alphas.push(overlay.alphaPct);
          state = advanceRoP3GameOver(state, { maxFrames: [3, 3, 3], policy: c.policy }).state;
        }
        assert.deepEqual(
          alphas,
          c.mode === STRICT_MODE ? [100, 80, 60] : [100, 80, 60, 40, 20],
          `${c.mode}: gameover state-0 fade ladder`,
        );
        assert.equal(state.state, 1, 'fade completes into the sprite state');
      }
      assertFired(patched, 'ROP3-B30', 'gameover fade');
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B31 -- */

test('ROP3-B31: text wrap/width/centering, select sizing, outline RGB, alpha domain, cold side, and OOB glyph', async () => {
  try {
    const { strict, patched } = dual('ROP3-B31', (strict, patched) => {
      // S09-R4-01: controls are skipped BEFORE the wrap width comparison.
      const strictWalk = rop3DrawWalk(rop3Cells('a#0x'), { width: 13, policy: strict.policy });
      assert.equal(strictWalk.lines, 2, 'strict wraps on the look-control bytes');
      assert.deepEqual(strictWalk.glyphs.map((g) => [g.char, g.x, g.line]), [['a', 0, 0], ['x', 0, 1]]);
      const patchedWalk = rop3DrawWalk(rop3Cells('a#0x'), { width: 13, policy: patched.policy });
      assert.equal(patchedWalk.lines, 1, 'patched skips the look control before measuring');
      assert.deepEqual(patchedWalk.glyphs.map((g) => [g.char, g.x, g.line]), [['a', 0, 0], ['x', 7, 0]]);
      assertFired(patched, 'ROP3-B31', 'wrap control skip');

      // The same CTT colour-escape rule: '&' is zero-width before the wrap test.
      const strictCtt = rop3DrawWalk(rop3Cells('a&x'), { width: 13, policy: strict.policy });
      assert.equal(strictCtt.lines, 2, 'strict wraps on the CTT colour escape bytes');
      assert.equal(strictCtt.glyphs[1].line, 1);
      const patchedCtt = rop3DrawWalk(rop3Cells('a&x'), { width: 13, policy: patched.policy });
      assert.equal(patchedCtt.lines, 1, 'patched consumes the CTT colour escape before wrapping');
      assert.deepEqual(patchedCtt.glyphs.map((g) => [g.char, g.x, g.line]), [['a', 0, 0], ['x', 7, 0]]);
      assertFired(patched, 'ROP3-B31', 'CTT wrap skip');

      // S09-R4-02: HF_GetWidth2 / HF_GetLineWidth skip control widths and apply the start offset.
      const cells = rop3Cells("abc'2d");
      assert.equal(rop3GetWidth2(cells, cells.length, 0, 50, strict.policy), 36, 'strict adds control widths');
      assert.equal(rop3GetWidth2(cells, cells.length, 0, 50, patched.policy), 26, 'patched skips control widths');
      assertFired(patched, 'ROP3-B31', 'GetWidth2 control skip');
      const lineCells = rop3Cells('xxxxxxxxabcdefghij');
      assert.equal(rop3GetLineWidth(lineCells, 5, 20, 2, strict.policy), 19, 'strict measures without the start offset');
      assert.equal(rop3GetLineWidth(lineCells, 5, 20, 2, patched.policy), 20, 'patched measures from the start offset');
      assertFired(patched, 'ROP3-B31', 'GetLineWidth offset');

      // S09-R4-03: mode-2 centred box line count uses the PanicR span.
      const words = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta'];
      const centeredRaw = Array.from({ length: 13 }, (_, i) => words[i % words.length]).join(' ');
      const planFor = (policy) => {
        const tb = rop3OpenTextBox({
          raw: centeredRaw, op: 88, mode: 2, width: 220, policy,
        });
        rop3TextBoxTick(tb);
        return rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400, policy });
      };
      assert.equal(planFor(strict.policy).boxY, 179, 'strict uses the 211px general line count');
      assert.equal(planFor(patched.policy).boxY, 187, 'patched uses the 200px PanicR line count');
      assertFired(patched, 'ROP3-B31', 'mode-2 centred line count');

      // S10-R4-01: the select bar does not subtract 0x1d twice.
      const labels = [
        'The first answer is quite long and wraps across several lines of the select bar',
        'Short one',
        'Third option also has a fairly long label that will need more than a single line in the box',
      ];
      const strictPopup = rop3SelectPopup({
        op: 89, labels, lcdW: 240, lcdH: 400, showY: 100, policy: strict.policy,
      });
      const patchedPopup = rop3SelectPopup({
        op: 89, labels, lcdW: 240, lcdH: 400, showY: 100, policy: patched.policy,
      });
      assert.equal(strictPopup.y, 138, 'strict double-subtracts the touch wrap width');
      assert.equal(patchedPopup.y, 146, 'patched uses the draw wrap width');
      assert.deepEqual(
        rop3SelectTouchRects(strictPopup, labels, strict.policy).map((r) => r.h),
        [54, 22, 54],
        'strict touch rows use the narrow width',
      );
      assert.deepEqual(
        rop3SelectTouchRects(patchedPopup, labels, patched.policy).map((r) => r.h),
        [54, 22, 70],
        'patched touch rows match the drawn rows',
      );
      assertFired(patched, 'ROP3-B31', 'selectbar width');

      // S07-R4-03 / S09-11: Yes/No outlines receive RGB, not a text byte length.
      const texts = (bank, id) => {
        if (bank === 0 && id === 0) return '예';
        if (bank === 0 && id === 1) return '아니오';
        return `T${bank}:${id}`;
      };
      const strictConfirm = describeRoP3StartConfirmDraw({
        kind: 'restartQ', yesNoSel: 1, texts, policy: strict.policy,
      });
      const strictOutline = strictConfirm.draws.find((d) => d.outline !== undefined && d.outline !== null);
      assert.equal(strictOutline.outline, 2, 'strict passes the label byte length');
      const patchedConfirm = describeRoP3StartConfirmDraw({
        kind: 'restartQ', yesNoSel: 1, texts, policy: patched.policy,
      });
      const patchedOutline = patchedConfirm.draws.find((d) => d.outline !== undefined && d.outline !== null);
      assert.equal(patchedOutline.outline, 0x37322a, 'patched passes the RGB outline');
      assertFired(patched, 'ROP3-B31', 'startconfirm outline');

      const netData = {
        records: [], rankCount: 0, rankFlag: 0, cashSel: 0, isTouchPhone: 1,
        year: 0, month: 0,
        textOf: (tok) => (tok === 'T0:0' ? '예' : tok === 'T0:1' ? '아니오' : 'x'),
      };
      const netCalls = (policy) => describeRoP3NetMenuCalls(
        { state: 0, connType: 0, menuSel: 1, surveyRow: 0, surveyAnswer: 0 },
        netData,
        { cm: [[0, 0], [0, 0], [0, 0], [0, 0]], connRect: 0 },
        {
          paperMot: 0x11, maxFrame: () => 0,
          lcd: { W: 240, H: 400, CX: 120, CY: 200 }, gui16: [0, 0], frameNo: 0, policy,
        },
      ).filter((c) => c[0] === 'HF_DrawTextOutline');
      assert.equal(netCalls(strict.policy)[0][5], 2, 'strict NetMenu outline is the byte length');
      assert.equal(netCalls(patched.policy)[0][5], 0x37322a, 'patched NetMenu outline is RGB');
      assertFired(patched, 'ROP3-B31', 'netmenu outline');

      // S09-07: percents convert to the 0..255 byte domain once.
      const strictHud = describeHudTitleBannerDraw({
        step: 7, roomTitle: 'Room', lcd: { CX: 120, CY: 200, W: 240, H: 400 },
        floor: 0, cell: 0, policy: strict.policy,
      }).find((o) => o.kind === 'centerText');
      assert.equal(strictHud.alphaByte, 30);
      assert.equal(strictHud.alpha255, 30, 'strict passes the raw percent byte');
      const patchedHud = describeHudTitleBannerDraw({
        step: 7, roomTitle: 'Room', lcd: { CX: 120, CY: 200, W: 240, H: 400 },
        floor: 0, cell: 0, policy: patched.policy,
      }).find((o) => o.kind === 'centerText');
      assert.equal(patchedHud.alpha255, 76, 'patched converts 30% to the 0..255 domain');
      assertFired(patched, 'ROP3-B31', 'HUD alpha');

      const strictMission = describeRoP3MissionPopDraw(
        { x: 0, y: 0, alpha: 80, alpha2: 50, id: 1 },
        { policy: strict.policy },
      );
      assert.equal(strictMission.find((o) => o.kind === 'fillAlpha').pct, 204, 'strict double-converts the alpha percent');
      assert.equal(strictMission.find((o) => o.kind === 'text').alpha255, 50);
      const patchedMission = describeRoP3MissionPopDraw(
        { x: 0, y: 0, alpha: 80, alpha2: 50, id: 1 },
        { policy: patched.policy },
      );
      assert.equal(patchedMission.find((o) => o.kind === 'fillAlpha').pct, 80, 'patched keeps the percent');
      assert.equal(patchedMission.find((o) => o.kind === 'text').alpha255, 127, 'patched converts the text alpha once');
      assertFired(patched, 'ROP3-B31', 'mission alpha');

      // S05-18 / S10-05: a fresh box resets +0x9c and measures before the first key.
      for (const c of [strict, patched]) {
        const tb = rop3OpenTextBox({
          raw: 'ABCDEFGHIJ', op: 44, mode: 0, width: 100, stalePageLen: 7, policy: c.policy,
        });
        assert.equal(tb.pageLen, c.mode === STRICT_MODE ? 7 : 0, `${c.mode}: stale page length`);
        const firstKey = rop3TextBoxKey(tb);
        assert.equal(firstKey, 'reveal');
        assert.equal(
          tb.cursor,
          c.mode === STRICT_MODE ? 7 : 10,
          `${c.mode}: first-key reveal target`,
        );
        assert.equal(tb.measured, c.mode !== STRICT_MODE);
      }
      assertFired(patched, 'ROP3-B31', 'textbox page reset');

      // S07-R4-03 / S09-08: authentic a6 69 glyph.
      assert.throws(
        () => rop3Cp949GlyphIndex(0xa6, 0x69, strict.policy),
        RangeError,
        'strict rejects the out-of-range CP949 pair',
      );
      assert.equal(rop3Cp949GlyphIndex(0xa6, 0x69, patched.policy), ROP3_OOB_JJOCH_IDX);
      const tables = {
        hfk: new Uint8Array(12804), hit: new Uint8Array(4700),
        hct: new Uint8Array(93), t: new Uint8Array(148),
      };
      assert.throws(() => rop3NativeGlyphBytesRaw(tables, ROP3_OOB_JJOCH_IDX, strict.policy), RangeError);
      const glyph = rop3NativeGlyphBytesRaw(tables, ROP3_OOB_JJOCH_IDX, patched.policy);
      assert.equal(glyph.length, 22);
      assert.deepEqual(Array.from(glyph), Array.from(ROP3_OOB_JJOCH_BYTES_RAW));
      assertFired(patched, 'ROP3-B31', 'OOB glyph');
    });

    // S01-V02: cold-boot speaker side. The real boot controller keeps the
    // first op52 speaker on the left under strict-original (zero-initialised
    // pdir) and starts it at pdir -1 -> right under patched.
    assert.equal(await coldSpeakerSide(strict.policy), 0, 'strict-original keeps the cold speaker on the left');
    assert.equal(await coldSpeakerSide(patched.policy), 1, 'patched ROP3-B31 starts the cold speaker at pdir -1');
    assertFired(patched, 'ROP3-B31', 'cold speaker side');
    assertStrictClean(strict, 'ROP3-B31 cold speaker side');
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* --------------------------------------------------------------- ROP3-B32 -- */

test('ROP3-B32: Press/Release popup draw, Analog/Digi key latch clears, and Grasp stage-1 pick', () => {
  try {
    dual('ROP3-B32', (strict, patched) => {
      // S13-K01: popup frames pause spriteFrame and no over-100 gauge chase fill.
      for (const c of [strict, patched]) {
        const state = createMiniGame(6, { policy: c.policy, nowMs: 0 });
        state.popup = 'intro';
        state.spriteFrame = 5;
        state.gauge = 120;
        state.nowMs = 10;
        const frame = miniFrame(state, 10);
        const bgFill = frame.ops.filter((o) => o.k === 'blendFill' && o.rgb === 0xc6c0b6);
        assert.equal(
          frame.state.spriteFrame,
          c.mode === STRICT_MODE ? 1 : 5,
          `${c.mode}: popup sprite frame`,
        );
        assert.equal(
          bgFill.length,
          c.mode === STRICT_MODE ? 1 : 0,
          `${c.mode}: gauge background fill`,
        );
        if (c.mode === STRICT_MODE) assert.ok(bgFill[0].w < 0, 'strict paints a negative remainder');
      }
      assertFired(patched, 'ROP3-B32', 'press/release draw');

      // S13-R4-01a: Analog Lock count==4 rejected non-selected cell.
      for (const c of [strict, patched]) {
        const state = createMiniGame(0, { answer: [1, 2, 3, 4], policy: c.policy, nowMs: 0 });
        state.popup = 'play';
        state.count = 4;
        state.cursor = 0;
        state.cells = [0, 1, 1, 1, 1, 0, 0, 0, 0, 0];
        const pressed = miniKeyPressed(state, -5);
        const frame = miniFrame(pressed, 10);
        assert.equal(
          frame.state.keyCode,
          c.mode === STRICT_MODE ? -5 : NOKEY,
          `${c.mode}: Analog rejected-key latch`,
        );
      }
      assertFired(patched, 'ROP3-B32', 'Analog key latch');

      // S13-R4-01b: Digi intro early return.
      for (const c of [strict, patched]) {
        const state = createMiniGame(4, { rng: () => 1, policy: c.policy, nowMs: 0 });
        state.popup = 'intro';
        const pressed = miniKeyPressed(state, 0x37);
        const frame = miniFrame(pressed, 10);
        assert.equal(
          frame.state.keyCode,
          c.mode === STRICT_MODE ? 0x37 : NOKEY,
          `${c.mode}: Digi intro latch`,
        );
      }
      assertFired(patched, 'ROP3-B32', 'Digi key latch');

      // S13-R4-02: stage 1 keeps the picked tile; stage 2 still consumes it.
      for (const stage of [1, 2]) {
        for (const c of [strict, patched]) {
          const state = createMiniGame(10, { policy: c.policy, nowMs: 0 });
          state.popup = 'play';
          state.swapStage = stage;
          state.held = 5;
          state.cursor = 9;
          const frame = miniFrame(state, 10);
          const expected = stage === 1 && c.mode === PATCHED_MODE ? 5 : -1;
          assert.equal(frame.state.held, expected, `${c.mode}: Grasp stage ${stage} held`);
          assert.equal(frame.state.swapStage, stage - 1);
        }
      }
      assertFired(patched, 'ROP3-B32', 'Grasp stage-1 pick');
    });
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

/* ------------------------------------------- unconditional porting fixes -- */

test('porting fix #1 (ui front adapter): serverType 0 + connType 8 forwards SurveyQ index/answers in BOTH modes', () => {
  try {
    for (const mode of [STRICT_MODE, PATCHED_MODE]) {
      const sent = [];
      const net = {
        requestRank: (rankType, payload) => sent.push([rankType, payload]),
        requestPurchase() {},
        requestCommon() {},
        setOutcomeSink() {},
        globals: { serverType: 0, surveyAnswer: 5 },
      };
      const front = createRoP3FrontAdapter({
        session: {}, policy: createRoP3PatchPolicy(mode), now: () => 1000,
      }, { net });
      front.mount();
      front.open('surveyq', 1);
      front.handleKey(-2); // advance Q0 cursor so selectAnswer0 is non-zero (1)
      front.enterNet({ conn: 8, init: true, state: 1, connect: 0 });
      assert.equal(sent.length, 1, `${mode}: Network_Connect(0) issued exactly one rank request`);
      assert.equal(sent[0][0], 0, `${mode}: serverType 0`);
      assert.deepEqual(sent[0][1], {
        connType: 8,
        surveyQIdx: 0,
        selectAnswer0: 1,
        selectAnswer1: 0,
      }, `${mode}: SurveyQ index and both answers ride the rank transport payload`);
      assert.ok(Object.hasOwn(sent[0][1], 'surveyQIdx'));
      assert.ok(Object.hasOwn(sent[0][1], 'selectAnswer0'));
      assert.ok(Object.hasOwn(sent[0][1], 'selectAnswer1'));
      front.unmount();
    }
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

test('porting fix #2 (ui keyword detail): a closeup -16/15000 hides only the image; the second closes in BOTH modes', () => {
  try {
    for (const mode of [STRICT_MODE, PATCHED_MODE]) {
      const policy = createRoP3PatchPolicy(mode);
      setActiveRoP3PatchPolicy(policy);
      try {
        for (const inGame of [true, false]) {
          const calls = [];
          const basePage = inGame ? 0xa : 0xb;
          const closeUpPage = inGame ? 0xb : 0xc;
          const adapter = createRoP3KeywordAdapter({
            policy,
            session: {
              keywordState: () => ({
                ids: [7], cursor: 0, inGame, category: 0, getSwitch: () => 3,
              }),
              keywordDscImage: (id) => calls.push(['image', id]),
              keywordBack: () => calls.push(['back']),
            },
            deviceSize: () => ({ CX: 120, CY: 200 }),
          });
          adapter.mount();
          adapter.dscOpen(7);
          assert.deepEqual(adapter.dscState(), {
            id: 7, inGame, isKeyImgShow: false, page: basePage,
          }, `${mode}/${inGame}: detail opens on the base page`);

          const openImgAct = inGame ? 15007 : 15003;
          assert.equal(adapter.dscHandlePointer(openImgAct), 'image');
          assert.deepEqual(adapter.dscState(), {
            id: 7, inGame, isKeyImgShow: true, page: closeUpPage,
          }, `${mode}/${inGame}: closeup image shown`);

          assert.equal(adapter.dscHandlePointer(15000), 'image', `${mode}/${inGame}: first 15000 closes only the image`);
          assert.deepEqual(adapter.dscState(), {
            id: 7, inGame, isKeyImgShow: false, page: basePage,
          }, `${mode}/${inGame}: overlay hidden, base page restored, detail still open`);
          assert.equal(adapter.dscHandlePointer(15000), 'back', `${mode}/${inGame}: second 15000 returns to the list`);
          assert.equal(adapter.dscState(), null, `${mode}/${inGame}: detail closed`);
          assert.equal(calls.filter((c) => c[0] === 'image').length, 2, `${mode}/${inGame}: image shown then hidden`);
          assert.equal(calls.filter((c) => c[0] === 'back').length, 1, `${mode}/${inGame}: one list return`);
          adapter.unmount();
        }
      } finally {
        setActiveRoP3PatchPolicy(null);
      }
    }
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

test('policy registry contract: strict singleton disables B23..B32 while patched enables every one', () => {
  try {
    assert.equal(STRICT_ROP3_PATCH_POLICY.mode, 'strict-original');
    assert.equal(STRICT_ROP3_PATCH_POLICY.isEnabled('ROP3-B23'), false);
    assert.equal(STRICT_ROP3_PATCH_POLICY.isEnabled('ROP3-B32'), false);
    const patched = createRoP3PatchPolicy('patched');
    for (let n = 23; n <= 32; n += 1) {
      const id = `ROP3-B${n}`;
      assert.equal(patched.isEnabled(id), true, `${id} enabled under patched`);
      assert.equal(createRoP3PatchPolicy('strict-original').isEnabled(id), false, `${id} disabled under strict`);
    }
  } finally {
    setActiveRoP3PatchPolicy(null);
  }
});

