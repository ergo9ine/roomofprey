// @ts-check
/* GAME-PACK 3 (RoP3) WORLD INPUT PIPELINE — the world cursor, hit test, edge
 *  band and item-use pipeline. Pure functions, no DOM, no VM.
 *
 *  Re-derived from `libroomofprey3.arm32` (RoP) — NOT copied from RoP2's
 *  `cursor2.js`, because the Cursor bank offsets, the collision rect and the
 *  edge dispatch convention all moved. Every rule below cites the native
 *  symbol + hex address it was read from. The three sources that anchor it:
 *    - Cursor_checkObject @0x354c8   (hit sources + priority)
 *    - Cursor_getCursorCol* @0x35210/0x35240/0x35270/0x35278 (collision rect)
 *    - GameFrame_KeyProc @0x50ed8   (the input gate)
 *
 *  Key deltas vs RoP2 (do NOT reuse RoP2's numbers):
 *    - collision rect is (x-8, y-7, 18, 16)  (RoP2 was (x-9, y-8, 17, 16));
 *    - the cursor edge dir lives at cursor+0x20 (RoP2 +0x1e), the visible
 *      bit at +0x22 (RoP2 +0x20), the armed-OK latch at +0x23 (RoP2 +0x21),
 *      the step at +0x24 (RoP2 +0x22);
 *    - the edgeMap slot index is the NATIVE direction code 0..3 stored
 *      slot-direct at _eventManager+0x418 (RoP2 +0x36c);
 *    - the input gate is `_eventManager+0x41c` bit 0x80 (RoP2 +0x370);
 *    - the map view DP rect is {0,45,240,280} from Map_initVar @0x71600
 *      (RoP2 {0,50,240,300}), and the camera delta is computed once in
 *      Map_drawMap @0x752e8 as (showX-camX, showY-camY) with the s8 map
 *      shake fields at ms+0x6c/0x6d (RoP2 ms+0x22/0x23).
 *
 *  Coordinate spaces: hit testing compares WORLD vs WORLD. The camera and
 *  shake offset are applied only at draw time (Map_drawMap @0x752e8 feeds
 *  every Objects_drawObject walk site with (showX-camX)+shakeX+worldX), so
 *  `screenToWorldRoP3` uses the exact inverse of that transform.
 */

/* ------------------------------- constants ------------------------------ */

/* Map_initVar @0x71600: DPX=0 (`strh ip,[r3]` @0x71668), DPW=lcdW=240
 *  (`ldrh r4,[r1,#0x4c]; strh r4,[r3,#4]` @0x7166c), DPH=0x118=280
 *  (`mov ip,#0x118; strh ip,[r3,#6]` @0x71638), DPY=(lcdH-310)>>1 = 45 for
 *  the 400px screen (`subgt ip,ip,#0x134; subgt ip,ip,#2; lslgt ip,ip,#0xf;
 *  lsrgt r4,ip,#0x10; strh r4,[r3,#2]` @0x7164c-0x71664). */
export const ROP3_DP = Object.freeze({ x: 0, y: 45, w: 240, h: 280 });

/* Cursor_getCursorColX @0x35210 (`ldrh [r3,#0xa]; sub #8`), ColY @0x35240
 *  (`ldrh [r3,#0xc]; sub #7`), ColW @0x35270 (`mov r0,#0x12` = 18),
 *  ColH @0x35278 (`mov r0,#0x10` = 16). Overlap is INCLUSIVE on every side
 *  (Cursor_checkCollision @0x3507c), so the footprint spans 19x17 px. */
export const ROP3_CURSOR_COLLISION = Object.freeze({ dx: -8, dy: -7, w: 18, h: 16 });

/* Cursor_checkMapEdge @0x35c04: 15px inclusive bands (`cmp r2,#0xf` @0x35c30
 *  / `cmp r3,#0xf` @0x35c6c / `sub r3,r3,#0xf` @0x35cbc / @0x35d0c). */
export const ROP3_EDGE_BAND = 15;

/* Native direction codes (cond 15 @0x4b920 stores the slot DIRECTLY at
 *  _eventManager[0x418+slot]; Cursor_checkMapEdge reads 2,3,0,1). */
export const ROP3_DIR = Object.freeze({ UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 });

/* Cursor_checkMapEdge @0x35c04 read order: canMoveMap(2) @0x35c08,
 *  canMoveMap(3) @0x35c40, canMoveMap(0) @0x35c50, canMoveMap(1) @0x35c7c. */
export const ROP3_EDGE_PRIORITY = Object.freeze([2, 3, 0, 1]);

/* Cursor_checkObject miss sentinel: `mvn ip,#0x3e4; sub ip,ip,#2` = -999
 *  (@0x35598/0x359c0). */
export const ROP3_EVENT_NONE = -999;

/* Cursor_checkMapEdge "no edge held": cursor+0x20 = 0x64 (@0x35c90). */
export const ROP3_EDGE_NONE = 100;

/* Cursor_checkObject kind-3 "declared non-interactive" sentinel: `mov
 *  r3,#0xfc00; add r3,r3,#0x19` = 0xfc19 (@0x3582c). */
export const ROP3_EVENT_NON_INTERACTIVE = 0xfc19;

/* EventMgr_OnEventMsgOkKey @0x4beb8: `mov r0,#2` — the hotspot trigger. */
export const ROP3_TRIGGER_OK = 2;
/* EventMgr_onMsgMoveEdge @0x4be64: `mvn r0,#0` — the edge dispatch trigger. */
export const ROP3_TRIGGER_ENTRY = 255;

