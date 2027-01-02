// @ts-check
/** Pure Draw-List IR planners for Pack-1 Title, Map, Scene/HUD/Dialogue/
 *  TitleBanner/Popup, Minimap, and Status rendering.
 *
 *  Every planner mirrors the exact paint order, geometry, alphas, and clip
 *  rules of `src/render/renderer.js` (including all `Approved ROP1-B*`
 *  sites) but emits plain frozen `rop1-draw-list/1` op objects instead of
 *  touching a Canvas2D context. No DOM/Canvas globals, no imports of the
 *  renderer: callers resolve assets first, then plan, then execute.
 */

import { applyAnchor } from '../primitives/anchors.js';
import { pack565Rgb } from '../primitives/rgb565.js';
import { NAMEBOX_FILL_ALPHA, popupNotice } from '../../render/scene.js';
import {
  HUD_CENTER_CLIP_H,
  HUD_CENTER_CLIP_Y,
  HUD_CENTER_CLIPS,
  HUD_CHILD_DECO,
  HUD_CHILD_LEFT_MAP,
  HUD_CHILD_RIGHT_MENU,
  HUD_CHILD_RULE,
  HUD_CHILD_SKIP,
  HUD_DECO_COUNT,
  HUD_DECO_DX,
  HUD_DECO_X0,
  HUD_DECO_Y,
  HUD_LEFT_LABEL,
  HUD_OUTER_BANDS,
  HUD_OUTER_LINE_RGB,
  HUD_OUTER_LINES,
  HUD_RIGHT_LABEL,
  HUD_RULE_POS,
  HUD_SKIP_LABEL,
  ROP1_HUD_DESCRIPTOR,
  TIMER_DIGIT_H,
  TIMER_DIGIT_W,
  TIMER_Y,
  centerBackingRows,
  leftBackingRows,
  rightBackingRows,
  timerDigitDraws,
} from '../../render/native-hud.js';
import { VIEWPORT, viewportGeometry, worldToScreen } from '../../render/viewport.js';
import { MINIMAP_DIMMER_ALPHA, minimapAddress } from '../../game/minimap.js';
import { getActivePatchPolicy } from '../contracts/patch-policy.js';

export const LOGICAL_WIDTH = 240;
export const LOGICAL_HEIGHT = 400;

/** Original minimap cancel art (MiniMap_Render 0x56598 calls
 *  GMenuFrame_drawCancel 0x3acc0): c/RPT1 child9, 20x20, drawn at
 *  (240,400) anchor 0x24 (right-bottom) so its top-left lands at
 *  (220,380). The inclusive touch zone x188..238/y368..398 is larger
 *  than the painted icon; never an HTML button or invented glyph. */
export const MINIMAP_CANCEL_ART = Object.freeze({
  record: 'c/RPT1',
  child: 9,
  x: 240,
  y: 400,
  anchor: 0x24,
  w: 20,
  h: 20,
});

/** Validate decoded cancel art shape before painting (pure). */
/**
 * @param {any} image
 * @returns {any}
 */
export function validateMinimapCancelArt(image) {
  if (!image || image.width !== MINIMAP_CANCEL_ART.w || image.height !== MINIMAP_CANCEL_ART.h) {
    throw new Error(
      `minimap cancel: c/RPT1[9] is ${image?.width}x${image?.height}, need ${MINIMAP_CANCEL_ART.w}x${MINIMAP_CANCEL_ART.h}`,
    );
  }
  return true;
}

/**
 * Focus-spotlight radius for a snapshot focus phase (drawMap spotlight:
 * DM_MaskShape 0x346d4 circular clip): persistent 'spot' holds radius 60
 * (0x4fbac..0x4fbe0); 'cancel' expands 60+30*(5-counter) over its 5-tick
 * state-11 run (0x4fc94..0x4fcd4); state-10 'hold' uses 60+20*counter
 * (0x4fcd8..0x4fd20). 'move' (camera still travelling, state 9) and unknown
 * phases draw no mask. Pure over the focus record for unit tests.
 * @param {any} focus
 * @returns {any}
 */
export function focusRadiusFor(focus) {
  if (!focus || typeof focus !== 'object') return null;
  if (focus.phase === 'spot') return 60;
  if (focus.phase === 'cancel' && Number.isInteger(focus.counter)) {
    return 60 + 30 * (5 - focus.counter);
  }
  if (focus.phase === 'hold' && Number.isInteger(focus.counter)) {
    return 60 + 20 * focus.counter;
  }
  return null;
}

export const FLASHLIGHT_RADII = Object.freeze([60, 59, 58, 59]);

/**
 * Native flashlight mask radius (drawMap 0x4fbe4..0x4fc88):
 * MainFrame frame counter % 4 ping-pong: 0->60, 1->59, 2->58, 3->59.
 * @param {any} frame
 * @returns {any}
 */
export function flashlightRadiusFor(frame) {
  return FLASHLIGHT_RADII[Math.abs(frame | 0) % 4];
}

/**
 * @param {any} policy
 * @returns {any}
 */
function resolvePaintPolicy(policy) {
  return policy ?? getActivePatchPolicy();
}

/**
 * @param {any} policy
 * @param {any} id
 * @param {any} site
 * @param {any} detail
 * @returns {any}
 */
function firePatch(policy, id, site, detail) {
  if (policy && typeof policy.patchFired === 'function') {
    policy.patchFired({ id, site, detail });
  }
}

/**
 * @param {any} policy
 * @param {any} nativeRgb565
 * @returns {any}
 */
function b268DividerFades(policy, nativeRgb565) {
  return nativeRgb565 === true && policy.isEnabled('ROP1-B268');
}

/**
 * @param {any} policy
 * @param {any} scaled
 * @param {any} alpha
 * @returns {any}
 */
function fireB268Divider(policy, scaled, alpha) {
  if (!scaled || alpha === 255) return;
  firePatch(policy, 'ROP1-B268', 'renderer.titleBannerPlan.dividerGray', {
    alpha,
    gray: Math.round(163 * alpha / 255),
  });
}

/**
 * @param {any} counter
 * @returns {any}
 */
function bannerSlideFor(counter) {
  if (counter >= 22) return -4 * (23 - counter);
  return counter >= 3 ? -8 : -4 * (5 - counter);
}

/**
 * @param {any} counter
 * @returns {any}
 */
function bannerBandAlpha(counter) {
  if (counter === 23 || counter === 1) return 50;
  return counter === 22 || counter === 2 ? 130 : 190;
}

/**
 * @param {any} counter
 * @returns {any}
 */
function bannerDecorAlpha(counter) {
  if (counter === 3 || counter === 21) return 50;
  return counter === 4 || counter === 20 ? 150 : 255;
}

/**
 * Map-title banner plan (EvetMgr_drawMapTitle 0x35dd0): the 31px band slides
 * 4px/frame on counters 22-23 (offset -4*(23-c)) and 1-2 (-4*(5-c)), holds
 * -8 for 3..21; band alpha is 50 on 23/1, 130 on 22/2, 190 otherwise.
 * Decorations (icon slot, two lines, bitmap title) paint only for 3..21
 * with color intensity 50 on 21/3, 150 on 20/4, 255 otherwise. Pack1 uses
 * _lcdG half-screen fields: bandY=200-31+slide, icon right edge x60,
 * lines at x66/x77 and opaque RGB(a,a,a) name at (86, bandY+15). Native x66
 * left line is scaled to round(163*a/255) per Approved ROP1-B268 (S04-01).
 * Map_drawMapTitle(1,x,y,0): 1 selects map.name; final 0 means left aligned.
 * The floor image comes from loadRoomFloor's p/RMFL resource. The legacy
 * geometry policy remains the default for unverified callers/packs.
 * Counter 0/null draws nothing (the VM still acknowledges it).
 * @param {any} counter
 * @param {any} showW
 * @param {any} showBottom
 * @param {any} floor
 * @param {any} nativeRgb565
 * @param {any} policy
 * @returns {any}
 */
export function titleBannerPlan(counter, showW, showBottom, floor = null, nativeRgb565 = false, policy = null) {
  if (!Number.isInteger(counter) || counter < 1 || counter > 23) return null;
  if (!Number.isFinite(showW) || !Number.isFinite(showBottom)) {
    throw new TypeError('renderer: title banner needs finite showW/showBottom');
  }
  const effectivePolicy = resolvePaintPolicy(policy);
  const slide = bannerSlideFor(counter);
  // Pack1 _lcdG+0x4c/+0x50 are HALF framebuffer width/height, not
  // viewport width/bottom (DM_Initialize 0x34c2c/30). Keep other policies.
  const bandY = (nativeRgb565 ? LOGICAL_HEIGHT >> 1 : showBottom) - 31 + slide;
  const bandAlpha = bannerBandAlpha(counter);
  const half = Math.floor((nativeRgb565 ? LOGICAL_WIDTH >> 1 : showW) / 2);
  /** @type {any} */
  const plan = { counter, bandY, bandAlpha, half, decor: null };
  if (counter >= 3 && counter <= 21) {
    const a = bannerDecorAlpha(counter);
    // Approved ROP1-B268 (S04-01): APK keeps badge opaque alpha 0xff and divider grey 0xa3 while DM_SetAlpha(r8) fades; port scales native left-divider grey to round(163*a/255) (32/96) so the banner fades together, legacy keeps rgb(163,163,163).
    const dividerScaled = b268DividerFades(effectivePolicy, nativeRgb565);
    const grayLevel = dividerScaled ? Math.round(163 * a / 255) : 163;
    fireB268Divider(effectivePolicy, dividerScaled, a);
    plan.decor = {
      alpha: a,
      gray: `rgb(${grayLevel},${grayLevel},${grayLevel})`,
      fade: `rgb(${a},${a},${a})`,
      ...(floor !== null && floor !== undefined ? {
        icon: { art: `p/RMFL${floor}`, child: 0, x: half, y: bandY + 2, anchor: 0x21 },
      } : {}),
      line1: { x: half + 6, y0: bandY, y1: bandY + 22 },
      line2: { x: half + 17, y0: bandY + 11, y1: bandY + 30 },
      text: { x: half + 26, y: bandY + 15 },
    };
  }
  return plan;
}

/** B155 badge anchor point + B268 badge alpha for the title banner.
 *  The native right anchor subtracts `w>>1` twice for odd widths, landing one
 *  pixel right of the patched right edge; the native badge ignores DM_SetAlpha.
 *  Returns the anchor-point `x` and the 255-scale blit alpha.
 * @param {any} plan
 * @param {any} image
 * @param {any} nativeTitle
 * @param {any} decorAlpha
 * @param {any} policy
 * @returns {any}
 */
