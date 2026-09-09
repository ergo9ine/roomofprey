import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPack1NativeRandom, pack1NativeRandom } from '../src/game/native-random.js';
import { GameSession } from '../src/game/vm.js';
import * as saves from '../src/storage/saves.js';
import { loadMiniExitModules } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { forkSession, stateKey as routeStateKey } from '../tools/rop-audit/rop1-route-branches-review.mjs';
import { earnedStateKey, choiceStateKey } from '../tools/rop-audit/rop1-earned-actions-review.mjs';
import { applyBoundaryAction } from '../tools/rop-audit/rop1-earned-continuations-review.mjs';
import { drainStory } from '../tools/rop-audit/rop1-story-route-review.mjs';

const root = resolve(import.meta.dirname, '..');
const modules = loadMiniExitModules(root);
function advance(random, n) { for (let i = 0; i < n; i++) random.next(); }
async function earnedSession() {
  const m = await modules;
  const s = new GameSession({ ...m.originalContext, nativeRandom: createPack1NativeRandom() });
  s.startNewGame(); drainStory(s);
  assert.equal(saves.canSaveAt(s.snapshot()).ok, true);
  return s;
}

test('native stream clone retains earned history across wraps and isolates future draws', () => {
  const source = createPack1NativeRandom(); advance(source, 97);
  const before = source.snapshot(), branch = source.clone(), witness = source.clone();
  assert.notEqual(branch, source); assert.ok(Object.isFrozen(branch));
  assert.deepEqual(branch.snapshot(), before);
  const expected = Array.from({ length: 100 }, () => witness.next());
  assert.deepEqual(Array.from({ length: 100 }, () => branch.next()), expected);
  assert.deepEqual(source.snapshot(), before, 'branch draws cannot consume the earned seed');
  assert.deepEqual(Array.from({ length: 100 }, () => source.next()), expected);
  assert.deepEqual(source.snapshot(), branch.snapshot());
});

test('actual audit fork clones the stream and rejects shared or reset-stream negative controls', async () => {
  const seed = await earnedSession(); advance(seed.nativeRandom, 37);
  const before = seed.nativeRandom.snapshot(), branch = forkSession(seed);
  assert.equal(Object.getPrototypeOf(branch), Object.getPrototypeOf(seed));
  assert.notEqual(branch.game, seed.game); assert.equal(branch.mapsById, seed.mapsById);
  advance(branch.nativeRandom, 4);
  assert.deepEqual(seed.nativeRandom.snapshot(), before);
  assert.equal(branch.nativeRandom.snapshot().draws, before.draws + 4);

  const shared = { ...seed.nativeRandom, clone() { return this; } };
  assert.throws(() => forkSession({ nativeRandom: shared }), /independent native random/);
  const reset = { ...seed.nativeRandom, clone: () => createPack1NativeRandom() };
  assert.throws(() => forkSession({ nativeRandom: reset }), /retain native random history/);
});

test('all three audit state keys distinguish RNG-only histories instead of serializing functions as empty objects', async () => {
  const seed = await earnedSession(), branch = forkSession(seed);
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.equal(key(seed), key(branch));
  branch.nativeRandom.next();
  assert.deepEqual(branch.serialize(), seed.serialize(), 'only process RNG history differs');
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(seed), key(branch));
});

test('audit forks and all state keys retain a pending cursor-camera reservation', async () => {
  const seed = await earnedSession(), branch = forkSession(seed);
  branch.cursorCameraTarget = { x: 0, y: 0 };
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(seed), key(branch));
  const next = forkSession(branch);
  assert.deepEqual(next.cursorCameraTarget, branch.cursorCameraTarget);
  assert.notEqual(next.cursorCameraTarget, branch.cursorCameraTarget);
  next.cursorCameraTarget.x++;
  assert.equal(branch.cursorCameraTarget.x, 0);
  for (const key of [routeStateKey, earnedStateKey, choiceStateKey]) assert.notEqual(key(next), key(branch));
});

test('real checkpoint save/load retains the fork process stream without changing the save format or singleton', async () => {
  const m = await modules, seed = await earnedSession(); advance(seed.nativeRandom, 43);
  const branch = forkSession(seed), before = seed.nativeRandom.snapshot(), globalBefore = pack1NativeRandom.snapshot();
  const fingerprint = saves.fingerprintOf(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const result = applyBoundaryAction({ ...m, saves, saveFingerprint: fingerprint }, branch, { kind: 'save-load' });
  assert.equal(result.session.nativeRandom, branch.nativeRandom, 'new VM keeps the same fork process stream');
  result.session.nativeRandom.next();
  assert.ok(branch.nativeRandom.snapshot().draws > before.draws);
  assert.deepEqual(seed.nativeRandom.snapshot(), before);
  assert.deepEqual(pack1NativeRandom.snapshot(), globalBefore);

  const data = new Map(), storage = { getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  const { envelope } = saves.saveGame(storage, saves.RUN_SLOT, seed, { fingerprint, timerRemainingMs: 0 });
  assert.equal(JSON.stringify(envelope).includes('nativeRandom'), false, 'process RNG is not a room-save field');
  const originalDefault = saves.loadGame(storage, saves.RUN_SLOT, m.originalContext, { fingerprint }).session;
  assert.equal(originalDefault.nativeRandom, pack1NativeRandom, 'production defaults retain the process singleton');
  assert.deepEqual(pack1NativeRandom.snapshot(), globalBefore);
});

test('test/debug deserialize preserves an explicitly supplied stream and leaves its payload unchanged', async () => {
  const m = await modules, seed = await earnedSession(); advance(seed.nativeRandom, 11);
  const payload = seed.serialize(), before = JSON.stringify(payload), branch = seed.nativeRandom.clone();
  const loaded = GameSession.deserialize(payload, { ...m.originalContext, nativeRandom: branch });
  assert.equal(loaded.nativeRandom, branch);
  assert.deepEqual(branch.snapshot(), seed.nativeRandom.snapshot());
  assert.equal(JSON.stringify(payload), before);
  assert.equal(Object.hasOwn(payload, 'nativeRandom'), false);
});
