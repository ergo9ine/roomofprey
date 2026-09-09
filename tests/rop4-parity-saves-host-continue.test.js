/** Pack-4 native parity (host level, `[rop4-parity-saves]`): CONTINUE.
 *
 *  `FS_LoadDataType(1) @0x8fcf4`: InitializeUseGD, `FS_LoadDGameData(slot)` (the per-slot record), then
 *  `FS_LoadKGameData(slot) @0x8fdac`, Item, and `FS_LoadCommonDGameData @0x8fdc0` — the GLOBAL Common
 *  record is applied AFTER the per-slot record, so it wins for every Common lane (endings, keyword /
 *  profile / char-mirror banks, missions, minimap, counters) — then `StartPlayTime @0x8fddc`.
 *  The real `startRoP4` host runs in-process (tests/helpers/rop4-host-stub.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { bootHost, ROOT, settle } from './helpers/rop4-host-stub.js';
import {
  ROP4_PROFILE_FORMAT, saveRoP4Slot, saveRoP4KGame,
} from '../src/game/rop4/save4.js';
import { encodeCommon4 } from '../src/game/rop4/common4.js';
import { createRoP4Boot } from '../src/game/rop4/boot.js';

// ---- seed: a real slot-0 checkpoint whose per-slot copies of the banks DISAGREE with the Common file
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const seedStore = new Map();
const seedStorage = {
  getItem: (k) => (seedStore.has(k) ? seedStore.get(k) : null),
  setItem: (k, v) => { seedStore.set(k, String(v)); },
  removeItem: (k) => { seedStore.delete(k); },
};
const seedBoot = await createRoP4Boot({ fetchJson, canvas: null, storage: seedStorage });
await seedBoot.drainOpening({});
const sess = seedBoot.session;
sess.game.keywordBytes4 = new Array(0x33).fill(0xaa); // the slot's stale copy
sess.game.charMirrorBytes4 = [9, 9, 9];
sess.game.kgame4 = { playTimeMs: 1000, allClear192E: 0 };
sess.profile.endings[0] = 0x01;
saveRoP4Slot(seedStorage, sess, { slot: 0 });
saveRoP4KGame(seedStorage, { playTimeMs: 9000000, allClear192E: 1 }, { slot: 0 }); // the K FILE is newer
const endings = new Array(11).fill(0);
endings[2] = 0x55;
const common = encodeCommon4({
  endings, mission: [0x21, 0, 0, 0], keyword: Array.from({ length: 0x33 }, (_, i) => (i * 3) & 0xff), profile: [0xf0],
  charMirror: [1, 2, 3], miniMap: new Array(10).fill(0xff), compPercent: 50, counters: [7, 8, 9],
});
seedStore.set('roomofprey4.profile', JSON.stringify({
  format: ROP4_PROFILE_FORMAT, version: 1, options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], endings: common.slice(1, 12), common,
}));

const env = await bootHost({ seed: Object.fromEntries(seedStore) });

test('Continue: DGame, then K, then the global Common record on top (it wins every Common lane)', async () => {
  await env.enterGame({ mode: 'load', slot: 1 });
  const s = env.boot().session;
  assert.deepEqual(s.game.keywordBytes4, Array.from({ length: 0x33 }, (_, i) => (i * 3) & 0xff), 'keyword bank = Common, not the slot copy');
  assert.deepEqual(s.game.charMirrorBytes4, [1, 2, 3]);
  assert.deepEqual(s.profile.endings, endings, 'the ending bank is the Common record (no merge with the slot copy)');
  assert.deepEqual(s.game.missionBytes4, [0x21, 0, 0, 0]);
  assert.deepEqual(s.game.miniMapBytes4, new Array(10).fill(0xff));
  assert.deepEqual(s.game.counterBytes4, [7, 8, 9]);
  // gd+0x192a is NOT the seeded 50: GameStart::Init (@0x9aa24) loads the stored Common record and runs SetCompPercent @0x99fb0, which
  // recomputes the completion percent from the seeded lanes (keyword / mission / character / ending counts = 52) and rewrites the
  // Common record (@0x9a138); Continue then loads that record, so the stored byte and the live cell agree.
  assert.equal(s.game.compPercent4, 52);
  assert.equal(JSON.parse(env.store.get('roomofprey4.profile')).common[0], 52, 'the Common file carries the recomputed percent');
  // K: the slot's own file (newer than the checkpoint-embedded lane)
  assert.ok(s.game.kgame4.playTimeMs >= 9000000, 'K file play time');
  assert.equal(s.game.kgame4.allClear192E, 1);
  assert.equal(env.canvas.dataset.rop4SaveLoadedSlot, '0');
  await settle(10);
});
