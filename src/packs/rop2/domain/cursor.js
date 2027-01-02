// @ts-check
/** GAME-PACK 2 (RoP2) WORLD INPUT PIPELINE — pure functions, no DOM, no VM.
 *
 * The RoP2 equivalent of RoP1's `src/packs/rop1/application/player-actions.js` hit test + the
 * `Cursor_*` world machinery, written from `libroomofprey2.arm32` per
 * `.analysis/rop2/spec-port/input.md` and the resolved-unknowns answers.
 * The RoP1 files stay read-only references and byte-identical.
 *
 * What lives here (all cited):
 *  - the RoP2 DP viewport (Map_initVar 0x5c34c/0x5c36c: DPX=0, DPY=50,
 *    DPW=240, DPH=lcdH-100=300 — NOT RoP1's 52/296) and the per-map
 *    show/camera derivation (showX/showY/scroll flags/cam init);
 *  - screen→world tap mapping, Y FIRST with the X test skipped on a Y miss
 *    (GameFrame_checkTouchPoint 0x42e5c → Cursor_forTouchMoveY 0x315fc →
 *    Cursor_forTouchMoveX 0x321a4), inclusive bounds on both edges;
 *  - the cursor move/clamp/camera-follow rule and the 5px step
 *    (Cursor_moveX 0x316b0 clamp x∈[9,mapW-8], Cursor_moveY 0x31364 clamp
 *    y∈[8,mapH-8], dead-band limits minX=40/maxX=showW-40/minY=20/
 *    maxY=showH-20 from Cursor_initValue 0x3126c), ALWAYS finishing with
 *    checkMapEdge then checkObject;
 *  - the hit test (Cursor_checkObject 0x306fc): edge gate FIRST (no scan
 *    while an edge is held), then doors → ani sprites → zones, first hit
 *    wins, miss sentinel -999; the cursor collision rect is
 *    (x-9, y-8, 17, 16) INCLUSIVE on all four sides (Cursor_getCursorCol*
 *    0x304bc/0x304ec/0x3051c/0x30524 + Cursor_checkCollision 0x30328);
 *  - map-edge bands (Cursor_checkMapEdge 0x30c7c: 15px inclusive, priority
 *    LEFT(2)→RIGHT(3)→UP(0)→DOWN(1)) with the GATE FIRST per edge
 *    (EventMgr_canMoveMap 0x398e8: s8(edgeMap[dir]) > 0), so an ungated
 *    band never shadows a later gated one;
 *  - the dispatch verbs: an eligible edge wins over any latched hotspot
 *    (Cursor_doingOkKey 0x30dd4) — edge dispatches with TRIGGER_ENTRY 255
 *    (EventMgr_onMsgMoveEdge 0x3f9c0 `mvn r0,#0`), a hotspot with
 *    ROP2_TRIGGER_OK 2 (EventMgr_OnEventMsgOkKey 0x3f9e8 `mov r0,#2`, NOT
 *    RoP1's 1); and
 *  - the world-input enable gate: `_eventManager[0x370] 0xa1190` is a
 *    SIGNED map-title banner counter — input is accepted iff it is
 *    negative (bit 0x80 set, GameFrame_KeyProc 0x44d78 `tst #0x80`), plus
 *    `Map_getCameraState() === 0` (0x44d64) and a latched key (0x44d58).
 *    The gate guards the KEY (the OK press), not the touch move:
 *    GameFrame_checkTouchPoint runs before KeyProc (0x45934) and moves the
 *    cursor/camera ungated; a camera-gated -5 stays latched (KeyProc
 *    0x44d84 returns without clearing it) and presses once the camera
 *    state is 0. The banner bit is only clear while op48 parks the
 *    interpreter (EventMgr owns the touch), so a banner tap moves nothing.
 *
 * Coordinate spaces: everything except the logical tap point is MAP/WORLD
 * pixels (Cursor_drawCursor 0x30f40 proves the camera/show offsets are
 * applied only at draw time — the hit test compares world vs world).
 */

import { applyRoP2Patch, resolveRoP2PatchPolicy } from './patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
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

/** EventMgr_OnEventMsgOkKey 0x3f9e8 — the RoP2 hotspot/OK trigger (RoP1 used 1). */
export const ROP2_TRIGGER_OK = 2;
/** EventMgr_checkAndDoEvent(-1, …): the printDir 0xFF trigger (edge moves,
 *  timer expiry/alarm, event-replace dispatches). */
export const ROP2_TRIGGER_ENTRY = 255;

/** Map_initVar 0x5c334-0x5c38c: DPX=0 (0x5c374 `strh r5,#0`), DPY=0x32=50
 *  (0x5c34c `mov ip,#0x32` / 0x5c35c `strh [r3,#2]` — literal), DPW=
 *  _lcdG[0x4c] (0x5c380 `ldrh r6,[r0,#0x4c]` / 0x5c38c `strh [r3,#4]` —
 *  LIVE), DPH=_lcdG[0x4e]-0x64 (0x5c360 `ldrh [r0,#0x4e]` / 0x5c36c
 *  `sub ip,ip,#0x64` / 0x5c37c `strh [r3,#6]` — LIVE). ROP2_DP is the
 *  240x400 REFERENCE instance; every non-240x400 surface resolves through
 *  rop2DpRect(lcdW, lcdH) (audit rop2-dp-viewport-device-baked — a pin that
 *  bakes 240/300 back re-asserts one device's words as if they were code). */
export const ROP2_DP = Object.freeze({ x: 0, y: 50, w: 240, h: 300 });

/** The DP box from the LIVE display words: {x:0, y:50, w:lcdW, h:lcdH-100}
 *  (Map_initVar 0x5c374/0x5c35c/0x5c38c/0x5c36c). Throws unless both
 *  words are integers and the height can carry the 0x64 sub.
 * @param {number} lcdW live lcd width word
 * @param {number} lcdH live lcd height word
 * @returns {Rop2DpRect} DP box {x:0, y:50, w:lcdW, h:lcdH-100}
 */
