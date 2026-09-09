// Pack 1 title Help/Options keyboard returns must hold the next title Render
// until the replacement clip 8 has been prepared and started.
//
// Native: MainActivity$GameSurface.queueKey (classes.dex code_item 0x3d1d4)
// posts the key to the GL thread (lambda 0x3cea8 -> NativeBridge.key) ahead of
// onDrawFrame 0x3cf40, which runs NativeBridge.frame only after the queued
// runnable. HelpMenu_KeyPressed 0x4a1b0 (OK/CLR/'5' -> 0x4a13c -> 0x4a1b0)
// and OptionMenu_KeyPressed 0x5b348 (0x5b340/0x5b348) call
// MenuFrame_SetElementFunc 0x51ee4 inside that key callback; 0x51f24..0x51f30
// load clip 8 and SM_PlayBg(1) -> PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c
// -> AudioBridge.playMusic (classes.dex 0x3bbd4), whose new-clip branch runs
// MediaPlayer.prepare (pc0050) and start (pc0053) synchronously. The next
// menu Render therefore cannot precede the clip's preparation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { titleHost, secondaryHost, expectHeldUntilPrepared, flush } from './helpers/s07-title-bgm-hold.js';

test('S07-R8-04: keyboard CLR from title Help holds the main-menu frame for clip8', async () => {
  const h = secondaryHost('help');
  assert.equal(h.c.secondary?.kind, 'help');
  h.setNow(100060);
  h.c.secondaryKey('cancel'); // HelpMenu_KeyPressed 0x4a1b0 -> 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null);
  await expectHeldUntilPrepared(h);
});

test('S07-R8-04: keyboard CLR from title Options holds the main-menu frame for clip8', async () => {
  const h = secondaryHost('options');
  assert.equal(h.c.secondary?.kind, 'options');
  h.setNow(100060);
  h.c.secondaryKey('cancel'); // OptionMenu_KeyPressed 0x5b348 -> 0x51ee4
  await flush();
  assert.equal(h.c.secondary, null);
  await expectHeldUntilPrepared(h);
});

test('S07-R8-04: non-key host audio seams (toggleSoundMuted / unlockAudio) do not hold title frames', async () => {
  // Unmuting browser chrome (toggleSoundMuted -> unlockAudio -> ensureTrack,
  // src/app.js:863-885) has no APK callback counterpart and must not freeze the
  // 20 fps MenuFrame_Render cadence while a browser play() is still pending.
  const h = titleHost('main');
  assert.equal(h.c.toggleSoundMuted(), true, 'first toggle mutes');
  h.setNow(100060);
  assert.equal(h.c.toggleSoundMuted(), false, 'second toggle unmutes and retries clip 8');
  await flush();
  assert.equal(h.c.audioOwner.snapshot().pending, true, 'clip 8 play() is pending');
  const owner = h.c.nativeFrameLoadOwner();
  assert.equal(h.c.nativeFrameLoadBarrier(owner, h.c.request), null,
    'toggleSoundMuted / unlockAudio must not register a title frame load barrier');
  h.nextFrame(100130);
  await flush();
  assert.deepEqual(h.state.log, ['paint'], 'the next title frame paints while play() is pending');
  assert.equal(h.c.frameLoop.nativeTimer.busy, false);
  assert.equal(h.c.pack1FrameDelivery.busy, false);
  h.release();
  await flush();

  // Direct gesture unlockAudio() on a fresh host also leaves title frames unheld.
  const g = titleHost('main');
  g.setNow(100060);
  g.c.unlockAudio();
  await flush();
  assert.equal(g.c.audioOwner.snapshot().pending, true);
  assert.equal(g.c.nativeFrameLoadBarrier(g.c.nativeFrameLoadOwner(), g.c.request), null,
    'gesture unlockAudio must not register a title frame load barrier');
  g.nextFrame(100130);
  await flush();
  assert.deepEqual(g.state.log, ['paint'], 'the next title frame paints immediately');
  assert.equal(g.c.frameLoop.nativeTimer.busy, false);
  assert.equal(g.c.pack1FrameDelivery.busy, false);
  g.release();
  await flush();
});
