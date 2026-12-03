// Consolidated unit suite (21 source files): tests/unit/rop2/rop2-slices-s13-24-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, KEY, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, SLOT_ART as ROP2_MG_SLOT_ART, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { backgroundName, decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from '../../../src/packs/rop2/render/acquisition.js';
import { roP2Text } from '../../../src/packs/rop2/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame as realPaintRoP2Minigame, validateRoP2MinigameArt } from '../../../src/packs/rop2/render/minigame.js';
import { paintRoP2QuickMenu } from '../../../src/packs/rop2/render/quick-menu.js';
import { describeRoP2NetManageDraw } from '../../../src/packs/rop2/render/secondary.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { describeRoP2CashShopDraw, ROP2_CASH_SHOP, rop2CashShopGeom } from '../../../src/packs/rop2/render/title.js';
import * as TITLE from '../../../src/packs/rop2/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2HostAdapters, resolveRoP2InstalledElementOwner } from '../../../src/packs/rop2/ui/host/index.js';
import { createRoP2SavesAdapter } from '../../../src/packs/rop2/ui/host/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { nativeBag } from '../../../src/packs/rop2/ui/item-menu.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2GameFrameKeyReleased, rop2MiniGameKeyPressed, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, rop2BrowserKeyIntent, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { createRoP2NetManage as __imp_1_createRoP2NetManage, netManageKey as __imp_0_netManageKey } from '../../../src/packs/rop2/ui/net-manage.js';
import * as NM from '../../../src/packs/rop2/ui/net-manage.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuFrame, rop2QuickMenuKey, rop2QuickMenuTap } from '../../../src/packs/rop2/ui/quick-menu.js';
import * as quickMenuModule from '../../../src/packs/rop2/ui/quick-menu.js';
import { eventLogicalPoint } from '../../../src/platform/shell/host-shell.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { attachRop2Display, rop2DisplayGeometry, rop2DisplayPoint } from '../../../src/render/rop1-display.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { chromePath } from '../../helpers/chrome-path.mjs';
import { bootRoP2Host } from '../../helpers/rop2-s22-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';

