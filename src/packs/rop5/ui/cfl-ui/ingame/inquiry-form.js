// @ts-check
/** RoP5 `cfl-ui` in-game Investigation adapter: Inquiry (Form 31, `1_30.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cBaseFormInquiry`:
 * - Settled default (`phase: 'answer'`, no active gauges/timer) hides the top
 *   bar, gauges, timer, faces, nameplates, intuition cluster, start intro, and
 *   verdict bursts, leaving the native 10-op frame: `564:0` info card, `201:3`
 *   bottom bar, `201:10` right arrow, Slot-0 statement text, `201:14` quest
 *   plate, and Slot-0 `#ffffff`/`#0d89b9` quest button caption.
 * - All appear -> idle transitions advance strictly through `SPRITE_END` and
 *   `processTick` (zero hardcoded `cutIdx` overrides).
 * - Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/ingame/inquiry-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { ROP5_INQUIRY_NATIVE } from '../../inquiry.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const DEFAULT_STATEMENT = '친구와 같이 길 저쪽으로 가고 있었습니다.';
const DEFAULT_ANSWER_LABEL = '추궁하기';
const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_OUTLINE_COLOR = '#000000';
const QUEST_OUTLINE_COLOR = '#0d89b9';

/** Native `questTextRect` anchor box from `ROP5_INQUIRY_NATIVE` (centre 480, 406). */
const QUEST_TEXT_BASE = Object.freeze({ x: 380, y: 392, w: 201, h: 28 });

const TIMER_DIGIT_SET = 658;
const TIMER_DIGIT_W = 22;
const TIMER_DIGIT_H = 30;
const TIMER_PAIR_STEP = 48;
const TIMER_DIGIT_STEP = 21;
const TIMER_DIVISORS = Object.freeze([60000, 1000, 10]);

/** Form 31 (`1_30.bin`) register map matching `ROP5_INQUIRY_WIRING`. */
const REGS = Object.freeze({
  cusBefDraw: 0,
  cusCharDraw: 1,
  topBarPanel: 2,
  topBar: Object.freeze({ idle: 3, appear: 4, close: 5 }),
  timerOuter: 6,
  timerNum: 7,
  leftGaugeOuter: 8,
  leftGauge: 9,
  rightGaugeOuter: 11,
  rightGauge: 12,
  leftFace: 14,
  rightFace: 15,
  leftName: 16,
  rightName: 17,
  leftProp: 18,
  rightProp: 19,
  info: Object.freeze({ idle: 20, appear: 21, close: 22, pressed: 23 }),
  mainContainer: 24,
  bottomBar: Object.freeze({ idle: 25, appear: 26, close: 27 }),
  leftArrow: Object.freeze({ idle: 28, appear: 29, close: 30, pressed: 31 }),
  rightArrow: Object.freeze({ idle: 32, appear: 33, close: 34, pressed: 35 }),
  talkBox: 36,
  answerDots: 37,
  quest: Object.freeze({ idle: 54, appear: 55, close: 56, pressed: 57 }),
  questTxt: 58,
  intuPlate: Object.freeze({ idle: 59, appear: 60, close: 61, pressed: 62 }),
  intuIcon: Object.freeze({ idle: 63, appear: 64, close: 65, pressed: 66 }),
  intuExtra: Object.freeze([67, 68, 69, 70, 71, 72]),
  intuBadge: Object.freeze({ idle: 73, appear: 74, close: 75 }),
  intuNum: 76,
  startContainer: 77,
  startBand: Object.freeze({ idle: 78, appear: 79, close: 80 }),
  startHairline: 81,
  startPlate: Object.freeze({ idle: 82, appear: 83, close: 84 }),
  startTxt: 85,
  verdictContainer: 86,
  touchAll: 87,
  touchPrev: 88,
  touchNext: 89,
  touchQuest: 90,
  touchInfo: 91,
  touchIntu: 92,
});

