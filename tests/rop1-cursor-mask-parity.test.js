import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { nativeCenter, nativeViewport } from '../tools/rop-audit/rop1-cursor-fast-audit.mjs';

// Approved ROP1-B15 (S05-02): Cursor_moveCenter 0x30d60 adds DPY (loadResource
// 0x507ac stores 52). Pack 1 production omits that margin, so a recenter is
// 52px above the APK oracle. An in-bounds cursor is still left unchanged.
function improvedCenter(cursor, camera, view, force = false) {
  const native = nativeCenter(cursor, camera, view, force);
  if (native.x === cursor.x && native.y === cursor.y) return native;
  return { x: native.x, y: native.y - 52 };
}
import { paintNativeMask } from '../src/render/native-mask.js';
import { entryCursorCommands, nativeCursorFrames } from '../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';

function session(w = 249, h = 206, event = '') {
  return new GameSession({ mapsJson: { maps: [{ id: 1, imageId: 0, sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: event }] } }] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w, h } } });
}

test('map entry resets an already-in-bounds cursor before C0, including small and scrolling maps', () => {
  for (const [w, h] of [[174, 206], [249, 206], [275, 206], [640, 640], [241, 297]]) {
    const s = session(w, h), view = nativeViewport(w, h);
    s.game.cursor = { x: 20, y: 20 }; s.game.cursorVisible = false;
    s.loadMap(1);
    assert.deepEqual(s.game.cursor, improvedCenter({ x: 20, y: 20 }, view.camera, view, true));
    assert.equal(s.snapshot().cursor.visible, true);
    s.game.cursor = { x: 100, y: 100 }; s.enterMap(1);
    assert.deepEqual(s.game.cursor, improvedCenter({ x: 100, y: 100 }, view.camera, view, true));
  }
});

test('conditional centering obeys inclusive 40/20 guards and relaxed camera endpoints', () => {
  const s = session(640, 640), view = nativeViewport(640, 640); s.loadMap(1);
  for (const camera of [{ x: 0, y: 0 }, { x: 20, y: 30 }, { ...view.maxscroll }]) {
    s.camera = camera;
    for (const x of [camera.x, camera.x + 39, camera.x + 40, camera.x + 200, camera.x + 201, camera.x + 240])
      for (const y of [camera.y, camera.y + 19, camera.y + 20, camera.y + 276, camera.y + 277, camera.y + 296]) {
        const cursor = { x, y }; s.game.cursor = cursor; s.moveCenter();
        assert.deepEqual(s.game.cursor, improvedCenter(cursor, camera, view));
      }
  }
});

test('event owner hides after first pump, preserves later explicit show, and restores on drain', () => {
  const s = session(249, 206, '0a010e010a010e020a00');
  s.loadMap(1); assert.equal(s.snapshot().cursor.visible, true);
  assert.equal(s.inspect(1), true); assert.equal(s.snapshot().cursor.visible, false);
  s.tick(); assert.equal(s.snapshot().wait, 'delay'); assert.equal(s.snapshot().cursor.visible, true);
  s.tick(); assert.equal(s.snapshot().cursor.visible, true);
  s.tick(); assert.equal(s.snapshot().wait, null); assert.equal(s.snapshot().cursor.visible, true);
});

test('cursor observers are read-only getters paired with every native frame; missing reads fail closed', () => {
  const commands = entryCursorCommands([43], 2), getters = ['getCursorX', 'getCursorY', 'getCursorShow', 'Cursor_getCursorType', 'getCursorMotion'];
  for (const frame of commands.filter(c => c.frame)) {
    const at = commands.indexOf(frame);
    assert.deepEqual(commands.slice(at - 5, at).map(c => c.call), getters);
  }
  const observations = getters.map((call, i) => ({ call, r0: [120, 155, 0, 0, 0][i] }));
  observations.push({ frame: 'entry-43-0' });
  assert.deepEqual(nativeCursorFrames({ observations }).get('entry-43-0'), { x: 120, y: 155, visible: false, type: 0, motion: 0 });
  assert.throws(() => nativeCursorFrames({ observations: observations.slice(1) }), /missing/);
});

test('pixel mask uses exact band arithmetic, half-open edge and explicit clip (putImageData ignores Canvas clip)', () => {
  let written;
  const ctx = { canvas: { width: 240, height: 400 },
    getImageData(x, y, w, h) { assert.deepEqual([x, y, w, h], [10, 20, 120, 120]);
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) }; },
    putImageData(image, x, y) { written = { image, x, y }; } };
  paintNativeMask(ctx, 70, 80, 60, { x: 10, y: 20, w: 120, h: 120 });
  assert.deepEqual([written.x, written.y], [10, 20]);
  const pixel = dx => [...written.image.data.slice((60 * 120 + 60 + dx) * 4, (60 * 120 + 61 + dx) * 4)];
  assert.deepEqual(pixel(0), [255, 255, 255, 255]);
  assert.deepEqual(pixel(49), [192, 200, 192, 255]); // alpha50, RGB565 truncation
  assert.deepEqual(pixel(59), [48, 52, 48, 255]); // alpha200
  assert.deepEqual(pixel(-60), [48, 52, 48, 255]); // included left boundary
});
