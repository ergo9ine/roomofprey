// @ts-check
/**
 * Pure Draw-List IR planners for the seven Pack 1 minigames (IDs 0..6).
 *
 * Promoted verbatim to the Classic platform core (schema, owner, and
 * draw-list output unchanged); only relative imports moved.
 *
 * Each planner converts an existing pure draw list from
 * `src/minigames/*.js` (plus its decoded art) into plain frozen
 * `rop1-draw-list/1` ops in the original canvas painter order, so the
 * fb565 executor can rasterise the same frame the canvas painters drew.
 * No DOM/Canvas globals are touched here; `createMiniFb565Surface` is
 * the only entry point that receives a caller-supplied canvas, and the
 * framebuffer/shim/presenter implementations are injected by the host
 * (this module never imports a sibling fb565 implementation).
 */

import { miniBackgroundPlan } from '../../domain/minigames/compose.js';
import { popupTextFor } from '../../domain/minigames/constants.js';
import {
  buildPopupDrawList,
  layoutMiniPopupText,
  POPUP_FILL_ALPHA_BYTE,
  POPUP_OUTLINE_RGB,
} from '../../domain/minigames/popup.js';
import {
  WALL_BAND_B,
  WALL_BAND_G,
  WALL_BAND_R,
  WALL_BASE_H,
  WALL_BASE_W,
  WALL_BASE_X,
  WALL_BASE_Y,
  WALL_BORDER_RECTS,
  WALL_BORDER_RGB,
  WALL_CROP,
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
} from '../../domain/minigames/wall.js';
import { STEAM_ALPHA, STEAM_MIRROR_CHILD } from '../../domain/minigames/steam.js';
import {
  HUD_CHILD_DECO,
  HUD_CHILD_RULE,
  HUD_DECO_COUNT,
  HUD_DECO_DX,
  HUD_DECO_X0,
  HUD_DECO_Y,
  HUD_OUTER_BANDS,
  HUD_OUTER_LINES,
  HUD_OUTER_LINE_RGB,
  HUD_RULE_POS,
} from '../../../../platform/classic/native-hud.js';

const SCHEMA = 'rop1-draw-list/1';
const OWNER = 'rop1-minigame';
const BLACK_CSS = '#000';
const BLACK_RGB = Object.freeze([0, 0, 0]);

/**
 * @typedef {object} MiniDrawList
 * @property {string} schema
 * @property {string} owner
 * @property {string} tag
 * @property {readonly any[]} ops
 */

/** @type {WeakMap<object, any>} */
const miniSurfaces = new WeakMap();

/**
 * Frozen draw-list envelope; every op inside is frozen by its pusher.
 *
 * @param {string} tag
 * @param {any[]} ops
 * @returns {MiniDrawList}
 */
function frozenList(tag, ops) {
  return Object.freeze({
    schema: SCHEMA,
    owner: OWNER,
    tag,
    ops: Object.freeze(ops),
  });
}

/**
 * @param {readonly number[]} color
 * @returns {string}
 */
function cssRgb(color) {
  return `rgb(${color.join(',')})`;
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {string} color
 * @returns {Readonly<object>}
 */
function fillRectOp(x, y, w, h, color) {
  return Object.freeze({ op: 'fillRect', x, y, w, h, color });
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} alpha
 * @param {readonly number[]} color
 * @returns {Readonly<object>}
 */
function fillAlphaRectOp(x, y, w, h, alpha, color) {
  return Object.freeze({
    op: 'fillAlphaRect',
    x,
    y,
    w,
    h,
    alpha,
    color: Object.freeze([color[0], color[1], color[2]]),
  });
}

/**
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {any} [opts]
 * @returns {Readonly<object>}
 */
function blitOp(image, x, y, opts = {}) {
  return Object.freeze({
    op: 'blit',
    image,
    x,
    y,
    sx: opts.sx ?? 0,
    sy: opts.sy ?? 0,
    sw: opts.sw ?? null,
    sh: opts.sh ?? null,
    dw: opts.dw ?? null,
    dh: opts.dh ?? null,
    flipH: opts.flipH === true,
    flipV: opts.flipV === true,
    alpha: opts.alpha ?? 255,
    nativeAlpha: opts.nativeAlpha === true,
  });
}

/**
 * @param {any[]} out
 * @param {any} image
 * @param {number} x
 * @param {number} y
 * @param {any} [opts]
 * @returns {void}
 */
function pushBlit(out, image, x, y, opts = {}) {
  if (!image) return;
  out.push(blitOp(image, Math.round(x), Math.round(y), opts));
}

/**
 * First candidate that is neither undefined nor null, else the fallback.
 *
 * @param {any} fallback
 * @param {...any} candidates
 * @returns {any}
 */
function firstValue(fallback, ...candidates) {
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== null) return candidate;
  }
  return fallback;
}

