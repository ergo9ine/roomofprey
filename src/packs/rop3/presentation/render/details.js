// @ts-check
/* GAME-PACK 3 (RoP3) detail paints — CharInfoMenu, EndDscMenu, KeywordDscMenu.
 *
 *  Built from the word-level decode in tests/fixtures/rop3-detail-paints-words/
 *  words.json (106 words, 60 branches, 12 GOT slots; guest3.arm32, VA == file
 *  offset, GOT base 0xa6900) and the build plan .analysis/rop3/detail-paints-
 *  words.md. The three placeholders that used to live in collection.js /
 *  secondary.js / keyword.js re-export the builders and painters HERE (one
 *  path, never two).
 *
 *  LIVE-AT-PAINT discipline: every coordinate is `CX±off / CY±off` over the
 *  live `_lcdG @0xbc1d4` words (+0x48 CX, +0x4a CY, +0x4c W, +0x4e H) the
 *  renderer receives — nothing bakes 120/200. The out-of-game shift is the
 *  `_bInGame @0xbe36c` gate the CALLER passes (`inGame`), never read here:
 *  CharInfo -12 on panels/grid and +0xb extra on the portrait (addeq @0x331b4);
 *  KeywordDsc -12 on arrows/icon/cursor/title/body/scrollbar; EndDsc has NO
 *  shift (collection-only surface — T_D_MM, constants stand).
 *
 *  TEXT SOURCES (fail closed BY NAME when a caller withholds one — never an
 *  invented string): ItemData getters resolve through src/resources/rop3/
 *  catalogs3.js (d/DI_00 cols 2..5, d/DI_01 col2, d/DI_05 col3 skip0/2/3,
 *  d/DI_06 col6 skip0/1 — all decoded); Text(bank,id) resolves through the
 *  staged `t/` banks in src/resources/rop3/texts.js (ROP3_TEXT_BANKS: 0
 *  t/T_SYS, 1 t/T_GM, 5 t/T_MAINM). The `texts(bank,id)` callback is the port's
 *  existing seam (same shape as describeMissionDraw / describeEndingGalleryDraw).
 *
 *  Art children (gbm/sprite) are origin markers + counts — child pixels are
 *  unlocated as pixels and are NEVER guessed (the port-wide precedent in
 *  paintKeywordPlan / paintEndingPlan). Panel FILLS paint their literal colour
 *  so a pixel-sampling harness can prove the rect (0xdfdfdf, blend 3 —
 *  DM_FillRectBlendingRGB @0x38fb0 per fill call site).
 */

import { layoutRoP3Text, rope3LineCount, LINE_HEIGHT } from './text.js';

function requireInt(/** @type {any} */ v, /** @type {any} */ what, /** @type {any} */ min = -Infinity, /** @type {any} */ max = Infinity) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RangeError(`rop3 details: ${what} = ${v}`);
  return v;
}

function requireFn(/** @type {any} */ fn, /** @type {any} */ name, /** @type {any} */ what) {
  if (typeof fn !== 'function') {
    throw new RangeError(`rop3 details: ${name} required (${what}) — missing text tables FAIL CLOSED by name, never invented`);
  }
  return fn;
}

/* ====================== MenuFrame_drawPageText (@0x78400) ================== */
/* ONE page-text helper for both detail bodies (MenuFrame_initPageText
 *  @0x781ac + MenuFrame_drawPageText @0x78400 + keyPageText @0x77fec paging):
 *  linesPerPage / lineSpacing / rect / scrollbar geometry + len are PARAMETERS
 *  — EndDsc 4/2/(195,94)/len 47 @0x8bcb4/0x8bcd0/0x8bce0-4/0x8bcbc,
 *  KeywordDsc 6/2/(195,94)/len 79 @0x6ae1c/0x6ae38/0x6ae48-c/0x6ae24.
 *  Page count follows the decoded MenuFrame rule
 *  `floor((HF_GetLineCount(str, w) - 1) / linesPerPage) + 1` (pack-2
 *  options-secondary.md §HelpMenu — same MenuFrame engine, re-pinned per pack
 *  by the lpp words). The pixel line step is a PORT CHOICE (lineAdvance 16;
 *  drawPageText's own loop is undecoded — same stance as pack-2's "the page
 *  clamp is a PORT CHOICE"). The scrollbar track shape is the shared
 *  MenuFrame_drawScrollBar (pack-2 @0x3aab8: 3×len at (x+1,y+7)); drawn only
 *  when pages > 1, the menu[7]>1 gate the keyword LIST proves for this engine
 *  (@0x6c10c). */
export function createPageText(/** @type {any} */ {
  x, y, w, h, linesPerPage, lineSpacing, text, color,
  scrollbar = null, lineStep = LINE_HEIGHT, page = 0, cite = '',
} = {}) {
  requireInt(x, 'pageText x'); requireInt(y, 'pageText y');
  requireInt(w, 'pageText w', 1); requireInt(h, 'pageText h', 1);
  requireInt(linesPerPage, 'pageText linesPerPage', 1);
  requireInt(lineSpacing, 'pageText lineSpacing', 0);
  if (typeof text !== 'string') throw new RangeError(`rop3 details: pageText text must be a decoded string, got ${String(text)}`);
  const lineCount = rope3LineCount(text, w);
  const pageCount = lineCount < 1 ? 1 : Math.floor((lineCount - 1) / linesPerPage) + 1;
  const layout = layoutRoP3Text(text, { width: w, maxLines: linesPerPage, lineHeight: lineStep });
  const pageIndex = Math.max(0, Math.min(pageCount - 1, page | 0));
  /** @type {any[]} */ const ops = [Object.freeze({
    kind: 'pageText', x, y, w, h, linesPerPage, lineSpacing, lineStep, color,
    pages: pageCount, cite: `MenuFrame_initPageText @0x781ac / drawPageText @0x78400 ${cite}`.trim(),
  })];
  const lines = layout.pages[pageIndex]?.lines ?? [];
  for (const line of lines) {
    ops.push(Object.freeze({
      kind: 'pageLine', x, y: y + (line.lineIndex ?? 0) * lineStep, color,
      text: line.items.map((/** @type {any} */ it) => it.char).join(''), pageIndex,
    }));
  }
  /** @type {any} */ let bar = null;
  if (scrollbar && pageCount > 1) {
    bar = Object.freeze({
      kind: 'scrollbar', x: scrollbar.x, y: scrollbar.y, len: scrollbar.len,
      pages: pageCount, cur: pageIndex + 1,
      cite: 'MenuFrame_initPageText scrollbar (track 3xlen @0x3aab8 shape, thumb UNPROVEN) ' + cite,
    });
    ops.push(bar);
  }
  return Object.freeze({
    x, y, w, h, linesPerPage, lineSpacing, pageCount, pageIndex, lineCount,
    text, color, scrollbar: bar ? Object.freeze({ ...scrollbar }) : null,
    ops: Object.freeze(ops),
  });
}

