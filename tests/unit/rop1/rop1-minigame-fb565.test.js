// Pure Draw-List IR planners for the seven Pack 1 minigames plus the
// injectable fb565 surface helper (no DOM, no sibling fb565 imports).
import assert from 'node:assert/strict';
import test, { describe, it } from 'node:test';
import {
  createMiniFb565Surface,
  planMiniBackgroundDrawList,
  planMiniBorderDrawList,
  planMiniLockDrawList,
  planMiniOuterBandsDrawList,
  planMiniPopupDrawList,
  planMiniPuzzleDrawList,
  planMiniSlateDrawList,
  planMiniSteamDrawList,
  planMiniWallDrawList,
} from '../../../src/packs/rop1/presentation/render/minigame-fb565.js';
import { buildWallDrawList, createWallVisual, WALL_BORDER_RECTS } from '../../../src/packs/rop1/domain/minigames/wall.js';
import { buildSteamDrawList, createSteamVisual } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { buildPuzzleDrawList } from '../../../src/packs/rop1/domain/minigames/puzzle.js';
import { buildSlateDrawList } from '../../../src/packs/rop1/domain/minigames/slate.js';
import { buildLockDrawList } from '../../../src/packs/rop1/domain/minigames/lock.js';

function img(id, width = 10, height = 10) {
  return { id, width, height };
}

function assertFrozenList(list, tag) {
  assert.equal(list.schema, 'rop1-draw-list/1');
  assert.equal(list.owner, 'rop1-minigame');
  assert.equal(list.tag, tag);
  assert.ok(Object.isFrozen(list), 'envelope frozen');
  assert.ok(Object.isFrozen(list.ops), 'ops array frozen');
  assert.ok(list.ops.every((op) => Object.isFrozen(op)), 'every op frozen');
}

function assertBlitDefaults(op) {
  assert.equal(op.op, 'blit');
  assert.equal(op.sx, 0);
  assert.equal(op.sy, 0);
  assert.equal(op.sw, null);
  assert.equal(op.sh, null);
  assert.equal(op.dw, null);
  assert.equal(op.dh, null);
  assert.equal(op.flipH, false);
  assert.equal(op.flipV, false);
  assert.equal(op.alpha, 255);
  assert.equal(op.nativeAlpha, false);
}

/** Fake sprite entry: makeParts(seq, frame, direction1) -> parts array. */
function fakeSpriteEntry(makeParts, seqCount, frameCounts) {
  const sequences = [];
  for (let seq = 0; seq < seqCount; seq += 1) {
    const frames = [];
    const count = frameCounts?.[seq] ?? 1;
    for (let frame = 0; frame < count; frame += 1) {
      const directions = [1, 2, 3, 4].map((dir) => ({ parts: makeParts(seq, frame, dir) }));
      frames.push({ directions });
    }
    sequences.push({ frameCount: frames.length, frames });
  }
  return { name: 'fake-sprite', parsed: { sequenceCount: seqCount, sequences } };
}

function makePolicy(enabledIds) {
  const fired = [];
  return {
    fired,
    isEnabled: (id) => enabledIds.includes(id),
    patchFired: (event) => fired.push(event),
  };
}

describe('planMiniOuterBandsDrawList', () => {
  it('paints black bands and gray lines with no HUD art', () => {
    const list = planMiniOuterBandsDrawList(null);
    assertFrozenList(list, 'mini-outer-bands');
    assert.deepEqual(list.ops.map((op) => ({ ...op })), [
      { op: 'fillRect', x: 0, y: 0, w: 240, h: 52, color: '#000' },
      { op: 'fillRect', x: 0, y: 348, w: 240, h: 52, color: '#000' },
      { op: 'fillRect', x: 0, y: 25, w: 240, h: 1, color: 'rgb(79,79,79)' },
      { op: 'fillRect', x: 0, y: 374, w: 240, h: 1, color: 'rgb(79,79,79)' },
    ]);
    const missing = planMiniOuterBandsDrawList();
    assert.equal(missing.ops.length, 4);
  });

  it('adds 16 deco ticks on both rows and the 2 rule bars when HUD art exists', () => {
    const deco = img('deco', 6, 9);
    const rule = img('rule', 240, 10);
    const hudUi = [];
    hudUi[3] = deco;
    hudUi[4] = rule;
    const list = planMiniOuterBandsDrawList(hudUi);
    assert.equal(list.ops.length, 4 + 32 + 2);
    const blits = list.ops.filter((op) => op.op === 'blit');
    assert.ok(blits.every((op) => Object.isFrozen(op)));
    assert.equal(blits[0].image, deco);
    assert.deepEqual([blits[0].x, blits[0].y], [4, 28]);
    assert.deepEqual([blits[1].x, blits[1].y], [4, 363]);
    assert.deepEqual([blits[2].x, blits[2].y], [19, 28]);
    assert.deepEqual([blits[31].x, blits[31].y], [229, 363]);
    assert.equal(blits[32].image, rule);
    assert.deepEqual([blits[32].x, blits[32].y], [0, 41]);
    assert.deepEqual([blits[33].x, blits[33].y], [0, 349]);
    assertBlitDefaults(blits[0]);
  });
});

