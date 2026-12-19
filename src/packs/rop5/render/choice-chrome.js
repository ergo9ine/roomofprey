// @ts-check
/** RoP5 choice-row chrome planner (`SET_32` plates, `SET_564` BackLog,
 *  `SET_5:0` question TalkBox, choice timer FX, and `SET_918`/`SET_1183`
 *  intuition badge).
 *
 * Pure op planning over canonical 960x640 design space. Extracted from
 * `popup-paint.js` with zero retained state and zero draw counters.
 *
 * @module render/rop5/choice-chrome
 */
import { ROP5_CHOICE_INFO_RECT } from '../ui/dialogue.js';
import { planRoP5ChoiceTimerFx } from './field.js';

const CHOICE_DATA = Object.freeze({
  pressedAnimate: 0,
  rest: 1,
  appear: 2,
  selected: 3,
  unselected: 4,
});

const CHOICE_PHASE_DATA = Object.freeze({
  appear: CHOICE_DATA.appear,
  in: CHOICE_DATA.appear,
  enter: CHOICE_DATA.appear,
  shimmer: CHOICE_DATA.rest,
  loop: CHOICE_DATA.rest,
  idle: CHOICE_DATA.rest,
  rest: CHOICE_DATA.rest,
  press: CHOICE_DATA.pressedAnimate,
  pressed: CHOICE_DATA.pressedAnimate,
  selected: CHOICE_DATA.selected,
  choose: CHOICE_DATA.selected,
  unselected: CHOICE_DATA.unselected,
  close: CHOICE_DATA.unselected,
  closing: CHOICE_DATA.unselected,
});

/** Shipped `SET_918:0` durations (30 cuts x 0, last cut 10; cycle 41). */
const INTUITION_BUTTON_DURATIONS = Object.freeze([...Array(30).fill(0), 10]);

/**
 * @param {any} choiceRows
 * @param {any} pressedIdx
 * @param {any} extraOptions
 * @returns {{ rows: any[] | null, options: Record<string, any> }}
 */
function choiceOptionsOf(choiceRows, pressedIdx, extraOptions) {
  if (Array.isArray(choiceRows)) {
    const options = { ...(extraOptions ?? {}) };
    if (Number.isInteger(pressedIdx)) options.pressedIdx = pressedIdx;
    else if (pressedIdx && typeof pressedIdx === 'object') Object.assign(options, pressedIdx);
    return { rows: choiceRows, options };
  }
  if (choiceRows && typeof choiceRows === 'object') {
    const options = { ...choiceRows, ...(extraOptions ?? {}) };
    const rows = Array.isArray(options.rows) ? options.rows : options.choiceRows;
    if (Number.isInteger(pressedIdx)) options.pressedIdx = pressedIdx;
    else if (pressedIdx && typeof pressedIdx === 'object') Object.assign(options, pressedIdx);
    return { rows: Array.isArray(rows) ? rows : null, options };
  }
  return { rows: null, options: {} };
}

/** @param {any} phase @returns {number | null} */
function choicePhaseData(phase) {
  if (typeof phase !== 'string') return null;
  const key = phase.trim().toLowerCase();
  return /** @type {Record<string, number>} */ (CHOICE_PHASE_DATA)[key] ?? null;
}

/** @param {Record<string, any>} options @param {number} idx @returns {any} */
function choiceRowAnimation(options, idx) {
  const anim = options.choiceAnim ?? options.anim ?? options.choiceAnimation ?? null;
  if (Array.isArray(anim)) return anim[idx] ?? null;
  if (!anim || typeof anim !== 'object') return anim;
  if (Array.isArray(anim.rows)) return anim.rows[idx] ?? null;
  if (Array.isArray(anim.states)) return anim.states[idx] ?? null;
  if (Array.isArray(anim.phases)) return anim.phases[idx] ?? null;
  const perRow = anim[idx] ?? anim[String(idx)];
  return perRow ?? anim;
}

/** @param {number | null} tick @param {any} fallback @returns {number} */
function choiceCutIdx(tick, fallback) {
  if (Number.isFinite(tick) && tick !== null && tick >= 0) return Math.trunc(tick);
  return Number.isInteger(fallback) && fallback >= 0 ? fallback : 0;
}

/** @param {any} row @param {Record<string, any>} options @param {number} idx @param {any} anim @param {any} phase @returns {number} */
function choiceFlagData(row, options, idx, anim, phase) {
  const pressedIdx = Number.isInteger(options.pressedIdx) ? options.pressedIdx : -1;
  const pressed = idx === pressedIdx || row?.pressed === true || anim?.pressed === true;
  if (pressed) return CHOICE_DATA.pressedAnimate;
  const closing = row?.closing === true || row?.close === true || anim?.closing === true
    || anim?.close === true || anim?.unselected === true || phase === 'close';
  if (closing) return CHOICE_DATA.unselected;
  const selected = row?.selected === true || anim?.selected === true || idx === options.selectedIdx;
  return selected ? CHOICE_DATA.selected : CHOICE_DATA.rest;
}

