// @ts-check
/** RoP5 `cfl-ui` hub adapter: Title forms 53 (`1_52.bin`) / 54 (`1_53.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton): Kakao/Guest keypress
 * actions fire only on release-inside, sprite-end phases are reported
 * without intercepting the repeat disposition, and the version text is a
 * pure post-draw paint on the reg-23 version panel (native fixture
 * `title_b_idle`: slot 1, 20px, `#adbdb2` on `#edefee`, anchor box
 * `[480, 21, 940, 24]`, centre-aligned -> top-left box `[10, 9, 940, 24]`,
 * clip `[10, 5, 940, 32]`) carrying canonical `rop5-draw-trace-v1` fields.
 *
 * Sprite-group hydration mirrors the native title staging proven in the
 * boot title host and the `G0`..`G6` groups in `ui/wiring.js`: each group
 * shows at most one of its idle/appear/disappear(/pressed) sprites, the
 * others stay hidden, and the Kakao/Guest button panels (regs 12/17)
 * follow their sprite groups. Entering `TITLE_STATE_IDLE` (`SetTitleState(1)`)
 * shows the main idles `0/3/6/9/24` and stages the button groups as native
 * does: Kakao appear (reg 14) runs first, hands off one tick after wrap to
 * Kakao idle (reg 13), and Guest appear (reg 19) only starts after Kakao
 * idle wraps (then hands off to Guest idle reg 18). At 22 ticks after
 * `SetTitleState(1)` (`title_b_idle` tick 72), `777:0` lands at cut 22,
 * `776:3` lands at cut 12 (alpha 204), and Guest stays hidden.
 * Hydration runs on construction, `setTitleState`/`setPressedReg`, and
 * `form.processTick` / `SPRITE_END` only — never inside a draw hook, so
 * draws stay pure.
 * @module ui/rop5/cfl-ui/forms/title-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
} from '../index.js';
import { ROP5_ID_HIDDEN } from '../../forms.js';
import { ROP5_FONT_SLOTS, paintRop5TextBlock, wrapRop5TextLines } from '../../../render/typography.js';

/** Wired keypress regs on Forms 53/54 (`wiring.js` title sprite groups). */
const KAKAO_REG = 28;
const GUEST_REG = 29;
/** Version panel reg (`_pnlVersion` root, anchored 10,5,940,32 on 960x640). */
const VERSION_REG = 23;
/** Native version anchor box `[anchorX, anchorY, w, h]` (`title_b_idle` fixture). */
const VERSION_BOX = Object.freeze([480, 21, 940, 24]);
/** Native `title_b_idle`/`title_s_54` fixture baseline offset (slot 1 metric). */
const VERSION_BASELINE_OFFSET = 19;
const VERSION_FILL = '#adbdb2';
const VERSION_OUTLINE = '#edefee';

/** Native title states (`SetTitleState`): 0 appear, 1 settled idle, 2 disappear. */
const TITLE_STATE_APPEAR = 0;
const TITLE_STATE_IDLE = 1;
const TITLE_STATE_DISAPPEAR = 2;

/**
 * Native `ChangeMotSpr` sprite groups `G0`..`G6` (0x177b3a, `ui/wiring.js`):
 * regs in (idle, appear, disappear[, pressed]) order with their per-form
 * sprite data. Form 53 background art is SET_777, Form 54 is SET_778; the
 * button groups ride SET_776 (Kakao `3/4/5/6` resp. `15/16/17/18`, Guest
 * `7/8/9/10` resp. `19/20/21/22` in idle/appear/disappear/pressed order).
 */
