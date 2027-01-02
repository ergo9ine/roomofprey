// @ts-check
/** Cursor hotspot hit testing (doors, ani objects, zones). */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';
import { ROP2_EVENT_NONE, ROP2_EDGE_NONE } from './shared.js';
import { cursorCollisionRectRoP2, rectsOverlapInclusiveRoP2 } from './geometry.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2Rect
 * @typedef {{ x: number, y: number, w: number, h: number }} Rop2DpRect
 * @typedef {{ dp: Rop2DpRect, mapW: number, mapH: number, showX: number, showY: number, showW: number, showH: number, camX: number, camY: number, maxCamX: number, maxCamY: number, scrollX: number, scrollY: number }} Rop2ViewRect
 * @typedef {{ x: number, y: number, step: number, limits: { minX: number, maxX: number, minY: number, maxY: number }, eventId: number, edgeDir: number, lastDir: number, type: number, itemType: number, itemSlot: number, armed: number, visible: number, [key: string]: any }} Rop2CursorState
 * @typedef {{ x: number, y: number }} Rop2CameraPos
 * @typedef {{ x: number, y: number, w?: number, h?: number, eventId?: number, state?: number, [key: string]: any }} Rop2DoorHit
 * @typedef {{ x: number, y: number, eventId?: number, enabled?: boolean, rect?: Rop2Rect | null, colX?: number, [key: string]: any }} Rop2AniObject
 * @typedef {{ x: number, y: number, w: number, h: number, eventId: number, enabled?: boolean, [key: string]: any }} Rop2Zone
 * @typedef {{ latched: boolean, eventId: number, kind: string | null, index: number, footCursor: boolean }} Rop2HitResult
 * @typedef {{ doors?: Rop2DoorHit[], objects?: Rop2AniObject[], zones?: Rop2Zone[], edgeMap?: number[], policy?: Rop2Policy | null, [key: string]: any }} Rop2World
 * @typedef {{ policy?: Rop2Policy | null }} Rop2WorldOpts
 * @typedef {{ cursor: Rop2CursorState, camera: Rop2CameraPos, edgeDir: number, hover: Rop2HitResult }} Rop2RefreshResult
 * @typedef {{ type: number, motion: number, dir: number, cells: number[], hover: number, savedType: number, savedMotion: number, lastDir: number, halfToggle: number, okLatch: number, [key: string]: any }} Rop2VisualState
 * @typedef {{ fastMotion: boolean, [key: string]: any }} Rop2KeyLatch
 * @typedef {{ type: string, [key: string]: any }} Rop2TapVerdict
 */

/**
 * The three-pass hotspot scan (Cursor_checkObject 0x306fc).
 *  `doors`: session-shaped records {x, y, w, h, eventId, state} — RoP2's
 *    imageIndex is pinned -1 by Objects_loadObject 0x6def4, so EVERY door
 *    collision-tests unconditionally; state NEVER gates hittability, it only
 *    selects the foot cursor (0x30bfc). Event id latches as an UNSIGNED
 *    BYTE (0x30be4 ldrb; the map record stores it & 0x7F).
 *  `objects` (ani kind-3): {x, y, eventId, enabled, rect} where `rect` is
 *    ALREADY resolved by the host through src/render/rop2/sprite.js
 *    record.collision[action] (SP_getColX/Y/W/H 0x719e0 read the CURRENT
 *    motion — one action, never a union across sequences); rect given in
 *    object-local coords, translated by (x, y) here. Id latches as a
 *    HALFWORD; 0xfc19 (signed -999, the no-0x8000-flag loader id 0x6e17c)
 *    is declared non-interactive (0x30a14 clears the latch flag while still
 *    writing the id), clears hover (strbeq 0x30a20) and STOPS the scan
 *    (0x30a24 — later ani records and zones are shadowed).
 *  `zones`: {x, y, w, h, eventId, enabled} from cond 15 / makeZoneObj 0x6daa4.
 * `edgeDir`: cursor[+0x1e] gate 0x30734 — anything != 100 (an edge held)
 * returns without scanning.
 * @param {any} o ani object record
 * @param {any} r resolved collision rect
 * @param {number} index object index (patch detail)
 * @param {Rop2Policy} policy resolved patch policy
 * @returns {boolean} true when the phantom column is ignored under the patch
 */
