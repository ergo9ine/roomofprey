// Consolidated unit suite (9 source files): tests/unit/rop3/rop3-domain-p5.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { diffRoP3Checkpoint, exportRoP3Checkpoint, importRoP3Checkpoint } from '../../../src/packs/rop3/core/checkpoint.js';
import * as mini from '../../../src/packs/rop3/core/minigames/index.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { applyItemLoad, applyLoad, COLL_ITEM_MAX, COLL_ITEM_MIN, createRoP3MissionPop, createRoP3PlayClock, decodeItemSave, decodeProfileSave, decodeRunSave, defaultProfileSave, encodeItemSave, encodeProfileSave, encodeRoP3CheckpointLanes, encodeRunSave, ENDING_BANK_BYTES, ENDING_COUNT, foldPlaytimeForSaveRoP3, incInvenCntRoP3, incSaveCntRoP3, incTimeLCntRoP3, isCollItemRop3, ITEM_RECORD_MAX_TYPE, ITEM_SAVE_BYTES, ITEM_SAVE_FIELDS, playtimeAdvanceRoP3, playtimePauseRoP3, PROFILE_SAVE_BYTES, PROFILE_SAVE_FIELDS, pushRoP3MissionPop, RECORD_NAMES, RESTART_CARRYOVER_FIELDS, ROP3_SAVED_LANE_BY_NAME, RUN_SAVE_BYTES, RUN_SAVE_FIELDS, RUN_SAVE_NOT_PERSISTED, setMissionSwitchRoP3, stepRoP3MissionPop } from '../../../src/packs/rop3/core/saves.js';
import { getSwitchEventRop3, setRoP3SaveBankByte } from '../../../src/packs/rop3/core/state.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import { isMovingPaperMot } from '../../../src/packs/rop3/render/menu.js';
import { describeRoP3MissionPopDraw } from '../../../src/packs/rop3/render/missionpop.js';
import { createRoP3OptState, ROP3_OPTION_SPEED, rop3OptKey } from '../../../src/packs/rop3/render/optmenu.js';
import { planRoomSprites3, rop3RoomDp, rop3RoomViewRect } from '../../../src/packs/rop3/render/room.js';
import { getMaxFrame3, parseSpriteRecord3 } from '../../../src/packs/rop3/render/sprite.js';
import * as c3 from '../../../src/packs/rop3/resources/catalogs.js';
import { createRoP3RunDriver, createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { ROP3_POPUP_MSG } from '../../../src/packs/rop3/ui/popup.js';
import { createRoP3QuickSaveMachine, QUICKSAVE_POPUP_WIDTH_BUSY, QUICKSAVE_POPUP_WIDTH_DONE, requestRoP3QuickSave, SAVE_STATE, SAVE_STEP } from '../../../src/packs/rop3/ui/quicksave.js';
import { applyProfileSave, createRoP3SavesAdapter, projectProfileSave } from '../../../src/packs/rop3/ui/saves.js';
import { paintWidePartOp } from '../../../src/platform/primitives/raster565.js';
import { vmHash, vmSourceFiles } from '../../fixtures/lib/vm-hash.mjs';
import { applyRouteAction, openingBankOf, replayEnding } from '../../fixtures/rop3-routes/_replay.mjs';
import { enterHopVerdicts, terminalGateOk } from '../../fixtures/rop3-routes/derive.mjs';
import { bankView, drain, liveHotspotIds, loadWorld, newSession } from '../../fixtures/rop3-routes/lib.mjs';
import { changedBox, decodeStaged, fillUniform, LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { reachPregameLeaf } from '../../helpers/rop3-s07-pregame-route.js';
import { bootRoP3 } from '../../helpers/rop3-s12-boot.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs, { readFileSync } from 'node:fs';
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

// --- tests/rop3-p3l3-cold-save-content.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-p3l3-cold-save-content", async () => {
/** Reachable pre-game save after the shipped introduction.
 *
 * Cold Options digit 3 is GameMenu_select(1) @0x55cc4, which tails to
 * KeywordMenu_OnMsgOpen @0x6c94c. CollMain_loadRes @0x8dcfc is what loads
 * item slot 6. CSV_getByte @0x6a6e0 then faults on the null slot, so the old
 * Options → KeywordMenu → TimeLine → SysMenu save is not a route.
 *
 * This file plays through to map 1, quits from System, opens pre-game
 * SysMenu without selecting tab 1, and saves. playTimeMs is that intro.
 * It is not the cold TimeLine epoch clamp 0x15752618. ORIGINAL-BUG
 * P3-P3L3-01 still sits on the timeline arm, and ORIGINAL-BUG P3-S07-19
 * still sits on the save arm. The marker test checks both comments.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const CLAMPED_PLAYTIME_MS = 0x15752618; // GameFrame_PlaytimeForRank @0x4f7c4

const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

async function driveReachedSave() {
  const app = await bootRoP3();
  await reachPregameLeaf(app, 'sys', { titleSkip: 'corner' });
  const { flushFrames, key, ds, store } = app;
  key('ArrowDown');
  key('Enter');
  await flushFrames(20);
  if (ds().rop3Quicksave !== 'saved') {
    throw new Error(`save did not finish (quicksave=${ds().rop3Quicksave} popup=${ds().rop3MenuPopup})`);
  }
  const raw = store.get('roomofprey3.save.run');
  if (!raw) throw new Error('roomofprey3.save.run was not written');
  return JSON.parse(raw);
}

test('played intro save writes map 1 and the intro playtime, not the cold TimeLine epoch clamp', async () => {
  const out = await driveReachedSave();
  assert.equal(out.format, 'roomofprey3-native-save-v1');
  const dg = decodeRunSave(fromHex(out.dg_u));
  const kg = decodeProfileSave(fromHex(out.kg_h));
  assert.equal(dg.mapId, 1, 'the played room is map 1');
  assert.ok(kg.saveCnt >= 1, `GameData_incSaveCnt, got ${kg.saveCnt}`);
  assert.equal(kg.timeLCnt, 0, 'this route never opens TimeLine');
  assert.equal(kg.clearCnt, 0);
  assert.equal(kg.rankTimeMs, CLAMPED_PLAYTIME_MS, 'fresh _lRankTime stays at the init value');
  assert.equal(kg.missionSwitchBytes[1] & 0x02, 0, 'mission 9 is only the cold TimeLine epoch side effect');
  assert.ok(
    kg.playTimeMs > 0 && kg.playTimeMs < CLAMPED_PLAYTIME_MS,
    `intro playtime must not be the epoch clamp, got ${kg.playTimeMs}`,
  );
});

test('rop3OpenLeaf timeline arm and rop3SysActivate save arm carry ORIGINAL-BUG P3-P3L3-01 and P3-S07-19 markers', () => {
  const appSrc = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

  const leafStart = appSrc.indexOf('function rop3OpenLeaf(');
  const leafEnd = appSrc.indexOf('function rop3SysActivate(', leafStart);
  assert.ok(leafStart >= 0 && leafEnd > leafStart, 'rop3OpenLeaf slice located');
  const leafBlock = appSrc.slice(leafStart, leafEnd);
  const tlIdx = leafBlock.indexOf("else if (kind === 'timeline')");
  const sysIdx = leafBlock.indexOf("else if (kind === 'sys')", tlIdx);
  assert.ok(tlIdx >= 0 && sysIdx > tlIdx, 'timeline arm located');
  assert.match(
    leafBlock.slice(tlIdx, sysIdx),
    /rop3PauseForTitleTimeline\(g\)/,
    'cold-route timeline arm calls the marked PlaytimePause(1) helper',
  );
  const pauseStart = appSrc.indexOf('function rop3PauseForTitleTimeline(g) {');
  const pauseEnd = appSrc.indexOf('function rop3PlaytimeSlice(dtMs) {', pauseStart);
  assert.ok(pauseStart >= 0 && pauseEnd > pauseStart, 'rop3PauseForTitleTimeline located');
  assert.match(
    appSrc.slice(pauseStart, pauseEnd),
    /\/\/\s*ORIGINAL-BUG\s+P3-P3L3-01:/,
    'cold-route helper carries ORIGINAL-BUG P3-P3L3-01 marker',
  );

  const start = appSrc.indexOf('function rop3SysActivate(r) {');
  const end = appSrc.indexOf('function rop3HelpLines(page) {', start);
  assert.ok(start >= 0 && end > start, 'rop3SysActivate slice located');
  const block = appSrc.slice(start, end);
  const saveIdx = block.indexOf("if (row?.action === 'save')");
  const saveEnd = block.indexOf("if (row?.action === 'help')", saveIdx);
  assert.ok(saveIdx >= 0 && saveEnd > saveIdx, 'save arm located');
  assert.match(
    block.slice(saveIdx, saveEnd),
    /\/\/\s*ORIGINAL-BUG\s+P3-S07-19:/,
    'cold-route save row carries ORIGINAL-BUG P3-S07-19 marker',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-p3l3-pending-tap-page.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-p3l3-pending-tap-page", async () => {
/** P3L3-INT-01 R2: the stored touch act of the in-game GameMenu element dies with the touch page.
 *
 *  Native: every Options page / owner switch calls stuSetPage @0x90154 ->
 *  MainFrame_ElementPointXY @0x6e298 -> MainFrame_initTouchPoint @0x6e1d8 ->
 *  stuInitActCode, and stuSetPage then runs stuClear @0x8fe3c (HelpMenu_OnMsgOpen
 *  @0x52cdc tail-calls it with 0x17 in game, @0x52d68 with 0x14 out of game).
 *  MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 only STORES the act; the
 *  owner's Render draws and then consumes it (OptMainMenu_Render @0x58f24). So
 *  "tap Back on Options-main, press OK (-> Sound) before the next render" leaves
 *  the Sound page standing: the Back act was cleared by the page switch.
 *
 *  The test runs the REAL app.js sources (rop3DeferShellTap, rop3OptKeyNative,
 *  rop3GameMenuSlice) with the real Options state machine (optmenu.js).
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

function build({ gate } = {}) {
  const events = [];
  const st = createRoP3OptState({ sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], inGame: true });
  const leaf = { kind: 'opt', st };
  const menu = {
    tab: 3, box: { tab: 3 }, uiFrom: 3, snapshot: {},
    ui: { gmUiState: 5, changeGmUiState() {} },
    paper: { paperMot: 0x0d },
  };
  const shell = { menu, leaf };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => st.sel,
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => 1000,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3LeafBankAct: () => ({ act: 15004, page: 0 }), // Back zone
    rop3GameMenuTap: () => 'strip',
    rop3LeafTap: (lx, ly, act) => {
      events.push(`act:${act}@${st.page}`);
      return 'leaf';
    },
    rop3OptExec: (_calls, via) => `opt:${via}`,
    rop3OptKey,
    isMovingPaperMot,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:${st.page}`);
        if (gate) await gate.promise;
        return { events: [], state: 5, paperMot: 0x0d };
      },
    },
  });
  const code = `${slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8')}\n${slice('    function rop3OptKeyNative(key, via) {', '    // [rop3-parity-title-menu] QuickMenu (HUD')}`;
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, key: rop3OptKeyNative });`, context);
  return { api, st, leaf, shell, events, menu, context };
}

test('control: a stored act on an unchanged page is consumed at the next render tail', async () => {
  const { api, events } = build();
  assert.equal(api.defer(214, 110), 'queued');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:main', 'act:15004@main']);
});

test('R2: Options-main Back tap queued, OK key opens Sound before the render -> the stored act is dropped', async () => {
  const { api, st, events } = build();
  assert.equal(api.defer(214, 110), 'queued'); // Back act stored on Options-main
  api.key(-5, 'key:OK'); // OptMainMenu_KeyPressed OK -> OptSndMenu_OnMsgOpen (stuSetPage)
  assert.equal(st.page, 'snd');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd'], 'the Back act of the old page must not run on the Sound page');
  assert.equal(st.page, 'snd', 'APK stays on Sound (main -> snd, never snd -> main)');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd', 'paint:snd'], 'and it is not resurrected on a later render');
});

test('R2: an in-flight paint of the old page cannot consume the act queued on the new page', async () => {
  let release;
  const gate = { promise: new Promise((resolve) => { release = resolve; }) };
  const { api, st, events } = build({ gate });
  api.slice(); // paint begins on Options-main and is still in flight
  await flush();
  assert.deepEqual(events, ['paint:main']);
  api.key(-5, 'key:OK'); // page -> snd while the paint is in flight
  assert.equal(st.page, 'snd');
  assert.equal(api.defer(214, 110), 'queued'); // a fresh act on the Sound page
  release();
  await flush();
  assert.deepEqual(events, ['paint:main'], 'the stale render tail does not consume the new page\'s act');
  gate.promise = Promise.resolve();
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:main', 'paint:snd', 'act:15004@snd'], 'the next render of the Sound page consumes it');
});

test('R2: the Sound page back-and-forth (snd -> main -> snd) before a render still drops the act', async () => {
  const { api, st, events } = build();
  api.key(-5, 'key:OK');
  assert.equal(st.page, 'snd');
  assert.equal(api.defer(214, 110), 'queued');
  api.key(-16, 'key:CLR'); // back to main (OptMainMenu_OnMsgOpen(0)) ...
  assert.equal(st.page, 'main');
  api.key(-5, 'key:OK'); // ... and into Sound again: same page name, new touch-page generation
  assert.equal(st.page, 'snd');
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:snd'], 'the act stored before the double page switch is gone');
});

test('S12-V03: a pending character-list tap is discarded when opening profile page (CharInfoMenu_OnMsgOpen @0x329c4, stuInitActCode @0x6e228)', async () => {
  // A tap queued on character list followed by OK before next render opens profile page.
  // In native APK:
  // - CharMenu_KeyPressed @0x33e38 on OK calls CharInfoMenu_OnMsgOpen @0x329c4.
  // - CharInfoMenu_OnMsgOpen sets touch page 6 via stuSetPage @0x9017c -> MainFrame_initTouchPoint @0x6e2bc -> stuInitActCode @0x6e228,
  //   clearing the stored action code.
  // - The profile page stays open when its paper settles.
  const events = [];
  const nb = {
    view: 'char',
    char: { ids: [0, 1], mm: { cur: 0, perPage: 8 }, cm: [[0, 0], [0, 0]] },
  };
  const leaf = { kind: 'char', nb };
  const menu = {
    tab: 0, box: { tab: 0 }, uiFrom: 9, snapshot: {},
    ui: { gmUiState: 9, changeGmUiState(s) { this.gmUiState = s; } },
    paper: { paperMot: 0x01, changePaperState(mot) { this.paperMot = mot; } }, // moving paper to profile
  };
  const shell = { menu, leaf };
  let api = null;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3WallNow: () => 1000,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3NbProfile: () => 0,
    rop3NbCharDsc: () => ({}),
    rop3NbKwDsc: () => ({}),
    rop3NbLineCount: () => 1,
    nbCharInfoOpen: ({ ch }) => ({ ch, mm: { cur: 0 }, cm: [[0, 0], [0, 0]] }),
    nbChangeCmEff: () => {},
    rop3CloseGameMenu() {},
    rop3LeafBankAct: () => ({ act: 15004, page: 3 }),
    rop3GameMenuTap: () => 'strip',
    rop3LeafTap: (lx, ly, act) => {
      events.push(`act:${act}@${nb.view}`);
      if (nb.view === 'charinfo') {
        api.setView(leaf, 'char');
        return 'back';
      }
      return 'leaf';
    },
    isMovingPaperMot: (mot) => mot === 1, // mot 1 is moving, mot 7 is settled
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:${nb.view}`);
        return { events: [], state: 7, paperMot: menu.paper.paperMot };
      },
    },
  });
  const code = `${slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8')}\n${slice('    function rop3NbSetView(leaf, view) {', '    function rop3NbCharDsc(nb) {')}`;
  api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, setView: rop3NbSetView });`, context);

  // 1. Queue a tap on the character list
  assert.equal(api.defer(210, 120), 'queued');

  // 2. Open profile page via rop3NbSetView (equivalent to OK press calling CharInfoMenu_OnMsgOpen)
  api.setView(leaf, 'charinfo');
  assert.equal(nb.view, 'charinfo');

  // 3. Slice 1: paper is still moving (mot 1), slice paints charinfo
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:charinfo']);

  // 4. Slice 2: paper settles to motion 7
  menu.paper.paperMot = 7;
  api.slice();
  await flush();

  // With the fix: the old character-list tap was discarded by rop3NbSetView,
  // so no act runs, and view remains 'charinfo' (profile stays open).
  assert.equal(nb.view, 'charinfo', 'S12-V03: profile page must stay open after paper settles');
  assert.deepEqual(events, ['paint:charinfo', 'paint:charinfo'], 'no tap was delivered to charinfo');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-p3r2l-int-01-loader-toast.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-p3r2l-int-01-loader-toast", async () => {
/** P3R2L-INT-01 — deferred LoadFrame mode-3 run starts complete the mandatory
 *  MainFrame_Render -> MissionData_drawPop tail before post-flush audio poll.
 *
 *  Native rules (libroomofprey3.arm32, ARM):
 *   - StartMenu_select @0x8ed88 (fresh @0x8ee1c-@0x8ee28), InitComp_KeyPressed
 *     @0x8e314 (@0x8e340-@0x8e348) and RestartSaved_KeyPressed @0x8e34c
 *     (@0x8e378-@0x8e380) reserve LoadFrame_setLoadWhat(3) @0x6d750.
 *   - On the next timerCB @0x7ea48:
 *     - @0x7ea68 MainFrame_Process @0x6e4d8 -> LoadFrame_Process @0x6d8cc
 *       (mode-3 arm @0x6d964: MainMenu_freeRes, @0x6d968 GameFrame_PlaytimeStart,
 *       @0x6d96c GameFrame_loadRes, then LoadFrame_Finalize @0x6d7e0 ->
 *       @0x6d894 EventMgr_onMsgMapLoaded @0x4c468).
 *     - @0x7ea6c MainFrame_Render @0x6e654 invokes the newly installed owner
 *       Render through nBASE_Render @0x6e66c and unconditionally tail-calls
 *       MissionData_drawPop @0x349e0 at @0x6e674 (state 1 @0x34b48 draws at
 *       @0x34b64 and increments _iMPopFrm via @0x34a8c/@0x34aa0).
 *     - @0x7ea98 flushes the completed framebuffer; @0x7ea9c runs
 *       SM_CheckPlayBGM.
 *   - MissionData_Init @0x3495c is called only from MainFrame_Initialize
 *     @0x6e6f4 and MissionData_drawPop @0x34c34 when the queue drains empty;
 *     GameData_loadDataType @0x4e920 (modes 0/2/3) preserves live notices.
 *   - Shipped ms/SCR_M_143 F2 tail at byte 58 (5f18370324010d051c) awards
 *     ending 24 (section 1 -> mission 5 in GameData_setSwitchEndOn @0x4f458 /
 *     @0x4f4d8), shows player-acknowledged hint text 36, waits 5 frames and
 *     returns to MainMenu via op28 (LoadFrame mode 5) with mission 5 live.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(A3, name), 'utf8'));
const CONTENT = readJson('content.json');
const MAPS = readJson('maps.json');
const DIMS = new Map(readJson('manifest.json').images.map((i) => [i.src, i]));

const SHIPPED_TAIL = '5f18370324010d051c';
const scene143 = MAPS.scenes.find((s) => s.id === 143);
assert.equal(scene143.functions.chunks[2].hex.slice(58 * 2), SHIPPED_TAIL,
  'ms/SCR_M_143 F2 byte 58 matches shipped ending-24 cascade');

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const EXTRACT = new Set([
  'rop3Pump', 'rop3GameSlice', 'rop3MissionPopSlice', 'rop3MissionPopDrain',
  'rop3MissionPopPaint', 'rop3PaintMissionPopOps', 'rop3MissionPopOverOwner',
  'rop3OwnerPaintStart', 'rop3OwnerPaintDone', 'rop3PaintMissionPopupOverlay',
  'rop3PaintWaitOverlays', 'rop3PlaytimeSlice', 'rop3GameMenuSlice',
  'rop3QuickMenuSlice', 'rop3NotebookSlice', 'rop3QuickSaveBandSlice',
  'rop3ConsumeMainMenuHandoff', 'rop3ReturnToMainMenu', 'rop3PaintFrame',
  'startRoP3Run',
]);

const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

for (const name of EXTRACT) {
  assert.ok(found.has(name), `missing production function ${name}`);
}

const noop = () => {};
const settle = (ms) => new Promise((r) => setTimeout(r, ms));

function createTailAndOpeningSession(boot) {
  const vmScene0 = boot.pack3.vmMaps.find((m) => m.id === 0);
  const tailMap = {
    id: 143,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: SHIPPED_TAIL.length / 2, hex: SHIPPED_TAIL }] },
    strings: { count: 37, entries: Array.from({ length: 37 }, (_, id) => ({ id, text: `text${id}` })) },
  };
  const dims = new Map(boot.pack3.imageDimensions);
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  const s = new RoP3GameSession({
    maps: [vmScene0, tailMap],
    sprites: boot.pack3.spritesJson?.sprites ?? [],
    imageDimensions: dims,
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: (id) => (id === 24 ? 1 : 0),
  });
  s.enterMap(143);
  return s;
}

async function createWorld({ hasSave = true, enterRealScene0 = true } = {}) {
  const trace = [];
  const driverLog = [];
  const box = { owner: 'mainmenu', seenOwner: false };
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    textBaseline: '',
    globalCompositeOperation: 'source-over',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    fillRect(x, y, w, h) {
      if (!box.seenOwner && x === 0 && y === 0 && w === 240 && h === 400) {
        trace.push(`owner:${box.owner}`);
        box.seenOwner = true;
      }
    },
    drawImage() {},
    fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const d = DIMS.get(src);
      assert.ok(d, `missing image ${src}`);
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus() {},
  });
  const s = createTailAndOpeningSession(boot);
  const canvas = { width: 240, height: 400, dataset: {} };
  const paints = [];
  const rop3MissionPop = createRoP3MissionPop();
  const rop3PlayClock = { paused: 0, runMs: 0 };
  const c = {
    activations: [],
    rop3: { session: s, syncSceneFromVm: noop, paintQuickSaveBand: async () => {} },
    canvas,
    gate: { isCurrent: () => true },
    token: 1,
    notify: noop,
    disposeRoP3MiniGame: noop,
    rop3AppHidden: false,
    rop3GameStarted: true,
    rop3StartInFlight: false,
    rop3PendingLoadWhat5: false,
    rop3SliceBusy: false,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 50,
    rop3FramePeriodMs: 50,
    rop3PumpLastTs: 0,
    rop3PaintFrameDue: true,
    rop3LeaveFxSeen: 0,
    rop3PendingMainMenuHandoff: null,
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3MissionPop,
    rop3MissionPopBusy: false,
    rop3MissionPopShown: false,
    rop3MissionPopOps: null,
    rop3MissionPopOwnerPaints: 0,
    rop3WaitFrameRepainted: false,
    rop3WaitOverlayPop: null,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      saves: {
        quickSavePopup: null,
        hasRunSave: () => hasSave,
      },
      audio: {
        handle: noop,
        poll: () => { trace.push('audio:poll'); },
      },
      gameover: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      credits: { status: () => ({ mounted: false, freed: false, running: false }), unmount: noop },
      select: { status: () => ({ mounted: false }), unmount: noop },
      title: null,
    },
    rop3PlayClock,
    playtimeStartRoP3: noop,
    playtimePauseRoP3: noop,
    playtimeAdvanceRoP3: noop,
    rop3SyncElementFrameRate: noop,
    createRoP3MissionPop,
    pushRoP3MissionPop,
    stepRoP3MissionPop,
    describeRoP3MissionPopDraw,
    paintRoP3MissionPop: (ignored, ops) => {
      trace.push('mission:composite');
      paints.push(ops);
      return { painted: ops.length, missing: [] };
    },
    renderer,
    rop3HostArt: null,
    getMissionTitle: () => '정상 도달',
    rop3ShellCatalog: (fn, id) => fn(id),
    rop3ShellText: () => '미션 완료',
    rop3Mini: null,
    rop3Fx: {},
    syncRoP3SelectMount: noop,
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3PublishWorldTouchResult: noop,
    rop3HudPendingStep: () => 'none',
    rop3WorldNav: null,
    rop3PublishIdleNav: noop,
    rop3FinishWorldDispatchJournal: noop,
    publishRoP3VmState: noop,
    rop3ResetWorldNav: noop,
    syncRoP3DialoguePaging: noop,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3RenderRoomWithBand: async () => {
      paints.push('room');
      trace.push('owner:room');
    },
    rop3PaintRoomAndDialogue: async (t) => { paints.push(`dlg:${t}`); },
    requestAnimationFrame: noop,
    paints,
  };
  c.rop3Host.title = createRoP3TitleAdapter({
    ctx,
    content: () => CONTENT,
    publish: (key, value) => { canvas.dataset[key] = String(value); },
    session: {
      titleHasSave: () => hasSave,
      titleReadData: () => ({ hasKg: hasSave }),
      titleOnPhase() {},
      titleActivate(target) {
        c.activations.push(target);
        if (target === 'confirm:gameinit:save' || target === 'confirm:restart:save') {
          c.rop3RunDriver.prepare(target.includes('gameinit') ? 'gameinit' : 'restart');
        }
        if (target === 'new-game' || target === 'confirm:gameinit:yes' || target === 'confirm:restart:yes') {
          void c.startRoP3Run(target === 'new-game' ? 'new' : target.includes('gameinit') ? 'gameinit' : 'restart');
        }
      },
    },
    titleNative: {
      paint: () => boot.paintTitle(),
      key: (code) => boot.titleKey(code),
      paintMenu: (sel) => boot.paintMainMenu(sel),
      resetMenu: (full) => boot.resetMainMenu(full),
      paintStart: (...args) => boot.paintStartMenu(...args),
      openStart: (...args) => boot.openStartMenu(...args),
      startReady: () => boot.startMenuReady(),
      startMoved: () => boot.startMenuMoved(),
      paintConfirm: (...args) => boot.paintStartConfirm(...args),
      openConfirm: (...args) => boot.openStartConfirm(...args),
      paintQuit: (...args) => boot.paintQuitMenu(...args),
      openQuit: (...args) => boot.openQuitMenu(...args),
      quitReady: () => boot.quitMenuReady(),
      quitMoved: () => boot.quitMenuMoved(),
    },
  });

  const code = [...found.values()].join('\n');
  vm.runInContext(code, vm.createContext(c), { timeout: 10000 });

  c.rop3RunDriver = createRoP3RunDriver({
    session: { titleOnPhase() {} },
    title: c.rop3Host.title,
    audio: c.rop3Host.audio,
    saves: {
      hasRunSave: () => hasSave,
      loadRun: () => (hasSave ? { run: { mapId: 0 } } : null),
      writeFreshRun: ({ withKg } = {}) => driverLog.push(withKg ? 'save:fresh' : 'save:restart'),
    },
    resetRun: () => {
      c.rop3MissionPopDrain();
      c.rop3.session.resetRoP3Run();
    },
    dgReinit: () => {
      c.rop3MissionPopDrain();
      c.rop3.session.resetRoP3Run();
    },
    newGame: async () => {
      driverLog.push('LoadFrame_Process:newGame');
      if (enterRealScene0) {
        s.enterMap(0);
        if (s.wait === 'delay' && s.delayTicks > 0) s.delayTicks -= 1;
      }
      box.owner = 'opening';
      box.seenOwner = false;
      ctx.fillRect(0, 0, 240, 400);
      return true;
    },
  });

  c.check = () => {
    assert.equal(canvas.dataset.rop3HostError, undefined, `host error: ${canvas.dataset.rop3HostError}`);
    assert.ok(!canvas.dataset.rop3TitleError, `title error: ${canvas.dataset.rop3TitleError}`);
  };

  await boot.paintMainMenu(0);
  await boot.paintQuitMenu();

  async function pump(ts) {
    trace.length = 0;
    box.seenOwner = false;
    c.rop3Pump(ts);
    await settle(20);
    c.check();
    return { ts, trace: trace.slice(), toast: canvas.dataset.rop3MissionPop, due: c.rop3PaintFrameDue };
  }

  return {
    s,
    c,
    boot,
    trace,
    driverLog,
    paints,
    pump,
    setOwner: (name) => { box.owner = name; },
  };
}

async function driveShippedTailToStartMenu(w) {
  let ts = 950;
  await w.pump(ts);
  for (let i = 0; i < 5 && w.s.wait !== 'dialogue'; i += 1) await w.pump(ts += 60);
  assert.equal(w.s.wait, 'dialogue');
  assert.equal(w.s.dialogue.textId, 36);
  w.s.advanceDialogue();
  for (let i = 0; i < 16 && w.c.rop3GameStarted; i += 1) {
    await w.pump(ts += 60);
    if (!w.c.rop3GameStarted) break;
  }
  assert.equal(w.c.rop3GameStarted, false, 'op28 staged lw5 reached MainMenu');
  assert.notEqual(w.c.canvas.dataset.rop3MissionPop, 'idle', 'mission 5 notice still live at MainMenu');

  w.c.rop3Host.title.handleKey('OK');
  w.setOwner('startmenu');
  let frames = 0;
  while (!w.boot.startMenuReady() && frames < 20) {
    await w.pump(ts += 60);
    frames += 1;
  }
  assert.equal(w.boot.startMenuReady(), true, 'StartMenu paper settled');
  assert.equal(w.c.rop3MissionPop.cur, 5, 'mission 5 notice still held after StartMenu settle');
  return ts;
}

test('P3R2L-INT-01: GameInit -> InitComp deferred loader callback advances and composites live mission 5 over opening wait frame', async () => {
  const w = await createWorld({ hasSave: true, enterRealScene0: true });
  let ts = await driveShippedTailToStartMenu(w);
  const { c, s } = w;

  // StartMenu row 1 (continue) + 3 downs -> row 4 (GameInit).
  for (let i = 0; i < 3; i += 1) c.rop3Host.title.handleKey('down');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:gameinit');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'message:initComp');

  const beforeAckFrm = c.rop3MissionPop.frm;
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm-gameinit');
  await Promise.resolve();

  // InitComp_KeyPressed @0x8e340-@0x8e348 reserves LoadFrame_setLoadWhat(3) only.
  assert.equal(s._hostPendingRunStart, 'gameinit');
  assert.equal(c.rop3GameStarted, false);
  assert.equal(c.rop3MissionPop.frm, beforeAckFrm, 'input callback must not advance MissionData');

  const before = { ...c.rop3MissionPop };
  w.paints.length = 0;
  const callback = await w.pump(ts += 60);
  const after = { ...c.rop3MissionPop };

  assert.equal(c.rop3GameStarted, true);
  assert.equal(s.mapId, 0);
  assert.equal(s.wait, 'delay', 'real scene-0 entry script parks on op13 delay');
  assert.equal(after.cur, 5);
  assert.equal(after.frm, before.frm + 1,
    'MainFrame_Render @0x6e674 -> MissionData_drawPop @0x349e0 must advance mission 5 on the completed GameInit loader callback');
  assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll'],
    'timerCB @0x7ea6c/@0x7ea9c: opening owner renders first, MissionData_drawPop composites second, CheckPlayBGM polls third');

  // Extra non-due rAFs preserve completed pixels without advancing or lone-compositing.
  assert.deepEqual((await w.pump(ts + 16)).trace, []);
  assert.deepEqual((await w.pump(ts + 32)).trace, []);
  assert.equal(c.rop3MissionPop.frm, after.frm);

  // Next scheduled in-game frame steps once more (no double-step).
  await w.pump(ts += 60);
  assert.equal(c.rop3MissionPop.frm, after.frm + 1);
});

test('P3R2L-INT-01: RestartSaved deferred loader callback advances and composites live mission 5 over opening wait frame', async () => {
  const w = await createWorld({ hasSave: true, enterRealScene0: true });
  let ts = await driveShippedTailToStartMenu(w);
  const { c, s } = w;

  // StartMenu row 1 (continue) -> up -> row 0 (RestartMenu -> RestartQ -> RestartSaved).
  c.rop3Host.title.handleKey('up');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:restart');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm:restartQ');
  c.rop3Host.title.handleKey('left');
  assert.equal(c.rop3Host.title.handleKey('OK'), 'message:restartSaved');

  const beforeAckFrm = c.rop3MissionPop.frm;
  assert.equal(c.rop3Host.title.handleKey('OK'), 'confirm-restart-yes');
  await Promise.resolve();

  // RestartSaved_KeyPressed @0x8e378-@0x8e380 reserves LoadFrame_setLoadWhat(3) only.
  assert.equal(s._hostPendingRunStart, 'restart');
  assert.equal(c.rop3GameStarted, false);
  assert.equal(c.rop3MissionPop.frm, beforeAckFrm);

  const before = { ...c.rop3MissionPop };
  const callback = await w.pump(ts += 60);
  const after = { ...c.rop3MissionPop };

  assert.equal(c.rop3GameStarted, true);
  assert.equal(s.wait, 'delay');
  assert.equal(after.cur, 5);
  assert.equal(after.frm, before.frm + 1,
    'MainFrame_Render @0x6e674 must advance mission 5 on the completed RestartSaved loader callback');
  assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll']);
});

test('P3R2L-INT-01: fresh New Game deferred loader callback advances and composites live mission 5 without duplicate room repaint', async () => {
  for (const enterRealScene0 of [true, false]) {
    const w = await createWorld({ hasSave: false, enterRealScene0 });
    let ts = await driveShippedTailToStartMenu(w);
    const { c, s } = w;

    // With no run save, StartMenu opens on row 0 (fresh StartMenu_select @0x8ee1c-@0x8ee28).
    const beforeSelectFrm = c.rop3MissionPop.frm;
    assert.equal(c.rop3Host.title.handleKey('OK'), 'activate:new-game');
    await Promise.resolve();

    assert.equal(s._hostPendingRunStart, 'new');
    assert.equal(c.rop3GameStarted, false);
    assert.equal(c.rop3MissionPop.frm, beforeSelectFrm);

    const before = { ...c.rop3MissionPop };
    w.paints.length = 0;
    const callback = await w.pump(ts += 60);
    const after = { ...c.rop3MissionPop };

    assert.equal(c.rop3GameStarted, true);
    assert.equal(s.wait, enterRealScene0 ? 'delay' : null);
    assert.equal(after.cur, 5);
    assert.equal(after.frm, before.frm + 1,
      `MainFrame_Render @0x6e674 must advance mission 5 on fresh New Game loader callback (enterRealScene0=${enterRealScene0})`);
    assert.deepEqual(callback.trace, ['owner:opening', 'mission:composite', 'audio:poll'],
      `opening owner -> MissionData_drawPop -> CheckPlayBGM order (enterRealScene0=${enterRealScene0})`);
    assert.equal(w.paints.includes('room'), false,
      'completed loader callback must composite directly over the newly installed owner without an extra room repaint');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-quicksave-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-quicksave-faithful", async () => {
/** Pack-3 QUICK-SAVE faithful step machine tests
 *
 *  Proves the native step machine (guest3.arm32):
 *   - QuickSave_OnMsgOpen @0x530cc (msgs 0x10 / 0x12 / 0x14, width 0x50)
 *   - SysMenu_ProcessSave @0x531e8 (steps 3 -> 2 -> 1, write at step 2, done msgs 0x11 / 0x13 at width 240)
 *   - QuickSave_KeyPressed @0x53020 (step 1 -> release to state 0)
 *   - A second request while a notice stands is ignored (no re-entry arm natively)
 *   - Op95 mode-1 path (never gated by op25's flag)
 */


// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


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
  const here = path.dirname(fileURLToPath(__TESTS_URL));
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
  const here = path.dirname(fileURLToPath(__TESTS_URL));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop3', 'index.js'), 'utf8');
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
  const here = path.dirname(fileURLToPath(__TESTS_URL));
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
  const here = path.dirname(fileURLToPath(__TESTS_URL));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop3', 'index.js'), 'utf8');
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
  const here = path.dirname(fileURLToPath(__TESTS_URL));
  const src = fs.readFileSync(path.join(here, '..', 'src', 'packs', 'rop3', 'index.js'), 'utf8');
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-room-paint-built.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-room-paint-built", async () => {
/** RoP3 room paint BUILD fidelity — pixel-hash proof that pack-3 rooms paint
 *  their sprites/overlays at the native boxes with the native blend.
 *
 *  The audit (tests/rop3-room-paint-faithful.test.js) pinned the pack-2-wide
 *  defects; this suite proves the built fix, using the pack-2 room-paint
 *  template (tests/rop2-render-room-paint.test.js) and the shared pixel oracle.
 *
 *  Two painters over the SAME post-fix plan:
 *  - legacy: the pre-fix pack-3 semantics — every part plain-blitted at the
 *    native box (the title/boot path before this job; no effect rasterizer, no
 *    mirror transform, wide alpha ignored);
 *  - native: narrow mirrors via the DM_DrawImageMirror transform (mode 4 = V,
 *    else H), wide parts via the shared exact 565 rasterizer (paintWidePartOp)
 *    at the native left/top/boxW/boxH.
 *  A narrow-only room is byte-identical under both; wide rooms differ; every
 *  wide part lands inside its native footprint with an independently
 *  recomputed blend value. Plan order / motion wiring is pinned at plan level.
 *
 *  The final test boots the REAL renderRoom on the software canvas and asserts
 *  the DRAWN counts it publishes (the headless phone-case contract).
 *
 *  No image is ever viewed; only hashes, counts and declared dimensions.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-room-paint-faithful', 'census.json'), 'utf8'));

function loadPack3() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  return { images, records, payloads, maps: mapsJson.maps, spritesJson, manifest };
}

function makeRoomDeps(pack) {
  const decoded = new Map();
  return {
    parseDefinition: (name) => {
      const hex = pack.payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => {
      const rec = pack.records.get(name);
      return (rec?.imageIds || []).map((id) => {
        const img = pack.images.get(id);
        return { width: img.width, height: img.height, src: img.src, id };
      });
    },
    resolveChild: (container, child) => {
      const key = `${container}:${child}`;
      if (!decoded.has(key)) {
        const rec = pack.records.get(container);
        const img = pack.images.get(rec.imageIds[child]);
        decoded.set(key, decodeStaged(img.src));
      }
      return decoded.get(key);
    },
  };
}

const sha256 = (px) => crypto.createHash('sha256').update(px).digest('hex');

function plansFor(pack, roomId, extra = {}) {
  const room = pack.maps.find((r) => r.id === roomId);
  const deps = makeRoomDeps(pack);
  const plans = planRoomSprites3(room, {
    parseDefinition: deps.parseDefinition,
    containerChildren: deps.containerChildren,
    motionStates: new Map(),
    advance: false,
    ox: 0,
    oy: 0,
    ...extra,
  });
  return { room, plans, resolveChild: deps.resolveChild };
}

/** Pre-fix pack-3 paint: plain blit at the native box, no blend/mirror. */
function paintRoomLegacy(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      const left = Number.isInteger(part.left) ? part.left : part.x;
      const top = Number.isInteger(part.top) ? part.top : part.y;
      ctx.drawImage(resolveChild(plan.container, part.child), Math.round(left), Math.round(top));
    }
  }
}