/* ============================== CharInfoMenu =============================== */
/* CharInfoMenu_drawBg @0x32bd0 (called by CharInfoMenu_Render @0x332ac).
 *  Every rect below is a fixture word: panel1 (CX-0x70 @0x32c18, CY-0x26
 *  @0x32c1c, 153 @0x32c5c, 39 @0x32c10, 0xdfdfdf @0x3327c, blend 3 @0x32c34);
 *  rows at panel y0+7 / y0+23 (`add r6,r1,#0x17 @0x32e0c`); dividers 1x11
 *  0x474138 @0x33284; grid 2x5 @0x32990/0x32998 origin (CX-0x65 @0x33030,
 *  CY+0x10) pitch (27 @0x330c8, 30 @0x33110) break at CX+7 (@0x33028);
 *  panel2 (CX-0x70 @0x32ed0, CY+0x76 @0x32ecc, 153 @0x32ef4, 20 @0x32ee4);
 *  portrait _sprCharMenu (GOT+0x988=0xb7828) at (CX+0xf @0x331d8,
 *  CY+0x28 @0x331a4, +0xb when OOG @0x331b4), SP_drawSprite @0x8af58. */
export const ROP3_CHARINFO_DETAIL = Object.freeze({
  page: Object.freeze({ outGame: 0x12, inGame: 6 }), // stuSetPage @0x32a6c / @0x32a7c
  topPanel: Object.freeze({ xSub: 0x70, ySub: 0x26, w: 153, h: 39, rgb: '#dfdfdf', level: 3 }),
  bottomPanel: Object.freeze({ xSub: 0x70, yAdd: 0x76, w: 153, h: 20, rgb: '#dfdfdf', level: 3 }),
  oogShift: -12, // @0x32c0c (add #0xfff4 when _bInGame == 0)
  rows: Object.freeze([7, 23]), // y0-relative @0x32c84-adjacent / add #0x17 @0x32e0c
  divider: Object.freeze({ w: 1, h: 11, rgb: '#474138' }), // w #1 @0x32cbc, h #0xb @0x32cd0, lit @0x33284
  leftXSub: 0x69, midXSub: 0xe, nameXSub: 0x63, sexXSub: 0x3d, rightXAdd: 0x20, rightW: 50,
  // name: `add r8,r6,#7 @0x32c84` = CX-0x69 (divider); text `add r3,r8,#6 @0x32cf8` = CX-0x63
  nameFg: '#ffffff', nameOutline: '#36342c', // fg mvn @0x32cec; outline lit @0x33288
  bodyRgb: '#cbcbcb', // age/job/height lit @0x33294
  titleXAdd: 0xa, titleYAdd: 5, // panel2 + (0xa @0x32f44, 5 @0x32f3c)
  titleOutlineRgb: '#494949', titleTextOutlineRgb: '#36342c', // @0x3262c / @0x32630
  grid: Object.freeze({ xSub: 0x65, yAdd: 0x10, rows: 2, cols: 5, xPitch: 27, yPitch: 30, breakAdd: 7 }),
  icon: Object.freeze({ record: '_cGMImage', childNorm: 0xb, childSel: 0xd, overlayChild: 0x10, overlayDx: -3, overlayDy: 9 }),
  portrait: Object.freeze({ record: '_sprCharMenu', xAdd: 0xf, yAdd: 0x28, oogYAdd: 0xb, flags: 0x12 }),
  ageText: Object.freeze({ bank: 0, id: 0x15 }), // Text(0,0x15) format @0x32d84
  heightText: Object.freeze({ bank: 0, id: 0x16 }), // Text(0,0x16) format @0x32e78
  subtitle: Object.freeze({ bank: 5, id: 0xa, xAdd: 0x1c }), // out-of-game header @0x332dc/0x332f0
});

/** MC_knlSprintk parity: one numeric substitution into the decoded format. */
export function formatOne(/** @type {any} */ template, /** @type {any} */ value) {
  if (typeof template !== 'string') throw new RangeError(`rop3 details: format template must be a decoded string, got ${String(template)}`);
  return template.replace(/%[ds]/, String(value));
}

/* The profile grid loop of describeCharInfoDraw (drawIcon states). */
function charInfoGridOps(/** @type {any} */ { ops, D, CX, CY, oog, jx, jy, charId, selected, getSwitchProfile }) {
  const g = D.grid;
  const sentinel = CX + g.breakAdd; // add sb,r7,#7 @0x33028 — the loop breaks past it
  for (let r = 0; r < g.rows; r += 1) {
    for (let c = 0; c < g.cols; c += 1) {
      const cell = r * g.cols + c;
      const x = CX - g.xSub + c * g.xPitch + (Array.isArray(jx) ? (jx[cell] ?? 0) : 0);
      if (x > sentinel) break;
      const y = CY + g.yAdd + oog + r * g.yPitch + (Array.isArray(jy) ? (jy[cell] ?? 0) : 0);
      const pid = charId * 10 + cell; // catalogs3 g1: pid = char*10 + trait
      const state = getSwitchProfile(pid);
      if (!Number.isInteger(state) || state < 0 || state > 3) {
        throw new RangeError(`rop3 details: CharInfoMenu switchProfile ${pid} = ${state} is not 0..3`);
      }
      if (state === 0) continue; // empty/locked draws nothing
      if (state === 2) {
        ops.push(Object.freeze({ kind: 'gbm', record: D.icon.record, child: D.icon.childSel, x, y, anchor: 9, cell, state, cite: 'drawIcon @0x330b0 state-2 child 0xd' }));
        ops.push(Object.freeze({ kind: 'gbm', record: D.icon.record, child: D.icon.overlayChild, x: x + D.icon.overlayDx, y: y + D.icon.overlayDy, anchor: 9, cell, overlay: true, cite: 'state-2 overlay child 0x10 at (x-3,y+9)' }));
      } else if (cell === selected) {
        ops.push(Object.freeze({ kind: 'gbm', record: D.icon.record, child: D.icon.childSel, x, y, anchor: 9, cell, state, cite: 'drawIcon state 1/3 selected child 0xd' }));
        ops.push(Object.freeze({ kind: 'cmEff', x, y, cell, cite: 'MenuFrame_drawCMEff @0x78a98 (via drawIcon @0x3277c)' }));
      } else {
        ops.push(Object.freeze({ kind: 'gbm', record: D.icon.record, child: D.icon.childNorm, x, y, anchor: 9, cell, state, cite: 'drawIcon state 1/3 unselected child 0xb' }));
      }
    }
  }
}

/** Ordered CharInfoMenu_drawBg plan over LIVE CX/CY + the `inGame` flag the
 *  caller passes. Every text getter is REQUIRED (fail closed by name). */
