// @ts-check
/** RoP5 `cfl-ui` in-game dialogue adapter: Forms 2 / 6 / 7 / 25.
 *
 * Non-singleton per-call `createCflUiForm` wrapper for:
 * - Form 2 (`cEventTalkS`, `1_1.bin`): big/small talk box, speaker nametag
 *   plates (protagonist gold vs NPC grey from `dialogue.js`), body text with
 *   styled runs, progressive typewriter per-line clips (`tw` / `clips`), wait
 *   cursor (`5:33`/`5:38`), auto/backlog/skip buttons, optional auto/voice
 *   marks, divider line (`5:47`), glow (`5:48`, repeat mode 2), and fade-out
 *   (`5:49`, repeat mode 1).
 * - Form 6 (`cEventTalkB`, `1_5.bin`): full-height talk box (`5:26`), body
 *   text with styled runs + typewriter clips + wait cursor, auto/backlog/skip
 *   buttons, optional auto/voice marks, divider line (`5:47`), glow (`5:48`),
 *   and fade-out (`5:49`).
 * - Form 7 (`cEventTalkN`, `1_6.bin`): narration text panel + two-slot
 *   monologue (`mono`) fade/clip renderer + optional `1022` skip button and
 *   auto mark (hidden at rest when no narration/monologue is mounted).
 * - Form 25 (`cEventCommon`, `1_24.bin`): shared skip button (`1022`, whose
 *   appear leg `1022:2` holds at cut 5 with no `OnSpriteEnd` per
 *   `cEventCommon::OnConstruct`, transitioning to `1022:0` on release) + clue
 *   tray container + shared dialogue state.
 *
 * TalkS/TalkB box and skip sprites mount directly in idle (matching
 * `ShowPrintWindow(1, 0)`), while auto/backlog/nameplate/TalkN-skip appear
 * legs advance strictly through `SPRITE_END` (zero hardcoded `cutIdx`
 * overrides). The wait cursor is never stepped in `processTick` or draw
 * (`cfl-ui` draw stays strictly pure).
 * @module ui/rop5/cfl-ui/ingame/talk-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE, resolveSpriteSet } from '../control.js';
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
  ROP5_TAG_ALIGN,
  ROP5_TAG_END8,
  ROP5_TAG_OFF,
  ROP5_TAG_ON,
  ROP5_TAG_SKIP,
  endTagRoP5,
  isRoP5SmallUi,
  isRoP5TypingEnd,
  normalizeRoP5PrintAlign,
  resolveRoP5NameColors,
  rop5NamePlateAnchor,
  tagStepRoP5,
  typewriterLineClip,
} from '../../dialogue.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../core/sprite-anim.js';
import {
  measureRop5DialogueAdvance,
  measureRop5Text,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_OUTLINE_COLOR = '#000000';
const WAIT_CURSOR_SET = 5;
const WAIT_CURSOR_DATA_IDX = 33;
const WAIT_CURSOR_SMALL_DATA_IDX = 38;
const TYPEWRITER_CLIP_PAD_X = 4;
const TYPEWRITER_CLIP_PAD_Y = 4;
const MONO_CLIP_PAD = 2;
const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder();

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
    autoMark: Object.freeze({ idle: 34, appear: 35, disappear: 36 }),
    voiceMark: Object.freeze({
      big: Object.freeze({ idle: 41, playing: 42, pressed: 43 }),
      small: Object.freeze({ idle: 44, playing: 45, pressed: 46 }),
      touch: 57,
    }),
    advanceTouch: Object.freeze([32, 33, 55]),
    textPanels: Object.freeze({ big: 32, small: 33 }),
    namePlates: Object.freeze({
      bigL: Object.freeze({ container: 12, idle: 13, appear: 14, disappear: 15, text: 16, side: 'L', small: false }),
      smallL: Object.freeze({ container: 17, idle: 18, appear: 19, disappear: 20, text: 21, side: 'L', small: true }),
      bigR: Object.freeze({ container: 22, idle: 23, appear: 24, disappear: 25, text: 26, side: 'R', small: false }),
      smallR: Object.freeze({ container: 27, idle: 28, appear: 29, disappear: 30, text: 31, side: 'R', small: true }),
    }),
    hiddenRegs: Object.freeze([37, 38, 39, 40]),
    defaultShowSkip: true,
    defaultShowMid: true,
    hasWaitCursor: true,
    skipAppearHolds: false,
  }),
  6: Object.freeze({
    kind: 'B',
    margin: ROP5_PRINT_MARGIN.B,
    box: Object.freeze({ container: null, idle: 0, appear: 1, disappear: 2 }),
    skip: Object.freeze({ idle: 3, appear: 4, disappear: 5, pressed: 6, touch: 27 }),
    auto: Object.freeze({ idle: 18, appear: 19, disappear: 20, pressed: 21, touch: 29 }),
    backlog: Object.freeze({ idle: 22, appear: 23, disappear: 24, pressed: 25, touch: 30 }),
    autoMark: Object.freeze({ idle: 7, appear: 8, disappear: 9 }),
    voiceMark: Object.freeze({
      big: Object.freeze({ idle: 14, playing: 15, pressed: 16 }),
      small: Object.freeze({ idle: 14, playing: 15, pressed: 16 }),
      touch: 28,
    }),
    advanceTouch: Object.freeze([26]),
    textPanels: Object.freeze({ big: 17, small: 17 }),
    namePlates: null,
    hiddenRegs: Object.freeze([10, 11, 12, 13]),
    defaultShowSkip: true,
    defaultShowMid: true,
    hasWaitCursor: true,
    skipAppearHolds: false,
  }),
  7: Object.freeze({
    kind: 'NA',
    margin: ROP5_PRINT_MARGIN.NA,
    skip: Object.freeze({ idle: 4, appear: 5, disappear: 6, pressed: 7, touch: 9 }),
    autoMark: Object.freeze({ idle: 1, appear: 2, disappear: 3 }),
    voiceMark: null,
    advanceTouch: Object.freeze([8]),
    textPanels: Object.freeze({ big: 0, small: 0 }),
    namePlates: null,
    hiddenRegs: Object.freeze([]),
    defaultShowSkip: null,
    defaultShowMid: false,
    hasWaitCursor: true,
    skipAppearHolds: false,
  }),
  25: Object.freeze({
    kind: 'COMMON',
    margin: ROP5_PRINT_MARGIN.S,
    skip: Object.freeze({ idle: 0, appear: 1, disappear: 2, pressed: 3, touch: 11 }),
    autoMark: null,
    voiceMark: null,
    advanceTouch: Object.freeze([10]),
    clueContainer: 4,
    textPanels: null,
    namePlates: null,
    hiddenRegs: Object.freeze([]),
    defaultShowSkip: false,
    defaultShowMid: false,
    hasWaitCursor: false,
    skipAppearHolds: true,
  }),
});

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {string} normalized string value. */
function textOf(value) {
  if (value instanceof Uint8Array) return UTF8_DECODER.decode(value);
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

/** @param {any} ctrl ensure a sprite control is playing (preserving cut if already playing). */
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

/** @param {any} value @param {any} alignInput @returns {'top' | 'middle' | 'bottom'} */
function normalizeValignName(value, alignInput) {
  if (value === 'top' || value === 'middle' || value === 'bottom') return value;
  if (value === 'center') return 'middle';
  if (typeof alignInput === 'number' && Number.isInteger(alignInput) && alignInput >= 0 && alignInput <= 8) {
    const row = alignInput % 3;
    if (row === 1) return 'middle';
    if (row === 2) return 'bottom';
  }
  return 'top';
}

/** @param {any} value @returns {number[] | null} sanitized per-line clip widths or null. */
function normalizeClipsArray(value) {
  if (!Array.isArray(value)) return null;
  return value.map((v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0));
}

/** @param {any} tw @returns {any} cloned typewriter snapshot or null. */
function normalizeTypewriter(tw) {
  if (!tw || typeof tw !== 'object' || !Array.isArray(tw.widths)) return null;
  const widths = tw.widths.map((w) => (Number.isFinite(Number(w)) ? Math.max(0, Number(w)) : 0));
  const xs = Array.isArray(tw.xs) && tw.xs.length === widths.length
    ? tw.xs.map((x) => (Number.isFinite(Number(x)) ? Number(x) : 0))
    : widths.map(() => 0);
  return {
    widths,
    xs,
    first: Number.isInteger(tw.first) ? tw.first : 0,
    max: Number.isInteger(tw.max) && tw.max > 0 ? tw.max : 10,
    mode: Number.isInteger(tw.mode) ? tw.mode : 1,
    step: Number.isFinite(Number(tw.step)) ? Number(tw.step) : 10,
    current: Number.isInteger(tw.current) ? tw.current : 0,
    revealed: Number.isFinite(Number(tw.revealed)) ? Math.max(0, Number(tw.revealed)) : 0,
    cursorX: Number.isFinite(Number(tw.cursorX)) ? Number(tw.cursorX) : 0,
  };
}

/** @param {any} value @returns {number | null} positive integer cap or null. */
function normalizeMaxLines(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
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

/** Slice tagged text to `charCount` visible codepoints without splitting tags. */
function sliceVisibleTaggedText(text, charCount) {
  if (!Number.isFinite(charCount) || charCount < 0) return text;
  const limit = Math.trunc(charCount);
  if (limit === 0) return '';
  const bytes = UTF8_ENCODER.encode(text);
  let p = 0;
  let visible = 0;
  while (p < bytes.length && visible < limit) {
    const b = bytes[p];
    if (b === ROP5_TAG_ON || b === ROP5_TAG_ALIGN) {
      p += Math.min(2, bytes.length - p);
    } else if (b === ROP5_TAG_SKIP) {
      p = endTagRoP5(bytes, p + 1, bytes.length);
    } else if (b === ROP5_TAG_OFF || b === ROP5_TAG_END8) {
      p += 1;
    } else {
      p += tagStepRoP5(bytes, p, bytes.length);
      visible += 1;
    }
  }
  return UTF8_DECODER.decode(bytes.subarray(0, p));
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

/** @param {any} src @param {string} key @param {string | null} fallback @returns {string | null} */
function optionalStringField(src, key, fallback) {
  if (!(key in src)) return fallback;
  return src[key] ? String(src[key]) : null;
}

/** @param {any} src @param {any} base @returns {any} text + reveal subset of a dialogue record. */
function normalizeStyleFields(src, base) {
  let text = base.text;
  if ('text' in src) text = textOf(src.text);
  else if ('bytes' in src) text = textOf(src.bytes);
  const alignChanged = 'align' in src;
  const nextValign = ('valign' in src) || alignChanged
    ? normalizeValignName(src.valign, alignChanged ? src.align : undefined)
    : base.valign;
  let nextTw = base.tw;
  if ('tw' in src) nextTw = normalizeTypewriter(src.tw);
  else if ('typewriter' in src) nextTw = normalizeTypewriter(src.typewriter);
  return {
    text,
    align: alignChanged ? normalizeAlignName(src.align) : base.align,
    valign: nextValign,
    maxLines: 'maxLines' in src ? normalizeMaxLines(src.maxLines) : base.maxLines,
    tw: nextTw,
    clips: 'clips' in src ? normalizeClipsArray(src.clips) : base.clips,
    textColor: nonEmptyString(src.textColor, base.textColor),
    outlineColor: nonEmptyString(src.outlineColor, base.outlineColor),
    nameColor: optionalStringField(src, 'nameColor', base.nameColor),
    nameOutlineColor: optionalStringField(src, 'nameOutlineColor', base.nameOutlineColor),
  };
}

/** Merge a string, object, or null into a fresh normalized dialogue record. */
function normalizeDialogue(input, base) {
  if (input === null) {
    return { ...base, text: '', speaker: '', speakerId: -1, tw: null, clips: null };
  }
  const src = typeof input === 'string' ? { text: input } : (input && typeof input === 'object' ? input : {});
  return { ...normalizeStyleFields(src, base), ...normalizeSpeakerFields(src, base) };
}

/** Build a fresh normalized dialogue record. */
function createInitialDialogue(o) {
  return normalizeDialogue(o.dialogue ?? {
    text: o.text ?? o.printText ?? '',
    bytes: o.bytes,
    speaker: o.speaker ?? null,
    speakerId: o.speakerId,
    side: o.side ?? o.speakerSide,
    isMain: o.isMain,
    palette: o.palette,
    speakerRole: o.speakerRole,
    mainCharId: o.mainCharId,
    align: o.align,
    valign: o.valign,
    maxLines: o.maxLines,
    tw: o.tw ?? o.typewriter,
    clips: o.clips,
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
    valign: 'top',
    maxLines: null,
    tw: null,
    clips: null,
    textColor: DEFAULT_TEXT_COLOR,
    outlineColor: DEFAULT_OUTLINE_COLOR,
    nameColor: null,
    nameOutlineColor: null,
  });
}

/** Normalize a mono alpha percent (`0..100`) from `alphaPct` or `alpha` (`0..1` or `0..100`). */
function normalizeMonoAlphaPct(slot, fallbackMono) {
  const pct = slot?.alphaPct ?? fallbackMono?.alphaPct;
  if (Number.isFinite(Number(pct))) return Math.max(0, Math.min(100, Number(pct)));
  const raw = slot?.alpha ?? fallbackMono?.alpha;
  if (!Number.isFinite(Number(raw))) return 100;
  const num = Number(raw);
  const scaled = num >= 0 && num <= 1 ? num * 100 : num;
  return Math.max(0, Math.min(100, scaled));
}

/** Decode mono text from `slot.text` or `slot.bytes` (`Uint8Array` / `number[]`). */
function monoSlotText(slot, fallbackText) {
  if (typeof slot?.text === 'string' && slot.text.length > 0) return slot.text;
  const raw = slot?.bytes;
  if (raw instanceof Uint8Array && raw.length > 0) return UTF8_DECODER.decode(raw);
  if (Array.isArray(raw) && raw.length > 0) return UTF8_DECODER.decode(Uint8Array.from(raw));
  if (typeof raw === 'string' && raw.length > 0) return raw;
  return fallbackText;
}

/** Normalize one monologue slot (returns null if empty). */
function normalizeMonoSlot(slot, fallbackMono, allowTopClips) {
  if (!slot || typeof slot !== 'object') return null;
  const text = monoSlotText(slot, '');
  if (text === '') return null;
  const rawCharCount = slot.charCount ?? (allowTopClips ? fallbackMono?.charCount : null);
  const charCount = rawCharCount !== null && rawCharCount !== undefined && Number.isFinite(Number(rawCharCount))
    ? Math.max(0, Math.trunc(Number(rawCharCount)))
    : null;
  const rawClips = slot.clips ?? (allowTopClips ? fallbackMono?.clips : null);
  const rawTw = slot.tw ?? slot.typewriter ?? (allowTopClips ? (fallbackMono?.tw ?? fallbackMono?.typewriter) : null);
  const rawY = slot.y;
  return {
    text,
    alphaPct: normalizeMonoAlphaPct(slot, fallbackMono),
    charCount,
    clips: normalizeClipsArray(rawClips),
    tw: normalizeTypewriter(rawTw),
    y: Number.isFinite(Number(rawY)) ? Math.trunc(Number(rawY)) : null,
  };
}

/** Normalize a two-slot monologue payload matching `scene.js` / `DrawMonoFade`. */
function normalizeMono(input) {
  if (!input || typeof input !== 'object' || input.active === false) return null;
  const slots = [];
  const rawSlots = Array.isArray(input.slots) ? input.slots : [];
  for (let i = 0; i < rawSlots.length && slots.length < 2; i += 1) {
    const normalized = normalizeMonoSlot(rawSlots[i], input, i === 0);
    if (normalized) slots.push(normalized);
  }
  if (slots.length === 0) {
    const fallbackText = monoSlotText(input, typeof input.args?.[0] === 'string' ? input.args[0] : '');
    const single = fallbackText !== '' ? normalizeMonoSlot({ ...input, text: fallbackText }, input, true) : null;
    if (single) slots.push(single);
  }
  if (slots.length === 0) return null;
  const rawY = input.y;
  return {
    active: true,
    mode: Number.isInteger(input.mode) ? input.mode : 1,
    y: Number.isFinite(Number(rawY)) ? Math.trunc(Number(rawY)) : null,
    slots,
  };
}

/** Detached deep copy of a normalized mono record (or null). */
function cloneMono(mono) {
  if (!mono) return null;
  return {
    active: mono.active,
    mode: mono.mode,
    y: mono.y,
    slots: mono.slots.map((slot) => ({
      ...slot,
      clips: slot.clips ? [...slot.clips] : null,
      tw: slot.tw ? { ...slot.tw, widths: [...slot.tw.widths], xs: [...slot.tw.xs] } : null,
    })),
  };
}

/** Build a fresh normalized UI state record. */
function createInitialState(o) {
  const dlg = o.dialogue && typeof o.dialogue === 'object' ? o.dialogue : {};
  const rawWait = o.showWaitCursor ?? dlg.showWaitCursor;
  const rawTypingEnd = o.typingEnd ?? dlg.typingEnd;
  const hasExplicitTypingEnd = typeof rawTypingEnd === 'boolean';
  return {
    auto: Boolean(o.auto),
    backlog: Boolean(o.backlog),
    skip: Boolean(o.skip),
    pressed: normalizePressed(o.pressed ?? null),
    hideButtons: Boolean(o.hideButtons),
    showSkip: typeof o.showSkip === 'boolean' ? o.showSkip : null,
    showAuto: typeof o.showAuto === 'boolean' ? o.showAuto : null,
    showBacklog: typeof o.showBacklog === 'boolean' ? o.showBacklog : null,
    showAutoMark: Boolean(o.showAutoMark),
    showVoiceMark: Boolean(o.showVoiceMark),
    voicePlaying: Boolean(o.voicePlaying),
    voicePressed: Boolean(o.voicePressed),
    showClue: Boolean(o.showClue),
    showWaitCursor: rawWait !== false,
    typingEnd: rawTypingEnd !== false,
    typingEndOverride: hasExplicitTypingEnd ? rawTypingEnd : null,
    mainCharId: Number.isInteger(o.mainCharId) ? o.mainCharId : 1,
    smallUi: typeof o.smallUi === 'boolean' ? o.smallUi : null,
  };
}

/** Apply a partial state patch onto a copy of `current`. */
function patchState(current, patch) {
  const src = patch && typeof patch === 'object' ? patch : {};
  const next = { ...current };
  const boolKeys = [
    'auto', 'backlog', 'skip', 'hideButtons', 'showClue', 'showWaitCursor',
    'showAutoMark', 'showVoiceMark', 'voicePlaying', 'voicePressed',
  ];
  for (const key of boolKeys) {
    if (key in src) next[key] = Boolean(src[key]);
  }
  if ('typingEnd' in src) {
    next.typingEnd = Boolean(src.typingEnd);
    next.typingEndOverride = typeof src.typingEnd === 'boolean' ? src.typingEnd : null;
  }
  for (const key of ['showSkip', 'showAuto', 'showBacklog', 'smallUi']) {
    if (key in src) next[key] = typeof src[key] === 'boolean' ? src[key] : null;
  }
  if ('pressed' in src) next.pressed = normalizePressed(src.pressed);
  if ('mainCharId' in src && Number.isInteger(src.mainCharId)) next.mainCharId = src.mainCharId;
  return next;
}

/** Determine whether the skip button group should be visible. */
function isSkipVisible(spec, state, dialogue, mono) {
  if (state.hideButtons) return false;
  if (state.pressed === 'skip' || state.skip) return true;
  if (typeof state.showSkip === 'boolean') return state.showSkip;
  if (spec.defaultShowSkip === null) return dialogue.text !== '' || mono !== null;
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

/** Synchronize VoiceMark (`5:34/35/36`) big/small variants and voice touch panel. */
function syncVoiceMark(form, voiceMark, state, small) {
  if (!voiceMark) return;
  const show = Boolean(state.showVoiceMark);
  setHidden(form.controlByReg(voiceMark.touch), !show);
  const allRegs = new Set([
    voiceMark.big.idle, voiceMark.big.playing, voiceMark.big.pressed,
    voiceMark.small.idle, voiceMark.small.playing, voiceMark.small.pressed,
  ]);
  let activeReg = null;
  if (show) {
    const group = small ? voiceMark.small : voiceMark.big;
    if (state.voicePressed) activeReg = group.pressed;
    else if (state.voicePlaying) activeReg = group.playing;
    else activeReg = group.idle;
  }
  for (const reg of allRegs) {
    const ctrl = form.controlByReg(reg);
    const on = reg === activeReg;
    setHidden(ctrl, !on);
    if (on) ensurePlayingIfStopped(ctrl);
    else stopPlaying(ctrl);
  }
}

/** Synchronize every Form 2 / 6 / 7 / 25 control visibility state. */
function syncTalkVisibility(form, spec, runtime) {
  const { state, dialogue, mono, appearDone } = runtime;
  const small = isSmallLayout(state, form);
  for (const reg of spec.hiddenRegs) setHidden(form.controlByReg(reg), true);
  if (spec.bigBox) {
    syncAppearPair(form, spec.bigBox, !small, appearDone);
    syncAppearPair(form, spec.smallBox, small, appearDone);
  }
  if (spec.box) syncAppearPair(form, spec.box, true, appearDone);
  if (spec.namePlates) {
    const wanted = activeNamePlateKey(spec, small, dialogue);
    if (wanted !== runtime.lastPlateKey && wanted !== null) {
      appearDone.delete(spec.namePlates[wanted].appear);
      ensurePlaying(form.controlByReg(spec.namePlates[wanted].appear));
    }
    runtime.lastPlateKey = wanted;
    for (const [key, plate] of Object.entries(spec.namePlates)) {
      syncAppearPair(form, plate, key === wanted, appearDone);
    }
  }
  if (spec.autoMark) syncAppearPair(form, spec.autoMark, state.showAutoMark, appearDone);
  syncVoiceMark(form, spec.voiceMark, state, small);
  if (spec.clueContainer !== undefined) {
    setHidden(form.controlByReg(spec.clueContainer), !state.showClue);
  }
  const skipShown = isSkipVisible(spec, state, dialogue, mono);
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

/** @param {string} align @param {number} x @param {number} wrapW @returns {number} */
function horizontalAnchorX(align, x, wrapW) {
  if (align === 'right') return x + wrapW;
  if (align === 'center') return x + Math.round(wrapW / 2);
  return x;
}

/** @param {string} align @param {number} x @param {number} boxW @param {number} lineW @returns {number} */
function horizontalLineX(align, x, boxW, lineW) {
  if (align === 'center') return x + (boxW - lineW) / 2;
  if (align === 'right') return x + boxW - lineW;
  return x;
}

/** @param {string} valign @param {number} y @param {number} boxH @param {number} totalH @returns {number} */
function verticalBlockY(valign, y, boxH, totalH) {
  if (valign === 'middle') return y + (boxH - totalH) / 2;
  if (valign === 'bottom') return y + boxH - totalH;
  return y;
}

/** @param {any} ctx @returns {boolean} whether Canvas2D clipping is supported. */
function canClip2d(ctx) {
  return Boolean(ctx)
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function'
    && typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
}

/** Paint a text block with per-line horizontal typewriter clip widths. */
function paintClippedTextBlock(ctx, blockOpts, wrappedLines, lineClips, pad) {
  if (!ctx || typeof ctx.fillText !== 'function') return;
  if (!canClip2d(ctx)) {
    paintRop5TextBlock(ctx, blockOpts);
    return;
  }
  const font = blockOpts.font;
  const lineH = font.height;
  const totalH = Math.max(1, wrappedLines.length) * lineH;
  const startY = verticalBlockY(blockOpts.valign ?? 'top', blockOpts.y, blockOpts.h, totalH);
  let revealedLines = 0;
  ctx.save();
  try {
    ctx.beginPath();
    for (let i = 0; i < wrappedLines.length; i += 1) {
      const rawClip = Number(lineClips[i]);
      const clipW = Number.isFinite(rawClip) ? Math.max(0, rawClip) : 0;
      if (clipW <= 0) continue;
      const lineW = measureRop5Text(ctx, wrappedLines[i], font);
      const lineX = horizontalLineX(blockOpts.align ?? 'left', blockOpts.x, blockOpts.w, lineW);
      const lineY = startY + i * lineH;
      const rectW = clipW >= lineW ? lineW + pad.x * 2 : clipW + pad.x;
      ctx.rect(lineX - pad.x, lineY - pad.y, rectW, lineH + pad.y * 2);
      revealedLines += 1;
    }
    if (revealedLines > 0) {
      ctx.clip();
      paintRop5TextBlock(ctx, blockOpts);
    }
  } finally {
    ctx.restore();
  }
}

/** Emit one canonical `text` op (plus full or per-line clipped paint via `paintRop5TextBlock`). */
function paintAndEmitText(arg, spec) {
  const font = spec.font;
  const wrapW = Math.max(0, spec.boxW);
  const valign = spec.valign ?? 'top';
  const alpha01 = Number.isFinite(spec.alpha) ? Math.max(0, Math.min(1, spec.alpha)) : 1;
  const anchorX = horizontalAnchorX(spec.align, spec.x, wrapW);
  const topLeft = cflUiAnchoredBox([anchorX, spec.y, wrapW, font.height], spec.align, 'top');
  const rawWrapped = spec.rows ?? wrapRop5TextLines(arg?.ctx, spec.text, wrapW, font);
  const wrappedLines = spec.maxLines ? rawWrapped.slice(0, spec.maxLines) : rawWrapped;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const paintH = Math.max(topLeft[3], spec.boxH);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    const blockOpts = {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: paintH,
      fill: spec.fill,
      outline: spec.outline,
      align: spec.align,
      valign,
      alpha: alpha01,
      wrap: true,
      ...(spec.rows ? { dialogue: true, firstLine: spec.firstLine } : {}),
      ...(spec.maxLines ? { maxLines: spec.maxLines } : {}),
      ...(spec.noBlockClip ? { clip: false } : {}),
    };
    if (Array.isArray(spec.lineClips)) {
      paintClippedTextBlock(arg.ctx, blockOpts, wrappedLines, spec.lineClips, spec.clipPad ?? {
        x: TYPEWRITER_CLIP_PAD_X,
        y: TYPEWRITER_CLIP_PAD_Y,
      });
    } else {
      paintRop5TextBlock(arg.ctx, blockOpts);
    }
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
      alpha: cflUiAlphaByte(alpha01),
      blend: cflUiBlendMode(null),
      clip,
      wrappedLines: [...wrappedLines],
      styledRuns: parseStyledRuns(spec.text),
    });
  }
  const totalH = Math.max(1, wrappedLines.length) * font.height;
  const startY = verticalBlockY(valign, topLeft[1], paintH, totalH);
  return { topLeft, startY, wrappedLines, clip };
}

/** Measure dialogue endX for the wait cursor (`EFont` skips letterSpace on spaces). */
function emitWaitCursor(arg, emitted, font, anim, small) {
  const lines = emitted.wrappedLines;
  const lastLine = lines.length > 0 ? lines[lines.length - 1] : '';
  const lineW = Math.round(measureRop5DialogueAdvance(arg?.ctx, lastLine, font));
  const dataIdx = small ? WAIT_CURSOR_SMALL_DATA_IDX : WAIT_CURSOR_DATA_IDX;
  const pt = {
    x: emitted.topLeft[0] + lineW,
    y: emitted.startY + Math.max(0, lines.length - 1) * font.height + ROP5_MARKER_DX,
  };
  paintCflUiSprite(arg?.ctx, arg?.assets, WAIT_CURSOR_SET, dataIdx, anim.cutIdx, pt, {
    formId: arg?.form?.formId ?? null,
    form: arg?.form ?? null,
    role: 'wait-cursor',
    panel: 'WaitCursor',
    projectScale: true,
    clip: emitted.clip,
    traceSink: arg?.traceSink,
  });
}

/** Resolve active per-line reveal clips for body text (or null when settled/unclipped). */
function dialogueWindow(dialogue, ctx, wrapW, height, font) {
  const lines = wrapRop5TextLines(ctx, dialogue.text, wrapW, font, true);
  const capacity = Math.max(1, Math.floor(height / font.height));
  const maxLines = Math.min(capacity, dialogue.maxLines ?? capacity, dialogue.tw?.max ?? capacity);
  // A skipped line shows the trailing page. During typing keep the current
  // line in view and clip only the visible rows with their original indices.
  const last = dialogue.tw?.current ?? lines.length - 1;
  const start = Math.max(0, last - maxLines + 1, dialogue.tw?.first ?? 0);
  const firstLine = Math.min(start, Math.max(0, lines.length - maxLines));
  const rows = lines.slice(firstLine, firstLine + maxLines);
  let lineClips = dialogue.clips?.slice(firstLine, firstLine + maxLines) ?? null;
  if (!lineClips && dialogue.tw) lineClips = rows.map((_, i) => typewriterLineClip(dialogue.tw, firstLine + i));
  return { rows, firstLine, maxLines, lineClips };
}

function resolveTypingEnded(dialogue, state) {
  if (state.typingEndOverride !== null) return state.typingEndOverride;
  if (dialogue.tw && Array.isArray(dialogue.tw.widths)) return isRoP5TypingEnd(dialogue.tw);
  return state.typingEnd;
}

/** Resolve per-line clip array for one monologue slot (mode 0 or explicit clips/tw). */
function resolveMonoSlotClips(mono, slot, ctx, viewW, font) {
  if (mono.mode !== 0 && !slot.clips && !slot.tw) return null;
  if (Array.isArray(slot.clips)) return slot.clips;
  if (!slot.tw || !Array.isArray(slot.tw.widths)) return null;
  const lines = wrapRop5TextLines(ctx, slot.text, viewW, font);
  return lines.map((_, idx) => typewriterLineClip(slot.tw, idx));
}

/** Draw up to 2 monologue slots on Form 7 (`TalkN`, matching `DrawMonoFade` / `scene.js`). */
function drawMonoSlots(arg, form, state, mono) {
  if (!mono || mono.slots.length === 0) return;
  const rect = arg?.sender?.rect ?? { x: 0, y: 0, w: 960, h: 640 };
  const small = isSmallLayout(state, form);
  const font = rop5FontSlot(0, small);
  const entries = mono.slots.map((slot) => {
    const clips = resolveMonoSlotClips(mono, slot, arg?.ctx, rect.w, font);
    const displayText = clips === null && slot.charCount !== null
      ? sliceVisibleTaggedText(slot.text, slot.charCount)
      : slot.text;
    const lines = displayText === '' ? [] : wrapRop5TextLines(arg?.ctx, displayText, rect.w, font);
    return {
      slot,
      clips,
      displayText,
      height: Math.max(1, lines.length) * font.height,
    };
  });
  const totalH = entries.reduce((sum, entry) => sum + entry.height, 0);
  const baseY = mono.y !== null ? mono.y : ((rect.h - totalH) >> 1);
  let offsetY = 0;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const slotY = entry.slot.y !== null ? entry.slot.y : rect.y + baseY + offsetY;
    if (entry.displayText !== '' && entry.slot.alphaPct > 0) {
      paintAndEmitText(arg, {
        role: 'mono-slot',
        panel: `TalkMono_${i}`,
        text: entry.displayText,
        x: rect.x,
        y: slotY,
        boxW: rect.w,
        boxH: entry.height,
        align: 'center',
        valign: 'top',
        font,
        fill: DEFAULT_TEXT_COLOR,
        outline: DEFAULT_OUTLINE_COLOR,
        alpha: entry.slot.alphaPct / 100,
        lineClips: entry.clips,
        clipPad: { x: MONO_CLIP_PAD, y: MONO_CLIP_PAD },
        noBlockClip: true,
      });
    }
    offsetY += entry.height;
  }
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

/** Wire all keypress callbacks (`onAdvance`, `onAuto`, `onBacklog`, `onSkip`, `onVoice`). */
function wireTalkKeypress(form, spec, o, hooks) {
  for (const reg of spec.advanceTouch) {
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onAdvance === 'function') o.onAdvance(arg);
    });
  }
  if (spec.skip) {
    wireKeypress(form, spec.skip.touch, (arg) => {
      if (spec.skipAppearHolds && hooks?.onCommonSkipRelease) hooks.onCommonSkipRelease();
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
  if (spec.voiceMark?.touch !== undefined) {
    wireKeypress(form, spec.voiceMark.touch, (arg) => {
      if (typeof o.onVoice === 'function') o.onVoice(arg);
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
  if (spec.autoMark) {
    wireAppearTransition(form, spec.autoMark.appear, spec.autoMark.idle, appearDone, () => false);
  }
  for (const name of BUTTON_NAMES) {
    const group = spec[name];
    if (!group) continue;
    if (name === 'skip' && spec.skipAppearHolds) continue;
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

/** Draw one dialogue body panel (or TalkN mono slots when mono is active). */
function handleBodyPanelDraw(arg, reg, form, spec, ctx) {
  // The original cEventTalkB handler returns false for the pre-paint
  // callback and is invoked again after painting the panel. The normal
  // game coalesces these passes to avoid overprinting the same line.
  const bothStages = spec.kind === 'B' && ctx.preserveDrawStages;
  if (arg?.stage !== 1 && !(bothStages && arg?.stage === 0)) return false;
  const state = ctx.getState();
  const mono = ctx.getMono();
  if (spec.kind === 'NA' && mono) {
    drawMonoSlots(arg, form, state, mono);
    return false;
  }
  const dialogue = ctx.getDialogue();
  if (dialogue.text === '') return false;
  const small = isSmallLayout(state, form);
  const expectedReg = small ? spec.textPanels.small : spec.textPanels.big;
  if (reg !== expectedReg) return false;
  const rect = arg?.sender?.rect ?? { x: 0, y: 0, w: 960, h: 640 };
  const font = rop5FontSlot(0, small);
  const wrapW = Math.max(0, rect.w - spec.margin);
  const windowRows = dialogueWindow(dialogue, arg?.ctx, wrapW, rect.h, font);
  const emitted = paintAndEmitText(arg, {
    role: 'dialogue-body',
    panel: `TalkBox_${spec.kind}`,
    text: dialogue.text,
    x: rect.x,
    y: rect.y,
    boxW: wrapW,
    boxH: rect.h,
    align: dialogue.align,
    valign: dialogue.valign,
    ...windowRows,
    font,
    fill: dialogue.textColor,
    outline: dialogue.outlineColor,
  });
  const typingEnded = resolveTypingEnded(dialogue, state);
  if (spec.hasWaitCursor && typingEnded && state.showWaitCursor) {
    let cursor = ctx.getWaitCursorAnim();
    if (bothStages && arg.stage === 1) {
      const set = arg.assets?.spriteSet?.(WAIT_CURSOR_SET);
      const data = set?.spriteDatas?.[small ? WAIT_CURSOR_SMALL_DATA_IDX : WAIT_CURSOR_DATA_IDX];
      cursor = describeRoP5NextCut(data, cursor).state;
    }
    emitWaitCursor(arg, emitted, font, cursor, small);
  }
  return false;
}

/** Wire body text, wait cursor, mono slots, and nametag text draw hooks. */
function wireTalkDrawHooks(form, spec, ctx) {
  if (spec.textPanels) {
    const panelRegs = new Set([spec.textPanels.big, spec.textPanels.small]);
    for (const reg of panelRegs) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => (
        handleBodyPanelDraw(arg, reg, form, spec, ctx)
      ));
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

/** Detached dialogue snapshot including resolved palette and typewriter fields. */
function snapshotDialogue(dialogue, state) {
  const palette = resolveSpeakerPalette(dialogue, state.mainCharId);
  return {
    ...dialogue,
    tw: dialogue.tw ? { ...dialogue.tw, widths: [...dialogue.tw.widths], xs: [...dialogue.tw.xs] } : null,
    clips: dialogue.clips ? [...dialogue.clips] : null,
    typingEnd: resolveTypingEnded(dialogue, state),
    showWaitCursor: state.showWaitCursor,
    resolvedPalette: palette.palette,
    nameColorHex: palette.fill,
    nameOutlineHex: palette.outline,
    nameColorAbgr: palette.fillAbgr,
    nameOutlineAbgr: palette.outlineAbgr,
  };
}

/** Detached state snapshot (excludes internal override sentinel). */
function snapshotTalkState(state) {
  const { typingEndOverride: _unused, ...pub } = state;
  return pub;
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
 *   bytes?: Uint8Array,
 *   speaker?: any,
 *   speakerId?: number,
 *   side?: 'L' | 'R',
 *   speakerSide?: 'L' | 'R',
 *   isMain?: boolean | null,
 *   palette?: 'main' | 'other' | null,
 *   speakerRole?: 'protagonist' | 'npc' | null,
 *   mainCharId?: number,
 *   align?: string | number,
 *   valign?: 'top' | 'middle' | 'bottom',
 *   maxLines?: number | null,
 *   tw?: any,
 *   typewriter?: any,
 *   clips?: number[] | null,
 *   mono?: any,
 *   typingEnd?: boolean,
 *   preserveDrawStages?: boolean,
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
 *   showAutoMark?: boolean,
 *   showVoiceMark?: boolean,
 *   voicePlaying?: boolean,
 *   voicePressed?: boolean,
 *   showClue?: boolean,
 *   smallUi?: boolean,
 *   onAdvance?: ((arg: any) => void) | null,
 *   onAuto?: ((arg: any) => void) | null,
 *   onBacklog?: ((arg: any) => void) | null,
 *   onSkip?: ((arg: any) => void) | null,
 *   onVoice?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setDialogue: (next: any) => void,
 *   getDialogue: () => any,
 *   setMono: (next: any) => void,
 *   getMono: () => any,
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

  /** @type {any} */
  const runtime = {
    dialogue: createInitialDialogue(o),
    mono: normalizeMono(o.mono ?? o.dialogue?.mono ?? null),
    state: createInitialState(o),
    appearDone: new Set(),
    waitCursorAnim: freshRoP5Anim(WAIT_CURSOR_DATA_IDX),
    lastPlateKey: null,
  };

  // The wait marker advances when the text panel is presented. Asset
  // retries and offscreen UI processing alone must not advance it.
  form.presentationTick = (lookup) => {
    const { dialogue, state } = runtime;
    if (!spec.hasWaitCursor || !dialogue.text || !state.showWaitCursor || !resolveTypingEnded(dialogue, state)) return;
    const small = isSmallLayout(state, form);
    const set = resolveSpriteSet(lookup, WAIT_CURSOR_SET);
    const data = set?.spriteDatas?.[small ? WAIT_CURSOR_SMALL_DATA_IDX : WAIT_CURSOR_DATA_IDX];
    if (!data) return;
    const stages = spec.kind === 'B' && o.preserveDrawStages ? 2 : 1;
    for (let i = 0; i < stages; i += 1) {
      runtime.waitCursorAnim = describeRoP5NextCut(data, runtime.waitCursorAnim).state;
    }
  };
  const processTick = form.processTick;
  form.processTick = (lookup, present = false) => {
    const changed = processTick(lookup);
    if (present) form.presentationTick(lookup);
    return changed;
  };
  const sync = () => syncTalkVisibility(form, spec, runtime);
  seedImmediateIdlePairs(spec, runtime.appearDone);
  wireTalkKeypress(form, spec, o, {
    onCommonSkipRelease() {
      runtime.appearDone.add(spec.skip.appear);
      sync();
    },
  });
  wireAllAppearPairs(form, spec, runtime.appearDone, () => runtime.state);
  wireTalkDrawHooks(form, spec, {
    preserveDrawStages: o.preserveDrawStages === true,
    getDialogue: () => runtime.dialogue,
    getMono: () => runtime.mono,
    getState: () => runtime.state,
    getWaitCursorAnim: () => runtime.waitCursorAnim,
  });

  sync();

  return {
    form,
    setDialogue(next) {
      const prevText = runtime.dialogue.text;
      runtime.dialogue = normalizeDialogue(next, runtime.dialogue);
      if (next && typeof next === 'object') {
        if ('mono' in next) runtime.mono = normalizeMono(next.mono);
        if ('typingEnd' in next) {
          runtime.state = {
            ...runtime.state,
            typingEnd: Boolean(next.typingEnd),
            typingEndOverride: typeof next.typingEnd === 'boolean' ? next.typingEnd : null,
          };
        } else if ('tw' in next || 'typewriter' in next) {
          runtime.state = { ...runtime.state, typingEndOverride: null };
        }
        if ('showWaitCursor' in next) {
          runtime.state = { ...runtime.state, showWaitCursor: Boolean(next.showWaitCursor) };
        }
      }
      if (runtime.dialogue.text !== prevText) runtime.waitCursorAnim = freshRoP5Anim(WAIT_CURSOR_DATA_IDX);
      sync();
    },
    getDialogue: () => snapshotDialogue(runtime.dialogue, runtime.state),
    setMono(next) {
      runtime.mono = normalizeMono(next);
      sync();
    },
    getMono: () => cloneMono(runtime.mono),
    setState(patch) {
      if (patch && typeof patch === 'object' && 'mono' in patch) {
        runtime.mono = normalizeMono(patch.mono);
      }
      runtime.state = patchState(runtime.state, patch);
      sync();
    },
    getState: () => snapshotTalkState(runtime.state),
  };
}