/** Native paint (what boot.js renderRoom implements). */
function paintRoomNative(ctx, plans, resolveChild) {
  for (const plan of plans) {
    for (const part of plan.parts) {
      if (!Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
      const image = resolveChild(plan.container, part.child);
      if (part.op === 'drawEffect') {
        paintWidePartOp(ctx, part, image);
      } else if (part.op === 'drawImageMirror') {
        ctx.save();
        if (part.mode === 4) {
          ctx.translate(part.left, part.top + image.height);
          ctx.scale(1, -1);
        } else {
          ctx.translate(part.left + image.width, part.top);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(image, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(image, part.left, part.top);
      }
    }
  }
}

const upscale5 = (v) => (v << 3) | (v >> 2);
const upscale6 = (v) => (v << 2) | (v >> 4);

/** Independent per-pixel recompute of one native wide part, angle 0, no
 *  mirror, blend 7 (ADD: min(s+d,31)) — the closed form of DM_SetBlendingTable565
 *  slot 7. Duplicated rules, never the rasterizer under test. */
function recomputeAddWidePixel(src, box, dx, dy, backdrop) {
  const sw = src.width;
  const sh = src.height;
  const stepU = Math.trunc((sw * 1024) / box.w) + 1;
  const stepV = Math.trunc((sh * 1024) / box.h) + 1;
  const u = (dx * stepU) >> 10;
  const v = (dy * stepV) >> 10;
  if (u < 0 || u >= sw || v < 0 || v >= sh) return { skip: true };
  const si = (v * sw + u) * 4;
  if (src.px[si + 3] === 0) return { skip: true };
  const sr = src.px[si];
  const sg = src.px[si + 1];
  const sb = src.px[si + 2];
  if ((((sr >> 3) << 11) | ((sg >> 2) << 5) | (sb >> 3)) === 0) return { skip: true };
  const sR = sr >> 3;
  const sB = sb >> 3;
  const sG5 = (sg >> 2) >> 1;
  const tR = Math.min(sR + (backdrop[0] >> 3), 31);
  const tB = Math.min(sB + (backdrop[2] >> 3), 31);
  const tG = Math.min(sG5 + ((backdrop[1] >> 2) >> 1), 31);
  const word = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
  return { rgba: [upscale5((word >> 11) & 0x1f), upscale6((word >> 5) & 0x3f), upscale5(word & 0x1f), 255] };
}

test('rop3 room paint: every narrow-only room is byte-identical under the legacy and native painters', () => {
  const pack = loadPack3();
  let covered = 0;
  const checkedRooms = [];
  for (const room of pack.maps) {
    const { plans, resolveChild } = plansFor(pack, room.id);
    const parts = plans.flatMap((p) => p.parts);
    // narrow-only precondition: no drawEffect and no narrow mirror.
    if (parts.some((part) => part.op !== 'drawImage')) continue;
    if (parts.length === 0) continue; // empty cell 0: nothing to prove
    covered += 1;
    checkedRooms.push(room.id);
    const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomLegacy(legacy.ctx, plans, resolveChild);
    const native = makeSoftwareCanvas(LCD_W, LCD_H);
    fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
    paintRoomNative(native.ctx, plans, resolveChild);
    assert.equal(sha256(native.px), sha256(legacy.px), `room ${room.id} is pixel-identical`);
  }
  assert.ok(covered >= 5, `covered ${covered} non-empty narrow-only rooms (${checkedRooms.join(',')})`);
});

test("rop3 room paint: room 0 sao/SPR_AO_00 (blend 7 add) lands at its native centred box with independently recomputed math", () => {
  const pack = loadPack3();
  const { plans, resolveChild } = plansFor(pack, 0);
  const legacy = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(legacy.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomLegacy(legacy.ctx, plans, resolveChild);
  const native = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(native.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomNative(native.ctx, plans, resolveChild);
  assert.notEqual(sha256(native.px), sha256(legacy.px), 'room 0 paint changes with the wide fix');

  const overlay = plans.find((p) => p.definition === 'sao/SPR_AO_00');
  assert.ok(overlay, 'room 0 plans the AO_00 overlay');
  const part = overlay.parts.find((p) => p.op === 'drawEffect');
  assert.ok(part, 'AO_00 is a wide drawEffect part');
  assert.equal(part.scale, 7, 'blend slot 7 (ADD)');
  assert.equal(part.angle, 0);
  assert.equal(part.transposed, false);
  assert.equal(part.mode, 0x10, 'plain (no mirror)');
  assert.equal(part.left, part.x - (part.boxW >> 1), 'FIXED: 100/100 non-grey wide part is CENTRED at partX - w>>1');
  assert.equal(part.top, part.y - (part.boxH >> 1), 'FIXED: CENTRED at partY - h>>1');

  const box = { left: part.left, top: part.top, w: part.boxW, h: part.boxH };
  assert.ok(Number.isInteger(box.left) && Number.isInteger(box.top)
    && Number.isInteger(box.w) && Number.isInteger(box.h), 'native box resolved');
  assert.equal(box.w, 165, 'iao/MGR_AO_00 child 0 is 165x80');
  assert.equal(box.h, 80);
  assert.ok(box.left === 113 && box.top === 105, `native AO_00 box at (113,105) got (${box.left},${box.top})`);

  const source = resolveChild(overlay.container, part.child);
  const solo = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(solo.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(solo.px);
  paintWidePartOp(solo.ctx, part, source);
  const changed = changedBox(before, solo.px, LCD_W, LCD_H);
  assert.ok(changed !== null, 'AO_00 paint changes pixels');
  assert.ok(changed[0] >= box.left && changed[1] >= box.top
    && changed[0] + changed[2] <= LCD_W && changed[1] + changed[3] <= LCD_H,
  'AO_00 paints inside its native footprint (clipped by the canvas right edge)');

  const backdrop = [96, 96, 96, 255];
  let recomputed = 0;
  for (let dy = 0; dy < box.h; dy += 1) {
    for (let dx = 0; dx < box.w; dx += 1) {
      const x = box.left + dx;
      const y = box.top + dy;
      if (x < 0 || y < 0 || x >= LCD_W || y >= LCD_H) continue;
      const want = recomputeAddWidePixel(source, box, dx, dy, backdrop);
      const got = pixelAt(solo.px, LCD_W, x, y);
      if (want.skip) {
        assert.deepEqual(got, backdrop, `AO_00 key sample keeps backdrop (${dx},${dy})`);
      } else {
        assert.deepEqual(got, want.rgba, `AO_00 add-blend mismatch (${dx},${dy})`);
      }
      recomputed += 1;
    }
  }
  assert.ok(recomputed > 1000, `AO_00 recomputed pixels cover the clipped box (${recomputed})`);
});

test('rop3 room paint: a mirrored def flips (room 17 sno/SPR_NO_111 mode 8)', () => {
  const pack = loadPack3();
  assert.ok(CENSUS.rooms.withMirror.includes(17), 'room 17 is in the census mirror set');
  const { plans, resolveChild } = plansFor(pack, 17);
  let hit = null;
  for (const plan of plans) {
    for (const part of plan.parts) {
      if (part.op === 'drawImageMirror') { hit = { plan, part }; break; }
    }
    if (hit) break;
  }
  assert.ok(hit, 'room 17 plans a narrow mirror part');
  assert.ok(hit.part.mode === 8 || hit.part.mode === 4, `mirror mode is H(8) or V(4) got ${hit.part.mode}`);
  assert.equal(hit.plan.definition, 'sno/SPR_NO_111', 'the mirror comes from NO_111');
  const image = resolveChild(hit.plan.container, hit.part.child);

  const plain = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(plain.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  plain.ctx.drawImage(image, hit.part.left, hit.part.top);
  const mirrored = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(mirrored.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  paintRoomNative(mirrored.ctx, [{ ...hit.plan, parts: [hit.part] }], resolveChild);

  const w = image.width;
  const h = image.height;
  const left = hit.part.left;
  const top = hit.part.top;
  let flipped = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = hit.part.mode === 4 ? x : w - 1 - x; // V mirror keeps x, H flips x
      const sy = hit.part.mode === 4 ? h - 1 - y : y; // V flips y, H keeps y
      const px = left + sx;
      const py = top + sy;
      const gx = left + x;
      const gy = top + y;
      if (px < 0 || py < 0 || px >= LCD_W || py >= LCD_H) continue;
      if (gx < 0 || gy < 0 || gx >= LCD_W || gy >= LCD_H) continue;
      const want = pixelAt(plain.px, LCD_W, px, py);
      const got = pixelAt(mirrored.px, LCD_W, gx, gy);
      if (want[3] === 0 && got[3] === 0) continue;
      assert.deepEqual(got, want, `NO_111 mirror mismatch at (${x},${y})`);
      flipped += 1;
    }
  }
  assert.ok(flipped > 0, `mirror flipped ${flipped} pixels`);
});

test('rop3 room paint: overlays paint after sprites; overlays gate half-rate, sprites advance every frame', () => {
  const pack = loadPack3();
  // Room 0 z-order: sprites (def list) before overlays (top list), each Y-sorted.
  const { room: r0, plans } = plansFor(pack, 0);
  const kinds = plans.map((p) => (p.key.startsWith('sp:') ? 'sp' : 'ov'));
  assert.deepEqual(kinds, ['sp', 'sp', 'sp', 'sp', 'ov'], 'all sprites before the overlay');
  const s16 = (v) => (v >= 0x8000 ? v - 0x10000 : v);
  const yOf = plans.filter((p) => p.key.startsWith('sp:'))
    .map((p) => s16(r0.sprites[Number(p.key.split(':')[1])].y));
  assert.ok(yOf.every((v, i) => i === 0 || yOf[i - 1] <= v), `sprites Y-ascending (${yOf.join(',')})`);

  // Half-rate gate: room 0 overlay AO_00 (multi-cell), room 3 sprite NO_210.
  assert.ok(getMaxFrame3(parseSpriteRecord3(
    Uint8Array.from(Buffer.from(pack.payloads.get('sao/SPR_AO_00'), 'hex')), 'sao/SPR_AO_00'), 0, 0) > 0,
  'AO_00 is multi-cell');
  const overlayStates = new Map();
  const oCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const plansF = plansFor(pack, 0, { advance: true, frameCount, motionStates: overlayStates }).plans;
    oCells.push(plansF.find((p) => p.definition === 'sao/SPR_AO_00')?.drawnCell);
  }
  assert.deepEqual(oCells, [0, 1, 1, 2], 'overlay half-rate gate (holds on odd frames)');
  const spriteStates = new Map();
  const sCells = [];
  for (const frameCount of [0, 1, 2, 3]) {
    const plansF = plansFor(pack, 3, { advance: true, frameCount, motionStates: spriteStates }).plans;
    sCells.push(plansF.find((p) => p.definition === 'sno/SPR_NO_210')?.drawnCell);
  }
  assert.notEqual(sCells[1], sCells[0], 'sprite advances on frame 1 too (kind 3, no gate)');
  assert.notEqual(sCells[2], sCells[1], 'sprite advances on frame 2');
  for (const st of [...overlayStates.values(), ...spriteStates.values()]) {
    assert.equal(st.hold, 1, 'loader seeds hold=1 (endless loop)');
  }
});

test('rop3 room paint: a hold=1 loader loops (never freezes) across a full cycle', () => {
  const pack = loadPack3();
  const rec = parseSpriteRecord3(
    Uint8Array.from(Buffer.from(pack.payloads.get('sno/SPR_NO_210'), 'hex')), 'sno/SPR_NO_210');
  const maxFrame = getMaxFrame3(rec, 0, 0);
  assert.ok(maxFrame > 0, `NO_210 is multi-cell (maxFrame ${maxFrame})`);
  const states = new Map();
  const cells = [];
  for (let f = 0; f < maxFrame + 3; f += 1) {
    const plans = plansFor(pack, 3, { advance: true, frameCount: f, motionStates: states }).plans;
    cells.push(plans.find((p) => p.definition === 'sno/SPR_NO_210')?.drawnCell);
  }
  assert.equal(cells[maxFrame], maxFrame, 'walks to maxFrame (hold=1 never detects the end)');
  assert.equal(cells[maxFrame + 1], 0, 'overrun clamps to 0 in the next draw (SP_drawSprite)');
  assert.equal(cells[maxFrame + 2], 1, `...and keeps looping (${cells.slice(maxFrame).join(',')})`);
  assert.ok([...states.values()].every((st) => st.hold === 1),
    'hold never flips to 0xFF: the loader loops, it does not freeze');
});

test('rop3 room paint: anchors follow the live _lcdG at 240x400 and 320x480 (never a baked device value)', () => {
  assert.deepEqual(rop3RoomDp(240, 400), { x: 0, y: 45, w: 240, h: 280 });
  assert.deepEqual(rop3RoomDp(320, 480), { x: 0, y: 85, w: 320, h: 280 });
  const v240 = rop3RoomViewRect(280, 280, 240, 400);
  const v320 = rop3RoomViewRect(280, 280, 320, 480);
  const o240 = { ox: v240.showX - v240.camX, oy: v240.showY - v240.camY };
  const o320 = { ox: v320.showX - v320.camX, oy: v320.showY - v320.camY };
  assert.deepEqual(o240, { ox: -20, oy: 45 }, '240-wide: map 280 > dp 240 -> showX 0, camX 20; showY 45');
  assert.deepEqual(o320, { ox: 20, oy: 85 }, '320-wide: dp 320 >= map 280 -> centred showX 20; DPY 85');

  const pack = loadPack3();
  const p240 = plansFor(pack, 0, { ox: o240.ox, oy: o240.oy }).plans
    .find((p) => p.definition === 'sno/SPR_NO_01').parts[0];
  const p320 = plansFor(pack, 0, { ox: o320.ox, oy: o320.oy }).plans
    .find((p) => p.definition === 'sno/SPR_NO_01').parts[0];
  assert.equal(p320.x - p240.x, 40, 'sprite anchors shift by the live lcd dx (20 - (-20))');
  assert.equal(p320.y - p240.y, 40, 'sprite anchors shift by the live lcd dy (85 - 45)');
});

test('rop3 room paint: a blank canvas stays 0 (empty plan paints nothing)', () => {
  const blank = makeSoftwareCanvas(LCD_W, LCD_H);
  const before = Uint8ClampedArray.from(blank.px);
  paintRoomNative(blank.ctx, [], () => { throw new Error('no child should be resolved'); });
  assert.equal(changedBox(before, blank.px, LCD_W, LCD_H), null, 'empty plan paints zero pixels');
  let nonzero = 0;
  for (let i = 0; i < blank.px.length; i += 1) if (blank.px[i] !== 0) nonzero += 1;
  assert.equal(nonzero, 0, 'blank canvas is all zero');
});

test('rop3 room paint: the real boot renderRoom paints room 0 and publishes non-zero DRAWN counts', async () => {
  const pack = loadPack3();
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const blankHash = sha256(canvas.px);
  // The boot clear() uses '#000'; the shared oracle only parses #rrggbb/rgb().
  // Shim the colour once (test-local; the real canvas accepts both).
  const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
  canvas.ctx.fillRect = (x, y, w, h) => {
    if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
    return fillRect(x, y, w, h);
  };
  const base = path.join(ROOT, 'public', 'assets3');
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) {
      const decoded = decodeStaged(src);
      return { ...decoded, __id: src };
    },
  };
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {},
  });
  const first = await boot.paintFirstRoom();
  assert.equal(first.roomId, 0);
  assert.equal(first.sprites, 4, 'raw placement count unchanged');
  assert.ok(first.spritesDrawn > 0, `DRAWN sprite count published (${first.spritesDrawn})`);
  assert.ok(first.partsDrawn > 0, `DRAWN part count published (${first.partsDrawn})`);
  assert.notEqual(sha256(canvas.px), blankHash, 'boot paint changed the canvas');
  // A second paint is deterministic for a static (non-animated) repaint.
  const hash1 = sha256(canvas.px);
  await boot.renderRoom();
  assert.equal(sha256(canvas.px), hash1, 'static repaint is deterministic');
  // Animated repaint advances the parity counter without throwing.
  const animated = await boot.renderRoom({ animate: true });
  assert.equal(animated.frameCount, 1, 'animate advanced one MainFrame tick');
  assert.ok(animated.spritesDrawn > 0, 'animated repaint still draws sprites');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-routes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-routes", async () => {
/** RoP3 route-corpus replay + freshness lock (no browser).
 *
 * Three loud gates, all FAIL (never skip) when the chain is broken:
 *  1. the TRACKED generator chain + frozen routes exist;
 *  2. the vm-hash stamp: sha256 over src/platform/event-vm/vm-core.js + every .js under
 *     src/game/rop3 recorded in vm-stamp.json must equal the CURRENT sources —
 *     a VM-semantics edit without `npm run rop3:regen` fails here;
 *  3. every frozen ending-N.json COLD-REPLAYS exit-0 against the live RoP3 VM
 *     through the legal facade only, with NO exclusion list.
 *
 * Plus the NEGATIVE case (the second RoP2 lesson): a `{door:N}` route step
 * whose N is not a live hotspot of the current scene is REFUSED — reaching an
 * ending through a fabricated door must be impossible. Chunk 3 (the RoP3
 * chapter-timer expiry dispatch) is never a hotspot, so timer endings use the
 * honest `{waitTimer}` clock verb instead.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop3-routes');
const read = (p) => fs.readFileSync(p, 'utf8');
const routeFile = (id) => path.join(FIX, `ending-${id}.json`);
const frozenIds = () => [...Array(30).keys()].filter((id) => fs.existsSync(routeFile(id)));

test('tracked route chain exists (fixtures FAIL, never skip, when missing)', () => {
  for (const f of ['derive.mjs', 'lib.mjs', 'freeze.mjs', '_replay.mjs', 'extract-invariants.mjs',
    'regen.mjs', 'chain-paths.mjs', 'endings-meta.json', 'invariants.json',
    'vm-stamp.json', 'derived.json', 'README.md']) {
    assert.ok(fs.existsSync(path.join(FIX, f)), `tests/fixtures/rop3-routes/${f} missing — restore from git`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'tests', 'fixtures', 'lib', 'vm-hash.mjs')),
    'tests/fixtures/lib/vm-hash.mjs missing — restore from git');
  assert.ok(frozenIds().length > 0, 'at least one frozen ending-N.json must exist');
});

test('vm-hash stamp matches the CURRENT VM sources (stale = FAIL)', () => {
  const stamp = JSON.parse(read(path.join(FIX, 'vm-stamp.json')));
  const current = vmHash('rop3');
  assert.deepEqual(stamp.files, vmSourceFiles('rop3'),
    'the VM source file set changed (file added/removed) — regenerate the chain: npm run rop3:regen');
  assert.equal(stamp.hash, current,
    'VM sources changed without regeneration — run npm run rop3:regen and review its diff');
});

test('the frozen routes equal the derivation statuses (no orphan / no silent drop)', () => {
  const derived = JSON.parse(read(path.join(FIX, 'derived.json'))).endings;
  const frozen = frozenIds();
  for (const id of frozen) {
    assert.equal(derived[id]?.status, 'REACHED', `ending ${id} frozen but derived.json says ${derived[id]?.status}`);
  }
  for (const [id, r] of Object.entries(derived)) {
    if (r.status === 'REACHED') assert.ok(frozen.includes(Number(id)), `ending ${id} derived REACHED but not frozen`);
  }
  // UNREACHED is a FINDING, not a silent gap: it must carry its transitive needs.
  for (const [id, r] of Object.entries(derived)) {
    if (r.status === 'UNREACHED') assert.ok(Array.isArray(r.needs), `unreached ending ${id} must record the gate needs that block it`);
  }
});

test('every frozen route replays exit-0 against the live VM (no exclusion list)', () => {
  const world = loadWorld();
  const ids = frozenIds();
  assert.ok(ids.length > 0);
  for (const id of ids) {
    const summary = replayEnding(id, { world, quiet: true });
    assert.equal(summary.status, 'VERIFIED-MODEL', `ending ${id} did not verify`);
    assert.equal(summary.ending, id);
    const route = JSON.parse(read(routeFile(id)));
    assert.ok(route.terminal.profileEndings.length === 4, `ending ${id}: 4-byte profile bank`);
    assert.equal((route.terminal.profileEndings[id >> 3] >>> (id & 7)) & 1, 1, `ending ${id}: bank bit set in terminal`);
  }
});

test('NEGATIVE: a non-hotspot {door:N} target is REFUSED (no fabricated door)', () => {
  const world = loadWorld();
  const session = newSession(world);
  session.loadMap(0);
  drain(session);
  const hot = liveHotspotIds(session, world);
  assert.ok(hot.size > 0, 'the opening scene must expose real hotspots for the rule to be meaningful');
  const bogus = 9999;
  assert.ok(!hot.has(bogus));
  assert.throws(() => applyRouteAction(session, { door: bogus }, world, 0, []),
    /not a live hotspot/, 'a fabricated door target must be refused');
});

test('NEGATIVE: chunk 3 (timer-expiry dispatch) is not a hotspot and is refused as a door', () => {
  const world = loadWorld();
  const session = newSession(world);
  session.loadMap(0);
  drain(session);
  assert.ok(!liveHotspotIds(session, world).has(3), 'chunk 3 must never be a scene hotspot');
  assert.throws(() => applyRouteAction(session, { door: 3 }, world, 0, []), /not a live hotspot/);
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    for (const step of route.steps) {
      assert.notEqual(step.action.door, 3, `ending ${id} step ${step.n}: {door:3} is the timer-expiry facade`);
    }
  }
});

test('PER-ENTER GATE: every loader enter is a documented genuinely-unreachable hop', () => {
  // The RoP2 per-enter loader-hop guard ported to pack 3 (see
  // enterHopVerdicts in fixtures/rop3-routes/derive.mjs): EVERY enter in a
  // route — not just a terminal one — must satisfy walk-first (R1), no-chain
  // (R2) and no-satisfied-door/sprite/edge (R3) against the PRE-hop banks.
  // The step-0 pre-hop bank is the live opening bank rebuilt here (never the
  // recorded field — this test re-derives it through the replay path).
  const world = loadWorld();
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    assert.ok(route.openingBank, `ending ${id}: no recorded openingBank`);
    const { bank: liveOpening } = openingBankOf(route, world);
    assert.deepEqual(liveOpening, route.openingBank, `ending ${id}: recorded openingBank drifts`);
    const verdicts = enterHopVerdicts(route.steps, liveOpening);
    assert.ok(verdicts.length > 0 || !route.steps.some((s) => s.action.enter !== undefined),
      `ending ${id}: route has enters but no verdicts`);
    for (const v of verdicts) {
      assert.equal(v.verdict, 'LEGITIMATE', `ending ${id} step ${v.step}: enter ${v.from}->${v.to} is a teleport — ${v.reason}`);
    }
  }
});

test('TERMINAL GATE: no frozen route reaches its ending by an unjustified loader enter', () => {
  // The RoP2 shape, adapted to RoP3 opcodes (see terminalGateOk in
  // fixtures/rop3-routes/derive.mjs): a terminal step that is a loader
  // `enter` is a teleport, and it stands only when a static cond ref into
  // the terminal func is fully satisfied by the final step's two banks
  // (pre-step bank, or the opening bank for a 1-step route, and the final
  // bank). Walk terminals (door/edge/waitTimer) are not audited here.
  const world = loadWorld();
  const opening = newSession(world);
  opening.loadMap(0);
  drain(opening);
  const openingBank = bankView(opening);
  for (const id of frozenIds()) {
    const route = JSON.parse(read(routeFile(id)));
    const last = route.steps[route.steps.length - 1];
    if (last.action.enter === undefined) continue;
    const prev = route.steps.length > 1 ? route.steps[route.steps.length - 2].bank : openingBank;
    assert.ok(terminalGateOk(route.site.scene, route.site.funcChunk, [prev, last.bank]),
      `ending ${id}: terminal step is {enter:${last.action.enter}} but no static cond ref into scene ${route.site.scene} F${route.site.funcChunk} is satisfied by the final banks — a bare teleport`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-save-seam-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-save-seam-faithful", async () => {
/** Pack-3 save seam faithfulness: native record vs port save lanes.
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *
 * Pinned:
 *  - QuikSave branch sites: exactly 2 (drawGameOver tail @0x4452c + op95 leaf tail @0x450b8)
 *  - Save modal text split: run (0x10/0x11) vs collection (0x12/0x13) vs blocked (0x14), widths 80 and 240
 *  - Five records: "kg_h" 202 B @0x9fed0, "dg_u" 1099 B @0x9fed8, "it_e" 32 B @0x9fee0,
 *                  "c_h" 13 B @0x9fee8, "o_g" 11 B @0x9fef0
 *  - 18 fields of "kg_h" @0x4e714 (contiguous, gap-free, no header/version/checksum, DES in-place)
 *  - 30 fields of "dg_u" @0x4e39c (contiguous, gap-free, no header/version/checksum, DES in-place)
 *  - 16 slots of "it_e" @0x4e34c (32 B, native u8 catalog convention, no trailing coll byte)
 *  - ARM jump tables with PC+8: KeyProc @0x50ed8 (0x50f44), SysMenu_select @0x5674c (0x56764),
 *    onFunctions @0x4ac58 (0x4ac88), saveType @0x4f144 (0x4f154), loadDataType @0x4e920 (0x4e940),
 *    LoadFrame_Process @0x6d8cc (0x6d8fc)
 *  - loadDataType @0x4e920: mode 1 full restore vs mode 2 restart carry-over (kg_h in full + coll items 166..169)
 *  - Port mapping: disagreements first and loudly (D1-D9 defects pinned GREEN)
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-save-seam-faithful', 'native-words.json'), 'utf8'));

const u32text = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const hex = (v) => `0x${(v >>> 0).toString(16)}`;

/* ---------------- 1. QuikSave branch sites: exactly 2 -------------------- */

test('native QuikSave has exactly 2 branch sites: drawGameOver tail + op95 leaf tail', () => {
  // EventMgr_drawGameOver tail @0x4452c
  assert.equal(u32text(0x44528), 0xe3a00001, 'mov r0,#1 @0x44528 (collection save)');
  assert.equal(branchTarget(0x4452c), 0x530cc, 'bl #0x530cc QuickSave_OnMsgOpen @0x4452c');

  // op95 leaf tail @0x450b8 (unconditional tail branch b, not bl)
  assert.equal(u32text(0x450b0), 0xe3a00001, 'mov r0,#1 @0x450b0 (collection save)');
  assert.equal(branchTarget(0x450b8), 0x530cc, 'b #0x530cc QuickSave_OnMsgOpen @0x450b8');

  // Verify there are no other branch sites targeting QuickSave_OnMsgOpen image-wide
  const allBranches = [];
  for (let va = 0; va < P3BIN.length - 4; va += 4) {
    const w = u32text(va);
    const op = w >>> 24;
    if (op === 0xea || op === 0xeb) {
      if (branchTarget(va) === 0x530cc) allBranches.push(va);
    }
  }
  assert.deepEqual(allBranches, [0x4452c, 0x450b8], 'exactly two branches to QuickSave_OnMsgOpen in entire binary');
});

/* ---------------- 2. Save modal text split: run vs collection vs blocked - */

test('save modal split: run (0x10/0x11) vs collection (0x12/0x13) vs blocked (0x14)', () => {
  // QuickSave_OnMsgOpen @0x530cc
  assert.equal(u32text(0x5310c), 0xe3a01010, 'mov r1,#0x10 @0x5310c (run saving: 16 저장중)');
  assert.equal(u32text(0x53110), 0xe3a02050, 'mov r2,#0x50 @0x53110 (busy width 80)');
  assert.equal(u32text(0x531a0), 0xe3a01012, 'mov r1,#0x12 @0x531a0 (collection saving: 18 콜렉션 저장중)');
  assert.equal(u32text(0x531a4), 0xe3a02050, 'mov r2,#0x50 @0x531a4 (busy width 80)');
  assert.equal(u32text(0x531b0), 0xe3a01014, 'mov r1,#0x14 @0x531b0 (blocked: 20 특수 상황)');
  assert.equal(u32text(0x531b4), 0xe3a02050, 'mov r2,#0x50 @0x531b4 (blocked width 80)');

  // SysMenu_ProcessSave @0x531e8
  assert.equal(u32text(0x5325c), 0xe3a01011, 'mov r1,#0x11 @0x5325c (run saved: 17 저장완료)');
  assert.equal(u32text(0x53290), 0xe3a01013, 'mov r1,#0x13 @0x53290 (collection saved: 19 콜렉션 저장완료)');

  // Done width is screen width [lcd+0x4c] = 240
  assert.equal(u32text(0x53264), 0xe1d324fc, 'ldrh r2,[r3,#0x4c] @0x53264 (done width 240)');
  assert.equal(u32text(0x53298), 0xe1d324fc, 'ldrh r2,[r3,#0x4c] @0x53298 (done width 240)');
});

/* ---------------- 3. Five native persistent records ---------------------- */

test('five native records: kg_h (202B), dg_u (1099B), it_e (32B), c_h (13B), o_g (11B)', () => {
  const ascii = (off, len) => [...P3BIN.subarray(off, off + len)].map((v) => String.fromCharCode(v)).join('');
  assert.equal(ascii(0x9fed0, 4), 'kg_h', 'record "kg_h" @0x9fed0');
  assert.equal(ascii(0x9fed8, 4), 'dg_u', 'record "dg_u" @0x9fed8');
  assert.equal(ascii(0x9fee0, 4), 'it_e', 'record "it_e" @0x9fee0');
  assert.equal(ascii(0x9fee8, 3), 'c_h', 'record "c_h" @0x9fee8');
  assert.equal(ascii(0x9fef0, 3), 'o_g', 'record "o_g" @0x9fef0');

  // Sizes in code
  assert.equal(u32text(0x4e724), 0xe3a020ca, 'mov r2,#0xca @0x4e724 (202 bytes for "kg_h")');
  assert.equal(u32text(0x4e3a8), 0xe3a03d11, 'mov r3,#0x440 @0x4e3a8; add r6,r3,#0xb -> 1099 bytes for "dg_u"');
  assert.equal(u32text(0x4e368), 0xe3a01020, 'mov r1,#0x20 @0x4e368 (32 bytes for "it_e")');
  assert.equal(u32text(0x4e26c), 0xe3a0100b, 'mov r1,#0x0b @0x4e26c (11 bytes for "o_g")');
  assert.equal(u32text(0x4e310), 0xe3a0100d, 'mov r1,#0x0d @0x4e310 (13 bytes for "c_h")');

  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(RECORD_NAMES.kg, 'kg_h');
  assert.equal(RECORD_NAMES.dg, 'dg_u');
  assert.equal(RECORD_NAMES.it, 'it_e');

  // Probe: GameData_isLoadGDExist @0x4d53c probes kg_h, dg_u, it_e
  assert.equal(branchTarget(0x4d550), 0x2ec58, 'bl MX_sdGetSize @0x4d550 (kg_h)');
  assert.equal(branchTarget(0x4d560), 0x2ec58, 'bl MX_sdGetSize @0x4d560 (dg_u)');
  assert.equal(branchTarget(0x4d580), 0x2ec58, 'bl MX_sdGetSize @0x4d580 (it_e)');
});

/* ---------------- 4. Native SaveKGameData @0x4e714 layout ---------------- */

test('GameData_saveKGameData @0x4e714 serialises 18 fields into 202 bytes, gap-free', () => {
  // Stack allocation and memset
  assert.equal(u32text(0x4e718), 0xe24dd0d0, 'sub sp,sp,#0xd0 @0x4e718');
  assert.equal(u32text(0x4e71c), 0xe28d5004, 'add r5,sp,#4 @0x4e71c (r5 is record base)');
  assert.equal(branchTarget(0x4e72c), 0x21010, 'bl memset @0x4e72c (memset r5, 0, 0xca)');

  // Contiguous byte coverage
  let expectedOffset = 0;
  for (const field of PROFILE_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 202, 'total width must equal 202 bytes');
  assert.equal(PROFILE_SAVE_FIELDS.length, 18, 'exactly 18 fields in "kg_h" record');

  // Key native write instructions
  assert.equal(branchTarget(0x4e730), 0x4d484, 'clearCnt via GameData_getClearCnt @0x4e730');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'compPercent via CollMain_checkCompPercent @0x4e774');
  assert.equal(branchTarget(0x4e868), 0x4f7c4, 'playTimeMs clamped via GameFrame_PlaytimeForRank @0x4e868');
  assert.equal(branchTarget(0x4e8ac), 0x28180, 'bl MX_desEncrypt @0x4e8ac (in-place DES encryption)');
  assert.equal(branchTarget(0x4e8c0), 0x2f394, 'bl MX_sdSaveData @0x4e8c0 (writes "kg_h")');
});

/* ---------------- 5. Native SaveDGameData @0x4e39c layout ---------------- */

test('GameData_saveDGameData @0x4e39c serialises 30 fields into 1099 bytes, gap-free', () => {
  // Stack allocation and memset
  assert.equal(u32text(0x4e3a0), 0xe24dde45, 'sub sp,sp,#0x450 @0x4e3a0');
  assert.equal(u32text(0x4e3a4), 0xe24dd00c, 'sub sp,sp,#0x0c @0x4e3a4 (sp = record base)');
  assert.equal(branchTarget(0x4e3c4), 0x21010, 'bl memset @0x4e3c4 (memset r5, 0, 0x44b)');

  // Contiguous byte coverage
  let expectedOffset = 0;
  for (const field of RUN_SAVE_FIELDS) {
    assert.equal(field.offset, expectedOffset, `field ${field.name} at expected offset 0x${expectedOffset.toString(16)}`);
    expectedOffset += field.width;
  }
  assert.equal(expectedOffset, 1099, 'total width must equal 1099 bytes');
  assert.equal(RUN_SAVE_FIELDS.length, 30, 'exactly 30 fields in "dg_u" record');

  // Key native write instructions
  assert.equal(branchTarget(0x4e410), 0x50040, 'timerLimitMs via GameFrame_getTimerLimit @0x4e410');
  assert.equal(branchTarget(0x4e420), 0x4fdb0, 'rTimerLimitMs via GameFrame_getRTimerLimit @0x4e420');
  assert.equal(branchTarget(0x4e4bc), 0x8f5f8, 'tickTime s16 via UM_Int16ToByte @0x4e4bc (mov r2,#0x1b @0x4e49c)');
  assert.equal(branchTarget(0x4e684), 0x28180, 'bl MX_desEncrypt @0x4e684 (in-place DES encryption)');
  assert.equal(branchTarget(0x4e698), 0x2f394, 'bl MX_sdSaveData @0x4e698 (writes "dg_u")');
});

/* ---------------- 6. Native SaveItemData @0x4e34c layout ----------------- */

test('GameData_saveItemData @0x4e34c serialises 16 s16 slots into 32 bytes (no trailing byte)', () => {
  assert.equal(u32text(0x4e350), 0xe24dd024, 'sub sp,sp,#0x24 @0x4e350');
  assert.equal(branchTarget(0x4e35c), 0x6a160, 'bl Item_getSaveData @0x4e35c');
  assert.equal(u32text(0x4e368), 0xe3a01020, 'mov r1,#0x20 @0x4e368 (32 bytes)');
  assert.equal(branchTarget(0x4e36c), 0x28180, 'bl MX_desEncrypt @0x4e36c (in-place DES encryption)');
  assert.equal(branchTarget(0x4e388), 0x2f394, 'bl MX_sdSaveData @0x4e388 (writes "it_e")');

  assert.equal(ITEM_SAVE_FIELDS.length, 1);
  assert.equal(ITEM_SAVE_FIELDS[0].width, 32);
  assert.equal(ITEM_SAVE_FIELDS[0].slots, 16);
});

/* ---------------- 7. ARM jump tables PC+8 confirmations ------------------- */

test('ARM jump tables: KeyProc, SysMenu_select, onFunctions, saveType, loadDataType, LoadFrame have PC+8 bases', () => {
  // GameFrame_KeyProc @0x50ed8: addls pc, pc, r3, lsl #2 @0x50f3c -> base = 0x50f44
  assert.equal(u32text(0x50f3c), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x50f3c');
  assert.equal(branchTarget(0x50f40), 0x51098, 'default arm @0x50f40 -> 0x51098');
  assert.equal(branchTarget(0x50f44 + 0x40 * 4), 0x51098, 'key 0 (index 0x40) hits default arm @0x51098');

  // SysMenu_select @0x5674c: addls pc, pc, r0, lsl #2 @0x5675c -> base = 0x56764
  assert.equal(u32text(0x5675c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x5675c');
  assert.equal(branchTarget(0x56760), 0x567a4, 'default arm @0x56760 -> 0x567a4');
  assert.equal(branchTarget(0x56768), 0x56774, 'row 1 (Save) @0x56768 -> 0x56774 (opens popup 0x10 or 0x14)');

  // EventMgr_onFunctions @0x4ac58: addls pc, pc, r0, lsl #2 @0x4ac80 -> base = 0x4ac88
  assert.equal(u32text(0x4ac80), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4ac80');
  assert.equal(branchTarget(0x4ac84), 0x4ae44, 'default arm @0x4ac84 -> 0x4ae44');
  assert.equal(branchTarget(0x4ac88 + 95 * 4), 0x4aebc, 'op95 arm @0x4ae04 -> 0x4aebc (tail calls QuickSave_OnMsgOpen)');

  // GameData_saveType @0x4f144: addls pc, pc, r0, lsl #2 @0x4f14c -> base = 0x4f154
  assert.equal(u32text(0x4f14c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4f14c');
  assert.equal(branchTarget(0x4f150), 0x4f1a0, 'default arm @0x4f150 -> 0x4f1a0');
  assert.equal(branchTarget(0x4f154), 0x4f180, 'case 0 @0x4f154 -> 0x4f180 (incSaveCnt, saveKGameData, saveDGameData, saveItemData)');

  // GameData_loadDataType @0x4e920: addls pc, pc, r4, lsl #2 @0x4e938 -> base = 0x4e940
  assert.equal(u32text(0x4e938), 0x908ff104, 'addls pc,pc,r4,lsl#2 @0x4e938');
  assert.equal(branchTarget(0x4e93c), 0x4e9b4, 'default arm @0x4e93c -> 0x4e9b4');
  assert.equal(branchTarget(0x4e944), 0x4e96c, 'case 1 (Continue) @0x4e944 -> 0x4e96c (full restore)');
  assert.equal(branchTarget(0x4e948), 0x4e950, 'case 2 (Restart) @0x4e948 -> 0x4e950 (restart carryover)');

  // LoadFrame_Process @0x6d8cc: addls pc, pc, r3, lsl #2 @0x6d8f4 -> base = 0x6d8fc
  assert.equal(u32text(0x6d8f4), 0x908ff103, 'addls pc,pc,r3,lsl#2 @0x6d8f4');
  assert.equal(branchTarget(0x6d8f8), 0x6d934, 'default arm @0x6d8f8 -> 0x6d934');
  assert.equal(branchTarget(0x6d904), 0x6d964, 'case 3 (Load Map) @0x6d904 -> 0x6d964 (calls GameFrame_loadRes @0x50df4)');
});

/* ---------------- 8. LoadGame: full restore vs restart carry-over --------- */

test('GameData_loadDataType @0x4e920: continue full restore vs restart carry-over', () => {
  // Mode 1 (Continue @0x4e96c): restores kg_h, dg_u, it_e wholesale
  assert.equal(branchTarget(0x4e96c), 0x4dcb8, 'loadKGameData @0x4e96c');
  assert.equal(branchTarget(0x4e974), 0x4dea0, 'loadDGameData(1) @0x4e974');
  assert.equal(branchTarget(0x4e97c), 0x4dc50, 'loadItemData @0x4e97c');

  // Mode 2 (Restart @0x4e950): restores kg_h in FULL, wipes run state, filters items 166..169
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'loadKGameData @0x4e950 (restores all 202B of kg_h)');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'initDGameData @0x4e954 (reinitializes run state)');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'loadItemData @0x4e958');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'initItemData @0x4e95c (filters bag via Item_removeAllExceptCollItem @0x69680)');

  // All 18 profile fields are in RESTART_CARRYOVER_FIELDS
  assert.equal(RESTART_CARRYOVER_FIELDS.length, 18);
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('endSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('missionSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('profileSwitchBytes'));

  // Collection item range
  assert.equal(COLL_ITEM_MIN, 0xa6);
  assert.equal(COLL_ITEM_MAX, 0xa9);
  assert.equal(isCollItemRop3(0xa6), true);
  assert.equal(isCollItemRop3(0xa7), true);
  assert.equal(isCollItemRop3(0xa8), true);
  assert.equal(isCollItemRop3(0xa9), true);
  assert.equal(isCollItemRop3(0xa5), false);
  assert.equal(isCollItemRop3(0xaa), false);
});

/* ---------------- 9. Value classifications ------------------------------- */

test('value classifications: IMMEDIATE, CONSTANT-RAM, DEVICE-DERIVED', () => {
  // IMMEDIATE: baked constants in code
  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(WORDS.modalWords.runBusyMsg, 16);
  assert.equal(WORDS.modalWords.runSavedMsg, 17);
  assert.equal(WORDS.modalWords.collectionBusyMsg, 18);
  assert.equal(WORDS.modalWords.collectionSavedMsg, 19);
  assert.equal(WORDS.modalWords.blockedMsg, 20);
  assert.equal(WORDS.modalWords.busyWidth, 80);
  assert.equal(WORDS.modalWords.doneWidth, 240);

  // CONSTANT-RAM: string literals in .rodata
  assert.equal(RECORD_NAMES.kg, 'kg_h');
  assert.equal(RECORD_NAMES.dg, 'dg_u');
  assert.equal(RECORD_NAMES.it, 'it_e');

  // DEVICE-DERIVED: screen coordinates / dimensions are NOT persisted in records
  for (const field of [...PROFILE_SAVE_FIELDS, ...RUN_SAVE_FIELDS]) {
    assert.ok(!field.name.toLowerCase().includes('coord'), `field ${field.name} is not a screen coordinate`);
    assert.ok(!field.name.toLowerCase().includes('screen'), `field ${field.name} is not screen dimensions`);
    assert.ok(!field.name.toLowerCase().includes('pixel'), `field ${field.name} is not pixel values`);
  }
});

/* ---------------- 10. Port mapping: sourced lanes agree with live VM ------ */

function freshRoP3() {
  return new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
}

test('port mapping: sourced lanes agree between VM and projected save', () => {
  const session = freshRoP3();
  session.mapId = 15;
  session.game.heroChar = 2;
  session.game.clearCount = 1;
  session.game.goalIdx = 3;
  session.game.tickTimeS = 120;
  session.game.tickEvtNum = 7;
  session.game.isMiniMapOn = 1;
  session.game.miniMapIdx = 4;
  session.game.timer2.limitMs = 180000;
  session.game.rTimer.limitMs = 60000;
  session.profile.endings = [0x01, 0x02, 0x04, 0x08];
  session.game.swMissionBytes = [0x11, 0x22, 0x33];

  const profRec = projectProfileSave(session.game, session.profile);
  assert.equal(profRec.clearCnt, 1);
  assert.deepEqual(profRec.endSwitchBytes, [0x01, 0x02, 0x04, 0x08]);
  assert.deepEqual(profRec.missionSwitchBytes, [0x11, 0x22, 0x33]);
});

/* ---------------- 11..19. FIXED D1..D9 (proven, was DEFECT-green) ------- */

test('FIXED D1: analogKey0 rides the checkpoint at dg_u+0x013 (move back means re-zero the lane source)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(4) (app.js DIFF pending integration).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.analogKey0,
    { name: 'analogKey0', record: 'dg_u', offset: 0x13, width: 4, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'analogKey0', 0, 7);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.deepEqual(checkpoint.analogKey0, [7, 0, 0, 0]);
  assert.ok(!('analogKey0' in checkpoint.unsourced), 'sourced, never a silent 0');
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.deepEqual([...dg.subarray(0x13, 0x17)], [7, 0, 0, 0]);
  // Move back means: delete the game.analogKey0 cell again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to zeroBank(4).
});

test('FIXED D2: doorBytes and doorExistBytes ride the checkpoint at 0x1AF/0x1F4 (move back means re-zero the banks)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(69) for both (app.js DIFF pending).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorBytes,
    { name: 'doorBytes', record: 'dg_u', offset: 0x1af, width: 0x45, kind: 'bytes' });
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.doorExistBytes,
    { name: 'doorExistBytes', record: 'dg_u', offset: 0x1f4, width: 0x45, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'doorBytes', 7, 1);
  setRoP3SaveBankByte(session.game, 'doorExistBytes', 7, 1);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.doorBytes[7], 1);
  assert.equal(checkpoint.doorExistBytes[7], 1);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x1af + 7], 1);
  assert.equal(dg[0x1f4 + 7], 1);
  // Move back means: delete the game.doorBytes/doorExistBytes banks again AND
  // revert the app.js projection DIFF (save-lanes-build.md step 7) to zeros.
});

