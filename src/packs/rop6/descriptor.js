/**
 * Canonical `PackDescriptor` for Pack 6 (`회색도시 2` / Gray City 2).
 *
 * External contracts preserved:
 * - Logical design box: 1280x768 landscape (`AndroidManifest.xml` screenOrientation=0 @0x924)
 * - Data base: `assets6/`
 * - Audio buses: `bgm`, `sfx`, `voice`
 * - Storage namespace: `roomofprey6.` (plus theater key `rop6.theater.dat.v1`)
 */

import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';

export const ROP6_DESCRIPTOR = createPackDescriptor({
  id: 6,
  slug: 'rop6',
  productSlug: 'gray-city-2',
  title: '회색도시 2',
  subtitle: '검은방 시리즈',
  playable: true,
  logical: { width: 1280, height: 768 },
  orientation: 'landscape',
  dataBase: 'assets6/',
  audioBuses: ['bgm', 'sfx', 'voice'],
  storageNamespace: 'roomofprey6.',
});
