// Real-session slice harness for the pack-3 S21 round-2 tests.
//
// Runs the PRODUCTION rop3Pump/rop3GameSlice of src/app.js (extracted by
// tests/helpers/rop3-s21-r2-source.js) over the REAL pack-3 session booted from
// public/assets3 (tests/helpers/rop3-boot-fixture.js). Only pixels, audio,
// storage and the surfaces that need a DOM are replaced by recorders; the
// frame order, the VM ticks and every host decision under test are production.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { bootPack3 } from './rop3-boot-fixture.js';
import { appFunctions } from './rop3-s21-r2-source.js';

const noop = () => {};
const FUNCS = ['rop3Pump', 'rop3GameSlice', 'rop3SyncElementFrameRate', 'rop3SetElementFrameRate'];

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
    canvas: { dataset: {}, width: 240, height: 400 }, gate: { isCurrent: () => true }, token: 1,
    performance: { now: () => clock }, requestAnimationFrame: noop,
    rop3AppHidden: false, rop3PumpLastTs: clock, rop3FramePeriodMs: 50,
    rop3GameStarted: true, rop3SliceBusy: false, rop3BannerRenderBusy: false,
    rop3PendingOpening: null,
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3Shell: { menu: null, leaf: null, front: null, collection: null, titleLeaf: null },
    rop3Fx: { lastMap: scene, seen: 0 },
    rop3Host: { saves: {}, audio: { poll() { log.audioPolls += 1; }, handle: noop, suspend: noop, resume: noop },
      gameover: { status: () => ({}) }, credits: { status: () => ({}) } },
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 4], ROP3_OPTION_SPEED: [50, 33, 25, 20, 19],
    rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    syncRoP3DialoguePaging: () => null,
    rop3PaintRoomAndDialogue: async (text, options) => { log.dialogue.push({ text, options }); },
    rop3RenderRoomWithBand: async () => { log.room += 1; },
    rop3PlaytimeSlice: noop, rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop, rop3NotebookSlice: noop,
    rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop, rop3PaintFrame: noop,
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false, rop3FinishWorldDispatchJournal: noop,
    publishRoP3VmState: noop, rop3PaintWaitOverlays: noop, rop3PublishWorldTouchResult: noop,
    rop3ResetWorldNav: noop, rop3PublishIdleNav: noop,
    ...ctxExtra,
  };
  vm.runInContext(appFunctions([...FUNCS, ...extraFunctions]), vm.createContext(c), { timeout: 10000 });
  s._hostPumpDeadline = clock;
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