test('FIXED D3: timeline banks + cursors ride the checkpoint at 0x3C3/0x447/0x01E/0x01F (move back means re-zero them)', () => {
  // Was: projectRoP3RunRecord wrote 132x0xFF, zeroBank(4), and hardcoded 0/0
  // cursors (app.js DIFF pending). Untouched cells stay 0xFF empties.
  assert.equal(ROP3_SAVED_LANE_BY_NAME.timelineBytes.offset, 0x3c3);
  assert.equal(ROP3_SAVED_LANE_BY_NAME.timelineCharBytes.offset, 0x447);
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'timelineBytes', 0, 5);
  setRoP3SaveBankByte(session.game, 'timelineBytes', 40, 9);
  setRoP3SaveBankByte(session.game, 'timelineCharBytes', 2, 2);
  session.game.timeCharCurIdx = 2;
  session.game.timeTimeCurIdx = 9;
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.timelineBytes[0], 5);
  assert.equal(checkpoint.timelineBytes[40], 9);
  assert.equal(checkpoint.timelineBytes[1], 0xff);
  assert.equal(checkpoint.timeCharCurIdx, 2);
  assert.equal(checkpoint.timeTimeCurIdx, 9);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x3c3], 5);
  assert.equal(dg[0x3c3 + 40], 9);
  assert.equal(dg[0x447 + 2], 2);
  assert.equal(dg[0x01e], 2);
  assert.equal(dg[0x01f], 9);
  // Move back means: delete the timeline banks/cursors again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to 0xFF/zeros.
});

