// @ts-check
/**
 * Isolated original blocking choice paint — pure plan + synchronous painter.
 *
 * Consumes `src/packs/rop1/presentation/ui/native-choice.js` snapshots (geometry, rows, phase,
 * selection). Row emphasis follows EventMgr_drawSelect 0x35b30: phase > 8 or
 * phase 7/5 emphasize the selected row; 8/6/4/3/2/1 draw every row
 * unselected. Alpha follows drawSelectBar 0x358d0: phase > 4 is 210, else
 * (phase-5)*50+210 (160/110/60/10 for 4..1). Phase 0 closes without
 * painting rows.
 *
 * Bar vectors (literal): center fill (x+2, y, B-4, height); outer vertical
 * lines at x and x+B-1 from y+2 through y+height-3 inclusive (the APK stops
 * at y+height-4 — Approved ROP1-B152); inner lines at
 * x+1 / x+B-2 from y+1 through y+height-2 inclusive. Selected bar RGB 150,
 * unselected RGB 0; selected text white 255, other text RGB 57; native
 * bitmap font at (x+7, y+5), width B-14, line spacing 15; selected cursor
 * is p/RMGM child 1 at (x, y), anchor 9.
 *
 * Alpha applies to fills/lines only (the only DM_* calls carrying it);
 * text and cursor stay opaque. Missing required art throws BEFORE the
 * shared context is touched — the caller keeps the previous frame.
 */

import {
  CHOICE_COLOR_SELECTED,
  CHOICE_COLOR_UNSELECTED,
  CHOICE_CURSOR_ANCHOR,
  CHOICE_CURSOR_CHILD,
  CHOICE_TEXT_DX,
  CHOICE_TEXT_DY,
  CHOICE_TEXT_SELECTED,
  CHOICE_TEXT_UNSELECTED,
} from '../ui/native-choice.js';
import { paintNativeAlphaRect } from '../../../../platform/classic/native-alpha.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/**
 * Emphasis flag: phase > 8, or odd phase 7/5 (drawSelect 0x35b30 path).
 * @param {any} phase
 * @returns {boolean}
 */
export function emphasizedForPhase(phase) {
  if (!Number.isInteger(phase)) throw new TypeError('native-choice paint: phase must be an integer');
  if (phase > 8) return true;
  return phase === 7 || phase === 5;
}

/**
 * Bar alpha: phase > 4 is 210, else (phase-5)*50+210.
 * @param {any} phase
 * @returns {number}
 */
export function alphaForPhase(phase) {
  if (!Number.isInteger(phase)) throw new TypeError('native-choice paint: phase must be an integer');
  if (phase > 4) return 210;
  return (phase - 5) * 50 + 210;
}

/**
 * Pure render plan for one snapshot. Phase 0 (and closed/detached owners)
 * plan no rows — the host emits close instead of painting.
 *
 * `policy` gates the patched outer-line endpoint (Approved ROP1-B152): when
 * disabled the native `y+h-4` end is planned.
 * @param {any} snap
 * @param {any} [policy]
 * @returns {any}
 */