export function describeCharInfoDraw(/** @type {any} */ {
  CX, CY, inGame = false, charId = 0, selected = 0,
  getCharName, getCharSex, getCharAge, getCharJob, getCharHeight,
  getProfileSubect, getSwitchProfile, texts,
  jx = null, jy = null, portraitAction = 0,
} = {}) {
  requireInt(CX, 'CX'); requireInt(CY, 'CY');
  requireInt(charId, 'charId', 0); requireInt(selected, 'selected', 0, 9);
  requireFn(getCharName, 'getCharName', 'ItemData_getCharName @0x6a67c, d/DI_00 col5 skip0');
  requireFn(getCharSex, 'getCharSex', 'ItemData_getCharSex @0x6a750, d/DI_00 col3');
  requireFn(getCharAge, 'getCharAge', 'ItemData_getCharAge @0x6a760, d/DI_00 col2');
  requireFn(getCharJob, 'getCharJob', 'ItemData_getCharJob @0x6a668, d/DI_00 col5 skip1');
  requireFn(getCharHeight, 'getCharHeight', 'ItemData_getCharHeight @0x6a740, d/DI_00 col4');
  requireFn(getProfileSubect, 'getProfileSubect', 'ItemData_getProfileSubect @0x6a640, d/DI_01 col2');
  requireFn(getSwitchProfile, 'getSwitchProfile', 'GameData_getSwitchProfile @0x4cc38 (2-bit bank)');
  requireFn(texts, 'texts', 'Text(bank,id) reader (t/ banks via resources/rop3/texts.js)');
  const D = ROP3_CHARINFO_DETAIL;
  const oog = inGame ? 0 : D.oogShift;
  const top = { x: CX - D.topPanel.xSub, y: CY - D.topPanel.ySub + oog, w: D.topPanel.w, h: D.topPanel.h };
  const bottom = { x: CX - D.bottomPanel.xSub, y: CY + D.bottomPanel.yAdd + oog, w: D.bottomPanel.w, h: D.bottomPanel.h };
  const row0 = top.y + D.rows[0];
  const row1 = top.y + D.rows[1];
  /** @type {any[]} */ const ops = [];
  if (!inGame) {
    ops.push(Object.freeze({
      kind: 'text', x: CX + D.subtitle.xAdd, text: texts(D.subtitle.bank, D.subtitle.id),
      cite: 'MainMenu_drawSubTitle(Text(5,0xa)) @0x332dc — y UNPROVEN, marker-only',
    }));
  }
  ops.push(Object.freeze({
    kind: 'fillBlend', ...top, rgb: D.topPanel.rgb, level: D.topPanel.level,
    cite: 'DM_FillRectBlendingRGB @0x32c68 (x @0x32c18, y @0x32c1c, w @0x32c5c, h @0x32c10, lit @0x3327c, blend @0x32c34)',
  }));
  const d = D.divider;
  for (const ry of [row0, row1]) {
    ops.push(Object.freeze({ kind: 'fill', x: CX - D.leftXSub, y: ry, w: d.w, h: d.h, rgb: d.rgb, cite: 'divider 1x11 0x474138 @0x33284' }));
    ops.push(Object.freeze({ kind: 'fill', x: CX - D.midXSub, y: ry, w: d.w, h: d.h, rgb: d.rgb, cite: 'divider 1x11 0x474138 @0x33284 (right pair)' }));
  }
  ops.push(Object.freeze({
    kind: 'outlineText', x: CX - D.nameXSub, y: row0, text: String(getCharName(charId)),
    fg: D.nameFg, outline: D.nameOutline, cite: 'ItemData_getCharName @0x32ca0 drawn ItemData_DrawOutlineText @0x32d1c',
  }));
  const sex = getCharSex(charId);
  if (sex !== 0 && sex !== 1) throw new RangeError(`rop3 details: CharInfoMenu sex of char ${charId} = ${sex} is not 0/1`);
  ops.push(Object.freeze({
    kind: 'gbm', record: D.icon.record, child: 2 + sex, x: CX - D.sexXSub, y: row0, anchor: 9,
    cite: 'Gbm_DrawGbmImg(_cGMImage, 2+sex) @0x32d50 (x @0x32d30)',
  }));
  ops.push(Object.freeze({
    kind: 'textAnchor', x: CX + D.rightXAdd, y: row0, w: D.rightW, anchor: 2, rgb: D.bodyRgb,
    text: formatOne(texts(D.ageText.bank, D.ageText.id), getCharAge(charId)),
    cite: 'Text(0,0x15) @0x32d84 via MC_knlSprintk @0x32dc0, HF_DrawTextAnchorH @0x32df4 (x @0x32dbc, w @0x32de4, lit @0x33294)',
  }));
  ops.push(Object.freeze({
    kind: 'text', x: CX - D.nameXSub, y: row1, rgb: D.bodyRgb, text: String(getCharJob(charId)),
    cite: 'ItemData_getCharJob @0x32e2c via ItemData_DrawText @0x32e4c',
  }));
  ops.push(Object.freeze({
    kind: 'textAnchor', x: CX + D.rightXAdd, y: row1, w: D.rightW, anchor: 2, rgb: D.bodyRgb,
    text: formatOne(texts(D.heightText.bank, D.heightText.id), getCharHeight(charId)),
    cite: 'Text(0,0x16) @0x32e78 via MC_knlSprintk @0x32e98, HF_DrawTextAnchorH',
  }));
  ops.push(Object.freeze({
    kind: 'fillBlend', ...bottom, rgb: D.bottomPanel.rgb, level: D.bottomPanel.level,
    cite: 'DM_FillRectBlendingRGB @0x32f08 (x @0x32ed0, y @0x32ecc, w @0x32ef4, h @0x32ee4)',
  }));
  ops.push(Object.freeze({
    kind: 'outlineText', x: bottom.x + D.titleXAdd, y: bottom.y + D.titleYAdd,
    text: `${String(selected + 1).padStart(2, '0')}.${getProfileSubect(charId * 10 + selected)}`,
    fg: D.nameFg, outline: D.titleOutlineRgb, textOutline: D.titleTextOutlineRgb,
    cite: 'ItemData_getProfileSubect @0x32f38 via CharInfoMenu_drawTitle @0x32f64 ("%02d." lit @0x9fb58, add #1 @0x32500)',
  }));
  charInfoGridOps({ ops, D, CX, CY, oog, jx, jy, charId, selected, getSwitchProfile });
  ops.push(Object.freeze({
    kind: 'sprite', record: D.portrait.record, x: CX + D.portrait.xAdd,
    y: CY + D.portrait.yAdd + (inGame ? 0 : D.portrait.oogYAdd), // CY+0x28 IG / CY+0x33 OOG
    action: requireInt(portraitAction, 'portraitAction', 0, 21), dir: 0, cell: 0, flags: D.portrait.flags,
    cite: 'SP_drawSprite(_sprCharMenu @0xb7828) @0x331fc (x @0x331d8, y @0x331a4, addeq +0xb @0x331b4)',
  }));
  return Object.freeze({ top, bottom, row0, row1, ops: Object.freeze(ops) });
}

