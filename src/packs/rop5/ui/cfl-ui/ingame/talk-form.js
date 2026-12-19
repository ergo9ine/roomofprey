// @ts-check
/** RoP5 `cfl-ui` in-game dialogue adapter: Forms 2 / 6 / 7 / 25.
 *
 * Non-singleton per-call `createCflUiForm` wrapper for:
 * - Form 2 (`cEventTalkS`, `1_1.bin`): big/small talk box, speaker nametag
 *   plates (protagonist gold vs NPC grey from `dialogue.js`), body text with
 *   styled runs + wait cursor (`5:33`), auto/backlog/skip buttons, divider
 *   line (`5:47`), glow (`5:48`, repeat mode 2), and natural fade-out (`5:49`,
 *   repeat mode 1).
 * - Form 6 (`cEventTalkB`, `1_5.bin`): full-height talk box (`5:26`), body
 *   text with styled runs + wait cursor (`5:33`), auto/backlog/skip buttons,
 *   divider line (`5:47`), glow (`5:48`, repeat mode 2), and natural fade-out
 *   (`5:49`, repeat mode 1).
 * - Form 7 (`cEventTalkN`, `1_6.bin`): narration text panel + optional
 *   `1022` skip button (hidden at rest when no narration text is mounted).
 * - Form 25 (`cEventCommon`, `1_24.bin`): shared skip button (`1022`, hidden
 *   until `showSkip` / pressed) + clue tray container + shared dialogue state.
 *
 * TalkS/TalkB box and skip sprites mount directly in idle (matching
 * `ShowPrintWindow(1, 0)`), while auto/backlog/nameplate appear legs advance
 * strictly through `SPRITE_END` (zero hardcoded `cutIdx` overrides). The
 * wait cursor (`5:33`) is never stepped in `processTick` (native ticks it in
 * mode-1 draw; `cfl-ui` draw stays strictly pure).
 * @module ui/rop5/cfl-ui/ingame/talk-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import {
  ROP5_MARKER_DX,
  ROP5_NAME_COLORS,
  ROP5_NAME_CSS_COLORS,
  ROP5_PRINT_MARGIN,
  isRoP5SmallUi,
  normalizeRoP5PrintAlign,
  resolveRoP5NameColors,
  rop5NamePlateAnchor,
} from '../../dialogue.js';
import { freshRoP5Anim } from '../../../core/sprite-anim.js';
import {
  getRop5FontMetrics,
  measureRop5CharWidth,
  measureRop5Text,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const SUPPORTED_FORM_IDS = new Set([2, 6, 7, 25]);
const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_OUTLINE_COLOR = '#000000';
const WAIT_CURSOR_SET = 5;
const WAIT_CURSOR_DATA_IDX = 33;

const BUTTON_NAMES = Object.freeze(['auto', 'backlog', 'skip']);

/**
 * Per-form native reg layout decoded from `gameui.png/{1_1,1_5,1_6,1_24}.bin`.
 * @type {Readonly<Record<number, any>>}
 */
