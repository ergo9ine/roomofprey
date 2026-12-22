// @ts-check
/** RoP5 `cfl-ui` hub adapter: Options Form 14 (`1_13.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded `OPTION_WIRING` rows in `ui/screens.js` (OnConstruct
 * 0x102614): tab buttons 145/147, row arrows
 * 25/26, 39/40, 76/77, 90/91, 104/105, Cancel 143, Default 144. Each text
 * op paints exactly once, on its wired text panel (gameplay regs
 * 11/12/20/34/48, sound regs 61/62/63/71/85/99; slot 0 via `rop5FontSlot`,
 * 38px / height 50 on 960x640, `#f6ffc1`/`#616509`; slot-1 footer 20px)
 * with canonical `rop5-draw-trace-v1` fields. The stage-0 backdrop hook
 * on the root host (reg 0) paints the static backdrop layer via
 * `paintCflUiSprite`: from the main menu `SET_72:0` + `SET_470:0`,
 * otherwise the in-game `21:23` tile at its native origin (-159,-79),
 * while the scrolling `17:23` grid (reg 4) and its `17:24` appear leg
 * (reg 5) animate through the form's real sprite controls when
 * `!fromMainMenu`. Tab visibility is hydrated from the blob tree
 * (gameplay container reg 10, sound container reg 60) so the inactive
 * tab never draws; appear-leg sprites play once and hand off to their
 * idle partners via `SPRITE_END`, and pressed-state sprite overlays
 * stay hidden at rest and swap in only via `setPressedReg`.
 * @module ui/rop5/cfl-ui/forms/options-form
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
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

/** Default option values (spec defaults; levels are 0..10 steps). */
const DEFAULT_OPTIONS = Object.freeze({
  vib: false, push: false, bg: 5, eff: 5, voice: 5, memberNo: '0', version: '1.0.0',
});
const LEVEL_KEYS = Object.freeze(['bg', 'eff', 'voice']);
const ROW_FILL = '#f6ffc1';
const ROW_OUTLINE = '#616509';
const FOOTER_FILL = '#a8a333';
const FOOTER_OUTLINE = '#2e2c01';
const CANCEL_REG = 143;
const DEFAULT_REG = 144;
const GAMEPLAY_TAB_REG = 145;
const SOUND_TAB_REG = 147;
const BACKDROP_REG = 0;

/** Row-arrow actions by wired reg (`OPTION_WIRING` rows/dirs). */
const ROW_ACTIONS = Object.freeze({
  25: Object.freeze({ setting: 'vib', kind: 'toggle' }),
  26: Object.freeze({ setting: 'vib', kind: 'toggle' }),
  39: Object.freeze({ setting: 'push', kind: 'toggle' }),
  40: Object.freeze({ setting: 'push', kind: 'toggle' }),
  76: Object.freeze({ setting: 'bg', kind: 'level', dir: -1 }),
  77: Object.freeze({ setting: 'bg', kind: 'level', dir: 1 }),
  90: Object.freeze({ setting: 'eff', kind: 'level', dir: -1 }),
  91: Object.freeze({ setting: 'eff', kind: 'level', dir: 1 }),
  104: Object.freeze({ setting: 'voice', kind: 'level', dir: -1 }),
  105: Object.freeze({ setting: 'voice', kind: 'level', dir: 1 }),
});

/** DRAW text-panel reg -> role painted by that panel's post-draw hook. */
const TEXT_PANEL_ROLES = Object.freeze({
  11: 'vibTitle', 12: 'pushTitle', 20: 'vibValue', 34: 'pushValue', 48: 'footer',
  61: 'bgTitle', 62: 'effTitle', 63: 'voiceTitle',
  71: 'bgValue', 85: 'effValue', 99: 'voiceValue',
});

/**
 * Visibility groups hydrated from the `1_13.bin` tree + `options-paint`
 * active regs: gameplay container reg 10 (+ its panels/rows/tab sprites),
 * sound container reg 60 (+ its panels/rows/tab sprites), always-on
 * chrome, and the backdrop host reg 0.
 */
