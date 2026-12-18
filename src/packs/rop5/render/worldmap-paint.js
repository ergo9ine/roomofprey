/** RoP5 native WorldMap (Form 35, `1_34.bin`) art painter.
 *
 * The world map is the panned 1600x1600 SET_423 canvas: the map backdrop is
 * translated by `(-camX, -camY)`, and every SET_15/SET_424..445 pin sprite is
 * projected at `(pin.x - camX, pin.y - camY)` with its Slot 1 location label.
 * Form 35 SET_422 chrome paints the bottom rail (action 0 of the 0..2 rail
 * family) and shows each directional pan arrow (SET_422:3..14 groups) only
 * when the camera can still move that way. The hovered/selected location
 * info text is painted in Slot 0 inside the SET_422 info panel. Synthetic
 * cards, header pills, and Cancel buttons are never painted: Form 35 has no
 * cancel control. Missing sprite sets silent-skip through `paintRoP5Scene`.
 *
 * @module render/rop5/worldmap-paint
 */
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
} from './typography.js';
import {
  ROP5_WORLDMAP_SET15_PINS,
  ROP5_WORLDMAP_SET15_PIN_SETS,
  ROP5_WORLDMAP_PIN_IMG_SIZE,
  ROP5_WORLDMAP_OPEN_CAM,
} from '../ui/worldmap.js';
import { describeCflBlit, paintCflBlit } from '../../../platform/primitives/cfl-draw.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';

function spriteEntry(set, data, role) {
  return Object.freeze({ set, data, role });
}

/** Native Form 35 (`1_34.bin`) rest art: bottom rail + four arrows. */
export const ROP5_FORM35_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'pnlWorldMapBG', 'pnlLocationInfoTextArea', 'pnlLocationImageArea', 'pnlHighestLayer',
    'pnlArrowUp', 'pnlArrowDown', 'pnlArrowLeft', 'pnlArrowRight',
  ]),
  sprites: Object.freeze([
    spriteEntry(422, 0, 'form-rail'),
    spriteEntry(422, 3, 'form-arrow'),
    spriteEntry(422, 6, 'form-arrow'),
    spriteEntry(422, 9, 'form-arrow'),
    spriteEntry(422, 12, 'form-arrow'),
  ]),
  hideSets: Object.freeze([]),
});

const PIN_SET_FIRST = 424;
const PIN_SET_LAST = 445;
const PIN_SET_COUNT = PIN_SET_LAST - PIN_SET_FIRST + 1;
const PIN_CARD_RECT = Object.freeze({ x: 0, y: 0, w: 530, h: 187 });
const PIN_IMG_SET = 465;
const PIN_IMG_COUNT = 10;
const WORLD_W = 1600;
const WORLD_H = 1600;
const VIGNETTE_SPECS = Object.freeze([
  Object.freeze({ data: 23, x: 0, y: 0 }),
  Object.freeze({ data: 24, x: 560, y: 0 }),
  Object.freeze({ data: 25, x: 0, y: 400 }),
  Object.freeze({ data: 26, x: 560, y: 400 }),
]);

const PIN_SETS = Object.freeze(
  Array.from({ length: PIN_SET_COUNT }, (_, i) => PIN_SET_FIRST + i),
);

/** Sprite sets static preloading must warm for the WorldMap page. */
export const ROP5_WORLDMAP_REQUIRED_SETS = Object.freeze([423, ...PIN_SETS, 422]);

/** Sets warmed on every live paint (map, native pins, chrome). */
const WORLDMAP_REQUEST_SETS = ROP5_WORLDMAP_REQUIRED_SETS;

const ARROW_SPECS = Object.freeze([
  Object.freeze({ dir: 'up', data: 3, panel: 'pnlArrowUp' }),
  Object.freeze({ dir: 'down', data: 6, panel: 'pnlArrowDown' }),
  Object.freeze({ dir: 'left', data: 9, panel: 'pnlArrowLeft' }),
  Object.freeze({ dir: 'right', data: 12, panel: 'pnlArrowRight' }),
]);

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function firstFinite(values, fallback) {
  for (const value of values) {
    if (Number.isFinite(value)) return value;
  }
  return fallback;
}

function firstText(values) {
  for (const value of values) {
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return '';
}

/** Live-surface size for one paint call. */
function worldMapViewSize(frame, plan) {
  const viewW = positiveSize(
    plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW,
    960,
  );
  const viewH = positiveSize(
    plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH,
    640,
  );
  return { viewW, viewH };
}

function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![value.x, value.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x: value.x, y: value.y, w, h };
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  try {
    return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets) || 0;
  } catch {
    /* expected: a missing sprite set paints nothing (native silent skip) */
    return 0;
  }
}

/** Opaque black base so nothing under Form 35 ever bleeds through
 *  (native `FillFullAlphaRect(0,0,0,255)` under the map). */
function paintWorldMapBase(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = '#000000';
  ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  return 1;
}

