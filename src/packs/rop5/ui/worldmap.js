/**
 * RoP5 (Gray City) the WORLD MAP form — form 35 `GameWorldMapForm` (P5-G06).
 *
 * Chain (guest THUMB): op77 `SetWorldMap` @0x110fd7 ->
 * `cGameInGameEvent.SetWorldMap` @0x13f4e0 (param +0xf0, StopSkip) ->
 * `SetWorldMapParam` @0x179fac copies the SET_14 row (stride 0x34: cursor
 * u16@0, five locations s16@2+2i, five (mapNo, second) pairs u32@0xc/0x10+8i)
 * -> `LoadState` @0x150da2 opens form 35 (`blobs/gameui.png/1_34.bin`) ->
 * a location tap resolves through `__GetLocationMapNo` @0x17aec0 ->
 * `SetLoadMapForWorldMap(mapNo, second)` @0x150e58 -> `RunEventScript`
 * @0x150ea4. `second == -1` (every staged row) arms the defOffset from the
 * map record band, never a caller number (`render/field.js`
 * `rop5WorldMapRows` / `rop5ArmDefOffset`). Form 35 has NO cancel control:
 * the selection is mandatory, so a `-1` cancel row is never synthesized.
 *
 * The world map is the 1600x1600 SET_423 canvas. Pins use SET_15
 * (row = entry.loc: x s16@+4, y s16@+8); the camera `{camX, camY}` is
 * clamped to `[0, max(0, 1600 - viewW)] x [0, max(0, 1600 - viewH)]`,
 * initially centred on the active `cursor` pin, and moved by pointer drag
 * (>= 6 px threshold), the Form 35 edge arrows (regs 6..17), or the mouse
 * wheel (`rop5WorldMapWheel`). Hitboxes project directly as
 * `(pin.x - camX, pin.y - camY)`.
 *
 * The view model is pure data for the router (`worldmap` vmScreen): the
 * host (play loop) supplies the SET_14 entries with per-entry `unlocked`
 * resolved from local GameSwitch/save state (current map, current chapter,
 * cleared chapters). Activation emits DATA effects only: an unlocked
 * location release-inside queues the `resolveWorldMap` vm-verb (the boot
 * drain arms the band + loads the map), a locked one refuses by name, and
 * an edge arrow pans the camera.
 *
 * @module ui/rop5/worldmap
 */
import { rop5UiError } from '../core/errors.js';

// GameWorldMapForm's scroll bounds exclude the padded tile edges.
export const ROP5_WORLDMAP_CONTENT = Object.freeze({ width: 1485, height: 1515 });

/**
 * SetWorldMapParam can request an automatic move from the current pin to
 * a destination. This path runs on Draw, independently of UI Process.
 * __ProcState_MoveToGoalLocation (0x17a804) keeps the fractional remainder
 * of each axis and uses distance travelled to ramp the speed.
 */
export function createRoP5MapGlide(start, end) {
  const dx = end.camX - start.camX;
  const dy = end.camY - start.camY;
  const distance = Math.hypot(dx, dy);
  let speed = 1;
  let travelled = 0;
  return () => {
    travelled += speed;
    if (travelled >= distance) return { camX: end.camX, camY: end.camY, arrived: true };
    const ratio = travelled / distance;
    if (ratio < 0.2) speed += 0.5;
    else if (ratio >= 0.9) speed = Math.max(1, speed - 1);
    return {
      camX: start.camX + Math.trunc(dx * ratio),
      camY: start.camY + Math.trunc(dy * ratio),
      arrived: false,
    };
  };
}

/** Form 35 id (`cBaseFormWorldMap::ID` @0x2b60a8). */
export const ROP5_FORM_WORLDMAP = 35;

/** SET_423 world-map canvas size (1600x1600). */
export const ROP5_WORLDMAP_WORLD_W = 1600;
export const ROP5_WORLDMAP_WORLD_H = 1600;

/** Pointer travel (Euclidean px) that distinguishes a drag pan from a pin tap. */
export const ROP5_WORLDMAP_DRAG_THRESHOLD_PX = 6;

/** Edge-arrow / wheel pan step in SET_423 world pixels. */
export const ROP5_WORLDMAP_PAN_STEP = 120;

/** Projected pin hitbox size (top-left anchored at the pin's screen point). */
export const ROP5_WORLDMAP_PIN_SIZE = Object.freeze({ w: 128, h: 44 });

/** Pin image (`IMG 465`) atlas cell size; used for the 2× centred hit rect. */
export const ROP5_WORLDMAP_PIN_IMG_SIZE = 60;
/** Exit zoom sequence (`SET_423` 100 -> 180, +9/f) and black fade (+10/f). */
export const ROP5_WORLDMAP_EXIT = Object.freeze({ zoomMax: 180, zoomStep: 9, fadeMax: 100, fadeStep: 10 });
/** SET_15 +0x0c photo-card sprite set per location row. */
export const ROP5_WORLDMAP_SET15_PIN_SETS = Object.freeze([
  424, 425, 426, 427, 428, 429, 430, 431, 432, 433, 434,
  435, 436, 437, 438, 439, 440, 441, 424, 424, 424, 442,
]);

