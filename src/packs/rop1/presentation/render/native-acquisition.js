// @ts-check
/**
 * Synchronous canvas painter for the original acquisition event
 * popups (types 0/1/2). Uses Renderer primitives (drawAnchored,
 * drawRunText), the native RGB565 alpha fill and a direct ctx border,
 * with the recovered bitmap font. All coordinates are logical 240x400.
 *
 * Native order: black alpha-140 fill 117x51, RGB100 border (inclusive
 * x61..177/y131..181), per-type icon, subject name at (92,143) in
 * (232,173,74), common RTGM[type+26] text at (91,161) white
 * left-anchored, continue arrow p/RMGC[4] at (166,174) anchor 9
 * (y-1 when the frame phase is set, i.e. MainFrame%6==1).
 * Per-type icon originals: type 0 p/RMI[itemId] at (79,148) anchor
 * 0x12; type 1 p/_IMG_G_UI child 0 at (73,143) anchor 9; type 2
 * p/RMKW child 0 at (73,143) anchor 9.
 */
import { ACQUIRE_ARROW_PHASE_MOD } from '../ui/native-acquisition.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';

/**
 * Per-type icon + its missing-art label. Unknown types throw RangeError
 * exactly as the validator did before the arrow check.
 * @param {any} ops
 * @param {any} assets
 * @returns {any}
 */
function acquisitionIconForType(ops, assets) {
  if (ops.type === 0) return { icon: assets?.rmi?.[ops.itemId] ?? null, label: 'p/RMI' };
  if (ops.type === 1) return { icon: assets?.gameUi?.[0] ?? null, label: 'p/_IMG_G_UI' };
  if (ops.type === 2) return { icon: assets?.rmkw?.[0] ?? null, label: 'p/RMKW' };
  throw new RangeError(`acquisition paint: unknown popup type ${String(ops.type)}`);
}

/**
 * Required original art for a plan. Throws a clear diagnostic; the
 * caller must preserve the previous frame and never report such a
 * popup as painted.
 * @param {any} ops
 * @param {any} assets
 * @returns {boolean}
 */
export function validateAcquisitionAssets(ops, assets) {
  if (!ops || ops.kind !== 'native-acquisition') throw new TypeError('acquisition paint: ops required');
  /** @type {any[]} */
  const missing = [];
  const found = acquisitionIconForType(ops, assets);
  if (found.icon === null || found.icon === undefined) missing.push(found.label);
  const arrow = Array.isArray(assets?.rmgc) ? assets.rmgc[4] : undefined;
  if (arrow === null || arrow === undefined) missing.push('p/RMGC');
  if (missing.length > 0) throw new Error(`native acquisition art unavailable: ${missing.join(', ')}`);
  return true;
}

/**
 * Paint one acquisition plan. `framePhase` selects the continue-arrow
 * y offset (true subtracts 1). Assets are pre-resolved.
 * @param {any} renderer
 * @param {any} ops
 * @param {any} assets
 * @param {any} [framePhase]
 * @returns {void}
 */
export function paintAcquisition(renderer, ops, assets, framePhase = false) {
  if (!renderer || !ops) throw new TypeError('acquisition paint: renderer/ops required');
  validateAcquisitionAssets(ops, assets);
  const ctx = renderer.ctx;
  ctx.save();
  try {
    // EventMgr_drawEvtPopup calls DM_FillRectAlphaRGB (0x32b0c):
    // quantize the destination to RGB565, then blend with integer /256.
    // Canvas /255 source-over rounds differently on the popup background.
    paintNativeAlphaRect(ctx, ops.frame, 140);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgb(100,100,100)';
    ctx.lineWidth = 1;
    // DM_DrawRectRGB subtracts 1: border x61..177/y131..181.
    ctx.strokeRect(ops.frame.x + 0.5, ops.frame.y + 0.5, ops.frame.w - 1, ops.frame.h - 1);
    renderer.drawAnchored(iconForAcquisition(ops, assets), ops.icon.x, ops.icon.y, ops.icon.anchor, 1);
    if (renderer.font) {
      const [nr, ng, nb] = ops.namePos.color;
      const [cr, cg, cb] = ops.commonPos.color;
      try {
        if (ops.name) renderer.drawRunText(ops.name, ops.namePos.x, ops.namePos.y, `rgb(${nr},${ng},${nb})`, 'left');
      } catch { /* expected: keep frame */ }
      try {
        if (ops.common) renderer.drawRunText(ops.common, ops.commonPos.x, ops.commonPos.y, `rgb(${cr},${cg},${cb})`, 'left');
      } catch { /* expected: keep frame */ }
    }
    const arrowY = ops.arrow.y - (framePhase === true ? 1 : 0);
    renderer.drawAnchored(assets.rmgc[ops.arrow.child], ops.arrow.x, arrowY, ops.arrow.anchor, 1);
  } finally {
    ctx.restore();
  }
}

/**
 * Per-type original icon image for a validated plan.
 * @param {any} ops
 * @param {any} assets
 * @returns {any}
 */
function iconForAcquisition(ops, assets) {
  if (ops.type === 1) return assets.gameUi[0];
  if (ops.type === 2) return assets.rmkw[0];
  return assets.rmi[ops.itemId];
}

/**
 * Frame phase from the host MainFrame counter (y-1 iff %6==1).
 * @param {any} mainFrame
 * @returns {boolean}
 */
export function acquisitionFramePhase(mainFrame) {
  return Number.isInteger(mainFrame) && mainFrame % ACQUIRE_ARROW_PHASE_MOD === 1;
}
