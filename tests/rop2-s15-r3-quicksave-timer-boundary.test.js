/** Surface S15 (round 3) — S15-01: world quick save opened on a room timer
 *  alarm or expiry boundary must dispatch the room timer event on its first
 *  QuikSave_Render before any at/ia checkpoint write.
 *
 *  Native proof (libroomofprey2.arm32):
 *   - GameFrame_KeyProc @0x44d3c ('0' arm @0x44f68..0x44f7c, also reached via
 *     GameFrame_selectQuickMenu cell 4 @0x42d9c): calls GameFrame_TimerPause(1)
 *     @0x430c0 (folding now - start into G[0x20] elapsed @0x43100..0x4311c),
 *     GameFrame_PlaytimePause(1) @0x42f98, and QuikSave_OnMsgOpen(0) @0x45b08
 *     (_saveStep = 3 @0x45b20..0x45b28, MainFrame_ElementAt(..., QuikSave_Render, ...)).
 *   - QuikSave_Render @0x465e4: calls SysMenu_ProcessSave @0x465f0 -> @0x46514
 *     FIRST (step 3 -> 2 @0x465ac..0x465b4 with no GameData_SaveGame write), and
 *     for mode 0 (_iMiniMapMot == 0 @0x46600..0x46608) calls GameFrame_Render
 *     @0x46674 -> @0x45850, which calls GameFrame_drawTimer(0) @0x45880 -> @0x45108.
 *     After that call returns, 0x46678 branches unconditionally back to
 *     0x46614: the same render paints MenuFrame_drawPopupFrame_XYWH(0,177,240,40)
 *     @0x46648 and the 저장중 message @0x46650 even when the timer dispatch
 *     already installed EventMgr in MainFrame. EventMgr_Render paints the next
 *     scheduled frame only.
 *   - GameFrame_drawTimer @0x45108: paused branch @0x45124..0x4513c loads
 *     accumulated G[0x20] without resampling MC_knlCurrentTime (@0x457f8), tests
 *     strict alarm `remainMs < tickAlarmMinutes * 60000` (@0x4574c..0x457bc,
 *     equality skips at `bls #0x457c0` @0x45788) and unsigned `elapsedMs >= limitMs`
 *     expiry (@0x457c0..0x45834: sets event bit 44 @0x457dc, TimerOff @0x457e0,
 *     tail-calls EventMgr_checkAndDoEvent(-1, 13) @0x457f4).
 *   - EventMgr_checkAndDoEvent @0x3f938: runs EventMgr_checkEvent @0x3f95c and
 *     EventMgr_tickEvent @0x3f96c, then EventMgr_OnMsgEvent @0x3f980 -> @0x39b9c,
 *     replacing QuikSave_Render with EventMgr_Render (@0x39bec) before Frame 2's
 *     2 -> 1 GameData_SaveGame (@0x4659c -> @0x41750) can execute.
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
import { loadRoP2Scenario, backgroundName } from '../src/game/rop2/scenario.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { loadManifest } from '../src/resources/assets.js';
import { ROP2_PACK } from '../src/game/registry.js';
import {
  decodeRunSave,
  encodeRunSave,
  encodeItemSave,
} from '../src/game/rop2/saves.js';
import {
  createRoP2SavesAdapter,
  projectRoP2RunRecord,
} from '../src/ui/rop2/host/saves.js';
import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { ROP2_SAVE_POPUP } from '../src/render/rop2/secondary.js';
import {
  ROP2_NOKEY,
  ROP2_KEY,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  ROP2_GF_DEFERRED_KEYS,
  createRoP2KeyLatch,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyGate,
  rop2GameFrameKeyProcTail,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
} from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
} from '../src/game/rop2/cadence.js';
import {
  ROP2_HUD_DESCRIPTOR,
  hitTestRoP2IdleBottom,
} from '../src/render/native-hud.js';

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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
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

const toHex = (bytes) => [...bytes].map((x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (hex) => Uint8Array.from(hex.match(/../g), (h) => Number.parseInt(h, 16));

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
  walk(ast);
  for (const name of names) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  return found;
}

function drainSessionToIdle(session, maxSteps = 2000) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard++ < maxSteps) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

/** Reach scene 24 or scene 26 through actual shipped script transitions:
 *  scene 24 entry (op28(10) -> 600000 ms, op29(8, 18) -> 8-min alarm)
 *  -> alarm (-1, 18) fn 41 -> scene 25 (op29(3, 18) -> 3-min alarm)
 *  -> alarm (-1, 18) -> scene 26 (alarms disarmed, 600000 ms clock retained). */
