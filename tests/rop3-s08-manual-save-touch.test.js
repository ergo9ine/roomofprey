/**
 * Surface S08 Round 2 — S08-V01:
 *   A tap on a completed manual-save notice (SAVE_STEP.DONE) must be queued as a
 *   pending touch and consumed at the render tail (SysMenu_Render -> SysMenu_checkTouchPoint),
 *   rather than clearing the notice synchronously.
 *   If Enter/OK arrives before the next render, Enter acknowledges the DONE notice
 *   and clears step 1 to 0; the subsequent render sees no active DONE notice and
 *   clears the pending point without starting a second save.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - MainFrame_setTouchPoint @0x6e0f4: 0x6e118..0x6e130 stores the pending touch
 *     coordinates without dispatching a key event.
 *   - SysMenu_Render @0x5700c:
 *       0x5703c: bl SysMenu_ProcessSave @0x531e8 (advances save at render start)
 *       0x571b0: b SysMenu_checkTouchPoint @0x55cf8 (tail-calls touch check after draw)
 *   - SysMenu_checkTouchPoint @0x55cf8:
 *       0x55d20: cmp r0, #1 (_iSaveStep == 1 / SAVE_STEP.DONE)
 *       0x55dd0..0x55e18: when _iSaveStep == 1, tests pending point and injects OK (-5)
 *       via MainFrame_KeyPressed, clearing the point.
 *       At step 0, a point with act == -1 is cleared via MainFrame_initTouchPoint @0x6e1d8.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP3QuickSaveMachine, SAVE_STATE, SAVE_STEP } from '../src/ui/rop3/quicksave3.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-V01 native ELF words: SysMenu_Render processes save then checks touch; step 1 injects OK', () => {
  // SysMenu_Render @0x5700c
  assert.equal(branchTarget(0x5703c), 0x531e8, '0x5703c: bl SysMenu_ProcessSave');
  assert.equal(branchTarget(0x571b0), 0x55cf8, '0x571b0: b SysMenu_checkTouchPoint');

  // SysMenu_checkTouchPoint @0x55cf8: tests _iSaveStep == 1
  assert.equal(u32(0x55d20), 0xe3500001, '0x55d20: cmp r0, #1 (step == 1)');

  // MainFrame_setTouchPoint @0x6e0f4 does not call KeyPressed
  // SysMenu_checkTouchPoint @0x55e18 injects OK (-5)
  assert.equal(branchTarget(0x55e18), 0x6da88, '0x55e18: bl MainFrame_KeyPressed');
});

test('S08-V01: manual-save notice queues tap until render tail; pre-render Enter yields exactly one write', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
  });

  // Start manual save (mode 0)
  const startRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(startRes.ok, true, 'manual save started');
  assert.equal(machine.saveStep, SAVE_STEP.BUSY, 'initial step is BUSY (3)');

  // Advance through frames to completion
  machine.advanceSave(); // step 3 -> 2
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS, 'step is PROCESS (2)');
  machine.advanceSave(); // step 2 -> 1 (writes)
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'step is DONE (1)');
  assert.equal(writes.length, 1, 'first save written');

  // Tap on the completed notice BEFORE next render
  const tapRes = machine.tap();

  // 1. The tap must NOT clear the notice synchronously: step must remain DONE (1)
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'step must remain DONE (1) after tap');
  assert.equal(machine.pendingTouch, true, 'pendingTouch must be true after manual DONE tap');
  assert.equal(tapRes.deferred, true, 'tap result must indicate deferred touch');

  // 2. An Enter/OK key arrives before the next render: Enter acknowledges the DONE notice
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true, 'Enter closes the DONE notice');
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'saveStep reset to IDLE (0)');

  // 3. Now the next render runs (consumePendingTouch)
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.closed, false, 'consumePendingTouch at step 0 does nothing');
  assert.equal(machine.pendingTouch, false, 'pendingTouch cleared by render');

  // 4. Simulate three more render frames: writer must still have run exactly ONCE
  machine.advanceSave();
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();

  assert.equal(writes.length, 1, 'exactly one save must have been performed');
});

test('S08-V01: tap Save row at (120, 228) (act 15006), then Enter before Render: retains point and performs second save', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: 1, // SysMenu cursor on Save row
  });

  // Start manual save (mode 0) and advance to DONE (step 1)
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave(); // 3 -> 2
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);
  assert.equal(writes.length, 1);

  // Player taps Save row at (120, 228) (act 15006 in td/T_D_GM page 21)
  const tapRes = machine.tap(120, 228, 15006);
  assert.equal(tapRes.deferred, true, 'tap is deferred');
  assert.equal(machine.pendingTouch, true, 'pendingTouch is set');
  assert.deepEqual(machine.pendingPoint, { lx: 120, ly: 228, act: 15006 }, 'pendingPoint retained');

  // Enter/OK key arrives before render: native keyboard acknowledgement (0x56814..0x56820)
  // clears _iSaveStep to 0, but leaves the pending point intact at MainFrame/System scope.
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'saveStep cleared to 0 by keyboard');
  assert.equal(machine.pendingTouch, true, 'pendingTouch retained across keyboard Enter');
  assert.deepEqual(machine.pendingPoint, { lx: 120, ly: 228, act: 15006 });

  // Next render: SysMenu_Render tail runs SysMenu_checkTouchPoint @0x55cf8 at step 0.
  // Act 15006 on row 1 re-triggers SysMenu_select(1), starting a second save.
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.restarted, true, 'step-0 act 15006 on Save row restarts save');
  assert.equal(machine.saveStep, SAVE_STEP.BUSY, 'saveStep transitioned back to BUSY (3)');
  assert.equal(machine.pendingTouch, false, 'pendingTouch consumed by render');

  // Next two frames advance the second save to completion: steps [3, 2, 1]
  machine.advanceSave(); // 3 -> 2
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS);
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);

  // Total writes must be 2
  assert.equal(writes.length, 2, 'second save was written after pending point was re-evaluated');
});

test('S08-V01: completed manual save, cursor moved to Help (row 2), blank tap before render opens Help leaving step 1', () => {
  const writes = [];
  const dispatched = [];
  let currentCursor = 1;
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: () => currentCursor,
    onDispatchKey: ({ key, point, step }) => {
      dispatched.push({ key, point, step, cursor: currentCursor });
      if (step === 1 && currentCursor === 2) {
        // Native SysMenu_select(2) calls HelpMenu_OnMsgOpen(1), setting UI state to 7
        // without altering _iSaveStep (step 1 remains active).
        return { helpOpened: true };
      }
      return undefined;
    },
  });

  // Complete manual save
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave(); // 3 -> 2
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);
  assert.equal(writes.length, 1);

  // Cursor moves DOWN to Help (row 2)
  currentCursor = 2;

  // Blank tap at (1, 150) before render
  const tapRes = machine.tap(1, 150, -1);
  assert.equal(tapRes.deferred, true);
  assert.equal(machine.pendingTouch, true);

  // Render tail runs: SysMenu_checkTouchPoint @0x55dd0..0x55e18 injects -5 (OK)
  // to MainFrame_KeyPressed, which dispatches to the CURRENT row (row 2 = Help).
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.helpOpened, true, 'Help opened by step-1 OK injection to current row');
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'saveStep remains at DONE (1)');
  assert.equal(machine.pendingTouch, false, 'pendingTouch consumed by render');
  assert.equal(dispatched.length, 1);
  assert.deepEqual(dispatched[0], { key: 'OK', point: { lx: 1, ly: 150, act: -1 }, step: 1, cursor: 2 });
  assert.equal(writes.length, 1, 'no extra write');
});
