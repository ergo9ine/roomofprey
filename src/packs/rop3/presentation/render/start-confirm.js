// @ts-check
/* GAME-PACK 3 (RoP3) START-MENU CONFIRM / MESSAGE SCREENS + the saved-run
 *  READ-DATA panel — draw plans only (pure; the host replays them through
 *  `paintRoP3Plan`). Every coordinate is a native word of guest3.arm32
 *  (`[rop3-parity-lifecycle]`); `lcd` = the `_lcdG` halfwords
 *  (+0x48 CX, +0x4a CY, +0x4c W, +0x4e H).
 *
 *  Screens (all start with GameMenu_drawDefaultBg @0x56a3c and draw the rest
 *  only once `_iGmPaperSprMot == 0x11`):
 *   - RestartMenu / ContinueMenu / GameInit  StartMenu_RenderCommon @0x8e9e0
 *       MainMenu_drawTitle, drawSubTitle(Text(5,sub), CX-0x2e) @0x8ea74,
 *       RestartMenu_drawReadData @0x8ea78, drawYesNoPop(CY+0x16, CY+0x53,
 *       0x28, Text(5,body), Text(0,0), Text(0,1), _isYesNoLSel) @0x8eae4.
 *       (_startMenu sel 0 -> sub 1/body 6, 1 -> 2/7, 4 -> 5/8 @0x8ea20-@0x8ea50)
 *   - RestartQ_Render @0x8e590: sub 1, drawYesNoPop(CY-5, CY+0x41, 0x32, Text(5,0xb), …)
 *   - RestartSaved_Render @0x8e42c: sub 1, drawOkPop(CY-7, CY+0x41, Text(5,0xc), Text(0,0x19))
 *   - InitComp_Render @0x8e384: sub 5, drawOkPop(CY-0xf, CY+0x41, Text(5,9), Text(0,0x19))
 */

import { rop3EucKrLength } from './front-menu.js';
import { applyRoP3Patch } from '../../domain/patches/policy.js';

export const /** @type {any} */ ROP3_LCD_DEFAULT = Object.freeze({ CX: 120, CY: 200, W: 240, H: 400 });

/** HF colours (HF_SetColor literals). */
export const /** @type {any} */ ROP3_CONFIRM_COLORS = Object.freeze({
  subTitle: '#332f28', // drawSubTitle @0x6eb78
  body: '#37322a', // drawYesNoPop/drawOkPop @0x6f1e4 / @0x6f2b4
  dim: '#5f5b54', // drawYesNo unselected @0x6e7cc
  selected: '#ffffff', // mvn r0,#0xff000000 @0x6e81c (outlined)
  readText: '#d2cbbd', // drawReadData @0x8e720
  readFill: '#dfdfdf', // @0x8e6b8 (blend 3)
  readFrame: '#969087', // @0x8e6e0
  readBar: '#615a50', // @0x8e70c
});

/** StartMenu_RenderCommon sub/body ids by `_startMenu` cursor row. */
export function startConfirmTextIds(/** @type {any} */ sel) {
  if (sel === 1) return { sub: 2, body: 7 };
  if (sel === 4) return { sub: 5, body: 8 };
  if (sel === 0) return { sub: 1, body: 6 };
  return { sub: 0, body: 0 };
}

/* StartMenu_TimeToChar @0x8cb44: "%d%d:%d%d:%d%d" of the u16-truncated
 *  hours, minutes and seconds of `_lPlayTime / 1000` (@0x8ef88 #0x3e8). */
export function rop3TimeToChar(/** @type {any} */ playTimeMs) {
  const s = Math.trunc((Number.isFinite(playTimeMs) ? playTimeMs : 0) / 1000) | 0;
  const h = (Math.trunc(s / 3600) & 0xffff) << 16 >> 16;
  const rem = s - h * 3600;
  const m = Math.trunc(rem / 60);
  const sec = rem - m * 60;
  const d = (/** @type {any} */ v) => `${Math.trunc(v / 10)}${v - Math.trunc(v / 10) * 10}`;
  return `${d(h)}:${d(m)}:${d(sec)}`;
}

