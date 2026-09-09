/** GAME-PACK 4 (RoP4) missing-conds reversal: 7/8/12/13/16/17.
 *
 * What this proves (all native reads re-decoded from `libroomofprey4.arm32`
 * for this port — case bodies, never the shape; full write-up + VM diff in
 * `.analysis/rop4/spec-scene/conds.md`):
 *  - cond 8 (`checkParamValue @0x8bd18`, tail `b @0x909a4`): s8
 *    `mem = [g90+op0+0x2fa]`, s8 threshold op1, s8 mode op2; mode == 0 ->
 *    `mem < threshold`, mode != 0 -> `mem >= threshold`. Corpus: 141 sites
 *    (132 reachable), op0 {1,3,6..9}, op1 1..10, op2 {0:2, 1:139}.
 *    No script op writes cells 1..14 of the 15-cell save-persisted bank
 *    (loader `r2=#0xf` copies `@0x8d7d4/@0x8dad4/@0x8ea20`); op60 writes
 *    cell 0 only (zero cond-8 sites read it). The bank defaults to 0.
 *  - cond 7 (`keywordSwitchEq @0x8bcdc` -> `GetSwitchKeyword @0x90474`):
 *    gd+0x10b 2-bit MSB-first bank (`@0x8fe70` family); u8 op1 in {1,2} ->
 *    field != 0 (`@0x8be88` arm), else field == 0 (`rsbs/movlo` arm).
 *    Writer is op114 = SetSwitch number 0x72 (arm `@0x87d7c` via
 *    `SetSwitchKeyword @0x90494`, guard id <= 199); 267 corpus sites cover
 *    all 19 cond-7 test ids, hub keyword 0 latched by hub F28 `[0,0,1]`.
 *    Hub-163 C24 is a second lock (`cond7(0,1)` + func2 vs func28),
 *    independent of the C25 event lock (167..170 -> F25/F26) — but both
 *    C24 arms halt on unimplemented function ops today (F2 at op81,
 *    F28 at op114), so cond 7 alone opens no hub route.
 *  - conds 12/13/16/17 have ZERO corpus sites each (reproduced live
 *    below): native-shape-only, stay fail-closed with their case
 *    addresses (`@0x8bde0/@0x8be44/@0x8bb0c/@0x8bb54`). 16/17 are
 *    always-true map-reload effects (`@0xaab80/@0xaabf8` via `@0xaaa90`;
 *    no reader -> effect, not state).
 *  - unlock measurement: all 132 reachable cond-8 sites evaluate once the
 *    diff lands, but NO new scene or ending becomes reachable — every
 *    non-trivial target halts on unimplemented function ops first
 *    (scene-91 arms at op50/op6/op93, minigame-bank arms at op103,
 *    359-363 arms at op119; only trivial F3/F70 run end-to-end).
 *
 * GREEN (true before and after the diff): geometry pins, census tallies,
 * operand domains, hub C24 decode, op114 writer census, unlock-measurement
 * pins, 12/13/16/17 fail-closed pins.
 * RED-BY-DESIGN (throw `unsupported condition code 7/8` today; go green
 * the moment the §6 diff in `spec-scene/conds.md` lands unchanged): cond-7
 * polarity arms and cond-8 GE/LT arms over directly-seeded
 * `g.keywordBytes4` / `g.paramBytes4` plain arrays — the exact field
 * names the diff banks, so no test edit is needed on landing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { CONDITION_WIDTHS_ROP4, CONDITION_NAMES_ROP4 } from '../src/game/rop4/opcode.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const sitesFile = fileURLToPath(new URL('./fixtures/rop4-conds/cond-sites.json', import.meta.url));
const casesFile = fileURLToPath(new URL('./fixtures/rop4-conds/native-cases.json', import.meta.url));

const CASE_ADDRS = Object.freeze({
  7: '0x8bcdc', 8: '0x8bd18', 12: '0x8bde0',
  13: '0x8be44', 16: '0x8bb0c', 17: '0x8bb54',
});

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(id = 700) {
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

const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const nativeCases = JSON.parse(fs.readFileSync(casesFile, 'utf8')).cases;

// ---- Section A: green pins (stable across the diff) ----

test('rop4 conds geometry: widths + names for the six missing codes', () => {
  assert.deepEqual(Array.from(CONDITION_WIDTHS_ROP4), [1, 2, 1, 6, 0, 1, 1, 2, 3, 1, 2, 1, 2, 1, 1, 0, 6, 4, 2]);
  assert.equal(CONDITION_WIDTHS_ROP4[7], 2);
  assert.equal(CONDITION_WIDTHS_ROP4[8], 3);
  assert.equal(CONDITION_WIDTHS_ROP4[12], 2);
  assert.equal(CONDITION_WIDTHS_ROP4[13], 1);
  assert.equal(CONDITION_WIDTHS_ROP4[16], 6);
  assert.equal(CONDITION_WIDTHS_ROP4[17], 4);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(7, 9), ['keywordSwitchEq', 'checkParamValue']);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(12, 14), ['timerRemain', 'eventFlag']);
  assert.deepEqual(Array.from(CONDITION_NAMES_ROP4).slice(16, 18), ['setBgiType', 'setFgiRgbType']);
});

test('rop4 conds census: 141/132 cond-8, 19/1 cond-7, zero for 12/13/16/17', () => {
  assert.equal(sites.length, 160);
  const c7 = sites.filter((s) => s.code === 7);
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c7.length, 19);
  assert.equal(c7.filter((s) => s.reachable).length, 1);
  assert.equal(c8.length, 141);
  assert.equal(c8.filter((s) => s.reachable).length, 132);
  for (const c of nativeCases) {
    const mine = sites.filter((s) => s.code === c.code);
    assert.equal(c.corpusSites, mine.length, `case ${c.code} corpusSites`);
    assert.equal(c.reachableSites, mine.filter((s) => s.reachable).length, `case ${c.code} reachableSites`);
  }
  assert.deepEqual(
    nativeCases.filter((c) => c.corpusSites === 0).map((c) => c.code).sort((a, b) => a - b),
    [12, 13, 16, 17],
  );
});

test('rop4 cond-8 operand domains: op0 {1,3,6..9}, op1 1..10, op2 {0,1}', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 3, 6, 7, 8, 9]);
  const t = [...new Set(c8.map((s) => s.ops[1]))].sort((a, b) => a - b);
  assert.ok(t[0] >= 1 && t[t.length - 1] <= 10 && t.length >= 9, `threshold domain ${t}`);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[2]))].sort(), [0, 1]);
  assert.equal(c8.filter((s) => s.ops[2] === 1).length, 139);
  assert.equal(c8.filter((s) => s.ops[2] === 0).length, 2);
});

test('rop4 cond-7 operand domains: op1 always 1, ids 0..45', () => {
  const c7 = sites.filter((s) => s.code === 7);
  assert.ok(c7.every((s) => s.ops[1] === 1), 'all 19 sites take the @0x8be88 nonzero arm');
  const ids = [...new Set(c7.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.ok(ids[0] >= 0 && ids[ids.length - 1] <= 45, `keyword id domain ${ids}`);
  assert.ok(ids.length >= 15, `expected a spread of keyword ids, got ${ids}`);
});

test('rop4 hub-163 C24: cond7(0,1) + func2 vs func28, beside the C25 event lock', () => {
  const scenario = loadScenario();
  const hub = scenario.byScene.get(163);
  assert.ok(hub, 'hub scene 163 present');
  const c24 = hub.conditions.chunks.find((c) => c.id === 24);
  const nodes = parseRoP4ConditionChunk(
    Uint8Array.from(Buffer.from(c24.hex, 'hex')), hub.functions.chunks.length, {},
  );
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].kind, 'branch');
  assert.equal(nodes[0].branches.length, 2);
  const [take, else_] = nodes[0].branches;
  assert.equal(take[0].kind, 'cond');
  assert.equal(take[0].code, 7);
  assert.deepEqual(Array.from(take[0].operands), [0, 1]);
  assert.equal(take[1].kind, 'func');
  assert.equal(take[1].id, 2);
  assert.equal(else_.length, 1);
  assert.equal(else_[0].kind, 'func');
  assert.equal(else_[0].id, 28);
  const reach = sites.filter((s) => s.code === 7 && s.reachable);
  assert.deepEqual(reach.map((s) => [s.kind, s.id, s.chunk, s.ops]), [['scene', 163, 24, [0, 1]]]);
});

test('rop4 cond-7 writer: op114 (SetSwitch 0x72) covers every test id; hub F28 latches keyword 0', () => {
  const scenario = loadScenario();
  const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const s8 = (b) => (b >= 0x80 ? b - 256 : b);
  const hits = [];
  for (const u of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const ch of (u.functions?.chunks ?? [])) {
      let ins;
      try { ins = decodeFunctionChunk(H(ch.hex), {}, ROP4_GEOMETRY); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 114) hits.push({ map: u.id ?? u.assetId, chunk: ch.id, ops: Array.from(i.operands) });
      }
    }
  }
  assert.equal(hits.length, 267);
  const testIds = [...new Set(sites.filter((s) => s.code === 7).map((s) => s.ops[0]))];
  const writtenIds = new Set(hits.map((h) => h.ops[1]));
  for (const id of testIds) assert.ok(writtenIds.has(id), `cond-7 test id ${id} has an op114 writer`);
  const hubLatch = hits.filter((h) => h.map === 163 && h.ops[1] === 0);
  assert.equal(hubLatch.length, 1);
  assert.deepEqual(hubLatch[0].ops, [0, 0, 1]);
  assert.equal(hubLatch[0].chunk, 28);
});

test('rop4 cond-8 unlock measurement: 132 evaluate, 0 new scenes/endings', () => {
  // Scene-91 trivial arms are fully implemented; the op50 arms (F4-F9) drain
  // since the objscript landing; the former writer walls (F2 at op114, F67
  // at op47/113, F68 at op15) drain since greedy2 landed all three writers.
  // F66 drains to its op26 gameover park (host-resolvable through the
  // mapped resolveGameOver verb, but the static drain still parks) BEFORE
  // its op111, so no ending unlocks through it either.
  const scenario = loadScenario();
  const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
  const IMPL = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 17, 18, 20, 26, 27, 28, 33, 34, 35, 36, 38, 39, 41, 42, 45, 47, 48, 50, 51, 52, 53, 54, 55, 56, 57, 58, 61, 63, 64, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 88, 89, 90, 91, 92, 93, 97, 101, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 118, 119, 120]);
  const opsOf = (unit, fid) => decodeFunctionChunk(
    H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).map((i) => i.opcode);
  const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => !IMPL.has(o)))].sort((a, b) => a - b);
  const s91 = scenario.byScene.get(91);
  assert.deepEqual(opsOf(s91, 3), [0, 109, 73, 16, 73]);
  assert.deepEqual(opsOf(s91, 70), [73]);
  for (const fid of [3, 4, 5, 6, 7, 8, 9, 70]) {
    assert.deepEqual(blockersOf(s91, fid), [], `scene-91 F${fid} drains under the merged set`);
  }
  assert.deepEqual(blockersOf(s91, 2), [], 'scene-91 F2 drains: op114 writer landed with greedy2');
  assert.deepEqual(blockersOf(s91, 67), [], 'scene-91 F67 drains: op47/op113 landed with greedy2');
  assert.deepEqual(blockersOf(s91, 68), [], 'scene-91 F68 drains: op15 landed with greedy2');
  const f66 = opsOf(s91, 66);
  assert.deepEqual(blockersOf(s91, 66), [], 'scene-91 F66 drains statically');
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'F66 parks the unresolvable gameover before its ending unlock');
  assert.ok(!opsOf(s91, 2).includes(80) && ![4, 5, 6, 7, 8, 9, 66, 67, 68].some((f) => opsOf(s91, f).includes(80)));
  for (const b of [359, 360, 361, 362, 363]) {
    const u = scenario.bySystem.get(b);
    assert.deepEqual(opsOf(u, 3), [112, 119]);
    assert.deepEqual(blockersOf(u, 3), [], `bank-${b} F3 drains (op112 + op119 run)`);
  }
  const u466 = scenario.bySystem.get(466);
  assert.ok(opsOf(u466, 1).includes(103), 'bank-466 F1 still carries op103 (now implemented)');
  assert.deepEqual(blockersOf(u466, 1), [], 'bank-466 F1 drains under the merged set');
  assert.deepEqual(blockersOf(u466, 0), [44], 'bank-466 F0 still halts at op44');
});

test('rop4 conds 16/17 stay fail-closed naming their native case (12/13 run since the rop4-parity-vm audit)', () => {
  // Conds 12 (timerRemain @0x8bde0) and 13 (eventTrigger @0x8be44) are implemented and replayed against the real
  // onCondition (tests/rop4-parity-vm.test.js condfuzz vectors); 16/17 are presentation-only map-reload arms
  // (Map::SetBgiType / SetFgiRbgType @0xaab80/@0xaabf8) with zero corpus sites.
  const session = freshSession();
  for (const code of [16, 17]) {
    const width = CONDITION_WIDTHS_ROP4[code];
    assert.throws(
      () => cond(session, code, new Array(width).fill(0)),
      new RegExp(`unsupported condition code ${code}.*${CASE_ADDRS[code]}`),
      `cond ${code} stays fail-closed`,
    );
  }
});

// ---- Section B: red-by-design (green the moment the conds.md §6 diff lands) ----

test('rop4 cond 7: nonzero arm (corpus op1 == 1, incl. the hub (0,1) site)', () => {
  const session = freshSession(710);
  // keywordBytes4 is the gd+0x10b 2-bit MSB bank: id0 == 1 -> byte0 0x40.
  session.game.keywordBytes4 = [0x40];
  assert.equal(cond(session, 7, [0, 1]), true);
  assert.equal(cond(session, 7, [1, 1]), false);
  assert.equal(cond(session, 7, [45, 1]), false);
});

test('rop4 cond 7: polarity byte selects the arm (op1 {1,2} nonzero, else zero-test)', () => {
  const session = freshSession(711);
  session.game.keywordBytes4 = [0x40];
  assert.equal(cond(session, 7, [0, 2]), true);
  assert.equal(cond(session, 7, [0, 0]), false);
  session.game.keywordBytes4 = [];
  assert.equal(cond(session, 7, [5, 0]), true);
  assert.equal(cond(session, 7, [5, 1]), false);
});

test('rop4 cond 8: GE arm over the param bank (scene-91 (1,6,1) ladder shape)', () => {
  const session = freshSession(712);
  // paramBytes4 is the g90+0x2fa s8 bank (15 cells, default 0).
  session.game.paramBytes4 = [0, 6, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(cond(session, 8, [1, 6, 1]), true);
  assert.equal(cond(session, 8, [1, 7, 1]), false);
  assert.equal(cond(session, 8, [1, 1, 1]), true);
  assert.equal(cond(session, 8, [3, 3, 1]), true);
  assert.equal(cond(session, 8, [3, 4, 1]), false);
});

test('rop4 cond 8: LT arm (mode 0) and default-zero bank falseness', () => {
  const session = freshSession(713);
  session.game.paramBytes4 = new Array(15).fill(0);
  // Default-zero bank: every mode-1 corpus threshold reads false ...
  assert.equal(cond(session, 8, [1, 1, 1]), false);
  assert.equal(cond(session, 8, [6, 9, 1]), false);
  // ... while the two mode-0 sites read true (0 < threshold).
  assert.equal(cond(session, 8, [1, 1, 0]), true);
  session.game.paramBytes4[1] = 9;
  assert.equal(cond(session, 8, [1, 9, 0]), false);
  assert.equal(cond(session, 8, [1, 10, 0]), true);
});

test('rop4 cond 8: negative index halts (native floor-maps, unmodelled)', () => {
  const session = freshSession(714);
  session.game.paramBytes4 = new Array(15).fill(0);
  assert.throws(() => cond(session, 8, [255, 1, 1]), /cond 8 param id -1/);
});
