/**
 * Collection / notebook frames of notebook agent A by frame id (GameImpl::CreateFrame jump table @0x97fb0, ids as in framehost.js
 * `FRAME`): ProfileBase 5, CollectDetail 6, Keyword 7. Kept apart from collect-index.js (the CharMenu template's table) while the frames
 * are ported; the tables are merged into the front-end factory table.
 */
import { createKeyword, keywordAssets } from './keyword.js';
import { createProfileBase, profileAssets } from './profilebase.js';
import { createCollectDetail, detailAssets } from './collectdetail.js';

export const A_FACTORIES = Object.freeze({
  5: createProfileBase,
  6: createCollectDetail,
  7: createKeyword,
});

/** UI scenes of the frames above (framehost ROP4_FRAME_SCENE), for the page's art preloader. */
export const A_SCENES = Object.freeze([5, 6, 7]);

/** Image containers / sprite definitions the frames load beyond their scenes' arts (every LoadGbm / SP_Load* of the ports); `content` = the served catalog bundle. */
export function aAssets(content = null) {
  const parts = [keywordAssets(), profileAssets(), detailAssets(content)];
  return { containers: [...new Set(parts.flatMap((p) => p.containers))], defs: [...new Set(parts.flatMap((p) => p.defs))] };
}
