/** Pack-4 collection seams (src/ui/rop4/collect-device.js) against the shipped GameData / FileSystem routines:
 *   - FS_SaveDataType(6) @0x8f068: FS_SaveCostumeData @0x8e0c0, then FS_SaveCommonDGameData @0x8e26c iff cGVar[0xa] == 0
 *     (Unicorn: inGame=0 -> [SaveCostumeData, SaveCommonDGameData]; inGame=1 -> [SaveCostumeData]);
 *   - GameData::SetMissionSwitch @0x92a48 / SetMiniMapSwitch @0x92dfc / SetSwitchEnd @0x92f7c queue GameFrame::SetCollectPopup(4, id) @0x95d6c
 *     when cGVar[0xa] != 0 (missions 6, 19, 22 reached through the notebook frames);
 *   - CharMenu::CM_PopupState @0x4fe48 reads Item::HaveItem @0xa3d00 of the bag FS_LoadDGameData(slot, 1) @0x8d90c loaded;
 *   - GameData::CheckCollectBonus @0x92d38-0x92de0 stamps SetBuyItem(1, 0 / 1, 1) @0x91388 into the live Cash bytes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { createRoP4Boot } from '../src/game/rop4/boot.js';
import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { set2Bit4, getBit4, decodeCommon4, ROP4_MINIMAP_GATING } from '../src/game/rop4/common4.js';
import { saveRoP4Slot, loadRoP4Cash } from '../src/game/rop4/save4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
const memStorage = () => {
  const mem = new Map();
  return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
};

async function setup() {
  const storage = memStorage();
  const device = createRoP4Device({ storage, content, encode: (s) => Uint8Array.from(Buffer.from(s, 'latin1')) });
  const boot = await createRoP4Boot({ fetchJson, storage });
  const svc = createCollectServices({ device, content, resident: () => boot, storage: () => storage });
  const host = { cGVar: { f0a: 0 }, request() {} };
  svc.attach(host);
  return { storage, boot, svc, host, s: boot.session };
}
const storedCommon = (storage) => JSON.parse(storage.getItem('roomofprey4.profile')).common;

test('FS_SaveDataType(6): the menu also saves the Common record, a game does not', async () => {
  const { svc, storage, s } = await setup();
  svc.game.setMissionSwitch(6, 1);
  assert.equal(getBit4(s.game.missionBytes4, 6), 1);
  svc.fs.saveDataType(6);
  assert.equal(getBit4(decodeCommon4(storedCommon(storage)).mission, 6), 1, 'mission 6 persisted in the Common record');
  const c2 = await setup();
  c2.host.cGVar.f0a = 1;
  c2.svc.fs.saveDataType(6);
  assert.equal(c2.storage.getItem('roomofprey4.profile'), null, 'in a game only FS_SaveCostumeData runs');
});

test('in a game the notebook frames queue the mission-clear cards (missions 6, 19, 22)', async () => {
  const { svc, host, s } = await setup();
  // menu: no card
  svc.game.setMissionSwitch(6, 1);
  assert.deepEqual(s.collectPopups4 ?? [], []);
  host.cGVar.f0a = 1;
  svc.game.setMissionSwitch(7, 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 7 }]);
  s.collectPopups4.length = 0;
  for (const r of ROP4_MINIMAP_GATING.slice(0, -1)) svc.game.setMiniMapSwitch(r, 1);
  assert.deepEqual(s.collectPopups4, [], 'not every gating room yet');
  svc.game.setMiniMapSwitch(ROP4_MINIMAP_GATING.at(-1), 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 19 }]);
  s.collectPopups4.length = 0;
  for (let id = 0; id < 39; id += 1) svc.game.setSwitchEnd(id, 1);
  s.collectPopups4.length = 0;
  svc.game.setSwitchEnd(39, 1);
  assert.deepEqual(s.collectPopups4, [{ kind: 4, id: 22 }]);
});

test('CharMenu bonus text: haveItem reads the bag FS_LoadDGameData(slot, 1) loaded', async () => {
  const { svc, storage, s } = await setup();
  assert.equal(svc.game.haveItem(0xae), false);
  s.game.itemSlots = [0xae];
  assert.ok(saveRoP4Slot(storage, s, { slot: 0 }));
  s.game.itemSlots = [];
  assert.equal(svc.game.haveItem(0xae), false, 'the resident bag is empty before the slot loads');
  svc.fs.loadDGameData(0, true);
  assert.equal(svc.game.haveItem(0xae), true);
  assert.equal(svc.game.haveItem(0xaf), false);
});

test('CheckCollectBonus stamps the Cash buy flags the next FS_SaveDataType(1) writes', async () => {
  const { svc, storage, s } = await setup();
  for (let i = 0; i < 0x50; i += 1) set2Bit4(s.game.profileBytes4, i, 1);
  for (let i = 0; i < 200; i += 1) set2Bit4(s.game.keywordBytes4, i, 1);
  const bits = svc.game.checkCollectBonus() & 0xff;
  assert.equal(bits & 0xc0, 0xc0);
  assert.equal(s.game.buyBonus4 & 3, 3, 'SetBuyItem(1, 0 / 1, 1)');
  assert.equal(getBit4(s.game.missionBytes4, 0x14), 1);
  assert.deepEqual(s.collectPopups4 ?? [], [], 'the menu queues no card');
  svc.fs.saveDataType(1);
  assert.equal(loadRoP4Cash(storage)[1] & 3, 3);
});

test('catalog helpers filter the Keyword list type (row byte +1, GetKeywordType @0x904c0), not the owning character (byte +0)', async () => {
  const { keywordsByTab, enabledKeywordIds } = await import('../src/resources/rop4/catalogs4.js');
  const groups = keywordsByTab(content);
  assert.deepEqual([...groups.keys()].sort(), [0, 1, 2], 'the list types are 0..2');
  assert.equal([...groups.values()].reduce((n, g) => n + g.length, 0), content.keywords.length);
  for (const t of [0, 1, 2]) assert.deepEqual(enabledKeywordIds(content, t), content.keywords.filter((k) => k.flagA === t).map((k) => k.id));
  assert.equal(enabledKeywordIds(content, 3).length, content.keywords.length, 'type 3 = every row (GetCountAllKeywordType @0x905c4)');
  assert.ok(new Set(content.keywords.map((k) => k.tab)).has(4), 'byte +0 holds character ids, not list types');
});
