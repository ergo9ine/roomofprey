// @ts-check
/** RoP5 `cfl-ui` in-game Investigation adapter: Insight (Form 22, `1_21.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cBaseFormInsight`:
 * - Default settled intro (`phase: 'intro'`) matches all 57 ops of
 *   `ingame_insight_22.json`: `#331118` fullscreen backdrop, `31:107` 8x5 tile
 *   mosaic, `31:22` top tiles (via `31:23` appear -> `SPRITE_END`), `31:106`
 *   left/right index slashes, `#000000` alpha 204 scrim, `67:6` strip (via
 *   `67:7`), `67:0` hairline, `67:3` centre plate (via `67:4`), and Slot-0 38px
 *   styled prompt text `\x076직감의 단서를 찾으십시오\x0b`.
 * - Supports `select`, `confirm`, `verdict`, `candle`, `outro`, and `done`.
 * - All appear -> idle transitions advance strictly through `SPRITE_END` and
 *   `processTick` (zero hardcoded `cutIdx` overrides). Draw is pure.
 * @module ui/rop5/cfl-ui/ingame/insight-form
 */

import { describeRoP5NextCut, freshRoP5Anim } from '../../../core/sprite-anim.js';
import { parseStyledRuns } from '../styled-runs.js';
import { drawClueNumber, drawIntuitionCount } from '../bitmap-numbers.js';
import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE, resolveSpriteSet } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING, ROP5_ID_SELF_HIT } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const DEFAULT_PROMPT = '\u00076직감의 단서를 찾으십시오\u000b';
const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_OUTLINE_COLOR = '#000000';
const ANSWER_TEXT_COLOR = '#989898';
const ANSWER_OUTLINE_COLOR = '#1d1d1d';
const BG_COLOR = '#331118';
const INTRO_SCRIM_COLOR = '#000000';
const INTRO_SCRIM_ALPHA = 204 / 255;

/** Form 22 (`1_21.bin`) register map matching `ROP5_INSIGHT_WIRING`. */
const REGS = Object.freeze({
  cusDrawBef: 0,
  bgStrip104: 1,
  topTile: Object.freeze({ idle: 2, appear: 3, close: 4 }),
  cornerL: 5,
  cornerR: 6,
  chainsLeft: Object.freeze([7, 8, 9, 10, 11, 12, 13, 14, 15]),
  chainsRight: Object.freeze([16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]),
  cusRUChain: 28,
  cusRDChain: 29,
  strip105: 30,
  leftAnsGhost: Object.freeze([31, 32, 33, 34, 35, 36]),
  leftAnsPanel: 37,
  leftAns: Object.freeze({ idle: 38, appear: 39, close: 40 }),
  leftAnsTxt: 41,
  rightAnsGhost: Object.freeze([42, 43, 44, 45, 46, 47]),
  rightAnsPanel: 48,
  rightAns: Object.freeze({ idle: 49, appear: 50, close: 51 }),
  rightAnsTxt: 52,
  cusRAngel: 53,
  angel: Object.freeze({ idle: 54, appear: 55, close: 56 }),
  plus: Object.freeze({ idle: 57, appear: 58, close: 59, pressed: 60 }),
  lUp: Object.freeze({ idle: 61, appear: 62, close: 63, pressed: 64 }),
  lDown: Object.freeze({ idle: 65, appear: 66, close: 67, pressed: 68 }),
  rUp: Object.freeze({ idle: 69, appear: 70, close: 71, pressed: 72 }),
  rDown: Object.freeze({ idle: 73, appear: 74, close: 75, pressed: 76 }),
  strip103: 77,
  charPos: 78,
  topStrip: Object.freeze({ idle: 79, appear: 80, close: 81 }),
  info: Object.freeze({ idle: 82, appear: 83, close: 84, pressed: 85 }),
  lCurIdx: 86,
  lTotalIdx: 87,
  rCurIdx: 88,
  rTotalIdx: 89,
  intuBadge: Object.freeze({ idle: 90, appear: 91, close: 92 }),
  intuNum: 93,
  intuExtra: Object.freeze([94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121]),
  cusDraw0: 122,
  candles: Object.freeze([123, 124, 125, 126, 127, 128, 129, 130, 131, 132]),
  bottomStrip: Object.freeze({ idle: 133, appear: 134, close: 135 }),
  yes: Object.freeze({ idle: 136, appear: 137, close: 138, pressed: 139 }),
  yesTxt: 140,
  no: Object.freeze({ idle: 141, appear: 142, close: 143, pressed: 144 }),
  noTxt: 145,
  insight: Object.freeze({ idle: 146, appear: 147, close: 148, pressed: 149 }),
  insightTxt: 150,
  talkBox: Object.freeze({ idle: 151, appear: 152, close: 153 }),
  talkBoxTxt: 154,
  cusDraw1: 155,
  startContainer: 156,
  startBand: Object.freeze({ idle: 157, appear: 158, close: 159 }),
  startHairline: 160,
  startPlate: Object.freeze({ idle: 161, appear: 162, close: 163 }),
  startTxt: 164,
  burstContainer: 165,
  burstCorrect31: Object.freeze({ idle: 166, appear: 167, close: 168 }),
  burstWrong31: Object.freeze({ idle: 169, appear: 170, close: 171 }),
  burstCorrect67: Object.freeze({ idle: 172, appear: 173, close: 174 }),
  burstWrong67: Object.freeze({ idle: 175, appear: 176, close: 177 }),
  touchAll: 178,
  touchLeft: 179,
  touchRight: 180,
  touchPlus: 181,
  touchLUp: 182,
  touchLDown: 183,
  touchRUp: 184,
  touchRDown: 185,
  touchYes: 186,
  touchNo: 187,
  touchInsight: 188,
  touchInfo: 189,
  touchIntuR: 190,
  touchIntuL: 191,
});

