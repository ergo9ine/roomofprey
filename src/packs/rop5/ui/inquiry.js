/**
 * RoP5 (Gray City) investigation screens — the inquiry (form 31 / op150-154),
 * the subtitles quiz band (form 34 / op158-162) and the insight view
 * (form 22 / op163-164), as finger-answerable port screens.
 *
 * Everything numeric here is read from `libmyst.original.arm32` (THUMB;
 * symbols from `.dynsym`, even CODE addresses; the mangled names carry the
 * class). Records: `N-vm2.md` (op decode), `Z-surfaces2.md` (damage arm +
 * flash), `K-scene.md` §7 (form wiring indices), this job's record
 * `BC-inquiry.md` (wiring GOT decode, stage table, verdict legs).
 *
 * @module ui/rop5/inquiry
 */

import { rop5UiError } from '../core/errors.js';
import { getRoP5Text, getRoP5InsightRightIdx } from '../core/tables.js';
import { roP5AnchoredLayout } from '../core/coords.js';
import { ROP5_ID_HIDDEN } from './forms.js';
import { rop5SubsClueRect } from './subs-clues.js';

export const ROP5_FORM_INQUIRY = 31; // cBaseFormInquiry::ID @0x2b60b8 = 31
export const ROP5_FORM_SUBS = 34; // cBaseFormSubs::ID @0x2b60ac = 34
export const ROP5_FORM_INSIGHT = 22; // cBaseFormInsight::ID @0x2b60dc = 22

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

/* ---------------- native wiring (OnConstruct GOT decode) ----------------
 * Each row: {reg, ev, panel, code}. ev follows the engine convention used by
 * the router family (L-screens §3): 1 = keypress (a touch action; activation
 * is type 3, a release INSIDE the control @0x1a067e), 3 = draw, 6 = proc.
 * The base `cBaseForm*::OnConstruct` registers a 12-byte thunk per control
 * through `SetEventHandler` (vslot +0x90); the GOT array runs 2 slots BEHIND
 * the (reg, ev) scan window for all three forms (the stale head slots still
 * hold the previous base's handlers — InfoPopup / TitleMenuTemp / SelectThree,
 * each verified by symbol), and the handler NAME KIND (draw/keypress/process)
 * matches the row event for every one of the 21+18+44 rows. Driver classes
 * re-register the sprite controls as custom input (`movs r1,#4`, e.g.
 * GameEvSpInquiry::OnConstruct @0x17b802) — the same refused-layout family as
 * the collection tabs (`rop5-collection-tab-inputproc-unpinned`).
 */

/** Form 31 — cBaseFormInquiry::OnConstruct CODE @0x103cec (476 B); the six
 *  keypress regs resolve at GOT 0x2b41f8..0x2b4214 (thunk SYMs @0x103ca3..
 *  @0x103cdf). Driver GameEvSpInquiry _ZTI @0x2abc54 / _ZTV @0x2abe50. */
export const ROP5_INQUIRY_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusBefDraw', code: 0x103bf0 },
  { reg: 1, ev: 3, panel: 'cusCharDraw', code: 0x103bfc },
  { reg: 7, ev: 3, panel: 'pnlTimerNum', code: 0x103c08 },
  { reg: 9, ev: 3, panel: 'pnlLGauge_00', code: 0x103c14 },
  { reg: 12, ev: 3, panel: 'pnlRGauge_00', code: 0x103c20 },
  { reg: 14, ev: 3, panel: 'pnlLFace', code: 0x103c2c },
  { reg: 15, ev: 3, panel: 'pnlRFace', code: 0x103c38 },
  { reg: 16, ev: 3, panel: 'pnlLName', code: 0x103c44 },
  { reg: 17, ev: 3, panel: 'pnlRName', code: 0x103c50 },
  { reg: 18, ev: 3, panel: 'pnlLProperty', code: 0x103c5c },
  { reg: 19, ev: 3, panel: 'pnlRProperty', code: 0x103c68 },
  { reg: 36, ev: 3, panel: 'pnlTalkBox', code: 0x103c74 },
  { reg: 58, ev: 3, panel: 'pnlQuestButTxt', code: 0x103c80 },
  { reg: 76, ev: 3, panel: 'pnlIntuNum', code: 0x103c8c },
  { reg: 85, ev: 3, panel: 'pnlStart_Text', code: 0x103c98 },
  { reg: 87, ev: 1, panel: 'pnlAllTouch', code: 0x103ca4 },
  { reg: 88, ev: 1, panel: 'pnlLBut', code: 0x103cb0 },
  { reg: 89, ev: 1, panel: 'pnlRBut', code: 0x103cbc },
  { reg: 90, ev: 1, panel: 'pnlQuestBut', code: 0x103cc8 },
  { reg: 91, ev: 1, panel: 'pnlInfoBut', code: 0x103cd4 },
  { reg: 92, ev: 1, panel: 'pnlIntuBut', code: 0x103ce0 },
]);

/** Form 34 — cBaseFormSubs::OnConstruct CODE @0x10403c (412 B); keypress
 *  regs GOT 0x2b4230..0x2b426c. Driver GameEvSpSubs _ZTI @0x2abc60 /
 *  _ZTV @0x2abfd8. Five clue rows (0..4 = regs 7..11) + AllTouch(34)
 *  + InfoBut(35). */
export const ROP5_SUBS_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusBefDraw', code: 0x103f60 },
  { reg: 4, ev: 3, panel: 'pnlDownInfo', code: 0x103f6c },
  { reg: 5, ev: 3, panel: 'pnlFilm', code: 0x103f78 },
  { reg: 7, ev: 3, panel: 'pnlClue_00', code: 0x103f84 },
  { reg: 7, ev: 1, panel: 'pnlClue_00', code: 0x103f90 },
  { reg: 8, ev: 3, panel: 'pnlClue_01', code: 0x103f9c },
  { reg: 8, ev: 1, panel: 'pnlClue_01', code: 0x103fa8 },
  { reg: 9, ev: 3, panel: 'pnlClue_02', code: 0x103fb4 },
  { reg: 9, ev: 1, panel: 'pnlClue_02', code: 0x103fc0 },
  { reg: 10, ev: 3, panel: 'pnlClue_03', code: 0x103fcc },
  { reg: 10, ev: 1, panel: 'pnlClue_03', code: 0x103fd8 },
  { reg: 11, ev: 3, panel: 'pnlClue_04', code: 0x103fe4 },
  { reg: 11, ev: 1, panel: 'pnlClue_04', code: 0x103ff0 },
  { reg: 12, ev: 3, panel: 'pnlSubsGauge', code: 0x103ffc },
  { reg: 17, ev: 3, panel: 'cusDraw1', code: 0x104008 },
  { reg: 26, ev: 3, panel: 'pnlStart_Text', code: 0x104014 },
  { reg: 34, ev: 1, panel: 'pnlAllTouch', code: 0x104020 },
  { reg: 35, ev: 1, panel: 'pnlInfoBut', code: 0x10402c },
]);

/** Form 22 — cBaseFormInsight::OnConstruct CODE @0x1032cc (984 B); 44 rows,
 *  keypress regs 178..191 at GOT 0x2b4124..0x2b412c wrap (IntuButR/L).
 *  Driver GameEvSpInsight _ZTI @0x2abc48 / _ZTV @0x2abc70. */
export const ROP5_INSIGHT_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'cusDrawBef', code: 0x1030be },
  { reg: 0, ev: 6, panel: 'cusDrawBef__process', code: 0x1030ca },
  { reg: 28, ev: 3, panel: 'cusRUChain', code: 0x1030d6 },
  { reg: 29, ev: 3, panel: 'cusRDChain', code: 0x1030e2 },
  { reg: 41, ev: 3, panel: 'pnlLAns', code: 0x1030ee },
  { reg: 52, ev: 3, panel: 'pnlRAns', code: 0x1030fa },
  { reg: 53, ev: 3, panel: 'cusRAngel', code: 0x103106 },
  { reg: 78, ev: 3, panel: 'pnlCharPosition', code: 0x103112 },
  { reg: 86, ev: 3, panel: 'pnlLCurIdx', code: 0x10311e },
  { reg: 87, ev: 3, panel: 'pnlLTotalIdx', code: 0x10312a },
  { reg: 88, ev: 3, panel: 'pnlRCurIdx', code: 0x103136 },
  { reg: 89, ev: 3, panel: 'pnlRTotalIdx', code: 0x103142 },
  { reg: 93, ev: 3, panel: 'pnlIntuNum', code: 0x10314e },
  { reg: 122, ev: 3, panel: 'cusDraw0', code: 0x10315a },
  { reg: 123, ev: 3, panel: 'pnlCandle00', code: 0x103166 },
  { reg: 124, ev: 3, panel: 'pnlCandle01', code: 0x103172 },
  { reg: 125, ev: 3, panel: 'pnlCandle02', code: 0x10317e },
  { reg: 126, ev: 3, panel: 'pnlCandle03', code: 0x10318a },
  { reg: 127, ev: 3, panel: 'pnlCandle04', code: 0x103196 },
  { reg: 128, ev: 3, panel: 'pnlCandle05', code: 0x1031a2 },
  { reg: 129, ev: 3, panel: 'pnlCandle06', code: 0x1031ae },
  { reg: 130, ev: 3, panel: 'pnlCandle07', code: 0x1031ba },
  { reg: 131, ev: 3, panel: 'pnlCandle08', code: 0x1031c6 },
  { reg: 132, ev: 3, panel: 'pnlCandle09', code: 0x1031d2 },
  { reg: 140, ev: 3, panel: 'pnlYesButTxt', code: 0x1031de },
  { reg: 145, ev: 3, panel: 'pnlNoButTxt', code: 0x1031ea },
  { reg: 150, ev: 3, panel: 'pnlInsightTxt', code: 0x1031f6 },
  { reg: 154, ev: 3, panel: 'pnlTalkBox', code: 0x103202 },
  { reg: 155, ev: 3, panel: 'cusDraw1', code: 0x10320e },
  { reg: 164, ev: 3, panel: 'pnlStart_Txt', code: 0x10321a },
  { reg: 178, ev: 1, panel: 'pnlAllTouch', code: 0x103226 },
  { reg: 179, ev: 1, panel: 'pnlLeftTouch', code: 0x103232 },
  { reg: 180, ev: 1, panel: 'pnlRightTouch', code: 0x10323e },
  { reg: 181, ev: 1, panel: 'pnlPlusBut', code: 0x10324a },
  { reg: 182, ev: 1, panel: 'pnlLUpBut', code: 0x103256 },
  { reg: 183, ev: 1, panel: 'pnlLDownBut', code: 0x103262 },
  { reg: 184, ev: 1, panel: 'pnlRUpBut', code: 0x10326e },
  { reg: 185, ev: 1, panel: 'pnlRDownBut', code: 0x10327a },
  { reg: 186, ev: 1, panel: 'pnlYesBut', code: 0x103286 },
  { reg: 187, ev: 1, panel: 'pnlNoBut', code: 0x103292 },
  { reg: 188, ev: 1, panel: 'pnlInsightBut', code: 0x10329e },
  { reg: 189, ev: 1, panel: 'pnlInfoBut', code: 0x1032aa },
  { reg: 190, ev: 1, panel: 'pnlIntuButR', code: 0x1032b6 },
  { reg: 191, ev: 1, panel: 'pnlIntuButL', code: 0x1032c2 },
]);

export function rop5InvestigationWiringFor(formId) {
  if (formId === ROP5_FORM_INQUIRY) return ROP5_INQUIRY_WIRING;
  if (formId === ROP5_FORM_SUBS) return ROP5_SUBS_WIRING;
  if (formId === ROP5_FORM_INSIGHT) return ROP5_INSIGHT_WIRING;
  return null;
}

/* ---------------- native form geometry (1_30 / 1_33 / 1_21) -------------
 * Canonical anchored rest bounds at the 960x640 ViewBox, computed with
 * `roP5AnchoredLayout(parseRoP5Form(blob), 960, 640)` from the shipped
 * `gameui.png` forms 31 / 34 / 22. The rows builders resolve optional
 * live `{ formTree, placedRects, form }` first, then fall back to these
 * byte-exact native rects (scaled/clamped when a non-native surface asks). */

function panelSeed(reg, x, y, w, h) {
  return Object.freeze({ reg, rect: Object.freeze({ x, y, w, h }) });
}

const INQUIRY_PANEL_SEEDS = Object.freeze({
  pnlAllTouch: panelSeed(87, 0, 0, 960, 640),
  pnlLBut: panelSeed(88, 0, 0, 160, 640),
  pnlRBut: panelSeed(89, 798, 0, 162, 640),
  pnlQuestBut: panelSeed(90, 350, 356, 261, 108),
  pnlInfoBut: panelSeed(91, 404, 48, 153, 56),
  pnlIntuBut: panelSeed(92, 745, 362, 215, 88),
  pnlTalkBox: panelSeed(36, 120, 505, 720, 95),
  pnlQuestButTxt: panelSeed(58, 380, 387, 201, 48),
  pnlTimerNum: panelSeed(7, 433, 13, 91, 30),
  pnlLGauge_00: panelSeed(9, 207, 9, 212, 32),
  pnlRGauge_00: panelSeed(12, 537, 9, 212, 32),
  pnlLFace: panelSeed(14, -17, 0, 160, 72),
  pnlRFace: panelSeed(15, 817, 0, 160, 72),
  pnlLName: panelSeed(16, 0, 0, 65, 140),
  pnlRName: panelSeed(17, 895, 0, 65, 140),
  pnlLProperty: panelSeed(18, 341, 41, 96, 53),
  pnlRProperty: panelSeed(19, 520, 41, 96, 53),
  pnlIntuNum: panelSeed(76, 881, 332, 60, 27),
  pnlStart_Text: panelSeed(85, 0, 291, 960, 100),
});

const SUBS_PANEL_SEEDS = Object.freeze({
  cusBefDraw: panelSeed(0, 171, 92, 32, 32),
  pnlDownInfo: panelSeed(4, -267, 580, 1495, 50),
  pnlFilm: panelSeed(5, 0, 0, 960, 640),
  pnlClue_00: panelSeed(7, 0, 425, 130, 130),
  pnlClue_01: panelSeed(8, 150, 425, 130, 130),
  pnlClue_02: panelSeed(9, 300, 425, 130, 130),
  pnlClue_03: panelSeed(10, 450, 425, 130, 130),
  pnlClue_04: panelSeed(11, 600, 425, 130, 130),
  pnlSubsGauge: panelSeed(12, 0, 0, 960, 640),
  cusDraw1: panelSeed(17, 185, 174, 32, 32),
  pnlStart_Text: panelSeed(26, 0, 291, 960, 100),
  pnlAllTouch: panelSeed(34, 0, 0, 960, 640),
  pnlInfoBut: panelSeed(35, 404, 2, 153, 56),
});

const INSIGHT_PANEL_SEEDS = Object.freeze({
  cusDrawBef: panelSeed(0, 232, 148, 32, 32),
  cusRUChain: panelSeed(28, 176, 66, 32, 32),
  cusRDChain: panelSeed(29, 258, 95, 32, 32),
  pnlLAns: panelSeed(41, 59, 99, 335, 195),
  pnlRAns: panelSeed(52, 575, 99, 335, 195),
  cusRAngel: panelSeed(53, 268, 301, 32, 32),
  pnlCharPosition: panelSeed(78, 0, 0, 960, 640),
  pnlLCurIdx: panelSeed(86, 8, 288, 24, 19),
  pnlLTotalIdx: panelSeed(87, 40, 288, 24, 19),
  pnlRCurIdx: panelSeed(88, 896, 288, 24, 19),
  pnlRTotalIdx: panelSeed(89, 928, 288, 24, 19),
  pnlIntuNum: panelSeed(93, 884, 14, 60, 27),
  cusDraw0: panelSeed(122, 246, 198, 32, 32),
  pnlCandle00: panelSeed(123, 478, 553, 55, 87),
  pnlCandle01: panelSeed(124, 433, 553, 55, 87),
  pnlCandle02: panelSeed(125, 523, 553, 55, 87),
  pnlCandle03: panelSeed(126, 388, 553, 55, 87),
  pnlCandle04: panelSeed(127, 568, 553, 55, 87),
  pnlCandle05: panelSeed(128, 343, 553, 55, 87),
  pnlCandle06: panelSeed(129, 613, 553, 55, 87),
  pnlCandle07: panelSeed(130, 298, 553, 55, 87),
  pnlCandle08: panelSeed(131, 658, 553, 55, 87),
  pnlCandle09: panelSeed(132, 253, 553, 55, 87),
  pnlYesButTxt: panelSeed(140, 314, 496, 107, 50),
  pnlNoButTxt: panelSeed(145, 558, 496, 107, 50),
  pnlInsightTxt: panelSeed(150, 433, 496, 107, 48),
  pnlTalkBox: panelSeed(154, 0, 587, 960, 50),
  cusDraw1: panelSeed(155, 259, 236, 32, 32),
  pnlStart_Txt: panelSeed(164, 0, 291, 960, 100),
  pnlAllTouch: panelSeed(178, 0, 0, 960, 640),
  pnlLeftTouch: panelSeed(179, 0, 0, 480, 640),
  pnlRightTouch: panelSeed(180, 480, 0, 480, 640),
  pnlPlusBut: panelSeed(181, 429, 142, 101, 97),
  pnlLUpBut: panelSeed(182, 232, 50, 145, 60),
  pnlLDownBut: panelSeed(183, 231, 284, 145, 60),
  pnlRUpBut: panelSeed(184, 589, 51, 145, 60),
  pnlRDownBut: panelSeed(185, 589, 288, 145, 60),
  pnlYesBut: panelSeed(186, 278, 490, 169, 64),
  pnlNoBut: panelSeed(187, 530, 490, 169, 64),
  pnlInsightBut: panelSeed(188, 400, 491, 169, 64),
  pnlInfoBut: panelSeed(189, 409, 21, 143, 46),
  pnlIntuButR: panelSeed(190, 755, 36, 205, 90),
  pnlIntuButL: panelSeed(191, 6, 36, 205, 90),
});

function rectsOfSeeds(seeds) {
  const out = {};
  for (const [panel, entry] of Object.entries(seeds)) out[panel] = entry.rect;
  return Object.freeze(out);
}

export const ROP5_INQUIRY_NATIVE_RECTS = rectsOfSeeds(INQUIRY_PANEL_SEEDS);
export const ROP5_SUBS_NATIVE_RECTS = rectsOfSeeds(SUBS_PANEL_SEEDS);
export const ROP5_INSIGHT_NATIVE_RECTS = rectsOfSeeds(INSIGHT_PANEL_SEEDS);