/* Cursor_getCursorType @0x35104 reads a SIGNED byte at (*_iIDCursor)+0x12;
 *  Cursor_setItemCursor @0x35a68 sets +0x12=1 only when an item is armed.
 *  This is the cursor ENUM and is NEVER the item id (the alias bug). */
export const ROP3_CURSOR_TYPE = Object.freeze({ NONE: 0, ITEM: 1, OTHER: 2 });

/* Cursor_initValue @0x37200 dead-band limits: minX=0x28 @0x37228,
 *  maxX=showW-0x28 @0x37240, minY=0x14 @0x3724c, maxY=showH-0x14 @0x37260. */
export const ROP3_CURSOR_LIMITS = Object.freeze({ minX: 40, minY: 20 });

/* Cursor_moveX @0x365d4 clamps x to [8, mapW-10] (`cmp r5,#8` / `movlt
 *  r5,#8` @0x3675c; `sub r3,r3,#0xa0000` @0x366cc); Cursor_moveY @0x36288
 *  clamps y to [7, mapH-9] (`cmp r4,#7` @0x36410; `sub r3,r3,#0x90000`
 *  @0x36380). RoP2 used [9,mapW-8] / [8,mapH-8]. */
export const ROP3_CURSOR_CLAMP = Object.freeze({ xLo: 8, xHi: -10, yLo: 7, yHi: -9 });

/* -------------------------- view / camera geometry ---------------------- */

/* Map_initVar @0x71600 X/Y derivation (Map_initVar is the camera-struct
 *  writer; Map_getDPX @0x723e4 / Map_getShowX @0x72354 reach the SAME object
 *  via GOT slot 0xa6ac4, Map_getMapW @0x72504 a different one via 0xa728c):
 *   X: DPW >= mapW -> showX=(DPW-mapW)>>1, showW=mapW, camX=0, scrollX=0;
 *      else showX=0, showW=DPW, camX=(mapW>>1)-(DPW>>1), scrollX=1.
 *   Y: mapH > DPH -> showY=DPY, showH=DPH, camY=(mapH>>1)-(DPH>>1), scrollY=1;
 *      else showY=DPY+((DPH-mapH)>>1), showH=mapH, camY=0, scrollY=0.
 *  maxCam = max(0, map-DP) (`rsb`/`bic asr#31` @0x71684/0x71694). */
/**
 * @param {any} mapW
 * @param {any} mapH
 * @param {any} dp
 */
export function rop3MapViewRect(mapW, mapH, dp = ROP3_DP) {
  if (!Number.isInteger(mapW) || !Number.isInteger(mapH) || mapW <= 0 || mapH <= 0) {
    throw new RangeError(`rop3 view rect: bad map size ${mapW}x${mapH}`);
  }
  const maxCamX = Math.max(0, mapW - dp.w);
  const maxCamY = Math.max(0, mapH - dp.h);
  let showX; let showW; let camX; let scrollX;
  if (dp.w >= mapW) {
    showX = (dp.w - mapW) >> 1; showW = mapW; camX = 0; scrollX = 0;
  } else {
    showX = 0; showW = dp.w; camX = (mapW >> 1) - (dp.w >> 1); scrollX = 1;
  }
  let showY; let showH; let camY; let scrollY;
  if (mapH > dp.h) {
    showY = dp.y; showH = dp.h; camY = (mapH >> 1) - (dp.h >> 1); scrollY = 1;
  } else {
    showY = dp.y + ((dp.h - mapH) >> 1); showH = mapH; camY = 0; scrollY = 0;
  }
  return Object.freeze({
    dp, mapW, mapH, showX, showY, showW, showH, camX, camY, maxCamX, maxCamY, scrollX, scrollY,
  });
}

/* Map_drawMap @0x752e8: r0=showX-camX (`rsb r0,r6,r0`), r1=showY-camY
 *  (`rsb r1,ip,r1`); the per-walk-site draw origin then adds the s8 map
 *  shake at ms+0x6c/0x6d (`ldrsb r2,[r4,#0x6c]; ldrsb r3,[r4,#0x6d]` at
 *  @0x75394 / @0x75488 / @0x75650). The hit test must use this SAME delta. */
/**
 * @param {any} view
 */
export function rop3MapCameraDelta(view) {
  return { dx: view.showX - view.camX, dy: view.showY - view.camY };
}

/* Cursor_moveCenter @0x361ec: x = camX + DPX + (showW>>1) (`add r6,r7,r6;
 *  add r6,r6,r0,asr#17`), y = camY + DPY + (showH>>1). Uses DPX/DPY, NOT
 *  showX/showY. */
/**
 * @param {any} view
 */
export function cursorStartPointRoP3(view) {
  return {
    x: view.camX + view.dp.x + (view.showW >> 1),
    y: view.camY + view.dp.y + (view.showH >> 1),
  };
}

/* --------------------------------- cursor -------------------------------- */

/**
 * @param {any} v
 */
const toSigned8 = (v) => (v > 127 ? v - 256 : v);

