/** Shared host harness for the S08-V01 review-followup tests.
 *
 *  Runs the REAL production pieces for the manual System save input path:
 *  the real tap router (routeRoP3LogicalTap), the real keyboard owner
 *  (handleRoP3Keydown -> session menuKey), the real pump save phase
 *  (SysMenu_ProcessSave + render-tail touch consume through the real saves
 *  adapter + `rop3GameMenuSlice`), the real onSysDispatchKey callback, the real
 *  shell defer/slice/leaf functions, the real saves adapter and the shipped
 *  td/T_D_GM touch layouts. Only drawing, text measurement and storage
 *  transport are substituted.
 *
 *  The host context is the shipped twelve-lane stack
 *  (`createRop3HostState` + `installRop3HostStack`); the fake VM session only
 *  supplies the save seam the adapter writes through, exactly like the former
 *  vm-extraction fixture.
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
import { fileURLToPath } from 'node:url';

import { STRICT_ROP3_PATCH_POLICY } from '../../src/packs/rop3/domain/patches/policy.js';
import { createRop3HostState } from '../../src/packs/rop3/adapters/state.js';
import { installRop3HostStack } from '../../src/packs/rop3/adapters/stack.js';
import { loadTouchLayouts } from '../../src/packs/rop3/domain/data/touch-layout.js';
import { createRoP3SavesAdapter } from '../../src/packs/rop3/presentation/ui/saves.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const SHELL_RECORDS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));
const noop = () => {};

/**
 * @param {any} c
 * @param {string} key
 * @param {() => any} get
 * @param {(value: any) => void} set
 * @returns {void}
 */