function bannerBadgePlan(plan, image, nativeTitle, decorAlpha, policy) {
  const width = image.width ?? image.w ?? 0;
  const anchored = policy.isEnabled('ROP1-B155');
  if (anchored && (width & 1) === 1) {
    firePatch(policy, 'ROP1-B155', 'renderer.paintTitleBanner.badgeAnchor', {
      width,
      patchedX: plan.half,
      nativeX: plan.half + 1,
    });
  }
  const faded = nativeTitle && policy.isEnabled('ROP1-B268');
  if (faded && decorAlpha !== 255) {
    firePatch(policy, 'ROP1-B268', 'renderer.paintTitleBanner.badgeAlpha', {
      alpha: decorAlpha,
    });
  }
  return {
    x: anchored ? plan.half : plan.half + (width & 1),
    alpha: faded ? decorAlpha : 255,
  };
}

/* ---------------------------------------------------------- scalar helpers */

/**
 * @param {any} value
 * @returns {any}
 */
function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer alphas are 0..1 (Canvas globalAlpha); the IR blit domain is
 *  0..255. Values above 1 are already in the 255 domain and pass through. */
/**
 * @param {any} value
 * @returns {any}
 */
function toAlpha255(value) {
  if (!Number.isFinite(value)) return 255;
  if (value <= 1) return Math.round(clamp01(value) * 255);
  return Math.round(Math.min(255, Math.max(0, value)));
}

/**
 * @param {any} opacity
 * @returns {any}
 */
function opacityToAlpha255(opacity) {
  return Math.round(clamp01(opacity) * 255);
}

/**
 * @param {any} color
 * @param {any} fallback
 * @returns {any}
 */