// The SET_31 chain and answer sprites switch in parallel. The unregistered
// right-side copies, angel, and portrait advance on Draw, independently
// of the registered controls advanced by Process.
const CLUE_PAIRS = [
  ...REGS.chainsLeft, ...REGS.chainsRight, ...REGS.leftAnsGhost, ...REGS.rightAnsGhost,
].filter((_, i) => i % 3 === 0).map((idle) => ({ idle, appear: idle + 1, close: idle + 2 }));
const INTU_PAIRS = [94, 98, 108, 112].map((idle) => ({ idle, appear: idle + 1, close: idle + 2 }));
const CLUE_DECOR = [REGS.bgStrip104, REGS.cornerL, REGS.cornerR, REGS.strip105, REGS.strip103];
const CUSTOM_SPRITES = [
  [REGS.cusRUChain, [51, 54, 57]], [REGS.cusRDChain, [60, 63, 66, 69]], [REGS.cusRAngel, [13]],
];

function syncCluePanels(form, state, appearDone) {
  const visible = ['select', 'confirm'].includes(state.phase);
  const active = state.phase === 'select';
  const revealed = visible && appearDone.has(REGS.plus.appear);
  const intuition = revealed && state.intuitionCount > 0;
  for (const reg of CLUE_DECOR) {
    const ctrl = form.controlByReg(reg);
    const start = visible && !isVisibleCtrl(ctrl);
    setHidden(ctrl, !visible);
    if (start) ensurePlaying(ctrl);
  }
  for (const group of CLUE_PAIRS) syncSpriteGroup(form, group, visible, false, appearDone);
  for (const group of [REGS.intuBadge, ...INTU_PAIRS]) syncSpriteGroup(form, group, intuition, false, appearDone);
  setHidden(form.controlByReg(REGS.intuNum), !intuition || !appearDone.has(REGS.intuBadge.appear));
  for (const reg of [REGS.cusRUChain, REGS.cusRDChain, REGS.cusRAngel, REGS.charPos]) {
    setHidden(form.controlByReg(reg), !visible);
  }
  for (const reg of [REGS.lCurIdx, REGS.lTotalIdx, REGS.rCurIdx, REGS.rTotalIdx]) {
    setHidden(form.controlByReg(reg), !revealed);
  }
  for (const reg of [REGS.touchPlus, REGS.touchLUp, REGS.touchLDown, REGS.touchRUp, REGS.touchRDown]) {
    setHidden(form.controlByReg(reg), !active || !revealed);
  }
  for (const reg of [REGS.touchLeft, REGS.touchRight]) setHidden(form.controlByReg(reg), !active || !revealed);
  setHidden(form.controlByReg(REGS.touchAll), !['title', 'intro', 'verdict'].includes(state.phase));
  setHidden(form.controlByReg(REGS.touchInsight), !active || !appearDone.has(REGS.insight.appear));
  setHidden(form.controlByReg(REGS.touchInfo), !active || !appearDone.has(REGS.info.appear));
  setHidden(form.controlByReg(REGS.touchYes), state.phase !== 'confirm' || !appearDone.has(REGS.yes.appear));
  setHidden(form.controlByReg(REGS.touchNo), state.phase !== 'confirm' || !appearDone.has(REGS.no.appear));
}

