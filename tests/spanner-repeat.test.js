/** Native spanner-repeat regression: cleared bed stays non-interactive.
 *
 * Original contract (see .analysis/opencode/spanner-repeat-rootcause.md):
 * map3 bed is event16, sprite slot 4, resource os/_SPR_ANI_07 at
 * (196,205). Sequence 0 carries collisionA (-40,-85,79,72) -> world
 * (156,120,79,72); valid sequence 2 has every collisionA/B absent (7f)
 * with empty parts, i.e. an explicitly empty sequence. Native
 * SS_LoadSpriteDataColl calloc-zeroes the per-motion W/H arrays, the 7f
 * sentinel skips writes (W/H stay 0), SS_getColW/H index the CURRENT
 * motion, and checkCollision rejects W/H 0 — the cleared bed cannot
 * redispatch event16. Item_insertItem never deduplicates, so the fix
 * belongs in the shared sprite hit-test path, not in inventory/script.
 *
 * These tests use original resource/map data with the actual GameSession
 * plus the public player-action facade (hitTest/inspectAt). Model paint
 * acknowledgments below (didRender on animation/title waits) are
 * unit-test drivers only; no browser proof is claimed here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent } from '../src/game/state.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import {
  hitTest,
  inspectAt,
  isRoomIdle,
  resolveSceneLayout,
  spriteCollisionRect,
} from '../src/game/player-actions.js';
import { QUICK_SLOT, fingerprintOf, loadGame, saveGame } from '../src/storage/saves.js';

const root = new URL('..', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('public/assets/catalogs.json', root), 'utf8')));
void catalogs;

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));
const fingerprint = fingerprintOf(manifest);

// World points from the original report.
const BED_POINT = { x: 195, y: 155 }; // inside seq0 world rect (156,120,79,72)
const BED_ORIGIN = { x: 196, y: 205 }; // sprite origin: inside radius 12, outside seq0 rect
const BED_NEAR_ORIGIN = { x: 196, y: 200 }; // radius area, outside seq0 rect
const CLOSET_POINT = { x: 59, y: 60 }; // event15 sprite (59,66) rect (56,58,7,7)
const ZONE12_POINT = { x: 220, y: 30 }; // still-active map3 zone event12 rect (213,22,25,80)

const freshSession = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

/**
 * Drive auto-waits to room idle. Dialogue/popup advance natively;
 * animation/title use model paint acknowledgments (unit tests only).
 */
function drive(session, maxSteps = 60000) {
  let dialogues = 0;
  let popups = 0;
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return { dialogues, popups };
    if (steps++ > maxSteps) throw new Error(`drive: step budget exceeded (wait=${snap.wait})`);
    switch (snap.wait) {
      case 'dialogue':
        dialogues += 1;
        session.advanceDialogue();
        break;
      case 'popup':
        popups += 1;
        session.dismissPopup();
        break;
      case 'animation':
      case 'title':
        session.didRender();
        session.tick();
        break;
      case 'select':
        throw new Error('drive: unexpected blocking choice');
      case 'minigame':
      case 'gameover':
        throw new Error(`drive: unexpected ${snap.wait} handoff`);
      default:
        session.tick();
        break;
    }
  }
}

function enterMap3(session) {
  session.loadMap(3);
  drive(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.ok(isRoomIdle(snap));
  return snap;
}

/** First pickup: closet event15 grants [9,10], then bed F25 grants 12. */
function acquireSpanner(session, map3) {
  const first = inspectAt(session, CLOSET_POINT, session.snapshot(), map3, spriteDefs);
  assert.equal(first.dispatched, true);
  assert.equal(first.hit.eventId, 15);
  drive(session);
  assert.deepEqual(
    session.snapshot().inventory.filter((s) => s !== null && s !== undefined),
    [9, 10],
  );
  const bed = inspectAt(session, BED_POINT, session.snapshot(), map3, spriteDefs);
  assert.equal(bed.dispatched, true);
  assert.deepEqual(bed.hit, { kind: 'sprite', eventId: 16, index: 4 });
  drive(session);
  const snap = session.snapshot();
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(getSwitchEvent(session.game, 21), 1);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(session.game.npcSwitches?.['3']?.['4'], 2);
  return snap;
}

test('cleared bed: original F25 first pickup, then same-point and radius-area stay idle', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);

  // Present-collision behavior before pickup: seq0 rect exists, seq2 is
  // explicitly empty, and the bed point dispatches event16.
  const bedDef = spriteDefs.get('os/_SPR_ANI_07');
  assert.deepEqual(spriteCollisionRect(bedDef, 196, 205, 0), { x: 156, y: 120, w: 79, h: 72 });
  assert.equal(spriteCollisionRect(bedDef, 196, 205, 2), null);
  const layout = resolveSceneLayout(map3, session.snapshot());
  assert.equal(layout.sprites[4].seq, 0);
  assert.deepEqual(hitTest(BED_POINT, session.snapshot(), map3, spriteDefs), {
    kind: 'sprite', eventId: 16, index: 4,
  });

  acquireSpanner(session, map3);
  assert.equal(resolveSceneLayout(map3, session.snapshot()).sprites[4].seq, 2);

  // Repeated same-point investigation: no dispatch, no popup, idle, count stays 1.
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = session.snapshot().inventory.filter((s) => s !== null && s !== undefined);
    const repeat = inspectAt(session, BED_POINT, session.snapshot(), map3, spriteDefs);
    assert.equal(repeat.hit, null);
    assert.equal(repeat.dispatched, false);
    const snap = session.snapshot();
    assert.ok(isRoomIdle(snap));
    assert.equal(snap.wait, null);
    assert.equal(snap.popup, null);
    assert.deepEqual(
      snap.inventory.filter((s) => s !== null && s !== undefined),
      before,
    );
    assert.equal(snap.inventory.filter((t) => t === 12).length, 1);
    assert.equal(getSwitchEvent(session.game, 21), 1);
    assert.equal(snap.spriteMotions['4'], 2);
  }

  // Former radius area (origin and near-origin): outside the old seq0 rect
  // but inside the provisional radius — must also stay non-interactive now
  // that the explicit-empty sequence governs (no radius resurrection).
  for (const point of [BED_ORIGIN, BED_NEAR_ORIGIN]) {
    const repeat = inspectAt(session, point, session.snapshot(), map3, spriteDefs);
    assert.equal(repeat.hit, null, `radius-area point ${point.x},${point.y} must miss`);
    assert.equal(repeat.dispatched, false);
    assert.ok(isRoomIdle(session.snapshot()));
    assert.equal(session.snapshot().inventory.filter((t) => t === 12).length, 1);
  }

  // A different still-active map3 object remains usable, and ordinary
  // present-collision data still resolves.
  assert.deepEqual(hitTest(ZONE12_POINT, session.snapshot(), map3, spriteDefs), {
    kind: 'zone', eventId: 12, index: 8,
  });
  assert.notEqual(spriteCollisionRect(bedDef, 196, 205, 0), null);
});

