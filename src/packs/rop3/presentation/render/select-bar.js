// @ts-check
/* GAME-PACK 3 (RoP3) choice select — the NATIVE popup words, the row draw
 *  (EventMgr_drawSelect @0x491e0 -> EventMgr_drawSelectBar @0x42b54) and the
 *  touch rects (EventMgr_checkTouchSelect @0x41dc4), pure and browser-safe.
 *  Replayed against the guest itself by tests/rop3-parity-select.test.js
 *  (vectors: tools/rop-audit/rop3-select-cpu.py, every corpus select).
 *
 *  EventMgr_setSelect @0x430c8 leaves in _evtNtPopup:
 *    +0x00 cursor = ROW COUNT (no row highlighted: `moveq #2 / movne #3;
 *          strh r2,[r7]` @0x4328c-0x43298)        +0x02 rows (2|3)
 *    +0x0c x = (lcdW - 0xc1) >> 1 (@0x4329c)       +0x19 width 0xc1 = 193
 *    +0x0e y: op 87/88 lcdH - 0x79 (@0x432cc); op 90 showY + ((lcdH - 0x4b
 *          - contentH - showY) >> 1) (@0x4338c-0x433b8); op 89 the same + 0x10
 *          (@0x433e8); contentH = 12E - 15 + 8(E-1) + 5TL + HEIGHT_HAN*TL
 *          (@0x43230-0x43268), TL = sum of HF_GetLineCount(label, 164-0x1d)
 *          (getSelectBarLine(id, 0xa4) @0x43208), HEIGHT_HAN = 11.
 *    +0x1a timer seconds (0 -> -1), +0x1c close phase.
 *  Row draw (per row, y from +0x0e, then y += rowH + 8 @0x49374):
 *    rowH = L*11 + 11 + 5(L-1), L = HF_GetLineCount(label, w - 0x27)
 *    selected:   DM_FillRectBlendingAlphaRGB(x+5, y+5, w, rowH, 3, a2, 0xa69d90)
 *                Constant_fillBorderRect(x, y, w, rowH, 1, 0x5a554e, a1 ? 0x666058 : 0xa69d90, a2)
 *                MenuFrame_drawCMEff(_SprCMEff, 0, x+5, y-0x15, 0, 0x12)
 *                Constant_drawBorderRect(x+5, y+3, 0x11, 0x11, 2, 0x5b5b5b, a2)
 *                text (a2 != 0)
 *    unselected: DM_FillRectAlphaRGB(x, y, w, rowH, a3, 0x32302d)
 *                Constant_drawBorderRect(x+5, y+3, 0x11, 0x11, 2, 0x404040, a3)
 *                text (a3 != 0)
 *    text: HF_SetColor(0x48423f), HF_DrawText2(x+0x1d, y+6, w-0x27, label)
 *    (a1, a2, a3) = phase 1..7 ? table @0x9fd90/@0x9fd98/@0x9fda0 : (0, 100, 100)
 *  STimer (only while +0x1a > 0): EventMgr_drawSTimer(CX - 0x3b, y after rows).
 *  Touch rects: (x, y_i, w, L*11 + 11 + 5(L-1)) with L at w - 0x1d, inclusive
 *  edges (MainFrame_isPointInZone @0x6dd80), y += h + 8; a tap on another row
 *  moves the cursor (strhne @0x41f10), on the cursor row posts OK (-5).
 */
import { rop3Cells, rop3NativeLineCount } from './textbox.js';
import { rop3STimerSeconds } from '../../domain/select-timer.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';
import { blitRop3Image } from './rop3-draw.js';

/** Resolve a policy passed directly or as { policy } wrapper. */
function selectPolicyFrom(/** @type {any} */ arg) {
  if (arg && typeof arg === 'object' && !(typeof arg.isEnabled === 'function') && ('policy' in arg)) return arg.policy ?? null;
  return arg ?? null;
}