/** SET_15 location pin coordinates (row = entry.loc). Used only when the
 *  host does not pass tables/pins; mirrors the shipped xlsx values. */
export const ROP5_WORLDMAP_SET15_PINS = Object.freeze([
  Object.freeze({ x: 104, y: 631, iconType: 0, dir: 3 }), Object.freeze({ x: 1150, y: 339, iconType: 1, dir: 3 }),
  Object.freeze({ x: 1087, y: 246, iconType: 0, dir: 3 }), Object.freeze({ x: 676, y: 268, iconType: 2, dir: 3 }),
  Object.freeze({ x: 1100, y: 357, iconType: 0, dir: 2 }), Object.freeze({ x: 607, y: 309, iconType: 1, dir: 2 }),
  Object.freeze({ x: 1043, y: 622, iconType: 1, dir: 3 }), Object.freeze({ x: 693, y: 1186, iconType: 1, dir: 2 }),
  Object.freeze({ x: 1000, y: 502, iconType: 0, dir: 3 }), Object.freeze({ x: 917, y: 1323, iconType: 1, dir: 2 }),
  Object.freeze({ x: 1131, y: 289, iconType: 1, dir: 3 }), Object.freeze({ x: 784, y: 593, iconType: 0, dir: 1 }),
  Object.freeze({ x: 212, y: 565, iconType: 2, dir: 2 }), Object.freeze({ x: 557, y: 425, iconType: 3, dir: 2 }),
  Object.freeze({ x: 816, y: 404, iconType: 1, dir: 3 }), Object.freeze({ x: 173, y: 1421, iconType: 2, dir: 0 }),
  Object.freeze({ x: 594, y: 363, iconType: 3, dir: 3 }), Object.freeze({ x: 1382, y: 1411, iconType: 0, dir: 2 }),
  Object.freeze({ x: 134, y: 1026, iconType: 0, dir: 3 }), Object.freeze({ x: 162, y: 290, iconType: 2, dir: 3 }),
  Object.freeze({ x: 1394, y: 924, iconType: 0, dir: 3 }), Object.freeze({ x: 1, y: 9, iconType: 4, dir: 3 }),
]);

const ARROW_DEFS = Object.freeze([
  Object.freeze({
    dir: 'up', panel: 'pnlArrowUp', reg: 6, regs: Object.freeze([6, 7, 8]),
    dx: 0, dy: -1, w: 61, h: 33,
  }),
  Object.freeze({
    dir: 'down', panel: 'pnlArrowDown', reg: 9, regs: Object.freeze([9, 10, 11]),
    dx: 0, dy: 1, w: 61, h: 33,
  }),
  Object.freeze({
    dir: 'left', panel: 'pnlArrowLeft', reg: 12, regs: Object.freeze([12, 13, 14]),
    dx: -1, dy: 0, w: 33, h: 61,
  }),
  Object.freeze({
    dir: 'right', panel: 'pnlArrowRight', reg: 15, regs: Object.freeze([15, 16, 17]),
    dx: 1, dy: 0, w: 33, h: 61,
  }),
]);

const DIR_VECTORS = Object.freeze({
  up: Object.freeze({ dx: 0, dy: -1 }),
  down: Object.freeze({ dx: 0, dy: 1 }),
  left: Object.freeze({ dx: -1, dy: 0 }),
  right: Object.freeze({ dx: 1, dy: 0 }),
});

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

function firstPositive(values, fallback) {
  for (const value of values) {
    if (Number.isFinite(value) && value > 0) return value;
  }
  return fallback;
}

