// @ts-check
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

import { eligibleRoomEdge } from '../../application/player-actions.js';
import {
  CURSOR_SPRITE_EXAMINE,
  CURSOR_SPRITE_FOOT,
  ITEM_ICON_SIZES,
  cursorCollisionRect,
  rectsOverlapInclusive,
} from '../../domain/cursor-geometry.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { safeDirectionParts } from '../../../../resources/sprites.js';
import { worldToScreen } from '../../../../platform/classic/viewport.js';

export { CURSOR_SPRITE_EXAMINE, CURSOR_SPRITE_FOOT };
/** Image group for the ordinary examine cursor. */
export const CURSOR_IMAGES_EXAMINE = 'c/_IMG_C_0';
/** Image group for the foot cursor. */
export const CURSOR_IMAGES_FOOT = 'c/_IMG_C_1';
/** Item-icon group: the selected item type indexes its children directly. */
export const CURSOR_ITEM_ICON_GROUP = 'p/RMI';
/** Native direct-draw anchor for the selected item icon. */
export const CURSOR_ITEM_ICON_ANCHOR = 8;

/** Expected foot hover parts (seq 0 / frame 0 / direction 1), in draw order. */
export const FOOT_HOVER_PARTS = Object.freeze([
  Object.freeze({ image: 0, x: -5, y: 0 }),
  Object.freeze({ image: 1, x: 2, y: -4 }),
]);

/** Expected examine hover parts (bank 0 / seq 0 / frame 0 / direction 1). */
export const EXAMINE_HOVER_PARTS = Object.freeze([
  Object.freeze({ image: 0, x: -4, y: -4 }),
]);

/**
 * Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand
 * box while painting the icon at (x,y); the port uses the painted icon rect
 * for the door scan as well. Approved ROP1-B340 (S05-01): the APK keeps the
 * item jump box (-4,-4,18,14) forever; the port uses the icon rect at every
 * motion. Review S05-03: the legacy 14x14 box is used when the icon index is
 * invalid (opcode 9 + key 1 no-icon state), exactly as the pre-change code.
 * Strict-original keeps that legacy box for every armed item.
 * @param {any} cursor
 * @param {any} snapshot
 * @param {any} [policy]
 * @returns {any}
 */
function doorHitRect(cursor, snapshot, policy = null) {
  const effectivePolicy = policy ?? getActivePatchPolicy();
  if (cursor.type !== 1 || !effectivePolicy.isEnabled('ROP1-B342')) {
    return cursorCollisionRect(cursor);
  }
  const iconIndex = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
  const hasIcon = Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length;
  if (!hasIcon) return cursorCollisionRect(cursor);
  effectivePolicy.patchFired({
    id: 'ROP1-B342',
    site: 'render.resolveCursorMode',
    detail: Object.freeze({ iconIndex }),
  });
  return cursorCollisionRect(cursor, /** @type {any} */ ({ mode: 'item', iconIndex, policy: effectivePolicy }));
}

/**
 * @returns {any}
 */
function hiddenDecision() {
  return { mode: 'hidden', edge: 0, doorIndex: null };
}

/**
 * Stored cursor type owns the visual (1 = item, anything else = examine).
 * @param {any} cursor
 * @returns {any}
 */
function storedTypeDecision(cursor) {
  return { mode: cursor.type === 1 ? 'item' : 'examine', edge: 0, doorIndex: null };
}

/**
 * @param {any} door
 * @param {any} raw
 * @returns {any}
 */
function doorImageIndex(door, raw) {
  if (raw && Object.hasOwn(raw, 'imageIndex')) return raw.imageIndex;
  return Object.hasOwn(door, 'imageIndex') ? door.imageIndex : -1;
}

/**
 * First overlapping sentinel-image door in slot order, with its open flag.
 * Zero-size rects are rejected (`checkCollision` 0x2ff8c); non-sentinel
 * doors (imageIndex != -1) never hit.
 * @param {any} layoutDoors
 * @param {any} rawDoors
 * @param {any} rect
 * @returns {any}
 */