function worldMapCamera(frame, view) {
  const vmView = frame?.vmView ?? frame?.view ?? null;
  const camX = firstFinite([vmView?.camX, frame?.camX], 0);
  const camY = firstFinite([vmView?.camY, frame?.camY], 0);
  const worldW = positiveSize(vmView?.worldW ?? frame?.worldW, WORLD_W);
  const worldH = positiveSize(vmView?.worldH ?? frame?.worldH, WORLD_H);
  const maxX = firstFinite(
    [vmView?.maxX, frame?.maxX],
    Math.max(0, worldW - view.viewW),
  );
  const maxY = firstFinite(
    [vmView?.maxY, frame?.maxY],
    Math.max(0, worldH - view.viewH),
  );
  return { camX, camY, maxX: Math.max(0, maxX), maxY: Math.max(0, maxY) };
}

function mapTickOf(frame, plan) {
  const raw = firstFinite([
    frame?.tick, frame?.animTick, frame?.mapTick, frame?.vmView?.tick,
    plan?.tick, plan?.animTick,
  ], 0);
  return Math.max(0, Math.trunc(raw));
}

function mapExitState(frame, plan) {
  const vmView = frame?.vmView ?? frame?.view ?? null;
  const zoomPct = firstFinite([
    vmView?.zoomPct, vmView?.zoom, frame?.zoomPct, frame?.zoom,
    frame?.view?.zoomPct, plan?.zoomPct, plan?.zoom,
  ], 100);
  const fadePct = firstFinite([
    vmView?.fadePct, vmView?.fade, frame?.fadePct, frame?.fade, frame?.fadeAlpha,
    plan?.fadePct, plan?.fade,
  ], 0);
  return {
    zoomPct: Math.max(100, Math.min(180, zoomPct)),
    fadePct: Math.max(0, Math.min(100, fadePct)),
  };
}

function loopCutFor(assets, setNo, dataIdx, tick, fallbackCount) {
  const t = Math.max(0, Math.trunc(Number(tick) || 0));
  if (t <= 0) return 0;
  const parsed = assets?.spriteSet?.(setNo);
  const data = parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx];
  const cuts = data?.cuts;
  const hasMulti = Array.isArray(cuts) && cuts.length > 1;
  const count = hasMulti
    ? Math.min(cuts.length, Number.isInteger(data.cutCount) && data.cutCount > 0 ? data.cutCount : cuts.length)
    : fallbackCount;
  if (!(count > 1)) return 0;
  if (!hasMulti) return t % count;
  const list = cuts.slice(0, count);
  let cycle = 0;
  for (const cut of list) cycle += (Number(cut?.duration) || 0) + 1;
  if (cycle <= 0) return t % count;
  let anim = freshRoP5Anim(dataIdx);
  const input = { cuts: list, cutCount: count };
  let steps = t % cycle;
  while (steps > 0) {
    anim = describeRoP5NextCut(input, anim).state;
    steps -= 1;
  }
  return anim.cutIdx;
}

function projectedPin(loc, exitState, view) {
  const z = exitState.zoomPct === 100 ? 1 : exitState.zoomPct / 100;
  const cx = view.viewW / 2;
  const cy = view.viewH / 2;
  return {
    ...loc,
    screenX: Math.round(cx + (loc.screenX - cx) * z),
    screenY: Math.round(cy + (loc.screenY - cy) * z),
  };
}

/** Entry-state gate shared by the backdrop and the location layer:
 *  during Form 35 entry only the SET_422 vignette corners + arrows show. */
function worldMapEntryState(frame) {
  return frame?.mapEntry === true || frame?.entry === true || frame?.mapEnter === true
    || frame?.state === 1 || frame?.vmView?.state === 1 || frame?.view?.state === 1;
}

/** Draws before the SET_423:0 backdrop counter starts (the entry leg).
 *  The native backdrop sprite counter advances once per Form 35 draw
 *  after entry: the static probe's 15 warmup draws leave the sampled
 *  frame on cut 0, while the event lane's settle draws walk the counter
 *  to cut 21 by tick 45 (90 duration-0 cuts, frames panning the decor
 *  tiles). Keyed on the live vmView identity; frames without one keep
 *  the settled cut-0 rest paint. */
const WORLDMAP_ENTRY_DRAWS = 15;
const backdropDrawCounts = new WeakMap();

function nextWorldMapDraws(vmView) {
  if (!vmView || (typeof vmView !== 'object' && typeof vmView !== 'function')) return 0;
  const next = (backdropDrawCounts.get(vmView) ?? 0) + 1;
  backdropDrawCounts.set(vmView, next);
  return next;
}

/** Entry-leg gate: an explicit entry state always enters; a ticked live
 *  view (`openTick`) settles on its tick count, while unticked views keep
 *  the draw-counter leg. `draws` still drives backdrop/arrow cut indices. */
function worldMapEntryLeg(frame, draws) {
  if (worldMapEntryState(frame)) return true;
  const vmView = frame?.vmView ?? frame?.view ?? null;
  if (Number.isFinite(vmView?.openTick)) return vmView.openTick <= WORLDMAP_ENTRY_DRAWS;
  return draws > 0 && draws <= WORLDMAP_ENTRY_DRAWS;
}

/** SET_423 world-map backdrop drawn under the panned camera offset. The
 *  rest map (data 0) counter advances per draw after the entry leg (see
 *  `WORLDMAP_ENTRY_DRAWS`); during the entry state the backdrop element
 *  is not drawn at all (only the SET_422 vignette corners + arrows). */