function firstFinite(values, fallback) {
  for (const value of values) {
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function boundsOf(source) {
  const viewW = firstPositive([
    source?.viewW, source?.surfW, source?.width, source?.surface?.width, source?.view?.viewW,
  ], 960);
  const viewH = firstPositive([
    source?.viewH, source?.surfH, source?.height, source?.surface?.height, source?.view?.viewH,
  ], 640);
  const worldW = firstPositive([source?.worldW, source?.mapW, source?.mapWidth], ROP5_WORLDMAP_WORLD_W);
  const worldH = firstPositive([source?.worldH, source?.mapH, source?.mapHeight], ROP5_WORLDMAP_WORLD_H);
  return { viewW, viewH, worldW, worldH };
}

function clampCamera(camX, camY, bounds) {
  const maxX = Math.max(0, bounds.worldW - Math.max(0, bounds.viewW));
  const maxY = Math.max(0, bounds.worldH - Math.max(0, bounds.viewH));
  const x = Number.isFinite(camX) ? camX : 0;
  const y = Number.isFinite(camY) ? camY : 0;
  // Preserve fractional drift (the opening glide/drift carries
  // half-pixel steps); integer cameras pass through unchanged.
  return {
    camX: Math.max(0, Math.min(maxX, x)),
    camY: Math.max(0, Math.min(maxY, y)),
  };
}

function viewBounds(view, opts = null) {
  if (opts && typeof opts === 'object') {
    return boundsOf({
      viewW: firstPositive([opts.viewW, opts.surfW, opts.width, opts.surface?.width], null),
      viewH: firstPositive([opts.viewH, opts.surfH, opts.height, opts.surface?.height], null),
      worldW: firstPositive([opts.worldW, opts.mapW], view?.worldW ?? ROP5_WORLDMAP_WORLD_W),
      worldH: firstPositive([opts.worldH, opts.mapH], view?.worldH ?? ROP5_WORLDMAP_WORLD_H),
      view,
    });
  }
  return boundsOf({ view });
}

function readSet15Pins(sheet) {
  const pins = new Map();
  if (!sheet || !sheet.rows || !Number.isInteger(sheet.stride) || sheet.stride < 10) return pins;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  for (let r = 0; r < sheet.count; r += 1) {
    const o = r * sheet.stride;
    if (o + 10 > dv.byteLength) break;
    const pin = { x: dv.getInt16(o + 4, true), y: dv.getInt16(o + 8, true) };
    if (sheet.stride >= 0x12 && o + 0x12 <= dv.byteLength) pin.dir = dv.getInt16(o + 0x10, true);
    if (sheet.stride >= 0x13 && o + 0x13 <= dv.byteLength) pin.iconType = dv.getInt8(o + 0x12);
    if (sheet.stride >= 14 && o + 14 <= dv.byteLength) pin.pinSpriteSet = dv.getInt16(o + 0x0c, true);
    pins.set(r, pin);
  }
  return pins;
}

function pinMeta(row) {
  if (!row || typeof row !== 'object') return {};
  const out = {};
  const iconType = Number.isInteger(row.iconType) ? row.iconType : row.type;
  if (Number.isInteger(iconType)) out.iconType = iconType;
  const dir = Number.isInteger(row.nameDir) ? row.nameDir : row.dir;
  if (Number.isInteger(dir)) out.dir = dir;
  if (Number.isInteger(row.pinSpriteSet)) out.pinSpriteSet = row.pinSpriteSet;
  return out;
}

function asPin(row) {
  if (Array.isArray(row)) {
    return { x: row[0], y: row[1] };
  }
  if (!row || typeof row !== 'object') return null;
  const x = firstFinite([row.x, row.pinX, row.pin?.x, row.coords?.x], null);
  const y = firstFinite([row.y, row.pinY, row.pin?.y, row.coords?.y], null);
  if (x === null || y === null) return null;
  return { x, y, ...pinMeta(row) };
}

function addPin(pins, key, row) {
  if (key === undefined || key === null) return;
  const pin = asPin(row);
  if (!pin) return;
  pins.set(key, pin);
}

function readPinSource(pins, source) {
  if (!source) return;
  if (Array.isArray(source)) {
    source.forEach((row, i) => addPin(pins, Number.isInteger(row?.loc) ? row.loc : i, row));
    return;
  }
  if (source instanceof Map) {
    for (const [key, row] of source.entries()) addPin(pins, key, row);
    return;
  }
  if (typeof source === 'object') {
    if (source.rows && Number.isInteger(source.stride)) {
      for (const [key, row] of readSet15Pins(source).entries()) addPin(pins, key, row);
      return;
    }
    for (const [key, row] of Object.entries(source)) {
      const numeric = Number(key);
      addPin(pins, Number.isInteger(numeric) ? numeric : key, row);
    }
  }
}

function buildPinIndex(model) {
  const pins = new Map();
  readPinSource(pins, model.pins);
  readPinSource(pins, model.pinCoords);
  readPinSource(pins, model.set15);
  readPinSource(pins, model.tables?.sheets?.SET_15);
  return pins;
}

function lookupPin(pinIndex, loc, mapNo, index) {
  for (const key of [loc, mapNo, index, String(loc), String(mapNo)]) {
    if (pinIndex.has(key)) return pinIndex.get(key);
  }
  return null;
}

function rawEntryPin(raw) {
  const x = firstFinite([raw?.x, raw?.pinX, raw?.pin?.x, raw?.coords?.x], null);
  const y = firstFinite([raw?.y, raw?.pinY, raw?.pin?.y, raw?.coords?.y], null);
  if (x === null || y === null) return null;
  return { x, y };
}

function resolveEntryPin(raw, loc, mapNo, index, pinIndex) {
  const direct = rawEntryPin(raw);
  const indexed = lookupPin(pinIndex, loc, mapNo, index);
  const fallback = (Number.isInteger(loc) && loc >= 0 && loc < ROP5_WORLDMAP_SET15_PINS.length)
    ? ROP5_WORLDMAP_SET15_PINS[loc]
    : { x: 104 + ((index * 211) % 1300), y: 246 + ((index * 137) % 1000) };
  return {
    ...fallback,
    ...(indexed ?? {}),
    ...(direct ?? {}),
    ...pinMeta(raw),
  };
}

function entryMeta(raw, pin, fallbackIdx) {
  const rawMeta = pinMeta(raw);
  const iconType = Number.isInteger(rawMeta.iconType) ? rawMeta.iconType
    : (Number.isInteger(pin.iconType) ? pin.iconType : 0);
  const dir = Number.isInteger(rawMeta.dir) ? rawMeta.dir
    : (Number.isInteger(pin.dir) ? pin.dir : 3);
  const pinSpriteSet = Number.isInteger(raw?.pinSpriteSet) ? raw.pinSpriteSet
    : (Number.isInteger(pin.pinSpriteSet) ? pin.pinSpriteSet
      : (ROP5_WORLDMAP_SET15_PIN_SETS[fallbackIdx] ?? 424 + (fallbackIdx % 22)));
  return { iconType, nameDir: dir, pinSpriteSet };
}

function entryOf(raw, index, pinIndex) {
  const loc = Number.isInteger(raw?.loc) ? raw.loc : -1;
  const mapNo = Number.isInteger(raw?.mapNo) ? raw.mapNo : -1;
  const second = Number.isInteger(raw?.second) ? raw.second : -1;
  const pin = resolveEntryPin(raw, loc, mapNo, index, pinIndex);
  const meta = entryMeta(raw, pin, index);
  return Object.freeze({
    index,
    loc,
    mapNo,
    second,
    unlocked: raw?.unlocked === true && mapNo >= 0,
    label: typeof raw?.label === 'string' && raw.label ? raw.label : `location-${index}`,
    district: typeof raw?.district === 'string' ? raw.district : '',
    x: pin.x,
    y: pin.y,
    iconType: meta.iconType,
    dir: meta.nameDir,
    nameDir: meta.nameDir,
    pinSpriteSet: meta.pinSpriteSet,
    current: raw?.current === true || raw?.isCurrent === true,
    goal: raw?.goal === true || raw?.isGoal === true,
  });
}

function activeCursorPin(entries, cursor) {
  // The SET_14 cursor field (`SetWorldMapParam @0x179fac`) indexes the five
  // location slots: the camera centres on entries[cursor]'s pin even when
  // that slot is a mapNo -1 padding tail (its loc pin is still authored).
  const byIndex = Number.isInteger(cursor) ? entries[cursor] : undefined;
  if (byIndex && Number.isFinite(byIndex.x) && Number.isFinite(byIndex.y)) return byIndex;
  const real = entries.filter((e) => e.mapNo >= 0 && Number.isFinite(e.x) && Number.isFinite(e.y));
  return real.find((e) => e.loc === cursor)
    ?? real.find((e) => e.index === cursor)
    ?? real[0]
    ?? entries.find((e) => Number.isFinite(e.x) && Number.isFinite(e.y))
    ?? null;
}

function centerCameraOnPin(pin, bounds) {
  if (!pin) return clampCamera(0, 0, bounds);
  const camX = pin.x - Math.floor(bounds.viewW / 2);
  const camY = pin.y - Math.floor(bounds.viewH / 2);
  return clampCamera(camX, camY, bounds);
}

function modelViewport(model) {
  const viewW = firstPositive([model.viewW, model.surfW, model.surface?.width, model.width], null);
  const viewH = firstPositive([model.viewH, model.surfH, model.surface?.height, model.height], null);
  return { viewW: viewW ?? 960, viewH: viewH ?? 640, explicit: viewW !== null || viewH !== null };
}

function syncViewport(view, surfW, surfH) {
  if (!Number.isFinite(surfW) || surfW <= 0 || !Number.isFinite(surfH) || surfH <= 0) return;
  if (view.viewW !== surfW || view.viewH !== surfH) {
    const mayRecenter = view.userPanned !== true && view.explicitViewport !== true;
    view.viewW = surfW;
    view.viewH = surfH;
    if (mayRecenter) {
      const pin = activeCursorPin(view.entries, view.cursor);
      const centered = centerCameraOnPin(pin, boundsOf({ view }));
      view.camX = centered.camX;
      view.camY = centered.camY;
    }
  }
  const clamped = clampCamera(view.camX, view.camY, boundsOf({ view }));
  view.camX = clamped.camX;
  view.camY = clamped.camY;
}

/**
 * Build the world-map view from the host model
 * `{map, cursor, entries:[{loc, mapNo, second, unlocked, label?}], pins?}`.
 * Padding entries (`mapNo < 0`, the engine's -1 tail) stay in the model but
 * never become touch rows and never unlock. Camera starts centred on the
 * active cursor pin's SET_15 coordinate.
 */
export function createRoP5WorldMapView(model = {}) {
  const source = model && typeof model === 'object' ? model : {};
  const pinIndex = buildPinIndex(source);
  const entries = (Array.isArray(source.entries) ? source.entries : [])
    .map((e, i) => entryOf(e, i, pinIndex));
  const cursor = Number.isInteger(source.cursor) ? source.cursor : 0;
  const vp = modelViewport(source);
  const bounds = boundsOf({ viewW: vp.viewW, viewH: vp.viewH });
  const pin = activeCursorPin(entries, cursor);
  const cam = centerCameraOnPin(pin, bounds);
  const liveStaging = source.liveStaging === true || source.twoTap === true;
  return {
    map: Number.isInteger(source.map) ? source.map : -1,
    cursor,
    entries,
    selected: -1,
    closed: false,
    camX: cam.camX,
    camY: cam.camY,
    viewW: vp.viewW,
    viewH: vp.viewH,
    worldW: bounds.worldW,
    worldH: bounds.worldH,
    explicitViewport: vp.explicit,
    userPanned: false,
    drag: null,
    liveStaging,
    twoTap: liveStaging,
    state: 0,
    zoomPct: 100,
    zoom: 100,
    fadePct: 0,
    fade: 0,
    fadeAlpha: 0,
    panTarget: null,
    exitAnim: null,
  };
}

function scaledArrowRect(def, surfW, surfH) {
  const w = Math.max(1, Math.min(surfW, def.w));
  const h = Math.max(1, Math.min(surfH, def.h));
  if (def.dir === 'up') {
    return { x: Math.max(0, Math.floor((surfW + 1 - w) / 2)), y: 0, w, h };
  }
  if (def.dir === 'down') {
    const y = Math.max(0, surfH - 75 - h);
    return { x: Math.max(0, Math.floor((surfW + 1 - w) / 2)), y, w, h };
  }
  const y = Math.max(0, Math.trunc(surfH / 2) - 76);
  const x = def.dir === 'left' ? 0 : Math.max(0, surfW - w);
  return { x, y, w, h };
}

function arrowRows(surfW, surfH) {
  return ARROW_DEFS.map((def) => Object.freeze({
    kind: 'arrow',
    role: 'pan',
    panel: def.panel,
    reg: def.reg,
    regs: def.regs,
    dir: def.dir,
    direction: def.dir,
    dx: def.dx,
    dy: def.dy,
    rect: Object.freeze(scaledArrowRect(def, surfW, surfH)),
  }));
}

function locationRow(entry, camX, camY) {
  const screenX = Math.round(entry.x - camX);
  const screenY = Math.round(entry.y - camY);
  const half = ROP5_WORLDMAP_PIN_IMG_SIZE;
  return Object.freeze({
    kind: 'location',
    panel: `loc${entry.index}`,
    reg: entry.index,
    entry: entry.index,
    mapNo: entry.mapNo,
    second: entry.second,
    unlocked: entry.unlocked,
    label: entry.label,
    district: entry.district ?? '',
    loc: entry.loc,
    pinX: entry.x,
    pinY: entry.y,
    screenX,
    screenY,
    iconType: Number.isInteger(entry.iconType) ? entry.iconType : 0,
    dir: Number.isInteger(entry.nameDir) ? entry.nameDir : (Number.isInteger(entry.dir) ? entry.dir : 3),
    nameDir: Number.isInteger(entry.nameDir) ? entry.nameDir : (Number.isInteger(entry.dir) ? entry.dir : 3),
    pinSpriteSet: Number.isInteger(entry.pinSpriteSet) ? entry.pinSpriteSet : 424 + (entry.index % 22),
    current: entry.current === true,
    goal: entry.goal === true,
    rect: Object.freeze({
      x: screenX - half,
      y: screenY - half,
      w: half * 2,
      h: half * 2,
    }),
  });
}

/** Location pin rows projected from `(pin.x - camX, pin.y - camY)` plus
 *  the four Form 35 edge-arrow rows (regs 6..17). No CancelBtn row exists:
 *  form 35 is a mandatory destination selection. */
export function rop5WorldMapRows(view, surfW, surfH) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (!view || view.closed) return Object.freeze([]);
  syncViewport(view, surfW, surfH);
  const camX = view.camX;
  const camY = view.camY;
  const rows = [];
  for (const entry of view.entries) {
    if (entry.mapNo < 0) continue;
    rows.push(locationRow(entry, camX, camY));
  }
  rows.push(...arrowRows(surfW, surfH));
  return Object.freeze(rows);
}

/** Top-most row at a surface point (later/higher reg wins, matching the
 *  router's ChildHitTest z rule). */
export function rop5WorldMapHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || (row.reg ?? -1) > (best.reg ?? -1)) best = row;
  }
  return best;
}

