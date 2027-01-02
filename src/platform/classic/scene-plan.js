// @ts-check
/** Pure Draw-List IR planners for Pack-1 Title, Map, Scene/HUD/Dialogue/
 *  TitleBanner/Popup, Minimap, and Status rendering.
 *
 *  Every planner mirrors the exact paint order, geometry, alphas, and clip
 *  rules of `src/render/renderer.js` (including all `Approved ROP1-B*`
 *  sites) but emits plain frozen `rop1-draw-list/1` op objects instead of
 *  touching a Canvas2D context. No DOM/Canvas globals, no imports of the
 *  renderer: callers resolve assets first, then plan, then execute.
 *
 *  Implementation is split under `./scene-plan/` (shared leaf constants,
 *  op builders, title/map/hud/banner planners, composed scene core);
 *  this facade re-exports the original public names unchanged.
 */
export { FLASHLIGHT_RADII, LOGICAL_HEIGHT, LOGICAL_WIDTH, MINIMAP_CANCEL_ART, flashlightRadiusFor, focusRadiusFor, resolveRunTextX, titleBannerPlan, validateMinimapCancelArt } from './scene-plan/shared.js';
export { planTitleDrawList } from './scene-plan/title-plan.js';
export { planMapDrawList } from './scene-plan/map-plan.js';
export { planHudFullBottomDrawList, planHudOuterDrawList, planHudTextRightDrawList } from './scene-plan/hud-plan.js';
export { planPopupDrawList, planTitleBannerDrawList } from './scene-plan/banner-popup-plan.js';
export { planMinimapDrawList, planSceneDrawList, planStatusDrawList } from './scene-plan/scene-core.js';
