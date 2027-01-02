// @ts-check
/* RoP2 world-quicksave RASTER popup (audit F1 p2c-world-quicksave-no-modal,
 *  deferred 2 — applied by job P2-F5).
 *
 *  The WORLD QuikSave path (QuikSave_OnMsgOpen @0x45b08 on a room-idle
 *  GameFrame) raises the stock MenuFrame popup: `mov r0,#0; mov r1,#0xe;
 *  mov r2,#0x50; bl #0x61424` (@0x45b34-@0x45b40) — MenuFrame_setPopupMsg
 *  (bank 0 = t/T_SYS, id 14 '저장중', frame width 0x50). Then
 *  `mov r0,#1; bl #0x42f98` (@0x45b44/@0x45b48) is GameFrame_PlaytimePause(1)
 *  (playtime frozen while the modal owns the frame) and @0x45b90/@0x45b9c
 *  post the QuikSave frame handler. SysMenu_ProcessSave @0x46514 swaps the
 *  word to id 15 '저장완료' on the saving -> done step.
 *
 *  Geometry is setFramePopupList @0x613ac on the LIVE _lcdG words
 *  (`ldrsh [ip,#0x4e]` @0x613f4 / `[ip,#0x4c]` @0x613fc — never a baked
 *  240/400): h = 15*rows + 4 = 19 for the 1-row setMenu(1,1,1)
 *  (@0x613c4-@0x613e0), x = (lcdW - width) >> 1 (@0x61404), y = (lcdH - h) >> 1
 *  (@0x6140c), then setMenuXY @0x613a0 stashes them. [0x1c] holds the frame
 *  WIDTH (the active latch: drawPopupMsg @0x62fe8 and keyPressPopupMsg
 *  @0x614c8 both gate on [0x1c] > 0 — there is NO frame-countdown auto-close;
 *  the popup stands until QuikSave_KeyPressed @0x45a8c ACKS on the 완료
 *  frame, which the F1 host state machine models). Body text: HF_SetColor(0)
 *  @0x63000 = #ffffff, draw y = stashed y + 4 (@0x6301c), HF_DrawTextAnchorH
 *  mode 1 (centre) at x = live lcdW @0x63020/@0x63068 with strWidth 1000
 *  (@0x6302c). The frame fill is the shared popup frame (MenuFrame_DrawFrame
 *  @0x62784): the ROP2_POPUP_BANDS rows at alpha 80 % (0x50 PERCENT).
 *
 *  The ops ride the SHARED secondary painter (`popup-frame` + `text` kinds —
 *  paintRoP2SecondaryPlan), so the raster is byte-identical to the GMenu save
 *  popup the same native call produces.
 */
import { paintRoP2SecondaryPlan } from './secondary.js';
import { rope2TextWidth } from './text.js';

/* setFramePopupList @0x613c4-@0x613e0: h = 11*rows + 4*rows + 4 (HEIGHT_HAN
 *  11 @0x55360; rows = setMenu [2] = 1 for the 1-line msg). */
export const ROP2_WORLD_SAVE_POPUP = Object.freeze({
  width: 0x50, // QuikSave_OnMsgOpen mov r2,#0x50 @0x45b3c
  rows: 1,
  lineStride: 15, // the FRAME-STASH height formula (15L+4; the drawn row step is 16 @0x55360 — F2)
  alphaPct: 80, // @0x62784 fill — 0x50 as a PERCENT (secondary.js rule)
  textColor: '#ffffff', // HF_SetColor(0) @0x63000
  textStrWidth: 1000, // @0x6302c
  busyId: 0x0e, // T_SYS[14] '저장중'
  doneId: 0x0f, // T_SYS[15] '저장완료'
});

/** Live-word popup rect (never baked): (x,y,width,15*rows+4) centred on the
 *  LCD, exactly 0x613e8-0x6140c.
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {number} [rows]
 * @returns {{x: number, y: number, w: number, h: number}}
 */
export function rop2WorldSavePopupGeom(lcdW, lcdH, rows = ROP2_WORLD_SAVE_POPUP.rows) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 world save popup: live lcd words required, got ${String(lcdW)}x${String(lcdH)}`);
  }
  if (!Number.isInteger(rows) || rows < 1) throw new RangeError(`rop2 world save popup: rows ${rows}`);
  const h = ROP2_WORLD_SAVE_POPUP.lineStride * rows + 4;
  return Object.freeze({
    x: (lcdW - ROP2_WORLD_SAVE_POPUP.width) >> 1, // @0x61404
    y: (lcdH - h) >> 1, // @0x6140c
    w: ROP2_WORLD_SAVE_POPUP.width,
    h,
  });
}

/** QuikSave_Render 0x46618-0x46648 frame geometry: (0, CY-23, lcdW, 40).
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {{x: number, y: number, w: number, h: number, style: number, alphaPct: number}}
 */
export function rop2WorldSaveBannerGeom(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 world save banner: live lcd words required, got ${String(lcdW)}x${String(lcdH)}`);
  }
  return Object.freeze({
    x: 0,
    y: (lcdH >> 1) - 23, // CY - 23 @0x46634
    w: lcdW,
    h: 40,               // 0x28 @0x4661c
    style: 1,
    alphaPct: 80,        // 0x50 @0x4663c
  });
}