function reachShippedTimerScene(targetMapId) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(24);
  drainSessionToIdle(session);
  assert.equal(session.mapId, 24);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.tickAlarmMinutes, 8);
  assert.equal(session.game.timer2.tickAlarmEventId, 18);
  if (targetMapId === 24) return session;

  session.tick(120001);
  assert.equal(session.wait, 'screenFx', 'scene 24 alarm (-1, 18) enters fn 41 fade');
  drainSessionToIdle(session);
  assert.equal(session.mapId, 25);
  assert.equal(session.game.timer2.tickAlarmMinutes, 3);
  assert.equal(session.game.timer2.tickAlarmEventId, 18);
  session.pauseGameTimer(false);
  if (targetMapId === 25) return session;

  session.tick(300000); // 120001 + 300000 = 420001 -> remain 179999 < 180000
  assert.equal(session.wait, 'screenFx', 'scene 25 alarm (-1, 18) enters transition fade');
  drainSessionToIdle(session);
  assert.equal(session.mapId, 26);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.tickAlarmMinutes, -1);
  assert.equal(session.game.timer2.tickAlarmEventId, -1);
  session.pauseGameTimer(false);
  return session;
}

const HOST_FN_NAMES = [
  'rop2PublishWaitState',
  'rop2GameFrameOwnsKeys',
  'rop2PollRoomTimerAfterInput',
  'rop2GameFrameKeyProcFrame',
  'rop2GameFrameKeyArm',
  'rop2WorldTouchFrame',
  'rop2WorldTouchFrameHead',
  'publishRoP2SavePopup',
  'rop2WorldQuikSave',
  'rop2WorldSaveAdvance',
  'rop2WorldSaveModalInput',
  'rop2GameSlice',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function createProductionSliceHarness(session, { initialClock = 50000 } = {}) {
  let clock = initialClock;
  const store = new Map();
  const writeLog = [];
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      const s = String(v);
      store.set(k, s);
      writeLog.push({ key: k, value: s });
    },
    removeItem: (k) => { store.delete(k); },
  };
  const saves = createRoP2SavesAdapter({
    storage,
    session: {
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveGameState: () => session.game,
      saveItemState: () => ({ itemSlots: session.game.itemSlots, collSwitch: session.game.collSwitch }),
      saveProfileState: () => ({
        options: session.profile?.options ?? [1, 1, 1, 4, 0, 1, 0],
        endings: session.profile?.endings ?? [0, 0, 0, 0],
        smsAgreeCount: 0,
      }),
    },
    publish: () => {},
  });
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    content,
    lastClockSampleAt: 0,
    lastSliceMs: 50,
    playtimePaused: false,
    gameplayResumeAt: 0,
    menuLoading: null,
    menuLoadSeq: 0,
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
    noteGameFrameSetElement: () => {},
    syncSceneFromVm: () => {},
  };
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_DIR: { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 },
    ROP2_GF_DEFERRED_KEYS,
    rop2KeyIntent,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyGate,
    rop2GameFrameKeyProcTail,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    hitTestRoP2IdleBottom,
    rop2SituOn: () => false,
    handleRoP2WorldTap: () => 'world:miss',
    rop2WorldCameraState: () => 0,
    rop2IdleCursorStep: () => 'spent',
    rop2IdlePressOk: () => Promise.resolve('ok'),
    rop2IdleCursorReset: () => 'spent',
    rop2OpenQuickMenu: () => 'spent',
    rop2IdleSituEvent: () => Promise.resolve('spent'),
    openRoP2NativeMenu: () => Promise.resolve(false),
    openRoP2ShortMenu: () => Promise.resolve('spent'),
    saveFlowSelect,
    saveFlowTick,
    saveFlowGate,
    ROP2_SAVE_POPUP,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    rop2EventTouchFrameHead: () => {},
    rop2SaveTouchFrameHead: () => {},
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
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    paintRoP2Overlays: () => {},
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    runDigest: () => ({ mapId: session.mapId }),
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2EventReturnFrame: false,
    rop2WorldOkDue: false,
    rop2WorldNav: {
      mapId: session.mapId,
      cursor: { x: 120, y: 120, type: 0 },
      camera: { x: 0, y: 0 },
      hover: null,
      view: { showY: 36 },
    },
    rop2WorldNavPublished: `${session.mapId}:120:120:0:0`,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2CollSaveJustSaved: false,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      saves,
      title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  const slice = async (dtMs = 50, extraWallBeforeAdvanceMs = 0) => {
    clock += dtMs;
    if (extraWallBeforeAdvanceMs > 0) {
      // Optionally advance wall Date.now() during slice to verify paused clocks
      // never resample MC_knlCurrentTime (@0x45124..0x4513c vs @0x457f8).
      const origSaveAdvance = sandbox.rop2WorldSaveAdvance;
      sandbox.rop2WorldSaveAdvance = () => {
        clock += extraWallBeforeAdvanceMs;
        return origSaveAdvance();
      };
      try {
        sandbox.rop2GameSlice(dtMs);
      } finally {
        sandbox.rop2WorldSaveAdvance = origSaveAdvance;
      }
    } else {
      sandbox.rop2GameSlice(dtMs);
    }
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
  };

  return {
    sandbox,
    canvas,
    keyLatch,
    saves,
    store,
    writeLog,
    pressKey0: () => {
      assert.equal(rop2GameFrameKeyPressed(keyLatch, 0x30, clock, clock), true, "GameFrame_KeyPressed('0') latches 0x30");
    },
    tapQuickSaveIcon: () => {
      // Bottom quick-menu cell 4 ('0' save icon, GameFrame_selectQuickMenu @0x42d9c):
      const cell0 = ROP2_HUD_DESCRIPTOR.idleZones.find((c) => String(c.key) === '0');
      assert.ok(cell0, "idle quick-menu zone for key '0' exists");
      const cx = Math.floor((cell0.x0 + cell0.x1) / 2);
      const cy = Math.floor((cell0.y0 + cell0.y1) / 2);
      assert.equal(rop2SetTouchPoint(keyLatch, cx, cy), true, 'MainFrame_setTouchPoint parks quick-save icon tap');
    },
    slice,
  };
}

