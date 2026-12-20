/**
 * P6-UI-17 regression: `Form 37 RecommendMenu` must mount the shipped form's
 * OnResize -> Anchor2 writeback (`rop6AdjustFormTree`) over `1_36.bin`
 * instead of pinning authored rects. The pre-fix mount left 48 of the 50 tree
 * nodes >2px off (max 670px against the authored frame) and put the cash /
 * coupon pills bottom-left at (419,617) / (304,617); the anchored form puts
 * them top-right at (792,117) / (974,117).
 *
 * Reads the real blob from `public/assets6/blobs/gameui.png` and the name pool
 * from `0.bin`, so the assertions are pinned to the shipped bytes, not to a
 * hand-copied fixture.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  mountRoP6Recommend,
  ROP6_RECOMMEND_CELLS,
  ROP6_RECOMMEND_FORM,
} from '../../../src/packs/rop6/ui/coupon.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { rop6PaintCouponArt } from '../../../src/packs/rop6/render/ui-art-host.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const FORM_37_BYTES = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '1_36.bin')));

const RAW_FORM_37 = parseRoP6Form(FORM_37_BYTES, { formIndex: ROP6_RECOMMEND_FORM - 1 });
const ADJUSTED_37 = rop6AdjustFormTree(RAW_FORM_37, FORM_37_BYTES);

function maxRectDelta(a, b) {
  return Math.max(
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.w - b.w),
    Math.abs(a.h - b.h),
  );
}

/** Absolute rects of the raw (unanchored) authored tree. */
function authoredRects(nodes, ax = 0, ay = 0, out = []) {
  for (const node of nodes) {
    const x = ax + node.x;
    const y = ay + node.y;
    out.push({ offset: node.offset, rect: { x, y, w: node.w, h: node.h } });
    authoredRects(node.children, x, y, out);
  }
  return out;
}

function mountElementRects(rec) {
  return new Map(rop6UiFormElements(FORM_37_BYTES, INFO, rec.form).map((el) => [el.name, el.rect]));
}

test('P6-UI-17: all Form 37 cells resolve 0px against rop6AdjustFormTree', () => {
  const rec = mountRoP6Recommend(FORM_37_BYTES, INFO, {});
  assert.equal(rec.formId, ROP6_RECOMMEND_FORM);
  assert.equal(ROP6_RECOMMEND_FORM, 37);
  assert.equal(ROP6_RECOMMEND_CELLS.length, 15);

  let over2 = 0;
  let worst = 0;
  for (const cell of ROP6_RECOMMEND_CELLS) {
    const adjusted = ADJUSTED_37.get(cell.blob);
    assert.ok(adjusted, `adjusted tree node @${cell.blob} (${cell.name})`);
    const twin = rec.twins[cell.role];
    assert.ok(twin, `runtime twin for role ${cell.role}`);
    const delta = maxRectDelta(twin, adjusted);
    if (delta > 2) over2 += 1;
    worst = Math.max(worst, delta);
    assert.equal(delta, 0, `cell ${cell.name} takes the anchored rect`);
  }
  assert.equal(over2, 0, '0 nodes sit >2px off the anchored tree');
  assert.equal(worst, 0, 'every cell matches the anchored tree exactly');
});

test('P6-UI-17: cash/coupon pills anchor top-right at (792,117)/(974,117)', () => {
  const rec = mountRoP6Recommend(FORM_37_BYTES, INFO, {});

  assert.deepEqual(rec.twins['cash-area'], { x: 792, y: 117, w: 103, h: 24 });
  assert.deepEqual(rec.twins['coupon-area'], { x: 974, y: 117, w: 39, h: 24 });

  // The pre-fix bottom-left pins (pre-anchor footer strip) must not survive.
  assert.notEqual(rec.twins['cash-area'].x, 418);
  assert.notEqual(rec.twins['cash-area'].y, 616);
  assert.notEqual(rec.twins['coupon-area'].x, 304);
  assert.notEqual(rec.twins['coupon-area'].y, 616);
  assert.ok(rec.twins['cash-area'].x > 640, 'cash pill is on the right half');
  assert.ok(rec.twins['coupon-area'].y < 200, 'coupon pill is in the header row');

  // The mount itself carries the anchored nodes (proof the writeback ran).
  const mounted = mountElementRects(rec);
  assert.deepEqual(mounted.get('m_pnlCashPointArea'), { x: 792, y: 117, w: 103, h: 24 });
  assert.deepEqual(mounted.get('m_pnlDiscountCouponArea'), { x: 974, y: 117, w: 39, h: 24 });

  // The table keeps the pre-anchor pins documented for audit only.
  const byRole = new Map(ROP6_RECOMMEND_CELLS.map((cell) => [cell.role, cell]));
  assert.deepEqual(byRole.get('cash-area').rect, { x: 418, y: 616, w: 103, h: 24 });
  assert.deepEqual(byRole.get('coupon-area').rect, { x: 304, y: 616, w: 39, h: 24 });
});

