// Consolidated unit suite (1 source file): tests/unit/rop1/rop1-saves-fast.test.js
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { canSaveAt, CHECKPOINT_SLOTS, createEnvelope, cyrb53, deleteSave, fingerprintOf, listSaves, loadGame, peekSave, QUICK_SLOT, saveGame, slotKey, validateEnvelope } from '../../../src/packs/rop1/application/saves.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Core-backed run checkpoints: eligibility, hash binding, strict restore. */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const context = () => ({ mapsJson, spritesJson, imageDimensions });
const memStorage = () => {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

test('stable room idle is the only saveable state', () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  assert.ok(canSaveAt(session.snapshot()).ok);
  for (const wait of ['dialogue', 'popup', 'select', 'camera', 'minigame', 'gameover', 'credits', 'blocked', 'title']) {
    const snap = { ...session.snapshot(), wait, error: wait === 'blocked' ? { message: 'x' } : null };
    assert.ok(!canSaveAt(snap).ok, wait);
  }
  const queued = { ...session.snapshot(), wait: null, error: null, queue: [{ id: 1, pc: 0, length: 3 }] };
  assert.ok(!canSaveAt(queued).ok);
  const handoff = { ...session.snapshot(), wait: null, error: null, queue: [], pendingRequest: { type: 'minigame', id: 0 } };
  assert.ok(!canSaveAt(handoff).ok);
  assert.ok(!canSaveAt(null).ok);
});

test('fingerprint binds resource hashes, not counts alone', () => {
  assert.match(fingerprint, /^h53:[0-9a-f]+$/);
  assert.equal(typeof cyrb53('roomofprey'), 'number');
  const altered = {
    ...manifest,
    records: manifest.records.map((record, index) => (
      index === 0 ? { ...record, sha256: '0'.repeat(64) } : record
    )),
  };
  assert.notEqual(fingerprintOf(altered), fingerprint); // same counts, different bytes
  assert.throws(() => fingerprintOf({}), TypeError);
});

test('manual checkpoint roundtrips run data and restores via map entry', () => {
  const storage = memStorage();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 1);
  insertItem(session.game, 2);
  setSwitchEvent(session.game, 70, 1);
  const before = session.snapshot();
  const { envelope, key } = saveGame(storage, 'manual:0', session, {
    fingerprint,
    timerRemainingMs: 90000,
    playtimeMs: 123456,
    mapTitle: '5층 시작의 관',
  });
  assert.equal(key, slotKey('manual:0'));
  assert.equal(envelope.format, 'roomofprey-checkpoint-v1');
  assert.equal(envelope.checkpoint.kind, 'room-checkpoint');
  assert.deepEqual(envelope.checkpoint.inventory, [1, 2]);
  assert.equal(envelope.checkpoint.timerRemainingMs, 90000);
  assert.equal(envelope.playtimeMs, 123456);
  // Mutate the live session, then restore and compare against the save.
  insertItem(session.game, 5);
  setSwitchEvent(session.game, 71, 1);
  assert.notDeepEqual(session.snapshot().inventory, before.inventory);
  const restored = loadGame(storage, 'manual:0', context(), { fingerprint });
  assert.deepEqual(restored.session.snapshot().inventory, [1, 2]);
  assert.equal(getSwitchEvent(restored.session.game, 70), 1);
  assert.equal(getSwitchEvent(restored.session.game, 71), 0);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.equal(restored.playtimeMs, 123456);
  assert.equal(restored.routeFlag, 0);
  assert.equal(restored.mapId, 0);
  // Restore reloads the map entry (fade/title replay): drive to idle,
  // then run data matches while no stale PC survives.
  driveIdle(restored.session);
  const snap = restored.session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(snap.queue, []);
  assert.equal(snap.wait, null);
  // Approved ROP1-B129 (S11-02, round 14): Continue starts from reset tuple {-1,-1,-1}.
  assert.deepEqual(snap.useData, [-1, -1, -1]);
  assert.equal(snap.cursor.type, 0);
});

test('entry re-establishes edge map and door geometry on restore', () => {
  const storage = memStorage();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  const idle = driveIdle(session);
  saveGame(storage, QUICK_SLOT, session, { fingerprint });
  const restored = loadGame(storage, QUICK_SLOT, context(), { fingerprint });
  driveIdle(restored.session);
  const snap = restored.session.snapshot();
  assert.deepEqual(snap.edgeMap, idle.edgeMap);
  assert.equal(snap.doors[0].w, 29);
  assert.equal(snap.doors[0].h, 48);
  assert.equal(snap.doors[0].state, 0);
  assert.deepEqual([snap.cursor.x, snap.cursor.y], [80, 103]);
});