function withStrictOriginalRoP2(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => setActiveRoP2PatchPolicy(null));
    }
    setActiveRoP2PatchPolicy(null);
    return res;
  } catch (err) {
    setActiveRoP2PatchPolicy(null);
    throw err;
  }
}
import { spawnSync } from 'node:child_process';
import fs, { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path, { dirname, extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop2-s21-r2-minigame-entry-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-minigame-entry-phase", async () => {
/** S21-09 — retiring an event to a minigame (op20) resets MainFrame to 0 via
 *  EventMgr_initTemp -> EventMgr_initTextBox, and the single loadWhat-6 loader
 *  callback increments MainFrame to 1, holds in flight until minigame art
 *  finishes, and renders the initialized minigame intro at frame 1.
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_tickEvent @0x3fa04: op20 arm (@0x3fa6c-@0x3fa80) calls
 *     MiniGame_LoadMiniGame @0x67ce0 (@0x3fa74) and EventMgr_initTemp @0x3bcbc
 *     (@0x3fa78), then returns 0 without drawing.
 *   - EventMgr_initTemp @0x3bcbc calls EventMgr_initTextBox @0x3a3b8 (@0x3bcc8),
 *     which calls MainFrame_Get @0x2e61c (@0x3a408) and zeroes [r0] (@0x3a410).
 *   - LoadFrame_Process @0x5b6f8 arm 6 (@0x5b760) calls MiniGame_LoadRes
 *     @0x68810 (-> MiniGame_Initialize @0x679e8) and LoadFrame_Finalize @0x5b6b8
 *     (MiniGame_SetElementFunc @0x67d40); MainFrame_Process @0x5bf9c counted
 *     0 -> 1, and MainFrame_Render draws the first minigame intro at frame 1.
 *   - MiniGame_DrawPopUp @0x6573c tail-calls EventMgr_drawDnArrow @0x39ec4
 *     (@0x659f4), which draws the popup arrow iff MainFrame[0] % 10 <= 4
 *     (@0x39ed4-@0x39f04).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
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

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createMinigameEntryHarness({ startClock = 50000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const cache = new Map();
  let artGate = null;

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
      const p = artGate ? artGate.then(() => img) : Promise.resolve(img);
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
  const miniFrames = [];

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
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
      const popupOp = plan.draws.find((d) => d.op === 'popup') ?? null;
      miniFrames.push({
        gameFrameCount: rop2.session.gameFrameCount,
        creationFrame: sandbox.rop2Mini?.state?.frameCount ?? null,
        popup: plan.popup,
        arrowVisible: popupOp?.arrow?.visible ?? null,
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
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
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
    rop2WorldNav: { mapId: 5, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '5:120:120:0:0',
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
      audio: { handle: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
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
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    keyLatch,
    miniFrames,
    cache,
    setArtGate: (p) => { artGate = p; },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
    },
    advanceRoom5LockEventToMinigame: async (initialMs = startClock) => {
      let t = initialMs;
      rop2.enterScene(5);
      await rop2.renderRoom({ gameFrame: true, ptone: false });
      sandbox.rop2PrevWait = rop2.session.wait;
      // Arm pump deadline at initialMs, then drain room 5 entry through real pump frames:
      await sandbox.rop2Pump();
      await flushAsync();
      let guard = 0;
      while ((rop2.session.wait !== null || (rop2.session.funcQueue?.length ?? 0) > 0) && guard++ < 300) {
        if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
          rop2SetTouchPoint(keyLatch, 120, 200);
        }
        t += 50;
        clock = t;
        sandbox.rop2Pump();
        await flushAsync();
      }
      assert.equal(rop2.session.wait, null, 'room 5 entry reached idle');

      // Trigger real lock zone event 8 (function 14: camera + dialogue + op20[2,1] @ offset 9):
      assert.equal(rop2.session.inspect(8), true, 'room 5 lock event 8 dispatches');
      guard = 0;
      while (rop2.session.wait !== 'minigame' && guard++ < 300) {
        if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
          rop2SetTouchPoint(keyLatch, 120, 200);
        }
        t += 50;
        clock = t;
        sandbox.rop2Pump();
        await flushAsync();
      }
      assert.equal(rop2.session.wait, 'minigame', 'reached op20[2,1] wait=minigame');
      assert.equal(rop2.session.pendingRequest?.slot, 2);
      return t;
    },
  };
}

test('S21-09 ELF words: op20 arm calls EventMgr_initTemp (-> zero MainFrame), LoadFrame(6) loads/inits at frame 1, DrawPopUp blinks % 10 <= 4', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_tickEvent @0x3fa04 op20 arm @0x3fa6c-@0x3fa80:
  assert.equal(u32(0x3fa74), 0xeb00a099, '0x3fa74: bl MiniGame_LoadMiniGame (@0x67ce0)');
  assert.equal(u32(0x3fa78), 0xebfff08f, '0x3fa78: bl EventMgr_initTemp (@0x3bcbc)');
  assert.equal(u32(0x3fa7c), 0xe3a00000, '0x3fa7c: mov r0, #0 (returns 0 without drawing)');
  // EventMgr_initTemp @0x3bcbc -> EventMgr_initTextBox @0x3a3b8:
  assert.equal(u32(0x3bcc8), 0xebfff9ba, '0x3bcc8: bl EventMgr_initTextBox (@0x3a3b8)');
  assert.equal(u32(0x3a408), 0xebffd083, '0x3a408: bl MainFrame_Get (@0x2e61c)');
  assert.equal(u32(0x3a410), 0xe5805000, '0x3a410: str r5, [r0] (zeroes MainFrame[0])');
  // LoadFrame_Process @0x5b6f8 arm 6 @0x5b760:
  assert.equal(u32(0x5b760), 0xeb00342a, '0x5b760: bl MiniGame_LoadRes (@0x68810)');
  // MiniGame_DrawPopUp @0x6573c -> EventMgr_drawDnArrow @0x39ec4:
  assert.equal(u32(0x659f4), 0xeaff5132, '0x659f4: b EventMgr_drawDnArrow (@0x39ec4)');
  assert.equal(u32(0x39ed4), 0xebffd1d0, '0x39ed4: bl MainFrame_Get (@0x2e61c)');
  assert.equal(u32(0x39efc), 0xe3520004, '0x39efc: cmp r2, #4 (MainFrame[0] % 10 <= 4)');
  assert.equal(u32(0x39f04), 0xca00000e, '0x39f04: bgt #0x39f44');
});

test('S21-09 shipped room 5 inspect(8): op20 retirement resets MainFrame to 0 and loadWhat-6 renders intro frames 1..6 with [on,on,on,on,off,off]', async () => {
  setRoP2FrameSliceMs(50);
  const chunk14 = scenario.byScene.get(5).functions.chunks.find((c) => c.id === 14);
  const fn14Ins = decodeRoP2Function(chunk14.hex, { mapId: 5, chunkId: 14 });
  const op20Site = fn14Ins.find((ins) => ins.offset === 9);
  assert.equal(op20Site?.opcode, 20);
  assert.deepEqual(Array.from(op20Site?.operands ?? []), [2, 1]);

  const h = await createMinigameEntryHarness({ startClock: 50000 });
  let t = await h.advanceRoom5LockEventToMinigame(50000);

  // Immediately after EventMgr_tickEvent op20 arm retires: MainFrame[0] === 0 and no mini rendered yet.
  assert.equal(h.session.gameFrameCount, 0, 'op20 EventMgr_initTemp resets MainFrame[0] to 0');
  assert.equal(h.sandbox.rop2Mini, null, 'minigame mounts on the following loadWhat-6 callback');
  assert.equal(h.miniFrames.length, 0, 'op20 retirement returns 0 without drawing minigame');

  // Drive 6 scheduled callbacks: callback 1 is loadWhat-6 (frame 1), callbacks 2..6 are frames 2..6.
  for (let i = 0; i < 6; i += 1) {
    t += 50;
    await h.pumpAt(t);
  }

  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.sandbox.canvas.dataset.rop2MiniError, undefined);
  assert.ok(h.sandbox.rop2Mini, 'slot-2 minigame mounted');
  assert.equal(h.miniFrames.length, 6, 'exactly one minigame render per callback starting at loadWhat-6');
  assert.equal(h.miniFrames[0].creationFrame, 1, 'minigame initialized at loadWhat-6 MainFrame = 1');
  assert.deepEqual(
    h.miniFrames.map((f) => f.gameFrameCount),
    [1, 2, 3, 4, 5, 6],
    'first six rendered intro frames use MainFrame 1..6',
  );
  assert.deepEqual(
    h.miniFrames.map((f) => f.arrowVisible),
    [true, true, true, true, false, false],
    'popup down-arrow matches native MainFrame % 10 <= 4 phases [1..6]',
  );
});

test('S21-09 slow minigame art load holds the single loadWhat-6 callback at MainFrame=1 without advancing extra guest frames', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createMinigameEntryHarness({ startClock: 80000 });
  let t = await h.advanceRoom5LockEventToMinigame(80000);
  assert.equal(h.session.gameFrameCount, 0);

  // Clear cached minigame art and hold new image loads behind a deferred promise.
  h.cache.clear();
  let releaseArt = null;
  const deferredArt = new Promise((resolve) => { releaseArt = resolve; });
  h.setArtGate(deferredArt);

  const playBeforeLoader = h.session.game.playTimeMs;

  // Start the loadWhat-6 callback at t + 50: MainFrame steps 0 -> 1, art remains pending.
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.gameFrameCount, 1, 'loadWhat-6 callback steps MainFrame 0 -> 1');
  assert.equal(h.sandbox.rop2Mini, null, 'minigame not mounted yet while art is pending');
  assert.equal(h.sandbox.rop2MiniMounting, true, 'loadWhat-6 mount is in flight');
  assert.equal(h.sandbox.rop2FrameBusy, true, 'frame owner holds loadWhat-6 callback until mount settles');
  const playAfterLoaderHead = h.session.game.playTimeMs;
  assert.equal(playAfterLoaderHead, playBeforeLoader + 50, 'loadWhat-6 counted one 50 ms frame');

  // Simulate slow network latency across 4 rAF ticks + a direct slice attempt:
  for (let i = 0; i < 4; i += 1) {
    t += 50;
    await h.pumpAt(t);
  }
  h.sandbox.rop2GameSlice(50);
  await flushAsync();

  assert.equal(h.session.gameFrameCount, 1, 'slow art load adds zero extra MainFrame increments');
  assert.equal(h.session.game.playTimeMs, playAfterLoaderHead, 'slow art load accrues zero extra guest callbacks');
  assert.equal(h.miniFrames.length, 0, 'no minigame paint before resources finish');

  // Resolve minigame art: the in-flight loadWhat-6 callback finishes and paints frame 1 with arrow visible.
  h.setArtGate(null);
  releaseArt();
  await flushAsync();

  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.sandbox.canvas.dataset.rop2MiniError, undefined);
  assert.equal(h.sandbox.rop2FrameBusy, false, 'loadWhat-6 callback settled after art resolved');
  assert.ok(h.sandbox.rop2Mini, 'slot-2 minigame mounted');
  assert.equal(h.miniFrames.length, 1, 'loadWhat-6 callback rendered the initialized intro frame');
  assert.equal(h.miniFrames[0].gameFrameCount, 1, 'first rendered minigame frame is MainFrame 1');
  assert.equal(h.miniFrames[0].arrowVisible, true, 'first rendered minigame intro frame has visible arrow');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r2-minigame-exit-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r2-minigame-exit-loader", async () => {
/** S21-06 — finishing a minigame stages LoadFrame(4) and retains the final
 *  minigame framebuffer until the next callback reloads its room.
 *
 *  Native libroomofprey2.arm32:
 *   - MiniGame_ExitMiniGame @0x67ee8 sets the SUC/FAIL switch, calls
 *     GameFrame_TimerPause(1) @0x430c0 (@0x67f28), copies _curMapNum into
 *     _mapToLoad (@0x67f40-0x67f44), calls LoadFrame_setLoadWhat(4) @0x5b598
 *     (@0x67f34/@0x67f48 -> LoadFrame_Initialize @0x5b45c + LoadFrame_SetElementFunc
 *     @0x5b53c), and tail-calls MiniGame_Finalize @0x67db4 (@0x67f50).
 *   - MiniGame_Render @0x68620 calls MiniGame_Process @0x68604 (@0x68654),
 *     tests [_miniGameInfo] == 0 (@0x68658-0x68660), and returns without
 *     drawing so the last minigame frame remains in _lcdG.
 *   - LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullKey @0x5b888
 *     and MainFrame_NullPoint; LoadFrame_Render @0x5b5d8 returns without
 *     drawing while _bShowBlack == 0 (loadWhat 4).
 *   - The following timerCB callback runs LoadFrame_Process @0x5b6f8 arm 4
 *     (@0x5b7dc-0x5b7e0 -> GameFrame_changeFreeRes @0x44c60 +
 *     GameFrame_changeLoadRes @0x44c2c) and LoadFrame_Finalize @0x5b6d0
 *     (EventMgr_onMsgMapLoaded @0x3fe50).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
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

function drainSessionToIdle(session, maxSteps = 500) {
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < maxSteps) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue?.length ?? 0, 0);
}

function createMinigameExitHarness(initialSceneId = 5) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.enterMap(initialSceneId);

  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const counters = {
    syncScene: 0,
    renderRoom: 0,
    resetWorldNav: 0,
    overlays: 0,
    miniPaint: 0,
    lastFramebufferOwner: 'boot',
  };
  let repaintChain = Promise.resolve();

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2GameFrameOwnsKeys',
    'rop2PollRoomTimerAfterInput',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrameHead',
    'rop2WorldTouchFrameHead',
    'rop2MiniKeyForEvent',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2GameSlice',
    'syncRoP2SurfaceTransitions',
    'rop2PaintFrame',
    'rop2RepaintNow',
    'routeRoP2LogicalTap',
  ];
  const decls = extractDeclarations(appSrc, fnNames);
  const keydownCode = extractPack2KeydownHandler(appSrc);

  const rop2 = {
    session,
    content: { items: [], keywords: [], chars: [], profiles: [], textBanks: {} },
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {
      counters.syncScene += 1;
    },
    renderRoom: async () => {
      counters.renderRoom += 1;
      counters.lastFramebufferOwner = `room:${session.mapId}:gen${session.loaderGeneration}`;
      return {
        mapId: session.mapId,
        spritesDrawn: 0,
        partsDrawn: 0,
        bgW: 240,
        bgH: 206,
        mapDeleted: false,
        mapFade: 255,
        camFx: 0,
        fx: false,
        cellsAdvanced: false,
      };
    },
  };

  const scope = {
    Date,
    Math,
    Number,
    String,
    JSON,
    Promise,
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS,
    ROP2_MG_POPUP,
    ROP2_MG_SUC_SWITCH,
    ROP2_MG_FAIL_SWITCH,
    ROP2_DRAW_BACK: {},
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    getSwitchEvent,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    rop2MiniGameProcessFrame,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt: () => {},
    paintRoP2Minigame: (_ctx, plan) => {
      counters.miniPaint += 1;
      counters.lastFramebufferOwner = `minigame:${plan?.popup ?? 'unknown'}`;
      return { popup: plan?.popup ?? null };
    },
    resolveRoP2InstalledElementOwner,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2BrowserKeyIntent,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameFrameKeyPressed,
    rop2GameFrameKeyProcTail,
    rop2MiniGameKeyPressed,
    getRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    gate: { isCurrent: () => true },
    token: 's21-06',
    document: { getElementById: () => null },
    renderer: { ctx: {} },
    canvas,
    rop2,
    rop2Session: {
      minigameCreateCtx(slot) { return session.minigameCreateCtx(slot); },
      minigameResolve(pack) { return session.resolveMinigame(pack); },
      minigameAdvanceClock(deltaMs, clock) { return session.advanceGameClock(deltaMs, 1, clock); },
    },
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing session method ${name}`);
      return fn;
    },
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2MenuLoading: null,
    rop2MenuKeyConsumed: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2OptOverlay: null,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldNav: { mapId: initialSceneId, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } },
    rop2WorldNavPublished: '',
    rop2WorldOkDue: false,
    rop2PrevWait: null,
    rop2RepaintChain: Promise.resolve(),
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2KeyLatch: keyLatch,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldInputOpenAtIdle: () => true,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    ensureRoP2MiniArt: async () => ({ images: {}, banks: {}, sprites: {}, spriteImages: {}, texts: {}, font: null }),
    rop2RepaintAfterTap: ({ scheduled = false } = {}) => {
      repaintChain = repaintChain.then(() => scope.rop2RepaintNow({ scheduled }));
      return repaintChain;
    },
    rop2RepaintScheduled: () => scope.rop2RepaintAfterTap({ scheduled: true }),
    paintRoP2Overlays: () => {
      counters.overlays += 1;
    },
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => {},
    rop2MovieSkipArm: async () => {
      session.setSkipEvent(true);
      return 'start-skip';
    },
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {
      counters.resetWorldNav += 1;
      scope.rop2WorldNav = { mapId: session.mapId, view: { showY: 0 }, cursor: { x: 120, y: 100 }, camera: { x: 0, y: 0 } };
    },
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (c) => ({ cursor: c, hover: null, edgeDir: 100 }),
    rop2WorldData: () => ({}),
    rop2GameFrameKeyProcFrame: () => null,
    rop2ReplayLatchedWorldOk: () => {},
    rop2RunWorldOkDone: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    abortRoP2Minigame: () => false,
    rop2Status: () => {},
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
    },
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    drainRoP2Audio: () => {},
    rop2CollectionHub: {
      status: () => ({ mounted: false }),
      tick: () => {},
      handlePointer: () => 'none',
      handleKey: () => null,
    },
    rop2Host: null,
  };

  scope.rop2Host = createRoP2HostAdapters({
    ctx: { save() {}, restore() {}, fillRect() {}, drawImage() {}, fillText() {} },
    canvas,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    mapper: { toLogical: (x, y) => ({ x, y }) },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    now: () => 1000,
    content: () => ({ items: [], keywords: [], chars: [], profiles: [], textBanks: {} }),
    assets: () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
    kwImage: () => null,
    createPlayer: () => ({ play: () => Promise.resolve(), pause() {} }),
    globalFrame: () => session.gameFrameCount | 0,
    session: {
      selectState: () => null,
      selectMove: () => {},
      selectShift: () => {},
      selectShowY: () => 0,
      selectConfirm: () => {},
      selectBack: () => {},
      popupState: () => null,
      popupDismiss: () => {},
      gameoverId: () => null,
      gameoverResolve: () => {},
      gameoverFlushEndings: () => true,
      gameoverPlayFrame: () => {},
      gameoverChapterFrame: () => {},
      gameoverStepMainFrame: () => {},
      gameoverFrameCount: () => 0,
      gameoverFinish: () => {},
      creditsPlayFrame: () => {},
      creditsChapterFrame: () => {},
      creditsFinished: () => {},
      resetMainFrame: () => { session.gameFrameCount = 0; },
      collectionMainFrame: () => session.gameFrameCount | 0,
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
    },
    inGame: () => true,
    elementOwner: () => scope.rop2InstalledElementOwner(),
    keyLatch,
    onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch),
  });

  const factory = new Function('scope', `with (scope) {
    ${[...decls.values()].join('\n')}
    const keydown = ${keydownCode};
    return {
      rop2InstalledElementOwner,
      mountRoP2Minigame,
      resolveRoP2Minigame,
      rop2GameSlice,
      rop2PaintFrame,
      rop2RepaintNow,
      routeRoP2LogicalTap,
      keydown,
      getMini: () => rop2Mini,
      getWorldNav: () => rop2WorldNav,
    };
  }`);
  const fns = factory(scope);
  Object.assign(scope, fns);

  return {
    session,
    canvas,
    keyLatch,
    counters,
    scope,
    fns,
    flushRepaints: async () => {
      await Promise.resolve();
      await repaintChain;
      await scope.rop2RepaintChain;
    },
  };
}

test('S21-06: native MiniGame_ExitMiniGame stages LoadFrame(4) and MiniGame_Render skips paint when finalized', () => {
  const binPath = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (!fs.existsSync(binPath)) return;
  const buf = fs.readFileSync(binPath);
  // MiniGame_ExitMiniGame @0x67ee8:
  assert.equal(buf.readUInt32LE(0x67f28), 0xebff6c64, '0x67f28: bl GameFrame_TimerPause(1)');
  assert.equal(buf.readUInt32LE(0x67f34), 0xe3a00004, '0x67f34: mov r0, #4');
  assert.equal(buf.readUInt32LE(0x67f48), 0xebffcd92, '0x67f48: bl LoadFrame_setLoadWhat');
  assert.equal(buf.readUInt32LE(0x67f50), 0xeaffff97, '0x67f50: b MiniGame_Finalize');
  // MiniGame_Render @0x68620:
  assert.equal(buf.readUInt32LE(0x68654), 0xebffffea, '0x68654: bl MiniGame_Process');
  assert.equal(buf.readUInt32LE(0x6865c), 0xe3530000, '0x6865c: cmp r3, #0 (_miniGameInfo)');
  assert.equal(buf.readUInt32LE(0x68660), 0x0afffff7, '0x68660: beq #0x68644 (return without drawing)');
  // LoadFrame_Process @0x5b6f8 arm 4 @0x5b7dc:
  assert.equal(buf.readUInt32LE(0x5b7dc), 0xebffa51f, '0x5b7dc: bl GameFrame_changeFreeRes');
  assert.equal(buf.readUInt32LE(0x5b7e0), 0xebffa511, '0x5b7e0: bl GameFrame_changeLoadRes');
});

test('S21-06: shipped scene-5 slot-2 failure exit stages LoadFrame(4), retains final minigame frame, and reloads room on next callback', async () => {
  const h = createMinigameExitHarness(5);
  const { session, keyLatch, counters, fns } = h;
  drainSessionToIdle(session);
  assert.equal(session.mapId, 5);
  const genBeforeLaunch = session.loaderGeneration;
  assert.equal(genBeforeLaunch, 1);

  // Reach shipped SCR_M_05 function 14 offset 9 (op20[2,1]) through real inspect(8):
  assert.equal(session.inspect(8), true, 'room 5 lock hotspot event 8 dispatches');
  let guard = 0;
  while (session.wait !== 'minigame' && guard++ < 200) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'minigame');
  assert.equal(session.pendingRequest?.slot, 2);

  // Mount slot-2 Digi via the host loader slice:
  fns.rop2GameSlice(50);
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(fns.getMini(), 'slot-2 Digi mounted');
  fns.rop2PaintFrame({ scheduled: true });
  assert.equal(counters.lastFramebufferOwner, 'minigame:intro');

  // Dismiss intro, enter wrong 3-digit code "111", and confirm -> failure popup:
  for (const k of [KEY.OK, KEY.D1, KEY.D1, KEY.D1, KEY.OK]) {
    rop2MiniGameKeyPressed(keyLatch, k);
    fns.rop2GameSlice(50);
    fns.rop2PaintFrame({ scheduled: true });
  }
  assert.equal(fns.getMini()?.state?.popup, 'failure', 'ordinary wrong 111 answer reaches failure popup');
  assert.equal(counters.lastFramebufferOwner, 'minigame:failure');

  // Mutate world nav cursor before exit so we can verify reset is deferred to LoadFrame_Process:
  fns.getWorldNav().cursor = { x: 33, y: 44 };
  counters.syncScene = 0;
  counters.renderRoom = 0;
  counters.resetWorldNav = 0;
  counters.overlays = 0;

  // Callback N: acknowledge the failure popup (MiniGame_ExitMiniGame @0x67ee8):
  rop2MiniGameKeyPressed(keyLatch, KEY.OK);
  fns.rop2GameSlice(50);
  fns.rop2PaintFrame({ scheduled: true });
  await h.flushRepaints();

  assert.equal(fns.getMini(), null, 'MiniGame_Finalize disposed minigame on exit callback');
  assert.equal(session.wait, 'loader', 'exit callback stages LoadFrame instead of reloading room immediately');
  assert.deepEqual(session.pendingLoader, {
    kind: 4,
    targetMapId: 5,
    originMapId: 5,
    reason: 'minigame-exit',
  });
  assert.equal(session.loaderGeneration, genBeforeLaunch, 'loaderGeneration has not incremented on exit callback');
  assert.equal(counters.syncScene, 0, 'syncSceneFromVm did not run on exit callback');
  assert.equal(counters.resetWorldNav, 0, 'world nav cursor/camera reset deferred to LoadFrame_Process');
  assert.deepEqual(fns.getWorldNav().cursor, { x: 33, y: 44 }, 'stale room nav untouched until LoadFrame_Process');
  assert.equal(counters.renderRoom, 0, 'room was NOT painted on the minigame exit callback');
  assert.equal(counters.overlays, 0, 'room HUD overlays were NOT painted over the retained minigame frame');
  assert.equal(counters.lastFramebufferOwner, 'minigame:failure', 'final minigame framebuffer remains visible');
  assert.equal(session.pendingLoader?.reason, 'minigame-exit', 'minigame-exit loader gate owns the retiring boundary');

  // Input boundary while LoadFrame(4) stands: MainFrame_NullPoint and MainFrame_NullKey:
  await fns.routeRoP2LogicalTap(80, 120);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '80,120:loader:null-touch');
  assert.equal(keyLatch.touch, null, 'LoadFrame_SetElementFunc NullPoint drops touch without parking');

  let prevented = 0;
  fns.keydown({
    key: '#',
    target: null,
    preventDefault: () => { prevented += 1; },
    stopPropagation: () => {},
  });
  assert.equal(prevented, 1);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:#:loader:null-key');
  assert.equal(session.skipping, false, '# key during LoadFrame(4) must not arm EventMgr movie skip');
  assert.equal(keyLatch.code, ROP2_NOKEY);

  // Callback N+1: LoadFrame_Process @0x5b6f8 arm 4 reloads room 5 and starts its entry event:
  fns.rop2GameSlice(50);
  fns.rop2PaintFrame({ scheduled: true });
  await h.flushRepaints();

  assert.equal(session.pendingLoader, null, 'LoadFrame_Process consumed pendingLoader');
  assert.equal(session.loaderGeneration, genBeforeLaunch + 1, 'LoadFrame_Process incremented loaderGeneration once');
  assert.equal(session.mapId, 5, 'origin room 5 reloaded');
  assert.equal(session.wait, 'screenFx', 'room 5 entry condition 0 started entry screenFx on loader callback');
  assert.equal(counters.syncScene, 1, 'syncSceneFromVm ran on LoadFrame_Process callback');
  assert.equal(counters.resetWorldNav, 1, 'world nav reset ran on LoadFrame_Process callback');
  assert.deepEqual(fns.getWorldNav().cursor, { x: 120, y: 100 });
  assert.equal(counters.renderRoom, 1, 'reloaded room painted on Callback N+1');
  assert.equal(counters.lastFramebufferOwner, `room:5:gen${genBeforeLaunch + 1}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r3-quickmenu-activation-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r3-quickmenu-activation-render", async () => {
/** S21-04 (round 3) — the QuickMenu activation callback renders its opening
 *  (counter 0) panel.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_KeyProc '3' @0x44fbc runs TimerPause(1) then
 *     QuickMenu_OnMsgOpen(1) @0x7090c inside GameFrame_Process.
 *   - QuickMenu_OnMsgOpen @0x709d8-@0x709e0 calls QuickMenu_setState(mode,1)
 *     @0x6eea4 -> QuickMenu_initFrame @0x6ee78: MainFrame_InitFrame @0x5bf88
 *     stores 0 into MainFrame[0] (@0x5bf94) and q[4] := 1 (@0x6ee94). The
 *     element is installed at @0x70a1c (MainFrame_ElementAt @0x5b980).
 *   - The SAME timerCB @0x68c60 then runs MainFrame_Render @0x5b80c ->
 *     QuickMenu_Render @0x70bfc. Its fade arm reads MainFrame[0] @0x70ce0,
 *     computes u8(frame*30+40) @0x70ce4-@0x70cf4 and draws the backing with
 *     that alpha (drawMainBack @0x7040c, e.g. @0x70eec): counter 0 -> 40.
 *     MainFrame_Process increments the counter only on the NEXT callback, so
 *     the following panels are 70 (counter 1), 100 (counter 2), then the
 *     steady 0x5a = 90 once q[4] clears at @0x70d2c.
 *
 *  The port runs these from src/app.js rop2OpenQuickMenu (the real activation
 *  path) and src/ui/rop2/quickmenu.js (the real element renderer).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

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

const FN_NAMES = [
  'rop2ResetMainFrame',
  'rop2QmWorld',
  'rop2QmSync',
  'rop2QmPublish',
  'rop2OpenQuickMenu',
  'rop2QmAfter',
  'rop2QmTick',
  'paintRoP2QuickMenuPanel',
];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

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

function createQuickMenuHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const renderer = { ctx: makeFakeContext(canvas) };
  const rop2Qm = createRoP2QuickMenu();
  const session = {
    mapId: 126,
    effects: [],
    gameFrameCount: 0,
    game: {
      itemSlots: [],
      useData: [-1, -1],
      useDataChar: 0,
      heroChar: 0,
      cursorType: 0,
      itemSlotsRaw: [],
    },
    cursorItem: -1,
  };
  const rop2 = {
    session,
    content: { textBanks: {}, itemById: new Map(), charById: new Map() },
    setRoomCursorType: () => {},
    roomCursorVisual: () => ({ type: 0, motion: 0 }),
    routeCharRoster: () => [],
    noteGameFrameSetElement: () => {},
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    canvas,
    renderer,
    rop2,
    rop2Qm,
    rop2QmDraws: [],
    rop2MenuArt: { banks: {}, font: {} },
    rop2WorldNav: null,
    rop2FirstDrawPending: false,
    rop2Host: { audio: { handle: () => {} } },
    rop2Menu: { isOpen: () => false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2GameStarted: true,
    ensureRoP2MenuArt: async () => ({ banks: {}, font: {} }),
    installRoP2DefaultFrameRate: () => 50,
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot ?? null),
    createRoP2QuickMenu,
    openRoP2QuickMenu,
    rop2QuickMenuKey,
    rop2QuickMenuTap,
    rop2QuickMenuFrame,
    rop2QuickMenuRender: quickMenuModule.rop2QuickMenuRender,
    paintRoP2QuickMenu,
    describeRoP2AcquisitionDraw,
    paintRoP2Acquisition,
    nativeBag,
    roP2Text,
  };
  vm.createContext(sandbox);
  vm.runInContext(FN_NAMES.map((n) => DECLS.get(n)).join('\n\n'), sandbox);
  const alphas = () => (Array.isArray(sandbox.rop2QmDraws) ? sandbox.rop2QmDraws : [])
    .filter((d) => d[0] === 'arect')
    .map((d) => d[5]);
  return {
    sandbox,
    canvas,
    rop2Qm,
    session,
    qmDraws: () => sandbox.rop2QmDraws,
    alphas,
    open: () => sandbox.rop2OpenQuickMenu(),
    tick: () => sandbox.rop2QmTick(),
    paint: () => sandbox.paintRoP2QuickMenuPanel(),
  };
}

test('S21-04 ELF words: initFrame zeroes MainFrame and the render reads frame*30+40', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf88
  assert.equal(u32(0x6ee80), 0xebffb440, '0x6ee80: bl MainFrame_InitFrame (@0x5bf88)');
  assert.equal(u32(0x6ee94), 0xe5c32004, '0x6ee94: strb r2, [r3, #4] (q[4] := 1)');
  assert.equal(u32(0x5bf94), 0xe5803000, '0x5bf94: str r3, [r0] (MainFrame[0] := 0)');
  // QuickMenu_OnMsgOpen @0x7090c: setState(mode,1) then install
  assert.equal(u32(0x709dc), 0xe3a01001, '0x709dc: mov r1, #1');
  assert.equal(u32(0x709e0), 0xebfff92f, '0x709e0: bl QuickMenu_setState (@0x6eea4)');
  assert.equal(u32(0x70a1c), 0xebffabd7, '0x70a1c: bl MainFrame_ElementAt (@0x5b980)');
  // QuickMenu_Render @0x70bfc fade arm
  assert.equal(u32(0x70cdc), 0xebfef64e, '0x70cdc: bl MainFrame_Get (@0x2e61c)');
  assert.equal(u32(0x70ce0), 0xe5903000, '0x70ce0: ldr r3, [r0] (MainFrame[0])');
  assert.equal(u32(0x70ce4), 0xe3a0601e, '0x70ce4: mov r6, #0x1e (30)');
  assert.equal(u32(0x70ce8), 0xe0060693, '0x70ce8: mul r6, r3, r6');
  assert.equal(u32(0x70cf0), 0xe2866028, '0x70cf0: add r6, r6, #0x28 (40)');
});

test('S21-04: the activation callback paints QuickMenu at MainFrame counter 0, alpha 40', () => {
  const h = createQuickMenuHarness();
  assert.equal(h.open(), 'quickmenu:open');
  assert.equal(h.session.gameFrameCount, 0, 'QuickMenu_initFrame left MainFrame[0] === 0');
  assert.equal(h.rop2Qm.frame, 0, 'the element renderer is at counter 0');
  const draws = h.qmDraws();
  assert.ok(Array.isArray(draws) && draws.length > 0,
    'the activation callback has the counter-0 draw plan (QuickMenu_Render @0x70bfc in the same callback)');
  const alphas = h.alphas();
  assert.ok(alphas.length > 0, 'the panel backing fills are planned');
  assert.ok(alphas.every((a) => a === 40), `counter 0 draws alpha 40, saw ${JSON.stringify([...new Set(alphas)])}`);

  // The real painter consumes that plan on the activation callback.
  h.paint();
  const paint = JSON.parse(h.canvas.dataset.rop2QuickMenuPaint);
  assert.equal(paint.draws, draws.length, 'paintRoP2QuickMenuPanel painted the activation plan');
  assert.ok(paint.fills > 0, 'the panel backing reached the canvas');

  // The NEXT callback's MainFrame_Process reaches counter 1 -> alpha 70.
  h.tick();
  assert.equal(h.rop2Qm.frame, 1);
  assert.ok(h.alphas().every((a) => a === 70), 'counter 1 draws alpha 70');
  h.tick();
  assert.equal(h.rop2Qm.frame, 2);
  assert.ok(h.alphas().every((a) => a === 100), 'counter 2 draws alpha 100');
  h.tick();
  assert.equal(h.rop2Qm.frame, 3);
  assert.ok(h.alphas().every((a) => a === 90), 'the fade latch clears after counter 1 -> steady alpha 90');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r3-release-queue.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r3-release-queue", async () => {
/** S21-03 (round 3) — a key pressed AND released while a room loader owns the
 *  frame must arrive at the guest in that order and leave NO held direction.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - Java_co_kr_eamobile_CletEntry_nativeLoop @0x7cdec locks the MIDAS mutex
 *     at 0x7ce04, runs timerLoop @0x7ce10 and updateScreen @0x7ce18, and
 *     unlocks at 0x7ce24; nativeKeyHandleEvent @0x7ce84 takes the same mutex
 *     at 0x7cea8. A key event therefore cannot overtake the synchronous loader
 *     frame, and DOWN/UP are delivered in queue order.
 *   - GameFrame_KeyPressed @0x43430 stores the code only into the EMPTY latch
 *     (`cmp r2,r3` against 0xFFFFD8F1 = -9999 at 0x43460, store at 0x43478,
 *     press stamps at 0x43484).
 *   - GameFrame_KeyReleased @0x45068 zeroes the press stamps (0x450a8) and
 *     writes -9999 into the latch (0x450cc / 0x450e8).
 *  So a queued DOWN followed by UP leaves the latch empty after the loader and
 *  the cursor never starts moving.
 *
 *  The port's browser load is asynchronous, so accepted inputs wait in
 *  rop2DeferredInputs (src/app.js). These tests execute the REAL document
 *  keydown/keyup listeners, the real deferral FIFO and the real key latch.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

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

/** The arrow body of `document.addEventListener(type, (event) => {...}, true)`
 *  starting at `at` (the pack-2 listeners; app.js also registers pack-1
 *  document listeners earlier). */
function extractListenerAt(src, at, type) {
  assert.ok(at >= 0, `${type} listener present in src/app.js`);
  const arrow = src.indexOf('(event) => {', at);
  const brace = src.indexOf('{', arrow);
  let depth = 1;
  let i = brace + 1;
  while (depth > 0 && i < src.length) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') depth -= 1;
    i += 1;
  }
  return src.slice(arrow, i);
}

const FN_NAMES = [
  'rop2DeferInput',
  'rop2PendingLoadGate',
  'rop2FlushDeferredInputs',
  'rop2KeyReleaseRoute',
  'rop2GameFrameOwnsKeys',
];
const DECLS = extractDeclarations(appSrc, FN_NAMES);
// The pack-2 keydown listener is the one that opens with the lambda188 note;
// its keyup partner is the next document keyup registration after it.
const PACK2_KEYDOWN_AT = appSrc.lastIndexOf(
  "document.addEventListener('keydown'",
  appSrc.indexOf('// v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is'),
);
const PACK2_KEYUP_AT = appSrc.indexOf("document.addEventListener('keyup'", PACK2_KEYDOWN_AT);
const KEYDOWN = extractListenerAt(appSrc, PACK2_KEYDOWN_AT, 'keydown');
const KEYUP = extractListenerAt(appSrc, PACK2_KEYUP_AT, 'keyup');

function createHarness() {
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const listeners = { keydown: [], keyup: [] };
  const document = {
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    dispatchEvent(evt) {
      for (const fn of listeners[evt.type] ?? []) fn(evt);
      return true;
    },
    getElementById: () => null,
  };
  const delivered = [];
  const session = {
    funcQueue: [],
    snapshot: () => ({ wait: null, queue: [], error: null }),
  };
  // A browser does have KeyboardEvent; the replay in rop2FlushDeferredInputs
  // builds one, and without the constructor the fallback event would not even
  // reach the registered listener (the test must observe the real replay).
  class KeyboardEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.key = init.key;
      this.bubbles = init.bubbles === true;
      this.cancelable = init.cancelable === true;
      this.target = null;
      this.defaultPrevented = false;
    }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() {}
  }
  let scenePaintPending = true;
  const rop2 = {
    session,
    menuLoading: null,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => scenePaintPending,
    roomCursorVisual: () => null,
  };
  const sandbox = {
    gate: { isCurrent: () => true },
    token: 1,
    GAME_PACK: { id: 2 },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    document,
    canvas,
    KeyboardEvent,
    rop2KeyLatch: keyLatch,
    rop2,
    rop2MenuKeyConsumed: false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldNav: null,
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    ROP2_NOKEY,
    ROP2_GF_DEFERRED_KEYS: new Set([-16, 0x30, 0x31, 0x33, 0x2a, 0x37, 0x39]),
    rop2GameFrameKeyPressed: (...args) => {
      delivered.push(['press', args[1]]);
      return rop2GameFrameKeyPressed(...args);
    },
    rop2GameFrameKeyReleased: (...args) => {
      delivered.push(['release']);
      return rop2GameFrameKeyReleased(...args);
    },
    rop2PublishRoomCursor: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(),
    rop2DeferredInputs: [],
    rop2InDeferredReplay: false,
    rop2DeferredRedeferred: false,
    // Unreached branches of the real listeners (the loader gate returns first).
    rop2WorldQuikSave: () => 'quicksave',
    rop2IdleCursorReset: () => 'reset',
    rop2OpenQuickMenu: () => 'quickmenu',
    openRoP2ShortMenu: () => Promise.resolve('short'),
    rop2IdleSituEvent: () => Promise.resolve('situ'),
    rop2MovieSkipArm: () => Promise.resolve('skip'),
    routeRoP2LogicalTap: async () => 'tap',
    rop2Host: { audio: { noteGesture: () => {} } },
    rop2WorldInputOpenAtIdle: () => false,
  };
  vm.createContext(sandbox);
  vm.runInContext(`${FN_NAMES.map((n) => DECLS.get(n)).join('\n\n')}\n`
    + `document.addEventListener('keydown', ${KEYDOWN}, true);\n`
    + `document.addEventListener('keyup', ${KEYUP}, true);\n`, sandbox);
  return {
    sandbox,
    canvas,
    keyLatch,
    delivered,
    setScenePaintPending: (v) => { scenePaintPending = v; },
    key(type, key) {
      const evt = {
        type,
        key,
        target: null,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        stopPropagation() {},
      };
      document.dispatchEvent(evt);
      return evt;
    },
  };
}

