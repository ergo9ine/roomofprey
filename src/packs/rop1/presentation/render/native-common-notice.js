// @ts-check
/**
 * Original common notice painter (`_popMsg` / `setPopupMsg` /
 * `drawPopupMsg`), NOT the item-acquisition `_evtNtPopup` frame.
 *
 * Reusable narrow module shared by every common-notice owner: Quit/Quick
 * save (RTGM29/30), combine instruction (RTGM14) and the independently
 * owned title-delete notice (A). Transactions and acknowledgment stay
 * with each owner; this module owns only frame geometry and the bitmap
 * text commit. Source: `.analysis/opencode/native-common-notice-contract.md`
 * (APK `assets/guest/libroomofprey1.arm32` disassembly).
 *
 * Exact contract, 240x400 logical pixels:
 * - `setFramePopupList` computes height = rowCount*19+8 = 27 (one row),
 *   x = (240-width)>>1, y = (400-27)>>1 = 186. Save family is 80x27 at
 *   (80,186); combine instruction is 116x27 at (62,186).
 * - `drawPopupFrame` fills opaque nominal RGB(221,223,218), then black
 *   `DM_DrawRectRGB` (which subtracts 1 from width/height, giving the
 *   inclusive borders below), plus the explicit extra bottom line
 *   (x+1,y+h)..(x+w-2,y+h).
 * - `drawPopupMsg` sets black and calls `HF_DrawTextAnchorH` at
 *   (screenCenterX, popupY+8) = (120,194) with layout width 1000 and
 *   center anchor: no wrap box, no clip, no ellipsis, no slice. Native
 *   advances are ASCII 7 / Korean double-byte 11 with the width
 *   accumulator starting at 1.
 * - No acquisition icon/arrow/alpha, no dim, no invented button artwork.
 *   A transparent semantic acknowledgment control may sit above the
 *   frame; its geometry is the frame itself.
 *
 * Pending/failure path (host-owned): required-art failure throws with a
 * clear diagnostic and commits nothing; the caller keeps the previous
 * complete frame and publishes no receipt.
 */

/** Proven discrete frame widths (caller-supplied natively, never measured). */
export const COMMON_NOTICE_WIDTHS = Object.freeze([80, 116]);
/**
 * Frame origin/size for a proven width: centered at 120, y 186, h 27.
 * @param {any} width
 * @returns {any}
 */
export function commonNoticeFrame(width) {
  if (width !== 80 && width !== 116) {
    throw new RangeError(`native common notice: proven width 80/116 required, got ${String(width)}`);
  }
  return Object.freeze({ x: 120 - width / 2, y: 186, w: width, h: 27 });
}
/** Opaque nominal fill for the common frame. */
export const COMMON_NOTICE_FILL = Object.freeze([221, 223, 218]);
/** Centered bitmap text anchor for every common notice. */
export const COMMON_NOTICE_TEXT = Object.freeze({ cx: 120, y: 194 });

/**
 * Native text width (HF_GetWidth2): the accumulator starts at 1, ASCII
 * advances 7, every other (Korean double-byte) glyph advances 11. The
 * same width anchors the actual pen below. Pure.
 * @param {any} text
 * @returns {number}
 */
export function commonNoticeTextWidth(text) {
  const s = String(text ?? '');
  let width = 1;
  for (const ch of s) {
    const code = ch.codePointAt(0);
    width += code !== undefined && code <= 0x7f ? 7 : 11;
  }
  return width;
}

/**
 * Exact native pen for centered common text: 120 - floor(width/2) with
 * the width above (Approved ROP1-B381 (S08-02): the port's pack-1 strings are
 * 저장 중 41->100, 저장 완료 52->94; combine 114->63).
 * Pure.
 * @param {any} text
 * @returns {number}
 */
export function commonNoticePenX(text) {
  return 120 - (commonNoticeTextWidth(text) >> 1);
}

/**
 * Pure draw plan for one common notice. `width` is caller-proven
 * (bank/id/kind intent: save/delete family 80, combine instruction
 * 116) — never derived from text length. Never wraps, clips, slices,
 * or adds icons/arrows.
 * @param {any} [input]
 * @returns {any}
 */
export function describeCommonNoticeDraw({ text = '', width = null } = {}) {
  const frame = commonNoticeFrame(width);
  const body = String(text);
  if (body.length === 0) throw new TypeError('native common notice: text required');
  return Object.freeze({
    kind: 'native-common-notice',
    text: body,
    frame: { ...frame },
    // Inclusive border endpoints (DM_DrawRectRGB subtracts 1) and the
    // explicit extra bottom line (x+1,y+h)..(x+w-2,y+h).
    border: Object.freeze({
      x0: frame.x, y0: frame.y, x1: frame.x + frame.w - 1, y1: frame.y + frame.h - 1,
    }),
    shadow: Object.freeze({
      x0: frame.x + 1, y: frame.y + frame.h, x1: frame.x + frame.w - 2,
    }),
    fill: [...COMMON_NOTICE_FILL],
    textPos: { ...COMMON_NOTICE_TEXT },
  });
}

/**
 * Synchronous paint of a describeCommonNoticeDraw plan: opaque fill,
 * black border, extra bottom line as one exact integer raster, then the
 * full original string drawn in black at the exact native pen
 * (120 - floor(nativeWidth/2), y 194) with the recovered bitmap font
 * (layout width 1000 semantics: single line, never wrapped/sliced).
 * The generic renderer centering (measure starting at 0) is NOT used
 * here: it shifts odd-advance strings one pixel right. Missing
 * font/art throws instead of guessing; the caller must keep the
 * previous frame and publish no receipt.
 * @param {any} renderer
 * @param {any} ops
 * @returns {void}
 */
export function paintCommonNotice(renderer, ops) {
  if (!renderer || !ops) throw new TypeError('native common notice: renderer/ops required');
  if (ops.kind !== 'native-common-notice') throw new TypeError('native common notice: ops required');
  const { ctx } = renderer;
  const { x, y, w, h } = ops.frame;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgb(221,223,218)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    // DM_DrawRectRGB subtracts 1: border x..x+w-1 / y..y+h-1.
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    // Separate extra line: all w-2 inclusive opaque black pixels
    // (x+1,y+h)..(x+w-2,y+h) as one exact integer raster.
    ctx.fillStyle = '#000';
    ctx.fillRect(ops.shadow.x0, ops.shadow.y, ops.shadow.x1 - ops.shadow.x0 + 1, 1);
    if (!renderer.font || typeof renderer.font.drawLine !== 'function') {
      throw new Error('native common notice: recovered bitmap font required');
    }
    renderer.font.drawLine(ctx, ops.text, commonNoticePenX(ops.text), ops.textPos.y, { color: '#000' });
  } finally {
    ctx.restore();
  }
}
