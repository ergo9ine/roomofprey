#!/usr/bin/env node
// Fresh-input MODEL reachability, not Android or original-CPU parity.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadMiniExitModules } from './rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus, instructionProvenanceSites } from './rop1-vm-boundaries-fast-audit.mjs';
import { applyStoryAction, drainStory, playStoryMini, routeTuple } from './rop1-story-route-review.mjs';
import { APPROVED_CHOICE_LABEL_CORRECTIONS } from '../../src/packs/rop1/application/vm.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const plain = value => JSON.parse(JSON.stringify(value));
const hash = data => createHash('sha256').update(data).digest('hex');
const ACTIONS = ['inspect', 'use', 'transferred', 'transferRow', 'transfer', 'combine', 'disassemble', 'edge', 'clear', 'point', 'choice'];
const seen = new Set();
export function normalizeEndingStep(step) {
  if (step.action) {
    const result = plain(step);
    // These maintained plans fold the physical stair click's edge precedence
    // into one action. Their browser drivers explicitly document this fold.
    if (step.mapId === 29 && step.action.inspect === 8 && step.action.use === 41 && step.action.transferRow === 24 && step.after === 27)
      result.action.edgeWin = 2;
    return result;
  }
  assert.ok(step.before && step.after);
  return { ...plain(step), action: Object.fromEntries(ACTIONS.filter(k => Object.hasOwn(step, k)).map(k => [k, plain(step[k])])),
    inv: [...step.before.inv], useBefore: [...step.before.use], after: step.after.mapId,
    expInv: [...step.after.inv], expUse: [...step.after.use] };
}
export async function readEndingPlans(root) {
  const inputs = new Map();
  const data = async name => {
    const relative = `tests/headless/${name}.mjs`, path = resolve(root, relative);
    inputs.set(relative, hash(readFileSync(path)));
    return import(pathToFileURL(path).href);
  };
  const first = (await data('first-chapter-data')).FIRST_CHAPTER_ROUTE;
  const last = (await data('fresh-ending1-data')).ENDING1_ROUTE;
  const prefix = plain([...first, { n: 103, mapId: 17, action: { mini: 0 } }, ...last]);
  const ending4 = (await data('fresh-ending4-data')).ENDING4_ROUTE;
  const plans = new Map([[1, prefix]]);
  // Branch from the actually reached choices, not from transplanted profiles.
  const branch = (through, pick) => {
    const p = plain(ending4.filter(s => s.n <= through));
    p[p.length - 1] = { n: through, mapId: p.at(-1).mapId, action: { choice: pick },
      select: { ...p.at(-1).select, pick } };
    return p;
  };
  plans.set(2, branch(159, 0)); plans.set(3, branch(193, 1));
  for (let id = 4; id <= 17; id++) {
    if (id === 8) continue;
    const m = await data(`fresh-ending${id}-data`);
    const p = m[`ENDING${id}_ROUTE`] ?? m[`ENDING${id}_STEPS`] ?? m[`ENDING${id}_NEW_STEPS`];
    assert.ok(Array.isArray(p) && p.length > 0, `Missing ending ${id} plan`);
    plans.set(id, p.map(normalizeEndingStep));
  }
  plans.set(0, [...prefix.filter(s => s.n <= 103), { n: 'expiry', mapId: 19, action: { timerExpiry: true } }]);
  plans.set(8, [...prefix.filter(s => s.n < 127), { n: 'expiry', mapId: 21, action: { timerExpiry: true } }]);
  return { plans, prefix, inputs };
}
function selectIdentity(s) {
  return { body: s.select?.bodyTextId, labels: s.select?.options.map(o => o.labelText) };
}
function verifyTuple(m, s, step, before = false) {
  const inventory = before ? step.inv : step.expInv, use = before ? step.useBefore : step.expUse;
  if (inventory) assert.deepEqual([...s.game.itemSlots], inventory, 'Historical inventory');
  if (use) assert.deepEqual([...s.game.useData], use, 'Historical use tuple');
  if (before) { assert.equal(s.mapId, step.mapId, 'Plan input map'); return; }
  if (step.after !== undefined) assert.equal(s.mapId, step.after, 'Historical destination');
  if (Object.hasOwn(step, 'pend')) assert.deepEqual(s.pendingRequest, step.pend, 'Historical request');
  if (Object.hasOwn(step, 'wait')) assert.equal(s.wait, step.wait, 'Historical wait');
  for (const [id, value] of Object.entries(step.obsEvents ?? {})) assert.equal(m.state.getSwitchEvent(s.game, Number(id)), value, `Historical event ${id}`);
  for (const [id, value] of Object.entries(step.obsKeywords ?? {})) assert.equal(m.state.getSwitchKeyword(s.game, Number(id)), value, `Historical keyword ${id}`);
}
export function replayEnding(m, corpus, id, plan, prefix, { onBeforeAction = null } = {}) {
  const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 });
  const rows = [], trace = [], executed = [], choices = [], execute = s.execute.bind(s);
  s.execute = (frame, ins) => { executed.push({ map: s.mapId, chunk: frame.id, offset: ins.offset, opcode: ins.opcode, operands: [...ins.operands] }); return execute(frame, ins); };
  s.startNewGame(); drainStory(s, [], trace);
  let review = null, prefixActions = 0;
  const run = (steps, phase) => {
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i], before = routeTuple(s); let action;
      try {
        onBeforeAction?.(s, { ending: id, phase, n: step.n });
        verifyTuple(m, s, step, true);
        if (step.action.choice !== undefined) {
          assert.equal(s.wait, 'select');
          const identity = selectIdentity(s), pick = step.action.choice;
          // Declared approved label corrections (APPROVED_CHOICE_LABEL_CORRECTIONS
          // in src/game/vm.js): the shipped route-data labels map to their
          // declared served strings; every other label must match verbatim.
          const expectedLabels = step.select ? step.select.labels.map((label) => {
            const declared = APPROVED_CHOICE_LABEL_CORRECTIONS.find(
              (c) => c.mapId === s.mapId && c.shipped === label);
            return declared ? declared.served : label;
          }) : null;
          if (step.select) assert.deepEqual(identity, { body: step.select.body, labels: expectedLabels }, 'Choice identity');
          assert.ok(Number.isInteger(pick) && pick >= 0 && pick < s.select.options.length);
          choices.push({ phase, n: step.n, map: s.mapId, ...identity, pick });
          s.respondSelect(pick); action = { choice: pick, identity };
        } else if (step.action.timerExpiry === true) {
          assert.ok(s.game.timer.running && s.game.timer.minutes > 0, 'Timer must be started by the actual story');
          // Supplied platform expiry notification; no OS elapsed-time claim.
          s.fireTimerExpiry(); action = { supplied_timer_expiry: true };
        } else if (step.action.edgeWin !== undefined) {
          assert.equal(step.action.edgeWin, 2); assert.equal(step.mapId, 29);
          assert.equal(step.action.inspect, 8); assert.equal(step.action.use, 41); assert.equal(step.action.transferRow, 24);
          const slot = s.game.itemSlots.indexOf(41); assert.ok(slot >= 0);
          // Touch the stair edge first, then confirm the transfer menu there: since aea0f2f6c/348f245b8 an edge contact is a
          // temporary foot cursor (item conditions false) and only the menu confirmation after the contact restores the item cursor.
          s.touchMoveTo(step.world.x, step.world.y);
          m.actions.transferItemTo(s, s.snapshot(), m.catalogs, slot, 24);
          assert.equal(m.actions.eligibleRoomEdge(s.snapshot()), 2, 'Actual post-touch edge must be enabled');
          action = { edge_wins: m.actions.tryRoomEdge(s, s.snapshot()) };
          assert.equal(action.edge_wins.dispatched, true);
        } else if (step.action.mini !== undefined) action = playStoryMini(m, s, step.action);
        else action = applyStoryAction(m, s, step);
        const expectsSelect = step.wait === 'select' || steps[i + 1]?.action.choice !== undefined;
        drainStory(s, [], trace, expectsSelect);
        verifyTuple(m, s, step);
        rows.push({ phase, n: step.n, input: step.action, before, action, after: routeTuple(s) });
      } catch (error) {
        review = { phase, n: step.n, before, input: step.action, after: routeTuple(s), select: selectIdentity(s), error: error.message };
        return false;
      }
    }
    return true;
  };
  if (![0, 1, 8].includes(id)) {
    if (run(prefix, 'first-cycle')) {
      assert.deepEqual(s.profile.endings, [2, 0, 0]);
      assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 1 });
      prefixActions = rows.length; s.resolveGameOver(); drainStory(s, [], trace);
      assert.equal(s.game.clearCount, 1); assert.equal(s.mapId, 0);
      run(plan, 'second-cycle');
    }
  } else run(plan, 'first-cycle');
  if (!review) {
    try {
      assert.equal(s.wait, 'gameover');
      assert.ok(executed.some(r => r.opcode === 54 && r.operands[0] === id), 'Requested ending opcode must execute');
      const mask = Array(3).fill(0); mask[id >> 3] |= 1 << (id & 7);
      if (![0, 1, 8].includes(id)) mask[0] |= 2;
      assert.deepEqual(s.profile.endings, mask);
    } catch (error) { review = { phase: 'terminal', error: error.message, after: routeTuple(s) }; }
  }
  const valid = instructionProvenanceSites(corpus.sites);
  assert.ok(executed.every(r => valid.has(JSON.stringify(r))), 'Instructions must come from original map locations or their Approved corrections');
  return { id, status: review ? 'MODEL_ROUTE_REVIEW_REQUIRED' : 'MODEL_ROUTE_REPLAYED',
    planned: plan.length + (![0, 1, 8].includes(id) ? prefix.length : 0), prefix_actions: prefixActions,
    rows, review, choices, trace, executed, terminal: routeTuple(s), profile: plain(s.profile) };
}
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runAllEndingsReview(root, ids = Array.from({ length: 18 }, (_, i) => i)) {
  root = resolve(root); assert.ok(!seen.has(root), 'Fresh process required'); seen.add(root);
  assert.ok(ids.length > 0 && new Set(ids).size === ids.length && ids.every(id => Number.isInteger(id) && id >= 0 && id < 18));
  const before = fingerprint(root), started = performance.now(), m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const { plans, prefix, inputs } = await readEndingPlans(root), rows = [];
  for (const id of ids) rows.push(replayEnding(m, corpus, id, plans.get(id), prefix));
  const after = fingerprint(root), unchanged = [...inputs].every(([p, h]) => hash(readFileSync(resolve(root, p))) === h);
  const sealed = before.fingerprint === after.fingerprint && unchanged;
  return { schema_version: 1, pack: 1, audit_kind: 'all-ending-fresh-input-model-reachability', full_pack_parity: 'NOT_PROVEN',
    status: !sealed ? 'INCOMPLETE' : rows.some(r => r.review) ? 'MODEL_ROUTE_REVIEW_REQUIRED' : 'MODEL_ROUTES_REPLAYED',
    source_before: before, source_after: after, inputs_unchanged: unchanged, input_sha256: Object.fromEntries(inputs),
    original_map_digest: corpus.raw_map_digest, rows,
    summary: { planned_endings: ids.length, replayed: rows.filter(r => !r.review).length,
      acquired_actions: rows.reduce((n, r) => n + r.rows.length, 0),
      maps_entered: [...new Set(rows.flatMap(r => r.trace.filter(t => t.type === 'mapEnter').map(t => t.mapId)))].sort((a, b) => a - b),
      original_instruction_sites: new Set(rows.flatMap(r => r.executed.map(i => JSON.stringify(i)))).size },
    not_checked: ['Web-model replay of historical input plans is not an independent native VM oracle',
      'No browser, physical device, OS schedule, audible output, full native-CPU route or whole-frame equivalence',
      'Timer endings0/8 use a supplied expiry notification only after the original story has started the timer',
      'All other profile/item/switch/map values are earned; there are no teleport/flag/item/auto-win writes',
      'Paint receipts and mini rule clocks are supplied; actual host menu and minigame view lifecycles are checked by separate tools',
      '18 ending targets do not mean every possible player action sequence or every instruction is reached'],
    duration_ms: Math.round(performance.now() - started) };
}
async function main() {
  let root = process.cwd(), output, ids; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const k = args[i]; assert.ok(['--root', '--output', '--ids'].includes(k) && !flags.has(k) && args[i + 1] && !args[i + 1].startsWith('--'), 'Usage: --root DIR --output NEW.json [--ids 0,1,...]');
    flags.add(k); const value = args[++i]; if (k === '--root') root = value; else if (k === '--output') output = value; else ids = value.split(',').map(Number);
  }
  if (output && existsSync(output)) throw new Error('Refusing existing evidence');
  const result = await runAllEndingsReview(root, ids);
  if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify(output ? { output, status: result.status, summary: result.summary, reviews: result.rows.filter(r => r.review).map(r => ({ id: r.id, review: r.review })), duration_ms: result.duration_ms } : result, null, 2));
  process.exitCode = result.status === 'MODEL_ROUTES_REPLAYED' ? 0 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
