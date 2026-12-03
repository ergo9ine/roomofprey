// Consolidated unit suite (12 source files): tests/unit/rop3/rop3-slices-s13-24-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { bgmSrc, createRoP3AudioAdapter, SFX_ID_MAX, sfxSrc } from '../../../src/packs/rop3/core/audio-policy.js';
import { classifyRoP3Effect, createRoP3Boot, rop3DialogueAdvance, rop3DialoguePageView } from '../../../src/packs/rop3/core/boot.js';
import { FAIL_SWITCH, SUC_SWITCH } from '../../../src/packs/rop3/core/minigames/contract.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3, playtimeStartRoP3 } from '../../../src/packs/rop3/core/saves.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { getSwitchEventRop3, setSwitchEventRop3 } from '../../../src/packs/rop3/core/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { validateRoP3GameOverSprite } from '../../../src/packs/rop3/render/gameover.js';
import { createGmUiMachine, createPaperMachine } from '../../../src/packs/rop3/render/menu.js';
import { createRoP3OptState, rop3OptKey, rop3OptOpenSub } from '../../../src/packs/rop3/render/optmenu.js';
import { ROP3_SYS_ROWS } from '../../../src/packs/rop3/render/secondary.js';
import { parseSpriteRecord3 } from '../../../src/packs/rop3/render/sprite.js';
import * as startconfirm from '../../../src/packs/rop3/render/startconfirm.js';
import { drawRoP3Page, layoutRoP3HfText } from '../../../src/packs/rop3/render/text.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/resources/touch-layout.js';
import { ROP3_KEYS } from '../../../src/packs/rop3/ui/frames.js';
import { createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createYesNo, keyYesNo } from '../../../src/packs/rop3/ui/popup.js';
import { SAVE_STEP } from '../../../src/packs/rop3/ui/quicksave.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/ui/saves.js';
import { bootPack3 } from '../../helpers/rop3-boot-fixture.js';
import { createRoP3RepaintHost, extractRoP3RepaintSource } from '../../helpers/rop3-s04-host-repaint.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop3-s15-r2-pending-row.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-pending-row", async () => {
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

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const SOURCE = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-quicksave-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-quicksave-clock", async () => {
/** S15-R2-02 — the completed collection notice resumes the play clock, and
 *  the title hand-off adds no pause (ORIGINAL-BUG P3-S15-R2-02, reproduced).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - QuickSave_OnMsgOpen(1) @0x53124-@0x53138 pauses (PlaytimePause(1)).
 *   - QuickSave_Render @0x532c8: ProcessSave @0x5337c runs first; the byte at
 *     @0x53380 is _iQuickSaveState (GOT 0xa6c -> 0xbcdb2), not _iSaveStep.
 *     State 1 calls EventMgr_Render @0x53398 on that same render, including
 *     the first 3->2 frame. EventMgr_Render @0x4c00c reads frame+0x68 and,
 *     when set, calls GameFrame_PlaytimePause(0) @0x4c258, which re-stamps
 *     the anchor. The notice dwell, the ending tail and the title afterwards
 *     keep counting. State 0 takes @0x533ac and does not resume.
 *   - LoadFrame lw5 (0x6d914-0x6d944) never pauses; MainMenu_initVal @0x6f730
 *     clears only _bInGame. TimeLine_OnMsgOpen @0x54fb4 then banks the whole
 *     running interval with PlaytimePause(1).
 *  The port treated every quickSavePopup frame as paused and added a pause on
 *  return to title. These tests run the real rop3PlaytimeSlice /
 *  rop3ReturnToMainMenu / rop3PauseForTitleTimeline sources.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const APP = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

function makeContext({ clock, game, gameStarted = true }) {
  const ctx = vm.createContext({
    rop3GameStarted: gameStarted,
    rop3Shell: { menu: null, leaf: null, collection: null, titleLeaf: null, front: null },
    rop3Host: {
      saves: { quickSavePopup: null, saveStep: 0, status: () => ({ quickSaveState: 0 }) },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }), unmount() {} },
      select: { status: () => ({ mounted: false }), unmount() {} },
      audio: { handle() {} },
      title: { openMainMenu() {} },
    },
    rop3PlayClock: clock,
    rop3: { session: { game }, gameover: { unmount() {} }, credits: { status: () => ({ mounted: false }) } },
    rop3Mini: null,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    rop3WallNow: () => 1700000000000,
    canvas: { dataset: {} },
    notify: () => {},
    playtimePauseRoP3, playtimeAdvanceRoP3,
  });
  const code = `${slice('    function rop3PauseForTitleTimeline(g) {', '    function rop3PlaytimeSlice(dtMs) {')}\n${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n${slice('    function rop3ReturnToMainMenu(via) {', '    /** Walk new VM effects')}\n({ rop3PauseForTitleTimeline, rop3PlaytimeSlice, rop3ReturnToMainMenu });`;
  ctx.api = vm.runInContext(code, ctx);
  return ctx;
}

function setup(game) {
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  playtimePauseRoP3(clock, game, 1); // QuickSave_OnMsgOpen / GameMenu_OnMsgOpen bank
  return clock;
}

test('QuickSave_Render state 1 resumes on the first 3->2 render', () => {
  // Production order is rop3PlaytimeSlice THEN advanceSave (rop3Pump). Native
  // QuickSave_Render @0x5337c-@0x53398 does ProcessSave first, then resumes
  // on _iQuickSaveState == 1 in that same render. The real adapter owns the
  // OnMsgOpen pause and the 3->2->1 steps.
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const clock = createRoP3PlayClock();
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  const ctx = makeContext({ clock, game });
  const mem = new Map();
  const adapter = createRoP3SavesAdapter({
    storage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    },
    content: () => null,
    publish: () => {},
    session: {
      isNoSave: () => false,
      pauseRoP3Timers(flag) { playtimePauseRoP3(clock, game, flag ? 1 : 0); },
      incSaveCnt() {},
      saveGameState: () => ({ game, profile: {}, item: { itemSlots: [] } }),
      saveProfileState: () => ({}),
      onMsgEvent() {},
    },
  });
  ctx.rop3Host.saves = adapter;
  adapter.requestQuickSave({ type: 'quicksavePrompt' }); // OnMsgOpen(1): pause, step 3, state 1
  assert.equal(clock.paused, 1);
  assert.equal(game.playTimeMs, 1000);
  assert.equal(adapter.saveStep, 3);
  assert.equal(adapter.status().quickSaveState, 1);
  ctx.api.rop3PlaytimeSlice(50); // slice sees step 3, but state 1 already resumes
  adapter.advanceSave(); // ProcessSave 3 -> 2, same render as the resume
  assert.equal(adapter.saveStep, 2);
  assert.equal(clock.paused, 0, 'state 1 calls EventMgr_Render on the first 3->2 render (@0x53390)');
  assert.equal(clock.runMs, 0, 'PlaytimePause(0) @0x4c258 restamps; the resume slice is not charged');
  ctx.api.rop3PlaytimeSlice(50);
  adapter.advanceSave();
  assert.equal(adapter.saveStep, 1);
  assert.equal(clock.runMs, 50);
  ctx.api.rop3PlaytimeSlice(5000);
  ctx.api.rop3PlaytimeSlice(1000);
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 7050, '1000 banked at open + 50 + 5000 + 1000 from the resume anchor');
});

test('returning to the title adds no pause, so the title dwell keeps counting', () => {
  const game = { playTimeMs: 0, swMissionBytes: [] };
  const clock = setup(game);
  const ctx = makeContext({ clock, game });
  ctx.api.rop3PlaytimeSlice(0); // the resume render re-stamps without charging
  ctx.api.rop3PlaytimeSlice(7000); // notice dwell + ending tail
  ctx.api.rop3ReturnToMainMenu('lw5:op28');
  assert.equal(clock.paused, 0, 'loader5/MainMenu_initVal never touch frame+0x68');
  assert.equal(ctx.rop3GameStarted, false);
  ctx.api.rop3PlaytimeSlice(1000); // title dwell
  assert.equal(clock.runMs, 8000, 'the out-of-game running latch keeps accruing');
  ctx.api.rop3PauseForTitleTimeline(game); // TimeLine_OnMsgOpen @0x54fb4
  assert.equal(game.playTimeMs, 9000, 'TimeLine banks the whole running interval');
  assert.equal(clock.paused, 1);
});

test('a never-started title clock still takes the P3-P3L3-01 epoch fold', () => {
  const game = { playTimeMs: 0, swMissionBytes: new Array(3).fill(0) };
  const clock = createRoP3PlayClock(); // cold title: stamp 0, latch 0
  const ctx = makeContext({ clock, game, gameStarted: false });
  ctx.api.rop3PauseForTitleTimeline(game);
  assert.equal(game.playTimeMs, 1700000000000, 'unstamped +0x60 folds epoch time');
  assert.equal(clock.paused, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-restart-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-restart-clock", async () => {
/** S15-R2-V01 — a mode-2 restart keeps the playtime pause latch banked by the
 *  System menu; the first opening-frame interval stays excluded.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - GameData_loadDataType mode 2 @0x4e950 calls loadKGameData, initDGameData
 *     @0x4d87c and the dg_u/it_e writes. None of them touches GameFrame+0x68.
 *   - GameMenu_OnMsgOpen @0x59198 had paused the clock (PlaytimePause(1)
 *     @0x5919c); QuitGame yes (@0x5942c-@0x59438) and LoadFrame lw5
 *     (0x6d914-0x6d944) never clear it.
 *   - QuitGame yes and LoadFrame lw5 return to the title. The first title
 *     slice must not call PlaytimePause(0): +0x68 stays 1.
 *   - LoadFrame lw3 @0x6d968 calls GameFrame_PlaytimeStart @0x4fd30, which
 *     writes only the 64-bit stamp at +0x60; EventMgr_Render @0x4c00c-@0x4c25c
 *     then resumes on the first opening render, so the 50 ms opening gap is
 *     excluded. The bank is the saved 1000 plus 1000 of play (2000), never
 *     the title slice.
 *  This test runs the real return-to-title, dgReinit and rop3PlaytimeSlice.
 */


const APP = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

function slice(startText, endText) {
  const start = APP.indexOf(startText);
  const end = APP.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return APP.slice(start, end);
}

test('mode-2 restart keeps the menu pause through the title and excludes the opening gap', () => {
  const clock = createRoP3PlayClock();
  const game = { playTimeMs: 0, swMissionBytes: [] };
  playtimeStartRoP3(clock);
  playtimeAdvanceRoP3(clock, 1000);
  playtimePauseRoP3(clock, game, 1); // GameMenu_OnMsgOpen @0x59198
  assert.equal(clock.paused, 1);
  assert.equal(game.playTimeMs, 1000);
  const ctx = vm.createContext({
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null, collection: null, titleLeaf: null, front: null },
    rop3Host: {
      saves: { quickSavePopup: null, status: () => ({ quickSaveState: 0 }), saveStep: 0 },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }), unmount() {} },
      select: { status: () => ({ mounted: false }), unmount() {} },
      audio: { handle() {} },
      title: { openMainMenu() {} },
    },
    rop3PlayClock: clock,
    rop3: {
      session: { game, resetRoP3Run: () => {} },
      gameover: { unmount() {} },
      credits: { status: () => ({ mounted: false }) },
    },
    rop3Mini: null,
    rop3Fx: {},
    rop3LeaveFxSeen: 0,
    canvas: { dataset: {} },
    notify: () => {},
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
    rop3MissionPopDrain: () => {},
  });
  const code = `${slice('    function rop3PlaytimeSlice(dtMs) {', '    let rop3RoomWallPendingMs;')}\n${slice('    function rop3ReturnToMainMenu(via) {', '    /** Walk new VM effects')}\n({ rop3PlaytimeSlice, rop3ReturnToMainMenu, ${slice('      dgReinit: () => {', '      audio: rop3Host.audio,')} });`;
  const api = vm.runInContext(code, ctx);
  // QuitGame yes -> loader5 -> title. The first title slice must leave +0x68.
  api.rop3ReturnToMainMenu('lw5:quit');
  assert.equal(ctx.rop3GameStarted, false);
  api.rop3PlaytimeSlice(50);
  assert.equal(clock.paused, 1, 'MainMenu_initVal @0x6f730 does not resume a paused latch');
  assert.equal(game.playTimeMs, 1000, 'the title slice is not banked');
  api.dgReinit();
  assert.equal(clock.paused, 1, 'initDGameData @0x4d87c never writes frame+0x68');
  assert.equal(clock.runMs, 0);
  // LoadFrame lw3 -> PlaytimeStart writes only +0x60. The first opening
  // render (now in game) resumes and does not charge its 50 ms.
  playtimeStartRoP3(clock);
  assert.equal(clock.paused, 1, 'PlaytimeStart @0x4fd30 writes the stamp only');
  ctx.rop3GameStarted = true;
  api.rop3PlaytimeSlice(50);
  api.rop3PlaytimeSlice(1000);
  playtimePauseRoP3(clock, game, 1);
  assert.equal(game.playTimeMs, 2000, 'saved 1000 + 1000 ms of play; the 50 ms opening gap is excluded');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-sys-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-sys-keys", async () => {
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

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const SOURCE = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-title-save-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-title-save-touch", async () => {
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

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = new URL('..', __TESTS_URL);
const SOURCE = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const SHELL = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8'));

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-r2-title-touch-bank.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-r2-title-touch-bank", async () => {
/** S15-R2-05 — a System sheet opened from the title keeps the inherited
 *  MainMenu_loadRes td/T_D_MM touch bank (ORIGINAL-BUG P3-S15-R2-05).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainMenu_loadRes @0x71280-@0x71298 loads td/T_D_MM.
 *   - OptMainMenu_KeyPressed -> GameMenu_LeftRight @0x56318 -> GameMenu_select
 *     @0x55c68 opens SysMenu through its branch at @0x55cac-@0x55cb4 without
 *     reloading a touch bank; SysMenu_OnMsgOpen @0x5565c-@0x55670 sets page
 *     0x14 and attaches 0x15 in the currently loaded bank.
 *   - The shipped T_D_MM page 0x14 has act 15001 across (10,202)-(209,252); a
 *     tap at (120,223) over the visible Save row therefore reads 15001 and
 *     SysMenu_checkTouchPoint @0x55d38-@0x55d4c runs GameMenu_select(1)
 *     (Keyword), not T_D_GM act 15006 (Save).
 *  This test runs the real rop3BankAct / rop3LeafBankAct / rop3PreGameSysTap
 *  sources with the shipped shell-records touch layouts.
 */


const SOURCE = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const SHELL = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8'));