test('FIXED D4: object switch banks ride the checkpoint (670 B, move back means re-zero them)', () => {
  // Was: projectRoP3RunRecord wrote zeros for all five (app.js DIFF pending).
  for (const [name, offset, width] of [
    ['norObjBytes', 0x09b, 0x114], ['topObjBytes', 0x239, 0x45],
    ['topObjMotBytes', 0x27e, 0x8a], ['parObjBytes', 0x308, 0x23], ['zoneObjBytes', 0x32b, 0x98],
  ]) {
    assert.equal(ROP3_SAVED_LANE_BY_NAME[name].offset, offset, `${name} offset`);
    assert.equal(ROP3_SAVED_LANE_BY_NAME[name].width, width, `${name} width`);
  }
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'norObjBytes', 100, 7);
  setRoP3SaveBankByte(session.game, 'topObjBytes', 3, 2);
  setRoP3SaveBankByte(session.game, 'topObjMotBytes', 10, 6);
  setRoP3SaveBankByte(session.game, 'parObjBytes', 0, 1);
  setRoP3SaveBankByte(session.game, 'zoneObjBytes', 151, 8);
  const checkpoint = exportRoP3Checkpoint(session);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x09b + 100], 7);
  assert.equal(dg[0x239 + 3], 2);
  assert.equal(dg[0x27e + 10], 6);
  assert.equal(dg[0x308], 1);
  assert.equal(dg[0x32b + 151], 8);
  // Move back means: delete the five obj/zone banks again AND revert the
  // app.js projection DIFF (save-lanes-build.md step 7) to zeros.
});