/** Exec a CharInfo plan: panels/dividers paint their colour, gbm/sprite/text
 *  ops are origin markers. A missing sink throws — the paint never silences. */
function paintCharInfoOp(/** @type {any} */ sink, /** @type {any} */ op, /** @type {any} */ audit) {
  if (op.kind === 'fillBlend') { sink.fillRect(op.x, op.y, op.w, op.h, op.rgb); audit.panels += 1; return; }
  if (op.kind === 'fill') { sink.fillRect(op.x, op.y, op.w, op.h, op.rgb); audit.dividers += 1; return; }
  if (op.kind === 'gbm') {
    sink.fillRect(op.x, op.y, 1, 1);
    if (op.overlay) audit.overlays += 1; else audit.icons += 1;
    return;
  }
  if (op.kind === 'cmEff') { sink.fillRect(op.x, op.y, 1, 1); audit.cursorEff += 1; return; }
  if (op.kind === 'sprite') { sink.fillRect(op.x, op.y, 1, 1); audit.portrait += 1; return; }
  if (op.kind === 'outlineText' || op.kind === 'text' || op.kind === 'textAnchor') {
    if (Number.isInteger(op.y)) { sink.fillRect(op.x, op.y, 1, 1); audit.text += 1; }
  }
}

export function paintCharInfoPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 CharInfoMenu detail paint: fillRect-shaped sink required');
  }
  if (!plan || !Array.isArray(plan.ops)) throw new RangeError('rop3 CharInfoMenu detail paint: describeCharInfoDraw plan required');
  const audit = { panels: 0, dividers: 0, icons: 0, overlays: 0, cursorEff: 0, portrait: 0, text: 0 };
  for (const op of plan.ops) paintCharInfoOp(sink, op, audit);
  return Object.freeze(audit);
}

/* =============================== CharDscMenu =============================== */
/* CharDscMenu_Render @0x326e0 (+ drawBg @0x321e0 / drawText @0x32634 /
 *  selectInfo @0x31fb4 / checkTouchPoint @0x31ebc). In-game uses _bInGame != 0
 *  with paper gate 8; out-of-game adds MainMenu_drawCollTitle(0xb) +
 *  MainMenu_drawSubTitle(Text(5,0xa), CX+0x1c) @0x32704..0x32730 and shifts
 *  all content by oogShift = -12 (@0x32218, @0x32660, @0x31fec).
 *  Icon _cGMImage child 0xd at (CX-8, CY-0x23+oog) @0x3221c..0x32238; when
 *  profileCount > 1 (@0x32248), arrows _cCMImage 0xb/0xc at (CX-0x30 / CX+0x1b,
 *  CY-0x22+oog) @0x32250..0x32388; titlePanel (CX-0x70, CY-9+oog, 224x20,
 *  #dfdfdf, blend 3) @0x32390..0x323c4; body 6 lines/page, spacing 2,
 *  (CX-0x6b, CY+0x1d+oog, 198x94) scrollbar (CX+0x6b, CY+0x25+oog, len 79)
 *  @0x32038..0x320b4, colour 0x464646 @0x326dc. */
export const ROP3_CHAR_DSC_DETAIL = Object.freeze({
  page: Object.freeze({ outGame: 0x13, inGame: 7 }),
  oogShift: -12,
  subtitle: Object.freeze({ bank: 5, id: 0xa, xAdd: 0x1c, ySub: 0x44 }),
  icon: Object.freeze({ record: '_cGMImage', child: 0xd, xSub: 8, ySub: 0x23, anchor: 9 }),
  arrows: Object.freeze({ record: '_cCMImage', leftChild: 0xb, rightChild: 0xc, leftXSub: 0x30, rightXAdd: 0x1b, ySub: 0x22, anchor: 9 }),
  titlePanel: Object.freeze({ xSub: 0x70, ySub: 9, w: 224, h: 20, rgb: '#dfdfdf', level: 3 }),
  title: Object.freeze({ x: 0, ySub: 5, fg: '#ffffff', outline: '#494949', textOutline: '#36342c' }),
  body: Object.freeze({
    xSub: 0x6b, yAdd: 0x1d, w: 198, h: 94, linesPerPage: 6, lineSpacing: 2, rgb: '#464646',
    scrollbar: Object.freeze({ xAdd: 0x6b, yAdd: 0x25, len: 79 }),
  }),
});

export function describeCharDscDraw(/** @type {any} */ {
  CX, CY, inGame = false, profileId = 0, selected = 0, profileCount = 2, page = 0,
  getProfileSubect, getProfileDsc, texts = null,
} = {}) {
  requireInt(CX, 'CX'); requireInt(CY, 'CY');
  requireInt(profileId, 'profileId', 0); requireInt(selected, 'selected', 0);
  requireInt(profileCount, 'profileCount', 1);
  requireFn(getProfileSubect, 'getProfileSubect', 'ItemData_getProfileSubect @0x6a640');
  requireFn(getProfileDsc, 'getProfileDsc', 'ItemData_getProfileDsc @0x6a62c');
  if (!inGame) requireFn(texts, 'texts', 'Text(bank,id) reader (t/T_MAINM subtitle)');
  const D = ROP3_CHAR_DSC_DETAIL;
  const oog = inGame ? 0 : D.oogShift;
  /** @type {any[]} */ const ops = [];
  if (!inGame) {
    ops.push(Object.freeze({
      kind: 'text', x: CX + D.subtitle.xAdd, y: CY - D.subtitle.ySub, text: texts(D.subtitle.bank, D.subtitle.id),
      cite: 'MainMenu_drawCollTitle(0xb) + MainMenu_drawSubTitle(Text(5,0xa), CX+0x1c) @0x32704..0x32730',
    }));
  }
  ops.push(Object.freeze({
    kind: 'gbm', record: D.icon.record, child: D.icon.child, x: CX - D.icon.xSub, y: CY - D.icon.ySub + oog, anchor: D.icon.anchor,
    cite: 'Gbm_DrawGbmImg(_cGMImage,0xd) @0x32238 (x @0x32228, y @0x3221c)',
  }));
  if (profileCount > 1) {
    const ay = CY - D.arrows.ySub + oog;
    ops.push(Object.freeze({ kind: 'gbm', record: D.arrows.record, child: D.arrows.leftChild, x: CX - D.arrows.leftXSub, y: ay, anchor: D.arrows.anchor, arrow: 'left', cite: 'Gbm_getGbm(_cCMImage,0xb) @0x32284 (CX-0x30 @0x3225c, CY-0x22 @0x3226c)' }));
    ops.push(Object.freeze({ kind: 'gbm', record: D.arrows.record, child: D.arrows.rightChild, x: CX + D.arrows.rightXAdd, y: ay, anchor: D.arrows.anchor, arrow: 'right', cite: 'Gbm_getGbm(_cCMImage,0xc) @0x3231c (CX+0x1b @0x32308, CY-0x22 @0x32304)' }));
  }
  ops.push(Object.freeze({
    kind: 'fillBlend', x: CX - D.titlePanel.xSub, y: CY - D.titlePanel.ySub + oog, w: D.titlePanel.w, h: D.titlePanel.h,
    rgb: D.titlePanel.rgb, level: D.titlePanel.level,
    cite: 'DM_FillRectBlendingRGB @0x323c4 (CX-0x70 @0x323b8, CY-9 @0x323b0, 224 @0x323bc, 20 @0x32390)',
  }));
  ops.push(Object.freeze({
    kind: 'outlineText', x: CX + D.title.x, y: CY - D.title.ySub + oog,
    text: `${String(selected + 1).padStart(2, '0')}.${getProfileSubect(profileId)}`,
    fg: D.title.fg, outline: D.title.outline, textOutline: D.title.textOutline,
    cite: 'CharInfoMenu_drawTitle @0x324f8 from @0x326b0 (x CX @0x32690, y CY-5 @0x32694)',
  }));
  const body = createPageText({
    x: CX - D.body.xSub, y: CY + D.body.yAdd + oog, w: D.body.w, h: D.body.h,
    linesPerPage: D.body.linesPerPage, lineSpacing: D.body.lineSpacing, color: D.body.rgb,
    text: String(getProfileDsc(profileId)), page,
    scrollbar: { x: CX + D.body.scrollbar.xAdd, y: CY + D.body.scrollbar.yAdd + oog, len: D.body.scrollbar.len },
    cite: 'CharDscMenu_selectInfo @0x31fb4 (x @0x32060, y @0x3205c, w 198 @0x320a0, lpp 6 @0x32074, bar len 79 @0x3207c)',
  });
  ops.push(...body.ops);
  return Object.freeze({ body, ops: Object.freeze(ops) });
}

