#!/usr/bin/env node
// Four small collision/persistence projections, with original ARM contracts.
// A closed declared projection is NOT command execution or whole-pack parity.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules, readMiniExitContract } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readNpcContract, npcAddress } from './rop1-npc-fast-audit.mjs';
import { authoredEventSources, residualEntries, nativeDispatchContract } from './rop1-residual-entry-review.mjs';
import { projectFlow } from './rop1-residual-flow-review.mjs';
import { CLOCK_FLOW, validateCallTrace } from './rop1-residual-timer-review.mjs';
import { collisionCases, COLLISION_CALLS } from './rop1-object-collision-cpu-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), WORKSPACE = resolve(HERE, '../..');
export const OBJECT_FLAGS = Object.freeze([15, 60, 61, 64, 117, 199]);
export function objectLanes() {
  const lane = (map, fn, flag, options, index, emptyMotions, zones = []) => ({ map, function: fn, flag,
    options: { ...options, objects: { sprites: [{ map, index, emptyMotions }], zones } } });
  return [
    lane(2, 16, 15, { ...CLOCK_FLOW, events: [...CLOCK_FLOW.events, 15], maxStates: 600000 }, 0, [1]),
    lane(15, 13, 61, { events: [60, 61, 64], quests: [] }, 0, [0, 1, 2], [{ map: 15, index: 5, condition: 0, offset: 70, event: 8 }]),
    lane(24, 21, 117, { events: [117], quests: [] }, 2, [1]),
    lane(28, 12, 199, { events: [199], quests: [] }, 0, [2]),
  ];
}
export function selectGeometry(m, corpus, geometry, lanes = objectLanes()) {
  assert.equal(geometry.original_map_digest, corpus.raw_map_digest);
  const cases = collisionCases(m, corpus, lanes.map(l => l.map));
  const selected = cases.filter(c => lanes.some(l => l.map === c.map && l.options.objects.sprites[0].index === c.index));
  const rows = selected.map(c => {
    const matches = geometry.rows.filter(g => g.map === c.map && g.index === c.index && g.motion === c.motion);
    assert.equal(matches.length, 1); const g = matches[0];
    for (const key of Object.keys(c)) assert.deepEqual(g[key], c[key], `Collision input drift: ${key}`);
    assert.equal(g.equal, true); assert.ok(g.native && ['x', 'y', 'w', 'h'].every(k => Number.isInteger(g.native[k])));
    return g;
  });
  for (const l of lanes) for (const motion of l.options.objects.sprites[0].emptyMotions) {
    const g = rows.find(g => g.map === l.map && g.motion === motion); assert.ok(g);
    assert.equal(g.frame_count, 1, 'First-frame evidence cannot exclude later animated colliders');
    assert.equal(g.collision_records.length, 4);
    assert.ok(g.collision_records.every(d => d.collisionA?.present === false && d.collisionB?.present === false));
    assert.equal(g.native_zero_extent, true); assert.equal(g.model_empty, true);
  }
  return rows;
}
export function persistenceCases(geometry) {
  return geometry.flatMap(g => [0, 1, 2].map(clear => ({ ...g, clear })));
}
const tokenCall = (opcode, operands) => ({ call: 'EventMgr_setObjScript', args: [opcode, { token_hex: Buffer.from(operands).toString('hex') }] });
function persistenceQuery(c) {
  return [{ read: { symbol: '_cAniObj', offset: c.index * 44, size: 44 } },
    { call: 'getSwitchNpc', args: [npcAddress(c.map, c.index).cell] },
    ...OBJECT_FLAGS.map(id => ({ call: 'getSwitchEvent', args: [id] })),
    ...COLLISION_CALLS.map(call => ({ call, args: [5, c.index] }))];
}
export function persistenceCommands(cases) {
  assert.ok(cases.length && cases.length <= 6);
  const out = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  for (const c of cases) {
    assert.ok([0, 1, 2].includes(c.clear) && c.motion >= 0 && c.motion <= 3);
    out.push({ call: 'initSwitch' }, { write: { symbol: '_cntClear', hex: Buffer.from([c.clear]).toString('hex') } },
      ...OBJECT_FLAGS.map(id => ({ call: 'setSwitchEvent', args: [id, 1] })),
      { call: 'onMsgLoadMap', args: [c.map] }, tokenCall(30, [c.index, c.motion]), ...persistenceQuery(c),
      { call: 'onMsgLoadMap', args: [0] }, { call: 'onMsgLoadMap', args: [c.map] }, ...persistenceQuery(c),
      { call: 'GameOver_initGame' }, { call: 'onMsgLoadMap', args: [16] }, { call: 'onMsgLoadMap', args: [c.map] }, ...persistenceQuery(c));
  }
  return out;
}
export function comparePersistence(cases, native) {
  validateCallTrace(persistenceCommands(cases).map(c => c.write ? { supplied_state: c.write } : c), native);
  const reads = native.observations.filter(o => o.read), values = native.observations.filter(o => ['getSwitchNpc', 'getSwitchEvent', ...COLLISION_CALLS].includes(o.call));
  const width = 1 + OBJECT_FLAGS.length + 4; assert.equal(reads.length, cases.length * 3); assert.equal(values.length, cases.length * 3 * width);
  const rows = []; let at = 0;
  for (const c of cases) for (const phase of ['live', 'reload', 'partial-retry-reload']) {
    const read = reads[at], buf = Buffer.from(read.hex, 'hex');
    assert.deepEqual(read.read, { symbol: '_cAniObj', offset: c.index * 44, size: 44 }); assert.equal(buf.length, 44);
    const obs = values.slice(at * width, ++at * width);
    const actual = { motion: buf.readInt32LE(36), stored: obs[0].r0, flags: obs.slice(1, 1 + OBJECT_FLAGS.length).map(o => o.r0),
      resource: buf.readInt32LE(4), rectangle: Object.fromEntries(['x', 'y', 'w', 'h'].map((k, i) => [k, obs[1 + OBJECT_FLAGS.length + i].r0 | 0])) };
    const expected = { motion: c.motion, stored: c.motion, flags: OBJECT_FLAGS.map(() => 1), resource: c.resource, rectangle: c.native };
    rows.push({ map: c.map, index: c.index, motion: c.motion, clear: c.clear, phase, actual, expected, equal: JSON.stringify(actual) === JSON.stringify(expected) });
  }
  return rows;
}
export function zoneCases(m, corpus) {
  const map = m.mapsJson.maps.find(m => m.id === 15), sources = authoredEventSources(map, corpus).filter(s => s.event === 8);
  assert.deepEqual(sources.map(s => s.kind), ['sprites', 'zone-assignment']);
  const setup = corpus.conditions.filter(s => s.map === 15 && s.code === 3); assert.equal(setup.length, 10);
  assert.ok(setup.every(s => s.chunk === 0)); assert.deepEqual(setup[5].operands, [52, 0, 121, 0, 12, 45, 8]);
  return [0, 1, 2].flatMap(motion => [0, 1, 2].map(show => ({ motion, show, setup: setup.map(s => s.operands),
    points: [42, 51, 52, 63, 64, 68].flatMap(x => [111, 120, 121, 127, 138, 146, 165, 166, 170].map(y => ({ x, y }))) })));
}
export function zoneCommands(cases) {
  assert.ok(cases.length && cases.length <= 9); const out = ROOM_BOOT.map(call => ({ call }));
  for (const c of cases) {
    out.push({ call: 'onMsgLoadMap', args: [15] });
    for (const operands of c.setup) out.push({ call: 'EventMgr_onConditions', args: [3, { token_hex: Buffer.from(operands).toString('hex') }] });
    out.push(tokenCall(30, [0, c.motion]), tokenCall(33, [6, 5, c.show]));
    for (const p of c.points) out.push({ call: 'Cursor_moveDirectX', args: [p.x] }, { call: 'Cursor_moveDirectY', args: [p.y] },
      { call: 'Cursor_CheckObject' }, { call: 'Cursor_getCurEvtNum' });
  }
  return out;
}
export function compareZones(cases, native) {
  validateCallTrace(zoneCommands(cases), native);
  const values = native.observations.filter(o => o.call === 'Cursor_getCurEvtNum');
  assert.equal(values.length, cases.reduce((n, c) => n + c.points.length, 0)); let at = 0;
  return cases.map(c => {
    const points = c.points.map(p => ({ ...p, native_event: values[at++].r0 | 0 }));
    // Every selected coordinate lies inside the original inclusive cursor/zone
    // overlap. Earlier objects are permissive, so visible must select C8 here.
    const expected = c.show === 1, matching = points.filter(p => (p.native_event === 8) === expected).length;
    return { motion: c.motion, show: c.show, points, expected_event8: expected, equal: matching === points.length };
  });
}
function projectedEarnedState(m, s, config) {
  return { map: s.mapId, event: null, clear: Math.min(2, s.game.clearCount),
    events: config.events.reduce((bits, e, i) => bits | m.state.getSwitchEvent(s.game, e) << i, 0),
    quests: config.quests.map(q => m.state.getSwitchQuest(s.game, q)), pending: null,
    ...(config.trackTimer ? { timerArmed: s.game.timer.running && s.game.timer.minutes > 0 } : {}),
    npc: config.objects.sprites.map(p => s.game.npcSwitches[String(p.map)]?.[p.index] ?? 0),
    zones: config.objects.zones.map(z => s.mapId === z.map && s.game.objShow[`6:${z.index}`] !== false) };
}
export async function reviewObjectProjections(root, baseline, geometry) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), lanes = objectLanes();
  assert.equal(baseline.original_map_digest, corpus.raw_map_digest);
  assert.equal(baseline.summary.remaining_unexecuted, baseline.unexecuted_sites.length);
  const entries = residualEntries(m, corpus, baseline.unexecuted_sites), selected = selectGeometry(m, corpus, geometry, lanes);
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const contract = nativeDispatchContract(bytes), npcContract = readNpcContract(bytes), mini = readMiniExitContract(bytes);
  const { plans, prefix, inputs } = await readEndingPlans(root), rows = [];
  for (const lane of lanes) {
    assert.ok(!mini.success_flags.some(f => lane.options.events.includes(f)) && !lane.options.events.includes(110));
    const entry = entries.find(e => e.map === lane.map && e.function === lane.function); assert.ok(entry);
    const flow = projectFlow(m, corpus, lane.options), idleKeys = new Set(flow.states.filter(n => n.state.event === null).map(n => JSON.stringify(n.state)));
    let idleChecks = 0, targetChecks = 0; const routes = [];
    for (let id = 0; id < 18; id++) {
      const replay = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s) {
        if (!m.actions.isRoomIdle(s.snapshot())) return;
        const state = projectedEarnedState(m, s, flow.config);
        assert.ok(idleKeys.has(JSON.stringify(state)), `Object projection omitted earned idle ${JSON.stringify(state)}`); idleChecks++;
        if (s.mapId === lane.map) targetChecks++;
      } }); assert.equal(replay.review, null); routes.push({ ending: id, actions: replay.rows.length });
    }
    const digest = createHash('sha256'); for (const node of flow.states) digest.update(JSON.stringify(node)).update('\n');
    const targetIdle = (flow.idle_states[lane.map] ?? []).map(i => flow.states[i].state);
    const classes = [...new Set(targetIdle.map(s => JSON.stringify({ flag: s.events >> flow.config.events.indexOf(lane.flag) & 1, npc: s.npc, zones: s.zones })))].map(v => JSON.parse(v));
    rows.push({ map: lane.map, function: lane.function, residual_sites: entry.sites, incoming: entry.incoming, config: flow.config, summary: flow.summary,
      graph_sha256: digest.digest('hex'), graph_format: 'JSON.stringify each {state,parent,via} node plus LF in discovery order',
      reachable_functions: Object.keys(flow.function_states).sort(), target_idle_classes: classes, routes,
      earned_idle_checks: idleChecks, earned_target_idle_checks: targetChecks, projected_reachable: !!flow.function_states[`${lane.map}/${lane.function}`]?.length });
    console.log(JSON.stringify({ phase: 'object-flow', map: lane.map, summary: flow.summary, reachable: rows.at(-1).projected_reachable, earned_idle_checks: idleChecks }));
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { rows, selected_geometry: selected, original_map_digest: corpus.raw_map_digest, native_contract: contract,
    npc_contract_spans: npcContract.reviewed, mini_exit_contract: mini, input_sha256: Object.fromEntries(inputs), zone_cases: zoneCases(m, corpus),
    collision_contract_spans: [[0x2ff8c, 100], [0x30510, 0x374], [0x384ac, 348], [0x3e274, 0x138]].map(([address, size]) => ({ address, size, sha256: sha(npcContract.native.read(address, size)) })) };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
