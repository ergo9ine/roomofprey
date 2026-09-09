/** Minigame popup draw-list oracle (native MiniGame_DrawPopUp 0x5390c). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPopupDrawList,
  popupBoxRect,
  popupFirstTextId,
  popupSecondTextId,
  POPUP_FILL_ALPHA,
  POPUP_GOLD_RGB,
  POPUP_OUTLINE_RGB,
} from '../src/minigames/popup.js';
import { textBaseFor } from '../src/minigames/constants.js';

describe('minigames popup render: native draw list', () => {
  it('popup 0 box at (70,137) 100x120; gold line id base+0, white line base+1', () => {
    assert.deepEqual(popupBoxRect(0), { x: 70, y: 137, w: 100, h: 120 });
    const dl = buildPopupDrawList({ id: 0, popup: 0 });
    assert.deepEqual([dl.box.x, dl.box.y, dl.box.w, dl.box.h], [70, 137, 100, 120]);
    assert.equal(dl.lines.length, 2);
    assert.deepEqual([dl.lines[0].textId, dl.lines[0].color, dl.lines[0].x, dl.lines[0].y, dl.lines[0].w],
      [0, [232, 173, 74], 80, 149, 85]);
    assert.deepEqual([dl.lines[1].textId, dl.lines[1].color, dl.lines[1].x, dl.lines[1].y],
      [1, [255, 255, 255], 80, 197]);
    // Down arrow (EventMgr_drawDnArrow) at (x+88, y+h-11).
    assert.deepEqual([dl.arrow.asset, dl.arrow.child, dl.arrow.x, dl.arrow.y],
      ['p/RMGC', 4, 158, 246]);
    assert.equal(POPUP_FILL_ALPHA, 140 / 255);
    assert.deepEqual([...POPUP_OUTLINE_RGB], [100, 100, 100]);
    assert.deepEqual([...POPUP_GOLD_RGB], [232, 173, 74]);
  });

  it('popup 2/3 box at (70,170) 100x54 with a single gold line', () => {
    assert.deepEqual(popupBoxRect(3), { x: 70, y: 170, w: 100, h: 54 });
    const dl = buildPopupDrawList({ id: 4, popup: 2 });
    assert.deepEqual([dl.box.x, dl.box.y, dl.box.w, dl.box.h], [70, 170, 100, 54]);
    assert.equal(dl.lines.length, 1);
    assert.deepEqual([dl.lines[0].textId, dl.lines[0].x, dl.lines[0].y],
      [textBaseFor(4) + 2, 80, 182]);
    assert.deepEqual([dl.arrow.x, dl.arrow.y], [158, 213]);
  });

  it('interaction (-1) draws no popup; text ids follow base+popup (constants intact)', () => {
    assert.equal(buildPopupDrawList({ id: 1, popup: -1 }), null);
    assert.equal(popupBoxRect(-1), null);
    assert.equal(popupFirstTextId(1, 0), 4);
    assert.equal(popupFirstTextId(5, 3), 19);
    assert.equal(popupFirstTextId(6, 2), 18);
    assert.equal(popupSecondTextId(2), 9);
  });
});
