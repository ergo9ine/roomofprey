// @ts-check
/**
 * Pure-Node Pack 1 renderer (`Rop1Renderer`): the `Renderer` public API
 * (see `src/render/renderer.js`) backed by the RGB565 framebuffer, the
 * decoded-image asset store, the draw-list planners/executor, and the
 * optional fb presenter. No DOM and no canvas implementation is used:
 * with `canvas === null` every paint lands in `this.fb` (240x400), so the
 * full title/map/scene composition runs headlessly under plain Node.
 *
 * Implementation lives in the Classic platform core
 * (`../../../platform/classic/classic-renderer.js`); this subclass only
 * injects the Pack-1 factories (framebuffer, context shim, presenter,
 * PNG decoder/inverter, asset store) so the legacy
 * `Rop1AssetStore:` error messages, `ROP1-B142`/`ROP1-B143` telemetry,
 * `rop1-fb565`/`rop1-image565` brands, and ARM32 pixels stay identical.
 */
import { ClassicRenderer } from '../../../../platform/classic/classic-renderer.js';
import { Rop1AssetStore } from './asset-store.js';
import { Rop1Fb565, createFb565ContextShim } from './fb565.js';
import { decodePngToImage565, deriveInvertedImage565 } from './png565.js';
import { createRop1FbPresenter } from './presenter.js';

/**
 * Pack-1 renderer on the Classic core with Pack-1 factories injected.
 */
export class Rop1Renderer extends ClassicRenderer {
  /**
   * @param {any} [canvas]
   * @param {{ nativeRgb565Presentation?: boolean, assetLoadTimeoutMs?: number, fetchBytes?: any, policy?: any, doc?: any }} [options]
   */
  constructor(canvas = null, {
    nativeRgb565Presentation = true,
    assetLoadTimeoutMs = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    super(canvas, {
      nativeRgb565Presentation,
      assetLoadTimeoutMs,
      fetchBytes,
      policy,
      doc,
      createFb: Rop1Fb565,
      createContextShim: createFb565ContextShim,
      createPresenter: createRop1FbPresenter,
      decodePng: decodePngToImage565,
      deriveInverted: deriveInvertedImage565,
      createAssetStore: (/** @type {any} */ opts) => new Rop1AssetStore(opts),
    });
  }
}