function paintWorldMapBackdrop(ctx2d, view, cam, assets, { frame, plan, draws = 0 } = {}) {
  if (worldMapEntryLeg(frame, draws)) return 0;
  const cutIdx = draws > 0
    ? loopCutFor(assets, 423, 0, draws - WORLDMAP_ENTRY_DRAWS - 1, 90)
    : 0;
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'worldmap-map',
    x: 0,
    y: 0,
    sprite: {
      setNo: 423,
      dataIdx: 0,
      cutIdx,
    },
  };
  const canTransform = typeof ctx2d?.save === 'function'
    && typeof ctx2d?.translate === 'function'
    && typeof ctx2d?.restore === 'function';
  if (!canTransform) {
    return paintOps(ctx2d, [{ ...op, x: -cam.camX, y: -cam.camY }], view, assets);
  }
  const exitState = mapExitState(frame, plan);
  const zoom = exitState.zoomPct === 100 ? 1 : exitState.zoomPct / 100;
  ctx2d.save();
  try {
    ctx2d.translate(-cam.camX, -cam.camY);
    if (zoom !== 1 && typeof ctx2d.scale === 'function') {
      const cx = view.viewW / 2;
      const cy = view.viewH / 2;
      ctx2d.translate(cx, cy);
      ctx2d.scale(zoom, zoom);
      ctx2d.translate(-cx, -cy);
    }
    return paintOps(ctx2d, [op], view, assets);
  } finally {
    ctx2d.restore();
  }
}

function pinSourceOf(frame, vmView) {
  for (const source of [vmView?.pins, frame?.pins, frame?.pinCoords, frame?.set15]) {
    if (source && typeof source === 'object') return source;
  }
  return null;
}

function pinAt(source, key) {
  if (!source || key === undefined || key === null) return null;
  if (Array.isArray(source)) {
    return Number.isInteger(key) ? (source[key] ?? null) : null;
  }
  if (source instanceof Map) return source.get(key) ?? null;
  const hit = source[key];
  return hit && typeof hit === 'object' ? hit : null;
}

function pinSetFor(item, pin, loc, index) {
  const candidates = [
    item?.pinSpriteSet,
    item?.spriteSet,
    item?.pin?.pinSpriteSet,
    pin?.pinSpriteSet,
  ];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= PIN_SET_FIRST && value <= PIN_SET_LAST) {
      return value;
    }
    if (Number.isInteger(value) && value > 0) return value;
  }
  const raw = Number.isInteger(loc) && loc >= 0 ? loc : index;
  const idx = Number.isInteger(raw) ? raw : 0;
  if (Number.isInteger(idx) && idx >= 0 && idx < ROP5_WORLDMAP_SET15_PIN_SETS.length) {
    return ROP5_WORLDMAP_SET15_PIN_SETS[idx];
  }
  const offset = Math.max(0, Math.min(PIN_SET_COUNT - 1, idx));
  return PIN_SET_FIRST + offset;
}

function locationRecord(fields) {
  return {
    index: fields.index,
    entry: Number.isInteger(fields.entry) ? fields.entry : fields.index,
    loc: fields.loc,
    mapNo: fields.mapNo,
    unlocked: fields.unlocked,
    label: fields.label,
    district: fields.district,
    screenX: fields.screenX,
    screenY: fields.screenY,
    pinSpriteSet: fields.pinSpriteSet,
    iconType: fields.iconType,
    nameDir: fields.nameDir,
    dir: fields.nameDir,
    panel: fields.panel,
    pressed: fields.pressed === true,
    active: fields.active === true,
    selected: fields.selected === true,
    hovered: fields.hovered === true,
    current: fields.current === true,
    goal: fields.goal === true,
  };
}

function entryLocation(entry, fallbackIndex, pinSource, cam) {
  const index = Number.isInteger(entry.index) ? entry.index : fallbackIndex;
  const loc = Number.isInteger(entry.loc) ? entry.loc : index;
  const pin = pinAt(pinSource, loc) ?? pinAt(pinSource, index) ?? entry.pin ?? null;
  const set15 = ROP5_WORLDMAP_SET15_PINS[loc] ?? ROP5_WORLDMAP_SET15_PINS[index] ?? null;
  const x = firstFinite([entry.x, entry.pinX, pin?.x, set15?.x], 0);
  const y = firstFinite([entry.y, entry.pinY, pin?.y, set15?.y], 0);
  const iconType = firstFinite([entry.iconType, pin?.iconType, set15?.iconType], 0);
  const nameDir = firstFinite([entry.nameDir, entry.dir, pin?.nameDir, pin?.dir, set15?.dir], 3);
  return locationRecord({
    index,
    entry: index,
    loc,
    mapNo: entry.mapNo,
    unlocked: entry.unlocked !== false,
    label: firstText([entry.label, entry.pinLabel, pin?.label]),
    district: firstText([entry.district, pin?.district]),
    screenX: Math.round(x - cam.camX),
    screenY: Math.round(y - cam.camY),
    pinSpriteSet: pinSetFor(entry, pin, loc, index),
    iconType: Math.round(iconType),
    nameDir: Math.round(nameDir),
    panel: typeof entry.panel === 'string' ? entry.panel : `loc${index}`,
    pressed: entry.pressed,
    active: entry.active,
    selected: entry.selected,
    hovered: entry.hovered,
    current: entry.current ?? entry.isCurrent,
    goal: entry.goal ?? entry.isGoal,
  });
}