function panView(view, dx, dy, opts = null) {
  const bounds = viewBounds(view, opts);
  const current = clampCamera(view.camX, view.camY, bounds);
  const next = clampCamera(current.camX + dx, current.camY + dy, bounds);
  const moved = next.camX !== current.camX || next.camY !== current.camY;
  view.viewW = bounds.viewW;
  view.viewH = bounds.viewH;
  view.camX = next.camX;
  view.camY = next.camY;
  if (moved) view.userPanned = true;
  return { view, camX: next.camX, camY: next.camY, moved };
}

function panByDelta(view, dx, dy, opts = {}) {
  if (!Number.isFinite(dx)) dx = 0;
  if (!Number.isFinite(dy)) dy = 0;
  return panView(view, dx, dy, opts);
}

/** Pan the camera by a world-pixel delta, clamped to the SET_423 canvas. */
export function rop5WorldMapPan(view, dx, dy, opts = {}) {
  if (!view || typeof view !== 'object') fail('worldmap-shape', 'view required');
  panByDelta(view, dx, dy, opts);
  return view;
}

/** Form 35 edge-arrow pan: `up/down/left/right` moves by one pan step. */
export function rop5WorldMapPanDir(view, dir, opts = {}) {
  if (!view || typeof view !== 'object') fail('worldmap-shape', 'view required');
  const vec = DIR_VECTORS[dir];
  if (!vec) return { view, camX: view.camX, camY: view.camY, moved: false };
  return panView(view, vec.dx * ROP5_WORLDMAP_PAN_STEP, vec.dy * ROP5_WORLDMAP_PAN_STEP, opts);
}

