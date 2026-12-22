// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Montage (Form 39, `1_38.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for Form 39:
 * - BGLayer (`reg 0`) emits the backdrop scrim rect (alpha 128); ForeLayer
 *   (`reg 89`) emits the fade rect (alpha 0 at rest).
 * - All `SET_455` widget, dialog, frame, and overlay sprites render directly
 *   through the retained control tree with parent-panel clip inheritance;
 *   every appear/open -> idle hand-off runs strictly via `SPRITE_END` and
 *   `processTick` (zero hardcoded `cutIdx` overrides).
 * - All 16 Korean labels render in slot 1 (20px, lineHeight 24,
 *   baselineOffset 19) using `rop5FontSlot(1)`, `paintRop5TextBlock`, and
 *   `cflUiAnchoredBox`.
 * - Keypress activation callbacks fire strictly on `CFL_UI_TOUCH_TYPE.RELEASE_IN`.
 * - Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/minigames/montage-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../draw-container.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import {
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';
import { ROP5_MONTAGE_PARTS } from '../../../core/minigames/montage.js';

const MONTAGE_FORM_ID = 39;
const DEFAULT_SCRIM_ALPHA = 128;
const DEFAULT_FADE_ALPHA = 0;
const TESTIMONY_BODY_TOP_OFFSET = 16;
const TESTIMONY_BODY_LINE_STEP = 30;
const NATIVE_SLOT1_LINE_HEIGHT = 24;
const NATIVE_SLOT1_BASELINE = 19;

const TEXT_COLORS = Object.freeze({
  part: Object.freeze({ fill: '#79a8af', outline: '#161e1f' }),
  button: Object.freeze({ fill: '#d8fafd', outline: '#000000' }),
  body: Object.freeze({ fill: '#93d0d9', outline: '#161e1f' }),
});

const DEFAULT_PART_LABELS = Object.freeze(['얼굴형', '머리형', '눈', '코', '입']);
const DEFAULT_CANCEL_LABEL = '취소';
const DEFAULT_OK_LABEL = '완성';
const DEFAULT_TESTIMONY_LABEL = '증언';
const DEFAULT_TESTIMONY_TITLE = 'File 07-023. 범인 인상착의에 대한 증언 모음';
const DEFAULT_TESTIMONY_BODY = Object.freeze([
  '- 범인은 약간 길고 둥근 계란형의 얼굴형을 갖고 있다.',
  '- 앞머리 가르마를 오른쪽에서 왼쪽으로 늘어뜨렸다.',
  '- 크고 약간 처진 눈을 갖고 있었다.',
  '- 눈썹은 조금 위로 올라가 있었다.',
  '- 입은 크지도 작지도 않고, 윗입술은 얇고 아랫입술은 도톰했다.',
  '- 콧날이 날렵하고 콧선이 뚜렸했다.',
  '- 미인이었지만 나이가 어린 여성으로 보이지는 않았다.',
]);
const DEFAULT_CHECK_LABEL = '확인';
const DEFAULT_YES_LABEL = '예';
const DEFAULT_NO_LABEL = '아니오';

/** Form 39 (`1_38.bin`) register map. */
const REGS = Object.freeze({
  bgLayer: 0,
  arrows: Object.freeze([
    Object.freeze({ idle: 1, appear: 2, pressed: 3, touch: 76, part: 0, dir: 0 }),
    Object.freeze({ idle: 4, appear: 5, pressed: 6, touch: 77, part: 0, dir: 1 }),
    Object.freeze({ idle: 7, appear: 8, pressed: 9, touch: 78, part: 1, dir: 0 }),
    Object.freeze({ idle: 10, appear: 11, pressed: 12, touch: 79, part: 1, dir: 1 }),
    Object.freeze({ idle: 13, appear: 14, pressed: 15, touch: 80, part: 2, dir: 0 }),
    Object.freeze({ idle: 16, appear: 17, pressed: 18, touch: 81, part: 2, dir: 1 }),
    Object.freeze({ idle: 19, appear: 20, pressed: 21, touch: 82, part: 3, dir: 0 }),
    Object.freeze({ idle: 22, appear: 23, pressed: 24, touch: 83, part: 3, dir: 1 }),
    Object.freeze({ idle: 25, appear: 26, pressed: 27, touch: 84, part: 4, dir: 0 }),
    Object.freeze({ idle: 28, appear: 29, pressed: 30, touch: 85, part: 4, dir: 1 }),
  ]),
  partTexts: Object.freeze([31, 32, 33, 34, 35]),
  cancel: Object.freeze({ idle: 36, appear: 37, pressed: 38, text: 39, touch: 86 }),
  ok: Object.freeze({ idle: 40, appear: 41, pressed: 42, text: 43, touch: 87 }),
  portrait: 44,
  testimonyBtn: Object.freeze({ idle: 45, appear: 46, pressed: 47, text: 48, touch: 88 }),
  acceptContainer: 49,
  acceptDlg: Object.freeze({ idle: 50, open: 51, close: 52, text: 53 }),
  yes: Object.freeze({ idle: 54, appear: 55, pressed: 56, text: 57, touch: 62 }),
  no: Object.freeze({ idle: 58, appear: 59, pressed: 60, text: 61, touch: 63 }),
  testimonyContainer: 64,
  testimonyDlg: Object.freeze({ idle: 65, open: 66, close: 67, title: 68, body: 69 }),
  check: Object.freeze({ idle: 70, appear: 71, pressed: 72, text: 73, touch: 74 }),
  editContainer: 75,
  foreLayer: 89,
});

const VALID_PHASES = new Set([
  'intro',
  'edit',
  'accept-ok',
  'accept-cancel',
  'testimony',
  'open-fade',
  'close-fade',
]);

const PART_PANEL_ALIASES = Object.freeze(buildPartPanelAliases());

const PRESSED_ALIASES = Object.freeze({
  ...PART_PANEL_ALIASES,
  cancel: 'cancel',
  ok: 'ok',
  confirm: 'ok',
  testimony: 'testimony',
  help: 'testimony',
  yes: 'yes',
  no: 'no',
  check: 'check',
  'testimony-check': 'check',
});

/** Build alias table for all 10 part stepper arrows. */
function buildPartPanelAliases() {
  /** @type {Record<string, string>} */
  const map = {};
  for (let i = 0; i < ROP5_MONTAGE_PARTS.length; i += 1) {
    const id = ROP5_MONTAGE_PARTS[i].id;
    map[`${id}-left`] = `${id}-left`;
    map[`${id}-prev`] = `${id}-left`;
    map[`${id}-right`] = `${id}-right`;
    map[`${id}-next`] = `${id}-right`;
  }
  return map;
}

/** Resolve native slot-1 font metrics with Form 39's 24/19 line/baseline metrics. */
function montageFontSpec() {
  return {
    ...rop5FontSlot(1),
    height: NATIVE_SLOT1_LINE_HEIGHT,
    baselineOffset: NATIVE_SLOT1_BASELINE,
  };
}

/** @param {any} value @returns {string} */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any} value @param {number} fallback @returns {number} */
function clampByte(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const scaled = n > 0 && n < 1 ? Math.round(n * 255) : Math.round(n);
  return Math.min(255, Math.max(0, scaled));
}

