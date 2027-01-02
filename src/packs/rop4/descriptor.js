// @ts-check
/**
 * Canonical Pack 4 (`검은방 4` / Room of Prey 4) descriptor (`E5` §2.4).
 */
import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';

export const ROP4_DESCRIPTOR = createPackDescriptor({
  id: 4,
  slug: 'rop4',
  productSlug: 'rop4',
  title: '검은방 4',
  subtitle: '밀실탈출',
  playable: true,
  logical: { width: 400, height: 240 },
  orientation: 'landscape',
  dataBase: 'assets4/',
  audioBuses: ['bgm', 'sfx'],
  storageNamespace: 'roomofprey4.',
});
