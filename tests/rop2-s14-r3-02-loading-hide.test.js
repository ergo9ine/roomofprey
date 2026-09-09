/** S14-02 (round 3): hiding during minigame resource loading executes after the
 *  synchronous loading frame installs MiniGame_SetElementFunc, sampling live
 *  wall time when the deferred pause callback executes (including any interval
 *  swallowed by that frame) and preserving GL-thread queue order with queued
 *  inputs; the resume runs on the next draw, after the queue is drained.
 *
 *  Native classes.dex & libroomofprey2.arm32:
 *   - GameSurface.pauseGuestForActivity (DEX @0x3d1a4 -> queueEvent @0x3d1ca ->
 *     lambda$pauseGuestForActivity$0 @0x3ce54 -> NativeBridge.pause @0x3ce7e)
 *     cannot interleave synchronous GameSurface.onDrawFrame -> NativeBridge.frame
 *     (DEX @0x3cfb2); a pause arriving during resource loading runs after the
 *     loading frame completes.
 *   - GameSurface.queueKey (DEX @0x3d1d4 -> @0x3d1ee -> lambda$queueKey$2
 *     @0x3cea8) checks !guestPaused && !activityPauseRequested (@0x3cec8..0x3ced4)
 *     at callback execution time; GameSurface.queueTouch (DEX @0x3d1f8 ->
 *     @0x3d21c -> lambda$queueTouch$3 @0x3cef8) checks !guestPaused (@0x3cf18).
 *   - LoadFrame_Process @0x5b760 -> LoadFrame_Finalize @0x5b6b8 ->
 *     MiniGame_SetElementFunc @0x67d40 (@0x67d58..0x67d88) installs
 *     GameFrame_ShowNotify @0x43138 and GameFrame_HideNotify @0x43158.
 *   - GameFrame_HideNotify @0x43158 calls GameFrame_PlaytimePause(1) @0x42f98
 *     (@0x43164), sampling MC_knlCurrentTime (@0x42fd4 -> @0x79b6c) when the
 *     callback executes, banking now - start (@0x42fd4..0x42ff8), and setting
 *     _bPlaytimePause (+0x38) to 1; GameFrame_ShowNotify @0x43138 calls
 *     GameFrame_PlaytimePause(0) (@0x43148), stamping a new start (@0x42fc8..
 *     0x42fcc) without adding the hidden gap.
 *   - The deferred resume is a GL-thread draw, gated by the LIVE
 *     activityPauseRequested: resumeGuestOnGlThreadIfNeeded (classes.dex
 *     @0x3d274..0x3d278) returns while it is set and onDrawFrame
 *     (@0x3cfa2..0x3cfaa) skips the helper on the same flag. A hide after a
 *     queued show therefore keeps guestResumeRequested pending/guestPaused
 *     true: no ShowNotify, so playtime, chapter time and BGM stay stopped.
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
import { encodeRunSave, decodeRunSave } from '../src/game/rop2/saves.js';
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
  paintRoP2Minigame,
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
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';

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

async function createLoadingLifecycleHarness({ startClock = 100000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = makeFakeContext(canvas);
  const loadedPngPaths = [];
  const audioLog = [];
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
    'rop2ResumeInputFrameDone',
    'rop2Pump',
    'rop2OnAppHide',
    'rop2OnAppShow',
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
    hostCtx: { gameTickMs: 50 },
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
    paintRoP2Minigame,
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
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2ResumeInputFrameDone: () => {},
    rop2InputLive: () => !sandbox.rop2AppHidden,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2GameFrameOwnsKeys: (snap) => Boolean(snap && !snap.error && snap.wait === null),
    rop2Mini: null,
    rop2MiniMounting: false,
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
    rop2WorldNav: { mapId: 50, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '50:120:120:0:0',
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2OptOverlay: null,
    rop2RepaintChain: Promise.resolve(),
    rop2HostBoundary: { flush: () => {} },
    rop2Menu: { isOpen: () => false, networkHide: () => {} },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: {
        handle: (ev) => { audioLog.push(`handle:${ev?.type}:${ev?.phase ?? ''}`); },
        suspend: () => { audioLog.push('suspend'); },
        resume: () => { audioLog.push('resume'); },
        noteGesture: () => {},
      },
      title: { tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false, hideNotify: () => {}, showNotify: () => {}, networkHide: () => {} },
      select: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      acquisition: { tick: () => {}, paint: () => {}, handlePointer: () => 'none' },
      gameover: { status: () => ({ mounted: false, running: false, playtimePaused: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2DeferInput: () => {},
    rop2EventOwnsTouch: () => false,
    rop2AccrueInheritedMenuPlaytime: () => {},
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
    audioLog,
    setClock: (ms) => { clock = ms; },
    setArtGate: (p) => { artGate = p; },
    mount: () => sandbox.mountRoP2Minigame(),
    hideAt: (ms) => { clock = ms; sandbox.rop2OnAppHide(); },
    showAt: (ms) => { clock = ms; sandbox.rop2OnAppShow(); },
    keydownAt: (ms, key) => {
      clock = ms;
      keydown({ key, target: null, preventDefault() {}, stopPropagation() {} });
    },
    keyupAt: (ms, key) => {
      clock = ms;
      keyup({ key, target: null, preventDefault() {}, stopPropagation() {} });
    },
    tapAt: async (ms, x, y) => {
      clock = ms;
      await sandbox.routeRoP2LogicalTap(x, y);
    },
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
  assert.equal(rop2.session.inspect(3), true);
  while (rop2.session.busy && rop2.session.wait !== 'minigame') {
    if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
    else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
    else rop2.session.tick();
  }
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 5);
}

/** Scene 109's central door (eventId 3, progress bit 0x170) runs the shipped
 *  op20 operands [7,5] and launches minigame slot 7 with the scene BGM 8. */
