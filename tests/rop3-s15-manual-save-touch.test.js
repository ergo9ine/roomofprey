/** S15-07 — a tap during the busy manual-save notice is retained until the
 *  render that completes it.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_Render @0x5700c calls SysMenu_ProcessSave @0x5703c BEFORE the
 *     pending-touch test at 0x57190-0x571b0.
 *   - MainFrame_setTouchPoint @0x6e0f4 (installed by stuSetPage through
 *     MainFrame_ElementPointXY) stores the first pending x/y at 0x6e124 /
 *     0x6e130.
 *   - SysMenu_checkTouchPoint @0x55cf8 accepts the full-screen touch only at
 *     step 1 (@0x55d20, rect @0x55dd0-0x55e10, key -5 @0x55e14); SysMenu_select
 *     then closes the step-1 notice (@0x56814-@0x56820). At steps 3/2 the
 *     pending touch is not consumed.
 *  The port routed the tap straight to saves.handleKey('OK'), which the busy
 *  machine swallowed; the machine now latches the manual-save tap and applies it
 *  in the same render tick that ProcessSave advances to step 1. The scripted
 *  QuickSave keeps its immediate QuickSave_checkTouchPoint @0x52444 behaviour.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { SAVE_STEP } from '../src/ui/rop3/quicksave3.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

/** The exact `else if (rop3Host.saves.quickSavePopup)` branch of
 *  routeRoP3LogicalTap (the real product tap route). */
function tapBranchSource() {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const nodes = [];
  const walk = (n) => {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  };
  walk(ast);
  const tapFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'routeRoP3LogicalTap');
  assert.ok(tapFn, 'routeRoP3LogicalTap found in app.js');
  // The in-game tap branch is the one guarded by the SysMenu owner test
  // (manual state 0 outside System falls through to the active tab).
  const branch = nodes.find((n) => n.type === 'IfStatement' && n.range[0] > tapFn.range[0]
    && n.range[1] < tapFn.range[1] && SOURCE.slice(...n.test.range).startsWith('rop3Host.saves.quickSavePopup')
    && SOURCE.slice(...n.consequent.range).includes('sysSubLeafOwnsTap'));
  assert.ok(branch, 'quickSavePopup tap branch found in app.js');
  return SOURCE.slice(...branch.consequent.range);
}
const TAP_BRANCH = tapBranchSource();

function pumpAndMenuSource() {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const nodes = [];
  const walk = (n) => {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  };
  walk(ast);
  const pumpFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'rop3Pump');
  assert.ok(pumpFn, 'rop3Pump found in app.js');
  const carryIf = nodes.find((n) => n.type === 'IfStatement'
    && n.range[0] > pumpFn.range[0] && n.range[1] < pumpFn.range[1]
    && (SOURCE.slice(...n.test.range) === 'rop3PumpCarry >= rop3FramePeriodMs'
      || SOURCE.slice(...n.test.range) === 'mainFrameDue'
      // timerCB @0x7ea48 delivers one Process while the previous callback is
      // still in flight, so the due test is mainFrameDue && !callbackPending.
      || SOURCE.slice(...n.test.range) === 'mainFrameDue && !callbackPending'));
  assert.ok(carryIf, 'rop3Pump carry branch found in app.js');

  const menuSliceFn = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'rop3GameMenuSlice');
  assert.ok(menuSliceFn, 'rop3GameMenuSlice found in app.js');

  return {
    pumpSlice: SOURCE.slice(...carryIf.consequent.range),
    menuSlice: SOURCE.slice(...menuSliceFn.range),
  };
}

function harness() {
  const data = {};
  const storage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
  const adapter = createRoP3SavesAdapter({
    storage,
    content: () => SHELL,
    publish: () => {},
    session: {
      isNoSave: () => false,
      pauseRoP3Timers() {},
      incSaveCnt() {},
      foldPlaytimeForSave() {},
      saveGameState: () => ({ game: {}, profile: {}, item: { itemSlots: [] } }),
      saveProfileState: () => ({}),
    },
  });
  return { adapter };
}

