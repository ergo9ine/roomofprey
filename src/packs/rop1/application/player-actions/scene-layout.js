// @ts-check
/** Shared scene layout resolution and native cursor hit testing. */
import { nativePlacedSpriteOrder } from '../../domain/native-placed-order.js';
import { rectsOverlapInclusive } from '../../domain/cursor-geometry.js';
import { SPRITE_HIT_RADIUS, effectivePolicyFor, hitTestCursorRect } from './shared.js';

/**
 * Shared scene layout for rendering AND hit testing (one resolver, no
 * drift): kind5 sprite positions with scene-local overrides, visibility
 * and current motion; kind4 door geometry; kind6 zone rects. Out-of-range
 * kind/index entries are skipped, never reinterpreted across kinds.
 * Returns { sprites: [{ index, x, y, seq, visible, eventId, resourceId }],
 * doors: [{ index, x, y, w, h, state, eventId }], zones } plus a derived,
 * non-enumerable spriteDrawOrder view for the ROP1 renderer. Original Y
 * is required only when drawing; hit-test-only synthetic layouts can
 * still use current-position overrides without original placement Y.
 * JSON/clone/collision keys keep the original three data fields; sprites
 * retains local slots for hit testing and object scripts after moves.
 */
/** @param {any} placed @param {any} objPos @param {any} objShow @param {any} motions @returns {any} */
function layoutSprites(placed, objPos, objShow, motions) {
  return placed.map((/** @type {any} */ sprite, /** @type {any} */ index) => {
    const override = objPos[`5:${index}`];
    const shown = objShow[`5:${index}`];
    return {
      index,
      x: override ? override.x : sprite.x,
      y: override ? override.y : sprite.y,
      seq: Number.isInteger(motions[String(index)]) ? motions[String(index)] : 0,
      visible: shown === undefined ? true : shown === true,
      eventId: sprite.eventId,
      resourceId: sprite.resourceId,
    };
  });
}

/** @param {any} snapshot @param {any} objPos @returns {any} */
function layoutDoors(snapshot, objPos) {
  // Doors keep native SLOT identities: the layout is dense over
  // 0..length-1 so host for-of loops never see holes. Unconfigured
  // holes / JSON-null roundtrips normalize to explicit inert records
  // (zero geometry, eventId null, unconfigured true) without
  // compacting later indices. Only proved-missing slots normalize;
  // real malformed geometry still throws via normal property access.
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const doors = [];
  for (let index = 0; index < rawDoors.length; index++) {
    const door = rawDoors[index];
    const override = objPos[`4:${index}`];
    if (door === undefined || door === null) {
      doors.push({
        index,
        x: override ? override.x : 0,
        y: override ? override.y : 0,
        w: 0,
        h: 0,
        state: 0,
        eventId: null,
        unconfigured: true,
      });
      continue;
    }
    doors.push({
      index,
      x: override ? override.x : door.x,
      y: override ? override.y : door.y,
      w: door.w || 0,
      h: door.h || 0,
      state: door.state,
      eventId: door.eventId,
      ...(door.unconfigured === true ? { unconfigured: true } : {}),
    });
  }
  return doors;
}

/** @param {any} snapshot @param {any} objPos @param {any} objShow @returns {any} */
function layoutZones(snapshot, objPos, objShow) {
  return (Array.isArray(snapshot.zones) ? snapshot.zones : []).map((/** @type {any} */ zone, /** @type {any} */ index) => {
    const override = objPos[`6:${index}`];
    const shown = objShow[`6:${index}`];
    return {
      ...zone,
      x: override ? override.x : zone.x,
      y: override ? override.y : zone.y,
      enabled: (zone.enabled !== false) && (shown === undefined || shown === true),
    };
  });
}

/**
 * @param {any} mapRecord
 * @param {any} snapshot
 */
export function resolveSceneLayout(mapRecord, snapshot) {
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const objPos = snapshot.objPos ?? {};
  const objShow = snapshot.objShow ?? {};
  const placed = mapRecord?.sprites ?? [];
  const sprites = layoutSprites(placed, objPos, objShow, snapshot.spriteMotions ?? {});
  const doors = layoutDoors(snapshot, objPos);
  const zones = layoutZones(snapshot, objPos, objShow);
  const layout = { sprites, doors, zones };
  let spriteDrawOrder;
  Object.defineProperty(layout, 'spriteDrawOrder', {
    get() {
      return spriteDrawOrder ??= nativePlacedSpriteOrder(sprites, placed);
    },
  });
  return layout;
}

