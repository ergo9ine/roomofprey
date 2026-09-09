import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { replayFirstCycle, applyStoryAction, playStoryMini, drainStory, routeTuple } from '../tools/rop-audit/rop1-story-route-review.mjs';

const root = resolve(import.meta.dirname, '..'); let modules, result;
before(async () => { modules = await loadMiniExitModules(root); result = await replayFirstCycle(root, { modules }); });
const fresh = () => { const s = new modules.core.GameSession({ ...modules.originalContext, clearCount: 0 }); s.startNewGame(); drainStory(s); return s; };
test('fresh first-cycle155 actions earn ending1, with no supplied inventory or ending bits', () => {
  assert.equal(result.review, null); assert.equal(result.rows.length, 155); assert.equal(result.corpus.maps, 71);
  assert.deepEqual(result.opening, { map: 0, inventory: [], use: [-1, -1, -1], wait: null, pending: null });
  assert.equal(result.terminal.map, 109); assert.deepEqual(result.terminal.pending, { type: 'gameover', id: 1 });
  assert.deepEqual(result.profile.endings, [2, 0, 0]);
});
test('six mini results are earned by rule inputs, including slate return rather than false success', () => {
  const rows = result.rows.filter(r => r.input.mini !== undefined);
  assert.deepEqual(rows.map(r => r.input.mini), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(rows.map(r => r.action.result.outcome), ['success', 'success', 'success', 'return', 'success', 'success']);
  assert.ok(rows.every(r => r.action.inputs.length > 1 && r.action.inputs.every(a => a.type !== 'setDigits')));
  assert.equal(rows.find(r => r.input.mini === 0).action.inputs.filter(a => a.type === 'hit').length, 90);
});
test('actual ending instruction is observed at its original map site, not dispatched by the audit', () => {
  const endings = result.executed.filter(r => r.opcode === 54);
  assert.equal(endings.length, 1); assert.equal(endings[0].map, 109); assert.deepEqual(endings[0].operands, [1]);
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-story-route-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|\.fromJSON\(/);
});
test('teleport and arbitrary dispatch verbs are refused before any state change', () => {
  const s = fresh(), before = routeTuple(s);
  for (const action of [{ enter: 109 }, { dispatch: 11 }, { opening: true }, { inspect: 2, setEvent: 1 }]) assert.throws(() => applyStoryAction(modules, s, { mapId: 0, action }), /Unsupported\/facade/);
  assert.deepEqual(routeTuple(s), before);
});
test('fabricated hotspot and unowned item are not silently admitted by inspect', () => {
  const s = fresh();
  assert.throws(() => applyStoryAction(modules, s, { mapId: 0, world: { x: 95.1, y: 127.2 }, action: { inspect: 999 } }), /Non-live hotspot/);
  assert.throws(() => applyStoryAction(modules, s, { mapId: 0, world: { x: 95.1, y: 127.2 }, action: { inspect: 2, use: 29 } }), /Unowned item/);
});
test('a stale expected tuple stops at the first drift and preserves the failing state', async () => {
  const r = await replayFirstCycle(root, { modules, mutatePlan: plan => { plan[0].expInv = [999]; } });
  assert.equal(r.rows.length, 0); assert.equal(r.review.n, 1); assert.match(r.review.error, /Historical after inventory/);
  assert.deepEqual(r.review.after.inventory, []);
});
test('a mini cannot be solved before the actual pending VM request exists', () => {
  assert.throws(() => playStoryMini(modules, fresh(), { mini: 0 }));
});
test('a wrong puzzle input plan is not replaced by a canned solution or granted success', async () => {
  const r = await replayFirstCycle(root, { modules, mutatePlan: plan => { plan.find(p => p.n === 118).action.cells = []; } });
  assert.equal(r.rows.length, 117); assert.equal(r.review.n, 118); assert.match(r.review.error, /Mini2 not earned/);
  assert.deepEqual(r.terminal.pending, { type: 'minigame', id: 2 });
});
test('CLI rejects duplicate/unknown/missing options and existing evidence', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-story-route-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