describe('planMiniBorderDrawList', () => {
  it('fills every border rect with rgb(70,70,70)', () => {
    const list = planMiniBorderDrawList();
    assertFrozenList(list, 'mini-border');
    assert.equal(list.ops.length, WALL_BORDER_RECTS.length);
    list.ops.forEach((op, i) => {
      const rect = WALL_BORDER_RECTS[i];
      assert.deepEqual({ ...op }, {
        op: 'fillRect', x: rect.x, y: rect.y, w: rect.w, h: rect.h, color: 'rgb(70,70,70)',
      });
    });
  });
});

describe('planMiniBackgroundDrawList', () => {
  it('ID0: 12 bands, centered crop blit, alpha-150 dim, outer bands, border', () => {
    const origin = img('origin19', 206, 206);
    const list = planMiniBackgroundDrawList(0, origin, null);
    assertFrozenList(list, 'mini-background');
    // 12 bands + crop + dim + 2 outer bands + 2 lines + 4 border rects.
    assert.equal(list.ops.length, 12 + 1 + 1 + 4 + 4);
    assert.deepEqual({ ...list.ops[0] }, {
      op: 'fillRect', x: 0, y: 0, w: 240, h: 33, color: 'rgb(97,97,94)',
    });
    assert.deepEqual({ ...list.ops[11] }, {
      op: 'fillRect', x: 0, y: 363, w: 240, h: 37, color: 'rgb(27,27,46)',
    });
    const crop = list.ops[12];
    assert.equal(crop.image, origin);
    assert.deepEqual(
      { x: crop.x, y: crop.y, sx: crop.sx, sy: crop.sy, sw: crop.sw, sh: crop.sh, dw: crop.dw, dh: crop.dh },
      { x: 60, y: 127, sx: 43, sy: 30, sw: 120, sh: 146, dw: 120, dh: 146 },
    );
    const dim = list.ops[13];
    assert.deepEqual({ ...dim }, {
      op: 'fillAlphaRect', x: 60, y: 127, w: 120, h: 146, alpha: 150, color: [0, 0, 0],
    });
    assert.ok(Object.isFrozen(dim.color));
    assert.equal(list.ops.at(-1).color, 'rgb(70,70,70)');
    assert.equal(list.ops.at(-1).y, 273);
  });

  it('ID0 without an origin image skips only the crop blit', () => {
    const list = planMiniBackgroundDrawList(0);
    assert.equal(list.ops.filter((op) => op.op === 'blit').length, 0);
    assert.equal(list.ops.filter((op) => op.op === 'fillRect').length, 12 + 4 + 4);
    assert.ok(list.ops.some((op) => op.op === 'fillAlphaRect' && op.y === 127));
  });

  it('ID0 carries HUD deco/rule art through the outer bands', () => {
    const hudUi = [];
    hudUi[3] = img('deco');
    hudUi[4] = img('rule');
    const list = planMiniBackgroundDrawList(0, img('origin'), hudUi);
    assert.equal(list.ops.filter((op) => op.op === 'blit').length, 1 + 32 + 2);
  });

  it('IDs 1..6: black fill, centered raw origin, full alpha-150 dim, outer, border', () => {
    for (let id = 1; id <= 6; id += 1) {
      const origin = img(`origin-${id}`, 100, 200);
      const list = planMiniBackgroundDrawList(id, origin, null);
      assertFrozenList(list, 'mini-background');
      assert.equal(list.ops.length, 1 + 1 + 1 + 4 + 4);
      assert.deepEqual({ ...list.ops[0] }, {
        op: 'fillRect', x: 0, y: 0, w: 240, h: 400, color: '#000',
      });
      const blit = list.ops[1];
      assert.equal(blit.image, origin);
      // Centered: ((240-100)>>1, (400-200)>>1).
      assert.deepEqual([blit.x, blit.y], [70, 100]);
      assertBlitDefaults(blit);
      assert.deepEqual({ ...list.ops[2] }, {
        op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 150, color: [0, 0, 0],
      });
      assert.equal(list.ops.at(-1).color, 'rgb(70,70,70)');
    }
  });

  it('rejects ids outside 0..6 via miniBackgroundPlan', () => {
    assert.throws(() => planMiniBackgroundDrawList(7), RangeError);
    assert.throws(() => planMiniBackgroundDrawList(-1), RangeError);
  });
});

