/** S14-03: pack-3 minigame key releases must be immediate.
 *
 * MainFrame_KeyReleased @0x6dab0 (0x6dabc-0x6dad0) loads the installed
 * nBASE_KeyReleased and invokes it directly; MiniGame_SetElementFunc
 * @0x7d3e0-0x7d3f0 installs MiniGame_KeyReleased @0x78ce8, whose body at
 * 0x78d08-0x78d18 clears _lMouseCTime and writes -9999 to _iKeyCode at the
 * event. Nothing defers the release to MiniGame_Render / KeyProc @0x7d774.
 *
 * The harness executes the REAL rop3MiniStep extracted from src/app.js and
 * the real minigame reducers.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/game/rop3/minigames/index.js';
import { hostContext, loadFunctions } from './helpers/host-input-source.js';

function fixture(slot) {
  const context = hostContext(3, {
    rop3Mini: { slot, state: M.createMiniGame(slot, { nowMs: 0 }), art: {}, clockMs: 0, loading: false },
    ROP3_MG_KEY: M.KEY,
    rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniTouch: M.miniTouch, rop3MiniFrame: M.miniFrame, rop3MiniTextFn: () => '',
    rop3Session: { minigameBankClock() {}, pauseRoP3Timers() {} }, rop3Host: { audio: { handle() {} } },
    publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
  });
  loadFunctions(context, ['rop3MiniStep']);
  const tick = () => {
    context.rop3Mini.clockMs += 50;
    context.rop3MiniStep({ type: 'tick', nowMs: context.rop3Mini.clockMs, wallMs: 50 });
  };
  return { context, tick };
}

test('[S14-03] a key released between frames is cleared before MiniGame_KeyProc', () => {
  // slot 10 Grasp (RIGHT moves the cursor 0->1), slot 14 Ana (RIGHT moves 0->5):
  // ARM callback replay with RIGHT down at 1110 ms, UP at 1120 ms and a frame
  // at 1150 ms keeps cursor 0 for both families.
  for (const slot of [10, 14]) {
    const { context, tick } = fixture(slot);
    assert.equal(context.rop3Mini.state.cursor, 0, `slot ${slot}: initial cursor`);
    context.rop3MiniStep({ type: 'key', key: M.KEY.RIGHT });
    context.rop3MiniStep({ type: 'keyup', key: M.KEY.RIGHT });
    assert.equal(context.rop3Mini.state.keyCode, M.NOKEY, `slot ${slot}: _iKeyCode cleared at the UP`);
    tick();
    assert.equal(context.rop3Mini.state.cursor, 0, `slot ${slot}: RIGHT down+up between frames never moves the cursor`);
    assert.equal(context.rop3Mini.state.keyCode, M.NOKEY, `slot ${slot}: _iKeyCode stays NOKEY`);
  }
});

test('[S14-03] a held key still reaches the frame it is held across', () => {
  const { context, tick } = fixture(10);
  context.rop3MiniStep({ type: 'key', key: M.KEY.RIGHT });
  tick();
  assert.equal(context.rop3Mini.state.cursor, 1, 'RIGHT held across the frame moves the Grasp cursor');
  context.rop3MiniStep({ type: 'keyup', key: M.KEY.RIGHT });
  assert.equal(context.rop3Mini.state.keyCode, M.NOKEY, 'the later UP clears the latch');
});