const FORM_SPECS = Object.freeze({
  2: Object.freeze({
    kind: 'S',
    margin: ROP5_PRINT_MARGIN.S,
    bigBox: Object.freeze({ container: 0, idle: 1, appear: 2, disappear: 3 }),
    smallBox: Object.freeze({ container: 4, idle: 5, appear: 6, disappear: 7 }),
    skip: Object.freeze({ idle: 8, appear: 9, disappear: 10, pressed: 11, touch: 56 }),
    auto: Object.freeze({ idle: 47, appear: 48, disappear: 49, pressed: 50, touch: 58 }),
    backlog: Object.freeze({ idle: 51, appear: 52, disappear: 53, pressed: 54, touch: 59 }),
    advanceTouch: Object.freeze([32, 33, 55]),
    textPanels: Object.freeze({ big: 32, small: 33 }),
    namePlates: Object.freeze({
      bigL: Object.freeze({ container: 12, idle: 13, appear: 14, disappear: 15, text: 16, side: 'L', small: false }),
      smallL: Object.freeze({ container: 17, idle: 18, appear: 19, disappear: 20, text: 21, side: 'L', small: true }),
      bigR: Object.freeze({ container: 22, idle: 23, appear: 24, disappear: 25, text: 26, side: 'R', small: false }),
      smallR: Object.freeze({ container: 27, idle: 28, appear: 29, disappear: 30, text: 31, side: 'R', small: true }),
    }),
    hiddenRegs: Object.freeze([34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 57]),
    defaultShowSkip: true,
    defaultShowMid: true,
    hasWaitCursor: true,
  }),
  6: Object.freeze({
    kind: 'B',
    margin: ROP5_PRINT_MARGIN.B,
    box: Object.freeze({ container: null, idle: 0, appear: 1, disappear: 2 }),
    skip: Object.freeze({ idle: 3, appear: 4, disappear: 5, pressed: 6, touch: 27 }),
    auto: Object.freeze({ idle: 18, appear: 19, disappear: 20, pressed: 21, touch: 29 }),
    backlog: Object.freeze({ idle: 22, appear: 23, disappear: 24, pressed: 25, touch: 30 }),
    advanceTouch: Object.freeze([26]),
    textPanels: Object.freeze({ big: 17, small: 17 }),
    namePlates: null,
    hiddenRegs: Object.freeze([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 28]),
    defaultShowSkip: true,
    defaultShowMid: true,
    hasWaitCursor: true,
  }),
  7: Object.freeze({
    kind: 'NA',
    margin: ROP5_PRINT_MARGIN.NA,
    skip: Object.freeze({ idle: 4, appear: 5, disappear: 6, pressed: 7, touch: 9 }),
    advanceTouch: Object.freeze([8]),
    textPanels: Object.freeze({ big: 0, small: 0 }),
    namePlates: null,
    hiddenRegs: Object.freeze([1, 2, 3]),
    defaultShowSkip: null,
    defaultShowMid: false,
    hasWaitCursor: true,
  }),
  25: Object.freeze({
    kind: 'COMMON',
    margin: ROP5_PRINT_MARGIN.S,
    skip: Object.freeze({ idle: 0, appear: 1, disappear: 2, pressed: 3, touch: 11 }),
    advanceTouch: Object.freeze([10]),
    clueContainer: 4,
    textPanels: null,
    namePlates: null,
    hiddenRegs: Object.freeze([]),
    defaultShowSkip: false,
    defaultShowMid: false,
    hasWaitCursor: false,
  }),
});

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {string} normalized string value. */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any} ctrl @param {boolean} hidden hide/show one control. */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl ensure a sprite control has its playing flag enabled. */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl ensure a sprite control has its playing flag enabled (preserving cut if already playing). */
function ensurePlayingIfStopped(ctrl) {
  if (!ctrl) return;
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  if ((idWord & ROP5_ID_PLAYING) !== 0) return;
  ensurePlaying(ctrl);
}

/** @param {any} ctrl stop a sprite control's playing flag. */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} form @returns {{ width: number, height: number }} live size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} state @param {any} form @returns {boolean} active small-UI flag. */
function isSmallLayout(state, form) {
  if (typeof state.smallUi === 'boolean') return state.smallUi;
  const view = viewSize(form);
  return isRoP5SmallUi(view.width, view.height);
}

/** @param {any} value @returns {'auto' | 'backlog' | 'skip' | null} */
function normalizePressed(value) {
  return BUTTON_NAMES.includes(value) ? value : null;
}

/** @param {any} value @returns {'L' | 'R'} */
function normalizeSide(value) {
  return value === 'R' || value === 'r' ? 'R' : 'L';
}

/** @param {any} value @returns {'left' | 'center' | 'right'} */
function normalizeAlignName(value) {
  if (value === undefined || value === null || value === '') return 'left';
  if (value === 'left' || value === 'center' || value === 'right') return value;
  try {
    const mode = normalizeRoP5PrintAlign(value);
    if (mode >= 6 && mode <= 8) return 'center';
    if (mode >= 3 && mode <= 5) return 'right';
    return 'left';
  } catch {
    return 'left';
  }
}

