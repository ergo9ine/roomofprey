// Real-session slice harness for the pack-3 S21 round-2 tests.
//
// Runs the PRODUCTION host lanes installed by
// `installRop3HostStack` (`src/packs/rop3/host/`) over the REAL pack-3 session
// booted from public/assets3 (tests/helpers/rop3-boot-fixture.js). Only pixels,
// audio, storage and the surfaces that need a DOM are replaced by recorders;
// the frame order, the VM ticks and every host decision under test are
// production.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRop3HostState } from '../../src/packs/rop3/adapters/state.js';
import { installRop3HostStack } from '../../src/packs/rop3/adapters/stack.js';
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

/** Drive a fresh run from scene `scene` to the first wait matching `until(session)`
 *  the way a player would (OK on dialogue/popup, first choice on a select). */
export function driveSession(s, until, { limit = 4000 } = {}) {
  for (let n = 0; n < limit; n += 1) {
    if (until(s)) return n;
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) { s.advanceDialogue(); s.tick(50); continue; }
    if (s.wait === 'select') { s.respondSelect(0); s.tick(50); continue; }
    if (s.wait === 'popup' && s.popup !== null) { s.dismissPopup(); s.tick(50); continue; }
    s.tick(50);
  }
  throw new Error('driveSession: target wait not reached');
}

/**
 * Build the live slice harness: the real host stack over the shipped session,
 * with the presentation seams the S21 tests isolate replaced after install.
 * @param {{ scene?: number, rop3Extra?: Record<string, any>, ctxExtra?: Record<string, any>, extraFunctions?: string[] }} [options]
 * @returns {Promise<any>}
 */
