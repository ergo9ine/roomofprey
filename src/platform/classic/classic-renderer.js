// @ts-check
/**
 * Pure-Node Classic renderer (`ClassicRenderer`): the `Renderer` public API
 * (see `src/render/renderer.js`) backed by the RGB565 framebuffer, the
 * decoded-image asset store, the draw-list planners/executor, and the
 * optional fb presenter. No DOM and no canvas implementation is used:
 * with `canvas === null` every paint lands in `this.fb` (240x400), so the
 * full title/map/scene composition runs headlessly under plain Node.
 *
 * Asset resolution mirrors `Renderer` exactly (parallel loads before any
 * paint, generation-token staleness, HUD validation before commit), while
 * painting is declarative: each surface is planned into a frozen
 * `rop1-draw-list/1` list (`plan*DrawList`), recorded in `lastDrawList`,
 * and replayed onto the framebuffer with `executeDrawList`. The legacy
 * imperative `choice`/`acquire` callbacks (which draw directly on a
 * renderer/target instead of returning ops) run between their native
 * Z-order slots; any ops they do return are executed as well.
 *
 *  Implementation is split under `./classic-renderer/`; this facade
 *  re-exports `ClassicRenderer` unchanged.
 */
export { ClassicRenderer } from './classic-renderer/classic-renderer.js';
