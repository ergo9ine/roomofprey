/** Focused tests for the permanent maintenance tools.
 *
 * Ownership: maintenance-tools. Covers only the deterministic primitives
 * and invariant properties exported by scripts/qa-fuzz.mjs, local ESM
 * resolution in scripts/qa-static.mjs, plus one real
 * checkpoint roundtrip at legal idle. Never touches product source, never
 * duplicates the orchestrator, no wall-clock or random seeds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveRelative } from '../scripts/qa-static.mjs';
import {
  mulberry32,
  stableStringify,
  hashSnapshot,
  checkInvariants,
} from '../scripts/qa-fuzz.mjs';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));

test('static linkage resolves existing URL query and fragment module instances', () => {
  const from = fileURLToPath(import.meta.url);
  const expected = fileURLToPath(new URL('../scripts/qa-static.mjs', import.meta.url));
  for (const suffix of ['', '?inert-synthetic-control', '#control', '?control=1#instance']) {
    assert.equal(resolveRelative(from, '../scripts/qa-static.mjs' + suffix), expected);
  }
});

test('static linkage decodes URL path escapes without treating encoded delimiters as queries', () => {
  const from = fileURLToPath(import.meta.url);
  const expected = fileURLToPath(new URL('../scripts/qa-static.mjs', import.meta.url));
  assert.equal(resolveRelative(from, '../scripts/qa%2Dstatic.mjs?control#instance'), expected);
  assert.equal(resolveRelative(from, '../scripts/qa-static.mjs%3Fcontrol'), null);
  assert.equal(resolveRelative(from, '../scripts/qa-static.mjs%23instance'), null);
  assert.equal(resolveRelative(from, '../scripts/qa%2Fstatic.mjs'), null);
});

test('static linkage still rejects missing targets with URL query or fragment', () => {
  const from = fileURLToPath(import.meta.url);
  for (const suffix of ['', '?control', '#instance', '?control#instance']) {
    assert.equal(resolveRelative(from, '../scripts/qa-static-missing-target.mjs' + suffix), null);
  }
});

function freshSession() {
  const session = new GameSession({ mapsJson, spritesJson, clearCount: 0 });
  session.startNewGame();
  return session;
}

/** Ordinary input only: dialogue/popup/animation/title/select. */
function driveToIdle(session, maxSteps = 30000) {
  for (let step = 0; step < maxSteps; step += 1) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'select': session.respondSelect(0); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
  throw new Error('drive: budget exceeded before room idle');
}

test('mulberry32 is deterministic per seed and varies across seeds', () => {
  const a = mulberry32(7);
  const b = mulberry32(7);
  const c = mulberry32(8);
  const seqA = [a(), a(), a()];
  const seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual([c(), c(), c()], seqA);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
});

test('stableStringify ignores key order; hashSnapshot is stable and sensitive', () => {
  assert.equal(stableStringify({ b: 1, a: [2, { d: 4, c: 3 }] }), stableStringify({ a: [2, { c: 3, d: 4 }], b: 1 }));
  const snap = freshSession().snapshot();
  assert.equal(hashSnapshot(snap), hashSnapshot(JSON.parse(JSON.stringify(snap))));
  assert.notEqual(hashSnapshot(snap), hashSnapshot({ ...snap, mapId: (snap.mapId ?? 0) + 1 }));
});

test('checkInvariants passes a live snapshot and flags each corruption shape', () => {
  const session = freshSession();
  const snap = { ...session.snapshot(), profileEndings: [...session.getProfile().endings] };
  const clean = checkInvariants(snap, null);
  assert.deepEqual(clean.issues, []);
  assert.deepEqual(clean.endings, [0, 0, 0]);

  assert.match(checkInvariants({ ...snap, error: { message: 'boom' } }, null).issues.join(), /vm-error/);
  assert.match(checkInvariants({ ...snap, inventory: [1, null, 2] }, null).issues.join(), /inventory-hole/);
  assert.match(checkInvariants({ ...snap, inventory: new Array(16).fill(0) }, null).issues.join(), /inventory-shape/);
  const badBanks = { ...snap.switches, events: [...snap.switches.events] };
  badBanks.events[0] = 999;
  assert.match(checkInvariants({ ...snap, switches: badBanks }, null).issues.join(), /bank-width/);
  assert.match(
    checkInvariants({ ...snap, camera: { x: Number.NaN, y: 0 } }, null).issues.join(), /camera-nonfinite/);
  // Unlocks only ever turn on: a cleared bit is a finding, a kept bit is not.
  assert.match(
    checkInvariants({ ...snap, profileEndings: [0, 0, 0] }, [1, 0, 0]).issues.join(), /profile-relock/);
  assert.deepEqual(checkInvariants({ ...snap, profileEndings: [1, 0, 0] }, [1, 0, 0]).issues, []);
});

test('checkpoint roundtrip at legal idle preserves run and outside profile', () => {
  const session = freshSession();
  driveToIdle(session);
  const before = session.snapshot();
  const profileBefore = JSON.stringify(session.exportProfile());
  const checkpoint = session.exportCheckpoint({});
  const restored = GameSession.importCheckpoint(JSON.parse(JSON.stringify(checkpoint)), {
    mapsJson, spritesJson,
  });
  driveToIdle(restored);
  const after = restored.snapshot();
  assert.equal(after.mapId, before.mapId);
  assert.deepEqual(after.inventory, before.inventory);
  assert.deepEqual(after.switches, before.switches);
  assert.equal(JSON.stringify(session.exportProfile()), profileBefore);
});

test('corrupted checkpoint/serialize copies are atomically rejected; live run untouched', () => {
  const session = freshSession();
  driveToIdle(session);
  const liveHash = hashSnapshot({ ...session.snapshot(), profileEndings: [...session.getProfile().endings] });
  const badCheckpoint = JSON.parse(JSON.stringify(session.exportCheckpoint({})));
  badCheckpoint.inventory = [999];
  assert.throws(() => GameSession.importCheckpoint(badCheckpoint, { mapsJson, spritesJson }), /outside 0\.\.99/);
  const badSer = JSON.parse(JSON.stringify(session.serialize()));
  badSer.funcQueue.push({ id: 424242, pc: 0 });
  assert.throws(() => GameSession.deserialize(badSer, { mapsJson, spritesJson }), /missing function chunk/);
  assert.equal(
    hashSnapshot({ ...session.snapshot(), profileEndings: [...session.getProfile().endings] }),
    liveHash,
  );
});
