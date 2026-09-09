/** GAME-PACK 4 (RoP4) route-select surface: served columns -> bars (UI job).
 *
 *  Guest authority (all `libroomofprey4.arm32`; full reversal in
 *  `.analysis/rop4/spec-route/csv.md`, UI notes in `spec-route/ui.md`):
 *  - op41 parks via `EventMgr::LoadRouteSelect @0x87774` (case `@0x8b6bc`):
 *    `wait='route'`, `session.route = {routeId, count, dsts}`. Count =
 *    non-`-1` bytes among native row T[0..2] (`@0x877E0-83C`); answer k
 *    dispatches event T[15+k] (commit `DrawPostRouteSelect @0x8211C-54`
 *    writes `[evmgr+#0x2CB]`, consumed by `TickEvent @0x89400` latch-0x29
 *    as `CheckAndDoEvent(0xFF, s8)`). The ONLY release is
 *    `respondRoute(index)` (one-shot: nulls `route`, second answer throws).
 *  - served row = content.json `routeSelect` (CSV group 11, asset df1593):
 *    `entries[k] = [optKind, switch, value, condA, condB, dst] | null`
 *    (built by `src/resources/rop4/catalogs4.js` `rows(11)`); the transpose
 *    `T[3g+k] = csv[6k+g]` (`CSVData::Set_RouteSel @0x4e220`) is pinned by
 *    `tests/rop4-routeselect.test.js`.
 *  - column -> surface part (all four are EFFECTS; zero bank writes, zero
 *    cond/opcode readers per the cell sweep):
 *    - `count` -> bar COUNT; `dst` -> per-bar answer mapping + label suffix.
 *    - `optKind` (option-text table `DrawPost @0x822E0`, 0x18 stride) ->
 *      per-bar text INDEX; the text itself is undecoded -> labels carry the
 *      id, text recorded UNKNOWN, never invented.
 *    - `switch` (`DrawPostRouteSelect @0x82420 ldrb r7,[r3,#3]` ->
 *      `GrpMgr::DrawImageClip @0x9ADB4` geometry) -> per-bar draw param
 *      (opaque: Clip immediates unaudited, no pixel mapping claimed).
 *    - `value` (`DrawPostRouteSelect @0x82478 ldrb lr,[lr,#6]` -> DrawImageClip
 *      geometry; corpus stops {0, 20, 40}) -> per-bar draw param (opaque).
 *    - `condA` (`ChangeSelRouteSel @0x82CE8 ldrsb r0,[r7,#9]` -> `LoadGbm
 *      @0x9EAD8`, handle -> `[evmgr+#0x27C]`, freed by `FreeRouteSelect`) ->
 *      per-bar art handle; staged Gbm pixels are NOT in the banks ->
 *      recorded `UNSTAGED`, bars draw as host chrome (below).
 *    - `condB` (`DrawPreRouteSelect @0x8289C ldrsb r3,[r6,#0xC]` -> 12B table
 *      `[CSVData+#0x3C]+condB*12` -> `EFont::SetColor @0x7BFFC`; and
 *      `ChangeSelRouteSel @0x82C8C` -> `GetShowTitleMotion @0x7E7FC` ->
 *      `+0x2C9`) -> per-bar color/motion params; the color table is
 *      unstaged -> host default stroke, recorded.
 *
 *  Host-chrome rule: native bar rects are unaudited and native bar pixels
 *  unstaged, so bars are stroke-only rects + system-font labels in logical
 *  400x240 (`ROP4_PACK.logical`), EXACTLY like the committed hotspot debug
 *  overlay (`paintSceneFrame`: strokeRect + caption, "not room pixels").
 *  Native cursor motion (`ChangeSelRouteSel`, `KeyPressRouteSel @0x82dd4`)
 *  folds into one gesture: tapping bar i answers bar i via `respondRoute(i)`
 *  (the `SetCurSel @0xab6fc` `< maxsel` clamp is preserved by respondRoute's
 *  own range check). No key path is offered (none exists in `src/app.js`).
 *
 *  Pure: served data in, layout out. No DOM, no VM import, no pixels.
 *  Never hand-authors served data: every bar's count/order/dst comes from
 *  the parked `route` + served `entries`, cross-checked fail-closed.
 */

