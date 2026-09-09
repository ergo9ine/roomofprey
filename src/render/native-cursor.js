/** Original room-cursor display plan (pure; no DOM, no canvas).
 *
 * Bounded visual restoration for the native foot-cursor gap (APK audit in
 * `.analysis/opencode/references/native-footcursor-contract.md`; raw ARM in
 * `native-footcursor-disassembly.txt`; exact identities in
 * `native-footcursor-assets.json`). This module owns ONLY the
 * presentation decision — never movement, dispatch, timing, or game state:
 *
 * - Asset/type binding (`Cursor_loadCursor` 0x31bec): type 0 is the ordinary
 *   examine cursor (`c/_SPR_C_0` + `c/_IMG_C_0`); type 1 is the selected
 *   item-use cursor (`_itemIcon` child `_iSelCursorIdx`, direct
 *   `MI_DrawImage` at anchor 8); type 2 is the foot cursor
 *   (`c/_SPR_C_1` + `c/_IMG_C_1`, hover motion 0 / frame 0 / direction 1).
 * - Foot appears at an enabled room edge (`Cursor_CheckMapEdge` 0x3089c:
 *   x<=15, x>=mapW-15, y<=15, y>=mapH-15 with the SIGNED positive edge
 *   gate, priority 3,4,1,2) or over a passable sentinel-image door
 *   (`Cursor_CheckObject`: edge state wins without scanning; door kind 4
 *   scans before sprite kind 5 and zone kind 6; hit doors with
 *   imageIndex -1 and state != 0 set foot). Sprite/zone hits never set it.
 * - Door hit uses the CURRENT collision-sprite rectangle — (x-4,y-4,14,14),
 *   original bytes `fcfc0d0d`, for both examine and foot motion 0 — with
 *   inclusive overlap (`B.y+B.h>=A.y`, `B.y<=A.y+A.h`, same for x) and
 *   zero-size rejection (`checkCollision` 0x2ff8c).
 * - Draw origin: `X = worldX + showX - camX + byte[0x42]` (same for Y).
 *   showX/showY recover the viewport origin (`origin + scroll`), so the
 *   screen position is exactly one world->screen transform of the world
 *   cursor; the two signed camera bytes are zero in normal play. The
 *   renderer applies that transform exactly once.
 * - Foot hover parts (sequence 0 / frame 0 / direction 1, anchor 9
 *   top-left): child 0 (10x10) at (-5,0), child 1 (7x11) at (+2,-4);
 *   bounds [X-5,X+9) x [Y-4,Y+10). Examine hover is bank 0 seq 0 frame 0
 *   dir 1: child 0 (14x14) at (-4,-4). Same foot orientation at all edges.
 * - Leaving the foot condition restores the previous examine/item visual
 *   (`setBeforeCursor` 0x3013c); the selected item/actor tuple survives.
 *   This plan is presentation-only: it reads `snapshot.cursor.type` and
 *   `snapshot.useData` and never writes them.
 * - Hidden cursors (`visible` false), missing cursors, and absent/empty
 *   sprite frames draw nothing — never a generated placeholder.
 *
 * Direction movement art uses the owning input's motion/frame/direction;
 * animation advancement and confirmation dispatch remain host-owned.
 */

import { eligibleRoomEdge } from '../game/player-actions.js';
import { safeDirectionParts } from '../resources/sprites.js';
import { worldToScreen } from './viewport.js';

/** Collision-sprite bank for the ordinary examine cursor. */
export const CURSOR_SPRITE_EXAMINE = 'c/_SPR_C_0';
/** Image group for the ordinary examine cursor. */
export const CURSOR_IMAGES_EXAMINE = 'c/_IMG_C_0';
/** Collision-sprite bank for the foot cursor. */
export const CURSOR_SPRITE_FOOT = 'c/_SPR_C_1';
/** Image group for the foot cursor. */
export const CURSOR_IMAGES_FOOT = 'c/_IMG_C_1';
/** Item-icon group: the selected item type indexes its children directly. */
export const CURSOR_ITEM_ICON_GROUP = 'p/RMI';
/** Native direct-draw anchor for the selected item icon. */
export const CURSOR_ITEM_ICON_ANCHOR = 8;