function slice(startText, endText) {
  const start = SOURCE.indexOf(startText);
  const end = SOURCE.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText.slice(0, 40)} slice`);
  return SOURCE.slice(start, end);
}

function harness() {
  const calls = [];
  const leaf = { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, paper: { paperMot: 0x0d } };
  const shell = { menu: null, leaf, titleLeaf: null };
  const ctx = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3GameStarted: true,
    rop3Host: { saves: { quickSavePopup: null } },
    rop3TouchLayouts: loadTouchLayouts(SHELL),
    isMovingPaperMot: () => false,
    rop3SysSubLeafTap: () => 'subl',
    rop3DetailMenuClose: (via) => { calls.push(['close', via]); shell.leaf = null; return 'closed'; },
    rop3PreGameSelectTab: (tab, via) => { calls.push(['tab', tab, via]); return `title-tab:${tab}`; },
    rop3SysActivate: (row) => { calls.push(['row', row]); return `sys:${row}`; },
  });
  const code = `${slice('    function rop3BankAct(', '    function rop3CountMissionSwitches(')}\n${slice('    function rop3PreGameSysTap(', '    /* ---------------- [SB-19]')}\n({ rop3BankAct, rop3LeafBankAct, rop3PreGameSysTap });`;
  const api = vm.runInContext(code, ctx);
  return { calls, leaf, shell, ctx, api };
}

test('a title-side System tap reads the inherited T_D_MM page 0x14 act, not T_D_GM', () => {
  const h = harness();
  // Sanity: the in-game bank maps the same point to the Save row (act 15006).
  assert.equal(h.api.rop3LeafBankAct('sys', 120, 223).act, 15006);
  assert.equal(h.api.rop3LeafBankAct('sys', 120, 223, 'td/T_D_MM').act, 15001);
  // Production route: (120,223) over the visible Save row switches to Keyword.
  assert.equal(h.api.rop3PreGameSysTap(120, 223), 'title-tab:1');
  assert.deepEqual(h.calls, [['tab', 1, 'tap:15001']]);
  assert.equal(h.leaf.cursor, 0, 'the tap never reaches SysMenu_select row 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-title-confirm-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-title-confirm-render", async () => {
/** S15-03 — the title confirmation cards are the NATIVE frame.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - StartMenu_RenderCommon @0x8e9e0: GameMenu_drawDefaultBg @0x56a3c
 *     (GameMenu_drawBg @0x55adc: black, s/SPR_TITLE action 6, Title_drawUDGra,
 *     cell+1 on even MainFrame frames; then GameMenu_drawPaper(1) @0x55118);
 *     the settled-paper gate @0x8ea00; MainMenu_drawTitle @0x6fe70
 *     (_cMMImage[_iMainMenuOrder[cur]+4] at (CX-0x6e,CY-0x50), anchor 9);
 *     RestartMenu_drawReadData @0x8e680 (mode-3 preview at (CX-0x60,CY-0x2a)
 *     0xc0x0x32, DM_DrawRectRGB frame, DM_FillRectRGB bar);
 *     MainMenu_drawYesNoPop @0x8f1bc -> drawYesNo @0x6e79c (selected label in
 *     HF_DrawTextOutline, CMEff cursor at selX-0x23, y-0xb).
 *   - RestartQ_Render @0x8e590 / RestartSaved_Render @0x8e42c /
 *     InitComp_Render @0x8e384: same backdrop/title, drawYesNoPop or drawOkPop.
 *  The generic shell painter replaced that with a black 240x400 fill, dropped
 *  the title/cursor markers, painted the selected label without its outline and
 *  painted the preview as opaque #dfdfdf. These tests drive the production
 *  renderer (describeRoP3StartConfirmNative + boot.paintStartConfirm) and the
 *  title adapter's native paint route.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const LCD = { W: 240, H: 400, CX: 120, CY: 200 };
const CONTENT = readJson(path.join(A3, 'content.json'));
const TEXTS = (bank, id) => CONTENT.textBanks[bank === 5 ? 't/T_MAINM' : 't/T_SYS'].entries[id] ?? null;
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

function paperReady() {
  const p = createPaperMachine({ inGame: () => false });
  p.changePaperState(0x11);
  return p;
}
const maxFrame = () => 0;

function nativePlan(kind, extra = {}) {
  assert.equal(typeof startconfirm.describeRoP3StartConfirmNative, 'function', 'native confirmation renderer exists');
  return startconfirm.describeRoP3StartConfirmNative({
    kind, mainSel: 0, yesNoSel: kind === 'continue' ? 1 : 0, bgCell: 0, frame: 0,
    paper: paperReady(), cm: { action: 1, cell: 0 }, texts: TEXTS, ...extra,
  }, maxFrame, LCD);
}

test('S15-03 confirm plan keeps the native backdrop, title art and CMEff cursor', () => {
  const plan = nativePlan('continue', { readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const kinds = plan.draws.map((d) => d.kind);
  assert.deepEqual(kinds.slice(0, 4), ['clear', 'sprite', 'udgra', 'sprite'], 'GameMenu_drawDefaultBg backdrop + paper, not a black menu-bg op');
  const title = plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'TITLE');
  assert.deepEqual([title.action, title.x, title.y, title.flags], [6, 120, 200, 0x12], 'GameMenu_drawBg @0x55adc');
  const titleArt = plan.draws.find((d) => d.kind === 'gbm');
  assert.deepEqual([titleArt.record, titleArt.child, titleArt.x, titleArt.y, titleArt.anchor], ['i/MGR_MM', 4, 10, 120, 9], 'MainMenu_drawTitle @0x6fe70');
  const cursor = plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'CMEFF');
  assert.deepEqual([cursor.x, cursor.y, cursor.action, cursor.cell, cursor.flags], [80 - 0x23, 283 - 0xb, 1, 0, 0x12], 'MenuFrame_drawCMEff @0x8e8c0');
  assert.ok(!plan.draws.some((d) => d.kind === 'marker'), 'no discarded marker ops');
  assert.ok(!plan.draws.some((d) => d.kind === 'menu-bg'), 'no generic black menu-bg');
});

test('S15-03 read-data preview is the native mode-3 blend at (24,158) 192x50', () => {
  const plan = nativePlan('continue', { readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' } });
  const blend = plan.draws.find((d) => d.kind === 'fillBlend');
  assert.deepEqual(blend, { kind: 'fillBlend', x: 24, y: 158, w: 192, h: 50, mode: 3, color: 0xdfdfdf, cite: 'DM_FillRectBlendingRGB @0x8e6c8 (w 0xc0 h 0x32 mode 3 0xdfdfdf)' });
  const frame = plan.draws.find((d) => d.kind === 'rectOutline');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.color], [26, 160, 188, 46, 0x969087], 'DM_DrawRectRGB @0x8e6f4');
  const bar = plan.draws.find((d) => d.kind === 'rect' && d.color === 0x615a50);
  assert.deepEqual([bar.x, bar.y, bar.w, bar.h], [120, 188, 2, 14], 'DM_FillRectRGB @0x8e71c');
  const texts = plan.draws.filter((d) => d.kind === 'hftext');
  assert.ok(texts.some((d) => d.x === 123 && d.y === 168 && d.text === '3F Hall'), 'floor/room line @0x8e7b4');
  assert.ok(texts.some((d) => d.x === 93 && d.y === 188 && d.text === 'Kim'), 'char name @0x8e838');
  assert.ok(texts.some((d) => d.x === 155 && d.y === 188 && d.text === '00:10:05'), 'time @0x8e878');
});

test('S15-03 selected labels use HF_DrawTextOutline and the body wraps like HF_DrawTextAnchorH2', () => {
  const plan = nativePlan('continue');
  const body = plan.draws.find((d) => d.kind === 'hfwrap');
  assert.deepEqual([body.x, body.y, body.w, body.anchor, body.color], [120, 222, 220, 1, 0x37322a], 'HF_DrawTextAnchorH2 @0x6f25c, wrap W-0x14');
  const yes = plan.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 80);
  const no = plan.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 160);
  assert.equal(yes.color, 0xffffff); // _isYesNoLSel = 1 -> 예 selected
  assert.equal(yes.outline, 2, 'HF_DrawTextOutline 5th arg = Text_getTextSize("예") = 2 @0x6e8f8');
  assert.equal(no.color, 0x5f5b54);
  assert.equal(no.outline, undefined);
  // Restart (initial _isYesNoLSel = 0) outlines 아니오 instead.
  const restart = nativePlan('restart');
  const rYes = restart.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 80);
  const rNo = restart.draws.find((d) => d.kind === 'hftext' && d.y === 283 && d.x === 160);
  assert.equal(rYes.outline, undefined);
  assert.equal(rYes.color, 0x5f5b54);
  assert.equal(rNo.outline, 6, 'Text_getTextSize("아니오") = 6');
  assert.equal(rNo.color, 0xffffff);
});

test('S15-03 RestartQ / RestartSaved / InitComp keep their native geometry', () => {
  const rq = nativePlan('restartQ');
  assert.equal(rq.draws.find((d) => d.kind === 'gbm').child, 4);
  const rqBody = rq.draws.find((d) => d.kind === 'hfwrap');
  assert.deepEqual([rqBody.x, rqBody.y], [120, 195], 'drawYesNoPop(CY-5, ...) @0x8e590');
  const rqLabels = rq.draws.filter((d) => d.kind === 'hftext' && d.y === 265);
  assert.deepEqual(rqLabels.map((d) => d.x), [70, 170], 'dx = 0x32 at CY+0x41');
  const rs = nativePlan('restartSaved');
  assert.ok(rs.draws.some((d) => d.kind === 'hfwrap' && d.y === 193), 'drawOkPop(CY-7, ...) @0x8e42c');
  assert.ok(rs.draws.some((d) => d.kind === 'hftext' && d.x === 120 && d.y === 265), 'OK label at CY+0x41');
  assert.equal(rs.draws.find((d) => d.kind === 'sprite' && d.sprite === 'CMEFF').x, 120 - 0x23);
  const ic = nativePlan('initComp');
  assert.ok(ic.draws.some((d) => d.kind === 'hfwrap' && d.y === 185), 'drawOkPop(CY-0xf, ...) @0x8e384');
});

/* ----------------------- boot.paintStartConfirm ------------------------- */

function bootHarness() {
  const dims = new Map(readJson(path.join(A3, 'manifest.json')).images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const W = 240; const H = 400;
  const ops = [];
  const ctx = {
    canvas: { width: W, height: H }, globalAlpha: 1, fillStyle: '', textBaseline: '', globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, scale() {},
    fillRect: (x, y, w, h) => ops.push({ op: 'fillRect', x, y, w, h }),
    drawImage: (img, x, y) => ops.push({ op: 'drawImage', id: img?.__id ?? null, x, y }),
    fillText: (t, x, y) => ops.push({ op: 'fillText', t, x, y }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (data, x, y) => ops.push({ op: 'putImageData', x, y, w: data.width, h: data.height }),
  };
  const renderer = {
    ctx, ops,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return { renderer, ops };
}

test('S15-03 boot.paintStartConfirm paints the native frame over the start backdrop', async () => {
  const { renderer, ops } = bootHarness();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });
  assert.equal(typeof boot.paintStartConfirm, 'function', 'boot owns the native confirmation frame');
  boot.openStartMenu(false);
  boot.openStartConfirm('continue');
  const audit = await boot.paintStartConfirm({
    kind: 'continue', yesNoSel: 1, mainSel: 0, texts: TEXTS,
    readData: { hasKg: true, floor: 3, roomTitle: 'Hall', charName: 'Kim', timeText: '00:10:05' },
  });
  const kinds = audit.audit.map((a) => a.kind);
  assert.deepEqual(kinds.slice(0, 6), ['clear', 'sprite', 'udgra', 'sprite', 'clear', 'clear']);
  assert.equal(audit.audit.find((a) => a.kind === 'gbm').child, 4);
  assert.ok(audit.audit.some((a) => a.kind === 'sprite' && a.sprite === 'CMEFF'));
  assert.ok(audit.audit.some((a) => a.kind === 'hftext' && a.outline === 2), 'selected 예 keeps the native outline');
  assert.ok(audit.audit.some((a) => a.kind === 'hfwrap'), 'body uses the wrapped centred painter');
  // The preview's 565 blend commits exactly its native rect.
  assert.ok(ops.some((o) => o.op === 'putImageData' && o.x === 24 && o.y === 158 && o.w === 192 && o.h === 50),
    'DM_FillRectBlendingRGB @0x8e6c8 blended (24,158) 192x50');
  // No generic shell painter: the backdrop carries the native TITLE/paper art
  // (audit sprite entries above) instead of the old black-only menu-bg plan.
  assert.ok(audit.audit.filter((a) => a.kind === 'sprite').length >= 3, 'TITLE + paper + CMEFF sprites');
  assert.ok(!audit.audit.some((a) => a.kind === 'marker'), 'no discarded marker ops');
});

test('S15-03 the title adapter routes confirm/message paint through the native owner', async () => {
  const calls = [];
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title', key: () => 'menu', paintMenu: async () => ({}), resetMenu: () => {},
      paintStart: async () => ({}), openStart: () => {}, startMoved: () => {}, startReady: () => true,
      openConfirm: () => {},
      // The native boot painter awaits art loads even with warm caches; the
      // double keeps one internal await so the tick contract is observable.
      paintConfirm: async (options) => { await new Promise((r) => setTimeout(r, 0)); calls.push(options); return { kind: `rop3-start-${options.kind}-native`, audit: [] }; },
    },
    session: {
      titleHasSave: () => true, titleActivate: () => {}, titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {}, titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().confirmKind, 'continue');
  assert.equal(adapter.paint().kind, 'rop3-start-confirm-native');
  // MainFrame_Render @0x6e654: the owner Render (@0x6e66c) completes before
  // the MissionData_drawPop tail (@0x6e674), so the tick returns the
  // in-flight owner paint and resolves only after it completes.
  const painted = adapter.tick(50);
  assert.equal(typeof painted?.then, 'function', 'confirm tick returns the paintConfirm promise');
  assert.equal(await painted, 1);
  assert.equal(calls.length, 1, 'the confirm frame is painted by titleNative.paintConfirm before the tick resolves');
  assert.equal(calls[0].kind, 'continue');
  assert.equal(calls[0].yesNoSel, 1);
  assert.equal(calls[0].mainSel, 0);
  assert.equal(typeof calls[0].texts, 'function');
});

test('S15-03 keyboard confirmation movement calls startMoved and boot paints cursor action 0', async () => {
  const { renderer } = bootHarness();
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (n) => readJson(path.join(A3, n)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  let startMovedCalls = 0;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title',
      key: () => 'menu',
      paintMenu: async () => ({}),
      resetMenu: () => {},
      paintStart: async () => ({}),
      openStart: () => {},
      startMoved: () => {
        startMovedCalls += 1;
        boot.startMenuMoved();
      },
      startReady: () => true,
      openConfirm: (kind) => boot.openStartConfirm(kind),
      paintConfirm: async (options) => boot.paintStartConfirm(options),
    },
    session: {
      titleHasSave: () => true,
      titleActivate: () => {},
      titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  adapter.handleKey('OK'); adapter.handleKey('OK'); adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  const initialPaint = await boot.paintStartConfirm();
  const initialCursor = initialPaint.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.equal(initialCursor.action, 1, 'initial cursor action is 1 (MenuFrame_changeCMCursorEff(0, 1) @0x77258)');
  assert.equal(startMovedCalls, 0);

  // Key 'right': MainMenu_KeyYesNoLR @0x6f4ec calls MenuFrame_changeCMCursorEff(0, 0)
  const keyResult = adapter.handleKey('right');
  assert.equal(keyResult, 'move');
  assert.equal(startMovedCalls, 1, 'MainMenu_KeyYesNoLR @0x6f4ec calls titleNative.startMoved');

  const afterPaint = await boot.paintStartConfirm();
  const afterCursor = afterPaint.audit.find((a) => a.kind === 'sprite' && a.sprite === 'CMEFF');
  assert.deepEqual([afterCursor.action, afterCursor.cell], [0, 0], 'MenuFrame_changeCMCursorEff(0, 0) draws action 0 cell 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-title-confirm-selection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-title-confirm-selection", async () => {
/** S15-03 — horizontal keys toggle Yes/No selection (MainMenu_KeyYesNoLR).
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainMenu_KeyYesNoLR @0x6f4a0-0x6f4f4 (called by ContinueMenu_KeyPressed @0x8f21c,
 *     RestartQ_KeyPressed @0x8f2a0, RestartMenu_KeyPressed @0x8f320, GameInit_KeyPressed @0x8f19c):
 *     0x6f4a4 cmp r0, #0x34
 *     0x6f4a8 cmpne r3, #1 (where r3 = r0 + 4, so r0 == -3 matches)
 *     0x6f4bc bls 0x6f4d0
 *     0x6f4c0 cmp r0, #0x36 (or r0 == -4 matches via r3 = 0 <= 1)
 *     0x6f4c4 beq 0x6f4d0
 *     0x6f4d0 ldrb r2, [r3]       ; r3 = _isYesNoLSel pointer
 *     0x6f4dc cmp r2, #0
 *     0x6f4e0 movne r2, #0
 *     0x6f4e4 moveq r2, #1
 *     0x6f4e8 strb r2, [r3]       ; unconditionally TOGGLES 0 <-> 1
 *     0x6f4ec bl MenuFrame_changeCMCursorEff(0, 0) @0x77258
 *
 *  The port assigned selection by direction (LEFT -> 1, RIGHT -> 0).
 *  Native LEFT from 1 yields 0 and RIGHT twice yields 0, 1;
 *  the port previously yielded 1 and 0, 0 respectively.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const CONTENT = readJson(path.join(A3, 'content.json'));
const LAYOUTS = loadTouchLayouts(readJson(path.join(A3, 'shell-records.json')));

test('S15-03 keyYesNo toggles selection on every horizontal key code', () => {
  // MainMenu_KeyYesNoLR @0x6f4a0: LEFT (-3, 0x34) and RIGHT (-4, 0x36) all toggle
  for (const code of [ROP3_KEYS.LEFT, ROP3_KEYS.LEFT_ALT, ROP3_KEYS.RIGHT, ROP3_KEYS.RIGHT_ALT]) {
    const fromLeft = keyYesNo(createYesNo({ isYesNoLSel: 1 }), code);
    assert.equal(fromLeft.consumed, true);
    assert.equal(fromLeft.state.isYesNoLSel, 0, `key ${code} from 1 must toggle to 0`);

    const fromRight = keyYesNo(createYesNo({ isYesNoLSel: 0 }), code);
    assert.equal(fromRight.consumed, true);
    assert.equal(fromRight.state.isYesNoLSel, 1, `key ${code} from 0 must toggle to 1`);
  }
});

test('S15-03 title adapter confirmation toggles on horizontal keys and repeat', async () => {
  const confirmPaints = [];
  let activated = null;
  const adapter = createRoP3TitleAdapter({
    ctx: { canvas: { width: 240, height: 400 } },
    touch: () => LAYOUTS,
    content: () => CONTENT,
    assets: () => ({}),
    publish: () => {},
    titleNative: {
      paint: async () => 'title',
      key: () => 'menu',
      paintMenu: async () => ({}),
      resetMenu: () => {},
      paintStart: async () => ({}),
      openStart: () => {},
      startMoved: () => {},
      startReady: () => true,
      openConfirm: () => {},
      paintConfirm: async (options) => {
        confirmPaints.push(options);
        return { kind: `rop3-start-${options.kind}-native`, audit: [] };
      },
    },
    session: {
      titleHasSave: () => true,
      titleActivate: (target) => { activated = target; return true; },
      titleReadData: () => ({ hasKg: false }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });

  adapter.mount();
  // Open start menu, then select continue (mainSel: 0, startSel: 1 -> confirm 'continue')
  adapter.handleKey('OK');
  adapter.handleKey('OK');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'confirm');
  assert.equal(adapter.status().confirmKind, 'continue');

  // Initial paint has yesNoSel: 1 (ContinueMenu_OnMsgOpen @0x8c458 sets _isYesNoLSel = 1)
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints.length, 1);
  assert.equal(confirmPaints[0].yesNoSel, 1, 'initial continue confirmation opens with selection 1 (예)');

  // Press 'left': native MainMenu_KeyYesNoLR @0x6f4ec toggles 1 -> 0
  const rLeft1 = adapter.handleKey('left');
  assert.equal(rLeft1, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0, 'LEFT from 1 toggles selection to 0 (아니오)');

  // Repeat 'left': toggles 0 -> 1
  const rLeft2 = adapter.handleKey('left');
  assert.equal(rLeft2, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 1, 'repeat LEFT from 0 toggles selection back to 1 (예)');

  // Press 'right': toggles 1 -> 0
  const rRight1 = adapter.handleKey('right');
  assert.equal(rRight1, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0, 'RIGHT from 1 toggles selection to 0 (아니오)');

  // Repeat 'right': toggles 0 -> 1
  const rRight2 = adapter.handleKey('right');
  assert.equal(rRight2, 'move');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 1, 'repeat RIGHT from 0 toggles selection back to 1 (예)');

  // Toggle once more to 0 (아니오) and press OK -> choice is 1 ('no' / cancel), returns to start without activating run
  adapter.handleKey('right');
  adapter.tick(50);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(confirmPaints[confirmPaints.length - 1].yesNoSel, 0);

  const rOk = adapter.handleKey('OK');
  assert.equal(rOk, 'confirm-back', 'OK on selection 0 (아니오) cancels back to start');
  assert.equal(activated, null, 'run activation did not trigger');
  assert.equal(adapter.status().phase, 'start');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s15-title-confirm-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s15-title-confirm-touch", async () => {
/** S15-02 — the title confirmation screens hit-test their OWN td/T_D_MM page.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - ContinueMenu_OnMsgOpen @0x8c44c: stuSetPage(8) at 0x8c4c0 (the B at
 *     0x8c4c0 jumps to stuSetPage @0x90154); GameInit_OnMsgOpen @0x8c3b4
 *     attaches page 8 at 0x8c428.
 *   - RestartMenu_OnMsgOpen @0x8c57c: stuSetPage(5) at 0x8c5f0.
 *   - RestartQ_OnMsgOpen @0x8c4e4: stuSetPage(6) at 0x8c558.
 *   - StartMenuCommon_checkTouchPoint @0x8c268 (called by
 *     StartMenu_RenderCommon @0x8e9e0 after the draw): act 15000 ->
 *     MainFrame_KeyPressed(-16) at 0x8c324-0x8c328 (the back zones); acts
 *     15001/15002 are the LEFT(예)/RIGHT(아니오) sides of the two-state
 *     _isYesNoLSel cursor (0x8c2b0-0x8c31c: same side -> -5, other -> move).
 *  The declared pages are the shipped td/T_D_MM record; the page-0 acts
 *  15000/15001 belong to the SurveyMain prompt, not these cards.
 *
 *  The adapter is driven through its real phase machine (title -> main menu ->
 *  StartMenu -> confirm) with the real decoded td/ bank.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'), 'utf8'));
const LAYOUTS = loadTouchLayouts(SHELL);
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'content.json'), 'utf8'));

function title() {
  const seam = [];
  const adapter = createRoP3TitleAdapter({
    touch: () => LAYOUTS,
    content: () => CONTENT,
    publish: () => {},
    session: {
      titleHasSave: () => true,
      titleActivate: (target) => { seam.push(target); },
      titleReadData: () => ({ hasKg: true, floor: 1, roomTitle: 'room', charName: 'char', timeText: '00:00:00' }),
      titleOnPhase: () => {},
      titleTouchSfx: () => {},
    },
  });
  adapter.mount();
  return { adapter, seam };
}
/** Title_Render's exit -> MainMenu_OnMsgOpen(1); row 0 (StartMenu) opens. */
function toStart(adapter) {
  assert.equal(adapter.handleKey('OK'), 'title-to-menu');
  assert.equal(adapter.handleKey('OK'), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
}
function toContinue(adapter) {
  toStart(adapter);
  assert.equal(adapter.status().startSel, 1, 'saved run: StartMenu cursor opens on 불러오기');
  assert.equal(adapter.handleKey('OK'), 'confirm:continue');
}
function toRestart(adapter) {
  toStart(adapter);
  adapter.handleKey('up'); // 1 -> 0 (처음부터); with a save this opens RestartMenu
  assert.equal(adapter.handleKey('OK'), 'confirm:restart');
}
function toGameInit(adapter) {
  toStart(adapter);
  adapter.handleKey('down'); adapter.handleKey('down'); adapter.handleKey('down'); // 1 -> 4 게임 초기화
  assert.equal(adapter.status().startSel, 4);
  assert.equal(adapter.handleKey('OK'), 'confirm:gameinit');
}

test('S15-02 Continue attaches td/T_D_MM page 8: YES resolves, back zones cancel', () => {
  { // page 8 YES = [49,108) x [271,304) (act 15001).
    const { adapter, seam } = title();
    toContinue(adapter);
    assert.equal(adapter.status().confirmKind, 'continue');
    assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
    adapter.paint();
    assert.deepEqual(seam, ['confirm:continue:yes']);
    assert.equal(adapter.status().phase, 'start');
  }
  { // page 8 right softkey back zone [190,90) x [240,130) (act 15000 -> -16).
    const { adapter, seam } = title();
    toContinue(adapter);
    assert.equal(adapter.handlePointer(210, 110), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().phase, 'start');
    assert.equal(adapter.status().confirmKind, null);
    assert.deepEqual(seam, [], 'a back-zone tap is the -16 cancel, never an answer');
  }
  { // page 8 bottom back strip [0,339) x [240,402) (act 15000).
    const { adapter } = title();
    toContinue(adapter);
    assert.equal(adapter.handlePointer(120, 390), 'touch-pending');
    adapter.paint();
  }
});

test('S15-02 page-0 SurveyMain rects no longer leak into the confirmations', () => {
  const { adapter, seam } = title();
  toContinue(adapter);
  // Page 0's NO rect is [131,190) x [273,306); page 8's NO is
  // [130,189) x [271,304). (189,305) is inside the old rect only.
  assert.equal(adapter.handlePointer(189, 305), 'touch-pending');
  adapter.paint();
  assert.deepEqual(seam, []);
  // The same pixel IS a page-0 NO hit: the two-tap cursor rule would have
  // moved the selection (the defect this pins).
  const page0 = LAYOUTS['td/T_D_MM'].pages[0];
  const hit0 = page0.zones.find((z) => 189 - page0.originX >= z.x1 && 189 - page0.originX < z.x2
    && 305 - page0.originY >= z.y1 && 305 - page0.originY < z.y2);
  assert.equal(hit0?.act, 15001, 'fixture sanity: the old page-0 NO rect covers the pixel');
});

test('S15-02 Restart (page 5) and the RestartQ warning (page 6) use their own pages', () => {
  { // RestartMenu_OnMsgOpen @0x8c5f0 page 5; its back zone is act 15000.
    const { adapter } = title();
    toRestart(adapter);
    assert.equal(adapter.handlePointer(210, 110), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().phase, 'start');
  }
  { // page 5 YES [48,107) x [272,305); initial _isYesNoLSel = 0 -> move, then resolve.
    const { adapter, seam } = title();
    toRestart(adapter);
    assert.equal(adapter.handlePointer(80, 280), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.handlePointer(80, 280), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.status().confirmKind, 'restartQ');
    // RestartQ page 6 YES [40,99) x [254,287) (ignored while page 0 was used).
    assert.equal(adapter.handlePointer(80, 260), 'touch-pending');
    adapter.paint();
    assert.equal(adapter.handlePointer(80, 260), 'touch-pending');
    adapter.paint();
    assert.deepEqual(seam, ['confirm:restart:save']);
  }
});

test('S15-02 GameInit attaches page 8 as well', () => {
  const { adapter, seam } = title();
  toGameInit(adapter);
  // GameInit_OnMsgOpen @0x8c3c0 stores _isYesNoLSel = 0: the first YES tap
  // moves the cursor, the second resolves (page 8 act 15001 @0x8c2f4).
  assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
  adapter.paint();
  assert.equal(adapter.handlePointer(80, 271), 'touch-pending');
  adapter.paint();
  assert.deepEqual(seam, ['confirm:gameinit:save']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s16-audio-parity.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s16-audio-parity", async () => {
/** S16 audio/vibration pack-3 parity pins (round 1).
 *
 *  Every expectation is re-derived from the APK's guest libroomofprey3.arm32
 *  (see the per-test address comments) and driven through the production
 *  modules: src/packs/rop3/core/audio-policy.js, plus exact AST slices of src/app.js's host
 *  closures (drainRoP3Audio / applyRoP3RunLanding / resolveRoP3Minigame /
 *  rop3GameSlice / rop3OnAppShow) with a real RoP3GameSession where the
 *  finding names the host. No scratch/ file is read.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');

/* ----------------------------------------------------- production slices -- */

const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const PRODUCTION = new Set([
  'sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding',
  'resolveRoP3Minigame', 'rop3GameSlice', 'rop3OnAppShow', 'rop3OnAppHide',
  'rop3TitleLeafSlice', 'rop3FrontSlice', 'rop3CollectionSlice',
]);
const slices = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && PRODUCTION.has(node.id?.name)) {
    // sceneMusicByte exists for pack 2 and pack 3; the pack-3 host closure is
    // the later declaration, so keep the last occurrence.
    slices.set(node.id.name, APP_SRC.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SRC, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of ['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3OnAppShow', 'rop3OnAppHide', 'rop3TitleLeafSlice', 'rop3FrontSlice', 'rop3CollectionSlice']) {
  assert.ok(slices.has(name), `missing production function ${name}`);
}

function runSlice(names, ctx) {
  const code = [...names].filter((n) => slices.has(n)).map((n) => slices.get(n)).join('\n');
  const exposed = [...names].filter((n) => slices.has(n));
  vm.runInContext(`${code}\nglobalThis.__slice = { ${exposed.join(', ')} };`,
    vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

/* ------------------------------------------------------------ fixtures -- */

const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8')));
const REAL_MAPS = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
const DIMS = new Map([...Array(256).keys()].map((id) => [id, { w: 275, h: 206 }]));

function realSession() {
  return new RoP3GameSession({
    maps: REAL_MAPS, sprites: [], imageDimensions: DIMS, gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

function syntheticSession({ conds = ['00'], funcs = [''], header = null, id = 0 } = {}) {
  const map = {
    id, imageId: 0, doors: [],
    ...(header ? { header } : {}),
    conditions: { count: conds.length, chunks: conds.map((hex, i) => ({ id: i, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, i) => ({ id: i, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

/** Recorder players: create/play/pause/load are observable and no media runs. */
function recorder() {
  const log = [];
  const made = [];
  const createPlayer = (src) => {
    const name = path.basename(src);
    const el = {
      src, loop: false, volume: 1, playing: false, preload: '',
      play() { this.playing = true; log.push(['play', name]); return Promise.resolve(); },
      pause() { this.playing = false; log.push(['pause', name]); },
      load() { log.push(['load', name]); },
    };
    made.push(el);
    log.push(['create', name]);
    return el;
  };
  return { log, made, createPlayer };
}

function makeAdapter(rec = recorder()) {
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();
  rec.log.length = 0;
  rec.made.length = 0; // drop the startup S_EFF bank from the per-test element list
  return { adapter, rec };
}

/* -------------------------------------------------- S16-02 landing BGM -- */

test('S16-02: a save landing stamps the scene header, runs the entry tick, then asserts BG02', async () => {
  // Map_eventSceneInfo @0x722c0 stamps SCR[4] into _iSceneBgmIdx/@0x722f4 and
  // _iBgmIdx/@0x722f8 without playback; EventMgr_onMsgMapEvent @0x4c41c runs
  // the initial entry tick at @0x4c430 and only then calls EventMgr_setPlayBg
  // at @0x4c448-@0x4c44c. Scene 10's VFS header byte 4 is 2 and its regular
  // entry f0 is a single op62 (title banner), so the final assertion plays BG02.
  const s = realSession();
  const { adapter, rec } = makeAdapter();
  const ctx = {
    canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: undefined },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    rop3RenderRoomWithBand: async () => ({}), rop3ResetWorldNav() {},
    importRoP3RunRecord() {}, rop3Host: { audio: adapter, saves: { saveProfile() {} } },
    requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
  };
  runSlice(['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding'], ctx);
  await ctx.__slice.applyRoP3RunLanding({ run: { mapId: 10 } }, {});
  assert.equal(ctx.canvas.dataset.rop3SaveError, undefined, 'the landing must not fail');
  assert.equal(ctx.canvas.dataset.rop3AudioDrainError, undefined, 'the drain must not fail');
  assert.equal(s.mapId, 10);
  assert.equal(adapter.status().policy.requestedBgmIdx, 2, 'the landed header stamps request 2');
  assert.equal(adapter.status().policy.sceneBgmIdx, 2);
  assert.equal(adapter.status().bgmId, 2, 'the native final assertion starts BG02');
  assert.deepEqual(rec.log.filter(([op]) => op === 'play').map(([, name]) => name),
    [path.basename(bgmSrc(2))]);
});

/* ------------------------------------------- S16-17 map-entry ordering -- */

test('S16-17: an entry op91 override is applied before the map assertion, preserving the same BGM', async () => {
  // Map_eventSceneInfo only stamps. EventMgr_onMsgMapEvent @0x4c430 executes
  // the entry tick before asserting @0x4c448-@0x4c44c; scene 9's header byte 4
  // is 255 but its post-intro entry f1 begins op91(2) (@0x45c10), so the
  // existing BG02 (scene 10 header 2) is reasserted at the same position.
  const s = realSession();
  const { adapter, rec } = makeAdapter();
  const ctx = {
    canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: undefined },
    rop3: { session: s, enterScene: (id) => s.loadMap(id), classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    rop3RenderRoomWithBand: async () => ({}), rop3ResetWorldNav() {},
    importRoP3RunRecord() {}, rop3Host: { audio: adapter, saves: { saveProfile() {} } },
    requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
  };
  runSlice(['sceneMusicByte', 'drainRoP3Audio', 'applyRoP3RunLanding'], ctx);
  await ctx.__slice.applyRoP3RunLanding({ run: { mapId: 10 } }, {});
  for (let i = 0; i < 40 && s.wait !== null; i += 1) s.tick(50);
  assert.equal(s.wait, null, 'scene 10 reaches room idle');
  assert.equal(adapter.status().bgmId, 2);
  rec.log.length = 0;
  // scene 9's own introductory f0 writes event92 at byte 328 (op96(92,0,1));
  // the normal room-door return then takes the f1 entry (op91(2) at byte 0).
  setSwitchEventRop3(s.game, 92, 1);
  s.loadMap(9);
  ctx.__slice.drainRoP3Audio();
  assert.equal(s.mapId, 9);
  assert.deepEqual(rec.log, [], 'header 255 -> entry 91(2) -> assert 2 never stops or restarts BG02');
  assert.equal(adapter.status().bgmId, 2);
  assert.equal(adapter.status().policy.requestedBgmIdx, 2);
});

/* --------------------------------------- S16-03 minigame return audio -- */

test('S16-03: real scene 61 minigame 7 return scripts (success and failure) stay silent through the first dialogue', async () => {
  // MiniGame_ExitMiniGame @0x7d538 arms _mapToLoad(origin) @0x7d598/@0x7d59c
  // and LoadFrame_setLoadWhat(4) @0x7d5a0 -> Map_loadMap -> Map_eventSceneInfo
  // @0x722c0. Scene 61's VFS header byte 4 is 255 (silence). Native
  // EventMgr_OnMsgEvent @0x4c41c installs EventMgr_Proc @0x49924 and
  // EventMgr_Render @0x4c024, not GameFrame_Process @0x51ef8. Shipped return
  // scripts f25 (success) and f24 (failure) do not request op91(4) until byte 27/11,
  // after dialogues 75/72. Gating firstDraw on true room idle keeps both dialogues silent.
  for (const success of [true, false]) {
    const s = realSession();
    s.loadMap(61);
    while (s.wait !== null || s.funcQueue.length > 0) {
      if (s.wait === 'dialogue') s.advanceDialogue();
      s.tick(50);
    }
    s.effects.length = 0; // drain initial map-entry effects

    const { adapter, rec } = makeAdapter();
    adapter.handle({ type: 'opcode', opcode: 91, operand: 4 }); // room BGM before minigame
    assert.equal(adapter.status().bgmId, 4);

    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', slot: 7 };

    const ctx = {
      canvas: { dataset: {} }, rop3Fx: { seen: 0, lastMap: 61 },
      rop3Mini: { slot: 7, state: { done: false, success } },
      rop3: { session: s, classifyEffect: classifyRoP3Effect, pack3: { scenario }, syncSceneFromVm() {} },
      rop3Session: { minigameResolve: (pack) => s.resolveMinigame(pack) },
      rop3RenderRoomWithBand: async () => {}, rop3ResetWorldNav() {},
      disposeRoP3MiniGame() {}, ROP3_MG_SUC_SWITCH: SUC_SWITCH, ROP3_MG_FAIL_SWITCH: FAIL_SWITCH,
      getSwitchEventRop3, rop3Host: { audio: adapter, saves: {} },
      requestRoP3QuickSave() {}, publishRoP3VmState() {}, notify() {},
      rop3SliceBusy: false, rop3GameStarted: true,
      rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
      rop3Shell: { menu: null, leaf: null, collection: null },
      rop3SelectFrameNo: 0, rop3DialoguePaging: { pageIndex: 0 },
      syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
      rop3PaintWaitOverlays() {}, syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
      rop3PaintRoomAndDialogue: async () => {},
    };
    runSlice(['sceneMusicByte', 'drainRoP3Audio', 'resolveRoP3Minigame', 'rop3GameSlice'], ctx);
    rec.log.length = 0;
    await ctx.__slice.resolveRoP3Minigame(ctx.rop3Mini.state);
    assert.equal(s.mapId, 61);
    assert.equal(adapter.status().bgmId, 4, 'BG04 continues playing on resolve before loader frame (S13-02)');
    assert.equal(adapter.status().policy.requestedBgmIdx, 4, 'requested BGM remains 4 during acknowledgement');

    let sliceCount = 0;
    while (s.wait !== 'dialogue' && sliceCount < 20) {
      await ctx.__slice.rop3GameSlice();
      sliceCount += 1;
    }
    assert.equal(s.wait, 'dialogue', 'reached return dialogue');
    assert.equal(s.dialogue?.rawText, success ? '}문을 양 옆으로 열어젖혔다.&' : '}문을 열어젖히기엔 힘이 부족했다.&');
    assert.equal(adapter.status().bgmId, null, `${success ? 'success' : 'failure'} dialogue must be silent`);
    assert.equal(adapter.status().policy.requestedBgmIdx, -1);
  }
});

/* ------------------------------------------- S16-08 + S16-18 volume -- */

test('S16-08/S16-18: volume OFF mutes only the retained latest stream of each sample', () => {
  // SM_SetVolume @0x8a27c stores the cell then live-applies (@0x8a2a4-
  // @0x8a2b0) through AndroidService::setSoundVolume -> AudioBridge.call
  // (applySoundVolume code_off 0x3c1d4 pc27-41), which walks each sample's ONE
  // retained streamId. playSound code_off 0x3c480 pc24 overwrites that id, so
  // older overlapping instances keep their old gain (the S16-18 original bug).
  const { adapter, rec } = makeAdapter();
  adapter.handle({ type: 'options', row: 0, value: 5 }); // ping 1 (full)
  adapter.handle({ type: 'options', row: 1, value: 0 }); // BGM off: no ping
  adapter.handle({ type: 'options', row: 1, value: 1 }); // ping 2 (full)
  adapter.handle({ type: 'options', row: 2, value: 0 }); // EFFECT off: no ping
  adapter.handle({ type: 'options', row: 2, value: 1 }); // ping 3 (full)
  const pings = rec.made.filter((el) => el.src === sfxSrc(0));
  assert.equal(pings.length, 3, 'three option feedback pings (S_EFF_00)');
  assert.deepEqual(pings.map((el) => el.volume), [1, 1, 1]);
  adapter.handle({ type: 'options', row: 0, value: 0 }); // the volume OFF tap
  const after = rec.made.filter((el) => el.src === sfxSrc(0));
  assert.equal(after.length, 4, 'the OFF tap itself issues its own feedback ping');
  assert.deepEqual(after.slice(0, 3).map((el) => el.volume), [1, 1, 0],
    'S16-08: the retained latest ping is muted; S16-18: the two older tails stay audible');
  assert.equal(after[3].volume, 0, 'the new feedback ping is created at the OFF level');
});

/* --------------------------------------------------- S16-09 hide SFX -- */

test('S16-09: hiding stops the BGM but leaves ordinary one-shot effects running', () => {
  // MainFrame_HideNotify @0x6e5f4 invokes the installed GameFrame_HideNotify
  // @0x50180 / MainFrame_GameHideNotifySM @0x6e584 and tails SM_StopSound
  // @0x8a438 -> StopBgmSound @0x8a3c8, which touches only _pBgmClip. No
  // SoundPool clip is paused/freed; ResumeSound @0x8a1ac only considers
  // effect ids 126/127 (absent from the shipped scripts).
  const { adapter, rec } = makeAdapter();
  adapter.handle({ type: 'mapHeader', music: 4 });
  adapter.handle({ type: 'bgmReassert' });
  adapter.handle({ type: 'opcode', opcode: 92, operand: 31 });
  const sfxEl = rec.made.find((el) => el.src === sfxSrc(31));
  assert.equal(sfxEl.playing, true);
  rec.log.length = 0;
  adapter.suspend();
  assert.equal(sfxEl.playing, true, 'the one-shot is not paused on hide');
  assert.equal(adapter.status().sfxLive, 1);
  assert.equal(rec.log.some(([op, name]) => op === 'pause' && name === path.basename(sfxSrc(31))), false);
  rec.log.length = 0;
  adapter.resume({ inGame: true });
  assert.equal(sfxEl.playing, true, 'returning does not discard the one-shot tail');
  assert.equal(adapter.status().sfxLive, 1);
});

/* ------------------------------------- S16-10 in-game stale-latch show -- */

test('S16-10: an in-game foreground after a scripted release re-arms the loaded latch and the polls restore it', () => {
  // MainFrame_GameShowNotifySM @0x6e534 tails SM_PlayBg(1) only when
  // _bInGame != 0; PlayBgmSound @0x8a4bc with a null clip arms
  // _bBgmPlaying/_currentBgmClipIdx @0x8a51c-@0x8a540. CheckAndPlayBGM
  // @0x8a7e8 then reloads on one poll (res_loadBGMSound @0x8a7cc) and plays on
  // the next, although _iBgmIdx stays -1.
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 91, operand: 1 }); // BG01, scene 0 f1 @47
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 }); // release @121
  assert.equal(adapter.status().bgmId, null);
  adapter.suspend(); // the preceding hide (MainFrame_HideNotify -> SM_StopSound)
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: true,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: adapter },
  };
  runSlice(['rop3OnAppShow'], ctx);
  ctx.rop3OnAppShow();
  assert.equal(adapter.status().bgmId, null, 'ShowNotify arms the stale latch without a host play');
  assert.equal(adapter.status().policy.bgmArmed, true);
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, '_iBgmIdx stays -1');
  adapter.poll();
  assert.equal(adapter.status().bgmId, null, 'poll 1 only reloads (res_loadBGMSound)');
  assert.equal(adapter.status().policy.clipLoaded, true);
  adapter.poll();
  assert.equal(adapter.status().bgmId, 1, 'poll 2 starts the loaded clip');
});

/* -------------------------------------- S16-12 universal post-flush poll -- */

test('S16-12: timerCB Process->Render->Flush->Poll boundary (title paint before play; help/options foreground restores BG00)', async () => {
  // timerCB 0x7ea68/0x7ea6c/0x7ea98/0x7ea9c is Process -> Render -> Flush -> Poll.
  // 1) Main menu paint must finish before the universal post-flush poll starts BG00:
  //    playIndex > paintIndex is true through the production slice and title adapter.
  // 2) Help/Options main opens retain the clip; the universal post-flush poll
  //    after title leaf paint restarts BG00 (bgmId becomes 0, not null).
  const order = [];
  const titleNative = {
    paintMenu: () => new Promise((resolve) => {
      setTimeout(() => { order.push('paint:title'); resolve({ kind: 'painted' }); }, 10);
    }),
    paintStart: () => Promise.resolve({}),
    paint: () => Promise.resolve('menu'),
    key: () => 'menu',
    resetMenu() {},
  };
  const title = createRoP3TitleAdapter({
    titleNative,
    publish: () => {},
    assets: () => null,
    session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
  });
  title.mount();
  title.openMainMenu();

  const { adapter: mainAdapter } = makeAdapter();
  mainAdapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(mainAdapter.status().bgmId, 0);
  mainAdapter.suspend();
  assert.equal(mainAdapter.status().bgmId, null);
  mainAdapter.resume({ inGame: false });

  const wrappedMain = {
    ...mainAdapter,
    poll() {
      const before = mainAdapter.status().bgmId;
      mainAdapter.poll();
      if (before === null && mainAdapter.status().bgmId !== null) {
        order.push('play:bgm');
      }
    },
  };
  const mainCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: wrappedMain, title },
    rop3Shell: { front: null, collection: null, titleLeaf: null },
    rop3SliceBusy: false,
  };
  runSlice(['rop3GameSlice'], mainCtx);
  await mainCtx.__slice.rop3GameSlice();
  const paintIndex = order.indexOf('paint:title');
  const playIndex = order.indexOf('play:bgm');
  assert.ok(paintIndex >= 0, 'title paint occurred');
  assert.ok(playIndex >= 0, 'bgm play occurred');
  assert.ok(playIndex > paintIndex, 'paint completes before post-flush poll starts play');

  // Help / Options leaf:
  const leafOrder = [];
  const { adapter: leafAdapter } = makeAdapter();
  leafAdapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(leafAdapter.status().bgmId, 0);
  leafAdapter.suspend();
  assert.equal(leafAdapter.status().bgmId, null);

  const leafCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    playtimePauseRoP3() {}, rop3PlayClock: {}, rop3: { session: { game: {} } },
    rop3Host: { audio: leafAdapter },
    rop3Shell: { front: null, collection: null, titleLeaf: { kind: 'opt', paper: { changePaperState() {} }, st: { sel: [] }, mainSel: 0 } },
    rop3SliceBusy: false,
    rop3TitleLeafSlice: async () => { leafOrder.push('paint:leaf'); },
  };
  runSlice(['rop3OnAppShow', 'rop3GameSlice'], leafCtx);
  leafCtx.__slice.rop3OnAppShow();
  assert.equal(leafAdapter.status().bgmId, null, 'foreground notification itself issues no play');
  await leafCtx.__slice.rop3GameSlice();
  assert.deepEqual(leafOrder, ['paint:leaf'], 'leaf painted');
  assert.equal(leafAdapter.status().bgmId, 0, 'post-flush poll after title leaf paint restarts BG00');
});

const NON_GAME_OWNERS = ['front', 'collection', 'titleLeaf', 'title', 'start', 'menu'];
const GAME_OWNERS = ['room-idle', 'gameover', 'credits'];

function setupNonGameOwner(ownerName) {
  let finishPaint = null;
  let paintsStarted = 0;
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  adapter.suspend();
  adapter.resume({ inGame: false });
  const order = [];
  let pollCount = 0;
  const wrappedAudio = {
    ...adapter,
    poll() {
      pollCount += 1;
      const before = adapter.status().bgmId;
      adapter.poll();
      if (before === null && adapter.status().bgmId !== null) order.push('play:bgm');
    },
  };

  const frontObj = { from: null };
  const collObj = { view: 'ending', end: {}, coll: { cnt: { end: 0 } } };
  const leafObj = { kind: 'opt', paper: { changePaperState() {} }, st: { sel: [] }, mainSel: 0 };

  const paintHandler = () => {
    paintsStarted += 1;
    order.push('paint-start');
    return new Promise((resolve) => {
      finishPaint = (val) => {
        order.push('paint-end');
        resolve(val ?? { paperMot: 1, calls: [] });
      };
    });
  };

  let titleAdapter = null;
  if (['title', 'start', 'menu'].includes(ownerName)) {
    const titleNative = {
      paint: ownerName === 'title' ? paintHandler : () => Promise.resolve(),
      paintStart: ownerName === 'start' ? paintHandler : () => Promise.resolve(),
      paintMenu: ownerName === 'menu' ? paintHandler : () => Promise.resolve(),
      openStart: () => {},
      key: () => 'title',
      startReady: () => true,
      resetMenu() {},
    };
    titleAdapter = createRoP3TitleAdapter({
      titleNative,
      publish: () => {},
      session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
    });
    titleAdapter.mount();
    if (ownerName === 'menu') {
      titleAdapter.openMainMenu();
    } else if (ownerName === 'start') {
      titleAdapter.openMainMenu();
      titleAdapter.handleKey('OK');
    }
  }

  let tokenValid = true;
  const ctx = {
    gate: { isCurrent: () => tokenValid }, token: 1, rop3AppHidden: false, rop3GameStarted: false,
    rop3SliceBusy: false,
    rop3Shell: {
      front: ownerName === 'front' ? frontObj : null,
      collection: ownerName === 'collection' ? collObj : null,
      titleLeaf: ownerName === 'titleLeaf' ? leafObj : null,
    },
    rop3Host: {
      audio: wrappedAudio,
      front: { frame: () => ({ describe: 'test', mode: 'test', surface: 'rank' }) },
      title: titleAdapter ?? { status: () => ({ menuSel: 0 }) },
      vibe: { cancel() {} },
    },
    rop3FrontPending: null,
    rop3CollPending: null,
    rop3TitleLeafPending: null,
    rop3NotebookTextOf: () => '', rop3Catalogs: {}, canvas: { dataset: {} },
    rop3CatNs: {}, rop3SafeSwitch: () => 0, rop3CollEndOn: () => 0, getEndSection: () => 0,
    rop3NbTextWidth: () => 0, describeRoP3EndingNative: () => ({}),
    rop3NbKwCtx: () => ({ getSwitchKeyword: () => 0 }),
    rop3OptionCells: () => [0, 0, 0, 0, 0, 0, 0, 1],
    rop3HelpLines: () => 6,
    rop3HelpPageScroll: (lines, { step }) => Math.max(0, Math.ceil(lines / (step || 6)) - 1),
    rop3ShellText: () => '',
    rop3: {
      session: { game: {} },
      paintFrontFrame: paintHandler,
      paintCollectionFrame: paintHandler,
      paintTitleLeafFrame: paintHandler,
    },
  };

  runSlice(['rop3FrontSlice', 'rop3CollectionSlice', 'rop3TitleLeafSlice', 'rop3OnAppHide', 'rop3GameSlice'], ctx);

  return {
    ctx, adapter, order,
    getPollCount: () => pollCount,
    getPaintsStarted: () => paintsStarted,
    finishPaint: () => finishPaint && finishPaint(),
    invalidateToken: () => { tokenValid = false; },
  };
}

function setupGameOwner(ownerName, { armedUnloaded = false } = {}) {
  let finishPaint = null;
  let pollCount = 0;
  const { adapter } = makeAdapter();
  if (armedUnloaded) {
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
    adapter.handle({ type: 'opcode', opcode: 28 });
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
  } else {
    adapter.handle({ type: 'opcode', opcode: 91, operand: 3 });
    adapter.suspend();
    adapter.resume({ inGame: true });
  }
  const wrappedAudio = {
    ...adapter,
    poll() {
      pollCount += 1;
      adapter.poll();
    },
  };

  let tokenValid = true;
  const snap = {
    wait: ownerName === 'room-idle' ? null : ownerName,
    error: false,
    dialogue: null,
  };

  const session = {
    mapId: 1,
    wait: snap.wait,
    funcQueue: [],
    snapshot: () => snap,
    tick() {},
    game: {},
  };

  const ctx = {
    gate: { isCurrent: () => tokenValid }, token: 1, rop3AppHidden: false, rop3GameStarted: true,
    rop3SliceBusy: false, rop3Shell: { menu: null, leaf: null, front: null, collection: null, titleLeaf: null },
    rop3Host: {
      audio: wrappedAudio,
      gameover: {
        tick() {},
        status: () => ({ freed: false }),
        paint: () => {},
      },
      credits: {
        tick() {},
        status: () => ({ done: false }),
        paint: () => {},
      },
      saves: {},
      vibe: { cancel() {} },
    },
    rop3Mini: null,
    rop3Fx: {},
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3SelectFrameNo: 0,
    rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
    publishRoP3VmState() {}, rop3PaintWaitOverlays() {}, rop3ResetWorldNav() {},
    syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
    ensureRoP3GameOverMount() {},
    ensureRoP3CreditsMount() {},
    rop3RenderRoomWithBand: () => new Promise((resolve) => {
      finishPaint = resolve;
    }),
    rop3PaintRoomAndDialogue: () => Promise.resolve(),
    canvas: { dataset: {} },
    rop3: { session },
  };

  runSlice(['drainRoP3Audio', 'rop3OnAppHide', 'rop3GameSlice'], ctx);

  return {
    ctx, adapter,
    getPollCount: () => pollCount,
    finishPaint: () => finishPaint && finishPaint(),
    invalidateToken: () => { tokenValid = false; },
  };
}

test('S16-12 regression: overlapping frame delivery during pending paint serializes through in-flight paint (every non-game owner)', async () => {
  // timerCB 0x7ea68 (Process), 0x7ea6c (Render), 0x7ea98 (Flush), 0x7ea9c (CheckPlayBGM), 0x7eaac (schedule next timer).
  // When a second frame arrives while paint is pending for any non-game owner (titleLeaf, front, collection,
  // or title adapter phases title/start/menu), the owner serializes through its in-flight paint promise.
  // Audio play must never occur before paint completes, and only one paint must be initiated.
  for (const owner of NON_GAME_OWNERS) {
    const h = setupNonGameOwner(owner);
    const p1 = h.ctx.__slice.rop3GameSlice();
    const p2 = h.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(h.getPaintsStarted(), 1, `${owner} overlap: exactly one paint started`);
    assert.equal(h.adapter.status().bgmId, null, `${owner} overlap: bgm null while paint in flight`);
    assert.deepEqual(h.order, ['paint-start'], `${owner} overlap: only paint-start before release`);
    h.finishPaint();
    await Promise.all([p1, p2]);
    assert.deepEqual(h.order, ['paint-start', 'paint-end', 'play:bgm'], `${owner} overlap: play strictly follows paint-end`);
    assert.equal(h.adapter.status().bgmId, 0, `${owner} overlap: bgm played after paint`);
  }

  // Game-started room-idle: rop3SliceBusy stops a second delivery from running a second slice while room paint is held.
  const hGame = setupGameOwner('room-idle');
  let roomPaintCalls = 0;
  const origPaint = hGame.ctx.rop3RenderRoomWithBand;
  hGame.ctx.rop3RenderRoomWithBand = () => {
    roomPaintCalls += 1;
    return origPaint();
  };
  const p1Game = hGame.ctx.__slice.rop3GameSlice();
  const p2Game = hGame.ctx.__slice.rop3GameSlice();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(hGame.getPollCount(), 1, 'room-idle overlap: exactly one pre-poll while paint is held');
  assert.equal(roomPaintCalls, 1, 'room-idle overlap: rop3SliceBusy prevented concurrent room paint');
  hGame.finishPaint();
  await Promise.all([p1Game, p2Game]);
  assert.equal(hGame.getPollCount(), 2, 'room-idle overlap: exactly two polls after completion');
});

test('S16-12 regression: hide during in-flight paint suppresses post-flush poll (every non-game owner stays silent)', async () => {
  // Native MainFrame_HideNotify 0x6e624 unsets the timer and 0x6e640 stops sound (SM_StopSound).
  // When rop3OnAppHide pauses BG00 during an in-flight paint for any non-game owner, completion of the
  // awaited paint must recheck rop3AppHidden and never poll audio, keeping the port silent.
  for (const owner of NON_GAME_OWNERS) {
    const h = setupNonGameOwner(owner);
    const p1 = h.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    h.ctx.__slice.rop3OnAppHide();
    assert.equal(h.ctx.rop3AppHidden, true);
    assert.equal(h.adapter.status().bgmId, null);
    h.finishPaint();
    await p1;
    assert.equal(h.adapter.status().bgmId, null, `${owner} hide: bgm stays null after release when hidden`);
  }
});

test('S16-12 regression: stale gate token and owner change during paint suppress post-flush poll (every non-game owner)', async () => {
  // Native timerCB 0x7ea48-0x7eaac is straight-line and polls unconditionally; hide is native
  // (MainFrame_HideNotify 0x6e624 unsets the timer, 0x6e640 stops the BGM via StopBgmSound 0x8a3c8).
  // The stale-token and owner-change guards are web port adaptations of asynchronous paint promises:
  // if gate.isCurrent(token) returns false or the active owner changes during an awaited paint,
  // rop3GameSlice returns early without calling audio.poll().
  for (const owner of NON_GAME_OWNERS) {
    // Stale gate token:
    const hToken = setupNonGameOwner(owner);
    const p1Token = hToken.ctx.__slice.rop3GameSlice();
    await new Promise((r) => setTimeout(r, 10));
    hToken.invalidateToken();
    hToken.finishPaint();
    await p1Token;
    assert.equal(hToken.getPollCount(), 0, `${owner} stale token: no audio poll`);
    assert.equal(hToken.adapter.status().bgmId, null);

    // Active owner change:
    if (['title', 'start', 'menu'].includes(owner)) {
      const takeovers = [
        { desc: 'front', apply: (ctx) => { ctx.rop3Shell.front = { from: null }; } },
        { desc: 'collection', apply: (ctx) => { ctx.rop3Shell.collection = { from: null }; } },
        { desc: 'titleLeaf', apply: (ctx) => { ctx.rop3Shell.titleLeaf = { kind: 'help' }; } },
        { desc: 'rop3GameStarted', apply: (ctx) => { ctx.rop3GameStarted = true; } },
      ];
      for (const t of takeovers) {
        const hTakeover = setupNonGameOwner(owner);
        const pTakeover = hTakeover.ctx.__slice.rop3GameSlice();
        await new Promise((r) => setTimeout(r, 10));
        t.apply(hTakeover.ctx);
        hTakeover.finishPaint();
        await pTakeover;
        assert.equal(hTakeover.getPollCount(), 0, `${owner} owner takeover by ${t.desc}: no audio poll`);
        assert.equal(hTakeover.adapter.status().bgmId, null);
      }
    } else {
      const hOwner = setupNonGameOwner(owner);
      const p1Owner = hOwner.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      if (owner === 'front') hOwner.ctx.rop3Shell.front = null;
      else if (owner === 'collection') hOwner.ctx.rop3Shell.collection = null;
      else if (owner === 'titleLeaf') hOwner.ctx.rop3Shell.titleLeaf = null;
      hOwner.finishPaint();
      await p1Owner;
      assert.equal(hOwner.getPollCount(), 0, `${owner} owner change: no audio poll`);
      assert.equal(hOwner.adapter.status().bgmId, null);
    }
  }
});

test('S16-12 regression: game-started owners (room-idle, gameover, credits) suppress post-flush poll when hidden or on stale token', async () => {
  // Game-started frames:
  // - room-idle: GameFrame_Process entry poll @0x51eb8/@0x51ee0 + timerCB post-flush poll @0x7ea9c = 2 polls.
  // - credits: EventMgr_Render entry poll @0x4c27c (em+0x503 stays 0xff) + timerCB post-flush poll @0x7ea9c = 2 polls.
  // - gameover: EventMgr_Render @0x4bffc-0x4c004 skips entry poll when em+0x503 !== 0xff -> only timerCB post-flush poll @0x7ea9c = 1 poll.
  // MainFrame_HideNotify unsets the timer; if hidden or gate token is stale, post-flush poll is suppressed.
  for (const owner of GAME_OWNERS) {
    // Check 1: Normal completion
    const hNorm = setupGameOwner(owner);
    const pNorm = hNorm.ctx.__slice.rop3GameSlice();
    if (owner === 'room-idle') {
      await new Promise((r) => setTimeout(r, 10));
      hNorm.finishPaint();
    }
    await pNorm;
    const expectedNormal = { 'room-idle': 2, credits: 2, gameover: 1 }[owner];
    assert.equal(hNorm.getPollCount(), expectedNormal, `${owner} normal: exactly ${expectedNormal} audio poll(s) occurred (GameFrame_Process / EventMgr_Render entry and post-flush)`);

    // Check 2: Hidden during paint / frame
    const hHide = setupGameOwner(owner);
    if (owner === 'room-idle') {
      const pHide = hHide.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      const beforePolls = hHide.getPollCount();
      hHide.ctx.__slice.rop3OnAppHide();
      hHide.finishPaint();
      await pHide;
      assert.equal(hHide.getPollCount(), beforePolls, `${owner} hidden during paint: no post-flush poll`);
    } else {
      hHide.ctx.rop3AppHidden = true;
      await hHide.ctx.__slice.rop3GameSlice();
      const expectedHidden = owner === 'gameover' ? 0 : 1;
      assert.equal(hHide.getPollCount(), expectedHidden, `${owner} hidden: only entry poll occurred for credits, 0 for gameover, post-await poll suppressed`);
    }

    // Check 3: Stale token
    const hStale = setupGameOwner(owner);
    if (owner === 'room-idle') {
      const pStale = hStale.ctx.__slice.rop3GameSlice();
      await new Promise((r) => setTimeout(r, 10));
      const beforePolls = hStale.getPollCount();
      hStale.invalidateToken();
      hStale.finishPaint();
      await pStale;
      assert.equal(hStale.getPollCount(), beforePolls, `${owner} stale token: no post-flush poll`);
    } else {
      hStale.invalidateToken();
      await hStale.ctx.__slice.rop3GameSlice();
      const expectedStale = owner === 'gameover' ? 0 : 1;
      assert.equal(hStale.getPollCount(), expectedStale, `${owner} stale token: only entry poll occurred for credits, 0 for gameover, post-await poll suppressed`);
    }
  }

  // Check 4: Armed unloaded BGM in gameover (1 poll per frame: frame 1 reloads clip, frame 2 starts clip)
  const hArmed = setupGameOwner('gameover', { armedUnloaded: true });
  assert.equal(hArmed.adapter.status().bgmId, null);
  await hArmed.ctx.__slice.rop3GameSlice();
  assert.equal(hArmed.getPollCount(), 1, 'gameover armed BGM frame 1: exactly 1 post-flush poll occurred');
  assert.equal(hArmed.adapter.status().bgmId, null, 'gameover armed BGM frame 1: clip reloaded but BGM not started yet');
  await hArmed.ctx.__slice.rop3GameSlice();
  assert.equal(hArmed.getPollCount(), 2, 'gameover armed BGM frame 2: second post-flush poll occurred');
  assert.equal(hArmed.adapter.status().bgmId, 3, 'gameover armed BGM frame 2: BGM 3 starts playing');
});

/* ---------------------------------- S16-11 effect dispatch ordering -- */

test('S16-11: an op92 request is issued during the tick, before the awaited room paint', async () => {
  // EventMgr_setParam1 @0x45b18 op92 arm 0x45c34-0x45c40 immediately tails
  // SM_PlayEff; EventMgr_Render @0x4c024 ticks the script before drawing and
  // timerCB @0x7ea6c renders then flushes. The host therefore must dispatch the
  // effect before awaiting rop3RenderRoomWithBand.
  const s = syntheticSession({ funcs: ['5c15'] }); // op92(21)
  s.loadMap(0);
  assert.equal(s.wait, null);
  const order = [];
  const { adapter, rec } = makeAdapter();
  const recPlayer = rec.createPlayer;
  const ctx = makeSliceCtx(s, adapter, order, recPlayer);
  await ctx.__slice.rop3GameSlice();
  const play = order.findIndex((x) => x === `play:${path.basename(sfxSrc(21))}`);
  const paint = order.indexOf('paint:start');
  assert.ok(play >= 0, `effect 21 was requested (${order.join(',')})`);
  assert.ok(paint >= 0, 'the room painted');
  assert.ok(play < paint, `the effect request precedes the room paint (${order.join(',')})`);
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined);
});

/* -------------------------------- S16-13 first-draw resurrection -- */

test('S16-13: returning to room idle re-arms the loaded latch and two polls play it', async () => {
  // EventMgr_tickEvent @0x4bfd0 -> GameFrame_SetElementFunc -> SetFirstDraw
  // @0x50338/@0x50344 (frame+4 = 1); the first GameFrame_Process polls
  // @0x51eb8/@0x51ee0 then unconditionally calls SM_PlayBg(1) @0x51ef8. With a
  // released clip that only arms the stale ID; timerCB's post-flush poll
  // reloads it and the next room Process poll plays it.
  const s = syntheticSession({ funcs: ['5b03'] }); // op91(3)
  s.loadMap(0);
  assert.equal(s.wait, null);
  assert.equal(s._parFirstDraw, true, 'SetElementFunc armed the first draw');
  const order = [];
  const { adapter, rec } = makeAdapter();
  const ctx = makeSliceCtx(s, adapter, order, rec.createPlayer);
  // Establish BG03 through the production slice, then release it exactly as a
  // script op91(255) does (scene 131 f13/19 release at byte 76) and requeue the
  // native first draw of the next GameFrame entry.
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3);
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().bgmId, null);
  s.situReenter(); // EventMgr_tickEvent @0x4bfd0 -> GameFrame_SetElementFunc -> SetFirstDraw
  assert.equal(s._parFirstDraw, true);
  order.length = 0;
  await ctx.__slice.rop3GameSlice(); // first room frame: firstDraw PlayBg + post-flush poll
  assert.equal(adapter.status().bgmId, null, 'the first-draw frame does not start the clip');
  assert.equal(adapter.status().policy.bgmArmed, false);
  assert.equal(adapter.status().policy.clipLoaded, true, 'the post-flush poll reloaded the latch');
  await ctx.__slice.rop3GameSlice(); // next room Process: entry poll
  assert.equal(adapter.status().bgmId, 3, 'the next room poll plays the stale loaded track');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, 'the requested cell was never re-set');
});

test('S16-13: active events with _parFirstDraw do not resurrect until true room idle', async () => {
  // EventMgr_Proc @0x49924 has no PlayBg and EventMgr_Render only polls the
  // cleared sound state. Only the true GameFrame room-idle owner (snap.wait === null
  // && funcQueue.length === 0) calls firstDraw (GameFrame_Process @0x51ef8).
  const s = syntheticSession({ funcs: ['5b03'] }); // op91(3)
  s.loadMap(0);
  const order = [];
  const { adapter, rec } = makeAdapter();
  const ctx = makeSliceCtx(s, adapter, order, rec.createPlayer);
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3);
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 }); // silence
  assert.equal(adapter.status().bgmId, null);

  s.situReenter(); // arms s._parFirstDraw = true
  assert.equal(s._parFirstDraw, true);

  // Active event frame with non-null wait: must NOT trigger firstDraw
  s.wait = 'yield';
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, false, 'active event wait suppresses firstDraw reload');
  assert.equal(adapter.status().bgmId, null, 'active event wait keeps silence');

  // Active event frame with queued function: must NOT trigger firstDraw
  s.wait = null;
  s.funcQueue.push(24);
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, false, 'active event queue suppresses firstDraw reload');
  assert.equal(adapter.status().bgmId, null, 'active event queue keeps silence');

  // Return to true room idle: firstDraw triggers and post-flush poll reloads
  s.funcQueue.length = 0;
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().policy.clipLoaded, true, 'room idle triggers firstDraw and reloads latch');
  assert.equal(adapter.status().bgmId, null, 'first-draw frame does not yet play');

  // Next room frame plays the resurrected latch
  await ctx.__slice.rop3GameSlice();
  assert.equal(adapter.status().bgmId, 3, 'resurrected latch plays at room idle');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, 'the requested cell remains -1');
});

/* ------------------------------------------ S16-14 eight-stream pool -- */

test('S16-14: more than eight concurrent effect streams keep only the eight newest', () => {
  // AudioBridge.init code_off 0x3c308 pc56-58: SoundPool.Builder.setMaxStreams(8);
  // playSound code_off 0x3c480 pc18-24 issues a fresh SoundPool.play per request.
  const { adapter, rec } = makeAdapter();
  for (let i = 0; i < 9; i += 1) adapter.handle({ type: 'opcode', opcode: 92, operand: 0 });
  assert.equal(adapter.status().sfxLive, 8, 'the pool never holds nine streams');
  assert.equal(rec.log.filter(([op]) => op === 'create').length, 9, 'the ninth request still creates a stream');
  assert.equal(rec.log.filter(([op]) => op === 'pause').length, 1, 'the oldest live stream is evicted');
});

/* ------------------------------------------------ S16-15 effect bank -- */

test('S16-15: mount preloads the whole S_EFF_00..32 bank before any cue', () => {
  // MainFrame_Initialize @0x6e6f0 -> SM_soundMgrInit -> LoadEffectSound
  // @0x8a588 creates/loads S_EFF_00..32 into SOUNDPOOL clips during startup
  // (loop bound `cmp r8,#0x21` @0x8a634) before the splash/title/menu input.
  const rec = recorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();
  assert.equal(adapter.status().sfxBank, SFX_ID_MAX + 1, 'all 33 served effects are in the startup bank');
  for (let id = 0; id <= SFX_ID_MAX; id += 1) {
    assert.ok(rec.log.some(([op, name]) => op === 'create' && name === path.basename(sfxSrc(id))), `preloaded S_EFF_${id}`);
    assert.ok(rec.log.some(([op, name]) => op === 'load' && name === path.basename(sfxSrc(id))), `load() issued for S_EFF_${id}`);
  }
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'preload never starts playback');
});

