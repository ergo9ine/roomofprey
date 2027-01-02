// Real-session scheduled-frame harness for the pack-3 S21 tests.
//
// Runs the PRODUCTION frame loop (`src/packs/rop3/adapters/frame-loop.js`,
// installed by `installRop3HostStack`) over the REAL pack-3 session booted from
// public/assets3 (tests/helpers/rop3-boot-fixture.js). Only pixels, audio,
// storage and the surfaces that need a DOM are replaced by recorders; the
// scheduler, slice, banner repaint and room renderer are the shipped host
// implementations.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRop3HostState } from '../../src/packs/rop3/adapters/state.js';
import { installRop3HostStack } from '../../src/packs/rop3/adapters/stack.js';
import { ROP3_OPTION_SPEED } from '../../src/packs/rop3/presentation/render/option-menu.js';
import { bootPack3 } from './rop3-boot-fixture.js';

const noop = () => {};

/**
 * Map a flat legacy host-field name onto its canonical `c.state` owner so
 * callers can keep reading/mutating the field directly.
 * @param {any} c
 * @param {string} key
 * @param {() => any} get
 * @param {(value: any) => void} set
 * @returns {void}
 */
function bindField(c, key, get, set) {
  Object.defineProperty(c, key, {
    configurable: true,
    enumerable: true,
    get,
    set,
  });
}

/**
 * Build the scheduled-frame harness: a live host context whose twelve host
 * lanes are the shipped stack, armed through the real hide/show callbacks.
 * @param {{ scene?: number, now?: number, arm?: boolean }} [options]
 * @returns {Promise<any>}
 */