/** @param {any} arg @returns {boolean} */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {string} */
function normalizePhase(value) {
  if (typeof value !== 'string') return 'intro';
  const key = value.trim().toLowerCase().replace(/_/g, '-');
  if (key === 'acceptok') return 'accept-ok';
  if (key === 'acceptcancel') return 'accept-cancel';
  if (key === 'openfade') return 'open-fade';
  if (key === 'closefade') return 'close-fade';
  return VALID_PHASES.has(key) ? key : 'intro';
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return PRESSED_ALIASES[key] ?? null;
}

/** @param {any} raw @returns {number[]} */
function normalizeSelections(raw) {
  const src = Array.isArray(raw) ? raw : [];
  return ROP5_MONTAGE_PARTS.map((part, idx) => {
    const val = Number(src[idx]);
    if (!Number.isFinite(val)) return -1;
    const trunc = Math.trunc(val);
    if (trunc < 0) return -1;
    return Math.min(part.count - 1, trunc);
  });
}

/** @param {any} raw @returns {string[]} */
function normalizePartLabels(raw) {
  const src = Array.isArray(raw) ? raw : [];
  return DEFAULT_PART_LABELS.map((fallback, idx) => {
    const item = src[idx];
    return item !== undefined && item !== null ? String(item) : fallback;
  });
}