/* Cursor_initValue @0x37200. RoP3 cursor struct (all proven):
 *    +0x0a x (ldrh), +0x0c y (ldrh),
 *    +0x12 type (ldrsb, Cursor_getCursorType @0x35104),
 *    +0x13 mot (ldrb, Cursor_getCursorMot @0x350e0),
 *    +0x16 itemIdx (ldrsh, Cursor_getCursorItemIdx @0x35280),
 *    +0x18 itemSlot (ldrsh, Cursor_getCursorSlot @0x352a4),
 *    +0x1a savedMot, +0x1b savedType,
 *    +0x1e eventId (ldrsh; dispatched as ldrb @0x35da8),
 *    +0x20 edgeDir (ldrb, Cursor_getCurCanMoveEdge @0x3514c),
 *    +0x22 visible (strb from _eventManager[0x41c]&0x80 @0x372b8-0x372d0),
 *    +0x23 armed-OK latch (strb @0x372b4; Cursor_pressOkKey clears @0x35dc4),
 *    +0x24 step=5 (strb @0x372c8),
 *    +2..+9 limits {minX,maxX,minY,maxY}.
 *  `bannerStep` is `_eventManager+0x41c` (signed). */
/**
 * @param {any} view
 * @param {any} bannerStep
 */
export function cursorInitRoP3(view, bannerStep = -1) {
  const start = cursorStartPointRoP3(view);
  return {
    x: start.x,
    y: start.y,
    type: ROP3_CURSOR_TYPE.NONE,
    mot: 0,
    itemId: -1,       // +0x16 (`strh r2,[r3,#0x16]` r2=-1 @0x372d4)
    itemSlot: -1,     // +0x18
    savedMot: ROP3_EDGE_NONE,  // +0x1a = 0x64 @0x372a8
    savedType: ROP3_EDGE_NONE, // +0x1b = 0x64 @0x372a4
    eventId: ROP3_EVENT_NONE,  // +0x1e = -999 @0x3729c
    edgeDir: ROP3_EDGE_NONE,   // +0x20 = 0x64 @0x372a0
    visible: (bannerStep & 0x80) !== 0 ? 1 : 0, // +0x22 @0x372b8
    armed: 0,         // +0x23 @0x372b4
    step: 5,          // +0x24 @0x372c8
    limits: { minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20 },
  };
}

/** Cursor_getCursorCol* — the world-space collision rect.  @param {any} cursor*/
export function cursorCollisionRectRoP3(cursor) {
  return {
    x: cursor.x + ROP3_CURSOR_COLLISION.dx,
    y: cursor.y + ROP3_CURSOR_COLLISION.dy,
    w: ROP3_CURSOR_COLLISION.w,
    h: ROP3_CURSOR_COLLISION.h,
  };
}

/* Cursor_checkCollision @0x3507c — signed, ALL FOUR bounds INCLUSIVE,
 *  zero-size rejected:
 *    b.w!==0 && b.h!==0 && b.y+b.h>=a.y && b.y<=a.y+a.h
 *    && b.x+b.w>=a.x && a.x+a.w>=b.x
 *  A declared width W spans W+1 integer columns. This is the boundary rule:
 *  the collision rect's far edge is INCLUSIVE (the test proves it). */
/**
 * @param {any} a
 * @param {any} b
 */
export function rectsOverlapInclusiveRoP3(a, b) {
  if (b.w === 0 || b.h === 0) return false;
  if (b.y + b.h < a.y) return false;
  if (b.y > a.y + a.h) return false;
  if (b.x + b.w < a.x) return false;
  return a.x + a.w >= b.x;
}

/* EventMgr_canMoveMap @0x41bc0: dir<0 -> false; else s8(edgeMap[dir]) > 0
 *  (`ldrsb r0,[r0,r2]` with r2=0x418; `movle r0,#0`/`movgt r0,#1`
 *  @0x41be8-0x41bf4). 0 and 128..255 disable. edgeMap is SLOT-DIRECT. */
/**
 * @param {any} edgeMap
 * @param {any} dir
 */
export function edgeGateOpenRoP3(edgeMap, dir) {
  if (!Number.isInteger(dir) || dir < 0 || dir > 3) return false;
  const raw = edgeMap?.[dir];
  if (raw === undefined || raw === null) return false;
  return toSigned8(raw & 0xff) > 0;
}

/* Cursor_checkMapEdge @0x35c04 — GATE-FIRST per edge (the gate is tested
 *  BEFORE the band, @0x35c08/0x35c40/0x35c50/0x35c7c), priority
 *  LEFT(2)->RIGHT(3)->UP(0)->DOWN(1), first eligible wins.
 *  `lastDir` is the cursor y field value? No: `ldrsh r2,[r3,#0xa]` is x
 *  (@0x35c2c) and `ldrsh r7,[r3,#0xc]` is y (@0x35cac/0x35cfc).
 *  Returns the direction code 0..3, or 100 (no edge). */
/**
 * @param {any} cursor
 * @param {any} mapW
 * @param {any} mapH
 * @param {any} edgeMap
 */
export function checkMapEdgeRoP3(cursor, mapW, mapH, edgeMap) {
  for (const dir of ROP3_EDGE_PRIORITY) {
    if (!edgeGateOpenRoP3(edgeMap, dir)) continue;
    if (dir === ROP3_DIR.LEFT && cursor.x <= ROP3_EDGE_BAND) return dir;
    if (dir === ROP3_DIR.RIGHT && cursor.x >= mapW - ROP3_EDGE_BAND) return dir;
    if (dir === ROP3_DIR.UP && cursor.y <= ROP3_EDGE_BAND) return dir;
    if (dir === ROP3_DIR.DOWN && cursor.y >= mapH - ROP3_EDGE_BAND) return dir;
  }
  return ROP3_EDGE_NONE;
}