function wireClueDraw(form, state) {
  /** @type {Array<[number, () => number]>} */
  const indexes = [
    [REGS.lCurIdx, () => state.selectedLeft + 1], [REGS.lTotalIdx, () => state.clues.left.length],
    [REGS.rCurIdx, () => state.selectedRight + 1], [REGS.rTotalIdx, () => state.clues.right.length],
  ];
  for (const [reg, getValue] of indexes) {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (arg) => {
      if (arg.stage === 1) drawClueNumber(arg, getValue());
      return false;
    });
  }
  form.setEventHandler(REGS.intuNum, CFL_UI_EVENT.DRAW, (arg) => {
    if (arg.stage === 1) drawIntuitionCount(arg, { formId: form.formId }, state.intuitionCount);
    return false;
  });
  const motions = [];
  const layer = (reg, set, data, anchor, loop) => {
    const parts = data.map((id) => {
      const m = { set, id, anim: freshRoP5Anim(id), idleId: loop ? id : id - 1 };
      motions.push(m);
      return m;
    });
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (arg) => {
      if (arg.stage !== 1) return false;
      const view = viewSize(form);
      for (const part of parts) {
        paintCflUiSprite(arg.ctx, arg.assets, set, part.id, part.anim.cutIdx, anchor(view), {
          form, formId: form.formId, clip: [0, 0, view.width, view.height], traceSink: arg.traceSink,
        });
      }
      return false;
    });
  };
  for (const [reg, data] of CUSTOM_SPRITES) layer(reg, 31, data, (view) => ({ x: view.width, y: 0 }), false);
  let drawAge = 0;
  layer(REGS.charPos, 37, [1], (view) => ({
    x: (view.width >> 1) + Math.max(0, 25 - 5 * drawAge), y: view.height + 160,
  }), true);
  form.presentationTick = (lookup) => {
    if (state.phase !== 'select' && state.phase !== 'confirm') return;
    for (const m of motions) {
      const set = resolveSpriteSet(lookup, m.set);
      const data = set?.spriteDatas?.[m.id];
      if (!data) continue;
      const res = describeRoP5NextCut(data, m.anim);
      m.anim = res.state;
      // The mirrored chain's appear leg ends on draw 9. Its idle sprite
      // keeps cycling on subsequent draws even while the UI clock is paused.
      if (res.ended && m.id !== m.idleId) {
        m.id = m.idleId;
        m.anim = freshRoP5Anim(m.id);
      }
    }
    drawAge += 1;
  };
}

const AUX_PAIRS = [REGS.intuBadge, ...INTU_PAIRS, ...CLUE_PAIRS];
const APPEAR_PAIRS = Object.freeze([
  ...AUX_PAIRS.map(({ appear, idle }) => [appear, idle]),
  Object.freeze([REGS.topTile.appear, REGS.topTile.idle]),
  Object.freeze([REGS.leftAns.appear, REGS.leftAns.idle]),
  Object.freeze([REGS.rightAns.appear, REGS.rightAns.idle]),
  Object.freeze([REGS.angel.appear, REGS.angel.idle]),
  Object.freeze([REGS.plus.appear, REGS.plus.idle]),
  Object.freeze([REGS.lUp.appear, REGS.lUp.idle]),
  Object.freeze([REGS.lDown.appear, REGS.lDown.idle]),
  Object.freeze([REGS.rUp.appear, REGS.rUp.idle]),
  Object.freeze([REGS.rDown.appear, REGS.rDown.idle]),
  Object.freeze([REGS.topStrip.appear, REGS.topStrip.idle]),
  Object.freeze([REGS.info.appear, REGS.info.idle]),
  Object.freeze([REGS.bottomStrip.appear, REGS.bottomStrip.idle]),
  Object.freeze([REGS.yes.appear, REGS.yes.idle]),
  Object.freeze([REGS.no.appear, REGS.no.idle]),
  Object.freeze([REGS.insight.appear, REGS.insight.idle]),
  Object.freeze([REGS.talkBox.appear, REGS.talkBox.idle]),
  Object.freeze([REGS.startBand.appear, REGS.startBand.idle]),
  Object.freeze([REGS.startPlate.appear, REGS.startPlate.idle]),
]);

const VALID_PHASES = new Set(['title', 'intro', 'select', 'confirm', 'verdict', 'candle', 'outro', 'done']);

