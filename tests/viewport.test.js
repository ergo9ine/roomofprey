import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VIEWPORT, viewportGeometry, cameraForCenter, worldToScreen, screenToWorld,
} from '../src/render/viewport.js';

test('viewport is the native display window', () => {
  assert.deepEqual({ ...VIEWPORT }, { x: 0, y: 52, w: 240, h: 296 });
});

test('275x206 opening map centers vertically with left camera', () => {
  const geo = viewportGeometry(275, 206);
  assert.deepEqual(
    { cam: [geo.camX, geo.camY], origin: [geo.originX, geo.originY], shown: [geo.displayedW, geo.displayedH] },
    { cam: [17, 0], origin: [-17, 97], shown: [240, 206] },
  );
});

test('small maps center with zero camera', () => {
  const geo = viewportGeometry(100, 100);
  assert.deepEqual(
    { cam: [geo.camX, geo.camY], origin: [geo.originX, geo.originY], shown: [geo.displayedW, geo.displayedH] },
    { cam: [0, 0], origin: [70, 150], shown: [100, 100] },
  );
});

test('large maps clamp the camera on both axes', () => {
  const geo = viewportGeometry(480, 600, 999, 999);
  assert.deepEqual([geo.camX, geo.camY], [240, 304]);
  assert.deepEqual([geo.originX, geo.originY], [-240, -252]);
  assert.deepEqual([geo.displayedW, geo.displayedH], [240, 296]);
});

test('camera targets world center minus half displayed size', () => {
  assert.deepEqual(cameraForCenter(200, 150, 275, 206), { x: 35, y: 0 });
  assert.deepEqual(cameraForCenter(50, 50, 100, 100), { x: 0, y: 0 });
});

test('world and screen transforms round-trip through the same origin', () => {
  const geo = viewportGeometry(275, 206);
  const screen = worldToScreen(69, 84, geo);
  assert.deepEqual(screen, { x: 52, y: 181 });
  assert.deepEqual(screenToWorld(screen.x, screen.y, geo), { x: 69, y: 84 });
});

test('invalid sizes fail explicitly', () => {
  assert.throws(() => viewportGeometry(-1, 10), RangeError);
  assert.throws(() => viewportGeometry(10.5, 10), RangeError);
});
