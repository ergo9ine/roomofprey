// @ts-check

/** Canvas painter for frozen network-menu plans (validate-then-paint). */

import { TEXT_LINE_HEIGHT, splitAndWrapH2, centeredH2Rows } from './shared.js';

/**
 * @param {any} group
 * @param {any} child
 * @param {any} assets
 * @param {any} name
 * @returns {any}
 */
function requireIconImage(group, child, assets, name) {
  const list = assets?.[group];
  if (!Array.isArray(list)) throw new Error(`native-network-render: image group ${name} missing`);
  const source = list[child];
  if (!source) throw new Error(`native-network-render: image ${name}[${child}] missing`);
  return source;
}

/**
 * Paint-network helpers: preflight checks run in the original order,
 * then a no-write validation pass, then the draw pass.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @returns {void}
 */
function requireNetworkCore(renderer, assets, plan) {
  if (!renderer || typeof renderer.clear !== 'function') {
    throw new TypeError('native-network-render: renderer with sprite/anchor/text APIs required');
  }
  if (!assets || typeof assets !== 'object') throw new TypeError('native-network-render: assets required');
  if (!plan || plan.kind !== 'network-menu' || !Array.isArray(plan.ops)) {
    throw new TypeError('native-network-render: network-menu plan required');
  }
}

/**
 * @param {any} renderer
 * @returns {void}
 */
