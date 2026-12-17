#!/usr/bin/env node
// Pack1 only. Historical model route plans are stimuli, NEVER native oracles.
// No browser, teleport, supplied items/banks, auto-win or direct VM execution.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus, instructionProvenanceSites } from './rop1-vm-boundaries-fast-audit.mjs';
import { storyContactAt } from './rop1-story-cursor.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
const plain = v => JSON.parse(JSON.stringify(v));
export const ROUTE_INPUTS = Object.freeze(['tests/headless/first-chapter-data.mjs', 'tests/headless/fresh-ending1-data.mjs']);
export function routeTuple(s) {
  return { map: s.mapId, inventory: [...s.game.itemSlots], use: [...s.game.useData], wait: s.wait, pending: plain(s.pendingRequest) };
}
export function drainStory(s, picks = [], trace = [], stopAtSelect = false) {
  for (let n = 0; n < 60000; n++) {
    assert.equal(s.error, null);
    for (const fx of s.drainEffects()) if (['mapEnter', 'mapLoad', 'minigame', 'gameover', 'ending'].includes(fx.type)) trace.push(plain(fx));
    if (['minigame', 'gameover'].includes(s.wait) || !s.busy) return;
    if (stopAtSelect && s.wait === 'select') return;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') { const pick = picks.length ? picks.shift() : 0; assert.ok(pick >= 0 && pick < s.select.options.length); s.respondSelect(pick); }
    else if (['animation', 'title'].includes(s.wait)) { s.didRender(); s.tick(); }
    else s.tick();
  }
  throw new Error(`Story did not settle: ${s.mapId}/${s.wait}`);
}
export function applyStoryAction(m, s, step) {
  const a = step.action, snap = s.snapshot(); assert.ok(a && typeof a === 'object');
  const allowed = new Set(['inspect', 'use', 'transferred', 'transferRow', 'transfer', 'combine', 'disassemble', 'edge', 'clear', 'point']);
  for (const key of Object.keys(a)) assert.ok(allowed.has(key), `Unsupported/facade action: ${key}`);
  assert.equal(s.mapId, step.mapId); assert.equal(s.busy, false);
  const slot = type => { const index = s.game.itemSlots.indexOf(type); assert.ok(index >= 0, `Unowned item ${type}`); return index; };
  if (a.transfer) return m.actions.transferItemTo(s, snap, m.catalogs, slot(a.transfer.item), a.transfer.row);
  if (a.combine) return m.actions.combineItems(s, m.catalogs, slot(a.combine[0]), slot(a.combine[1]));
  if (a.disassemble !== undefined) return m.actions.disassembleItem(s, m.catalogs, slot(a.disassemble));
  // The plan's clear action represents native key 49 (GameData_initOtherUser):
  // resetUseActor clears only the actor byte ([43,1,0] -> [43,1,-1] under
  // strict-original), unlike clearUse's whole-tuple clear / B129 init.
  if (a.clear === true) return m.actions.resetUseActor(s, snap);
  if (a.edge !== undefined) {
    assert.equal(a.edge, 2, 'Only reviewed down-edge plans');
    let steps = 0;
    while (m.actions.eligibleRoomEdge(s.snapshot()) !== 2 && steps++ < 1000) m.actions.movePlayerCursor(s, s.snapshot(), 0, 1);
    assert.ok(steps < 1000, 'Could not reach enabled down edge');
    const out = m.actions.tryRoomEdge(s, s.snapshot()); assert.equal(out.dispatched, true); return { ...out, movement_steps: steps };
  }
  assert.ok(Number.isInteger(a.inspect), 'An inspect action is required');
  // Real Pack 1 cursor contact at the authored coordinate (signed extents),
  // computed before any item arming below (the audited probe/native-job order).
  const { hit } = storyContactAt(s, step.world);
  if (!hit) {
    // A miss dispatches nothing. It is recordable only for a plain inspect;
    // a use/transfer requirement on empty ground fails closed.
    assert.equal(a.use, undefined, `Non-live hotspot at ${JSON.stringify(step.world)}: use requires a live contact`);
    assert.equal(a.transferRow, undefined, `Non-live hotspot at ${JSON.stringify(step.world)}: transfer requires a live contact`);
    assert.notEqual(a.transferred, true, `Non-live hotspot at ${JSON.stringify(step.world)}: transferred use requires a live contact`);
    return { hit: null, dispatched: false };
  }
  assert.equal(hit.eventId, a.inspect, `Non-live hotspot at ${JSON.stringify(step.world)}: live event ${hit.eventId} != guided ${a.inspect}`);
  if (a.transferRow !== undefined) m.actions.transferItemTo(s, s.snapshot(), m.catalogs, slot(a.use), a.transferRow);
  else if (a.use !== undefined && !a.transferred) return { hit, ...m.actions.useItemOn(s, slot(a.use), hit.eventId) };
  if (a.transferred || a.transferRow !== undefined) return { hit, ...m.actions.useTransferredItemOn(s, hit.eventId) };
  return { hit, dispatched: s.inspect(hit.eventId) };
}
export function playStoryMini(m, s, action) {
  const id = action.mini; assert.equal(s.wait, 'minigame'); assert.deepEqual(s.pendingRequest, { type: 'minigame', id });
  const keys = { 0: ['regions', 'hitsPerRegion'], 1: ['regions', 'holdMs'], 2: ['cells'], 3: ['slate'], 4: ['digitEdits'], 5: ['digitEdits'], 6: ['digitEdits'] };
  assert.ok(Object.hasOwn(keys, id), 'Unsupported mini plan');
  for (const key of Object.keys(action)) assert.ok(['mini', ...keys[id]].includes(key), `Unsupported mini field ${key}`);
  const mini = new m.mini.MiniGameSession({ id }), inputs = [];
  const send = value => { inputs.push(value); mini.dispatch(value); };
  send({ type: 'confirm' });
  if (id === 0) {
    if (action.regions) assert.deepEqual(action.regions, [0, 1, 2, 3, 4, 5]);
    if (action.hitsPerRegion !== undefined) assert.equal(action.hitsPerRegion, 15);
    for (let index = 0; index < 6; index++) for (let count = 0; count < 15; count++) send({ type: 'hit', index });
  }
  else if (id === 1) {
    let now = 0;
    assert.ok(Array.isArray(action.regions)); assert.ok(Number.isInteger(action.holdMs) && action.holdMs % 50 === 0);
    for (const index of action.regions) {
      send({ type: 'press', index, atMs: now });
      for (let tick = 0; tick < action.holdMs / 50; tick++) { now += 50; mini.tick(now); mini.didRender(); }
      if (mini.popup === -1) send({ type: 'release', atMs: now });
    }
  } else if (id === 2) {
    assert.ok(Array.isArray(action.cells));
    for (const cell of action.cells) send({ type: 'move', cell });
    send({ type: 'confirm' });
  } else if (id === 3) {
    for (const p of action.slate) for (const [direction, count] of [['left', p.left], ['up', p.up]])
      for (let n = 0; n < count; n++) send({ type: 'slateMove', layer: p.layer, direction, heldMs: 0 });
    send({ type: 'exit' });
  } else if ([4, 5, 6].includes(id)) {
    for (const p of action.digitEdits) for (let n = 0; n < p.count; n++) send({ type: 'digit', index: p.index, dir: p.dir });
    send({ type: 'confirm' });
  } else throw new Error(`Unsupported mini plan ${id}`);
  if (id !== 3) { assert.equal(mini.popup, 2, `Mini${id} not earned`); send({ type: 'confirm' }); }
  const result = mini.takeResult(); assert.ok(result); assert.equal(result.outcome, id === 3 ? 'return' : 'success');
  s.resolveMinigame(result); return { result, inputs, state: mini.snapshot() };
}
export async function replayFirstCycle(root, { modules = null, mutatePlan = null } = {}) {
  const m = modules ?? await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const first = await import(pathToFileURL(resolve(root, ROUTE_INPUTS[0])).href), last = await import(pathToFileURL(resolve(root, ROUTE_INPUTS[1])).href);
  const plan = plain([...first.FIRST_CHAPTER_ROUTE, { n: 103, mapId: 17, action: { mini: 0 } }, ...last.ENDING1_ROUTE]);
  if (mutatePlan) mutatePlan(plan);
  const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 });
  const trace = [], rows = [], executed = [], execute = s.execute.bind(s);
  // Observe real VM instructions; do not execute arbitrary instructions or alter them.
  s.execute = (frame, ins) => { executed.push({ map: s.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] }); return execute(frame, ins); };
  s.startNewGame(); drainStory(s, [], trace); const opening = routeTuple(s);
  let review = null;
  for (const step of plan) {
    const before = routeTuple(s);
    try {
      if (step.inv) assert.deepEqual(before.inventory, step.inv, 'Historical before inventory');
      if (step.useBefore) assert.deepEqual(before.use, step.useBefore, 'Historical before tuple');
      const action = step.action.mini !== undefined ? playStoryMini(m, s, step.action) : applyStoryAction(m, s, step);
      drainStory(s, [], trace); const after = routeTuple(s);
      if (step.after !== undefined) assert.equal(after.map, step.after, 'Historical map');
      if (step.expInv) assert.deepEqual(after.inventory, step.expInv, 'Historical after inventory');
      if (step.expUse) assert.deepEqual(after.use, step.expUse, 'Historical after tuple');
      if (Object.hasOwn(step, 'pend')) assert.deepEqual(after.pending, step.pend, 'Historical pending request');
      for (const [id, value] of Object.entries(step.obsEvents ?? {})) assert.equal(m.state.getSwitchEvent(s.game, Number(id)), value, `Historical event ${id}`);
      for (const [id, value] of Object.entries(step.obsKeywords ?? {})) assert.equal(m.state.getSwitchKeyword(s.game, Number(id)), value, `Historical keyword ${id}`);
      rows.push({ n: step.n, before, input: step.action, action, after });
    } catch (error) { review = { n: step.n, before, input: step.action, after: routeTuple(s), error: error.message }; break; }
  }
  if (!review) {
    try { assert.equal(plan.length, 155); assert.equal(s.mapId, last.ENDING1_FINAL.mapId); assert.equal(s.wait, last.ENDING1_FINAL.wait);
      assert.deepEqual(s.pendingRequest, last.ENDING1_FINAL.pendingRequest); assert.deepEqual(s.profile.endings, [2, 0, 0]); }
    catch (error) { review = { n: 'terminal', after: routeTuple(s), error: error.message }; }
  }
  const sites = instructionProvenanceSites(corpus.sites);
  assert.ok(executed.every(r => sites.has(JSON.stringify(r))), 'Executed instructions must come from original map byte locations or their Approved corrections');
  return { corpus: { maps: corpus.maps, raw_map_digest: corpus.raw_map_digest }, opening, rows, review,
    terminal: routeTuple(s), trace, executed, profile: plain(s.profile), planned_actions: plan.length };
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runStoryRouteReview(root) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root (ESM)'); ROOTS.add(root);
  const before = fingerprint(root), start = performance.now(), inputHashes = ROUTE_INPUTS.map(f => sha(readFileSync(resolve(root, f)))), toolHash = sha(readFileSync(fileURLToPath(import.meta.url)));
  const replay = await replayFirstCycle(root), after = fingerprint(root);
  const unchanged = toolHash === sha(readFileSync(fileURLToPath(import.meta.url))) && ROUTE_INPUTS.every((f, i) => inputHashes[i] === sha(readFileSync(resolve(root, f))));
  const sealed = unchanged && before.fingerprint === after.fingerprint;
  return { schema_version: 1, pack: 1, audit_kind: 'fresh-web-model-story-route-review-not-native-parity',
    status: !sealed ? 'INCOMPLETE' : replay.review ? 'MODEL_ROUTE_REVIEW_REQUIRED' : 'MODEL_ROUTE_REPLAYED', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, tool_sha256: toolHash,
    input_sha256: Object.fromEntries(ROUTE_INPUTS.map((f, i) => [f, inputHashes[i]])), ...replay,
    not_checked: ['Historical web-model tuples are regression expectations, not an independent native VM oracle',
      'No browser, OS events, host menus, actual painting/audio, elapsed room timer or native CPU execution',
      'Choices use the existing facade with default option0; animation/title paint receipts and steam 50ms clock are supplied',
      'Hotspots use live Pack 1 cursor contact at the authored coordinates (floored to the integer cursor API) against acquired state; scene coordinates are supplied, not screen-mapped physical cursor input, and a plain-inspect miss is recorded with no dispatch',
      'Minigame results are earned by actual rule dispatches, not supplied success; host onMiniExit and final scene paint are outside this runner',
      'Only one first-cycle plan; no full ending/branch coverage or conclusion that every recorded action is playable on native'],
    duration_ms: Math.round(performance.now() - start) };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) { const k = args[i]; if (!['--root', '--output'].includes(k) || seen.has(k) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Usage: --root PATH --output NEW.json'); seen.add(k); if (k === '--root') root = args[++i]; else output = args[++i]; }
  if (output && existsSync(output)) throw new Error('Refusing to overwrite evidence'); const r = await runStoryRouteReview(root);
  if (output) writeFileSync(output, JSON.stringify(r, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: r.status, actions: r.rows.length, review: r.review, terminal: r.terminal, duration_ms: r.duration_ms } : r, null, 2));
  process.exitCode = r.status === 'MODEL_ROUTE_REPLAYED' ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.stack); process.exitCode = 2; });
