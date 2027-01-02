// @ts-check
/**
 * Pure Draw-List IR converters for Pack 1 UI surfaces.
 *
 * Each converter wraps an existing pure plan builder / painter contract
 * from `src/render/native-*.js` (those modules are unchanged) and emits
 * plain frozen `rop1-draw-list/1` ops in the exact painter call order,
 * with the painter's coordinates, alphas, colors, anchors and sprite
 * part offsets preserved 1:1. No DOM/Canvas globals are used; the
 * sibling draw-list executor owns rasterisation. `strokeRect` ops use
 * inclusive integer `(x, y, w, h)` rects.
 */

export { startupSplashToDrawList, choicePlanToDrawList, commonNoticeToDrawList, acquisitionToDrawList } from './ui-plans/splash-choice.js';
export { menuPlanToDrawList } from './ui-plans/menu.js';
export { notebookPlanToDrawList } from './ui-plans/notebook.js';
export { gameOverPlanToDrawList, creditsPlanToDrawList } from './ui-plans/end-credits.js';
export { networkPlanToDrawList } from './ui-plans/network.js';