/**
 * Source crop carried by one sprite part, when the part has one.
 *
 * @param {any} part
 * @returns {{ sx: any, sy: any, sw: any, sh: any }}
 */
function partCrop(part) {
  const crop = part?.crop;
  return {
    sx: firstValue(0, part?.sx, crop?.sx, crop?.x),
    sy: firstValue(0, part?.sy, crop?.sy, crop?.y),
    sw: firstValue(null, part?.sw, crop?.sw, crop?.w),
    sh: firstValue(null, part?.sh, crop?.sh, crop?.h),
  };
}

/**
 * Sprite parts (mirrors the canvas painters): origin + signed part offsets.
 *
 * @param {any[]} out
 * @param {any} images
 * @param {any} parts
 * @param {number} x
 * @param {number} y
 * @param {any} [opts]
 * @returns {void}
 */
function pushParts(out, images, parts, x, y, opts = {}) {
  if (!Array.isArray(parts)) return;
  const alpha = opts.alpha ?? 255;
  const nativeAlpha = opts.nativeAlpha === true;
  for (const part of parts) {
    const image = images?.[part.image];
    if (!image) continue;
    const crop = partCrop(part);
    pushBlit(out, image, x + (part.x ?? 0), y + (part.y ?? 0), { ...crop, alpha, nativeAlpha });
  }
}

/**
 * HUD child art by manifest index, with a named-object fallback.
 *
 * @param {any} hudUi
 * @param {number} index
 * @param {string} key
 * @returns {any}
 */
function hudChild(hudUi, index, key) {
  return hudUi?.[index] ?? hudUi?.[key] ?? null;
}

/**
 * Outer GameFrame bands (GameFrame_drawGameOutUI): black bands, gray
 * lines, then the deco ticks and rule bars when HUD art is present.
 */
/**
 * @param {any} hudUi
 * @returns {any[]}
 */
function outerOps(hudUi) {
  /** @type {any[]} */ const ops = [];
  for (const band of HUD_OUTER_BANDS) {
    ops.push(fillRectOp(band.x, band.y, band.w, band.h, BLACK_CSS));
  }
  const lineColor = cssRgb([HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB]);
  for (const line of HUD_OUTER_LINES) {
    ops.push(fillRectOp(line.x, line.y, line.w, line.h, lineColor));
  }
  const deco = hudChild(hudUi, HUD_CHILD_DECO, 'deco');
  if (deco) {
    for (let k = 0; k < HUD_DECO_COUNT; k += 1) {
      const x = HUD_DECO_X0 + k * HUD_DECO_DX;
      for (const y of HUD_DECO_Y) pushBlit(ops, deco, x, y);
    }
  }
  const rule = hudChild(hudUi, HUD_CHILD_RULE, 'rule');
  if (rule) {
    for (const pos of HUD_RULE_POS) pushBlit(ops, rule, pos.x, pos.y);
  }
  return ops;
}

/**
 * @param {any} [hudUi]
 * @returns {MiniDrawList}
 */
export function planMiniOuterBandsDrawList(hudUi = null) {
  return frozenList('mini-outer-bands', outerOps(hudUi));
}

/** 1px RGB(70,70,70) picture border (top/left/right/bottom rects). */
/**
 * @returns {any[]}
 */
function borderOps() {
  const color = cssRgb(WALL_BORDER_RGB);
  return WALL_BORDER_RECTS.map((rect) => fillRectOp(rect.x, rect.y, rect.w, rect.h, color));
}