/* RestartMenu_drawReadData @0x8e740-@0x8e768 floor label: 6 'Park',
 *  7 '??', 0 'B1', else '%dF'. */
export function rop3ReadDataFloorLabel(/** @type {any} */ floor) {
  if (floor === 6) return 'Park';
  if (floor === 7) return '??';
  if (floor === 0) return 'B1';
  return `${floor}F`;
}

/* Text_getTextSize @0x8f448: the CP949 byte length up to the NUL. Used by
 *  MainMenu_drawYesNo @0x6e82c as the OUTLINE RGB word of the selected button
 *  (an original bug: 예 -> 2, 아니오 -> 6, both quantize to black). */
export function rop3TextSizeBytes(/** @type {any} */ text) {
  let n = 0;
  for (const ch of String(text ?? '')) n += (ch.codePointAt(0) ?? 0) < 0x80 ? 1 : 2;
  return n;
}

function subTitle(/** @type {any} */ texts, /** @type {any} */ sub, /** @type {any} */ L) {
  const t = texts?.(5, sub);
  return { kind: 'text-outline', x: L.CX - 0x2e, y: L.CY - 0x44, text: t == null ? '' : `- ${t}`, fill: ROP3_CONFIRM_COLORS.subTitle, mode: 0, cite: 'MainMenu_drawSubTitle @0x6eb4c ("- %s", y CY-0x44)' };
}

/* MainMenu_drawYesNoPop @0x6f1bc + MainMenu_drawYesNo @0x6e79c. */
function yesNoPop(/** @type {any} */ { texts, bodyY, yesNoY, dx, bodyId, sel, L, policy = null } = {}) {
  const leftSel = sel !== 0; // _isYesNoLSel != 0: 예 (left) is the selected one
  const yesX = L.CX - dx;
  const noX = L.CX + dx;
  const cursorX = (leftSel ? yesX : noX) - 0x23;
  const yes = texts?.(0, 0) ?? '';
  const no = texts?.(0, 1) ?? '';
  const patched = applyRoP3Patch(policy, 'ROP3-B31', 'startconfirm:yesNoOutlineRgb', { sel });
  const yesOutline = patched ? 0x37322a : rop3TextSizeBytes(yes);
  const noOutline = patched ? 0x37322a : rop3TextSizeBytes(no);
  // ORIGINAL-BUG P3-S09-11: MainMenu_drawYesNo @0x6e82c passes the return of
  // Text_getTextSize @0x8f448 (the label's BYTE length) where HF_DrawTextOutline
  // @0x662dc expects an RGB word; the selected 예/아니오 outline is 0x000002 /
  // 0x000006, both quantized to black. The unselected button stays plain
  // (@0x6e818 HF_DrawTextAnchorH).
  return [
    { kind: 'text-outline', x: L.CX, y: bodyY, text: texts?.(5, bodyId) ?? '', fill: ROP3_CONFIRM_COLORS.body, mode: 1,
      wrap: L.W <= 0xf0 ? L.W - 0x14 : 0xdc, cite: 'HF_DrawTextAnchorH2 @0x6f25c (wrap W-0x14, <=0xdc)' },
    { kind: 'text-outline', x: yesX, y: yesNoY, text: yes, fill: leftSel ? ROP3_CONFIRM_COLORS.selected : ROP3_CONFIRM_COLORS.dim, mode: 1, selected: leftSel,
      outline: leftSel ? yesOutline : null, cite: 'MainMenu_drawYesNo @0x6e79c selected arm @0x6e854 (outline = Text_getTextSize @0x8f448)' },
    { kind: 'text-outline', x: noX, y: yesNoY, text: no, fill: leftSel ? ROP3_CONFIRM_COLORS.dim : ROP3_CONFIRM_COLORS.selected, mode: 1, selected: !leftSel,
      outline: leftSel ? null : noOutline, cite: 'MainMenu_drawYesNo @0x6e79c other arm @0x6e920 (outline = Text_getTextSize @0x8f448)' },
    { kind: 'marker', what: 'cm-eff-cursor', x: cursorX, y: yesNoY - 0xb, cite: 'MenuFrame_drawCMEff @0x6e8c0 (x-0x23, y-0xb)' },
  ];
}