/** Logical playfield (`ROP4_PACK.logical`: 400x240 landscape). */
export const ROP4_ROUTE_LOGICAL = Object.freeze({ w: 400, h: 240 });

/**
 * Host-chrome bar stack (labelled UNKNOWN geometry — DrawImageClip
 * `@0x9ADB4` args unaudited): full-width bars low on the playfield, in
 * option order (index 0 first). Deterministic in logical space; the walk
 * projects through the measured canvas rect (never hardcoded pixels).
 */
export const ROP4_ROUTE_CHROME = Object.freeze({
  x: 60, w: 280, top: 148, barH: 24, gap: 6,
});

function fail(what, msg) {
  throw new RangeError(`rop4 routeselect: ${what} ${msg}`);
}

/**
 * Look up the served row for a parked route id.
 * @param {Array} routeSelect served content.json `routeSelect` rows
 *   (`{id, entries: [[optKind,switch,value,condA,condB,dst]|null x3]}`).
 * @param {number} routeId parked route id (0..21).
 * @returns the served row. Fail-closed when absent or malformed.
 */
export function routeEntriesFor(routeSelect, routeId) {
  if (!Array.isArray(routeSelect)) fail('row', 'served routeSelect must be an array');
  if (!Number.isInteger(routeId) || routeId < 0 || routeId > 21) {
    fail('row', `route id ${String(routeId)} outside the 22-row table 0..21`);
  }
  const row = routeSelect.find((r) => r?.id === routeId) ?? null;
  if (!row || !Array.isArray(row.entries) || row.entries.length !== 3) {
    fail('row', `served routeSelect has no 3-branch row ${routeId}`);
  }
  return row;
}

/**
 * Lay out the parked route menu from the live park + served entries.
 * @param {object} park `{routeId, count, dsts}` (the `session.route` shape).
 * @param {Array|null} entries served 3-branch entries (may hold nulls).
 * @returns frozen `{routeId, count, bars: [{index, optKind, switch, value,
 *   condA, condB, dst, rect, label, art, color, motion}]}`.
 *   Fail-closed on any park-vs-served mismatch (count, order, dst).
 */
