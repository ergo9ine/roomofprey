#!/usr/bin/env node
// Counterfactual UI-facade actions from actually earned route checkpoints.
// Finite one-action domain, NOT whole-game closure or an original-CPU oracle.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from './rop1-all-endings-review.mjs';
import { forkSession, liveHotspots } from './rop1-route-branches-review.mjs';
import { drainStory, routeTuple } from './rop1-story-route-review.mjs';
import { partitionHotspots } from './rop1-hotspot-partition.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const hash = b => createHash('sha256').update(b).digest('hex');
const SHARED = new Set(['mapsById', 'spriteFrames', 'imageDims', 'gamePack', 'scriptGeometry', 'characterData']);
// No gameplay-state quotient: even identity-only counters stay in this key.
export function earnedStateKey(s) {
  const data = Object.fromEntries(Object.entries(s).filter(([k, v]) => !SHARED.has(k) && typeof v !== 'function'));
  if (Object.hasOwn(data, 'nativeRandom')) data.nativeRandom = s.nativeRandom.snapshot();
  return hash(JSON.stringify(data));
}
export function choiceStateKey(s) {
  const data = Object.fromEntries(Object.entries(s).filter(([k, v]) => !SHARED.has(k) && typeof v !== 'function' && k !== 'selectGen'));
  if (Object.hasOwn(data, 'nativeRandom')) data.nativeRandom = s.nativeRandom.snapshot();
  // vm.respondSelect(index) obtains the live id internally for begin/finish.
  // These three fields name host requests, not original condition operands.
  // Retain every other queue, quest, item, profile and rendering state field.
  if (data.select) { data.select = { ...data.select }; delete data.select.id; delete data.select.gen; }
  return hash(JSON.stringify(data));
}
export function earnedMenuActions(m, s) {
  if (!m.actions.isRoomIdle(s.snapshot())) return [];
  const snap = s.snapshot(), actions = [];
  const characters = m.actions.unlockedCharacters(snap, m.catalogs);
  // Menu confirmation is a real action even without an immediate hotspot
  // click. In particular, an armed tuple survives movement to a room edge.
  for (let slot = 0; slot < s.game.itemSlots.length; slot++) {
    actions.push({ kind: 'pick-use', slot, item: s.game.itemSlots[slot] });
    for (const { row } of characters) actions.push({ kind: 'transfer-arm', slot, item: s.game.itemSlots[slot], row });
  }
  for (const { row } of characters) actions.push({ kind: 'select-use-character', row });
  if (s.game.itemSlots.length) actions.push({ kind: 'cycle-use' });
  if (s.game.cursorType !== 0 || s.game.useData.some(n => n !== -1)) actions.push({ kind: 'clear-use' });
  if (s.game.cursorType !== 0 || s.game.useData[0] >= 0 || s.game.useData[2] !== -1) actions.push({ kind: 'reset-use-actor' });
  return actions;
}
export function earnedEdgeActions(m, s) {
  if (!m.actions.isRoomIdle(s.snapshot())) return [];
  const snap = s.snapshot(), actions = [];
  for (let edge = 1; edge <= 4; edge++) if ((snap.edgeMap ?? [])[edge - 1] > 0 && snap.edgeMap[edge - 1] < 128) actions.push({ kind: 'edge', edge });
  return actions;
}
export function earnedActions(m, s) {
  if (s.wait === 'select') return s.select.options.map((_, choice) => ({ choice }));
  if (!m.actions.isRoomIdle(s.snapshot())) return [];
  const snap = s.snapshot(), actions = earnedMenuActions(m, s), targets = m.cursorModule ? partitionHotspots(m, s) : liveHotspots(m, s);
  const characters = m.actions.unlockedCharacters(snap, m.catalogs);
  for (const target of targets) {
    actions.push({ kind: 'inspect', ...target, clear: true });
    if (s.game.cursorType !== 0) actions.push({ kind: 'inspect', ...target, clear: false });
    for (let slot = 0; slot < s.game.itemSlots.length; slot++) {
      actions.push({ kind: 'use', ...target, slot, item: s.game.itemSlots[slot] });
      for (const { row } of characters) actions.push({ kind: 'transfer-use', ...target, slot, item: s.game.itemSlots[slot], row });
    }
  }
  actions.push(...earnedEdgeActions(m, s));
  // These probe the inventory adapters; follow-up uses of their new products
  // require another earned checkpoint and are not silently counted covered.
  for (let slot = 0; slot < s.game.itemSlots.length; slot++) {
    for (const r of m.actions.combinableWith(m.catalogs, snap, slot)) actions.push({ kind: 'combine', slot, other: r.withSlot });
    if (m.actions.disassemblyFor(m.catalogs, s.game.itemSlots[slot])) actions.push({ kind: 'disassemble', slot });
  }
  return actions;
}
export function applyEarnedAction(m, s, a) {
  if (Object.hasOwn(a, 'choice')) {
    assert.equal(s.wait, 'select'); assert.ok(Number.isInteger(a.choice) && a.choice >= 0 && a.choice < s.select.options.length);
    return s.respondSelect(a.choice);
  }
  assert.ok(m.actions.isRoomIdle(s.snapshot()), 'Earned action requires idle room');
  if (['pick-use', 'transfer-arm', 'select-use-character', 'cycle-use', 'clear-use', 'reset-use-actor'].includes(a.kind)) {
    const before = [...s.game.useData];
    if (a.kind === 'pick-use' || a.kind === 'transfer-arm') {
      assert.ok(Number.isInteger(a.slot) && a.slot >= 0 && a.slot < s.game.itemSlots.length, 'Unowned slot');
      assert.equal(s.game.itemSlots[a.slot], a.item, 'Unowned item');
      if (a.kind === 'pick-use') m.actions.pickUseSlot(s, a.slot);
      else m.actions.transferItemTo(s, s.snapshot(), m.catalogs, a.slot, a.row);
    } else if (a.kind === 'select-use-character') m.actions.selectUseCharacter(s, s.snapshot(), m.catalogs, a.row);
    else if (a.kind === 'cycle-use') { assert.ok(s.game.itemSlots.length, 'Empty earned bag'); m.actions.cycleUseItem(s, s.snapshot()); }
    else if (a.kind === 'clear-use') m.actions.clearUse(s);
    else m.actions.resetUseActor(s, s.snapshot());
    return { menu_action: a.kind, before_tuple: before, after_tuple: [...s.game.useData], cursor_type: s.game.cursorType };
  }
  if (a.kind === 'combine') return m.actions.combineItems(s, m.catalogs, a.slot, a.other);
  if (a.kind === 'disassemble') return m.actions.disassembleItem(s, m.catalogs, a.slot);
  if (a.kind === 'edge') {
    const dirs = { 1: [0, -1], 2: [0, 1], 3: [-1, 0], 4: [1, 0] };
    assert.ok(dirs[a.edge]); const [dx, dy] = dirs[a.edge]; let steps = 0;
    while (m.actions.eligibleRoomEdge(s.snapshot()) !== a.edge && steps++ < 1000) m.actions.movePlayerCursor(s, s.snapshot(), dx, dy);
    if (steps >= 1000) return { dispatched: false, unavailable: 'edge-band-not-reached', steps };
    // aea0f2f6c/348f245b8: reaching the edge makes the cursor a temporary foot cursor, which voids the item condition (14).
    // The menu confirmation (ItemPopupList_setUseItemMode -> setUseCursorIdx) after the edge contact restores the item
    // cursor, so an item armed in the menu stage is confirmed again at the edge before OK; the tuple is not rewritten.
    if (s.game.useData[0] >= 0 && s.game.cursorType === 1) s.setUseCursorIndex(s.game.useData[0]);
    return { ...m.actions.tryRoomEdge(s, s.snapshot()), steps };
  }
  assert.ok(['inspect', 'use', 'transfer-use'].includes(a.kind), 'Unsupported earned action');
  const map = s.mapsById.get(s.mapId), hit = m.actions.hitTest(a.world, s.snapshot(), map, m.sprites);
  assert.deepEqual(hit, a.hit, 'Target must still be live');
  if (a.kind === 'inspect') {
    if (a.clear) m.actions.clearUse(s);
    return m.actions.inspectAt(s, a.world, s.snapshot(), map, m.sprites);
  }
  assert.ok(Number.isInteger(a.slot) && a.slot >= 0 && a.slot < s.game.itemSlots.length, 'Unowned slot');
  assert.equal(s.game.itemSlots[a.slot], a.item, 'Unowned item');
  if (a.kind === 'transfer-use') {
    m.actions.transferItemTo(s, s.snapshot(), m.catalogs, a.slot, a.row);
    return m.actions.useTransferredItemOn(s, hit.eventId);
  }
  return m.actions.useItemOn(s, a.slot, hit.eventId);
}
// Follow every displayed choice, never auto-pick 0. A cap is a reported gap.
export function probeEarnedAction(m, seed, action, { maxChoiceNodes = 128 } = {}) {
  assert.ok(Number.isInteger(maxChoiceNodes) && maxChoiceNodes >= 1);
  const queue = [{ s: forkSession(seed), input: action, choices: [], executed: [] }];
  const terminals = [], failures = [], seen = new Set(), cycles = []; let consumed = 0, nodes = 0;
  while (consumed < queue.length) {
    const node = queue[consumed], k = Object.hasOwn(node.input, 'choice') ? `${choiceStateKey(node.s)}:${node.input.choice}` : null;
    if (k && seen.has(k)) { cycles.push({ key: k, choices: node.choices }); consumed++; continue; }
    if (nodes >= maxChoiceNodes) break;
    if (k) seen.add(k);
    consumed++; nodes++;
    const f = node.s, executed = [...node.executed], run = f.execute.bind(f), trace = [];
    f.execute = (frame, ins) => { executed.push({ map: f.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] }); return run(frame, ins); };
    try {
      const dispatch = applyEarnedAction(m, f, node.input); drainStory(f, [], trace, true);
      const row = { choices: node.choices, executed, terminal: routeTuple(f), dispatch: dispatch?.dispatched ?? null, trace };
      terminals.push(row);
      if (f.wait === 'select') for (let choice = 0; choice < f.select.options.length; choice++) queue.push({
        s: forkSession(f), input: { choice }, choices: [...node.choices, choice], executed,
      });
    } catch (error) { failures.push({ choices: node.choices, executed, terminal: routeTuple(f), error: error.message }); }
  }
  return { terminals, failures, cycles, choice_nodes: nodes, choice_nodes_remaining: queue.length - consumed };
}
export async function replayEarnedActions(root, { mapIds = null, maxActions = 500000, maxChoiceNodes = 128, partition = false, progress = () => {} } = {}) {
  assert.ok(Number.isInteger(maxActions) && maxActions >= 1);
  const m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m), { plans, prefix, inputs } = await readEndingPlans(root);
  if (partition) m.cursorModule = await import(pathToFileURL(resolve(root, 'src/packs/rop1/presentation/render/native-cursor.js')).href);
  if (mapIds) assert.ok(mapIds.length && mapIds.every(id => m.mapsJson.maps.some(r => r.id === id)), 'Unknown map filter');
  const seeds = new Map(), executed = new Map(), valid = new Set(corpus.sites.map(i => JSON.stringify(i)));
  const sourceActions = [], failures = [], gaps = [], witnesses = [], digest = createHash('sha256');
  for (let id = 0; id < 18; id++) {
    const result = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s, source) {
      if (mapIds && !mapIds.includes(s.mapId)) return;
      if (s.wait !== 'select' && !m.actions.isRoomIdle(s.snapshot())) return;
      const key = earnedStateKey(s); if (!seeds.has(key)) seeds.set(key, { s: forkSession(s), source });
    } });
    assert.equal(result.review, null, `Ending ${id} seed route must pass`);
    sourceActions.push({ ending: id, actions: result.rows.length });
    for (const ins of result.executed) executed.set(JSON.stringify(ins), ins);
    progress({ phase: 'seeds', ending: id, checkpoints: seeds.size });
  }
  const baseSites = executed.size, counts = {}, seedCounts = {}, seedRows = [], choiceCycles = []; let actions = 0, choiceNodes = 0;
  outer: for (const [key, { s, source }] of seeds) {
    const candidates = earnedActions(m, s); let tried = 0;
    seedCounts[s.mapId] = (seedCounts[s.mapId] ?? 0) + 1;
    for (const input of candidates) {
      if (actions >= maxActions) { gaps.push({ kind: 'action-budget', maxActions, processedSeeds: seedRows.length, seeds: seeds.size }); break outer; }
      const r = probeEarnedAction(m, s, input, { maxChoiceNodes }); actions++; tried++; choiceNodes += r.choice_nodes;
      const kind = input.kind ?? 'choice'; counts[kind] = (counts[kind] ?? 0) + 1;
      if (r.choice_nodes_remaining) gaps.push({ kind: 'choice-budget', source, key, input, remaining: r.choice_nodes_remaining });
      if (r.cycles.length) choiceCycles.push({ source, key, input, cycles: r.cycles });
      for (const failure of r.failures) failures.push({ source, key, input, ...failure });
      for (const row of r.terminals) {
        const newSites = [];
        for (const ins of row.executed) {
          const k = JSON.stringify(ins); assert.ok(valid.has(k), 'Observed site must match original map bytes');
          if (!executed.has(k)) { executed.set(k, ins); newSites.push(ins); }
        }
        if (newSites.length) witnesses.push({ source, key, map: s.mapId, input, choices: row.choices, new_sites: newSites, terminal: row.terminal });
      }
      digest.update(JSON.stringify({ source, key, input, result: r }) + '\n');
    }
    seedRows.push({ source, key, map: s.mapId, planned: candidates.length, tried });
    if (seedRows.length % 100 === 0) progress({ phase: 'probe', seeds: seedRows.length, actions, sites: executed.size, failures: failures.length });
  }
  assert.ok([...inputs].every(([p, h]) => hash(readFileSync(resolve(root, p))) === h), 'Ending plan drift');
  return { summary: { checkpoints: seeds.size, processed_checkpoints: seedRows.length, actions, choice_nodes: choiceNodes,
    action_kinds: counts, seed_maps: seedCounts, original_instruction_sites: executed.size, new_over_ending_routes: executed.size - baseSites,
    corpus_instruction_sites: corpus.instructions, finite_domain_exhausted: gaps.length === 0 && seedRows.length === seeds.size },
    original_map_digest: corpus.raw_map_digest, catalog_context: m.catalogContext,
    input_sha256: Object.fromEntries(inputs), source_routes: sourceActions, partition_hotspots: partition,
    action_trace_sha256: digest.digest('hex'), seeds: seedRows, witnesses, failures, gaps, choice_cycles: choiceCycles,
    covered_sites: [...executed.values()], unexecuted_sites: corpus.sites.filter(i => !executed.has(JSON.stringify(i))),
    not_checked: ['Earned web-model forks and UI facades, NOT original ARM VM differential execution',
      'Finite one-action probes plus bounded choice continuation; arbitrary multi-action sequences are not closed',
      'Choice cycle identity omits only selectGen/select.id/select.gen; this does not certify host request-identity handling',
      partition ? 'Rectangular collision partition with edge priority; model targets, not OS pointer/menu timing' : 'Rectangle-probed live hotspots, not every world-coordinate pixel or actual pointer/menu timing',
      'Mini requests stop without granting success; actual mini input routes are checked by the ending replay',
      'No browser, physical device, OS scheduling, actual sound output or full-frame parity claim'],
  };
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
function runnerDigest() {
  const files = readdirSync(HERE, { withFileTypes: true }).filter(e => e.isFile() && /\.(mjs|js|py)$/.test(e.name)).map(e => e.name).sort();
  return hash(JSON.stringify(files.map(p => [p, hash(readFileSync(resolve(HERE, p)))])));
}
async function main() {
  let root = process.cwd(), output, mapIds = null, maxActions = 500000, partition = false; const flags = new Set(), args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(['--root', '--output', '--maps', '--max-actions', '--partition-hotspots'].includes(flag) && !flags.has(flag), 'Bad CLI option');
    flags.add(flag); if (flag === '--partition-hotspots') { partition = true; continue; }
    assert.ok(args[i + 1] && !args[i + 1].startsWith('--')); const value = args[++i];
    if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value);
    else if (flag === '--maps') { assert.match(value, /^\d+(,\d+)*$/); mapIds = value.split(',').map(Number); assert.equal(new Set(mapIds).size, mapIds.length); }
    else { maxActions = Number(value); assert.ok(Number.isInteger(maxActions) && maxActions >= 1 && maxActions <= 2000000); }
  }
  assert.ok(output && !existsSync(output), 'Fresh output path required');
  const before = fingerprint(root), runner = runnerDigest(), started = performance.now();
  const review = await replayEarnedActions(root, { mapIds, maxActions, partition, progress: row => console.log(JSON.stringify(row)) });
  const after = fingerprint(root), runnerAfter = runnerDigest(), sealed = before.fingerprint === after.fingerprint && runner === runnerAfter;
  const result = { schema_version: 1, pack: 1, audit_kind: 'earned-checkpoint-action-matrix', full_pack_parity: 'NOT_PROVEN',
    status: sealed && review.summary.finite_domain_exhausted && !review.failures.length ? 'MODEL_ACTION_DOMAIN_REPLAYED' : 'INCOMPLETE',
    source_before: before, source_after: after, runner_sha256_before: runner, runner_sha256_after: runnerAfter,
    map_filter: mapIds, max_actions: maxActions, ...review, duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, failures: result.failures.slice(0, 8), failure_count: result.failures.length, gaps: result.gaps.length, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.stack); process.exitCode = 2; });
