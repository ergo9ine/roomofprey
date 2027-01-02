#!/usr/bin/env node
// Distinguish authored clock rearming from supplied warm-load boundaries.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { reviewEarnedProfiles } from './rop1-save-profile-review.mjs';
import { objectRunnerFiles } from './rop1-residual-object-review.mjs';
import { projectFlow } from './rop1-residual-flow-review.mjs';
import { CLOCK_FLOW, timerFields, validateCallTrace } from './rop1-residual-timer-review.mjs';
import { readClockContract } from './rop1-clock-lifecycle-fast-audit.mjs';
import { checkpointContext, checkpointMemory } from './rop1-checkpoint-fast-audit.mjs';
import { ROP1_HOST_FILES } from './pack-config.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
const HERE = dirname(fileURLToPath(import.meta.url));
export const TIMER_FLOW = { ...CLOCK_FLOW, objects: { sprites: [], zones: [] }, observeOpcodes: [22] };
export function timerLoadCases() {
  return [{ minutes: 0, elapsed: 0 }, ...[5, 10].flatMap(minutes => [0, 4000].map(elapsed => ({ minutes, elapsed })))];
}
const op22 = minutes => ({ call: 'EventMgr_setParam1', args: [22, { token_hex: Buffer.from([minutes]).toString('hex') }] });
const readTimer = () => ({ read: { symbol: 'mainFrame', offset: 8, size: 56 } });
export function timerLoadCommands(c) {
  assert.ok(timerLoadCases().some(x => JSON.stringify(x) === JSON.stringify(c)));
  const commands = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  commands.push(...['GameFrame_ReleaseRes', 'GameFrame_loadTimer', 'GameData_LoadGame', 'GameFrame_TimerOff', 'GameFrame_TimerOn'].map(watch => ({ watch })),
    { call: 'onMsgLoadMap', args: [17] }, { clock_ms: 100000 }, op22(c.minutes), { clock_ms: 100000 + c.elapsed },
    { call: 'GameFrame_TimerPause', args: [1] }, { call: 'GameData_SaveGame' }, readTimer());
  for (const [i, mode] of ['direct-warm', 'off-control', 'released-resources'].entries()) {
    const start = 200000 + i * 20000;
    commands.push({ call: 'GameFrame_TimerOff' }, { clock_ms: start }, op22(10), { clock_ms: start + 7000 }, { call: 'GameFrame_TimerPause', args: [1] });
    if (mode === 'off-control') commands.push({ call: 'GameFrame_TimerOff' });
    if (mode === 'released-resources') commands.push({ call: 'GameFrame_ReleaseRes' }, { call: 'loadGameEtc' }, { call: 'Cursor_loadCursor' });
    commands.push(readTimer(), { call: 'GameData_LoadGame' }, readTimer());
  }
  return commands;
}
export function compareTimerLoad(c, native) {
  validateCallTrace(timerLoadCommands(c), native);
  const reads = native.observations.filter(o => o.read); assert.equal(reads.length, 7);
  assert.ok(reads.every(o => JSON.stringify(o.read) === JSON.stringify(readTimer().read)));
  const saved = timerFields(reads[0].hex), remaining = c.minutes * 60000 - c.elapsed;
  assert.equal(saved.limit, c.minutes * 60000); assert.equal(saved.accumulated, c.elapsed); assert.equal(saved.paused, Number(c.minutes > 0));
  const watched = [{ name: c.minutes ? 'GameFrame_TimerOn' : 'GameFrame_TimerOff', ...(c.minutes ? { args: [c.minutes * 60000, 0] } : {}) }];
  const rows = ['direct-warm', 'off-control', 'released-resources'].map((mode, i) => {
    watched.push({ name: 'GameFrame_TimerOff' }, { name: 'GameFrame_TimerOn', args: [600000, 0] });
    if (mode === 'released-resources') watched.push({ name: 'GameFrame_ReleaseRes' });
    if (mode !== 'direct-warm') watched.push({ name: 'GameFrame_TimerOff' });
    watched.push({ name: 'GameData_LoadGame' }, { name: 'GameFrame_loadTimer', args: [remaining, 0] });
    if (remaining > 0) watched.push({ name: 'GameFrame_TimerOn', args: [remaining, 0] });
    const before = timerFields(reads[1 + i * 2].hex), after = timerFields(reads[2 + i * 2].hex);
    const warm = mode === 'direct-warm';
    const simplify = t => ({ limit: t.limit, accumulated: t.accumulated, paused: t.paused, armed: t.image !== 0 });
    assert.deepEqual(simplify(before), warm ? { limit: 600000, accumulated: 7000, paused: 1, armed: true }
      : { limit: 0, accumulated: 0, paused: 0, armed: false });
    const expected = { limit: remaining || (warm ? 600000 : 0), accumulated: warm ? 7000 : 0,
      paused: Number(remaining > 0 || warm), armed: remaining > 0 || warm };
    return { ...c, mode, saved_remaining: remaining, before, after, expected, actual: simplify(after),
      native_remaining: after.limit - after.accumulated, contract_equal: JSON.stringify(simplify(after)) === JSON.stringify(expected) };
  });
  assert.deepEqual(native.observed_calls.map(c => ({ name: c.name,
    ...(['GameFrame_TimerOn', 'GameFrame_loadTimer'].includes(c.name) ? { args: c.args.slice(0, 2) } : {}) })), watched);
  return rows;
}
export async function webTimerLoads(root, cases) {
  const load = p => import(pathToFileURL(resolve(root, p)).href);
  const [core, saves, profile, stateModule, optionsSaves] = await Promise.all([
    'src/packs/rop1/application/vm.js', 'src/packs/rop1/application/saves.js', 'src/storage/profile.js',
    'src/packs/rop1/adapters/state.js', 'src/packs/rop1/adapters/options-saves.js',
  ].map(load));
  // The Pack-1 host is the modular corpus (index + host lanes), not a
  // single-file app entry. Every target below is a real repository file.
  const corpus = ROP1_HOST_FILES.map(name => ({ name, bytes: readFileSync(resolve(root, name)) }));
  const context = checkpointContext(), rows = [];
  for (const c of cases) for (const mode of ['direct-warm', 'off-control', 'released-resources']) {
    const storage = checkpointMemory(), host = stateModule.createRop1HostContextBase();
    host.storage = storage;
    // Frozen monotonic clock: the load interval must bank exactly 0 ms.
    host.gameTouchClock = () => 1000000;
    host.state.assets.mapsJsonRaw = context.mapsJson;
    host.state.assets.spritesJsonRaw = context.spritesJson;
    host.state.assets.imageDimensions = context.imageDimensions;
    host.state.assets.maps = new Map(context.mapsJson.maps.map(map => [map.id, map]));
    host.state.assets.fingerprint = 'controlled-timer-audit';
    host.state.screen.screen = 'game';
    // Prior clock boundaries retained from the former checkpoint fixture:
    // direct-warm starts paused on 593000 ms, the controls start at zero.
    host.state.timers.timerRun = {
      running: false, endsAt: 0, remainingMs: mode === 'direct-warm' ? 593000 : 0, minutes: 1,
    };
    const session = new core.GameSession(context);
    session.enterMap(110);
    assert.equal(session.wait, null);
    host.state.session.session = session;
    host.state.session.request = host.gate.issue();
    host.state.session.characterData = undefined;
    host.state.session.profile = profile.loadProfile(storage);
    host.state.session.retainedNativeUseData = [-1, -1, -1];
    const noop = () => {};
    host.api.terminalBlocksSessionReplacement = () => false;
    host.api.notify = noop;
    host.api.showFrameError = noop;
    host.api.hideFrameError = noop;
    host.api.menuUiText = (_id, fallback) => fallback;
    host.api.swapSession = (next) => {
      host.state.session.session = next;
      host.state.session.request = host.gate.issue();
      host.state.session.lastSnap = next.snapshot();
    };
    optionsSaves.installRop1OptionsSavesLane(host);
    // Controlled empty-map host fixture, not an earned story. Only the actual
    // save envelope/loadFromSlot countdown transport is compared in this lane.
    saves.saveGame(storage, saves.RUN_SLOT, session, { timerRemainingMs: c.minutes * 60000 - c.elapsed });
    const loaded = host.api.loadFromSlot(saves.RUN_SLOT);
    assert.notEqual(loaded, 'stale', 'Pack-1 host load must not be superseded by a later request');
    const run = host.state.timers.timerRun;
    rows.push({ ...c, mode, remaining: run.remainingMs, paused: !run.running, map: host.state.session.session.mapId });
  }
  return { rows, host_function_sha256: sha(corpus.map(({ name, bytes }) => `${name}:${sha(bytes)}`).join('\n')),
    host_corpus_files: corpus.map(({ name }) => name) };
}
export async function reviewTimerArming(root, base) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), flow = projectFlow(m, corpus, TIMER_FLOW);
  const sites = corpus.sites.filter(s => s.opcode === 22);
  assert.deepEqual(sites.map(s => [s.map, s.chunk, s.offset, s.operands[0]]), [[17, 14, 161, 10], [17, 26, 118, 5], [17, 27, 131, 5], [21, 7, 41, 0]]);
  assert.equal(flow.instruction_states.length, sites.length);
  const timers = flow.instruction_states.map(r => ({ ...r, armed_predecessors: r.states.filter(s => s.state.timerArmed).length }));
  const { plans, prefix, inputs } = await readEndingPlans(root), direct = [];
  const proto = m.core.GameSession.prototype, original = proto.execute; let context;
  proto.execute = function(frame, ins) {
    if (ins.opcode === 22) {
      const site = sites.find(s => s.map === this.mapId && s.chunk === frame.id && s.offset === ins.offset); assert.ok(site);
      const state = { clear: Math.min(2, this.game.clearCount), timerArmed: this.game.timer.running && this.game.timer.minutes > 0,
        events: flow.config.events.reduce((bits, e, i) => bits | m.state.getSwitchEvent(this.game, e) << i, 0), quests: flow.config.quests.map(q => m.state.getSwitchQuest(this.game, q)) };
      assert.ok(timers.find(r => JSON.stringify(r.site) === JSON.stringify(site)).states.some(r => Object.entries(state).every(([k, v]) => JSON.stringify(r.state[k]) === JSON.stringify(v))), 'Projection omitted earned instruction state');
      direct.push({ source: context, site, state });
    }
    return original.call(this, frame, ins);
  };
  try { for (let id = 0; id < 18; id++) {
    context = { ending: id, phase: 'initial' };
    const replay = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(_s, source) { context = source; } }); assert.equal(replay.review, null);
  } } finally { proto.execute = original; }
  const saves = await reviewEarnedProfiles(root, base);
  assert.equal(saves.differences.length, 0, 'Earned save/profile regression requires review, not a closed timer verdict');
  const loadTimerSites = saves.rows.flatMap(r => r.executed.filter(s => s.opcode === 22).map(site => ({ source: r.source, site })));
  const digest = createHash('sha256'); for (const node of flow.states) digest.update(JSON.stringify(node)).update('\n');
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { original_map_digest: corpus.raw_map_digest, config: flow.config, graph_summary: flow.summary, graph_sha256: digest.digest('hex'),
    instruction_states: timers, direct_route_observations: direct, input_sha256: Object.fromEntries(inputs),
    fresh_save_profile_summary: saves.summary, save_load_timer_sites: loadTimerSites,
    summary: { authored_timer_sites: sites.length, positive_timer_sites: 3,
      projected_armed_positive_predecessors: timers.filter(r => r.site.operands[0] > 0).reduce((n, r) => n + r.armed_predecessors, 0),
      direct_timer_observations: direct.length, direct_positive_observations: direct.filter(r => r.site.operands[0] > 0).length,
      direct_armed_positive_observations: direct.filter(r => r.site.operands[0] > 0 && r.state.timerArmed).length,
      fresh_earned_save_loads: saves.summary.unique_later_profile_loads + saves.summary.earlier_profile_control_loads,
      positive_timer_sites_on_later_profile_loads: loadTimerSites.filter(r => r.site.operands[0] > 0).length } };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