export function paintCharDscPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 CharDscMenu detail paint: fillRect-shaped sink required');
  }
  if (!plan || !Array.isArray(plan.ops)) throw new RangeError('rop3 CharDscMenu detail paint: describeCharDscDraw plan required');
  const audit = { panels: 0, arrows: 0, icon: 0, lines: 0, scrollbar: 0, text: 0 };
  for (const op of plan.ops) {
    if (op.kind === 'fillBlend') { sink.fillRect(op.x, op.y, op.w, op.h, op.rgb); audit.panels += 1; }
    else if (op.kind === 'gbm') {
      sink.fillRect(op.x, op.y, 1, 1);
      if (op.arrow) audit.arrows += 1; else audit.icon += 1;
    } else if (op.kind === 'pageLine') { sink.fillRect(op.x, op.y, 1, 1); audit.lines += 1; }
    else if (op.kind === 'scrollbar') { sink.fillRect(op.x + 1, op.y + 7, 3, op.len, '#ffffff'); audit.scrollbar += 1; }
    else if (op.kind === 'outlineText' || op.kind === 'text') { sink.fillRect(op.x, op.y, 1, 1); audit.text += 1; }
  }
  return Object.freeze(audit);
}

/* ================================ EndDscMenu =============================== */
/* EndDscMenu_drawText @0x8bd08 (called by EndDscMenu_Render @0x8c110). No
 *  OOG shift (collection-only). Words: title panel (CX-0x70 @0x8bf38,
 *  CY-0xe @0x8bf3c, 225 @0x8bf40, 20 @0x8bf18, 0xdfdfdf @0x8c104, blend 3);
 *  arrows _cCMImage (0xbe3e4) 0xb/0xc at (CX-0x2a, CY-0x27) / (CX+0x21,
 *  CY-0x27) @0x8bd38..@0x8be68; main art _cGMImage child 0xd at (CX, CY-0x29)
 *  @0x8be74..@0x8bea4; cursor (CX-8 @0x8bea8, CY-0x2f @0x8beb4); body 4/2/
 *  (CX-0x65 @0x8bca0, CY+0xf @0x8bc9c, 195 @0x8bce0, 94 @0x8bce4) scrollbar
 *  (CX+0x64 @0x8bc98, CY+0x1a @0x8bc90, len 47 @0x8bcbc) colour 0x37322a
 *  @0x8c108; hint panel (CX-0x71 @0x8c028, CY+0x5d @0x8c02c, 226 @0x8c030, 40
 *  @0x8c004); hint icon _cMMImage child 3 (CX-0x6f @0x8c04c, CY+0x53 @0x8c054);
 *  hint text getEndHint (CX-0x69 @0x8c090, CY+0x62 @0x8c08c, w 210 @0x8c094). */
export const ROP3_ENDDSC_DETAIL = Object.freeze({
  titlePanel: Object.freeze({ xSub: 0x70, ySub: 0x0e, w: 225, h: 20, rgb: '#dfdfdf', level: 3 }),
  hintPanel: Object.freeze({ xSub: 0x71, yAdd: 0x5d, w: 226, h: 40, rgb: '#dfdfdf', level: 3 }),
  art: Object.freeze({
    arrowRecord: '_cCMImage', childBlendNorm: 0xb, childBlendSel: 0xc, xSub: 0x2a, rightXAdd: 0x21, ySub: 0x27,
    record: '_cGMImage', childMain: 0xd, mainXAdd: 0, mainYSub: 0x29, anchor: 9,
  }),
  cursor: Object.freeze({ xSub: 8, ySub: 0x2f }),
  title: Object.freeze({ xSub: 0x67, ySub: 0x0a, fg: '#ffffff', outline: '#494949', textOutline: '#36342c' }),
  lockedTitle: Object.freeze({ bank: 5, id: 0x13 }), // Text(5,0x13) "???" @0x8bf7c
  lockedSubtitle: Object.freeze({ bank: 5, id: 0x12, xSub: 0x65, yAdd: 0x0f }), // @0x8bfa4/0x8bfd8/0x8bfd0
  body: Object.freeze({
    xSub: 0x65, yAdd: 0x0f, w: 195, h: 94, linesPerPage: 4, lineSpacing: 2, rgb: '#37322a',
    scrollbar: Object.freeze({ xAdd: 0x64, yAdd: 0x1a, len: 47 }),
  }),
  hintIcon: Object.freeze({ record: '_cMMImage', child: 3, xSub: 0x6f, yAdd: 0x53, anchor: 9 }),
  hintText: Object.freeze({ xSub: 0x69, yAdd: 0x62, w: 210, fg: '#ffffff' }),
});

