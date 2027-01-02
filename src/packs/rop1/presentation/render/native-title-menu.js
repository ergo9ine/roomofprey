// @ts-check
/** Native title/main/new/confirmation/ending render plans + canvas paint.
 *
 * Contracts: `.analysis/opencode/native-title-main-menu-contract.md`
 * and `.analysis/opencode/native-menu-secondary-contract.md`
 * (read-only APK audits; coordinates are original 240x400 logical px).
 * Plans are pure data over a menu snapshot; painting reuses the current
 * Renderer APIs (`drawSpriteParts`, `drawAnchored`, recovered bitmap
 * font), original PNG/color-key decoding, and original sprite parts
 * via `directionParts`. No CSS/system-font imitation, no guessed
 * fallback rectangles, and no swallowed missing required asset errors:
 * absent images/parts/font throw.
 *
 * Text with a native width paints through the real bitmap/markup
 * layout (`layoutText` + `drawLaidOutPage`): control sequences never
 * appear as user text, lines wrap by native occupied extents at 15px
 * spacing, and multi-page overflow throws instead of truncating.
 * Single-run labels without a native width keep exact centered/right
 * bitmap runs.
 *
 * Paint validity binds to the opaque owner identity plus revision
 * captured in the plan: `paintMenuPlanGuarded` and
 * `prepareAndPaintMenu` recheck the live owner after any async
 * preparation and paint nothing when stale. Only a 'painted' result
 * authorizes `controller.commitPaint(plan)`, which advances the label
 * counter exactly once.
 *
 * Provenance (contract sections 2, 5, 6 + secondary section 3):
 * - Selected rows: s/RCM direction1 frames 0..12; ALL static rows use
 *   direction2 FRAME0 (row-index frames would hide nonzero static
 *   rows). Preserve each part's original signed offsets, order, and
 *   image child index.
 * - MenuFrame_drawBack clears black, draws i/RTBP at (120,255)
 *   anchor 0x12 with alpha 150/255 when the stored counter is 11 or
 *   13, else full alpha. NewGame/confirmation reuse this background;
 *   the confirmation renderer never advances the label counter.
 * - NewGame heading: s/RCM seq3 direction2 frame0 at (150,134) with
 *   alpha 130/255; cancel glyph c/RPT1[9] 20x20 at (240,400)
 *   anchor 0x24 (hit target (188,368,50,30) lives in the ui module).
 * - Confirmation notebook s/RCNO seq2 direction1 frame0 at (120,200);
 *   heading p/RMMT child0/1 at (182,125) anchor 0x21; description at
 *   (120,201) width140 centered.
 * - Ending notebook s/RCNO seq2 direction1 frame0 at (120,166);
 *   heading p/RMMT[2] at (182,91) anchor 0x21; grid origin (65,120),
 *   22px/20px pitch with inclusive 12x14 hit extents; footer box
 *   (1,323,238,57) black alpha150 with gray RGB170 outline.
 * - Ending detail is a single upper overlay: frame (10,10,220,304)
 *   black alpha150/RGB170 border, body at (29,29) width177 white,
 *   over the preserved grid; any-touch/OK/back returns to the same
 *   grid selection with no paging state and no read-flag writes.
 *
 * Integration seams (explicit, not silent invention):
 * - Ending icons are proved (native-ending-icon-render-contract.md:
 *   `KeywordMenu_drawIcon` 0x4c2e4): base `p/RMKW[2 locked, 0 unlocked
 *   unselected, 1 unlocked selected]` at `(x,y)` anchor 9, then the
 *   selected `p/RMGM[1]` marker at the same `(x,y)` anchor 0x12, no
 *   NEW badge. `endingGridOps` matches all four vectors.
 * - Description/option strings resolve through the host-supplied
 *   `loadText(id)` (t/_T_L bank) and RTCM snapshot; this module only
 *   records which ids are required for each case.
 */

export { MENU_BACKDROP, SELECTED_ALPHA, DIM_ALPHA, BACKDROP_DIM_ALPHA, NEW_HEADING_ALPHA, MAIN_ROW_ORIGIN, NEW_ROW_ORIGIN, NEW_HEADING, CANCEL_GLYPH, NOTEBOOK_CONFIRM, NOTEBOOK_ENDING, HEADING_CONFIRM, HEADING_ENDING, COLORS, CONFIRM_TEXT, ENDING_FOOTER, ENDING_DETAIL, DELETE_POPUP_FRAME, DELETE_POPUP_FILL, DELETE_POPUP_TEXT, nogameNotebookOps, drawFrameForCounter, backdropAlphaForCounter } from './native-title-menu/shared.js';
export { mainMenuPlan, newGamePlan, confirmationPlan } from './native-title-menu/plans.js';
export { paintTitleDeletePopup, deleteNoticePlan, endingGridPlan, endingDetailPlan } from './native-title-menu/ending.js';
export { paintMenuPlan, paintMenuPlanGuarded, prepareAndPaintMenu } from './native-title-menu/paint.js';
export { CONTINUE_TOUCH, FRESH_TOUCH_RECTS } from '../ui/native-title-menu.js';
