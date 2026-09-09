/** S08-08: the DSP timeout keeps one more connecting frame.
 *
 *  Native Network_checkConnTime 0x7fca0 compares the elapsed low word with
 *  50000 using `bls` (strict `>` at 0x7fd14..0x7fd20) and, past it, closes DSP
 *  and installs state 43 (0x7fcec..0x7fcfc). NetMenu_Render 0x81808's state-34
 *  arm enters 0x81b78 and calls that check at 0x81b7c, then keeps drawing the
 *  connecting graphic and seven progress cells at 0x81b80..0x81c60 even though
 *  the check already installed 43. The failure notice (T_SKL16) is drawn by the
 *  following render. The port advanced the state before building the frame's
 *  draw calls, so the first post-deadline frame was already the failure screen.
 *
 *  Drives the REAL front adapter (createRoP3FrontAdapter): normal state 34 with
 *  an armed connection timer, then its frame()/describe() pair.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3FrontAdapter } from '../src/ui/rop3/index.js';

function makeNet(clockRef) {
  const adapter = createRoP3FrontAdapter({
    publish() {},
    now: () => clockRef.t,
    content: () => ({ textBanks: {} }),
    session: {
      frontPaper: () => ({ paperMot: 0x11, changePaperState() {} }),
      frontMainSel: () => 0,
    },
  }, { net: { setOutcomeSink() {}, requestCommon() {}, requestRank() {}, requestPurchase() {} } });
  adapter.mount();
  // Network_Connect (proto 7) arms the 64-bit timer (@0x7fe78); re-entering
  // the DSP state 34 keeps that armed timer, as after DSP_Connect.
  adapter.enterNet({ conn: 7, init: 0, state: 34, connect: 7 });
  adapter.enterNet({ conn: 7, init: 0, state: 34 });
  return adapter;
}

const env = { paperMot: 0x11, lcd: { CX: 120, CY: 200, W: 240, H: 400 }, maxFrame: () => 0, frameNo: 0, text: () => '' };
const progress = (calls) => calls.filter((c) => c[0] === 'DM_FillRectRGB').length;
const failure = (calls) => calls.some((c) => c.includes('T6:16'));

test('the first render past 50000 ms still draws the connecting screen', () => {
  const clock = { t: 1000 };
  const adapter = makeNet(clock);
  assert.equal(adapter.status().netState, 34);

  clock.t += 50000; // exactly 50000: strict > keeps the connecting state
  const atEdge = adapter.frame().describe(env);
  assert.equal(adapter.status().netState, 34);
  assert.equal(progress(atEdge), 7);

  clock.t += 1; // 50001: the check installs 43 during this render
  const timedOut = adapter.frame().describe(env);
  assert.equal(adapter.status().netState, 43, 'Network_checkConnTime installed 43');
  assert.equal(progress(timedOut), 7, 'state 34 still paints its seven progress cells');
  assert.equal(failure(timedOut), false, 'T_SKL16 waits for the next render');

  const next = adapter.frame().describe(env);
  assert.equal(progress(next), 0);
  assert.equal(failure(next), true, 'the failure notice paints on the following render');
});
