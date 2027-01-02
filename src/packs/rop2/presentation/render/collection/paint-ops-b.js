// @ts-check
/* RoP2 collection — split module: paint-ops-b.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { drawSpriteCell, resolveDrawnCell } from '../sprite.js';
import { rop2MenuFrameScrollBar } from '../prim565.js';

import {
  paintCollectionOpEdgeBox,
  paintCollectionOpFrame,
  paintCollectionOpStripFill,
  paintCollectionOpPopupFrame,
  paintCollectionOpMenuBackdrop,
  paintCollectionOpRoundFill,
  paintCollectionOpClear,
  paintCollectionOpDscBox,
  paintCollectionOpCiBand,
  paintCollectionOpDesc,
  paintCollectionOpNumTitle,
  paintCollectionOpRect,
  paintCollectionOpSelRect,
  paintCollectionOpText,
  paintCollectionPortraitParts,
} from './paint-ops-a.js';
import {
  collectionPaintHfRun,
  collectionPaintBlitOrBox,
  createCollectionPaintState,
  collectionCss,
} from './paint-context.js';
/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpBankIcon(state, d) {
  const box = collectionPaintBlitOrBox(state, d, d.kind);
  const { audit } = state;
  audit.score += 1; audit.ops += 1;
  audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, cell: d.cell ?? null, open: d.open ?? null, blitted: box.blitted });
  audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  if (d.kind === 'kw-icon' && d.cell !== undefined) audit.cells.push({ cell: d.cell, child: d.child, open: d.open ?? null, blitted: box.blitted });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDscArrow(state, d) {
  const { audit } = state;
  if (d.visible) {
    const box = collectionPaintBlitOrBox(state, d, d.kind);
    audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  }
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpSlotIcon(state, d) {
  const { audit } = state;
  const box = collectionPaintBlitOrBox(state, d, d.kind);
  audit.score += 1; audit.ops += 1;
  audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
  audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRewardArrow(state, d) {
  const { audit } = state;
  // EventMgr_drawDnArrow @0x39ec4: GUI child 14 at x+4 then child 13 at x, anchor 9
  if (d.visible !== false) {
    const box = collectionPaintBlitOrBox(state, d, d.kind);
    audit.icons.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.art.push({ kind: d.kind, bank: d.bank ?? null, child: d.child ?? null, x: box.x, y: box.y, blitted: box.blitted });
    audit.rects.push({ kind: d.kind, x: box.x, y: box.y, w: box.w, h: box.h });
  }
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiPortrait(state, d) {
  const { ctx, assets, audit } = state;
  // CharInfo portrait: s/SPR_CH_%02d + i/IMG_CH_%02d via the shared sprite
  // celler (mirrors menu.js paintAnchoredSprite). Without art (or without a
  // blit lane) the audit still records sprite+action and the miss is listed.
  const rec = assets?.sprites?.[d.sprite] ?? null;
  const surfaces = assets?.spriteImages?.[d.sprite] ?? null;
  let painted = 0;
  if (rec && surfaces && state.canBlit && typeof ctx.save === 'function') {
    const drawn = resolveDrawnCell(rec, d.action, d.dir ?? 0, Number.isInteger(d.tick) ? d.tick : (assets?.tick | 0));
    const containers = [{ children: surfaces.map((/** @type {any} */ c) => ({ width: c?.width ?? null, height: c?.height ?? null })) }];
    const frame = drawSpriteCell(rec, containers, { action: d.action, dir: d.dir ?? 0, cell: drawn.drawnCell, x: d.x, y: d.y });
    const parts = (frame?.parts ?? []).filter((p) => surfaces[p.child] && Number.isInteger(p.left) && Number.isInteger(p.top));
    painted = paintCollectionPortraitParts(ctx, parts, surfaces);
  }
  if (painted === 0) audit.missingArt.push({ kind: d.kind, sprite: d.sprite, action: d.action, x: d.x, y: d.y });
  audit.sprites.push({ sprite: d.sprite, action: d.action, parts: painted, x: d.x, y: d.y });
  audit.score += 1; audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @param {boolean} centred
 * @returns {void}
 */