function shouldIgnorePhantomCol(o, r, index, policy) {
  const colX = r?.x ?? o?.colX ?? r?.colX;
  if (colX !== -1) return false;
  if (!((r?.w ?? 0) > 0 && (r?.h ?? 0) > 0)) return false;
  // Approved ROP2-B17 (S02-08 / S19-11): colX === -1 indicates no collision box; invalidate Y/W/H.
  return applyRoP2Patch(policy, 'ROP2-B17', 'Cursor_checkObject:colx-sentinel', { index, colX });
}

/**
 * @param {Rop2Rect} box cursor collision box
 * @param {Rop2AniObject[]} objects ani (kind-3) object records
 * @param {Rop2Policy} resolvedPolicy resolved patch policy
 * @returns {Rop2HitResult | null} ani hit, or null when nothing latched
 */
function hitTestObjectsRoP2(box, objects, resolvedPolicy) {
  for (let i = 0; i < objects.length; i += 1) {
    const o = objects[i];
    if (!o.enabled) continue; // @0x30950: entry[0x0a]==0 skips
    const r = o.rect ?? { x: 0, y: 0, w: 0, h: 0 };
    if (shouldIgnorePhantomCol(o, r, i, resolvedPolicy)) continue;
    const rect = { x: o.x + r.x, y: o.y + r.y, w: r.w, h: r.h };
    if (!rectsOverlapInclusiveRoP2(box, rect)) continue;
    const id = o.eventId ?? ROP2_EVENT_NONE;
    if (id === -999 || id === 0xfc19) {
      // 0xfc19 hit: the id latches but the flag clears, hover clears
      // (strbeq @0x30a20) and the scan STOPS (@0x30a24 — later ani records
      // and zones are shadowed). kind null: nothing latched to hover.
      return { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: i, footCursor: false };
    }
    return { latched: true, eventId: id & 0xffff, kind: 'ani', index: i, footCursor: false };
  }
  return null;
}

/**
 * @param {Rop2CursorState} cursor cursor state
 * @param {object} worldIn hotspot lists + edge gate
 * @param {Rop2DoorHit[]} [worldIn.doors] door records
 * @param {Rop2AniObject[]} [worldIn.objects] ani object records
 * @param {Rop2Zone[]} [worldIn.zones] zone records
 * @param {number} [worldIn.edgeDir] latched edge dir (100 = none)
 * @param {Rop2Policy | null} [worldIn.policy] patch policy
 * @param {Rop2WorldOpts | null} [opts] optional patch policy override
 * @returns {Rop2HitResult} first latched hotspot (doors, then ani, then zones)
 */
export function hitTestRoP2(cursor, { doors = [], objects = [], zones = [], edgeDir = ROP2_EDGE_NONE, policy = null } = {}, opts = null) {
  if (edgeDir !== ROP2_EDGE_NONE) {
    return { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false };
  }
  const resolvedPolicy = resolveRoP2PatchPolicy(opts?.policy ?? policy);
  const box = cursorCollisionRectRoP2(cursor);
  for (let i = 0; i < doors.length; i += 1) {
    const d = doors[i];
    if (rectsOverlapInclusiveRoP2(box, { x: d.x, y: d.y, w: d.w ?? 0, h: d.h ?? 0 })) {
      return {
        latched: true,
        eventId: (d.eventId ?? 0) & 0xff, // ldrb @0x30be4
        kind: 'door',
        index: i,
        footCursor: (d.state ?? 0) !== 0, // @0x30bfc-0x30c08: state picks the art only
      };
    }
  }
  const aniHit = hitTestObjectsRoP2(box, objects, resolvedPolicy);
  if (aniHit) return aniHit;
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i];
    if (z.enabled === false) continue; // makeZoneObj sets 1; disable path skips
    if (rectsOverlapInclusiveRoP2(box, { x: z.x, y: z.y, w: z.w, h: z.h })) {
      return { latched: true, eventId: z.eventId & 0xffff, kind: 'zone', index: i, footCursor: false };
    }
  }
  return { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false };
}
