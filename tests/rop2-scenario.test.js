/** GAME-PACK 2 (RoP2) scenario + 78-opcode geometry parity.
 *
 * Proves the pack-scoped RoP2 layer WITHOUT touching game 1:
 *  - the 78-opcode width table walks RoP2's OWN function corpus to exact EOF
 *    on the ONE global table: 2595/2595, SCR_M_90 func#53 included ([vm-parity]
 *    op33 is always `mov r2,#4` @0x3ae48 — the old per-chunk 1-byte op33
 *    exemption mis-decoded that chunk and is gone), through the native
 *    doInterpreteScript byte model (`decodeRoP2FunctionBytes`);
 *  - the scenario join maps the 47 `mf` room cores and 156 `ms` scene banks,
 *    wiring each scene to its `header.scene` room.
 * Reads the staged served pack when present, else the analysed corpus; skips
 * when neither is available (same convention as tests/corpus.test.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario, walkSceneFunctions, backgroundName, objectImageName, spriteName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import {
  CONDITION_WIDTHS_ROP2,
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_WIDTHS_ROP2,
  ROP2_GEOMETRY,
  FUNCTION_WIDTH_VARIANTS_ROP2,
} from '../src/game/rop2/opcode.js';
import { normalizeGeometry, ScriptDecodeError } from '../src/game/script.js';

const primary = fileURLToPath(new URL('../public/assets2/maps.json', import.meta.url));
const fallback = fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', import.meta.url));
const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));

function loadCorpus() {
  if (!corpusFile) return null;
  return JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
}

test('rop2 opcode geometry: 78-opcode function table + reindexed condition widths', () => {
  assert.equal(FUNCTION_OPCODE_MAX_ROP2, 77);
  assert.equal(FUNCTION_WIDTHS_ROP2.length, 78);
  assert.ok(FUNCTION_WIDTHS_ROP2.every((w) => Number.isInteger(w) && w >= 0));
  assert.equal(CONDITION_WIDTHS_ROP2.length, 16);
  const g = normalizeGeometry(ROP2_GEOMETRY);
  assert.equal(g.functionOpcodeMax, 77);
  assert.equal(g.conditionCodeMax, 15);
});

test('rop2 scenario: joins the 47 rooms and 156 scenes through header.scene', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  assert.equal(scenario.byRoom.size, 47);
  assert.equal(scenario.byScene.size, 156);
  assert.equal(scenario.firstSceneId, 0);
  // First room: mf/FILE_M_00, the restaurant.
  const first = scenario.byScene.get(0);
  assert.equal(first.roomId, 0);
  assert.equal(first.sceneId, 0);
  assert.equal(first.header.scene, 0);
  assert.equal(first.name, '오래된식당');
  assert.ok(Number.isInteger(first.imageId));
  // Every scene links an existing room and carries its own script banks.
  for (const [id, sc] of scenario.byScene) {
    assert.ok(scenario.byRoom.has(sc.roomId), `scene ${id} room ${sc.roomId} exists`);
    assert.ok(Array.isArray(sc.functions?.chunks), `scene ${id} has function chunks`);
    assert.ok(Array.isArray(sc.conditions?.chunks), `scene ${id} has condition chunks`);
  }
});

test('rop2 scenario: the 78-opcode walk reaches exact EOF on 2595/2595 chunks on the ONE table (no exemption)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(json);
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const id of scenario.byScene.keys()) {
    const walk = walkSceneFunctions(scenario, id);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push({ sceneId: id, ...f });
  }
  assert.equal(total, 2595, 'corpus function chunk count');
  // [vm-parity] The old "opcode-135 death at byte 75" of SCR_M_90 func#53 was
  // the width-3 op55 mis-alignment; with op55 = 2 the GLOBAL table walks it
  // to exact EOF (op33[3,14,1,0] @34, op43[4,134] @41, op15[19] @118, op24
  // @120) — the per-chunk op33 exemption is empty now.
  assert.deepEqual(FUNCTION_WIDTH_VARIANTS_ROP2, {}, 'no per-chunk width exemption (native has none)');
  assert.equal(exact, 2595, 'full-corpus exact-EOF walk on the one global table');
  assert.equal(failures.length, 0, 'no walk failures remain');
  // The native byte model never fails on an out-of-table opcode (they are the
  // zero-width default arm), so "exact" must also mean: every corpus opcode
  // is a real 0..77 case — no default-arm byte and no `ff` marker anywhere.
  let outOfTable = 0;
  for (const sc of scenario.byScene.values()) {
    for (const c of sc.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: sc.sceneId, chunkId: c.id })) {
        if (ins.opcode > FUNCTION_OPCODE_MAX_ROP2) outOfTable += 1;
      }
    }
  }
  assert.equal(outOfTable, 0, 'every corpus opcode is one of the 78 native cases');
  const c53 = scenario.byScene.get(90).functions.chunks.find((c) => c.id === 53);
  const ins53 = decodeRoP2Function(c53.hex, { mapId: 90, chunkId: 53 });
  const at = (off) => ins53.find((i) => i.offset === off);
  assert.deepEqual([at(34).opcode, [...at(34).operands]], [33, [3, 14, 1, 0]], '90:53 op33 reads its 4 native bytes');
  assert.deepEqual([at(41).opcode, [...at(41).operands]], [43, [4, 134]], '90:53 keeps dialogue 134');
  assert.equal(ins53.some((i) => i.opcode === 14 || i.opcode === 6 || i.opcode === 1), false,
    '90:53 invents no op14/op6/op1 from operand bytes');
});

test('rop2 scenario: record-name helpers and the native out-of-table opcode byte model', () => {
  assert.equal(backgroundName(3), 'mt/IMG_M_03');
  assert.equal(objectImageName(11), 'ino/IMG_NO_11');
  assert.equal(spriteName(0), 'sno/SPR_NO_00');
  // [vm-parity] EventMgr_onFunctions @0x3e9e4 `cmp r0,#0x4d; addls pc` sends
  // every opcode above 77 to the default arm @0x3e9ec (`b #0x3eb4c`), which
  // reads NO operand: op135 decodes as a zero-width instruction and the next
  // byte is the next opcode (the VM executes the arm; it is never skipped
  // silently and never a decode stop).
  const unknown = decodeRoP2Function('870a05', { mapId: 1, chunkId: 1 });
  assert.deepEqual(unknown.map((i) => [i.opcode, [...i.operands]]), [[135, []], [10, [5]]]);
  // doInterpreteScript @0x3f15c-0x3f18c: 0xff reads TWO more bytes — one
  // 3-byte `ff xx yy` instruction whatever follows.
  const marker = decodeRoP2Function('ff01000a02', { mapId: 1, chunkId: 1 });
  assert.deepEqual(marker.map((i) => [i.opcode, [...i.operands]]), [[0xff, [1, 0]], [10, [2]]]);
  // Truncation still fails closed (the port never over-reads).
  assert.throws(() => decodeRoP2Function('ff01', { mapId: 1, chunkId: 1 }), (e) => e instanceof ScriptDecodeError);
  assert.throws(() => decodeRoP2Function('0a', { mapId: 1, chunkId: 1 }), (e) => e instanceof ScriptDecodeError);
});

test('rop2 scenario: malformed join fails loud, never silently boots another room', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const bad = structuredClone(json);
  bad.scenes[0].header.scene = 999;
  assert.throws(() => loadRoP2Scenario(bad), /unknown room/);
  assert.throws(() => loadRoP2Scenario({ format: 'nope' }), /unexpected maps.json/);
});
