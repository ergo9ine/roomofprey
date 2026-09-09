/** S21-V02 — native timerCB @0x68c60 runs MainFrame_Process @0x5bf9c
 *  (@0x68c80, incrementing MainFrame[0] @0x5bfa4-@0x5bfb4) BEFORE
 *  MainFrame_Render @0x5b80c (@0x68c84) calls EventMgr_Render @0x3fb08.
 *  EventMgr_Render consumes the pending touch (@0x3fcb8-@0x3fcc4 ->
 *  EventMgr_checkTouchPoint @0x39b04), which posts OK (-5 @0x39b74); closing
 *  the final page of a dialogue box tail-calls EventMgr_initTextBox @0x3a3b8
 *  (@0x3d28c) and zeroes MainFrame[0] (@0x3a410) AFTER the frame's increment.
 *  Four subsequent callbacks reach MainFrame[0] == 4, so EventMgr_drawDnArrow
 *  @0x39ec4 (MainFrame[0] % 10 <= 4 @0x39ed4-@0x39f04) still draws both down-
 *  arrow images on the fourth callback instead of hiding one callback early.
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
import { rop2SkyIgnoresHash } from '../src/game/rop2/sky.js';
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';
import { cursorHandoffRescanRoP2 } from '../src/game/rop2/cursor2.js';
import {
  createRoP2KeyLatch,
  rop2SetTouchPoint,
  rop2TakeTouchPoint,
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

async function createEventTouchHarness({ startClock = 10000 } = {}) {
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
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const paintObservations = [];
  const rop2 = {
    ...boot,
    paintDialogue: (rawText, opts) => {
      const res = boot.paintDialogue(rawText, opts);
      paintObservations.push({
        gameFrameCount: boot.session.gameFrameCount,
        rawText,
        marker: res.marker,
        revealComplete: res.revealComplete,
        paused: res.paused,
      });
      return res;
    },
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2MovieSkipArm',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'routeRoP2LogicalTap',
    'rop2PollRoomTimerAfterInput',
    'rop2WorldNavStale',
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
    document: { getElementById: () => null },
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2SkyIgnoresHash,
    ROP2_DRAW_BACK: {},
    rop2KeyLatch: keyLatch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    requestAnimationFrame: () => {},
    rop2VmFn: (name) => rop2.session[name],
    rop2GameStarted: true,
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
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventRetiredToIdleThisSlice: false,
    rop2IdleFirstRenderPending: false,
    rop2FirstDrawPending: false,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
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
      audio: { noteGesture: () => {}, handle: () => {} },
      title: { status: () => ({ mounted: false }), tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: {
        tick: () => {},
        paint: () => {},
        invalidate: () => {},
        handlePointer: () => {
          rop2.session.respondSelect(0);
          return 'confirm';
        },
      },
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
    rop2QuickMenuArtBlocked: () => false,
    paintRoP2Overlays: () => {},
    publishRoP2BandAudit: () => {},
    rop2PublishWorldGate: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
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
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    mountRoP2Minigame: async () => {},
    paintRoP2MiniFrame: () => {},
    abortRoP2Minigame: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2PublishWaitState: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    paintObservations,
    tapCenter: async () => {
      await sandbox.routeRoP2LogicalTap(120, 200);
    },
    pumpAt: async (ms) => {
      clock = ms;
      paintObservations.length = 0;
      sandbox.rop2Pump();
      await flushAsync();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S21-V02 ELF words: timerCB increments MainFrame before EventMgr_Render touch close zeroes it', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // timerCB @0x68c60:
  assert.equal(u32(0x68c80), 0xebffccc5, '0x68c80: bl MainFrame_Process (@0x5bf9c)');
  assert.equal(u32(0x68c84), 0xebffcae0, '0x68c84: bl MainFrame_Render (@0x5b80c)');
  // MainFrame_Process @0x5bf9c:
  assert.equal(u32(0x5bfa4), 0xe5903000, '0x5bfa4: ldr r3, [r0] (MainFrame[0])');
  assert.equal(u32(0x5bfac), 0xe3530ffa, '0x5bfac: cmp r3, #1000');
  assert.equal(u32(0x5bfb0), 0xe2833001, '0x5bfb0: add r3, r3, #1');
  assert.equal(u32(0x5bfb4), 0xe5803000, '0x5bfb4: str r3, [r0]');
  // EventMgr_Render @0x3fb08 touch consume before tickEvent:
  assert.equal(u32(0x3fcb8), 0xeb0070a8, '0x3fcb8: bl MainFrame_isTouchState (@0x5bf60)');
  assert.equal(u32(0x3fcc4), 0xebffe78e, '0x3fcc4: bl EventMgr_checkTouchPoint (@0x39b04)');
  assert.equal(u32(0x3fcc8), 0xeaffffa3, '0x3fcc8: b #0x3fb5c (before bl EventMgr_tickEvent)');
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  // EventMgr_checkTouchPoint -> EventMgr_keyPressedInTextBox -> EventMgr_initTextBox:
  assert.equal(u32(0x39b74), 0xe3e00004, '0x39b74: mvn r0, #4 (OK = -5)');
  assert.equal(u32(0x3d28c), 0xeafff449, '0x3d28c: b EventMgr_initTextBox (@0x3a3b8)');
  assert.equal(u32(0x3a3d8), 0xe3a05000, '0x3a3d8: mov r5, #0');
  assert.equal(u32(0x3a408), 0xebffd083, '0x3a408: bl MainFrame_getMainFrame (@0x2e61c)');
  assert.equal(u32(0x3a410), 0xe5805000, '0x3a410: str r5, [r0] (MainFrame[0] = 0)');
  // EventMgr_drawDnArrow @0x39ec4:
  assert.equal(u32(0x39ed4), 0xebffd1d0, '0x39ed4: bl MainFrame_getMainFrame (@0x2e61c)');
  assert.equal(u32(0x39efc), 0xe3520004, '0x39efc: cmp r2, #4 (MainFrame[0] % 10 <= 4)');
  assert.equal(u32(0x39f04), 0xca00000e, '0x39f04: bgt #0x39f44');
});

test('S21-V02 shipped scene 0 opening: stored OK touch closing op39 leaves MainFrame=0 and keeps arrow visible 4 callbacks later', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createEventTouchHarness({ startClock: 10000 });
  let t = 10000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t); // arm initial timer deadline

  // Advance shipped scene 0 opening with ordinary stored center-screen OK taps
  // until an op39 dialogue closes into an immediately-following op39 dialogue.
  let handoffCallback = -1;
  for (let cb = 1; cb <= 700; cb += 1) {
    const prevWait = h.session.wait;
    const prevDlg = h.session.dialogue;
    if (prevWait === 'dialogue' || prevWait === 'popup' || prevWait === 'select') {
      await h.tapCenter();
    }
    h.canvas.dataset.rop2DialogueKey = '';
    t += 50;
    await h.pumpAt(t);
    if (
      prevWait === 'dialogue'
      && prevDlg?.opcode === 39
      && h.canvas.dataset.rop2DialogueKey === 'close'
      && h.session.wait === 'dialogue'
      && h.session.dialogue !== prevDlg
      && h.session.dialogue?.opcode === 39
    ) {
      handoffCallback = cb;
      break;
    }
  }

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.ok(handoffCallback > 0, 'reached shipped scene 0 op39-to-op39 touch close handoff');

  // On the callback that consumed the closing OK touch: MainFrame incremented first,
  // then initTextBox reset MainFrame[0] to 0, and tick() did not increment a second time.
  assert.equal(h.session.gameFrameCount, 0, 'closing touch callback leaves MainFrame[0] === 0');

  // Four subsequent callbacks (with ordinary center-screen reveal taps while typing/paused)
  // reach MainFrame[0] == 4 and still draw both EventMgr_drawDnArrow children [14, 13].
  for (let step = 1; step <= 4; step += 1) {
    const revState = h.rop2.dialogueRevealState();
    if (!revState.complete || h.paintObservations.at(-1)?.paused) {
      await h.tapCenter();
    }
    t += 50;
    await h.pumpAt(t);
    assert.equal(h.session.gameFrameCount, step, `callback +${step} reaches MainFrame[0] === ${step}`);
  }

  const fourthPaint = h.paintObservations.at(-1);
  assert.ok(fourthPaint, 'fourth callback painted the revealed op39 dialogue');
  assert.equal(fourthPaint.revealComplete, true, 'new op39 page is fully revealed by callback +4');
  assert.equal(fourthPaint.gameFrameCount, 4, 'paintTextMarker observed MainFrame[0] === 4');
  assert.equal(fourthPaint.marker?.kind, 'arrow', 'revealed dialogue page uses down-arrow marker');
  assert.equal(fourthPaint.marker?.lit, true, 'down-arrow remains lit at MainFrame[0] === 4 (4 % 10 <= 4)');
  assert.deepEqual(
    fourthPaint.marker?.drawn.map((d) => d.child),
    [14, 13],
    'both down-arrow images (14 then 13) are drawn on callback +4',
  );

  // Fifth callback reaches MainFrame[0] == 5 (5 % 10 > 4) and hides the down-arrow:
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.gameFrameCount, 5);
  const fifthPaint = h.paintObservations.at(-1);
  assert.ok(fifthPaint);
  assert.equal(fifthPaint.marker?.lit, false, 'down-arrow turns off on callback +5 (5 % 10 > 4)');
  assert.deepEqual(fifthPaint.marker?.drawn, []);

  // Input-time keyboard close between scheduled callbacks preserves native behaviour:
  // closing via rop2AdvanceDialogueTap() between frames zeroes MainFrame[0] at input
  // time, and the next scheduled callback increments 0 -> 1.
  const kbPrevDlg = h.session.dialogue;
  const kbTapVerdict = h.sandbox.rop2AdvanceDialogueTap();
  if (kbTapVerdict === 'page') {
    // Finish any remaining page synchronously at input time to reach the close edge:
    while (h.session.dialogue === kbPrevDlg) {
      if (h.rop2.completeDialogueReveal() === 'reveal') continue;
      if (h.sandbox.rop2AdvanceDialogueTap() === 'close') break;
    }
  }
  assert.equal(h.session.gameFrameCount, 0, 'keyboard close between frames zeroes MainFrame[0] at input time');
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.gameFrameCount, 1, 'following callback increments MainFrame[0] 0 -> 1');
});
