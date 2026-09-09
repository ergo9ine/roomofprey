/** GAME-PACK 4 (RoP4) dark-three: endings scenes 88/157/161 reachability verdict.
 *
 * Re-derives, on the CURRENT tree, that the three unreachable ending scenes
 * are a fact about the game rather than a hole in the port's edge model:
 * - scene 86 still produces no event 10 after op60 landed (op60/op59 dispatch
 *   no cond event; op35 set unchanged; zero op38/op34/op41/op45 sites; map68
 *   has zero placements, so no tap can supply evt 10 either);
 * - bank b376 (F6 -> s88) has zero op80 sources corpus-wide (v-target 204 and
 *   raw 376 both empty over scenes AND system banks) and its only native
 *   writers are the zeroing reset (see rop4-entry-edges/writers.json sweep);
 * - the 156..162 cluster's parent map is closed under darkness: every static
 *   parent of 88/157/161 (and of their parents) is dark except s86 -> s156,
 *   which needs the unproducible event 10;
 * - the QTE-verdict fixpoint (s8->19, s43->44, s150->151 plus op80-superset
 *   closure) reaches 153 scenes / 32 ending scenes; the missed set is exactly
 *   {88, 157, 161};
 * - endings 20/21 keep live sites in reached scene 86 (F2/F1); endings
 *   22/23/24/25 are scene-only in 161/88 with zero system-bank sites, and
 *   chapter-select bank 349 arms never target the dark three, so no
 *   out-of-script in-script unlock exists (save-restore/debug: no script path).
 *
 * Static only (scenario bytes + committed parsers). Never views images.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { findOp80Targets, doorsOf, zonesOf, colAniOf } from '../src/game/rop4/mapfile4.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const scenarioFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const fixtureFile = path.join(ROOT, 'tests', 'fixtures', 'rop4-darkthree', 'darkthree.json');
const manifestFile = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const recordsDir = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

/** Corpus-wide op80 parent map: target -> ['s12/F3', 'b376/F6', ...]. */
function buildParents(sc) {
  const parents = new Map();
  const add = (t, src) => {
    if (!parents.has(t)) parents.set(t, []);
    parents.get(t).push(src);
  };
  for (const [sid, s] of sc.byScene) {
    for (const c of s.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) add(t.target, `s${sid}/F${c.id}`);
    }
  }
  for (const [bid, b] of sc.bySystem) {
    for (const c of b.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) add(t.target, `b${bid}/F${c.id}`);
    }
  }
  return parents;
}

test('rop4 darkthree: scene 86 produces no event 10 (op60 changes nothing)', () => {
  const sc = loadScenario();
  const s86 = sc.byScene.get(86);
  const evts = new Set();
  let n38 = 0; let n34 = 0; let n41 = 0; let n45 = 0;
  const op60 = []; const op59 = [];
  for (const c of s86.functions.chunks) {
    for (const d of decodeRoP4Function(c.hex, { mapId: 86, chunkId: c.id })) {
      if (d.opcode === 35) evts.add(d.operands[0]);
      if (d.opcode === 38) n38 += 1;
      if (d.opcode === 34) n34 += 1;
      if (d.opcode === 41) n41 += 1;
      if (d.opcode === 45) n45 += 1;
      if (d.opcode === 60) op60.push(`F${c.id}`);
      if (d.opcode === 59) op59.push(`F${c.id}`);
    }
  }
  // Highest-value question: event 10 is still unproduced. op60 (battleStart,
  // F0 only) parks and releases into the op105 select -> op35(1); op59
  // (battleEnd) stores engine-internally and dispatches no cond event.
  assert.deepEqual([...evts].sort((a, b) => a - b), [1, 2, 3, 4, 6, 7, 8, 9]);
  assert.equal(n38, 0, 'no QTE verdict can mint evt 10 in scene 86');
  assert.equal(n34, 0, 'no minigame verdict can mint evt 10 in scene 86');
  assert.equal(n41, 0, 'no route answer can mint evt 10 in scene 86');
  assert.equal(n45, 0, 'no timer can mint evt 10 in scene 86');
  assert.deepEqual(op60, ['F0']);
  // C10 is the bare func ref '03' -> F3 (op80 -> 156): unfirable without evt 10.
  const c10 = s86.conditions.chunks.find((c) => c.id === 10);
  assert.equal(c10.hex, '03');
  const f3 = s86.functions.chunks.find((c) => c.id === 3);
  assert.deepEqual(findOp80Targets(f3.hex).map((t) => t.target), [156]);
  // Map68 (shared by 86/88/157/160/161/162) carries zero placements: no tap
  // can supply evt 10 either.
  const man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byName = new Map(man.records.map((r) => [r.name, r]));
  const rec = (n) => new Uint8Array(fs.readFileSync(
    path.join(recordsDir, `${String(byName.get(n).index).padStart(4, '0')}-${byName.get(n).hash}.bin`)));
  const mp68 = decodeRoP4MapFile(rec('df68_0'), { name: 'df68_0' });
  assert.equal(doorsOf(mp68).length, 0);
  assert.equal(zonesOf(mp68).length, 0);
  assert.equal(colAniOf(mp68).length, 0);
  // Pinned fixture agrees with the live rebuild.
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.deepEqual(pinned.scene86.op35Events, [1, 2, 3, 4, 6, 7, 8, 9]);
});

