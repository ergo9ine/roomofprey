/** Pack-4 native parity (boot level, `[rop4-parity-saves]`): what the Cash default and the collection bonus do to a run.
 *
 *  Scene 0's gate reads cond-0 operand 1 = bit 0 of gd+0x1847, which `FS_LoadCashData @0x8e7d0` sets on every fresh
 *  device (tests/rop4-parity-bonus.test.js). Scene 48's own arms then decide between the default hop to 163 and the
 *  part-select box ("어디서부터 시작합니까?" 1부 / 2부 / 3부): ending 6 (a cleared run) reaches the box.
 *  `NewLoad::NL_UseSlot` follows with `GameData::InsertBonusItemInInventory @0x91618` (items 174..177); each
 *  granted flag is stamped (and the Cash record saved, `FS_SaveDataType(1)`) the first time the item goes in.
 *  The device-level counterpart (storage, the real startRoP4) is tests/rop4-parity-saves-host-bonus.test.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { loadRoP4Cash, ROP4_CASH_FORMAT } from '../src/game/rop4/save4.js';
import { set2Bit4 } from '../src/game/rop4/common4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });
const memStore = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const chain = (s) => s.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId);

test('boot installs the Cash default (written back) and the funnel visits scene 48 before 163', async () => {
  const store = memStore();
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  assert.deepEqual(boot.session.cashBytes4(), [0, 0, 1]);
  assert.deepEqual(loadRoP4Cash(store), [0, 0, 1], 'FS_SaveCashData @0x8e7d8 wrote it back');
  assert.equal(JSON.parse(store.m.get('roomofprey4.save.cash')).format, ROP4_CASH_FORMAT);
  const run = await boot.drainOpening();
  assert.deepEqual(chain(boot.session).slice(0, 3), [0, 48, 163]);
  assert.equal(run.mapId, 163);
});

test('a stored Cash record wins over the default (FS_LoadCashData reads the file)', async () => {
  const store = memStore();
  store.setItem('roomofprey4.save.cash', JSON.stringify({ format: ROP4_CASH_FORMAT, savedAtMs: 1, record: [3, 1, 0] }));
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  assert.deepEqual(boot.session.cashBytes4(), [3, 1, 0]);
  await boot.drainOpening();
  assert.deepEqual(chain(boot.session).slice(0, 2), [0, 163], 'no cond-0 bit: scene 0 default arm straight to 163');
});

test('a cleared profile (ending 6) parks on the part-select box at scene 48', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStore() });
  set2Bit4(boot.session.profile.endings, 6, 1); // GetSwitchEnd(6) > 0 = cond 5 operand 6
  const run = await boot.drainOpening({ holdDialogue: true, holdSelect: true });
  assert.deepEqual(chain(boot.session).slice(0, 2), [0, 48]);
  assert.equal(run.mapId, 48);
  assert.equal(run.wait, 'select', '"어디서부터 시작합니까?" 1부 / 2부 / 3부');
});

test('insertBonusItemInInventory: item 174 for mission 20, once, and the granted flag is saved with the Cash record', async () => {
  const store = memStore();
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: store });
  boot.session.game.missionBytes4[2] |= 0x10; // mission 20
  const saves = boot.insertBonusItemInInventory(store);
  assert.equal(saves, 1);
  assert.deepEqual(boot.session.game.itemSlots, [0xae]);
  assert.deepEqual(loadRoP4Cash(store), [0, 1, 1], 'granted flag 0 + the default');
  assert.equal(boot.insertBonusItemInInventory(store), 0, 'the bag holds it: nothing more to do');
  assert.deepEqual(boot.session.game.itemSlots, [0xae]);
});

test('checkCollectBonus (title char menu): a complete ending collection awards mission 22', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStore() });
  boot.session.inGame4 = false;
  for (let id = 0; id < 40; id += 1) set2Bit4(boot.session.profile.endings, id, 1);
  const out = boot.checkCollectBonus();
  assert.equal(out.bits & 0x20, 0x20);
  assert.equal((boot.session.game.missionBytes4[2] >> 6) & 1, 1, 'mission 22 bit');
  assert.deepEqual(out.popups, [], 'title side: no in-game collect popup');
  assert.equal(boot.checkCollectBonus().bits, 0, 'awarded once');
});

test('part select (scene 48): op22 is EventMgr::SetEpBuyPop — a free / bought part runs its event (RunEpBuyEvent @0x88f1c), an unbought one only opens the retired purchase popup', async () => {
  const run = async (pick, cash) => {
    const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: null });
    set2Bit4(boot.session.profile.endings, 6, 1);
    await boot.drainOpening({ holdDialogue: true, holdSelect: true });
    const s = boot.session;
    assert.equal(s.wait, 'select');
    if (cash) s.installCash4(cash); // a Cash file saying "not bought", read after the funnel
    s.respondSelect(pick);
    let t = 0;
    for (let i = 0; i < 40; i += 1) {
      t += 25;
      boot.tick(t);
      boot.runToIdle({ holdDialogue: true, holdSelect: true });
      if (s.mapId !== 48) break;
    }
    boot.syncSceneFromVm();
    return { map: s.mapId, ep: s.effects.find((e) => e.via === 'CameraWork22')?.epBuy };
  };
  // part 1 (SetEpBuyPop(0, 3, 6)): event 3 = the F3 start chunk -> op80 163
  const p0 = await run(0);
  assert.deepEqual(p0.ep, { part: 0, event: 3, bought: true });
  assert.equal(p0.map, 163);
  // part 2 (SetEpBuyPop(1, 4, 6)): bought through the Cash default bit 0 -> event 4 -> F4 -> op80 46
  const p1 = await run(1);
  assert.deepEqual(p1.ep, { part: 1, event: 4, bought: true });
  assert.equal(p1.map, 46);
  // the same part with the bit cleared (a device whose Cash file says "not bought"): the purchase popup, no dispatch
  const p1b = await run(1, [0, 0, 0]);
  assert.deepEqual(p1b.ep, { part: 1, event: 4, bought: false });
  assert.equal(p1b.map, 48, 'the retired store popup never dispatches the part event');
});
