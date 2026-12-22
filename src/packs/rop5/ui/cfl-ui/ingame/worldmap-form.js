// @ts-check
/** RoP5 `cfl-ui` InGame adapter: WorldMap Form 35 (`GameWorldMapForm`, `1_34.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 35
 * (`1_34.bin`) vignette corners (`422:23..26`), bottom rail (`422:0/1/2`,
 * regs 1..3), and four directional edge arrows (`422:3..14`, regs 6..17).
 * Appear-to-idle handoffs run strictly via pure `CFL_UI_EVENT.SPRITE_END`
 * events with zero hardcoded `cutIdx` overrides.
 *
 * Draw is strictly pure (never mutates anim, idWord, or state):
 * - `reg 0` (`pnlWorldMapBG`) stage-0 paints the opaque `#000000` base and
 *   the panned `SET_423:0` map backdrop at `(-camX, -camY)`.
 * - `reg 0` stage-1 paints each location in ascending `loc` order: goal/current
 *   indicator sprites (`SET_422:15/16/18/19/22`), pin image (`IMG 465:<icon>`),
 *   selected halo (`SET_422:21`), and nameplate rect + Slot-1 label
 *   (`#eb7400` selected vs `#ffffff` unselected, `#000000` outline).
 * - Unregistered vignette roots (`422:23..26`) and visible arrow sprites
 *   render naturally through the form tree with parent-panel clips.
 *
 * Release-inside (`CFL_UI_TOUCH_TYPE.RELEASE_IN`) `KEYPRESS` handlers wire
 * `onSelectPin`, `onConfirm`, and `onClose`.
 * @module ui/rop5/cfl-ui/ingame/worldmap-form
 */

import { parseStyledRuns } from '../styled-runs.js';
import { bindCflUiContact, CFL_UI_EVENT, CFL_UI_TOUCH_TYPE, createCflUiControl, resolveSpriteSet } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING, ROP5_ID_SELF_HIT } from '../../forms.js';
import {
  createRoP5MapGlide,
  rop5WorldMapDragStep,
  ROP5_WORLDMAP_CONTENT,
  ROP5_WORLDMAP_PAN_STEP,
  ROP5_WORLDMAP_PIN_IMG_SIZE,
  ROP5_WORLDMAP_SET15_PINS,
  ROP5_WORLDMAP_SET15_PIN_SETS,
  ROP5_WORLDMAP_WORLD_H,
  ROP5_WORLDMAP_WORLD_W,
} from '../../worldmap.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../../../render/sprite.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
} from '../../../render/typography.js';

const WORLDMAP_FORM_ID = 35;
const BG_REG = 0;
const RAIL_IDLE_REG = 1;
const RAIL_APPEAR_REG = 2;
const RAIL_CLOSE_REG = 3;
const RAIL_TEXT_REG = 4;
const INFO_PANEL_REG = 5;
const HIGHEST_LAYER_REG = 18;
const PIN_IMG_SET = 465;
const MAP_SET = 423;
const CHROME_SET = 422;
const NAMEPLATE_PAD = 12;
const NAMEPLATE_OUTLINE_SLACK = 2;
const SLOT1_NATIVE_LINE_H = 24;
const SLOT1_NATIVE_BASELINE = 19;
const DEFAULT_SETTLE_TICKS = 36;
const SELECTED_TEXT_COLOR = '#eb7400';
const UNSELECTED_TEXT_COLOR = '#ffffff';
const LABEL_OUTLINE_COLOR = '#000000';
const ALIGN_CENTER_BOTH = 18;

const ARROW_GROUPS = Object.freeze([
  Object.freeze({ dir: 'up', idle: 6, appear: 7, close: 8, dx: 0, dy: -1, w: 61, h: 33 }),
  Object.freeze({ dir: 'down', idle: 9, appear: 10, close: 11, dx: 0, dy: 1, w: 61, h: 33 }),
  Object.freeze({ dir: 'left', idle: 12, appear: 13, close: 14, dx: -1, dy: 0, w: 33, h: 61 }),
  Object.freeze({ dir: 'right', idle: 15, appear: 16, close: 17, dx: 1, dy: 0, w: 33, h: 61 }),
]);

/** @param {any} value @param {number} fallback @returns {number} */
function finiteOr(value, fallback) {
  return Number.isFinite(value) ? Number(value) : fallback;
}

/** @param {any} value @param {number} fallback @returns {number} */
function posOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
}

/** @param {any} ctrl @param {boolean} hidden */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl @param {boolean} enabled */
function setSelfHit(ctrl, enabled) {
  if (!ctrl) return;
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (enabled ? idWord | ROP5_ID_SELF_HIT : idWord & ~ROP5_ID_SELF_HIT) >>> 0;
}

/** @param {any} arg @returns {boolean} */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSizeOf(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: posOr(surf.width ?? surf.w, 960),
    height: posOr(surf.height ?? surf.h, 640),
  };
}

/** @param {any} parsedForm @param {any} opts @returns {number} */
function resolveFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return WORLDMAP_FORM_ID;
}

/** Create a retained headless sprite control for dynamic WorldMap indicators. */
function makeDynamicSprite(setNo, dataIdx, repeatMode = 0) {
  return createCflUiControl({
    kind: 3,
    kindName: 'Sprite',
    offset: 0,
    idWord: (repeatMode & 3) << 24,
    id16: 0xffff,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    tail: {
      spriteSetId: setNo,
      spriteIndex: dataIdx,
      spriteRepeatMode: repeatMode,
      spriteAutoStart: false,
      originOffsetX: 0,
      originOffsetY: 0,
    },
  });
}