function entryLocations(entries, pinSource, cam) {
  const out = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry || typeof entry !== 'object') continue;
    // Pins draw for every authored loc slot (loc >= 0), including mapNo -1
    // padding slots whose pin still marks the map; loc -1 slots draw none.
    const loc = Number.isInteger(entry.loc) ? entry.loc : i;
    if (loc < 0) continue;
    out.push(entryLocation(entry, i, pinSource, cam));
  }
  return out;
}

function panelIndex(panel) {
  const match = /^loc(\d+)$/.exec(String(panel ?? ''));
  return match ? Number(match[1]) : null;
}

function isLocationButton(btn) {
  return btn?.kind === 'location' || /^loc\d+/.test(String(btn?.panel ?? ''));
}

function worldMapButtons(frame) {
  const source = Array.isArray(frame?.buttons) ? frame.buttons : frame?.rows;
  return (Array.isArray(source) ? source : []).filter(Boolean);
}

function hasExplicitCamera(frame, vmView) {
  return [vmView?.camX, vmView?.camY, frame?.camX, frame?.camY].some(Number.isFinite);
}

function buttonProjected(btn, cam, explicitCam) {
  const hasPin = Number.isFinite(btn?.pinX) && Number.isFinite(btn?.pinY);
  if (explicitCam && hasPin) {
    return { x: Math.round(btn.pinX - cam.camX), y: Math.round(btn.pinY - cam.camY) };
  }
  if (Number.isFinite(btn?.screenX) && Number.isFinite(btn?.screenY)) {
    return { x: btn.screenX, y: btn.screenY };
  }
  if (hasPin) {
    return { x: Math.round(btn.pinX - cam.camX), y: Math.round(btn.pinY - cam.camY) };
  }
  const rect = rectLike(btn?.rect) ?? rectLike(btn?.paintRect);
  return { x: rect?.x ?? 0, y: rect?.y ?? 0 };
}

function buttonLocation(btn, fallbackIndex, pinSource, cam, explicitCam) {
  const parsed = panelIndex(btn.panel);
  const entryIndex = Number.isInteger(btn.entry)
    ? btn.entry
    : (Number.isInteger(btn.index) ? btn.index : (parsed ?? fallbackIndex));
  const loc = Number.isInteger(btn.loc) ? btn.loc : entryIndex;
  const pin = pinAt(pinSource, loc) ?? pinAt(pinSource, entryIndex) ?? btn.pin ?? null;
  const pos = buttonProjected(btn, cam, explicitCam);
  const set15 = ROP5_WORLDMAP_SET15_PINS[loc] ?? ROP5_WORLDMAP_SET15_PINS[entryIndex] ?? null;
  return locationRecord({
    index: entryIndex,
    entry: entryIndex,
    loc,
    mapNo: btn.mapNo,
    unlocked: btn.unlocked !== false,
    label: firstText([btn.label, btn.name, pin?.label]),
    district: firstText([btn.district, pin?.district]),
    screenX: pos.x,
    screenY: pos.y,
    pinSpriteSet: pinSetFor(btn, pin, loc, entryIndex),
    iconType: Math.round(firstFinite([btn.iconType, pin?.iconType, set15?.iconType], 0)),
    nameDir: Math.round(firstFinite([btn.nameDir, btn.dir, pin?.nameDir, pin?.dir, set15?.dir], 3)),
    panel: typeof btn.panel === 'string' ? btn.panel : `loc${entryIndex}`,
    pressed: btn.pressed,
    active: btn.active,
    selected: btn.selected,
    hovered: btn.hovered,
    current: btn.current ?? btn.isCurrent,
    goal: btn.goal ?? btn.isGoal,
  });
}

function buttonLocations(buttons, pinSource, cam, explicitCam) {
  const out = [];
  for (let i = 0; i < buttons.length; i += 1) {
    out.push(buttonLocation(buttons[i], i, pinSource, cam, explicitCam));
  }
  return out;
}

function pinRecordLocation(rec, key, cam) {
  const numericKey = Number.isInteger(key) ? key : Number(key);
  const index = Number.isInteger(rec.index)
    ? rec.index
    : (Number.isInteger(numericKey) ? numericKey : 0);
  const loc = Number.isInteger(rec.loc) ? rec.loc : index;
  const x = firstFinite([rec.x, rec.pinX, rec.pin?.x], 0);
  const y = firstFinite([rec.y, rec.pinY, rec.pin?.y], 0);
  const set15 = ROP5_WORLDMAP_SET15_PINS[loc] ?? ROP5_WORLDMAP_SET15_PINS[index] ?? null;
  return locationRecord({
    index,
    entry: index,
    loc,
    mapNo: Number.isFinite(rec.mapNo) ? rec.mapNo : 0,
    unlocked: rec.unlocked !== false,
    label: firstText([rec.label, rec.pinLabel]),
    district: firstText([rec.district]),
    screenX: Math.round(x - cam.camX),
    screenY: Math.round(y - cam.camY),
    pinSpriteSet: pinSetFor(rec, rec, loc, index),
    iconType: Math.round(firstFinite([rec.iconType, set15?.iconType], 0)),
    nameDir: Math.round(firstFinite([rec.nameDir, rec.dir, set15?.dir], 3)),
    panel: typeof rec.panel === 'string' ? rec.panel : `loc${index}`,
    pressed: rec.pressed,
    active: rec.active,
    selected: rec.selected,
    hovered: rec.hovered,
    current: rec.current ?? rec.isCurrent,
    goal: rec.goal ?? rec.isGoal,
  });
}