/**
 * Parse `\x07<digit>` / `\x0b` inline colour tags into canonical `styledRuns`
 * (`{ colorIndex: number | null, text: string }`), matching `rop5_ui_diff.mjs`.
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

/** @param {any} src @returns {'main' | 'other' | null} explicit palette override or null. */
function explicitPaletteKey(src) {
  if (src.isMain === true || src.palette === 'main' || src.speakerRole === 'protagonist') return 'main';
  if (src.isMain === false || src.palette === 'other' || src.speakerRole === 'npc') return 'other';
  return null;
}

/**
 * Resolve speaker name palette (`protagonist` gold vs `NPC` grey) using
 * `ROP5_NAME_COLORS` (ABGR) and `ROP5_NAME_CSS_COLORS` from `dialogue.js`.
 * @param {any} dialogue
 * @param {number} defaultMainCharId
 */
function resolveSpeakerPalette(dialogue, defaultMainCharId) {
  const explicit = explicitPaletteKey(dialogue);
  const mainCharId = Number.isInteger(dialogue.mainCharId) ? dialogue.mainCharId : defaultMainCharId;
  const paletteKey = explicit ?? (
    Number.isInteger(dialogue.speakerId) && dialogue.speakerId >= 0
      ? resolveRoP5NameColors(dialogue.speakerId, { mainCharId }).palette
      : 'other'
  );
  const css = ROP5_NAME_CSS_COLORS[paletteKey];
  const abgr = ROP5_NAME_COLORS[paletteKey];
  return {
    palette: paletteKey,
    fill: typeof dialogue.nameColor === 'string' && dialogue.nameColor !== '' ? dialogue.nameColor : css.fill,
    outline: typeof dialogue.nameOutlineColor === 'string' && dialogue.nameOutlineColor !== ''
      ? dialogue.nameOutlineColor
      : css.outline,
    fillAbgr: abgr.fill,
    outlineAbgr: abgr.outline,
  };
}

/** Build a fresh normalized dialogue record. */
function createInitialDialogue(o) {
  return normalizeDialogue(o.dialogue ?? {
    text: o.text ?? o.printText ?? '',
    speaker: o.speaker ?? null,
    speakerId: o.speakerId,
    side: o.side ?? o.speakerSide,
    isMain: o.isMain,
    palette: o.palette,
    speakerRole: o.speakerRole,
    mainCharId: o.mainCharId,
    align: o.align,
    textColor: o.textColor,
    outlineColor: o.outlineColor,
    nameColor: o.nameColor,
    nameOutlineColor: o.nameOutlineColor,
  }, {
    text: '',
    speaker: '',
    speakerId: -1,
    side: 'L',
    isMain: null,
    palette: null,
    speakerRole: null,
    mainCharId: Number.isInteger(o.mainCharId) ? o.mainCharId : 1,
    align: 'left',
    textColor: DEFAULT_TEXT_COLOR,
    outlineColor: DEFAULT_OUTLINE_COLOR,
    nameColor: null,
    nameOutlineColor: null,
  });
}

/** @param {any} value @param {string} fallback @returns {string} */
function nonEmptyString(value, fallback) {
  return typeof value === 'string' && value !== '' ? value : fallback;
}

/** @param {any[]} values @param {any} fallback @returns {any} first non-undefined/null entry. */
function firstDefined(values, fallback) {
  for (const value of values) {
    if (value !== undefined && value !== null) return value;
  }
  return fallback;
}

/** @param {any} src @param {any} base @returns {any} speaker subset of a dialogue record. */
function normalizeSpeakerFields(src, base) {
  const speakerObj = src.speaker && typeof src.speaker === 'object' ? src.speaker : null;
  const speakerName = speakerObj
    ? textOf(firstDefined([speakerObj.name, speakerObj.label], ''))
    : ('speaker' in src ? textOf(src.speaker) : base.speaker);
  const rawId = firstDefined([speakerObj?.id, src.speakerId], undefined);
  const rawSide = firstDefined([speakerObj?.side, src.side, src.speakerSide], undefined);
  const override = explicitPaletteKey(src);
  return {
    speaker: speakerName,
    speakerId: Number.isInteger(rawId) ? rawId : base.speakerId,
    side: rawSide !== undefined ? normalizeSide(rawSide) : base.side,
    isMain: firstDefined([speakerObj?.isMain, src.isMain], base.isMain),
    palette: override ?? firstDefined([speakerObj?.palette, src.palette], base.palette),
    speakerRole: firstDefined([speakerObj?.role, src.speakerRole], base.speakerRole),
    mainCharId: Number.isInteger(src.mainCharId) ? src.mainCharId : base.mainCharId,
  };
}