/* ------------------------------ validation ------------------------------- */

/**
 * @param {any} value
 * @param {any} label
 */
function requireInt(value, label) {
  if (!Number.isInteger(value)) {
    throw new RangeError(`rop3 world input: ${label} must be an integer, got ${String(value)}`);
  }
}

/**
 * @param {any} rec
 * @param {any} label
 */
function validateRect(rec, label) {
  requireInt(rec.x, `${label}.x`);
  requireInt(rec.y, `${label}.y`);
  requireInt(rec.w, `${label}.w`);
  requireInt(rec.h, `${label}.h`);
  if (rec.w < 0 || rec.h < 0) throw new RangeError(`rop3 world input: ${label} has negative size ${rec.w}x${rec.h}`);
}

/** Fail-closed record validation. A malformed record throws BEFORE the scan
 *  (so a caller can never observe a partial hit); the hit test is pure and
 *  never mutates its inputs. 
 * @param {any} world
 */
export function validateWorldRoP3(world = {}) {
  const doors = world.doors ?? [];
  const objects = world.objects ?? [];
  const zones = world.zones ?? [];
  if (!Array.isArray(doors) || !Array.isArray(objects) || !Array.isArray(zones)) {
    throw new TypeError('rop3 world input: doors/objects/zones must be arrays');
  }
  doors.forEach(/** @param {any} d @param {any} i */ (d, i) => {
    validateRect(d, `door[${i}]`);
    if (d.eventId !== undefined && d.eventId !== null) requireInt(d.eventId, `door[${i}].eventId`);
  });
  objects.forEach(/** @param {any} o @param {any} i */ (o, i) => {
    requireInt(o.x, `object[${i}].x`);
    requireInt(o.y, `object[${i}].y`);
    validateRect(o.rect ?? { x: 0, y: 0, w: 0, h: 0 }, `object[${i}].rect`);
    if (o.eventId !== undefined && o.eventId !== null) requireInt(o.eventId, `object[${i}].eventId`);
  });
  zones.forEach(/** @param {any} z @param {any} i */ (z, i) => {
    validateRect(z, `zone[${i}]`);
    if (z.eventId !== undefined && z.eventId !== null) requireInt(z.eventId, `zone[${i}].eventId`);
  });
  return world;
}

/* --------------------------------- hit test ------------------------------ */

/*
 * Objects_getEvtObjCol @0x83800 kind 3: the sprite record's collision box for
 * the LIVE action byte `[record+0x17]` (written by Objects_setMotion @0x836ec
 * kind 3, exposed as `session.spriteMotion(index)`). `collision` is the
 * parsed sprite record's per-action table (`rec.collision`, index = action).
 * A missing out-of-range action, the loader/destroyed sentinel colX 32767 or
 * a non-positive box returns the ZERO-SIZE rect — the fail-closed value that
 * can never pass `rectsOverlapInclusiveRoP3` (the native reads past the table
 * here; the port must not widen a hotspot to make a tap land). */
/**
 * @param {any} collision
 * @param {any} action
 */
export function spriteCollisionRectRoP3(collision, action = 0) {
  const box = Array.isArray(collision) ? collision[action] : null;
  if (!box) return { x: 0, y: 0, w: 0, h: 0 };
  const { colX, colY, colW, colH } = box;
  if (!Number.isInteger(colX) || !Number.isInteger(colY) || !Number.isInteger(colW) || !Number.isInteger(colH)) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }
  if (colX === 32767 || colW <= 0 || colH <= 0) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: colX, y: colY, w: colW, h: colH };
}

/*
 * Cursor_checkObject @0x354c8 — three-pass hotspot scan.
 *  - EDGE GATE FIRST @0x35528: `cursor[0x20] == 100` (no edge held) or the
 *    scan is skipped and the latch flag cleared (`strb r2,[r3]` @0x35544).
 *  - kind 2 = DOOR, count = map struct byte [7] (Map_getDoorObjCnt @0x72590),
 *    container `_cDoorObj` @0xbead4 stride 0x1c (10 records). Participate iff
 *    imageIndex(record+4)==-1 OR state(record+0xa)!=0 (@0x35668-0x3567c).
 *    On a hit the event id latches as an UNSIGNED BYTE (record+0x14,
 *    `ldrb r1,[r4,#0x14]` @0x35a20); a door with imageIndex==-1 && state!=0
 *    additionally switches to the foot cursor (@0x35a38-0x35a44).
 *  - kind 3 = SPRITE OBJECT, count = map[8] (Map_getNorObjCnt @0x7256c);
 *    enabled(record+0xa)!=0 required (@0x35790); the rect comes from
 *    Objects_getEvtObjCol @0x83800 kind 3 = the CURRENT action's sprite
 *    collision box translated by the record x/y (record+0x17 action). The
 *    event id latches as a HALFWORD (record+0x14, `ldrh r2,[r4,#0x14]`
 *    @0x35824); 0xfc19 (signed -999) clears the latch flag (@0x3582c-0x35840).
 *  - kind 4 = EVENT ZONE, count = map[9] (Map_getZoneObjCnt @0x725d8),
 *    container `_cEvtZone` @0xbebf0 stride 0x1c (22 records); enabled
 *    (record+0xa)!=0 required (@0x35914); event id latches as a HALFWORD
 *    (@0x359a0) and always latches.
 *  First hit wins; a miss latches -999 and clears the flag (@0x359b8).
 *  `rect` on an object is given in OBJECT-LOCAL coords and translated by
 *  (x, y) here; the host resolves it through src/render/rop3/sprite.js.
 */