test('S21-03 ELF words: GameFrame_KeyPressed only fills the empty latch and KeyReleased empties it', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_KeyPressed @0x43430
  assert.equal(u32(0x43450), 0xe3e03c27, '0x43450: mvn r3, #0x2700');
  assert.equal(u32(0x43458), 0xe243300e, '0x43458: sub r3, r3, #0xe (-9999)');
  assert.equal(u32(0x4345c), 0xe5952000, '0x4345c: ldr r2, [r5] (the key latch)');
  assert.equal(u32(0x43460), 0xe1520003, '0x43460: cmp r2, r3 (empty latch only)');
  assert.equal(u32(0x43478), 0xe5856000, '0x43478: str r6, [r5] (store the press)');
  // GameFrame_KeyReleased @0x45068
  assert.equal(u32(0x450a8), 0xe1c300f0, '0x450a8: strd r0, r1, [r3] (zero press stamps)');
  assert.equal(u32(0x450cc), 0xe5823000, '0x450cc: str r3, [r2] (-9999 into the latch)');
  // nativeLoop / nativeKeyHandleEvent share one MIDAS mutex.
  assert.equal(u32(0x7ce04), 0xebfe820b, '0x7ce04: bl MIDAS mutex lock (nativeLoop)');
  assert.equal(u32(0x7cea8), 0xebfe81e2, '0x7cea8: bl MIDAS mutex lock (nativeKeyHandleEvent)');
});

test('S21-03: a DOWN+UP queued behind the room loader replays in order and leaves no held key', async () => {
  const h = createHarness();
  const down = h.key('keydown', 'ArrowRight');
  assert.equal(down.defaultPrevented, true, 'the loader gate consumes the DOWN');
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'nothing is latched while the deferred DOWN waits');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:ArrowRight:defer-loading');

  const up = h.key('keyup', 'ArrowRight');
  const upPrevented = up.defaultPrevented;
  assert.equal(h.keyLatch.code, ROP2_NOKEY);

  h.setScenePaintPending(false);
  h.sandbox.rop2FlushDeferredInputs();
  await Promise.resolve();

  assert.equal(h.keyLatch.code, ROP2_NOKEY,
    'a released direction is NOT left latched (GameFrame_KeyReleased @0x450cc writes -9999)');
  assert.deepEqual(h.delivered, [['press', ROP2_KEY.RIGHT], ['release']],
    'the press is delivered first and its release second');
  assert.equal(upPrevented, true, 'the matching UP is consumed by the same loader queue');
});

test('S21-03: an UP alone during the loader is still delivered after the frame', async () => {
  const h = createHarness();
  // A direction held from BEFORE the loader: the latch stands, then the player
  // releases it while the loader frame owns input.
  h.sandbox.rop2GameFrameKeyPressed(h.keyLatch, ROP2_KEY.LEFT, 1, 1);
  h.delivered.length = 0;
  const up = h.key('keyup', 'ArrowLeft');
  const upPrevented = up.defaultPrevented;
  assert.equal(h.keyLatch.code, ROP2_KEY.LEFT, 'the release also waits for the frame (native queue order)');

  h.setScenePaintPending(false);
  h.sandbox.rop2FlushDeferredInputs();
  await Promise.resolve();

  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'the queued release empties the latch when it is delivered');
  assert.deepEqual(h.delivered, [['release']], 'only the queued UP replays');
  assert.equal(upPrevented, true);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r3-timer-tail-warning.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r3-timer-tail-warning", async () => {
/** S21-V03 (round 3) — reproduce the ORIGINAL's lost chapter warning.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850 runs Map_drawMap @0x45858 (which runs
 *     Cursor_drawCursor -> Cursor_doingOkKey) and then, without re-testing the
 *     owner it just installed, GameFrame_drawTimer(0) @0x45880.
 *   - GameFrame_drawTimer @0x45108 also polls a PAUSED clock: @0x45124 picks
 *     the banked remain and still reaches the alarm compare @0x45740..0x45788.
 *     A crossed threshold clears the minute byte (-1 @0x45798), pauses the
 *     timer (@0x4579c), calls EventMgr_checkAndDoEvent(-1, event) @0x457b0,
 *     releases the key (@0x457b8) and clears the event byte (-1 @0x457bc)
 *     REGARDLESS of the dispatch result.
 *   - EventMgr_checkEvent @0x3f7a8 rejects any new condition while the current
 *     script token [em+0x34] is non-zero (@0x3f7d4..@0x3f7dc -> return 0
 *     @0x3f800). A warning that arrives after the same render started a world
 *     event is therefore discarded for good.
 *
 *  The port used to skip this poll whenever the new snapshot was busy, which
 *  silently repaired the original. src/app.js rop2PollRoomTimerAfterInput now
 *  keeps the OLD GameFrame render's timer tail when the dispatch came from the
 *  render tail (rop2RenderOwnedEventPending) and vm-rop2's pollRoomTimer polls
 *  the paused clock on that path. This test runs the shipped SCR_M_126 maze
 *  timer (3 min limit, 1 min / event 5 alarm) and the shipped door-2 dispatch.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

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

const FN_NAMES = ['rop2PollRoomTimerAfterInput'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

function createTimerTailHarness() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    menuLoading: null,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    chapterClockSampleAt: 0,
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date,
    canvas,
    rop2,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2WorldSaveStep: 0,
    rop2RenderOwnedEventPending: false,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2PollRoomTimerAfterInput'), sandbox);
  const settle = (pick = 1) => {
    for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
      if (session.wait === 'dialogue') {
        while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
        session.requestDialogueAdvance(() => true);
      } else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(pick);
      else if (session.wait === 'delay') session.cutDelay();
      session.tick(50);
    }
  };
  return { session, sandbox, canvas, settle };
}

/** Shipped maze state: SCR_M_126 idle, chapter clock at exactly 60000 ms left
 *  (the strict alarm compare does not fire on equality), one 50 ms frame
 *  charged, then the shipped bottom-edge OK (moveEdge(2)). */
function armThresholdFrame(session) {
  while (session.game.timer2.elapsedMs < 120000) session.tick(50, null, { deferPoll: true });
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 60000,
    'the alarm threshold is reached exactly (strict compare waits)');
  session.tick(50, null, { deferPoll: true }); // this callback's GameFrame_Process frame
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 59950);
  const dispatched = session.moveEdge(2); // Cursor_doingOkKey edge path: TimerPause(1) then onMsgMoveEdge
  assert.equal(dispatched, true);
  assert.equal(session.game.timer2.paused, true, 'the world-event dispatch paused the chapter clock');
}

test('S21-V03 ELF words: the old GameFrame render keeps its timer tail and clears a rejected alarm', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_Render @0x45850: Map_drawMap then drawTimer, no owner re-test
  assert.equal(u32(0x45858), 0xeb006612, '0x45858: bl Map_drawMap');
  assert.equal(u32(0x45880), 0xebfffe20, '0x45880: bl GameFrame_drawTimer (@0x45108)');
  // drawTimer paused arm selects the banked remain and still checks the alarm
  assert.equal(u32(0x45124), 0xe5d43028, '0x45124: ldrb r3, [r4, #0x28] (paused flag)');
  assert.equal(u32(0x45744), 0xe15a0005, '0x45744: cmp sl, r5 (mode 0 alarm arm)');
  assert.equal(u32(0x45758), 0xe3720001, '0x45758: cmn r2, #1 (alarm armed?)');
  assert.equal(u32(0x45798), 0xe5c35000, '0x45798: strb r5, [r3] (minute byte := -1)');
  assert.equal(u32(0x457b0), 0xebffe860, '0x457b0: bl EventMgr_checkAndDoEvent');
  assert.equal(u32(0x457b8), 0xebfffe2a, '0x457b8: bl GameFrame_KeyReleased (-5)');
  assert.equal(u32(0x457bc), 0xe5c65000, '0x457bc: strb r5, [r6] (event byte := -1)');
  // EventMgr_checkEvent @0x3f7a8 rejects while the current token stands
  assert.equal(u32(0x3f7d4), 0xe5942034, '0x3f7d4: ldr r2, [r4, #0x34] (current script token)');
  assert.equal(u32(0x3f7dc), 0x1a000007, '0x3f7dc: bne -> return 0 (reject)');
  assert.equal(u32(0x3f800), 0xe3a00000, '0x3f800: mov r0, #0 (rejected)');
});

test('S21-V03: the render-tail warning is consumed by the old GameFrame timer tail and lost', () => {
  const h = createTimerTailHarness();
  h.settle(0);
  assert.equal(h.session.wait, null, 'shipped entry settles to idle');
  const effectsBefore = h.session.effects.length;

  armThresholdFrame(h.session);

  // This callback's GameFrame_Render is still the one that started the event:
  // rop2RunWorldOkDone marks the render-tail dispatch before it runs.
  h.sandbox.rop2RenderOwnedEventPending = true;
  const polled = h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot());
  assert.equal(polled, true, 'the old render timer tail still polled (GameFrame_drawTimer @0x45880)');

  const t = h.session.game.timer2;
  assert.equal(t.tickAlarmMinutes, -1, 'the crossed minute byte was cleared (@0x45798)');
  assert.equal(t.tickAlarmEventId, -1, 'the event byte was cleared (@0x457bc)');
  assert.equal(t.paused, true, 'the alarm footer pauses the clock (@0x4579c)');
  const alarmEffects = h.session.effects.slice(effectsBefore).filter((e) => e.type === 'timerAlarm');
  assert.equal(alarmEffects.length, 1, 'the warning was attempted once in this render');

  // The busy EventMgr token makes checkAndDoEvent reject it (@0x3f7d4..@0x3f7dc):
  // the event is NOT queued; the prompt script keeps running untouched.
  assert.equal(h.session.wait, 'screenFx', 'the render-tail dispatch still owns the frame');

  // Return to the maze through the shipped second option and let idle frames
  // run: the APK has already discarded the warning, so event 5 never starts.
  h.settle(1);
  assert.equal(h.session.mapId, 126, 'the shipped second option stays in the maze');
  for (let i = 0; i < 6; i += 1) h.session.tick(50);
  const late = h.session.effects.slice(effectsBefore).filter((e) => e.type === 'timerAlarm');
  assert.equal(late.length, 1, 'no retained warning fires after the room returns (event 5 stays discarded)');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'mapReverse' || e.type === 'param1'),
    false, 'the lost warning\'s flashlight script (function 10) never ran');
});

