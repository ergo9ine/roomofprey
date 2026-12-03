/**
 * Canonical Pack 5 (`회색도시` / Gray City 1) descriptor (`E5` §2.4).
 */
import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';

export const ROP5_DESCRIPTOR = createPackDescriptor({
  id: 5,
  slug: 'rop5',
  productSlug: 'gray-city-1',
  title: '회색도시',
  subtitle: '검은방 시리즈',
  playable: true,
  logical: { width: 960, height: 640 },
  orientation: 'landscape',
  dataBase: 'assets5/',
  audioBuses: ['bgm', 'sfx', 'voice'],
  storageNamespace: 'roomofprey5.',
});