const APPEAR_PAIRS = Object.freeze([
  Object.freeze([REGS.topBar.appear, REGS.topBar.idle]),
  Object.freeze([REGS.info.appear, REGS.info.idle]),
  Object.freeze([REGS.bottomBar.appear, REGS.bottomBar.idle]),
  Object.freeze([REGS.leftArrow.appear, REGS.leftArrow.idle]),
  Object.freeze([REGS.rightArrow.appear, REGS.rightArrow.idle]),
  Object.freeze([REGS.quest.appear, REGS.quest.idle]),
  Object.freeze([REGS.intuPlate.appear, REGS.intuPlate.idle]),
  Object.freeze([REGS.intuIcon.appear, REGS.intuIcon.idle]),
  Object.freeze([REGS.intuBadge.appear, REGS.intuBadge.idle]),
  Object.freeze([REGS.startBand.appear, REGS.startBand.idle]),
  Object.freeze([REGS.startPlate.appear, REGS.startPlate.idle]),
]);

const VALID_PHASES = new Set(['start', 'title', 'answer', 'verdict', 'confirm', 'closing', 'done']);

const PRESSED_ALIASES = Object.freeze({
  pnlLBut: 'pnlLBut',
  prev: 'pnlLBut',
  left: 'pnlLBut',
  pnlRBut: 'pnlRBut',
  next: 'pnlRBut',
  right: 'pnlRBut',
  pnlQuestBut: 'pnlQuestBut',
  quest: 'pnlQuestBut',
  submit: 'pnlQuestBut',
  pnlInfoBut: 'pnlInfoBut',
  info: 'pnlInfoBut',
  pnlIntuBut: 'pnlIntuBut',
  intu: 'pnlIntuBut',
  intuition: 'pnlIntuBut',
});

/** @param {any} value @returns {string} */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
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
  if (typeof value !== 'string') return 'answer';
  const key = value.trim().toLowerCase();
  if (key === 'title') return 'start';
  return VALID_PHASES.has(key) ? key : 'answer';
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim();
  return PRESSED_ALIASES[key] ?? PRESSED_ALIASES[key.toLowerCase()] ?? null;
}

/** @param {any} value @returns {number | null} */
function normalizePositiveOrNull(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @returns {number[] | null} */
function normalizeGauges(value) {
  if (!Array.isArray(value)) return null;
  const g0 = Number.isFinite(value[0]) ? Math.max(0, Math.min(10, Math.trunc(value[0]))) : 0;
  const g1 = Number.isFinite(value[1]) ? Math.max(0, Math.min(10, Math.trunc(value[1]))) : 0;
  return [g0, g1];
}

/** @param {any} raw @returns {number | null} */
function normalizeTimerMs(raw) {
  if (raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : 0;
}

/**
 * Parse `\x07<digit>` / `\x0b` inline colour tags into canonical `styledRuns`.
 * @param {string} text
 * @returns {Array<{ colorIndex: number | null, text: string }>}
 */
function parseStyledRuns(text) {
  const raw = String(text ?? '');
  /** @type {Array<{ colorIndex: number | null, text: string }>} */
  const out = [];
  /** @type {Array<number | null>} */
  const stack = [];
  /** @type {number | null} */
  let colorIndex = null;
  let cur = '';
  const flush = () => {
    if (cur === '') return;
    const last = out[out.length - 1];
    if (last && last.colorIndex === colorIndex) last.text += cur;
    else out.push({ colorIndex, text: cur });
    cur = '';
  };
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\u0007') {
      const next = raw[i + 1];
      if (next !== undefined && next >= '0' && next <= '9') {
        flush();
        stack.push(colorIndex);
        colorIndex = Number(next);
        i += 1;
      }
      continue;
    }
    if (ch === '\u000b') {
      flush();
      colorIndex = stack.length > 0 ? (stack.pop() ?? null) : null;
      continue;
    }
    cur += ch;
  }
  flush();
  return out;
}

/** @param {any} o @returns {any} */
function initialTextState(o) {
  const rawStatement = o.statement ?? o.question ?? o.text;
  return {
    statement: rawStatement !== undefined ? textOf(rawStatement) : DEFAULT_STATEMENT,
    answerLabel: o.answerLabel !== undefined ? textOf(o.answerLabel) : DEFAULT_ANSWER_LABEL,
    answerText: textOf(o.answerText ?? ''),
    startText: o.startText !== undefined ? textOf(o.startText) : textOf(o.titleText ?? ''),
  };
}

