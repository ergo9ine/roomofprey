// @ts-check
/** Scene-plan shared constants, radii, banner policy and alpha helpers (leaf). */
import { PackError } from '../../primitives/errors.js';
import { getActivePatchPolicy } from '../../contracts/patch-policy.js';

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
    throw new PackError('MINIMAP_CANCEL_ERROR', 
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
export function resolvePaintPolicy(policy) {
  return policy ?? getActivePatchPolicy();
}

/**
 * @param {any} policy
 * @param {any} id
 * @param {any} site
 * @param {any} detail
 * @returns {any}
 */
export function firePatch(policy, id, site, detail) {
  if (policy && typeof policy.patchFired === 'function') {
    policy.patchFired({ id, site, detail });
  }
}

/**
 * @param {any} policy
 * @param {any} nativeRgb565
 * @returns {any}
 */
export function b268DividerFades(policy, nativeRgb565) {
  return nativeRgb565 === true && policy.isEnabled('ROP1-B268');
}

/**
 * @param {any} policy
 * @param {any} scaled
 * @param {any} alpha
 * @returns {any}
 */
export function fireB268Divider(policy, scaled, alpha) {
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
export function bannerSlideFor(counter) {
  if (counter >= 22) return -4 * (23 - counter);
  return counter >= 3 ? -8 : -4 * (5 - counter);
}

/**
 * @param {any} counter
 * @returns {any}
 */
export function bannerBandAlpha(counter) {
  if (counter === 23 || counter === 1) return 50;
  return counter === 22 || counter === 2 ? 130 : 190;
}

/**
 * @param {any} counter
 * @returns {any}
 */
export function bannerDecorAlpha(counter) {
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
export function bannerBadgePlan(plan, image, nativeTitle, decorAlpha, policy) {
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
export function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Renderer alphas are 0..1 (Canvas globalAlpha); the IR blit domain is
 *  0..255. Values above 1 are already in the 255 domain and pass through. */
/**
 * @param {any} value
 * @returns {any}
 */
export function toAlpha255(value) {
  if (!Number.isFinite(value)) return 255;
  if (value <= 1) return Math.round(clamp01(value) * 255);
  return Math.round(Math.min(255, Math.max(0, value)));
}

/**
 * @param {any} opacity
 * @returns {any}
 */
export function opacityToAlpha255(opacity) {
  return Math.round(clamp01(opacity) * 255);
}

/**
 * @param {any} color
 * @param {any} fallback
 * @returns {any}
 */
export function rgbTriple(color, fallback = [0, 0, 0]) {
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