async function driveScene109ToCentralDoor(rop2) {
  assert.equal(scenario.byScene.get(109).header.music, 8, 'shipped scene-109 music is BGM 8');
  setSwitchEvent(rop2.session.game, 0x170, 1);
  rop2.enterScene(109);
  await rop2.renderRoom({ gameFrame: true, ptone: false });
  const drain = () => {
    for (let n = 0; n < 1000 && rop2.session.busy && rop2.session.wait !== 'minigame'; n += 1) {
      if (rop2.session.wait === 'dialogue') rop2.session.advanceDialogue();
      else if (rop2.session.wait === 'popup') rop2.session.dismissPopup();
      else rop2.session.tick();
    }
  };
  drain();
  assert.equal(rop2.session.inspect(3), true);
  drain();
  assert.equal(rop2.session.wait, 'minigame');
  assert.equal(rop2.session.pendingRequest?.slot, 7);
}

/** Wrap the harness's reducer log with the REAL RoP2 audio adapter so
 *  GameFrame_HideNotify's SM_StopSound leg and ShowNotify's SM_PlayBg(1) leg
 *  are observed on the production executor, including the retained looping
 *  BGM restart from offset 0. */
function attachRealAudio(h, music) {
  const media = [];
  const audio = createRoP2AudioAdapter({
    canvas: h.canvas,
    elementOwner: () => 'MiniGame',
    inGame: () => true,
    createPlayer: (src) => ({
      src,
      loop: false,
      play() {
        media.push({ action: 'play', hidden: h.sandbox.rop2AppHidden, src: this.src });
        return Promise.resolve();
      },
      pause() {
        media.push({ action: 'pause', hidden: h.sandbox.rop2AppHidden, src: this.src });
      },
    }),
  });
  audio.mount();
  audio.handle({ type: 'map', music });
  audio.handle({ type: 'bgmCheck' });
  const previous = h.sandbox.rop2Host.audio;
  h.sandbox.rop2Host.audio = {
    handle: (ev) => { previous.handle(ev); return audio.handle(ev); },
    suspend: () => { previous.suspend(); return audio.suspend(); },
    resume: () => { previous.resume(); return audio.resume(); },
    noteGesture: () => {},
  };
  return { audio, media };
}

