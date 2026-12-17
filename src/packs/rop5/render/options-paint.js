/** RoP5 native Options (Form 14, `1_13.bin`) art painter.
 *
 * Native `cGameInOptionMenu` has exactly two mode banks: mode 0
 * (`GamePlayBtnA`) shows the Vibration/Push rows, the ID/version line,
 * and the Kakao account buttons; mode 1 (`SoundBtnA`) shows only the
 * BGM/effect/voice rows. `rop5OptionsActiveRegs` names the exact
 * registered sprite leaves each mode paints, including the pressed
 * `SET_28`/`SET_263` variants while a control is held. `paintRoP5Options`
 * paints the frame's form-tree sprite ops filtered to the active mode,
 * supplements missing native sprites at their anchored coordinates, then
 * draws the row/value text through the native typography foundation
 * (Slot 0 `RoP5Yba` for rows, Slot 1 `20px` for ID/version).
 *
 * @module render/rop5/options-paint
 */
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { paintRoP5Scene } from './scene.js';
import {
  ROP5_FONT_SLOTS,
  measureRop5Text,
  paintRop5TextBlock,
} from './typography.js';

function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

/** Native Form 14 (`1_13.bin`) rest + pressed art for mode 0 and mode 1. */
export const ROP5_FORM14_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'GamePlayBtnA', 'GamePlayBtnB', 'SoundBtnA', 'SoundBtnB', 'CancelBtn', 'DefaultBtn',
    'IDVersionText', 'GamePlay_TextLine1', 'GamePlay_TextLine2',
    'GamePlay_Line1_Text', 'GamePlay_Line2_Text',
    'Sound_TextLine1', 'Sound_TextLine2', 'Sound_TextLine3',
    'Sound_Line1_Text', 'Sound_Line2_Text', 'Sound_Line3_Text',
    'Touch_LogoutBtn', 'Touch_WithdrawalBtn', 'Touch_CustomerCenterBtn',
  ]),
  sprites: Object.freeze([
    spriteEntry(21, 23, 'form-background'),
    spriteEntry(17, 23, 'form-banner'),
    spriteEntry(17, 15, 'form-rail'),
    spriteEntry(21, 0, 'form-banner'),
    spriteEntry(21, 3, 'form-banner'),
    spriteEntry(28, 23, 'form-rail'),
    spriteEntry(28, 26, 'form-rail'),
    spriteEntry(263, 0, 'form-cancel', 'CancelBtn'),
    spriteEntry(263, 1, 'form-cancel', 'CancelBtn'),
    spriteEntry(28, 19, 'form-card', 'DefaultBtn'),
    spriteEntry(28, 20, 'form-card', 'DefaultBtn'),
    spriteEntry(28, 29, 'form-card', 'GamePlayBtnA'),
    spriteEntry(28, 33, 'form-card', 'GamePlayBtnA'),
    spriteEntry(28, 36, 'form-card', 'SoundBtnA'),
    spriteEntry(28, 40, 'form-card', 'SoundBtnA'),
    spriteEntry(28, 0, 'form-card'),
    spriteEntry(28, 1, 'form-card'),
    spriteEntry(28, 4, 'form-card'),
    spriteEntry(28, 5, 'form-card'),
    spriteEntry(28, 8, 'form-card'),
    spriteEntry(28, 9, 'form-card'),
    spriteEntry(28, 46, 'form-panel'),
    spriteEntry(28, 43, 'form-panel'),
    spriteEntry(28, 49, 'form-card', 'Touch_LogoutBtn'),
    spriteEntry(28, 51, 'form-card', 'Touch_LogoutBtn'),
    spriteEntry(28, 53, 'form-card', 'Touch_WithdrawalBtn'),
    spriteEntry(28, 55, 'form-card', 'Touch_WithdrawalBtn'),
    spriteEntry(28, 57, 'form-card', 'Touch_CustomerCenterBtn'),
    spriteEntry(28, 59, 'form-card', 'Touch_CustomerCenterBtn'),
  ]),
  hideSets: Object.freeze([]),
});

/** Sprite sets static preloading must warm for the Options page. */
export const ROP5_OPTIONS_REQUIRED_SETS = Object.freeze([21, 17, 28, 263]);

/** Always-visible chrome sprite regs (`1_13.bin` reg tree, 960x640 dump). */
const CHROME_REGS = Object.freeze([4, 7, 109, 112, 115, 118, 121, 125]);

/** Mode 0 (gameplay) sprite regs: rows, account buttons, ID/version panel. */
const GAMEPLAY_ROW_REGS = Object.freeze([
  13, 17, 21, 27, 31, 35, 41, 44, 48, 49, 53, 57, 58, 59,
]);

/** Mode 1 (sound) sprite regs: three level rows + side panel only. */
const SOUND_ROW_REGS = Object.freeze([64, 68, 72, 78, 82, 86, 92, 96, 100, 106]);

function optionPressPair(panel, rest, pressed) {
  return Object.freeze({ panel, rest, pressed });
}

/** Row arrows (pressed state = adjacent tree state; plate swaps to active 28:9). */
const ARROW_ROWS = Object.freeze([
  Object.freeze({ left: 'GamePlay_Line1_LBtn', right: 'GamePlay_Line1_RBtn', leftRest: 13, rightRest: 21, plateRest: 17 }),
  Object.freeze({ left: 'GamePlay_Line2_LBtn', right: 'GamePlay_Line2_RBtn', leftRest: 27, rightRest: 35, plateRest: 31 }),
  Object.freeze({ left: 'Sound_Line1_LBtn', right: 'Sound_Line1_RBtn', leftRest: 64, rightRest: 72, plateRest: 68 }),
  Object.freeze({ left: 'Sound_Line2_LBtn', right: 'Sound_Line2_RBtn', leftRest: 78, rightRest: 86, plateRest: 82 }),
  Object.freeze({ left: 'Sound_Line3_LBtn', right: 'Sound_Line3_RBtn', leftRest: 92, rightRest: 100, plateRest: 96 }),
]);

function buildPressPairs() {
  const pairs = [
    optionPressPair('CancelBtn', 121, 122),
    optionPressPair('DefaultBtn', 125, 126),
    optionPressPair('GamePlayBtnA', 129, 130),
    optionPressPair('GamePlayBtnB', 129, 130),
    optionPressPair('GamePlayBtnA', 133, 134),
    optionPressPair('GamePlayBtnB', 133, 134),
    optionPressPair('SoundBtnA', 136, 137),
    optionPressPair('SoundBtnB', 136, 137),
    optionPressPair('SoundBtnA', 140, 141),
    optionPressPair('SoundBtnB', 140, 141),
    optionPressPair('Touch_LogoutBtn', 44, 46),
    optionPressPair('Touch_WithdrawalBtn', 49, 51),
    optionPressPair('Touch_CustomerCenterBtn', 53, 55),
  ];
  for (const row of ARROW_ROWS) {
    pairs.push(optionPressPair(row.left, row.leftRest, row.leftRest + 1));
    pairs.push(optionPressPair(row.right, row.rightRest, row.rightRest + 1));
    pairs.push(optionPressPair(row.left, row.plateRest, row.plateRest + 1));
    pairs.push(optionPressPair(row.right, row.plateRest, row.plateRest + 1));
  }
  return Object.freeze(pairs);
}

const PRESS_PAIRS = buildPressPairs();

function normalizeOptionsTab(tab) {
  if (typeof tab !== 'string' || !tab.trim()) return null;
  return tab.trim().toLowerCase() === 'sound' ? 'sound' : 'gameplay';
}