/** Pure pointer-drag step: moves the camera by `-delta` only after the
 *  pointer has travelled >= ROP5_WORLDMAP_DRAG_THRESHOLD_PX from the press
 *  point. Below the threshold `moved` stays false (a pin tap). */
export function rop5WorldMapDragStep(drag, x, y, bounds = {}) {
  if (!drag || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const dx = x - drag.x;
  const dy = y - drag.y;
  const moved = drag.moved === true
    || Math.hypot(dx, dy) >= ROP5_WORLDMAP_DRAG_THRESHOLD_PX;
  const b = boundsOf(bounds);
  const next = moved
    ? clampCamera(drag.camX - dx, drag.camY - dy, b)
    : { camX: Math.round(drag.camX ?? 0), camY: Math.round(drag.camY ?? 0) };
  return Object.freeze({
    drag: Object.freeze({ ...drag, moved }),
    camX: next.camX,
    camY: next.camY,
    moved,
  });
}

/** Begin a pointer drag on the map surface. */
export function rop5WorldMapDragBegin(view, x, y, opts = {}) {
  if (!view || typeof view !== 'object') fail('worldmap-shape', 'view required');
  if (!Number.isFinite(x) || !Number.isFinite(y)) fail('surface', 'x/y required');
  const bounds = viewBounds(view, opts);
  const cam = clampCamera(view.camX, view.camY, bounds);
  view.viewW = bounds.viewW;
  view.viewH = bounds.viewH;
  view.camX = cam.camX;
  view.camY = cam.camY;
  const drag = Object.freeze({ x, y, camX: cam.camX, camY: cam.camY, moved: false });
  view.drag = drag;
  return drag;
}

/** Pointer move during a drag: updates the camera once past the threshold. */
export function rop5WorldMapDragMove(view, x, y, opts = {}) {
  if (!view || typeof view !== 'object' || !view.drag) return null;
  const bounds = viewBounds(view, opts);
  const step = rop5WorldMapDragStep(view.drag, x, y, bounds);
  if (!step) return null;
  view.drag = step.drag;
  view.viewW = bounds.viewW;
  view.viewH = bounds.viewH;
  if (step.moved) {
    view.camX = step.camX;
    view.camY = step.camY;
    view.userPanned = true;
  }
  return step;
}

function dragTapHit(view, x, y, opts) {
  const bounds = viewBounds(view, opts);
  const rows = rop5WorldMapRows(view, bounds.viewW, bounds.viewH);
  return rop5WorldMapHit(rows, x, y);
}

/** Pointer release: a moved drag swallows the tap; otherwise the hit row
 *  (pin or edge arrow) activates at the release point. */
export function rop5WorldMapDragEnd(view, x, y, opts = {}) {
  if (!view || typeof view !== 'object' || !view.drag) return null;
  const step = rop5WorldMapDragMove(view, x, y, opts);
  view.drag = null;
  if (step?.moved) {
    return {
      view,
      moved: true,
      dragged: true,
      row: null,
      fx: [{ type: 'note', kind: 'worldmap-drag', camX: view.camX, camY: view.camY }],
    };
  }
  const row = dragTapHit(view, x, y, opts);
  if (!row) {
    return {
      view,
      moved: false,
      dragged: false,
      row: null,
      fx: [{ type: 'note', kind: 'worldmap-tap-miss' }],
    };
  }
  const activated = rop5WorldMapActivate(view, row, { x, y });
  return { ...activated, moved: false, dragged: false, row };
}

/** Generic pointer phase bridge (`down`/`move`/`up` or `press`/`moved`/`release`). */
export function rop5WorldMapPointer(view, rec, opts = {}) {
  if (!rec || typeof rec !== 'object') fail('worldmap-shape', 'pointer record required');
  const phase = String(rec.phase ?? '');
  if (phase === 'down' || phase === 'press') {
    return { view, drag: rop5WorldMapDragBegin(view, rec.x, rec.y, opts), moved: false };
  }
  if (phase === 'move' || phase === 'moved') {
    return rop5WorldMapDragMove(view, rec.x, rec.y, opts) ?? { view, moved: false };
  }
  if (phase === 'up' || phase === 'release' || phase === 'cancelled') {
    return rop5WorldMapDragEnd(view, rec.x, rec.y, opts) ?? { view, moved: false, fx: [] };
  }
  return { view, moved: false, fx: [{ type: 'note', kind: 'worldmap-pointer-ignored' }] };
}

/** Mouse-wheel scroll on the map surface: `deltaY > 0` pans down,
 *  `deltaX > 0` pans right; returns whether the camera moved. Supports
 *  `(view, deltaY)` or `(view, {deltaX, deltaY})`. */
export function rop5WorldMapWheel(view, deltaY, opts = {}, alt = null) {
  if (!view || typeof view !== 'object') fail('worldmap-shape', 'view required');
  if (view.closed) return false;
  let dx = 0;
  let dy = 0;
  let options = opts && typeof opts === 'object' ? opts : {};
  if (deltaY && typeof deltaY === 'object') {
    options = deltaY;
    dx = Number(deltaY.deltaX ?? 0) || 0;
    dy = Number(deltaY.deltaY ?? 0) || 0;
  } else {
    dy = Number(deltaY) || 0;
    if (typeof opts === 'number') {
      if (typeof alt === 'number') options = { viewW: opts, viewH: alt };
      else dx = opts;
    } else if (opts && typeof opts === 'object') {
      dx = Number(opts.deltaX ?? 0) || 0;
    }
  }
  if (dx === 0 && dy === 0) return false;
  return panByDelta(view, dx, dy, options).moved;
}

export const rop5WorldMapPointerDown = rop5WorldMapDragBegin;
export const rop5WorldMapPointerMove = rop5WorldMapDragMove;
export const rop5WorldMapPointerUp = rop5WorldMapDragEnd;

/**
 * Release-inside activation (touch type 3 @0x1a067e): an unlocked location
 * closes the form and queues `resolveWorldMap(mapNo, second)` for the boot
 * drain; a locked location refuses by name and the form stays up; an edge
 * arrow pans the camera. Form 35 has no cancel button — a cancel-shaped row
 * is refused (never `-1`, which would strand the VM park).
 */
function worldMapLiveMode(view, opts = {}) {
  return opts.liveStaging === true || opts.twoTap === true
    || view?.liveStaging === true || view?.twoTap === true;
}

function worldMapSelectPending(view, entry) {
  const bounds = boundsOf({ view });
  const pin = { x: entry.x, y: entry.y };
  view.selected = entry.index;
  view.selectedLoc = entry.loc;
  view.panTarget = centerCameraOnPin(pin, bounds);
  view.state = 3;
  return {
    view,
    pending: true,
    selected: entry.index,
    fx: [{ type: 'note', kind: 'worldmap-select-pending', entry: entry.index, state: 3 }],
  };
}

function worldMapConfirmEntry(view, entry) {
  view.state = 4;
  view.closed = false;
  view.selected = entry.index;
  view.zoomPct = 100;
  view.zoom = 100;
  view.fadePct = 0;
  view.fade = 0;
  view.fadeAlpha = 0;
  view.panTarget = null;
  view.exitAnim = { active: true, zoomPct: 100, fadePct: 0, zoom: 100, fade: 0 };
  return {
    view,
    fx: [
      {
        type: 'note', kind: 'worldmap-select',
        via: '__GetLocationMapNo @0x17aec0 -> SetLoadMapForWorldMap(mapNo, second) @0x150e58',
      },
      { type: 'close' },
      { type: 'vm-verb', verb: 'resolveWorldMap', args: Object.freeze([entry.mapNo, entry.second]) },
    ],
  };
}

function worldMapArrowActivate(view, row, opts) {
  // Live staging: edge-arrow taps answer nothing (the guest pans
  // by drag/wheel; its tick-45/55 right-arrow taps are inert while
  // the opening glide/drift runs). Offline direct activates keep
  // the pan step.
  const live = worldMapLiveMode(view, opts) || Number.isFinite(view.openTick);
  if (live) return { view, fx: [{ type: 'note', kind: 'worldmap-arrow-inert-live' }] };
  const vec = DIR_VECTORS[row.dir] ?? { dx: row.dx ?? 0, dy: row.dy ?? 0 };
  const result = panView(view, vec.dx * ROP5_WORLDMAP_PAN_STEP, vec.dy * ROP5_WORLDMAP_PAN_STEP);
  return {
    view: result.view,
    fx: [{
      type: 'note',
      kind: 'worldmap-pan',
      dir: row.dir ?? null,
      camX: result.camX,
      camY: result.camY,
    }],
  };
}

export function rop5WorldMapActivate(view, row, opts = {}) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('worldmap-shape', 'view + row required');
  }
  if (view.closed) return { view, fx: [{ type: 'note', kind: 'worldmap-already-closed' }] };
  if (row.kind === 'arrow' || row.kind === 'pan') return worldMapArrowActivate(view, row, opts);
  if (row.kind === 'cancel' || row.panel === 'CancelBtn') {
    return {
      view,
      fx: [{
        type: 'refusal',
        reason: 'rop5-worldmap-no-cancel (Form 35 has no CancelBtn; SetLoadMapForWorldMap @0x150e58 requires a destination)',
      }],
    };
  }
  if (row.kind !== 'location') {
    return { view, fx: [{ type: 'refusal', reason: `rop5-worldmap-unknown-row:${row.panel ?? '?'}` }] };
  }
  const entry = view.entries[row.entry];
  if (!entry || entry.unlocked !== true) {
    return {
      view,
      fx: [{
        type: 'refusal',
        reason: `rop5-worldmap-location-locked:loc${row.entry} (map ${entry?.mapNo ?? -1} is not unlocked by local GameSwitch state)`,
      }],
    };
  }
  if (worldMapLiveMode(view, opts)) {
    const alreadySelected = view.selected === entry.index || view.selectedLoc === entry.loc;
    if (!alreadySelected) return worldMapSelectPending(view, entry);
    return worldMapConfirmEntry(view, entry);
  }
  return {
    view: Object.freeze({ ...view, closed: true, selected: entry.index }),
    fx: [
      {
        type: 'note', kind: 'worldmap-select',
        via: '__GetLocationMapNo @0x17aec0 -> SetLoadMapForWorldMap(mapNo, second) @0x150e58',
      },
      { type: 'close' },
      { type: 'vm-verb', verb: 'resolveWorldMap', args: Object.freeze([entry.mapNo, entry.second]) },
    ],
  };
}

