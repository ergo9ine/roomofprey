// @ts-check
/** Pack 1 render barrel: explicit named re-exports of every render module
 *  (no wildcard re-exports, no duplicate names across modules). */

export {
  packRgb565,
  isImage565,
  decodePngBytes,
  image565FromRgba,
  decodePngToImage565,
  deriveInvertedImage565,
} from './png565.js';

export {
  ROP1_FB_WIDTH,
  ROP1_FB_HEIGHT,
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
  Rop1Fb565,
  createFb565ContextShim,
} from './fb565.js';

export {
  ROP1_DRAW_LIST_SCHEMA,
  opClear,
  opFillRect565,
  opFillRect,
  opFillAlphaRect,
  opStrokeRect,
  opDrawLine,
  opBlit,
  opBlitScreenClip,
  opMaskShape,
  opGlyphs,
  opTextLine,
  opTextPage,
  opClipPush,
  opClipPop,
  createDrawRecorder,
  executeDrawList,
  diffDrawLists,
} from './draw-list.js';

export {
  createRop1FbPresenter,
  presentFbToCanvas,
} from './presenter.js';

export {
  MAX_IMAGE_CACHE_ENTRIES,
  MAX_IMAGE_CACHE_BYTES,
  MAX_DERIVED_BACKGROUNDS,
  image565ByteWeight,
  buildAssetCacheKey,
  Rop1AssetStore,
} from './asset-store.js';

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
} from './scene-plan.js';

export {
  startupSplashToDrawList,
  choicePlanToDrawList,
  commonNoticeToDrawList,
  acquisitionToDrawList,
  menuPlanToDrawList,
  notebookPlanToDrawList,
  gameOverPlanToDrawList,
  creditsPlanToDrawList,
  networkPlanToDrawList,
} from './ui-plans.js';

export {
  planMiniOuterBandsDrawList,
  planMiniBorderDrawList,
  planMiniBackgroundDrawList,
  planMiniWallDrawList,
  planMiniSteamDrawList,
  planMiniPuzzleDrawList,
  planMiniSlateDrawList,
  planMiniLockDrawList,
  planMiniPopupDrawList,
  createMiniFb565Surface,
} from './minigame-fb565.js';

export { Rop1Renderer } from './rop1-renderer.js';
