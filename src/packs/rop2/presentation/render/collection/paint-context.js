// @ts-check
/* RoP2 collection — split module: paint-context.js. See ../collection.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} CollectionDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} CollectionPlan - a describeRoP2CollectionDraw result.
 * @typedef {Record<string, any>} CollectionAssets - banks/sprites/spriteImages/font surfaces for paintRoP2CollectionPlan.
 * @typedef {Record<string, any>} CollectionContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} CollectionPaintState - paintRoP2CollectionPlan state.
 */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { rop2HfGetWidth } from '../text.js';
import { hasFbBlit, blitRop2Image } from '../rop2-draw.js';
/** Manifest-verified art sizes for the asset-missing fallback boxes (same
 *  table menu.js validateRoP2MenuAssets pins): [w, h] by bank+child. */
/** @type {Record<string, readonly [number, number]>} */
const COLLECTION_FALLBACK_BOXES = Object.freeze({
  'GMEM:0': [5, 5], // EventMgr_drawDnArrow @0x39ec4 base/glow companions use GMEM-0 dots in the hub plan
  'GMEM:13': [29, 5], 'GMEM:14': [22, 5], 'GMEM:15': [14, 5], 'GMEM:16': [25, 5], 'GMEM:17': [13, 5],
  'CMENU:4': [6, 7],
  'CMENU:9': [17, 7], 'CMENU:10': [17, 7],
  'CMENU:14': [12, 14],
  'CMENU:15': [13, 17],
  'CMENU:16': [9, 14],
  'CMENU:18': [14, 13],
  'CMENU:19': [16, 15],
  'CMENU:21': [8, 13], 'CMENU:22': [8, 13],
  'CMENU:7': [5, 9], 'CMENU:8': [5, 9],
  'GUI:13': [13, 7], // EventMgr_drawDnArrow @0x39ec4 base
  'GUI:14': [5, 3], // EventMgr_drawDnArrow @0x39ec4 glow
});

/**
 * @param {string} bank
 * @param {number} child
 * @param {string} kind
 * @returns {[number, number]}
 */
function collectionFallbackBox(bank, child, kind) {
  if (bank === 'I' && kind === 'slot-icon') return [19, 16]; // IMG_I children are 19x16 (menu.js item leaf)
  const box = COLLECTION_FALLBACK_BOXES[`${bank}:${child}`];
  return box ? [box[0], box[1]] : [8, 8];
}

/** Fallback fill per art kind (asset-missing placeholder — every use is
 *  recorded in audit.missingArt, never silent). */
/**
 * @param {string} kind
 * @param {number} child
 * @returns {string}
 */
function collectionFallbackFill(kind, child) {
  if (kind === 'kw-icon') return child === 0 ? '#1e2217' : '#cea35d';
  if (kind === 'slot-icon') return '#cea35d';
  if (kind === 'kw-badge' || kind === 'ci-grid-badge') return '#e1bd76';
  return '#959595';
}

/* Normalize an 8-digit 0x00RRGGBB native literal (e.g. the kw strip footer
 *  colour 0x00CEA35D @0x5a138 — the high byte is unused on the 16-bit LCD)
 *  to a 6-digit canvas colour. */
/**
 * @param {any} color
 * @param {string} [fallback]
 * @returns {string}
 */
function collectionCss(color, fallback = '#ffffff') {
  if (typeof color !== 'string' || color.length === 0) return fallback;
  if (/^#[0-9a-fA-F]{8}$/.test(color)) return `#${color.slice(3)}`;
  return color;
}

/**
 * @param {any} ctx
 * @param {CollectionPlan} plan
 * @param {CollectionAssets} [assets]
 * @returns {CollectionPaintState}
 */
function createCollectionPaintState(ctx, plan, assets) {
  const audit = {
    kind: plan.kind, view: plan.view, ops: 0, score: 0,
    texts: [], icons: [], rects: [], bars: [], cells: [], art: [], sprites: [], missingArt: [],
  };
  let finalPen = null;
  if (plan.view === 'endmenu') finalPen = '#959595';
  else if (plan.view === 'profile' || plan.view === 'detail') finalPen = '#ffffff';
  const hfFont = assets?.font?.font && assets?.font?.layout && assets?.font?.drawPage ? assets.font : null;
  return {
    ctx,
    plan,
    assets,
    audit,
    hfFont,
    finalPen,
    penColor: null,
    canBlit: typeof ctx.drawImage === 'function' || hasFbBlit(ctx),
    rect: (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h) => { ctx.fillRect(x, y, w, h); },
    bankImage: (/** @type {string} */ bank, /** @type {number} */ child) => assets?.banks?.[bank]?.[child] ?? null,
  };
}

// HF text through the game's bitmap font (assets.font = the host trio
// {font, layout, drawPage}): HF_DrawItemTextAnchorH2 @0x544b8 /
// ItemData_DrawTextAnchor @0x56858 — mode 1 centres each line independently
// on x - HF_GetWidth(line)/2; mode 0 draws at x.
/**
 * @param {any} state
 * @param {any} text
 * @param {number} x
 * @param {number} y
 * @param {{color?:any,centred?:boolean,lineHeight?:number}} [runOpts]
 * @returns {boolean}
 */
function collectionPaintHfRun(state, text, x, y, runOpts) {
  const { ctx, hfFont } = state;
  if (!hfFont) return false;
  const { color, centred, lineHeight = 16 } = runOpts ?? {};
  const str = String(text ?? '');
  if (!str) return true;
  const laid = hfFont.layout(str, { font: hfFont.font, width: 1000, maxLines: 99, lineHeight, defaultColor: collectionCss(color) });
  const page = laid?.pages?.[0];
  if (page && Array.isArray(page.lines)) {
    for (const line of page.lines) {
      if (!line || !line.items || line.items.length === 0) continue;
      const lineText = line.items.map((/** @type {any} */ it) => it.char ?? '').join('');
      const lineWidth = rop2HfGetWidth(lineText);
      const lineX = centred ? x - (lineWidth >> 1) : x;
      const lineY = y + (line.lineIndex ?? 0) * lineHeight;
      hfFont.drawPage(ctx, hfFont.font, { lines: [{ ...line, lineIndex: 0 }] }, lineX, lineY, { lineHeight });
    }
  }
  return true;
}

// Anchored bank blit with exact-geometry fallback. Returns the painted box.
/**
 * @param {CollectionPaintState} state
 * @param {CollectionDrawOp} d
 * @param {string} auditKind
 * @returns {{x:number,y:number,w:number,h:number,blitted:boolean}}
 */
function collectionPaintBlitOrBox(state, d, auditKind) {
  const { ctx } = state;
  const img = state.bankImage(d.bank, d.child);
  const anchor = d.anchor ?? 9;
  if (img && state.canBlit) {
    const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, anchor);
    ctx.globalAlpha = 1;
    blitRop2Image(ctx, img, x, y);
    ctx.globalAlpha = 1;
    return { x: Math.round(x), y: Math.round(y), w: img.width, h: img.height, blitted: true };
  }
  const [w, h] = collectionFallbackBox(d.bank, d.child, d.kind);
  const [x, y] = applyAnchor(d.x, d.y, w, h, anchor);
  ctx.globalAlpha = 1;
  ctx.fillStyle = collectionFallbackFill(auditKind, d.child);
  state.rect(x, y, w, h);
  state.audit.missingArt.push({ kind: auditKind, bank: d.bank ?? null, child: d.child ?? null, x, y });
  return { x, y, w, h, blitted: false };
}

export { collectionPaintHfRun, collectionCss, collectionPaintBlitOrBox, createCollectionPaintState };