/** @param {any} row @param {Record<string, any>} options @param {number} idx @param {any} anim @param {any} phase @returns {number} */
function choiceDataIndex(row, options, idx, anim, phase) {
  const phaseData = choicePhaseData(phase);
  if (phaseData !== null) return phaseData;
  if (Number.isInteger(anim?.dataIdx)) return anim.dataIdx;
  if (Number.isInteger(anim)) return anim;
  return choiceFlagData(row, options, idx, anim, phase);
}

/** `SET_32:0` pressed-animation cut at `steps` ticks (29 cuts x 3 ticks, last cut 5 ticks; cycle 92). @param {number} steps @returns {number} */
function choicePressedCut(steps) {
  const s = Math.max(0, Math.trunc(steps) || 0) % 92;
  return s < 87 ? Math.floor(s / 3) : 29;
}

/** @param {any} row @param {Record<string, any>} options @param {number} idx @param {any} anim */
function choiceRowFlags(row, options, idx, anim) {
  const pressedIdx = Number.isInteger(options.pressedIdx) ? options.pressedIdx : -1;
  return {
    pressed: idx === pressedIdx || row?.pressed === true || anim?.pressed === true,
    closing: row?.closing === true || row?.close === true || anim?.closing === true
      || anim?.close === true || anim?.unselected === true,
    selected: row?.selected === true || anim?.selected === true || idx === options.selectedIdx,
  };
}

/** @param {number} dataIdx @param {number | null} tick @param {number} idx @param {number} stagger @param {any} rawCut @returns {number} */
function choiceSpriteCut(dataIdx, tick, idx, stagger, rawCut) {
  if (!Number.isFinite(tick) || tick === null) return choiceCutIdx(tick, rawCut);
  if (dataIdx === CHOICE_DATA.pressedAnimate) return choicePressedCut(tick);
  if (dataIdx === CHOICE_DATA.rest) return 0;
  if (dataIdx === CHOICE_DATA.appear) return Math.max(0, Math.min(11, tick - idx * stagger));
  return Math.max(0, Math.min(12, tick - 12 - idx * stagger));
}

/** @param {any} anim @param {Record<string, any>} options @returns {number | null} */
function choiceTickOf(anim, options) {
  if (Number.isFinite(anim?.tick)) return Math.trunc(anim.tick);
  if (Number.isFinite(options.tick)) return Math.trunc(options.tick);
  return null;
}

/** @param {any} row @param {Record<string, any>} options @param {number} idx @returns {{ dataIdx: number, cutIdx: number }} */
function choiceAnimationSprite(row, options, idx) {
  const anim = choiceRowAnimation(options, idx);
  // A per-row anim tick (e.g. ticks since that row was pressed) wins
  // over the frame-global tick, which would mis-cut the pressed leg.
  const tick = choiceTickOf(anim, options);
  const phase = anim?.phase ?? anim?.state ?? row?.phase ?? row?.state ?? null;
  const stagger = Number.isFinite(anim?.stagger) ? Math.trunc(anim.stagger) : 4;
  const flags = choiceRowFlags(row, options, idx, anim);
  // The appear leg (SET_32:2, 12 cuts) staggers 4 ticks per row; rows
  // settle to the rest plate (32:1) once their leg ends.
  const inAppear = !flags.pressed && !flags.closing && !flags.selected
    && tick !== null && tick < 12 + idx * stagger && !Number.isInteger(anim?.dataIdx);
  if (inAppear) {
    return { dataIdx: CHOICE_DATA.appear, cutIdx: Math.max(0, Math.min(11, tick - idx * stagger)) };
  }
  const dataIdx = choiceDataIndex(row, options, idx, anim, phase);
  return { dataIdx, cutIdx: choiceSpriteCut(dataIdx, tick, idx, stagger, anim?.cutIdx ?? row?.cutIdx) };
}

/** @param {number} width @param {any} row @param {number} idx @param {Record<string, any>} options */
function choiceRowOp(width, row, idx, options) {
  // Native plate anchor: the row container sits 11px above its text panel
  // (Form 18 reg 0 y=160 over reg 6 y=171), clipped to the surface width.
  const textY = row.text?.y ?? ((row.touch?.y ?? 171) + 6);
  const plateY = Math.round(textY - 11);
  const sprite = choiceAnimationSprite(row, options, idx);
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-chrome',
    x: Math.round((width - 1350) / 2) + 36,
    y: plateY,
    clip: { x: 0, y: plateY, w: width, h: 85 },
    sprite: { setNo: 32, dataIdx: sprite.dataIdx, cutIdx: sprite.cutIdx },
  };
}

