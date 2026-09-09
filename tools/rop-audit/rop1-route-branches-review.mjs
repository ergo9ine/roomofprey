#!/usr/bin/env node
// Fork actually earned route states to inspect omitted maze/late-room paths.
// No map teleport or inventory/flag supply; forks are model snapshots, not saves.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { drainStory, routeTuple } from './rop1-story-route-review.mjs';
import { sha } from './rop1-cpu-render-harness.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
const SHARED = new Set(['mapsById', 'spriteFrames', 'imageDims', 'gamePack', 'scriptGeometry', 'characterData']);
// Host-transient Pack1 input owners are class instances (NativeCursorInput shares the session's
// NativeDirectionKeys). structuredClone would drop their prototypes, so clone them with identity
// relations and prototypes intact; everything else keeps the structuredClone behaviour.
const CLASS_OWNED = new Set(['nativeDirectionKeys', 'nativeCursorInput']);
function cloneOwned(value, memo) {
  if (value === null || typeof value !== 'object') return value;
  if (memo.has(value)) return memo.get(value);
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== Array.prototype && proto !== null
    && Object.getPrototypeOf(proto) === Object.prototype) {
    const out = Object.create(proto); memo.set(value, out);
    for (const [k, v] of Object.entries(value)) out[k] = cloneOwned(v, memo);
    return out;
  }
  if (Array.isArray(value)) { const out = []; memo.set(value, out); for (const v of value) out.push(cloneOwned(v, memo)); return out; }
  if (proto === Object.prototype || proto === null) {
    const out = Object.create(proto); memo.set(value, out);
    for (const [k, v] of Object.entries(value)) out[k] = cloneOwned(v, memo);
    return out;
  }
  const out = structuredClone(value); memo.set(value, out); return out;
}
export function forkSession(s) {
  const copy = Object.create(Object.getPrototypeOf(s)), owned = new Map();
  for (const [key, value] of Object.entries(s)) {
    if (typeof value === 'function') { assert.equal(key, 'execute'); continue; }
    if (key === 'nativeRandom') {
      // A counterfactual branch owns its future draws. Sharing this mutable
      // process stream changes the earned seed; recreating it loses history.
      const cloned = value.clone();
      assert.notEqual(cloned, value, 'Audit fork must own an independent native random stream');
      assert.deepEqual(cloned.snapshot(), value.snapshot(), 'Audit fork must retain native random history');
      copy[key] = cloned;
    } else if (CLASS_OWNED.has(key)) copy[key] = cloneOwned(value, owned);
    else copy[key] = SHARED.has(key) ? value : structuredClone(value);
  }
  return copy;
}
export function stateKey(s) {
  const data = Object.fromEntries(Object.entries(s).filter(([k, v]) => !SHARED.has(k) && typeof v !== 'function' && k !== 'selectGen'));
  if (Object.hasOwn(data, 'nativeRandom')) data.nativeRandom = s.nativeRandom.snapshot();
  // VM selectGen only names host request identities; it is never tested by
  // original conditions or respondSelect(index). This MODEL-only quotient
  // excludes identity counters, not acquired state or branch operands.
  if (data.select) { data.select = { ...data.select }; delete data.select.id; delete data.select.gen; }
  return sha(JSON.stringify(data));
}
export function liveHotspots(m, s) {
  const snap = s.snapshot(), map = s.mapsById.get(s.mapId), layout = m.actions.resolveSceneLayout(map, snap);
  const defs = m.sprites, rectangles = [...layout.zones.filter(z => z.enabled !== false), ...layout.doors,
    ...layout.sprites.filter(p => p.visible).map(p => m.actions.spriteCollisionRect(defs.get(m.actions.mapSpriteName(p.resourceId)), p.x, p.y, p.seq)).filter(Boolean)];
  const points = new Map();
  for (const r of rectangles.filter(r => r.w > 0 && r.h > 0)) for (const [dx, dy] of [[.5, .5], [0, 0], [1, 1], [0, 1], [1, 0]]) {
    const world = { x: Math.floor(r.x + r.w * dx), y: Math.floor(r.y + r.h * dy) };
    if (world.x < 4 || world.y < 4 || world.x > snap.viewport.dims.w - 10 || world.y > snap.viewport.dims.h - 10) continue;
    const hit = m.actions.hitTest(world, snap, map, defs);
    if (hit) points.set(`${hit.kind}:${hit.index}:${hit.eventId}`, { world, hit });
  }
  return [...points.values()];
}
export async function replayBranches(root, { maxStates = 10000 } = {}) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix } = await readEndingPlans(root);
  const seeds = [], seedKeys = new Set(), baseExecuted = new Set(), allExecuted = new Map(), baseMaps = new Set(), rows = [], failures = [];
  for (let id = 0; id < 18; id++) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      if (s.mapId < 34 || s.mapId > 51) return;
      const key = stateKey(s); if (seedKeys.has(key)) return; seedKeys.add(key); seeds.push({ s: forkSession(s), source, path: [] });
    } });
    assert.equal(r.review, null); for (const i of r.executed) { const key = JSON.stringify(i); baseExecuted.add(key); allExecuted.set(key, i); }
    for (const t of r.trace) if (t.type === 'mapEnter') baseMaps.add(t.mapId);
  }
  const queue = [...seeds], seen = new Set(), seenMaps = new Set(baseMaps); let cursor = 0;
  while (cursor < queue.length && seen.size < maxStates) {
    const node = queue[cursor++], key = stateKey(node.s); if (seen.has(key)) continue; seen.add(key);
    const s = node.s, snap = s.snapshot(), actions = [];
    if (s.wait === 'select') actions.push(...s.select.options.map((_, pick) => ({ choice: pick })));
    else if (m.actions.isRoomIdle(snap)) {
      for (const target of liveHotspots(m, s)) actions.push({ inspect: target.hit.eventId, world: target.world });
      for (let edge = 1; edge <= 4; edge++) if ((snap.edgeMap ?? [])[edge - 1] > 0 && snap.edgeMap[edge - 1] < 128) actions.push({ edge });
    } else continue;
    for (const a of actions) {
      const f = forkSession(s), executed = [], trace = [], run = f.execute.bind(f);
      f.execute = (frame, ins) => { executed.push({ map: f.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] }); return run(frame, ins); };
      try {
        if (a.choice !== undefined) f.respondSelect(a.choice);
        else if (a.edge !== undefined) {
          const dirs = { 1: [0, -1], 2: [0, 1], 3: [-1, 0], 4: [1, 0] }, [dx, dy] = dirs[a.edge]; let n = 0;
          while (m.actions.eligibleRoomEdge(f.snapshot()) !== a.edge && n++ < 1000) m.actions.movePlayerCursor(f, f.snapshot(), dx, dy);
          if (n >= 1000) continue;
          assert.equal(m.actions.tryRoomEdge(f, f.snapshot()).dispatched, true);
        } else {
          f.touchMoveTo(a.world.x, a.world.y);
          const edge = m.actions.eligibleRoomEdge(f.snapshot());
          if (edge !== 0) m.actions.tryRoomEdge(f, f.snapshot());
          else assert.equal(m.actions.inspectAt(f, a.world, f.snapshot(), f.mapsById.get(f.mapId), m.sprites).dispatched, true);
        }
        drainStory(f, [], trace, true);
        const newMaps = trace.filter(t => t.type === 'mapEnter' && !seenMaps.has(t.mapId)).map(t => t.mapId);
        for (const t of trace) if (t.type === 'mapEnter') seenMaps.add(t.mapId);
        for (const i of executed) allExecuted.set(JSON.stringify(i), i);
        const path = [...node.path, { from: s.mapId, input: a, to: f.mapId, wait: f.wait }];
        rows.push({ source: node.source, input: a, from: s.mapId, terminal: routeTuple(f), new_maps: newMaps,
          ...(newMaps.length ? { path } : {}), executed });
        if (f.mapId >= 34 && f.mapId <= 51 && !seen.has(stateKey(f))) queue.push({ s: f, source: node.source, path });
      } catch (error) { failures.push({ source: node.source, path: node.path, input: a, from: s.mapId, error: error.message }); }
    }
  }
  const valid = new Set(corpus.sites.map(r => JSON.stringify(r))); assert.ok([...allExecuted.keys()].every(k => valid.has(k)));
  const maps = m.mapsJson.maps.map(map => ({ id: map.id, visited: seenMaps.has(map.id),
    instructions: corpus.sites.filter(s => s.map === map.id).length,
    executed: [...allExecuted.values()].filter(s => s.map === map.id).length,
    incoming: corpus.sites.filter(s => s.opcode === 25 && s.operands[0] === map.id) }));
  return { summary: { seeds: seeds.length, states: seen.size, queued: queue.length, consumed: cursor, actions: rows.length,
    closure_exhausted: cursor === queue.length, visited_maps: [...seenMaps].sort((a, b) => a - b),
    original_instruction_sites: allExecuted.size, new_instruction_sites: allExecuted.size - baseExecuted.size, corpus_instruction_sites: corpus.instructions },
    maps, rows, failures, unexecuted_sites: corpus.sites.filter(s => !allExecuted.has(JSON.stringify(s))),
    original_map_digest: corpus.raw_map_digest, max_states: maxStates, catalog_context: m.catalogContext,
    base_executed_sites: [...baseExecuted].map(k => JSON.parse(k)),
    not_checked: ['Earned model forks, not original ARM VM execution or serialization roundtrip',
      'Closure covers inspect/choice/edge inputs in maze and late rooms34..51; acquired-item combinations and other normal-path scopes are separate',
      'Hotspots are proven by real hit testing of rectangle probes; this is not an exhaustive scan of every world-coordinate pixel',
      'Every original instruction is identified; unexecuted instruction sites remain explicitly listed by map, never silently counted reached'] };
}
const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
async function main() {
  let root = process.cwd(), output, maxStates = 10000; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const flag = args[i]; assert.ok(['--root', '--output', '--max-states'].includes(flag) && !flags.has(flag) && args[i + 1]); flags.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value); else maxStates = Number(value); }
  assert.ok(output && !existsSync(output) && Number.isInteger(maxStates) && maxStates >= 1 && maxStates <= 50000);
  const before = fingerprint(root), runnerBefore = sha(JSON.stringify(objectRunnerFiles())), started = performance.now();
  const review = await replayBranches(root, { maxStates }), after = fingerprint(root), runnerAfter = sha(JSON.stringify(objectRunnerFiles()));
  const result = { schema_version: 1, pack: 1, audit_kind: 'earned-model-branch-closure', full_pack_parity: 'NOT_PROVEN',
    status: before.fingerprint !== after.fingerprint || runnerBefore !== runnerAfter || !review.summary.closure_exhausted || review.failures.length ? 'INCOMPLETE' : 'MODEL_BRANCH_DOMAIN_REPLAYED',
    source_before: before, source_after: after, runner_sha256_before: runnerBefore, runner_sha256_after: runnerAfter,
    ...review, duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, failures: result.failures.slice(0, 10), failure_count: result.failures.length, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
