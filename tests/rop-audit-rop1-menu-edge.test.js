import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from '../tools/rop-audit/rop1-all-endings-review.mjs';
import { forkSession } from '../tools/rop-audit/rop1-route-branches-review.mjs';
import { earnedActions, applyEarnedAction, choiceStateKey } from '../tools/rop-audit/rop1-earned-actions-review.mjs';
import { stepContinuation, menuEdgeActions, continuationStateKey, reviewContinuations } from '../tools/rop-audit/rop1-earned-continuations-review.mjs';

let m, seed, returnSeed, source, corpus;
before(async () => {
  const root = resolve(import.meta.dirname, '..'); m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m);
  const { plans, prefix } = await readEndingPlans(root);
  const r = replayEnding(m, corpus, 15, plans.get(15), prefix, { onBeforeAction(s, from) {
    if (!seed && s.mapId === 29 && s.game.itemSlots.includes(39) && m.actions.isRoomIdle(s.snapshot())) { seed = forkSession(s); source = from; }
  } });
  assert.equal(r.review, null); assert.deepEqual(source, { ending: 15, phase: 'second-cycle', n: 191 });
  const other = replayEnding(m, corpus, 13, plans.get(13), prefix, { onBeforeAction(s, from) {
    if (from.phase === 'second-cycle' && from.n === 188) returnSeed = forkSession(s);
  } });
  assert.equal(other.review, null); assert.equal(returnSeed.mapId, 29);
});
test('menu item selection then genuine edge movement reaches previously missing original map29/F6', () => {
  const before = choiceStateKey(seed), pick = earnedActions(m, seed).find(a => a.kind === 'pick-use' && a.item === 39); assert.ok(pick);
  const armed = stepContinuation(m, seed, pick); assert.equal(armed.executed.length, 0);
  assert.deepEqual(armed.s.game.useData, [39, pick.slot, 0]); assert.equal(armed.s.game.cursorType, 1);
  const moved = stepContinuation(m, armed.s, { kind: 'edge', edge: 2 });
  const expected = { map: 29, chunk: 6, offset: 0, opcode: 37, operands: [255, 9] };
  assert.deepEqual(moved.executed, [expected]); assert.ok(corpus.sites.some(i => JSON.stringify(i) === JSON.stringify(expected)));
  assert.equal(moved.detail.dispatched, true); assert.ok(moved.detail.steps > 0); assert.equal(choiceStateKey(seed), before);
});

test('owned item41 then the same edge earns the alternate map27 entry and all seven F2 instructions', () => {
  const before = choiceStateKey(returnSeed), pick = menuEdgeActions(m, returnSeed, 0).find(a => a.kind === 'pick-use' && a.item === 41);
  assert.ok(pick); const armed = stepContinuation(m, returnSeed, pick);
  const moved = stepContinuation(m, armed.s, { kind: 'edge', edge: 2 });
  assert.equal(moved.detail.dispatched, true); assert.equal(moved.s.mapId, 27);
  const expected = corpus.sites.filter(i => i.map === 27 && i.chunk === 2); assert.equal(expected.length, 7);
  assert.deepEqual(moved.executed.filter(i => i.map === 27 && i.chunk === 2), expected);
  assert.equal(choiceStateKey(returnSeed), before);
});

test('finite menu-edge lane separates input stages and retains the same earned state in both stages', async () => {
  const menu = menuEdgeActions(m, seed, 0); assert.ok(menu.length);
  assert.ok(menu.every(a => ['pick-use', 'transfer-arm', 'select-use-character', 'cycle-use', 'clear-use', 'reset-use-actor'].includes(a.kind)));
  assert.deepEqual(menuEdgeActions(m, seed, 1), [{ kind: 'edge', edge: 2 }]);
  assert.notEqual(continuationStateKey(seed, 0, true), continuationStateKey(seed, 1, true));
  assert.equal(continuationStateKey(seed, 1, true), continuationStateKey(seed, 2, true));
  assert.equal(continuationStateKey(seed, 0), continuationStateKey(seed, 1));
  await assert.rejects(reviewContinuations('.', { menuEdgesOnly: true, inspectOnly: true }), /Conflicting/);
  await assert.rejects(reviewContinuations('.', { menuEdgesOnly: true, depth: 3 }), /exactly two/);
});
test('transfer, actor, cycle, reset and clear operations use earned inventory and preserve the original seed', () => {
  const before = choiceStateKey(seed), actions = earnedActions(m, seed);
  for (const kind of ['transfer-arm', 'select-use-character', 'cycle-use']) {
    const a = actions.find(a => a.kind === kind); assert.ok(a); assert.equal(stepContinuation(m, seed, a).executed.length, 0);
  }
  const armed = stepContinuation(m, seed, actions.find(a => a.kind === 'pick-use' && a.item === 39)).s;
  const reset = stepContinuation(m, armed, { kind: 'reset-use-actor' }).s;
  assert.deepEqual(reset.game.useData, [39, armed.game.useData[1], -1]); assert.equal(reset.game.cursorType, 0);
  const cleared = stepContinuation(m, armed, { kind: 'clear-use' }).s;
  assert.deepEqual(cleared.game.useData, [-1, -1, -1]); assert.equal(cleared.game.cursorType, 0); assert.equal(choiceStateKey(seed), before);
});
test('unowned item, stale slot, locked actor and busy room cannot fabricate menu state', () => {
  for (const a of [{ kind: 'pick-use', slot: 99, item: 39 }, { kind: 'pick-use', slot: 0, item: 99 }, { kind: 'transfer-arm', slot: 0, item: seed.game.itemSlots[0], row: 999 }, { kind: 'select-use-character', row: 999 }]) {
    const s = forkSession(seed); assert.throws(() => applyEarnedAction(m, s, a));
  }
  const s = forkSession(seed); s.wait = 'dialogue';
  assert.throws(() => applyEarnedAction(m, s, { kind: 'pick-use', slot: 0, item: s.game.itemSlots[0] }), /idle room/);
});
