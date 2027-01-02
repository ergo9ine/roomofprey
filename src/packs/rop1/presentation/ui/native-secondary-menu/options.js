// @ts-check
import { LOGICAL_WIDTH, LOGICAL_HEIGHT, pointInRect, isCancelTouch } from './shared.js';
import { withRevision, withOwner } from './owner.js';

// ---------------------------------------------------------------------------
// 3. Options: five rows, immediate apply, commit-on-back
// ---------------------------------------------------------------------------

export const OPTION_FPS = Object.freeze([6, 10, 14, 18, 22]);

export const OPTION_DEFAULTS = Object.freeze([5, 0, 0, 3, 0]);

export const OPTION_MAX = Object.freeze([6, 2, 2, 5, 2]);

/** RTCM label ids per rendered row (row 4 vibrates label exists but is not rendered). */
export const OPTION_LABEL_RTCM = Object.freeze([0, 1, 2, 3, 5]);

export const OPTION_ROW_COUNT = 5;

/**
 * Display-aware options geometry (native words OptionMenu_drawBg at 0x5abec):
 * CX = lcdW >> 1, CY = lcdH >> 1
 * ingame: labelX = 67, baseY = CY - 80, separatorX = 137, barStartX = 122, markerX = 87
 * nogame: labelX = CX - 50, baseY = CY - 46, separatorX = CX + 20, barStartX = CX + 5, markerX = CX - 30
 * row pitch = 24, markerY = rowY + 10, marker anchor = 0x11, child 3
 */

export function optionGeometryOf(/** @type {any} */ phase, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  if (phase === 'ingame') {
    return Object.freeze({
      labelX: 67,
      baseY: cy - 80,
      separatorX: 137,
      barStartX: 122,
      markerX: 87,
      lcdW,
      lcdH,
    });
  }
  return Object.freeze({
    labelX: cx - 50,
    baseY: cy - 46,
    separatorX: cx + 20,
    barStartX: cx + 5,
    markerX: cx - 30,
    lcdW,
    lcdH,
  });
}

