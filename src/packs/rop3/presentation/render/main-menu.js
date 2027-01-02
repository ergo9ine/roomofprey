// @ts-check
/* GAME-PACK 3 (RoP3) MAIN MENU — 5 rows driven by the runtime order table
 *  `_iMainMenuOrder @0xa8108 = {0,1,2,3,4}`, the RoP3 CURSOR MODEL tap, and the
 *  MenuFrame row math. Fork in shape of src/render/rop2/title.js's main-menu
 *  half + src/ui/rop2/menu.js's cursor rule, but with RoP3's OWN geometry.
 *
 *  WHAT IS HARDCODED HERE AND WHY: MainMenu_checkTouchPoint @0x70afc uses FIVE
 *  computed row rectangles — `x = _lcdG[0x48]-0x26 = 82`, `w = 0x4c = 76`,
 *  `h = 0x1a = 26`, `y0 = _iMMSY = CY-0x3c = 140`, stride `0x1d = 29` (rows at
 *  y 140/169/198/227/256) — tested with MainFrame_isPointInZone @0x6dd80 which
 *  is INCLUSIVE on every edge. These are RoP3's own disassembly-proven numbers
 *  (spec step 6), NOT RoP2's (RoP2's main menu is a 6-row X/Y-offset table). The
 *  td/ BANK is a data source for the surfaces that actually page from it
 *  (StartMenu = td/T_D_MM page 4, Yes/No = page 0); the main menu is a
 *  documented exception the spec proves from the tap routine itself.
 *
 *  Rows are ordered {StartMenu, HelpMenu, OptMainMenu, InqueryMenu, CommMenu}.
 *  PB-N1 implements rows 3/4 (InqueryMenu/CommMenu, see ./frontmenu.js) and
 *  the 0x23 survey key: activation OPENS the native surface (MainMenu_selMain
 *  @0x70f3c, 0x23 arm @0x71114). The host phases that render them land in
 *  SB-19; until then `open` verdicts route through the title seam.
 */

import { ROP3_SCREEN } from '../../domain/data/touch-layout.js';
import {
  ROP3_KEYS, isOkKey, isCancelKey, shiftCodeForUpDownKey, cursorTapOutcome,
} from '../ui/frames.js';
import { setMenu, keyUpDownRow, setSel } from '../ui/menu.js';
import { paintRoP3TitlePlan, describeRoP3TitleUDGra } from './title.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph, rop3DrawOutlineGlyphs } from './textbox.js';
import { rop3HfLineWidth } from './text.js';
import {
  rop3Css565, dmFillRectAlphaRGB, dmFillRectBlendingRGB3, dmFillRectBlendingAlphaRGB3, dmFillRectRGB, dmDrawRectRGB, rop3ConstantDrawBorderRect, ROP3_LEAF565, paintWidePartOp,
} from './prim565.js';
import { hasFbBlit, blitRop3Image } from './rop3-draw.js';

const s16 = (/** @type {any} */ v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);

/** The five rows and their native order ids. order -> target id. */
export const ROP3_MAINMENU_ORDER = Object.freeze([0, 1, 2, 3, 4]); // _iMainMenuOrder @0xa8108
export const ROP3_MAINMENU_TARGETS = Object.freeze({
  0: 'start', 1: 'help', 2: 'optmain', 3: 'inquiry', 4: 'comm',
});
/** Rows whose target is EXCLUDED by browser-local policy. PB-N1: empty —
 *  InqueryMenu/CommMenu are implemented (./frontmenu.js). Kept (frozen) so the
 *  plan shape (`excluded` flag) and the export stay stable for SB-19. */
export const ROP3_MAINMENU_EXCLUDED = Object.freeze({});

/* Geometry (MainMenu_initVal @0x6f6fc + checkTouchPoint @0x70afc). INCLUSIVE rects.
 *  Explicit proven values (avoid bit-twiddle confusion): x = CX-0x26 = 82, w
 *  0x4c=76, h 0x1a=26, y0 = _iMMSY = CY-0x3c = 140, stride 0x1d=29. */
