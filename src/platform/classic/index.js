// @ts-check
/**
 * Classic (Packs 1-4) 2-engine-family core skeleton: explicit named
 * re-exports of the shared opcode geometry, HUD descriptors, RGB565
 * factory, scene planner/renderer, and minigame draw-list planners.
 * Explicit names only.
 */

export {
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_OPCODE_MAX_ROP3,
  FUNCTION_OPCODE_MAX_ROP4,
  CONDITION_CODE_MAX_ROP2,
  CONDITION_CODE_MAX_ROP3,
  CONDITION_CODE_MAX_ROP4,
  FUNCTION_WIDTHS_ROP2,
  FUNCTION_WIDTHS_ROP3,
  FUNCTION_WIDTHS_ROP4,
  CONDITION_WIDTHS_ROP2,
  CONDITION_WIDTHS_ROP3,
  CONDITION_WIDTHS_ROP4,
  CONDITION_NAMES_ROP2,
  CONDITION_NAMES_ROP3,
  CONDITION_NAMES_ROP4,
  DEAD_FUNCTION_OPS_ROP3,
  FUNCTION_SEMANTICS_ROP2,
  FUNCTION_SEMANTICS_ROP4,
  ROP2_GEOMETRY,
  ROP3_GEOMETRY,
  ROP4_GEOMETRY,
  FUNCTION_WIDTH_VARIANTS_ROP2,
  getClassicOpcodeGeometry,
} from './opcode-tables.js';

export {
  ROP3_HUD_LCD,
  ROP3_HUD_PAGE,
  ROP3_HUD_ACT_BASE,
  ROP3_HUD_ACT_TO_KEY,
  ROP3_HUD_KEY_SEMANTICS,
  ROP3_HUD_LEGACY_SOFTKEYS,
  ROP3_HUD_GB,
  ROP3_HUD_BANNER,
  ROP3_HUD_SITU,
  ROP3_HUD_SOFTKEY_LABELS,
  rop3SkipZone,
  ROP3_HUD_TOUCH_ZONES,
  ROP3_HUD_DESCRIPTOR,
} from './hud-descriptors.js';

export {
  ClassicFb565,
  createClassicFb565ContextShim,
  createClassicFb565ContextShimFor,
  createClassicFbPresenter,
  createClassicLatchedFbPresenter,
  createClassicPresentHookedNearest,
  decodeClassicPngToImage565,
  isClassicImage565,
  classicImage565FromRgba,
  deriveClassicInvertedImage565,
  getActivePatchPolicy,
  setActivePatchPolicy,
  DEFAULT_CLASSIC_PATCH_POLICY,
  FB565_WIDTH,
  FB565_HEIGHT,
  pack565,
  R5_DISPLAY,
  G6_DISPLAY,
  RGB565_DISPLAY_LUT,
  DISPLAY_RGBA_LUT,
  parseCssColor,
  presentFbToCanvas,
  decodePngBytes,
  packRgb565,
  executeDrawList,
} from './fb565-factory.js';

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

export { ClassicRenderer } from './classic-renderer.js';

export { ClassicSurfaceRenderer } from './classic-surface-renderer.js';

export { ClassicHostKernel } from './classic-host-kernel.js';
