// @ts-check
/** Native credits render plans + guarded canvas paint.
 *
 * Contract: `.analysis/opencode/native-gameover-presentation-contract.md`
 * (credits section) plus `GameOver_StepDraw` in
 * `native-menu-family-a-original-disassembly.txt`. Coordinates are
 * original 240x400 logical px.
 *
 * Plans are pure data over a `createNativeCredits` snapshot plus the
 * exact linked texts (t/_T_S group6 via the current resource functions;
 * never invented). Painting uses a LOCAL plain H2 text mode (never the
 * shared dialogue `layoutText` path): every original ASCII byte
 * (including `a`..`i`, which are help icons ONLY in the dialogue
 * renderer) and every Korean glyph draws with proper 7/11 advances,
 * centered lines, and raw `;` paragraph controls. The shared dialogue
 * parser/renderer is untouched. Multi-line overflow past max1000 throws
 * instead of truncating. Missing font throws BEFORE any canvas write
 * (zero partial visible writes). Stale owners never paint.
 *
 * Provenance:
 * - Each draw clears black and sets text RGB200; text0 while phase0,
 *   text1 otherwise, centerX120 width240 max1000 via HF_DrawTextAnchorH2
 *   ordinary ASCII path (0x48720..38, 0x4886c onward; no a..i icon case).
 * - Eight top/bottom black alpha bands after text use height floor(H/15)
 *   (26 at H400) from the raw `StepDraw 0x3e070..dc` loop: four
 *   iterations, each a top then a bottom alpha fill, in exact native
 *   call order top250/bottom100, top200/bottom150, top150/bottom200,
 *   top100/bottom250 at y 0/296, 26/322, 52/348, 78/374.
 * - Phase2 fade uses counter*250/10; the counter10 fade is painted
 *   BEFORE release at 0x3e15c..17c, so the host must paint the terminal
 *   state and then call `confirmCreditsPainted` (never complete on
 *   `step()` alone).
 */

import {
  CREDITS_LINE_WIDTH,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  SCREEN_CENTER_Y,
  TEXT_RGB,
  creditsBandHeight,
  creditsFadeForCounter,
} from '../ui/native-credits.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';

export const CREDITS_TEXT_POS = Object.freeze({ x: 120, width: 240, maxLines: 1000 });
export const CREDITS_TEXT_COLOR = '#c8c8c8';
/** Credits roll row stride: 15px (HF_DrawTextAnchorH2 adds 15 on newlines/wrap
 * at 0x4874c,0x4899c,0x489dc,0x48a8c,0x48d6c). StepLoad's 11*lineCount is a
 * completion-threshold multiplier, not this glyph row stride. */
export const CREDITS_LINE_HEIGHT = 15;
/** Last-row clearance for the browser full-text boundary: the final row top
 * plus an 11px glyph extent must clear the viewport top (lastY+11<=0). This
 * 11 is a viewport-clearance height, not the 15px row stride above. */
export const CREDITS_GLYPH_HEIGHT = 11;
/** Native StepDraw band loop order (top then bottom per iteration). */
export const CREDITS_BAND_TOP_YS = Object.freeze([0, 26, 52, 78]);
export const CREDITS_BAND_TOP_ALPHAS = Object.freeze([250, 200, 150, 100]);
export const CREDITS_BAND_BOTTOM_YS = Object.freeze([296, 322, 348, 374]);
export const CREDITS_BAND_BOTTOM_ALPHAS = Object.freeze([100, 150, 200, 250]);

const COLOR_CONTROLS = new Set(['&', '|', '{', '}', '$', '\\']);

/**
 * @param {any} ch
 * @returns {boolean}
 */
function isAscii(ch) {
  const code = ch.codePointAt(0);
  return code >= 32 && code <= 126;
}

/**
 * @param {any} ch
 * @param {any} font
 * @returns {number}
 */
