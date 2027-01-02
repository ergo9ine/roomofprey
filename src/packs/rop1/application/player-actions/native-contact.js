// @ts-check
/** Native cursor contact scan (Cursor_CheckObject) over doors, sprites and zones. */
import { cursorCollisionRect, ITEM_ICON_SIZES, nativeSequenceCollisionRect } from '../../domain/cursor-geometry.js';
import { effectivePolicyFor, inputPolicy, firstPolicy, eligibleRoomEdge } from './shared.js';
import { NativeCursorInput } from './native-cursor-input.js';
import { resolveSceneLayout, mapSpriteName } from './scene-layout.js';

// checkCollision (0x2ff8c) rejects only a zero-size target (cmp/cmpne/beq
// at 0x2ffa0..0x2ffa8) and otherwise compares signed extents. SS_getColW/H
// (0x5cb2c/0x5cb38, ldrsb) can report negative sizes.
// Approved ROP1-B17 (S05-04): the APK keeps those negative targets; the port
// rejects width or height <= 0 so they cannot cover a later zone.
/**
 * @param {any} a
 * @param {any} b
 */
function nativeContactOverlap(a, b, policy = null) {
  // Native target gate: only an exact zero extent is rejected.
  if (b.w === 0 || b.h === 0) return false;
  const overlap = b.y + b.h >= a.y && b.y <= a.y + a.h
    && b.x + b.w >= a.x && b.x <= a.x + a.w;
  if (!overlap) return false;
  const effectivePolicy = effectivePolicyFor(null, policy);
  if (effectivePolicy.isEnabled('ROP1-B17')) {
    if (!(b.w > 0 && b.h > 0)) {
      effectivePolicy.patchFired({
        id: 'ROP1-B17',
        site: 'player-actions.nativeContactOverlap',
        detail: Object.freeze({ w: b.w, h: b.h }),
      });
      return false;
    }
  }
  return true;
}

/**
 * Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand
 * box while painting the icon at (x,y); the port measures the painted icon
 * rect. Approved ROP1-B340 (S05-01): the item jump box (-4,-4,18,14) is
 * retired after the hand jump frames, so the item hit area stays the icon
 * rect at every motion. Review S05-03: when the item has no icon
 * (useData[0] = -1), the hand bank at the CURRENT confirmation/movement
 * motion is used exactly as the pre-change code did.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} cursor
  * @param {any} spriteDefs
  * @param {any} effectivePolicy
 */
function createContactRectStrategy(input, snapshot, cursor, spriteDefs, effectivePolicy) {
  const b342 = effectivePolicy.isEnabled('ROP1-B342');
  const itemIconIndex = () => {
    const value = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
    return Number.isInteger(value) && value >= 0 && value < ITEM_ICON_SIZES.length ? value : null;
  };
  const activeIcon = () => (input.visualMode === 'item' && b342 ? itemIconIndex() : null);
  const firstIcon = activeIcon();
  if (firstIcon !== null) {
    effectivePolicy.patchFired({
      id: 'ROP1-B342',
      site: 'player-actions.checkNativeCursorContact',
      detail: Object.freeze({ iconIndex: firstIcon }),
    });
  }
  const cursorRect = () => {
    const iconIndex = activeIcon();
    if (iconIndex !== null) {
      return cursorCollisionRect(cursor, { mode: 'item', iconIndex, spriteDefs, policy: effectivePolicy });
    }
    // Strict-original and the no-icon patched path keep the native hand-bank
    // rect for the current confirmation/movement motion.
    return cursorCollisionRect(cursor, {
      mode: input.visualMode,
      motion: input.confirmation?.mode === input.visualMode
        ? input.confirmation.motion ?? 1
        : input.movement?.mode === input.visualMode ? input.movement.motion : 0,
      spriteDefs,
    });
  };
  /**
   * @param {any} entryRect
   * @param {any} rect
   */
  const overlaps = (entryRect, rect) => {
    const current = cursorRect();
    if (activeIcon() !== null) return nativeContactOverlap(current, rect, effectivePolicy);
    return nativeContactOverlap({ ...entryRect, w: current.w, h: current.h }, rect, effectivePolicy);
  };
  return { cursorRect, overlaps };
}

