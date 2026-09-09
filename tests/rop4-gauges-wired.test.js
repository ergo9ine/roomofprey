/** RoP4 achievement gauges WIRED into the frame renderers — per-frame paint proof.
 *
 *  The renderer (src/render/rop4/achievement.js) used to have a single importer: its own
 *  unit. This file proves the three frame call sites at the native wrapper BL addresses:
 *  - Keyword `buildKeywordFrame` (src/render/rop4/notebook.js) plans the bar where the
 *    native `Keyword` wrapper @0xa6b24 BLs KW_DrawAchievement @0xa6b68 (draw state 1,
 *    after the frame chrome, before the 12 cells), fed by the frame's own
 *    `summary.known` / 200 sweep of the gd+0x10b 2-bit bank.
 *  - ColEnd `buildRoP4CollectionModel` (src/render/rop4/collection.js) plans the bar where
 *    the native `ColEnd` wrapper @0xd3bac BLs CE_DrawAchievement @0xd3be8 (draw state 2),
 *    fed by the tab pairs (unlocked / tab total) — the exact [frame,#0x88]/[frame,#0x9a]
 *    outputs of `CE_GetAttainmentCnt @0xd31bc` (40-row bound `cmp #0x28`).
 *  - Mission: NO port renderer exists for the 9_COLLEC_MISS frame and cell [frame,#0x92]
 *    has no port-side open-count model (the ctor @0x53288 only zeroes it @0x532d0), so the
 *    bar FAILS CLOSED BY NAME at resolveAchievementFrameState — pinned here, never guessed.
 *
 *  Per-frame paint proof on a 400x240 buffer from the staged df2186_0/df2187_0 strips:
 *  tiled columns equal calculateAchievementBudget(scalar,total) at (compX + 0xa, compY + 0x1f)
 *  with the df2187 tail cap at budget-1, and a blank/zero-count frame paints no fill
 *  (an empty canvas scores 0). The component-8 anchor is never baked: this file re-walks
 *  record df1882_0 (pinned sha256) and re-derives the position from the blob cells.
 *  No image is opened anywhere.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  calculateAchievementBudget,
  renderAchievementBarForFrame,
  resolveAchievementFrameState,
  planAchievementBarForFrame,
  achievementBarAnchor,
  ACHIEVEMENT_BAR_ANCHOR_ROP4,
  ACHIEVEMENT_BAR_ANCHOR_COMP,
  ACHIEVEMENT_BAR_BASE_OFFSET_X,
  ACHIEVEMENT_BAR_BASE_OFFSET_Y,
  ACHIEVEMENT_BAR_HEIGHT,
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
  countRop4PaintedPixels,
} from '../src/render/rop4/achievement.js';
import { buildKeywordFrame } from '../src/render/rop4/notebook.js';
import { buildRoP4CollectionModel } from '../src/render/rop4/collection.js';
import { SCREEN_ROP4 } from '../src/render/rop4/controls.js';
import { expandStagedChild } from '../src/render/rop4/images.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));

const fillRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8')).children[0]);
const tailRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8')).children[0]);
// [rop4-parity-saves] segment 0 of the frame bars is the df2185_0 head cap (Unicorn: tests/rop4-parity-saves-achievement.test.js)
const headRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2185_0.json'), 'utf8')).children[0]);

function blankScreen() {
  return { width: SCREEN_ROP4.w, height: SCREEN_ROP4.h, data: new Uint8ClampedArray(SCREEN_ROP4.w * SCREEN_ROP4.h * 4) };
}

/** Every x with a fully-opaque pixel in the bar band rows [y, y+12). */
function paintedColumns(target, y0, y1) {
  const cols = [];
  for (let x = 0; x < target.width; x += 1) {
    for (let y = y0; y < y1; y += 1) {
      const i = (y * target.width + x) * 4;
      if (target.data[i + 3] > 127) { cols.push(x); break; }
    }
  }
  return cols;
}

function columnBytes(target, x, y0) {
  const out = [];
  for (let row = 0; row < ACHIEVEMENT_BAR_HEIGHT; row += 1) {
    const i = ((y0 + row) * target.width + x) * 4;
    out.push(...target.data.slice(i, i + 4));
  }
  return out;
}

function expectedColumnBytes(col) {
  const out = [];
  for (let row = 0; row < ACHIEVEMENT_BAR_HEIGHT; row += 1) {
    out.push(...col.subarray(row * 4, row * 4 + 4));
  }
  return out;
}