function advanceForPlain(ch, font) {
  if (font && typeof font.advanceForChar === 'function') {
    try {
      const v = font.advanceForChar(ch);
      if (Number.isInteger(v) && v > 0) return v;
    } catch {
      // expected: fall through to source-backed 7/11 below
    }
  }
  return isAscii(ch) ? 7 : 11;
}

/**
 * @param {any} ch
 * @param {any} font
 * @returns {number}
 */
function extentForPlain(ch, font) {
  if (font && typeof font.extentForChar === 'function') {
    try {
      const v = font.extentForChar(ch);
      if (Number.isInteger(v) && v > 0) return v;
    } catch {
      // expected: fall through to source-backed extent below
    }
  }
  return isAscii(ch) ? 6 : 10;
}

/**
 * Local plain-H2 layout: raw credits text -> centered lines of glyphs.
 * `;` forces a line (repeated `;` keeps blank lines); color controls
 * are zero-width; `a`..`i` are ORDINARY letters here; ASCII advance7 /
 * Korean advance11 with the inclusive occupied-extent wrap rule
 * (pen+extent must fit width). Leading spaces never start a line.
 * Returns frozen `{ lines: [{ width, items: [{ char, x, advance }] }] }`.
 * @param {any} text
 * @param {any} [opts]
 * @returns {any}
 */
export function layoutCreditsPlainText(text, opts = {}) {
  if (typeof text !== 'string') throw new TypeError('native-credits-render: text must be a string');
  const { font = null, width = CREDITS_LINE_WIDTH } = opts;
  if (!Number.isInteger(width) || width < 1) throw new RangeError('native-credits-render: width must be >= 1');
  /** @type {any[]} */
  const lines = [];
  /** @type {any[]} */
  let items = [];
  let pen = 0;
  const commit = () => {
    lines.push(Object.freeze({ width: pen, items: Object.freeze(items.map((it) => Object.freeze({ ...it }))) }));
    items = [];
    pen = 0;
  };
  const hasDrawable = () => items.length > 0;
  const chars = [...text];
  let t = 0;
  while (t < chars.length) {
    const ch = chars[t];
    if (COLOR_CONTROLS.has(ch)) { t += 1; continue; }
    if (ch === ';') {
      t += 1;
      while (t < chars.length && chars[t] === ' ') t += 1;
      commit();
      continue;
    }
    if (!hasDrawable() && ch === ' ') { t += 1; continue; }
    const extent = extentForPlain(ch, font);
    const advance = advanceForPlain(ch, font);
    if (pen + extent > width && hasDrawable()) {
      commit();
      if (ch === ' ') { t += 1; continue; }
      continue;
    }
    items.push({ char: ch, x: pen, advance });
    pen += advance;
    t += 1;
  }
  commit();
  return Object.freeze({ width, lines: Object.freeze(lines) });
}

/**
 * @param {any} state
 * @returns {any}
 */
function planHeader(state) {
  if (!state || typeof state !== 'object' || !state.owner || typeof state.owner !== 'object') {
    throw new TypeError('native-credits-render: plans require a state with an opaque owner identity');
  }
  if (!Number.isInteger(state.revision) || !Number.isInteger(state.generation)) {
    throw new TypeError('native-credits-render: plans require integer revision/generation');
  }
  if (!Number.isInteger(state.phase) || state.phase < 0 || state.phase > 2) {
    throw new RangeError(`native-credits-render: phase 0..2 required, got ${String(state.phase)}`);
  }
  return {
    owner: state.owner,
    revision: state.revision,
    generation: state.generation,
    phase: state.phase,
    y: state.y,
    counter: state.counter,
    threshold: state.threshold,
  };
}

/**
 * Pure credits plan. `texts` is `{ roll, end }` (exact t/_T_S entries).
 * Ops: black fill, centered plain-H2 bitmap text at the state's y,
 * eight black alpha bands (26px at H400) after text in exact native
 * top/bottom call order, plus a full black fade in phase2 keyed by
 * counter*250/10.
 * @param {any} state
 * @param {any} texts
 * @returns {any}
 */
