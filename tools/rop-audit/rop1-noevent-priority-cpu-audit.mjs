#!/usr/bin/env node
// Full ORIGINAL cursor target selection on earned model layouts. Native layout
// setup is supplied through original setters; this is NOT a native playthrough.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { stepContinuation } from './rop1-earned-continuations-review.mjs';
import { choiceStateKey } from './rop1-earned-actions-review.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), WORKSPACE = resolve(HERE, '../..');
const COL = Object.freeze({ dx: -4, dy: -4, w: 14, h: 14 });
export const QUERY_CALLS = ['getCursorX', 'getCursorY', 'getCursorColX', 'getCursorColY', 'getCursorColW', 'getCursorColH', 'Cursor_GetCurCanMoveEdge', 'Cursor_getCurEvtNum'];
export function signedOverlap(point, rect) {
  return rect.w !== 0 && rect.h !== 0 && rect.x + rect.w >= point.x + COL.dx
    && rect.x <= point.x + COL.dx + COL.w && rect.y + rect.h >= point.y + COL.dy
    && rect.y <= point.y + COL.dy + COL.h;
}
export function blockerHalo(rect, dims, halo = 1) {
  assert.ok(Number.isInteger(halo) && halo >= 0 && halo <= 2);
  assert.ok(['x', 'y', 'w', 'h'].every(k => Number.isInteger(rect[k])));
  assert.ok(Number.isInteger(dims.w) && Number.isInteger(dims.h));
  if (rect.w === 0 || rect.h === 0) return [];
  const xs = [Math.max(4, rect.x - COL.dx - COL.w - halo), Math.min(dims.w - 10, rect.x + rect.w - COL.dx + halo)];
  const ys = [Math.max(4, rect.y - COL.dy - COL.h - halo), Math.min(dims.h - 10, rect.y + rect.h - COL.dy + halo)];
  const points = [];
  for (let x = xs[0]; x <= xs[1]; x++) for (let y = ys[0]; y <= ys[1]; y++) points.push({ x, y });
  return points;
}
export async function collectNoeventCases(root, geometry, endingIds = Array.from({ length: 18 }, (_, i) => i)) {
  assert.ok(endingIds.length && new Set(endingIds).size === endingIds.length && endingIds.every(id => Number.isInteger(id) && id >= 0 && id < 18));
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  assert.equal(geometry.original_map_digest, corpus.raw_map_digest);
  const geo = new Map(geometry.rows.map(r => [`${r.map}/${r.index}/${r.motion}`, r])); assert.equal(geo.size, geometry.rows.length);
  const cases = new Map(), represented = new Set(), routes = [], valid = new Set(corpus.sites.map(i => JSON.stringify(i)));
  let idleVisits = 0, discoveryPoints = 0;
  for (const id of endingIds) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      const snap = s.snapshot(); if (!m.actions.isRoomIdle(snap) || snap.cursorVisible === false || s.game.cursorVisible === false) return;
      idleVisits++; const map = s.mapsById.get(s.mapId), layout = m.actions.resolveSceneLayout(map, snap);
      for (const p of layout.sprites) {
        if (p.eventId !== null || !p.visible) continue;
        const key = `${s.mapId}/${p.index}/${p.seq}`, g = geo.get(key); assert.ok(g, 'Missing original collision observation');
        represented.add(key); const base = g.native, authored = map.sprites[p.index];
        const rect = { ...base, x: base.x + p.x - authored.x, y: base.y + p.y - authored.y };
        if (cases.has(key)) continue;
        let witness;
        for (const world of blockerHalo(rect, snap.viewport.dims, 0)) {
          discoveryPoints++; const hit = m.actions.hitTest(world, snap, map, m.sprites);
          if (!hit || hit.kind === 'door' || hit.kind === 'sprite' && hit.index < p.index) continue;
          if (m.actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, ...world } })) continue;
          witness = { world, hit }; break;
        }
        if (!witness) continue;
        const before = choiceStateKey(s), action = stepContinuation(m, s, { kind: 'inspect', clear: true, ...witness });
        assert.equal(choiceStateKey(s), before, 'The real earned seed must not change');
        assert.equal(action.detail.dispatched, true); assert.ok(action.executed.length && action.executed.every(i => valid.has(JSON.stringify(i))));
        const probes = blockerHalo(rect, snap.viewport.dims).filter(world => !m.actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, ...world } }))
          .map(world => ({ world, model_hit: m.actions.hitTest(world, snap, map, m.sprites), in_original_box: signedOverlap(world, rect) }));
        cases.set(key, { key, source, map: s.mapId, blocker: p, native_rectangle: rect, layout, raw_doors: snap.doors, edge_map: snap.edgeMap,
          witness: { ...witness, input: 'clear use, inspect at world coordinate', executed: action.executed, trace: action.trace, terminal: action.terminal }, probes });
      }
    } });
    assert.equal(r.review, null, `Strict route ${id} must finish`); routes.push({ ending: id, actions: r.rows.length });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h), 'Route plan drift');
  return { original_map_digest: corpus.raw_map_digest, input_sha256: Object.fromEntries(inputs), routes, idle_visits: idleVisits,
    represented_noevent_motions: [...represented], discovery_points: discoveryPoints, cases: [...cases.values()] };
}
function queryCommands(world) {
  return [{ call: 'Cursor_moveDirectX', args: [world.x] }, { call: 'Cursor_moveDirectY', args: [world.y] },
    ...QUERY_CALLS.slice(0, 6).map(call => ({ call })), { call: 'Cursor_CheckMapEdge' }, { call: 'Cursor_GetCurCanMoveEdge' },
    { call: 'Cursor_CheckObject' }, { call: 'Cursor_getCurEvtNum' }];
}
export function noeventCommands(cases) {
  assert.ok(cases.length && cases.length <= 3);
  const commands = ROOM_BOOT.map(call => ({ call })); commands.push({ watch: 'EventMgr_OnEventMsgOkKey' }); let prior;
  for (const c of cases) {
    assert.equal(c.blocker.eventId, null); assert.equal(c.blocker.visible, true); assert.ok(c.probes.length);
    const zoneKey = JSON.stringify([c.map, c.layout.zones]);
    if (zoneKey !== prior) {
      commands.push({ call: 'onMsgLoadMap', args: [c.map] });
      for (const [index, z] of c.layout.zones.entries()) commands.push({ call: 'EvtObject_makeZoneObj', args: [z.x, z.y, z.w, z.h, z.eventId] }, { call: 'Objects_setShow', args: [6, index, Number(z.enabled)] });
      prior = zoneKey;
    }
    commands.push({ call: 'Cursor_InitCursorValue' }, { call: 'EventMgr_initEdgeMap' });
    assert.equal(c.edge_map.length, 4);
    for (const [slot, event] of c.edge_map.entries()) {
      assert.ok(Number.isInteger(event) && event >= -128 && event <= 255);
      commands.push({ call: 'EventMgr_onConditions', args: [0, { token_hex: Buffer.from([slot, event]).toString('hex') }] });
    }
    commands.push({ read: { symbol: '_idxEdgeMap', size: 4 } });
    for (const p of c.layout.sprites) commands.push({ call: 'Objects_moveXY', args: [5, p.index, p.x, p.y] },
      { call: 'AniObject_SetMotion', args: [p.index, p.seq] }, { call: 'Objects_setShow', args: [5, p.index, Number(p.visible)] });
    for (const [index, d] of c.layout.doors.entries()) {
      assert.equal(c.raw_doors[index].imageIndex, -1, 'Image-door projection needs its own native review');
      commands.push({ call: 'Objects_moveXY', args: [4, index, d.x, d.y] }, { call: 'EvtObject_SetDoorWH', args: [index, d.w, d.h, d.state] });
    }
    commands.push({ read: { symbol: '_cAniObj', size: c.layout.sprites.length * 44 } });
    for (const p of c.probes) commands.push(...queryCommands(p.world));
    commands.push(...queryCommands(c.witness.world), { call: 'Cursor_doingOkKey' });
    // Counterfactual cause isolation only: hide this original object, leave all
    // other native objects unchanged, and test the very same coordinate.
    commands.push({ call: 'Objects_setShow', args: [5, c.blocker.index, 0] }, ...queryCommands(c.witness.world));
  }
  assert.ok(commands.length <= 50000); return commands;
}
export function compareNoeventResults(cases, result) {
  assert.equal(result.status, 'CALLS_RETURNED');
  const events = result.observations.filter(o => QUERY_CALLS.includes(o.call)), reads = result.observations.filter(o => o.read);
  assert.equal(reads.length, cases.length * 2); let at = 0;
  const query = world => {
    const obs = events.slice(at, at += QUERY_CALLS.length); assert.deepEqual(obs.map(o => o.call), QUERY_CALLS);
    assert.ok(obs.every(o => Number.isInteger(o.r0) && o.r0 >= 0 && o.r0 <= 0xffffffff));
    const [x, y, cx, cy, w, h, edge, selected] = obs.map(o => o.r0 | 0);
    assert.deepEqual([x, y, cx, cy, w, h, edge], [world.x, world.y, world.x + COL.dx, world.y + COL.dy, COL.w, COL.h, 0], 'Actual native cursor/edge/shape must agree');
    assert.ok(selected === -999 || selected >= 0 && selected <= 255, 'Unexpected native event sentinel'); return selected;
  };
  const rows = cases.map((c, ci) => {
    assert.equal(reads[ci * 2].read.symbol, '_idxEdgeMap'); assert.equal(reads[ci * 2].hex, Buffer.from(c.edge_map).toString('hex'));
    assert.equal(reads[ci * 2 + 1].read.symbol, '_cAniObj'); const bytes = Buffer.from(reads[ci * 2 + 1].hex, 'hex'); assert.equal(bytes.length, c.layout.sprites.length * 44);
    for (const p of c.layout.sprites) {
      const start = p.index * 44;
      assert.deepEqual([bytes.readInt16LE(start), bytes.readInt16LE(start + 2), bytes.readInt32LE(start + 4), bytes[start + 16], bytes.readInt32LE(start + 28), bytes.readInt32LE(start + 36)],
        [p.x, p.y, p.resourceId, Number(p.visible), p.eventId ?? -999, p.seq], 'Native object projection must match the earned layout');
    }
    const points = c.probes.map(p => { const selected = query(p.world), model = p.model_hit?.eventId ?? -999; return { ...p, native_event: selected, equal: selected === model }; });
    const witnessEvent = query(c.witness.world), hiddenEvent = query(c.witness.world);
    const differences = points.filter(p => !p.equal);
    return { key: c.key, points, summary: { probes: points.length, differences: differences.length, equal: points.length - differences.length,
      original_rejects_web_target: differences.filter(p => p.native_event === -999 && p.model_hit !== null).length },
      witness_native_event: witnessEvent, counterfactual_hidden_native_event: hiddenEvent, counterfactual_matches_web: hiddenEvent === c.witness.hit.eventId };
  });
  assert.equal(at, events.length, 'No unassociated CPU outputs');
  assert.equal(result.observations.filter(o => o.call === 'Cursor_doingOkKey').length, cases.length);
  assert.equal(result.observations.filter(o => o.watch === 'EventMgr_OnEventMsgOkKey').length, 1);
  assert.ok(result.observed_calls.every(o => o.name === 'EventMgr_OnEventMsgOkKey'));
  return { rows, native_ok_dispatches: result.observed_calls };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, index = resolve(WORKSPACE, 'docs/rop1-collision-evidence-2026-09-23.json'); const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--geometry-index'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const value = resolve(args[++i]); if (k === '--root') root = value; else if (k === '--output') output = value; else index = value; }
  assert.ok(output && !existsSync(output)); const before = fingerprint(root), runner = runnerDigest(), started = performance.now();
  const indexBytes = readFileSync(index), seal = JSON.parse(indexBytes), geometryPath = resolve(WORKSPACE, seal.collision.path), geometryBytes = readFileSync(geometryPath), geometry = JSON.parse(geometryBytes);
  assert.equal(sha(geometryBytes), seal.collision.sha256); assert.equal(seal.source_fingerprint, before.fingerprint); assert.equal(geometry.source_before.fingerprint, before.fingerprint); assert.equal(geometry.source_after.fingerprint, before.fingerprint);
  assert.equal(geometry.runner_sha256_before, geometry.runner_sha256_after); assert.deepEqual(geometry.errors, []); assert.equal(geometry.rows.length, geometry.summary.planned_comparisons);
  const native = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const contract = { guest_sha256: native.sha256, spans: [[0x30510, 0x374], [0x309e4, 0xac], [0x3a6b4, 0xc8], [0x2ff8c, 132]].map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
  const plan = await collectNoeventCases(root, geometry); assert.ok(plan.cases.length, 'No candidate cases in these real input plans');
  console.log(JSON.stringify({ phase: 'earned-cases', idle_visits: plan.idle_visits, cases: plan.cases.length, probes: plan.cases.reduce((n, c) => n + c.probes.length, 0) }));
  const chunks = []; for (let i = 0; i < plan.cases.length; i += 3) chunks.push(plan.cases.slice(i, i + 3));
  const jobs = Array(chunks.length), results = Array(chunks.length), errors = []; let next = 0;
  await Promise.all([0, 1].map(async () => { while (next < chunks.length) {
    const i = next++, file = `${output}.native-${i}.json`;
    try {
      const r = await runCpuJob(root, noeventCommands(chunks[i]), file); results[i] = compareNoeventResults(chunks[i], r);
      jobs[i] = { path: file, sha256: sha(readFileSync(file)), status: r.status, guest_sha256: r.guest_sha256, runtime: r.runtime_before, cases: chunks[i].map(c => c.key) };
      console.log(JSON.stringify({ phase: 'native', chunk: i, cases: chunks[i].length, differences: results[i].rows.reduce((n, r) => n + r.summary.differences, 0) }));
    } catch (error) { errors.push({ chunk: i, error: error.message }); jobs[i] = { path: file, sha256: existsSync(file) ? sha(readFileSync(file)) : null, status: 'INCOMPLETE' }; }
  } }));
  const rows = results.flatMap(r => r?.rows ?? []), differences = rows.reduce((n, r) => n + r.summary.differences, 0), after = fingerprint(root), runnerAfter = runnerDigest();
  const sealed = !errors.length && rows.length === plan.cases.length && before.fingerprint === after.fingerprint && runner === runnerAfter && sha(indexBytes) === sha(readFileSync(index)) && sha(geometryBytes) === sha(readFileSync(geometryPath));
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-cursor-priority-on-earned-noevent-layouts', full_pack_parity: 'NOT_PROVEN',
    status: !sealed ? 'INCOMPLETE' : differences ? 'DIFFERENCES_FOUND' : 'DECLARED_PRIORITY_DOMAIN_MATCHED',
    source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter,
    geometry_input: { path: geometryPath, sha256: sha(geometryBytes), index_sha256: sha(indexBytes) }, native_contract: contract,
    ...plan, native_jobs: jobs, errors, rows, native_ok_dispatches: results.flatMap(r => r?.native_ok_dispatches ?? []),
    summary: { cases: plan.cases.length, compared_cases: rows.length, probes: rows.reduce((n, r) => n + r.summary.probes, 0), differences,
      counterfactual_controls_matching: rows.filter(r => r.counterfactual_matches_web).length, native_ok_dispatches: results.reduce((n, r) => n + (r?.native_ok_dispatches.length ?? 0), 0) },
    not_checked: ['Normal web-model input paths earn layouts; original setters project them into ARM, not a fresh native route',
      'First witnessed layout for each map/object/motion; every integer cursor coordinate in its collision box plus one-pixel halo, excluding enabled edges',
      'Candidate discovery uses earlier original geometry observations; this is not every target, every route or full input-space closure',
      'Original Cursor_CheckObject scans all configured targets and original Cursor_doingOkKey is called only at representative blocked points',
      'Hidden-object counterfactual controls isolate the cause and earn no story coverage; browser/OS timing and final rendered frames are separate'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: result.status, summary: result.summary, errors, duration_ms: result.duration_ms }));
  process.exitCode = !sealed ? 2 : differences ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