/** @param {any} o @returns {any} */
function initialTimingState(o) {
  const timerMs = o.timerMs !== undefined
    ? normalizeTimerMs(o.timerMs)
    : (Number.isFinite(o.timerSec) ? normalizeTimerMs(Math.round(o.timerSec * 1000)) : null);
  return {
    gauges: normalizeGauges(o.gauges),
    timerSec: Number.isFinite(o.timerSec) ? Math.max(0, Math.trunc(o.timerSec)) : null,
    timerMs,
    showTopBar: typeof o.showTopBar === 'boolean' ? o.showTopBar : null,
    intuitionCount: normalizePositiveOrNull(o.intuitionCount ?? o.intu),
    showIntuition: typeof o.showIntuition === 'boolean' ? o.showIntuition : null,
  };
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const answers = Array.isArray(o.answers) ? [...o.answers] : [];
  return {
    phase: normalizePhase(o.phase ?? o.stage ?? 'answer'),
    mode: typeof o.mode === 'string' && o.mode !== '' ? o.mode : 'statement',
    ...initialTextState(o),
    answers,
    cursor: Number.isInteger(o.cursor) ? Math.max(0, o.cursor) : 0,
    count: Number.isInteger(o.count) ? Math.max(0, o.count) : answers.length,
    ...initialTimingState(o),
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function patchTextState(state, patch) {
  if ('statement' in patch || 'question' in patch || 'text' in patch) {
    state.statement = textOf(patch.statement ?? patch.question ?? patch.text);
  }
  if ('answerLabel' in patch) state.answerLabel = textOf(patch.answerLabel);
  if ('answerText' in patch) state.answerText = textOf(patch.answerText);
  if ('startText' in patch || 'titleText' in patch) {
    state.startText = textOf(patch.startText ?? patch.titleText);
  }
}

/** @param {any} state @param {any} patch */
function patchSelectionState(state, patch) {
  if ('answers' in patch) {
    state.answers = Array.isArray(patch.answers) ? [...patch.answers] : [];
    if (!('count' in patch)) state.count = state.answers.length;
  }
  if ('count' in patch && Number.isInteger(patch.count)) state.count = Math.max(0, patch.count);
  if ('cursor' in patch && Number.isInteger(patch.cursor)) state.cursor = Math.max(0, patch.cursor);
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** @param {any} state @param {any} patch */
function patchTimingState(state, patch) {
  if ('gauges' in patch) state.gauges = normalizeGauges(patch.gauges);
  if ('timerSec' in patch) {
    state.timerSec = Number.isFinite(patch.timerSec) ? Math.max(0, Math.trunc(patch.timerSec)) : null;
    if (!('timerMs' in patch)) {
      state.timerMs = state.timerSec !== null ? state.timerSec * 1000 : null;
    }
  }
  if ('timerMs' in patch) state.timerMs = normalizeTimerMs(patch.timerMs);
  if ('showTopBar' in patch) state.showTopBar = typeof patch.showTopBar === 'boolean' ? patch.showTopBar : null;
  if ('intuitionCount' in patch || 'intu' in patch) {
    state.intuitionCount = normalizePositiveOrNull(patch.intuitionCount ?? patch.intu);
  }
  if ('showIntuition' in patch) {
    state.showIntuition = typeof patch.showIntuition === 'boolean' ? patch.showIntuition : null;
  }
}

/** @param {any} state @param {any} patch */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch || 'stage' in patch) state.phase = normalizePhase(patch.phase ?? patch.stage);
  if ('mode' in patch) state.mode = typeof patch.mode === 'string' && patch.mode !== '' ? patch.mode : 'statement';
  patchTextState(state, patch);
  patchSelectionState(state, patch);
  patchTimingState(state, patch);
}

/** @param {any} state @returns {boolean} */
function isTimerActive(state) {
  if (state.timerSec !== null && state.timerSec > 0) return true;
  return state.timerMs !== null && state.timerMs > 0;
}

/** @param {any} state @returns {boolean} */
function isTopBarShown(state) {
  if (state.showTopBar !== null) return state.showTopBar;
  if (isTimerActive(state)) return true;
  if (state.phase === 'start' && Array.isArray(state.gauges)) {
    return state.gauges.some((/** @type {number} */ v) => v > 0);
  }
  return false;
}

/** @param {any} state @returns {boolean} */
function isIntuitionShown(state) {
  if (state.showIntuition === false) return false;
  if (state.intuitionCount !== null) return state.intuitionCount > 0;
  return state.showIntuition === true;
}

/** @param {any} state @returns {string} */
function resolveQuestCaption(state) {
  const isAnsMode = typeof state.mode === 'string' && state.mode.toLowerCase().includes('answer');
  if (isAnsMode && Array.isArray(state.answers)) {
    const entry = state.answers[state.cursor];
    const label = typeof entry === 'string' ? entry : textOf(entry?.text ?? entry?.label ?? '');
    if (label && label !== '질문 선택') return label;
  }
  return state.answerLabel;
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

/** Hide or show top bar, timer, gauges, faces, names, and props. */
function syncTopHud(form, state, appearDone) {
  const topShown = isTopBarShown(state) && state.phase !== 'closing' && state.phase !== 'done';
  setHidden(form.controlByReg(REGS.cusBefDraw), state.phase !== 'start');
  setHidden(form.controlByReg(REGS.cusCharDraw), true);
  setHidden(form.controlByReg(REGS.topBarPanel), !topShown);
  syncSpriteGroup(form, REGS.topBar, topShown, false, appearDone);
  const timerOn = topShown && isTimerActive(state);
  setHidden(form.controlByReg(REGS.timerOuter), !timerOn);
  setHidden(form.controlByReg(REGS.timerNum), !timerOn);
  const hasGauges = topShown && Boolean(state.gauges?.length);
  for (const reg of [REGS.leftGaugeOuter, REGS.leftGauge, REGS.rightGaugeOuter, REGS.rightGauge]) {
    setHidden(form.controlByReg(reg), !hasGauges);
  }
  for (const reg of [REGS.leftFace, REGS.rightFace, REGS.leftName, REGS.rightName]) {
    setHidden(form.controlByReg(reg), !topShown);
  }
  for (const reg of [REGS.leftProp, REGS.rightProp]) setHidden(form.controlByReg(reg), true);
}

/** Sync main answer/statement cluster, arrows, quest button, and intuition chrome. */
function syncMainCluster(form, state, appearDone) {
  const phase = state.phase;
  const isAnswer = phase === 'answer' || phase === 'verdict';
  const isMain = isAnswer || phase === 'confirm';
  const infoShown = isAnswer || phase === 'confirm';
  setHidden(form.controlByReg(REGS.touchAll), phase !== 'start');
  setHidden(form.controlByReg(REGS.touchQuest), !isAnswer);
  setHidden(form.controlByReg(REGS.touchInfo), !infoShown);
  syncSpriteGroup(form, REGS.info, infoShown, state.pressedPanel === 'pnlInfoBut', appearDone);
  setHidden(form.controlByReg(REGS.mainContainer), !isMain);
  syncSpriteGroup(form, REGS.bottomBar, isMain, false, appearDone);
  const leftShown = isAnswer && state.cursor > 0;
  const rightShown = (isAnswer || phase === 'confirm') && (state.count === 0 || state.cursor < state.count - 1);
  syncSpriteGroup(form, REGS.leftArrow, leftShown, state.pressedPanel === 'pnlLBut', appearDone);
  syncSpriteGroup(form, REGS.rightArrow, rightShown, state.pressedPanel === 'pnlRBut', appearDone);
  setHidden(form.controlByReg(REGS.talkBox), !isMain || state.statement === '');
  setHidden(form.controlByReg(REGS.answerDots), true);
  syncSpriteGroup(form, REGS.quest, isAnswer, state.pressedPanel === 'pnlQuestBut', appearDone);
  setHidden(form.controlByReg(REGS.questTxt), !isAnswer);

  const intuShown = isAnswer && isIntuitionShown(state);
  const intuPressed = state.pressedPanel === 'pnlIntuBut';
  syncSpriteGroup(form, REGS.intuPlate, intuShown, intuPressed, appearDone);
  syncSpriteGroup(form, REGS.intuIcon, intuShown, intuPressed, appearDone);
  for (const reg of REGS.intuExtra) setHidden(form.controlByReg(reg), true);
  syncSpriteGroup(form, REGS.intuBadge, intuShown, false, appearDone);
  setHidden(form.controlByReg(REGS.intuNum), !intuShown || !(state.intuitionCount > 0));
}

/** Sync start intro overlay and verdict burst container. */
function syncStartAndVerdict(form, state, appearDone) {
  const isStart = state.phase === 'start';
  setHidden(form.controlByReg(REGS.startContainer), !isStart);
  syncSpriteGroup(form, REGS.startBand, isStart, false, appearDone);
  setHidden(form.controlByReg(REGS.startHairline), !isStart);
  syncSpriteGroup(form, REGS.startPlate, isStart, false, appearDone);
  setHidden(form.controlByReg(REGS.startTxt), !isStart || state.startText === '');
  setHidden(form.controlByReg(REGS.verdictContainer), true);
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
      alpha: spec.alpha01 ?? 1,
      align: spec.align,
      valign: spec.valign,
      wrap: spec.wrap === true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? 31,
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
    alpha: cflUiAlphaByte(spec.alpha01 ?? 1),
    blend: cflUiBlendMode(null),
    clip,
    wrappedLines: [...wrappedLines],
    styledRuns: parseStyledRuns(spec.text),
  });
}

