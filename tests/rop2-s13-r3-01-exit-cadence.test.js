/** S13-R3-01 — dismissing a minigame result keeps the inherited live frame
 *  period across LoadFrame(4) and any origin-room entry event until
 *  GameFrame_SetElementFunc restores the saved game-speed default.
 *
 *  Native libroomofprey2.arm32:
 *   - MainFrame_Initialize @0x5c108 copies _iOptionSpeed_Set1 @0x8d488
 *     ([7, 10, 13, 16, 19] FPS) into _iOptionSpeed; OptMenu_setValue
 *     @0x467f8..0x46808 calls MyTimer_changeDefaultFps @0x68b0c, storing the
 *     chosen FPS into [_mTimer+0x10] without touching the live period [_mTimer+8].
 *   - MainFrame_ShowNotify @0x5c048 calls MyTimer_setTimer @0x68c04 (@0x5c078),
 *     which arms 10 ms and tail-branches at @0x68c50 to MyTimer_setFrameRateMenu
 *     @0x68b4c (20 FPS -> 50 ms in [_mTimer+8]).
 *   - MiniGame_ExitMiniGame @0x67ee8 sets the SUC/FAIL switch (@0x41c14), pauses
 *     the chapter clock (@0x67f28 -> GameFrame_TimerPause @0x430c0), copies
 *     _curMapNum to _mapToLoad (@0x67f40..0x67f44), calls LoadFrame_setLoadWhat(4)
 *     @0x5b598 (@0x67f48), and tail-branches to MiniGame_Finalize @0x67db4
 *     (@0x67f50). Neither MiniGame_ExitMiniGame, LoadFrame_setLoadWhat,
 *     LoadFrame_Process (@0x5b6f8 arm 4 @0x5b7dc), nor MiniGame_Finalize touches
 *     _mTimer.
 *   - MyTimer_setFrameRateDefault @0x68b2c has a single caller in the entire ELF:
 *     GameFrame_SetElementFunc+0x10 @0x43304. EventMgr_onMsgMapLoaded @0x3fe50
 *     calls EventMgr_onMsgMapEvent @0x3fe14 (@0x3fe54); when an origin-room entry
 *     event starts (r0 != 0), @0x3fe60 returns without calling
 *     GameFrame_SetElementFunc, so both the kind-4 loader callback and the entire
 *     entry event run at the inherited 50 ms until EventMgr_tickEvent finishes
 *     and calls GameFrame_SetElementFunc @0x432f4. When no entry event starts
 *     (r0 == 0), @0x3fe68 tail-branches to GameFrame_SetElementFunc @0x432f4 on
 *     that loader callback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import { loadManifest } from '../src/resources/assets.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { getSwitchEvent } from '../src/game/state.js';
import {
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  SLOT_ART as ROP2_MG_SLOT_ART,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
import {
  describeRoP2MinigameDraw,
  validateRoP2MinigameArt,
  paintRoP2Minigame,
} from '../src/render/rop2/minigame.js';
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';
import {
  createRoP2KeyLatch,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
  rop2MiniGameKeyPressed,
  rop2MiniGameProcessFrame,
} from '../src/ui/rop2/keylatch.js';
import {
  ROP2_NOKEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  getRoP2FrameSliceMs,
  getRoP2DefaultFrameSliceMs,
  setRoP2FrameSliceMs,
  stageRoP2FrameRateIntent,
  applyRoP2FrameRateIntent,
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

const BIN = fs.readFileSync(locatePack2Elf(ROOT));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
const imageMetaBySrc = new Map();
for (const img of manifest.imageById.values()) {
  imageMetaBySrc.set(img.src, img);
  const relIdx = String(img.src).indexOf('assets2/');
  if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
}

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

function extractPack2KeydownHandler(src) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown') {
      handlers.push(src.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  const handler = handlers.find((code) => code.includes('rop2GameFrameKeyPressed'));
  if (!handler) throw new Error('missing pack-2 keydown handler in src/app.js');
  return handler;
}

function makeFakeContext(canvas) {
  return {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() {},
    restore() {},
    beginPath() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    fillRect() {},
    strokeRect() {},
    drawImage() {},
    fillText() {},
    putImageData() {},
    getImageData(_x, _y, w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
    createImageData(w, h) {
      const width = Math.max(1, w | 0);
      const height = Math.max(1, h | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
}

const flushAsync = async () => {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
};

function resetCadence() {
  applyRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 20, periodMs: 50 });
  setRoP2FrameSliceMs(50);
  restoreRoP2DefaultFrameSliceMs();
}

function vaToOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue; // PT_LOAD
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in any PT_LOAD segment`);
}

async function createHostHarness({ startClock = 10000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();

  const resolveDims = (src) => {
    const key = String(src);
    const direct = imageMetaBySrc.get(key);
    if (direct) return { width: direct.width, height: direct.height };
    const idx = key.indexOf('assets2/');
    if (idx >= 0) {
      const hit = imageMetaBySrc.get(key.slice(idx));
      if (hit) return { width: hit.width, height: hit.height };
    }
    return { width: 16, height: 16 };
  };

  const renderer = {
    ctx,
    cache,
    present() {},
    loadImage: (src) => {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      const { width, height } = resolveDims(key);
      const img = { width, height, px: new Uint8ClampedArray(width * height * 4) };
      const p = Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2PollRoomTimerAfterInput',
    'rop2MiniKeyForEvent',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'abortRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Set,
    Uint8Array,
    gate: { isCurrent: () => true },
    token: 1,
    hostCtx: { gameTickMs: 50 },
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    resolveRoP2InstalledElementOwner,
    ROP2_NOKEY,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame,
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameKeyPressed,
    rop2MiniGameProcessFrame,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2Session: {
      minigameCreateCtx: (slot) => rop2.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => rop2.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => rop2.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => rop2.session[name],
    rop2HostArt: { font: null },
    ensureRoP2HostArt: async () => ({ font: null }),
    rop2TimerArt: null,
    rop2GameStarted: true,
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
    rop2EventReturnFrame: false,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2MenuKeyConsumed: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 5, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '5:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2InputLive: () => !sandbox.rop2AppHidden,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, noteGesture: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    document: { getElementById: () => null },
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2PublishWorldGate: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext([...decls.values()].join('\n\n'), sandbox);
  const keydown = vm.runInContext(`(${keydownCode})`, sandbox);

  const pressKey = (key) => {
    keydown({
      key,
      target: null,
      preventDefault() {},
      stopPropagation() {},
    });
  };

  const stepFrame = async (dtMs) => {
    clock += dtMs;
    const admitted = await sandbox.rop2FrameOwnerOnce(clock);
    await flushAsync();
    return admitted;
  };

  return {
    rop2,
    session: rop2.session,
    canvas,
    sandbox,
    pressKey,
    stepFrame,
    getClock: () => clock,
    setClock: (v) => { clock = v; },
  };
}

test('S13-R3-01 ELF words: MiniGame_ExitMiniGame and LoadFrame_setLoadWhat never touch _mTimer; MyTimer_setFrameRateDefault has sole caller GameFrame_SetElementFunc+0x10', () => {
  const u32 = (va) => BIN.readUInt32LE(vaToOff(BIN, va));
  const blTarget = (va, word) => ((va + 8) + (((word & 0x00ffffff) << 8) >> 6)) >>> 0;

  // _iOptionSpeed_Set1 @0x8d488: [7, 10, 13, 16, 19] FPS -> [142, 100, 76, 62, 52] ms
  const speedOff = vaToOff(BIN, 0x8d488);
  assert.deepEqual([...BIN.subarray(speedOff, speedOff + 5)], [7, 10, 13, 16, 19]);
  // OptMenu_setValue @0x46808 -> bl MyTimer_changeDefaultFps @0x68b0c
  assert.equal(blTarget(0x46808, u32(0x46808)), 0x68b0c);

  // MainFrame_ShowNotify @0x5c078 -> bl MyTimer_setTimer @0x68c04; @0x68c50 -> b MyTimer_setFrameRateMenu @0x68b4c (20 FPS)
  assert.equal(blTarget(0x5c078, u32(0x5c078)), 0x68c04);
  assert.equal(u32(0x68c50) >>> 24, 0xea, '0x68c50 is unconditional branch');
  assert.equal(blTarget(0x68c50, u32(0x68c50)), 0x68b4c);
  assert.equal(u32(0x68b4c), 0xe3a00014, '0x68b4c: mov r0, #20 (50 ms menu rate)');
  assert.equal(u32(0x68b50), 0xe3a01000, '0x68b50: mov r1, #0');

  // MiniGame_ExitMiniGame @0x67ee8..0x67f50: TimerPause(1), LoadFrame_setLoadWhat(4), b MiniGame_Finalize
  assert.equal(blTarget(0x67f28, u32(0x67f28)), 0x430c0, '0x67f28: bl GameFrame_TimerPause');
  assert.equal(u32(0x67f34), 0xe3a00004, '0x67f34: mov r0, #4');
  assert.equal(blTarget(0x67f48, u32(0x67f48)), 0x5b598, '0x67f48: bl LoadFrame_setLoadWhat');
  assert.equal(u32(0x67f50) >>> 24, 0xea, '0x67f50: tail b MiniGame_Finalize');
  assert.equal(blTarget(0x67f50, u32(0x67f50)), 0x67db4);
  for (let va = 0x67ee8; va <= 0x67f78; va += 4) {
    const w = u32(va);
    if ((w & 0x0e000000) === 0x0a000000 && (w >>> 28) !== 0xf) {
      const tgt = blTarget(va, w);
      assert.equal(tgt >= 0x68ad4 && tgt < 0x68c60, false, `MiniGame_ExitMiniGame @0x${va.toString(16)} must not call MyTimer`);
    }
  }

  // LoadFrame_setLoadWhat @0x5b598..0x5b5b8: LoadFrame_Initialize + tail LoadFrame_SetElementFunc
  assert.equal(blTarget(0x5b5b0, u32(0x5b5b0)), 0x5b45c);
  assert.equal(blTarget(0x5b5b8, u32(0x5b5b8)), 0x5b53c);

  // EventMgr_onMsgMapLoaded @0x3fe50..0x3fe68: returns at 0x3fe60 if entry event started, else b GameFrame_SetElementFunc
  assert.equal(blTarget(0x3fe54, u32(0x3fe54)), 0x3fe14, '0x3fe54: bl EventMgr_onMsgMapEvent');
  assert.equal(u32(0x3fe58), 0xe3500000, '0x3fe58: cmp r0, #0');
  assert.equal(u32(0x3fe5c), 0x0a000000, '0x3fe5c: beq #0x3fe64');
  assert.equal(u32(0x3fe60), 0xe8bd8010, '0x3fe60: pop {r4, pc} (keeps inherited period across entry event)');
  assert.equal(blTarget(0x3fe68, u32(0x3fe68)), 0x432f4, '0x3fe68: b GameFrame_SetElementFunc');

  // Scan the entire code range for BL/B to MyTimer_setFrameRateDefault @0x68b2c: sole caller is @0x43304
  const callers = [];
  for (let va = 0x2e000; va < 0x84000; va += 4) {
    const w = u32(va);
    if ((w & 0x0e000000) === 0x0a000000 && (w >>> 28) !== 0xf) {
      if (blTarget(va, w) === 0x68b2c) callers.push(va);
    }
  }
  assert.deepEqual(callers, [0x43304], 'GameFrame_SetElementFunc+0x10 @0x43304 is the sole caller of MyTimer_setFrameRateDefault @0x68b2c');
});

test('S13-R3-01 shipped Scene 5 slot-2 exit: inherited 50 ms persists across resolveRoP2Minigame, LoadFrame(4), and every entry-event slice until GameFrame idle restores 142 ms', async () => {
  try {
    const h = await createHostHarness({ startClock: 10000 });
    const { rop2, session, sandbox, pressKey, stepFrame, getClock } = h;

    // Player selected speed option 0 (7 FPS = 142 ms) and entered Scene 5 idle.
    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    assert.equal(getRoP2DefaultFrameSliceMs(), 142);

    rop2.enterScene(5);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    let guard = 0;
    while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
    assert.equal(session.wait, null);
    installRoP2DefaultFrameRate();
    assert.equal(getRoP2FrameSliceMs(), 142, 'GameFrame idle installed saved 142 ms period');

    // A hide/show before or during the minigame forces live 50 ms while saved default stays 142 ms
    // (MainFrame_ShowNotify @0x5c078 -> MyTimer_setTimer @0x68c04 -> MyTimer_setFrameRateMenu @0x68b4c).
    sandbox.rop2OnAppHide();
    h.setClock(10200);
    sandbox.rop2OnAppShow();
    // Native parity P2L9-NAT-01: MainFrame_ShowNotify runs on the first resumed host frame:
    await sandbox.rop2FrameOwnerOnce(10200);
    assert.equal(getRoP2FrameSliceMs(), 50, 'ShowNotify forced live 50 ms');
    assert.equal(getRoP2DefaultFrameSliceMs(), 142, 'saved default remains 142 ms');

    // Inspect hotspot 8 in Scene 5 to reach op20 (slot 2 lock) and park on wait='minigame'.
    assert.equal(session.inspect(8), true, 'Scene 5 lock hotspot event 8 dispatches');
    guard = 0;
    while (session.wait !== 'minigame' && guard < 60) {
      guard += 1;
      if (session.wait === 'dialogue') session.advanceDialogue();
      else assert.equal(await stepFrame(50), true);
    }
    assert.equal(session.wait, 'minigame');

    // LoadFrame(6) callback mounts and paints the slot-2 intro popup.
    assert.equal(await stepFrame(50), true);
    assert.ok(sandbox.rop2Mini, 'slot-2 minigame mounted');
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);

    // Advance one minigame frame, dismiss intro, and enter 1-1-1 + OK -> failure result popup
    // (which re-enters Scene 5's entry event and drains back to GameFrame idle).
    assert.equal(await stepFrame(50), true);
    pressKey('Enter');
    assert.equal(await stepFrame(50), true);
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);

    for (const key of ['1', '1', '1', 'Enter']) {
      pressKey(key);
      assert.equal(await stepFrame(50), true);
    }
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.FAILURE, '1-1-1 + OK reached slot-2 failure result popup');
    assert.equal(getRoP2FrameSliceMs(), 50);

    // Dismiss the result popup through the real keydown + rop2FrameOwnerOnce callback.
    pressKey('Enter');
    const dismissClock = getClock() + 50;
    h.setClock(dismissClock);
    assert.equal(await sandbox.rop2FrameOwnerOnce(dismissClock), true, 'result-dismissal callback ran');
    await flushAsync();

    // MiniGame_ExitMiniGame @0x67ee8 staged LoadFrame(4) WITHOUT touching _mTimer:
    // live period MUST stay 50 ms and rop2FrameDue MUST be armed 50 ms out (not 142 ms).
    assert.equal(sandbox.rop2Mini, null);
    assert.equal(session.wait, 'loader');
    assert.deepEqual(session.pendingLoader, {
      kind: 4,
      targetMapId: 5,
      originMapId: 5,
      reason: 'minigame-exit',
    });
    assert.equal(getRoP2FrameSliceMs(), 50, 'resolveRoP2Minigame must keep inherited 50 ms live period');
    assert.equal(sandbox.rop2FrameDue - dismissClock, 50, 'LoadFrame(4) callback scheduled at 50 ms, not saved 142 ms');

    // Next 50 ms callback runs LoadFrame_Process(4) -> EventMgr_onMsgMapLoaded @0x3fe50.
    // Scene 5 starts an origin-room entry event (r0 != 0 -> @0x3fe60 returns before GameFrame_SetElementFunc),
    // so live period MUST stay 50 ms across the loader callback AND every frame of the entry event.
    assert.equal(await stepFrame(50), true, 'LoadFrame(4) callback admitted 50 ms after result dismissal');
    const postLoaderSnap = session.snapshot();
    assert.equal(postLoaderSnap.wait !== null || (postLoaderSnap.queue?.length ?? 0) > 0, true,
      'Scene 5 entry event started on LoadFrame(4) completion');
    assert.equal(getRoP2FrameSliceMs(), 50, 'LoadFrame(4) into entry event must keep inherited 50 ms');
    assert.equal(sandbox.rop2FrameDue - getClock(), 50, 'first entry-event callback scheduled at 50 ms');

    let entryEventFrames = 0;
    while (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) {
      entryEventFrames += 1;
      assert.ok(entryEventFrames < 800, `Scene 5 entry event must terminate (wait=${session.wait}, q=${session.funcQueue?.length}, paintPending=${rop2.isScenePaintPending?.()}, err=${h.canvas.dataset.rop2HostError ?? 'none'})`);
      assert.equal(getRoP2FrameSliceMs(), 50, `entry-event frame ${entryEventFrames}: live period remains 50 ms`);
      if (session.wait === 'dialogue' || session.wait === 'popup') {
        rop2SetTouchPoint(sandbox.rop2KeyLatch, 120, 200);
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      }
      assert.equal(await stepFrame(50), true, `entry-event frame ${entryEventFrames}: callback admitted at 50 ms`);
      const snapNow = session.snapshot();
      if (snapNow.wait !== null || (snapNow.queue?.length ?? 0) > 0) {
        assert.equal(getRoP2FrameSliceMs(), 50, `entry-event frame ${entryEventFrames}: still 50 ms while EventMgr owns`);
        assert.equal(sandbox.rop2FrameDue - getClock(), 50, `entry-event frame ${entryEventFrames}: next slice armed at 50 ms`);
      }
    }

    assert.ok(entryEventFrames >= 2, 'Scene 5 entry event spanned multiple scheduled frames');
    // GameFrame_SetElementFunc @0x43304 ran on the slice that drained the entry event to idle:
    assert.equal(getRoP2FrameSliceMs(), 142, 'GameFrame_SetElementFunc @0x43304 restores saved 142 ms on idle return');
    assert.equal(sandbox.rop2FrameDue - getClock(), 142, 'first GameFrame idle callback is armed at saved 142 ms');
  } finally {
    resetCadence();
  }
});

test('S13-R3-01 no-entry-event room & abort: LoadFrame(4) still waits 50 ms before EventMgr_onMsgMapLoaded @0x3fe68 restores 142 ms, and abortRoP2Minigame never restores cadence', async () => {
  try {
    // Shipped Scene 10 has no entry event on load: EventMgr_onMsgMapEvent @0x3fe14 returns 0,
    // so EventMgr_onMsgMapLoaded @0x3fe68 tail-calls GameFrame_SetElementFunc on the
    // LoadFrame(4) callback itself — AFTER that callback waited 50 ms (not 142 ms).
    const h = await createHostHarness({ startClock: 20000 });
    const { rop2, session, sandbox, pressKey, stepFrame, getClock } = h;
    rop2.enterScene(10);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    assert.equal(session.wait, null);
    assert.equal(session.funcQueue?.length ?? 0, 0);

    stageRoP2FrameRateIntent({ type: 'frameRate', row: 3, fps: 7, periodMs: 142 });
    setRoP2FrameSliceMs(50);

    // 1. abortRoP2Minigame preserves inherited 50 ms for any via reason.
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    assert.equal(await stepFrame(50), true);
    assert.ok(sandbox.rop2Mini);
    assert.equal(sandbox.abortRoP2Minigame('error'), true);
    assert.equal(getRoP2FrameSliceMs(), 50, 'abortRoP2Minigame never calls MyTimer_setFrameRateDefault');

    // 2. Normal success exit (9-6-1 + OK) into Scene 10 (no entry event):
    session.pendingRequest = { type: 'minigame', slot: 2 };
    session.wait = 'minigame';
    assert.equal(await stepFrame(50), true);
    assert.equal(await stepFrame(50), true);
    pressKey('Enter');
    assert.equal(await stepFrame(50), true);
    for (const key of ['9', '6', '1', 'Enter']) {
      pressKey(key);
      assert.equal(await stepFrame(50), true);
    }
    assert.equal(sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.SUCCESS);

    pressKey('Enter');
    assert.equal(await stepFrame(50), true, 'result dismissal staged LoadFrame(4)');
    assert.equal(getSwitchEvent(session.game, ROP2_MG_SUC_SWITCH[2]), 1, 'slot-2 success switch 53 set');
    assert.equal(session.wait, 'loader');
    assert.equal(getRoP2FrameSliceMs(), 50, 'still 50 ms while LoadFrame(4) is pending');
    assert.equal(sandbox.rop2FrameDue - getClock(), 50, 'LoadFrame(4) callback armed 50 ms out, not 142 ms');

    // LoadFrame(4) callback reloads Scene 10, sees no entry event, and calls GameFrame_SetElementFunc (@0x3fe68).
    assert.equal(await stepFrame(50), true, 'LoadFrame(4) callback runs at +50 ms');
    assert.equal(session.wait, null);
    assert.equal(getRoP2FrameSliceMs(), 142, 'EventMgr_onMsgMapLoaded @0x3fe68 -> GameFrame_SetElementFunc restores 142 ms');
    assert.equal(sandbox.rop2FrameDue - getClock(), 142, 'next GameFrame idle callback armed at 142 ms');
  } finally {
    resetCadence();
  }
});