describe('planMiniWallDrawList', () => {
  it('emits base, walls in draw order (motion 4 skipped), debris, hammer', () => {
    const wallEntry = fakeSpriteEntry(
      (seq, frame, dir) => [{ image: seq, x: seq, y: dir }],
      7,
    );
    const hammerEntry = fakeSpriteEntry(
      (seq) => [{ image: seq, x: seq + 1, y: seq + 2 }],
      2,
      [1, 3],
    );
    const visual = { ...createWallVisual(), debrisActive: true, debrisFrame: 0, debrisCell: 0 };
    const drawList = buildWallDrawList({
      counters: [0, 5, 10, 15, 0, 0],
      selected: 0,
      visual,
      wallEntry,
      hammerEntry,
    });
    const wallImgs = Array.from({ length: 7 }, (_, i) => img(`wall-${i}`));
    const hammerImgs = [img('ham0'), img('ham1'), img('base')];
    const list = planMiniWallDrawList(drawList, { wallImgs, hammerImgs });
    assertFrozenList(list, 'mini-wall');
    // Base + walls seq [1,0,2,5,4] (seq3 motion4 draws nothing) + debris + hammer.
    assert.equal(list.ops.length, 1 + 5 + 1 + 1);
    assert.equal(list.ops[0].image, hammerImgs[2]);
    assert.deepEqual([list.ops[0].x, list.ops[0].y], [60, 127]);
    assertBlitDefaults(list.ops[0]);
    const wallOps = list.ops.slice(1, 6);
    assert.deepEqual(wallOps.map((op) => op.image), [1, 0, 2, 5, 4].map((seq) => wallImgs[seq]));
    // First drawn wall is seq1 (motion2) at origin (96,219) + part (1,2).
    assert.deepEqual([wallOps[0].x, wallOps[0].y], [97, 221]);
    assert.ok(wallOps.every((op) => Number.isInteger(op.x) && Number.isInteger(op.y)));
    const debris = list.ops[6];
    assert.equal(debris.image, wallImgs[6]);
    assert.deepEqual([debris.x, debris.y],
      [drawList.debris.x + drawList.debris.parts[0].x, drawList.debris.y + drawList.debris.parts[0].y]);
    const hammer = list.ops[7];
    assert.equal(hammer.image, hammerImgs[0]);
    assert.deepEqual([hammer.x, hammer.y],
      [drawList.hammer.x + drawList.hammer.parts[0].x, drawList.hammer.y + drawList.hammer.parts[0].y]);
  });

  it('returns an empty frozen list for a missing draw list', () => {
    const list = planMiniWallDrawList(null, { wallImgs: [], hammerImgs: [] });
    assertFrozenList(list, 'mini-wall');
    assert.equal(list.ops.length, 0);
  });
});