/** Emit `SET_658` countdown digit pairs when timer is active. */
function paintTile(arg, setNo, imgNo, srcRect, box, flip = false) {
  const image = arg.assets?.imageAt?.(setNo, imgNo);
  const [x, y, w, h] = box;
  const ctx = arg.ctx;
  if (image?.drawable && ctx?.drawImage) {
    if (flip && ctx.save && ctx.restore && ctx.translate && ctx.scale) {
      ctx.save();
      try {
        ctx.translate(x + w, y);
        ctx.scale(-1, 1);
        ctx.drawImage(image.drawable, ...srcRect, 0, 0, w, h);
      } finally {
        ctx.restore();
      }
    } else {
      ctx.drawImage(image.drawable, ...srcRect, x, y, w, h);
    }
  }
  arg.traceSink?.({
    kind: 'image', formId: arg.form.formId, setNo, imgNo, srcRect,
    role: setNo === TIMER_DIGIT_SET ? 'inquiry-timer-digit' : 'inquiry-portrait',
    panel: setNo === TIMER_DIGIT_SET ? 'pnlTimerNum' : arg.sender.name,
    x, y, w, h, alpha: cflUiAlphaByte(1), blend: cflUiBlendMode(null), flip,
    clip: cflUiClipRect(arg.clip ?? arg.sender, arg.form),
  });
}

