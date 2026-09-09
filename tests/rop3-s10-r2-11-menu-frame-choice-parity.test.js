/** S10-11: Reference-menu frames advance the shared MainFrame counter so battle-choice
 *  closing maintains native parity.
 *
 *  Native citations:
 *  - MainFrame_Process @0x6e4d8: 0x6e4dc-0x6e504 increments MainFrame_Get()[0] on every
 *    Process, wrapping at 1000, before dispatching any element.
 *  - EventMgr_drawSelect @0x491e0: 0x493f8-0x4941c tests that counter for even parity
 *    (tst r3, #1 / bne skip) and advances closePhase (1..7) only on even frames.
 *  - GameMenu_Close @0x5671c: 0x56744-0x56748 tail-calls EventMgr_OnMsgEvent without
 *    resetting the shared counter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';

const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function createSliceHarness(initialFrameCount = 0) {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });
  session.wait = 'select';
  session.select = {
    options: [{ labelText: 'Option A' }, { labelText: 'Option B' }],
    selected: 0,
    closePhase: 0,
    id: 1,
    opcode: 87, // battle choice opcode
    timerTotalSec: 0,
    timerLimitMs: 0,
    timerElapsedMs: 0,
    timerPaused: false,
  };
  session._mainFrameCount = initialFrameCount;
  session.gameFrameCount = initialFrameCount;

  let mainFrameNo = initialFrameCount;
  const menu = {
    tab: 0,
    snapshot: {},
    ui: { gmUiState: 3, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot: 6, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const shell = { menu, leaf: null, titleLeaf: null, collection: null, front: null };

  const sliceSource = slice('    async function rop3GameSlice() {', '    let rop3BannerRenderBusy = false;');

  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Shell: shell,
    rop3Host: {
      saves: { quickSavePopup: null, status: () => ({}) },
      audio: { poll() {} },
      select: { paint() {} },
    },
    rop3PlayClock: { paused: false },
    rop3: {
      session,
      stepMainFrame: () => {
        mainFrameNo = mainFrameNo > 1000 ? 0 : mainFrameNo + 1;
        return mainFrameNo;
      },
    },
    syncRoP3SelectMount() {},
    publishRoP3VmState() {},
    rop3SelectPopupLive: () => true,
    rop3PaintRoomAndDialogue: async () => {},
    playtimePauseRoP3() {},
    playtimeAdvanceRoP3() {},
    drainRoP3Audio() {},
    publishRoP3WorldGate() {},
    rop3PublishWorld3Dispatch() {},
    rop3SelectFrameNo: 0,
  });

  const api = vm.runInContext(`
let rop3RoomWallPendingMs;
let rop3PlayWallPendingMs;
let rop3RoomWallFracMs = 0;
let rop3ShowRoomAnchorMs = null;
let rop3PumpWallLastMs = null;
${sliceSource}
({
  slice: rop3GameSlice,
  session: rop3.session,
  shell: rop3Shell,
  getMainFrameNo: () => mainFrameNo,
});
`, context);

  return api;
}

test('S10-11: menu frames over parked select advance session._mainFrameCount preserving closePhase parity', async () => {
  // Start with frame 0 on choice mount
  const h = createSliceHarness(0);
  assert.equal(h.session._mainFrameCount, 0);

  // Run 19 menu frames (14 opening/resting + 5 closing)
  for (let f = 0; f < 19; f += 1) {
    await h.slice();
  }

  // Verify session._mainFrameCount advanced through every menu frame (from 0 to 19)
  assert.equal(h.session._mainFrameCount, 19, 'session._mainFrameCount tracks elapsed menu frames (MainFrame_Process @0x6e4d8)');

  // Menu closes: shell.menu becomes null
  h.shell.menu = null;

  // Player confirms selection -> closePhase enters 1
  h.session.select.closePhase = 1;

  // Next confirmed choice frame (frame 20): tick runs
  await h.slice();

  // Frame 20 is even, so drawSelect tail step (0x493f8-0x4941c) advances closePhase from 1 to 2
  assert.equal(h.session._mainFrameCount, 20, 'choice frame reaches count 20');
  assert.equal(h.session.select.closePhase, 2, 'even frame 20 advances closePhase to 2 immediately');
});

test('S10-11: odd menu frame count correctly differentiates parity', async () => {
  // Start with count 1
  const h = createSliceHarness(1);

  // 3 menu frames over select: 1 -> 4
  for (let f = 0; f < 3; f += 1) {
    await h.slice();
  }
  assert.equal(h.session._mainFrameCount, 4);

  // Menu closes
  h.shell.menu = null;
  h.session.select.closePhase = 1;

  // Next frame is frame 5 (odd count): closePhase holds at 1 (odd skips tail-step)
  await h.slice();
  assert.equal(h.session._mainFrameCount, 5);
  assert.equal(h.session.select.closePhase, 1, 'odd frame 5 holds closePhase at 1');

  // Following frame is frame 6 (even count): closePhase advances to 2
  await h.slice();
  assert.equal(h.session._mainFrameCount, 6);
  assert.equal(h.session.select.closePhase, 2, 'even frame 6 advances closePhase to 2');
});
