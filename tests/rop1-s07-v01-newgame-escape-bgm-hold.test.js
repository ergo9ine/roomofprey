// Pack 1 Escape/CLR from the title New-game submenu must hold the next title
// Render until the replacement clip 8 has been prepared and started.
//
// Native: NewGame_KeyPressed 0x5a29c maps negative -16 (CLR) through
// 0x5a2f4 -> 0x5a39c -> MenuFrame_SetElementFunc 0x51ee4 inside the key
// callback (MainActivity$GameSurface.queueKey classes.dex 0x3d1d4 ->
// lambda 0x3cea8 -> NativeBridge.key, ahead of onDrawFrame 0x3cf40).
// 0x51f24..0x51f30 load clip 8 and SM_PlayBg(1) -> PlayBgmSound 0x5c6c4 ->
// MC_mdaPlay 0x62b5c -> AudioBridge.playMusic (classes.dex 0x3bbd4), whose
// new-clip branch runs MediaPlayer.prepare (pc0050) and start (pc0053)
// synchronously, so the next main-menu Render follows the clip start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { titleHost, expectHeldUntilPrepared, flush } from './helpers/s07-title-bgm-hold.js';

test('S07-V01: keyboard CLR from the New-game submenu holds the main-menu frame for clip8', async () => {
  const h = titleHost('new');
  assert.equal(h.menu.state.view, 'new');
  h.setNow(100060);
  h.c.dispatchTitleKey('back'); // NewGame_KeyPressed 0x5a39c -> 0x51ee4
  await flush();
  await expectHeldUntilPrepared(h);
});

test('S07-V01: mounted stage Escape from the New-game submenu also holds the main-menu frame for clip8', async () => {
  const h = titleHost('new');
  h.c.syncTitleLayer();
  assert.ok(h.c.titleMount?.element);
  h.setNow(100060);
  const event = h.c.titleMount.element.fire('keydown', { key: 'Escape', code: 'Escape' });
  assert.equal(event.defaultPrevented, true);
  await flush();
  await expectHeldUntilPrepared(h);
});
