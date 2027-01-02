// @ts-check
/* GAME-PACK 3 (RoP3) popup layer — the Yes/No CONFIRM as a two-state CURSOR
 *  plus the plain MESSAGE popup. Fork of the popup half of
 *  src/ui/rop2/menu.js (~90% reusable per the spec). What RoP3 changes is the
 *  SOURCE of the hit rects and the message ids:
 *
 *   - the rects are NO LONGER hardcoded — they come from the td/ data bank via
 *     src/resources/rop3/touch-layout.js. The Yes/No pair lives on
 *     td/T_D_MM PAGE 0 (spec step 8): act 15000 -> left side abs
 *     (48,273)-(107,306), act 15001 -> right side abs (131,273)-(190,306),
 *     both on a page whose header is flags 0x5 (origin (120,200)). act 15000
 *     on OTHER confirm pages is the -16 (CANCEL) hit.
 *   - the labels are t/T_SYS 0 '예' / 1 '아니오'; the message popups are the
 *     t/T_SYS 0x10..0x14 save set (Text bank 0).
 *
 *  THE CURSOR MODEL IS THE RoP2 TRAP RoP3 REPEATS (MainMenu_checkTouchPoint
 *  @0x70bf0, QuitMenu_checkTouchPoint @0x6f6ac, StartMenuCommon_checkTouchPoint
 *  @0x8c268 — the same `cmp r1,r3 / bne set-curSel / mvn OK` shape): tapping
 *  the side that is ALREADY selected RESOLVES (key -5); tapping the OTHER side
 *  only MOVES the selection. A naive "tapping 아니오 cancels" implementation
 *  passes on the second tap but is WRONG on the first.
 *
 *  The message popup is a DIFFERENT object (MenuFrame_setPopupMsg @0x7750c +
 *  MenuFrame_keyPressPopupMsg @0x7759c): it SWALLOWS every key while open and
 *  closes ONLY on OK (-5 / 0x35) via closePopupList.
 */

import { ROP3_KEYS, isOkKey, isCancelKey, cursorTapOutcome } from './frames.js';
import { hasFbBlit, blitRop3Image } from '../render/index.js';

/** Text bank 0 (t/T_SYS) ids the popups use. */
export const ROP3_POPUP_MSG = Object.freeze({
  YES: 0, NO: 1,
  CANCEL: 0x1a, CONFIRM: 0x1b, // 확인 / 취소 (t/T_SYS)
  SAVING: 0x10, SAVED: 0x11,
  COLLECTING: 0x12, COLLECTED: 0x13,
  NO_SAVE_SPECIAL: 0x14, // 특전 루트에서는 저장 불가
});

/** td/T_D_MM page-0 act -> which side of the confirm the tap resolved on.
 *  act 15000 -> side 0 (LEFT, 예), act 15001 -> side 1 (RIGHT, 아니오).
 *  Page 0 is the SurveyMain prompt page; the TITLE confirmations attach other
 *  pages (CONFIRM_PAGE) whose acts follow confirmActFromPage. */
export const YESNO_ACT_SIDE = Object.freeze({ 15000: 0, 15001: 1 });

/* [S15-02] The td/T_D_MM page each title confirmation attaches in its
 *  OnMsgOpen (`stuSetPage`): ContinueMenu @0x8c4c0 page 8, GameInit @0x8c428
 *  page 8, RestartMenu @0x8c5f0 page 5, RestartQ @0x8c558 page 6. Page 0 is
 *  NOT one of them (its acts are the survey prompt's). */
export const CONFIRM_PAGE = Object.freeze({ continue: 8, gameinit: 8, restart: 5, restartQ: 6 });

/* [S15-02] `StartMenuCommon_checkTouchPoint` @0x8c268 on the confirm pages:
 *  act 15000 is the back zone -> MainFrame_KeyPressed(-16) @0x8c324-@0x8c328;
 *  acts 15001/15002 are the LEFT(예)/RIGHT(아니오) sides of the two-state
 *  _isYesNoLSel cursor (0x8c2b0-0x8c31c: same side -> -5, other -> move).
 *  Returns { cancel:true } | { side:0|1 } | null. */