/** Clamp camera inside `[0, max(0, world - view)]`. */
function clampCam(camX, camY, view, worldW, worldH) {
  const maxX = Math.max(0, worldW - view.width);
  const maxY = Math.max(0, worldH - view.height);
  return {
    camX: Math.max(0, Math.min(maxX, finiteOr(camX, 0))),
    camY: Math.max(0, Math.min(maxY, finiteOr(camY, 0))),
    maxX,
    maxY,
  };
}

/** @param {any} source @param {number} key @returns {any} */
function lookupPinRecord(source, key) {
  if (!source || typeof source !== 'object') return null;
  if (Array.isArray(source)) return source[key] ?? null;
  if (source instanceof Map) return source.get(key) ?? null;
  return source[key] ?? null;
}

/** @param {any} raw @param {any} pin @param {number} loc @param {number} index @returns {number} */
function resolvePinSet(raw, pin, loc, index) {
  for (const val of [raw?.pinSpriteSet, raw?.spriteSet, pin?.pinSpriteSet]) {
    if (Number.isInteger(val) && val > 0) return val;
  }
  const slot = Number.isInteger(loc) && loc >= 0 ? loc : index;
  return ROP5_WORLDMAP_SET15_PIN_SETS[slot] ?? (424 + (Math.max(0, slot) % 22));
}

/** @param {any} raw @param {any} pin @param {any} set15 @returns {{ x: number, y: number, iconType: number, dir: number }} */
function resolveEntryGeom(raw, pin, set15) {
  const x = firstFinite([raw.x, raw.pinX, pin?.x, set15?.x], 0);
  const y = firstFinite([raw.y, raw.pinY, pin?.y, set15?.y], 0);
  const iconType = Math.trunc(firstFinite([raw.iconType, pin?.iconType, set15?.iconType], 0));
  const dir = Math.trunc(firstFinite([raw.nameDir, raw.dir, pin?.nameDir, pin?.dir, set15?.dir], 3));
  return { x, y, iconType, dir };
}

/** @param {any[]} values @param {number} fallback @returns {number} */
function firstFinite(values, fallback) {
  for (const val of values) {
    if (Number.isFinite(val)) return Number(val);
  }
  return fallback;
}

/** @param {any[]} values @returns {string} first non-empty string. */
function firstText(values) {
  for (const val of values) {
    if (typeof val === 'string' && val !== '') return val;
  }
  return '';
}

/** @param {any[]} values @returns {any} first truthy object. */
function firstObj(values) {
  for (const val of values) {
    if (val && typeof val === 'object') return val;
  }
  return null;
}

/** Normalize one raw location entry into a deterministic record. */
function normalizeOneEntry(raw, i, pinsSource) {
  if (!raw || typeof raw !== 'object') return null;
  const loc = Number.isInteger(raw.loc) ? raw.loc : i;
  if (loc < 0) return null;
  const pin = firstObj([lookupPinRecord(pinsSource, loc), lookupPinRecord(pinsSource, i), raw.pin]);
  const set15 = firstObj([ROP5_WORLDMAP_SET15_PINS[loc], ROP5_WORLDMAP_SET15_PINS[i]]);
  return {
    index: Number.isInteger(raw.index) ? raw.index : i,
    loc,
    mapNo: Number.isInteger(raw.mapNo) ? raw.mapNo : i,
    second: Number.isInteger(raw.second) ? raw.second : -1,
    unlocked: raw.unlocked !== false,
    label: firstText([raw.label, raw.name, pin?.label]),
    ...resolveEntryGeom(raw, pin, set15),
    pinSpriteSet: resolvePinSet(raw, pin, loc, i),
    panel: typeof raw.panel === 'string' && raw.panel !== '' ? raw.panel : `loc${i}`,
    current: Boolean(raw.current || raw.isCurrent),
    goal: Boolean(raw.goal || raw.isGoal),
  };
}

/** Normalize raw `entries` / `pins` input into deterministic location records. */
function normalizeEntries(entriesRaw, pinsSource) {
  const list = Array.isArray(entriesRaw) ? entriesRaw : (Array.isArray(pinsSource) ? pinsSource : []);
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const rec = normalizeOneEntry(list[i], i, pinsSource);
    if (rec) out.push(rec);
  }
  return out;
}

/** @param {any[]} entries @param {any} ref @returns {number} matching index or -1. */
function findPinIndex(entries, ref) {
  if (ref === null || ref === undefined || ref === -1) return -1;
  if (typeof ref === 'string') {
    const byPanel = entries.find((e) => e.panel === ref);
    if (byPanel) return byPanel.index;
    const n = Number(ref);
    return Number.isInteger(n) ? findPinIndex(entries, n) : -1;
  }
  if (typeof ref === 'object') return findPinIndex(entries, ref.index ?? ref.loc ?? ref.panel);
  if (!Number.isInteger(ref) || ref < 0) return -1;
  const hit = entries.find((e) => e.index === ref) ?? entries.find((e) => e.loc === ref);
  return hit ? hit.index : -1;
}

/** Center camera on the cursor pin when no explicit camera coordinate was passed. */
function initialCameraFor(entries, cursor, view, worldW, worldH) {
  const target = entries.find((e) => e.index === cursor)
    ?? entries.find((e) => e.loc === cursor)
    ?? entries[0]
    ?? null;
  if (!target) return clampCam(0, 0, view, worldW, worldH);
  return clampCam(
    target.x - Math.floor(view.width / 2),
    target.y - Math.floor(view.height / 2),
    view,
    worldW,
    worldH,
  );
}