const REG_GROUPS = Object.freeze({
  0: 'chrome', 7: 'chrome', 109: 'chrome', 112: 'chrome', 115: 'chrome',
  118: 'chrome', 121: 'chrome', 122: 'chrome', 125: 'chrome', 126: 'chrome',
  10: 'gameplay', 11: 'gameplay', 12: 'gameplay', 13: 'gameplay', 14: 'gameplay',
  17: 'gameplay', 18: 'gameplay', 20: 'gameplay', 21: 'gameplay', 22: 'gameplay',
  27: 'gameplay', 28: 'gameplay', 31: 'gameplay', 32: 'gameplay', 34: 'gameplay',
  35: 'gameplay', 36: 'gameplay', 41: 'gameplay', 44: 'gameplay', 46: 'gameplay',
  48: 'gameplay', 49: 'gameplay', 51: 'gameplay', 53: 'gameplay', 55: 'gameplay',
  57: 'gameplay', 58: 'gameplay', 59: 'gameplay', 133: 'gameplay', 134: 'gameplay',
  136: 'gameplay', 137: 'gameplay',
  60: 'sound', 61: 'sound', 62: 'sound', 63: 'sound', 64: 'sound', 65: 'sound',
  68: 'sound', 69: 'sound', 71: 'sound', 72: 'sound', 73: 'sound', 78: 'sound',
  79: 'sound', 82: 'sound', 83: 'sound', 85: 'sound', 86: 'sound', 87: 'sound',
  92: 'sound', 93: 'sound', 96: 'sound', 97: 'sound', 99: 'sound', 100: 'sound',
  101: 'sound', 106: 'sound', 129: 'sound', 130: 'sound', 140: 'sound', 141: 'sound',
});

/** Rest -> pressed sprite-reg pairs (`options-paint` press pairs). */
const PRESS_PAIRS = Object.freeze([
  Object.freeze([121, 122]), Object.freeze([125, 126]),
  Object.freeze([129, 130]), Object.freeze([133, 134]),
  Object.freeze([136, 137]), Object.freeze([140, 141]),
  Object.freeze([44, 46]), Object.freeze([49, 51]), Object.freeze([53, 55]),
  Object.freeze([13, 14]), Object.freeze([21, 22]), Object.freeze([17, 18]),
  Object.freeze([27, 28]), Object.freeze([35, 36]), Object.freeze([31, 32]),
  Object.freeze([64, 65]), Object.freeze([72, 73]), Object.freeze([68, 69]),
  Object.freeze([78, 79]), Object.freeze([86, 87]), Object.freeze([82, 83]),
  Object.freeze([92, 93]), Object.freeze([100, 101]), Object.freeze([96, 97]),
]);
const REST_TO_PRESSED = Object.freeze(Object.fromEntries(PRESS_PAIRS.map(([rest, pressed]) => [rest, pressed])));
const PRESSED_TO_REST = Object.freeze(Object.fromEntries(PRESS_PAIRS.map(([rest, pressed]) => [pressed, rest])));

/**
 * Normalize a pressed-reg argument to the canonical pressed sprite
 * reg: a rest sprite reg maps to its pressed partner, a pressed
 * sprite reg passes through, anything else (non-integer) becomes
 * `null` (rest).
 * @param {any} reg @returns {number | null}
 */
function normalizePressedReg(reg) {
  if (!Number.isInteger(reg)) return null;
  const partner = REST_TO_PRESSED[/** @type {any} */ (reg)];
  return partner !== undefined ? partner : reg;
}
/** Backdrop containers the stage-0 paint owns (stay pruned; regs 4/5 animate live). */
const BACKDROP_TREE_REGS = Object.freeze([1, 2, 3]);
/** In-game static backdrop tile at its native origin (`17:23` runs live on regs 4/5). */
const IN_GAME_BACKDROP = Object.freeze([
  Object.freeze({ setNo: 21, dataIdx: 23, x: -159, y: -79 }),
]);
/**
 * Native appear-leg -> idle sprite reg pairs (`1_13.bin` startup staging).
 * Each appear sprite plays once, then hands off to its idle partner on `SPRITE_END`.
 */
