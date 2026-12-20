import test from 'node:test';
import assert from 'node:assert/strict';
import { bootHost, waitFor, settle } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';

// The real room-2 C12 -> F10 chain ends with op119(0,1) and requires
// C4 -> F42 to convert the two temporary rods into usable components.
// Start with a saved checkpoint so Continue also has to rebuild the HUD.
test('room 2 Continue exposes the situation balloon and dispatches event 4 from its own hit box', async () => {
  const seed = await idleSlotSeed();
  const key = 'roomofprey4.save.slot0';
  const file = JSON.parse(seed[key]);
  Object.assign(file.checkpoint, {
    mapId: 2, situBytes4: [1], situBBytes: [2],
    itemSlots: [6, 138, 137, ...new Array(13).fill(-1)],
  });
  seed[key] = JSON.stringify(file);
  const env = await bootHost({ seed });
  await env.enterGame({ mode: 'load', slot: 1 });
  const hud = () => env.doc.getElementById('rop4-shell')._rop4Front.hud.frame;
  await waitFor(() => hud()?.state === 3 && !hud().hold, 'room 2 idle');
  const session = env.boot().session;
  assert.equal(session.mapId, 2);
  assert.equal(session.game.situDrawOn4, 1);
  assert.equal(hud().delivery, 1);
  const rect = hud().ui.collisionRect(4, 0);
  assert.ok(rect.w > 0 && rect.h > 0 && rect.x < 100 && rect.y > 160);
  const x = rect.x + (rect.w >> 1);
  const y = rect.y + (rect.h >> 1);
  env.canvas.firePointer('pointerdown', x, y);
  await settle(45);
  env.canvas.firePointer('pointerup', x, y);
  await waitFor(() => env.canvas.dataset.rop4TapDispatch === '255:4:hud', 'situation dispatch');
  assert.equal(session.funcQueue[0]?.id, 42);
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline && (session.wait !== null || session.funcQueue.length > 0)) {
    if (session.wait === 'dialogue') {
      env.canvas.firePointer('pointerdown', 180, 208);
      env.canvas.firePointer('pointerup', 180, 208);
    }
    await settle(120);
  }
  await waitFor(() => hud().state === 3 && !hud().delivery, 'the consumed balloon closes', 3500);
  assert.equal(session.game.situDrawOn4, 0);
  assert.deepEqual(session.game.itemSlots, [6, 8, 9]);
});