/**
 * @returns {MiniDrawList}
 */
export function planMiniBorderDrawList() {
  return frozenList('mini-border', borderOps());
}

/**
 * ID0 cached background: 12 bands + center crop + alpha-150 dim.
 *
 * @param {any[]} ops
 * @param {any} originImg
 * @returns {void}
 */
function pushBandsBackground(ops, originImg) {
  for (let i = 0; i < 12; i += 1) {
    const color = cssRgb([WALL_BAND_R[i], WALL_BAND_G[i], WALL_BAND_B[i]]);
    ops.push(fillRectOp(0, i * 33, WALL_LOGICAL_W, i < 11 ? 33 : 37, color));
  }
  if (originImg) {
    pushBlit(ops, originImg, WALL_BASE_X, WALL_BASE_Y, {
      sx: WALL_CROP.sx,
      sy: WALL_CROP.sy,
      sw: WALL_CROP.w,
      sh: WALL_CROP.h,
      dw: WALL_BASE_W,
      dh: WALL_BASE_H,
    });
  }
  ops.push(fillAlphaRectOp(WALL_BASE_X, WALL_BASE_Y, WALL_BASE_W, WALL_BASE_H, 150, BLACK_RGB));
}

/**
 * Centered top-left for a raw origin image (images without dims sit at 0,0).
 *
 * @param {any} originImg
 * @returns {{ x: number, y: number }}
 */
function centeredOriginPos(originImg) {
  const w = originImg?.width ?? originImg?.naturalWidth ?? originImg?.w ?? 0;
  const h = originImg?.height ?? originImg?.naturalHeight ?? originImg?.h ?? 0;
  const iw = Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0;
  const ih = Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0;
  return {
    x: iw ? (WALL_LOGICAL_W - iw) >> 1 : 0,
    y: ih ? (WALL_LOGICAL_H - ih) >> 1 : 0,
  };
}

/**
 * IDs 1..6 cached background: black + centered raw map + alpha-150 dim.
 *
 * @param {any[]} ops
 * @param {any} originImg
 * @returns {void}
 */
function pushDimmedBackground(ops, originImg) {
  ops.push(fillRectOp(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H, BLACK_CSS));
  if (originImg) {
    const pos = centeredOriginPos(originImg);
    pushBlit(ops, originImg, pos.x, pos.y);
  }
  ops.push(fillAlphaRectOp(0, 0, WALL_LOGICAL_W, WALL_LOGICAL_H, 150, BLACK_RGB));
}

/**
 * Cached minigame background for one id (miniBackgroundPlan): the ID0
 * bands/crop form or the IDs 1..6 dimmed-map form, then the outer
 * GameFrame bands/lines/deco/rules and the picture border.
 *
 * @param {any} id
 * @param {any} [originImg]
 * @param {any} [hudUi]
 * @returns {MiniDrawList}
 */
export function planMiniBackgroundDrawList(id, originImg = null, hudUi = null) {
  const plan = miniBackgroundPlan(id);
  /** @type {any[]} */ const ops = [];
  if (plan.kind === 'bands') {
    pushBandsBackground(ops, originImg);
  } else {
    pushDimmedBackground(ops, originImg);
  }
  ops.push(...outerOps(hudUi), ...borderOps());
  return frozenList('mini-background', ops);
}

/**
 * ID0 wall frame (`buildWallDrawList`): broken-wall base child, six wall
 * sequences in draw order, active debris, then the hammer — all at
 * integer positions with signed part offsets applied.
 *
 * @param {any} wallDrawList
 * @param {any} art
 * @returns {MiniDrawList}
 */
