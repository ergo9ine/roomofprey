/** S01-02 — Opcode 20 parks for its parse frame so EventMgr_Render draws the
 *  final event frame (including focusLine cell 3 in Scene 92 F0 / Scene 118 F0)
 *  before the next EventMgr_tickEvent callback loads the minigame and resets
 *  the event.
 *
 *  Native rules in libroomofprey2.arm32:
 *   - EventMgr_onFunctions @0x3e9c0 (jump table @0x3e9f0, case 20 @0x3ea40 ->
 *     @0x3ec94-@0x3ecac): stores opcode 0x14 at [ev+8] (@0x3e9dc), copies the
 *     two operands via Token_get(..., &ev[0xe], 2) (@0x3eca4), and executes
 *     `mov r0, #0; b 0x3eb5c` (@0x3eca8-@0x3ecac). It neither calls
 *     MiniGame_LoadMiniGame nor clears the queue, and bypasses the @0x3eb4c
 *     skip-byte epilogue so op20 always parks for its parse frame.
 *   - EventMgr_tickEvent @0x3fa04: on the parse callback, EventMgr_tick
 *     (@0x3fa90 -> @0x3f868) returns 1 and `cmp r0, #0; bne 0x3fa44`
 *     (@0x3fa94-@0x3fa98) returns busy=1. Only on the NEXT callback does the
 *     head check `ldrsb r3, [r5, #8]; cmp r3, #0x14; beq 0x3fa6c`
 *     (@0x3fa24-@0x3fa2c) invoke `MiniGame_LoadMiniGame((s8)ev[0xe], (s8)ev[0xf])`
 *     (@0x3fa6c-@0x3fa74 -> @0x67ce0) and `EventMgr_initTemp` (@0x3fa78 ->
 *     @0x3bcbc), then return 0 (@0x3fa7c-@0x3fa80).
 *   - EventMgr_Render @0x3fb08: on the parse callback tickEvent returns 1, so
 *     `cmp r0, #0; beq 0x3fc98` (@0x3fb60-@0x3fb64) does NOT exit — when not
 *     skipping, Map_drawMap (@0x3fbb8) and EventMgr_drawFocusLine (@0x3fc24-
 *     @0x3fc2c -> @0x3fd8c -> @0x3bb84: SP_drawSprite @0x3bbe0 then +1 store
 *     to [ev+0x4a0] @0x3bbe4-@0x3bbe8) draw the final event frame. On the next
 *     callback tickEvent returns 0 and @0x3fb64 exits without drawing, keeping
 *     that parse frame's framebuffer until LoadFrame(6) mounts the minigame.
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
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { loadManifest } from '../src/resources/assets.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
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
  paintRoP2Minigame as realPaintRoP2Minigame,
} from '../src/render/rop2/minigame.js';
import { getSwitchEvent } from '../src/game/state.js';
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';
import {
  createRoP2KeyLatch,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
  rop2MiniGameProcessFrame,
} from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import {
  ROP2_NOKEY,
  ROP2_KEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import { extractRoP2KeydownListener } from './helpers/rop2-host-test-harness.js';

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
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'sprites.json'), 'utf8'));
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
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

function makeFakeContext(canvas, drawLog = []) {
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
    fill() { drawLog.push({ op: 'fill' }); },
    fillRect(x, y, w, h) { drawLog.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { drawLog.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(_img, ...rest) { drawLog.push({ op: 'drawImage', args: rest }); },
    fillText(text, x, y) { drawLog.push({ op: 'fillText', text, x, y }); },
    putImageData(_img, x, y) { drawLog.push({ op: 'putImageData', x, y }); },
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

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createHostHarness({ startClock = 40000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const drawLog = [];
  const ctx = makeFakeContext(canvas, drawLog);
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

  const roomRenders = [];
  let roomTicks = 0;
  let overlayPaints = 0;
  const realRenderRoom = rop2.renderRoom.bind(rop2);
  const realAdvanceRoomTick = rop2.advanceRoomTick.bind(rop2);
  rop2.renderRoom = async (...args) => {
    const res = await realRenderRoom(...args);
    roomRenders.push({
      wait: rop2.session.wait,
      gameFrameCount: rop2.session.gameFrameCount,
      drawUI: res?.drawUI ? { ...res.drawUI } : null,
      hudBand: res?.hudBand ? { ...res.hudBand } : null,
      focus: res?.focus ? { ...res.focus } : null,
      focusState: { ...rop2.session.focusLine },
    });
    return res;
  };
  rop2.advanceRoomTick = (...args) => {
    roomTicks += 1;
    return realAdvanceRoomTick(...args);
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();
  const miniFrames = [];

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2MovieSkipArm',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'routeRoP2LogicalTap',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'renderRoP2MenuFrame',
    'rop2RepaintAfterTap',
    'rop2RepaintScheduled',
    'rop2RepaintNow',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2Pump',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownSrc = extractRoP2KeydownListener(appSrc);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Set,
    Uint8Array,
    document: { getElementById: () => null },
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_MG_SLOT_ART,
    ROP2_DRAW_BACK: {},
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS: new Set([ROP2_KEY.CLR, 0x30, 0x31, 0x33, ROP2_KEY.STAR, 0x37, 0x39]),
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2SkyIgnoresHash,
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
    paintRoP2Minigame: (paintCtx, plan, art) => {
      miniFrames.push({
        gameFrameCount: rop2.session.gameFrameCount,
        popup: plan.popup,
      });
      return realPaintRoP2Minigame(paintCtx, plan, art);
    },
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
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
    ensureRoP2MenuArt: async () => ({}),
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 364, w: 240, h: 36 } },
    syncRoP2MenuChrome: () => {},
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2DeferInput: () => {},
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2PrevWait: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2PlaytimePaused: false,
    rop2GameplayResumeAt: 0,
    rop2FrameBusy: false,
    rop2MenuAnimPending: false,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 92, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '92:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, noteGesture: () => {} },
      title: { status: () => ({ mounted: false, phase: 'menu' }), tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none', handleKey: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handleKey: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    paintRoP2Overlays: () => { overlayPaints += 1; },
    publishRoP2BandAudit: () => {},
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
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(`${fnNames.map((n) => decls.get(n)).join('\n\n')}\n\nglobalThis.rop2OnKeydown = ${keydownSrc};`, sandbox);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    keyLatch,
    roomRenders,
    drawLog,
    miniFrames,
    realAdvanceRoomTick,
    getRoomTicks: () => roomTicks,
    resetRoomTicks: () => { roomTicks = 0; },
    getOverlayPaints: () => overlayPaints,
    resetOverlayPaints: () => { overlayPaints = 0; },
    pressKey: async (key) => {
      const event = { key, target: null, preventDefault() {}, stopPropagation() {} };
      sandbox.rop2OnKeydown(event);
      await flushAsync();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S01-02 ELF words: EventMgr_onFunctions case 20 (@0x3ec94) parks for one EventMgr_Render frame before EventMgr_tickEvent (@0x3fa24/@0x3fa6c) loads the minigame', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_onFunctions @0x3e9c0 -> jump table @0x3e9f0 entry 20 (@0x3ea40 -> @0x3ec94-@0x3ecac):
  assert.equal(u32(0x3e9dc), 0xe5c30008, '0x3e9dc: strb r0, [r3, #8] stores opcode 0x14');
  assert.equal(u32(0x3ea40), 0xea000093, '0x3ea40: b 0x3ec94 (opcode 20 branch entry)');
  assert.equal(u32(0x3eca4), 0xeb005e3b, '0x3eca4: bl Token_get copies 2 operand bytes into ev+0xe..0xf');
  assert.equal(u32(0x3eca8), 0xe3a00000, '0x3eca8: mov r0, #0');
  assert.equal(u32(0x3ecac), 0xeaffffaa, '0x3ecac: b 0x3eb5c (returns 0 directly, parking op20 even under skip)');

  // EventMgr_tickEvent @0x3fa04: parse callback returns busy=1 (@0x3fa90-@0x3fa98);
  // NEXT callback takes the op20 arm (@0x3fa24-@0x3fa2c -> @0x3fa6c-@0x3fa80):
  assert.equal(u32(0x3fa24), 0xe1d530d8, '0x3fa24: ldrsb r3, [r5, #8]');
  assert.equal(u32(0x3fa28), 0xe3530014, '0x3fa28: cmp r3, #0x14');
  assert.equal(u32(0x3fa2c), 0x0a00000e, '0x3fa2c: beq 0x3fa6c');
  assert.equal(u32(0x3fa6c), 0xe1d500de, '0x3fa6c: ldrsb r0, [r5, #0xe]');
  assert.equal(u32(0x3fa70), 0xe1d510df, '0x3fa70: ldrsb r1, [r5, #0xf]');
  assert.equal(u32(0x3fa74), 0xeb00a099, '0x3fa74: bl MiniGame_LoadMiniGame (@0x67ce0)');
  assert.equal(u32(0x3fa78), 0xebfff08f, '0x3fa78: bl EventMgr_initTemp (@0x3bcbc)');
  assert.equal(u32(0x3fa7c), 0xe3a00000, '0x3fa7c: mov r0, #0');
  assert.equal(u32(0x3fa80), 0xe8bd8070, '0x3fa80: pop {r4, r5, r6, pc}');
  assert.equal(u32(0x3fa90), 0xebffff74, '0x3fa90: bl EventMgr_tick (@0x3f868)');
  assert.equal(u32(0x3fa94), 0xe3500000, '0x3fa94: cmp r0, #0');
  assert.equal(u32(0x3fa98), 0x1affffe9, '0x3fa98: bne 0x3fa44 (returns busy=1 on op20 parse callback)');

  // EventMgr_Render @0x3fb08 & EventMgr_drawFocusLine @0x3bb84:
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(u32(0x3fb64), 0x0a00004b, '0x3fb64: beq 0x3fc98 (exits on r0==0 handoff, draws on r0==1 parse frame)');
  assert.equal(u32(0x3fb6c), 0xe5d63017, '0x3fb6c: ldrb r3, [r6, #0x17] (_bSkipEvent)');
  assert.equal(u32(0x3fb70), 0xe3530000, '0x3fb70: cmp r3, #0');
  assert.equal(u32(0x3fb74), 0x1a000047, '0x3fb74: bne 0x3fc98 (exits without any room paint while skip is set)');
  assert.equal(u32(0x3fbb8), 0xeb007d3a, '0x3fbb8: bl Map_drawMap (@0x5fc0c)');
  assert.equal(u32(0x3fc24), 0xe5d3345f, '0x3fc24: ldrb r3, [r3, #0x45f] (focusLine active byte)');
  assert.equal(u32(0x3fc2c), 0x1a000056, '0x3fc2c: bne 0x3fd8c');
  assert.equal(u32(0x3fd8c), 0xebffef7c, '0x3fd8c: bl EventMgr_drawFocusLine (@0x3bb84)');
  assert.equal(u32(0x3bbe0), 0xeb00d8f7, '0x3bbe0: bl SP_drawSprite');
  assert.equal(u32(0x3bbe4), 0xe2800001, '0x3bbe4: add r0, r0, #1');
  assert.equal(u32(0x3bbe8), 0xe5c404a0, '0x3bbe8: strb r0, [r4, #0x4a0]');

  // EventMgr_KeyPressed @0x3d29c: '#' (0x23) over non-popup / non-sky event wait sets [ev+0x17] = 1:
  assert.equal(u32(0x3d378), 0xe3550023, '0x3d378: cmp r5, #0x23 (# key)');
  assert.equal(u32(0x3d380), 0xebfff109, '0x3d380: bl EventMgr_isNtPopup (@0x397ac)');
  assert.equal(u32(0x3d38c), 0xe5d634e0, '0x3d38c: ldrb r3, [r6, #0x4e0] (sky active gate)');
  assert.equal(u32(0x3d394), 0x03a03001, '0x3d394: moveq r3, #1');
  assert.equal(u32(0x3d398), 0x05c63017, '0x3d398: strbeq r3, [r6, #0x17] (arms _bSkipEvent)');
});

test('S01-02 shipped Scene 92 F0 & Scene 118 F0 (38 01 3c 05 14 08 ff): production host slice paints all 9 CCTR focus cells [0,1,2,3,4,0,1,2,3], hands off without room repaint on the next callback, and mounts slot 8 on loadWhat-6', async () => {
  setRoP2FrameSliceMs(50);

  // Verify SPR_CCTR cells 2 and 3 have visibly distinct part placements.
  const cctrEntry = (spritesJson.sprites ?? []).find((s) => s.kind === 'definition' && s.name === 's/SPR_CCTR');
  assert.ok(cctrEntry?.payloadHex, 'shipped sprites.json carries s/SPR_CCTR');
  const cctrRec = parseSpriteRecord(Buffer.from(cctrEntry.payloadHex, 'hex'), 's/SPR_CCTR');
  const cell2Parts = cctrRec.actions[0].dirs[0].cells[2].parts.map((p) => `${p.child}@${p.x},${p.y}:${p.param}x${p.p5}`);
  const cell3Parts = cctrRec.actions[0].dirs[0].cells[3].parts.map((p) => `${p.child}@${p.x},${p.y}:${p.param}x${p.p5}`);
  assert.notDeepEqual(cell3Parts, cell2Parts, 's/SPR_CCTR cell 3 has distinct part positions from cell 2');

  for (const [sceneId, expectedSuffixOff] of [[92, 44], [118, 56]]) {
    const f0 = scenario.byScene.get(sceneId).functions.chunks.find((c) => c.id === 0);
    assert.equal(f0.hex.slice(expectedSuffixOff * 2).toLowerCase(), '38013c051408ff', `Scene ${sceneId} F0 ends with 38 01 3c 05 14 08 ff`);
    const insns = decodeRoP2Function(f0.hex, { mapId: sceneId, chunkId: 0 });
    assert.deepEqual(
      insns.slice(-3).map((i) => [i.opcode, Array.from(i.operands)]),
      [[56, [1]], [60, [5]], [20, [8, 255]]],
    );

    const h = await createHostHarness({ startClock: 40000 });
    let t = 40000;
    h.rop2.enterScene(sceneId);
    // Arm a running chapter timer so we also verify MiniGame_LoadMiniGame pauses on handoff, NOT on parse.
    h.session.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 28, operands: Uint8Array.from([5]), offset: 0 });
    assert.equal(h.session.game.timer2.paused, false);

    await h.rop2.renderRoom({ gameFrame: false, ptone: false });
    h.roomRenders.length = 0;
    h.sandbox.rop2PrevWait = h.session.wait;
    await h.pumpAt(t);

    // Step through Scene 92 / 118 F0 until op56[1] activates focusLine and op20[8,255] parks on its parse frame.
    const perCallbackFocusCells = [];
    let guard = 0;
    while (guard++ < 500) {
      if (h.session.focusLine.active && h.session.wait === 'yield' && h.session.focusLine.frame === 4 && h.session.focusLine.drawnFrame === 3 && !h.session.camFx.effOn && !h.session.mapFadeWait) {
        break;
      }
      if (h.session.wait === 'minigame') break;
      if (h.session.wait === 'dialogue' || h.session.wait === 'popup') {
        rop2SetTouchPoint(h.keyLatch, 120, 200);
      }
      const paintHoldBefore = h.rop2.isScenePaintPending?.() === true;
      t += 50;
      await h.pumpAt(t);
      if (!paintHoldBefore && h.session.focusLine.active && h.session.wait !== 'minigame') {
        const latestFocus = h.roomRenders.at(-1)?.focus;
        if (latestFocus?.painted === true) {
          perCallbackFocusCells.push(latestFocus.drawnCell);
        }
      }
    }

    // Parse frame (Frame 8 of CCTR -> shake5 -> op20[8,255]):
    assert.equal(h.session.wait, 'yield', `Scene ${sceneId}: op20 parks on wait='yield' for its parse frame`);
    assert.deepEqual(h.session.snapshot().queue, [0], `Scene ${sceneId}: funcQueue stays parked on parse frame`);
    assert.ok(h.session.gameFrameCount > 0, `Scene ${sceneId}: MainFrame[0] not zeroed on op20 parse frame`);
    assert.equal(h.session.pendingRequest, null, `Scene ${sceneId}: MiniGame_LoadMiniGame has not run on parse frame`);
    assert.equal(h.session.game.timer2.paused, false, `Scene ${sceneId}: chapter timer stays unpaused through op20 parse frame`);
    assert.equal(h.session.focusLine.drawnFrame, 3, `Scene ${sceneId}: parse frame stepped focusLine drawnFrame=3`);
    assert.equal(h.session.focusLine.frame, 4, `Scene ${sceneId}: parse frame advanced [ev+0x4a0] to 4`);
    assert.equal(h.sandbox.rop2Mini, null);
    assert.equal(h.roomRenders.at(-1)?.focus?.drawnCell, 3, `Scene ${sceneId}: final painted room frame before minigame drew SPR_CCTR cell 3`);

    assert.deepEqual(
      perCallbackFocusCells,
      [0, 1, 2, 3, 4, 0, 1, 2, 3],
      `Scene ${sceneId}: host painted all 9 focus cells including final cell 3 on op20 parse frame`,
    );

    const rendersBeforeHandoff = h.roomRenders.length;
    const roomTicksBeforeHandoff = h.getRoomTicks();
    const chapElapsedBeforeHandoff = h.session.game.timer2.elapsedMs;

    // Next callback (Frame 9): EventMgr_tickEvent @0x3fa24/@0x3fa6c loads minigame + initTemp and returns 0.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'minigame', `Scene ${sceneId}: next callback retires to wait='minigame'`);
    assert.equal(h.session.pendingRequest?.slot, 8, `Scene ${sceneId}: pendingRequest.slot === 8`);
    assert.equal(h.session.pendingRequest?.backImgIdx, -1, `Scene ${sceneId}: s8 operand 255 -> -1`);
    assert.deepEqual(h.session.snapshot().queue, [], `Scene ${sceneId}: EventMgr_initTemp Queue_reset cleared funcQueue`);
    assert.equal(h.session.gameFrameCount, 0, `Scene ${sceneId}: EventMgr_initTemp -> initTextBox zeroed MainFrame[0]`);
    assert.equal(h.session.game.timer2.paused, true, `Scene ${sceneId}: MiniGame_LoadMiniGame paused chapter timer`);
    assert.equal(
      h.session.game.timer2.elapsedMs - chapElapsedBeforeHandoff,
      50,
      `Scene ${sceneId}: handoff callback accrued its 50 ms before TimerPause(1) @0x67cf4`,
    );
    assert.equal(h.roomRenders.length, rendersBeforeHandoff, `Scene ${sceneId}: EventMgr_Render @0x3fb64 did not repaint room on handoff`);
    assert.equal(h.getRoomTicks(), roomTicksBeforeHandoff, `Scene ${sceneId}: EventMgr_Render @0x3fb64 did not advance room cells on handoff`);
    assert.equal(h.sandbox.rop2Mini, null, `Scene ${sceneId}: minigame not yet mounted before loadWhat-6 callback`);
    assert.equal(h.miniFrames.length, 0);

    // Following callback (Frame 10): LoadFrame_Process(6) mounts and paints slot 8 at MainFrame[0] === 1.
    t += 50;
    await h.pumpAt(t);
    assert.ok(h.sandbox.rop2Mini, `Scene ${sceneId}: loadWhat-6 callback mounted slot-8 minigame`);
    assert.equal(h.sandbox.rop2Mini.slot, 8);
    assert.equal(h.session.gameFrameCount, 1);
    assert.equal(h.miniFrames.length, 1);
    assert.equal(h.miniFrames[0].gameFrameCount, 1);
  }
});

test('S01-02 skip mode (#): EventMgr_onFunctions @0x3eca8-@0x3ecac parks op20 even when skipping, and EventMgr_tickEvent @0x3fa24/@0x3fa78 clears skip on the next callback', async () => {
  const h = await createHostHarness({ startClock: 90000 });
  h.rop2.enterScene(5);
  while (h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(0);
  }
  // Shipped Scene 5 inspect(8) -> F14: op2[103,0,48,0,2] -> op43[255,88] -> op20[2,1].
  assert.equal(h.session.inspect(8), true);
  h.session.setSkipEvent(true);
  let guard = 0;
  let sawParkedOp20UnderSkip = false;
  while (h.session.wait !== 'minigame' && guard++ < 50) {
    h.session.tick(0);
    const head = h.session.funcQueue[0];
    const lastOp = head?.instructions?.[head.pc - 1]?.opcode;
    if (h.session.wait === 'yield' && lastOp === 20) {
      sawParkedOp20UnderSkip = true;
      assert.equal(h.session.skipping, true, 'op20 parse frame leaves [ev+0x17] set');
      assert.equal(h.session.pendingRequest, null, 'not yet handed off on parse frame');
      break;
    }
  }
  assert.equal(sawParkedOp20UnderSkip, true, 'skip drain stopped on op20 parse-frame yield');

  h.session.tick(0);
  assert.equal(h.session.wait, 'minigame', 'next tickEvent @0x3fa24 services op20 before tickMovie');
  assert.equal(h.session.skipping, false, 'EventMgr_initTemp @0x3bcf8 cleared [ev+0x17]');
  assert.equal(h.session.game.titleBannerStep, -1, 'EventMgr_initTemp @0x3bcf4 restored titleBannerStep = -1');
  assert.equal(h.session.pendingRequest?.slot, 2);
});

test('S01-02 host skip mode (# keydown & right-softkey SKIP tap on Scene 5 inspect(8) -> F14): EventMgr_Render @0x3fb6c-@0x3fb74 suppresses room tick and room repaint on skipped op20 parse frame, keeping preceding idle HUD intact', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped Scene 5 F14 is op2[103,0,48,0,2] -> op43[255,88] -> op20[2,1].
  const f14 = scenario.byScene.get(5).functions.chunks.find((c) => c.id === 14);
  assert.equal(f14.hex.toLowerCase(), '0267003000022bff58140201');
  assert.deepEqual(
    decodeRoP2Function(f14.hex, { mapId: 5, chunkId: 14 }).map((i) => [i.opcode, Array.from(i.operands)]),
    [[2, [103, 0, 48, 0, 2]], [43, [255, 88]], [20, [2, 1]]],
  );

  for (const inputKind of ['keydown-hash', 'softkey-skip']) {
    const h = await createHostHarness({ startClock: 120000 });
    let t = 120000;
    h.rop2.enterScene(5);
    await h.rop2.renderRoom({ gameFrame: false, ptone: false });
    h.sandbox.rop2PrevWait = h.session.wait;
    await h.pumpAt(t);

    // Drain Scene 5 entry through the real host loop until idle GameFrame owns the screen.
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard++ < 400) {
      if (h.session.wait === 'dialogue' || h.session.wait === 'popup') {
        rop2SetTouchPoint(h.keyLatch, 120, 200);
      }
      t += 50;
      await h.pumpAt(t);
    }
    assert.equal(h.session.wait, null, `Scene 5 (${inputKind}): reached idle`);

    // Scroll idle camera to camX=20 (Scene 5 mapW=260, maxCamX=20) and step idle GameFrame
    // slices so the real host loop paints the idle room + idle HUD (GameFrame_Render @0x45850 -> drawUI @0x4585c).
    // When op2[103,0,48,0,2] is later skipped by '#', movieSkip snaps camX 20 -> 0.
    h.rop2.setRoomCamera({ sceneId: 5, x: 20, y: 0 });
    t += 50;
    await h.pumpAt(t);
    t += 50;
    await h.pumpAt(t);
    const idleRender = h.roomRenders.at(-1);
    assert.ok(idleRender, `Scene 5 (${inputKind}): host painted idle GameFrame`);
    assert.notEqual(idleRender.drawUI, null, `Scene 5 (${inputKind}): preceding idle frame drew GameFrame HUD`);
    assert.notEqual(idleRender.hudBand, null, `Scene 5 (${inputKind}): preceding idle frame drew bottom HUD band`);
    assert.ok(h.drawLog.length > 0, `Scene 5 (${inputKind}): canvas holds preceding idle room + HUD raster`);

    // Reset counters so we measure strictly from inspect(8) onward.
    h.roomRenders.length = 0;
    h.resetRoomTicks();
    h.resetOverlayPaints();
    h.drawLog.length = 0;

    // Trigger inspect(8) -> F14 parks on op2[103,0,48,0,2] camera glide (wait='screenFx').
    assert.equal(h.session.inspect(8), true, `Scene 5 (${inputKind}): inspect(8) dispatched F14`);
    assert.equal(h.session.wait, 'screenFx', `Scene 5 (${inputKind}): F14 parked on op2 camera glide`);
    assert.equal(h.session.mapFadeWait, true);

    if (inputKind === 'keydown-hash') {
      // Press '#' via the real extracted app.js keydown listener (EventMgr_KeyPressed @0x3d378-@0x3d398).
      await h.pressKey('#');
      assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, 'key:#:start-skip');
      assert.equal(h.session.skipping, true, 'native KeyPressed 0x23 @0x3d398 armed [ev+0x17] over op2 camera park');
      assert.equal(h.roomRenders.length, 0);
      assert.equal(h.getRoomTicks(), 0);
      assert.equal(h.drawLog.length, 0);
    } else {
      // Tap right softkey SKIP (220, 390) via real routeRoP2LogicalTap (consumed at next frame head @0x3fcb8 -> @0x5bb80).
      h.sandbox.routeRoP2LogicalTap(220, 390);
      assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, '220,390:event:touch-pending');
      assert.equal(h.roomRenders.length, 0);
      assert.equal(h.drawLog.length, 0);
    }

    // Callback 1 (50 ms): skipped op20 parse frame.
    // EventMgr_tickMovie snaps op2 camera -> EventMgr_tick skips op43 -> op20[2,1] parks on wait='yield'
    // with skipping=true and pendingMinigame={slot:2, backImgIdx:1}.
    // Native EventMgr_Render @0x3fb6c-@0x3fb74 exits immediately without any room tick or room repaint.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'yield', `Scene 5 (${inputKind}): skipped op20 parks on wait='yield'`);
    assert.equal(h.session.skipping, true, `Scene 5 (${inputKind}): [ev+0x17] remains set on skipped op20 parse frame`);
    assert.deepEqual(h.session.pendingMinigame, { slot: 2, backImgIdx: 1 });
    assert.equal(h.session.pendingRequest, null, `Scene 5 (${inputKind}): MiniGame_LoadMiniGame not yet called on parse frame`);
    assert.equal(
      h.roomRenders.length,
      0,
      `Scene 5 (${inputKind}): EventMgr_Render @0x3fb6c-@0x3fb74 must produce roomPaints === 0 while pendingMinigame && skipping (preserving preceding idle HUD)`,
    );
    assert.equal(
      h.getRoomTicks(),
      0,
      `Scene 5 (${inputKind}): skipped op20 parse frame must produce roomTicks === 0`,
    );
    assert.equal(h.getOverlayPaints(), 0, `Scene 5 (${inputKind}): rop2PaintFrame must not paint overlays while pendingMinigame && skipping`);
    assert.equal(h.drawLog.length, 0, `Scene 5 (${inputKind}): zero canvas draw ops on skipped op20 parse frame; preceding idle HUD stays intact`);
    assert.deepEqual(h.session.snapshot().pendingMinigame, { slot: 2, backImgIdx: 1 });

    // Direct entry-point guards while pendingMinigame && skipping:
    assert.equal(h.realAdvanceRoomTick(), false, 'boot.advanceRoomTick returns false while pendingMinigame && skipping');
    await h.sandbox.rop2RepaintAfterTap();
    await h.sandbox.rop2RepaintScheduled();
    await h.sandbox.rop2RepaintNow();
    h.sandbox.rop2PaintFrame({ scheduled: true });
    await h.sandbox.renderRoP2MenuFrame();
    assert.equal(h.roomRenders.length, 0, 'all host repaint entry points gated while pendingMinigame && skipping');
    assert.equal(h.getOverlayPaints(), 0);
    assert.equal(h.drawLog.length, 0);

    // Callback 2 (+50 ms): EventMgr_tickEvent @0x3fa24/@0x3fa6c loads minigame + initTemp and returns 0;
    // EventMgr_Render @0x3fb64 exits on r0==0 without painting.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'minigame', `Scene 5 (${inputKind}): handoff callback retires to wait='minigame'`);
    assert.equal(h.session.skipping, false, `Scene 5 (${inputKind}): EventMgr_initTemp @0x3bcfc cleared [ev+0x17]`);
    assert.equal(h.session.pendingMinigame, null);
    assert.equal(h.session.snapshot().pendingMinigame, null);
    assert.equal(h.session.pendingRequest?.slot, 2);
    assert.equal(h.session.pendingRequest?.backImgIdx, 1);
    assert.equal(h.session.game.titleBannerStep, -1);
    assert.equal(h.session.gameFrameCount, 0);
    assert.equal(h.roomRenders.length, 0, `Scene 5 (${inputKind}): handoff callback still produces roomPaints === 0`);
    assert.equal(h.getRoomTicks(), 0, `Scene 5 (${inputKind}): handoff callback still produces roomTicks === 0`);
    assert.equal(h.drawLog.length, 0, `Scene 5 (${inputKind}): preceding idle HUD remains untouched until loadWhat-6 mount`);

    // Callback 3 (+50 ms): LoadFrame_Process(6) mounts slot 2 and paints minigame frame 1.
    t += 50;
    await h.pumpAt(t);

    assert.ok(h.sandbox.rop2Mini, `Scene 5 (${inputKind}): loadWhat-6 callback mounted slot-2 minigame`);
    assert.equal(h.sandbox.rop2Mini.slot, 2);
    assert.equal(h.session.gameFrameCount, 1);
    assert.equal(h.miniFrames.length, 1);
    assert.equal(h.miniFrames[0].gameFrameCount, 1);
  }
});
