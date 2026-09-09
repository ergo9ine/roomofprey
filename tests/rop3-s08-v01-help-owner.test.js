/** S08-V01 followup (r2-S08-review2): after the System row opens Help, the Help
 *  element owns touch and save processing — the manual save stops.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_select row 2 @0x567b8 calls HelpMenu_OnMsgOpen(1) @0x52cdc and
 *     changeGmUiState(7) @0x567c8 without resetting the save step.
 *   - HelpMenu_OnMsgOpen(1) installs the Help callbacks through
 *     MainFrame_ElementAt @0x52d48 and selects stu page 0x17 @0x52d78-@0x52d84.
 *   - HelpMenu_Render @0x56d30 never calls SysMenu_ProcessSave; its tail
 *     @0x56efc consumes touch in HelpMenu_checkTouchPoint @0x528d0, which
 *     stores the page @0x52968 and calls HelpMenu_setText @0x5296c.
 *   - SysMenu_Render @0x5700c runs SysMenu_ProcessSave @0x5703c and the touch
 *     check @0x571b0 only while the System list owns the frame.
 *
 *  The port kept routing taps into the save machine after Help opened (the
 *  next Help tap re-dispatched System OK and restarted Help) and kept
 *  advancing a busy save behind Help (extra write). This test drives the real
 *  tap router, keyboard branch, dispatch callback and pump save phase.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createSysSaveHost, bankPoint } from './helpers/rop3-sys-save-host.js';

test('S08-V01: a Help page tap after a completed save reaches HelpMenu (page 1), not System OK', async () => {
  const h = createSysSaveHost();
  await h.complete();
  h.key('down');
  assert.equal(h.state().row, 2, 'DOWN moves the System cursor to Help');
  // Any in-screen tap at step 1 injects OK for the current row (SysMenu_select(2) @0x567b8).
  await h.tap(1, 150);
  await h.frame();
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'DONE tap dispatches the current Help row');
  assert.equal(opened.step, 1, 'the native save word stays 1 (SysMenu_select never clears it)');
  // Settle the Help sheet after its opening animation (HelpMenu_Render paper gate @0x56d84).
  h.paper.paperMot = 14;
  // The shipped page-2 tab on td/T_D_GM page 23 (act 15008 -> Help page 1 @0x52968).
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  const after = await h.frame();
  assert.equal(after.page, 1, 'Help page-2 tap after save must reach HelpMenu, not restart Help');
  assert.equal(after.step, 1, 'no save processing runs while Help owns the frame');
  assert.equal(after.writes, 1, 'no extra write behind Help');
});

test('S08-V01: a save interrupted by Help at step 3 stays at step 3 with zero writes', async () => {
  const h = createSysSaveHost();
  h.saves.requestQuickSave({ mode: 0 });
  assert.equal(h.state().step, 3, 'setup: busy save at step 3');
  // DOWN then OK opens Help before the first saving render (SysMenu_select(2) @0x567b8).
  h.key('down');
  h.key('OK');
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'OK on the Help row opens Help even mid-save');
  assert.equal(opened.step, 3, 'the busy save word is preserved, not dismissed');
  h.paper.paperMot = 14;
  const steps = [];
  for (let i = 0; i < 2; i += 1) steps.push((await h.frame()).step);
  assert.deepEqual(steps, [3, 3], 'SysMenu_ProcessSave must stop while Help owns Render');
  assert.equal(h.state().writes, 0, 'SysMenu save processing must stop while Help owns Render');
});

test('S08-V01: a Help tab pressed during the opening animation survives to the settled render', async () => {
  const h = createSysSaveHost();
  await h.complete();
  h.key('down');
  // Any in-screen tap at step 1 injects OK for the current row (SysMenu_select(2) @0x567b8).
  await h.tap(1, 150);
  await h.frame();
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'setup: Help installed');
  assert.equal(opened.paper, 10, 'setup: HelpMenu_OnMsgOpen(1) starts paper 0xa (@0x52d08)');
  // Press the shipped page-2 tab at (68,198) while the Help paper is still
  // opening. MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 stores the
  // act BEFORE HelpMenu_Render; that Render returns at 0x56d90 (paper != 0xe)
  // without touching the act, and only the settled tail consumes it
  // (stuExistActCode @0x56ee8 + HelpMenu_checkTouchPoint @0x56efc).
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  assert.equal(h.state().page, 0, 'the moving render must not consume the tab press');
  let s = await h.frame();
  assert.equal(s.page, 0, 'HelpMenu_Render @0x56d80 returns before its touch check while paper is 0xa');
  assert.equal(s.step, 1, 'the frozen save word stays 1 (SysMenu_Render does not run behind Help)');
  assert.equal(s.writes, 1, 'no save processing while Help owns the frame');
  h.paper.paperMot = 14; // the opening animation settles (HelpMenu_Render gate @0x56d84)
  s = await h.frame();
  assert.equal(s.page, 1, 'the first settled render stores page 1 (@0x52968) and calls setText (@0x5296c)');
  assert.equal(s.step, 1, 'HelpMenu_Render never runs SysMenu_ProcessSave');
  assert.equal(s.writes, 1, 'the retained tab press must not restart the save');
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the act is consumed once');
});

test('S08-V01: a Help tab pressed during the opening animation survives without a save notice', async () => {
  // The same Help element owns touch when the player opens it from a fresh
  // System list (no manual save notice): the press still goes through
  // MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 and waits for
  // HelpMenu_Render's settled gate @0x56d84/@0x56efc.
  const h = createSysSaveHost();
  h.key('down');
  const [rx, ry] = bankPoint(h.layouts, 21, 15007); // Help row on the System page
  await h.tap(rx, ry);
  await h.frame();
  assert.equal(h.state().sub, 'help', 'setup: the Help row opens the Help element');
  assert.equal(h.state().paper, 10, 'setup: HelpMenu_OnMsgOpen(1) starts paper 0xa (@0x52d08)');
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  assert.equal(h.state().page, 0, 'the moving render must not consume the tab press');
  h.paper.paperMot = 14;
  const s = await h.frame();
  assert.equal(s.page, 1, 'the settled render consumes the retained tab act');
  assert.equal(s.step, 0, 'no save machine runs in this route');
  assert.equal(s.writes, 0);
});
