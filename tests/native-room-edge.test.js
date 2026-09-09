/** Native room-edge selection and confirm dispatch (Cursor_CheckMapEdge 0x3089c).
 *
 * Geometry + signed-gate vectors below are synthetic contract probes over the
 * 15px inclusive bands with LEFT3/RIGHT4/UP1/DOWN2 priority — they pin the
 * disassembly transcription, they are NOT gameplay proof. The map8 cases are
 * fresh legal model replays (tracked FIRST_CHAPTER_ROUTE steps 1..50, actual
 * facade calls, simulated paint acknowledgment); real browser input/render
 * evidence stays with the browser runner.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import {
  ROOM_EDGE_BAND,
  ROOM_EDGE_PRIORITY,
  eligibleRoomEdge,
  inspectAt,
  isRoomIdle,
  movePlayerCursor,
  pickUseSlot,
  combineItems,
  disassembleItem,
  selectUseCharacter,
  transferItemTo,
  tryRoomEdge,
  useItemOn,
  useTransferredItemOn,
  resolveSceneLayout,
  hitTest,
  mapSpriteName,
  spriteCollisionRect,
} from '../src/game/player-actions.js';
import { loadCatalogs } from '../src/resources/catalogs.js';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: first.width, h: first.height };
}
const spriteDefs = new Map(spritesJson.sprites.map((record) => [record.name, record]));
const mapsById = new Map(mapsJson.maps.map((map) => [map.id, map]));

assert.equal(ROOM_EDGE_BAND, 15);
assert.deepEqual(ROOM_EDGE_PRIORITY, [3, 4, 1, 2]);

// ---- synthetic geometry/gate contract vectors (not gameplay evidence) ----

function synthSnap(cursor, edgeMap, dims = { w: 206, h: 206 }) {
  return {
    error: null, wait: null, queue: [],
    cursor, viewport: { dims: { ...dims } }, edgeMap: [...edgeMap],
  };
}

function fixture(snap, { failEdge = null } = {}) {
  const calls = [];
  return {
    calls,
    session: {
      game: {},
      snapshot: () => snap,
      moveEdge(edge) {
        calls.push(edge);
        if (edge === failEdge) return false;
        const raw = snap.edgeMap[edge - 1] ?? -1;
        const signed = raw > 127 ? raw - 256 : raw;
        return signed > 0;
      },
    },
  };
}

test('synthetic: inclusive 15px bands on each side (one pixel outside fails)', () => {
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, 13, -1])), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 16, y: 100 }, [-1, -1, 13, -1])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 100 }, [-1, -1, -1, 14])), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 190, y: 100 }, [-1, -1, -1, 14])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 15 }, [11, -1, -1, -1])), 1);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 16 }, [11, -1, -1, -1])), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 191 }, [-1, 12, -1, -1])), 2);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 190 }, [-1, 12, -1, -1])), 0);
});

test('synthetic: corner priority is horizontal-first, center is never eligible', () => {
  const all = [11, 12, 13, 14];
  assert.equal(eligibleRoomEdge(synthSnap({ x: 100, y: 100 }, all)), 0);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 15 }, all)), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 15 }, all)), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 191 }, all)), 3);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 191, y: 191 }, all)), 4);
});

test('synthetic: disabled horizontal falls back only to a geometrically eligible vertical', () => {
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 15 }, [11, -1, 0, -1])), 1);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 191 }, [-1, 12, 255, -1])), 2);
  // Disabled horizontal with no vertical band: none, never a far-side edge.
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, 12, 0, -1])), 0);
});

test('synthetic: signed gates 0/-1/128/255 disable, 127 enables', () => {
  for (const raw of [0, -1, 128, 255]) {
    assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, raw, -1])), 0, `raw ${raw}`);
  }
  assert.equal(eligibleRoomEdge(synthSnap({ x: 15, y: 100 }, [-1, -1, 127, -1])), 3);
});

test('synthetic: dimensions are world dims, not the 240px screen width', () => {
  const all = [11, 12, 13, 14];
  const wide = { w: 340, h: 206 };
  assert.equal(eligibleRoomEdge(synthSnap({ x: 325, y: 100 }, all, wide)), 4);
  assert.equal(eligibleRoomEdge(synthSnap({ x: 225, y: 100 }, all, wide)), 0);
});

test('synthetic: selected edge dispatches once; false never probes another edge', () => {
  const snap = synthSnap({ x: 15, y: 100 }, [11, 12, 13, 14]);
  const { session, calls } = fixture(snap, { failEdge: 3 });
  assert.deepEqual(tryRoomEdge(session, snap), { edge: 3, dispatched: false });
  assert.deepEqual(calls, [3]);
});

test('synthetic: no eligible edge dispatches nothing and calls nothing', () => {
  const snap = synthSnap({ x: 100, y: 100 }, [11, 12, 13, 14]);
  const { session, calls } = fixture(snap);
  assert.deepEqual(tryRoomEdge(session, snap), { edge: null, dispatched: false });
  assert.deepEqual(calls, []);
});

test('tryRoomEdge keeps the busy guard', () => {
  const session = freshGame();
  drive(session);
  assert.throws(
    () => tryRoomEdge(session, { ...session.snapshot(), wait: 'dialogue', queue: [] }),
    /room busy/,
  );
});

// ---- fresh legal route into map 8 (tracked FIRST_CHAPTER_ROUTE steps 1..50) ----

const freshGame = () => {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  return session;
};

function drive(session, maxSteps = 40000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    switch (snap.wait) {
      case 'dialogue': session.advanceDialogue(); break;
      case 'popup': session.dismissPopup(); break;
      case 'animation':
      case 'title': session.didRender(); session.tick(); break;
      default: session.tick(); break;
    }
  }
}

function hittablePoint(session, eventId) {
  const snap = session.snapshot();
  const map = mapsById.get(snap.mapId);
  const layout = resolveSceneLayout(map, snap);
  const candidates = [];
  for (const zone of layout.zones) {
    if (zone.enabled !== false) candidates.push({ eventId: zone.eventId, rect: zone });
  }
  for (const door of layout.doors) candidates.push({ eventId: door.eventId, rect: door });
  for (const sprite of layout.sprites) {
    if (sprite.eventId === null || sprite.eventId === undefined || !sprite.visible) continue;
    const rect = spriteCollisionRect(
      spriteDefs.get(mapSpriteName(sprite.resourceId)), sprite.x, sprite.y, sprite.seq,
    ) ?? { x: sprite.x - 1, y: sprite.y - 1, w: 2, h: 2 };
    candidates.push({ eventId: sprite.eventId, rect });
  }
  for (const candidate of candidates) {
    if (candidate.eventId !== eventId) continue;
    const rect = candidate.rect;
    for (const fx of [0.5, 0.1, 0.9]) {
      for (const fy of [0.5, 0.1, 0.9]) {
        const point = { x: rect.x + Math.max(0, rect.w) * fx, y: rect.y + Math.max(0, rect.h) * fy };
        if (hitTest(point, snap, map, spriteDefs)?.eventId === eventId) return point;
      }
    }
  }
  throw new Error(`no hittable event ${eventId} on map ${snap.mapId}`);
}

function ownedSlot(session, type) {
  const slot = session.snapshot().inventory.indexOf(type);
  if (slot < 0) throw new Error(`item ${type} not acquired`);
  return slot;
}

/** Replay tracked legal steps 1..50 (fresh start lands on map 8 idle). */
function replayToMap8() {
  const session = freshGame();
  drive(session);
  const steps = FIRST_CHAPTER_ROUTE.slice(0, 50);
  assert.equal(steps.length, 50);
  for (const step of steps) {
    const action = step.action;
    if (action.inspect !== undefined || action.use !== undefined) {
      const point = hittablePoint(session, action.inspect);
      if (action.use !== undefined) {
        const slot = ownedSlot(session, action.use);
        if (action.transferRow !== undefined) {
          transferItemTo(session, session.snapshot(), catalogs, slot, action.transferRow);
        }
        if (action.transferred === true || action.transferRow !== undefined) {
          useTransferredItemOn(session, action.inspect);
        } else {
          useItemOn(session, slot, action.inspect);
        }
      } else {
        inspectAt(session, point, session.snapshot(), mapsById.get(session.snapshot().mapId), spriteDefs);
      }
    } else if (action.transfer !== undefined) {
      transferItemTo(session, session.snapshot(), catalogs,
        ownedSlot(session, action.transfer.item), action.transfer.row);
    } else if (action.char !== undefined) {
      selectUseCharacter(session, session.snapshot(), catalogs, action.char);
    } else if (action.combine !== undefined) {
      combineItems(session, catalogs, ...action.combine.map((type) => ownedSlot(session, type)));
    } else if (action.disassemble !== undefined) {
      disassembleItem(session, catalogs, ownedSlot(session, action.disassemble));
    } else if (action.edge !== undefined) {
      session.moveEdge(action.edge);
    } else {
      throw new Error(`replay: unknown action ${JSON.stringify(action)}`);
    }
    drive(session);
    assert.equal(session.snapshot().mapId, step.after, `step ${step.n} reaches map ${step.after}`);
  }
  const snap = session.snapshot();
  assert.equal(snap.mapId, 8);
  assert.ok(isRoomIdle(snap));
  assert.deepEqual(snap.inventory, [21, 22]);
  return session;
}