test('FIXED D5: eachMapSituBytes rides the checkpoint at 0x094 (move back means re-zero the bank)', () => {
  // Was: projectRoP3RunRecord wrote zeroBank(7) (app.js DIFF pending).
  assert.deepEqual(ROP3_SAVED_LANE_BY_NAME.eachMapSituBytes,
    { name: 'eachMapSituBytes', record: 'dg_u', offset: 0x94, width: 7, kind: 'bytes' });
  const session = freshRoP3();
  setRoP3SaveBankByte(session.game, 'eachMapSituBytes', 2, 4);
  const checkpoint = exportRoP3Checkpoint(session);
  assert.equal(checkpoint.eachMapSituBytes[2], 4);
  const { dg } = encodeRoP3CheckpointLanes(checkpoint);
  assert.equal(dg[0x94 + 2], 4);
  // Move back means: delete the game.eachMapSituBytes bank again AND revert
  // the app.js projection DIFF (save-lanes-build.md step 7) to zeroBank(7).
});

test('FIXED D6: profile meta counters persist through the seam (move back means re-zero the projection)', () => {
  // Was: projectProfileSave wrote 0 for all six (saves.js:116-121).
  const session = freshRoP3();
  Object.assign(session.game, {
    saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44, rankFlag: 1, rankFrameTimeMs: 123456789,
  });
  // D2: compPercent is NOT a carried counter — it is recomputed from the live
  // collection banks at save time (CollMain_checkCompPercent @0x8dd94). Plant
  // banks yielding the same distinctive 44 (100 profile + 60 keyword + 1 end).
  session.game.swProfileBytes = new Array(26).fill(0xff); // 100 profile slots
  session.game.swKeywordBytes = new Array(53).fill(0);
  for (let i = 0; i < 15; i += 1) session.game.swKeywordBytes[i] = 0xff; // 60 keyword slots
  session.profile.endings = [0x08, 0, 0, 0]; // ending bit 3 -> sum 161 -> 44
  const rec = projectProfileSave(session.game, session.profile);
  assert.equal(rec.saveCnt, 9);
  assert.equal(rec.invenCnt, 12);
  assert.equal(rec.timeLCnt, 3);
  assert.equal(rec.compPercent, 44);
  assert.equal(rec.rankFlag, 1);
  assert.equal(rec.rankFrameTimeMs, 123456789);
  const bytes = encodeProfileSave(rec);
  assert.equal(bytes[0x01], 9);
  assert.equal(bytes[0x02], 12);
  assert.equal(bytes[0x03], 3);
  assert.equal(bytes[0x04], 44);
  assert.equal(bytes[0x05], 1);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: true });
  assert.equal(target.game.saveCnt, 9, 'save count survives the reload');
  assert.equal(target.game.rankFrameTimeMs, 123456789);
  // Move back means: projectProfileSave returns to 0 for these six AND
  // applyProfileSave skips landing them again.
});

test('FIXED D7: profile character/minimap banks persist through the seam (move back means re-zero them)', () => {
  // Was: projectProfileSave wrote zeros for all three banks.
  const session = freshRoP3();
  session.game.listUpCharBytes = [1, 2, 3, 4];
  session.game.showCharBytes = [5, 6, 7, 8];
  session.game.miniMapBytes = [1, 1, 1, 1, 1, 1];
  const rec = projectProfileSave(session.game, session.profile);
  assert.deepEqual(rec.listUpCharBytes, [1, 2, 3, 4]);
  assert.deepEqual(rec.showCharBytes, [5, 6, 7, 8]);
  assert.deepEqual(rec.miniMapBytes, [1, 1, 1, 1, 1, 1]);
  const bytes = encodeProfileSave(rec);
  assert.deepEqual([...bytes.subarray(0x15, 0x19)], [1, 2, 3, 4]);
  assert.deepEqual([...bytes.subarray(0xaf, 0xb3)], [5, 6, 7, 8]);
  assert.deepEqual([...bytes.subarray(0xb3, 0xb9)], [1, 1, 1, 1, 1, 1]);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: false });
  assert.deepEqual(target.game.miniMapBytes, [1, 1, 1, 1, 1, 1], 'restart-keep-meta lands them too');
  // Move back means: projectProfileSave returns to zero-banks for these three
  // AND applyProfileSave skips landing them again.
});

test('FIXED D8: playTimeMs and rankTimeMs persist through the seam (move back means re-zero them)', () => {
  // Was: projectProfileSave wrote 0 for both. gameTimeMs (select-wait clock)
  // is still never read — the carried game.playTimeMs cell is the source.
  const session = freshRoP3();
  session.game.playTimeMs = 54321;
  session.game.rankTimeMs = 999999999;
  const rec = projectProfileSave(session.game, session.profile);
  assert.equal(rec.playTimeMs, 54321);
  assert.equal(rec.rankTimeMs, 999999999);
  const bytes = encodeProfileSave(rec);
  const i64At = (off) => {
    let u = 0n;
    for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[off + i]);
    return Number(u);
  };
  assert.equal(i64At(0xb9), 54321);
  assert.equal(i64At(0xc1), 999999999);
  const target = freshRoP3();
  applyProfileSave(target.game, target.profile, decodeProfileSave(bytes), { full: true });
  assert.equal(target.game.playTimeMs, 54321, 'play time survives the reload');
  // Move back means: projectProfileSave returns to 0 for both AND
  // applyProfileSave skips landing them again.
});