function paintScreenPlan(plan) {
  const target = blankScreen();
  const state = plan.frame === 'keyword'
    ? { known: plan.scalar, total: plan.total }
    : { unlocked: plan.scalar, total: plan.total };
  const receipt = renderAchievementBarForFrame(plan.frame, state,
    { anchorX: plan.x, anchorY: plan.y, target, fillRgba, tailRgba, headRgba });
  return { target, receipt };
}

/* ---------------- 0. wiring pins (the frame renderers call the renderer) ---------------- */

test('wired: notebook.js + collection.js call planAchievementBarForFrame (native BL sites)', () => {
  const nb = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'notebook.js'), 'utf8');
  const co = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'collection.js'), 'utf8');
  assert.match(nb, /planAchievementBarForFrame\('keyword', \{ known: knownCount \+ reserved2Count \+ reserved3Count/,
    'keyword frame plans the bar from its own open-count sweep (any non-zero field: GetCountAllOpenKeyword @0x90838; port site of wrapper BL @0xa6b68)');
  assert.match(co, /planAchievementBarForFrame\('colend', \{ unlocked, total: members\.length \}\)/,
    'colend frame plans the bar per tab, from the CE_GetAttainmentCnt pair (port site of wrapper BL @0xd3be8)');
  assert.match(co, /planAchievementBarForFrame\('colend', \{[\s\S]*?summary:/,
    'colend model carries the tep_all view too');
});

/* ---------------- 1. keyword frame: paint the model's plan ---------------- */

test('keyword frame paints its bar: known 100/200 -> budget 108 tiled at (compX+0xa, compY+0x1f) with the tail cap last', () => {
  const frame = buildKeywordFrame({ fieldOf: (id) => (id < 100 ? 1 : 0), keywords: CONTENT.keywords, page: 0 });
  const bar = frame.achievement;
  assert.equal(bar.frame, 'keyword');
  assert.equal(bar.scalar, 100, 'scalar = the frame summary.known (gd+0x10b sweep), the reader-decided state');
  assert.equal(bar.total, 200);
  assert.equal(bar.budget, calculateAchievementBudget(100, 200), 'budget = calculateAchievementBudget(scalar, total)');
  assert.equal(bar.budget, 108);
  assert.match(bar.drawOrder, /@0xa6b68/, 'drawOrder cites the native wrapper BL site');
  assert.equal(bar.startX, bar.x + ACHIEVEMENT_BAR_BASE_OFFSET_X, 'startX = compX + 0xa');
  assert.equal(bar.startY, bar.y + ACHIEVEMENT_BAR_BASE_OFFSET_Y, 'startY = compY + 0x1f');

  const { target, receipt } = paintScreenPlan(bar);
  assert.equal(receipt.budget, 108);
  assert.equal(receipt.placedAt.x, bar.startX);
  assert.equal(receipt.placedAt.y, bar.startY);
  const cols = paintedColumns(target, bar.startY, bar.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 108, 'exactly budget tiled columns painted');
  assert.equal(cols[0], bar.startX, 'tiling starts at compX + 0xa');
  assert.equal(cols[cols.length - 1], bar.startX + 107, 'tiling ends at startX + budget - 1 (cap at budget-1)');
  assert.ok(!cols.includes(bar.startX - 1) && !cols.includes(bar.startX + 108), 'no spill outside the budget');
  assert.deepEqual(columnBytes(target, cols[0], bar.startY), expectedColumnBytes(headRgba), 'first column = df2185 head cap (native segment 0)');
  assert.deepEqual(columnBytes(target, cols[1], bar.startY), expectedColumnBytes(fillRgba), 'second column = df2186 fill');
  assert.deepEqual(columnBytes(target, cols[106], bar.startY), expectedColumnBytes(fillRgba), 'column budget-2 = df2186 fill');
  assert.deepEqual(columnBytes(target, cols[107], bar.startY), expectedColumnBytes(tailRgba), 'last column = df2187 tail cap');
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 108 * ACHIEVEMENT_BAR_HEIGHT,
    '1296 disciplined pixels');
});

test('keyword frame with a blank bank paints no fill (zero-count -> budget 0, empty canvas scores 0)', () => {
  const frame = buildKeywordFrame({ fieldOf: () => 0, keywords: CONTENT.keywords, page: 0 });
  assert.equal(frame.summary.known, 0);
  assert.equal(frame.achievement.budget, 0);
  assert.equal(frame.achievement.segments.length, 0);
  const { target, receipt } = paintScreenPlan(frame.achievement);
  assert.equal(receipt.segmentsPainted, 0, 'no fill, no tail cap at budget 0');
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
});

/* ---------------- 2. gallery (ColEnd) frame: paint the tab plans ---------------- */

function bankOf(ids) {
  const bank = new Array(11).fill(0);
  for (const id of ids) bank[id >> 2] |= (1 << ((3 - (id & 3)) * 2)); // Set2BitSwitch value 1
  return bank;
}

test('colend frame paints per-tab bars: e02 2/4 -> 108 px; tep_all view 2/40 -> 10 px; full -> 216 px', () => {
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bankOf([6, 18]) });
  const e02 = model.tabs.find((t) => t.id === 'e02');
  assert.equal(e02.unlocked, 2);
  assert.equal(e02.total, 4, 'CE_GetAttainmentCnt tab total [frame,#0x9a] (32/4/4/40 per mode)');
  const bar = e02.achievement;
  assert.equal(bar.scalar, 2);
  assert.equal(bar.total, 4);
  assert.equal(bar.budget, calculateAchievementBudget(2, 4));
  assert.equal(bar.budget, 108);
  assert.match(bar.drawOrder, /@0xd3be8/, 'drawOrder cites the native wrapper BL site');
  assert.equal(bar.startX, bar.x + 10);
  assert.equal(bar.startY, bar.y + 31);

  let painted = paintScreenPlan(bar);
  let cols = paintedColumns(painted.target, bar.startY, bar.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 108);
  assert.deepEqual(columnBytes(painted.target, cols[107], bar.startY), expectedColumnBytes(tailRgba), 'cap at budget-1');
  assert.equal(painted.receipt.paintedPixels, 108 * ACHIEVEMENT_BAR_HEIGHT);

  const all = model.achievement;
  assert.equal(all.scalar, 2, 'model-level bar = the tep_all (mode 3) reading');
  assert.equal(all.total, 40);
  assert.equal(all.budget, 10, 'floor(2*100/40)=5% -> floor(5*216/100)=10 px');
  painted = paintScreenPlan(all);
  cols = paintedColumns(painted.target, all.startY, all.startY + ACHIEVEMENT_BAR_HEIGHT);
  assert.equal(cols.length, 10);
  assert.equal(cols[9], all.startX + 9);
  assert.deepEqual(columnBytes(painted.target, cols[9], all.startY), expectedColumnBytes(tailRgba));

  const full = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bankOf([...Array(40).keys()]) });
  assert.equal(full.achievement.budget, calculateAchievementBudget(40, 40));
  assert.equal(full.achievement.budget, 216, 'all-40 unlocked -> full strip (head + 214 fill + tail cap)');
  assert.equal(full.achievement.headCount, 1, 'segment 0 is the df2185 head cap (Unicorn: tests/rop4-parity-saves-achievement.test.js)');
  assert.equal(full.achievement.fillCount, 214);
  assert.equal(full.achievement.tailCount, 1);
});

