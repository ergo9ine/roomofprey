// @ts-check
/* Pack-2 op38 close-up illustration (EventMgr_drawCloseUp @0x3c0b8).
 *
 * The op38 arm of EventMgr_setTextScript @0x3e4ec loads u8(op[0]) into slot 1
 * (`mov r1,#1 @0x3e4f0`, `ldrb r0,[r4,#0xe] @0x3e4f4`, `bl loadImage @0x3e4f8`):
 * EventMgr_loadImage @0x3e358 sprintf's "ic/IMG_CU_%02d" ("%s%02d" @0x85e20 +
 * "ic/IMG_CU_" @0x86040) into em+0x374. EventMgr_Render's talk path routes
 * opcode 0x26 through drawCloseUp BEFORE drawText (`cmp #0x26 @0x3fdec`, `beq
 * @0x3fdf0`, `bl drawCloseUp @0x3fdfc`, `bl drawText @0x3fe00`).
 *
 * drawCloseUp no-ops when [em,#0x37c] == 0 (no image, no wash either), else
 * paints DM_FillRectAlphaRGB(fb, 0, 0, lcdW, lcdH, 0x50, 0) — the fullscreen
 * 80% black wash — and a GM_DrawEffect of the image at x = (lcdW-imgW)>>1
 * (ASR @0x3c17c) and y = CY-((imgH+74)>>1) (LSR @0x3c124, +0x4a @0x3c10c),
 * mirror 0x10 / rot 0 / 100/100 / blend 0 / alpha BYTE 0xff / q 5 / anchor 9:
 * a plain opaque top-left blit. imgW/imgH are the loaded image's u16 dims
 * (em+0x376/+0x378); CY is s16 _lcdG[0x4a] (lcdH>>1, as the face painter).
 * EventMgr_initTextBox frees slot 1 (@0x3a3c0), so the art lives exactly
 * while the op38 box is up — the callers gate on the live dialogue object,
 * which dies on every close path (OK/dwell/skip/event-end).
 */
import { dmFillRectAlphaRGB } from './prim565.js';
import { blitRop2Image } from './rop2-draw.js';

/* The close-up record prefix (@0x86040), formatted with "%s%02d" (@0x85e20). */
export const ROP2_CLOSEUP_PREFIX = 'ic/IMG_CU_';

/** `ic/IMG_CU_%02d` — the record EventMgr_loadImage names for the image id.
 * @param {number} id
 * @returns {string}
 */
export function rop2CloseUpRecordName(id) {
  return `${ROP2_CLOSEUP_PREFIX}${String(id & 0xff).padStart(2, '0')}`;
}

/** The drawCloseUp top-left: x = (lcdW-imgW)>>1 (ASR 0x3c17c),
 *  y = CY-((imgH+74)>>1) (LSR 0x3c124), CY = lcdH>>1 (_lcdG[0x4a]).
 *  113x113 art 240x400 lands at (63,107).
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {number} imgW
 * @param {number} imgH
 * @returns {{x: number, y: number}}
 */
export function rop2CloseUpOrigin(lcdW, lcdH, imgW, imgH) {
  const x = ((lcdW | 0) - (imgW | 0)) >> 1; // ASR, like @0x3c17c
  const y = ((lcdH | 0) >> 1) - ((((imgH | 0) + 0x4a) >>> 1)); // LSR, like @0x3c124
  return { x, y };
}

/** Paint the wash + art exactly as drawCloseUp does (wash first, then the
 *  opaque blit at the native origin). `img` null = the [em,#0x37c] guard:
 *  paint nothing at all. Returns the painted rect, or null when guarded.
 * @param {Record<string, any>} ctx
 * @param {{width: number, height: number} | null} img
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {{x: number, y: number, w: number, h: number} | null}
 */
export function paintRoP2CloseUp(ctx, img, lcdW, lcdH) {
  if (!img) return null;
  const w = img.width | 0;
  const h = img.height | 0;
  const { x, y } = rop2CloseUpOrigin(lcdW, lcdH, w, h);
  dmFillRectAlphaRGB(ctx, 0, 0, lcdW | 0, lcdH | 0, 0x50, 0);
  blitRop2Image(ctx, img, Math.round(x), Math.round(y));
  return { x, y, w, h };
}
