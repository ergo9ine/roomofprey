// @ts-check
/* RoP4 dialogue page model + painter over the native text machine (game/rop4/textbox4.js), EFont layout
 *  (./efont.js) and the baked MX glyphs (./mxtext.js).
 *
 *  Page walk = KeyPressedInTextBox 0x85874: the next page starts at start+plen (plen =
 *  GetByteLenPrintable(size, start, wrap, maxLines) 0x848c4); every pause char '`' adds one more tap on the
 *  page (EFont::DrawSDKString 0x7c950 stops at the pause whose ordinal equals EFont+0xe; the tap's
 *  PauseText(false) 0x7f150 bumps it). `steps` therefore lists one entry per tap: the same page span with
 *  pauseCount 0..n.
 *
 *  Chrome: EventMgr::DrawTextBackGround 0x8450c fills opaque black x S+2, y UIcomp(Y)+0x2a, w S+6+S+2,
 *  h S+8-0x2a-Y (GrpMgr::DrawFillRect 0x9af3c, colour 0xff000000 0x84614) for ops 0x3f 0x41 0x42 0x43
 *  0x45 0x49 0x6a 0x6b (jump table 0x84558). Y = BaseFrame::UI_GetComponentPositionY(0, true) in UI scene 1
 *  ("1_TALK WINDOW" comp 0 `02_t_bg`: y 40, hp 50 -> 40 + 50*H/100 = 160 0xd0550-0xd056c from blob df1882_0).
 *  The UI art (panel, face, name box, next arrow) is NOT here: it is drawn by UICore (UI_DrawSingleComponent).
 */
import { sceneView, createTextBox, initTextBox, setTextBox, talkPlacement, openPlate } from '../../domain/textbox.js';
import { getByteLenPrintable } from '../../domain/efont-metrics.js';
import { drawSDKString } from './e-font.js';
import { paintOpsCtx } from './mx-text.js';
import { decodeCp949Lossy } from '../../../../platform/primitives/cp949.js';

export const ROP4_LCD = Object.freeze({ w: 400, h: 240 });
/* DrawTextBackGround jump table 0x84558 (op - 0x3f): ops that fill the black bar. */
export const DIALOGUE_BAR_OPS = Object.freeze(new Set([0x3f, 0x41, 0x42, 0x43, 0x45, 0x49, 0x6a, 0x6b]));
/* UI scene 1 comp 0 (`02_t_bg`) Y: baseY 40, hp 50 (df1882_0). */
export const DIALOGUE_UI_COMP0 = Object.freeze({ y: 40, hp: 50 });
/* SetTextScript 0x89ec8 arms: [0x354] maxLines per op (default InitTextBox 2). */
/**
 * @param {any} op
 * @param {any} lcdH
 */
export function maxLinesForOp(op, lcdH = ROP4_LCD.h) {
  if (op === 0x3d || op === 0x47) return 5; // 0x8a2ec / 0x8a20c-style
  if (op === 0x48) return 3; // 0x8a20c
  if (op === 0x4d) return 5; // the op77 caption plate: `mov r3,#5; str r3,[r4,#0x354]` 0x8b384-0x8b388
  if (op === 0x4e) return Math.trunc((lcdH - 0x13) / 9); // 0x8a1e8-0x8a1fc: smull 0x38e38e39 >> 2
  return 2;
}

/* The dialogue box state right after SetTextBox for (bytes, op, mode) over a scene of map size mapW x mapH. */
/**
 * @param {any} bytes
 */
export function openDialogueBox({ bytes, op, mode, map, lcd = ROP4_LCD }) {
  const view = sceneView(lcd.w, lcd.h, map?.w ?? (lcd.w - 0x28), map?.h ?? lcd.h);
  const st = createTextBox();
  initTextBox(st);
  if (op === 0x4d) { // the op77 caption plate (EventMgr::onFunction case 0x8b35c): the flag before the box, mode 2, 5 lines, whole page
    openPlate(st, { bytes, id: 0, view });
    return { st, view, lcd };
  }
  st.op = op;
  setTextBox(st, { bytes, id: 0, mode: mode ?? 0, view });
  st.maxLines = maxLinesForOp(op, lcd.h);
  return { st, view, lcd };
}

/* Tap steps of a dialogue string: [{ index, start, len, pause, pages, page, pauseCount }]. */
/**
 * @param {any} bytes
 * @param {any} op
 */
export function dialogueSteps(bytes, { op, mode, map, lcd = ROP4_LCD }) {
  const { st } = openDialogueBox({ bytes, op, mode, map, lcd });
  const steps = [];
  let start = 0;
  let page = 0;
  const countPauses = /** @param {any} s @param {any} e */ (s, e) => { let n = 0; for (let i = s; i < e; i += 1) if (bytes[i] === 0x60) n += 1; return n; };
  for (let guard = 0; start < st.size && guard < 400; guard += 1) {
    const plen = getByteLenPrintable(bytes, st.size, start, st.wrap, st.maxLines);
    if (plen <= 0) break;
    const pauses = countPauses(start, start + plen);
    for (let k = 0; k <= pauses; k += 1) steps.push({ index: steps.length, start, len: plen, page, pauseCount: k });
    start += plen;
    page += 1;
  }
  return { steps, st };
}