export function layoutRoP4RouteSelect(park, entries) {
  if (!park || typeof park !== 'object') fail('layout', 'park must be an object');
  const { routeId, count, dsts } = park;
  if (!Number.isInteger(routeId) || routeId < 0 || routeId > 21) {
    fail('layout', `bad route id ${String(routeId)}`);
  }
  if (!Number.isInteger(count) || count < 1 || count > 3) {
    fail('layout', `bad bar count ${String(count)} (LoadRouteSelect @0x877E0-83C yields 1..3)`);
  }
  if (!Array.isArray(dsts) || dsts.length !== count) {
    fail('layout', `dsts length ${String(dsts?.length)} != count ${count}`);
  }
  if (!Array.isArray(entries) || entries.length !== 3) {
    fail('layout', 'served entries must be the 3-branch row');
  }
  const live = entries.filter((e) => e !== null);
  if (live.length !== count) {
    fail('layout', `served live branches ${live.length} != parked count ${count} (route ${routeId})`);
  }
  const bars = live.map((e, index) => {
    if (!Array.isArray(e) || e.length !== 6) {
      fail('layout', `route ${routeId} bar ${index}: served branch must be [optKind,switch,value,condA,condB,dst]`);
    }
    const [optKind, sw, value, condA, condB, dst] = e;
    for (const [name, v] of [['optKind', optKind], ['switch', sw], ['value', value], ['condA', condA], ['condB', condB], ['dst', dst]]) {
      if (!Number.isInteger(v)) fail('layout', `route ${routeId} bar ${index}: ${name} must be an integer`);
    }
    if (dst !== dsts[index]) {
      fail('layout', `route ${routeId} bar ${index}: served dst ${dst} != parked dst ${dsts[index]}`);
    }
    const rect = Object.freeze({
      x: ROP4_ROUTE_CHROME.x,
      y: ROP4_ROUTE_CHROME.top + index * (ROP4_ROUTE_CHROME.barH + ROP4_ROUTE_CHROME.gap),
      w: ROP4_ROUTE_CHROME.w,
      h: ROP4_ROUTE_CHROME.barH,
    });
    if (rect.y + rect.h > ROP4_ROUTE_LOGICAL.h) {
      fail('layout', `route ${routeId} bar ${index}: host-chrome stack overflows 400x240`);
    }
    return Object.freeze({
      index,
      optKind,
      switch: sw,
      value,
      condA,
      condB,
      dst,
      rect,
      // Host-chrome label: the bar TEXT is unstaged (option-text table
      // DrawPost @0x822E0 0x18-stride undecoded), so the label names the
      // served ids instead of inventing copy. Shell language is Korean.
      label: `선택지 ${index + 1} (이벤트 ${dst})`,
      // Native art handle (LoadGbm @0x9EAD8 -> +0x27C): no staged pixels.
      art: `UNSTAGED:gbm-condA-${condA} (LoadGbm @0x9EAD8 handle; host chrome, not native art)`,
      // Native color/motion params (color table [CSVData+#0x3C] unstaged).
      color: `UNSTAGED:csv-color-condB-${condB} (EFont::SetColor @0x7BFFC; host default stroke)`,
      motion: `motion-condB-${condB} (GetShowTitleMotion @0x7E7FC -> +0x2C9; display-only)`,
    });
  });
  return Object.freeze({
    routeId, count, dsts: Object.freeze([...dsts]),
    bars: Object.freeze(bars),
    chrome: 'UNKNOWN: host-chrome stack (native DrawImageClip @0x9ADB4 geometry unaudited)',
  });
}

/**
 * Hit-test a logical 400x240 point against the laid-out bars.
 * @returns bar index, or null on a miss. Bounds are [x, x+w) x [y, y+h).
 */
export function routeHitAt(layout, x, y) {
  if (!layout || !Array.isArray(layout.bars)) fail('hit', 'layout with bars required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  for (const bar of layout.bars) {
    const r = bar.rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return bar.index;
  }
  return null;
}

/**
 * Describe the host-chrome draw calls for one layout (assertable records,
 * never pixels): one stroked bar + one system-font label per option, in
 * option order, carrying the served column params each native draw reads.
 */
export function describeRoP4RouteDraw(layout) {
  if (!layout || !Array.isArray(layout.bars)) fail('draw', 'layout with bars required');
  const calls = [];
  for (const bar of layout.bars) {
    calls.push(Object.freeze({
      kind: 'route-bar',
      index: bar.index,
      rect: bar.rect,
      stroke: '#fff',
      // The native geometry inputs this bar's DrawImageClip reads
      // (@0x82420 switch, @0x82478 value): carried opaque, never mapped.
      drawParams: Object.freeze({ switch: bar.switch, value: bar.value }),
      art: bar.art,
      color: bar.color,
      motion: bar.motion,
      chrome: 'stroke-only host chrome (hotspot-overlay precedent; not room pixels)',
    }));
    calls.push(Object.freeze({
      kind: 'route-label',
      index: bar.index,
      text: bar.label,
      optKind: bar.optKind,
      optText: 'UNKNOWN: option-text table DrawPost @0x822E0 0x18-stride undecoded',
      font: 'fallback-system-font (staged MXFont has no committed canvas rasterizer)',
      at: Object.freeze({ x: bar.rect.x + 8, y: bar.rect.y + 16 }),
    }));
  }
  return Object.freeze({
    routeId: layout.routeId,
    calls: Object.freeze(calls),
    geometry: 'UNKNOWN: host-chrome stack (DrawImageClip @0x9ADB4 args unaudited)',
    transparency: 'no staged pixels composited; alpha rule untouched (black 0x0000 stays opaque per decodeChildToRgba)',
  });
}
