/** Pack-4 native parity (host level, `[rop4-parity-saves]`): NEW GAME on a device whose slots are all empty.
 *
 *  `NewLoad::onReleasedComponent @0xb9f7c-@0xb9fb0` probes `FS_isExistDGData` for the three slots; when NONE
 *  exists the K record and the Common record are re-initialised IN MEMORY (`FS_InitKGameData @0xb9fa8`,
 *  `FS_InitCommonDGameData @0xb9fb0`) — the files stay until the next Common write — then
 *  `FS_LoadDataType(0) @0x8fcf4` runs: `FS_InitDGameData` (which latches one of the event switches
 *  0x320 / 0x321 / 0x322 through `UM_Rand(0,2) @0x8fbac`), then `FS_LoadKGameData(slot) @0x8fd3c` (the
 *  slot's play time + all-clear byte CARRY over a new game), `StartPlayTime`.
 *  The real `startRoP4` host runs in-process (tests/helpers/rop4-host-stub.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle } from './helpers/rop4-host-stub.js';
import { ROP4_PROFILE_FORMAT, ROP4_KGAME_FORMAT } from '../src/game/rop4/save4.js';
import { encodeCommon4 } from '../src/game/rop4/common4.js';

const endings = new Array(11).fill(0);
endings[0] = 0x41; // endings 0 and 3 unlocked
const common = encodeCommon4({
  endings, mission: [3, 0, 0, 0], keyword: Array.from({ length: 0x33 }, (_, i) => (i + 1) & 0xff), profile: [], charMirror: [],
  miniMap: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], compPercent: 12, counters: [4, 5, 6],
});
const profile = {
  format: ROP4_PROFILE_FORMAT, version: 1, options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
  endings: common.slice(1, 12), common,
};
const kgame = { format: ROP4_KGAME_FORMAT, savedAtMs: 1, record: { playTimeMs: 7323000, allClear192E: 1 } };

const env = await bootHost({
  seed: {
    'roomofprey4.profile': JSON.stringify(profile),
    'roomofprey4.save.kgame0': JSON.stringify(kgame), // slot 1 of the picker = native slot 0
  },
});

test('New Game with no slot file: Common is re-initialised in memory only, K + the new-game random latch run', async () => {
  const before = env.store.get('roomofprey4.profile');
  await env.enterGame({ mode: 'new', slot: 1 });
  const s = env.boot().session;
  // the resident record was loaded at boot, then NewLoad's no-slot rule zeroed it in MEMORY
  assert.deepEqual(s.profile.endings, new Array(11).fill(0), 'FS_InitCommonDGameData: the ending bank reads zero');
  assert.deepEqual(s.game.missionBytes4, [0, 0, 0, 0]);
  assert.deepEqual(s.game.miniMapBytes4, new Array(10).fill(0));
  assert.deepEqual(s.game.counterBytes4, [0, 0, 0]);
  // The Common FILE keeps every lane: NewLoad's no-slot rule re-initialises the MEMORY only. The one byte that differs is the completion
  // percent GameStart::Init already rewrote on the way in (SetCompPercent @0x99fb0 -> FS_SaveCommonDGameData @0x9a138, before NewLoad
  // ran): recomputed from the seeded lanes (41), not the seeded 12.
  const afterDoc = JSON.parse(env.store.get('roomofprey4.profile'));
  const beforeDoc = JSON.parse(before);
  assert.equal(afterDoc.common[0], 41, 'GameStart::SetCompPercent rewrote the completion percent');
  assert.deepEqual({ ...afterDoc, common: afterDoc.common.slice(1) }, { ...beforeDoc, common: beforeDoc.common.slice(1) },
    'every other byte of the Common FILE is untouched (it is only overwritten by the next save)');
  // FS_LoadKGameData(slot 0): play time + all-clear byte carry over the new game
  assert.equal(s.game.kgame4.allClear192E, 1);
  assert.ok(s.game.kgame4.playTimeMs >= 7323000, 'the carried play time keeps counting (StartPlayTime follows the load)');
  // FS_InitDGameData's UM_Rand(0,2): exactly one of event switches 800 / 801 / 802
  const bits = [0x320, 0x321, 0x322].map((id) => ((s.game.eventBytes[id >> 3] ?? 0) >> (id & 7)) & 1);
  assert.equal(bits.reduce((a, b) => a + b, 0), 1, `one random variant latched (${bits.join('')})`);
  assert.equal(s.hostQuickSave4, true);
  await settle(10);
});

test('the collection screens still read the stored Common file (MenuFrame::SelectMenu reloads it, @0xac130)', async () => {
  // rop4EndingBank is storage-backed: the zeroed MEMORY lanes above do not hide the file's endings.
  const doc = JSON.parse(env.store.get('roomofprey4.profile'));
  assert.equal(doc.common.length, 106);
  assert.equal(doc.endings[0], 0x41);
});
