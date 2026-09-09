/** S15-R2-06 — a tap before a title-side manual save finishes stays latched
 *  until the completing render.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_Render @0x5700c runs SysMenu_ProcessSave @0x5703c BEFORE the
 *     touch scan @0x57190-@0x571b0. MainFrame_setTouchPoint @0x6e0f4 keeps the
 *     press in the stu act slot; a step-2 press sees the completed step 1 in
 *     the same render and SysMenu_checkTouchPoint @0x55dd0-@0x55e18 dispatches
 *     -5 (SysMenu_select closes at step 1).
 *  The port's title-side tap went straight to saves.handleKey('OK'), which the
 *  busy machine swallowed, and the pre-game scan hardcoded td/T_D_GM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { createRoP3SavesAdapter } from '../src/ui/rop3/saves.js';
import { SAVE_STEP } from '../src/ui/rop3/quicksave3.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const ROOT = new URL('..', import.meta.url);
const SOURCE = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const SHELL = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8'));

function slice(startText, endText) {
  const start = SOURCE.indexOf(startText);
  const end = SOURCE.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return SOURCE.slice(start, end);
}

function harness({ withSaves = false } = {}) {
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
  const adapter = createRoP3SavesAdapter({ storage, content: () => null, publish: () => {}, session });
  const calls = [];
  const leaf = { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, paper: { paperMot: 0x0d } };
  const shell = { menu: null, leaf, titleLeaf: null };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: withSaves ? { saves: adapter } : { saves: { quickSavePopup: null } },
    rop3TouchLayouts: loadTouchLayouts(SHELL),
    isMovingPaperMot: () => false,
    rop3SysSubLeafTap: () => 'subl',
    rop3DetailMenuClose: (via) => { calls.push(['close', via]); shell.leaf = null; return 'closed'; },
    rop3PreGameSelectTab: (tab, via) => { calls.push(['tab', tab, via]); return `title-tab:${tab}`; },
    rop3SysActivate: (row) => { calls.push(['row', row]); return `sys:${row}`; },
  });
  const code = `${slice('    function rop3BankAct(', '    function rop3CountMissionSwitches(')}\n${slice('    function rop3PreGameSysTap(', '    /* ---------------- [SB-19]')}\n({ rop3BankAct, rop3LeafBankAct, rop3PreGameSysTap });`;
  const api = vm.runInContext(code, ctx);
  return { adapter, calls, leaf, shell, ctx, api, data };
}

test('a tap during a title-side manual save is retained and consumed by the completing render', () => {
  const h = harness({ withSaves: true });
  h.adapter.requestQuickSave({ mode: 0 });
  assert.equal(h.adapter.saveStep, SAVE_STEP.BUSY);
  h.adapter.tick(50); // SysMenu_ProcessSave 3 -> 2 (still saving)
  assert.equal(h.adapter.saveStep, SAVE_STEP.PROCESS);
  const verdict = h.api.rop3PreGameSysTap(120, 200);
  assert.equal(verdict, 'quicksave:ok-hold:2');
  assert.equal(h.adapter.quickSave.pendingTouch, true, 'MainFrame_setTouchPoint kept the press for the next render');
  assert.equal(h.adapter.quickSave.writeCount, 0);
  // Next render: ProcessSave writes + reaches step 1, then the retained touch
  // (SysMenu_checkTouchPoint @0x55dd0) injects -5 -> SysMenu_select closes.
  h.adapter.tick(50);
  assert.equal(h.adapter.saveStep, SAVE_STEP.IDLE, 'steps 2 -> 1 -> 0 in the completing render');
  assert.equal(h.adapter.quickSavePopup, null);
  assert.equal(h.adapter.quickSave.writeCount, 1, 'exactly one write');
});

test('the generic title tap branch also defers the manual touch', () => {
  const h = harness({ withSaves: true });
  h.adapter.requestQuickSave({ mode: 0 });
  h.adapter.tick(50);
  assert.equal(h.adapter.saveStep, SAVE_STEP.PROCESS);
  const fnStart = SOURCE.indexOf('    async function routeRoP3LogicalTap(');
  assert.ok(fnStart >= 0, 'routeRoP3LogicalTap found');
  const start = SOURCE.indexOf('      if (!rop3GameStarted) {', fnStart);
  const end = SOURCE.indexOf('      if (rop3Host.menu.status().popup) {', start);
  assert.ok(start >= 0 && end > start, 'routeRoP3LogicalTap title branch found');
  const branch = SOURCE.slice(start, end);
  const ctx = vm.createContext({
    rop3GameStarted: false,
    rop3PendingLoadWhat5: false,
    rop3Host: { saves: h.adapter, front: null },
    rop3Shell: h.shell,
    rop3PreGameSysTap: h.api.rop3PreGameSysTap,
    rop3CollKey: () => 'coll',
    rop3NbTap: () => 'nb',
    rop3HostTitle: null,
    canvas: h.ctx.canvas,
    lx: 120,
    ly: 200,
    verdict: null,
  });
  vm.runInContext(`(function () {\n${branch}\n})()`, ctx);
  assert.equal(ctx.verdict, 'leaf:quicksave:ok-hold:2');
  assert.equal(h.adapter.quickSave.pendingTouch, true);
  h.adapter.tick(50);
  assert.equal(h.adapter.saveStep, SAVE_STEP.IDLE);
});
