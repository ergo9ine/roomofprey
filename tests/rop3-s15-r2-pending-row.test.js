/** S15-R2-06 — a retained manual tap is the current System row, not OK.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_Render @0x5700c runs SysMenu_ProcessSave @0x5703c, then
 *     SysMenu_checkTouchPoint. Step 1 (@0x55d20) accepts the point and
 *     @0x55e14 injects -5 (MainFrame_KeyPressed @0x6da88).
 *   - SysMenu_KeyPressed loads the current row. Row 1 (Save) closes the
 *     notice (@0x567d4-@0x5680c). Row 2 (Help, @0x567b8) opens HelpMenu and
 *     leaves _iSaveStep at 1.
 *  Sequence: Save -> first render (step 2) -> DOWN to Help -> tap ->
 *  completing render. This test runs the real rop3PreGameSysTap /
 *  rop3PreGameSysKey / rop3SysActivate / rop3BindManualSaveTouch sources and
 *  the real save adapter.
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
  // The player just activated Save, so the System cursor is row 1.
  const leaf = { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 }, paper: { paperMot: 0x0d } };
  const shell = { menu: { paper: { paperMot: 0x0d }, ui: {}, tab: 4 }, leaf, titleLeaf: null };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: adapter },
    ROP3_SYS_ROWS,
    rop3GameStarted: false,
    isMovingPaperMot: () => false,
    createYesNo: () => ({ isYesNoLSel: 0 }),
    rop3CloseGameMenu: (via) => { calls.push(['close-menu', via]); return 'closed'; },
    rop3ReturnToMainMenu: () => {},
    rop3CloseSysHelp: () => 'help:close',
    rop3SysHelpKeyNative: () => 'help',
    rop3GameMenuTabSelect: () => 'tab',
    rop3DetailMenuClose: () => 'menu:open',
    requestRoP3QuickSave: (effect) => adapter.requestQuickSave(effect),
    rop3OpenTitleLeaf: (kind) => { calls.push(['title-leaf', kind]); return `title:${kind}`; },
    mountRoP3SysHelp: () => { if (shell.leaf) shell.leaf.subLeaf = 'help'; calls.push(['mount-help']); return 'subleaf:help'; },
    mountRoP3SysQuitAsk: () => 'subleaf:quit',
  });
  const hasBind = SOURCE.includes('function rop3BindManualSaveTouch(');
  const bindName = hasBind ? ', rop3BindManualSaveTouch' : '';
  const code = `${slice('    function rop3SysActivate(r) {', '    /** [P3-C27 A-01]')}\n${slice('    function rop3PreGameSysKey(mapped) {', '    function rop3PreGameSysTap(')}\n${slice('    function rop3PreGameSysTap(', '    /* ---------------- [SB-19]')}\n({ rop3SysActivate, rop3PreGameSysKey, rop3PreGameSysTap${bindName} });`;
  const api = vm.runInContext(code, ctx);
  if (hasBind) api.rop3BindManualSaveTouch();
  return { adapter, leaf, shell, calls, api };
}

function openToProcess(h) {
  h.adapter.requestQuickSave({ mode: 0 });
  h.adapter.tick(50); // SysMenu_ProcessSave @0x531e8: step 3 -> 2
  assert.equal(h.adapter.saveStep, SAVE_STEP.PROCESS);
  assert.equal(h.leaf.cursor, 1, 'the Save row is still the System cursor');
}

test('a retained tap on the unchanged Save cursor closes the notice', () => {
  const h = harness();
  openToProcess(h);
  const verdict = h.api.rop3PreGameSysTap(120, 200);
  assert.equal(verdict, 'quicksave:ok-hold:2');
  assert.equal(h.adapter.quickSave.pendingTouch, true);
  h.adapter.tick(50); // 2 -> 1, then SysMenu_select(1) closes
  assert.equal(h.adapter.saveStep, SAVE_STEP.IDLE);
  assert.equal(h.adapter.quickSavePopup, null);
});

test('a retained tap after DOWN to Help opens Help and keeps saveStep 1', () => {
  const h = harness();
  openToProcess(h);
  assert.equal(h.api.rop3PreGameSysKey('down'), 'cursor:2');
  assert.equal(h.leaf.cursor, 2);
  const verdict = h.api.rop3PreGameSysTap(120, 200);
  assert.equal(verdict, 'quicksave:ok-hold:2');
  assert.equal(h.adapter.quickSave.pendingTouch, true);
  h.adapter.tick(50); // ProcessSave reaches step 1, then the -5 hits row 2
  assert.equal(h.adapter.saveStep, SAVE_STEP.DONE, 'HelpMenu_OnMsgOpen @0x567b8 does not zero _iSaveStep');
  assert.ok(h.calls.some((c) => c[0] === 'title-leaf' && c[1] === 'help'),
    'SysMenu_checkTouchPoint @0x55e14 selects the current Help row');
  assert.ok(h.adapter.quickSavePopup, 'the completed notice stays parked under Help');
});
