// @ts-check
/** game-over render-plan — split module (see facade for the full native-source header). */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { ROP2_GAMEOVER_LCD, ROP2_GAMEOVER_ART, ROP2_GAMEOVER_MOSAIC, ROP2_GAMEOVER_TIMING, ROP2_GAMEOVER_MODAL, require } from './shared.js';
import { rop2GameOverStateAt, rop2GameOverDestination } from './state.js';

/**
 * @typedef {object} GameOverState
 * @property {number} endingId
 * @property {number} active
 * @property {number} state
 * @property {number} counter
 * @property {number} spriteCell
 * @property {number} frame
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {boolean} keyAccepted
 * @property {boolean} freed
 *
 * @typedef {object} GameOverTexts
 * @property {string} saving
 * @property {string} saved
 * @property {string} [failed]
 *
 * @typedef {object} GameOverRenderOptions
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlanAtOptions
 * @property {number} [gameTickMs]
 * @property {number} [tickPhase]
 * @property {number | null} [keyElapsedMs]
 * @property {GameOverTexts | null} [texts]
 * @property {Record<string, any> | null} [endingTitle]
 * @property {any} [policy]
 *
 * @typedef {object} GameOverPlan
 * @property {string} kind
 * @property {string} phase
 * @property {number} endingId
 * @property {number} state
 * @property {number} counter
 * @property {number} frame
 * @property {number} spriteCell
 * @property {number | null} modalFrame
 * @property {number | null} saveStep
 * @property {boolean} saveFailed
 * @property {Array<Record<string, any>>} draws
 * @property {Record<string, any> | null} endingTitle
 *
 * @typedef {object} GameOverDestination
 * @property {string} kind
 * @property {number} [mapToLoad]
 * @property {number} [loadWhat]
 * @property {any} [wipe]
 * @property {boolean} [rewind]
 * @property {string} cite
 */


/* ------------------------------------------------------------------ draw plan */

