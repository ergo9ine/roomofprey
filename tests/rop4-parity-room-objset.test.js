/** The object script writers against the ARM code (tools/rop-audit/rop4-room-cpu.py objset):
 *  Objects::SetEvtObjectSetShow @0xbc82c / SetEvtObjectSetMotion @0xbca88 / SetEvtDoorState
 *  @0xbc078 / SetEvtDoorExist @0xbbf8c. After every call the GameData lane bytes that changed and
 *  the live colAni / ncolAni records must match `applyObjShow4` / `applyObjMotion4` /
 *  `applyDoorBit4` (src/game/rop4/objstate4.js) over the decoded map tables.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { extendRoP4State, ROP4_OBJ_LANE_DEFAULT_ON } from '../src/game/rop4/state4.js';
import {
  buildObjectTables4, createObjects4, applyObjShow4, applyObjMotion4, applyDoorBit4, objectBitsFor4,
} from '../src/game/rop4/objstate4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-room', 'objset-vectors.json'), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
const mapByFile = new Map(mapsJson.maps.map((e) => [Number(/^df(\d+)_0$/.exec(e.name)[1]), e.map]));

const LANE_LEN = { 0x38d: 450, 0xc59: 225, 0x10c0: 113, 0x1131: 900, 0x14b6: 225, 0x1598: 225, 0x550: 1800, 0xd3b: 900 };

function lanes(game) {
  const img = {};
  for (const [base, n] of Object.entries(LANE_LEN)) {
    // InitGameData @0x93810: the ncol / par / zone show and door exist lanes start 0xff
    img[base] = new Uint8Array(n).fill(ROP4_OBJ_LANE_DEFAULT_ON.has(Number(base)) ? 0xff : 0);
  }
  for (const [key, v] of game.objSwitch4) {
    const [b, bit] = key.split(':');
    const m = 1 << (bit & 7);
    img[Number(b)][bit >> 3] = v ? img[Number(b)][bit >> 3] | m : img[Number(b)][bit >> 3] & ~m;
  }
  for (const [key, v] of game.objMotion4) {
    const [b, idx] = key.split(':');
    const i = Number(idx);
    const old = img[Number(b)][i >> 1];
    img[Number(b)][i >> 1] = (i & 1) === 0 ? (old & 0x0f) | ((v & 0xf) << 4) : (old & 0xf0) | (v & 0xf);
  }
  return img;
}

const recFields = (hex, i) => {
  const b = Buffer.from(hex.slice(i * 56, i * 56 + 56), 'hex');
  return { show: b[0xa], action: b[0x16], dir: b[0x17], stop: b[0x18], frame: b[0x19] };
};

test('rop4 parity room objset: SetEvt* writers touch the same GameData bits and live records', () => {
  let ops = 0; let writes = 0;
  for (const c of V.cases) {
    if (c.error) continue;
    const decoded = mapByFile.get(c.mapFile);
    const tables = buildObjectTables4(decoded);
    assert.deepEqual([...tables.counts], c.counts);
    assert.deepEqual([...tables.colAni.map((r) => r.evtIdx)], c.evts.col, `scene ${c.scene} colAni evt ids`);
    assert.deepEqual([...tables.zoneEvts], c.evts.zone, `scene ${c.scene} zone evt ids`);
    assert.deepEqual([...tables.doorEvts], c.evts.door, `scene ${c.scene} door evt ids`);
    const game = {};
    extendRoP4State(game);
    const rt = createObjects4({ colAni: tables.colAni, ncolAni: tables.ncolAni, counts: tables.counts, bits: objectBitsFor4(game, c.mapFile) });
    let prev = lanes(game);
    c.ops.forEach((o, oi) => {
      const [name, ...a] = o.op;
      const where = `scene ${c.scene} op ${oi} ${JSON.stringify(o.op)}`;
      if (name === 'show' && a[0] === 4) applyDoorBit4(game, tables, c.mapFile, 0x14b6, a[1], a[2] === 1 ? 1 : 0); // door path @0xbc990
      else if (name === 'show') applyObjShow4(game, tables, rt, c.mapFile, a[0], a[1], a[2] === 1 ? 1 : 0);
      else if (name === 'motion') applyObjMotion4(game, tables, rt, c.mapFile, a[0], a[1], a[2], a[3]);
      else if (name === 'doorState') applyDoorBit4(game, tables, c.mapFile, 0x14b6, a[0], a[1]);
      else applyDoorBit4(game, tables, c.mapFile, 0x1598, a[0], a[1]);
      const cur = lanes(game);
      const diff = [];
      for (const base of Object.keys(cur)) {
        for (let i = 0; i < cur[base].length; i += 1) if (cur[base][i] !== prev[base][i]) diff.push([Number(base), i, cur[base][i]]);
      }
      prev = cur;
      assert.deepEqual(diff, o.diff, `${where}: GameData lane diff`);
      rt.col.forEach((r, i) => {
        const n = recFields(o.col, i);
        assert.deepEqual({ show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff }, n, `${where} col[${i}]`);
      });
      rt.ncol.forEach((r, i) => {
        const n = recFields(o.ncol, i);
        assert.deepEqual({ show: r.show, action: r.action & 0xff, dir: r.dir & 0xff, stop: r.stop & 0xff, frame: r.frame & 0xff }, n, `${where} ncol[${i}]`);
      });
      ops += 1;
      if (diff.length) writes += 1;
    });
  }
  assert.ok(ops > 500 && writes > 100, `${ops} ops, ${writes} with lane writes`);
});