function rgbTriple(color, fallback = [0, 0, 0]) {
  if (Array.isArray(color)) {
    return Object.freeze([color[0] ?? fallback[0], color[1] ?? fallback[1], color[2] ?? fallback[2]]);
  }
  if (typeof color === 'number' && Number.isFinite(color)) {
    const v = color >>> 0;
    return Object.freeze([(v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
  }
  if (typeof color === 'string') {
    const shortHex = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(color.trim());
    if (shortHex) {
      const pair = (/** @type {any} */ c) => Number.parseInt(c + c, 16);
      return Object.freeze([pair(shortHex[1]), pair(shortHex[2]), pair(shortHex[3])]);
    }
    const longHex = /^#([0-9a-f]{6})$/i.exec(color.trim());
    if (longHex) {
      const v = Number.parseInt(longHex[1], 16);
      return Object.freeze([(v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
    }
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color.trim());
    if (rgb) return Object.freeze([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]);
  }
  return Object.freeze([...fallback]);
}

/**
 * Exact centering helper from `drawRunText` (HF_GetWidth2 0x470f4
 * `mov r7,#1`; ItemData_DrawTextAnchor 0x4a638 anchor2 x-width /
 * anchor1 x-(width>>1)): left = x-(w>>1) / x-w with w = 1+Σadvances for a
 * nonempty string, 0 for the empty string.
 * @param {any} font
 * @param {any} text
 * @param {any} x
 * @param {any} align
 * @returns {any}
 */
export function resolveRunTextX(font, text, x, align) {
  if (!font || typeof font.measureLine !== 'function') return x;
  if (align !== 'center' && align !== 'right') return x;
  const width = font.measureLine(text).width;
  const nativeWidth = width === 0 ? 0 : width + 1;
  return align === 'center' ? x - (nativeWidth >> 1) : x - nativeWidth;
}

/* ------------------------------------------------------------- op factories */

/**
 * @param {any} word
 * @returns {any}
 */
function opClear(word = 0) {
  return Object.freeze({ op: 'clear', word: word & 0xffff });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} word
 * @returns {any}
 */
function opFillRect565(x, y, w, h, word) {
  return Object.freeze({ op: 'fillRect565', x, y, w, h, word: word & 0xffff });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} color
 * @returns {any}
 */
function opFillRect(x, y, w, h, color) {
  const fillColor = Array.isArray(color) ? rgbTriple(color) : color;
  return Object.freeze({ op: 'fillRect', x, y, w, h, color: fillColor });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} alpha
 * @param {any} color
 * @returns {any}
 */
function opFillAlphaRect(x, y, w, h, alpha, color = [0, 0, 0]) {
  return Object.freeze({ op: 'fillAlphaRect', x, y, w, h, alpha, color: rgbTriple(color) });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} color
 * @returns {any}
 */
function opStrokeRect(x, y, w, h, color) {
  return Object.freeze({ op: 'strokeRect', x, y, w, h, color });
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} opts
 * @returns {any}
 */
function opBlit(image, x, y, opts = {}) {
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
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} crop
 * @returns {any}
 */
function opBlitScreenClip(image, x, y, crop) {
  return Object.freeze({
    op: 'blitScreenClip',
    image,
    x,
    y,
    crop: Object.freeze({ x: crop.x, y: crop.y, w: crop.w, h: crop.h }),
  });
}

/**
 * @param {any} cx
 * @param {any} cy
 * @param {any} radius
 * @param {any} clip
 * @param {any} closedDisc
 * @returns {any}
 */
function opMaskShape(cx, cy, radius, clip = null, closedDisc = false) {
  const frozenClip = clip
    ? Object.freeze({ x: clip.x, y: clip.y, w: clip.w, h: clip.h })
    : null;
  return Object.freeze({ op: 'maskShape', cx, cy, radius, clip: frozenClip, closedDisc: closedDisc === true });
}

/**
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} align
 * @param {any} boxWidth
 * @returns {any}
 */
function opTextLineRaw(text, x, y, color, align, boxWidth) {
  return Object.freeze({ op: 'textLine', text: String(text), x, y, color, align, boxWidth });
}

/**
 * @param {any} page
 * @param {any} x
 * @param {any} y
 * @param {any} opts
 * @returns {any}
 */
function opTextPage(page, x, y, opts = {}) {
  return Object.freeze({
    op: 'textPage',
    page,
    x,
    y,
    defaultColor: opts.defaultColor ?? '#ffffff',
    colorOverride: opts.colorOverride ?? null,
    lineHeight: opts.lineHeight ?? 15,
    icons: opts.icons ?? null,
  });
}

/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @returns {any}
 */
function opClipPush(x, y, w, h) {
  return Object.freeze({ op: 'clipPush', x, y, w, h });
}

/**
 * @returns {any}
 */
function opClipPop() {
  return Object.freeze({ op: 'clipPop' });
}

/**
 * @param {any} owner
 * @param {any} tag
 * @param {any} ops
 * @returns {any}
 */
function makeList(owner, tag, ops) {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner,
    tag,
    ops: Object.freeze([...ops]),
  });
}

/**
 * @param {any} value
 * @returns {any}
 */
function opsFromValue(value) {
  if (Array.isArray(value)) return [...value];
  if (value && Array.isArray(value.ops)) return [...value.ops];
  return [];
}

/** Invoke a paint callback (renderer callbacks paint directly; in the IR
 *  they return ops / an envelope / nothing) and collect any returned ops. */
/**
 * @param {any} fn
 * @returns {any}
 */
function callbackOps(fn) {
  if (typeof fn !== 'function') return opsFromValue(fn);
  return opsFromValue(fn());
}

/**
 * @param {any} show
 * @param {any} ops
 * @returns {any}
 */
function withClip(show, ops) {
  if (!ops || ops.length === 0) return [];
  return [opClipPush(show.x, show.y, show.w, show.h), ...ops, opClipPop()];
}

/**
 * @param {any} value
 * @returns {any}
 */
function isImageLike(value) {
  return Boolean(value) && typeof value === 'object'
    && Number.isFinite(value.width) && Number.isFinite(value.height);
}

/** Anchored top-left exactly as `drawAnchored` (applyAnchor, then round). */
/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} fallbackW
 * @param {any} fallbackH
 * @returns {any}
 */
function anchoredTopLeft(image, x, y, anchor, fallbackW = 0, fallbackH = 0) {
  const w = image?.width ?? image?.w ?? fallbackW;
  const h = image?.height ?? image?.h ?? fallbackH;
  const [left, top] = applyAnchor(Math.round(x), Math.round(y), Math.round(w), Math.round(h), anchor);
  return [Math.round(left), Math.round(top)];
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} opts
 * @returns {any}
 */
function anchoredBlitOp(image, x, y, anchor, opts = {}) {
  if (!image) return null;
  const [left, top] = anchoredTopLeft(image, x, y, anchor, opts.fallbackW ?? 0, opts.fallbackH ?? 0);
  return opBlit(image, left, top, opts);
}

/**
 * @param {any} image
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 * @param {any} opts
 * @returns {any}
 */
function anchoredImageOps(image, x, y, anchor, opts = {}) {
  const op = anchoredBlitOp(image, x, y, anchor, opts);
  return op ? [op] : [];
}

/** Sprite parts at an origin, 1:1 top-left parts (renderer drawSpriteParts). */
/**
 * @param {any} images
 * @param {any} parts
 * @param {any} originX
 * @param {any} originY
 * @param {any} opts
 * @returns {any}
 */
function spritePartOps(images, parts, originX, originY, opts = {}) {
  if (!Array.isArray(parts)) return [];
  const alpha = opts.alpha ?? 255;
  const nativeAlpha = opts.nativeAlpha === true;
  const skipOutOfRange = opts.skipOutOfRange === true;
  const ops = [];
  for (const part of parts) {
    if (skipOutOfRange && part.image >= (images?.length ?? 0)) continue;
    const image = images?.[part.image];
    if (!image) continue;
    ops.push(opBlit(image, Math.round(originX + part.x), Math.round(originY + part.y), { alpha, nativeAlpha }));
  }
  return ops;
}

/** One bitmap-font run. With a font, center/right pens resolve to the exact
 *  native left edge and emit align 'left'; without one the intended align
 *  is preserved so executors/tests see the intent. */
/**
 * @param {any} font
 * @param {any} text
 * @param {any} x
 * @param {any} y
 * @param {any} color
 * @param {any} align
 * @returns {any}
 */
function textLineOp(font, text, x, y, color, align = 'left') {
  const drawColor = color || '#fff';
  const canMeasure = Boolean(font) && typeof font.measureLine === 'function';
  if (canMeasure && (align === 'center' || align === 'right')) {
    return opTextLineRaw(text, resolveRunTextX(font, text, x, align), y, drawColor, 'left', null);
  }
  return opTextLineRaw(text, x, y, drawColor, align, null);
}

/* ------------------------------------------------------------------- title */

/**
 * @param {any} state
 * @param {any} assets
 * @returns {any}
 */
function titleAssetParts(state, assets) {
  if (Array.isArray(assets)) {
    const [background, group, corner, spriteImages] = assets;
    return {
      background: background ?? null,
      group: group ?? [],
      corner: corner ?? null,
      spriteImages: spriteImages ?? [],
    };
  }
  const bag = assets ?? {};
  return {
    background: bag.background ?? bag.bg ?? bag.backgroundImage
      ?? (isImageLike(state?.background) ? state.background : null),
    group: bag.group ?? bag.images ?? [],
    corner: bag.corner ?? null,
    spriteImages: bag.spriteImages ?? bag.sprites ?? bag.spriteImageGroups ?? [],
  };
}

/**
 * @param {any} op
 * @param {any} index
 * @param {any} ctx
 * @returns {any}
 */
function titleSpriteOps(op, index, ctx) {
  // Sprite image groups align with the ops-loop index (renderTitle resolves
  // one group per op slot, null for non-sprite ops), not an op field.
  const images = ctx.spriteImages[index] ?? [];
  return spritePartOps(images, op.parts ?? [], op.x, op.y, {
    alpha: toAlpha255(op.alpha),
    nativeAlpha: true,
  });
}

/**
 * @param {any} op
 * @param {any} ctx
 * @returns {any}
 */
function titleImageOps(op, ctx) {
  return anchoredImageOps(ctx.group[op.index], op.x, op.y, op.anchor, {
    alpha: toAlpha255(op.alpha),
    nativeAlpha: true,
  });
}

/**
 * @param {any} op
 * @param {any} ctx
 * @returns {any}
 */
function titleCornerOps(op, ctx) {
  return anchoredImageOps(ctx.corner, op.x, op.y, op.anchor, {
    alpha: toAlpha255(op.alpha),
  });
}

/**
 * @param {any} op
 * @param {any} ctx
 * @returns {any}
 */
function titleTextOps(op, ctx) {
  return [textLineOp(ctx.font, op.text, op.x, op.y, op.color || '#fff', 'center')];
}

/**
 * @param {any} op
 * @param {any} index
 * @param {any} ctx
 * @returns {any}
 */
function titleOpOps(op, index, ctx) {
  if (op.op === 'sprite') return titleSpriteOps(op, index, ctx);
  if (op.op === 'image') return titleImageOps(op, ctx);
  if (op.op === 'corner') return titleCornerOps(op, ctx);
  if (op.op === 'text') return titleTextOps(op, ctx);
  throw new Error(`scene-plan: unknown title op ${op.op}`);
}

/** Exact `renderTitle` order: clear -> background (default alpha, no native
 *  alpha) -> sprite/image ops (nativeAlpha) -> corner (default) -> text. */
/**
 * @param {any} state
 * @param {any} assets
 * @param {any} font
 * @returns {any}
 */
export function planTitleDrawList(state, assets, font = null) {
  const parts = titleAssetParts(state, assets);
  const ctx = { ...parts, font };
  const ops = [opClear(0)];
  const anchorPoint = state?.backgroundAnchor ?? { x: 0, y: 0, anchor: 9 };
  ops.push(...anchoredImageOps(parts.background, anchorPoint.x, anchorPoint.y, anchorPoint.anchor));
  const titleOps = state?.ops ?? [];
  titleOps.forEach((/** @type {any} */ op, /** @type {any} */ index) => {
    ops.push(...titleOpOps(op, index, ctx));
  });
  return makeList('rop1', 'planTitleDrawList', ops);
}

/* --------------------------------------------------------------------- map */

/**
 * @param {any} geometry
 * @returns {any}
 */
function showRectFor(geometry) {
  const displayedW = geometry?.displayedW ?? VIEWPORT.w;
  const displayedH = geometry?.displayedH ?? VIEWPORT.h;
  const showX = geometry?.mapW >= VIEWPORT.w
    ? VIEWPORT.x
    : VIEWPORT.x + ((VIEWPORT.w - displayedW) >> 1);
  const showY = geometry?.mapH >= VIEWPORT.h
    ? VIEWPORT.y
    : VIEWPORT.y + ((VIEWPORT.h - displayedH) >> 1);
  return { x: showX, y: showY, w: displayedW, h: displayedH };
}

/**
 * @param {any} geometry
 * @param {any} nativeShake
 * @returns {any}
 */
function maskGeometryFor(geometry, nativeShake) {
  if (!nativeShake) return geometry;
  return {
    ...geometry,
    originX: geometry.originX - (Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0),
    originY: geometry.originY - (Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0),
  };
}

/** True when a native-shake payload denotes a live shake effect. An explicit
 *  active marker wins, so zero-displacement shake ticks count; a legacy
 *  payload with real offsets is active; zero offsets without a marker are
 *  inert metadata (rest), never a shake. */
/**
 * @param {any} nativeShake
 * @param {any} active
 * @returns {any}
 */
function shakeIsActive(nativeShake, active) {
  if (!nativeShake) return false;
  if (active === true || nativeShake.active === true) return true;
  const dx = Number.isInteger(nativeShake.dx) ? nativeShake.dx : 0;
  const dy = Number.isInteger(nativeShake.dy) ? nativeShake.dy : 0;
  return dx !== 0 || dy !== 0;
}

/** True when any placed sprite part paints outside the room show rect. */
/**
 * @param {any} geometry
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} show
 * @returns {any}
 */
function placedSpriteOverhang(geometry, spriteImages, sprites, show) {
  const right = show.x + show.w;
  const bottom = show.y + show.h;
  for (let index = 0; index < sprites.length; index += 1) {
    const sprite = sprites[index];
    const images = spriteImages[index] ?? [];
    const at = worldToScreen(sprite.x, sprite.y, geometry);
    for (const part of sprite.parts ?? []) {
      const image = images[part.image];
      if (!image || !Number.isFinite(image.width) || !Number.isFinite(image.height)) continue;
      const x = Math.round(at.x + part.x);
      const y = Math.round(at.y + part.y);
      if (x < show.x || y < show.y || x + image.width > right || y + image.height > bottom) return true;
    }
  }
  return false;
}

/**
 * @param {any} nativeShake
 * @param {any} nativeShakeActive
 * @param {any} geometry
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} show
 * @returns {any}
 */
function placedSpriteOverhangFor(nativeShake, nativeShakeActive, geometry, spriteImages, sprites, show) {
  if (!shakeIsActive(nativeShake, nativeShakeActive)) return false;
  return placedSpriteOverhang(geometry, spriteImages, sprites, show);
}

/** Placed-sprite clip decision for one paintMap frame.
 *
 * Native drawMap paints placed sprites with the LCD clip only, so overhang
 * stays visible. Approved Pack 1 layers clip per context:
 * - ROP1-B286: clip while a coverIn/coverOut wipe runs
 * - ROP1-B347: clip while the native shake effect is active (explicit marker, or legacy nonzero offsets)
 * - ROP1-B380: clip at rest (including inert zero-offset shake metadata) and during the remaining effects
 * Each ID is honoured only while the effective policy enables it; with every
 * ID disabled the native (unclipped) overhang is drawn. ROP1-B347 reports
 * only frames whose overhang actually changes pixels under the clip.
 * @param {any} ctx
 * @param {any} spriteCount
 * @param {any} overhang
 * @returns {any}
 */
function resolvePlacedSpriteClip(ctx, spriteCount, overhang) {
  const { policy, options } = ctx;
  const effect = options.mapEffect;
  const wiping = effect?.kind === 'coverIn' || effect?.kind === 'coverOut';
  if (wiping) {
    const enabled = policy.isEnabled('ROP1-B286');
    if (enabled && spriteCount > 0) {
      firePatch(policy, 'ROP1-B286', 'renderer.paintMap.placedSpriteClip', {
        kind: effect.kind,
        sprites: spriteCount,
      });
    }
    return enabled;
  }
  if (shakeIsActive(options.nativeShake, options.nativeShakeActive === true)) {
    const enabled = policy.isEnabled('ROP1-B347');
    // Approved ROP1-B347 telemetry only when the clip actually alters pixels
    // this frame: a shake that leaves every placed sprite inside the show
    // rect must not report the clip as fired.
    if (enabled && spriteCount > 0 && overhang) {
      firePatch(policy, 'ROP1-B347', 'renderer.paintMap.placedSpriteClip', {
        dx: Number.isInteger(options.nativeShake.dx) ? options.nativeShake.dx : 0,
        dy: Number.isInteger(options.nativeShake.dy) ? options.nativeShake.dy : 0,
        sprites: spriteCount,
      });
    }
    return enabled;
  }
  return policy.isEnabled('ROP1-B380');
}

/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} show
 * @param {any} options
 * @returns {any}
 */
function backgroundOps(geometry, background, show, options) {
  if (!background) return [];
  const topLeft = worldToScreen(0, 0, geometry);
  const blit = opBlit(background, Math.round(topLeft.x), Math.round(topLeft.y), {
    flipH: options.flipH === true,
    flipV: options.flipV === true,
  });
  return withClip(show, [blit]);
}

/**
 * @param {any} ctx
 * @param {any} spriteImages
 * @param {any} sprites
 * @returns {any}
 */
function placedSpriteOps(ctx, spriteImages, sprites) {
  const overhang = placedSpriteOverhangFor(
    ctx.options.nativeShake,
    ctx.options.nativeShakeActive === true,
    ctx.geometry,
    spriteImages,
    sprites,
    ctx.show,
  );
  const clip = resolvePlacedSpriteClip(ctx, sprites.length, overhang);
  /** @type {any[]} */
  const ops = [];
  sprites.forEach((/** @type {any} */ sprite, /** @type {any} */ index) => {
    const at = worldToScreen(sprite.x, sprite.y, ctx.geometry);
    const partOps = spritePartOps(spriteImages[index] ?? [], sprite.parts ?? [], at.x, at.y);
    // Native ordinary MI sprite parts may overhang a small room into
    // its black margin. Keep the clip for all other owners/packs.
    // Approved ROP1-B286 (S04-02): the APK draws placed sprites unclipped (drawMap 0x4f9e4..0x4fa0c) while the cover body (0x4fe00..0x50258) stays inside the show rect, so overhanging pixels stay lit beside the black cover; pack 1 clips placed sprites to the room rect while a coverIn/coverOut wipe runs so the wipe covers the whole room, normal play/shake/blind/flash keep the overhang.
    // Approved ROP1-B347 (S04-V03): the APK clips the shaken background to the show rect (drawMap 0x4f7b4..0x4f870) but draws shake-shifted sprites unclipped (0x4f9e4..0x4fa0c), so flush sprites protrude into the margins; the port clips placed sprites while shake is active, keeping the rest overhang native.
    // S04-V02: Approved ROP1-B99's symmetric shakeX (dx +1..+5) pushes M20 sp2 past the right edge; the same shake-active clip keeps the pillarbox black.
    // Approved ROP1-B380 (S03-01): APK paints placed sprites with only the LCD clip so 8 sprites overhang into the margin; pack 1 clips them to the room picture at rest too. Delta is exactly the 11 rest rows [91,91,24,24,32,45,124,124,15,15,45] at show (17,97,206,206) for maps 17/3, 20/1, 20/4, 20/6, 21/1, 114/1, 115/0 (see tests/rop-audit-fast-rop1-room-visibility.test.js B380_ROWS).
    if (clip && partOps.length > 0) ops.push(...withClip(ctx.show, partOps));
    else ops.push(...partOps);
  });
  return ops;
}

/**
 * @param {any} geometry
 * @param {any} cursor
 * @returns {any}
 */
function cursorOps(geometry, cursor) {
  if (!cursor || typeof cursor !== 'object') return [];
  if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return [];
  if (cursor.kind === 'sprite') {
    if (!Array.isArray(cursor.images) || !Array.isArray(cursor.parts) || cursor.parts.length === 0) return [];
    const at = worldToScreen(cursor.x, cursor.y, geometry);
    return spritePartOps(cursor.images, cursor.parts, at.x, at.y);
  }
  if (cursor.kind === 'icon') {
    if (!cursor.image) return [];
    const at = worldToScreen(cursor.x, cursor.y, geometry);
    return anchoredImageOps(cursor.image, at.x, at.y, cursor.anchor ?? 8);
  }
  return [];
}

// Approved ROP1-B285 (S04-01): APK DM_MaskShape 0x3473c blackens (cx+r,cy)/(cx,cy+r) via the half-open [cx-r,cx+r) square; pack 1 paints the closed disc instead, other packs keep closedDisc=false.
/**
 * @param {any} flashlight
 * @param {any} ctx
 * @returns {any}
 */
function flashlightOps(flashlight, ctx) {
  if (!flashlight || typeof flashlight !== 'object') return [];
  if (!Number.isFinite(flashlight.x) || !Number.isFinite(flashlight.y)) return [];
  const at = worldToScreen(flashlight.x, flashlight.y, ctx.maskGeometry);
  const boundary = ctx.options.nativeCursorBoundary === true;
  const frame = flashlight.frame ?? ctx.options.flashlightFrame ?? ctx.options.frame ?? 0;
  const radius = Number.isFinite(flashlight.radius) ? flashlight.radius : flashlightRadiusFor(frame);
  const clip = boundary
    ? { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }
    : { ...ctx.show };
  // Approved ROP1-B285 (S04-01): flashlight threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeCursorBoundary it keeps the native half-open square.
  return [opMaskShape(at.x, at.y, radius, clip, boundary)];
}

/**
 * @param {any} focusSpot
 * @param {any} ctx
 * @returns {any}
 */
function focusSpotOps(focusSpot, ctx) {
  const radius = focusRadiusFor(focusSpot);
  if (radius === null) return [];
  if (!Number.isFinite(focusSpot.x) || !Number.isFinite(focusSpot.y)) return [];
  const at = worldToScreen(focusSpot.x, focusSpot.y, ctx.maskGeometry);
  const lcdClip = ctx.options.nativeFocusLcdClip === true;
  const clip = lcdClip
    ? { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }
    : { ...ctx.show };
  // Approved ROP1-B285 (S04-01): focus spot threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeFocusLcdClip it keeps the native half-open square.
  return [opMaskShape(at.x, at.y, radius, clip, lcdClip)];
}

/**
 * @param {any} geometry
 * @returns {any}
 */
function effectOriginX(geometry) {
  if (geometry?.mapW === null || geometry?.mapW === undefined) return geometry?.originX ?? VIEWPORT.x;
  if (geometry.mapW >= VIEWPORT.w) return VIEWPORT.x;
  const shown = geometry.displayedW ?? Math.min(geometry.mapW, VIEWPORT.w);
  return VIEWPORT.x + ((VIEWPORT.w - shown) >> 1);
}

/**
 * @param {any} geometry
 * @returns {any}
 */
function effectOriginY(geometry) {
  if (geometry?.mapH === null || geometry?.mapH === undefined) return geometry?.originY ?? VIEWPORT.y;
  if (geometry.mapH >= VIEWPORT.h) return VIEWPORT.y;
  const shown = geometry.displayedH ?? Math.min(geometry.mapH, VIEWPORT.h);
  return VIEWPORT.y + ((VIEWPORT.h - shown) >> 1);
}

/**
 * @param {any} geometry
 * @returns {any}
 */
function effectShowW(geometry) {
  if (geometry?.displayedW !== null && geometry?.displayedW !== undefined) return geometry.displayedW;
  return geometry?.mapW !== null && geometry?.mapW !== undefined
    ? Math.min(geometry.mapW, VIEWPORT.w)
    : VIEWPORT.w;
}

/**
 * @param {any} geometry
 * @returns {any}
 */
function effectShowH(geometry) {
  if (geometry?.displayedH !== null && geometry?.displayedH !== undefined) return geometry.displayedH;
  return geometry?.mapH !== null && geometry?.mapH !== undefined
    ? Math.min(geometry.mapH, VIEWPORT.h)
    : VIEWPORT.h;
}

/** Map-effect show box: explicit fx overrides, else the map geometry. */
/**
 * @param {any} fx
 * @param {any} geometry
 * @returns {any}
 */
function effectShowRectFor(fx, geometry) {
  return {
    showX: fx.showX ?? effectOriginX(geometry),
    showY: fx.showY ?? effectOriginY(geometry),
    showW: fx.showW ?? effectShowW(geometry),
    showH: fx.showH ?? effectShowH(geometry),
  };
}

/**
 * @param {any} fx
 * @param {any} type
 * @returns {any}
 */
function blindStepFor(fx, type) {
  if (Number.isInteger(fx.step)) return fx.step;
  if (type > 20) return 1;
  if (type > 0) return Math.floor(20 / type);
  return 20;
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} counter
 * @returns {any}
 */
function flashEffectOps(fx, geo, counter) {
  if ((counter & 1) !== 0) return [];
  const mode = fx.mode | 0;
  const color = mode === 1 ? '#fff' : mode === 2 ? 'rgb(255,0,0)' : '#000';
  return [opFillRect(geo.showX, geo.showY, geo.showW, geo.showH, color)];
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} rest
 * @returns {any}
 */
function planBlindEffectOps(fx, geo, rest) {
  const { counter, outCount, policy } = rest;
  const type = Number.isInteger(fx.type) ? fx.type : 0;
  const step = blindStepFor(fx, type);
  const h = fx.mode === 0
    ? Math.max(0, Math.min(20, counter * step))
    : Math.max(0, Math.min(20, outCount * step));
  if (h <= 0) return [];
  // Approved ROP1-B13 (S04-02): the APK's drawMap 0x4fd40 divides showH by 20 without covering remainder rows; the port rounds stripes up to cover all rows.
  const patched = policy.isEnabled('ROP1-B13');
  const nativeStripes = Math.floor(geo.showH / 20);
  const stripes = patched ? Math.max(1, Math.ceil(geo.showH / 20)) : nativeStripes;
  if (patched && stripes !== nativeStripes) {
    firePatch(policy, 'ROP1-B13', 'renderer.paintMapEffect.blindStripes', {
      showH: geo.showH,
      stripes,
      nativeStripes,
    });
  }
  const ops = [];
  for (let i = 0; i < stripes; i += 1) {
    const height = Math.min(h, 20, geo.showH - i * 20);
    if (height > 0) ops.push(opFillRect(geo.showX, geo.showY + i * 20, geo.showW, height, '#000'));
  }
  return ops;
}

/**
 * @param {any} geo
 * @param {any} dir
 * @param {any} length
 * @returns {any}
 */
function coverBodyOps(geo, dir, length) {
  if (length <= 0) return [];
  if (dir === 2) return [opFillRect(geo.showX, geo.showY + geo.showH - length, geo.showW, length, '#000')];
  if (dir === 3) return [opFillRect(geo.showX, geo.showY, length, geo.showH, '#000')];
  if (dir === 4) return [opFillRect(geo.showX + geo.showW - length, geo.showY, length, geo.showH, '#000')];
  return [opFillRect(geo.showX, geo.showY, geo.showW, length, '#000')];
}

/**
 * @param {any} band
 * @returns {any}
 */
function coverBandOps(band) {
  const bands = [200, 140, 80];
  const ops = [];
  for (let b = 0; b < 3; b += 1) {
    if (band.dir === 2) {
      const by = band.showY + band.showH - band.length - (b + 1) * band.thickness;
      const bh = Math.max(0, Math.min(band.thickness, by + band.thickness - band.clipY));
      if (bh > 0) ops.push(opFillAlphaRect(band.showX, Math.max(band.clipY, by), band.showW, bh, bands[b], [0, 0, 0]));
    } else if (band.dir === 3) {
      const bx = band.showX + band.length + b * band.thickness;
      const bw = Math.max(0, Math.min(band.thickness, band.clipRight - bx));
      if (bw > 0) ops.push(opFillAlphaRect(bx, band.showY, bw, band.showH, bands[b], [0, 0, 0]));
    } else if (band.dir === 4) {
      const bx = band.showX + band.showW - band.length - (b + 1) * band.thickness;
      const bw = Math.max(0, Math.min(band.thickness, bx + band.thickness - band.clipX));
      if (bw > 0) ops.push(opFillAlphaRect(Math.max(band.clipX, bx), band.showY, bw, band.showH, bands[b], [0, 0, 0]));
    } else {
      const by = band.showY + band.length + b * band.thickness;
      const bh = Math.max(0, Math.min(band.thickness, band.clipBottom - by));
      if (bh > 0) ops.push(opFillAlphaRect(band.showX, by, band.showW, bh, bands[b], [0, 0, 0]));
    }
  }
  return ops;
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} rest
 * @returns {any}
 */
function planCoverEffectOps(fx, geo, rest) {
  const { counter, outCount, total, nativeLcdClip, policy } = rest;
  const dir = Number.isInteger(fx.speed) ? fx.speed : 0;
  const horizontal = dir === 3 || dir === 4;
  const span = horizontal ? geo.showW : geo.showH;
  const type = Number.isInteger(fx.type) ? fx.type : 0;
  const step = Number.isInteger(fx.step) ? fx.step : (type > 0 ? Math.floor(span / type) : span);
  // Approved ROP1-B156 (S04-V02): Map_SetEffCoverIn 0x4e834 / Map_SetEffCoverOut
  // 0x4e8d4 store step = floor(span/type) in camera+0x46 (0x4e8a4..0x4e8c0 /
  // 0x4e950..0x4e968) and drawMap 0x4fe00..0x50258 paints step*k rows, so the
  // APK's last effect frame leaves a span%type sliver. The port spreads the
  // pack-1 body over the same span and timing (floor(span*k/type)); other
  // packs keep the native step*k.
  const progressed = fx.kind === 'coverIn' ? counter : outCount;
  const spread = nativeLcdClip && policy.isEnabled('ROP1-B156');
  const nativeCovered = step * progressed;
  const patchedCovered = Math.floor(span * progressed / total);
  if (spread && patchedCovered !== nativeCovered) {
    firePatch(policy, 'ROP1-B156', 'renderer.paintMapEffect.coverSpread', {
      kind: fx.kind,
      span,
      type,
      progressed,
      nativeCovered,
      patchedCovered,
    });
  }
  const length = Math.min(span, Math.max(0, spread ? patchedCovered : nativeCovered));
  const ops = [...coverBodyOps(geo, dir, length)];
  // 3-band soft edge past the frontier (uncovered side)
  // Native band thickness from camera+0x45 is showH / 15 (loadResource 0x50918-0x50934)
  const thickness = Math.max(nativeLcdClip ? 0 : 1, Math.floor(geo.showH / 15));
  // drawMap 0x50044..0x50088 still draws all three soft bands when
  // coverIn reaches counter 0; only the opaque body's length is zero.
  // DM_FillRectAlphaRGB uses RGB565 integer /256, not Canvas /255.
  ops.push(...coverBandOps({
    showX: geo.showX,
    showY: geo.showY,
    showW: geo.showW,
    showH: geo.showH,
    clipX: nativeLcdClip ? 0 : geo.showX,
    clipY: nativeLcdClip ? 0 : geo.showY,
    clipRight: nativeLcdClip ? LOGICAL_WIDTH : geo.showX + geo.showW,
    clipBottom: nativeLcdClip ? LOGICAL_HEIGHT : geo.showY + geo.showH,
    thickness,
    length,
    dir,
  }));
  return ops;
}

/**
 * @param {any} fx
 * @param {any} ctx
 * @returns {any}
 */
function planMapEffectOps(fx, ctx) {
  if (!fx || typeof fx !== 'object') return [];
  const geo = effectShowRectFor(fx, ctx.geometry);
  const total = Number.isInteger(fx.total) && fx.total > 0 ? fx.total : 1;
  const counter = Number.isInteger(fx.counter) ? fx.counter : 0;
  const progress = Math.max(0, total - counter);
  // Pack-1 OUT states (blind mode!=0 state 7 at drawMap 0x4fd3c, coverOut
  // state 5 at 0x4fe18) read cam[0x49], zeroed by Map_setBlind 0x4e790 /
  // Map_SetEffCoverOut 0x4e938 and incremented after each drawMap paint
  // (0x4fde8..0x4fdfc / 0x4ffd4..0x4fff8). IN states read cam[0x47].
  const outCount = Number.isInteger(fx.drawCount) ? Math.max(0, fx.drawCount) : progress;
  const nativeLcdClip = ctx.options.nativeCursorBoundary === true;
  if (fx.kind === 'flash') return flashEffectOps(fx, geo, counter);
  if (fx.kind === 'blind') {
    return planBlindEffectOps(fx, geo, { counter, outCount, policy: ctx.policy });
  }
  if (fx.kind === 'coverIn' || fx.kind === 'coverOut') {
    return planCoverEffectOps(fx, geo, {
      counter, outCount, total, nativeLcdClip, policy: ctx.policy,
    });
  }
  return [];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function horizontalShakeStripOps(ctx) {
  const shake = ctx.options.nativeShake;
  const dx = Number.isInteger(shake.dx) ? shake.dx : 0;
  const { show } = ctx;
  const cameraX = show.x - ctx.maskGeometry.originX;
  const maxX = Math.max(0, (ctx.geometry.mapW ?? show.w) - show.w);
  // Approved ROP1-B325 (S04-01): drawMap's state-4 strip is always |shakeX| wide (0x503c8..0x50460) even though the shifted blit (0x4f7cc..0x4f7fc) leaves fewer columns uncovered (map 101 camera 4: dx=-5 covers x 0..238 but blackens 235..239). Pack 1 blackens only the uncovered columns; other packs keep the native |dx| strip.
  const approved = shake.approvedB325 === true;
  if (dx > 0 && cameraX - dx < 0) {
    const w = approved ? dx - cameraX : dx;
    if (w > 0) return [opFillRect(show.x, show.y, w, show.h, '#000')];
  }
  if (dx < 0 && cameraX - dx > maxX) {
    const w = approved ? cameraX - dx - maxX : -dx;
    if (w > 0) return [opFillRect(show.x + show.w - w, show.y, w, show.h, '#000')];
  }
  return [];
}

// Approved ROP1-B410 (S04-R1-01): drawMap's state-4 vertical shake strip is always |dy| tall (0x50364..0x503c4) even when cameraY/maxY scroll absorbs part of the shift.
/**
 * @param {any} ctx
 * @returns {any}
 */
function verticalShakeStripOps(ctx) {
  const shake = ctx.options.nativeShake;
  const dy = Number.isInteger(shake.dy) ? shake.dy : 0;
  const { show, policy } = ctx;
  const cameraY = show.y - ctx.maskGeometry.originY;
  const maxY = Math.max(0, (ctx.geometry.mapH ?? show.h) - show.h);
  const approved = ctx.options.approvedB410 === true;
  const ops = [];
  if (dy > 0 && cameraY - dy < 0) {
    const h = approved ? dy - cameraY : dy;
    if (approved && h < dy) {
      firePatch(policy, 'ROP1-B410', 'renderer.paintMap.verticalShakeStrip', {
        dy, cameraY, maxY, unclipped: dy, clipped: h,
      });
    }
    if (h > 0) ops.push(opFillRect(show.x, show.y, show.w, h, '#000'));
  }
  if (dy < 0 && cameraY - dy > maxY) {
    const h = approved ? cameraY - dy - maxY : -dy;
    if (approved && h < -dy) {
      firePatch(policy, 'ROP1-B410', 'renderer.paintMap.verticalShakeStrip', {
        dy, cameraY, maxY, unclipped: -dy, clipped: h,
      });
    }
    if (h > 0) ops.push(opFillRect(show.x, show.y + show.h - h, show.w, h, '#000'));
  }
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function planShakeStripsOps(ctx) {
  if (!ctx.options.nativeShake) return [];
  // drawMap state4 (0x4fe58, 0x50320..0x50460) covers the full
  // offset, not merely the source-image overflow. This runs after
  // sprites/cursor/target badge and before persistent focus.
  return [...horizontalShakeStripOps(ctx), ...verticalShakeStripOps(ctx)];
}

/**
 * @param {any} mapEffect
 * @param {any} focusSpot
 * @param {any} ctx
 * @returns {any}
 */
function mapSuffixOps(mapEffect, focusSpot, ctx) {
  const inner = [];
  if (mapEffect) inner.push(...planMapEffectOps(mapEffect, ctx));
  else if (ctx.options.nativeShake) inner.push(...planShakeStripsOps(ctx));
  // Native DM_MaskShape uses four RGB565 darkening bands around an
  // integer circle. The steady 'spot' stays on the stored focus
  // point (drawMap 0x4fbac..0x4fbe0 loads [cam,#0x38/#0x3c]); stale
  // cursor aliases on the record are ignored. Pack1 applies this
  // after Cursor_drawCursor and map effects, before the HUD.
  if (focusSpot) inner.push(...focusSpotOps(focusSpot, ctx));
  return withClip(ctx.show, inner);
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function flashlightCursorOps(ctx) {
  const inner = [];
  // Cursor-centered flashlight mask (opcode 5): black everything
  // except the circular opening at the cursor.
  // Native drawMap (0x4fbe4..0x4fb38) tests camera[0x4e] and applies
  // DM_MaskShape BEFORE Cursor_drawCursor, so cursor art paints ON TOP of the mask.
  if (ctx.options.flashlight) inner.push(...flashlightOps(ctx.options.flashlight, ctx));
  // Original room cursor (native Map_draw paints it after ordinary
  // map objects and after the flashlight/spotlight mask): examine/foot
  // sprite parts use their encoded top-left offsets, the selected item
  // icon uses its anchor-8 origin; the world->screen transform applies exactly once.
  // Absent/empty cursors draw nothing.
  if (ctx.options.nativeCursorBoundary !== true) {
    inner.push(...cursorOps(ctx.geometry, ctx.options.cursor ?? null));
  }
  return withClip(ctx.show, inner);
}

/**
 * @param {any} fn
 * @returns {any}
 */
function nativeCursorPaintResult(fn) {
  if (typeof fn !== 'function') return { present: false, value: null, ops: [] };
  const value = fn();
  if (Array.isArray(value)) return { present: true, value, ops: [...value] };
  if (value && Array.isArray(value.ops)) return { present: true, value, ops: [...value.ops] };
  return { present: Boolean(value), value: value ?? null, ops: [] };
}

/**
 * @param {any} geometry
 * @param {any} markers
 * @param {any} show
 * @returns {any}
 */
function markerOps(geometry, markers, show) {
  if (!markers || markers.length === 0) return [];
  const inner = markers.map((/** @type {any} */ marker) => {
    const at = worldToScreen(marker.x, marker.y, geometry);
    return opStrokeRect(at.x - 3.5, at.y - 3.5, 7, 7, 'rgba(255,255,255,0.55)');
  });
  return withClip(show, inner);
}

/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} markers
 * @param {any} options
 * @returns {any}
 */
function mapOps(geometry, background, spriteImages, sprites, markers, options) {
  // Native drawMap 0x4f71c blacks the whole screen at 0x4f764, then returns
  // at 0x4fa9c while camera+0x4c (persistent cover) is set: no map, sprites,
  // cursor, or effects. The caller's clear() already owns the black frame.
  if (options.covered === true) return [];
  const policy = resolvePaintPolicy(options.patchPolicy ?? options.policy ?? null);
  const ctx = {
    geometry,
    maskGeometry: maskGeometryFor(geometry, options.nativeShake),
    show: showRectFor(geometry),
    policy,
    options,
  };
  const ops = [];
  // Native initial-load mirror (loadMapImage): horizontal/vertical
  // flips apply to the background image only, never to sprites,
  // hit rects, or world coordinates.
  ops.push(...backgroundOps(geometry, background, ctx.show, options));
  ops.push(...placedSpriteOps(ctx, spriteImages, sprites));
  const boundary = options.nativeCursorBoundary === true;
  if (!boundary) ops.push(...mapSuffixOps(options.mapEffect, options.focusSpot, ctx));
  ops.push(...flashlightCursorOps(ctx));
  if (boundary) {
    // drawMap 0x4fb38 -> Cursor_drawCursor uses the LCD bounds, not the
    // small room's show rectangle. Foot confirmation frame6/7 can
    // overhang its bottom by two pixels (saved native row6948).
    ops.push(...cursorOps(geometry, options.cursor ?? null));
    // Pack1 drawMap: Cursor_drawCursor may synchronously install an
    // event owner. Only the remaining effect/focus stages see its new
    // state; do not rebuild the scene or run EventMgr_Render here.
    const suffix = nativeCursorPaintResult(options.nativeCursorPaint);
    ops.push(...suffix.ops);
    // Map_drawImgSelPerson uses LCD coordinates, including the margin
    // above small rooms; it must not inherit the room's show clip.
    ops.push(...callbackOps(options.nativeBadgePaint));
    const suffixEffect = suffix.present ? suffix.value?.mapEffect : options.mapEffect;
    const suffixFocus = suffix.present ? suffix.value?.focusSpot : options.focusSpot;
    ops.push(...mapSuffixOps(suffixEffect, suffixFocus, ctx));
  }
  ops.push(...markerOps(geometry, markers, ctx.show));
  return ops;
}

/** Exact `paintMap` order (see renderer): covered early return, background
 *  in the show clip, placed sprites, flashlight/cursor/effects/focus with
 *  the native-cursor-boundary callback order, then debug markers. */
/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} markers
 * @param {any} options
 * @returns {any}
 */
export function planMapDrawList(geometry, background, spriteImages, sprites, markers, options = {}) {
  const ops = mapOps(
    geometry,
    background,
    spriteImages ?? [],
    sprites ?? [],
    markers ?? [],
    options ?? {},
  );
  return makeList('rop1', 'planMapDrawList', ops);
}

/* --------------------------------------------------------------------- HUD */

/**
 * @param {any} rows
 * @returns {any}
 */
function backingOps(rows) {
  return (rows ?? []).map((/** @type {any} */ row) => opFillAlphaRect(row.x, row.y, row.w, row.h, 150, [0, 0, 0]));
}

/** Null-safe property read (keeps descriptor fallbacks branch-light). */
/**
 * @param {any} source
 * @param {any} key
 * @returns {any}
 */
function pick(source, key) {
  if (source === null || source === undefined) return undefined;
  return source[key];
}

/**
 * @param {...any} values
 * @returns {any}
 */
function firstDefined(...values) {
  for (const value of values) {
    if (value !== null && value !== undefined) return value;
  }
  return null;
}

/**
 * @param {any} hud
 * @param {any} key
 * @param {any} fallback
 * @returns {any}
 */
function hudValue(hud, key, fallback) {
  const value = pick(hud, key);
  return value === null || value === undefined ? fallback : value;
}

/** Outer bands + decorations (GameFrame_drawGameOutUI 0x3c4fc). */
/**
 * @param {any} ui
 * @param {any} hud
 * @returns {any}
 */
export function planHudOuterDrawList(ui, hud = ROP1_HUD_DESCRIPTOR) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudOuterDrawList', []);
  const bands = hudValue(hud, 'outerBands', HUD_OUTER_BANDS);
  const lines = hudValue(hud, 'outerLines', HUD_OUTER_LINES);
  const lineRgb = hudValue(hud, 'outerLineRgb', HUD_OUTER_LINE_RGB);
  const ops = [];
  for (const band of bands) ops.push(opFillRect(band.x, band.y, band.w, band.h, '#000'));
  const gray = `rgb(${lineRgb},${lineRgb},${lineRgb})`;
  for (const line of lines) ops.push(opFillRect(line.x, line.y, line.w, line.h, gray));
  const deco = pick(ui, hudValue(hud, 'childDeco', HUD_CHILD_DECO));
  const decoCount = hudValue(hud, 'decoCount', HUD_DECO_COUNT);
  const decoX0 = hudValue(hud, 'decoX0', HUD_DECO_X0);
  const decoDx = hudValue(hud, 'decoDx', HUD_DECO_DX);
  const decoY = hudValue(hud, 'decoY', HUD_DECO_Y);
  for (let k = 0; k < decoCount; k += 1) {
    const x = decoX0 + decoDx * k;
    for (const y of decoY) ops.push(...anchoredImageOps(deco, x, y, 9));
  }
  const rule = pick(ui, hudValue(hud, 'childRule', HUD_CHILD_RULE));
  for (const pos of hudValue(hud, 'rulePos', HUD_RULE_POS)) {
    ops.push(...anchoredImageOps(rule, pos.x, pos.y, 9));
  }
  return makeList('rop1', 'planHudOuterDrawList', ops);
}

/** Full idle bottom (GameFrame LBack+RBack: labels + center strip). */
/**
 * @param {any} ui
 * @param {any} touch
 * @param {any} hud
 * @param {any} mapId
 * @returns {any}
 */
export function planHudFullBottomDrawList(ui, touch, hud = ROP1_HUD_DESCRIPTOR, mapId = null) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudFullBottomDrawList', []);
  // Approved ROP1-B240 (S06-V01): the APK always paints child 1 '*MAP'
  // (GameFrame_drawGameLBack 0x3ccd8 MI_DrawImage at (2,398) anchor 0xc)
  // even though loadMiniMap 0x5bd34..0x5bd7c leaves _loadFloor=-1 for
  // maps >= 34, where MiniMap_OnMsgMiniMap 0x56518 returns at 0x56564.
  // Pack 1 hides the label while the current map has no minimap floor
  // (minimapAddress(mapId) === null); the bare strip background shows in
  // its place and every other bottom-HUD element is unchanged. Pack 1
  // maps 0..33, unknown ids and packs 2-6 keep the native label.
  const mapSoftkey = pick(hud, 'id') !== 1 || !Number.isInteger(mapId) || minimapAddress(mapId) !== null;
  const ops = [
    ...backingOps(leftBackingRows()),
    ...backingOps(centerBackingRows()),
    ...backingOps(rightBackingRows()),
  ];
  if (mapSoftkey) {
    const label = hudValue(hud, 'leftLabel', HUD_LEFT_LABEL);
    const leftChild = hudValue(hud, 'childLeftMap', HUD_CHILD_LEFT_MAP);
    ops.push(...anchoredImageOps(pick(ui, leftChild), label.x, label.y, label.anchor));
  }
  // Center strip clips (W<=240 branch): source (sx,0,w,12) of the
  // touch strip to (dx,398) anchor 0x0c (top = 398-12).
  const clipH = hudValue(hud, 'centerClipH', HUD_CENTER_CLIP_H);
  const clipTop = hudValue(hud, 'centerClipY', HUD_CENTER_CLIP_Y) - clipH;
  for (const clip of hudValue(hud, 'centerClips', HUD_CENTER_CLIPS)) {
    if (touch) {
      ops.push(opBlitScreenClip(touch, clip.dx, clipTop, { x: clip.sx, y: 0, w: clip.w, h: clipH }));
    }
  }
  const rightLabel = hudValue(hud, 'rightLabel', HUD_RIGHT_LABEL);
  const rightChild = hudValue(hud, 'childRightMenu', HUD_CHILD_RIGHT_MENU);
  ops.push(...anchoredImageOps(pick(ui, rightChild), rightLabel.x, rightLabel.y, rightLabel.anchor));
  return makeList('rop1', 'planHudFullBottomDrawList', ops);
}