export const /** @type {any} */ ROP3_SELECT_BAR = Object.freeze({
  width: 0xc1, hanHeight: 11, rowBase: 0xb, rowGap: 8,
  touchWrapSub: 0x1d, drawWrapSub: 0x27, measureWidth: 0xa4,
  colors: Object.freeze({
    shadow: 0xa69d90, border: 0x5a554e, fill: 0xa69d90, fillBlink: 0x666058,
    checkSel: 0x5b5b5b, row: 0x32302d, checkRow: 0x404040, text: 0x48423f,
  }),
  // close-fade bytes (phase 1..7) @0x9fd90 / @0x9fd98 / @0x9fda0
  fade: Object.freeze({
    a1: Object.freeze([1, 0, 1, 0, 0, 0, 0]),
    a2: Object.freeze([100, 100, 100, 100, 100, 50, 0]),
    a3: Object.freeze([100, 100, 100, 50, 0, 0, 0]),
  }),
});

const s16 = (/** @type {any} */ v) => ((v | 0) << 16) >> 16;

/* Rows of an op (2 for 88/90, 3 for 87/89 — @0x430cc-0x430fc). */
export function rop3SelectRows(/** @type {any} */ op) {
  if (op === 87 || op === 89) return 3;
  if (op === 88 || op === 90) return 2;
  throw new RangeError(`rop3 select: op ${String(op)} is not a select (87..90)`);
}

const lineCount = (/** @type {any} */ label, /** @type {any} */ width) => rop3NativeLineCount(rop3Cells(label), width);
const rowHeight = (/** @type {any} */ lines) => lines * ROP3_SELECT_BAR.hanHeight + ROP3_SELECT_BAR.rowBase + 5 * (lines - 1);

/** The _evtNtPopup words EventMgr_setSelect leaves (live lcd, showY = Map_getShowY). */
export function rop3SelectPopup(/** @type {any} */ { op, labels, lcdW, lcdH, showY = null, policy = null }, /** @type {any} */ policyArg = null) {
  const rows = rop3SelectRows(op);
  if (!Array.isArray(labels) || labels.length !== rows) throw new RangeError(`rop3 select: op ${op} needs ${rows} labels`);
  const B = ROP3_SELECT_BAR;
  const effPolicy = policyArg !== null && policyArg !== undefined ? selectPolicyFrom(policyArg) : policy;
  const x = s16((lcdW - B.width) >> 1);
  let y;
  if (op === 87 || op === 88) y = s16(lcdH - 0x79);
  else {
    if (!Number.isInteger(showY)) throw new RangeError('rop3 select: ops 89/90 centre on the live Map_getShowY');
    const fixed = applyRoP3Patch(effPolicy, 'ROP3-B31', 'selectbar:uniformWrapWidth', { op });
    const wrapW = fixed ? B.width - B.drawWrapSub : B.measureWidth - B.touchWrapSub;
    const TL = labels.reduce((/** @type {any} */ n, /** @type {any} */ l) => n + lineCount(l, wrapW), 0);
    const contentH = s16(12 * rows - 15 + 8 * (rows - 1) + 5 * TL + B.hanHeight * TL);
    const base = s16(lcdH - 0x4b - contentH - showY) >> 1;
    y = s16(showY + (op === 89 ? 0x10 : 0) + base);
  }
  return { op, rows, x, y, width: B.width, cursorNone: rows };
}

/** checkTouchSelect rects (inclusive edges). */
export function rop3SelectTouchRects(/** @type {any} */ popup, /** @type {any} */ labels, /** @type {any} */ policy = null) {
  const B = ROP3_SELECT_BAR;
  const effPolicy = selectPolicyFrom(policy);
  const fixed = applyRoP3Patch(effPolicy, 'ROP3-B31', 'selectbar:uniformWrapWidth', { popupWidth: popup.width });
  const wrapW = popup.width - (fixed ? B.drawWrapSub : B.touchWrapSub);
  const /** @type {any} */ out = [];
  let y = popup.y;
  labels.forEach((/** @type {any} */ label, /** @type {any} */ i) => {
    const h = rowHeight(lineCount(label, wrapW));
    out.push({ i, x: popup.x, y, w: popup.width, h });
    y = s16(y + h + B.rowGap);
  });
  return out;
}