/* ---------------------- S16-05 original bug already reproduced -------- */

test('S16-05 (original bug): closing Sound options restores a track the script released', () => {
  // StopBgmSound @0x8a3c8 clears _currentBgmClipIdx/@0x8a3fc and
  // _bBgmPlaying (@0x8a180) but not _iBgIdx; OptSndMenu_KeyPressed close
  // @0x59c00 reads SM_getPlayBgIdx (@0x8a0dc) and reloads/plays that latch.
  const { adapter } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 91, operand: 4 });
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().requestedBgmIdx ?? adapter.status().policy.requestedBgmIdx, -1);
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(adapter.status().bgmId, 4, 'the stale loaded latch resurrects BG04');
  assert.equal(adapter.status().policy.requestedBgmIdx, -1, '_iBgmIdx is untouched by the restore');
});

/* -------------------------------------------------------- slice ctx ---- */

function makeSliceCtx(session, adapter, order, createPlayer) {
  const wrapped = {
    ...adapter,
    handle(event) {
      const intents = adapter.handle(event);
      for (const intent of intents) {
        if (intent.play === 'sfx') order.push(`play:${path.basename(sfxSrc(intent.id))}`);
        if (intent.play === 'bgm') order.push(`play:${path.basename(bgmSrc(intent.id))}`);
      }
      return intents;
    },
    poll() {
      adapter.poll();
      return [];
    },
  };
  const ctx = {
    rop3: { session, syncSceneFromVm() {}, classifyEffect: classifyRoP3Effect, pack3: { scenario } },
    canvas: { dataset: {} },
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: wrapped },
    rop3Mini: null, rop3Fx: { seen: 0, lastMap: undefined },
    rop3SelectFrameNo: 0, rop3DialoguePaging: { pageIndex: 0 },
    syncRoP3SelectMount() {}, rop3PublishWorld3Dispatch() {}, rop3FinishWorldDispatchJournal() {},
    publishRoP3VmState() {}, rop3PaintWaitOverlays() {}, rop3ResetWorldNav() {},
    syncRoP3DialoguePaging() {}, rop3ConsumeMainMenuHandoff: () => false,
    requestRoP3QuickSave() {},
    rop3RenderRoomWithBand: async () => { order.push('paint:start'); await Promise.resolve(); order.push('paint:end'); },
    rop3PaintRoomAndDialogue: async () => { order.push('paint:start'); await Promise.resolve(); order.push('paint:end'); },
  };
  ctx.createPlayer = createPlayer; // not read; keeps the ctx inspectable
  return runSlice(['sceneMusicByte', 'drainRoP3Audio', 'rop3GameSlice'], ctx);
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s16-battle-art-staging.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s16-battle-art-staging", async () => {
/** [S16-UNREL follow-up] The first battle frame waits for its artwork.
 *
 *  Native rule (libroomofprey3.arm32): EventMgr_battleStart @0x4a0ec creates
 *  the i/MGR_BATTLE bank synchronously (Gbm_CreateGbmData @0x5a7ac via bl
 *  @0x4a118, once — the @0x4a108/@0x4a10c null check skips a resident bank),
 *  so the guest's first battle dialogue frame always paints with resident
 *  art. EventMgr_drawBattleGra @0x468f8 takes the mode-10 arm (beq @0x46928
 *  to @0x46d7c); e79 == 1 selects the double strip and e78 == 0 selects
 *  level 3 (@0x46da0). With the shipped 23x65 child-1 tiles at lcdW 240 the
 *  strip loop emits 22 GM_DrawEffect calls (@0x46c98 and its flipped
 *  counterpart: x = 0,23,...,230 at y = 149 and y = 214). The port therefore
 *  stages the bank at the battle-entry / first-paint boundary
 *  (boot.prepareBattleArt, awaited by the production host painter) before
 *  committing that frame, while boot itself stays narrow (only the resident
 *  s/SPR_CM_EFF + i/MGR_CM_EFF select sprite is awaited there).
 *
 *  Reachability: shipped scene 2, function 5 (opcode 47 battleStart then
 *  opcode 45 [0,1,0,0,1,34], reached via the situation switch the preceding
 *  choice branches set). The prelude below replays that complete shipped
 *  function through the production VM; the paints then run through the
 *  production host function rop3PaintRoomAndDialogue sliced from src/app.js.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

/** Replay the complete shipped scene-2 function 5 up to its battle box. */
async function reachShippedBattle() {
  const { boot, renderer } = await bootPack3();
  const s = boot.session;
  s.loadMap(2);
  for (let i = 0; s.busy && i < 100; i++) s.tick(50);
  assert.equal(s.busy, false, 'scene entry settles before the replay');
  const scene = boot.pack3.scenario.byScene.get(2);
  s.funcQueue.push({ id: 5, pc: 0, instructions: s.decodeFunction(scene, 5) });
  s.pump();
  for (let i = 0; i < 2000 && s.dialogue?.opcode !== 45; i++) {
    if (s.wait === 'dialogue') {
      boot.paintDialogue(s.dialogue.rawText, { mode: s.dialogue.mode, opcode: s.dialogue.opcode, frameNo: i });
      s.advanceDialogue();
      s.tick(50);
    } else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.dialogue?.opcode, 45, 'the shipped scene-2 function 5 reaches its battle box');
  assert.deepEqual(
    { e74: s.faces3.bt.e74, e76: s.faces3.bt.e76, e78: s.faces3.bt.e78, e79: s.faces3.bt.e79 },
    { e74: 1, e76: 10, e78: 0, e79: 1 },
    'the shipped box is the mode-10 double-strip level-3 case (22 native tiles)',
  );
  await boot.prepareDialogueFaces();
  return { boot, renderer, s };
}