/** @param {any} raw @returns {string[]} */
function normalizeBodyLines(raw) {
  if (!Array.isArray(raw)) return [...DEFAULT_TESTIMONY_BODY];
  return raw.map((line) => textOf(line));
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

/** @param {any} ctrl @param {number} [mode] */
function startCtrl(ctrl, mode) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(mode !== undefined ? mode : (ctrl.repeatMode ?? 0));
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl */
function stopCtrl(ctrl) {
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

/** Recursively inherit parent panel clips (intersected with surface) on every sprite leaf. */
function syncAllSpriteClips(form) {
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  const visit = (/** @type {any} */ ctrl) => {
    if (!ctrl) return;
    if (ctrl.kind === 3 && ctrl.parent?.rect) {
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
    for (const child of ctrl.children ?? []) visit(child);
  };
  for (const root of form.roots ?? []) visit(root);
}

/** Parse `\x07<digit>` / `\x0b` inline colour tags into canonical `styledRuns`. */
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
function initialTextFields(o) {
  return {
    partLabels: normalizePartLabels(o.partLabels),
    cancelLabel: o.cancelLabel !== undefined ? textOf(o.cancelLabel) : DEFAULT_CANCEL_LABEL,
    okLabel: o.okLabel !== undefined ? textOf(o.okLabel) : DEFAULT_OK_LABEL,
    testimonyLabel: o.testimonyLabel !== undefined ? textOf(o.testimonyLabel) : DEFAULT_TESTIMONY_LABEL,
    testimonyTitle: o.testimonyTitle !== undefined ? textOf(o.testimonyTitle) : DEFAULT_TESTIMONY_TITLE,
    testimonyBody: normalizeBodyLines(o.testimonyBody),
    checkLabel: o.checkLabel !== undefined ? textOf(o.checkLabel) : DEFAULT_CHECK_LABEL,
    acceptOkText: o.acceptOkText !== undefined ? textOf(o.acceptOkText) : '',
    acceptCancelText: o.acceptCancelText !== undefined ? textOf(o.acceptCancelText) : '',
    yesLabel: o.yesLabel !== undefined ? textOf(o.yesLabel) : DEFAULT_YES_LABEL,
    noLabel: o.noLabel !== undefined ? textOf(o.noLabel) : DEFAULT_NO_LABEL,
  };
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const explicitPhase = o.phase !== undefined;
  const phase = normalizePhase(o.phase);
  const rawTab = Number(o.activeTab);
  const activeTab = Number.isInteger(rawTab) ? Math.max(0, Math.min(4, rawTab)) : 0;
  return {
    phase,
    prevPhase: null,
    autoOpenTestimony: !explicitPhase || phase === 'intro',
    activeTab,
    selections: normalizeSelections(o.selections ?? o.picks),
    ...initialTextFields(o),
    scrimAlpha: o.scrimAlpha !== undefined ? clampByte(o.scrimAlpha, DEFAULT_SCRIM_ALPHA) : DEFAULT_SCRIM_ALPHA,
    fadeAlpha: o.fadeAlpha !== undefined ? clampByte(o.fadeAlpha, DEFAULT_FADE_ALPHA) : DEFAULT_FADE_ALPHA,
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
    portraitSet: Number.isInteger(o.portraitSet) ? o.portraitSet : null,
    portrait: o.portrait && typeof o.portrait === 'object' ? o.portrait : null,
    partChangeFx: o.partChangeFx ?? null,
  };
}

/** @param {any} state @param {any} patch */
function patchTextFields(state, patch) {
  if ('partLabels' in patch) state.partLabels = normalizePartLabels(patch.partLabels);
  if ('cancelLabel' in patch) state.cancelLabel = textOf(patch.cancelLabel);
  if ('okLabel' in patch) state.okLabel = textOf(patch.okLabel);
  if ('testimonyLabel' in patch) state.testimonyLabel = textOf(patch.testimonyLabel);
  if ('testimonyTitle' in patch) state.testimonyTitle = textOf(patch.testimonyTitle);
  if ('testimonyBody' in patch) state.testimonyBody = normalizeBodyLines(patch.testimonyBody);
  if ('checkLabel' in patch) state.checkLabel = textOf(patch.checkLabel);
  if ('acceptOkText' in patch) state.acceptOkText = textOf(patch.acceptOkText);
  if ('acceptCancelText' in patch) state.acceptCancelText = textOf(patch.acceptCancelText);
  if ('yesLabel' in patch) state.yesLabel = textOf(patch.yesLabel);
  if ('noLabel' in patch) state.noLabel = textOf(patch.noLabel);
}

/** Clear appear/open completion flags when re-entering a dialog phase. */
function resetPhaseAppearFlags(state, prevPhase, appearDone) {
  const next = state.phase;
  if (next === 'edit' && prevPhase !== 'edit') {
    appearDone.delete(REGS.ok.appear);
  }
  const enteringAccept = (next === 'accept-ok' || next === 'accept-cancel')
    && prevPhase !== 'accept-ok' && prevPhase !== 'accept-cancel';
  if (enteringAccept) {
    appearDone.delete(REGS.acceptDlg.open);
    appearDone.delete(REGS.yes.appear);
    appearDone.delete(REGS.no.appear);
  }
  if (next === 'testimony' && prevPhase !== 'testimony') {
    appearDone.delete(REGS.testimonyDlg.open);
    appearDone.delete(REGS.check.appear);
  }
}

/** @param {any} state @param {any} patch */
function patchMediaFields(state, patch) {
  if ('partChangeFx' in patch) state.partChangeFx = patch.partChangeFx;
  if ('scrimAlpha' in patch) state.scrimAlpha = clampByte(patch.scrimAlpha, state.scrimAlpha);
  if ('fadeAlpha' in patch) state.fadeAlpha = clampByte(patch.fadeAlpha, state.fadeAlpha);
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
  if ('portraitSet' in patch) state.portraitSet = Number.isInteger(patch.portraitSet) ? patch.portraitSet : null;
  if ('portrait' in patch) state.portrait = patch.portrait && typeof patch.portrait === 'object' ? patch.portrait : null;
}

/** @param {any} state @param {any} patch @param {Set<number>} appearDone */
function applyStatePatch(state, patch, appearDone) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch) {
    const nextPhase = normalizePhase(patch.phase);
    if (nextPhase !== state.phase) {
      state.prevPhase = state.phase;
      state.phase = nextPhase;
      state.autoOpenTestimony = nextPhase === 'intro';
      resetPhaseAppearFlags(state, state.prevPhase, appearDone);
    }
  }
  if ('activeTab' in patch && Number.isInteger(patch.activeTab)) {
    state.activeTab = Math.max(0, Math.min(4, patch.activeTab));
  }
  if ('selections' in patch || 'picks' in patch) {
    state.selections = normalizeSelections(patch.selections ?? patch.picks);
  }
  patchMediaFields(state, patch);
  patchTextFields(state, patch);
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    prevPhase: state.prevPhase,
    activeTab: state.activeTab,
    selections: [...state.selections],
    partLabels: [...state.partLabels],
    cancelLabel: state.cancelLabel,
    okLabel: state.okLabel,
    testimonyLabel: state.testimonyLabel,
    testimonyTitle: state.testimonyTitle,
    testimonyBody: [...state.testimonyBody],
    checkLabel: state.checkLabel,
    acceptOkText: state.acceptOkText,
    acceptCancelText: state.acceptCancelText,
    yesLabel: state.yesLabel,
    noLabel: state.noLabel,
    scrimAlpha: state.scrimAlpha,
    fadeAlpha: state.fadeAlpha,
    pressedPanel: state.pressedPanel,
  };
}