/* QuitMenu_Render @0x6f8fc (main menu cancel): GameMenu_drawDefaultBg
 *  @0x56a3c, MainMenu_drawSubTitle("게임종료") at (CX-0x57, CY-0x44), the
 *  ELF-resident prompt at (CX-7, CY+6) width 0xaa (HF_DrawTextAnchorH2
 *  @0x67d78), then t/T_SYS 0/1 at x CX-0x37 / CX+0x29, y CY+0x40
 *  (@0x6fa0c..@0x6fa68 / @0x6fb1c..@0x6fb78). The selected label is the
 *  white outlined one (`mvn r0,#0xff000000` @0x6fa24/@0x6fb34) with the
 *  CM cursor at x-0x1b, y-6 (@0x6fa6c..@0x6fad4). `yesNoSel` is
 *  _isYesNoLSel: 1 = 예 (left), 0 = 아니오 (right); QuitMenu_OnMsgOpen
 *  @0x6f7c0 stores 0, so the screen opens on 아니오. */
export function describeRoP3QuitMenuDraw(/** @type {any} */ {
  yesNoSel = 0, yesText = '예', noText = '아니오',
  subtitle = '- 게임종료', prompt = '종료하시겠습니까?', lcd = ROP3_LCD_DEFAULT,
} = {}) {
  const L = lcd;
  const C = ROP3_CONFIRM_COLORS;
  const yesSel = yesNoSel !== 0;
  const yesX = L.CX - 0x37;
  const noX = L.CX + 0x29;
  const optY = L.CY + 0x40;
  const selX = yesSel ? yesX : noX;
  return {
    kind: 'rop3-quit-menu',
    draws: [
      { kind: 'menu-bg', cite: 'GameMenu_drawDefaultBg @0x56a3c' },
      { kind: 'text-outline', x: L.CX - 0x57, y: L.CY - 0x44, text: subtitle, fill: C.subTitle, mode: 0, cite: 'MainMenu_drawSubTitle @0x6eb4c ("- %s")' },
      { kind: 'text-outline', x: L.CX - 7, y: L.CY + 6, text: prompt, fill: '#4d4942', mode: 1, wrap: 0xaa, cite: 'HF_DrawTextAnchorH2 @0x67d78 (ELF prompt)' },
      { kind: 'text-outline', x: yesX, y: optY, text: yesText, fill: yesSel ? C.selected : '#4d4942', outline: yesSel ? '#494949' : null, mode: 1, selected: yesSel, cite: 'QuitMenu_Render @0x6fa0c/@0x6fb1c' },
      { kind: 'text-outline', x: noX, y: optY, text: noText, fill: yesSel ? '#4d4942' : C.selected, outline: !yesSel ? '#494949' : null, mode: 1, selected: !yesSel, cite: 'QuitMenu_Render @0x6fa4c/@0x6fb60' },
      { kind: 'marker', what: 'cm-eff-cursor', x: selX - 0x1b, y: optY - 6, cite: 'MenuFrame_drawCMEff @0x6e8c0 (x-0x1b, y-6)' },
    ],
  };
}