test('cleared bed survives normal save/import and legal leave/re-enter via native NPC persistence', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);
  acquireSpanner(session, map3);

  // Normal save/import roundtrip (no hand-edited flags): NPC motion
  // persistence restores motion 2 on entry, keeping the bed idle.
  const storage = (() => {
    const data = new Map();
    return {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => { data.set(key, String(value)); },
      removeItem: (key) => { data.delete(key); },
    };
  })();
  saveGame(storage, QUICK_SLOT, session, { fingerprint });
  const restored = loadGame(storage, QUICK_SLOT, { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  drive(restored.session);
  let snap = restored.session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(getSwitchEvent(restored.session.game, 21), 1);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(hitTest(BED_POINT, snap, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, snap, map3, spriteDefs), null);
  const repeat = inspectAt(restored.session, BED_POINT, snap, map3, spriteDefs);
  assert.equal(repeat.hit, null);
  assert.equal(repeat.dispatched, false);
  assert.ok(isRoomIdle(restored.session.snapshot()));

  // Legal leave/re-enter through actual map entry (native NPC motion
  // persistence, not forced flags or edited resources).
  restored.session.loadMap(1);
  drive(restored.session);
  assert.equal(restored.session.snapshot().mapId, 1);
  restored.session.loadMap(3);
  drive(restored.session);
  snap = restored.session.snapshot();
  assert.equal(snap.mapId, 3);
  assert.equal(snap.spriteMotions['4'], 2);
  assert.equal(restored.session.game.npcSwitches?.['3']?.['4'], 2);
  assert.deepEqual(
    snap.inventory.filter((s) => s !== null && s !== undefined),
    [9, 10, 12],
  );
  assert.equal(hitTest(BED_POINT, snap, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, snap, map3, spriteDefs), null);
  const again = inspectAt(restored.session, BED_POINT, snap, map3, spriteDefs);
  assert.equal(again.hit, null);
  assert.equal(again.dispatched, false);
});

test('explicit empty sequence is distinct from truly unavailable metadata', () => {
  const session = freshSession();
  drive(session);
  const map3 = mapsById.get(3);
  enterMap3(session);
  const base = session.snapshot();

  // Explicit empty (valid seq2 frame table, every rect absent): both the
  // old-rect point and the radius-area point miss with real definitions.
  const cleared = { ...base, spriteMotions: { ...base.spriteMotions, 4: 2 } };
  assert.equal(hitTest(BED_POINT, cleared, map3, spriteDefs), null);
  assert.equal(hitTest(BED_ORIGIN, cleared, map3, spriteDefs), null);

  // Truly unavailable current-sequence metadata (out-of-range motion)
  // keeps the supported fallback: seq0 rect still resolves the bed point.
  const unknownMotion = { ...base, spriteMotions: { ...base.spriteMotions, 4: 99 } };
  assert.deepEqual(hitTest(BED_POINT, unknownMotion, map3, spriteDefs), {
    kind: 'sprite', eventId: 16, index: 4,
  });

  // Truly unavailable definition (no metadata at all) keeps the supported
  // provisional radius at the sprite origin.
  assert.deepEqual(hitTest(BED_ORIGIN, cleared, map3, null), {
    kind: 'sprite', eventId: 16, index: 4,
  });
  const withoutBed = new Map(spriteDefs);
  withoutBed.delete('os/_SPR_ANI_07');
  assert.deepEqual(hitTest(BED_ORIGIN, cleared, map3, withoutBed), {
    kind: 'sprite', eventId: 16, index: 4,
  });
});
