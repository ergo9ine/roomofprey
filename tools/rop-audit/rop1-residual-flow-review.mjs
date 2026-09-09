#!/usr/bin/env node
// Conservative original-record control-flow projection. Unknown predicates
// admit both outcomes, and authored inputs ignore spatial/ownership gates.
// NOT a native playthrough, execution coverage, or arbitrary-save proof.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadMiniExitModules, readMiniExitContract } from './rop1-mini-exit-fast-audit.mjs';
import { readReviewedNative } from './rop1-minigame-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { authoredEventSources, nativeDispatchContract, residualEntries } from './rop1-residual-entry-review.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { runCpuJob, sha } from './rop1-cpu-render-harness.mjs';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const unique = values => [...new Map(values.map(v => [JSON.stringify(v), v])).values()];
export function projectedPredicate(node, state, config) {
  const p = [...node.operands];
  if (node.code <= 4) return [true]; // setup effects do not write tracked banks
  if (node.code === 7) return [state.clear >= p[0]];
  if (node.code === 10 && config.quests.includes(p[0])) return [state.quests[config.quests.indexOf(p[0])] === p[1]];
  if (node.code === 11) {
    const bits = p.filter(x => x !== 255), known = bits.filter(x => config.events.includes(x));
    if (known.some(x => !(state.events & (1 << config.events.indexOf(x))))) return [false];
    if (known.length === bits.length) return [true];
  }
  assert.ok(node.code >= 5 && node.code <= 14, 'Unreviewed predicate');
  return [false, true];
}
// Native branch tables choose the first alternative that ENQUEUES a function,
// not the first alternative that reaches EOF. Prefix queues survive failure.
export function conditionQueues(nodes, predicate) {
  let live = [[]], stopped = [];
  for (const node of nodes) {
    if (node.kind === 'func') live = live.map(q => [...q, node.id]);
    else if (node.kind === 'cond') {
      const values = predicate(node); assert.ok(values.length && values.every(v => typeof v === 'boolean'));
      if (values.includes(false)) stopped.push(...live);
      if (!values.includes(true)) live = [];
    } else if (node.kind === 'branch') {
      let empty = true; const branchQueues = [];
      for (const branch of node.branches) {
        if (!empty) break;
        const alternatives = conditionQueues(branch, predicate);
        branchQueues.push(...alternatives.filter(q => q.length)); empty = alternatives.some(q => !q.length);
      }
      if (empty) branchQueues.push([]);
      live = unique(live.flatMap(q => branchQueues.map(b => [...q, ...b])));
    } else throw new Error('Unknown original AST node');
    assert.ok(live.length + stopped.length <= 10000, 'Condition projection budget');
  }
  return unique([...stopped, ...live]);
}
const eventMask = (config, id) => 1 << config.events.indexOf(id);
export function projectWrites(states, site, config) {
  const [id, value] = site.operands;
  if (config.objects && site.opcode === 30) return states.map(s => ({ ...s,
    npc: s.npc.map((v, i) => config.objects.sprites[i].map === s.map && config.objects.sprites[i].index === id ? value : v) }));
  if (config.objects && site.opcode === 33 && id === 6) return states.map(s => ({ ...s,
    zones: s.zones.map((v, i) => config.objects.zones[i].map === s.map && config.objects.zones[i].index === value ? site.operands[2] === 1 : v) }));
  if (config.trackTimer && site.opcode === 22) {
    assert.ok(Number.isInteger(id) && id >= 0 && id <= 255);
    return states.map(s => ({ ...s, timerArmed: id !== 0 }));
  }
  if (site.opcode === 55 && config.events.includes(id)) return states.map(s => ({ ...s,
    events: value === 1 ? s.events | eventMask(config, id) : s.events & ~eventMask(config, id) }));
  if (site.opcode === 58 && config.quests.includes(id)) return states.map(s => ({ ...s,
    quests: s.quests.map((v, i) => config.quests[i] === id ? value & 3 : v) }));
  if (site.opcode === 50 || site.opcode === 51) {
    const count = site.opcode === 50 ? 3 : 2, choices = site.operands.slice(1 + count);
    assert.equal(choices.length, count);
    return unique(states.flatMap(s => choices.map(q => ({ ...s,
      quests: s.quests.map((v, i) => config.quests[i] === q ? 1 : v) }))));
  }
  return states;
}
export function projectRetry(state, config) {
  const clearedEvents = id => id >= 70 && id <= 97 || id === 112 || id === 128 || state.clear > 0 && id >= 124 && id <= 127;
  return { ...projectMapEntry(state, 16, config),
    events: config.events.reduce((bits, id, i) => clearedEvents(id) ? bits & ~(1 << i) : bits, state.events),
    quests: state.quests.map((v, i) => config.quests[i] === 0 || state.clear > 0 && config.quests[i] >= 22 && config.quests[i] <= 25 ? 0 : v) };
}
export function projectMapEntry(state, map, config) {
  return { ...state, map, event: 0, pending: null,
    ...(config.objects ? { zones: config.objects.zones.map(z => z.map === map) } : {}) };
}
export function projectedInputAllowed(source, state, config) {
  if (!config.objects) return true;
  // C0 is already forced on map load. op20 is handled at the instruction,
  // not a freely repeatable user action. Other sources stay conservative.
  if (source.kind === 'map-entry' || source.kind === 'event-replacement') return false;
  const sprite = config.objects.sprites.findIndex(s => s.map === state.map && s.index === source.index && source.kind === 'sprites');
  if (sprite >= 0) return !config.objects.sprites[sprite].emptyMotions.includes(state.npc[sprite]);
  const zone = config.objects.zones.findIndex(z => z.map === state.map && source.kind === 'zone-assignment' && z.offset === source.site.offset && z.condition === source.site.chunk);
  return zone < 0 || state.zones[zone];
}
function validateObjects(objects, m, corpus) {
  assert.ok(objects && Array.isArray(objects.sprites) && Array.isArray(objects.zones));
  assert.ok(new Set(objects.sprites.map(s => `${s.map}/${s.index}`)).size === objects.sprites.length);
  assert.ok(new Set(objects.zones.map(z => `${z.map}/${z.index}`)).size === objects.zones.length);
  for (const s of objects.sprites) {
    // Cutscene restoration differs; retry clears NPC17..20. Neither is in
    // this deliberately small persistent-cell projection.
    assert.ok(Number.isInteger(s.map) && s.map >= 0 && s.map <= 51 && !(s.map >= 17 && s.map <= 20));
    assert.ok(Number.isInteger(s.index) && s.index >= 0 && s.index < 8 && m.mapsJson.maps.find(map => map.id === s.map)?.sprites[s.index]);
    assert.ok(Array.isArray(s.emptyMotions) && s.emptyMotions.length && new Set(s.emptyMotions).size === s.emptyMotions.length && s.emptyMotions.every(v => Number.isInteger(v) && v >= 0 && v <= 3));
  }
  assert.ok(corpus.sites.filter(s => s.opcode === 30).every(s => s.operands[1] >= 0 && s.operands[1] <= 3), 'Unreviewed NPC write');
  for (const z of objects.zones) {
    const map = m.mapsJson.maps.find(map => map.id === z.map); assert.ok(map && z.condition === 0 && Number.isInteger(z.index) && z.index >= 0);
    const tree = m.script.parseConditionChunk(Buffer.from(map.conditions.chunks.find(c => c.id === 0).hex, 'hex'), map.functions.chunks.length);
    // Setup runs before queued functions, even when a branch queued them
    // earlier. Accept only unconditional top-level setup and no false guard.
    assert.ok(tree.every(n => n.kind !== 'cond' || n.code <= 4));
    const zones = tree.filter(n => n.kind === 'cond' && n.code === 3);
    const all = corpus.conditions.filter(s => s.map === z.map && s.code === 3);
    assert.equal(zones.length, all.length); assert.ok(all.every(s => s.chunk === 0));
    assert.equal(zones[z.index]?.offset, z.offset); assert.equal(zones[z.index]?.operands[6], z.event);
    assert.ok(!authoredEventSources(map, corpus).some(s => s.event === 0 && s.kind !== 'map-entry'), 'Repeated C0 zone append is outside this projection');
  }
}
export function retryCases() {
  const cases = [];
  for (const clear of [0, 1, 2]) for (let events = 0; events < 16; events++) for (let q22 = 0; q22 < 4; q22++) for (let q24 = 0; q24 < 4; q24++)
    cases.push({ id: cases.length, map: 20, event: 11, clear, events, quests: [q22, q24], pending: null });
  return cases;
}
export function retryCommands(cases) {
  assert.ok(cases.length && cases.length <= 384);
  const commands = [...ROOM_BOOT, 'createItem'].map(call => ({ call }));
  for (const c of cases) {
    commands.push({ call: 'initSwitch' }, { write: { symbol: '_cntClear', hex: Buffer.from([c.clear]).toString('hex') } });
    for (let i = 0; i < 4; i++) commands.push({ call: 'setSwitchEvent', args: [i + 1, c.events >> i & 1] });
    for (const [i, q] of [22, 24].entries()) commands.push({ call: 'setQuestSwitch', args: [q, c.quests[i]] });
    commands.push({ call: 'GameOver_initGame' });
    for (let i = 1; i <= 4; i++) commands.push({ call: 'getSwitchEvent', args: [i] });
    for (const q of [22, 24]) commands.push({ call: 'getSwitchQuest', args: [q] });
  }
  return commands;
}
export function compareRetry(cases, native) {
  assert.equal(native.status, 'CALLS_RETURNED');
  const commands = retryCommands(cases), expectedCalls = commands.filter(c => c.call);
  // The CPU runner stores arguments in calls[], not observations[]. Check the
  // complete ordered command trace, including supplied-state writes, before
  // associating return observations with their query arguments.
  assert.deepEqual(native.calls.map(c => ({ call: c.name, args: c.args })), expectedCalls.map(c => ({ call: c.call, args: c.args ?? [] })));
  assert.deepEqual(native.observations.map(o => o.call ? { call: o.call } : { supplied_state: o.supplied_state }),
    commands.map(c => c.call ? { call: c.call } : { supplied_state: c.write }));
  const returns = native.observations.filter(o => o.call);
  assert.deepEqual(returns.map(o => o.r0), native.calls.map(c => c.args_at_return[0]));
  const observed = native.observations.filter(o => ['getSwitchEvent', 'getSwitchQuest'].includes(o.call));
  assert.equal(observed.length, cases.length * 6);
  assert.equal(native.observations.filter(o => o.call === 'GameOver_initGame').length, cases.length);
  return cases.map((c, i) => {
    const group = observed.slice(i * 6, i * 6 + 6);
    assert.deepEqual(group.map(o => o.call), ['getSwitchEvent', 'getSwitchEvent', 'getSwitchEvent', 'getSwitchEvent', 'getSwitchQuest', 'getSwitchQuest']);
    assert.ok(group.every(o => Number.isInteger(o.r0) && o.r0 >= 0 && o.r0 <= (o.call === 'getSwitchEvent' ? 1 : 3)));
    const expected = projectRetry(c, { events: [1, 2, 3, 4], quests: [22, 24] });
    const actual = { events: group.slice(0, 4).reduce((b, o, k) => b | o.r0 << k, 0), quests: group.slice(4).map(o => o.r0) };
    return { id: c.id, input: c, expected: { events: expected.events, quests: expected.quests }, actual,
      equal: expected.events === actual.events && JSON.stringify(expected.quests) === JSON.stringify(actual.quests) };
  });
}
export function projectFlow(m, corpus, { events = [1, 2, 3, 4], quests = [22, 24], maxStates = 200000, trackTimer = false, objects = null, observeOpcodes = [] } = {}) {
  assert.ok(events.length <= 20 && new Set(events).size === events.length && events.every(x => Number.isInteger(x) && x >= 0 && x < 216));
  assert.ok(quests.length <= 4 && new Set(quests).size === quests.length && quests.every(x => Number.isInteger(x) && x >= 0 && x < 56));
  assert.equal(typeof trackTimer, 'boolean');
  assert.ok(Array.isArray(observeOpcodes) && new Set(observeOpcodes).size === observeOpcodes.length
    && observeOpcodes.every(v => Number.isInteger(v) && v >= 0 && v <= 255));
  if (objects) validateObjects(objects, m, corpus);
  const config = { events, quests, initial_clear_tiers: [0, 1, 2], ...(trackTimer ? { trackTimer } : {}), ...(objects ? { objects } : {}) };
  // All authored clear thresholds must fit this quotient, otherwise fail closed.
  assert.ok(corpus.conditions.filter(s => s.code === 7).every(s => s.operands[0] <= 2));
  const maps = new Map(m.mapsJson.maps.map(map => [map.id, map]));
  const trees = new Map(), sources = new Map(), functions = new Map();
  for (const map of maps.values()) {
    sources.set(map.id, authoredEventSources(map, corpus));
    for (const c of map.conditions.chunks) trees.set(`${map.id}/${c.id}`, m.script.parseConditionChunk(Buffer.from(c.hex, 'hex'), map.functions.chunks.length));
    for (const f of map.functions.chunks) functions.set(`${map.id}/${f.id}`, corpus.sites.filter(s => s.map === map.id && s.chunk === f.id));
  }
  const queue = [], known = new Map(), functionStates = new Map(), idleStates = new Map(), instructionStates = new Map(); let transitions = 0, at = 0;
  function enqueue(state, parent = null, via = null) {
    assert.ok(maps.has(state.map)); const key = JSON.stringify(state);
    if (known.has(key)) return;
    assert.ok(queue.length < maxStates, 'Flow projection state budget exhausted');
    known.set(key, queue.length); queue.push({ state, parent, via });
  }
  for (const clear of config.initial_clear_tiers) enqueue({ map: 105, event: 0, clear, events: 0, quests: quests.map(() => 0), pending: null, ...(trackTimer ? { timerArmed: false } : {}),
    ...(objects ? { npc: objects.sprites.map(() => 0), zones: objects.zones.map(() => false) } : {}) });
  const expire = s => projectWrites([{ ...s, timerArmed: false }], { opcode: 55, operands: [110, 1] }, config)[0];
  while (at < queue.length) {
    const current = at++, { state } = queue[current];
    if (state.event === null) {
      const records = idleStates.get(state.map) ?? []; records.push(current); idleStates.set(state.map, records);
      // Spatial and ownership gates stay permissive. Optional clock tracking
      // distinguishes actual authored event11 inputs from timer-only C11.
      const authored = sources.get(state.map);
      for (const event of new Set(authored.filter(s => (!trackTimer || s.kind !== 'timer-expiry') && projectedInputAllowed(s, state, config)).map(s => s.event))) {
        transitions++; enqueue({ ...state, event }, current, { input_event: event });
      }
      if (trackTimer && state.timerArmed) {
        transitions++; enqueue({ ...expire(state), event: 11 }, current, { timer_expiry_event: 11 });
      }
      continue;
    }
    const queues = conditionQueues(trees.get(`${state.map}/${state.event}`) ?? [], n => projectedPredicate(n, state, config));
    for (const functionsQueued of queues) {
      let variants = [{ ...state }], yielded = false;
      for (const fn of functionsQueued) {
        const key = `${state.map}/${fn}`, seen = functionStates.get(key) ?? new Set(); seen.add(current); functionStates.set(key, seen);
        for (const site of functions.get(key) ?? []) {
          if (observeOpcodes.includes(site.opcode)) {
            const siteKey = JSON.stringify(site), observed = instructionStates.get(siteKey) ?? new Map();
            // Record the state immediately BEFORE this instruction, including
            // earlier writes/queued functions. Function-entry state is too early.
            for (const s of variants) {
              const stateKey = JSON.stringify(s);
              if (!observed.has(stateKey)) observed.set(stateKey, { parent: current, state: structuredClone(s) });
            }
            instructionStates.set(siteKey, observed);
          }
          variants = projectWrites(variants, site, config);
          // Expiry while a busy script rejects C11 may still stop the clock.
          // Admit that at every instruction boundary without interrupting the
          // queued script; retain the non-expired alternative as well.
          if (trackTimer) variants = unique(variants.flatMap(s => s.timerArmed ? [s, expire(s)] : [s]));
          if (site.opcode === 25) variants = variants.map(s => ({ ...s, pending: site.operands[0] }));
          if ([18, 19, 20].includes(site.opcode)) {
            // Retry is NOT a generic save restore: native GameOver_initGame
            // partially resets flags/quests, then GameOver_end loads map16.
            if (site.opcode === 18 && site.operands[0] === 0) for (const s of variants) {
              transitions++; enqueue(projectRetry(s, config), current, { gameover_retry: site });
            }
            if (site.opcode !== 18) for (const s of variants) {
              if (site.opcode === 19) {
                transitions++; enqueue(projectMapEntry(s, s.map, config), current, { minigame_reload: site });
                if (s.pending !== null) enqueue(projectMapEntry(s, s.pending, config), current, { pending_mini_map: site });
                // Legacy projection admits inactive-clock expiry. The refined
                // lane requires an armed clock but not exact remaining time.
                if (!trackTimer || s.timerArmed) {
                  transitions++; enqueue(projectRetry(trackTimer ? expire(s) : s, config), current, { minigame_timeout_retry: site });
                }
              } else { transitions++; enqueue({ ...s, event: site.operands[0] << 24 >> 24 }, current, { replace_event: site }); }
            }
            yielded = true; break;
          }
        }
        if (yielded) break;
      }
      if (!yielded) for (const s of variants) {
        transitions++; enqueue(s.pending === null ? { ...s, event: null }
          : projectMapEntry(s, s.pending, config), current, { functions: functionsQueued });
      }
    }
  }
  return { config, states: queue, function_states: Object.fromEntries([...functionStates].map(([k, v]) => [k, [...v]])),
    ...(observeOpcodes.length ? { instruction_states: [...instructionStates].map(([site, values]) => ({ site: JSON.parse(site), states: [...values.values()] })) } : {}),
    idle_states: Object.fromEntries(idleStates), summary: { states: queue.length, processed: at, transitions, fixed_point: at === queue.length, functions: functionStates.size } };
}
export async function reviewResidualFlow(root, baseline, flowOptions = {}) {
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), base = JSON.parse(readFileSync(baseline));
  assert.equal(base.original_map_digest, corpus.raw_map_digest); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  assert.equal(base.summary.remaining_unexecuted, base.unexecuted_sites.length);
  residualEntries(m, corpus, base.unexecuted_sites); // reject duplicates and non-original sites
  const bytes = readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));
  const native = nativeDispatchContract(bytes), mini = readMiniExitContract(bytes), guest = readReviewedNative(bytes), flow = projectFlow(m, corpus, flowOptions);
  const hostSpans = [[0x391a0, 0x108], [0x3bbd8, 0x104], [0x4d6d4, 0x1c8], [0x3e274, 0x138], [0x3e41c, 0x9c], [0x378fc, 0x98], [0x380fc, 0x168]]
    .map(([address, size]) => ({ address, size, sha256: sha(guest.read(address, size)) }));
  assert.ok(!mini.success_flags.some(i => flow.config.events.includes(i)) && !flow.config.events.includes(110), 'Mini writes a tracked event');
  const groups = new Map();
  for (const s of base.unexecuted_sites) { const key = `${s.map}/${s.chunk}`; const sites = groups.get(key) ?? []; sites.push(s); groups.set(key, sites); }
  const rows = [...groups].map(([key, sites]) => ({ key, sites, projected_reachable: !!flow.function_states[key]?.length,
    abstract_state_witness: flow.function_states[key]?.[0] ?? null,
    classification: flow.function_states[key]?.length ? 'OVERAPPROXIMATION_ADMITS_FUNCTION_REACHABILITY_OPEN' : 'NO_PATH_IN_DECLARED_ORIGINAL_RECORD_PROJECTION' }));
  const { plans, prefix, inputs } = await readEndingPlans(root), routes = []; let idleChecks = 0;
  const idleKeys = new Set(flow.states.filter(n => n.state.event === null).map(n => JSON.stringify(n.state)));
  for (let id = 0; id < 18; id++) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s) {
      if (!m.actions.isRoomIdle(s.snapshot())) return;
      const state = { map: s.mapId, event: null, clear: Math.min(2, s.game.clearCount),
        events: flow.config.events.reduce((b, e, i) => b | (m.state.getSwitchEvent(s.game, e) << i), 0),
        quests: flow.config.quests.map(q => m.state.getSwitchQuest(s.game, q)), pending: null,
        ...(flow.config.trackTimer ? { timerArmed: s.game.timer.running && s.game.timer.minutes > 0 } : {}) };
      assert.ok(idleKeys.has(JSON.stringify(state)), `Projection omitted earned idle ${JSON.stringify(state)}`); idleChecks++;
    } }); assert.equal(r.review, null); routes.push({ ending: id, actions: r.rows.length });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h));
  return { source_baseline: base.source_fingerprint, original_map_digest: corpus.raw_map_digest, native_contract: native,
    mini_exit_contract: mini, reviewed_host_spans: hostSpans, input_sha256: Object.fromEntries(inputs), routes, earned_idle_checks: idleChecks, flow, rows,
    summary: { residual_sites: base.unexecuted_sites.length, no_path_functions: rows.filter(r => !r.projected_reachable).length,
      no_path_sites: rows.filter(r => !r.projected_reachable).reduce((n, r) => n + r.sites.length, 0), execution_credit: 0 } };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, baseline; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) { const k = args[i]; assert.ok(['--root', '--output', '--baseline'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--')); flags.add(k);
    const p = resolve(args[++i]); if (k === '--root') root = p; else if (k === '--output') output = p; else baseline = p; }
  assert.ok(output && baseline && !existsSync(output)); const before = fingerprint(root), runner = runnerDigest(), start = performance.now(), baselineSha = sha(readFileSync(baseline));
  let result, error = null; const nativeRetry = { cases: 0, comparisons: 0, differences: [], jobs: [] };
  try {
    result = await reviewResidualFlow(root, baseline); assert.equal(result.source_baseline, before.fingerprint);
    const all = retryCases(), chunks = [all.slice(0, 384), all.slice(384)];
    console.log(JSON.stringify({ phase: 'flow', summary: result.summary, states: result.flow.summary, native_retry_cases: all.length }));
    nativeRetry.jobs = await Promise.all(chunks.map(async (cases, i) => {
      const path = `${output}.retry-${i}.json`, job = { path, cases: cases.length, rows: [], error: null };
      try {
        const r = await runCpuJob(root, retryCommands(cases), path);
        Object.assign(job, { sha256: sha(readFileSync(path)), status: r.status, runtime: r.runtime_before });
        assert.equal(r.guest_sha256, result.native_contract.guest_sha256); assert.deepEqual(r.runtime_before, r.runtime_after);
        job.rows = compareRetry(cases, r);
      } catch (e) { job.error = e.stack; }
      return job;
    }));
    nativeRetry.cases = all.length; nativeRetry.comparisons = nativeRetry.jobs.reduce((n, j) => n + j.rows.length, 0);
    nativeRetry.differences = nativeRetry.jobs.flatMap(j => j.rows.filter(r => !r.equal));
    assert.ok(nativeRetry.jobs.every(j => !j.error), 'Incomplete original retry evidence; see native_retry.jobs');
    assert.equal(nativeRetry.differences.length, 0, 'Original retry contradicts flow projection');
  } catch (e) { error = e.stack; }
  const after = fingerprint(root), runnerAfter = runnerDigest(), sealed = !error && before.fingerprint === after.fingerprint && runner === runnerAfter && baselineSha === sha(readFileSync(baseline));
  const report = { schema_version: 1, pack: 1, audit_kind: 'conservative-original-record-residual-flow', full_pack_parity: 'NOT_PROVEN',
    status: sealed ? 'DECLARED_PROJECTED_FIXED_POINT' : 'INCOMPLETE', source_before: before, source_after: after,
    runner_sha256_before: runner, runner_sha256_after: runnerAfter, baseline: { path: baseline, sha256: baselineSha }, ...result, native_retry: nativeRetry, error,
    limits: ['Finite original-record projection, not CPU execution credit or a whole-program native proof',
      'Tracked event bits1..4, quests22/24 and clear tiers; other predicates admit both outcomes independently',
      'All authored inputs admitted regardless of visibility, collision, ownership, cursor, timer or rendering gates',
      'Ordinary starts, authored transfers, replacement, mini reload/timeout and partial-reset map16 retry; corrupt/imported saves and external/indirect native entry remain separate',
      'No-path claims depend on the declared opcode/write and host-handoff contract; route containment is a falsification check, not a proof by itself'], duration_ms: Math.round(performance.now() - start) };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: report.status, summary: report.summary, flow: report.flow?.summary, error })); process.exitCode = sealed ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
