import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COLLISION_CALLS, collisionCommands, collisionChunks, compareCollisions, earnedHitProbes } from '../tools/rop-audit/rop1-object-collision-cpu-audit.mjs';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { readVmCorpus } from '../tools/rop-audit/rop1-vm-boundaries-fast-audit.mjs';
const one = model => [{ map: 24, index: 1, motion: 1, model }];
const native = values => ({ status: 'CALLS_RETURNED', observations: values.map((v, i) => ({ call: COLLISION_CALLS[i], r0: v >>> 0 })) });
test('negative native dimensions survive decoding and are never called zero/empty', () => {
  const r = compareCollisions(one({ x: 141, y: 192, w: 255, h: 255 }), native([141, 192, -1, -1]));
  assert.equal(r[0].native.w, -1); assert.equal(r[0].native_zero_extent, false); assert.equal(r[0].equal, false);
});
test('positive matching rectangles and truly zero extents are controls, not forced differences', () => {
  assert.equal(compareCollisions(one({ x: 8, y: 9, w: 10, h: 11 }), native([8, 9, 10, 11]))[0].equal, true);
  assert.equal(compareCollisions(one(null), native([90, 80, 0, 1]))[0].equal, true);
});

test('observed empty-frame fallback and secondary-only rectangles remain distinct from signed extents', () => {
  const cases = one({ x: 0, y: 0, w: 24, h: 24 });
  cases[0].model_mode = 'missing-frame-fallback';
  assert.equal(compareCollisions(cases, native([0, 0, 0, 0]))[0].difference_kind, 'known-empty-frame-fallback');
  cases[0].model_mode = 'explicit-current-frame';
  cases[0].collision_records = [{ collisionA: { present: false }, collisionB: { present: true } }];
  assert.equal(compareCollisions(cases, native([0, 0, 0, 0]))[0].difference_kind, 'secondary-only-collision');
  assert.equal(compareCollisions(one({ x: 1, y: 2, w: 255, h: 255 }), native([1, 2, -1, -1]))[0].difference_kind, 'signed-extent');
});
test('missing, reordered or incomplete original observations fail closed', () => {
  for (const mutate of [r => r.observations.pop(), r => r.observations.reverse(), r => { r.status = 'INCOMPLETE'; }]) {
    const r = native([1, 2, 3, 4]); mutate(r); assert.throws(() => compareCollisions(one(null), r));
  }
});
test('commands use original map loader, motion setter and all four original geometry functions', () => {
  const commands = collisionCommands(one(null));
  assert.deepEqual(commands.at(-5), { call: 'AniObject_SetMotion', args: [1, 1] });
  assert.deepEqual(commands.slice(-4).map(c => c.call), COLLISION_CALLS);
  assert.ok(commands.some(c => c.call === 'onMsgLoadMap' && c.args[0] === 24));
  assert.ok(commands.every(c => !Object.hasOwn(c, 'write')));
});
test('earned hit probes must replay a real first-cycle route and do not edit flags or model targets', () => {
  const source = readFileSync(resolve(import.meta.dirname, '../tools/rop-audit/rop1-object-collision-cpu-audit.mjs'), 'utf8');
  assert.match(source, /replayEnding\(m, corpus, id/); assert.match(source, /assert\.equal\(r\.review, null,/);
  assert.doesNotMatch(source, /setSwitch\w*\(|insertItem\(|\.enterMap\(|\.loadMap\(|\.deserialize\(/);
});

test('earned collision probes skip a hidden earlier motion state and use the later visible normal route', async () => {
  const root = resolve(import.meta.dirname, '..'), m = await loadMiniExitModules(root), corpus = readVmCorpus(root, m);
  const geometry = [{ map: 24, index: 1, motion: 1, equal: false, native: { x: 141, y: 192, w: -1, h: -1 } },
    { map: 24, index: 7, motion: 1, equal: false, native: { x: 119, y: 96, w: -20, h: -13 } }];
  const r = await earnedHitProbes(root, m, corpus, geometry, [1]);
  assert.equal(r.baseline_actions, 155); assert.deepEqual(new Set(r.probes.map(p => p.index)), new Set([1, 7]));
  assert.ok(r.probes.every(p => p.source.phase === 'first-cycle' && p.source.n === 150));
  assert.deepEqual(r.unprobed_cases, []);
});
test('bounded map chunks retain every object case exactly once without raising native runtime budgets', () => {
  const cases = Array.from({ length: 25 }, (_, map) => ({ map, index: 0, motion: 0, model: null }));
  const chunks = collisionChunks(cases, cases.map(c => c.map));
  assert.deepEqual(chunks.map(c => c.maps.length), [8, 8, 8, 1]); assert.deepEqual(chunks.flatMap(c => c.cases), cases);
  assert.throws(() => collisionChunks(cases, [], 8)); assert.throws(() => collisionChunks(cases, [0, 0], 8));
  assert.throws(() => collisionChunks(cases, cases.map(c => c.map), 99));
});
