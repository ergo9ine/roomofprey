/**
 * Collection / notebook frames of notebook agent B by frame id (GameImpl::CreateFrame jump table @0x97fb0, ids as in framehost.js
 * `FRAME`): ColEnd 8, Mission 9, Timeline 14, MiniMap 15. Kept apart from collect-index.js (the CharMenu template's table) while the
 * four frames are ported; both tables are merged into the front-end factory table.
 */
import { createMiniMap, miniMapAssets } from './minimap.js';
import { createTimeline, timelineAssets } from './timeline.js';
import { createColEnd, colEndAssets } from './colend.js';
import { createMission, missionAssets } from './mission.js';

export const B_FACTORIES = Object.freeze({
  8: createColEnd,
  9: createMission,
  14: createTimeline,
  15: createMiniMap,
});

/** UI scenes of the frames above (framehost ROP4_FRAME_SCENE), for the page's art preloader. */
export const B_SCENES = Object.freeze([8, 9, 10, 11]);

/** Image containers / sprite definitions the frames load beyond their scenes' arts. */
export function bAssets() {
  const parts = [miniMapAssets(), timelineAssets(), missionAssets(), colEndAssets()];
  return { containers: [...new Set(parts.flatMap((p) => p.containers))], defs: [...new Set(parts.flatMap((p) => p.defs))] };
}
