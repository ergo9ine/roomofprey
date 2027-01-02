// @ts-check
/* RoP2 collection — split module: paint-ops-a.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { paintRoP2PopupFrameStyle1, paintRoP2RoundLineRect } from '../title.js';
import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { paintRoP2MenuSelRect } from '../menu.js';
import { layoutRoP2Text, rop2HfGetWidth } from '../text.js';
import { paintWidePartOp } from '../effects.js';
import { blitRop2SpritePart } from '../rop2-draw.js';
import {
  dmFillRectRGB,
  dmFillRectAlphaRGB,
  dmFillRoundRectRGB,
  rop2MenuFrameEdgeDrawBox,
  rop2MenuFrameItemDscBox,
} from '../prim565.js';

import { collectionPaintHfRun, collectionCss } from './paint-context.js';
/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpClear(state, d) {
  dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB, 565-exact colour
  state.audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @returns {void}
 */
function paintCollectionOpMenuBackdrop(state) {
  state.audit.ops += 1;
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpNumTitle(state, d) {
  const { ctx, audit } = state;
  // KeywordMenu_drawTitle @0x594e8 measures prefix '%02d.' and subject
  // separately, centers their combined widths, draws prefix at x0 and
  // subject at x0 + w1.
  const num = `${String((d.number | 0) + 1).padStart(2, '0')}.`;
  const subject = String(d.text ?? '');
  const cx = d.x ?? d.cx ?? 120;
  const w1 = rop2HfGetWidth(num);
  const w2 = rop2HfGetWidth(subject);
  const x0 = cx - ((w1 + w2) >> 1);
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  const drawn = collectionPaintHfRun(state, num, x0, d.y, { color: d.color, centred: false })
    && collectionPaintHfRun(state, subject, x0 + w1, d.y, { color: d.color, centred: false });
  if (!drawn) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(num, x0, d.y);
      ctx.fillText(subject, x0 + w1, d.y);
    } else {
      state.rect(x0, d.y, w1 + w2, 10);
    }
  }
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: cx, y: d.y, text: `${num}${subject}`.slice(0, 48), color: d.color });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpText(state, d) {
  const { ctx, audit } = state;
  const label = d.text;
  const cx = d.x ?? d.cx ?? 0;
  // Native mode-1 centres the run on the anchor (HF_DrawTextAnchorH @0x55f84).
  const centred = d.mode === 'center' || d.anchor === 1;
  ctx.fillStyle = collectionCss(d.color);
  state.penColor = collectionCss(d.color);
  if (!collectionPaintHfRun(state, label, cx, d.y, { color: d.color, centred })) {
    if (typeof ctx.fillText === 'function') {
      ctx.textBaseline = 'top';
      ctx.textAlign = centred ? 'center' : 'left';
      ctx.fillText(String(label), cx, d.y);
    } else {
      state.rect(centred ? cx - 5 : cx, d.y, 10, 10);
    }
  }
  if (typeof d.color === 'string') state.finalPen = d.color;
  audit.score += 1; audit.ops += 1;
  audit.texts.push({ kind: d.kind, x: cx, y: d.y, text: String(d.text ?? label).slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDesc(state, d) {
  const desc = paintCollectionDesc(state.ctx, d, state.hfFont, state.rect);
  state.penColor = desc.penColor;
  state.finalPen = '#ffffff';
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.texts.push({ kind: d.kind, x: d.x, y: d.y, page: d.page | 0, pages: desc.pagesCount, lines: desc.linesCount, text: String(d.text ?? '').slice(0, 48) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpSelRect(state, d) {
  const box = paintRoP2MenuSelRect(state.ctx, d);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: box.x, y: box.y, w: box.w, h: box.h, selected: Boolean(d.selected) });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpFrame(state, d) {
  paintRoP2RoundLineRect(state.ctx, /** @type {{x:number,y:number,w:number,h:number}} */ (d));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, frame: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRect(state, d) {
  dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, d.rgb ?? '#4c4c4c'); // opaque DM_FillRectRGB, 565-exact
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpPopupFrame(state, d) {
  paintRoP2PopupFrameStyle1(state.ctx, { x: d.x, y: d.y, w: d.w, h: d.h, alphaPct: d.alphaPct ?? 0x50 });
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: d.x, y: d.y, w: d.w, h: d.h, popup: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpEdgeBox(state, d) {
  // MenuFrame_drawEdgeDrawBox @0x62c28 (mirrors menu.js paintEdgeBox):
  // anchored 1px edges short of the corners + inset fill, 565-exact.
  const [ax, ay] = applyAnchor(d.x, d.y, d.w, d.h, d.anchor ?? 9);
  rop2MenuFrameEdgeDrawBox(state.ctx, ax, ay, d.w, d.h, 0, d.alphaPct ?? 100, d.edge ?? '#383838', d.fill ?? '#000000');
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: ax, y: ay, w: d.w, h: d.h, edgeBox: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpDscBox(state, d) {
  // MenuFrame_drawItemDscBox @0x628cc (mirrors menu.js): side+bottom edges,
  // the rows y..y+2, then the body — all PERCENT 0x3c, 565-exact. An op
  // without an integer y paints nothing — a plan defect, never a box at y 0.
  const y = d.y;
  if (Number.isInteger(y)) rop2MenuFrameItemDscBox(state.ctx, y);
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ x: 0, y, w: 240, h: 400 - y, dscBox: true });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpRoundFill(state, d) {
  // FillRoundRectRGB @0x36fb8 (mirrors menu.js roundFill): the native
  // integer-arc rounded fill at PERCENT alpha, 565-exact.
  dmFillRoundRectRGB(state.ctx, d.x, d.y, d.size ?? d.w, d.size ?? d.h, d.radius ?? 4, d.alphaPct ?? 100, collectionCss(d.rgb, '#1e2217'));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.size ?? d.w, h: d.size ?? d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpStripFill(state, d) {
  // ci-sep is DM_FillRectRGB (CharInfoMenu_drawBg 0x2efec, no alpha slot);
  // the strip fill DM_FillRectAlphaRGB — both 565-exact.
  if (d.alphaPct === undefined) dmFillRectRGB(state.ctx, d.x, d.y, d.w, d.h, collectionCss(d.rgb));
  else dmFillRectAlphaRGB(state.ctx, d.x, d.y, d.w, d.h, d.alphaPct, collectionCss(d.rgb));
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @returns {void}
 */
function paintCollectionOpCiBand(state, d) {
  dmFillRectAlphaRGB(state.ctx, d.x, d.y, d.w, d.h, d.alphaPct ?? 100, collectionCss(d.rgb, '#000000')); // CharInfoMenu_drawBg 0x2ef50
  state.audit.score += 1; state.audit.ops += 1;
  state.audit.rects.push({ kind: d.kind, x: d.x, y: d.y, w: d.w, h: d.h });
}

/**
 * Canvas painter for NATIVE collection plans (all op kinds above) with real
 * bank art when `assets` carries it (`assets.banks[bank][child]` surfaces +
 * `assets.sprites`/`assets.spriteImages` for portraits — the SAME shape
 * menu.js paintRoP2Menu consumes) and exact-geometry fallback fills otherwise
 * (every fallback is listed in `audit.missingArt`). A stub context without
 * drawImage/fillText still suffices headlessly. Returns an audit;
 * `audit.score` counts every non-background op — a clear-only canvas scores 0.
 */
/**
 * @param {any} ctx
 * @param {CollectionDrawOp} d
 * @param {any} hfFont
 * @param {(x:number,y:number,w:number,h:number)=>void} rect
 * @returns {{penColor:string,pagesCount:number,linesCount:number}}
 */
function paintCollectionDesc(ctx, d, hfFont, rect) {
  // Collection 'desc' carries the FULL catalog string + page (unlike
  // the menu leaf's pre-sliced text): lay out width 188 / 6 lines
  // (initPageText @0x61f94: HF_GetLineCount wrap + 6/page) and draw
  // the requested page, 16px rows (HEIGHT_HAN 11 + 5 = 16 @0x54628).
  const laid = layoutRoP2Text(String(d.text ?? ''), { width: d.width ?? 188, maxLines: d.maxLines ?? 6, lineHeight: 16, defaultColor: collectionCss(d.color) });
  const pages = (laid.pages ?? []).filter((p) => (p.lines ?? []).some((line) => line.items.length > 0));
  const page = pages[Math.max(0, Math.min(pages.length - 1, d.page | 0))] ?? null;
  const lines = page ? page.lines.filter((line) => line.items.length > 0) : [];
  let penColor = collectionCss(d.color);
  ctx.fillStyle = penColor;
  const lastItems = lines.length > 0 ? lines[lines.length - 1]?.items : null;
  const lastItemColor = lastItems && lastItems.length > 0 ? lastItems[lastItems.length - 1]?.color : null;
  if (lastItemColor) penColor = collectionCss(lastItemColor);
  if (hfFont) {
    // MenuFrame_drawPageText: the page's lines, 16px rows, left at x
    for (const line of lines) hfFont.drawPage(ctx, hfFont.font, { lines: [{ ...line, lineIndex: 0 }] }, d.x, d.y + line.lineIndex * 16, { lineHeight: 16 });
  } else if (typeof ctx.fillText === 'function') {
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    for (const line of lines) {
      ctx.fillText(line.items.map((it) => it.char).join(''), d.x, d.y + line.lineIndex * 16);
    }
  } else if (lines.length > 0) {
    rect(d.x, d.y, d.width ?? 188, lines.length * 16);
  }
  return { penColor, pagesCount: pages.length, linesCount: lines.length };
}

/**
 * @param {any} ctx
 * @param {any[]} parts
 * @param {any} surfaces
 * @returns {number}
 */
function paintCollectionPortraitParts(ctx, parts, surfaces) {
  let painted = 0;
  for (const part of parts) {
    blitRop2SpritePart(ctx, part, surfaces[part.child], { paintWidePartOp, tag: 'collection' });
    painted += 1;
  }
  return painted;
}

export {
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
};
