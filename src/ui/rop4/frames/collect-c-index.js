/**
 * Costume pages of notebook agent C by frame id (GameImpl::CreateFrame jump table @0x97fb0, ids as in framehost.js `FRAME`):
 * CostumePageBase 16, CostumePageList 17, CostumePageIndividually 18, CostumePageBuy 19. Kept apart from collect-index.js (the CharMenu
 * template's table) while the frames are ported; every table is merged into the front-end factory table.
 */
import { createCostumePageBase, createCostumePageList, createCostumePageIndividually, costumeAssets } from './costume.js';
import { createCostumePageBuy } from './costume-buy.js';

export const C_FACTORIES = Object.freeze({
  16: createCostumePageBase,
  17: createCostumePageList,
  18: createCostumePageIndividually,
  19: createCostumePageBuy,
});

/** UI scenes of the frames above (framehost ROP4_FRAME_SCENE[16..19] = 17, 18, 20, 19), for the page's art preloader. */
export const C_SCENES = Object.freeze([17, 18, 20, 19]);

/** Image containers / sprite definitions the frames load beyond their scenes' arts. */
export function cAssets() {
  const a = costumeAssets();
  return { containers: [...new Set(a.containers)], defs: [...new Set(a.defs)] };
}
