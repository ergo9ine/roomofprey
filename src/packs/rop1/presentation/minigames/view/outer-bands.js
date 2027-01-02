// @ts-check
/** Outer GameFrame bands, lines, decorations and rules painted around every family picture. */
import {
  HUD_OUTER_BANDS,
  HUD_OUTER_LINES,
  HUD_OUTER_LINE_RGB,
  HUD_CHILD_DECO,
  HUD_CHILD_RULE,
  HUD_DECO_X0,
  HUD_DECO_DX,
  HUD_DECO_COUNT,
  HUD_DECO_Y,
  HUD_RULE_POS,
} from '../../../../../platform/classic/native-hud.js';

/**
 * @param {any} ctx
 * @param {any} ui
 * @returns {any}
 */
export function paintOuterDecorations(ctx, ui) {
  if (!ctx || !ui || typeof ctx.drawImage !== 'function') return;
  const deco = ui[HUD_CHILD_DECO];
  if (deco) {
    for (let k = 0; k < HUD_DECO_COUNT; k += 1) {
      const x = HUD_DECO_X0 + HUD_DECO_DX * k;
      for (const y of HUD_DECO_Y) ctx.drawImage(deco, x, y);
    }
  }
  const rule = ui[HUD_CHILD_RULE];
  if (rule) {
    for (const pos of HUD_RULE_POS) ctx.drawImage(rule, pos.x, pos.y);
  }
}

/**
 * Outer GameFrame bands+lines+deco+rules (native 0x55bf8
 * GameFrame_drawGameOutUI 0x3c4fc: 2 bands, 2 lines, 16 deco ticks, 2 rule bars).
 */
/**
 * @param {any} ctx
 * @param {any} ui
 * @returns {any}
 */
export function paintOuterBands(ctx, ui = null) {
  if (!ctx || typeof ctx.fillRect !== 'function') return;
  const prev = ctx.fillStyle;
  try {
    ctx.fillStyle = '#000';
    for (const band of HUD_OUTER_BANDS) ctx.fillRect(band.x, band.y, band.w, band.h);
    ctx.fillStyle = `rgb(${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB},${HUD_OUTER_LINE_RGB})`;
    for (const line of HUD_OUTER_LINES) ctx.fillRect(line.x, line.y, line.w, line.h);
    paintOuterDecorations(ctx, ui);
  } catch { /* expected: best-effort outer paint */ }
  try { ctx.fillStyle = prev; } catch { /* expected: restore best-effort */ }
}