export const ROP3_MAINMENU_ROWS = Object.freeze((() => {
  const CX = ROP3_SCREEN.W >> 1; // 120
  const CY = ROP3_SCREEN.H >> 1; // 200
  const x = CX - 0x26; // 82  (00070bc0 sub r2,r2,#0x26)
  const w = 0x4c;      // 76  (00070bac mov ip,#0x4c)
  const h = 0x1a;      // 26  (00070bc4 mov ip,#0x1a)
  const y0 = CY - 0x3c; // 140 (_iMMSY, 0006f724 sub r4,r4,#0x3c)
  const stride = 0x1d;  // 29  (00070b98 add r4,r4,#0x1d)
  return [0, 1, 2, 3, 4].map((/** @type {any} */ i) => Object.freeze({
    row: i, order: ROP3_MAINMENU_ORDER[i], target: (/** @type {any} */ (ROP3_MAINMENU_TARGETS))[ROP3_MAINMENU_ORDER[i]],
    rect: Object.freeze({ x, y: y0 + stride * i, w, h }), // (82,140/169/198/227/256,76,26)
  }));
})());

/* MenuFrame_initVal @0x6f6fc: setMenu(_mainMenu, 5, 1, 5). */
export function createMainMenu() {
  return {
    menu: setMenu({ count: 5, cols: 1, perPage: 5 }),
    iMMSY: (ROP3_SCREEN.H >> 1) - 0x3c, // _iMMSY = 140
    selMot: 0, // _cSprMM[0x40] reset on setSelMot
    playEff: null,
  };
}

/* MainFrame_isPointInZone @0x6dd80 (INCLUSIVE both edges — the hardcoded zone
 *  semantics, NOT the td/ half-open rule). */
export function mainMenuIsPointInZone(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** Row index a tap lands on (native scans rows 0..4 first-hit-wins). */
export function mainMenuRowAt(/** @type {any} */ x, /** @type {any} */ y) {
  for (const r of ROP3_MAINMENU_ROWS) {
    if (mainMenuIsPointInZone(s16(x | 0), s16(y | 0), r.rect)) return r.row;
  }
  return -1;
}

/* The CURSOR-MODEL tap (MainMenu_checkTouchPoint @0x70afc / @0x70bf0).
 *  Returns { outcome:'none'|'move'|'activate'|'survey', row, selAfter, key }.
 *   - act 15005 (td/T_D_MM page 3, installed @0x71334) -> key 0x23 -> survey
 *     (@0x70c28; checked BEFORE the rows). Pass the host-resolved act, or
 *     null when the host only has coords (rows-only path).
 *   - tap off all rows -> none.
 *   - tap a NON-cursor row -> curSel = row, setSelMot (resets _cSprMM[0x40]=0),
 *     SM_PlayEff(0,0), and STOP (no key emitted).
 *   - tap the CURSOR row -> synthetic key -5 (activate). */
export function mainMenuCheckTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ act = null) {
  if (act === 15005) return { outcome: 'survey', row: -1, selAfter: state.menu.curSel, key: 0x23 };
  const row = mainMenuRowAt(x, y);
  const r = cursorTapOutcome(row, state.menu.curSel);
  if (r.outcome === 'none') return { outcome: 'none', row: -1, selAfter: state.menu.curSel, key: null };
  if (r.outcome === 'move') {
    setSel(state.menu, row);
    state.selMot = 0;
    state.playEff = { id: 0, sub: 0 }; // SM_PlayEff(0,0)
    return { outcome: 'move', row, selAfter: state.menu.curSel, key: null };
  }
  return { outcome: 'activate', row, selAfter: state.menu.curSel, key: ROP3_KEYS.OK }; // -5
}

/** Move the cursor to a specific row (used by the host / tests). */
export function setSelRow(/** @type {any} */ state, /** @type {any} */ row) { return setSel(state.menu, row); }

/** Map the ordered row id to its target + exclusion verdict. */
export function mainMenuTargetForRow(/** @type {any} */ curSel) {
  const order = ROP3_MAINMENU_ORDER[curSel] ?? -1;
  const target = (/** @type {any} */ (ROP3_MAINMENU_TARGETS))[order] ?? null;
  return { order, target, excluded: !!(/** @type {any} */ (ROP3_MAINMENU_EXCLUDED))[target] };
}

/** Legacy offline notice (PB-N1: no main-menu row refuses anymore — kept for
 *  export stability; SB-19 may drop it once the host phases land). */