const TITLE_SPRITE_GROUPS = Object.freeze([
  Object.freeze({ id: 'G0', regs: Object.freeze([0, 1, 2]), bigSet: 777, smallSet: 778, bigData: Object.freeze([0, 1, 2]), smallData: Object.freeze([0, 1, 2]), button: null, panelReg: null }),
  Object.freeze({ id: 'G1', regs: Object.freeze([3, 4, 5]), bigSet: 777, smallSet: 778, bigData: Object.freeze([6, 7, 8]), smallData: Object.freeze([6, 7, 8]), button: null, panelReg: null }),
  Object.freeze({ id: 'G2', regs: Object.freeze([6, 7, 8]), bigSet: 776, smallSet: 776, bigData: Object.freeze([0, 1, 2]), smallData: Object.freeze([0, 1, 2]), button: null, panelReg: null }),
  Object.freeze({ id: 'G3', regs: Object.freeze([9, 10, 11]), bigSet: 777, smallSet: 778, bigData: Object.freeze([3, 4, 5]), smallData: Object.freeze([3, 4, 5]), button: null, panelReg: null }),
  Object.freeze({
    id: 'G4', regs: Object.freeze([13, 14, 15, 16]), bigSet: 776, smallSet: 776,
    bigData: Object.freeze([3, 4, 5, 6]), smallData: Object.freeze([15, 16, 17, 18]),
    button: 'kakao', panelReg: 12, touchReg: KAKAO_REG, pressedReg: 16,
  }),
  Object.freeze({
    id: 'G5', regs: Object.freeze([18, 19, 20, 21]), bigSet: 776, smallSet: 776,
    bigData: Object.freeze([7, 8, 9, 10]), smallData: Object.freeze([19, 20, 21, 22]),
    button: 'guest', panelReg: 17, touchReg: GUEST_REG, pressedReg: 21,
  }),
  Object.freeze({ id: 'G6', regs: Object.freeze([24, 25, 26]), bigSet: 776, smallSet: 776, bigData: Object.freeze([23, 24, 25]), smallData: Object.freeze([23, 24, 25]), button: null, panelReg: null }),
]);

/** @param {any} ctrl @param {boolean} visible show/hide one control. */
function setControlVisible(ctrl, visible) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(visible);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (visible ? idWord & ~ROP5_ID_HIDDEN : idWord | ROP5_ID_HIDDEN) >>> 0;
}

/**
 * Normalize a title-state request to the native numeric state
 * (0 appear / 1 idle / 2 disappear); unknown values keep `fallback`.
 * @param {any} value @param {number} fallback @returns {number}
 */
function normalizeTitleState(value, fallback) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'appear' || key === 'entry' || key === '0') return TITLE_STATE_APPEAR;
    if (key === 'idle' || key === 'settled' || key === 'rest' || key === '1') return TITLE_STATE_IDLE;
    if (key === 'disappear' || key === 'close' || key === 'exit' || key === '2') return TITLE_STATE_DISAPPEAR;
    const parsed = Number(key);
    if (Number.isFinite(parsed)) {
      const n = Math.trunc(parsed);
      if (n >= 0 && n <= 2) return n;
    }
    return fallback;
  }
  if (Number.isFinite(value)) {
    const n = Math.trunc(value);
    if (n >= 0 && n <= 2) return n;
  }
  return fallback;
}

/**
 * Button named by a pressed-reg request: touch regs (28/29), sprite regs
 * (rest/pressed 13/16, 18/21), or the button name itself.
 * @param {any} reg @returns {string | null} `'kakao'` / `'guest'` / null
 */
function pressedButtonOf(reg) {
  if (reg === 'kakao' || reg === KAKAO_REG || reg === 13 || reg === 16) return 'kakao';
  if (reg === 'guest' || reg === GUEST_REG || reg === 18 || reg === 21) return 'guest';
  return null;
}

/**
 * Normalize a pressed-reg request for storage: integer regs pass through,
 * button names map to their touch reg, everything else clears (null).
 * @param {any} reg @returns {number | null}
 */
function normalizePressedReg(reg) {
  if (reg === 'kakao') return KAKAO_REG;
  if (reg === 'guest') return GUEST_REG;
  return Number.isInteger(reg) ? reg : null;
}

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/**
 * Report one sprite-end phase to the host without taking over the
 * control's repeat disposition (returning false keeps the engine rule).
 * @param {any} callback @param {any} ctrl @param {any} arg
 */
function notifySpritePhase(callback, ctrl, arg) {
  if (typeof callback !== 'function') return false;
  callback({
    regIndex: arg?.regIndex ?? arg?.sender?.regIndex ?? ctrl?.regIndex ?? null,
    setNo: arg?.setNo ?? ctrl?.spriteSetId ?? null,
    dataIdx: arg?.dataIdx ?? ctrl?.anim?.dataIdx ?? ctrl?.spriteIndex ?? null,
    repeatMode: arg?.repeatMode ?? ctrl?.repeatMode ?? 0,
  });
  return false;
}

/** Reset one sprite control's animation back to cut 0 (keeps its playing bit). @param {any} ctrl */
function resetControlCut(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.setSprite === 'function') {
    ctrl.setSprite(ctrl.spriteSetId, ctrl.spriteIndex, 0);
    return;
  }
  if (!ctrl.anim) return;
  ctrl.anim.cutIdx = 0;
  ctrl.anim.tick = 0;
  ctrl.anim.endFlag = 0;
}