/* -------------------------------------------------------------------------
 * 1. Native ARM32 instruction pins
 * ------------------------------------------------------------------------- */
test('S15-01 native ARM32 words: KeyProc pauses before QuikSave(0), QuikSave_Render steps 3->2 before GameFrame_Render->drawTimer(0), and paused drawTimer tests strict alarm and >= expiry', () => {
  // GameFrame_KeyProc '0' arm @0x44f68..0x44f7c:
  assert.equal(u32(0x44f68), 0xe3a00001, 'mov r0, #1 @0x44f68');
  assert.equal(u32(0x44f6c), 0xebfff853, 'bl GameFrame_TimerPause @0x44f6c');
  assert.equal(u32(0x44f74), 0xebfff807, 'bl GameFrame_PlaytimePause @0x44f74');
  assert.equal(u32(0x44f78), 0xe3a00000, 'mov r0, #0 @0x44f78');
  assert.equal(u32(0x44f7c), 0xeb0002e1, 'bl QuikSave_OnMsgOpen @0x44f7c');

  // QuikSave_Render @0x465e4: SysMenu_ProcessSave @0x465f0 FIRST, then GameFrame_Render @0x46674:
  assert.equal(u32(0x465f0), 0xebffffc7, 'bl SysMenu_ProcessSave @0x465f0');
  assert.equal(u32(0x46604), 0xe3530000, 'cmp r3, #0 (_iMiniMapMot == 0) @0x46604');
  assert.equal(u32(0x46608), 0x0a000019, 'beq #0x46674 @0x46608');
  assert.equal(u32(0x46674), 0xebfffc75, 'bl GameFrame_Render @0x46674');

  // SysMenu_ProcessSave @0x46514: step 3 -> 2 returns with no GameData_SaveGame write:
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac');
  assert.equal(u32(0x465b0), 0xe5c23000, 'strb r3, [r2] @0x465b0');
  assert.equal(u32(0x465b4), 0xe8bd8070, 'pop {r4, r5, r6, pc} @0x465b4');

  // GameFrame_Render @0x45850 -> GameFrame_drawTimer(0) @0x45880:
  assert.equal(u32(0x4587c), 0xe3a00000, 'mov r0, #0 @0x4587c');
  assert.equal(u32(0x45880), 0xebfffe20, 'bl GameFrame_drawTimer @0x45880');

  // GameFrame_drawTimer @0x45108: paused branch @0x45124..0x4513c loads G[0x20] directly:
  assert.equal(u32(0x45124), 0xe5d43028, 'ldrb r3, [r4, #0x28] (paused) @0x45124');
  assert.equal(u32(0x45134), 0x0a0001af, 'beq #0x457f8 (running arm only) @0x45134');
  assert.equal(u32(0x45138), 0xe1c402d0, 'ldrd r0, r1, [r4, #0x20] (paused elapsed) @0x45138');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 (strict alarm < skips equality) @0x45788');
  assert.equal(u32(0x457dc), 0xebfff10c, 'bl GameData_setSwitchEvent(0x2c, 1) @0x457dc');
  assert.equal(u32(0x457e0), 0xebfff68f, 'bl GameFrame_TimerOff @0x457e0');
  assert.equal(u32(0x457f4), 0xeaffe84f, 'b EventMgr_checkAndDoEvent(-1, 13) @0x457f4');

  // EventMgr_checkAndDoEvent @0x3f938 -> EventMgr_OnMsgEvent @0x3f980:
  assert.equal(u32(0x3f95c), 0xebffff91, 'bl EventMgr_checkEvent @0x3f95c');
  assert.equal(u32(0x3f96c), 0xeb000024, 'bl EventMgr_tickEvent @0x3f96c');
  assert.equal(u32(0x3f980), 0xebffe885, 'bl EventMgr_OnMsgEvent @0x3f980');
});