function pinSourceLocations(pinSource, cam) {
  const out = [];
  if (Array.isArray(pinSource)) {
    for (let i = 0; i < pinSource.length; i += 1) {
      const rec = pinSource[i];
      if (rec && typeof rec === 'object') out.push(pinRecordLocation(rec, i, cam));
    }
    return out;
  }
  if (pinSource instanceof Map) {
    for (const [key, rec] of pinSource.entries()) {
      if (rec && typeof rec === 'object') out.push(pinRecordLocation(rec, key, cam));
    }
    return out;
  }
  for (const key of Object.keys(pinSource)) {
    const rec = pinSource[key];
    if (rec && typeof rec === 'object') out.push(pinRecordLocation(rec, key, cam));
  }
  return out;
}

function worldMapLocations(frame, cam) {
  const vmView = frame?.vmView ?? frame?.view ?? null;
  const pinSource = pinSourceOf(frame, vmView);
  const entries = Array.isArray(vmView?.entries)
    ? vmView.entries
    : (Array.isArray(frame?.entries) ? frame.entries : []);
  if (entries.length > 0) return entryLocations(entries, pinSource, cam);
  const buttons = worldMapButtons(frame).filter(isLocationButton);
  if (buttons.length > 0) {
    return buttonLocations(buttons, pinSource, cam, hasExplicitCamera(frame, vmView));
  }
  if (pinSource) return pinSourceLocations(pinSource, cam);
  return [];
}

function paintText(ctx2d, opts) {
  if (typeof ctx2d?.fillText !== 'function') return 0;
  const spec = typeof ctx2d.strokeText === 'function' ? opts : { ...opts, outline: null };
  try {
    return paintRop5TextBlock(ctx2d, spec) > 0 ? 1 : 0;
  } catch {
    /* expected: a minimal mock context without text metrics still paints nothing */
    return 0;
  }
}

function titleMatchRef(loc, ref) {
  if (ref === null || ref === undefined) return false;
  if (typeof ref === 'string') {
    if (ref === loc.panel) return true;
    const num = Number(ref);
    return Number.isInteger(num) && titleMatchRef(loc, num);
  }
  if (typeof ref === 'number') return ref >= 0 && (ref === loc.index || ref === loc.loc || ref === loc.entry);
  if (typeof ref === 'object') {
    return titleMatchRef(loc, ref.index ?? ref.loc ?? ref.entry ?? ref.panel);
  }
  return false;
}

function firstMatchingLocation(locations, refs) {
  for (const ref of refs) {
    const hit = locations.find((loc) => titleMatchRef(loc, ref));
    if (hit) return hit;
  }
  return null;
}

function selectedLocationOf(locations, frame, vmView) {
  const flag = locations.find((loc) => loc.selected === true || loc.active === true || loc.pressed === true);
  if (flag) return flag;
  const hit = firstMatchingLocation(locations, [
    vmView?.selected, frame?.selected, frame?.pressedPanel, vmView?.pressedPanel,
  ]);
  if (hit) return hit;
  const pressedPanel = typeof frame?.pressedPanel === 'string' ? frame.pressedPanel : null;
  if (pressedPanel) return locations.find((loc) => loc.panel === pressedPanel) ?? null;
  return null;
}

function currentLocationOf(locations, frame, vmView) {
  const flag = locations.find((loc) => loc.current === true);
  if (flag) return flag;
  // The SET_14 cursor indexes the location slots: match by slot index
  // before falling back to loc-id matching.
  const cursor = vmView?.cursor ?? frame?.cursor;
  if (Number.isInteger(cursor)) {
    const byIndex = locations.find((loc) => loc.index === cursor);
    if (byIndex) return byIndex;
  }
  return firstMatchingLocation(locations, [
    vmView?.currentLocation, vmView?.currentLoc, vmView?.current,
    vmView?.cursor, frame?.currentLocation, frame?.currentLoc, frame?.current, frame?.cursor,
  ]);
}

function goalLocationOf(locations, frame, vmView) {
  const flag = locations.find((loc) => loc.goal === true);
  if (flag) return flag;
  return firstMatchingLocation(locations, [
    vmView?.goalLocation, vmView?.goalLoc, vmView?.goal, vmView?.goalIndex,
    frame?.goalLocation, frame?.goalLoc, frame?.goal, frame?.goalIndex,
  ]);
}

function requestPinImages(assets) {
  if (typeof assets?.requestImage !== 'function') return;
  for (let imgNo = 0; imgNo < PIN_IMG_COUNT; imgNo += 1) {
    assets.requestImage(PIN_IMG_SET, imgNo);
  }
}

function pinIconIndex(loc, selected) {
  const raw = Number.isInteger(loc.iconType) ? loc.iconType : 0;
  const iconType = Math.max(0, Math.min(4, raw));
  return selected ? 5 + iconType : iconType;
}

