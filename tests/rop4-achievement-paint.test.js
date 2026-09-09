/** RoP4 achievement bar renderer tests — arithmetic proof, segmented tiling, staged fidelity.
 *
 *  Tests:
 *  - Pinned sha256 + dimensions of staged df2186_0 (fill) and df2187_0 (tail cap).
 *  - Native integer arithmetic proof: 0 -> 0 px, 50 -> 108 px, 100 -> 216 px.
 *  - Full 0..100 percentage table (101/101 values checked) + 0..24 mission table.
 *  - Segmented 1-px tiling: anchor (compX + 0xa, compY + 0x1f), fill df2186 up to budget - 2,
 *    tail cap df2187 at budget - 1.
 *  - Disciplined pixel counts: blank canvas scores 0, painted canvas scores budget * 12.
 *  - Frame resolution: Keyword and ColEnd paint, Mission fails closed by name.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  calculateAchievementBudget,
  buildAchievementBarSegments,
  resolveAchievementFrameState,
  renderAchievementBar,
  renderAchievementBarForFrame,
  ACHIEVEMENT_BAR_BASE_OFFSET_X,
  ACHIEVEMENT_BAR_BASE_OFFSET_Y,
  ACHIEVEMENT_BAR_MAX_BUDGET,
  ACHIEVEMENT_BAR_HEIGHT,
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
  countRop4PaintedPixels,
} from '../src/render/rop4/achievement.js';
import { expandStagedChild } from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

/* ---------------- 1. staged asset fidelity ---------------- */

test('rop4 achievement: df2186_0 and df2187_0 staged byte-exact with pinned sha256 and dimensions', () => {
  const p2186 = path.join(IMG, 'df2186_0.json');
  const p2187 = path.join(IMG, 'df2187_0.json');

  assert.ok(fs.existsSync(p2186), 'df2186_0.json exists on disk');
  assert.ok(fs.existsSync(p2187), 'df2187_0.json exists on disk');

  const doc2186 = JSON.parse(fs.readFileSync(p2186, 'utf8'));
  const doc2187 = JSON.parse(fs.readFileSync(p2187, 'utf8'));

  // df2186_0: fill strip, 32 B raw, 1x12, 4bpp, 6 palette entries
  assert.equal(doc2186.record.size, 32, 'df2186_0 size 32 B');
  assert.equal(
    doc2186.record.sha256,
    'fabc9c01e9107c989e87b62a9843e567517db944437d0fbfd88b47ad1a45bd26',
    'df2186_0 sha256 pinned',
  );
  assert.equal(doc2186.childCount, 1, 'df2186_0 childCount 1');
  assert.equal(doc2186.children[0].w, 1, 'df2186_0 width 1');
  assert.equal(doc2186.children[0].h, 12, 'df2186_0 height 12');
  assert.equal(doc2186.children[0].bpp, 4, 'df2186_0 bpp 4');
  assert.equal(doc2186.children[0].paletteCount, 6, 'df2186_0 paletteCount 6');

  // df2187_0: tail cap, 44 B raw, 1x12, 4bpp, 12 palette entries
  assert.equal(doc2187.record.size, 44, 'df2187_0 size 44 B');
  assert.equal(
    doc2187.record.sha256,
    '94e7082c08f580c136bc460566549a824661ac522ca080709744c9154e224cd3',
    'df2187_0 sha256 pinned',
  );
  assert.equal(doc2187.childCount, 1, 'df2187_0 childCount 1');
  assert.equal(doc2187.children[0].w, 1, 'df2187_0 width 1');
  assert.equal(doc2187.children[0].h, 12, 'df2187_0 height 12');
  assert.equal(doc2187.children[0].bpp, 4, 'df2187_0 bpp 4');
  assert.equal(doc2187.children[0].paletteCount, 12, 'df2187_0 paletteCount 12');
});

/* ---------------- 2. native integer arithmetic proof table ---------------- */

