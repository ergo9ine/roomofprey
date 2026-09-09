import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
import { readEndingPlans, replayEnding } from '../tools/rop-audit/rop1-all-endings-review.mjs';
import { forkSession } from '../tools/rop-audit/rop1-route-branches-review.mjs';
import { choiceStateKey, earnedActions } from '../tools/rop-audit/rop1-earned-actions-review.mjs';
import { boundaryActions, applyBoundaryAction, stepContinuation, reviewContinuations } from '../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { drainStory } from '../tools/rop-audit/rop1-story-route-review.mjs';

const root = resolve(import.meta.dirname, '..'); let m, corpus, first; const minis = new Map(), miniPlans = new Map();
before(async () => {
  m = await loadMiniExitModules(root); corpus = readVmCorpus(root, m);
  m.saves = await import(pathToFileURL(resolve(root, 'src/storage/saves.js')));
  m.saveFingerprint = m.saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const { plans, prefix } = await readEndingPlans(root);
  for (const step of [...prefix, ...plans.get(10)]) if (step.action.mini !== undefined) miniPlans.set(step.action.mini, step.action);
  for (const id of [1, 10]) {
    const r = replayEnding(m, corpus, id, plans.get(id), prefix, { onBeforeAction(s) {
      if (!first && s.mapId === 0 && !s.busy) first = forkSession(s);
      if (s.wait === 'minigame' && !minis.has(s.pendingRequest.id)) minis.set(s.pendingRequest.id, forkSession(s));
    } }); assert.equal(r.review, null);
  }
  assert.equal(minis.size, 7);
});
test('save/load writes a real envelope and observes pre-return C0 without changing the seed', () => {
  const key = choiceStateKey(first), r = stepContinuation(m, first, { kind: 'save-load' });
  assert.equal(choiceStateKey(first), key); assert.ok(r.executed.length > 0);
  assert.deepEqual(r.s.game.itemSlots, first.game.itemSlots); assert.deepEqual(r.s.exportProfile(), first.exportProfile());
  assert.deepEqual(r.detail.persisted_keys, [m.saves.slotKey(m.saves.RUN_SLOT)]);
  assert.ok(r.executed.every(i => corpus.sites.some(c => JSON.stringify(c) === JSON.stringify(i))));
});
test('wrong answers earn the real failure popup and callback for all four applicable minis', () => {
  for (const id of [2, 4, 5, 6]) {
    const r = stepContinuation(m, minis.get(id), { kind: 'mini-wrong-confirm', id });
    assert.equal(r.detail.result.outcome, 'failure'); assert.equal(r.detail.result.successFlag, null);
    assert.deepEqual(r.detail.inputs, [{ type: 'confirm' }, { type: 'confirm' }, { type: 'confirm' }]);
    assert.ok(r.executed.length > 0);
  }
});
test('cancel returns only from slate; unsupported cancels cannot fabricate results', () => {
  for (const [id, s] of minis) {
    const r = stepContinuation(m, s, { kind: 'mini-cancel', id });
    if (id === 3) assert.equal(r.detail.result.outcome, 'return');
    else { assert.equal(r.detail.result, null); assert.equal(choiceStateKey(r.s), choiceStateKey(s)); }
  }
});
test('mini success is earned through the maintained actual-input plan, including ID6', () => {
  for (const [id, s] of minis) {
    const r = stepContinuation(m, s, { kind: 'mini-solve', id, plan: miniPlans.get(id) });
    assert.equal(r.detail.result.outcome, id === 3 ? 'return' : 'success');
    assert.ok(r.detail.inputs.length > 1); assert.ok(!r.detail.inputs.some(i => i.type === 'setDigits'));
  }
});
test('room timeout requires an earned running clock and a genuine retry is observed', () => {
  assert.ok(!boundaryActions(m, first, miniPlans).some(a => a.kind === 'room-timeout'));
  assert.throws(() => stepContinuation(m, first, { kind: 'room-timeout' }), /never started/);
  const seed = [...minis.values()].find(s => s.game.timer.running && s.game.timer.minutes > 0);
  assert.ok(seed); const r = stepContinuation(m, seed, { kind: 'mini-timeout', id: seed.pendingRequest.id });
  assert.equal(r.detail.result.outcome, 'timeout'); assert.equal(r.s.wait, 'gameover');
  const retry = stepContinuation(m, r.s, { kind: 'gameover-resolve', id: 0 });
  assert.equal(retry.s.mapId, 16); assert.ok(retry.executed.length);
});
test('observer restores the prototype after invalid inputs and busy-save rejection', () => {
  const execute = m.core.GameSession.prototype.execute;
  for (const [seed, action] of [[first, { kind: 'inject', map: 109 }], [minis.get(0), { kind: 'save-load' }], [minis.get(0), { kind: 'mini-cancel', id: 6 }]]) {
    assert.throws(() => stepContinuation(m, seed, action)); assert.equal(m.core.GameSession.prototype.execute, execute);
  }
});
test('two real consecutive inspect inputs preserve the original seed and execute only original sites', () => {
  const before = choiceStateKey(first), a = earnedActions(m, first).find(a => a.kind === 'inspect');
  const one = stepContinuation(m, first, a); drainStory(one.s);
  const next = earnedActions(m, one.s).find(a => a.kind === 'inspect'); assert.ok(next);
  const two = stepContinuation(m, one.s, next);
  assert.equal(choiceStateKey(first), before); assert.ok(two.executed.length);
});
test('only the real save API restores checkpoints; arbitrary state/teleport injection is absent', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-earned-continuations-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|insertItem\(|\.deserialize\(|\.importCheckpoint\(/);
  assert.match(source, /m\.saves\.saveGame\(/); assert.match(source, /m\.saves\.loadGame\(/);
  assert.match(source, /full_pack_parity: 'NOT_PROVEN'/);
});
test('CLI rejects bad or duplicate options and existing evidence paths', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-earned-continuations-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--maps', '0,'], ['--max-actions', '0'], ['--bad'], ['--boundaries-only', '--boundaries-only']]) {
    assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }).status, 2);
  }
});