/** @param {any} result @returns {{ drawable: any, w: number, h: number } | null} */
function unwrapImage(result) {
  if (!result) return null;
  const drawable = typeof result === 'object' && 'drawable' in result ? (result.drawable ?? null) : result;
  if (!drawable) return null;
  const w = firstFinite([result.w, drawable.width, drawable.w], 0);
  const h = firstFinite([result.h, drawable.height, drawable.h], 0);
  return { drawable, w: Math.max(0, Math.trunc(w)), h: Math.max(0, Math.trunc(h)) };
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @param {boolean} preferSprite */
function resolveImage(assets, setNo, imgNo, preferSprite) {
  if (!assets) return null;
  const first = preferSprite ? assets.spriteImage : assets.imageAt;
  const second = preferSprite ? assets.imageAt : assets.spriteImage;
  const a = typeof first === 'function' ? unwrapImage(first.call(assets, setNo, imgNo)) : null;
  if (a) return a;
  return typeof second === 'function' ? unwrapImage(second.call(assets, setNo, imgNo)) : null;
}

/** @param {any} part @returns {{ sx: number, sy: number, topLeft: boolean }} */
function partScaleSpec(part) {
  const fx = part?.fx;
  const sx = Number.isFinite(fx?.scaleX) ? fx.scaleX : 100;
  const sy = Number.isFinite(fx?.scaleY) ? fx.scaleY : 100;
  const scaleTx = Array.isArray(fx?.transforms) ? fx.transforms.find((t) => t?.kind === 'scale') : null;
  return { sx, sy, topLeft: scaleTx?.tag === 0x101 };
}

/** Compute displayed destination box for one frame part honoring centered FX scale. */
function scaledPartBox(part) {
  const srcW = Math.trunc(part.imgW ?? 0);
  const srcH = Math.trunc(part.imgH ?? 0);
  const spec = partScaleSpec(part);
  if (spec.sx === 100 && spec.sy === 100) {
    return { x: part.x, y: part.y, w: srcW, h: srcH, srcW, srcH };
  }
  const dw = Math.round((srcW * spec.sx) / 100);
  const dh = Math.round((srcH * spec.sy) / 100);
  const x = spec.topLeft ? part.x : Math.round(part.x - (dw - srcW) / 2);
  const y = spec.topLeft ? part.y : Math.round(part.y - (dh - srcH) / 2);
  return { x, y, w: dw, h: dh, srcW, srcH };
}

/** Collect image sizes and drawables for all parts in a sprite frame. */
function collectFrameImages(frame, assets, setNo) {
  const images = new Map();
  const drawables = new Map();
  for (const part of frame.parts ?? []) {
    const entry = resolveImage(assets, setNo, part.image, true);
    drawables.set(part.image, entry?.drawable ?? null);
    images.set(part.image, entry ? { w: entry.w, h: entry.h } : null);
  }
  return { images, drawables };
}

/** @param {any} set @param {number} dataIdx @param {number} cutIdx @returns {{ data: any, cut: any } | null} */
function resolveSpriteCut(set, dataIdx, cutIdx) {
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx] ?? null;
  return data && cut ? { data, cut } : null;
}

/** Build a frame plan + drawable map for one sprite cut (null on missing asset). */
function buildScaledFramePlan(assets, setNo, dataIdx, cutIdx, pt) {
  const set = resolveSpriteSet(assets, setNo);
  const entry = set ? resolveSpriteCut(set, dataIdx, cutIdx) : null;
  if (!entry) return null;
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, entry.cut, { set: setNo, dataUnknown1: entry.data.unknown1 ?? 0 }));
  const frame = cutPlan ? set.frames?.[cutPlan.frameIdx] : null;
  if (!cutPlan || !frame) return null;
  const built = collectFrameImages(frame, assets, setNo);
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit, pt, extra: cutPlan.cutExtra, images: built.images,
  });
  return framePlan ? { framePlan, drawables: built.drawables } : null;
}

/** Emit canonical `sprite` trace ops for one planned frame. */
function emitScaledFrameOps(arg, setNo, dataIdx, cutIdx, framePlan, clip) {
  if (typeof arg?.traceSink !== 'function') return;
  const formId = arg?.form?.formId ?? WORLDMAP_FORM_ID;
  for (const part of framePlan.parts) {
    if (part.fx && part.fx.alpha <= 0) continue;
    const box = scaledPartBox(part);
    const alpha01 = (Number.isFinite(part.fx?.alpha) ? part.fx.alpha : 100) / 100;
    arg.traceSink({
      kind: 'sprite', formId, setNo, dataIdx, cutIdx, imgNo: part.image,
      x: box.x, y: box.y, w: box.w, h: box.h,
      srcRect: [0, 0, box.srcW, box.srcH],
      alpha: cflUiAlphaByte(alpha01),
      blend: cflUiBlendMode(part.fx?.blend),
      flip: Boolean(part.flip),
      clip: [...clip],
    });
  }
}

/** Plan, paint, and emit canonical `sprite` ops honoring FX scale geometry. */
function paintScaledSprite(arg, setNo, dataIdx, cutIdx, pt, clip) {
  const built = buildScaledFramePlan(arg?.assets, setNo, dataIdx, cutIdx, pt);
  if (!built) return;
  if (arg?.ctx && typeof arg.ctx.drawImage === 'function') {
    paintRoP5Frame(arg.ctx, built.framePlan, { image: (i) => built.drawables.get(i) ?? null });
  }
  emitScaledFrameOps(arg, setNo, dataIdx, cutIdx, built.framePlan, clip);
}

/** Paint + emit one `IMG 465` location pin image centered at `(sx, sy)`. */
function paintPinImage(arg, sx, sy, iconType, isSelected, clip) {
  const clamped = Math.max(0, Math.min(4, iconType));
  const imgNo = isSelected ? 5 + clamped : clamped;
  const entry = resolveImage(arg?.assets, PIN_IMG_SET, imgNo, false);
  const w = posOr(entry?.w, ROP5_WORLDMAP_PIN_IMG_SIZE);
  const h = posOr(entry?.h, ROP5_WORLDMAP_PIN_IMG_SIZE);
  const x = Math.round(sx - w / 2);
  const y = Math.round(sy - h / 2);
  if (entry?.drawable && typeof arg?.ctx?.drawImage === 'function') {
    arg.ctx.drawImage(entry.drawable, x, y, w, h);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image', formId: arg?.form?.formId ?? WORLDMAP_FORM_ID,
    setNo: PIN_IMG_SET, imgNo, x, y, w, h, srcRect: [0, 0, w, h],
    alpha: cflUiAlphaByte(1), blend: cflUiBlendMode(null), flip: false, clip: [...clip],
  });
}

