// GameFrame_checkTouchPoint 0x3c700: 0x3c844 bl Cursor_forTouchMoveY 0x3109c,
// then 0x3c854 bl Cursor_forTouchMoveX 0x31b3c, and only then KeyPressed(-5).
// Cursor_forTouchMoveY 0x310d0/0x310e8 and Cursor_forTouchMoveX 0x31b70/0x31b88
// accept Show <= point <= Show+size (bgt reject).
// Approved ROP1-B89 (S05-06): the port tests both axes before either move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';

function host() {
  const h = makeS05Host({ w: 176, h: 206 });
  Object.assign(h.c, { hitTestHudBottom, viewportGeometry, dispatchHudAction() {} });
  loadFunctions(h.c, ['consumeNativeWorldPoint']);
  const snap = h.session.snapshot();
  const geometry = viewportGeometry(176, 206, snap.camera.x, snap.camera.y);
  return { ...h, geometry, before: { x: snap.cursor.x, y: snap.cursor.y } };
}

function tap(h, x, y) {
  h.c.currentNativeCursorOwner(true).input.queuePoint({ x, y });
  h.c.consumeNativeWorldPoint();
}

test('ROP1-B89 a side-margin tap does not move Y and does not queue OK', () => {
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  const showX = originX + camX;
  const showY = originY + camY;
  tap(h, showX - 1, showY + 20);
  assert.deepEqual({ x: h.session.snapshot().cursor.x, y: h.session.snapshot().cursor.y }, h.before);
  assert.equal(h.session.nativeCursorInput.key, null);
  const h2 = host();
  const g2 = h2.geometry;
  tap(h2, g2.originX + g2.camX + 10, g2.originY + g2.camY - 1);
  assert.deepEqual({ x: h2.session.snapshot().cursor.x, y: h2.session.snapshot().cursor.y }, h2.before);
  assert.equal(h2.session.nativeCursorInput.key, null);
});

test('ROP1-B89 a tap inside both axes still moves Y then X and queues OK', () => {
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  tap(h, originX + camX + 10, originY + camY + 20);
  const cursor = h.session.snapshot().cursor;
  assert.equal(cursor.x, camX + 10);
  assert.equal(cursor.y, camY + 20);
  assert.equal(h.session.nativeCursorInput.key.kind, 'ok');
});

test("ROP1-B93 the one-pixel row and column past the picture are rejected", () => {
  // Cursor_forTouchMoveY 0x310e8 / Cursor_forTouchMoveX 0x31b88 compare with
  // bgt, so the APK also accepts Show+size; the picture covers Show..Show+size-1.
  // Approved ROP1-B93 (S05-17): the port uses the exclusive upper bound.
  const h = host();
  const { originX, originY, camX, camY } = h.geometry;
  tap(h, originX + camX + 10, originY + camY + 206);
  assert.deepEqual({ x: h.session.snapshot().cursor.x, y: h.session.snapshot().cursor.y }, h.before);
  assert.equal(h.session.nativeCursorInput.key, null);
  const h2 = host();
  const g2 = h2.geometry;
  tap(h2, g2.originX + g2.camX + 176, g2.originY + g2.camY + 20);
  assert.deepEqual({ x: h2.session.snapshot().cursor.x, y: h2.session.snapshot().cursor.y }, h2.before);
  assert.equal(h2.session.nativeCursorInput.key, null);
  // The last picture pixel is still accepted on both axes.
  const h3 = host();
  const g3 = h3.geometry;
  tap(h3, g3.originX + g3.camX + 175, g3.originY + g3.camY + 205);
  assert.equal(h3.session.nativeCursorInput.key.kind, "ok");
});