/** Sync one `(idle, appear, pressed[, text, touch])` button group. */
function syncButtonGroup(form, group, enabled, pressed, appearDone) {
  const idleCtrl = form.controlByReg(group.idle);
  const appearCtrl = form.controlByReg(group.appear);
  const pressedCtrl = form.controlByReg(group.pressed);
  const textCtrl = group.text !== undefined ? form.controlByReg(group.text) : null;
  const touchCtrl = group.touch !== undefined ? form.controlByReg(group.touch) : null;
  if (!enabled) {
    setHidden(idleCtrl, true);
    stopCtrl(idleCtrl);
    setHidden(appearCtrl, true);
    stopCtrl(appearCtrl);
    setHidden(pressedCtrl, true);
    setHidden(textCtrl, true);
    setHidden(touchCtrl, true);
    return;
  }
  const done = appearDone.has(group.appear);
  setHidden(pressedCtrl, !(pressed && done));
  if (pressed && done) {
    setHidden(idleCtrl, true);
    stopCtrl(idleCtrl);
    setHidden(appearCtrl, true);
    stopCtrl(appearCtrl);
    setHidden(textCtrl, false);
    setHidden(touchCtrl, false);
    return;
  }
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  setHidden(textCtrl, !done);
  setHidden(touchCtrl, !done);
  if (done) {
    stopCtrl(appearCtrl);
    if (isVisibleCtrl(idleCtrl)) return;
    startCtrl(idleCtrl);
    return;
  }
  stopCtrl(idleCtrl);
  if (wasAppearHidden) startCtrl(appearCtrl);
}

/** Sync the 10 arrow steppers, part labels, cancel, ok, and testimony buttons. */
function syncEditCluster(form, state, appearDone) {
  for (const arrow of REGS.arrows) {
    const key = `${ROP5_MONTAGE_PARTS[arrow.part].id}-${arrow.dir ? 'right' : 'left'}`;
    syncButtonGroup(form, arrow, true, state.pressedPanel === key, appearDone);
  }
  syncButtonGroup(form, REGS.cancel, true, state.pressedPanel === 'cancel', appearDone);
  const okEnabled = state.phase === 'edit' || appearDone.has(REGS.ok.appear);
  syncButtonGroup(form, REGS.ok, okEnabled, state.pressedPanel === 'ok', appearDone);
  syncButtonGroup(form, REGS.testimonyBtn, true, state.pressedPanel === 'testimony', appearDone);
  // This rail sits above the dialogs and overlaps the testimony check button.
  setHidden(form.controlByReg(REGS.editContainer), state.phase !== 'edit' && state.phase !== 'intro');
}