export function rop2DpRect(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 100) {
    throw new RangeError(`rop2 dp: live lcd words required (lcdH>100 for the 0x64 DPH sub), got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ x: 0, y: 50, w: lcdW, h: lcdH - 100 });
}

/** Cursor_getCursorColX/ColY/ColW/ColH 0x304bc/0x304ec/0x3051c/0x30524:
 *  rect = (x-9, y-8, 17, 16); overlap tests are INCLUSIVE, so the footprint
 *  spans 18x17 integer positions. (RoP1's -4,-4,14,14 must NOT be reused.) */
export const ROP2_CURSOR_COLLISION = Object.freeze({ dx: -9, dy: -8, w: 17, h: 16 });

/** Cursor_checkMapEdge 0x30c7c: 15px inclusive bands (cmp #0xf / sub #0xf). */
export const ROP2_EDGE_BAND = 15;

/** Native direction codes (cond-13 slot-direct, Cursor_checkMapEdge read
 *  order LEFT(2) → RIGHT(3) → UP(0) → DOWN(1)). */
export const ROP2_DIR = Object.freeze({ UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 });
export const ROP2_EDGE_PRIORITY = Object.freeze([2, 3, 0, 1]);

/** Cursor_checkObject miss sentinel (mvn r3,#0x3e4 / sub r3,r3,#2 0x3078c). */
export const ROP2_EVENT_NONE = -999;

/** Cursor_initValue 0x3130c: no edge held. */
export const ROP2_EDGE_NONE = 100;

/**
 * @param {number} v value to sign-extend
 * @returns {number} signed 8-bit view
 */
const toSigned8 = (v) => (v > 127 ? v - 256 : v);

/**
 * Map_initVar 0x5c334-0x5c494 per-axis derivation (arithmetic >>1 = floor,
 * NEVER Math.round):
 *  X: DPW >= mapW → showX=(DPW-mapW)>>1, showW=mapW, camX=0, scrollX=0;
 *     else showX=0, showW=DPW, camX=(mapW>>1)-(DPW>>1), scrollX=1.
 *  Y: mapH > DPH → showY=DPY, showH=DPH, camY=(mapH>>1)-(DPH>>1), scrollY=1;
 *     else showY=DPY+((DPH-mapH)>>1), showH=mapH, camY=0, scrollY=0.
 * maxCam = max(0, map-DP) (0x5c39c `rsb`/`bic asr#31` clamps negatives to 0).
 * @param {number} mapW map width in pixels
 * @param {number} mapH map height in pixels
 * @param {Rop2DpRect} [dp] DP box (defaults to the 240x400 reference)
 * @returns {Rop2ViewRect} frozen per-map view rect
 */
export function rop2MapViewRect(mapW, mapH, dp = ROP2_DP) {
  if (!Number.isInteger(mapW) || !Number.isInteger(mapH) || mapW <= 0 || mapH <= 0) {
    throw new RangeError(`rop2 view rect: bad map size ${mapW}x${mapH}`);
  }
  const maxCamX = Math.max(0, mapW - dp.w);
  const maxCamY = Math.max(0, mapH - dp.h);
  let showX; let showW; let camX; let scrollX;
  if (dp.w >= mapW) {
    showX = (dp.w - mapW) >> 1;
    showW = mapW;
    camX = 0;
    scrollX = 0;
  } else {
    showX = 0;
    showW = dp.w;
    camX = (mapW >> 1) - (dp.w >> 1);
    scrollX = 1;
  }
  let showY; let showH; let camY; let scrollY;
  if (mapH > dp.h) {
    showY = dp.y;
    showH = dp.h;
    camY = (mapH >> 1) - (dp.h >> 1);
    scrollY = 1;
  } else {
    showY = dp.y + ((dp.h - mapH) >> 1);
    showH = mapH;
    camY = 0;
    scrollY = 0;
  }
  return Object.freeze({
    dp, mapW, mapH,
    showX, showY, showW, showH,
    camX, camY, maxCamX, maxCamY,
    scrollX, scrollY,
  });
}

/** Cursor_moveCenter 0x311fc: fresh-entry cursor position —
 *  x = camX + DPX + (showW>>1), y = camY + DPY + (showH>>1) (uses DPX/DPY,
 *  NOT showX/showY), then checkMapEdge + checkObject.
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {{ x: number, y: number }} fresh-entry cursor position
 */
export function cursorStartPointRoP2(view, opts = null) {
  const policy = resolveRoP2PatchPolicy(opts?.policy);
  // ORIGINAL-BUG P2-S05-R3-04 (gated under Approved ROP2-B17): Cursor_moveCenter @0x311d0 stores camY + DPY(50) + (showH>>1) as world Y, and Cursor_drawCursor @0x30f6c adds showY again, placing the cursor 50px below room center.
  const omitDpY = applyRoP2Patch(policy, 'ROP2-B17', 'Cursor_startPoint:omit-dpy', {
    camY: view.camY,
    dpY: view.dp?.y ?? 0,
    showH: view.showH,
  });
  return {
    x: view.camX + view.dp.x + (view.showW >> 1),
    y: view.camY + (omitDpY ? 0 : view.dp.y) + (view.showH >> 1),
  };
}

/** Cursor_initValue 0x3126c per-map cursor reset (visible derived from the
 *  banner gate; latched id -999; edge 100; step 5; item slot -1).
 * @param {Rop2ViewRect} view per-map view rect
 * @param {number} [titleBannerStep] signed banner counter (-1 = no banner)
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2CursorState} fresh cursor state
 */
export function cursorInitRoP2(view, titleBannerStep = -1, opts = null) {
  const start = cursorStartPointRoP2(view, opts);
  return {
    x: start.x,
    y: start.y,
    step: 5, // Cursor_initValue @0x31338 strb #5
    limits: { minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20 }, // @0x31278..0x312d0
    eventId: ROP2_EVENT_NONE,
    edgeDir: ROP2_EDGE_NONE,
    lastDir: -1, // cursor[+0x1b]
    type: 0, // cursorType @0x31344 domain: 0 inspect, 1 item-use, 2 give
    itemType: -1, itemSlot: -1, // @0x31344 / +0x18
    armed: 0, // [0x21] OK-latch byte
    visible: (titleBannerStep | 0) < 0 ? 1 : 0, // @0x31318: bit 0x80 set → visible
  };
}

/** Cursor_getCursorCol* — the world-space collision rect of the cursor.
 * @param {Rop2CursorState} cursor cursor state
 * @returns {Rop2Rect} world-space collision rect
 */
export function cursorCollisionRectRoP2(cursor) {
  return {
    x: cursor.x + ROP2_CURSOR_COLLISION.dx,
    y: cursor.y + ROP2_CURSOR_COLLISION.dy,
    w: ROP2_CURSOR_COLLISION.w,
    h: ROP2_CURSOR_COLLISION.h,
  };
}

/**
 * Cursor_checkCollision 0x30328 (byte-identical shape to RoP1's): signed,
 * BOTH bounds inclusive, zero-size rejected —
 *   b.w!==0 && b.h!==0 && b.y+b.h>=a.y && b.y<=a.y+a.h
 *   && b.x+b.w>=a.x && a.x+a.w>=b.x
 * A declared width W spans W+1 integer columns; do NOT convert to half-open.
 * @param {Rop2Rect} a first rect
 * @param {Rop2Rect} b second rect
 * @returns {boolean} true on inclusive overlap (zero-size b rejected)
 */
export function rectsOverlapInclusiveRoP2(a, b) {
  if (b.w === 0 || b.h === 0) return false;
  if (b.y + b.h < a.y) return false;
  if (b.y > a.y + a.h) return false;
  if (b.x + b.w < a.x) return false;
  return a.x + a.w >= b.x;
}

/** EventMgr_canMoveMap 0x398e8: dir<0 → false; else s8(edgeMap[dir]) > 0
 *  (0 and 128..255 disable, 1..127 enable). edgeMap is SLOT-DIRECT: index =
 *  native direction code (0=UP,1=DOWN,2=LEFT,3=RIGHT; cond 13 0x3f4ac
 *  writes 0x36c+slot with no shift).
 * @param {ReadonlyArray<number> | null | undefined} edgeMap slot-direct edge map bytes
 * @param {number} dir native direction code (0..3)
 * @returns {boolean} true when the edge gate is open
 */
export function edgeGateOpenRoP2(edgeMap, dir) {
  if (!Number.isInteger(dir) || dir < 0 || dir > 3) return false;
  const raw = edgeMap?.[dir];
  if (raw === undefined || raw === null) return false;
  return toSigned8(raw & 0xff) > 0;
}

/**
 * Cursor_checkMapEdge 0x30c7c — GATE-FIRST per edge (an ungated band does
 * not consume the walk: 0x30c80 tests the LEFT gate BEFORE comparing the
 * LEFT band, then RIGHT, UP, DOWN), first eligible wins.
 * Returns the direction code 0..3, or 100 (no edge).
 * @param {Rop2CursorState} cursor cursor state
 * @param {number} mapW map width in pixels
 * @param {number} mapH map height in pixels
 * @param {ReadonlyArray<number> | null | undefined} edgeMap slot-direct edge map bytes
 * @returns {number} direction code 0..3, or 100 (no edge)
 */
export function checkMapEdgeRoP2(cursor, mapW, mapH, edgeMap) {
  for (const dir of ROP2_EDGE_PRIORITY) {
    if (!edgeGateOpenRoP2(edgeMap, dir)) continue;
    if (dir === ROP2_DIR.LEFT && cursor.x <= ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.RIGHT && cursor.x >= mapW - ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.UP && cursor.y <= ROP2_EDGE_BAND) return dir;
    if (dir === ROP2_DIR.DOWN && cursor.y >= mapH - ROP2_EDGE_BAND) return dir;
  }
  return ROP2_EDGE_NONE;
}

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

/** The LIVE Map camera ([camera+0x14]/[+0x16]): Map_initVar seeds it
 *  (0x5c3f0/0x5c468 camX, 0x5c414/0x5c48c camY) and Cursor_moveX/Y's
 *  Map_moveCameraX/Y (0x31774/0x31428) move it. `camera` omitted = the
 *  Map_initVar seed (view.camX/camY).
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} camera live camera override
 * @returns {Rop2CameraPos} live camera position
 */
function liveCamera(view, camera) {
  return {
    x: typeof camera?.x === 'number' && Number.isFinite(camera.x) ? camera.x : view.camX,
    y: typeof camera?.y === 'number' && Number.isFinite(camera.y) ? camera.y : view.camY,
  };
}

/**
 * GameFrame_checkTouchPoint 0x42e5c world stage + Cursor_forTouchMoveY
 * 0x315fc / forTouchMoveX 0x321a4: LOGICAL (240x400) tap → world point.
 * Y is tested FIRST against [showY, showY+showH] INCLUSIVE and a Y miss
 * ABORTS before X is even looked at; then X against [showX, showX+showW].
 * Conversion reads the LIVE camera (Map_getCameraY 0x31684 / Map_getCameraX
 * 0x3222c, re-read at every touch): worldY = ty - showY + camY, worldX =
 * tx - showX + camX. `camera` defaults to the Map_initVar seed.
 * Returns null for an outside-the-map tap (no OK press).
 * @param {number} logicalX logical tap X
 * @param {number} logicalY logical tap Y
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @returns {{ x: number, y: number } | null} world point, or null outside the map
 */
export function screenToWorldRoP2(logicalX, logicalY, view, camera) {
  if (logicalY < view.showY || logicalY > view.showY + view.showH) return null;
  if (logicalX < view.showX || logicalX > view.showX + view.showW) return null;
  const cam = liveCamera(view, camera);
  return {
    x: logicalX - view.showX + cam.x,
    y: logicalY - view.showY + cam.y,
  };
}

/** The inverse of screenToWorldRoP2 under the same transform (renderer and
 *  hit test share it): screen = world - cam + show (Cursor_drawCursor
 *  0x30f58/0x30f64, Map_drawMap object origin 0x5f194/0x5f198 — the
 *  LIVE camera). `camera` defaults to the Map_initVar seed.
 * @param {number} worldX world X
 * @param {number} worldY world Y
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @returns {{ x: number, y: number }} screen point
 */
export function worldToScreenRoP2(worldX, worldY, view, camera) {
  const cam = liveCamera(view, camera);
  return {
    x: worldX - cam.x + view.showX,
    y: worldY - cam.y + view.showY,
  };
}

/**
 * Cursor_moveX 0x316b0 / Cursor_moveY 0x31364 (mode-0 camera scroll, the
 * only mode reachable with the scroll-mode byte at its BSS zero):
 *  - camera moves first when the POST-move viewport-relative coordinate
 *    leaves the dead band and the camera has room (0x31728/0x31748):
 *    right: rel > maxX && camX !== maxCamX; left: rel < minX && camX !== 0
 *    (and the analogous Y pairs), clamped to [0, maxCam];
 *  - cursor clamps x∈[9, mapW-8] (0x31838/0x3178c), y∈[8, mapH-8]
 *    (0x314ec/0x31454);
 *  - ALWAYS finishes with checkMapEdge then checkObject (0x316f4/0x316fc).
 * Pure: returns the new {cursor, camera, edgeDir, hover}; never mutates.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {number} targetX target cursor X (world)
 * @param {number} targetY target cursor Y (world)
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for the refresh tail
 * @returns {Rop2RefreshResult} refreshed cursor/camera/edge/hover
 */
export function cursorMoveToRoP2(cursor, camera, view, targetX, targetY, world = {}) {
  const dx = targetX - cursor.x;
  const dy = targetY - cursor.y;
  const lim = cursor.limits ?? {
    minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20,
  };
  let camX = camera.x;
  let camY = camera.y;
  if (view.scrollX && dx !== 0) {
    const rel = cursor.x + dx - camX;
    if (dx > 0 && rel > lim.maxX && camX !== view.maxCamX) {
      camX = Math.max(0, Math.min(view.maxCamX, camX + dx));
    } else if (dx < 0 && rel < lim.minX && camX !== 0) {
      camX = Math.max(0, Math.min(view.maxCamX, camX + dx));
    }
  }
  if (view.scrollY && dy !== 0) {
    const rel = cursor.y + dy - camY;
    if (dy > 0 && rel > lim.maxY && camY !== view.maxCamY) {
      camY = Math.max(0, Math.min(view.maxCamY, camY + dy));
    } else if (dy < 0 && rel < lim.minY && camY !== 0) {
      camY = Math.max(0, Math.min(view.maxCamY, camY + dy));
    }
  }
  const hiX = Math.max(9, view.mapW - 8);
  const hiY = Math.max(8, view.mapH - 8);
  const next = {
    ...cursor,
    x: Math.max(9, Math.min(hiX, cursor.x + dx)),
    y: Math.max(8, Math.min(hiY, cursor.y + dy)),
  };
  return cursorRefreshRoP2(next, { ...camera, x: camX, y: camY }, view, world);
}

/** Arrow-key step (Cursor_moveAndCheck 0x31c94: 5px per press, dir codes
 *  0=UP,1=DOWN,2=LEFT,3=RIGHT recorded at cursor[+0x1b]), same tail.
 * @param {number} dir native direction code (0=UP,1=DOWN,2=LEFT,3=RIGHT)
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for the refresh tail
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2RefreshResult} refreshed result with lastDir stamped
 */
export function cursorStepRoP2(dir, cursor, camera, view, world = {}, opts = null) {
  const step = cursor.step ?? 5;
  const dx = dir === ROP2_DIR.LEFT ? -step : dir === ROP2_DIR.RIGHT ? step : 0;
  const dy = dir === ROP2_DIR.UP ? -step : dir === ROP2_DIR.DOWN ? step : 0;
  const worldWithPolicy = opts?.policy ? { ...world, policy: opts.policy } : world;
  const moved = cursorMoveToRoP2(cursor, camera, view, cursor.x + dx, cursor.y + dy, worldWithPolicy);
  return { ...moved, cursor: { ...moved.cursor, lastDir: dir } };
}

/**
 * GameFrame_Process first-draw rescan (0x45908-0x4592c): every
 * element-reinstall handoff (event drain to idle, menu/quickmenu close,
 * quicksave ack — all funnel through SetElementFunc 0x432f4, which sets
 * [+0x4] via SetFirstDraw 0x4328c) makes the next GameFrame run
 * SM_PlayBg(1) + Cursor_checkObject 0x45910 at the STATIONARY cursor, then
 * clear the flag (0x4592c). No edge re-run (no checkMapEdge call in that
 * path — the scan keeps the CURRENT [+0x1e] gate) and no cursor move: a
 * pickup consumed under the cursor clears its hover on the first idle frame.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2World} [world] doors/objects/zones for the rescan
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {{ cursor: Rop2CursorState, edgeDir: number, hover: Rop2HitResult, objectOnly: boolean }} stationary rescan result
 */
export function cursorHandoffRescanRoP2(cursor, world = {}, opts = null) {
  const edgeDir = cursor.edgeDir ?? ROP2_EDGE_NONE;
  const hover = hitTestRoP2(cursor, {
    doors: world.doors ?? [],
    objects: world.objects ?? [],
    zones: world.zones ?? [],
    edgeDir,
  }, opts ?? (world?.policy ? { policy: world.policy } : null));
  return {
    cursor: { ...cursor, eventId: edgeDir !== ROP2_EDGE_NONE ? cursor.eventId : hover.eventId },
    edgeDir,
    hover,
    objectOnly: true,
  };
}

/** checkMapEdge → checkObject, exactly the Cursor_moveX/Y tail order.
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2CameraPos} camera live camera position
 * @param {Rop2ViewRect} view per-map view rect
 * @param {Rop2World} [world] doors/objects/zones/edgeMap for edge + hover
 * @param {Rop2WorldOpts | null} [opts] optional patch policy
 * @returns {Rop2RefreshResult} refreshed cursor/camera/edge/hover
 */
export function cursorRefreshRoP2(cursor, camera, view, world = {}, opts = null) {
  const edgeDir = checkMapEdgeRoP2(cursor, view.mapW, view.mapH, world.edgeMap ?? []);
  const hover = hitTestRoP2(cursor, {
    doors: world.doors ?? [],
    objects: world.objects ?? [],
    zones: world.zones ?? [],
    edgeDir,
  }, opts ?? (world?.policy ? { policy: world.policy } : null));
  return {
    cursor: { ...cursor, edgeDir, eventId: hover.eventId },
    camera,
    edgeDir,
    hover,
  };
}

/**
 * GameFrame_KeyProc 0x44d58-0x44d80 acceptance gate, verbatim:
 *   accept  ⇔  key latched (_iKeyCode !== -9999)
 *          AND  Map_getCameraState() === 0
 *          AND  (_eventManager[0x370] & 0x80) !== 0   (banner step < 0)
 *   else   the key does not run this frame — NO hotspot, NO menu key, NO OK
 *   (the gate sits ABOVE the key jump table). The early returns 0x44d84
 *   do NOT store -9999: a latched key survives the gate (only
 *   GameFrame_KeyReleased 0x450c8 or a processed key clears it), which is
 *   why a camera-gated touch OK runs later (resolveWorldTapRoP2 okPending).
 * @param {object} [args] gate inputs
 * @param {number} [args.titleBannerStep] signed banner counter (-1 = accepted)
 * @param {number} [args.cameraState] Map camera state (0 = idle)
 * @param {boolean} [args.keyLatched] whether a key is latched
 * @returns {boolean} true when world input is accepted this frame
 */
export function worldInputEnabledRoP2({ titleBannerStep = -1, cameraState = 0, keyLatched = true } = {}) {
  if (!keyLatched) return false;
  if (cameraState !== 0) return false;
  return (titleBannerStep | 0) >= 0 ? false : true;
}

/**
 * The full idle-world tap verdict — the pure decision GameFrame_Process
 * (0x458b4 checkTouchPoint→KeyProc) + Cursor_pressOkKey (0x30c2c, re-runs
 * checkObject at the CURRENT position) + Cursor_doingOkKey (0x30dd4) make
 * for one tap. The HOST owns all state application and dispatch:
 *   { type: 'consume-gated', reason: 'banner' }  op48 banner: EventMgr owns
 *                                                 the touch → nothing moves
 *   { type: 'consume-outside-map' }  Y outside the show rect → cursor stays
 *   { type: 'consume-outside-map', partial: 'y', cursor, camera, ... }
 *                                    Y inside, X outside: the Y half of the
 *                                    move STANDS (forTouchMoveY already ran
 *                                    Cursor_moveDirectY 0x3169c), no OK
 *   { type: 'consume-gated', reason: 'camera', okPending: true, cursor, ... }
 *                                    moved (checkTouchPoint is NOT behind the
 *                                    KeyProc gate), the -5 OK stays LATCHED
 *                                    until Map_getCameraState() returns 0
 *   { type: 'move', cursor, camera, edgeDir, hover }   moved, nothing under
 *                                                       the cursor to press
 *   { type: 'move', latchBusy: true, ... }  keyLatched: the Y-then-X move
 *                                    stands (forTouchMoveY/X test the OK latch,
 *                                    not _iKeyCode) but GameFrame_KeyPressed
 *                                    refuses the touch's -5 (0x43468 returns
 *                                    without the 0x43478 store while occupied)
 *                                    — no OK press, no dispatch, the slot
 *                                    untouched (even behind the camera gate:
 *                                    no okPending either)
 *   { type: 'edge', dir, edge, eventId, ... }          edge WINS: dispatch
 *                                                       moveEdge(edge) =
 *                                                       checkAndDoEvent(255,
 *                                                       edgeMap[dir])
 *   { type: 'hotspot', trigger: 2, eventId, ... }      dispatchEvent(2, id)
 * Every moved verdict carries the LIVE camera Cursor_moveX/Y left behind
 * (Map_moveCameraX/Y 0x31774/0x31428) — the host renders and converts the
 * next tap with it. Edge-before-hotspot is 0x30dd8 (an eligible edge
 * swallows the latched object id; the two are never both dispatched).
 * The verdict is taken at the PRESS (Cursor_pressOkKey 0x30c50 runs
 * checkObject then; the [+0x1e] edge / [+0x1c] id it latched are what
 * Cursor_doingOkKey reads), but the dispatch waits for the OK motion:
 * Cursor_drawCursor calls Cursor_doingOkKey only when the drawn action-1 cell
 * reaches SP_getMaxFrame (0x31108-0x31124 — s/SPR_C_0 = 4 frames, the foot
 * s/SPR_C_1 = 10-11 at half rate, the item icon on the next frame; Unicorn
 * vectors in tests/fixtures/rop2-parity-room-visuals). The host arms the press
 * (cursorVisualPressRoP2) and dispatches on the okDone frame the room walk
 * reports; while the motion plays the [+0x21] latch swallows touches and moves
 * (cursorOkMotionBusyRoP2).
 * @param {object} args tap inputs
 * @param {any} args.g session game (titleBannerStep source)
 * @param {number} args.logicalX logical tap X
 * @param {number} args.logicalY logical tap Y
 * @param {Rop2CursorState} args.cursor cursor state
 * @param {Rop2CameraPos | null | undefined} [args.camera] live camera position
 * @param {Rop2ViewRect} args.view per-map view rect
 * @param {Rop2World} args.world doors/objects/zones/edgeMap
 * @param {number} [args.cameraState] Map camera state (0 = idle)
 * @param {boolean} [args.keyLatched] whether _iKeyCode is occupied
 * @param {Rop2Policy | null} [args.policy] patch policy
 * @param {Rop2WorldOpts | null} [opts] optional patch policy override
 * @returns {Rop2TapVerdict} idle-world tap verdict
 */
export function resolveWorldTapRoP2({
  g, logicalX, logicalY, cursor, camera, view, world, cameraState = 0, keyLatched = false, policy = null,
}, opts = null) {
  const tapPolicy = opts?.policy ?? policy;
  const tapWorld = tapPolicy ? { ...world, policy: tapPolicy } : world;
  const bannerStep = g?.titleBannerStep ?? -1;
  // _eventManager+0x370 bit 0x80 is clear only while op48 parks the
  // interpreter (EventMgr_tickMovie case 48 @0x3df70): EventMgr, not
  // GameFrame, owns the touch, so GameFrame_checkTouchPoint never runs.
  if ((bannerStep | 0) >= 0) {
    return { type: 'consume-gated', reason: 'banner' };
  }
  const cam0 = liveCamera(view, camera);
  // Cursor_forTouchMoveY @0x31638-0x31674: the Y band (live show rect),
  // tested FIRST; a miss returns 0 before anything moves.
  if (logicalY < view.showY || logicalY > view.showY + view.showH) {
    return { type: 'consume-outside-map' };
  }
  // @0x31678-0x3169c: Cursor_moveDirectY(ty + camY - showY) → Cursor_moveY —
  // the Y half LANDS (camera Y dead band, clamp, checkMapEdge+checkObject)
  // BEFORE GameFrame_checkTouchPoint @0x42f5c even looks at X.
  const worldY = logicalY - view.showY + cam0.y;
  const afterY = cursorMoveToRoP2(cursor, cam0, view, cursor.x, worldY, tapWorld);
  // Cursor_forTouchMoveX @0x321e0-0x3221c: X band; a miss returns 0 → no
  // KeyPressed(-5) (@0x42f64 beq), but the Y move above stands.
  if (logicalX < view.showX || logicalX > view.showX + view.showW) {
    return { ...afterY, type: 'consume-outside-map', partial: 'y' };
  }
  // @0x32220-0x32244: worldX = tx + Map_getCameraX() - showX (re-read live).
  const worldX = logicalX - view.showX + afterY.camera.x;
  const moved = cursorMoveToRoP2(afterY.cursor, afterY.camera, view, worldX, afterY.cursor.y, tapWorld);
  // KeyPressed(-5) @0x42f6c → GameFrame_KeyProc @0x44d64: while
  // Map_getCameraState() != 0 KeyProc returns @0x44d84 WITHOUT the -9999
  // store (only KeyReleased @0x450c8 and the post-dispatch stores clear
  // _iKeyCode; a touch never releases -5): the OK stays latched and runs
  // (Cursor_pressOkKey, checkObject at the THEN-current cursor) once the
  // camera state is back to 0. The move itself is not gated.
  if (cameraState !== 0) {
    // An occupied _iKeyCode refuses the touch's -5 (@0x43468) even here: the
    // move stands, but nothing latches and nothing pends (below).
    if (keyLatched) {
      return { ...moved, afterY, type: 'move', latchBusy: true };
    }
    return { ...moved, afterY, type: 'consume-gated', reason: 'camera', okPending: true };
  }
  // GameFrame_KeyPressed @0x43460 latches the touch-posted -5 only while
  // _iKeyCode is empty (@0x43468 returns without storing when occupied; the
  // store is @0x43478). The move above stands either way.
  if (keyLatched) {
    return { ...moved, afterY, type: 'move', latchBusy: true };
  }
  if (moved.edgeDir !== ROP2_EDGE_NONE) {
    const dir = moved.edgeDir;
    // checkMapEdge only reports an edge whose gate is open, so the mapped
    // id is by construction s8 > 0; take the raw byte for the dispatch.
    const raw = world.edgeMap?.[dir];
    const eventId = typeof raw === 'number' && Number.isInteger(raw) ? raw & 0xff : -1;
    return {
      ...moved,
      afterY,
      type: 'edge',
      dir,
      edge: dir + 1, // edgeEventFor/moveEdge is 1-keyed (UP=1..RIGHT=4)
      eventId,
      trigger: ROP2_TRIGGER_ENTRY,
    };
  }
  if (moved.hover.latched) {
    return { ...moved, afterY, type: 'hotspot', trigger: ROP2_TRIGGER_OK, eventId: moved.hover.eventId & 0xff };
  }
  return { ...moved, afterY, type: 'move' };
}

/* ------------------------------------------------------ cursor visual state
 *
 * Cursor_drawCursor @0x30eb8 paints the world cursor inside Map_drawMap
 * (@0x5f6e4, after the objects, before the camera overlays) whenever
 * cursor[+0x20] is set (Cursor_setShow: 0 at EventMgr_OnMsgEvent @0x39bac /
 * GameMenu_OnMsgOpen @0x4a004 / QuickMenu_OnMsgOpen @0x709d4, 1 when the
 * GameFrame element returns @0x3faf0/@0x43310). The sprite banks are
 * Cursor_loadRes @0x322b8: `"%s%d"` over "s/SPR_C_"/"i/IMG_C_" for 0 and 1.
 * Visual cells (cursor struct + two globals):
 *   type  [+0x12]  0 examine (bank 0), 1 item icon, 2 foot (bank 1)
 *   motion[+0x13]  0 idle, 1 OK press, 2 held move, 3 double-tap jump
 *   dir   [+0x14]
 *   cells bank[i]+0x40 (i = type==2 ? 1 : type — Cursor_setCursorMot @0x300c8)
 *   hover GOT+0x278: 1 while checkObject latches anything (@0x30a00/@0x30b74/
 *         @0x30bf4), 0 on a miss / while an edge is held (@0x3074c/@0x30b9c)
 *   savedType/savedMotion [+0x19]/[+0x1a] (100 = none): the examine cursor
 *         the foot cursor replaced (Cursor_changeFootCursor @0x30108), put back
 *         by Cursor_setBeforeCursor @0x30424.
 */

export const ROP2_CURSOR_ART = Object.freeze([
  Object.freeze({ definition: 's/SPR_C_0', container: 'i/IMG_C_0' }), // bank 0 (examine)
  Object.freeze({ definition: 's/SPR_C_1', container: 'i/IMG_C_1' }), // bank 1 (foot)
]);

const CURSOR_NONE = 100;

/** Cursor_initValue 0x3126c visual tail: setCursorMot(0,0,0) 0x312e4,
 *  [+0x19]/[+0x1a] = 100 (0x31310/0x31314), GOT+0x278 hover = 0 0x3134c.
 *  _iPlayMotCnt 0x9c462 (halfToggle) is preserved across Cursor_initValue.
 * @param {any} [halfToggle] half-rate foot toggle (number or { halfToggle })
 * @returns {Rop2VisualState} fresh visual state
 */
export function cursorVisualInitRoP2(halfToggle = 0) {
  const toggle = typeof halfToggle === 'number' ? halfToggle : (halfToggle?.halfToggle ?? 0);
  return {
    type: 0, motion: 0, dir: 0,
    cells: [0, 0],
    hover: 0,
    savedType: CURSOR_NONE, savedMotion: CURSOR_NONE,
    lastDir: 0,
    halfToggle: toggle & 0xff, // GOT+0x2e8 (half-rate foot/held-move advance @0x31098)
    okLatch: 0, // [+0x21] OK latch (Cursor_initValue @0x31348 strb 0)
  };
}

/** Cursor_setCursorMot 0x30094: mot 100 keeps the type; bank cell reset.
 * @param {Rop2VisualState} vis visual state
 * @param {number} mot motion type (100 keeps the current type)
 * @param {number} act action/motion value
 * @param {number} dir direction value
 * @returns {Rop2VisualState} next visual state
 */
export function cursorSetMotRoP2(vis, mot, act, dir) {
  const type = mot === 100 ? vis.type : mot;
  const idx = type === 2 ? 1 : type;
  const cells = vis.cells.slice();
  if (idx === 0 || idx === 1) cells[idx] = 0;
  return { ...vis, type, dir, motion: act, cells };
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {Rop2KeyLatch | null} [keyLatch] fast-motion latch sink
 * @returns {Rop2VisualState} next visual state (foot cursor swapped in)
 */
function cursorChangeFoot(vis, keyLatch = null) {
  // Cursor_changeFootCursor @0x30108: only from a saved-free, non-foot state.
  if (vis.savedType !== CURSOR_NONE || vis.type === 2) return vis;
  let next = { ...vis, savedType: vis.type };
  if (vis.motion === 2 || vis.motion === 3) next.savedMotion = vis.motion; // @0x30150 strbls
  next = cursorSetMotRoP2(next, 2, 0, 0); // @0x3015c
  // @0x3017c-0x30180: `ldrb _isFastMotionSet; cmp #0; strbne #0` — the
  // held-move latch dies with the foot transition, so a still-held direction
  // restarts action 2 on the next Cursor_moveAndCheck frame (@0x320f4 arms).
  if (keyLatch) keyLatch.fastMotion = false;
  return { ...next, halfToggle: 0 }; // @0x30178 (_iPlayMotCnt)
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {number} edgeDir latched edge dir (100 = none)
 * @returns {Rop2VisualState} next visual state (saved cursor restored)
 */
function cursorSetBefore(vis, edgeDir) {
  // Cursor_setBeforeCursor @0x30424.
  if (edgeDir !== ROP2_EDGE_NONE) return vis;
  if (vis.type === 1) return { ...vis, savedType: CURSOR_NONE, savedMotion: CURSOR_NONE };
  if (vis.savedType !== 0 && vis.savedType !== 1) return vis;
  const restored = (vis.savedMotion === 2 || vis.savedMotion === 3)
    ? cursorSetMotRoP2(vis, vis.savedType, vis.savedMotion, vis.lastDir)
    : cursorSetMotRoP2(vis, vis.savedType, 0, 0);
  return { ...restored, savedType: CURSOR_NONE, savedMotion: CURSOR_NONE };
}

/**
 * The visual side of a Cursor_moveX/Y tail (checkMapEdge 0x30c7c then
 * checkObject 0x306fc): an eligible edge swaps in the foot cursor; no edge
 * restores the saved one; a latched door whose state byte is set also swaps
 * in the foot cursor (0x30bfc-0x30c08); hover follows the latch.
 * `refreshed` = cursorRefreshRoP2's result ({ edgeDir, hover }); `doors`
 * the door list (for the state byte of the hit door); `keyLatch` (optional)
 * receives Cursor_changeFootCursor's 0x3017c-0x30180 fast-motion clear.
 * @param {Rop2VisualState} next visual state
 * @param {boolean} objectOnly stationary-rescan arm
 * @param {{ dir?: number, policy?: Rop2Policy | null, [key: string]: any } | null | undefined} opts step options
 * @param {{ dir?: number, [key: string]: any } | null | undefined} refreshed refresh result
 * @returns {Rop2VisualState} visual state with lastDir stamped under the patch
 */
function stampStepDirBeforeRestore(next, objectOnly, opts, refreshed) {
  // Approved ROP2-B17 (S05-R7-01, ROP1-B14 analog): stamp lastDir before cursorSetBefore restores saved motion.
  const stepDir = opts?.dir ?? refreshed?.dir ?? null;
  if (!objectOnly && stepDir !== null && stepDir !== undefined && Number.isInteger(stepDir) && stepDir >= 0 && stepDir <= 3 && next.lastDir !== stepDir
    && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B17', 'Cursor_moveAndCheck:record-lastDir-before-restore', { prevDir: next.lastDir, dir: stepDir })) {
    return { ...next, lastDir: stepDir };
  }
  return next;
}

/**
 * @param {Rop2VisualState} vis visual state
 * @param {{ edgeDir: number, hover: Rop2HitResult, objectOnly?: boolean, dir?: number }} refreshed refresh result
 * @param {Array<{ state?: number }>} [doors] door list (state-byte source)
 * @param {Rop2KeyLatch | null} [keyLatch] fast-motion latch sink
 * @param {{ dir?: number, policy?: Rop2Policy | null } | null} [opts] step dir + patch policy
 * @returns {Rop2VisualState} next visual state
 */
export function cursorVisualAfterRefreshRoP2(vis, refreshed, doors = [], keyLatch = null, opts = null) {
  let next = vis;
  const edgeDir = refreshed.edgeDir;
  const objectOnly = refreshed.objectOnly === true;
  if (edgeDir !== ROP2_EDGE_NONE) {
    if (!objectOnly) next = cursorChangeFoot(next, keyLatch);
    return { ...next, hover: 0 }; // checkObject @0x30740: hover cleared under an edge
  }
  /** @type {Rop2HitResult} */
  const hover = refreshed.hover ?? { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false };
  const isDoorFoot = hover.kind === 'door' && (doors[hover.index]?.state ?? 0) !== 0;
  next = stampStepDirBeforeRestore(next, objectOnly, opts, refreshed);
  const shouldRestore = objectOnly
    ? (hover.kind === 'door' ? hover.index > 0 : doors.length > 0)
    : true;
  if (shouldRestore) next = cursorSetBefore(next, edgeDir);
  if (isDoorFoot) next = cursorChangeFoot(next, keyLatch);
  return { ...next, hover: hover.kind ? 1 : 0 };
}

/** GameFrame_KeyReleased 0x45068 visual: a held-move cursor (motion 2)
 *  drops to standby — Cursor_setStandbyMot 0x30068 zeroes [+0x14] dir and
 *  [+0x13] motion, no cell reset — and a saved held motion ([+0x1a] == 2)
 *  is forgotten (Cursor_defMotBefCursor 0x302e4 stores 0).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state
 */
export function cursorVisualReleaseRoP2(vis) {
  let next = vis;
  if (next.motion === 2) next = { ...next, motion: 0, dir: 0 };
  if (next.savedMotion === 2) next = { ...next, savedMotion: 0 };
  return next;
}

/** Cursor_pressOkKey 0x30c2c visual: a set [+0x21] latch returns at once
 *  (0x30c44-0x30c4c — a second OK while the motion plays is swallowed);
 *  else setCursorMot(100, 1, 0) (0x30c60) and [+0x21] := 1 (0x30c6c).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (OK motion armed)
 */
export function cursorVisualPressRoP2(vis) {
  if (vis.okLatch) return vis;
  return { ...cursorSetMotRoP2(vis, 100, 1, 0), okLatch: 1 };
}

/** Cursor_doingOkKey 0x30dd4 visual tail: setCursorMot(100, 0, 0) and
 *  [+0x21] := 0 on every arm (0x30e44+0x30e54 / 0x30e68+0x30e70 /
 *  0x30e90+0x30ea4).
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (OK latch cleared)
 */
export function cursorVisualOkDoneRoP2(vis) {
  return { ...cursorSetMotRoP2(vis, 100, 0, 0), okLatch: 0 };
}

/** The [+0x21] gate Cursor_moveAndCheck (0x31cb8-0x31ccc) and
 *  Cursor_forTouchMoveY/X (0x31618-0x3162c / 0x321c0-0x321d4) test first:
 *  latched AND the OK motion still playing → the move/touch returns without
 *  moving (a touch posts no OK either).
 * @param {Rop2VisualState | null | undefined} vis visual state
 * @returns {boolean} true while the OK-motion gate blocks moves/touches
 */
export function cursorOkMotionBusyRoP2(vis) {
  return !!vis && (vis.okLatch | 0) !== 0 && vis.motion === 1;
}

/** The same gate's other arm (0x31cd0 / 0x31630 / 0x321d8): a latch whose
 *  motion was replaced is dropped and the move proceeds.
 * @param {Rop2VisualState} vis visual state
 * @returns {Rop2VisualState} next visual state (stale latch dropped)
 */
export function cursorVisualMoveRoP2(vis) {
  return vis.okLatch && vis.motion !== 1 ? { ...vis, okLatch: 0 } : vis;
}

/**
 * One Cursor_drawCursor frame (0x30eb8): the drawn action/dir/cell, then the
 * post-draw arms and the cell advance. `maxFrame(bank, action, dir)` is
 * SP_getMaxFrame over the bank's sprite; `drawnCellOf(bank, action, dir,
 * cell)` returns the cell SP_drawSprite actually draws (overrun → 0).
 * Returns { draw: {bank, action, dir, cell} | null, vis, okDone }.
 * @param {Rop2VisualState} vis visual state
 * @param {object} hooks sprite hooks
 * @param {(bank: number, action: number, dir: number) => number} hooks.maxFrame SP_getMaxFrame seam
 * @param {(bank: number, action: number, dir: number, cell: number) => number} hooks.drawnCellOf drawn-cell seam
 * @returns {{ draw: { bank: number, action: number, dir: number, cell: number } | null, overlay: { bank: number, action: number, dir: number, cell: number } | null, vis: Rop2VisualState, okDone: boolean }} one draw frame
 */
export function cursorVisualFrameRoP2(vis, { maxFrame, drawnCellOf }) {
  if (vis.type === 1) {
    // Item icon arm (@0x31130 ItemData_DrawItemIcon) — the icon is drawn by
    // the host from the item slot; the hover overlay is bank 0 action 8
    // (@0x3105c-0x31090). The bank-1 counter is not advanced on this arm.
    const okDone = vis.motion === 1;
    return { draw: null, overlay: vis.hover ? { bank: 0, action: 8, dir: 0, cell: vis.cells[0] } : null, vis: okDone ? cursorVisualOkDoneRoP2(vis) : vis, okDone };
  }
  const bank = vis.type === 2 ? 1 : 0;
  const action = vis.motion + (bank === 0 && vis.hover ? 4 : 0); // @0x310b8-0x310cc
  const drawn = drawnCellOf(bank, action, vis.dir, vis.cells[bank]);
  let next = { ...vis, cells: vis.cells.slice() };
  next.cells[bank] = drawn; // @0x30ffc strb r0,[r6,#0x40]
  let okDone = false;
  if (vis.motion === 1 && drawn >= maxFrame(bank, 1, vis.dir)) {
    okDone = true; // Cursor_doingOkKey @0x31124
    next = cursorVisualOkDoneRoP2(next);
  } else if (vis.motion === 3 && drawn >= maxFrame(bank, 3, vis.dir)) {
    next = cursorSetMotRoP2(next, 100, 0, 0); // @0x31158
  }
  const nb = next.type === 2 ? 1 : next.type;
  if (nb === 0 || nb === 1) {
    const half = next.type === 2 || action === 2; // @0x3101c-0x31024
    if (half) {
      next.halfToggle = (next.halfToggle + 1) & 0xff;
      if ((next.halfToggle & 1) === 0) next.cells[nb] = (next.cells[nb] + 1) & 0xff;
    } else {
      next.cells[nb] = (next.cells[nb] + 1) & 0xff;
    }
  }
  return { draw: { bank, action, dir: vis.dir, cell: drawn }, overlay: null, vis: next, okDone };
}

/** Cursor_drawCursor 0x30ee8-0x30f78 screen origin: world + s8 shake +
 *  (showX - camX, showY - camY), anchor 0x12 (0x30fcc).
 * @param {Rop2CursorState} cursor cursor state
 * @param {Rop2ViewRect} view per-map view rect
 * @param {{ x?: number, y?: number } | null | undefined} [camera] live camera override
 * @param {{ x?: number, y?: number }} [shake] s8 shake offsets
 * @returns {{ x: number, y: number }} screen origin
 */
export function cursorScreenOriginRoP2(cursor, view, camera, shake = {}) {
  const cam = liveCamera(view, camera);
  /**
   * @param {any} v shake component
   * @returns {number} signed 8-bit shake offset
   */
  const s = (v) => (((v ?? 0) & 0xff) << 24) >> 24;
  // ORIGINAL-BUG P2-S05-R3-04: Cursor_drawCursor @0x30f6c-0x30f78 adds showY - camY onto world Y that already contains DPY(50) from Cursor_moveCenter @0x3124c-0x31254.
  return {
    x: cursor.x + s(shake.x) + view.showX - cam.x,
    y: cursor.y + s(shake.y) + view.showY - cam.y,
  };
}