/** Compute nameplate rect around pin `(sx, sy)` matching `__DrawMapLocationIcon 0x17a998`. */
function computeNameplateRect(ctx, label, sx, sy, dir) {
  const font = ROP5_FONT_SLOTS.slot1;
  const measured = measureRop5Text(ctx, label, font);
  const textW = Number.isFinite(measured) && measured > 0 ? Math.round(measured) : 0;
  const w = textW > 0 ? textW + NAMEPLATE_OUTLINE_SLACK + NAMEPLATE_PAD : NAMEPLATE_PAD;
  const fontH = Math.max(SLOT1_NATIVE_LINE_H, font.height);
  const h = fontH + NAMEPLATE_PAD;
  const half = ROP5_WORLDMAP_PIN_IMG_SIZE / 2;
  if (dir === 0) return { x: Math.round(sx - w / 2), y: Math.round(sy - half - h), w, h, fontH };
  if (dir === 1) return { x: Math.round(sx - w / 2), y: Math.round(sy + half), w, h, fontH };
  if (dir === 2) return { x: Math.round(sx - half - w), y: Math.round(sy - h / 2), w, h, fontH };
  return { x: Math.round(sx + half), y: Math.round(sy - h / 2), w, h, fontH };
}

/** Paint + emit one location nameplate black box and Slot-1 label text. */
function paintNameplate(arg, loc, sx, sy, isSelected, clip) {
  if (!loc.label) return;
  const plate = computeNameplateRect(arg?.ctx, loc.label, sx, sy, loc.dir);
  const fill = isSelected ? SELECTED_TEXT_COLOR : UNSELECTED_TEXT_COLOR;
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.fillRect === 'function') {
    ctx.fillStyle = LABEL_OUTLINE_COLOR;
    ctx.fillRect(plate.x, plate.y, plate.w, plate.h);
  }
  const formId = arg?.form?.formId ?? WORLDMAP_FORM_ID;
  arg?.traceSink?.({
    kind: 'rect', formId,
    box: [plate.x, plate.y, plate.w, plate.h],
    color: LABEL_OUTLINE_COLOR,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip: [...clip],
  });
  const font = ROP5_FONT_SLOTS.slot1;
  if (ctx && typeof ctx.fillText === 'function') {
    paintRop5TextBlock(ctx, {
      text: loc.label, font,
      x: plate.x, y: plate.y, w: plate.w, h: plate.h,
      align: 'center', valign: 'middle',
      fill, outline: LABEL_OUTLINE_COLOR, strokeWidth: 2, clip: false,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const anchorX = Math.round(plate.x + plate.w / 2);
  const anchorY = Math.round(plate.y + plate.h / 2);
  const textBox = cflUiAnchoredBox([anchorX, anchorY, plate.w, plate.h], 'center', 'middle');
  arg.traceSink({
    kind: 'text', formId,
    text: loc.label,
    box: textBox,
    align: ALIGN_CENTER_BOTH,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: plate.fontH,
    baselineOffset: SLOT1_NATIVE_BASELINE,
    color: fill,
    outlineColor: LABEL_OUTLINE_COLOR,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip: [...clip],
    wrappedLines: [loc.label],
  });
}

/** Paint opaque black Form 35 base rect. */
function paintBlackBase(arg, view, clip, alpha = 1) {
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const prev = arg.ctx.globalAlpha;
    arg.ctx.globalAlpha = alpha;
    arg.ctx.fillStyle = '#000000';
    arg.ctx.fillRect(0, 0, view.width, view.height);
    arg.ctx.globalAlpha = prev;
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? WORLDMAP_FORM_ID,
    box: [0, 0, view.width, view.height],
    color: '#000000',
    alpha: cflUiAlphaByte(alpha),
    blend: cflUiBlendMode(null),
    clip: [...clip],
  });
}

/** Inherit parent panel clip onto Form 35 vignette/rail/arrow sprite leaves. */
function syncSpriteClips(form) {
  const surfaceClip = cflUiClipRect(null, form);
  const visit = (nodes) => {
    for (const ctrl of nodes ?? []) {
      if (ctrl.kind === 3 && ctrl.parent?.rect) {
        ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
      }
      if (ctrl.children?.length) visit(ctrl.children);
    }
  };
  visit(form.roots);
}

/** Compute edge-arrow rect in live viewport pixels. */
function arrowRectOf(spec, view) {
  if (spec.dir === 'up') {
    return { x: Math.max(0, Math.floor((view.width + 1 - spec.w) / 2)), y: 0, w: spec.w, h: spec.h };
  }
  if (spec.dir === 'down') {
    return { x: Math.max(0, Math.floor((view.width + 1 - spec.w) / 2)), y: Math.max(0, view.height - 75 - spec.h), w: spec.w, h: spec.h };
  }
  const x = spec.dir === 'left' ? 0 : Math.max(0, view.width - spec.w);
  return { x, y: Math.max(0, Math.trunc(view.height / 2) - 76), w: spec.w, h: spec.h };
}

/** Whether a directional edge arrow should be visible for current camera bounds. */
function isArrowVisible(dir, cam, panned) {
  if (dir === 'up') return panned && cam.camY > 0;
  if (dir === 'down') return panned && cam.camY < cam.maxY;
  if (dir === 'left') return cam.camX > 0;
  return cam.camX < cam.maxX;
}