/** Sync the accept dialog container and its open/idle/yes/no controls. */
function syncAcceptDialog(form, state, appearDone) {
  const active = state.phase === 'accept-ok' || state.phase === 'accept-cancel';
  setHidden(form.controlByReg(REGS.acceptContainer), !active);
  const idleCtrl = form.controlByReg(REGS.acceptDlg.idle);
  const openCtrl = form.controlByReg(REGS.acceptDlg.open);
  const closeCtrl = form.controlByReg(REGS.acceptDlg.close);
  setHidden(closeCtrl, true);
  stopCtrl(closeCtrl);
  if (!active) {
    setHidden(idleCtrl, true);
    stopCtrl(idleCtrl);
    setHidden(openCtrl, true);
    stopCtrl(openCtrl);
    setHidden(form.controlByReg(REGS.acceptDlg.text), true);
    syncButtonGroup(form, REGS.yes, false, false, appearDone);
    syncButtonGroup(form, REGS.no, false, false, appearDone);
    return;
  }
  const done = appearDone.has(REGS.acceptDlg.open);
  const wasOpenHidden = !isVisibleCtrl(openCtrl);
  setHidden(openCtrl, done);
  setHidden(idleCtrl, !done);
  setHidden(form.controlByReg(REGS.acceptDlg.text), !done);
  if (done) {
    stopCtrl(openCtrl);
    syncButtonGroup(form, REGS.yes, true, state.pressedPanel === 'yes', appearDone);
    syncButtonGroup(form, REGS.no, true, state.pressedPanel === 'no', appearDone);
    return;
  }
  stopCtrl(idleCtrl);
  if (wasOpenHidden) startCtrl(openCtrl);
  syncButtonGroup(form, REGS.yes, false, false, appearDone);
  syncButtonGroup(form, REGS.no, false, false, appearDone);
}

/** Sync the testimony dialog container and its open/idle/check controls. */
function syncTestimonyDialog(form, state, appearDone) {
  const active = state.phase === 'testimony';
  setHidden(form.controlByReg(REGS.testimonyContainer), !active);
  const idleCtrl = form.controlByReg(REGS.testimonyDlg.idle);
  const openCtrl = form.controlByReg(REGS.testimonyDlg.open);
  const closeCtrl = form.controlByReg(REGS.testimonyDlg.close);
  setHidden(closeCtrl, true);
  stopCtrl(closeCtrl);
  if (!active) {
    setHidden(idleCtrl, true);
    stopCtrl(idleCtrl);
    setHidden(openCtrl, true);
    stopCtrl(openCtrl);
    setHidden(form.controlByReg(REGS.testimonyDlg.title), true);
    setHidden(form.controlByReg(REGS.testimonyDlg.body), true);
    syncButtonGroup(form, REGS.check, false, false, appearDone);
    return;
  }
  const done = appearDone.has(REGS.testimonyDlg.open);
  const wasOpenHidden = !isVisibleCtrl(openCtrl);
  setHidden(openCtrl, done);
  setHidden(idleCtrl, !done);
  setHidden(form.controlByReg(REGS.testimonyDlg.title), !done);
  setHidden(form.controlByReg(REGS.testimonyDlg.body), !done);
  if (done) {
    stopCtrl(openCtrl);
    syncButtonGroup(form, REGS.check, true, state.pressedPanel === 'check', appearDone);
    return;
  }
  stopCtrl(idleCtrl);
  if (wasOpenHidden) startCtrl(openCtrl);
  syncButtonGroup(form, REGS.check, false, false, appearDone);
}

/** Paint + emit one canonical full-viewport rect op (pure draw). */
function emitRectOp(arg, form, role, panel, alphaByte) {
  const view = viewSize(form);
  const box = [0, 0, view.width, view.height];
  const ctx2d = arg?.ctx;
  if (ctx2d && typeof ctx2d.fillRect === 'function') {
    const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
    if (canSave) ctx2d.save();
    try {
      ctx2d.globalAlpha = alphaByte / 255;
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(box[0], box[1], box[2], box[3]);
    } finally {
      if (canSave) ctx2d.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? MONTAGE_FORM_ID,
    role,
    panel,
    box: [...box],
    color: '#000000',
    alpha: cflUiAlphaByte(alphaByte / 255),
    blend: cflUiBlendMode(null),
    clip: [...box],
  });
}

/** Build canonical `rop5-draw-trace-v1` text op payload. */
function buildTextTraceOp(arg, spec, font, topLeft, clip, wrappedLines) {
  return {
    kind: 'text',
    formId: arg?.form?.formId ?? MONTAGE_FORM_ID,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: topLeft,
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.color,
    outlineColor: spec.outlineColor,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip,
    wrappedLines: [...wrappedLines],
    styledRuns: parseStyledRuns(spec.text),
  };
}