/** @returns {Array<Record<string, any>>} */
function backgroundDraws() {
  const o = /** @type {Array<Record<string, any>>} */ ([{ kind: 'fill', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000' }]); // 0x43830
  for (const b of ROP2_GAMEOVER_MOSAIC.blits) {
    o.push({ kind: 'mosaic', bank: 'GOV', child: ROP2_GAMEOVER_ART.mosaic.child, x: b.x, y: b.y, flip: b.flip, mirrorX: b.mirrorX, mirrorY: b.mirrorY, angle: /** @type {any} */ (b).angle ?? 0, anchor: ROP2_GAMEOVER_MOSAIC.anchor });
  }
  return o;
}


/** Ordered ops for the frame that the state snapshot is about to render —
 *  EXACTLY the native per-frame order (background first, state op second,
 *  fade/third-black/modal last). `texts` MUST be supplied by the host for any
 *  frame that shows the modal: { saving: content.textBanks['t/T_SYS'].entries[0x12],
 *  saved: …[0x13] } — the module never reads I/O. `endingTitle` (optional,
 *  content.endings row title via ROP2_ENDING_TITLE) is echoed as RECEIPT DATA
 *  only — native drawGameOver draws no ending text.
 * @param {GameOverState} state
 * @param {GameOverRenderOptions} [opts]
 * @returns {GameOverPlan}
 */
export function rop2GameOverRenderFrame(state, { texts = null, endingTitle = null } = {}) {
  require(!state.freed, 'freed gameover state renders nothing (teardown already ran)');
  const policy = arguments[1]?.policy ?? null;
  const t = ROP2_GAMEOVER_TIMING;
  const draws = backgroundDraws();
  const phase = buildGameOverPhaseDraws(state, t, policy, draws);
  appendGameOverModalDraws(draws, state, texts);
  return {
    kind: 'rop2-native-gameover',
    phase,
    endingId: state.endingId,
    state: state.state,
    counter: state.counter,
    frame: state.frame,
    spriteCell: state.spriteCell,
    modalFrame: state.modalFrame,
    saveStep: state.saveStep,
    saveFailed: state.saveFailed === true,
    draws,
    endingTitle: endingTitle && typeof endingTitle.title === 'string' ? Object.freeze({ ...endingTitle }) : null, // receipt data only — never drawn (ROP2_ENDING_TITLE.drawnByNativeGameOver === false)
  };
}


/**
 * @param {GameOverState} state
 * @param {typeof ROP2_GAMEOVER_TIMING} t
 * @param {any} policy
 * @returns {{alpha: number, maxFade: number}}
 */
function computeGameOverFadeAlpha(state, t, policy) {
  const resolved = resolveRoP2PatchPolicy(policy);
  // Approved ROP2-B22 (S17-R7-01): scale state-2 fade alpha across 0..100% before state-3 black.
  if (applyRoP2Patch(resolved, 'ROP2-B22', 'GameFrame_drawGameOver:full-fade-alpha', { counter: state.counter })) {
    const limit = t.stateLimits[2] || 30;
    return { alpha: Math.min(100, Math.round((state.counter * 100) / limit)), maxFade: 100 };
  }
  return { alpha: t.fadeAlphaPerFrame * state.counter, maxFade: t.fadeAlphaLast }; // 0x43b38 3*counter
}


/** @param {any} policy @returns {number} */
export function maxGameOverFadeAlpha(policy) {
  return resolveRoP2PatchPolicy(policy).isEnabled('ROP2-B22') ? 100 : ROP2_GAMEOVER_TIMING.fadeAlphaLast;
}


/**
 * @param {GameOverState} state
 * @param {typeof ROP2_GAMEOVER_TIMING} t
 * @param {any} policy
 * @param {Array<Record<string, any>>} draws
 * @returns {string}
 */
function buildGameOverPhaseDraws(state, t, policy, draws) {
  if (state.state === 0) {
    const cell = state.spriteCell > t.logoMaxFrame ? 0 : state.spriteCell;
    require(cell >= 0 && cell <= t.logoMaxFrame, `logo cell ${cell} outside 0..${t.logoMaxFrame}`);
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 0, dir: 0, cell, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags }); // 0x43bb4
    return 'logo-in';
  }
  if (state.state === 1) {
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags }); // 0x43c2c
    return 'logo-static';
  }
  if (state.state === 2) {
    draws.push({ kind: 'logo', sprite: 'GA_OV', action: 1, dir: 0, cell: 0, x: ROP2_GAMEOVER_LCD.CX, y: ROP2_GAMEOVER_LCD.CY, flags: ROP2_GAMEOVER_ART.drawFlags });
    const { alpha, maxFade } = computeGameOverFadeAlpha(state, t, policy);
    require(alpha >= t.fadeAlphaFirst && alpha <= maxFade, `fade alpha ${alpha} outside ${t.fadeAlphaFirst}..${maxFade}`);
    draws.push({ kind: 'fade', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000', alphaPct: alpha }); // DM_FillRectAlphaRGB 0x43b50 — PERCENT slot (0x33d14 x255/100 divide), NOT a byte
    return 'fade';
  }
  if (state.state === 3 || state.state === 4) {
    draws.push({ kind: 'black', x: 0, y: 0, w: ROP2_GAMEOVER_LCD.W, h: ROP2_GAMEOVER_LCD.H, color: '#000000' }); // 0x43a64 solid DM_FillRectRGB
    if (state.state === 4) return 'dismiss';
    if (state.saveFailed === true) return 'save-failed';
    return state.saveStep === 1 ? 'saved' : 'saving';
  }
  throw new Error(`rop2 gameover plan: unknown state ${state.state}`);
}


/**
 * @param {Array<Record<string, any>>} draws
 * @param {GameOverState} state
 * @param {GameOverTexts | null} texts
 * @returns {void}
 */
function appendGameOverModalDraws(draws, state, texts) {
  if (state.state !== 3 || state.modalFrame === null) return;
  const m = ROP2_GAMEOVER_MODAL;
  require(/** @type {boolean} */ (texts && typeof texts.saving === 'string' && typeof texts.saved === 'string'),
    'host must supply texts {saving: t/T_SYS[0x12], saved: t/T_SYS[0x13]} for modal frames (no I/O in this module)');
  const hostTexts = /** @type {GameOverTexts} */ (texts);
  // Approved ROP2-B02: a failed SaveEndSwitch keeps the native done step
  // but swaps only the message word.
  if (state.saveFailed === true) {
    require(typeof hostTexts.failed === 'string' && hostTexts.failed.length > 0,
      'host must supply texts.failed for a failed collection save');
  }
  const message = state.saveFailed === true ? hostTexts.failed : (state.saveStep === 1 ? hostTexts.saved : hostTexts.saving);
  draws.push({ kind: 'popup-frame', ...m.frame }); // QuikSave_Render 0x46648
  draws.push({ kind: 'popup-msg', x: m.text.x, y: m.text.y, text: message, color: m.text.color, mode: m.text.mode, textId: state.saveFailed === true ? null : (state.saveStep === 1 ? m.savedTextId : m.savingTextId) });
}


/** Time-parameterised convenience over the pure machine: (endingId,
 *  elapsedMs) → the plan for that instant. One native frame per gameTickMs.
 *  `keyElapsedMs`: absolute time of the first ACCEPTED key (modal frames >=
 *  2 only — earlier keys are inert), or null while waiting.
 * @param {number} endingId
 * @param {number} elapsedMs
 * @param {GameOverPlanAtOptions} [opts]
 * @returns {Record<string, any>}
 */
export function rop2GameOverPlanAt(endingId, elapsedMs, {
  gameTickMs, tickPhase = 0, keyElapsedMs = null, texts = null, endingTitle = null, policy = null,
} = {}) {
  if (!(Number.isFinite(gameTickMs) && /** @type {number} */ (gameTickMs) > 0)) throw new RangeError('rop2 gameover: gameTickMs > 0 required (host frame pitch)');
  if (!(Number.isFinite(elapsedMs) && elapsedMs >= 0)) throw new RangeError(`rop2 gameover: bad elapsedMs ${elapsedMs}`);
  const frame = Math.floor(elapsedMs / /** @type {number} */ (gameTickMs));
  const keyFrame = Number.isFinite(keyElapsedMs) && keyElapsedMs !== null ? Math.floor(/** @type {number} */ (keyElapsedMs) / /** @type {number} */ (gameTickMs)) : null;
  if (keyFrame !== null) require(keyFrame >= ROP2_GAMEOVER_TIMING.preModalFrames + 2, 'a key before the modal reaches saveStep 1 is inert — pass the ACCEPTED key frame only');
  const state = rop2GameOverStateAt(endingId, frame, { tickPhase, keyFrame });
  if (frame > (keyFrame !== null ? keyFrame : Infinity) + ROP2_GAMEOVER_TIMING.dismissFramesAfterKey) {
    return { ...rop2GameOverRenderFrame(rop2GameOverStateAt(endingId, /** @type {number} */ (keyFrame) + 1, { tickPhase, keyFrame }), { texts, endingTitle, policy }), finished: true, destination: rop2GameOverDestination(endingId) };
  }
  return { ...rop2GameOverRenderFrame(state, { texts, endingTitle, policy }), finished: false, destination: null };
}