async function waitForFirstPng(h) {
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped PNG read started');
}

test('S14-02 ELF words: MiniGame_SetElementFunc @0x67d40 installs GameFrame_HideNotify @0x43158 / ShowNotify @0x43138 -> PlaytimePause @0x42f98', (t) => {
  if (!BIN) {
    t.diagnostic('pack-2 ELF not present; word pins skipped');
    return;
  }
  const u32 = (va) => BIN.readUInt32LE(va);
  assert.equal(u32(0x67d88), 0xebffcefc, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt (@0x5b980)');
  assert.equal(u32(0x43164), 0xebffff8b, 'GameFrame_HideNotify: bl GameFrame_PlaytimePause (@0x42f98)');
  assert.equal(u32(0x43148), 0xebffff92, 'GameFrame_ShowNotify: bl GameFrame_PlaytimePause (@0x42f98)');
  assert.equal(u32(0x42fa4), 0xe5d03038, 'GameFrame_PlaytimePause: ldrb r3, [r0, #0x38] (_bPlaytimePause)');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'GameFrame_PlaytimePause: bl MC_knlCurrentTime (@0x79b6c)');
});

test('S14-02 production pump replay: start 100000, enter loading 100050, request hide 100075, complete art 100550, show 102075 saves 550 ms', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  // Start at 100000: arm the first 50 ms frame deadline at 100050.
  await h.pumpAt(100000);
  assert.equal(h.sandbox.rop2MiniMounting, false);
  assert.equal(h.session.game.playTimeMs, 0);

  // Enter loading at 100050 with shipped ID5 PNGs gated behind artGate.
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped ID5 PNG read started');
  assert.equal(h.session.game.playTimeMs, 50, 'loadWhat-6 handoff slice banked 50 ms at 100050');

  // Request hide at 100075: GameSurface.pauseGuestForActivity (DEX @0x3d1a4 ->
  // queueEvent @0x3d1ca) queues NativeBridge.pause behind synchronous frame (@0x3cfb2).
  h.hideAt(100075);
  assert.equal(h.rop2.playtimePaused, false, 'playtime is NOT paused until the loading frame finishes');
  assert.equal(h.session.game.playTimeMs, 50, 'DOM hide request does not sample playtime early at 100075');

  // Complete successful art at 100550: deferred GameFrame_HideNotify @0x43158 ->
  // PlaytimePause(1) @0x42fd4 executes and samples live clock 100550.
  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 mounted at 100550');
  assert.equal(h.rop2.playtimePaused, true, 'deferred GameFrame_HideNotify paused playtime after load');
  assert.equal(h.session.game.playTimeMs, 550, '50 ms + (100550 - 100050) = 550 ms banked at callback execution');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'MainFrame_HideNotify @0x5c0d8 leaves frame timer disarmed while hidden');

  // Show at 102075: hidden 1525 ms interval [100550, 102075] is excluded; saved playtime is 550 ms.
  h.showAt(102075);
  // P2L9-NAT-01 (classes.dex @0x3cfac -> GameFrame_ShowNotify @0x43138): ShowNotify runs in first resumed host frame:
  await h.pumpAt(102075);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 102075);
  assert.equal(h.session.game.playTimeMs, 550);
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 pending across return with nonzero post-hide load: hide 100025, show 102025, complete art 102300 banks the full 2300 ms at callback execution', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  for (let i = 0; i < 50 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2Mini, null, 'resource load still pending');
  assert.equal(h.sandbox.rop2MiniMounting, true);
  assert.ok(h.loadedPngPaths.length >= 1, 'shipped PNG read started');

  // Hide 25 ms after loading started: deferred behind ensureRoP2MiniArt.
  h.hideAt(100025);
  assert.equal(h.rop2.playtimePaused, false, 'lifecycle delivery deferred until resource load completes');
  assert.equal(h.session.game.playTimeMs, 0);

  // Return 2000 ms later while PNGs are still loading. resumeGuestForActivity
  // (classes.dex @0x3d224) only sets guestResumeRequested/activityPauseRequested
  // and requests a render; nothing re-anchors the playtime start yet.
  h.showAt(102025);
  assert.equal(h.session.game.playTimeMs, 0, 'no playtime sampled while the loading frame is still running');

  // Complete loading at 102300. The queued pause runnable now runs
  // GameFrame_HideNotify -> PlaytimePause(1) @0x42fd4 and samples 102300:
  // now - start = 2300 ms (the hidden 2000 ms included, exactly as the APK's
  // deferred callback does). The resume runs last, on the next draw, and only
  // then stamps the new start.
  h.setClock(102300);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 mounted cleanly after return');
  // resumeGuestForActivity @0x3d224 only requestRender. The loading-frame tail
  // runs HideNotify; ShowNotify waits for the next onDrawFrame @0x3cfac.
  assert.equal(h.rop2.playtimePaused, true, 'loading-frame tail runs HideNotify only');
  assert.equal(h.session.game.playTimeMs, 2300, 'PlaytimePause(1) banks 102300 - 100000 when the queued callback executes');
  assert.equal(h.rop2.resumeShowPending, true, 'queued show is parked for the next host frame');
  await h.pumpAt(102300);
  assert.equal(h.rop2.playtimePaused, false, 'next host frame runs GameFrame_ShowNotify');
  assert.equal(h.rop2.gameplayResumeAt, 102300, 'playtime resume anchored at the resumed draw');
  assert.equal(h.session.game.playTimeMs, 2300, 'hidden gap is not charged on resume');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 2300);
});