/** Fresh button staging flags for entering `TITLE_STATE_IDLE`. */
function freshButtonStaging() {
  return {
    kakaoAppearDone: false,
    kakaoIdlePending: false,
    guestAppearStarted: false,
    guestAppearPending: false,
    guestAppearDone: false,
  };
}

/**
 * Visible sprite index inside one `G0`..`G6` group (`-1` hides the group):
 * in `TITLE_STATE_IDLE`, Kakao plays appear -> 1-tick hand-off -> idle, and
 * Guest stays hidden until Kakao idle wraps -> 1-tick hand-off -> appear -> idle.
 * @param {any} group @param {number} phaseIdx @param {string | null} pressedButton
 * @param {number} state @param {ReturnType<typeof freshButtonStaging>} staging
 * @returns {number}
 */
function resolveGroupVisibleIdx(group, phaseIdx, pressedButton, state, staging, showButtons = true) {
  if (!group.button) return phaseIdx;
  if (!showButtons) return -1;
  if (pressedButton === group.button) return 3;
  if (state === TITLE_STATE_APPEAR) return -1;
  if (state !== TITLE_STATE_IDLE) return phaseIdx;
  if (group.button === 'kakao') {
    if (!staging.kakaoAppearDone) return 1;
    return staging.kakaoIdlePending ? -1 : 0;
  }
  if (!staging.guestAppearStarted || staging.guestAppearPending) return -1;
  return staging.guestAppearDone ? 0 : 1;
}

/**
 * Paint the version text (pure draw: reads instance text, paints the
 * caller's ctx, emits one structured text op; never touches anim state).
 * @param {any} arg DRAW handler payload (`ctx`, `traceSink`, `form`, `clip`)
 * @param {string} text version string
 */