function firstSentinelDoorHit(layoutDoors, rawDoors, rect) {
  for (let index = 0; index < layoutDoors.length; index++) {
    const door = layoutDoors[index];
    if (!door) continue;
    const raw = rawDoors[index];
    if (doorImageIndex(door, raw) !== -1) continue;
    const w = door.w ?? 0;
    const h = door.h ?? 0;
    if (!(w > 0 && h > 0)) continue;
    if (!rectsOverlapInclusive(rect, { x: door.x, y: door.y, w, h })) continue;
    return { index, open: (door.state ?? raw?.state ?? 0) !== 0 };
  }
  return null;
}

/**
 * Door-scan decision, or null when no sentinel door decides the visual.
 * The first hit terminates the scan: only an open door selects foot; a
 * closed one keeps the underlying examine/item visual, blocking later
 * doors. Unresolvable cursor geometry keeps the stored type as well.
 * @param {any} cursor
 * @param {any} snapshot
 * @param {any} layoutDoors
 * @param {any} policy
 * @returns {any}
 */
function doorScanDecision(cursor, snapshot, layoutDoors, policy) {
  const rawDoors = Array.isArray(snapshot?.doors) ? snapshot.doors : [];
  let rect = null;
  try {
    rect = doorHitRect(cursor, snapshot, policy);
  } catch {
    // expected: missing sprite banks/parts cannot produce a hit box
    return storedTypeDecision(cursor);
  }
  const hit = firstSentinelDoorHit(layoutDoors, rawDoors, rect);
  if (!hit) return null;
  return hit.open ? { mode: 'foot', edge: 0, doorIndex: hit.index } : storedTypeDecision(cursor);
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
 * @param {any} snapshot
 * @param {any} [layout]
 * @param {any} [policy]
 * @returns {any}
 */
export function resolveCursorMode(snapshot, layout = null, policy = null) {
  const cursor = snapshot?.cursor ?? null;
  if (!cursor || cursor.visible === false) return hiddenDecision();
  if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return hiddenDecision();
  // CheckObject is a Process-side state transition, not a paint-side query.
  // In particular, standing still after a motion change retains the old hit.
  const contact = snapshot?.nativeCursorInput?.contact;
  if (contact) return { mode: contact.mode, edge: contact.edge, doorIndex: contact.doorIndex };
  const edge = eligibleRoomEdge(snapshot);
  if (edge !== 0) return { mode: 'foot', edge, doorIndex: null };
  const layoutDoors = Array.isArray(layout?.doors) ? layout.doors : [];
  if (layoutDoors.length > 0) {
    const decision = doorScanDecision(cursor, snapshot, layoutDoors, policy);
    if (decision) return decision;
  }
  return storedTypeDecision(cursor);
}

/**
 * Original sprite parts for an examine/foot visual, or null when the
 * definition is absent or the selected frame is explicitly empty (safety:
 * draw nothing, never throw, never substitute another sequence).
 * @param {any} mode
 * @param {any} spriteDefs
 * @param {any} [input]
 * @returns {any}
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
 * @param {any} snapshot
 * @param {any} [input]
 * @returns {any}
 */
export function describeCursor(snapshot, {
  layout = null, spriteDefs = null, geometry = null, policy = null, patchPolicy = null,
} = {}) {
  const decision = resolveCursorMode(snapshot, layout, policy ?? patchPolicy);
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

/**
 * @param {any} plan
 * @param {any} geometry
 * @returns {any}
 */
function withScreen(plan, geometry) {
  if (!geometry || !Number.isFinite(plan.x) || !Number.isFinite(plan.y)) return plan;
  try {
    const at = worldToScreen(plan.x, plan.y, geometry);
    return { ...plan, screenX: at.x, screenY: at.y };
  } catch {
    return plan;
  }
}