test('S14-02 resolving while hidden & pre-loader distinction: art completing while hidden samples completion time; pre-loader interval preserves P2-S13-R2-V01', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  await h.pumpAt(100000); // pre-loading LoadFrame interval [100000, 100050)
  assert.equal(h.sandbox.rop2MiniMounting, false);

  // Genuine pre-loading LoadFrame interval before the loadWhat-6 callback:
  // MainFrame_Null lifecycle callbacks leave playtimePaused=false and charge the gap.
  h.hideAt(100010);
  assert.equal(h.rop2.playtimePaused, false);
  h.showAt(102010);
  // P2L9-NAT-01: ShowNotify executes in first resumed host frame:
  await h.pumpAt(102010);
  assert.equal(h.session.game.playTimeMs, 2000, 'pre-loading LoadFrame interval still banks hidden gap (P2-S13-R2-V01)');

  // Now start the loadWhat-6 callback (showAt re-armed due = 102020):
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(102020);
  assert.equal(h.sandbox.rop2MiniMounting, true);
  const playAfterLoadSlice = h.session.game.playTimeMs;

  // Hide 25 ms into the loading callback, let shipped PNGs resolve at 102500 (480 ms load), then return at 104045.
  h.hideAt(102045);
  assert.equal(h.rop2.playtimePaused, false, 'deferred until art resolves');
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice);

  h.setClock(102500);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'ID5 finished loading while hidden');
  assert.equal(h.rop2.playtimePaused, true);
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice + 480, '480 ms load frame banked when HideNotify executes at 102500');

  h.showAt(104045);
  // P2L9-NAT-01: ShowNotify executes in first resumed host frame:
  await h.pumpAt(104045);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 104045);
  assert.equal(h.session.game.playTimeMs, playAfterLoadSlice + 480, 'hidden 1545 ms [102500, 104045] excluded');
});