/** Advance dynamic indicator sprite controls without mutating draw state. */
/** Draw-driven staging for SetWorldMapParam's guided destination. */
function createTour(state, view, opt) {
  const goal = state.entries.find((e) => e.goal);
  if (!opt.autoPan || !goal) return null;
  const target = initialCameraFor(state.entries, goal.index, view, state.worldW, state.worldH);
  const glide = createRoP5MapGlide({ camX: state.camX, camY: state.camY }, target);
  const tour = {
    phase: 'music', age: 0, mapCut: 0, highlightAge: -1, cardY: -200,
    enter(phase) { this.phase = phase; this.age = 0; },
    advance(lookup) {
      this.age += 1;
      const length = (set, data, fallback) => resolveSpriteSet(lookup, set)?.spriteDatas?.[data]?.cuts?.length || fallback;
      this.mapCut = (this.mapCut + 1) % length(MAP_SET, 0, 90);
      if (this.phase === 'music' && this.age > 6) {
        opt.onEntryMusic?.();
        this.enter('current');
        this.mapCut = 0;
      } else if (this.phase === 'current' && this.age >= 9) {
        this.enter('glide');
        this.mapCut = 0;
      }
      if (this.phase === 'glide') {
        const { camX, camY, arrived } = glide();
        state.camX = camX;
        state.camY = camY;
        if (arrived) this.enter('arrive');
      } else if (this.phase === 'arrive') {
        const intro = length(CHROME_SET, 16, 18);
        if (this.age === intro - 1) state.showRail = true;
        if (this.age >= intro) this.enter('ready');
      } else if (this.phase === 'leave' && this.age > length(CHROME_SET, 17, 10)) {
        this.enter('fade');
      }
      if (state.selected >= 0) {
        this.highlightAge += 1;
        this.cardY = this.cardY < -20 ? this.cardY + 20 : Math.min(0, this.cardY + Math.max(2, Math.ceil(-this.cardY * 0.4)));
      }
    },
  };
  return tour;
}

function arrowToPin(state, cam, view, dir) {
  return state.entries.some((pin) => {
    const x = pin.x - cam.camX;
    const y = pin.y - cam.camY;
    if (dir === 'left') return x < 0;
    if (dir === 'right') return x >= view.width;
    if (dir === 'up') return y < 0;
    return y >= view.height;
  });
}

function paintDestinationPrompt(arg, text) {
  if (!text) return;
  const { x, y, w, h } = arg.sender.rect;
  const font = ROP5_FONT_SLOTS.slot0.big;
  const fill = '#b7b7b7';
  if (arg.ctx?.fillText) {
    paintRop5TextBlock(arg.ctx, { text, font, x, y, w, h, fill, outline: LABEL_OUTLINE_COLOR, align: 'center', valign: 'middle' });
  }
  if (!arg.traceSink) return;
  const styledRuns = parseStyledRuns(text);
  arg.traceSink({
    kind: 'text', formId: arg.form.formId, text, styledRuns,
    box: cflUiAnchoredBox([x + (w >> 1), y + (h >> 1), w, h], 'center', 'middle'), align: ALIGN_CENTER_BOTH,
    fontSlot: font.id, fontSize: font.size, lineHeight: font.height, baselineOffset: font.baselineOffset,
    color: fill, outlineColor: LABEL_OUTLINE_COLOR, alpha: 255, blend: cflUiBlendMode(null),
    clip: cflUiClipRect(arg.clip ?? arg.sender, arg.form),
    wrappedLines: [styledRuns.map((run) => run.text).join('')],
  });
}

function stepDynamicSprites(dyn, state, tickCount, spriteLookup) {
  if (tickCount > state.settleTicks) {
    dyn.currentPulse.processTick(spriteLookup);
    dyn.currentMark.processTick(spriteLookup);
  }
  if (state.selected >= 0) dyn.selectedHalo.processTick(spriteLookup);
  if (state.entries.some((e) => e.goal)) {
    dyn.goalPin.processTick(spriteLookup);
    dyn.goalLoop.processTick(spriteLookup);
  }
}

/** Resolve current pin index from explicit `current` flag or cursor slot. */
function resolveCurrentIndex(entries, cursor) {
  const flagged = entries.find((e) => e.current);
  if (flagged) return flagged.index;
  if (Number.isInteger(cursor)) {
    const byIdx = entries.find((e) => e.index === cursor) ?? entries.find((e) => e.loc === cursor);
    if (byIdx) return byIdx.index;
  }
  return -1;
}

/** Paint goal and current-pin pulse layers beneath the pin icon. */
function paintIndicatorsUnder(arg, loc, isCurrent, onscreen, pt, dyn, clip) {
  if (loc.goal) {
    paintScaledSprite(arg, CHROME_SET, 15, dyn.goalPin.anim?.cutIdx ?? 0, pt, clip);
    paintScaledSprite(arg, CHROME_SET, 16, dyn.goalLoop.anim?.cutIdx ?? 0, pt, clip);
  }
  if (isCurrent && onscreen) {
    paintScaledSprite(arg, CHROME_SET, 22, dyn.currentPulse.anim?.cutIdx ?? 0, pt, clip);
  }
}

/** Paint current-pin mark and selected halo above the pin icon. */
function paintIndicatorsOver(arg, isCurrent, isSelected, onscreen, pt, dyn, clip) {
  if (isCurrent) {
    const dataIdx = onscreen ? 19 : 18;
    const ctrl = onscreen ? dyn.currentMark : dyn.currentRestMark;
    paintScaledSprite(arg, CHROME_SET, dataIdx, ctrl.anim?.cutIdx ?? 0, pt, clip);
  }
  if (isSelected) {
    paintScaledSprite(arg, CHROME_SET, 21, dyn.selectedHalo.anim?.cutIdx ?? 0, pt, clip);
  }
}