test('legal map8: wrong-side left push never exits; confirm is a no-op', () => {
  const session = replayToMap8();
  const useBefore = [...session.snapshot().useData];
  let move;
  for (let n = 0; n < 100; n += 1) {
    move = movePlayerCursor(session, session.snapshot(), -1, 0);
    if (move.atEdge) break;
  }
  assert.equal(move.atEdge, true);
  const before = session.snapshot();
  assert.equal(before.mapId, 8);
  assert.ok(before.cursor.x <= ROOM_EDGE_BAND);
  assert.deepEqual(before.edgeMap, [-1, 2, -1, -1]);
  // Native left is disabled and the cursor is nowhere near the down band.
  assert.equal(eligibleRoomEdge(before), 0);
  assert.deepEqual(tryRoomEdge(session, before), { edge: null, dispatched: false });
  drive(session);
  const after = session.snapshot();
  assert.equal(after.mapId, 8);
  assert.ok(isRoomIdle(after));
  assert.deepEqual(after.inventory, [21, 22]);
  assert.deepEqual(after.useData, useBefore);
});

test('legal map8: down-band movement alone stays; one confirm exits 8->7 via script', () => {
  const session = replayToMap8();
  // Arm an item: the edge path must never route through object inspection.
  const slot = ownedSlot(session, 21);
  pickUseSlot(session, slot);
  const armed = [...session.snapshot().useData];
  assert.deepEqual(armed, [21, slot, 0], 'item armed before the edge leave');
  session.inspect = () => { throw new Error('edge confirm must not inspect'); };
  let firstBand = null;
  let move;
  for (let n = 0; n < 100; n += 1) {
    move = movePlayerCursor(session, session.snapshot(), 0, 1);
    const snap = session.snapshot();
    assert.equal(snap.mapId, 8, 'directional movement never transitions');
    if (firstBand === null && eligibleRoomEdge(snap) === 2) {
      firstBand = { x: snap.cursor.x, y: snap.cursor.y, atEdge: move.atEdge };
    }
    if (move.atEdge) break;
  }
  assert.ok(firstBand, 'down band becomes eligible before the full clamp');
  const h = session.snapshot().viewport.dims.h;
  assert.ok(firstBand.y >= h - ROOM_EDGE_BAND);
  const before = session.snapshot();
  assert.equal(before.mapId, 8);
  assert.equal(eligibleRoomEdge(before), 2);
  const calls = [];
  const inner = session.moveEdge.bind(session);
  session.moveEdge = (edge) => { calls.push(edge); return inner(edge); };
  assert.deepEqual(tryRoomEdge(session, before), { edge: 2, dispatched: true });
  assert.deepEqual(calls, [2]);
  drive(session);
  const after = session.snapshot();
  assert.equal(after.mapId, 7);
  assert.ok(isRoomIdle(after));
  assert.deepEqual(after.inventory, [21, 22]);
  assert.deepEqual(calls, [2], 'one chosen edge dispatch, no fallback, no inspect');
});
