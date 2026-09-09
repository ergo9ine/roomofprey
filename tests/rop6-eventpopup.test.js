/** RoP6 (회색도시 2) G12 EventPopup proofs: the offline empty state —
 * driven on the REAL form-41 blob through the real modules.
 *
 * Offline the banner store is empty (count 0, ptr NULL): `__Init` takes
 * the early leg (sound, no fill), slot draws are NULL-guarded, slot taps
 * are a 4-byte no-op, close/back work. Guest cites: main binary; record
 * `.analysis/rop6/audit/CF-small-surfaces.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP6_EVENTPOPUP_CELLS,
  createRoP6EventPopup,
  mountRoP6EventPopup,
  roP6EventPopupTap,
} from '../src/ui/rop6/eventpopup.js';
import {
  ROP6_EVENTPOPUP_CHROME,
  blitRoP6EventPopupOps,
  countRoP6RasterPx,
  createRoP6Raster,
  eventPopupOps,
  popupArrowsVisible,
} from '../src/render/rop6/eventpopup-paint.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BLOB41 = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_40.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

test('form 41 mounts with blob-exact cells', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  assert.ok(!m.refusal, m.refusal);
  const rect = (n) => m.byName.get(n).rect;
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.banner0), { x: 170, y: 125, w: 929, h: 261 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.banner1), { x: 170, y: 400, w: 929, h: 261 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.slotTouch0), { x: 170, y: 125, w: 929, h: 261 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.slotTouch1), { x: 170, y: 400, w: 929, h: 261 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.time0), { x: 893, y: 343, w: 198, h: 35 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.time1), { x: 893, y: 617, w: 198, h: 35 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.close), { x: 103, y: 39, w: 57, h: 59 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.touchClose), { x: 68, y: 6, w: 111, h: 111 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.prev), { x: 82, y: 343, w: 100, h: 100 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.next), { x: 1079, y: 343, w: 100, h: 100 });
  assert.deepEqual(rect(ROP6_EVENTPOPUP_CELLS.pageArea), { x: 109, y: 678, w: 1048, h: 21 });
  // Every chrome cell the paint module draws exists in the blob.
  for (const name of ROP6_EVENTPOPUP_CHROME) assert.ok(m.byName.has(name), `missing ${name}`);
  assert.match(mountRoP6EventPopup(new Uint8Array([9, 9, 9]), INFO).refusal, /rop6-eventpopup-bad-blob/);
});

test('offline state: count 0 → early leg, empty slots, blob-default arrows', () => {
  // `__Init @0x18653d`: count<=0 → sound only; pages/current untouched
  // (ctor `@0x185f5c`: pages 0, current -1); arrows never armed.
  const p = createRoP6EventPopup({ count: 0 });
  assert.deepEqual([p.count, p.pages, p.page, p.filled, p.arrows], [0, 0, -1, false, false]);
  assert.deepEqual(p.slots, [null, null]);
  // The zero leg hides nothing: arrows keep blob-default visibility.
  assert.equal(popupArrowsVisible(p), true);
  // Online shapes (still offline art): pages = ceil(count/2) (`@0x18655c`).
  assert.equal(createRoP6EventPopup({ count: 1 }).pages, 1);
  assert.equal(createRoP6EventPopup({ count: 2 }).pages, 1);
  assert.equal(createRoP6EventPopup({ count: 3 }).pages, 2);
  assert.equal(createRoP6EventPopup({ count: 5 }).pages, 3);
  assert.equal(popupArrowsVisible(createRoP6EventPopup({ count: 2 })), false);
  assert.equal(popupArrowsVisible(createRoP6EventPopup({ count: 3 })), true);
});

test('offline taps: slots no-op, close closes, arrows page harmlessly', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  const p = createRoP6EventPopup({ count: 0 });
  // Slot twins → the 4-byte no-op (`OnKeypress_BannerSlot @0x186198`).
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 250, 'release'), { k: 'event-slot', slot: 0, noop: true });
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 520, 'release'), { k: 'event-slot', slot: 1, noop: true });
  assert.deepEqual(roP6EventPopupTap(m, p, 640, 250, 'press'), { k: 'event-slot-press', slot: 0 });
  // Close → disappear (`__Disappear @0x185fec`).
  assert.deepEqual(roP6EventPopupTap(m, p, 130, 70, 'release'), { k: 'event-close' });
  // Arrows wrap (`TransPage @0x1861a0`); with count 0 the page lands on 0
  // and both slots hide (already empty — no visual change).
  const nx = roP6EventPopupTap(m, p, 1130, 390, 'release');
  assert.equal(nx.k, 'event-page');
  assert.deepEqual([nx.page, nx.slots], [0, [null, null]]);
  // Same page twice = no-op (`ChangeCurrentPage @0x186504` early leg).
  const pv = roP6EventPopupTap(m, p, 130, 390, 'release');
  assert.equal(pv.k, 'event-page');
  assert.deepEqual([pv.page, pv.changed], [0, false]);
  const p2 = createRoP6EventPopup({ count: 0 });
  const pv2 = roP6EventPopupTap(m, p2, 130, 390, 'release');
  assert.deepEqual([pv2.page, pv2.slots], [0, [null, null]]);
  // Display cells refuse; clean misses refuse. With the twins hidden
  // (blob view, or an online-emptied slot re-hidden by `SetBannerSlotData`
  // `Show(0) @0x1862a4`), slot taps MISS outright — the banner panels
  // have no id-bit14, so nothing beneath swallows.
  assert.match(roP6EventPopupTap(m, p, 640, 100, 'release').refusal, /rop6-eventpopup-miss/);
  const bannerOnly = mountRoP6EventPopup(BLOB41, INFO, { shown: [] });
  assert.match(roP6EventPopupTap(bannerOnly, p, 640, 250, 'release').refusal, /rop6-eventpopup-miss/);
});

test('paging wraps: <0 → pages-1, >=pages → 0 (`TransPage @0x1861a0`)', () => {
  const p = createRoP6EventPopup({ count: 5 });
  assert.deepEqual(p.changePage(0), { changed: true, page: 0, slots: [0, 1] });
  assert.deepEqual(p.changePage(0), { changed: false, page: 0 });
  p.changePage(2);
  assert.deepEqual(p.slots, [4, null]);
  // Next past the last wraps to 0; prev from 0 wraps to pages-1.
  assert.deepEqual([p.next().page, p.slots], [0, [0, 1]]);
  assert.deepEqual([p.prev().page, p.slots], [2, [4, null]]);
});

test('offline paint: chrome lands, zero banner pixels (blank slots fail)', () => {
  const m = mountRoP6EventPopup(BLOB41, INFO);
  const cells = Object.fromEntries([...m.byName].map(([k, v]) => [k, v.rect]));
  const p = createRoP6EventPopup({ count: 0 });
  const ops = eventPopupOps(p, cells);
  // No img ops offline: both slot images are NULL (`@0x1860c4` guards).
  assert.equal(ops.filter((o) => o.t === 'img').length, 0);
  // All 15 chrome markers + arrows (blob-default visible at count 0).
  const markers = ops.filter((o) => o.t === 'marker');
  assert.equal(markers.length, ROP6_EVENTPOPUP_CHROME.length);
  assert.ok(markers.some((o) => o.label === 'm_sgScrollPrevBtn'));
  assert.ok(markers.some((o) => o.label === 'm_sgScrollNextBtn'));
  // 1-2 banners hide the arrows (`Show(0) @0x1865d4`).
  const ops2 = eventPopupOps(createRoP6EventPopup({ count: 2 }), cells);
  assert.ok(!ops2.some((o) => o.label === 'm_sgScrollPrevBtn'));

  const raster = createRoP6Raster(1280, 768);
  const out = blitRoP6EventPopupOps(ops, { image: () => null }, raster);
  assert.ok(out.markerPx > 0, 'chrome geometry must land');
  assert.equal(out.imgPx, 0);
  // The BG marker covers the whole frame; overlaps make the unique count
  // smaller than the summed fills.
  assert.equal(countRoP6RasterPx(raster), 1280 * 768);
  assert.ok(out.markerPx >= 1280 * 768);
  // A banner pixel without banner data fails: online-shaped states with
  // no art map refuse by name and draw nothing for the slot.
  const online = createRoP6EventPopup({ count: 3 });
  online.changePage(0);
  const opsOn = eventPopupOps(online, cells);
  assert.equal(opsOn.filter((o) => o.t === 'img').length, 0);
  assert.match(opsOn.map((o) => o.frameRefusal || '').join(';'), /rop6-eventpopup-banner-art/);
});
