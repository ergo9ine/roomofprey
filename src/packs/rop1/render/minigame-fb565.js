// @ts-check
/**
 * Pack-1 minigame fb565 planners: explicit named re-exports of the
 * Classic platform core (`../../../platform/classic/minigame-fb565.js`),
 * which now owns the implementations. The public surface stays
 * pinned to the ten names below.
 */

export {
  createMiniFb565Surface,
  planMiniBackgroundDrawList,
  planMiniBorderDrawList,
  planMiniLockDrawList,
  planMiniOuterBandsDrawList,
  planMiniPopupDrawList,
  planMiniPuzzleDrawList,
  planMiniSlateDrawList,
  planMiniSteamDrawList,
  planMiniWallDrawList,
} from '../../../platform/classic/minigame-fb565.js';
