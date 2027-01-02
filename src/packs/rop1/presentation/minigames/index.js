// @ts-check
/**
 * Minigame pack entry + host adapter (browser-safe, no DOM here).
 *
 * The rule layer (session.js) never touches GameSession state. The host
 * owns rendering, pointer mapping, the room countdown and the VM handoff;
 * it translates our typed completion result via buildHostResolution().
 */
export {
  MiniGameSession,
  createMiniGame,
} from '../../domain/minigames/session.js';

export {
  createMiniGameController,
  FRAME_GAP_CLAMP_MS,
} from './controller.js';

export {
  wallMove,
  wallKeyAction,
  isEditableTarget,
  isGuardedKeyEvent,
  isButtonActivationKey,
} from '../../domain/minigames/input.js';

export {
  presentId0Mini,
  restoreId0Mini,
} from './present.js';

export {
  WALL_BASE_H,
  WALL_BASE_W,
  WALL_BASE_X,
  WALL_BASE_Y,
  WALL_BORDER_RECTS,
  WALL_BORDER_RGB,
  WALL_CROP,
  WALL_DEBRIS_FRAMES,
  WALL_DIM_ALPHA,
  WALL_HAMMER_FRAMES,
  WALL_LOGICAL_H,
  WALL_LOGICAL_W,
  WALL_ORIGIN_X,
  WALL_ORIGIN_Y,
  WALL_SHAKE_PASSES,
  WALL_TOUCH_CENTERS,
  buildWallDrawList,
  countWallParts,
  createWallVisual,
  wallCellRect,
  wallCursorOrigin,
  wallHitFromPoint,
  wallTopmostWallAt,
  wallNormalizeFrame,
  wallVisualAdvanceAfterPaint,
  wallVisualOnHit,
  wallVisualOnShake,
  wallVisualProcessShake,
} from '../../domain/minigames/wall.js';

export {
  applyMagentaKey,
  isMagentaKey,
  compositeSlate,
  miniBackgroundPlan,
} from '../../domain/minigames/compose.js';

export {
  MINIGAME_IDS,
  POPUP_INSTRUCTIONS,
  POPUP_INTERACTION,
  POPUP_SUCCESS,
  POPUP_FAILURE,
  SUCCESS_FLAGS,
  ORIGIN_MAPS,
  INSTRUCTION_TEXTS,
  BREAK_THRESHOLDS,
  BREAK_CAP,
  BREAK_ORDER_DRAW,
  DRY_RELEASE_TIME,
  DRY_CHECK_IDX,
  DRY_HEAT_CAP,
  PUZ_INITIAL,
  PUZ_GOAL,
  PUZ_SOLUTION_TRACE,
  SLATE_LIMITS_FALLBACK,
  SLATE_BASE_W,
  SLATE_BASE_H,
  LOCK_ANSWERS,
  validateId,
  successFlagFor,
  textBaseFor,
  popupTextFor,
  slateLimitsFallback,
  instructionFor,
  controlTextFor,
  successTextFor,
  failureTextFor,
} from '../../domain/minigames/constants.js';

export {
  STEAM_LOGICAL_W,
  STEAM_LOGICAL_H,
  STEAM_BASE_X,
  STEAM_BASE_Y,
  STEAM_BASE_W,
  STEAM_BASE_H,
  STEAM_FIXED_X,
  STEAM_FIXED_Y,
  STEAM_ALPHA,
  STEAM_CELL_W,
  STEAM_CELL_H,
  steamSpriteName,
  steamSpriteOrigin,
  steamToolOrigin,
  steamCellRect,
  steamHitFromPoint,
  steamTopmostDrawnAt,
  createSteamVisual,
  getCursorDryMotCount,
  setCursorDryMotCount,
  steamNormalizeFrame,
  steamVisualAdvanceAfterPaint,
  buildSteamDrawList,
} from '../../domain/minigames/steam.js';

export {
  PUZZLE_BASE_X,
  PUZZLE_BASE_Y,
  PUZZLE_OFFSETS,
  PUZZLE_TILE,
  PUZZLE_CELL_X,
  PUZZLE_CELL_Y,
  PUZZLE_CONFIRM,
  puzzleTileOrigin,
  puzzleCellRect,
  puzzleHitFromPoint,
  buildPuzzleDrawList,
} from '../../domain/minigames/puzzle.js';