test('S14-02 FIFO ordering with queued inputs: pre-hide touch survives before pause, hidden key drops via activityPauseRequested, post-resume key latches', async () => {
  setRoP2FrameSliceMs(50);

  // (a) Input + hide while remaining hidden through load completion:
  // lambda$queueTouch$3 (@0x3cf18) checks !guestPaused so a tap before hide is stored,
  // while lambda$queueKey$2 (@0x3cec8..0x3ced4) checks !guestPaused && !activityPauseRequested
  // so a key before hide is dropped when still hidden, and inputs during hide are ignored.
  const a = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(a.rop2);
  await a.pumpAt(100000);

  let releaseArtA = null;
  a.setArtGate(new Promise((resolve) => { releaseArtA = resolve; }));
  await a.pumpAt(100050);
  for (let i = 0; i < 50 && a.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  await a.tapAt(100060, 120, 200);
  a.keydownAt(100065, 'Enter');
  a.hideAt(100075);
  await a.tapAt(100100, 30, 40); // ignored while hidden (onTouchEvent @0x3c8ae / guestPaused)
  a.keydownAt(100110, 'Enter');

  a.setClock(100550);
  a.setArtGate(null);
  releaseArtA();
  await a.waitMountSettled();

  assert.deepEqual(a.keyLatch.touch, { x: 120, y: 200 }, 'pre-hide tap ran before pause runnable and stored touch');
  assert.equal(a.keyLatch.code, ROP2_NOKEY, 'pre-hide key dropped because activityPauseRequested is true at execution');
  assert.deepEqual(a.audioLog.slice(-2), ['handle:minigame:enter', 'suspend'], 'enter audio precedes deferred pause suspend');

  // After ShowNotify, the first resumed minigame frame consumes the stored touch and dismisses INTRO.
  a.showAt(102075);
  // P2L9-NAT-01 (classes.dex @0x3cfac): first resumed host frame runs ShowNotify and clears resume input hold:
  await a.pumpAt(102075);
  await a.pumpAt(102085);
  assert.equal(a.sandbox.rop2Mini.state.popup, 'play', 'stored pre-hide tap dismissed INTRO on first resumed frame');

  // (b) Hide -> Show -> Keydown while art is still pending. The pause runnable
  // is already in the GL queue, so it executes before the key runnable and
  // guestPaused is true when the key is examined (lambda$queueKey$2 @0x3cec8);
  // ShowNotify only runs on the next draw and cannot rescue that key.
  const b = await createLoadingLifecycleHarness({ startClock: 200000 });
  await driveScene50ToClockOp20(b.rop2);
  await b.pumpAt(200000);

  let releaseArtB = null;
  b.setArtGate(new Promise((resolve) => { releaseArtB = resolve; }));
  await b.pumpAt(200050);
  for (let i = 0; i < 50 && b.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }

  b.hideAt(200075);
  b.showAt(202075);
  b.keydownAt(202100, 'Enter');

  b.setClock(202300);
  b.setArtGate(null);
  releaseArtB();
  await b.waitMountSettled();

  assert.equal(b.keyLatch.code, ROP2_NOKEY, 'key queued after show but before the pause runnable is dropped (guestPaused at execution)');
  b.keydownAt(202310, 'Enter');
  assert.equal(b.keyLatch.code, ROP2_KEY.OK, 'Enter after activityPauseRequested clears latches for the resumed draw');
  // P2L9-NAT-01: resumeGuestOnGlThreadIfNeeded @0x3cfac then NativeBridge.frame
  // @0x3cfb2. ShowNotify arms MC_knlSetTimer @0x79bb4 and timerLoop @0x80a6c
  // samples the same millisecond, so now+10 <= deadline and MiniGame_Process
  // does not run. The next host sample past that deadline consumes the latch.
  await b.pumpAt(202320);
  assert.equal(b.sandbox.rop2Mini.state.popup, 'intro', 'arm-millisecond timerLoop @0x80aa4 leaves INTRO');
  assert.equal(b.rop2.playtimePaused, false, 'ShowNotify unpaused playtime on the resumed draw');
  assert.equal(b.sandbox.rop2FrameDue, 202330, 'MC_knlSetTimer @0x79bd8 stores arm+10');
  await b.pumpAt(202331);
  assert.equal(b.sandbox.rop2Mini.state.popup, 'play', 'first admitted frame after the resume deadline consumes the latched Enter');
});

test('S14-02 R3 DEX 0x3d274/0x3cfa2: hide 100075 -> show 100175 -> hide 100275 during scene-109 slot-7 load keeps playtime, chapter time and BGM 8 paused', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene109ToCentralDoor(h.rop2);
  const { audio, media } = attachRealAudio(h, scenario.byScene.get(109).header.music);
  assert.equal(audio.status().bgmId, 8, 'shipped BGM 8 retained through the minigame entry');
  audio.handle({ type: 'minigame', phase: 'enter' });

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  await waitForFirstPng(h);
  assert.equal(h.sandbox.rop2Mini, null, 'resource load still pending');

  // hide -> show -> hide in one synchronous NativeBridge.frame window.
  h.hideAt(100075);
  h.showAt(100175);
  h.hideAt(100275);
  assert.deepEqual(Array.from(h.rop2.miniLoadInputs, (i) => i.kind), ['hide', 'show', 'hide']);

  // Complete the deferred load at 100550: the pause runnable banks 550 ms,
  // the queued show is NOT a GL-thread draw and the latest activity state is
  // hidden, so resumeGuestOnGlThreadIfNeeded @0x3d274 returns and no
  // ShowNotify (PlaytimePause(0) @0x43148, SM_PlayBg(1) @0x43140) executes.
  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'slot 7 mounted while hidden');
  assert.equal(h.sandbox.rop2AppHidden, true);
  assert.equal(h.rop2.playtimePaused, true, 'latest hide leaves _bPlaytimePause set');
  assert.equal(h.session.game.playTimeMs, 550, 'deferred HideNotify @0x43164 banks 100550 - 100000');
  assert.equal(h.rop2.gameplayResumeAt, 0, 'no PlaytimePause(0) @0x42fc8 re-anchor while hidden');
  assert.equal(h.session.game.timer2?.paused, true, 'no GameFrame_TimerPause(0) @0x43154 while hidden');
  assert.equal(h.session.game.timer2?.limitMs, 180000, 'scene-109 chapter countdown');
  assert.equal(audio.status().suspended, true, 'SM_StopSound @0x714f4 leg stays in effect');
  assert.deepEqual(media.filter((m) => m.action === 'play' && m.hidden), [], 'no BGM restart while the final hide is active');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);

  // A real later show clears activityPauseRequested and the next draw resumes:
  // P2L9-NAT-01: the whole show step (ShowNotify: PlaytimePause(0), TimerPause(0), SM_PlayBg(1))
  // runs on the first resumed host frame (pumpAt), not inside show.
  h.showAt(102075);
  assert.equal(h.rop2.playtimePaused, true, 'playtime remains paused until the resumed draw');
  assert.equal(audio.status().suspended, true, 'audio remains suspended until the resumed draw');
  await h.pumpAt(102075);
  assert.equal(h.rop2.playtimePaused, false);
  assert.equal(h.rop2.gameplayResumeAt, 102075);
  assert.equal(h.session.game.playTimeMs, 550, 'hidden 1525 ms [100550, 102075] is not charged');
  assert.equal(h.session.game.timer2?.paused, false);
  assert.equal(audio.status().suspended, false);
  const bgmPlays = media.filter((m) => m.action === 'play' && /b5d88fc6/.test(m.src));
  assert.equal(bgmPlays.length, 2, 'initial map play + ShowNotify SM_PlayBg(1) restart');
  assert.equal(bgmPlays[1].hidden, false);
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 R3 DEX 0x3d224/0x3cfac: hide->show->hide->show during the load resumes on the next host frame (100550) and starts BGM 8 once', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene109ToCentralDoor(h.rop2);
  const { audio, media } = attachRealAudio(h, scenario.byScene.get(109).header.music);
  audio.handle({ type: 'minigame', phase: 'enter' });

  h.session.game.playTimeMs = 0;
  h.rop2.playtimePaused = false;
  h.rop2.gameplayResumeAt = 0;
  h.rop2.lastClockSampleAt = 0;

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  h.setClock(100000);
  const mountP = h.mount();
  await waitForFirstPng(h);
  h.hideAt(100075);
  h.showAt(100175);
  h.hideAt(100275);
  h.showAt(100375);
  assert.deepEqual(Array.from(h.rop2.miniLoadInputs, (i) => i.kind), ['hide', 'show', 'hide', 'show']);

  h.setClock(100550);
  h.setArtGate(null);
  releaseArt();
  await mountP;
  await h.waitMountSettled();
  assert.ok(h.sandbox.rop2Mini, 'slot 7 mounted after the last show');
  assert.equal(h.sandbox.rop2AppHidden, false, 'latest activity state is visible');
  assert.equal(h.rop2.playtimePaused, true, 'loading-frame tail does not run ShowNotify');
  assert.equal(audio.status().suspended, true, 'SM_PlayBg waits for the next onDrawFrame');
  assert.equal(h.session.game.playTimeMs, 550, 'pause runnable still banks 100550 - 100000 before resume');
  // Next onDrawFrame @0x3cfac runs ShowNotify. The same-ms timerLoop gate rejects timerCB.
  await h.pumpAt(100550);
  assert.equal(h.rop2.playtimePaused, false, 'the resumed draw delivers the retained resume request');
  assert.equal(h.rop2.gameplayResumeAt, 100550, 'PlaytimePause(0) stamps the draw time, not the show request time');
  assert.equal(h.session.game.playTimeMs, 550, 'hidden interval stays out of playtime');
  assert.equal(h.session.game.timer2?.paused, false);
  assert.equal(audio.status().suspended, false);
  const bgmPlays = media.filter((m) => m.action === 'play' && /b5d88fc6/.test(m.src));
  assert.equal(bgmPlays.length, 2, 'initial map play + one ShowNotify restart');
  assert.deepEqual(media.filter((m) => m.action === 'play' && m.hidden), [], 'the resume draw runs while visible');
  assert.equal(decodeRunSave(encodeRunSave(h.session.game)).playTimeMs, 550);
});