/* Text of the lines a step draws (compat consumers: caption / runs) grouped by the native line y. */
/**
 * @param {any} bytes
 * @param {any} step
 * @param {any} ctx
 */
export function stepLines(bytes, step, ctx) {
  const d = drawSDKString(bytes, {
    x: 0, y: 0, width: ctx.st.wrap, start: step.start, end: step.start + step.len, mode: 0, fcolor: 0xffffff, bcolor: 0, pauseCount: step.pauseCount,
    mx: { mode: 0, fore: 0xffffff, bold: 0 },
  });
  const /** @type {any[]} */ lines = [];
  let /** @type {any} */ cur = null;
  for (const op of d.ops) {
    if (!cur || cur.y !== op.y) { cur = { y: op.y, bytes: [] }; lines.push(cur); }
    for (let k = 0; k < op.n; k += 1) cur.bytes.push(bytes[op.i + k]);
  }
  return lines.map(/** @param {any} l */ (l) => {
    try { return decodeCp949Lossy(Uint8Array.from(l.bytes)); } catch { return String.fromCharCode(...l.bytes); }
  });
}

/* Paint ONE tap step: the black bar (when the op owns one) and the page text at the native placement. */
/**
 * @param {any} ctx2d
 * @param {any} font
 * @param {any} bytes
 * @param {any} step
 * @param {any} op
 */
export function paintDialogueStep(ctx2d, font, bytes, step, { op, mode, map, lcd = ROP4_LCD, view = null, st = null, cur = null }) {
  const box = st && view ? { st, view } : openDialogueBox({ bytes, op, mode, map, lcd });
  const v = box.view;
  let bar = null;
  if (DIALOGUE_BAR_OPS.has(op)) {
    const y0 = DIALOGUE_UI_COMP0.y + Math.trunc((DIALOGUE_UI_COMP0.hp * lcd.h) / 100);
    // x = S+2 (= 0: Scene::InitVar strh r5,[r2,#2] 0xa7a9c), w = S+6 + S+2
    bar = { x: 0, y: y0 + 0x2a, w: v.s6, h: v.s8 - 0x2a - y0 };
    if (bar.w > 0 && bar.h > 0) { ctx2d.fillStyle = '#000'; ctx2d.fillRect(bar.x, bar.y, bar.w, bar.h); }
  }
  const stt = box.st;
  stt.page = step.page;
  stt.start = step.start;
  const pl = talkPlacement(stt, v, lcd.w);
  if (!pl) return { bar, placement: null, ops: [], glyphs: 0 };
  const d = drawSDKString(bytes, {
    x: pl.x, y: pl.y, width: pl.w, start: step.start, end: step.start + (cur ?? step.len), mode: pl.i4, fcolor: 0xffffff, bcolor: 0,
    sb: 0, fp: 0, b3: 1, pauseCount: step.pauseCount, mx: { mode: 0, fore: 0xffffff, bold: 0 },
  });
  const glyphs = paintOpsCtx(ctx2d, font, bytes, d.ops);
  return { bar, placement: pl, ops: d.ops, glyphs, events: d.events, paused: d.paused };
}

/* The op77 caption plate as EventMgr::PostRender draws it every frame it is up (`IsTalkState` 0x8a674 -> `bl DrawText` 0x8a688):
 *  DrawText's mode-2 y arm (0x84408: S4 + S8 / 2 - h / 2 over min(5, GetSelectBarLine) rows of 11 + 5), DrawTextFrame's mode-2 x arm
 *  (viewX + viewW / 2 centred, 0x83f24-0x83f34), white, `EFont::DrawTextEvent3` 0x83fb0 over the whole page ([start, start + cur), cur =
 *  plen). No bar: DrawTextBackGround 0x8450c fills only for the ops of its table 0x84558, and the latch holds 77 / 97 / 16 / 76 while
 *  the plate is up. Returns null when op77 raised no box. */
/**
 * @param {any} ctx2d
 * @param {any} font
 * @param {any} bytes
 * @param {any} map
 */
export function paintPlate(ctx2d, font, bytes, { map, lcd = ROP4_LCD } = {}) {
  const { st, view } = openDialogueBox({ bytes, op: 0x4d, mode: 2, map, lcd });
  if (st.id < 0) return null;
  const step = { index: 0, start: st.start, len: st.plen, page: st.page, pauseCount: st.pauseCount };
  const rec = paintDialogueStep(ctx2d, font, bytes, step, { op: 0x4d, mode: 2, map, lcd, view, st, cur: st.cur });
  return { ...rec, st, view, start: step.start, end: step.start + st.cur };
}
