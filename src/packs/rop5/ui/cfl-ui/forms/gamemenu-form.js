// @ts-check
/** RoP5 `cfl-ui` hub adapter: GameMenu Form 4 (`1_3.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded `GAMEMENU_WIRING` rows in `ui/screens.js` (OnConstruct
 * 0x101da4): GameMenuBG 0 (draw), MainGoalText 49 (draw), SubGoalText 50
 * (draw), LocationText 57 (draw), CancelBut 58, SaveBut 59, StoryBut 60,
 * CollBut 61, SystemBut 62 (keypress). Draw is pure: the `#353c23`
 * scrim rect (alpha 204/255) plus goal/location text (slot 0 via
 * `rop5FontSlot`, 38px on 960x640, `#ffffff`/`#1d7fb7`; slot-1 sub-goals
 * 20px; top-left boxes via `cflUiAnchoredBox` and inherited `arg.clip`)
 * painted and emitted as structured ops exactly once per draw, on their
 * wired panels (regs 49/50/57 stage-1). The unread badge paints the
 * real `SET_30` sprite circle (`GameUtil_UIHandler_UpdateCount`, data
 * 0/1/2 by digit count) on CollBut (reg 61, stage-1) BEFORE the count
 * digits, only while `unreadCount > 0`. Rest visibility and parent panel
 * clips are hydrated from the blob tree on construction: Stage-1
 * appear-leg sprites play once and hand off to their idle partners via
 * `SPRITE_END`, with `4:16` (reg 35) triggering the Stage-2 `SET_10`
 * appear legs. Hover/pressed/close overlays stay hidden at rest, and
 * `setPressedReg` swaps in the pressed variant (default `null` = rest).
 * @module ui/rop5/cfl-ui/forms/gamemenu-form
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
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const BACKDROP_REG = 0;
const MAIN_GOAL_REG = 49;
const SUB_GOAL_REG = 50;
const LOCATION_REG = 57;
const CANCEL_REG = 58;
const COLL_BUT_REG = 61;
/** Keypress action buttons by wired reg (`GAMEMENU_WIRING` panels). */
const ACTION_BY_REG = Object.freeze({
  59: Object.freeze({ panel: 'SaveBut', kind: 'save' }),
  60: Object.freeze({ panel: 'StoryBut', kind: 'story' }),
  61: Object.freeze({ panel: 'CollBut', kind: 'collection' }),
  62: Object.freeze({ panel: 'SystemBut', kind: 'system' }),
});
const SCRIM_COLOR = '#353c23';
const SCRIM_ALPHA_BYTE = 204;
const GOAL_FILL = '#ffffff';
const GOAL_OUTLINE = '#1d7fb7';
const SUBGOAL_FILL = '#ffffff';
const SUBGOAL_OUTLINE = '#000000';
/** `SET_30` unread badge variants (`GameUtil_UIHandler_UpdateCount`). */
const BADGE_X = Object.freeze({ 0: 796, 1: 801, 2: 790 });
const BADGE_W = Object.freeze({ 0: 46, 1: 35, 2: 57 });
const BADGE_Y = 153;
const BADGE_H = 34;

/**
 * Rest -> pressed sprite pairs as control regs (`gamemenu-paint`
 * `GAMEMENU_PRESS`: Save `4:3`->`4:5`, Story `4:7`->`4:9`, Coll
 * `4:11`->`4:13`, System `4:15`->`4:17`, Cancel `263:0`->`263:2`).
 */
const PRESS_PAIRS = Object.freeze([
  Object.freeze([16, 18]), Object.freeze([20, 22]),
  Object.freeze([24, 26]), Object.freeze([34, 36]),
  Object.freeze([38, 40]),
]);
const REST_TO_PRESSED = Object.freeze(Object.fromEntries(PRESS_PAIRS.map(([rest, pressed]) => [rest, pressed])));
/** Button panel reg -> pressed sprite reg (Cancel/Save/Story/Coll/System). */
const PANEL_TO_PRESSED = Object.freeze(Object.fromEntries(
  [[58, 40], [59, 18], [60, 22], [61, 26], [62, 36]].map(([panel, pressed]) => [panel, pressed]),
));
/** Controls visible at rest (native rest sprites, text panels, buttons). */
const REST_REGS = Object.freeze([
  0, 1, 4, 7, 10, 13, 16, 20, 24, 34, 38, 43, 46, 49, 50, 51, 54, 57, 58, 59, 60, 61, 62, 63,
]);
/**
 * Hover/pressed/appear duplicate overlays (plus the `SET_30` badge
 * variant panels, owned by the CollBut stage-1 paint): hidden at rest.
 */