/**
 * Approved ROP1-B342 (S05-03): the APK's item icon is painted at (x,y) anchor 8 (Cursor_drawCursor 0x30c0c..0x30c30 -> MI_DrawImage) and measures 13..17 px from p/RMI; the port's hit rect matches that painted rect.
 * p/RMI children [w,h] for item types 0..70, derived from public/assets/manifest.json records p/RMI imageIds via manifest.imageById.
 */
export const ITEM_ICON_SIZES = Object.freeze([
  [13,13],[13,13],[9,15],[14,12],[14,14],[15,15],[15,15],[13,16],[14,14],[15,15],[15,14],[14,16],[14,15],[14,14],[14,11],[14,11],[14,13],[15,15],[13,13],[8,8],[7,9],[9,12],[9,12],[6,15],[13,13],[13,13],[12,10],[15,14],[13,13],[13,13],[14,14],[11,14],[14,14],[11,14],[13,13],[14,14],[13,14],[12,14],[13,13],[14,14],[14,14],[14,14],[13,14],[14,14],[10,14],[13,14],[13,13],[15,15],[15,12],[15,17],[15,15],[13,13],[13,13],[13,13],[14,11],[12,14],[9,14],[10,13],[9,9],[9,7],[9,14],[9,14],[9,14],[9,8],[9,8],[9,8],[9,8],[9,14],[9,14],[13,13],[13,13],
]);

/** Current-cursor collision rect offset/size (bytes `fcfc0d0d`). */
export const CURSOR_COLLISION = Object.freeze({ dx: -4, dy: -4, w: 14, h: 14 });

/** Expected foot hover parts (seq 0 / frame 0 / direction 1), in draw order. */
export const FOOT_HOVER_PARTS = Object.freeze([
  Object.freeze({ image: 0, x: -5, y: 0 }),
  Object.freeze({ image: 1, x: 2, y: -4 }),
]);

/** Expected examine hover parts (bank 0 / seq 0 / frame 0 / direction 1). */
export const EXAMINE_HOVER_PARTS = Object.freeze([
  Object.freeze({ image: 0, x: -4, y: -4 }),
]);

/** SS_LoadSpriteDataColl (0x5d604) caches the last present direction-1 A
 * rectangle in each motion, not the currently painted frame or A/B union.
 * The four cached values are signed bytes, including width/height after +1.
 */
export function nativeSequenceCollisionRect(def, x = 0, y = 0, motion = 0) {
  let cached = { x: 0, y: 0, w: 0, h: 0 };
  const signedByte = value => (value << 24) >> 24;
  for (const frame of def?.parsed?.sequences?.[motion]?.frames ?? []) {
    const a = frame?.directions?.[0]?.collisionA;
    if (a?.present !== true) continue;
    cached = { x: signedByte(a.x), y: signedByte(a.y), w: signedByte(a.width), h: signedByte(a.height) };
  }
  return { x: x + cached.x, y: y + cached.y, w: cached.w, h: cached.h };
}

/** World-space collision rectangle. Omitted options retain the legacy path;
 * the ROP1 contact owner supplies the actual cursor bank and motion.
 */
export function cursorCollisionRect(cursor, options = null) {
  if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    throw new TypeError('native-cursor: integer cursor position required');
  }
  // Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand box (-4,-4,14,14) while painting the icon at (x,y); the port now measures the painted icon rect [x,x+w) x [y,y+h).
  // Approved ROP1-B340 (S05-01): the APK keeps the item cursor's motion-3 jump box (-4,-4,18,14) forever; the port now returns the icon rect at every motion for the armed item.
  // Review 2026-11-19 S05-03: return the icon rect only for a valid 0..ITEM_ICON_SIZES.length-1 index; otherwise return exactly the pre-change rect (examine/foot bank or legacy).
  if (options?.mode === 'item') {
    const iconIndex = options.iconIndex;
    if (Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length) {
      const size = ITEM_ICON_SIZES[iconIndex];
      return { x: cursor.x, y: cursor.y, w: size[0], h: size[1] };
    }
    // No valid icon (useData[0] = -1 after opcode 9, reachable via key 1): fall through to the examine/foot bank below with the caller's motion/spriteDefs exactly as the pre-change code did.
  }
  if (options) {
    const bank = options.mode === 'foot' ? CURSOR_SPRITE_FOOT : CURSOR_SPRITE_EXAMINE;
    const def = options.spriteDefs instanceof Map ? options.spriteDefs.get(bank) : options.spriteDefs?.[bank];
    return nativeSequenceCollisionRect(def, cursor.x, cursor.y, options.motion ?? 0);
  }
  return {
    x: cursor.x + CURSOR_COLLISION.dx,
    y: cursor.y + CURSOR_COLLISION.dy,
    w: CURSOR_COLLISION.w,
    h: CURSOR_COLLISION.h,
  };
}

