// @ts-check
/** Title-banner and popup draw-list planning. */
import { popupNotice } from '../scene.js';
import { LOGICAL_WIDTH, bannerBadgePlan, resolvePaintPolicy, titleBannerPlan } from './shared.js';
import { anchoredImageOps, makeList, opFillAlphaRect, opFillRect, opStrokeRect, textLineOp } from './ops.js';

/**
 * @param {any} title
 * @param {any} floorBadgeImage
 * @param {any} policy
 * @param {any} font
 * @returns {any}
 */
export function titleBannerOps(title, floorBadgeImage, policy, font) {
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
export function popupOps(popup, font) {
  const notice = popupNotice(popup?.keywordId, popup?.heading, popup?.subject);
  let w = 160;
  if (font && typeof font.measureLine === 'function') {
    try {
      w = Math.max(font.measureLine(notice.heading).width, font.measureLine(notice.subject).width) + 24;
    } catch { /* expected: unmeasurable font text falls back to the default popup width */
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