/**
 * Sprite record name for a map sprite resource id (maps.js spriteName).
 * @param {any} resourceId
 */
export function mapSpriteName(resourceId) {
  return `os/_SPR_ANI_${String(resourceId).padStart(2, '0')}`;
}

/**
 * Union of present collision rects for one sequence / frame 0 (world
 * coords), or null when the definition carries no present rect there.
  * @param {any} def
  * @param {any} x
  * @param {any} y
 */
export function spriteCollisionRect(def, x, y, seq = 0) {
  const frame = def?.parsed?.sequences?.[seq]?.frames?.[0];
  if (!frame || !Array.isArray(frame.directions)) return null;
  /** @type {any} */
  let union = null;
  for (const direction of frame.directions) {
    for (const key of ['collisionA', 'collisionB']) {
      const rect = direction?.[key];
      if (!rect || rect.present !== true) continue;
      if (!Number.isInteger(rect.x) || !Number.isInteger(rect.y)
        || !Number.isInteger(rect.width) || !Number.isInteger(rect.height)) continue;
      const candidate = { x: x + rect.x, y: y + rect.y, w: rect.width, h: rect.height };
      union = union === null ? candidate : {
        x: Math.min(union.x, candidate.x),
        y: Math.min(union.y, candidate.y),
        w: Math.max(union.x + union.w, candidate.x + candidate.w) - Math.min(union.x, candidate.x),
        h: Math.max(union.y + union.h, candidate.y + candidate.h) - Math.min(union.y, candidate.y),
      };
    }
  }
  return union;
}

/**
 * True when the definition carries a usable frame-0 direction table for
 * `seq` (valid sequence with an explicit direction list). Present flags
 * do NOT matter here: a valid table with every rect absent (`7f`) is an
 * explicit empty sequence (native W/H 0, non-interactive), distinct from
 * truly unavailable metadata (no definition, out-of-range sequence, no
 * frames, or no direction table) which keeps the supported fallback.
  * @param {any} def
  * @param {any} seq
 */
function hasExplicitSequenceFrame(def, seq) {
  const sequences = def?.parsed?.sequences;
  if (!Array.isArray(sequences)) return false;
  if (!Number.isInteger(seq) || seq < 0 || seq >= sequences.length) return false;
  const frame = sequences[seq]?.frames?.[0];
  if (!frame || !Array.isArray(frame.directions)) return false;
  return true;
}

/**
 * Sprite target rect for the cursor-rect test (SS_getColW/H +
 * checkCollision 0x2ff8c): the union of present collision rects for the
 * CURRENT motion sequence (frame 0, world coords). Returns 'empty' when the
 * current sequence is explicitly empty (native W/H 0, non-interactive, no
 * sequence-0 or radius resurrection) or truly-unavailable metadata
 * (unknown: sequence-0 then radius fallback applies), else { rect }.
  * @param {any} sprite
  * @param {any} spriteDefs
 */
function spriteTargetRect(sprite, spriteDefs) {
  const def = spriteDefs?.get?.(mapSpriteName(sprite.resourceId)) ?? null;
  if (def !== null && hasExplicitSequenceFrame(def, sprite.seq)) {
    const rect = spriteCollisionRect(def, sprite.x, sprite.y, sprite.seq);
    return rect === null ? { status: 'empty' } : { status: 'rect', rect };
  }
  if (def !== null) {
    const rect = spriteCollisionRect(def, sprite.x, sprite.y, sprite.seq)
      ?? spriteCollisionRect(def, sprite.x, sprite.y, 0);
    return rect === null ? { status: 'unknown' } : { status: 'rect', rect };
  }
  return { status: 'unknown' };
}

/**
 * @param {any} sprite
 * @param {any} cursorRect
 * @param {any} spriteDefs
 */