test('rop4 darkthree: bank b376 has zero sources (dead bank, not a missing edge)', () => {
  const sc = loadScenario();
  const parents = buildParents(sc);
  // v-target for asset 376 is 376-172 = 204; raw 376 would be out of space.
  assert.deepEqual(parents.get(204) ?? [], [], 'no op80 site targets bank 376');
  assert.deepEqual(parents.get(376) ?? [], [], 'raw target 376 never appears');
  const b376 = sc.bySystem.get(376);
  const f6 = b376.functions.chunks.find((c) => c.id === 6);
  assert.deepEqual(findOp80Targets(f6.hex).map((t) => t.target), [88]);
  // Committed full-extent audit: 241 STRH-imm2 sites, only op80 writes the
  // transition cell; native writers are the zeroing reset (which cannot aim
  // at 376). b376 is genuinely dead, and system-bank chaining (bankToBank)
  // holds no edge into asset 376 per rop4-entry-edges/cbanks.json.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  assert.deepEqual(cbanks.bankToScene['376'], [{ chunk: 6, target: 88 }]);
  const into376 = Object.values(cbanks.bankToBank)
    .flat().filter((e) => e.targetAsset === 376);
  assert.deepEqual(into376, []);
  const sceneInto376 = Object.values(cbanks.sceneToBank)
    .flat().filter((e) => e.targetAsset === 376);
  assert.deepEqual(sceneInto376, []);
});

test('rop4 darkthree: cluster parent map is closed under darkness', () => {
  const sc = loadScenario();
  const parents = buildParents(sc);
  const at = (t) => [...(parents.get(t) ?? [])].sort();
  assert.deepEqual(at(88), ['b376/F6', 's162/F1', 's87/F6']);
  assert.deepEqual(at(87), ['s162/F0']);
  assert.deepEqual(at(162), ['s159/F2']);
  assert.deepEqual(at(159), ['s157/F22', 's160/F0', 's161/F2']);
  assert.deepEqual(at(161), ['s159/F24', 's159/F26', 's159/F3']);
  assert.deepEqual(at(160), ['s158/F1']);
  assert.deepEqual(at(158), ['s157/F7', 's159/F0']);
  assert.deepEqual(at(157), ['s156/F2', 's156/F26', 's156/F4', 's158/F0']);
  assert.deepEqual(at(155), ['s156/F1']);
  // The sole outside edge needs event 10 from scene 86: unproducible (above).
  assert.deepEqual(at(156), ['s155/F0', 's157/F4', 's86/F3']);
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  for (const [k, v] of Object.entries(pinned.parents)) {
    assert.deepEqual(at(Number(k)), [...v].sort(), `pinned parents of s${k}`);
  }
});