/** Freeze the 2-op plan (popup-frame + centred text) for one popup word.
 *  `blankText`: the closed collection wrapper paints the frame with NO glyph
 *  op. Native: QuikSave_KeyPressed 0x45ae0 -> MenuFrame_keyPressPopupMsg(-5)
 *  0x45acc -> MenuFrame_closePopupList 0x6148c writes bank/id -1; the
 *  still-running QuikSave_Render tail (0x46648/0x46650) calls
 *  MenuFrame_drawPopupOnlyMsg 0x62f58, whose Text_getText(-1,-1) 0x75c48
 *  reads the word before _iIDTextArray and resolves guest 0x464c (bytes
 *  cb 03 00 00). HF_DrawTextAnchorH2 0x5584c treats cb03 as a CP949 pair:
 *  index = 94*(0xcb-0xb0) + (0x03-0xa1) = 2380, byte offset 4760 — 60 bytes
 *  past the 4700-byte t/HIT bank, into the retained _itemMenu+8 word (0
 *  after ItemMenu_extern_init). j=0 selects HFK component cell 0 (all-zero
 *  rows), so the closed wrapper paints its banner and zero glyph pixels.
 * @param {{text?: string, lcdW?: number, lcdH?: number, id?: any, blankText?: boolean}} text
 * @returns {{kind: string, id: any, width: number, frame: {x: number, y: number, w: number, h: number, style: number, alphaPct: number}, msgElem: {x: number, y: number, w: number, h: number}, draws: ReadonlyArray<Record<string, any>>}}
 */
export function describeRoP2WorldSavePopupDraw({ text, lcdW, lcdH, id = null, blankText = false } = {}) {
  if (typeof text !== 'string' || (text.length === 0 && !blankText)) throw new Error('rop2 world save popup: text required');
  const w = Number.isInteger(lcdW) ? /** @type {number} */ (lcdW) : 0;
  const h = Number.isInteger(lcdH) ? /** @type {number} */ (lcdH) : 0;
  const msgElem = rop2WorldSavePopupGeom(w, h);
  const banner = rop2WorldSaveBannerGeom(w, h);
  const draws = /** @type {Array<Record<string, any>>} */ ([
    Object.freeze({ kind: 'popup-frame', x: banner.x, y: banner.y, w: banner.w, h: banner.h, style: banner.style, alphaPct: banner.alphaPct }),
  ]);
  if (!blankText) {
    draws.push(Object.freeze({
      kind: 'text', x: w >> 1, y: msgElem.y + 4, color: ROP2_WORLD_SAVE_POPUP.textColor,
      mode: 'center', strWidth: ROP2_WORLD_SAVE_POPUP.textStrWidth, text,
    }));
  }
  return Object.freeze({
    kind: 'rop2-world-save-popup', id, width: banner.w, frame: banner, msgElem,
    draws: Object.freeze(draws),
  });
}

/** Paint the popup over the CURRENT room canvas content (Map_drawGame runs
 *  under the element: the room stands behind the box). Returns the secondary
 *  painter's audit. Fail-closed: empty text never paints a box unless the
 *  native closed-wrapper state (`blankText`) owns the frame.
 * @param {Record<string, any>} ctx
 * @param {{text?: string, id?: any, blankText?: boolean}} text
 * @param {Record<string, any>} [assets]
 * @param {number} [lcdW]
 * @param {number} [lcdH]
 * @returns {{skipped: string | null, geom?: {x: number, y: number, w: number, h: number}, textWidth?: number, audit?: any}}
 */
export function paintRoP2WorldSavePopup(ctx, { text, id = null, blankText = false } = {}, assets = {}, lcdW = ctx.canvas?.width, lcdH = ctx.canvas?.height) {
  if (typeof text !== 'string' || (text.length === 0 && !blankText)) return { skipped: 'no-text', audit: [] };
  const plan = describeRoP2WorldSavePopupDraw({ text: blankText ? '' : text, id, lcdW, lcdH, blankText });
  const audit = paintRoP2SecondaryPlan(ctx, plan, assets);
  return { skipped: null, geom: { x: plan.frame.x, y: plan.frame.y, w: plan.frame.w, h: plan.frame.h }, textWidth: rope2TextWidth(text), audit };
}
