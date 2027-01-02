/** RoP4 room-graph builder (one-shot, run to regenerate fixtures).
 *
 * Reads only: RAW A-band dumps + tests/fixtures/rop4-scenario/scenario.json.
 * Imports (never edits) src/game/rop4/{scene4,scenario,events4,mapfile4,cond,opcode}.js.
 * Writes: tests/fixtures/rop4-graph/{graph,reachability}.json.
 * Never views images. No src/ writes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/domain/scene.js';
import { loadRoP4Scenario } from '../../../src/packs/rop4/domain/scenario.js';
import { resolveEvtIdx, reachableTransitions } from '../../../src/packs/rop4/domain/events.js';
import { doorsOf, zonesOf, colAniOf, findOp80Targets } from '../../../src/packs/rop4/domain/map-file.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/domain/cond.js';
import { ROP4_GEOMETRY, CONDITION_NAMES_ROP4 } from '../../../src/packs/rop4/domain/opcode.js';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const ENDINGS = path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json');
const OUT = path.join(ROOT, 'tests', 'fixtures', 'rop4-graph');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRecord = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`)));
const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) maps.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const endingsJson = JSON.parse(fs.readFileSync(ENDINGS, 'utf8'));

const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));

/** All predicate nodes in a cond chunk (chunk-level guard set). */
function chunkGuards(scene, condId) {
  const ch = scene.conditions.chunks.find((c) => c.id === condId);
  const nodes = parseRoP4ConditionChunk(hexBytes(ch.hex), scene.functions.chunks.length,
    { mapId: scene.id, chunkId: condId }, ROP4_GEOMETRY);
  const preds = [];
  const walk = (list) => {
    for (const n of list) {
      if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') n.branches.forEach(walk);
    }
  };
  walk(nodes);
  return { hex: ch.hex, preds };
}

const guardJson = (n) => ({
  code: n.code,
  name: CONDITION_NAMES_ROP4[n.code] ?? `code-${n.code}`,
  operands: Array.from(n.operands),
  offset: n.offset,
});

// ---- placement edges: one row per (placement, op80 site) ----
const edges = [];
const placementKeySet = new Set();
for (const scene of scenario.byScene.values()) {
  const map = maps.get(scene.header.mapFile);
  const groups = [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]];
  for (const [kind, list] of groups) {
    for (let index = 0; index < list.length; index += 1) {
      const p = list[index];
      if (p.evtIdx === null || p.evtIdx === undefined) continue;
      const r = resolveEvtIdx(scene, p.evtIdx);
      if (r.status !== 'chunk') continue;
      const full = reachableTransitions(scene, p.evtIdx);
      const sites = [];
      for (const ref of full.refs) {
        for (const t of ref.targets) sites.push({ ref, t });
      }
      if (sites.length === 0) continue;
      const { hex, preds } = chunkGuards(scene, r.condId);
      placementKeySet.add(`${scene.id}:${kind}:${index}`);
      for (const { ref, t } of sites) {
        edges.push({
          from: scene.id, kind, index, evt: p.evtIdx, cond: r.condId, condHex: hex,
          func: ref.func, arm: ref.arm, funcOffset: ref.offset,
          opOffset: t.offset, target: t.target,
          guarded: preds.length > 0,
          guards: preds.map(guardJson),
        });
      }
    }
  }
}

// ---- entry-chunk edges: cond#0 func refs reaching op80 (nav-test arm counting) ----
const entryEdges = [];
for (const scene of scenario.byScene.values()) {
  const ch0 = scene.conditions.chunks.find((c) => c.id === 0);
  if (!ch0 || !ch0.hex) continue;
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(hexBytes(ch0.hex), scene.functions.chunks.length,
      { mapId: scene.id, chunkId: 0 }, ROP4_GEOMETRY);
  } catch { continue; }
  // Per-arm counting (first-true-wins windows): an arm holding an op80 func counts once.
  const arms = [];
  const top = [];
  for (const n of nodes) {
    if (n.kind === 'func') top.push({ arm: null, id: n.id, offset: n.offset });
    else if (n.kind === 'branch') {
      n.branches.forEach((armNodes, i) => {
        for (const m of armNodes) {
          if (m.kind === 'func') arms.push({ arm: String(i), id: m.id, offset: m.offset });
        }
      });
    }
  }
  const refs = [...top, ...arms];
  const funcById = new Map(scene.functions.chunks.map((c) => [c.id, c]));
  const preds = [];
  const walkP = (list) => {
    for (const n of list) {
      if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') n.branches.forEach(walkP);
    }
  };
  walkP(nodes);
  for (const ref of refs) {
    const fc = funcById.get(ref.id);
    if (!fc || !fc.hex) continue;
    for (const t of findOp80Targets(fc.hex)) {
      entryEdges.push({
        from: scene.id, cond: 0, condHex: ch0.hex, func: ref.id, arm: ref.arm,
        opOffset: t.offset, target: t.target,
        guarded: preds.length > 0,
        guards: preds.map(guardJson),
      });
    }
  }
}

