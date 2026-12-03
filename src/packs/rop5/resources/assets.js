/** Pack-5 (Gray City) browser-side asset loader: containers-as-is + hot JSON.
 *
 * Thin pack-5 manifest configuration over `src/platform/adapters/ftt-asset-loader.js`
 * (`E10` §2.2 `DUP-04`): pins `rop5.manifest` / `rop5.image` schemas, surfaces
 * `PackError` (`rop5-asset-<code>`) refusals, and inherits in-flight container
 * fetch deduplication + bounded LRU eviction.
 */

import { createFttAssetLoader } from '../../../platform/adapters/ftt-asset-loader.js';

export function createRop5AssetLoader(opts) {
  return createFttAssetLoader({
    ...opts,
    manifestKind: 'rop5.manifest',
    imageKind: 'rop5.image',
    stageHint: 'stage with scripts/rop5-stage.mjs after P5-V',
    errorPrefix: 'rop5-asset',
  });
}
