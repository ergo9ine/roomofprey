import test from 'node:test';
import assert from 'node:assert/strict';
import * as actions from '../src/game/player-actions.js';
import * as cursorModule from '../src/render/native-cursor.js';
import { partitionAxis, partitionScene } from '../tools/rop-audit/rop1-hotspot-partition.mjs';
import { liveHotspots } from '../tools/rop-audit/rop1-route-branches-review.mjs';
const moduleSet = { actions, cursorModule, sprites: new Map() };
const key = hit => hit && `${hit.kind}:${hit.index}:${hit.eventId}`;
function fixture(zones, { edges = [-1, -1, -1, -1], sprites = [] } = {}) {
  const map = { id: 9, sprites }, snap = { viewport: { dims: { w: 80, h: 60 } }, cursor: { x: 30, y: 30, type: 0 },
    doors: [], zones: zones.map((r, index) => ({ ...r, eventId: index + 2, enabled: true })), edgeMap: edges };
  return { mapId: 9, snapshot: () => structuredClone(snap), mapsById: new Map([[9, map]]) };
}
test('partition includes every inclusive boundary and an interior point, including subpixel intervals', () => {
  assert.deepEqual(partitionAxis(4, 10, [6, 6.125, 100, 6]), [4, 5, 6, 6.0625, 6.125, 8.0625, 10]);
  assert.throws(() => partitionAxis(10, 4, [])); assert.throws(() => partitionAxis(4, 10, [NaN]));
});
test('partition recovers a narrow visible strip hidden from all five legacy rectangle probes', () => {
  const s = fixture([{ x: 10, y: 10, w: 20, h: 24 }, { x: 10, y: 50, w: 20, h: 5 }, { x: 10, y: 10, w: 20, h: 45 }]);
  const old = new Set(liveHotspots(moduleSet, s).map(t => t.hit.eventId));
  const current = new Set(partitionScene(moduleSet, s).targets.map(t => t.hit.eventId));
  assert.ok(!old.has(4)); assert.ok(current.has(4));
});
test('partition matches exhaustive half-pixel probing for overlapping zones and edge priority', () => {
  for (const edges of [[-1, -1, -1, -1], [1, 2, 3, 4]]) {
    const s = fixture([{ x: 8, y: 17, w: 12, h: 9 }, { x: 29, y: 8, w: 18, h: 23 }, { x: 5, y: 8, w: 60, h: 32 }], { edges });
    const snap = s.snapshot(), hits = new Set();
    for (let x = 4; x <= 70; x += .5) for (let y = 4; y <= 50; y += .5) {
      if (actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, x, y } })) continue;
      const h = actions.hitTest({ x, y }, snap, s.mapsById.get(9), moduleSet.sprites); if (h) hits.add(key(h));
    }
    assert.deepEqual(new Set(partitionScene(moduleSet, s).targets.map(t => key(t.hit))), hits);
  }
});
test('unknown sprite metadata fails closed; explicitly empty current frames never resurrect fallback collisions', () => {
  const sprite = { resourceId: 1, x: 25, y: 25, eventId: 2 }, s = fixture([], { sprites: [sprite] });
  assert.throws(() => partitionScene(moduleSet, s), /Unknown sprite collision/);
  const sprites = new Map([[actions.mapSpriteName(1), { parsed: { sequences: [{ frames: [{ directions: [] }] }] } }]]);
  assert.deepEqual(partitionScene({ ...moduleSet, sprites }, s).targets, []);
});
test('partition leaves snapshots and map objects untouched and records targets accessible only in an edge band', () => {
  const s = fixture([{ x: -4, y: 20, w: 4, h: 10 }], { edges: [-1, -1, 3, -1] }), before = JSON.stringify(s.snapshot());
  const r = partitionScene(moduleSet, s); assert.equal(r.targets.length, 0); assert.equal(r.edge_only_targets.length, 1);
  assert.equal(JSON.stringify(s.snapshot()), before);
});