/** EventMgr_checkTouchSelect: { cursor, ok } after one tap at (px, py). */
export function rop3SelectTouch(/** @type {any} */ popup, /** @type {any} */ labels, /** @type {any} */ cursor, /** @type {any} */ px, /** @type {any} */ py, /** @type {any} */ policy = null) {
  for (const r of rop3SelectTouchRects(popup, labels, policy)) {
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return r.i === cursor ? { cursor, ok: true } : { cursor: r.i, ok: false };
    }
  }
  return { cursor, ok: false };
}

/** The drawSelect call list for one frame, in the guest's own call shape:
 *  ['blendA', x, y, w, h, mode, alpha, rgb] / ['fillA', x, y, w, h, alpha, rgb]
 *  / ['cmEff', slot, x, y, dir, flags] / ['stimer', x, y], plus the text
 *  draws { x, y, width, label, rgb } (HF_DrawText2, anchor 0). */
export function rop3SelectDrawPlan(/** @type {any} */ popup, /** @type {any} */ labels, /** @type {any} */ { cursor, phase = 0, timerSeconds = -1, timer = null, CX, policy = null }) {
  const B = ROP3_SELECT_BAR;
  const C = B.colors;
  // Draw already uses w - 0x27 (154px); patched setSelect/touch match it.
  void selectPolicyFrom(policy);
  // EventMgr_drawSelect @0x491f8-0x49200: close phase 8 branches straight to
  // 0x49450, which calls closeEvtPopup, clears the battle-select byte +0x75
  // and returns WITHOUT a row, checkbox, label or STimer draw.
  if (phase === 8) return { calls: [], texts: [], rows: [], endY: popup.y, stimer: null };
  const inFade = phase >= 1 && phase <= 7;
  const a1 = inFade ? B.fade.a1[phase - 1] : 0;
  const a2 = inFade ? B.fade.a2[phase - 1] : 100;
  const a3 = inFade ? B.fade.a3[phase - 1] : 100;
  const /** @type {any} */ calls = [];
  const /** @type {any} */ texts = [];
  const /** @type {any} */ rows = [];
  const fillA = (/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ alpha, /** @type {any} */ rgb) => calls.push(['fillA', x, y, w, h, alpha & 0xff, rgb]);
  /**
   * @param {any} x
   * @param {any} y
   * @param {any} w
   * @param {any} h
   * @param {any} t
   * @param {any} rgb
   * @param {any} pct
   */
  const borderRect = (x, y, w, h, t, rgb, pct) => {
    fillA(x, y, w, t, pct, rgb);
    fillA(x, y + t, t, h - t, pct, rgb);
    fillA(x + w - t, y + t, t, h - t, pct, rgb);
    fillA(x + t, y + h - t, w - 2 * t, t, pct, rgb);
  };
  let y = popup.y;
  const { x, width: w } = popup;
  labels.forEach((/** @type {any} */ label, /** @type {any} */ i) => {
    const h = rowHeight(lineCount(label, w - B.drawWrapSub));
    const sel = i === cursor;
    rows.push({ i, x, y, w, h, selected: sel });
    if (sel) {
      calls.push(['blendA', x + 5, y + 5, w, h, 3, a2 & 0xff, C.shadow]);
      borderRect(x, y, w, h, 1, C.border, a2);
      fillA(x + 1, y + 1, w - 2, h - 2, a2, a1 === 0 ? C.fill : C.fillBlink);
      calls.push(['cmEff', 0, s16(x + 5), s16(y - 0x15), 0, 0x12]);
      borderRect(s16(x + 5), s16(y + 3), 0x11, 0x11, 2, C.checkSel, a2);
      if ((a2 << 24 >> 24) !== 0) texts.push({ x: x + 0x1d, y: y + 6, width: w - B.drawWrapSub, label, rgb: C.text });
    } else {
      fillA(x, y, w, h, a3, C.row);
      borderRect(s16(x + 5), s16(y + 3), 0x11, 0x11, 2, C.checkRow, a3);
      if ((a3 << 24 >> 24) !== 0) texts.push({ x: x + 0x1d, y: y + 6, width: w - B.drawWrapSub, label, rgb: C.text });
    }
    y = s16(y + h + B.rowGap);
  });
  // drawSelect @0x49390: EventMgr_drawSTimer(CX - 0x3b, y) while the armed
  // _evtNtPopup +0x1a seconds > 0. With the live `timer` state the native
  // call list is emitted (rop3STimerDraw); without it the legacy marker.
  let stimer = null;
  if (timer && timer.totalSec > 0) {
    stimer = rop3STimerDraw({ ...timer, x: s16(CX - 0x3b), y, closePhase: phase });
    calls.push(...stimer.calls);
  } else if (timerSeconds > 0) calls.push(['stimer', s16(CX - 0x3b), y]);
  return { calls, texts, rows, endY: y, stimer };
}

