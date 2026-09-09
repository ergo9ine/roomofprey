/** ID3 slate draw-list oracle (native MiniGame_Render 0x55574..0x55724). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSlateDrawList,
  slateAbsolutePos,
  slateBoxRect,
  slateHitFromPoint,
  slateLayerChild,
  SLATE_CANCEL_ZONE,
} from '../src/minigames/slate.js';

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
