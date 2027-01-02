// @ts-check
/* RoP2 menu — split module: paint-ops-b.js. See ../menu.js facade for the full native-source notes. */

/**
 * @typedef {Record<string, any>} MenuDrawOp - one frozen draw-plan op.
 * @typedef {Record<string, any>} MenuPlan - a describeRoP2MenuDraw result.
 * @typedef {Record<string, any>} MenuAssets - banks/sprites/spriteImages/font surfaces for paintRoP2Menu.
 * @typedef {Record<string, any>} MenuContent - loadRoP2Content() catalog index.
 * @typedef {Record<string, any>} MenuSnapshot - session snapshot (inventory, mapId, gameFrameCount).
 * @typedef {Record<string, any>} MenuExtra - optional VM-side leaf state.
 * @typedef {Record<string, any>} MenuState - the live UI-model menu snapshot (open/tab/sel/...).
 */

import { applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { assertAlphaPct, alphaFraction } from '../../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB,
  dmFillRectAlphaRGB,
  dmFillRoundRectRGB,
  rop2MenuFramePopupXYWH,
  rop2MenuFrameItemDscBox,
} from '../prim565.js';

import {
  blit,
  paintScrollbar,
  paintAnchoredSprite,
  paintEdgeBox,
  createRoP2MenuPaintContext,
  paintRoP2MenuSelRect,
} from './paint-context.js';
import {
  paintMenuRoundCell,
  paintMenuWave,
  paintMenuMergeGlow,
  paintMenuBackdropScanlines2,
  paintMenuStrip,
  paintMenuSweep,
  paintMenuCover,
  paintMenuTabIcon,
  paintMenuSlotIcon,
  paintMenuCellSelArt,
  paintMenuTitleMotion,
  paintMenuBackdropBlend,
  paintMenuBackdropScanlines,
  paintMenuStripEdge,
  paintMenuUpPill,
  paintMenuKwImg,
  paintMenuTabMark,
  paintMenuArrow,
  paintMenuCiSep,
} from './paint-ops-a.js';
import { hfAnchorX, hfWidth } from './element.js';
import { ROP2_MENU_GEOMETRY, ROP2_LEAF_GEOMETRY } from './geometry.js';
/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPlainFill(p, d) {
  p.plainFill(d);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDscArrow(p, d) {
  if (d.visible) p.anchoredBlit(d, 'art');
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuEdgeBox(p, d) {
  paintEdgeBox(p.ctx, d);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNamePlate(p, d) {
  paintEdgeBox(p.ctx, d);
  const w = hfWidth(d.text);
  p.paintText(d.text, hfAnchorX(d.textX, d.text, d.textAnchor), d.textY, { color: '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.textX - (w >> 1), y: d.textY, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDscBox(p, d) {
  // MenuFrame_drawItemDscBox 0x628cc draw order at alpha 0x3c: side +
  // bottom edges (0x4B4D4B), three top lines, then the body fill.
  // The rows sit at y, y+1, y+2 and the body starts at y+3 with height
  // H-y (@0x62910..0x62a24; the old port drew the rows one pixel low).
  const db = ROP2_LEAF_GEOMETRY.dscBox;
  assertAlphaPct(db.alphaPct, 'dsc-box@0x628cc'); // drawItemDscBox: every part PERCENT 0x3c
  if (Number.isInteger(d.y)) rop2MenuFrameItemDscBox(p.ctx, d.y); // no integer y = plan defect: paint nothing (never a box at 0)
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuDesc(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color ?? '#ffffff', width: d.width ?? 220, maxLines: d.maxLines ?? 4 });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCharText(p, d) {
  // CharMenu_drawChar 0x2ede4: name/job centred text at (nameX/jobX,
  // rowY+2) — the plan carries anchor 1 + the row colour; without this
  // case the switch fell through to `default` and the CHARACTER leaf
  // painted blank pills (found by the RoP2 surface job: every other
  // text kind audits, these two never reached the canvas).
  p.paintText(d.text, hfAnchorX(d.x, d.text, d.anchor), d.y, { color: d.color ?? '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, anchor: d.anchor ?? 0, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuText(p, d) {
  p.paintText(d.text, hfAnchorX(d.x, d.text, d.anchor), d.y, { color: d.color ?? '#ffffff', width: d.width ?? 240 });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, color: d.color, anchor: d.anchor ?? 0, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNumTitle(p, d) {
  // ORIGINAL-BUG P2-S10-R4-05: KeywordMenu_drawTitle @0x59504 adds 1 then @0x59508 masks & 0xff before sprintf '%02d.' @0x862e0, so cursor 255 prints as '00.'
  const numVal = ((d.number | 0) + 1) & 0xff;
  const num = `${String(numVal).padStart(2, '0')}.`; // sprintf '%02d.' @0x862e0 on (sel+1)&0xff (0x59504 add #1 / 0x59508 and #0xff)
  const w1 = hfWidth(num);
  const w2 = hfWidth(d.text ?? '');
  const x0 = d.cx - ((w1 + w2) >> 1);
  p.paintText(num, x0, d.y, { color: d.color ?? '#ffffff' });
  p.paintText(d.text, x0 + w1, d.y, { color: d.color ?? '#ffffff', width: 240 - w1 });
  p.audit.text.push({ kind: d.kind, number: d.number | 0, x: d.cx, y: d.y, color: d.color ?? '#ffffff', text: String(d.text ?? '').slice(0, 24), catalog: Boolean(d.catalog) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSelPill(p, d) {
  const box = paintRoP2MenuSelRect(p.ctx, d);
  p.audit.pills.push({ ...box, selected: Boolean(d.selected) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupFrame(p, d) {
  // MenuFrame_drawPopupFrame_XYWH @0x62520: the band colours are the
  // routine's own literals for EVERY caller (style 1: 0x898989 /
  // 0x575757 / 0x292929 / black / mirrored; style 2: 0x383838 rows
  // around a black body) — any `lines`/`bottom`/`edge`/`body` on the op
  // are descriptive only and never reach the framebuffer.
  const pct = d.alphaPct ?? 0x64;
  assertAlphaPct(pct, 'popup-frame');
  rop2MenuFramePopupXYWH(p.ctx, d.x, d.y, d.w, d.h, d.mode ?? 2, pct);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupCursor(p, d) {
  alphaFraction(d, 'popup-cursor');
  dmFillRoundRectRGB(p.ctx, d.x, d.y, d.w, d.h, 4, d.alphaPct, d.rgb); // DM_FillRoundRectRGB r4 @0x57644
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuPopupLabel(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color }); // HF anchor 0 (left) @0x57594
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuScrollbar(p, d) {
  paintScrollbar(p.ctx, d, p.audit);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuLine(p, d) {
  // DM_DrawLine @0x37db0 — the port only emits axis-aligned 1px
  // lines; endpoints inclusive (the help grid's far ends are the
  // native x2/y2 words, e.g. 214/315/256).
  dmFillRectRGB(p.ctx, Math.min(d.x1, d.x2), Math.min(d.y1, d.y2),
    Math.abs(d.x2 - d.x1) + 1, Math.abs(d.y2 - d.y1) + 1, d.color);
  p.audit.lines.push({ x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, color: d.color });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuSprite(p, d) {
  paintAnchoredSprite(p.ctx, p.assets, d, p.audit);
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCiField(p, d) {
  p.paintText(d.text, d.x, d.y, { color: d.color ?? '#ffffff' });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, anchor: d.anchor, text: String(d.text ?? '').slice(0, 24) });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuOptRow(p, d) {
  // drawMenuSelRect like every other row pill (was a flat unanchored
  // #7b7e6e fill): anchored at d.anchor (9 for the pre-anchored quit
  // buttons, 0x11 for opt/sys rows), selected/unselected colours.
  // Audit-silent (matches the old behaviour — pills are not audited).
  paintRoP2MenuSelRect(p.ctx, { anchor: 9, selected: true, ...d });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuOptLabel(p, d) {
  const labelX = Number.isFinite(d.centreWidth) ? d.x - (d.centreWidth >> 1) : hfAnchorX(d.x, d.text, 1);
  p.paintText(d.text, labelX, d.y, { color: d.color });
  p.audit.text.push({ kind: d.kind, x: d.x, y: d.y, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuNotice(p, d) {
  alphaFraction(d, 'notice');
  dmFillRectAlphaRGB(p.ctx, d.frame.x, d.frame.y, d.frame.w, d.frame.h, d.alphaPct, 0x0c0e0c);
  p.paintText(d.text, d.frame.x + 8, d.frame.y + 8);
  p.audit.text.push({ kind: d.kind, text: d.text });
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCancelBand(p, d) {
  alphaFraction(d, 'cancel-band');
  dmFillRectAlphaRGB(p.ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb); // drawCancel 0x473d4
  p.audit.cancel = { band: { x: d.x, y: d.y, w: d.w, h: d.h } };
}

/**
 * @param {any} p
 * @param {any} d
 * @returns {void}
 */
function paintMenuCancelLabel(p, d) {
  const img = p.assets.banks.CMENU[d.child];
  if (!img) return;
  const [x, y] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
  if (blit(p.ctx, img, x, y)) p.audit.cancel = { ...p.audit.cancel, label: { child: d.child, x: Math.round(x), y: Math.round(y), w: img.width, h: img.height } };
}

const ROP2_MENU_ART_BLIT_KINDS = Object.freeze(new Set(['kw-icon', 'kw-badge', 'kw-cursor', 'cell-cursor', 'kw-tab', 'kw-tab-cursor', 'ci-label', 'ci-icon', 'ci-grid-icon', 'ci-grid-badge', 'ci-cursor', 'kw-img-hint', 'dsc-dot', 'dsc-dot-sep', 'help-tab', 'opt-arrow']));

const ROP2_MENU_DRAW_HANDLERS = Object.freeze({
  'strip': paintMenuStrip,
  'ci-band': paintMenuStrip,
  'rect': paintMenuStrip,
  'backdrop-blend': paintMenuBackdropBlend,
  'backdrop-scanlines': paintMenuBackdropScanlines,
  'backdrop-scanlines2': paintMenuBackdropScanlines2,
  'backdrop-sweep': paintMenuSweep,
  'backdrop-wave': paintMenuWave,
  'cover': paintMenuCover,
  'strip-edge': paintMenuStripEdge,
  'tab-icon': paintMenuTabIcon,
  'up-tab-icon': paintMenuTabIcon,
  'tab-mark': paintMenuTabMark,
  'arrow': paintMenuArrow,
  'up-pill': paintMenuUpPill,
  'title-motion': paintMenuTitleMotion,
  'sub-title': paintMenuTitleMotion,
  'cell': paintMenuRoundCell,
  'kw-rect': paintMenuRoundCell,
  'ci-cell': paintMenuRoundCell,
  'round-rect': paintMenuRoundCell,
  'ci-sep': paintMenuCiSep,
  'cell-sel-art': paintMenuCellSelArt,
  'slot-icon': paintMenuSlotIcon,
  'merge-glow': paintMenuMergeGlow,
  'kw-img': paintMenuKwImg,
  'kw-strip-fill': paintMenuPlainFill,
  'dsc-arrow': paintMenuDscArrow,
  'edge-box': paintMenuEdgeBox,
  'name-plate': paintMenuNamePlate,
  'dsc-box': paintMenuDscBox,
  'desc': paintMenuDesc,
  'char-name': paintMenuCharText,
  'char-job': paintMenuCharText,
  'text': paintMenuText,
  'num-title': paintMenuNumTitle,
  'char-row': paintMenuSelPill,
  'sel-pill': paintMenuSelPill,
  'popup-frame': paintMenuPopupFrame,
  'popup-cursor': paintMenuPopupCursor,
  'popup-label': paintMenuPopupLabel,
  'scrollbar': paintMenuScrollbar,
  'line': paintMenuLine,
  'ci-portrait': paintMenuSprite,
  'sprite-anchor': paintMenuSprite,
  'sprite': paintMenuSprite,
  'ci-field': paintMenuCiField,
  'opt-row': paintMenuOptRow,
  'opt-label': paintMenuOptLabel,
  'notice': paintMenuNotice,
  'cancel-band': paintMenuCancelBand,
  'cancel-label': paintMenuCancelLabel,
});

/**
 * Table-driven replay of the frozen plan; see the audit shape above.
 * @param {any} ctx canvas/565 context
 * @param {MenuPlan} ops the frozen draw plan
 * @param {MenuAssets} assets banks/sprites/spriteImages/font surfaces
 * @returns {Record<string, any>} the paint audit
 */
export function paintRoP2Menu(ctx, ops, assets) {
  const p = createRoP2MenuPaintContext(ctx, ops, assets);
  ctx.save();
  ctx.globalAlpha = 1;
  for (const d of ops.draws) {
    if (ROP2_MENU_ART_BLIT_KINDS.has(d.kind)) {
      p.anchoredBlit(d, 'art');
    } else {
      const fn = (/** @type {Record<string, any>} */ (ROP2_MENU_DRAW_HANDLERS))[d.kind];
      if (fn) fn(p, d);
    }
  }
  p.audit.leaf = buildLeafAudit(ops, p.audit);
  ctx.restore();
  return p.audit;
}

/** Leaf-state mirror for the browser harness on dataset.rop2MenuPaint:
 *  every leaf assertion a case needs, without new host code. */
/**
 * @param {MenuPlan} ops
 * @param {any} audit
 * @returns {Record<string, any>}
 */
function buildLeafAudit(ops, audit) {
  /** @type {MenuDrawOp[]} */ const ds = ops.draws;
  /**
   * @param {string} kind
   * @returns {any}
   */
  const first = (kind) => ds.find((d) => d.kind === kind) ?? null;
  const cursors = ds.filter((d) => ['cell-cursor', 'kw-cursor', 'ci-cursor', 'kw-tab-cursor'].includes(d.kind));
  return {
    tabKey: ops.tabKey,
    meta: ops.leafMeta ?? null,
    cellCount: ds.filter((d) => ['cell', 'cell-sel-art', 'kw-rect', 'ci-cell'].includes(d.kind)).length,
    selectedCells: audit.cells.filter((/** @type {any} */ c) => c.selected).map((/** @type {any} */ c) => ({ x: c.x, y: c.y })),
    cursorCount: cursors.length,
    cursor: cursors.length ? { kind: cursors[0].kind, x: cursors[0].x, y: cursors[0].y } : null,
    name: first('name-plate')?.text ?? null,
    desc: first('desc')?.text ?? null,
    iconChildren: ds.filter((d) => d.kind === 'slot-icon').map((d) => (d.bank === 'I' ? d.child : null)),
    bars: audit.bars.map((/** @type {any} */ b) => ({ ...b })),
    pills: audit.pills.map((/** @type {any} */ p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, selected: p.selected })),
    floors: ds.filter((d) => d.kind === 'round-rect').map((d) => ({ y: d.y, rgb: d.rgb })),
    kwTabs: ds.filter((d) => d.kind === 'kw-tab').map((d) => ({ child: d.child, x: d.x })),
    mapTitle: ds.find((d) => d.kind === 'text' && d.y === ROP2_MENU_GEOMETRY.map.titleY)?.text ?? null,
    dscBox: ds.some((d) => d.kind === 'dsc-box'),
    edgeBoxes: ds.filter((d) => d.kind === 'edge-box').map((d) => ({ x: d.x, y: d.y, w: d.w, h: d.h, anchor: d.anchor })),
    numTitle: (() => { const t = first('num-title'); return t ? { number: t.number, text: String(t.text ?? '').slice(0, 24), catalog: Boolean(t.catalog) } : null; })(),
    texts: audit.text.filter((/** @type {any} */ t) => t.y >= ROP2_LEAF_GEOMETRY.keyword.footer.roomY - 1).map((/** @type {any} */ t) => ({ kind: t.kind, x: t.x, y: t.y, text: t.text })),
  };
}