const ALWAYS_HIDDEN_IN_INTRO = Object.freeze([
  REGS.bgStrip104, REGS.cornerL, REGS.cornerR,
  ...REGS.chainsLeft, ...REGS.chainsRight,
  REGS.cusRUChain, REGS.cusRDChain, REGS.strip105,
  ...REGS.leftAnsGhost, ...REGS.rightAnsGhost,
  REGS.cusRAngel, REGS.strip103, REGS.charPos,
  REGS.lCurIdx, REGS.lTotalIdx, REGS.rCurIdx, REGS.rTotalIdx,
  ...REGS.intuExtra, REGS.intuNum,
  REGS.cusDraw0, REGS.cusDraw1,
]);

const PRESSED_ALIASES = Object.freeze({
  pnlPlusBut: 'pnlPlusBut',
  plus: 'pnlPlusBut',
  combine: 'pnlPlusBut',
  pnlLUpBut: 'pnlLUpBut',
  upleft: 'pnlLUpBut',
  pnlLDownBut: 'pnlLDownBut',
  downleft: 'pnlLDownBut',
  pnlRUpBut: 'pnlRUpBut',
  upright: 'pnlRUpBut',
  pnlRDownBut: 'pnlRDownBut',
  downright: 'pnlRDownBut',
  pnlYesBut: 'pnlYesBut',
  yes: 'pnlYesBut',
  pnlNoBut: 'pnlNoBut',
  no: 'pnlNoBut',
  pnlInsightBut: 'pnlInsightBut',
  insight: 'pnlInsightBut',
  confirm: 'pnlInsightBut',
  pnlInfoBut: 'pnlInfoBut',
  info: 'pnlInfoBut',
});

/** @param {any} value @returns {string} */
function textOf(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return textOf(value.text ?? value.label ?? '');
  return String(value);
}

/** @param {any} arg @returns {boolean} */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} ctrl @param {boolean} hidden */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl @returns {boolean} */
function isVisibleCtrl(ctrl) {
  if (!ctrl) return false;
  if (typeof ctrl.isHidden === 'function') return !ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) === 0;
}

/** @param {any} ctrl */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} value @returns {string} */
function normalizePhase(value) {
  if (typeof value !== 'string') return 'intro';
  const key = value.trim().toLowerCase();
  return VALID_PHASES.has(key) ? key : 'intro';
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim();
  return PRESSED_ALIASES[key] ?? PRESSED_ALIASES[key.toLowerCase()] ?? null;
}