/* -------------------------------------------------------------------------
 * 2. Six alarm / expiry boundary & control cases on shipped scenes 24 & 26
 * ------------------------------------------------------------------------- */
test('S15-01 scene 24 alarm boundary (elapsed 120001, 8-min alarm): quick save dispatches (-1, 18) on Frame 1 and writes zero checkpoints on Frame 2', async () => {
  for (const trigger of ['key', 'touch']) {
    const session = reachShippedTimerScene(24);
    session.game.timer2.elapsedMs = 119951;
    const h = createProductionSliceHarness(session);

    if (trigger === 'key') h.pressKey0();
    else h.tapQuickSaveIcon();

    // Frame 1: +50 ms -> elapsed 120001 (remain 479999 < 480000).
    // KeyProc pauses clock & opens QuikSave(0) (step 3); QuikSave_Render steps 3->2
    // with zero writes, then GameFrame_Render -> drawTimer(0) fires (-1, 18) and
    // transfers MainFrame ownership to EventMgr.
    await h.slice(50);
    assert.equal(session.game.timer2.elapsedMs, 120001, `${trigger}: folded 50 ms before TimerPause(1)`);
    assert.equal(session.game.timer2.paused, true, `${trigger}: chapter timer paused`);
    assert.equal(session.game.timer2.tickAlarmMinutes, -1, `${trigger}: alarm minutes disarmed`);
    assert.equal(session.game.timer2.tickAlarmEventId, -1, `${trigger}: alarm event disarmed`);
    assert.equal(session.wait, 'screenFx', `${trigger}: alarm (-1, 18) fn 41 entered screenFx on Frame 1`);
    assert.equal(h.canvas.dataset.rop2State, 'wait:screenFx', `${trigger}: EventMgr owns host surface`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 0, `${trigger}: QuikSave relinquished ownership`);
    // QuikSave_Render @0x46614..0x46650 returns from GameFrame_Render
    // @0x46678 and still paints the saving banner/message on this frame; only
    // the NEXT ProcessSave frame step drops it (and never writes).
    assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', `${trigger}: the trigger frame still holds the popup`);
    const triggerPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
    assert.equal(triggerPopup.step, 2, `${trigger}: the trigger frame's popup is still step 2`);
    assert.equal(triggerPopup.text, '저장중', `${trigger}: the trigger frame still paints 저장중`);
    assert.equal(h.writeLog.length, 0, `${trigger}: zero at/ia writes on Frame 1`);

    // Frame 2: EventMgr owns the frame; ProcessSave 2->1 write MUST NOT run.
    // The next ProcessSave frame step clears the held popup.
    await h.slice(50);
    assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', `${trigger}: the next frame drops the held popup`);
    assert.equal(h.writeLog.length, 0, `${trigger}: zero at/ia writes on Frame 2`);
    assert.equal(h.store.size, 0, `${trigger}: no checkpoint written to storage`);
  }
});

test('S15-01 scene 24 alarm controls (elapsed 120000 equality & 119999 before alarm): quick save does NOT fire alarm and writes checkpoint on Frame 2', async () => {
  for (const [startMs, targetMs, label] of [
    [119950, 120000, 'equality remain=480000 (bls @0x45788 skips)'],
    [119949, 119999, '1 ms before alarm remain=480001'],
  ]) {
    const session = reachShippedTimerScene(24);
    session.game.timer2.elapsedMs = startMs;
    const h = createProductionSliceHarness(session);

    h.pressKey0();
    await h.slice(50); // Frame 1: 3 -> 2
    assert.equal(session.game.timer2.elapsedMs, targetMs, label);
    assert.equal(session.wait, null, `${label}: room stays idle`);
    assert.equal(session.game.timer2.tickAlarmMinutes, 8, `${label}: 8-min alarm stays armed`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 2, `${label}: saving step 2 stands`);
    assert.equal(h.writeLog.length, 0, `${label}: no write on Frame 1`);

    await h.slice(50); // Frame 2: 2 -> 1 + GameData_SaveGame(0)
    assert.equal(h.sandbox.rop2WorldSaveStep, 1, `${label}: reaches completed step 1`);
    assert.equal(h.writeLog.length, 1, `${label}: writes at+ia checkpoint on Frame 2`);
    const saved = JSON.parse(h.store.get(h.saves.envelopeKeys.runKey));
    const dec = decodeRunSave(fromHex(saved.at));
    assert.equal(dec.mapId, 24, `${label}: saved scene 24`);
    assert.equal(dec.timerRemainingMs, 600000 - targetMs, `${label}: saved exact remaining ms`);
    assert.equal(dec.timerTickTime, 8, `${label}: saved armed 8-min alarm`);
  }
});