/* EventMgr_drawSTimer @0x48d64 (Unicorn-replayed by
 *  tests/rop3-parity-select.test.js, tools/rop-audit/rop3-stimer-cpu.py). */
export const /** @type {any} */ ROP3_STIMER = Object.freeze({
  image: 'i/IMG_STIMER', // GM_LoadImage @0x42a64 into +0x458 (80x11: ten 8-px digits)
  frame: Object.freeze({ w: 0x76, h: 0xf, rgb: 0x45423c, line: 0x9c9488, pct: 100 }), // MenuFrame_drawRoundLineRect @0x48f44
  shade: Object.freeze({ dx: 2, dy: 0xf, w: 0x72, h: 2, level: 3, rgb: 0x847c74 }), // DM_FillRectBlendingRGB @0x48f80
  bar: Object.freeze({ dx: 5, dy: 5, w: 0x57, h: 5, back: 0x847c74, fill: 0x32302d }), // DM_FillRectRGB @0x48fec / @0x49030
  digits: Object.freeze({ dx: 0x62, dy: 2 }), // GM_DrawEffectClip @0x49108 / @0x491b0 (anchor 9)
});

/** One drawSTimer frame: { calls, seconds, timeout }. `show` = +0x451 (op89/90
 *  operand 1 == 1; ops 87/88 run the clock unshown), `loaded` = the image's
 *  +0x460 data word, `totalSec` = _evtNtPopup +0x1a, `closePhase` = +0x1c
 *  (EventMgr_setSelectOkKey only while it is 0). */
export function rop3STimerDraw(/** @type {any} */ { x, y, limitMs, elapsedMs, totalSec, show = 1, loaded = true, closePhase = 0, digitW = 8, digitH = 11 }) {
  const T = ROP3_STIMER;
  const seconds = rop3STimerSeconds(limitMs, elapsedMs);
  const /** @type {any} */ calls = [];
  if (show && loaded) {
    calls.push(['round', x, y, T.frame.w, T.frame.h, T.frame.rgb, T.frame.line, T.frame.pct]);
    calls.push(['blend', x + T.shade.dx, y + T.shade.dy, T.shade.w, T.shade.h, T.shade.level, T.shade.rgb]);
    calls.push(['fill', x + T.bar.dx, y + T.bar.dy, T.bar.w, T.bar.h, T.bar.back]);
    const total = s16(totalSec);
    calls.push(['fill', x + T.bar.dx, y + T.bar.dy, total === 0 ? 0 : Math.trunc((seconds * T.bar.w) / total), T.bar.h, T.bar.fill]);
    const tens = Math.trunc(seconds / 10);
    const ones = seconds - tens * 10;
    const dx = s16(x + 5 + 0x5d);
    calls.push(['clip', dx, y + T.digits.dy, digitW, digitH, tens * digitW, 0, 0x10, 0, 0xff, 9]);
    calls.push(['clip', s16(dx + digitW - 1), y + T.digits.dy, digitW, digitH, ones * digitW, 0, 0x10, 0, 0xff, 9]);
  }
  const timeout = s16(seconds) <= 0 && closePhase === 0;
  if (timeout) calls.push(['timeout']);
  return { calls, seconds, timeout };
}

/** MenuFrame_drawCMEff check sprite of a 'cmEff' call (audit.cmEff). */
function paintRoP3SelectCmEff(/** @type {any} */ ctx, /** @type {any} */ assets, /** @type {any} */ c, /** @type {any} */ plan, /** @type {any} */ audit) {
  if (typeof assets.cmEff === 'function') {
    const cm = assets.cmEff(ctx, { slot: c[1], x: c[2], y: c[3], dir: c[4], flags: c[5], advance: plan.advance ?? true });
    audit.cmEff = 'drawn';
    // the drawn motion/cell (SP_drawSprite return), published alongside the
    // call list so a host lane can observe the check sprite's live state
    if (cm && Number.isInteger(cm.action) && Number.isInteger(cm.cell)) audit.cmEffState = { action: cm.action, cell: cm.cell };
  } else audit.cmEff = 'refused: s/SPR_CM_EFF sprite drawer not supplied by the host';
}