function paintCollectionFieldText(state, d, centred) {
  const { ctx, audit } = state;
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  if (!collectionPaintHfRun(state, d.text, d.x, d.y, { color: d.color, centred })) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = centred ? 'center' : 'left';
      ctx.fillText(String(d.text ?? ''), d.x, d.y);
    } else {
      state.rect(d.x, d.y, 10, 10);
    }
  }
  state.finalPen = d.color ?? '#ffffff';
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: d.x, y: d.y, text: String(d.text ?? '').slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiField(state, d) {
  // HF_DrawText (CharInfoMenu_drawBg @0x2f118): left-aligned at x.
  paintCollectionFieldText(state, d, false);
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCharField(state, d) {
  // Native anchor 1 centres the run (drawChar 0x2ee34, same leaf rule as menu.js).
  paintCollectionFieldText(state, d, d.anchor === 1);
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpScrollbar(state, d) {
  // MenuFrame_drawScrollBar @0x62270 (mirrors menu.js paintScrollbar):
  // arrows, 2px track, thumb step = idiv(len, total), arrows — opaque
  // 565-exact fills in guest order.
  const step = d.total === 0 ? 0 : Math.trunc(d.len / d.total);
  const thumbY = d.cur === d.total ? d.y + d.len - step : d.y + (d.cur - 1) * step;
  rop2MenuFrameScrollBar(state.ctx, d.x, d.y, d.total, d.cur, d.len);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.bars.push({ x: d.x, y: d.y, len: d.len, total: d.total, cur: d.cur, step, thumbY });
}

/**
 * @param {CollectionPaintState} state
 * @returns {Record<string, any>}
 */
function finishCollectionPaintState(state) {
  const { audit, plan } = state;
  if (plan.view === 'endmenu') state.finalPen = '#959595';
  audit.pen = state.finalPen;
  if (state.penColor) audit.penColor = state.penColor;
  else if (state.finalPen) audit.penColor = state.finalPen;
  return audit;
}

const COLLECTION_PAINT_OP_HANDLERS = Object.freeze({
  clear: paintCollectionOpClear,
  'menu-backdrop': paintCollectionOpMenuBackdrop,
  'num-title': paintCollectionOpNumTitle,
  text: paintCollectionOpText,
  desc: paintCollectionOpDesc,
  'sel-rect': paintCollectionOpSelRect,
  frame: paintCollectionOpFrame,
  'round-rect': paintCollectionOpFrame,
  rect: paintCollectionOpRect,
  'popup-frame': paintCollectionOpPopupFrame,
  'edge-box': paintCollectionOpEdgeBox,
  'dsc-box': paintCollectionOpDscBox,
  'kw-rect': paintCollectionOpRoundFill,
  'ci-cell': paintCollectionOpRoundFill,
  'kw-strip-fill': paintCollectionOpStripFill,
  'ci-sep': paintCollectionOpStripFill,
  'ci-band': paintCollectionOpCiBand,
  'kw-icon': paintCollectionOpBankIcon,
  'kw-badge': paintCollectionOpBankIcon,
  'kw-cursor': paintCollectionOpBankIcon,
  'kw-tab': paintCollectionOpBankIcon,
  'kw-tab-cursor': paintCollectionOpBankIcon,
  'ci-label': paintCollectionOpBankIcon,
  'ci-icon': paintCollectionOpBankIcon,
  'ci-grid-icon': paintCollectionOpBankIcon,
  'ci-grid-badge': paintCollectionOpBankIcon,
  'ci-cursor': paintCollectionOpBankIcon,
  'cell-sel-art': paintCollectionOpBankIcon,
  'dsc-dot': paintCollectionOpBankIcon,
  'dsc-dot-sep': paintCollectionOpBankIcon,
  'dsc-arrow': paintCollectionOpDscArrow,
  'slot-icon': paintCollectionOpSlotIcon,
  'reward-arrow': paintCollectionOpRewardArrow,
  'ci-portrait': paintCollectionOpCiPortrait,
  'ci-field': paintCollectionOpCiField,
  scrollbar: paintCollectionOpScrollbar,
  'char-row': paintCollectionOpSelRect,
  'char-name': paintCollectionOpCharField,
  'char-job': paintCollectionOpCharField,
});

/**
 * @param {any} ctx canvas/565 context
 * @param {CollectionPlan} plan a describeRoP2CollectionDraw result
 * @param {CollectionAssets} [assets] banks/sprites/spriteImages/font surfaces
 * @returns {Record<string, any>} the paint audit
 */
export function paintRoP2CollectionPlan(ctx, plan, assets = {}) {
  if (!plan || !Array.isArray(plan.draws)) throw new Error('rop2 collection paint: bad plan');
  const state = createCollectionPaintState(ctx, plan, assets);
  ctx.save();
  try {
    for (const d of plan.draws) {
      const handler = /** @type {Record<string, any>} */ (COLLECTION_PAINT_OP_HANDLERS)[d.kind];
      if (!handler) throw new Error(`rop2 collection paint: unknown op ${d.kind}`);
      handler(state, d);
    }
  } finally {
    ctx.restore();
  }
  return finishCollectionPaintState(state);
}
