// @ts-check
/**
 * Bounded native minigame popup visual model (pure, browser-safe, no DOM).
 *
 * Native contract (MiniGame_DrawPopUp 0x5390c, disassembled this session):
 * - popup 0 -> box at (baseX+10, baseY+10) 100x120; popup 2/3 ->
 *   (baseX+10, baseY+43) 100x54 (0x53964..0x53a8c), where base=(60,127).
 * - DM_FillRectAlphaRGB black alpha 140 (0x539b8) + DM_DrawRectRGB outline
 *   RGB(100,100,100) (0x539dc).
 * - HF_SetColor(232,173,74) then getLinkedText(2, base+popup) drawn by
 *   HF_DrawText3 at (x+10, y+12) width 85 (0x539ec..0x53a44); for popup 0
 *   a second white line getLinkedText(2, base+popup+1) at (x+10, y+60)
 *   (0x53a90..0x53ae8), where base = textBaseFor(id) (id*4 for 0..4, 16
 *   for 5/6 — constants.js, verified OK).
 * - Then EventMgr_drawDnArrow at (x+88, y+h-11) (0x53a58..0x53a6c).
 * - Input: MiniGame_checkTouchPoint 0x53064..0x53088 — while popup != -1
 *   ANY touch issues KeyPressed(-5); KeyProc 0x542e8..0x54308 treats
 *   -5/'5'/-16 as confirm/acknowledge.
 */

import { textBaseFor, validateId, popupTextFor } from './constants.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';

/** Picture base shared with every minigame family. */
export const POPUP_BASE_X = 60;
export const POPUP_BASE_Y = 127;

/** Native popup box geometry (MiniGame_DrawPopUp 0x53964..0x53a8c). */
export const POPUP_BOX_0 = Object.freeze({ w: 100, h: 120, dx: 10, dy: 10 });
export const POPUP_BOX_RESULT = Object.freeze({ w: 100, h: 54, dx: 10, dy: 43 });

/** Native popup fill + outline (0x539b8 black alpha 140, 0x539dc gray). */
export const POPUP_FILL_ALPHA = 140 / 255;
export const POPUP_FILL_ALPHA_BYTE = 140;
export const POPUP_OUTLINE_RGB = Object.freeze([100, 100, 100]);

/** Native first-line gold (232,173,74) (0x539ec HF_SetColor). */
export const POPUP_GOLD_RGB = Object.freeze([232, 173, 74]);
export const POPUP_WHITE_RGB = Object.freeze([255, 255, 255]);

/** Native text layout: first line at (x+10,y+12) width 85; popup-0 second at (x+10,y+60). */
export const POPUP_LINE_W = 85;
export const POPUP_LINE_DX = 10;
export const POPUP_LINE_DY = 12;
export const POPUP_LINE2_DY = 60;

/** Native continue-arrow art (EventMgr_drawDnArrow at (x+88, y+h-11)). */
export const POPUP_ARROW = Object.freeze({ asset: 'p/RMGC', child: 4, dx: 88, dyFromBottom: 11 });

/**
 * Box rect for a popup state. Returns null for interaction (-1, no box).
 * Throws for unknown popup states.
 */
/** @param {number} popup */
export function popupBoxRect(popup) {
  if (popup === -1) return null;
  if (popup === 0) {
    return {
      x: POPUP_BASE_X + POPUP_BOX_0.dx,
      y: POPUP_BASE_Y + POPUP_BOX_0.dy,
      w: POPUP_BOX_0.w,
      h: POPUP_BOX_0.h,
    };
  }
  if (popup === 2 || popup === 3) {
    return {
      x: POPUP_BASE_X + POPUP_BOX_RESULT.dx,
      y: POPUP_BASE_Y + POPUP_BOX_RESULT.dy,
      w: POPUP_BOX_RESULT.w,
      h: POPUP_BOX_RESULT.h,
    };
  }
  throw new RangeError(`popup visual: popup must be 0|-1|2|3, got ${popup}`);
}

/** Linked-text id for the first (gold) line: base+popup. @param {number} id @param {number} popup */
export function popupFirstTextId(id, popup) {
  validateId(id);
  if (popup !== 0 && popup !== 2 && popup !== 3) {
    throw new RangeError(`popup visual: popup must be 0|2|3, got ${popup}`);
  }
  return textBaseFor(id) + popup;
}

/** Linked-text id for the popup-0 second (white) line: base+1. @param {number} id */
export function popupSecondTextId(id) {
  validateId(id);
  return textBaseFor(id) + 1;
}

