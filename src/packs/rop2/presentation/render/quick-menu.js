// @ts-check
/* RoP2 quick item-bag (QuickMenu) painter. The plan is the native draw-leaf
 *  list src/ui/rop2/quickmenu.js records for each QuickMenu_Render @0x70bfc
 *  (the exact calls the guest makes — proven against the Unicorn vectors in
 *  tests/rop2-parity-items-menus.test.js); this module only rasterises the
 *  leaves through the 565-exact DM primitives (prim565.js):
 *
 *   arect  DM_FillRectAlphaRGB @0x33d14      rrect  DM_FillRoundRectRGB @0x36fb8
 *   arrow  MenuFrame_drawArrow @0x620a8      rline  MenuFrame_drawRoundLineRect @0x627bc
 *   selrect MenuFrame_drawMenuSelRect @0x62e60
 *   icon2  Item_DrawItemIcon2 @0x57990 (i/IMG_I, anchor 0x12; an empty slot
 *          is _cGMImage child 0 @0x579c0)
 *   img    Gbm_DrawGbmImg (_cGUIImage i/IMG_GUI, _cGMImage i/IMG_GMENU)
 *   effect Gbm_getGbm(_cCMImage, 2) + GM_DrawEffect alpha 200/255 (@0x6f5f4
 *          merge mark, i/IMG_CMENU child 2)
 *   color/text/dtext  HF_SetColor + HF_DrawTextAnchorH / ItemData_DrawTextAnchor
 *   cancel GameMenu_drawCancel @0x4738c     map/evt  painted by the host
 *          (the room under the element; EventMgr_drawEvtPopup at the op's
 *          percent — reported back in the audit).
 */
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import {
  dmFillRectAlphaRGB, dmFillRoundRectRGB, rop2MenuFrameArrow, rop2MenuFrameRoundLineRect, rop2MenuFrameMenuSelRect,
} from './prim565.js';
import { blitRop2Image } from './rop2-draw.js';
import { hfAnchorX, ROP2_MENU_GEOMETRY } from './menu.js';
import { paintWidePartOp } from './effects.js';
import { rop2Change255Alpha } from '../../domain/effect-math.js';

/** @param {any} c @returns {boolean} */
const canReadPixels = (c) => typeof c?.getImageData === 'function' && typeof c?.putImageData === 'function';

/** Guest image banks → the port's loaded menu banks (ensureRoP2MenuArt). */
export const ROP2_QM_BANKS = Object.freeze({ _cGUIImage: 'GUI', _cGMImage: 'GMEM', _cCMImage: 'CMENU' });

/**
 * @param {Record<string, any>} assets
 * @param {Record<string, any>} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {string} color
 * @returns {number}
 */
function drawHf(assets, ctx, text, x, y, color) {
  const font = assets?.font?.font;
  const layout = assets?.font?.layout;
  const drawPage = assets?.font?.drawPage;
  if (!font || !layout || !drawPage || !text) return 0;
  const laid = layout(String(text), { font, width: 1000, maxLines: 1, lineHeight: 15, defaultColor: color });
  const page = laid?.pages?.[0];
  return page ? (drawPage(ctx, font, page, x, y, { lineHeight: 15 }) ?? 0) : 0;
}

/** @param {number} rgb @returns {string} */
const css = (rgb) => `#${(rgb & 0xffffff).toString(16).padStart(6, '0')}`;

/** Guest bank child image or null (`bank` lifted out of paintRoP2QuickMenu).
 * @param {Record<string, any>} assets
 * @param {string} name
 * @param {number} child
 * @returns {any}
 */
function qmBankImage(assets, name, child) {
  return assets.banks?.[(/** @type {Record<string, string>} */ (ROP2_QM_BANKS))[name] ?? name]?.[child] ?? null;
}

/** Anchored blit via blitRop2Image (`blitAt` lifted out); false when no image.
 * @param {Record<string, any>} ctx
 * @param {{width: number, height: number} | null} img
 * @param {number} x
 * @param {number} y
 * @param {number} anchor
 * @param {number} [alpha]
 * @returns {boolean}
 */
function qmBlitAt(ctx, img, x, y, anchor, alpha = 1) {
  if (!img) return false;
  const [ax, ay] = applyAnchor(x, y, img.width, img.height, anchor);
  return blitRop2Image(ctx, img, Math.round(ax), Math.round(ay), {
    alpha255: Math.round(Math.max(0, Math.min(1, alpha)) * 255),
  });
}

/** Wide-part paint shared by the icon2/effect leaves (scale 0, mode 0x10).
 * @param {Record<string, any>} ctx
 * @param {{width: number, height: number}} img
 * @param {number} ax
 * @param {number} ay
 * @param {number} alpha255
 * @returns {void}
 */
function qmPaintWidePart(ctx, img, ax, ay, alpha255) {
  paintWidePartOp(ctx, {
    left: Math.round(ax), top: Math.round(ay), boxW: img.width, boxH: img.height,
    scale: 0, alpha255, angle: 0, mode: 0x10, effectParams: {}, child: 0,
  }, img, undefined, 'quickmenu');
}

/** icon2 leaf: IMG_I icon (or the empty-slot GMEM child) at anchor 0x12.
 * @param {Record<string, any>} ctx
 * @param {any[]} d
 * @param {Record<string, any>} assets
 * @param {Record<string, any>} audit
 * @returns {void}
 */
