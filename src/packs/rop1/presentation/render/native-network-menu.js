// @ts-check
/** Native disconnected ranking render plans + canvas paint (240x400).
 *
 * Contract: `.analysis/opencode/native-ranking-exit-local-contract.md`
 * (read-only APK audit). Plans are pure data over a
 * `src/packs/rop1/presentation/ui/native-network-menu.js` snapshot; painting reuses the current
 * Renderer sprite/anchor/text APIs, original PNG decoding, and original
 * sprite parts via `directionParts`. No CSS/system-font imitation, no
 * guessed fallback rectangles, no swallowed missing-asset errors:
 * absent images/parts/font throw BEFORE any canvas write, so error
 * paths never partially overwrite the last visible frame.
 *
 * Provenance (contract sections):
 * - No-game note: s/RCNO seq 2 direction 1 frame 0 at (120,200);
 *   heading p/RMMT child 5 at (182,125) anchor 0x21.
 * - State 0: `최고기록:NOT CLEAR` via exact `%s:%s` (bank 9/10) at
 *   (120,159) width 124 centered RGB(8,0,206); eligibility bank id 0
 *   at (120,189) width 124 centered RGB(74,76,71); RTCM 13 확인 at
 *   (120,261) width 124.
 * - Title states 1/2: message bank id 1/2 at (120,159) width 124
 *   centered RGB(74,76,71); 예/아니오 (RTCM 11/12 via the shared
 *   loader) at (90,226)/(150,226); p/RMGM child 3 underline at
 *   (90+60*sel,239) anchor 0x11. In-game Pack 1 uses a base 34px higher.
 * - Plain H2 bitmap text: every `text`/`adapter-note` op paints through
 *   the renderer's plain run path (`drawRunText`) per `;`-split native
 *   line at 15px spacing. Letters a..i stay literal ASCII here and are
 *   never routed through the dialogue H2/H3 icon parser.
 * - States 1/2 paint ONLY the native message + 예/아니오 + underline:
 *   the browser-only offline explanation is never a canvas op (the
 *   original t/_T_N bank has no such text); for packs 2-6 it lives in
 *   the mount's accessible label, while pack 1 (S23-V01) names the
 *   stage '순위 메뉴' only. The original consent/retry text is
 *   untouched (native gray).
 *
 * Paint validity binds to the opaque owner identity plus revision in
 * the plan: `paintNetworkPlanGuarded` and `prepareAndPaintNetwork`
 * recheck the live owner after any async preparation and paint nothing
 * when stale. Touch zones are non-drawing metadata for the mounts.
 */

export { NOTEBOOK, HEADING, COLOR_RECORD_BLUE, COLOR_BODY_GRAY, COLOR_ADAPTER_NOTE, TEXT_LINE_HEIGHT, H2_ASCII_ADVANCE, H2_ASCII_EXTENT, H2_KOREAN_ADVANCE, H2_KOREAN_EXTENT, ADAPTER_NOTE_POS, wrapH2PlainLine, splitAndWrapH2 } from './native-network-menu/shared.js';
export { networkMenuPlan } from './native-network-menu/plan.js';
export { paintNetworkPlan, paintNetworkPlanGuarded, prepareAndPaintNetwork } from './native-network-menu/paint.js';