/**
 * Begin one Cursor_CheckObject pass: sync the mode, read the room edge, and
 * install the fresh process-owned contact record.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} checkEdge
  * @param {any} effectivePolicy
 */
function beginNativeContact(input, snapshot, checkEdge, effectivePolicy) {
  const underlyingMode = snapshot.cursor.type === 1 ? 'item' : 'examine';
  if (input.visualMode === null) input.syncMovementMode(underlyingMode, effectivePolicy);
  const previous = input.contact;
  const edge = checkEdge ? eligibleRoomEdge(snapshot) : previous?.edge ?? 0;
  input.contact = {
    mode: input.visualMode, edge,
    doorIndex: previous?.doorIndex ?? null,
    hit: previous?.hit ?? null,
  };
  if (checkEdge) input.syncMovementMode(edge ? 'foot' : underlyingMode, effectivePolicy);
  return { edge, underlyingMode };
}

/** Process-owned ROP1 Cursor_CheckMapEdge/CheckObject contact state.
 * imageDimensions, when supplied, maps DOOR image resource ids to dimensions;
 * it is not the similarly named background-map dimension table.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} mapRecord
  * @param {any} spriteDefs
 */
export function checkNativeCursorContact(input, snapshot, mapRecord, spriteDefs, {
  checkEdge = true, imageDimensions = null, policy = null, patchPolicy = null,
} = {}) {
  if (!(input instanceof NativeCursorInput)) throw new TypeError('player-actions: native cursor input required');
  const cursor = snapshot?.cursor;
  if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    throw new TypeError('player-actions: native cursor position required');
  }
  const effectivePolicy = inputPolicy(input, firstPolicy(policy, patchPolicy));
  const { edge, underlyingMode } = beginNativeContact(input, snapshot, checkEdge, effectivePolicy);
  // Native CheckObject exits before touching the stored event at an edge.
  if (edge !== 0) {
    input.contact.doorIndex = null;
    return input.contact;
  }
  // Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand box while painting the icon at (x,y); the port now measures the painted icon rect.
  // Approved ROP1-B340 (S05-01): the item jump box (-4,-4,18,14) is retired after the hand jump frames, so the item hit area stays the icon rect at every motion.
  // Review S05-03: when the item has no icon (useData[0] = -1), the hand bank at the CURRENT motion is used exactly as the pre-change code did (confirmation/movement motion).
  const contactRects = createContactRectStrategy(input, snapshot, cursor, spriteDefs, effectivePolicy);
  // getCursorColX 0x303c0 at 0x30524 (sp+0x20) and getCursorColY 0x30368
  // at 0x3052c (sp+0x1c) run once on entry. Each candidate re-reads W/H
  // (doors 0x305e0/0x305e8, sprites 0x306d8/0x306e0, zones 0x307d0/0x307d8),
  // because a missed door runs setBeforeCursor 0x3013c at 0x3062c and can
  // restore the pre-foot motion halfway through the scan. The bank box
  // depends on motion: motion 0 is (x-4,y-4,14,14) common to both banks,
  // foot motion 1 is (x-3,y-5,13,18), examine/item motion 1 is
  // (x-4,y-4,14,14) and examine/item motions 2/3 are (x-4,y-4,18,14).
  // X/Y stay cached across motion changes and only
  // W/H follow the restored motion, e.g. (97,95,13,18) then (97,95,18,14)
  // at (100,100) after a foot-motion-1 entry misses and restores item
  // motion 2. S05-01: the full valid-icon rect (x,y,iconW,iconH) measured
  // below is the Approved ROP1-B342-only override of the APK hand box; an
  // item-icon candidate uses the full current icon rect, while every
  // non-icon candidate keeps the native cached-origin + re-read-size hybrid.
  const entryRect = contactRects.cursorRect();
  const layout = resolveSceneLayout(mapRecord, snapshot);
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const scan = {
    input, layout, rawDoors, rects: contactRects, entryRect, imageDimensions, underlyingMode, policy: effectivePolicy,
  };
  const doorHit = scanNativeContactDoors(scan);
  if (doorHit !== null) return doorHit;
  const spriteHit = scanNativeContactSprites(scan, spriteDefs);
  if (spriteHit !== null) return spriteHit;
  const zoneHit = scanNativeContactZones(scan);
  if (zoneHit !== null) return zoneHit;
  input.contact.hit = null;
  input.contact.doorIndex = null;
  return input.contact;
}

