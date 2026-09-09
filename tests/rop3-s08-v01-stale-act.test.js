/** S08-V01-STALE-ACT followup (r2-S08-review2): the System/MainFrame touch state
 *  is one slot across the popup-visible and popup-closed routes.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainFrame_PointPress @0x6e464 runs stuOnEvent(0x13,x,y) @0x6e494-@0x6e498
 *     for every press before the nBASE_PointPress callback.
 *   - stuOnEvent @0x8fc5c overwrites the live act on every press; the miss
 *     path @0x8fd58-@0x8fd74 stores act -1, replacing the previous act even
 *     when MainFrame_setTouchPoint @0x6e0f4 retains the first positive-x
 *     coordinates (@0x6e118-@0x6e120).
 *   - SysMenu_checkTouchPoint @0x55cf8 reads the current stu act @0x55d00;
 *     after keyboard acknowledgement leaves step 0, act -1 follows
 *     @0x55da0-@0x55dac to @0x55d94 and clears the touch without selecting.
 *
 *  The port kept the latched save point after keyboard acknowledgement while
 *  a later press went to the separate shell queue, so the stale act started a
 *  second save. Every subsequent press must supersede the retained point, a
 *  popup-open press drops the older shell act, and while a manual notice
 *  stands the save phase is the sole System touch consumer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { createRoP3QuickSaveMachine } from '../src/ui/rop3/quicksave3.js';
import { createSysSaveHost, bankPoint } from './helpers/rop3-sys-save-host.js';

test('S08-V01-STALE-ACT: a blank touch after Enter replaces act 15006; no second save', async () => {
  const h = createSysSaveHost();
  await h.complete();
  // DONE -> press the Save row (120,228) -> Enter -> press blank (1,150),
  // all before the next Render.
  await h.tap(120, 228);
  assert.deepEqual(h.state().point, { lx: 120, ly: 228, act: 15006 }, 'Save press latches act 15006');
  h.key('OK');
  assert.equal(h.state().step, 0, 'Enter acknowledges DONE (SysMenu_select @0x56814-@0x56820)');
  await h.tap(1, 150);
  const steps = [];
  for (let i = 0; i < 3; i += 1) steps.push((await h.frame()).step);
  assert.deepEqual(steps, [0, 0, 0], 'the later blank touch replaces act 15006 (stuOnEvent @0x8fd58-@0x8fd74)');
  assert.equal(h.state().writes, 1, 'a later blank touch must replace act 15006 and prevent the second save');
});

test('S08-V01-STALE-ACT: a popup-open press drops the older shell act (single consumption)', async () => {
  const h = createSysSaveHost();
  // Older press while no popup stands: the quit row (act 15008) on page 21.
  const [qx, qy] = bankPoint(h.layouts, 21, 15008);
  await h.tap(qx, qy);
  assert.equal(h.ctx.rop3ShellPendingTap?.act, 15008, 'setup: older shell act is queued');
  // The manual save opens (SysMenu_select row 1 @0x56824-@0x56838), then a
  // newer blank press latches while the notice stands.
  h.saves.requestQuickSave({ mode: 0 });
  await h.tap(1, 150);
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the latch supersedes the older shell act');
  const s = await h.frame();
  assert.equal(s.step, 2, 'the busy save still advances 3 -> 2');
  assert.equal(h.state().row, 1, 'no row dispatch: step 2 clears the touch (@0x55d94)');
  assert.equal(h.state().writes, 0);
});

test('S08-V01-STALE-ACT: an older shell act never dispatches while a manual notice stands', async () => {
  const h = createSysSaveHost();
  const [qx, qy] = bankPoint(h.layouts, 21, 15008);
  await h.tap(qx, qy);
  assert.equal(h.ctx.rop3ShellPendingTap?.act, 15008, 'setup: older shell act is queued');
  // Keyboard-opened save: no press latches, so the older act is still live —
  // the busy render clears it (SysMenu_checkTouchPoint @0x55d94), never dispatches it.
  h.saves.requestQuickSave({ mode: 0 });
  const s = await h.frame();
  assert.equal(s.step, 2, 'SysMenu_ProcessSave still advances 3 -> 2');
  assert.equal(h.state().row, 1, 'the older shell act is cleared, not dispatched');
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the stale slot is consumed once');
});

test('S08-V01-STALE-ACT: supersedePendingTouch voids the retained point (machine unit)', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: { saveRun: () => { writes.push('run'); return true; } },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: 1,
  });
  assert.equal(typeof machine.supersedePendingTouch, 'function', 'the machine voids a superseded touch');
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave();
  machine.advanceSave();
  assert.equal(machine.saveStep, 1);
  machine.tap(120, 228, 15006);
  assert.equal(machine.pendingTouch, true);
  machine.handleKey('OK');
  assert.equal(machine.saveStep, 0);
  // A newer press supersedes the retained point (stuOnEvent overwrites the
  // live act @0x8fc5c); the newer press dispatches through the shell slot.
  const r = machine.supersedePendingTouch();
  assert.equal(r.superseded, true);
  assert.equal(machine.pendingTouch, false, 'the superseded snapshot must never dispatch');
  assert.equal(machine.pendingPoint, null);
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();
  assert.equal(writes.length, 1, 'no second save from the superseded point');
});
