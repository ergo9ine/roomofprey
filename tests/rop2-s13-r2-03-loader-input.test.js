/** S13-R2-03: LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullKey for
 *  both key callbacks; LoadFrame_Process @0x5b6f8 runs MiniGame_LoadRes @0x5b760
 *  and LoadFrame_Finalize @0x5b6b8 (MiniGame_SetElementFunc) and the first
 *  MiniGame_Render in ONE timerCB (@0x68c80/@0x68c84), so that first render
 *  always sees NOKEY / no touch. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { makeHost, pumpAt, appSrc, listenerSource } from './helpers/rop2-s13-r2-host.js';
import { POPUP } from '../src/game/rop2/minigames/index.js';
import { ROP2_NOKEY } from '../src/ui/rop2/keys.js';
import { rop2MiniGameKeyPressed, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';

test('S13-R2-03: a key before the loader handoff frame is discarded (LoadFrame_SetElementFunc @0x5b53c NullKey; first MiniGame_Render sees NOKEY)', async () => {
  const h = await makeHost(2);
  await pumpAt(h, 1000); // arms the first timer; LoadFrame still owns the callbacks until 1050
  assert.equal(h.getMini(), null, 'the loadWhat-6 callback has not run yet');
  const keydown = vm.runInContext(`(${listenerSource(appSrc)})`, h.context);
  const press = (key) => keydown({ key, target: null, preventDefault() {}, stopPropagation() {} });

  press('Enter');
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame-load:null-key$/, 'the loader owns the keypad');
  assert.equal(h.rop2KeyLatch.code, ROP2_NOKEY, 'nothing was latched');
  await pumpAt(h, 1050); // loadWhat-6 callback: MiniGame_LoadRes + Finalize + first MiniGame_Render
  assert.ok(h.getMini(), 'the loadWhat-6 callback mounted the minigame');
  assert.equal(h.getMini().state.popup, POPUP.INTRO, 'the first frame saw NOKEY: the intro card is still up');

  press('Enter'); // after the loadWhat-6 callback the minigame element owns the keypad
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /:minigame$/, 'now latched by MiniGame_KeyPressed');
  await pumpAt(h, 1100);
  assert.equal(h.getMini().state.popup, POPUP.PLAY, 'the next frame dismisses the intro');
});

test('S13-R2-03: a tap before the loader handoff frame is dropped (MainFrame_NullPoint), the key release too', async () => {
  const h = await makeHost(2);
  await pumpAt(h, 1000); // arms the first timer; LoadFrame still owns the callbacks until 1050
  assert.equal(h.getMini(), null);
  await h.sandbox.routeRoP2LogicalTap(5, 5);
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame-load:null-touch$/);
  assert.equal(rop2TakeTouchPoint(h.rop2KeyLatch), null, 'no point was stored');
  // LoadFrame installs MainFrame_NullKey for the release as well: a key that
  // was already latched stays latched across a release in the loader window.
  rop2MiniGameKeyPressed(h.rop2KeyLatch, 0x39);
  assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame-load');
  assert.equal(h.rop2KeyLatch.code, 0x39, 'the release was a no-op');
  await pumpAt(h, 1050); // loadWhat-6 callback mounts the minigame and draws its first INTRO frame
  assert.equal(h.getMini().state.popup, POPUP.INTRO, 'the first frame saw no touch');
  await h.sandbox.routeRoP2LogicalTap(5, 5);
  assert.match(h.canvas.dataset.rop2SoftkeyTap, /minigame:touch-pending$/, 'the minigame owns touch after the loadWhat-6 callback');
  assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame', 'and the release reaches MiniGame_KeyReleased');
  assert.equal(h.rop2KeyLatch.code, ROP2_NOKEY);
});
