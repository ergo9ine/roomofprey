/** S18 round 2: a shown timed choice confirms only on the next draw, and the
 *  visible timeout fade uses the live MainFrame parity.
 *
 * Native: EventMgr_drawSTimer @0x48d64 is the ONLY auto-confirm site; its
 * closePhase==0 gate is @0x48e88-@0x48ea4 and it runs inside EventMgr_Render.
 * MainFrame_GameShowNotifySM @0x6e534 (installed by EventMgr_OnMsgEvent
 * @0x41fb4) only calls SM_PlayBg(1) and reads no clock. EventMgr_drawSelect
 * @0x493f8-@0x4941c advances the close phase on the live MainFrame counter's
 * parity, not a selection-local frame counter.
 *
 * The tests drive the real VM functions the host calls: advanceSelectTimer
 * (the show seam) and advanceGameTime (the EventMgr draw).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

function selectSession() {
  // op90 [secs=10][style=1][prompt=1][row1=2][row2=3][group=0]
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 7, hex: '5a0a0101020300' }] },
    strings: { count: 1, entries: [{ id: 1, text: '어떻게 할까?' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.moveSelectCursor(-s.select.selected);
  s.advanceGameTime(50); // first drawSelect resumes STimer
  return s;
}

test('S18-05: a hidden show banks the wall interval but never confirms the expired choice', () => {
  const s = selectSession();
  s.select.timerElapsedMs = 9900; // 100 ms remaining
  s.select.closePhase = 0;
  s.select.confirmed = false;
  // MainFrame_GameShowNotifySM @0x6e534: SM_PlayBg(1) only.
  assert.equal(s.advanceSelectTimer(200), null, 'the show callback returns without a timeout');
  assert.equal(s.select.timerElapsedMs, 10100, 'the hidden wall interval stays part of the running STimer');
  assert.equal(s.select.confirmed, false, 'no drawSTimer ran, so no choice is committed');
  assert.equal(s.select.closePhase, 0, 'the show callback does not invent a fade phase');
  // The next EventMgr_drawSTimer @0x48e88 (closePhase 0) confirms.
  s._mainFrameCount = 0;
  assert.equal(s.advanceGameTime(0), 'timeout');
  assert.equal(s.select.confirmed, true);
  assert.equal(s.select.closePhase, 2, 'even MainFrame steps the fade 1 -> 2 on that draw');
});

test('S18-05: the visible timeout fade follows MainFrame parity, not the local select frame count', () => {
  // MainFrame even (2), selection-local counter odd (1): native steps to 2.
  const even = selectSession();
  even.select.timerElapsedMs = 10000;
  even.select.closePhase = 0;
  even._mainFrameCount = 2;
  even.gameFrameCount = 0; // advanceGameTime's local increment makes this 1 (odd): the opposite parity
  assert.equal(even.advanceGameTime(0), 'timeout');
  assert.equal(even.select.closePhase, 2, 'drawSelect @0x493f8 reads MainFrame_Get = 2 (even)');

  // MainFrame odd (1), selection-local counter even (2): native stays at 1.
  const odd = selectSession();
  odd.select.timerElapsedMs = 10000;
  odd.select.closePhase = 0;
  odd._mainFrameCount = 1;
  odd.gameFrameCount = 1; // advanceGameTime's local increment makes this 2 (even): the opposite parity
  assert.equal(odd.advanceGameTime(0), 'timeout');
  assert.equal(odd.select.closePhase, 1, 'drawSelect @0x493f8 reads MainFrame_Get = 1 (odd)');
});
