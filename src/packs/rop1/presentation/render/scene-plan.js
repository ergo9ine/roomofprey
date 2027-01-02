// @ts-check
/**
 * Pack-1 scene-plan barrel: the pure Draw-List IR planners live in the
 * Classic platform core (`../../../platform/classic/scene-plan.js`);
 * this module only re-exports the 19 public names Pack 1 has always
 * published, so existing importers keep resolving the exact same
 * bindings (geometry, paint order, alphas, and clip rules unchanged).
 */

export {
  LOGICAL_WIDTH,
  LOGICAL_HEIGHT,
  MINIMAP_CANCEL_ART,
  validateMinimapCancelArt,
  focusRadiusFor,
  FLASHLIGHT_RADII,
  flashlightRadiusFor,
  titleBannerPlan,
  resolveRunTextX,
  planTitleDrawList,
  planMapDrawList,
  planHudOuterDrawList,
  planHudFullBottomDrawList,
  planHudTextRightDrawList,
  planTitleBannerDrawList,
  planPopupDrawList,
  planSceneDrawList,
  planMinimapDrawList,
  planStatusDrawList,
} from '../../../../platform/classic/scene-plan.js';
