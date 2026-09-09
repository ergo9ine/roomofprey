/** Map102 sparse-door render regression: native SLOT identities survive a real enter.
 *
 * Map102 authors 0 doors. The APK's opcode 32 slot 5 store (EvtObject_SetDoorState
 * 0x3a1f4, no bounds check) lands in an unused _cEvtObj slot and changes nothing.
 * Approved ROP1-B150 (S01-V01): the port skips that out-of-range store and no
 * longer fabricates inert records or a doorUnconfigured diagnostic. This test
 * drives the REAL map102 entry to the observed deadwait (F3 pc5 text22) and
 * runs the REAL resolver + host marker plan + hit test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { hitTest, resolveSceneLayout } from '../src/game/player-actions.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();
const mapsById = new Map(mapsJson.maps.map((m) => [m.id, m]));

const fresh = () => new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });

function driveOpeningToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.error) throw new Error(`drive halted: ${v.error.message}`);
    if (v.wait === null && v.queue.length === 0) return v;
    if (n++ > limit) throw new Error('drive: step budget exceeded');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'animation' || v.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
}

/** Exact host marker plan from src/app.js buildSceneState (doors + zones + sprites). */
function hostMarkerPlan(layout) {
  const markers = [];
  for (const zone of layout.zones) {
    if (zone.enabled === false) continue;
    markers.push({ x: zone.x + (zone.w >> 1), y: zone.y + (zone.h >> 1) });
  }
  for (const door of layout.doors) {
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    markers.push({ x: door.x + ((door.w || 0) >> 1), y: door.y + ((door.h || 0) >> 1) });
  }
  for (const item of layout.sprites) {
    if (item.eventId === null || item.eventId === undefined) continue;
    if (!item.visible) continue;
    markers.push({ x: item.x, y: item.y });
  }
  return markers;
}

test('map102 out-of-range door slot 5 is skipped and renders without exceptions', () => {
  const session = fresh();
  session.startNewGame();
  driveOpeningToIdle(session);
  const map102 = mapsById.get(102);
  assert.equal(map102.doors.length, 0, 'map102 authors zero doors');
  const authoredCopy = JSON.stringify(map102.doors);

  session.loadMap(102);
  for (let i = 0; i < 20 && session.snapshot().wait !== 'dialogue'; i++) session.tick();
  const snap = session.snapshot();
  assert.equal(snap.mapId, 102);
  assert.equal(snap.funcId, 3);
  assert.equal(snap.pc, 5);
  assert.equal(snap.wait, 'dialogue');
  assert.equal(snap.dialogue.textId, 22);

  // Approved ROP1-B150 (S01-V01): door slot 5 is beyond map102's 0 authored
  // doors, so the op32 state store is skipped and no inert record is created.
  assert.deepEqual(snap.doors, []);
  const fx = session.drainEffects();
  assert.equal(fx.some((effect) => effect.type === 'doorUnconfigured'), false);

  // Real shared resolver: no fabricated slots, no door markers.
  const layout = resolveSceneLayout(map102, session.snapshot());
  assert.deepEqual(layout.doors, []);
  const markers = hostMarkerPlan(layout);
  assert.ok(Array.isArray(markers));

  // JSON roundtrip stays empty and the resolver still does not throw.
  const revived = JSON.parse(JSON.stringify(session.snapshot()));
  assert.deepEqual(revived.doors, []);
  const layout2 = resolveSceneLayout(map102, revived);
  assert.deepEqual(layout2.doors, []);
  assert.ok(hostMarkerPlan(layout2).length >= 0);

  // No door is hittable: origin stays empty.
  assert.equal(hitTest({ x: 0, y: 0 }, session.snapshot(), map102), null);
  assert.equal(hitTest({ x: 0, y: 0 }, revived, map102), null);

  // Source record immutable: entering never fabricates authored doors.
  assert.equal(JSON.stringify(map102.doors), authoredCopy);
});

test('legacy sparse/null snapshots normalize without compacting later slots', () => {
  const sparse = [];
  sparse[5] = { x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 1, unconfigured: true };
  const base = { objPos: {}, objShow: {}, spriteMotions: {}, doors: sparse, zones: [] };
  const map102 = mapsById.get(102);
  const layout = resolveSceneLayout(map102, base);
  assert.equal(layout.doors.length, 6);
  assert.deepEqual(layout.doors.map((d) => d.index), [0, 1, 2, 3, 4, 5]);
  assert.ok(hostMarkerPlan(layout).length >= 0);

  const nulled = JSON.parse(JSON.stringify(base));
  assert.equal(nulled.doors[0], null);
  const layoutNull = resolveSceneLayout(map102, nulled);
  assert.deepEqual(layoutNull.doors.map((d) => d.index), [0, 1, 2, 3, 4, 5]);
  assert.equal(layoutNull.doors[5].eventId, null);
  assert.ok(hostMarkerPlan(layoutNull).length >= 0);
});

test('configured slots keep index/geometry/hit target and objPos overrides', () => {
  const session = fresh();
  session.startNewGame();
  driveOpeningToIdle(session);
  const snap = session.snapshot();
  assert.equal(snap.mapId, 0);
  const map0 = mapsById.get(0);
  // Native configured door 0 survives with exact geometry.
  assert.equal(snap.doors[0].eventId, 2);
  const layout = resolveSceneLayout(map0, snap);
  assert.equal(layout.doors[0].index, 0);
  assert.equal(layout.doors[0].eventId, 2);
  assert.equal(layout.doors[0].x, snap.doors[0].x);
  assert.equal(layout.doors[0].y, snap.doors[0].y);
  assert.deepEqual(hitTest({ x: 75, y: 100 }, snap, map0), { kind: 'door', eventId: 2, index: 0 });

  // Scene-local kind4 override wins for the same SLOT index.
  const moved = {
    ...snap,
    objPos: { ...snap.objPos, '4:0': { x: 10, y: 20 } },
  };
  const movedLayout = resolveSceneLayout(map0, moved);
  assert.deepEqual([movedLayout.doors[0].x, movedLayout.doors[0].y], [10, 20]);
  assert.equal(movedLayout.doors[0].index, 0);
});