function pressedPanelList(value) {
  if (typeof value === 'string' && value) return [value];
  if (Array.isArray(value)) return value.filter((entry) => typeof entry === 'string' && entry);
  if (value && typeof value === 'object' && typeof value.panel === 'string') return [value.panel];
  return [];
}

function applyPressedSwaps(regs, pressedPanel) {
  for (const panel of pressedPanelList(pressedPanel)) {
    for (const pair of PRESS_PAIRS) {
      if (pair.panel === panel && regs.has(pair.rest)) {
        regs.delete(pair.rest);
        regs.add(pair.pressed);
      }
    }
  }
}

/**
 * Exact active `1_13.bin` reg indices for one Options mode.
 * Chrome: `4, 7, 109, 112, 115, 118, 121, 125`. Mode 0 (any non-`sound`
 * tab) shows the gameplay rows + account buttons + `IDVersionText` and the
 * regs 133/136 tab pair; mode 1 (`sound`) shows only the sound rows and
 * regs 129/140. While a control is held, its rest reg swaps to the pressed
 * reg (263:1 / 28:20 / 28:1 / 28:5 / active plate 28:9 / tab transitions).
 * @param {string} [tab]
 * @param {string | string[] | null} [pressedPanel]
 * @returns {Set<number>}
 */
export function rop5OptionsActiveRegs(tab = 'gameplay', pressedPanel = null) {
  const sound = normalizeOptionsTab(tab) === 'sound';
  const regs = new Set([
    ...CHROME_REGS,
    ...(sound ? SOUND_ROW_REGS : GAMEPLAY_ROW_REGS),
    ...(sound ? [129, 140] : [133, 136]),
  ]);
  applyPressedSwaps(regs, pressedPanel);
  return regs;
}

function regEntry(reg, set, data, x, y, extra = {}) {
  return Object.freeze({
    reg, set, data, restData: extra.restData ?? data, x, y,
    panel: extra.panel ?? null, role: extra.role ?? 'form-card',
  });
}

/** Unregistered background leaves (regs 1/2 containers hold them in `1_13.bin`). */
const PSEUDO_ENTRIES = Object.freeze([
  regEntry(-2, 21, 23, -159, -79, { role: 'form-background' }),
]);

/** Reg -> sprite/anchor table from the `1_13.bin` dump at 960x640 (rest + pressed). */
const REG_SPRITES = Object.freeze([
  regEntry(4, 17, 23, -159, -79, { role: 'form-banner' }),
  regEntry(7, 17, 15, -60, 0, { role: 'form-rail' }),
  regEntry(109, 21, 3, 349, 548, { role: 'form-banner' }),
  regEntry(112, 21, 0, 0, 0, { role: 'form-banner' }),
  regEntry(115, 28, 23, 0, 0, { role: 'form-rail' }),
  regEntry(118, 28, 26, 0, 0, { role: 'form-rail' }),
  regEntry(121, 263, 0, 851, 0, { panel: 'CancelBtn', role: 'form-cancel' }),
  regEntry(122, 263, 1, 851, 0, { panel: 'CancelBtn', role: 'form-cancel', restData: 0 }),
  regEntry(125, 28, 19, 784, 571, { panel: 'DefaultBtn' }),
  regEntry(126, 28, 20, 784, 571, { panel: 'DefaultBtn', restData: 19 }),
  regEntry(129, 28, 29, 0, 430, { panel: 'GamePlayBtnA' }),
  regEntry(130, 28, 30, 0, 430, { panel: 'GamePlayBtnA', restData: 29 }),
  regEntry(133, 28, 33, 0, 430, { panel: 'GamePlayBtnA' }),
  regEntry(134, 28, 34, 0, 430, { panel: 'GamePlayBtnA', restData: 33 }),
  regEntry(136, 28, 36, 0, 525, { panel: 'SoundBtnA' }),
  regEntry(137, 28, 37, 0, 525, { panel: 'SoundBtnA', restData: 36 }),
  regEntry(140, 28, 40, 0, 525, { panel: 'SoundBtnA' }),
  regEntry(141, 28, 41, 0, 525, { panel: 'SoundBtnA', restData: 40 }),
  regEntry(13, 28, 0, 448, 198, { panel: 'GamePlay_Line1_LBtn' }),
  regEntry(14, 28, 1, 448, 198, { panel: 'GamePlay_Line1_LBtn', restData: 0 }),
  regEntry(17, 28, 8, 507, 189),
  regEntry(18, 28, 9, 507, 189, { restData: 8 }),
  regEntry(21, 28, 4, 797, 198, { panel: 'GamePlay_Line1_RBtn' }),
  regEntry(22, 28, 5, 797, 198, { panel: 'GamePlay_Line1_RBtn', restData: 4 }),
  regEntry(27, 28, 0, 448, 259, { panel: 'GamePlay_Line2_LBtn' }),
  regEntry(28, 28, 1, 448, 259, { panel: 'GamePlay_Line2_LBtn', restData: 0 }),
  regEntry(31, 28, 8, 507, 250),
  regEntry(32, 28, 9, 507, 250, { restData: 8 }),
  regEntry(35, 28, 4, 797, 259, { panel: 'GamePlay_Line2_RBtn' }),
  regEntry(36, 28, 5, 797, 259, { panel: 'GamePlay_Line2_RBtn', restData: 4 }),
  regEntry(41, 28, 46, 421, 182, { role: 'form-panel' }),
  regEntry(44, 28, 49, 390, 337, { panel: 'Touch_LogoutBtn' }),
  regEntry(46, 28, 51, 390, 337, { panel: 'Touch_LogoutBtn', restData: 49 }),
  regEntry(49, 28, 53, 585, 463, { panel: 'Touch_WithdrawalBtn' }),
  regEntry(51, 28, 55, 585, 463, { panel: 'Touch_WithdrawalBtn', restData: 53 }),
  regEntry(53, 28, 57, 390, 463, { panel: 'Touch_CustomerCenterBtn' }),
  regEntry(55, 28, 59, 390, 463, { panel: 'Touch_CustomerCenterBtn', restData: 57 }),
  regEntry(64, 28, 0, 448, 233, { panel: 'Sound_Line1_LBtn' }),
  regEntry(65, 28, 1, 448, 233, { panel: 'Sound_Line1_LBtn', restData: 0 }),
  regEntry(68, 28, 8, 507, 224),
  regEntry(69, 28, 9, 507, 224, { restData: 8 }),
  regEntry(72, 28, 4, 797, 233, { panel: 'Sound_Line1_RBtn' }),
  regEntry(73, 28, 5, 797, 233, { panel: 'Sound_Line1_RBtn', restData: 4 }),
  regEntry(78, 28, 0, 448, 294, { panel: 'Sound_Line2_LBtn' }),
  regEntry(79, 28, 1, 448, 294, { panel: 'Sound_Line2_LBtn', restData: 0 }),
  regEntry(82, 28, 8, 507, 285),
  regEntry(83, 28, 9, 507, 285, { restData: 8 }),
  regEntry(86, 28, 4, 797, 294, { panel: 'Sound_Line2_RBtn' }),
  regEntry(87, 28, 5, 797, 294, { panel: 'Sound_Line2_RBtn', restData: 4 }),
  regEntry(92, 28, 0, 448, 355, { panel: 'Sound_Line3_LBtn' }),
  regEntry(93, 28, 1, 448, 355, { panel: 'Sound_Line3_LBtn', restData: 0 }),
  regEntry(96, 28, 8, 507, 346),
  regEntry(97, 28, 9, 507, 346, { restData: 8 }),
  regEntry(100, 28, 4, 797, 355, { panel: 'Sound_Line3_RBtn' }),
  regEntry(101, 28, 5, 797, 355, { panel: 'Sound_Line3_RBtn', restData: 4 }),
  regEntry(106, 28, 43, 421, 210, { role: 'form-panel' }),
]);