export function creditsPlan(state, texts) {
  const header = planHeader(state);
  if (!texts || typeof texts.roll !== 'string' || typeof texts.end !== 'string') {
    throw new TypeError('native-credits-render: creditsPlan needs exact { roll, end } texts');
  }
  const bandH = creditsBandHeight(LOGICAL_HEIGHT);
  /** @type {any[]} */
  const ops = [
    { op: 'fill' },
    {
      op: 'text',
      textId: state.phase === 0 ? 'credits:roll' : 'credits:end',
      text: state.phase === 0 ? texts.roll : texts.end,
      x: CREDITS_TEXT_POS.x,
      y: state.y,
      width: CREDITS_TEXT_POS.width,
      maxLines: CREDITS_TEXT_POS.maxLines,
      color: CREDITS_TEXT_COLOR,
      align: 'center',
    },
  ];
  for (let i = 0; i < 4; i += 1) {
    ops.push({
      op: 'band', x: 0, y: CREDITS_BAND_TOP_YS[i], w: LOGICAL_WIDTH, h: bandH,
      alpha: CREDITS_BAND_TOP_ALPHAS[i] / 255,
    });
    ops.push({
      op: 'band', x: 0, y: CREDITS_BAND_BOTTOM_YS[i], w: LOGICAL_WIDTH, h: bandH,
      alpha: CREDITS_BAND_BOTTOM_ALPHAS[i] / 255,
    });
  }
  if (state.phase === 2) {
    ops.push({ op: 'fade-black', alpha: creditsFadeForCounter(state.counter) / 255 });
  }
  void TEXT_RGB;
  void SCREEN_CENTER_Y;
  return Object.freeze({ view: 'credits', ...header, ops: Object.freeze(ops) });
}

/**
 * @param {any} op
 * @returns {void}
 */
function validateCreditsOp(op) {
  if (op.op !== 'fill' && op.op !== 'text' && op.op !== 'band' && op.op !== 'fade-black') {
    throw new Error(`native-credits-render: unknown plan op ${String(op.op)}`);
  }
  if (op.op === 'band') {
    if (!Number.isInteger(op.x) || !Number.isInteger(op.y) || !Number.isInteger(op.w) || !Number.isInteger(op.h)) {
      throw new TypeError('native-credits-render: band rect must be integers');
    }
    if (typeof op.alpha !== 'number' || !(op.alpha >= 0 && op.alpha <= 1)) {
      throw new RangeError('native-credits-render: band alpha must be 0..1');
    }
  }
}

/**
 * All validation precedes any canvas write; layout runs before the
 * per-op validation loop exactly as the monolithic painter did.
 * Returns the paint context bag `{ renderer, font, laid }`.
 * @param {any} renderer
 * @param {any} plan
 * @returns {any}
 */
function validateCreditsPlanForPaint(renderer, plan) {
  if (!renderer || !renderer.ctx || typeof renderer.ctx.fillRect !== 'function') {
    throw new TypeError('native-credits-render: renderer with a 2d context required');
  }
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-credits-render: plan with ops required');
  const textOp = plan.ops.find(/** @type {(op: any) => boolean} */ ((op) => op.op === 'text'));
  if (!textOp) throw new TypeError('native-credits-render: credits plan needs a text op');
  if (typeof textOp.text !== 'string') throw new TypeError('native-credits-render: text op needs a string');
  if (!Number.isInteger(textOp.width) || textOp.width < 1) {
    throw new RangeError('native-credits-render: text width must be >= 1');
  }
  const font = renderer.font;
  if (!font || typeof font.drawGlyph !== 'function') {
    throw new Error('native-credits-render: recovered bitmap font required for credits text');
  }
  const laid = layoutCreditsPlainText(textOp.text, { font, width: textOp.width });
  if (laid.lines.length > (textOp.maxLines ?? 1000)) {
    throw new Error('native-credits-render: credits text overflows its frame; refusing to truncate');
  }
  for (const op of plan.ops) validateCreditsOp(op);
  return { renderer, font, laid };
}