test('S15-01 scene 26 expiry boundaries (elapsed 600000 equality & 600050 past deadline): quick save dispatches (-1, 13) on Frame 1 and preserves prior checkpoint', async () => {
  for (const [startMs, sliceMs, label] of [
    [599950, 50, 'exact deadline elapsed=600000'],
    [599950, 100, 'past deadline elapsed=600050'],
  ]) {
    const session = reachShippedTimerScene(26);
    // Seed a valid earlier checkpoint (180000 ms remaining) in storage:
    session.game.timer2.elapsedMs = 420000;
    const h = createProductionSliceHarness(session);
    assert.equal(h.saves.saveRun(), true, 'seed prior checkpoint');
    assert.equal(h.writeLog.length, 1);
    const priorEnvelope = h.store.get(h.saves.envelopeKeys.runKey);

    // Advance to just before deadline and open world quick save across zero:
    session.game.timer2.elapsedMs = startMs;
    h.pressKey0();
    await h.slice(sliceMs); // Frame 1: crosses to 600000 / 600050

    const bit44 = Boolean(((session.game.eventBytes?.[5] ?? 0) >> 4) & 1);
    assert.equal(bit44, true, `${label}: expiry sets switch event bit 44 (@0x457dc)`);
    assert.equal(session.game.timer2.limitMs, 0, `${label}: GameFrame_TimerOff zeroes limitMs (@0x457e0)`);
    assert.equal(session.wait, 'screenFx', `${label}: scene 26 condition 13 fn 35 entered screenFx on Frame 1`);
    assert.equal(h.canvas.dataset.rop2State, 'wait:screenFx', `${label}: EventMgr owns host surface`);
    assert.equal(h.sandbox.rop2WorldSaveStep, 0, `${label}: QuikSave relinquished ownership`);
    // The expiry dispatch happens inside GameFrame_Render (drawTimer
    // @0x457f4 -> checkAndDoEvent); QuikSave_Render still paints the held
    // 저장중 popup on this frame (@0x46614..0x46650) before EventMgr renders.
    assert.notEqual(h.canvas.dataset.rop2WorldSave, 'idle', `${label}: the trigger frame still holds the popup`);
    const triggerPopup = JSON.parse(h.canvas.dataset.rop2WorldSave);
    assert.equal(triggerPopup.step, 2, `${label}: the trigger frame's popup is still step 2`);
    assert.equal(triggerPopup.text, '저장중', `${label}: the trigger frame still paints 저장중`);
    assert.equal(h.writeLog.length, 1, `${label}: no checkpoint write on Frame 1`);

    await h.slice(50); // Frame 2: EventMgr ticks timeout script; no 2->1 save write
    assert.equal(h.canvas.dataset.rop2WorldSave, 'idle', `${label}: the next frame drops the held popup`);
    assert.equal(h.writeLog.length, 1, `${label}: no checkpoint write on Frame 2`);
    assert.equal(h.store.get(h.saves.envelopeKeys.runKey), priorEnvelope,
      `${label}: prior checkpoint is NOT overwritten with zero remaining time`);
  }
});

test('S15-01 scene 26 1ms-before-deadline control (elapsed 599999): paused drawTimer ignores live wall drift and writes 1ms checkpoint on Frame 2', async () => {
  const session = reachShippedTimerScene(26);
  session.game.timer2.elapsedMs = 599949;
  const h = createProductionSliceHarness(session);

  h.pressKey0();
  // Advance wall clock by an extra +25 ms before rop2WorldSaveAdvance runs:
  // native paused branch @0x45124..0x4513c uses G[0x20] = 599999 directly and
  // NEVER calls MC_knlCurrentTime (@0x457f8), so 599999 < 600000 must NOT expire.
  await h.slice(50, 25);
  assert.equal(session.game.timer2.elapsedMs, 599999);
  assert.equal(session.game.timer2.limitMs, 600000, '1 ms remaining does not expire despite wall drift while paused');
  assert.equal(session.wait, null, 'room stays idle');
  assert.equal(h.sandbox.rop2WorldSaveStep, 2, 'saving step 2 stands');
  assert.equal(h.writeLog.length, 0, 'no write on Frame 1');

  await h.slice(50, 25); // Frame 2: 2 -> 1 + GameData_SaveGame(0)
  assert.equal(h.sandbox.rop2WorldSaveStep, 1, 'completed step 1');
  assert.equal(h.writeLog.length, 1, 'writes checkpoint on Frame 2');
  const saved = JSON.parse(h.store.get(h.saves.envelopeKeys.runKey));
  const dec = decodeRunSave(fromHex(saved.at));
  assert.equal(dec.mapId, 26);
  assert.equal(dec.timerRemainingMs, 1, 'checkpoint records 1 ms remaining');
});