/** @param {any} src @param {any} base @returns {any} text-style subset of a dialogue record. */
function normalizeStyleFields(src, base) {
  return {
    text: 'text' in src ? textOf(src.text) : base.text,
    align: 'align' in src ? normalizeAlignName(src.align) : base.align,
    textColor: nonEmptyString(src.textColor, base.textColor),
    outlineColor: nonEmptyString(src.outlineColor, base.outlineColor),
    nameColor: 'nameColor' in src ? (src.nameColor ? String(src.nameColor) : null) : base.nameColor,
    nameOutlineColor: 'nameOutlineColor' in src
      ? (src.nameOutlineColor ? String(src.nameOutlineColor) : null)
      : base.nameOutlineColor,
  };
}

/** Merge a string, object, or null into a fresh normalized dialogue record. */
function normalizeDialogue(input, base) {
  if (input === null) return { ...base, text: '', speaker: '', speakerId: -1 };
  const src = typeof input === 'string' ? { text: input } : (input && typeof input === 'object' ? input : {});
  return { ...normalizeStyleFields(src, base), ...normalizeSpeakerFields(src, base) };
}

/** Build a fresh normalized UI state record. */
function createInitialState(o) {
  const dlg = o.dialogue && typeof o.dialogue === 'object' ? o.dialogue : {};
  const rawWait = o.showWaitCursor ?? dlg.showWaitCursor;
  const rawTypingEnd = o.typingEnd ?? dlg.typingEnd;
  return {
    auto: Boolean(o.auto),
    backlog: Boolean(o.backlog),
    skip: Boolean(o.skip),
    pressed: normalizePressed(o.pressed ?? null),
    hideButtons: Boolean(o.hideButtons),
    showSkip: typeof o.showSkip === 'boolean' ? o.showSkip : null,
    showAuto: typeof o.showAuto === 'boolean' ? o.showAuto : null,
    showBacklog: typeof o.showBacklog === 'boolean' ? o.showBacklog : null,
    showClue: Boolean(o.showClue),
    showWaitCursor: rawWait !== false,
    typingEnd: rawTypingEnd !== false,
    mainCharId: Number.isInteger(o.mainCharId) ? o.mainCharId : 1,
    smallUi: typeof o.smallUi === 'boolean' ? o.smallUi : null,
  };
}

/** Apply a partial state patch onto a copy of `current`. */
function patchState(current, patch) {
  const src = patch && typeof patch === 'object' ? patch : {};
  const next = { ...current };
  for (const key of ['auto', 'backlog', 'skip', 'hideButtons', 'showClue', 'showWaitCursor', 'typingEnd']) {
    if (key in src) next[key] = Boolean(src[key]);
  }
  for (const key of ['showSkip', 'showAuto', 'showBacklog', 'smallUi']) {
    if (key in src) next[key] = typeof src[key] === 'boolean' ? src[key] : null;
  }
  if ('pressed' in src) next.pressed = normalizePressed(src.pressed);
  if ('mainCharId' in src && Number.isInteger(src.mainCharId)) next.mainCharId = src.mainCharId;
  return next;
}

/** Determine whether the skip button group should be visible. */
function isSkipVisible(spec, state, dialogue) {
  if (state.hideButtons) return false;
  if (state.pressed === 'skip' || state.skip) return true;
  if (typeof state.showSkip === 'boolean') return state.showSkip;
  if (spec.defaultShowSkip === null) return dialogue.text !== '';
  return spec.defaultShowSkip;
}