function paintOnePinImage(ctx2d, loc, isSelected, assets) {
  if (typeof assets?.imageAt !== 'function') return 0;
  const imgNo = pinIconIndex(loc, isSelected);
  const img = assets.imageAt(PIN_IMG_SET, imgNo);
  if (!img?.drawable) return 0;
  const w = positiveSize(img.w ?? img.width, ROP5_WORLDMAP_PIN_IMG_SIZE);
  const h = positiveSize(img.h ?? img.height, ROP5_WORLDMAP_PIN_IMG_SIZE);
  const plan = describeCflBlit({
    imgW: w, imgH: h, set: PIN_IMG_SET, imgNo,
    sx: 0, sy: 0, sw: w, sh: h,
    dx: Math.round(loc.screenX), dy: Math.round(loc.screenY),
    align: 0x12,
    fx: { flags: 0x100, scaleX: 100, scaleY: 100, alpha: 100 },
  });
  return paintCflBlit(ctx2d, plan, img.drawable) || 0;
}

function cardDataIdxOf(frame, vmView) {
  const explicit = firstFinite([frame?.cardDataIdx, vmView?.cardDataIdx], null);
  if (explicit !== null) return Math.trunc(explicit);
  const anim = frame?.cardAnim ?? vmView?.cardAnim;
  if (anim === 'in' || anim === 'appear' || frame?.cardSlideIn === true) return 1;
  if (anim === 'out' || anim === 'close' || frame?.cardSlideOut === true) return 2;
  return 0;
}

function paintPinCardOps(locations, frame, vmView) {
  const selected = selectedLocationOf(locations, frame, vmView);
  if (!selected) return [];
  const setNo = selected.pinSpriteSet;
  if (!Number.isInteger(setNo) || setNo <= 0) return [];
  return [{
    kind: 'sprite',
    stage: 'uiForm',
    role: 'worldmap-pin-card',
    panel: selected.panel,
    x: PIN_CARD_RECT.x,
    y: PIN_CARD_RECT.y,
    sprite: {
      setNo,
      dataIdx: cardDataIdxOf(frame, vmView),
      cutIdx: 0,
    },
  }];
}

function indicatorOp(role, x, y, dataIdx, cutIdx) {
  return {
    kind: 'sprite',
    stage: 'uiForm',
    role,
    x: Math.round(x),
    y: Math.round(y),
    sprite: { setNo: 422, dataIdx, cutIdx },
  };
}

function pushLocationIndicatorOps(ops, loc, kind, assets, tick) {
  if (kind === 'current') {
    // The current-pin pulse/mark elements appear once the opening camera
    // pan settles on the cursor pin; their sprite counters start ticking
    // from that settle (36 form ticks into the opening), not from Run.
    // While the settled pin centre sits outside the viewport the mark
    // element holds its rest sprite (422:18, cut 0) and no pulse draws:
    // the guest's settled world-map frames show exactly that pose for
    // the offscreen cursor pin, with the pulse/mark anim pair appearing
    // only once the pin rides onscreen.
    const onscreen = loc.screenX >= 0 && loc.screenX < 960 && loc.screenY >= 0 && loc.screenY < 640;
    if (!onscreen) {
      ops.push(indicatorOp('worldmap-current-mark', loc.screenX, loc.screenY, 18, 0));
      return;
    }
    const elapsed = Math.max(0, tick - 36);
    ops.push(indicatorOp('worldmap-current-pulse', loc.screenX, loc.screenY, 22, loopCutFor(assets, 422, 22, elapsed, 18)));
    ops.push(indicatorOp('worldmap-current-mark', loc.screenX, loc.screenY, 19, loopCutFor(assets, 422, 19, elapsed, 13)));
  } else if (kind === 'selected') {
    ops.push(indicatorOp('worldmap-selected-halo', loc.screenX, loc.screenY, 21, loopCutFor(assets, 422, 21, tick, 18)));
  } else if (kind === 'goal') {
    ops.push(indicatorOp('worldmap-goal-pin', loc.screenX, loc.screenY, 15, loopCutFor(assets, 422, 15, tick, 21)));
    ops.push(indicatorOp('worldmap-goal-loop', loc.screenX, loc.screenY, 16, loopCutFor(assets, 422, 16, tick, 18)));
  }
}

function indicatorOpsFor(loc, kind, assets, tick) {
  const ops = [];
  pushLocationIndicatorOps(ops, loc, kind, assets, tick);
  return ops;
}

/** Per-location layer in native draw order (loc ascending): the current
 *  pulse under the pin image, the current mark over it, then the
 *  nameplate; goal/selected halos ride their own location likewise. */
function paintLocationLayer(ctx2d, locations, frame, vmView, view, assets) {
  const tick = mapTickOf(frame, null);
  const current = currentLocationOf(locations, frame, vmView);
  const selected = selectedLocationOf(locations, frame, vmView);
  const goal = goalLocationOf(locations, frame, vmView);
  const ordered = [...locations].sort((a, b) => (a.loc ?? 0) - (b.loc ?? 0));
  let painted = 0;
  for (const loc of ordered) {
    const isCurrent = current !== null && loc.panel === current.panel;
    const isSelected = selected !== null && loc.panel === selected.panel;
    const isGoal = goal !== null && loc.panel === goal.panel;
    if (isGoal) painted += paintOps(ctx2d, indicatorOpsFor(loc, 'goal', assets, tick), view, assets);
    if (isCurrent) {
      const ops = indicatorOpsFor(loc, 'current', assets, tick);
      // A lone current op is the offscreen rest mark: it rides over the
      // pin image like the settled mark, with no pulse underneath.
      if (ops.length > 1 && ops[0]) painted += paintOps(ctx2d, [ops[0]], view, assets);
    }
    painted += paintOnePinImage(ctx2d, loc, isSelected, assets);
    if (isCurrent) {
      const ops = indicatorOpsFor(loc, 'current', assets, tick);
      const mark = ops.length > 1 ? ops[1] : ops[0];
      if (mark) painted += paintOps(ctx2d, [mark], view, assets);
    }
    if (isSelected) painted += paintOps(ctx2d, indicatorOpsFor(loc, 'selected', assets, tick), view, assets);
    painted += paintOneNameplate(ctx2d, loc, isSelected);
  }
  return painted;
}