/* MainMenu_drawOkPop @0x6f294. */
function okPop(/** @type {any} */ texts, /** @type {any} */ bodyY, /** @type {any} */ okY, /** @type {any} */ bodyId, /** @type {any} */ L) {
  return [
    { kind: 'text-outline', x: L.CX, y: bodyY, text: texts?.(5, bodyId) ?? '', fill: ROP3_CONFIRM_COLORS.body, mode: 1,
      wrap: L.W <= 0xf0 ? L.W - 0x14 : 0xdc },
    // MainMenu_drawOkPop @0x6f334-0x6f350: white fill + explicit outline
    // 0x37322a (literal loaded @0x6f2b4) through HF_DrawTextOutline @0x662dc.
    { kind: 'text-outline', x: L.CX, y: okY, text: texts?.(0, 0x19) ?? '', fill: ROP3_CONFIRM_COLORS.selected, mode: 1, selected: true, outline: 0x37322a },
    { kind: 'marker', what: 'cm-eff-cursor', x: L.CX - 0x23, y: okY - 0xb, cite: 'MenuFrame_drawCMEff @0x6f3bc' },
  ];
}

/* RestartMenu_drawReadData @0x8e680. `data` = { hasKg, floor, roomTitle,
 *  charName, timeText } (the RAM StartMenu_initVal @0x8eed8 loaded). */
export function describeRoP3ReadData(/** @type {any} */ data = {}, /** @type {any} */ { texts = null, lcd = ROP3_LCD_DEFAULT } = {}) {
  const L = lcd;
  const C = ROP3_CONFIRM_COLORS;
  const /** @type {any} */ draws = [
    { kind: 'overlay', x: L.CX - 0x60, y: L.CY - 0x2a, w: 0xc0, h: 0x32, color: C.readFill, alphaPct: 100, blend: 3, cite: 'DM_FillRectBlendingRGB @0x8e6c8' },
    { kind: 'rect', x: L.CX - 0x5e, y: L.CY - 0x28, w: 0xbc, h: 0x2e, color: C.readFrame, cite: 'DM_DrawRectRGB @0x8e6f4' },
    { kind: 'fill', x: L.CX, y: L.CY - 0xc, w: 2, h: 0xe, color: C.readBar, cite: 'DM_FillRectRGB @0x8e71c' },
  ];
  if (data.hasKg) {
    const floor = rop3ReadDataFloorLabel(data.floor);
    draws.push(
      { kind: 'text-outline', x: L.CX + 3, y: L.CY - 0x20, text: `${floor} ${data.roomTitle ?? ''}`, fill: C.readText, mode: 1, cite: '"%s %s" @0x8e7b4' },
      { kind: 'text-outline', x: L.CX - 0x1b, y: L.CY - 0xc, text: data.charName ?? '', fill: C.readText, mode: 1, cite: 'ItemData_getCharName(_iCurPlayerIdx) @0x8e838' },
      { kind: 'text-outline', x: L.CX + 0x23, y: L.CY - 0xc, text: data.timeText ?? '', fill: C.readText, mode: 1, cite: '_chTime @0x8e878' },
    );
  } else {
    draws.push(
      { kind: 'text-outline', x: L.CX + 3, y: L.CY - 0x20, text: texts?.(5, 0x2a) ?? '', fill: C.readText, mode: 1 },
      { kind: 'text-outline', x: L.CX - 0x1b, y: L.CY - 0xc, text: texts?.(5, 0x2b) ?? '', fill: C.readText, mode: 1 },
      { kind: 'text-outline', x: L.CX + 0x23, y: L.CY - 0xc, text: texts?.(5, 0x2c) ?? '', fill: C.readText, mode: 1 },
    );
  }
  return draws;
}

/** One confirm/message screen. kind: 'restart' | 'continue' | 'gameinit'
 *  (StartMenu_RenderCommon), 'restartQ', 'restartSaved', 'initComp'.
 *  `startSel` = the start-menu row (drives RenderCommon's ids); `yesNoSel` =
 *  _isYesNoLSel; `texts(bank, id)` -> string|null; `readData` see above. */
