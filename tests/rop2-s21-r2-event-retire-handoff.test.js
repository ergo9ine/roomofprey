/** S21-11 — when EventMgr_tickEvent retires an event to idle GameFrame, that
 *  retiring callback installs GameFrame_SetElementFunc and returns 0 without
 *  drawing or running GameFrame_Process; the last event frame remains visible
 *  until the following callback starts GameFrame_Process and GameFrame_Render.
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_tickEvent @0x3fa04 calls EventMgr_tick @0x3f868 (@0x3fa90); when
 *     it returns 0 (@0x3fa94), @0x3fa9c calls EventMgr_initTemp @0x3bcbc and
 *     @0x3faec-@0x3faf4 calls Cursor_show(1) @0x3025c + GameFrame_SetElementFunc
 *     @0x432f4 before returning 0 (@0x3fa64). GameFrame_Process has not run.
 *   - EventMgr_Render @0x3fb08 calls EventMgr_tickEvent (@0x3fb5c), tests
 *     r0 == 0 (@0x3fb60), and branches directly to @0x3fc98 (@0x3fb64),
 *     returning without calling Map_drawMap @0x3fbb8 or any HUD/text draw.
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
import { ROP2_HUD_DESCRIPTOR, isPointInRoP2Zone } from '../src/render/native-hud.js';
import { cursorHandoffRescanRoP2 as realCursorHandoffRescanRoP2 } from '../src/game/rop2/cursor2.js';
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

async function createEventRetireHarness({ startClock = 10000 } = {}) {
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

  const stats = {
    renderRoomCalls: [],
    rescanCalls: 0,
    resetNavCalls: 0,
    advanceRoomTickCalls: 0,
    situCalls: 0,
    overlayCalls: 0,
    lastPaintedWait: 'unpainted',
  };
  const resetStats = () => {
    stats.renderRoomCalls = [];
    stats.rescanCalls = 0;
    stats.resetNavCalls = 0;
    stats.advanceRoomTickCalls = 0;
    stats.situCalls = 0;
    stats.overlayCalls = 0;
  };

  const rop2 = {
    ...boot,
    renderRoom: async (opts) => {
      const waitAtPaint = boot.session.wait;
      stats.renderRoomCalls.push({ wait: waitAtPaint, gameFrame: opts?.gameFrame });
      stats.lastPaintedWait = waitAtPaint;
      return boot.renderRoom(opts);
    },
    advanceRoomTick: () => {
      stats.advanceRoomTickCalls += 1;
      return boot.advanceRoomTick();
    },
    tickGameFrameSitu: (opts) => {
      stats.situCalls += 1;
      return boot.tickGameFrameSitu(opts);
    },
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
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
          if (typeof rop2.session.requestPopupDismiss === 'function') {
            rop2.session.requestPopupDismiss(() => true);
          } else {
            rop2.session.dismissPopup();
          }
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    rop2QuickMenuArtBlocked: () => false,
    paintRoP2Overlays: () => {
      stats.overlayCalls += 1;
    },
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2PublishWorldGate: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2ResetWorldNav: () => {
      stats.resetNavCalls += 1;
      sandbox.rop2WorldNav = {
        mapId: rop2.session.mapId,
        block: rop2.session.camFx ?? null,
        cursor: { x: 120, y: 120, edgeDir: 100, eventId: -999 },
        camera: { x: 0, y: 0 },
        hover: { latched: false, eventId: -999, kind: 'none', index: -1 },
        view: { showY: 50 },
      };
    },
    rop2PublishNavCursor: (nav) => {
      sandbox.rop2WorldNavPublished = `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`;
    },
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor, worldData) => {
      stats.rescanCalls += 1;
      return realCursorHandoffRescanRoP2(cursor, worldData);
    },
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
    rop2PublishWaitState: (snap) => {
      canvas.dataset.rop2State = snap?.wait ? `wait:${snap.wait}` : 'idle';
    },
  };

  vm.createContext(sandbox);
  vm.runInContext(fnNames.map((n) => decls.get(n)).join('\n\n'), sandbox);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    canvas,
    keyLatch,
    stats,
    resetStats,
    tapAt: (lx, ly) => sandbox.routeRoP2LogicalTap(lx, ly),
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S21-11 ELF words: EventMgr_tickEvent installs GameFrame and returns 0; EventMgr_Render exits without Map_drawMap', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_tickEvent @0x3fa04 retirement arm:
  assert.equal(u32(0x3fa90), 0xebffff74, '0x3fa90: bl EventMgr_tick (@0x3f868)');
  assert.equal(u32(0x3fa94), 0xe3500000, '0x3fa94: cmp r0, #0');
  assert.equal(u32(0x3fa9c), 0xebfff086, '0x3fa9c: bl EventMgr_initTemp (@0x3bcbc)');
  assert.equal(u32(0x3faf0), 0xebffc1d9, '0x3faf0: bl Cursor_show (@0x3025c)');
  assert.equal(u32(0x3faf4), 0xeb000dfe, '0x3faf4: bl GameFrame_SetElementFunc (@0x432f4)');
  // EventMgr_Render @0x3fb08:
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(u32(0x3fb64), 0x0a00004b, '0x3fb64: beq #0x3fc98 (skip Map_drawMap and HUD on retire)');
  assert.equal(u32(0x3fc98), 0xe28dd014, '0x3fc98: add sp, sp, #0x14');
  assert.equal(u32(0x3fc9c), 0xe8bd8ff0, '0x3fc9c: pop {r4..fp, pc}');
});

test('S21-11 shipped scene 0 opening: retiring callback retains last event frame and defers GameFrame first-draw/render to next callback', async () => {
  setRoP2FrameSliceMs(50);
  const h = await createEventRetireHarness({ startClock: 10000 });
  let t = 10000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t); // arm initial timer deadline

  let callbacks = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && callbacks < 2500) {
    callbacks += 1;
    const waitBefore = h.session.wait;
    if (waitBefore === 'dialogue' || waitBefore === 'popup' || waitBefore === 'select' || waitBefore === 'delay') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    h.resetStats();
    t += 50;
    await h.pumpAt(t);
  }

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.session.wait, null, 'shipped scene 0 opening drained to idle');
  assert.ok(callbacks > 500 && callbacks < 1200, `opening completed in ordinary callback count (${callbacks})`);

  // Callback N (the retiring callback that just completed):
  assert.equal(h.stats.renderRoomCalls.length, 0, 'retiring callback performed zero room paints (retained event frame)');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'GameFrame_SetElementFunc latched firstDrawPending for next callback');
  assert.equal(h.stats.overlayCalls, 0, 'retiring callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'cursor first-draw rescan did not run in retiring callback');
  assert.equal(h.stats.resetNavCalls, 0, 'idle room nav init did not run in retiring callback');
  assert.equal(h.stats.advanceRoomTickCalls, 0, 'Map_drawMap room sprite tick did not run in retiring callback');
  assert.equal(h.stats.situCalls, 0, 'GameFrame checkSitu did not run in retiring callback');
  assert.equal(h.stats.lastPaintedWait, 'title', 'last rendered framebuffer is still the final op48 title frame');

  // Callback N+1: GameFrame_Process + GameFrame_Render run for the first time:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);

  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending in GameFrame_Process');
  assert.equal(h.stats.resetNavCalls, 1, 'world nav seeded on first GameFrame callback');
  assert.equal(h.stats.rescanCalls, 1, 'cursor first-draw rescan ran on first GameFrame callback');
  assert.equal(h.stats.advanceRoomTickCalls, 1, 'Map_drawMap room sprite tick ran on first GameFrame callback');
  assert.equal(h.stats.situCalls, 1, 'GameFrame checkSitu ran on first GameFrame callback');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'first GameFrame callback painted the idle room exactly once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null, 'first GameFrame paint observed idle wait === null');
  assert.equal(h.canvas.dataset.rop2DialogueState, 'idle');

  // Subsequent in-room event in the already-initialized room (scene 0 inspect(1) conversation):
  assert.equal(h.session.inspect(1), true, 'scene 0 event 1 conversation starts');
  let convCallbacks = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && convCallbacks < 500) {
    convCallbacks += 1;
    if (h.session.wait === 'dialogue' || h.session.wait === 'popup' || h.session.wait === 'select') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    h.resetStats();
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 0 conversation drained to idle');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'conversation retire latched firstDrawPending');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'conversation retiring callback performed zero room paints');
  assert.equal(h.stats.rescanCalls, 0, 'conversation retiring callback deferred cursor rescan');

  // Following callback after conversation retire (rop2WorldNavStale() is false here):
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending');
  assert.equal(h.stats.rescanCalls, 1, 'cursor rescan ran on next callback');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'next callback painted idle room once even when nav was already initialized');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
});

test('S21-11 touch-closed final dialogue and popup pages: retiring callback suppresses chained rop2RepaintNow and paints idle room on next callback', async () => {
  // EventMgr_Render @0x3fb08 checks stored touch (@0x3fb4c-@0x3fb58 -> @0x3fcb8
  // MainFrame_isTouchState @0x5bf60 -> @0x3fcc4 EventMgr_checkTouchPoint @0x39b04)
  // before calling EventMgr_tickEvent @0x3fa04 (@0x3fb5c). When tickEvent retires
  // the exhausted script to GameFrame and returns 0 (@0x3fa9c-@0x3faf4),
  // EventMgr_Render branches @0x3fb64 (beq #0x3fc98) without calling Map_drawMap
  // @0x3fbb8 or any HUD draw; the chained rop2RepaintNow from rop2EventTouchFrame
  // must honour the retirement flag and leave the final event page visible until
  // the following callback runs GameFrame_Process and GameFrame_Render.
  setRoP2FrameSliceMs(50);
  const h = await createEventRetireHarness({ startClock: 30000 });
  let t = 30000;

  h.rop2.enterScene(0);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.session.wait;
  await h.pumpAt(t);

  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard++ < 2500) {
    if (h.session.wait === 'dialogue' || h.session.wait === 'popup' || h.session.wait === 'select' || h.session.wait === 'delay') {
      await h.tapAt(120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, null, 'scene 0 opening drained to idle');
  t += 50;
  await h.pumpAt(t); // run first idle GameFrame callback so room nav/paint are settled

  // 1. Shipped scene 0 inspect(5) -> function 8 (one op43 dialogue page, then idle):
  assert.equal(h.session.inspect(5), true, 'shipped scene 0 hotspot event 5 dispatches function 8');
  guard = 0;
  while (guard++ < 30) {
    t += 50;
    await h.pumpAt(t);
    if (h.session.wait === 'dialogue' && h.rop2.dialogueRevealState().complete) break;
    if (h.session.wait === 'dialogue') await h.tapAt(120, 200);
  }
  assert.equal(h.session.wait, 'dialogue', 'function 8 parked on its single dialogue page');
  assert.equal(h.rop2.dialogueRevealState().complete, true, 'single dialogue page reveal completed');

  // Store the closing canvas touch via the real touch router:
  await h.tapAt(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:event:touch-pending');

  // Callback N: consumes stored touch, closes final dialogue page, and retires to idle:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.canvas.dataset.rop2HostError, undefined);
  assert.equal(h.session.wait, null, 'stored touch closed final dialogue page and retired event to idle');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:advance');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'retiring touch callback performed zero room paints');
  assert.equal(h.stats.overlayCalls, 0, 'retiring touch callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'retiring touch callback deferred cursor rescan');
  assert.equal(h.sandbox.rop2FirstDrawPending, true, 'retiring touch callback latched firstDrawPending');

  // Callback N+1: GameFrame_Process + GameFrame_Render paint the idle room once:
  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.sandbox.rop2FirstDrawPending, false, 'next callback consumed firstDrawPending');
  assert.equal(h.stats.rescanCalls, 1, 'next callback ran cursor handoff rescan');
  assert.equal(h.stats.renderRoomCalls.length, 1, 'next callback painted idle room once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
  assert.equal(h.stats.renderRoomCalls[0].gameFrame, true);

  // 2. Shipped scene 0 inspect(13) ends on an acquisition popup (wait === 'popup') -> idle:
  assert.equal(h.session.inspect(13), true, 'shipped scene 0 hotspot event 13 dispatches');
  guard = 0;
  while (h.session.wait !== 'popup' && guard++ < 120) {
    if (h.session.wait === 'dialogue' || h.session.wait === 'delay') {
      await h.tapAt(120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.session.wait, 'popup', 'shipped scene 0 inspect(13) parked on final acquisition popup');

  await h.tapAt(120, 200);
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:event:touch-pending');

  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.session.wait, null, 'stored touch dismissed popup and retired event to idle');
  assert.equal(h.canvas.dataset.rop2SoftkeyTap, '120,200:popup:dismiss');
  assert.equal(h.stats.renderRoomCalls.length, 0, 'popup retiring touch callback performed zero room paints');
  assert.equal(h.stats.overlayCalls, 0, 'popup retiring touch callback painted zero GameFrame HUD overlays');
  assert.equal(h.stats.rescanCalls, 0, 'popup retiring touch callback deferred cursor rescan');
  assert.equal(h.sandbox.rop2FirstDrawPending, true);

  h.resetStats();
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.stats.rescanCalls, 1);
  assert.equal(h.stats.renderRoomCalls.length, 1, 'callback after popup retire painted idle room once');
  assert.equal(h.stats.renderRoomCalls[0].wait, null);
});