function worldMapStepPan(view) {
  if (!view.panTarget) {
    view.state = 4;
    return;
  }
  const dx = view.panTarget.camX - view.camX;
  const dy = view.panTarget.camY - view.camY;
  const step = Math.max(1, Math.round(ROP5_WORLDMAP_PAN_STEP / 4));
  view.camX += Math.max(-step, Math.min(step, dx));
  view.camY += Math.max(-step, Math.min(step, dy));
  if (Math.abs(dx) <= step && Math.abs(dy) <= step) {
    view.camX = view.panTarget.camX;
    view.camY = view.panTarget.camY;
    view.panTarget = null;
    view.state = 4;
  }
}

function worldMapStepExit(view) {
  const z = Number.isFinite(view.zoomPct) ? view.zoomPct : (Number.isFinite(view.zoom) ? view.zoom : 100);
  const f = Number.isFinite(view.fadePct) ? view.fadePct : (Number.isFinite(view.fade) ? view.fade : 0);
  view.zoomPct = Math.min(ROP5_WORLDMAP_EXIT.zoomMax, z + ROP5_WORLDMAP_EXIT.zoomStep);
  view.fadePct = Math.min(ROP5_WORLDMAP_EXIT.fadeMax, f + ROP5_WORLDMAP_EXIT.fadeStep);
  view.zoom = view.zoomPct;
  view.fade = view.fadePct;
  view.fadeAlpha = view.fadePct;
  if (view.exitAnim && typeof view.exitAnim === 'object') {
    view.exitAnim.zoomPct = view.zoomPct;
    view.exitAnim.fadePct = view.fadePct;
    view.exitAnim.zoom = view.zoom;
    view.exitAnim.fade = view.fade;
  }
  if (view.zoomPct >= ROP5_WORLDMAP_EXIT.zoomMax && view.fadePct >= ROP5_WORLDMAP_EXIT.fadeMax) {
    view.state = 6;
    view.closed = true;
    if (view.exitAnim && typeof view.exitAnim === 'object') view.exitAnim.active = false;
  } else {
    view.state = view.state < 4 ? 4 : 5;
  }
}