/* -------------------------------------------------------------------------
 * 3. Full ?game=2 app.js boot + Continue integration test
 * ------------------------------------------------------------------------- */
class FakeContext {
  constructor() {
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  save() {}
  restore() {}
  beginPath() {}
  rect() {}
  clip() {}
  translate() {}
  scale() {}
  arc() {}
  fill() {}
  strokeRect() {}
  fillRect() {}
  drawImage() {}
  fillText() {}
  putImageData() {}
  getImageData(_x, _y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.hidden = id === 'rop2-notebook-panel';
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.dataset = {};
  }
  setAttribute() {}
  getAttribute() { return null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
    }
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.context2d = new FakeContext();
    this.context2d.canvas = this;
  }
  getContext() { return this.context2d; }
}

/** Boot the production ?game=2 app from a seeded Continue checkpoint and drive
 *  the title / start / continue / confirm flow to the first room-idle frame.
 *  `store` must already hold the encoded run + profile records. */
async function bootContinueApp({ tag, store }) {
  const runKey = `${ROP2_PACK.storage.savePrefix}at`;
  const writes = { run: 0 };
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (elTag) => (elTag === 'canvas' ? new FakeCanvas() : new FakeElement(elTag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve(), dataset: {}, setAttribute() {} },
  };
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => {
      if (k === runKey) writes.run += 1;
      store.set(k, String(v));
    },
    removeItem: (k) => { store.delete(k); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 240; this.height = 400; this.onload = null; this.onerror = null; }
    set src(_v) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };

  let now = 1000;
  const origDateNow = Date.now;
  Date.now = () => now;
  const pump = async (n, stepMs = 50) => {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += stepMs;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  };
  const sendKey = (k, { release = true } = {}) => {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    if (release) {
      for (const fn of docListeners.get('keyup') ?? []) fn(ev);
    }
  };
  const restore = () => {
    rafCallbacks.length = 0;
    Date.now = origDateNow;
  };

  try {
    await import(`../src/app.js?case=${encodeURIComponent(tag)}`);
    await pump(130, 50);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      sendKey('Enter');
      await pump(5, 50);
    }
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu', 'reached title menu');
    sendKey('Enter'); // Start
    for (let i = 0; i < 20 && canvas.dataset.rop2TitlePhase !== 'start'; i += 1) await pump(1, 50);
    sendKey('Enter'); // Continue (default row when save exists)
    for (let i = 0; i < 20 && canvas.dataset.rop2TitlePhase !== 'confirm'; i += 1) await pump(1, 50);
    sendKey('Enter'); // Confirm Yes

    // Drain the entry fade until the first room-idle frame:
    for (let i = 0; i < 200 && canvas.dataset.rop2State !== 'idle'; i += 1) {
      await pump(1, 50);
    }
    assert.equal(canvas.dataset.rop2State, 'idle', 'Continue reached the first room-idle frame');
  } catch (error) {
    restore();
    throw error;
  }
  return { canvas, store, writes, pump, sendKey, runKey, restore };
}

function seedContinueStore({ seed, elapsedMs, runKey, profileKey }) {
  seed.game.timer2.elapsedMs = elapsedMs;
  const store = new Map();
  store.set(runKey, JSON.stringify({
    format: 'roomofprey2-native-save-v1',
    version: 1,
    at: toHex(encodeRunSave(projectRoP2RunRecord(seed))),
    ia: toHex(encodeItemSave({ itemSlots: seed.game.itemSlots, collSwitch: seed.game.collSwitch })),
  }));
  store.set(profileKey, JSON.stringify({
    format: ROP2_PACK.storage.profileFormat,
    version: 1,
    options: [1, 1, 1, 4, 0, 1, 0],
    endings: [0, 0, 0, 0],
  }));
  return store;
}