/** Paint one location's indicator stack, pin icon, halo, and nameplate. */
function paintOneLocation(arg, loc, ctxInfo) {
  const { cam, view, currentIdx, selectedIdx, dyn, clip, tour } = ctxInfo;
  const sx = Math.round(loc.x - cam.camX);
  const sy = Math.round(loc.y - cam.camY);
  const pt = { x: sx, y: sy };
  const isCurrent = currentIdx >= 0 && loc.index === currentIdx;
  const isSelected = selectedIdx >= 0 && loc.index === selectedIdx;
  const onscreen = sx >= 0 && sx < view.width && sy >= 0 && sy < view.height;
  if (tour) {
    if (isCurrent && (onscreen || tour.phase === 'arrive')) {
      paintScaledSprite(arg, CHROME_SET, 22, tour.phase === 'arrive' ? tour.age + 1 : dyn.currentPulse.anim.cutIdx, pt, clip);
    }
    if (isSelected) paintScaledSprite(arg, CHROME_SET, 21, dyn.selectedHalo.anim.cutIdx, pt, clip);
  } else paintIndicatorsUnder(arg, loc, isCurrent, onscreen, pt, dyn, clip);
  paintPinImage(arg, sx, sy, loc.iconType, isSelected, clip);
  paintIndicatorsOver(arg, isCurrent, !tour && isSelected, onscreen, pt, dyn, clip);
  if (tour && loc.goal) {
    if (tour.phase === 'arrive') paintScaledSprite(arg, CHROME_SET, 16, tour.age, pt, clip);
    if (tour.phase === 'ready') paintScaledSprite(arg, CHROME_SET, 15, dyn.goalPin.anim.cutIdx, pt, clip);
    if (tour.phase === 'leave') paintScaledSprite(arg, CHROME_SET, 17, tour.age - 1, pt, clip);
  }
  paintNameplate(arg, loc, sx, sy, isSelected, clip);
}

/** Apply boolean flag keys onto WorldMap adapter state. */
function applyFlagPatch(state, p) {
  for (const key of ['panned', 'showRail', 'cardShown', 'closeEnabled']) {
    if (key in p) state[key] = Boolean(p[key]);
  }
}

/** Apply camera patch (explicit coordinates or recenter on cursor). */
function applyCameraPatch(state, p, view) {
  if ('camX' in p || 'camY' in p) {
    const next = clampCam(p.camX ?? state.camX, p.camY ?? state.camY, view, state.worldW, state.worldH);
    state.camX = next.camX;
    state.camY = next.camY;
    return;
  }
  if (('entries' in p || 'cursor' in p) && !state.panned) {
    const next = initialCameraFor(state.entries, state.cursor, view, state.worldW, state.worldH);
    state.camX = next.camX;
    state.camY = next.camY;
  }
}

/** Apply a partial state patch onto WorldMap state. */
function applyStatePatch(state, patch, view) {
  const p = patch && typeof patch === 'object' ? patch : {};
  if ('worldW' in p) state.worldW = posOr(p.worldW, state.worldW);
  if ('worldH' in p) state.worldH = posOr(p.worldH, state.worldH);
  if ('pins' in p) state.pins = p.pins ?? null;
  if ('entries' in p || 'pins' in p) state.entries = normalizeEntries(p.entries ?? state.entries, state.pins);
  if ('cursor' in p && Number.isInteger(p.cursor)) state.cursor = p.cursor;
  if ('settleTicks' in p && Number.isFinite(p.settleTicks)) state.settleTicks = Math.max(0, Math.trunc(p.settleTicks));
  applyFlagPatch(state, p);
  if ('selected' in p) state.selected = findPinIndex(state.entries, p.selected);
  applyCameraPatch(state, p, view);
}

/**
 * Create an in-game WorldMap adapter (Form 35, `1_34.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_34.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   entries?: any[],
 *   pins?: any,
 *   cursor?: number,
 *   selected?: number | string | null,
 *   camX?: number,
 *   camY?: number,
 *   worldW?: number,
 *   worldH?: number,
 *   panned?: boolean,
 *   settleTicks?: number,
 *   autoPan?: boolean,
 *   destinationPrompt?: string,
 *   onEntryMusic?: () => void,
 *   showRail?: boolean,
 *   cardShown?: boolean,
 *   closeEnabled?: boolean,
 *   onSelectPin?: ((arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
 *   onClose?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: any) => void,
 *   getState: () => any,
 *   setSelectedPin: (pinRef: any) => void,
 * }}
 */