export async function sliceHost({ scene = 0, rop3Extra = {}, ctxExtra = {}, extraFunctions = [] } = {}) {
  const fixture = await bootPack3();
  const { boot } = fixture;
  const s = boot.session;
  s.resetRoP3Run();
  s.enterMap(scene);
  const log = { room: 0, dialogue: [], audioPolls: 0 };
  let clock = 1000;
  const c = {
    rop3: { ...boot, ...rop3Extra },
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
  // `extraFunctions` names the production lanes the former extraction fixture
  // evaluated into the context; they are already installed here, so capture
  // them before the presentation stubs below replace only the inert surfaces.
  const installed = {};
  for (const name of extraFunctions) installed[name] = c[name];
  // The committed harness drives the frame cadence on its own clocks; keep the
  // wall-clock seam off (the pump uses the rAF/monotonic sample) and bind the
  // monotonic sample to the harness `performance.now` the tests replace.
  delete c.rop3WallNow;
  c.rop3MonotonicNow = () => c.performance.now();
  c.perfNowMs = () => c.rop3MonotonicNow();
  const frame = c.state.frame;
  c.state.session.gameStarted = true;
  c.state.session.fx.lastMap = scene;
  c.state.session.fx.seen = 0;
  frame.appHidden = false;
  frame.pumpLastTs = clock;
  frame.periodMs = 50;
  frame.sliceBusy = false;
  frame.bannerRenderBusy = false;
  frame.roomWallPendingMs = 0;
  frame.roomWallFracMs = 0;
  frame.playWallPendingMs = 0;
  frame.waitFrameRepainted = false;
  c.state.mini.active = null;
  c.state.shell.shell.menu = null;
  c.state.shell.shell.leaf = null;
  c.state.shell.shell.front = null;
  c.state.shell.shell.collection = null;
  c.state.shell.shell.titleLeaf = null;
  // Presentation seams (the caller overrides the ones a test isolates).
  c.rop3OptionCells = () => [0, 0, 0, 0, 0, 0, 4];
  c.ROP3_OPTION_SPEED = [50, 33, 25, 20, 19];
  c.syncRoP3DialoguePaging = () => null;
  c.rop3PaintRoomAndDialogue = async (text, options) => { log.dialogue.push({ text, options }); };
  c.rop3RenderRoomWithBand = async () => { log.room += 1; };
  c.rop3PaintFrame = noop;
  c.rop3PlaytimeSlice = noop;
  c.rop3GameMenuSlice = noop;
  c.rop3QuickMenuSlice = noop;
  c.rop3NotebookSlice = noop;
  c.rop3MissionPopSlice = noop;
  c.rop3QuickSaveBandSlice = noop;
  c.syncRoP3SelectMount = noop;
  c.rop3PublishWorld3Dispatch = noop;
  c.drainRoP3Audio = noop;
  c.rop3ConsumeMainMenuHandoff = () => false;
  c.rop3FinishWorldDispatchJournal = noop;
  c.publishRoP3VmState = noop;
  c.rop3PaintWaitOverlays = noop;
  c.publishRoP3RoomStats = noop;
  c.publishRoP3WorldTouchResult = noop;
  c.rop3ResetWorldNav = noop;
  c.rop3PublishIdleNav = noop;
  c.ensureRoP3HostArt = async () => ({ banks: {}, font: null });
  // Flat legacy fields the S21 round-2 callers read/mutate directly.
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
  bindField(c, 'rop3DialoguePaging', () => c.state.dialogue, v => { c.state.dialogue = v; });
  bindField(c, 'rop3PendingOpening', () => c.state.session.pendingOpening, v => { c.state.session.pendingOpening = v; });
  bindField(c, 'rop3DialogueTouchPending', () => c.state.frame.dialogueTouchPending, v => { c.state.frame.dialogueTouchPending = v; });
  bindField(c, 'rop3SelectFrameNo', () => c.state.frame.selectFrameNo, v => { c.state.frame.selectFrameNo = v; });
  bindField(c, 'rop3MissionPop', () => c.state.frame.missionPop, v => { c.state.frame.missionPop = v; });
  bindField(c, 'rop3MissionPopBusy', () => c.state.frame.missionPopBusy, v => { c.state.frame.missionPopBusy = v; });
  bindField(c, 'rop3MissionPopShown', () => c.state.frame.missionPopShown, v => { c.state.frame.missionPopShown = v; });
  bindField(c, 'rop3MissionPopOps', () => c.state.frame.missionPopOps, v => { c.state.frame.missionPopOps = v; });
  bindField(c, 'rop3WaitOverlayPop', () => c.state.frame.waitOverlayPop, v => { c.state.frame.waitOverlayPop = v; });
  bindField(c, 'rop3HostArt', () => c.state.art.hostArt, v => { c.state.art.hostArt = v; });
  bindField(c, 'rop3Content', () => c.state.art.content, v => { c.state.art.content = v; });
  bindField(c, 'rop3Session', () => c.rop3.session, (value) => {
    if (value && typeof value === 'object') Object.assign(c.rop3.session, value);
  });
  // The caller's adapter stub is the harness contract (the stack factories
  // would otherwise install the full browser adapter set). The title/menu/
  // select/front/hud surfaces stay inert like the former extraction fixture.
  c.state.session.host = {
    saves: { requestQuickSave: () => null, dismiss: noop },
    audio: {
      poll() { log.audioPolls += 1; },
      handle: noop,
      suspend: noop,
      resume: noop,
      noteGesture: noop,
    },
    gameover: { status: () => ({}) },
    credits: { status: () => ({}) },
    title: {
      paint: noop,
      tick: () => 0,
      status: () => ({}),
      handlePointer: () => 'none',
      handleKey: () => 'none',
      mount: noop,
      unmount: noop,
      openMainMenu: noop,
    },
    menu: {
      status: () => ({ popup: false }),
      handlePointer: () => 'none',
      handleKey: () => 'none',
    },
    select: {
      status: () => ({ mounted: false }),
      mount: noop,
      unmount: noop,
      handleKey: () => 'none',
      paint: noop,
    },
    front: { hideNotify: noop },
    hud: { handlePointer: () => null },
  };
  for (const [key, value] of Object.entries(ctxExtra)) {
    c[key] = value;
  }
  // The former extraction fixture evaluated these production lanes into the
  // context, so they must keep their shipped implementation (never the inert
  // presentation stub installed above) unless the caller explicitly overrides.
  for (const name of extraFunctions) {
    if (!Object.prototype.hasOwnProperty.call(ctxExtra, name) && typeof installed[name] === 'function') {
      c[name] = installed[name];
    }
  }
  // The wait-frame mission toast is the one paint seam the frame loop still
  // calls dynamically (`c.rop3PaintMissionPopupOverlay`); route it through the
  // caller's injected paint recorder so the S21 toast-order tests keep driving
  // their audit hook exactly like the former extraction fixture.
  if (typeof ctxExtra.paintRoP3MissionPop === 'function') {
    const paintHook = ctxExtra.paintRoP3MissionPop;
    c.rop3PaintMissionPopupOverlay = () => {
      const ops = c.state.frame.waitOverlayPop;
      if (!ops || !ops.length) return;
      try {
        const audit = paintHook(c.renderer.ctx, ops, {
          cm: c.state.art.hostArt?.banks?.['i/MGR_CM'] ?? null,
          font: c.state.art.hostArt?.font ?? null,
          text: (op) => (op.role === 'title' ? '' : c.rop3ShellText(op.bank, op.textId)),
        }, { policy: c.patchPolicy ?? null });
        if (audit) c.canvas.dataset.rop3MissionPopPaint = JSON.stringify(audit);
      } catch (error) {
        c.canvas.dataset.rop3HostError = String(error?.message ?? error);
      }
    };
  }
  for (const name of extraFunctions) {
    assert.equal(typeof c[name], 'function', `sliceHost: installRop3HostStack does not expose ${name}`);
  }
  s._hostPumpDeadline = clock;
  // Legacy callers still execute extracted production snippets inside `h.c`.
  vm.createContext(c);
  return {
    ...fixture, c, s, log,
    /** One scheduled timer delivery at `ts` (the production pump). */
    async pump(ts) {
      clock = ts;
      c.rop3Pump(ts);
      for (let i = 0; i < 6; i += 1) await new Promise(setImmediate);
      assert.equal(c.canvas.dataset.rop3HostError, undefined, 'host error');
    },
  };
}
