// @ts-check
/** Isolated native network (ranking) menu + explicit browser exit adapter.
 *
 * Contract: `.analysis/opencode/native-ranking-exit-local-contract.md`
 * (read-only APK audit; coordinates are original 240x400 logical px).
 * This module adds ONLY new disconnected ranking presentation state:
 * local no-record/info state 0 -> connect-consent state 1 ->
 * Pack-1 connecting state 3 (other packs retain offline state 2). It never edits app,
 * VM, storage, profile, audio, title, or sibling native-menu modules,
 * and never performs a server request, fetch, socket, SMS, phone, or
 * charge action. There are no timers, no retries over the wire, and no
 * save/profile/state writes from any path here.
 *
 * Provenance (contract sections):
 * - Entry `NetMenu_OnMsgOpen(0)` frees BGM and selects state 0; return
 *   retains main selection 3 and restores original BGM 8. Both cross
 *   the host boundary as intents (`entry-stop-bgm` / `return-main`);
 *   this module never owns a global player.
 * - State 0 shows `최고기록:NOT CLEAR` via the exact `%s:%s` format
 *   with bank ids 9/10, plus eligibility bank id 0, plus RTCM 13 확인.
 *   OK (-5/ASCII 5) -> state 1; CLR (-16) -> main. Any-point touch
 *   invokes OK across the full Pack-1 canvas (mask 0x1c01), including
 *   the cancel glyph area. The Pack-1 back key still returns to main.
 * - Pack-1 states 1/2 share geometry/input: message bank id 1 (consent)
 *   or 2 (retry), 예/아니오 at (90,192)/(150,192), p/RMGM[3]
 *   underline at (90+60*selected,205) anchor 0x11. Left/right (-3/-4, ASCII 4/6)
 *   toggles 0/1 with wrap. OK sel0 re-enters rank use (here: an
 *   connecting page 3 for Pack 1, with no server request); sel1 or
 *   CLR returns to main. Exact confirm touch rectangles are
 *   [65,y,55,25] and [120,y,55,25] with y=192=baseY+77
 *   (`MainFrame_checkPointSelectTwo`); different-option touch selects,
 *   same-option touch confirms (mask 0x206). Non-Pack-1 callers retain
 *   their previous y=226 layout and state-0 cancel touch.
 * - Rank-use error is state 2 (networkType 1), never SMS failure 12.
 *   State 12 (`네트워크 접속에 실패하였습니다.`) is a distinct generic
 *   failure branch and is NOT populated or mutated here.
 * - Original state 4 (live rows) and states 9/10/11 (SMS) are
 *   documented native service branches, never simulated with invented
 *   records.
 * - Exit: original main row 4 calls MC_knlExit directly with no native
 *   confirmation. The browser adapter below is explicitly labeled
 *   local instruction: the tab stays open and offers return. It never
 *   claims the tab closed, deletes saves, or calls a service.
 *
 * Browser-safe pure models; DOM work stays inside mount* (safe to
 * import in Node tests with a stub document).
 */

export { LOGICAL_WIDTH, LOGICAL_HEIGHT, NETWORK_BASE_Y, NETWORK_CENTER_X, NETWORK_IN_GAME_BASE_Y, NETWORK_NONZERO_BASE_Y, NETWORK_MESSAGE_OFFSET, NETWORK_OPTION_OFFSET, NETWORK_UNDERLINE_OFFSET, networkBaseYForPack, networkMessageYForPack, networkOptionYForPack, networkUnderlineYForPack, networkOptionRectsForPack, NETWORK_OPTION_Y, NETWORK_OPTION_RECTS, NETWORK_OPTION_LABEL_X, NETWORK_OPTION_LABEL_Y, NETWORK_UNDERLINE_Y, NETWORK_UNDERLINE_ANCHOR, NETWORK_UNDERLINE_CHILD, NETWORK_TEXT_WIDTH, NETWORK_RECORD_POS, NETWORK_MESSAGE_POS, NETWORK_ELIGIBILITY_POS, NETWORK_SINGLE_OK_POS, NETWORK_CANCEL_RECT, NETWORK_STATE0_SURFACE, NETWORK_RETURN_SELECTION, NETWORK_RETURN_BGM, NETWORK_RANK_USE_TYPE, DEFAULT_OFFLINE_EXPLANATION, EXIT_INSTRUCTION, EXIT_RETURN_LABEL, pointInRect, isOutsideCanvas, optionUnderlineX, optionIdAtPoint } from './native-network-menu/shared.js';
export { normalizeNetworkKey, keyForEvent, isNativeActivatableTarget, isEditingTarget, PAINT_STARTED_AT } from './native-network-menu/input.js';
export { createNativeNetworkMenu } from './native-network-menu/controller.js';
export { selectionSignature, selectedControlId, describeControls, describeExitPanel, exitReturnIntent } from './native-network-menu/describe.js';
export { mountNativeNetworkMenu, mountNativeExitAdapter } from './native-network-menu/mount.js';
