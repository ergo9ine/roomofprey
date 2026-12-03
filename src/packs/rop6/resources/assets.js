/** Pack-6 (회색도시 2) browser-side asset loader: containers-as-is + hot JSON.
 *
 * Thin pack-6 manifest & PH2/PH3 configuration over
 * `src/platform/adapters/ftt-asset-loader.js` (`E10` §2.2 `DUP-04`): routes
 * registered PH2 transports to `createRop6Ph2AssetLoader`, loads slim/full
 * manifests via `rop6FetchManifest`, pins `rop6.manifest` / `rop6.image`, and
 * surfaces `PackError` (`rop6-asset-<code>`) refusals.
 */

import { createFttAssetLoader } from '../../../platform/adapters/ftt-asset-loader.js';
import { rop6Ph2ProfileOf, createRop6Ph2AssetLoader } from './asset-transport.js';
import { rop6FetchManifest } from './slim-manifest.js';

export function createRop6AssetLoader(opts) {
  const ph2 = rop6Ph2ProfileOf(opts && opts.fetchBytes);
  if (ph2) return createRop6Ph2AssetLoader(opts, ph2);
  return createFttAssetLoader({
    ...opts,
    fetchManifest: rop6FetchManifest,
    manifestKind: 'rop6.manifest',
    imageKind: 'rop6.image',
    stageHint: 'stage with scripts/rop6-stage.mjs first',
    errorPrefix: 'rop6-asset',
  });
}
