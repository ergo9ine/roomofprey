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
