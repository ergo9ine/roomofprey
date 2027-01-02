// @ts-check
/** Title draw-list planning. */
import { toAlpha255 } from './shared.js';
import { anchoredImageOps, isImageLike, makeList, opClear, spritePartOps, textLineOp } from './ops.js';
import { PackError } from '../../primitives/errors.js';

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
  throw new PackError('SCENE_PLAN_ERROR', `scene-plan: unknown title op ${op.op}`);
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