/** Determine whether a mid chip (`auto` / `backlog`) should be visible. */
function isMidButtonVisible(spec, state, key) {
  if (!spec[key] || state.hideButtons) return false;
  const override = key === 'auto' ? state.showAuto : state.showBacklog;
  return typeof override === 'boolean' ? override : spec.defaultShowMid;
}

/** Synchronize one appear -> idle sprite pair (plus optional container/disappear). */
function syncAppearPair(form, pair, active, appearDone) {
  if (pair.container !== null && pair.container !== undefined) {
    setHidden(form.controlByReg(pair.container), !active);
  }
  setHidden(form.controlByReg(pair.disappear), true);
  stopPlaying(form.controlByReg(pair.disappear));
  if (!active) {
    setHidden(form.controlByReg(pair.appear), true);
    stopPlaying(form.controlByReg(pair.appear));
    setHidden(form.controlByReg(pair.idle), true);
    stopPlaying(form.controlByReg(pair.idle));
    return;
  }
  const done = appearDone.has(pair.appear);
  const appearCtrl = form.controlByReg(pair.appear);
  const idleCtrl = form.controlByReg(pair.idle);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    ensurePlayingIfStopped(idleCtrl);
  } else {
    stopPlaying(idleCtrl);
    ensurePlayingIfStopped(appearCtrl);
  }
}

/** Synchronize one button sprite group (`auto`, `backlog`, or `skip`). */
function syncButtonGroup(form, group, visible, activePressed, appearDone) {
  if (!group) return;
  setHidden(form.controlByReg(group.touch), !visible);
  setHidden(form.controlByReg(group.disappear), true);
  stopPlaying(form.controlByReg(group.disappear));
  const appearCtrl = form.controlByReg(group.appear);
  const idleCtrl = form.controlByReg(group.idle);
  const pressedCtrl = form.controlByReg(group.pressed);
  if (!visible) {
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(pressedCtrl, true);
    stopPlaying(pressedCtrl);
    return;
  }
  if (activePressed) {
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(pressedCtrl, false);
    ensurePlayingIfStopped(pressedCtrl);
    return;
  }
  setHidden(pressedCtrl, true);
  stopPlaying(pressedCtrl);
  const done = appearDone.has(group.appear);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    ensurePlayingIfStopped(idleCtrl);
  } else {
    stopPlaying(idleCtrl);
    ensurePlayingIfStopped(appearCtrl);
  }
}

/** Mark TalkS/TalkB box and skip pairs ready in idle (no initial open leg). */
function seedImmediateIdlePairs(spec, appearDone) {
  if (spec.kind !== 'S' && spec.kind !== 'B') return;
  if (spec.bigBox) appearDone.add(spec.bigBox.appear);
  if (spec.smallBox) appearDone.add(spec.smallBox.appear);
  if (spec.box) appearDone.add(spec.box.appear);
  if (spec.skip) appearDone.add(spec.skip.appear);
}

/** Wire one appear -> idle `SPRITE_END` handoff on a form. */
function wireAppearTransition(form, appearReg, idleReg, appearDone, isGroupPressed) {
  form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(appearReg)) return false;
    appearDone.add(appearReg);
    const appearCtrl = form.controlByReg(appearReg);
    const idleCtrl = form.controlByReg(idleReg);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    if (!isGroupPressed()) {
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
    }
    return true;
  });
  form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Emit one canonical `text` op (plus paint via `paintRop5TextBlock`). */
function paintAndEmitText(arg, spec) {
  const font = spec.font;
  const wrapW = Math.max(0, spec.boxW);
  const anchorX = spec.align === 'right'
    ? spec.x + wrapW
    : (spec.align === 'center' ? spec.x + Math.round(wrapW / 2) : spec.x);
  const topLeft = cflUiAnchoredBox([anchorX, spec.y, wrapW, font.height], spec.align, 'top');
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, wrapW, font);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: Math.max(topLeft[3], spec.boxH),
      fill: spec.fill,
      outline: spec.outline,
      align: spec.align,
      valign: 'top',
      wrap: true,
    });
  }
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'text',
      formId: arg?.form?.formId ?? null,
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
  return { topLeft, wrappedLines, clip };
}

