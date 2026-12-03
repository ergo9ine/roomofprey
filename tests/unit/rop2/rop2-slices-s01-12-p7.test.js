// Consolidated unit suite (18 source files): tests/unit/rop2/rop2-slices-s01-12-p7.test.js
import { setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/core/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { setSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { cursorHandoffRescanRoP2 } from '../../../src/packs/rop2/core/cursor.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { backgroundName, decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { effectBlendTableValue } from '../../../src/packs/rop2/render/effects.js';
import { describeRoP2MenuDraw, paintRoP2Menu } from '../../../src/packs/rop2/render/menu.js';
import { rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/ui/host/acquisition.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/ui/host/select.js';
import { createRoP2KeyLatch, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { rop2BrowserKeyIntent, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { APP_SRC, buildHostHarness, extractFunction } from '../../helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { makeSoftwareCanvas } from '../../helpers/rop2-pixel-oracle.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalRoP2(fn) {
  __p2StrictSet(__p2StrictPol);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      return res.finally(() => __p2StrictSet(null));
    }
    __p2StrictSet(null);
    return res;
  } catch (err) {
    __p2StrictSet(null);
    throw err;
  }
}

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

// --- tests/rop2-s10-r3-02-untimed-choice-hide-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r3-02-untimed-choice-hide-playtime", async () => {
/** S10-02 — Resuming an untimed choice retains the hidden playtime interval.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_setSelect @0x3c690 (0x3c6c4..0x3c6dc):
 *     a zero timer operand sets SEL+0x18 = -1 and arms STimer with limit -1000,
 *     producing a valid untimed selection that never expires.
 *   - EventMgr_OnMsgEvent @0x39b9c (0x39bb8..0x39be8):
 *     installs MainFrame_GameShowNotifySM @0x5bfe8 and MainFrame_GameHideNotifySM
 *     @0x5c01c, which only resume/stop audio and never call GameFrame_PlaytimePause
 *     @0x42f98 or GameFrame_TimerPause @0x430c0 (unlike GameFrame_HideNotify @0x43158).
 *   - GameFrame_PlaytimePause @0x42f98 (0x42fd4..0x42ff8) and
 *     MIDASKernelManager::currentTime @0x80a14:
 *     because playtime stays unpaused across an EventMgr hide, the entire wall-clock
 *     interval spent backgrounded during an untimed choice is banked into _lPlayTime.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

async function createUntimedChoiceHideHarness({ startClock = 100000 } = {}) {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });
  const s = boot.session;

  // Reach first-play untimed choice SCR_M_00 F24+431 (body 118, timer 0) honestly.
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.mapId, 0);
  assert.equal(s.dialogue?.textId, 118);
  assert.equal(s.select?.timerTotalSec, 0, 'SCR_M_00 F24+431 is an untimed choice');
  assert.equal(s.select?.timerLimitMs, -1000);

  let clock = startClock;
  const rop2 = {
    session: s,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: startClock,
    collSaveBusy: false,
  };
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    String,
    gate: { isCurrent: () => true },
    token: 's10-02',
    canvas,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => {
      const fn = s[name];
      if (typeof fn !== 'function') throw new Error(`missing ${name}`);
      return fn;
    },
    rop2HostBoundary: { flush() {} },
    rop2Host: {
      title: { hideNotify() {}, showNotify() {}, networkHide() {} },
      audio: { suspend() {}, resume() {} },
      gameover: { status: () => ({ mounted: false, playtimePaused: false }) },
    },
    rop2Menu: { isOpen: () => false, networkHide() {} },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    rop2KeyLatch: createRoP2KeyLatch(),
    rop2TakeTouchPoint,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: startClock,
    rop2WorldSaveStep: 0,
    rop2GameSlice: () => true,
    rop2OptOverlay: null,
    rop2ResumeInputFrameDone: () => {},
    getRoP2FrameSliceMs: () => 50,
    setRoP2FrameSliceMs: () => {},
    rop2ApplyNetworkCadence: () => {},
  };

  const fns = [
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'rop2OnAppHide',
    'rop2OnAppShow',
    'rop2ResumeInputFrameDone',
    'rop2FrameOwnerOnce',
  ].map((name) => extractFunction(APP_SRC, name));
  vm.runInNewContext(
    `${fns.join('\n\n')}
    this.hide = rop2OnAppHide;
    this.show = rop2OnAppShow;
    this.frame = rop2FrameOwnerOnce;`,
    sandbox,
  );

  return {
    session: s,
    canvas,
    setClock: (ms) => { clock = ms; },
    hide: () => sandbox.hide(),
    show: async () => {
      sandbox.show();
      await sandbox.frame(clock);
    },
  };
}

test('S10-02: ELF pins EventMgr_setSelect timer=0 -> -1/-1000 and sound-only EventMgr hide/show callbacks', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_setSelect @0x3c6c4..0x3c6e0: timer==0 sets limit=-1000 (0x83000000 >> 21) and SEL+0x18=-1.
  assert.equal(u32(0x3c6c8), 0xe3530000, '0x3c6c8: cmp r3, #0');
  assert.equal(u32(0x3c6dc), 0xe1a00ac0, '0x3c6dc: asr r0, r0, #0x15 (-1000)');
  assert.equal(u32(0x3c6e0), 0xe3e01000, '0x3c6e0: mvn r1, #0 (-1)');

  // MainFrame_GameShowNotifySM @0x5bfe8 and MainFrame_GameHideNotifySM @0x5c01c only touch audio.
  assert.equal(u32(0x5c008) >>> 24, 0xea, 'GameShowNotifySM @0x5c008 tail-calls SM_PlayBg');
  assert.equal(u32(0x5c038) >>> 24, 0xea, 'GameHideNotifySM @0x5c038 tail-calls SM_StopSound');

  // Contrast: GameFrame_HideNotify @0x43158 explicitly calls PlaytimePause(1) @0x42f98.
  assert.equal(blTarget(0x43164), 0x42f98, '0x43164: bl GameFrame_PlaytimePause');
});

test('S10-02: hiding and resuming fresh-play untimed choice SCR_M_00 F24+431 accrues the 10-second hidden playtime interval without throwing', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const h = await createUntimedChoiceHideHarness({ startClock: 100000 });
  const { session: s, canvas } = h;
  const playBefore = s.game.playTimeMs;

  h.setClock(100000);
  h.hide();
  assert.equal(canvas.dataset.rop2Hidden, '1');

  h.setClock(110000);
  await h.show();
  assert.equal(canvas.dataset.rop2Hidden, '0');
  assert.equal(s.wait, 'select', 'untimed choice remains pending on resume');
  assert.equal(s.select.confirmed, false, 'untimed choice never expires across hide');
  assert.equal(s.game.playTimeMs - playBefore, 10000, '10-second hidden interval is retained in playtime');
  assert.equal(s.select.timerElapsedMs, 0, 'untimed choice elapsed stays 0 across hide');
  assert.equal(s.select.displaySeconds, -1, 'untimed choice keeps sentinel displaySeconds = -1');

  assert.doesNotThrow(() => s.advanceSelectClock(10000, { commit: false }), 'commit:false selection clock must guard untimed choices');
  assert.equal(s.select.timerElapsedMs, 0, 'untimed choice does not accumulate countdown elapsed ms');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r3-03-choice-hide-visible-tail.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r3-03-choice-hide-visible-tail", async () => {
/** S10-03 — Hiding a pending choice banks the visible clock tail before the hide.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_drawSTimer @0x3d484 (0x3d77c..0x3d7e8):
 *     computes remaining = limit(+0x398) + anchor(+0x3a0) - accum(+0x3a8) - now
 *     and elapsed = accum - anchor + now against MC_knlCurrentTime @0x79b6c,
 *     with no frame quantization.
 *   - GameFrame_PlaytimePause @0x42f98 (0x42fd4..0x42ff8):
 *     banks _lPlayTime += MC_knlCurrentTime() - runningStart(+0x30), including
 *     the visible fraction between the last Render and a hide.
 *   - MainFrame_GameHideNotifySM @0x5c01c (0x5c01c..0x5c038):
 *     only checks _bInGame and tail-calls SM_StopSound @0x714f4 without pausing
 *     or re-anchoring STimer, playtime, or an inherited chapter clock.
 *   - MIDASKernelManager::currentTime @0x80a14 (0x80a20..0x80a34):
 *     combines ftime seconds * 1000 + milliseconds.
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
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

const flushMicrotasks = async () => {
  for (let i = 0; i < 16; i += 1) await Promise.resolve();
};

function createScene2ChoiceHideHarness({ startClock = 95000 } = {}) {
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

  let clock = startClock;
  const canvas = { width: 240, height: 400, dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const fnNames = [
    'rop2MenuInheritsPlaytime',
    'rop2AccrueInheritedMenuPlaytime',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'openRoP2NativeMenu',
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
    renderRoom: async () => session.snapshot(),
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
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Session: {
      minigameCreateCtx: (slot) => session.minigameCreateCtx(slot),
      minigameResolve: (pack) => session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => session[name],
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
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
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: { mapId: 2, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '2:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2MenuLoading: null,
    rop2MenuLoadSeq: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: {
      isOpen: () => false,
      open: () => {},
      close: () => {},
      syncExternal: () => {},
      snapshot: () => ({ overview: true, tab: 0, selectPopup: false }),
      networkHide: () => {},
      advanceNetManage: () => {},
    },
    rop2Qm: { open: false },
    rop2Host: {
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      saves: { saveProfile: () => {} },
      title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false }) },
    ROP2_DRAW_BACK: {},
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    ensureRoP2MenuArt: async () => ({}),
    ensureRoP2MiniArt: async () => ({ images: {}, banks: {}, sprites: {}, spriteImages: {}, texts: {}, font: null }),
    renderRoP2MenuFrame: async () => {},
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    rop2EventTouchFrameHead: () => {},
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
    paintRoP2MiniFrame: () => {},
    paintRoP2Overlays: () => {},
    abortRoP2Minigame: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    scenario,
    session,
    sandbox,
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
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

test('S10-03: ELF pins live wall-clock subtraction in EventMgr_drawSTimer, GameFrame_PlaytimePause, and currentTime', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_drawSTimer @0x3d77c..0x3d7e8: reads anchor(+0x3a0), limit(+0x398), accum(+0x3a8) and MC_knlCurrentTime @0x79b6c.
  assert.equal(u32(0x3d77c), 0xe3a0ae3a, '0x3d77c: mov sl, #0x3a0 (STimer anchor)');
  assert.equal(u32(0x3d780), 0xe3a03fe6, '0x3d780: mov r3, #0x398 (STimer limit)');
  assert.equal(u32(0x3d798), 0xeb00f0f3, '0x3d798: bl MC_knlCurrentTime');
  assert.equal(u32(0x3d7a4), 0xe3a0efea, '0x3d7a4: mov lr, #0x3a8 (STimer accum)');
  assert.equal(u32(0x3d7c0), 0xe0566000, '0x3d7c0: subs r6, r6, r0 (- now)');
  // GameFrame_PlaytimePause @0x42fd4..0x42ff8: _lPlayTime += now - runningStart.
  assert.equal(u32(0x42fd4), 0xeb00dae4, '0x42fd4: bl MC_knlCurrentTime');
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  // MainFrame_GameHideNotifySM @0x5c01c: sound-only tail-call to SM_StopSound @0x714f4.
  assert.equal(u32(0x5c038) >>> 24, 0xea, '0x5c038: tail-calls SM_StopSound');
  // MIDASKernelManager::currentTime @0x80a14: sec*1000 + ms via smlal.
  assert.equal(u32(0x80a2c), 0xe3a01ffa, '0x80a2c: mov r1, #0x3e8 (1000)');
  assert.equal(u32(0x80a34), 0xe0e32091, '0x80a34: smlal r2, r3, r1, r0');
});

test('S10-03: shipped SCR_M_02 F25+79 15s choice retains the 25 ms pre-hide visible tail across hide/show', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);
  const h = createScene2ChoiceHideHarness({ startClock: 95000 });
  const { scenario, session } = h;

  // Verify shipped SCR_M_02 F25+79 is op65 [15, 104, 105, 106, 0, 1].
  const fn25Chunk = scenario.byScene.get(2).functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65);
  assert.deepEqual(Array.from(choiceSite?.operands ?? []), [15, 104, 105, 106, 0, 1]);

  // Drain scene 2 entry to idle, grant item 9 via shipped F21+54,
  // and dispatch C7 (use item 9 on room 2 event 7 -> F25+79).
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null);

  // Grant item 9 via shipped F21+54 (op31 [9]) and arm item cursor for C7 (event 7).
  session.execute({ id: 21, pc: 0 }, { opcode: 31, operands: [9], offset: 54 });
  if (session.wait === 'popup') session.dismissPopup();
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 500) {
    guard += 1;
    session.tick(50);
  }
  const slot9 = session.game.itemSlots.indexOf(9);
  assert.ok(slot9 >= 0, 'item 9 inserted into inventory');
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true, 'shipped SCR_M_02 C7 dispatches F25 when using item 9 on event 7');

  while (session.wait !== 'select' && guard < 600) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  assert.equal(session.select.bodyTextId, 104);
  assert.equal(session.select.timerTotalSec, 15);

  // Arm host pump at 99950 and run one clean choice frame at t = 100000.
  await h.pumpAt(99950);
  await h.pumpAt(100000);
  assert.equal(h.sandbox.rop2FrameLastSample, 100000);
  assert.equal(h.sandbox.rop2.lastClockSampleAt, 100000);

  const selectAt100000 = session.select.timerElapsedMs;
  const playAt100000 = session.game.playTimeMs;
  const framesAt100000 = session.gameFrameCount;

  // Hide at 100025 (+25 ms visible tail) and show at 110025 (+10000 ms hidden gap) = 10025 ms total.
  h.hideAt(100025);
  await h.showAt(110025);

  assert.equal(
    session.select.timerElapsedMs - selectAt100000,
    10025,
    'pending choice deadline accrues 25 ms pre-hide tail + 10000 ms hidden interval = 10025 ms',
  );
  assert.equal(
    session.game.playTimeMs - playAt100000,
    10025,
    'inherited playtime accrues 25 ms pre-hide tail + 10000 ms hidden interval = 10025 ms',
  );
  assert.equal(session.gameFrameCount, framesAt100000, 'MainFrame count freezes across hide/show');

  // Repeated switch before the next resumed frame (hide 110040, show 111040 -> +1015 ms):
  h.hideAt(110040);
  h.showAt(111040);
  assert.equal(session.select.timerElapsedMs - selectAt100000, 11040, 'second switch before next frame keeps its 15 ms visible tail');
  assert.equal(session.game.playTimeMs - playAt100000, 11040);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r3-04-touch-notebook-choice-render-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r3-04-touch-notebook-choice-render-timer", async () => {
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r3-v01-touch-notebook-mainframe-count.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r3-v01-touch-notebook-mainframe-count", async () => {
/** S10-V01 — Touch-opening a choice notebook counts one MainFrame callback once.
 *
 * Native rules in libroomofprey2.arm32:
 *   - MainFrame_Process @0x5bf9c (0x5bfb0..0x5bfb4 -> 0x5bfd8):
 *     increments MainFrame[0] (*MainFrame_Get() @0x2e61c) once before calling
 *     the installed Process callback; GameMenu_OnMsgOpen @0x49ff4 ->
 *     GameMenu_SetElementFunc @0x45ce4 (MainFrame_ElementAt @0x5b980 /
 *     MainFrame_ElementPointXY @0x5bec8) never modifies MainFrame[0].
 *   - EventMgr_Render @0x3fb08 (0x3fcb8..0x3fcc8):
 *     handles the choice CLR touch inside that already-counted callback, then
 *     continues the current EventMgr render (MainFrame[0] increments once: 0 -> 1).
 *   - EventMgr_drawSelect @0x3d8fc (0x3dbf8..0x3dc20):
 *     tests MainFrame[0] & 1 == 0 (`tst r3, #1`) to advance closePhase (+0x1c).
 *     After tapping CLR as SCR_M_00 F24+431 question 118 appears, rendering the
 *     root notebook frame, immediately closing it with Escape, and confirming
 *     early with Enter while the 38-byte question is still typing, the next six
 *     choice paints draw fade phases [1, 1, 2, 2, 3, 3] (not [1, 2, 2, 3, 3, 4]).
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json')) && fs.existsSync(path.join(ASSETS, 'manifest.json'));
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

const flushMicrotasks = async () => {
  for (let i = 0; i < 24; i += 1) await Promise.resolve();
};

async function createBootChoiceNotebookRig({ startClock = 50000 } = {}) {
  const manifestJson = JSON.parse(fs.readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8'));
  const manifest = loadManifest(manifestJson, 'http://127.0.0.1/');
  const imageMetaBySrc = new Map();
  for (const img of manifest.imageById.values()) {
    imageMetaBySrc.set(img.src, img);
    const relIdx = String(img.src).indexOf('assets2/');
    if (relIdx >= 0) imageMetaBySrc.set(String(img.src).slice(relIdx), img);
  }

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
    loadImage: (src) => {
      const key = String(src);
      if (cache.has(key)) return cache.get(key);
      const { width, height } = resolveDims(key);
      const p = Promise.resolve({ width, height, px: new Uint8ClampedArray(width * height * 4) });
      cache.set(key, p);
      return p;
    },
  };

  const boot = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();
  const menu = createRoP2NativeMenu({ keyLatch, onClearTouchPoint: () => rop2TakeTouchPoint(keyLatch) });
  const choicePaints = [];
  const menuPaints = [];

  const seamStart = appSrc.indexOf('// ---- select (op64/65) seam ----');
  const seamEnd = appSrc.indexOf('// ---- acquisition popup seam ----', seamStart);
  assert.ok(seamStart >= 0 && seamEnd > seamStart);

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2MovieSkipArm',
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
    'rop2FrameOwnerOnce',
    'rop2Pump',
  ];
  const decls = extractDeclarations(appSrc, fnNames);

  const fakeBankImg = { width: 24, height: 24, px: new Uint8ClampedArray(24 * 24 * 4) };
  const guiBank = Array.from({ length: 20 }, () => fakeBankImg);
  const fakeAssets = {
    banks: { 0: guiBank, 1: guiBank, 2: guiBank, 3: guiBank, GUI: guiBank },
    font: {
      ready: true,
      measure: (s) => String(s ?? '').length * 10,
      drawText: () => {},
      drawGlyph: () => {},
    },
  };

  let selectAdapter = null;
  const rop2Host = {
    audio: { noteGesture: () => {}, handle: () => {}, suspend: () => {}, resume: () => {} },
    saves: { saveProfile: () => {} },
    title: { tick: () => {}, hideNotify: () => {}, networkHide: () => {}, status: () => ({ mounted: false }), paint: () => {}, paintMenuFrameBack: () => false },
    select: {
      mount: () => selectAdapter.mount(),
      tick: (dt) => selectAdapter.tick(dt),
      invalidate: () => selectAdapter.invalidate(),
      handlePointer: (x, y) => selectAdapter.handlePointer(x, y),
      handleKey: (k) => selectAdapter.handleKey(k),
      paint: () => {
        const st = sandbox.selectSeam.selectState();
        const audit = selectAdapter.paint();
        if (st) {
          choicePaints.push({
            at: clock,
            paintPhase: st.paintPhase,
            closePhase: st.closePhase,
            gameFrameCount: boot.session.gameFrameCount,
            audit,
          });
        }
        return audit;
      },
    },
    acquisition: {
      tick: () => {},
      paint: () => {},
      handlePointer: () => {
        boot.session.dismissPopup();
        return 'dismiss';
      },
    },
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
    renderer,
    document: { getElementById: () => null, addEventListener: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2: boot,
    rop2Session: {
      minigameCreateCtx: (slot) => boot.session.minigameCreateCtx(slot),
      minigameResolve: (pack) => boot.session.resolveMinigame(pack),
      minigameAdvanceClock: (deltaMs, tailClock) => boot.session.advanceGameClock(deltaMs, 1, tailClock),
    },
    rop2VmFn: (name) => boot.session[name],
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2SkyIgnoresHash,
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
    rop2Mini: null,
    rop2MiniMounting: false,
    rop2PrevWait: null,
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
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2OptOverlay: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2RepaintChain: Promise.resolve(),
    rop2Menu: menu,
    rop2Qm: { open: false },
    rop2QuickMenuArtBlocked: () => false,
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
        menuPaints.push({ at: clock, scheduled, gameFrameCount: boot.session.gameFrameCount });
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
    cursorHandoffRescanRoP2,
    rop2WorldData: () => ({ objects: [], doors: [], zones: [] }),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2PublishWaitState: (snap) => { canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle'; },
    publishRoP2BandAudit: () => {},
    rop2PublishWorldGate: () => {},
    paintRoP2MiniFrame: () => {},
    paintRoP2RoomTimerHud: () => {},
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    abortRoP2Minigame: () => {},
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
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
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: sandbox.selectSeam,
    assets: () => fakeAssets,
  });
  selectAdapter.mount();

  return {
    boot,
    session: boot.session,
    menu,
    selectAdapter,
    sandbox,
    choicePaints,
    menuPaints,
    tapAt: async (ms, x, y) => {
      clock = ms;
      await sandbox.routeRoP2LogicalTap(x, y);
      await flushMicrotasks();
    },
    pumpAt: async (ms) => {
      clock = ms;
      choicePaints.length = 0;
      menuPaints.length = 0;
      sandbox.rop2Pump();
      await flushMicrotasks();
      await sandbox.rop2RepaintChain;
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
    choiceKeyAt: async (ms, key) => {
      clock = ms;
      selectAdapter.handleKey(key);
      await flushMicrotasks();
    },
  };
}

test('S10-V01: ELF pins single MainFrame_Process increment before EventMgr_Render touch and drawSelect parity test', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  // MainFrame_Process @0x5bf9c increments MainFrame[0] once before calling Process @0x5bfd8:
  assert.equal(blTarget(0x5bfa0), 0x2e61c, '0x5bfa0: bl MainFrame_Get');
  assert.equal(u32(0x5bfa4), 0xe5903000, '0x5bfa4: ldr r3, [r0]');
  assert.equal(u32(0x5bfb0), 0xe2833001, '0x5bfb0: add r3, r3, #1');
  assert.equal(u32(0x5bfb4), 0xe5803000, '0x5bfb4: str r3, [r0]');
  assert.equal(u32(0x5bfd8), 0xe593f000, '0x5bfd8: ldr pc, [r3]');
  // EventMgr_Render @0x3fcb8..0x3fcc8 consumes touch inside that callback:
  assert.equal(blTarget(0x3fcb8), 0x5bf60, '0x3fcb8: bl MainFrame_isTouchState');
  assert.equal(blTarget(0x3fcc4), 0x39b04, '0x3fcc4: bl EventMgr_checkTouchPoint');
  assert.equal(u32(0x3fcc8), 0xeaffffa3, '0x3fcc8: b #0x3fb5c');
  // EventMgr_drawSelect @0x3dbf8..0x3dc20 tests MainFrame[0] & 1 == 0 to step closePhase (+0x1c):
  assert.equal(blTarget(0x3dbf8), 0x2e61c, '0x3dbf8: bl MainFrame_Get');
  assert.equal(u32(0x3dc00), 0xe3130001, '0x3dc00: tst r3, #1');
  assert.equal(u32(0x3dc1c), 0x92833001, '0x3dc1c: addls r3, r3, #1');
  assert.equal(u32(0x3dc20), 0x9582301c, '0x3dc20: strls r3, [r2, #0x1c]');
});

test('S10-V01: fresh first-play SCR_M_00 F24+431 CLR touch counts MainFrame once (0 -> 1) and paints close-fade phases [1, 1, 2, 2, 3, 3]', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  setRoP2FrameSliceMs(50);
  const rig = await createBootChoiceNotebookRig({ startClock: 50000 });
  const { boot, session, menu, sandbox, choicePaints } = rig;
  let t = 50000;

  boot.enterScene(0);
  await boot.renderRoom({ gameFrame: true, ptone: false });
  sandbox.rop2PrevWait = session.wait;
  await rig.pumpAt(t); // arm initial timer deadline

  // Advance fresh first-play scene 0 using ordinary skip + dialogue/popup OK taps until SCR_M_00 F24+431 (body 118):
  // skip the opening movie up to F24, then advance F24 with ordinary center-screen OK taps so closing 117 runs
  // EventMgr_initTextBox (MainFrame[0] = 0) as question 118 appears.
  for (let cb = 1; cb <= 1500 && session.wait !== 'select'; cb += 1) {
    const inF24 = session.funcQueue?.[0]?.id === 24;
    if (session.wait === 'popup' || (inF24 && (session.wait === 'dialogue' || session.wait === 'delay'))) {
      await rig.tapAt(t + 10, 120, 200);
    } else if (!inF24 && !session.skipping && session.wait !== null) {
      // Tap right softkey '#' SKIP zone [198..238]x[383..398]
      await rig.tapAt(t + 10, 218, 390);
    }
    t += 50;
    await rig.pumpAt(t);
  }

  assert.equal(session.wait, 'select', 'reached first-play tutorial choice SCR_M_00 F24+431');
  assert.equal(session.mapId, 0);
  assert.equal(session.select.bodyTextId, 118);
  assert.equal(session.select.timerTotalSec, 0);
  assert.equal(boot.dialogueRevealState().complete, false, '38-byte question 118 is still typing as it appears');
  assert.equal(session.gameFrameCount, 0, 'preceding op43 (117) auto-close zeroed MainFrame[0] as question 118 appeared');

  // Tap CLR zone (220, 380) as question 118 appears:
  await rig.tapAt(t + 10, 220, 380);
  t += 50;
  await rig.pumpAt(t);
  assert.equal(menu.isOpen(), true, 'CLR touch callback installed GameMenu');
  assert.equal(
    session.gameFrameCount,
    1,
    'CLR touch callback increments MainFrame[0] exactly once (0 -> 1, not 0 -> 2)',
  );

  // First scheduled GameMenu_Render callback paints the root notebook (1 -> 2):
  t += 50;
  await rig.pumpAt(t);
  assert.equal(session.gameFrameCount, 2, 'first root notebook callback increments MainFrame[0] 1 -> 2');

  // Immediately close the root notebook with Escape and confirm early with Enter while 118 is still typing:
  await rig.menuKeyAt(t + 5, 'Escape');
  assert.equal(menu.isOpen(), false, 'Escape closes root notebook back to pending choice');
  assert.equal(boot.dialogueRevealState().complete, false, 'question 118 is still typing before early OK');

  await rig.choiceKeyAt(t + 10, 'Enter');
  assert.equal(session.select.confirmed, true, 'early OK confirms choice');
  assert.equal(boot.dialogueRevealState().complete, true, 'early OK reveals question 118 rather than closing it');
  assert.equal(session.dialogue?.closed, false, 'question 118 stays open (no initTextBox zero)');
  assert.equal(session.gameFrameCount, 2, 'MainFrame[0] parity survives notebook close + early OK');

  // Next six choice paints must draw fade phases [1, 1, 2, 2, 3, 3]:
  const phases = [];
  for (let i = 0; i < 6; i += 1) {
    t += 50;
    await rig.pumpAt(t);
    assert.ok(choicePaints.length > 0, `choice paint #${i + 1} recorded`);
    phases.push(choicePaints.at(-1).paintPhase);
  }
  assert.deepEqual(
    phases,
    [1, 1, 2, 2, 3, 3],
    'six post-confirm choice renders paint fade phases [1, 1, 2, 2, 3, 3]',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-01-timeout-body-tick.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-01-timeout-body-tick", async () => {
/** S10-R4-01: Timeout confirms after the current frame finishes typing the question body.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_Render @0x3fb08:
 *    0x3fb5c calls EventMgr_tickEvent (@0x3fa04) -> EventMgr_tickMovie (@0x3dcf8).
 *    Opcode 64/65 arm at 0x3dfb8..0x3dfc8 checks EventMgr_isSelectPopup (@0x397d8) and
 *    calls EventMgr_tickTextBox (@0x3dc94) before returning busy (r0=1).
 *    drawText runs at 0x3fdf4, and drawSelect follows at 0x3fc04.
 *  - EventMgr_drawSTimer @0x3d484 (called from EventMgr_drawSelect @0x3db2c):
 *    Timeout sets closePhase=1 at 0x3d760 and tails to EventMgr_keyPressedInTextBox at 0x3d770.
 *    keyPressedInTextBox (0x3d230..0x3d250) reads the already-ticked cursor;
 *    if cursor reaches the end of text, it closes the body via EventMgr_initTextBox (@0x3a3b8).
 *  - EventMgr_initTextBox @0x3a3b8:
 *    Closing writes textId=-1 at 0x3a3ec, cursor=0 at 0x3a3f8, and MainFrame[0]=0 at 0x3a410.
 *  - EventMgr_drawSelect @0x3dc00..0x3dc20:
 *    After drawSTimer returns, drawSelect tests (MainFrame[0] & 1) == 0 at 0x3dc00;
 *    since MainFrame[0] was zeroed, it increments closePhase from 1 to 2.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-01: ELF pins EventMgr_Render tickEvent->tickTextBox before drawSelect and drawSTimer timeout close', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_Render @0x3fb5c calls EventMgr_tickEvent @0x3fa04
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent');
  // EventMgr_Render @0x3fc04 calls EventMgr_drawSelect @0x3d8fc
  assert.equal(blTarget(0x3fc04), 0x3d8fc, '0x3fc04: bl EventMgr_drawSelect');

  // EventMgr_tickMovie @0x3dfb8..0x3dfc4: select arm checks isSelectPopup and calls tickTextBox
  assert.equal(blTarget(0x3dfb8), 0x397d8, '0x3dfb8: bl EventMgr_isSelectPopup');
  assert.equal(blTarget(0x3dfc4), 0x3dc94, '0x3dfc4: bl EventMgr_tickTextBox');

  // EventMgr_drawSelect @0x3db2c calls EventMgr_drawSTimer @0x3d484
  assert.equal(blTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d770 tails to EventMgr_keyPressedInTextBox @0x3d1f8
  const insn3d770 = u32(0x3d770);
  assert.equal((insn3d770 >>> 24) & 0x0f, 0x0a, 'expected B at 0x3d770');
  const imm24 = (insn3d770 & 0x00ffffff) << 8 >> 6;
  const target3d770 = (0x3d770 + 8 + imm24) >>> 0;
  assert.equal(target3d770, 0x3d1f8, '0x3d770: b EventMgr_keyPressedInTextBox');

  // EventMgr_initTextBox @0x3a410 stores 0 into MainFrame[0]
  assert.equal(u32(0x3a410), 0xe5805000, '0x3a410: str r5, [r0] (MainFrame[0] = 0)');
});

test('S10-R4-01: choice body finishes typing on timeout frame before timer commit closes and zeroes MainFrame', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  // Shipped site: SCR_M_02 F25 @ 79 timed choice opcode 65 [15, 104, 105, 106, 0, 1]
  // body text 104 is '}나는..&' (8 CP949 bytes). Normal typing cursors are 5, 7, 8.
  // Condition 7 checks useItemEq(9) then calls function 25.
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];
  s.tick(0);
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 15);

  // Frame 0 (creation): arm box
  boot.advanceRoomTick();
  let state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'frame 0: cursor 0');

  // Frame 1: types 5 bytes ('}나는')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 5, 'frame 1: cursor 5');

  // Frame 2: types 7 bytes ('..')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 7, 'frame 2: cursor 7');
  assert.equal(state.complete, false, 'frame 2: still incomplete at cursor 7 (pageLen 8)');

  // Now simulate timeout on frame 3:
  // Advance timer beyond limit (15s = 15000ms).
  // Native rule: this frame first types 7 -> 8 (finishing the body),
  // then drawSTimer expires and sends OK.
  // OK on finished body (cursor 8 >= pageLen 8) closes the box:
  // lastKey='close', dialogue.closed=true, MainFrame[0]=0, and closePhase becomes 2.
  s.select.timerElapsedMs = 15000;
  // Frame 3 head step:
  s.tick(50); // triggers advanceGameTime -> _drawRoP2SelectTimer -> timeout commit
  boot.advanceRoomTick();

  state = boot.dialogueRevealState();
  assert.equal(state.lastKey, 'close', 'timeout commit must close the completed body (not reveal)');
  assert.equal(s.dialogue.closed, true, 'dialogue must be closed');
  assert.equal(s.gameFrameCount, 0, 'closing body zeroes MainFrame[0] (@0x3a410)');
  assert.equal(s.select.closePhase, 2, 'even MainFrame starts close fade at phase 2 (@0x3dc00..0x3dc20)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-02-menu-frozen-typing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-02-menu-frozen-typing", async () => {
/** S10-R4-02: The question body keeps typing while its reference notebook is open.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d29c:
 *    CLR at 0x3d438..0x3d464 pauses STimer and chapter clock and installs GameMenu_OnMsgOpen(-1).
 *  - GameMenu_Process @0x45988:
 *    A bare `bx lr` (0xe12fff1e): no EventMgr_tickMovie or textbox service.
 *  - GameMenu_Render @0x49918:
 *    0x4991c..0x4993c calls drawBack, drawTitleIcon, drawCancel and touch processing only;
 *    no EventMgr textbox tick. The char/keyword elements likewise replace the event owner.
 *  - EventMgr_tickTextBox @0x3dc94:
 *    Typing occurs only when EventMgr_tickMovie reaches the select arm at 0x3dfb8..0x3dfc8;
 *    that owner is suspended while GameMenu is installed.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-02: ELF pins GameMenu_Process is bx lr and GameMenu_Render lacks EventMgr_tickTextBox', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // GameMenu_Process @0x45988 is bare `bx lr` (0xe12fff1e)
  assert.equal(u32(0x45988), 0xe12fff1e, '0x45988: bx lr (GameMenu_Process is a no-op)');

  // GameMenu_Render @0x49918 does not call EventMgr_tickTextBox (0x3dc94)
  for (let va = 0x49918; va < 0x49968; va += 4) {
    const insn = u32(va);
    if (((insn >>> 24) & 0x0f) === 0x0b) {
      const imm24 = (insn & 0x00ffffff) << 8 >> 6;
      const target = (va + 8 + imm24) >>> 0;
      assert.notEqual(target, 0x3dc94, `0x${va.toString(16)} should not call EventMgr_tickTextBox`);
    }
  }
});

test('S10-R4-02: question body cursor freezes while in-game notebook is open', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  // Shipped site: SCR_M_02 F25 @ 79 timed choice opcode 65 [15, 104, 105, 106, 0, 1]
  // body text 104 is '}나는..&' (8 CP949 bytes). Normal typing cursors are 5, 7, 8.
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];
  s.tick(0);
  assert.equal(s.wait, 'select');

  // Frame 0: arm box
  boot.advanceRoomTick();
  let state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'frame 0: cursor 0');

  // Frame 1: types 5 bytes ('}나는')
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 5, 'frame 1: cursor 5');
  assert.equal(state.complete, false, 'frame 1: incomplete');

  // Now simulate 4 frames of notebook being open.
  // In the APK, GameMenu suspends EventMgr, so typing does not advance.
  // Test both advanceRoomTick({ menu: true }) and setMenuOpenGate(() => true).
  let menuOpen = true;
  boot.setMenuOpenGate(() => menuOpen);
  for (let i = 0; i < 4; i++) {
    if (i % 2 === 0) boot.advanceRoomTick();
    else boot.advanceRoomTick({ menu: true });
    state = boot.dialogueRevealState();
    assert.equal(state.typed, 5, `menu frame ${i}: cursor must stay frozen at 5`);
    assert.equal(state.complete, false, `menu frame ${i}: must remain incomplete`);
  }

  // Resume normal room ticks (menu closed):
  menuOpen = false;
  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 7, 'after menu close frame 1: types .. (cursor 7)');

  boot.advanceRoomTick();
  state = boot.dialogueRevealState();
  assert.equal(state.typed, 8, 'after menu close frame 2: finishes (cursor 8)');
  assert.equal(state.complete, true, 'after menu close frame 2: complete');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-03-choice-creation-clock-sample.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-03-choice-creation-clock-sample", async () => {
/** S10-R4-03: A newly created timed choice skips its first draw-time clock samples.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_setSelect @0x3c690:
 *    0x3c6fc calls EventMgr_STimerOn (@0x3a484); STimerOn samples its anchor at
 *    0x3a4a8 (bl currentTime @0x79b6c) before loading IMG_STIMER at 0x3a4d4.
 *  - EventMgr_Render @0x3fb08:
 *    After tickEvent creates the choice at 0x3fb5c, this same Render still reaches
 *    drawSelect at 0x3fc04 and drawSTimer at 0x3db2c.
 *  - EventMgr_drawSTimer @0x3d484:
 *    0x3d798 and 0x3d7c8 sample the running timer in that first render too (bl currentTime @0x79b6c).
 *    The remaining-time division at 0x3d868..0x3d884 floors seconds.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-03: ELF pins setSelect->STimerOn anchor read and drawSelect->drawSTimer display/expiry reads', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  const bTarget = (va) => {
    const insn = u32(va);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_setSelect @0x3c6fc calls STimerOn @0x3a484
  assert.equal(blTarget(0x3c6fc), 0x3a484, '0x3c6fc: bl EventMgr_STimerOn');
  // STimerOn @0x3a4a8 calls currentTime @0x79b6c
  assert.equal(blTarget(0x3a4a8), 0x79b6c, '0x3a4a8: bl currentTime');

  // EventMgr_drawSelect @0x3db2c calls EventMgr_drawSTimer @0x3d484
  assert.equal(blTarget(0x3db2c), 0x3d484, '0x3db2c: bl EventMgr_drawSTimer');

  // EventMgr_drawSTimer @0x3d798 calls currentTime @0x79b6c (display countdown)
  assert.equal(blTarget(0x3d798), 0x79b6c, '0x3d798: bl currentTime');
  // EventMgr_drawSTimer @0x3d7c8 calls currentTime @0x79b6c (expiry compare)
  assert.equal(blTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl currentTime');

  // EventMgr_tickEvent @0x3fa64 returns 0 after successful op21 child event dispatch
  assert.equal(u32(0x3fa64), 0xe3a00000, '0x3fa64: mov r0, #0');
  // EventMgr_Render @0x3fb5c calls tickEvent and exits to epilogue @0x3fc98 when r0 == 0
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(bTarget(0x3fb64), 0x3fc98, '0x3fb64: beq #0x3fc98 (Render epilogue)');
});

test('S10-R4-03: timed choice creation frame samples draw-time clock and floors seconds', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  // Shipped site: SCR_M_02 F25 @ 79 timed choice opcode 65 [15, 104, 105, 106, 0, 1]
  boot.enterScene(2);
  s.wait = null;
  s.dialogue = null;
  const clocks = [1000, 1001, 1002];
  s.setWallClockNow(() => clocks.shift());
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 65, operands: Uint8Array.from([15, 104, 105, 106, 0, 1]), offset: 79 }] }];

  const snap = s.tick(0);
  assert.equal(s.wait, 'select', 'must be waiting for select');
  assert.equal(clocks.length, 0, 'all 3 clock samples (arm at 1000, display at 1001, expiry at 1002) must be read on creation');
  assert.equal(snap.select.displaySeconds, 14, 'remaining time 15000 - (1001 - 1000) = 14999 ms floors to 14 seconds');
  assert.equal(s.select.displaySeconds, 14, 'session select must also show 14 seconds');
  assert.equal(s.select.timerElapsedMs, 2, 'session timerElapsedMs must be 2 ms from expiry sample 1002');
});

test('S10-R4-03: opcode-21 child choice (SCR_M_122 F2->F5) arms STimerOn anchor on handoff but defers drawSTimer to next render', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  const maps = readJson(path.join(ASSETS, 'maps.json'));
  const map122 = maps.scenes.find((m) => m.id === 122);
  const f2 = s.decodeFunction(map122, 2);
  const op21Ins = f2.find((i) => i.opcode === 21);
  assert.ok(op21Ins, 'SCR_M_122 F2 must contain opcode 21');
  const op21Pc = f2.findIndex((i) => i.offset === op21Ins.offset);

  // Case 1: Normal countdown. Handoff arms STimerOn anchor (1 read), next render reads drawSTimer (2 reads).
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  const remaining = [1000, 1002, 1002];
  s.setWallClockNow(() => remaining.shift());
  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, true, 'must be opcode 21 handoff frame');
  assert.equal(remaining.length, 2, 'only 1 clock read (STimerOn anchor at 1000) on handoff frame');
  assert.equal(s.select.timerElapsedMs, 0, 'timerElapsedMs must stay 0 on handoff frame');
  assert.equal(s.select.displaySeconds, 15, 'displaySeconds must stay initial 15 on handoff frame');
  assert.equal(s.select.confirmed, false, 'choice must stay unconfirmed on handoff frame');
  assert.equal(s.select.closePhase, 0, 'closePhase must stay 0 on handoff frame');

  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, false, 'no longer handoff frame');
  assert.equal(remaining.length, 0, 'remaining 2 clock reads consumed on next render');
  assert.equal(s.select.displaySeconds, 14, 'remaining 15000 - (1002 - 1000) = 14998 ms floors to 14 seconds');
  assert.equal(s.select.timerElapsedMs, 2, 'elapsed ms must be 2 from anchor 1000');
  assert.equal(s.select.confirmed, false, 'choice still unconfirmed');

  // Case 2: Wall-clock suspension spanning floor-to-zero boundary (14001 ms).
  // Handoff frame must leave choice unconfirmed; next admitted render commits timeout.
  s.wait = null;
  s.dialogue = null;
  s.select = null;
  s.funcQueue = [];
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  const expiryClocks = [1000, 15001, 15001];
  s.setWallClockNow(() => expiryClocks.shift());
  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, true, 'handoff frame');
  assert.equal(expiryClocks.length, 2, 'only 1 clock read on handoff frame');
  assert.equal(s.select.confirmed, false, 'choice must not confirm timeout on handoff frame');
  assert.equal(s.select.closePhase, 0, 'closePhase must not advance on handoff frame');

  s.tick(50);
  boot.advanceRoomTick();

  assert.equal(s.op21HandoffFrame, false, 'next render');
  assert.equal(expiryClocks.length, 0, 'clock reads consumed on next render');
  assert.equal(s.select.displaySeconds, 0, '15000 - 14001 = 999 ms floors to 0 seconds');
  assert.equal(s.select.confirmed, true, 'timeout confirmed on admitted render');
  assert.ok(s.select.closePhase >= 1, 'close phase started on admitted render');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-03-review-01-deferred-draw-elapsed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-03-review-01-deferred-draw-elapsed", async () => {
/** S10-R4-03-REVIEW-01: Deferred choice first draw must not double-charge already elapsed inter-frame time.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_STimerOn @0x3a484:
 *    Samples and stores the running anchor at 0x3a4a8..0x3a4b0; the anchor is not moved by a draw.
 *  - EventMgr_drawSTimer @0x3d77c:
 *    0x3d784..0x3d7c4 computes remaining = limit + anchor - bank - currentTime;
 *    0x3d7c8..0x3d7e0 independently computes elapsed = bank - anchor + currentTime on every draw.
 *    0x3d858..0x3d884 floors remaining milliseconds to seconds; displayed zero commits at 0x3d728..0x3d770.
 *  - EventMgr_tickEvent @0x3fa64 / EventMgr_Render @0x3fb64:
 *    Opcode 21 child event dispatch returns 0, skipping draw on the handoff frame.
 *    First admitted draw runs on the next frame; subsequent admitted draws must accrue ordinary
 *    inter-frame time without subtracting the first interval a second time.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-03-REVIEW-01: ELF pins STimerOn anchor and drawSTimer remaining/elapsed calculation', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_STimerOn @0x3a4a8 calls currentTime
  assert.equal(blTarget(0x3a4a8), 0x79b6c, '0x3a4a8: bl currentTime');
  // EventMgr_drawSTimer @0x3d798 calls currentTime (for remaining calculation)
  assert.equal(blTarget(0x3d798), 0x79b6c, '0x3d798: bl currentTime');
  // EventMgr_drawSTimer @0x3d7c8 calls currentTime (for elapsed calculation)
  assert.equal(blTarget(0x3d7c8), 0x79b6c, '0x3d7c8: bl currentTime');
});

test('S10-R4-03-REVIEW-01: deferred choice second admitted draw equals native elapsed and 15001 ms commits displayed-zero timeout', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  const maps = readJson(path.join(ASSETS, 'maps.json'));
  const map122 = maps.scenes.find((m) => m.id === 122);
  const f2 = s.decodeFunction(map122, 2);
  const op21Ins = f2.find((i) => i.opcode === 21);
  assert.ok(op21Ins, 'SCR_M_122 F2 must contain opcode 21');
  const op21Pc = f2.findIndex((i) => i.offset === op21Ins.offset);

  // Setup SCR_M_122 F2 -> F5 deferred choice
  boot.enterScene(122);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{ id: 2, pc: op21Pc, instructions: f2 }];
  s.tick(50);
  boot.advanceRoomTick();

  // Frame 1: Opcode 21 handoff at 1000
  const clockSamples = [1000, 1050, 1050, 1100, 1100, 15001, 15001];
  s.setWallClockNow(() => clockSamples.shift());
  s.tick(50);
  boot.advanceRoomTick();
  assert.equal(s.op21HandoffFrame, true, 'must be handoff frame');
  assert.equal(s.select.timerElapsedMs, 0, 'elapsed stays 0 on handoff');
  assert.equal(s.select.displaySeconds, 15, 'initial 15 s shown on handoff');
  assert.equal(s.select.confirmed, false);

  // Frame 2: First admitted draw at 1050 (50 ms elapsed since arm at 1000)
  s.tick(50, null, { frameHeadAt: 1050 });
  boot.advanceRoomTick();
  assert.equal(s.op21HandoffFrame, false);
  assert.equal(s.select.timerElapsedMs, 50, 'first admitted draw elapsed is 50 ms');
  assert.equal(s.select.displaySeconds, 14, '15000 - 50 = 14950 ms floors to 14 s');
  assert.equal(s.select.confirmed, false);

  // Frame 3: Second admitted draw at 1100 (100 ms elapsed since arm at 1000)
  s.tick(50, null, { frameHeadAt: 1100 });
  boot.advanceRoomTick();
  assert.equal(s.select.timerElapsedMs, 100, 'second admitted draw elapsed must be 100 ms (not 50 ms)');
  assert.equal(s.select.displaySeconds, 14, '15000 - 100 = 14900 ms floors to 14 s');
  assert.equal(s.select.confirmed, false);

  // Frame 4: Timeout boundary draw at 15001 (14001 ms elapsed since arm at 1000)
  s.tick(13901, null, { frameHeadAt: 15001 });
  boot.advanceRoomTick();
  assert.equal(s.select.timerElapsedMs, 14001, 'draw at 15001 elapsed must be 14001 ms');
  assert.equal(s.select.displaySeconds, 0, '15000 - 14001 = 999 ms floors to 0 s');
  assert.equal(s.select.confirmed, true, 'draw at 15001 commits displayed-zero timeout');
  assert.ok(s.select.closePhase >= 1, 'choice closePhase started');
});

test('S10-R4-03-REVIEW-01: host rop2GameSlice reproduction of second draw and expiry boundary', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = bootSessionForHost(maps);
  let menuOpen = false;
  const h = createRealRoP2HostContext({
    src,
    session: s,
    extraScope: {
      rop2Menu: { isOpen: () => menuOpen },
      rop2AccrueInheritedMenuPlaytime() {},
      rop2GameFrameKeyProcFrame() {},
      rop2PollRoomTimerAfterInput() {},
      rop2ReplayLatchedWorldOk() {},
      rop2WorldOkDue: false,
      ROP2_DRAW_BACK: null,
      rop2MenuScheduledStep() {},
      rop2MenuRenderTailTouch() {},
      rop2MenuAnimPending: false,
      async rop2RepaintScheduled() {},
    },
  });

  function frame(at, delta) {
    h.setNow(at);
    h.sandbox.rop2FrameLastSample = at;
    h.sandbox.rop2GameSlice(delta);
    assert.equal(h.canvas.dataset.rop2HostError, undefined);
    return {
      at,
      elapsed: s.select?.timerElapsedMs,
      display: s.select?.displaySeconds,
      confirmed: s.select?.confirmed,
      precharged: s._selectRenderPrechargedMs,
    };
  }

  frame(950, 50);
  const handoff = frame(1000, 50);
  assert.equal(handoff.elapsed, 0);
  assert.equal(handoff.display, 15);
  assert.equal(handoff.confirmed, false);

  const draw1 = frame(1050, 50);
  assert.equal(draw1.elapsed, 50);
  assert.equal(draw1.display, 14);
  assert.equal(draw1.confirmed, false);
  assert.equal(draw1.precharged, 0);

  const draw2 = frame(1100, 50);
  assert.equal(draw2.elapsed, 100, 'second admitted host draw elapsed must equal native 100 ms');
  assert.equal(draw2.display, 14);
  assert.equal(draw2.confirmed, false);
  assert.equal(draw2.precharged, 0);

  const drawExpiry = frame(15001, 13901);
  assert.equal(drawExpiry.elapsed, 14001, 'host draw at 15001 elapsed must be 14001 ms');
  assert.equal(drawExpiry.display, 0, 'host draw at 15001 display must be 0 s');
  assert.equal(drawExpiry.confirmed, true, 'host draw at 15001 must commit timeout');
});

test('S10-R4-03-REVIEW-01: pump-anchored immediate choice second draw has native elapsed and commits displayed-zero expiry', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  s.mapId = 2;
  const instructions = s.decodeFunction(maps.find((m) => m.id === 2), 25);
  const pc = instructions.findIndex((i) => i.opcode === 65);
  assert.ok(pc >= 0, 'shipped SCR_M_02 F25 opcode 65 must exist');
  s.funcQueue = [{ id: 25, pc, instructions }];

  let menuOpen = false;
  const h = createRealRoP2HostContext({
    src,
    session: s,
    extraScope: {
      rop2Menu: { isOpen: () => menuOpen },
      rop2AccrueInheritedMenuPlaytime() {},
      rop2GameFrameKeyProcFrame() {},
      rop2PollRoomTimerAfterInput() {},
      rop2ReplayLatchedWorldOk() {},
      rop2WorldOkDue: false,
      ROP2_DRAW_BACK: null,
      rop2MenuScheduledStep() {},
      rop2MenuRenderTailTouch() {},
      rop2MenuAnimPending: false,
      async rop2RepaintScheduled() {},
    },
  });

  function frame(head, delta, samples = null) {
    h.setNow(head);
    h.sandbox.rop2FrameLastSample = head;
    h.sandbox.rop2.frameSampleAt = head;
    const sample = s._sampleWallClockNow.bind(s);
    if (samples) {
      s._sampleWallClockNow = () => {
        if (!samples.length) throw new Error('unexpected clock sample');
        const v = samples.shift();
        h.setNow(v);
        return sample();
      };
    }
    try {
      h.sandbox.rop2GameSlice(delta);
    } finally {
      if (samples) delete s._sampleWallClockNow;
    }
    assert.equal(h.canvas.dataset.rop2HostError, undefined);
    assert.equal(samples?.length ?? 0, 0, 'all samples consumed');
    return {
      head,
      elapsed: s.select?.timerElapsedMs,
      display: s.select?.displaySeconds,
      confirmed: s.select?.confirmed,
      midOffset: s._selectMidFrameOffsetMs,
      precharged: s._selectRenderPrechargedMs,
    };
  }

  // Frame 1: Creation frame with nonzero head-to-arm time (head 1000, arm 1010, draw 1020, 1020)
  const draw1 = frame(1000, 50, [1010, 1020, 1020]);
  assert.equal(draw1.elapsed, 10, 'first draw elapsed is 10 ms (1020 - 1010)');
  assert.equal(draw1.midOffset, 10, 'host mid-frame offset retains 10 ms pre-arm span');
  assert.equal(draw1.precharged, 10, 'creation precharge excludes 10 ms pre-arm span (draw - max(head, arm) = 10 ms)');
  assert.equal(draw1.confirmed, false);

  // Frame 2: Second admitted draw at 1050 (native elapsed 40 ms)
  const draw2 = frame(1050, 50, [1050, 1050]);
  assert.equal(draw2.elapsed, 40, 'second draw must charge exactly now(1050) - arm(1010) = 40 ms');
  assert.equal(draw2.display, 14);
  assert.equal(draw2.confirmed, false);

  // Frame 3: Third admitted draw at 1100 (native elapsed 90 ms)
  const draw3 = frame(1100, 50, [1100, 1100]);
  assert.equal(draw3.elapsed, 90, 'third draw must charge exactly now(1100) - arm(1010) = 90 ms');
  assert.equal(draw3.display, 14);
  assert.equal(draw3.confirmed, false);

  // Frame 4: Expiry draw at 15011 (native elapsed 14001 ms, display 00, timeout commit)
  const drawExpiry = frame(15011, 13911, [15011, 15011]);
  assert.equal(drawExpiry.elapsed, 14001, 'expiry draw must have elapsed 14001 ms');
  assert.equal(drawExpiry.display, 0, 'expiry draw must display 00');
  assert.equal(drawExpiry.confirmed, true, 'expiry draw must commit default choice');
});

function bootSessionForHost(maps) {
  const s = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  s.mapId = 122;
  const instructions = s.decodeFunction(maps.find((m) => m.id === 122), 2);
  s.funcQueue = [{ id: 2, pc: instructions.findIndex((i) => i.opcode === 21), instructions }];
  return s;
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-03-review-02-pre-first-draw-menu-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-03-review-02-pre-first-draw-menu-pause", async () => {
/** S10-R4-03-REVIEW-02: Opening the notebook before a deferred choice first draw must pause STimer and resume from pause bank.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_KeyPressed @0x3d438:
 *    An unanswered select accepts CLR without any first-draw guard, calls STimerPause(1)
 *    at 0x3d450, then opens GameMenu at 0x3d464.
 *  - EventMgr_STimerPause @0x3a25c:
 *    Pause banks accum - anchor + now at 0x3a2a8..0x3a2cc; resume stamps only a new anchor at 0x3a298..0x3a2a0.
 *  - EventMgr_Render @0x3fca0 / EventMgr_drawSelect @0x3dc54:
 *    A paused selection is resumed with STimerPause(0) before returning to tickEvent / before drawSTimer @0x3db2c.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-R4-03-REVIEW-02: ELF pins EventMgr_KeyPressed CLR STimerPause and EventMgr_drawSelect resume', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_KeyPressed @0x3d450 calls STimerPause(1)
  assert.equal(blTarget(0x3d450), 0x3a25c, '0x3d450: bl EventMgr_STimerPause');
  // EventMgr_drawSelect @0x3dc58 calls STimerPause(0)
  assert.equal(blTarget(0x3dc58), 0x3a25c, '0x3dc58: bl EventMgr_STimerPause');
  // EventMgr_Render @0x3fca4 calls STimerPause(0)
  assert.equal(blTarget(0x3fca4), 0x3a25c, '0x3fca4: bl EventMgr_STimerPause');
});

test('S10-R4-03-REVIEW-02: CLR key before deferred choice first draw pauses STimer and resumes from pause bank on return', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;
  const s = bootSession(maps);
  let menuOpen = false;
  const h = createRealRoP2HostContext({
    src,
    session: s,
    extraScope: {
      rop2Menu: { isOpen: () => menuOpen },
      rop2AccrueInheritedMenuPlaytime() {},
      rop2GameFrameKeyProcFrame() {},
      rop2PollRoomTimerAfterInput() {},
      rop2ReplayLatchedWorldOk() {},
      rop2WorldOkDue: false,
      ROP2_DRAW_BACK: null,
      rop2MenuScheduledStep() {},
      rop2MenuRenderTailTouch() {},
      rop2MenuAnimPending: false,
      async rop2RepaintScheduled() {},
    },
  });

  function frame(at, delta) {
    h.setNow(at);
    h.sandbox.rop2FrameLastSample = at;
    h.sandbox.rop2GameSlice(delta);
    assert.equal(h.canvas.dataset.rop2HostError, undefined);
    return {
      at,
      elapsed: s.select?.timerElapsedMs,
      display: s.select?.displaySeconds,
      confirmed: s.select?.confirmed,
      handoff: s.op21HandoffFrame,
      timerPaused: s.select?.timerPaused,
    };
  }

  frame(950, 50);
  const handoff = frame(1000, 50);
  assert.equal(handoff.handoff, true);
  assert.equal(handoff.elapsed, 0);
  assert.equal(handoff.display, 15);
  assert.equal(handoff.confirmed, false);
  assert.equal(handoff.timerPaused, false);

  // Mount production select seam and key adapter
  const seamStart = src.indexOf('// ---- select (op64/65) seam ----');
  const seamEnd = src.indexOf('// ---- acquisition popup seam ----', seamStart);
  const seam = new Function('rop2', 'canvas', 'wall', 'openMenu', `
    const Date = { now: wall };
    const rop2FrameLastSample = 1000;
    const rop2VmFn = (name) => rop2.session[name];
    const openRoP2SelectMenuOverSelect = async () => openMenu();
    ${extractFunction(src, 'rop2FoldSelectTimerWall')}
    return { ${src.slice(seamStart, seamEnd)} };
  `)(h.sandbox.rop2, h.canvas, () => h.sandbox.Date.now(), () => { menuOpen = true; });

  const adapter = createRoP2SelectAdapter({ canvas: h.canvas, session: seam });
  adapter.mount();

  // CLR key arrives at 1010 before first draw (10 ms after handoff at 1000)
  h.setNow(1010);
  assert.equal(adapter.handleKey('CLR'), 'back');
  assert.equal(menuOpen, true, 'menu opened on CLR');
  assert.equal(s.select.timerPaused, true, 'STimer paused on CLR');
  assert.equal(s.select.timerElapsedMs, 10, 'banked 10 ms into elapsed');

  // 60 s notebook dwell: no VM frame reaches select
  const menuFrame = frame(61000, 60000);
  assert.equal(menuFrame.elapsed, 10);
  assert.equal(menuFrame.timerPaused, true);

  // Return from menu at 61010
  menuOpen = false;
  const returned = frame(61010, 50);
  assert.equal(returned.elapsed, 10, 'resumed draw keeps 10 ms from pause bank (not charged 60000 ms dwell)');
  assert.equal(returned.display, 14, '15000 - 10 = 14990 ms floors to 14 s');
  assert.equal(returned.confirmed, false, 'choice stays unanswered');
  assert.equal(returned.timerPaused, false, 'timer unpaused on return');
});

test('S10-R4-03-REVIEW-02: short menu 7 / 9 before deferred choice first draw pauses STimer and resumes from pause bank', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const root = ROOT;
  const src = fs.readFileSync(path.join(root, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
  const maps = readJson(path.join(ASSETS, 'maps.json')).scenes;

  for (const shortKey of ['7', '9']) {
    const s = bootSession(maps);
    let menuOpen = false;
    const h = createRealRoP2HostContext({
      src,
      session: s,
      extraScope: {
        rop2Menu: { isOpen: () => menuOpen },
        rop2AccrueInheritedMenuPlaytime() {},
        rop2GameFrameKeyProcFrame() {},
        rop2PollRoomTimerAfterInput() {},
        rop2ReplayLatchedWorldOk() {},
        rop2WorldOkDue: false,
        ROP2_DRAW_BACK: null,
        rop2MenuScheduledStep() {},
        rop2MenuRenderTailTouch() {},
        rop2MenuAnimPending: false,
        async rop2RepaintScheduled() {},
      },
    });

    function frame(at, delta) {
      h.setNow(at);
      h.sandbox.rop2FrameLastSample = at;
      h.sandbox.rop2GameSlice(delta);
      assert.equal(h.canvas.dataset.rop2HostError, undefined);
      return {
        at,
        elapsed: s.select?.timerElapsedMs,
        display: s.select?.displaySeconds,
        confirmed: s.select?.confirmed,
        timerPaused: s.select?.timerPaused,
      };
    }

    frame(950, 50);
    frame(1000, 50); // handoff at 1000

    // Short-menu opener seam
    const shortMenuOpener = new Function('rop2', 'canvas', 'wall', 'openMenu', `
      const Date = { now: wall };
      const rop2FrameLastSample = 1000;
      const rop2VmFn = (name) => rop2.session[name];
      const openRoP2SelectMenuOverSelect = async (tab) => { openMenu(); return 'short-menu-' + tab; };
      const openRoP2NativeMenu = async () => false;
      ${extractFunction(src, 'rop2FoldSelectTimerWall')}
      ${extractFunction(src, 'openRoP2ShortMenu')}
      return openRoP2ShortMenu;
    `)(h.sandbox.rop2, h.canvas, () => h.sandbox.Date.now(), () => { menuOpen = true; });

    h.setNow(1015);
    const result = await shortMenuOpener(shortKey);
    assert.equal(result, `short-menu-${shortKey === '7' ? 1 : 2}`);
    assert.equal(menuOpen, true);
    assert.equal(s.select.timerPaused, true);
    assert.equal(s.select.timerElapsedMs, 15, 'banked 15 ms into elapsed');

    // Return after 60 s dwell
    frame(61000, 60000);
    menuOpen = false;
    const returned = frame(61015, 50);
    assert.equal(returned.elapsed, 15, `key ${shortKey}: keeps 15 ms from pause bank`);
    assert.equal(returned.display, 14);
    assert.equal(returned.confirmed, false);
    assert.equal(returned.timerPaused, false);
  }
});

function bootSession(maps) {
  const s = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  s.mapId = 122;
  const instructions = s.decodeFunction(maps.find((m) => m.id === 122), 2);
  s.funcQueue = [{ id: 2, pc: instructions.findIndex((i) => i.opcode === 21), instructions }];
  return s;
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-04-profile-dsc-inherited-title-color.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-04-profile-dsc-inherited-title-color", async () => {
/** S10-R4-04: Fast entry to a profile description loses the inherited title colour.
 *
 * Native rules in libroomofprey2.arm32:
 *  - CharMenu_drawBg @0x2f874:
 *    0x2f990..0x2f9a8 sets selected row white and ordinary rows to the 0x888888 literal at 0x2fab0.
 *    CharMenu_Render 0x2fd58..0x2fd5c then draws the cancel art without changing the HF pen.
 *    With the first row selected, the last ordinary row leaves RGB565 0x8c51 (#888888).
 *  - CharDscMenu_drawText @0x2e90c:
 *    0x2e960 calls KeywordMenu_drawTitle (@0x594e8) BEFORE HF_SetColor(0xffffff) at 0x2e968 (callee @0x52c50).
 *    The title helper never changes the pen, so its prefix and subject inherit the old pen (#888888).
 *    The body text then sets and uses white (#ffffff).
 *  - CharDscMenu_Render @0x2ebd8:
 *    None of background, subtitle, or furniture calls HF_SetColor; the first detail frame
 *    inherits 0x8c51 (#888888) and the following frame inherits 0xffff (#ffffff).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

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

test('S10-R4-04: ELF pins CharMenu_drawBg ordinary row #888888 and CharDscMenu_drawText title before HF_SetColor(white)', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // CharMenu_drawBg ordinary row color literal @0x2fab0 is 0x888888
  assert.equal(u32(0x2fab0), 0x888888, '0x2fab0: literal 0x888888 (normal character row pen)');

  // CharDscMenu_drawText @0x2e960 calls KeywordMenu_drawTitle @0x594e8
  assert.equal(blTarget(0x2e960), 0x594e8, '0x2e960: bl KeywordMenu_drawTitle');

  // CharDscMenu_drawText @0x2e964 is mvn r0, #0xff000000 (0x00ffffff = white)
  assert.equal(u32(0x2e964), 0xe3e004ff, '0x2e964: mvn r0, #0xff000000 (white)');

  // CharDscMenu_drawText @0x2e968 calls HF_SetColor @0x52c50
  assert.equal(blTarget(0x2e968), 0x52c50, '0x2e968: bl HF_SetColor (after KeywordMenu_drawTitle)');
});

test('S10-R4-04: fast entry to profile description inherits #888888 title colour on first frame', () => withStrictOriginalRoP2(() => {
  const hfPen = { color: '#ffffff' };
  const content = {
    profiles: [{ id: 0, char: 0, subject: '신분', dsc: '경찰관이다.' }],
    charById: new Map([
      [0, { id: 0, name: '하태성', job: '경찰', age: 26, height: 178, sex: 0 }],
      [1, { id: 1, name: '서재호', job: '신문기자', age: 29, height: 175, sex: 0 }],
      [2, { id: 2, name: '박수정', job: '대학생', age: 22, height: 165, sex: 1 }],
      [3, { id: 3, name: '허강민', job: '회사원', age: 27, height: 180, sex: 0 }],
    ]),
    profileById: new Map([
      [0, { id: 0, char: 0, subject: '신분', dsc: '경찰관이다.' }],
    ]),
  };
  const host = {
    hfPen,
    getActivePen: () => hfPen.color,
    getSnapshot: () => ({ inventory: [] }),
    getRoster: () => [0, 1, 2, 3],
    getContent: () => content,
  };
  const ctl = createRoP2NativeMenu(host);
  ctl.open(1); // open character tab
  const extra = {
    rosterIds: [0, 1, 2, 3],
    inGame: true,
    profileEnabled: () => true,
    profileSwitch: () => 1,
  };

  const canvas = { width: 240, height: 400 };
  const ctx = {
    canvas,
    fillStyle: '',
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillText() {},
    fillRect() {},
    drawImage() {},
  };
  const art = { banks: { GMEM: {}, CMENU: {} } };

  // Frame 1: render character list with row 0 selected.
  // Rows 1, 2, 3 draw with #888888. Frame leaves pen #888888.
  let menuSnap = ctl.snapshot();
  let ops = describeRoP2MenuDraw(menuSnap, {}, content, extra);
  let audit = paintRoP2Menu(ctx, ops, art);
  assert.equal(audit.pen, '#888888', 'character list frame leaves pen #888888');
  hfPen.color = audit.pen;

  // Fast entry: two OK inputs without intervening render:
  // 1st OK: selects char 0 -> opens profile grid (sub = 'char-info')
  // 2nd OK: selects profile 0 -> opens profile description (sub = 'char-dsc')
  ctl.key('OK');
  ctl.key('OK');

  menuSnap = ctl.snapshot();
  assert.equal(menuSnap.sub, 'char-dsc', 'in profile description');
  assert.equal(menuSnap.pen, '#888888', 'snapshot pen is #888888');

  // First detail frame render:
  ops = describeRoP2MenuDraw(menuSnap, {}, content, { ...extra, activePen: hfPen.color });
  const titleOp = ops.draws.find((d) => d.kind === 'num-title');
  assert.ok(titleOp, 'must have num-title draw');
  assert.equal(titleOp.color, '#888888', 'first detail frame title must inherit #888888 from character list');

  // Paint the first detail frame: title draws #888888, body sets and draws #ffffff, leaving #ffffff
  audit = paintRoP2Menu(ctx, ops, art);
  assert.equal(audit.pen, '#ffffff', 'first detail frame leaves #ffffff after body text');
  hfPen.color = audit.pen;

  // Second detail frame render:
  menuSnap = ctl.snapshot();
  ops = describeRoP2MenuDraw(menuSnap, {}, content, { ...extra, activePen: hfPen.color });
  const titleOp2 = ops.draws.find((d) => d.kind === 'num-title');
  assert.equal(titleOp2.color, '#ffffff', 'second detail frame title is now white');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-05-empty-keyword-title-format.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-05-empty-keyword-title-format", async () => {
/** S10-R4-05: An empty keyword detail prints 256 instead of the native 00 at cursor 255.
 *
 * Native rules in libroomofprey2.arm32:
 *  - KeywordMenu_drawTitle @0x594e8:
 *    0x59504: add r2, r2, #1 (0xe2822001)
 *    0x59508: and r2, r2, #0xff (0xe20220ff)
 *    0x59520: calls sprintf with '%02d.' (@0x862e0).
 *    When list cursor is 255 (wrapped in an empty list via shiftCurSel3),
 *    (255 + 1) & 0xff = 0, which formats as '00.' (occupying two digits).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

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

test('S10-R4-05: ELF pins KeywordMenu_drawTitle add #1 then and #0xff before sprintf %02d.', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);

  // 0x59504: add r2, r2, #1
  assert.equal(u32(0x59504), 0xe2822001, '0x59504: add r2, r2, #1');

  // 0x59508: and r2, r2, #0xff
  assert.equal(u32(0x59508), 0xe20220ff, '0x59508: and r2, r2, #0xff');
});

test('S10-R4-05: num-title formats cursor 255 as 00. (masked to u8)', () => {
  const rendered = [];
  const font = {
    font: {},
    layout: (text) => ({ pages: [{ lines: [{ items: [{ char: text }] }] }] }),
    drawPage: (_ctx, _f, page) => {
      rendered.push(page.lines[0].items[0].char);
      return 1;
    },
  };
  const ctx = {
    save() {},
    restore() {},
  };

  paintRoP2Menu(
    ctx,
    { tab: 2, tabKey: 'keyword-dsc', draws: [{ kind: 'num-title', number: 255, text: '테스트', cx: 120, y: 191, color: '#ffffff' }] },
    { banks: {}, font },
  );

  assert.equal(rendered[0], '00.', 'cursor 255 must format as "00." (not "256.")');
  assert.equal(rendered[1], '테스트');

  // Also verify normal cursor numbers:
  rendered.length = 0;
  paintRoP2Menu(
    ctx,
    { tab: 2, tabKey: 'keyword-dsc', draws: [{ kind: 'num-title', number: 0, text: '첫번째', cx: 120, y: 191, color: '#ffffff' }] },
    { banks: {}, font },
  );
  assert.equal(rendered[0], '01.');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-r4-06-empty-keyword-detail-lr.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-r4-06-empty-keyword-detail-lr", async () => {
/** S10-R4-06: Left and Right stop working in the reachable empty keyword detail.
 *
 * Native rules in libroomofprey2.arm32:
 *  - KeywordDscMenu_KeyPressed @0x5af10:
 *    Left/Right at 0x5af7c..0x5af8c branches to DscLeftRight (0x5b014..0x5b01c),
 *    irrespective of keyword count.
 *  - KeywordDscMenu_DscLeftRight @0x58fc4:
 *    0x58fe0 calls MenuFrame_keyLeftRight (@0x612f4) without a total guard.
 *    0x58fe4 reads the changed u8 cursor from _keyWordMenu.
 *    0x58fec calls selectKeyword (@0x58ebc) to re-read the entry.
 *    When total is 0, MenuFrame_keyLeftRight / shiftCurSel3 performs division by zero
 *    which leaves the numerator as remainder, storing (sel + dir) & 0xff:
 *    Right from 0 stores 1, Left from 0 stores 255.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');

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

test('S10-R4-06: ELF pins KeywordDscMenu_DscLeftRight calls MenuFrame_keyLeftRight and selectKeyword without total guard', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const branchTarget = (va) => {
    const insn = u32(va);
    const op = (insn >>> 24) & 0x0f;
    assert.ok(op === 0x0a || op === 0x0b, `expected B or BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // KeywordDscMenu_DscLeftRight @0x58fe0 calls MenuFrame_keyLeftRight @0x612f4
  assert.equal(branchTarget(0x58fe0), 0x612f4, '0x58fe0: bl MenuFrame_keyLeftRight');

  // KeywordDscMenu_DscLeftRight @0x58fec tail calls selectKeyword @0x58ebc
  assert.equal(branchTarget(0x58fec), 0x58ebc, '0x58fec: b selectKeyword');
});

test('S10-R4-06: Left and Right navigate u8 cursor in empty keyword detail', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  const host = {
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => ({ keywords: [] }),
    getKeywordAccess: () => [0, 0, 0, 2],
    getKeywordSwitch: () => 0,
  };
  const m = createRoP2NativeMenu(host);
  m.syncExternal({ inGame: true, kwAccess: [0, 0, 0, 2] });
  m.open(2); // open keyword tab

  // Move to accessible category 3 and settle on grid focus (kwTab === 0):
  m.key('up');
  m.key('left');
  m.beginRender({ scheduled: true });
  assert.equal(m.snapshot().cat, 3);
  assert.equal(m.snapshot().kwTab, 0);

  // Enter the empty keyword detail:
  m.key('OK');
  assert.equal(m.snapshot().sub, 'keyword-dsc');
  assert.equal(m.snapshot().sel, 0, 'starts at cursor 0');

  // Press Right: native advances cursor 0 -> 1 even though total == 0
  m.key('right');
  assert.equal(m.snapshot().sel, 1, 'Right from 0 in empty detail must advance cursor to 1');

  // Press Left: moves 1 -> 0
  m.key('left');
  assert.equal(m.snapshot().sel, 0, 'Left from 1 returns cursor to 0');

  // Press Left from 0: wraps to 255 in u8 arithmetic
  m.key('left');
  assert.equal(m.snapshot().sel, 255, 'Left from 0 wraps cursor to 255');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s10-v01-closed-choice-stale-span.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s10-v01-closed-choice-stale-span", async () => {
/** S10-V01: Closed choice bodies retain an obsolete page span through the fade and change the next dialogue OK.
 *
 * Native rules in libroomofprey2.arm32:
 *  - EventMgr_tickMovie @0x3dfb8..0x3dfc8:
 *    During select close-fade frames (closePhase 1..8), popup check (EventMgr_isSelectPopup @0x397d8)
 *    returns 1 and EventMgr_tickMovie unconditionally calls EventMgr_tickTextBox @0x3dc94 at 0x3dfc4.
 *  - EventMgr_tickTextBox @0x3dc94:
 *    Calls EventMgr_setCurLineLength @0x3d140 at 0x3dcc8 / 0x3dce0.
 *  - EventMgr_setCurLineLength @0x3d140:
 *    Calls HF_GetByteLenPrintable @0x526f0 at 0x3d170. Because textId is -1 (closed box),
 *    total length is 0, so HF_GetByteLenPrintable returns 0.
 *    0x3d178: str r0, [r4, #0x8c] stores 0 into +0x8c (pageLen).
 *    0x3d1a0: str r0, [r4, #0x88] stores 0 into +0x88 (cursor).
 *  - EventMgr_keyPressedInTextBox @0x3d1f8:
 *    0x3d230 calls EventMgr_isProceedTalk @0x39598, which compares cursor (+0x88) and pageLen (+0x8c).
 *    When cursor >= pageLen (0 >= 0 for the newly installed text before its first tick),
 *    isProceedTalk returns 0 (page complete).
 *    0x3d238 takes the fall-through page branch (0x3d23c..0x3d268), calling setCurLineLength
 *    to measure the first page, and stores 0 into cursor (+0x88) at 0x3d268.
 *    Therefore, the first early OK before typing begins does NOT reveal the text; it turns page
 *    and keeps cursor at 0.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));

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
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('S10-V01: ELF pins EventMgr_tickMovie calling tickTextBox during fade, setCurLineLength storing 0 into pageLen/cursor, and isProceedTalk cursor/pageLen comparison', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_tickMovie @0x3dfb8..0x3dfc4: select arm calls tickTextBox @0x3dc94
  assert.equal(blTarget(0x3dfc4), 0x3dc94, '0x3dfc4: bl EventMgr_tickTextBox');

  // EventMgr_setCurLineLength @0x3d178 stores printable length into [r4, #0x8c] (pageLen)
  assert.equal(u32(0x3d178), 0xe584008c, '0x3d178: str r0, [r4, #0x8c]');

  // EventMgr_setCurLineLength @0x3d1a0 stores clamped next cursor into [r4, #0x88] (cursor)
  assert.equal(u32(0x3d1a0), 0xe5840088, '0x3d1a0: str r0, [r4, #0x88]');

  // EventMgr_keyPressedInTextBox @0x3d230 calls EventMgr_isProceedTalk @0x39598
  assert.equal(blTarget(0x3d230), 0x39598, '0x3d230: bl EventMgr_isProceedTalk');

  // EventMgr_isProceedTalk @0x395a8 loads cursor [r2, #0x88], 0x395ac loads pageLen [r2, #0x8c], 0x395b0 cmp r0, r3
  assert.equal(u32(0x395a8), 0xe5920088, '0x395a8: ldr r0, [r2, #0x88]');
  assert.equal(u32(0x395ac), 0xe592308c, '0x395ac: ldr r3, [r2, #0x8c]');
  assert.equal(u32(0x395b0), 0xe1500003, '0x395b0: cmp r0, r3');
});

test('S10-V01: choice fade ticks closed textbox to 0 pageLen, preventing premature reveal on next dialogue early OK', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillText() {}, fillRect() {}, drawImage() {},
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 1, height: 1 };
      const p = Promise.resolve({ __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) });
      renderer.cache.set(src, p);
      return p;
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => readJson(path.join(ASSETS, name)),
    href: 'http://localhost/?game=2',
  });

  const s = boot.session;
  // Shipped site: SCR_M_00 F24 basic-controls choice opcode 65
  // body text has 38 CP949 bytes
  boot.enterScene(0);
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [{
    id: 0, pc: 0,
    instructions: [
      { opcode: 65, operands: Uint8Array.from([0, 118, 10, 11, 2, 3]), offset: 431 },
    ],
  }];
  s.tick(0);
  assert.equal(s.wait, 'select');

  // Frame 0: arm box
  boot.advanceRoomTick();
  // Frame 1: typing begins, pageLen becomes 38
  boot.advanceRoomTick();
  assert.equal(boot.dialogueRevealState().pageLen, 38, 'choice body has 38 byte page span');

  // Let choice body finish typing
  while (!boot.dialogueRevealState().complete) {
    boot.advanceRoomTick();
  }
  assert.equal(boot.dialogueRevealState().typed, 38, 'choice body fully typed out');

  // Confirm choice with OK (beginSelectConfirm)
  s.beginSelectConfirm(0);
  assert.equal(s.select.closePhase, 1, 'close fade starts at phase 1');

  // Step through fade frames
  while (s.wait === 'select') {
    s.tick(50);
    boot.advanceRoomTick();
    if (s.wait === 'select') {
      assert.equal(boot.dialogueRevealState().pageLen, 0, 'closed body pageLen must be reset to 0 during fade frames');
    }
  }

  // Now next dialogue arrives (shipped continuation text 119: opcode 44)
  s.wait = 'dialogue';
  s.dialogue = { opcode: 44, rawText: '{[튜토리얼]&;메뉴 사용.', closed: false };

  // Before any typing tick (advanceRoomTick), an early OK key arrives:
  // In native APK, because pageLen was reset to 0 during select fade,
  // completeDialogueReveal returns null (cursor 0 is not < pageLen 0),
  // and turnDialoguePage advances the page/measures line length, leaving cursor at 0.
  const revealVerdict = boot.completeDialogueReveal();
  assert.equal(revealVerdict, null, 'early OK before first tick must not reveal when inherited pageLen is 0');

  const turnVerdict = boot.turnDialoguePage();
  assert.equal(turnVerdict, 'page', 'early OK must turn page / measure first line instead of reveal');

  const state = boot.dialogueRevealState();
  assert.equal(state.typed, 0, 'early OK leaves typed cursor at 0 (does not reveal the text)');
  assert.equal(state.lastKey, 'page', 'verdict is page, not reveal');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-inventory-key-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-inventory-key-frame", async () => {
/** S11-06 — inventory keys update state immediately but their visible
 *  repaint waits for the next native timer frame.
 *
 *  Native: `onHandleEvent @0x2e644` forwards a key straight to
 *  `MainFrame_KeyPressed @0x5b834` (no draw). `ItemMenu_KeyPressed @0x58a4c`
 *  changes the selection/popup state through the menu helpers and returns;
 *  the display is only redrawn by `timerCB @0x68c60`, which calls
 *  `MainFrame_Process @0x68c80` and `MainFrame_Render @0x68c84` and flushes
 *  the frame at 0x68cb0. The port called renderRoP2MenuFrame({scheduled:false})
 *  from the DOM key callback, painting an in-between frame; the pump already
 *  owns a per-frame menu repaint.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

/** The in-game notebook keydown listener (the one that queues menu keys). */
function menuKeyListenerSource() {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
      && (node.arguments?.[1]?.type === 'ArrowFunctionExpression' || node.arguments?.[1]?.type === 'FunctionExpression')) {
      const src = SOURCE.slice(node.arguments[1].start, node.arguments[1].end);
      if (src.includes('rop2MenuTapQueue.push')) found = src;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error('menu keydown listener not found in src/app.js');
  return found;
}

function makeEnv() {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [0, 1] }), getRoster: () => [], getContent: () => ({}) });
  menu.open(0); // ITEM leaf
  const calls = { renders: 0 };
  const queue = [];
  const scope = {
    rop2InputLive: () => true,
    rop2SoftkeyStarted: true,
    rop2Menu: menu,
    rop2MenuKeyConsumed: false,
    rop2BrowserKeyIntent: (key) => (key === 'ArrowRight' ? 'right' : key === 'Escape' ? 'CLR' : null),
    rop2MenuTapQueue: queue,
    drainRoP2MenuTapQueue: async () => { while (queue.length > 0) await queue.shift()(); },
    rop2Host: { audio: { noteGesture() {}, handle() {} } },
    rop2GameStarted: true,
    rop2: { session: { snapshot: () => ({ inventory: [0, 1], mapId: 0 }) } },
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate() {},
    renderRoP2MenuFrame: async () => { calls.renders += 1; },
    rop2MenuLastResolvedCell: null,
    canvas: { dataset: {} },
  };
  const listener = new Function('scope', 'event', `with (scope) { return (${menuKeyListenerSource()})(event); }`);
  const press = async (key) => {
    const event = { key, preventDefault() {}, stopPropagation() {} };
    listener(scope, event);
    // The listener pushes one async task and drains it; wait for completion.
    for (let i = 0; i < 4; i += 1) await Promise.resolve();
  };
  return { calls, menu, press };
}