/** Hold every i/MGR_BATTLE image fetch behind a releasable gate. */
function holdBattleLoads(renderer, boot) {
  const record = boot.pack3.manifest.recordByName.get('i/MGR_BATTLE');
  const sources = new Set(record.imageIds.map((id) => boot.pack3.manifest.imageById.get(id).src));
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  const gate = { requested: 0, released: false };
  const originalLoad = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (src, ...rest) => {
    if (sources.has(src)) {
      gate.requested += 1;
      if (!gate.released) await held;
    }
    return originalLoad(src, ...rest);
  };
  return {
    gate,
    release: () => { gate.released = true; release(); },
  };
}

async function waitForRequest(gate) {
  for (let i = 0; i < 50 && gate.requested === 0; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

test('S16-UNREL: a delayed battle load still yields a complete first battle frame', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const host = createRoP3RepaintHost(boot);
  renderer.ops.length = 0;
  const paint = host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the first battle frame stages i/MGR_BATTLE (lazy: not boot-preloaded)');
  release();
  await paint;
  const writes = renderer.ops.filter((op) => op[0] === 'putImageData').length;
  assert.equal(writes, 23, 'the first committed battle frame holds the room plus all 22 native strip tiles');
});

test('S16-UNREL: a battle paint retired mid-load commits nothing', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const host = createRoP3RepaintHost(boot);
  renderer.ops.length = 0;
  const paint = host.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the paint is parked inside the held battle fetch');
  const owner = s.dialogue;
  for (let i = 0; i < 10 && s.dialogue === owner && s.wait === 'dialogue'; i++) {
    s.advanceDialogue();
    s.tick(50);
  }
  assert.ok(s.dialogue !== owner || s.wait !== 'dialogue', 'the box moved on while the fetch was in flight');
  release();
  await paint;
  assert.equal(renderer.ops.length, 0, 'the retired battle frame paints nothing');
});