function spriteHitRect(sprite, cursorRect, spriteDefs, policy = null) {
  const found = spriteTargetRect(sprite, spriteDefs);
  if (found.status === 'rect') return rectsOverlapInclusive(cursorRect, found.rect, policy);
  if (found.status === 'empty') return false;
  // Truly unavailable metadata: provisional radius as a target rect so the
  // cursor-rect predicate still applies (never point containment).
  return rectsOverlapInclusive(cursorRect, {
    x: sprite.x - SPRITE_HIT_RADIUS,
    y: sprite.y - SPRITE_HIT_RADIUS,
    w: SPRITE_HIT_RADIUS * 2,
    h: SPRITE_HIT_RADIUS * 2,
  }, policy);
}

/**
 * Native hit test for the cursor collision rect (Cursor_CheckObject
 * 0x30510 with checkCollision 0x2ff8c): doors scan first
 * (0x30550..0x30640), then visible sprites (0x30648..0x3072c), then
 * enabled zones (0x30740..0x30808), testing inclusive overlap
 * (rectsOverlapInclusive) of cursorCollisionRect(cursor) against each
 * target rect; zero-size targets never hit; the first hit wins (no hit is
 * -999). Shares its predicate with the foot-cursor visual
 * (src/render/native-cursor.js) so display and dispatch never disagree.
 * `world` is the cursor position (the rect is derived from it).
 * `spriteDefs` maps record names to parsed records. Returns
 * { kind, eventId, index } or null. Never invents coordinates.
  * @param {any} world
  * @param {any} snapshot
  * @param {any} mapRecord
 */
export function hitTest(world, snapshot, mapRecord, spriteDefs = null, policy = null) {
  if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
    throw new TypeError('player-actions: world point required');
  }
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const effectivePolicy = effectivePolicyFor(null, policy);
  const layout = resolveSceneLayout(mapRecord, snapshot);
  const cursorRect = hitTestCursorRect(world, snapshot, effectivePolicy);
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const doorHit = hitTestDoors(layout, rawDoors, cursorRect, effectivePolicy);
  if (doorHit !== null) return doorHit;
  for (const sprite of layout.sprites) {
    if (sprite.eventId === null || sprite.eventId === undefined) continue;
    if (!sprite.visible) continue;
    if (spriteHitRect(sprite, cursorRect, spriteDefs, effectivePolicy)) {
      return { kind: 'sprite', eventId: sprite.eventId, index: sprite.index };
    }
  }
  return hitTestZones(layout, cursorRect, effectivePolicy);
}

/**
 * Sentinel-image or passable door participates in the native hit scan.
 * @param {any} door
 * @param {any} raw
 */
function doorParticipates(door, raw) {
  const imageIndex = raw !== null && raw !== undefined && Object.hasOwn(raw, 'imageIndex')
    ? raw.imageIndex
    : door.imageIndex;
  // Sentinel-image doors (imageIndex -1, hittable open or closed per
  // condition-2/opcode-32) or passable (state != 0) doors participate.
  return imageIndex === -1 || (door.state ?? 0) !== 0;
}

/**
 * First native door hit (0x30550..0x30640) against the cursor rect.
 * @param {any} layout
 * @param {any} rawDoors
 * @param {any} cursorRect
 * @param {any} effectivePolicy
 */
function hitTestDoors(layout, rawDoors, cursorRect, effectivePolicy) {
  for (let i = 0; i < layout.doors.length; i++) {
    const door = layout.doors[i];
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    if (!doorParticipates(door, rawDoors[i])) continue;
    if (!rectsOverlapInclusive(cursorRect, door, effectivePolicy)) continue;
    return { kind: 'door', eventId: door.eventId, index: i };
  }
  return null;
}

/**
 * First enabled native zone hit (0x30740..0x30808) against the cursor rect.
 * @param {any} layout
 * @param {any} cursorRect
 * @param {any} effectivePolicy
 */
function hitTestZones(layout, cursorRect, effectivePolicy) {
  for (let i = 0; i < layout.zones.length; i++) {
    const zone = layout.zones[i];
    if (!zone || zone.enabled === false) continue;
    if (rectsOverlapInclusive(cursorRect, zone, effectivePolicy)) {
      return { kind: 'zone', eventId: zone.eventId, index: i };
    }
  }
  return null;
}
