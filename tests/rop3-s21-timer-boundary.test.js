import test from 'node:test';
import assert from 'node:assert/strict';
import { scheduledHost } from './helpers/rop3-s21-host.js';

test('production show arms 10 ms on the rAF clock and delivers at the first strictly eligible poll', async () => {
  // MainFrame_ShowNotify @0x6e5c4 -> MyTimer_setTimer @0x7e9ec:
  // mov r2,#10 @0x7ea1c; MC_knlStartTimer @0x7ea2c. timerLoop
  // @0x9a810 adds 10, then @0x9a8f8 dispatches only on strict bhi.
  const h = await scheduledHost();
  assert.equal(h.boot.session._hostPumpDeadline, 1010);
  assert.equal(h.c.rop3FramePeriodMs, 50);
  await h.pump(1000);
  assert.deepEqual(h.callbacks, [], 'now+10 == deadline is not due');
  await h.pump(1000 + 1000 / 60);
  assert.deepEqual(h.callbacks, [1000 + 1000 / 60], 'first visible poll after show delivers');
  h.c.rop3OnAppHide();
  h.setTime(20000);
  h.c.rop3OnAppShow();
  assert.equal(h.boot.session._hostPumpDeadline, 20010);
  await h.pump(20000 + 1000 / 60);
  assert.equal(h.callbacks.at(-1), 20000 + 1000 / 60, 'resume uses the same clock and immediate boundary arm');
});

test('an unarmed extracted pump uses the 10 ms arm from this poll, independent of the previous poll', async () => {
  // MyTimer_setTimer @0x7ea1c uses 10, never the default frame period.
  // Production start/show always arm explicitly; this covers only the pump's
  // defensive unarmed fallback used by extraction fixtures, not a game state.
  const h = await scheduledHost({ arm: false });
  await h.pump(1250);
  assert.equal(h.boot.session._hostPumpDeadline, 1260,
    'unarmed fallback uses current time + 10 rather than previous poll + period');
  assert.deepEqual(h.callbacks, [], 'strict boundary arm does not invent an overdue callback');
  await h.pump(1260);
  assert.deepEqual(h.callbacks, [1260]);
});
