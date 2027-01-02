// @ts-check
/**
 * Canonical `PackDescriptor` for Pack 2 (`검은방 2`, `E5` §2.4).
 *
 * External contracts preserved:
 * - Logical design box: 240x400 portrait (`AndroidManifest.xml` screenOrientation=1)
 * - Data base: `assets2/`
 * - Audio buses: `bgm`, `sfx`
 * - Storage namespace: `roomofprey2.`
 */

import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';

/** @type {ReturnType<typeof createPackDescriptor>} */
export const ROP2_DESCRIPTOR = createPackDescriptor({
  id: 2,
  slug: 'rop2',
  productSlug: 'rop2',
  title: '검은방 2',
  subtitle: '밀실탈출',
  playable: true,
  logical: { width: 240, height: 400 },
  orientation: 'portrait',
  dataBase: 'assets2/',
  audioBuses: ['bgm', 'sfx'],
  storageNamespace: 'roomofprey2.',
});