test('S16-UNREL: outside a battle the staging gate loads nothing', async () => {
  const { boot, renderer } = await bootPack3();
  assert.equal(typeof boot.prepareBattleArt, 'function', 'boot stages battle art at the first-paint boundary');
  const { gate, release } = holdBattleLoads(renderer, boot);
  const ready = await boot.prepareBattleArt();
  release();
  assert.equal(ready, true, 'no battle owns the frame: the painter may proceed');
  assert.equal(gate.requested, 0, 'the narrowed boot barrier stays narrow: no battle fetch outside a battle');
});

/** Slice the production pump + lifecycle callbacks out of src/app.js.
 *
 *  Native rule (libroomofprey3.arm32): MainFrame_HideNotify @0x6e5f4 runs the
 *  active element hide callback (@0x6e620), stops the timer
 *  (MyTimer_unSetTimer @0x7e9cc via bl @0x6e624), marks suspended (@0x6e628 /
 *  @0x6e62c) and tails SM_StopSound @0x8a434 (@0x6e640). A completed
 *  suspension has no pending image continuation that can commit another
 *  frame, so the web staging continuation must respect the live host
 *  boundary too: a battle paint retired by the real rop3OnAppHide commits
 *  no canvas operation and flips no frame flag or draw state. The held box
 *  itself survives for the next visible slice (the art is staged by then).
 */
