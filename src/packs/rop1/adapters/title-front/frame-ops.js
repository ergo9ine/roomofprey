// @ts-check
/**
 * Pack-1 title frame ops, blink/flashlight counters, and the title frame renderer.
 */

import { singleImage } from '../../../../resources/assets.js';
import { directionParts } from '../../../../resources/sprites.js';
import {
  TITLE_FRAME_COUNT,
  titleDrawList,
  titleLayout,
} from '../../presentation/render/title.js';
import {
  stateOf,
  titleBucket,
  screenBucket,
  packIdOf,
  patchOn,
  firePatch,
  gateOf,
  audioOwnerOf,
  titleApi,
  callTitleApi,
} from './shared.js';
import { titleImageItems } from './art-plans.js';

// ---------------------------------------------------------------------------
// Title frame art and startup splash host
// ---------------------------------------------------------------------------

/**
 * Resolve one title frame into renderer ops (parts via sprite defs).
 * @param {any} c
 * @param {number} frame
 * @param {number | null} [blinkTick]
 * @returns {any[]}
 */
export function titleOps(c, frame, blinkTick = null) {
  const sprites = stateOf(c)?.assets?.sprites ?? null;
  const rct = sprites?.get?.('s/RCT') ?? null;
  const rmt = titleImageItems(c, 's/RMT');
  return titleDrawList(frame, /** @type {any} */ (blinkTick)).map((op) => {
    if (op.op === 'sprite') {
      return {
        op: 'sprite',
        images: rmt,
        parts: directionParts(rct, op.seq, frame, 1),
        x: titleLayout.spriteOrigin.x,
        y: titleLayout.spriteOrigin.y,
        alpha: op.alpha,
      };
    }
    return op;
  });
}

/**
 * Pack-1 prompt tick source: the non-wrapping separate tick under B242,
 * null (native sprite-frame rule) otherwise.
 * @param {any} c
 * @returns {number | null}
 */
function titleBlinkTickForPaint(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B242')) return null;
  return typeof screenState.titleBlinkTick === 'number' ? screenState.titleBlinkTick : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function advanceTitleBlinkTick(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  if (packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B242')) {
    screenState.titleBlinkTick = null;
    return;
  }
  if (typeof screenState.titleBlinkTick === 'number') screenState.titleBlinkTick += 1;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetTitleBlinkTick(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  if (packIdOf(c) !== 1) {
    screenState.titleBlinkTick = 0;
    return;
  }
  if (!patchOn(c, 'ROP1-B242')) {
    screenState.titleBlinkTick = null;
    return;
  }
  firePatch(c, 'ROP1-B242', 'title-front:blink-reset', { gameFrame: screenState.gameFrame }, true);
  screenState.titleBlinkTick = 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function advanceGameFrameCounter(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  screenState.gameFrame = screenState.gameFrame > 1000 ? 0 : screenState.gameFrame + 1;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function advanceFlashlightPhase(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1) return;
  if (!patchOn(c, 'ROP1-B234')) {
    // Native has no separate phase; the radius ping-pongs on the global
    // frame counter and loses phase at the 1001 -> 0 wrap.
    screenState.flashlightPhase = null;
    return;
  }
  screenState.flashlightPhase = ((typeof screenState.flashlightPhase === 'number'
    ? screenState.flashlightPhase : 0) + 1) & 3;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function resetFlashlightPhase(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1) return;
  if (!patchOn(c, 'ROP1-B234')) {
    screenState.flashlightPhase = null;
    return;
  }
  firePatch(c, 'ROP1-B234', 'title-front:flashlight-reset', { gameFrame: screenState.gameFrame }, true);
  screenState.flashlightPhase = 0;
}

/**
 * Resume the native render-intent BGM before the title frame draw.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function resumeTitleRenderBgm(c, token) {
  const screenState = screenBucket(c);
  const audio = audioOwnerOf(c);
  const snap = audio && typeof audio.snapshot === 'function' ? audio.snapshot() : null;
  const resumeBgm = snap ? snap.nativeRenderIntent : null;
  if (!resumeBgm || gateOf(c)?.isCurrent(token) !== true || screenState.screen !== 'title') return;
  if (typeof audio.finishBgmRender !== 'function' || !audio.finishBgmRender(resumeBgm)) return;
  const desiredTrackKey = titleApi(c, 'desiredTrackKey');
  callTitleApi(c, 'ensureTrack', desiredTrackKey ? desiredTrackKey() : null, token, { retry: true });
}

/**
 * Build one renderer title state.
 * @param {any} c
 * @param {any} screenState
 * @param {number | null} blinkTick
 * @returns {any}
 */
function titleRenderState(c, screenState, blinkTick) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const background = singleImage(manifest, 'i/RTBP');
  const corner = singleImage(manifest, 's/RPA');
  return {
    screen: 'title',
    bgm: null,
    background: { url: background.src, format: background.format },
    backgroundAnchor: titleLayout.background,
    group: titleImageItems(c, 's/RMT'),
    corner: { url: corner.src, format: corner.format },
    ops: titleOps(c, screenState.titleFrame, blinkTick),
  };
}

/**
 * Post-paint commit for the title frame (present, BGM request, counters).
 * @param {any} c
 * @param {number} token
 * @param {any} result
 * @returns {void}
 */
function commitTitleRenderPaint(c, token, result) {
  const screenState = screenBucket(c);
  if (gateOf(c)?.isCurrent(token) !== true) return; // stale title frame: commit nothing
  const renderer = c?.renderer ?? null;
  if (screenState.screen === 'title' && result === 'painted' && renderer) renderer.present();
  if (packIdOf(c) !== 1 || screenState.screen !== 'title' || result !== 'painted') return;
  const menu = titleBucket(c)?.titleMenu ?? null;
  if (menu && typeof menu.consumeTitleBgmRequest === 'function' && menu.consumeTitleBgmRequest()) {
    callTitleApi(c, 'ensureTrack', 'bgm:8', token);
  }
  // The title sprite advances after its own Render, not MainFrame_Process.
  screenState.titleFrame = screenState.titleFrame + 1 >= TITLE_FRAME_COUNT ? 0 : screenState.titleFrame + 1;
  // Approved ROP1-B242 (S07-01): the prompt tick advances with each painted title frame but never wraps at 41.
  advanceTitleBlinkTick(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {Promise<void>}
 */
export async function drawTitle(c, token) {
  const screenState = screenBucket(c);
  const renderer = c?.renderer ?? null;
  // TitleFrame_Render 0x5e128 requests playback before drawing at 0x5e138.
  resumeTitleRenderBgm(c, token);
  // Approved ROP1-B242 (S07-01): pack 1 blinks the prompt from its own non-wrapping paint tick; packs 2-6 keep the frame-bound rule.
  const blinkTick = titleBlinkTickForPaint(c);
  const result = await renderer.render(titleRenderState(c, screenState, blinkTick));
  commitTitleRenderPaint(c, token, result);
}