test('S21-V03 / S21-R3-REVIEW-01: paused render tail does not accrue wall time or expire a 50ms remaining timer', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // GameFrame_drawTimer @0x45108 paused arm: uses banked elapsed without MC_knlCurrentTime
  assert.equal(u32(0x45124), 0xe5d43028, '0x45124: ldrb r3, [r4, #0x28] (paused flag)');
  assert.equal(u32(0x45134), 0x0a0001af, '0x45134: beq #0x457f8 (unpaused -> sample wall clock)');
  assert.equal(u32(0x45138), 0xe1c402d0, '0x45138: ldrd r0, r1, [r4, #0x20] (banked elapsed)');
  assert.equal(u32(0x4513c), 0xe1cd05f0, '0x4513c: strd r0, r1, [sp, #0x50] (banked to stack)');
  assert.equal(u32(0x457c0), 0xe5943014, '0x457c0: ldr r3, [r4, #0x14] (limit high)');
  assert.equal(u32(0x45824), 0xe5943010, '0x45824: ldr r3, [r4, #0x10] (limit low)');

  const h = createTimerTailHarness();
  h.settle(0);
  assert.equal(h.session.wait, null, 'shipped entry settles to idle');

  // Run the shipped SCR_M_126 chapter clock down to 50ms remaining
  let guard = 0;
  while ((h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs > 50
    || h.session.wait !== null
    || (h.session.funcQueue?.length ?? 0) > 0) && guard < 10000) {
    guard += 1;
    h.session.tick(50);
  }
  assert.equal(h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs, 50,
    'timer reached exactly 50ms remaining before edge move');
  assert.equal(h.session.wait, null);
  assert.equal(h.session.game.timer2.tickAlarmMinutes, -1, 'one-minute alarm was already consumed');

  // Trigger the bottom edge prompt (moveEdge(2)), which pauses the clock via TimerPause(1)
  const dispatched = h.session.moveEdge(2);
  assert.equal(dispatched, true);
  assert.equal(h.session.game.timer2.paused, true, 'the world dispatch paused the chapter clock');

  // Model a 50ms render clock cost / scheduler gap between the two host Date.now reads
  let wallReads = 0;
  h.sandbox.Date = {
    now: () => {
      wallReads += 1;
      return wallReads === 1 ? 1000000 : 1000050;
    },
  };
  h.sandbox.rop2RenderOwnedEventPending = true;
  const effectsBefore = h.session.effects.length;
  const polled = h.sandbox.rop2PollRoomTimerAfterInput(h.session.snapshot());

  // Immediate verdict during the render tail:
  // Banked remain (50ms) < limit (180000ms) and no wall elapsed added -> must NOT expire
  assert.equal(polled, false, 'paused render tail did not fire expiry or alarm');
  assert.equal(h.session.game.timer2.loaded, true, 'timer remains loaded');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'timer keeps 180000ms limit');
  assert.equal(h.session.game.timer2.limitMs - h.session.game.timer2.elapsedMs, 50, 'timer keeps 50ms remaining');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry'), false,
    'render tail wall time must not emit timerExpiry effect');

  // Answer prompt with shipped second option (stay in maze), returning to maze idle
  h.settle(1);
  assert.equal(h.session.mapId, 126, 'the shipped second option stays in the maze');
  assert.equal(h.session.wait, null, 'maze returns to idle');
  assert.equal(h.session.game.timer2.loaded, true, 'the maze clock remains armed after prompt resumes');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'the maze clock keeps its limit');

  // The clock resumes in maze idle: tick 0 unpauses it, tick 1 advances the remaining 50ms and expires
  h.session.tick(50);
  assert.equal(h.session.game.timer2.paused, false, 'idle room frame unpauses the timer');
  h.session.tick(50);
  assert.equal(h.session.game.timer2.loaded, false, 'timer expires after resume in idle room');
  assert.equal(h.session.effects.slice(effectsBefore).some((e) => e.type === 'timerExpiry'), true,
    'timerExpiry effect fired after resume in idle room');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s21-r3-world-dispatch-render-phase.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s21-r3-world-dispatch-render-phase", async () => {
/** S21-06 (round 3) — a world OK dispatched at the cursor render tail runs the
 *  interpreter's INITIAL tick only; the destination EventMgr render belongs to
 *  the NEXT timer callback.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - Cursor_drawCursor @0x30eb8 runs Cursor_doingOkKey while the OLD
 *     GameFrame_Render draws (@0x31124, item arm @0x31170).
 *   - Cursor_doingOkKey @0x30dd4 pauses the chapter clock (@0x30e10
 *     GameFrame_TimerPause) and calls EventMgr_OnEventMsgOkKey @0x3f9e8
 *     (@0x30e1c).
 *   - EventMgr_checkAndDoEvent @0x3f938 runs exactly ONE EventMgr_tickEvent
 *     (@0x3f96c -> @0x3fa04), installs EventMgr (@0x3f980 -> @0x3f9?? owner),
 *     and returns; it never re-enters the new Render.
 *   - GameFrame_Render @0x45850 returns from Map_drawMap (@0x45858) into its
 *     own UI/timer tail (@0x45880), not EventMgr_Render.
 *  So the first maze door parks a script yield at the end of this callback
 *  with MainFrame and the play-time clock untouched; the following 50 ms
 *  callback is the next interpreter frame.
 *
 *  The port's rop2DrainWorldDispatch (src/app.js) used to run public
 *  session.tick(50) here, which increments MainFrame and charges 50 ms of
 *  play time inside one host callback. These tests execute the real function
 *  over the shipped SCR_M_126 door event (VFS scene 126, condition chunk 2 =
 *  0x08 -> function 8 = 431b0d120000040a01360100020b2e84).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);
const vmMaps = [...scenario.byScene.values()].map((s) => ({
  ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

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

const FN_NAMES = ['rop2DrainWorldDispatch'];
const DECLS = extractDeclarations(appSrc, FN_NAMES);

function createWorldHarness() {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(126);
  const canvas = { width: 240, height: 400, dataset: {} };
  const rop2 = {
    session,
    noteDialogueArt: () => {},
    primeFrameArt: () => {},
    syncSceneFromVm: () => {},
  };
  const sandbox = {
    Math,
    Number,
    String,
    JSON,
    Promise,
    Error,
    Date,
    canvas,
    rop2,
    rop2VmFn: (name) => {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2RepaintAfterTap: async () => session.snapshot(),
    rop2ResetWorldNav: () => {},
    rop2WorldPendingDispatch: null,
  };
  vm.createContext(sandbox);
  vm.runInContext(DECLS.get('rop2DrainWorldDispatch'), sandbox);
  const settleEntry = () => {
    for (let i = 0; i < 900 && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0); i += 1) {
      if (session.wait === 'dialogue') {
        while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) session.completeDialogueReveal?.();
        session.requestDialogueAdvance(() => true);
      } else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else if (session.wait === 'delay') session.cutDelay();
      session.tick(50);
    }
  };
  return { session, sandbox, canvas, settleEntry };
}

test('S21-06 ELF words: the cursor-tail OK dispatch performs one tick and no destination render', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // Cursor_drawCursor @0x30eb8 -> Cursor_doingOkKey
  assert.equal(u32(0x31124), 0xebffff2a, '0x31124: bl Cursor_doingOkKey (@0x30dd4)');
  assert.equal(u32(0x31170), 0xebffff17, '0x31170: bl Cursor_doingOkKey (item-cursor arm)');
  // Cursor_doingOkKey: pause then dispatch OK
  assert.equal(u32(0x30e10), 0xeb0048aa, '0x30e10: bl GameFrame_TimerPause (@0x430c0)');
  assert.equal(u32(0x30e1c), 0xeb003af1, '0x30e1c: bl EventMgr_OnEventMsgOkKey (@0x3f9e8)');
  // EventMgr_checkAndDoEvent @0x3f938: one tick, then install
  assert.equal(u32(0x3f96c), 0xeb000024, '0x3f96c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3f980), 0xebffe885, '0x3f980: bl EventMgr_setElementFunc/owner install');
  // GameFrame_Render @0x45850 keeps its own tail (no EventMgr_Render re-dispatch)
  assert.equal(u32(0x45858), 0xeb006612, '0x45858: bl Map_drawMap');
  assert.equal(u32(0x45880), 0xebfffe20, '0x45880: bl GameFrame_drawTimer (@0x45108)');
});

test('S21-06: shipped SCR_M_126 door2 dispatch does not run a second VM frame in the host callback', async () => {
  const h = createWorldHarness();
  h.settleEntry();
  assert.equal(h.session.wait, null, 'the shipped entry settles to a room-idle GameFrame');
  assert.equal(h.session.mapId, 126);

  const frameBefore = h.session.gameFrameCount;
  const playBefore = h.session.game.playTimeMs;
  const dispatched = h.session.dispatchEvent(2, 2);
  assert.equal(dispatched, true, 'shipped door event 2 (condition chunk 2 = 0x08) dispatched');
  assert.equal(h.session.wait, 'yield', 'function 8 parks the one-frame yield (431b0d120000040a01360100020b2e84)');
  assert.equal(h.session.gameFrameCount, frameBefore, 'dispatch itself takes no MainFrame_Process step');

  await h.sandbox.rop2DrainWorldDispatch({
    verbLabel: 'dispatchEvent(2,2)', kind: 'door', trigger: 2, eventId: 2,
    mapBefore: 126, effectsBefore: h.session.effects.length, dispatched,
  });

  assert.equal(h.session.wait, 'yield',
    'the host tail must NOT consume the yield: EventMgr_checkAndDoEvent @0x3f96c runs one tick only');
  assert.equal(h.session.gameFrameCount, frameBefore,
    'no invented MainFrame_Process increment in the dispatch callback');
  assert.equal(h.session.game.playTimeMs, playBefore,
    'no invented 50 ms play-time charge in the dispatch callback');

  // The NEXT timer callback (one admitted 50 ms frame) is the interpreter step.
  h.session.tick(50);
  assert.equal(h.session.wait, 'delay', 'the following callback resumes the script (op10 delay)');
  assert.equal(h.session.gameFrameCount, frameBefore + 1);
  assert.equal(h.session.game.playTimeMs, playBefore + 50);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-display-nearest.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-display-nearest", async () => {
/** S22-01: pack 2 presents its 240x400 LCD through the native physical quad.
 *
 * APK side: MIDASKernelManager::createTextures 0x806f0..0x80758 builds the
 * screen Texture2D with filter 0 (0x80720 ldrne literal vs 0x80724
 * moveq 0x46000000 + 0x80734 add 0x180000 = 0x46180000 = 9728 GL_NEAREST).
 * Texture2D ctor 0x811e4 builds the float32 quad from the target surface
 * (getWidth2n 0x8119c / getHeight2n 0x81148 size 240x400 to 256x512), and
 * createTexture 0x819c8..0x81a58 applies 9728 to BOTH GL_TEXTURE_MIN_FILTER
 * (0x2801) and GL_TEXTURE_MAG_FILTER (0x2800). update 0x817e4 draws the one
 * TRIANGLE_STRIP with UVs 240/256 and 400/512.
 *
 * The port must present through that same quad, not through CSS scaling of
 * the Canvas2D surface. This test boots the real ?game=2 app, captures the
 * production presenter's GL state and back buffer, and compares the pixels
 * with an independent GL replay of the very same logical frame.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

// Native surface 1001x701: scale = min(1001/240, 701/400) = 1.752500057...
// drawX = trunc((1001 - f32(240*scale)) * 0.5) = 290, drawY = 0,
// right = f32(290 + 420.600006...) = 710.5999755859375, top = 701, bottom = 0.
const NATIVE_QUAD = [290, 0, 710.5999755859375, 0, 290, 701, 710.5999755859375, 701];
const NATIVE_UV = [0, 400 / 512, 240 / 256, 400 / 512, 0, 0, 240 / 256, 0];

test('S22-01 pack 2 presents the 240x400 LCD through the native GL_NEAREST quad', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1001, height: 701 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    // Capture the production presenter's first upload/draw from the page's
    // own WebGL calls (the presenter is created before any page-level hook
    // could run), keeping the exact logical frame it sampled.
    await page.addInitScript(() => {
      globalThis.__s22 = { verts: null, frame: null, pixels: null, W: 0, H: 0, seq: 0, arm: true };
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const bufferSub = proto.bufferSubData;
      proto.bufferSubData = function (target, offset, data) {
        if (data instanceof Float32Array && data.length === 8) {
          globalThis.__s22.verts = Array.from(data);
        }
        return bufferSub.call(this, target, offset, data);
      };
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        const result = draw.apply(this, args);
        const canvas = this.canvas;
        if (canvas?.dataset?.rop2Presentation === 'nearest' && globalThis.__s22.arm) {
          const source = document.getElementById('game');
          // Skip the boot's cleared black surface: the sampling proof needs a
          // real drawn frame (the rating notice / title).
          const frameCtx = source.getContext('2d');
          const probe = frameCtx.getImageData(0, 0, 240, 400).data;
          let lit = false;
          for (let i = 0; i < probe.length; i += 4 * 31) {
            if (probe[i] || probe[i + 1] || probe[i + 2]) { lit = true; break; }
          }
          if (!lit) return result;
          const frame = document.createElement('canvas');
          frame.width = 240; frame.height = 400;
          frame.getContext('2d').drawImage(source, 0, 0);
          const pixels = new Uint8Array(canvas.width * canvas.height * 4);
          this.readPixels(0, 0, canvas.width, canvas.height, this.RGBA, this.UNSIGNED_BYTE, pixels);
          Object.assign(globalThis.__s22, {
            frame, pixels, W: canvas.width, H: canvas.height, seq: globalThis.__s22.seq + 1, arm: false,
          });
          // Freeze the app's frame pump: the compared physical frame and the
          // logical source are now a matched pair. Layout resizes still
          // re-present the retained frame through layout.onchange.
          globalThis.requestAnimationFrame = () => 0;
        }
        return result;
      };
      // Independent reference replay: same logical 240x400 frame, the native
      // 256x512 texture storage, the native UV extents and the native quad.
      globalThis.__s22Replay = ({ quad, uv }) => {
        const state = globalThis.__s22;
        const visible = document.querySelector('[data-rop2-presentation="nearest"]');
        const source = document.getElementById('game');
        const gl = visible.getContext('webgl');
        const W = state.W, H = state.H;
        const min = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER);
        const mag = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER);
        const target = document.createElement('canvas');
        target.width = W; target.height = H;
        const ref = target.getContext('webgl', { alpha: false, antialias: false });
        const shader = (type, text) => {
          const value = ref.createShader(type);
          ref.shaderSource(value, text);
          ref.compileShader(value);
          if (!ref.getShaderParameter(value, ref.COMPILE_STATUS)) throw new Error(ref.getShaderInfoLog(value));
          return value;
        };
        const program = ref.createProgram();
        ref.attachShader(program, shader(ref.VERTEX_SHADER,
          'attribute vec2 p;attribute vec2 t;uniform mat4 m;varying highp vec2 uv;void main(){gl_Position=m*vec4(p,0.,1.);uv=t;}'));
        ref.attachShader(program, shader(ref.FRAGMENT_SHADER,
          'precision highp float;varying highp vec2 uv;uniform sampler2D s;void main(){gl_FragColor=texture2D(s,uv);}'));
        ref.linkProgram(program);
        ref.useProgram(program);
        for (const [name, data] of [['p', quad], ['t', uv]]) {
          ref.bindBuffer(ref.ARRAY_BUFFER, ref.createBuffer());
          ref.bufferData(ref.ARRAY_BUFFER, new Float32Array(data), ref.STATIC_DRAW);
          const attribute = ref.getAttribLocation(program, name);
          ref.enableVertexAttribArray(attribute);
          ref.vertexAttribPointer(attribute, 2, ref.FLOAT, false, 0, 0);
        }
        ref.uniformMatrix4fv(ref.getUniformLocation(program, 'm'), false, new Float32Array([
          2 / W, 0, 0, 0, 0, 2 / H, 0, 0, 0, 0, -1, 0, -1, -1, 0, 1,
        ]));
        ref.bindTexture(ref.TEXTURE_2D, ref.createTexture());
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MIN_FILTER, ref.NEAREST);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_MAG_FILTER, ref.NEAREST);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_S, ref.CLAMP_TO_EDGE);
        ref.texParameteri(ref.TEXTURE_2D, ref.TEXTURE_WRAP_T, ref.CLAMP_TO_EDGE);
        const srcBytes = state.frame.getContext('2d').getImageData(0, 0, 240, 400).data;
        const words565 = new Uint16Array(240 * 400);
        for (let i = 0, p = 0; p < words565.length; i += 4, p += 1) {
          words565[p] = ((srcBytes[i] >> 3) << 11) | ((srcBytes[i + 1] >> 2) << 5) | (srcBytes[i + 2] >> 3);
        }
        ref.pixelStorei(ref.UNPACK_ALIGNMENT, 2);
        ref.texImage2D(ref.TEXTURE_2D, 0, ref.RGB, 256, 512, 0, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, null);
        ref.texSubImage2D(ref.TEXTURE_2D, 0, 0, 0, 240, 400, ref.RGB, ref.UNSIGNED_SHORT_5_6_5, words565);
        // GameSurface.<init> DEX 0x3ca58..0x3caae requests a 5/6/5 EGL target.
        const fbo = ref.createFramebuffer();
        ref.bindFramebuffer(ref.FRAMEBUFFER, fbo);
        const rbo = ref.createRenderbuffer();
        ref.bindRenderbuffer(ref.RENDERBUFFER, rbo);
        ref.renderbufferStorage(ref.RENDERBUFFER, ref.RGB565, W, H);
        ref.framebufferRenderbuffer(ref.FRAMEBUFFER, ref.COLOR_ATTACHMENT0, ref.RENDERBUFFER, rbo);
        if (ref.checkFramebufferStatus(ref.FRAMEBUFFER) !== ref.FRAMEBUFFER_COMPLETE) {
          throw new Error('RGB565 FBO incomplete');
        }
        ref.disable(ref.DITHER);
        ref.viewport(0, 0, W, H);
        ref.clearColor(0, 0, 0, 1);
        ref.clear(ref.COLOR_BUFFER_BIT);
        ref.drawArrays(ref.TRIANGLE_STRIP, 0, 4);
        const expected = new Uint8Array(W * H * 4);
        ref.readPixels(0, 0, W, H, ref.RGBA, ref.UNSIGNED_BYTE, expected);
        let differences = 0, first = null, nonBlack = 0;
        const colors = new Set();
        for (let i = 0; i < expected.length; i += 4) {
          if (expected[i] || expected[i + 1] || expected[i + 2]) nonBlack += 1;
          if (i % (4 * 53) === 0) colors.add(`${expected[i]},${expected[i + 1]},${expected[i + 2]}`);
          if (state.pixels[i] !== expected[i] || state.pixels[i + 1] !== expected[i + 1]
              || state.pixels[i + 2] !== expected[i + 2]) {
            differences += 1;
            if (!first) first = [(i / 4) % W, Math.floor((i / 4) / W)];
          }
        }
        return { differences, first, nonBlack, colors: colors.size, min, mag, verts: state.verts,
          logical: [source.width, source.height], physical: [W, H] };
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?game=2`, { waitUntil: 'domcontentloaded' });
    // Screenshot-free proof that the physical presenter is installed with the
    // device-pixel surface size (midas_bridge 0x1a9e34 -> GL viewport).
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 1001 && canvas?.height === 701;
    }, null, { timeout: 60000 });
    await page.waitForFunction(() => globalThis.__s22?.pixels, null, { timeout: 30000 });

    const result = await page.evaluate(({ quad, uv }) => globalThis.__s22Replay({ quad, uv }),
      { quad: NATIVE_QUAD, uv: NATIVE_UV });

    assert.equal(result.min, 9728, 'GL_TEXTURE_MIN_FILTER is GL_NEAREST (0x2801 <- 9728)');
    assert.equal(result.mag, 9728, 'GL_TEXTURE_MAG_FILTER is GL_NEAREST (0x2800 <- 9728)');
    assert.deepEqual(result.logical, [240, 400], 'the Canvas2D raster/input owner stays 240x400');
    assert.deepEqual(result.physical, [1001, 701], 'the presentation surface is the device-pixel stage');
    assert.deepEqual(result.verts, NATIVE_QUAD,
      'the production presenter uploads the native float32 quad (ctor 0x811e4)');
    assert.ok(result.nonBlack > 500, `the captured frame is a real drawn frame (${result.nonBlack} lit pixels)`);
    assert.ok(result.colors > 8, `the captured frame carries real content (${result.colors} sampled colours)`);
    assert.equal(result.differences, 0,
      `physical sampling equals the GL_NEAREST replay of the native quad; first diff ${JSON.stringify(result.first)}`);

    // Second surface: 390x845 (DPR 1) has scale 1.625 and the native integer
    // draw origin drawY = trunc(97.5) = 97; the fractional-rule case above and
    // this truncated-origin case share the one quad rule.
    await page.evaluate(() => { globalThis.__s22.arm = true; });
    await page.setViewportSize({ width: 390, height: 845 });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 390 && canvas?.height === 845 && globalThis.__s22.seq >= 2;
    }, null, { timeout: 30000 });
    const small = await page.evaluate(({ quad, uv }) => globalThis.__s22Replay({ quad, uv }),
      { quad: [0, 98, 390, 98, 0, 748, 390, 748], uv: NATIVE_UV });
    assert.deepEqual(small.physical, [390, 845]);
    assert.deepEqual(small.verts, [0, 98, 390, 98, 0, 748, 390, 748],
      'truncated draw offset 97 (0x1a9eb8 fcvtzu) still rides the native quad');
    assert.equal(small.differences, 0,
      `390x845 sampling equals the native GL_NEAREST replay; first diff ${JSON.stringify(small.first)}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-display-origin.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-display-origin", async () => {
// NativeBridge_surfaceChanged -> display configuration @arm64:0x1a9dc0:
// 0x1a9e64..0x1a9ea4 computes scale = min(W/240, H/400);
// fcvtzu at 0x1a9eb8 and 0x1a9ec0 truncates drawing offsets to integer.
// Texture2D C1 @0x81310..0x81378 positions the quad using these integer offsets.
// FixedRenderGeometry.<init> @DEX:0x3c62c retains floating margins (97.5 / 98.5).
test('S22-03: rop2DisplayGeometry matches native integer draw offsets and float margins', () => {
  // Surface 390x845: drawn height = 650, top offset = 97, top margin = 97, bottom margin = 98
  const geom390 = rop2DisplayGeometry(390, 845);
  assert.equal(geom390.scale, 1.625);
  assert.equal(geom390.drawX, 0);
  assert.equal(geom390.drawY, 97);
  assert.equal(geom390.marginX, 0);
  assert.equal(geom390.marginY, 97.5);

  // Surface 393x852: drawn height = 655, top offset = 98
  const geom393 = rop2DisplayGeometry(393, 852);
  assert.equal(geom393.scale, Math.fround(1.6375));
  assert.equal(geom393.drawX, 0);
  assert.equal(geom393.drawY, 98);
  assert.equal(geom393.marginX, 0);
  assert.equal(geom393.marginY, 98.5);
});

test('S22-03: attachRop2Display positions wrap at integer drawing origin', () => {
  const stage = {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 845 }),
  };
  const wrap = {
    style: {},
    closest: (selector) => (selector === '.stage' ? stage : null),
  };
  const canvas = {
    width: 240,
    height: 400,
    style: {},
    closest: (selector) => (selector === '.frame-wrap' ? wrap : null),
    ownerDocument: {
      documentElement: { dataset: {} },
      defaultView: {
        devicePixelRatio: 1,
        getComputedStyle: () => ({
          paddingLeft: '0px',
          paddingRight: '0px',
          paddingTop: '0px',
          paddingBottom: '0px',
        }),
        addEventListener: () => {},
        matchMedia: () => ({ addEventListener: () => {} }),
      },
    },
  };

  const layout = attachRop2Display(canvas);
  assert.ok(layout);
  assert.equal(wrap.style.position, 'absolute');
  assert.equal(wrap.style.top, '97px');
  assert.equal(wrap.style.left, '0px');
  assert.equal(wrap.style.width, '390px');
  assert.equal(wrap.style.height, '650px');
});

test('S22-03: base fails - CSS flex centering leaves fractional top 97.5 instead of integer 97', () => {
  // At base, CSS flexbox centering places .frame-wrap at:
  const baseFlexTop = (845 - 650) / 2;
  assert.equal(baseFlexTop, 97.5, 'base flex centering leaves fractional 97.5px');

  // Native ARM64 Texture2D quad truncates to 97:
  const nativeDrawY = rop2DisplayGeometry(390, 845).drawY;
  assert.equal(nativeDrawY, 97, 'native APK truncates offset to 97');
  assert.notEqual(baseFlexTop, nativeDrawY);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-keyword-back-zone.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-keyword-back-zone", async () => {
const ROOT = new URL('../', __TESTS_URL);
const appSrc = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Function ${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Function ${name} body is not closed`);
}

function makeMenuHarness(customSrc = appSrc) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu();
  let gameStarted = true;

  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    createRoP2KeyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    get rop2GameStarted() { return gameStarted; },
    set rop2GameStarted(v) { gameStarted = v; },
    rop2WorldSaveStep: 0,
    rop2Qm: { open: false },
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    document: { getElementById: () => null },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400
      ? { key: 'CLR', action: 'notebook' } : null),
    rop2MenuTouchBusy: false,
    rop2: { session: { snapshot: () => ({ wait: null, queue: [] }) } },
  };

  const fns = [
    extractFunction(customSrc, 'routeRoP2LogicalTap'),
  ];
  if (customSrc.includes('function rop2MenuTouchFrame')) {
    fns.push(extractFunction(customSrc, 'rop2MenuTouchFrame'));
  }

  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    if (typeof rop2MenuTouchFrame === 'function') this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    `,
    sandbox,
  );

  return {
    sandbox,
    latch,
    dataset,
    menu,
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepMenuFrame() {
      if (typeof sandbox.rop2MenuTouchFrame === 'function') {
        const parked = sandbox.rop2TakeTouchPoint(sandbox.rop2KeyLatch);
        if (parked) await sandbox.rop2MenuTouchFrame(parked.x, parked.y);
      }
    },
  };
}

// KeywordMenu_checkTouchPoint @0x5a580:
// 0x5a5ac..0x5a5cc tests the full-width bottom band y = H - 9 .. H (391..400)
// via MainFrame_isPointInZone @0x5ba4c, then GameMenu_selectSubTitle @0x45d58.
// No corner softkey: (220, 384) is ignored and the keyword leaf stays open;
// (220, 391) is inside the bottom band and backs out to overview.
test('S22-06: keyword list excludes corner back zone via routeRoP2LogicalTap (x220,y384 inert, y391 cancels)', async () => {
  const h = makeMenuHarness();
  h.menu.open(2); // open tab 2 (KeywordMenu)
  assert.equal(h.menu.state.overview, false, 'keyword leaf is open');
  assert.equal(h.menu.state.installed, 2, 'installed tab is 2');

  // (220, 384) is in the world right softkey zone.
  // routeRoP2LogicalTap must NOT run hitTestRoP2IdleBottom or close the leaf.
  await h.tap(220, 384);
  assert.equal(h.menu.state.overview, false, 'tap does not immediately close keyword menu');
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false, 'keyword leaf remains open after frame step: (220, 384) is inert');

  // (220, 391) is in the bottom band (y >= 391): KeywordMenu_KeyClear triggers and backs out to overview.
  await h.tap(220, 391);
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, 'y=391..399 band cancels and backs out to overview');
});

test('S22-06: other leaves (CharMenu) keep the corner cancel zone active via routeRoP2LogicalTap', async () => {
  const h = makeMenuHarness();
  h.menu.open(1); // open tab 1 (CharMenu)
  assert.equal(h.menu.state.overview, false, 'char leaf is open');

  // CharMenu uses MenuFrame_selectClear which tests the corner zone (x=220, y=384)
  await h.tap(220, 384);
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, '(220, 384) cancels on char leaf and backs out to overview');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-menu-pending-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-menu-pending-latch", async () => {
/** Pack-2 Surface S22: Menu and title pending-point latch and frame boundary.
 *
 * Native ELF libroomofprey2.arm32:
 *  - GameMenu_SetElementFunc @0x45ce4 installs MainFrame_ElementPointXY @0x5bec8.
 *  - MenuFrame_SetElementFunc @0x633c4 tails MainFrame_ElementPointXY @0x63410.
 *  - MainFrame_setTouchPoint @0x5be18 refuses another point when pending signed X > 0.
 *  - GameMenu_checkTouchPoint @0x47208 consumes the point during the menu frame
 *    and ends with MainFrame_initTouchPoint @0x472d4.
 *  - MenuFrame_checkTouchPoint @0x63244 consumes the point during the title menu
 *    frame and ends with MainFrame_initTouchPoint @0x63324.
 *
 * Parity rule (S22-07):
 *  Every owner installed with MainFrame_ElementPointXY stores the tap into the
 *  pending latch, refusing subsequent positive-X taps before consumption.
 *  The owner frame consumes the pending point exactly once.
 */