const APPEAR_PAIRS = Object.freeze([
  Object.freeze([5, 4]),
  Object.freeze([110, 109]),
  Object.freeze([116, 115]),
  Object.freeze([119, 118]),
  Object.freeze([122, 121]),
  Object.freeze([137, 136]),
]);
/** Idle sprite regs whose parent container rect defines their native clip (`28:23` / `28:24`). */
const PARENT_CLIPPED_REGS = Object.freeze([115, 116]);

/** @param {any} value @param {number} fallback @returns {number} 0..10 level. */
function clampLevel(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(10, Math.max(0, Math.trunc(n)));
}

/** @param {any} value @returns {string} footer-safe string form. */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * Normalize a (partial) options record onto the spec defaults.
 * @param {any} source @param {any} base current values for missing keys
 * @returns {any} fresh options object
 */
function normalizeOptions(source, base) {
  const src = source && typeof source === 'object' ? source : {};
  const out = { ...base };
  if ('vib' in src) out.vib = Boolean(src.vib);
  if ('push' in src) out.push = Boolean(src.push);
  for (const key of LEVEL_KEYS) {
    if (key in src) out[key] = clampLevel(src[key], base[key]);
  }
  if ('memberNo' in src) out.memberNo = textOf(src.memberNo);
  if ('version' in src) out.version = textOf(src.version);
  return out;
}

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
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

/** Apply a sprite control's parent container rect as its clip when valid. */
function applyParentClip(ctrl) {
  const rect = ctrl?.parent?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctrl.clip = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

/** Synchronize one appear-leg -> idle sprite reg pair. */
function syncAppearPair(form, appearReg, idleReg, ctx) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  if (appearReg === 5 && ctx.fromMainMenu) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const group = REG_GROUPS[idleReg];
  if ((group === 'gameplay' || group === 'sound') && group !== ctx.tab) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const pressedPartner = REST_TO_PRESSED[idleReg];
  if (ctx.pressedReg !== null && (ctx.pressedReg === appearReg || ctx.pressedReg === pressedPartner)) {
    setHidden(appearCtrl, false);
    setHidden(idleCtrl, true);
    return;
  }
  const done = ctx.appearDone.has(appearReg);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
}

/**
 * Paint one text spec and emit its canonical op (pure draw hook body).
 * Converts anchored native `[anchorX, anchorY, w, h]` specs to top-left
 * `[left, top, w, h]` via `cflUiAnchoredBox` so both Canvas2D (`valign: 'top'`)
 * and `compareTraces` match native VCENTRE centering verbatim.
 * @param {any} arg DRAW payload @param {any} spec text spec
 */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const anchorBox = spec.box;
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, anchorBox[2], font);
  const totalH = Math.max(anchorBox[3], Math.max(1, wrappedLines.length) * font.height);
  const box = cflUiAnchoredBox(
    [anchorBox[0], anchorBox[1], anchorBox[2], totalH],
    spec.align,
    spec.valign ?? 'middle',
  );
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text, font, x: box[0], y: box[1], w: box[2], h: box[3],
      fill: spec.fill, outline: spec.outline, align: spec.align, valign: 'top', wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box,
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0], y: box[1], w: box[2], h: box[3],
    anchorX: anchorBox[0],
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
    wrappedLines: [...wrappedLines],
  });
}

/** @param {any} value @returns {string} ON/OFF copy for a toggle value. */
function toggleText(value) {
  return value ? 'ON' : 'OFF';
}

/** @param {number} level @returns {string} OFF at 0, else the step number. */
function levelText(level) {
  return level === 0 ? 'OFF' : String(level);
}

/** @param {any} ctx @returns {boolean} true when ctx supports save/translate/scale/restore. */
function hasCtxTransform(ctx) {
  return Boolean(
    ctx
    && typeof ctx.save === 'function'
    && typeof ctx.translate === 'function'
    && typeof ctx.scale === 'function'
    && typeof ctx.restore === 'function',
  );
}

