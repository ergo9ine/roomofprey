// @ts-check
/** Isolated native title/main/new/confirmation/ending menu components.
 *
 * Contract: `.analysis/opencode/native-title-main-menu-contract.md`
 * (read-only APK audit; coordinates are original 240x400 logical px).
 * This module adds ONLY new state/input/presentation surface state for
 * the title handoff -> main 5 rows -> new 3 rows -> fresh/continue/
 * new-cycle confirmation -> ending 18-cell grid flow. It never edits
 * app.js, existing helpers/routes, sibling native-menu modules, or
 * storage: preview/select/cancel never mutate a live VM, save,
 * checkpoint, or profile. Game start/load/profile/save cross the host
 * boundary exclusively as callback intents (mapToLoad -1/-2/-4); the
 * host owns loaders, storage validators, and web-save selection.
 *
 * Provenance notes (contract sections):
 * - Main rows use s/RCM seq [3,4,5,6,8] at (120,127+37i); new rows use
 *   seq [0,1,2] at (120,164+37i); static rows draw direction2 frame0,
 *   the selected row direction1 frames 0..12 (contract section 2).
 * - Touch rectangles use strict upper bounds per Approved ROP1-B136 (S08-01);
 *   a touch on another row selects it, a touch on the already selected row
 *   dispatches OK, so the initially selected row activates on its first touch (3, 5).
 * - Native cancel touch (188,368,50,30) is checked before row/cell
 *   rectangles even though the c/RPT1[9] glyph is 20x20 (3).
 * - Main CLR/back has no branch; new CLR/back returns to main with the
 *   retained main selection; NewGame_SetElementFunc(-1) defaults to row
 *   1 when a valid native checkpoint exists, else row 0 (1, 3).
 * - Keyboard up/down wraps selection and resets the shared label
 *   animation counter to 0; the APK keeps it on touch selection, but pack 1
 *   corrects touch to reset it too (Approved ROP1-B243, S07-02) (2).
 * - Fresh confirmation defaults to 아니오 when a checkpoint exists;
 *   only explicit 예 issues the start intent (4).
 * - New-cycle requires exactly ending bit 1; unrelated ending bits
 *   never open the second continue choice (progress-save contract).
 * - Ending grid shows all 18 ids 0..17 in stable order, never leaks a
 *   locked title/outline/details, and only opens unlocked detail (6).
 * - Native OS exit (MC_knlExit) and legacy ranking/network are emitted
 *   as explicit host adapter intents; this module never calls services
 *   or fakes native OS closure (1, 7, 8).
 *
 * Browser-safe pure state machine; DOM work stays inside mount*.
 */

export { LOGICAL_WIDTH, LOGICAL_HEIGHT, MAIN_ROW_SEQS, NEW_ROW_SEQS, MENU_ART_LABELS, ENDING_IDS, NEW_CYCLE_ENDING_ID, MAP_TO_LOAD_FRESH, MAP_TO_LOAD_CONTINUE, MAP_TO_LOAD_NEW_CYCLE, MAIN_TOUCH_RECTS, NEW_TOUCH_RECTS, MAIN_SELECTED_TOUCH_RECTS, NEW_SELECTED_TOUCH_RECTS, CANCEL_TOUCH_RECT, FRESH_TOUCH_RECTS, CONTINUE_TOUCH, continueTouchRects, DELETE_NOTICE_SURFACE, ENDING_GRID, TITLE_INPUT_GATE_MS, pointInRect, endingCellOrigin, endingCellRect, endingCellHitRect, shiftTableUp, shiftTableDown, shiftTableHorizontal, normalizeCheckpointPreview, normalizeEndingSource, endingIdAtPoint } from './native-title-menu/shared.js';
export { createNativeTitleMenu } from './native-title-menu/factory.js';
export { nextAnimValue, animDrawFrame } from './native-title-menu/paint.js';
export { describeEndingGrid, describeEndingDetail, selectionSignature, selectedControlId, describeControls } from './native-title-menu/describe.js';
export { keyForEvent, isNativeDeleteNoticeKey, isNativeActivatableTarget, isEditingTarget } from './native-title-menu/event-keys.js';
export { mountNativeTitleMenu } from './native-title-menu/mount.js';
