/** Pack-4 native parity (host level, `[rop4-parity-saves]`): the Cash default and the collection bonus on NEW GAME.
 *
 *  `FS_LoadDataType(0) @0x8fcf4` runs `FS_LoadCashData @0x8fd4c`; on a device with no cash file it installs the
 *  default `SetBuyItem(2, 0, 1) @0x8e7d0` and writes it back (`FS_SaveCashData @0x8e7d8`) — Unicorn:
 *  tests/rop4-parity-bonus.test.js (fresh `FS_LoadDataType(0)` -> gd+0x1845..47 = 0, 0, 1). Bit 0 of gd+0x1847 is
 *  cond-0 operand 1, so scene 0's gate takes F1 -> scene 48 on EVERY run; scene 48's own arms then pick between
 *  the default hop to 163 (fresh profile) and the part-select box (a cleared profile: ending 6 reaches it).
 *  `NewLoad::NL_UseSlot` follows with `GameData::InsertBonusItemInInventory @0x91618` (items 174..177).
 *  The real `startRoP4` host runs in-process (tests/helpers/rop4-host-stub.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle } from './helpers/rop4-host-stub.js';
import { ROP4_PROFILE_FORMAT } from '../src/game/rop4/save4.js';
import { encodeCommon4 } from '../src/game/rop4/common4.js';

const profileWith = ({ endings = new Array(11).fill(0), mission = [0, 0, 0, 0] } = {}) => {
  const common = encodeCommon4({
    endings, mission, keyword: [], profile: [], charMirror: [], miniMap: [], compPercent: 0, counters: [0, 0, 0],
  });
  return JSON.stringify({
    format: ROP4_PROFILE_FORMAT, version: 1, options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1],
    endings: common.slice(1, 12), common,
  });
};

test('a fresh device installs the Cash default, writes it back, and the funnel runs scene 0 -> 48 -> 163', async () => {
  const env = await bootHost({ seed: {} });
  await env.enterGame({ mode: 'new', slot: 1 });
  const s = env.boot().session;
  assert.deepEqual(s.cashBytes4(), [0, 0, 1], 'bit 0 of gd+0x1847');
  assert.deepEqual(JSON.parse(env.store.get('roomofprey4.save.cash')).record, [0, 0, 1], 'FS_SaveCashData wrote the default back');
  const chain = s.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId);
  assert.deepEqual(chain.slice(0, 3), [0, 48, 163]);
  assert.equal(s.mapId, 163, 'a fresh profile takes scene 48 default arm on to 163');
  assert.deepEqual(s.game.itemSlots, [], 'no collection complete: no bonus item');
  await settle(10);
});