test('rop4 darkthree: verdict fixpoint leaves exactly {88,157,161} dark', () => {
  const sc = loadScenario();
  const r2 = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  // Committed fixpoint (placement+entry+C-chain+dispatch+system-bank, 134
  // scenes / 95 banks / 29 ending scenes) plus the three QTE-verdict edges
  // (s8 win ev8 -> 19; s43 win ev21 -> 44; s150 win ev28 -> 151), closed over
  // the op80 superset (any dispatch class can only select among these sites;
  // no new bank is reached, so no new bank chain opens).
  const seen = new Set(r2.restated.scenes);
  assert.equal(r2.restated.sceneCount, 134);
  const queue = [19, 44, 151];
  for (const s of queue) seen.add(s);
  while (queue.length > 0) {
    const u = queue.shift();
    const rec = sc.byScene.get(u);
    if (!rec) continue;
    for (const c of rec.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) {
        if (t.target >= 0 && t.target <= 171 && !seen.has(t.target)) {
          seen.add(t.target);
          queue.push(t.target);
        }
      }
    }
  }
  const endings = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json'), 'utf8'));
  const endScenes = new Set();
  for (const e of Object.values(endings.endings)) {
    for (const st of e.sites) if (st.bank === 'scene') endScenes.add(st.scene);
  }
  assert.equal(endScenes.size, 35);
  const hit = [...endScenes].filter((s) => seen.has(s)).sort((a, b) => a - b);
  const missed = [...endScenes].filter((s) => !seen.has(s)).sort((a, b) => a - b);
  // Verdict cascades open 23 (via 19), 60 (via 44->45), 154 (via 151->152->
  // 153); the s23->29->164..171 tail joins under the guards-ignored bar.
  for (const s of [19, 23, 44, 60, 151, 154]) {
    assert.ok(seen.has(s), `verdict cascade reaches scene ${s}`);
  }
  assert.deepEqual(missed, [88, 157, 161]);
  assert.equal(hit.length, 32);
  const pinned = JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  assert.equal(pinned.fixpoint.sceneCount, seen.size);
  assert.deepEqual(pinned.fixpoint.endingScenesMissed, [88, 157, 161]);
});

test('rop4 darkthree: no out-of-script in-script unlock for the stranded endings', () => {
  const sc = loadScenario();
  const endings = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json'), 'utf8'));
  assert.equal(Object.keys(endings.endings).length, 40);
  const sysSites = (eid) => endings.endings[String(eid)].sites.filter((s) => s.bank === 'system');
  // Endings 20/21 keep live sites in REACHED scene 86: only 22 (161-only)
  // and 23/24/25 (88-only) are stranded with the dark scenes.
  assert.deepEqual(
    endings.endings['20'].sites.filter((s) => s.bank === 'scene').map((s) => s.scene).sort((a, b) => a - b),
    [86, 157, 157, 161]);
  assert.deepEqual(
    endings.endings['21'].sites.filter((s) => s.bank === 'scene').map((s) => s.scene).sort((a, b) => a - b),
    [86, 157]);
  for (const eid of [22, 23, 24, 25]) {
    assert.deepEqual(sysSites(eid), [], `ending ${eid} has no system-bank site`);
  }
  // Chapter-select bank 349 (13-arm C0 over unlock-flag switches) arms only
  // scenes {90,98,103,127,138,113,150} + bank 380: never the dark three.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  const chapTargets = (cbanks.bankToScene['349'] ?? []).map((e) => e.target);
  for (const s of [88, 157, 161]) {
    assert.ok(!chapTargets.includes(s), `chapter select never targets scene ${s}`);
  }
  assert.deepEqual([...new Set(chapTargets)].sort((a, b) => a - b), [90, 98, 103, 113, 127, 138, 150]);
  // Gallery tails (rop4-addressing) are an ending-catalog namespace, not an
  // op80 route: numerals coincide and prove nothing (committed). Cond 5
  // (endBit, the unlock-bank reader) has readers only, no writers beyond
  // op111: unlocking still requires entering the scene. No debug/script path
  // targets the dark three (parent map above is exhaustive corpus-wide).
  void sc;
});