test('rop4 achievement: scalar -> px table proof (0, 50, 100 + full 0..100 table checked)', () => {
  // Key proof points
  assert.equal(calculateAchievementBudget(0), 0, 'scalar 0% -> 0 px');
  assert.equal(calculateAchievementBudget(50), 108, 'scalar 50% -> 108 px');
  assert.equal(calculateAchievementBudget(100), 216, 'scalar 100% -> 216 px');

  // Full 0..100 percentage proof table
  let checked = 0;
  for (let p = 0; p <= 100; p += 1) {
    const budget = calculateAchievementBudget(p);
    const expected = Math.floor((p * 216) / 100);
    assert.equal(budget, expected, `percentage ${p}% -> ${expected} px`);
    assert.ok(budget >= 0 && budget <= 216, `budget ${budget} in 0..216`);
    checked += 1;
  }
  assert.equal(checked, 101, 'all 101 percentage values 0..100 verified');

  // Full 0..24 mission proof table
  let missionChecked = 0;
  for (let s = 0; s <= 24; s += 1) {
    const budget = calculateAchievementBudget(s, 24);
    const p = Math.floor((s * 100) / 24);
    const expected = Math.floor((p * 216) / 100);
    assert.equal(budget, expected, `mission count ${s}/24 (p=${p}%) -> ${expected} px`);
    missionChecked += 1;
  }
  assert.equal(missionChecked, 25, 'all 25 mission scalar values 0..24 verified');

  // Boundaries and edge cases
  assert.throws(() => calculateAchievementBudget(-1), /RangeError/);
  assert.throws(() => calculateAchievementBudget(101), /RangeError/);
  assert.throws(() => calculateAchievementBudget(1.5), /TypeError/);
  assert.throws(() => calculateAchievementBudget(25, 24), /RangeError/);
});

/* ---------------- 3. segmented 1-px column tiling ---------------- */

test('rop4 achievement: segmented 1-px column tiling at anchor (compX + 0xa, compY + 0x1f)', () => {
  const anchorX = 100;
  const anchorY = 50;

  // Empty bar: budget = 0 -> 0 segments
  const empty = buildAchievementBarSegments({ scalar: 0, anchorX, anchorY });
  assert.equal(empty.budget, 0, 'empty budget 0');
  assert.equal(empty.width, 0, 'empty width 0');
  assert.equal(empty.segments.length, 0, 'empty segments 0');

  // Single pixel: budget = 1 -> 1 tail cap segment, 0 fill
  const single = buildAchievementBarSegments({ scalar: 1, anchorX, anchorY });
  assert.equal(single.budget, 2, 'p=1% -> 2 px'); // floor(1 * 216 / 100) = 2

  // Half bar: 50% -> 108 px (107 fill + 1 tail cap)
  const half = buildAchievementBarSegments({ scalar: 50, anchorX, anchorY });
  assert.equal(half.budget, 108, 'budget 108');
  assert.equal(half.startX, anchorX + ACHIEVEMENT_BAR_BASE_OFFSET_X, 'startX = anchorX + 10');
  assert.equal(half.startY, anchorY + ACHIEVEMENT_BAR_BASE_OFFSET_Y, 'startY = anchorY + 31');
  assert.equal(half.segments.length, 108, '108 segments total');
  assert.equal(half.fillCount, 107, '107 fill segments');
  assert.equal(half.tailCount, 1, '1 tail segment');

  // Verify tiling sequence: fill df2186 on 0..106, tail df2187 at 107
  for (let i = 0; i < 107; i += 1) {
    const seg = half.segments[i];
    assert.equal(seg.x, anchorX + 10 + i, `segment ${i} x position`);
    assert.equal(seg.y, anchorY + 31, `segment ${i} y position`);
    assert.equal(seg.asset, ACHIEVEMENT_BAR_FILL_ASSET, `segment ${i} is fill df2186_0`);
    assert.equal(seg.isTail, false, `segment ${i} is not tail`);
  }
  const tailSeg = half.segments[107];
  assert.equal(tailSeg.x, anchorX + 10 + 107, 'tail segment x position');
  assert.equal(tailSeg.y, anchorY + 31, 'tail segment y position');
  assert.equal(tailSeg.asset, ACHIEVEMENT_BAR_TAIL_ASSET, 'tail segment is tail cap df2187_0');
  assert.equal(tailSeg.isTail, true, 'tail segment isTail true');

  // Full bar: 100% -> 216 px (215 fill + 1 tail cap)
  const full = buildAchievementBarSegments({ scalar: 100, anchorX, anchorY });
  assert.equal(full.budget, 216, 'budget 216');
  assert.equal(full.fillCount, 215, '215 fill segments');
  assert.equal(full.tailCount, 1, '1 tail segment');
  assert.equal(full.segments[215].isTail, true, 'last segment 215 is tail');
  assert.equal(full.segments[214].isTail, false, 'segment 214 is fill');
});

/* ---------------- 4. canvas compositing and disciplined pixel scoring ---------------- */