/**
 * @param {any} act
 * @returns {any}
 */
export function confirmActFromPage(act) {
  if (act === 15000) return { cancel: true };
  if (act === 15001) return { side: 0 };
  if (act === 15002) return { side: 1 };
  return null;
}

/** Which side a raw (x,y) tap lands on using the decoded page-0 zones, so a
 *  surface never hardcodes the (48,273).. numbers — they come from the bank.
 *  Returns 0 (left) / 1 (right) / 'cancel' / -1 (miss). Half-open upper bounds, per td/. */
/**
 * @param {any} page0
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
export function yesNoSideFromTap(page0, x, y) {
  const hit = hitZoneAbs(page0, x, y);
  if (!hit) return -1;
  const has15002 = page0?.zones?.some?.((/** @type {any} */ z) => z.act === 15002);
  if (has15002) {
    if (hit.act === 15000) return 'cancel';
    if (hit.act === 15001) return 0;
    if (hit.act === 15002) return 1;
    return -1;
  }
  return /** @type {any} */ (YESNO_ACT_SIDE)[hit.act] ?? -1;
}
/**
 * @param {any} page
 * @param {any} x
 * @param {any} y
 * @returns {any}
 */
function hitZoneAbs(page, x, y) {
  const lx = x - page.originX;
  const ly = y - page.originY;
  for (const z of page.zones) {
    if (z.x1 <= lx && lx < z.x2 && z.y1 <= ly && ly < z.y2) return z;
  }
  return null;
}

/* ============================ Yes/No cursor ============================== */
/* One Yes/No confirm. `isYesNoLSel` mirrors _isYesNoLSel @0xbe340: 1 = LEFT
 *  (예) selected, 0 = RIGHT (아니오) selected — a TWO-STATE boolean, no wrap
 *  list (MainMenu_KeyYesNoLR @0x6f4a0). */
/**
 * @param {any} _
 * @returns {any}
 */
export function createYesNo({ isYesNoLSel = 1 } = {}) {
  return { isYesNoLSel: isYesNoLSel ? 1 : 0 };
}

/** Tap on a confirm. `side` = 0/1 (from yesNoSideFromTap or the -16/act
 *  mapping). Resolves ONLY when the tapped side is the current selection;
 *  otherwise it MOVES the selection (no answer). Reuses cursorTapOutcome — the
 *  confirm is the same rule with row==side. Returns { outcome:'resolve'|'move'|
 *  'none', answered, choice } where choice = 0(예)/1(아니오) on resolve. */
/**
 * @param {any} state
 * @param {any} side
 * @returns {any}
 */
export function tapYesNo(state, side) {
  const currentSel = state.isYesNoLSel ? 0 : 1; // selected side index
  const r = cursorTapOutcome(side, currentSel);
  if (r.outcome === 'activate') {
    return { ...state, outcome: 'resolve', answered: true, choice: side };
  }
  if (r.outcome === 'move') {
    return { isYesNoLSel: side === 0 ? 1 : 0, outcome: 'move', answered: false, choice: null };
  }
  return { ...state, outcome: 'none', answered: false, choice: null };
}

/* Keyboard on the Yes/No pair. MenuFrame_KeyYesNoLR @0x6f4a0 accepts ONLY
 *  LEFT/RIGHT keys (-4,-3,0x34,0x36) and toggles the boolean (no wrap list —
 *  it is a 2-state boolean). OK confirms, CANCEL backs out. Returns
 *  { state, consumed, answered?, choice? }. */
/**
 * @param {any} state
 * @param {any} key
 * @returns {any}
 */