export function buildNativeChoicePlan(snap, policy = null) {
  if (!snap || typeof snap !== 'object') throw new TypeError('native-choice paint: snapshot required');
  if (snap.detached === true || snap.closed === true) return null;
  if (!Number.isInteger(snap.phase)) throw new TypeError('native-choice paint: phase required');
  if (snap.phase === 0) {
    return Object.freeze({ id: snap.id ?? null, phase: 0, close: true, rows: Object.freeze([]) });
  }
  if (!Array.isArray(snap.rows) || (snap.rows.length !== 2 && snap.rows.length !== 3)) {
    throw new TypeError('native-choice paint: 2 or 3 rows required');
  }
  const effectivePolicy = policy ?? getActivePatchPolicy();
  const patchedOuter = effectivePolicy.isEnabled('ROP1-B152');
  const emphasized = emphasizedForPhase(snap.phase);
  const alpha = alphaForPhase(snap.phase);
  const rows = snap.rows.map(/** @type {(row: any) => any} */ ((row) => {
    const selected = emphasized && row.index === snap.selection;
    const bar = selected ? CHOICE_COLOR_SELECTED : CHOICE_COLOR_UNSELECTED;
    const ink = selected ? CHOICE_TEXT_SELECTED : CHOICE_TEXT_UNSELECTED;
    // Approved ROP1-B152 (S10-01): the APK's EventMgr_drawSelectBar 0x358d0 ends the outer vertical lines at y+h-4 (0x35990), one row short of their y+2 start, so the bottom corners are rounder than the top; the port ends them at y+h-3 so both corners mirror.
    const outerBottom = row.y + row.h - (patchedOuter ? 3 : 4);
    return Object.freeze({
      index: row.index,
      label: row.label,
      lines: row.lines,
      lineCount: row.lineCount,
      x: row.x,
      y: row.y,
      w: row.w,
      h: row.h,
      selected,
      emphasized,
      fill: Object.freeze({ x: row.x + 2, y: row.y, w: row.w - 4, h: row.h, color: bar }),
      // Inclusive endpoint pairs, preserved literally.
      outerLeft: Object.freeze({ x0: row.x, y0: row.y + 2, x1: row.x, y1: outerBottom }),
      outerRight: Object.freeze({ x0: row.x + row.w - 1, y0: row.y + 2, x1: row.x + row.w - 1, y1: outerBottom }),
      innerLeft: Object.freeze({ x0: row.x + 1, y0: row.y + 1, x1: row.x + 1, y1: row.y + row.h - 2 }),
      innerRight: Object.freeze({ x0: row.x + row.w - 2, y0: row.y + 1, x1: row.x + row.w - 2, y1: row.y + row.h - 2 }),
      text: Object.freeze({
        x: row.x + CHOICE_TEXT_DX,
        y: row.y + CHOICE_TEXT_DY,
        width: row.w - 14,
        color: ink,
        lines: row.lines,
      }),
      cursor: selected
        ? Object.freeze({ child: CHOICE_CURSOR_CHILD, x: row.x, y: row.y, anchor: CHOICE_CURSOR_ANCHOR })
        : null,
    });
  }));
  if (patchedOuter) {
    effectivePolicy.patchFired({
      id: 'ROP1-B152',
      site: 'nativeChoice.buildNativeChoicePlan.outerLineEnd',
      detail: { rows: rows.length },
    });
  }
  return Object.freeze({
    id: snap.id ?? null,
    phase: snap.phase,
    selection: snap.selection,
    emphasized,
    alpha,
    B: snap.B,
    x: snap.x,
    y: snap.y,
    rows: Object.freeze(rows),
  });
}

/**
 * Required original art for a plan. Throws a clear diagnostic listing the
 * missing groups; callers must preserve the previous frame. Guessed
 * fallback rectangles, browser fonts, and synthetic markers are not used.
 *
 * The p/RMGM[1] cursor must be an actually drawable ready image source
 * with positive dimensions — not merely non-null. A merely non-null check
 * accepts a real decode-failed image and lets bar pixels change before the
 * later drawImage throws, so pending (incomplete), broken (zero natural
 * size), zero-size, and invalid sources are rejected here, before ANY
 * context write. Ready canvas / ImageBitmap / OffscreenCanvas sources
 * (positive width+height) and complete images (positive natural size) pass.
 *
 * This is a structural shape pre-check only — never a drawable guarantee.
 * Property shapes alone cannot prove CanvasImageSource brand acceptance,
 * so `paintNativeChoice` additionally probes the source on the target
 * context before any visible write.
 * @param {any} plan
 * @param {any} assets
 * @returns {boolean}
 */
export function validateNativeChoiceAssets(plan, assets) {
  if (!plan) throw new TypeError('native-choice paint: plan required');
  if (plan.close === true) return true;
  const missing = [];
  const rmgm = assets?.rmgm;
  const cursorArt = Array.isArray(rmgm) ? rmgm[CHOICE_CURSOR_CHILD] : undefined;
  if (cursorArt === null || cursorArt === undefined) {
    missing.push('p/RMGM[1] missing');
  } else if (!isDrawableCursorArt(cursorArt)) {
    missing.push('p/RMGM[1] not ready (pending/broken/zero-size/invalid source)');
  }
  const font = assets?.font ?? null;
  if (!font || typeof font !== 'object' || typeof font.drawLine !== 'function') {
    missing.push('native-bitmap-font');
  }
  if (missing.length > 0) {
    throw new Error(`native choice art unavailable: ${missing.join(', ')}`);
  }
  return true;
}