/**
 * Opening camera glide (live staging): the guest camera starts at
 * (0,0) and pans to the opening endpoint (119,245) over the first
 * 45 ticks, then SETTLES — it never idle-drifts. A single real
 * destination settles centred on its pin (the initial reachable
 * camera, clamped to the canvas); otherwise the camera holds the
 * clamped native endpoint. Once the player has panned (drag,
 * wheel, or arrow) the opening is over: ticks only re-clamp the
 * player's camera and never move it again. Drawn positions round
 * the fractional glide camera, matching the guest's settled frames.
 */
export const ROP5_WORLDMAP_OPEN_CAM = Object.freeze({ x: 119, y: 245, ticks: 45 });

function worldMapSettledCamera(view, bounds) {
  const real = (Array.isArray(view.entries) ? view.entries : [])
    .filter((e) => e && e.mapNo >= 0 && Number.isFinite(e.x) && Number.isFinite(e.y));
  if (real.length === 1) return centerCameraOnPin(real[0], bounds);
  return clampCamera(ROP5_WORLDMAP_OPEN_CAM.x, ROP5_WORLDMAP_OPEN_CAM.y, bounds);
}

function worldMapStepOpening(view) {
  if (view.closed) return;
  const t = (Number.isFinite(view.openTick) ? view.openTick : 0) + 1;
  view.openTick = t;
  const bounds = viewBounds(view);
  if (view.userPanned === true) {
    const clamped = clampCamera(view.camX, view.camY, bounds);
    view.camX = clamped.camX;
    view.camY = clamped.camY;
    return;
  }
  const { x, y, ticks } = ROP5_WORLDMAP_OPEN_CAM;
  if (t <= 10) {
    view.camX = 0;
    view.camY = 0;
  } else if (t <= ticks) {
    const frac = (t - 10) / (ticks - 10);
    view.camX = x * frac;
    view.camY = y * frac;
  } else {
    const settled = worldMapSettledCamera(view, bounds);
    view.camX = settled.camX;
    view.camY = settled.camY;
  }
}

/** Advance the live staging state machine (State 3 pan, State 4/5 zoom+fade, State 6 close). */
export function rop5WorldMapTick(view, opts = {}) {
  if (!view || typeof view !== 'object') return view;
  if (!worldMapLiveMode(view, opts)) return view;
  if (view.state === 3) worldMapStepPan(view);
  else if (view.state === 4 || view.state === 5) worldMapStepExit(view);
  else worldMapStepOpening(view);
  return view;
}