const REG_BY_NUMBER = new Map(REG_SPRITES.map((entry) => [entry.reg, entry]));

/** Fallback row copy when the frame carries no usable `optionRows`. */
const FALLBACK_DEFS = Object.freeze({
  gameplay: Object.freeze([
    Object.freeze({ title: '진동', setting: 'vib', barY: 189 }),
    Object.freeze({ title: '게임 알림', setting: 'push', barY: 250 }),
  ]),
  sound: Object.freeze([
    Object.freeze({ title: '배경음', setting: 'bg', barY: 224 }),
    Object.freeze({ title: '효과음', setting: 'eff', barY: 285 }),
    Object.freeze({ title: '음성', setting: 'voice', barY: 346 }),
  ]),
});

const TITLE_BY_SETTING = Object.freeze({
  vib: '진동', push: '게임 알림', bg: '배경음', eff: '효과음', voice: '음성',
});

const LEVEL_SETTINGS = new Set(['bg', 'eff', 'voice']);
const DEFAULT_VOL = Object.freeze({ bg: 40, eff: 60, voice: 100 });
const PANEL_SETTING_PREFIXES = Object.freeze([
  Object.freeze(['GamePlay_Line1', 'vib']),
  Object.freeze(['GamePlay_Line2', 'push']),
  Object.freeze(['Sound_Line1', 'bg']),
  Object.freeze(['Sound_Line2', 'eff']),
  Object.freeze(['Sound_Line3', 'voice']),
]);

const OPTION_FILL = '#f6ffc1';
const OPTION_OUTLINE = '#616509';
const ID_VERSION_FILL = '#a8a333';
const ID_VERSION_OUTLINE = '#2e2c01';

const ROW_PANELS = Object.freeze({
  gameplay: Object.freeze([
    Object.freeze({
      title: Object.freeze({ name: 'GamePlay_TextLine1', x: 200, y: 189, w: 224, h: 76 }),
      value: Object.freeze({ name: 'GamePlay_Line1_Text', x: 527, y: 209, w: 250, h: 36 }),
    }),
    Object.freeze({
      title: Object.freeze({ name: 'GamePlay_TextLine2', x: 200, y: 250, w: 224, h: 76 }),
      value: Object.freeze({ name: 'GamePlay_Line2_Text', x: 527, y: 270, w: 250, h: 36 }),
    }),
  ]),
  sound: Object.freeze([
    Object.freeze({
      title: Object.freeze({ name: 'Sound_TextLine1', x: 200, y: 224, w: 224, h: 76 }),
      value: Object.freeze({ name: 'Sound_Line1_Text', x: 527, y: 244, w: 250, h: 36 }),
    }),
    Object.freeze({
      title: Object.freeze({ name: 'Sound_TextLine2', x: 200, y: 285, w: 224, h: 76 }),
      value: Object.freeze({ name: 'Sound_Line2_Text', x: 527, y: 305, w: 250, h: 36 }),
    }),
    Object.freeze({
      title: Object.freeze({ name: 'Sound_TextLine3', x: 200, y: 346, w: 224, h: 76 }),
      value: Object.freeze({ name: 'Sound_Line3_Text', x: 527, y: 366, w: 250, h: 36 }),
    }),
  ]),
});

const ID_VERSION_DESIGN = Object.freeze({ name: 'IDVersionText', x: 266, y: 407, w: 589, h: 54 });
const TAB_DESIGN_RECTS = Object.freeze({
  gameplay: Object.freeze({ x: 0, y: 430, w: 185, h: 110 }),
  sound: Object.freeze({ x: 0, y: 525, w: 185, h: 110 }),
});
const DEFAULT_DESIGN_RECT = Object.freeze({ x: 784, y: 571, w: 213, h: 75 });

function positiveSize(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Live-surface size + design scale factors for one paint call. */
function viewSize(frame, plan) {
  const viewW = positiveSize(plan?.viewW ?? plan?.width ?? plan?.surface?.width ?? frame?.viewW, 960);
  const viewH = positiveSize(plan?.viewH ?? plan?.height ?? plan?.surface?.height ?? frame?.viewH, 640);
  return { viewW, viewH, sx: viewW / 960, sy: viewH / 640, scale: Math.min(viewW / 960, viewH / 640) };
}

function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![value.x, value.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x: value.x, y: value.y, w, h };
}

function scaledRect(design, view) {
  return {
    x: Math.round(design.x * view.sx),
    y: Math.round(design.y * view.sy),
    w: Math.max(1, Math.round(design.w * view.sx)),
    h: Math.max(1, Math.round(design.h * view.sy)),
  };
}