export const ROP3_MAINMENU_EXCLUDED_NOTICE = Object.freeze({
  bank: 0, // t/T_SYS framing (host may substitute a bank line; default text below)
  width: 0x50, // 80 px frame (MenuFrame_setPopupMsg convention)
  text: '오프라인 빌드에서는 사용할 수 없습니다', // "unavailable in the offline build"
});

/* Activate the cursor row (MainMenu_selMain @0x70f3c): order 0 -> StartMenu(1),
 *  1 -> HelpMenu(1), 2 -> OptMainMenu(1), 3 -> InqueryMenu(1) @0x70f9c,
 *  4 -> CommMenu(1) @0x70f7c. PB-N1: every row OPENS (nothing is excluded). */
export function mainMenuActivate(/** @type {any} */ state) {
  const { order, target, excluded } = mainMenuTargetForRow(state.menu.curSel);
  if (order < 0) return { op: 'none', target: null };
  if (excluded) return { op: 'refuse', target, notice: { ...ROP3_MAINMENU_EXCLUDED_NOTICE } };
  return { op: 'open', target, full: 1 }; // every selMain arm passes r0=1 @0x70f7c-0x70fa0
}

/* MainMenu_KeyPressed @0x70fb4. Returns { verdict, ... } the host acts on:
 *  -16 -> QuitMenu; -5/0x35 -> activate cursor row; UP/DOWN -> keyUpDownRow
 *  (+ setSelMot, host anim); 0x23 -> SurveyMain(1) @0x71114. */
export function mainMenuKeyPressed(/** @type {any} */ state, /** @type {any} */ key) {
  if (isCancelKey(key)) return { verdict: 'open', target: 'quitmenu' };
  if (isOkKey(key)) {
    const act = mainMenuActivate(state);
    return act.op === 'open' ? { verdict: 'open', ...act } : { verdict: 'refuse', ...act, notice: act.notice };
  }
  const code = shiftCodeForUpDownKey(key);
  if (code !== null) { keyUpDownRow(state.menu, key); return { verdict: 'move', sel: state.menu.curSel }; }
  if (key === 0x23) return { verdict: 'open', target: 'surveymain', op: 'open', full: 1 }; // mov r0,#1 @0x71114
  return { verdict: 'unhandled' };
}

/** Ordered draw ops for one main-menu frame. Row art index = ORDER[row]; the
 *  selected row is drawn at alpha 0x32 (50 pct) via DM_change255Alpha. Row
 *  labels come from t/T_MAINM ids 0x1d..0x21 (host supplies; the module takes
 *  them as data so no I/O here). */
export function describeRoP3MainMenuDraw(/** @type {any} */ state, /** @type {any} */ { labels = [] } = {}) {
  /** @type {any[]} */ const draws = [{ kind: 'menu-bg' }]; // GameMenu_drawBg backdrop (host)
  for (const r of ROP3_MAINMENU_ROWS) {
    const selected = r.row === state.menu.curSel;
    draws.push({
      kind: 'mm-row', row: r.row, order: r.order, target: r.target,
      x: r.rect.x, y: r.rect.y, w: r.rect.w, h: r.rect.h,
      alphaPct: selected ? 0x32 : 100, // 00 selected row 50 pct
      label: labels[r.row] ?? null,
      excluded: !!(/** @type {any} */ (ROP3_MAINMENU_EXCLUDED))[r.target],
    });
  }
  return { kind: 'rop3-main-menu', sel: state.menu.curSel, draws };
}

/* ===================== native MainMenu_Render @0x70c4c ===================== */
// The rows are i/MGR_MM gbm ART, never text: the t/T_MAINM 0x1d.. lines the
// legacy describeRoP3MainMenuDraw labels rows with are timeline date strings.

/* Animation state of one main-menu visit. MainMenu_OnMsgOpen @0x712e0 calls
 *  MainMenu_setSelMot(curSel*2) (@0x71310..0x7131c: `lsl #0x19 / asr #0x18`),
 *  which stores _iMMSprMot and zeroes _cSprMM[0x40] (@0x6e73c/@0x6e748). The
 *  backdrop cell is _cSprMTitle[0x40] (kept from the title). */