export function createCflUiWorldMapForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: resolveFormId(parsedForm, o),
  });
  const appearDone = new Set();
  const dyn = {
    currentPulse: makeDynamicSprite(CHROME_SET, 22, 0),
    currentMark: makeDynamicSprite(CHROME_SET, 19, 0),
    currentRestMark: makeDynamicSprite(CHROME_SET, 18, 0),
    selectedHalo: makeDynamicSprite(CHROME_SET, 21, 0),
    goalPin: makeDynamicSprite(CHROME_SET, 15, 0),
    goalLoop: makeDynamicSprite(CHROME_SET, 16, 0),
  };
  ensurePlaying(dyn.currentPulse);
  ensurePlaying(dyn.currentMark);
  ensurePlaying(dyn.selectedHalo);
  ensurePlaying(dyn.goalPin);
  ensurePlaying(dyn.goalLoop);

  const view0 = viewSizeOf(form);
  const worldW0 = posOr(o.worldW, o.autoPan ? ROP5_WORLDMAP_CONTENT.width : ROP5_WORLDMAP_WORLD_W);
  const worldH0 = posOr(o.worldH, o.autoPan ? ROP5_WORLDMAP_CONTENT.height : ROP5_WORLDMAP_WORLD_H);
  const entries0 = normalizeEntries(o.entries, o.pins);
  const cursor0 = Number.isInteger(o.cursor) ? o.cursor : 0;
  const initCam = Number.isFinite(o.camX) || Number.isFinite(o.camY)
    ? clampCam(o.camX ?? 0, o.camY ?? 0, view0, worldW0, worldH0)
    : initialCameraFor(entries0, cursor0, view0, worldW0, worldH0);

  /** @type {any} */
  const state = {
    entries: entries0,
    pins: o.pins ?? null,
    cursor: cursor0,
    selected: findPinIndex(entries0, o.selected),
    camX: initCam.camX,
    camY: initCam.camY,
    worldW: worldW0,
    worldH: worldH0,
    panned: Boolean(o.panned),
    settleTicks: Number.isFinite(o.settleTicks) ? Math.max(0, Math.trunc(o.settleTicks)) : DEFAULT_SETTLE_TICKS,
    showRail: Boolean(o.showRail),
    cardShown: Boolean(o.cardShown),
    closeEnabled: Boolean(o.closeEnabled),
  };
  const tour = createTour(state, view0, o);
  const arrows = new Map();
  let tickCount = 0;

  const currentCam = () => clampCam(state.camX, state.camY, viewSizeOf(form), state.worldW, state.worldH);

  const syncAppearVisibility = (appearReg, idleReg, enabled, loopIdle) => {
    const appearCtrl = form.controlByReg(appearReg);
    const idleCtrl = form.controlByReg(idleReg);
    if (!enabled) {
      setHidden(appearCtrl, true);
      setHidden(idleCtrl, true);
      stopPlaying(appearCtrl);
      stopPlaying(idleCtrl);
      return;
    }
    const done = appearDone.has(appearReg);
    setHidden(appearCtrl, done);
    setHidden(idleCtrl, !done);
    if (!done) {
      ensurePlaying(appearCtrl);
      stopPlaying(idleCtrl);
    } else if (loopIdle) {
      ensurePlaying(idleCtrl);
    } else {
      stopPlaying(idleCtrl);
    }
  };

  const syncVisibility = () => {
    const cam = currentCam();
    setSelfHit(form.controlByReg(BG_REG), true);
    if (!tour || arrows.get('rail') !== state.showRail) {
      syncAppearVisibility(RAIL_APPEAR_REG, RAIL_IDLE_REG, state.showRail, false);
      arrows.set('rail', state.showRail);
    }
    setHidden(form.controlByReg(RAIL_CLOSE_REG), true);
    setHidden(form.controlByReg(RAIL_TEXT_REG), !state.showRail);
    setHidden(form.controlByReg(INFO_PANEL_REG), !(state.cardShown && state.selected >= 0));
    setHidden(form.controlByReg(HIGHEST_LAYER_REG), !state.closeEnabled);
    for (const spec of ARROW_GROUPS) {
      if (tour) {
        const show = arrowToPin(state, cam, viewSizeOf(form), spec.dir);
        const was = arrows.get(spec.dir);
        if (was === show) continue;
        arrows.set(spec.dir, show);
        const close = form.controlByReg(spec.close);
        setHidden(close, !was || show);
        if (was && !show) ensurePlaying(close);
        appearDone.delete(spec.appear);
        syncAppearVisibility(spec.appear, spec.idle, show, true);
        continue;
      }
      setHidden(form.controlByReg(spec.close), true);
      syncAppearVisibility(spec.appear, spec.idle, isArrowVisible(spec.dir, cam, state.panned), false);
    }
  };

  const wireAppearPair = (appearReg, idleReg) => {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      setHidden(idleCtrl, false);
      if (tour && idleReg !== RAIL_IDLE_REG) ensurePlaying(idleCtrl);
      else stopPlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  };

  wireAppearPair(RAIL_APPEAR_REG, RAIL_IDLE_REG);
  for (const spec of ARROW_GROUPS) {
    wireAppearPair(spec.appear, spec.idle);
    if (tour) form.setEventHandler(spec.close, CFL_UI_EVENT.SPRITE_END, () => {
      setHidden(form.controlByReg(spec.close), true);
      return true;
    });
  }

  form.setEventHandler(BG_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    const view = viewSizeOf(form);
    const cam = currentCam();
    const clip = cflUiClipRect(arg?.clip ?? null, form);
    paintBlackBase(arg, view, clip);
    if (tour?.phase === 'music') return false;
    paintScaledSprite(arg, MAP_SET, 0, tour?.mapCut ?? 0, { x: Math.round(-cam.camX), y: Math.round(-cam.camY) }, clip);
    if (tour?.phase === 'fade') return false;
    const ordered = [...state.entries].sort((a, b) => a.loc - b.loc);
    const ctxInfo = {
      cam,
      view,
      currentIdx: resolveCurrentIndex(state.entries, state.cursor),
      selectedIdx: state.selected,
      tour,
      dyn,
      clip,
    };
    for (const loc of ordered) paintOneLocation(arg, loc, ctxInfo);
    return false;
  });

  form.setEventHandler(RAIL_TEXT_REG, CFL_UI_EVENT.DRAW, (arg) => {
    if (arg?.stage === 1 && appearDone.has(RAIL_APPEAR_REG)) paintDestinationPrompt(arg, o.destinationPrompt);
    return false;
  });
  form.setEventHandler(HIGHEST_LAYER_REG, CFL_UI_EVENT.DRAW, (arg) => {
    if (arg?.stage === 1 && tour?.phase === 'fade') {
      paintBlackBase(arg, viewSizeOf(form), cflUiClipRect(arg.clip, form), Math.min(1, tour.age / 10));
    }
    return false;
  });
  form.setEventHandler(INFO_PANEL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || !state.cardShown || state.selected < 0) return false;
    const sel = state.entries.find((e) => e.index === state.selected);
    if (!sel) return false;
    const clip = cflUiClipRect(arg?.clip ?? null, form);
    paintScaledSprite(arg, sel.pinSpriteSet, 0, 0, { x: 0, y: tour?.cardY ?? 0 }, clip);
    return false;
  });

  const handleArrowTap = (x, y) => {
    const view = viewSizeOf(form);
    const cam = currentCam();
    for (const spec of ARROW_GROUPS) {
      if (!isArrowVisible(spec.dir, cam, state.panned)) continue;
      const r = arrowRectOf(spec, view);
      if (x < r.x || x >= r.x + r.w || y < r.y || y >= r.y + r.h) continue;
      const next = clampCam(
        state.camX + spec.dx * ROP5_WORLDMAP_PAN_STEP,
        state.camY + spec.dy * ROP5_WORLDMAP_PAN_STEP,
        view,
        state.worldW,
        state.worldH,
      );
      state.camX = next.camX;
      state.camY = next.camY;
      state.panned = true;
      syncVisibility();
      return true;
    }
    return false;
  };

  const handlePinTap = (arg, x, y) => {
    const cam = currentCam();
    const half = ROP5_WORLDMAP_PIN_IMG_SIZE;
    let target = Number.isInteger(arg?.pinIndex)
      ? state.entries.find((e) => e.index === arg.pinIndex) ?? null
      : null;
    if (!target && Number.isFinite(x) && Number.isFinite(y)) {
      for (let i = state.entries.length - 1; i >= 0; i -= 1) {
        const loc = state.entries[i];
        const sx = Math.round(loc.x - cam.camX);
        const sy = Math.round(loc.y - cam.camY);
        if (x >= sx - half && x < sx + half && y >= sy - half && y < sy + half) {
          target = loc;
          break;
        }
      }
    }
    if (!target || (tour && !target.unlocked)) return false;
    const payload = {
      index: target.index,
      loc: target.loc,
      mapNo: target.mapNo,
      second: target.second,
      entry: { ...target },
      regIndex: BG_REG,
    };
    if (state.selected === target.index) {
      tour?.enter('leave');
      if (typeof o.onConfirm === 'function') o.onConfirm(payload);
    } else {
      state.selected = target.index;
      if (tour) {
        state.cardShown = true;
        tour.cardY = -200;
        tour.highlightAge = -1;
      }
      ensurePlaying(dyn.selectedHalo);
      if (typeof o.onSelectPin === 'function') o.onSelectPin(payload);
      syncVisibility();
    }
    return true;
  };

  form.setEventHandler(BG_REG, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    const x = Number(arg?.x);
    const y = Number(arg?.y);
    if (Number.isFinite(x) && Number.isFinite(y) && handleArrowTap(x, y)) return true;
    return handlePinTap(arg, x, y);
  });

  form.setEventHandler(HIGHEST_LAYER_REG, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    if (typeof o.onClose === 'function') o.onClose({ reason: 'close', regIndex: HIGHEST_LAYER_REG });
    return true;
  });

  if (tour) {
    let drag = null;
    bindCflUiContact(form, BG_REG, ({ phase, x, y }) => {
      // Input is captured but cannot interrupt MoveToGoalLocation.
      if (tour.phase !== 'ready') { drag = null; return; }
      if (phase === 'press') drag = { x, y, ...currentCam() };
      else if (drag) {
        const next = rop5WorldMapDragStep(drag, x, y, {
          ...viewSizeOf(form), worldW: state.worldW, worldH: state.worldH,
        });
        if (!next) { drag = null; return; }
        drag = next.drag;
        if (next.moved) {
          state.camX = next.camX;
          state.camY = next.camY;
          state.panned = true;
        } else if (phase === 'release') handlePinTap(null, x, y);
        if (phase === 'release') drag = null;
      }
    });
    form.presentationTick = (lookup) => {
      tour.advance(lookup);
      if (tour.phase === 'fade') state.closeEnabled = true;
      if (tour.phase !== 'music' && tour.age > 0) {
        dyn.currentPulse.processTick(lookup);
        dyn.currentMark.processTick(lookup);
        if (tour.phase === 'ready') dyn.goalPin.processTick(lookup);
      }
      if (tour.highlightAge > 0) dyn.selectedHalo.processTick(lookup);
      syncVisibility();
    };
  }

  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup, present = true) => {
    const treeAdvanced = baseProcessTick(spriteLookup);
    tickCount += 1;
    if (tour) {
      if (present) form.presentationTick(spriteLookup);
    } else stepDynamicSprites(dyn, state, tickCount, spriteLookup);
    return treeAdvanced;
  };

  const applyPatch = (patch) => {
    applyStatePatch(state, patch, viewSizeOf(form));
    syncVisibility();
  };

  syncSpriteClips(form);
  syncVisibility();

  return {
    form,
    setState: applyPatch,
    getState() {
      const cam = currentCam();
      return {
        entries: state.entries.map((e) => ({ ...e })),
        cursor: state.cursor,
        selected: state.selected,
        camX: cam.camX,
        camY: cam.camY,
        maxX: cam.maxX,
        maxY: cam.maxY,
        worldW: state.worldW,
        worldH: state.worldH,
        panned: state.panned,
        settleTicks: state.settleTicks,
        tickCount,
        showRail: state.showRail,
        cardShown: state.cardShown,
        closeEnabled: state.closeEnabled,
      };
    },
    setSelectedPin(pinRef) {
      state.selected = findPinIndex(state.entries, pinRef);
      if (state.selected >= 0) ensurePlaying(dyn.selectedHalo);
      syncVisibility();
    },
  };
}