function panelRectFromFrame(frame, name) {
  const rects = frame?.panelRects;
  if (Array.isArray(rects)) {
    const hit = rects.find((entry) => entry?.panel === name || entry?.name === name);
    return rectLike(hit?.rect) ?? rectLike(hit);
  }
  if (!rects || typeof rects !== 'object') return null;
  const alias = `${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  const hit = rects[name] ?? rects[alias] ?? null;
  return rectLike(hit?.rect) ?? rectLike(hit);
}

function panelRectFor(frame, design, view) {
  const provided = panelRectFromFrame(frame, design.name);
  return provided ?? scaledRect(design, view);
}

function rowTabOf(rows) {
  for (const row of rows) {
    const tab = normalizeOptionsTab(row?.tab);
    if (tab) return tab;
  }
  return null;
}

function activeOptionTab(frame) {
  const button = (frame?.buttons ?? []).find((entry) => entry?.role === 'option-tab' && entry?.active);
  const tab = normalizeOptionsTab(button?.tab);
  if (tab) return tab;
  const panel = typeof button?.panel === 'string' ? button.panel : '';
  if (panel.includes('Sound')) return 'sound';
  if (panel.includes('GamePlay')) return 'gameplay';
  return null;
}

function modeToTab(mode) {
  if (mode === 1 || mode === '1' || mode === 'sound') return 'sound';
  if (mode === 0 || mode === '0' || mode === 'gameplay') return 'gameplay';
  return null;
}

/** Active tab: explicit row/tab/mode first, else first option row's setting. */
function resolveOptionsTab(frame) {
  const rows = Array.isArray(frame?.optionRows) ? frame.optionRows : [];
  const state = optionStateOf(frame);
  const resolved = rowTabOf(rows)
    ?? activeOptionTab(frame)
    ?? normalizeOptionsTab(frame?.tab)
    ?? normalizeOptionsTab(state?.tab)
    ?? modeToTab(state?.mode ?? frame?.mode);
  if (resolved) return resolved;
  const setting = settingOf(rows[0] ?? null);
  return LEVEL_SETTINGS.has(setting) ? 'sound' : 'gameplay';
}

function desiredEntries(tab, pressedPanel) {
  const regs = rop5OptionsActiveRegs(tab, pressedPanel);
  return [...PSEUDO_ENTRIES, ...[...regs].map((reg) => REG_BY_NUMBER.get(reg)).filter(Boolean)];
}

function supplementOp(entry, view, painted = null) {
  const sprite = painted && typeof painted === 'object'
    ? { setNo: entry.set, dataIdx: painted.dataIdx ?? entry.data, cutIdx: painted.cutIdx ?? 0 }
    : { setNo: entry.set, dataIdx: entry.data, cutIdx: 0 };
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: entry.role,
    x: Math.round(entry.x * view.sx),
    y: Math.round(entry.y * view.sy),
    sprite,
  };
  if (entry.panel) op.panel = entry.panel;
  return op;
}

function entryMatchesOp(entry, op) {
  const sprite = op?.sprite;
  if (sprite?.setNo !== entry.set) return false;
  if (sprite.dataIdx === entry.data || sprite.dataIdx === entry.restData) return true;
  // An appear-leg op (already tick-transformed, e.g. 28:36 -> 28:37)
  // still belongs to its rest entry; matching it here (then rewriting
  // back to rest and re-transforming in `buildPaintOps`) keeps it from
  // also leaking through as a duplicate tab-transition op.
  const leg = FORM_APPEAR_LEGS[`${entry.set}:${entry.data}`];
  return leg ? sprite.dataIdx === leg.appear : false;
}

/** Rewrite a matched rest op to the entry data; a data change resets
 *  the cut, since the rest cut does not describe the new animation. */
function rewriteOp(op, entry) {
  if (op.sprite.dataIdx === entry.data) return op;
  return { ...op, cutIdx: 0, sprite: { ...op.sprite, dataIdx: entry.data, cutIdx: 0 } };
}

function findMatchingEntry(entries, used, op, view, exactCoord) {
  return entries.findIndex((entry, index) => {
    if (used.has(index) || !entryMatchesOp(entry, op)) return false;
    if (!exactCoord) return true;
    return Math.round(op.x) === Math.round(entry.x * view.sx)
      && Math.round(op.y) === Math.round(entry.y * view.sy);
  });
}

function uniqueSpriteMatch(entries, op) {
  let count = 0;
  for (const entry of entries) {
    if (entryMatchesOp(entry, op)) count += 1;
    if (count > 1) return false;
  }
  return count === 1;
}

/** Greedily match frame ops to desired entries: coord-exact first, then unique set:data. */
function matchDesiredOps(ops, entries, view) {
  const usedEntries = new Set();
  const usedOps = new Set();
  const kept = [];
  const matched = [];
  for (const exactCoord of [true, false]) {
    ops.forEach((op, opIndex) => {
      if (usedOps.has(opIndex)) return;
      if (!exactCoord && !uniqueSpriteMatch(entries, op)) return;
      const entryIndex = findMatchingEntry(entries, usedEntries, op, view, exactCoord);
      if (entryIndex < 0) return;
      usedOps.add(opIndex);
      usedEntries.add(entryIndex);
      const rewritten = rewriteOp(op, entries[entryIndex]);
      kept.push(rewritten);
      matched.push({ entry: entries[entryIndex], op: rewritten });
    });
  }
  return { kept, usedEntries, usedOps, matched };
}

/** Animated tab-switch sprites `28:30..42` (rest layout tabs are 29/33/36/40). */
const TAB_TRANSITION_DATAS = new Set([30, 31, 32, 34, 35, 37, 38, 39, 41, 42]);

function isTabTransitionOp(op) {
  const sprite = op?.sprite;
  return sprite?.setNo === 28 && TAB_TRANSITION_DATAS.has(sprite.dataIdx);
}

/** Only explicitly live animation transitions may pass unmatched; static rest hydration never does. */
function isLiveTabTransitionOp(op) {
  if (!isTabTransitionOp(op)) return false;
  if (op.role === 'tab-transition') return true;
  return (op.sprite?.cutIdx ?? 0) > 0 || (op?.cutIdx ?? 0) > 0;
}

function validCutIdx(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

/**
 * Caller-carried cut: a positive `sprite.cutIdx` wins, else the flat
 * `op.cutIdx` alias (stepped ops often carry `sprite.cutIdx: 0` beside
 * it), else the sprite field. `null` means the caller carried no cut.
 */
function resolvedCutIdx(op) {
  const spriteCut = validCutIdx(op?.sprite?.cutIdx);
  if (spriteCut !== null && spriteCut > 0) return spriteCut;
  const flatCut = validCutIdx(op?.cutIdx);
  return flatCut !== null ? flatCut : spriteCut;
}

/** Caller animation tick (`frame.tick`, else anim/frame tick aliases). */
function frameTickOf(frame) {
  for (const value of [frame?.tick, frame?.animTick, frame?.frameTick]) {
    if (Number.isFinite(value) && value >= 0) return Math.trunc(value);
  }
  return 0;
}

function cutCountOf(data) {
  return Number.isInteger(data?.cutCount) && data.cutCount > 0
    ? Math.min(data.cutCount, data.cuts.length)
    : data.cuts.length;
}

/** Steps into the current cycle for a fresh anim stepped `tick` times. */
function cycleStepsOf(data, tick) {
  const count = cutCountOf(data);
  let cycle = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = data.cuts[index]?.duration;
    cycle += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return cycle > 0 ? tick % cycle : tick;
}

/** Mounted sprite data for one `(setNo, dataIdx)`, or null when unmounted. */
function spriteDataOf(assets, setNo, dataIdx) {
  if (typeof assets?.spriteSet !== 'function') return null;
  try {
    const parsed = assets.spriteSet(setNo);
    return parsed?.spriteDatas?.[dataIdx] ?? parsed?.datas?.[dataIdx] ?? null;
  } catch {
    /* expected: an unmounted set keeps the rest cut */
    return null;
  }
}

/**
 * Cut a fresh `NextCut` anim reaches after stepping `tick` times, from
 * the mounted sprite data. A zero tick (or unmounted set) keeps cut 0.
 */
function steppedCutIdx(assets, setNo, dataIdx, tick) {
  if (!(tick > 0)) return 0;
  const data = spriteDataOf(assets, setNo, dataIdx);
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0) return 0;
  const synth = { cuts: data.cuts, cutCount: cutCountOf(data) };
  let state = freshRoP5Anim(dataIdx);
  const steps = cycleStepsOf(data, tick);
  for (let index = 0; index < steps; index += 1) {
    state = describeRoP5NextCut(synth, state).state;
  }
  return validCutIdx(state.cutIdx) ?? 0;
}

/** Native appear-first legs: rest data -> appear data + post-appear delay. */
const FORM_APPEAR_LEGS = Object.freeze({
  '17:23': Object.freeze({ appear: 24, delay: 0 }),
  '21:3': Object.freeze({ appear: 4, delay: 0 }),
  '28:23': Object.freeze({ appear: 24, delay: 0 }),
  '28:26': Object.freeze({ appear: 27, delay: 0 }),
  '28:29': Object.freeze({ appear: 30, delay: 0 }),
  '28:36': Object.freeze({ appear: 37, delay: 0 }),
  '263:0': Object.freeze({ appear: 1, delay: 0 }),
});

/** Total ticks one appear leg plays (`sum(duration + 1)`), or null. */
function appearDurationOf(assets, setNo, appearDataIdx) {
  const data = spriteDataOf(assets, setNo, appearDataIdx);
  if (!Array.isArray(data?.cuts) || data.cuts.length === 0) return null;
  const count = cutCountOf(data);
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = data.cuts[index]?.duration;
    total += (Number.isFinite(duration) ? Math.max(0, Math.trunc(duration)) : 0) + 1;
  }
  return total;
}

/**
 * Sprite a frame tick actually paints: during the appear leg the appear
 * data at its stepped cut; afterwards the rest data stepped only by the
 * post-appear idle ticks. At tick 45 this lands `17:23` -> 18 and
 * `263:0` -> 18 from the mounted cut durations.
 */
function tickPaintedSprite(assets, setNo, dataIdx, tick) {
  if (!(tick > 0)) return { dataIdx, cutIdx: 0 };
  const leg = FORM_APPEAR_LEGS[`${setNo}:${dataIdx}`] ?? null;
  if (!leg) return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, tick) };
  const appearTicks = appearDurationOf(assets, setNo, leg.appear);
  if (appearTicks === null) return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, tick) };
  if (tick < appearTicks) {
    return { dataIdx: leg.appear, cutIdx: steppedCutIdx(assets, setNo, leg.appear, tick) };
  }
  const idleTicks = Math.max(0, tick - appearTicks - leg.delay);
  return { dataIdx, cutIdx: steppedCutIdx(assets, setNo, dataIdx, idleTicks) };
}

/**
 * Retain live `cutIdx` carried on frame sprite ops (sprite field or flat
 * alias). A positive caller cut (already stepped, e.g. by `FormTree`)
 * wins for ordinary sprites; a default zero cut at a stepped frame tick
 * is computed from the tick minus the native appear leg (see
 * `tickPaintedSprite`). Appear-leg sprites are the exception: their
 * retained-tree cuts step the *rest* anim from form open, while the
 * native anim only starts stepping after its appear leg ends, so a
 * carried rest cut is stale by exactly the appear-leg length and the
 * appear-aware tick sprite always recomputes it (native argC evidence:
 * `17:23` countA = tick-9 and `263:0` countA = tick-7 at every sampled
 * tick of `event_options_interactions`). With no tick the carried cut
 * is preserved verbatim (static fixtures).
 */
function preserveLiveCuts(ops, frame = null, assets = null) {
  const tick = frameTickOf(frame);
  return (Array.isArray(ops) ? ops : []).map((op) => {
    const sprite = op?.sprite;
    if (!sprite || typeof sprite !== 'object') return op;
    if (tick > 0 && FORM_APPEAR_LEGS[`${sprite.setNo}:${sprite.dataIdx}`]) {
      const painted = tickPaintedSprite(assets, sprite.setNo, sprite.dataIdx, tick);
      return { ...op, sprite: { ...sprite, dataIdx: painted.dataIdx, cutIdx: painted.cutIdx } };
    }
    const resolved = resolvedCutIdx(op);
    if (resolved !== null && resolved > 0) {
      return resolved === sprite.cutIdx ? op : { ...op, sprite: { ...sprite, cutIdx: resolved } };
    }
    if (!(tick > 0)) {
      const cutIdx = resolved ?? 0;
      return cutIdx === sprite.cutIdx ? op : { ...op, sprite: { ...sprite, cutIdx } };
    }
    const painted = tickPaintedSprite(assets, sprite.setNo, sprite.dataIdx, tick);
    return { ...op, sprite: { ...sprite, dataIdx: painted.dataIdx, cutIdx: painted.cutIdx } };
  });
}

/** Positive cut carried by a frame op for exactly this entry data, if any. */
function explicitCutFromOps(ops, entry) {
  for (const op of Array.isArray(ops) ? ops : []) {
    const sprite = op?.sprite;
    if (sprite?.setNo !== entry.set || sprite.dataIdx !== entry.data) continue;
    const resolved = resolvedCutIdx(op);
    if (resolved !== null && resolved > 0) return resolved;
  }
  return null;
}

/**
 * Painted sprite for a supplemented entry: a positive caller cut for
 * the entry data first, then the appear-aware tick sprite. Post-appear
 * cuts such as `17:23` -> 18 and `263:0` -> 18 therefore survive
 * supplementing instead of being re-stepped from the raw tick.
 * Appear-leg entries recompute from the tick first (see
 * `preserveLiveCuts`): a carried rest cut stepped from form open is
 * stale by the appear-leg length.
 */
function supplementedSprite(frame, entry, assets) {
  const tick = frameTickOf(frame);
  if (tick > 0 && FORM_APPEAR_LEGS[`${entry.set}:${entry.data}`]) {
    return tickPaintedSprite(assets, entry.set, entry.data, tick);
  }
  const fromOps = explicitCutFromOps(frame?.spriteOps, entry);
  if (fromOps !== null) return { dataIdx: entry.data, cutIdx: fromOps };
  return tickPaintedSprite(assets, entry.set, entry.data, tick);
}

function addPressedPanel(panels, value) {
  for (const panel of pressedPanelList(value)) {
    if (!panels.includes(panel)) panels.push(panel);
  }
}

function collectButtonPresses(panels, frame) {
  for (const button of frame?.buttons ?? []) {
    if (button?.pressed === true) addPressedPanel(panels, button.panel);
  }
  for (const row of frame?.optionRows ?? []) {
    if (row?.left?.pressed === true) addPressedPanel(panels, row.left.panel);
    if (row?.right?.pressed === true) addPressedPanel(panels, row.right.panel);
    if (row?.pressed === true) addPressedPanel(panels, row.panel ?? row.left?.panel ?? row.right?.panel);
  }
}

function collectPressedPanels(frame) {
  const panels = [];
  const state = optionStateOf(frame);
  addPressedPanel(panels, frame?.pressedPanel);
  addPressedPanel(panels, frame?.pressed);
  addPressedPanel(panels, frame?.pressedPanels);
  addPressedPanel(panels, state?.pressedPanel);
  addPressedPanel(panels, state?.pressed);
  collectButtonPresses(panels, frame);
  return panels;
}

/** Native z-order reg slots: background, then row widgets, then foreground chrome. */
const BACKGROUND_REGS = Object.freeze([-2, 4, 7]);
const ROW_GROUPS_BY_TAB = Object.freeze({
  gameplay: Object.freeze([
    Object.freeze({ left: Object.freeze([13, 14]), plate: Object.freeze([17, 18]), right: Object.freeze([21, 22]) }),
    Object.freeze({ left: Object.freeze([27, 28]), plate: Object.freeze([31, 32]), right: Object.freeze([35, 36]) }),
  ]),
  sound: Object.freeze([
    Object.freeze({ left: Object.freeze([64, 65]), plate: Object.freeze([68, 69]), right: Object.freeze([72, 73]) }),
    Object.freeze({ left: Object.freeze([78, 79]), plate: Object.freeze([82, 83]), right: Object.freeze([86, 87]) }),
    Object.freeze({ left: Object.freeze([92, 93]), plate: Object.freeze([96, 97]), right: Object.freeze([100, 101]) }),
  ]),
});
const GAMEPLAY_AFTER_PRE_REGS = Object.freeze([41, 44, 46]);
const GAMEPLAY_AFTER_POST_REGS = Object.freeze([49, 51, 53, 55]);
const SOUND_AFTER_REGS = Object.freeze([106]);
const FOREGROUND_BASE_REGS = Object.freeze([109, 112, 115, 118, 121, 122, 125, 126]);
const FOREGROUND_TAB_REGS = Object.freeze({
  gameplay: Object.freeze([133, 134, 136, 137]),
  sound: Object.freeze([129, 130, 140, 141]),
});

function pickRegOps(opsByReg, picked, regs) {
  const ops = [];
  for (const reg of regs) {
    const op = opsByReg.get(reg);
    if (op) {
      ops.push(op);
      picked.add(reg);
    }
  }
  return ops;
}

/**
 * Paint batches for the active mode in exact native z-order: background,
 * row widgets (value text interleaved by the caller), after-row panel,
 * then foreground frame/tab chrome. Frame ops match desired entries
 * (pressed variants rewritten); unmatched ops drop, except explicitly
 * live tab-transition animation ops. Missing sprites are supplemented.
 */
function buildPaintOps(frame, tab, view, assets = null) {
  const entries = desiredEntries(tab, collectPressedPanels(frame));
  const rawOps = Array.isArray(frame?.spriteOps) ? frame.spriteOps : [];
  const opsByReg = new Map();
  const usedEntries = new Set();
  let transitionOps = [];
  if (rawOps.length > 0) {
    const result = matchDesiredOps(rawOps, entries, view);
    for (const pair of result.matched) {
      // Re-resolve cuts against the final (possibly pressed-rewritten)
      // data: positive cuts keep, a reset zero cut at a stepped tick
      // recomputes for the rewritten sprite.
      opsByReg.set(pair.entry.reg, preserveLiveCuts([pair.op], frame, assets)[0]);
    }
    for (const index of result.usedEntries) usedEntries.add(index);
    transitionOps = rawOps.filter((op, index) => !result.usedOps.has(index) && isLiveTabTransitionOp(op));
  }
  entries.forEach((entry, index) => {
    if (!usedEntries.has(index)) {
      opsByReg.set(entry.reg, supplementOp(entry, view, supplementedSprite(frame, entry, assets)));
    }
  });
  const picked = new Set();
  const groups = ROW_GROUPS_BY_TAB[tab] ?? ROW_GROUPS_BY_TAB.gameplay;
  const rowBatches = groups.map((group) => ({
    pre: pickRegOps(opsByReg, picked, [...group.left, ...group.plate]),
    post: pickRegOps(opsByReg, picked, group.right),
  }));
  const afterPreOps = pickRegOps(opsByReg, picked, tab === 'sound' ? SOUND_AFTER_REGS : GAMEPLAY_AFTER_PRE_REGS);
  const afterPostOps = tab === 'sound' ? [] : pickRegOps(opsByReg, picked, GAMEPLAY_AFTER_POST_REGS);
  const tabRegs = FOREGROUND_TAB_REGS[tab] ?? FOREGROUND_TAB_REGS.gameplay;
  const fgOps = pickRegOps(opsByReg, picked, [...FOREGROUND_BASE_REGS, ...tabRegs]);
  const bgOps = pickRegOps(opsByReg, picked, BACKGROUND_REGS);
  const leftoverOps = [...opsByReg.entries()].filter(([reg]) => !picked.has(reg)).map(([, op]) => op);
  return { bgOps, rowBatches, afterPreOps, afterPostOps, fgOps: [...fgOps, ...leftoverOps], transitionOps };
}

function paintOps(ctx2d, ops, view, assets) {
  if (!assets || typeof assets.spriteSet !== 'function' || !ops?.length) return 0;
  return paintRoP5Scene(ctx2d, { ops, viewW: view.viewW, viewH: view.viewH }, assets);
}

function settingOf(row) {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.setting === 'string' && row.setting) return row.setting;
  const byRow = { gameplay1: 'vib', gameplay2: 'push', sound1: 'bg', sound2: 'eff', sound3: 'voice' };
  if (typeof row.row === 'string' && byRow[row.row]) return byRow[row.row];
  const panel = row.panel ?? row.left?.panel ?? row.right?.panel ?? '';
  const hit = PANEL_SETTING_PREFIXES.find(([prefix]) => typeof panel === 'string' && panel.startsWith(prefix));
  return hit ? hit[1] : null;
}

function rowMatchesTab(row, tab) {
  if (!row || typeof row !== 'object') return false;
  if (typeof row.tab === 'string' && row.tab) return normalizeOptionsTab(row.tab) === tab;
  const setting = settingOf(row);
  if (setting) return (LEVEL_SETTINGS.has(setting) ? 'sound' : 'gameplay') === tab;
  return true;
}

function optionStateOf(frame) {
  const state = frame?.optionState ?? frame?.options ?? frame?.state ?? null;
  return state && typeof state === 'object' ? state : {};
}

function toggleValueText(state, setting) {
  const raw = state[setting];
  if (raw === 1 || raw === true) return 'ON';
  return 'OFF';
}

/**
 * Native level value copy (`Sound_Line*_Text`): the 0..10 step itself
 * (`OFF` at step 0, else the step number). Router state carries
 * `level[setting]` (0..10) and `vol[setting]` (0..100 in steps of 10).
 */
function levelValueText(state, setting) {
  const fromLevel = state.level?.[setting];
  if (Number.isFinite(fromLevel)) return fromLevel === 0 ? 'OFF' : String(Math.trunc(fromLevel));
  const fromVol = state.vol?.[setting] ?? state[setting];
  if (Number.isFinite(fromVol)) {
    const stepped = Math.round(fromVol / 10);
    return stepped === 0 ? 'OFF' : String(stepped);
  }
  const fallback = DEFAULT_VOL[setting];
  if (!Number.isFinite(fallback)) return '--';
  const stepped = Math.round(fallback / 10);
  return stepped === 0 ? 'OFF' : String(stepped);
}

/** Legacy wireframe copy that must never reach the native page. */
const LEGACY_OPTION_TITLES = Object.freeze({
  '푸시 알림': '게임 알림', '배경음 (BGM)': '배경음', '효과음 (SE)': '효과음', '음성 (Voice)': '음성',
});
const LEGACY_OPTION_VALUES = Object.freeze({ '켜짐': 'ON', '꺼짐': 'OFF' });

function valueForRow(frame, row, tab, index) {
  if (row?.value != null && String(row.value) !== '') {
    const supplied = String(row.value);
    return LEGACY_OPTION_VALUES[supplied] ?? supplied;
  }
  const setting = settingOf(row) ?? FALLBACK_DEFS[tab][index]?.setting ?? null;
  if (!setting) return '';
  const state = optionStateOf(frame);
  if (LEVEL_SETTINGS.has(setting)) return levelValueText(state, setting);
  return toggleValueText(state, setting);
}

function titleForRow(row, tab, index) {
  if (typeof row?.title === 'string' && row.title) return LEGACY_OPTION_TITLES[row.title] ?? row.title;
  const setting = settingOf(row);
  if (setting && TITLE_BY_SETTING[setting]) return TITLE_BY_SETTING[setting];
  return FALLBACK_DEFS[tab][index]?.title ?? '';
}

/** Bar centre: between the row's L/R buttons, else the native plate. */
function barCenterFor(row, tab, index, view) {
  const left = rectLike(row?.left?.rect);
  const right = rectLike(row?.right?.rect);
  if (left && right) return { cx: Math.round((left.x + left.w + right.x) / 2), cy: Math.round(left.y + left.h / 2) };
  const rect = rectLike(row?.rect);
  if (rect) return { cx: Math.round(rect.x + rect.w / 2), cy: Math.round(rect.y + rect.h / 2) };
  const fallback = FALLBACK_DEFS[tab][index];
  const barY = Number.isFinite(row?.barY) ? row.barY : (fallback?.barY ?? (tab === 'sound' ? 224 : 189) + index * 61);
  return { cx: Math.round(652 * view.sx), cy: Math.round((barY + 38) * view.sy) };
}

function rowRectFor(frame, row, tab, index, view, key) {
  const direct = rectLike(row?.[`${key}Rect`]) ?? rectLike(row?.[`${key}Box`]);
  if (direct) return direct;
  const list = ROW_PANELS[tab] ?? ROW_PANELS.gameplay;
  const design = list[index];
  if (design) return panelRectFor(frame, design[key], view);
  const center = barCenterFor(row, tab, index, view);
  if (key === 'title') {
    return {
      x: Math.round(200 * view.sx),
      y: Math.round(center.cy - 38 * view.sy),
      w: Math.max(1, Math.round(224 * view.sx)),
      h: Math.max(1, Math.round(76 * view.sy)),
    };
  }
  return {
    x: Math.round(center.cx - 125 * view.sx),
    y: Math.round(center.cy - 18 * view.sy),
    w: Math.max(1, Math.round(250 * view.sx)),
    h: Math.max(1, Math.round(36 * view.sy)),
  };
}

function scaledFontHeight(base, ratio) {
  return {
    ...base,
    size: Math.max(8, Math.floor(base.size * ratio)),
    height: Math.max(8, Math.floor(base.height * ratio)),
    baselineOffset: Math.max(1, Math.round(base.baselineOffset * ratio)),
    letterSpace: base.letterSpace > 0 ? Math.max(0, Math.floor(base.letterSpace * ratio)) : base.letterSpace,
  };
}

/** Slot 0 fitted to the panel rect height (baked tab/default fallbacks). */
function slot0FontForPanel(ctx2d, text, rect) {
  const slots = ROP5_FONT_SLOTS.slot0;
  let font = slots.big;
  if (!(rect.h > 0)) return font;
  if (font.height > rect.h) font = slots.small.height <= rect.h ? slots.small : scaledFontHeight(slots.small, rect.h / slots.small.height);
  const measured = measureRop5Text(ctx2d, text, font);
  if (measured > 0 && rect.w > 0 && measured > rect.w) {
    font = scaledFontHeight(font, Math.max(0.25, rect.w / measured));
  }
  return font;
}

function paintSlot0Panel(ctx2d, text, rect, align, clip, fontOverride = null) {
  if (!text) return 0;
  const font = fontOverride ?? slot0FontForPanel(ctx2d, text, rect);
  const lines = paintRop5TextBlock(ctx2d, {
    text,
    font,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align,
    valign: 'middle',
    fill: OPTION_FILL,
    outline: OPTION_OUTLINE,
    strokeWidth: 2,
    clip,
  });
  return lines > 0 ? 1 : 0;
}

/** Slot 0 small (28px) for native row texts, shrunk only to fit the width. */
function slot0SmallFontForPanel(ctx2d, text, rect) {
  const base = ROP5_FONT_SLOTS.slot0.small;
  const measured = measureRop5Text(ctx2d, text, base);
  if (measured > 0 && rect.w > 0 && measured > rect.w) {
    return scaledFontHeight(base, Math.max(0.25, rect.w / measured));
  }
  return base;
}

/**
 * Native row-text rect: a 28-high line centred 3 design px above the
 * panel centre (`options_menu_default` anchors 224/285 inside panels
 * centred at 227/288). Already line-sized rects keep their own centre.
 */
function nativeRowTextRect(rect, view) {
  const lineH = Math.max(1, Math.round(28 * view.sy));
  if (!rect || !(rect.h > lineH)) return rect;
  const centerY = rect.y + rect.h / 2 - 3 * view.sy;
  return { x: rect.x, y: Math.round(centerY - lineH / 2), w: rect.w, h: lineH };
}

/** Native row title/value: Slot 0 small on its 28-high anchor line. */
function paintNativeRowText(ctx2d, text, rect, view, align, clip) {
  const textRect = nativeRowTextRect(rect, view);
  if (!text || !textRect) return 0;
  const font = slot0SmallFontForPanel(ctx2d, text, textRect);
  const clipToPanel = Boolean(clip && rect && rect.w > 0 && rect.h > 0 && canClipText(ctx2d)
    && typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function');
  if (!clipToPanel) return paintSlot0Panel(ctx2d, text, textRect, align, false, font);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(rect.x, rect.y, rect.w, rect.h);
    ctx2d.clip();
    return paintSlot0Panel(ctx2d, text, textRect, align, false, font);
  } finally {
    ctx2d.restore();
  }
}

function stringField(source, keys) {
  if (!source || typeof source !== 'object') return '';
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

function idVersionTextOf(frame) {
  const state = optionStateOf(frame);
  const direct = stringField(frame, ['idVersionText', 'optionIdVersionText', 'idVersion'])
    || stringField(state, ['idVersionText', 'idVersion'])
    || stringField(frame?.vmView?.labels, ['idVersionText', 'version']);
  if (direct) return direct;
  const idText = stringField(frame, ['kakaoId', 'memberNo', 'memberNumber', 'userId', 'accountId'])
    || stringField(state, ['kakaoId', 'memberNo', 'userId'])
    || '0';
  const versionText = stringField(frame, ['versionText', 'optionVersionText', 'versionLabel'])
    || stringField(state, ['versionText']);
  const version = stringField(frame, ['appVersion', 'gameVersion', 'optionVersion', 'version'])
    || stringField(state, ['version'])
    || '1.0.0';
  if (versionText) {
    if (versionText.includes('회원번호') || versionText.includes('버전')) return versionText;
    return `카카오 회원번호 : ${idText}\n현재 버전 : ${versionText}`;
  }
  return `카카오 회원번호 : ${idText}\n현재 버전 : ${version}`;
}

function paintIdVersionText(ctx2d, frame, view, clip) {
  const rect = panelRectFor(frame, ID_VERSION_DESIGN, view);
  const lines = paintRop5TextBlock(ctx2d, {
    text: idVersionTextOf(frame),
    font: ROP5_FONT_SLOTS.slot1,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    align: 'center',
    valign: 'middle',
    fill: ID_VERSION_FILL,
    outline: ID_VERSION_OUTLINE,
    strokeWidth: 2,
    clip,
  });
  return lines > 0 ? 1 : 0;
}

function paintDefaultLabel(ctx2d, frame, view, clip) {
  const button = (frame?.buttons ?? []).find((entry) => entry?.panel === 'DefaultBtn');
  const rect = rectLike(button?.rect) ?? scaledRect(DEFAULT_DESIGN_RECT, view);
  return paintSlot0Panel(ctx2d, '기본값', rect, 'center', clip);
}

function textRowsFor(frame, tab) {
  const supplied = (frame?.optionRows ?? []).filter((row) => row && typeof row === 'object');
  const usable = supplied.filter((row) => rowMatchesTab(row, tab)
    && (row.title || row.value != null || row.setting || row.row || row.left || row.panel || row.rect));
  return usable.length > 0 ? usable : [...FALLBACK_DEFS[tab]];
}

/** Native row titles via Slot 0, right-aligned (`al=20`) ending at the panel's right edge. */
function paintRowTitles(ctx2d, frame, tab, view, rows, clip) {
  let painted = 0;
  rows.forEach((row, index) => {
    const titleRect = rowRectFor(frame, row, tab, index, view, 'title');
    painted += paintNativeRowText(ctx2d, titleForRow(row, tab, index), titleRect, view, 'right', clip);
  });
  return painted;
}

/** Native row value via Slot 0, centred (`al=18`) on the row plate. */
function paintRowValue(ctx2d, frame, row, tab, index, view) {
  const valueRect = rowRectFor(frame, row, tab, index, view, 'value');
  return paintNativeRowText(ctx2d, valueForRow(frame, row, tab, index), valueRect, view, 'center', canClipText(ctx2d));
}

/** Baked tab/default labels, painted only when no live sprites own their copy. */
function paintBakedLabels(ctx2d, frame, view, clip) {
  let painted = paintSlot0Panel(ctx2d, '게임 플레이', scaledRect(TAB_DESIGN_RECTS.gameplay, view), 'center', clip);
  painted += paintSlot0Panel(ctx2d, '사운드', scaledRect(TAB_DESIGN_RECTS.sound, view), 'center', clip);
  painted += paintDefaultLabel(ctx2d, frame, view, clip);
  return painted;
}

/** Minimal text-clip capability check; headless stub contexts skip clipping. */
function canClipText(ctx2d) {
  return typeof ctx2d?.beginPath === 'function'
    && typeof ctx2d?.rect === 'function'
    && typeof ctx2d?.clip === 'function';
}

/** Subtle dark base for headless paints (never an opaque plate over live sprites). */
function paintOptionsBackdrop(ctx2d, view) {
  if (typeof ctx2d?.fillRect !== 'function') return 0;
  const canSave = typeof ctx2d.save === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.fillStyle = '#0e141a';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  } finally {
    if (canSave && typeof ctx2d.restore === 'function') ctx2d.restore();
  }
}

/** Origins that mean `cGameInOptionMenu::CreateForm(true)` (MainMenu). */
const MAIN_MENU_ORIGINS = Object.freeze(new Set(['route', 'mainmenu', 'main-menu', 'main_menu']));

function mainMenuOriginOf(source) {
  if (!source || typeof source !== 'object') return null;
  if (source.fromMainMenu === true || source.mainMenu === true) return 'route';
  for (const key of ['origin', 'optionsOrigin', 'sourceScreen', 'source']) {
    const value = source[key];
    if (typeof value === 'string' && value) {
      const normalized = value.trim().toLowerCase();
      if (MAIN_MENU_ORIGINS.has(normalized)) return 'route';
      if (normalized === 'menu') return 'menu';
    }
  }
  return null;
}

/** True when Options was opened from the MainMenu/RouteMap (`CreateForm(true)`). */
function isMainMenuOptionsFrame(frame, plan) {
  const sources = [frame, frame?.info, frame?.optionState, frame?.options, plan];
  for (const source of sources) {
    if (mainMenuOriginOf(source) === 'route') return true;
  }
  return false;
}

/**
 * `cGameMainMenu_BackGround` fade percent at Options age `tick`
 * (`cGameInOptionMenu::StartUp(fromMainMenu=true)` seeds
 * `SetAlphaValue(100, -12)`, so the black rect paints at 100, 88, ...,
 * 4 on successive draws and is gone once the value reaches <= 0).
 * One frame tick is one background Draw in the live loop.
 */
function mainMenuFadeAlphaPct(tick) {
  return 100 - 12 * Math.max(0, tick);
}

/** Background sprite identity dropped in the MainMenu variant (`21:23`/`17:23` tiles, incl. the `17:24` appear leg). */
function isMainMenuDroppedBgOp(op) {
  const sprite = op?.sprite;
  if (sprite?.setNo === 21 && sprite.dataIdx === 23) return true;
  return sprite?.setNo === 17 && (sprite.dataIdx === 23 || sprite.dataIdx === 24);
}

/** SET_72 panoramic BG at the native 83% integer zoom (RouteMap tile math). */
function paintMainMenu72(ctx2d, view, assets) {
  const op = {
    kind: 'sprite',
    stage: 'uiForm',
    role: 'form-background',
    sprite: { setNo: 72, dataIdx: 0, cutIdx: 0 },
  };
  const zoomPct = Math.max(1, Math.floor((view.viewH * 100) / 768));
  const scale = zoomPct / 100;
  const tileW = Math.max(1, Math.round(512 * scale));
  const originX = Math.trunc((view.viewW - tileW * 3) / 2);
  const canScale = typeof ctx2d?.save === 'function'
    && typeof ctx2d?.scale === 'function'
    && typeof ctx2d?.restore === 'function';
  if (!canScale) {
    return paintOps(ctx2d, [{ ...op, x: originX, y: 1 }], view, assets);
  }
  const bgX = Math.ceil(originX / scale);
  const scaledView = { viewW: Math.ceil(view.viewW / scale), viewH: 768 };
  ctx2d.save();
  try {
    ctx2d.scale(scale, scale);
    return paintOps(ctx2d, [{ ...op, x: bgX, y: 1 }], scaledView, assets);
  } finally {
    ctx2d.restore();
  }
}

/**
 * MainMenu fade rect between the SET_72 BG and the SET_470 vignette:
 * `#000000` at `alphaPct` percent, painted only while the fade value
 * is still positive (ages 0..8 at 100, 88, ..., 4).
 */
function paintMainMenuFadeRect(ctx2d, view, alphaPct) {
  if (!(alphaPct > 0) || typeof ctx2d?.fillRect !== 'function') return 0;
  const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
  if (canSave) ctx2d.save();
  try {
    ctx2d.globalAlpha = alphaPct / 100;
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.viewW, view.viewH);
    return 1;
  } finally {
    if (canSave) ctx2d.restore();
  }
}

