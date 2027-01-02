// @ts-check
/** Finite native gameplay HUD plan + hit test (pure; no DOM, no canvas).
 *
 * Source evidence (read-only, beside the contracts):
 * - `.analysis/opencode/native-game-menu-entry-hud-contract.md`:
 *   GameFrame_Render 0x3daf0 draws map, GameFrame_drawGameOutUI,
 *   GameFrame_drawGameBotUI, then timer. p/_IMG_G_UI (loadGameEtc
 *   0x5bef0, literal 0x5bf20) children 1..5 plus c/RPT_Touch
 *   (loadCommon 0x5c000, 76x12 strip) are the ONLY art; never
 *   typeset labels with a system font.
 * - `.analysis/opencode/native-hud-owner-contract.md` + all-callers list:
 *   full bottom labels belong to GameFrame_Render only; EventMgr draws
 *   outer through EventMgr_drawMap plus a DIFFERENT right-only
 *   framed-text label; notebook draws outer under black200; minigame
 *   owns its own view after a one-time init outer call.
 * - `menu-c-touch-clip-signature.txt` / softkey disassembly: center
 *   strip source clips + LBack/RBack rounded alpha150 backings with the
 *   native rounding arrays [5,3,2,1,1] (literals 0x6e480/0x6e494).
 * - `menu-c-choice-native-entry-contract.md`: the seven-key table is
 *   GameFrame_checkTouchPoint 0x3c700 only; choice phase9 input stays
 *   with the root choice host (upstream 1/2-only gate).
 *
 * This module owns ONLY data + decisions: geometry constants, the
 * owner/mode plan, the inclusive bottom hit test, and asset-shape
 * validation. Canvas painting lives in `src/render/renderer.js`;
 * pointer dispatch lives in `src/app.js`. Nothing here touches the
 * VM, storage, menus, or controllers.
 *
 *  Implementation is split under `./native-hud/`; this facade re-exports
 *  the original public names unchanged.
 */
export { HUD_ANCHOR_LEFT_BOTTOM, HUD_ANCHOR_RIGHT_BOTTOM, HUD_ANCHOR_TOP_LEFT, HUD_BACKING_ALPHA, HUD_CENTER_BACKING, HUD_CENTER_CLIP_ANCHOR, HUD_CENTER_CLIP_H, HUD_CENTER_CLIP_Y, HUD_CENTER_CLIPS, HUD_CHILD_DECO, HUD_CHILD_DIMS, HUD_CHILD_LEFT_MAP, HUD_CHILD_RIGHT_MENU, HUD_CHILD_RULE, HUD_CHILD_SKIP, HUD_CORNER_BACKING_H, HUD_CORNER_BACKING_W, HUD_CORNER_BACKING_Y, HUD_DECO_COUNT, HUD_DECO_DX, HUD_DECO_X0, HUD_DECO_Y, HUD_HIT_RANGES, HUD_LEFT_LABEL, HUD_LOGICAL_H, HUD_LOGICAL_W, HUD_OUTER_BANDS, HUD_OUTER_LINE_RGB, HUD_OUTER_LINES, HUD_RIGHT_LABEL, HUD_ROUNDING, HUD_ROUND_TOP_Y, HUD_RULE_POS, HUD_SKIP_LABEL, HUD_TOUCH_DIMS, HUD_TOUCH_RECORD, HUD_TOUCH_Y0, HUD_TOUCH_Y1, HUD_UI_RECORD, TIMER_CLIP_X, TIMER_COLON_SRCX, TIMER_DIGIT_H, TIMER_DIGIT_W, TIMER_DOT_SRCX, TIMER_STRIP_DIMS, TIMER_STRIP_RECORD, TIMER_Y } from './native-hud/constants.js';
export { backingRows, centerBackingRows, leftBackingRows, paintTimerReadout, rightBackingRows, timerDigitDraws } from './native-hud/timer-backing.js';
export { ROP2_HUD_ACTOR_BADGE, ROP2_HUD_BAND_FILL, ROP2_HUD_CHILD_DIMS, ROP2_HUD_EVENT_ZONES, ROP2_HUD_IDLE_ZONES, ROP2_HUD_LETTERBOX_BANDS, ROP2_HUD_MENU_LABEL, ROP2_HUD_QUICK_ROW, ROP2_HUD_SITU, ROP2_HUD_SKIP_LABEL, ROP2_HUD_SPACE_STRIP, ROP2_HUD_TOUCH_RECORD, ROP2_HUD_UI_RECORD } from './native-hud/rop2-constants.js';
export { createRoP2SituState, rop2ActorBadgePlan, rop2HudBandFill, rop2HudDrawUIPlan, rop2HudEventZones, rop2HudIdleZones, rop2HudLetterboxBands, rop2HudMenuLabelAt, rop2HudQuickRow, rop2HudSpaceAlpha255, rop2SituCheck, rop2SituDrawPlan, rop2SituSetDraw } from './native-hud/rop2-hud.js';
export { ROP1_HUD_DESCRIPTOR, ROP2_HUD_DESCRIPTOR } from './native-hud/descriptors.js';
export { hitTestHudBottom, hitTestRoP2IdleBottom, isPointInRoP2Zone } from './native-hud/hit-test.js';
export { planHudForSnapshot, validateHudAssets } from './native-hud/snapshot-plan.js';
