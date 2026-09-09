/** Pack-4 native-parity pins - the device seams of the front-end frames (src/ui/rop4/device.js): the GameData readers over the Common
 *  lanes against the shipped routines under Unicorn (tools/rop-audit/rop4-ui-device-cpu.py -> tests/fixtures/rop4-parity-ui/device-vectors.json),
 *  and the FileSystem facade over the port's persistence layer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import {
  createRoP4Device, slotHeaderBytes, kRecordBytes, ROP4_KEYWORD_COUNT, ROP4_MISSION_COUNT,
} from '../src/ui/rop4/device.js';
import { encodeCommon4, emptyCommonLanes4 } from '../src/game/rop4/common4.js';
import { saveRoP4Profile, loadRoP4Profile, saveRoP4Slot, rop4SlotKey } from '../src/game/rop4/save4.js';

const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'device-vectors.json'), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

function memStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, keys: () => [...m.keys()] };
}
const enc = (s) => Uint8Array.from(Buffer.from(s, 'utf8'));
const mk = (storage = memStore()) => ({ storage, dev: createRoP4Device({ storage, content, encode: enc }) });

test('the GameData readers reproduce the native routines over random Common lanes', () => {
  assert.equal(V.cases.length, 24);
  for (const [n, c] of V.cases.entries()) {
    const { dev } = mk();
    for (const [k, v] of Object.entries(c.lanes)) dev.lanes[k] = [...v];
    const g = dev.game;
    assert.equal(g.countEnableKeywordType(3), c.kwAll, `case ${n} kwAll`);
    assert.equal(g.countEnableMissionLevel(3), c.mlAll, `case ${n} mlAll`);
    assert.equal(g.countOpenKeywordType(3), c.open, `case ${n} open`);
    assert.equal(g.countEnableChar(true), c.chars, `case ${n} chars`);
    assert.deepEqual(Array.from({ length: 40 }, (_, k) => g.getSwitchEnd(k)), c.swEnd, `case ${n} endings`);
    assert.deepEqual(Array.from({ length: 200 }, (_, k) => g.getSwitchKeyword(k)), c.swKw, `case ${n} keywords`);
    assert.deepEqual(Array.from({ length: 24 }, (_, k) => g.getMissionSwitch(k)), c.mSw, `case ${n} missions`);
  }
  assert.equal(ROP4_KEYWORD_COUNT, V.cases[0].kwAll);
  assert.equal(ROP4_MISSION_COUNT, V.cases[0].mlAll);
});

test('Common record: completion percent persists, delete-data removes it, the option row survives', () => {
  const { storage, dev } = mk();
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], endings: new Array(11).fill(0) });
  assert.equal(dev.fs.isExistCGData(), false);
  dev.game.setSwitchKeyword(0x2d, 1);
  dev.game.storeCompletion(37);
  assert.equal(dev.fs.isExistCGData(), true);
  const p = loadRoP4Profile(storage);
  assert.equal(p.common[0], 37);
  assert.deepEqual(p.options, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1]);
  const { dev: dev2 } = mk(storage);
  dev2.fs.loadCommonDGameData();
  assert.equal(dev2.game.getSwitchKeyword(0x2d), 1);
  dev2.fs.removeCommonDGameData();
  assert.equal(dev2.fs.isExistCGData(), false);
  assert.equal(dev2.game.getSwitchKeyword(0x2d), 0);
  assert.deepEqual(loadRoP4Profile(storage).options, [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1]);
});

test('slot header / K record bytes follow the DGame layout (FS_SaveDGameData @0x8eb30, UM_ByteToInt64 @0xd279c)', () => {
  const h = slotHeaderBytes({ room: 0x1234, hero: 5, level: 3 });
  assert.equal(h.length, 0x46);
  assert.deepEqual([h[0], h[1], h[2], h[0xb]], [0x34, 0x12, 5, 3]);
  const k = kRecordBytes({ playTimeMs: 3 * 3600000 + 25 * 60000 + 7321, allClear: 1 });
  let ms = 0n;
  for (let i = 7; i >= 0; i -= 1) ms = (ms << 8n) | BigInt(k[i]);
  assert.equal(ms, 12307321n);
  assert.equal(k[8], 1);
});

test('names come from the staged catalogs', () => {
  const { dev } = mk();
  assert.equal(Buffer.from(dev.csv.charName(0)).toString('utf8'), content.chars[0].name);
  assert.equal(Buffer.from(dev.csv.roomName(0)).toString('utf8'), content.rooms[0].name);
  assert.equal(dev.csv.roomName(9999).length, 0);
});

test('encodeCommon4 of fresh lanes is 106 zero bytes', () => {
  assert.deepEqual(encodeCommon4(emptyCommonLanes4()), new Array(0x6a).fill(0));
  assert.ok(rop4SlotKey(0) && saveRoP4Slot);
});
