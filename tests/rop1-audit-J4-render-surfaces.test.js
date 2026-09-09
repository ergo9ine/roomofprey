/**
 * Comprehensive verification tests for Job J4: Render surfaces, menus, minigame geometry
 * Audit IDs confirmed and fixed from .analysis/rop1/FULL-AUDIT-2026-09-20.md
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { centerLineOffset, layoutText } from '../src/render/text.js';
import { slateAbsolutePos, SLATE_BASE_X, SLATE_BASE_Y } from '../src/minigames/slate.js';
import { wallHitFromPoint, WALL_HIT_RIGHT, WALL_HIT_BOTTOM } from '../src/minigames/wall.js';
import { steamHitFromPoint, STEAM_BASE_X, STEAM_BASE_W, STEAM_BASE_Y, STEAM_BASE_H } from '../src/minigames/steam.js';
import { puzzleHitFromPoint, PUZZLE_CELL_X, PUZZLE_CELL_Y, PUZZLE_TILE } from '../src/minigames/puzzle.js';
import { lockHitFromPoint, lockArrowRects } from '../src/minigames/lock.js';
import { paintOuterBands } from '../src/minigames/view.js';
import {
  titleBannerPlan,
  Renderer,
  flashlightRadiusFor,
  FLASHLIGHT_RADII,
} from '../src/render/renderer.js';
import {
  TRTI_BANK,
  getTrtiText,
  getLinkedText,
  getLinkedCount,
} from '../src/resources/linked-text.js';
import {
  buildKeywordEnabledIds,
  openKeywordDetailEffect,
  createKeywordDetail,
  charRowOriginOf,
  quitRowOriginOf,
  helpGeometryOf,
  characterListTouch,
  keywordTouch,
  helpTouch,
  quitTouch,
  isCancelTouch,
} from '../src/ui/native-secondary-menu.js';
import {
  characterListPlan,
  characterDetailPlan,
  keywordMenuPlan,
  keywordDetailPlan,
  endingDetailPlan,
  quitMenuPlan,
  helpPlan,
  optionsPlan,
} from '../src/render/native-secondary-menu.js';
import { createNativeCredits } from '../src/ui/native-credits.js';

// 1. centered-line-overflow-1px-clamp
test('J4: centered-line-overflow-1px-clamp: centerLineOffset centers overflowing lines without clamp', () => {
  // Line width (110) > box width (100) -> centered negative offset (100 - 110) >> 1 = -5
  const offset = centerLineOffset(110, 100);
  assert.equal(offset, -5);
});

// 2. trailing-semicolon-extra-line-and-page
test('J4: trailing-semicolon-extra-line-and-page: layoutText does not add extra line on trailing newline', () => {
  const font = {
    advanceForChar: () => 7,
    extentForChar: () => 6,
    charWidth: 7,
    lineHeight: 12,
  };
  const laidNoTrail = layoutText('첫째줄;둘째줄', { font, width: 100 });
  const laidWithTrail = layoutText('첫째줄;둘째줄;', { font, width: 100 });
  assert.equal(laidWithTrail.pages.length, laidNoTrail.pages.length);
  assert.equal(laidWithTrail.pages[0].lines.length, 2);
});

// 3. slate-centering-off-by-one
test('J4: slate-centering-off-by-one: slateAbsolutePos centers touch on layer', () => {
  const touchX = 100;
  const touchY = 170;
  const layerW = 63;
  const layerH = 63;
  const pos = slateAbsolutePos({ touchX, touchY, layerW, layerH, limit: { x: 200, y: 200 } });
  // touchX: 100 - 60 - floor(63/2) = 40 - 31 = 9
  // touchY: 170 - 127 - floor(63/2) = 43 - 31 = 12
  assert.equal(pos.x, Math.floor(touchX - SLATE_BASE_X) - Math.floor(layerW / 2));
  assert.equal(pos.y, Math.floor(touchY - SLATE_BASE_Y) - Math.floor(layerH / 2));
});

// 4. touch-bounds-exclude-native-edge
test('J4: touch-bounds-exclude-native-edge: inclusive right/bottom edge in minigames', () => {
  // Approved ROP1-B131 (S14-02): ID0/ID1 picture gates reject the inclusive corner (180, 273). MiniGame_checkTouchRegion 0x52cbc..0x52cf4 accepts it.
  const wallHit = wallHitFromPoint(WALL_HIT_RIGHT, WALL_HIT_BOTTOM);
  assert.equal(wallHit, null);

  const steamHit = steamHitFromPoint(STEAM_BASE_X + STEAM_BASE_W, STEAM_BASE_Y + STEAM_BASE_H);
  assert.equal(steamHit, null);

  // Approved ROP1-B179 (S14-F01): the drawn tile grid's last column spans
  // 133..158 (the APK's inclusive baseX+100 edge reaches its shadow band).
  const puzzleRightEdge = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE - 1, PUZZLE_CELL_Y + 3 * PUZZLE_TILE - 1);
  assert.deepEqual(puzzleRightEdge, { kind: 'cell', cell: 8 });
  const puzzleRightOuter = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE, PUZZLE_CELL_Y + 3 * PUZZLE_TILE - 1);
  assert.equal(puzzleRightOuter, null);
  const puzzleBottomEdge = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE - 1, PUZZLE_CELL_Y + 3 * PUZZLE_TILE);
  assert.equal(puzzleBottomEdge, null);
  const puzzleOuterCorner = puzzleHitFromPoint(
    PUZZLE_CELL_X + 3 * PUZZLE_TILE, PUZZLE_CELL_Y + 3 * PUZZLE_TILE);
  assert.equal(puzzleOuterCorner, null);

  // Approved ROP1-B131 (S14-02): lock touch bounds use strict upper bounds (x < r.x + r.w, y < r.y + r.h), rejecting inclusive right/bottom edges.
  const arrows = lockArrowRects(0);
  const lockHit = lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0);
  assert.equal(lockHit, null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);
});

test('J4: lock touch bounds exclude native edge under Approved ROP1-B131', () => {
  const arrows = lockArrowRects(0);
  // Approved ROP1-B131 (S14-02): lock touch bounds use strict upper bounds
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y + arrows.up.h, 0), null);
  assert.equal(lockHitFromPoint(arrows.up.x + arrows.up.w, arrows.up.y, 0), null);
  assert.equal(lockHitFromPoint(arrows.down.x + arrows.down.w, arrows.down.y + arrows.down.h, 0), null);
});

test('J4: lock touch bounds include last interior pixels under Approved ROP1-B131', () => {
  const arrows = lockArrowRects(0);
  // Last interior pixel positives one pixel inside each boundary:
  // (111, 181) overlaps digit 0 column; checked before arrows -> { kind: 'digit', index: 0 }
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y + arrows.up.h - 1, 0),
    { kind: 'digit', index: 0 });
  // (111, 167) is the top-right interior pixel of up arrow -> { kind: 'up', index: 0, dir: 'up' }
  assert.deepEqual(lockHitFromPoint(arrows.up.x + arrows.up.w - 1, arrows.up.y, 0),
    { kind: 'up', index: 0, dir: 'up' });
  // (111, 217) is the bottom-right interior pixel of down arrow -> { kind: 'down', index: 0, dir: 'down' }
  assert.deepEqual(lockHitFromPoint(arrows.down.x + arrows.down.w - 1, arrows.down.y + arrows.down.h - 1, 0),
    { kind: 'down', index: 0, dir: 'down' });
});

// 5. minigame-outer-missing-deco-rules
test('J4: minigame-outer-missing-deco-rules: paintOuterBands draws deco ticks and rules when ui provided', () => {
  const calls = [];
  const fakeCtx = {
    fillStyle: '',
    fillRect(...args) { calls.push(['fillRect', ...args]); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
  };
  const fakeUi = [
    null, // 0
    null, // 1
    null, // 2
    { width: 3, height: 3 }, // 3: deco tick
    { width: 200, height: 2 }, // 4: rule
  ];
  paintOuterBands(fakeCtx, fakeUi);
  // 16 deco ticks at y28 (16) and y363 (16) = 32 deco draws
  // 2 rule bars at y41 and y349 = 2 rule draws
  const drawImages = calls.filter((c) => c[0] === 'drawImage');
  assert.equal(drawImages.length, 34);
});

// 6. rmfl-floor-badge-missing
test('J4: rmfl-floor-badge-missing: titleBannerPlan includes floor badge icon', () => {
  const planNoFloor = titleBannerPlan(10, 240, 296, null);
  assert.equal(planNoFloor.decor.icon, undefined);

  const planFloor2 = titleBannerPlan(10, 240, 296, 2);
  assert.deepEqual(planFloor2.decor.icon, {
    art: 'p/RMFL2',
    child: 0,
    x: 120,
    y: planFloor2.bandY + 2,
    anchor: 0x21,
  });
});

// 7. flashlight-radius-cycle
test('J4: flashlight-radius-cycle: flashlightRadiusFor produces 60->59->58->59 period 4 ping-pong', () => {
  assert.deepEqual(FLASHLIGHT_RADII, [60, 59, 58, 59]);
  assert.equal(flashlightRadiusFor(0), 60);
  assert.equal(flashlightRadiusFor(1), 59);
  assert.equal(flashlightRadiusFor(2), 58);
  assert.equal(flashlightRadiusFor(3), 59);
  assert.equal(flashlightRadiusFor(4), 60);
  assert.equal(flashlightRadiusFor(7), 59);
});

// 8. trti-bank-not-shipped
test('J4: trti-bank-not-shipped: TRTI_BANK has 9 Korean entries and is queryable', () => {
  assert.equal(TRTI_BANK.length, 9);
  assert.equal(TRTI_BANK[0], '게임문의');
  assert.equal(TRTI_BANK[1], '일렉트로닉아츠');
  assert.equal(TRTI_BANK[6], '버전:V.1.0.0');
  assert.equal(getTrtiText(0), '게임문의');
  assert.equal(getLinkedText(null, 'rti', 0), '게임문의');
  assert.equal(getLinkedCount(null, 'rti'), 9);
  assert.throws(() => getTrtiText(9), RangeError);
});

// 9. keyword-id-space-81-vs-80
test('J4: keyword-id-space-81-vs-80: 81 keyword state entries supported', () => {
  const states81 = new Array(81).fill(0);
  states81[80] = 2; // acquired keyword 80
  const fakeCatalogs = {
    format: 'roomofprey-catalogs-v1',
    schemaVersion: 1,
    rtgm: {},
    groups: {
      '6': {
        rows: new Array(81).fill(null).map((_, i) => ({ id: i, category: 0, subject: `Subj${i}`, dsc: `Dsc${i}` })),
      },
    },
  };
  const enabled = buildKeywordEnabledIds(states81, 0, fakeCatalogs);
  assert.ok(enabled.includes(80));

  const effect = openKeywordDetailEffect({ kind: 'keyword-menu' }, 80, 0, { keywordStates: states81 });
  assert.equal(effect.id, 80);

  const detail = createKeywordDetail({
    id: 80,
    keywordState: 2,
    catalogs: fakeCatalogs,
  });
  assert.equal(detail.id, 80);
});

// 10. cancel-band-pinned-in-every-leaf-but-options & quit-and-char-row-origin-baked
test('J4: cancel-band-pinned and row origin display-derived', () => {
  // Test on non-400 height (e.g. 480)
  const customW = 240;
  const customH = 480;
  assert.equal(quitRowOriginOf(customH).y, (480 >> 1) - 80); // 160 vs 120
  assert.equal(charRowOriginOf(customH).y, (480 >> 1) - 80);

  // Cancel touch zone
  assert.equal(isCancelTouch(customW - 10, customH - 10, customW, customH), true);
  assert.equal(isCancelTouch(customW - 10, 390, customW, customH), false);

  // Plans accept (w, h) and position cancel at (w, h)
  const fakeState = {
    kind: 'char-list',
    rows: [{ listIndex: 0, row: 0, state: 1, name: 'A', skill: 'B', sex: 0, selected: false, zone: { x: 68, y: 120, w: 92, h: 11 } }],
    selectedIndex: 0,
    page: 0,
    pageCount: 1,
  };
  const plan = characterListPlan(fakeState, customW, customH);
  const cancelOp = plan.ops.find((op) => op.op === 'image' && op.child === 9);
  assert.equal(cancelOp.x, customW);
  assert.equal(cancelOp.y, customH);

  // Approved ROP1-B215 (S05-T08): CharMenu_drawBg 0x2f754..0x2f760 takes
  // rowY from the display half-height minus 80 (_lcdG+0x50 = h>>1,
  // DM_Initialize 0x34c30), so the row target moves with the row text.
  // Pack 1 adds its -4 union delta at every height; packs 2-6 keep the
  // native row they had at the base for every height.
  for (const [packId, rowY, w, h] of [[1, 156, 103, 20], [2, 160, 92, 11]]) {
    const custom = characterListPlan(fakeState, customW, customH, { packId });
    const zone = custom.ops.find((op) => op.op === 'touch-zone' && op.row !== undefined);
    assert.deepEqual([zone.x, zone.y, zone.w, zone.h], [68, rowY, w, h], `pack ${packId} row at h480`);
    const text = custom.ops.find((op) => op.op === 'text');
    assert.equal(text.y, 160, `pack ${packId} row text at h480 stays display-derived`);
  }
  assert.equal(characterListTouch(fakeState, 100, 156, { packId: 1, lcdH: customH }).effect?.type,
    'open-character-detail', 'pack 1 h480 row target confirms at its display-derived y');
  assert.equal(characterListTouch(fakeState, 100, 155, { packId: 1, lcdH: customH }).effect, null,
    'pack 1 h480 one row above the target stays inert');
  assert.equal(characterListTouch(fakeState, 100, 160, { packId: 2, lcdH: customH }).effect?.type,
    'open-character-detail', 'pack 2 h480 target keeps the base (h>>1)-80 origin');
  assert.equal(characterListTouch(fakeState, 100, 159, { packId: 2, lcdH: customH }).effect, null,
    'pack 2 h480 one row above the base target stays inert');
  // 240x400 keeps the approved Pack-1 union and the native other-pack row.
  assert.equal(characterListPlan(fakeState, 240, 400, { packId: 1 })
    .ops.find((op) => op.op === 'touch-zone' && op.row !== undefined).y, 116);
  assert.equal(characterListPlan(fakeState, 240, 400, { packId: 2 })
    .ops.find((op) => op.op === 'touch-zone' && op.row !== undefined).y, 120);
});

// 11. help-geometry-baked-240x400
test('J4: help-geometry-baked-240x400: helpGeometryOf derives positions from lcd dimensions', () => {
  const geo240x400 = helpGeometryOf('nogame', 240, 400);
  assert.equal(geo240x400.title.x, 120);
  assert.equal(geo240x400.title.y, 149);

  const geoCustom = helpGeometryOf('nogame', 320, 480);
  assert.equal(geoCustom.title.x, 160);
  assert.equal(geoCustom.title.y, (480 >> 1) - 51);
});

// 12. options-marker-painted-before-the-value
test('J4: options-marker-painted-before-the-value: marker op pushed after value op', () => {
  const state = {
    kind: 'options-menu',
    phase: 'ingame',
    selectedRow: 0,
    values: [0, 0, 0, 0, 0],
  };
  const rtcmTexts = [
    '사운드', '배경음', '효과음', '속도', '진동', '텍스트',
    'ON', 'OFF', '기본', '단어', '미확인 엔딩',
    '1', '2', '3', '4', '5',
  ];
  const plan = optionsPlan(state, rtcmTexts);
  const lrIndex = plan.ops.findIndex((op) => op.op === 'lr-select');
  const markerIndex = plan.ops.findIndex((op) => op.op === 'image' && op.child === 3);
  assert.ok(lrIndex !== -1);
  assert.ok(markerIndex !== -1);
  // Marker must be painted AFTER lr-select
  assert.ok(markerIndex > lrIndex, 'marker op must be pushed after lr-select op');
});

// 13. credits-phase0-exit-costs-one-idle-frame
test('J4: credits-phase0-exit-costs-one-idle-frame: no idle drew:false frame on phase0 completion', () => {
  const fakeLinked = {
    format: 'roomofprey-linked-text-v1',
    schemaVersion: 1,
    banks: {
      credits: {
        entries: [
          { id: 0, text: 'A;B;C' },
          { id: 1, text: 'THE END' },
        ],
      },
    },
  };
  const c = createNativeCredits({
    linked: fakeLinked,
  });
  let idleSteps = 0;
  let totalSteps = 0;
  while (c.state.phase === 0 && totalSteps < 20000) {
    const r = c.step();
    totalSteps += 1;
    if (r.drew === false) idleSteps += 1;
  }
  assert.equal(idleSteps, 0, 'zero drew:false idle frames while advancing phase0 to phase1');
  assert.equal(c.state.phase, 1);
  assert.equal(c.state.y, 400);
});
