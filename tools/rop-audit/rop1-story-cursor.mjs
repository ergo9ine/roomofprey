// Pack 1 story-route cursor contact: real native contact, never the simplified
// hitTest union. Authored route worlds are browser tap coordinates (floats);
// the native integer cursor API (and every generated native job) floors them.
import assert from 'node:assert/strict';

/** Integer cursor coordinate for an authored world point. */
export function storyCursorWorld(world) {
  assert.ok(world && Number.isFinite(world.x) && Number.isFinite(world.y), 'Story world point required');
  return { x: Math.floor(world.x), y: Math.floor(world.y) };
}

/**
 * Live Pack 1 contact at the authored coordinate via the session owner
 * (signed sprite extents, B207 zones, B342 item cursor). Returns
 * { cursor, hit, edge } where hit is a copied { kind, eventId, index } or
 * null. A non-dispatchable contact (no overlap or a negative-event sprite)
 * is a recorded miss, never a substituted event. Object clicks only:
 * checkEdge=false because room-edge dispatch is the separate reviewed edge
 * action (tryRoomEdge at the clamped cursor), and an authored point beyond
 * the cursor clamp (e.g. map 2 step 17) must still scan its object hotspot.
 */
export function storyContactAt(session, world) {
  const cursor = storyCursorWorld(world);
  const contact = session.refreshNativeCursorContact?.(cursor, false);
  assert.ok(contact, `Pack 1 native cursor contact unavailable at ${JSON.stringify(cursor)}`);
  const raw = contact.hit;
  const hit = raw && Number.isInteger(raw.eventId) && raw.eventId >= 0
    ? { kind: raw.kind, eventId: raw.eventId, index: raw.index } : null;
  return { cursor, hit, edge: contact.edge ?? 0 };
}

/** Dispatch exactly the contacted event, or nothing on a miss. */
export function dispatchStoryContact(session, contact) {
  assert.ok(contact && Object.hasOwn(contact, 'hit'));
  return contact.hit ? { hit: contact.hit, dispatched: session.inspect(contact.hit.eventId) }
    : { hit: null, dispatched: false };
}