export function createRoP3MainMenuAnim(/** @type {any} */ curSel = 0, /** @type {any} */ bgCell = 0) {
  return { selMot: (curSel * 2) << 24 >> 24, selCell: 0, bgCell, frame: 0 };
}

/* MainMenu_setSelMot @0x6e728 for a cursor move (key @0x71140 and tap
 *  @0x70b6c both pass curSel*2). */
export function rop3MainMenuSetSelMot(/** @type {any} */ anim, /** @type {any} */ curSel) {
  return { ...anim, selMot: (curSel * 2) << 24 >> 24, selCell: 0 };
}

/* One MainMenu_Render frame as ordered ops + the next animation state.
 *  `maxFrame(sprite, action)` is SP_getMaxFrame. SP_drawSprite @0x8af58 draws
 *  cell 0 when the stored cell is < 0 or > maxFrame (@0x8afc4..0x8afe0) and
 *  returns the cell it drew.
 *   1. GameMenu_drawBg @0x55adc, _bInGame == 0 arm @0x55b88: DM_FillRectRGB
 *      (0,0,W,H,0) @0x55bb0; SP_drawSprite(_cSprMTitle, action 6, CX, CY,
 *      0x12) @0x55be8 -> cell = drawn; Title_drawUDGra @0x55bf0; cell += 1
 *      only on even MainFrame frames (`tst #1 / addeq` @0x55bfc..0x55c08).
 *   2. Gbm_DrawGbmImg(_cMMImage, 0, CX, CY+0xc, 0x12) @0x70c9c.
 *   3. rows i (y = _iMMSY + 0x1d*i, _iMMSY = CY-0x3c): not the cursor ->
 *      DM_DrawEffect(gbm order[i]+4, CX, y, flip 0x10, blend 0, alpha
 *      DM_change255Alpha(0x32) = 0x7f, anchor 0x11) @0x70d8c; the cursor ->
 *      Gbm_DrawGbmImg(order[i]+4, CX, y, 0x11) @0x70e04 then
 *      SP_drawSprite(_cSprMM, _iMMSprMot, CX, y+0xb, 0x12) @0x70e4c, cell =
 *      drawn + 1.
 *   4. Gbm_DrawGbmImg(_cMMImage, 0xc, W, H, 0x24) @0x70e98.
 *   5. _cSprMM cell > maxFrame(_iMMSprMot) and the motion even -> motion+1
 *      (@0x70ebc..0x70ed8: the select-in action hands over to its loop). */
export function describeRoP3MainMenuNative(/** @type {any} */ curSel, /** @type {any} */ anim, /** @type {any} */ maxFrame, /** @type {any} */ lcd = { W: 240, H: 400, CX: 120, CY: 200 }) {
  const { W, H, CX, CY } = lcd;
  const clamp = (/** @type {any} */ cell, /** @type {any} */ max) => ((cell << 24 >> 24) < 0 || (cell << 24 >> 24) > (max << 24 >> 24) ? 0 : cell);
  /** @type {any[]} */ const draws = [];
  const bgDrawn = clamp(anim.bgCell, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: W, h: H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: CX, y: CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: 0, x: CX, y: CY + 0xc, anchor: 0x12 });
  const y0 = CY - 0x3c;
  /** @type {any} */ let selDrawn = null;
  for (let i = 0; i < 5; i += 1) {
    const y = y0 + 0x1d * i;
    const child = ROP3_MAINMENU_ORDER[i] + 4;
    if (i !== curSel) {
      draws.push({ kind: 'gbm', record: 'i/MGR_MM', child, x: CX, y, anchor: 0x11, blend: 0, alpha255: 0x7f });
    } else {
      draws.push({ kind: 'gbm', record: 'i/MGR_MM', child, x: CX, y, anchor: 0x11 });
      selDrawn = clamp(anim.selCell, maxFrame('MMSPR', anim.selMot));
      draws.push({ kind: 'sprite', sprite: 'MMSPR', action: anim.selMot, dir: 0, cell: selDrawn, x: CX, y: y + 0xb, flags: 0x12 });
    }
  }
  draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: 0xc, x: W, y: H, anchor: 0x24 });
  const next = { ...anim, bgCell: (bgDrawn + ((anim.frame & 1) === 0 ? 1 : 0)) & 0xff, frame: anim.frame + 1 };
  if (selDrawn !== null) next.selCell = (selDrawn + 1) & 0xff;
  if ((next.selCell << 24 >> 24) > (maxFrame('MMSPR', anim.selMot) << 24 >> 24) && (anim.selMot & 1) === 0) next.selMot = (anim.selMot + 1) & 0xff;
  return { kind: 'rop3-main-menu-native', draws, next };
}

