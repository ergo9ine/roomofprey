// Consolidated unit suite (11 source files): tests/unit/rop1/rop1-render-fast.test.js
import '../../../src/packs/rop1/domain/patches/index.js';
import { describe as __suiteDescribe } from 'node:test';
import { PUZ_INITIAL } from '../../../src/packs/rop1/domain/minigames/constants.js';
import { buildLockDrawList, LOCK_CONFIRM, lockArrowRects, lockDigitRect, lockGlyphOrigin, lockHitFromPoint, lockIndicatorOrigins, lockShouldRepeat } from '../../../src/packs/rop1/domain/minigames/lock.js';
import { buildPuzzleDrawList, PUZZLE_CONFIRM, puzzleCellRect, puzzleHitFromPoint, puzzleTileOrigin } from '../../../src/packs/rop1/domain/minigames/puzzle.js';
import { buildSlateDrawList, SLATE_CANCEL_ZONE, slateAbsolutePos, slateBoxRect, slateHitFromPoint, slateLayerChild } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { buildSteamDrawList, createSteamVisual, STEAM_ALPHA, steamCellRect, steamHitFromPoint, steamSpriteOrigin, steamToolOrigin, steamVisualAdvanceAfterPaint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { gameOverPlan, paintGameOverPlan } from '../../../src/packs/rop1/presentation/render/native-game-over.js';
import { paintTimerReadout, TIMER_CLIP_X, TIMER_COLON_SRCX, TIMER_DIGIT_H, TIMER_DIGIT_W, TIMER_DOT_SRCX, TIMER_STRIP_DIMS, TIMER_Y, timerDigitDraws } from '../../../src/platform/classic/native-hud.js';
import { focusRadiusFor, titleBannerPlan } from '../../../src/platform/classic/scene-plan.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { overlayForSnapshot } from '../../../src/platform/classic/scene.js';
import { ASCII_EXTENT, centerLineOffset, DEFAULT_COLOR, DIALOGUE_MAX_LINES, DIALOGUE_WIDTH, drawLaidOutPage, getIconAdvance, getIconPrintableAdvance, ICON_LETTERS, ICON_PIXEL_OFFSET, ICON_PRINTABLE_ADVANCE, iconIndexForLetter, KOREAN_EXTENT, layoutText, LINE_HEIGHT, MODE1_MAX_LINES, MODE1_PAGE_DIVISOR, MODE1_PAGE_HEIGHT, MODE2_MAX_LINES, MODE2_WIDTH, paginateLines, TEXT_COLORS, tokenizeRawText } from '../../../src/platform/classic/text.js';
import { viewportGeometry, worldToScreen } from '../../../src/platform/classic/viewport.js';
import { directionParts, loadSprites, resolveFrame, safeDirectionParts } from '../../../src/resources/sprites.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { stageAndCommitTerminalPlan } from '../../../src/packs/rop1/presentation/ui/native-terminal-compositor.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test, { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/minigames-lock-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-lock-render", async () => {
/** ID4/5/6 lock draw-list oracle (native MiniGame_Render 0x54e70..0x54f70). */

describe('minigames lock render: native draw list', () => {
  it('base child0 at (60,127); glyphs digit+3 at (100/116/132,178)', () => {
    const dl = buildLockDrawList({ digits: [9, 3, 1], selectedDigit: 0 });
    assert.deepEqual([dl.base.asset, dl.base.child, dl.base.x, dl.base.y],
      ['i/_IMG_M_4', 0, 60, 127]);
    assert.deepEqual(dl.glyphs.map((g) => [g.asset, g.child, g.x, g.y]), [
      ['i/_IMG_M_4', 12, 100, 178],
      ['i/_IMG_M_4', 6, 116, 178],
      ['i/_IMG_M_4', 4, 132, 178],
    ]);
    assert.deepEqual(lockGlyphOrigin(2), { x: 132, y: 178 });
  });

  it('indicators child1/child2 follow the selection (up 167 / down 203)', () => {
    const dl = buildLockDrawList({ digits: [0, 0, 0], selectedDigit: 1 });
    assert.deepEqual([dl.up.asset, dl.up.child, dl.up.x, dl.up.y], ['i/_IMG_M_4', 1, 116, 167]);
    assert.deepEqual([dl.down.asset, dl.down.child, dl.down.x, dl.down.y], ['i/_IMG_M_4', 2, 116, 203]);
    assert.deepEqual(lockIndicatorOrigins(2), {
      up: { x: 132, y: 167 },
      down: { x: 132, y: 203 },
    });
  });

  it('native zones: digits 12x21, arrows 12x15, confirm 33x14 (touch map)', () => {
    // Approved ROP1-B47 (S14-07): lockDigitRect uses LOCK_X (100, 116, 132)
    assert.deepEqual(lockDigitRect(0), { x: 100, y: 178, w: 12, h: 21 });
    assert.deepEqual(lockDigitRect(2), { x: 132, y: 178, w: 12, h: 21 });
    // Approved ROP1-B101 (S14-01, round 9): lockArrowRects aligns with LOCK_X and painted down y=203
    assert.deepEqual(lockArrowRects(0), {
      up: { x: 100, y: 167, w: 12, h: 15 },
      down: { x: 100, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual(lockArrowRects(1), {
      up: { x: 116, y: 167, w: 12, h: 15 },
      down: { x: 116, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual(lockArrowRects(2), {
      up: { x: 132, y: 167, w: 12, h: 15 },
      down: { x: 132, y: 203, w: 12, h: 15 },
    });
    assert.deepEqual({ ...LOCK_CONFIRM }, { x: 106, y: 243, w: 33, h: 14 });
    assert.deepEqual(lockHitFromPoint(107, 174, 0), { kind: 'up', index: 0, dir: 'up' });
    assert.deepEqual(lockHitFromPoint(107, 210, 0), { kind: 'down', index: 0, dir: 'down' });
    assert.deepEqual(lockHitFromPoint(137, 188, 0), { kind: 'digit', index: 2 });
    assert.deepEqual(lockHitFromPoint(122, 250, 2), { kind: 'confirm' });
    assert.equal(lockHitFromPoint(60, 127, 0), null);
  });

  it('hold-repeat only after 1000ms, every 4th paint (0x52b38)', () => {
    assert.equal(lockShouldRepeat({ heldMs: 1000, paints: 4 }), false);
    assert.equal(lockShouldRepeat({ heldMs: 1001, paints: 4 }), true);
    assert.equal(lockShouldRepeat({ heldMs: 5000, paints: 5 }), false);
    assert.equal(lockShouldRepeat({ heldMs: 5000, paints: 8 }), true);
    assert.equal(lockShouldRepeat({ heldMs: 500, paints: 4 }), false);
  });

  it('digit columns win the inclusive overlap with the selected up arrow (ID4/5/6)', () => {
    // Shared native branch 0x530ec/0x530f0/0x530f4 -> 0x530f8:
    // column checks 0x53150/0x53470/0x53520 return before up at 0x53610.
    // The native rectangle helper 0x4db3c includes both upper edges.
    // Approved ROP1-B47 (S14-07): uses lockDigitRect(selected) aligned to LOCK_X.
    // Approved ROP1-B131 (S14-02): lock hit tests match drawn art with strict upper bounds.
    for (let selected = 0; selected < 3; selected += 1) {
      const r = lockDigitRect(selected);
      for (let x = r.x; x < r.x + r.w; x += 1) {
        for (let y = 178; y <= 182; y += 1) {
          assert.deepEqual(lockHitFromPoint(x, y, selected),
            { kind: 'digit', index: selected }, `selected=${selected}, point=${x},${y}`);
        }
      }
      const arrows = lockArrowRects(selected);
      assert.deepEqual(lockHitFromPoint(arrows.up.x, 177, selected),
        { kind: 'up', index: selected, dir: 'up' });
      assert.deepEqual(lockHitFromPoint(r.x + r.w - 1, 183, selected),
        { kind: 'digit', index: selected });
      assert.equal(lockHitFromPoint(r.x + r.w, 183, selected), null);
      assert.deepEqual(lockHitFromPoint(arrows.down.x, 204, selected),
        { kind: 'down', index: selected, dir: 'down' });
      assert.equal(lockHitFromPoint(Math.min(r.x, arrows.up.x) - 1, 180, selected), null);
      assert.equal(lockHitFromPoint(Math.max(r.x + r.w, arrows.up.x + arrows.up.w), 180, selected), null);
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-puzzle-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-puzzle-render", async () => {
/** ID2 puzzle draw-list oracle (native MiniGame_Render 0x55284..0x55358). */

describe('minigames puzzle render: native draw list', () => {
  it('base child0 at (60,127); tiles child v+1 at (60+PUZ_X[col],126+PUZ_X[row])', () => {
    const dl = buildPuzzleDrawList({ board: [...PUZ_INITIAL] });
    assert.deepEqual([dl.base.asset, dl.base.child, dl.base.x, dl.base.y],
      ['i/_IMG_M_2', 0, 60, 127]);
    // PUZ_INITIAL = [6,0,5,1,4,2,3,7,99]: cell->(tile child, x, y).
    const expect = [
      [0, 7, 81, 147], [1, 1, 107, 147], [2, 6, 133, 147],
      [3, 2, 81, 173], [4, 5, 107, 173], [5, 3, 133, 173],
      [6, 4, 81, 199], [7, 8, 107, 199],
    ];
    assert.equal(dl.tiles.length, 8); // empty cell draws nothing
    for (const [cell, child, x, y] of expect) {
      const t = dl.tiles.find((e) => e.cell === cell);
      assert.ok(t, `tile at cell ${cell}`);
      assert.deepEqual([t.asset, t.child, t.x, t.y], ['i/_IMG_M_2', child, x, y]);
    }
    assert.deepEqual(puzzleTileOrigin(8), { x: 133, y: 199 });
  });

  it('goal board draws children 1..8 in order; empty cell still skipped', () => {
    const dl = buildPuzzleDrawList({ board: [0, 1, 2, 3, 4, 5, 6, 7, 99] });
    assert.deepEqual(dl.tiles.map((t) => t.child), [1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('nine 26x26 cells aligned to drawn (81+26c,147+26r); confirm 33x14 at (104,239)', () => {
    // Approved ROP1-B102 (S14-02, round 9): touch grid origin aligns with drawn tile grid (81, 147)
    assert.deepEqual(puzzleCellRect(0), { x: 81, y: 147, w: 26, h: 26 });
    assert.deepEqual(puzzleCellRect(8), { x: 133, y: 199, w: 26, h: 26 });
    // Approved ROP1-B179 (S14-F01): the drawn 1px OK frame (i/_IMG_M_2 child 0
    // local 44..76 x 112..125) is screen (104,239,33,14); the APK tests (105,240).
    assert.deepEqual({ ...PUZZLE_CONFIRM }, { x: 104, y: 239, w: 33, h: 14 });
    assert.deepEqual(puzzleHitFromPoint(81, 147), { kind: 'cell', cell: 0 });
    assert.deepEqual(puzzleHitFromPoint(95, 161), { kind: 'cell', cell: 0 });
    assert.deepEqual(puzzleHitFromPoint(107, 210), { kind: 'cell', cell: 7 });
    assert.deepEqual(puzzleHitFromPoint(147, 213), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(121, 247), { kind: 'confirm' });
    assert.equal(puzzleHitFromPoint(60, 127), null); // picture corner outside cells
    assert.equal(puzzleHitFromPoint(10, 10), null);
  });

  it('boundary touch mapping: approved ROP1-B05 (y=226 produces out-of-bounds 9..12 including cell 12 at (160,226), returns null) and ROP1-B179 right edge', () => {
    // MiniGame_checkTouchPoint at 0x53244..0x53268 accepts outer right/bottom up to (160, 226).
    // With ROP1-B102 grid origin (81, 147), row 2 spans y=199..224; y=225..226 yields row 3 (cell >= 9 -> null per ROP1-B05).
    assert.equal(puzzleHitFromPoint(81, 226), null);
    assert.equal(puzzleHitFromPoint(82, 226), null); // native cell 9 -> null
    assert.equal(puzzleHitFromPoint(108, 226), null); // native cell 10 -> null
    assert.equal(puzzleHitFromPoint(134, 226), null); // native cell 11 -> null
    assert.equal(puzzleHitFromPoint(160, 226), null); // native cell 12 (bottom-right corner) -> null
    assert.equal(puzzleHitFromPoint(160, 225), null); // row 3 below 26px row-2 tile (199..224) -> null

    // Approved ROP1-B179 (S14-F01): the drawn grid's last column spans 133..158,
    // so the APK's outer right columns x=159..160 (the 2px band right of the
    // drawn tiles) are outside
    // the cell zone in the port; the last drawn pixel x=158 still selects cell 8.
    assert.deepEqual(puzzleHitFromPoint(158, 199), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(158, 200), { kind: 'cell', cell: 8 });
    assert.deepEqual(puzzleHitFromPoint(158, 224), { kind: 'cell', cell: 8 });
    assert.equal(puzzleHitFromPoint(159, 199), null);
    assert.equal(puzzleHitFromPoint(160, 199), null);
    assert.equal(puzzleHitFromPoint(160, 200), null);
    assert.equal(puzzleHitFromPoint(160, 224), null);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-slate-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-slate-render", async () => {
/** ID3 slate draw-list oracle (native MiniGame_Render 0x55574..0x55724). */

const POS = [{ x: 77, y: 103 }, { x: 69, y: 95 }, { x: 23, y: 49 }];

describe('minigames slate render: native draw list', () => {
  it('base image2 at (60,127); unselected 3+2i then selected 4+2sel LAST', () => {
    const dl = buildSlateDrawList({ positions: POS, selectedLayer: 0 });
    assert.deepEqual([dl.base.asset, dl.base.child, dl.base.x, dl.base.y],
      ['i/_IMG_M_3', 2, 60, 127]);
    assert.deepEqual(dl.layers.map((l) => [l.layer, l.asset, l.child, l.x, l.y]), [
      [1, 'i/_IMG_M_3', 5, 129, 222],
      [2, 'i/_IMG_M_3', 7, 83, 176],
      [0, 'i/_IMG_M_3', 4, 137, 230],
    ]);
    assert.equal(dl.layers[dl.layers.length - 1].selected, true);
    assert.equal(slateLayerChild(1, 1), 6);
    assert.equal(slateLayerChild(1, 0), 5);
  });

  it('selector boxes image0 at (62+9i,262), image1 at the selected slot; cancel c/RPT1[9] at (220,380)', () => {
    const dl = buildSlateDrawList({ positions: POS, selectedLayer: 2 });
    assert.deepEqual(dl.boxes.map((b) => [b.asset, b.child, b.x, b.y]), [
      ['i/_IMG_M_3', 0, 62, 262],
      ['i/_IMG_M_3', 0, 71, 262],
      ['i/_IMG_M_3', 1, 80, 262],
    ]);
    assert.deepEqual([dl.cancel.asset, dl.cancel.child, dl.cancel.x, dl.cancel.y],
      ['c/RPT1', 9, 220, 380]);
    assert.deepEqual(slateBoxRect(1), { x: 71, y: 262, w: 7, h: 7 });
    assert.deepEqual({ ...SLATE_CANCEL_ZONE }, { x: 188, y: 368, w: 50, h: 30 });
  });

  it('touch: boxes select, cancel exits, picture moves; center clamped (0x5364c..0x53758)', () => {
    assert.deepEqual(slateHitFromPoint(65, 265), { kind: 'select', layer: 0 });
    assert.deepEqual(slateHitFromPoint(74, 265), { kind: 'select', layer: 1 });
    assert.deepEqual(slateHitFromPoint(200, 380), { kind: 'cancel' });
    assert.deepEqual(slateHitFromPoint(120, 200), { kind: 'move' });
    assert.equal(slateHitFromPoint(10, 10), null);
    // Pin moved 2026-09-20: move-back-means native MiniGame_checkTouchPoint 0x5366c-0x536c4 (asr sl,sl,#0x11 subtracts floor(size/2)).
    assert.deepEqual(
      slateAbsolutePos({ touchX: 120, touchY: 200, layerW: 43, layerH: 24, limit: { x: 77, y: 103 } }),
      { x: 39, y: 61 },
    );
    assert.deepEqual(
      slateAbsolutePos({ touchX: 0, touchY: 0, layerW: 43, layerH: 24, limit: { x: 77, y: 103 } }),
      { x: 0, y: 0 },
    );
    assert.deepEqual(
      slateAbsolutePos({ touchX: 239, touchY: 399, layerW: 43, layerH: 24, limit: { x: 77, y: 103 } }),
      { x: 77, y: 103 },
    );
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/minigames-steam-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("minigames-steam-render", async () => {
/** ID1 steam draw-list oracle (native MiniGame_Render 0x5535c..0x55570). */

const ROOT = join(dirname(fileURLToPath(__TESTS_URL)), '..');
const sprites = loadSprites(JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8')));
const entries = [0, 1, 2, 3, 4, 5].map((i) => sprites.get(`s/_SPR_M_1_0${i}`));
const toolEntry = sprites.get('s/_SPR_M_1_06');

const draw = (heat, selected, holding, visual) => buildSteamDrawList({
  heat, selected, holding, visual, steamEntries: entries, toolEntry,
});

describe('minigames steam render: native draw list', () => {
  it('mirror child1 at (60,127); cold regions draw nothing; tool idle seq0', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 0, false, createSteamVisual());
    assert.deepEqual(
      [dl.mirror.asset, dl.mirror.child, dl.mirror.x, dl.mirror.y],
      ['i/_IMG_M_1_06', 1, 60, 127],
    );
    for (const s of dl.steams) {
      assert.equal(s.seq, null);
      assert.deepEqual(s.parts, []);
    }
    assert.deepEqual([dl.tool.asset, dl.tool.seq, dl.tool.frame, dl.tool.x, dl.tool.y],
      ['s/_SPR_M_1_06', 0, 0, 88, 162]);
    assert.ok(dl.tool.parts.length > 0);
  });

  it('stages map heat to (seq, alpha, origin): 500->(0,40), 1000->(1,110), 1500->(2,180)', () => {
    const dl = draw([500, 1000, 2000, 0, 4000, 499], 5, false, createSteamVisual());
    const byRegion = Object.fromEntries(dl.steams.map((s) => [s.region, s]));
    assert.deepEqual([byRegion[0].seq, byRegion[0].alpha], [0, 40]);
    assert.deepEqual([byRegion[1].seq, byRegion[1].alpha], [1, 110]);
    assert.deepEqual([byRegion[2].seq, byRegion[2].alpha], [2, 180]);
    assert.equal(byRegion[3].seq, null); // 0 heat: no sprite (0x553e4 stage<0 skip)
    assert.deepEqual([byRegion[4].seq, byRegion[4].alpha], [2, 180]); // capped heat still stage 2
    assert.equal(byRegion[5].seq, null); // 499 < 500 gate
    assert.deepEqual([byRegion[0].x, byRegion[0].y], [61 + 28, 111 + 35]);
    assert.deepEqual([byRegion[5].asset, byRegion[4].x, byRegion[4].y],
      ['s/_SPR_M_1_05', 61 + 28, 111 + 126]);
    assert.deepEqual(steamSpriteOrigin(5), { x: 153, y: 237 });
    assert.deepEqual([...STEAM_ALPHA], [40, 110, 180]);
  });

  it('held tool uses seq1 at the selection cursor; frame advances every 4th render', () => {
    const dl = draw([0, 0, 0, 0, 0, 0], 3, true, createSteamVisual());
    assert.equal(dl.tool.seq, 1);
    assert.deepEqual([dl.tool.x, dl.tool.y], [60 + 92, 127 + 80]);
    assert.deepEqual(steamToolOrigin(0), { x: 88, y: 162 });
    // Out-of-range stored frame normalizes to 0 for the lookup.
    const normed = draw([0, 0, 0, 0, 0, 0], 0, true, { toolFrame: 7, renderCount: 0 });
    assert.equal(normed.tool.frame, 0);
    // Advance: only every 4th paint bumps the stored frame.
    let v = createSteamVisual();
    v = steamVisualAdvanceAfterPaint(v, 0);
    assert.deepEqual([v.toolFrame, v.renderCount], [0, 1]);
    v = steamVisualAdvanceAfterPaint(v, 0);
    v = steamVisualAdvanceAfterPaint(v, 0);
    assert.equal(v.renderCount, 3);
    v = steamVisualAdvanceAfterPaint(v, 2);
    assert.deepEqual([v.toolFrame, v.renderCount], [3, 4]);
  });

  it('six 60x48 cells map (y-127)/48*2+(x-60)/60 (touch 0x53354..0x533e8)', () => {
    assert.deepEqual(steamCellRect(0), { x: 60, y: 127, w: 60, h: 48 });
    assert.deepEqual(steamCellRect(5), { x: 120, y: 223, w: 60, h: 48 });
    assert.equal(steamHitFromPoint(90, 151), 0);
    assert.equal(steamHitFromPoint(150, 151), 1);
    assert.equal(steamHitFromPoint(90, 199), 2);
    assert.equal(steamHitFromPoint(59, 151), null);
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4 includes x=180; the port's 120x146 picture is x<180.
    assert.equal(steamHitFromPoint(179, 151), 1);
    assert.equal(steamHitFromPoint(180, 151), null);
    assert.equal(steamHitFromPoint(90, 126), null);
    assert.equal(steamHitFromPoint(90, 274), null);
    assert.equal(steamHitFromPoint(90, 273), null);
    assert.equal(steamHitFromPoint(90, 272), 4);
    assert.equal(steamHitFromPoint(150, 271), 5);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-hud-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-hud-timer", async () => {
/** Native gas-timer readout: GameFrame_drawTimer 0x3d240 over i/_IMG_TN.
 *
 * The original splits the remaining ms into minutes/seconds/hundredths
 * (divisors 60000/1000/10 at 0x3d2ac..0x3d384) and issues eight
 * DM_DrawImageClip calls (0x3d3f8..0x3d608) at y=6, x=178..231, clip w=9
 * h=11, srcX=digit*9 (colon srcX 99 at 0x3d46c, dot srcX 90 at 0x3d550),
 * anchor 9. GameFrame_TimerOn 0x3d144 loads the 107x11 strip. All
 * expectations below are real clip geometry, never source strings.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));

const fakeCtx = () => {
  const calls = [];
  return {
    calls,
    drawImage: (...args) => { calls.push(args); },
  };
};
const fakeStrip = (w = TIMER_STRIP_DIMS.w, h = TIMER_STRIP_DIMS.h) => ({ width: w, height: h });

test('i/_IMG_TN is the single proven 107x11 countdown strip', () => {
  const record = manifest.records.find((r) => r.name === 'i/_IMG_TN');
  assert.ok(record, 'i/_IMG_TN record present');
  assert.equal(record.imageIds.length, 1);
  const image = manifest.images.find((i) => i.id === record.imageIds[0]);
  assert.deepEqual([image.width, image.height], [TIMER_STRIP_DIMS.w, TIMER_STRIP_DIMS.h]);
  assert.deepEqual(TIMER_CLIP_X, [178, 187, 196, 199, 208, 217, 222, 231]);
  assert.equal(TIMER_Y, 6);
  assert.equal(TIMER_COLON_SRCX, 99);
  assert.equal(TIMER_DOT_SRCX, 90);
});

test('5:03.27 splits into the eight native (x, srcX) clip pairs', () => {
  // 5*60000 + 3*1000 + 270 = 303270ms: minutes 05, seconds 03, hundredths 27.
  const draws = timerDigitDraws(5 * 60000 + 3 * 1000 + 270);
  assert.deepEqual(draws, [
    { x: 178, srcX: 0 }, // minute tens 0
    { x: 187, srcX: 45 }, // minute ones 5*9
    { x: 196, srcX: 99 }, // colon
    { x: 199, srcX: 0 }, // second tens 0
    { x: 208, srcX: 27 }, // second ones 3*9
    { x: 217, srcX: 90 }, // dot
    { x: 222, srcX: 18 }, // hundredth tens 2*9
    { x: 231, srcX: 63 }, // hundredth ones 7*9
  ]);
});

test('minutes wrap at the native 3600000 branch; zero clamps', () => {
  assert.deepEqual(
    timerDigitDraws(0).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
  // 59:59.99 just under one hour.
  assert.deepEqual(
    timerDigitDraws(59 * 60000 + 59 * 1000 + 990).map((d) => d.srcX),
    [45, 81, 99, 45, 81, 90, 81, 81],
  );
  // Exactly one hour wraps to 00:00.00 (native modulo branch).
  assert.deepEqual(
    timerDigitDraws(3600000).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
  assert.deepEqual(
    timerDigitDraws(-50).map((d) => d.srcX),
    [0, 0, 99, 0, 0, 90, 0, 0],
  );
});

test('paintTimerReadout issues eight 9x11 clips at y=6 in draw order', () => {
  const ctx = fakeCtx();
  paintTimerReadout(ctx, fakeStrip(), 5 * 60000 + 3 * 1000 + 270);
  assert.equal(ctx.calls.length, 8);
  const strip = fakeStrip();
  const expected = timerDigitDraws(303270);
  ctx.calls.forEach((args, index) => {
    assert.deepEqual(
      args,
      [strip, expected[index].srcX, 0, TIMER_DIGIT_W, TIMER_DIGIT_H, expected[index].x, TIMER_Y, TIMER_DIGIT_W, TIMER_DIGIT_H],
    );
  });
});

test('paintTimerReadout rejects a wrong strip or context loudly', () => {
  assert.throws(() => paintTimerReadout(null, fakeStrip(), 1000), /timer ctx/);
  assert.throws(() => paintTimerReadout(fakeCtx(), fakeStrip(107, 12), 1000), /i\/_IMG_TN/);
  assert.throws(() => paintTimerReadout(fakeCtx(), null, 1000), /i\/_IMG_TN/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-terminal-alpha.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-terminal-alpha", async () => {
// Deterministic tiny pixel doubles; the production facade and alpha blend run.
function setup(run) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const writes = [], draws = [], presented = [];
  const stage = { width:240, height:400 };
  const ctx = { canvas:stage, globalAlpha:1,
    fillRect() {},
    getImageData(x,y,w,h) {
      const data = new Uint8ClampedArray(w*h*4);
      for (let i=3;i<data.length;i+=4) data[i]=255;
      return {data,width:w,height:h};
    },
    putImageData(image,x,y) { writes.push({data:[...image.data],x,y}); },
    drawImage(source,...at) { draws.push({source,at,alpha:this.globalAlpha}); },
  };
  stage.getContext = () => ctx;
  const image = {width:1,height:1,getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray([255,255,255,255])})})};
  const renderer = {ctx:{globalAlpha:0.7,drawImage:(...args)=>presented.push(args)},font:null};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>stage}});
  try { run({image,renderer,ctx,writes,draws,presented}); }
  finally {
    if (previous) Object.defineProperty(globalThis,'document',previous);
    else delete globalThis.document;
  }
}

test('terminal facade honors native alpha on its private frame before one visible commit',()=>setup(({image,renderer,writes,draws,presented})=>{
  const status=stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(image,5,6,9,128/255,true),()=>true);
  assert.equal(status,'painted');
  assert.deepEqual(writes,[{data:[120,124,120,255],x:5,y:6}]);
  assert.equal(draws.length,0);
  assert.equal(presented.length,1);
  assert.equal(renderer.ctx.globalAlpha,0.7);
}));

test('real flower plan reaches the staged native blend, not Canvas source-over',()=>setup(({image,renderer,writes,draws,presented})=>{
  const controller=createNativeGameOver({kind:1,rec0MaxFrames:36});
  const first=controller.step('first-frame');
  const plan=gameOverPlan(first.display);
  const assets={rem0:Array.from({length:8},()=>image)};
  assert.equal(stageAndCommitTerminalPlan(renderer,assets,plan,paintGameOverPlan,()=>true),'painted');
  assert.equal(writes.length,1);
  assert.deepEqual(writes[0].data,[0,4,0,255]);
  assert.equal(draws.length,0);
  assert.equal(presented.length,1);
}));

for (const [alpha,nativeAlpha] of [[0.5,false],[1,true]]) {
  test(`ordinary or opaque terminal art retains its existing path: ${alpha}/${nativeAlpha}`,()=>setup(({image,renderer,writes,draws,presented})=>{
    assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
      facade=>facade.drawAnchored(image,5,6,9,alpha,nativeAlpha),()=>true),'painted');
    assert.equal(writes.length,0); assert.equal(draws.length,1);
    assert.equal(draws[0].alpha,alpha); assert.equal(presented.length,1);
  }));
}

test('native read failure and stale ownership never publish a partial private frame',()=>setup(({image,renderer,presented})=>{
  const broken={...image,getContext(){throw new Error('unavailable raster');}};
  assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(broken,5,6,9,0.5,true),()=>true),'failed');
  assert.equal(presented.length,0);
  let checks=0;
  assert.equal(stageAndCommitTerminalPlan(renderer,{},null,
    facade=>facade.drawAnchored(image,5,6,9,0.5,true),()=>++checks===1),'stale');
  assert.equal(presented.length,0);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/renderer-anchored-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("renderer-anchored-text", async () => {
/** Anchored text off-by-one: Renderer.drawRunText uses the native width.
 *
 * Native evidence: HF_GetWidth2 0x470f4 starts its nonempty width
 * accumulator at 1 (`mov r7,#1`); ItemData_DrawTextAnchor 0x4a638 lands
 * anchor2 at x-width and anchor1 at x-(width>>1); HF_DrawTextAnchorH2
 * anchor1 0x48954..0x4896c draws at x-(width>>1). The common-notice
 * painter already applies the +1 (native-common-notice.js); this suite
 * pins the generic drawRunText path on stub and real fonts.
 */

const stubFont = (widthOf) => ({
  measureLine: (text) => ({ width: widthOf(text) }),
  drawLine: (ctx, text, x, y, opts) => {
    ctx.drawn.push({ text, x, y, color: opts?.color });
  },
});
const stubRenderer = (widthOf) => {
  const drawn = [];
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ imageSmoothingEnabled: false }),
  };
  const renderer = new Renderer(canvas);
  renderer.setFont(stubFont(widthOf));
  renderer.ctx.drawn = drawn;
  const font = renderer.font;
  font.drawLine = (ctx, text, x, y, opts) => {
    drawn.push({ text, x, y, color: opts?.color });
  };
  return { renderer, drawn };
};

test('center/right pens use 1+width (HF_GetWidth2 0x470f4), empty stays', () => {
  const { renderer, drawn } = stubRenderer(() => 11);
  renderer.drawRunText('odd-width', 120, 200, '#fff', 'center');
  // Native (11+1)>>1 = 6 left of x; the old width>>1 = 5 was 1px right.
  assert.equal(drawn[0].x, 114);
  renderer.drawRunText('odd-width', 168, 200, '#fff', 'right');
  assert.equal(drawn[1].x, 168 - 12);
  renderer.drawRunText('odd-width', 11, 337, '#fff', 'left');
  assert.equal(drawn[2].x, 11);
});

test('even widths keep the legacy pen; empty text draws at x', () => {
  const { renderer, drawn } = stubRenderer(() => 10);
  renderer.drawRunText('even', 120, 200, '#fff', 'center');
  assert.equal(drawn[0].x, 120 - 5); // (10+1)>>1 = 5, same as 10>>1
  renderer.drawRunText('even', 168, 200, '#fff', 'right');
  assert.equal(drawn[1].x, 168 - 11);
  const empty = stubRenderer(() => 0);
  empty.renderer.drawRunText('', 120, 200, '#fff', 'center');
  assert.equal(empty.drawn[0].x, 120);
  empty.renderer.drawRunText('', 168, 200, '#fff', 'right');
  assert.equal(empty.drawn[1].x, 168);
});

test('real bitmap font: anchored pens follow 1+measured width', () => {
  const fontJson = JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8'));
  const font = createBitmapFont(fontJson);
  const canvas = { width: 0, height: 0, getContext: () => ({ imageSmoothingEnabled: false }) };
  const renderer = new Renderer(canvas);
  const pens = [];
  // The recovered font object is frozen: delegate through a wrapper that
  // records the anchored pen instead of painting glyphs.
  renderer.setFont({
    ...font,
    drawLine: (ctx, text, x, y, opts) => {
      pens.push({ text, x });
      void ctx;
      void y;
      void opts;
    },
  });
  const width = font.measureLine('검은 방').width;
  assert.ok(width > 0);
  renderer.drawRunText('검은 방', 120, 124, '#fff', 'center');
  assert.equal(pens[0].x, 120 - ((width + 1) >> 1));
  renderer.drawRunText('검은 방', 190, 124, '#fff', 'right');
  assert.equal(pens[1].x, 190 - (width + 1));
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/renderer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("renderer", async () => {
function stubContext(log) {
  return {
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { log.fills += 1; log.rects.push([x, y, image.width, image.height]); },
    save() { log.saves += 1; },
    restore() { log.restores += 1; },
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push(source && source.tag); log.drawXY.push([x, y]); },
    fillRect(x, y, w, h) { log.fills += 1; log.rects.push([x, y, w, h]); },
    fillText() {},
    strokeRect() { log.strokes += 1; },
  };
}

function stubFont(log) {
  return {
    measureLine(text) { return { width: text.length * 7, items: [] }; },
    drawLine(ctx, text, x, y) { log.texts.push({ text, x, y }); return { width: 0, drawn: text.length }; },
    drawGlyph(ctx, ch, x, y) { log.texts.push({ text: ch, x, y }); },
    drawFallbackBox() {},
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

class DeferredRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
    this.pending = new Map();
  }

  loadImage(url) {
    const slot = this.pending.get(url);
    if (!slot) throw new Error(`renderer test: unexpected load ${url}`);
    return slot.promise;
  }
}

const image = (tag, width = 10, height = 10) => ({ tag, width, height });
const ref = (url) => ({ url, format: 'png' });

const mapState = {
  screen: 'map',
  background: ref('bg'),
  mapW: 100,
  mapH: 100,
  sprites: [{ images: [ref('s0')], parts: [], x: 10, y: 10 }],
  markers: [],
};

const titleState = {
  screen: 'title',
  background: ref('tbg'),
  backgroundAnchor: { x: 120, y: 255, anchor: 0x12 },
  group: [ref('g0')],
  corner: ref('c0'),
  ops: [{ op: 'image', index: 0, x: 1, y: 2, anchor: 9, alpha: 1 }],
};

test('stale map render aborts before touching shared context', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = new DeferredRenderer(log);
  for (const url of ['bg', 's0', 'tbg', 'g0', 'c0']) renderer.pending.set(url, deferred());

  const mapTask = renderer.render(mapState);
  const titleTask = renderer.render(titleState);
  // Title assets resolve first even though the map started earlier.
  renderer.pending.get('tbg').resolve(image('tbg', 97, 113));
  renderer.pending.get('g0').resolve(image('g0'));
  renderer.pending.get('c0').resolve(image('c0', 59, 69));
  assert.equal(await titleTask, 'painted');
  // The late map must not paint over the title.
  renderer.pending.get('bg').resolve(image('bg'));
  renderer.pending.get('s0').resolve(image('s0'));
  assert.equal(await mapTask, null);

  assert.deepEqual(log.draws.filter((tag) => tag === 'bg'), []);
  assert.ok(log.draws.includes('tbg'));
  assert.equal(log.saves, log.restores);
});

test('fresh map render keeps save/restore balanced and returns geometry', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = new DeferredRenderer(log);
  for (const url of ['bg', 's0']) renderer.pending.set(url, deferred());
  const task = renderer.render(mapState);
  renderer.pending.get('bg').resolve(image('bg', 100, 100));
  renderer.pending.get('s0').resolve(image('s0'));
  const geometry = await task;
  assert.deepEqual([geometry.originX, geometry.originY], [70, 150]);
  // Map owner, background, one sprite, effect suffix and cursor have
  // independent balanced clips; the native badge can use LCD coordinates
  // between cursor and suffix without leaking the room clip.
  assert.equal(log.saves, 5);
  assert.equal(log.restores, log.saves);
  assert.ok(log.draws.includes('bg'));
});

const sceneBase = (over = {}) => ({
  screen: 'scene',
  map: {
    background: ref('mbg'), mapW: 100, mapH: 100,
    sprites: [], markers: [],
  },
  overlay: null,
  effectSprite: null,
  effectImage: null,
  face: null,
  frame: null,
  name: null,
  text: null,
  popup: null,
  icons: null,
  ...over,
});

function sceneRenderer(log) {
  const renderer = new DeferredRenderer(log);
  renderer.setFont(stubFont(log));
  return renderer;
}

test('a composed frame paints the blocking choice once and propagates overlay failure', () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const resolved = { state: {}, showMap: null, geometry: null };
  let calls = 0;
  const choice = target => {
    assert.equal(target, renderer);
    calls++;
    target.ctx.globalAlpha = 210 / 255;
    target.ctx.fillRect(32, 132, 176, 20);
    target.ctx.globalAlpha = 1;
  };
  assert.equal(renderer.paintComposedScene(resolved, { choice }).status, 'painted');
  assert.equal(calls, 1, 'a second alpha fill makes the native choice bars opaque');
  assert.equal(log.rects.filter(r => r.join(',') === '32,132,176,20').length, 1);
  const failure = new Error('choice art unavailable');
  assert.throws(() => renderer.paintComposedScene(resolved, { choice() { throw failure; } }), error => error === failure);
});

test('scene paints namebox before name with exact native rects', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.pending.set('mbg', deferred());
  const state = sceneBase({
    map: null,
    frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
    name: {
      text: '???', x: 6, y: 315, align: 'left', color: '#000',
      box: { x: 1, y: 313, w: 43, h: 15 },
      slants: [
        { x: 44, y: 314, w: 2, h: 14 },
        { x: 46, y: 315, w: 1, h: 13 },
        { x: 47, y: 316, w: 1, h: 12 },
        { x: 48, y: 318, w: 1, h: 10 },
      ],
    },
  });
  const task = renderer.render(state);
  const result = await task;
  assert.equal(result.status, 'painted');
  // Namebox rect + 4 slant strips + frame fill = fills; box drawn first.
  assert.ok(log.rects.some((r) => r.join(',') === '1,313,43,15'));
  assert.ok(log.rects.some((r) => r.join(',') === '44,314,2,14'));
  const boxIndex = log.rects.findIndex((r) => r.join(',') === '1,313,43,15');
  const frameIndex = log.rects.findIndex((r) => r.join(',') === '1,328,238,57');
  assert.ok(boxIndex > frameIndex); // frame, then namebox, then name text
  assert.ok(log.texts.some((t) => t.text === '???' && t.x === 6 && t.y === 315));
});

test('scene popup uses native font heading+subject; unknown id diagnoses', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const known = await renderer.render(sceneBase({
    map: null, popup: { keywordId: 79, heading: '키워드 입수', subject: '퀵세이브' },
  }));
  assert.equal(known.status, 'painted');
  assert.ok(log.texts.some((t) => t.text === '키워드 입수'));
  assert.ok(log.texts.some((t) => t.text === '퀵세이브'));
  assert.ok(log.strokes >= 1); // plain readable box (styling NOT pixel-identical)

  const log2 = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer2 = sceneRenderer(log2);
  const unknown = await renderer2.render(sceneBase({ map: null, popup: { keywordId: 99 } }));
  assert.equal(unknown.status, 'painted');
  assert.ok(log2.texts.some((t) => t.text.includes('99')), 'unknown id must diagnose, never blank');
});

test('scene skips map when skipMap set and keeps painted/stale contract', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  // No 'mbg' pending entry: a map paint would throw on unexpected load.
  const result = await renderer.render(sceneBase({ map: { background: ref('mbg'), mapW: 10, mapH: 10, sprites: [], markers: [] }, skipMap: true }));
  assert.equal(result.status, 'painted');
  assert.equal(result.geometry, null);
  assert.equal(log.saves, 0); // paintMap clip scope never entered

  // Stale scene render never touches the shared context.
  const logS = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const staleRenderer = sceneRenderer(logS);
  staleRenderer.pending.set('mbg', deferred());
  const first = staleRenderer.render(sceneBase());
  const second = staleRenderer.render(sceneBase({ map: null }));
  assert.equal((await second).status, 'painted');
  staleRenderer.pending.get('mbg').resolve(image('mbg', 10, 10));
  const staleResult = await first;
  assert.equal(staleResult.status, 'stale');
  assert.equal(staleResult.geometry, null);
  assert.ok(!logS.draws.includes('mbg'), 'stale scene must never paint');
});

test('scene icon callback uses drawX once (no second -3)', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const art = image('icon0', 23, 11);
  renderer.loadImage = async () => art;
  const page = {
    lines: [{
      width: 23, occupied: 23,
      items: [{ kind: 'icon', iconIndex: 0, letter: 'a', x: 10, drawX: 7, advance: 23, color: '#fff', rawIndex: 0 }],
    }],
  };
  const result = await renderer.render(sceneBase({ map: null, text: { page, x: 11, y: 337 }, icons: [{ url: 'i0', format: 'png' }] }));
  assert.equal(result.status, 'painted');
  // drawX (7) + originX (11) = 18; logical x (10) would give 21.
  assert.deepEqual(log.drawXY[log.drawXY.length - 1], [18, 337]);
});

test('deferred minimap overlay resolved after close paints nothing', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.setFont(stubFont(log));
  const plan = {
    available: true,
    note: { images: [ref('note')], parts: [], x: 0, y: 0 },
    drawList: [],
    currentRoomDraw: null,
    titles: [{ text: '5층', x: 120, y: 124, color: '#000', align: 'right' }],
  };
  renderer.pending.set('note', deferred());
  let valid = true;
  const task = renderer.renderMinimapOverlay(plan, { isValid: () => valid });
  valid = false; // close/forceClose before assets resolve
  renderer.invalidate(); // generation cancellation without a later repaint
  renderer.pending.get('note').resolve(image('note'));
  assert.equal(await task, 'stale');
  assert.equal(log.fills, 0); // ZERO canvas mutations
  assert.deepEqual(log.draws, []);
  assert.deepEqual(log.texts, []);
  // A later valid overlay still paints (stale work never clobbered it).
  const log2 = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer2 = sceneRenderer(log2);
  renderer2.setFont(stubFont(log2));
  const plan2 = {
    available: true,
    note: { images: [{ url: 'n2', format: 'png' }], parts: [], x: 0, y: 0 },
    drawList: [],
    currentRoomDraw: null,
    titles: [],
  };
  renderer2.loadImage = async () => image('n2');
  assert.equal(await renderer2.renderMinimapOverlay(plan2, { isValid: () => true }), 'painted');
  assert.ok(log2.fills >= 1);
});

test('minimap overlay with a dead opening never consumes a generation', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.setFont(stubFont(log));
  const before = renderer.generation;
  const plan = { available: true, note: null, drawList: [], currentRoomDraw: null, titles: [] };
  assert.equal(await renderer.renderMinimapOverlay(plan, { isValid: () => false }), 'stale');
  assert.equal(renderer.generation, before); // no bump, so a live overlay stays current
  assert.equal(log.fills, 0);
});

test('scene rejects non-finite draw positions', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  await assert.rejects(() => renderer.render(sceneBase({ map: null, name: { text: 'x', x: NaN, y: 315 } })), TypeError);
  await assert.rejects(() => renderer.render(sceneBase({ map: null, text: { page: { lines: [] }, x: 11, y: Infinity } })), TypeError);
});

function titleOrderHarness() {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const order = [];
  const fillRect = renderer.ctx.fillRect.bind(renderer.ctx);
  renderer.ctx.fillRect = (x, y, w, h) => {
    if (w === 240 && h === 31) order.push('title');
    return fillRect(x, y, w, h);
  };
  const resolved = { state: { title: { counter: 10, showW: 240, showBottom: 348 } }, showMap: null, geometry: null };
  return { renderer, order, resolved };
}

test('pack1 room commit paints the acquisition popup after choice but before the map title', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const out = renderer.paintComposedScene(resolved, {
    choice: () => { order.push('choice'); },
    acquire: (target) => { assert.equal(target, renderer); order.push('acquire'); },
  });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['choice', 'acquire', 'title']);
});

test('commitPreparedScene threads the acquisition closure ahead of the title', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const prepared = { status: 'ready', generation: renderer.generation, geometry: null, resolved };
  const out = renderer.commitPreparedScene(prepared, {
    acquire: (target) => { assert.equal(target, renderer); order.push('acquire'); },
  });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['acquire', 'title']);
});

test('room commit without an acquisition keeps the choice-then-title order', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const out = renderer.paintComposedScene(resolved, { choice: () => { order.push('choice'); } });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['choice', 'title']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/scene-overlay-effects.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("scene-overlay-effects", async () => {
/** Scene overlay + camera-state effects: overlay RGB, title banner, map
 *  effects, focus spotlight, shake origin.
 *
 * Native evidence followed per case: EventMgr_drawAlpha 0x35844 +
 * EventMgr_setColor 0x35594 (overlay), EvetMgr_drawMapTitle 0x35dd0
 * (title band/lines/text), drawMap 0x4f71c families flash 0x4ff20..0x4ff9c
 * / blind 0x4fd24..0x4fdfc / cover 0x4fe00..0x50258, DM_MaskShape 0x346d4
 * spotlight radii (drawMap 0x4fbac..0x4fd20), Map_SetEffShake 0x4f560 +
 * procCamera state 4 0x50ee4..0x50f58 (shake origin). All expectations are
 * real geometry/behavior, never source strings.
 */

const fakePaintCtx = () => {
  const fills = [];
  const ctx = {
    fills,
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { fills.push({ native: true, x, y, w: image.width, h: image.height, rgb: [...image.data.slice(0, 3)] }); },
    fillStyle: '#000',
    globalAlpha: 1,
    fillRect(x, y, w, h) {
      fills.push({ style: ctx.fillStyle, alpha: ctx.globalAlpha, x, y, w, h });
    },
  };
  return ctx;
};
const paintHost = () => {
  const ctx = fakePaintCtx();
  const host = Object.create(Renderer.prototype);
  host.ctx = ctx;
  return { host, ctx };
};

test('overlay is null at alpha<0 or >=255, else stored-RGB opacity', () => {
  assert.equal(overlayForSnapshot({ alpha: -1 }), null);
  assert.equal(overlayForSnapshot({ alpha: 255 }), null);
  assert.equal(overlayForSnapshot({ alpha: 300 }), null);
  assert.equal(overlayForSnapshot(null), null);
  assert.equal(overlayForSnapshot({}), null);
  assert.deepEqual(overlayForSnapshot({ alpha: 0, screenColor: { r: 0, g: 0, b: 0 } }), {
    color: 'rgb(0,0,0)', opacity: 1, storedAlpha: 0,
  });
  // Op-44 red fade color rides the fill (EventMgr_setColor 0x35594).
  assert.deepEqual(overlayForSnapshot({ alpha: 95, screenColor: { r: 160, g: 0, b: 0 } }), {
    color: 'rgb(160,0,0)', opacity: (255 - 95) / 255, storedAlpha: 95,
  });
  // Missing color falls back to black so the current snapshot keeps rendering.
  assert.equal(overlayForSnapshot({ alpha: 10 }).color, 'rgb(0,0,0)');
});

test('title band slides and fades per counter; decor only on 3..21', () => {
  // Entry frame 23: base y = 348-31, alpha 50, no decor.
  assert.deepEqual(titleBannerPlan(23, 240, 348), {
    counter: 23, bandY: 317, bandAlpha: 50, half: 120, decor: null,
  });
  // Frame 22 slides 4px up with alpha 130, still no decor.
  const slide = titleBannerPlan(22, 240, 348);
  assert.equal(slide.bandY, 313);
  assert.equal(slide.bandAlpha, 130);
  assert.equal(slide.decor, null);
  // Mid frame: held -8 offset, full decor in white.
  const mid = titleBannerPlan(10, 240, 348);
  assert.equal(mid.bandY, 309);
  assert.equal(mid.bandAlpha, 190);
  assert.deepEqual(mid.decor, {
    alpha: 255,
    gray: 'rgb(163,163,163)',
    fade: 'rgb(255,255,255)',
    line1: { x: 126, y0: 309, y1: 331 },
    line2: { x: 137, y0: 320, y1: 339 },
    text: { x: 146, y: 324 },
  });
  // Edge decor alphas 50 on 21/3, 150 on 20/4.
  assert.equal(titleBannerPlan(21, 240, 348).decor.alpha, 50);
  assert.equal(titleBannerPlan(3, 240, 348).decor.alpha, 50);
  assert.equal(titleBannerPlan(20, 240, 348).decor.alpha, 150);
  assert.equal(titleBannerPlan(4, 240, 348).decor.alpha, 150);
  // Exit frames slide out with no decor.
  assert.equal(titleBannerPlan(2, 240, 348).bandY, 317 - 12);
  assert.equal(titleBannerPlan(2, 240, 348).bandAlpha, 130);
  assert.equal(titleBannerPlan(1, 240, 348).bandY, 317 - 16);
  assert.equal(titleBannerPlan(1, 240, 348).bandAlpha, 50);
  // Counter 0 (final empty ack), null and out-of-range draw nothing.
  assert.equal(titleBannerPlan(0, 240, 348), null);
  assert.equal(titleBannerPlan(null, 240, 348), null);
  assert.equal(titleBannerPlan(24, 240, 348), null);
});

test('even-frame flash fills the map view by mode; odd frames skip', () => {
  const { host, ctx } = paintHost();
  host.paintMapEffect({ kind: 'flash', mode: 0, counter: 4, total: 10 });
  assert.equal(ctx.fills.length, 1);
  assert.deepEqual(ctx.fills[0], { style: '#000', alpha: 1, x: 0, y: 52, w: 240, h: 296 });
  const white = paintHost();
  white.host.paintMapEffect({ kind: 'flash', mode: 1, counter: 2, total: 10 });
  assert.equal(white.ctx.fills[0].style, '#fff');
  const red = paintHost();
  red.host.paintMapEffect({ kind: 'flash', mode: 2, counter: 0, total: 10 });
  assert.equal(red.ctx.fills[0].style, 'rgb(255,0,0)');
  const odd = paintHost();
  odd.host.paintMapEffect({ kind: 'flash', mode: 0, counter: 3, total: 10 });
  assert.equal(odd.ctx.fills.length, 0);
});

test('blind draws dph/20 stripes growing (20/type)*progress', () => {
  const { host, ctx } = paintHost();
  // type 2, progress 5 (total 20, counter 15): growth 50 -> clamped 20px.
  host.paintMapEffect({ kind: 'blind', type: 2, counter: 15, total: 20 });
  const stripes = Math.ceil(296 / 20);
  assert.equal(ctx.fills.length, stripes);
  for (const [i, fill] of ctx.fills.entries()) {
    assert.deepEqual([fill.x, fill.y, fill.w, fill.h], [0, 52 + i * 20, 240, Math.min(20, 296 - i * 20)]);
  }
  // Early progress: type 4, progress 1 -> 5px stripes.
  const early = paintHost();
  early.host.paintMapEffect({ kind: 'blind', type: 4, counter: 19, total: 20 });
  assert.ok(early.ctx.fills.length > 0);
  assert.equal(early.ctx.fills[0].h, 5);
  // Zero progress draws nothing.
  const none = paintHost();
  none.host.paintMapEffect({ kind: 'blind', type: 4, counter: 20, total: 20 });
  assert.equal(none.ctx.fills.length, 0);
});

// Approved ROP1-B156 (S04-V02): Map_SetEffCoverIn 0x4e8a8 divides span/type
// (296/10=29) and the APK's step*5 body stops at 145; the port spreads the
// same 10-frame timing proportionally (floor(296*5/10)=148) so the first
// cover-in frame covers the full span. loadResource 0x50918-0x50934 still
// fixes band thickness at showH/15 = 19px.
test('cover wipes directionally with a 200/140/80 soft edge', () => {
  // Top wipe in, half progress (total 10, counter 5): floor(296*5/10) = 148px body + 3 soft bands of 19px.
  const { host, ctx } = paintHost();
  host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 1, counter: 5, total: 10 });
  assert.equal(ctx.fills.length, 4);
  assert.deepEqual([ctx.fills[0].x, ctx.fills[0].y, ctx.fills[0].w, ctx.fills[0].h], [0, 52, 240, 148]);
  assert.deepEqual(ctx.fills.slice(1).map((f) => f.rgb), [[48, 52, 48], [104, 112, 104], [168, 172, 168]]);
  // Original drawMap keeps all three bands at counter 0; the following
  // process tick removes the effect. No early zero-length-body return.
  const inFull = paintHost();
  inFull.host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 3, counter: 0, total: 10 });
  assert.equal(inFull.ctx.fills.length, 3);
  assert.deepEqual(inFull.ctx.fills.map(f => [f.x, f.y, f.w, f.h]), [[0, 52, 19, 296], [19, 52, 19, 296], [38, 52, 19, 296]]);
  // Left wipe out at full cover covers the entire span (bands clamped at boundary).
  const outFull = paintHost();
  outFull.host.paintMapEffect({ kind: 'coverOut', type: 10, speed: 3, counter: 0, total: 10 });
  assert.equal(outFull.ctx.fills.length, 1);
  assert.deepEqual([outFull.ctx.fills[0].x, outFull.ctx.fills[0].y, outFull.ctx.fills[0].w, outFull.ctx.fills[0].h], [0, 52, 240, 296]);
  // Bottom wipe geometry runs along y (dir 2).
  const bottom = paintHost();
  bottom.host.paintMapEffect({ kind: 'coverIn', type: 10, speed: 2, counter: 5, total: 10 });
  assert.deepEqual([bottom.ctx.fills[0].x, bottom.ctx.fills[0].y, bottom.ctx.fills[0].w, bottom.ctx.fills[0].h], [0, 52 + 296 - 148, 240, 148]);
});

test('focus spotlight radii follow phase and counter', () => {
  assert.equal(focusRadiusFor({ phase: 'spot', counter: 0 }), 60);
  assert.equal(focusRadiusFor({ phase: 'cancel', counter: 5 }), 60);
  assert.equal(focusRadiusFor({ phase: 'cancel', counter: 1 }), 180);
  assert.equal(focusRadiusFor({ phase: 'hold', counter: 10 }), 260);
  assert.equal(focusRadiusFor({ phase: 'hold', counter: 0 }), 60);
  assert.equal(focusRadiusFor({ phase: 'move', counter: 0 }), null);
  assert.equal(focusRadiusFor(null), null);
});

test('shake {-3,2} shifts every worldToScreen draw origin by (-3,2)', () => {
  const still = viewportGeometry(275, 206, 17, 0);
  const shaken = viewportGeometry(275, 206, 17, 0);
  shaken.originX += -3;
  shaken.originY += 2;
  for (const [wx, wy] of [[0, 0], [80, 103], [274, 205]]) {
    const a = worldToScreen(wx, wy, still);
    const b = worldToScreen(wx, wy, shaken);
    assert.deepEqual([b.x - a.x, b.y - a.y], [-3, 2]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/sprites.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("sprites", async () => {
const entry = {
  name: 's/TEST',
  status: 'parsed-exact-eof',
  parsed: {
    variant: 'plain',
    sequenceCount: 2,
    sequences: [
      {
        index: 0, offset: 0, frameCount: 2,
        frames: [
          { index: 0, directions: [{ offset: 0, parts: [{ image: 1, x: -80, y: -110 }] }, { offset: 1, parts: [] }, { offset: 2, parts: [] }, { offset: 3, parts: [] }] },
          { index: 1, directions: [{ offset: 4, parts: [] }, { offset: 5, parts: [] }, { offset: 6, parts: [] }, { offset: 7, parts: [] }] },
        ],
      },
      { index: 1, offset: 8, frameCount: 0, frames: [] },
    ],
  },
};

test('sprite audit entries load and validate format', () => {
  const byName = loadSprites({ format: 'roomofprey-sprite-audit-v2', sprites: [entry] });
  assert.equal(byName.get('s/TEST').parsed.sequenceCount, 2);
  assert.throws(() => loadSprites({ format: 'v1', sprites: [] }), /format/);
  assert.throws(() => loadSprites({
    format: 'roomofprey-sprite-audit-v2',
    sprites: [{ ...entry, status: 'needs-further-analysis', parsed: null }],
  }), /exact parse/);
});

test('negative and out-of-range frames reset to zero', () => {
  assert.equal(resolveFrame(entry, 0, 1), 1);
  assert.equal(resolveFrame(entry, 0, 41), 0);
  assert.equal(resolveFrame(entry, 0, -1), 0);
  assert.equal(resolveFrame(entry, 1, 7), 0);
  assert.throws(() => resolveFrame(entry, 5, 0), RangeError);
});

test('directions are 1-based with exact part offsets', () => {
  assert.deepEqual(directionParts(entry, 0, 0, 1), [{ image: 1, x: -80, y: -110 }]);
  assert.throws(() => directionParts(entry, 0, 0, 0), RangeError);
  assert.throws(() => directionParts(entry, 0, 0, 5), RangeError);
});

test('empty sequences return null through the safe selector', () => {
  const empty = {
    name: 'os/EMPTY',
    status: 'parsed-exact-eof',
    parsed: { variant: 'collision', sequenceCount: 1, sequences: [{ index: 0, offset: 0, frameCount: 0, frames: [] }] },
  };
  assert.equal(safeDirectionParts(empty, 0, 0, 1), null);
  assert.equal(safeDirectionParts(empty, 9, 0, 1), null);
  assert.deepEqual(safeDirectionParts(entry, 0, 0, 1), [{ image: 1, x: -80, y: -110 }]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("text", async () => {
const fontJson = JSON.parse(readFileSync('public/assets/font.json', 'utf-8'));
const font = createBitmapFont(fontJson);

test('control palette is exact', () => {
  assert.deepEqual({ ...TEXT_COLORS }, {
    '&': '#ffffff', '|': '#e39c54', '{': '#ddc566',
    '}': '#d6b082', $: '#4b4b4b', '\\': '#0d00ce',
  });
  assert.equal(DEFAULT_COLOR, '#ffffff');
  assert.equal(LINE_HEIGHT, 15);
  assert.equal(DIALOGUE_WIDTH, 218);
  assert.equal(DIALOGUE_MAX_LINES, 3);
  assert.equal(ICON_LETTERS, 'abcdefghi');
});

test('# and ^ are ordinary glyphs, a..i are icons', () => {
  const toks = tokenizeRawText('#^aib');
  assert.equal(toks[0].type, 'glyph');
  assert.equal(toks[1].type, 'glyph');
  assert.deepEqual([toks[2].type, toks[2].index], ['icon', 0]);
  assert.deepEqual([toks[3].type, toks[3].index], ['icon', 8]);
  assert.deepEqual([toks[4].type, toks[4].index], ['icon', 1]);
  assert.equal(iconIndexForLetter('a'), 0);
  assert.equal(iconIndexForLetter('i'), 8);
  assert.equal(iconIndexForLetter('j'), -1);
  assert.equal(iconIndexForLetter('#'), -1);
  // raw source preserved with rawIndex
  assert.deepEqual(toks.map((t) => t.raw).join(''), '#^aib');
  assert.ok(Object.isFrozen(toks));
});

test('tokenizer keeps colors, newline, zero-width backslash', () => {
  const toks = tokenizeRawText('A&|{}\\;$B');
  const types = toks.map((t) => t.type);
  assert.deepEqual(types, ['glyph', 'color', 'color', 'color', 'color', 'color', 'newline', 'color', 'glyph']);
  assert.equal(toks[1].color, '#ffffff');
  assert.equal(toks[5].color, '#0d00ce');
  assert.equal(toks[7].color, '#4b4b4b');
});

test('explicit ; breaks lines with height 15 and keeps colors', () => {
  const laid = layoutText('A;B', { font, width: 218, maxLines: 3 });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[1].items[0].y, 15);
  assert.equal(laid.rawText, 'A;B');
});

test('wrap skips leading spaces and never drops overflow (paginate)', () => {
  // width 21: ASCII extent 6 — 3 glyphs occupy through 20, 4th wraps.
  const laid = layoutText('AAAA', { font, width: 21, maxLines: 3 });
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[0].items.length, 3);
  assert.equal(laid.pages[0].lines[1].items.length, 1);
  const spaced = layoutText('AAA AAA', { font, width: 21, maxLines: 3 });
  assert.equal(spaced.pages[0].lines[1].items[0].char, 'A');
  // 7 ASCII lines with max 3 per page -> 3 pages (3+3+1), nothing dropped.
  const long = layoutText('A;A;A;A;A;A;A', { font, width: 218, maxLines: 3 });
  assert.equal(long.pages.length, 3);
  assert.deepEqual(long.pages.map((p) => p.lines.length), [3, 3, 1]);
  const flat = long.pages.flatMap((p) => p.lines).length;
  assert.equal(flat, 7);
});

test('native wrap uses occupied extent, not advance', () => {
  assert.equal(ASCII_EXTENT, 6);
  assert.equal(KOREAN_EXTENT, 10);
  // 18 Korean (advance 198) + AAA (advance 21) = 219 advances but only
  // 218 occupied pixels, so native fits ONE line at width 218.
  const edge = `${'검'.repeat(18)}AAA`;
  const laid = layoutText(edge, { font, width: 218, maxLines: 3 });
  assert.equal(laid.pages[0].lines.length, 1);
  assert.equal(laid.pages[0].lines[0].width, 219);
  assert.equal(laid.pages[0].lines[0].occupied, 218);
  // One more ASCII pixel overflows: 19th Korean-equivalent would wrap.
  const over = layoutText(`${edge}A`, { font, width: 218, maxLines: 3 });
  assert.equal(over.pages[0].lines.length, 2);
});

test('corpus extent regressions: 6 plain strings gain one glyph per line', () => {
  const cases = [
    { map: 4, id: 65, first: '서랍장을 열어보았지만 아무것도 들어있지' },
    { map: 105, id: 5, first: '신경질적으로 주머니를 뒤적였지만 담배는' },
    { map: 51, id: 137, first: '[1은 왼쪽, 2는 중앙, 3은 오른쪽, 4는' },
  ];
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  for (const c of cases) {
    const mp = maps.maps.find((m) => m.id === c.map);
    const entry = mp.strings.entries.find((e) => e.id === c.id);
    const laid = layoutText(entry.text, { font, width: 218, maxLines: 3 });
    const first = laid.pages[0].lines[0].items.map((i) => i.char || i.letter).join('');
    assert.equal(first, c.first, `map${c.map} text${c.id}`);
    // source indices preserved in order (colors/newlines excluded).
    const rawOrder = tokenizeRawText(entry.text)
      .filter((t) => t.type === 'glyph' || t.type === 'icon')
      .map((t) => t.rawIndex);
    const laidOrder = laid.pages.flatMap((p) => p.lines)
      .flatMap((l) => l.items).map((i) => i.rawIndex);
    let k = 0;
    for (const r of rawOrder) {
      if (laidOrder[k] === r) k += 1;
      else assert.equal(entry.text[r], ' ', 'only wrapping spaces skipped');
    }
    assert.equal(k, laidOrder.length);
  }
});

test('standard dialogue width 218 fits 31 ASCII advances; Korean 11', () => {
  assert.equal(Math.floor(218 / 7), 31);
  assert.equal(Math.floor(218 / 11), 19);
  const line = 'A'.repeat(31);
  const fits = layoutText(line, { font, width: 218, maxLines: 3 });
  assert.equal(fits.pages[0].lines.length, 1);
  const over = layoutText(`${line}A`, { font, width: 218, maxLines: 3 });
  assert.equal(over.pages[0].lines.length, 2);
});

test('colors flow per glyph and backslash is zero-width', () => {
  const laid = layoutText('A|BC\\DE&F', { font, width: 218, maxLines: 3 });
  const items = laid.pages[0].lines[0].items;
  const colors = items.map((i) => i.color);
  assert.deepEqual(colors, ['#ffffff', '#e39c54', '#e39c54', '#0d00ce', '#0d00ce', '#ffffff']);
  const widths = items.map((i) => i.x);
  assert.deepEqual(widths, [0, 7, 14, 21, 28, 35]);
});

test('icon provider metrics override the provisional default', () => {
  assert.equal(getIconAdvance(0, null), 11);
  assert.equal(getIconAdvance(3, 9), 9);
  assert.equal(getIconAdvance(3, [11, 11, 11, 5, 11, 11, 11, 11, 11]), 5);
  assert.equal(getIconAdvance(2, () => 13), 13);
  assert.throws(() => getIconAdvance(9, null), RangeError);
  const withIcons = layoutText('Ab', { font, width: 218, maxLines: 3, iconAdvance: 20 });
  const icon = withIcons.pages[0].lines[0].items[1];
  assert.equal(icon.kind, 'icon');
  assert.equal(icon.advance, 20);
});

test('icon pixel position and next-glyph pen (@0x48480, offset -3)', () => {
  assert.equal(ICON_PIXEL_OFFSET, 3);
  assert.equal(ICON_PRINTABLE_ADVANCE, 7);
  assert.equal(getIconPrintableAdvance(0, null), 7);
  assert.equal(getIconPrintableAdvance(4, null), 7);
  // 'AbC' with draw width 20: A at 0, icon b logical 7 / pixel 4,
  // C logical 27 / pixel 24 (trails logical by 3 per icon).
  const laid = layoutText('AbC', { font, width: 218, maxLines: 3, iconAdvance: 20 });
  const [a, b, c] = laid.pages[0].lines[0].items;
  assert.equal(a.x, 0);
  assert.equal(a.drawX, 0);
  assert.equal(b.kind, 'icon');
  assert.equal(b.x, 7);
  assert.equal(b.drawX, 4);
  assert.equal(b.advance, 20);
  assert.equal(b.printableAdvance, 7);
  assert.equal(c.x, 27);
  assert.equal(c.drawX, 24);
  // draw helper uses pixel positions for icons and following glyphs.
  const seen = [];
  const fake = { fillStyle: '', fillRect() {} };
  drawLaidOutPage(fake, font, laid.pages[0], 100, 50, {
    drawIcon: (ctx, index, x, y) => { seen.push([index, x, y]); },
  });
  assert.deepEqual(seen, [[1, 104, 50]]);
});

test('pagination uses printable icon width 7, layout uses draw width', () => {
  // width 21, maxLines 1: printable 'A'+icon+'A' = 7+7+7 fits one
  // printable line, so ONE page; but draw width 20 overflows the
  // visual line and wraps to two visual lines on that same page.
  const laid = layoutText('AbA', {
    font, width: 21, maxLines: 1, iconAdvance: 20,
  });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.equal(laid.pages[0].lines[0].items.length, 2);
  // Same source with printable-width icons would stay one line.
  const printable = layoutText('AbA', {
    font, width: 21, maxLines: 1, iconAdvance: 7,
  });
  assert.equal(printable.pages[0].lines.length, 1);
});

test('native pixel repros: implicit printable wraps never force draw breaks', () => {
  // Actual c/RPT1 child widths; pagination still uses printable 7.
  const W = [23, 30, 28, 9, 10, 10, 8, 10, 10];
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  // Approved ROP1-B119 (S09-V01, round 10): map 51 op37 studio lines 200/201
  // draw a-i as ordinary t/RFTE Latin glyphs (advance 7, extent 6), so raw 31
  // wraps cleanly to x 0 on line 1 instead of expanding with c/RPT1 widths.
  // Approved ROP1-B319 (S20-05) adds the space in map 0 #36 '두번째' ->
  // '두 번째', so the glyph at raw 64 is '[' at x 18 (was '인' at x 25).
  const cases = [
    { map: 0, id: 36, raw: 64, page: 1, x: 18, y: 15 },
    { map: 0, id: 85, raw: 59, page: 1, x: 22, y: 15 },
    { map: 51, id: 200, raw: 31, page: 0, x: 0, y: 15 },
    { map: 51, id: 201, raw: 31, page: 0, x: 0, y: 15 },
  ];
  for (const c of cases) {
    const mp = maps.maps.find((m) => m.id === c.map);
    const entry = mp.strings.entries.find((e) => e.id === c.id);
    const laid = layoutText(entry.text, { font, width: 218, maxLines: 3, iconWidths: W, mapId: c.map, textId: c.id });
    let found = null;
    for (const p of laid.pages) {
      for (const l of p.lines) {
        for (const it of l.items) {
          if (it.rawIndex === c.raw) found = { page: p.pageIndex, x: it.drawX, y: it.y };
        }
      }
    }
    assert.deepEqual(found, { page: c.page, x: c.x, y: c.y }, `map${c.map} str${c.id} raw${c.raw}`);
  }
});

test('textbox modes: 15px everywhere, mode1 cap 22, mode2 centered 218x2', () => {
  assert.equal(LINE_HEIGHT, 15);
  assert.equal(MODE1_MAX_LINES, 22);
  assert.equal(MODE1_PAGE_HEIGHT, 385);
  assert.equal(MODE1_PAGE_DIVISOR, 17);
  assert.equal(Math.floor(MODE1_PAGE_HEIGHT / MODE1_PAGE_DIVISOR), 22);
  assert.equal(MODE2_WIDTH, 218);
  assert.equal(MODE2_MAX_LINES, 2);
  const mode2 = layoutText('A;A;A', {
    font, width: MODE2_WIDTH, maxLines: MODE2_MAX_LINES, align: 'center',
  });
  assert.equal(mode2.pages.length, 2);
  assert.equal(mode2.pages[0].lines[1].items[0].y, 15);
});

test('center align offsets lines; deterministic repeat', () => {
  assert.equal(centerLineOffset(7, 21), 7);
  // Pin moved 2026-09-20: move-back-means native HF_DrawTextAnchorH3 align-1 arm 0x47f10-0x47f2c (bl HF_GetWidth2 0x470d8, sub r7, r3, r0, asr #1) with no lower bound clamp.
  assert.equal(centerLineOffset(30, 21), -5);
  const left = layoutText('A', { font, width: 21, align: 'left' });
  const center = layoutText('A', { font, width: 21, align: 'center' });
  assert.equal(left.pages[0].lines[0].items[0].x, 0);
  assert.equal(center.pages[0].lines[0].items[0].x, 7);
  assert.deepEqual(layoutText('A|B', { font }), layoutText('A|B', { font }));
  assert.throws(() => layoutText(42, {}), TypeError);
  assert.throws(() => layoutText('A', { width: 0 }), RangeError);
  assert.throws(() => paginateLines([], 0), RangeError);
});

test('drawLaidOutPage honors custom color and icon callback', () => {
  const laid = layoutText('A|Bb', { font, width: 218, maxLines: 3, iconAdvance: 11 });
  const page = laid.pages[0];
  const pixels = [];
  const fake = { fillStyle: '', fillRect(x, y, w, h) { pixels.push([x, y, this.fillStyle]); } };
  const seenIcons = [];
  const res = drawLaidOutPage(fake, font, page, 10, 20, {
    drawIcon: (ctx, index, x, y, color) => { seenIcons.push([index, x, y, color]); },
  });
  assert.equal(res.drawn, 2);
  assert.equal(res.icons, 1);
  // per-glyph colors preserved: A white, B orange.
  assert.deepEqual(seenIcons[0][0], 1);
  assert.ok(pixels.length > 0);
  const over = drawLaidOutPage(fake, font, page, 0, 0, {
    colorOverride: '#123456', drawIcon: () => {},
  });
  assert.equal(over.drawn, 2);
  // missing icon callback draws a fallback box, never a letter
  const res2 = drawLaidOutPage(fake, font, page, 0, 0, {});
  assert.equal(res2.icons, 1);
});

test('real map string lays out without loss', () => {
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  const s11 = maps.maps[0].strings.entries.find((e) => e.id === 11).text;
  const laid = layoutText(s11, { font, width: 218, maxLines: 3 });
  const laidGlyphs = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'glyph');
  const laidIcons = laid.pages.flatMap((p) => p.lines).flatMap((l) => l.items).filter((i) => i.kind === 'icon');
  const tokens = tokenizeRawText(s11);
  const glyphTokens = tokens.filter((t) => t.type === 'glyph');
  const iconTokens = tokens.filter((t) => t.type === 'icon');
  // Only leading wrap spaces are skipped; every icon and every
  // non-skipped glyph survives in order.
  assert.equal(laidIcons.length, iconTokens.length);
  assert.ok(laidGlyphs.length <= glyphTokens.length);
  const laidChars = laidGlyphs.map((i) => i.char).join('');
  const tokenChars = glyphTokens.map((t) => t.char).join('');
  let li = 0;
  for (const ch of tokenChars) {
    if (laidChars[li] === ch) li += 1;
    else assert.equal(ch, ' ', 'only spaces may be skipped');
  }
  assert.equal(li, laidChars.length);
  assert.ok(laid.pages.length >= 2);
});

test('full corpus: 3960 dialogues, 1082 uniques, no character loss', () => {
  const maps = JSON.parse(readFileSync('public/assets/maps.json', 'utf-8'));
  const entries = maps.maps.flatMap((m) => m.strings.entries.map((e) => e.text));
  assert.equal(entries.length, 3960);
  const uniq = new Set();
  let total = 0;
  const unsupported = new Set();
  for (const t of entries) {
    for (const ch of t) {
      total += 1;
      uniq.add(ch);
      if (!font.hasChar(ch) && !';*&|{}$\\#^ '.includes(ch) && !(ch >= 'a' && ch <= 'i')) {
        unsupported.add(ch);
      }
    }
  }
  assert.equal(total, 98602);
  assert.equal(uniq.size, 1082);
  assert.deepEqual([...unsupported], []);
  for (const t of entries) {
    const laid = layoutText(t, { font, width: 218, maxLines: 3 });
    const laidSeq = laid.pages.flatMap((p) => p.lines)
      .flatMap((l) => l.items).map((i) => i.char || i.letter).join('');
    const tokSeq = tokenizeRawText(t)
      .filter((x) => x.type === 'glyph' || x.type === 'icon')
      .map((x) => x.char || x.letter).join('');
    let li = 0;
    for (const ch of tokSeq) {
      if (laidSeq[li] === ch) li += 1;
      else assert.equal(ch, ' ', `only spaces skipped in ${JSON.stringify(t)}`);
    }
    assert.equal(li, laidSeq.length, `no loss in ${JSON.stringify(t)}`);
  }
});

test('src has no Buffer usage', () => {
  const src = readFileSync('src/platform/classic/text.js', 'utf-8');
  assert.ok(!src.includes('Buffer.'), 'text.js must not use Buffer');
  assert.ok(!src.includes('node:buffer'), 'text.js must not use node:buffer');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