export function keyYesNo(state, key) {
  if (key === ROP3_KEYS.LEFT || key === ROP3_KEYS.LEFT_ALT
    || key === ROP3_KEYS.RIGHT || key === ROP3_KEYS.RIGHT_ALT) {
    const next = state?.isYesNoLSel ? 0 : 1;
    return { state: { ...state, isYesNoLSel: next }, consumed: true };
  }
  if (isOkKey(key)) {
    const choice = state?.isYesNoLSel ? 0 : 1;
    return { state, consumed: true, answered: true, choice };
  }
  if (isCancelKey(key)) return { state, consumed: true, answered: true, choice: 'cancel' };
  return { state, consumed: false };
}

/* ============================== message popup ============================ */
/* MenuFrame_setPopupMsg @0x7750c: setMenu(_popMsg,1,1,1) + setTextPopupList +
 *  setFramePopupList(width). A single-line message, no choice. */
/**
 * @param {any} _
 * @returns {any}
 */
export function createMessagePopup({ bank = 0, msgId = 0, width = 0x50, text = '' } = {}) {
  return { open: true, bank, msgId, width, text, lineCount: 1 };
}

/* MenuFrame_keyPressPopupMsg @0x7759c: WHILE OPEN the popup SWALLOWS EVERY
 *  key (returns consumed=true), and closes ONLY on OK. Returns
 *  { consumed, closed }. */
/**
 * @param {any} popup
 * @param {any} key
 * @returns {any}
 */
export function keyPressPopupMsg(popup, key) {
  if (!popup || !popup.open) return { consumed: false, closed: false };
  if (isOkKey(key)) {
    return { consumed: true, closed: true }; // MenuFrame_closePopupList
  }
  return { consumed: true, closed: false }; // swallow everything else
}

/* ========================= draw-plan (shared ops) ======================= */
/** The Yes/No confirm body draw (t/T_SYS 예/아니오 on the two page-0 rects).
 *  The rects come from the decoded page — never hardcoded here. `page0` is the
 *  td/T_D_MM page-0 record from touch-layout. */
/**
 * @param {any} page0
 * @param {any} _
 * @returns {any}
 */
export function describeYesNoDraw(page0, { isYesNoLSel = 1, yesText = '예', noText = '아니오' } = {}) {
  const zones = page0.zones;
  const left = zones.find((/** @type {any} */ z) => z.act === 15000) || zones[0];
  const right = zones.find((/** @type {any} */ z) => z.act === 15001) || zones[1];
  const selSide = isYesNoLSel ? 0 : 1;
  return {
    kind: 'rop3-yesno',
    draws: [
      { kind: 'confirm-row', side: 0, selected: selSide === 0, text: yesText,
        x: left.absX1, y: left.absY1, w: left.absX2 - left.absX1, h: left.absY2 - left.absY1 },
      { kind: 'confirm-row', side: 1, selected: selSide === 1, text: noText,
        x: right.absX1, y: right.absY1, w: right.absX2 - right.absX1, h: right.absY2 - right.absY1 },
    ],
  };
}

/** Message popup frame (MenuFrame_drawPopupFrame style 1, alpha 0x50 percent;
 *  h = 15*lines + 4, w from setPopupMsg, centred x=(W-w)>>1, y=(H-h)>>1). */
/**
 * @param {any} popup
 * @param {any} _
 * @returns {any}
 */
export function describeMessageDraw(popup, { W = 240, H = 400, lineCount = 1 } = {}) {
  const w = popup.width || 80;
  const h = 15 * lineCount + 4;
  const x = (W - w) >> 1;
  const y = (H - h) >> 1;
  return {
    kind: 'rop3-message-popup',
    draws: [
      { kind: 'popup-frame', x, y, w, h, style: 1, alphaPct: 0x50 },
      { kind: 'popup-msg', x: W >> 1, y: y + 4, text: popup.text, color: '#ffffff', mode: 'center', strWidth: 1000 },
    ],
  };
}

/* ===================== native message frame (MenuFrame) ================== */
/* MenuFrame_setFramePopupList @0x77494: h = rows*(HEIGHT_HAN + 4) + 4
 *  (HEIGHT_HAN = 11 in pack 3), y = (lcdH - h) >> 1 (@0x774e8/@0x774f4). */