/**
 * @param {any} bag
 * @param {any} rect
 * @param {any} alpha
 * @returns {void}
 */
function paintCreditsAlphaBlack(bag, rect, alpha) {
  const ctx = bag.renderer.ctx;
  if (bag.nativeAlpha) {
    paintNativeAlphaRect(ctx, rect, Math.round(alpha * 255));
  } else {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  }
  ctx.globalAlpha = 1;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintCreditsTextOp(bag, op) {
  const { renderer, font, laid } = bag;
  const originX = op.x - (op.width >> 1);
  for (let li = 0; li < laid.lines.length; li += 1) {
    const line = laid.lines[li];
    const off = line.width >= op.width ? 0 : ((op.width - line.width) >> 1);
    const py = op.y + li * CREDITS_LINE_HEIGHT;
    for (const it of line.items) {
      font.drawGlyph(renderer.ctx, it.char, originX + off + it.x, py, op.color || '#fff');
    }
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintCreditsOp(bag, op) {
  const { renderer } = bag;
  if (op.op === 'fill') {
    renderer.ctx.globalAlpha = 1;
    renderer.ctx.fillStyle = '#000';
    renderer.ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  } else if (op.op === 'text') {
    paintCreditsTextOp(bag, op);
  } else if (op.op === 'band') {
    paintCreditsAlphaBlack(bag, op, op.alpha);
  } else if (op.op === 'fade-black') {
    paintCreditsAlphaBlack(bag, { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }, op.alpha);
  }
}

/**
 * Paint a credits plan with the local plain-H2 mode. Requires the
 * recovered bitmap font for the width-constrained text op; without it
 * the paint throws instead of substituting a system font. All
 * validation precedes any canvas write.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [input]
 * @returns {string}
 */
export function paintCreditsPlan(renderer, assets, plan, { nativeAlpha = false } = {}) {
  const bag = validateCreditsPlanForPaint(renderer, plan);
  bag.nativeAlpha = nativeAlpha;
  for (const op of plan.ops) paintCreditsOp(bag, op);
  void assets;
  return 'painted';
}

/**
 * Owner-guarded paint: stale plans touch no canvas.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} current
 * @param {any} options
 * @returns {string}
 */
export function paintCreditsPlanGuarded(renderer, assets, plan, current, options) {
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintCreditsPlan(renderer, assets, plan, options);
}

/**
 * @param {any} plan
 * @param {any} current
 * @returns {boolean}
 */
function isCurrentOwnerPlan(plan, current) {
  if (!plan || typeof plan.owner !== 'object' || !current) return false;
  return plan.owner === current.owner && plan.revision === current.revision;
}

/**
 * Async preparation with post-await owner recheck. Resolves assets,
 * rechecks the LIVE owner, and paints. Never emits completion itself:
 * the host calls `confirmCreditsPainted` only after this returns
 * `'painted'` for the terminal fade. Rejections/stale/destroyed plans
 * paint nothing and emit nothing.
 * @param {any} renderer
 * @param {any} resolveAssets
 * @param {any} plan
 * @param {any} getCurrent
 * @param {any} options
 * @returns {Promise<string>}
 */
export async function prepareAndPaintCredits(renderer, resolveAssets, plan, getCurrent, options) {
  if (typeof resolveAssets !== 'function') throw new TypeError('native-credits-render: resolveAssets function required');
  if (typeof getCurrent !== 'function') throw new TypeError('native-credits-render: getCurrent function required');
  const assets = await resolveAssets();
  const current = getCurrent();
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintCreditsPlan(renderer, assets, plan, options);
}
