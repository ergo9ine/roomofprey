// @ts-check
/**
 * Unified registry of Pack 4 collection / notebook / costume frames by frame id (`GameImpl::CreateFrame` jump table 0x97fb0,
 * ids as in `framehost.js` `FRAME`):
 *   - Hub: CharMenu 4 (`COLLECT_FACTORIES`)
 *   - Group A: ProfileBase 5, CollectDetail 6, Keyword 7 (`A_FACTORIES`)
 *   - Group B: ColEnd 8, Mission 9, Timeline 14, MiniMap 15 (`B_FACTORIES`)
 *   - Group C: CostumePageBase 16, CostumePageList 17, CostumePageIndividually 18, CostumePageBuy 19 (`C_FACTORIES`)
 *
 * Merged from `collect-index.js` + `collect-{a,b,c}-index.js` (`E7` Category B cleanup) while keeping per-group factory/scene/asset
 * exports intact for front-end assembly and unit-test harnesses.
 */
import { createCharMenu, charMenuAssets } from './character-menu.js';
import { createKeyword, keywordAssets } from './keyword.js';
import { createProfileBase, profileAssets } from './profile-base.js';
import { createCollectDetail, detailAssets } from './collection-detail.js';
import { createMiniMap, miniMapAssets } from './minimap.js';
import { createTimeline, timelineAssets } from './timeline.js';
import { createColEnd, colEndAssets } from './ending-collection.js';
import { createMission, missionAssets } from './mission.js';
import { createCostumePageBase, createCostumePageList, createCostumePageIndividually, costumeAssets } from './costume.js';
import { createCostumePageBuy } from './costume-buy.js';

export const COLLECT_FACTORIES = Object.freeze({
  4: createCharMenu,
});

/** UI scenes of the collection hub frame (`framehost` ROP4_FRAME_SCENE). */
export const COLLECT_SCENES = Object.freeze([4]);

/** Image containers / sprite definitions CharMenu loads beyond its scene arts (every LoadGbm / SP_Load* of the port). */
export function collectAssets() {
  const a = charMenuAssets();
  return { containers: [...new Set([...a.containers])], defs: [...new Set([...a.defs])] };
}

export const A_FACTORIES = Object.freeze({
  5: createProfileBase,
  6: createCollectDetail,
  7: createKeyword,
});

/** UI scenes of the Group A frames above (`framehost` ROP4_FRAME_SCENE), for the page's art preloader. */
export const A_SCENES = Object.freeze([5, 6, 7]);

/** Image containers / sprite definitions Group A frames load beyond their scenes' arts; `content` = the served catalog bundle. */
export function aAssets(/** @type {any} */ content = null) {
  const parts = [keywordAssets(), profileAssets(), detailAssets(content)];
  return { containers: [...new Set(parts.flatMap((/** @type {any} */ p) => p.containers))], defs: [...new Set(parts.flatMap((/** @type {any} */ p) => p.defs))] };
}

export const B_FACTORIES = Object.freeze({
  8: createColEnd,
  9: createMission,
  14: createTimeline,
  15: createMiniMap,
});

/** UI scenes of the Group B frames above (`framehost` ROP4_FRAME_SCENE), for the page's art preloader. */
export const B_SCENES = Object.freeze([8, 9, 10, 11]);

/** Image containers / sprite definitions Group B frames load beyond their scenes' arts. */
export function bAssets() {
  const parts = [miniMapAssets(), timelineAssets(), missionAssets(), colEndAssets()];
  return { containers: [...new Set(parts.flatMap((/** @type {any} */ p) => p.containers))], defs: [...new Set(parts.flatMap((/** @type {any} */ p) => p.defs))] };
}

export const C_FACTORIES = Object.freeze({
  16: createCostumePageBase,
  17: createCostumePageList,
  18: createCostumePageIndividually,
  19: createCostumePageBuy,
});

/** UI scenes of the Group C costume frames above (`framehost` ROP4_FRAME_SCENE[16..19] = 17, 18, 20, 19), for the page's art preloader. */
export const C_SCENES = Object.freeze([17, 18, 20, 19]);

/** Image containers / sprite definitions Group C costume frames load beyond their scenes' arts. */
export function cAssets() {
  const a = costumeAssets();
  return { containers: [...new Set(a.containers)], defs: [...new Set(a.defs)] };
}
