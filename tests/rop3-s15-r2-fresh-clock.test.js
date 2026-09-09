/** S15-R2-04 — the fresh-run K write must not pause the play clock.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - GameData_loadDataType modes 0/3 @0x4e980-@0x4e9b0: PlaytimeInit
 *     @0x4e98c clears only the 64-bit _lPlayTime bank (@0x4f7b4), then
 *     saveKGameData @0x4e9a8 runs directly. No PlaytimePause: frame+0x68 stays
 *     0 and the loader's PlaytimeStart @0x4fd30 later only writes the stamp.
 *  These tests run the real host seam source: the foldPlaytimeForSave /
 *  resetRun methods extracted from app.js, the real saves adapter
 *  writeFreshRun and the real rop3PlaytimeSlice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import {
  createRoP3PlayClock, playtimeStartRoP3, playtimeAdvanceRoP3, playtimePauseRoP3,
  foldPlaytimeForSaveRoP3, decodeRunSave, defaultProfileSave, RUN_SAVE_BYTES,
} from '../src/game/rop3/saves3.js';

const APP = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

function memStorage() {
  const data = {};
  return {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

/** The production host foldPlaytimeForSave() method source. */
function hostFold(clock, game, canvas) {
  const match = APP.match(/foldPlaytimeForSave\(\) \{[\s\S]*?\n {6}\},/);
  assert.ok(match, 'foldPlaytimeForSave definition found in src/app.js');
  const factory = new Function(
    'playtimePauseRoP3', 'foldPlaytimeForSaveRoP3', 'rop3PlayClock', 'rop3', 'canvas',
    `return ({${match[0]}}).foldPlaytimeForSave;`,
  );
  return factory(playtimePauseRoP3, foldPlaytimeForSaveRoP3, clock, { session: { game } }, canvas);
}

/** The real rop3PlaytimeSlice source. */
function playtimeSlice(ctx) {
  const code = `${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n({ rop3PlaytimeSlice });`;
  return vm.runInContext(code, ctx).rop3PlaytimeSlice;
}

function playContext(clock, game) {
  return vm.createContext({
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: { saves: { quickSavePopup: null, status: () => ({ quickSaveState: 0 }), saveStep: 0 } },
    rop3PlayClock: clock,
    rop3: { session: { game } },
    canvas: { dataset: {} },
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
  });
}

function freshAdapter(clock, game, canvas) {
  const session = {
    saveGameState: () => ({
      game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) },
      profile: {
        ...defaultProfileSave(),
        selectSwitchBytes: new Array(0x47).fill(0),
        keywordSwitchBytes: new Array(0x35).fill(0),
        showCharBytes: [0, 0, 0, 0],
        miniMapBytes: new Array(6).fill(0),
        padC9: 0,
      },
      item: { itemSlots: [] },
    }),
    foldPlaytimeForSave: hostFold(clock, game, canvas),
  };
  return createRoP3SavesAdapter({ storage: memStorage(), session, publish: () => {} });
}

test('a fresh K write keeps the play latch at 0, so the first active interval counts', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const canvas = { dataset: {} };
  const adapter = freshAdapter(clock, game, canvas);
  assert.equal(adapter.writeFreshRun({ withKg: true }), true);
  assert.equal(clock.paused, 0, 'loadDataType mode 0 never pauses (frame+0x68 stays 0)');
  // LoadFrame lw3 -> GameFrame_PlaytimeStart @0x4fd30.
  playtimeStartRoP3(clock);
  const stepSlice = playtimeSlice(playContext(clock, game));
  stepSlice(52);   // first active render interval
  stepSlice(1000); // 1000 ms of play
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 1052, '52 ms + 1000 ms is banked, not 1000');
});

test('the mode-0 reset keeps the pause latch instead of forcing it to 0', () => {
  const clock = createRoP3PlayClock();
  clock.paused = 1;
  const ctx = vm.createContext({
    rop3MissionPopDrain: () => {},
    rop3: { session: { resetRoP3Run: () => {}, profile: {} }, exportProfile: () => ({}) },
    rop3PlayClock: clock,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    canvas: { dataset: {} },
    rop3Host: { saves: { saveProfile: () => {} } },
  });
  const code = `({ ${slice('      resetRun: ({ wipeMeta } = {}) => {', '      dgReinit: () => {')} })`;
  const run = vm.runInContext(code, ctx).resetRun;
  run({ wipeMeta: false });
  assert.equal(clock.paused, 1, 'PlaytimeInit @0x4f79c clears the bank, not +0x68');
  assert.equal(clock.runMs, 0, 'the 64-bit bank is cleared');
});