function clampInt(value, min, max, fallback = 0) {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function normalizeRect(value) {
  if (!value || typeof value !== 'object') return null;
  const src = value.rect && typeof value.rect === 'object' ? value.rect : value;
  const w = Number.isFinite(src.w) ? src.w : src.width;
  const h = Number.isFinite(src.h) ? src.h : src.height;
  const x = Number(src.x);
  const y = Number(src.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  if (w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

function clampSurfaceRect(rect, surfW, surfH) {
  let { x, y, w, h } = rect;
  if (x < 0) { w += x; x = 0; }
  if (y < 0) { h += y; y = 0; }
  if (x >= surfW) { x = Math.max(0, surfW - 1); w = 1; }
  if (y >= surfH) { y = Math.max(0, surfH - 1); h = 1; }
  w = Math.max(1, Math.min(w, surfW - x));
  h = Math.max(1, Math.min(h, surfH - y));
  return { x, y, w, h };
}

function fitSeedRect(rect, surfW, surfH) {
  if (surfW === 960 && surfH === 640) {
    return { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  }
  const sx = surfW / 960;
  const sy = surfH / 640;
  return clampSurfaceRect({
    x: Math.round(rect.x * sx),
    y: Math.round(rect.y * sy),
    w: Math.max(1, Math.round(rect.w * sx)),
    h: Math.max(1, Math.round(rect.h * sy)),
  }, surfW, surfH);
}

function mapLookup(source, key) {
  if (!source) return null;
  if (typeof source.get === 'function') return source.get(key) ?? null;
  if (typeof source === 'object') return source[key] ?? null;
  return null;
}

function lookupRectIn(source, reg, panel) {
  if (!source) return null;
  if (Array.isArray(source)) {
    const hit = source.find((entry) => entry && (
      entry.reg === reg || entry.regIndex === reg || entry.panel === panel
    ));
    if (hit) return normalizeRect(hit);
    return Number.isInteger(reg) ? normalizeRect(source[reg]) : null;
  }
  const direct = mapLookup(source, reg) ?? mapLookup(source, String(reg));
  if (direct) return normalizeRect(direct);
  const byPanel = mapLookup(source, panel);
  if (byPanel) return normalizeRect(byPanel);
  const byReg = mapLookup(source, 'byReg');
  if (byReg) return normalizeRect(mapLookup(byReg, reg));
  return null;
}

function treeRectOf(tree, reg) {
  if (!tree) return null;
  if (typeof tree.nodeByReg === 'function') {
    const node = tree.nodeByReg(reg);
    return node ? normalizeRect(node) : null;
  }
  const direct = mapLookup(tree, reg);
  if (direct) return normalizeRect(direct);
  const nodes = Array.isArray(tree.nodes) ? tree.nodes : null;
  if (!nodes) return null;
  const hit = nodes.find((node) => node && (node.regIndex === reg || node.reg === reg));
  return hit ? normalizeRect(hit) : null;
}

function layoutRectOf(layout, form, reg) {
  if (!layout || !form || !Array.isArray(form.regOrder)) return null;
  const control = form.regOrder[reg];
  if (!control) return null;
  return normalizeRect(layout.get(control));
}

function placedControlRect(placed, form, reg) {
  if (!placed || !form || !Array.isArray(form.regOrder)) return null;
  const control = form.regOrder[reg];
  if (!control) return null;
  return normalizeRect(mapLookup(placed, control));
}

function makeRectResolver(opts, seeds, surfW, surfH) {
  const safe = opts && typeof opts === 'object' ? opts : {};
  const form = safe.form && Array.isArray(safe.form.regOrder) ? safe.form : null;
  let layout = null;
  if (form) {
    try {
      layout = roP5AnchoredLayout(form, surfW, surfH);
    } catch {
      layout = null; /* expected: malformed fixture form falls back to native seeds */
    }
  }
  return (panel, regValue) => {
    const entry = seeds[panel] ?? null;
    const reg = Number.isInteger(regValue) ? regValue : (entry?.reg ?? -1);
    const fromExplicit = lookupRectIn(safe.rects ?? null, reg, panel);
    if (fromExplicit) return fromExplicit;
    const fromPlaced = lookupRectIn(safe.placedRects ?? null, reg, panel);
    if (fromPlaced) return fromPlaced;
    const fromPlacedControl = placedControlRect(safe.placedRects ?? null, form, reg);
    if (fromPlacedControl) return fromPlacedControl;
    const fromTree = treeRectOf(safe.formTree ?? null, reg);
    if (fromTree) return fromTree;
    const fromForm = layoutRectOf(layout, form, reg);
    if (fromForm) return fromForm;
    return entry ? fitSeedRect(entry.rect, surfW, surfH) : null;
  };
}

function firstSpriteDesc(control) {
  if (!control || typeof control !== 'object') return null;
  const t = control.tail;
  if (control.kind === 3 && t && Number.isFinite(t.spriteSetId) && Number.isFinite(t.spriteIndex)) {
    return Object.freeze({ setNo: t.spriteSetId, dataIdx: t.spriteIndex, cutIdx: 0 });
  }
  for (const child of control.children ?? []) {
    const found = firstSpriteDesc(child);
    if (found) return found;
  }
  return null;
}

function panelSlotOf(form, layout, panel, seedEntry, surface) {
  const reg = seedEntry?.reg ?? -1;
  const control = form && Array.isArray(form.regOrder) ? form.regOrder[reg] ?? null : null;
  let rect = control && layout ? normalizeRect(layout.get(control)) : null;
  if (!rect && seedEntry) rect = fitSeedRect(seedEntry.rect, surface.w, surface.h);
  return Object.freeze({
    panel,
    reg,
    rect: rect ? Object.freeze(rect) : null,
    x: rect ? rect.x : null,
    y: rect ? rect.y : null,
    w: rect ? rect.w : null,
    h: rect ? rect.h : null,
    sprite: firstSpriteDesc(control),
    hidden: control ? (control.idWord & ROP5_ID_HIDDEN) !== 0 : false,
  });
}

function collectFormPanels(form, layout, seeds, surface, visibleFor) {
  const out = [];
  for (const [panel, entry] of Object.entries(seeds)) {
    const slot = panelSlotOf(form, layout, panel, entry, surface);
    const visible = typeof visibleFor === 'function' ? Boolean(visibleFor(panel)) : true;
    out.push(Object.freeze({ ...slot, visible }));
  }
  return Object.freeze(out);
}

function collectSpritePlates(form, layout, shownRegs) {
  const plates = [];
  const walk = (control) => {
    const hidden = (control.idWord & ROP5_ID_HIDDEN) !== 0;
    const reg = form.regOrder?.indexOf(control) ?? -1;
    if (hidden && !shownRegs.has(reg)) return;
    const t = control.tail;
    if (control.kind === 3 && t && t.spriteSetId >= 0 && t.spriteIndex >= 0) {
      const rect = layout?.get(control);
      plates.push(Object.freeze({
        kind: 'sprite',
        reg,
        x: rect?.x ?? control.x,
        y: rect?.y ?? control.y,
        sprite: Object.freeze({ setNo: t.spriteSetId, dataIdx: t.spriteIndex, cutIdx: 0 }),
      }));
    }
    for (const child of control.children ?? []) walk(child);
  };
  for (const top of form.children ?? []) walk(top);
  return Object.freeze(plates);
}

/* ---------------- 1. the inquiry (op150 -> op152 -> [153] -> op154) ------ */

export const ROP5_INQUIRY_NATIVE = Object.freeze({
  idWord: 0x2b60b8, // cBaseFormInquiry::ID = 31
  formIndex: 31, // ShowForm/ManageShowForm callers pass #0x1f: @0x1490ba, @0x1493f0
  driver: 'GameEvSpInquiry',
  driverZti: 0x2abc54,
  opener: 0x14908c, // cGameInGameEvent::StartInquiry(const char*, s16 x4) — op150 case @0x112157
  setAns: 0x1493e8, // SetInquiryAns(s16 x7) — op152 case @0x1121e9
  damage: 0x14944c, // SetInquiryDamage(s16,s16) — op153 case @0x112265 (round 6)
  close: 0x149494, // CloseInquiry — op154 case @0x11229b (tail b.w)
  gaugeOp: 0x140c3c, // op151 SetInquiryGauge -> SetGaugeMot(0,1,v) @0x140c58
  gaugeMot: 0x17f014, // SetGaugeMot(side, op, v); op==1 = the cell-preview arm
  gaugePreviewMot: 0x13, // SetEachGaugeMot motion 19 @0x17f04e (cells <= 19 @0x17eb70)
  // poll bytes (procEvent @0x10d35a cases @0x11036e/76/7e/86):
  pollOpen: { at: 0x11036e, proc: 0x140c64, byte: 0x15f }, // ^1; armed @0x1490fc
  pollAns: { at: 0x110376, proc: 0x140c76, byte: 0x161 }, // ^1; armed @0x14943e
  pollDamage: { at: 0x11037e, proc: 0x140d00, byte: 0x162 }, // armed @0x149478
  pollClose: { at: 0x110386, byte: 0x163 }, // ^1 inline; armed @0x1494bc
  // form fields (all offsets into the GameEvSpInquiry object):
  fields: Object.freeze({
    question: 0x2c, // SetInquiry @0x17eb5c (also mirrored at [ev+0x2c] @0x140ca8)
    ansBase: 0x254, // 7 s16 (SetAnsIdx @0x17f548; -1 = empty @0x17f60e)
    cursor: 0x262, // answer cursor (MoveAns @0x17f42e)
    count: 0x264, // non-(-1) answer count @0x17f614
    state: 0x27c, // current stage byte @0x17ee3a
    netLatch: 0x26d, // non-zero blocks ALL handlers (@0x17eab4/@0x17ea40/@0x17f432)
    gaugeL: 0x27e, // u16, init 10 (@0x17b7f8-ff), clamp 0..10 (@0x17f102-18)
    gaugeR: 0x280,
    flashCount: 0x165, // [ev] flash countdown, init 50 @0x149116, -10/frame @0x140d74-86
    shake: 0x164, // [ev] shake countdown 8 (negative damage @0x149480), -1/frame @0x140d0c
  }),
  // SetInquiryState @0x17ec8c, tbb @0x17ecf2 bytes 03 3b 70 88 8f (states 0..4):
  // state 4 = the CommonPopup type-2 confirm (ShowCommonPopup(2) @0x17ee1e).
  stages: Object.freeze(['start', 'answer', 'verdict', 'closing', 'confirm']),
  popupType: 2, // ShowCommonPopup(2) @0x17ee1e
  popupOpenSound: 0, // SetCommonType(2) tail @0x12ed5e (UI row 0)
  timerLane: 1,
  timerRun: 0x17bfce, // _cusCharDraw__OnDraw state-1 un-pause
  timerDraw: 0x17ee4c, // _pnlTimerNum__OnDraw ETimerDraw(1)
  gaugeCheck: 0x17eefa,
  closeEnd: 0x17f7f4, // [0x98] end -> InitInquiry + RunEventScript
  gaugeCellIdle: 0x12,
  gaugeCellEmpty: -1,
  // [p5-S06 mfix] A-03: the per-cell motion and its length (shipped data).
  // CheckAndSetGaugeMot @0x17eec0-d8 picks s16 [[xls+0x94]+off] by mode/side:
  // mode 0 (heal) +0xe2/+0xde, mode 2 (damage) +0xea/+0xe6 = SET_40 row 0
  // 28/27 and 26/25; SetEachGaugeMot @0x17eba0-a4 builds the cell on sprite
  // set s16[+0xdc] = 201, motion = data index (SetActionIndex @0x1928d8).
  gaugeSpriteSet: 201,
  // [side0 = protagonist/right gauge, side1 = opponent/left gauge].
  // Damage plays 201:26 (side0, 13 cuts) / 201:25 (side1, 12 cuts) and ends
  // on 201:18 (0x12, the depleted/broken cell overlay painted on top of the
  // lost cells); heal plays 201:28 (side0, 8 cuts) / 201:27 (side1, 8 cuts)
  // and ends on -1 (removed, revealing the filled cell underneath).
  gaugeMotion: Object.freeze({ heal: Object.freeze([0x1c, 0x1b]), damage: Object.freeze([0x1a, 0x19]) }), // [side0, side1]
  // Set 201 cut counts, every duration 0: DrawGauge draws each cell with
  // DrawSprite(..,1) @0x18156c -> Draw @0x192aac -> one NextCut @0x192976 per
  // frame, and IsEnd @0x192a46 trips on the cut wrap (@0x1929f2-fa).
  gaugeMotionLen: Object.freeze({ 0x19: 12, 0x1a: 13, 0x1b: 8, 0x1c: 8 }),
  // DrawGauge end map @0x17ef94-c0: a damage cell (0x1a/0x19) ends on 0x12
  // (depleted overlay), a heal cell (0x1c/0x1b) is removed (-1).
  gaugeCellEnd: Object.freeze({ 0x19: 0x12, 0x1a: 0x12, 0x1b: -1, 0x1c: -1 }),
  titleRelease: 0x17f6e0, // [0x1d4] end -> SetInquiryState(2) @0x17edfc
  questEnd: 0x17f78a, // [0x164] end -> SetInquiryState(4) @0x17ee10
  popYesNo: 0x17f1ae, // SelectPopYesNo
  closeFire: 0x1494c2, // op154 -> SetInquiryState(3)
  failLane: 0x149108, // [ev+0x15a]=c
  failLane2: 0x149110, // [ev+0x15c]=d
  stageCases: Object.freeze([0x17ecf8, 0x17ed68, 0x17edd2, 0x17ee02, 0x17ee10]),
  // release legs:
  exitTitle: 0x140c6e, // clears 0x15f; called from the STATE-1 arm @0x17edfc
  exitAns: 0x140c80, // ExitInquiryAns(int) clears 0x161 + runs script @0x150ea4
  select: 0x17f090, // SelectCurAns -> SetInquiryState(2,0) + exitAns(result)
  questButSound: 0x4a, // QuestBut release @0x17ea76-80 -> PlayUISoundFx @0x10f758
  exitAnsFire: 0x140c94, // ExitInquiryAns: [ev+0x161]=0 @0x140c8a, then RunEventScript(result,0,0,0) @0x140c94 (b3=0 -> +[0x20])
  selectSite: 0x17f7be, // the ONLY SelectCurAns caller: OnSpriteEnd [0xf0] end, after the state-4 YES popup (P5-C28)
  // [p5-CC] THE ANSWER RESULT TABLE IS SETTLED — it is SET_26, the offline
  // XLS sheet sitting in the [X+0x54] slot (the port's own tables.js field
  // map pins `26: { set: 26, field: 0x54 }`; neighbours +0x4c = SET_24 and
  // +0x50 = SET_25 are read the same way by GetSpSubsAns @0x18d82a /
  // GetSpSubsClueStr @0x18d7b1). Records are 12 bytes — the earlier
  // "stride 20" note was misread arithmetic: @0x17f0ba-c0 computes
  // `id*16 - id*4 = id*12` and takes s16[rec+0] as the RESULT handed to
  // ExitInquiryAns @0x140c80 (which runs the script leg @0x150ea4); @0x17f61a
  // -628 does the same 12*x walk and reads u32[rec+8] as the GATE
  // (gate==1 marks the selection index @0x26c). u32[rec+4] is the ANSWER
  // STRING pool offset — the display text the form lists. Shipped data:
  // SET_26 = 64 rows x 12 (row 0 = result 354 / str 220814 / gate 0).
  // The refusal `rop5-inquiry-answer-table-unpinned` is RESOLVED by these
  // bytes — see `roP5InquiryAnsRecord`.
  ansRecord: Object.freeze({ set: 26, stride: 12, result: 0, str: 4, gate: 8 }),
  resultRead: '@0x17f0a8-c0 (SelectCurAns); gate read @0x17f620-28 (SetAnsIdx)',
  verdictFlash: 0xff271748, // FillFullAlphaRect(gfx,0x27,0x17,0x48,alpha) @0x140d8a-9e (round 6)
  timerMs: 1000, // op150 a@14 * 1000 @0x1490d4 -> SetTimer @0x140184
  intuitionUse: 0x17f288, // UseIntuition -> net @0x17f39c (server-fed)
  // [w3f-inquiry] Settled Form-31 plates/text from the native Unicorn trace
  // `ingame_inquiry_31` (SetInquiry + SetInquiryState(1,0) at tick 45):
  // the rest QuestBut plate is SET_201 data 14 at (306, 323), the pressed /
  // pulse variant is data 17; the quest caption is slot 0 (28px RoP5Yba)
  // white with a #0d89b9 outline centred in [380, 392, 201, 28]; the
  // statement/testimony sits at (120, 505) in the bottom SET_201:3 box.
  // Data 1/4 are the enter-transition appear motions (state 0 only, never
  // settled beside the rest bars 0/3), and data 20..24 are the 1x1 layout
  // anchors in 1_30.bin that GameEvSpInquiry hides and never draws.
  questPlateRest: 14,
  questPlatePressed: 17,
  // QuestBut release ChangeMotSpr(7,[0x164]) @0x17ea76 plays SET_201 data
  // 16 (12 cuts, duration 0 -> 12 ticks); the [0x164] end @0x17f78a then
  // enters state 4 (CommonPopup type 2).
  questOutDataIdx: 16,
  questOutTicks: 12,
  questPlatePos: Object.freeze({ x: 306, y: 323 }),
  questTextRect: Object.freeze({ x: 380, y: 392, w: 201, h: 28 }),
  questTextInk: Object.freeze({ fill: '#ffffff', outline: '#0d89b9' }),
  dialogueTextPos: Object.freeze({ x: 120, y: 505 }),
  appearTop: 1,
  appearBottom: 4,
  anchorSprites: Object.freeze([20, 21, 22, 23, 24]),
});

export function createRoP5Inquiry(model = {}) {
  const answers = Array.isArray(model.answers) ? model.answers : [];
  const gauges = Array.isArray(model.gauges) ? [...model.gauges] : [10, 10];
  const fail = model.failScripts ?? {};
  // [w4d-inquiry] StartInquiry timer contract (op150 operand b @14,
  // ETimerOn(1, b*1000) @0x1490d4): an explicit `timerSec` wins, else it
  // derives from a positive `timeMs` lane (host/boot pass timeMs=b*1000),
  // else 0. An explicit zero operand still ARMS lane 1 (`ETimerOn(1,0)`):
  // `0 >= 0` expires on the first timer draw (state 3), it is not "no
  // timer". Only a fully omitted timer lane (`timerArmed:false`) is the
  // settled static probe's no-timer behaviour.
  const timerSecRaw = Number.isFinite(model.timerSec) ? Math.trunc(model.timerSec) : null;
  const timeMsRaw = Number.isFinite(model.timeMs) ? model.timeMs : null;
  const timerSec = timerSecRaw !== null
    ? Math.max(0, timerSecRaw)
    : (timeMsRaw !== null && timeMsRaw > 0 ? Math.ceil(timeMsRaw / 1000) : 0);
  const timerArmed = timerSecRaw !== null || timeMsRaw !== null;
  return Object.freeze({
    ...model,
    // [w3f-inquiry] 'statement' (QuestBut shows the quest caption) until
    // op152/SetAnswers puts the form into explicit answer-choice mode.
    mode: typeof model.mode === 'string' && model.mode ? model.mode : 'statement',
    stage: 'start',
    state: Number.isInteger(model.state) ? model.state : 0,
    question: typeof model.question === 'string' ? model.question : null,
    timerSec, // op150 b operand (@0x1490d4); explicit 0 arms a zero lane
    timerArmed, // ETimerOn(1, ...) was issued (explicit timerSec/timeMs lane)
    timeMs: timeMsRaw !== null ? timeMsRaw : (timerSec > 0 ? timerSec * 1000 : 0), // @0x1490d4 (a14 * 1000)
    gauges: Object.freeze([gauges[0] ?? 10, gauges[1] ?? 10]), // @0x17b7f8-ff
    gaugeUnit: 0, // [form+0x202] SetInquiryGaugeUnit @0x17eb62 (not op151's callee)
    // [p5-S04] P5-C22: the 20 gauge cells (0-9 side0/right, 10-19 side1/left). SetGaugeMot
    // op==1 @0x17f048 marks cells with sprite motion 0x13; null = untouched.
    gaugeCellMot: Object.freeze(new Array(20).fill(null)),
    answers: Object.freeze([...answers]),
    count: 0,
    cursor: 0, // @0x17f5d8
    selected: -1,
    // [p5-S05] P5-C02: the SET_26 s16 result per answer slot (SelectCurAns
    // @0x17f0b6-c0 reads s16 SET_26[id*12]); null = unresolved slot.
    answerResults: Object.freeze(new Array(7).fill(null)),
    latch: false, // [form+0x26d]
    infoPaused: false, // [form+0x1f8] info/timer-pause leg @0x17e9dc
    flash: 0, // countdown from 50 while [ev+0x15e] (SetInquiryDamage@0x149478 arms 0x162)
    shake: 0,
    closeRequested: false,
    done: false,
    // [p5-S06] P5-C28 motion/state lanes:
    mot: null, // the active sprite motion id ('title-out'|'quest-in'|'quest-out'|'ans-out'|'close')
    motFrame: 0, // ticks since `mot` started (live quest-out 201:16 gate)
    motFresh: false, // an event-started motion spans one frame
    mainLoop: false, // [0x94] end -> (0,[0x90]) loop (the timer panel is visible)
    gaugeMot: null, // SetGaugeMot/CheckAndSetGaugeMot state
    // StartInquiry [ev+0x15a]=c / [ev+0x15c]=d @0x149108/@0x149110.
    failScripts: Object.freeze({
      c: Number.isInteger(fail.c) ? fail.c : -1,
      d: Number.isInteger(fail.d) ? fail.d : -1,
    }),
    closeScript: -1, // [form+0x266] OnConstruct -1 @0x17b9dc
    timerHold: false, // [0x26e] (Info/collection hold)
    animKey: '', animFrame: 0, stateFrame: 0, titleFrame: 0, gaugePreviewFrame: 0,
  });
}

/** op152 leg: SetInquiryAns stores the 7 s16 and enters state 1 (answer mode)
 *  @0x14942e/@0x149436; the -1 tail = empty slots (@0x17f60e). Returns a new
 *  view (the count is the non-(-1) prefix, @0x17f614). `results7` optionally
 *  carries the SET_26 s16 result per slot (P5-C02; SelectCurAns @0x17f0b6-c0).
 *  [p5-S05] SetInquiryAns @0x149434-38 enters state 1 UNCONDITIONALLY (even for
 *  a re-ask that arrives while the view sits in 'verdict'). */
export function roP5InquirySetAnswers(view, answers7, results7 = null, texts7 = null) {
  if (!view || typeof view !== 'object') fail('inquiry-shape', 'view required');
  const list = Array.isArray(answers7) ? answers7.slice(0, 7) : [];
  while (list.length < 7) list.push(-1);
  let count = 0;
  for (const a of list) if (a !== -1) count += 1; // -1 tail = empty @0x17f60e
  const results = list.map((id, i) => (
    id !== -1 && Number.isInteger(results7?.[i]) ? results7[i] : null
  ));
  return Object.freeze({
    ...view,
    answers: Object.freeze(list),
    answerResults: Object.freeze(results),
    answerTexts: Object.freeze(list.map((id, i) => id === -1 ? '' : (texts7?.[i] ?? ''))),
    count,
    cursor: 0, // @0x17f5d0/@0x17f5d8
    selected: -1,
    mode: 'answers', // [w3f-inquiry] explicit answer-choice mode (op152)
    stage: 'answer', // SetInquiryState(1,0) @0x149434-38 (unconditional)
    state: 1,
    // [p5-S06] P5-C28: state-1 entry ChangeMotSpr(7,[0x160]) @0x17eda8-b0,
    // started by the op152 event (fresh = one full frame).
    mot: 'quest-in',
    motFrame: 0,
    motFresh: true,
    animKey: '', animFrame: 0, stateFrame: 0,
  });
}

/** [p5-S06] P5-C28 CheckAndSetGaugeMot @0x17ee7c: step to the next cell while
 *  u8 cell <= 9 and left > 0, else the gauge check @0x17eefa (L empty -> [ev+
 *  0x15c]=d, R empty -> [ev+0x15a]=c, else release [ev+0x162]=0).
 *  [p5-S06 mfix] A-03: the started cell carries its motion (0x19..0x1c by
 *  mode/side @0x17eec0-d8) and `remain` = the NextCuts until its wrap. */
function checkAndSetGaugeMot(mot, gauges, fail) {
  if (mot.cell <= 9 && mot.left > 0) {
    const anim = mot.side * 10 + mot.cell;
    const N = ROP5_INQUIRY_NATIVE;
    const motion = (mot.mode === 0 ? N.gaugeMotion.heal : N.gaugeMotion.damage)[mot.side];
    return {
      outcome: 'anim',
      mot: Object.freeze({
        ...mot,
        anim,
        motion,
        remain: N.gaugeMotionLen[motion],
        left: mot.left - 1,
        cell: (mot.cell + (mot.mode === 0 ? 1 : -1)) & 0xff,
      }),
    };
  }
  if (gauges[0] === 0) return { outcome: 'close', closeScript: fail.d }; // L empty -> [ev+0x15c] @0x17ef04-08
  if (gauges[1] === 0) return { outcome: 'close', closeScript: fail.c }; // R empty -> [ev+0x15a] @0x17ef0e-16
  return { outcome: 'release' }; // [ev+0x162]=0 @0x17ef2a-2c
}

/** op153 leg: TakeDamage(side, delta) @0x17f0d4 — side 0/1 only (@0x17f0d6-
 *  d8), SetGaugeMot FIRST (@0x17f0f2) then gauge += delta, clamped 0..10
 *  (@0x17f0f6-118); a negative delta also arms the 8-frame UI shake
 *  (@0x14947e-88). Returns {view, armed, stuck} — `stuck` marks the native hang
 *  where TakeDamage never reaches CheckAndSetGaugeMot's release (a heal at full
 *  gauge / a zero delta re-arms [0x162] @0x149474; unshipped). */
export function roP5InquiryDamage(view, side, delta) {
  if (side !== 0 && side !== 1) return { view, armed: false, stuck: true }; // bhi @0x17f0d8 (SetInquiryDamage still arms [0x162] @0x149474)
  const d = (delta << 16) >> 16; // sxth
  const g = view.gauges[side];
  const mode = d <= 0 ? 2 : 0; // @0x17f0e6
  const start = mode === 0 ? (g & 0xff) : (Math.max(0, g - 1) & 0xff); // @0x17f02a-6c
  const r = checkAndSetGaugeMot(
    { side, mode, left: Math.abs(d), cell: start, anim: null, motion: null, remain: 0 },
    view.gauges, // PRE-damage (the sync tail @0x17f07e)
    view.failScripts,
  );
  const gauge = Math.min(10, Math.max(0, g + d)); // @0x17f0f6-118
  const gauges = [...view.gauges];
  gauges[side] = gauge;
  const shake = d < 0 ? 8 : view.shake; // [ev+0x164]=8 @0x149480
  const next = {
    ...view,
    gauges: Object.freeze(gauges),
    shake,
    flash: view.flash || 50, // DrawInquiryBackAlpha countdown @0x140d74-86
  };
  let stuck = false;
  if (r.outcome === 'anim') {
    // [p5-S06 mfix] A-03: the first cell motion is set by the op153 event
    // (SetEachGaugeMot @0x17eb68 + ToFirstCut @0x192a3a); this frame's draw
    // (the env Run precedes the Draw pass, cGameManager::Run @0x10b4a0) gives
    // it its first NextCut — no extra frame.
    next.gaugeMot = r.mot;
    const cells = [...view.gaugeCellMot];
    cells[r.mot.anim] = r.mot.motion;
    next.gaugeCellMot = Object.freeze(cells);
  } else if (r.outcome === 'close') {
    next.stage = 'closing'; next.state = 3; next.mot = 'close'; next.motFrame = 0; next.motFresh = false;
    next.closeScript = r.closeScript; next.gaugeMot = null; // unshipped
  } else {
    next.gaugeMot = null; stuck = true; // [0x162] re-armed @0x149474 -> a native hang (unshipped)
  }
  const armed = true; // [ev+0x162]=1 @0x149478 regardless of sign
  return { view: Object.freeze(next), armed, stuck };
}

/** [p5-S04] P5-C22 op151 SetInquiryGauge @0x1121bc -> SetGaugeMot(0,1,v)
 *  @0x17f014, the op==1 CELL-PREVIEW arm (@0x17f02a-5c/@0x17f082-8e): the
 *  stored gauge [+0x27e] is NOT written (only TakeDamage @0x17f0d4 stores it).
 *  Cells [max(0, s16(g-u16(v))), +min(s16(v),s16(g))) of the LEFT gauge get
 *  sprite motion 0x13 (@0x17f04e, cells <= 0x13 only @0x17eb70). Returns a new
 *  view with `gaugeCellMot` updated; `gauges` is untouched. */
export function roP5InquiryGaugePreview(view, v) {
  const g = view.gauges[0] & 0xffff;
  const vv = v | 0;
  let start = ((g - (vv & 0xffff)) << 16) >> 16; // uxth/sxth @0x17f032-3a
  if (start < 0) start = 0; // bic r7,r7,r7,asr#31 @0x17f03c
  const gs = (g << 16) >> 16; // sxth.w r8,r8 @0x17f082
  const n = vv < gs ? vv : gs; // it lt; mov r8,r3 @0x17f088-8c
  const cells = [...view.gaugeCellMot];
  for (let i = 0; i < n; i += 1) {
    const c = (((start + i) << 24) >> 24) & 0xff; // sxtb r2,r2 @0x17f050
    if (c <= ROP5_INQUIRY_NATIVE.gaugePreviewMot) cells[c] = ROP5_INQUIRY_NATIVE.gaugePreviewMot;
  }
  return Object.freeze({ ...view, gaugeCellMot: Object.freeze(cells) });
}

/** op154 leg: CloseInquiry arms [ev+0x163] and enters state 3 @0x1494bc/@0x1494c2. */
export function roP5InquiryClose(view) {
  return Object.freeze({
    ...view, closeRequested: true, stage: 'closing', state: 3, mot: 'close', motFrame: 0, motFresh: true, gaugeMot: null,
  });
}

/** [p5-S06] P5-C28 _cusCharDraw__OnDraw @0x17bfce-ec: state 1, the [0xdc] help
 *  motion not playing, [0x26e]==0, net latch clear. (The "no GameMenu form 4"
 *  leg @0x17bfbc is the host's check.) */
export function roP5InquiryTimerRuns(view) {
  return view.stage === 'answer' && !view.infoPaused && !view.timerHold && !view.latch;
}

/** [p5-S06] P5-C28 pnlTimerNum @0x17ee4c draws (and can expire) only while
 *  group 0 loops [0x90] (@0x17e6c8-fc). */
export function roP5InquiryTimerShown(view) {
  return view.mainLoop === true && view.stage !== 'closing' && view.stage !== 'done';
}

/** [p5-S06] P5-C28 SelectPopYesNo @0x17f1ae (reached only from
 *  CommonPopup::SelectYesNo type 2 @0x12e46c-72): SetInquiryState(1,1) first
 *  (QuestBut intro restarts). NO -> ChangeMotSpr(7,[0x160]) @0x17f278; YES ->
 *  QuestBut/L/R/Intu out + ChangeMotSpr(4,[0xf0]) whose end runs SelectCurAns
 *  (@0x17f7a0-be). */
export function roP5InquirySelectPopYesNo(view, yes) {
  if (view.stage !== 'confirm') return { view, fx: [{ type: 'note', kind: 'inq-popup-stale' }] };
  return {
    view: Object.freeze({
      ...view, stage: 'answer', state: 1, mot: yes ? 'ans-out' : 'quest-in', motFrame: 0, motFresh: false, fx: Object.freeze([]),
    }),
    fx: [{ type: 'note', kind: 'inq-popup-answer', yes }],
  };
}

function finiteFieldOf(source, keys) {
  if (!source || typeof source !== 'object') return null;
  for (const key of keys) {
    const value = source[key];
    if (Number.isFinite(value)) return Math.trunc(value);
  }
  return null;
}

function nextAnimFrame(view, key) {
  const prevKey = typeof view?.animKey === 'string' ? view.animKey : '';
  const prevFrame = finiteFieldOf(view, ['animFrame']) ?? 0;
  return prevKey === key ? prevFrame + 1 : 0;
}

function stepInquiryAnimFrames(view, next) {
  // [w4c-live] The native sprite counters (argC on 201:6/10/14) count
  // ticks since the state-1 entry, across the quest-in -> idle ->
  // quest-out -> confirm sprite legs, and the entry tick itself counts
  // as tick 1 (35 ticks after SetInquiryState(1) draws idle 24 on
  // 201:14: cut 6). Keying by stage family (not by mot) and counting
  // inclusively keeps stateFrame on that native counter; keying by mot
  // dropped the quest-in ticks and lagged the plate/arrow cuts by 2.
  const stage = next.stage ?? '';
  const family = stage === 'start' ? 'start'
    : (stage === 'closing' || stage === 'done') ? stage : 'answer';
  const key = `${family}:`;
  const prevKey = typeof view?.animKey === 'string' ? view.animKey : '';
  const prevAnimFrame = finiteFieldOf(view, ['animFrame']) ?? 0;
  const animFrame = prevKey === key ? prevAnimFrame + 1 : 1;
  const titleFrame = next.stage === 'start' ? (finiteFieldOf(view, ['titleFrame']) ?? 0) + 1 : 0;
  const cells = Array.isArray(next.gaugeCellMot) ? next.gaugeCellMot
    : (Array.isArray(view?.gaugeCellMot) ? view.gaugeCellMot : []);
  const previewOn = cells.some((cell) => cell === ROP5_INQUIRY_NATIVE.gaugePreviewMot);
  const gaugePreviewFrame = previewOn ? (finiteFieldOf(view, ['gaugePreviewFrame']) ?? 0) + 1 : 0;
  const stageState = { start: 0, answer: 1, verdict: 2, closing: 3, confirm: 4 };
  const state = stageState[next.stage];
  return {
    state: Number.isInteger(state) ? state : (Number.isInteger(view?.state) ? view.state : 0),
    animKey: key, animFrame, stateFrame: animFrame, titleFrame, gaugePreviewFrame,
  };
}

function stepSubsAnimFrames(view, next) {
  const key = `${next.stage ?? ''}:${next.state ?? ''}:${next.phase ?? ''}`;
  const animFrame = nextAnimFrame(view, key);
  const answerFrame = next.state === 4 ? animFrame : 0;
  return { animKey: key, animFrame, stateFrame: animFrame, answerFrame };
}

function stepInsightAnimFrames(view, next) {
  const key = `${next.stage ?? ''}:${next.phase ?? ''}`;
  const animFrame = nextAnimFrame(view, key);
  // [w6a-insight] Stage-scoped counter: native sprite motions that span
  // the appear->settled phase change inside one stage (the 31:104 strip
  // runs cut 6 -> cut 18 across select-in -> settled select) keep
  // counting from stage entry, while `animFrame` stays phase-scoped
  // for the appear-hold thresholds.
  const stageKey = `${next.stage ?? ''}`;
  const prevStageKey = typeof view?.stageAnimKey === 'string' ? view.stageAnimKey : '';
  const prevStageFrame = finiteFieldOf(view, ['stageFrame']) ?? 0;
  const stageFrame = prevStageKey === stageKey ? prevStageFrame + 1 : 0;
  const prevSlide = finiteFieldOf(view, ['slideStep']) ?? 5;
  const slideStep = next.stage === 'intro' ? Math.max(0, prevSlide - 1) : 5;
  const stageState = { title: 0, intro: 1, select: 2, confirm: 3, verdict: 4, candle: 5, outro: 6, done: 7 };
  const state = stageState[next.stage];
  return {
    state: Number.isInteger(state) ? state : (Number.isInteger(view?.state) ? view.state : 0),
    animKey: key, animFrame, stateFrame: animFrame, slideStep,
    stageAnimKey: stageKey, stageFrame,
  };
}

function investigationLiveMode(view) {
  return view?.live === true || view?.liveCut === true
    || typeof view?.cutData === 'function'
    || typeof view?.liveCutData === 'function'
    || typeof view?.cutDataLookup === 'function';
}

function liveAnimationFrame(view) {
  return finiteFieldOf(view, ['stateFrame', 'animFrame', 'frame']) ?? 0;
}

function liveCutCycle(view, setNo, action, fallback) {
  const fn = view?.cutData ?? view?.liveCutData ?? view?.cutDataLookup;
  if (typeof fn !== 'function') return fallback;
  try {
    const cuts = fn(setNo, action)?.cuts;
    if (!Array.isArray(cuts) || cuts.length === 0) return fallback;
    let total = 0;
    for (const cut of cuts) {
      total += (Number.isFinite(cut?.duration) ? Math.max(0, Math.trunc(cut.duration)) : 0) + 1;
    }
    return Math.max(1, total);
  } catch {
    return fallback;
  }
}

function liveHoldFrame(view, threshold) {
  return investigationLiveMode(view) && liveAnimationFrame(view) < threshold - 1;
}

function liveThreshold(view, pairs, fallback) {
  let threshold = fallback;
  for (const [setNo, action, base] of pairs) {
    const frames = liveCutCycle(view, setNo, action, base);
    if (frames > threshold) threshold = frames;
  }
  return threshold;
}

/** Tick env carries the mounted assets in the live trace (`{assets}` from
 *  the router's stepVmScreen); the view lanes are the offline fallback. */
function inquiryEnvLiveCutCycle(view, env, setNo, dataIdx, fallback) {
  const fromView = liveCutCycle(view, setNo, dataIdx, fallback);
  if (fromView !== fallback) return fromView;
  const assets = env?.assets ?? env;
  let data = null;
  try {
    data = (typeof assets?.cutData === 'function' ? assets.cutData(setNo, dataIdx) : null)
      ?? assets?.spriteSet?.(setNo)?.spriteDatas?.[dataIdx]
      ?? null;
  } catch {
    /* expected: a partial host adapter without SET_201 keeps the fallback */
    data = null;
  }
  const cuts = Array.isArray(data?.cuts) ? data.cuts : null;
  if (!cuts?.length) return fallback;
  let total = 0;
  for (const cut of cuts) total += (Number.isFinite(cut?.duration) ? Math.max(0, Math.trunc(cut.duration)) : 0) + 1;
  return Math.max(1, total);
}

function inquiryEnvIsLive(view, env) {
  if (investigationLiveMode(view)) return true;
  const assets = env?.assets ?? env;
  return typeof assets?.cutData === 'function' || typeof assets?.spriteSet === 'function';
}

/** Live quest-out gate: ChangeMotSpr(7,[0x164]) plays 201:16 to its end
 *  (12 ticks) before the [0x164] end enters state 4 @0x17f78a. Offline
 *  views (no live cut lane) keep the one-tick sprite-end contract. */
function inquiryQuestOutHeld(view, env, motFrame) {
  if (!inquiryEnvIsLive(view, env)) return false;
  const cycle = inquiryEnvLiveCutCycle(
    view, env, ROP5_INQUIRY_NATIVE.gaugeSpriteSet,
    ROP5_INQUIRY_NATIVE.questOutDataIdx, ROP5_INQUIRY_NATIVE.questOutTicks,
  );
  return motFrame < cycle - 1;
}

function enterInquiryClosing(s, id) {
  s.stage = 'closing';
  s.mot = 'close';
  s.motFrame = 0;
  s.motFresh = false;
  s.closeScript = id;
  s.gaugeMot = null;
}

function stepInquiryClosingStage(s, fx) { // [0x98] end @0x17f7f4-3c
  if (s.motFresh) {
    s.motFresh = false;
    return;
  }
  s.stage = 'done';
  s.done = true;
  s.mot = null;
  s.motFrame = 0;
  fx.push({ type: 'inquiry-closed', fire: s.closeScript });
}

function inquiryGaugeStage(stage) {
  return stage === 'answer' || stage === 'answer-wait' || stage === 'verdict';
}

function stepInquiryGauge(s, view, cells, fx) {
  if (!s.gaugeMot || !inquiryGaugeStage(s.stage)) return;
  // [p5-S06 mfix] A-03: one NextCut per drawn frame; the cell ends on its
  // wrap (12/13 frames per damage cell, 8 per heal cell), then the DrawGauge
  // end map and the tail CheckAndSetGaugeMot (@0x17efe0-ee).
  if (s.gaugeMot.remain > 1) {
    s.gaugeMot = Object.freeze({ ...s.gaugeMot, remain: s.gaugeMot.remain - 1 });
    return;
  }
  cells[s.gaugeMot.anim] = ROP5_INQUIRY_NATIVE.gaugeCellEnd[s.gaugeMot.motion]; // DrawGauge end map @0x17ef94-c0
  const r = checkAndSetGaugeMot({ ...s.gaugeMot, anim: null }, view.gauges, view.failScripts);
  if (r.outcome === 'anim') { // SetEachGaugeMot @0x17eee4
    s.gaugeMot = r.mot;
    cells[r.mot.anim] = r.mot.motion;
    return;
  }
  if (r.outcome === 'release') {
    s.gaugeMot = null;
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryDamage' });
    return;
  }
  enterInquiryClosing(s, r.closeScript);
  fx.push({ type: 'note', kind: 'inq-gauge-empty', fire: s.closeScript });
}

function stepInquiryInfoHold(s, fx) {
  if (!s.infoPaused) return;
  // [0xdc] end @0x17f85e-98 -> mount Collection @0x12a024 (keeps timerHold until Collection closes)
  s.infoPaused = false;
  fx.push({
    type: 'screen',
    screen: 'collection',
    owner: 'inquiry',
    via: 'cGameInCollectionMenu::CreateForm @0x12a024 (@0x17f890); CollMenuCB @0x17b0cc',
  });
}

function stepInquiryMotionPhase(view, s, fx, env = {}) {
  if (s.motFresh) {
    s.motFresh = false;
    return null;
  }
  if (s.stage === 'start' && s.mot === 'title-out') { // [0x1d4] end -> state 2
    s.stage = 'answer-wait';
    s.mot = null;
    s.motFrame = 0;
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryOpen' });
    return null;
  }
  if (s.stage !== 'answer') return null;
  if (s.mot === 'quest-in') { // [0x160] end -> QuestBut idle
    s.mot = null;
    s.motFrame = 0;
    return null;
  }
  if (s.mot === 'quest-out') { // [0x164] end -> state 4 @0x17f78a
    if (inquiryQuestOutHeld(view, env, s.motFrame)) {
      s.motFrame += 1; // 201:16 still playing (12 live ticks)
      return null;
    }
    s.stage = 'confirm';
    s.mot = null;
    s.motFrame = 0;
    fx.push({ type: 'popup', popupType: ROP5_INQUIRY_NATIVE.popupType, text: null }); // ShowCommonPopup(2) @0x17ee26
    fx.push({ type: 'sound', id: ROP5_INQUIRY_NATIVE.popupOpenSound }); // SetCommonType(2) tail @0x12ed5e
    return null;
  }
  if (s.mot !== 'ans-out') return null;
  // [0xf0] end -> SelectCurAns @0x17f7be
  const sel = roP5InquirySelectCurAns({ ...view, stage: s.stage, mot: null });
  s.stage = sel.view.stage;
  s.mot = null;
  s.motFrame = 0;
  fx.push(...sel.fx);
  return sel.view;
}

function stepInquiryLiveStage(view, s, cells, env, fx) {
  const shownAtStart = roP5InquiryTimerShown(view);
  if (!s.mainLoop) s.mainLoop = true; // [0x94] end -> (0,[0x90])
  // pnlTimerNum @0x17ee5a-70: [0x266]=[ev+0x15c]=d, state 3. A zero lane
  // armed by ETimerOn(1,0) expires `0 >= 0` on this same draw even when
  // the host did not supply the session-lane expiry flag.
  const timer = inquiryTimerState(view);
  const zeroArmed = timer.armed && timer.timerSec === 0 && timer.timeMs === 0;
  if (shownAtStart && (env.timerExpired === true || zeroArmed)) {
    enterInquiryClosing(s, view.failScripts.d);
    fx.push({ type: 'note', kind: 'inq-timeout', fire: s.closeScript });
    return false;
  }
  // gauges shown in states 1/2 only; DrawGauge/CheckAndSetGaugeMot @0x17ef3c/@0x17ee7c
  stepInquiryGauge(s, view, cells, fx);
  return s.stage !== 'closing';
}

function inquiryTickSelectedResult(selectedView, s, cells, flash, shake, fx) {
  return Object.freeze({
    ...selectedView,
    ...stepInquiryAnimFrames(selectedView, { stage: s.stage, mot: s.mot }),
    flash,
    shake,
    mot: s.mot,
    motFrame: s.motFrame,
    motFresh: s.motFresh,
    mainLoop: s.mainLoop,
    gaugeMot: s.gaugeMot,
    gaugeCellMot: Object.freeze(cells),
    closeScript: s.closeScript,
    infoPaused: s.infoPaused,
    timerHold: s.timerHold,
    fx: Object.freeze(fx),
  });
}

/** One frame of the inquiry state chain (P5-C28). One call = one frame; the
 *  timer and gauge checks run before the sprite legs (a closing entered this
 *  tick drops a pending `mot` and ends next tick). Effects ride `view.fx`. */
export function roP5InquiryTick(view, env = {}) {
  const flash = view.flash > 0 ? Math.max(0, view.flash - 10) : 0; // -10/frame @0x140d74-86
  const shake = view.shake > 0 ? view.shake - 1 : 0; // -1/frame @0x140d0c
  const fx = [];
  const s = {
    stage: view.stage,
    mot: view.mot,
    motFrame: finiteFieldOf(view, ['motFrame']) ?? 0,
    motFresh: view.motFresh,
    mainLoop: view.mainLoop,
    gaugeMot: view.gaugeMot,
    closeScript: view.closeScript,
    infoPaused: view.infoPaused,
    timerHold: view.timerHold,
    done: view.done,
  };
  const cells = [...view.gaugeCellMot];
  if (s.stage === 'closing') {
    stepInquiryClosingStage(s, fx);
  } else if (s.stage !== 'done' && stepInquiryLiveStage(view, s, cells, env, fx)) {
    stepInquiryInfoHold(s, fx);
    const selected = stepInquiryMotionPhase(view, s, fx, env);
    if (selected) return inquiryTickSelectedResult(selected, s, cells, flash, shake, fx);
  }
  return Object.freeze({
    ...view,
    ...stepInquiryAnimFrames(view, { stage: s.stage, mot: s.mot, gaugeCellMot: cells }),
    flash,
    shake,
    stage: s.stage,
    mot: s.mot,
    motFrame: s.motFrame,
    motFresh: s.motFresh,
    mainLoop: s.mainLoop,
    gaugeMot: s.gaugeMot,
    gaugeCellMot: Object.freeze(cells),
    closeScript: s.closeScript,
    infoPaused: s.infoPaused,
    timerHold: s.timerHold,
    done: s.done,
    fx: Object.freeze(fx),
  });
}

/** Resume Inquiry timer when the Collection overlay closes (`CollMenuCB @0x17b0cc` -> `ETimerPause(1, 0)`). */
export function rop5InquiryCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  if (!wasHeld) return { view: next, fx: Object.freeze([]) };
  return {
    view: next,
    fx: Object.freeze([
      { type: 'vm-verb', verb: 'inquiryTimerPause', args: [false] },
      { type: 'note', kind: 'inq-info-collection-closed', via: 'CollMenuCB @0x17b0cc -> ETimerPause(1,0)' },
    ]),
  };
}

/**
 * SelectCurAns @0x17f090 -> ExitInquiryAns @0x140c80 (see ROP5_INQUIRY_NATIVE).
 * The vm-verb carries the SET_26 result so the host runs
 * session.resolveInquiryAns(result). Unresolved slot: release + named refusal,
 * never a guessed block.
 */
export function roP5InquirySelectCurAns(view) {
  const answerId = view.count > 0 ? view.answers[view.cursor] : null;
  const result = answerId !== null && answerId !== -1
    ? (view.answerResults?.[view.cursor] ?? null) : null;
  const fx = [{ type: 'note', kind: 'inq-select', answerId, result }];
  if (Number.isInteger(result)) {
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryAns', args: [result] });
  } else {
    fx.push({ type: 'vm-verb', verb: 'resolveInquiryAns' });
    fx.push({ type: 'refusal', reason: `rop5-inquiry-ans-result-unresolved:${String(answerId)} (SET_26 s16[id*12] @0x17f0b6-c0)` });
  }
  return { view: Object.freeze({ ...view, stage: 'verdict', state: 2, selected: view.cursor }), fx };
}

/** Host leg: the inquiry answer record. The table is SET_26 (see
 *  ROP5_INQUIRY_NATIVE.ansRecord — the [X+0x54] slot, 12-byte records):
 *  s16@+0 = result fed to ExitInquiryAns @0x140c80 (@0x17f0a8-c0), u32@+4 =
 *  the answer display string pool offset, u32@+8 = gate read by SetAnsIdx
 *  (@0x17f620-28). Returns {ansId, result, text, gate} or a NAMED refusal —
 *  never a throw. */
export function roP5InquiryAnsRecord(tables, ansId) {
  if (!tables || !tables.sheets) {
    return Object.freeze({ ansId, refusal: 'rop5-inquiry-ans-table-shape (parsed tables required)' });
  }
  const sheet = tables.sheets.SET_26;
  if (!sheet || sheet.stride !== 12) {
    return Object.freeze({ ansId, refusal: 'rop5-inquiry-ans-set26-shape (expect stride 12 @0x17f0ba-c0)' });
  }
  if (!Number.isInteger(ansId) || ansId < 0 || ansId >= sheet.count) {
    return Object.freeze({ ansId, refusal: `rop5-inquiry-ans-id-oob:${String(ansId)} (SET_26 count ${sheet.count})` });
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + ansId * 12, 12);
  const rec = {
    ansId,
    result: dv.getInt16(0, true), // @0x17f0c0 ldrsh [rec+0]
    gate: dv.getUint32(8, true), // @0x17f624 ldr [rec+8]; ==1 marks [form+0x26c]
    text: null,
  };
  try {
    rec.text = getRoP5Text(tables, 'pool', dv.getUint32(4, true));
  } catch (err) {
    rec.refusal = `rop5-inquiry-ans-text:${String(err?.message ?? err).slice(0, 80)}`;
  }
  return Object.freeze(rec);
}

/** Host confirmed the teardown sprite finished (OnSpriteEnd @0x17f670): the view is
 *  done and the op154 park may resolve. */
export function roP5InquiryEndClosed(view) {
  return Object.freeze({ ...view, stage: 'done', state: 4, done: true });
}

/* Finger layout. The native rest layout of the six buttons is custom-input
 * territory (driver OnConstruct re-registers via `movs r1,#4` @0x17b802..,
 * same refused family as the collection tabs @0x125e35) — so the port page
 * places the controls itself and every row rests inside the live surface.
 * `opts.rects` (a {reg: rect} map from the parsed form blob) overrides. */
const INQ_ROWS_BY_STAGE = {
  start: ['pnlAllTouch'],
  answer: ['pnlLBut', 'pnlQuestBut', 'pnlRBut', 'pnlInfoBut', 'pnlIntuBut', 'pnlAllTouch'],
  verdict: ['pnlAllTouch'],
  'answer-wait': [],
  confirm: [],
  closing: [],
  done: [],
};

/** [p5-S06] P5-C28 the live answer rows: QuestBut only while its intro is idle
 *  (@0x17eda8), L/R/Intu hidden while the ans-out motions play (@0x17f1d6-ea),
 *  InfoBut dropped while the [0x1f8] hold is up. */
function inquiryAnswerRows(view) {
  return INQ_ROWS_BY_STAGE.answer.filter((panel) => {
    if (panel === 'pnlQuestBut') return view.mot === null;
    if (panel === 'pnlLBut' || panel === 'pnlRBut' || panel === 'pnlIntuBut') return view.mot !== 'ans-out';
    if (panel === 'pnlInfoBut') return !view.infoPaused;
    return true;
  });
}

const INQ_PANEL_REG = Object.freeze({
  pnlAllTouch: 87,
  pnlLBut: 88,
  pnlRBut: 89,
  pnlQuestBut: 90,
  pnlInfoBut: 91,
  pnlIntuBut: 92,
  pnlTalkBox: 36,
  pnlQuestButTxt: 58,
});

function inquiryEntryText(entry) {
  if (typeof entry === 'string') return entry;
  if (typeof entry === 'number' && Number.isFinite(entry)) return String(entry);
  if (entry && typeof entry === 'object') {
    return inquiryEntryText(entry.text ?? entry.label ?? entry.title ?? entry.name);
  }
  return '';
}

/**
 * [w3f-inquiry] True only in explicit answer-choice mode: an explicit
 * `mode` mentioning answers (op152 sets `mode: 'answers'`), an answer-mode
 * flag, or — for plain host view-models without a mode — a real selected
 * answer string. Statement/question-press views (no explicit answers, or
 * `mode !== 'answers'`) are false: QuestBut then carries the native
 * '추궁하기' caption and must never be overprinted with an answer string.
 */
export function rop5InquiryAnswerChoiceActive(view) {
  const mode = typeof view?.mode === 'string' ? view.mode.trim().toLowerCase() : '';
  if (mode) return mode.includes('answer');
  if (view?.answerMode === true || view?.answersMode === true) return true;
  const answers = Array.isArray(view?.answers) ? view.answers : [];
  const cursor = Number.isInteger(view?.cursor) ? view.cursor : 0;
  const entry = answers[cursor];
  if (entry === -1 || entry === null || entry === undefined) return false;
  const text = inquiryEntryText(entry);
  return Boolean(text && text !== '질문 선택');
}

/** Panels the native `GameEvSpInquiry` `OnConstruct`/`ShowWindow` leaves
 *  visible for the current stage (the same set `roP5InquiryRows` exposes). */
export function rop5InquiryPanelVisibility(view) {
  const stage = view?.stage;
  const names = stage === 'answer'
    ? inquiryAnswerRows(view)
    : (INQ_ROWS_BY_STAGE[stage] ?? []);
  const shown = new Set(names);
  return Object.freeze(Object.entries(INQ_PANEL_REG).map(([panel, reg]) => Object.freeze({
    panel,
    reg,
    visible: shown.has(panel),
  })));
}

function hasInquiryGaugeSprite(control) {
  const t = control?.tail;
  if (control?.kind === 3 && (control.idWord & ROP5_ID_HIDDEN) === 0
    && t && t.spriteSetId === ROP5_INQUIRY_NATIVE.gaugeSpriteSet
    && (t.spriteIndex === 18 || t.spriteIndex === 19)) return true;
  return (control?.children ?? []).some(hasInquiryGaugeSprite);
}

function inquiryPanelControl(form, panel) {
  const reg = INQ_PANEL_REG[panel];
  return Number.isInteger(reg) ? form.regOrder?.[reg] ?? null : null;
}

function inquiryTimerState(view) {
  const timeMsRaw = Number.isFinite(view?.timeMs) ? Math.max(0, view.timeMs) : 0;
  // [w4d-inquiry] `timerSec` (StartInquiry operand b) is the timer contract:
  // explicit wins, else derived from a positive timeMs lane, else 0.
  const timerSecRaw = Number.isFinite(view?.timerSec) ? Math.trunc(view.timerSec) : null;
  const timerSec = timerSecRaw !== null
    ? Math.max(0, timerSecRaw)
    : (timeMsRaw > 0 ? Math.ceil(timeMsRaw / 1000) : 0);
  const timeMs = timeMsRaw > 0 ? timeMsRaw : timerSec * 1000;
  const totalSeconds = Math.max(0, Math.ceil(timeMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const digits = Object.freeze([
    Math.floor(minutes / 10) % 10, minutes % 10,
    Math.floor(seconds / 10) % 10, seconds % 10,
  ]);
  return Object.freeze({
    timeMs,
    timerSec,
    // ETimerOn(1,0) armed lane: expires `0 >= 0` on the first timer draw.
    // Only the explicit create-time `timerArmed` flag counts — the derived
    // `timerSec: 0` of an omitted lane must never read as armed.
    armed: view?.timerArmed === true,
    active: timerSec > 0 || timeMs > 0,
    totalSeconds,
    minutes,
    seconds,
    text: `${mm}:${ss}`,
    digits,
    running: view && typeof view === 'object' ? roP5InquiryTimerRuns(view) : false,
    shown: view && typeof view === 'object' ? roP5InquiryTimerShown(view) : false,
  });
}

function inquiryGaugeState(view) {
  const raw = Array.isArray(view?.gaugeCellMot) ? [...view.gaugeCellMot] : [];
  while (raw.length < 20) raw.push(null);
  const cells = Object.freeze(raw.slice(0, 20));
  const gauges = Array.isArray(view?.gauges) ? view.gauges : [10, 10];
  return Object.freeze({
    spriteSet: ROP5_INQUIRY_NATIVE.gaugeSpriteSet,
    cellMot: cells,
    cells,
    leftCells: Object.freeze(cells.slice(10, 20)),
    rightCells: Object.freeze(cells.slice(0, 10)),
    left: Number.isFinite(gauges[1]) ? gauges[1] : 10,
    right: Number.isFinite(gauges[0]) ? gauges[0] : 10,
    mot: view?.gaugeMot ?? null,
    motions: ROP5_INQUIRY_NATIVE.gaugeMotion,
    ends: ROP5_INQUIRY_NATIVE.gaugeCellEnd,
  });
}

function inquiryQuestionFields(view) {
  const answers = Array.isArray(view?.answers) ? view.answers : [];
  let count = Number.isInteger(view?.count) ? view.count : 0;
  if (!Number.isInteger(view?.count)) {
    for (const answer of answers) if (answer !== -1) count += 1;
  }
  const index = clampInt(view?.cursor, 0, Math.max(0, count - 1), 0);
  return { index, count };
}

function inquiryAnchorFreeSlot(slot) {
  // [w3f-inquiry] SET_201 data 20..24 under the face/name/prop panels are
  // 1x1 layout anchors (rect computation only); GameEvSpInquiry hides them
  // and never draws them, so a draw slot must not surface them as sprites.
  const sprite = slot?.sprite;
  if (sprite?.setNo !== 201 || !ROP5_INQUIRY_NATIVE.anchorSprites.includes(sprite.dataIdx)) {
    return slot;
  }
  return Object.freeze({ ...slot, sprite: null });
}

function inquiryDrawSlotsOf(form, layout, surface) {
  return Object.freeze({
    timerPanel: panelSlotOf(form, layout, 'pnlTimerNum', INQUIRY_PANEL_SEEDS.pnlTimerNum, surface),
    leftFace: inquiryAnchorFreeSlot(panelSlotOf(form, layout, 'pnlLFace', INQUIRY_PANEL_SEEDS.pnlLFace, surface)),
    rightFace: inquiryAnchorFreeSlot(panelSlotOf(form, layout, 'pnlRFace', INQUIRY_PANEL_SEEDS.pnlRFace, surface)),
    leftProp: inquiryAnchorFreeSlot(panelSlotOf(form, layout, 'pnlLProperty', INQUIRY_PANEL_SEEDS.pnlLProperty, surface)),
    rightProp: inquiryAnchorFreeSlot(panelSlotOf(form, layout, 'pnlRProperty', INQUIRY_PANEL_SEEDS.pnlRProperty, surface)),
  });
}

/**
 * Form-31 sprite plates with the native Show/ShowWindow state applied: the
 * authored gauge plates live under `0x8000` parents and therefore contributed
 * `0 eff vis sprites`; they are re-shown when their gauge side still has value
 * (and the active stage panels are re-shown per `rop5InquiryPanelVisibility`).
 * Returns `{plates, panels, visibleCount}` plus the native draw state: `gauge`
 * (SET_201 cell motions), `flash`, `shake`, `timer` (`ETimerDraw` MM:SS + digit
 * parts), `backAlpha` (`DrawInquiryBackAlpha` 0xff271748), `leftFace` /
 * `rightFace`, `leftProp` / `rightProp`, `questionIndex` and `questionCount`.
 */
export function rop5InquiryFormView(form, view, surfW = 960, surfH = 640) {
  const hasForm = Boolean(form && Array.isArray(form.children));
  const layout = hasForm ? roP5AnchoredLayout(form, surfW, surfH) : new Map();
  const panels = hasForm ? rop5InquiryPanelVisibility(view) : Object.freeze([]);
  const shownRegs = new Set(panels.filter((p) => p.visible).map((p) => p.reg));
  const plates = [];
  if (hasForm) {
    const walk = (control) => {
      const hidden = (control.idWord & ROP5_ID_HIDDEN) !== 0;
      const reg = form.regOrder?.indexOf(control) ?? -1;
      const rect = layout.get(control);
      const gaugeSide = rect && rect.x < surfW / 2 ? 0 : 1;
      const gaugeOn = hidden && hasInquiryGaugeSprite(control) && (view?.gauges?.[gaugeSide] ?? 0) > 0;
      if (hidden && !shownRegs.has(reg) && !gaugeOn) return;
      const t = control.tail;
      if (control.kind === 3 && t && t.spriteSetId >= 0 && t.spriteIndex >= 0) {
        plates.push(Object.freeze({
          kind: 'sprite',
          reg,
          x: rect?.x ?? control.x,
          y: rect?.y ?? control.y,
          sprite: Object.freeze({ setNo: t.spriteSetId, dataIdx: t.spriteIndex, cutIdx: 0 }),
        }));
      }
      for (const child of control.children ?? []) walk(child);
    };
    for (const top of form.children) walk(top);
  }
  const panelOut = panels.map((p) => {
    const c = hasForm ? inquiryPanelControl(form, p.panel) : null;
    const r = c ? layout.get(c) : null;
    let rect = r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null;
    if (!rect) {
      const seedEntry = INQUIRY_PANEL_SEEDS[p.panel];
      if (seedEntry) rect = fitSeedRect(seedEntry.rect, surfW, surfH);
    }
    return Object.freeze({ ...p, rect: rect ? Object.freeze(rect) : null });
  });
  const surface = { w: surfW, h: surfH };
  const gauge = inquiryGaugeState(view);
  const timer = inquiryTimerState(view);
  const flash = Number.isFinite(view?.flash) ? Math.max(0, view.flash) : 0;
  const shake = Number.isFinite(view?.shake) ? Math.max(0, view.shake) : 0;
  const backAlpha = Object.freeze({
    color: ROP5_INQUIRY_NATIVE.verdictFlash,
    argb: ROP5_INQUIRY_NATIVE.verdictFlash,
    r: 0x27,
    g: 0x17,
    b: 0x48,
    alpha: flash,
    value: flash,
    active: flash > 0,
  });
  const slots = inquiryDrawSlotsOf(hasForm ? form : null, layout, surface);
  const question = inquiryQuestionFields(view);
  return Object.freeze({
    formId: ROP5_FORM_INQUIRY,
    plates: Object.freeze(plates),
    panels: Object.freeze(panelOut),
    visibleCount: plates.length,
    stage: typeof view?.stage === 'string' ? view.stage : null,
    mode: typeof view?.mode === 'string' ? view.mode : null,
    answerChoice: rop5InquiryAnswerChoiceActive(view),
    state: Number.isInteger(view?.state) ? view.state
      : ({ start: 0, answer: 1, verdict: 2, closing: 3, confirm: 4 }[view?.stage] ?? null),
    animFrame: finiteFieldOf(view, ['animFrame', 'stateFrame', 'frame']) ?? 0,
    titleFrame: finiteFieldOf(view, ['titleFrame']) ?? 0,
    gaugePreviewFrame: finiteFieldOf(view, ['gaugePreviewFrame']) ?? 0,
    gauge,
    gaugeAnim: gauge.mot,
    gaugeCellMot: gauge.cellMot,
    flash,
    shake,
    timer,
    timerSec: timer.timerSec,
    timerArmed: timer.armed,
    timerActive: timer.active,
    backAlpha,
    timerPanel: slots.timerPanel,
    leftFace: slots.leftFace,
    rightFace: slots.rightFace,
    leftProp: slots.leftProp,
    rightProp: slots.rightProp,
    questionIndex: question.index,
    questionCount: question.count,
  });
}

/** Native QuestBut hit rect (reg 90 seed): only an explicit form-blob
 *  `opts.rects` entry may override it; the legacy band fallback must never
 *  move the button (raw touch at (480,410) on a 960x640 surface hits). */
function inquiryQuestButRect(opts, surfW, surfH) {
  const explicit = lookupRectIn(opts?.rects ?? null, INQ_PANEL_REG.pnlQuestBut, 'pnlQuestBut');
  if (explicit) return explicit;
  return fitSeedRect(INQUIRY_PANEL_SEEDS.pnlQuestBut.rect, surfW, surfH);
}

export function roP5InquiryRows(view, surfW, surfH, opts = {}) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const stage = view.stage;
  const names = stage === 'answer' ? inquiryAnswerRows(view) : (INQ_ROWS_BY_STAGE[stage] ?? []);
  const resolveRect = makeRectResolver(opts, INQUIRY_PANEL_SEEDS, surfW, surfH);
  const rows = [];
  const rowH = Math.min(56, Math.max(40, Math.trunc(surfH * 0.24)));
  const bandY = surfH - rowH;
  // Legacy port-page fallback (used only when a panel has no seed/form rect).
  // pnlQuestBut keeps the native seed rect even here — never the band rect.
  const layout = {
    pnlLBut: { x: 0, y: bandY, w: Math.trunc(surfW * 0.25), h: rowH },
    pnlRBut: { x: surfW - Math.trunc(surfW * 0.25), y: bandY, w: Math.trunc(surfW * 0.25), h: rowH },
    pnlQuestBut: fitSeedRect(INQUIRY_PANEL_SEEDS.pnlQuestBut.rect, surfW, surfH),
    pnlInfoBut: { x: 0, y: 0, w: Math.trunc(surfW * 0.2), h: 40 },
    pnlIntuBut: { x: surfW - Math.trunc(surfW * 0.2), y: 0, w: Math.trunc(surfW * 0.2), h: 40 },
    pnlAllTouch: { x: 0, y: 0, w: surfW, h: Math.max(1, bandY) },
  };
  for (const panel of names) {
    const reg = INQ_PANEL_REG[panel];
    const rect = panel === 'pnlQuestBut'
      ? inquiryQuestButRect(opts, surfW, surfH)
      : (resolveRect(panel, reg) ?? layout[panel]);
    if (!rect) continue;
    rows.push(Object.freeze({
      kind: panel === 'pnlAllTouch' ? 'alltouch' : 'button',
      panel,
      reg,
      visible: true,
      rect: Object.freeze({ ...rect }),
      answerIndex: panel === 'pnlQuestBut' && stage === 'answer' ? view.cursor : null,
    }));
  }
  return rows;
}

function hitBestRow(rows, x, y) {
  let best = null;
  let bestBack = false;
  let bestReg = -1;
  for (const row of rows) {
    const r = row?.rect;
    if (!r || !(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    const back = row.kind === 'alltouch';
    const reg = Number.isInteger(row.reg) ? row.reg : -1;
    if (!best) { best = row; bestBack = back; bestReg = reg; continue; }
    if (bestBack && !back) { best = row; bestBack = false; bestReg = reg; continue; }
    if (!bestBack && back) continue;
    if (reg > bestReg || (reg === bestReg && !back)) { best = row; bestReg = reg; }
  }
  return best;
}

export function rop5InquiryHit(rows, x, y) {
  return hitBestRow(rows, x, y);
}

/**
 * A release INSIDE the row (activation = touch type 3 @0x1a067e). Returns
 * `{view, fx}`; fx items are data, never a throw:
 *  - {type:'vm-verb', verb} — the host calls that vm.js resolver
 *  - {type:'refusal', reason} — named, non-crashing (incl. every server-fed
 *    leg: intuition @0x17f288, info @0x17e9b8, the result-table text lane)
 *  - {type:'note', kind}
 */
export function roP5InquiryActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('inquiry-shape', 'view + row required');
  }
  if (view.latch) {
    // the net latch blocks every handler (@0x17eab4/@0x17ea40/@0x17f432)
    return { view, fx: [{ type: 'note', kind: 'inq-latched' }] };
  }
  const stage = view.stage;
  const panel = row.panel;
  if (stage === 'start' && panel === 'pnlAllTouch') {
    // [p5-S06] P5-C28 AllTouch @0x17eac4-ee: ChangeMotSpr(1,[0x1c4]) +
    // (3,[0x1d4]). The [0x1d4] end -> SetInquiryState(2,0) @0x17f6e0 ->
    // ExitInquiryTitle. The tap only starts the outro; the park releases on the
    // sprite-end tick (roP5InquiryTick). No verb here.
    if (view.mot === 'title-out') {
      return { view, fx: [{ type: 'note', kind: 'inq-title-out-pending' }] };
    }
    return {
      view: Object.freeze({ ...view, mot: 'title-out', motFrame: 0, motFresh: false }),
      fx: [{ type: 'note', kind: 'inq-title-out', via: 'AllTouch @0x17eac4-ee: ChangeMotSpr(1,[0x1c4]) + (3,[0x1d4])' }],
    };
  }
  if (stage !== 'answer') {
    return { view, fx: [{ type: 'refusal', reason: `rop5-inquiry-inert-stage:${stage}:${panel ?? '?'} (SetInquiryState gate @0x17eac4/@0x17f432)` }] };
  }
  if (panel === 'pnlLBut' || panel === 'pnlRBut') {
    if (view.mot === 'ans-out') return { view, fx: [{ type: 'note', kind: 'inq-lr-hidden' }] }; // groups 5/6 out @0x17f1d6-ea
    if (view.count === 0) {
      return { view, fx: [{ type: 'note', kind: 'inq-no-answers' }] };
    }
    // MoveAns @0x17f42e: cursor -/+ 1 then clamp [0, count-1] (@0x17f450-62)
    let cur = view.cursor + (panel === 'pnlRBut' ? 1 : -1);
    if (cur < 0) cur = 0;
    if (cur > view.count - 1) cur = view.count - 1;
    return {
      view: Object.freeze({ ...view, cursor: cur }),
      fx: [{ type: 'note', kind: 'inq-move-ans', cursor: cur }],
    };
  }
  if (panel === 'pnlQuestBut') {
    // [p5-S06] P5-C28 QuestBut @0x17ea3c: ETimerPause(1,1) @0x17ea66 +
    // ChangeMotSpr(7,[0x164]) + sound 0x4a. The [0x164] end -> SetInquiryState(4)
    // -> CommonPopup type 2; SelectCurAns runs at the [0xf0] end after YES.
    if (view.mot !== null) return { view, fx: [{ type: 'note', kind: 'inq-questbut-hidden' }] };
    return {
      view: Object.freeze({ ...view, mot: 'quest-out', motFrame: 0, motFresh: false }),
      fx: [
        { type: 'sound', id: ROP5_INQUIRY_NATIVE.questButSound },
        { type: 'note', kind: 'inq-quest-out' },
        { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] },
      ],
    };
  }
  if (panel === 'pnlIntuBut') {
    if (view.mot === 'ans-out') return { view, fx: [{ type: 'note', kind: 'inq-intu-hidden' }] };
    // [P5-G09] the native lane is UseIntuition @0x17f288 -> StartNetwork
    // (NetProcCB_UsetIntuition @0x17f39c, req 0x13 consumable): offline the
    // router surfaces a visible notice popup (fx 'offline-notice') instead
    // of a dead refusal the player never sees.
    return {
      view,
      fx: [{ type: 'offline-notice', kind: 'intuition', via: 'UseIntuition @0x17f288 (req 0x13 consumable, offline notice)' }],
    };
  }
  if (panel === 'pnlInfoBut') {
    // [p5-CC]/[p5-S06] RESOLVED OFFLINE: `GameEvSpInquiry::_pnlInfoBut__OnKeypress`
    // @0x17e9b8 — net latch guarded (@0x17e9bc), the RELEASE leg (type 3 -> arm
    // @0x17e9d6) is one-shot through s8[form+0x1f8] (@0x17e9dc cbnz -> @0x17ea2c),
    // else mode r5=1 stores [0x1f8]/[0x26e] (@0x17e9e4/ec), calls
    // cGameInGameEvent::ETimerPause(1,1) @0x1400e8 (@0x17e9f2), the sprite leg
    // @0x17e9fe and UI sound 0x48 @0x17ea0c. The [0xdc] end clears the hold.
    if (view.infoPaused) {
      return { view, fx: [{ type: 'note', kind: 'inq-info-pause-used (@0x17e9dc cbnz -> @0x17ea2c)' }] };
    }
    return {
      view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
      fx: [
        { type: 'note', kind: 'inq-info-pause', mode: 1, via: 'ETimerPause @0x1400e8 via bl @0x17e9f2; sprite leg @0x17e9fe' },
        { type: 'sound', id: 0x48 },
        { type: 'vm-verb', verb: 'inquiryTimerPause', args: [true] },
      ],
    };
  }
  if (panel === 'pnlAllTouch') {
    // AllTouch only acts in state 0 (@0x17eac4 `cbnz` on s8[state]) — inert here.
    return { view, fx: [{ type: 'note', kind: 'inq-alltouch-inert' }] };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-inquiry-unknown-panel:${panel}` }] };
}

/* ---------------- 2. the subs band (op158..162) ---------------- */

export const ROP5_SUBS_NATIVE = Object.freeze({
  idWord: 0x2b60ac, // cBaseFormSubs::ID = 34 (0x22 — the brief's form id)
  driver: 'GameEvSpSubs',
  driverZti: 0x2abc60,
  startSubs: 0x149b98, // op158 case @0x112329; ManageShowForm caller @0x149bcc (#0x22)
  endSubs: 0x149b5c, // op162 case @0x11244d
  filmMot: 0x140de8, // op159 -> GameEvSpSubs::ChangeFilmMot @0x18010d
  question: 0x1493ac, // op160 SetSubsQuestion(s16, const char*, s16, s16, s16)
  damage: 0x140e0c, // op161 AddSubsDamage(s16): meter -= delta, clamp 0..10 @0x140e1c-26
  procSubsDamage: 0x140e5c, // op161 poll: [0x183] -1/poll, done <= 0 @0x140e68-70
  endSucMot: 0x180454, // op162(1) SetEndSucMot = SetSubsState(12,1)
  endSucState: 12, // ChangeMotSpr(5,[0xf8]) @0x180390-ae -> CloseSubs(-1) @0x180c2a
  poll: { at: 0x11039a, proc: 0x140e38 }, // form open? GameEvSpSubs::ProcSubs : 1 (@0x140e52)
  fields: Object.freeze({
    idx: 0x11e, // StartSubs arg0 @0x180160 (SET_24/25 row)
    text: 0x118, // arg1 (pool string)
    n: 0x11c, // arg2
    state: 0x116, // s8 film/answer state (ProcSubs countdown @0x1803d4)
    shown: 0x130, // s16 visible clue count (@0x180a14 gate)
    sel: 0x142, // selected clue idx @0x180a24
    verdictTimer: 0x128, // 100, -10/frame @0x1806fe-706 -> state 6 @0x180710
    meterEv: 0x182, // [ev] damage meter, armed 10 @0x149b9e; AddSubsDamage clamps
    shakeEv: 0x183, // [ev] = 8 on damage @0x140e2a
    busyEv: 0x181, // armed @0x149bb6; EndSubs(0) clears @0x149b82
    // [p5-S05] P5-C03: the three op160 lanes, writer SetQuestion @0x180540-552:
    //   [0x136] = op160 b (`strh sb`) -> FILM script, fired at the state-7 end
    //   [0x138] = op160 c (`strh sl`) -> wrong-leg script, fired by ProcSubs
    //   [0x132] = op160 d (`strh fp`) -> S9 AddSubsDamage damage (P5-C26)
    filmScript: 0x136,
    doneScript: 0x138,
    damage: 0x132,
  }),
  filmFire: 0x180962, // _pnlFilm__OnDraw state-7 end: RunEventScript(s16[0x136],0,0,0) @0x18095a
  chainFire: 0x18043a, // ProcSubs state-9: RunEventScript(s16[0x138],0,0,0) @0x180432
  meterGate: 0x180404, // ProcSubs `ldrsb [r3,#0x182]; cmp #0; bgt` — fire iff meter > 0
  // SetSubsState @0x180174 (604 B), tbh @0x1801dc (13 cases, table @0x1801e0);
  // the clue tap gate: state==4 && clue < shown (@0x180a14-22) -> [0x142],
  // state 5 (@0x180a2a), verdict timer, state 6 (@0x180710).
  cluePress: 0x180a14,
  drawEachClue: 0x1806b0,
  // sheets: SET_25 clue strings @0x18d7b0 (row*24, u32 @+4/+8/+c/+10/+14 for
  // cols 0..4), SET_24 u16 answers @0x18d82b (@+4/+8/+c/+10/+14), PointX/Y
  // u16 @+8/+c @0x18d884/@0x18d8de (pins: ans00=0, px00=68, py00=-142 — L).
  setClue: 25,
  setAns: 24,
  rowStrideClue: 24, // row*32-row*8 @0x18d7d0-7d4
  rowStrideAns: 64, // row<<6 @0x18d84c
  // [p5-CC] THE VERDICT RULE IS SETTLED OFFLINE (was
  // `rop5-subs-verdict-rule-unpinned`): op160's FIRST operand is the answer
  // COLUMN — the driver `GameEvSpSubs::SetQuestion` @0x18045c ends with
  // `bl #0x18d82a` (GetSpSubsAns(tables, [form+0x11e], s8(a) @0x180526)) and
  // stores the u16 result at [form+0x13a] @0x180560 (plus PointX/Y at
  // [0x13c]/[0x13e] @0x180570/0x180584). The reveal count [form+0x130] is
  // u16[SET_25 row*24 + 2] (@0x180484-92), and [form+0x114] is u16[row+0]
  // (@0x18053a-544). The state-11 arm @0x180326 of SetSubsState then opens
  // the CommonPopup (@0x18032e) and computes the correctness as the
  // PLAIN-ADC == idiom (@0x18035e-62: `subs r0,[0x13a]-[0x142]; rsbs r2,r0,
  // #0; adc r2,r2,r0` -> r2 = (answer == tapped column), NOT a magnitude),
  // reads the per-clue flag byte from a 5-byte malloced array [form+0x144]
  // (@0x180366; alloc @0x180594-0x1805a0, writer in the DrawEachClue chain)
  // and pushes `cGameCommonPopup::SetCommonSubsStr(clueStr, correct, flag)`
  // @0x12ea82 — which stores the text at [popup+0x144], the flags at
  // [0x174]/[0x175] @0x12ea92/6 and picks the shown sprite by them (element
  // 7 when flag==0 @0x12ea9c, 8 when correct @0x12eaa8, else 9). The SCRIPT
  // leg ([form+0x138] -> RunEventScript @0x18043a) remains the verdict's
  // consumer — the form still never branches.
  answerSlot: 0x13a,
  answerStore: 0x180560,
  revealSrcSlot: 0x130,
  revealSrcOff: 2, // u16[SET_25 row*24 + 2] @0x18048e
  verdictArms: { state11: 0x180326, eqIdiom: 0x18035e, flagArray: 0x144, text: 0x12ea82 },
  // [p5-S06] P5-C26 state chain / confirm / fail legs.
  stateTable: 0x1801dc, // SetSubsState tbh
  states: Object.freeze({
    answer: 4, highlight: 5, zoom: 6, filmCorrect: 7, filmWrong: 8,
    damage: 9, done: 10, confirm: 11, endSuccess: 12, fail: 13,
  }),
  highlight: Object.freeze({ from: 100, step: 10, at: 0x1806fe }), // state 5 [0x128]
  zoomFrames: 10, // _pnlFilm__OnDraw state 6 @0x1808d8
  film: Object.freeze({ from: 100, step: 10, at: 0x180922 }), // state 7/8 [0x126]
  shakeFrames: 8, // [ev+0x183] @0x180310/ProcSubsDamage
  popupType: 1, // ShowCommonPopup(1) @0x180326
  sounds: Object.freeze({ popupOpen: 0x50, wrong: 0x54, fail: 0x70 }), // @0x12ed5e/@0x180acc/@0x18039c
  closeFire: 0x180bf2, // [0x108] end -> CloseSubs(s16[0x11c]) @0x180aec
  failTap: 0x180072, // AllTouch state 13 -> ChangeMotSpr(6,[0x108])
  endTap: 0x180086, // AllTouch state 12 -> ChangeMotSpr(5,[0xfc])
  popYesNo: 0x180aac, // SelectPopYesNo
  // [p5-DC] §2 THE PER-CLUE BYTE WRITER (`form+0x144]`) — CLOSED.
  // A full scan of all 33 `GameEvSpSubs` methods finds `[r?,#0x144]` in exactly
  // three places, and NONE of them stores a non-zero byte:
  //   * `SetQuestion` @0x180586-0x1805a5: `ldr r0,[r4,#0x144]` (free old via
  //     `_ZdlPv`@0x1c2089) → `str r0(=0),[r4,#0x144]` → `new(5)` →
  //     `str r0,[r4,#0x144]` → `memset(r0,0,5)` (@0x1805a4 `bl`, r1=r6=0, r2=5).
  //     So the 5-byte array is created and ZEROED and nothing else.
  //   * `Free` @0x17fe05/0x17fe0f: `delete [r4,#0x144]; [r4,#0x144]=0` (teardown).
  //   * `SetSubsState` state-11 @0x180367-6b: `ldr r0,[r4,#0x144]; ldrb r3,[r0,
  //     r3]` — the READER, indexing by the selected clue [0x142].
  // There is therefore NO setter that ever writes a byte 1..N into [0x144];
  // the `flag` handed to `SetCommonSubsStr(clueStr, correct, flag)` @0x12ea82 is
  // structurally ALWAYS 0. That picks the subtitle card sprite element 7
  // (@0x12ea9f `movs r1,#7`, taken when flag==0; elements 8/9 are the
  // correct/wrong sprites gated behind a non-zero flag @0x12eaa7, dead here).
  // The SUBTITLE TEXT itself is the clue string: SetCommonSubsStr @0x12ea87
  // `add r0,[popup,#0x144]; bl 0x1da425` writes the tString, fed by
  // GetSpSubsClueStr @0x18d7b1 (SET_25 idx/selected) in the @0x180351 arm.
  // The port carries the clue string already (view.clueTexts). `rop5-subs-clue-
  // flag-writer-unpinned` is CLOSED — see `roP5SubsClueFlag`.
  clueFlag: Object.freeze({
    arrayOffset: 0x144,
    size: 5,
    writer: 'SetQuestion calloc+memset only @0x180586-0x1805a5 (no non-zero store in 33 methods)',
    reader: 'SetSubsState @0x180367 (ldrb [[0x144]+[0x142]] -> SetCommonSubsStr flag)',
    value: 0, // provably zero: the array is created zeroed and never set
    subtitleTextSlot: 0x144, // [popup+0x144] tString via SetCommonSubsStr @0x12ea87
    elementFlagZero: 7, // @0x12ea9f (the sprite the card shows, flag==0)
  }),
});

/**
 * [p5-DC] §2 the per-clue subtitle byte, resolved for good. Returns
 * `{k, flag, element}` — flag is PROVEN zero (@0x144 is calloc/memset-only, no
 * setter across all 33 GameEvSpSubs methods), so the subtitle card uses sprite
 * element 7 (@0x12ea9f). Never throws; `k` out of the 5-clue band just carries
 * through the same zero (the native reads the same calloc'd 5 bytes regardless).
 */
export function roP5SubsClueFlag(k) {
  const kk = Number.isInteger(k) ? k : -1;
  return Object.freeze({ k: kk, flag: 0, element: 7, via: 'roP5SubsClueFlag: [0x144] calloc/memset-only @0x180586-0x1805a5, no setter' });
}

const SUBS_STATE_OF_STAGE = Object.freeze({
  title: 1, intro: 1, 'intro-reel': 2, answer: 4, highlight: 5, zoom: 6, confirm: 11,
  damage: 9, done: 10, fail: 13, 'end-success': 12,
});

function subsNativeState(stage, correct) {
  if (stage === 'film') return correct === true ? 7 : 8;
  return SUBS_STATE_OF_STAGE[stage] ?? 0;
}

function subsClueCardsOf(view) {
  const shown = clampInt(view?.shown, 0, 5, 0);
  const selected = Number.isInteger(view?.selected) && view.selected >= 0 ? view.selected : -1;
  const stage = view?.stage;
  const active = stage === 'highlight' || stage === 'zoom';
  const timer = Number.isFinite(view?.verdictTimer) ? Math.max(0, view.verdictTimer) : 0;
  const texts = Array.isArray(view?.clueTexts) ? view.clueTexts : [];
  const answers = Array.isArray(view?.clueAns) ? view.clueAns : [];
  const cards = [];
  for (let i = 0; i < 5; i += 1) {
    const isSelected = selected === i;
    cards.push(Object.freeze({
      index: i,
      panel: `pnlClue_0${i}`,
      reg: 7 + i,
      text: texts[i] ?? null,
      answer: answers[i] ?? null,
      revealed: i < shown,
      selected: isSelected,
      highlight: active && isSelected ? timer : 0,
      distance: selected >= 0 ? Math.abs(i - selected) : null,
    }));
  }
  return Object.freeze(cards);
}

function subsHighlightOf(view) {
  const selected = Number.isInteger(view?.selected) && view.selected >= 0 ? view.selected : -1;
  if (selected < 0) return null;
  const stage = view?.stage;
  if (stage !== 'highlight' && stage !== 'zoom') return null;
  const timer = Number.isFinite(view?.verdictTimer) ? Math.max(0, view.verdictTimer) : 0;
  return Object.freeze({ index: selected, timer, state: stage === 'highlight' ? 5 : 6 });
}

function subsGaugeState(view) {
  const meter = clampInt(view?.meter, 0, 10, 10);
  const shake = Number.isFinite(view?.shake) ? Math.max(0, Math.trunc(view.shake)) : 0;
  return Object.freeze({
    meter,
    value: meter,
    max: 10,
    shake,
    active: shake > 0,
    danger: meter <= 3,
  });
}

function withSubsDerived(view) {
  return Object.freeze({
    ...view,
    clueCards: subsClueCardsOf(view),
    highlight: subsHighlightOf(view),
    gauge: subsGaugeState(view),
  });
}

export function createRoP5SubsView(model = {}) {
  return withSubsDerived({
    ...model,
    stage: 'intro', // SetSubsState chain; 'answer' = native state 4
    state: Number.isInteger(model.state) ? model.state : 1, // [form+0x116] s8 native state byte
    idx: Number.isFinite(model.idx) ? model.idx : -1,
    filmSetNo: Number.isInteger(model.filmSetNo) ? model.filmSetNo : null,
    clueImgSet: Number.isInteger(model.clueImgSet) ? model.clueImgSet : null,
    clueCount: Number.isInteger(model.clueCount) ? model.clueCount : null,
    text: typeof model.text === 'string' ? model.text : null, // StartSubs arg1
    n: Number.isFinite(model.n) ? model.n : 0,
    question: null, // SetSubsQuestion @0x1493ac leg
    clueTexts: Object.freeze(Array.isArray(model.clueTexts) ? [...model.clueTexts] : []),
    clueAns: Object.freeze(Array.isArray(model.clueAns) ? [...model.clueAns] : []),
    // [p5-CC] correct-answer column value (the native [form+0x13a], written
    // by SetQuestion @0x180560 from GetSpSubsAns @0x18d82a): the host passes
    // `answer` with the park so the verdict publishes the byte-exact ==
    // rule (@0x18035e-62). null = not supplied (host has no tables).
    answer: Number.isInteger(model.answer) ? model.answer : null,
    correct: null, // set on the verdict tap (@0x18035e-62)
    // [p5-CC] the subtitle card published by a verdict tap (@0x12ea82
    // SetCommonSubsStr: text=[popup+0x144], correct=[0x174], flag=[0x175], sprite
    // element 7). Filled on the tap; null until the player answers.
    subtitle: null,
    shown: 0, // [0x130]
    selected: -1, // [0x142]
    meter: Number.isFinite(model.meter) ? model.meter : 10, // [ev+0x182]
    shake: 0,
    fx: Object.freeze([]), // tick-carried effects (P5-CC contract)
    verdictTimer: 0, // [0x128]
    // [p5-S06] P5-C26 state-chain lanes:
    zoom: 0, // [0x12a] state-6 countdown (@0x1802dc/@0x1808d8)
    film: 0, // [0x126] state-7/8 countdown (@0x1802f0/@0x180922)
    filmMot: Number.isInteger(model.filmMot) ? model.filmMot : 0, // op159 ChangeFilmMot
    phase: null, // 'in' (intro) | 'mot' | 'loop' | 'out'
    fresh: false, // an event-started motion spans one full frame
    busy: true, // [ev+0x181] armed @0x149bb6
    done: false,
    infoPaused: false, // [form+0x140] info sprite opening leg @0x17fffe
    timerHold: false, // true from InfoBut release until Collection exits
    // [p5-S05] P5-C03: the three op160 lanes (@0x180540/0x18054e/0x180552).
    filmScript: Number.isInteger(model.filmScript) ? model.filmScript : -1, // [0x136] = op160 b
    doneScript: Number.isInteger(model.doneScript) ? model.doneScript : -1, // [0x138] = op160 c
    damage: Number.isInteger(model.damage) ? model.damage : 0, // [0x132] = op160 d
    doneScriptFired: false, // [p5-EC] the @0x18043a/@0x180962 RunEventScript leg, once
    animKey: '', animFrame: 0, stateFrame: 0, answerFrame: 0, filmAction: null,
    // Reel film draw clock (`pnlFilm` DrawSprite NextCut runs per
    // Draw, not per Process tick): a mutable counter shared through
    // the frozen view spreads, reset on reel entry, incremented by
    // the painter once per drawn frame.
    filmClock: (model.filmClock && typeof model.filmClock === 'object')
      ? model.filmClock : { draws: 0 },
  });
}

/** op159 ChangeFilmMot: update the Form-34 film sprite motion lane. */
export function rop5SubsChangeFilmMot(view, mot) {
  if (!view || typeof view !== 'object') fail('subs-shape', 'view required');
  const value = Number.isFinite(mot) ? Math.trunc(mot) : (Number.isInteger(view.filmMot) ? view.filmMot : 0);
  if (value === view.filmMot) return view;
  return withSubsDerived({ ...view, filmMot: value });
}

/**
 * [p5-DA]/[p5-S05] op160's SetQuestion leg. The native `GameEvSpSubs::SetQuestion`
 * @0x18045c stores the three s16 lanes on the form (@0x180540-552):
 *   [0x136] = b (op160 3rd operand) -> the FILM script,
 *   [0x138] = c (op160 4th operand) -> the wrong-leg script,
 *   [0x132] = d (op160 5th/last)   -> the S9 AddSubsDamage damage (P5-C26).
 * Correct answer -> `_pnlFilm__OnDraw` state-7 end fires [0x136] @0x18095a;
 * wrong answer -> `ProcSubs` state-9 (meter [ev+0x182] > 0) fires [0x138]
 * @0x180432. Both run RunEventScript(id,0,0,0) (b3=0 -> +[0x20]). The view
 * carries the ids; `roP5SubsTick` emits the fire at the terminal tick.
 */
export function roP5SubsSetQuestion(view, a, text, b, c, d) {
  return withSubsDerived({
    ...view,
    state: 4, // SetSubsState(4,1) @0x1805ae
    question: { a, text, b, c, d },
    filmScript: Number.isInteger(b) ? b : -1, // [0x136] @0x180540
    doneScript: Number.isInteger(c) ? c : -1, // [0x138] @0x18054e
    damage: Number.isInteger(d) ? d : 0, // [0x132] @0x180552
    doneScriptFired: false, // a new [0x136]/[0x138] write = a new fire
    // [p5-S05] A-01: SetQuestion arms SetSubsState(4,1) @0x1805ae, so every
    // op160 (including the re-ask that CallBlocks the op160 after a wrong
    // verdict) re-arms the tap state on the form that never left state 10.
    stage: 'answer',
    selected: -1,
    correct: null,
    subtitle: null,
    verdictTimer: 0,
    zoom: 0,
    film: 0,
    phase: null,
    fresh: false,
    done: false,
    busy: true,
    fx: Object.freeze([]),
    animKey: '', animFrame: 0, stateFrame: 0, answerFrame: 0,
  });
}

/** [p5-CC] inject the native [form+0x13a] (the correct-answer column value
 *  from GetSpSubsAns @0x18d82a, stored by SetQuestion @0x180560). */
export function roP5SubsAnswer(view, answer) {
  return Object.freeze({ ...view, answer: Number.isInteger(answer) ? answer : view.answer });
}

/** [p5-CC] the native reveal ceiling: [form+0x130] = u16[SET_25 row*24 + 2]
 *  (@0x180484-92: `ldr [X,#0x50]`, `idx*24`, `ldrh [r3,#2]`). null when the
 *  row is out of range — never a throw. */
function subsRecord(tables, idx) {
  const sheet = tables?.sheets?.SET_25;
  if (!sheet || sheet.stride !== 24) return null;
  if (!Number.isInteger(idx) || idx < 0 || idx >= sheet.count) return null;
  return new DataView(sheet.rows.buffer, sheet.rows.byteOffset + idx * 24, 24);
}

export function roP5SubsRevealCount(tables, idx) {
  return subsRecord(tables, idx)?.getUint16(2, true) ?? null;
}

export function roP5SubsClueImageSet(tables, idx) {
  return subsRecord(tables, idx)?.getInt16(0, true) ?? null;
}

export function roP5SubsReveal(view, shown) {
  const s = Math.max(0, Math.min(5, shown | 0));
  const stage = view.stage === 'intro' && s > 0 ? 'answer' : view.stage;
  const state = stage === 'answer' ? 4 : (Number.isInteger(view.state) ? view.state : subsNativeState(view.stage, view.correct));
  return withSubsDerived({ ...view, shown: s, stage, state });
}

export function roP5SubsDamage(view, delta) {
  // AddSubsDamage @0x140e0c-2e, byte-exact: [0x182] = uxtb([0x182] - s16(d));
  // the sxtb of that byte is clamped 0..10 (@0x140e1c-26), then [0x183] = 8.
  const r = ((((view.meter - ((delta | 0) << 16 >> 16)) & 0xff) << 24) >> 24);
  const meter = r < 0 ? 0 : (r > 10 ? 10 : r);
  return withSubsDerived({ ...view, meter, shake: 8 });
}

/** [p5-S04] P5-C05 op162 success leg: `SetEndSucMot` @0x180454 = SetSubsState
 *  (12,1); state 12 runs ChangeMotSpr(5,[0xf8]) and its sprite end closes the
 *  form (CloseSubs(-1) @0x180c2a). The port parks the view in 'end-success' (the
 *  real motion length is form art, withheld) and `roP5SubsTick` ends it. */
export function roP5SubsSetEndSucMot(view) {
  return withSubsDerived({
    ...view, stage: 'end-success', state: 12, phase: 'mot', fresh: true, fx: Object.freeze([]),
    animKey: 'end-success:12:mot', animFrame: 0, stateFrame: 0,
  });
}

/** [p5-S06] P5-C26 Subs SelectPopYesNo @0x180aac (reached only from
 *  CommonPopup::SelectYesNo type 1 @0x12e452-58): NO -> SetSubsState(4,0)
 *  @0x180ade; YES -> [0x13a]==[0x142] ? state 7 : state 8 + UI sound 0x54
 *  @0x180ac4-da. */
export function roP5SubsSelectPopYesNo(view, yes) {
  if (view.stage !== 'confirm') return { view, fx: [{ type: 'note', kind: 'subs-popup-stale' }] };
  if (!yes) {
    return {
      view: withSubsDerived({ ...view, stage: 'answer', state: 4, fx: Object.freeze([]), animKey: '', animFrame: 0, stateFrame: 0, answerFrame: 0 }),
      fx: [{ type: 'note', kind: 'subs-popup-no' }],
    };
  }
  const correct = Number.isInteger(view.answer) ? view.answer === view.selected : null;
  const fx = correct === false ? [{ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.wrong }] : [];
  fx.push({ type: 'note', kind: 'subs-popup-yes', correct });
  return {
    view: withSubsDerived({
      ...view,
      stage: 'film',
      state: correct === true ? 7 : 8,
      film: ROP5_SUBS_NATIVE.film.from,
      correct,
      fx: Object.freeze([]),
      animKey: '', animFrame: 0, stateFrame: 0,
    }),
    fx,
  };
}

/** One frame of the subs state chain (P5-CC contract): returns the NEW VIEW
 *  (boot.js mounts it directly via `router.vmSetView`), carrying `view.fx`
 *  — an array of data effects the host drains. The chain end emits
 *  `{type:'vm-verb', verb:'resolveSubs'}` (A-01: state 10 releases only the
 *  question wait, form 0x22 is retained) or `resolveSubs close:true` on the
 *  state-12/EndSubs leg (the form closes). Shake decays -1/frame
 *  (@0x140d0c sibling of the inquiry leg), the verdict countdown -10/frame
 *  from 0x64 (@0x1806fe-706), at 0 the state-6 leg (@0x180710), then the
 *  chain end. `roP5SubsVerbs(view)` drains the array host-side. */
function stepSubsInfoHold(view) {
  if (!view.timerHold) return null;
  if (view.infoPaused) {
    return Object.freeze({
      ...view,
      infoPaused: false,
      timerHold: true,
      fx: Object.freeze([{
        type: 'screen',
        screen: 'collection',
        owner: 'subs',
        via: 'GameEvSpSubs::OnSpriteEnd @0x180c3c -> cGameInCollectionMenu::CreateForm @0x12a024',
      }]),
    });
  }
  return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
}

function subsLiveHold(view, setNo, dataIdx, fallback) {
  return liveHoldFrame(view, liveThreshold(view, [[setNo, dataIdx, fallback]], fallback));
}

function stepSubsFailStage(view, s, fx) {
  if (s.phase === 'mot') {
    if (subsLiveHold(view, 67, 13, 35)) return;
    s.phase = 'loop'; // [0x104] end -> (6,[0x100]) @0x180bd8
    return;
  }
  if (s.phase !== 'out') return; // [0x108] end -> CloseSubs(n) @0x180bf2
  if (subsLiveHold(view, 67, 14, 10)) return;
  s.stage = 'closed'; s.state = 13; s.done = true; s.busy = false;
  fx.push({ type: 'vm-verb', verb: 'resolveSubs', close: true });
  if (view.n !== -1) {
    fx.push({ type: 'run-event-script', id: view.n, lane: 0x11c, via: 'OnSpriteEnd [0x108] @0x180bf2 -> CloseSubs(n) @0x180aec -> RunEventScript @0x180b0a' });
  }
}

function stepSubsEndSuccessStage(view, s, fx) {
  if (s.fresh) {
    s.fresh = false;
    return;
  }
  if (s.phase === 'mot') { // [0xf8] end -> (5,[0xf4]) @0x180c0e
    if (subsLiveHold(view, 67, 10, 45)) return;
    s.phase = 'loop';
    return;
  }
  if (s.phase !== 'out') return; // [0xfc] end -> CloseSubs(-1) @0x180c2a
  if (subsLiveHold(view, 67, 11, 10)) return;
  s.stage = 'closed'; s.state = 12; s.done = true; s.busy = false;
  fx.push({ type: 'note', kind: 'subs-end-success', via: 'SetEndSucMot @0x180454 -> [0xfc] end CloseSubs(-1) @0x180c2a' });
  fx.push({ type: 'vm-verb', verb: 'resolveSubs', close: true });
}

function stepSubsClosingStage(view, s, fx) {
  if (s.stage === 'damage') {
    if (s.shake > 0) return; // ProcSubsDamage poll continues
    if (s.meter > 0) { // ProcSubsDamage done <= 0 @0x140e68-70, then ProcSubs @0x180404
      s.stage = 'done'; s.state = 10; s.done = true; s.busy = false;
      if (view.question && !view.doneScriptFired && Number.isInteger(view.doneScript)) {
        fx.push({ type: 'run-event-script', id: view.doneScript, lane: 0x138, via: 'ProcSubs @0x180432 -> RunEventScript @0x18043a' });
        s.fired = true;
      }
      fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      return;
    }
    // SetSubsState(13,1) @0x18040c
    s.stage = 'fail'; s.state = 13; s.phase = 'mot';
    fx.push({ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.fail }); // 0x70 @0x18039c
    fx.push({ type: 'note', kind: 'subs-state13' });
    return;
  }
  if (s.stage === 'fail') stepSubsFailStage(view, s, fx);
  else if (s.stage === 'end-success') stepSubsEndSuccessStage(view, s, fx);
}

/** Resume Subs after the Collection overlay closes (`Collection::__Exit`). */
export function rop5SubsCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  return {
    view: next,
    fx: wasHeld
      ? Object.freeze([{ type: 'note', kind: 'subs-info-collection-closed', via: 'Collection::__Exit @0x129b94' }])
      : Object.freeze([]),
  };
}

export function roP5SubsTick(view) {
  const held = stepSubsInfoHold(view);
  if (held) return held;
  const shake = view.shake > 0 ? view.shake - 1 : 0;
  const s = {
    shake,
    shakeOut: shake,
    stage: view.stage,
    state: Number.isInteger(view.state) ? view.state : subsNativeState(view.stage, view.correct),
    phase: view.phase,
    fresh: view.fresh,
    done: view.done,
    busy: view.busy,
    verdictTimer: view.verdictTimer,
    zoom: view.zoom,
    film: view.film,
    meter: view.meter,
    correct: view.correct,
    subtitle: view.subtitle,
    fired: false,
  };
  const fx = [];
  if (s.stage === 'highlight') {
    s.verdictTimer = ((s.verdictTimer - 10) << 16) >> 16; // [0x128] -= 10 @0x1806fe-706
    if (s.verdictTimer <= 0) { s.stage = 'zoom'; s.state = 6; s.zoom = 0; fx.push({ type: 'note', kind: 'subs-state6' }); } // SetSubsState(6,1) @0x180710
  } else if (s.stage === 'zoom') {
    s.zoom += 1; // [0x12a] += 1 @0x1808d8
    if (s.zoom > 9) { // SetSubsState(11,1) -> ShowCommonPopup(1) @0x180326
      s.stage = 'confirm';
      s.state = 11;
      s.correct = Number.isInteger(view.answer) ? view.answer === view.selected : null; // @0x18035e-62
      const cf = roP5SubsClueFlag(view.selected);
      s.subtitle = Object.freeze({
        text: view.clueTexts[view.selected] ?? null,
        correct: s.correct,
        flag: cf.flag,
        element: cf.element,
        via: 'SetCommonSubsStr @0x12ea82 (text->[popup+0x144], correct->[0x174], flag->[0x175])',
      });
      fx.push({
        type: 'popup', popupType: ROP5_SUBS_NATIVE.popupType, text: s.subtitle.text, correct: s.correct, flag: 0, element: 7,
      });
      fx.push({ type: 'sound', id: ROP5_SUBS_NATIVE.sounds.popupOpen }); // SetCommonType(1) tail @0x12ed5e
    }
  } else if (s.stage === 'film') {
    s.film = (s.film - 10) & 0xff; // [0x126] -= 10 @0x180922
    if (s.film & 0x80) {
      if (s.correct === true) { // state-7 end -> SetSubsState(10,1) + RunEventScript([0x136])
        s.stage = 'done'; s.state = 10; s.done = true; s.busy = false;
        if (view.question && !view.doneScriptFired && Number.isInteger(view.filmScript)) {
          fx.push({ type: 'run-event-script', id: view.filmScript, lane: 0x136, via: '_pnlFilm__OnDraw @0x18095a -> RunEventScript @0x180962' });
          s.fired = true;
        }
        fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      } else if (s.correct === false) { // state-8 -> SetSubsState(9) AddSubsDamage([0x132])
        s.stage = 'damage'; s.state = 9;
        s.meter = roP5SubsDamage(view, view.damage).meter; // @0x18030e-18
        s.shakeOut = 8;
        fx.push({ type: 'subs-meter', meter: s.meter, via: 'SetSubsState(9) AddSubsDamage([0x132]) @0x18030e-18' });
      } else {
        s.stage = 'done'; s.state = 10; s.done = true; s.busy = false;
        fx.push({ type: 'note', kind: 'subs-verdict-unknown' });
        fx.push({ type: 'vm-verb', verb: 'resolveSubs' });
      }
    }
  } else if (s.stage !== 'confirm') {
    stepSubsClosingStage(view, s, fx);
  }
  return withSubsDerived({
    ...view,
    ...stepSubsAnimFrames(view, s),
    state: s.state,
    meter: s.meter,
    shake: s.shakeOut,
    verdictTimer: s.verdictTimer,
    zoom: s.zoom,
    film: s.film,
    stage: s.stage,
    phase: s.phase,
    fresh: s.fresh,
    correct: s.correct,
    subtitle: s.subtitle,
    done: s.done,
    busy: s.busy,
    doneScriptFired: view.doneScriptFired || s.fired,
    fx: Object.freeze(fx),
  });
}

/** Drain a ticked subs view's effects (data, never a throw). */
export function roP5SubsVerbs(view) {
  return Array.isArray(view?.fx) ? view.fx : [];
}

const SUBS_PANEL_REG = Object.freeze({
  pnlClue_00: 7,
  pnlClue_01: 8,
  pnlClue_02: 9,
  pnlClue_03: 10,
  pnlClue_04: 11,
  pnlAllTouch: 34,
  pnlInfoBut: 35,
});

export function roP5SubsRows(view, surfW, surfH, opts = {}) {
  const resolveRect = makeRectResolver(opts, SUBS_PANEL_SEEDS, surfW, surfH);
  const rows = [];
  // [p5-S06] P5-C26: only the fail/end-success loop row (AllTouch @0x180072/
  // @0x180086) is live while the T13/T12 legs wait for the player's tap.
  if (view.stage === 'confirm' || view.stage === 'closed') return rows;
  if (view.stage === 'fail' || view.stage === 'end-success') {
    if (view.phase !== 'loop') return rows;
    const rect = resolveRect('pnlAllTouch', 34) ?? { x: 0, y: 0, w: surfW, h: surfH };
    rows.push(Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: 34,
      rect: Object.freeze({ ...rect }),
    }));
    return rows;
  }
  const startY = Math.trunc(surfH * 0.3);
  const gap = 4;
  const clueH = Math.max(18, Math.trunc((surfH - startY - 4 * gap) / 5)); // fallback only
  const centred = Number.isInteger(view.clueImgSet) && view.clueImgSet >= 0;
  const count = centred ? clampInt(view.shown, 0, 5, 0) : 5;
  for (let k = 0; k < count; k += 1) {
    const panel = `pnlClue_0${k}`;
    const reg = SUBS_PANEL_REG[panel];
    const rect = centred ? rop5SubsClueRect(k, count, surfW, surfH) : resolveRect(panel, reg)
      ?? { x: Math.trunc(surfW * 0.06), y: Math.trunc(surfH * 0.30) + k * (clueH + 4), w: Math.trunc(surfW * 0.88), h: clueH };
    rows.push(Object.freeze({
      kind: 'clue',
      panel,
      reg,
      index: k,
      revealed: k < view.shown,
      selected: view.selected === k,
      rect: Object.freeze({ ...rect }),
    }));
  }
  const allRect = resolveRect('pnlAllTouch', 34) ?? { x: 0, y: 0, w: surfW, h: Math.max(1, Math.trunc(surfH * 0.30)) };
  rows.push(Object.freeze({
    kind: 'alltouch',
    panel: 'pnlAllTouch',
    reg: 34,
    rect: Object.freeze({ ...allRect }),
  }));
  const infoRect = resolveRect('pnlInfoBut', 35) ?? { x: surfW - 48, y: surfH - 48, w: 48, h: 48 };
  rows.push(Object.freeze({
    kind: 'button',
    panel: 'pnlInfoBut',
    reg: 35,
    rect: Object.freeze({ ...infoRect }),
  }));
  return rows;
}

export function roP5SubsHit(rows, x, y) {
  return hitBestRow(rows, x, y);
}

const SUBS_CLUE_PANELS = Object.freeze(new Set([
  'pnlClue_00', 'pnlClue_01', 'pnlClue_02', 'pnlClue_03', 'pnlClue_04',
]));

function subsPanelVisible(panel, view) {
  const stage = view?.stage;
  if (panel === 'pnlAllTouch') return (stage === 'fail' || stage === 'end-success') && view?.phase === 'loop';
  if (SUBS_CLUE_PANELS.has(panel)) return stage !== 'fail' && stage !== 'end-success' && stage !== 'closed';
  if (panel === 'pnlInfoBut') return stage !== 'fail' && stage !== 'end-success' && stage !== 'closed';
  return stage !== 'closed';
}

function subsFormPlatesOf(hasForm, form, layout, panels) {
  if (!hasForm) return Object.freeze([]);
  const shownRegs = new Set(panels.filter((p) => p.visible).map((p) => p.reg));
  return collectSpritePlates(form, layout, shownRegs);
}

function subsFormStateOf(view) {
  return Number.isInteger(view?.state) ? view.state : subsNativeState(view?.stage, view?.correct);
}

function subsFormTextOf(view) {
  return {
    stage: typeof view?.stage === 'string' ? view.stage : null,
    phase: typeof view?.phase === 'string' ? view.phase : null,
  };
}

function subsFormMotionOf(view, state) {
  return {
    filmState: state === 7 || state === 8 ? state : null,
    filmMot: Number.isInteger(view?.filmMot) ? view.filmMot : 0,
    film: Number.isFinite(view?.film) ? view.film : 0,
    verdictTimer: Number.isFinite(view?.verdictTimer) ? view.verdictTimer : 0,
  };
}

/** Expose the Form-34 draw model: native panel rects, film motion/advance
 *  state, damage gauge + shake, clue cards and highlights. */
export function rop5SubsFormView(form, view, surfW = 960, surfH = 640) {
  const hasForm = Boolean(form && Array.isArray(form.children));
  const layout = hasForm ? roP5AnchoredLayout(form, surfW, surfH) : null;
  const surface = { w: surfW, h: surfH };
  const formArg = hasForm ? form : null;
  const panels = collectFormPanels(formArg, layout, SUBS_PANEL_SEEDS, surface, (panel) => subsPanelVisible(panel, view));
  const plates = subsFormPlatesOf(hasForm, form, layout, panels);
  const gauge = subsGaugeState(view);
  const state = subsFormStateOf(view);
  const text = subsFormTextOf(view);
  const motion = subsFormMotionOf(view, state);
  return Object.freeze({
    formId: ROP5_FORM_SUBS,
    stage: text.stage,
    phase: text.phase,
    state,
    ...motion,
    shown: clampInt(view?.shown, 0, 5, 0),
    selected: Number.isInteger(view?.selected) ? view.selected : -1,
    gauge,
    damageGauge: gauge,
    meter: gauge.meter,
    shake: gauge.shake,
    idx: Number.isInteger(view?.idx) ? view.idx : -1,
    filmSetNo: Number.isInteger(view?.filmSetNo) ? view.filmSetNo : null,
    clueImgSet: Number.isInteger(view?.clueImgSet) ? view.clueImgSet : null,
    clueCount: Number.isInteger(view?.clueCount) ? view.clueCount : null,
    animFrame: Number.isFinite(view?.animFrame) ? view.animFrame : 0,
    stateFrame: Number.isFinite(view?.stateFrame) ? view.stateFrame : 0,
    filmAction: Number.isInteger(view?.filmAction) ? view.filmAction : null,
    clueCards: subsClueCardsOf(view),
    highlight: subsHighlightOf(view),
    subtitle: view?.subtitle ?? null,
    plates,
    panels,
    visibleCount: plates.length,
  });
}

export function rop5SubsClueCards(view) {
  return subsClueCardsOf(view);
}

export function roP5SubsActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('subs-shape', 'view + row required');
  }
  if (row.kind === 'clue') {
    // native gate @0x180a14: shown > idx && state == 4
    if (view.stage !== 'answer') {
      return { view, fx: [{ type: 'refusal', reason: `rop5-subs-clue-out-of-stage:${view.stage} (gate s8[0x116]==4 @0x180a1c-22)` }] };
    }
    if (row.index >= view.shown) {
      return { view, fx: [{ type: 'refusal', reason: `rop5-subs-clue-not-shown:${row.index} (gate s16[0x130] @0x180a14-1a)` }] };
    }
    const ans = view.clueAns[row.index] ?? null;
    // [p5-S06] P5-C26 PressEachClue @0x180a14: state 4 + clue < shown ->
    // [0x142]=k, SetSubsState(5,1) ([0x128]=100 @0x1802c8). The correctness
    // verdict + subtitle card now publish at the state-11 confirm entry
    // (@0x18035e-62/@0x12ea82), not on the raw tap.
    return {
      view: withSubsDerived({
        ...view,
        selected: row.index,
        stage: 'highlight',
        state: 5,
        verdictTimer: 100,
        correct: null,
        subtitle: null,
      }),
      fx: [{ type: 'note', kind: 'subs-answer', index: row.index, ans }],
    };
  }
  if (row.panel === 'pnlAllTouch') {
    // [w6a-subs] The state-1 title tap advances the intro to the reel
    // state (SetSubsState(2,1)): the 67 title strip/text drop and the
    // film (299:0) plays from cut 0 (`event_insight_22_and_subs_34`
    // ticks 95/110). Gated on the title stages only.
    if ((view.stage === 'intro' || view.stage === 'title') && view.state !== 2) {
      if (view.filmClock && typeof view.filmClock === 'object') view.filmClock.draws = 0;
      return {
        view: withSubsDerived({
          ...view,
          stage: 'intro-reel',
          state: 2,
          fx: Object.freeze([]),
          animKey: '', animFrame: 0, stateFrame: 0, answerFrame: 0,
        }),
        fx: [
          { type: 'note', kind: 'subs-intro-reel', via: 'pnlAllTouch state 1 -> SetSubsState(2,1)' },
          // Native tap-confirm sound on the state-1 -> state-2 advance
          // (`event_insight_22_and_subs_34` tick-95 ui_sound 79 req).
          { type: 'sound', id: 79 },
        ],
      };
    }
    // GameEvSpSubs::pnlAllTouch__OnKeypress @0x180039: the T13/T12 loop tap
    // (@0x180072 / @0x180086) starts the fail/success outro; otherwise inert.
    if ((view.stage === 'fail' || view.stage === 'end-success') && view.phase === 'loop') {
      return {
        view: Object.freeze({ ...view, phase: 'out', fx: Object.freeze([]) }),
        fx: [{ type: 'note', kind: 'subs-alltouch-out', via: 'AllTouch @0x180072 / @0x180086' }],
      };
    }
    return { view, fx: [{ type: 'note', kind: 'subs-alltouch' }] };
  }
  if (row.panel === 'pnlInfoBut') {
    // `GameEvSpSubs::_pnlInfoBut__OnKeypress` @0x17ffe4 -> ChangeMotSpr(1, [form+0xc0]) + sound 0x48;
    // OnSpriteEnd @0x180c3c -> cGameInCollectionMenu::CreateForm @0x12a024.
    if (view.infoPaused) {
      return { view, fx: [{ type: 'note', kind: 'subs-info-busy' }] };
    }
    return {
      view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
      fx: [
        { type: 'note', kind: 'subs-info-mot', via: 'ChangeMotSpr(1,[form+0xc0]) @0x180006 ([0x140]=1 @0x17fffe)' },
        { type: 'sound', id: 0x48 },
      ],
    };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-subs-unknown-row:${row.panel ?? '?'}` }] };
}

/* ---------------- 3. the insight view (op163/164) ---------------- */

export const ROP5_INSIGHT_NATIVE = Object.freeze({
  idWord: 0x2b60dc, // cBaseFormInsight::ID = 22 (0x16)
  driver: 'GameEvSpInsight',
  driverZti: 0x2abc48,
  startInsight: 0x148e4c, // op163 case @0x11247d (4 s16, u32 e @0x1124ae, text); ManageShowForm caller @0x148e7c (#0x16)
  continueInsight: 0x148de0, // op164 case @0x1124f1; caller @0x148e10 (#0x16)
  continueSetInsight: 0x148e2c, // op164 SetInsight(a,b,candles,c,d,NULL) @0x17cdc8
  candleWriteBack: 0x17d5b2, // SetInsightState(7): strb [ev+0x185] <- u16[form+0x3bc]
  poll: { at: 0x1103aa, proc: 0x140ea0, byte: 0x184 }, // ^1; armed @0x148eac/@0x148e3a
  exitInsight: 0x140e80, // ExitInsight(int): [ev+0x184]=0 @0x140e8a, then RunEventScript @0x140e94
  setInsightState: 0x17cf90, // state machine; state byte [0x3d4]
  stateCases: Object.freeze({ S0: 0x17cffe, S1: 0x17d05a, S2: 0x17d23c, S3: 0x17d2ec, S4: 0x17d324, S5: 0x17d3d6, S6: 0x17d40e, S7: 0x17d5a4 }),
  pressUpDown: 0x17dd5c, // PressUpDown(side,dir): gates @0x17dd60-6e, wrap @0x17dd96-a8, [0x3c8]=3 + sound 87 @0x17dde6
  isPressable: 0x17d978, // isPressableUpDown = (s8[0x3d4]==2) — gates Info/Plus/Insight/the four cursor buttons
  procAnsPanel: 0x17d87c, // ProcAnsPanel: the [0x3c8] slide offset
  lockFrames: 3, // [0x3c8] = 3 on a move @0x17dde6
  pressYes: 0x17d900, // PressInsightYes: 32-bit word compare of both cursors vs both answers
  answerKey: 0x17ca50, // GetExcelDataCnt: count + the LAST col whose u8 mark == 1 (default 0xffff)
  scripts: Object.freeze({ success: 0x394, failure: 0x398 }), // SetInsight @0x17cde8/f6
  wrongSwitch: 625, // SetSwitchEvent(625,1) on the S4 wrong arm @0x17d39e-a8
  sounds: Object.freeze({
    yes: 91, no: 92, candle: 93, verdict: 94, correct: 95, wrong: 96, outro: 97, move: 87, plus: 89, insight: 90, intro: 86,
  }),
  outroFrames: 11, // [0x38c]=11 @0x17d40e; OnProcess @0x17d8d4 decrements to 0 then S7
  allTouchReg: 178, // pnlAllTouch @0x103226 (the S4 correct-path tap @0x17c9ca)
  s23Start: 0x148e4c,
  stageNames: Object.freeze({ S0: 'title', S1: 'intro', S2: 'select', S3: 'confirm', S4: 'verdict', S5: 'candle', S6: 'outro', S7: 'done' }),
  panelGroups: Object.freeze({ plus: [0x12, 181], yes: [0x19, 186], no: [0x1a, 187], insight: [0x1b, 188] }),
  // sheets: SET_23 @0x18d726: row*32 stride from the accessor; the marker is
  // SIGNED — GetSpInsightRightIdx loads `ldrb` but its SHARED return extends
  // (`sxtb r0,r0` @0x18d722), so an empty column is -1. The strings are
  // u32 @+12/+16/+20 (cols 0..2, @0x18d752-772).
  setInsight: 23,
  getStr: 0x18d726,
  getRightIdx: 0x18d6ae,
  yes: { code: 0x17d91c, sound: 91 }, // pnlYesBut__OnKeypress: 0x17c136(0x21)+0x17d900+fx 0x5b
  no: { code: 0x17d5f0, sound: 92 }, // pnlNoBut__OnKeypress: 0x17c136(0x21)+0x17cf90(2)+fx 0x5c
  candles: 10, // pnlCandle00..09 regs 123..132
});

function insightCandleCountOf(view) {
  return clampInt(view?.candles, 0, 10, 0);
}

function insightGaugeOf(view) {
  const candleCount = insightCandleCountOf(view);
  const max = clampInt(view?.candlesMax, 0, 10, 10);
  const cells = [];
  for (let i = 0; i < 10; i += 1) cells.push(i < candleCount);
  return Object.freeze({
    candleCount,
    value: candleCount,
    max,
    spriteSet: 31,
    cells: Object.freeze(cells),
  });
}

function insightTimerOf(view) {
  const countdown = clampInt(view?.countdown, 0, 0x7fffffff, 0);
  return Object.freeze({
    countdown,
    active: view?.stage === 'outro' && countdown > 0,
  });
}

function insightSelectedIndexes(view) {
  const left = Array.isArray(view?.left) ? view.left : [];
  const right = Array.isArray(view?.right) ? view.right : [];
  return {
    left,
    right,
    li: clampInt(view?.leftCursor, 0, Math.max(0, left.length - 1), 0),
    ri: clampInt(view?.rightCursor, 0, Math.max(0, right.length - 1), 0),
  };
}

function insightAnsOf(view) {
  const s = insightSelectedIndexes(view);
  return Object.freeze({ left: s.left[s.li] ?? null, right: s.right[s.ri] ?? null });
}

function insightKeywordOf(view) {
  const s = insightSelectedIndexes(view);
  return Object.freeze({
    left: Object.freeze({ index: s.li, text: s.left[s.li] ?? null, total: s.left.length }),
    right: Object.freeze({ index: s.ri, text: s.right[s.ri] ?? null, total: s.right.length }),
  });
}

function withInsightDerived(view) {
  const gauge = insightGaugeOf(view);
  return Object.freeze({
    ...view,
    candleCount: gauge.candleCount,
    gauge,
    timer: insightTimerOf(view),
    ans: insightAnsOf(view),
    keyword: insightKeywordOf(view),
  });
}

/**
 * GetExcelDataCnt @0x17ca50 over a SET_23 row (cols 0..5). GetSpInsightRightIdx
 * @0x18d6ae loads `ldrb` but its SHARED return sign-extends (`sxtb` @0x18d722),
 * so the marker is signed: an empty column is -1. The counter @0x17ca8c does
 * `sxth(m); cmp #0; blt` — it counts ONLY nonnegative markers; the answer is
 * the LAST col whose marker == 1 (@0x17ca94), default 0xffff. Out-of-range row
 * -> `{0, 0xffff}` (@0x17ca70-76). (A-05: the previous `&0xff` erased the sign
 * and counted every column, returning 6 for every valid row.)
 */
export function roP5InsightAnswerKey(tables, row) {
  const sheet = tables?.sheets?.SET_23;
  if (!sheet || !Number.isInteger(row) || row < 0 || row >= sheet.count) {
    return Object.freeze({ count: 0, solution: 0xffff });
  }
  let count = 0;
  let solution = 0xffff;
  for (let c = 0; c < 6; c += 1) {
    const m = getRoP5InsightRightIdx(tables, row, c); // s8 (sxtb @0x18d722)
    if (m >= 0) count += 1; // @0x17ca8c: sxth(m) >= 0
    if (m === 1) solution = c; // @0x17ca94: the LAST marked col wins
  }
  return Object.freeze({ count, solution });
}

/**
 * PressInsightYes @0x17d900: the 32-bit word compare of (cursorL | cursorR<<16)
 * vs (answerL | answerR<<16) — BOTH cursors against BOTH answer columns
 * (@0x17d900-0c), not just the left one. True iff both match.
 */
export function roP5InsightVerdict(view) {
  const s = view.solution;
  if (!Array.isArray(s) || s.length < 2) return false;
  return (view.leftCursor & 0xffff) === (s[0] & 0xffff)
    && (view.rightCursor & 0xffff) === (s[1] & 0xffff);
}

const INSIGHT_STATE_OF_STAGE = Object.freeze({
  title: 0, intro: 1, select: 2, confirm: 3, verdict: 4, candle: 5, outro: 6, done: 7,
});

export function createRoP5InsightView(model = {}) {
  const left = Array.isArray(model.left) ? model.left : [];
  const right = Array.isArray(model.right) ? model.right : [];
  const candles = Number.isFinite(model.candles) ? model.candles : 10; // [ev+0x185] @0x148e8c
  // [p5-S06] P5-C27: op163 starts at S0 (title, SetInsightState(0) @0x17cffe);
  // op164 ContinueInsight starts at S1 (SetInsightState(1) @0x148de0).
  const stage = ['title', 'intro', 'select'].includes(model.stage)
    ? model.stage : (model.intro ? 'intro' : 'select');
  return withInsightDerived({
    ...model,
    stage,
    state: Number.isInteger(model.state) ? model.state : (INSIGHT_STATE_OF_STAGE[stage] ?? 2),
    fresh: model.fresh === true, // an event-started motion spans one full frame
    text: typeof model.text === 'string' ? model.text : null, // op163 pool string
    left: Object.freeze([...left]),
    right: Object.freeze([...right]),
    leftCursor: 0, // pnlLCurIdx @0x17de05 family
    rightCursor: 0,
    candles, // [ev+0x185] read @0x148e8c
    candlesMax: candles, // [0x3ba]
    intu: Number.isFinite(model.intu) ? model.intu : 0,
    answer: null, // 'yes' | 'no' once confirmed
    // [p5-S05] P5-C04 verdict machine state:
    scripts: Array.isArray(model.scripts) ? Object.freeze([...model.scripts]) : null, // [0x394]/[0x398]
    solution: Array.isArray(model.solution) ? Object.freeze([...model.solution]) : null, // [0x3a8]/[0x3aa]
    verdict: null, // [0x3ac] boolean once YES is pressed
    phase: null, // sprite-chain phase ('out' title, 'in' intros, 'mot' | 'mot2' | 'wait-tap' | 'exit-mot')
    countdown: 0, // [0x38c]
    // [p5-S06] P5-C27 cursor lockout/slide (ProcAnsPanel @0x17d87c):
    lock: 0, // [0x3c8] slide countdown; > 0 blocks PressUpDown @0x17dd60-6e
    lockSide: null, // [0x3c9]
    lockDir: null, // [0x3ca]
    nudge: null, // ProcAnsPanel panel y-offset { side, px }
    columnDrag: null, // MoveLRPanel drag anchor [+0x384]/[+0x388] ({panel,x,y} | null)
    intuLatch: false, // [0x3b9] (intuition latch; server-fed, stays false offline)
    infoPaused: false, // [form+0x425] info motion opening leg @0x17d9ca
    timerHold: false, // true from InfoBut release until Collection exits
    fx: Object.freeze([]), // per-tick effects the host drains
    done: false,
    animKey: '', animFrame: 0, stateFrame: 0, slideStep: 5,
  });
}

/** [p5-S04] P5-C05 op164 ContinueInsight @0x148de0 -> SetInsight @0x17cdc8:
 *  re-arms an existing insight view with new columns and the current candle
 *  lane, resetting both cursors/selection (@0x17cdee/f2) and the text
 *  (@0x17cdfc). `model` = { text, candles, left, right }. */
export function roP5InsightContinue(view, model = {}) {
  const candles = Number.isFinite(model.candles) ? model.candles : view.candles;
  return withInsightDerived({
    ...view,
    stage: 'intro', // [p5-S06] ContinueInsight -> SetInsightState(1) @0x148de0
    state: 1,
    fresh: true, // the op164 event starts the [0x16c] intro motion
    text: null, // [form+0x39c] = NULL @0x17cdfc
    confirmText: model.confirmText ?? view.confirmText,
    intu: Number.isFinite(model.intu) ? model.intu : view.intu,
    left: Object.freeze([...(model.left ?? [])]),
    right: Object.freeze([...(model.right ?? [])]),
    leftCursor: 0, // [0x3a4] @0x17cdf2
    rightCursor: 0, // [0x3a6] @0x17cdee
    candles,
    candlesMax: candles, // [0x3ba]
    scripts: Array.isArray(model.scripts) ? Object.freeze([...model.scripts]) : view.scripts, // [0x394]/[0x398]
    solution: Array.isArray(model.solution) ? Object.freeze([...model.solution]) : view.solution, // [0x3a8]/[0x3aa]
    answer: null,
    verdict: null, // [0x3ac]
    phase: null,
    lock: 0,
    lockSide: null,
    lockDir: null,
    nudge: null,
    countdown: 0, // [0x38c]
    infoPaused: false,
    timerHold: false,
    fx: Object.freeze([]),
    done: false,
    animKey: '', animFrame: 0, stateFrame: 0, slideStep: 5,
  });
}

export function roP5InsightRows(view, surfW, surfH, opts = {}) {
  const resolveRect = makeRectResolver(opts, INSIGHT_PANEL_SEEDS, surfW, surfH);
  // [p5-S06] P5-C27: S0 title = only AllTouch (AllTouch @0x17c9a4); S4 correct
  // tap = AllTouch @0x17c9ca; S3 YES/NO shown only after their intros
  // (@0x17d30e-22/@0x17e308/@0x17e324); S2 = the 9 select rows (YES/NO hidden,
  // @0x17d278; the 0x1b Insight intro during `phase==='in'` hides pnlInsightBut
  // @0x17d28c-9e). Every other state hides AllTouch/Left/Right (@0x17cfb4-e2).
  if (view.stage === 'title' || (view.stage === 'verdict' && view.phase === 'wait-tap')) {
    const rect = resolveRect('pnlAllTouch', ROP5_INSIGHT_NATIVE.allTouchReg) ?? { x: 0, y: 0, w: surfW, h: surfH };
    return [Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: ROP5_INSIGHT_NATIVE.allTouchReg,
      rect: Object.freeze({ ...rect }),
    })];
  }
  const bandH = Math.max(40, Math.trunc(surfH * 0.16));
  const yBand = surfH - bandH;
  const mk = (panel, reg, rect) => Object.freeze({
    kind: 'button',
    panel,
    reg,
    rect: Object.freeze({ ...(resolveRect(panel, reg) ?? rect) }),
  });
  if (view.stage === 'confirm') {
    if (view.phase === 'in') return []; // the YES/NO intros are still playing
    return [
      mk('pnlYesBut', 186, { x: Math.trunc(surfW * 0.25), y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
      mk('pnlNoBut', 187, { x: Math.trunc(surfW * 0.5), y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
    ];
  }
  if (view.stage !== 'select') return [];
  const colW = Math.trunc(surfW * 0.42);
  const rows = [
    mk('pnlLUpBut', 182, { x: 0, y: Math.trunc(surfH * 0.3), w: 48, h: bandH }),
    mk('pnlLDownBut', 183, { x: 0, y: Math.trunc(surfH * 0.3) + bandH + 4, w: 48, h: bandH }),
    mk('pnlRUpBut', 184, { x: surfW - 48, y: Math.trunc(surfH * 0.3), w: 48, h: bandH }),
    mk('pnlRDownBut', 185, { x: surfW - 48, y: Math.trunc(surfH * 0.3) + bandH + 4, w: 48, h: bandH }),
    mk('pnlLeftTouch', 179, { x: 48, y: 0, w: colW, h: surfH - bandH }),
    mk('pnlRightTouch', 180, { x: surfW - colW - 48, y: 0, w: colW, h: surfH - bandH }),
    mk('pnlPlusBut', 181, { x: 0, y: yBand, w: Math.trunc(surfW * 0.25), h: bandH }),
  ];
  if (view.phase !== 'in') {
    rows.push(mk('pnlInsightBut', 188, { x: Math.trunc(surfW * 0.75), y: yBand, w: Math.trunc(surfW * 0.125), h: bandH }));
  }
  rows.push(mk('pnlInfoBut', 189, { x: Math.trunc(surfW * 0.875), y: yBand, w: Math.trunc(surfW * 0.125), h: bandH }));
  return rows;
}

export function roP5InsightHit(rows, x, y) {
  return hitBestRow(rows, x, y);
}

const INSIGHT_SELECT_PANELS = Object.freeze(new Set([
  'pnlLUpBut', 'pnlLDownBut', 'pnlRUpBut', 'pnlRDownBut',
  'pnlLeftTouch', 'pnlRightTouch', 'pnlPlusBut', 'pnlInsightBut', 'pnlInfoBut',
]));

function insightPanelVisible(panel, view) {
  const stage = view?.stage;
  const phase = view?.phase;
  if (panel === 'pnlAllTouch') return stage === 'title' || (stage === 'verdict' && phase === 'wait-tap');
  if (panel === 'pnlYesBut' || panel === 'pnlNoBut') return stage === 'confirm' && phase !== 'in';
  if (panel === 'pnlInsightBut') return stage === 'select' && phase !== 'in';
  if (INSIGHT_SELECT_PANELS.has(panel)) return stage === 'select';
  return stage !== 'done';
}

function insightCandleViews(panels, candleCount) {
  return panels
    .filter((p) => p.panel.startsWith('pnlCandle'))
    .map((p) => {
      const index = Number(p.panel.slice(-2));
      return Object.freeze({ ...p, index, lit: index < candleCount });
    });
}

function insightFormPlatesOf(hasForm, form, layout, panels) {
  if (!hasForm) return Object.freeze([]);
  const shownRegs = new Set(panels.filter((p) => p.visible).map((p) => p.reg));
  return collectSpritePlates(form, layout, shownRegs);
}

function insightFormStageFields(view) {
  const stage = typeof view?.stage === 'string' ? view.stage : null;
  const phase = typeof view?.phase === 'string' ? view.phase : null;
  const state = Number.isInteger(view?.state)
    ? view.state : (INSIGHT_STATE_OF_STAGE[view?.stage] ?? null);
  return {
    stage,
    phase,
    state,
    animFrame: finiteFieldOf(view, ['animFrame', 'stateFrame', 'frame']) ?? 0,
    stageFrame: finiteFieldOf(view, ['stageFrame']) ?? 0,
    slideStep: finiteFieldOf(view, ['slideStep']) ?? 5,
  };
}

function insightFormColumns(view) {
  return {
    left: Array.isArray(view?.left) ? view.left : Object.freeze([]),
    right: Array.isArray(view?.right) ? view.right : Object.freeze([]),
    leftCursor: clampInt(view?.leftCursor, 0, 0x7fffffff, 0),
    rightCursor: clampInt(view?.rightCursor, 0, 0x7fffffff, 0),
  };
}

/** Expose the Form-22 draw model: candle count 0..10, selected answer/keyword
 *  columns, ProcAnsPanel nudge and derived gauge/timer state. */
export function rop5InsightFormView(form, view, surfW = 960, surfH = 640) {
  const hasForm = Boolean(form && Array.isArray(form.children));
  const layout = hasForm ? roP5AnchoredLayout(form, surfW, surfH) : null;
  const surface = { w: surfW, h: surfH };
  const panels = collectFormPanels(hasForm ? form : null, layout, INSIGHT_PANEL_SEEDS, surface, (panel) => insightPanelVisible(panel, view));
  const plates = insightFormPlatesOf(hasForm, form, layout, panels);
  const gauge = insightGaugeOf(view);
  const stage = insightFormStageFields(view);
  const columns = insightFormColumns(view);
  return Object.freeze({
    formId: ROP5_FORM_INSIGHT,
    ...stage,
    candleCount: gauge.candleCount,
    candlesMax: gauge.max,
    gauge,
    timer: insightTimerOf(view),
    ans: insightAnsOf(view),
    keyword: insightKeywordOf(view),
    nudge: view?.nudge ?? null,
    answer: view?.answer ?? null,
    verdict: view?.verdict ?? null,
    ...columns,
    candles: Object.freeze(insightCandleViews(panels, gauge.candleCount)),
    plates,
    panels,
    visibleCount: plates.length,
  });
}

/** [p5-S06] P5-C27 PressUpDown(side, dir) @0x17dd5c: side 1 = LEFT
 *  ([0x3a0] count / [0x3a4] cursor), 0 = RIGHT ([0x3a2]/[0x3a6]); dir 1 = -1
 *  (Up), 0 = +1 (Down). Gates [0x3b9] (intuition latch) and s8[0x3c8] > 0 (the
 *  3-frame lockout) @0x17dd60-6e; WRAP @0x17dd96-a8; [0x3c8]=3 + UI sound 87
 *  @0x17dde6-fa. SetQuestMarkBut's tried-marks ([0x3b0]/[0x3b4]) are
 *  intuition-only (unported). */
export function roP5InsightPressUpDown(view, side, dir) {
  if (view.intuLatch || view.lock > 0) {
    return { view, fx: [{ type: 'note', kind: 'insight-updown-locked', lock: view.lock }] };
  }
  const n = side ? view.left.length : view.right.length;
  let cur = (side ? view.leftCursor : view.rightCursor) + (dir ? -1 : 1);
  if (n <= 0) cur = 0;
  else if (cur >= n) cur = 0; // @0x17dd96-a0
  else if (cur < 0) cur = n - 1; // @0x17dda2-a8
  const next = {
    ...view, lock: ROP5_INSIGHT_NATIVE.lockFrames, lockSide: side ? 'L' : 'R', lockDir: dir ? 1 : 0, fx: Object.freeze([]),
  };
  if (side) next.leftCursor = cur; else next.rightCursor = cur;
  return {
    view: withInsightDerived(next),
    fx: [
      { type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.move },
      { type: 'note', kind: 'insight-move', column: side ? 'L' : 'R', cursor: cur },
    ],
  };
}

/** Native column-drag threshold: `cmp #0x1e; ble` @0x17dfd2 (30 px, form space). */
export const ROP5_INSIGHT_DRAG_THRESHOLD = 30;

/**
 * Genuine `MoveLRPanel` @0x17df6c (via `_pnlLeftTouch` @0x17dffc side=1 /
 * `_pnlRightTouch` @0x17dfec side=0): touch type 1 (press) stores the
 * [+0x384]/[+0x388] anchor; types 3/4 clear it to -1; every event then
 * re-reads the pointer and, when |anchorY - curY| > 30, re-anchors and
 * fires `PressUpDown(side, delta>0 ? 1 : 0)` (finger up -> cursor up).
 * The [+0x3b9] latch short-circuits both touch handlers before the call.
 * `touch` = { touchType: 1|2|3|4, x, y } in form space.
 */
export function rop5InsightColumnTouch(view, panel, touch) {
  const side = panel === 'pnlLeftTouch' ? 1 : 0;
  if (view.intuLatch) {
    return { view, fx: [{ type: 'note', kind: 'insight-column-drag-latched', column: side ? 'L' : 'R' }] };
  }
  const type = touch?.touchType;
  const x = Number.isFinite(touch?.x) ? touch.x : 0;
  const y = Number.isFinite(touch?.y) ? touch.y : 0;
  let drag = view.columnDrag ?? null;
  if (type === 1) drag = Object.freeze({ panel, x, y });
  else if (type === 3 || type === 4) drag = null;
  const anchored = drag && drag.panel === panel ? drag : null;
  if (!anchored) {
    const nextView = drag ? view : Object.freeze({ ...view, columnDrag: null });
    return { view: nextView, fx: [{ type: 'note', kind: 'insight-column-touch', column: side ? 'L' : 'R', touchType: type ?? null }] };
  }
  const delta = anchored.y - y;
  if (Math.abs(delta) <= ROP5_INSIGHT_DRAG_THRESHOLD) {
    return {
      view: Object.freeze({ ...view, columnDrag: anchored }),
      fx: [{ type: 'note', kind: 'insight-column-drag', column: side ? 'L' : 'R', delta }],
    };
  }
  const moved = roP5InsightPressUpDown(
    Object.freeze({ ...view, columnDrag: Object.freeze({ panel, x, y: anchored.y }) }),
    side,
    delta > 0 ? 1 : 0,
  );
  const reanchored = Object.freeze({ ...moved.view, columnDrag: Object.freeze({ panel, x, y }) });
  return {
    view: withInsightDerived(reanchored),
    fx: [
      ...moved.fx,
      { type: 'note', kind: 'insight-column-drag-move', column: side ? 'L' : 'R', delta },
    ],
  };
}

/** [p5-S06] P5-C27 painter data (pnlLAns/pnlRAns draw ONLY the selected option
 *  @0x17bf66-7c; LCurIdx = cursor+1 @0x17d86a, LTotalIdx = count @0x17d85a;
 *  `nudge` = ProcAnsPanel's slide of the moved panel @0x17d884-c6). */
export function roP5InsightPanels(view) {
  const side = (texts, cur) => Object.freeze({ text: texts[cur] ?? null, cur: cur + 1, total: texts.length });
  return Object.freeze({
    left: side(view.left, view.leftCursor),
    right: side(view.right, view.rightCursor),
    nudge: view.nudge ?? null,
  });
}

export function roP5InsightActivate(view, row) {
  const point = arguments[2] ?? null;
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('insight-shape', 'view + row required');
  }
  const panel = row.panel;
  const cursor = activateInsightCursor(view, panel);
  if (cursor) return cursor;
  const confirmResult = activateInsightConfirm(view, panel);
  if (confirmResult) return confirmResult;
  const yesNo = activateInsightYesNo(view, panel);
  if (yesNo) return yesNo;
  const allTouch = activateInsightAllTouch(view, panel);
  if (allTouch) return allTouch;
  if (panel === 'pnlIntuButL' || panel === 'pnlIntuButR') {
    // [P5-G09] same offline-notice lane as the inquiry intuition button
    // (UseIntuition @0x17dac0 -> NetProcHdr_UseIntuition @0x1831b8, req 0x13).
    return {
      view,
      fx: [{ type: 'offline-notice', kind: 'intuition', panel, via: 'UseIntuition @0x17dac0 (req 0x13 consumable, offline notice)' }],
    };
  }
  if (panel === 'pnlInfoBut') return activateInsightInfo(view);
  if (panel === 'pnlLeftTouch' || panel === 'pnlRightTouch') {
    // Drag-only columns (`MoveLRPanel` @0x17df6c): a plain release (the
    // router's type-3 dispatch) clears the anchor; press/move phases
    // arrive with `point.touchType` from the router feed.
    const touch = point && Number.isInteger(point.touchType)
      ? { touchType: point.touchType, x: point.x ?? 0, y: point.y ?? 0 }
      : { touchType: 3, x: point?.x ?? 0, y: point?.y ?? 0 };
    return rop5InsightColumnTouch(view, panel, touch);
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-insight-unknown-panel:${panel ?? '?'}` }] };
}

function activateInsightCursor(view, panel) {
  if (!['pnlLUpBut', 'pnlLDownBut', 'pnlRUpBut', 'pnlRDownBut'].includes(panel)) return null;
  // The four cursor buttons all call PressUpDown with (side, dir) — side 1 =
  // LEFT, 0 = RIGHT (@0x17de04/@0x17de5e/@0x17deb8/@0x17df12); dir 1 = Up.
  const map = {
    pnlLUpBut: [1, 1], pnlLDownBut: [1, 0], pnlRUpBut: [0, 1], pnlRDownBut: [0, 0],
  };
  const [side, dir] = map[panel];
  // isPressableUpDown @0x17d978: only S2 (s8[0x3d4]==2) is pressable.
  if (view.stage !== 'select') {
    return { view, fx: [{ type: 'note', kind: `insight-updown-inert:${view.stage}` }] };
  }
  return roP5InsightPressUpDown(view, side, dir);
}

function activateInsightConfirm(view, panel) {
  if (panel !== 'pnlPlusBut' && panel !== 'pnlInsightBut') return null;
  // [p5-S06] P5-C27: Plus @0x17da60 / Insight @0x17da00 are LOCAL S2 -> S3
  // legs (sounds 89/90), NOT server-fed. S3 is the YES/NO confirm.
  if (view.stage !== 'select') {
    return { view, fx: [{ type: 'note', kind: `insight-confirm-inert:${view.stage}` }] };
  }
  if (panel === 'pnlInsightBut' && view.phase === 'in') {
    return { view, fx: [{ type: 'note', kind: 'insight-insightbut-hidden' }] };
  }
  // [w6a-insight] During the select intro (`phase==='in'`) the confirm
  // controls are still playing their appear motions and answer no tap
  // (the native tap at the Plus rect during select-in emits nothing;
  // `event_insight_22_and_subs_34` tick 60->70).
  if (view.phase === 'in') {
    return { view, fx: [{ type: 'note', kind: 'insight-confirm-in-inert', panel }] };
  }
  const plus = panel === 'pnlPlusBut';
  return {
    view: Object.freeze({ ...view, stage: 'confirm', state: 3, phase: 'in', answer: null, fx: Object.freeze([]), animKey: 'confirm:in', animFrame: 0, stateFrame: 0 }),
    fx: [
      { type: 'sound', id: plus ? ROP5_INSIGHT_NATIVE.sounds.plus : ROP5_INSIGHT_NATIVE.sounds.insight },
      { type: 'note', kind: 'insight-confirm', via: plus ? 'PlusBut @0x17da82-94' : 'InsightBut @0x17da22-34' },
    ],
  };
}

function activateInsightYesNo(view, panel) {
  if (panel !== 'pnlYesBut' && panel !== 'pnlNoBut') return null;
  // [p5-S06] P5-C27: YES/NO are reachable only in S3 (their panels are
  // visible only after the S3 intros @0x17d30e). YES @0x17d91c ->
  // PressInsightYes @0x17d900 (word compare) -> S4 + sound 94 + (wrong)
  // SetSwitchEvent(625,1) @0x17d39e + sound 91. NO @0x17d606 -> S2 + sound 92.
  if (!(view.stage === 'confirm' && view.phase === null)) {
    return { view, fx: [{ type: 'note', kind: `insight-yesno-inert:${view.stage}${view.phase ? `:${view.phase}` : ''}` }] };
  }
  const yes = panel === 'pnlYesBut';
  if (!yes) {
    // IS-03: NO -> SetInsightState(2): re-enter select, answer 'no'.
    return {
      view: Object.freeze({ ...view, stage: 'select', state: 2, phase: 'in', answer: 'no', fx: Object.freeze([]), animKey: 'select:in', animFrame: 0, stateFrame: 0 }),
      fx: [
        { type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.no },
        { type: 'note', kind: 'insight-answer', yes: false },
      ],
    };
  }
  const correct = roP5InsightVerdict(view);
  const fx = [{ type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.verdict }];
  if (!correct) {
    fx.push({ type: 'vm-verb', verb: 'setFormSwitchEvent', args: [ROP5_INSIGHT_NATIVE.wrongSwitch, 1] });
  }
  fx.push({ type: 'sound', id: ROP5_INSIGHT_NATIVE.sounds.yes });
  fx.push({ type: 'note', kind: 'insight-answer', yes: true, correct });
  return {
    view: Object.freeze({
      ...view, stage: 'verdict', state: 4, verdict: correct, phase: 'mot', answer: 'yes', fx: Object.freeze([]),
      animKey: 'verdict:mot', animFrame: 0, stateFrame: 0,
    }),
    fx,
  };
}

function activateInsightAllTouch(view, panel) {
  if (panel !== 'pnlAllTouch') return null;
  // S0 title tap @0x17c9a4: (0x1c,[0x300]) + (0x1e,[0x310]); its end -> S1.
  // S4 correct-path tap @0x17c9ca: [0x31c] shown -> ChangeMotSpr(0x1f,
  // [0x324]); its end @0x17e3dc -> S6.
  if (view.stage === 'title') {
    if (view.phase === 'out') return { view, fx: [{ type: 'note', kind: 'insight-title-out-pending' }] };
    return {
      view: Object.freeze({ ...view, state: 1, phase: 'out', fx: Object.freeze([]), animKey: 'title:out', animFrame: 0, stateFrame: 0 }),
      fx: [{ type: 'note', kind: 'insight-title-out', via: 'AllTouch @0x17c9a4: (0x1c,[0x300]) + (0x1e,[0x310])' }],
    };
  }
  if (view.stage === 'verdict' && view.phase === 'wait-tap') {
    return {
      view: Object.freeze({ ...view, state: 4, phase: 'exit-mot', fx: Object.freeze([]), animKey: 'verdict:exit-mot', animFrame: 0, stateFrame: 0 }),
      fx: [{ type: 'note', kind: 'insight-exit-mot' }],
    };
  }
  return { view, fx: [{ type: 'note', kind: 'insight-alltouch-inert' }] };
}

function activateInsightInfo(view) {
  if (view.stage !== 'select' || view.intuLatch) {
    return { view, fx: [{ type: 'note', kind: `insight-info-inert:${view.stage}` }] };
  }
  if (view.infoPaused) {
    return { view, fx: [{ type: 'note', kind: 'insight-info-busy' }] };
  }
  return {
    view: Object.freeze({ ...view, infoPaused: true, timerHold: true }),
    fx: [
      { type: 'note', kind: 'insight-info-control', via: '@0x17c136(form,0x24,[0x1d4]) @0x17d9ca ([0x425]=1)' },
      { type: 'sound', id: 0x48 },
    ],
  };
}

function stepInsightInfoHold(view) {
  if (!view.timerHold) return null;
  if (view.infoPaused) {
    return Object.freeze({
      ...view,
      infoPaused: false,
      timerHold: true,
      fx: Object.freeze([{
        type: 'screen',
        screen: 'collection',
        owner: 'insight',
        via: 'GameEvSpInsight::OnSpriteEnd @0x17e420 -> cGameInCollectionMenu::CreateForm @0x12a024',
      }]),
    });
  }
  return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
}

/** Resume Insight after the Collection overlay closes (`Collection::__Exit`). */
export function rop5InsightCollectionClosed(view) {
  if (!view) return { view, fx: Object.freeze([]) };
  const wasHeld = view.timerHold === true || view.infoPaused === true;
  const next = Object.freeze({ ...view, infoPaused: false, timerHold: false, fx: Object.freeze([]) });
  return {
    view: next,
    fx: wasHeld
      ? Object.freeze([{ type: 'note', kind: 'insight-info-collection-closed', via: 'Collection::__Exit @0x129b94' }])
      : Object.freeze([]),
  };
}

function stepInsightCorrectStage(view, s, fx, S) {
  if (s.phase === 'mot') {
    if (liveHoldFrame(view, liveThreshold(view, [[67, 10, 45], [31, 16, 20]], 45))) return;
    s.phase = 'wait-tap';
    fx.push({ type: 'sound', id: S.correct }); // [0x320] end @0x17e32e-56
    return;
  }
  if (s.phase !== 'exit-mot') return;
  if (liveHoldFrame(view, liveThreshold(view, [[67, 11, 10], [31, 17, 10]], 10))) return;
  s.stage = 'outro';
  s.phase = null;
  s.countdown = ROP5_INSIGHT_NATIVE.outroFrames; // [0x324] end -> S6
  fx.push({ type: 'sound', id: S.outro });
}

function stepInsightWrongStage(view, s, fx, S) {
  if (s.phase === 'mot') {
    if (liveHoldFrame(view, liveThreshold(view, [[67, 13, 35], [31, 19, 20]], 35))) return;
    s.phase = 'mot2';
    fx.push({ type: 'sound', id: S.wrong }); // [0x32c] end @0x17e374-9c
    return;
  }
  if (s.phase !== 'mot2') return;
  if (liveHoldFrame(view, liveThreshold(view, [[67, 14, 10], [31, 20, 10]], 10))) return;
  s.stage = 'candle';
  s.phase = null;
  s.candles = ((s.candles - 1) << 16) >> 16; // [0x3bc]-- (u16) @0x17d3f8
  fx.push({ type: 'sound', id: S.candle }); // [0x330] end -> S5
}

function stepInsightOutroStage(view, s, fx) {
  if (s.countdown > 0) {
    s.countdown -= 1;
    return;
  }
  s.stage = 'done';
  s.done = true;
  const script = view.verdict === true ? view.scripts?.[0] : view.scripts?.[1];
  fx.push({ type: 'candle-writeback', candles: s.candles & 0xffff }); // strb [ev+0x185] @0x17d5b2
  fx.push({ type: 'set-dead' }); // SetDead(1) @0x17d5b6
  fx.push(Number.isInteger(script)
    ? { type: 'vm-verb', verb: 'resolveInsight', args: [script] }
    : { type: 'vm-verb', verb: 'resolveInsight' });
}

function stepInsightVerdictStage(view, s, fx, S) {
  if (s.stage === 'verdict' && view.verdict === true) {
    stepInsightCorrectStage(view, s, fx, S);
    return;
  }
  if (s.stage === 'verdict' && view.verdict === false) {
    stepInsightWrongStage(view, s, fx, S);
    return;
  }
  if (s.stage === 'candle') {
    if (liveHoldFrame(view, liveThreshold(view, [[31, 6, 24]], 24))) return;
    if (s.candles > 0) { s.stage = 'select'; s.phase = 'in'; } else { s.stage = 'outro'; s.countdown = ROP5_INSIGHT_NATIVE.outroFrames; fx.push({ type: 'sound', id: S.outro }); }
    return;
  }
  if (s.stage === 'outro') stepInsightOutroStage(view, s, fx);
}

function stepInsightLockNudge(s) {
  if (s.stage === 'outro' || s.lock < 0) return;
  let off = 0;
  if (s.lock === 3) off = 4;
  else if (s.lock === 2) off = 2;
  const px = s.lockDir ? off : -off;
  s.nudge = off && s.lockSide ? Object.freeze({ side: s.lockSide, px }) : null;
  s.lock -= 1;
}

/** [w6a-insight] Env-live stage holds: the intro (S1) plays the SET_67
 *  title rig (band appear 67:7, plate appear 67:19 — the same cycles the
 *  Inquiry/Subs title lanes use) and select-in plays the appear motions
 *  (31:30 chains, 31:90 answer plates, 31:100 buttons, 31:10 candles)
 *  before settling. The tick env carries the mounted assets in the live
 *  trace; offline views (no live cut lane) keep the one-tick transitions,
 *  mirroring the inquiry quest-out gate. */
function insightEnvThreshold(view, env, pairs, fallback) {
  let threshold = fallback;
  for (const [setNo, dataIdx, base] of pairs) {
    const frames = inquiryEnvLiveCutCycle(view, env, setNo, dataIdx, base);
    if (frames > threshold) threshold = frames;
  }
  return threshold;
}

function insightStageHeld(view, env, pairs, fallback) {
  if (!inquiryEnvIsLive(view, env)) return false;
  return liveAnimationFrame(view) < insightEnvThreshold(view, env, pairs, fallback) - 1;
}

const INSIGHT_INTRO_MOTIONS = Object.freeze([[67, 7, 9], [67, 19, 10]]);
const INSIGHT_SELECT_IN_MOTIONS = Object.freeze([
  [31, 30, 9], [31, 90, 9], [31, 100, 10], [31, 10, 9],
]);

function stepInsightMainStage(view, s, fx, S, env) {
  if (s.fresh) {
    s.fresh = false;
    return;
  }
  if (s.stage === 'title' && s.phase === 'out') {
    s.stage = 'intro';
    s.phase = null;
    fx.push({ type: 'sound', id: S.intro });
    return;
  }
  if (s.stage === 'intro') {
    if (insightStageHeld(view, env, INSIGHT_INTRO_MOTIONS, 10)) return;
    s.stage = 'select';
    s.phase = 'in';
    return;
  }
  if ((s.stage === 'select' || s.stage === 'confirm') && s.phase === 'in') {
    if (insightStageHeld(view, env, INSIGHT_SELECT_IN_MOTIONS, 10)) return;
    s.phase = null;
    return;
  }
  stepInsightVerdictStage(view, s, fx, S);
}

function hasInsightTickChanged(view, s, fx, env) {
  if (fx.length > 0) return true;
  // [w6a-insight] Env-live intro/select-in holds still advance the
  // stage anim counters toward their sprite-end transitions.
  if (inquiryEnvIsLive(view, env)
    && (s.stage === 'intro' || ((s.stage === 'select' || s.stage === 'confirm') && s.phase === 'in'))) {
    return true;
  }
  if (s.stage === 'select' || s.stage === 'confirm') return true;
  if (investigationLiveMode(view) && (s.stage === 'verdict' || s.stage === 'candle')) return true;
  if (s.stage !== view.stage || s.phase !== view.phase || s.candles !== view.candles) return true;
  if (s.countdown !== view.countdown || s.lock !== view.lock || s.fresh !== view.fresh) return true;
  const on = view.nudge;
  if ((on === null) !== (s.nudge === null)) return true;
  return on !== null && s.nudge !== null && (on.side !== s.nudge.side || on.px !== s.nudge.px);
}

/**
 * [p5-S05] P5-C04 one frame of the insight sprite/verdict chain. One call =
 * one frame; each sprite end is one tick (motion lengths are form art,
 * withheld, like the subs end-success convention). Chain (SetInsightState
 * @0x17cf90, OnSpriteEnd @0x17e010, DrawCandle @0x17d650, OnProcess @0x17d8d4):
 *   correct: S4 (mot) -> sound 95 + wait-tap (AllTouch @0x17c9ca) -> exit-mot
 *            -> S6 (countdown 11, sound 97) -> S7 ExitInsight(success).
 *   wrong:   S4 (mot) -> 96 -> mot2 -> 93 + candles-- -> S2 retry (candles > 0)
 *            or S6 (candles == 0) -> S7 ExitInsight(failure).
 */
export function rop5InsightTick(view, env = {}) {
  const held = stepInsightInfoHold(view);
  if (held) return held;
  const S = ROP5_INSIGHT_NATIVE.sounds;
  const s = {
    stage: view.stage,
    phase: view.phase,
    candles: view.candles,
    countdown: view.countdown,
    done: view.done,
    fresh: view.fresh,
    lock: view.lock,
    lockSide: view.lockSide,
    lockDir: view.lockDir,
    nudge: view.nudge ?? null,
  };
  const fx = [];
  stepInsightLockNudge(s);
  stepInsightMainStage(view, s, fx, S, env);
  if (!hasInsightTickChanged(view, s, fx, env)) {
    return view.fx.length ? Object.freeze({ ...view, fx: Object.freeze([]) }) : view;
  }
  return withInsightDerived({
    ...view, ...s, ...stepInsightAnimFrames(view, s), fx: Object.freeze(fx),
  });
}

/* ---------------- 4. shared mouse-wheel step helper ---------------------- */

function investigationWheelDelta(raw) {
  if (raw && typeof raw === 'object') {
    const value = Number(raw.deltaY ?? raw.wheelDeltaY ?? raw.wheelDelta ?? raw.delta ?? 0);
    if (!Number.isFinite(value) || value === 0) return 0;
    const mode = Number(raw.deltaMode ?? 0);
    if (mode === 1) return value * 100; // DOM_DELTA_LINE
    if (mode === 2) return value * 400; // DOM_DELTA_PAGE
    return value;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function investigationWheelStep(deltaY) {
  const delta = investigationWheelDelta(deltaY);
  if (delta === 0) return 0;
  const count = Math.max(1, Math.round(Math.abs(delta) / 100));
  return delta > 0 ? count : -count;
}

function investigationViewKind(view) {
  if (!view || typeof view !== 'object') return null;
  if (Array.isArray(view.clueTexts) || Array.isArray(view.clueAns) || Number.isInteger(view.verdictTimer)) return 'subs';
  if (Number.isInteger(view.selected) && (Number.isInteger(view.shown) || Number.isInteger(view.max))) return 'subs';
  if (Array.isArray(view.left) && Array.isArray(view.right)) return 'insight';
  if (Number.isInteger(view.leftCursor) || Number.isInteger(view.rightCursor)) return 'insight';
  if (Array.isArray(view.answers) || Array.isArray(view.gauges) || ('cursor' in view && 'count' in view)) return 'inquiry';
  return null;
}

function wheelInquiryStep(view, step) {
  if (view.stage !== undefined && view.stage !== 'answer') return { view, fx: [] };
  const count = Number.isInteger(view.count) ? view.count : (Array.isArray(view.answers) ? view.answers.length : 0);
  if (count <= 0) return { view, fx: [] };
  const cur = clampInt(view.cursor, 0, count - 1, 0);
  const next = Math.max(0, Math.min(count - 1, cur + step));
  if (next === view.cursor) return { view, fx: [] };
  return {
    view: Object.freeze({ ...view, cursor: next }),
    fx: [{ type: 'note', kind: 'inq-wheel', cursor: next }],
  };
}

function wheelSubsStep(view, step) {
  if (view.stage !== undefined && view.stage !== 'answer') return { view, fx: [] };
  const limit = Number.isInteger(view.shown) ? clampInt(view.shown, 0, 5, 0)
    : (Number.isInteger(view.max) ? clampInt(view.max + 1, 0, 5, 0) : 5);
  const shown = limit;
  if (shown <= 0) return { view, fx: [] };
  const max = shown - 1;
  const cur = Number.isInteger(view.selected) && view.selected >= 0 ? Math.min(view.selected, max) : -1;
  let next;
  if (cur < 0) next = step > 0 ? 0 : max;
  else next = Math.max(0, Math.min(max, cur + step));
  if (next === view.selected) return { view, fx: [] };
  return {
    view: withSubsDerived({ ...view, selected: next, fx: Object.freeze([]) }),
    fx: [{ type: 'note', kind: 'subs-wheel', selected: next }],
  };
}

function stepInsightSide(view, side, step) {
  const items = side === 'L' ? view.left : view.right;
  const countKey = side === 'L' ? 'leftCount' : 'rightCount';
  const key = side === 'L' ? 'leftCursor' : 'rightCursor';
  const n = Array.isArray(items) ? items.length : (Number.isInteger(view[countKey]) ? view[countKey] : 0);
  if (n <= 0) return view;
  const cur = clampInt(view[key], 0, n - 1, 0);
  const nextCursor = ((cur + step) % n + n) % n;
  if (nextCursor === view[key]) return view;
  const next = { ...view };
  next[key] = nextCursor;
  next.lock = ROP5_INSIGHT_NATIVE.lockFrames;
  next.lockSide = side;
  next.lockDir = step < 0 ? 1 : 0;
  return next;
}

function insightSideValueOf(raw) {
  if (raw === 'L' || raw === 'left' || raw === 1) return 'L';
  if (raw === 'R' || raw === 'right' || raw === 0) return 'R';
  return null;
}

function insightSideRawOf(carrier, view) {
  const fromCarrier = carrier?.side ?? carrier?.activeSide ?? carrier?.wheelSide ?? carrier?.column;
  if (fromCarrier !== undefined && fromCarrier !== null) return fromCarrier;
  return view?.wheelSide ?? view?.activeSide;
}

function insightPointerXOf(carrier) {
  return Number(carrier?.x ?? carrier?.pointerX ?? carrier?.pointer?.x);
}

function insightSurfaceWidthOf(carrier) {
  return Number(carrier?.surfW ?? carrier?.width ?? carrier?.surface?.width ?? 960);
}

function requestedInsightSide(carrier, view) {
  const fromRaw = insightSideValueOf(insightSideRawOf(carrier, view));
  if (fromRaw) return fromRaw;
  const x = insightPointerXOf(carrier);
  if (!Number.isFinite(x)) return null;
  const w = insightSurfaceWidthOf(carrier);
  return x < w / 2 ? 'L' : 'R';
}

function wheelInsightStep(view, step, side) {
  const sides = side ? [side] : ['L', 'R'];
  let next = view;
  for (const s of sides) next = stepInsightSide(next, s, step);
  if (next === view) return { view, fx: [] };
  const clean = withInsightDerived({ ...next, fx: Object.freeze([]) });
  return {
    view: clean,
    fx: [{
      type: 'note',
      kind: 'insight-wheel',
      side: side ?? 'both',
      leftCursor: clean.leftCursor,
      rightCursor: clean.rightCursor,
    }],
  };
}

function mutateInquiryWheelState(state, step) {
  const max = Number.isInteger(state.count) ? Math.max(0, state.count - 1) : 0;
  const cur = Number.isInteger(state.cursor) ? state.cursor : 0;
  const next = Math.max(0, Math.min(max, cur + step));
  if (next === state.cursor) return false;
  state.cursor = next;
  return true;
}

function mutateSubsWheelState(state, step) {
  let max = 4;
  if (Number.isInteger(state.shown)) max = Math.max(0, Math.min(5, state.shown) - 1);
  else if (Number.isInteger(state.max)) max = Math.max(0, Math.min(4, state.max));
  const cur = Number.isInteger(state.selected) ? state.selected : -1;
  let next;
  if (cur < 0) next = step > 0 ? 0 : max;
  else next = Math.max(0, Math.min(max, cur + step));
  if (next === state.selected) return false;
  state.selected = next;
  return true;
}

function mutateInsightWheelState(state, step) {
  let changed = false;
  for (const side of ['L', 'R']) {
    const key = side === 'L' ? 'leftCursor' : 'rightCursor';
    const list = side === 'L' ? state.left : state.right;
    const countKey = side === 'L' ? 'leftCount' : 'rightCount';
    let n = Array.isArray(list) ? list.length : 0;
    if (n <= 0 && Number.isInteger(state[countKey])) n = state[countKey];
    if (n <= 0 || !Number.isInteger(state[key])) continue;
    const nextCursor = ((state[key] + step) % n + n) % n;
    if (nextCursor !== state[key]) { state[key] = nextCursor; changed = true; }
  }
  return changed;
}

function mutateInvestigationState(state, kind, step) {
  if (kind === 'inquiry') return mutateInquiryWheelState(state, step);
  if (kind === 'subs') return mutateSubsWheelState(state, step);
  return mutateInsightWheelState(state, step);
}

/**
 * Mouse-wheel stepping for the three investigation models: Inquiry advances
 * the answer cursor (clamped, answer state), Subs steps the selected clue
 * (clamped within the revealed range), and Insight scrolls keyword choices
 * with PressUpDown's wrap. Accepts a view directly (returns a rebuilt frozen
 * view result with the step metadata), a wrapper `{view|vmView}` (updated in
 * place / rebuilt when frozen), or a mutable minimal selection state.
 */
export function rop5InvestigationWheel(state, deltaY) {
  if (!state || typeof state !== 'object') return state;
  const step = investigationWheelStep(deltaY);
  if (step === 0) return state;
  const wrappedKey = state.view && typeof state.view === 'object' ? 'view'
    : (state.vmView && typeof state.vmView === 'object' ? 'vmView' : null);
  const target = wrappedKey ? state[wrappedKey] : state;
  const kind = investigationViewKind(target) ?? investigationViewKind(state);
  if (!kind) return state;
  if (!wrappedKey && typeof target.stage !== 'string' && !Object.isFrozen(target)) {
    return mutateInvestigationState(target, kind, step);
  }
  let result;
  if (kind === 'inquiry') result = wheelInquiryStep(target, step);
  else if (kind === 'subs') result = wheelSubsStep(target, step);
  else result = wheelInsightStep(target, step, requestedInsightSide(state, target));
  if (result.view === target) return state;
  if (wrappedKey) {
    if (!Object.isFrozen(state)) {
      state[wrappedKey] = result.view;
      return true;
    }
    return Object.freeze({
      ...state, [wrappedKey]: result.view, fx: Object.freeze(result.fx), handled: true,
    });
  }
  return Object.freeze({
    ...result.view,
    view: result.view,
    model: result.view,
    action: 'select',
    handled: true,
    fx: Object.freeze(result.fx),
  });
}
