#!/usr/bin/env node
// Bounded sequential model actions, earned mini outcomes and save/load paths.
// Never a claim of arbitrary-input closure or independent original-CPU parity.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { forkSession } from './rop1-route-branches-review.mjs';
import { earnedActions, earnedMenuActions, earnedEdgeActions, applyEarnedAction, choiceStateKey } from './rop1-earned-actions-review.mjs';
import { drainStory, playStoryMini, routeTuple } from './rop1-story-route-review.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = b => createHash('sha256').update(b).digest('hex');
export function boundaryActions(m, s, miniPlans) {
  if (s.wait === 'minigame') {
    const id = s.pendingRequest.id, actions = [{ kind: 'mini-cancel', id }];
    if ([2, 4, 5, 6].includes(id)) actions.push({ kind: 'mini-wrong-confirm', id });
    if (s.game.timer.running && s.game.timer.minutes > 0) actions.push({ kind: 'mini-timeout', id });
    if (miniPlans.has(id)) actions.push({ kind: 'mini-solve', id, plan: miniPlans.get(id) });
    return actions;
  }
  if (s.wait === 'gameover') return [{ kind: 'gameover-resolve', id: s.pendingRequest.id }];
  if (!m.actions.isRoomIdle(s.snapshot())) return [];
  const actions = [];
  if (m.saves.canSaveAt(s.snapshot()).ok) actions.push({ kind: 'save-load' });
  if (s.game.timer.running && s.game.timer.minutes > 0) actions.push({ kind: 'room-timeout' });
  return actions;
}
export function applyBoundaryAction(m, s, a) {
  if (a.kind === 'save-load') {
    assert.ok(m.saves.canSaveAt(s.snapshot()).ok, 'Unsaveable checkpoint');
    const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
    const remaining = s.game.timer.running ? s.game.timer.minutes * 60000 : 0;
    m.saves.saveGame(storage, m.saves.RUN_SLOT, s, { fingerprint: m.saveFingerprint, timerRemainingMs: remaining });
    const loaded = m.saves.loadGame(storage, m.saves.RUN_SLOT,
      { ...m.originalContext, profile: s.exportProfile(), nativeRandom: s.nativeRandom }, { fingerprint: m.saveFingerprint });
    assert.ok(loaded?.session && !loaded.fallback, 'Actual saved payload must load without fallback');
    return { session: loaded.session, detail: { supplied_remaining_ms: remaining, persisted_keys: [...data.keys()] } };
  }
  if (a.kind === 'room-timeout') { s.fireTimerExpiry(); return { session: s, detail: { supplied_expiry_after_script_start: true } }; }
  if (a.kind === 'gameover-resolve') {
    assert.equal(s.wait, 'gameover'); assert.equal(s.pendingRequest.id, a.id); s.resolveGameOver(); return { session: s };
  }
  assert.ok(['mini-cancel', 'mini-wrong-confirm', 'mini-timeout', 'mini-solve'].includes(a.kind), 'Unknown boundary action');
  assert.equal(s.wait, 'minigame'); assert.equal(s.pendingRequest.id, a.id);
  if (a.kind === 'mini-solve') { assert.equal(a.plan.mini, a.id); return { session: s, detail: playStoryMini(m, s, a.plan) }; }
  const mini = new m.mini.MiniGameSession({ id: a.id }), inputs = [];
  const send = input => { inputs.push(input); mini.dispatch(input); };
  send({ type: 'confirm' });
  if (a.kind === 'mini-cancel') send({ type: 'exit' });
  else if (a.kind === 'mini-timeout') {
    assert.ok(s.game.timer.running && s.game.timer.minutes > 0 && mini.isTimerRunning(), 'An active earned clock is required');
    send({ type: 'timeout' });
  } else {
    assert.ok([2, 4, 5, 6].includes(a.id)); send({ type: 'confirm' });
    assert.equal(mini.popup, m.mini.POPUP_FAILURE, 'Wrong answer must open actual failure popup'); send({ type: 'confirm' });
  }
  const result = mini.takeResult();
  if (result) s.resolveMinigame(result);
  else assert.ok(a.kind === 'mini-cancel' && a.id !== 3, 'Only unsupported cancel may have no result');
  return { session: s, detail: { inputs, result, supplied_expiry: a.kind === 'mini-timeout' } };
}
export function stepContinuation(m, seed, input) {
  let s = forkSession(seed); const executed = [], trace = [];
  const proto = m.core.GameSession.prototype, execute = proto.execute;
  // Observe the new session's C0 while loadGame constructs it, without writing
  // state or missing its pre-return instructions. Restore even on exceptions.
  proto.execute = function(frame, ins) {
    executed.push({ map: this.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] });
    return execute.call(this, frame, ins);
  };
  try {
    let detail;
    if (['save-load', 'room-timeout', 'gameover-resolve'].includes(input.kind) || input.kind?.startsWith('mini-')) {
      const result = applyBoundaryAction(m, s, input); s = result.session; detail = result.detail;
    } else detail = applyEarnedAction(m, s, input);
    if (s.wait !== 'credits' && s.mapId !== null) drainStory(s, [], trace, true);
    return { s, executed, trace, detail: detail ?? null, terminal: routeTuple(s) };
  } finally { proto.execute = execute; }
}
export function menuEdgeActions(m, s, depth) {
  if (s.wait === 'select') return s.select.options.map((_, choice) => ({ choice }));
  return depth === 0 ? earnedMenuActions(m, s) : earnedEdgeActions(m, s);
}
export function continuationStateKey(s, depth, menuEdgesOnly = false) {
  // A baseline checkpoint may equal another checkpoint's post-menu state.
  // Keep the two input stages distinct so deduplication cannot drop its edge.
  return `${menuEdgesOnly ? (depth === 0 ? 'menu:' : 'edge:') : ''}${choiceStateKey(s)}`;
}
export async function reviewContinuations(root, { baseline, mapIds = null, depth = 2, maxActions = 500000, boundariesOnly = false, inspectOnly = false, menuEdgesOnly = false, partition = false, progress = () => {} } = {}) {
  assert.ok(Number.isInteger(depth) && depth >= 1 && depth <= 5);
  assert.ok(Number.isInteger(maxActions) && maxActions > 0);
  assert.ok([boundariesOnly, inspectOnly, menuEdgesOnly].filter(Boolean).length <= 1, 'Conflicting action domains');
  assert.ok(!menuEdgesOnly || depth === 2, 'Menu-edge domain requires exactly two input stages');
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  if (partition) m.cursorModule = await import(pathToFileURL(resolve(root, 'src/packs/rop1/presentation/render/native-cursor.js')).href);
  m.saves = await import(pathToFileURL(resolve(root, 'src/packs/rop1/application/saves.js')).href);
  m.saveFingerprint = m.saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const base = JSON.parse(readFileSync(baseline)), valid = new Map(corpus.sites.map(i => [JSON.stringify(i), i]));
  assert.equal(base.original_map_digest, corpus.raw_map_digest); assert.equal(base.full_pack_parity, 'NOT_PROVEN');
  const missing = new Set(base.unexecuted_sites.map(i => JSON.stringify(i))); assert.equal(missing.size, base.unexecuted_sites.length);
  assert.ok([...missing].every(k => valid.has(k))); assert.equal(missing.size, base.summary.remaining_unexecuted);
  if (mapIds) assert.ok(mapIds.length && new Set(mapIds).size === mapIds.length && mapIds.every(id => m.mapsJson.maps.some(r => r.id === id)));
  const miniPlans = new Map();
  for (const step of [...prefix, ...[...plans.values()].flat()]) if (Number.isInteger(step.action?.mini) && !miniPlans.has(step.action.mini)) miniPlans.set(step.action.mini, structuredClone(step.action));
  const queue = [], seen = new Map(), failures = [], witnesses = [], cuts = [], counts = {}, baselineRoutes = [], observed = new Map(), digest = createHash('sha256');
  let duplicateStates = 0;
  function enqueue(s, source, path, d) {
    if (s.mapId === null || s.wait === 'credits') return;
    const key = continuationStateKey(s, d, menuEdgesOnly), previous = seen.get(key);
    if (previous !== undefined && previous <= d) { duplicateStates++; return; }
    seen.set(key, d); queue.push({ s: forkSession(s), source, path, depth: d, key });
  }
  for (let id = 0; id < 18; id++) {
    let lastSession;
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      lastSession = s;
      if (mapIds && !mapIds.includes(s.mapId)) return;
      if (s.wait === 'select' || s.wait === 'minigame' || m.actions.isRoomIdle(s.snapshot())) enqueue(s, source, [], 0);
    } });
    assert.equal(r.review, null); baselineRoutes.push({ id, actions: r.rows.length });
    if (lastSession && (!mapIds || mapIds.includes(lastSession.mapId))) enqueue(lastSession, { ending: id, phase: 'terminal', n: null }, [], 0);
  }
  assert.ok(queue.length, 'No earned checkpoints in requested map domain');
  const seedCount = queue.length; let cursor = 0, actions = 0, depthStops = 0;
  progress({ phase: 'seeds', count: seedCount });
  outer: while (cursor < queue.length) {
    const node = queue[cursor++], s = node.s;
    if (seen.get(node.key) < node.depth) continue;
    if (node.depth >= depth && s.wait !== 'select') { depthStops++; continue; }
    const candidates = menuEdgesOnly ? menuEdgeActions(m, s, node.depth)
      : inspectOnly ? earnedActions(m, s).filter(a => Object.hasOwn(a, 'choice') || a.kind === 'inspect' || a.kind === 'edge')
      : [...boundaryActions(m, s, miniPlans), ...(!boundariesOnly || s.wait === 'select' ? earnedActions(m, s) : [])];
    for (let at = 0; at < candidates.length; at++) {
      if (actions >= maxActions) { cuts.push({ kind: 'action-budget', source: node.source, path: node.path, next_action: at, candidate_count: candidates.length }); break outer; }
      const input = candidates[at]; actions++; counts[input.kind ?? 'choice'] = (counts[input.kind ?? 'choice'] ?? 0) + 1;
      try {
        const r = stepContinuation(m, s, input), path = [...node.path, { from: s.mapId, input, to: r.s.mapId }], fresh = [];
        for (const ins of r.executed) {
          const k = JSON.stringify(ins); assert.ok(valid.has(k), 'Instruction must match original record'); observed.set(k, ins);
          if (missing.delete(k)) fresh.push(ins);
        }
        const row = { source: node.source, path, terminal: r.terminal, executed: r.executed, trace: r.trace, detail: r.detail };
        digest.update(JSON.stringify(row) + '\n');
        if (fresh.length) witnesses.push({ source: node.source, source_key: node.key, path, new_sites: fresh, terminal: r.terminal, detail: r.detail });
        enqueue(r.s, node.source, path, node.depth + (Object.hasOwn(input, 'choice') ? 0 : 1));
      } catch (error) { failures.push({ source: node.source, path: node.path, input, error: error.message }); }
    }
    if (cursor % 100 === 0) progress({ phase: 'walk', processed: cursor, queued: queue.length, actions, remaining: missing.size, failures: failures.length });
  }
  assert.ok([...inputs].every(([p, h]) => sha(readFileSync(resolve(root, p))) === h), 'Plan changed during execution');
  return { source_baseline: base.source_fingerprint, baseline_sha256: sha(readFileSync(baseline)), original_map_digest: corpus.raw_map_digest,
    catalog_context: m.catalogContext,
    input_sha256: Object.fromEntries(inputs), baseline_routes: baselineRoutes, map_filter: mapIds, max_actions: maxActions,
    max_depth: depth, boundaries_only: boundariesOnly, inspect_only: inspectOnly, menu_edges_only: menuEdgesOnly, partition_hotspots: partition,
    summary: { seeds: seedCount, processed_states: cursor, queued_states: queue.length, actions, action_kinds: counts, duplicate_states: duplicateStates,
      depth_stops: depthStops, declared_depth_exhausted: cuts.length === 0 && cursor === queue.length,
      previous_unexecuted: base.unexecuted_sites.length, newly_executed: base.unexecuted_sites.length - missing.size,
      remaining_unexecuted: missing.size, observed_sites: observed.size, corpus: corpus.instructions },
    action_trace_sha256: digest.digest('hex'), failures, cuts, witnesses, observed_sites: [...observed.values()],
    unexecuted_sites: [...missing].map(k => valid.get(k)),
    frontier: queue.slice(cursor).map(n => ({ source: n.source, path: n.path, depth: n.depth, key: n.key })),
    not_checked: ['Bounded web-model exploration, not original ARM comparison or arbitrary action closure',
      'Save bytes are actually produced and loaded; storage is an isolated in-memory Map, not browser or Android storage',
      'Timer expiry/remaining time and paint receipts are supplied after actual script clock start',
      'Choice identity key omits only request ids, preserving all gameplay and other runtime fields',
      ...(menuEdgesOnly ? ['Finite lane: one owned-menu operation, then one eligible room edge, plus displayed choices; no arbitrary menu sequences'] : []),
      partition ? 'Rectangular collision partition with edge priority; depth/budget and OS input frontiers remain open' : 'Live hotspot rectangle probes are not every input pixel; depth/budget frontiers remain open'],
  };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const runnerDigest = () => sha(JSON.stringify(readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort().map(p => [p, sha(readFileSync(resolve(HERE, p)))])));