test('FIXED D9: vm-rop3.js carries the pack-3 checkpoint pair (move back means delete the methods)', () => {
  // Was: RoP3GameSession inherited RoP1's incompatible exportCheckpoint.
  assert.equal(typeof RoP3GameSession.prototype.exportRoP3Checkpoint, 'function');
  assert.equal(typeof RoP3GameSession.prototype.importRoP3Checkpoint, 'function');
  const mkSession = () => new RoP3GameSession({
    maps: [{
      id: 5, imageId: 0, doors: [],
      functions: { count: 0, chunks: [] },
      conditions: { count: 0, chunks: [] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
  });
  const a = mkSession();
  a.enterMap(5);
  setRoP3SaveBankByte(a.game, 'doorBytes', 7, 1);
  a.game.saveCnt = 4;
  a.game.playTimeMs = 1000;
  a.game.miniMapIdx = 2; // the raw _iMiniMapIdx byte (dg_u+0x19)
  const checkpoint = a.exportRoP3Checkpoint();
  const b = mkSession();
  b.enterMap(5);
  b.importRoP3Checkpoint(JSON.parse(JSON.stringify(checkpoint)));
  assert.equal(b.game.miniMapIdx, 2);
  assert.equal(b.game.doorBytes[7], 1, 'an opened door survives the reload');
  assert.equal(b.game.saveCnt, 4);
  assert.deepEqual(diffRoP3Checkpoint(checkpoint, b.exportRoP3Checkpoint()), []);
  // Move back means: delete RoP3GameSession.prototype.exportRoP3Checkpoint /
  // importRoP3Checkpoint (and checkpoint3.js) so the RoP1 shape returns.
});

/* ---------------- 20. Phone-case blindness ------------------------------- */

test('phone cases would NOT catch D1-D9 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const saveCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-save-continue-inventory'"));
  const saveBody = saveCase.slice(0, saveCase.indexOf('/* ------------------- continue'));

  // Save case asserts only inventory bag round-trip
  assert.equal(saveBody.includes('analogKey0'), false, 'save case never asserts analogKey0 (D1-blind)');
  assert.equal(saveBody.includes('doorBytes'), false, 'save case never asserts doorBytes (D2-blind)');
  assert.equal(saveBody.includes('timelineBytes'), false, 'save case never asserts timelineBytes (D3-blind)');
  assert.equal(saveBody.includes('norObjBytes'), false, 'save case never asserts norObjBytes (D4-blind)');
  assert.equal(saveBody.includes('eachMapSituBytes'), false, 'save case never asserts eachMapSituBytes (D5-blind)');
  assert.equal(saveBody.includes('saveCnt'), false, 'save case never asserts saveCnt (D6-blind)');
  assert.equal(saveBody.includes('listUpCharBytes'), false, 'save case never asserts listUpCharBytes (D7-blind)');
  assert.equal(saveBody.includes('playTimeMs'), false, 'save case never asserts playTimeMs (D8-blind)');
  assert.equal(saveBody.includes('exportCheckpoint'), false, 'save case never calls exportCheckpoint (D9-blind)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-saves.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-saves", async () => {
/** RoP3 save codec + host-adapter tests (WAVE-4D).
 *
 * Pins src/packs/rop3/core/saves.js (byte-exact three-record layout from
 * .analysis/rop3/spec-port/vm-runtime.md steps 35-40, re-verified against
 * guest3.arm32 saveKGameData @0x4e714 / saveDGameData @0x4e39c /
 * saveItemData @0x4e34c / loadDataType @0x4e920), src/packs/rop3/ui/saves.js
 * (the pack-3 storage adapter, RoP2-adapter shape) and the imported ending
 * cascade from src/packs/rop3/resources/catalogs.js (NEVER edited here — imported).
 *
 * The regression this file exists for: RoP2 shipped a defect where the
 * decoded ITEM record was thrown away on load (room + flags restored,
 * inventory silently empty — commit e3c53e8). `loadRun applies EVERY
 * decoded record` fails if ANY field of ANY record is dropped.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const A3 = path.join(here, '..', 'public', 'assets3');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const staged = fs.existsSync(path.join(A3, 'catalogs.json'));
const cat = staged ? c3.loadRoP3Catalogs(readJson(path.join(A3, 'catalogs.json'))) : null;
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));
const BIN = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
const u32 = (va) => BIN.readUInt32LE(va); // the RX PT_LOAD maps VA == file offset
const bt = (va) => (va + 8 + ((u32(va) << 8) >> 6)) >>> 0; // B/BL target: PC + 8 + sext(imm24) * 4

test('C14: inventory/timeline/save count accepted opens, award only on 29->30, and stop at 30', () => {
  const native = fs.readFileSync(path.join(here, '../.analysis/rop3/native/guest3.arm32'));
  for (const [inc, field, mission, addr] of [
    [incInvenCntRoP3, 'invenCnt', 7, 0x4f0b4], [incTimeLCntRoP3, 'timeLCnt', 8, 0x4f06c],
    [incSaveCntRoP3, 'saveCnt', 6, 0x4f0fc],
  ]) {
    assert.equal(native.readUInt32LE(addr + 0x18), 0xe351041d, 'signed cmp shifted byte against 29');
    assert.equal(native.readUInt32LE(addr + 0x1c), 0xc12fff1e, 'bxgt cap');
    assert.equal(native.readUInt32LE(addr + 0x28), 0xe353001e, 'award at exactly 30');
    assert.equal(native.readUInt32LE(addr + 0x34), 0xe3a00000 + mission, 'mission ID');
    const state = { [field]: 0, swMissionBytes: [0, 0, 0], missionPushLog: [] };
    for (let n = 1; n <= 31; n += 1) {
      const out = inc(state);
      assert.equal(state[field], Math.min(n, 30));
      assert.equal(out.incremented, n <= 30);
      assert.equal(out[`unlockedMission${mission}`], n === 30);
      assert.equal((state.swMissionBytes[mission >> 3] >> (mission & 7)) & 1, n < 30 ? 0 : 1);
      assert.deepEqual(state.missionPushLog, n < 30 ? [] : [mission], 'one native mission push');
    }
    assert.throws(() => inc(null), /state object required/);
  }
});

test('C14: every counter byte follows the native signed cap, including high-bit increment and wrap', () => {
  // Executed against GameData_incInvenCnt / incTimeLCnt / incSaveCnt for all 768 inputs.
  for (const [inc, field, mission] of [
    [incInvenCntRoP3, 'invenCnt', 7], [incTimeLCntRoP3, 'timeLCnt', 8], [incSaveCntRoP3, 'saveCnt', 6],
  ]) {
    for (let value = 0; value <= 255; value += 1) {
      const s = { [field]: value, swMissionBytes: [0, 0, 0], missionPushLog: [] };
      const expected = value >= 30 && value < 128 ? value : (value + 1) & 255;
      inc(s);
      assert.equal(s[field], expected, `${field}=${value}`);
      assert.deepEqual(s.missionPushLog, value === 29 ? [mission] : []);
    }
  }
});

test('C14: both visit counters and mission 7/8 survive the existing profile save/load path', () => {
  const g = { invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0] };
  incInvenCntRoP3(g);
  incTimeLCntRoP3(g);
  const bytes = encodeProfileSave(projectProfileSave(g, {}));
  assert.equal(bytes[2], 30, 'kg_h+2 inventory counter');
  assert.equal(bytes[3], 30, 'kg_h+3 timeline counter');
  for (const full of [true, false]) {
    const restored = {};
    applyProfileSave(restored, {}, decodeProfileSave(bytes), { full });
    assert.equal(restored.invenCnt, 30);
    assert.equal(restored.timeLCnt, 30);
    assert.equal(restored.swMissionBytes[0] & 0x80, 0x80);
    assert.equal(restored.swMissionBytes[1] & 1, 1);
    incInvenCntRoP3(restored);
    incTimeLCntRoP3(restored);
    assert.equal(restored.missionPushLog?.length ?? 0, 0, 'restored counters cannot push again');
  }
});

/* --------------------------------------------------------- layout pins -- */

test('record identities and native sizes: kg_h 0xCA / dg_u 0x44B / it_e 0x20', () => {
  assert.deepEqual({ ...RECORD_NAMES }, { kg: 'kg_h', dg: 'dg_u', it: 'it_e' });
  assert.equal(PROFILE_SAVE_BYTES, 0xca);   // memset #0xca @0x4e724, save #0xca @0x4e8b8
  assert.equal(RUN_SAVE_BYTES, 0x44b);      // 0x440+0xb @0x4e3a8
  assert.equal(ITEM_SAVE_BYTES, 0x20);      // mov r1,#0x20 @0x4e368; getSaveData tail r5+0x20 @0x6a19c
  assert.equal(ENDING_BANK_BYTES, 4);
  assert.equal(ENDING_COUNT, 30);           // registry ROP3_PACK.endings.count
  assert.equal(ROP3_PACK.endings.count, 30);
  assert.equal(ROP3_PACK.endings.bankBytes, 4);
  assert.equal(ROP3_PACK.endings.maxId, 29);
});

test('kg_h table: gap-free 202 B, ending bank at 0x0E..0x11, keyword at 0x7A', () => {
  let off = 0;
  for (const f of PROFILE_SAVE_FIELDS) {
    assert.equal(f.offset, off, `kg_h drift at ${f.name}`);
    off += f.width;
  }
  assert.equal(off, PROFILE_SAVE_BYTES);
  const by = Object.fromEntries(PROFILE_SAVE_FIELDS.map((f) => [f.name, f]));
  assert.equal(by.endSwitchBytes.offset, 0x0e);
  assert.equal(by.endSwitchBytes.width, 4);
  assert.equal(by.swEventBytes, undefined); // event bank is NOT in kg_h
  assert.equal(by.keywordSwitchBytes.offset, 0x7a);
  assert.equal(by.keywordSwitchBytes.width, 0x35);
  assert.equal(by.selectSwitchBytes.width, 0x47); // @0x4e80c `mov r2,#0x47; add r0,r5,#0x33`
});

test('dg_u table: gap-free 1099 B, _switchEvent at 0x2E..0x8B, timeline tail', () => {
  let off = 0;
  for (const f of RUN_SAVE_FIELDS) {
    assert.equal(f.offset, off, `dg_u drift at ${f.name}`);
    off += f.width;
  }
  assert.equal(off, RUN_SAVE_BYTES);
  const by = Object.fromEntries(RUN_SAVE_FIELDS.map((f) => [f.name, f]));
  assert.equal(by.swEventBytes.offset, 0x2e);
  assert.equal(by.swEventBytes.width, 0x5e); // @0x4e51c/0x4e544 GOT->0xb2f2c, mov r2,#0x5e
  assert.equal(by.norObjBytes.width, 0x114); // @0x4e560/0x4e57c
  assert.equal(by.timelineBytes.offset, 0x3c3);
  assert.equal(by.timelineBytes.width, 0x84);
  assert.equal(by.timelineCharBytes.offset + by.timelineCharBytes.width, RUN_SAVE_BYTES);
  assert.equal(by.analogKey0.width, 4);
  assert.equal(by.digitKey0, undefined); // RoP3 has NO digit-key range (not-in-format below)
});

test('it_e table: exactly 16 s16 slots, NO RoP2-style collSwitch tail byte', () => {
  assert.equal(ITEM_SAVE_FIELDS.length, 1);
  assert.equal(ITEM_SAVE_FIELDS[0].slots, 16);
  assert.equal(ITEM_SAVE_FIELDS[0].width, 32);
  assert.equal(COLL_ITEM_MIN, 0xa6);
  assert.equal(COLL_ITEM_MAX, 0xa9);
  const notPersisted = Object.freeze(RUN_SAVE_NOT_PERSISTED.map((e) => e.field));
  assert.ok(notPersisted.includes('collSwitch') && notPersisted.includes('digitKey0'));
});

/* ------------------------------------------------------ byte round-trips -- */

function sampleGame() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 7 + seed) % 256);
  return {
    timerVisible: 1, rTimerVisible: 0, chapterTimerOn: 1,
    timerLimitMs: 3_600_000, rTimerLimitMs: -1000,
    analogKey0: [0, 4, 9, 2],
    isMiniMapOn: 1, mapId: 23, miniMapIdx: 5, heroChar: 2,
    tickTime: -1, tickEvtNum: 40,
    timeCharCurIdx: 1, timeTimeCurIdx: 7, goalIdx: -1,
    charHp: [50, 3, 7, 12, 0],
    switchCharBytes: bank(4, 1), passCharBytes: bank(4, 2),
    swEventBytes: bank(0x5e, 3), swSituBytes: bank(8, 4), eachMapSituBytes: bank(7, 5),
    norObjBytes: bank(0x114, 6), doorBytes: bank(0x45, 7), doorExistBytes: bank(0x45, 8),
    topObjBytes: bank(0x45, 9), topObjMotBytes: bank(0x8a, 10), parObjBytes: bank(0x23, 11),
    zoneObjBytes: bank(0x98, 12),
    timelineBytes: new Array(0x84).fill(0xff).map((v, i) => (i % 11 === 0 ? 3 : v)),
    timelineCharBytes: bank(4, 14),
    itemSlots: [1, 5, -126, -90, 0], // mixed port-space ids incl. native-166 as s8 -90
  };
}

function sampleProfile() {
  const bank = (n, seed) => Array.from({ length: n }, (_, i) => (i * 5 + seed) % 256);
  return {
    clearCnt: 1, saveCnt: 9, invenCnt: 12, timeLCnt: 3, compPercent: 44,
    rankFlag: 1, rankFrameTimeMs: 1234567890123,
    endSwitchBytes: [0b10101010, 0xff, 0x01, 0x2a],
    missionSwitchBytes: bank(3, 1), listUpCharBytes: bank(4, 2),
    profileSwitchBytes: bank(0x1a, 3),
    playTimeMs: 54321, rankTimeMs: 999999999,
    // the RUN-local kg banks ride on game for the codec test; applyLoad keys
    // by field name, so the adapter keeps them on profile:
    selectSwitchBytes: bank(0x47, 4),
    keywordSwitchBytes: bank(0x35, 5),
    showCharBytes: bank(4, 6), miniMapBytes: bank(6, 7),
    padC9: 0,
  };
}

test('kg_h: byte-exact encode/decode round-trip + explicit 0x0E..0x11 ending-bank placement', () => {
  const p = sampleProfile();
  const bytes = encodeProfileSave(p);
  assert.equal(bytes.length, PROFILE_SAVE_BYTES);
  // ending bank bytes sit at 0x0E..0x11 (spec step 36 pin)
  assert.deepEqual([...bytes.subarray(0x0e, 0x12)], p.endSwitchBytes);
  const back = decodeProfileSave(bytes);
  for (const f of PROFILE_SAVE_FIELDS) {
    if (f.name === 'rankTimeMs' && p.clearCnt === 1) {
      // [rop3-parity-lifecycle] native @0x4e8cc `ldrd r0,r1,[r6]` — r6 is
      // &_lPlayTime (@0x4e860), not GameFrame+0x50: the CLAMPED PLAYTIME is
      // the clearCnt==1 rank slot (the old FRAME-slot pin was non-native).
      assert.equal(back.rankTimeMs, p.playTimeMs, 'clearCnt==1 stores the (clamped) playtime');
      continue;
    }
    assert.deepEqual(back[f.name], p[f.name], `kg_h ${f.name} round-trip`);
  }
  assert.deepEqual([...encodeProfileSave(back)], [...bytes], 're-encode byte-identical');
});

test('dg_u: byte-exact encode/decode round-trip for EVERY field (incl. -1 goalIdx, s16 tickTime, i64 timers)', () => {
  const g = sampleGame();
  const bytes = encodeRunSave(g);
  assert.equal(bytes.length, RUN_SAVE_BYTES);
  const back = decodeRunSave(bytes);
  for (const f of RUN_SAVE_FIELDS) {
    assert.deepEqual(back[f.name], g[f.name], `dg_u ${f.name} round-trip`);
  }
  // the -1 goal sentinel stores as 0xFF (native byte) and decodes back to -1
  assert.equal(bytes[0x20], 0xff);
  assert.equal(back.goalIdx, -1);
  assert.deepEqual([...encodeRunSave(back)], [...bytes], 're-encode byte-identical');
});

test('it_e: 16-slot bag, u8 record convention, -1 empty tail, dense round-trip', () => {
  const bytes = encodeItemSave({ itemSlots: [1, 5, -126, -90, 0] });
  assert.equal(bytes.length, ITEM_SAVE_BYTES);
  // -90 (port s8) stores as native 0x00A6 (166) — and r4,r4,#0xff @0x6953c
  assert.deepEqual([...bytes.subarray(6, 8)], [0xa6, 0x00]);
  // empty tail is 0xFFFF from slot 5 on
  assert.deepEqual([...bytes.subarray(10)], new Array(22).fill(0xff));
  const back = decodeItemSave(bytes);
  assert.deepEqual(back.itemSlots, [1, 5, 130, 166, 0]); // 166 decodes as 166, the VM bag's u8
  assert.deepEqual([...encodeItemSave(back)], [...bytes]);
  assert.deepEqual([...encodeItemSave({ itemSlots: [1, 5, 130, 166, 0] })], [...bytes], 'legacy s8 and u8 encode alike');
  // FULL 16-slot bag survives dense
  const full = { itemSlots: Array.from({ length: 16 }, (_, i) => i) };
  assert.deepEqual(decodeItemSave(encodeItemSave(full)).itemSlots, full.itemSlots);
});

/* ------------------------------------------------------- apply semantics -- */

test('applyLoad(full=true) restores EVERY field of BOTH records', () => {
  const game = sampleGame();
  const live = { ...game, swEventBytes: game.swEventBytes.map(() => 0), mapId: 99, timerLimitMs: 0 };
  const profile = { ...sampleProfile(), endSwitchBytes: [0, 0, 0, 0] };
  const kg = encodeProfileSave(profile);
  const dg = encodeRunSave(game);
  applyLoad(live, profile, { profile: kg, run: dg }, { full: true });
  for (const f of RUN_SAVE_FIELDS) assert.deepEqual(live[f.name], game[f.name], `continue restores ${f.name}`);
  const decoded = decodeProfileSave(kg);
  for (const f of PROFILE_SAVE_FIELDS) assert.deepEqual(profile[f.name], decoded[f.name], `continue restores kg ${f.name}`);
  assert.deepEqual(profile.endSwitchBytes, decoded.endSwitchBytes, 'ending bank lands');
});

test('RESTART_CARRYOVER_FIELDS is EXACTLY the kg_h field set — and restart mutates NOTHING on game', () => {
  assert.deepEqual(
    [...RESTART_CARRYOVER_FIELDS],
    [...PROFILE_SAVE_FIELDS.map((f) => f.name)],
    'RoP3 restart carries the WHOLE persistent record (mode 2 @0x4e950 reloads kg_h, re-inits dg_u) — not a hand-picked subset like RoP2 six',
  );
  const game = { ...sampleGame(), mapId: 99, swEventBytes: [1, 2, 3] };
  const before = JSON.stringify(game);
  const profile = { ...sampleProfile(), endSwitchBytes: [0, 0, 0, 0], clearCnt: 0 };
  const kg = encodeProfileSave(sampleProfile());
  const dg = encodeRunSave(sampleGame());
  applyLoad(game, profile, { profile: kg, run: dg }, { full: false });
  assert.equal(JSON.stringify(game), before, 'restart must not apply ANY dg_u field (no map, no timer, no event bank)');
  assert.equal(profile.clearCnt, 1);
  assert.deepEqual(profile.endSwitchBytes, [0b10101010, 0xff, 0x01, 0x2a]);
});

test('applyItemLoad(full=true) = Item_setSaveData wholesale; (full=false) = restart filter keeps EXACTLY 166..169', () => {
  const bytes = encodeItemSave({ itemSlots: [5, 100, 166, 167, 168, 169, 1] });
  // 166..169 (collection rewards); 5/100/1 are consumables
  const live = { itemSlots: [7, 8, 9] };
  applyItemLoad(live, bytes, { full: true });
  assert.deepEqual(live.itemSlots, [5, 100, 166, 167, 168, 169, 1]);
  const live2 = { itemSlots: [7, 8, 9] };
  applyItemLoad(live2, bytes, { full: false });
  // The saved bag is restored THEN filtered (@0x4dc50 then @0x4d5a4/@0x69680)
  assert.deepEqual(live2.itemSlots, [166, 167, 168, 169]);
  for (const t of [166, 167, 168, 169]) assert.ok(isCollItemRop3(t), `native ${t} kept`);
  assert.ok(isCollItemRop3(-87)); // legacy s8 169
  assert.ok(!isCollItemRop3(5) && !isCollItemRop3(165) && !isCollItemRop3(170));
});

/* ------------------------------------------------ fail-closed coverage --- */

test('decoders FAIL CLOSED: wrong size, oversized bag, out-of-domain slot values, >16 slots', () => {
  assert.throws(() => decodeRunSave(new Uint8Array(RUN_SAVE_BYTES - 1)), /exactly 1099 bytes/);
  assert.throws(() => decodeProfileSave(new Uint8Array(10)), /exactly 202 bytes/);
  assert.throws(() => decodeItemSave(new Uint8Array(ITEM_SAVE_BYTES + 1)), /exactly 32 bytes/);
  // a signed s16 (0x8000..0xFFFE) can never come from native (and #0xff)
  const bad = new Uint8Array(ITEM_SAVE_BYTES);
  bad[0] = 0x00; bad[1] = 0x80; // 0x8000
  assert.throws(() => decodeItemSave(bad), /corrupt record/);
  const big = new Uint8Array(ITEM_SAVE_BYTES);
  big[0] = 0xfe; big[1] = 0x00; // 254 > ITEM_RECORD_MAX_TYPE
  assert.throws(() => decodeItemSave(big), new RegExp(`0..${ITEM_RECORD_MAX_TYPE}`));
  // 255 is outside the 174-row catalog domain; live -1 would decode onto the
  // port's own empty marker — both fail closed on encode.
  assert.throws(() => encodeItemSave({ itemSlots: [255] }), /catalog domain/);
  assert.throws(() => encodeItemSave({ itemSlots: [-1] }), /empty marker/);
  assert.throws(() => encodeItemSave({ itemSlots: new Array(17).fill(1) }), /16 slots/);
  assert.throws(() => encodeRunSave({ tickTime: 40000 }), /s16/);
  assert.throws(() => decodeItemSave('not bytes'), /expected Uint8Array/);
});

test('applyItemLoad / applyLoad validate BEFORE mutating: corrupt record leaves live state untouched', () => {
  const live = { itemSlots: [5] };
  const corrupt = new Uint8Array(ITEM_SAVE_BYTES);
  corrupt[0] = 0x00; corrupt[1] = 0x80;
  assert.throws(() => applyItemLoad(live, corrupt, { full: true }), /corrupt record/);
  assert.deepEqual(live.itemSlots, [5], 'nothing was written before the throw');
  const g = { mapId: 7 };
  assert.throws(() => applyLoad(g, {}, { profile: new Uint8Array(3), run: undefined }, { full: true }), /exactly 202/);
  assert.equal(g.mapId, 7);
});

/* ------------------------------------------------------- host adapter ---- */

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

function makeSession() {
  const game = { mapId: 3, goalIdx: -1, timerLimitMs: 0, itemSlots: [], ...sampleGame() };
  delete game.itemSlots; game.itemSlots = [];
  const profile = { clearCnt: 0, endSwitchBytes: [0, 0, 0, 0] };
  return {
    game, profile,
    installed: [],
    saveGameState() { return { game: this.game, profile: this.profile, item: { itemSlots: this.game.itemSlots } }; },
    installRunSave(decoded, opts) { this.installed.push({ decoded, opts }); },
    // [p3-G3] no-incsavecnt-on-save: the saveType(0) arm @0x4f180 runs
    // GameData_incSaveCnt @0x4f0fc BEFORE the trio and the adapter now
    // requires the seam (fail-closed). The stub runs the REAL counter
    // (cap 0x1D, mission 6 at exactly 30) so saveCnt rides the envelope.
    incSaveCnt() { return incSaveCntRoP3(this.game); },
  };
}

test('adapter storage namespace: pack-3 keys ONLY (registry), never games 1/2', () => {
  const a = createRoP3SavesAdapter({ storage: fakeStorage() });
  assert.equal(a.envelopeKeys.runKey, 'roomofprey3.save.run');
  assert.equal(a.envelopeKeys.profileKey, 'roomofprey3.profile');
  assert.ok(!a.envelopeKeys.runKey.startsWith('roomofprey.save'));
  assert.ok(!a.envelopeKeys.runKey.startsWith('roomofprey2.save'));
});

test('saveRun + loadRun round-trip: the LIVE state comes back identical — including the bag (the RoP2 empty-bag defect regression)', () => {
  const session = makeSession();
  session.game.mapId = 23;
  session.game.itemSlots = [1, 130, 166, 7]; // native {1, 130, 166, 7}: the VM's u8 live bag
  session.profile.endSwitchBytes = [0x2a, 0, 0, 0];
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  adapter.mount();
  assert.equal(adapter.hasRunSave(), false, 'fresh device has no run');
  assert.equal(adapter.saveRun(), true);
  assert.equal(adapter.hasRunSave(), true);

  // Wipe the live state (simulate a cold continue), then load.
  const game = session.game;
  const profile = session.profile;
  const saved = {
    game: { ...game },
    itemSlots: [...game.itemSlots],
  };
  game.mapId = 0; game.itemSlots = []; game.swEventBytes = []; game.timerLimitMs = 0;
  profile.endSwitchBytes = [0, 0, 0, 0];

  const decoded = adapter.loadRun({ full: true });
  assert.ok(decoded, 'load succeeded');
  // ---- the drop-a-field assertion: EVERY decoded field must be LIVE ----
  for (const f of RUN_SAVE_FIELDS) {
    assert.deepEqual(game[f.name], saved.game[f.name], `load DROPPED dg_u field ${f.name} (the empty-bag-class defect)`);
  }
  assert.deepEqual(game.itemSlots, saved.itemSlots, 'load dropped the decoded it_e bag — the exact RoP2 defect');
  for (const f of PROFILE_SAVE_FIELDS) {
    assert.deepEqual(profile[f.name], decoded.profile[f.name], `load DROPPED kg_h field ${f.name}`);
  }
  assert.equal(session.installed.length, 1);
  assert.equal(session.installed[0].opts.full, true);
});

test('restart load: kg_h restores, dg_u does NOT, bag filters to collection keys', () => {
  const session = makeSession();
  session.game.itemSlots = [1, 166, 100]; // native {1, 166, 100}
  session.profile.clearCnt = 1;           // kg_h carry-over to assert below
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  adapter.saveRun();
  const game = session.game;
  const profile = session.profile;
  game.mapId = 0; game.itemSlots = [77]; // live pre-restart bag must NOT survive
  profile.clearCnt = 0;
  const decoded = adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.equal(game.mapId, 0, 'restart must not restore the saved map');
  assert.deepEqual(game.itemSlots, [166], 'restart keeps EXACTLY the coll types 166..169 from the saved bag');
  assert.equal(profile.clearCnt, 1, 'kg_h carry-over landed');
  assert.equal(session.installed.at(-1).opts.full, false);
});

test('adapter fails CLOSED on corrupt envelopes and leaves live state untouched', () => {
  const session = makeSession();
  const good = fakeStorage();
  createRoP3SavesAdapter({ storage: good, session, publish: () => {} }).saveRun();
  const env = JSON.parse(good.data['roomofprey3.save.run']);

  const cases = {
    'garbage JSON': 'this is not json {{{',
    'foreign format': JSON.stringify({ ...env, format: 'roomofprey2-native-save-v1' }),
    'missing it_e half': JSON.stringify((( { it_e, ...rest }) => rest)(env)),
    'short it_e half': JSON.stringify({ ...env, it_e: 'ff'.repeat(ITEM_SAVE_BYTES - 1) }),
    'corrupt it_e body': JSON.stringify({ ...env, it_e: 'ff'.repeat(30) + '0080' }),
    'truncated kg_h half': JSON.stringify({ ...env, kg_h: env.kg_h.slice(0, 8) }),
  };
  const errors = [];
  const publish = (k, v) => { if (k === 'rop3SaveError') errors.push(v); };
  for (const [label, rawValue] of Object.entries(cases)) {
    const storage = fakeStorage({ 'roomofprey3.save.run': rawValue });
    const s = makeSession();
    s.game.mapId = 42; s.game.itemSlots = [9];
    const adapter = createRoP3SavesAdapter({ storage, session: s, publish });
    assert.equal(adapter.loadRun({ full: true }), null, `${label} must load nothing`);
    assert.equal(s.game.mapId, 42, `${label}: live map untouched`);
    assert.deepEqual(s.game.itemSlots, [9], `${label}: live bag untouched`);
    assert.equal(s.installed.length, 0, `${label}: no handoff fired`);
  }
  assert.ok(errors.length >= Object.keys(cases).length - 1, 'every corrupt path published rop3SaveError');
  // hasRunSave also refuses a partial trio
  assert.equal(
    createRoP3SavesAdapter({ storage: fakeStorage({ 'roomofprey3.save.run': JSON.stringify((( { it_e, ...rest }) => rest)(env)) }) }).hasRunSave(),
    false,
  );
});

test('saveProfile/loadProfile envelope under roomofprey3.profile; default never throws on a fresh device', () => {
  const storage = fakeStorage();
  const adapter = createRoP3SavesAdapter({ storage, publish: () => {} });
  assert.equal(adapter.loadProfile().via, 'default');
  assert.ok(adapter.saveProfile({ options: [1, 1, 1, 4, 0, 1, 0], endings: [1, 2, 3, 4] }));
  const p = adapter.loadProfile();
  assert.deepEqual(p.endings, [1, 2, 3, 4]);
  assert.equal(p.via, 'profile');
  assert.equal(adapter.clearAll(), true);
  assert.equal(adapter.loadProfile().via, 'default');
});

/* ------------------------------- ending bank + imported section cascade -- */

test('ENDING ids 0..29 set bit id in the 4-byte kg_h bank via the IMPORTED cascade; id 30 rejected; section cascade per catalog', { skip: !staged }, () => {
  // import-ONLY: setSwitchEndOn/setMissionSwitch come from catalogs3.js
  // (a sibling job owns that file — this test never edits or re-implements it).
  const state = c3.createRoP3ContentState();
  for (let id = 0; id < 30; id += 1) {
    const res = c3.setSwitchEndOn(state, cat, id);
    assert.equal(res.applied, true, `id ${id} applied`);
    assert.equal(c3.getEndSwitch(state, id), 1);
    const section = c3.endSectionOf(cat, id);
    assert.ok([0, 1, 2, 3, 4].includes(section), `id ${id} section ${section}`);
    if (section === 0) assert.equal(c3.getMissionSwitch(state, 4), 1, `id ${id} -> mission 4`);
    if (section === 1) assert.equal(c3.getMissionSwitch(state, 5), 1, `id ${id} -> mission 5`);
    if (section === 2) {
      assert.equal(c3.getMissionSwitch(state, 0xe), 1, `id ${id} -> mission 0xE`);
      assert.equal(state.clearCnt, 1, `id ${id} section 2 also sets setClearCnt(1)`);
    }
  }
  assert.equal(c3.setSwitchEndOn(state, cat, 30).applied, false, 'id 30 rejected by the <=0x1D guard @0x4f45c');
  assert.equal(c3.getOpenEndCnt(state), 30);
  // The bank round-trips through kg_h bytes 0x0E..0x11 (LSB-first 1-bit, 30 ids)
  const bytes = encodeProfileSave({ endSwitchBytes: [...state.endSwitchBytes] });
  assert.deepEqual([...bytes.subarray(0x0e, 0x12)], state.endSwitchBytes);
  assert.equal(decodeProfileSave(bytes).endSwitchBytes.join(','), state.endSwitchBytes.join(','));
});

test('[P3-C31] dg_u+0x19 is the RAW _iMiniMapIdx byte: 1 and 255 round-trip, the signed -1 is refused', () => {
  assert.equal(RUN_SAVE_FIELDS.find((f) => f.name === 'miniMapIdx').offset, 0x19);
  for (const v of [1, 255]) {
    const bytes = encodeRunSave({ ...sampleGame(), miniMapIdx: v });
    assert.equal(bytes[0x19], v);
    assert.equal(decodeRunSave(bytes).miniMapIdx, v);
  }
  assert.throws(() => encodeRunSave({ ...sampleGame(), miniMapIdx: -1 }), RangeError);
});

test('saveCollectionReward = GameData_saveType(2) @0x4f168: cash + it_e + kg_h, NO incSaveCnt, stored dg_u kept (P3-C34)', () => {
  assert.equal(u32(0x8dae8), 0xe3a00002, 'CollMain_Proc state 5: mov r0,#2');
  assert.equal(bt(0x8daec), 0x4f144, 'bl GameData_saveType');
  assert.equal(bt(0x4f15c), 0x4f168, 'table[2]');
  assert.equal(bt(0x4f168), 0x4e2b0, 'saveCashData');
  assert.equal(bt(0x4f16c), 0x4e34c, 'saveItemData');
  assert.equal(u32(0x4f170), 0xe8bd4010, 'falls through: pop {r4,lr}');
  assert.equal(bt(0x4f174), 0x4e714, 'b saveKGameData');
  assert.equal(bt(0x4f158), 0x4f194, 'table[1]');
  assert.equal(bt(0x4f19c), 0x4e34c, 'case 1 tails into saveItemData (no K)');
  const zero = (n) => new Array(n).fill(0);
  const game = {
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 0, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 5000, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53), swSelectBytes: zero(0x47),
    itemSlots: [1],
  };
  const profile = { endings: [0, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  let inc = 0; let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)), mapId: 9 }, profile: projectProfileSave(game, profile), item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
    incSaveCnt: () => { inc += 1; return incSaveCntRoP3(game); },
  };
  const storage = fakeStorage();
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  assert.equal(saves.saveRun(), true); // the stored trio (dg_u mapId 9)
  const before = JSON.parse(storage.data['roomofprey3.save.run']);
  inc = 0; folds = 0;
  setMissionSwitchRoP3(game, 0x10, 1); // the char reward's mission (CollMain_Proc @0x8db1c)
  assert.equal(saves.saveCollectionReward({ itemSlots: [1, 0xa6], cash: [0, 2, 0, 2, 2], collItem: [1, 0, 0, 0] }), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  assert.equal(env.dg_u, before.dg_u, 'saveType(2) writes no dg_u');
  const kg = decodeProfileSave(fromHex(env.kg_h));
  assert.equal((kg.missionSwitchBytes[0x10 >> 3] >> (0x10 & 7)) & 1, 1, 'mission 16 rode the K leg');
  assert.equal(kg.saveCnt, game.saveCnt, 'the K leg carries the live counter — no incSaveCnt');
  assert.equal(inc, 0);
  assert.equal(folds, 1, 'saveKGameData clamp-fold ran once');
  assert.equal(env.it_e.slice(0, 8), '0100a600', 'it_e = [1, 166] (0x00A6)');
  assert.deepEqual(JSON.parse(storage.data['roomofprey3.save.c_d']).collItem, [1, 0, 0, 0]);
  assert.equal(saves.hasRunSave(), true);
});