function qmPaintIcon2Leaf(ctx, d, assets, audit) {
  const [, x, y, type, pct] = d;
  const img = type < 0 ? qmBankImage(assets, '_cGMImage', 0) : (assets.banks?.I?.[assets.iconOf?.(type) ?? type] ?? null);
  if (!img) return;
  const [ax, ay] = applyAnchor(x, y, img.width, img.height, 0x12);
  const alpha255 = rop2Change255Alpha(pct);
  if (canReadPixels(ctx) && (img.px || typeof document !== 'undefined')) {
    qmPaintWidePart(ctx, img, ax, ay, alpha255);
    audit.icons += 1;
    return;
  }
  if (qmBlitAt(ctx, img, x, y, 0x12, pct / 100)) audit.icons += 1;
}

/** effect leaf: bank image at the leaf anchor with its alpha byte (d[9]).
 * @param {Record<string, any>} ctx
 * @param {any[]} d
 * @param {Record<string, any>} assets
 * @param {Record<string, any>} audit
 * @returns {void}
 */
function qmPaintEffectLeaf(ctx, d, assets, audit) {
  const img = qmBankImage(assets, d[1][0], d[1][1]);
  if (!img) return;
  const alpha255 = d[9] & 0xff;
  const [ax, ay] = applyAnchor(d[2], d[3], img.width, img.height, d[11]);
  if (canReadPixels(ctx) && (img.px || typeof document !== 'undefined')) {
    qmPaintWidePart(ctx, img, ax, ay, alpha255);
    audit.images += 1;
    return;
  }
  if (qmBlitAt(ctx, img, d[2], d[3], d[11], alpha255 / 255)) audit.images += 1;
}

/** text/dtext leaf: token string anchored and drawn through the HF font path.
 * @param {Record<string, any>} ctx
 * @param {any[]} d
 * @param {Record<string, any>} assets
 * @param {number} color
 * @param {Record<string, any>} audit
 * @returns {void}
 */
function qmPaintTextLeaf(ctx, d, assets, color, audit) {
  const text = assets.text?.(d[3]) ?? '';
  const anchor = d[0] === 'text' ? d[5] : d[4];
  if (drawHf(assets, ctx, text, hfAnchorX(d[1], text, anchor), d[2], css(color))) audit.text += 1;
}

/** cancel leaf: band fill + label blit; the audit flag is always set.
 * @param {Record<string, any>} ctx
 * @param {Record<string, any>} assets
 * @param {Record<string, any>} audit
 * @returns {void}
 */
function qmPaintCancelLeaf(ctx, assets, audit) {
  const { band, label } = ROP2_MENU_GEOMETRY.cancel;
  dmFillRectAlphaRGB(ctx, band.x, band.y, band.w, band.h, band.alphaPct, band.rgb);
  qmBlitAt(ctx, qmBankImage(assets, '_cCMImage', label.child), label.x, label.y, label.anchor);
  audit.cancel = true;
}

/** Paint one QuickMenu frame. `assets` = { banks: {GUI, GMEM, CMENU, I},
 *  font, text(token) → string (T:1:id / N:type / C:id / J:id), iconOf(type)
 *  → i/IMG_I child }. Missing art degrades silently (the fills still land).
 * @param {Record<string, any>} ctx
 * @param {any[]} draws
 * @param {Record<string, any>} [assets]
 * @returns {Record<string, any>}
 */
export function paintRoP2QuickMenu(ctx, draws, assets = {}) {
  const audit = /** @type {Record<string, any>} */ ({ ops: draws.length, fills: 0, icons: 0, images: 0, text: 0, evt: null, cancel: false });
  let color = 0xffffff;
  ctx.save();
  for (const d of draws) {
    switch (d[0]) {
      case 'map': break;
      case 'arect': dmFillRectAlphaRGB(ctx, d[1], d[2], d[3], d[4], d[5], d[6]); audit.fills += 1; break;
      case 'rrect': dmFillRoundRectRGB(ctx, d[1], d[2], d[3], d[4], d[5], d[6], d[7]); audit.fills += 1; break;
      case 'arrow': rop2MenuFrameArrow(ctx, d[1], d[2], d[3]); audit.fills += 1; break;
      case 'rline': rop2MenuFrameRoundLineRect(ctx, d[1], d[2], d[3], d[4], d[5], d[6], d[7]); audit.fills += 1; break;
      case 'selrect': rop2MenuFrameMenuSelRect(ctx, d[1], d[2], d[3], d[4], d[5], d[6]); audit.fills += 1; break;
      case 'icon2': qmPaintIcon2Leaf(ctx, d, assets, audit); break;
      case 'img': if (qmBlitAt(ctx, qmBankImage(assets, d[1], d[2]), d[3], d[4], d[5])) audit.images += 1; break;
      case 'effect': qmPaintEffectLeaf(ctx, d, assets, audit); break;
      case 'color': color = d[1]; break;
      case 'text':
      case 'dtext': qmPaintTextLeaf(ctx, d, assets, color, audit); break;
      case 'evt': audit.evt = d[1]; break;
      case 'cancel': qmPaintCancelLeaf(ctx, assets, audit); break;
      default: throw new Error(`rop2 quickmenu paint: unknown leaf ${d[0]}`);
    }
  }
  ctx.restore();
  audit.penColor = css(color);
  if (assets.pen && typeof assets.pen === 'object') {
    assets.pen.color = audit.penColor;
  }
  return audit;
}
