/** S15-R2-02 — the completed collection notice resumes the play clock, and
 *  the title hand-off adds no pause (ORIGINAL-BUG P3-S15-R2-02, reproduced).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - QuickSave_OnMsgOpen(1) @0x53124-@0x53138 pauses (PlaytimePause(1)).
 *   - QuickSave_Render @0x532c8: ProcessSave @0x5337c runs first; the byte at
 *     @0x53380 is _iQuickSaveState (GOT 0xa6c -> 0xbcdb2), not _iSaveStep.
 *     State 1 calls EventMgr_Render @0x53398 on that same render, including
 *     the first 3->2 frame. EventMgr_Render @0x4c00c reads frame+0x68 and,
 *     when set, calls GameFrame_PlaytimePause(0) @0x4c258, which re-stamps
 *     the anchor. The notice dwell, the ending tail and the title afterwards
 *     keep counting. State 0 takes @0x533ac and does not resume.
 *   - LoadFrame lw5 (0x6d914-0x6d944) never pauses; MainMenu_initVal @0x6f730
 *     clears only _bInGame. TimeLine_OnMsgOpen @0x54fb4 then banks the whole
 *     running interval with PlaytimePause(1).
 *  The port treated every quickSavePopup frame as paused and added a pause on
 *  return to title. These tests run the real rop3PlaytimeSlice /
 *  rop3ReturnToMainMenu / rop3PauseForTitleTimeline sources.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import {
  createRoP3PlayClock, playtimeStartRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
} from '../src/game/rop3/saves3.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';

const APP = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

function makeContext({ clock, game, gameStarted = true }) {
  const ctx = vm.createContext({
    rop3GameStarted: gameStarted,
    rop3Shell: { menu: null, leaf: null, collection: null, titleLeaf: null, front: null },
    rop3Host: {
      saves: { quickSavePopup: null, saveStep: 0, status: () => ({ quickSaveState: 0 }) },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }), unmount() {} },
      select: { status: () => ({ mounted: false }), unmount() {} },
      audio: { handle() {} },
      title: { openMainMenu() {} },
    },
    rop3PlayClock: clock,
    rop3: { session: { game }, gameover: { unmount() {} }, credits: { status: () => ({ mounted: false }) } },
    rop3Mini: null,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    rop3WallNow: () => 1700000000000,
    canvas: { dataset: {} },
    notify: () => {},
    playtimePauseRoP3, playtimeAdvanceRoP3,
  });
  const code = `${slice('    function rop3PauseForTitleTimeline(g) {', '    function rop3PlaytimeSlice(dtMs) {')}\n${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n${slice('    function rop3ReturnToMainMenu(via) {', '    /** Walk new VM effects')}\n({ rop3PauseForTitleTimeline, rop3PlaytimeSlice, rop3ReturnToMainMenu });`;
  ctx.api = vm.runInContext(code, ctx);
  return ctx;
}

function setup(game) {
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  playtimePauseRoP3(clock, game, 1); // QuickSave_OnMsgOpen / GameMenu_OnMsgOpen bank
  return clock;
}

test('QuickSave_Render state 1 resumes on the first 3->2 render', () => {
  // Production order is rop3PlaytimeSlice THEN advanceSave (rop3Pump). Native
  // QuickSave_Render @0x5337c-@0x53398 does ProcessSave first, then resumes
  // on _iQuickSaveState == 1 in that same render. The real adapter owns the
  // OnMsgOpen pause and the 3->2->1 steps.
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  const ctx = makeContext({ clock, game });
  const mem = new Map();
  const adapter = createRoP3SavesAdapter({
    storage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    },
    content: () => null,
    publish: () => {},
    session: {
      isNoSave: () => false,
      pauseRoP3Timers(flag) { playtimePauseRoP3(clock, game, flag ? 1 : 0); },
      incSaveCnt() {},
      saveGameState: () => ({ game, profile: {}, item: { itemSlots: [] } }),
      saveProfileState: () => ({}),
      onMsgEvent() {},
    },
  });
  ctx.rop3Host.saves = adapter;
  adapter.requestQuickSave({ type: 'quicksavePrompt' }); // OnMsgOpen(1): pause, step 3, state 1
  assert.equal(clock.paused, 1);
  assert.equal(game.playTimeMs, 1000);
  assert.equal(adapter.saveStep, 3);
  assert.equal(adapter.status().quickSaveState, 1);
  ctx.api.rop3PlaytimeSlice(50); // slice sees step 3, but state 1 already resumes
  adapter.advanceSave(); // ProcessSave 3 -> 2, same render as the resume
  assert.equal(adapter.saveStep, 2);
  assert.equal(clock.paused, 0, 'state 1 calls EventMgr_Render on the first 3->2 render (@0x53390)');
  assert.equal(clock.runMs, 0, 'PlaytimePause(0) @0x4c258 restamps; the resume slice is not charged');
  ctx.api.rop3PlaytimeSlice(50);
  adapter.advanceSave();
  assert.equal(adapter.saveStep, 1);
  assert.equal(clock.runMs, 50);
  ctx.api.rop3PlaytimeSlice(5000);
  ctx.api.rop3PlaytimeSlice(1000);
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 7050, '1000 banked at open + 50 + 5000 + 1000 from the resume anchor');
});

test('returning to the title adds no pause, so the title dwell keeps counting', () => {
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const clock = setup(game);
  const ctx = makeContext({ clock, game });
  ctx.api.rop3PlaytimeSlice(0); // the resume render re-stamps without charging
  ctx.api.rop3PlaytimeSlice(7000); // notice dwell + ending tail
  ctx.api.rop3ReturnToMainMenu('lw5:op28');
  assert.equal(clock.paused, 0, 'loader5/MainMenu_initVal never touch frame+0x68');
  assert.equal(ctx.rop3GameStarted, false);
  ctx.api.rop3PlaytimeSlice(1000); // title dwell
  assert.equal(clock.runMs, 8000, 'the out-of-game running latch keeps accruing');
  ctx.api.rop3PauseForTitleTimeline(game); // TimeLine_OnMsgOpen @0x54fb4
  assert.equal(game.playTimeMs, 9000, 'TimeLine banks the whole running interval');
  assert.equal(clock.paused, 1);
});

test('a never-started title clock still takes the P3-P3L3-01 epoch fold', () => {
  const game = { playTimeMs: 0, swMissionBytes: new Array(3).fill(0) };
  const clock = createRoP3PlayClock(); // cold title: stamp 0, latch 0
  const ctx = makeContext({ clock, game, gameStarted: false });
  ctx.api.rop3PauseForTitleTimeline(game);
  assert.equal(game.playTimeMs, 1700000000000, 'unstamped +0x60 folds epoch time');
  assert.equal(clock.paused, 1);
});