function bindField(c, key, get, set) {
  Object.defineProperty(c, key, {
    configurable: true,
    enumerable: true,
    get,
    set,
  });
}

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
  const c = {
    canvas: { dataset: {}, width: 240, height: 400 },
    gate: { isCurrent: () => true },
    token: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: noop,
    renderer: { ctx: {} },
    isEditableKeyTarget: () => false,
    rop3: {
      session,
      paintGameMenuFrame: async () => ({ events: [], state: ui.gmUiState, paperMot: paper.paperMot }),
    },
  };
  c.state = createRop3HostState();
  installRop3HostStack(c);
  const shell = c.state.shell.shell;
  c.state.session.gameStarted = true;
  shell.menu = { tab: 4, box: { tab: 4 }, paper, ui, snapshot: {} };
  shell.leaf = { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } };
  c.state.art.touchLayouts = layouts;
  c.state.art.content = { textBanks: {} };
  // Presentation-only seams: text length and rasterization do not drive the
  // tested input routes.
  c.rop3HelpLines = () => 50;
  c.rop3OptionCells = () => Array(8).fill(0);
  c.rop3ShellText = () => '';
  c.publishRoP3VmState = () => {};
  c.rop3RepaintAfterTap = async () => {};
  c.rop3StageQuitToMainMenu = () => {};
  c.rop3MenuEntryAllows = () => true;
  c.ensureRoP3HostArt = async () => ({ banks: {}, font: null });
  bindField(c, 'rop3ShellPendingTap', () => c.state.shell.shellPendingTap, v => { c.state.shell.shellPendingTap = v; });
  bindField(c, 'rop3GameMenuBusy', () => c.state.shell.gameMenuBusy, v => { c.state.shell.gameMenuBusy = v; });
  bindField(c, 'rop3GameStarted', () => c.state.session.gameStarted, v => { c.state.session.gameStarted = v; });
  bindField(c, 'rop3Shell', () => c.state.shell.shell, v => { c.state.shell.shell = v; });
  bindField(c, 'rop3Host', () => c.state.session.host, v => { c.state.session.host = v; });
  bindField(c, 'rop3Mini', () => c.state.mini.active, v => { c.state.mini.active = v; });
  bindField(c, 'rop3PendingOpening', () => c.state.session.pendingOpening, v => { c.state.session.pendingOpening = v; });
  bindField(c, 'rop3Fx', () => c.state.session.fx, v => { c.state.session.fx = v; });
  bindField(c, 'rop3PumpLastTs', () => c.state.frame.pumpLastTs, v => { c.state.frame.pumpLastTs = v; });
  bindField(c, 'rop3FramePeriodMs', () => c.state.frame.periodMs, v => { c.state.frame.periodMs = v; });
  bindField(c, 'rop3SliceBusy', () => c.state.frame.sliceBusy, v => { c.state.frame.sliceBusy = v; });
  bindField(c, 'rop3BannerRenderBusy', () => c.state.frame.bannerRenderBusy, v => { c.state.frame.bannerRenderBusy = v; });
  bindField(c, 'rop3Content', () => c.state.art.content, v => { c.state.art.content = v; });
  const saves = createRoP3SavesAdapter({
    session,
    content: () => CONTENT,
    policy: STRICT_ROP3_PATCH_POLICY,
    storage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    onSysDispatchKey: (payload) => c.state.session.hostCtx.onSysDispatchKey(payload),
    getCurrentSysRow: () => c.state.session.hostCtx.getCurrentSysRow(),
    lcdWidth: () => c.canvas.width,
  });
  c.state.session.host.saves = saves;
  // The adapter set stays the shipped stack except for this surface pair: the
  // menu adapter's unmounted gate is bypassed (the helper drives raw logical
  // keys; the save adapter owns the manual notice) and its seam is the real
  // session menuKey.
  c.state.session.host.menu = {
    status: () => ({ popup: false }),
    handleKey: (key) => c.state.session.sessionObj.menuKey(key),
    handlePointer: (x, y) => c.rop3LeafTap(x, y),
  };
  c.requestRoP3QuickSave = (e) => saves.requestQuickSave(e);
  vm.createContext(c);
  const state = () => ({
    step: saves.saveStep,
    writes: saves.quickSave.writeCount,
    popup: !!saves.quickSavePopup,
    point: saves.pendingPoint,
    pending: saves.pendingTouch,
    row: c.state.shell.shell.leaf?.cursor,
    sub: c.state.shell.shell.leaf?.subLeaf ?? null,
    page: c.state.shell.shell.leaf?.help?.page ?? null,
    paper: paper.paperMot,
    ui: ui.gmUiState,
  });
  /**
   * The pump's save phase (SysMenu_ProcessSave gate + the System touch consume
   * after `rop3GameMenuSlice`) over the live host state.
   * @returns {{ canAdvanceSave: boolean, sysPaperMoving: boolean }}
   */
  const saveGate = () => {
    const live = c.state.shell.shell;
    const mot = live.menu?.paper?.paperMot ?? live.leaf?.paper?.paperMot;
    const sysPaperMoving = Boolean(live.leaf?.kind === 'sys' && !live.leaf.subLeaf
      && mot !== undefined && mot !== 0x0d);
    const sysSubLeafOwnsFrame = Boolean(live.leaf?.kind === 'sys' && live.leaf.subLeaf);
    const savesHost = c.state.session.host.saves;
    const savePopup = savesHost?.quickSavePopup;
    let manualSave = false;
    if (savePopup && typeof savesHost.status === 'function') {
      let reported = null;
      try { reported = savesHost.status(); } catch { reported = null; }
      manualSave = reported?.quickSaveState === 0;
    }
    const sysOwnsFrame = live.leaf?.kind === 'sys' && !live.leaf.subLeaf;
    const shellElement = Boolean(live.menu || live.leaf || live.titleLeaf);
    const canAdvanceSave = Boolean(savePopup && savePopup.deferred !== true && !sysPaperMoving
      && !sysSubLeafOwnsFrame && (!manualSave || sysOwnsFrame || !shellElement));
    return { canAdvanceSave, sysPaperMoving };
  };
  const frame = async () => {
    const gateInfo = saveGate();
    const savesHost = c.state.session.host.saves;
    if (gateInfo.canAdvanceSave) {
      try { savesHost.advanceSave(); } catch (error) {
        c.canvas.dataset.rop3SaveError = String(error?.message ?? error);
      }
    }
    c.rop3GameMenuSlice(); // GameMenu_drawDefaultBg (in-game menu frame)
    const live = c.state.shell.shell;
    const isSysLeaf = Boolean(live?.leaf?.kind === 'sys' && !live.leaf.subLeaf && !gateInfo.sysPaperMoving);
    if (gateInfo.canAdvanceSave || (savesHost?.pendingTouch && isSysLeaf)) {
      try {
        const res = savesHost.consumePendingTouch();
        if (res?.closed === true) c.publishRoP3VmState();
      } catch (error) {
        c.canvas.dataset.rop3SaveError = String(error?.message ?? error);
      }
    }
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
    return state();
  };
  const complete = async () => {
    saves.requestQuickSave({ mode: 0 });
    await frame();
    await frame();
    assert.equal(saves.saveStep, 1, 'setup: manual save completes to step 1');
  };
  const keyMap = {
    down: 'ArrowDown', up: 'ArrowUp', left: 'ArrowLeft', right: 'ArrowRight',
    OK: 'Enter', CLR: 'Escape', 1: '1', 3: '3',
  };
  return {
    c, saves, layouts, paper, ui, state, frame, complete,
    tap: (x, y) => c.routeRoP3LogicalTap(x, y),
    key: (mapped) => {
      c.handleRoP3Keydown({
        key: keyMap[mapped] ?? mapped,
        target: null,
        preventDefault() {},
        stopPropagation() {},
      });
      return c.canvas.dataset.rop3SoftkeyTap;
    },
  };
}
