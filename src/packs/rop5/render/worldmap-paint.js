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
  measureRop5Text,
  paintRop5TextBlock,
} from './typography.js';
import {
  ROP5_WORLDMAP_SET15_PINS,
  ROP5_WORLDMAP_SET15_PIN_SETS,
  ROP5_WORLDMAP_PIN_IMG_SIZE,
} from '../ui/worldmap.js';
import { describeCflBlit, paintCflBlit } from '../../../platform/primitives/cfl-draw.js';
import { getRoP5Text } from '../core/tables.js';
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
const RAIL_W = 1495;
const RAIL_H = 83;
const RAIL_Y_OFFSET = 71;
const PROMPT_TEXT_BYTES_OFF = 0x1c8;
const PROMPT_TEXT_FALLBACK = '\u00072목적지\u000b를 선택해 주세요';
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

/** Opaque dark base so nothing under Form 35 ever bleeds through. */
function paintWorldMapBase(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  ctx2d.fillStyle = '#080b10';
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

/** SET_423 world-map backdrop drawn under the panned camera offset. */
function paintWorldMapBackdrop(ctx2d, view, cam, assets, frame, plan) {
  const tick = mapTickOf(frame, plan);
  const entry = frame?.mapEntry === true || frame?.entry === true || frame?.mapEnter === true
    || frame?.state === 1 || frame?.vmView?.state === 1 || frame?.view?.state === 1;
  const dataIdx = entry ? 1 : 0;
  const cutCount = entry ? 9 : 90;
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'worldmap-map',
    x: 0,
    y: 0,
    sprite: {
      setNo: 423,
      dataIdx,
      cutIdx: loopCutFor(assets, 423, dataIdx, tick, cutCount),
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
    if (Number.isInteger(entry.mapNo) && entry.mapNo < 0) continue;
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

function locMatchesKey(loc, key) {
  return Number.isInteger(key) && (key === loc.index || key === loc.loc || key === loc.entry);
}

function pinActionFor(loc, frame, vmView) {
  const pressedPanel = typeof frame?.pressedPanel === 'string' ? frame.pressedPanel : null;
  if (loc.pressed || loc.active || loc.selected || pressedPanel === loc.panel) return 2;
  const selected = vmView?.selected ?? frame?.selected;
  if (locMatchesKey(loc, selected) && selected >= 0) return 2;
  const hoverPanel = typeof frame?.hoveredPanel === 'string' ? frame.hoveredPanel : null;
  if (loc.hovered || hoverPanel === loc.panel) return 1;
  if (locMatchesKey(loc, vmView?.cursor ?? frame?.cursor)) return 1;
  return 0;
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

function paintPinImages(ctx2d, locations, frame, vmView, view, assets) {
  if (typeof assets?.imageAt !== 'function') return 0;
  const selected = selectedLocationOf(locations, frame, vmView);
  let painted = 0;
  for (const loc of locations) {
    const imgNo = pinIconIndex(loc, selected && loc.panel === selected.panel);
    const img = assets.imageAt(PIN_IMG_SET, imgNo);
    if (!img?.drawable) continue;
    const w = positiveSize(img.w ?? img.width, ROP5_WORLDMAP_PIN_IMG_SIZE);
    const h = positiveSize(img.h ?? img.height, ROP5_WORLDMAP_PIN_IMG_SIZE);
    const plan = describeCflBlit({
      imgW: w, imgH: h, set: PIN_IMG_SET, imgNo,
      sx: 0, sy: 0, sw: w, sh: h,
      dx: Math.round(loc.screenX), dy: Math.round(loc.screenY),
      align: 0x12,
      fx: { flags: 0x100, scaleX: 100, scaleY: 100, alpha: 100 },
    });
    painted += paintCflBlit(ctx2d, plan, img.drawable) || 0;
  }
  return painted;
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
    ops.push(indicatorOp('worldmap-current-pulse', loc.screenX, loc.screenY, 22, loopCutFor(assets, 422, 22, tick, 18)));
    ops.push(indicatorOp('worldmap-current-mark', loc.screenX, loc.screenY, 18, 0));
    ops.push(indicatorOp('worldmap-current-label', loc.screenX, loc.screenY, 19, loopCutFor(assets, 422, 19, tick, 13)));
  } else if (kind === 'selected') {
    ops.push(indicatorOp('worldmap-selected-halo', loc.screenX, loc.screenY, 21, loopCutFor(assets, 422, 21, tick, 18)));
  } else if (kind === 'goal') {
    ops.push(indicatorOp('worldmap-goal-pin', loc.screenX, loc.screenY, 15, loopCutFor(assets, 422, 15, tick, 21)));
    ops.push(indicatorOp('worldmap-goal-loop', loc.screenX, loc.screenY, 16, loopCutFor(assets, 422, 16, tick, 18)));
  }
}

function paintLocationIndicators(ctx2d, locations, frame, vmView, view, assets) {
  const tick = mapTickOf(frame, null);
  const ops = [];
  const current = currentLocationOf(locations, frame, vmView);
  const selected = selectedLocationOf(locations, frame, vmView);
  const goal = goalLocationOf(locations, frame, vmView);
  if (current) pushLocationIndicatorOps(ops, current, 'current', assets, tick);
  if (goal) pushLocationIndicatorOps(ops, goal, 'goal', assets, tick);
  if (selected) pushLocationIndicatorOps(ops, selected, 'selected', assets, tick);
  return ops.length > 0 ? paintOps(ctx2d, ops, view, assets) : 0;
}

function nameplateRect(loc, textW, font) {
  const w = Math.max(1, textW) + 12;
  const h = font.height + 12;
  const half = ROP5_WORLDMAP_PIN_IMG_SIZE / 2;
  const dir = Number.isInteger(loc.nameDir) ? loc.nameDir : 3;
  if (dir === 0) return { x: Math.round(loc.screenX - w / 2), y: Math.round(loc.screenY - half - h), w, h };
  if (dir === 1) return { x: Math.round(loc.screenX - w / 2), y: Math.round(loc.screenY + half), w, h };
  if (dir === 2) return { x: Math.round(loc.screenX - half - w), y: Math.round(loc.screenY - h / 2), w, h };
  return { x: Math.round(loc.screenX + half), y: Math.round(loc.screenY - h / 2), w, h };
}

function paintPinNameplates(ctx2d, locations, frame, vmView) {
  let painted = 0;
  const selected = selectedLocationOf(locations, frame, vmView);
  const font = ROP5_FONT_SLOTS.slot1;
  for (const loc of locations) {
    if (!loc.label) continue;
    const textW = measureRop5Text(ctx2d, loc.label, font);
    const rect = nameplateRect(loc, textW, font);
    if (typeof ctx2d.fillRect === 'function') {
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(rect.x, rect.y, rect.w, rect.h);
      painted += 1;
    }
    const isSelected = selected && loc.panel === selected.panel;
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
  }
  return painted;
}

function railRect(view) {
  return {
    x: Math.trunc((view.viewW - RAIL_W) / 2),
    y: Math.max(0, Math.round(view.viewH - RAIL_Y_OFFSET)),
    w: RAIL_W,
    h: RAIL_H,
  };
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

function arrowVisible(dir, cam) {
  if (dir === 'up') return cam.camY > 0;
  if (dir === 'down') return cam.camY < cam.maxY;
  if (dir === 'left') return cam.camX > 0;
  return cam.camX < cam.maxX;
}

function chromeOps(view, cam, frame, plan, assets) {
  const rail = railRect(view);
  const tick = mapTickOf(frame, plan);
  const ops = [{
    kind: 'sprite',
    stage: 'uiForm',
    role: 'worldmap-rail',
    x: rail.x,
    y: rail.y,
    sprite: { setNo: 422, dataIdx: 0, cutIdx: 0 },
  }];
  for (const spec of VIGNETTE_SPECS) {
    ops.push({
      kind: 'sprite',
      stage: 'uiForm',
      role: 'worldmap-vignette',
      x: spec.x,
      y: spec.y,
      sprite: { setNo: 422, dataIdx: spec.data, cutIdx: 0 },
    });
  }
  for (const spec of ARROW_SPECS) {
    if (!arrowVisible(spec.dir, cam)) continue;
    const rect = arrowRect(spec.dir, view);
    ops.push({
      kind: 'sprite',
      stage: 'uiForm',
      role: 'worldmap-arrow',
      panel: spec.panel,
      x: rect.x,
      y: rect.y,
      sprite: {
        setNo: 422,
        dataIdx: spec.data,
        cutIdx: loopCutFor(assets, 422, spec.data, tick, 6),
      },
    });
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

function smallUiOf(view, frame) {
  if (frame?.smallUi === true) return true;
  return view.viewW < 960 || view.viewH < 640;
}

function slot0FontFor(view, frame) {
  return smallUiOf(view, frame) ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
}

function promptTextOf(frame, plan) {
  if (typeof frame?.promptText === 'string' && frame.promptText) return frame.promptText;
  const tables = frame?.tables ?? frame?.vmView?.tables ?? frame?.view?.tables ?? plan?.tables ?? null;
  const sheet = tables?.sheets?.SET_39;
  if (!sheet?.rows || !Number.isInteger(sheet.stride) || sheet.stride < 4) return PROMPT_TEXT_FALLBACK;
  try {
    const off = PROMPT_TEXT_BYTES_OFF;
    if (off + 4 > sheet.rows.byteLength) return PROMPT_TEXT_FALLBACK;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    return getRoP5Text(tables, 'pool', dv.getUint32(off, true)) || PROMPT_TEXT_FALLBACK;
  } catch {
    return PROMPT_TEXT_FALLBACK;
  }
}

function paintPromptRailText(ctx2d, frame, view, plan) {
  const rail = railRect(view);
  const rect = { x: rail.x, y: rail.y + 11, w: RAIL_W, h: 50 };
  return paintText(ctx2d, {
    text: promptTextOf(frame, plan),
    font: slot0FontFor(view, frame),
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: 'center',
    valign: 'middle',
    fill: '#ffffff',
    outline: '#000000',
    strokeWidth: 2,
    clip: true,
  });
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
  let painted = paintWorldMapBase(ctx2d, view);
  if (assets) {
    for (const setNo of WORLDMAP_REQUEST_SETS) assets.requestSet?.(setNo);
    requestPinImages(assets);
    painted += paintWorldMapBackdrop(ctx2d, view, cam, assets, frame, plan);
    painted += paintPinImages(ctx2d, shownLocations, frame, vmView, view, assets);
    painted += paintLocationIndicators(ctx2d, shownLocations, frame, vmView, view, assets);
    painted += paintOps(ctx2d, paintPinCardOps(shownLocations, frame, vmView), view, assets);
  }
  painted += paintPinNameplates(ctx2d, shownLocations, frame, vmView);
  if (assets) {
    painted += paintFrameExtraOps(ctx2d, frame, view, assets);
    painted += paintOps(ctx2d, chromeOps(view, cam, frame, plan, assets), view, assets);
  }
  painted += paintPromptRailText(ctx2d, frame, view, plan);
  painted += paintExitFade(ctx2d, view, exitState);
  return painted;
}
