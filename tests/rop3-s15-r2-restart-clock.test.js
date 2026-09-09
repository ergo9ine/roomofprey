/** S15-R2-V01 — a mode-2 restart keeps the playtime pause latch banked by the
 *  System menu; the first opening-frame interval stays excluded.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - GameData_loadDataType mode 2 @0x4e950 calls loadKGameData, initDGameData
 *     @0x4d87c and the dg_u/it_e writes. None of them touches GameFrame+0x68.
 *   - GameMenu_OnMsgOpen @0x59198 had paused the clock (PlaytimePause(1)
 *     @0x5919c); QuitGame yes (@0x5942c-@0x59438) and LoadFrame lw5
 *     (0x6d914-0x6d944) never clear it.
 *   - QuitGame yes and LoadFrame lw5 return to the title. The first title
 *     slice must not call PlaytimePause(0): +0x68 stays 1.
 *   - LoadFrame lw3 @0x6d968 calls GameFrame_PlaytimeStart @0x4fd30, which
 *     writes only the 64-bit stamp at +0x60; EventMgr_Render @0x4c00c-@0x4c25c
 *     then resumes on the first opening render, so the 50 ms opening gap is
 *     excluded. The bank is the saved 1000 plus 1000 of play (2000), never
 *     the title slice.
 *  This test runs the real return-to-title, dgReinit and rop3PlaytimeSlice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import {
  createRoP3PlayClock, playtimeStartRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
} from '../src/game/rop3/saves3.js';

const APP = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

test('mode-2 restart keeps the menu pause through the title and excludes the opening gap', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 0, swMissionBytes: [] };
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  playtimePauseRoP3(clock, game, 1); // GameMenu_OnMsgOpen @0x59198
  assert.equal(clock.paused, 1);
  assert.equal(game.playTimeMs, 1000);
  const ctx = vm.createContext({
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null, collection: null, titleLeaf: null, front: null },
    rop3Host: {
      saves: { quickSavePopup: null, status: () => ({ quickSaveState: 0 }), saveStep: 0 },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }), unmount() {} },
      select: { status: () => ({ mounted: false }), unmount() {} },
      audio: { handle() {} },
      title: { openMainMenu() {} },
    },
    rop3PlayClock: clock,
    rop3: {
      session: { game, resetRoP3Run: () => {} },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }) },
    },
    rop3Mini: null,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    canvas: { dataset: {} },
    notify: () => {},
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
    rop3MissionPopDrain: () => {},
  });
  const code = `${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n${slice('    function rop3ReturnToMainMenu(via) {', '    /** Walk new VM effects')}\n({ rop3PlaytimeSlice, rop3ReturnToMainMenu, ${slice('      dgReinit: () => {', '      audio: rop3Host.audio,')} });`;
  const api = vm.runInContext(code, ctx);
  // QuitGame yes -> loader5 -> title. The first title slice must leave +0x68.
  api.rop3ReturnToMainMenu('lw5:quit');
  assert.equal(ctx.rop3GameStarted, false);
  api.rop3PlaytimeSlice(50);
  assert.equal(clock.paused, 1, 'MainMenu_initVal @0x6f730 does not resume a paused latch');
  assert.equal(game.playTimeMs, 1000, 'the title slice is not banked');
  api.dgReinit();
  assert.equal(clock.paused, 1, 'initDGameData @0x4d87c never writes frame+0x68');
  assert.equal(clock.runMs, 0);
  // LoadFrame lw3 -> PlaytimeStart writes only +0x60. The first opening
  // render (now in game) resumes and does not charge its 50 ms.
  playtimeStartRoP3(clock);
  assert.equal(clock.paused, 1, 'PlaytimeStart @0x4fd30 writes the stamp only');
  ctx.rop3GameStarted = true;
  api.rop3PlaytimeSlice(50);
  api.rop3PlaytimeSlice(1000);
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 2000, 'saved 1000 + 1000 ms of play; the 50 ms opening gap is excluded');
});
