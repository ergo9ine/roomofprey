/** Pack-3 QUICK-SAVE faithful step machine tests
 *
 *  Proves the native step machine (guest3.arm32):
 *   - QuickSave_OnMsgOpen @0x530cc (msgs 0x10 / 0x12 / 0x14, width 0x50)
 *   - SysMenu_ProcessSave @0x531e8 (steps 3 -> 2 -> 1, write at step 2, done msgs 0x11 / 0x13 at width 240)
 *   - QuickSave_KeyPressed @0x53020 (step 1 -> release to state 0)
 *   - A second request while a notice stands is ignored (no re-entry arm natively)
 *   - Op95 mode-1 path (never gated by op25's flag)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

import {
  createRoP3QuickSaveMachine, requestRoP3QuickSave,
  SAVE_STEP, SAVE_STATE,
  QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE,
} from '../src/ui/rop3/quicksave3.js';
import {
  createRoP3SavesAdapter,
} from '../src/ui/rop3/saves.js';
import { ROP3_POPUP_MSG } from '../src/ui/rop3/popup.js';

test('manual save sequence: 0x10@0x50 -> write happens AFTER busy popup opened -> 0x11@240 -> key -> state 0', () => {
  let writes = 0;
  const dummySaves = {
    saveRun() {
      writes += 1;
      return true;
    },
  };
  const published = [];
  const pauseCalls = [];
  const machine = createRoP3QuickSaveMachine({
    saves: dummySaves,
    session: { pauseRoP3Timers(flag) { pauseCalls.push(flag); } },
    publish: (k, v) => published.push([k, v]),
  });

  // 1. Initial state: idle
  assert.equal(machine.saveStep, SAVE_STEP.IDLE);
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL);
  assert.equal(machine.popup, null);
  assert.equal(writes, 0);

  // 2. Trigger manual save (mode 0)
  const openRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(openRes.ok, true);
  assert.equal(openRes.step, SAVE_STEP.BUSY); // step 3
  assert.equal(openRes.msgId, ROP3_POPUP_MSG.SAVING); // 0x10
  assert.equal(openRes.width, QUICKSAVE_POPUP_WIDTH_BUSY); // 0x50 (80)
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(machine.popup.width, 0x50);
  assert.equal(machine.saveStep, 3);
  assert.equal(machine.quickSaveState, 0);
  // [SB-03/P3-C04] QuickSave_OnMsgOpen @0x53124-0x53138 passes r0 = 1 to the
  // pause trio (bank + freeze): the seam must receive exactly `true` — a
  // flagless call resumes a capable session (pauseRoP3Timers wants === true).
  assert.deepEqual(pauseCalls, [true], 'mode 0 opens with pauseRoP3Timers(true)');

  // ASSERTION: write has NOT happened yet! It must happen AFTER the busy popup opened.
  assert.equal(writes, 0, 'write must NOT happen before or during the busy popup open');

  // 3. Re-entry during step 3: ignored while popup stands
  const reenterStep3 = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenterStep3.ok, false);
  assert.equal(reenterStep3.ignored, true);
  assert.equal(reenterStep3.reentrant, true);
  assert.equal(reenterStep3.msgId, 0x10);
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(writes, 0, 're-entry during step 3 must perform zero writes');

  // 4. Step 3 -> 2 transition
  const step3to2 = machine.processSave();
  assert.equal(step3to2.step, SAVE_STEP.PROCESS); // step 2
  assert.equal(step3to2.written, false);
  assert.equal(machine.saveStep, 2);
  assert.equal(writes, 0, 'transition 3->2 does not write yet');

  // 5. Re-entry during step 2: ignored while popup stands
  const reenterStep2 = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenterStep2.ok, false);
  assert.equal(reenterStep2.ignored, true);
  assert.equal(reenterStep2.reentrant, true);
  assert.equal(reenterStep2.msgId, 0x10);
  assert.equal(machine.popup.msgId, 0x10);
  assert.equal(writes, 0, 're-entry during step 2 must perform zero writes');

  // 6. Step 2 -> 1 transition: WRITE HAPPENS EXACTLY ONCE
  const step2to1 = machine.processSave();
  assert.equal(step2to1.step, SAVE_STEP.DONE); // step 1
  assert.equal(step2to1.written, true);
  assert.equal(step2to1.msgId, ROP3_POPUP_MSG.SAVED); // 0x11
  assert.equal(step2to1.width, QUICKSAVE_POPUP_WIDTH_DONE); // 240
  assert.equal(machine.popup.msgId, 0x11);
  assert.equal(machine.popup.width, 240, 'done popup width must be 240 ([lcd+0x4c] @0x53264)');
  assert.equal(writes, 1, 'write must happen exactly once at step 2');

  // 7. Re-entry during step 1: ignored while popup stands
  const reenterStep1 = machine.requestQuickSave({ mode: 0 });
  assert.equal(reenterStep1.ok, false);
  assert.equal(reenterStep1.ignored, true);
  assert.equal(reenterStep1.reentrant, true);
  assert.equal(reenterStep1.msgId, 0x11);
  assert.equal(machine.popup.msgId, 0x11);
  assert.equal(writes, 1, 're-entry during step 1 must perform zero writes');
  assert.deepEqual(pauseCalls, [true],
    'a second request while a notice stands is ignored (no extra pause)');

  // Non-OK key swallowed during step 1
  const swallowKey = machine.handleKey('left');
  assert.equal(swallowKey.consumed, true);
  assert.equal(swallowKey.closed, false);
  assert.equal(machine.saveStep, 1);

  // 8. Key (-5 / OK) releases to state 0 / step 0 per QuickSave_KeyPressed @0x53020
  const releaseKey = machine.handleKey(-5);
  assert.equal(releaseKey.consumed, true);
  assert.equal(releaseKey.closed, true);
  assert.equal(releaseKey.step, 0);
  assert.equal(releaseKey.state, 0);
  assert.equal(machine.saveStep, SAVE_STEP.IDLE); // 0
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL); // 0
  assert.equal(machine.popup, null);
  assert.equal(writes, 1, 'total writes remains exactly 1');
});

test('op95 mode-1 path: 0x12@0x50 -> write at step 2 -> 0x13@240 -> key -> state 0; an op25 route takes the same path', () => {
  let writes = 0;
  const dummySaves = { saveRun() { writes += 1; return true; } };
  let eventArg = null;
  const pauseCalls = [];
  const dummySession = {
    onMsgEvent(arg) { eventArg = arg; },
    pauseRoP3Timers(flag) { pauseCalls.push(flag); },
  };
  const machine = createRoP3QuickSaveMachine({
    saves: dummySaves,
    session: dummySession,
  });

  // 1. Op95 trigger: mode 1
  const openRes = machine.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12, arg: 1 });
  assert.equal(openRes.ok, true);
  assert.equal(openRes.step, 3);
  assert.equal(openRes.msgId, 0x12); // COLLECTING
  assert.equal(openRes.width, 0x50);
  assert.equal(machine.quickSaveState, 1); // SCRIPTED
  assert.equal(writes, 0);
  assert.deepEqual(pauseCalls, [true], 'mode 1 (op95) also opens with pauseRoP3Timers(true)');

  // 2. Step 3 -> 2
  machine.processSave();
  assert.equal(machine.saveStep, 2);
  assert.equal(writes, 0);

  // 3. Step 2 -> 1: write happens, done msg is 0x13 (COLLECTED) at width 240
  const stepRes = machine.processSave();
  assert.equal(stepRes.step, 1);
  assert.equal(stepRes.written, true);
  assert.equal(stepRes.msgId, 0x13); // COLLECTED (mode 1 / state 1)
  assert.equal(stepRes.width, 240);
  assert.equal(writes, 1);

  // 4. Key OK: releases with em503=4 / OnMsgEvent per QuickSave_KeyPressed @0x53020
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(eventArg, 4, 'state 1 key release calls onMsgEvent(4)');
  assert.equal(machine.saveStep, 0);
  assert.equal(machine.quickSaveState, 0);

  // 5. An op95 from a route that ran op25 is the SAME request: op95 @0x450a0-@0x450b8
  //    reads no flag; OnMsgOpen(1) @0x53184-@0x531ac stores step 3 unconditionally.
  const again = machine.requestQuickSave({ type: 'quicksavePrompt', endingId: 27, msg: 0x12, arg: 0x50 });
  assert.equal(again.ok, true);
  assert.equal(again.msgId, 0x12);
  assert.equal(machine.saveStep, 3);
  assert.equal(machine.quickSaveState, 1);
  assert.deepEqual(pauseCalls, [true, true]);
});

test('adapter integration: createRoP3SavesAdapter equips quick-save machine and methods', () => {
  let writes = 0;
  let hasRun = false;
  const storage = {
    getItem() { return null; },
    setItem() { return true; },
    removeItem() {},
  };
  const session = {
    saveGameState() {
      writes += 1;
      return { game: {}, profile: {}, item: { itemSlots: [] } };
    },
    pauseRoP3Timers() {},
    // [p3-G3] no-incsavecnt-on-save: the saveType(0) arm @0x4f180 runs
    // GameData_incSaveCnt @0x4f0fc before the trio and the adapter now
    // requires the seam (fail-closed). The counter itself is proven on real
    // envelopes (tests/rop3-saves.test.js, rop3-audit-G3-host.test.js); this
    // machine-integration stub just HAS to present it.
    incSaveCnt() { return null; },
  };
  const published = [];
  const saves = createRoP3SavesAdapter({
    storage,
    session,
    publish: (k, v) => published.push([k, v]),
  });

  assert.equal(saves.saveStep, 0);
  assert.equal(saves.quickSaveState, 0);
  assert.equal(saves.status().saveStep, 0);

  // Trigger manual save
  const res = saves.requestQuickSave({ mode: 0 });
  assert.equal(res.ok, true);
  assert.equal(res.msgId, 0x10);
  assert.equal(res.width, 0x50);
  assert.equal(saves.saveStep, 3);
  assert.equal(writes, 0);

  // Tick 1: step 3 -> 2
  saves.tick(50);
  assert.equal(saves.saveStep, 2);
  assert.equal(writes, 0);

  // Tick 2: step 2 -> 1, write happens!
  saves.tick(50);
  assert.equal(saves.saveStep, 1);
  assert.equal(writes, 1);
  assert.equal(saves.quickSavePopup.msgId, 0x11);
  assert.equal(saves.quickSavePopup.width, 240);

  // Key OK dismisses popup
  const keyRes = saves.handleKey(-5);
  assert.equal(keyRes.closed, true);
  assert.equal(saves.saveStep, 0);
  assert.equal(saves.quickSavePopup, null);
});

test('SysMenu_select row 1 @0x56774 with _isNoSave set: 0x14@0x50, step 4, zero writes; OK re-select closes (P3-C33)', () => {
  let writes = 0;
  let noSave = true;
  const pauseCalls = [];
  const T = { 0x10: '저장중', 0x11: '저장완료', 0x14: '특전 루트에서는 저장 불가' };
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
    session: { isNoSave: () => noSave, pauseRoP3Timers(flag) { pauseCalls.push(flag); } },
    textFor: (id) => T[id] ?? '',
  });
  assert.deepEqual(machine.requestQuickSave({ mode: 0 }), { ok: false, blocked: true, step: 4, msgId: 0x14, width: 0x50 });
  assert.equal(machine.saveStep, SAVE_STEP.BLOCKED);
  assert.equal(machine.quickSaveState, SAVE_STATE.MANUAL, 'no _iQuickSaveState store on the refusal');
  assert.equal(machine.popup.text, '특전 루트에서는 저장 불가');
  assert.deepEqual(pauseCalls, [true]);
  for (let i = 0; i < 5; i += 1) assert.equal(machine.tick(50), 0, 'SysMenu_ProcessSave leaves step 4 alone (@0x53200-@0x53210)');
  assert.deepEqual(machine.processSave(), { step: 4, written: false });
  assert.deepEqual(machine.handleKey('left'), { consumed: true, closed: false, step: 4 });
  const again = machine.requestQuickSave({ mode: 0 });
  assert.equal(again.ignored, true);
  assert.equal(machine.popup.msgId, 0x14);
  assert.deepEqual(machine.handleKey('OK'), { consumed: true, closed: true, step: 0, state: 0 });
  assert.equal(machine.popup, null);
  assert.equal(writes, 0, 'the refusal never writes');
  noSave = false; // a new run / Continue cleared the flag (lw3)
  const ok = machine.requestQuickSave({ mode: 0 });
  assert.equal(ok.ok, true);
  assert.equal(ok.msgId, 0x10);
  machine.tick(50); machine.tick(50);
  assert.equal(writes, 1);
  assert.equal(machine.popup.text, '저장완료');
});

test('QuickSave_OnMsgOpen(1) never reads _isNoSave: the op95 / gameover save runs on a no-save route (P3-C32)', () => {
  let flushes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { throw new Error('mode 1 never writes the trio'); }, flushCollectionSave() { flushes += 1; return true; } },
    session: { isNoSave: () => true, pauseRoP3Timers() {}, onMsgEvent() {} },
  });
  const res = machine.requestQuickSave({ type: 'quicksavePrompt', endingId: 27, msg: 0x12, arg: 0x50 });
  assert.equal(res.ok, true);
  assert.equal(res.msgId, 0x12);
  assert.equal(machine.quickSaveState, 1);
  machine.tick(50); machine.tick(50);
  assert.equal(flushes, 1);
  assert.equal(machine.popup.msgId, 0x13);
});

test('native words for QuickSave/SysMenu/loadRes save gates (guest3.arm32)', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const BIN = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const u32 = (va) => BIN.readUInt32LE(va); // the RX PT_LOAD maps VA == file offset
  const bt = (va) => (va + 8 + ((u32(va) << 8) >> 6)) >>> 0; // B/BL target: PC + 8 + sext(imm24) * 4
  const branchSites = (t) => {
    const out = [];
    for (let va = 0x21160; va < 0x9ea40; va += 4) {
      const w = u32(va);
      if ((w >>> 28) !== 0xf && ((w >>> 25) & 7) === 5 && bt(va) === t) out.push(va);
    }
    return out;
  };

  assert.deepEqual(branchSites(0x530cc), [0x4452c, 0x450b8]);
  assert.equal(u32(0x44528), 0xe3a00001);
  assert.equal(u32(0x450b0), 0xe3a00001);

  assert.deepEqual(branchSites(0x52348), [0x4b1bc, 0x50e84]);
  assert.equal(u32(0x4b1b8), 0xe3a00001);
  assert.equal(u32(0x50e80), 0xe3a00000);

  assert.deepEqual(branchSites(0x52368), []);

  assert.deepEqual(branchSites(0x50df4), [0x6d96c]);
  assert.equal(bt(0x6d904), 0x6d964);
  assert.deepEqual(branchSites(0x50d48), [0x6d978]);

  assert.equal(BIN.readUInt32LE(0xa6be4 - 0x1000), 0xbcc1c);
  assert.equal(u32(0x56840), 0x2e4);
  assert.equal(u32(0x531c4), 0x2e4);

  // SysMenu row 1
  assert.equal(bt(0x56768), 0x56774);
  assert.equal(u32(0x5677c), 0xe5d25000);
  assert.equal(bt(0x56784), 0x567d4);
  assert.equal(u32(0x567e8), 0xe3a01014);
  assert.equal(u32(0x567ec), 0xe3a02050);
  assert.equal(bt(0x567f0), 0x7750c);
  assert.equal(u32(0x567f4), 0xe3a03004);
  assert.equal(u32(0x567f8), 0xe5c43000);

  // OnMsgOpen mode 1
  assert.equal(u32(0x53188), 0xe3a02003);
  assert.equal(u32(0x5318c), 0xe3550001);
  assert.equal(u32(0x53194), 0xe5c32000);
  assert.equal(u32(0x531a0), 0xe3a01012);
  assert.equal(bt(0x530f4), 0x531b0);

  // ProcessSave
  assert.equal(u32(0x53200), 0xe3530003);
  assert.equal(u32(0x53208), 0xe3530002);
  assert.equal(u32(0x53210), 0xe8bd8070);

  // op95
  assert.equal(bt(0x44f68), 0x450a0);
  assert.equal(bt(0x450a0), 0x4187c);
  assert.equal(bt(0x450ac), 0x4f458);
  assert.equal(bt(0x450b8), 0x530cc);
});

test('app seam: rop3Session.isNoSave and the native sys-row save trigger', () => {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let method = null;
  function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      for (const p of node.init.properties) {
        if (p.key?.name === 'isNoSave') {
          method = src.slice(...p.range);
        }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }
  walk(ast);
  assert.ok(method, 'rop3Session.isNoSave property found in app.js');

  for (const noSave of [true, false, undefined]) {
    const ctx = vm.createContext({ rop3: { session: { game: { noSave } } } });
    vm.runInContext(`globalThis.s = {${method}};`, ctx);
    assert.equal(ctx.s.isNoSave(), noSave === true);
  }
  assert.match(src, /if \(row\?\.action === 'save'\) \{[\s\S]{0,1200}?requestRoP3QuickSave\(\{ mode: 0 \}\);/,
    'SysMenu_select row 1 still opens the manual machine (after the S15-01 step-1 re-select close)');
  // [S15-V01] No browser key carries the manual save: the APK's only
  // QuickSave_OnMsgOpen @0x530cc callers pass r0 = 1 (@0x4452c / @0x450b8), and
  // the room-key dispatcher GameFrame_KeyProc @0x50ed8 has no save arm.
  assert.doesNotMatch(src, /key === 'F5'/, 'no key alias opens the save machine');
  assert.doesNotMatch(src, /rop3QuickSaveAliasRefusal/, 'the alias refusal guard is gone');
});

test('saves adapter: notice words from t/T_SYS', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const content = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets3', 'content.json'), 'utf8'));
  const T = content.textBanks['t/T_SYS'].entries;
  assert.equal(T[0x14], '특전 루트에서는 저장 불가');

  let flag = false;
  const storage = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } };
  const adapter = createRoP3SavesAdapter({
    storage,
    session: {
      isNoSave: () => flag,
      pauseRoP3Timers() {},
      incSaveCnt() {},
      foldPlaytimeForSave() {},
      saveGameState: () => ({ game: {}, profile: {}, item: { itemSlots: [] } }),
    },
    content: () => content,
    publish() {},
  });

  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.quickSavePopup.text, T[0x10]);
  adapter.tick(50);
  adapter.tick(50);
  assert.equal(adapter.quickSavePopup.text, T[0x11]);

  adapter.handleKey('OK');
  flag = true;
  adapter.requestQuickSave({ mode: 0 });
  assert.equal(adapter.quickSavePopup.text, T[0x14]);
  adapter.handleKey('OK');

  adapter.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12, arg: 0x50 });
  assert.equal(adapter.quickSavePopup.text, T[0x12]);
  adapter.tick(50);
  adapter.tick(50);
  assert.equal(adapter.quickSavePopup.text, T[0x13]);
});

test('app tap gate: step-4 refusal ignores canvas taps; OK key re-select closes (A-01 / P3-C33)', () => {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const nodes = [];
  function walk(n) {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  }
  walk(ast);
  const tapFunction = nodes.find((n) => n.type === 'FunctionDeclaration' && n.id?.name === 'routeRoP3LogicalTap');
  assert.ok(tapFunction, 'routeRoP3LogicalTap found in app.js');
  // The in-game tap branch is the one guarded by the SysMenu owner test
  // (manual state 0 outside System falls through to the active tab).
  const tapBranch = nodes.find((n) => n.type === 'IfStatement' && n.range[0] > tapFunction.range[0]
    && n.range[1] < tapFunction.range[1] && src.slice(...n.test.range).startsWith('rop3Host.saves.quickSavePopup')
    && src.slice(...n.consequent.range).includes('sysSubLeafOwnsTap'));
  assert.ok(tapBranch, 'quickSavePopup tap branch found in app.js');

  let writes = 0;
  const machine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
    session: { isNoSave: () => true, pauseRoP3Timers() {} },
  });
  // Open mode 0 with noSave => step 4, popup 0x14
  const openRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(openRes.blocked, true);
  assert.equal(machine.saveStep, 4);
  assert.ok(machine.popup);

  // Execute the exact product tap branch on step 4
  let publishedState = false;
  const ctx = vm.createContext({
    rop3Host: { saves: machine },
    publishRoP3VmState() { publishedState = true; },
    verdict: null,
  });
  vm.runInContext(src.slice(...tapBranch.consequent.range), ctx);

  // Canvas tap must NOT dismiss step 4 refusal (SysMenu_checkTouchPoint @0x55cf8 parity)
  assert.equal(machine.saveStep, 4, 'step remains 4 after canvas tap');
  assert.ok(machine.popup, 'popup remains open after canvas tap');
  assert.equal(writes, 0, 'zero writes after canvas tap');
  assert.equal(publishedState, false);
  assert.equal(ctx.verdict, 'quicksave:blocked-ignore');

  // OK key re-select DOES close it (SysMenu_select row 1 @0x56800-@0x5680c)
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(machine.saveStep, 0);
  assert.equal(machine.popup, null);
  assert.equal(writes, 0, 'zero writes after OK dismiss');

  // Verify normal step 1 (done popup) STILL closes on tap
  const normMachine = createRoP3QuickSaveMachine({
    saves: { saveRun() { writes += 1; return true; } },
    session: { isNoSave: () => false, pauseRoP3Timers() {} },
  });
  normMachine.requestQuickSave({ mode: 0 });
  normMachine.processSave(); // step 3 -> 2
  normMachine.processSave(); // step 2 -> 1 (done)
  assert.equal(normMachine.saveStep, 1);
  assert.ok(normMachine.popup);
  const doneCtx = vm.createContext({
    rop3Host: { saves: normMachine },
    publishRoP3VmState() { publishedState = true; },
    verdict: null,
  });
  vm.runInContext(src.slice(...tapBranch.consequent.range), doneCtx);
  // S08-V01: manual DONE notice queues tap; consumed at render tail
  assert.equal(normMachine.saveStep, 1, 'done popup remains open until render tail consumes pending touch');
  assert.notEqual(normMachine.popup, null);
  assert.equal(doneCtx.verdict, 'quicksave:ok-defer');
  normMachine.consumePendingTouch();
  assert.equal(normMachine.saveStep, 0, 'done popup closes on render tail touch consumption');
  assert.equal(normMachine.popup, null);
  assert.equal(publishedState, false, 'publishRoP3VmState not called while tap is deferred');
});

test('[P3-C38] belt: requestQuickSave refuses mode 0 while the session names a modal owner; mode 1 never asks', () => {
  const pauses = []; let owner = 'minigame';
  const session = { manualSaveBlockedBy: () => owner, pauseRoP3Timers: (f) => pauses.push(f), isNoSave: () => false };
  const m = createRoP3QuickSaveMachine({ saves: { saveRun: () => true, flushCollectionSave: () => true }, session });
  assert.deepEqual(m.requestQuickSave({ mode: 0 }), { ok: false, refused: true, owner: 'minigame', step: 0 });
  assert.equal(m.popup, null); assert.equal(m.saveStep, 0); assert.deepEqual(pauses, []);
  assert.equal(m.requestQuickSave({ mode: 1 }).ok, true, 'QuickSave_OnMsgOpen(1) (op95 / gameover) never consults it');
  m.dismiss();
  owner = null;
  assert.equal(m.requestQuickSave({ mode: 0 }).ok, true, 'room idle: the manual save opens');
});

test('S07-UNREL: quicksave machine dismiss() without an active popup returns false and does not publish closed', () => {
  let publishedClosed = false;
  const m = createRoP3QuickSaveMachine({
    publish: (event, value) => {
      if (event === 'rop3MenuPopup' && value === 'closed') publishedClosed = true;
    },
  });
  assert.equal(m.popup, null);
  assert.equal(m.dismiss(), false, 'dismiss without popup returns false');
  assert.equal(publishedClosed, false, 'dismiss without popup must not publish closed');
});

test('[UD-1] QuickSave_KeyPressed @0x53020: the scripted done notice closes on ANY key; steps 3/2 swallow; the manual notice keeps OK', () => {
  let ev = null;
  const m = createRoP3QuickSaveMachine({ saves: { saveRun: () => true, flushCollectionSave: () => true },
    session: { onMsgEvent: (a) => { ev = a; }, pauseRoP3Timers() {} } });
  m.requestQuickSave({ mode: 1 });
  assert.deepEqual(m.handleKey('left'), { consumed: true, closed: false, step: 3 }, '_iSaveStep != 1 -> return (@0x53060-@0x53068)');
  m.processSave();
  assert.deepEqual(m.handleKey('1'), { consumed: true, closed: false, step: 2 });
  m.processSave();
  assert.deepEqual(m.handleKey('left'), { consumed: true, closed: true, step: 0, state: 0 });
  assert.equal(ev, 4, '[em+0x503] := 4 @0x530ac + OnMsgEvent @0x530b0');
  m.requestQuickSave({ mode: 0 }); m.processSave(); m.processSave();
  assert.deepEqual(m.handleKey('left'), { consumed: true, closed: false, step: 1 }, 'SysMenu_KeyPressed: OK only');
  assert.equal(m.handleKey('OK').closed, true);
});

test('[P3-C38 / UD-1] app seam: manualSaveBlockedBy and the unmapped keydown ordering', () => {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const here = path.dirname(fileURLToPath(import.meta.url));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'app.js'), 'utf8');
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  let blockedSrc = null;
  function walk(node) {
    if (!node?.type) return;
    if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
      for (const p of node.init.properties) {
        if (p.key?.name === 'manualSaveBlockedBy') blockedSrc = src.slice(...p.range);
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }
  walk(ast);
  assert.ok(blockedSrc, 'rop3Session.manualSaveBlockedBy found');

  const run = ({ mini = null, wait = null }) => {
    const ctx = vm.createContext({ rop3Mini: mini, rop3: { session: { wait } } });
    vm.runInContext(`const rop3Session = ({${blockedSrc}});`, ctx);
    return vm.runInContext('rop3Session.manualSaveBlockedBy()', ctx);
  };
  assert.equal(run({}), null, 'room idle: no modal owner');
  assert.equal(run({ mini: {} }), 'minigame');
  for (const w of ['minigame', 'gameover', 'credits']) assert.equal(run({ wait: w }), w);
  for (const w of ['dialogue', 'select', 'popup', 'closeUp', 'yield', 'delay', 'screenFx', 'title']) {
    assert.equal(run({ wait: w }), null, `${w} is not a save-blocking owner name`);
  }

  const handlerAnchor = src.indexOf('if (!rop3InputLive()) return;');
  const unmappedAnchor = src.indexOf('if (!mapped) {', handlerAnchor);
  assert.ok(unmappedAnchor > 0 && handlerAnchor > 0, 'the keydown handler + unmapped branch exist');
  // [S15-V01] the F5 alias branch is gone: the unmapped branch follows the key
  // map directly (no save key above it).
  // [SB-19 re-anchor] scope the ordering search to the IN-GAME branch: the
  // out-of-game leg now takes '#' (0x23 survey) before it, which must not
  // shadow the in-game '#'-skip occurrence this pin orders against.
  const gameAnchor = src.indexOf('if (rop3GameStarted) {', unmappedAnchor);
  const mgIdx = src.indexOf('rop3MiniKeyForEvent(event)', gameAnchor);
  const qsIdx = src.indexOf('rop3Host.saves?.quickSavePopup', gameAnchor);
  const hashIdx = src.indexOf("key === '#'", gameAnchor);
  assert.ok(unmappedAnchor > 0 && gameAnchor > unmappedAnchor && mgIdx > gameAnchor && qsIdx > mgIdx && hashIdx > qsIdx,
    'unmapped keydown checks rop3Host.saves?.quickSavePopup after minigame and before # skip');
  assert.equal(src.indexOf("key === 'F5'", handlerAnchor), -1, 'no browser key is bound to the manual save');
});