/** Paint + emit one canonical slot-1 text op (pure draw). */
function emitTextOp(arg, spec) {
  if (spec.text === '') return;
  const font = montageFontSpec();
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
      fill: spec.color,
      outline: spec.outlineColor,
      alpha: 1,
      align: spec.align,
      valign: spec.valign,
      wrap: false,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink(buildTextTraceOp(arg, spec, font, topLeft, clip, wrappedLines));
}

/** Emit centered/middle label inside `arg.sender.rect` using native truncation. */
function emitCenteredPanelText(arg, role, panel, text, palette) {
  const r = arg?.sender?.rect;
  if (!r || text === '') return;
  const cx = Math.trunc(r.x + r.w / 2);
  const cy = Math.trunc(r.y + r.h / 2);
  emitTextOp(arg, {
    role,
    panel,
    text,
    anchorBox: [cx, cy, r.w, NATIVE_SLOT1_LINE_HEIGHT],
    align: 'center',
    valign: 'middle',
    color: palette.fill,
    outlineColor: palette.outline,
  });
}

/** Format one part label with optional `(pick+1/count)` suffix once selected. */
function formatPartLabel(state, idx) {
  const base = state.partLabels[idx] ?? '';
  const pick = state.selections[idx];
  if (!Number.isInteger(pick) || pick < 0) return base;
  return `${base} (${pick + 1}/${ROP5_MONTAGE_PARTS[idx].count})`;
}

/** Resolve ordered portrait layer sprite data indices (hairBack..hairFront). */
function resolvePortraitLayers(p, selections) {
  const [face, hair, eye, nose, mouth] = selections;
  return [
    p.hairBack?.[hair],
    p.face?.[face],
    p.eye?.[eye],
    p.nose?.[nose],
    p.mouth?.[mouth],
    p.hairFront?.[hair],
  ];
}

/** Paint optional portrait composite layers in native draw order. */
function emitPortraitLayers(arg, state) {
  const p = state.portrait;
  const r = arg?.sender?.rect;
  if (!p || !r || state.portraitSet === null || state.selections[0] < 0) return;
  const layers = resolvePortraitLayers(p, state.selections);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const formId = arg?.form?.formId ?? MONTAGE_FORM_ID;
  for (const dataIdx of layers) {
    if (!Number.isInteger(dataIdx) || dataIdx < 0) continue;
    paintCflUiSprite(arg.ctx, arg.assets, state.portraitSet, dataIdx, 0, { x: r.x, y: r.y }, {
      form: arg.form,
      formId,
      role: 'montage-portrait',
      panel: 'pnlMontageArea',
      clip,
      traceSink: arg.traceSink,
    });
  }
}

/** Wire pure stage-0/stage-1 draw hooks for rects, portrait, and all 16 labels. */
function wireDrawHandlers(form, state) {
  form.setEventHandler(REGS.bgLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitRectOp(arg, form, 'montage-scrim', 'BGLayer', state.scrimAlpha);
    return false;
  });
  form.setEventHandler(REGS.foreLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitRectOp(arg, form, 'montage-fade', 'ForeLayer', state.fadeAlpha);
    return false;
  });
  for (let i = 0; i < REGS.partTexts.length; i += 1) {
    const reg = REGS.partTexts[i];
    const partId = ROP5_MONTAGE_PARTS[i].id;
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) {
        emitCenteredPanelText(arg, `montage-part-${partId}`, `PartTxt_${i}`, formatPartLabel(state, i), TEXT_COLORS.part);
      }
      return false;
    });
  }
  form.setEventHandler(REGS.portrait, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitPortraitLayers(arg, state);
    const fx = state.partChangeFx;
    if (fx) {
      const { x, y } = arg.sender.rect;
      paintCflUiSprite(arg.ctx, arg.assets, fx.set, fx.data, fx.cutIdx, { x, y }, {
        form, formId: form.formId, role: 'montage-part-change',
        clip: cflUiClipRect(arg.clip ?? arg.sender, form), traceSink: arg.traceSink,
      });
    }
    return false;
  });
  wireButtonTextDraws(form, state);
  wireDialogTextDraws(form, state);
}

/** Wire cancel/ok/testimony/yes/no/check button text DRAW hooks. */
function wireButtonTextDraws(form, state) {
  /** @type {Array<[number, string, string, () => string]>} */
  const buttons = [
    [REGS.cancel.text, 'montage-cancel', 'CancelBtnTxt', () => state.cancelLabel],
    [REGS.ok.text, 'montage-ok', 'OKBtnTxt', () => state.okLabel],
    [REGS.testimonyBtn.text, 'montage-testimony', 'TestimonyBtnTxt', () => state.testimonyLabel],
    [REGS.yes.text, 'montage-yes', 'YesBtnTxt', () => state.yesLabel],
    [REGS.no.text, 'montage-no', 'NoBtnTxt', () => state.noLabel],
    [REGS.check.text, 'montage-check', 'CheckBtnTxt', () => state.checkLabel],
  ];
  for (const [reg, role, panel, readText] of buttons) {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) emitCenteredPanelText(arg, role, panel, readText(), TEXT_COLORS.button);
      return false;
    });
  }
}