/** @param {any} clues @param {any} leftOpt @param {any} rightOpt @returns {{ left: string[], right: string[] }} */
function normalizeClues(clues, leftOpt, rightOpt) {
  const srcLeft = Array.isArray(clues?.left) ? clues.left : (Array.isArray(leftOpt) ? leftOpt : []);
  const srcRight = Array.isArray(clues?.right) ? clues.right : (Array.isArray(rightOpt) ? rightOpt : []);
  return {
    left: srcLeft.map(textOf),
    right: srcRight.map(textOf),
  };
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const rawPrompt = o.prompt ?? o.text ?? o.startText;
  return {
    // A direct state mount (including a restored game) can already be
    // past the title. Only wait for the intro if that leg is playing.
    entering: typeof o.onTitleClosed === 'function',
    intuitionCount: o.intuitionCount ?? 0,
    confirmText: o.confirmText ?? '',
    phase: normalizePhase(o.phase ?? o.stage ?? 'intro'),
    prompt: rawPrompt !== undefined ? textOf(rawPrompt) : DEFAULT_PROMPT,
    clues: normalizeClues(o.clues, o.left, o.right),
    selectedLeft: Number.isInteger(o.selectedLeft) ? Math.max(0, o.selectedLeft) : 0,
    selectedRight: Number.isInteger(o.selectedRight) ? Math.max(0, o.selectedRight) : 0,
    candles: Number.isInteger(o.candles) ? Math.max(0, Math.min(10, o.candles)) : 10,
    verdict: typeof o.verdict === 'boolean' ? o.verdict : (typeof o.correct === 'boolean' ? o.correct : null),
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function patchClueState(state, patch) {
  if ('clues' in patch || 'left' in patch || 'right' in patch) {
    const nextLeft = patch.clues?.left ?? patch.left ?? state.clues.left;
    const nextRight = patch.clues?.right ?? patch.right ?? state.clues.right;
    state.clues = normalizeClues({ left: nextLeft, right: nextRight }, null, null);
  }
  if ('selectedLeft' in patch && Number.isInteger(patch.selectedLeft)) {
    state.selectedLeft = Math.max(0, patch.selectedLeft);
  }
  if ('selectedRight' in patch && Number.isInteger(patch.selectedRight)) {
    state.selectedRight = Math.max(0, patch.selectedRight);
  }
}

/** @param {any} state @param {any} patch */
function patchUiState(state, patch) {
  if (Number.isInteger(patch.intuitionCount)) state.intuitionCount = patch.intuitionCount;
  if (typeof patch.confirmText === 'string') state.confirmText = patch.confirmText;
  if ('candles' in patch && Number.isInteger(patch.candles)) {
    state.candles = Math.max(0, Math.min(10, patch.candles));
  }
  if ('verdict' in patch || 'correct' in patch) {
    const raw = patch.verdict ?? patch.correct;
    state.verdict = typeof raw === 'boolean' ? raw : null;
  }
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** @param {any} state @param {any} patch */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch || 'stage' in patch) state.phase = normalizePhase(patch.phase ?? patch.stage);
  if ('prompt' in patch || 'text' in patch || 'startText' in patch) {
    state.prompt = textOf(patch.prompt ?? patch.text ?? patch.startText);
  }
  patchClueState(state, patch);
  patchUiState(state, patch);
}

/** Apply parent panel clips (intersected with surface) to every sprite leaf. */
function syncSpriteClips(form) {
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  for (const ctrl of form.regOrder ?? []) {
    if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
    ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
  }
}

/** @param {any} form @param {any} group @param {boolean} enabled @param {boolean} pressed @param {Set<number>} appearDone */
function syncSpriteGroup(form, group, enabled, pressed, appearDone) {
  setHidden(form.controlByReg(group.close), true);
  stopPlaying(form.controlByReg(group.close));
  if (group.pressed !== undefined) {
    setHidden(form.controlByReg(group.pressed), !(enabled && pressed));
  }
  const appearCtrl = form.controlByReg(group.appear);
  const idleCtrl = form.controlByReg(group.idle);
  if (!enabled || (group.pressed !== undefined && pressed)) {
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    return;
  }
  const done = appearDone.has(group.appear);
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  const wasIdleHidden = !isVisibleCtrl(idleCtrl);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    if (wasIdleHidden) ensurePlaying(idleCtrl);
    return;
  }
  stopPlaying(idleCtrl);
  if (wasAppearHidden) ensurePlaying(appearCtrl);
}

/** Sync `select` controls (answer plates, arrows, plus, info, insight, top/bottom strips). */
function syncSelectCluster(form, state, appearDone) {
  const isSelect = state.phase === 'select';
  const isConfirm = state.phase === 'confirm';
  const pressed = state.pressedPanel;
  const showAnswers = isSelect || isConfirm;
  const ready = (reg) => !state.entering || appearDone.has(reg);
  setHidden(form.controlByReg(REGS.leftAnsPanel), !showAnswers);
  setHidden(form.controlByReg(REGS.rightAnsPanel), !showAnswers);
  syncSpriteGroup(form, REGS.leftAns, showAnswers, false, appearDone);
  syncSpriteGroup(form, REGS.rightAns, showAnswers, false, appearDone);
  setHidden(form.controlByReg(REGS.leftAnsTxt), !showAnswers || !ready(REGS.plus.appear));
  setHidden(form.controlByReg(REGS.rightAnsTxt), !showAnswers || !ready(REGS.plus.appear));
  syncSpriteGroup(form, REGS.angel, showAnswers, false, appearDone);
  syncSpriteGroup(form, REGS.plus, showAnswers, pressed === 'pnlPlusBut', appearDone);
  syncSpriteGroup(form, REGS.lUp, showAnswers, pressed === 'pnlLUpBut', appearDone);
  syncSpriteGroup(form, REGS.lDown, showAnswers, pressed === 'pnlLDownBut', appearDone);
  syncSpriteGroup(form, REGS.rUp, showAnswers, pressed === 'pnlRUpBut', appearDone);
  syncSpriteGroup(form, REGS.rDown, showAnswers, pressed === 'pnlRDownBut', appearDone);
  syncSpriteGroup(form, REGS.topStrip, showAnswers, false, appearDone);
  syncSpriteGroup(form, REGS.info, showAnswers, pressed === 'pnlInfoBut', appearDone);
  syncSpriteGroup(form, REGS.bottomStrip, showAnswers, false, appearDone);
  syncSpriteGroup(form, REGS.insight, isSelect && ready(REGS.plus.appear), pressed === 'pnlInsightBut', appearDone);
  setHidden(form.controlByReg(REGS.insightTxt), !isSelect || !ready(REGS.insight.appear));
  syncSpriteGroup(form, REGS.yes, isConfirm, pressed === 'pnlYesBut', appearDone);
  setHidden(form.controlByReg(REGS.yesTxt), !isConfirm || !ready(REGS.yes.appear));
  syncSpriteGroup(form, REGS.no, isConfirm, pressed === 'pnlNoBut', appearDone);
  setHidden(form.controlByReg(REGS.noTxt), !isConfirm || !ready(REGS.no.appear));
  syncSpriteGroup(form, REGS.talkBox, isConfirm, false, appearDone);
  setHidden(form.controlByReg(REGS.talkBoxTxt), !isConfirm || !ready(REGS.talkBox.appear));
}