/**
 * @param {any} cursor
 * @param {any} world
 */
export function hitTestRoP3(cursor, world = {}) {
  validateWorldRoP3(world);
  const { doors = [], objects = [], zones = [], edgeDir = ROP3_EDGE_NONE } = world;
  if (edgeDir !== ROP3_EDGE_NONE) {
    return { latched: false, eventId: ROP3_EVENT_NONE, kind: null, index: -1, footCursor: false };
  }
  const box = cursorCollisionRectRoP3(cursor);
  for (let i = 0; i < doors.length; i += 1) {
    const d = doors[i];
    const imageIndex = d.imageIndex ?? -1;
    const state = d.state ?? 0;
    if (!(imageIndex === -1 || state !== 0)) continue;
    if (rectsOverlapInclusiveRoP3(box, { x: d.x, y: d.y, w: d.w, h: d.h })) {
      return {
        latched: true,
        eventId: (d.eventId ?? 0) & 0xff, // ldrb @0x35a20
        kind: 'door',
        index: i,
        footCursor: imageIndex === -1 && state !== 0, // @0x35a38
      };
    }
  }
  for (let i = 0; i < objects.length; i += 1) {
    const o = objects[i];
    if (o.enabled === false) continue; // record+0xa == 0 skips @0x357a0
    const r = o.rect ?? { x: 0, y: 0, w: 0, h: 0 };
    const rect = { x: o.x + r.x, y: o.y + r.y, w: r.w, h: r.h };
    if (rectsOverlapInclusiveRoP3(box, rect)) {
      const id = o.eventId ?? ROP3_EVENT_NONE;
      if (id === ROP3_EVENT_NON_INTERACTIVE || id === ROP3_EVENT_NONE) {
        return { latched: false, eventId: ROP3_EVENT_NONE, kind: 'object', index: i, footCursor: false };
      }
      return { latched: true, eventId: id & 0xffff, kind: 'object', index: i, footCursor: false };
    }
  }
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i];
    if (z.enabled === false) continue; // record+0xa == 0 skips @0x35934
    if (rectsOverlapInclusiveRoP3(box, { x: z.x, y: z.y, w: z.w, h: z.h })) {
      return { latched: true, eventId: z.eventId & 0xffff, kind: 'zone', index: i, footCursor: false };
    }
  }
  return { latched: false, eventId: ROP3_EVENT_NONE, kind: null, index: -1, footCursor: false };
}

/* ------------------------------ screen <-> world ------------------------- */

/*
 * GameFrame_checkTouchPoint @0x4f808 world stage + Cursor_forTouchMoveY
 * @0x36520 / forTouchMoveX @0x3714c: LOGICAL (240x400) tap -> world point.
 * Y is tested FIRST against [showY, showY+showH] INCLUSIVE and a Y miss
 * ABORTS before X is looked at (`cmp r4,r0,asr#16; bge` / `add r3,r3,r0,asr#16;
 * cmp r4,r3; bgt`), then X against [showX, showX+showW]. Conversion:
 * worldY = ty - showY + camY, worldX = tx - showX + camX. Returns null for
 * an outside-the-map tap (inert consume). */
/**
 * @param {any} logicalX
 * @param {any} logicalY
 * @param {any} view
 */
export function screenToWorldRoP3(logicalX, logicalY, view) {
  if (logicalY < view.showY || logicalY > view.showY + view.showH) return null;
  if (logicalX < view.showX || logicalX > view.showX + view.showW) return null;
  return {
    x: logicalX - view.showX + view.camX,
    y: logicalY - view.showY + view.camY,
  };
}

/* The inverse of screenToWorldRoP3 under the same transform (the painter at
 *  Map_drawMap @0x752e8 and the hit test share it): screen = world - cam + show. */
/**
 * @param {any} worldX
 * @param {any} worldY
 * @param {any} view
 */
export function worldToScreenRoP3(worldX, worldY, view) {
  return {
    x: worldX - view.camX + view.showX,
    y: worldY - view.camY + view.showY,
  };
}

/* ------------------------------ cursor move ------------------------------ */

/* Cursor_moveX @0x365d4 / Cursor_moveY @0x36288: camera follow then the
 *  native clamp. Camera scrolls only when the post-move viewport-relative
 *  coordinate leaves the dead band and there is room; the cursor then clamps
 *  x∈[8,mapW-10] / y∈[7,mapH-9]. ALWAYS finishes checkMapEdge then
 *  checkObject (@0x36618/0x36620). Pure: returns new {cursor, camera}. */
/**
 * Camera follow for one axis (native dead-band scroll): scrolls only when
 * the post-move viewport-relative coordinate leaves the band and there is
 * room. @param {any} axis
 */
function scrollCameraAxisRoP3(axis) {
  if (!axis.enabled || axis.delta === 0) return axis.cam;
  const rel = axis.cursorPos + axis.delta - axis.cam;
  if (axis.delta > 0 && rel > axis.limitMax && axis.cam !== axis.maxCam) {
    return Math.min(axis.maxCam, axis.cam + axis.delta);
  }
  if (axis.delta < 0 && rel < axis.limitMin && axis.cam !== 0) {
    return Math.max(0, axis.cam + axis.delta);
  }
  return axis.cam;
}