/** Measure dialogue endX for the wait cursor (`EFont` skips letterSpace on spaces). */
function measureWaitCursorAdvance(ctx, text, font) {
  const str = textOf(text);
  if (str === '') return 0;
  const metrics = getRop5FontMetrics();
  if (!metrics) return Math.round(measureRop5Text(ctx, str, font));
  const ls = Number.isFinite(font?.letterSpace) && font.letterSpace > 0 ? font.letterSpace : 0;
  let width = 0;
  for (let i = 0; i < str.length; i += 1) {
    const cp = str.codePointAt(i);
    if (cp === undefined) break;
    if (cp > 0xffff) i += 1;
    const ch = String.fromCodePoint(cp);
    const chW = measureRop5CharWidth(ch, font, metrics);
    if (chW === null) return Math.round(measureRop5Text(ctx, str, font));
    width += chW + (ch === ' ' ? 0 : ls);
  }
  return Math.round(width);
}

/** Draw the wait-cursor sprite right after the last wrapped dialogue line. */
function emitWaitCursor(arg, emitted, font, anim) {
  const lines = emitted.wrappedLines;
  const lastLine = lines.length > 0 ? lines[lines.length - 1] : '';
  const lineW = measureWaitCursorAdvance(arg?.ctx, lastLine, font);
  const pt = {
    x: emitted.topLeft[0] + lineW,
    y: emitted.topLeft[1] + Math.max(0, lines.length - 1) * font.height + ROP5_MARKER_DX,
  };
  paintCflUiSprite(arg?.ctx, arg?.assets, WAIT_CURSOR_SET, WAIT_CURSOR_DATA_IDX, anim.cutIdx, pt, {
    formId: arg?.form?.formId ?? null,
    form: arg?.form ?? null,
    role: 'wait-cursor',
    panel: 'WaitCursor',
    clip: emitted.clip,
    traceSink: arg?.traceSink,
  });
}

/**
 * Resolve which TalkS nameplate slot should be visible for the current state.
 * @param {any} spec @param {boolean} small @param {any} dialogue
 */
function activeNamePlateKey(spec, small, dialogue) {
  if (!spec.namePlates || dialogue.speaker === '') return null;
  if (small) return dialogue.side === 'R' ? 'smallR' : 'smallL';
  return dialogue.side === 'R' ? 'bigR' : 'bigL';
}

/** Wire all keypress callbacks (`onAdvance`, `onAuto`, `onBacklog`, `onSkip`). */
function wireTalkKeypress(form, spec, o) {
  for (const reg of spec.advanceTouch) {
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onAdvance === 'function') o.onAdvance(arg);
    });
  }
  if (spec.skip) {
    wireKeypress(form, spec.skip.touch, (arg) => {
      if (typeof o.onSkip === 'function') o.onSkip(arg);
    });
  }
  if (spec.auto) {
    wireKeypress(form, spec.auto.touch, (arg) => {
      if (typeof o.onAuto === 'function') o.onAuto(arg);
    });
  }
  if (spec.backlog) {
    wireKeypress(form, spec.backlog.touch, (arg) => {
      if (typeof o.onBacklog === 'function') o.onBacklog(arg);
    });
  }
}

/** Wire all appear -> idle `SPRITE_END` pairs for one talk form. */
function wireAllAppearPairs(form, spec, appearDone, getState) {
  if (spec.bigBox) {
    wireAppearTransition(form, spec.bigBox.appear, spec.bigBox.idle, appearDone, () => false);
    wireAppearTransition(form, spec.smallBox.appear, spec.smallBox.idle, appearDone, () => false);
  }
  if (spec.box) {
    wireAppearTransition(form, spec.box.appear, spec.box.idle, appearDone, () => false);
  }
  if (spec.namePlates) {
    for (const plate of Object.values(spec.namePlates)) {
      wireAppearTransition(form, plate.appear, plate.idle, appearDone, () => false);
    }
  }
  for (const name of BUTTON_NAMES) {
    const group = spec[name];
    if (!group) continue;
    wireAppearTransition(
      form,
      group.appear,
      group.idle,
      appearDone,
      () => {
        const s = getState();
        return s.pressed === name || Boolean(s[name]);
      },
    );
  }
}