/** EventMgr framed-text right label (EventMgr_drawTextFrame):
 *  'menu' reuses the right rounded backing + child2 MENU CLR
 *  (GameFrame_drawGameRBack), 'skip' the same backing + child5 SKIP
 *  (GameFrame_drawGameSkip). No left/center controls here. */
/**
 * @param {any} kind
 * @param {any} ui
 * @param {any} hud
 * @returns {any}
 */
export function planHudTextRightDrawList(kind, ui, hud = ROP1_HUD_DESCRIPTOR) {
  if (pick(hud, 'id') === 2) return makeList('rop1', 'planHudTextRightDrawList', []);
  const ops = [...backingOps(rightBackingRows())];
  const isMenu = kind === 'menu';
  const label = isMenu
    ? hudValue(hud, 'rightLabel', HUD_RIGHT_LABEL)
    : hudValue(hud, 'skipLabel', HUD_SKIP_LABEL);
  const child = isMenu
    ? hudValue(hud, 'childRightMenu', HUD_CHILD_RIGHT_MENU)
    : hudValue(hud, 'childSkip', HUD_CHILD_SKIP);
  ops.push(...anchoredImageOps(pick(ui, child), label.x, label.y, label.anchor));
  return makeList('rop1', 'planHudTextRightDrawList', ops);
}

