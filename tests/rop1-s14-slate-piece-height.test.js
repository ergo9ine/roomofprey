/**
 * Approved ROP1-B44 (S14-02): MiniGame_Initialize 0x55f98..0x55fd4 subtracts
 * Gbm_getWidth from the base height. The port's no-art finger path derives
 * piece height from baseH - y limit (i/_IMG_M_3 pieces 43x24, 51x49, 97x94).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { MiniGameSession } from '../src/minigames/session.js';
import { slateLimitsFromAssets } from '../src/minigames/index.js';
import { mountMiniGame } from '../src/minigames/view.js';
import { createMiniExitDom } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');

test('S14-02: asset limits use piece height, and a finger move without art does too', () => {
  assert.deepEqual(slateLimitsFromAssets([
    { w: 7, h: 7 }, { w: 7, h: 7 }, { w: 120, h: 146 },
    { w: 43, h: 24 }, { w: 43, h: 24 }, { w: 51, h: 49 },
    { w: 51, h: 49 }, { w: 97, h: 94 }, { w: 97, h: 94 },
  ]), [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);

  const env = createMiniExitDom(root);
  let mounted;
  try {
    const container = new env.support.El('div');
    const session = new MiniGameSession({ id: 3 });
    mounted = mountMiniGame(container, {
      session,
      nativeKeyRender: false,
      now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    mounted.controller.confirm();
    const frame = mounted.currentCanvas();
    frame.dispatchEvent({
      type: 'pointerdown', pointerId: 1, clientX: 120, clientY: 180, bubbles: true,
      preventDefault() {}, stopPropagation() {},
    });
    // touch (120,180), piece 43x24 from limits {77,122}:
    // x = (120-60) - 21 = 39, y = (180-127) - 12 = 41.
    assert.deepEqual(session.snapshot().positions[0], { x: 39, y: 41 });
  } finally {
    mounted?.destroy();
    env.restore();
  }
});
