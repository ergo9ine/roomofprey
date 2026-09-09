/** Overlay paint cases (packs 2/3): the overlay art really reaches pixels.
 *
 *  Two renderer fixes/wirings landed (pack 2 absolute-byte fix, pack 3 new
 *  render seam) and the sweeps stayed green without ANY case asserting an
 *  overlay is drawn. Behaviour cases are structurally blind to presentation,
 *  so these cases sample a real Chromium canvas: staged room record -> the
 *  pack's OWN resolver -> planRoomSprites(*) with a fresh motion bank ->
 *  child PNGs through the product keyed blit path -> getImageData counts.
 *
 *  No image is ever opened/viewed: evidence is draw records, pixel counts,
 *  element geometry and session state only.
 *
 *  Room choice (both visited by the frozen routes, both blank before tonight):
 *   - pack 2 room 2 top@off35: byte 44 in pool [0,1,44,45] -> sao/SPR_AO_43 +
 *     iao/IMG_AO_43. The index reading subscripted pool[44] (out of range) ->
 *     null, so this placement drew nothing before the fix.
 *   - pack 3 room 2 top@off17: byte 4 in pool [0,4] -> sao/SPR_AO_03 +
 *     iao/MGR_AO_03 (pack 3's own container family, not pack 2's IMG_AO_).
 *     The index reading subscripted pool[4] -> null: blank before the wiring.
 *
 *  Transparency rule (decides what "painted" means): packs 1/2/3 stage art
 *  with first-0xF81F plus every 0x0000 TRANSPARENT (black is transparent),
 *  so the sampler counts only opaque (alpha>127) pixels with real colour
 *  (r+g+b>30). Black/near-black can never count as art; a blank canvas
 *  scores exactly 0 and the pass predicate is proven to reject it.
 */
import assert from 'node:assert/strict';
import { poll, qaDone, readQa } from './helpers.mjs';

export const OVERLAY_PAINT_TARGETS = Object.freeze({
  2: Object.freeze({
    roomId: 2, offset: 35, byte: 44, pool: Object.freeze([0, 1, 44, 45]),
    definition: 'sao/SPR_AO_43', container: 'iao/IMG_AO_43',
    containerFamily: 'iao/IMG_AO_', threshold: 5000,
  }),
  3: Object.freeze({
    roomId: 2, offset: 17, byte: 4, pool: Object.freeze([0, 4]),
    definition: 'sao/SPR_AO_03', container: 'iao/MGR_AO_03',
    containerFamily: 'iao/MGR_AO_', threshold: 1000,
  }),
});

function fixtureUrl(ctx, pack) {
  return `${String(ctx.baseUrl).replace(/\/+$/, '')}/__qa__/overlay-paint-fixture.html?pack=${pack}`;
}

/** Node-side verdict over the fixture's published report (no pixels here). */
export function assertOverlayPaintReport(pack, report) {
  const target = OVERLAY_PAINT_TARGETS[pack];
  assert.ok(target, `overlay-paint: unknown pack ${pack}`);
  assert.ok(report && typeof report === 'object', `pack ${pack}: fixture published no report`);
  // Session state: the room session the native draws from.
  assert.equal(report.room, target.roomId, `pack ${pack}: room`);
  assert.equal(report.offset, target.offset, `pack ${pack}: placement offset`);
  assert.equal(report.byte, target.byte, `pack ${pack}: placement byte`);
  assert.deepEqual([...report.pool], [...target.pool], `pack ${pack}: room pool`);
  // The pack's own resolver names the pinned art (container family included).
  assert.equal(report.names?.definition, target.definition, `pack ${pack}: overlay definition`);
  assert.equal(report.names?.container, target.container, `pack ${pack}: overlay container`);
  assert.equal(report.containerFamily, target.containerFamily, `pack ${pack}: container family`);
  assert.ok(
    String(report.names?.container ?? '').startsWith(target.containerFamily),
    `pack ${pack}: container uses the pack's own family (${report.names?.container})`,
  );
  // The historical index reading resolves nothing on this row (blank before).
  assert.equal(report.indexModelResolves, false, `pack ${pack}: index model must resolve null`);
  // Draw records: the wired plan exists and emits drawable parts.
  assert.ok(report.targetPlans >= 1, `pack ${pack}: wired plan present (${report.targetPlans})`);
  assert.ok(
    Array.isArray(report.targetParts) && report.targetParts.length >= 1,
    `pack ${pack}: overlay emits parts`,
  );
  // Painted frame: overlay colour pixels present at/above threshold...
  assert.equal(report.threshold, target.threshold, `pack ${pack}: threshold pinned`);
  assert.ok(
    report.nonBlack >= target.threshold,
    `pack ${pack}: overlay paints ${report.nonBlack} non-black pixels (threshold ${target.threshold})`,
  );
  assert.equal(report.paintedPasses, true, `pack ${pack}: painted canvas passes`);
  // ...and the SAME predicate rejects the blank control (fails on blank).
  assert.equal(report.blankNonBlack, 0, `pack ${pack}: blank control scores 0`);
  assert.equal(report.blankOpaque, 0, `pack ${pack}: blank control is fully clear`);
  assert.equal(report.blankPasses, false, `pack ${pack}: blank control fails the predicate`);
  assert.ok(report.nonBlack !== report.blankNonBlack, `pack ${pack}: painted differs from blank`);
  return report;
}

async function runOverlayPaintPack(ctx, pack) {
  const { page } = ctx;
  await page.goto(fixtureUrl(ctx, pack), { waitUntil: 'domcontentloaded' });
  ctx.record({ case: `rop${pack}-overlay-paint`, url: fixtureUrl(ctx, pack) });
  await qaDone(page, { timeoutMs: 60000 });
  const report = await readQa(page);
  if (report && report.error) throw new Error(`pack ${pack} fixture error: ${report.error}`);
  assert.equal(report?.done, true, `pack ${pack}: fixture did not complete (${report?.error ?? 'no report'})`);
  assertOverlayPaintReport(pack, report);
  ctx.record({
    case: `rop${pack}-overlay-paint`,
    room: report.room, offset: report.offset, byte: report.byte,
    names: report.names, plansTotal: report.plansTotal, overlayPlans: report.overlayPlans,
    parts: report.targetParts.length, canvas: report.canvas,
    opaque: report.opaque, nonBlack: report.nonBlack, threshold: report.threshold,
  });
  return {
    coverage: { maps: [], endings: [], features: [`rop${pack}`, 'overlay-paint'] },
    room: report.room, nonBlack: report.nonBlack,
  };
}

/** qa-headless registry shape (isolated-module cases; the integrator pins
 *  ids/counts/budgets in tests/qa-long-budgets.test.js — see that file). */
export const overlayPaintCases = Object.freeze([
  Object.freeze({
    id: 'rop2-overlay-paint',
    title: 'Pack 2 room 2 overlay paints non-black pixels (byte-44 AO_43, blank under the old index reading)',
    layer: 'browser-live',
    tags: Object.freeze(['rop2', 'game2', 'overlay', 'paint']),
    run: (ctx) => runOverlayPaintPack(ctx, 2),
  }),
  Object.freeze({
    id: 'rop3-overlay-paint',
    title: 'Pack 3 room 2 overlay paints non-black pixels (byte-4 AO_03 via MGR_AO_, blank before the wiring)',
    layer: 'browser-live',
    tags: Object.freeze(['rop3', 'game3', 'overlay', 'paint']),
    run: (ctx) => runOverlayPaintPack(ctx, 3),
  }),
]);

export async function runOverlayPaintCase(ctx, pack) {
  return runOverlayPaintPack(ctx, pack);
}