/**
 * Ordered pure draw list for one popup (native 0x5390c): fill + outline
 * box, gold first line (textId base+popup at (x+10,y+12) width 85),
 * white second line for popup 0 (textId base+1 at (x+10,y+60)), and the
 * down-arrow art at (x+88, y+h-11). Returns null when popup is -1.
 */
/** @param {any} args */
export function buildPopupDrawList({ id, popup }) {
  validateId(id);
  if (popup === -1) return null;
  const box = /** @type {any} */ (popupBoxRect(popup));
  const lines = [
    {
      textId: popupFirstTextId(id, popup),
      color: [...POPUP_GOLD_RGB],
      x: box.x + POPUP_LINE_DX,
      y: box.y + POPUP_LINE_DY,
      w: POPUP_LINE_W,
    },
  ];
  if (popup === 0) {
    lines.push({
      textId: popupSecondTextId(id),
      color: [...POPUP_WHITE_RGB],
      x: box.x + POPUP_LINE_DX,
      y: box.y + POPUP_LINE2_DY,
      w: POPUP_LINE_W,
    });
  }
  return {
    box: { ...box },
    lines,
    arrow: {
      asset: POPUP_ARROW.asset,
      child: POPUP_ARROW.child,
      x: box.x + POPUP_ARROW.dx,
      y: box.y + box.h - POPUP_ARROW.dyFromBottom,
    },
  };
}

/** HF_DrawText3 -> HF_DrawTextAnchorH2, bounded to the original popup bank.
 * A semicolon is a newline; Korean extent/advance=10/11, ASCII=6/7.
 * Leading spaces are consumed, a wrap retries the same character, and
 * every row advances 15 logical pixels. No system-font width compression.
 */
/** @param {string} text @param {number} x @param {number} y @param {number} [width] */
export function layoutMiniPopupText(text, x, y, width = POPUP_LINE_W) {
  const glyphs = [];
  let pen = 0, row = 0;
  for (const ch of text) {
    if (ch === ';') { row++; pen = 0; continue; }
    if (ch === ' ' && pen === 0) continue;
    const ascii = (ch.codePointAt(0) ?? 0) < 128;
    if (pen + (ascii ? 6 : 10) > width) {
      row++; pen = 0;
      if (ch === ' ') continue;
    }
    glyphs.push({ ch, x: x + pen, y: y + row * 15 });
    pen += ascii ? 7 : 11;
  }
  return glyphs;
}

/** Draw the native popup over an already composed logical framebuffer.
 * The original font and arrow must be supplied by the host asset pipeline;
 * a missing asset is explicit rather than silently substituting system art.
 */
/** @param {any} ctx @param {any} snap @param {any} [options] */
export function paintMiniPopup(ctx, snap, { font, arrow, frame = 0, policy = null } = {}) {
  const drawList = buildPopupDrawList(snap);
  if (!drawList) return false;
  if (!font || typeof font.drawGlyph !== 'function') throw new Error('minigame popup: recovered bitmap font required');
  if (!arrow) throw new Error('minigame popup: p/RMGC child4 required');
  const { box } = drawList;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    paintNativeAlphaRect(ctx, box, POPUP_FILL_ALPHA_BYTE);
    ctx.fillStyle = `rgb(${POPUP_OUTLINE_RGB.join(',')})`;
    ctx.fillRect(box.x, box.y, box.w, 1);
    ctx.fillRect(box.x, box.y + box.h - 1, box.w, 1);
    ctx.fillRect(box.x, box.y + 1, 1, box.h - 2);
    ctx.fillRect(box.x + box.w - 1, box.y + 1, 1, box.h - 2);
    for (const line of drawList.lines) {
      const color = `rgb(${line.color.join(',')})`;
      // Policy-aware lookup (B318/B319): strict-original draws the native
      // rows, patched draws the approved corrections and fires its receipt
      // here, at the actual glyphs. A null policy falls back to the active
      // policy inside popupTextFor, matching the accessibility text.
      const text = popupTextFor(line.textId, policy);
      for (const g of layoutMiniPopupText(text, line.x, line.y, line.w)) {
        font.drawGlyph(ctx, g.ch, g.x, g.y, color);
      }
    }
    ctx.drawImage(arrow, drawList.arrow.x, drawList.arrow.y - (frame % 6 === 1 ? 1 : 0));
  } finally { ctx.restore(); }
  return true;
}
