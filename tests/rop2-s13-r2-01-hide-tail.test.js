/** S13-R2-01: Backgrounding keeps the visible interval the frame owner has not
 *  sampled yet. GameFrame_HideNotify @0x43158 runs SM_StopSound,
 *  GameFrame_PlaytimePause(1) @0x42f98 (banks now-start @0x42fd4..0x42ff8) and
 *  GameFrame_TimerPause(1) @0x430c0; MiniGame_SetElementFunc @0x67d40 installs
 *  that pair and MiniGame_TimerPause @0x64ccc is never called from it, so the
 *  timed ctx clock that MiniGame_Timing_drawTimer @0x65d2c samples live
 *  (@0x660b0..0x660dc) counts every ms from the intro dismissal. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHost, pumpAt, drive } from './helpers/rop2-s13-r2-host.js';
import { KEY, POPUP } from '../src/game/rop2/minigames/index.js';

test('S13-R2-01: a background hide banks the visible interval since the last admitted frame (GameFrame_HideNotify @0x43158, PlaytimePause @0x42fd4..0x42ff8, Timing_drawTimer @0x660b0)', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  // Arm (1000), first admitted frame (1050), key latched before the intro
  // dismissal frame (1100), then one PLAY frame (1150) = the last visible sample.
  await drive(h, [[1000], [1050], [1060, KEY.OK], [1100], [1150]]);
  const mini = h.getMini();
  assert.equal(mini.state.popup, POPUP.PLAY, 'the intro was dismissed: the countdown runs');
  const duration = mini.state.timer.durationMs;
  const clockAtLastFrame = mini.clockMs;
  const playAtLastFrame = h.session.game.playTimeMs;

  h.setNow(1175); // hide 25 ms after the last frame sample
  h.onHide();
  const showAt = 1175 + 5000;
  h.setNow(showAt);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await pumpAt(h, showAt);
  await pumpAt(h, showAt + 50); // first resumed frame, 50 ms after the show
  const frameAt = showAt + 50;

  // The live clock is continuous except for nothing: now - start everywhere.
  assert.equal(h.getMini().clockMs - clockAtLastFrame, frameAt - 1150,
    'ctx clock = every ms from the last frame sample to the first resumed frame (tail + hidden gap + frame)');
  // Playtime is paused by the hide: only the visible tail (25) and the
  // post-show interval (50) are banked, never the 5000 ms hidden gap.
  assert.equal(h.session.game.playTimeMs - playAtLastFrame, 25 + 50,
    'PlaytimePause(1) banks now-start at the hide, including the 25 ms after the last frame');
  assert.ok(duration > 0);
});

test('S13-R2-01: the unsampled tail moves the countdown failure boundary (secs==0 -> SetPop(2) @0x65fb4..0x660a0)', async () => {
  const h = await makeHost(4);
  h.setNow(1000);
  await h.mount();
  await drive(h, [[1000], [1050], [1060, KEY.OK], [1100], [1150]]);
  const mini = h.getMini();
  const duration = mini.state.timer.durationMs;
  // The intro was dismissed by the frame at 1100: native elapsed = now - 1100.
  const showAt = 1100 + duration + 1 - 50; // the first resumed frame lands 1 ms past the deadline
  h.setNow(1175);
  h.onHide();
  h.setNow(showAt);
  h.onShow();
  // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
  await pumpAt(h, showAt);
  await pumpAt(h, showAt + 50);
  assert.equal(h.getMini().state.popup, POPUP.FAILURE,
    'elapsed (duration+1) reaches secs==0 on the first frame after the show, like the live-clock draw');
});