test('rop4 achievement: canvas compositing — blank canvas scores 0, painted scores budget * 12', () => {
  const d2186 = JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8'));
  const d2187 = JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8'));
  const fillRgba = expandStagedChild(d2186.children[0]);
  const tailRgba = expandStagedChild(d2187.children[0]);

  // Both strips have exactly 12/12 disciplined pixels
  assert.equal(countRop4PaintedPixels(fillRgba, 12), 12, 'fill df2186_0 paints 12/12 disciplined pixels');
  assert.equal(countRop4PaintedPixels(tailRgba, 12), 12, 'tail df2187_0 paints 12/12 disciplined pixels');

  // Screen buffer 400x240
  const W = 400;
  const H = 240;
  const target = {
    width: W,
    height: H,
    data: new Uint8ClampedArray(W * H * 4),
  };

  // Blank canvas control scores 0
  assert.equal(countRop4PaintedPixels(target.data, W * H), 0, 'blank canvas scores 0');

  // Render 50% achievement bar (budget = 108 px)
  const receipt = renderAchievementBar({
    scalar: 50,
    anchorX: 20,
    anchorY: 30,
    target,
    fillRgba,
    tailRgba,
  });

  assert.equal(receipt.budget, 108, 'receipt budget 108');
  assert.equal(receipt.segmentsPainted, 108, '108 segments painted');
  assert.equal(receipt.placedAt.x, 30, 'placedAt.x = 20 + 10 = 30');
  assert.equal(receipt.placedAt.y, 61, 'placedAt.y = 30 + 31 = 61');

  // Disciplined pixel count on target buffer: 108 columns * 12 pixels = 1296 pixels
  const counted = countRop4PaintedPixels(target.data, W * H);
  assert.equal(counted, 108 * 12, 'target buffer scores exactly 108 * 12 = 1296 disciplined pixels');
  assert.equal(receipt.paintedPixels, 108 * 12, 'receipt paintedPixels matches buffer recount');

  // Test with 2D context mock (putImageData)
  const calls = [];
  const mockCtx = {
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (img, x, y) => { calls.push({ x, y, img }); },
  };

  renderAchievementBar({
    scalar: 50,
    anchorX: 20,
    anchorY: 30,
    ctx: mockCtx,
    fillRgba,
    tailRgba,
  });

  assert.equal(calls.length, 108, 'putImageData called 108 times (1 per segment column)');
  assert.equal(calls[0].x, 30, 'first call x = 30');
  assert.equal(calls[107].x, 30 + 107, 'last call x = 137');
});

/* ---------------- 5. frame state resolution & fail-closed ---------------- */

test('rop4 achievement: frame resolution — Keyword & ColEnd paint; Mission fails closed by name', () => {
  // Keyword: known / 200
  const kwState = { summary: { known: 100, total: 200 } };
  const kw = resolveAchievementFrameState('keyword', kwState);
  assert.equal(kw.frame, 'keyword');
  assert.equal(kw.scalar, 100);
  assert.equal(kw.total, 200);
  const kwBudget = calculateAchievementBudget(kw.scalar, kw.total);
  assert.equal(kwBudget, 108, 'Keyword 100/200 -> 108 px');

  // ColEnd: unlocked / 40
  const ceState = { summary: { unlocked: 20, total: 40 } };
  const ce = resolveAchievementFrameState('colend', ceState);
  assert.equal(ce.frame, 'colend');
  assert.equal(ce.scalar, 20);
  assert.equal(ce.total, 40);
  const ceBudget = calculateAchievementBudget(ce.scalar, ce.total);
  assert.equal(ceBudget, 108, 'ColEnd 20/40 -> 108 px');

  // Also accepts 'collection' alias
  const coll = resolveAchievementFrameState('collection', { summary: { unlocked: 40, total: 40 } });
  assert.equal(coll.scalar, 40);
  assert.equal(calculateAchievementBudget(coll.scalar, coll.total), 216, 'Collection 40/40 -> 216 px');

  // Mission: state cell +0x92 is unmodelled in port -> MUST FAIL CLOSED BY NAME
  assert.throws(
    () => resolveAchievementFrameState('mission', { cell92: 12 }),
    /Mission frame state source .* is unmodelled in the port \(fail closed\)/,
    'Mission frame fails closed by name',
  );
  assert.throws(
    () => renderAchievementBarForFrame('mission', {}),
    /Mission frame state source .* is unmodelled/,
    'renderAchievementBarForFrame fails closed for Mission',
  );

  // Unknown frame fails closed
  assert.throws(() => resolveAchievementFrameState('unknown_frame', {}), /unrecognised frame/);
});
