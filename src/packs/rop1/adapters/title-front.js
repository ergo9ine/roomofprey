// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: title front (title menu host and
 * startup splash/title art).
 *
 * Extracted program slices (former `src/app.js`):
 * - L6718-L7849  native title menu host (titleMenu, plans, mounting, paint
 *   overlay, deletion notice, fresh/continue/new-cycle transactions)
 * - L8047-L8349  ROP1-B132 minimap playtime seam (the title/timers lane owns
 *   the playtime clock the minimap lane pauses)
 * - L8449-L8562  loader5 return-to-title owner and notebook ownership repair
 * - L8995-L9362  title frame ops/paint and the HandsOn startup splash host
 *
 * Contract:
 * - `installRop1TitleFrontLane(c)` binds every stateful seam onto `c.api`;
 *   cross-lane calls go through `c.api.<fn>` with optional chaining so a
 *   partially installed lane set stays inert, never throws.
 * - `c.state.title` owns the live title menu/checkpoint/preview/paint
 *   bookkeeping; `c.state.screen` owns the screen machine, splash owner and
 *   title/game frame counters; `c.state.timers` owns the title cadence,
 *   playtime clock and splash anchors. Every temporary keeps its original
 *   app.js name.
 * - PatchPolicy is resolved with `rop1PatchEnabled(c, id)`; telemetry is
 *   emitted with `rop1FirePatch(c, id, site, detail, visual)` only while the
 *   exact canonical id is enabled. Under `strict-original` no `patchFired`
 *   event is emitted and the native ARM32 branch runs.
 */

export { formatPlaytime, chooseTitleCheckpoint, deleteNoticeHostKeyAction, deleteNoticeBodyKeyRoute } from './title-front/checkpoint.js';
export { installRop1TitleFrontLane } from './title-front/installer.js';
