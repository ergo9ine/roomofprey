/** Shared host harness for the S08-V01 review-followup tests.
 *
 *  Runs the REAL production pieces for the manual System save input path:
 *  the real tap router (routeRoP3LogicalTap), the real keyboard save branch,
 *  the real pump save phase (SysMenu_ProcessSave + render-tail touch consume),
 *  the real onSysDispatchKey callback, the real shell defer/slice/leaf
 *  functions, the real saves adapter and the shipped td/T_D_GM touch layouts.
 *  Only drawing, text measurement and storage transport are substituted.
 *
 *  Native rules exercised (libroomofprey3.arm32, ARM):
 *   - MainFrame_PointPress @0x6e464 runs stuOnEvent(0x13,x,y) @0x6e498 for
 *     every press, then the nBASE_PointPress callback (MainFrame_setTouchPoint
 *     @0x6e0f4, first-positive-x coordinate latch @0x6e118-@0x6e120).
 *   - stuOnEvent @0x8fc5c overwrites the live act on every press, including
 *     a miss (-1 @0x8fd58-@0x8fd74).
 *   - SysMenu_select row 2 @0x567b8 calls HelpMenu_OnMsgOpen(1) @0x52cdc and
 *     changeGmUiState(7) without touching the save step.
 *   - HelpMenu_OnMsgOpen(1) installs the Help element through
 *     MainFrame_ElementAt @0x52d48 and selects stu page 0x17 @0x52d78-@0x52d84.
 *   - HelpMenu_Render @0x56d30 never calls SysMenu_ProcessSave; its tail
 *     consumes touch in HelpMenu_checkTouchPoint @0x56efc (page store
 *     @0x52968 + setText @0x5296c).
 *   - SysMenu_Render @0x5700c runs SysMenu_ProcessSave @0x5703c first, then
 *     the touch check @0x571b0 — only while the System list owns the frame.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { createRoP3SavesAdapter } from '../../src/packs/rop3/ui/saves.js';
import { loadTouchLayouts } from '../../src/packs/rop3/resources/touch-layout.js';
import { ROP3_SYS_ROWS, leafPagePlan, ROP3_QUITGAME_TAP } from '../../src/packs/rop3/render/secondary.js';
import { isMovingPaperMot, rop3HelpKey, rop3HelpTap, rop3HelpPageScroll } from '../../src/packs/rop3/render/menu.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const SHELL_RECORDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));

const require = createRequire(import.meta.resolve('eslint'));
const ast = require('espree').parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });
const nodes = [];
{
  const walk = (n) => {
    if (!n?.type) return;
    nodes.push(n);
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v?.type) walk(v);
    }
  };
  walk(ast);
}
const text = (n) => SOURCE.slice(...n.range);
function fn(name) {
  const n = nodes.find((v) => v.type === 'FunctionDeclaration' && v.id?.name === name);
  assert.ok(n, `${name} found in app.js`);
  return text(n);
}
function prop(name) {
  const n = nodes.find((v) => v.type === 'Property' && v.key?.name === name);
  assert.ok(n, `${name} found in app.js`);
  const s = text(n.value);
  return n.method ? `function ${s}` : s;
}
const keyNode = nodes.find((n) => n.type === 'IfStatement'
  && text(n.test) === 'rop3Host.saves.quickSavePopup'
  && text(n.consequent).includes('const manualSys'));
assert.ok(keyNode, 'keyboard quickSavePopup branch found in app.js');
const pump = fn('rop3Pump');
const savePhase = pump.slice(pump.indexOf('const sysPaperMoving'), pump.indexOf('rop3QuickMenuSlice(menuSliceMs)'));
assert.ok(savePhase.includes('consumePendingTouch'), 'pump save phase consumes pending touch');

const DEFER_FNS = ['rop3BankAct', 'rop3LeafBankAct', 'rop3SysActivate', 'mountRoP3SysHelp', 'rop3HelpSetText',
  'rop3SysHelpKeyNative', 'rop3SysSubLeafTap', 'rop3LeafTap', 'rop3DeferShellTap', 'rop3ShellMenuSettled',
  'rop3GameMenuSlice', 'routeRoP3LogicalTap', 'rop3PreGameSysKey', 'rop3PreGameSysTap'];
const FN_SRC = Object.fromEntries(DEFER_FNS.map((name) => [name, fn(name)]));
const DISPATCH_SYS_SRC = prop('onSysDispatchKey');
const MENU_KEY_SRC = prop('menuKey');
const KEYBOARD_SRC = text(keyNode.consequent);

export function touchLayouts() {
  return loadTouchLayouts(SHELL_RECORDS);
}

/** Center point of a zone's act on a td/T_D_GM page (native (x1+x2+1)//2 rule). */
export function bankPoint(layouts, pageIdx, act) {
  const page = layouts['td/T_D_GM'].pages[pageIdx];
  const zone = page.zones.find((z) => z.act === act);
  assert.ok(zone, `act ${act} on td/T_D_GM page ${pageIdx}`);
  return [
    page.originX + Math.ceil((zone.x1 + zone.x2) / 2),
    page.originY + Math.ceil((zone.y1 + zone.y2) / 2),
  ];
}