function extractProductionGameSlice() {
  const source = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
  const wanted = new Set(['rop3GameSlice', 'rop3OnAppHide']);
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
  for (const name of wanted) assert.ok(found.has(name), `missing production function ${name}`);
  return `${extractRoP3RepaintSource(source)}\n${[...found.values()].join('\n')}`;
}

test('S16-UNREL: a battle paint retired by the real app-hide callback commits nothing', async () => {
  const { boot, renderer, s } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const noop = () => {};
  const canvas = { dataset: {} };
  const c = {
    rop3: boot, canvas, token: 1, gate: { isCurrent: () => true }, rop3AppHidden: false,
    rop3DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop3DialogueBlinkFrame: 0, rop3WaitFrameRepainted: false,
    rop3DialoguePageView, rop3DialogueAdvance,
    publishRoP3VmState: noop, publishRoP3RoomStats: noop, paintRoP3HudBandFromLoop: async () => {},
    rop3ShellCatalog: () => null, getCharName: () => null,
    rop3SliceBusy: false, rop3GameStarted: true,
    rop3RoomWallPendingMs: 50, rop3RoomWallFracMs: 0, rop3PumpLastTs: 50,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: { saves: {}, audio: { poll: noop, suspend: noop }, front: {} },
    rop3Mini: null, rop3Fx: {}, rop3HostBoundary: { flush: noop },
    syncRoP3SelectMount: noop, rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none', rop3WorldNav: null, rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop, rop3PaintWaitOverlays: noop, rop3ResetWorldNav: noop,
    rop3ConsumeMainMenuHandoff: () => false,
  };
  const context = vm.createContext(c);
  vm.runInContext(`${extractProductionGameSlice()}\nthis.paint = rop3GameSlice; this.hide = rop3OnAppHide;`, context);
  renderer.ops.length = 0;
  const dialogueBefore = s.dialogue;
  let settled = false;
  const paint = context.paint().finally(() => { settled = true; });
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the production slice parks inside the held battle fetch');
  assert.equal(settled, false, 'the slice awaits the first battle paint');
  assert.equal(renderer.ops.length, 0, 'no partial room/face frame while the bank is held');
  context.hide();
  assert.equal(context.rop3AppHidden, true, 'the real production hide callback ran');
  renderer.ops.length = 0;
  release();
  await paint;
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(canvas.dataset.rop3HostError ?? null, null, 'the retired slice raises no host error');
  assert.equal(renderer.ops.length, 0, 'a battle paint retired by the real app-hide callback must commit no canvas operation');
  assert.equal(context.rop3WaitFrameRepainted, false, 'no frame flag flips on the retired paint');
  assert.equal(context.rop3DialogueBlinkFrame, 0, 'no draw-state advance on the retired paint');
  assert.equal(s.wait, 'dialogue', 'the held box survives for the next visible slice');
  assert.equal(s.dialogue, dialogueBefore, 'the live dialogue owner is untouched by the retire');
});

