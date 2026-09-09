/** Bounded load/profile/timer host repair: real dependency chain, isolated memory fixtures.
 *
 * Uses the actual core import path (GameSession.importCheckpoint via
 * storage.loadGame), the actual map/sprite corpus, the real catalog-backed
 * characterData, and a custom current profile from the audit probe
 * (options [0,1,1,4,1], endings [2,128,192]). The custom profile and
 * insertItem-driven run setup are fixtures: they exercise the real
 * adapter/core path but are not fresh-gameplay proof. Verifies exact
 * restored timer 123456, strict malformed rejection, and failed-load
 * preservation at the storage seam (storage raw + live session untouched).
 * Actual loadFromSlot/swapSession chrome/commit seams are covered in
 * load-host-seam.test.js. The no-context canary documents the old
 * default-loss bug shape, not a passing old path.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent, insertItem } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import {
  fingerprintOf,
  loadGame,
  saveGame,
  slotKey,
} from '../src/storage/saves.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../src/resources/catalogs.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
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

// Real host characterData shape (app.js boot): catalog-backed closures.
const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};

// Custom current profile from the audit probe (stored-envelope shape).
const CURRENT_PROFILE = {
  format: 'roomofprey-profile-v1',
  version: 1,
  options: [0, 1, 1, 4, 1],
  endings: [2, 128, 192],
};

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

function saveIdleRun(storage, { timerRemainingMs = 123456, playtimeMs = 789000 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 1);
  setSwitchEvent(session.game, 70, 1);
  saveGame(storage, 'manual:0', session, {
    fingerprint,
    timerRemainingMs,
    playtimeMs,
    mapTitle: '5층 시작의 관',
  });
  return session;
}

test('loadGame forwards current profile/characterData before entry; timer 123456 exact', () => {
  const storage = memStorage();
  saveIdleRun(storage, { timerRemainingMs: 123456, playtimeMs: 789000 });
  const restored = loadGame(storage, 'manual:0', {
    mapsJson,
    spritesJson,
    imageDimensions,
    profile: CURRENT_PROFILE,
    characterData,
  }, { fingerprint });
  // Exact host clocks from the envelope.
  assert.equal(restored.timerRemainingMs, 123456);
  assert.equal(restored.playtimeMs, 789000);
  assert.equal(restored.mapId, 0);
  assert.equal(restored.routeFlag, 0);
  // Current profile survives: all five options + all three ending bytes.
  const live = restored.session.exportProfile();
  assert.deepEqual(live.options, [0, 1, 1, 4, 1]);
  assert.deepEqual(live.endings, [2, 128, 192]);
  // Catalog dependency injected before saved-map entry (not transplanted).
  assert.ok(restored.session.characterData !== null);
  assert.equal(typeof restored.session.characterData.profileOfRow, 'function');
  assert.equal(typeof restored.session.characterData.profileName, 'function');
  // Only the saved run was imported.
  assert.deepEqual(restored.session.snapshot().inventory, [1]);
  assert.equal(getSwitchEvent(restored.session.game, 70), 1);
  // Entry flow already ran inside import (mapEnter effect drained or queued
  // exactly once); driving to idle keeps run data with no stale PC.
  driveIdle(restored.session);
  const snap = restored.session.snapshot();
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(snap.queue, []);
});

test('old-bug negative canary: no profile context falls back to defaults', () => {
  const storage = memStorage();
  saveIdleRun(storage, { timerRemainingMs: 123456 });
  const restored = loadGame(storage, 'manual:0', { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  const live = restored.session.exportProfile();
  assert.deepEqual(live.options, [5, 0, 0, 3, 0]);
  assert.deepEqual(live.endings, [0, 0, 0]);
  assert.equal(restored.session.characterData, null);
  // The repaired path above is NOT this shape; this canary pins the defect
  // the repair removes when the host forgets to forward its dependencies.
});

test('strict malformed checkpoints throw; storage raw and live session kept', () => {
  const storage = memStorage();
  const live = saveIdleRun(storage, { timerRemainingMs: 123456 });
  const liveBefore = live.snapshot();
  const rawBefore = storage.getItem(slotKey('manual:0'));
  const raw = JSON.parse(rawBefore);

  const cases = [];
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.inventory = [999];
    cases.push(['bad inventory', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.route = 5;
    cases.push(['bad route', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.mapId = 999;
    cases.push(['unknown map', copy]);
  }
  {
    const copy = JSON.parse(JSON.stringify(raw));
    copy.checkpoint.eventBytes = ['bad'];
    cases.push(['non-u8 bank', copy]);
  }
  for (const [label, envelope] of cases) {
    storage.setItem(slotKey('manual:1'), JSON.stringify(envelope));
    assert.throws(
      () => loadGame(storage, 'manual:1', {
        mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
      }, { fingerprint }),
      Error,
      label,
    );
  }
  // Corrupt JSON is corruption, never an empty slot.
  storage.setItem(slotKey('manual:1'), '{broken');
  assert.throws(
    () => loadGame(storage, 'manual:1', {
      mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
    }, { fingerprint }),
    /corrupt/,
  );
  // Move-back-means line: native GameData_LoadGame 0x3bcdc binds no asset manifest hash.
  // The port previously rejected saves on asset rebuild with 'resource set changed'.
  // If loadGame ever throws /resource set changed/ on fingerprint mismatch, the save
  // loader regressed to invalidating saves on asset rebuilds.
  const restoredMismatched = loadGame(storage, 'manual:0', {
    mapsJson, spritesJson, imageDimensions, profile: CURRENT_PROFILE, characterData,
  }, { fingerprint: 'h53:deadbeef' });
  assert.equal(restoredMismatched.mapId, 0);
  // The valid slot raw is byte-identical and the live run untouched.
  assert.equal(storage.getItem(slotKey('manual:0')), rawBefore);
  assert.deepEqual(live.snapshot().inventory, liveBefore.inventory);
  assert.equal(live.snapshot().mapId, liveBefore.mapId);
});