/* ------------------------------------------------------------- title banner */

/**
 * @param {any} title
 * @param {any} floorBadgeImage
 * @param {any} policy
 * @param {any} font
 * @returns {any}
 */
function titleBannerOps(title, floorBadgeImage, policy, font) {
  if (!title) return [];
  const effectivePolicy = resolvePaintPolicy(policy);
  const nativeTitle = title.nativeRgb565 === true;
  const plan = titleBannerPlan(
    title.counter,
    title.showW,
    title.showBottom,
    title.floor ?? null,
    nativeTitle,
    effectivePolicy,
  );
  if (!plan) return [];
  // Native: paintNativeAlphaRect black at bandAlpha. Legacy: Canvas
  // globalAlpha bandAlpha/255 over the cleared frame — the same
  // alpha-150-style black band in IR terms.
  const ops = [opFillAlphaRect(0, Math.round(plan.bandY), LOGICAL_WIDTH, 31, plan.bandAlpha, [0, 0, 0])];
  if (!plan.decor) return ops;
  if (floorBadgeImage) {
    // Approved ROP1-B155 (S04-V01): GM_CalcAnchorR 0x3fb44 subtracts
    // w>>1, then GM_DrawImageRotateClip's 0x12 blit (0x3fdfc/0x3fe00 ->
    // GM_CalcAnchor 0x3fabc) subtracts it again, so the APK's odd-width
    // badges land at 60 - 2*(w>>1), one pixel right of the right edge.
    // The port keeps every badge's right edge at x=60 (left = 60 - w).
    // Approved ROP1-B268 (S04-01): APK draws badge opaque alpha 0xff ignoring DM_SetAlpha(r8); port draws native badge at a/255 so the banner fades together.
    const badge = bannerBadgePlan(plan, floorBadgeImage, nativeTitle, plan.decor.alpha, effectivePolicy);
    ops.push(...anchoredImageOps(floorBadgeImage, badge.x, plan.bandY + 2, 0x21, { alpha: badge.alpha }));
  }
  if (nativeTitle || title.text) {
    const lineHeight = (/** @type {any} */ line) => line.y1 - line.y0 + 1;
    ops.push(opFillRect(
      Math.round(plan.decor.line1.x),
      Math.round(plan.decor.line1.y0),
      1,
      lineHeight(plan.decor.line1),
      plan.decor.gray,
    ));
    ops.push(opFillRect(
      Math.round(plan.decor.line2.x),
      Math.round(plan.decor.line2.y0),
      1,
      lineHeight(plan.decor.line2),
      plan.decor.fade,
    ));
    if (title.text) {
      ops.push(textLineOp(
        font,
        title.text,
        plan.decor.text.x,
        plan.decor.text.y,
        plan.decor.fade,
        nativeTitle ? 'left' : 'center',
      ));
    }
  }
  return ops;
}