export function planMiniWallDrawList(wallDrawList, art) {
  /** @type {any[]} */ const ops = [];
  if (!wallDrawList) return frozenList('mini-wall', ops);
  const wallImgs = art?.wallImgs ?? art?.wallImages ?? [];
  const hammerImgs = art?.hammerImgs ?? art?.hamImgs ?? art?.hammerImages ?? [];
  if (wallDrawList.base) {
    pushBlit(ops, art?.baseImg ?? hammerImgs[2], wallDrawList.base.x, wallDrawList.base.y);
  }
  for (const seg of wallDrawList.walls ?? []) {
    pushParts(ops, wallImgs, seg?.parts, seg?.x ?? 0, seg?.y ?? 0);
  }
  if (wallDrawList.debris) {
    pushParts(ops, wallImgs, wallDrawList.debris.parts, wallDrawList.debris.x, wallDrawList.debris.y);
  }
  if (wallDrawList.hammer) {
    pushParts(ops, hammerImgs, wallDrawList.hammer.parts, wallDrawList.hammer.x, wallDrawList.hammer.y);
  }
  return frozenList('mini-wall', ops);
}

/**
 * One steam part image: per-region groups, then a single region image.
 *
 * @param {any} source
 * @param {any} region
 * @param {any} imageIndex
 * @returns {any}
 */
function steamImageFor(source, region, imageIndex) {
  if (!Array.isArray(source)) return null;
  const perRegion = source[region];
  if (Array.isArray(perRegion)) return perRegion[imageIndex] ?? null;
  if (perRegion) return perRegion[imageIndex] ?? perRegion;
  return source[imageIndex] ?? null;
}

/**
 * @param {any} entry
 * @returns {any}
 */
function steamAlphaFor(entry) {
  if (Number.isFinite(entry?.alpha)) return entry.alpha;
  return STEAM_ALPHA[entry?.stage] ?? STEAM_ALPHA[0];
}

/**
 * ID1 steam frame (`buildSteamDrawList`): mirror child, six steam
 * patches in region order with their exact native byte alpha, then
 * the tool at the selection cursor.
 */
/**
 * @param {any} steamDrawList
 * @param {any} art
 * @returns {any}
 */
function steamMirrorImage(steamDrawList, art) {
  const source = art?.mirror;
  if (!Array.isArray(source)) return source ?? null;
  const child = steamDrawList.mirror?.child ?? STEAM_MIRROR_CHILD;
  return source[child] ?? source[0] ?? null;
}

/**
 * @param {any} art
 * @param {any} steamSource
 * @returns {any}
 */
function steamToolImages(art, steamSource) {
  if (art?.toolImgs) return art.toolImgs;
  if (art?.toolImg) return [art.toolImg];
  return Array.isArray(steamSource?.[6]) ? steamSource[6] : [];
}

/**
 * @param {any[]} ops
 * @param {any} steams
 * @param {any} steamSource
 * @returns {void}
 */
function pushSteamParts(ops, steams, steamSource) {
  for (const steam of steams) {
    if (!steam?.parts?.length) continue;
    const alpha = steamAlphaFor(steam);
    for (const part of steam.parts) {
      const image = steamImageFor(steamSource, steam.region, part.image);
      if (!image) continue;
      pushBlit(ops, image, (steam.x ?? 0) + (part.x ?? 0), (steam.y ?? 0) + (part.y ?? 0), {
        ...partCrop(part),
        alpha,
        nativeAlpha: true,
      });
    }
  }
}

/**
 * @param {any} steamDrawList
 * @param {any} art
 * @returns {MiniDrawList}
 */
export function planMiniSteamDrawList(steamDrawList, art) {
  /** @type {any[]} */ const ops = [];
  if (!steamDrawList) return frozenList('mini-steam', ops);
  const steamSource = art?.steamImgs ?? art?.steamPixels ?? [];
  if (steamDrawList.mirror) {
    pushBlit(ops, steamMirrorImage(steamDrawList, art), steamDrawList.mirror.x, steamDrawList.mirror.y);
  }
  pushSteamParts(ops, steamDrawList.steams ?? [], steamSource);
  if (steamDrawList.tool) {
    const toolImgs = steamToolImages(art, steamSource);
    pushParts(ops, toolImgs, steamDrawList.tool.parts, steamDrawList.tool.x, steamDrawList.tool.y);
  }
  return frozenList('mini-steam', ops);
}

/**
 * @param {any} art
 * @returns {any[]}
 */
function childImgs(art) {
  if (Array.isArray(art)) return art;
  return art?.imgs ?? art?.tiles ?? art?.kids ?? [];
}

