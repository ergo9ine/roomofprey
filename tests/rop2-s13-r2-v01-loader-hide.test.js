/** S13-V01 (reproduce-original, marker P2-S13-R2-V01): LoadFrame_SetElementFunc
 *  @0x5b53c passes MainFrame_Null for BOTH lifecycle callbacks and
 *  MiniGame_LoadMiniGame @0x67ce0 pauses only the chapter timer, so a hide during
 *  the op20 loader never calls GameFrame_PlaytimePause(1): the hidden interval is
 *  later banked into _lPlayTime (@0x42fd4..0x42ff8). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHost, flush } from './helpers/rop2-s13-r2-host.js';

test('S13-V01 (original bug P2-S13-R2-V01): hiding during the op20 loader banks the hidden interval into play time (LoadFrame Null lifecycle @0x5b53c)', async () => {
  // (a) genuine pre-loading LoadFrame interval (before loadWhat-6 mountRoP2Minigame runs)
  const a = await makeHost(2, { artDelivery: 'deferred' });
  a.setNow(1000);
  assert.equal(a.getMini(), null, 'the loader still owns the frame');
  assert.equal(a.sandbox.rop2MiniMounting, false, 'the loadWhat-6 callback has not started');
  const playA = a.session.game.playTimeMs;
  a.setNow(1100);
  a.onHide();
  a.setNow(11100);
  a.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await a.sandbox.rop2FrameOwnerOnce(11100);
  assert.equal(a.session.game.playTimeMs - playA, 10000,
    'MainFrame_Null hide/show leave the inherited play clock running: the 10 s hidden interval is banked');

  // (b) S14-02: once the loadWhat-6 resource-loading callback starts, a hide
  // queued during loading executes after MiniGame_SetElementFunc installs
  // GameFrame_HideNotify, sampling callback execution time (1350) and excluding
  // the 10 s hidden interval [1350, 11350].
  const b = await makeHost(2, { artDelivery: 'deferred' });
  b.setNow(1000);
  b.mount();
  await flush();
  const playB = b.session.game.playTimeMs;
  b.setNow(1100);
  b.onHide();
  assert.equal(Boolean(b.sandbox.rop2.playtimePaused), false, 'hide is deferred until resource loading finishes');
  b.setNow(1350);
  await b.deliverArt({ bg: null });
  await flush();
  assert.ok(b.getMini(), 'art completed in the background');
  assert.equal(b.sandbox.rop2.playtimePaused, true, 'GameFrame_HideNotify ran at art completion');
  b.setNow(11350);
  b.onShow();
  await b.sandbox.rop2FrameOwnerOnce(11350);
  assert.equal(b.session.game.playTimeMs - playB, 350,
    'GameFrame_HideNotify samples completion time (350 ms) and pauses playtime across the 10 s hidden interval');
});