describe('planMiniSteamDrawList', () => {
  it('emits mirror, staged steam with native byte alpha, then the tool', () => {
    const steamEntries = [0, 1, 2, 3, 4, 5].map((region) => fakeSpriteEntry(
      (seq) => [{ image: 0, x: region, y: seq }],
      3,
    ));
    const toolEntry = fakeSpriteEntry((seq) => [{ image: 0, x: seq + 5, y: seq + 6 }], 2, [1, 5]);
    const drawList = buildSteamDrawList({
      heat: [0, 600, 1200, 2000, 0, 700],
      selected: 2,
      holding: false,
      visual: createSteamVisual({ renderCount: 0, toolFrame: 0 }),
      steamEntries,
      toolEntry,
    });
    const mirror = img('mirror');
    const steamImgs = [0, 1, 2, 3, 4, 5].map((region) => [img(`steam-${region}`)]);
    const toolImgs = [img('tool')];
    const list = planMiniSteamDrawList(drawList, { mirror, steamImgs, toolImgs });
    assertFrozenList(list, 'mini-steam');
    // Mirror + regions 1,2,3,5 (stages 0/1/2/0) + tool; regions 0,4 are dry.
    assert.equal(list.ops.length, 1 + 4 + 1);
    assert.equal(list.ops[0].image, mirror);
    assert.deepEqual([list.ops[0].x, list.ops[0].y], [60, 127]);
    assertBlitDefaults(list.ops[0]);
    const steams = list.ops.slice(1, 5);
    assert.deepEqual(steams.map((op) => op.alpha), [40, 110, 180, 40]);
    assert.ok(steams.every((op) => op.nativeAlpha === true));
    assert.deepEqual(steams.map((op) => op.image),
      [steamImgs[1][0], steamImgs[2][0], steamImgs[3][0], steamImgs[5][0]]);
    // Region 1 origin (61+92, 111+35) + part (1, stage0).
    assert.deepEqual([steams[0].x, steams[0].y], [154, 146]);
    const tool = list.ops[5];
    assert.equal(tool.image, toolImgs[0]);
    assertBlitDefaults(tool);
    assert.deepEqual([tool.x, tool.y], [drawList.tool.x + 5, drawList.tool.y + 6]);
  });
});

describe('planMiniPuzzleDrawList', () => {
  it('emits the base child then one blit per non-empty tile', () => {
    const drawList = buildPuzzleDrawList({ board: [0, 1, 2, 3, 4, 5, 6, 7, 99] });
    const imgs = Array.from({ length: 9 }, (_, i) => img(`child-${i}`));
    const list = planMiniPuzzleDrawList(drawList, { imgs });
    assertFrozenList(list, 'mini-puzzle');
    assert.equal(list.ops.length, 1 + 8);
    assert.equal(list.ops[0].image, imgs[0]);
    assert.deepEqual([list.ops[0].x, list.ops[0].y], [60, 127]);
    assert.equal(list.ops[1].image, imgs[1]);
    assert.deepEqual([list.ops[1].x, list.ops[1].y], [81, 147]);
    const last = list.ops.at(-1);
    assert.equal(last.image, imgs[8]);
    assert.deepEqual([last.x, last.y], [107, 199]);
    assertBlitDefaults(last);
  });
});

describe('planMiniSlateDrawList', () => {
  it('emits base, unselected layers, selected last, boxes, then cancel', () => {
    const drawList = buildSlateDrawList({
      positions: [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }],
      selectedLayer: 1,
    });
    const imgs = Array.from({ length: 9 }, (_, i) => img(`child-${i}`));
    const cancelImg = img('cancel');
    const list = planMiniSlateDrawList(drawList, { imgs, cancelImg });
    assertFrozenList(list, 'mini-slate');
    assert.equal(list.ops.length, 1 + 3 + 3 + 1);
    assert.equal(list.ops[0].image, imgs[2]);
    assert.deepEqual([list.ops[0].x, list.ops[0].y], [60, 127]);
    // Layers: unselected 0 (child3), unselected 2 (child7), selected 1 LAST (child6).
    assert.deepEqual(list.ops.slice(1, 4).map((op) => op.image), [imgs[3], imgs[7], imgs[6]]);
    assert.deepEqual([list.ops[3].x, list.ops[3].y], [63, 131]);
    // Boxes: off/on/off children 0/1/0 at (62+9i, 262).
    assert.deepEqual(list.ops.slice(4, 7).map((op) => op.image), [imgs[0], imgs[1], imgs[0]]);
    assert.deepEqual([list.ops[5].x, list.ops[5].y], [71, 262]);
    assert.equal(list.ops[7].image, cancelImg);
    assert.deepEqual([list.ops[7].x, list.ops[7].y], [220, 380]);
  });

  it('skips the cancel blit when no cancel art is supplied', () => {
    const drawList = buildSlateDrawList({
      positions: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }],
      selectedLayer: 0,
    });
    const imgs = Array.from({ length: 9 }, (_, i) => img(`child-${i}`));
    const list = planMiniSlateDrawList(drawList, { imgs, cancelImg: null });
    assert.equal(list.ops.length, 1 + 3 + 3);
  });
});