export function describeEndDscDraw(/** @type {any} */ {
  CX, CY, endingId = 0, page = 0,
  getEndSwitch, getEndTitle, getEndDsc, getEndHint, texts,
} = {}) {
  requireInt(CX, 'CX'); requireInt(CY, 'CY'); requireInt(endingId, 'endingId', 0);
  requireFn(getEndSwitch, 'getEndSwitch', 'GameData_getSwitchEnd @0x4ce30 (reader decides locked/unlocked)');
  requireFn(getEndHint, 'getEndHint', 'ItemData_getEndHint @0x6a5dc (d/DI_05 col3 skip3) — drawn in BOTH arms');
  requireFn(texts, 'texts', 'Text(bank,id) reader (t/T_MAINM for the locked arms)');
  const D = ROP3_ENDDSC_DETAIL;
  const unlocked = !!getEndSwitch(endingId);
  if (unlocked) {
    requireFn(getEndTitle, 'getEndTitle', 'ItemData_getEndTitle @0x6a618 (unlocked title)');
    requireFn(getEndDsc, 'getEndDsc', 'ItemData_getEndDsc @0x6a5f0 (unlocked body text)');
  }
  /** @type {any[]} */ const ops = [];
  ops.push(Object.freeze({ kind: 'gbm', record: D.art.arrowRecord, child: D.art.childBlendNorm, x: CX - D.art.xSub, y: CY - D.art.ySub, alpha: true, cite: 'Gbm_getGbm(_cCMImage,0xb) @0x8bd6c blended at (CX-0x2a @0x8bd54, CY-0x27 @0x8bd40)' }));
  ops.push(Object.freeze({ kind: 'gbm', record: D.art.arrowRecord, child: D.art.childBlendSel, x: CX + D.art.rightXAdd, y: CY - D.art.ySub, alpha: true, cite: 'Gbm_getGbm(_cCMImage,0xc) @0x8bdfc blended at (CX+0x21 @0x8bdf0, CY-0x27)' }));
  ops.push(Object.freeze({ kind: 'gbm', record: D.art.record, child: D.art.childMain, x: CX + D.art.mainXAdd, y: CY - D.art.mainYSub, anchor: D.art.anchor, cite: 'Gbm_DrawGbmImg(_cGMImage,0xd) @0x8bea4 (x @0x8be88, y @0x8be78)' }));
  ops.push(Object.freeze({ kind: 'cmEff', x: CX - D.cursor.xSub, y: CY - D.cursor.ySub, cite: 'MenuFrame_drawCMEff @0x8bf14 (x @0x8bea8, y @0x8beb4)' }));
  ops.push(Object.freeze({
    kind: 'fillBlend', x: CX - D.titlePanel.xSub, y: CY - D.titlePanel.ySub, w: D.titlePanel.w, h: D.titlePanel.h,
    rgb: D.titlePanel.rgb, level: D.titlePanel.level,
    cite: 'DM_FillRectBlendingRGB @0x8bf48 (x @0x8bf38, y @0x8bf3c, w @0x8bf40, h @0x8bf18, lit @0x8c104)',
  }));
  /** @type {any} */ let body = null;
  if (unlocked) {
    ops.push(Object.freeze({
      kind: 'outlineText', x: CX - D.title.xSub, y: CY - D.title.ySub, text: String(getEndTitle(endingId)),
      fg: D.title.fg, outline: D.title.outline, textOutline: D.title.textOutline,
      cite: 'ItemData_getEndTitle @0x8c0ac via CharInfoMenu_drawTitle @0x8c0d0',
    }));
    body = createPageText({
      x: CX - D.body.xSub, y: CY + D.body.yAdd, w: D.body.w, h: D.body.h,
      linesPerPage: D.body.linesPerPage, lineSpacing: D.body.lineSpacing, color: D.body.rgb,
      text: String(getEndDsc(endingId)), page,
      scrollbar: { x: CX + D.body.scrollbar.xAdd, y: CY + D.body.scrollbar.yAdd, len: D.body.scrollbar.len },
      cite: 'EndDscMenu_selectEnding @0x8bc58 init (rect @0x8bca0/0x8bc9c, lpp #4 @0x8bcb4, spacing #2 @0x8bcd0, bar @0x8bc98/0x8bc90/#0x2f @0x8bcbc)',
    });
    ops.push(...body.ops);
  } else {
    ops.push(Object.freeze({
      kind: 'outlineText', x: CX - D.title.xSub, y: CY - D.title.ySub,
      text: texts(D.lockedTitle.bank, D.lockedTitle.id), fg: D.title.fg, outline: D.title.outline, textOutline: D.title.textOutline,
      cite: 'Text(5,0x13) @0x8bf7c via CharInfoMenu_drawTitle (locked ending)',
    }));
    ops.push(Object.freeze({
      kind: 'textAnchor', x: CX - D.lockedSubtitle.xSub, y: CY + D.lockedSubtitle.yAdd,
      rgb: D.body.rgb, text: texts(D.lockedSubtitle.bank, D.lockedSubtitle.id),
      cite: 'Text(5,0x12) @0x8bfa4 via HF_DrawTextAnchorH @0x8bfff (x @0x8bfd8, y @0x8bfd0, lit @0x8c108)',
    }));
  }
  ops.push(Object.freeze({
    kind: 'fillBlend', x: CX - D.hintPanel.xSub, y: CY + D.hintPanel.yAdd, w: D.hintPanel.w, h: D.hintPanel.h,
    rgb: D.hintPanel.rgb, level: D.hintPanel.level,
    cite: 'DM_FillRectBlendingRGB @0x8c038 (x @0x8c028, y @0x8c02c, w @0x8c030, h @0x8c004)',
  }));
  ops.push(Object.freeze({ kind: 'gbm', record: D.hintIcon.record, child: D.hintIcon.child, x: CX - D.hintIcon.xSub, y: CY + D.hintIcon.yAdd, anchor: D.hintIcon.anchor, cite: 'Gbm_DrawGbmImg(_cMMImage,3) @0x8c060 (x @0x8c04c, y @0x8c054)' }));
  ops.push(Object.freeze({
    kind: 'textAnchor', x: CX - D.hintText.xSub, y: CY + D.hintText.yAdd, w: D.hintText.w, fg: D.hintText.fg,
    text: String(getEndHint(endingId)), cite: 'ItemData_getEndHint @0x8c06c via ItemData_DrawTextAnchor @0x8c09c (x @0x8c090, y @0x8c08c, w @0x8c094)',
  }));
  return Object.freeze({ unlocked, body, ops: Object.freeze(ops) });
}

/** Exec an EndDsc plan: panels paint colour, the scrollbar track paints its
 *  3xlen span, art/text ops are origin markers. */