test('saveCollectionReward without a run save: kg_h + it_e only (isLoadGDExist still false); no seam -> nothing written (P3-C34)', () => {
  const zero = (n) => new Array(n).fill(0);
  const game = {
    clearCount: 0, saveCnt: 3, invenCnt: 0, timeLCnt: 0, compPercent: 0, rankFlag: 0,
    rankFrameTimeMs: 0, playTimeMs: 5000, rankTimeMs: 0,
    listUpCharBytes: zero(4), showCharBytes: zero(4), miniMapBytes: zero(6),
    swMissionBytes: zero(3), swProfileBytes: zero(26), swKeywordBytes: zero(53), swSelectBytes: zero(0x47),
    itemSlots: [],
  };
  const profile = { endings: [0, 0, 0, 0], options: [3, 1, 1, 4, 0, 1, 0] };
  let folds = 0;
  const session = {
    saveGameState: () => ({ game: { ...decodeRunSave(new Uint8Array(RUN_SAVE_BYTES)) }, profile: projectProfileSave(game, profile), item: { itemSlots: game.itemSlots } }),
    foldPlaytimeForSave: () => { folds += 1; },
    incSaveCnt: () => { throw new Error('saveType(2) never runs GameData_incSaveCnt (case 0 @0x4f180 only)'); },
  };
  const storage = fakeStorage(); // a fresh device: no run envelope at all
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });
  setMissionSwitchRoP3(game, 0x11, 1); // the keyword reward's mission (CollMain_Proc @0x8dbb0)
  assert.equal(saves.saveCollectionReward({ itemSlots: [0xa7], cash: [0, 0, 0, 0, 0], collItem: [0, 1, 0, 0] }), true);
  const env = JSON.parse(storage.data['roomofprey3.save.run']);
  // The writer inserts format, savedAtMs, it_e, kg_h in that order: compare the SORTED key list.
  assert.deepEqual(Object.keys(env).sort(), ['format', 'it_e', 'kg_h', 'savedAtMs'], 'no dg_u is fabricated');
  assert.equal(env.format, 'roomofprey3-native-save-v1');
  assert.equal(env.it_e, 'a700' + 'ffff'.repeat(15), 'it_e = [167] (0x00A7) + 15 empty slots');
  const kg = decodeProfileSave(fromHex(env.kg_h));
  assert.equal((kg.missionSwitchBytes[0x11 >> 3] >> (0x11 & 7)) & 1, 1, 'mission 17 rode the K leg');
  assert.equal(kg.saveCnt, 3, 'no incSaveCnt');
  assert.equal(folds, 1, 'saveKGameData clamp-fold ran once');
  assert.equal(saves.hasRunSave(), false, 'isLoadGDExist @0x4d53c needs kg_h + dg_u + it_e');
  assert.deepEqual(JSON.parse(storage.data['roomofprey3.save.c_d']).collItem, [0, 1, 0, 0]);
  // No saveGameState seam: the K leg cannot be built, so the whole save is refused.
  const errs = [];
  const bare = fakeStorage();
  const noSeam = createRoP3SavesAdapter({ storage: bare, session: {}, publish: (k, v) => { if (k === 'rop3SaveError') errs.push(v); } });
  assert.equal(noSeam.saveCollectionReward({ itemSlots: [0xa6], cash: [0, 2, 0, 0, 0], collItem: [1, 0, 0, 0] }), false);
  assert.deepEqual(Object.keys(bare.data), [], 'neither the run key nor the c_d key is written');
  assert.equal(errs.length, 1);
  assert.match(errs[0], /saveGameState seam missing/);
});

test('it_e decodes the native u8 type: a restored item >= 128 arms (changeUseItem @0x4f6d4) and matches cond 5 / cond 12', () => {
  const rec = encodeItemSave({ itemSlots: [161, 5] });
  assert.deepEqual(decodeItemSave(rec).itemSlots, [161, 5]);
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = decodeItemSave(rec).itemSlots; // what the Continue landing installs (app.js importRoP3RunRecord)
  s.confirmItemUseSlot(0);
  assert.deepEqual(s.game.useData, [161, -1], 'armed (an s8 -95 was treated as "no item" and cleared)');
  assert.equal(s.game.cursorType, 1);
  const condNode = (code, operands) => ({ kind: 'cond', code, operands: Uint8Array.from(operands), offset: 0 });
  assert.equal(s.evaluateCondition(condNode(12, [161]), 0), true, 'useItemIdEq(161)');
  assert.equal(s.evaluateCondition(condNode(5, [161]), 0), true, 'haveItem(161)');
});

test('Item_removeAllExceptCollItem @0x69680: keeps 166..169 (u16)(type - 0xA6) <= 3 (P3-C35)', () => {
  assert.equal(u32(0x696c0), 0xe24330a6, 'sub r3,r3,#0xa6');
  assert.equal(u32(0x696c4), 0xe1a03803, 'lsl r3,r3,#0x10');
  assert.equal(u32(0x696c8), 0xe3530803, 'cmp r3,#0x30000');
  assert.equal(bt(0x696cc), 0x696a4, 'bls keep');
  assert.equal(bt(0x4d5c8), 0x69680, 'initItemData: Item_removeAllExceptCollItem');
  assert.equal(bt(0x4d5d0), 0x6943c, 'initItemData: Item_createItem');
  const keep = (b) => b.filter(isCollItemRop3);
  assert.deepEqual(keep([0xa5, 0xa6, 0xa9, 0xaa, 5, 0xa7, 0xa8]), [0xa6, 0xa9, 0xa7, 0xa8]);
  assert.deepEqual(keep(Array.from({ length: 16 }, (_, i) => 0xa0 + i)), [0xa6, 0xa7, 0xa8, 0xa9]);
  assert.deepEqual(keep([0xa8, 0xa7, 0xa6, 0xa9, 0xa9, 1]), [0xa8, 0xa7, 0xa6, 0xa9, 0xa9]);
  assert.deepEqual(keep([5, 7, 9]), []);
});

test('saves.freshRunBag: modes 0/3 open with stored 166..169 (P3-C35)', () => {
  const hex = (b) => Array.from(b, (v) => v.toString(16).padStart(2, '0')).join('');
  const storage = fakeStorage();
  const errs = [];
  const saves = createRoP3SavesAdapter({ storage, session: {}, publish: (k, v) => { errs.push(`${k}:${v}`); } });
  // Stored envelope with coll and consumables -> returns filtered coll items
  storage.setItem('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: 1,
    it_e: hex(encodeItemSave({ itemSlots: [0xa6, 5, 0xa9, 0x20, 0xa7] })),
  }));
  assert.deepEqual(saves.freshRunBag(), [166, 169, 167]);
  // No envelope -> []
  storage.removeItem('roomofprey3.save.run');
  assert.deepEqual(saves.freshRunBag(), []);
  // Envelope without it_e -> []
  storage.setItem('roomofprey3.save.run', JSON.stringify({ format: 'roomofprey3-native-save-v1', savedAtMs: 1 }));
  assert.deepEqual(saves.freshRunBag(), []);
  // Corrupt it_e -> [] and rop3SaveError matching /decodeItemSave/
  storage.setItem('roomofprey3.save.run', JSON.stringify({
    format: 'roomofprey3-native-save-v1',
    savedAtMs: 1,
    it_e: 'fe00' + 'ffff'.repeat(15),
  }));
  errs.length = 0;
  assert.deepEqual(saves.freshRunBag(), []);
  assert.equal(errs.length, 1);
  assert.match(errs[0], /rop3SaveError:.*decodeItemSave/);
  // Nothing is written
  assert.deepEqual(Object.keys(storage.data), ['roomofprey3.save.run']);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-sb03-boundaries.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-sb03-boundaries", async () => {
/** SB-03 audit regressions. Execute exact AST slices of the production host
 * with the real VM, reducers, save machine, codecs and storage adapter.
 * Native oracle: guest3.arm32 TimerPause @0x500dc / RTimerPause @0x4fde4,
 * SetPop @0x7b268, ExitMiniGame @0x7d538, QuickSave_OnMsgOpen @0x530cc,
 * timerCB @0x7ea48. Rendering/audio/platform delivery are inert here. */

const source = readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const names = new Set([
  'rop3MiniStep', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3Pump', 'rop3PlaytimeSlice',
  'rop3OnAppHide', 'rop3OnAppShow', 'rop3SetElementFrameRate', 'projectRoP3RunRecord',
]);
const methods = new Set([
  'minigameAdvanceClock', 'minigameBankClock', 'minigameResolve', 'pauseRoP3Timers',
  'foldPlaytimeForSave', 'saveGameState', 'incSaveCnt',
]);
const found = new Map(), adapters = new Map();
function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) if (methods.has(p.key?.name)) adapters.set(p.key.name, source.slice(...p.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of names) assert.ok(found.has(name), `missing production function ${name}`);
const hostSource = [...found.values(), `globalThis.rop3Session = {${[...adapters.values()].join(',\n')}};`].join('\n');
const noop = () => {};

function makeHost({ slot = null, paused = false, elapsedMs = 0 } = {}) {
  const map = { id: 92, sceneId: 92, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, functions: { count: 0, chunks: [] }, strings: { entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(92);
  for (const name of ['timer2', 'rTimer']) s.game[name] = { limitMs: 100000, elapsedMs, paused, loaded: true };
  s.game.rTimerOn = false;
  s.game.tickTimeS = s.game.tickEvtNum = -1;
  s.game.titleBannerStep = -1;
  if (slot !== null) {
    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', id: slot, slot, originMap: 92 };
  }
  const unmounts = [], writes = [], stored = new Map(), errors = [];
  let hostNow = 1000;
  const c = {
    rop3: { session: s, syncSceneFromVm: noop, runToIdle: noop },
    canvas: { dataset: {}, width: 240, height: 400 }, gate: { isCurrent: () => true }, token: 1,
    rop3Mini: slot === null ? null : { slot, state: mini.createMiniGame(slot, { nowMs: 0, rng: lo => lo }), clockMs: 0, wallPendingMs: 0 },
    rop3MiniKeyPressed: mini.miniKeyPressed, rop3MiniKeyReleased: mini.miniKeyReleased,
    rop3MiniTouch: mini.miniTouch, rop3MiniFrame: mini.miniFrame, rop3MiniTextFn: () => '',
    ROP3_MG_POPUP: mini.POPUP, ROP3_MG_SUC_SWITCH: mini.SUC_SWITCH, ROP3_MG_FAIL_SWITCH: mini.FAIL_SWITCH,
    getSwitchEventRop3, projectProfileSave, incSaveCntRoP3, foldPlaytimeForSaveRoP3,
    rop3Host: { select: { paint: noop, handleKey: noop }, audio: { handle: noop, poll: noop, suspend: noop, resume: noop }, saves: null },
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3SliceBusy: false, rop3GameStarted: true, rop3PumpDrainWaits: false,
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlayClock: createRoP3PlayClock(), playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3AppHidden: false, rop3PumpLastTs: 1000, rop3FramePeriodMs: 52,
    // The page wall clock the pump timestamps share (performance.now); a test
    // that pins the show anchor sets c.showNow (otherwise the synthetic clock, as
    // in a page, keeps the first post-show frame at zero room time).
    performance: { now: () => (Number.isFinite(c.showNow) ? c.showNow : hostNow) },
    rop3ShowRoomAnchorMs: null,
    rop3Fx: { lastMap: 92 }, rop3SelectFrameNo: 0, rop3HostBoundary: { flush: noop },
    ROP3_OPTION_SPEED, rop3OptionCells: () => [0, 0, 0, 0, 0, 0, c.speedIndex], speedIndex: ROP3_OPTION_SPEED.indexOf(19),
    syncRoP3SelectMount: noop, publishRoP3MiniState: noop, publishRoP3VmState: noop,
    disposeRoP3MiniGame: () => unmounts.push({ chapter: s.game.timer2.elapsedMs, r: s.game.rTimer.elapsedMs, wait: s.wait }),
    rop3ResetWorldNav: noop, notify: noop, rop3RenderRoomWithBand: async () => {}, rop3PaintRoomAndDialogue: async () => {},
    rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop, rop3ConsumeMainMenuHandoff: () => false,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    sceneMusicByte: () => 255,
    rop3FinishWorldDispatchJournal: noop, rop3PaintWaitOverlays: noop, rop3PaintFrame: noop,
    rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop, rop3NotebookSlice: noop,
    rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop, requestAnimationFrame: noop,
  };
  vm.runInContext(hostSource, vm.createContext(c), { timeout: 10000 });
  const storage = {
    getItem: k => stored.get(k) ?? null,
    setItem: (k, v) => { writes.push({ popup: c.rop3Host.saves.quickSavePopup?.msgId, chapter: s.game.timer2.elapsedMs }); stored.set(k, v); },
    removeItem: k => stored.delete(k),
  };
  const saves = createRoP3SavesAdapter({ storage, session: c.rop3Session, canvas: c.canvas,
    publish: (k, v) => { if (k === 'rop3SaveError') errors.push(v); } });
  c.rop3Host.saves = saves;
  const check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined);
    assert.equal(c.canvas.dataset.rop3MiniError, undefined);
    assert.equal(c.canvas.dataset.rop3SaveError, undefined);
    assert.deepEqual(errors, []);
  };
  const slice = async ms => {
    c.rop3RoomWallPendingMs = ms;
    if (c.rop3Mini) c.rop3Mini.wallPendingMs += ms;
    s._hostPumpDeadline = hostNow + c.rop3FramePeriodMs;
    await c.rop3GameSlice();
    await Promise.resolve();
    check();
  };
  // [P3-S21-01] timerCB @0x7ea48 does not return until the owner callback finishes, so the
  // next poll is only a new delivery once rop3SliceBusy / _hostFrameBusy / rop3FrameBusy has
  // cleared and the completion-clock arm (MyTimer_setTimerAfterPaint @0x7e94c) has run.
  const pump = async ts => {
    hostNow = ts;
    c.rop3Pump(ts);
    await new Promise((resolve) => setImmediate(resolve));
    for (let guard = 0; guard < 500 && (c.rop3SliceBusy || c.rop3.session._hostFrameBusy || c.canvas.dataset.rop3FrameBusy === '1'); guard += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    await Promise.resolve();
    check();
  };
  const key = key => { c.rop3MiniStep({ type: 'key', key }); check(); };
  const clocks = (elapsed, wantPaused) => {
    for (const name of ['timer2', 'rTimer']) {
      assert.equal(s.game[name].elapsedMs, elapsed, `${name} elapsed`);
      assert.equal(s.game[name].paused, wantPaused, `${name} paused`);
    }
  };
  return { c, s, saves, stored, writes, unmounts, slice, pump, key, clocks, check, setTime: ts => { hostNow = ts; } };
}

for (const slot of [10, 11, 12]) test(`codex A-01 / sonnet A-03: actual slot ${slot} frame-driven CLR banks BEFORE unmount`, async () => {
  const h = makeHost({ slot });
  if (slot === 11) h.key(mini.KEY.OK);
  await h.slice(50); // original CPU control begins with already running clocks
  h.clocks(50, false);
  h.key(mini.KEY.CLR);
  await h.slice(75);
  h.clocks(125, true); // ExitMiniGame @0x7d578/@0x7d580, before load @0x7d5a0
  assert.deepEqual(h.unmounts, [{ chapter: 125, r: 125, wait: 'minigame' }]);
  assert.equal(h.c.rop3Mini, null);
  assert.notEqual(h.s.wait, 'minigame');
});

test('codex A-02: actual Press first-render timeout leaves load-paused chapter/R untouched', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.key(mini.KEY.OK);
  await h.slice(10001);
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  h.clocks(0, true); // already paused: beq @0x50100 bypasses banking
  await h.slice(5000);
  h.clocks(0, true);
});

test('codex A-02: first surviving PLAY render re-anchors; subsequent running interval accrues', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.c.rop3Mini.wallPendingMs = 5000; // intro dwell before OK
  h.key(mini.KEY.OK);
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 0);
  assert.equal(h.s.game.timer2.paused, false); // resume @0x50114
  assert.equal(h.s.game.rTimer.elapsedMs, 0);
  assert.equal(h.s.game.rTimer.paused, true); // @0x7dfdc returns before the R gate
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 50);
  assert.equal(h.s.game.rTimer.elapsedMs, 0); // R now re-anchors @0x4fe1c
  assert.equal(h.s.game.rTimer.paused, false);
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 100);
  assert.equal(h.s.game.rTimer.elapsedMs, 50);
});

test('codex A-02: a result after the chapter-only resume banks chapter while R is still paused', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.key(mini.KEY.OK);
  await h.slice(50);
  await h.slice(10001);
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  assert.equal(h.s.game.timer2.elapsedMs, 10001);
  assert.equal(h.s.game.rTimer.elapsedMs, 0);
  assert.equal(h.s.game.timer2.paused, true);
  assert.equal(h.s.game.rTimer.paused, true);
});

test('S13-07: show during the minigame popup resumes both clocks and the visible dwell banks without polling', async () => {
  // Native: MiniGame_SetElementFunc @0x7d3d4 installs GameFrame_ShowNotify
  // @0x50154; @0x50168-@0x50174 calls TimerPause(0)+RTimerPause(0) with no
  // popup test. MiniGame_Render's popup arm @0x7dfc8 -> @0x7dff8 calls
  // DrawPopUp, never drawTimer(1) @0x7dfe8, so the dwell accrues with no
  // alarm/expiry poll.
  const h = makeHost({ slot: 6, paused: true });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  assert.equal(h.s.game.timer2.paused, true);
  assert.equal(h.s.game.rTimer.paused, true);
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3AppHidden, false, 'the real host show callback ran');
  assert.equal(h.s.game.timer2.paused, false, 'GameFrame_TimerPause(0) @0x50168');
  assert.equal(h.s.game.rTimer.paused, false, 'GameFrame_RTimerPause(0) @0x50170');
  h.s.game.tickTimeS = 600; // a drawTimer poll would fire this alarm
  h.s.game.tickEvtNum = 18;
  const effects = h.s.effects.length;
  await h.slice(1000);
  assert.equal(h.s.game.timer2.elapsedMs, 1000, 'the visible intro-card dwell is charged');
  assert.equal(h.s.game.rTimer.elapsedMs, 1000);
  assert.equal(h.s.game.tickTimeS, 600, 'the popup frame never polls the alarm');
  assert.equal(h.s.effects.length, effects, 'no alarm/expiry effect during the popup dwell');
  // Without the show resume (the ordinary SetPop pause) the same dwell is
  // frozen: the new bank seam accrues nothing from a paused clock (@0x500fc).
  const k = makeHost({ slot: 6, paused: true });
  await k.slice(1000);
  assert.equal(k.s.game.timer2.elapsedMs, 0);
  assert.equal(k.s.game.rTimer.elapsedMs, 0);
  assert.equal(k.c.rop3Mini.state.popup, mini.POPUP.INTRO);
});

test('S13-07: a result acknowledgement after show banks the unsliced interval and pauses both clocks (ExitMiniGame @0x7d578/@0x7d580)', async () => {
  // Native MiniGame_ExitMiniGame @0x7d538: before LoadFrame_setLoadWhat(4)
  // @0x7d5a0 it runs RTimerPause(1) @0x7d578 and TimerPause(1) @0x7d580.
  // Both are the @0x4fe24-@0x4fe40 / @0x5011c-@0x50138 banking half plus the
  // frozen byte, so the visible interval between the last anchor and the OK
  // instant is charged ONCE and the clocks stay frozen through the loader -
  // including the acknowledgement of a result card whose clocks a hide/show
  // resumed (ShowNotify @0x50168-@0x50174 never re-pauses).
  const h = makeHost({ slot: 6 });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  h.key(mini.KEY.OK); // intro card dismissed; the slot's PLAY clock starts
  await h.slice(10001); // PLAY timeout -> FAILURE card (SetPop banks + freezes)
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  h.clocks(10001, true);
  h.c.showNow = 12000; // the show callback's MC_knlCurrentTime
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow(); // ShowNotify resumes both clocks behind the result card
  h.clocks(10001, false);
  await h.slice(1000); // card frame: the visible dwell is charged on the popup seam
  h.clocks(11001, false);
  // Two real pump callbacks: the show frame at t=12000 (raw dt 0, the show
  // stamp owns the visible gap) and one 25 ms later with no slice yet.
  await h.pump(12000);
  await h.pump(12025);
  assert.equal(h.c.rop3RoomWallPendingMs, 25, '25 ms of the real pump interval is still unsliced');
  assert.equal(h.c.rop3Mini.wallPendingMs, 25, 'the local minigame wall pump holds the same 25 ms');
  const before = h.unmounts.length;
  h.key(mini.KEY.OK); // result -> done: MiniGame_ExitMiniGame
  // ExitMiniGame banks the 25 ms, then both pause (@0x7d578/@0x7d580). One
  // comparison pins both halves: a missed done arm leaves [11001,false,...].
  assert.deepEqual(
    [h.s.game.timer2.elapsedMs, h.s.game.timer2.paused, h.s.game.rTimer.elapsedMs, h.s.game.rTimer.paused],
    [11026, true, 11026, true],
    'ExitMiniGame banks the unsliced interval and freezes both clocks');
  assert.equal(h.unmounts.length, before + 1, 'the exit unmounted through resolveRoP3Minigame');
  assert.deepEqual(h.unmounts.at(-1), { chapter: 11026, r: 11026, wait: 'minigame' },
    'the clocks were banked and frozen BEFORE the loader re-entry');
});