/** Wire accept/testimony dialog title and body text DRAW hooks. */
function wireDialogTextDraws(form, state) {
  form.setEventHandler(REGS.acceptDlg.text, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const text = state.phase === 'accept-ok' ? state.acceptOkText : state.acceptCancelText;
    emitCenteredPanelText(arg, 'montage-accept-text', 'AcceptDlgTxt', text, TEXT_COLORS.part);
    return false;
  });
  form.setEventHandler(REGS.testimonyDlg.title, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitCenteredPanelText(arg, 'montage-testimony-title', 'TestimonyTitle', state.testimonyTitle, TEXT_COLORS.part);
    return false;
  });
  form.setEventHandler(REGS.testimonyDlg.body, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const r = arg?.sender?.rect;
    if (!r) return false;
    state.testimonyBody.forEach((/** @type {string} */ line, idx) => {
      emitTextOp(arg, {
        role: 'montage-testimony-body',
        panel: 'TestimonyBody',
        text: line,
        anchorBox: [r.x, r.y + TESTIMONY_BODY_TOP_OFFSET + idx * TESTIMONY_BODY_LINE_STEP, r.w, NATIVE_SLOT1_LINE_HEIGHT],
        align: 'left',
        valign: 'top',
        color: TEXT_COLORS.body.fill,
        outlineColor: TEXT_COLORS.body.outline,
      });
    });
    return false;
  });
}

/** @param {any} form @param {any} group @param {Set<number>} appearDone @param {() => void} [onDone] */
function wireButtonAppear(form, group, appearDone, onDone) {
  form.setEventHandler(group.appear, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(group.appear)) return false;
    appearDone.add(group.appear);
    const appearCtrl = form.controlByReg(group.appear);
    const idleCtrl = form.controlByReg(group.idle);
    setHidden(appearCtrl, true);
    stopCtrl(appearCtrl);
    setHidden(idleCtrl, false);
    startCtrl(idleCtrl);
    if (group.text !== undefined) setHidden(form.controlByReg(group.text), false);
    if (group.touch !== undefined) setHidden(form.controlByReg(group.touch), false);
    if (typeof onDone === 'function') onDone();
    return true;
  });
  form.setEventHandler(group.idle, CFL_UI_EVENT.SPRITE_END, () => false);
}

