/** S13-R2-06: MiniGame_ExitMiniGame @0x67ee8 pauses only the chapter clock
 *  (TimerPause(1) @0x67f24); GameFrame_PlaytimePause @0x42f98 has no MiniGame or
 *  LoadFrame caller (callers: EventMgr_Render, Show/HideNotify, GameFrame_KeyProc,
 *  GameFrame_Process, QuikSave_OnMsgOpen), so _lPlayTime (saved by
 *  GameData_SaveGame @0x41994) includes the result-dismissal frame. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHost, flush } from './helpers/rop2-s13-r2-host.js';
import { KEY, POPUP } from '../src/game/rop2/minigames/index.js';

test('S13-R2-06: the result-dismissal frame is banked into play time (ExitMiniGame @0x67ee8 pauses only the chapter; PlaytimePause @0x42f98 has no minigame caller)', async () => {
  const h = await makeHost(7);
  h.setNow(1000);
  await h.mount();
  const before = h.session.game.playTimeMs;
  // Frame 1: OK dismisses the intro (PLAY). Frame 2: CLR is a real
  // ExitMiniGame(0) (KeyProc @0x68124..0x6812c) and ends the element.
  h.key(KEY.OK);
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.getMini().state.popup, POPUP.PLAY);
  h.key(KEY.CLR);
  h.sandbox.rop2GameSlice(50);
  await flush();
  assert.equal(h.getMini(), null, 'the element ended on that frame');
  assert.equal(h.session.game.playTimeMs - before, 100,
    'both frames, the dismissal frame included, are continuous play time');
});