export function describeRoP3StartConfirmDraw(/** @type {any} */ { kind, startSel = 0, yesNoSel = 1, texts = null, readData = null, lcd = ROP3_LCD_DEFAULT, policy = null } = {}) {
  const L = lcd;
  const /** @type {any} */ draws = [
    { kind: 'menu-bg', cite: 'GameMenu_drawDefaultBg @0x56a3c' },
    { kind: 'marker', what: 'mm-title', x: L.CX - 0x6e, y: L.CY - 0x50, cite: 'MainMenu_drawTitle @0x6fe70 (_cMMImage)' },
  ];
  if (kind === 'restart' || kind === 'continue' || kind === 'gameinit') {
    const sel = kind === 'restart' ? 0 : kind === 'continue' ? 1 : 4;
    void startSel; // RenderCommon reads _startMenu; the confirm kind IS that row
    const ids = startConfirmTextIds(sel);
    draws.push(subTitle(texts, ids.sub, L));
    draws.push(...describeRoP3ReadData(readData ?? {}, { texts, lcd: L }));
    draws.push(...yesNoPop({ texts, bodyY: L.CY + 0x16, yesNoY: L.CY + 0x53, dx: 0x28, bodyId: ids.body, sel: yesNoSel, L, policy }));
  } else if (kind === 'restartQ') {
    draws.push(subTitle(texts, 1, L));
    draws.push(...yesNoPop({ texts, bodyY: L.CY - 5, yesNoY: L.CY + 0x41, dx: 0x32, bodyId: 0xb, sel: yesNoSel, L, policy }));
  } else if (kind === 'restartSaved') {
    draws.push(subTitle(texts, 1, L));
    draws.push(...okPop(texts, L.CY - 7, L.CY + 0x41, 0xc, L));
  } else if (kind === 'initComp') {
    draws.push(subTitle(texts, 5, L));
    draws.push(...okPop(texts, L.CY - 0xf, L.CY + 0x41, 9, L));
  } else {
    throw new Error(`rop3 start confirm: unknown screen "${String(kind)}"`);
  }
  return { kind: `rop3-start-${kind}`, draws };
}

/* ================= native confirmation renderer ========================= */
/** Native HF colours (HF_SetColor literals; see ROP3_CONFIRM_COLORS above). */
export const /** @type {any} */ ROP3_CONFIRM_NATIVE = Object.freeze({
  body: 0x37322a, // HF_SetColor in MainMenu_drawYesNoPop @0x6f1e4 / drawOkPop @0x6f2b4
  sub: 0x332f28, // MainMenu_drawSubTitle @0x6eb78
  dim: 0x5f5b54, // MainMenu_drawYesNo unselected @0x6e7cc
  sel: 0xffffff, // mvn r0,#0xff000000 @0x6e81c / @0x6e8d0
  readText: 0xd2cbbd, // RestartMenu_drawReadData @0x8e720
  readFill: 0xdfdfdf, // DM_FillRectBlendingRGB @0x8e6c8 (mode 3, frame 0x32)
  readFrame: 0x969087, // DM_DrawRectRGB @0x8e6f4
  readBar: 0x615a50, // DM_FillRectRGB @0x8e71c
  paperReady: 0x11, // StartMenu_RenderCommon gate @0x8ea00
  titleDx: -0x6e, titleDy: -0x50, // MainMenu_drawTitle @0x6fe70 (anchor 9)
  cmDx: -0x23, cmDy: -0xb, // MenuFrame_drawCMEff call sites (drawYesNo @0x6e858, drawOkPop @0x6f35c)
});

/* SP_drawSprite clamp: a stored cell outside [0,max] draws cell 0 (@0x8afc4). */
function clampCellNative(/** @type {any} */ cell, /** @type {any} */ max) {
  const c = (cell << 24) >> 24; const m = (max << 24) >> 24;
  return c < 0 || c > m ? 0 : cell;
}

