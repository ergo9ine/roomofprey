// @ts-check
/**
 * Display attach/geometry/touch projection for Packs 1-3
 * (`attachRop{1,2,3}Display`, `rop{1,2,3}DisplayGeometry/Point`).
 * Implementation is split under `./rop1-display/` (float32 leaf,
 * Pack-1 geometry, shared layout machinery, Pack-2/3 display);
 * this facade re-exports the original public names unchanged.
 */
export { rop1DisplayGeometry, rop1DisplayPoint, rop1DisplaySmoothDownscale } from './rop1-display/rop1-geometry.js';
export { attachRop1Display } from './rop1-display/display-layout.js';
export { attachRop2Display, rop2DisplayGeometry, rop2DisplayPoint } from './rop1-display/rop2-display.js';
export { attachRop3Display, rop3DisplayGeometry, rop3DisplayPoint } from './rop1-display/rop3-display.js';
