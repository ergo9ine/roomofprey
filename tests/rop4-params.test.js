/** RoP4 cond-8 param-bank producer sweep (RoP4 job).
 *
 * Question: 141 script sites read s8 cells [g90+op0+0x2FA] (cond 8
 * `checkParamValue @0x8bd18` tail `b @0x909a4`) and no script op writes the
 * cells they read. This test pins the full-extent writer census re-decoded
 * from `libroomofprey4.arm32` for this port (fixture
 * `tests/fixtures/rop4-params/writers.json`):
 *  - the ONLY indexed writer is GameData::SetParamValue @0x92ef8 (clamp
 *    -10..10, param[0] > 9 tails to @0x92a48(0xC,1)), and it has no in-guest
 *    caller (no BL/B anywhere; address only in dynsym-ish slots);
 *  - the ONLY script-op writer is op60/battleStart @0x8b3c0 -> @0x83320 ->
 *    strb @0x833a0, which writes cell 0 only (5 corpus sites, values
 *    {4,5,8}) — while no cond-8 corpus site reads cell 0 (op0 {1,3,6..9});
 *  - the minigame/QTE/timer verdict paths (@0x8986c/@0x89880/@0x8ad98/
 *    @0x91edc/@0x91fd4/@0x92314) all tail into @0x88eb8 with r1=-1 and store
 *    NOTHING to the bank (minigame hypothesis refuted);
 *  - the remaining writers are save/load 15-byte restores (record+0x13B1),
 *    init zero-resets, and one unreachable param[0] count-up helper.
 * Finding: the producer is the SAVE FILE (persistent progress state,
 * record+0x13B1, 15 cells via memcpy @0x36378). The routes need a save to
 * exist. Bonus neighbours pinned with the zero-corpus caveat: @0x91c44
 * (cond 12 timer contract) and EventMgr+0xC0 (cond 13 latch @0x88ebc,
 * drains @0x8bfd8/@0x8c4b4).
 * Unlock: all 132 reachable sites are armable via save (max threshold 10
 * <= clamp 10) but 0 new scenes / 0 new endings (every true-arm target
 * halts on unimplemented function ops first).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { decodeFunctionChunk } from '../src/game/script.js';

const writersFile = fileURLToPath(new URL('./fixtures/rop4-params/writers.json', import.meta.url));
const sitesFile = fileURLToPath(new URL('./fixtures/rop4-conds/cond-sites.json', import.meta.url));
const casesFile = fileURLToPath(new URL('./fixtures/rop4-conds/native-cases.json', import.meta.url));
const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

const W = JSON.parse(fs.readFileSync(writersFile, 'utf8'));
const sites = JSON.parse(fs.readFileSync(sitesFile, 'utf8')).sites;
const nativeCases = JSON.parse(fs.readFileSync(casesFile, 'utf8')).cases;

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}
const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

function op60Sites(scenario) {
  const hits = [];
  for (const u of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const ch of (u.functions?.chunks ?? [])) {
      let ins;
      try { ins = decodeFunctionChunk(H(ch.hex), {}, ROP4_GEOMETRY); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 60) hits.push({ map: u.id ?? u.assetId, chunk: ch.id, ops: Array.from(i.operands) });
      }
    }
  }
  return hits;
}

test('rop4 params writer census: 14 addresses, each with kind + finding', () => {
  assert.equal(W.writers.length, 14);
  const addrs = W.writers.map((w) => w.addr);
  assert.deepEqual([...new Set(addrs)].sort(), [...addrs].sort());
  for (const w of W.writers) {
    assert.match(w.addr, /^0x[0-9a-f]+$/);
    assert.ok(w.kind && w.what, `writer ${w.addr} needs kind+what`);
  }
  // The three writer classes the sweep must contain.
  assert.ok(addrs.includes('0x833a0'), 'script-op writer present');
  assert.ok(addrs.includes('0x92f34'), 'indexed writer present');
  assert.ok(addrs.includes('0x8d7d4'), 'save-restore writer present');
});

test('rop4 params exclusions: same numerals, different structs, with reasons', () => {
  assert.ok(W.excluded.length >= 4);
  for (const e of W.excluded) assert.ok(e.addr && e.reason, `exclusion ${e.addr} needs a reason`);
  const minigame = W.excluded.find((e) => e.addr === '0xae178');
  assert.ok(minigame && /MiniGame/.test(minigame.reason), 'minigame-this exclusion names its base');
});

test('rop4 params op60: 5 width-5 sites write cell 0 only', () => {
  const hits = op60Sites(loadScenario());
  assert.equal(hits.length, 5);
  for (const h of hits) {
    assert.equal(h.ops.length, 5, `op60 width 5 at map ${h.map} chunk ${h.chunk}`);
    for (const b of h.ops) assert.ok(b >= 0 && b <= 255, 'operand byte range');
  }
  // Values stored to param[0] by the corpus (5th operand byte).
  assert.deepEqual(hits.map((h) => h.ops[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
});

test('rop4 params producer gap: corpus reads cells 1..9, script writes cell 0', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  const cells = [...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.deepEqual(cells, [1, 3, 6, 7, 8, 9]);
  assert.ok(!cells.includes(0), 'no corpus site reads the one cell a script op writes');
  assert.equal(W.producer.sitsOnTriggerPath, false);
  assert.match(W.producer.decision, /^SAVE FILE/);
});

test('rop4 params armability: max threshold 10 fits the -10..10 clamp', () => {
  const c8 = sites.filter((s) => s.code === 8);
  const tmax = Math.max(...c8.map((s) => s.ops[1]));
  const tmin = Math.min(...c8.map((s) => s.ops[1]));
  assert.equal(tmax, W.cond8Corpus.thresholdMax);
  assert.equal(tmin, W.cond8Corpus.thresholdMin);
  assert.ok(tmax <= 10 && tmin >= 1, 'every reachable site can take the true arm via a save-seeded cell');
  assert.equal(c8.filter((s) => s.reachable).length, 132);
});

test('rop4 params unlock: 132 armable, 0 new scenes, 0 new endings', () => {
  assert.equal(W.unlock.newScenes, 0);
  assert.equal(W.unlock.newEndings, 0);
  // No cond-8 site lives on hub-163: the hub lock is cond-7/event territory.
  assert.equal(sites.filter((s) => s.code === 8 && s.id === 163).length, 0);
  // Exact blocker sets under the merged 89-op run set (live VM routes).
  // F3/F4-F9/F70 drain; F2/F67/F68 drain since greedy2 landed the op114/
  // op47/op113/op15 writers; F66
  // drains to its op26 gameover park (host-resolvable through the mapped
  // resolveGameOver verb, but the static measurement still parks) BEFORE its
  // op111, so no ending unlocks through it. None of
  // F2/F4-F9/F66/F67/F68 holds an op80 or a reachable op111 past the park.
  const scenario = loadScenario();
  const RUN = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const opsOf = (unit, fid) => decodeFunctionChunk(
    H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
  ).map((i) => i.opcode);
  const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => !RUN.has(o)))].sort((a, b) => a - b);
  const s91 = scenario.byScene.get(91);
  for (const fid of [3, 4, 5, 6, 7, 8, 9, 70]) {
    assert.deepEqual(blockersOf(s91, fid), [], `scene-91 F${fid} drains under the merged set`);
  }
  assert.deepEqual(blockersOf(s91, 2), [], 'scene-91 F2 drains: op114 writer landed with greedy2');
  const f66 = opsOf(s91, 66);
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'F66 parks the host-gated gameover before its ending unlock');
  for (const b of [359, 360, 361, 362, 363]) {
    assert.deepEqual(opsOf(scenario.bySystem.get(b), 3), [112, 119]);
  }
  assert.ok(opsOf(scenario.bySystem.get(466), 1).includes(103), 'bank-466 F1 still carries op103 (now implemented)');
});

test('rop4 params neighbours: timer contract + token latch pins, zero-corpus caveat', () => {
  for (const code of [12, 13]) {
    const row = nativeCases.find((c) => c.code === code);
    assert.equal(row.corpusSites, 0, `cond ${code} has zero corpus sites`);
  }
  assert.ok(W.neighbours.timerContract.callers.includes('0x8be10'), 'cond-12 case body calls @0x91c44');
  assert.equal(W.neighbours.tokenC0.latch, '0x88ebc');
  assert.deepEqual(W.neighbours.tokenC0.verdictPaths,
    ['0x8986c', '0x89880', '0x8ad98', '0x91edc', '0x91fd4', '0x92314']);
  assert.deepEqual(W.neighbours.tokenC0.drains, ['0x8bfd8', '0x8c4b4']);
  assert.match(W.zeroCorpusCaveat, /fail-closed/);
});