/** Sync candles, intro overlay, and verdict bursts. */
function syncOverlays(form, state, appearDone) {
  const showCandles = state.phase === 'candle' || state.phase === 'outro';
  for (const reg of REGS.candles) setHidden(form.controlByReg(reg), !showCandles);
  const isIntro = state.phase === 'intro' || (state.phase === 'title' && state.prompt !== '');
  setHidden(form.controlByReg(REGS.startContainer), !isIntro);
  syncSpriteGroup(form, REGS.startBand, isIntro, false, appearDone);
  setHidden(form.controlByReg(REGS.startHairline), !isIntro);
  syncSpriteGroup(form, REGS.startPlate, isIntro, false, appearDone);
  setHidden(form.controlByReg(REGS.startTxt), !isIntro || state.prompt === '');
  const showBurst = state.phase === 'verdict' && state.verdict !== null;
  setHidden(form.controlByReg(REGS.burstContainer), !showBurst);
  syncSpriteGroup(form, REGS.burstCorrect31, showBurst && state.verdict === true, false, appearDone);
  syncSpriteGroup(form, REGS.burstCorrect67, showBurst && state.verdict === true, false, appearDone);
  syncSpriteGroup(form, REGS.burstWrong31, showBurst && state.verdict === false, false, appearDone);
  syncSpriteGroup(form, REGS.burstWrong67, showBurst && state.verdict === false, false, appearDone);
}

/** Emit one fullscreen solid rect op with surface clip (pure draw). */
function emitFullscreenRect(arg, form, color, alpha01) {
  const view = viewSize(form);
  const alphaByte = cflUiAlphaByte(alpha01);
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
    if (canSave) arg.ctx.save();
    try {
      arg.ctx.globalAlpha = alpha01;
      arg.ctx.fillStyle = color;
      arg.ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) arg.ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? 22,
    box: [0, 0, view.width, view.height],
    color,
    alpha: alphaByte,
    blend: cflUiBlendMode(null),
    clip: [0, 0, view.width, view.height],
  });
}

/** Paint + emit one canonical `text` op (pure draw). */
function emitTextOp(arg, spec) {
  const font = spec.font;
  const topLeft = cflUiAnchoredBox(spec.anchorBox, spec.align, spec.valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: topLeft[3],
      fill: spec.fill,
      outline: spec.outline,
      alpha: 1,
      align: spec.align,
      valign: spec.valign,
      wrap: spec.wrap === true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? 22,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: topLeft,
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip,
    wrappedLines: [...wrappedLines],
    styledRuns: parseStyledRuns(spec.text),
  });
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (reg === REGS.touchPlus && isVisibleCtrl(form.controlByReg(reg))) {
      const pressed = arg?.touchType === CFL_UI_TOUCH_TYPE.PRESS;
      setHidden(form.controlByReg(REGS.plus.idle), pressed);
      setHidden(form.controlByReg(REGS.plus.pressed), !pressed);
    }
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire all Form 22 release-inside keypress callbacks. */
function wireInputHandlers(form, o) {
  const routes = [
    [REGS.touchLUp, 'pnlLUpBut', o.onUpLeft],
    [REGS.touchLDown, 'pnlLDownBut', o.onDownLeft],
    [REGS.touchRUp, 'pnlRUpBut', o.onUpRight],
    [REGS.touchRDown, 'pnlRDownBut', o.onDownRight],
    [REGS.touchPlus, 'pnlPlusBut', o.onCombine],
    [REGS.touchInsight, 'pnlInsightBut', o.onConfirm],
    [REGS.touchYes, 'pnlYesBut', o.onConfirm],
    [REGS.touchNo, 'pnlNoBut', o.onCancel],
    [REGS.touchInfo, 'pnlInfoBut', o.onInfo],
    [REGS.touchAll, 'pnlAllTouch', o.onAllTouch],
  ];
  for (const [reg, panel, cb] of routes) {
    wireKeypress(form, reg, (arg) => {
      if (reg === REGS.touchAll && o.onTitleClosed) {
        setHidden(form.controlByReg(REGS.touchAll), true);
        for (const group of [REGS.startBand, REGS.startPlate]) {
          setHidden(form.controlByReg(group.idle), true);
          setHidden(form.controlByReg(group.close), false);
          ensurePlaying(form.controlByReg(group.close));
        }
      }
      if (typeof cb === 'function') cb({ ...arg, panel, regIndex: reg });
    });
  }
}