function paintVersionText(arg, text) {
  if (text === '') return;
  const font = ROP5_FONT_SLOTS.slot1;
  const box = cflUiAnchoredBox(VERSION_BOX, 'center', 'middle');
  const wrappedLines = wrapRop5TextLines(arg?.ctx, text, box[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text, font, x: box[0], y: box[1], w: box[2], h: box[3],
      fill: VERSION_FILL, outline: VERSION_OUTLINE, align: 'center', valign: 'top', wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: 'version',
    panel: 'VersionText',
    text,
    box: [box[0], box[1], box[2], box[3]],
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0], y: box[1], w: box[2], h: box[3],
    anchorX: VERSION_BOX[0],
    align: 'center',
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: VERSION_BASELINE_OFFSET,
    color: VERSION_FILL,
    fill: VERSION_FILL,
    outlineColor: VERSION_OUTLINE,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/**
 * Create a Title hub adapter (Forms 53/54) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_52.bin`/`1_53.bin`
 * @param {{ surface?: any, versionText?: string, titleState?: any, state?: any, pressedReg?: any, showButtons?: boolean, onKakaoLogin?: ((arg: any) => void) | null, onGuestStart?: ((arg: any) => void) | null, onSpritePhase?: ((phase: any) => void) | null }} [opts]
 * @returns {{ form: any, setVersionText: (text: string) => void, getVersionText: () => string, setTitleState: (nextState: any) => void, getTitleState: () => number, setPressedReg: (reg: any) => void, getPressedReg: () => number | null }}
 */
export function createCflUiTitleForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const showButtons = o.showButtons !== false;
  let versionText = o.versionText === null || o.versionText === undefined ? '1.0.0' : String(o.versionText);
  let titleState = normalizeTitleState(o.titleState ?? o.state ?? TITLE_STATE_IDLE, TITLE_STATE_IDLE);
  let pressedReg = normalizePressedReg(o.pressedReg ?? null);
  let staging = freshButtonStaging();
  const completedLogos = new Set();

  /**
   * Assign the canonical per-form sprite set/data to every `G0`..`G6`
   * sprite control (Forms 53/54 only; other ids keep their parsed data).
   * Runs on construction only — never inside a draw hook.
   */
  const assignGroupSprites = () => {
    if (form.formId !== 53 && form.formId !== 54) return;
    const small = form.formId === 54;
    for (const group of TITLE_SPRITE_GROUPS) {
      const setNo = small ? group.smallSet : group.bigSet;
      const dataIdxs = small ? group.smallData : group.bigData;
      group.regs.forEach((/** @type {number} */ reg, index) => {
        const ctrl = form.controlByReg(reg);
        if (!ctrl) return;
        const dataIdx = dataIdxs[index];
        if (typeof ctrl.setSprite === 'function') ctrl.setSprite(setNo, dataIdx, 0);
        else {
          ctrl.spriteSetId = setNo;
          ctrl.spriteIndex = dataIdx;
        }
      });
    }
  };

  /** Reset group sprite animations to cut 0 when transitioning title state. */
  const resetGroupCuts = () => {
    for (const group of TITLE_SPRITE_GROUPS) {
      for (const reg of group.regs) resetControlCut(form.controlByReg(reg));
    }
  };

  /**
   * Hydrate `G0`..`G6` visibility for the current state, staging phase,
   * and pressed button; button panels (regs 12/17) follow their group.
   * Runs on construction, state/pressed changes, and tick/wrap transitions.
   */
  const syncTitleVisibility = () => {
    const phaseIdx = titleState === TITLE_STATE_APPEAR ? 1 : (titleState === TITLE_STATE_DISAPPEAR ? 2 : 0);
    const pressedButton = pressedButtonOf(pressedReg);
    for (const group of TITLE_SPRITE_GROUPS) {
      const leg = titleState === TITLE_STATE_APPEAR && completedLogos.has(group) ? 0 : phaseIdx;
      const visibleIdx = resolveGroupVisibleIdx(group, leg, pressedButton, titleState, staging, showButtons);
      group.regs.forEach((/** @type {number} */ reg, index) => {
        setControlVisible(form.controlByReg(reg), index === visibleIdx);
      });
      if (group.panelReg) {
        setControlVisible(form.controlByReg(group.panelReg), visibleIdx >= 0);
      }
    }
    setControlVisible(form.controlByReg(VERSION_REG), true);
  };

  /** Advance native Kakao/Guest appear -> idle staging on `SPRITE_END`. @param {number} index */
  const handleButtonStageEnd = (index) => {
    if (titleState !== TITLE_STATE_IDLE) return;
    if (index === 14 && !staging.kakaoAppearDone) {
      staging.kakaoAppearDone = true;
      staging.kakaoIdlePending = true;
      syncTitleVisibility();
      return;
    }
    if (index === 13 && staging.kakaoAppearDone && !staging.guestAppearStarted) {
      staging.guestAppearStarted = true;
      staging.guestAppearPending = true;
      return;
    }
    if (index === 19 && staging.guestAppearStarted && !staging.guestAppearDone) {
      staging.guestAppearDone = true;
      resetControlCut(form.controlByReg(18));
      syncTitleVisibility();
    }
  };

  /** @param {number} reg @param {any} callback */
  const wireKeypress = (reg, callback) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      if (typeof callback === 'function') callback(arg);
      return true;
    });
  };
  wireKeypress(KAKAO_REG, o.onKakaoLogin ?? null);
  wireKeypress(GUEST_REG, o.onGuestStart ?? null);

  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, (/** @type {any} */ arg) => {
      const res = notifySpritePhase(o.onSpritePhase ?? null, ctrl, arg);
      if (titleState === TITLE_STATE_APPEAR) {
        const logo = TITLE_SPRITE_GROUPS.find((group) => !group.button && group.regs[1] === index);
        if (logo) {
          completedLogos.add(logo);
          syncTitleVisibility();
        }
      }
      handleButtonStageEnd(index);
      return res;
    });
  });

  form.setEventHandler(VERSION_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintVersionText(arg, versionText);
    return false;
  });

  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup) => {
    if (!spriteLookup) return baseProcessTick(spriteLookup);
    const revealKakaoIdle = staging.kakaoIdlePending;
    const revealGuestAppear = staging.guestAppearPending;
    let advanced = baseProcessTick(spriteLookup);
    if (revealKakaoIdle && titleState === TITLE_STATE_IDLE) {
      staging.kakaoIdlePending = false;
      resetControlCut(form.controlByReg(13));
      syncTitleVisibility();
      advanced = true;
    }
    if (revealGuestAppear && titleState === TITLE_STATE_IDLE) {
      staging.guestAppearPending = false;
      resetControlCut(form.controlByReg(19));
      syncTitleVisibility();
      advanced = true;
    }
    return advanced;
  };

  assignGroupSprites();
  syncTitleVisibility();

  return {
    form,
    setVersionText(text) {
      versionText = text === null || text === undefined ? '' : String(text);
    },
    getVersionText() {
      return versionText;
    },
    setTitleState(nextState) {
      titleState = normalizeTitleState(nextState, titleState);
      completedLogos.clear();
      staging = freshButtonStaging();
      resetGroupCuts();
      syncTitleVisibility();
    },
    getTitleState() {
      return titleState;
    },
    setPressedReg(reg) {
      pressedReg = normalizePressedReg(reg);
      syncTitleVisibility();
    },
    getPressedReg() {
      return pressedReg;
    },
  };
}