const OVERLAY_REGS = Object.freeze([
  2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 19, 21, 23, 25, 27,
  28, 29, 30, 31, 32, 33, 35, 37, 39, 41, 42, 44, 45, 47, 48, 52, 53, 55, 56,
]);
/**
 * Native Stage-1 appear-leg -> idle sprite reg pairs (`1_3.bin` startup):
 * each appear sprite plays once from tick 0 and hands off to its idle
 * partner on `SPRITE_END`. `4:16` (reg 35) also triggers Stage 2.
 */
const STAGE1_APPEAR_PAIRS = Object.freeze([
  Object.freeze([2, 1]),
  Object.freeze([17, 16]),
  Object.freeze([21, 20]),
  Object.freeze([25, 24]),
  Object.freeze([35, 34]),
  Object.freeze([39, 38]),
]);
const STAGE2_TRIGGER_REG = 35;
/**
 * Native Stage-2 appear-leg -> idle sprite reg pairs (`SET_10` panels):
 * hidden and stopped until `STAGE2_TRIGGER_REG` wraps on `SPRITE_END`.
 */
const STAGE2_APPEAR_PAIRS = Object.freeze([
  Object.freeze([44, 43]),
  Object.freeze([47, 46]),
  Object.freeze([52, 51]),
  Object.freeze([55, 54]),
]);

/**
 * Normalize a pressed-reg argument to the canonical pressed sprite
 * reg: a pressed sprite reg passes through, a button panel reg
 * (58..62) or a rest sprite reg maps to its pressed partner, anything
 * else (non-integer) becomes `null` (rest).
 * @param {any} reg @returns {number | null}
 */
function normalizePressedReg(reg) {
  if (!Number.isInteger(reg)) return null;
  const panelPressed = PANEL_TO_PRESSED[/** @type {any} */ (reg)];
  if (panelPressed !== undefined) return panelPressed;
  const restPressed = REST_TO_PRESSED[/** @type {any} */ (reg)];
  if (restPressed !== undefined) return restPressed;
  return reg;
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

/** @param {any} ctrl ensure a sprite control starts playing from cut 0. */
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

/**
 * Synchronize one appear-leg -> idle sprite pair against pressed and
 * stage-start state without touching running animations.
 * @param {any} form @param {number} appearReg @param {number} idleReg
 * @param {{ pressedReg: number | null, appearDone: Set<number>, started: boolean }} ctx
 */
function syncAppearPair(form, appearReg, idleReg, ctx) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (idleReg)];
  if (!ctx.started || (pressedPartner !== undefined && ctx.pressedReg === pressedPartner)) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const done = ctx.appearDone.has(appearReg);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
}

/** @param {any} value @returns {string} plain text of a goal/location entry. */
function textOf(value) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') return textOf(value.text ?? value.label ?? value.title ?? '');
  return value === null || value === undefined ? '' : String(value);
}

/**
 * Format a location meta value: an `[area, subArea]` tuple joins with
 * `/`, a string passes through, anything else becomes its text form.
 * @param {any} location @returns {string}
 */
function formatLocation(location) {
  if (Array.isArray(location)) {
    return location.map((entry) => textOf(entry)).filter((entry) => entry !== '').join('/');
  }
  return textOf(location);
}

/** @param {any} count @returns {number} badge variant data index (SET_30). */
function badgeDataIdx(count) {
  if (count >= 100) return 2;
  if (count >= 10) return 0;
  return 1;
}