/** Native nameplate box (`__DrawMapLocationIcon` @0x17a998): the box is
 *  `(flTextWidth + 12) x (fontHeight + 12)` placed by the nameDir switch
 *  around the pin anchor, and the label text is anchored at the box
 *  centre (align 0x12). Both measure calls at this site return their
 *  padding-only default (0) in the reference build — the slot-1 cache
 *  font is not built when the nameplate is measured — so the box
 *  collapses to 12x12 and the text centre sits 6px inside it. */
const WORLDMAP_NAMEPLATE_PAD = 12;

function nameplateRect(loc) {
  const w = WORLDMAP_NAMEPLATE_PAD;
  const h = WORLDMAP_NAMEPLATE_PAD;
  const half = ROP5_WORLDMAP_PIN_IMG_SIZE / 2;
  const dir = Number.isInteger(loc.nameDir) ? loc.nameDir : 3;
  if (dir === 0) return { x: Math.round(loc.screenX - w / 2), y: Math.round(loc.screenY - half - h), w, h };
  if (dir === 1) return { x: Math.round(loc.screenX - w / 2), y: Math.round(loc.screenY + half), w, h };
  if (dir === 2) return { x: Math.round(loc.screenX - half - w), y: Math.round(loc.screenY - h / 2), w, h };
  return { x: Math.round(loc.screenX + half), y: Math.round(loc.screenY - h / 2), w, h };
}

function paintOneNameplate(ctx2d, loc, isSelected) {
  if (!loc.label) return 0;
  const font = ROP5_FONT_SLOTS.slot1;
  let painted = 0;
  const rect = nameplateRect(loc);
  if (typeof ctx2d.fillRect === 'function') {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
    painted += 1;
  }
  painted += paintText(ctx2d, {
    text: loc.label,
    font,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: 'center',
    valign: 'middle',
    fill: isSelected ? '#eb7400' : '#ffffff',
    outline: '#000000',
    strokeWidth: 2,
    clip: false,
  });
  return painted;
}

function arrowRect(dir, view) {
  if (dir === 'up') {
    return {
      x: Math.max(0, Math.floor((view.viewW + 1 - 61) / 2)),
      y: 0,
      w: 61,
      h: 33,
    };
  }
  if (dir === 'down') {
    return {
      x: Math.max(0, Math.floor((view.viewW + 1 - 61) / 2)),
      y: Math.max(0, view.viewH - 75 - 33),
      w: 61,
      h: 33,
    };
  }
  const y = Math.max(0, Math.trunc(view.viewH / 2) - 76);
  const x = dir === 'left' ? 0 : Math.max(0, view.viewW - 33);
  return { x, y, w: 33, h: 61 };
}

function arrowVisible(dir, cam, frame) {
  // Left/right edge arrows track the camera bounds from the first frame;
  // the up/down arrows only appear once the player has panned the map
  // (or a select pan is running), matching the native rest frame.
  const vmView = frame?.vmView ?? frame?.view ?? null;
  const panned = vmView?.userPanned === true || vmView?.panTarget != null
    || (Number.isFinite(vmView?.state) && vmView.state >= 3);
  if (dir === 'up') return panned && cam.camY > 0;
  if (dir === 'down') return panned && cam.camY < cam.maxY;
  if (dir === 'left') return cam.camX > 0;
  return cam.camX < cam.maxX;
}

/** Per-view arrow appear-leg starts (live ticked views only): an arrow
 *  visible from the first paint plays its appear variant (data+1) from
 *  tick 0 and then idles on the rest variant; an arrow that first
 *  becomes visible later (the left arrow once the opening pan moves
 *  the camera) starts its appear leg at the opening endpoint, fading
 *  in over the appear cuts before settling onto the rest idle. The
 *  appear cuts themselves encode the fade (422:4/7/10/13 cut alphas run
 *  10..90%), so no extra op alpha is layered on top — doing so would
 *  double-fade the first appear frame (26 native vs 3 web). */
const arrowAppearStates = new WeakMap();

function arrowAppearStateOf(vmView) {
  if (!vmView || (typeof vmView !== 'object' && typeof vmView !== 'function')) return null;
  let state = arrowAppearStates.get(vmView);
  if (!state) {
    state = { firstPaintTick: null, starts: new Map() };
    arrowAppearStates.set(vmView, state);
  }
  return state;
}

function appearTotalFor(assets, dataIdx) {
  const parsed = assets?.spriteSet?.(422);
  const data = parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx];
  const cuts = data?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  let total = 0;
  for (const cut of cuts) total += (Number(cut?.duration) || 0) + 1;
  return total;
}