test('P6-UI-17: the authored tree is the bug (48/50 >2px); the mount is 0', () => {
  const authored = authoredRects(RAW_FORM_37.children);
  assert.equal(authored.length, 50, 'Form 37 ships 50 tree nodes');

  let authoredOver2 = 0;
  let authoredWorst = 0;
  for (const node of authored) {
    const adjusted = ADJUSTED_37.get(node.offset);
    assert.ok(adjusted, `adjusted tree node @${node.offset}`);
    const delta = maxRectDelta(node.rect, adjusted);
    if (delta > 2) authoredOver2 += 1;
    authoredWorst = Math.max(authoredWorst, delta);
  }
  assert.equal(authoredOver2, 48, '48 of 50 authored nodes are >2px unanchored');
  assert.ok(authoredWorst > 600, `authored drift is large (${authoredWorst}px)`);

  const rec = mountRoP6Recommend(FORM_37_BYTES, INFO, {});
  const mountedOver2 = ROP6_RECOMMEND_CELLS
    .filter((cell) => maxRectDelta(rec.twins[cell.role], ADJUSTED_37.get(cell.blob)) > 2)
    .length;
  assert.equal(mountedOver2, 0, 'the mount exposes 0 >2px diffs');
});

test('P6-UI-17: anchored twins keep the Form 37 routing intact', () => {
  const rec = mountRoP6Recommend(FORM_37_BYTES, INFO, {});
  assert.deepEqual(rec.twins.field, { x: 508, y: 206, w: 329, h: 35 });
  assert.deepEqual(rec.twins['input-touch'], { x: 490, y: 187, w: 499, h: 73 });
  assert.deepEqual(rec.twins['submit-touch'], { x: 989, y: 187, w: 125, h: 73 });

  // Every touch twin hits at its anchored center (submit twin = submit()).
  for (const cell of ROP6_RECOMMEND_CELLS) {
    if (!/-touch$/.test(cell.role)) continue;
    const rect = rec.twins[cell.role];
    const cx = rect.x + (rect.w >> 1);
    const cy = rect.y + (rect.h >> 1);
    const tap = rec.tap(cx, cy);
    assert.equal(tap.hit, cell.name, `center of ${cell.name}`);
    if (cell.role !== 'submit-touch') assert.ok(tap.intents.length > 0, `intent for ${cell.name}`);
  }

  // Empty gate: the submit twin still skips StartNetwork @0x17184c.
  assert.equal(rec.submit().intents[0].type, 'recommend-submit-empty');
  const focus = rec.tap(741, 224);
  assert.equal(focus.intents[0].type, 'recommend-focus');
  assert.deepEqual(rec.type('TOKEN9'), { text: 'TOKEN9', empty: false });
  const sub = rec.tap(1052, 224);
  assert.equal(sub.intents[0].type, 'recommend-submit');
  assert.equal(sub.intents[0].id, 'TOKEN9');
  assert.equal(sub.intents[0].task, 0x30);
  // Seam z: submit starts at the anchored x=989 and covers the input twin.
  assert.equal(rec.tap(989, 224).intents[0].type, 'recommend-submit');
  // Copy / close / help / SNS lane.
  assert.equal(rec.tap(1052, 374).intents[0].type, 'recommend-copy');
  assert.equal(rec.tap(177, 129).intents[0].type, 'recommend-close');
  assert.equal(rec.tap(1092, 129).intents[0].type, 'recommend-help');
  assert.equal(rec.tap(545, 541).intents[0].name, 'recommend-sns-link0');
  assert.equal(rec.tap(689, 541).intents[0].name, 'recommend-sns-link1');
  assert.equal(rec.tap(832, 541).intents[0].name, 'recommend-sns-link2');
  // Background and the old bottom-left strip eat silently.
  assert.equal(rec.tap(10, 10).hit, null);
  assert.equal(rec.tap(430, 629).hit, null, 'no clickable twin at the authored cash pill');
  assert.equal(rec.tap(320, 629).hit, null, 'no clickable twin at the authored coupon pill');
});

test('P6-UI-17: refusals stay named', () => {
  assert.ok(mountRoP6Recommend(new Uint8Array(8), INFO).refusal.startsWith('rop6-coupon-bad-blob'));
  const truncated = mountRoP6Recommend(FORM_37_BYTES, INFO.slice(0, 64));
  assert.ok(truncated.refusal.startsWith('rop6-coupon-cell-absent'));
});

test('P6-UI-17: coupon art keeps the anchored field ink left-aligned', () => {
  const texts = [];
  const ctx2d = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    save() {},
    restore() {},
    setTransform() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    rect() {},
    clip() {},
    drawImage() {},
  };
  const host = {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    ensureSprite() { return null; },
    ensureImage() { return null; },
    spriteSetsToParsed() { return []; },
    images: new Map(),
    paintCtx() { return ctx2d; },
    fontReady() { return true; },
    drawText(run) { texts.push(run); return { glyphs: 1 }; },
    fallbackText() {},
    fallbackRect() {},
    cssOf() { return '#ffffff'; },
  };
  const mount = { twins: { field: { x: 508, y: 206, w: 329, h: 35 } }, field: { text: 'TOKEN9' } };
  rop6PaintCouponArt(host, { screen: { mount }, tick: 0 });
  const run = texts.find((t) => t.text === 'TOKEN9');
  assert.ok(run, 'anchored field text run');
  assert.equal(run.align, 0x11, 'field ink stays left-aligned');
  assert.deepEqual([run.x, run.y], [516, 206 + (35 >> 1)]);
});
