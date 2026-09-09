/** S10-04 — Touch-opening the notebook over a choice completes the entered
 *  choice render and resumes its deadline across notebook dwell (original bug).
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_Render @0x3fb08 (0x3fcb8..0x3fcc8):
 *     consumes _tPoint via EventMgr_checkTouchPoint @0x39b04 after entering
 *     EventMgr_Render, then branches to 0x3fb5c to finish the current EventMgr
 *     render even when nBASE_Render changed to GameMenu_Render @0x49918.
 *   - MenuFrame_selectClear @0x61c28 (0x61c80..0x61cb8):
 *     accepts [W-50, H-30, 50, 30] and dispatches MainFrame_KeyPressed(-16).
 *   - EventMgr_KeyPressed @0x3d29c (0x3d44c..0x3d464):
 *     calls EventMgr_STimerPause(1) @0x3a25c, GameFrame_TimerPause(1) @0x430c0,
 *     and tail-calls GameMenu_OnMsgOpen(-1) @0x49ff4.
 *   - EventMgr_drawSelect @0x3d8fc (0x3da94..0x3daa4 -> 0x3dc54..0x3dc5c):
 *     sees STimer paused != 0 inside that same entered EventMgr_Render and
 *     immediately calls EventMgr_STimerPause(0), leaving the choice deadline
 *     running throughout notebook dwell until the returned choice Render commits.
 *     Keyboard CLR / '7' / '9' enters no old EventMgr_Render, so STimer stays paused.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { loadRoP2Scenario, backgroundName, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint, rop2MiniGameProcessFrame } from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { rop2BrowserKeyIntent } from '../src/ui/rop2/keys.js';
import {
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function extractDeclarations(src, names) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(names);
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) {
    if (!found.has(name)) throw new Error(`missing function ${name} in src/app.js`);
  }
  return found;
}

function extractNotebookKeyListener(src) {
  const marker = 'rop2MenuKeyConsumed = true;';
  const at = src.indexOf(marker);
  assert.ok(at >= 0, 'notebook key listener not found');
  const addEvt = src.lastIndexOf("document.addEventListener('keydown'", at);
  const arrow = src.indexOf('(event) => {', addEvt);
  let depth = 0;
  for (let i = src.indexOf('{', arrow); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(arrow, i + 1);
    }
  }
  throw new Error('notebook key listener is not closed');
}

const flushMicrotasks = async () => {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
};

function createChoiceNotebookHarness({ startClock = 95000 } = {}) {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'maps.json'), 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const manifest = loadManifest(manifestJson, 'assets2/');
  const imageDimensions = new Map();
  for (const room of scenario.byRoom.values()) {
    const rec = manifest.recordByName.get(backgroundName(room.imageId));
    const img = rec ? manifest.imageById.get((rec.imageIds ?? [])[0]) : null;
    if (img) imageDimensions.set(room.imageId, { w: img.width, h: img.height });
  }
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s,
    id: s.sceneId,
    conditions: s.conditions,
    functions: s.functions,
    strings: s.strings,
  }));

  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(2);

  // Reach shipped SCR_M_02 F25+79 (op65 [15, 104, 105, 106, 0, 1]) via shipped F21+54 item 9 and C7.
  const fn25Chunk = scenario.byScene.get(2).functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65);
  assert.deepEqual(Array.from(choiceSite?.operands ?? []), [15, 104, 105, 106, 0, 1]);

  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  session.execute({ id: 21, pc: 0 }, { opcode: 31, operands: [9], offset: 54 });
  if (session.wait === 'popup') session.dismissPopup();
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 500) {
    guard += 1;
    session.tick(50);
  }
  const slot9 = session.game.itemSlots.indexOf(9);
  assert.ok(slot9 >= 0);
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true);
  while (session.wait !== 'select' && guard < 700) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  assert.equal(session.select.bodyTextId, 104);
  assert.equal(session.select.timerTotalSec, 15);
  // Align fresh timer elapsed to 0 right before first host frame at 100000.
  session.select.timerElapsedMs = 0;
  session.select.timerPaused = false;
  session.select.displaySeconds = 15;

  let clock = startClock;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch, onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch) });
  const painted = [];

  const seamStart = appSrc.indexOf('// ---- select (op64/65) seam ----');
  const seamEnd = appSrc.indexOf('// ---- acquisition popup seam ----', seamStart);
  assert.ok(seamStart >= 0 && seamEnd > seamStart);

  const fnNames = [
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'openRoP2NativeMenu',
    'openRoP2ShortMenu',
    'openRoP2SelectMenuOverSelect',
    'rop2FoldSelectTimerWall',
    'routeRoP2LogicalTap',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2MenuTouchFrame',
    'rop2MenuRenderTailTouch',
    'drainRoP2MenuTapQueue',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'paintRoP2Overlays',
    'rop2RepaintNow',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ];
  const decls = extractDeclarations(appSrc, fnNames);

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    ensureDialogueArt: async () => {},
    paintDialogue: () => ({ drawn: 10, flag: 1, chrome: { owner: 'select' } }),
    renderRoom: async () => ({
      mapId: session.mapId,
      spritesDrawn: 0,
      partsDrawn: 0,
      bgW: 240,
      bgH: 300,
      mapDeleted: false,
      mapFade: null,
      camFx: null,
      fx: null,
      cellsAdvanced: 0,
    }),
  };

  let selectAdapter = null;
  const rop2Host = {
    audio: { noteGesture: () => {}, handle: () => {}, suspend: () => {}, resume: () => {} },
    saves: { saveProfile: () => {} },
    title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {}, status: () => ({ mounted: false }) },
    select: {
      mount: () => selectAdapter.mount(),
      tick: (dt) => selectAdapter.tick(dt),
      invalidate: () => selectAdapter.invalidate(),
      handlePointer: (x, y) => selectAdapter.handlePointer(x, y),
      handleKey: (k) => selectAdapter.handleKey(k),
      paint: () => {
        if (session.wait === 'select' && session.select) {
          painted.push({ owner: 'choice', at: clock, paused: session.select.timerPaused, elapsed: session.select.timerElapsedMs });
        }
      },
    },
    acquisition: { tick: () => {}, paint: () => {}, handlePointer: () => null },
    gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
    credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    String,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    document: { getElementById: () => null, addEventListener: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Session: {
      minigameCreateCtx: (slot) => session.minigameCreateCtx(slot),
      minigameResolve: (pack) => session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2BrowserKeyIntent,
    rop2InputLive: () => true,
    rop2MiniGameProcessFrame,
    applyPointer,
    miniKeyProcClearsLatch,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    rop2GameStarted: true,
    rop2SoftkeyStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: session.wait,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2PlaytimePaused: false,
    rop2GameplayResumeAt: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuKeyConsumed: false,
    rop2MenuTapDraining: false,
    rop2MenuTapQueue: [],
    rop2MenuLastResolvedCell: null,
    rop2MenuArt: {},
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 2, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '2:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2Hud: {
      eventZones: {
        left: { x0: 0, x1: 40, y0: 383, y1: 398 },
        right: { x0: 198, x1: 238, y0: 383, y1: 398 },
      },
    },
    hitTestRoP2IdleBottom: () => null,
    rop2Host,
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    syncRoP2MenuChrome: () => {},
    executeRoP2MenuIntent: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    ensureRoP2MiniArt: async () => ({ images: {}, banks: {}, sprites: {}, spriteImages: {}, texts: {}, font: null }),
    renderRoP2MenuFrame: async ({ scheduled = false } = {}) => {
      if (menu.isOpen()) {
        painted.push({ owner: 'menu', scheduled, at: clock, tab: menu.snapshot().tab });
      }
    },
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => {
      const p = sandbox.rop2RepaintChain.then(() => sandbox.rop2RepaintNow({ scheduled: false }));
      sandbox.rop2RepaintChain = p.catch(() => {});
      return p;
    },
    rop2RepaintScheduled: () => {
      const p = sandbox.rop2RepaintChain.then(() => sandbox.rop2RepaintNow({ scheduled: true }));
      sandbox.rop2RepaintChain = p.catch(() => {});
      return p;
    },
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PublishWaitState: (snap) => { canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle'; },
    publishRoP2BandAudit: () => {},
    paintRoP2MiniFrame: () => {},
    paintRoP2RoomTimerHud: () => {},
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    abortRoP2Minigame: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(
    `${fnNames.map((n) => decls.get(n)).join('\n\n')}
    this.selectSeam = { ${appSrc.slice(seamStart, seamEnd)} };
    this.menuKeyListener = ${extractNotebookKeyListener(appSrc)};`,
    sandbox,
  );

  selectAdapter = createRoP2SelectAdapter({
    canvas,
    publish: (k, v) => { canvas.dataset[k] = v; },
    session: sandbox.selectSeam,
  });
  selectAdapter.mount();

  return {
    session,
    menu,
    painted,
    sandbox,
    selectAdapter,
    setClock: (ms) => { clock = ms; },
    tapAt: async (ms, x, y) => {
      clock = ms;
      await sandbox.routeRoP2LogicalTap(x, y);
      await flushMicrotasks();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    choiceClrKeyAt: async (ms) => {
      clock = ms;
      selectAdapter.handleKey('Escape');
      await flushMicrotasks();
    },
    menuKeyAt: async (ms, key) => {
      clock = ms;
      sandbox.menuKeyListener({ key, preventDefault() {} });
      while (sandbox.rop2MenuTapQueue.length || sandbox.rop2MenuTapDraining) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppHide();
    },
    showAt: async (ms) => {
      clock = ms;
      sandbox.rop2OnAppShow();
      await sandbox.rop2FrameOwnerOnce(ms);
      await flushMicrotasks();
    },
  };
}

test('S10-04: ELF pins entered EventMgr_Render touch path and EventMgr_drawSelect STimerPause(0) resume', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  // EventMgr_Render @0x3fcb8..0x3fcc8 consumes touch and rejoins 0x3fb5c.
  assert.equal(blTarget(0x3fcb8), 0x5bf60, '0x3fcb8: bl MainFrame_isTouchState');
  assert.equal(blTarget(0x3fcc4), 0x39b04, '0x3fcc4: bl EventMgr_checkTouchPoint');
  assert.equal(u32(0x3fcc8), 0xeaffffa3, '0x3fcc8: b #0x3fb5c (rejoins entered EventMgr_Render)');
  // MenuFrame_selectClear @0x61cb4..0x61cb8 dispatches key -16.
  assert.equal(u32(0x61cb4), 0xe3e0000f, '0x61cb4: mvn r0, #0xf (-16)');
  assert.equal(blTarget(0x61cb8), 0x5b834, '0x61cb8: bl MainFrame_KeyPressed');
  // EventMgr_KeyPressed @0x3d44c..0x3d464 pauses STimer & chapter and tails GameMenu_OnMsgOpen(-1).
  assert.equal(blTarget(0x3d450), 0x3a25c, '0x3d450: bl EventMgr_STimerPause');
  assert.equal(blTarget(0x3d458), 0x430c0, '0x3d458: bl GameFrame_TimerPause');
  assert.equal(u32(0x3d464), 0xea0032e2, '0x3d464: b GameMenu_OnMsgOpen @0x49ff4');
  // EventMgr_drawSelect @0x3da9c..0x3daa4 -> 0x3dc54..0x3dc5c calls STimerPause(0).
  assert.equal(u32(0x3da9c), 0xe5d333b0, '0x3da9c: ldrb r3, [em, #0x3b0]');
  assert.equal(u32(0x3daa4), 0x1a00006a, '0x3daa4: bne #0x3dc54');
  assert.equal(u32(0x3dc54), 0xe3a00000, '0x3dc54: mov r0, #0');
  assert.equal(blTarget(0x3dc58), 0x3a25c, '0x3dc58: bl EventMgr_STimerPause');
});

test('S10-04: touch-opening the notebook over shipped SCR_M_02 F25+79 finishes the choice render, resumes STimer across 16s dwell, and commits on return', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);
  const h = createChoiceNotebookHarness({ startClock: 99950 });
  const { session, menu, painted } = h;

  // Arm pump at 99950 and run first choice frame at 100000 (reset elapsed & MainFrame[0] after anchor frame so 100000 matches fresh choice entry after initTextBox).
  await h.pumpAt(99950);
  await h.pumpAt(100000);
  session.gameFrameCount = 0;
  session.select.timerElapsedMs = 0;
  session.select.timerPaused = false;
  session.select.displaySeconds = 15;
  painted.length = 0;

  // Park CLR-zone touch (220, 380) and run the 100050 callback:
  // GameMenu is installed, YET the entered EventMgr_Render finishes painting the choice
  // and resumes STimer (paused === false, elapsed === 50).
  await h.tapAt(100010, 220, 380);
  assert.equal(menu.isOpen(), false, 'tap only parks _tPoint until next Render');

  await h.pumpAt(100050);
  assert.equal(menu.isOpen(), true, 'CLR touch callback installs GameMenu synchronously');
  assert.equal(
    painted.some((p) => p.owner === 'menu'),
    false,
    'GameMenu_Render does not run on the touch-opening callback',
  );
  assert.equal(
    painted.some((p) => p.owner === 'choice'),
    true,
    'the entered EventMgr_Render finishes painting the pending choice',
  );
  assert.equal(session.select.timerPaused, false, 'EventMgr_drawSelect @0x3dc54 resumes STimer on the entered render');
  assert.equal(session.select.timerElapsedMs, 50, 'the 50 ms frame up to STimerPause(1) is banked');

  // Next callback (100100) is the FIRST GameMenu_Render paint and accrues +50 ms to STimer.
  painted.length = 0;
  await h.pumpAt(100100);
  assert.equal(painted.some((p) => p.owner === 'menu'), true, 'GameMenu_Render first paints on the next frame');
  assert.equal(painted.some((p) => p.owner === 'choice'), false);
  assert.equal(session.select.timerElapsedMs, 100);

  // Browse notebook for 319 more frames (320 total menu frames = 16,000 ms, t = 116050):
  let t = 100100;
  for (let i = 0; i < 319; i += 1) {
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(t, 116050);
  assert.equal(session.select.timerElapsedMs, 16050, 'running STimer accrues all 16,000 ms of notebook dwell');
  assert.equal(session.select.confirmed, false, 'timeout does not commit while GameMenu owns Render');
  assert.equal(session.select.closePhase, 0);

  // Close the notebook with Escape and run the returned EventMgr_Render callback:
  await h.menuKeyAt(116050, 'Escape');
  assert.equal(menu.isOpen(), false);
  await h.pumpAt(116100);
  assert.equal(session.select.confirmed, true, 'returned EventMgr_Render -> drawSTimer commits timeout');
  assert.equal(session.select.confirmedIndex, 0, 'selected/default option is committed');
  assert.equal(session.select.closePhase, 2, 'timeout commit starts close fade at phase 2');
});

test('S10-04: a successful delayed menu-art load keeps the touch-opened notebook when its opening EventMgr render expires the choice', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);
  const h = createChoiceNotebookHarness({ startClock: 99950 });
  const { session, menu, painted } = h;

  await h.pumpAt(99950);
  await h.pumpAt(100000);
  session.select.timerElapsedMs = 0;
  session.select.timerPaused = false;
  session.select.displaySeconds = 15;
  for (let t = 100050; t <= 113950; t += 50) await h.pumpAt(t);
  assert.equal(session.select.timerElapsedMs, 13950, 'the live choice runs to 50 ms before its deadline');
  assert.equal(menu.isOpen(), false);

  // Menu art is still cold when the CLR touch lands: the touch-opening path
  // installs GameMenu and awaits the raster.
  let resolveArt;
  h.sandbox.rop2MenuArt = null;
  h.sandbox.ensureRoP2MenuArt = () => new Promise((resolve) => { resolveArt = resolve; });

  await h.tapAt(113960, 220, 380);
  assert.equal(menu.isOpen(), false, 'the tap only parks _tPoint until the next EventMgr render');
  // EventMgr_Render @0x3fcb8 consumes the CLR touch and rejoins the entered
  // render at 0x3fb5c; EventMgr_drawSTimer @0x3d728-@0x3d770 commits the
  // timeout at that render's tail. It never calls MainFrame_SetElementFunc
  // @0x5b980, so nBASE_Render stays GameMenu_Render @0x49918.
  await h.pumpAt(114030);
  assert.equal(menu.isOpen(), true, 'the entered EventMgr render installs and keeps GameMenu');
  assert.equal(session.select.confirmed, true, 'the entered render tail commits the expired choice');
  assert.notEqual(session.select.closePhase, 0, 'the committed answer starts its close fade');
  assert.equal(session.select.timerElapsedMs, 14030, 'the 80 ms up to the CLR touch is folded into STimer');

  // The raster arrives after the commit: it belongs to this same still-live
  // select occurrence, so it must not be treated as stale menu art.
  h.sandbox.rop2MenuArt = {};
  resolveArt({});
  for (let i = 0; i < 64; i += 1) await Promise.resolve();
  assert.equal(menu.isOpen(), true,
    'successful delayed art must keep the notebook installed after the opening-render timeout');
  assert.equal(session.select.confirmed, true);
  assert.notEqual(session.select.closePhase, 0);
  assert.equal(Boolean(h.sandbox.rop2.menuLoading), false, 'the menu-art load completes');

  // The installed notebook is the owner: its next frame paints GameMenu and
  // the confirmed select's close fade stays frozen under GameMenu_Render.
  const frozenPhase = session.select.closePhase;
  painted.length = 0;
  await h.pumpAt(114080);
  assert.equal(menu.isOpen(), true);
  assert.equal(painted.some((p) => p.owner === 'menu'), true, 'GameMenu_Render paints the retained notebook');
  assert.equal(session.select.closePhase, frozenPhase, 'the select fade does not step while GameMenu owns Render');

  // Closing the notebook hands the frame back to the EventMgr render, whose
  // drawSelect tail resumes the committed fade.
  await h.menuKeyAt(114080, 'Escape');
  assert.equal(menu.isOpen(), false);
  for (let t = 114130; t <= 114530; t += 50) await h.pumpAt(t);
  assert.equal(session.wait, 'select');
  assert.ok(session.select.closePhase > frozenPhase, 'the committed fade resumes under the returned EventMgr render');
});

test('S10-04: hide/show during a touch-opened choice notebook accrues hidden wall time; keyboard CLR leaves STimer paused', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);

  // 1) Touch-opened notebook + hide/show lifecycle gap:
  const ht = createChoiceNotebookHarness({ startClock: 99950 });
  await ht.pumpAt(99950);
  await ht.pumpAt(100000);
  ht.session.select.timerElapsedMs = 0;
  ht.session.select.timerPaused = false;
  await ht.tapAt(100010, 220, 380);
  await ht.pumpAt(100050); // opens menu by touch, STimer unpaused at 50 ms
  await ht.pumpAt(100100); // first menu frame -> 100 ms
  assert.equal(ht.session.select.timerElapsedMs, 100);
  ht.hideAt(100125); // +25 ms visible menu dwell
  await ht.showAt(105125); // +5000 ms hidden gap
  assert.equal(ht.session.select.timerElapsedMs, 5125, 'touch-opened choice notebook retains visible + hidden STimer time');

  // 2) Keyboard CLR control: pauses STimer at 50 ms and accrues 0 ms across 16s of notebook dwell:
  const hk = createChoiceNotebookHarness({ startClock: 99950 });
  await hk.pumpAt(99950);
  await hk.pumpAt(100000);
  hk.session.select.timerElapsedMs = 0;
  hk.session.select.timerPaused = false;
  hk.painted.length = 0;

  await hk.choiceClrKeyAt(100050);
  assert.equal(hk.menu.isOpen(), true);
  assert.equal(hk.session.select.timerPaused, true, 'keyboard CLR leaves STimer paused');
  assert.equal(hk.session.select.timerElapsedMs, 50, 'keyboard CLR folds 50 ms up to key instant');
  assert.equal(hk.painted.some((p) => p.owner === 'choice'), false, 'keyboard CLR enters no choice Render');

  let t = 100050;
  for (let i = 0; i < 320; i += 1) {
    t += 50;
    await hk.pumpAt(t);
  }
  assert.equal(hk.session.select.timerElapsedMs, 50, 'paused STimer accrues 0 ms across 320 notebook frames');

  await hk.menuKeyAt(t, 'Escape');
  await hk.pumpAt(t + 50);
  assert.equal(hk.session.select.timerPaused, false, 'returned choice frame lifts pause');
  assert.equal(hk.session.select.timerElapsedMs, 50, 'returned choice frame keeps 50 ms elapsed');
  assert.equal(hk.session.select.confirmed, false, 'choice remains unanswered after keyboard notebook dwell');
  assert.equal(hk.session.select.closePhase, 0);
});

test('S10-04-R3: a CLR touch pause charges the choice clock from the last accounted-through anchor, not the frame span', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);

  // EventMgr_STimerPause @0x3a25c:
  //   pause arm  @0x3a2a8-0x3a2cc: accum(em+0x3a8) := accum - anchor(em+0x3a0)
  //                                 + MC_knlCurrentTime (@0x79b6c, at 0x3a2b0)
  //   resume arm @0x3a298-0x3a2a0: anchor := MC_knlCurrentTime (@0x79b6c)
  // EventMgr_drawSTimer @0x3d77c-0x3d7c4 reads the same pair with a fresh
  // clock sample (@0x3d798) and shows limit - (accum + now - anchor); the
  // expiry commit at 0x3d728-0x3d770 tests that value and sets em+0x1c.
  // So every pause charges exactly "now - last accounted-through sample",
  // regardless of when the enclosing timerCB began.
  async function resumedMidFrame() {
    const h = createChoiceNotebookHarness({ startClock: 99950 });
    await h.pumpAt(99950);
    await h.pumpAt(100000);
    await h.choiceClrKeyAt(100010); // keyboard CLR pauses; fold = 10 ms
    assert.equal(h.menu.isOpen(), true);
    assert.equal(h.session.select.timerPaused, true);
    await h.menuKeyAt(100025, 'Escape');
    assert.equal(h.menu.isOpen(), false);
    const wall = h.sandbox.Date.now;
    let samples = 0;
    // S18-R4-06: native timerLoop admission sample @0x80a6c and timerCB sample
    // @0x68c68 both read 100050; drawSTimer sample lands at wall 100075.
    h.sandbox.Date.now = () => (samples++ <= 1 ? 100050 : 100075);
    await h.pumpAt(100050);
    h.sandbox.Date.now = wall;
    assert.equal(h.sandbox.rop2.selectClockSampleAt, 100075, 'accounted-through anchor = the resume sample');
    assert.equal(h.session._selectMidFrameOffsetMs, 25, 'resume offset kept until it is charged');
    return h;
  }

  // (1) CLR touch on callback @100100: native pauses at 100100 with the
  // anchor at 100075, so exactly 25 ms are banked (not the 50 ms callback span).
  const touch = await resumedMidFrame();
  const touchBefore = touch.session.select.timerElapsedMs;
  await touch.tapAt(100080, 220, 380); // park the CLR-zone touch
  await touch.pumpAt(100100);
  assert.equal(touch.session.select.timerElapsedMs - touchBefore, 25,
    'EventMgr_STimerPause @0x3a2b0-0x3a2cc banks now(100100) - anchor(100075)');
  assert.equal(touch.session.select.timerPaused, false, 'the entered EventMgr render resumes STimer (@0x3dc58)');
  assert.equal(touch.menu.isOpen(), true);

  // (2) Control without a touch: the ordinary draw charges the same 25 ms.
  const control = await resumedMidFrame();
  const controlBefore = control.session.select.timerElapsedMs;
  await control.pumpAt(100100);
  assert.equal(control.session.select.timerElapsedMs - controlBefore, 25);

  // (3) Control keyboard CLR: the key arm already banks the same 25 ms.
  const keyboard = await resumedMidFrame();
  const keyBefore = keyboard.session.select.timerElapsedMs;
  await keyboard.choiceClrKeyAt(100100);
  assert.equal(keyboard.session.select.timerElapsedMs - keyBefore, 25);

  // (4) Work done earlier in the callback belongs to the pause instant too:
  // 25 ms of deferred-input work before EventMgr_checkTouchPoint
  // (@0x3fcb4-@0x3fcb8) moves the native clock read to 100075, so the pause
  // banks 100075 - 100000 = 75 ms, not the 50 ms frame head-to-head span.
  const cost = createChoiceNotebookHarness({ startClock: 99950 });
  await cost.pumpAt(99950);
  await cost.pumpAt(100000);
  const costBefore = cost.session.select.timerElapsedMs;
  await cost.tapAt(100010, 220, 380);
  cost.sandbox.rop2FlushDeferredInputs = () => cost.setClock(100075);
  await cost.pumpAt(100050);
  assert.equal(cost.session.select.timerElapsedMs - costBefore, 75,
    'the current callback work before the touch is charged to STimerPause');
  delete cost.sandbox.rop2FlushDeferredInputs;

  // (5) A running frame banks its own drawSTimer render sample (@0x3d798):
  // 15 ms of Process work before the render puts the accounted-through anchor
  // at 100065, so a CLR touch on the next callback (@100100) banks 35 ms,
  // never the whole 50 ms head span nor the 15 ms sample again.
  const render = createChoiceNotebookHarness({ startClock: 99950 });
  await render.pumpAt(99950);
  await render.pumpAt(100000);
  const renderWall = render.sandbox.Date.now;
  let renderSamples = 0;
  // S18-R4-06: admission @0x80a6c and timerCB @0x68c68 sample 100050; drawSTimer sample lands at 100065.
  render.sandbox.Date.now = () => (renderSamples++ <= 1 ? 100050 : 100065);
  await render.pumpAt(100050);
  render.sandbox.Date.now = renderWall;
  assert.equal(render.sandbox.rop2.selectClockSampleAt, 100065, 'drawSTimer sample @0x3d798 is the accounted-through anchor');
  const renderBefore = render.session.select.timerElapsedMs;
  await render.tapAt(100070, 220, 380);
  await render.pumpAt(100100);
  assert.equal(render.session.select.timerElapsedMs - renderBefore, 35,
    'the pause charges 100100 - 100065, never the already-charged render sample');

  // (6) Player-visible consequence on shipped SCR_M_02 F25+79 (op65
  // [15,104,105,106,0,1]): after the touch notebook runs to wall 114000 the
  // native value is 13985 ms (display 01, still open); the port must not
  // auto-answer the choice before the APK does.
  await touch.pumpAt(113950);
  await touch.menuKeyAt(113975, 'Escape');
  await touch.pumpAt(114000);
  assert.equal(touch.session.select?.timerElapsedMs, 13985, 'native accum at the 114000 draw');
  assert.equal(touch.session.select?.displaySeconds, 1, 'EventMgr_drawSTimer still draws 01');
  assert.equal(touch.session.select?.confirmed, false, 'APK keeps the choice open at 13985 ms');

  // ...and the cost timeline, where native already crossed the 14 s commit
  // edge, must commit at the same draw (14010 ms -> display 00).
  await cost.pumpAt(113910);
  await cost.menuKeyAt(113920, 'Escape');
  await cost.pumpAt(113960);
  assert.equal(cost.session.select?.timerElapsedMs, 14010, 'native accum at the 113960 draw');
  assert.equal(cost.session.select?.confirmed, true, 'APK commits the choice at 14010 ms');
});
