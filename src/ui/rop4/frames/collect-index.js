/**
 * The ported pack-4 collection / notebook frames by frame id (GameImpl::CreateFrame jump table @0x97fb0, ids as in framehost.js
 * `FRAME`): CharMenu 4, ProfileBase 5, CollectDetail 6, Keyword 7, ColEnd 8, Mission 9, Timeline 14, MiniMap 15, CostumePageList 17,
 * CostumePageIndividually 18, CostumePageBuy 19. Merged into the front-end factory table by frontend.js.
 */
import { createCharMenu, charMenuAssets } from './charmenu.js';

export const COLLECT_FACTORIES = Object.freeze({
  4: createCharMenu,
});

/** UI scenes of the ported collection frames (framehost ROP4_FRAME_SCENE), for the page's art preloader. */
export const COLLECT_SCENES = Object.freeze([4]);

/** Image containers / sprite definitions the frames load beyond their scenes' arts (every LoadGbm / SP_Load* of the ports). */
export function collectAssets() {
  const a = charMenuAssets();
  return { containers: [...new Set([...a.containers])], defs: [...new Set([...a.defs])] };
}