/**
 * ID2 puzzle frame (`buildPuzzleDrawList`): base child, then tiles.
 *
 * @param {any} puzzleDrawList
 * @param {any} art
 * @returns {MiniDrawList}
 */
export function planMiniPuzzleDrawList(puzzleDrawList, art) {
  /** @type {any[]} */ const ops = [];
  if (!puzzleDrawList) return frozenList('mini-puzzle', ops);
  const imgs = childImgs(art);
  if (puzzleDrawList.base) {
    pushBlit(ops, imgs[puzzleDrawList.base.child ?? 0], puzzleDrawList.base.x, puzzleDrawList.base.y);
  }
  for (const tile of puzzleDrawList.tiles ?? []) {
    pushBlit(ops, imgs[tile.child ?? tile.value + 1], tile.x, tile.y);
  }
  return frozenList('mini-puzzle', ops);
}

/**
 * Slate pieces keep a drawable image beside their raster buffer.
 *
 * @param {any} value
 * @returns {any}
 */
function slateImage(value) {
  return value?.img ?? value ?? null;
}

/**
 * ID3 slate frame (`buildSlateDrawList`): base image, unselected layers,
 * the selected layer last, selector boxes, then the cancel art.
 *
 * @param {any} slateDrawList
 * @param {any} art
 * @returns {MiniDrawList}
 */
export function planMiniSlateDrawList(slateDrawList, art) {
  /** @type {any[]} */ const ops = [];
  if (!slateDrawList) return frozenList('mini-slate', ops);
  const imgs = childImgs(art);
  if (slateDrawList.base) {
    pushBlit(ops, slateImage(imgs[slateDrawList.base.child]), slateDrawList.base.x, slateDrawList.base.y);
  }
  for (const layer of slateDrawList.layers ?? []) {
    pushBlit(ops, slateImage(imgs[layer.child]), layer.x, layer.y);
  }
  for (const box of slateDrawList.boxes ?? []) {
    pushBlit(ops, slateImage(imgs[box.child]), box.x, box.y);
  }
  const cancelImg = slateImage(art?.cancelImg ?? art?.cancel);
  if (slateDrawList.cancel) {
    pushBlit(ops, cancelImg, slateDrawList.cancel.x, slateDrawList.cancel.y);
  }
  return frozenList('mini-slate', ops);
}

/**
 * ID4/5/6 lock frame (`buildLockDrawList`): base, digits, up/down arrows.
 *
 * @param {any} lockDrawList
 * @param {any} art
 * @returns {MiniDrawList}
 */
export function planMiniLockDrawList(lockDrawList, art) {
  /** @type {any[]} */ const ops = [];
  if (!lockDrawList) return frozenList('mini-lock', ops);
  const imgs = childImgs(art);
  if (lockDrawList.base) {
    pushBlit(ops, imgs[lockDrawList.base.child ?? 0], lockDrawList.base.x, lockDrawList.base.y);
  }
  for (const glyph of lockDrawList.glyphs ?? []) {
    pushBlit(ops, imgs[glyph.child ?? glyph.digit + 3], glyph.x, glyph.y);
  }
  if (lockDrawList.up) pushBlit(ops, imgs[lockDrawList.up.child ?? 1], lockDrawList.up.x, lockDrawList.up.y);
  if (lockDrawList.down) {
    pushBlit(ops, imgs[lockDrawList.down.child ?? 2], lockDrawList.down.x, lockDrawList.down.y);
  }
  return frozenList('mini-lock', ops);
}

/**
 * One popup line as a glyphs op. `layoutMiniPopupText` reports absolute
 * positions; the executor adds the op origin, so items stay relative
 * to the line origin here.
 *
 * @param {any} text
 * @param {any} line
 * @returns {Readonly<object>}
 */
function popupGlyphsOp(text, line) {
  const laid = layoutMiniPopupText(text, line.x, line.y, line.w);
  const items = Object.freeze(laid.map((glyph) => Object.freeze({
    ch: glyph.ch,
    x: glyph.x - line.x,
    y: glyph.y - line.y,
  })));
  return Object.freeze({
    op: 'glyphs',
    items,
    x: line.x,
    y: line.y,
    color: cssRgb(line.color),
  });
}