function runTapBranch(adapter) {
  let published = 0;
  const ctx = vm.createContext({
    rop3Host: { saves: adapter },
    publishRoP3VmState() { published += 1; },
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  });
  vm.runInContext(TAP_BRANCH, ctx);
  return { verdict: ctx.verdict, published };
}

test('S15-07 an early busy manual-save tap is cleared by the busy render and leaves the done notice open', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer', 'steps 3/2 defer the manual touch');
  assert.equal(adapter.quickSave.pendingTouch, true, 'MainFrame_setTouchPoint retained the point');
  assert.ok(adapter.quickSavePopup, 'the busy notice is still up');
  assert.equal(adapter.quickSave.writeCount, 0);
  // Render 1: SysMenu_ProcessSave 3 -> 2, then checkTouchPoint @0x55d94 -> MainFrame_initTouchPoint @0x6e1d8 clears coordinates.
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  assert.equal(adapter.quickSave.pendingTouch, false, 'MainFrame_initTouchPoint @0x6e1d8 cleared the early touch');
  assert.ok(adapter.quickSavePopup);
  // Render 2: ProcessSave writes + sets step 1; early touch was cleared so done notice stays open.
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.ok(adapter.quickSavePopup, 'the completed notice stays open after an early step-3 tap');
  assert.equal(adapter.quickSave.writeCount, 1, 'exactly one write');
});

test('S15-07 a late manual-save tap during step 2 closes when reaching done', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); // 3 -> 2
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.quickSave.pendingTouch, true);
  adapter.tick(50); // 2 -> 1, then checkTouchPoint closes
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE);
  assert.equal(adapter.quickSavePopup, null, 'late step-2 tap closed on the completing render');
  assert.equal(adapter.quickSave.writeCount, 1, 'exactly one write');
});

test('S15-07 / S08-V01 a tap on the completed manual notice queues touch and closes on render', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  adapter.tick(50); adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.notEqual(adapter.quickSavePopup, null, 'manual save DONE notice stays open until Render consumes pending touch');
  adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE);
  assert.equal(adapter.quickSavePopup, null, 'Render consumes pending touch and closes the DONE notice');
});

test('S15-07 the scripted QuickSave keeps its immediate swallow (no deferred touch)', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12, arg: 0x50 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);
  const tap = runTapBranch(adapter);
  assert.equal(tap.verdict, 'quicksave:ok-hold:3', 'QuickSave_checkTouchPoint @0x52444 -> -5, swallowed at step 3');
  assert.equal(adapter.quickSave.pendingTouch, false, 'the scripted save never latches the touch');
  adapter.tick(50); adapter.tick(50);
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.equal(adapter.quickSave.writeCount, 1);
  assert.ok(adapter.quickSavePopup, 'the scripted done notice waits for its own key/tap');
  const close = runTapBranch(adapter);
  assert.equal(close.verdict, 'quicksave:ok-close');
});

test('S15-07 a key during the busy notice is still swallowed (no pending touch)', () => {
  const { adapter } = harness();
  adapter.requestQuickSave({ mode: 0 });
  const r = adapter.handleKey('OK');
  assert.deepEqual({ consumed: r.consumed, closed: r.closed, step: r.step }, { consumed: true, closed: false, step: SAVE_STEP.BUSY });
  assert.equal(adapter.quickSave.pendingTouch, false);
});