function paintEndDscOp(/** @type {any} */ sink, /** @type {any} */ op, /** @type {any} */ audit) {
  if (op.kind === 'fillBlend') { sink.fillRect(op.x, op.y, op.w, op.h, op.rgb); audit.panels += 1; return; }
  if (op.kind === 'gbm') { sink.fillRect(op.x, op.y, 1, 1); audit.art += 1; return; }
  if (op.kind === 'cmEff') { sink.fillRect(op.x, op.y, 1, 1); audit.cursor += 1; return; }
  if (op.kind === 'pageLine') { sink.fillRect(op.x, op.y, 1, 1); audit.lines += 1; return; }
  if (op.kind === 'scrollbar') { sink.fillRect(op.x + 1, op.y + 7, 3, op.len, '#ffffff'); audit.scrollbar += 1; return; }
  if (op.kind === 'outlineText' || op.kind === 'textAnchor') { sink.fillRect(op.x, op.y, 1, 1); audit.text += 1; }
}

export function paintEndDscPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 EndDscMenu detail paint: fillRect-shaped sink required');
  }
  if (!plan || !Array.isArray(plan.ops)) throw new RangeError('rop3 EndDscMenu detail paint: describeEndDscDraw plan required');
  const audit = { panels: 0, art: 0, cursor: 0, lines: 0, scrollbar: 0, text: 0 };
  for (const op of plan.ops) paintEndDscOp(sink, op, audit);
  return Object.freeze(audit);
}

/* ============================== KeywordDscMenu ============================= */
/* KeywordDscMenu_drawBg @0x6b128 + drawText @0x6aec0 (Render @0x6b514).
 *  OOG shift -12 (0xfff4 @0x6b160) on arrows/icon/cursor/title/body/scrollbar
 *  and the close-up panel. Words: arrows (CX-0x2a @0x6b19c / CX+0x21 @0x6b234,
 *  CY-0x1b @0x6b178) _cGMImage child 0xb; icon (CX @0x6b2c0, CY-0x1d @0x6b2b8)
 *  child 0xd; cursor (CX-8 @0x6b2f4, CY-0x23 = -0x1d-6 @0x6b2f8); title panel
 *  (CX-0x70 @0x6af24, CY-2 @0x6aefc, 225 @0x6af20, 22 @0x6af04, 0xdfdfdf
 *  @0x6b114); body (CX-0x65 @0x6ae08, CY+0x1d @0x6ae04, 195 @0x6ae48, 94
 *  @0x6ae4c) 6 lines @0x6ae1c spacing 2 @0x6ae38 scrollbar (CX+0x69 @0x6adf4,
 *  CY+0x29 @0x6adfc, len 79 @0x6ae24) colour 0x464646 @0x6b120; close-up
 *  panel 225x186 @0x6b678 family. */
export const ROP3_KEYWORD_DSC_DETAIL = Object.freeze({
  oogShift: -12,
  arrows: Object.freeze({ record: '_cCMImage', leftChild: 0xb, rightChild: 0xc, leftXSub: 0x2a, rightXAdd: 0x21, ySub: 0x1b }),
  icon: Object.freeze({ record: '_cGMImage', child: 0xd, ySub: 0x1d, anchor: 9 }),
  cursor: Object.freeze({ xSub: 8, yFromIconSub: 6 }), // cursor y = icon y - 6 = CY-0x23
  titlePanel: Object.freeze({ xSub: 0x70, ySub: 2, w: 225, h: 20, rgb: '#dfdfdf', level: 3 }),
  titleX: 0, titleYAdd: 2, // subject via CharInfoMenu_drawTitle @0x6b05c at (CX @0x6b03c, CY+2)
  lockedTitle: Object.freeze({ bank: 1, id: 0x15 }), // Text(1,0x15) "미입수 키워드" @0x6af7c / @0x6b09c
  lockedSubtitle: Object.freeze({ bank: 1, id: 0x15, yAdd: 0x29, rgb: '#464646' }), // @0x6afc8/0x6afb8, lit @0x6b120
  unearnedNote: Object.freeze({ bank: 1, id: 0x16, yAdd: 0x29, titleRgb: '#677138', rgb: '#464646' }), // @0x6b094/0x6b0f4, lit @0x6b124/@0x6b120
  body: Object.freeze({
    xSub: 0x65, yAdd: 0x1d, w: 195, h: 94, linesPerPage: 6, lineSpacing: 2, rgb: '#464646',
    scrollbar: Object.freeze({ xAdd: 0x69, yAdd: 0x29, len: 79 }),
  }),
  closeUp: Object.freeze({ xSub: 0x70, ySub: 0x26, w: 225, h: 186, rgb: '#dfdfdf', level: 3, imgXSub: 0x3b, imgYSub: 0x3b }),
});