test('guest words: item keys do not draw; timerCB owns Process/Render/flush', () => {
  assert.equal(branchTarget(0x68c80), 0x5bf9c, 'timerCB -> MainFrame_Process');
  assert.equal(branchTarget(0x68c84), 0x5b80c, 'timerCB -> MainFrame_Render');
  assert.equal(u32(0x5b824), 0xe593f000, 'render dispatches the installed callback exactly once');
});

test('S11-06: a RIGHT key on the item leaf does not paint an unscheduled frame', async () => {
  const env = makeEnv();
  await env.press('ArrowRight');
  assert.equal(env.menu.snapshot().sel, 1, 'the selection changed immediately (ItemMenu_KeyPressed @0x58a4c)');
  assert.equal(env.calls.renders, 0, 'no unscheduled ItemMenu paint between native timer frames');
});

test('S11-06 / S12-02: CLR from the item leaf to root and the root close both defer paint until timerCB', async () => {
  const env = makeEnv();
  await env.press('Escape');
  assert.equal(env.menu.snapshot().overview, true, 'CLR returned to the GameMenu root (ItemMenu_keyPressed_SelectItem @0x57c8c -> GameMenu_isBackGameMenuTab @0x47414 -> GameMenu_SetElementFunc @0x45ce4)');
  assert.equal(env.calls.renders, 0, 'no unscheduled GameMenu root paint before the next timerCB (@0x68c84)');
  await env.press('Escape');
  assert.equal(env.menu.isOpen(), false, 'second CLR on the GameMenu root closes the notebook (GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close @0x49940)');
  // GameMenu_Close @0x49940 only installs the room owner
  // (GameFrame_SetElementFunc @0x432f4 at 0x4997c); onHandleEvent @0x2e644 ->
  // MainFrame_KeyPressed @0x5b834 never renders, so the last notebook frame
  // stands until the next timerCB. The room paint on that timerCB is asserted
  // in tests/rop2-s12-r3-menu-render-phase.test.js.
  assert.equal(env.calls.renders, 0, 'closing the notebook paints nothing in the key callback');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-item-event-render-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-item-event-render-boundary", async () => {
/** S11-05 — an item cursor confirmation dispatches its event inside the
 *  GameFrame render pass; the new EventMgr layer is painted on the NEXT
 *  native render, not in the confirming frame.
 *
 *  Native: `MainFrame_Render @0x5b80c` loads the installed render callback
 *  once (0x5b81c-0x5b824) and calls it; it never re-enters a replacement
 *  callback installed during that call. `GameFrame_Render @0x45850` draws
 *  Map_drawMap @0x5f0a8 (whose Cursor_drawCursor @0x30eb8 draws the item icon
 *  at 0x3113c and, motion 1, calls Cursor_doingOkKey @0x30dd4 at 0x31170),
 *  then drawUI @0x42b0c and the rest of the room HUD. The event dispatched by
 *  Cursor_doingOkKey (EventMgr_OnEventMsgOkKey @0x3f9e8) installs the
 *  EventMgr renderer for the following MainFrame_Render.
 *
 *  The port dispatched and repainted in the same slice. These tests drive the
 *  production rop2RunWorldOkDone / rop2RepaintNow / syncRoP2SurfaceTransitions
 *  functions extracted from src/app.js.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function extractFunctions(names) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  const found = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && names.includes(node.id?.name)) {
      found.set(node.id.name, SOURCE.slice(node.start, node.end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  for (const name of names) if (!found.has(name)) throw new Error(`missing ${name} in src/app.js`);
  return [...found.values()].join('\n');
}

test('guest words: the GameFrame render dispatches during its own pass', () => {
  assert.equal(u32(0x5b81c), 0xe7923003, 'MainFrame_Render loads the installed render slot');
  assert.equal(u32(0x5b824), 0xe593f000, 'and tail-calls exactly that callback');
  assert.equal(branchTarget(0x45858), 0x5f0a8, 'GameFrame_Render draws Map_drawMap first');
  assert.equal(branchTarget(0x4585c), 0x42b0c, 'then drawUI');
  assert.equal(branchTarget(0x3113c), 0x56794, 'Cursor_drawCursor draws the item icon');
  assert.equal(branchTarget(0x31170), 0x30dd4, 'and calls Cursor_doingOkKey for motion 1');
});

function repaintEnv(flag) {
  const calls = { rooms: [], dialogue: 0, overlays: 0, timer: [], ptone: 0 };
  const snap = {
    error: null, mapId: 0, wait: 'dialogue', dialogue: { rawText: '관찰했다.' }, queue: [], skipping: false,
  };
  const scope = {
    rop2RenderOwnedEventPending: flag,
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2: {
      session: { snapshot: () => snap },
      renderRoom: async (options) => {
        calls.rooms.push(options);
        return { spritesDrawn: 0, partsDrawn: 0, mapId: 0, bgW: 240, bgH: 400, mapDeleted: false, mapFade: null, camFx: null, fx: null, cellsAdvanced: false };
      },
      ensureDialogueArt: async () => {},
      paintDialogue: () => { calls.dialogue += 1; return { pageIndex: 0, pageCount: 1, hasMore: false }; },
      paintPTone: () => { calls.ptone += 1; },
    },
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2Host: { select: { invalidate() {} } },
    publishRoP2BandAudit() {},
    syncRoP2DialoguePaging() {},
    paintRoP2Overlays() { calls.overlays += 1; },
    paintRoP2RoomTimerHud(force) { calls.timer.push(force === true); },
    canvas: { dataset: {} },
    renderRoP2MenuFrame: async () => {},
  };
  const run = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2RepaintNow'])}
    return rop2RepaintNow;
  }`)(scope);
  return { calls, scope, run };
}

test('S11-05: the confirming repaint keeps the GameFrame layer and defers the event layer', async () => {
  const env = repaintEnv(true);
  await env.run();
  assert.equal(env.calls.rooms.length, 1);
  assert.equal(env.calls.rooms[0].frameOwnerHold, true, 'the room/HUD/icon GameFrame pass still runs');
  assert.equal(env.calls.dialogue, 0, 'no new dialogue paint in the confirming slice');
  assert.equal(env.calls.overlays, 0, 'no acquisition/select overlay paint either');
  assert.deepEqual(env.calls.timer, [true], 'the GameFrame drawTimer tail still runs');
  assert.equal(env.calls.ptone, 0, 'EventMgr ptone waits for the next render');
});

test('S11-05: the next render paints the installed EventMgr layer normally', async () => {
  const env = repaintEnv(false);
  await env.run();
  assert.equal(env.calls.rooms[0].frameOwnerHold, false);
  assert.equal(env.calls.dialogue, 1, 'the dialogue is painted on the following render');
  assert.equal(env.calls.overlays, 1);
  assert.equal(env.calls.timer.length, 0, 'the timer rides paintRoP2Overlays');
  assert.equal(env.calls.ptone, 1);
});

test('S11-05: syncRoP2SurfaceTransitions holds the wait transition for one frame', () => {
  const calls = { repaint: 0, published: 0 };
  const scope = {
    rop2GameStarted: true,
    rop2PrevWait: null,
    rop2RenderOwnedEventPending: true,
    rop2Mini: null,
    rop2SessionTickedThisSlice: false,
    rop2: { session: { snapshot: () => ({ error: null, wait: 'dialogue', skipping: false }) } },
    rop2RepaintAfterTap: () => { calls.repaint += 1; return Promise.resolve(); },
    rop2PublishWaitState: () => { calls.published += 1; },
  };
  const sync = new Function('scope', `with (scope) {
    ${extractFunctions(['syncRoP2SurfaceTransitions'])}
    return syncRoP2SurfaceTransitions;
  }`)(scope);
  sync();
  assert.equal(scope.rop2PrevWait, null, 'the transition is not classified in the confirming slice');
  assert.equal(calls.repaint, 0);
  scope.rop2RenderOwnedEventPending = false;
  sync();
  assert.equal(scope.rop2PrevWait, 'dialogue', 'the next slice sees the new wait');
  assert.equal(calls.repaint, 1, 'and repaints it exactly once');
});

test('S11-05: rop2RunWorldOkDone marks the render-owned dispatch', async () => {
  const calls = { dispatch: 0, drain: 0 };
  const session = {
    mapId: 0,
    camFx: null,
    game: { liveCursorType: 0 },
    effects: [],
    dispatchEvent() { calls.dispatch += 1; return true; },
  };
  const scope = {
    rop2RenderOwnedEventPending: false,
    rop2WorldOkPending: { okSeq: 7, mapId: 0, block: null, type: 'hotspot', kind: 'hotspot', trigger: 2, eventId: 1, verbLabel: 'v' },
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2: { session, roomCursorVisual: () => ({ type: 1 }), noteSpaceFlash() {} },
    rop2DrainWorldDispatch: async () => { calls.drain += 1; },
    canvas: { dataset: {} },
  };
  const run = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2RunWorldOkDone'])}
    return rop2RunWorldOkDone;
  }`)(scope);
  run();
  assert.equal(scope.rop2RenderOwnedEventPending, true, 'the dispatch is flagged as render-phase');
  assert.equal(calls.dispatch, 1, 'the event is still dispatched immediately');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(calls.drain, 1);
});

test('guest words: GameFrame_drawGameBotUI @0x44bb0 draws band + MENU unconditionally and skips the 5 quick icons only on isSelectPopup', () => {
  assert.equal(branchTarget(0x45860), 0x44bb0, 'GameFrame_Render calls GameFrame_drawGameBotUI right after drawUI');
  assert.equal(branchTarget(0x44bcc), 0x397d8, 'GameFrame_drawGameBotUI queries EventMgr_isSelectPopup');
  assert.equal(branchTarget(0x44be0), 0x44c0c, 'bne skips kind-1 quick icons only when isSelectPopup != 0');
  assert.equal(branchTarget(0x44c08), 0x44424, 'drawUIBack(..., 1) draws the 5 quick icons');
  assert.equal(branchTarget(0x44c20), 0x44424, 'tail drawUIBack(0, H-9, 2) unconditionally draws the alpha band + MENU label');
});

async function bootPack2Recorder() {
  const assetsDir = path.join(ROOT, 'public', 'assets2');
  assert.ok(fs.existsSync(path.join(assetsDir, 'manifest.json')), 'assets2 must be staged');
  const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const manifestJson = readJson(path.join(assetsDir, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const quickSrcs = new Set([0, 1, 2, 3, 4].map((idx) => manifestJson.images.find((i) => i.id === guiRec.imageIds[idx])?.src).filter(Boolean));
  const menuSrc = manifestJson.images.find((i) => i.id === guiRec.imageIds[12])?.src;
  const bandGuiSrcs = new Set([...quickSrcs, menuSrc].filter(Boolean));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() { ops.push(['save']); }, restore() { ops.push(['restore']); },
    translate: (x, y) => ops.push(['translate', x, y]), scale: (x, y) => ops.push(['scale', x, y]),
    beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage(img, x, y) { ops.push(['drawImage', img?.__id ?? 'img', x, y, this.globalAlpha]); },
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (d, x, y) => ops.push(['putImageData', x, y, d.width, d.height]),
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (n) => readJson(path.join(assetsDir, n)),
    href: 'http://localhost/?game=2',
  });
  return { boot, ops, spaceSrc, quickSrcs, menuSrc, bandGuiSrcs };
}

function settleToIdle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

test('S11-05: real createRoP2Boot renderRoom({ frameOwnerHold: true }) paints the bottom softkey band + 5 quick icons + MENU on event waits and skips only the 5 icons on select', async () => {
  const { boot, ops, spaceSrc, quickSrcs, menuSrc, bandGuiSrcs } = await bootPack2Recorder();
  const s = boot.session;
  boot.enterScene(94);
  settleToIdle(s);

  // Control: idle GameFrame paints 2 strips, 5 quick icons + MENU (6 band GUI blits), and 1 band fill at y=391
  ops.length = 0;
  const idle = await boot.renderRoom({ gameFrame: true, ptone: false });
  assert.equal(idle.hudBand.owner, 'idle');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc).length, 2, 'idle paints 2 IMG_SPACE strips');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 6, 'idle paints 5 quick icons + MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'idle paints bottom alpha band');

  // Dispatch a hotspot OK that installs a live dialogue wait (simulating Cursor_doingOkKey @0x31170)
  assert.equal(s.inspect(4), true);
  assert.equal(s.wait, 'dialogue');

  // Held confirming GameFrame pass: must still paint the full GameFrame_drawGameBotUI layer
  ops.length = 0;
  const held = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: true });
  assert.equal(held.drawUI?.skipped, false, 'held frame paints drawUI');
  assert.equal(held.hudBand.owner, 'idle', 'held frame keeps GameFrame_drawGameBotUI idle owner');
  assert.equal(held.hudBand.icons.length, 5, 'held frame plans all 5 quick icons');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === spaceSrc).length, 2, 'held frame paints 2 IMG_SPACE strips');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 6, 'held frame paints 5 quick icons + MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'held frame paints bottom alpha band');

  // Following EventMgr pass (frameOwnerHold: false) on the same dialogue wait omits the GameFrame band/icons
  ops.length = 0;
  const eventPass = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: false });
  assert.equal(eventPass.drawUI, null);
  assert.equal(eventPass.hudBand.owner, 'event-skip');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 0, 'EventMgr room pass paints no quick icons or MENU label');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 0, 'EventMgr room pass paints no GameFrame band');

  // QuickMenu (gameFrame: false) never paints GameFrame chrome even if frameOwnerHold is passed
  ops.length = 0;
  const qmPass = await boot.renderRoom({ gameFrame: false, ptone: false, frameOwnerHold: true });
  assert.equal(qmPass.drawUI, null);
  assert.equal(qmPass.hudBand.owner, 'quickmenu-none');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && bandGuiSrcs.has(o[1])).length, 0);
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 0);

  // Select wait: GameFrame_drawGameBotUI @0x44bcc..0x44be0 skips the 5 quick icons when isSelectPopup != 0,
  // while @0x44c0c..0x44c20 still paints the alpha band + MENU label on the held GameFrame pass
  settleToIdle(s);
  boot.enterScene(0);
  settleToIdle(s);
  assert.equal(s.inspect(1), true);
  for (let n = 0; n < 2000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  ops.length = 0;
  const selectHeld = await boot.renderRoom({ gameFrame: true, ptone: false, frameOwnerHold: true });
  assert.equal(selectHeld.hudBand.owner, 'select-menu');
  assert.equal(selectHeld.hudBand.icons.length, 0, 'isSelectPopup skips the 5 quick icons');
  assert.equal(selectHeld.hudBand.painted, 'room');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && quickSrcs.has(o[1])).length, 0, 'no quick icons painted on select');
  assert.equal(ops.filter((o) => o[0] === 'drawImage' && o[1] === menuSrc).length, 1, 'MENU label still painted');
  assert.equal(ops.filter((o) => o[0] === 'putImageData' && o[2] === 391 && o[3] === 240 && o[4] === 9).length, 1, 'bottom alpha band still painted');
});

test('S11-05: rop2PaintFrame defers acquisition/select overlays during the confirming GameFrame slice', () => {
  const calls = { overlays: 0, timer: [] };
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2Host: {
      gameover: { status: () => ({ mounted: false, running: false }) },
      credits: { status: () => ({ mounted: false, running: false }) },
    },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2RenderOwnedEventPending: true,
    paintRoP2Overlays() { calls.overlays += 1; },
    paintRoP2RoomTimerHud(force) { calls.timer.push(force === true); },
  };
  const paintFrame = new Function('scope', `with (scope) {
    ${extractFunctions(['rop2PaintFrame'])}
    return rop2PaintFrame;
  }`)(scope);
  paintFrame({ scheduled: true });
  assert.equal(calls.overlays, 0, 'confirming slice does not paint acquisition/select overlays before rop2RepaintChain');
  assert.deepEqual(calls.timer, [true], 'confirming slice keeps GameFrame_drawTimer(0)');

  scope.rop2RenderOwnedEventPending = false;
  paintFrame({ scheduled: true });
  assert.equal(calls.overlays, 1, 'next slice paints EventMgr overlays normally');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-menu-anim-reload.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-menu-anim-reload", async () => {
/** S11-04 — the in-game inventory title animation restarts at frame 0 when a
 *  run's game resources are (re)loaded after quitting to the main menu.
 *
 *  Native: quitting runs LoadFrame load-what 5 (`bl GameFrame_ReleaseRes
 *  @0x44c70` at 0x5b740), which releases `_cSprGMenu` through
 *  GameMenu_ReleaseRes. Starting/continuing runs load-what 3 (`bl
 *  GameFrame_changeLoadRes @0x44c2c` at 0x5b7e0) -> GameMenu_LoadRes
 *  @0x4a17c -> SP_loadSpResS @0x72a34 -> SP_loadSprite @0x72440, whose
 *  0x72a18-0x72a20 stores zero to sprite+0x38 (the GM_T frame byte at
 *  _cSprGMenu+0x40). `GameMenu_drawSubMenuTitle @0x46e28` draws that frame and
 *  stores return+1, so the reloaded game's first inventory frame is 0.
 *
 *  The port's controller carries `anim` across quit/new-run; this test drives
 *  the production controller and the production startRoP2Run host function.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

function sourceOf(name) {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = SOURCE.slice(node.start, node.end);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error(`${name} not found in src/app.js`);
  return found;
}

test('guest words: load-what 5 releases and load-what 3 reloads SPR_GM_T from frame 0', () => {
  assert.equal(branchTarget(0x5b740), 0x44c70, 'LoadFrame load-what 5 -> GameFrame_ReleaseRes');
  assert.equal(branchTarget(0x5b7e0), 0x44c2c, 'LoadFrame load-what 3 -> GameFrame_changeLoadRes');
  assert.equal(branchTarget(0x4a1dc), 0x72a34, 'GameMenu_LoadRes -> SP_loadSpResS');
  assert.equal(u32(0x72a18), 0xe59d0028, 'SP_loadSprite reads the sprite argument');
  assert.equal(u32(0x72a20), 0xe5c03038, 'and stores frame byte 0 at sprite+0x38');
});

test('S11-04: the controller keeps anim across open/close but resetAnim clears it', () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }) });
  menu.open(0);
  for (let i = 0; i < 6; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 6, 'six scheduled renders advance the GM_T cell');
  menu.close();
  menu.open(0);
  assert.equal(menu.snapshot().anim, 6, 'ordinary close/open inside one run preserves the native sprite frame');
  menu.resetAnim();
  assert.equal(menu.snapshot().anim, 0, 'the game-resource reload restarts at frame 0');
});

test('S11-04: startRoP2Run resets the inventory title animation at the load boundary', async () => {
  const menu = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }) });
  menu.open(0);
  for (let i = 0; i < 6; i += 1) menu.stepAnim();
  assert.equal(menu.snapshot().anim, 6);
  const scope = {
    rop2GameStarted: false,
    rop2StartInFlight: false,
    rop2Menu: menu,
    rop2: { session: { profile: {} } },
    rop2Host: {
      audio: { handle() {} },
      title: { unmount() {} },
      saves: { beginNewGame() {} },
    },
    rop2ReleaseRunInterpreter() {},
    installRoP2DefaultFrameRate() {},
    beginRoP2Opening: async () => {},
  };
  const run = new Function('scope', `with (scope) {
    ${sourceOf('startRoP2Run')}
    return startRoP2Run;
  }`)(scope);
  await run('new');
  assert.equal(menu.snapshot().anim, 0, 'the new run starts its GM_T subtitle at frame 0');
  assert.equal(scope.rop2GameStarted, true, 'the production start path ran');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-merge-glow-blend.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-merge-glow-blend", async () => {
/** S11-02 — the held-item merge highlight must use the APK's RGB565 effect
 *  blend, not Canvas source-over at 200/255.
 *
 *  Native: `ItemMenu_drawBg @0x583e8` selects CMENU image 2 at 0x5857c-0x58584
 *  and calls `GM_DrawEffect` @0x585fc with flip 0x10 (@0x58590), raw alpha
 *  0xc8 (@0x585a4), anchor 9 and blend/mode 0. `GM_DrawEffect @0x4bee8` tails
 *  `GM_DrawEffectClip @0x4bcc0` (0x4bf84), whose mode-0 / alpha-200 branch
 *  dispatches the guest 565 blending leaf: per channel a table lookup on the
 *  5-bit quantised source/destination then a 5-bit alpha lerp.
 *
 *  The port already plans the right op (bank CMENU child 2, cell origin,
 *  alpha255 0xc8); only the compositor was wrong. This test paints one
 *  glow over a known 565 destination and compares the exact pixel.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const expand5 = (v) => (v << 3) | (v >> 2);
const expand6 = (v) => (v << 2) | (v >> 4);

/** Native GM_DrawImageBlendingClip565 mode-0 / alpha-byte pixel (the 5-bit
 *  table lookup + the 5-bit lerp; destination green keeps only its top 5
 *  bits). Returns the stored RGB565 word. */
function nativeBlend565(mode, alpha255, src, dst) {
  const sR = src[0] >> 3;
  const sG = (src[1] >> 2) >> 1;
  const sB = src[2] >> 3;
  const dR = dst[0] >> 3;
  const dG = (dst[1] >> 2) >> 1;
  const dB = dst[2] >> 3;
  const tR = effectBlendTableValue(mode, sR, dR);
  const tG = effectBlendTableValue(mode, sG, dG);
  const tB = effectBlendTableValue(mode, sB, dB);
  const a5 = alpha255 >> 3;
  const a5inv = 31 - a5;
  const a6 = (alpha255 & 0xf8) >> 2;
  const a6inv = 62 - a6;
  const oR = (tR * a5 + dR * a5inv) >> 5;
  const oB = (tB * a5 + dB * a5inv) >> 5;
  const oG6 = (((tG << 1) * a6 + ((dG << 1) * a6inv)) >> 6) << 5;
  return ((oR << 11) | (oG6 & 0x7e0) | (oB & 0x1f)) & 0xffff;
}

test('guest words: ItemMenu_drawBg runs GM_DrawEffect(CMENU[2], anchor 9, alpha 0xc8)', () => {
  assert.equal(u32(0x5857c), 0xe3a01002, 'mov r1,#2 — CMENU image 2');
  assert.equal(u32(0x58590), 0xe3a010c8, 'mov r1,#0xc8 — raw alpha byte 200');
  assert.equal(u32(0x585a8), 0xe3a01009, 'mov r1,#9 — anchor 9');
  assert.equal(branchTarget(0x585fc), 0x4bee8, 'bl GM_DrawEffect');
  assert.equal(branchTarget(0x4bf84), 0x4bcc0, 'GM_DrawEffect tails GM_DrawEffectClip');
});

test('S11-02: merge-glow composites through the native 565 blend (not canvas alpha)', () => {
  const canvas = makeSoftwareCanvas(240, 400);
  const ctx = canvas.ctx;
  // Distinct 565 planes so source-over and the native table differ.
  ctx.fillStyle = 'rgb(0,0,255)';
  ctx.globalAlpha = 1;
  ctx.fillRect(0, 0, 240, 400);
  const src = [255, 0, 0, 255];
  const image = { width: 1, height: 1, px: new Uint8ClampedArray(src) };
  let blits = 0;
  let puts = 0;
  const drawImage = ctx.drawImage;
  ctx.drawImage = function drawImageProbe(...args) { blits += 1; return drawImage.apply(this, args); };
  const putImageData = ctx.putImageData;
  ctx.putImageData = function putImageDataProbe(...args) { puts += 1; return putImageData.apply(this, args); };
  const audit = paintRoP2Menu(ctx, {
    tab: 0, tabKey: 'item', leafMeta: {},
    draws: [{ kind: 'merge-glow', bank: 'CMENU', child: 2, x: 0, y: 0, anchor: 9, alpha255: 0xc8 }],
  }, { banks: { CMENU: [null, null, image] } });
  const word = nativeBlend565(0, 0xc8, [255, 0, 0], [0, 0, 255]);
  const expected = [expand5((word >> 11) & 0x1f), expand6((word >> 5) & 0x3f), expand5(word & 0x1f), 255];
  assert.deepEqual([...canvas.px.slice(0, 4)], expected, 'pixel 0,0 is the native GM_DrawEffect 565 blend');
  assert.notDeepEqual(expected, [Math.round((255 * 200) / 255), 0, Math.round((255 * 55) / 255), 255], 'the source-over result differs');
  assert.equal(puts, 1, 'the effect path writes the blended pixels (565 rasterizer)');
  assert.equal(blits, 0, 'no canvas drawImage/globalAlpha for the glow');
  assert.deepEqual(audit.art.map((d) => d.kind), ['merge-glow'], 'the audit still records the glow');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s11-popup-hash-skip.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s11-popup-hash-skip", async () => {
/** S11-03 — a second '#' immediately after dismissing an item-acquisition
 *  popup must arm the native event skip in the same frame interval.
 *
 *  Native: `EventMgr_KeyPressed @0x3d29c` with `#` checks
 *  `EventMgr_isNtPopup @0x397ac` at 0x3d380; a live popup is retired at once
 *  by `EventMgr_closeEvtPopup @0x39780` (it writes -1 to type/argument
 *  immediately, 0x39794-0x3979c). The NEXT `#` before any Process/Render finds
 *  `[ev+0x16] == 0xff` (isNtPopup returns 0) and stores skip=1 at
 *  0x3d38c-0x3d398. `onHandleEvent @0x2e644` forwards every key straight to
 *  `MainFrame_KeyPressed @0x5b834` (0x2e66c-0x2e670), so no GameFrame latch
 *  serializes the two keys.
 *
 *  The port's `#` block routed on `wait === 'popup'` only. The first key
 *  leaves wait='popup' with popup=null until the scheduled acknowledgement
 *  tick, so the second key was swallowed by the acquisition adapter. This
 *  test runs the real app.js keydown listener (extracted) against a synthetic
 *  snapshot and asserts the routing.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');

/** The main pack-2 keydown listener (the one with the '#' skip arm). */
function keydownListenerSource() {
  const ast = parse(SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'document'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
      && (node.arguments?.[1]?.type === 'ArrowFunctionExpression' || node.arguments?.[1]?.type === 'FunctionExpression')) {
      const src = SOURCE.slice(node.arguments[1].start, node.arguments[1].end);
      if (src.includes('key:#:skip-pending')) found = src;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  ast.body.forEach(walk);
  if (!found) throw new Error('pack-2 keydown listener not found in src/app.js');
  return found;
}



function makeEnv({ packId, popup }) {
  const calls = { acquisition: 0, skip: 0 };
  const snap = { wait: 'popup', popup, queue: [], skipping: false, error: null, mapId: 0 };
  const scope = {
    rop2InputLive: () => true,
    rop2Host: {
      audio: { noteGesture() {} },
      acquisition: { handleKey() { calls.acquisition += 1; return 'dismiss'; } },
    },
    rop2MenuKeyConsumed: false,
    gate: { isCurrent: () => true },
    token: 1,
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2: {
      dialogueInputBlocked: () => false,
      isScenePaintPending: () => false,
      session: { gamePack: { id: packId }, snapshot: () => snap },
    },
    rop2NativeKeyForBrowserKey: () => 0x23,
    rop2KeyIntent: () => '#',
    canvas: { dataset: {} },
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2QuickMenuArtBlocked: () => false,
    rop2QmNativeKeyForEvent: () => 0x23,
    rop2Mini: null,
    rop2MiniKeyForEvent: () => 0x23,
    rop2KeyLatch: { code: 0 },
    rop2GameFrameOwnsKeys: () => false,
    rop2MovieSkipArm: async () => { calls.skip += 1; return 'start-skip'; },
  };
  const listener = new Function('scope', 'event', `with (scope) { return (${keydownListenerSource()})(event); }`);
  const event = {
    key: '#', target: null,
    preventDefault() {}, stopPropagation() {},
  };
  return { calls, snap, run: () => listener(scope, event) };
}

test('guest words: the popup close is immediate and the next # stores skip=1', () => {
  assert.equal(branchTarget(0x3d380), 0x397ac, '# checks EventMgr_isNtPopup');
  assert.equal(branchTarget(0x3d388), 0x3d470, 'a live popup branches to closeEvtPopup');
  assert.equal(u32(0x39794), 0xe1c211b8, 'closeEvtPopup: strh -1 to [popup,#0x18] immediately');
  assert.equal(u32(0x3979c), 0xe5c21017, 'closeEvtPopup: strb -1 to [popup,#0x17] immediately');
  assert.equal(u32(0x3d398), 0x05c63017, 'the next # stores skip=1 at [ev+0x17]');
  assert.equal(u32(0x2e66c), 0xe1a00001, 'onHandleEvent event 2: mov r0,r1 (the supplied key)');
  assert.equal(branchTarget(0x2e670), 0x5b834, 'and branches straight to MainFrame_KeyPressed');
});

test('S11-03: after the popup retires, # arms the event skip (pack 2)', async () => {
  const env = makeEnv({ packId: 2, popup: null });
  env.run();
  await Promise.resolve();
  assert.equal(env.calls.skip, 1, 'the second # reaches rop2MovieSkipArm');
  assert.equal(env.calls.acquisition, 0, 'the retired popup does not swallow it');
});

test('S11-03: a live popup still owns # (pack 2)', () => {
  const env = makeEnv({ packId: 2, popup: { type: 0, itemId: 0 } });
  env.run();
  assert.equal(env.calls.acquisition, 1, 'the live acquisition popup dismisses');
  assert.equal(env.calls.skip, 0, 'and no skip is armed');
});

test('S11-03: pack 1 keeps its acknowledgement timing', () => {
  const env = makeEnv({ packId: 1, popup: null });
  env.run();
  assert.equal(env.calls.acquisition, 1, 'pack 1 still routes wait=popup to its adapter');
  assert.equal(env.calls.skip, 0, 'pack 1 never arms the pack-2 skip here');
});

test('guest words: EventMgr_movieSkip cases 0x1f/0x44/0x48/0x4a clear skip via EventMgr_stopSkip and return 0', () => {
  assert.equal(branchTarget(0x3ded8), 0x3b46c, 'EventMgr_tickMovie calls EventMgr_movieSkip while ev[0x17] != 0');
  assert.equal(branchTarget(0x3dee0), 0x3dd18, 'movieSkip returning 0 falls into the normal tickMovie switch');
  assert.equal(u32(0x3b488), 0x908ff103, 'EventMgr_movieSkip dispatches via jump table at 0x3b490');
  for (const op of [0x1f, 0x44, 0x48, 0x4a]) {
    assert.equal(branchTarget(0x3b490 + op * 4), 0x3b5d4, `movieSkip case 0x${op.toString(16)} branches to stopSkip arm`);
  }
  assert.equal(branchTarget(0x3b5d4), 0x3960c, 'stopSkip arm calls EventMgr_stopSkip');
  assert.equal(u32(0x3b5d8), 0xe3a00000, 'and returns 0 so tickMovie services the popup wait normally');
  // EventMgr_stopSkip @0x3960c only clears [ev+0x17] (never pauses GameFrame timer):
  assert.equal(u32(0x3961c), 0xe3a03000, 'EventMgr_stopSkip: mov r3, #0 @0x3961c');
  assert.equal(u32(0x39620), 0xe5c23017, 'EventMgr_stopSkip: strb r3, [r2, #0x17] @0x39620');
  assert.equal(u32(0x39624), 0xe12fff1e, 'EventMgr_stopSkip: bx lr @0x39624');
  // GameFrame_getCurRemainTime @0x43058 checks only [gf+0x28] (paused) and samples MC_knlCurrentTime @0x79b6c:
  assert.equal(u32(0x43060), 0xe5d03028, 'GameFrame_getCurRemainTime: ldrb r3, [r0, #0x28] @0x43060');
  assert.equal(u32(0x43068), 0xe3530000, 'GameFrame_getCurRemainTime: cmp r3, #0 @0x43068');
  assert.equal(branchTarget(0x4306c), 0x4308c, 'GameFrame_getCurRemainTime: beq unpaused arm @0x4308c');
  assert.equal(branchTarget(0x43094), 0x79b6c, 'GameFrame_getCurRemainTime: bl MC_knlCurrentTime @0x79b6c');
});

function setupShippedPopupHost({ target = 'coin' } = {}) {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(0);
  if (target === 'adjacent') {
    // Advance scene 0 opening honestly to its second popup (fn 25 op74 profileId=10 -> op72 keywordId=7)
    let seenPopups = 0;
    for (let guard = 0; guard < 2000; guard += 1) {
      if (session.wait === 'popup') {
        seenPopups += 1;
        if (seenPopups === 2) break;
        session.dismissPopup();
      } else if (session.wait === 'dialogue') {
        session.advanceDialogue();
      } else if (session.wait === 'select') {
        session.respondSelect(0);
      } else {
        session.tick(50);
      }
    }
  } else {
    // Drain scene 0 opening honestly to idle, then inspect hotspot 1 (fn 2 coin pickup op31 -> op69 -> op74)
    for (let guard = 0; guard < 2000 && !(session.wait === null && session.funcQueue.length === 0); guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
    assert.equal(session.inspect(1), true, 'hotspot 1 dispatches scene-0 coin event');
    for (let guard = 0; guard < 2000 && session.wait !== 'popup'; guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'select') session.respondSelect(0);
      else session.tick(50);
    }
  }

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    advanceRoomTick: () => false,
  };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
    acquisition: null,
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const factory = buildHostHarness(SOURCE);
  const host = factory(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );
  rop2Host.acquisition = createRoP2AcquisitionAdapter({
    session: host.rop2Session,
    content: () => ({}),
  });
  rop2Host.acquisition.mount();

  const pressKey = (key) => host.onKeydown({
    key, target: null, preventDefault() {}, stopPropagation() {},
  });
  return { session, host, canvas, pressKey };
}

test('S11-03: real RoP2GameSession + production host on scene-0 coin popup: two # with zero ticks between clear skip on tick 1 and reach profile popup without wedging', async () => {
  // Control: single '#' dismisses coin popup (op31), tick 1 consumes ack and yields on op69, tick 2 opens profile popup (op74)
  const control = setupShippedPopupHost({ target: 'coin' });
  assert.equal(control.session.wait, 'popup');
  assert.equal(control.session.popup?.type, 0, 'scene 0 hotspot 1 opens item-0 coin popup');
  control.pressKey('#');
  control.host.rop2GameSlice();
  assert.equal(control.session.wait, 'yield', 'control tick 1 runs op69 and parks on yield');
  control.host.rop2GameSlice();
  assert.equal(control.session.wait, 'popup', 'control tick 2 reaches op74 profile popup');
  assert.equal(control.session.popup?.type, 3);

  // Double '#' (and 'Enter' + '#') with zero ticks between: second '#' arms skip,
  // tick 1 mirrors EventMgr_movieSkip @0x3b50c -> stopSkip + normal ack
  for (const firstKey of ['#', 'Enter']) {
    const run = setupShippedPopupHost({ target: 'coin' });
    run.pressKey(firstKey);
    assert.equal(run.session.popup, null, `${firstKey}: popup presentation cleared immediately`);
    assert.equal(run.session.hasPendingNativeWaitAck(), true, `${firstKey}: native wait ack pending`);
    assert.equal(run.session.skipping, false);

    run.pressKey('#');
    await Promise.resolve();
    assert.equal(run.session.skipping, true, `${firstKey}+#: second # arms skip before the next frame`);
    assert.equal(run.canvas.dataset.rop2DialogueState, 'skipping');

    run.host.rop2GameSlice();
    assert.equal(run.session.skipping, false, `${firstKey}+#: tick 1 clears skip via movieSkip case 0x1f`);
    assert.equal(run.session.hasPendingNativeWaitAck(), false, `${firstKey}+#: tick 1 consumes popup ack instead of wedging`);
    assert.equal(run.session.wait, 'yield', `${firstKey}+#: tick 1 advances through op69 without skip`);

    run.host.rop2GameSlice();
    assert.equal(run.session.wait, 'popup', `${firstKey}+#: tick 2 reaches the same op74 profile popup as control`);
    assert.deepEqual(run.session.popup, control.session.popup);
  }
});

test('S11-03: all four popup opcodes (op31/68/72/74) and adjacent popups clear skip without softlocking or stalling transition repaints', async () => {
  const popupCases = [
    { opcode: 31, operands: [0], expectedType: 0 },
    { opcode: 68, operands: [1, 1], expectedType: 1 },
    { opcode: 72, operands: [5, 2], expectedType: 2 },
    { opcode: 74, operands: [10], expectedType: 3 },
  ];
  for (const c of popupCases) {
    const fnHex = Buffer.from([c.opcode, ...c.operands, 69, 2, 1]).toString('hex');
    // Condition chunk 1: unconditional call to function chunk 0 ('00'); count=3 satisfies id < count-1 (@0x3f7a8)
    const session = new RoP2GameSession({
      maps: [{
        id: 0, imageId: 0,
        functions: { count: 1, chunks: [{ id: 0, hex: fnHex }] },
        conditions: { count: 3, chunks: [{ id: 0, hex: '' }, { id: 1, hex: '00' }, { id: 2, hex: '' }] },
        sprites: [],
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK,
      clearCount: 0,
    });
    session.loadMap(0);
    assert.equal(session.dispatchEvent(2, 1), true);
    assert.equal(session.popup?.type, c.expectedType, `op${c.opcode} opens popup`);
    session.requestPopupDismiss(() => true);
    session.setSkipEvent(true);
    session.tick(50);
    assert.equal(session.skipping, false, `op${c.opcode}: tickSkipping clears skip`);
    assert.equal(session.hasPendingNativeWaitAck(), false, `op${c.opcode}: ack consumed`);
    assert.equal(session.wait, 'yield', `op${c.opcode}: advanced to following op69`);
  }

  // Adjacent popups in shipped scene 0 opening (fn 25 op74 profileId=10 -> op72 keywordId=7):
  // rop2PrevWait is 'popup' before and after the slice, so syncRoP2SurfaceTransitions
  // must clear 'skipping' and repaint the newly opened op72 popup.
  const adj = setupShippedPopupHost({ target: 'adjacent' });
  assert.equal(adj.session.popup?.type, 3, 'scene 0 opening reaches op74 profile popup');
  let repaints = 0;
  const transScope = {
    rop2GameStarted: true,
    rop2PrevWait: 'popup',
    rop2RenderOwnedEventPending: false,
    rop2Mini: null,
    rop2: { session: adj.session },
    canvas: adj.canvas,
    rop2PublishWaitState() {},
    rop2RepaintAfterTap() { repaints += 1; return Promise.resolve(); },
  };
  const syncTransitions = new Function('scope', `with (scope) {
    ${extractFunction(SOURCE, 'syncRoP2SurfaceTransitions')}
    return syncRoP2SurfaceTransitions;
  }`)(transScope);

  adj.pressKey('#');
  adj.pressKey('#');
  await Promise.resolve();
  assert.equal(adj.session.skipping, true);
  assert.equal(adj.canvas.dataset.rop2DialogueState, 'skipping');

  adj.host.rop2GameSlice();
  syncTransitions();
  assert.equal(adj.session.skipping, false);
  assert.equal(adj.session.wait, 'popup', 'adjacent op72 keyword popup opened on tick 1');
  assert.equal(adj.session.popup?.type, 2);
  assert.equal(adj.canvas.dataset.rop2DialogueState, 'wait:popup', 'stale skipping state cleared');
  assert.equal(repaints, 1, 'transition repaint triggered for the adjacent popup');
});

function setupShippedScene31Keyword72Host() {
  const mapsPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'maps.json'))
    ? path.join(ROOT, 'public', 'assets2', 'maps.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json');
  const manifestPath = fs.existsSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'))
    ? path.join(ROOT, 'public', 'assets2', 'manifest.json')
    : path.join(ROOT, '.analysis', 'rop2', 'assets', 'manifest.json');
  const mapsJson = JSON.parse(fs.readFileSync(mapsPath, 'utf8'));
  const manifestJson = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const manifest = loadManifest(manifestJson);
  const imageDimensions = new Map();
  for (const record of manifestJson.records) {
    if (!record.name?.startsWith('mt/IMG_M_')) continue;
    const id = Number(record.name.slice('mt/IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(id, { w: first.width, h: first.height });
  }
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });

  const canvas = { dataset: {} };
  const rop2KeyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    advanceRoomTick: () => false,
  };
  const rop2Host = {
    title: { tick() {} },
    select: { tick() {} },
    gameover: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    credits: { tick() {}, stepFrame() {}, status: () => ({ mounted: false }) },
    audio: { noteGesture() {}, handle() {} },
    acquisition: null,
  };
  const rop2Hud = {
    eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 },
      right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    },
  };
  const host = buildHostHarness(SOURCE)(
    rop2, canvas, rop2KeyLatch, rop2Host, rop2Hud,
    { isOpen: () => false }, { open: false }, 0, () => false, { isCurrent: () => true }, 1,
    rop2NativeKeyForBrowserKey, rop2KeyIntent
  );
  rop2Host.acquisition = createRoP2AcquisitionAdapter({
    session: host.rop2Session,
    content: () => ({}),
  });
  rop2Host.acquisition.mount();

  const pressKey = (key) => host.onKeydown({
    key, target: null, preventDefault() {}, stopPropagation() {},
  });
  const drainToIdle = () => {
    for (let guard = 0; guard < 2000 && !(session.wait === null && session.funcQueue.length === 0); guard += 1) {
      if (session.wait === 'dialogue') session.advanceDialogue();
      else if (session.wait === 'popup') session.dismissPopup();
      else if (session.wait === 'select') session.respondSelect(0);
      host.rop2GameSlice(50);
    }
  };

  // Shipped Scene 29 -> Scene 43 -> Scene 31 entry: Scene 31 cond 0 arms an
  // unpaused 20-minute chapter timer (fn 3 op28[20] + op29[8,17]) and runs fn 0
  // to op72(72, 2) keyword popup followed by op48 title banner.
  session.loadMap(29);
  drainToIdle();
  setSwitchEvent(session.game, 116, 1);
  assert.equal(session.inspect(7), true, 'scene 29 hotspot 7 sets prerequisite switch 119');
  drainToIdle();
  assert.equal(session.inspect(2), true, 'scene 29 door dispatches fn 5 -> scene 43 -> scene 31');
  for (let guard = 0; guard < 2000; guard += 1) {
    if (session.mapId === 31 && session.wait === 'popup' && session.popup?.keywordId === 72) break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else host.rop2GameSlice(50);
  }
  assert.equal(session.mapId, 31, 'reached shipped scene 31');
  assert.equal(session.wait, 'popup');
  assert.equal(session.popup?.keywordId, 72, 'parked on scene 31 keyword 72 popup');
  assert.equal(session.game.timer2.limitMs, 1200000, '20-minute chapter timer armed');
  assert.equal(session.game.timer2.paused, false, 'chapter timer is running unpaused');
  assert.equal(session.game.timer2.elapsedMs, 12250, 'elapsed chapter time is 12250ms at keyword 72');

  return { session, host, canvas, pressKey };
}

test('S11-03: shipped Scene 29->43->31 running-timer keyword 72 popup charges the full admitted interval on double-# stopSkip frames', async () => {
  // Native: EventMgr_movieSkip @0x3b5b0 (case 0x48) -> @0x3b5d4 calls
  // EventMgr_stopSkip @0x3960c (clearing only [ev+0x17] @0x39620) and returns 0;
  // GameFrame_getCurRemainTime @0x43058 computes (start + limit) - banked - now
  // via MC_knlCurrentTime @0x79b6c regardless of skip. Both single '#' and
  // double '#' advance elapsed 12250 -> 12300 (50ms) or 12250 -> 12750 (500ms).
  for (const sliceMs of [50, 500]) {
    const expectedAfterSlice = 12250 + sliceMs;
    const expectedAtIdle = expectedAfterSlice + 1300;

    const control = setupShippedScene31Keyword72Host();
    control.pressKey('#');
    control.host.rop2GameSlice(sliceMs);
    assert.equal(control.session.skipping, false);
    assert.equal(control.session.wait, 'title', `single # (${sliceMs}ms): advances to op48 title wait`);
    assert.equal(control.session.game.timer2.elapsedMs, expectedAfterSlice,
      `single # (${sliceMs}ms): accrues ${sliceMs}ms onto unpaused chapter timer`);
    const controlQueue = control.session.snapshot().queue;
    for (let guard = 0; guard < 100 && !(control.session.wait === null && control.session.funcQueue.length === 0); guard += 1) {
      control.host.rop2GameSlice(50);
    }
    assert.equal(control.session.game.timer2.elapsedMs, expectedAtIdle,
      `single # (${sliceMs}ms): reaches idle at ${expectedAtIdle}ms`);

    for (const firstKey of ['#', 'Enter']) {
      const run = setupShippedScene31Keyword72Host();
      run.pressKey(firstKey);
      run.pressKey('#');
      await Promise.resolve();
      assert.equal(run.session.skipping, true, `${firstKey}+# (${sliceMs}ms): skip armed before slice`);

      run.host.rop2GameSlice(sliceMs);
      assert.equal(run.session.skipping, false, `${firstKey}+# (${sliceMs}ms): stopSkip clears skip`);
      assert.equal(run.session.wait, 'title', `${firstKey}+# (${sliceMs}ms): reaches identical title wait`);
      assert.deepEqual(run.session.snapshot().queue, controlQueue, `${firstKey}+# (${sliceMs}ms): reaches identical queue`);
      assert.equal(run.session.game.timer2.elapsedMs, expectedAfterSlice,
        `${firstKey}+# (${sliceMs}ms): charges full ${sliceMs}ms chapter-timer interval`);

      for (let guard = 0; guard < 100 && !(run.session.wait === null && run.session.funcQueue.length === 0); guard += 1) {
        run.host.rop2GameSlice(50);
      }
      assert.equal(run.session.game.timer2.elapsedMs, expectedAtIdle,
        `${firstKey}+# (${sliceMs}ms): matches control ${expectedAtIdle}ms at idle`);
    }
  }
});

test('S11-03: popup and yield stopSkip arms for op31/68/72/74 charge chapter time while non-popup skip waits remain neutral', () => {
  const makeTimerSession = (fnBytes) => {
    const fnHex = Buffer.from([28, 20, ...fnBytes]).toString('hex');
    const session = new RoP2GameSession({
      maps: [{
        id: 0, imageId: 0,
        functions: { count: 1, chunks: [{ id: 0, hex: fnHex }] },
        conditions: { count: 3, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '' }, { id: 2, hex: '' }] },
        sprites: [],
      }],
      sprites: [],
      imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
      gamePack: ROP2_PACK,
      clearCount: 0,
    });
    session.loadMap(0);
    assert.equal(session.game.timer2.limitMs, 1200000);
    assert.equal(session.game.timer2.paused, false);
    return session;
  };

  // Popup stopSkip cases (op31/68/72/74) with active unpaused chapter timer:
  const popupCases = [
    { label: 'op31 popup', bytes: [31, 0, 69, 2, 1] },
    { label: 'op68 popup', bytes: [68, 1, 1, 69, 2, 1] },
    { label: 'op72 popup', bytes: [72, 5, 2, 69, 2, 1] },
    { label: 'op74 popup', bytes: [74, 10, 69, 2, 1] },
  ];
  for (const c of popupCases) {
    for (const dt of [50, 500]) {
      const s = makeTimerSession(c.bytes);
      assert.equal(s.wait, 'popup', `${c.label}: parked on popup`);
      s.requestPopupDismiss(() => true);
      s.setSkipEvent(true);
      s.tick(dt);
      assert.equal(s.skipping, false, `${c.label} (${dt}ms): clears skip`);
      assert.equal(s.wait, 'yield', `${c.label} (${dt}ms): advances to op69 yield`);
      assert.equal(s.game.timer2.elapsedMs, dt, `${c.label} (${dt}ms): charges full ${dt}ms`);
    }
  }

  // Yield stopSkip cases (op31 out-of-range item, non-popping op68/72, duplicate op74):
  const yieldCases = [
    { label: 'op31 yield (item > 199)', bytes: [31, 200, 69, 2, 1], prepPopup: false },
    { label: 'op68 yield (non-popup val)', bytes: [68, 1, 2, 69, 2, 1], prepPopup: false },
    { label: 'op72 yield (non-popup val)', bytes: [72, 5, 1, 69, 2, 1], prepPopup: false },
    { label: 'op74 yield (already acquired)', bytes: [74, 10, 74, 10, 69, 2, 1], prepPopup: true },
  ];
  for (const c of yieldCases) {
    for (const dt of [50, 500]) {
      const s = makeTimerSession(c.bytes);
      let baseElapsed = 0;
      if (c.prepPopup) {
        assert.equal(s.wait, 'popup');
        s.dismissPopup();
        s.tick(50);
        baseElapsed = 50;
      }
      assert.equal(s.wait, 'yield', `${c.label}: parked on yield`);
      s.setSkipEvent(true);
      s.tick(dt);
      assert.equal(s.skipping, false, `${c.label} (${dt}ms): clears skip via movieSkip stopSkip`);
      assert.equal(s.wait, 'yield', `${c.label} (${dt}ms): advances to following op69 yield`);
      assert.equal(s.game.timer2.elapsedMs, baseElapsed + dt, `${c.label} (${dt}ms): charges full ${dt}ms`);
    }
  }

  // Non-stopSkip waits (e.g. op69 yield) keep skip armed while real frame intervals still accrue (S02-V02 @0x43058; synthetic 0ms skip-drive ticks charge 0):
  const neutral = makeTimerSession([69, 1, 1, 69, 2, 1]);
  assert.equal(neutral.wait, 'yield');
  neutral.setSkipEvent(true);
  neutral.tick(0);
  assert.equal(neutral.skipping, true, 'op69 yield keeps skip armed across synthetic 0ms tick');
  assert.equal(neutral.game.timer2.elapsedMs, 0, 'synthetic 0ms skip tick charges 0ms');
  const realSkip = makeTimerSession([69, 1, 1, 69, 2, 1]);
  assert.equal(realSkip.wait, 'yield');
  realSkip.setSkipEvent(true);
  realSkip.tick(50);
  assert.equal(realSkip.skipping, true, 'op69 yield keeps skip armed');
  assert.equal(realSkip.game.timer2.elapsedMs, 50, 'real 50ms skip frame charges wall time (@0x43058, S02-V02)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
