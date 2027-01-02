// @ts-check

/** Canvas painter for title-menu plans (owner-guarded). */

import {
  drawLaidOutPage,
  layoutText,
  tokenizeRawText,
} from '../../../../../platform/classic/text.js';
import { paintNativeAlphaRect } from '../../../../../platform/classic/native-alpha.js';
import { paintTitleDeletePopup } from './ending.js';

/**
 * @param {any} assets
 * @param {any} name
 * @returns {any}
 */
function requireMenuGroup(assets, name) {
  if (name === 'background') {
    if (!assets.background) throw new Error('native-title-render: background asset missing');
    return assets.background;
  }
  const group = assets[name];
  if (!group) throw new Error(`native-title-render: image group ${name} missing`);
  return group;
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuBoxOp(bag, op) {
  const ctx = bag.renderer.ctx;
  if (bag.nativeAlpha) {
    paintNativeAlphaRect(ctx, op, Math.round(op.fillAlpha * 255));
  } else {
    ctx.globalAlpha = op.fillAlpha;
    ctx.fillStyle = '#000';
    ctx.fillRect(op.x, op.y, op.w, op.h);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = op.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(op.x + 0.5, op.y + 0.5, op.w - 1, op.h - 1);
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuTextOp(bag, op) {
  if (typeof op.text !== 'string') throw new TypeError('native-title-render: text op needs a string');
  if (op.width === undefined || op.width === null) {
    bag.renderer.drawRunText(op.text, op.x, op.y, op.color || '#fff', (bag.nativeAlpha && op.nativeAlign) || op.align || 'center');
    return;
  }
  paintWrappedText(bag.renderer, bag.assets, op, bag.nativeAlpha);
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
/** @type {Record<string, (bag: any, op: any) => void>} */
const MENU_OP_PAINTERS = Object.freeze({
  fill: (bag) => { bag.renderer.clear(); },
  image: (bag, op) => {
    bag.renderer.drawAnchored(requireMenuGroup(bag.assets, 'background'), op.x, op.y, op.anchor, op.alpha, bag.nativeAlpha);
  },
  sprite: (bag, op) => {
    const images = requireMenuGroup(bag.assets, op.group);
    bag.renderer.drawSpriteParts(images, op.parts, op.x, op.y, op.alpha, bag.nativeAlpha);
  },
  icon: (bag, op) => {
    const images = requireMenuGroup(bag.assets, op.group);
    const source = images[op.child];
    if (!source) throw new Error(`native-title-render: image ${op.group}[${op.child}] missing`);
    bag.renderer.drawAnchored(source, op.x, op.y, op.anchor, 1);
  },
  box: paintMenuBoxOp,
  'title-delete-popup': (bag, op) => { paintTitleDeletePopup(bag.renderer, op); },
  text: paintMenuTextOp,
});

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintMenuOp(bag, op) {
  const painter = MENU_OP_PAINTERS[op.op];
  if (!painter) throw new Error(`native-title-render: unknown plan op ${String(op.op)}`);
  painter(bag, op);
}

/**
 * Paint a plan with a Renderer. `assets` maps group names to image
 * arrays: `{ background, rmm, rmno, rmmt, rmgm, rmkw, rpt1 }`
 * (background is a single canvas). Every required asset must resolve;
 * missing groups/children/font throw instead of painting a guessed
 * frame. Text WITH a native width paints through the real
 * bitmap/markup layout (`layoutText` at 15px line spacing +
 * `drawLaidOutPage`); control sequences never surface as user text
 * and multi-page overflow throws rather than truncating. Text
 * without a width keeps an exact single bitmap run.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} input
 * @returns {string}
 */
export function paintMenuPlan(renderer, assets, plan, { nativeAlpha = false } = {}) {
  if (!renderer || typeof renderer.drawSpriteParts !== 'function') {
    throw new TypeError('native-title-render: renderer with sprite/anchor/text APIs required');
  }
  if (!assets || typeof assets !== 'object') throw new TypeError('native-title-render: assets required');
  if (!plan || !Array.isArray(plan.ops)) throw new TypeError('native-title-render: plan with ops required');
  const bag = { renderer, assets, nativeAlpha };
  for (const op of plan.ops) paintMenuOp(bag, op);
  return 'painted';
}

/**
 * @param {any} renderer
 * @param {any} op
 * @returns {any}
 */
function validatePaintWrappedText(renderer, op) {
  const font = renderer.font;
  if (!font || typeof font.drawGlyph !== 'function') {
    throw new Error('native-title-render: recovered bitmap font required for width-constrained text');
  }
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError(`native-title-render: text width must be >= 1, got ${String(op.width)}`);
  }
  const align = op.align || 'center';
  if (align !== 'left' && align !== 'center') {
    throw new RangeError(`native-title-render: wrapped text align must be left or center, got ${String(align)}`);
  }
  return { font, align };
}

/**
 * @param {any} assets
 * @returns {any}
 */
function makeWrappedDrawIcon(assets) {
  const icons = Array.isArray(assets.rpt1) ? assets.rpt1 : [];
  return /** @type {(ctx: any, index: any, x: any, y: any) => void} */ ((ctx, index, x, y) => {
    const art = icons[index];
    if (art) ctx.drawImage(art, Math.round(x), Math.round(y));
  });
}

/**
 * @param {any} text
 * @param {any} previousRawEnd
 * @param {any} firstRawIndex
 * @returns {number}
 */
function nativeH2RawStart(text, previousRawEnd, firstRawIndex) {
  const between = text.slice(previousRawEnd, firstRawIndex);
  const newline = between.lastIndexOf(';');
  return newline < 0 ? previousRawEnd : previousRawEnd + newline + 1;
}

/**
 * HF_GetWidth2 measured width from a raw start index (starts at 1).
 * @param {any} tokens
 * @param {any} rawStart
 * @param {any} width
 * @returns {number}
 */
function measureNativeH2Line(tokens, rawStart, width) {
  let measured = 1; // HF_GetWidth2 0x470f4, not the draw pen's zero.
  for (const token of tokens) {
    if (token.rawIndex < rawStart) continue;
    if (token.type === 'newline' || token.raw === '\0') break;
    if (token.type === 'color') continue;
    // Original ASCII/Korean advances, including the raw space.
    const next = measured + (token.raw.charCodeAt(0) < 0x80 ? 7 : 11);
    if (next > width) break;
    measured = next;
  }
  return measured === 1 ? 0 : measured;
}

/**
 * Pack1 HF_DrawTextAnchorH2 per-line paint (centers from the pending
 * raw index, unlike H3's centered box).
 * @param {any} bag
 * @returns {void}
 */
function paintNativeH2Lines(bag) {
  const { renderer, font, op, tokens, drawIcon, page } = bag;
  let previousRawEnd = 0;
  for (const line of page.lines) {
    if (line.items.length === 0) continue;
    const first = line.items[0];
    const last = line.items.at(-1);
    const rawStart = nativeH2RawStart(op.text, previousRawEnd, first.rawIndex);
    const measured = measureNativeH2Line(tokens, rawStart, op.width);
    const nativeX = op.x - (measured >> 1); // H2 0x4896c / 0x48a18.
    drawLaidOutPage(renderer.ctx, font, { lines: [line] }, nativeX, op.y, { drawIcon });
    previousRawEnd = last.rawIndex + (last.char?.length ?? 1);
  }
}

/**
 * Native width-constrained text: real bitmap/markup layout at the
 * plan's (x, y) anchor. Centered text centers each laid-out line
 * inside the width; left text starts at x. Requires the renderer's
 * recovered bitmap font: without it the paint throws instead of
 * substituting a system font.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} op
 * @param {any} nativeH2
 * @returns {void}
 */
function paintWrappedText(renderer, assets, op, nativeH2 = false) {
  const { font, align } = validatePaintWrappedText(renderer, op);
  const laid = layoutText(op.text, {
    font,
    width: op.width,
    maxLines: op.maxLines ?? 32,
    align: nativeH2 ? 'left' : align,
    defaultColor: op.color || '#fff',
  });
  if (laid.pages.length !== 1) {
    throw new Error(`native-title-render: text op ${String(op.textId)} overflows its frame; refusing to truncate`);
  }
  const originX = align === 'center' ? op.x - (op.width >> 1) : op.x;
  const drawIcon = makeWrappedDrawIcon(assets);
  if (!nativeH2 || align === 'left') {
    drawLaidOutPage(renderer.ctx, font, laid.pages[0], originX, op.y, { drawIcon });
    return;
  }
  const tokens = tokenizeRawText(op.text);
  paintNativeH2Lines({
    renderer, font, op, tokens, drawIcon, page: laid.pages[0],
  });
}

/**
 * Owner-guarded paint: a plan whose opaque owner or revision no
 * longer matches `current` returns 'stale' WITHOUT touching the
 * renderer, so a slow asset load can never overpaint a newer menu or
 * a replacement owner. Only a 'painted' result authorizes the host
 * to call `controller.commitPaint(plan)`.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} current
 * @param {any} options
 * @returns {string}
 */
export function paintMenuPlanGuarded(renderer, assets, plan, current, options) {
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintMenuPlan(renderer, assets, plan, options);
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
 * Async asset preparation with a post-await owner recheck: resolves
 * `resolveAssets()`, then validates the plan against the LIVE owner
 * (`getCurrent()` is called AFTER the await) before any canvas
 * write. Stale plans paint nothing and commit nothing.
 * @param {any} renderer
 * @param {any} resolveAssets
 * @param {any} plan
 * @param {any} getCurrent
 * @param {any} options
 * @returns {Promise<string>}
 */
export async function prepareAndPaintMenu(renderer, resolveAssets, plan, getCurrent, options) {
  if (typeof resolveAssets !== 'function') throw new TypeError('native-title-render: resolveAssets function required');
  if (typeof getCurrent !== 'function') throw new TypeError('native-title-render: getCurrent function required');
  const assets = await resolveAssets();
  const current = getCurrent();
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintMenuPlan(renderer, assets, plan, options);
}