test('S15-01 full app.js ?game=2 Continue integration: pressing 0 on the final 50ms of scene 26 dispatches timeout without overwriting the saved checkpoint', async () => {
  // Seed 100 ms remaining in scene 26 (two 50 ms idle frames after entry fade):
  const seed = reachShippedTimerScene(26);
  const store = seedContinueStore({
    seed,
    elapsedMs: 600000 - 100,
    runKey: `${ROP2_PACK.storage.savePrefix}at`,
    profileKey: ROP2_PACK.storage.profileKey,
  });
  const app = await bootContinueApp({ tag: 's15-01-continue-scene26', store });
  const { canvas, pump, sendKey, writes, runKey } = app;

  try {
    // First idle slice after Continue unpauses TimerPause(0) (~0 ms charged);
    // next 50 ms idle slice leaves 50 ms remaining; press '0' so the following
    // 50 ms slice crosses 100 -> 0 while opening QuikSave(0):
    await pump(1, 50); // GameFrame_Process TimerPause(0) resume frame (0 -> 0)
    await pump(1, 50); // 50 ms accrued -> 50 ms remaining
    assert.equal(canvas.dataset.rop2State, 'idle', 'still idle with 50 ms remaining');

    sendKey('0', { release: false }); // hold '0' into next GameFrame_KeyProc
    await pump(1, 50); // +50 ms -> elapsed == limit (100 ms); KeyProc '0' + QuikSave_Render Frame 1
    sendKey('0', { release: true });

    assert.equal(canvas.dataset.rop2State, 'wait:screenFx', 'timeout (-1, 13) took ownership on Frame 1');
    // QuikSave_Render @0x46614..0x46650 returns from GameFrame_Render
    // @0x46678 after EventMgr_OnMsgEvent @0x39b9c installed the next owner and
    // still paints the saving banner (MenuFrame_drawPopupFrame_XYWH
    // @0x46648 0,177,240,40) and its 저장중 message (@0x46650). EventMgr's
    // render presentation waits for the next scheduled frame.
    assert.ok(canvas.dataset.rop2WorldSavePaint,
      'APK QuikSave_Render @0x46614..0x46650 still paints the saving popup on the trigger frame after GameFrame_Render returns');
    assert.notEqual(canvas.dataset.rop2WorldSave, 'idle', 'the trigger frame keeps the step-2 saving popup');
    const heldPopup = JSON.parse(canvas.dataset.rop2WorldSave);
    assert.equal(heldPopup.step, 2, 'the trigger frame keeps the step-2 saving popup');
    assert.equal(heldPopup.text, '저장중', 'the trigger frame paints the saving message');
    const painted = JSON.parse(canvas.dataset.rop2WorldSavePaint);
    assert.deepEqual(painted.geom, { x: 0, y: 177, w: 240, h: 40 },
      'QuikSave_Render @0x46648 painted the 240x40 banner on the trigger frame');
    assert.equal(painted.id, 14, 'the painted popup is T_SYS 14 (저장중)');
    assert.equal(writes.run, 0, 'no save write on Frame 1');

    // Pump additional frames: Frame 2+ must advance EventMgr, never writing at+ia:
    await pump(3, 50);
    assert.equal(canvas.dataset.rop2WorldSave, 'idle', 'the next frame drops the held popup');
    assert.equal(writes.run, 0, 'zero checkpoint writes across Frame 2+');
    const finalSaved = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
    assert.equal(finalSaved.timerRemainingMs, 100, 'pre-existing 100 ms checkpoint preserved intact');
  } finally {
    app.restore();
  }
});

/** S15-01-RF2: the alarm-trigger frame is still QuikSave_Render's own render.
 *  QuikSave_Render @0x465e4 calls GameFrame_Render @0x46674 in mode 0, whose
 *  chrome calls @0x4585c/0x45860/0x45864/0x45874 and drawTimer(0) @0x45880
 *  paint the room under the GameFrame owner BEFORE drawTimer's alarm dispatch
 *  @0x457b0. 0x46678 then returns into the banner @0x46648 and 저장중 message
 *  @0x46650. No EventMgr_Render @0x3fb08 runs on this frame, so a room repaint
 *  queued by the trigger frame must keep the GameFrame owner and the digits. */
