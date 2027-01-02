// @ts-check
/**
 * Pack-1 host state constants and platform re-exports.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { MINIMAP_CANCEL_RECT, isMinimapCancelPoint } from '../../../../platform/classic/minimap.js';
import { ENDING_MAX_ID } from '../../../../platform/classic/profile.js';
import { GAME_TICK_MS } from '../../../../platform/classic/scene.js';
import { FRAME_STAGE_PADDING_PX, frameErrorText, frameSizeForViewport, isInspectMode } from '../../../../ui/frame-shell.js';

export {
  ENDING_MAX_ID,
  FRAME_STAGE_PADDING_PX,
  GAME_TICK_MS,
  MINIMAP_CANCEL_RECT,
  frameErrorText,
  frameSizeForViewport,
  isInspectMode,
  isMinimapCancelPoint,
};

/** Bounded same-plan quicksave retry cadence (`src/app.js`). */
export const QUICKSAVE_RETRY_MS = 120;

/**
 * Pack-1 left-softkey zone on the 240x400 logical framebuffer
 * (MainFrame_checkPointSoftKey1 0x4dbcc, tightened per Approved ROP1-B145).
 */
export const LEFT_SOFTKEY_ZONE = Object.freeze({ x0: 0, x1: 39, y0: 383, y1: 397 });

/** Compatibility-click swallow window after a handled touch gesture. */
export const GHOST_CLICK_WINDOW_MS = 500;
/** Compatibility-click maximum distance from the recorded touch point. */
export const GHOST_CLICK_SLOP_PX = 24;

/** Browser focus-ring modality values (`data-focus-modality`). */
export const FOCUS_MODALITY_TAB = 'tab';
export const FOCUS_MODALITY_GAME = 'game';
export const FOCUS_MODALITY_POINTER = 'pointer';

/** Native shared effect-handle count (preloaded SFX ids 0..10). */
export const NATIVE_EFFECT_HANDLES = 11;
/** Bounded parallel menu-image loader width. */
export const MENU_IMAGE_LOAD_CONCURRENCY = 8;
/** Pack-1 effect playback honors the saved SM_SetPlayEff option. */
export const SFX_GATED_BY_SFX_OPTION = true;
/** Native word-reveal delimiters (HF_GetNextWord 0x47178). */
export const WORD_REVEAL_DELIMITERS = Object.freeze([' ', '!', ',', '.', '?', '\n']);
/** Keyword-acquisition heading (RTGM / native catalog heading). */
export const KEYWORD_HEADING = '키워드 입수';