test('S16-UNREL: a host-retired staging resolves false', async () => {
  const { boot, renderer } = await reachShippedBattle();
  const { gate, release } = holdBattleLoads(renderer, boot);
  const staging = boot.prepareBattleArt({ isCurrent: () => false });
  await waitForRequest(gate);
  assert.ok(gate.requested > 0, 'the staging is parked inside the held battle fetch');
  release();
  assert.equal(await staging, false, 'a retired owner must paint nothing');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s16-r2-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s16-r2-audio", async () => {
/** Surface S16: Audio and vibration — round 2 tests (Pack 3).
 *
 * Assertions derived directly from original APK libroomofprey3.arm32.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

function extractAppFunction(src, name) {
  const lines = src.split(/\r?\n/);
  const start = lines.findIndex((l) => l.includes(`function ${name}(`) || l.includes(`async function ${name}(`));
  if (start < 0) throw new Error(`Could not find function ${name} in src/app.js`);
  let end = start + 1;
  while (end < lines.length && lines[end] !== '    }') end++;
  return lines.slice(start, end + 1).join('\n');
}

function extractTitleNativePaint(src) {
  const match = src.match(/titleNative:\s*\{[\s\S]*?paint:\s*async\s*\(\)\s*=>\s*\{([\s\S]*?)\n\s*\},/);
  if (!match) throw new Error('Could not find titleNative.paint in src/app.js');
  return `async function paint() {${match[1]}}`;
}

function extractTitleNativePaintMenu(src) {
  const match = src.match(/paintMenu:\s*\(curSel\)\s*=>\s*\{([\s\S]*?)\n\s*\},/);
  if (!match) throw new Error('Could not find titleNative.paintMenu in src/app.js');
  return `(curSel) => {${match[1]}}`;
}

function makeRecorder() {
  const log = [];
  const players = [];
  const createPlayer = (src) => {
    const p = {
      src, loop: false, volume: 1, playing: false,
      play() { this.playing = true; log.push(['play', path.basename(src)]); return Promise.resolve(); },
      pause() { this.playing = false; log.push(['pause', path.basename(src)]); },
      load() { log.push(['load', path.basename(src)]); },
    };
    players.push(p);
    return p;
  };
  return { log, players, createPlayer };
}

/* ------------------------------------------------------------- S16-R2-01 -- */

test('S16-R2-01: out-of-game collection character roster installs MainFrame_ShowNotifySM @0x6e560 and restarts BGM during show', () => {
  // CharMenu_OnMsgOpen @0x34064: 0x340e4 loads MainFrame_ShowNotifySM from GOT 0xa6ffc
  // and installs it at 0x340fc as show callback for both in-game and collection entry.
  // MainFrame_ShowNotifySM @0x6e560: mov r0,#1; unconditional tail SM_PlayBg at 0x6e564 (no _bInGame check).
  // MainFrame_ShowNotify @0x6e594: invokes the callback at 0x6e5bc before MyTimer_setTimer at 0x6e5c4.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OnAppShow');
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Load and play main-menu theme (clip 0)
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().bgmId, 0);

  // Background the app (MainFrame_HideNotify -> SM_StopSound)
  adapter.suspend();
  rec.log.length = 0;

  // Foreground while in collection CharMenu outside a run (rop3GameStarted: false)
  const charCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    rop3Shell: { collection: { view: 'CharMenu' } },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, charCtx);
  charCtx.rop3OnAppShow();

  // MainFrame_ShowNotifySM @0x6e560 restarts BGM immediately during show, before timer/paint
  assert.equal(adapter.status().bgmId, 0, 'S_BG_00 must restart during show in CharMenu');
  assert.deepEqual(rec.log.filter(([op]) => op === 'play').map(([, name]) => name),
    [path.basename(bgmSrc(0))], 'play called during show');

  // By contrast, non-char collection screen (e.g. collection main) installs MainFrame_GameShowNotifySM
  // which gates on _bInGame, so out-of-game show does not restart BGM during show.
  adapter.suspend();
  rec.log.length = 0;
  const mainCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: false,
    rop3Shell: { collection: { view: 'main' } },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, mainCtx);
  mainCtx.rop3OnAppShow();
  assert.equal(adapter.status().bgmId, null, 'MainFrame_GameShowNotifySM @0x6e534 stays silent out-of-game');
});

/* ------------------------------------------------------------- S16-R2-02 -- */

test('S16-R2-02: Sound OFF mutes effect streams only, leaving active BGM audible (ORIGINAL-BUG P3-S16-R2-02)', () => {
  // SetEffectVolume / SM_SetVolume @0x8a27c:
  // 0x8a294 loads _pEffectClip[0], 0x8a298 stores _iVolumeLevel, 0x8a2b0 calls MC_mdaClipSetVolume with type 3.
  // MC_mdaClipSetVolume @0x94158: type 3 routes to AndroidService::setSoundVolume @0x94198 (soundVolume only).
  // No access to _pBgmClip; active BGM is untouched until next PlayBgmSound @0x8a4f4.
  // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 branches to SetEffectVolume @0x8a27c, which scales _pEffectClip only; playing BGM is not updated until the next PlayBgmSound.
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Active run: BGM 1 is playing at default level 5 (volume = 1.0)
  adapter.handle({ type: 'map', music: 1 });
  const bgmPlayer = rec.players[rec.players.length - 1];
  assert.equal(bgmPlayer.volume, 1.0, 'BGM initially plays at full volume (level 5)');

  // In options, set volume to 0 (row 0 value 0)
  adapter.handle({ type: 'options', row: 0, value: 0 });

  // ORIGINAL-BUG P3-S16-R2-02: active BGM element volume remains 1.0 (not muted)
  assert.equal(bgmPlayer.volume, 1.0, 'active BGM must not be muted when volume is set to 0');

  // But the row-0 feedback ping (S_EFF_00) gets volume 0
  const pingPlayer = rec.players[rec.players.length - 1];
  assert.equal(pingPlayer.volume, 0, 'effect ping gets updated volume 0');

  // And the next BGM play gets volume 0
  adapter.handle({ type: 'map', music: 2 });
  const nextBgmPlayer = rec.players[rec.players.length - 1];
  assert.equal(nextBgmPlayer.volume, 0, 'subsequent BGM play gets updated volume 0');
});

/* ------------------------------------------------------------- S16-R2-03 -- */

test('S16-R2-03: title handoff preserves theme until loading boundary (Title_goNextState @0x3fedc / LoadFrame_Process @0x6d8cc)', async () => {
  // Title_goNextState / Title_Finalize @0x3fedc:
  // 0x3fee0 calls Title_Finalize (0x3fe88-0x3fec4 frees images/sprites only).
  // 0x3ff18 calls LoadFrame_setLoadWhat(5). No sound stop or release.
  // LoadFrame_Process @0x6d8cc: what=5 runs without releasing theme;
  // LoadFrame_Finalize @0x6d7e0 calls MainMenu_OnMsgOpen(1) @0x71304 (loads track 0) and SM_PlayBg(1) @0x6d864.
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'title', phase: 'enter' });
  assert.equal(audio.status().bgmId, 0);
  rec.log.length = 0;

  let pendingMainMenuAudio = false;
  const session = {
    titleOnPhase(phase, opts) {
      if (opts?.deferAudio) { pendingMainMenuAudio = true; return; }
      if (phase === 'menu') audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
    },
  };
  const title = createRoP3TitleAdapter({
    session,
    titleNative: {
      paint: () => 'title',
      key: () => 'menu',
      paintMenu: () => {
        if (pendingMainMenuAudio) {
          pendingMainMenuAudio = false;
          audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
        }
      },
      resetMenu: () => {},
    },
  });
  title.mount();

  // User advances/dismisses title (Title_KeyPressed -> Title_goNextState)
  const keyRes = title.handleKey('OK');
  assert.equal(keyRes, 'title-to-menu');

  // Title handoff must NOT stop or restart BGM during the handoff
  assert.deepEqual(rec.log, [], 'no stop or restart during title handoff');

  // LoadFrame_Process / paintMenu boundary restarts track 0 fresh from the top
  await title.tick();
  assert.deepEqual(rec.log.map(([op]) => op), ['pause', 'load', 'play'], 'restarts at main menu paint boundary');
});

test('S16-R2-03: main-menu BGM opens after the real loader completes, never while art is pending', async () => {
  // MainMenu_OnMsgOpen @0x712e0: 0x712f8 calls MainMenu_loadRes (0x711dc) and
  // 0x712fc initializes the menu; only then 0x71304 loads BGM clip 0 (0x8a7c8).
  // LoadFrame_Finalize @0x6d864 plays it (0x8a564) after OnMsgOpen returns.
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'title', phase: 'enter' }); // S_BG_00 survives the handoff
  assert.equal(audio.status().bgmId, 0);
  rec.log.length = 0;

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const paintMenuCode = extractTitleNativePaintMenu(appSrc);
  for (const name of ['fillRect', 'drawImage', 'putImageData']) {
    const orig = renderer.ctx[name].bind(renderer.ctx);
    renderer.ctx[name] = (...args) => { rec.log.push(['draw', name]); return orig(...args); };
  }

  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  let gated = false;
  const originalLoad = renderer.loadImage.bind(renderer);
  renderer.loadImage = async (...args) => {
    if (!gated) {
      gated = true;
      rec.log.push(['art-load-start']);
      await artGate;
      rec.log.push(['art-load-complete']);
    }
    return originalLoad(...args);
  };

  const ctx = {
    rop3: boot,
    rop3Host: { audio },
    canvas: { dataset: {} },
    rop3PendingMainMenuAudio: true,
  };
  vm.runInNewContext(`globalThis.paintMenu = ${paintMenuCode};`, ctx);

  const painting = ctx.paintMenu(0);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(rec.log.map(([op]) => op), ['art-load-start'],
    'MainMenu_loadRes @0x712f8 must finish before SM_loadBgSoundClip(0) @0x71304 / SM_PlayBg(1) @0x6d864');

  releaseArt();
  await painting;
  const ops = rec.log.map(([op]) => op);
  assert.ok(ops.includes('art-load-complete'), 'the shipped main-menu artwork load completed');
  assert.ok(ops.indexOf('art-load-complete') < ops.indexOf('pause'), 'the title clip is released only after the loader');
  assert.equal(ops.filter((op) => op === 'pause').length, 1, 'the handoff releases the title clip once');
  assert.equal(ops.filter((op) => op === 'play').length, 1, 'one fresh BGM 0 play');
  assert.ok(ops.indexOf('play') < ops.indexOf('draw'), 'MainMenu_Render @0x70c4c draws after SM_PlayBg @0x6d864');
});

function extractTitleOnPhase(src) {
  // Two packs define titleOnPhase(phase, opts); the RoP3 seam lives inside
  // startRoP3 (the earlier one belongs to another pack's title adapter).
  const body = src.slice(src.indexOf('async function startRoP3('));
  const match = body.match(/      titleOnPhase\(phase, opts\) \{([\s\S]*?)\n      \},/);
  if (!match) throw new Error('Could not find titleOnPhase in src/app.js');
  return `(phase, opts) => {${match[1]}}`;
}

// Real title boot driven with ordinary OK keys until the real title-to-menu
// handoff defers the fresh main-menu open (pending flag set, theme kept).
async function reachRealTitleMenu(appSrc) {
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  const paintMenuCode = extractTitleNativePaintMenu(appSrc);
  const paintCode = extractTitleNativePaint(appSrc);
  const phaseCode = extractTitleOnPhase(appSrc);
  const hideCode = extractAppFunction(appSrc, 'rop3OnAppHide');
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');
  const ctx = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3GameStarted: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    rop3: boot, rop3Host: { audio, front: {} }, canvas: { dataset: {} },
    rop3PendingMainMenuAudio: false, rop3TitleObserved: null,
  };
  vm.runInNewContext(
    `${paintCode}\nglobalThis.paintTitle = paint;\n`
    + `globalThis.paintMenu = ${paintMenuCode};\n`
    + `globalThis.onPhase = ${phaseCode};\n`
    + `${hideCode}\nglobalThis.hide = rop3OnAppHide;\n`
    + `${showCode}\nglobalThis.show = rop3OnAppShow;`,
    ctx,
  );
  const title = createRoP3TitleAdapter({
    session: { titleOnPhase: (...args) => ctx.onPhase(...args) },
    titleNative: {
      paint: (...args) => ctx.paintTitle(...args),
      key: boot.titleKey,
      paintMenu: (...args) => ctx.paintMenu(...args),
      resetMenu: boot.resetMainMenu,
    },
  });
  ctx.rop3Host.title = title;
  title.mount();
  for (let n = 0; n < 200 && title.status().phase === 'title'; n++) {
    boot.stepMainFrame();
    await title.tick();
    if (title.status().phase === 'title' && title.handleKey('OK') === 'loader') break;
  }
  assert.equal(boot.titleStatus().loadWhat, 5, 'ordinary title OK input arms LoadFrame_setLoadWhat(5) for the real main-menu loader');
  assert.equal(audio.status().bgmId, 0, 'the real title paint started the theme');
  return { boot, renderer, rec, audio, title, ctx };
}

test('S16-R2-03: hiding while main-menu artwork loads keeps the deferred open silent until a visible frame', async () => {
  // MainMenu_OnMsgOpen @0x712e0 runs MainMenu_loadRes @0x712f8,
  // MainMenu_initVal @0x712fc and SM_loadBgSoundClip(0) @0x71304 in one
  // synchronous frame; LoadFrame_Finalize @0x6d864 plays right after. The
  // port's async completion must not play while hidden: MainFrame_HideNotify
  // @0x6e5f4 stops the timer @0x6e624 and tails SM_StopSound @0x8a434 ->
  // StopBgmSound @0x8a3c8 (clip stopped @0x8a3e8, id reset @0x8a3fc). The
  // deferred open is retained for the next visible menu frame.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const { renderer, rec, audio, title, ctx } = await reachRealTitleMenu(appSrc);
  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  const originalLoad = renderer.loadImage.bind(renderer);
  let gated = false;
  renderer.loadImage = async (...args) => {
    if (!gated) { gated = true; await artGate; }
    return originalLoad(...args);
  };
  rec.log.length = 0;
  const painting = title.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gated, true, 'the first main-menu artwork load is pending');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'no fresh play while the loader runs');
  ctx.hide();
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'MainFrame_HideNotify @0x6e5f4 stopped the theme');
  releaseArt();
  await painting;
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'the loader completion must not replay BGM while hidden');
  assert.equal(ctx.rop3PendingMainMenuAudio, true, 'the deferred open survives the hide');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'still no play while hidden');
  ctx.show();
  assert.equal(ctx.rop3AppHidden, false);
  await title.tick();
  assert.equal(ctx.rop3PendingMainMenuAudio, false, 'the next visible menu frame consumes the open');
  assert.equal(audio.status().bgmId, 0, 'the retained open plays on the visible frame');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 1, 'exactly one fresh play, after the show');
});

test('S16-R2-03: main-menu BGM waits for the native i/MGR_GM load through the real host art builder', async () => {
  // MainMenu_loadRes @0x711dc stages i/MGR_MM (Gbm_CreateGbmData @0x711f8),
  // s/SPR_MMSPR + i/MGR_MMSPR (SP_loadSpResS @0x71214) and i/MGR_GM
  // (Gbm_CreateGbmData @0x71228) before MainMenu_OnMsgOpen @0x71304 loads
  // BGM clip 0. No fresh play may start while the MGR_GM fetch is pending.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const { boot, renderer, rec, audio, title, ctx } = await reachRealTitleMenu(appSrc);
  Object.assign(ctx, {
    renderer, Uint8Array, parseSpriteRecord3, validateRoP3GameOverSprite,
    layoutRoP3HfText, drawRoP3Page, rop3HostArt: null, rop3HostArtPromise: null,
  });
  const builderCode = ['loadRoP3RecordImage', 'loadRoP3RecordImages', 'loadRoP3SpriteRecord',
    'loadRoP3GameOverSprite', 'buildRoP3HostArt', 'ensureRoP3HostArt']
    .map((name) => extractAppFunction(appSrc, name)).join('\n');
  vm.runInNewContext(`${builderCode}\nglobalThis.ensureHostArt = ensureRoP3HostArt;`, ctx);
  const gmRecord = boot.pack3.manifest.recordByName.get('i/MGR_GM');
  const gmImage = boot.pack3.manifest.imageById.get(gmRecord.imageIds[0]);
  let releaseGm;
  const gmGate = new Promise((resolve) => { releaseGm = resolve; });
  const originalLoad = renderer.loadImage.bind(renderer);
  let gmPending = false;
  let gmLoaded = false;
  renderer.loadImage = async (src, ...rest) => {
    if (src === gmImage.src && !gmLoaded) {
      gmPending = true;
      await gmGate;
      gmLoaded = true;
    }
    return originalLoad(src, ...rest);
  };
  rec.log.length = 0;
  const hostLoading = ctx.ensureHostArt();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gmPending, true, 'the real host art builder reached i/MGR_GM');
  let menuFinished = false;
  const paint = title.tick().then(() => { menuFinished = true; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(menuFinished, false, 'the menu cannot finish while its MGR_GM load is pending');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0,
    'MainMenu_loadRes @0x71228 precedes SM_loadBgSoundClip(0) @0x71304: no fresh play while MGR_GM is pending');
  releaseGm();
  await Promise.all([paint, hostLoading]);
  assert.equal(menuFinished, true, 'the menu finishes once MGR_GM arrives');
  assert.equal(audio.status().bgmId, 0, 'the deferred open plays after the loader completes');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 1, 'exactly one fresh play, after MGR_GM');
});