test('colend frame with an empty bank paints no fill on every tab (zero-count, empty canvas scores 0)', () => {
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: new Array(11).fill(0) });
  assert.deepEqual(model.tabs.map((t) => t.achievement.budget), [0, 0, 0, 0]);
  assert.equal(model.achievement.budget, 0);
  for (const bar of [...model.tabs.map((t) => t.achievement), model.achievement]) {
    const { target, receipt } = paintScreenPlan(bar);
    assert.equal(receipt.segmentsPainted, 0);
    assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
  }
});

// Pin MOVED FORWARD by the mission build job (gallery-mount.md §6 / cea1620
// hub-faithful precedent — the falsified-by-design shape): the 9_COLLEC_MISS
// renderer is now BUILT and models [frame,#0x92] from the gd+0x167a bank, but
// it composes the SEGMENT/PAINT helpers with the live comp-8 anchor and NEVER
// calls the throwing resolver — the fail-closed pins above stay true.
// Move BACK means: deleting src/render/rop4/mission.js (+ src/ui/rop4/
// mission.js, tests/rop4-mission-frame-wired.test.js) restores the
// renderer-absent state this pinned; the resolver throws are untouched.
test('mission frame: resolver stays CLOSED by name (pin moved: renderer built, models +0x92 without the resolver)', () => {
  const reason = /Mission frame state source \(cell \+0x92 @0x52660\) is unmodelled in the port \(fail closed\)/;
  assert.throws(() => resolveAchievementFrameState('mission', { opened: 12 }), reason);
  assert.throws(() => planAchievementBarForFrame('mission', { count: 12 }), reason,
    'planning the bar for the mission frame refuses (never a guessed percent)');
  assert.throws(() => renderAchievementBarForFrame('mission', {}, {}), reason);
  assert.throws(() => planAchievementBarForFrame('mission', 12), reason,
    'even a raw count is refused: mission must name its missing scalar, not consume a guess');

  // The frame renderer is THERE now (was [] at gauges time): the mission job's
  // buildRoP4MissionPage models the @0x51bc0 open-count from the bank itself.
  const renderers = fs.readdirSync(path.join(ROOT, 'src', 'render', 'rop4'));
  assert.deepEqual(renderers.filter((f) => /mission/i.test(f)), ['mission.js'],
    'mission-frame renderer built at src/render/rop4/mission.js (bar via the helper primitives, resolver untouched)');
  // And the bar never paints for it THROUGH THE RESOLVER: even the anchor is readable.
  const anchor = achievementBarAnchor('mission');
  assert.equal(anchor.scene, 9, 'the scene-9 comp-8 cell is known (CONSTANT-RAM)');
});