function chromeOps(view, cam, frame, plan, assets, draws = 0) {
  const tick = mapTickOf(frame, plan);
  // During the entry leg the edge arrows animate on the draw counter
  // (first entry draw -> cut 1); at rest they hold cut 0. Ticked live
  // views instead run the appear->rest arrow legs on the process-tick
  // clock (the same clock the vignette strips use).
  const entryDraws = worldMapEntryLeg(frame, draws);
  const vmView = tick > 0 ? (frame?.vmView ?? frame?.view ?? null) : null;
  const appearState = arrowAppearStateOf(vmView);
  if (appearState && appearState.firstPaintTick === null) {
    appearState.firstPaintTick = tick;
  }
  const ops = [];
  for (const spec of VIGNETTE_SPECS) {
    ops.push({
      kind: 'sprite',
      stage: 'uiForm',
      role: 'worldmap-vignette',
      x: spec.x,
      y: spec.y,
      sprite: { setNo: 422, dataIdx: spec.data, cutIdx: loopCutFor(assets, 422, spec.data, tick, 8) },
    });
  }
  for (const spec of ARROW_SPECS) {
    if (!arrowVisible(spec.dir, cam, frame)) continue;
    const rect = arrowRect(spec.dir, view);
    let dataIdx = spec.data;
    let cutIdx = 0;
    if (appearState) {
      if (!appearState.starts.has(spec.dir)) {
        const atFirstPaint = tick === appearState.firstPaintTick;
        appearState.starts.set(
          spec.dir,
          atFirstPaint ? 0 : Math.max(tick, ROP5_WORLDMAP_OPEN_CAM.ticks),
        );
      }
      const start = appearState.starts.get(spec.dir);
      const appearData = spec.data + 1;
      const appearTotal = appearTotalFor(assets, appearData);
      if (appearTotal > 0 && tick >= start) {
        const elapsed = tick - start;
        if (elapsed < appearTotal) {
          dataIdx = appearData;
          cutIdx = loopCutFor(assets, 422, appearData, elapsed, 0);
        } else {
          cutIdx = loopCutFor(assets, 422, spec.data, elapsed - appearTotal, 0);
        }
      } else if (tick > start) {
        cutIdx = loopCutFor(assets, 422, spec.data, tick - start, 0);
      }
    } else if (entryDraws) {
      cutIdx = loopCutFor(assets, 422, spec.data, draws, 6);
    }
    const op = {
      kind: 'sprite',
      stage: 'uiForm',
      role: 'worldmap-arrow',
      panel: spec.panel,
      x: rect.x,
      y: rect.y,
      sprite: {
        setNo: 422,
        dataIdx,
        cutIdx,
      },
    };
    ops.push(op);
  }
  return ops;
}

function isFormChromeOp(op) {
  const sprite = op?.sprite;
  return sprite?.setNo === 422
    && Number.isInteger(sprite.dataIdx)
    && sprite.dataIdx >= 0
    && sprite.dataIdx <= 26;
}

function paintFrameExtraOps(ctx2d, frame, view, assets) {
  const ops = Array.isArray(frame?.spriteOps) ? frame.spriteOps : [];
  const extra = ops.filter((op) => op && !isFormChromeOp(op));
  return paintOps(ctx2d, extra, view, assets);
}

function paintExitFade(ctx2d, view, exitState) {
  if (!(exitState.fadePct > 0) || typeof ctx2d?.fillRect !== 'function') return 0;
  const prev = ctx2d.globalAlpha;
  try {
    ctx2d.globalAlpha = exitState.fadePct / 100;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
  } finally {
    ctx2d.globalAlpha = prev;
  }
  return 1;
}

/**
 * Paint the native WorldMap page (Form 35, `1_34.bin`).
 * @param {any} ctx2d
 * @param {any} frame router paint frame (vmView/buttons/spriteOps)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter (`spriteSet`/`requestSet`/…)
 * @returns {number} painted base/op/text count
 */
export function paintRoP5WorldMap(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = worldMapViewSize(frame, plan);
  const cam = worldMapCamera(frame, view);
  const vmView = frame.vmView ?? frame.view ?? null;
  const locations = worldMapLocations(frame, cam);
  const exitState = mapExitState(frame, plan);
  const shownLocations = locations.map((loc) => projectedPin(loc, exitState, view));
  // One backdrop-counter increment per live draw of this view; frames
  // without a vmView never enter the draw-driven entry leg.
  const draws = nextWorldMapDraws(vmView);
  const entryLeg = worldMapEntryLeg(frame, draws);
  const entryState = worldMapEntryState(frame);
  let painted = paintWorldMapBase(ctx2d, view);
  if (assets) {
    for (const setNo of WORLDMAP_REQUEST_SETS) assets.requestSet?.(setNo);
    requestPinImages(assets);
    painted += paintWorldMapBackdrop(ctx2d, view, cam, assets, { frame, plan, draws });
  }
  if (!entryLeg && !entryState) {
    painted += paintLocationLayer(ctx2d, shownLocations, frame, vmView, view, assets);
    if (assets) {
      painted += paintOps(ctx2d, paintPinCardOps(shownLocations, frame, vmView), view, assets);
    }
  }
  if (assets) {
    painted += paintFrameExtraOps(ctx2d, frame, view, assets);
    painted += paintOps(ctx2d, chromeOps(view, cam, frame, plan, assets, draws), view, assets);
  }
  painted += paintExitFade(ctx2d, view, exitState);
  return painted;
}