/** Native inclusive overlap; zero-size targets never hit. */
export function rectsOverlapInclusive(a, b) {
  if (!a || !b) return false;
  if (!(a.w > 0 && a.h > 0 && b.w > 0 && b.h > 0)) return false;
  return b.y + b.h >= a.y && b.y <= a.y + a.h
    && b.x + b.w >= a.x && b.x <= a.x + a.w;
}

/**
 * Presentation mode for a session snapshot (pure; never mutates).
 * `layout` is the shared `resolveSceneLayout` result (door x/y/w/h/state
 * with scene-local overrides); raw `imageIndex` is read from
 * `snapshot.doors[index]` because the layout projection drops it.
 * Edge state wins over objects; sentinel-image doors (imageIndex -1)
 * are collision-tested in slot order and the FIRST hit terminates the
 * scan (`Cursor_CheckObject` 0x3060c -> 0x3082c -> assignment/exit):
 * state != 0 additionally selects foot (0x30870..7c), while a closed
 * (state 0) first hit keeps the underlying examine/item visual and
 * blocks later doors. Misses (and zero sizes, rejected by
 * `checkCollision`) keep scanning. Otherwise the stored cursor type
 * owns the visual (1 = item, anything else = examine).
 * Hidden/absent cursors yield 'hidden'.
 */
export function resolveCursorMode(snapshot, layout = null) {
  const cursor = snapshot?.cursor ?? null;
  if (!cursor || cursor.visible === false) return { mode: 'hidden', edge: 0, doorIndex: null };
  if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    return { mode: 'hidden', edge: 0, doorIndex: null };
  }
  // CheckObject is a Process-side state transition, not a paint-side query.
  // In particular, standing still after a motion change retains the old hit.
  const contact = snapshot?.nativeCursorInput?.contact;
  if (contact) return { mode: contact.mode, edge: contact.edge, doorIndex: contact.doorIndex };
  const edge = eligibleRoomEdge(snapshot);
  if (edge !== 0) return { mode: 'foot', edge, doorIndex: null };
  const layoutDoors = Array.isArray(layout?.doors) ? layout.doors : [];
  const rawDoors = Array.isArray(snapshot?.doors) ? snapshot.doors : [];
  if (layoutDoors.length > 0) {
    let rect = null;
    try {
      // Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand box while painting the icon at (x,y); the port now uses the painted icon rect for the door scan as well.
      // Approved ROP1-B340 (S05-01): the APK keeps the item jump box (-4,-4,18,14) forever; the port now uses the icon rect for the door scan at every motion.
      if (cursor.type === 1) {
        const iconIndex = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
        const hasIcon = Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length;
        // Review S05-03: hitTest/resolveCursorMode use the legacy 14x14 box when the icon index is invalid (opcode 9 + key 1 no-icon state), exactly as the pre-change code.
        rect = hasIcon ? cursorCollisionRect(cursor, { mode: 'item', iconIndex }) : cursorCollisionRect(cursor);
      } else {
        rect = cursorCollisionRect(cursor);
      }
    } catch {
      return { mode: cursor.type === 1 ? 'item' : 'examine', edge: 0, doorIndex: null };
    }
    for (let index = 0; index < layoutDoors.length; index++) {
      const door = layoutDoors[index];
      if (!door) continue;
      const raw = rawDoors[index];
      const imageIndex = raw && Object.hasOwn(raw, 'imageIndex')
        ? raw.imageIndex
        : (Object.hasOwn(door, 'imageIndex') ? door.imageIndex : -1);
      if (imageIndex !== -1) continue;
      const w = door.w ?? 0;
      const h = door.h ?? 0;
      if (!(w > 0 && h > 0)) continue;
      if (!rectsOverlapInclusive(rect, { x: door.x, y: door.y, w, h })) continue;
      // First overlapping sentinel hit terminates the scan: only an open
      // door selects foot; a closed one falls through to the underlying
      // examine/item visual below, blocking later doors.
      if ((door.state ?? raw?.state ?? 0) !== 0) {
        return { mode: 'foot', edge: 0, doorIndex: index };
      }
      break;
    }
  }
  if (cursor.type === 1) return { mode: 'item', edge: 0, doorIndex: null };
  return { mode: 'examine', edge: 0, doorIndex: null };
}

