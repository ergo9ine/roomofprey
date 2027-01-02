// Exact partition of the rectangular hit predicates in the MODEL facade.
// Boundaries and one point in every open interval cover inclusive edges as
// well as arbitrarily small uncovered strips. Not OS pointer mapping proof.
import assert from 'node:assert/strict';
import { CURSOR_COLLISION } from '../../src/packs/rop1/domain/cursor-geometry.js';

export function partitionAxis(min, max, edges) {
  assert.ok(Number.isFinite(min) && Number.isFinite(max) && min <= max);
  assert.ok(edges.every(Number.isFinite));
  const boundaries = [...new Set([min, max, ...edges.filter(x => x >= min && x <= max)])].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < boundaries.length; i++) {
    out.push(boundaries[i]);
    if (i + 1 < boundaries.length) out.push((boundaries[i] + boundaries[i + 1]) / 2);
  }
  return out;
}
export function partitionScene(m, s) {
  const snap = s.snapshot(), map = s.mapsById.get(s.mapId), layout = m.actions.resolveSceneLayout(map, snap);
  const collision = m.cursorModule?.CURSOR_COLLISION ?? CURSOR_COLLISION;
  assert.ok(['dx', 'dy', 'w', 'h'].every(k => Number.isFinite(collision[k])) && collision.w > 0 && collision.h > 0);
  const rects = [...layout.doors, ...layout.zones.filter(z => z.enabled !== false)];
  for (const sprite of layout.sprites.filter(p => p.visible && p.eventId !== null && p.eventId !== undefined)) {
    const def = m.sprites.get(m.actions.mapSpriteName(sprite.resourceId));
    const frame = def?.parsed?.sequences?.[sprite.seq]?.frames?.[0];
    // The actual model has a provisional fallback for unavailable metadata.
    // Do not silently pretend that fallback is the original collision shape.
    assert.ok(frame && Array.isArray(frame.directions), `Unknown sprite collision metadata ${sprite.resourceId}/${sprite.seq}`);
    const rect = m.actions.spriteCollisionRect(def, sprite.x, sprite.y, sprite.seq);
    if (rect) rects.push(rect); // explicitly empty current sequence is inert
  }
  const liveRects = rects.filter(r => r.w > 0 && r.h > 0);
  assert.ok(liveRects.every(r => ['x', 'y', 'w', 'h'].every(k => Number.isFinite(r[k]))));
  // Cursor-clamped world domain used by the actual facade. Every hit predicate
  // is constant in an open cell of the expanded target rectangle arrangement.
  const band = m.actions.ROOM_EDGE_BAND; assert.ok(Number.isFinite(band));
  const xs = partitionAxis(4, snap.viewport.dims.w - 10, [band, snap.viewport.dims.w - band, ...liveRects.flatMap(r => [r.x - collision.dx - collision.w, r.x + r.w - collision.dx])]);
  const ys = partitionAxis(4, snap.viewport.dims.h - 10, [band, snap.viewport.dims.h - band, ...liveRects.flatMap(r => [r.y - collision.dy - collision.h, r.y + r.h - collision.dy])]);
  const points = new Map(), edgeOnly = new Map(); let probes = 0;
  for (const x of xs) for (const y of ys) {
    const world = { x, y }, hit = m.actions.hitTest(world, snap, map, m.sprites); probes++;
    if (!hit) continue;
    const key = `${hit.kind}:${hit.index}:${hit.eventId}`;
    const edge = m.actions.eligibleRoomEdge({ ...snap, cursor: { ...snap.cursor, x, y } });
    if (edge) { if (!edgeOnly.has(key)) edgeOnly.set(key, { world, hit, edge }); }
    else if (!points.has(key)) points.set(key, { world, hit });
  }
  return { targets: [...points.values()], edge_only_targets: [...edgeOnly].filter(([k]) => !points.has(k)).map(([, v]) => v),
    probes, x_samples: xs.length, y_samples: ys.length, rectangles: liveRects.length };
}
export const partitionHotspots = (m, s) => partitionScene(m, s).targets;