function subTitleNative(/** @type {any} */ texts, /** @type {any} */ sub, /** @type {any} */ L) {
  const t = texts?.(5, sub);
  return { kind: 'hftext', text: t == null ? '' : `- ${t}`, x: L.CX - 0x2e, y: L.CY - 0x44, color: ROP3_CONFIRM_NATIVE.sub, anchor: 0, cite: 'MainMenu_drawSubTitle @0x6eb4c ("- %s", y CY-0x44, HF_DrawTextAnchorH anchor 0)' };
}

/* RestartMenu_drawReadData @0x8e680: mode-3 preview at (CX-0x60, CY-0x2a)
 *  192x50, 1-px frame, 2x14 bar, then the three HF_DrawTextAnchorH lines. */
function readDataNative(/** @type {any} */ data = {}, /** @type {any} */ texts, /** @type {any} */ L) {
  const N = ROP3_CONFIRM_NATIVE;
  const /** @type {any} */ draws = [
    { kind: 'fillBlend', x: L.CX - 0x60, y: L.CY - 0x2a, w: 0xc0, h: 0x32, mode: 3, color: N.readFill, cite: 'DM_FillRectBlendingRGB @0x8e6c8 (w 0xc0 h 0x32 mode 3 0xdfdfdf)' },
    { kind: 'rectOutline', x: L.CX - 0x5e, y: L.CY - 0x28, w: 0xbc, h: 0x2e, color: N.readFrame, cite: 'DM_DrawRectRGB @0x8e6f4' },
    { kind: 'rect', x: L.CX, y: L.CY - 0xc, w: 2, h: 0xe, color: N.readBar, cite: 'DM_FillRectRGB @0x8e71c' },
  ];
  if (data.hasKg) {
    const floor = rop3ReadDataFloorLabel(data.floor);
    draws.push(
      { kind: 'hftext', text: `${floor} ${data.roomTitle ?? ''}`, x: L.CX + 3, y: L.CY - 0x20, color: N.readText, anchor: 1, cite: '"%s %s" @0x8e7b4' },
      { kind: 'hftext', text: data.charName ?? '', x: L.CX - 0x1b, y: L.CY - 0xc, color: N.readText, anchor: 1, cite: 'ItemData_getCharName(_iCurPlayerIdx) @0x8e838' },
      { kind: 'hftext', text: data.timeText ?? '', x: L.CX + 0x23, y: L.CY - 0xc, color: N.readText, anchor: 1, cite: '_chTime @0x8e878' },
    );
  } else {
    draws.push(
      { kind: 'hftext', text: texts?.(5, 0x2a) ?? '', x: L.CX + 3, y: L.CY - 0x20, color: N.readText, anchor: 1 },
      { kind: 'hftext', text: texts?.(5, 0x2b) ?? '', x: L.CX - 0x1b, y: L.CY - 0xc, color: N.readText, anchor: 1 },
      { kind: 'hftext', text: texts?.(5, 0x2c) ?? '', x: L.CX + 0x23, y: L.CY - 0xc, color: N.readText, anchor: 1 },
    );
  }
  return draws;
}

/* MainMenu_drawYesNoPop @0x6f1bc -> drawYesNo @0x6e79c: the body is
 *  HF_DrawTextAnchorH2 (wrap, ';' breaks, centred lines) then the two sides,
 *  the selected one white in HF_DrawTextOutline (the native 5th argument is
 *  Text_getTextSize, i.e. the byte length, so the outline pen is near-black),
 *  and MenuFrame_drawCMEff(slot 0, selX-0x23, y-0xb, 0x12). */
