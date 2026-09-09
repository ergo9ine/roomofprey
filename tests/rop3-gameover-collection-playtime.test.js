/** Game-over collection saving playtime banking verification (S17-V01).
 *
 * Native binary: `.analysis/rop3/native/guest3.arm32`
 *  - QuickSave_OnMsgOpen @0x530cc: calls GameFrame_PlaytimePause(1) at
 *    0x53134-0x53138 once when opening, banking elapsed time into _lPlayTime.
 *  - EventMgr_Render @0x4bfe4: 0x4c008-0x4c014 resumes a paused play clock on
 *    the following collection render.
 *  - GameData_saveKGameData @0x4e714: 0x4e85c-0x4e878 reads _lPlayTime, clamps
 *    it through GameFrame_PlaytimeForRank, stores the clamped value back and
 *    writes kg_h+0xb9. It does NOT pause or bank the live clock again at the write.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import {
  createRoP3PlayClock, playtimePauseRoP3, playtimeAdvanceRoP3, foldPlaytimeForSaveRoP3,
} from '../src/game/rop3/saves3.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

test('S17-V01: flushCollectionSave requests foldPlaytimeForSave with pause: false', () => {
  let foldOpts = null;
  const session = {
    foldPlaytimeForSave: (opts) => { foldOpts = opts; },
    saveGameState: () => ({ game: {}, profile: {} }),
  };

  const adapter = createRoP3SavesAdapter({
    session,
    storage: fakeStorage(),
  });

  adapter.flushCollectionSave({});
  assert.deepEqual(
    foldOpts,
    { pause: false },
    'flushCollectionSave must request foldPlaytimeForSave with pause: false (GameData_saveKGameData @0x4e714 does not bank live clock)',
  );
});

test('S17-V01: collection autosave preserves opening bank without re-banking modal dwell', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 64000, rankTimeMs: 0 };

  // 1. QuickSave_OnMsgOpen @0x53138 banks playtime when modal opens
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 64000);

  // 2. EventMgr_Render @0x4c008 / host slice resumes clock during modal
  playtimePauseRoP3(clock, game, 0);
  playtimeAdvanceRoP3(clock, 100);

  // 3. Collection save write with pause: false avoids re-banking the 100ms
  const foldOpts = { pause: false };
  if (foldOpts?.pause !== false) {
    playtimePauseRoP3(clock, game, 1);
  }
  foldPlaytimeForSaveRoP3(game);

  assert.equal(
    game.playTimeMs,
    64000,
    'native GameData_saveKGameData @0x4e85c-0x4e878 saves the banked 64000ms, not 64100ms',
  );
});

test('S17-V01: host foldPlaytimeForSave preserves zero-parameter signature while accepting options', () => {
  const appSrc = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const match = appSrc.match(/foldPlaytimeForSave\(\) \{[\s\S]*?\n {6}\},/);
  assert.ok(match, 'foldPlaytimeForSave definition found in src/app.js');

  let paused = 0;
  let folded = 0;
  const playtimePauseRoP3 = () => { paused += 1; };
  const foldPlaytimeForSaveRoP3 = () => { folded += 1; };
  const rop3PlayClock = {};
  const rop3 = { session: { game: {} } };
  const canvas = { dataset: {} };

  // Evaluate the extracted method in a factory context
  const factory = new Function(
    'playtimePauseRoP3', 'foldPlaytimeForSaveRoP3', 'rop3PlayClock', 'rop3', 'canvas',
    `return { ${match[0]} };`,
  );
  const host = factory(playtimePauseRoP3, foldPlaytimeForSaveRoP3, rop3PlayClock, rop3, canvas);

  assert.equal(host.foldPlaytimeForSave.length, 0, 'seam must declare zero formal parameters');

  // 1. With { pause: false }, playtimePauseRoP3 is skipped:
  host.foldPlaytimeForSave({ pause: false });
  assert.equal(paused, 0, 'host foldPlaytimeForSave({ pause: false }) does not pause/re-bank clock');
  assert.equal(folded, 1, 'host foldPlaytimeForSave({ pause: false }) folds game playtime');

  // 2. With no args, playtimePauseRoP3 is invoked:
  host.foldPlaytimeForSave();
  assert.equal(paused, 1, 'host foldPlaytimeForSave() pauses/banks clock by default');
  assert.equal(folded, 2, 'host foldPlaytimeForSave() folds game playtime');
});