export const OPTION_GEOMETRY = Object.freeze({
  ingame: optionGeometryOf('ingame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
  nogame: optionGeometryOf('nogame', LOGICAL_WIDTH, LOGICAL_HEIGHT),
});

export function requireOptions(/** @type {any} */ options) {
  if (!Array.isArray(options) || options.length !== 5) throw new TypeError('secondary-menu: options must hold 5 values');
  options.forEach((/** @type {any} */ v, /** @type {any} */ i) => {
    if (!Number.isInteger(v)) throw new TypeError(`secondary-menu: options[${i}] must be an integer`);
  });
  return options;
}

export function requireEndings(/** @type {any} */ endings) {
  if (!Array.isArray(endings) || endings.length !== 3) throw new TypeError('secondary-menu: endings must be 3 bytes');
  endings.forEach((/** @type {any} */ v) => {
    if (!Number.isInteger(v) || v < 0 || v > 255) throw new RangeError('secondary-menu: ending bytes must be u8');
  });
  return endings;
}

export function requireRtcm(/** @type {any} */ rtcmTexts) {
  if (!Array.isArray(rtcmTexts) || rtcmTexts.length < 15) {
    throw new TypeError('secondary-menu: rtcmTexts must hold 15 exact RTCM entries');
  }
  return rtcmTexts;
}

export function optionRowY(/** @type {any} */ phase, /** @type {any} */ index, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT) {
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  const g = optionGeometryOf(phase, lcdW, lcdH);
  return g.baseY + 24 * index;
}

export function optionRowZone(/** @type {any} */ phase, /** @type {any} */ index, /** @type {any} */ lcdW = LOGICAL_WIDTH, /** @type {any} */ lcdH = LOGICAL_HEIGHT, /** @type {any} */ packId = null) {
  const g = optionGeometryOf(phase, lcdW, lcdH);
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  // Approved ROP1-B220 (S05-T13): OptionMenu_checkTouchPoint 0x5a854..0x5a87c
  // tests (labelX, rowY-2, 110, 15) while OptionMenu_drawBg 0x5aeb0..0x5aecc
  // paints the selected p/RMGM[3] 36x6 underline at (labelX+20, rowY+10),
  // ending at rowY+15. The port keeps the placeholders' geometry and extends
  // the row down over the complete underline (18 rows); packs 2-6 keep 15.
  return Object.freeze({ x: g.labelX, y: g.baseY - 2 + 24 * index, w: 110, h: packId === 1 ? 18 : 15 });
}

/** Row value range: row0 is the explicit 0<->5 override, else 0..max-1. */
export function optionRowRange(/** @type {any} */ index) {
  if (!Number.isInteger(index) || index < 0 || index >= 5) throw new RangeError('secondary-menu: bad option row');
  if (index === 0) return Object.freeze({ values: Object.freeze([0, 5]) });
  return Object.freeze({ min: 0, max: OPTION_MAX[index] - 1 });
}

/** Cycle one step right (modulo range; row0 toggles 0<->5 either direction). */
export function optionStepRight(/** @type {any} */ index, /** @type {any} */ value) {
  if (index === 0) return value === 0 ? 5 : 0;
  const { min, max } = /** @type {any} */ (optionRowRange(index));
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError('secondary-menu: option value out of range');
  return value >= max ? min : value + 1;
}

/** Cycle one step left (row0 same toggle; others modulo). */
export function optionStepLeft(/** @type {any} */ index, /** @type {any} */ value) {
  if (index === 0) return value === 0 ? 5 : 0;
  const { min, max } = /** @type {any} */ (optionRowRange(index));
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError('secondary-menu: option value out of range');
  return value <= min ? max : value - 1;
}

/**
 * Native `HF_GetWidth` equivalent over the verified bitmap metrics
 * (ASCII advance 7, Korean 11; see `src/platform/classic/font.js`). Original
 * `OptionMenu_drawLRSelect` 0x5a9a8 calls `HF_GetWidth` 0x4716c at
 * 0x5a9f8/0x5aa58/0x5aab8, whose tail `HF_GetWidth2` starts its
 * nonempty plain width accumulator at 1: `ON` is 15px, `기본` is
 * 23px, `/` is 8px (see native-option-lrselect-width-disassembly.txt,
 * native-option-hfwidth-disassembly.txt and
 * native-common-notice-contract.md initial 1). Empty strings stay 0;
 * no empty/control-string semantics beyond this evidence.
 */

export function nativeTextWidth(/** @type {any} */ text) {
  if (typeof text !== 'string') throw new TypeError('secondary-menu: text required');
  if (text.length === 0) return 0;
  let width = 1;
  for (const ch of text) {
    const cp = /** @type {any} */ (ch.codePointAt(0));
    width += cp <= 126 ? 7 : 11;
  }
  return width;
}

/**
 * CP949 byte length of one Unicode character for this corpus
 * (ASCII 1 byte, Hangul/symbols 2 bytes). Verified: reproduces all 16
 * `t/RTH_TOUCH` entry spans exactly (span = nextOffset - offset - NUL).
 */

export function cp949ByteLengthOf(/** @type {any} */ ch) {
  if (typeof ch !== 'string' || [...ch].length !== 1) throw new TypeError('secondary-menu: single character required');
  return /** @type {any} */ (ch.codePointAt(0)) <= 0x7F ? 1 : 2;
}

/**
 * Fixed native label pair per row (`OptionMenu_drawBg`/`drawLRSelect`):
 * the LEFT string is always ON (rows 0-2) or 기본 (row 4); the RIGHT
 * string is always OFF or 단어. Only the SELECTED side moves with the
 * value — strings are never rearranged.
 */

export function optionLabelPair(/** @type {any} */ index, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (!Number.isInteger(index) || index < 0 || index > 4 || index === 3) {
    throw new RangeError('secondary-menu: label pair only for rows 0,1,2,4');
  }
  if (index === 4) return Object.freeze({ left: rtcmTexts[8], right: rtcmTexts[9] });
  return Object.freeze({ left: rtcmTexts[6], right: rtcmTexts[7] });
}

/**
 * Selected side per value (native selected text): volume selected-left
 * iff value!=0; BGM/SFX selected-left iff value==0; text selected-left
 * iff value==0 (기본).
 */

export function optionSelectedLeft(/** @type {any} */ index, /** @type {any} */ value) {
  if (!Number.isInteger(index) || index < 0 || index > 4 || index === 3) {
    throw new RangeError('secondary-menu: selected side only for rows 0,1,2,4');
  }
  if (index === 0) {
    return value !== 0;
  }
  if (index === 1 || index === 2) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: BGM/SFX must be 0/1');
    return value === 0;
  }
  if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
  return value === 0;
}