test('S14-02 R3 / P2L6e-REV-03: queued HideNotify and ShowNotify run after loading frame flush with nonzero render cost (classes.dex @0x3d1ca / @0x3cfb2 -> timerCB @0x68cb0)', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);
  await h.pumpAt(100000);

  const trace = [];
  const audio = h.sandbox.rop2Host.audio;
  const suspend = audio.suspend;
  const resume = audio.resume;
  audio.suspend = () => {
    trace.push({ event: 'HideNotify', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
    suspend();
  };
  audio.resume = () => {
    trace.push({ event: 'ShowNotify', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
    resume();
  };
  // Nonzero render/flush cost: loading owner finishes Render & flush at 100065
  h.sandbox.renderer.present = () => {
    h.setClock(100065);
    trace.push({ event: 'flush-complete', at: h.sandbox.Date.now(), playTimeMs: h.session.game.playTimeMs });
  };

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 100 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2MiniMounting, true, 'loadWhat-6 frame in flight');

  h.hideAt(100055);
  h.showAt(100058);
  h.setClock(100060);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  // queueEvent (@0x3d1ca) runs HideNotify after the loading frame. resumeGuestForActivity
  // @0x3d224 only requestRender, so ShowNotify waits for the next onDrawFrame @0x3cfac.
  // The 5 ms of render/flush work still accrues to playtime (9465) inside HideNotify.
  assert.deepEqual(trace.map((e) => e.event), ['flush-complete', 'HideNotify'],
    'HideNotify runs after flush; ShowNotify is not part of the loading frame');
  assert.equal(trace[0].at, 100065);
  assert.equal(trace[1].at, 100065);
  assert.equal(trace[1].playTimeMs, 9465, 'HideNotify executes after flush, banking playtime 9465');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'HideNotify leaves the timer unset');
  assert.equal(h.rop2.resumeShowPending, true);
  assert.equal(h.sandbox.rop2Mini?.slices, 0);
  assert.equal(h.session.game.playTimeMs, 9465, 'final playtime includes the 5 ms loading frame flush');

  // Next host frame runs ShowNotify and arms +10 ms (@0x79bb4). timerLoop's same-ms
  // sample is not strictly greater than the deadline (@0x80a98), so no guest slice.
  await h.pumpAt(100066);
  assert.deepEqual(trace.map((e) => e.event), ['flush-complete', 'HideNotify', 'ShowNotify']);
  assert.equal(trace[2].at, 100066);
  assert.equal(trace[2].playTimeMs, 9465);
  assert.equal(h.sandbox.rop2FrameDue, 100076, 'deadline is the show-frame arm plus 10 ms');
  assert.equal(h.sandbox.rop2FrameLastSample, 100066);
  assert.equal(h.sandbox.rop2Mini?.slices, 0, 'gate == arm rejects timerCB');

  await h.pumpAt(100067);
  assert.equal(h.sandbox.rop2Mini?.slices, 1, 'first minigame slice admitted at arm+1');
});

