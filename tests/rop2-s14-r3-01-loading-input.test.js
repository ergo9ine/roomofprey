/** S14-01 (round 3): inputs arriving while minigame resources load wait in the
 *  GL-thread event queue and reach the newly installed minigame callbacks after
 *  the synchronous loading frame completes.
 *
 *  Native classes.dex & libroomofprey2.arm32:
 *   - GameSurface.queueKey (DEX @0x3d1d4 -> queueEvent @0x3d1ee ->
 *     lambda$queueKey$2 @0x3cea8 -> NativeBridge.key @0x3ceda) and
 *     GameSurface.queueTouch (DEX @0x3d1f8 -> queueEvent @0x3d21c ->
 *     lambda$queueTouch$3 @0x3cef8 -> NativeBridge.touch @0x3cf22) wait behind
 *     synchronous GameSurface.onDrawFrame -> NativeBridge.frame (DEX @0x3cfb2).
 *   - timerCB @0x68c60 runs MainFrame_Process @0x68c80 (-> LoadFrame_Process
 *     @0x5b760 -> MiniGame_LoadRes @0x68810 -> LoadFrame_Finalize @0x5b6b8 ->
 *     MiniGame_SetElementFunc @0x67d40) and MainFrame_Render @0x68c84 (first
 *     MiniGame_Render @0x68620, seeing NOKEY) in one callback before returning.
 *   - MiniGame_SetElementFunc @0x67d40 installs MiniGame_KeyPressed @0x640d4,
 *     MiniGame_KeyReleased @0x64104, and MainFrame_ElementPointXY @0x5bec8
 *     (@0x67d94); on the next minigame frame MiniGame_KeyProc @0x67f98 accepts
 *     -5 on INTRO (@0x68098..0x680a0) and calls MiniGame_SetPop(-1) (@0x680d0).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2DialoguePageView } from '../src/game/rop2/boot.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { rop2TextBoxWrapWidth } from '../src/render/rop2/text.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { setSwitchEvent, getSwitchEvent } from '../src/game/state.js';
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';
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
import {
  ROP2_KEY,
  ROP2_NOKEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
import {
  createRoP2KeyLatch,
  rop2MiniGameKeyPressed,
  rop2MiniGameKeyReleased,
  rop2GameFrameKeyReleased,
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

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = path.join(ROOT, 'public', 'assets2');
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const mapsJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'maps.json'), 'utf8'));
const scenario = loadRoP2Scenario(mapsJson);

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return null;
}

const elfPath = locatePack2Elf(ROOT);
const BIN = elfPath && fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;

function extractFunctionsAndListeners(src, fnNames) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const wanted = new Set(fnNames);
  const found = new Map();
  let keydownSrc = null;
  let keyupSrc = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      found.set(node.id.name, src.slice(node.start, node.end));
    }
    if (node.type === 'CallExpression' && node.callee?.property?.name === 'addEventListener') {
      const evt = node.arguments?.[0]?.value;
      const handler = node.arguments?.[1];
      if (evt === 'keydown' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('minigame-load:null-key')) keydownSrc = text;
      } else if (evt === 'keyup' && handler) {
        const text = src.slice(handler.start, handler.end);
        if (text.includes('rop2KeyReleaseRoute')) keyupSrc = text;
      }
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  ast.body.forEach(walk);
  for (const name of fnNames) {
    assert.ok(found.has(name), `expected ${name} in src/app.js`);
  }
  assert.ok(keydownSrc, 'expected pack-2 keydown listener in src/app.js');
  assert.ok(keyupSrc, 'expected pack-2 keyup listener in src/app.js');
  return { found, keydownSrc, keyupSrc };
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
    closePath() {},
    moveTo() {},
    lineTo() {},
    rect() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    arc() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    setTransform() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 10 }; },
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
  for (let i = 0; i < 24; i += 1) await new Promise((resolve) => setImmediate(resolve));
};

async function createLoadingInputHarness({ startClock = 50000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const loadedPngPaths = [];
  let artGate = null;

  const renderer = {
    ctx,
    loadImage: async (src) => {
      const s = String(src);
      const idx = s.indexOf('assets2/');
      const rel = idx >= 0 ? s.slice(idx + 'assets2/'.length) : s;
      const diskPath = path.join(assetsDir, rel);
      const bytes = await fsp.readFile(diskPath);
      loadedPngPaths.push(rel);
      assert.equal(bytes.readUInt32BE(0), 0x89504e47, `shipped PNG signature for ${rel}`);
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      if (artGate) await artGate;
      return { width, height, px: new Uint8ClampedArray(width * height * 4) };
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();
  const miniPaints = [];

  const fnNames = [
    'ensureRoP2MiniArt',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'rop2MiniKeyForEvent',
    'rop2KeyReleaseRoute',
    'routeRoP2LogicalTap',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'rop2GameSlice',
    'rop2PaintFrame',
    'rop2FrameOwnerOnce',
    'rop2Pump',
  ];
  const { found, keydownSrc, keyupSrc } = extractFunctionsAndListeners(appSrc, fnNames);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Set,
    Uint8Array,
    JSON,
    Promise,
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
    ROP2_KEY,
    ROP2_NOKEY,
    parseSpriteRecord,
    getSwitchEvent,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2MiniGameKeyPressed,
    rop2MiniGameKeyReleased,
    rop2GameFrameKeyReleased,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2MiniGameProcessFrame,
    createMiniGame,
    stepMiniGame,
    disposeMiniGame,
    applyPointer,
    miniKeyProcClearsLatch,
    describeRoP2MinigameDraw,
    validateRoP2MinigameArt,
    paintRoP2Minigame: (paintCtx, plan, art) => {
      miniPaints.push({ popup: plan.popup, gameFrameCount: rop2.session.gameFrameCount });
      return realPaintRoP2Minigame(paintCtx, plan, art);
    },
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2KeyLatch: keyLatch,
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
    rop2InputLive: () => !sandbox.rop2AppHidden,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2GameFrameOwnsKeys: (snap) => Boolean(snap && !snap.error && snap.wait === null),
    rop2Mini: null,
    rop2MiniMounting: false,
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
    rop2WorldNav: { mapId: 50, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '50:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, noteGesture: () => {} },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      acquisition: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2DeferInput: () => {},
    rop2EventOwnsTouch: () => false,
    rop2QmClosedTapFrameHead: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2RepaintScheduled: async () => {},
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2PollRoomTimerAfterInput: () => false,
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
    syncRoP2SurfaceTransitions: () => {},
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
    document: { getElementById: () => null },
  };

  const context = vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => found.get(n)).join('\n\n'), context);
  const keydown = vm.runInContext(`(${keydownSrc})`, context);
  const keyup = vm.runInContext(`(${keyupSrc})`, context);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    loadedPngPaths,
    miniPaints,
    setClock: (ms) => { clock = ms; },
    setArtGate: (p) => { artGate = p; },
    keydown: (key) => keydown({ key, target: null, preventDefault() {}, stopPropagation() {} }),
    keyup: (key) => keyup({ key, target: null, preventDefault() {}, stopPropagation() {} }),
    tap: (x, y) => sandbox.routeRoP2LogicalTap(x, y),
    waitMountSettled: async () => {
      for (let i = 0; i < 200 && (sandbox.rop2MiniMounting || sandbox.rop2FrameBusy); i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2));
      }
      await flushAsync();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
    },
  };
}

async function driveScene50ToClockOp20(rop2) {
  const chunk10 = scenario.byScene.get(50).functions.chunks.find((c) => c.id === 10);
  const ins = decodeRoP2Function(chunk10.hex, { mapId: 50, chunkId: 10 });
  const op20 = ins.find((i) => i.offset === 23);
  assert.equal(op20?.opcode, 20);
  assert.deepEqual(Array.from(op20?.operands ?? []), [5, 3]);

  rop2.enterScene(50);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  while (rop2.session.busy) {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else rop2.session.tick();
  }
  setSwitchEvent(rop2.session.game, 0xec, 1);
  setSwitchEvent(rop2.session.game, 0xed, 1);
  assert.equal(rop2.session.inspect(3), true, 'scene 50 zone 3 dispatches function 10');
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 5);
  assert.equal(rop2.session.pendingRequest?.backImgIdx, 3);
}

async function driveScene27ToBalanceOp20(rop2) {
  rop2.enterScene(27);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  while (rop2.session.busy) {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.inspect(2), true, 'scene 27 zone 2 dispatches function 12');
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 6);
}

test('S14-01 ELF words: LoadFrame_Process @0x5b760 -> LoadFrame_Finalize @0x5b6b8 -> MiniGame_SetElementFunc @0x67d40; KeyProc @0x68098..-5 -> SetPop(-1)', (t) => {
  if (!BIN) {
    t.diagnostic('pack-2 ELF not present; word pins skipped');
    return;
  }
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x5b760), 0xeb00342a, 'LoadFrame_Process: bl MiniGame_LoadRes (@0x68810)');
  assert.equal(u32(0x5b6b8), 0xeb0031a0, 'LoadFrame_Finalize: bl MiniGame_SetElementFunc (@0x67d40)');
  assert.equal(u32(0x67d88), 0xebffcefc, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt (@0x5b980)');
  assert.equal(u32(0x67d94), 0xeaffd04b, 'MiniGame_SetElementFunc: b MainFrame_ElementPointXY (@0x5bec8)');
  assert.equal(u32(0x68098), 0xe3700005, 'MiniGame_KeyProc: cmn r0, #5 (-5 OK)');
  assert.equal(u32(0x6809c), 0x13500035, 'MiniGame_KeyProc: cmpne r0, #0x35');
  assert.equal(u32(0x680cc), 0xe3e00000, 'MiniGame_KeyProc: mvn r0, #0 (-1 PLAY)');
  assert.equal(u32(0x680d0), 0xebfff6b9, 'MiniGame_KeyProc: bl MiniGame_SetPop (@0x65bbc)');
});

test('S14-01 keyboard: Enter pressed and held during cold shipped ID5 resource load is delivered after loading and dismisses INTRO on the next frame', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 50000 });
  await driveScene50ToClockOp20(h.rop2);

  await h.pumpAt(50000); // arms timer deadline at 50050; pre-loading LoadFrame interval

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  // Start the loadWhat-6 callback at 50050: ensureRoP2MiniArt reads real shipped PNGs and awaits artGate.
  await h.pumpAt(50050);
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null, 'rop2Mini is not published while resource load is pending');
  assert.equal(h.sandbox.rop2MiniMounting, true, 'loadWhat-6 resource load is in flight');
  assert.ok(h.loadedPngPaths.length >= 1, 'real shipped PNG read began through ensureRoP2MiniArt');

  // Press and hold Enter while resource loading is in flight (GameSurface.queueKey @0x3d1d4).
  h.keydown('Enter');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:defer-minigame-loading');
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued key waits until MiniGame_SetElementFunc');

  // Finish loading: Frame 1 paints INTRO (saw NOKEY), then queued Enter latches on MiniGame_KeyPressed.
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.equal(h.canvas.dataset.rop2MiniError, undefined);
  assert.ok(h.sandbox.rop2Mini, 'Clock ID5 mounted from shipped assets');
  assert.equal(h.miniPaints.length, 1, 'loading frame painted the initial minigame frame');
  assert.equal(h.miniPaints[0].popup, ROP2_MG_POPUP.INTRO, 'loading frame painted INTRO');
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
  assert.equal(h.keyLatch.code, ROP2_KEY.OK, 'queued Enter latched after loading frame completed');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');

  // Next scheduled minigame frame consumes the latched -5 and transitions INTRO -> PLAY.
  await h.pumpAt(50100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY, 'next minigame frame dismissed INTRO to PLAY');
  assert.equal(h.keyLatch.code, ROP2_NOKEY);
});

test('S14-01 keyup & pre-loader distinction: Enter released during resource load clears latch; inputs before the loading callback stay dropped', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 60000 });
  await driveScene50ToClockOp20(h.rop2);

  await h.pumpAt(60000); // pre-loading LoadFrame interval [60000, 60050)
  assert.equal(h.sandbox.rop2MiniMounting, false);

  // Genuine pre-loading LoadFrame interval: MainFrame_NullKey / MainFrame_NullPoint drop inputs.
  h.keydown('Enter');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame-load:null-key');
  await h.tap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame-load:null-touch');

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  // Start the loadWhat-6 callback at 60050: press AND release Enter before art finishes.
  await h.pumpAt(60050);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  h.keydown('Enter');
  h.keyup('Enter');
  assert.equal(h.canvas.dataset.rop2KeyRelease, 'defer-minigame-loading');

  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.ok(h.sandbox.rop2Mini);
  assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued keyup cleared the queued keydown via MiniGame_KeyReleased');
  assert.equal(h.canvas.dataset.rop2KeyRelease, 'minigame');

  await h.pumpAt(60100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO, 'released Enter did not dismiss INTRO');
});

test('S14-01 touch: in-frame tap arriving during shipped ID6 resource load is stored after loading and dismisses INTRO on the next frame', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingInputHarness({ startClock: 70000 });
  await driveScene27ToBalanceOp20(h.rop2);

  await h.pumpAt(70000);

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  await h.pumpAt(70050);
  assert.equal(h.sandbox.rop2Mini, null);
  assert.equal(h.sandbox.rop2MiniMounting, true);

  // Tap (120, 200) while Balance ID6 PNGs are loading (GameSurface.queueTouch @0x3d1f8).
  await h.tap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:defer-minigame-loading');
  assert.equal(h.keyLatch.touch, null, 'queued touch is not stored before MiniGame_SetElementFunc');

  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  assert.ok(h.sandbox.rop2Mini, 'Balance ID6 mounted from shipped assets');
  assert.equal(h.miniPaints.length, 1);
  assert.equal(h.miniPaints[0].popup, ROP2_MG_POPUP.INTRO, 'loading frame painted INTRO before touch');
  assert.deepEqual(h.keyLatch.touch, { x: 120, y: 200 }, 'queued tap stored via MainFrame_setTouchPoint');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending');

  await h.pumpAt(70100);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY, 'next minigame frame walked tap and dismissed INTRO');
  assert.equal(h.keyLatch.touch, null);
});