const ROOT = new URL('../', __TESTS_URL);
const appSrc = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8');

function extractFunction(src, name) {
  const asyncStart = src.indexOf(`async function ${name}(`);
  const start = asyncStart >= 0 ? asyncStart : src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Function ${name} not found in app.js`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Function ${name} body is not closed`);
}

function makeMenuHarness(customSrc = appSrc, { wireLatch = true, menuHost = {}, hasSave = false } = {}) {
  const dataset = {};
  const latch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({
    ...(wireLatch ? {
      keyLatch: latch,
      onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    } : {}),
    ...menuHost,
  });
  let gameStarted = true;

  const titleCtx = {
    publish(k, v) { dataset[k] = String(v); },
    gameTickMs: 50,
    session: { titleActivate() {}, titleHasSave: () => hasSave, titleOnPhase() {} },
    ...(wireLatch ? {
      keyLatch: latch,
      onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    } : {}),
  };
  const title = createRoP2TitleAdapter(titleCtx);
  title.mount();

  const sandbox = {
    canvas: { dataset, width: 240, height: 400 },
    rop2KeyLatch: latch,
    createRoP2KeyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2Menu: menu,
    get rop2GameStarted() { return gameStarted; },
    set rop2GameStarted(v) { gameStarted = v; },
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2OptOverlay: false,
    rop2CollectionHub: { status: () => ({ mounted: false }) },
    rop2Host: {
      audio: { noteGesture() {}, handle() {} },
      title,
    },
    executeRoP2MenuIntent: async () => {},
    renderRoP2MenuFrame: async () => {},
    document: { getElementById: () => null },
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: (x, y) => (x >= 200 && y >= 384 && y <= 400
      ? { key: 'CLR', action: 'notebook' } : null),
    rop2MenuTouchBusy: false,
    rop2: { session: { snapshot: () => ({ wait: null, queue: [] }) } },
  };

  const fns = [
    extractFunction(customSrc, 'routeRoP2LogicalTap'),
  ];
  if (customSrc.includes('function rop2MenuTouchFrame')) {
    fns.push(extractFunction(customSrc, 'rop2MenuTouchFrame'));
  }
  if (customSrc.includes('function rop2PreGameTouchFrameHead')) {
    fns.push(extractFunction(customSrc, 'rop2PreGameTouchFrameHead'));
  }

  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.routeRoP2LogicalTap = routeRoP2LogicalTap;
    if (typeof rop2MenuTouchFrame === 'function') this.rop2MenuTouchFrame = rop2MenuTouchFrame;
    if (typeof rop2PreGameTouchFrameHead === 'function') this.rop2PreGameTouchFrameHead = rop2PreGameTouchFrameHead;
    `,
    sandbox,
  );

  return {
    sandbox,
    latch,
    dataset,
    menu,
    title,
    set gameStarted(v) { gameStarted = v; },
    async tap(x, y) {
      await sandbox.routeRoP2LogicalTap(x, y);
    },
    async stepMenuFrame() {
      if (typeof sandbox.rop2MenuTouchFrame === 'function') {
        const parked = sandbox.rop2TakeTouchPoint(sandbox.rop2KeyLatch);
        if (parked) await sandbox.rop2MenuTouchFrame(parked.x, parked.y);
      }
    },
    stepPreGameFrame() {
      if (typeof sandbox.rop2PreGameTouchFrameHead === 'function') {
        sandbox.rop2PreGameTouchFrameHead();
      }
    },
  };
}

test('S22-07: in-game notebook retains first tap (70,200) and drops second (100,200) before frame', async () => {
  const h = makeMenuHarness();
  h.menu.open();
  assert.equal(h.menu.isOpen(), true);
  // Root notebook tab is 0 (first tab / item leaf)
  assert.equal(h.menu.snapshot().tab, 0);

  // First tap on tab 1 zone (70, 200)
  await h.tap(70, 200);
  assert.equal(h.dataset.rop2SoftkeyTap, '70,200:menu:touch-pending');
  // Latch is occupied, but menu has NOT processed yet (awaits frame)
  assert.equal(h.menu.snapshot().tab, 0);

  // Second tap on tab 2 zone (100, 200) before frame
  await h.tap(100, 200);
  assert.equal(h.dataset.rop2SoftkeyTap, '100,200:menu:touch-dropped');
  assert.equal(h.menu.snapshot().tab, 0);

  // Owner frame consumes pending touch
  await h.stepMenuFrame();

  // Tab 1 was selected; tab 2 was dropped and never selected
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.dataset.rop2SoftkeyTap, '70,200:menu-strip-tab-move');
});

test('S22-07: title menu retains first tap (105,164) and drops second (121,184) before frame', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.title.status().cursor, 0);

  // First tap on row 1 zone (105, 164)
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.equal(h.title.status().cursor, 0, 'cursor unchanged before frame');

  // Second tap on row 2 zone (121, 184) before frame
  await h.tap(121, 184);
  assert.equal(h.dataset.rop2SoftkeyTap, '121,184:title:touch-dropped');
  assert.equal(h.title.status().cursor, 0);

  // Frame consumes first tap
  h.stepPreGameFrame();
  assert.equal(h.title.status().cursor, 1, 'row 1 selected');
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:move');
});

test('S22-06: keyword list ignores the world right-softkey corner (220,384)', async () => {
  const h = makeMenuHarness();
  h.menu.open(2);
  assert.equal(h.menu.state.overview, false, 'keyword leaf is installed');

  await h.tap(220, 384); // world right-softkey corner, not the keyword band
  assert.equal(h.dataset.rop2SoftkeyTap, '220,384:menu:touch-pending',
    'the router stores the press for the GameMenu owner instead of synthesising CLR');
  assert.equal(h.menu.state.overview, false, 'no press-time CLR');
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false,
    'KeywordMenu_checkTouchPoint @0x5a580 has no corner zone: the leaf stays open');
  assert.equal(h.menu.state.installed, 2);

  await h.tap(220, 391); // the keyword band y=391..399
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true,
    'only the y=391..399 band reaches KeywordMenu_KeyClear and backs out');
});

test('S22-07 base comparison: at base commit, both taps execute immediately and end on second selection', async () => {
  const baseSrc = fs.readFileSync(new URL('src/packs/rop2/index.js', ROOT), 'utf8')
    .replace(
      /const verdict = rop2SetTouchPoint\(rop2KeyLatch, lx, ly(?:\s*,\s*\{[^}]*\})?\)\s*\? 'menu:touch-pending' : 'menu:touch-dropped';[\s\S]*?return;\n {6}\}/,
      `const res = rop2Menu.touch(lx, ly);\n        canvas.dataset.rop2SoftkeyTap = \`\${lx},\${ly}:menu-\${res.verdict}\`;\n        return;\n      }`,
    );

  const baseHarness = makeMenuHarness(baseSrc);
  baseHarness.menu.open();

  await baseHarness.tap(70, 200);
  assert.equal(baseHarness.menu.snapshot().tab, 1, 'at base, first tap changes cursor immediately');

  await baseHarness.tap(100, 200);
  assert.equal(baseHarness.menu.snapshot().tab, 2, 'at base, second tap immediately changes cursor to tab 2');
});

test('S22-07 owner handoff: leaf install clears pending touch point (root -> leaf sequence)', async () => {
  const h = makeMenuHarness();
  h.menu.open();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.state.overview, true, 'root notebook is open');

  // Tap on cancel band (220, 391) stores a pending point for the menu
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'pending touch is latched');

  // OK key installs the item leaf (overview = false).
  // Native MainFrame_ElementPointXY @0x5bec8 calls MainFrame_initTouchPoint,
  // clearing the pending touch point upon installing the new element.
  h.menu.key('OK');
  assert.equal(h.menu.state.overview, false, 'item leaf is installed');
  assert.equal(h.latch.touch, null, 'installing leaf clears the pending touch point');

  // Next menu frame does not consume stale touch
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, false, 'leaf stays open instead of bouncing back to overview');
});

test('S22-07 owner handoff: title phase transitions clear pending touch point', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Park a pending tap
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked');

  // Transitioning phase clears pending touch
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.latch.touch, null, 'title phase transition clears pending touch');
});

test('S22-07 owner handoff base comparison: without latch clearing, pending cancel bounces leaf back to overview', async () => {
  // At base commit, createRoP2NativeMenu was not wired with keyLatch, so leaf install
  // did not clear the pending touch point.
  const h = makeMenuHarness(appSrc, { wireLatch: false });
  h.menu.open();
  assert.equal(h.menu.state.overview, true);

  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null);

  h.menu.key('OK');
  assert.equal(h.menu.state.overview, false);
  // Without latch wiring, pending point remains in latch
  assert.notEqual(h.latch.touch, null, 'at base, leaf install failed to clear pending point');

  // Frame consumes stale point as cancel, bouncing back to overview
  await h.stepMenuFrame();
  assert.equal(h.menu.state.overview, true, 'at base, stale tap bounces back to overview');
});

