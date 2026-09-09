// Exercise the actual composed scene, map early-return and outer HUD with
// synthetic decoded assets. These are renderer regressions, not native pixels.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { ROP1_HUD_DESCRIPTOR, HUD_OUTER_LINES, HUD_OUTER_LINE_RGB } from '../src/render/native-hud.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const env = createSoftwareCanvas(process.cwd());
after(() => env.restore());

function fixture({ covered, cursorVisible = false, show = true } = {}) {
  const image = (w, h, color) => {
    const canvas = env.createCanvas(w, h), ctx = canvas.getContext('2d');
    ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); return canvas;
  };
  const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
  const background = image(240, 206, '#ff0000'), badgeImage = image(10, 12, '#fff');
  const cursorImage = image(1, 1, '#00f'), ui = Array.from({ length: 6 }, () => image(1, 1, '#0f0'));
  const textCalls = [], badgeCalls = [], sequence = [];
  const anchored = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (image, ...args) => {
    if (image === badgeImage) { badgeCalls.push(args); sequence.push('badge'); }
    return anchored(image, ...args);
  };
  renderer.drawRunText = (...args) => { textCalls.push(args); sequence.push('badge-text'); };
  const mapPaint = renderer.paintMap.bind(renderer), outerPaint = renderer.paintHudOuter.bind(renderer);
  renderer.paintMap = (...args) => { sequence.push('map'); return mapPaint(...args); };
  renderer.paintHudOuter = (...args) => { sequence.push('outer'); return outerPaint(...args); };
  const geometry = viewportGeometry(240, 206, 0, 0);
  const showMap = show ? { background: { url: 'unit-room' }, sprites: [], markers: [], covered,
    nativeCursorBoundary: true } : null;
  const state = { screen: 'scene', map: showMap, badge: { name: 'recipient' } };
  const resolved = { state, showMap, geometry, background, mapImages: [], badgeImage,
    mapCursor: cursorVisible ? { kind: 'icon', image: cursorImage, x: 80, y: 39, anchor: 9 } : null,
    hud: { outer: true, descriptor: ROP1_HUD_DESCRIPTOR }, hudUi: ui };
  const result = renderer.paintComposedScene(resolved);
  return { result, badgeCalls, textCalls, sequence,
    pixel: (x, y) => Array.from(canvas.getContext('2d').getImageData(x, y, 1, 1).data) };
}

test('covered map suppresses badge icon and recipient while outer HUD still paints', () => {
  const h = fixture({ covered: true, cursorVisible: true });
  assert.equal(h.result.status, 'painted');
  assert.deepEqual(h.badgeCalls, []); assert.deepEqual(h.textCalls, []);
  assert.deepEqual(h.pixel(4, 55), [0, 0, 0, 255]);
  assert.deepEqual(h.pixel(100, 200), [0, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'outer']);
  const line = HUD_OUTER_LINES[0];
  assert.deepEqual(h.pixel(line.x, line.y), [HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, HUD_OUTER_LINE_RGB, 255]);
});

for (const cursorVisible of [false, true]) test(`uncovered badge remains visible with cursorVisible=${cursorVisible}`, () => {
  const h = fixture({ covered: false, cursorVisible });
  assert.equal(h.result.status, 'painted');
  assert.deepEqual(h.badgeCalls, [[4, 55, 9]]);
  assert.deepEqual(h.textCalls, [['recipient', 17, 56, 'rgb(220,220,220)', 'left']]);
  assert.deepEqual(h.pixel(4, 55), [255, 255, 255, 255]);
  assert.deepEqual(h.pixel(100, 200), [255, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('legacy scene without a covered field retains the existing badge', () => {
  const h = fixture();
  assert.equal(h.badgeCalls.length, 1); assert.equal(h.textCalls.length, 1);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('numeric covered=1 preserves the legacy non-boolean map and badge behavior', () => {
  const h = fixture({ covered: 1 });
  assert.equal(h.badgeCalls.length, 1); assert.equal(h.textCalls.length, 1);
  assert.deepEqual(h.pixel(100, 200), [255, 0, 0, 255]);
  assert.deepEqual(h.sequence, ['map', 'badge', 'badge-text', 'outer']);
});

test('no-map scene keeps its existing no-badge behavior and outer HUD', () => {
  const h = fixture({ show: false });
  assert.deepEqual(h.badgeCalls, []); assert.deepEqual(h.textCalls, []);
  assert.deepEqual(h.sequence, ['outer']);
  assert.equal(h.result.status, 'painted');
});