function yesNoPopNative(/** @type {any} */ { texts, bodyY, yesNoY, dx, bodyId, sel, maxFrame, L, policy = null } = {}) {
  const N = ROP3_CONFIRM_NATIVE;
  const leftSel = sel !== 0;
  const yes = texts?.(0, 0) ?? '';
  const no = texts?.(0, 1) ?? '';
  const patched = applyRoP3Patch(policy, 'ROP3-B31', 'startconfirm:yesNoOutlineRgb', { sel });
  const yesOutline = patched ? 0x37322a : rop3EucKrLength(yes);
  const noOutline = patched ? 0x37322a : rop3EucKrLength(no);
  const yesX = L.CX - dx; const noX = L.CX + dx;
  const selText = leftSel ? yes : no; const selX = leftSel ? yesX : noX;
  const /** @type {any} */ draws = [
    { kind: 'hfwrap', text: texts?.(5, bodyId) ?? '', x: L.CX, y: bodyY, w: L.W <= 0xf0 ? L.W - 0x14 : 0xdc, color: N.body, anchor: 1, cite: 'HF_DrawTextAnchorH2 @0x6f25c (wrap W-0x14, <=0xdc)' },
    { kind: 'hftext', text: yes, x: yesX, y: yesNoY, color: leftSel ? N.sel : N.dim, anchor: 1, ...(leftSel ? { outline: yesOutline } : {}) },
    { kind: 'hftext', text: no, x: noX, y: yesNoY, color: leftSel ? N.dim : N.sel, anchor: 1, ...(leftSel ? {} : { outline: noOutline }) },
  ];
  return { draws, sel: { text: selText, x: selX, y: yesNoY }, maxFrame };
}

/* MainMenu_drawOkPop @0x6f294: body + the white outlined 확인/OK label and
 *  the CMEff cursor at (CX-0x23, okY-0xb). The label's HF_DrawTextOutline
 *  @0x6f350 5th argument is r8 = the body colour literal 0x37322a (ldr r8
 *  @0x6f2b4 from 0x6f3d0, stored by `stm sp,{r8,sl}` @0x6f34c): unlike
 *  drawYesNo it is NOT the label's Text_getTextSize byte length. */
function okPopNative(/** @type {any} */ texts, /** @type {any} */ bodyY, /** @type {any} */ okY, /** @type {any} */ bodyId, /** @type {any} */ maxFrame, /** @type {any} */ L) {
  const N = ROP3_CONFIRM_NATIVE;
  const ok = texts?.(0, 0x19) ?? '';
  return {
    draws: [
      { kind: 'hfwrap', text: texts?.(5, bodyId) ?? '', x: L.CX, y: bodyY, w: L.W <= 0xf0 ? L.W - 0x14 : 0xdc, color: N.body, anchor: 1 },
      { kind: 'hftext', text: ok, x: L.CX, y: okY, color: N.sel, anchor: 1, outline: N.body },
    ],
    sel: { text: ok, x: L.CX, y: okY }, maxFrame,
  };
}

/* One NATIVE confirmation/message frame (StartMenu_RenderCommon @0x8e9e0,
 *  RestartQ_Render @0x8e590, RestartSaved_Render @0x8e42c, InitComp_Render
 *  @0x8e384):
 *   1. GameMenu_drawDefaultBg @0x56a3c = GameMenu_drawBg @0x55adc (black,
 *      s/SPR_TITLE action 6 cell = _cSprMTitle, Title_drawUDGra, cell+1 on
 *      even MainFrame frames) + GameMenu_drawPaper(1) @0x55118.
 *   2. only while the paper motion is 0x11 (@0x8ea00 / @0x8e5b4): MainMenu_
 *      drawTitle @0x6fe70 (_cMMImage order[mainSel]+4 at (CX-0x6e,CY-0x50),
 *      anchor 9), then the screen's subtitle/read-data/YesNo|Ok content.
 * `st` = { kind, mainSel, yesNoSel, bgCell, frame, paper, cm }; returns the
 * next animation state. Painted by paintRoP3MainMenuNative. */
/**
 * @param {any} arg
 * @returns {any}
 */