/**
 * @param {any} lcdH
 * @param {any} rows
 * @param {any} heightHan
 * @returns {any}
 */
export function rop3PopupMsgY(lcdH = 400, rows = 1, heightHan = 11) {
  return (lcdH - (rows * (heightHan + 4) + 4)) >> 1;
}

/* MenuFrame_drawPopupMsg @0x7883c -> MenuFrame_DrawPopupY @0x784ec: four
 *  GM_DrawEffect blits (blend 0, alpha 0xff, anchor 0x12 = centre) of
 *  _cGUIImage (i/MGR_GUI) child 0x16 (w x h) — (CX-w/2, y+h/2) flip 0x10,
 *  (CX+w/2, y+h/2) flip 8, (CX-w/2, y+h+h/2) flip 4, (CX+w/2, y+h+h/2) at
 *  180 (= flip 0x0c, the rotate leaf's reversed flip table @0xa000c) — then
 *  HF_SetColor(0) and the t/ line centred (anchor 1) at (CX, y+4). The frame
 *  is 2w x 2h whatever the popup width argument (only [+0x20] > 0 gates). */
/**
 * @param {any} _
 * @returns {any}
 */
export function describeRoP3PopupMsgDraw({ CX = 120, lcdH = 400, gbmW, gbmH, text = '' } = {}) {
  const y = rop3PopupMsgY(lcdH);
  const hw = gbmW >> 1; const hh = gbmH >> 1;
    /**
   * @param {any} cx
   * @param {any} cy
   * @param {any} mirrorX
   * @param {any} mirrorY
   * @returns {any}
   */
  const quad = (cx, cy, mirrorX, mirrorY) => ({ kind: 'gbm', record: 'i/MGR_GUI', child: 0x16,
    left: cx - hw, top: cy - hh, mirrorX, mirrorY });
  return {
    kind: 'rop3-popup-msg', y,
    draws: [
      quad(CX - hw, y + hh, false, false),
      quad(CX + hw, y + hh, true, false),
      quad(CX - hw, y + gbmH + hh, false, true),
      quad(CX + hw, y + gbmH + hh, true, true),
      { kind: 'text', text, x: CX, y: y + 4, color: '#000000', anchor: 1 },
    ],
  };
}

/** Paint a describeRoP3PopupMsgDraw plan. art = { gui: image[] (i/MGR_GUI),
 *  font: { font, layout, drawPage } }. Missing art throws (fail closed). */
/**
 * @param {any} ctx
 * @param {any} plan
 * @param {any} art
 * @returns {any}
 */
export function paintRoP3PopupMsg(ctx, plan, art = {}) {
  for (const d of plan.draws) {
    if (d.kind === 'gbm') {
      const img = art.gui?.[d.child];
      if (!img) throw new Error(`rop3 popup: ${d.record} child ${d.child} missing (fail closed)`);
      if (hasFbBlit(ctx)) {
        blitRop3Image(ctx, img, d.left, d.top, { flipH: Boolean(d.mirrorX), flipV: Boolean(d.mirrorY) });
      } else {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.translate(d.left + (d.mirrorX ? img.width : 0), d.top + (d.mirrorY ? img.height : 0));
        ctx.scale(d.mirrorX ? -1 : 1, d.mirrorY ? -1 : 1);
        ctx.drawImage(img, 0, 0);
        ctx.restore();
      }
    } else if (d.kind === 'text' && d.text) {
      const f = art.font;
      if (!f?.font || typeof f.layout !== 'function') throw new Error('rop3 popup: font missing (fail closed)');
      const line = f.layout(String(d.text), { font: f.font, width: 240, maxLines: 1, defaultColor: d.color })?.pages?.[0]?.lines?.[0];
      if (line) f.drawPage(ctx, f.font, { lines: [{ ...line, lineIndex: 0 }] }, d.x - (line.width >> 1), d.y, {}); // HF anchor 1: x - width/2
    }
  }
  return { kind: plan.kind, y: plan.y };
}