/**
 * Minigame popup in exact `paintMiniPopup` order: alpha-140 fill,
 * four outline bars, policy-aware text lines, then the down-arrow
 * (shifted up 1px when `frame % 6 === 1`). Returns null while the
 * session is in the interaction phase (`popup === -1`). The bitmap
 * font is an executor concern, so it is accepted for API symmetry and
 * not used at plan time.
 *
 * @param {any} snap
 * @param {{ font?: any, arrow?: any, frame?: number, policy?: any }} [opts]
 * @returns {MiniDrawList | null}
 */
export function planMiniPopupDrawList(snap, { font = null, arrow = null, frame = 0, policy = null } = {}) {
  void font;
  if (!snap || snap.popup === -1) return null;
  const drawList = /** @type {any} */ (buildPopupDrawList(snap));
  if (!drawList) return null;
  const { box } = drawList;
  /** @type {any[]} */ const ops = [];
  ops.push(fillAlphaRectOp(box.x, box.y, box.w, box.h, POPUP_FILL_ALPHA_BYTE, BLACK_RGB));
  const outline = cssRgb(POPUP_OUTLINE_RGB);
  ops.push(fillRectOp(box.x, box.y, box.w, 1, outline));
  ops.push(fillRectOp(box.x, box.y + box.h - 1, box.w, 1, outline));
  ops.push(fillRectOp(box.x, box.y + 1, 1, box.h - 2, outline));
  ops.push(fillRectOp(box.x + box.w - 1, box.y + 1, 1, box.h - 2, outline));
  for (const line of drawList.lines) {
    const text = popupTextFor(line.textId, policy);
    ops.push(popupGlyphsOp(text, line));
  }
  const arrowImg = arrow?.img ?? arrow;
  if (arrowImg) {
    const shift = frame % 6 === 1 ? 1 : 0;
    pushBlit(ops, arrowImg, drawList.arrow.x, drawList.arrow.y - shift);
  }
  return frozenList('mini-popup', ops);
}

/**
 * Per-canvas fb565 surface for one minigame canvas, with the
 * framebuffer class, context shim and presenter injected by the host.
 * Repeated calls for one canvas return the cached surface until
 * `dispose()` evicts it (and tears the presenter/framebuffer down).
 * Returns null while the native-565 presentation is disabled.
 *
 * @param {any} canvas
 * @param {{ enabled?: boolean, policy?: any, doc?: any, Fb565?: any, createContextShim?: any, createPresenter?: any }} [opts]
 * @returns {any}
 */
export function createMiniFb565Surface(canvas, {
  enabled = false,
  policy = null,
  doc = null,
  Fb565 = null,
  createContextShim = null,
  createPresenter = null,
} = {}) {
  if (!enabled || !canvas) return null;
  const cached = miniSurfaces.get(canvas);
  if (cached) return cached;
  if (typeof Fb565 !== 'function') {
    throw new TypeError('createMiniFb565Surface: Fb565 required');
  }
  if (typeof createContextShim !== 'function') {
    throw new TypeError('createMiniFb565Surface: createContextShim required');
  }
  const fb = new Fb565(canvas.width || 240, canvas.height || 400);
  const ctx = createContextShim(fb);
  const presenter = typeof createPresenter === 'function'
    ? createPresenter(canvas, { policy, doc })
    : null;
  let disposed = false;
  const surface = {
    kind: 'rop1-mini-fb565-surface',
    fb,
    ctx,
    presenter,
    raster: canvas,
    present() {
      if (disposed) return false;
      return presenter?.presentFb?.(fb) ?? false;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      miniSurfaces.delete(canvas);
      try { presenter?.dispose?.(); } catch { /* expected: presenter teardown is best-effort */ }
      try { fb?.dispose?.(); } catch { /* expected: fb teardown is best-effort */ }
    },
  };
  const cacheable = (typeof canvas === 'object' && canvas !== null) || typeof canvas === 'function';
  if (cacheable) miniSurfaces.set(canvas, surface);
  return surface;
}