async function main() {
  let root = process.cwd(), output, baseline; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--baseline'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--output') output = p; else baseline = p;
  }
  assert.ok(output && baseline && !existsSync(output));
  const started = performance.now(), before = fingerprint(root), files = objectRunnerFiles(), baseBytes = readFileSync(baseline), base = JSON.parse(baseBytes);
  assert.equal(base.source_fingerprint, before.fingerprint);
  const contract = readClockContract(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), cases = timerLoadCases();
  let review = null, web = null, error = null, next = 0; const jobs = [];
  try {
    review = await reviewTimerArming(root, base); web = await webTimerLoads(root, cases);
    await Promise.all([0, 1].map(async () => { while (next < cases.length) {
      const i = next++, c = cases[i], commands = timerLoadCommands(c), path = `${output}.native-${i}.json`;
      const job = { path, case: c, commands_sha256: sha(JSON.stringify(commands)), rows: [], error: null }; jobs[i] = job;
      try {
        const native = await runCpuJob(root, commands, path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: native.status, guest_sha256: native.guest_sha256, runtime: native.runtime_before, calls: native.calls.length });
        assert.equal(native.guest_sha256, contract.native.sha256); assert.deepEqual(native.runtime_before, native.runtime_after);
        job.rows = compareTimerLoad(c, native).map(r => { const w = web.rows.find(w => w.minutes === c.minutes && w.elapsed === c.elapsed && w.mode === r.mode); assert.ok(w);
          return { ...r, web: w, remaining_equal: r.native_remaining === w.remaining }; });
      } catch (e) { job.error = e.stack; }
      console.log(JSON.stringify({ phase: 'native-timer-load', index: i, rows: job.rows.length, error: job.error }));
    } }));
  } catch (e) { error = e.stack; }
  const after = fingerprint(root), filesAfter = objectRunnerFiles();
  const sealed = before.fingerprint === after.fingerprint && JSON.stringify(files) === JSON.stringify(filesAfter) && sha(baseBytes) === sha(readFileSync(baseline));
  const complete = !error && sealed && jobs.length === cases.length && jobs.every(j => !j.error && j.rows.length === 3 && j.rows.every(r => r.contract_equal));
  const result = { schema_version: 1, pack: 1, audit_kind: 'timer-rearm-reachability-and-load-cleanup', full_pack_parity: 'NOT_PROVEN',
    status: !complete ? 'INCOMPLETE' : review.summary.projected_armed_positive_predecessors ? 'TIMER_REARM_PATH_REVIEW_REQUIRED' : 'DECLARED_REARM_EXCLUDED_LOAD_BOUNDARIES_REVIEWED',
    source_before: before, source_after: after, runner_files_before: files, runner_files_after: filesAfter,
    runner_sha256_before: sha(JSON.stringify(files)), runner_sha256_after: sha(JSON.stringify(filesAfter)), baseline: { path: baseline, sha256: sha(baseBytes) },
    contract_spans: contract.reviewed, load_cleanup_spans: [[0x3d190, 48], [0x3d224, 28], [0x4d6d4, 456]].map(([address, size]) => ({ address, size, sha256: sha(contract.native.read(address, size)) })),
    review, web, jobs, error, sealed, duration_ms: Math.round(performance.now() - started),
    limits: ['Declared conservative state graph is not a full native VM/OS proof; no execution credit is added',
      'C0 and event replacement occur only at actual entry/op20, not invented user clicks; other collision and ownership gates remain permissive',
      'Save/load continuation tests are fresh earned web-model replays, not native full plays',
      'Native load tests supply elapsed time and API entry; released-resources lane runs real cleanup/reload components, not physical title navigation',
      'Web load-time comparison uses actual app functions on an explicit empty-map fixture; it does not certify full clock behavior on every real map',
      'Direct warm load intentionally omits title cleanup and is a boundary counterexample, not a demonstrated normal-play defect',
      'Arbitrary accumulated profiles, malformed saves, OS timing, final pixels and audible output remain outside this proof'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: review?.summary, graph: review?.graph_summary, rows: jobs.flatMap(j => j.rows).length,
    load_differences: jobs.flatMap(j => j.rows).filter(r => !r.remaining_equal).length, error, sealed, duration_ms: result.duration_ms }));
  process.exitCode = complete ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
