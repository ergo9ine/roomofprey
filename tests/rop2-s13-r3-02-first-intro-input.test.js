/** S13-R3-02 — once the loadWhat-6 callback finishes painting the first
 *  visible minigame intro frame, external keys, key releases, and touches
 *  belong to the minigame element immediately (even while slices === 0) and
 *  dismiss the intro on the very next minigame process frame.
 *
 *  Native libroomofprey2.arm32:
 *   - timerCB @0x68c60 calls MainFrame_Process @0x5bf9c (@0x68c80) and
 *     MainFrame_Render @0x5b80c (@0x68c84) in the SAME callback.
 *   - LoadFrame_Process @0x5b6f8 arm 6 (@0x5b760) calls MiniGame_LoadRes
 *     @0x68810 and tail-branches to LoadFrame_Finalize @0x5b628, whose key-5
 *     arm (@0x5b6b8) calls MiniGame_SetElementFunc @0x67d40 before
 *     MainFrame_Render @0x5b80c runs.
 *   - MiniGame_SetElementFunc @0x67d40 installs MiniGame_Render @0x68620,
 *     MiniGame_KeyPressed @0x640d4, and MiniGame_KeyReleased @0x64104 via
 *     MainFrame_ElementAt @0x5b980 (@0x67d88) and MainFrame_setTouchPoint
 *     @0x5be18 via MainFrame_ElementPointXY @0x5bec8 (@0x67d94).
 *   - MiniGame_KeyPressed @0x640d4 (@0x640ec..0x640f4) latches a key whenever
 *     _iKeyCode == -9999 with no frame-count guard; MainFrame_setTouchPoint
 *     @0x5be18 stores (x, y) for the next MiniGame_Process @0x68604.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { setImmediate } from 'node:timers';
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
  rop2MiniGameKeyReleased,
  rop2MiniGameProcessFrame,
  rop2GameFrameKeyReleased,
} from '../src/ui/rop2/keylatch.js';
import {
  ROP2_NOKEY,
  rop2NativeKeyForBrowserKey,
  rop2KeyIntent,
} from '../src/ui/rop2/keys.js';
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

const flushAsync = () => new Promise((resolve) => setImmediate(resolve));

async function createFirstIntroHarness({ startClock = 30000 } = {}) {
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
    present() {},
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

  const fnNames = [
    'rop2InstalledElementOwner',
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2KeyReleaseRoute',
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
    'rop2FrameOwnerOnce',
    'rop2Pump',
    'routeRoP2LogicalTap',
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
    rop2MiniGameKeyReleased,
    rop2MiniGameProcessFrame,
    rop2GameFrameKeyReleased,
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
    rop2InputLive: () => true,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2QuickMenuArtBlocked: () => false,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2CollectionHub: { status: () => ({ mounted: false }), tick: () => {} },
    rop2Host: {
      audio: { handle: () => {}, noteGesture: () => {} },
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

  const pumpAt = async (ms) => {
    clock = ms;
    sandbox.rop2Pump();
    await flushAsync();
  };

  const reachScene5Slot2Park = async () => {
    rop2.enterScene(5);
    await rop2.renderRoom({ gameFrame: true, ptone: false });
    sandbox.rop2PrevWait = rop2.session.wait;
    await pumpAt(clock);
    let guard = 0;
    while ((rop2.session.wait !== null || (rop2.session.funcQueue?.length ?? 0) > 0) && guard < 300) {
      guard += 1;
      if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
        rop2SetTouchPoint(keyLatch, 120, 200);
      }
      await pumpAt(clock + 50);
    }
    assert.equal(rop2.session.wait, null);
    assert.equal(rop2.session.inspect(8), true);
    guard = 0;
    while (rop2.session.wait !== 'minigame' && guard < 200) {
      guard += 1;
      if (rop2.session.wait === 'dialogue' || rop2.session.wait === 'popup') {
        rop2SetTouchPoint(keyLatch, 120, 200);
      }
      await pumpAt(clock + 50);
    }
    assert.equal(rop2.session.wait, 'minigame');
    assert.equal(rop2.session.pendingRequest?.slot, 2);
  };

  return {
    rop2,
    session: rop2.session,
    canvas,
    sandbox,
    keyLatch,
    cache,
    setArtGate: (p) => { artGate = p; },
    pressKey,
    pumpAt,
    reachScene5Slot2Park,
    getClock: () => clock,
  };
}

test('S13-R3-02 ELF words: timerCB runs LoadFrame_Process (-> MiniGame_SetElementFunc) and first MiniGame_Render in one callback; MiniGame_KeyPressed has no first-frame guard', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va, word) => ((va + 8) + (((word & 0x00ffffff) << 8) >> 6)) >>> 0;

  // timerCB @0x68c60: 0x68c80 bl MainFrame_Process (0x5bf9c), 0x68c84 bl MainFrame_Render (0x5b80c)
  assert.equal(blTarget(0x68c80, u32(0x68c80)), 0x5bf9c);
  assert.equal(blTarget(0x68c84, u32(0x68c84)), 0x5b80c);

  // LoadFrame_Process @0x5b760 -> bl MiniGame_LoadRes (0x68810); LoadFrame_Finalize @0x5b6b8 -> bl MiniGame_SetElementFunc (0x67d40)
  assert.equal(blTarget(0x5b760, u32(0x5b760)), 0x68810);
  assert.equal(blTarget(0x5b6b8, u32(0x5b6b8)), 0x67d40);

  // MiniGame_SetElementFunc @0x67d40: 0x67d88 bl MainFrame_ElementAt (0x5b980), 0x67d94 b MainFrame_ElementPointXY (0x5bec8)
  assert.equal(blTarget(0x67d88, u32(0x67d88)), 0x5b980);
  assert.equal(blTarget(0x67d94, u32(0x67d94)), 0x5bec8);

  // MiniGame_KeyPressed @0x640d4: 0x640ec ldr r3,[r1]; 0x640f0 cmp r3,r2 (-9999); 0x640f4 streq r0,[r1]
  assert.equal(u32(0x640ec), 0xe5913000);
  assert.equal(u32(0x640f0), 0xe1530002);
  assert.equal(u32(0x640f4), 0x05810000);
});

test('S13-R3-02 shipped Scene 5 slot-2 keyboard & release: Enter and keyup on the visible first intro frame (slices===0) are admitted by MiniGame_KeyPressed/KeyReleased and dismiss intro on the next callback', async () => {
  try {
    setRoP2FrameSliceMs(50);
    const h = await createFirstIntroHarness({ startClock: 30000 });
    await h.reachScene5Slot2Park();

    // Hold minigame art behind a deferred promise to verify the loading-frame FIFO:
    h.cache.clear();
    let releaseArt = null;
    h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

    // Start the loadWhat-6 callback: resources are still loading (rop2Mini === null).
    await h.pumpAt(h.getClock() + 50);
    assert.equal(h.sandbox.rop2Mini, null);
    assert.equal(h.sandbox.rop2FrameBusy, true);

    // S14-01: GameSurface.queueKey (classes.dex @0x3d1d4 -> queueEvent @0x3d1ee)
    // waits behind synchronous NativeBridge.frame (@0x3cfb2), so the key is
    // queued behind the loading frame, not dropped by LoadFrame NullKey.
    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:defer-minigame-loading',
      'key during the in-flight loading frame is queued until MiniGame_SetElementFunc');
    assert.equal(h.keyLatch.code, ROP2_NOKEY, 'queued key does not latch before the loading frame returns');

    // Resolve resources: the in-flight loadWhat-6 callback finishes painting the visible intro frame.
    h.setArtGate(null);
    releaseArt();
    await flushAsync();

    assert.equal(h.sandbox.rop2FrameBusy, false, 'loadWhat-6 callback returned after first intro render');
    assert.ok(h.sandbox.rop2Mini, 'slot-2 minigame mounted');
    assert.equal(h.canvas.dataset.rop2MiniArt, 'painted', 'first intro frame is visibly painted');
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
    assert.equal(h.sandbox.rop2Mini.slices, 0, 'no post-intro gameplay slice has run yet');
    assert.equal(h.keyLatch.code, -5, 'the queued Enter latches only after the loading frame');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame');
    assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame');
    assert.equal(h.keyLatch.code, ROP2_NOKEY, 'keyup on the visible first intro frame clears the queued latch');

    // Non-gate key '1' + keyup on the visible first intro frame reach MiniGame_KeyPressed & MiniGame_KeyReleased:
    h.pressKey('1');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:1:minigame',
      'key on visible first intro frame is latched by MiniGame_KeyPressed');
    assert.equal(h.keyLatch.code, 0x31);
    assert.equal(h.sandbox.rop2KeyReleaseRoute(), 'minigame',
      'keyup on visible first intro frame reaches MiniGame_KeyReleased @0x64104');
    assert.equal(h.keyLatch.code, ROP2_NOKEY);

    // Enter (OK = -5) on the visible first intro frame latches -5 and dismisses intro on the next callback:
    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame',
      'Enter on visible first intro frame is admitted by MiniGame_KeyPressed @0x640d4');
    assert.equal(h.keyLatch.code, -5);

    await h.pumpAt(h.getClock() + 50);
    assert.equal(h.sandbox.rop2Mini.slices, 1);
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY,
      'next scheduled callback consumes latched OK and transitions popup INTRO -> PLAY');

    // Warm re-launch at 7 FPS (142 ms) with cached art: the ~142 ms window after first intro paint admits Enter.
    setRoP2FrameSliceMs(142);
    h.sandbox.abortRoP2Minigame('reset');
    h.session.pendingRequest = { type: 'minigame', slot: 2 };
    h.session.wait = 'minigame';

    await h.pumpAt(h.getClock() + 142);
    assert.ok(h.sandbox.rop2Mini);
    assert.equal(h.sandbox.rop2Mini.slices, 0);
    assert.equal(h.canvas.dataset.rop2MiniArt, 'painted');
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);

    h.pressKey('Enter');
    assert.equal(h.canvas.dataset.rop2SoftkeyTap, 'key:Enter:minigame',
      'warm cached-art launch admits Enter immediately after first intro paint');
    await h.pumpAt(h.getClock() + 142);
    assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY);
  } finally {
    setRoP2FrameSliceMs(50);
    restoreRoP2DefaultFrameSliceMs();
  }
});

test('S13-R3-02 shipped Scene 5 slot-2 touch: canvas tap (120,200) on the visible first intro frame (slices===0) parks in MainFrame_setTouchPoint and dismisses intro on the next callback', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createFirstIntroHarness({ startClock: 60000 });
  await h.reachScene5Slot2Park();

  // Hold art to verify the loading-frame touch FIFO:
  h.cache.clear();
  let releaseArt = null;
  h.setArtGate(new Promise((resolve) => { releaseArt = resolve; }));

  await h.pumpAt(h.getClock() + 50);
  assert.equal(h.sandbox.rop2Mini, null);

  // S14-01: GameSurface.queueTouch (classes.dex @0x3d1f8 -> queueEvent @0x3d21c)
  // waits behind synchronous NativeBridge.frame (@0x3cfb2) and runs after the
  // loading frame installs MiniGame_SetElementFunc (@0x67d40).
  await h.sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:defer-minigame-loading',
    'touch during the in-flight loading frame is queued until MiniGame_SetElementFunc');
  assert.equal(rop2TakeTouchPoint(h.keyLatch), null);

  // Finish the loadWhat-6 callback and its first intro render:
  h.setArtGate(null);
  releaseArt();
  await flushAsync();

  assert.ok(h.sandbox.rop2Mini);
  assert.equal(h.canvas.dataset.rop2MiniArt, 'painted');
  assert.equal(h.sandbox.rop2Mini.slices, 0);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.INTRO);
  assert.deepEqual(h.keyLatch.touch, { x: 120, y: 200 },
    'the queued tap is stored only after the loading frame');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending');
  assert.deepEqual(rop2TakeTouchPoint(h.keyLatch), { x: 120, y: 200 });

  // Tap (120, 200) on the visible first intro frame:
  await h.sandbox.routeRoP2LogicalTap(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:minigame:touch-pending',
    'tap on visible first intro frame is stored by MainFrame_setTouchPoint @0x5be18');

  // Next scheduled callback walks the stored point and dismisses intro -> play:
  await h.pumpAt(h.getClock() + 50);
  assert.equal(h.sandbox.rop2Mini.slices, 1);
  assert.equal(h.sandbox.rop2Mini.state.popup, ROP2_MG_POPUP.PLAY,
    'next scheduled callback walks stored touch and transitions popup INTRO -> PLAY');
});