test('S15-07 host frame pump advances before system-menu paint and consumes touch after it', async () => {
  const { pumpSlice, menuSlice } = pumpAndMenuSource();
  const { adapter } = harness();
  const savingText = SHELL.textBanks['t/T_SYS'].entries[0x10];
  const savedText = SHELL.textBanks['t/T_SYS'].entries[0x11];
  const paintedLeaves = [];
  const sandbox = {
    rop3Host: { saves: adapter },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Shell: {
      menu: { ui: {}, paper: {}, tab: { tabIndex: 1 }, snapshot: {} },
      leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 } },
    },
    rop3GameMenuBusy: false,
    rop3ShellText: (bank, id) => SHELL.textBanks[bank]?.entries?.[id] ?? `txt:${id}`,
    rop3: {
      paintGameMenuFrame: async (opts) => {
        paintedLeaves.push(opts.leaf ? JSON.parse(JSON.stringify(opts.leaf)) : null);
        return Promise.resolve();
      },
    },
    rop3PlaytimeSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3GameSlice: async () => {},
    rop3FramePeriodMs: 50,
    rop3PumpCarry: 50,
    rop3PlayWallPendingMs: 50,
    publishRoP3VmState: () => {},
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(menuSlice, ctx);

  async function stepFrame() {
    sandbox.rop3PumpCarry = 50;
    sandbox.rop3GameMenuBusy = false;
    vm.runInContext(pumpSlice, ctx);
    await new Promise((r) => setTimeout(r, 0));
  }

  // 1. Start manual save: request mode 0 opens busy popup (step 3)
  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.saveStep, SAVE_STEP.BUSY);

  // Frame 1: advanceSave advances 3 -> 2 (saving); rop3GameMenuSlice paints saving text
  await stepFrame();
  assert.equal(adapter.saveStep, SAVE_STEP.PROCESS);
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savingText);

  // Player taps late during step 2
  vm.runInContext(TAP_BRANCH, ctx);
  assert.equal(sandbox.verdict, 'quicksave:ok-defer');
  assert.equal(adapter.quickSave.pendingTouch, true);

  // Frame 2: SysMenu_Render @0x5700c rule:
  // SysMenu_ProcessSave advances 2 -> 1 ('저장완료'), THEN rop3GameMenuSlice draws '저장완료',
  // and ONLY THEN SysMenu_checkTouchPoint consumes pending touch to close the popup.
  await stepFrame();
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savedText,
    'completing frame MUST paint 저장완료 before late touch closes it');
  assert.equal(adapter.saveStep, SAVE_STEP.IDLE, 'late touch closed the popup after paint');
  assert.equal(adapter.quickSavePopup, null);

  // Frame 3: popup is now closed, saving is null
  await stepFrame();
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving, null);
});

test('S15-07 without touch, completion message appears on the completing frame without delay', async () => {
  const { pumpSlice, menuSlice } = pumpAndMenuSource();
  const { adapter } = harness();
  const savingText = SHELL.textBanks['t/T_SYS'].entries[0x10];
  const savedText = SHELL.textBanks['t/T_SYS'].entries[0x11];
  const paintedLeaves = [];
  const sandbox = {
    rop3Host: { saves: adapter },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3Shell: {
      menu: { ui: {}, paper: {}, tab: { tabIndex: 1 }, snapshot: {} },
      leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 } },
    },
    rop3GameMenuBusy: false,
    rop3ShellText: (bank, id) => SHELL.textBanks[bank]?.entries?.[id] ?? `txt:${id}`,
    rop3: {
      paintGameMenuFrame: async (opts) => {
        paintedLeaves.push(opts.leaf ? JSON.parse(JSON.stringify(opts.leaf)) : null);
        return Promise.resolve();
      },
    },
    rop3PlaytimeSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3GameSlice: async () => {},
    rop3FramePeriodMs: 50,
    rop3PumpCarry: 50,
    rop3PlayWallPendingMs: 50,
    publishRoP3VmState: () => {},
    verdict: null,
    lx: 120,
    ly: 200,
    now: 1000,
    ts: 1000,
    frameStart: 1000,
    pumpState: { _hostPumpDeadline: 0 },
    rop3SyncElementFrameRate: () => {},
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(menuSlice, ctx);

  async function stepFrame() {
    sandbox.rop3PumpCarry = 50;
    sandbox.rop3GameMenuBusy = false;
    vm.runInContext(pumpSlice, ctx);
    await new Promise((r) => setTimeout(r, 0));
  }

  adapter.requestQuickSave({ mode: 0 });
  await stepFrame(); // Frame 1: 3 -> 2, paints saving text
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savingText);

  // Frame 2 without tap: ProcessSave advances to DONE; paints 저장완료 immediately on this frame
  await stepFrame();
  assert.equal(adapter.saveStep, SAVE_STEP.DONE);
  assert.equal(paintedLeaves[paintedLeaves.length - 1]?.saving?.text, savedText,
    '저장완료 must appear on frame 2 when write finishes, not a frame late');
  assert.ok(adapter.quickSavePopup, 'popup stays open waiting for user');
});
