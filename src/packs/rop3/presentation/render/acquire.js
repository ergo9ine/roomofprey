// @ts-check
/* GAME-PACK 3 (RoP3) acquisition popup — EventMgr_setEvtPopup @0x42014 +
 *  EventMgr_drawEvtPopup @0x42368 (MenuFrame_DrawPopupY @0x784ec), pure.
 *  Replayed against the guest by tests/rop3-parity-acquire.test.js (vectors:
 *  tools/rop-audit/rop3-acquire-cpu.py, four types x two LCD sizes).
 *
 *  setEvtPopup(type, arg, item): +0x18 type, +0x19 arg (s8), +0x1a item,
 *  y0 = CY - 0x4a. One frame draws, in order:
 *    DM_FillRectAlphaRGB(0, 0, lcdW, lcdH, 30, 0x000000)      the 30 % dim
 *    MenuFrame_DrawPopupY(y0): GUI child 0x16 (W x H) four times, anchor 0x12,
 *      (CX - W/2, y0 + H/2) plain, (CX + W/2, same) H-mirror (mode 8),
 *      (CX - W/2, y0 + H + H/2) V-mirror (mode 4), (CX + W/2, same) rotated 180
 *    type 0 item:    Item_drawItemIcon(CX - 0x2d, y0 + 0x19, item, 100) — i/MGR_I child, anchor 0x12
 *    type 1 char:    GUI child 0x13 at (CX - 0x33, y0 + 0x11), anchor 9
 *    type 2 keyword: GUI child 0x14 at the same place
 *    type 3 profile: GUI child 0x13
 *    DM_FillRectRGB(CX - 0x16, y0 + 0xf, 2, 0x1d, 0x3b352c)  the divider
 *    name (white, outline 0x36342c) at (CX - 0xc, y0 + 0x10):
 *      0 ItemData_getName(item) | 1 getCharName(arg) | 2 getKeywordSubect(arg) |
 *      3 getCharName(arg / 10) + ':' at CX + 0x16 + getProfileSubect(arg) at CX + 0x1c
 *    t/T_GM[type + 11] in 0x3b352c at (CX - 0xd, y0 + 0x21) (HF_DrawText3)
 *    EventMgr_drawDnArrow(lcdW - 0x1d, y0 + 0x2a)
 */
export const ROP3_ACQUIRE = Object.freeze({
  dimPct: 30, frameChild: 0x16, charChild: 0x13, keywordChild: 0x14,
  barRgb: 0x3b352c, nameOutline: 0x36342c, textRgb: 0x3b352c, msgBase: 0xb,
});

/** The native call list (the guest's own shape) + the text draws. `names`
 *  resolves the strings: { item(id), char(id), keyword(id), profile(id),
 *  message(type) } — each may return null (then the text op is kept with
 *  text: null, so the placement is still checkable). */
export function describeRoP3AcquireDraw(/** @type {any} */ { type, arg = 0, item = 0, lcdW, lcdH, frameW = 120, frameH = 30, names = {} }) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) throw new RangeError('rop3 acquire: live lcd required');
  const A = ROP3_ACQUIRE;
  const CX = lcdW >> 1;
  const y0 = (lcdH >> 1) - 0x4a;
  const s8 = (/** @type {any} */ v) => (v << 24) >> 24;
  const calls = [['fillA', 0, 0, lcdW, lcdH, A.dimPct, 0], ...rop3PopupYFrameCalls(lcdW, y0, frameW, frameH)];
  if (type < 0 || type > 3) return { calls: [calls[0], ...calls.slice(1, 5)], texts: [] };
  if (type === 0) calls.push(['itemIcon', CX - 0x2d, y0 + 0x19, item & 0xff, 100]);
  else calls.push(['gbm', type === 2 ? A.keywordChild : A.charChild, CX - 0x33, y0 + 0x11, 9]);
  calls.push(['fill', CX - 0x16, y0 + 0xf, 2, 0x1d, A.barRgb]);
  /** @type {any[]} */ const texts = [];
  const resolve = (/** @type {any} */ n, /** @type {any} */ id) => {
    const f = names[n];
    if (typeof f !== 'function') return null;
    try { return f(id); } catch { return null; }
  };
  if (type === 3) {
    texts.push({ kind: 'outline', x: CX - 0xc, y: y0 + 0x10, text: resolve('char', Math.trunc(s8(arg) / 10)), outline: A.nameOutline });
    texts.push({ kind: 'outline', x: CX + 0x16, y: y0 + 0x10, text: ':', outline: A.nameOutline });
    texts.push({ kind: 'outline', x: CX + 0x1c, y: y0 + 0x10, text: resolve('profile', s8(arg)), outline: A.nameOutline });
  } else {
    const text = type === 0 ? resolve('item', item & 0xff) : (type === 1 ? resolve('char', s8(arg)) : resolve('keyword', arg & 0xff));
    texts.push({ kind: 'outline', x: CX - 0xc, y: y0 + 0x10, text, outline: A.nameOutline });
  }
  texts.push({ kind: 'text', x: CX - 0xd, y: y0 + 0x21, text: resolve('message', type + A.msgBase), rgb: A.textRgb });
  calls.push(['arrow', lcdW - 0x1d, y0 + 0x2a]);
  return { calls, texts, y0, CX };
}

