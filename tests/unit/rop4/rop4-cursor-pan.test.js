import test from 'node:test';
import assert from 'node:assert/strict';
import { bootHost, waitFor, settle } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';

test('dragging in idle room 82 repaints the same camera offset that receives taps', async () => {
  // E752 skips the introduction. Neither a pending event nor a timer drives
  // the screen in this room, whose background is wider than the viewport.
  const seed = await idleSlotSeed();
  const key = 'roomofprey4.save.slot0';
  const file = JSON.parse(seed[key]);
  file.checkpoint.mapId = 82;
  while (file.checkpoint.eventBytes.length <= 94) file.checkpoint.eventBytes.push(0);
  file.checkpoint.eventBytes[94] |= 1;
  seed[key] = JSON.stringify(file);
  const env = await bootHost({ seed });
  await env.enterGame({ mode: 'load', slot: 1 });
  const h = env.host();
  const state = () => env.doc.getElementById('rop4-shell')._rop4Front.hud.frame.state;
  await waitFor(() => state() === 3, 'room');
  assert.equal(h.cursor().bg.w, 421);
  const boot = env.boot();
  const frames = [];
  const paint = boot.paintSceneFrame;
  boot.paintSceneFrame = async (...args) => {
    const frame = await paint(...args);
    frames.push(frame.bg.placedAt.x);
    return frame;
  };
  const drag = async (start, end, expected) => {
    frames.length = 0;
    env.canvas.firePointer('pointerdown', start, 111);
    for (let i = 1; i <= 16; i += 1) {
      env.canvas.firePointer('pointermove', Math.round(start + (end - start) * i / 16), 111);
    }
    env.canvas.firePointer('pointerup', end, 111);
    assert.equal(h.cursor().offset.x, expected);
    await waitFor(() => frames.at(-1) === expected, 'background offset ' + expected, 2500);
    assert.equal(boot.session.wait, null);
    assert.equal(env.canvas.dataset.rop4TapError, undefined);
  };
  await settle(330);
  await drag(42, 322, -61);
  await drag(322, 42, 0);
});