describe('planMiniLockDrawList', () => {
  it('emits base, digit glyphs, then up/down indicators at the selection', () => {
    const drawList = buildLockDrawList({ digits: [1, 2, 9], selectedDigit: 1 });
    const imgs = Array.from({ length: 13 }, (_, i) => img(`child-${i}`));
    const list = planMiniLockDrawList(drawList, { imgs });
    assertFrozenList(list, 'mini-lock');
    assert.equal(list.ops.length, 1 + 3 + 2);
    assert.equal(list.ops[0].image, imgs[0]);
    assert.deepEqual(list.ops.slice(1, 4).map((op) => op.image), [imgs[4], imgs[5], imgs[12]]);
    assert.deepEqual(list.ops.slice(1, 4).map((op) => [op.x, op.y]),
      [[100, 178], [116, 178], [132, 178]]);
    assert.equal(list.ops[4].image, imgs[1]);
    assert.deepEqual([list.ops[4].x, list.ops[4].y], [116, 167]);
    assert.equal(list.ops[5].image, imgs[2]);
    assert.deepEqual([list.ops[5].x, list.ops[5].y], [116, 203]);
    assertBlitDefaults(list.ops[5]);
  });
});

function glyphsOf(list) {
  return list.ops.filter((op) => op.op === 'glyphs');
}

function glyphText(list) {
  return glyphsOf(list).map((op) => op.items.map((item) => item.ch).join(''));
}

describe('planMiniPopupDrawList', () => {
  const arrow = img('arrow', 10, 10);

  it('returns null in the interaction phase (popup -1)', () => {
    assert.equal(planMiniPopupDrawList({ id: 0, popup: -1 }, { arrow }), null);
    assert.equal(planMiniPopupDrawList({ id: 3, popup: -1 }), null);
  });

  it('popup 0: alpha-140 fill, outline bars, gold+white lines, arrow', () => {
    const list = planMiniPopupDrawList({ id: 0, popup: 0 }, { arrow });
    assertFrozenList(list, 'mini-popup');
    assert.equal(list.ops.length, 1 + 4 + 2 + 1);
    assert.deepEqual({ ...list.ops[0] }, {
      op: 'fillAlphaRect', x: 70, y: 137, w: 100, h: 120, alpha: 140, color: [0, 0, 0],
    });
    assert.ok(Object.isFrozen(list.ops[0].color));
    assert.deepEqual(list.ops.slice(1, 5).map((op) => ({ ...op })), [
      { op: 'fillRect', x: 70, y: 137, w: 100, h: 1, color: 'rgb(100,100,100)' },
      { op: 'fillRect', x: 70, y: 256, w: 100, h: 1, color: 'rgb(100,100,100)' },
      { op: 'fillRect', x: 70, y: 138, w: 1, h: 118, color: 'rgb(100,100,100)' },
      { op: 'fillRect', x: 169, y: 138, w: 1, h: 118, color: 'rgb(100,100,100)' },
    ]);
    const lines = glyphsOf(list);
    assert.equal(lines.length, 2);
    assert.deepEqual([lines[0].x, lines[0].y, lines[0].color], [80, 149, 'rgb(232,173,74)']);
    assert.deepEqual([lines[1].x, lines[1].y, lines[1].color], [80, 197, 'rgb(255,255,255)']);
    assert.ok(Object.isFrozen(lines[0].items));
    assert.ok(lines[0].items.every((item) => Object.isFrozen(item)));
    // Items are relative to the line origin (executor adds op.x/op.y).
    assert.deepEqual({ ...lines[0].items[0] }, { ch: '약', x: 0, y: 0 });
    assert.equal(lines[0].items[1].x, 11);
    const blit = list.ops.at(-1);
    assert.equal(blit.image, arrow);
    assert.deepEqual([blit.x, blit.y], [158, 246]);
  });

  it('popup 2 and 3: result box with a single line', () => {
    const success = planMiniPopupDrawList({ id: 1, popup: 2 }, { arrow });
    assertFrozenList(success, 'mini-popup');
    assert.equal(success.ops.length, 1 + 4 + 1 + 1);
    assert.deepEqual({ ...success.ops[0] }, {
      op: 'fillAlphaRect', x: 70, y: 170, w: 100, h: 54, alpha: 140, color: [0, 0, 0],
    });
    assert.equal(glyphsOf(success).length, 1);
    assert.deepEqual([success.ops.at(-1).x, success.ops.at(-1).y], [158, 213]);

    const failure = planMiniPopupDrawList({ id: 4, popup: 3 }, { arrow });
    assert.equal(glyphsOf(failure).length, 1);
    assert.ok(glyphText(failure)[0].includes('입력'));
    assert.deepEqual([failure.ops.at(-1).x, failure.ops.at(-1).y], [158, 213]);
  });

  it('shifts the arrow up 1px only when frame % 6 === 1', () => {
    const arrowY = (frame) => planMiniPopupDrawList({ id: 0, popup: 2 }, { arrow, frame }).ops.at(-1).y;
    assert.equal(arrowY(0), 213);
    assert.equal(arrowY(1), 212);
    assert.equal(arrowY(6), 213);
    assert.equal(arrowY(7), 212);
    assert.equal(arrowY(13), 212);
  });

  it('propagates ROP1-B318 through popupTextFor (native vs corrected rows)', () => {
    const native = makePolicy([]);
    const nativeList = planMiniPopupDrawList({ id: 2, popup: 0 }, { arrow, policy: native });
    assert.ok(glyphText(nativeList).join('').includes('블럭'));
    assert.equal(native.fired.length, 0);

    const patched = makePolicy(['ROP1-B318']);
    const patchedList = planMiniPopupDrawList({ id: 2, popup: 0 }, { arrow, policy: patched });
    const joined = glyphText(patchedList).join('');
    assert.ok(joined.includes('블록'));
    assert.ok(!joined.includes('블럭'));
    assert.deepEqual(patched.fired.map((event) => event.id), ['ROP1-B318', 'ROP1-B318']);
    assert.deepEqual(patched.fired.map((event) => event.detail.textId), [8, 9]);
  });

  it('propagates ROP1-B319 through popupTextFor (native vs corrected rows)', () => {
    const native = makePolicy([]);
    const nativeList = planMiniPopupDrawList({ id: 4, popup: 0 }, { arrow, policy: native });
    assert.ok(glyphText(nativeList)[0].includes('세자리'));
    assert.equal(native.fired.length, 0);

    const patched = makePolicy(['ROP1-B319']);
    const patchedList = planMiniPopupDrawList({ id: 4, popup: 0 }, { arrow, policy: patched });
    assert.ok(glyphText(patchedList)[0].includes('세 자리'));
    assert.deepEqual(patched.fired.map((event) => event.id), ['ROP1-B319']);
    assert.equal(patched.fired[0].detail.textId, 16);
  });

  it('omits the arrow blit when no arrow art is supplied', () => {
    const list = planMiniPopupDrawList({ id: 0, popup: 2 });
    assert.equal(list.ops.filter((op) => op.op === 'blit').length, 0);
    assert.equal(list.ops.length, 1 + 4 + 1);
  });
});