async function main() {
  let root = process.cwd(), output, baseline = resolve(HERE, '../../docs/rop1-earned-actions-evidence-2026-09-23.json'), mapIds = null, depth = 2, maxActions = 500000, boundariesOnly = false, inspectOnly = false, menuEdgesOnly = false, partition = false;
  const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--baseline', '--maps', '--depth', '--max-actions', '--boundaries-only', '--inspect-only', '--menu-edges-only', '--partition-hotspots'].includes(k) && !flags.has(k), 'Unknown/duplicate flag'); flags.add(k);
    if (k === '--boundaries-only') { boundariesOnly = true; continue; }
    if (k === '--inspect-only') { inspectOnly = true; continue; }
    if (k === '--menu-edges-only') { menuEdgesOnly = true; continue; }
    if (k === '--partition-hotspots') { partition = true; continue; }
    assert.ok(args[i + 1] && !args[i + 1].startsWith('--')); const value = args[++i];
    if (k === '--root') root = resolve(value); else if (k === '--output') output = resolve(value); else if (k === '--baseline') baseline = resolve(value);
    else if (k === '--maps') { assert.match(value, /^\d+(,\d+)*$/); mapIds = value.split(',').map(Number); }
    else if (k === '--depth') depth = Number(value); else maxActions = Number(value);
  }
  assert.ok(output && !existsSync(output)); assert.ok(Number.isInteger(maxActions) && maxActions >= 1 && maxActions <= 2000000);
  const before = fingerprint(root), runner = runnerDigest(), baseSha = sha(readFileSync(baseline)), started = performance.now();
  const review = await reviewContinuations(root, { baseline, mapIds, depth, maxActions, boundariesOnly, inspectOnly, menuEdgesOnly, partition, progress: r => console.log(JSON.stringify(r)) });
  const after = fingerprint(root), runnerAfter = runnerDigest();
  const sealed = before.fingerprint === after.fingerprint && before.fingerprint === review.source_baseline && runner === runnerAfter && baseSha === sha(readFileSync(baseline));
  const result = { schema_version: 1, pack: 1, audit_kind: 'earned-sequential-and-boundary-model-replay', full_pack_parity: 'NOT_PROVEN',
    status: sealed && !review.failures.length && review.summary.declared_depth_exhausted ? 'DECLARED_MODEL_DEPTH_REPLAYED' : 'INCOMPLETE',
    source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter,
    ...review, duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, failures: result.failures.slice(0, 5), failure_count: result.failures.length, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