export function describeKeywordDscDraw(/** @type {any} */ {
  CX, CY, inGame = false, keywordId = 0, page = 0,
  getSwitchKeyword, getKeywordSubject, getKeywordDsc, texts, isKeyImgShow = false,
} = {}) {
  requireInt(CX, 'CX'); requireInt(CY, 'CY'); requireInt(keywordId, 'keywordId', 0);
  requireFn(getSwitchKeyword, 'getSwitchKeyword', 'GameData_getSwitchKeyword @0x4cd48 (reader decides the three arms)');
  requireFn(texts, 'texts', 'Text(bank,id) reader (t/T_GM locked/unearned strings)');
  const D = ROP3_KEYWORD_DSC_DETAIL;
  const oog = inGame ? 0 : D.oogShift;
  const sw = getSwitchKeyword(keywordId);
  if (!Number.isInteger(sw) || sw < 0 || sw > 3) {
    throw new RangeError(`rop3 details: KeywordDsc switch ${keywordId} = ${sw} is not 0..3`);
  }
  const unlocked = sw > 1;
  if (unlocked) {
    requireFn(getKeywordSubject, 'getKeywordSubject', 'ItemData_getKeywordSubect @0x6a5c8 (d/DI_06 col6 skip0)');
    requireFn(getKeywordDsc, 'getKeywordDsc', 'ItemData_getKeywordDsc @0x6a5b4 (d/DI_06 col6 skip1)');
  }
  const ay = CY - D.arrows.ySub + oog;
  /** @type {any[]} */ const ops = [];
  ops.push(Object.freeze({ kind: 'gbm', record: D.arrows.record, child: D.arrows.leftChild, x: CX - D.arrows.leftXSub, y: ay, anchor: 9, arrow: 'left', cite: 'Gbm_getGbm(_cCMImage,0xb) @0x6b1b0 at (CX-0x2a @0x6b19c, CY-0x1b @0x6b178)' }));
  ops.push(Object.freeze({ kind: 'gbm', record: D.arrows.record, child: D.arrows.rightChild, x: CX + D.arrows.rightXAdd, y: ay, anchor: 9, arrow: 'right', cite: 'Gbm_getGbm(_cCMImage,0xc) @0x6b240 at (CX+0x21 @0x6b234, CY-0x1b)' }));
  const iconY = CY - D.icon.ySub + oog;
  ops.push(Object.freeze({ kind: 'gbm', record: D.icon.record, child: D.icon.child, x: CX + D.titleX, y: iconY, anchor: D.icon.anchor, cite: 'Gbm_DrawGbmImg(_cGMImage,0xd) @0x6b2e8 (x @0x6b2c0, y @0x6b2b8)' }));
  ops.push(Object.freeze({ kind: 'cmEff', x: CX - D.cursor.xSub, y: iconY - D.cursor.yFromIconSub, cite: 'MenuFrame_drawCMEff @0x6b358 (x @0x6b2f4, y @0x6b2f8: CY-0x1d-6 = CY-0x23)' }));
  ops.push(Object.freeze({
    kind: 'fillBlend', x: CX - D.titlePanel.xSub, y: CY - D.titlePanel.ySub + oog, w: D.titlePanel.w, h: D.titlePanel.h,
    rgb: D.titlePanel.rgb, level: D.titlePanel.level,
    cite: 'DM_FillRectBlendingRGB @0x6af30 (x @0x6af24, y @0x6aefc, w @0x6af20, h @0x6af04=0x14, lit @0x6b114)',
  }));
  const titleY = CY + D.titleYAdd + oog;
  if (unlocked) {
    ops.push(Object.freeze({
      kind: 'outlineText', x: CX + D.titleX, y: titleY, text: String(getKeywordSubject(keywordId)),
      fg: '#ffffff', outline: '#494949', textOutline: '#36342c',
      cite: 'ItemData_getKeywordSubect @0x6b024 via CharInfoMenu_drawTitle @0x6b05c (x @0x6b03c, y @0x6af40)',
    }));
  } else if (sw === 0) {
    ops.push(Object.freeze({
      kind: 'outlineText', x: CX + D.titleX, y: titleY, text: texts(D.lockedTitle.bank, D.lockedTitle.id),
      fg: '#ffffff', outline: '#494949', textOutline: '#36342c',
      cite: 'Text(1,0x15) @0x6af7c via CharInfoMenu_drawTitle (locked)',
    }));
    ops.push(Object.freeze({
      kind: 'textAnchor', x: CX + D.titleX, y: CY + D.lockedSubtitle.yAdd + oog, rgb: D.lockedSubtitle.rgb,
      text: texts(D.lockedSubtitle.bank, D.lockedSubtitle.id),
      cite: 'Text(1,0x15) @0x6afc8 via HF_DrawTextAnchorH @0x6b014 (x @0x6afec, y @0x6afb8, lit @0x6b120)',
    }));
  } else {
    ops.push(Object.freeze({
      kind: 'outlineText', x: CX + D.titleX, y: titleY, text: texts(D.lockedTitle.bank, D.lockedTitle.id),
      fg: D.unearnedNote.titleRgb, rgb: D.unearnedNote.titleRgb,
      cite: 'Text(1,0x15) @0x6b0a4 via ItemData_DrawOutlineTextAnchor @0x6b0dc (lit @0x6b124)',
    }));
    ops.push(Object.freeze({
      kind: 'textAnchor', x: CX + D.titleX, y: CY + D.unearnedNote.yAdd + oog, rgb: D.unearnedNote.rgb,
      text: texts(D.unearnedNote.bank, D.unearnedNote.id),
      cite: 'Text(1,0x16) @0x6b0f4 via HF_DrawTextAnchorH @0x6b014 (x @0x6afec, y @0x6b0ec, lit @0x6b120)',
    }));
  }
  /** @type {any} */ let body = null;
  if (unlocked) {
    body = createPageText({
      x: CX - D.body.xSub, y: CY + D.body.yAdd + oog, w: D.body.w, h: D.body.h,
      linesPerPage: D.body.linesPerPage, lineSpacing: D.body.lineSpacing, color: D.body.rgb,
      text: String(getKeywordDsc(keywordId)), page,
      scrollbar: { x: CX + D.body.scrollbar.xAdd, y: CY + D.body.scrollbar.yAdd + oog, len: D.body.scrollbar.len },
      cite: 'KeywordDscMenu_selectKeyword @0x6ad4c init (rect @0x6ae08/0x6ae04, lpp #6 @0x6ae1c, spacing #2 @0x6ae38, bar @0x6adf4/0x6adfc/#0x4f @0x6ae24)',
    });
    ops.push(...body.ops);
  }
  if (isKeyImgShow) {
    ops.push(Object.freeze({
      kind: 'fillBlend', x: CX - D.closeUp.xSub, y: CY - D.closeUp.ySub + oog, w: D.closeUp.w, h: D.closeUp.h,
      rgb: D.closeUp.rgb, level: D.closeUp.level,
      cite: 'close-up DM_FillRectBlendingRGB @0x6b678 (x @0x6b68c, y @0x6b684, 225x186)',
    }));
    ops.push(Object.freeze({ kind: 'image', x: CX - D.closeUp.imgXSub, y: CY - D.closeUp.imgYSub, cite: 'GameFrame_drawCloseUpImage @0x6b6a0' }));
  }
  return Object.freeze({ switchState: sw, unlocked, body, ops: Object.freeze(ops) });
}

/** Exec a KeywordDsc plan — same marker/fill discipline as the siblings. */
function paintKeywordDscOp(/** @type {any} */ sink, /** @type {any} */ op, /** @type {any} */ audit) {
  if (op.kind === 'fillBlend') { sink.fillRect(op.x, op.y, op.w, op.h, op.rgb); audit.panels += 1; return; }
  if (op.kind === 'gbm') {
    sink.fillRect(op.x, op.y, 1, 1);
    if (op.arrow) audit.arrows += 1; else audit.icon += 1;
    return;
  }
  if (op.kind === 'cmEff') { sink.fillRect(op.x, op.y, 1, 1); audit.cursor += 1; return; }
  if (op.kind === 'pageLine') { sink.fillRect(op.x, op.y, 1, 1); audit.lines += 1; return; }
  if (op.kind === 'scrollbar') { sink.fillRect(op.x + 1, op.y + 7, 3, op.len, '#ffffff'); audit.scrollbar += 1; return; }
  if (op.kind === 'outlineText' || op.kind === 'textAnchor') { sink.fillRect(op.x, op.y, 1, 1); audit.text += 1; return; }
  if (op.kind === 'image') { sink.fillRect(op.x, op.y, 1, 1); audit.closeUpImage += 1; }
}

export function paintKeywordDscPlan(/** @type {any} */ sink, /** @type {any} */ plan) {
  if (!sink || typeof sink.fillRect !== 'function') {
    throw new RangeError('rop3 KeywordDscMenu detail paint: fillRect-shaped sink required');
  }
  if (!plan || !Array.isArray(plan.ops)) throw new RangeError('rop3 KeywordDscMenu detail paint: describeKeywordDscDraw plan required');
  const audit = { panels: 0, arrows: 0, icon: 0, cursor: 0, lines: 0, scrollbar: 0, text: 0, closeUpImage: 0 };
  for (const op of plan.ops) paintKeywordDscOp(sink, op, audit);
  return Object.freeze(audit);
}