/** Native display semantics: 0=OFF/nonzero=ON for row0; 0=ON/1=OFF for rows1-2. */
export function optionOnOffText(/** @type {any} */ index, /** @type {any} */ value, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (index === 0) return value === 0 ? rtcmTexts[7] : rtcmTexts[6];
  if (index === 1 || index === 2) return value === 0 ? rtcmTexts[6] : rtcmTexts[7];
  throw new RangeError('secondary-menu: on/off text only for rows 0..2');
}

export function optionTextModeText(/** @type {any} */ value, /** @type {any} */ rtcmTexts) {
  requireRtcm(rtcmTexts);
  if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
  return value === 0 ? rtcmTexts[8] : rtcmTexts[9];
}

/**
 * Options state. `before` is the _iOptBefSel snapshot taken on open;
 * Approved ROP1-B104 (S15-01, round 9) restores and saves it on the
 * cancel KEYS (CLR -16 / Escape) while OK and the Pack 1 cancel-icon
 * touch (0x4dc94 -> key -16 -> 0x5b31c) commit the edited `values`.
 * Packs 2-6 keep their pre-existing cancel-touch restore. `endings` is
 * the packed 3-byte bank, always preserved verbatim by save intents.
 */

export function createOptionsMenu(/** @type {any} */ {
  options, endings, phase = 'ingame', selectedRow = 0, revision = 0, owner = null,
  lcdW = LOGICAL_WIDTH, lcdH = LOGICAL_HEIGHT,
} = {}) {
  requireOptions(options);
  requireEndings(endings);
  if (phase !== 'ingame' && phase !== 'nogame') throw new RangeError('secondary-menu: bad option phase');
  if (!Number.isInteger(selectedRow) || selectedRow < 0 || selectedRow > 4) throw new RangeError('secondary-menu: bad option row');
  const base = Object.freeze({
    kind: 'options-menu',
    values: Object.freeze([...options]),
    before: Object.freeze([...options]),
    endings: Object.freeze([...endings]),
    phase,
    selectedRow,
    lcdW,
    lcdH,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/**
 * Complete save snapshot intent: all five option values plus the three
 * packed ending bytes, preserved verbatim. The legacy SMS-consent byte
 * and padding of the 10-byte `ot` record stay with the existing profile
 * owner; this package constructs no second store.
 */

export function optionsSaveIntent(/** @type {any} */ options, /** @type {any} */ endings) {
  requireOptions(options);
  requireEndings(endings);
  return Object.freeze({
    type: 'options-save',
    options: Object.freeze([...options]),
    endings: Object.freeze([...endings]),
  });
}

/**
 * Host intents for one applied row value (existing audio/tick/text
 * owners implement; this model emits intents only). Native
 * `OptionMenu_SetValue`: row0 `SM_SetVolume(value*20)` + `SM_PlayMenu`;
 * row1 `SM_SetPlayBGM(value==0)` then `SM_PlayMenu(0)` (= EFF04, never a
 * music restart) on ON / `SM_StopSound` (BGM only) on OFF; row2
 * `SM_SetPlayEff` + `SM_PlayMenu(0)`; row3 default-FPS table; row4
 * basic/word reveal mode. Up/down navigation emits `options-preview-stop`
 * (= `SM_StopSound` -> BGM only, never EFF04/SFX) plus a save-only
 * `options-save` with no reapply. See
 * `.analysis/opencode/native-option-preview-stop-contract.md`.
 */

/** Option-apply intents for audio rows 0 (volume) and 1 (BGM). */
function optionApplyAudioIntents(/** @type {any} */ ctx) {
  const { index, value, out } = ctx;
  if (index === 0) {
    out.push(Object.freeze({ type: 'audio-volume', value: value * 20, row: 0 }));
    out.push(Object.freeze({ type: 'audio-preview-menu', row: 0 }));
  }
  if (index === 1) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: BGM must be 0/1');
    out.push(Object.freeze({ type: 'audio-bgm-enabled', on: value === 0, row: 1 }));
    out.push(value === 0
      ? Object.freeze({ type: 'audio-preview-menu', row: 1 })
      : Object.freeze({ type: 'audio-stop-bgm', row: 1 }));
  }
}

/** Option-apply intents for rows 2 (SFX), 3 (speed) and 4 (text mode). */
function optionApplyModeIntents(/** @type {any} */ ctx) {
  const { index, value, out } = ctx;
  if (index === 2) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: SFX must be 0/1');
    out.push(Object.freeze({ type: 'audio-sfx-enabled', on: value === 0, row: 2 }));
    out.push(Object.freeze({ type: 'audio-preview-menu', row: 2 }));
  }
  if (index === 3) {
    if (value < 0 || value > 4) throw new RangeError('secondary-menu: speed index 0..4 required');
    out.push(Object.freeze({ type: 'timer-default-fps', fps: OPTION_FPS[value], row: 3 }));
  }
  if (index === 4) {
    if (value !== 0 && value !== 1) throw new RangeError('secondary-menu: text mode must be 0/1');
    out.push(Object.freeze({ type: 'text-mode', mode: value === 0 ? 'basic' : 'word', row: 4 }));
  }
}

export function optionApplyIntents(/** @type {any} */ index, /** @type {any} */ value, /** @type {any} */ endings) {
  if (!Number.isInteger(index) || index < 0 || index > 4) throw new RangeError('secondary-menu: bad option row');
  /** @type {any[]} */ const out = [];
  optionApplyAudioIntents({ index, value, out });
  optionApplyModeIntents({ index, value, out });
  if (endings !== undefined) {
    requireEndings(endings);
    // COMPATIBILITY shape only: `options:null` is NOT persistable.
    // Production persistence must consume `optionChangeIntents`,
    // `optionsSaveIntent`, or `options-commit` (full five values +
    // three ending bytes). Ordinary optionsKey/optionsTouch change and
    // commit paths already do; never persist this bare-endings intent.
    out.push(Object.freeze({ type: 'options-save', options: null, endings: Object.freeze([...endings]) }));
  }
  return Object.freeze(out);
}

/**
 * Full live + save intents for one applied row value: native audio /
 * timer / text effects plus the complete five-option save snapshot.
 * Left/right callers must use this (never a null-options save for
 * persistence).
 */

export function optionChangeIntents(/** @type {any} */ state, /** @type {any} */ index, /** @type {any} */ value) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const values = [...state.values];
  values[index] = value;
  const live = /** @type {any} */ ([...optionApplyIntents(index, value, undefined)]);
  live.push(optionsSaveIntent(values, [...state.endings]));
  return Object.freeze(live);
}