/* ---------------- 4. anchor provenance: blob cells, not a baked pair ---------------- */

test('component-8 anchors are re-walked from record df1882_0 and DERIVED, never baked', () => {
  const file = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin');
  const blob = fs.readFileSync(file);
  const sha = crypto.createHash('sha256').update(blob).digest('hex');
  assert.equal(sha, ACHIEVEMENT_BAR_ANCHOR_ROP4.recordSha256, 'record identity == the controls.js pin');
  assert.equal(blob.length, 19718, 'record size pinned');

  // UIData::load @0xcee3c walk (uiscene.md §2 framing).
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2; // container name + u16 groupCount
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = { 7: 'keyword', 8: 'colend', 9: 'mission' };
  let found = 0;
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1; // scene flag
    const compCount = blob[p]; p += 1;
    assert.ok(Number.isInteger(compCount) && compCount >= 0, 'scene comp count byte');
    if (want[s]) assert.equal(compCount, 32, `${want[s]} scene ships 32 components`);
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1; p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (want[s] && c === ACHIEVEMENT_BAR_ANCHOR_COMP) {
        found += 1;
        const cell = ACHIEVEMENT_BAR_ANCHOR_ROP4.frames[want[s]];
        assert.equal(label, ACHIEVEMENT_BAR_ANCHOR_ROP4.label, `${want[s]}: blob comp 8 is 04_c_box`);
        assert.deepEqual(
          { at, baseX: x, baseY: y, wPct: wp, hPct: hp },
          { at: cell.at, baseX: cell.baseX, baseY: cell.baseY, wPct: cell.wPct, hPct: cell.hPct },
          `${want[s]}: cited blob cell matches the table`,
        );
        assert.equal(art, 36, 'wire art 36: state-cell-less box host');
        assert.equal(nf, 0, 'no state cells — the achievement blit is its only painter (5.3 rule)');
        const anchor = achievementBarAnchor(want[s]);
        assert.equal(anchor.x, x + Math.trunc(wp * SCREEN_ROP4.w / 100), 'position DERIVED from the cells (UI_GetComponentPositionX r2!=0 arm @0xd0498)');
        assert.equal(anchor.y, y + Math.trunc(hp * SCREEN_ROP4.h / 100), 'UI_GetComponentPositionY r2!=0 arm @0xd052c');
        assert.equal(anchor.blobAt, cell.at, 'anchor cites its blob byte offset');
      }
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(found, 3, 'all three frames comp-8 visited');
});

test('plans are frozen pure data: budget/cap invariants hold across the wired domain', () => {
  for (const known of [0, 1, 33, 50, 99, 100, 137, 199, 200]) {
    const frame = buildKeywordFrame({ fieldOf: (id) => (id < known ? 1 : 0), keywords: CONTENT.keywords, page: 0 });
    const bar = frame.achievement;
    assert.equal(bar.budget, calculateAchievementBudget(known, 200));
    assert.equal(bar.segments.length, bar.budget);
    // [rop4-parity-saves] the frame bars: head cap + fill + tail (a one-segment bar is unreachable: the smallest budget is 2)
    assert.equal(bar.fillCount, Math.max(0, bar.budget - 2));
    assert.equal(bar.headCount, bar.budget > 0 ? 1 : 0);
    assert.equal(bar.tailCount, bar.budget > 0 ? 1 : 0);
    if (bar.budget > 0) {
      assert.equal(bar.segments[bar.budget - 1].asset, ACHIEVEMENT_BAR_TAIL_ASSET);
      assert.equal(bar.segments[0].asset, 'df2185_0');
    }
  }
});