/* DM_CalcAnchor @0x39c74 (Gbm_DrawGbmImg -> DM_DrawImage): 0x10 -> x -=
 *  w>>1, else 0x20 -> x -= w; 2 -> y -= h>>1, else 4 -> y -= h. */
export function rop3DmAnchorTopLeft(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h, /** @type {any} */ anchor) {
  let l = x; let t = y;
  if (anchor & 0x10) l = x - (w >> 1); else if (anchor & 0x20) l = x - w;
  if (anchor & 2) t = y - (h >> 1); else if (anchor & 4) t = y - h;
  return [l, t];
}

/* GM_DrawImageMirrorClip565 @0x62498 flip arms -> canvas mirrors [H, V]:
 *  0x10 copies straight (@0x62708), 8 walks each row right-to-left (@0x62780),
 *  4 walks the rows bottom-up (@0x62684), 0x0c both (@0x6258c); any other
 *  flip byte leaves @0x62588 without drawing (kept on the wide arm here). */
const ROP3_PLAIN_MIRROR = Object.freeze({
  0x10: Object.freeze([false, false]),
  8: Object.freeze([true, false]),
  4: Object.freeze([false, true]),
  0x0c: Object.freeze([true, true]),
});

/* The plain GM_DrawImageRotateClip @0x5afcc copy: every 565 word as is (the
 *  leaf's `cmp #0 / strhne` skips word 0, which the staged art keeps as its
 *  alpha-0 key), mirrored per ROP3_PLAIN_MIRROR. */
function rop3PlainBlit(/** @type {any} */ ctx, /** @type {any} */ img, /** @type {any} */ left, /** @type {any} */ top, /** @type {any} */ [mirrorH, mirrorV]) {
  ctx.globalAlpha = 1;
  if (hasFbBlit(ctx)) {
    blitRop3Image(ctx, img, left, top, { flipH: Boolean(mirrorH), flipV: Boolean(mirrorV) });
    return;
  }
  if (!mirrorH && !mirrorV) {
    ctx.drawImage(img, left, top);
    return;
  }
  ctx.save();
  ctx.translate(left + (mirrorH ? img.width : 0), top + (mirrorV ? img.height : 0));
  ctx.scale(mirrorH ? -1 : 1, mirrorV ? -1 : 1);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

/** The `gbm` arm of paintRoP3MainMenuNative, split out to keep that
 *  dispatcher under the complexity gate. Returns the audit entry. */
function paintMainMenuGbmOp(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ assets) {
  const img = assets?.gbm?.[d.record]?.[d.child];
  if (!img) throw new Error(`rop3 main menu paint: ${d.record} child ${d.child} missing (fail closed)`);
  const [left, top] = rop3DmAnchorTopLeft(d.x, d.y, img.width, img.height, d.anchor);
  // DM_DrawEffect (@0x3dae8) and GM_DrawEffect (@0x5c074) both enter
  // GM_DrawEffectClip @0x5bd60, which dispatches on blend/alpha BEFORE the
  // flip: blend 0 + alpha 0xff (sel 5, 100/100 — every op here) takes the
  // plain GM_DrawImageRotateClip copy (@0x5bddc-@0x5bde4 -> b @0x5be3c);
  // only blend != 0 or alpha != 0xff reaches the 565 blending leaf
  // GM_DrawImageBlendingRotateClip (b @0x5bf70), whose opaque store keeps
  // just the top five green bits (the event/notebook close-up art).
  const plainMirror = (d.blend ?? 0) === 0 && (d.alpha255 ?? 0xff) === 0xff ? (/** @type {any} */ (ROP3_PLAIN_MIRROR))[d.flip ?? 0x10] : undefined;
  if (plainMirror) {
    rop3PlainBlit(ctx, img, left, top, plainMirror);
  } else if (Number.isInteger(d.flip) || Number.isInteger(d.blend)) {
    // DM_DrawEffect / GM_DrawEffect(child, x, y, flip, 0, 100, 100, blend,
    // alpha, mode 5, anchor) with a blend slot or a byte alpha — the
    // QuickMenu carousel caps (blend 3), faded icons and highlights.
    paintWidePartOp(ctx, {
      op: 'drawEffect', child: d.child, left, top, boxW: img.width, boxH: img.height,
      mode: d.flip ?? 0x10, scale: d.blend ?? 0, alpha255: d.alpha255 ?? 0xff, angle: 0,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: d.alpha255 ?? 0xff }, leaf565: ROP3_LEAF565,
    }, img, undefined, 'mainmenu');
  } else if (Number.isInteger(d.alpha255) && d.alpha255 !== 0xff) {
    paintWidePartOp(ctx, {
      op: 'drawEffect', child: d.child, left, top, boxW: img.width, boxH: img.height,
      mode: 0x10, scale: d.blend ?? 0, alpha255: d.alpha255, angle: 0,
      effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: d.alpha255 }, leaf565: ROP3_LEAF565,
    }, img, undefined, 'mainmenu');
  } else {
    blitRop3Image(ctx, img, left, top);
  }
  return { kind: 'gbm', child: d.child, x: left, y: top, alpha255: d.alpha255 ?? 0xff };
}