function withOptionValue(/** @type {any} */ state, /** @type {any} */ index, /** @type {any} */ value) {
  const values = [...state.values];
  values[index] = value;
  return withRevision(Object.freeze({ ...state, values: Object.freeze(values) }), state.ownerRevision ?? 0);
}

function withRestoredOptions(/** @type {any} */ state) {
  let changed = false;
  for (let i = 0; i < 5; i++) {
    if (state.values[i] !== state.before[i]) {
      changed = true;
      break;
    }
  }
  if (!changed) return state;
  return withRevision(Object.freeze({ ...state, values: Object.freeze([...state.before]) }), state.ownerRevision ?? 0);
}

function optionsCommitEffect(/** @type {any} */ state, /** @type {any} */ reason) {
  const options = reason === 'cancel-commit' ? state.before : state.values;
  return Object.freeze({
    type: 'options-commit',
    reason,
    options: Object.freeze([...options]),
    endings: Object.freeze([...state.endings]),
    before: Object.freeze([...state.before]),
  });
}

/**
 * Native `OptionMenu_KeyPressed@0x5b160` saves after up/down,
 * left/right, OK and cancel. Up/down stops the preview sound and moves
 * selection (values untouched); the save snapshot is part of the same
 * navigate effect. Left/right changes go through `OptionMenu_SetValue`
 * immediately with the full live + save intents.
 */