/* ------------------------------------------------------------- S16-R2-04 -- */

test('S16-R2-04: sound-menu close executes two native BGM restarts on Back in-game (ORIGINAL-BUG P3-S16-R2-04)', () => {
  // OptSndMenu_KeyPressed @0x59a9c:
  // Back (-16) on sound options with in-game != 0 executes get/load/play at 0x59d70-0x59d84,
  // then branches to common get/load/play at 0x59c00-0x59c14.
  // Both calls invoke SM_PlayBg(1). Native APK allocates a new MEDIAPLAYER clip on each load,
  // causing classes.dex playMusic to restart the track twice.
  // ORIGINAL-BUG P3-S16-R2-04: OptSndMenu_KeyPressed @0x59d70 and @0x59c00 both execute SM_PlayBg on Back in-game; do not coalesce.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OptExec');
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'map', music: 1 });
  rec.log.length = 0;

  // Open Sound options in-game
  const st = createRoP3OptState({ inGame: true });
  rop3OptOpenSub(st, 'snd');
  audio.handle({ type: 'menu', menu: 'options', phase: 'open' });
  rec.log.length = 0;

  // Back (-16) in Sound options generates 2 SM_PlayBg calls in native order
  const calls = rop3OptKey(st, -16, { paperMot: 0, isMoving: () => false });
  assert.equal(calls.filter(([name]) => name === 'SM_PlayBg').length, 2, 'native handler emits two SM_PlayBg calls');

  // Execute through real host rop3OptExec
  const ctx = {
    canvas: { dataset: {} },
    rop3Shell: { menu: { paper: { changePaperState() {} }, ui: { changeGmUiState() {} } } },
    rop3Host: { audio },
    rop3OptionCells: () => [5, 1, 1, 1, 1, 1, 4, 1, 0, 1],
    rop3OptSms: 0,
    ROP3_CLOSE_PAPER: {},
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OptExec = rop3OptExec;`, ctx);
  ctx.rop3OptExec(calls, 'key:-16');

  // Both restarts must be executed (two play calls, not deduplicated to one)
  const plays = rec.log.filter(([op]) => op === 'play');
  assert.equal(plays.length, 2, 'both native BGM restarts must execute without coalescing');
});

/* ------------------------------------------------------------- S16-R2-05 -- */

test('S16-R2-05: foregrounding minigame loader installs MainFrame_Null and does not resurrect stopped music', () => {
  // LoadFrame_SetElementFunc @0x6d6f4 stores MainFrame_Null @0x6dad8 (bx lr) as show callback.
  // MainFrame_ShowNotify @0x6e594 invokes it at 0x6e5c0. Neither show nor subsequent polls arm/reload BGM.
  // When minigame loader is active (rop3Mini.loading === true), rop3OnAppShow selects callback 'null'.
  const fnCode = extractAppFunction(APP_SRC, 'rop3OnAppShow');
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  adapter.mount();

  // Scene selects BGM 8, then room script stops it via op91(255)
  adapter.handle({ type: 'opcode', opcode: 91, operand: 8 });
  adapter.handle({ type: 'opcode', opcode: 91, operand: 255 });
  assert.equal(adapter.status().bgmId, null, 'BGM stopped by script');

  // Background the app while minigame loader is pending
  adapter.suspend();
  rec.log.length = 0;

  // Foreground app during minigame loading
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas: { dataset: {} }, rop3GameStarted: true,
    rop3RoomWallPendingMs: 0,
    rop3Mini: { loading: true },
    rop3Host: { audio: adapter },
  };
  vm.runInNewContext(`${fnCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, ctx);
  ctx.rop3OnAppShow();

  // Show must not arm or replay BGM
  assert.equal(adapter.status().bgmId, null, 'BGM must not play during minigame loader show');

  // Subsequent timerCB post-flush polls must NOT reload or play the stopped music
  adapter.poll();
  adapter.poll();
  assert.equal(adapter.status().bgmId, null, 'minigame loader must stay silent on subsequent polls');
  assert.equal(rec.log.filter(([op]) => op === 'play').length, 0, 'no play calls emitted');
});

/* ------------------------------------------------------------- S16-R2-06 -- */

test('S16-R2-06: title BGM starts before first title draw, and foregrounding clears first-draw latch', async () => {
  // Title_Render @0x3ff88: 0x3ff94 checks [MainFrame, #4]. If 0, branches to SM_PlayBg(1) @0x402b4,
  // sets [MainFrame, #4] = 1 @0x402c0, then returns to draw graphics body at 0x3ffa8.
  // Music starts BEFORE title graphics.
  // Title_ShowNotify @0x3f970: 0x3f97c clears MainFrame+4 (strb 0, [r0, #4]), re-arming the first-draw latch.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const paintCode = extractTitleNativePaint(appSrc);
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');

  const orderLog = [];
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const origPlay = p.play.bind(p);
    p.play = function() {
      orderLog.push('audio:play');
      return origPlay();
    };
    return p;
  }, publish: () => {} });
  adapter.mount();

  let shownLatch = false;
  const intents = [];
  const mockRoP3 = {
    titleShowNotify() {
      shownLatch = false;
    },
    titlePreDrawAudio() {
      if (!shownLatch) {
        shownLatch = true;
        intents.push({ play: 'bgm', id: 0, loop: 1 });
      }
    },
    drainTitleAudio() {
      const out = [...intents];
      intents.length = 0;
      return out;
    },
    async paintTitle() {
      if (typeof this.titlePreDrawAudio === 'function') this.titlePreDrawAudio();
      orderLog.push('canvas:draw');
      return 'title';
    },
  };

  const canvas = { dataset: { rop3State: 'title' } };
  const ctx = {
    rop3: mockRoP3,
    rop3Host: { audio: adapter, title: { status: () => ({ phase: 'title' }) } },
    canvas,
  };
  vm.runInNewContext(`${paintCode}\nglobalThis.paint = paint;`, ctx);

  // 1. Initial title entry: paint() must start audio BEFORE drawing canvas graphics
  await ctx.paint();
  assert.deepEqual(orderLog, ['audio:play', 'canvas:draw'],
    'Title_Render @0x3ff88: SM_PlayBg(1) @0x402b4 must execute before drawing graphics');

  // Background the app (MainFrame_HideNotify -> SM_StopSound)
  adapter.suspend();
  orderLog.length = 0;

  // Foreground the app while title is visible
  const showCtx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: true, rop3PumpLastTs: 100,
    rop3FramePeriodMs: 50, canvas, rop3GameStarted: false,
    rop3Host: { audio: adapter, title: { status: () => ({ phase: 'title' }) } },
    rop3: mockRoP3,
  };
  vm.runInNewContext(`${showCode}\nglobalThis.rop3OnAppShow = rop3OnAppShow;`, showCtx);
  showCtx.rop3OnAppShow();

  // Title_ShowNotify @0x3f970 cleared latch: next title paint() starts audio BEFORE drawing
  await ctx.paint();
  assert.deepEqual(orderLog, ['audio:play', 'canvas:draw'],
    'Title_ShowNotify @0x3f970: foregrounding must re-arm pre-draw SM_PlayBg on next render');
});

test('S16-R2-06: real title boot re-Plays BGM before drawing after hide/show', async () => {
  // Title_ShowNotify @0x3f970 clears MainFrame+4 @0x3f97c; Title_Render
  // @0x3ff88 then takes the zero arm: SM_PlayBg(1) @0x402b4, flag set @0x402c0,
  // branch to the draw body @0x3ffa8. MainFrame_HideNotify @0x6e5f4 already
  // tail-called SM_StopSound @0x8a434, so PlayBgmSound @0x8a4bc really starts
  // the retained clip again.
  const { boot, renderer } = await bootPack3();
  const order = [];
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const play = p.play.bind(p);
    const pause = p.pause.bind(p);
    p.play = () => { order.push('play'); return play(); };
    p.pause = () => { order.push('pause'); pause(); };
    return p;
  }, publish: () => {} });
  audio.mount();
  for (const name of ['fillRect', 'drawImage', 'putImageData']) {
    const orig = renderer.ctx[name].bind(renderer.ctx);
    renderer.ctx[name] = (...args) => { order.push('draw'); return orig(...args); };
  }

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const paintCode = extractTitleNativePaint(appSrc);
  const showCode = extractAppFunction(appSrc, 'rop3OnAppShow');
  const canvas = { dataset: {} };
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3GameStarted: false, canvas,
    rop3: boot,
    rop3Host: { audio, front: {}, title: { status: () => ({ phase: 'title' }) } },
  };
  vm.runInNewContext(
    `${paintCode}\n${showCode}\nglobalThis.paint = paint;globalThis.show = rop3OnAppShow;`,
    ctx,
  );

  await ctx.paint();
  assert.deepEqual(order.slice(0, 2), ['play', 'draw'],
    'Title_Render @0x3ff88: the first-draw SM_PlayBg(1) @0x402b4 precedes drawing');
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the title latch plays once');
  order.length = 0;

  // MainFrame_HideNotify @0x6e5f4 -> SM_StopSound @0x8a434 (the host adapter's
  // suspend that rop3OnAppHide performs)
  audio.suspend();
  ctx.rop3AppHidden = true; // the lifecycle state rop3OnAppHide sets with that suspend
  assert.equal(audio.status().bgmId, null, 'hide stops the title BGM');
  order.length = 0;

  // Title_ShowNotify @0x3f970: clears MainFrame+4 @0x3f97c
  ctx.show();
  assert.equal(ctx.rop3AppHidden, false);
  await ctx.paint();
  assert.deepEqual(order.slice(0, 2), ['play', 'draw'],
    'after foreground the cleared latch re-runs SM_PlayBg(1) @0x402b4 before drawing');
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the resumed title plays exactly once');
  audio.poll();
  assert.equal(order.filter((op) => op === 'play').length, 1, 'the post-draw poll does not restart an audible track');
});

/* ------------------------------------------------------------- S16-R2-07 -- */

test('S16-R2-07: in-game menu BGM recovery runs after the owner finishes drawing (timerCB @0x7ea48)', async () => {
  // timerCB @0x7ea48: MainFrame_Process @0x7ea68 -> MainFrame_Render @0x7ea6c ->
  // CUSTOM_grpFlushLcd @0x7ea98 -> CheckPlayBGM @0x7ea9c.
  // All owner drawing and LCD flushing complete before this universal BGM recovery poll.
  // In the port, rop3GameSlice awaits rop3ActivePaintTail before calling rop3Host.audio.poll().
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const sliceCode = extractAppFunction(appSrc, 'rop3GameSlice');

  const orderLog = [];
  const rec = makeRecorder();
  const adapter = createRoP3AudioAdapter({ createPlayer: (src) => {
    const p = rec.createPlayer(src);
    const origPlay = p.play.bind(p);
    p.play = function() {
      orderLog.push('audio:play');
      return origPlay();
    };
    return p;
  }, publish: () => {} });
  adapter.mount();

  // 1. In game, BGM 0 starts
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });

  // 2. Open sound options: releases BGM
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open', sub: 'sound' });

  // 3. Hide: pauses BGM
  adapter.suspend();

  // 4. Show: arms BGM for two-stage recovery
  adapter.resume({ inGame: true, callback: 'gamesm' });

  // 5. Frame 1: poll 1 reloads clip (stage 1 CheckPlayBGM)
  adapter.poll();

  // Clear log before Frame 2
  orderLog.length = 0;

  // Frame 2: active owner painter (e.g. paintGameMenuFrame) is in flight asynchronously
  let activePaintTail = null;
  const menuPaintPromise = new Promise((resolve) => {
    queueMicrotask(() => {
      orderLog.push('menu:draw-complete');
      resolve();
    });
  });
  activePaintTail = menuPaintPromise;

  const ctx = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3GameStarted: true,
    rop3AppHidden: false,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Fx: null,
    rop3Host: { audio: adapter },
    rop3Shell: { menu: { snapshot: {} }, leaf: { kind: 'opt' } },
    rop3: {
      session: {
        snapshot: () => ({ wait: null }),
        clearPopupAckFrame() {},
        retireAckedPopup() {},
        lastFrameNoDraw: false,
      },
    },
    syncRoP3SelectMount() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    publishRoP3VmState() {},
    rop3PaintWaitOverlays() {},
    canvas: { dataset: {} },
    get rop3ActivePaintTail() { return activePaintTail; },
  };

  vm.runInNewContext(`${sliceCode}\nglobalThis.rop3GameSlice = rop3GameSlice;`, ctx);
  await ctx.rop3GameSlice();
  await menuPaintPromise;

  // CheckPlayBGM @0x7ea9c runs AFTER owner render and flush:
  // menu:draw-complete must precede audio:play!
  assert.deepEqual(orderLog, ['menu:draw-complete', 'audio:play'],
    'timerCB @0x7ea48: owner draw/flush must complete before universal CheckPlayBGM poll plays recovered BGM');
});

test('S16-R2-07: a hide during a pending successful menu paint cannot restart BGM', async () => {
  // MainFrame_HideNotify @0x6e5f4 stops the timer @0x6e624 and tails
  // SM_StopSound @0x8a434 -> StopBgmSound @0x8a3c8. No later frame, and so no
  // post-flush CheckPlayBGM @0x7ea9c, may run while the app is hidden.
  const { boot, renderer } = await bootPack3();
  const rec = makeRecorder();
  const audio = createRoP3AudioAdapter({ createPlayer: rec.createPlayer, publish: () => {} });
  audio.mount();
  audio.handle({ type: 'map', music: 1 });
  assert.equal(audio.status().bgmId, 1);

  const events = [];
  const originalLoad = renderer.loadImage.bind(renderer);
  let releaseArt;
  const artGate = new Promise((resolve) => { releaseArt = resolve; });
  let gated = false;
  renderer.loadImage = async (...args) => {
    if (!gated) { gated = true; events.push('asset-pending'); await artGate; }
    return originalLoad(...args);
  };
  const originalDraw = renderer.ctx.drawImage.bind(renderer.ctx);
  renderer.ctx.drawImage = (...args) => { events.push('draw'); return originalDraw(...args); };

  const ui = createGmUiMachine({ tab: () => 0, skipAnim: () => false });
  ui.changeGmUiState(1);
  const paper = createPaperMachine({ skipAnim: () => false });
  const snapshot = renderer.ctx.getImageData(0, 0, 240, 400);
  const paintTail = boot.paintGameMenuFrame({ ui, paper, tab: 0, isMain: true, snapshot });

  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const sliceCode = extractAppFunction(appSrc, 'rop3GameSlice');
  const hideCode = extractAppFunction(appSrc, 'rop3OnAppHide');
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3GameStarted: true, rop3AppHidden: false,
    rop3SliceBusy: false, rop3Mini: null, rop3Fx: null,
    rop3Host: { audio, front: {}, saves: {} },
    rop3Shell: { menu: { snapshot }, leaf: null },
    rop3: { session: { snapshot: () => ({ wait: null }), clearPopupAckFrame() {}, retireAckedPopup() {} } },
    syncRoP3SelectMount() {},
    rop3PublishWorld3Dispatch() {},
    rop3FinishWorldDispatchJournal() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    publishRoP3VmState() {},
    rop3PaintWaitOverlays() {},
    canvas: { dataset: {} },
    get rop3ActivePaintTail() { return paintTail; },
  };
  vm.runInNewContext(
    `${sliceCode}\n${hideCode}\nglobalThis.slice = rop3GameSlice;globalThis.hide = rop3OnAppHide;`,
    ctx,
  );

  const frame = ctx.slice();
  await new Promise((resolve) => setImmediate(resolve)); // let the real GameMenu painter reach its first artwork load
  assert.ok(events.includes('asset-pending'), 'the successful first menu artwork load is pending');
  ctx.hide();
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null, 'MainFrame_HideNotify @0x6e5f4 stopped BGM');

  releaseArt();
  await frame;
  assert.equal(ctx.rop3AppHidden, true);
  assert.equal(audio.status().bgmId, null,
    'completing the stale paint after HideNotify must not run CheckPlayBGM @0x7ea9c');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
