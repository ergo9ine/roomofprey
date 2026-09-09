/** S15-R2-01 — the native System menu keeps dispatching while a manual save
 *  notice stands (ORIGINAL-BUG P3-S15-R2-01, reproduced on purpose).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_KeyPressed @0x59600 has no _iSaveStep test. The table (base
 *     @0x5962c, key+0x10) sends -16 to DetailMenu_Close @0x59760, UP/DOWN to
 *     MenuFrame_keyUpDown @0x5977c, -5/0x35 to SysMenu_select @0x59768 and
 *     0x31/0x33 to GameMenu_LeftRight @0x59754.
 *   - SysMenu_select @0x5674c row 1: a nonzero step closes the notice
 *     (@0x567d4 -> @0x56800-@0x5680c); row 2 @0x567b8 opens HelpMenu(1) and
 *     changes the UI state to 7 WITHOUT touching _iSaveStep.
 *  The port used to swallow every key in saves.handleKey while the notice was
 *  up. This test runs the real rop3PreGameSysKey / rop3SysActivate sources and
 *  the real keydown manual-save branch from app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { SAVE_STEP } from '../src/ui/rop3/quicksave3.js';
import { ROP3_SYS_ROWS } from '../src/render/rop3/secondary.js';

const SOURCE = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function slice(startText, endText) {
  const start = SOURCE.indexOf(startText);
  const end = SOURCE.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return SOURCE.slice(start, end);
}

function harness() {
  const data = {};
  const storage = {
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
  const session = {
    isNoSave: () => false,
    pauseRoP3Timers() {},
    incSaveCnt() {},
    foldPlaytimeForSave() {},
    saveGameState: () => ({ game: {}, profile: {}, item: { itemSlots: [] } }),
    saveProfileState: () => ({}),
  };
  const adapter = createRoP3SavesAdapter({
    storage, content: () => null, publish: () => {}, session,
  });
  const calls = [];
  const leaf = { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, paper: { paperMot: 0x0d } };
  const shell = { menu: { paper: { paperMot: 0x0d }, ui: {}, tab: 4 }, leaf, titleLeaf: null };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: adapter, menu: { handleKey: (k) => { calls.push(['menu', k]); return `sys:${k}`; } } },
    ROP3_SYS_ROWS,
    rop3GameStarted: false,
    isMovingPaperMot: () => false,
    createYesNo: () => ({ isYesNoLSel: 0 }),
    rop3CloseGameMenu: () => { calls.push(['close-menu']); return 'closed'; },
    rop3ReturnToMainMenu: (via) => { calls.push(['return', via]); },
    rop3CloseSysHelp: (via) => { calls.push(['close-help', via]); return 'help:close'; },
    rop3SysHelpKeyNative: (code) => { calls.push(['help-key', code]); return `help:${code}`; },
    rop3GameMenuTabSelect: (right, via) => { calls.push(['tab', right, via]); return `tab:${right ? 3 : 1}`; },
    rop3DetailMenuClose: (via) => { calls.push(['detail-close', via]); return 'menu:open'; },
    requestRoP3QuickSave: (effect) => adapter.requestQuickSave(effect),
    rop3OpenTitleLeaf: (kind) => { calls.push(['title-leaf', kind]); return `title:${kind}`; },
    mountRoP3SysHelp: () => { if (shell.leaf) shell.leaf.subLeaf = 'help'; calls.push(['mount-help']); return 'subleaf:help'; },
    mountRoP3SysQuitAsk: () => { if (shell.leaf) shell.leaf.subLeaf = 'quit'; calls.push(['mount-quit']); return 'subleaf:quit'; },
    rop3CloseLeaf: (via) => { calls.push(['close-leaf', via]); return 'closed-leaf'; },
    rop3Session: { hudKey: (k) => { calls.push(['hud', k]); } },
  });
  const code = `${slice('    function rop3SysActivate(r) {', '    /** [P3-C27 A-01]')}\n${slice('    function rop3PreGameSysKey(mapped) {', '    function rop3PreGameSysTap(')}\n({ rop3SysActivate, rop3PreGameSysKey });`;
  const api = vm.runInContext(code, ctx);
  return { adapter, leaf, shell, calls, ctx, api };
}

function doneManual(h) {
  h.adapter.requestQuickSave({ mode: 0 });
  h.adapter.tick(50); // 3 -> 2
  h.adapter.tick(50); // 2 -> 1 (write + done notice)
  assert.equal(h.adapter.saveStep, SAVE_STEP.DONE);
}

test('DOWN moves the hidden System cursor; OK on Help opens Help and leaves saveStep=1', () => {
  const h = harness();
  doneManual(h);
  // SysMenu_KeyPressed @0x5977c -> MenuFrame_keyUpDown: DOWN takes 0 -> 1.
  assert.equal(h.api.rop3PreGameSysKey('down'), 'cursor:1');
  assert.equal(h.leaf.cursor, 1);
  // OK -> SysMenu_select(curSel=1) is the SAVE row: step 1 closes the notice.
  assert.equal(h.api.rop3PreGameSysKey('OK'), 'sys:save');
  assert.equal(h.adapter.saveStep, SAVE_STEP.IDLE, 'Save row re-select closes the step-1 notice (@0x56814-@0x56820)');
  assert.equal(h.adapter.quickSavePopup, null);

  // Second scenario: move to Help (row 2) and OK there.
  const h2 = harness();
  doneManual(h2);
  assert.equal(h2.api.rop3PreGameSysKey('down'), 'cursor:1');
  assert.equal(h2.api.rop3PreGameSysKey('down'), 'cursor:2');
  assert.equal(h2.api.rop3PreGameSysKey('OK'), 'title:help');
  assert.ok(h2.calls.some((c) => c[0] === 'title-leaf' && c[1] === 'help'),
    'SysMenu_select row 2 @0x567b8 opens HelpMenu(1) (out of game: the title Help leaf)');
  assert.equal(h2.adapter.saveStep, SAVE_STEP.DONE, 'opening Help does not zero _iSaveStep');
  assert.ok(h2.adapter.quickSavePopup, 'the completed notice is still standing under Help');
});

test('digits 1/3 reach GameMenu_LeftRight during a manual notice', () => {
  const h = harness();
  doneManual(h);
  assert.equal(h.api.rop3PreGameSysKey('3'), 'tab:3');
  assert.ok(h.calls.some((c) => c[0] === 'tab' && c[1] === true), '0x33 -> GameMenu_LeftRight(right)');
  const h2 = harness();
  doneManual(h2);
  assert.equal(h2.api.rop3PreGameSysKey('1'), 'tab:1');
  assert.ok(h2.calls.some((c) => c[0] === 'tab' && c[1] === false), '0x31 -> GameMenu_LeftRight(left)');
});

test('a scripted collection notice keeps QuickSave_KeyPressed ownership', () => {
  const h = harness();
  h.adapter.requestQuickSave({ type: 'quicksavePrompt', msg: 0x12, arg: 0x50 });
  h.adapter.tick(50); h.adapter.tick(50);
  assert.equal(h.adapter.saveStep, SAVE_STEP.DONE);
  assert.equal(h.adapter.quickSaveState, 1);
  const before = h.leaf.cursor;
  h.api.rop3PreGameSysKey('down');
  assert.equal(h.leaf.cursor, before, 'QuickSave_KeyPressed @0x53020 never dispatches a menu row');
  assert.equal(h.adapter.quickSavePopup, null, 'the scripted step-1 notice closes on any key');
  assert.ok(!h.calls.some((c) => c[0] === 'tab'), 'digits never reach GameMenu_LeftRight under a scripted notice');
});

test('the in-game keydown branch routes manual notices through the System handler', () => {
  const h = harness();
  h.ctx.rop3GameStarted = true;
  doneManual(h);
  const start = SOURCE.indexOf('        else if (rop3Host.saves.quickSavePopup) {');
  const end = SOURCE.indexOf("        else if (snap.wait === 'gameover')", start);
  assert.ok(start >= 0 && end > start, 'mapped-key manual save branch found');
  const branch = SOURCE.slice(start, end).replace('else if (rop3Host.saves.quickSavePopup)', 'if (rop3Host.saves.quickSavePopup)');
  const ctx = vm.createContext({
    rop3Host: h.ctx.rop3Host,
    rop3Shell: h.shell,
    rop3CloseLeaf: h.ctx.rop3CloseLeaf,
    rop3Session: h.ctx.rop3Session,
    canvas: h.ctx.canvas,
    mapped: 'OK',
    verdict: null,
  });
  vm.runInContext(`(function () {\n${branch}\n})()`, ctx);
  assert.equal(ctx.verdict, 'menu:sys:OK', 'SysMenu_KeyPressed @0x59768 dispatches OK to SysMenu_select');
  assert.ok(h.calls.some((c) => c[0] === 'menu' && c[1] === 'OK'));
  // CLR keeps the existing marked S06-19 bypass.
  ctx.mapped = 'CLR';
  ctx.verdict = null;
  vm.runInContext(`(function () {\n${branch}\n})()`, ctx);
  assert.match(String(ctx.verdict), /^quicksave:clr:/);
  assert.equal(h.adapter.quickSavePopup.deferred, true);
});