/**
 * MainMenu (`CreateForm(true)`) background layer painted *behind* the
 * full Options page at every age: SET_72 panoramic tiles, the fading
 * `#000000` rect (gone by age 9), then the SET_470 vignette tiles.
 * The ordinary page paint follows with its `21:23`/`17:23` background
 * tiles dropped (the `17:15` rail and all rows/chrome paint exactly as
 * the in-game variant) — the settled native stack of
 * `event_routemap_nav_and_sound` f2 (72 x6, 470 x6, then Form 14).
 */
function paintMainMenuBackground(ctx2d, view, assets, tick) {
  let painted = paintMainMenu72(ctx2d, view, assets);
  painted += paintMainMenuFadeRect(ctx2d, view, mainMenuFadeAlphaPct(tick));
  painted += paintOps(ctx2d, [{
    kind: 'sprite',
    stage: 'uiForm',
    role: 'form-background',
    x: Math.round(-159 * view.sx),
    y: Math.round(-79 * view.sy),
    sprite: { setNo: 470, dataIdx: 0, cutIdx: 0 },
  }], view, assets);
  return painted;
}

/**
 * Paint the native Options page for the frame's active mode in exact
 * native z-order: background sprites, right-aligned row titles, each
 * row's widgets interleaved with its centred value, the after-row panel
 * (mode 0 also interleaves the Slot 1 ID/version block), then the
 * foreground frame/tab chrome. No fake header bar, no wireframe plates.
 * @param {any} ctx2d
 * @param {any} frame router paint frame (see `buildRop5FormPaintPlan`)
 * @param {any} plan `{ viewW, viewH }` live-surface plan
 * @param {any} assets scene assets adapter
 * @returns {number} painted op/text count
 */
