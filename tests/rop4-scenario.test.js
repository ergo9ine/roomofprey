/** GAME-PACK 4 (RoP4) scenario + 3-bank framing parity.
 *
 * Proves the pack-scoped RoP4 layer WITHOUT touching games 1/2/3:
 *  - the `[w0][w1][w2][map:4][cond][func][text]` framing (banks at offset 7,
 *    `Interpreter::open @0xa0e04` reading data[0..2], `Scripts::init @0xa04f4`
 *    + `Strings::init @0xa03e8`) holds on ALL 172 Band-B scenes and all 139
 *    Band-C system banks — every bank in the fixture carries exactEof with
 *    consumedBytes === byteLength;
 *  - the 121-opcode walk reaches exact EOF on 5320/5320 function chunks and
 *    the signed-ff cond walk on 3894/3894 condition chunks (native parity
 *    baseline `tests/fixtures/rop4-funcwidths/funcwidths.json`);
 *  - the scenario join maps 172 scenes (assetID = 172+scene) and 139 system
 *    banks (344..482; df436 degenerate-empty and df483 image-container are
 *    NOT banks and must stay out).
 * Reads only owned fixtures under `tests/fixtures/rop4-scenario/` and
 * `tests/fixtures/rop4-funcwidths/`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  loadRoP4Scenario,
  walkBankFunctions,
  walkBankConditions,
  sceneAssetName,
  systemAssetName,
  backgroundAssetName,
  SCENE_ASSET_BASE_ROP4,
} from '../src/game/rop4/scenario.js';
import { decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

test('rop4 scenario: joins 172 scenes + 139 system banks through B/C asset ids', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  assert.equal(scenario.sceneCount, 172);
  assert.equal(scenario.systemBankCount, 139);
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
  assert.equal(scenario.firstSceneId, 0);
  const first = scenario.byScene.get(0);
  assert.equal(first.assetId, SCENE_ASSET_BASE_ROP4);
  assert.deepEqual(first.header.widths, [1, 1, 1]);
  // Every bank framed exact-EOF at build time; the join re-asserts it.
  for (const [id, sc] of scenario.byScene) {
    assert.equal(sc.assetId, 172 + id, `scene ${id} asset id`);
    assert.equal(sc.exactEof, true, `scene ${id} exact EOF`);
    assert.equal(sc.consumedBytes, sc.byteLength, `scene ${id} fully consumed`);
    assert.ok(Array.isArray(sc.functions?.chunks), `scene ${id} has function chunks`);
    assert.ok(Array.isArray(sc.conditions?.chunks), `scene ${id} has condition chunks`);
    assert.ok(Array.isArray(sc.strings?.entries), `scene ${id} has text entries`);
  }
  // Width census (native per-bank u8/u16 length declarations): the only three
  // width triples in the shipped content.
  const census = new Map();
  for (const sc of scenario.byScene.values()) {
    const key = sc.header.widths.join(',');
    census.set(key, (census.get(key) ?? 0) + 1);
  }
  assert.deepEqual([...census.entries()].sort(), [['1,1,0', 4], ['1,1,1', 129], ['1,2,1', 39]]);
  // Map-record byte3 = A-band map file id (Objects::LoadObject data).
  const mapFiles = [...scenario.byScene.values()].map((sc) => sc.header.mapFile);
  assert.equal(Math.min(...mapFiles), 0);
  assert.equal(Math.max(...mapFiles), 163);
});

test('rop4 scenario: the 121-opcode walk reaches exact EOF on 5320/5320 chunks', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const walk = walkBankFunctions(record);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push(f);
  }
  assert.equal(total, 5320, 'corpus function chunk count (3920 B + 1400 C)');
  assert.equal(exact, 5320, 'full-corpus exact-EOF walk, no per-chunk exemptions');
  assert.equal(failures.length, 0, 'no walk failures remain');
});

test('rop4 scenario: the signed-ff cond walk reaches exact EOF on 3894/3894 chunks', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let total = 0;
  let exact = 0;
  const failures = [];
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const walk = walkBankConditions(record);
    total += walk.total;
    exact += walk.exact;
    for (const f of walk.failures) failures.push(f);
  }
  assert.equal(total, 3894, 'corpus condition chunk count (2867 B + 1027 C)');
  assert.equal(exact, 3894, 'full-corpus exact-EOF cond walk');
  assert.equal(failures.length, 0, 'no cond walk failures remain');
});

test('rop4 scenario: text banks are NUL-inclusive (16,701 strings)', () => {
  const scenario = loadRoP4Scenario(loadFixture());
  let strings = 0;
  for (const record of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    strings += record.strings.entries.length;
    for (const entry of record.strings.entries) {
      assert.ok(entry.byteLength >= 1, 'text wire length covers the NUL');
      assert.equal(typeof entry.text, 'string');
    }
  }
  assert.equal(strings, 16701, 'B+C text chunk census');
});

test('rop4 scenario: asset-name helpers and unknown opcode halt', () => {
  assert.equal(sceneAssetName(0), 'df172_0');
  assert.equal(sceneAssetName(171), 'df343_0');
  assert.equal(systemAssetName(344), 'df344_0');
  assert.equal(backgroundAssetName(0), 'df484_0');
  // Shared-decoder contract since pack-1 audit J3 (`f976a3d`): an unknown
  // opcode decodes through the dispatcher's DEFAULT arm as a width-0
  // instruction (`opcode <= functionOpcodeMax ? widths[opcode] : 0`,
  // src/game/script.js `decodeFunctionChunk`) — it is the VM that fails
  // closed at interpretation. RoP4: bytes 0x79..0xfe are the native onFunction DEFAULT arm
  // (@0x8b000, a one-frame yield); byte 0xff is doScript's string-message arm (@0xa01b4) and stays a halt
  // that names the opcode.
  const ins = decodeRoP4Function('ff', { mapId: 0, chunkId: 0 });
  assert.equal(ins.length, 1);
  assert.equal(ins[0].opcode, 255);
  assert.equal(ins[0].offset, 0);
  const session = new RoP4GameSession({
    maps: [{
      id: 999, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: 'ff' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  assert.throws(() => session.loadMap(999), /unsupported function opcode 255/);
});

test('rop4 scenario: malformed join fails loud, never silently boots another bank', () => {
  const json = loadFixture();
  assert.throws(() => loadRoP4Scenario({ format: 'nope' }), /unexpected scenario\.json/);
  const badCount = structuredClone(json);
  badCount.sceneCount = 171;
  assert.throws(() => loadRoP4Scenario(badCount), /count mismatch/);
  const badLink = structuredClone(json);
  badLink.scenes[0].assetId = 999;
  assert.throws(() => loadRoP4Scenario(badLink), /non-B-band asset/);
  const badEof = structuredClone(json);
  badEof.scenes[0].exactEof = false;
  assert.throws(() => loadRoP4Scenario(badEof), /not an exact-EOF bank/);
  const smuggled = structuredClone(json);
  smuggled.systemBanks.push({
    id: 483, assetId: 483, header: { widths: [1, 1, 1] },
    conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] }, byteLength: 1, consumedBytes: 1, exactEof: true,
  });
  assert.throws(() => loadRoP4Scenario(smuggled), /count mismatch|outside band C/);
});