const SELECT_APPEAR_PRESSED = Object.freeze({
  [REGS.plus.appear]: 'pnlPlusBut',
  [REGS.lUp.appear]: 'pnlLUpBut',
  [REGS.lDown.appear]: 'pnlLDownBut',
  [REGS.rUp.appear]: 'pnlRUpBut',
  [REGS.rDown.appear]: 'pnlRDownBut',
  [REGS.info.appear]: 'pnlInfoBut',
  [REGS.insight.appear]: 'pnlInsightBut',
});

const SELECT_APPEAR_ALWAYS = new Set([
  REGS.leftAns.appear,
  REGS.rightAns.appear,
  REGS.angel.appear,
  REGS.topStrip.appear,
  REGS.bottomStrip.appear,
]);

/** Check whether an appear leg's rest partner should activate on `SPRITE_END`. */
function isAppearPartnerActive(state, appearReg) {
  if (appearReg === REGS.topTile.appear) return true;
  if (appearReg === REGS.startBand.appear || appearReg === REGS.startPlate.appear) {
    return state.phase === 'intro' || (state.phase === 'title' && state.prompt !== '');
  }
  if (state.phase === 'select' || state.phase === 'confirm') {
    if (AUX_PAIRS.some((pair) => pair.appear === appearReg)) return true;
    if (SELECT_APPEAR_ALWAYS.has(appearReg)) return true;
    const pressedKey = SELECT_APPEAR_PRESSED[appearReg];
    if (pressedKey !== undefined) return state.pressedPanel !== pressedKey;
  }
  if (state.phase !== 'confirm') return false;
  if (appearReg === REGS.yes.appear) return state.pressedPanel !== 'pnlYesBut';
  if (appearReg === REGS.no.appear) return state.pressedPanel !== 'pnlNoBut';
  return appearReg === REGS.talkBox.appear;
}

/** Wire appear -> idle `SPRITE_END` transitions (zero hardcoded cutIdx). */
function wireAppearHandlers(form, state, appearDone, syncVisibility) {
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (isAppearPartnerActive(state, appearReg)) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      syncVisibility();
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Wire pure draw hooks for backdrop rects, intro prompt, and select/confirm labels. */
function wireDrawHandlers(form, state) {
  form.setEventHandler(REGS.cusDrawBef, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, BG_COLOR, 1);
    return false;
  });

  form.setEventHandler(REGS.startContainer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, INTRO_SCRIM_COLOR, INTRO_SCRIM_ALPHA);
    return false;
  });

  form.setEventHandler(REGS.startTxt, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.prompt === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 0, y: 291, w: 960, h: 100 };
    emitTextOp(arg, {
      role: 'insight-prompt',
      panel: 'pnlStart_Txt',
      text: state.prompt,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y, r.w, font.height],
      align: 'center',
      valign: 'top',
      font,
      fill: DEFAULT_TEXT_COLOR,
      outline: DEFAULT_OUTLINE_COLOR,
    });
    return false;
  });

  wireAnswerTextHook(form, state, REGS.leftAnsTxt, 'left', 'selectedLeft', 'pnlLAns');
  wireAnswerTextHook(form, state, REGS.rightAnsTxt, 'right', 'selectedRight', 'pnlRAns');
  wireLabelHook(form, REGS.insightTxt, '통찰', 'pnlInsightButTxt', 'insight-action', '#581900');
  wireLabelHook(form, REGS.yesTxt, '예', 'pnlYesButTxt', 'insight-yes', '#003c5e');
  wireLabelHook(form, REGS.noTxt, '아니오', 'pnlNoButTxt', 'insight-no', '#5f0021');
  wireLabelHook(form, REGS.talkBoxTxt, () => state.confirmText, 'pnlTalkBoxTxt', 'insight-confirm');
}