/* MenuFrame_DrawPopupY @0x784ec at y0: GUI child 0x16 four times, anchor
 *  0x12 (plain / H-mirror / V-mirror / rotated 180) — the same frame
 *  drawEvtPopup and the op57 text popup use. */
export function rop3PopupYFrameCalls(/** @type {any} */ lcdW, /** @type {any} */ y0, /** @type {any} */ frameW = 120, /** @type {any} */ frameH = 30) {
  const CX = lcdW >> 1;
  const w2 = frameW >> 1;
  const h2 = frameH >> 1;
  return [
    ['gmEffect', CX - w2, y0 + h2, ROP3_ACQUIRE.frameChild, 0x10, 0],
    ['gmEffect', CX + w2, y0 + h2, ROP3_ACQUIRE.frameChild, 8, 0],
    ['gmEffect', CX - w2, y0 + frameH + h2, ROP3_ACQUIRE.frameChild, 4, 0],
    ['gmEffect', CX + w2, y0 + frameH + h2, ROP3_ACQUIRE.frameChild, 0x10, 180],
  ];
}

/* op57 EventMgr_setTextPopup @0x41b48 (title = +0x86, body = +0x88, mode 4):
 *  drawText case 4 @0x489d8 -> MenuFrame_DrawPopupY(CY - 0x4a), then
 *  drawTextFrame @0x47714-0x47848 — a 0x86 x 1 divider 0x3b352c at
 *  (CX - 0x42, y0 + 0x1e), the title (white) and the body (0xc6beaf) through
 *  HF_DrawItemTextOutlineH2 (outline 0x3b352c, centred on CX, width
 *  lcdW - 0x32, colour escapes drawn as glyphs) at y0 + 15 / y0 + 34 — never
 *  typed — and drawDnArrow(lcdW - 0x13, CY - 0x20) (the box measures nothing:
 *  +0x98 == +0x9c == 0). The first OK closes it (keyPressedInTextBox). */
export const ROP3_TEXT_POPUP = Object.freeze({ divider: 0x3b352c, outline: 0x3b352c, title: 0xffffff, body: 0xc6beaf });
export function describeRoP3TextPopupDraw(/** @type {any} */ { lcdW, lcdH, frameW = 120, frameH = 30, title = null, body = null }) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH)) throw new RangeError('rop3 text popup: live lcd required');
  const CX = lcdW >> 1;
  const CY = lcdH >> 1;
  const y0 = CY - 0x4a;
  const calls = [...rop3PopupYFrameCalls(lcdW, y0, frameW, frameH), ['fill', CX - 0x42, y0 + 0x1e, 0x86, 1, ROP3_TEXT_POPUP.divider], ['arrow', lcdW - 0x13, CY - 0x20]];
  const P = ROP3_TEXT_POPUP;
  const texts = [
    { kind: 'itemOutline', x: CX, y: y0 + 15, width: lcdW - 0x32, anchor: 1, rgb: P.title, outline: P.outline, text: title },
    { kind: 'itemOutline', x: CX, y: y0 + 15 + 0x13, width: lcdW - 0x32, anchor: 1, rgb: P.body, outline: P.outline, text: body },
  ];
  return { calls, texts, y0, CX };
}