function startConfirmReadyContent(arg) {
  const { st, kind, L, N, draws, next, maxFrame } = arg;
  const mainSel = st.mainSel ?? 0;
  draws.push({ kind: 'gbm', record: 'i/MGR_MM', child: [0, 1, 2, 3, 4][mainSel] + 4, x: L.CX + N.titleDx, y: L.CY + N.titleDy, anchor: 9, cite: 'MainMenu_drawTitle @0x6fe70' });
  let /** @type {any} */ pop = null;
  if (kind === 'restart' || kind === 'continue' || kind === 'gameinit') {
    const sel = kind === 'restart' ? 0 : kind === 'continue' ? 1 : 4;
    const ids = startConfirmTextIds(sel);
    draws.push(subTitleNative(st.texts, ids.sub, L));
    draws.push(...readDataNative(st.readData ?? {}, st.texts, L));
    pop = yesNoPopNative({ texts: st.texts, bodyY: L.CY + 0x16, yesNoY: L.CY + 0x53, dx: 0x28, bodyId: ids.body, sel: st.yesNoSel ?? 0, maxFrame, L, policy: st.policy });
  } else if (kind === 'restartQ') {
    draws.push(subTitleNative(st.texts, 1, L));
    pop = yesNoPopNative({ texts: st.texts, bodyY: L.CY - 5, yesNoY: L.CY + 0x41, dx: 0x32, bodyId: 0xb, sel: st.yesNoSel ?? 0, maxFrame, L, policy: st.policy });
  } else if (kind === 'restartSaved') {
    draws.push(subTitleNative(st.texts, 1, L));
    pop = okPopNative(st.texts, L.CY - 7, L.CY + 0x41, 0xc, maxFrame, L);
  } else if (kind === 'initComp') {
    draws.push(subTitleNative(st.texts, 5, L));
    pop = okPopNative(st.texts, L.CY - 0xf, L.CY + 0x41, 9, maxFrame, L);
  } else {
    throw new Error(`rop3 start confirm native: unknown screen "${String(kind)}"`);
  }
  if (pop) {
    draws.push(...pop.draws);
    const max = maxFrame('CMEFF', next.cm.action);
    const drawn = clampCellNative(next.cm.cell, max);
    draws.push({ kind: 'sprite', sprite: 'CMEFF', action: next.cm.action, dir: 0, cell: drawn, x: pop.sel.x + N.cmDx, y: pop.sel.y + N.cmDy, flags: 0x12, cite: 'MenuFrame_drawCMEff @0x6e8c0' });
    next.cm.cell = ((max << 24) >> 24) > ((drawn << 24) >> 24) ? drawn + 1 : drawn;
  }
}

export function describeRoP3StartConfirmNative(/** @type {any} */ st = {}, /** @type {any} */ maxFrame, /** @type {any} */ lcd = ROP3_LCD_DEFAULT) {
  const L = lcd;
  const N = ROP3_CONFIRM_NATIVE;
  const kind = st.kind;
  const /** @type {any} */ draws = [];
  const bgDrawn = clampCellNative(st.bgCell ?? 0, maxFrame('TITLE', 6));
  draws.push({ kind: 'clear', x: 0, y: 0, w: L.W, h: L.H, color: '#000000' });
  draws.push({ kind: 'sprite', sprite: 'TITLE', action: 6, dir: 0, cell: bgDrawn, x: L.CX, y: L.CY, flags: 0x12 });
  draws.push({ kind: 'udgra' });
  const paperRes = st.paper.drawPaper(1, (/** @type {any} */ mot) => maxFrame('GMP', mot));
  for (const op of paperRes.ops) {
    if (op.kind === 'sprite') draws.push({ ...op, sprite: 'GMP' });
    else draws.push({ kind: 'clear', x: op.x, y: op.y, w: op.w, h: op.h, color: op.rgb });
  }
  const /** @type {any} */ next = {
    bgCell: (bgDrawn + (((st.frame ?? 0) & 1) === 0 ? 1 : 0)) & 0xff,
    cm: { ...(st.cm ?? { action: 1, cell: 0 }) },
  };
  if (st.paper.paperMot === N.paperReady) {
    startConfirmReadyContent({ st, kind, L, N, draws, next, maxFrame });
  }
  return { kind: `rop3-start-${kind}-native`, draws, next };
}