/** Attach one left/right clue answer draw hook. */
function wireAnswerTextHook(form, state, reg, side, idxKey, panel) {
  form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || (state.phase !== 'select' && state.phase !== 'confirm')) return false;
    const list = state.clues[side];
    const text = list[state[idxKey]] ?? '';
    if (text === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 59, y: 99, w: 335, h: 195 };
    emitTextOp(arg, {
      role: `insight-clue-${side}`,
      panel,
      text,
      wrap: true,
      anchorBox: [Math.trunc(r.x + r.w / 2), Math.trunc(r.y + r.h / 2), r.w, r.h],
      align: 'center',
      valign: 'middle',
      font,
      fill: ANSWER_TEXT_COLOR,
      outline: ANSWER_OUTLINE_COLOR,
    });
    return false;
  });
}

/** Attach one static centred label draw hook. */
function wireLabelHook(form, reg, label, panel, role, outline = DEFAULT_OUTLINE_COLOR) {
  form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 314, y: 496, w: 107, h: 50 };
    emitTextOp(arg, {
      role,
      panel,
      text: typeof label === 'function' ? label() : label,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y + (font.height >> 1), r.w, font.height],
      align: 'center',
      valign: 'middle',
      font,
      fill: DEFAULT_TEXT_COLOR,
      outline,
    });
    return false;
  });
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    prompt: state.prompt,
    clues: { left: [...state.clues.left], right: [...state.clues.right] },
    selectedLeft: state.selectedLeft,
    selectedRight: state.selectedRight,
    candles: state.candles,
    verdict: state.verdict,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create an in-game Insight adapter (Form 22, `1_21.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_21.bin`
 * @param {{
 *   surface?: any,
 *   phase?: string,
 *   stage?: string,
 *   prompt?: string,
 *   text?: string,
 *   startText?: string,
 *   clues?: { left?: any[], right?: any[] },
 *   left?: any[],
 *   right?: any[],
 *   selectedLeft?: number,
 *   selectedRight?: number,
 *   candles?: number,
 *   intuitionCount?: number,
 *   confirmText?: string,
 *   onTitleClosed?: () => void,
 *   verdict?: boolean | null,
 *   correct?: boolean | null,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   onUpLeft?: ((arg: any) => void) | null,
 *   onDownLeft?: ((arg: any) => void) | null,
 *   onUpRight?: ((arg: any) => void) | null,
 *   onDownRight?: ((arg: any) => void) | null,
 *   onCombine?: ((arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onInfo?: ((arg: any) => void) | null,
 *   onAllTouch?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: Record<string, any>) => any,
 *   getState: () => any,
 *   setPressedPanel: (panel: string | null) => string | null,
 *   getPressedPanel: () => string | null,
 * }}
 */
export function createCflUiInsightForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();

  const syncVisibility = () => {
    if (state.phase !== 'select' && state.phase !== 'confirm') {
      for (const reg of ALWAYS_HIDDEN_IN_INTRO) setHidden(form.controlByReg(reg), true);
    }
    setHidden(form.controlByReg(REGS.cusDrawBef), false);
    syncSpriteGroup(form, REGS.topTile, true, false, appearDone);
    syncSelectCluster(form, state, appearDone);
    syncCluePanels(form, state, appearDone);
    syncOverlays(form, state, appearDone);
  };

  for (let reg = REGS.touchAll; reg <= REGS.touchIntuL; reg += 1) {
    const ctrl = form.controlByReg(reg);
    if (ctrl) ctrl.idWord |= ROP5_ID_SELF_HIT;
  }
  for (const reg of [98, 112]) {
    const ctrl = form.controlByReg(reg);
    if (ctrl) ctrl.traceTransparentParts = true; // SET_918's fading rings
  }
  syncSpriteClips(form);
  wireInputHandlers(form, o);
  wireAppearHandlers(form, state, appearDone, syncVisibility);
  wireClueDraw(form, state);
  if (o.onTitleClosed) {
    form.setEventHandler(REGS.startBand.close, CFL_UI_EVENT.SPRITE_END, () => {
      o.onTitleClosed();
      return true;
    });
  }
  const processTick = form.processTick;
  form.processTick = (lookup, present = true) => {
    const changed = processTick(lookup);
    if (present) form.presentationTick(lookup);
    return changed;
  };
  wireDrawHandlers(form, state);
  syncVisibility();

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) syncSpriteClips(form);
    return changed;
  };

  return {
    form,
    setState(patch) {
      applyStatePatch(state, patch);
      syncVisibility();
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressed(panel);
      syncVisibility();
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