/** Wire body text, wait cursor, nametag text, and divider draw hooks. */
function wireTalkDrawHooks(form, spec, ctx) {
  if (spec.textPanels) {
    const panelRegs = new Set([spec.textPanels.big, spec.textPanels.small]);
    for (const reg of panelRegs) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage !== 1) return false;
        const dialogue = ctx.getDialogue();
        if (dialogue.text === '') return false;
        const state = ctx.getState();
        const small = isSmallLayout(state, form);
        const expectedReg = small ? spec.textPanels.small : spec.textPanels.big;
        if (reg !== expectedReg) return false;
        const rect = arg?.sender?.rect ?? { x: 0, y: 0, w: 960, h: 640 };
        const font = rop5FontSlot(0, small);
        const emitted = paintAndEmitText(arg, {
          role: 'dialogue-body',
          panel: `TalkBox_${spec.kind}`,
          text: dialogue.text,
          x: rect.x,
          y: rect.y,
          boxW: Math.max(0, rect.w - spec.margin),
          boxH: rect.h,
          align: dialogue.align,
          font,
          fill: dialogue.textColor,
          outline: dialogue.outlineColor,
        });
        if (spec.hasWaitCursor && state.typingEnd && state.showWaitCursor) {
          emitWaitCursor(arg, emitted, font, ctx.getWaitCursorAnim());
        }
        return false;
      });
    }
  }
  if (spec.namePlates) {
    for (const plate of Object.values(spec.namePlates)) {
      form.setEventHandler(plate.text, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage !== 1) return false;
        const dialogue = ctx.getDialogue();
        if (dialogue.speaker === '') return false;
        const state = ctx.getState();
        const font = rop5FontSlot(0, plate.small);
        const rect = arg?.sender?.rect ?? { x: 0, y: 0, w: 186, h: 46 };
        const anchor = rop5NamePlateAnchor(plate.side, rect);
        const palette = resolveSpeakerPalette(dialogue, state.mainCharId);
        paintAndEmitText(arg, {
          role: 'speaker-name',
          panel: plate.side === 'R' ? 'NamePlate_R' : 'NamePlate_L',
          text: dialogue.speaker,
          x: plate.side === 'R' ? anchor.x - rect.w : anchor.x,
          y: rect.y,
          boxW: rect.w,
          boxH: rect.h,
          align: plate.side === 'R' ? 'right' : 'left',
          font,
          fill: palette.fill,
          outline: palette.outline,
        });
        return false;
      });
    }
  }
}

/**
 * Create an in-game dialogue talk adapter (Forms 2 / 6 / 7 / 25) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_1.bin` / `1_5.bin` / `1_6.bin` / `1_24.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   dialogue?: any,
 *   text?: string,
 *   printText?: string,
 *   speaker?: any,
 *   speakerId?: number,
 *   side?: 'L' | 'R',
 *   speakerSide?: 'L' | 'R',
 *   isMain?: boolean | null,
 *   palette?: 'main' | 'other' | null,
 *   speakerRole?: 'protagonist' | 'npc' | null,
 *   mainCharId?: number,
 *   align?: string | number,
 *   typingEnd?: boolean,
 *   showWaitCursor?: boolean,
 *   textColor?: string,
 *   outlineColor?: string,
 *   nameColor?: string | null,
 *   nameOutlineColor?: string | null,
 *   auto?: boolean,
 *   backlog?: boolean,
 *   skip?: boolean,
 *   pressed?: 'auto' | 'backlog' | 'skip' | null,
 *   hideButtons?: boolean,
 *   showSkip?: boolean,
 *   showAuto?: boolean,
 *   showBacklog?: boolean,
 *   showClue?: boolean,
 *   smallUi?: boolean,
 *   onAdvance?: ((arg: any) => void) | null,
 *   onAuto?: ((arg: any) => void) | null,
 *   onBacklog?: ((arg: any) => void) | null,
 *   onSkip?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setDialogue: (next: any) => void,
 *   getDialogue: () => any,
 *   setState: (patch: any) => void,
 *   getState: () => any,
 * }}
 */