/** @param {any} value @returns {number} non-negative integer unread count. */
function normalizeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/**
 * Create a GameMenu hub adapter (Form 4) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_3.bin`
 * @param {{ surface?: any, playAppear?: boolean, mainGoal?: string, subGoals?: any[], location?: any, unreadCount?: number, pressedReg?: number | null, onAction?: ((arg: any) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setMeta: (patch: any) => void, getMeta: () => any, getPressedReg: () => number | null, setPressedReg: (reg: number | null) => void }}
 */
export function createCflUiGameMenuForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const meta = {
    mainGoal: textOf(o.mainGoal ?? ''),
    subGoals: Array.isArray(o.subGoals) ? [...o.subGoals] : [],
    location: Array.isArray(o.location) ? [...o.location] : (o.location ?? ''),
    unreadCount: normalizeCount(o.unreadCount ?? 0),
  };
  const appearDone = new Set();
  let stage2Started = false;
  let pressedReg = normalizePressedReg(o.pressedReg ?? null);

  /**
   * Hydrate tree visibility for the rest/appear/pressed state: native
   * rest controls draw, hover/pressed/close overlays stay hidden, each
   * active appear pair shows either its appear leg or its idle partner,
   * and a pressed button swaps in its pressed variant. Runs on
   * construction and on pressed changes only — never in draw.
   */
  const syncRestVisibility = () => {
    for (const reg of OVERLAY_REGS) setHidden(form.controlByReg(reg), true);
    for (const reg of REST_REGS) {
      const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (reg)];
      setHidden(form.controlByReg(reg), pressedPartner !== undefined && pressedReg === pressedPartner);
    }
    for (const reg of [4, 7, 10, 13]) setHidden(form.controlByReg(reg), o.playAppear && !stage2Started);
    const stage1Ctx = { pressedReg, appearDone, started: true };
    for (const [appearReg, idleReg] of STAGE1_APPEAR_PAIRS) {
      syncAppearPair(form, appearReg, idleReg, stage1Ctx);
    }
    const stage2Ctx = { pressedReg, appearDone, started: stage2Started };
    for (const [appearReg, idleReg] of STAGE2_APPEAR_PAIRS) {
      syncAppearPair(form, appearReg, idleReg, stage2Ctx);
    }
    for (const [restReg, pressedSpriteReg] of PRESS_PAIRS) {
      void restReg;
      setHidden(form.controlByReg(pressedSpriteReg), pressedReg !== pressedSpriteReg);
    }
  };

  /** Start Stage-2 `SET_10` appear legs once Stage-1 trigger finishes. */
  const startStage2 = () => {
    if (stage2Started) return;
    stage2Started = true;
    for (const reg of [4, 7, 10, 13]) setHidden(form.controlByReg(reg), false);
    for (const [appearReg, idleReg] of STAGE2_APPEAR_PAIRS) {
      appearDone.delete(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(idleCtrl, true);
      stopPlaying(idleCtrl);
      setHidden(appearCtrl, false);
      ensurePlaying(appearCtrl);
    }
  };

  /** @returns {{ width: number, height: number }} live surface in design px. */
  const viewSize = () => {
    const surf = form.surface ?? { width: 960, height: 640 };
    return {
      width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
      height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
    };
  };

  /**
   * Inherit parent panel clip (intersected with the form surface) onto
   * rest and pressed sprite controls so sprite leaves clip to their
   * container panel instead of their own rect. Runs on construction only.
   */
  const syncSpriteClips = () => {
    const view = viewSize();
    const surfaceClip = [0, 0, Math.trunc(view.width), Math.trunc(view.height)];
    const regsToClip = [
      ...REST_REGS, ...PRESS_PAIRS.map(([, pressed]) => pressed),
      ...STAGE1_APPEAR_PAIRS.map(([appear]) => appear),
      ...STAGE2_APPEAR_PAIRS.map(([appear]) => appear),
    ];
    for (const reg of regsToClip) {
      const ctrl = form.controlByReg(reg);
      if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
  };

  /**
   * Paint one text spec and emit its structured op (pure draw hook body).
   * @param {any} arg DRAW payload @param {any} spec text spec
   */
  const paintTextSpec = (arg, spec) => {
    const font = spec.font;
    const box = cflUiAnchoredBox(spec.anchorBox, spec.align, spec.valign);
    const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, box[2], font);
    if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
      paintRop5TextBlock(arg.ctx, {
        text: spec.text, font, x: box[0], y: box[1], w: box[2], h: box[3],
        fill: spec.fill, outline: spec.outline, align: spec.align, valign: spec.valign, wrap: true,
      });
    }
    if (typeof arg?.traceSink !== 'function') return;
    arg.traceSink({
      kind: 'text',
      formId: arg?.form?.formId ?? null,
      role: spec.panel,
      panel: spec.panel,
      text: spec.text,
      box: [...box],
      rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
      x: box[0], y: box[1], w: box[2], h: box[3],
      anchorX: spec.anchorBox[0],
      align: spec.align,
      valign: spec.valign,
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
  };

  /** Text specs for the current meta (goal, sub-goals, location). */
  const textSpecs = () => {
    const view = viewSize();
    const slot0 = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const specs = [];
    if (meta.mainGoal !== '') {
      specs.push({
        panel: 'MainGoalText', text: meta.mainGoal, anchorBox: [34, 87, 446, 50],
        align: 'left', valign: 'middle', font: slot0, fill: GOAL_FILL, outline: GOAL_OUTLINE,
      });
    }
    meta.subGoals.forEach((entry, index) => {
      const text = textOf(entry);
      if (text === '') return;
      specs.push({
        panel: 'SubGoalText', text, anchorBox: [72, 140 + index * 25, 408, 24],
        align: 'left', valign: 'middle', font: ROP5_FONT_SLOTS.slot1, fill: SUBGOAL_FILL, outline: SUBGOAL_OUTLINE,
      });
    });
    const location = formatLocation(meta.location);
    if (location !== '') {
      specs.push({
        panel: 'LocationText', text: location, anchorBox: [34, 597, 886, 50],
        align: 'left', valign: 'middle', font: slot0, fill: GOAL_FILL, outline: GOAL_OUTLINE,
      });
    }
    return specs;
  };

  /**
   * Paint the unread badge circle sprite, then the count digits;
   * emits nothing while the count is 0.
   */
  const emitBadge = (/** @type {any} */ arg) => {
    const count = meta.unreadCount;
    if (count <= 0) return;
    const dataIdx = badgeDataIdx(count);
    const pt = { x: BADGE_X[dataIdx], y: BADGE_Y };
    const box = [pt.x, pt.y, BADGE_W[dataIdx], BADGE_H];
    const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
    paintCflUiSprite(arg?.ctx, arg?.assets, 30, dataIdx, 0, pt, {
      formId: arg?.form?.formId ?? null,
      form: arg?.form ?? null,
      role: 'unread-badge',
      panel: 'CollBut',
      clip,
      traceSink: arg?.traceSink,
    });
    const font = ROP5_FONT_SLOTS.slot1;
    if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
      paintRop5TextBlock(arg.ctx, {
        text: String(count), font, x: box[0], y: box[1], w: box[2], h: box[3],
        fill: '#ffffff', outline: '#000000', align: 'center', valign: 'middle', wrap: true,
      });
    }
    if (typeof arg?.traceSink !== 'function') return;
    arg.traceSink({
      kind: 'text',
      formId: arg?.form?.formId ?? null,
      role: 'unread-badge',
      panel: 'CollBut',
      count,
      text: String(count),
      setNo: 30,
      dataIdx,
      box: [box[0], box[1], box[2], box[3]],
      rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
      x: box[0], y: box[1], w: box[2], h: box[3],
      align: 'center',
      fontSlot: font.id,
      fontSize: font.size,
      lineHeight: font.height,
      baselineOffset: font.baselineOffset,
      color: '#ffffff',
      fill: '#ffffff',
      outlineColor: '#000000',
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      clip,
    });
  };

  /** Stage-0 GameMenuBG hook: paint + emit the full-screen scrim rect. */
  const emitBackdrop = (/** @type {any} */ arg) => {
    const view = viewSize();
    const alpha = SCRIM_ALPHA_BYTE / 255;
    if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
      const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
      if (canSave) arg.ctx.save();
      try {
        arg.ctx.globalAlpha = alpha;
        arg.ctx.fillStyle = SCRIM_COLOR;
        arg.ctx.fillRect(0, 0, view.width, view.height);
      } finally {
        if (canSave) arg.ctx.restore();
      }
    }
    if (typeof arg?.traceSink !== 'function') return;
    arg.traceSink({
      kind: 'rect',
      formId: arg?.form?.formId ?? null,
      role: 'backdrop',
      panel: 'GameMenuBG',
      box: [0, 0, view.width, view.height],
      rect: { x: 0, y: 0, w: view.width, h: view.height },
      x: 0, y: 0, w: view.width, h: view.height,
      color: SCRIM_COLOR,
      fill: SCRIM_COLOR,
      alpha: cflUiAlphaByte(alpha),
      alphaByte: SCRIM_ALPHA_BYTE,
      blend: cflUiBlendMode(null),
      flip: false,
      clip: [0, 0, view.width, view.height],
    });
  };

  /** @param {number} reg @param {() => void} action release-inside action */
  const wireKeypress = (reg, action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      action();
      return true;
    });
  };

  for (const [regText, action] of Object.entries(ACTION_BY_REG)) {
    wireKeypress(Number(regText), () => {
      if (typeof o.onAction === 'function') {
        o.onAction({
          action: action.panel, panel: action.panel, button: action.panel, kind: action.kind, regIndex: Number(regText),
        });
      }
    });
  }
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

  /** @param {number} appearReg @param {number} idleReg */
  const wireAppearPair = (appearReg, idleReg) => {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (idleReg)];
      if (pressedPartner === undefined || pressedReg !== pressedPartner) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      if (appearReg === STAGE2_TRIGGER_REG) startStage2();
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  };
  for (const [appearReg, idleReg] of [...STAGE1_APPEAR_PAIRS, ...STAGE2_APPEAR_PAIRS]) {
    wireAppearPair(appearReg, idleReg);
  }
  for (const reg of [4, 7, 10, 13]) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }

  form.setEventHandler(BACKDROP_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitBackdrop(arg);
    return false;
  });

  /** @param {number} reg @param {string} panel panel painted by that reg hook */
  const wireTextPanel = (reg, panel) => {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1 || (o.playAppear && !stage2Started)) return false;
      textSpecs()
        .filter((spec) => spec.panel === panel)
        .forEach((spec) => paintTextSpec(arg, spec));
      return false;
    });
  };
  wireTextPanel(MAIN_GOAL_REG, 'MainGoalText');
  wireTextPanel(SUB_GOAL_REG, 'SubGoalText');
  wireTextPanel(LOCATION_REG, 'LocationText');

  form.setEventHandler(COLL_BUT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitBadge(arg);
    return false;
  });

  syncSpriteClips();
  syncRestVisibility();
  for (const [appearReg] of STAGE1_APPEAR_PAIRS) {
    ensurePlaying(form.controlByReg(appearReg));
  }

  return {
    form,
    setMeta(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      if ('mainGoal' in p) meta.mainGoal = textOf(p.mainGoal ?? '');
      if ('subGoals' in p) meta.subGoals = Array.isArray(p.subGoals) ? [...p.subGoals] : [];
      if ('location' in p) meta.location = Array.isArray(p.location) ? [...p.location] : p.location;
      if ('unreadCount' in p) meta.unreadCount = normalizeCount(p.unreadCount);
    },
    getMeta() {
      return {
        mainGoal: meta.mainGoal,
        subGoals: [...meta.subGoals],
        location: Array.isArray(meta.location) ? [...meta.location] : meta.location,
        unreadCount: meta.unreadCount,
      };
    },
    getPressedReg() {
      return pressedReg;
    },
    setPressedReg(reg) {
      pressedReg = normalizePressedReg(reg);
      syncRestVisibility();
    },
  };
}