/** The fill/rect/border arms of paintRoP3MainMenuNative, split out for the
 *  complexity gate. Returns the audit entry, or null for any other kind. */
function paintMainMenuFillOp(/** @type {any} */ ctx, /** @type {any} */ d) {
  if (d.kind === 'fillBlend') {
    dmFillRectBlendingRGB3(ctx, d.x, d.y, d.w, d.h, d.mode, d.color); // DM_FillRectBlendingRGB @0x38fb0
    return { kind: 'fillBlend', mode: d.mode, x: d.x, y: d.y, w: d.w, h: d.h };
  }
  if (d.kind === 'rect') {
    dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB @0x3e2b4 / DM_FillRect in the fg pen (565 store)
    return { kind: 'rect', x: d.x, y: d.y, w: d.w, h: d.h };
  }
  if (d.kind === 'border') {
    rop3ConstantDrawBorderRect(ctx, d.x, d.y, d.w, d.h, d.t, d.color, d.pct); // Constant_drawBorderRect @0x345bc
    return { kind: 'border', x: d.x, y: d.y };
  }
  if (d.kind === 'fillBlendAlpha') {
    dmFillRectBlendingAlphaRGB3(ctx, d.x, d.y, d.w, d.h, d.mode, d.alpha, d.color); // DM_FillRectBlendingAlphaRGB @0x39570
    return { kind: 'fillBlendAlpha', mode: d.mode, alpha: d.alpha };
  }
  if (d.kind === 'fillAlpha') {
    dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.pct, d.color); // DM_FillRectAlphaRGB @0x39260 (percent)
    return { kind: 'fillAlpha', pct: d.pct };
  }
  if (d.kind === 'rectOutline') {
    dmDrawRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_DrawRectRGB @0x3de8c
    return { kind: 'rectOutline', x: d.x, y: d.y, w: d.w, h: d.h };
  }
  return null;
}

/** Paint a describeRoP3MainMenuNative plan. `assets` = the title art bundle
 *  (banks incl. i/IMG_TITLE_GRA, sprites/spriteImages TITLE + MMSPR) plus
 *  gbm: { 'i/MGR_MM': image[] }. Missing art throws (fail closed). */