/** @param {Record<string, any>} options @param {RegExp} pattern @returns {boolean} */
function isPressedName(options, pattern) {
  const name = options.pressedPanel ?? options.heldPanel ?? options.pressedButton ?? '';
  return typeof name === 'string' && pattern.test(name);
}

/** @param {Record<string, any>} options */
function choiceBackLogOp(options) {
  const pressed = options.backlogPressed === true || options.backLogPressed === true
    || isPressedName(options, /backlog/i);
  // Anchored on the native `_pnlInfoBut` touch rect (Form 18 reg 62 /
  // Form 19 reg 80, `1_17.bin`/`1_18.bin`): the SET_564 sprite rest/press
  // pair (datas 0/3) sits at the rect origin.
  const rect = ROP5_CHOICE_INFO_RECT;
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-backlog',
    x: rect.x,
    y: rect.y,
    rect,
    clip: { x: rect.x, y: rect.y, w: 143, h: 46 },
    sprite: { setNo: 564, dataIdx: pressed ? 3 : 0, cutIdx: 0 },
  };
}

/** @param {Record<string, any>} options @param {any[]} rows @returns {boolean} */
function choiceIntuitionShown(options, rows) {
  return options.intuition === true || options.showIntuition === true
    || options.intuitionVisible === true || typeof options.intuition === 'number'
    || rows.some((row) => row?.intuition === true || row?.showIntuition === true);
}

/**
 * Whether the choice timer chrome is active. An explicit inactive lane
 * (`choiceTimer: false/null`, `{active:false}`, `timerActive: false`)
 * turns it off; absent lanes keep the legacy always-planned timer the
 * static select probes draw.
 * @param {Record<string, any>} options
 * @returns {boolean}
 */
function choiceTimerActive(options) {
  if (options.timerActive === false || options.choiceTimerActive === false) return false;
  if (options.timerActive === true || options.choiceTimerActive === true) return true;
  const timer = options.choiceTimer;
  if (timer === false || timer === null) return false;
  if (timer && typeof timer === 'object'
    && (timer.active === false || timer.on === false || timer.show === false || timer.enabled === false)) {
    return false;
  }
  return true;
}

/** Intuition item count for the `DrawIntuitionItemCount` digit lane. @param {Record<string, any>} options @returns {number | null} */
function choiceIntuitionCount(options) {
  const lanes = [
    options.intuitionCount, options.intuNum, options.intuitionNum,
    typeof options.intuition === 'number' ? options.intuition : null,
    options.vmView?.intuition, options.vmView?.intuNum,
  ];
  for (const value of lanes) {
    if (Number.isFinite(value)) return Math.trunc(value);
  }
  return null;
}