function requireNetworkRendererApis(renderer) {
  if (typeof renderer.drawSpriteParts !== 'function') {
    throw new TypeError('native-network-render: renderer.drawSpriteParts required');
  }
  if (typeof renderer.drawAnchored !== 'function') {
    throw new TypeError('native-network-render: renderer.drawAnchored required');
  }
  if (typeof renderer.drawRunText !== 'function') {
    throw new Error('native-network-render: recovered bitmap font run path (drawRunText) required');
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function validateNetworkSpriteOp(bag, op) {
  if (!Array.isArray(op.parts) || op.parts.length === 0) {
    throw new Error('native-network-render: sprite op without resolved parts');
  }
  for (const part of op.parts) {
    const idx = part?.image;
    if (!Number.isInteger(idx) || !bag.rcnoImages[idx]) {
      throw new Error(`native-network-render: sprite part images[${String(idx)}] missing`);
    }
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function validateNetworkIconOp(bag, op) {
  if (op.group === 'rmmt') requireIconImage(op.group, op.child, bag.assets, 'rmmt');
  else if (op.group === 'rmgm') requireIconImage(op.group, op.child, bag.assets, 'rmgm');
  else throw new Error(`native-network-render: unknown icon group ${String(op.group)}`);
}

/**
 * @param {any} op
 * @returns {void}
 */
function validateNetworkTextOp(op) {
  if (typeof op.text !== 'string' || op.text.length === 0) {
    throw new TypeError('native-network-render: text op needs a string');
  }
  if (!Number.isInteger(op.width) || op.width < 1) {
    throw new RangeError('native-network-render: text width must be >= 1');
  }
  if (op.align !== 'center' && op.align !== 'left') {
    throw new RangeError('native-network-render: text align must be left or center');
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function validateNetworkOp(bag, op) {
  if (op.op === 'sprite') {
    validateNetworkSpriteOp(bag, op);
  } else if (op.op === 'icon') {
    validateNetworkIconOp(bag, op);
  } else if (op.op === 'text' || op.op === 'adapter-note') {
    validateNetworkTextOp(op);
  } else if (op.op === 'fill-rect') {
    if (typeof bag.renderer.ctx?.fillRect !== 'function') throw new TypeError('native-network-render: fillRect required');
  } else if (op.op === 'fill' || op.op === 'touch-zone') {
    // No per-op asset requirement.
  } else {
    throw new Error(`native-network-render: unknown plan op ${String(op.op)}`);
  }
}

/**
 * Validation pass (no canvas writes) in the original check order.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @returns {any}
 */
function validateNetworkPaintAssets(renderer, assets, plan) {
  if (!renderer.font) {
    throw new Error('native-network-render: recovered bitmap font required for text');
  }
  const rcnoImages = assets.rcnoImages ?? assets.rcno;
  if (!rcnoImages) throw new Error('native-network-render: image group rcno missing');
  if (!Array.isArray(assets.rmmt)) throw new Error('native-network-render: image group rmmt missing');
  if (!Array.isArray(assets.rmgm)) throw new Error('native-network-render: image group rmgm missing');
  const bag = { renderer, assets, plan, rcnoImages };
  for (const op of plan.ops) validateNetworkOp(bag, op);
  return bag;
}

/**
 * Full preflight in the original order, then the per-op validation pass.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @returns {any}
 */
function prepareNetworkPaint(renderer, assets, plan) {
  requireNetworkCore(renderer, assets, plan);
  requireNetworkRendererApis(renderer);
  return validateNetworkPaintAssets(renderer, assets, plan);
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintNetworkTextOp(bag, op) {
  const { renderer, plan } = bag;
  if (plan.rawCursorH2 && op.align === 'center') {
    centeredH2Rows(op.text, op.width).forEach(/** @type {(line: any, row: any) => void} */ ((line, row) => {
      renderer.drawRunText(line.text, op.x - (line.width >> 1), op.y + TEXT_LINE_HEIGHT * row, op.color || '#fff', 'left');
    }));
    return;
  }
  const rows = splitAndWrapH2(op.text, op.width);
  let row = 0;
  for (const line of rows) {
    renderer.drawRunText(line, op.x, op.y + TEXT_LINE_HEIGHT * row, op.color || '#fff', op.align || 'center');
    row += 1;
  }
}

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
/** @type {Record<string, (bag: any, op: any) => void>} */
const NETWORK_OP_PAINTERS = Object.freeze({
  fill: (bag) => { bag.renderer.clear(); },
  'fill-rect': (bag, op) => {
    const ctx = bag.renderer.ctx;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.fillStyle = op.color;
    ctx.fillRect(op.x, op.y, op.w, op.h);
    ctx.restore();
  },
  sprite: (bag, op) => { bag.renderer.drawSpriteParts(bag.rcnoImages, op.parts, op.x, op.y, op.alpha); },
  icon: (bag, op) => {
    const list = op.group === 'rmmt' ? bag.assets.rmmt : bag.assets.rmgm;
    bag.renderer.drawAnchored(list[op.child], op.x, op.y, op.anchor, 1);
  },
  text: paintNetworkTextOp,
  'adapter-note': paintNetworkTextOp,
});

/**
 * @param {any} bag
 * @param {any} op
 * @returns {void}
 */
function paintNetworkOp(bag, op) {
  const painter = NETWORK_OP_PAINTERS[op.op];
  if (painter) painter(bag, op);
}

/**
 * Paint one frozen plan with a Renderer.
 * `renderer` needs `{ clear(), drawSpriteParts(images, parts, x, y, a),
 * drawAnchored(image, x, y, anchor, alpha), drawRunText(text, x, y,
 * color, align) }`. `assets` is `{ rcnoImages, rmmt, rmgm }`.
 * Validation runs fully BEFORE the first canvas write; any missing
 * art/part/font throws with zero writes. Plain H2 runs keep a..i
 * literal (no dialogue icon expansion) and wrap at the op width by the
 * native occupied-extent rule (ASCII pen+6 / Korean pen+10 must fit)
 * at 15px row spacing. `touch-zone` ops never paint.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @returns {string}
 */
export function paintNetworkPlan(renderer, assets, plan) {
  const bag = prepareNetworkPaint(renderer, assets, plan);
  for (const op of plan.ops) paintNetworkOp(bag, op);
  return 'painted';
}

/**
 * Owner-guarded paint: stale plans paint nothing and touch nothing.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} current
 * @returns {string}
 */
export function paintNetworkPlanGuarded(renderer, assets, plan, current) {
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintNetworkPlan(renderer, assets, plan);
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
 * (`getCurrent()` after the await) before any canvas write. Stale or
 * destroyed owners paint nothing and commit nothing.
 * @param {any} renderer
 * @param {any} resolveAssets
 * @param {any} plan
 * @param {any} getCurrent
 * @returns {Promise<string>}
 */
export async function prepareAndPaintNetwork(renderer, resolveAssets, plan, getCurrent) {
  if (typeof resolveAssets !== 'function') throw new TypeError('native-network-render: resolveAssets function required');
  if (typeof getCurrent !== 'function') throw new TypeError('native-network-render: getCurrent function required');
  const assets = await resolveAssets();
  const current = getCurrent();
  if (!isCurrentOwnerPlan(plan, current)) return 'stale';
  return paintNetworkPlan(renderer, assets, plan);
}