/**
 * Original sprite parts for an examine/foot visual, or null when the
 * definition is absent or the selected frame is explicitly empty (safety:
 * draw nothing, never throw, never substitute another sequence).
 */
export function cursorSpriteParts(mode, spriteDefs, { motion = 0, frame = 0, direction = 1 } = {}) {
  const name = mode === 'foot' ? CURSOR_SPRITE_FOOT : CURSOR_SPRITE_EXAMINE;
  const def = spriteDefs?.get?.(name) ?? null;
  if (def === null || def === undefined) return null;
  let parts = null;
  try {
    parts = safeDirectionParts(def, motion, frame, direction);
  } catch {
    return null;
  }
  if (!Array.isArray(parts) || parts.length === 0) return null;
  return parts;
}

/**
 * Full display plan for a session snapshot (pure; the snapshot and the
 * selected item/actor tuple are never mutated):
 * - `{ mode: 'hidden' }` — draw nothing.
 * - `{ mode: 'examine'|'foot', sprite, images, parts, x, y, edge,
 *     doorIndex }` — original two-art cursor at world (x, y); `parts`
 *   is null when the frame is absent/empty (draw nothing).
 * - `{ mode: 'item', iconGroup, iconIndex, anchor, x, y, edge,
 *     doorIndex }` — selected `useData[0]` icon at world (x, y); an
 *   invalid selection degrades to the examine plan instead of invented
 *   art. `layout`/`spriteDefs`/`geometry` are optional; `geometry`
 *   adds the exactly-once screen origin (`screenX/screenY`) for tests.
 */
export function describeCursor(snapshot, { layout = null, spriteDefs = null, geometry = null } = {}) {
  const decision = resolveCursorMode(snapshot, layout);
  if (decision.mode === 'hidden') return { mode: 'hidden', edge: 0, doorIndex: null };
  const cursor = snapshot.cursor;
  const base = { x: cursor.x, y: cursor.y, edge: decision.edge, doorIndex: decision.doorIndex };
  // A type/edge change owns its new art immediately: never reuse an old
  // movement bank merely because its input animation has not retired yet.
  const movement = snapshot.nativeCursorInput?.movement;
  const movementFrame = movement?.mode === decision.mode
    && (movement.motion === 2 || movement.motion === 3)
    && Number.isInteger(movement.frame)
    && Number.isInteger(movement.direction) && movement.direction >= 1 && movement.direction <= 4
    ? movement : undefined;
  if (decision.mode === 'foot') {
    const plan = {
      mode: 'foot',
      sprite: CURSOR_SPRITE_FOOT,
      images: CURSOR_IMAGES_FOOT,
      parts: cursorSpriteParts('foot', spriteDefs, movementFrame),
      ...base,
    };
    return withScreen(plan, geometry);
  }
  if (decision.mode === 'item') {
    const selected = Array.isArray(snapshot.useData) ? snapshot.useData[0] : -1;
    if (!Number.isInteger(selected) || selected < 0) {
      return withScreen({
        mode: 'examine',
        sprite: CURSOR_SPRITE_EXAMINE,
        images: CURSOR_IMAGES_EXAMINE,
        parts: cursorSpriteParts('examine', spriteDefs),
        ...base,
      }, geometry);
    }
    return withScreen({
      mode: 'item',
      iconGroup: CURSOR_ITEM_ICON_GROUP,
      iconIndex: selected,
      anchor: CURSOR_ITEM_ICON_ANCHOR,
      ...base,
    }, geometry);
  }
  return withScreen({
    mode: 'examine',
    sprite: CURSOR_SPRITE_EXAMINE,
    images: CURSOR_IMAGES_EXAMINE,
    parts: cursorSpriteParts('examine', spriteDefs, movementFrame),
    ...base,
  }, geometry);
}

function withScreen(plan, geometry) {
  if (!geometry || !Number.isFinite(plan.x) || !Number.isFinite(plan.y)) return plan;
  try {
    const at = worldToScreen(plan.x, plan.y, geometry);
    return { ...plan, screenX: at.x, screenY: at.y };
  } catch {
    return plan;
  }
}