export function createSysSaveHost() {
  const layouts = touchLayouts();
  const store = new Map();
  const session = {
    game: {},
    snapshot: () => ({ wait: null }),
    isNoSave: () => false,
    manualSaveBlockedBy: () => null,
    pauseRoP3Timers() {},
    incSaveCnt() {},
    foldPlaytimeForSave() {},
    saveGameState: () => ({ game: {}, profile: {}, item: { itemSlots: [] } }),
    saveProfileState: () => ({}),
  };
  const paper = { paperMot: 13, changePaperState(v) { this.paperMot = v; } };
  const ui = { gmUiState: 9, changeGmUiState(v) { this.gmUiState = v; } };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3GameMenuBusy: false,
    rop3ShellPendingTap: null,
    rop3Shell: { menu: { tab: 4, box: { tab: 4 }, paper, ui, snapshot: {} }, leaf: { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } } },
    rop3TouchLayouts: layouts,
    ROP3_SYS_ROWS,
    leafPagePlan,
    ROP3_QUITGAME_TAP,
    isMovingPaperMot,
    rop3HelpKey,
    rop3HelpTap,
    rop3HelpPageScroll,
    // Presentation-only seams: text length and rasterization do not drive the tested input routes.
    rop3HelpLines: () => 50,
    rop3OptionCells: () => Array(8).fill(0),
    rop3ShellText: () => '',
    rop3: { session, paintGameMenuFrame: async () => ({ events: [], state: ui.gmUiState, paperMot: paper.paperMot }) },
    rop3Host: { audio: { noteGesture() {} } },
    publishRoP3VmState() {},
    rop3RepaintAfterTap: async () => {},
    rop3StageQuitToMainMenu() {},
    rop3MenuEntryAllows: () => true,
    isRoP3SkipPoint: () => false,
    rop3SkipEntryAllows: () => false,
    ROP3_OPT_NATIVE_KEY: { OK: -5, CLR: -16, up: -1, down: -2, left: -3, right: -4 },
  });
  for (const name of DEFER_FNS) vm.runInContext(FN_SRC[name], ctx);
  vm.runInContext(`globalThis.dispatchSys=${DISPATCH_SYS_SRC}; globalThis.menuKey=${MENU_KEY_SRC};
    globalThis.keyboard=function(mapped){let verdict; ${KEYBOARD_SRC} return verdict;};
    globalThis.renderSavePhase=function(){${savePhase}};`, ctx);
  const saves = createRoP3SavesAdapter({
    session,
    content: () => CONTENT,
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    onSysDispatchKey: ctx.dispatchSys,
    getCurrentSysRow: () => ctx.rop3Shell.leaf?.cursor ?? 0,
  });
  ctx.rop3Host.saves = saves;
  ctx.rop3Host.menu = { status: () => ({ popup: null }), handleKey: ctx.menuKey, handlePointer: (x, y) => ctx.rop3LeafTap(x, y) };
  ctx.requestRoP3QuickSave = (e) => saves.requestQuickSave(e);
  const state = () => ({
    step: saves.saveStep,
    writes: saves.quickSave.writeCount,
    popup: !!saves.quickSavePopup,
    point: saves.pendingPoint,
    pending: saves.pendingTouch,
    row: ctx.rop3Shell.leaf?.cursor,
    sub: ctx.rop3Shell.leaf?.subLeaf ?? null,
    page: ctx.rop3Shell.leaf?.help?.page ?? null,
    paper: paper.paperMot,
    ui: ui.gmUiState,
  });
  const frame = async () => {
    ctx.renderSavePhase();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    return state();
  };
  const complete = async () => {
    saves.requestQuickSave({ mode: 0 });
    await frame();
    await frame();
    assert.equal(saves.saveStep, 1, 'setup: manual save completes to step 1');
  };
  return {
    ctx, saves, layouts, paper, ui, state, frame, complete,
    tap: (x, y) => ctx.routeRoP3LogicalTap(x, y),
    key: (mapped) => ctx.keyboard(mapped),
  };
}
