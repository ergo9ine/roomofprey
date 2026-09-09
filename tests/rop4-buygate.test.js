/** GAME-PACK 4 (RoP4) buy gate: the two `GetBuyItem` flags, their writers, and reach.
 *
 * Reversal (all `libroomofprey4.arm32`; write-up in
 * `.analysis/rop4/spec-play/buygate.md`):
 * - `GameData::GetBuyItem @0x91404` serves THREE 1-bit slots (id 0/1/2 ->
 *   gd+0x1845/0x1846/0x1847 via `GetBitSwitch @0x8fefc`).
 * - Cond-0 handler `@0x8bbc4` hardcodes the slot (`mov r1,#2`, bytes
 *   `02 10 a0 e3 @0x8bbe0`): operand 0 -> `@0x8bb00` false, ANY nonzero
 *   operand -> (gd+0x1847 == 1). All 6 corpus sites test the same bit.
 * - Writers of slot 2 (the script gate) are external-transaction only:
 *   `Network_SetBuyComp @0xb7e60` -> `SetSwitchBuyComp @0x917cc` ->
 *   `SetBuyItem @0x91388`; `Network_SuccessRedeem @0xb7a34`; restore from the
 *   separate cash file `FS_LoadCashData @0x8e6c4`. NO gameplay writer.
 *   Slot 1 IS gameplay-writable (`CheckCollectBonus @0x92d4c/@0x92de0`,
 *   `InsertBonusItemInInventory @0x916f8/@0x91758`) but no script byte reads it.
 * - Dispatch trap checked: `onCondition` table `@0x8ba90` has case 0 ->
 *   `@0x8bbc4` with the out-of-range DEFAULT in the SEPARATE addls+4 slot
 *   `@0x8ba8c` -> `@0x8bb00`. Case 0 is not the default.
 *
 * GREEN (all pass; nothing here sets a flag in any VM — the "set" column is a
 * labelled guard-aware probe over parsed arms, see the fixture note):
 * census + decodes + guard-aware reach + standing tallies.
 * DIVERGE (port today vs native, pinned green as behaviour documentation):
 * the port reads `buyItems[id-1]` per operand while the native tests slot 2
 * for every nonzero operand. Precise diff lives in buygate.md §9; NO red test
 * is executed here (a failing test would poison the parallel jobs' runs).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const gateFile = fileURLToPath(new URL('./fixtures/rop4-buygate/buygate.json', import.meta.url));
const graphFile = fileURLToPath(new URL('./fixtures/rop4-graph/reachability.json', import.meta.url));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-entry-edges/closure.json', import.meta.url));
const reach2File = fileURLToPath(new URL('./fixtures/rop4-reach2/reach2.json', import.meta.url));

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const gate = JSON.parse(fs.readFileSync(gateFile, 'utf8'));
const loadScenario = () => loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 720) {
  const session = new RoP4GameSession({
    maps: [synthMap(id)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.loadMap(id);
  return session;
}

const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

// ---- Section A: census — 6 cond-0 sites on exactly 2 chunks ----

test('rop4 buygate census: 6 cond-0 sites, domain {1,2}, scenes {0, 48} only', () => {
  assert.equal(gate.cond0Sites.length, 6);
  assert.ok(gate.cond0Sites.every((s) => !s.sys), 'no system-bank cond-0 site');
  assert.deepEqual(
    [...new Set(gate.cond0Sites.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 2],
  );
  assert.deepEqual(
    [...new Set(gate.cond0Sites.map((s) => `${s.map}/${s.chunk}`))].sort(),
    ['0/0', '48/0'],
  );
  assert.deepEqual(
    gate.cond0Sites.filter((s) => s.map === 0).map((s) => s.ops),
    [[2], [1]],
  );
});

// ---- Section B: scene-0 C0 full decode + arm attribution ----

test('rop4 buygate scene-0 C0 decodes to c0(2)->F1, c0(1)->F1, default F0', () => {
  const scenario = loadScenario();
  const s0 = scenario.byScene.get(0);
  const c0 = s0.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, 'ff03030301fe0201fe010100');
  const nodes = parseRoP4ConditionChunk(H(c0.hex), s0.functions.chunks.length, {});
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 3);
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  assert.deepEqual(nodes[0].branches.map(fmt), ['c0[2] F1', 'c0[1] F1', 'F0']);
  assert.deepEqual(gate.scene0.arms.map((a) => a.nodes), ['c0[2] F1', 'c0[1] F1', 'F0']);
});

test('rop4 buygate scene-0 F1 is op80[48], F0 is op80[163] (s16le)', () => {
  const scenario = loadScenario();
  const s0 = scenario.byScene.get(0);
  const hexOf = (fid) => s0.functions.chunks.find((c) => c.id === fid).hex;
  assert.equal(hexOf(1), '5a0100000000503000');
  assert.equal(hexOf(0), '5a010000000050a300');
  const ops = (fid) => decodeFunctionChunk(H(hexOf(fid)), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(ops(1), [[48, 0]]);
  assert.deepEqual(ops(0), [[163, 0]]);
  assert.deepEqual(gate.op80['0F1'], [[48, 0]]);
  assert.deepEqual(gate.op80['0F0'], [[163, 0]]);
});

// ---- Section C: scene-48 C0 — the only other script use ----

test('rop4 buygate scene-48 C0: empty arm0, four buy arms, F0 default to 163', () => {
  const scenario = loadScenario();
  const s48 = scenario.byScene.get(48);
  const c0 = s48.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, 'ff06000505050501f925fe0207f924fe0201f919fe0207f906fe010600');
  const nodes = parseRoP4ConditionChunk(H(c0.hex), s48.functions.chunks.length, {});
  assert.equal(nodes[0].branches.length, 6);
  const fmt = (ns) => ns.map((n) => (n.kind === 'cond'
    ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
  const arms = nodes[0].branches.map(fmt);
  assert.equal(arms[0], '', 'arm0 is the empty (delta-0) no-op');
  assert.equal(arms[5], 'F0', 'arm5 is the bare default');
  assert.ok(arms.slice(1, 5).every((a) => a.includes('c0[')), 'arms 1-4 all carry a buy test');
  assert.deepEqual(arms, gate.scene48.arms.map((a) => a.nodes));
});

test('rop4 buygate scene-48 buy arms transition nowhere live (F7/F6 UI-only, F1 bank 287)', () => {
  const scenario = loadScenario();
  const s48 = scenario.byScene.get(48);
  const op80s = (fid) => decodeFunctionChunk(
    H(s48.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(op80s(7), [], 'F7: select/UI setup, no transition');
  assert.deepEqual(op80s(6), [], 'F6: select/UI setup, no transition');
  assert.deepEqual(op80s(1), [[31, 1]], 'F1: op80 bank 287 = system asset 459');
  assert.deepEqual(gate.op80['48F1'], [[31, 1]]);
  const bank459 = loadScenario().bySystem.get(459);
  assert.ok(bank459, 'system asset 459 exists (3 funcs)');
  assert.equal(bank459.functions.chunks.length, 3);
});

// ---- Section D: the ending road exists as bytes but its first hop is undispatched ----

test('rop4 buygate road bytes: 48F4->46, 46F5->51, 51F6 holds op111[12]', () => {
  assert.deepEqual(gate.op80['48F4'], [[46, 0]]);
  const scenario = loadScenario();
  const f5 = scenario.byScene.get(46).functions.chunks.find((c) => c.id === 5);
  const f5ops = decodeFunctionChunk(H(f5.hex), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 80).map((i) => Array.from(i.operands));
  assert.deepEqual(f5ops, [[51, 0]]);
  const f6 = scenario.byScene.get(51).functions.chunks.find((c) => c.id === 6);
  const unlocks = decodeFunctionChunk(H(f6.hex), {}, ROP4_GEOMETRY)
    .filter((i) => i.opcode === 111).map((i) => Array.from(i.operands));
  assert.deepEqual(unlocks, [[12]]);
});

// ---- Section E: guard-aware reach — the probe (no flag set in any VM) ----

test('rop4 buygate probe: boot reaches {0,163}; buy probe adds only scene 48', () => {
  assert.deepEqual(gate.probe.base.scenes, [0, 163]);
  assert.deepEqual(gate.probe.base.banks, []);
  assert.deepEqual(gate.probe.buySet.scenes, [0, 48, 163]);
  assert.deepEqual(gate.probe.buySet.banks, []);
  assert.deepEqual(gate.probe.buySetEndOpen.scenes, [0, 48, 163]);
  assert.deepEqual(gate.probe.buySetEndOpen.banks, [459]);
});

test('rop4 buygate probe reaches zero endings in every variant', () => {
  assert.deepEqual(gate.endingScenes, [], 'no ending scene is statically reachable at all');
  const graph = JSON.parse(fs.readFileSync(graphFile, 'utf8'));
  assert.deepEqual(graph.combined, [0, 48, 163]);
  for (const variant of [gate.probe.base, gate.probe.buySet, gate.probe.buySetEndOpen]) {
    for (const s of variant.scenes) {
      assert.ok(!graph.endingScenesReachable.includes(s), `scene ${s} is not an ending scene`);
    }
  }
});

// ---- Section F: standing tallies do not move ----

test('rop4 buygate tallies: closure 60/95/14, static fixpoint 134/95/29', () => {
  const closure = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  assert.equal(closure.sceneCount, 60);
  assert.equal(closure.bankCount, 95);
  assert.equal(closure.endingHitCount, 14);
  const reach2 = JSON.parse(fs.readFileSync(reach2File, 'utf8'));
  assert.equal(reach2.restated.scenes.length, 134);
  assert.equal(reach2.restated.bankCount, 95);
  assert.equal(reach2.restated.endingsHitCount, 29);
  assert.equal(reach2.restated.newlyReachedEndingsCount, 15);
});

// ---- Section G: cond 0 now matches the native (the divergence is fixed) ----

test('rop4 buygate: cond 0 operand n tests bit n-1 of gd+0x1847 (GetBuyItem(2, op-1) @0x8bbec)', () => {
  const session = freshSession(721);
  // Shipped state: cleared flags -> every operand false.
  assert.equal(cond(session, 0, [0]), false);
  assert.equal(cond(session, 0, [1]), false);
  assert.equal(cond(session, 0, [2]), false);
  // The native passes r1 = 2 (@0x8bbe0, `02 10 a0 e3`) as GetBuyItem's BANK id and
  // r2 = operand-1 (`sub r2,r2,#1 @0x8bbdc`, live) as the bit index into
  // `GetBitSwitch(gd+0x1847, idx) @0x9144c/@0x8fefc`: operand 1 reads bit 0
  // (buyItems[0]) and operand 2 reads bit 1 (buyItems[1]). A previous revision
  // of this test pinned "every nonzero operand reads slot 2" on the belief that
  // the `sub` was dead; the real onCondition under unicorn (rop4-vm-cpu.py
  // condfuzz, buy byte 0/1/2/3 x operands 0..3) disagrees.
  session.game.buyItems = [1, 0];
  assert.equal(cond(session, 0, [1]), true, 'operand 1 reads bit 0');
  assert.equal(cond(session, 0, [2]), false, 'bit 1 clear -> operand 2 false');
  session.game.buyItems = [0, 1];
  assert.equal(cond(session, 0, [1]), false, 'bit 0 clear -> operand 1 false');
  assert.equal(cond(session, 0, [2]), true, 'operand 2 reads bit 1');
  // Scene-0's C0 arms therefore test two different purchase bits (F1 / F1 / F0).
});