test('S13-07: a show settles pre-hide pending time under its old eligibility and charges only the post-show interval (TimerPause(0) restamp @0x50114/@0x4fe1c)', async () => {
  // Native TimerPause(0) (chapter @0x50110-@0x50114) and RTimerPause(0)
  // (@0x4fe18-@0x4fe1c) restamp start = now on the show instant. TimerPause(1)
  // ran at the SetPop freeze; its @0x500fc byte compare returned before the
  // banking arm (@0x50100), so the intro-card dwell pending at the hide is
  // neither charged at the hide nor after the resume.
  const h = makeHost({ slot: 6, paused: true });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  h.c.rop3RoomWallPendingMs = 25; // pumped while the intro card had the clocks frozen
  h.c.rop3Mini.wallPendingMs = 25;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.paused, false, 'TimerPause(0) @0x50114');
  assert.equal(h.s.game.rTimer.paused, false, 'RTimerPause(0) @0x4fe1c');
  // The first returned frame is 50 ms after the show; the stale 25 ms is gone.
  h.c.rop3RoomWallPendingMs = (Number.isFinite(h.c.rop3RoomWallPendingMs) ? h.c.rop3RoomWallPendingMs : 0) + 50;
  h.c.rop3Mini.wallPendingMs = (Number.isFinite(h.c.rop3Mini.wallPendingMs) ? h.c.rop3Mini.wallPendingMs : 0) + 50;
  await h.c.rop3GameSlice();
  h.check();
  h.clocks(50, false);
});

test('S13-07: the show anchor charges the visible show-to-first-frame interval (TimerPause(0) start restamp @0x50114)', async () => {
  // Native MC_knlCurrentTime is the same wall clock for TimerPause(0) and the
  // frame samples: the show at t=20000 stamps start, the first returned frame
  // at t=20016 owns 16 ms and the next at t=20066 owns 50 more (66 total).
  // The minigame's own wall pump is a separate clock (MiniGame_TimerSet
  // @0x79180 / MiniGame_TimerPause @0x790f8): only the ROOM accrual anchors.
  const h = makeHost({ slot: 6, paused: true });
  h.c.showNow = 20000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.paused, false);
  assert.equal(h.s.game.rTimer.paused, false);
  await h.pump(20016); // MyTimer_setTimer @0x7ea1c initial 10 ms arm delivers at first poll (16 ms)
  h.clocks(16, false);
  await h.pump(20066); // 50 ms later the second slice runs (total 66 ms)
  h.clocks(66, false);
  assert.equal(h.c.rop3Mini.clockMs, 50, 'the local minigame clock keeps its first-frame anchor');
  assert.equal(h.c.rop3Mini.wallPendingMs, 0, 'the show gap is not charged to the local minigame timer');
});

test('S13-07: a result acknowledgement after show with non-zero pre-hide pending and late first rAF banks exact show-anchored interval (ExitMiniGame @0x7d578/@0x7d580)', async () => {
  // MiniGame_ExitMiniGame @0x7d538: TimerPause(1) @0x7d580 / RTimerPause(1) @0x7d578.
  // GameFrame_ShowNotify @0x50154 restamped start = now (MC_knlCurrentTime @0x50114/@0x4fe1c).
  // Pre-hide pending is settled at show and discarded for the frozen card; the local minigame
  // pump retains its separate pre-hide pending, but the key-instant exit banks the ROOM
  // clock's own unsliced pending (from the show instant to the key press).
  for (const P of [0, 30]) {
    const h = makeHost({ slot: 6, paused: true, elapsedMs: 10001 });
    h.c.rop3Mini.state.popup = mini.POPUP.FAILURE;
    h.c.rop3RoomWallPendingMs = P;
    h.c.rop3Mini.wallPendingMs = P;
    h.c.showNow = 3000;
    h.c.rop3AppHidden = true;
    h.c.rop3OnAppShow();
    assert.equal(h.s.game.timer2.paused, false);
    assert.equal(h.s.game.rTimer.paused, false);
    await h.pump(3016); // first rAF 16 ms after show delivers initial 10 ms arm (16 ms sliced)
    await h.pump(3033); // second rAF 17 ms later: no slice yet, 17 ms unsliced
    assert.equal(h.c.rop3RoomWallPendingMs, 17);
    h.key(mini.KEY.OK); // result -> done: ExitMiniGame
    assert.deepEqual(
      [h.s.game.timer2.elapsedMs, h.s.game.timer2.paused, h.s.game.rTimer.elapsedMs, h.s.game.rTimer.paused],
      [10034, true, 10034, true],
      `P=${P}: banks remaining 17 ms at exit (16 ms sliced + 17 ms exit bank = 33 ms from show), pauses both clocks`
    );
  }
});

test('S13-07: outside a mounted minigame, pre-hide pending is preserved for the first post-show slice', async () => {
  // Outside a mounted minigame the Notify pair banks/restamps nothing in the host
  // (room idle: GameFrame_Hide/ShowNotify bank and restamp the chapter/R clocks,
  // which the first post-show slice reproduces identically; event waits: the
  // SM-only pair installed by EventMgr_OnMsgEvent @0x41f54 leaves STimer a plain
  // wall clock), so the unsliced pending is kept for the first post-show slice
  // rather than consumed at the show callback.
  const h = makeHost();
  h.c.rop3Mini = null;
  h.s.wait = 'select';
  h.c.rop3RoomWallPendingMs = 40;
  h.c.showNow = 1000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3RoomWallPendingMs, 40, 'pre-hide pending is preserved across show');
  await h.pump(1016); // first rAF 16 ms after show delivers initial 10 ms arm: 40 + 16 = 56 ms sliced
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'first post-show slice consumed preserved pending plus gap');
});

test('S13-07: running minigame banks pre-hide pending at show and accrues post-show gap (GameFrame_ShowNotify @0x50154)', async () => {
  // During minigame PLAY, chapter/R clocks are unpaused. GameFrame_ShowNotify
  // @0x50154 restamps start = now (MC_knlCurrentTime @0x50114/@0x4fe1c), so any
  // pre-hide pending P belongs to the pre-hide interval and must be banked on
  // the show callback; subsequent post-show frames then accrue the post-show
  // interval (K - S).
  const h = makeHost({ slot: 6, paused: false, elapsedMs: 1000 });
  h.key(mini.KEY.OK); // dismiss intro card -> enter PLAY
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.PLAY, 'PLAY running');
  assert.equal(h.s.game.timer2.paused, false);
  assert.equal(h.s.game.rTimer.paused, false);
  const E0 = 1000;
  h.s.game.timer2.elapsedMs = E0;
  h.s.game.rTimer.elapsedMs = E0;

  const P = 30;
  h.c.rop3RoomWallPendingMs = P;
  h.c.rop3Mini.wallPendingMs = P;
  h.c.rop3AppHidden = true;

  const S = 3000;
  h.c.showNow = S;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P, 'pre-hide pending banked immediately for running clocks');
  assert.equal(h.s.game.rTimer.elapsedMs, E0 + P);
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);

  await h.pump(3016); // first rAF 16 ms after show delivers initial 10 ms arm: 16 ms sliced
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P + 16);

  const K = 3068; // 52 ms later: triggers the second slice
  await h.pump(K);
  // K - S = 68 ms
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P + (K - S), 'post-show slice accrues (K - S)');
  assert.equal(h.s.game.rTimer.elapsedMs, E0 + P + (K - S));
});

test('S13-07: first rAF timestamp preceding the show stamp does not overcharge room clocks on subsequent slice', async () => {
  // Chromium rAF timestamp jitter can produce a first post-show rAF timestamp
  // earlier than the performance.now() captured in the show task.
  // Allowing a negative delta for the first step preserves the net interval
  // without over-charging subsequent slices.
  const h = makeHost();
  h.c.rop3Mini = null;
  h.c.rop3RoomWallPendingMs = 0;
  h.c.showNow = 1000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  await h.pump(990); // 10 ms before show stamp
  assert.equal(h.c.rop3RoomWallPendingMs, -10);
  await h.pump(1040); // 40 ms after show stamp (50 ms raw delta): net interval is 40 ms
  assert.equal(h.s.game.timer2.elapsedMs, 40, 'net 40 ms charged, no 10 ms over-charge');
});

test('codex A-01/A-02: running result/key transitions bank once; result dwell never accrues or polls', async () => {
  const h = makeHost({ slot: 6 });
  h.s.game.tickTimeS = 95;
  h.s.game.tickEvtNum = 18;
  h.key(mini.KEY.OK);
  await h.slice(10001);
  h.clocks(10001, true);
  assert.equal(h.s.game.tickTimeS, 95, 'arg-1 transition banking never polls an armed alarm');
  await h.slice(5000);
  h.clocks(10001, true);
  const k = makeHost({ slot: 6 });
  k.key(mini.KEY.OK);
  k.c.rop3RoomWallPendingMs = 25.7;
  k.c.rop3Mini.wallPendingMs = 25.7;
  k.c.rop3RoomWallPendingMs = 25.7;
  for (let i = 0; i < 17; i += 1) k.key(mini.KEY.OK);
  k.clocks(25, true);
  assert.ok(Math.abs(k.c.rop3Mini.wallPendingMs - 0.7) < 1e-9);
  await k.slice(50);
  k.clocks(25, true);
});

test('codex A-03 / sonnet A-03: actual pump -> quicksave -> codec write -> dismiss resumes without dwell charge', async () => {
  const h = makeHost();
  await h.pump(1025); // unsliced running wall interval: opening between callbacks
  assert.equal(h.c.rop3RoomWallPendingMs, 25);
  assert.equal(h.saves.requestQuickSave({ mode: 0 }).ok, true);
  h.clocks(25, true);
  assert.equal(h.s.game.playTimeMs, 25, 'PlaytimePause(1) banks the same opening instant');
  assert.equal(h.writes.length, 0, 'opening is before the native write step');
  await h.pump(1077); // BUSY -> PROCESS, frozen
  h.clocks(25, true);
  await h.pump(1129); // PROCESS -> DONE; real save adapter encodes the trio
  h.clocks(25, true);
  assert.deepEqual(h.writes, [{ popup: 0x10, chapter: 25 }]);
  const envelope = JSON.parse(h.stored.get('roomofprey3.save.run'));
  const dg = decodeRunSave(Buffer.from(envelope.dg_u, 'hex'));
  const kg = decodeProfileSave(Buffer.from(envelope.kg_h, 'hex'));
  assert.equal(dg.timerLimitMs, 99975);
  assert.equal(dg.rTimerLimitMs, 99975);
  assert.equal(kg.playTimeMs, 25);
  await h.pump(6129); // visible 5 s popup hold
  h.clocks(25, true);
  assert.equal(h.s.game.playTimeMs, 25);
  assert.equal(h.saves.handleKey(mini.KEY.OK).closed, true);
  await h.pump(6181); // actual GameFrame_Process resume edge
  h.clocks(25, false);
  assert.equal(h.c.rop3PlayClock.runMs, 0, 'playtime resume restamps too');
  await h.pump(6233);
  h.clocks(77, false);
  assert.equal(h.c.rop3PlayClock.runMs, 52);
});

test('codex A-03: 25ms remaining survives first post-dismiss poll; next running frame expires', async () => {
  const h = makeHost({ elapsedMs: 99975 });
  h.saves.requestQuickSave({ mode: 0 });
  await h.pump(1052); await h.pump(1104);
  await h.pump(6104);
  h.saves.handleKey(mini.KEY.OK);
  await h.pump(6156);
  h.clocks(99975, false);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 0);
  await h.pump(6208);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 1);
});

test('codex A-03: a paused room resume still polls an already expired timer immediately', async () => {
  const h = makeHost({ paused: true, elapsedMs: 100000 });
  await h.slice(50);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 1, 'drawTimer(0) runs on the resume frame');
});

test('codex A-02/A-03: each clock keeps its own running/paused eligibility', async () => {
  const h = makeHost();
  h.s.game.timer2.paused = true;
  await h.slice(75);
  assert.equal(h.s.game.timer2.elapsedMs, 0);
  assert.equal(h.s.game.rTimer.elapsedMs, 75);
  const k = makeHost({ slot: 6 });
  k.s.game.rTimer.paused = true;
  k.key(mini.KEY.OK);
  await k.slice(50);
  assert.equal(k.s.game.timer2.elapsedMs, 50);
  assert.equal(k.s.game.rTimer.elapsedMs, 0);
});

test('sonnet A-02 (re-read in SB-11): a request while the notice stands is ignored — no pause, no re-bank, no re-write', async () => {
  const h = makeHost();
  h.c.rop3Shell.leaf = { kind: 'sys', paper: { paperMot: 0x0d } };
  await h.pump(1025);
  h.saves.requestQuickSave({ mode: 0 });
  for (const ts of [1077, 1129]) {
    const result = h.saves.requestQuickSave({ mode: 0 });
    assert.equal(result.reentrant, true);
    assert.equal(result.ignored, true);
    assert.equal(result.msgId, 0x10);
    await h.pump(ts);
    h.clocks(25, true);
  }
  assert.equal(h.writes.length, 1);
  assert.equal(h.s.game.playTimeMs, 25);
});

function pumpCounter() {
  const h = makeHost(), times = [];
  h.c.rop3OnAppHide();
  h.c.rop3OnAppShow(); // MyTimer_setTimer @0x7ea1c: explicit initial 10 ms arm
  h.c.rop3SetElementFrameRate();
  h.c.rop3GameSlice = () => times.push(h.c.rop3PumpLastTs);
  h.c.rop3PlaytimeSlice = noop;
  let ts = 1000;
  const drive = async (dt, n) => {
    for (let i = 0; i < n; i += 1) {
      ts += dt; h.setTime(ts); h.c.rop3Pump(ts);
      await new Promise((resolve) => setImmediate(resolve)); // whole serialized timerCB (S18-01)
      h.check();
    }
  };
  return { ...h, times, drive };
}

for (const hz of [60, 120, 144]) test(`codex A-04 / sonnet A-01: actual pump retains the native 52ms callbacks (10ms slack) at ${hz}Hz`, async () => {
  const h = pumpCounter();
  await h.drive(1000 / hz, hz * 10);
  // [P3-S21-12] timerLoop's 10 ms early window makes a 52 ms timer due on the
  // ~50 ms poll grid (timerCB re-arms from the actual frame start).
  // The 10 ms slack can deliver as early as deadline-10, so on a coarse poll
  // grid the cadence lies between 42 and 52 ms (60 Hz lands on 50 ms).
  assert.ok(h.times.length >= Math.floor(10000 / 52) && h.times.length <= Math.ceil(10000 / (52 - 10)) + 2,
    `callbacks=${h.times.length}`);
  const last = h.times.at(-1);
  assert.ok(h.c.rop3.session._hostPumpDeadline > last && h.c.rop3.session._hostPumpDeadline <= last + 52,
    'the armed one-shot deadline sits at most one period past the last callback');
});

test('codex A-04 / sonnet A-01: a visible 1s stall owes only one callback', async () => {
  const h = pumpCounter();
  await h.drive(1000 / 60, 1); // one visible frame arms the one-shot deadline first
  h.times.length = 0;
  await h.drive(1000, 1);
  assert.equal(h.times.length, 1);
  await h.drive(1000 / 60, 20);
  assert.ok(h.times.length <= 8, 'native schedules the next callback from this delivery');
  assert.ok(h.times.slice(2).every((t, i) => t - h.times[i + 1] >= 49), 'no consecutive-rAF catch-up train');
});

test('codex A-04 / sonnet A-01: sustained 4Hz foreground delivery cannot queue recovery frames', async () => {
  const h = pumpCounter();
  await h.drive(250, 60);
  // The first overdue 250 ms poll is past the initial deadline; each delivered
  // rAF runs exactly one slice (60 callbacks).
  assert.equal(h.times.length, 60, 'one slice per delivered rAF');
  assert.ok(h.c.rop3.session._hostPumpDeadline - h.times.at(-1) <= 52);
  h.times.length = 0;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length >= 95 && h.times.length <= Math.ceil(5000 / (52 - 10)) + 2);
  assert.ok(h.c.rop3.session._hostPumpDeadline - h.times.at(-1) <= 52);
});

test('codex A-04: real speed-change and hide/show arms discard missed-frame debt', async () => {
  const h = pumpCounter();
  await h.drive(250, 60);
  const nextFps = ROP3_OPTION_SPEED[1];
  h.c.speedIndex = 1;
  h.c.rop3SetElementFrameRate();
  assert.equal(h.c.rop3FramePeriodMs, Math.trunc(1000 / nextFps));
  h.times.length = 0;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length <= Math.ceil(5000 / h.c.rop3FramePeriodMs) + 1);
  h.c.rop3OnAppHide();
  assert.equal(h.c.rop3.session._hostPumpDeadline, 0);
  const count = h.times.length;
  await h.drive(250, 40);
  assert.equal(h.times.length, count);
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3FramePeriodMs, 50);
  await h.drive(1000 / 60, 1); // MyTimer_setTimer @0x7ea1c is due at this first poll
  assert.equal(h.times.length, count + 1);
  const firstResume = h.times.length;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length - firstResume >= 99 && h.times.length - firstResume <= 101);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-cr3-round3", async () => {
test('defaultProfileSave populates select, keyword, showChar, and miniMap switch banks', () => {
  const def = defaultProfileSave();
  assert.deepEqual(def.selectSwitchBytes, new Array(0x47).fill(0));
  assert.deepEqual(def.keywordSwitchBytes, new Array(0x35).fill(0));
  assert.deepEqual(def.showCharBytes, new Array(4).fill(0));
  assert.deepEqual(def.miniMapBytes, new Array(6).fill(0));
});

test('saves adapter: loadProfile defaults options, clearAll deletes optKey and cashKey, and collection reward persists svAnswers', () => {
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const session = {
    game: { mapId: 3 },
    profile: defaultProfileSave(),
    foldPlaytimeForSave() {},
    saveGameState() { return { game: this.game, profile: this.profile, item: { itemSlots: [] } }; },
  };
  const saves = createRoP3SavesAdapter({ storage, session, publish: () => {} });

  assert.deepEqual(saves.loadProfile().options, [5, 1, 1, 4, 0, 1, 0]);

  const sv = [0, 1, 2, 3, 4, 5, 6, 7, 1, 0];
  assert.equal(saves.saveOptData({ sel: [3, 0, 1, 2, 0, 1, 0, 0, 0, 0], didAgreeSmsCnt: 0 }), true);
  assert.equal(saves.saveProfile({ endings: [1, 0, 0, 0], options: [3, 0, 1, 2, 0, 1, 0] }), true);
  assert.equal(saves.saveCollectionReward({
    itemSlots: [1],
    cash: [1, 0, 0, 0, 0],
    collItem: [1, 0, 0, 0],
    svAnswers: sv,
  }), true);
  assert.notEqual(store.get(saves.envelopeKeys.runKey) ?? null, null);
  assert.notEqual(store.get(saves.envelopeKeys.profileKey) ?? null, null);
  assert.notEqual(store.get('roomofprey3.save.o_g') ?? null, null);
  assert.notEqual(store.get('roomofprey3.save.c_d') ?? null, null);
  assert.deepEqual(saves.loadCashData().svAnswers, sv);

  saves.clearAll();
  assert.equal(store.get(saves.envelopeKeys.runKey) ?? null, null);
  assert.equal(store.get(saves.envelopeKeys.profileKey) ?? null, null);
  assert.equal(store.get('roomofprey3.save.o_g') ?? null, null);
  assert.equal(store.get('roomofprey3.save.c_d') ?? null, null);
  assert.deepEqual(saves.loadCashData().svAnswers, new Array(10).fill(7));
});

test('op 40 EventMgr_setObjScript matches ARM32 rsbs/movlo unsigned [0..1] clamp', () => {
  const map = {
    id: 5,
    imageId: 0,
    doors: [],
    functions: { count: 0, chunks: [] },
    conditions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };
  const cases = [
    [0x00, 1],
    [0x01, 0],
    [0x02, 0],
    [0x7f, 0],
    [0xff, 0],
    [0xfe, 0],
  ];
  for (const [raw, expected] of cases) {
    const s = new RoP3GameSession({
      maps: [map],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP3_PACK,
      clearCount: 0,
    });
    s.enterMap(5);
    s.execute({ id: 0, pc: 0 }, { opcode: 40, offset: 0, operands: [0, raw] });
    assert.equal(s.doorSlot(0).state, expected, `op 40 raw=0x${raw.toString(16)} door state`);
    assert.equal(s.effects.at(-1)?.state, expected, `op 40 raw=0x${raw.toString(16)} effect state`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
