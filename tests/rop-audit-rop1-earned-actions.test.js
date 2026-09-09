import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { drainStory } from '../tools/rop-audit/rop1-story-route-review.mjs';
import { earnedActions, earnedStateKey, choiceStateKey, applyEarnedAction, probeEarnedAction } from '../tools/rop-audit/rop1-earned-actions-review.mjs';

const root = resolve(import.meta.dirname, '..'); let m;
before(async () => { m = await loadMiniExitModules(root); });
function fresh() { const s = new m.core.GameSession({ ...m.originalContext, clearCount: 0 }); s.startNewGame(); drainStory(s); return s; }
test('empty earned bag generates no supplied-item or locked-character probes', () => {
  const s = fresh(), key = earnedStateKey(s), actions = earnedActions(m, s);
  assert.ok(actions.length > 0); assert.ok(actions.every(a => a.kind === 'inspect' || a.kind === 'edge'));
  assert.equal(earnedStateKey(s), key);
});
test('forked probe preserves the earned seed exactly and executes actual map instructions', () => {
  const s = fresh(), key = earnedStateKey(s), a = earnedActions(m, s).find(a => a.kind === 'inspect');
  const r = probeEarnedAction(m, s, a);
  assert.equal(earnedStateKey(s), key); assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes_remaining, 0);
  assert.ok(r.terminals.some(row => row.executed.length > 0));
  assert.ok(r.terminals.flatMap(row => row.executed).every(i => Number.isInteger(i.map) && Number.isInteger(i.offset)));
});
test('stale hotspot, fabricated item and arbitrary operation cannot dispatch', () => {
  const s = fresh(), a = earnedActions(m, s).find(a => a.kind === 'inspect');
  assert.throws(() => applyEarnedAction(m, s, { ...a, hit: { ...a.hit, eventId: 999 } }), /Target must still be live/);
  assert.throws(() => applyEarnedAction(m, s, { ...a, kind: 'use', slot: 0, item: 29 }), /Unowned slot/);
  assert.throws(() => applyEarnedAction(m, s, { kind: 'teleport', map: 109 }), /Unsupported earned action/);
});
test('choice continuations are all visited and budget exhaustion is explicit', () => {
  class Fake {
    constructor() { this.wait = 'select'; this.select = { options: [0, 1] }; this.error = null; this.mapId = 0; this.game = { itemSlots: [], useData: [] }; this.pendingRequest = null; this.calls = []; }
    get busy() { return this.wait !== null; }
    execute() {}
    drainEffects() { return []; }
    respondSelect(choice) { this.calls.push(choice); if (this.calls.length === 2) { this.wait = null; this.select = null; } }
  }
  const seed = new Fake(), r = probeEarnedAction({}, seed, { choice: 0 });
  assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes, 3); assert.equal(r.choice_nodes_remaining, 0);
  assert.deepEqual(r.terminals.filter(t => t.terminal.wait === null).map(t => t.choices), [[0], [1]]);
  const capped = probeEarnedAction({}, seed, { choice: 0 }, { maxChoiceNodes: 1 });
  assert.equal(capped.choice_nodes_remaining, 2); assert.deepEqual(seed.calls, []);
});
test('tool never supplies maps, switches, items, fake successes or direct VM opcodes', () => {
  const source = readFileSync(resolve(root, 'tools/rop-audit/rop1-earned-actions-review.mjs'), 'utf8');
  assert.doesNotMatch(source, /\.enterMap\(|\.loadMap\(|setSwitch\w*\(|insertItem\(|resolveMinigame\(|\.fromJSON\(/);
  assert.match(source, /full_pack_parity: 'NOT_PROVEN'/);
});
test('choice identity excludes only request generations, never gameplay state', () => {
  const a = { game: { questBytes: [1] }, selectGen: 1, select: { id: 'one', gen: 1, options: [0, 1] } };
  const b = structuredClone(a); b.selectGen = 2; b.select.id = 'two'; b.select.gen = 2;
  assert.notEqual(earnedStateKey(a), earnedStateKey(b)); assert.equal(choiceStateKey(a), choiceStateKey(b));
  b.game.questBytes[0] = 2; assert.notEqual(choiceStateKey(a), choiceStateKey(b));
});
test('return-to-same-choice cycle is explicit and the other branch still executes', () => {
  class Loop {
    constructor() { this.wait = 'select'; this.selectGen = 0; this.select = { id: 's0', gen: 0, options: [0, 1] }; this.error = null; this.mapId = 0; this.game = { itemSlots: [], useData: [] }; this.pendingRequest = null; }
    get busy() { return this.wait !== null; }
    execute() {}
    drainEffects() { return []; }
    respondSelect(choice) { this.selectGen++; if (choice === 0) { this.select.id = `s${this.selectGen}`; this.select.gen = this.selectGen; } else { this.wait = null; this.select = null; } }
  }
  const r = probeEarnedAction({}, new Loop(), { choice: 0 });
  assert.equal(r.failures.length, 0); assert.equal(r.choice_nodes_remaining, 0); assert.equal(r.cycles.length, 1);
  assert.equal(r.terminals.at(-1).terminal.wait, null); assert.deepEqual(r.terminals.at(-1).choices, [1]);
});
test('CLI refuses duplicate options, malformed maps, invalid budgets and overwrites', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-earned-actions-review.mjs');
  for (const args of [['--output', tool], ['--root'], ['--root', '.', '--root', '.'], ['--maps', '0,'], ['--maps', '0,0'], ['--max-actions', '0'], ['--bad', 'x']]) {
    const r = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(r.status, 2);
  }
});