test('S22-07: SysMenu help and quit stay open on next frame with parked tap (HelpMenu_OnMsgOpen @0x46148, QuitGame_OnMsgOpen @0x45bd8)', async () => {
  const h = makeMenuHarness();
  h.menu.open(5); // SysMenu (tab 5)
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.state.overview, false);
  assert.equal(h.menu.state.installed, 5);

  // 1. Help: select row 2 ('help')
  h.menu.move('down');
  h.menu.move('down');
  assert.equal(h.menu.state.sel, 2);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Confirm ('OK') opens help
  h.menu.confirm();
  assert.notEqual(h.menu.state.help, null, 'help is open');
  assert.equal(h.latch.touch, null, 'HelpMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame does not shut help with stale tap
  await h.stepMenuFrame();
  assert.notEqual(h.menu.state.help, null, 'help stays open on next frame');

  // Back out of help
  h.menu.key('CLR');
  assert.equal(h.menu.state.help, null);

  // 2. Quit: select row 3 ('quit')
  h.menu.move('down');
  assert.equal(h.menu.state.sel, 3);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.equal(h.dataset.rop2SoftkeyTap, '220,391:menu:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Confirm ('OK') opens quit popup
  h.menu.confirm();
  assert.notEqual(h.menu.state.quitV, null, 'quit popup is open');
  assert.equal(h.latch.touch, null, 'QuitGame_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame does not close quit popup
  await h.stepMenuFrame();
  assert.notEqual(h.menu.state.quitV, null, 'quit popup stays open on next frame');
});

test('S22-07: CharInfo and KeywordDsc entry by key clears latch and keeps sub-screen (CharInfoMenu_OnMsgOpen @0x2f53c, KeywordDscMenu_OnMsgOpen @0x59410)', async () => {
  const h = makeMenuHarness(appSrc, {
    menuHost: {
      getCharRoster: () => [0, 1],
      getContent: () => ({ keywords: [{ id: 1, category: 0 }], profiles: [{ id: 10, char: 0 }] }),
      getKeywordSwitch: () => 1,
      isKeywordEnabled: () => true,
    },
  });

  // 1. CharInfo: open menu at tab 1 (CharMenu)
  h.menu.open(1);
  assert.equal(h.menu.state.installed, 1);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Press OK to enter CharInfo
  h.menu.confirm();
  assert.equal(h.menu.state.sub, 'char-info', 'char-info sub-screen open');
  assert.equal(h.latch.touch, null, 'CharInfoMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame keeps char-info
  await h.stepMenuFrame();
  assert.equal(h.menu.state.sub, 'char-info', 'char-info stays open');

  // 2. KeywordDsc: open menu at tab 2 (KeywordMenu)
  h.menu.open(2);
  h.menu.syncExternal({ kwAccess: [2, 2, 2, 2] });
  assert.equal(h.menu.state.installed, 2);

  // Park a tap on cancel band (220, 391)
  await h.tap(220, 391);
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Press OK on keyword enters keyword-dsc
  h.menu.confirm();
  assert.equal(h.menu.state.sub, 'keyword-dsc', 'keyword-dsc sub-screen open');
  assert.equal(h.latch.touch, null, 'KeywordDscMenu_OnMsgOpen ElementPointXY clears pending latch');

  // Next menu frame keeps keyword-dsc
  await h.stepMenuFrame();
  assert.equal(h.menu.state.sub, 'keyword-dsc', 'keyword-dsc stays open');
});

test('S22-07: title confirm->start by key clears pending latch (StartMenu_OnMsgOpen(0) @0x75610 / ElementPointXY)', async () => {
  const h = makeMenuHarness(appSrc, { hasSave: true });
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Enter start phase
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');

  // Select new game (opens confirm popup)
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'confirm');

  // Park a tap before answering
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // Answer "아니오" (No) by key: confirmResolve(false) returns to 'start'
  // Native: NewGame_KeyPressed @0x75610 tails StartMenu_OnMsgOpen(0) -> ElementPointXY
  h.title.handleKey('right'); // cursor to 아니오
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.latch.touch, null, 'answering No to return to start clears pending latch');
});

test('S22-07: CLR in title menu phase keeps a parked tap (MenuFrame_KeyPressed @0x63980 swallows CLR)', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;
  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Park a tap in menu phase
  await h.tap(105, 164);
  assert.equal(h.dataset.rop2SoftkeyTap, '105,164:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked');

  // CLR is swallowed in menu phase
  const res = h.title.handleKey('CLR');
  assert.equal(res, 'none', 'CLR produces no action in title menu');
  assert.notEqual(h.latch.touch, null, 'parked tap is preserved and NOT lost');
  assert.equal(h.latch.touch.x, 105);
  assert.equal(h.latch.touch.y, 164);
});

