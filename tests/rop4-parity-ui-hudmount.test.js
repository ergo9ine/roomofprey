/** The in-game HUD (frames/gamehud.js) mounted by the real app host (startRoP4 on the DOM stub): the GameFrame HUD frame is the frame the
 *  title's NewLoad created, runs under the room, and owns its components' pointer events before the world gesture. The frames
 *  themselves are replayed against the ARM code by tests/rop4-parity-ui-hud.test.js; this file pins the page wiring around them:
 *  the side bar paints over the room once the room is idle, a tap on the menu comp opens the system menu (state 4: timers held, the
 *  world gesture suppressed), rows need two taps, Save / Option / Help push their frames over the GameFrame and the back button returns. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';

const env = await bootHost({ seed: await idleSlotSeed() });
const { canvas } = env;
const hudFrame = () => globalThis.document.getElementById('rop4-shell')._rop4Front.hud.frame;
const tap = async (x, y, hold = 60) => {
  canvas.firePointer('pointerdown', x, y);
  await settle(hold);
  canvas.firePointer('pointerup', x, y);
  await settle(hold);
};

test('the HUD frame is created by ChangeFrame(1, 2) and enters state 3 once the room is idle', async () => {
  await env.enterGame({ mode: 'load', slot: 1 }); // Continue: the stored run is at room idle (tests/helpers/rop4-idle-seed.js)
  await waitFor(() => (canvas.dataset.rop4Wait ?? 'idle') === 'idle' && env.boot()?.session, 'room idle', 20000);
  await waitFor(() => hudFrame()?.state === 3, 'HUD state 3', 5000);
  assert.equal(hudFrame().constructor.name, 'GameHud');
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
});

test('state 3: pressing a side bar button shows its held art and swallows the world gesture; release runs SelectMenu', async () => {
  const hud = hudFrame();
  // comp 9 (the character menu, SelectMenu(2)): the gates of the first room are closed (gd+0x1878 != 0) -> the lock popup
  const r = hud.ui.collisionRect(9, 0);
  const cx = r.x + (r.w >> 1);
  const cy = r.y + (r.h >> 1);
  canvas.firePointer('pointerdown', cx, cy);
  await settle(80);
  assert.equal(hud.pressed, 9, 'onPressedComponent @0x94628 recorded the pressed comp');
  assert.equal(hud.ui.comp(9).action, 1, 'held art');
  assert.equal(canvas.dataset.rop4Press, undefined, 'the world gesture never started (Touch_InitTouchAll)');
  canvas.firePointer('pointerup', cx, cy);
  await settle(80);
  assert.equal(hud.pressed, -1);
  assert.equal(hud.ui.comp(9).action, 0);
  assert.equal(hud.lock, 1, 'the closed gate shows the lock popup (SetMenuLockPop @0x95228)');
  assert.equal(canvas.dataset.rop4MenuLock, 'menu:@0x95228');
  await tap(200, 120); // any release dismisses it (GameFrame::Touch_Proc @0x94ca8)
  await settle(100);
  assert.equal(hud.lock, 0);
});

test('state 3 -> 4: the menu comp opens the system menu (StopSound + AllTimerPause + SetGFState(4)), the room timers hold', async () => {
  const hud = hudFrame();
  const r = hud.ui.collisionRect(12, 0);
  await tap(r.x + (r.w >> 1), r.y + (r.h >> 1));
  await waitFor(() => hud.state === 4, 'state 4', 3000);
  assert.equal(canvas.dataset.rop4SystemMenu, 'open');
  assert.ok(canvas.dataset.rop4MenuPause !== undefined, 'the AllTimerPause(1) latch');
  await settle(500); // the slide-in (action 1) ends: the panel idles (UI_OnSpriteEndFrame(13, 1) @0x970d4)
  assert.equal(hud.ui.comp(13).action, 0);
});

test('state 4: a row needs two taps (the Menu cursor, then the row), Option pushes the native Option frame over the GameFrame', async () => {
  const hud = hudFrame();
  const front = globalThis.document.getElementById('rop4-shell')._rop4Front;
  const row1 = hud.ui.collisionRect(13, 1);
  const x = row1.x + (row1.w >> 1);
  const y = row1.y + (row1.h >> 1);
  await tap(x, y);
  assert.equal(front.frameName, 'GameHud', 'the first tap only moves the cursor (art 3 + row)');
  assert.equal(hud.ui.comp(13).action, 4);
  await tap(x, y);
  await waitFor(() => front.frameName === 'Option', 'the Option frame', 3000);
  assert.equal(canvas.dataset.rop4Phase, 'options');
  assert.equal(front.fe.host.cGVar.f0a, 1, 'a GameFrame is alive below (cGVar[0xa])');
});

test('ReturnFrame lands back on the system menu; the back button returns to the room', async () => {
  const hud = hudFrame();
  const front = globalThis.document.getElementById('rop4-shell')._rop4Front;
  const opt = front.fe.frame;
  // Option::onReleasedComponent comp 8 on page 0: close -> ReturnFrame (ChangeFrame(3, 2) + PlayGameBgMusic @0xbf2f0 in game)
  const back = opt.ui.collisionRect(8, 0);
  for (let i = 0; i < 40 && front.frameName === 'Option'; i += 1) {
    await tap(back.x + (back.w >> 1), back.y + (back.h >> 1), 40);
    await settle(150);
  }
  await waitFor(() => canvas.dataset.rop4Phase === 'game', 'the room phase again', 6000);
  assert.equal(hud.state, 4, 'ReturnFrame keeps the state-4 panel');
  await settle(300);
  const b = hud.ui.collisionRect(17, 0);
  await tap(b.x + (b.w >> 1), b.y + (b.h >> 1));
  await waitFor(() => hud.state === 3, 'back to state 3', 3000);
  await settle(120); // the pump publishes the state
  assert.equal(canvas.dataset.rop4SystemMenu, undefined);
  assert.equal(canvas.dataset.rop4MenuPause, undefined, 'SetGFState(3): the timers run again (GameFrame::Process @0x96850)');
});
