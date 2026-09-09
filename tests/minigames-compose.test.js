/** Pure slate composition + magenta-key goldens (synthetic buffers). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMagentaKey,
  isMagentaKey,
  compositeSlate,
} from '../src/minigames/index.js';

const solid = (w, h, r, g, b, a = 255) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = a;
  }
  return { w, h, data };
};

const px = (buf, w, x, y) => {
  const i = (y * w + x) * 4;
  return [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]];
};

describe('minigames compose: magenta key', () => {
  it('keys exact RGB565 magenta, keeps near-misses', () => {
    assert.equal(isMagentaKey(255, 0, 255), true);
    assert.equal(isMagentaKey(248, 0, 248), true); // same 565 quantum
    assert.equal(isMagentaKey(255, 0, 254), true);
    assert.equal(isMagentaKey(240, 0, 255), false);
    assert.equal(isMagentaKey(0, 0, 0), false);
    const data = new Uint8ClampedArray([255, 0, 255, 255, 10, 20, 30, 255]);
    assert.equal(applyMagentaKey(data), 1);
    assert.deepEqual([...data], [255, 0, 255, 0, 10, 20, 30, 255]);
  });
  it('is a no-op on already-transparent art', () => {
    const data = new Uint8ClampedArray([255, 0, 255, 0]);
    assert.equal(applyMagentaKey(data), 0);
    assert.equal(data[3], 0);
  });
});

describe('minigames compose: slate layers', () => {
  it('layers cover the base at their positions', () => {
    const base = solid(4, 4, 200, 0, 0);
    const layer = { ...solid(2, 2, 0, 200, 0), x: 1, y: 1 };
    const out = compositeSlate(base, [layer]);
    assert.deepEqual(px(out, 4, 0, 0), [200, 0, 0, 255]);
    assert.deepEqual(px(out, 4, 1, 1), [0, 200, 0, 255]);
    assert.deepEqual(px(out, 4, 2, 2), [0, 200, 0, 255]);
    assert.deepEqual(px(out, 4, 3, 3), [200, 0, 0, 255]);
  });
  it('moving a layer changes the composition', () => {
    const base = solid(4, 4, 200, 0, 0);
    const atA = compositeSlate(base, [{ ...solid(2, 2, 0, 200, 0), x: 0, y: 0 }]);
    const atB = compositeSlate(base, [{ ...solid(2, 2, 0, 200, 0), x: 2, y: 2 }]);
    assert.notDeepEqual([...atA], [...atB]);
    assert.deepEqual(px(atA, 4, 0, 0), [0, 200, 0, 255]);
    assert.deepEqual(px(atB, 4, 0, 0), [200, 0, 0, 255]);
  });
  it('all three layers contribute; dropping any one changes output', () => {
    const base = solid(6, 6, 200, 0, 0);
    const layers = [
      { ...solid(2, 2, 0, 200, 0), x: 0, y: 0 },
      { ...solid(2, 2, 0, 0, 200), x: 2, y: 2 },
      { ...solid(2, 2, 200, 200, 0), x: 4, y: 4 },
    ];
    const full = compositeSlate(base, layers);
    layers.forEach((dropped, i) => {
      const rest = compositeSlate(base, layers.filter((_, j) => j !== i));
      assert.notDeepEqual([...full], [...rest], `layer ${i} must contribute`);
    });
  });
  it('clips out-of-range layers and blends partial alpha', () => {
    const base = solid(2, 2, 0, 0, 0);
    const out = compositeSlate(base, [{ ...solid(2, 2, 100, 100, 100, 128), x: -1, y: -1 }]);
    assert.deepEqual(px(out, 2, 0, 0), [50, 50, 50, 255]);
    assert.deepEqual(px(out, 2, 1, 1), [0, 0, 0, 255]);
  });
});
