// @ts-check
/**
 * Pure-Node Pack 2 renderer (`Rop2Renderer`): the `Renderer` host API
 * used by `src/packs/rop2/` (see `src/render/renderer.js`) backed by the
 * RGB565 framebuffer, the decoded-image asset store, and the optional fb
 * presenter. No DOM and no canvas implementation is used: with
 * `canvas === null` every paint lands in `this.fb` (240x400), so Pack-2
 * painters run headlessly under plain Node.
 *
 * Implementation lives in the Classic platform core
 * (`../../../platform/classic/classic-surface-renderer.js`); this
 * subclass only injects the Pack-2 factories (framebuffer, context
 * shim, presenter, PNG decoder, canvas registry) and forwards the
 * asset/policy options, so the Pack-2 behaviour stays identical.
 *
 * Asset decoding mirrors Pack 2 exactly: `rgb565-indexed` art keeps its
 * extracted tRNS alpha (`preserveAlpha`), while the rare plain-`png`
 * art is keyed opaque like the original decoder. Load failures keep the
 * `renderer: ...` message prefixes recognised by
 * `isRop2RendererImageError` in the Pack-2 host.
 */
import { ClassicSurfaceRenderer } from '../../../../platform/classic/classic-surface-renderer.js';
import { decodePngToImage565 } from '../../../../platform/render565/index.js';
import {
  ROP2_FB_HEIGHT,
  ROP2_FB_WIDTH,
  Rop2Fb565,
  createRop2FbPresenter,
  createRop2Fb565ContextShim,
} from './rop2-fb565.js';

/**
 * Pack-2 PNG decode policy (see the module header): `rgb565-indexed`
 * keeps its extracted alpha, plain `png` is keyed opaque, and genuine
 * black words are never restored to opaque.
 *
 * @param {any} bytes
 * @param {{ format?: string, url?: string }} options
 * @returns {any}
 */
function decodeRop2Png(bytes, { format, url }) {
  return decodePngToImage565(bytes, {
    format,
    url,
    preserveAlpha: format === 'rgb565-indexed',
    restoreOpaqueBlack: false,
    kind: 'image565',
  });
}

/**
 * Live `Rop2Renderer` per canvas object.
 *
 * @type {WeakMap<any, any>}
 */
const RENDERERS_BY_CANVAS = new WeakMap();

/**
 * Look up the live `Rop2Renderer` bound to `canvas`, or `null`.
 *
 * @param {any} canvas
 * @returns {any}
 */
export function getRop2RendererForCanvas(canvas) {
  return canvas && typeof canvas === 'object' ? (RENDERERS_BY_CANVAS.get(canvas) ?? null) : null;
}

/**
 * Pack-2 `Renderer` host API over the RGB565 software framebuffer, on
 * the Classic surface-renderer core with Pack-2 factories injected.
 */
export class Rop2Renderer extends ClassicSurfaceRenderer {
  /**
   * @param {any} [canvas]
   * @param {{ assetLoadTimeoutMs?: number, maxCacheBytes?: number, fetchBytes?: any, policy?: any, doc?: any }} [options]
   */
  constructor(canvas = null, {
    assetLoadTimeoutMs = 0,
    maxCacheBytes = 0,
    fetchBytes = null,
    policy = null,
    doc = null,
  } = {}) {
    super(canvas, {
      createFb: () => new Rop2Fb565(ROP2_FB_WIDTH, ROP2_FB_HEIGHT),
      createContextShim: createRop2Fb565ContextShim,
      createPresenter: createRop2FbPresenter,
      decodePng: decodeRop2Png,
      registry: RENDERERS_BY_CANVAS,
      assetLoadTimeoutMs,
      maxCacheBytes,
      fetchBytes,
      policy,
      doc,
    });
  }
}