test('S14-02 / S22-05 / P2L6g-REV-01: deferred pause deletes texture and deferred resume recreates blank texture after completed loading frame present (classes.dex @0x3d1ca / @0x3cfb2, 0x7cf84, 0x7cfc8)', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createLoadingLifecycleHarness({ startClock: 100000 });
  await driveScene50ToClockOp20(h.rop2);
  await h.pumpAt(100000);

  const trace = [];
  let visible = 'prior-frame';
  h.sandbox.renderer.presentation = {
    invalidate() {
      visible = 'blank';
      trace.push({ event: 'invalidate', at: h.sandbox.Date.now() });
    },
  };
  h.sandbox.renderer.present = () => {
    visible = 'loading-intro';
    trace.push({ event: 'present', at: h.sandbox.Date.now() });
  };

  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));
  await h.pumpAt(100050);
  for (let i = 0; i < 100 && h.loadedPngPaths.length === 0; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(h.sandbox.rop2MiniMounting, true, 'minigame mounting in flight');

  h.hideAt(100055);
  h.showAt(100058);
  h.setClock(100060);
  h.setArtGate(null);
  releaseArt();
  await h.waitMountSettled();

  const presentIdx = trace.findIndex((e) => e.event === 'present');
  assert.ok(presentIdx >= 0, 'loading owner presented its frame');
  const postPresentInvalidates = trace.slice(presentIdx + 1).filter((e) => e.event === 'invalidate');
  assert.ok(postPresentInvalidates.length > 0, 'deferred HideNotify invalidated presentation after loading present');
  assert.equal(visible, 'blank', 'display remains blank after the loading frame');
  assert.equal(h.sandbox.rop2FrameDue, 0, 'ShowNotify has not armed MyTimer on the loading frame');
  assert.equal(h.sandbox.rop2ResumeInputHeld, true, 'resume input held preserved');
  assert.equal(h.rop2.resumeShowPending, true);

  // Next onDrawFrame runs ShowNotify. Same-ms timerLoop (@0x80a6c/@0x80a98) rejects.
  await h.pumpAt(100061);
  assert.equal(h.sandbox.rop2FrameDue, 100071, 'deadline is the resumed-frame arm plus 10 ms');
  assert.equal(h.sandbox.rop2Mini?.slices, 0, 'gate == arm rejects timerCB');
  assert.equal(visible, 'blank', 'rejected resume frame does not present');

  await h.pumpAt(100062);
  assert.equal(h.sandbox.rop2Mini?.slices, 1, 'first minigame slice admitted at arm+1');
});