/** Map-title banner (EvetMgr_drawMapTitle 0x35dd0) paint plan. */
/**
 * @param {any} title
 * @param {any} floorBadgeImage
 * @param {any} policy
 * @param {any} font
 * @returns {any}
 */
export function planTitleBannerDrawList(title, floorBadgeImage, policy = null, font = null) {
  return makeList('rop1', 'planTitleBannerDrawList', titleBannerOps(title, floorBadgeImage, policy, font));
}

/* -------------------------------------------------------------------- popup */

/**
 * @param {any} popup
 * @param {any} font
 * @returns {any}
 */
function popupOps(popup, font) {
  const notice = popupNotice(popup?.keywordId, popup?.heading, popup?.subject);
  let w = 160;
  if (font && typeof font.measureLine === 'function') {
    try {
      w = Math.max(font.measureLine(notice.heading).width, font.measureLine(notice.subject).width) + 24;
    } catch {
      w = 160;
    }
    w = Math.max(80, Math.min(232, w));
  }
  const h = 44;
  const x = Math.round(120 - w / 2);
  const y = 140;
  const roundedW = Math.round(w);
  return [
    opFillRect(x, y, roundedW, h, '#000'),
    opStrokeRect(x, y, roundedW, h, '#aaa'),
    textLineOp(font, notice.heading, 120, y + 8, '#fff', 'center'),
    textLineOp(font, notice.subject, 120, y + 24, '#fff', 'center'),
  ];
}

