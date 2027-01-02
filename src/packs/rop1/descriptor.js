// @ts-check
/**
 * Canonical `PackDescriptor` for Pack 1 (`검은방`, `E5` §2.4).
 *
 * External contracts preserved from `src/game/registry.js` (`ROP1_PACK`):
 * - Logical design box: 240x400 portrait (`AndroidManifest.xml` screenOrientation=1)
 * - Data base: `assets/`
 * - Audio buses: `bgm`, `sfx`
 * - Storage namespace: `roomofprey.`
 */

import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';

export const ROP1_DESCRIPTOR = createPackDescriptor({
  id: 1,
  slug: 'rop1',
  productSlug: 'rop1',
  title: '검은방',
  subtitle: '밀실탈출',
  playable: true,
  logical: { width: 240, height: 400 },
  orientation: 'portrait',
  dataBase: 'assets/',
  audioBuses: ['bgm', 'sfx'],
  storageNamespace: 'roomofprey.',
});
