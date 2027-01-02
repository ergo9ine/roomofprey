// @ts-check
/**
 * Original modal in-game notebook menu owner (first slice, repaired).
 *
 * Contract: `.analysis/opencode/native-menu-contract.md` (240x400 logical
 * px) with the action-confirm/useData corrections from
 * `native-menu-functional-review.md` (ItemPopupList_select 0x4b784 calls
 * GameData_initUseData 0x3c298 before the action jump table; transfer-open
 * stores type/slot with actor -1 via ItemPopupList_setUseItem 0x4b3bc).
 *
 * Flow: modal notebook OVERVIEW (all tabs, including item tab0) ->
 * 15-slot item bag -> 2x2 action popup -> transfer character chooser ->
 * same room. Opening or switching tabs never enters a leaf; only OK
 * confirms into one. The owner holds presentation/menu state, geometry
 * and input routing only; VM mutation happens in host facade adapters.
 *
 * Browser-safe: no DOM at import time; DOM work stays in
 * mountNativeMenuLayer with an injected document.
 */

export { NATIVE_MENU, slotPos, slotAt, popupAt, transferRowAt, transferRowZone, leafTabZone, leafTabAt, overviewTabAt, inCancel, overviewContentRect, inOverviewContent, isEmptyType } from './native-menu/shared.js';
export { NOTICE_KINDS, NOTICE_WIDTHS, resolveMenuAction, menuQueueEntryValid } from './native-menu/notices.js';
export { createNativeMenu } from './native-menu/controller.js';
export { choiceTabAvailable, buildNativeMenuPlan } from './native-menu/plan.js';
export { menuPressClickGuard, mountNativeMenuLayer } from './native-menu/mount.js';
