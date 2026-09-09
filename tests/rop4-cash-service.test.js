/** Cash satellite persistence and the title-side GameData facade (FS_SaveCashData / FS_LoadCashData). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createRoP4Device } from '../src/ui/rop4/device.js';
import { createCollectServices } from '../src/ui/rop4/collect-device.js';
import { loadRoP4Cash, loadRoP4CashHave, rop4CashKey, saveRoP4Cash, ROP4_CASH_FORMAT } from '../src/game/rop4/save4.js';

const content = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));
const encode = (text) => Uint8Array.from(Buffer.from(text, 'utf8'));
const memoryStorage = () => {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  };
};
const device = (storage, residentGame = () => null) => createRoP4Device({ storage, content, encode, residentGame });

test('Cash load installs and persists only the original fresh-device default', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  assert.equal(dev.fs.isExistCashData(), false);
  assert.equal(dev.fs.loadCashData(), true);
  assert.equal(dev.fs.isExistCashData(), true);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1]);
  assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0));
  assert.equal(dev.game.getBuyItem(0, 1), 0);
  assert.equal(dev.game.getBuyItem(2, 0), 1);
  assert.equal(dev.game.getBuyItem(2, 1), 0);
  assert.equal(dev.game.getBuyItem(7, 0), -1);
});

test('a corrupt Cash buy record never restores costume unlocks from its otherwise valid have lane', () => {
  const storage = memoryStorage();
  storage.setItem(rop4CashKey(), JSON.stringify({ format: ROP4_CASH_FORMAT, record: [999, 0, 1], have: new Array(35).fill(255) }));
  const dev = device(storage);
  assert.deepEqual(dev.cashHave, new Array(35).fill(0));
  dev.fs.loadCashData();
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1]);
  assert.deepEqual(loadRoP4CashHave(storage), new Array(35).fill(0));
});

test('the Cash setter follows native lane/index gates and writes only at the save boundary', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  dev.fs.loadCashData();
  dev.game.setBuyItem(0, 1, 1);
  dev.game.setBuyItem(0, 2, 1);
  dev.game.setBuyItem(1, 2, 1);
  dev.game.setBuyItem(2, 1, 1);
  dev.game.setBuyItem(0, 3, 1);
  dev.game.setBuyItem(2, 2, 1);
  dev.game.setBuyItem(7, 0, 1);
  assert.deepEqual(loadRoP4Cash(storage), [0, 0, 1], 'SetBuyItem changes memory; FS_SaveDataType persists');
  assert.equal(dev.fs.saveDataType(1), true);
  assert.deepEqual(loadRoP4Cash(storage), [6, 4, 3]);
  const reloaded = device(storage);
  assert.deepEqual([0, 1, 2].map((type) => reloaded.game.getBuyItem(type, type === 2 ? 1 : 2)), [1, 1, 1]);
});

test('C22 reads title resident GameData and follows a replacement playing session', () => {
  const storage = memoryStorage();
  let resident = { buyFlagCash4: 6, buyBonus4: 3, buyItems: [1, 1], costumeHave4: new Array(35).fill(0) };
  const dev = device(storage, () => resident);
  assert.equal(dev.game.getBuyItem(0, 1), 1);
  assert.equal(dev.game.getBuyItem(0, 2), 1);
  dev.game.setBuyItem(1, 2, 1);
  assert.equal(resident.buyBonus4, 7);
  resident.costumeHave4[17] = 0xc3;
  assert.equal(dev.fs.saveCashData(), true);
  resident = { buyFlagCash4: 0, buyBonus4: 0, buyItems: [0, 0], costumeHave4: new Array(35).fill(0) };
  assert.equal(dev.game.getBuyItem(0, 1), 0);
  assert.equal(dev.fs.loadCashData(), false);
  assert.equal(resident.buyFlagCash4, 6);
  assert.equal(resident.buyBonus4, 7);
  assert.deepEqual(resident.buyItems, [1, 1]);
  assert.equal(resident.costumeHave4[17], 0xc3);
});

test('cold-title collection purchases share the device Cash/costume bank and survive reload', () => {
  const storage = memoryStorage();
  const dev = device(storage);
  const svc = createCollectServices({ device: dev, content, storage: () => storage });
  svc.fs.loadCashData();
  svc.game.setBuyItem(0, 2, 1);
  svc.game.setHaveCostume(2, 3, 4, 1);
  assert.equal(svc.fs.saveDataType(2), true);
  assert.equal(loadRoP4Cash(storage)[0], 4);
  assert.deepEqual(loadRoP4CashHave(storage), dev.cashHave);
  const reloaded = createCollectServices({ device: device(storage), content, storage: () => storage });
  assert.equal(reloaded.game.getBuyItem(0, 2), 1);
  for (let part = 0; part < 5; part += 1) assert.equal(reloaded.game.getHaveCostume(2, 3, part), 1);
  assert.equal(reloaded.game.getHaveCostume(2, 2, 4), 0, 'another costume stays unpurchased');
});

test('native delete-data operations keep the independent Cash satellite intact', () => {
  const storage = memoryStorage();
  const have = new Array(35).fill(0);
  have[7] = 0x81;
  saveRoP4Cash(storage, [6, 3, 3], { have });
  const dev = device(storage);
  dev.fs.removeAllDFile();
  dev.fs.removeAllKFile();
  dev.fs.removeCommonDGameData();
  assert.deepEqual(loadRoP4Cash(storage), [6, 3, 3]);
  assert.deepEqual(loadRoP4CashHave(storage), have);
});