test('S22-07: cash success OK clears pending latch and keeps shop screen (NetMenu_KeyPressed @0x6d004 -> NetMenu_OnStateMsgOpen @0x6c934 / ElementPointXY)', async () => {
  const h = makeMenuHarness();
  h.gameStarted = false;

  // Advance title to menu phase
  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.tick(50 * 40); // exit motion overruns to menu
  assert.equal(h.title.status().phase, 'menu');

  // Navigate to cash shop (row 4)
  h.title.handleKey('down');
  h.title.handleKey('down');
  h.title.handleKey('down');
  h.title.handleKey('down');
  assert.equal(h.title.status().cursor, 4);
  h.title.handleKey('OK');
  assert.equal(h.title.status().phase, 'cash');
  assert.equal(h.title.status().cash.screen, 'shop');

  // shop -> detail -> confirmA -> confirmB -> pending -> tick -> success
  h.title.handleKey('OK'); // -> detail
  assert.equal(h.title.status().cash.screen, 'detail');
  h.title.handleKey('OK'); // -> confirmA
  assert.equal(h.title.status().cash.screen, 'confirmA');
  h.title.handleKey('OK'); // -> confirmB
  assert.equal(h.title.status().cash.screen, 'confirmB');
  assert.equal(h.title.status().cash.cashBuy, 0); // starts on 아니오
  h.title.handleKey('right'); // toggle to 예
  assert.equal(h.title.status().cash.cashBuy, 1);
  h.title.handleKey('OK'); // -> pending
  assert.equal(h.title.status().cash.screen, 'pending');

  h.title.tick(50);
  h.title.tick(50);
  assert.equal(h.title.status().cash.screen, 'success');

  // Park tap while on success screen
  await h.tap(120, 150);
  assert.equal(h.dataset.rop2SoftkeyTap, '120,150:title:touch-pending');
  assert.notEqual(h.latch.touch, null, 'touch parked in latch');

  // OK on success screen returns to shop
  // Native: NetMenu_KeyPressed @0x6d004 tails NetMenu_OnStateMsgOpen(1,30)
  // which rejoins 0x6c94c -> NetMenu_SetElementFunc -> MainFrame_ElementPointXY -> MainFrame_initTouchPoint
  h.title.handleKey('OK');
  assert.equal(h.latch.touch, null, 'returning to shop from success popup clears pending latch');

  // Step pre-game frame: with latch cleared, the shop screen is preserved and stale tap does not activate detail
  h.stepPreGameFrame();
  h.title.tick(50);
  assert.equal(h.title.status().cash.screen, 'shop', 'screen remains shop after pre-game frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-notebook-open-sync.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-notebook-open-sync", async () => {
/** S22-V01: the notebook owns input in the SAME frame it opens; its art is
 *  resident from the GameFrame load.
 *
 * NATIVE: GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c at
 * 0x44cfc (three Gbm_CreateGbmData 0x4a198/0x4a1ac/0x4a1c0, SP_loadSpResS
 * 0x4a1dc, Text_loadText 0x4a1f0) BEFORE Map_loadMap @0x44d14.
 * GameFrame_KeyProc @0x44ec4 -> 0x45048 GameMenu_OnMsgOpen @0x49ff4 calls
 * only Cursor_setShow / EventMgr_isNtPopup / GameMenu_SetElementFunc: no
 * loader, so every key after the press is acted on by the installed element
 * (GameMenu_KeyPressed @0x49e50; a second CLR closes).
 *
 * The test boots the real ?game=2 host through the production input owners,
 * then makes every later /assets2/ fetch hang. A port that fetches the menu
 * art lazily on first open stays pending there; the fixed port already
 * preloaded it at run start, so the owner installs immediately.
 */

function hangPack2Fetch() {
  const real = globalThis.fetch;
  const hanging = [];
  globalThis.fetch = (url, ...rest) => {
    const path = new URL(String(url), 'http://127.0.0.1/').pathname;
    if (path.startsWith('/assets2/')) {
      hanging.push(path);
      return new Promise(() => {}); // never resolves: the lazy art window
    }
    return real(url, ...rest);
  };
  return hanging;
}

test('S22-V01 the first notebook open installs GameMenu in the same frame', async () => {
  const host = await bootRoP2Host();
  await host.startRunToIdle();
  const hanging = hangPack2Fetch();
  // CLR is latched at the press and spent by the next GameFrame_KeyProc
  // (@0x44ec4 -> 0x45048) — the native owner install happens on that frame.
  host.key('Escape');
  await host.pump(2);
  assert.equal(host.dataset().rop2Menu, 'open',
    'GameMenu_OnMsgOpen @0x49ff4 installs the owner without waiting for art');
  assert.deepEqual(hanging, [],
    'GameMenu_LoadRes @0x4a17c already ran under GameFrame_loadRes @0x44cfc');
  // The next CLR belongs to GameMenu_KeyPressed: it closes (state 2 -> close).
  host.key('Escape');
  await host.pump(3);
  assert.equal(host.dataset().rop2Menu, 'closed', 'the second CLR toggles the notebook closed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-pause-null-texture.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-pause-null-texture", async () => {
/** S22-05: pack 2 reproduces the original pause/resume LCD texture lifecycle.
 *
 * Native (`libroomofprey2.arm32`):
 *  - Java_co_kr_eamobile_CletEntry_nativePauseApp @0x7cf58 calls
 *    MIDASKernelManager deleteTextures at 0x7cf84 and deinitializes GL.
 *  - nativeResumeApp @0x7cfa4 reinitializes projection at 0x7cfc8 and calls
 *    createTextures @0x806f0 at 0x7cfd0; Texture2D::createTexture @0x819c8
 *    passes NULL data to glTexImage2D at 0x81a84..0x81a8c. No
 *    glTexSubImage2D restores the pre-hide LCD.
 *  - MainFrame_ShowNotify @0x5c048 arms the first callback with a 10 ms delay
 *    (MyTimer_setTimer @0x68c04 -> 0x68c34); onDrawFrame can draw the freshly
 *    allocated texture before that callback uploads the game frame.
 *
 * WebGL defines NULL texture storage as zeroes, so pack 2 must show that
 * zero-filled allocation (black) across resume and must not prime the texture
 * from the retained Canvas2D frame. Pack 1's approved ROP1-B106 behaviour is
 * unchanged.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

test('S22-05 pack 2 resume presents the newly allocated NULL texture, not the pre-hide LCD', { timeout: 240_000 }, async () => {
  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 384, height: 642 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      globalThis.__s22p = { draws: 0, allocs: 0, uploads: 0, deletes: 0, hidden: false };
      Object.defineProperty(globalThis.document, 'hidden', {
        configurable: true,
        get: () => globalThis.__s22p.hidden,
      });
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const isRop2 = (gl) => gl?.canvas?.dataset?.rop2Presentation === 'nearest';
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        if (isRop2(this)) globalThis.__s22p.draws += 1;
        return draw.apply(this, args);
      };
      const texImage = proto.texImage2D;
      proto.texImage2D = function (...args) {
        if (isRop2(this) && args.length === 9 && args[8] === null) globalThis.__s22p.allocs += 1;
        return texImage.apply(this, args);
      };
      const texSub = proto.texSubImage2D;
      proto.texSubImage2D = function (...args) {
        if (isRop2(this)) globalThis.__s22p.uploads += 1;
        return texSub.apply(this, args);
      };
      const del = proto.deleteTexture;
      proto.deleteTexture = function (...args) {
        if (isRop2(this)) globalThis.__s22p.deletes += 1;
        return del.apply(this, args);
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/?game=2&patchMode=strict-original`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      return canvas?.width === 384 && canvas?.height === 642 && globalThis.__s22p.draws > 0;
    }, null, { timeout: 60000 });
    // A real drawn frame must be on the physical surface before pausing.
    await page.waitForFunction(() => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      if (lit > 8) {
        // Freeze the pump in the same task that observed the lit frame so the
        // retained lastFrame is this frame, not a later transition.
        globalThis.requestAnimationFrame = () => 0;
        return true;
      }
      return false;
    }, null, { timeout: 60000 });

    const restoreProbe = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const before = { ...globalThis.__s22p };
      const ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
      await new Promise((resolve) => setTimeout(resolve, 50));
      ext.restoreContext();
      await new Promise((resolve) => setTimeout(resolve, 250));
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      return { lit, before, after: { ...globalThis.__s22p } };
    });
    assert.equal(restoreProbe.lit, 0,
      'context restoration draws the recreated NULL texture instead of priming lastFrame');
    assert.equal(restoreProbe.after.uploads, restoreProbe.before.uploads,
      'context restoration performs no glTexSubImage2D upload for pack 2');
    assert.ok(restoreProbe.after.allocs > restoreProbe.before.allocs,
      'context restoration allocates the NULL texture (createTexture 0x819c8)');

    await page.evaluate(() => { globalThis.requestAnimationFrame = () => 0; });
    const pauseProbe = await page.evaluate(async () => {
      const canvas = document.querySelector('[data-rop2-presentation="nearest"]');
      const gl = canvas.getContext('webgl');
      const before = { ...globalThis.__s22p };
      globalThis.__s22p.hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      globalThis.__s22p.hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let lit = 0;
      for (let i = 0; i < pixels.length; i += 4 * 97) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) lit += 1;
      }
      return { lit, before, after: { ...globalThis.__s22p } };
    });
    assert.equal(pauseProbe.lit, 0,
      'resume shows the zero-filled recreated texture until the next game-frame upload');
    assert.equal(pauseProbe.after.uploads, pauseProbe.before.uploads,
      'pause/resume never re-uploads the retained Canvas2D frame');
    assert.ok(pauseProbe.after.deletes > pauseProbe.before.deletes,
      'pause deletes the LCD texture (nativePauseApp 0x7cf84)');
    assert.ok(pauseProbe.after.allocs >= pauseProbe.before.allocs + 2,
      'hide and show each allocate NULL texture storage (createTextures 0x806f0)');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-quickmenu-open-input.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-quickmenu-open-input", async () => {
/** S22-V02: the quick-bag acts on the first key after '3'; its art is
 *  resident from the GameFrame load.
 *
 * NATIVE: GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c at
 * 0x44cfc (three Gbm_CreateGbmData 0x4a198/0x4a1ac/0x4a1c0, SP_loadSpResS
 * 0x4a1dc, Text_loadText 0x4a1f0) BEFORE Map_loadMap @0x44d14.
 * QuickMenu_OnMsgOpen @0x7090c calls Item/Cursor/MenuFrame/QuickMenu_setState
 * and tail-calls MainFrame_ElementPointXY, never a loader; QuickMenu_KeyPressed
 * @0x70a84 dispatches straight on the state byte (jump table 0x70adc..0x70af8)
 * with no loading or loop-counter gate, so CLR closes at once.
 *
 * The test boots the real ?game=2 host through the production input owners,
 * then makes every later /assets2/ fetch hang. The fixed port preloaded the
 * menu art at run start, so the bag's keys, taps and ticks are never held.
 */

function hangPack2Fetch() {
  const real = globalThis.fetch;
  const hanging = [];
  globalThis.fetch = (url, ...rest) => {
    const path = new URL(String(url), 'http://127.0.0.1/').pathname;
    if (path.startsWith('/assets2/')) {
      hanging.push(path);
      return new Promise(() => {}); // never resolves: the lazy art window
    }
    return real(url, ...rest);
  };
  return hanging;
}

test('S22-V02 the first quick-bag open acts on the next key, never a dropped one', async () => {
  const host = await bootRoP2Host();
  await host.startRunToIdle();
  hangPack2Fetch();
  host.key('3');
  await host.pump(2);
  const opened = JSON.parse(host.dataset().rop2QuickMenu ?? '{}');
  assert.equal(opened.open, true, "QuickMenu_OnMsgOpen @0x7090c installs the bag on the '3' KeyProc frame");
  // QuickMenu_KeyPressed @0x70a84 has no loading loop gate: CLR closes.
  host.key('Escape');
  await host.pump(3);
  const closed = JSON.parse(host.dataset().rop2QuickMenu ?? '{}');
  assert.equal(closed.open, false, 'the first key after the open reached QuickMenu_KeyPressed');
  assert.equal(host.dataset().rop2SoftkeyTap, 'key:Escape:quickmenu:close');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-quicksave-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-quicksave-touch", async () => {
/** S22-11: QuikSave_Render consumes the pending point AFTER ProcessSave.
 *
 *  QuikSave_OnMsgOpen @0x45b08 installs MainFrame_ElementPointXY, so a tap
 *  during the saving frame is stored by MainFrame_setTouchPoint @0x5be18.
 *  QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0 FIRST and only
 *  then tests MainFrame_isTouchState @0x46654 and tail-calls
 *  QuikSave_checkTouchPoint @0x45a78 (OK/key -5). QuikSave_KeyPressed @0x45a8c
 *  acknowledges when the NOW-CURRENT step is 1, so a press received while the
 *  state was 2 acknowledges the completion frame it produced — no extra tap.
 */

test('S22-11 a tap during the saving frame acknowledges the completed save frame', () => withStrictOriginalRoP2(async () => {
  const host = await bootRoP2Host();
  await host.startRunToIdle();
  assert.equal(host.dataset().rop2State, 'idle', 'room-idle GameFrame');

  host.key('0'); // GameFrame_KeyProc '0' -> QuikSave_OnMsgOpen(0): step 3
  await host.pump(1); // one QuikSave_Render: ProcessSave 3 -> 2 (저장중)
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2, 'the saving frame is showing');
  assert.equal(host.dataset().rop2QuicksaveAck, undefined, 'not acknowledged yet');

  // Press anywhere before the next frame: the point is stored, not gated.
  host.pointer(100, 200);
  assert.equal(host.dataset().rop2SoftkeyTap, '100,200:quicksave:touch-pending',
    'the press is parked through ElementPointXY');
  assert.equal(JSON.parse(host.dataset().rop2WorldSave).step, 2, 'still the saving frame');

  // Next frame: ProcessSave 2 -> 1 + save, THEN the pending point acks step 1.
  await host.pump(1);
  assert.equal(host.dataset().rop2QuicksaveAck, '1',
    'the stored touch acknowledged the newly completed save (QuikSave_KeyPressed @0x45a8c)');
  assert.equal(host.dataset().rop2WorldSave, 'idle', 'the completion popup closed on that same frame');
  assert.equal(host.dataset().rop2Quicksave, 'saved', 'the deferred GameData_SaveGame write ran');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-safe-area.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-safe-area", async () => {
// NativeBridge surface display configuration @arm64:0x1a9dc0:
// 0x1a9e64..0x1a9ea4 fits complete 240x400 image into available surface with min(W/240, H/400).
// Texture2D::Texture2D @0x811e4 positions quad within supplied physical viewport.
// Android supplied display surface contains all logical rows 0..399 without extra margins pushing controls offscreen.
test('S22-08: CSS defines bounded safe-area content box for pack 2', () => {
  const css = fs.readFileSync(path.join(__TESTS_DIR, '../public/styles.css'), 'utf8');

  assert.match(
    css,
    /html\[data-pack="2"\]:not\(\[data-inspect="1"\]\)\s*\.stage\s*\{[^}]*--rop2-content-height:\s*max\(0px,\s*calc\(var\(--rop2-viewport-height\)\s*-\s*env\(safe-area-inset-top,\s*0px\)\s*-\s*env\(safe-area-inset-bottom,\s*0px\)\)\);/s,
    'pack 2 stage bounds content height by safe area insets',
  );

  assert.match(
    css,
    /html\[data-pack="2"\]:not\(\[data-inspect="1"\]\)\s*\.frame-wrap\s*\{[^}]*width:\s*min\(var\(--rop2-content-width\),\s*calc\(var\(--rop2-content-height\)\s*\*\s*0\.6\)\);/s,
    'pack 2 frame-wrap fits within safe content box',
  );
});

test('S22-08: safe-area geometry ensures softkey row y383..399 stays within visible viewport', () => {
  const width = 400;
  const height = 650;
  const topInset = 44;
  const bottomInset = 34;

  const contentW = width;
  const contentH = height - topInset - bottomInset; // 572
  const scale = Math.min(contentW / 240, contentH / 400); // 1.43
  const frameH = 400 * scale; // 572
  const frameBottom = topInset + frameH; // 616

  // Bottom softkey row 398 in pixels:
  const softkeyY = topInset + (398 / 400) * frameH;
  assert.ok(softkeyY <= height - bottomInset, `softkey row (${softkeyY}) must stay <= ${height - bottomInset}`);
  assert.ok(frameBottom <= height - bottomInset, `frame bottom (${frameBottom}) must stay <= ${height - bottomInset}`);
});

test('S22-08: base fails - unconstrained stage pushes bottom softkeys below viewport', () => {
  const width = 400;
  const height = 650;
  const topInset = 44;

  // At base, .frame-wrap width was min(100vw, 100dvh*0.6) = 390px
  // Height was 390 * (400/240) = 650px.
  // Stage padding added topInset=44px, pushing bottom to 44 + 650 = 694px (> 650px viewport).
  const baseFrameH = 650;
  const baseFrameBottom = topInset + baseFrameH;
  assert.equal(baseFrameBottom, 694);

  // Visible pixels ended at logical row:
  const visibleRows = ((height - topInset) / baseFrameH) * 400;
  assert.ok(visibleRows < 383, `at base visible rows ended at ${visibleRows}, pushing MENU/SKIP y383..399 offscreen`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-touch-projection.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-touch-projection", async () => {
// DEX FixedRenderGeometry.<init> @0x3c62c computes float32 scale and margins.
// FixedRenderGeometry.touchX DEX @0x3c4f8 / touchY DEX @0x3c548:
// float32 mul, div, sub, div, float-to-int truncation, clamp 0..239 / 0..399.
// EventMgr_checkTouchPoint @0x39b04, MainFrame_checkPointSoftKey2 @0x5baa0..0x5bac0:
// Right softkey (SKIP / '#') requires x >= 198 and y >= 383.
test('S22-02: pack-2 touch projection preserves DEX float32 rounding', () => {
  // Surface 490x980: float32 scale = 2.0416667461395264
  const geom490 = rop2DisplayGeometry(490, 980);
  const rect490 = { left: 0, top: 0, width: 490, height: 980 };

  // Double precision ((404.25) * 240) / 490 gives 198.0 (enters SKIP).
  // Native DEX float32 gives 197 (outside SKIP softkey x >= 198; dialogue advances with OK).
  const pt1 = rop2DisplayPoint({ clientX: 404.25, clientY: 878 }, geom490, rect490);
  assert.deepEqual(pt1, { x: 197, y: 390 });

  // Surface 393x852: touch at y=725.6625 gives y=382 (outside y >= 383)
  const geom393 = rop2DisplayGeometry(393, 852);
  const rect393 = { left: 0, top: 0, width: 393, height: 852 };
  const pt2 = rop2DisplayPoint({ clientX: 330, clientY: 725.6625 }, geom393, rect393);
  assert.deepEqual(pt2, { x: 201, y: 382 });
});

test('S22-02: eventLogicalPoint consults rop2DisplayPoint on pack 2', () => {
  const geom490 = rop2DisplayGeometry(490, 980);
  const rect490 = { left: 0, top: 0, width: 490, height: 980 };

  const canvas = {
    getBoundingClientRect: () => rect490,
    rop2DisplayPoint: (ev) => rop2DisplayPoint(ev, geom490, rect490),
  };

  const pt = eventLogicalPoint(
    { clientX: 404.25, clientY: 878, type: 'pointerdown' },
    240,
    400,
    { surface: canvas, packId: 2 },
  );
  assert.deepEqual(pt, { x: 197, y: 390 });
});

test('S22-02: base fails - double precision floor maps 404.25 on 490 to 198 instead of native 197', () => {
  // At base, pack-2 fallback in eventLogicalPoint was:
  // Math.floor(((event.clientX - rect.left) / rect.width) * 240)
  const doubleX = Math.floor((404.25 / 490) * 240);
  assert.equal(doubleX, 198, 'base double-precision mapping yielded 198');

  // Native float32 projection yields 197
  const geom = rop2DisplayGeometry(490, 980);
  const nativePt = rop2DisplayPoint({ clientX: 404.25, clientY: 878 }, geom, { left: 0, top: 0, width: 490, height: 980 });
  assert.equal(nativePt.x, 197, 'native float32 yields 197');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s22-v02-menu-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s22-v02-menu-presentation", async () => {
/** S22-V02: a cold notebook's first frame reaches the LCD before the queued CLR.
 *
 * Native (`libroomofprey2.arm32`):
 *  - timerCB @0x68c60 is one synchronous callback: MainFrame_Process
 *    @0x68c80, MainFrame_Render @0x68c84, then CUSTOM_grpFlushLcd @0x68cb0
 *    (and CheckPlayBGM/CheckAndPlayEffect @0x68cb4/@0x68cb8).
 *  - GameFrame_KeyProc's CLR arm @0x44ec4 pauses both clocks and calls
 *    GameMenu_OnMsgOpen(-1) @0x4504c; the MainFrame_Render of that same
 *    callback dispatches the freshly installed owner's Render, and
 *    GameMenu_Render @0x49918 unconditionally paints drawBack @0x47fd4,
 *    drawTitleIcon @0x47a9c and drawCancel @0x4738c before its touch tail.
 *  - MainActivity$GameSurface.queueKey @0x3d1d4 only posts a runnable through
 *    GLSurfaceView.queueEvent; the queued second CLR cannot run inside the
 *    opening callback, and the completed notebook raster is LCD-flushed
 *    before it is delivered.
 *
 * The port composes the cold notebook on the working Canvas and releases the
 * deferred inputs. The physical presentation is a separate step
 * (renderer.present -> Texture2D update 0x817e4); if it is not performed in
 * that owning Process/Render/flush sequence, the queued CLR closes GameMenu
 * and the next scheduled frame overwrites the working canvas with the room,
 * so no complete notebook raster is ever displayed. This test drives the real
 * browser app: the production title flow starts a new game, the production
 * key listener opens the notebook while its menu-only art is still loading,
 * a second CLR is parked, and the page's own WebGL calls are observed to
 * prove the completed raster is uploaded/drawn before the CLR closes it.
 */

const here = dirname(fileURLToPath(__TESTS_URL));
const ROOT = join(here, '..');
const PUB = join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
};

function mapUrl(urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(PUB, 'index.html');
  if (urlPath === '/styles.css') return join(PUB, 'styles.css');
  if (urlPath.startsWith('/assets2/') || urlPath.startsWith('/assets/')
      || urlPath.startsWith('/icons/')) return join(PUB, urlPath.slice(1));
  if (urlPath.startsWith('/src/') && urlPath.endsWith('.js')) return join(ROOT, urlPath.slice(1));
  return null;
}

async function startServer() {
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const file = mapUrl(urlPath);
      if (!file) { res.writeHead(404); res.end('not found'); return; }
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

function locatePack2Elf(root) {
  const rel = join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = join(root, rel);
  if (existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = join(root, common.stdout.trim(), '..', rel);
    if (existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

/** Menu-only art: `i/IMG_GM_T` images no other manifest record reuses.
 *  i/IMG_M_SUB shares 13 of them and is loaded by the title's host art, so
 *  only the unique ones are held; the title splash and the room then load
 *  normally while GameMenu_LoadRes's bank stays in flight. */
function menuOnlyArtUrls(root) {
  const manifest = JSON.parse(readFileSync(join(root, 'public', 'assets2', 'manifest.json'), 'utf8'));
  const record = manifest.records.find((r) => r.name === 'i/IMG_GM_T');
  assert.ok(record, 'i/IMG_GM_T is the GameMenu title bank (GameMenu_LoadRes 0x4a17c)');
  const owners = new Map();
  for (const r of manifest.records) {
    for (const id of r.imageIds ?? []) {
      if (!owners.has(id)) owners.set(id, []);
      owners.get(id).push(r.name);
    }
  }
  const byId = new Map(manifest.images.map((i) => [i.id, i]));
  const urls = [];
  for (const id of record.imageIds ?? []) {
    if ((owners.get(id) ?? []).some((name) => name !== 'i/IMG_GM_T')) continue;
    const image = byId.get(id);
    if (image) urls.push(image.src);
  }
  assert.ok(urls.length > 0, 'i/IMG_GM_T has menu-only images to hold');
  return urls;
}

test('S22-V02 cold notebook frame is uploaded/drawn before the parked CLR closes it', { timeout: 360_000 }, async () => {
  const binPath = locatePack2Elf(ROOT);
  if (existsSync(binPath)) {
    const buf = readFileSync(binPath);
    // timerCB @0x68c60: Process 0x68c80, Render 0x68c84, LCD flush 0x68cb0.
    assert.equal(buf.readUInt32LE(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process');
    assert.equal(buf.readUInt32LE(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render');
    assert.equal(buf.readUInt32LE(0x68cb0), 0xebff08d8, '0x68cb0: bl CUSTOM_grpFlushLcd');
    // GameMenu_Render @0x49918 opens with drawBack 0x47fd4.
    assert.equal(buf.readUInt32LE(0x4991c), 0xebfff9ac, '0x4991c: bl GameMenu_drawBack');
    // GameFrame_KeyProc CLR arm @0x44ec4 -> GameMenu_OnMsgOpen(-1) @0x4504c.
    assert.equal(buf.readUInt32LE(0x44ec4), 0xe3a00001, '0x44ec4: mov r0,#1 (TimerPause)');
    assert.equal(buf.readUInt32LE(0x4504c), 0xeb0013e8, '0x4504c: bl GameMenu_OnMsgOpen');
  }

  const executablePath = chromePath();
  assert.ok(executablePath, 'real Chromium required (set QA_HEADLESS_CHROME_PATH or install Chrome)');
  const { chromium } = await import('playwright-core');
  const heldUrls = menuOnlyArtUrls(ROOT);
  const server = await startServer();
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width: 384, height: 642 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript((heldList) => {
      const probe = globalThis.__s22v02 = {
        held: [], hold: true, uploads: [], draws: [], closedAt: null, sawOpen: false,
      };
      const heldSet = new Set(heldList);
      // A cold GameMenu_LoadRes is a slow browser image request. Defer only the
      // Image src assignment of the menu-only bank; every other request and
      // the room/title art load normally. Releasing runs the production
      // renderer.loadImage -> onload path unchanged.
      const srcDesc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        get() { return srcDesc.get.call(this); },
        set(value) {
          let pathname = null;
          try { pathname = new URL(String(value), location.href).pathname; } catch { pathname = null; }
          if (probe.hold && pathname && heldSet.has(pathname)) {
            probe.held.push({ img: this, value: String(value) });
            return;
          }
          srcDesc.set.call(this, value);
        },
      });
      probe.release = () => {
        probe.hold = false;
        const queued = probe.held.splice(0);
        for (const { img, value } of queued) srcDesc.set.call(img, value);
        return queued.length;
      };
      // Observe the production presenter's physical calls on the pack-2
      // GL_NEAREST surface (Texture2D update 0x817e4). The dataset flags name
      // the frame the working canvas held at that instant: rop2Menu 'open'
      // plus a published rop2MenuPaint audit is a completed notebook raster.
      const proto = globalThis.WebGLRenderingContext?.prototype;
      if (!proto) return;
      const isRop2 = (gl) => gl?.canvas?.dataset?.rop2Presentation === 'nearest';
      const gameDataset = () => document.getElementById('game')?.dataset ?? {};
      const frameState = () => {
        const d = gameDataset();
        return { menu: d.rop2Menu ?? null, paint: d.rop2MenuPaint ? 1 : 0 };
      };
      const texSub = proto.texSubImage2D;
      proto.texSubImage2D = function (...args) {
        if (isRop2(this)) probe.uploads.push(frameState());
        return texSub.apply(this, args);
      };
      const draw = proto.drawArrays;
      proto.drawArrays = function (...args) {
        if (isRop2(this)) probe.draws.push(frameState());
        return draw.apply(this, args);
      };
      const watch = (canvas) => {
        const d = canvas.dataset ?? {};
        if (d.rop2Menu === 'open') probe.sawOpen = true;
        if (probe.sawOpen && d.rop2Menu === 'closed' && probe.closedAt === null) {
          probe.closedAt = { uploads: probe.uploads.length, draws: probe.draws.length };
        }
      };
      const attach = () => {
        const canvas = document.getElementById('game');
        if (!canvas) return false;
        new MutationObserver(() => watch(canvas)).observe(canvas, { attributes: true });
        return true;
      };
      if (!attach()) document.addEventListener('DOMContentLoaded', attach, { once: true });
    }, heldUrls);

    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.goto(`${origin}/?game=2`, { waitUntil: 'domcontentloaded' });
    // GameInfo 71 + logo 42 + title intro: the boot splash needs the host art.
    await page.waitForFunction(() => document.getElementById('game')?.dataset?.rop2TitlePhase === 'title', null, { timeout: 150_000 });

    const state = () => page.evaluate(() => {
      const d = document.getElementById('game')?.dataset ?? {};
      return {
        phase: d.rop2TitlePhase ?? null,
        wait: d.rop2State ?? null,
        menu: d.rop2Menu ?? null,
        paint: Boolean(d.rop2MenuPaint),
        soft: d.rop2SoftkeyTap ?? null,
      };
    });

    // Production title flow: any key leaves Title_KeyPressed for the main
    // menu, OK on row 0 opens StartMenu, OK on its first row starts the new
    // game. Then every Enter advances the shipped opening (dialogue/popup/
    // delay/select) until the room idles.
    let started = false;
    for (let i = 0; i < 600 && !started; i += 1) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(120);
      const st = await state();
      if (st.wait === 'idle') started = true;
    }
    assert.ok(started, 'the shipped new game reached room idle');
    // Let the room banner/camera gate open (GameFrame_KeyProc @0x44d84 waits
    // for Map_getCameraState 0 and the em[0x370] banner bit).
    await page.waitForTimeout(6000);

    // First CLR: latch the key, let the production frame owner run
    // GameFrame_KeyProc, then release it. Repeat until the camera/banner gate
    // admits it; the menu must install while its art is still held.
    let opened = false;
    for (let i = 0; i < 20 && !opened; i += 1) {
      await page.keyboard.down('Escape');
      await page.waitForTimeout(300);
      await page.keyboard.up('Escape');
      await page.waitForTimeout(400);
      opened = (await state()).menu === 'open';
    }
    assert.ok(opened, 'the first CLR installed GameMenu');
    const cold = await page.evaluate(() => ({
      held: globalThis.__s22v02.held.length,
      paint: Boolean(document.getElementById('game')?.dataset?.rop2MenuPaint),
    }));
    assert.ok(cold.held > 0, 'GameMenu_LoadRes art is still in flight (cold open)');
    assert.equal(cold.paint, false, 'no notebook frame has painted yet');

    // The second CLR arrives during the cold art fetch: it is parked behind
    // the opening frame (the GL FIFO cannot deliver it inside the callback).
    await page.keyboard.down('Escape');
    await page.waitForTimeout(250);
    await page.keyboard.up('Escape');
    await page.waitForTimeout(150);
    const parked = await state();
    assert.equal(parked.menu, 'open', 'the parked CLR has not closed the notebook yet');
    assert.equal(parked.soft, 'key:CLR:defer-menu-first-frame');

    // Freeze the scheduled pump so only the owning cold-open continuation can
    // present the first frame; the release below is the art request finishing.
    await page.evaluate(() => { globalThis.requestAnimationFrame = () => 0; });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const p = globalThis.__s22v02;
      p.uploads.length = 0;
      p.draws.length = 0;
      p.closedAt = null;
    });
    const released = await page.evaluate(() => globalThis.__s22v02.release());
    assert.ok(released > 0, 'the held menu art request completes');

    await page.waitForFunction(() => document.getElementById('game')?.dataset?.rop2Menu === 'closed', null, { timeout: 30_000 });
    const observed = await page.evaluate(() => ({
      uploads: globalThis.__s22v02.uploads,
      draws: globalThis.__s22v02.draws,
      closedAt: globalThis.__s22v02.closedAt,
      soft: document.getElementById('game')?.dataset?.rop2SoftkeyTap ?? null,
    }));

    // The physical upload of the completed notebook raster, and the GL draw
    // that presents it, both happen while GameMenu is still the open owner
    // and the menu paint audit is published.
    const menuUpload = observed.uploads.findIndex((u) => u.menu === 'open' && u.paint === 1);
    assert.notEqual(menuUpload, -1,
      'a completed notebook raster is uploaded while GameMenu is open');
    const menuDraw = observed.draws.findIndex((d) => d.menu === 'open' && d.paint === 1);
    assert.notEqual(menuDraw, -1,
      'the uploaded notebook texture is drawn while GameMenu is open');
    // Ordering: the close that the parked CLR performs is observed after the
    // upload/draw. A missing marker means the CLR closed the owner before the
    // frame was ever presented.
    assert.ok(observed.closedAt, 'the parked CLR closed GameMenu after the cold load');
    assert.ok(menuUpload < observed.closedAt.uploads,
      `notebook upload ${menuUpload} precedes the queued CLR close at upload ${observed.closedAt.uploads}`);
    assert.ok(menuDraw < observed.closedAt.draws,
      `notebook draw ${menuDraw} precedes the queued CLR close at draw ${observed.closedAt.draws}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-10-state24.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-10-state24", async () => {
      const netManageKey = __imp_0_netManageKey;
      const createRoP2NetManage = __imp_1_createRoP2NetManage;
/** S23-10: NetMenu_KeyPressed case 24 at 0x6ccc8 branches directly to
 *  pop {r4, pc} at 0x6cd78, ignoring all keys (Enter, '5', '1', CLR, arrows).
 *  A player cannot leave the SMS connecting screen with Enter or digit 5.
 */

test('S23-10: SMS connecting state 24 ignores all keys', () => {
  const s = {
    ...createRoP2NetManage(),
    netState: 24,
    cursor: 0,
  };

  const keys = ['OK', '5', '1', 'CLR', 'up', 'down', 'left', 'right'];
  for (const k of keys) {
    const res = netManageKey(s, k);
    assert.equal(res.effect, 'none', `state 24 ignores key ${k}`);
    assert.equal(res.state.netState, 24, `state remains 24 on key ${k}`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-17-cash-price-color.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-17-cash-price-color", async () => {
/** S23-17: Cash shop owned row price color.
 *  Native NetMenu_drawCash @0x6b448-0x6b4ac draws T_CASH[3] 보유 in
 *  0x7b986b (HF_SetColor 8099947 @0x6b464) at CX+0x2d (165, Y);
 *  unowned-unselected price 500원 is #565656.
 *  ROP2_CASH_SHOP.price has owned: '#7b986b'.
 */

test('S23-17: ROP2_CASH_SHOP.price includes owned #7b986b', () => {
  assert.equal(ROP2_CASH_SHOP.price.owned, '#7b986b');
  assert.equal(rop2CashShopGeom().price.owned, '#7b986b');
});

test('S23-17: describeRoP2CashShopDraw renders owned row price as 보유 in #7b986b', () => {
  const plan = describeRoP2CashShopDraw({
    sel: 0,
    labels: ['item0', 'item1'],
    price: '500원',
    ownedLabel: '보유',
    descriptions: ['d0', 'd1'],
    owned: [false, true],
  });

  const texts = plan.draws.filter((d) => d.kind === 'text');
  // Row 0: unowned selected
  const row0Price = texts.find((d) => d.x === 165 && d.y === 155);
  assert.equal(row0Price.text, '500원');
  assert.equal(row0Price.color, '#ffffff');

  // Row 1: owned
  const row1Price = texts.find((d) => d.x === 165 && d.y === 183);
  assert.equal(row1Price.text, '보유');
  assert.equal(row1Price.color, '#7b986b');

  // Name remains #565656
  const row1Name = texts.find((d) => d.x === 113 && d.y === 183);
  assert.equal(row1Name.color, '#565656');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-18-key-dispatch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-18-key-dispatch", async () => {
/** S23-18 regression test:
 *  When the Options overlay is absent (normal title, main menu, Collection),
 *  dispatching digit keys (where mapped is null) must not dereference
 *  null rop2OptOverlay (`rop2OptOverlay?.netmanage`).
 *  Native Title_KeyPressed @0x385e4 does not inspect the key and advances
 *  title motion on any key; Collection digit '0' routes to illustration.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}

class FakeContext {
  constructor() {
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
    this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
  }
  save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
  fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}
class FakeElement {
  constructor(id) {
    this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
    this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
  }
  setAttribute() {} getAttribute() { return null; }
  append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}
class FakeCanvas extends FakeElement {
  constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
  getContext() { return this.context2d; }
}

function installStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const writes = [];
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { writes.push(key); store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true, status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(v) {
      const [w, h] = dimsFor(v);
      this.width = w;
      this.height = h;
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class { constructor() { this.loop = false; } pause() {} play() { return Promise.resolve(); } };
  return { canvas, docListeners, store, writes, rafCallbacks };
}

test('S23-18 digit keys on title and collection without overlay do not throw on null rop2OptOverlay', async () => {
  const { canvas, docListeners, rafCallbacks } = installStubs();
  const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=19");
  void bootPack2();
  let now = 1000;
  let wall = Date.now();
  Date.now = () => wall;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 250;
      wall += 250;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function poll(cond, what) {
    const start = Date.now();
    for (;;) {
      if (cond()) return;
      if (Date.now() - start > 10000) throw new Error(`timed out waiting for ${what}`);
      await pump(1);
    }
  }

  await pump(160); // splash 71 + logo 42 + title settle
  assert.equal(canvas.dataset.rop2TitlePhase, 'title', 'settled on title screen');

  // Title_KeyPressed @0x385e4: native ignores key code and advances to menu on any key.
  // When rop2OptOverlay is null, digit '1' must not throw Cannot read properties of null (reading 'netmanage').
  for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('1');
    await pump(2);
  }
  assert.equal(canvas.dataset.rop2TitlePhase, 'menu', 'digit 1 advances title to menu (rop2OptOverlay null guard)');
  assert.equal(canvas.dataset.rop2HostError ?? '', '', 'no error on title digit 1');

  // Title menu row 0 -> start menu
  key('Enter');
  await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');

  // Start menu: row 3 is Collection
  for (let i = 0; i < 10 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
    key('ArrowDown');
    await pump(2);
  }
  assert.equal(canvas.dataset.rop2TitleSel, 'start:3', 'selected Collection');

  key('Enter');
  await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub');

  // In Collection hub, digit '0' routes to illustration without crashing on null rop2OptOverlay
  key('0');
  await pump(1);
  assert.equal(canvas.dataset.rop2HostError ?? '', '', 'no error on collection digit 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-netmanage.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-netmanage", async () => {
/** Surface S23 (pack 2 network / community / online): NetMenu data-management
 *  machine, layouts and the persisted SMS consent count.
 *
 *  Native rules re-derived from scratch/apk/assets/guest/libroomofprey2.arm32:
 *   - NetMenu_ChangeNetState @0x6a8f0: state 5 writes _isAskConn=1, 7 writes 0,
 *     20 writes 0, 24 writes nothing (0x6aa68/0x6aa7c/0x6aaa8/0x6aa18).
 *   - NetMenu_select @0x6ca30: 4 -> isExistKGData ? 5 : 6 (0x6ca8c-0x6ca98);
 *     5 Yes -> 7, No -> 4 (0x6caa4); 6 <=2 -> consent 20 else menu root
 *     (0x6cad4-0x6caf0); 7 Yes -> 8 + DSP_Connect, No -> 4 (0x6caf4-0x6cb24).
 *   - NetMenu_KeyPressed @0x6cc3c: states 5/7 ignore CLR (0x6cfd8); state 20
 *     -5/'5' -> Network_SMS_Con_Agree @0x6a18c -> state 24 (0x6ce2c);
 *     state 23 -5 increments _iDidAgreeSmsCnt and saves sob (0x6d118..0x6d12c,
 *     0x6ce44); state 8 returns immediately (0x6cd78).
 *   - NetMenu_Render @0x6b9e0: state 24 = popup (0,CY-0x3f,W,0x6a) + SPR_CONN
 *     at (CX,CY-0xa) with NO drawCancel (0x6bcc0-0x6bd4c); state 20/23 =
 *     drawOkCancel/drawOk frames (0,137,240,126); state 6 = drawOk with its
 *     OK row (0,137,240,126; row 289/292); state 4 = drawBox (0,160,240,80).
 *   - Network_CheckConnTime @0x6978c: elapsed > 0xEA60 (60000 ms) -> state 23;
 *     MyTimer_setFrameRateNet @0x68b58 makes the cell cadence 200 ms.
 */


const { createRoP2NetManage, netManageKey, netManageTap } = NM;
const { netManageFrame } = NM;
const { ROP2_NETMANAGE_FRAME_MS, ROP2_NETMANAGE_TIMEOUT_MS } = NM;
const { describeRoP2CashOfflineDraw, ROP2_CASH_OFFLINE, cashOfflineZoneAt } = TITLE;
const describeRoP2SmsConnectingDraw = TITLE.describeRoP2SmsConnectingDraw;

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';
const cashText = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';

function memorySaves() {
  const store = new Map();
  const storage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
  const game = { itemSlots: [], collSwitch: 0 };
  const session = {
    saveGameState: () => game,
    saveItemState: () => ({ itemSlots: [...game.itemSlots], collSwitch: game.collSwitch }),
    saveProfileState: () => ({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] }),
    installRunSave: () => {},
  };
  return { store, saves: createRoP2SavesAdapter({ storage, session }) };
}

const PROFILE = Object.freeze({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] });

test('S23-01/S23-10: both SMS answers enter state 24 with the native frame and strict 60000 ms timeout', () => {
  // State 4 -> 6 (no run save) -> 20: consent opens with _isAskConn=0 (No).
  let s = createRoP2NetManage({ hasRunSave: false });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 20);
  assert.equal(s.cursor, 0, 'ChangeNetState(20) @0x6aaa8 stores 0 -> No selected');

  const no = netManageKey(s, 'OK').state;
  assert.equal(no.netState, 24, 'No still submits the refusal request (Network_SMS_Con_Agree @0x6a18c)');
  let yes = netManageKey(s, 'left').state;
  assert.equal(yes.cursor, 1);
  yes = netManageKey(yes, 'OK').state;
  assert.equal(yes.netState, 24, 'Yes submits the agreement request through the same state 24');

  const plan = describeRoP2SmsConnectingDraw({ connCell: 0 });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 137, 240, 106], 'Render state 24 @0x6bcf0: CY-0x3f, 0x6a');
  const sprite = plan.draws.find((d) => d.kind === 'sprite');
  assert.deepEqual([sprite.sprite, sprite.x, sprite.y], ['CONN', 120, 190], 'SPR_CONN at (CX, CY-0xa) @0x6bd08');
  assert.equal(plan.kind, 'rop2-net-sms-connecting');

  assert.equal(ROP2_NETMANAGE_TIMEOUT_MS, 60000);
  assert.equal(ROP2_NETMANAGE_FRAME_MS, 200);
  let t = no;
  for (let i = 0; i < 1200; i += 1) t = netManageFrame(t, 50).state;
  assert.equal(t.netState, 24, 'strict > 60000: still connecting at exactly 60000 ms');
  t = netManageFrame(t, 50).state;
  assert.equal(t.netState, 23, 'Network_CheckConnTime @0x6978c selects the failure state 23');
});

test('S23-02: save-present chain 5 -> 7 -> 8 reproduces the DSP upload softlock', () => {
  let s = createRoP2NetManage({ hasRunSave: true });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 5, "isExistKGData present -> ChangeNetState(5) @0x6ca98");
  assert.equal(s.cursor, 1, 'ChangeNetState(5) @0x6aa68 writes _isAskConn=1 -> Yes');
  assert.match(describeRoP2NetManageDraw({ netState: 5, cursor: 1, bodyText: skt(1), labels: [sys(0), sys(1)] }).draws.find((d) => d.kind === 'text').text, /^&?데이타 저장하기 기능은/);

  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 7, 'state 5 Yes -> 7 @0x6caa4');
  assert.equal(s.cursor, 0, 'ChangeNetState(7) @0x6aa7c writes 0 -> No');

  const clr7 = netManageKey(s, 'CLR');
  assert.equal(clr7.state.netState, 7, 'CLR has no arm in states 5/7 (0x6cfd8)');

  s = netManageKey(s, 'left').state;
  assert.equal(s.cursor, 1);
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 8, 'state 7 Yes -> ChangeNetState(8) + DSP_Connect @0x6cb24');

  // ORIGINAL-BUG S23-02: state 8 is a reachable softlock.
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  for (const key of ['OK', 'CLR', 'left', 'right']) {
    assert.equal(netManageKey(s, key, strict).state.netState, 8, `state 8 ignores ${key} (@0x6cd78)`);
  }
  for (const pt of [[0, 0], [120, 200], [239, 399], [120, 292]]) {
    assert.equal(netManageTap(s, pt[0], pt[1], strict).state.netState, 8, `state 8 ignores the point ${pt}`);
  }
  const plan8 = describeRoP2NetManageDraw({ netState: 8, cursor: 0, bodyText: skt(4), labels: [] });
  const frame8 = plan8.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame8.x, frame8.y, frame8.w, frame8.h], [0, 160, 240, 80], 'Render state 8 @0x6bf0c uses drawBox');
  assert.equal(plan8.hasCancel, false, 'state 8 does not call drawCancel (0x6be58)');
  assert.deepEqual(plan8.draws.filter((d) => d.kind === 'text').map((d) => [d.text, d.y]), [[skt(4).split(';')[0], 195], [skt(4).split(';')[1], 211]]);
});

test('S23-03: acknowledging SMS failure increments and persists sob byte 11; after three visits consent stops', () => {
  const { saves } = memorySaves();
  assert.equal(saves.readSmsAgreeCount(), 0, 'no sob -> 0');

  for (let cycle = 0; cycle < 3; cycle += 1) {
    let s = createRoP2NetManage({ hasRunSave: false, smsAgreeCount: saves.readSmsAgreeCount() });
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 6, `cycle ${cycle}: no run save -> state 6`);
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 20, `cycle ${cycle}: count ${cycle} <= 2 opens consent`);
    s = netManageKey(s, 'OK').state;
    assert.equal(s.netState, 24);
    for (let i = 0; i < 1201; i += 1) s = netManageFrame(s, 50).state;
    assert.equal(s.netState, 23);
    const ack = netManageKey(s, 'OK');
    assert.equal(ack.effect, 'exit-root');
    assert.equal(ack.ack, true, 'state 23 acknowledgment writes OptMenu_saveFile @0x46690');
    assert.equal(ack.state.smsAgreeCount, cycle + 1);
    assert.ok(saves.saveSmsAgreeCount(ack.state.smsAgreeCount, PROFILE));
    assert.equal(saves.readSmsAgreeCount(), cycle + 1, 'the count survives in sob byte 11');
  }

  let s = createRoP2NetManage({ hasRunSave: false, smsAgreeCount: saves.readSmsAgreeCount() });
  s = netManageKey(s, 'OK').state;
  assert.equal(s.netState, 6);
  const stop = netManageKey(s, 'OK');
  assert.equal(stop.state.netState, 6);
  assert.equal(stop.effect, 'exit-root', 'count 3 > 2 returns to the menu (0x6cae8)');

  // OptMenu_saveFile writes the LIVE count: a later profile save (options)
  // must preserve it rather than resetting it.
  assert.ok(saves.saveProfile({ ...PROFILE }));
  assert.equal(saves.readSmsAgreeCount(), 3, 'saveProfile preserves the stored SMS byte');
});

test('S23-05/S23-06/S23-07/S23-13/S23-14: native notice frames, any-point OK and wrapped paragraphs', () => withStrictOriginalRoP2(() => {
  const plan4 = describeRoP2NetManageDraw({ netState: 4, cursor: 0, bodyText: skt(0), labels: [] });
  const f4 = plan4.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([f4.x, f4.y, f4.w, f4.h], [0, 160, 240, 80], 'drawBox @0x6abb8: (0,CY-0x28,W,0x50)');
  assert.equal(plan4.hasCancel, true);

  const plan6 = describeRoP2NetManageDraw({ netState: 6, cursor: 0, bodyText: skt(2), labels: ['OK'] });
  const f6 = plan6.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([f6.x, f6.y, f6.w, f6.h], [0, 137, 240, 126], 'drawOk @0x6ac60: (0,CY-0x3f,W,0x7e)');
  const rect6 = plan6.draws.find((d) => d.kind === 'sel-rect');
  assert.deepEqual([rect6.x, rect6.y, rect6.w, rect6.h, rect6.selected], [120, 289, 66, 16, true], 'selected OK row @0x6acf4');
  const okLabel = plan6.draws.find((d) => d.kind === 'text' && d.text === 'OK');
  assert.equal(okLabel.y, 292);

  const plan20 = describeRoP2NetManageDraw({ netState: 20, cursor: 0, bodyText: mainm(32), labels: [sys(0), sys(1)] });
  const body20 = plan20.draws.filter((d) => d.kind === 'text' && d.x === 120 && d.y < 250);
  assert.deepEqual(body20.map((d) => d.y), [170, 186, 202, 218], 'T_MAINM[32] wraps at 200 px / 16 px pitch (HF_DrawTextAnchorH2 @0x55188)');

  // NetMenu_checkTouchPoint @0x6a368 states 4/6/23 post OK for ANY point,
  // including the drawn cancel corner (ORIGINAL-BUG S23-07).
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  for (const [state, next] of [[4, 6], [6, 20]]) {
    for (const pt of [[0, 0], [120, 200], [239, 399]]) {
      const r = netManageTap({ netState: state }, pt[0], pt[1], strict);
      assert.equal(r.state.netState, next, `state ${state} tap ${pt} posts OK`);
    }
  }
  assert.equal(netManageTap({ netState: 23, cursor: 1, smsAgreeCount: 0 }, 239, 399).ack, true);

  // S23-13 hit boxes: NetMenu_checkTouchPoint @0x6a5a4 uses CY+0x6f=311 with
  // inclusive h=17, while drawCash paints the 17 rows at Y312..328. The
  // one-pixel strip above the buttons is interactive; Y329 is not.
  assert.deepEqual({ ...ROP2_CASH_OFFLINE.zones.yes }, { x: 50, y: 311, w: 64, h: 17 });
  assert.equal(cashOfflineZoneAt(82, 311), 'yes');
  assert.equal(cashOfflineZoneAt(82, 328), 'yes');
  assert.equal(cashOfflineZoneAt(82, 329), -1);
  const offline = describeRoP2CashOfflineDraw({ cashBuy: 0, bodyText: cashText(11), labels: [sys(0), sys(1)] });
  assert.deepEqual(offline.draws.filter((d) => d.kind === 'sel-rect').map((d) => [d.y, d.h]), [[312, 17], [312, 17]]);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