/**
 * @param {any} art
 * @returns {boolean}
 */
function looksLikeImageArt(art) {
  let looksLikeImage = typeof art.complete === 'boolean';
  if (!looksLikeImage) {
    try {
      looksLikeImage = typeof art.tagName === 'string'
        ? art.tagName.toUpperCase() === 'IMG'
        : ('naturalWidth' in Object(art) || 'naturalHeight' in Object(art));
    } catch {
      looksLikeImage = false;
    }
  }
  return looksLikeImage;
}

/**
 * @param {any} value
 * @returns {boolean}
 */
function isPositiveFinite(value) {
  return Number.isFinite(value) && value > 0;
}

/**
 * @param {any} art
 * @returns {boolean}
 */
function isReadyImageArt(art) {
  // Pending loads (complete false) and decode failures (complete true
  // with zero natural size) are both undrawable.
  if (art.complete !== true) return false;
  if (!isPositiveFinite(art.naturalWidth)) return false;
  if (!isPositiveFinite(art.naturalHeight)) return false;
  return true;
}

/**
 * @param {any} art
 * @returns {boolean}
 */
function isReadySizedArt(art) {
  // Canvas / ImageBitmap / OffscreenCanvas / explicit ready test doubles.
  if (!isPositiveFinite(art.width)) return false;
  if (!isPositiveFinite(art.height)) return false;
  return true;
}

/**
 * Ready-image gate for the original cursor art. Synchronous and
 * browser-safe (plain property reads, no DOM globals).
 * @param {any} art
 * @returns {boolean}
 */
function isDrawableCursorArt(art) {
  if (!art || (typeof art !== 'object' && typeof art !== 'function')) return false;
  if (art.broken === true) return false;
  if (looksLikeImageArt(art)) return isReadyImageArt(art);
  return isReadySizedArt(art);
}

/**
 * @param {any} renderer
 * @param {any} assets
 * @returns {any}
 */
function resolveFont(renderer, assets) {
  if (renderer?.font && typeof renderer.font.drawLine === 'function') return renderer.font;
  if (assets?.font && typeof assets.font.drawLine === 'function') return assets.font;
  return null;
}

/**
 * Actual drawable gate on the target context. `createPattern` runs the
 * native CanvasImageSource brand check without painting anything, so a
 * forged or property-only source is rejected before any bar pixel can
 * change. Every rejection path throws the clear unavailable-art error;
 * raw TypeError/InvalidStateError never escapes. Synchronous and
 * browser-safe (no DOM globals; one non-visible probe call).
 * @param {any} ctx
 * @param {any} art
 * @returns {boolean}
 */
function assertCursorDrawableOnTarget(ctx, art) {
  if (!ctx || typeof ctx.createPattern !== 'function') {
    throw new Error('native choice art unavailable: p/RMGM[1] cannot be validated (target context has no drawable probe)');
  }
  let pattern = null;
  try {
    pattern = ctx.createPattern(art, 'no-repeat');
  } catch (err) {
    const name = /** @type {any} */ (err)?.name ?? 'Error';
    throw new Error(`native choice art unavailable: p/RMGM[1] not drawable on target context (${name})`, { cause: err });
  }
  if (pattern === null || pattern === undefined) {
    throw new Error('native choice art unavailable: p/RMGM[1] not drawable on target context (rejected source)');
  }
  return true;
}

/**
 * Synchronous paint of a buildNativeChoicePlan result. Validates first:
 * zero visible writes happen when required art is missing. Uses ONLY the
 * recovered bitmap font and the original p/RMGM cursor art.
 *
 * After the structural preflight, the cursor source is validated with an
 * actual drawable probe on the TARGET context (`createPattern`, which
 * performs the native CanvasImageSource brand check without painting).
 * Property shapes alone are never advertised as drawable: a plain
 * `{width,height}` object or a forged ready-image shape passes the
 * structural check but fails this probe, and is rejected here — before
 * any bar pixel changes — as a clear unavailable-art error, never as a
 * raw production TypeError/InvalidStateError escaping mid-paint.
 */