export function objectRunnerFiles(directory = HERE) {
  // run-native-elf --probe chooses Python and exits before native_elf.py.
  // The disassembler is not imported/executed by any path of this audit.
  // Keep every other tool, including this file, the launcher and CPU runner.
  return Object.fromEntries(readdirSync(directory, { withFileTypes: true })
    .filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name) && e.name !== 'native_elf.py').map(e => e.name).sort()
    .map(p => [p, sha(readFileSync(resolve(directory, p)))]));
}
export function validateImportedCpu(report, job, raw, expected) {
  assert.equal(report.audit_kind, 'object-refined-residual-flow'); assert.equal(report.pack, 1);
  assert.ok(['INCOMPLETE', 'DECLARED_OBJECT_PROJECTIONS_AND_CPU_CONTRACT_MATCHED'].includes(report.status));
  // A directory-fingerprint drift may invalidate the aggregate, but may not
  // hide a failed command/comparison. Re-run the current comparator below.
  assert.equal(report.error, null); assert.equal(job.error, null);
  assert.equal(report.source_before.fingerprint, expected.source); assert.equal(report.source_after.fingerprint, expected.source);
  assert.equal(report.geometry.sha256, expected.geometry); assert.equal(job.kind, expected.kind);
  assert.equal(job.status, 'CALLS_RETURNED'); assert.equal(raw.status, 'CALLS_RETURNED');
  assert.equal(job.guest_sha256, expected.guest); assert.equal(raw.guest_sha256, expected.guest);
  assert.deepEqual(raw.runtime_before, raw.runtime_after); assert.deepEqual(job.runtime, raw.runtime_before);
  assert.ok(Object.keys(raw.runtime_before.files).length > 0);
  for (const [file, digest] of Object.entries(raw.runtime_before.files)) assert.equal(sha(readFileSync(file)), digest, 'Imported CPU runtime drift');
  if (job.commands_sha256 !== undefined) assert.equal(job.commands_sha256, expected.commands);
}
async function main() {
  let root = process.cwd(), baseline, output, reuse, geometryIndex = resolve(WORKSPACE, 'docs/rop1-collision-evidence-2026-09-23.json');
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--baseline', '--output', '--geometry-index', '--reuse-native'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--baseline') baseline = p; else if (k === '--output') output = p; else if (k === '--reuse-native') reuse = p; else geometryIndex = p; }
  assert.ok(baseline && output && !existsSync(output));
  const started = performance.now(), before = fingerprint(root), runnerFiles = objectRunnerFiles(), runner = sha(JSON.stringify(runnerFiles)), baselineBytes = readFileSync(baseline), indexBytes = readFileSync(geometryIndex);
  const reuseBytes = reuse ? readFileSync(reuse) : null, previous = reuseBytes ? JSON.parse(reuseBytes) : null;
  const base = JSON.parse(baselineBytes), index = JSON.parse(indexBytes), geometryPath = resolve(WORKSPACE, index.collision.path), geometryBytes = readFileSync(geometryPath), geometry = JSON.parse(geometryBytes);
  assert.equal(base.source_fingerprint, before.fingerprint); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  assert.equal(sha(geometryBytes), index.collision.sha256); assert.equal(index.source_fingerprint, before.fingerprint);
  assert.equal(geometry.source_before.fingerprint, before.fingerprint); assert.equal(geometry.source_after.fingerprint, before.fingerprint);
  assert.equal(geometry.runner_sha256_before, geometry.runner_sha256_after); assert.deepEqual(geometry.errors, []);
  const guest = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  let review, error = null; const jobs = [];
  try {
    review = await reviewObjectProjections(root, base, geometry);
    const cases = persistenceCases(review.selected_geometry), chunks = [];
    for (let i = 0; i < cases.length; i += 6) chunks.push({ kind: 'persistence', cases: cases.slice(i, i + 6), commands: persistenceCommands, compare: comparePersistence });
    chunks.push({ kind: 'zone', cases: review.zone_cases, commands: zoneCommands, compare: compareZones }); let next = 0;
    if (previous) assert.equal(previous.jobs.length, chunks.length, 'Imported CPU partition differs');
    await Promise.all([0, 1].map(async () => { while (next < chunks.length) {
      const i = next++, chunk = chunks[i], path = previous ? previous.jobs[i].path : `${output}.native-${i}.json`;
      const commands = chunk.commands(chunk.cases), commandSha = sha(JSON.stringify(commands));
      const job = { kind: chunk.kind, path, commands_sha256: commandSha, rows: [], error: null }; jobs[i] = job;
      try {
        let native;
        if (previous) {
          const bytes = readFileSync(path); assert.equal(sha(bytes), previous.jobs[i].sha256, 'Imported CPU artifact drift'); native = JSON.parse(bytes);
          validateImportedCpu(previous, previous.jobs[i], native, { source: before.fingerprint, geometry: sha(geometryBytes), kind: chunk.kind, guest: guest.sha256, commands: commandSha });
          job.reused_from = { report: reuse, report_sha256: sha(reuseBytes), artifact_sha256: sha(bytes),
            input_binding: previous.jobs[i].commands_sha256 ? 'command-digest-and-current-output-comparator' : 'legacy-output-revalidated-by-current-ordered-call-and-state-readback-comparator' };
        } else native = await runCpuJob(root, commands, path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: native.status, guest_sha256: native.guest_sha256, runtime: native.runtime_before });
        assert.equal(native.guest_sha256, guest.sha256); assert.deepEqual(native.runtime_before, native.runtime_after);
        job.rows = chunk.compare(chunk.cases, native);
      } catch (e) { job.error = e.stack; }
      console.log(JSON.stringify({ phase: 'object-native', index: i, kind: chunk.kind, rows: job.rows.length, differences: job.rows.filter(r => !r.equal).length, error: job.error }));
    } }));
    assert.ok(jobs.every(j => !j.error && j.rows.every(r => r.equal)), 'Original object evidence incomplete or contradicts projection');
  } catch (e) { error = e.stack; }
  const after = fingerprint(root), runnerFilesAfter = objectRunnerFiles(), runnerAfter = sha(JSON.stringify(runnerFilesAfter));
  const sealFailures = [];
  if (before.fingerprint !== after.fingerprint) sealFailures.push('source-drift');
  if (runner !== runnerAfter) sealFailures.push('used-runner-drift');
  if (sha(baselineBytes) !== sha(readFileSync(baseline)) || sha(indexBytes) !== sha(readFileSync(geometryIndex)) || sha(geometryBytes) !== sha(readFileSync(geometryPath))) sealFailures.push('input-drift');
  if (reuse && sha(reuseBytes) !== sha(readFileSync(reuse))) sealFailures.push('import-report-drift');
  for (const job of jobs) if (job.sha256 && sha(readFileSync(job.path)) !== job.sha256) sealFailures.push('cpu-artifact-drift');
  const sealed = !error && !sealFailures.length;
  const report = { schema_version: 1, pack: 1, audit_kind: 'object-refined-residual-flow', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_OBJECT_PROJECTIONS_AND_CPU_CONTRACT_MATCHED' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_sha256_before: runner, runner_sha256_after: runnerAfter, runner_files_before: runnerFiles, runner_files_after: runnerFilesAfter,
    runner_scope: 'All audit-tool JS/Python files except unused native_elf.py; --probe launcher and CPU runner remain included',
    baseline: { path: baseline, sha256: sha(baselineBytes) },
    geometry: { path: geometryPath, sha256: sha(geometryBytes), index: geometryIndex, index_sha256: sha(indexBytes) }, ...review, jobs, error, seal_failures: sealFailures,
    summary: { target_functions: review?.rows.length ?? 0, target_sites: review?.rows.reduce((n, r) => n + r.residual_sites.length, 0) ?? 0,
      no_path_sites: review?.rows.filter(r => !r.projected_reachable).reduce((n, r) => n + r.residual_sites.length, 0) ?? 0,
      execution_credit: 0, persistence_comparisons: jobs.filter(j => j.kind === 'persistence').reduce((n, j) => n + j.rows.length, 0),
      zone_points: jobs.filter(j => j.kind === 'zone').reduce((n, j) => n + j.rows.reduce((k, r) => k + r.points.length, 0), 0) },
    limits: ['Four independent conservative finite projections, not one full native state graph or command execution.',
      'Only declared persistent sprite cells and one unconditional entry zone are spatially gated; all other geometry, inventory and unknown predicates are relaxed.',
      'All excluded sprite motions have exactly one frame and no A/B collision in all four directions. Nonempty animated motion0 in map2 is not excluded.',
      'Native jobs supply loader, op30/op33, flag and clear inputs. They verify persistence/reset/selection, not normal native story reachability.',
      'Clear tier is fixed within each graph; cross-profile or changed-clear save combinations are outside this closure.',
      'Normal save/load restores an already reachable state under the prior contract; malformed saves, indirect native entry, OS, pixels and audible output remain separate.'],
    duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: report.status, summary: report.summary, error, duration_ms: report.duration_ms })); process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
