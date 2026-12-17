// @ts-check
/** RoP5 QTE record painting (`GameQuickTimeEvent::Draw` sprite records).
 *
 * Extracted from `core/minigames/minigame.js` (Rewrite Wave 2) so the core lane
 * no longer imports `render/sprite.js`: the plan stays in the core minigame
 * module (`planRoP5Qte`), the Canvas2D execution lives here beside the painter.
 */

import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from './sprite.js';

/**
 * Paint one parsed sprite-set record (set + data + cut) at `(x, y)` through the
 * engine's DrawCut/DrawFrame plan. Art comes from the caller's asset store; an
 * unresolved set/record emits nothing (never a synthetic shape).
 * @param {any} ctx Canvas2D-like target.
 * @param {any} assets `{ spriteSet, imageSize, spriteImage }` store.
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} cutIdx
 * @param {{x:number, y:number}} point
 * @returns {number} part draws executed.
 */
export function paintQteSpriteRecord(ctx, assets, setNo, dataIdx, cutIdx, point) {
  const parsed = assets?.spriteSet?.(setNo);
  if (!parsed) return 0;
  const data = parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx];
  if (!data || !data.cuts?.[cutIdx]) return 0;
  const cutPlan = /** @type {any} */ (describeRoP5Cut(parsed, point, data.cuts[cutIdx], { set: setNo }));
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = new Map();
  const frame = parsed.frames[cutPlan.frameIdx];
  for (const part of frame?.parts ?? []) {
    if (!images.has(part.image)) {
      images.set(part.image, assets.imageSize?.(setNo, part.image) ?? { w: 0, h: 0 });
    }
  }
  const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
    mode: 'fx',
    set: setNo,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    images,
    pt: cutPlan.origin,
  });
  if (!framePlan) return 0;
  return paintRoP5Frame(ctx, framePlan, { image: (/** @type {number} */ i) => assets.spriteImage?.(setNo, i) });
}

/**
 * Paint a QTE plan. Art comes from the caller's asset store (real sprite
 * records for sets 68/215/84/216 via `roP5QteArt`); ops without resolvable
 * art emit nothing (never a synthetic shape).
 * @param {any} ctx Canvas2D-like target.
 * @param {{ops: any[]}} plan `planRoP5Qte` result.
 * @param {any} assets
 * @returns {number} painted ops.
 */
export function paintRoP5Qte(ctx, plan, assets) {
  let painted = 0;
  for (const op of plan.ops) {
    if (op.kind === 'qte-dim') {
      ctx.save();
      ctx.globalAlpha = op.alpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(op.box.x, op.box.y, op.box.w, op.box.h);
      ctx.restore();
      painted += 1;
    } else if (op.kind === 'qte-state-sprite' || op.kind === 'qte-indicator') {
      const s = op.kind === 'qte-state-sprite' ? op.sprite : { setNo: op.setNo, dataIdx: op.motion ?? 0, cutIdx: 0 };
      if (s?.setNo == null) continue;
      painted += paintQteSpriteRecord(ctx, assets, s.setNo, s.dataIdx ?? 0, s.cutIdx ?? 0, { x: op.x, y: op.y });
    }
  }
  return painted;
}