function paintMainMenuOp(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ assets) {
  if (d.kind === 'clear' || d.kind === 'sprite') {
    paintRoP3TitlePlan(ctx, { kind: 'rop3-title', draws: [d] }, assets);
    return { kind: d.kind, sprite: d.sprite, action: d.action, cell: d.cell };
  }
  if (d.kind === 'udgra') {
    paintRoP3TitlePlan(ctx, { kind: 'rop3-title', draws: describeRoP3TitleUDGra() }, assets);
    return { kind: 'udgra' };
  }
  if (d.kind === 'gbm') return paintMainMenuGbmOp(ctx, d, assets);
  if (d.kind === 'hfpage') {
    paintRoP3HfPage(ctx, d, assets?.font ?? null);
    return { kind: 'hfpage', from: d.from, anchor: d.anchor ?? 0, x: d.x, y: d.y };
  }
  if (d.kind === 'hftext') {
    paintRoP3HfText(ctx, d, assets?.font ?? null);
    return { kind: 'hftext', x: d.x, y: d.y, outline: d.outline ?? null, anchor: d.anchor ?? 0 };
  }
  if (d.kind === 'hfwrap') {
    // HF_DrawTextAnchorH2 @0x67d78: ';' line breaks + width wrap, anchor 1
    // centres each line; the optional outline is HF_DrawTextOutlineH2.
    const lines = paintRoP3HfWrap(ctx, d, assets?.font ?? null);
    return { kind: 'hfwrap', x: d.x, y: d.y, outline: d.outline ?? null, anchor: d.anchor ?? 0, lines };
  }
  const filled = paintMainMenuFillOp(ctx, d);
  if (!filled) throw new Error(`rop3 main menu paint: unknown op ${d.kind}`);
  return filled;
}

export function paintRoP3MainMenuNative(/** @type {any} */ ctx, /** @type {any} */ plan, /** @type {any} */ assets) {
  /** @type {any[]} */ const audit = [];
  for (const d of plan.draws) audit.push(paintMainMenuOp(ctx, d, assets));
  return { kind: plan.kind, audit };
}

/* HF text at (x, y): anchor 1 centres on x (HF_DrawTextAnchorH @0x68b74:
 *  x - HF_GetWidth/2), anchor 2 right-aligns, else left. With `outline`,
 *  HF_DrawTextOutlineH2 @0x6522c writes the outline word over the full 3x3
 *  neighbourhood of every set glyph pixel (@0x658d8..0x65944, raw word via
 *  HF_DrawOutlinePixel) and then the glyph pixels in the fill pen
 *  (@0x65954..0x659cc); the glyph gap (advance - extent = 1) keeps adjacent
 *  glyphs disjoint, so a whole-line outline pass then a fill pass is the
 *  same image. Pens are 565 words (MC_grpGetPixelFromRGB). */
/* One glyph's 3x3 outline stamp of paintRoP3HfText (HF_DrawTextOutlineH2
 *  @0x6522c neighbourhood @0x658d8..0x65944). */
function paintHfGlyphOutline(/** @type {any} */ { ctx, font, line, x0, y }) {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) font.drawPage(ctx, font.font, { lines: [line] }, x0 + dx, y + dy, {});
  }
}

/* The outlined pass of paintRoP3HfText: per glyph, outline then fill, so a
 *  later glyph's outline can overwrite an earlier glyph's rightmost ink
 *  (the S09-10 pixel the whole-line pass got wrong). */
function paintHfOutlinedText(/** @type {any} */ { ctx, font, fill, ol, x0, y }) {
  for (let i = 0; i < fill.items.length; i += 1) {
    const oit = ol?.items?.[i];
    if (oit) paintHfGlyphOutline({ ctx, font, line: { ...ol, items: [oit], lineIndex: 0 }, x0, y });
    font.drawPage(ctx, font.font, { lines: [{ ...fill, items: [fill.items[i]], lineIndex: 0 }] }, x0, y, {});
  }
}

export function paintRoP3HfText(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ font) {
  if (!d.text) return;
  if (!font?.font || typeof font.layout !== 'function' || typeof font.drawPage !== 'function') {
    throw new Error('rop3 hf text: font missing (fail closed)');
  }
  const lineOf = (/** @type {any} */ rgb) => font.layout(String(d.text), { font: font.font, width: 999, maxLines: 1, defaultColor: rop3Css565(rgb) })?.pages?.[0]?.lines?.[0];
  const fill = lineOf(d.color);
  if (!fill) return;
  // HF_GetWidth2 @0x62e3c initializes sl = 1 (0x62e64) with optional maxW bound;
  // HF_DrawTextAnchorH @0x68afc subtracts width>>1 for anchor 1 (@0x68b80..0x68b88) and width for anchor 2 (@0x68b38..0x68b48).
  const w = rop3HfLineWidth(fill, d.w);
  const x0 = d.anchor === 1 ? d.x - (w >> 1) : d.anchor === 2 ? d.x - w : d.x;
  if (Number.isInteger(d.outline)) {
    // HF_DrawTextOutlineH2 @0x6522c completes ONE glyph's 3x3 outline
    // (@0x658d8..0x65944) and its fill (@0x65954..0x659cc) before advancing, so
    // a later glyph's outline can overwrite an earlier glyph's rightmost ink.
    // Drawing every outline before every fill produced the wrong pixel (S09-10).
    paintHfOutlinedText({ ctx, font, fill, ol: lineOf(d.outline), x0, y: d.y });
    return;
  }
  font.drawPage(ctx, font.font, { lines: [{ ...fill, lineIndex: 0 }] }, x0, d.y, {});
}