/** Options up/down navigation (preview stop + save snapshot). */
function optionsNavigateKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const selectedRow = key === -1 || key === 2
    ? (state.selectedRow + 4) % 5
    : (state.selectedRow + 1) % 5;
  return {
    state: withRevision(Object.freeze({ ...state, selectedRow }), state.ownerRevision ?? 0),
    effect: Object.freeze({
      type: 'options-navigate',
      selectedRow,
      intents: Object.freeze([
        Object.freeze({ type: 'options-preview-stop' }),
        optionsSaveIntent([...state.values], [...state.endings]),
      ]),
    }),
  };
}

/** Options left/right value change (immediate apply + save snapshot). */
function optionsChangeKey(/** @type {any} */ ctx) {
  const { state, key } = ctx;
  const right = key === -4 || key === 6;
  const value = right
    ? optionStepRight(state.selectedRow, state.values[state.selectedRow])
    : optionStepLeft(state.selectedRow, state.values[state.selectedRow]);
  const next = withOptionValue(state, state.selectedRow, value);
  return {
    state: next,
    effect: Object.freeze({
      type: 'options-apply',
      row: state.selectedRow,
      value,
      intents: optionChangeIntents(state, state.selectedRow, value),
    }),
  };
}

export function optionsKey(/** @type {any} */ state, /** @type {any} */ key) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  if (key === -1 || key === 2 || key === -2 || key === 8) {
    return optionsNavigateKey({ state, key });
  }
  if (key === -3 || key === 4 || key === -4 || key === 6) {
    return optionsChangeKey({ state, key });
  }
  if (key === -5 || key === 5) {
    return { state, effect: optionsCommitEffect(state, 'ok-commit') };
  }
  if (key === -16) {
    // Approved ROP1-B104 (S15-01, round 9): the APK saves _iOptBefSel on open (0x5a7bc) without reading it so CLR (-16) commits _iOptionSel (0x5b31c); the port restores state.before on the cancel key and saves.
    return { state: withRestoredOptions(state), effect: optionsCommitEffect(state, 'cancel-commit') };
  }
  return { state, effect: null };
}

/**
 * Options touch: cancel first; different row selects ONLY (no value
 * change); selected-row touch cycles right (single step + apply).
 */

export function optionsTouch(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ context = {}) {
  if (!state || state.kind !== 'options-menu') throw new TypeError('secondary-menu: options-menu required');
  const lcdW = state.lcdW ?? LOGICAL_WIDTH;
  const lcdH = state.lcdH ?? LOGICAL_HEIGHT;
  // S24-V01: the Pack 1 APK has no OK touch control; the cancel icon is the
  // only touch exit (OptionMenu_checkTouchPoint 0x5a814 ->
  // MainFrame_checkPointCancel 0x4dc94 sends key -16 -> 0x5b31c
  // OptionMenu_SaveFile), so the touch commits the edited values exactly like
  // the OK key. Approved ROP1-B104 stays on the cancel keys only, and packs
  // 2-6 keep their pre-existing cancel-touch restore.
  if (isCancelTouch(x, y, lcdW, lcdH)) {
    if (context.packId === 1) return { state, effect: optionsCommitEffect(state, 'ok-commit') };
    return { state: withRestoredOptions(state), effect: optionsCommitEffect(state, 'cancel-commit') };
  }
  for (let row = 0; row < 5; row++) {
    if (pointInRect(x, y, optionRowZone(state.phase, row, lcdW, lcdH, context.packId ?? null))) {
      if (row !== state.selectedRow) {
        return {
          state: withRevision(Object.freeze({ ...state, selectedRow: row }), state.ownerRevision ?? 0),
          effect: null,
        };
      }
      const value = optionStepRight(row, state.values[row]);
      const next = withOptionValue(state, row, value);
      return {
        state: next,
        effect: Object.freeze({
          type: 'options-apply',
          row,
          value,
          intents: optionChangeIntents(state, row, value),
        }),
      };
    }
  }
  return { state, effect: null };
}