/**
 * Native clamp for one moved coordinate. @param {any} axis
 */
function clampMovedCoordRoP3(axis) {
  if (axis.delta > 0) {
    const moved = axis.start + axis.delta;
    return moved >= axis.hiEdge ? axis.hiValue : moved;
  }
  if (axis.delta < 0) {
    const moved = axis.start + axis.delta;
    return moved < axis.loValue ? axis.loValue : moved;
  }
  return axis.start;
}

/** @param {any} cursor @param {any} view */
function cursorLimitsRoP3(cursor, view) {
  return cursor.limits ?? {
    minX: 40, maxX: view.showW - 40, minY: 20, maxY: view.showH - 20,
  };
}

/**
 * @param {any} cursor
 * @param {any} camera
 * @param {any} view
 * @param {any} targetX
 * @param {any} targetY
 * @param {any} world
 */
export function cursorMoveToRoP3(cursor, camera, view, targetX, targetY, world = {}) {
  const dx = targetX - cursor.x;
  const dy = targetY - cursor.y;
  const lim = cursorLimitsRoP3(cursor, view);
  const camX = scrollCameraAxisRoP3({
    enabled: view.scrollX, delta: dx, cursorPos: cursor.x, cam: camera.x,
    limitMin: lim.minX, limitMax: lim.maxX, maxCam: view.maxCamX,
  });
  const camY = scrollCameraAxisRoP3({
    enabled: view.scrollY, delta: dy, cursorPos: cursor.y, cam: camera.y,
    limitMin: lim.minY, limitMax: lim.maxY, maxCam: view.maxCamY,
  });
  const nx = clampMovedCoordRoP3({
    start: cursor.x, delta: dx, hiEdge: view.mapW - 9,
    hiValue: view.mapW + ROP3_CURSOR_CLAMP.xHi, loValue: ROP3_CURSOR_CLAMP.xLo,
  });
  const ny = clampMovedCoordRoP3({
    start: cursor.y, delta: dy, hiEdge: view.mapH - 8,
    hiValue: view.mapH + ROP3_CURSOR_CLAMP.yHi, loValue: ROP3_CURSOR_CLAMP.yLo,
  });
  return cursorRefreshRoP3({ ...cursor, x: nx, y: ny }, { ...camera, x: camX, y: camY }, view, world);
}

/** checkMapEdge -> checkObject, exactly the Cursor_moveX/Y tail order.  @param {any} cursor @param {any} camera @param {any} view @param {any} world*/
export function cursorRefreshRoP3(cursor, camera, view, world = {}) {
  const edgeDir = checkMapEdgeRoP3(cursor, view.mapW, view.mapH, world.edgeMap ?? []);
  const hover = hitTestRoP3(cursor, {
    doors: world.doors ?? [],
    objects: world.objects ?? [],
    zones: world.zones ?? [],
    edgeDir,
  });
  return {
    cursor: { ...cursor, edgeDir, eventId: hover.eventId },
    camera,
    edgeDir,
    hover,
  };
}

/* ---------------------------------- gate --------------------------------- */

/*
 * GameFrame_KeyProc @0x50ed8 acceptance gate, verbatim:
 *   accept  ⇔  key latched (_iKeyCode !== -9999; @0x50ef8 `cmp r2,r3` with
 *          r3 = -9999)
 *      AND  Map_getCameraState() === 0 (@0x50f00/0x50f04)
 *      AND  (_eventManager[0x41c] & 0x80) !== 0 (@0x50f14 `ldrb r3,[r3,#0x41c]`
 *          + `tst r3,#0x80` @0x50f18)
 *      AND  Cursor_getCursorMot() !== 1 (@0x50f24, mot is cursor+0x13)
 *   else   inert consume — NO hotspot, NO edge, NO menu key runs.
 * `bannerStep` is the VM's `game.titleBannerStep` (op62 sets it to 0, the
 * banner animation makes it negative). */
/**
 * @param {any} arg1
 */
export function worldInputEnabledRoP3({ bannerStep = -1, cameraState = 0, keyLatched = true, cursorMot = 0 } = {}) {
  if (!keyLatched) return false;
  if (cameraState !== 0) return false;
  if (((bannerStep | 0) & 0x80) === 0) return false;
  if (cursorMot === 1) return false;
  return true;
}

/* --------------------------------- item use ------------------------------ */

/* _useData @0xbcad0: +0 s16 useItemId, +2 s8 mode, +3 s8 useChar
 *  (conditions.md step 8). `useData` here is {itemId}; the cursor's own
 *  +0x12 type is the ENUM and must NEVER be aliased to the item id. */
/**
 * @param {any} cursor
 */
export function cursorUseItemId(cursor) {
  return cursor.itemId ?? -1;
}

/* Cursor_setItemCursor @0x35a68: writes itemId at +0x16; when the bag is
 *  non-empty (`Item_getCountAll` @0x69584 > 0) and itemId != -1, writes the
 *  slot at +0x18 and the type ENUM = 1 at +0x12; otherwise a type of 1 is
 *  downgraded to 0 (@0x35ac0-0x35aec). Returns a NEW cursor (no mutation). */