/** Keyword-acquisition notice: plain readable black/gray box with the
 *  native font (heading + subject), centered above the game. */
/**
 * @param {any} popup
 * @param {any} font
 * @returns {any}
 */
export function planPopupDrawList(popup, font = null) {
  return makeList('rop1', 'planPopupDrawList', popupOps(popup, font));
}

/* -------------------------------------------------------------------- scene */

/**
 * @param {any} showMap
 * @returns {any}
 */
function sceneGeometryFor(showMap) {
  if (!Number.isFinite(showMap?.mapW) || !Number.isFinite(showMap?.mapH)) {
    const displayedW = showMap?.displayedW ?? Math.min(showMap?.mapW ?? VIEWPORT.w, VIEWPORT.w);
    const displayedH = showMap?.displayedH ?? Math.min(showMap?.mapH ?? VIEWPORT.h, VIEWPORT.h);
    return {
      mapW: showMap?.mapW ?? displayedW,
      mapH: showMap?.mapH ?? displayedH,
      camX: 0,
      camY: 0,
      originX: VIEWPORT.x + ((VIEWPORT.w - displayedW) >> 1),
      originY: VIEWPORT.y + ((VIEWPORT.h - displayedH) >> 1),
      displayedW,
      displayedH,
    };
  }
  const geometry = viewportGeometry(showMap.mapW, showMap.mapH, showMap.camera?.x, showMap.camera?.y);
  // Only the Pack1 host supplies nativeShake. Other packs/callers keep
  // their existing geometry; the still show-box clip is not displaced.
  if (showMap.nativeShake) {
    geometry.originX += Number.isInteger(showMap.nativeShake.dx) ? showMap.nativeShake.dx : 0;
    geometry.originY += Number.isInteger(showMap.nativeShake.dy) ? showMap.nativeShake.dy : 0;
  }
  return geometry;
}

/**
 * @param {any} value
 * @returns {any}
 */
function imageLikeOrNull(value) {
  return isImageLike(value) ? value : null;
}

/**
 * @param {any} resolved
 * @param {any} state
 * @returns {any}
 */
function resolveSceneShowMap(resolved, state) {
  if (resolved && 'showMap' in resolved) return resolved.showMap;
  if (pick(state, 'map') && !pick(state, 'skipMap')) return state.map;
  return null;
}

/**
 * @param {any} resolved
 * @param {any} opts
 * @returns {any}
 */
