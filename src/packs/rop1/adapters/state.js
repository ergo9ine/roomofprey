// @ts-check
/**
 * Pack-1 (`검은방`) host state, policy seams, and top-level helpers (facade).
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

export { ENDING_MAX_ID, FRAME_STAGE_PADDING_PX, GAME_TICK_MS, MINIMAP_CANCEL_RECT, frameErrorText, frameSizeForViewport, isInspectMode, isMinimapCancelPoint, QUICKSAVE_RETRY_MS, LEFT_SOFTKEY_ZONE, GHOST_CLICK_WINDOW_MS, GHOST_CLICK_SLOP_PX, FOCUS_MODALITY_TAB, FOCUS_MODALITY_GAME, FOCUS_MODALITY_POINTER, NATIVE_EFFECT_HANDLES, MENU_IMAGE_LOAD_CONCURRENCY, SFX_GATED_BY_SFX_OPTION, WORD_REVEAL_DELIMITERS, KEYWORD_HEADING } from './state/constants.js';
export { createRop1HostState } from './state/host-state.js';
export { rop1PolicyOf, rop1PatchEnabled, rop1FirePatch, quickSaveRetryDue, isLeftSoftkeyPoint, clampTouchToFrame, isPrimaryPointerButton, rop1WallNow, rop1PerfNow, rop1RequestFrame } from './state/policy-clock.js';
export { createRop1HostContextBase, registerRop1LaneApi, ActiveLaneRegistry } from './state/host-context.js';