/** @param {number} step @returns {number} */
function intuitionButtonCut(step) {
  const cycle = INTUITION_BUTTON_DURATIONS.reduce((sum, d) => sum + d + 1, 0);
  let pos = ((Math.trunc(step) % cycle) + cycle) % cycle;
  for (let i = 0; i < INTUITION_BUTTON_DURATIONS.length; i += 1) {
    const span = INTUITION_BUTTON_DURATIONS[i] + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

/**
 * `DrawIntuitionItemCount` digits + `+` glyph for the no-timer intuition
 * variant: SET_1183 crops (19x27) centred in the 38px count box at
 * (900, countY), clamped at 99 with the image-10 glyph past the run.
 * @param {Record<string, any>} options
 * @param {boolean} three
 * @returns {any[]}
 */
function choiceIntuitionDigitOps(options, three) {
  const count = choiceIntuitionCount(options);
  if (count === null || count <= 0) return [];
  const countY = three ? 79 : 99;
  const boxX = 900;
  const value = Math.min(99, count);
  const text = String(value);
  const totalW = text.length * 19;
  const startX = boxX + Math.trunc((38 - totalW) / 2);
  /** @type {any[]} */
  const ops = [];
  if (count > 99) {
    ops.push({
      kind: 'blit',
      stage: 'uiOverlay',
      role: 'choice-intuition-plus',
      el: {
        setNo: 1183, imgNo: 10, box: { x: startX + totalW + 1, y: countY }, align: 9,
        fx: {
          flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, blend: null, gray: 0, tintColor: null, transforms: [],
        },
      },
    });
  }
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    ops.push({
      kind: 'clip',
      stage: 'uiOverlay',
      role: 'choice-intuition-digit',
      el: {
        setNo: 1183, imgNo: 9, sx: digit * 19, sy: 0, sw: 19, sh: 27,
        box: { x: startX + i * 19, y: countY },
      },
    });
  }
  return ops;
}

/**
 * Native select intuition cluster (Forms 18/19 regs 33..46 / 71..82):
 * the 918:12 icon plate, one 918:2 button per answer row (op origin at
 * the row panel, part offset +52/+46), and the 918:15 count plate.
 * Anchors shift 20px up on the three-row form.
 * @param {Record<string, any>} options
 * @param {any[]} rows
 * @returns {any[]}
 */
function choiceIntuitionOps(options, rows) {
  if (!choiceIntuitionShown(options, rows)) return [];
  const three = rows.length >= 3;
  const iconY = three ? 70 : 90;
  const plateY = three ? 117 : 137;
  const buttonOrigins = three ? [94, 174, 255] : [113, 199];
  // No-timer intuition variant: the settled 918:10 icon, the clamped
  // 1183 count digits, animated 918:0 row buttons and the 918:13 plate
  // (the timed variant keeps 918:12/2/15).
  const noTimer = !choiceTimerActive(options);
  /** @type {any[]} */
  const ops = [{
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition-icon',
    x: 849,
    y: iconY,
    clip: { x: 849, y: iconY, w: 56, h: 47 },
    sprite: { setNo: 918, dataIdx: noTimer ? 10 : 12, cutIdx: 0 },
  }];
  if (noTimer) ops.push(...choiceIntuitionDigitOps(options, three));
  const buttonStep = Number.isFinite(options.intuitionTick) ? options.intuitionTick : options.tick;
  const buttonCut = noTimer ? intuitionButtonCut(Number.isFinite(buttonStep) ? buttonStep : 0) : 0;
  rows.forEach((_row, idx) => {
    const oy = buttonOrigins[idx] ?? 113;
    ops.push({
      kind: 'sprite',
      stage: 'uiOverlay',
      role: 'choice-intuition',
      x: 826,
      y: oy,
      clip: { x: 826, y: oy, w: 134, h: 180 },
      sprite: { setNo: 918, dataIdx: noTimer ? 0 : 2, cutIdx: buttonCut },
    });
  });
  ops.push({
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-intuition-count',
    x: 879,
    y: plateY,
    clip: { x: 879, y: plateY, w: 81, h: 24 },
    sprite: { setNo: 918, dataIdx: noTimer ? 13 : 15, cutIdx: 0 },
  });
  return ops;
}

/** Question TalkBox (`5:0` big box at y=395, settled cut after the 6-tick open leg). @param {number} width @param {Record<string, any>} options */
function choiceTalkBoxOp(width, options) {
  const tick = Number.isFinite(options.tick) ? Math.max(0, Math.trunc(options.tick)) : 0;
  const idle = Math.max(0, tick - 6);
  const rest = idle % 65;
  const cutIdx = rest <= 30 ? 0 : Math.min(34, rest - 30);
  return {
    kind: 'sprite',
    stage: 'uiOverlay',
    role: 'choice-talk-box',
    x: 0,
    y: 395,
    clip: { x: 0, y: 395, w: width, h: 245 },
    sprite: { setNo: 5, dataIdx: 0, cutIdx, tick },
  };
}

/** Choice timer (11:0 sprite + 656 digits) via the shared field timer plan. @param {number} width @param {Record<string, any>} options @returns {any[]} */
function choiceTimerChromeOps(width, options) {
  if (!choiceTimerActive(options)) return [];
  const tick = Number.isFinite(options.tick) ? Math.trunc(options.tick) : 0;
  const timer = options.choiceTimer ?? { remainingMs: 0, motion: { action: 0 }, cutIdx: 0, tick };
  return planRoP5ChoiceTimerFx(timer, null, width, tick);
}

/**
 * Native choice-row chrome: SET_32 plates (`1_17.bin`/`1_18.bin`, appear 2 ->
 * shimmer 0 -> press 1 -> selected 3 / unselected 4) at the native `baseY-9`
 * anchor, plus the top-left SET_564 BackLog control and optional SET_918
 * intuition badge.
 * @param {number} W surface width (960 design space)
 * @param {any} choiceRows rows carrying `touch`/`text` rects
 * @param {number|object} [pressedIdx] pressed row index (or options object)
 * @param {object} [extraOptions] animation/backlog/intuition options
 * @returns {any[]} sprite ops for the `uiOverlay` stage
 */
export function planRoP5ChoiceChromeOps(W, choiceRows, pressedIdx = -1, extraOptions = {}) {
  const width = Number.isFinite(W) && W > 0 ? W : 960;
  const { rows, options } = choiceOptionsOf(choiceRows, pressedIdx, extraOptions);
  if (!rows) return [];
  const liveRows = rows.filter(Boolean);
  /** @type {any[]} */
  const ops = liveRows.map((row, idx) => choiceRowOp(width, row, idx, options));
  ops.push(choiceBackLogOp(options));
  ops.push(choiceTalkBoxOp(width, options));
  ops.push(...choiceTimerChromeOps(width, options));
  ops.push(...choiceIntuitionOps(options, liveRows));
  return ops;
}