export {
  LOCK_BASE_X,
  LOCK_BASE_Y,
  LOCK_X,
  LOCK_CONFIRM,
  LOCK_HOLD_MS,
  lockGlyphOrigin,
  lockIndicatorOrigins,
  lockDigitRect,
  lockArrowRects,
  lockHitFromPoint,
  lockShouldRepeat,
  buildLockDrawList,
} from '../../domain/minigames/lock.js';

export {
  SLATE_BASE_X,
  SLATE_BASE_Y,
  SLATE_BOX_Y,
  SLATE_CANCEL_ZONE,
  slateLayerChild,
  slateBoxRect,
  slateHitFromPoint,
  slateAbsolutePos,
  buildSlateDrawList,
} from '../../domain/minigames/slate.js';

export {
  POPUP_BASE_X,
  POPUP_BASE_Y,
  POPUP_FILL_ALPHA,
  POPUP_OUTLINE_RGB,
  POPUP_GOLD_RGB,
  popupBoxRect,
  popupFirstTextId,
  popupSecondTextId,
  buildPopupDrawList,
} from '../../domain/minigames/popup.js';

import { validateId, ORIGIN_MAPS, successFlagFor } from '../../domain/minigames/constants.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

/**
 * Translate a taken minigame result into the host/VM handoff.
 * Returns { minigameId, outcome, successFlag|null, originMap,
 * timeoutGameOver|null, setFlag } where setFlag is the event bit the core
 * must set (null when no flag changes). Failure/return leave existing
 * success bits untouched (never clear). Timeout means host GameOver 0.
 */
/** @param {any} result */
export function buildHostResolution(result) {
  if (result === null || typeof result !== 'object') {
    throw new TypeError('minigame: result required');
  }
  validateId(result.id);
  const outcome = result.outcome;
  if (outcome !== 'success' && outcome !== 'failure' && outcome !== 'return' && outcome !== 'timeout') {
    throw new RangeError(`minigame: bad outcome ${outcome}`);
  }
  const successFlag = successFlagFor(result.id, outcome);
  return {
    minigameId: result.id,
    outcome,
    successFlag,
    setFlag: successFlag,
    originMap: ORIGIN_MAPS[result.id],
    timeoutGameOver: outcome === 'timeout' ? 0 : null,
    reloadSameMap: outcome !== 'timeout',
  };
}

/**
 * Slate limits from i/_IMG_M_3 child dimensions.
 * Approved ROP1-B44 (S14-02): the APK subtracts piece width from base height;
 * the port uses x = baseW - pieceW and y = baseH - pieceH.
 * children: [{w,h} x9]; layers are indices 3, 5, 7 over base index 2.
 */
/** @param {any} children @param {any} [policy] */
export function slateLimitsFromAssets(children, policy = null) {
  if (!Array.isArray(children) || children.length < 9) {
    throw new TypeError('minigame: slate children dims required (9)');
  }
  const effectivePolicy = /** @type {any} */ (policy ?? getActivePatchPolicy());
  const patchedLimits = effectivePolicy.isEnabled('ROP1-B44');
  const base = children[2];
  const pieces = [children[3], children[5], children[7]];
  // Approved ROP1-B44 (S14-02): the APK subtracts piece width from base height for slate y-limits; the port subtracts piece height.
  const limits = pieces.map((p) => ({ x: base.w - p.w, y: base.h - (patchedLimits ? p.h : p.w) }));
  if (patchedLimits) {
    effectivePolicy.patchFired({
      id: 'ROP1-B44',
      site: 'minigame.slateLimitsFromAssets',
      detail: Object.freeze({ pieces: limits.length }),
    });
  }
  return limits;
}

/**
 * Validate the first 9 group children into slate [{w,h}] dims, preserving
 * exact manifest order (duplicates kept by groupChildren). Accepts the
 * dimension-bearing manifest entries ({width,height}) produced by
 * groupChildren, as well as already-validated dims ({w,h}). Anything else —
 * including dimension-stripped view bindings ({url,format}) — throws a
 * descriptive TypeError instead of flowing NaN into the limits math.
 */
/** @param {any} children */
export function slateChildDims(children) {
  if (!Array.isArray(children) || children.length < 9) {
    throw new TypeError('minigame: slate children dims required (9)');
  }
  return children.slice(0, 9).map((child, index) => {
    const w = child?.width ?? child?.w;
    const h = child?.height ?? child?.h;
    if (!Number.isInteger(w) || w < 0 || !Number.isInteger(h) || h < 0) {
      throw new TypeError(`minigame: slate child ${index} needs non-negative integer dimensions`);
    }
    return { w, h };
  });
}