/**
 * Paint `SET_72:0` at native integer zoom using `translate` + `scale`.
 * Applies `clip` in screen space before transforming so `paintCflUiSprite`
 * never clips in scaled coordinates, while emitting screen-space trace ops.
 * @param {any} ctx
 * @param {any} arg
 * @param {{ setNo: number, dataIdx: number, x: number, y: number, scale: number }} spec
 * @param {number[]} clip
 * @param {any} targetForm
 */
function paintScaledBackdrop(ctx, arg, spec, clip, targetForm) {
  const traceSink = typeof arg?.traceSink === 'function' ? arg.traceSink : null;
  const scaledSink = traceSink
    ? (/** @type {any} */ op) => traceSink({
      ...op,
      x: Math.round(spec.x + op.x * spec.scale),
      y: Math.round(spec.y + op.y * spec.scale),
      w: Math.round(op.w * spec.scale),
      h: Math.round(op.h * spec.scale),
      clip,
    })
    : null;
  ctx.save();
  try {
    if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
      ctx.beginPath();
      ctx.rect(clip[0], clip[1], clip[2], clip[3]);
      ctx.clip();
    }
    ctx.translate(spec.x, spec.y);
    ctx.scale(spec.scale, spec.scale);
    paintCflUiSprite(ctx, arg?.assets ?? null, spec.setNo, spec.dataIdx, 0, { x: 0, y: 0 }, {
      traceSink: scaledSink,
      form: targetForm,
      role: 'backdrop',
      panel: `SET_${spec.setNo}:${spec.dataIdx}`,
    });
  } finally {
    ctx.restore();
  }
}

/**
 * Create an Options hub adapter (Form 14) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_13.bin`
 * @param {{ surface?: any, fromMainMenu?: boolean, pressedReg?: number | null, initialOptions?: any, onChange?: ((change: any) => void) | null, onClose?: ((arg: any) => void) | null, onDefault?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, fromMainMenu: boolean, getBackdropSets: () => number[], getTab: () => string, setTab: (next: string) => void, getPressedReg: () => number | null, setPressedReg: (reg: number | null) => void, getOptions: () => any, setOptions: (patch: any) => void }}
 */
