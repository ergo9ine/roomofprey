import test from 'node:test';
import assert from 'node:assert/strict';
import { miniHost } from './helpers/s21-mini-host.js';

// MiniGame_LoadRes ID1 0x563e0 loops over six family sprites, then loads
// the collision sprite at0x56434. Only afterward0x56438..0x5643c loads BG03;
// Initialize0x56270 and PlayBg0x56278 precede the first MiniGame_Render.
test('S21-V01: dryer BG03 follows all successful art loads and precedes first paint', async t => {
  const h = await miniHost(t, 1);
  const loading = h.c.mountMinigame(1);
  assert.equal(h.c.mg.controller.ready, false);
  assert.deepEqual(h.tracks, ['stop']);
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop', 'bgm:3']);
  assert.ok(h.events.indexOf('bgm:3') < h.events.indexOf('paint'));
});

test('S21-V01: BG02 follows the same native resource boundary for lock mini4', async t => {
  const h = await miniHost(t, 4);
  const loading = h.c.mountMinigame(4);
  assert.deepEqual(h.tracks, ['stop']);
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop', 'bgm:2']);
});

test('S21-V01: a replaced mini cannot start music from its old successful loads', async t => {
  const h = await miniHost(t, 1);
  const loading = h.c.mountMinigame(1);
  h.c.request = 2;
  await h.release(); await loading;
  assert.deepEqual(h.tracks, ['stop']);
});