/** Wire all appear/open -> idle `SPRITE_END` transitions (zero hardcoded cutIdx). */
function wireAppearHandlers(form, state, appearDone, syncVisibility) {
  for (const arrow of REGS.arrows) wireButtonAppear(form, arrow, appearDone);
  wireButtonAppear(form, REGS.cancel, appearDone);
  wireButtonAppear(form, REGS.ok, appearDone);
  wireButtonAppear(form, REGS.testimonyBtn, appearDone, () => {
    if (!state.autoOpenTestimony) return;
    state.autoOpenTestimony = false;
    state.prevPhase = state.phase;
    state.phase = 'testimony';
    appearDone.delete(REGS.testimonyDlg.open);
    appearDone.delete(REGS.check.appear);
    syncVisibility();
  });
  wireButtonAppear(form, REGS.yes, appearDone);
  wireButtonAppear(form, REGS.no, appearDone);
  wireButtonAppear(form, REGS.check, appearDone);
  form.setEventHandler(REGS.acceptDlg.open, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(REGS.acceptDlg.open)) return false;
    appearDone.add(REGS.acceptDlg.open);
    setHidden(form.controlByReg(REGS.acceptDlg.open), true);
    stopCtrl(form.controlByReg(REGS.acceptDlg.open));
    setHidden(form.controlByReg(REGS.acceptDlg.idle), false);
    setHidden(form.controlByReg(REGS.acceptDlg.text), false);
    syncButtonGroup(form, REGS.yes, true, state.pressedPanel === 'yes', appearDone);
    syncButtonGroup(form, REGS.no, true, state.pressedPanel === 'no', appearDone);
    return true;
  });
  form.setEventHandler(REGS.testimonyDlg.open, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(REGS.testimonyDlg.open)) return false;
    appearDone.add(REGS.testimonyDlg.open);
    setHidden(form.controlByReg(REGS.testimonyDlg.open), true);
    stopCtrl(form.controlByReg(REGS.testimonyDlg.open));
    setHidden(form.controlByReg(REGS.testimonyDlg.idle), false);
    setHidden(form.controlByReg(REGS.testimonyDlg.title), false);
    setHidden(form.controlByReg(REGS.testimonyDlg.body), false);
    syncButtonGroup(form, REGS.check, true, state.pressedPanel === 'check', appearDone);
    return true;
  });
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire release-inside keypress callbacks (PRESS never triggers activation). */
function wireInputHandlers(form, o) {
  for (let i = 0; i < REGS.partTexts.length; i += 1) {
    const reg = REGS.partTexts[i];
    const partId = ROP5_MONTAGE_PARTS[i].id;
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onSelectTab === 'function') {
        o.onSelectTab({ ...arg, panel: `PartTxt_${i}`, regIndex: reg, tabIndex: i, partIndex: i, partId });
      }
    });
  }
  for (const arrow of REGS.arrows) {
    const partId = ROP5_MONTAGE_PARTS[arrow.part].id;
    const panel = `${partId}-${arrow.dir ? 'right' : 'left'}`;
    wireKeypress(form, arrow.touch, (arg) => {
      const payload = { ...arg, panel, regIndex: arrow.touch, partIndex: arrow.part, partId, dir: arrow.dir };
      const stepCb = arrow.dir ? o.onNextPart : o.onPrevPart;
      if (typeof stepCb === 'function') stepCb(payload);
      if (typeof o.onSelectPart === 'function') o.onSelectPart(payload);
    });
  }
  wireKeypress(form, REGS.cancel.touch, (arg) => {
    if (typeof o.onCancel === 'function') o.onCancel({ ...arg, panel: 'cancel', action: 'cancel', regIndex: REGS.cancel.touch });
  });
  wireKeypress(form, REGS.ok.touch, (arg) => {
    if (typeof o.onConfirm === 'function') o.onConfirm({ ...arg, panel: 'ok', action: 'ok', regIndex: REGS.ok.touch });
  });
  wireKeypress(form, REGS.testimonyBtn.touch, (arg) => {
    if (typeof o.onHelp === 'function') o.onHelp({ ...arg, panel: 'testimony', action: 'testimony', regIndex: REGS.testimonyBtn.touch });
  });
  wireKeypress(form, REGS.yes.touch, (arg) => {
    if (typeof o.onConfirm === 'function') o.onConfirm({ ...arg, panel: 'yes', action: 'yes', regIndex: REGS.yes.touch });
  });
  wireKeypress(form, REGS.no.touch, (arg) => {
    if (typeof o.onCancel === 'function') o.onCancel({ ...arg, panel: 'no', action: 'no', regIndex: REGS.no.touch });
  });
  wireKeypress(form, REGS.check.touch, (arg) => {
    if (typeof o.onConfirm === 'function') o.onConfirm({ ...arg, panel: 'check', action: 'check', regIndex: REGS.check.touch });
  });
}

/**
 * Create a Montage minigame adapter (Form 39, `1_38.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_38.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   activeTab?: number,
 *   selections?: number[],
 *   picks?: number[],
 *   partLabels?: string[],
 *   cancelLabel?: string,
 *   okLabel?: string,
 *   testimonyLabel?: string,
 *   testimonyTitle?: string,
 *   testimonyBody?: string[],
 *   checkLabel?: string,
 *   acceptOkText?: string,
 *   acceptCancelText?: string,
 *   yesLabel?: string,
 *   noLabel?: string,
 *   scrimAlpha?: number,
 *   fadeAlpha?: number,
 *   phase?: string,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   portraitSet?: number | null,
 *   portrait?: any,
 *   partChangeFx?: any,
 *   onSelectTab?: ((arg: any) => void) | null,
 *   onPrevPart?: ((arg: any) => void) | null,
 *   onNextPart?: ((arg: any) => void) | null,
 *   onSelectPart?: ((arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onHelp?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: Record<string, any>) => any,
 *   getState: () => any,
 *   setPressedPanel: (panel: string | null) => string | null,
 *   getPressedPanel: () => string | null,
 * }}
 */
export function createCflUiMontageForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: Number.isInteger(o.formId) ? o.formId : MONTAGE_FORM_ID,
  });
  const state = createInitialState(o);
  const appearDone = new Set();

  const syncVisibility = () => {
    syncEditCluster(form, state, appearDone);
    syncAcceptDialog(form, state, appearDone);
    syncTestimonyDialog(form, state, appearDone);
  };

  syncAllSpriteClips(form);
  wireInputHandlers(form, o);
  wireAppearHandlers(form, state, appearDone, syncVisibility);
  wireDrawHandlers(form, state);
  syncVisibility();

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) syncAllSpriteClips(form);
    return changed;
  };

  return {
    form,
    setState(patch) {
      applyStatePatch(state, patch, appearDone);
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