function defineAlarmFrameTest({ scene, remainingMs, seedElapsedMs, alarmLabel }) {
  test(`S15-01-RF2 full app.js ?game=2 Continue scene ${scene}: quick save on the ${alarmLabel} alarm boundary keeps the GameFrame chrome and timer digits on the trigger frame`, async () => {
    const seed = reachShippedTimerScene(scene);
    const store = seedContinueStore({
      seed,
      elapsedMs: seedElapsedMs,
      runKey: `${ROP2_PACK.storage.savePrefix}at`,
      profileKey: ROP2_PACK.storage.profileKey,
    });
    const app = await bootContinueApp({ tag: `s15-01-rf2-scene${scene}`, store });
    const { canvas, pump, sendKey, writes, runKey } = app;

    try {
      // First idle slice after Continue unpauses TimerPause(0) (~0 ms charged);
      // the second charges one 50 ms frame, leaving the alarm 50 ms away.
      await pump(1, 50);
      await pump(1, 50);
      assert.equal(canvas.dataset.rop2State, 'idle', `scene ${scene} is idle before the quick save`);
      const idleBand = canvas.dataset.rop2Band;
      assert.ok(idleBand, 'the idle GameFrame published its band before the quick save');
      const idleBandObj = JSON.parse(idleBand);
      assert.equal(idleBandObj.owner, 'idle', 'the idle GameFrame owns the band before the quick save');

      // Clear the paint audits so every observation below belongs to the
      // QuikSave trigger frame alone.
      delete canvas.dataset.rop2TimerHud;
      delete canvas.dataset.rop2RoomPaint;
      delete canvas.dataset.rop2WorldSavePaint;

      sendKey('0', { release: false }); // GameFrame_KeyProc '0' arm @0x44e9c
      await pump(1, 50); // +50 ms crosses the strict alarm (<) in drawTimer
      sendKey('0', { release: true });

      assert.equal(canvas.dataset.rop2State, 'wait:screenFx',
        `scene ${scene}: the alarm function's blocking fade owns the NEXT frame`);
      // drawTimer @0x45164..0x4573c paints the digits before the dispatch
      // @0x457b0 and the active QuikSave_Render still owns this frame.
      assert.ok(canvas.dataset.rop2TimerHud,
        `scene ${scene}: APK GameFrame_drawTimer @0x45164..0x4573c must still paint timer digits on the alarm-trigger QuikSave frame`);
      assert.ok(Number(canvas.dataset.rop2TimerHud) > 0,
        `scene ${scene}: the trigger frame painted at least one timer digit`);
      assert.ok(canvas.dataset.rop2RoomPaint,
        `scene ${scene}: the queued room repaint of the trigger frame ran`);
      assert.deepEqual(JSON.parse(canvas.dataset.rop2Band), idleBandObj,
        `scene ${scene}: APK GameFrame_Render @0x4585c..0x45880 keeps the GameFrame chrome (band/icons/label) on the timer-dispatch frame`);
      assert.ok(canvas.dataset.rop2WorldSavePaint,
        `scene ${scene}: QuikSave_Render @0x46648 still paints the saving banner on the trigger frame`);
      const popup = JSON.parse(canvas.dataset.rop2WorldSave);
      assert.equal(popup.step, 2, `scene ${scene}: the trigger frame keeps the step-2 saving popup`);
      assert.equal(popup.text, '저장중', `scene ${scene}: the trigger frame paints 저장중`);
      assert.equal(writes.run, 0, `scene ${scene}: no checkpoint write on the trigger frame`);

      // S15-01-RF3: Map_drawMap @0x45858/0x5f6e4 draws the visible cursor before
      // drawTimer dispatch; QuikSave_Render mode 0 returns into the banner
      // without a second map draw or erasing the framebuffer. The held trigger
      // repaint must retain the painted cursor.
      assert.ok(canvas.dataset.rop2Cursor,
        `scene ${scene}: Map_drawMap paints the visible cursor before timer dispatch; held trigger repaint keeps it`);
      const triggerCursor = JSON.parse(canvas.dataset.rop2Cursor);
      assert.ok(triggerCursor && triggerCursor.parts > 0,
        `scene ${scene}: held trigger frame must have a painted cursor with parts`);

      await pump(3, 50);
      assert.equal(canvas.dataset.rop2WorldSave, 'idle', `scene ${scene}: the next ProcessSave frame drops the held popup`);
      assert.equal(writes.run, 0, `scene ${scene}: zero checkpoint writes after the dispatch`);
      const finalSaved = decodeRunSave(fromHex(JSON.parse(store.get(runKey)).at));
      assert.equal(finalSaved.timerRemainingMs, remainingMs,
        `scene ${scene}: the pre-existing checkpoint is preserved`);
      // The scheduled EventMgr frame hides the cursor (Cursor_setShow(0) @0x39bac takes effect on next render).
      assert.equal(JSON.parse(canvas.dataset.rop2Cursor), null,
        `scene ${scene}: the next EventMgr frame hides the cursor`);
    } finally {
      app.restore();
    }
  });
}
defineAlarmFrameTest({ scene: 24, remainingMs: 480099, seedElapsedMs: 119901, alarmLabel: '8-min' });
defineAlarmFrameTest({ scene: 25, remainingMs: 180099, seedElapsedMs: 419901, alarmLabel: '3-min' });