/**
 * @param {any} cursor
 * @param {any} itemId
 * @param {any} slot
 * @param {any} bagCount
 */
export function cursorSetItemRoP3(cursor, itemId, slot = -1, bagCount = 0) {
  const next = { ...cursor, itemId };
  if (bagCount > 0 && itemId !== -1) {
    next.itemSlot = slot;
    next.type = ROP3_CURSOR_TYPE.ITEM;
  } else {
    next.itemSlot = -1;
    if (cursor.type === ROP3_CURSOR_TYPE.ITEM) next.type = ROP3_CURSOR_TYPE.NONE;
  }
  return next;
}

/* Condition 12 @0x4b5b4 -> 0x4ba3c: TRUE iff Cursor_getCursorType()==1 AND
 *  the SIGNED halfword _useData+0 equals the operand item id. This is the
 *  native "this specific item is being used here" gate — the arm the
 *  cursorType==itemId alias would silently disable. */
/**
 * @param {any} cursor
 * @param {any} useData
 * @param {any} itemId
 */
export function useItemIdEqRoP3(cursor, useData, itemId) {
  const type = toSigned8((cursor?.type ?? 0) & 0xff);
  if (type !== ROP3_CURSOR_TYPE.ITEM) return false;
  return (itemId & 0xffff) === ((useData?.itemId ?? -1) & 0xffff);
}

/** The explicit item-use refusal. Natively the refusal is DATA-DRIVEN (the
 *  script's cond-12 gate simply fails), so the port surfaces it as a reason
 *  instead of dispatching the wrong-item use. With the cursorType alias bug
 *  the gate can never open (type is the item id, not 1) — this refuses to
 *  reproduce that: the ENUM is checked first and the armed id second. 
 * @param {any} arg1
 */
export function itemUseRefusalRoP3({ cursor, useData, requiredItemId }) {
  const type = toSigned8((cursor?.type ?? 0) & 0xff);
  if (type !== ROP3_CURSOR_TYPE.ITEM) return { refused: true, reason: 'no-item-cursor' };
  if (requiredItemId !== undefined && requiredItemId !== null
    && (requiredItemId & 0xffff) !== ((useData?.itemId ?? -1) & 0xffff)) {
    return { refused: true, reason: 'wrong-item', heldItemId: useData?.itemId ?? -1, requiredItemId };
  }
  return { refused: false, reason: null, itemId: useData?.itemId ?? -1 };
}

/* ------------------------------- tap verdict ----------------------------- */

/*
 * The full idle-world tap verdict — the pure decision GameFrame_Process +
 * Cursor_forTouchMoveY/X + Cursor_checkObject + Cursor_doingOkKey @0x35d5c
 * make for one tap. The HOST owns state application and dispatch:
 *   { type: 'consume-gated', reason }   banner/camera/mot/key -> inert
 *   { type: 'consume-outside-map' }     tap outside the show rect
 *   { type: 'move', cursor, camera, ... }
 *   { type: 'edge', dir, edge, eventId, trigger: 255 }   edge WINS (@0x35d5c
 *                                        checks getCurCanMoveEdge BEFORE the
 *                                        latched id; the two never both dispatch)
 *   { type: 'hotspot', trigger: 2, eventId, ... }        Cursor_doingOkKey
 *                                        -> EventMgr_OnEventMsgOkKey @0x4beb8
 * The native confirm animation is presentation-only; dispatch synchronously.
 * `edge` is the SHARED VM verb argument (`moveEdge=edge` reads edgeMap[edge-1]):
 * the native direction code dir is stored slot-direct, so the host calls
 * `session.moveEdge(dir + 1)`. */
/**
 * @param {any} arg1
 */
export function resolveWorldTapRoP3({
  g, logicalX, logicalY, cursor, camera, view, world, cameraState = 0,
}) {
  const bannerStep = g?.titleBannerStep ?? -1;
  if (!worldInputEnabledRoP3({ bannerStep, cameraState, keyLatched: true, cursorMot: cursor?.mot ?? 0 })) {
    return {
      type: 'consume-gated',
      reason: ((bannerStep | 0) & 0x80) === 0 ? 'banner' : cameraState !== 0 ? 'camera' : 'cursor-motion',
    };
  }
  const target = screenToWorldRoP3(logicalX, logicalY, view);
  if (target === null) return { type: 'consume-outside-map' };
  const moved = cursorMoveToRoP3(cursor, camera, view, target.x, target.y, world);
  if (moved.edgeDir !== ROP3_EDGE_NONE) {
    const dir = moved.edgeDir;
    const raw = world.edgeMap?.[dir];
    return {
      ...moved,
      type: 'edge',
      dir,
      edge: dir + 1, // shared VM verb arg (edgeEventFor reads edgeMap[edge-1])
      eventId: Number.isInteger(raw) ? raw & 0xff : -1,
      trigger: ROP3_TRIGGER_ENTRY,
    };
  }
  if (moved.hover.latched) {
    return {
      ...moved,
      type: 'hotspot',
      kind: moved.hover.kind,
      trigger: ROP3_TRIGGER_OK,
      eventId: moved.hover.eventId & 0xff, // Cursor_doingOkKey `ldrb` @0x35da8
    };
  }
  return { ...moved, type: 'move' };
}

/* ----------------------------- session adapter --------------------------- */

/**
 * @param {any} what
 */
const missing = (what) => { throw new Error(`rop3 world input MISSING: ${what}`); };