describe('createMiniFb565Surface', () => {
  function makeHarness() {
    const fbInstances = [];
    class FakeFb {
      constructor(width, height) {
        this.width = width;
        this.height = height;
        this.disposeCalls = 0;
        fbInstances.push(this);
      }

      dispose() { this.disposeCalls += 1; }
    }
    const shimCalls = [];
    const createContextShim = (fb) => {
      shimCalls.push(fb);
      return { fb, kind: 'fake-ctx' };
    };
    const presenterCalls = [];
    const presenter = {
      presentCalls: [],
      disposeCalls: 0,
      presentFb(fb) { this.presentCalls.push(fb); return true; },
      dispose() { this.disposeCalls += 1; },
    };
    const createPresenter = (canvas, opts) => {
      presenterCalls.push({ canvas, opts });
      return presenter;
    };
    const canvas = { width: 240, height: 400, getContext: () => null };
    const deps = () => ({ enabled: true, Fb565: FakeFb, createContextShim, createPresenter });
    return { canvas, deps, fbInstances, shimCalls, presenterCalls, presenter };
  }

  it('returns null when disabled or called without a canvas', () => {
    const h = makeHarness();
    assert.equal(createMiniFb565Surface(h.canvas, { ...h.deps(), enabled: false }), null);
    assert.equal(createMiniFb565Surface(h.canvas), null);
    assert.equal(createMiniFb565Surface(null, h.deps()), null);
    assert.equal(h.fbInstances.length, 0);
  });

  it('throws a clear TypeError when Fb565 or createContextShim is missing', () => {
    const h = makeHarness();
    assert.throws(
      () => createMiniFb565Surface(h.canvas, { enabled: true, createContextShim: () => ({}) }),
      { name: 'TypeError', message: /Fb565/ },
    );
    assert.throws(
      () => createMiniFb565Surface(h.canvas, { enabled: true, Fb565: h.deps().Fb565 }),
      { name: 'TypeError', message: /createContextShim/ },
    );
  });

  it('builds fb/ctx/presenter from the injected factories and defaults dims', () => {
    const h = makeHarness();
    const policy = makePolicy([]);
    const doc = { tag: 'doc' };
    const surface = createMiniFb565Surface(h.canvas, { ...h.deps(), policy, doc });
    assert.equal(surface.kind, 'rop1-mini-fb565-surface');
    assert.equal(surface.fb.width, 240);
    assert.equal(surface.fb.height, 400);
    assert.deepEqual(surface.ctx, { fb: surface.fb, kind: 'fake-ctx' });
    assert.equal(surface.presenter, h.presenter);
    assert.equal(surface.raster, h.canvas);
    assert.equal(h.shimCalls[0], surface.fb);
    assert.equal(h.presenterCalls[0].canvas, h.canvas);
    assert.equal(h.presenterCalls[0].opts.policy, policy);
    assert.equal(h.presenterCalls[0].opts.doc, doc);

    const bare = createMiniFb565Surface({}, {
      enabled: true,
      Fb565: h.deps().Fb565,
      createContextShim: h.deps().createContextShim,
    });
    assert.deepEqual([bare.fb.width, bare.fb.height], [240, 400]);
    assert.equal(bare.presenter, null);
    assert.equal(bare.present(), false);
  });

  it('caches one surface per canvas until dispose()', () => {
    const h = makeHarness();
    const first = createMiniFb565Surface(h.canvas, h.deps());
    const second = createMiniFb565Surface(h.canvas, h.deps());
    assert.equal(second, first);
    assert.equal(h.fbInstances.length, 1);
    assert.equal(h.presenterCalls.length, 1);

    const otherCanvas = { width: 240, height: 400 };
    const other = createMiniFb565Surface(otherCanvas, h.deps());
    assert.notEqual(other, first);
    assert.equal(h.fbInstances.length, 2);
  });

  it('present() forwards the framebuffer to the presenter', () => {
    const h = makeHarness();
    const surface = createMiniFb565Surface(h.canvas, h.deps());
    assert.equal(surface.present(), true);
    assert.deepEqual(h.presenter.presentCalls, [surface.fb]);
    assert.equal(surface.present(), true);
    assert.equal(h.presenter.presentCalls.length, 2);
  });

  it('dispose() tears down once, blocks present, and evicts the cache', () => {
    const h = makeHarness();
    const surface = createMiniFb565Surface(h.canvas, h.deps());
    assert.equal(surface.present(), true);
    surface.dispose();
    assert.equal(h.presenter.disposeCalls, 1);
    assert.equal(surface.fb.disposeCalls, 1);
    assert.equal(surface.present(), false);
    assert.equal(h.presenter.presentCalls.length, 1);
    surface.dispose();
    assert.equal(h.presenter.disposeCalls, 1);
    assert.equal(surface.fb.disposeCalls, 1);

    const fresh = createMiniFb565Surface(h.canvas, h.deps());
    assert.notEqual(fresh, surface);
    assert.equal(h.fbInstances.length, 2);
    assert.equal(fresh.present(), true);
  });
});

test('planner envelopes are frozen for every family', () => {
  const lists = [
    planMiniOuterBandsDrawList(null),
    planMiniBorderDrawList(),
    planMiniBackgroundDrawList(2, null, null),
    planMiniWallDrawList(null, {}),
    planMiniSteamDrawList(null, {}),
    planMiniPuzzleDrawList(null, {}),
    planMiniSlateDrawList(null, {}),
    planMiniLockDrawList(null, {}),
    planMiniPopupDrawList({ id: 0, popup: 2 }, {}),
  ];
  for (const list of lists) {
    assert.equal(list.schema, 'rop1-draw-list/1');
    assert.equal(list.owner, 'rop1-minigame');
    assert.ok(Object.isFrozen(list));
    assert.ok(Object.isFrozen(list.ops));
  }
});