export function createCflUiOptionsForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const fromMainMenu = Boolean(o.fromMainMenu);
  const backdropHost = form.controlByReg(BACKDROP_REG) ?? form.roots[0] ?? null;
  const appearDone = new Set();
  let tab = 'gameplay';
  let pressedReg = normalizePressedReg(o.pressedReg ?? null);
  let options = normalizeOptions(o.initialOptions ?? {}, { ...DEFAULT_OPTIONS });

  /** Snapshot handed to host callbacks (flat options plus nested copy). */
  const snapshot = () => ({ ...options, tab, options: { ...options } });
  const notifyChange = () => {
    if (typeof o.onChange === 'function') o.onChange(snapshot());
  };

  /** @param {any} spec text spec @returns {any} */
  const rowSpec = (spec) => ({ ...spec, fill: ROW_FILL, outline: ROW_OUTLINE });

  /**
   * Hydrate tree visibility for the active tab + appear + pressed state:
   * the inactive tab container/panels/sprites prune cleanly, uncompleted
   * appear-leg sprites show ahead of their idle partners, pressed overlays
   * stay hidden at rest, and the stage-0 backdrop host (reg 0) is always
   * visible. Runs on construction and on state changes only — never in draw.
   */
  const syncTabVisibility = () => {
    for (const [regText, group] of Object.entries(REG_GROUPS)) {
      const reg = Number(regText);
      let visible = group === 'chrome' || group === tab;
      const pressedPartner = REST_TO_PRESSED[reg];
      if (pressedPartner !== undefined && pressedReg === pressedPartner) visible = false;
      const restPartner = PRESSED_TO_REST[reg];
      if (restPartner !== undefined && pressedReg !== reg) visible = false;
      setHidden(form.controlByReg(reg), !visible);
    }
    // The transparent hit panels are separate from the animated artwork.
    // The blob starts them hidden until their tab becomes active.
    for (const id of Object.keys(ROW_ACTIONS)) {
      const reg = Number(id);
      setHidden(form.controlByReg(reg), (reg < 60 ? 'gameplay' : 'sound') !== tab);
    }
    for (const reg of [CANCEL_REG, DEFAULT_REG, GAMEPLAY_TAB_REG, SOUND_TAB_REG]) {
      setHidden(form.controlByReg(reg), false);
    }
    for (const reg of BACKDROP_TREE_REGS) setHidden(form.controlByReg(reg), true);
    const appearCtx = { fromMainMenu, tab, pressedReg, appearDone };
    for (const [appearReg, idleReg] of APPEAR_PAIRS) {
      syncAppearPair(form, appearReg, idleReg, appearCtx);
    }
    setHidden(backdropHost, false);
  };

  /** @param {string} next activate a tab (visibility sync + change notify). */
  const activateTab = (next) => {
    tab = next === 'sound' ? 'sound' : 'gameplay';
    syncTabVisibility();
    notifyChange();
  };

  /** Text specs for the active tab (native anchored VCENTRE boxes). */
  const textSpecs = () => {
    const view = form.surface ?? { width: 960, height: 640 };
    const slot0 = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    if (tab === 'sound') return soundSpecs(slot0);
    return gameplaySpecs(slot0);
  };

  /** @param {any} slot0 @returns {any[]} gameplay-tab specs */
  function gameplaySpecs(slot0) {
    return [
      rowSpec({ role: 'vibTitle', panel: 'GamePlay_TextLine1', text: '진동', box: [424, 224, 224, 50], align: 'right', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'pushTitle', panel: 'GamePlay_TextLine2', text: '게임 알림', box: [424, 285, 224, 50], align: 'right', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'vibValue', panel: 'GamePlay_Line1_Text', text: toggleText(options.vib), box: [652, 224, 250, 50], align: 'center', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'pushValue', panel: 'GamePlay_Line2_Text', text: toggleText(options.push), box: [652, 285, 250, 50], align: 'center', valign: 'middle', font: slot0 }),
      {
        role: 'footer', panel: 'IDVersionText',
        text: `카카오 회원번호 : ${options.memberNo}\n현재 버전 : ${options.version}`,
        box: [560, 434, 589, 24], align: 'center', valign: 'middle', font: ROP5_FONT_SLOTS.slot1,
        fill: FOOTER_FILL, outline: FOOTER_OUTLINE,
      },
    ];
  }

  /** @param {any} slot0 @returns {any[]} sound-tab specs */
  function soundSpecs(slot0) {
    return [
      rowSpec({ role: 'bgTitle', panel: 'Sound_TextLine1', text: '배경음', box: [424, 259, 224, 50], align: 'right', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'effTitle', panel: 'Sound_TextLine2', text: '효과음', box: [424, 320, 224, 50], align: 'right', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'voiceTitle', panel: 'Sound_TextLine3', text: '음성', box: [424, 381, 224, 50], align: 'right', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'bgValue', panel: 'Sound_Line1_Text', text: levelText(options.bg), box: [652, 259, 250, 50], align: 'center', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'effValue', panel: 'Sound_Line2_Text', text: levelText(options.eff), box: [652, 320, 250, 50], align: 'center', valign: 'middle', font: slot0 }),
      rowSpec({ role: 'voiceValue', panel: 'Sound_Line3_Text', text: levelText(options.voice), box: [652, 381, 250, 50], align: 'center', valign: 'middle', font: slot0 }),
    ];
  }

  /** Sprite sets behind this adapter (no trace op is emitted for them). */
  const getBackdropSets = () => (fromMainMenu ? [72, 470] : [21, 17]);

  /**
   * Backdrop paint specs at their exact native origins (cut 0).
   * @returns {ReadonlyArray<{ setNo: number, dataIdx: number, x: number, y: number, scale?: number }>}
   */
  const backdropSpecs = () => {
    if (!fromMainMenu) return IN_GAME_BACKDROP;
    const view = form.surface ?? { width: 960, height: 640 };
    const viewW = Number.isFinite(view.width) && view.width > 0 ? view.width : 960;
    const viewH = Number.isFinite(view.height) && view.height > 0 ? view.height : 640;
    const zoomPct = Math.max(1, Math.floor((viewH * 100) / 768));
    const scale = zoomPct / 100;
    const tileW = Math.max(1, Math.round(512 * scale));
    const originX = Math.trunc((viewW - tileW * 3) / 2);
    return Object.freeze([
      Object.freeze({ setNo: 72, dataIdx: 0, x: originX, y: 1, scale }),
      Object.freeze({ setNo: 470, dataIdx: 0, x: -159, y: -79 }),
    ]);
  };

  /** Stage-0 backdrop: really paint the backdrop sprites onto `ctx`. */
  const emitBackdrop = (/** @type {any} */ arg) => {
    const ctx = arg?.ctx ?? null;
    const targetForm = arg?.form ?? form;
    const clip = cflUiClipRect(arg?.sender ?? null, arg?.form ?? null);
    const traceSink = typeof arg?.traceSink === 'function' ? arg.traceSink : null;
    for (const spec of backdropSpecs()) {
      if (fromMainMenu && spec.setNo === 72 && typeof spec.scale === 'number' && hasCtxTransform(ctx)) {
        paintScaledBackdrop(ctx, arg, { ...spec, scale: spec.scale }, clip, targetForm);
        continue;
      }
      paintCflUiSprite(ctx, arg?.assets ?? null, spec.setNo, spec.dataIdx, 0, { x: spec.x, y: spec.y }, {
        traceSink,
        form: targetForm,
        clip,
        role: 'backdrop',
        panel: `SET_${spec.setNo}:${spec.dataIdx}`,
      });
    }
  };

  /** @param {any} action row action descriptor */
  const applyRowAction = (action) => {
    if (action.kind === 'toggle') options[action.setting] = !options[action.setting];
    else options[action.setting] = clampLevel(options[action.setting] + action.dir, options[action.setting]);
    notifyChange();
  };

  /** @param {number} reg @param {() => void} action release-inside action */
  const wireKeypress = (reg, action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      action();
      return true;
    });
  };

  for (const [regText, action] of Object.entries(ROW_ACTIONS)) {
    wireKeypress(Number(regText), () => applyRowAction(action));
  }
  wireKeypress(GAMEPLAY_TAB_REG, () => activateTab('gameplay'));
  wireKeypress(SOUND_TAB_REG, () => activateTab('sound'));
  wireKeypress(DEFAULT_REG, () => {
    options = normalizeOptions({}, { ...options, vib: false, push: false, bg: 5, eff: 5, voice: 5 });
    if (typeof o.onDefault === 'function') o.onDefault(snapshot());
    notifyChange();
  });
  wireKeypress(CANCEL_REG, () => {
    if (typeof o.onClose === 'function') o.onClose({ reason: 'cancel' });
  });

  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof o.onClose === 'function') o.onClose({ reason: 'sprite-end' });
      return false;
    });
  });

  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (pressedReg === appearReg || appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }

  for (const reg of PARENT_CLIPPED_REGS) applyParentClip(form.controlByReg(reg));

  if (backdropHost && typeof backdropHost.setEventHandler === 'function') {
    backdropHost.setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 0) emitBackdrop(arg);
      return false;
    });
  }
  for (const [regText, role] of Object.entries(TEXT_PANEL_ROLES)) {
    form.setEventHandler(Number(regText), CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      const spec = textSpecs().find((entry) => entry.role === role);
      if (spec) paintTextSpec(arg, spec);
      return false;
    });
  }

  syncTabVisibility();

  return {
    form,
    fromMainMenu,
    getBackdropSets,
    getTab() {
      return tab;
    },
    setTab(next) {
      tab = next === 'sound' ? 'sound' : 'gameplay';
      syncTabVisibility();
    },
    getPressedReg() {
      return pressedReg;
    },
    setPressedReg(reg) {
      pressedReg = normalizePressedReg(reg);
      syncTabVisibility();
    },
    getOptions() {
      return { ...options };
    },
    setOptions(patch) {
      options = normalizeOptions(patch ?? {}, options);
    },
  };
}
