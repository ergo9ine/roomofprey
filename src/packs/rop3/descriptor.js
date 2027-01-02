// @ts-check
/**
 * Canonical Pack 3 (`검은방 3` / Room of Prey 3) descriptor (`E5` §2.4).
 *
 * External contracts preserved:
 * - Logical design box: 240x400 portrait (`AndroidManifest.xml` screenOrientation=1)
 * - Data base: `assets3/`
 * - Audio buses: `bgm`, `sfx`
 * - Storage namespace: `roomofprey3.` (plus offline ranking key `rop3:offline:rankings:v1`)
 * - Document attribute contract: omits `html[data-pack]` (`setDataPack: false`)
 */

import { createPackDescriptor } from '../../platform/contracts/pack-plugin.js';
import {
  ROP3_HUD_DESCRIPTOR,
  ROP3_HUD_TOUCH_ZONES,
} from './domain/data/hud-descriptor.js';

export { ROP3_HUD_DESCRIPTOR, ROP3_HUD_TOUCH_ZONES };

export const ROP3_DESCRIPTOR = createPackDescriptor({
  id: 3,
  slug: 'rop3',
  productSlug: 'rop3',
  title: '검은방 3',
  subtitle: '밀실탈출',
  playable: true,
  logical: { width: 240, height: 400 },
  orientation: 'portrait',
  dataBase: 'assets3/',
  audioBuses: ['bgm', 'sfx'],
  storageNamespace: 'roomofprey3.',
});