export function paintRoP5Options(ctx2d, frame, plan, assets) {
  if (!ctx2d || !frame) return 0;
  const view = viewSize(frame, plan);
  const tick = frameTickOf(frame);
  const fromMainMenu = isMainMenuOptionsFrame(frame, plan);
  const tab = resolveOptionsTab(frame);
  const liveFrame = { ...frame, spriteOps: preserveLiveCuts(frame.spriteOps, frame, assets) };
  const batches = buildPaintOps(liveFrame, tab, view, assets);
  const hasAssets = Boolean(assets && typeof assets.spriteSet === 'function');
  const backdrop = hasAssets ? 0 : paintOptionsBackdrop(ctx2d, view);
  const clip = canClipText(ctx2d);
  const rows = textRowsFor(frame, tab);
  let sprites = 0;
  if (fromMainMenu) sprites += paintMainMenuBackground(ctx2d, view, assets, tick);
  const bgOps = fromMainMenu ? batches.bgOps.filter((op) => !isMainMenuDroppedBgOp(op)) : batches.bgOps;
  sprites += paintOps(ctx2d, bgOps, view, assets);
  let texts = paintRowTitles(ctx2d, frame, tab, view, rows, clip);
  for (let index = 0; index < batches.rowBatches.length; index += 1) {
    const group = batches.rowBatches[index];
    sprites += paintOps(ctx2d, group.pre, view, assets);
    if (rows[index]) texts += paintRowValue(ctx2d, frame, rows[index], tab, index, view);
    sprites += paintOps(ctx2d, group.post, view, assets);
  }
  for (let index = batches.rowBatches.length; index < rows.length; index += 1) {
    texts += paintRowValue(ctx2d, frame, rows[index], tab, index, view);
  }
  sprites += paintOps(ctx2d, batches.afterPreOps, view, assets);
  if (tab === 'gameplay') texts += paintIdVersionText(ctx2d, frame, view, clip);
  sprites += paintOps(ctx2d, batches.afterPostOps, view, assets);
  sprites += paintOps(ctx2d, batches.fgOps, view, assets);
  sprites += paintOps(ctx2d, batches.transitionOps, view, assets);
  if (sprites === 0) texts += paintBakedLabels(ctx2d, frame, view, clip);
  return sprites + backdrop + texts;
}