/* HF_DrawTextAnchorH2 @0x67d78 (and its outline twin HF_DrawTextOutlineH2
 *  @0x6522c): ';' is a line break, the text wraps at `w` and anchor 1 centres
 *  EVERY line on x by its own width; rows are ROP3_HF.lineAdvance apart. The
 *  walk is the same textbox engine `paintRoP3Plan` replays. */
export function paintRoP3HfWrap(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ font) {
  if (!d.text) return 0;
  if (!font?.font || typeof font.font.glyphForChar !== 'function') throw new Error('rop3 hf wrap: font missing (fail closed)');
  const walk = rop3DrawWalk(rop3Cells(String(d.text)), /** @type {any} */ ({
    width: d.w, anchor: d.anchor ?? 0, x: d.x, y: d.y, baseColor: rop3Css565(d.color),
  }));
  if (Number.isInteger(d.outline)) rop3DrawOutlineGlyphs(ctx, font.font, walk.glyphs, rop3Css565(d.outline));
  else for (const g of walk.glyphs) rop3DrawGlyph(ctx, font.font, g.char, g.x, g.y, g.color);
  return walk.lines;
}

/** A MenuFrame page-text window: the text laid out at width `w` by the
 *  pack-3 text engine (layoutRoP3Text — the HF wrap owner), lines
 *  [from, from+lines) drawn from (x, y) at the engine's line pitch. */
export function paintRoP3HfPage(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ font) {
  if (!d.text) return;
  if (!font?.font || typeof font.layout !== 'function') throw new Error('rop3 hf page: font missing (fail closed)');
  const laid = font.layout(String(d.text), { font: font.font, width: d.w, maxLines: 999, defaultColor: rop3Css565(d.color) });
  const all = (laid?.pages ?? []).flatMap((/** @type {any} */ p) => p.lines ?? []);
  // HF_GetColorBy @0x63838 / HF_SetColor @0x63974: the CTT palette bytes
  // (the $ and backslash escapes) also run through MC_grpGetPixelFromRGB
  // @0x91be0 before they reach the font pen — quantize escape-selected item
  // colors at this page seam, exactly like the default pen above.
  const quantLine = (/** @type {any} */ line) => ({
    ...line,
    items: (line.items ?? []).map((/** @type {any} */ it) => (typeof it.color === 'string' ? { ...it, color: rop3Css565(it.color) } : it)),
  });
  const view = all.slice(d.from, d.from + d.lines).map((/** @type {any} */ line, /** @type {any} */ i) => ({ ...quantLine(line), lineIndex: i }));
  if (view.length) {
    if (d.anchor === 1 || d.anchor === 2) {
      for (let i = 0; i < view.length; i += 1) {
        const line = view[i];
        const w = rop3HfLineWidth(line, d.w);
        const x0 = d.anchor === 1 ? d.x - (w >> 1) : d.x - w;
        font.drawPage(ctx, font.font, { lines: [{ ...line, lineIndex: 0 }] }, x0, d.y + i * 16, { lineHeight: 16 });
      }
    } else {
      font.drawPage(ctx, font.font, { lines: view }, d.x, d.y, {});
    }
  }
}

/** Line count of a page-text window (HF_GetLineCount stand-in through the
 *  same text engine). */
export function rop3HfLineCount(/** @type {any} */ font, /** @type {any} */ text, /** @type {any} */ w) {
  if (!text || !font?.font || typeof font.layout !== 'function') return 0;
  const laid = font.layout(String(text), { font: font.font, width: w, maxLines: 999 });
  return (laid?.pages ?? []).reduce((/** @type {any} */ n, /** @type {any} */ p) => n + (p.lines?.length ?? 0), 0);
}