export function createCflUiTalkForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const formId = Number.isInteger(o.formId) ? /** @type {number} */ (o.formId) : (form.formId ?? 2);
  const spec = FORM_SPECS[formId];
  if (!spec) {
    throw new RangeError(`createCflUiTalkForm: unsupported formId ${String(formId)} (expected 2, 6, 7, or 25)`);
  }

  let dialogue = createInitialDialogue(o);
  let state = createInitialState(o);
  const appearDone = new Set();
  let waitCursorAnim = freshRoP5Anim(WAIT_CURSOR_DATA_IDX);
  let lastPlateKey = /** @type {string | null} */ (null);

  const syncVisibility = () => {
    const small = isSmallLayout(state, form);
    for (const reg of spec.hiddenRegs) setHidden(form.controlByReg(reg), true);
    if (spec.bigBox) {
      syncAppearPair(form, spec.bigBox, !small, appearDone);
      syncAppearPair(form, spec.smallBox, small, appearDone);
    }
    if (spec.box) syncAppearPair(form, spec.box, true, appearDone);
    if (spec.namePlates) {
      const wanted = activeNamePlateKey(spec, small, dialogue);
      if (wanted !== lastPlateKey && wanted !== null) {
        appearDone.delete(spec.namePlates[wanted].appear);
        ensurePlaying(form.controlByReg(spec.namePlates[wanted].appear));
      }
      lastPlateKey = wanted;
      for (const [key, plate] of Object.entries(spec.namePlates)) {
        syncAppearPair(form, plate, key === wanted, appearDone);
      }
    }
    if (spec.clueContainer !== undefined) {
      setHidden(form.controlByReg(spec.clueContainer), !state.showClue);
    }
    const skipShown = isSkipVisible(spec, state, dialogue);
    syncButtonGroup(form, spec.skip, skipShown, state.pressed === 'skip' || state.skip, appearDone);
    syncButtonGroup(
      form,
      spec.auto,
      isMidButtonVisible(spec, state, 'auto'),
      state.pressed === 'auto' || state.auto,
      appearDone,
    );
    syncButtonGroup(
      form,
      spec.backlog,
      isMidButtonVisible(spec, state, 'backlog'),
      state.pressed === 'backlog' || state.backlog,
      appearDone,
    );
  };

  seedImmediateIdlePairs(spec, appearDone);
  wireTalkKeypress(form, spec, o);
  wireAllAppearPairs(form, spec, appearDone, () => state);
  wireTalkDrawHooks(form, spec, {
    getDialogue: () => dialogue,
    getState: () => state,
    getWaitCursorAnim: () => waitCursorAnim,
  });

  syncVisibility();

  return {
    form,
    setDialogue(next) {
      const prevText = dialogue.text;
      dialogue = normalizeDialogue(next, dialogue);
      if (next && typeof next === 'object') {
        if ('typingEnd' in next) state = { ...state, typingEnd: Boolean(next.typingEnd) };
        if ('showWaitCursor' in next) state = { ...state, showWaitCursor: Boolean(next.showWaitCursor) };
      }
      if (dialogue.text !== prevText) waitCursorAnim = freshRoP5Anim(WAIT_CURSOR_DATA_IDX);
      syncVisibility();
    },
    getDialogue() {
      const palette = resolveSpeakerPalette(dialogue, state.mainCharId);
      return {
        ...dialogue,
        typingEnd: state.typingEnd,
        showWaitCursor: state.showWaitCursor,
        resolvedPalette: palette.palette,
        nameColorHex: palette.fill,
        nameOutlineHex: palette.outline,
        nameColorAbgr: palette.fillAbgr,
        nameOutlineAbgr: palette.outlineAbgr,
      };
    },
    setState(patch) {
      state = patchState(state, patch);
      syncVisibility();
    },
    getState() {
      return { ...state };
    },
  };
}
