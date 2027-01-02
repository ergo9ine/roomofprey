import test from 'node:test';
import assert from 'node:assert/strict';
import { bootHost, waitFor, settle } from '../../helpers/rop4-host-stub.js';
import { idleSlotSeed } from '../../helpers/rop4-idle-seed.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';

// Room 43 F3 ends in op113(37) -> op34(10,49,25,25). Only a frame tick
// releases op113. Calling syncSurfaces from the test would hide the bug.
test('the first lock in room 43 mounts after the timed yield and Back returns to the room', async () => {
  const seed = await idleSlotSeed();
  const key = 'roomofprey4.save.slot0';
  const file = JSON.parse(seed[key]);
  file.checkpoint.mapId = 43;
  // Continue after the introduction (event 567), before touching the lock.
  file.checkpoint.eventBytes = new Array(71).fill(0);
  file.checkpoint.eventBytes[70] = 0x80;
  seed[key] = JSON.stringify(file);
  const env = await bootHost({ seed });
  await env.enterGame({ mode: 'load', slot: 1 });
  const session = env.boot().session;
  const mini = () => env.host().surfaces().mini;
  const tap = async (x, y) => {
    env.canvas.firePointer('pointerdown', x, y);
    await settle(32);
    env.canvas.firePointer('pointerup', x, y);
  };
  await waitFor(() => env.doc.getElementById('rop4-shell')._rop4Front.hud.frame.state === 3, 'room ready');
  await tap(234, 146);
  await waitFor(() => env.canvas.dataset.rop4TapDispatch === '2:6', 'container hit');
  const readUntil = async predicate => {
    const deadline = Date.now() + 22000;
    while (!predicate() && Date.now() < deadline) {
      if (session.wait === 'dialogue') await tap(185, 204);
      await settle(98);
    }
    assert.ok(predicate(), 'dialogue did not reach the expected branch');
  };
  await readUntil(() => session.wait === 'minigame');
  assert.equal(session.minigame.prompt, 'r99l99r99');
  await waitFor(() => mini()?.gameIdx === 10, 'combination dial', 4500);
  assert.equal(env.canvas.dataset.rop4Wait, 'minigame');
  assert.equal(getSwitchEvent(session.game, 569), 0);
  // Input is handled by MiniGame::Process once LockInitialize finishes.
  await waitFor(() => mini()?.bytes[0x198] === 1 && mini()?.bytes[0x19e] === 1, 'dial input ready');
  await tap(381, 218);
  await waitFor(() => !mini(), 'dial closed', 4500);
  assert.equal(env.canvas.dataset.rop4MinigameVerdict, 'lose:25');
  // F53 marks the attempt after four dialogue commands.
  await readUntil(() => getSwitchEvent(session.game, 569) === 1);
});
