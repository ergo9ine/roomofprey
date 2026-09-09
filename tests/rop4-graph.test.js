/** GAME-PACK 4 (RoP4) room graph: the 341 door->op80 links as a scene graph.
 *
 * Builds the static room graph (nodes = scenes 0..171, edges = every resolved
 * placement whose cond chunk reaches op80, one row per op80 site) from the
 * committed inputs (`src/game/rop4/mapfile4.js` + `src/game/rop4/events4.js`
 * resolution rule over RAW A-band dumps + the committed scenario fixture) and
 * answers boot-funnel reachability. Tallies are hard-coded from
 * `tests/fixtures/rop4-graph/{graph,reachability}.json` so content drift fails
 * loudly. Reads only; writes nothing under `src/`.
 *
 * Headline: the static graph does NOT connect the game from the boot funnel.
 * Placement-only BFS from scene 0 reaches {0} (scene 0 loads the EMPTY map 26:
 * no doors/zones/colAni, so no tap edge can leave it); folding in the 39
 * entry-chunk (cond#0) dispatch rows as a distinct edge kind reaches exactly
 * the live VM funnel {0,48,163}. The remaining 169 scenes — including all 35
 * ending-hosting scenes — are unreachable as static candidates.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs, reachableTransitions } from '../src/game/rop4/events4.js';
import { doorsOf, zonesOf, colAniOf } from '../src/game/rop4/mapfile4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const GRAPH = path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json');
const REACH = path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRecord = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`)));
const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  maps.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
}
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const graph = JSON.parse(fs.readFileSync(GRAPH, 'utf8'));
const reach = JSON.parse(fs.readFileSync(REACH, 'utf8'));

test('rop4 graph: node/edge counts by edge kind', () => {
  assert.equal(graph.nodes, 172);
  assert.equal(graph.placements, 341);
  assert.equal(graph.edgeRows, 416);
  assert.deepEqual(
    { door: graph.byKind.door.placements, zone: graph.byKind.zone.placements, colAni: graph.byKind.colAni.placements },
    { door: 178, zone: 3, colAni: 160 },
  );
  assert.deepEqual(
    { door: graph.byKind.door.rows, zone: graph.byKind.zone.rows, colAni: graph.byKind.colAni.rows },
    { door: 217, zone: 3, colAni: 196 },
  );
  assert.equal(graph.byKind.door.fromScenes, 125);
  // Every fixture row re-resolves under the native rule with the same target set.
  for (const e of graph.edges) {
    const scene = scenario.byScene.get(e.from);
    assert.deepEqual(resolveEvtIdx(scene, e.evt), { status: 'chunk', condId: e.cond });
    const full = reachableTransitions(scene, e.evt);
    const targets = full.refs.flatMap((r) => r.targets.map((t) => t.target));
    assert.ok(targets.includes(e.target), `sc${e.from} ${e.kind}#${e.index} evt${e.evt} must reach ${e.target}`);
    for (const t of targets) assert.ok(t >= 0 && t <= 310, `op80 target ${t} outside 0..310`);
  }
  // Out-of-scene targets land on real system banks (asset 172+v exists), never void.
  assert.deepEqual(graph.outOfSceneTargets, [177, 211, 288, 290, 291]);
});

test('rop4 graph: unconditional-vs-guarded split (candidates, not routes)', () => {
  assert.deepEqual(graph.unconditional, { placements: 1, rows: 1 });
  assert.deepEqual(graph.guarded, { placements: 340, rows: 415 });
  // The single unconditional edge is the scene-51 anchor (cond#7 = `07`).
  assert.deepEqual(
    graph.edges.filter((e) => !e.guarded).map((e) => [e.from, e.kind, e.index, e.target]),
    [[51, 'colAni', 1, 41]],
  );
  // Guarded edges use only implemented cond codes; no door/colAni/zone edge
  // depends on a zero-corpus-site code (7/8/12/13/16/17), so guards are
  // evaluable in principle — but still unevaluated here: a guarded edge is a
  // candidate, never a route.
  const codes = [...new Set(graph.edges.flatMap((e) => e.guards.map((g) => g.code)))].sort((a, b) => a - b);
  assert.deepEqual(codes, [2, 3, 5, 6, 9, 10, 11, 14]);
  assert.ok(graph.edges.filter((e) => e.guarded).every((e) => e.guards.length > 0));
});

test('rop4 graph: entry-chunk transitions are a separate edge kind (39 rows)', () => {
  assert.equal(graph.entry.rows, 39);
  assert.equal(graph.entry.distinctFrom, 31);
  assert.deepEqual(graph.entry.outOfSceneTargets, [172, 287]);
  const inScene = graph.entry.edges.filter((e) => e.target >= 0 && e.target <= 171);
  assert.equal(inScene.length, 37);
  // The funnel's hops are entry rows, not doors: 0 -F1-> 48 (buy-guarded arm),
  // 0 -F0-> 163 (default arm), 48 -F0-> 163 (default entry).
  const from0 = graph.entry.edges.filter((e) => e.from === 0).map((e) => [e.func, e.target]).sort();
  assert.deepEqual(from0, [[0, 163], [1, 48], [1, 48]]);
  assert.ok(graph.entry.edges.some((e) => e.from === 48 && e.func === 0 && e.target === 163));
});

test('rop4 graph: reachability from the boot funnel strands 169 scenes', () => {
  assert.deepEqual(reach.placementOnly, [0]);
  assert.deepEqual(reach.entryOnly, [0, 48, 163]);
  assert.deepEqual(reach.combined, [0, 48, 163]);
  assert.equal(reach.reachableCount, 3);
  assert.equal(reach.unreachableCount, 169);
  // Scene 0 loads the EMPTY map 26 (no sections, no keyed rows): no placement
  // edge can ever leave it — the funnel moves on entry dispatch only.
  const sc0 = scenario.byScene.get(0);
  assert.equal(sc0.header.mapFile, 26);
  assert.deepEqual([doorsOf(maps.get(26)).length, zonesOf(maps.get(26)).length, colAniOf(maps.get(26)).length], [0, 0, 0]);
  // Per-scene table covers all 172 scenes with in/out degree + endings.
  assert.equal(reach.scenes.length, 172);
  assert.equal(reach.scenes.filter((s) => s.outPlace.length > 0).length, 124);
  assert.equal(reach.scenes.filter((s) => s.outEntry.length > 0).length, 30);
  assert.deepEqual(reach.scenes.filter((s) => s.indegree === 0).map((s) => s.id),
    [0, 1, 2, 19, 29, 33, 34, 44, 47, 50, 51, 52, 58, 62, 63, 64, 69, 84, 89, 90, 98, 103, 126, 138, 149, 151, 161]);
});

test('rop4 graph: unreachable set vs the known 40 unreferenced maps', () => {
  // The known 40 are MAP FILES no scene loads — reproduced exactly here.
  assert.deepEqual(reach.known40UnusedMaps,
    [8, 25, 55, 128, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 164, 165, 166, 167, 168, 169, 170, 171]);
  // Different kind of set: unreachable entries are SCENES (0..171 ids), and all
  // but three of them are unreachable even though their maps ARE referenced.
  // Scenes 133-160 (the cut-chapter block) are unreachable as scenes; their
  // MAP files 133-160 are additionally unreferenced by any scene.
  for (const id of [133, 134, 150, 154, 157, 160]) {
    assert.ok(reach.unreachable.includes(id), `scene ${id} must be unreachable`);
  }
  // Every unreachable scene row carries what is known: map, sharers, degrees, endings.
  for (const s of reach.scenes.filter((x) => !x.reachable)) {
    assert.ok(Number.isInteger(s.mapFile) && s.mapFile >= 0 && s.mapFile <= 171);
    assert.ok(Array.isArray(s.mapSharedBy) && s.mapSharedBy.includes(s.id));
    assert.ok(Array.isArray(s.outPlace) && Array.isArray(s.outEntry) && Array.isArray(s.endings));
  }
});

test('rop4 graph: all 35 ending scenes are unreachable (finding, not a pass)', () => {
  assert.equal(reach.endingScenes.length, 35);
  assert.deepEqual(reach.endingScenesReachable, []);
  assert.deepEqual(reach.endingScenesUnreachable,
    [6, 7, 8, 23, 33, 34, 51, 58, 60, 67, 70, 71, 75, 77, 79, 83, 86, 88, 91, 103, 104, 112, 113, 114, 115, 116, 117, 118, 119, 120, 132, 150, 154, 157, 161]);
  // No ending sits in the reachable funnel {0,48,163} — either the graph is
  // missing edge classes (system-bank chaining, select/switch flows) or ending
  // triggers are not doors at all.
});

test('rop4 graph: committed refutations reproduce under the native rule', () => {
  // Commit 0b79b6a corroboration "scene 6 / map 5 door#0 -> op80 -> 27" is void:
  // E13 resolves to cond#13 (funcs {47,33}), no op80.
  const sc6 = scenario.byScene.get(6);
  assert.deepEqual(condFuncRefs(sc6, 13).map((r) => r.func), [47, 33]);
  assert.ok(reachableTransitions(sc6, 13).refs.every((r) => r.targets.length === 0));
  // mapfile.md §4 H2 corroborations, same verdict: sc10 door#0 E8 -> cond#8
  // {11,5} carries no op80 (the "-> 11" link is void); sc20 E7/E8 DO reach
  // op80 but to {21,3}/{4,28} — different scenes than the H2 reading.
  const sc10 = scenario.byScene.get(10);
  assert.deepEqual(condFuncRefs(sc10, 8).map((r) => r.func), [11, 5]);
  assert.ok(reachableTransitions(sc10, 8).refs.every((r) => r.targets.length === 0));
  const sc20 = scenario.byScene.get(20);
  assert.deepEqual(
    reachableTransitions(sc20, 7).refs.flatMap((r) => r.targets.map((t) => t.target)).sort((a, b) => a - b), [3, 21]);
  assert.deepEqual(
    reachableTransitions(sc20, 8).refs.flatMap((r) => r.targets.map((t) => t.target)).sort((a, b) => a - b), [4, 28]);
});