/** HF glyph texts of a plan; returns how many labels were drawn. */
function paintRoP3SelectTexts(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets, /** @type {any} */ prims) {
  const { drawGlyph, cells, walk, css } = prims;
  const font = assets.font?.font ?? assets.font ?? null;
  if (!font || typeof font.glyphForChar !== 'function') return 0;
  let texts = 0;
  for (const t of plan.texts) {
    const hex = `#${t.rgb.toString(16).padStart(6, '0')}`;
    // Choice option labels use HF_DrawText2/3 (@0x42df4 -> @0x68b8c -> @0x68ac0 -> @0x67d78),
    // which never treats PanicR tokens (pause/look/speed) as controls.
    for (const g of walk(cells(t.label), { x: t.x, y: t.y, width: t.width, pauseSkip: 0x7f, baseColor: hex, panicControls: false }).glyphs) drawGlyph(ctx, font, g.char, g.x, g.y, css(g.color));
    texts += 1;
  }
  return texts;
}

/* Execute a drawSelect plan on a 2D context through the pack-3 565
 *  primitives (DM_FillRectBlendingAlphaRGB @0x39570, DM_FillRectAlphaRGB
 *  @0x39260) and the HF glyphs. `assets.font` = the RoP3 bitmap font
 *  (createBitmapFont over font-glyphs.json); `assets.cmEff(ctx, op)` draws
 *  the MenuFrame_drawCMEff check sprite when the host supplies one; the
 *  STimer (EventMgr_drawSTimer @0x48d64) runs through prims.roundLineRect /
 *  dmFillRectBlendingRGB3 / dmFillRectRGB and `assets.stimerImage`
 *  (i/IMG_STIMER, GM_DrawEffectClip anchor 9). */
export function paintRoP3SelectBar(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets = {}, /** @type {any} */ prims) {
  const { dmFillRectBlendingAlphaRGB3, dmFillRectAlphaRGB } = prims;
  const /** @type {any} */ audit = { fills: 0, blends: 0, texts: 0, cmEff: null, stimer: null };
  for (const c of plan.calls) {
    switch (c[0]) {
      case 'blendA': dmFillRectBlendingAlphaRGB3(ctx, c[1], c[2], c[3], c[4], c[5], c[6], c[7]); audit.blends += 1; break;
      case 'fillA': dmFillRectAlphaRGB(ctx, c[1], c[2], c[3], c[4], c[5], c[6]); audit.fills += 1; break;
      case 'cmEff': paintRoP3SelectCmEff(ctx, assets, c, plan, audit); break;
      case 'stimer': audit.stimer = 'refused: no live timer state (EventMgr_drawSTimer @0x48d64 needs limit/elapsed)'; break;
      case 'round': if (prims.roundLineRect) prims.roundLineRect(ctx, c[1], c[2], c[3], c[4], c[5], c[6], c[7]); audit.stimer = 'drawn'; break;
      case 'blend': if (prims.dmFillRectBlendingRGB3) prims.dmFillRectBlendingRGB3(ctx, c[1], c[2], c[3], c[4], c[5], c[6]); break;
      case 'fill': if (prims.dmFillRectRGB) prims.dmFillRectRGB(ctx, c[1], c[2], c[3], c[4], c[5]); break;
      case 'clip': {
        const img = assets.stimerImage ?? null;
        if (img) blitRop3Image(ctx, img, c[1], c[2], { sx: c[5], sy: c[6], sw: c[3], sh: c[4], dw: c[3], dh: c[4] }); // anchor 9 = top-left
        else audit.stimer = 'refused: i/IMG_STIMER not supplied by the host';
        break;
      }
      default: break;
    }
  }
  audit.texts += paintRoP3SelectTexts(ctx, plan, assets, prims);
  return audit;
}