function emitTimerDigits(arg, form, state) {
  if (!isTopBarShown(state) || !isTimerActive(state)) return;
  const rawMs = state.timerMs ?? (state.timerSec ?? 0) * 1000;
  let value = Math.max(0, Math.trunc(rawMs));
  const digits = [];
  for (const div of TIMER_DIVISORS) {
    const group = value > div ? Math.floor(value / div) : 0;
    value -= group * div;
    const tens = group > 9 ? Math.floor(group / 10) : 0;
    digits.push(tens, group - tens * 10);
  }
  const view = viewSize(form);
  const sx = view.width / 960;
  const sy = view.height / 640;
  for (let pair = 0; pair < 3; pair += 1) {
    for (let slot = 0; slot < 2; slot += 1) {
      const digit = digits[pair * 2 + slot];
      const src = [digit * TIMER_DIGIT_W, 0, TIMER_DIGIT_W, TIMER_DIGIT_H];
      paintTile(arg, TIMER_DIGIT_SET, 0, src, [
        Math.round((433 + pair * TIMER_PAIR_STEP + slot * TIMER_DIGIT_STEP) * sx),
        Math.round(13 * sy), Math.round(TIMER_DIGIT_W * sx), Math.round(TIMER_DIGIT_H * sy),
      ]);
    }
  }
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire all Form 31 release-inside keypress callbacks. */
function wireInputHandlers(form, o) {
  const routes = [
    [REGS.touchAll, 'pnlAllTouch', o.onAllTouch],
    [REGS.touchPrev, 'pnlLBut', o.onPrev],
    [REGS.touchNext, 'pnlRBut', o.onNext],
    [REGS.touchQuest, 'pnlQuestBut', o.onSubmit],
    [REGS.touchInfo, 'pnlInfoBut', o.onInfo],
    [REGS.touchIntu, 'pnlIntuBut', o.onIntuition],
  ];
  for (const [reg, panel, cb] of routes) {
    wireKeypress(form, reg, (arg) => {
      if (typeof cb === 'function') cb({ ...arg, panel, regIndex: reg });
    });
  }
}

/** Wire appear -> idle `SPRITE_END` transitions (zero hardcoded cutIdx). */
function wireAppearHandlers(form, appearDone, isActiveFor) {
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (isActiveFor(appearReg)) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** @param {any} state @param {number} appearReg @returns {boolean} */
function isMainAppearActive(state, appearReg) {
  const isAnswer = state.phase === 'answer' || state.phase === 'verdict';
  const isMain = isAnswer || state.phase === 'confirm';
  if (appearReg === REGS.info.appear) return isMain && state.pressedPanel !== 'pnlInfoBut';
  if (appearReg === REGS.bottomBar.appear) return isMain;
  if (appearReg === REGS.leftArrow.appear) return isAnswer && state.cursor > 0 && state.pressedPanel !== 'pnlLBut';
  if (appearReg === REGS.rightArrow.appear) {
    return isMain && (state.count === 0 || state.cursor < state.count - 1) && state.pressedPanel !== 'pnlRBut';
  }
  if (appearReg === REGS.quest.appear) return isAnswer && state.pressedPanel !== 'pnlQuestBut';
  return false;
}

/** Check whether an appear leg's rest partner should activate on `SPRITE_END`. */
function isAppearPartnerActive(state, appearReg) {
  const phase = state.phase;
  const isAnswer = phase === 'answer' || phase === 'verdict';
  if (appearReg === REGS.topBar.appear) return isTopBarShown(state) && phase !== 'closing' && phase !== 'done';
  if (appearReg === REGS.intuPlate.appear || appearReg === REGS.intuIcon.appear) {
    return isAnswer && isIntuitionShown(state) && state.pressedPanel !== 'pnlIntuBut';
  }
  if (appearReg === REGS.intuBadge.appear) return isAnswer && isIntuitionShown(state);
  if (appearReg === REGS.startBand.appear || appearReg === REGS.startPlate.appear) return phase === 'start';
  return isMainAppearActive(state, appearReg);
}

/** Wire pure stage-1 draw hooks for statement, quest button label, start text, and timer. */
function wireDrawHandlers(form, state, portraits) {
  form.setEventHandler(REGS.cusBefDraw, CFL_UI_EVENT.DRAW, (arg) => {
    if (arg.stage !== 0 || state.phase !== 'start') return false;
    const { width, height } = viewSize(form);
    const color = '#' + (ROP5_INQUIRY_NATIVE.verdictFlash & 0xffffff).toString(16).padStart(6, '0');
    const box = [0, 0, width, height];
    if (arg.ctx?.fillRect && arg.ctx.save && arg.ctx.restore) {
      arg.ctx.save();
      arg.ctx.fillStyle = color;
      arg.ctx.globalAlpha = 0.5;
      arg.ctx.fillRect(...box);
      arg.ctx.restore();
    }
    arg.traceSink?.({ kind: 'rect', formId: form.formId, box, color, alpha: cflUiAlphaByte(0.5),
      blend: cflUiBlendMode(null), clip: [...box] });
    return true;
  });
  const panels = [REGS.leftFace, REGS.rightFace, REGS.leftName, REGS.rightName];
  panels.forEach((reg, i) => {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (arg) => {
      if (arg.stage !== 1 || !isTopBarShown(state)) return false;
      const { x, y, w, h } = arg.sender.rect;
      const set = portraits?.[i % 2] ?? 278;
      const image = i < 2 ? 0 : 1;
      const tile = arg.assets?.imageAt?.(set, image);
      paintTile(arg, set, image, [0, 0, tile?.w ?? w, tile?.h ?? h], [x, y, w, h], i === 1);
      return false;
    });
  });
  form.setEventHandler(REGS.talkBox, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.statement === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 120, y: 505, w: 720, h: 95 };
    emitTextOp(arg, {
      role: 'inquiry-statement',
      panel: 'pnlTalkBox',
      text: state.statement,
      anchorBox: [r.x, r.y, r.w, font.height],
      align: 'left',
      valign: 'top',
      font,
      fill: DEFAULT_TEXT_COLOR,
      outline: DEFAULT_OUTLINE_COLOR,
      wrap: false,
    });
    if (state.answerText) {
      // Keep the action on the button. The witness's answer is the second
      // part of the talk panel and changes when the player steps the cursor.
      const answerFont = rop5FontSlot(1);
      emitTextOp(arg, {
        role: 'inquiry-answer', panel: 'pnlTalkBox', text: state.answerText,
        anchorBox: [r.x, r.y + font.height, r.w, answerFont.height * 2],
        align: 'left', valign: 'top', font: answerFont,
        fill: '#ffdb90', outline: DEFAULT_OUTLINE_COLOR, wrap: true,
      });
    }
    return false;
  });

  form.setEventHandler(REGS.questTxt, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const caption = resolveQuestCaption(state);
    if (caption === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const sx = view.width / 960;
    const sy = view.height / 640;
    const anchorX = Math.trunc((QUEST_TEXT_BASE.x + QUEST_TEXT_BASE.w / 2) * sx);
    const anchorY = Math.round((QUEST_TEXT_BASE.y + QUEST_TEXT_BASE.h / 2) * sy);
    const boxW = Math.max(1, Math.round(QUEST_TEXT_BASE.w * sx));
    emitTextOp(arg, {
      role: 'inquiry-answer-label',
      panel: 'pnlQuestButTxt',
      text: caption,
      anchorBox: [anchorX, anchorY, boxW, font.height],
      align: 'center',
      valign: 'middle',
      font,
      fill: DEFAULT_TEXT_COLOR,
      outline: QUEST_OUTLINE_COLOR,
      wrap: false,
    });
    return false;
  });

  form.setEventHandler(REGS.startTxt, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.startText === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 0, y: 291, w: 960, h: 100 };
    emitTextOp(arg, {
      role: 'inquiry-start-text',
      panel: 'pnlStart_Text',
      text: state.startText,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y, r.w, font.height],
      align: 'center',
      valign: 'top',
      font,
      fill: DEFAULT_TEXT_COLOR,
      outline: DEFAULT_OUTLINE_COLOR,
      wrap: false,
    });
    return false;
  });

  form.setEventHandler(REGS.timerNum, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitTimerDigits(arg, form, state);
    return false;
  });
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    mode: state.mode,
    statement: state.statement,
    answerLabel: state.answerLabel,
    startText: state.startText,
    answers: [...state.answers],
    cursor: state.cursor,
    count: state.count,
    gauges: state.gauges ? [...state.gauges] : null,
    timerSec: state.timerSec,
    timerMs: state.timerMs,
    showTopBar: state.showTopBar,
    intuitionCount: state.intuitionCount,
    showIntuition: state.showIntuition,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create an in-game Inquiry adapter (Form 31, `1_30.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_30.bin`
 * @param {{
 *   surface?: any,
 *   statement?: string,
 *   question?: string,
 *   text?: string,
 *   answerLabel?: string,
 *   startText?: string,
 *   titleText?: string,
 *   phase?: string,
 *   stage?: string,
 *   mode?: string,
 *   answers?: any[],
 *   cursor?: number,
 *   count?: number,
 *   gauges?: number[] | null,
 *   portraits?: number[],
 *   timerSec?: number | null,
 *   timerMs?: number | null,
 *   showTopBar?: boolean | null,
 *   intuitionCount?: number | null,
 *   intu?: number | null,
 *   showIntuition?: boolean | null,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   onPrev?: ((arg: any) => void) | null,
 *   onNext?: ((arg: any) => void) | null,
 *   onSubmit?: ((arg: any) => void) | null,
 *   onInfo?: ((arg: any) => void) | null,
 *   onIntuition?: ((arg: any) => void) | null,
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
export function createCflUiInquiryForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();

  const syncVisibility = () => {
    syncTopHud(form, state, appearDone);
    syncMainCluster(form, state, appearDone);
    syncStartAndVerdict(form, state, appearDone);
  };

  syncSpriteClips(form);
  wireInputHandlers(form, o);
  wireAppearHandlers(form, appearDone, (appearReg) => isAppearPartnerActive(state, appearReg));
  wireDrawHandlers(form, state, o.portraits);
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