export async function scheduledHost({ scene = 6, now = 1000, arm = true } = {}) {
  const fixture = await bootPack3();
  const { boot } = fixture;
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(scene);
  for (let frames = 0; s.wait === 'screenFx' || s.wait === 'dialogue'; frames += 1) {
    assert.ok(frames < 100, 'shipped entry reaches the title banner');
    if (s.wait === 'dialogue') s.advanceDialogue();
    s.tick(50);
  }
  await boot.syncSceneFromVm();
  s._hostElementEnterSeen = s.elementEnterSeq();
  const callbacks = [];
  const paints = [];
  let clock = now;
  let speed = 4;
  const c = {
    rop3: {
      ...boot,
      renderRoom: async options => {
        const paint = { callback: callbacks.length, token: options.advanceToken };
        paints.push(paint);
        paint.room = await boot.renderRoom(options);
        return paint.room;
      },
    },
    canvas: { dataset: {}, width: 240, height: 400 },
    gate: { isCurrent: () => true },
    token: 1,
    performance: { now: () => clock },
    requestAnimationFrame: noop,
    renderer: fixture.renderer,
    isEditableKeyTarget: () => false,
  };
  c.state = createRop3HostState();
  installRop3HostStack(c);
  // The committed harness drives the frame cadence on its own clocks; the
  // real stack reads the wall clock only when the rop3WallNow seam is bound.
  // Keep the wall-clock seam off so the pump uses the rAF/monotonic sample,
  // exactly like the former extraction fixture, and bind the monotonic sample
  // to the harness `performance.now` (which the tests mutate/replace).
  delete c.rop3WallNow;
  c.rop3MonotonicNow = () => c.performance.now();
  c.perfNowMs = () => c.rop3MonotonicNow();
  const frame = c.state.frame;
  c.state.session.gameStarted = true;
  c.state.session.fx.lastMap = scene;
  frame.appHidden = false;
  frame.pumpLastTs = now;
  frame.periodMs = 50;
  frame.sliceBusy = false;
  frame.bannerRenderBusy = false;
  frame.roomWallPendingMs = 0;
  frame.roomWallFracMs = 0;
  frame.playWallPendingMs = 0;
  frame.waitFrameRepainted = false;
  c.state.mini.active = null;
  // Presentation seams: the scheduler/slice/banner order is production; only
  // the pixel/audio/DOM surfaces the browser supplies are inert.
  c.rop3OptionCells = () => [0, 0, 0, 0, 0, 0, speed];
  c.rop3PlaytimeSlice = () => callbacks.push(clock);
  c.rop3GameMenuSlice = noop;
  c.rop3QuickMenuSlice = noop;
  c.rop3NotebookSlice = noop;
  c.rop3MissionPopSlice = noop;
  c.rop3QuickSaveBandSlice = noop;
  c.rop3PaintRoomAndDialogue = async () => {};
  c.syncRoP3SelectMount = noop;
  c.rop3PublishWorld3Dispatch = noop;
  c.drainRoP3Audio = noop;
  c.rop3ConsumeMainMenuHandoff = () => false;
  c.rop3FinishWorldDispatchJournal = noop;
  c.publishRoP3VmState = noop;
  c.rop3PaintWaitOverlays = noop;
  c.publishRoP3RoomStats = noop;
  c.paintRoP3HudBandFromLoop = async () => {};
  c.ensureRoP3HostArt = async () => ({ banks: {}, font: null });
  c.rop3WaitFrameRepainted = false;
  // Flat legacy fields the S21 caller reads/mutates directly.
  bindField(c, 'rop3AppHidden', () => c.state.frame.appHidden, v => { c.state.frame.appHidden = v; });
  bindField(c, 'rop3PumpLastTs', () => c.state.frame.pumpLastTs, v => { c.state.frame.pumpLastTs = v; });
  bindField(c, 'rop3FramePeriodMs', () => c.state.frame.periodMs, v => { c.state.frame.periodMs = v; });
  bindField(c, 'rop3GameStarted', () => c.state.session.gameStarted, v => { c.state.session.gameStarted = v; });
  bindField(c, 'rop3SliceBusy', () => c.state.frame.sliceBusy, v => { c.state.frame.sliceBusy = v; });
  bindField(c, 'rop3BannerRenderBusy', () => c.state.frame.bannerRenderBusy, v => { c.state.frame.bannerRenderBusy = v; });
  bindField(c, 'rop3Mini', () => c.state.mini.active, v => { c.state.mini.active = v; });
  bindField(c, 'rop3RoomWallPendingMs', () => c.state.frame.roomWallPendingMs, v => { c.state.frame.roomWallPendingMs = v; });
  bindField(c, 'rop3RoomWallFracMs', () => c.state.frame.roomWallFracMs, v => { c.state.frame.roomWallFracMs = v; });
  bindField(c, 'rop3PlayWallPendingMs', () => c.state.frame.playWallPendingMs, v => { c.state.frame.playWallPendingMs = v; });
  bindField(c, 'rop3Shell', () => c.state.shell.shell, v => { c.state.shell.shell = v; });
  bindField(c, 'rop3Fx', () => c.state.session.fx, v => { c.state.session.fx = v; });
  bindField(c, 'rop3Host', () => c.state.session.host, v => { c.state.session.host = v; });
  bindField(c, 'rop3WaitFrameRepainted', () => c.state.frame.waitFrameRepainted, v => { c.state.frame.waitFrameRepainted = v; });
  bindField(c, 'rop3PendingOpening', () => c.state.session.pendingOpening, v => { c.state.session.pendingOpening = v; });
  bindField(c, 'rop3MissionPop', () => c.state.frame.missionPop, v => { c.state.frame.missionPop = v; });
  bindField(c, 'rop3MissionPopBusy', () => c.state.frame.missionPopBusy, v => { c.state.frame.missionPopBusy = v; });
  bindField(c, 'rop3MissionPopShown', () => c.state.frame.missionPopShown, v => { c.state.frame.missionPopShown = v; });
  bindField(c, 'rop3MissionPopOps', () => c.state.frame.missionPopOps, v => { c.state.frame.missionPopOps = v; });
  bindField(c, 'rop3WaitOverlayPop', () => c.state.frame.waitOverlayPop, v => { c.state.frame.waitOverlayPop = v; });
  bindField(c, 'rop3HostArt', () => c.state.art.hostArt, v => { c.state.art.hostArt = v; });
  vm.createContext(c);
  if (arm) {
    c.rop3OnAppHide();
    c.rop3OnAppShow(); // real boundary arm, on the same clock as rAF
  }
  /**
   * Mirror the production kernel admission right before polling so the
   * `callbacks` ledger records exactly the admitted timer deliveries (the
   * legacy `rop3PlaytimeSlice` recording point).
   * @param {number} ts
   * @returns {boolean}
   */
  const willDeliver = (ts) => {
    const live = c.state.frame;
    const pumpState = c.rop3.session;
    if (!c.gate.isCurrent(c.token) || pumpState.nativeFaulted || live.appHidden) return false;
    if (pumpState._hostFrameInFlight === true || pumpState._hostFrameBusy === true
      || pumpState._hostCallbackPending === true || pumpState._hostMenuOpenPending === true) {
      return false;
    }
    const rafNow = Number.isFinite(ts) ? ts : c.perfNowMs();
    if (!(pumpState._hostPumpDeadline > 0)) pumpState._hostPumpDeadline = rafNow + 10;
    const due = (rafNow + 10) > pumpState._hostPumpDeadline;
    const callbackPending = pumpState._hostCallbackPending === true || pumpState._hostFrameBusy === true
      || live.sliceBusy || live.bannerRenderBusy === true;
    return due && !callbackPending;
  };
  const check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined);
    assert.equal(c.state.frame.sliceBusy, false, 'the production slice completed');
    assert.equal(c.state.frame.bannerRenderBusy, false, 'the banner repaint completed');
  };
  return {
    ...fixture, c, callbacks, paints,
    setTime: ts => { clock = ts; },
    setSpeed: index => { speed = index; c.rop3SetElementFrameRate(); },
    async pump(ts) {
      clock = ts;
      if (willDeliver(ts)) callbacks.push(clock);
      c.rop3Pump(ts);
      await new Promise(setImmediate);
      check();
    },
  };
}