/* cameraState = Map_getCameraState @0x7254c == 0 counterpart (the scripted
 *  camera owns movement while active). */
/**
 * @param {any} session
 */
export function rop3CameraState(session) {
  if (!session) return 0;
  return (session.wait === 'camera' || session.cameraEffOn === true || session.cameraPhase !== null) ? 1 : 0;
}

/**
 * THE APP-WIRING SEAM. Given a logical (240x400) point and the live RoP3
 * session, resolve the world hit and the verb to dispatch. Returns the same
 * verdict shape as resolveWorldTapRoP3 plus `verb`:
 *   { type:'hotspot', verb:{name:'dispatchEvent', args:[2,eventId]}, ... }
 *   { type:'edge',    verb:{name:'moveEdge', args:[dir+1]}, ... }
 *   { type:'move'|'consume-gated'|'consume-outside-map', verb:null, reason }
 * Where a hit resolves to something the VM does not expose, this THROWS a
 * greppable `rop3 world input MISSING: …` naming it — never invents an API.
 *
 * Required: `view` (derive with rop3MapViewRect(mapW,mapH) from the pack
 * imageDimensions) and `objects` (the kind-3 sprite-object hit list; pass []
 * only when the room is proven to have none). `session.game.doors/zones` and
 * `session.game.edgeMap` are read directly. */
/**
 * Validate the session/game pair and the EventMgr busy gate. Returns the
 * game state, or a consume-gated verdict while any wait owns the frame
 * (the tap never reaches the world resolver — an inert consume). The busy
 * gate precedes every view/list check, exactly as the native key path.
 * @param {any} session
 * @returns {{ g: any } | { verdict: any }}
 */
function requireRoP3WorldSession(session) {
  if (!session || typeof session !== 'object') missing('session (RoP3GameSession)');
  const g = session.game;
  if (!g || typeof g !== 'object') missing('session.game (the VM run state)');
  if (session.wait !== null && session.wait !== undefined) {
    return { verdict: { type: 'consume-gated', reason: 'busy', verb: null } };
  }
  return { g };
}

/**
 * Validate the view and hit lists, then assemble world/camera/cursor.
 * @param {any} args the resolveRoP3WorldInput argument bag
 * @param {any} g the session game state
 */
function requireRoP3WorldParts(args, g) {
  const { session, view, objects, camera, cursor } = args;
  if (!view || !Number.isInteger(view.mapW) || !Number.isInteger(view.mapH)) {
    missing('map view (call rop3MapViewRect(mapW,mapH) from the pack imageDimensions)');
  }
  if (g.doors === undefined || g.zones === undefined) missing('game.doors / game.zones (Cursor_checkObject kind 2/4 lists)');
  const objectList = objects ?? g.objects;
  if (objectList === undefined) {
    missing('kind-3 sprite-object hit list (Cursor_checkObject kind 3 via Objects_getEvtObjCol @0x83800 — pass `objects` from src/render/rop3/sprite.js)');
  }
  const world = {
    doors: g.doors ?? [],
    objects: objectList ?? [],
    zones: g.zones ?? [],
    edgeMap: g.edgeMap ?? [],
  };
  const cam = camera ?? session.cameraRoP3 ?? { x: view.camX, y: view.camY };
  const cur = cursor ?? session.cursorRoP3 ?? cursorInitRoP3(view, g.titleBannerStep ?? -1);
  return { world, cam, cur };
}

/**
 * Attach the dispatch verb for an edge/hotspot verdict (throwing MISSING
 * when the VM does not expose the verb). @param {any} session @param {any} verdict
 */
function attachRoP3WorldVerb(session, verdict) {
  if (verdict.type === 'edge') {
    if (typeof session.moveEdge !== 'function') {
      missing('session.moveEdge (EventMgr_onMsgMoveEdge @0x4be64 dispatch verb, trigger 255)');
    }
    return { ...verdict, verb: { name: 'moveEdge', args: [verdict.edge] } };
  }
  if (verdict.type === 'hotspot') {
    if (typeof session.dispatchEvent !== 'function') {
      missing('session.dispatchEvent (EventMgr_OnEventMsgOkKey @0x4beb8 dispatch verb, trigger 2)');
    }
    return { ...verdict, verb: { name: 'dispatchEvent', args: [verdict.trigger, verdict.eventId] } };
  }
  return { ...verdict, verb: null };
}

/** @param {any} args the resolveRoP3WorldInput argument bag */
export function resolveRoP3WorldInput(args = {}) {
  const { session, logicalX, logicalY, view, cameraState } = args;
  const required = requireRoP3WorldSession(session);
  if ('verdict' in required) return required.verdict;
  const g = required.g;
  // EventMgr busy byte (_eventManager[0x34] in EventMgr_checkEvent @0x4bc80):
  // while ANY wait owns the frame the native key path never reaches the world
  // resolver — the tap is an inert consume, never a dispatch or a cursor move.
  // This is the pack-2 `session.wait !== null` gate in the native shape and
  // covers the screen-effect / delay parks (tickMovie @0x49d7c BUSY).
  const parts = requireRoP3WorldParts(args, g);
  const verdict = resolveWorldTapRoP3({
    g, logicalX, logicalY, cursor: parts.cur, camera: parts.cam, view, world: parts.world,
    cameraState: cameraState ?? rop3CameraState(session),
  });
  return attachRoP3WorldVerb(session, verdict);
}