// ---- adjacency (scene-to-scene only: targets 0..171) ----
const inScene = (t) => t >= 0 && t <= 171;
const placeAdj = new Map(); const entryAdj = new Map(); const bothAdj = new Map();
for (let i = 0; i < 172; i += 1) { placeAdj.set(i, new Set()); entryAdj.set(i, new Set()); bothAdj.set(i, new Set()); }
for (const e of edges) if (inScene(e.target)) { placeAdj.get(e.from).add(e.target); bothAdj.get(e.from).add(e.target); }
for (const e of entryEdges) if (inScene(e.target)) { entryAdj.get(e.from).add(e.target); bothAdj.get(e.from).add(e.target); }
const bfs = (adj) => {
  const seen = new Set([0]); const q = [0];
  while (q.length > 0) { const u = q.shift(); for (const v of adj.get(u)) if (!seen.has(v)) { seen.add(v); q.push(v); } }
  return [...seen].sort((a, b) => a - b);
};
const reachPlace = bfs(placeAdj); const reachEntry = bfs(entryAdj); const reachBoth = bfs(bothAdj);
const indeg = new Array(172).fill(0);
for (const [, vs] of bothAdj) for (const v of vs) indeg[v] += 1;

// ---- endings per scene ----
const endingsByScene = new Map();
for (const [id, e] of Object.entries(endingsJson.endings)) {
  for (const s of e.sites) {
    if (s.bank === 'scene' && s.scene !== null && s.scene !== undefined) {
      if (!endingsByScene.has(s.scene)) endingsByScene.set(s.scene, []);
      endingsByScene.get(s.scene).push(Number(id));
    }
  }
}

// ---- per-scene table ----
const usedMaps = new Set([...scenario.byScene.values()].map((s) => s.header.mapFile));
const mapUsers = new Map();
for (const s of scenario.byScene.values()) {
  if (!mapUsers.has(s.header.mapFile)) mapUsers.set(s.header.mapFile, []);
  mapUsers.get(s.header.mapFile).push(s.id);
}
const scenes = [];
for (let id = 0; id < 172; id += 1) {
  const rec = scenario.byScene.get(id);
  const map = maps.get(rec.header.mapFile);
  scenes.push({
    id,
    mapFile: rec.header.mapFile,
    mapSharedBy: [...(mapUsers.get(rec.header.mapFile) ?? [])].sort((a, b) => a - b),
    doors: doorsOf(map).length,
    zones: zonesOf(map).length,
    colAni: colAniOf(map).length,
    outPlace: [...placeAdj.get(id)].sort((a, b) => a - b),
    outEntry: [...entryAdj.get(id)].sort((a, b) => a - b),
    indegree: indeg[id],
    reachable: reachBoth.includes(id),
    endings: [...(endingsByScene.get(id) ?? [])].sort((a, b) => a - b),
  });
}

const byKind = {};
for (const k of ['door', 'zone', 'colAni']) {
  const ke = edges.filter((e) => e.kind === k);
  byKind[k] = {
    placements: new Set(ke.map((e) => `${e.from}:${e.index}`)).size,
    rows: ke.length,
    fromScenes: new Set(ke.map((e) => e.from)).size,
  };
}
const graph = {
  note: 'RoP4 static room graph: nodes = scenes 0..171; placement edges = every resolved placement whose cond chunk reaches op80 (one row per op80 site); entry edges = cond#0 dispatch rows reaching op80 (distinct edge kind). Regenerate: node tests/fixtures/rop4-graph/build-graph.mjs',
  nodes: 172,
  placements: placementKeySet.size,
  edgeRows: edges.length,
  byKind,
  unconditional: {
    placements: new Set(edges.filter((e) => !e.guarded).map((e) => `${e.from}:${e.kind}:${e.index}`)).size,
    rows: edges.filter((e) => !e.guarded).length,
  },
  guarded: {
    placements: new Set(edges.filter((e) => e.guarded).map((e) => `${e.from}:${e.kind}:${e.index}`)).size,
    rows: edges.filter((e) => e.guarded).length,
  },
  outOfSceneTargets: [...new Set(edges.map((e) => e.target).filter((t) => !inScene(t)))].sort((a, b) => a - b),
  edges,
  entry: {
    rows: entryEdges.length,
    distinctFrom: new Set(entryEdges.map((e) => e.from)).size,
    outOfSceneTargets: [...new Set(entryEdges.map((e) => e.target).filter((t) => !inScene(t)))].sort((a, b) => a - b),
    edges: entryEdges,
  },
};
const reachability = {
  note: 'BFS from scene 0 over scene-to-scene edges (targets 0..171 only). Placement-only, entry-only, and combined.',
  from: 0,
  placementOnly: reachPlace,
  entryOnly: reachEntry,
  combined: reachBoth,
  reachableCount: reachBoth.length,
  unreachableCount: 172 - reachBoth.length,
  unreachable: scenes.filter((s) => !s.reachable).map((s) => s.id),
  known40UnusedMaps: [...Array(172).keys()].filter((a) => !usedMaps.has(a)),
  endingScenes: [...endingsByScene.keys()].sort((a, b) => a - b),
  endingScenesReachable: [...endingsByScene.keys()].filter((s) => reachBoth.includes(s)).sort((a, b) => a - b),
  endingScenesUnreachable: [...endingsByScene.keys()].filter((s) => !reachBoth.includes(s)).sort((a, b) => a - b),
  scenes,
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'graph.json'), `${JSON.stringify(graph)}\n`);
fs.writeFileSync(path.join(OUT, 'reachability.json'), `${JSON.stringify(reachability)}\n`);
console.log(`graph: ${graph.placements} placements / ${graph.edgeRows} rows; entry rows ${graph.entry.rows}; reachable ${reachability.reachableCount}, unreachable ${reachability.unreachableCount}`);