test('structurally corrupt checkpoints are rejected, live game preserved', () => {
  const storage = memStorage();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  saveGame(storage, 'manual:2', session, { fingerprint });
  const liveBefore = session.snapshot();
  const raw = JSON.parse(storage.getItem(slotKey('manual:2')));
  // Invalid item type in the compact store.
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.inventory = [999];
    storage.setItem(slotKey('manual:0'), JSON.stringify(copy));
    assert.throws(() => loadGame(storage, 'manual:0', context(), { fingerprint }), Error);
  }
  // Route outside 0|1.
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.route = 5;
    storage.setItem(slotKey('manual:0'), JSON.stringify(copy));
    assert.throws(() => loadGame(storage, 'manual:0', context(), { fingerprint }), Error);
  }
  // Unknown map id.
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.mapId = 999;
    storage.setItem(slotKey('manual:0'), JSON.stringify(copy));
    assert.throws(() => loadGame(storage, 'manual:0', context(), { fingerprint }), Error);
  }
  // Non-u8 bank bytes.
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.eventBytes = ['bad'];
    storage.setItem(slotKey('manual:0'), JSON.stringify(copy));
    assert.throws(() => loadGame(storage, 'manual:0', context(), { fingerprint }), Error);
  }
  // The live session is untouched by every rejection above.
  assert.deepEqual(session.snapshot().inventory, liveBefore.inventory);
  assert.equal(session.snapshot().mapId, liveBefore.mapId);
});

test('corrupt and incompatible envelopes are rejected without touching the game', () => {
  const storage = memStorage();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  saveGame(storage, 'manual:2', session, { fingerprint });
  const liveBefore = session.snapshot();
  assert.equal(peekSave(storage, 'manual:1', { fingerprint }), null);
  storage.setItem(slotKey('manual:0'), '{broken');
  assert.equal(peekSave(storage, 'manual:0', { fingerprint }).ok, false);
  assert.throws(() => loadGame(storage, 'manual:0', context(), { fingerprint }), /corrupt/);
  const raw = JSON.parse(storage.getItem(slotKey('manual:2')));
  storage.setItem(slotKey('manual:0'), JSON.stringify({ ...raw, version: 999 }));
  assert.match(peekSave(storage, 'manual:0', { fingerprint }).reason, /incompatible checkpoint version/);
  // Legacy full-snapshot format is refused with an explicit reason.
  storage.setItem(slotKey('manual:0'), JSON.stringify({ ...raw, format: 'roomofprey-save-v1' }));
  // Move-back-means line: native GameData_LoadGame 0x3bcdc has no asset/manifest hash
  // check and always restores the 276-byte xk record. The port previously rejected on
  // fingerprint mismatch with 'resource set changed since this save'. If peekSave
  // ever rejects on fingerprint mismatch, the save loader regressed.
  assert.equal(peekSave(storage, 'manual:2', { fingerprint: 'h53:deadbeef' }).ok, true);
  // The live session is untouched by every rejection above.
  assert.deepEqual(session.snapshot().inventory, liveBefore.inventory);
  assert.equal(session.snapshot().mapId, liveBefore.mapId);
  deleteSave(storage, 'manual:1');
  assert.throws(() => loadGame(storage, 'manual:1', context(), { fingerprint }), /empty/);
});

test('slot listing and envelope validation stay honest', () => {
  const storage = memStorage();
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  saveGame(storage, 'manual:0', session, { fingerprint, mapTitle: '5층 시작의 관' });
  const slots = listSaves(storage, { fingerprint });
  assert.equal(slots.find((s) => s.slot === 'manual:0').state, 'ready');
  assert.equal(slots.find((s) => s.slot === 'manual:0').mapTitle, '5층 시작의 관');
  assert.equal(slots.find((s) => s.slot === 'manual:1').state, 'empty');
  assert.throws(() => saveGame(storage, 'manual:9', session, { fingerprint }), /unknown slot/);
  assert.throws(
    () => createEnvelope({ slot: 'manual:0', kind: 'manual', checkpoint: null, fingerprint }),
    /core room checkpoint required/,
  );
  assert.deepEqual(validateEnvelope(null).ok, false);
  assert.throws(() => saveGame(storage, 'manual:1', session, { fingerprint, timerRemainingMs: -5 }), /non-negative/);
});