/**
 * Store a native hit in the process-owned contact record.
 * @param {any} input
 * @param {any} kind
 * @param {any} index
 * @param {any} eventId
 */
function saveNativeContactHit(input, kind, index, eventId) {
  input.contact.hit = { kind, index, eventId: eventId ?? -1 };
  input.contact.doorIndex = kind === 'door' ? index : null;
  return input.contact;
}

/**
 * Native door candidate rect: sentinel-image offset or full image size.
 * @param {any} door
 * @param {any} raw
 * @param {any} imageDimensions
 */
function nativeDoorContactRect(door, raw, imageDimensions) {
  const imageIndex = raw?.imageIndex ?? -1;
  if (imageIndex === -1) {
    return { imageIndex, rect: { x: door.x - 2, y: door.y - 5, w: door.w, h: door.h } };
  }
  const dims = imageDimensions instanceof Map
    ? imageDimensions.get(imageIndex) : imageDimensions?.[imageIndex];
  // A missing getObjImgIdx yields -1 independently from all four native
  // getters. Never substitute a background size or the sentinel w/h.
  const rect = dims
    ? { x: door.x - Math.floor(dims.w / 2), y: door.y - dims.h, w: dims.w, h: dims.h }
    : { x: -1, y: -1, w: -1, h: -1 };
  return { imageIndex, rect };
}

/**
 * Native door scan (0x30550..0x30640) with the per-door motion reset.
 * @param {any} scan
 */
function scanNativeContactDoors(scan) {
  const { input, layout, rawDoors, rects, entryRect, imageDimensions, underlyingMode } = scan;
  for (const door of layout.doors) {
    const { imageIndex, rect } = nativeDoorContactRect(door, rawDoors[door.index], imageDimensions);
    const state = door.state ?? 0;
    if ((imageIndex === -1 || state !== 0) && rects.overlaps(entryRect, rect)) {
      if (imageIndex === -1 && state !== 0) input.syncMovementMode('foot', scan.policy);
      return saveNativeContactHit(input, 'door', door.index, door.eventId);
    }
    // Every skipped/missed door clears the target and invokes setBeforeCursor.
    // Approved ROP1-B230 (S05-V01): on room entry (saved type -1) Cursor_ChangeFootCursor
    // 0x2fd40..0x2fd58 resets motion to 0 on ANY open sentinel door, door 0 included;
    // after an owner return, a skipped door index >= 1 runs setBeforeCursor
    // 0x3019c..0x301a0 (saved motion 0, or 2/3 at 0x301cc..0x301d4), then
    // Cursor_ChangeFootCursor sets motion 0 again. Both leave the native
    // OK latch (+0x4d) set; the port keeps input.confirmation and completes the OK.
    input.contact.hit = null;
    input.contact.doorIndex = null;
    input.syncMovementMode(underlyingMode);
  }
  return null;
}

/**
 * Native visible-sprite scan (0x30648..0x3072c) against the cursor rect.
 * @param {any} scan
 * @param {any} spriteDefs
 */
function scanNativeContactSprites(scan, spriteDefs) {
  const { input, layout, rects, entryRect } = scan;
  for (const sprite of layout.sprites) {
    if (!sprite.visible) continue;
    const name = mapSpriteName(sprite.resourceId);
    const def = spriteDefs instanceof Map ? spriteDefs.get(name) : spriteDefs?.[name];
    if (rects.overlaps(entryRect, nativeSequenceCollisionRect(def, sprite.x, sprite.y, sprite.seq))) {
      return saveNativeContactHit(input, 'sprite', sprite.index, sprite.eventId);
    }
  }
  return null;
}

/**
 * Native enabled-zone scan (0x30740..0x30808) against the cursor rect.
 * @param {any} scan
 */
function scanNativeContactZones(scan) {
  const { input, layout, rects, entryRect } = scan;
  for (let index = 0; index < layout.zones.length; index++) {
    const zone = layout.zones[index];
    if (zone?.enabled === false || !zone) continue;
    if (rects.overlaps(entryRect, zone)) return saveNativeContactHit(input, 'zone', index, zone.eventId);
  }
  return null;
}