function sceneParts(resolved, opts) {
  const state = firstDefined(pick(resolved, 'state'), resolved, {});
  const showMap = resolveSceneShowMap(resolved, state);
  const hud = firstDefined(pick(resolved, 'hud'), pick(state, 'hud'));
  const rawPolicy = firstDefined(
    pick(opts, 'policy'),
    pick(opts, 'patchPolicy'),
    pick(state, 'patchPolicy'),
    pick(showMap, 'patchPolicy'),
    pick(resolved, 'patchPolicy'),
  );
  const badge = pick(state, 'badge');
  const title = pick(state, 'title');
  return {
    state,
    showMap,
    geometry: pick(resolved, 'geometry') ?? (showMap ? sceneGeometryFor(showMap) : null),
    background: firstDefined(
      pick(resolved, 'background'),
      imageLikeOrNull(pick(showMap, 'background')),
      imageLikeOrNull(pick(state, 'background')),
    ),
    mapImages: firstDefined(
      pick(resolved, 'mapImages'),
      pick(resolved, 'spriteImages'),
      pick(showMap, 'spriteImages'),
      [],
    ),
    fxImages: firstDefined(pick(resolved, 'fxImages'), pick(resolved, 'effectSpriteImages')),
    fxImage: pick(resolved, 'fxImage') ?? null,
    closeupImage: pick(resolved, 'closeupImage') ?? null,
    faceImages: pick(resolved, 'faceImages') ?? null,
    iconImages: pick(resolved, 'iconImages') ?? null,
    mapCursor: firstDefined(pick(resolved, 'mapCursor'), pick(resolved, 'cursor'), pick(showMap, 'cursor')),
    hud,
    hudGeo: firstDefined(pick(hud, 'descriptor'), pick(resolved, 'hudDescriptor'), ROP1_HUD_DESCRIPTOR),
    hudUi: firstDefined(
      pick(resolved, 'hudUi'),
      pick(resolved, 'hudImages'),
      pick(hud, 'uiImages'),
      pick(hud, 'ui'),
      [],
    ),
    hudTouch: firstDefined(pick(resolved, 'hudTouch'), pick(hud, 'touch'), pick(hud, 'touchImage')),
    timerStrip: firstDefined(pick(resolved, 'timerStrip'), pick(state, 'timerStrip')),
    arrowImage: pick(resolved, 'arrowImage') ?? null,
    badgeImage: firstDefined(pick(resolved, 'badgeImage'), imageLikeOrNull(pick(badge, 'image'))),
    floorBadgeImage: firstDefined(
      pick(resolved, 'floorBadgeImage'),
      imageLikeOrNull(pick(title, 'badgeImage')),
      imageLikeOrNull(pick(title, 'badge')),
    ),
    font: firstDefined(pick(opts, 'font'), pick(resolved, 'font'), pick(state, 'font')),
    policy: resolvePaintPolicy(rawPolicy),
  };
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function badgeOpsFor(ctx) {
  const badge = ctx.state.badge;
  if (!badge || !ctx.badgeImage) return [];
  return [
    ...anchoredImageOps(ctx.badgeImage, 4, 55, 9),
    textLineOp(ctx.font, badge.name, 17, 56, 'rgb(220,220,220)', 'left'),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function composedMapOptions(ctx) {
  const showMap = ctx.showMap;
  return {
    flipH: showMap.bgTransform?.flipH === true,
    flipV: showMap.bgTransform?.flipV === true,
    flashlight: showMap.flashlight ?? null,
    cursor: ctx.mapCursor,
    mapEffect: showMap.mapEffect ?? null,
    focusSpot: showMap.focusSpot ?? null,
    nativeFocusLcdClip: showMap.nativeFocusLcdClip === true,
    nativeCursorBoundary: showMap.nativeCursorBoundary === true,
    nativeCursorPaint: showMap.nativeCursorPaint,
    nativeBadgePaint: () => badgeOpsFor(ctx),
    nativeShake: showMap.nativeShake ?? null,
    nativeShakeActive: showMap.nativeShakeActive === true,
    approvedB410: showMap.approvedB410 === true,
    patchPolicy: ctx.policy,
    covered: showMap.covered === true,
  };
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneMapSceneOps(ctx) {
  const options = composedMapOptions(ctx);
  const ops = mapOps(
    ctx.geometry,
    ctx.background,
    ctx.mapImages,
    ctx.showMap.sprites ?? [],
    ctx.showMap.markers ?? [],
    options,
  );
  // Transfer-target badge (Map_drawImgSelPerson 0x4f5bc via drawMap
  // 0x4fb3c..0x4fb60: after Cursor_drawCursor, before the outer HUD):
  // p/_IMG_G_UI child 0 (10x12) at (DPX+4, DPY+3) = (4,55) anchor 9
  // plus the CharInfo_getName 0x4a8a4 recipient name (CSV bank 4 col 5)
  // in RGB(220,220,220) at (DPX+10+7, DPY+4) = (17,56), bitmap font.
  // drawMap's covered early return also precedes this badge branch
  // (0x4f7b0 -> 0x4fa9c); the separately composed outer HUD still runs.
  // With the native cursor boundary the badge already painted through
  // the nativeBadgePaint callback inside the map.
  if (ctx.showMap.covered !== true && ctx.showMap.nativeCursorBoundary !== true) {
    ops.push(...badgeOpsFor(ctx));
  }
  return ops;
}

/**
 * @param {any} state
 * @param {any} timerStrip
 * @param {any} policy
 * @returns {any}
 */
function timerOps(state, timerStrip, policy) {
  if (!state.timer || !timerStrip) return [];
  const remainingMs = typeof state.timer.sample === 'function'
    ? state.timer.sample()
    : state.timer.remainingMs;
  if (remainingMs === null) return [];
  const ops = [];
  for (const draw of timerDigitDraws(remainingMs, policy)) {
    // internalGrpCopyFrameBuffer 0x5f144..0x5f15c/0x5f1e8: a negative
    // whole-digit source crop has no intersection with the strip.
    if (draw.srcX < 0) continue;
    ops.push(opBlit(timerStrip, draw.x, TIMER_Y, {
      sx: draw.srcX,
      sy: 0,
      sw: TIMER_DIGIT_W,
      sh: TIMER_DIGIT_H,
      dw: TIMER_DIGIT_W,
      dh: TIMER_DIGIT_H,
    }));
  }
  return ops;
}

/**
 * EventMgr_drawAlpha 0x35844 overlay paint. Native 565 mode uses the exact
 * held-colour fill for stored alpha 0 (Approved ROP1-B161); when the policy
 * disables that ID the held colour is blended at alpha 255 like the APK.
 * @param {any} overlay
 * @param {any} policy
 * @returns {any}
 */
function sceneOverlayOps(overlay, policy) {
  if (!overlay || !(overlay.opacity > 0)) return [];
  if (!overlay.nativeRgb565) {
    const alpha = opacityToAlpha255(overlay.opacity);
    return [opFillAlphaRect(
      0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, alpha, rgbTriple(overlay.color || '#000'),
    )];
  }
  const opacity = clamp01(overlay.opacity);
  const effectivePolicy = resolvePaintPolicy(policy);
  const held = overlay.storedAlpha === 0 || opacity === 1;
  const color = rgbTriple(overlay.nativeRgb565);
  // Approved ROP1-B161 (S04-01): the APK's EventMgr_drawAlpha 0x35844 blends a held opaque colour (stored alpha 0) at alpha 255 over the exact DM_FillRectRGB, so a non-zero multiple of 8 lands one RGB565 step darker; the port fills that held colour at exact RGB565 truncation and keeps the /256 mix for stored alpha 1..254.
  if (!held) {
    return [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, Math.round(opacity * 255), color)];
  }
  if (!effectivePolicy.isEnabled('ROP1-B161')) {
    return [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 255, color)];
  }
  firePatch(effectivePolicy, 'ROP1-B161', 'renderer.paintSceneOverlay.exactFill', {
    storedAlpha: overlay.storedAlpha,
    opacity,
  });
  return [opFillRect565(
    0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, pack565Rgb(color[0], color[1], color[2]),
  )];
}

/** Native owner order: outer → full idle bottom → timer → overlay. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneStatusOps(ctx) {
  const ops = [];
  if (ctx.hud && ctx.hud.outer) ops.push(...planHudOuterDrawList(ctx.hudUi, ctx.hudGeo).ops);
  if (ctx.hud && ctx.hud.bottom === 'full') {
    ops.push(...planHudFullBottomDrawList(ctx.hudUi, ctx.hudTouch, ctx.hudGeo, ctx.hud.mapId ?? null).ops);
  }
  // Countdown readout (GameFrame_drawTimer 0x3d240) after the bottom HUD.
  ops.push(...timerOps(ctx.state, ctx.timerStrip, ctx.policy));
  ops.push(...sceneOverlayOps(ctx.state.overlay, ctx.policy));
  return ops;
}

/** Transient effect sprite/image plus the opcode-36 closeup clue. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneEffectsOps(ctx) {
  const { state } = ctx;
  const ops = [];
  if (state.effectSprite) {
    ops.push(...spritePartOps(ctx.fxImages ?? [], state.effectSprite.parts ?? [], state.effectSprite.x, state.effectSprite.y, {
      skipOutOfRange: state.effectSprite.nativeGbm === true,
    }));
  }
  if (state.effectImage && ctx.fxImage) {
    ops.push(...anchoredImageOps(
      ctx.fxImage, state.effectImage.x, state.effectImage.y, state.effectImage.anchor ?? 9,
    ));
  }
  // Opcode-36 closeup clue (EventMgr_drawCloseUp): black200 full
  // screen, then the source image at its screen position, before
  // face/text. It clears with the native text/closeup state.
  if (state.closeup) {
    ops.push(opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 200, [0, 0, 0]));
    if (ctx.closeupImage) {
      ops.push(opBlit(ctx.closeupImage, Math.round(state.closeup.x), Math.round(state.closeup.y)));
    }
  }
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneFaceOps(ctx) {
  const face = ctx.state.face;
  if (!face) return [];
  const base = face.partsBase ?? face.partsStatic ?? [];
  const expr = face.partsExpr ?? [];
  return [
    ...spritePartOps(ctx.faceImages ?? [], base, face.x, face.y),
    ...spritePartOps(ctx.faceImages ?? [], expr, face.x, face.y),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneFrameOps(ctx) {
  const frame = ctx.state.frame;
  if (!frame) return [];
  // GMenuFrame_drawDscBoxFrame 0x3ac70..0x3ac88: black alpha150.
  return [
    opFillAlphaRect(
      frame.x, frame.y, frame.w, frame.h,
      toAlpha255(frame.fillAlpha ?? 150 / 255), [0, 0, 0],
    ),
    opStrokeRect(frame.x, frame.y, frame.w, frame.h, frame.border ?? '#aaa'),
  ];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneNameOps(ctx) {
  const name = ctx.state.name;
  if (!name) return [];
  if (!Number.isFinite(name.x) || !Number.isFinite(name.y)) {
    throw new TypeError('scene-plan: name x/y must be finite');
  }
  const ops = [];
  // Exact native namebox first (white 180/255 + slant strips), then name.
  if (name.box) {
    const alpha = Math.round(NAMEBOX_FILL_ALPHA * 255);
    ops.push(opFillAlphaRect(name.box.x, name.box.y, name.box.w, name.box.h, alpha, [255, 255, 255]));
    for (const slant of name.slants || []) {
      ops.push(opFillAlphaRect(slant.x, slant.y, slant.w, slant.h, alpha, [255, 255, 255]));
    }
  }
  ops.push(textLineOp(
    ctx.font,
    name.text,
    name.x,
    name.y,
    name.color || (name.box ? '#000' : '#fff'),
    name.align || 'left',
  ));
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
function sceneTextOps(ctx) {
  const text = ctx.state.text;
  if (!text) return [];
  if (!Number.isFinite(text.x) || !Number.isFinite(text.y)) {
    throw new TypeError('scene-plan: text x/y must be finite');
  }
  // Icon art draws at the text.js `drawX` pen (the native pixelPen - 3
  // offset already lives in text.js); never subtract 3 a second time.
  return [opTextPage(text.page, text.x, text.y, {
    defaultColor: text.defaultColor ?? '#ffffff',
    colorOverride: text.colorOverride ?? null,
    lineHeight: text.lineHeight ?? 15,
    icons: ctx.iconImages ?? text.icons ?? null,
  })];
}

/** Face/frame/name, then the framed-text right label, then the text page. */
/**
 * @param {any} ctx
 * @returns {any}
 */
function planSceneDialogueOps(ctx) {
  const ops = [
    ...sceneFaceOps(ctx),
    ...sceneFrameOps(ctx),
    ...sceneNameOps(ctx),
  ];
  // Original frame/name→right-label→text order (EventMgr_drawTextFrame):
  // the framed-text right softkey paints after the namebox/name and
  // before the text/dn-arrow. Mode 2/3 never reaches this branch.
  if (ctx.hud && (ctx.hud.textRight === 'menu' || ctx.hud.textRight === 'skip')) {
    ops.push(...planHudTextRightDrawList(ctx.hud.textRight, ctx.hudUi, ctx.hudGeo).ops);
  }
  ops.push(...sceneTextOps(ctx));
  return ops;
}

/** Authentic opening composition in native EventMgr_Render order:
 *  clear -> map (skipped when skipMap/mode 2) -> badge -> HUD outer ->
 *  full bottom -> timer -> overlay -> effect sprite -> effect image ->
 *  closeup -> face + frame + name -> HUD textRight -> text -> popup ->
 *  arrow -> optional extraOps (choice/acquire) -> map title banner. */
/**
 * @param {any} resolved
 * @param {any} opts
 * @returns {any}
 */
export function planSceneDrawList(resolved, opts = {}) {
  const options = opts ?? {};
  const ctx = sceneParts(resolved, options);
  const { state } = ctx;
  const ops = [opClear(0)];
  if (ctx.showMap) ops.push(...sceneMapSceneOps(ctx));
  ops.push(...sceneStatusOps(ctx));
  ops.push(...sceneEffectsOps(ctx));
  ops.push(...planSceneDialogueOps(ctx));
  if (state.popup) ops.push(...popupOps(state.popup, ctx.font));
  // Dn-arrow (EventMgr_drawTextFrame 0x36f34..0x36f68 via
  // EventMgr_drawDnArrow 0x36114): p/RMGC child 4 (9x7) at
  // (frame.x+218, frame.y+frame.h-8) anchor 9 once the page is fully
  // revealed, 1px up when MainFrame%6==1. Painted after the text.
  if (state.arrow && ctx.arrowImage) {
    const arrowY = state.arrow.up ? state.arrow.y - 1 : state.arrow.y;
    ops.push(...anchoredImageOps(ctx.arrowImage, state.arrow.x, arrowY, 9));
  }
  // Native EventMgr_Render order (0x39798->0x3979c->0x39724): the genuine
  // acquisition popup paints after arrow/choice and before the title.
  ops.push(...callbackOps(options.choice));
  ops.push(...callbackOps(options.acquire));
  ops.push(...callbackOps(options.extraOps));
  if (state.title) {
    ops.push(...titleBannerOps(state.title, ctx.floorBadgeImage, ctx.policy, ctx.font));
  }
  return makeList('rop1', 'planSceneDrawList', ops);
}

/* ------------------------------------------------------------------ minimap */

/**
 * @param {any} loaded
 * @param {any} index
 * @param {any} entry
 * @returns {any}
 */
function loadedImagesFor(loaded, index, entry) {
  if (Array.isArray(loaded)) {
    const value = loaded[index];
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return [value];
  }
  return entry.images ?? [];
}

/** Native minimap overlay (MiniMap_Render 0x56598..66b8) paint plan:
 *  full-screen black dimmer, note skin, every visited sequence (dir 1),
 *  current room (dir 2), then floor/name titles right-aligned, then the
 *  cancel icon. Unavailable plans paint nothing. */
/**
 * @param {any} plan
 * @param {any} loaded
 * @param {any} cancelImage
 * @param {any} options
 * @returns {any}
 */
export function planMinimapDrawList(plan, loaded, cancelImage = null, options = {}) {
  if (!plan || typeof plan !== 'object' || plan.available !== true) {
    return makeList('rop1', 'planMinimapDrawList', []);
  }
  const font = options?.font ?? (typeof options?.measureLine === 'function' ? options : null);
  const cancel = cancelImage ?? options?.cancelImage ?? null;
  // Pack1 MiniMap_Render uses DM_FillRectAlphaRGB black200: integer
  // /256 over truncated RGB565 channels. The legacy Canvas path uses
  // MINIMAP_DIMMER_ALPHA (200/255), which converts back to alpha 200.
  const dimmerAlpha = options?.nativeRgb565 === false
    ? Math.round(MINIMAP_DIMMER_ALPHA * 255)
    : 200;
  const ops = [opFillAlphaRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, dimmerAlpha, [0, 0, 0])];
  const entries = [plan.note, ...(plan.drawList ?? []), plan.currentRoomDraw].filter(Boolean);
  entries.forEach((entry, index) => {
    const images = loadedImagesFor(loaded, index, entry);
    ops.push(...spritePartOps(images, entry.parts ?? [], entry.x ?? 120, entry.y ?? 200));
  });
  for (const title of plan.titles || []) {
    ops.push(textLineOp(font, title.text, title.x, title.y, title.color || '#000', title.align || 'right'));
  }
  if (cancel) {
    if (Number.isFinite(cancel.width) && Number.isFinite(cancel.height)) {
      validateMinimapCancelArt(cancel);
    }
    ops.push(...anchoredImageOps(cancel, MINIMAP_CANCEL_ART.x, MINIMAP_CANCEL_ART.y, MINIMAP_CANCEL_ART.anchor, {
      fallbackW: MINIMAP_CANCEL_ART.w,
      fallbackH: MINIMAP_CANCEL_ART.h,
    }));
  }
  return makeList('rop1', 'planMinimapDrawList', ops);
}

/** Product status text on black (renderer renderStatus). */
/**
 * @param {any} state
 * @returns {any}
 */
export function planStatusDrawList(state) {
  const lines = Array.isArray(state) ? state : (state?.lines ?? []);
  const ops = [opClear(0)];
  lines.forEach((/** @type {any} */ line, /** @type {any} */ index) => {
    ops.push(opTextLineRaw(String(line), LOGICAL_WIDTH / 2, 150 + index * 22, '#fff', 'center', null));
  });
  return makeList('rop1', 'planStatusDrawList', ops);
}