/**
 * Preflight BEFORE any visible write (including ctx.save): asset/font
 * validation, drawable probe on the target context, RGB565 pixel
 * context check. Returns the resolved paint context bag.
 * @param {any} renderer
 * @param {any} plan
 * @param {any} assets
 * @returns {any}
 */
function choicePreflight(renderer, plan, assets) {
  validateNativeChoiceAssets(plan, assets);
  const font = resolveFont(renderer, assets);
  if (!font) throw new Error('native choice art unavailable: native-bitmap-font');
  const ctx = renderer.ctx;
  if (!ctx || typeof ctx.fillRect !== 'function') throw new TypeError('native-choice paint: renderer.ctx required');
  const rmgm = assets.rmgm;
  assertCursorDrawableOnTarget(ctx, rmgm[CHOICE_CURSOR_CHILD]);
  if (!ctx.canvas || !Number.isInteger(ctx.canvas.width) || !Number.isInteger(ctx.canvas.height)
      || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    throw new TypeError('native-choice paint: RGB565 pixel context required');
  }
  return { renderer, plan, font, ctx, rmgm };
}

/**
 * @param {any} bag
 * @param {any} line
 * @param {any} alpha
 * @param {any} color
 * @returns {void}
 */
function paintChoiceStroke(bag, line, alpha, color) {
  if (line.x0 === line.x1) {
    const top = Math.min(line.y0, line.y1);
    const height = Math.abs(line.y1 - line.y0) + 1;
    paintNativeAlphaRect(bag.ctx, { x: line.x0, y: top, w: 1, h: height }, alpha, color);
    return;
  }
  const left = Math.min(line.x0, line.x1);
  const width = Math.abs(line.x1 - line.x0) + 1;
  paintNativeAlphaRect(bag.ctx, { x: left, y: line.y0, w: width, h: 1 }, alpha, color);
}

/**
 * @param {any} bag
 * @param {any} row
 * @returns {void}
 */
function paintChoiceRow(bag, row) {
  const { ctx, plan, font, rmgm, renderer } = bag;
  // Original drawSelectBar calls DM_FillRectAlphaRGB (0x32b0c) and
  // DM_DrawLineAlphaRGB (0x32920), not Canvas source-over. Both blend
  // in the RGB565 framebuffer with integer truncation at every write.
  // Text/cursor are separate opaque primitives.
  const color = [row.fill.color, row.fill.color, row.fill.color];
  paintNativeAlphaRect(ctx, row.fill, plan.alpha, color);
  const strokes = [row.outerLeft, row.outerRight, row.innerLeft, row.innerRight];
  for (const line of strokes) paintChoiceStroke(bag, line, plan.alpha, color);
  ctx.globalAlpha = 1;
  const ink = row.text.color === 255 ? '#ffffff' : `rgb(${row.text.color},${row.text.color},${row.text.color})`;
  row.text.lines.forEach(/** @type {(lineText: any, li: any) => void} */ ((lineText, li) => {
    font.drawLine(ctx, lineText, row.text.x, row.text.y + li * 15, { color: ink });
  }));
  if (row.cursor) {
    const art = rmgm[row.cursor.child];
    if (typeof renderer.drawAnchored === 'function') {
      renderer.drawAnchored(art, row.cursor.x, row.cursor.y, row.cursor.anchor, 1);
    } else {
      ctx.drawImage(art, Math.round(row.cursor.x), Math.round(row.cursor.y));
    }
  }
}

/**
 * @param {any} renderer
 * @param {any} plan
 * @param {any} assets
 * @returns {any}
 */
export function paintNativeChoice(renderer, plan, assets) {
  if (!renderer || typeof renderer !== 'object') throw new TypeError('native-choice paint: renderer required');
  if (!plan) throw new TypeError('native-choice paint: plan required');
  if (plan.close === true) return { status: 'closed', drawn: 0 };
  const bag = choicePreflight(renderer, plan, assets);
  const { ctx } = bag;
  ctx.save();
  try {
    for (const row of plan.rows) paintChoiceRow(bag, row);
  } finally {
    try {
      ctx.restore();
    } catch { /* expected: restore is best-effort */ }
  }
  return { status: 'painted', drawn: plan.phase };
}
