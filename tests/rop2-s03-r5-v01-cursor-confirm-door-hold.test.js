/** S03-V01 — Cursor confirmation paints a scripted door change on the
 *  already-owned GameFrame one frame early.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850:
 *     0x45858 bl Map_drawMap (@0x5f0a8)
 *     0x4585c bl GameFrame_drawUI (@0x42b0c)
 *     0x45860 bl GameFrame_drawGameBotUI (@0x44bb0)
 *     0x45864 bl GameFrame_drawGameSituation (@0x44b58)
 *     0x45874 bl GameFrame_drawUIBack (@0x44424)
 *     0x45880 bl GameFrame_drawTimer(0) (@0x45108)
 *   - Map_drawMap @0x5f0a8:
 *     0x5f1e0 bl Map_drawMapImg (@0x5ec18)
 *     0x5f1f0..0x5f6b0 walks def + top room object lists (Objects_drawObject)
 *     0x5f6b8..0x5f6dc Map_drawFgi + Map_drawFlashLight
 *     0x5f6e4 bl Cursor_drawCursor (@0x30eb8)
 *     0x5f6e8..0x5fa78 camera-effect overlays (camFx state switch 3..20, tone, udada)
 *   - Cursor_drawCursor @0x30eb8:
 *     draws the cursor / item icon first, then on the terminal OK frame
 *     (0x31124 for inspect/foot, 0x31170 for item) calls Cursor_doingOkKey (@0x30dd4).
 *   - Cursor_doingOkKey @0x30dd4:
 *     0x30e10 bl GameFrame_TimerPause(1) (@0x430c0)
 *     0x30e1c bl EventMgr_OnEventMsgOkKey (@0x3f9e8 -> EventMgr_checkAndDoEvent @0x3f938)
 *     0x30e2c..0x30e34 sets _iSpaceFrm = 4 when checkAndDoEvent returned nonzero.
 *   - Objects_setMotion @0x6d2b4:
 *     0x6d308 strb hold,[r1,#0x19]; 0x6d30c strb action,[r1,#0x17]; 0x6d310 strb 0,[r1,#0x1a]
 *     mutates the placement state immediately without re-running Map_drawMap's
 *     already-completed object walk.
 *
 *  On shipped SCR_M_94 / Room 39 (5층 중앙계단), confirming right-hand door 2 at
 *  world (220, 85) while switch 362 is unset latches event 4 (cond4 -> F4:
 *  43 03 21 03 03 01 00 2b ff 04 — sound 3, Objects_setMotion(3, 3, 1, 0) on
 *  SPR_NO_228 / ino/IMG_NO_228, then dialogue text 4). On the confirming
 *  GameFrame, SPR_NO_228 was already walked at action 0 (empty cell, 0 blits,
 *  pixel (232,148) RGB565=4229); the 39x115 child 0 at (201,145) (pixel
 *  (232,148) RGB565=2) first paints on the following frame.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2SceneBackdropId } from '../src/game/rop2/boot.js';
import {
  rop2MapViewRect,
  cursorInitRoP2,
  resolveWorldTapRoP2,
  cursorRefreshRoP2,
  cursorHandoffRescanRoP2,
  hitTestRoP2,
  ROP2_EDGE_NONE,
  ROP2_EVENT_NONE,
  ROP2_TRIGGER_OK,
  ROP2_TRIGGER_ENTRY,
} from '../src/game/rop2/cursor2.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  spriteResourceNames,
  isRoP2IdleRoomOwner,
  planTimerHud,
  roP2TimerReadout,
  paintRoP2TimerHud,
} from '../src/render/rop2/room.js';
import { createRoP2KeyLatch, ROP2_NOKEY, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import { decodePngRgba, makeSoftwareCanvas, pixelAt } from './rop2-pixel-oracle.mjs';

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

const elfPath = locatePack2Elf(ROOT);
const BIN = fs.existsSync(elfPath) ? fs.readFileSync(elfPath) : null;
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const publicDir = path.join(ROOT, 'public');
const assetsDir = path.join(publicDir, 'assets2');
const manifestJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'manifest.json'), 'utf8'));

function vaOff(va) {
  const phoff = BIN.readUInt32LE(0x1c);
  const phentsize = BIN.readUInt16LE(0x2a);
  const phnum = BIN.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (BIN.readUInt32LE(p) === 1) {
      const off = BIN.readUInt32LE(p + 4);
      const vaddr = BIN.readUInt32LE(p + 8);
      const filesz = BIN.readUInt32LE(p + 16);
      if (va >= vaddr && va < vaddr + filesz) return off + (va - vaddr);
    }
  }
  throw new Error(`unmapped VA 0x${va.toString(16)}`);
}

const u32 = (va) => BIN.readUInt32LE(vaOff(va));
function branchTarget(va) {
  const ins = u32(va);
  const kind = (ins >>> 24) & 0x0f;
  assert.ok(kind === 0x0a || kind === 0x0b, `expected B/BL at 0x${va.toString(16)}, got 0x${ins.toString(16)}`);
  const imm24 = ins & 0x00ffffff;
  const signed = (imm24 & 0x800000) ? (imm24 | ~0xffffff) : imm24;
  return (va + 8 + (signed << 2)) >>> 0;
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

const HOST_FN_NAMES = [
  'rop2WorldCameraState',
  'rop2ResetWorldNav',
  'rop2BindNavToVmBlocks',
  'rop2WorldNavStale',
  'rop2PublishRoomCursor',
  'rop2PublishRoomCamera',
  'rop2WorldObjects',
  'rop2WorldData',
  'rop2PublishWorldGate',
  'rop2IdlePressOk',
  'rop2RunWorldOkDone',
  'rop2DrainWorldDispatch',
  'rop2PublishWaitState',
  'rop2PollRoomTimerAfterInput',
  'syncRoP2SurfaceTransitions',
  'rop2PaintFrame',
  'paintRoP2Overlays',
  'ensureRoP2TimerArt',
  'paintRoP2RoomTimerHud',
  'rop2RepaintNow',
  'rop2GameSlice',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function rgb888To565(r, g, b) {
  return (((r >> 3) & 0x1f) << 11) | (((g >> 2) & 0x3f) << 5) | ((b >> 3) & 0x1f);
}

const decodedPngCache = new Map();
function loadStagedPng(src) {
  let hit = decodedPngCache.get(src);
  if (!hit) {
    const filePath = path.join(publicDir, src.replace(/^\//, ''));
    const decoded = decodePngRgba(filePath);
    hit = {
      __id: src,
      width: decoded.width,
      height: decoded.height,
      px: decoded.px,
      canvas: { __id: src, width: decoded.width, height: decoded.height, px: decoded.px },
    };
    decodedPngCache.set(src, hit);
  }
  return hit;
}

async function createCursorConfirmHarness() {
  const swCanvas = makeSoftwareCanvas(240, 400);
  swCanvas.dataset = {};
  const { ctx } = swCanvas;
  ctx.fillStyle = '#000000';
  ctx.beginPath = () => {};
  ctx.rect = () => {};
  ctx.clip = () => {};
  ctx.fill = () => {};
  ctx.roundRect = () => {};
  ctx.fillText = () => {};

  const origFillRect = ctx.fillRect.bind(ctx);
  ctx.fillRect = (x, y, rw, rh) => {
    const fsVal = String(ctx.fillStyle ?? '#000000');
    const shortHex = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(fsVal);
    if (shortHex) {
      ctx.fillStyle = `#${shortHex[1]}${shortHex[1]}${shortHex[2]}${shortHex[2]}${shortHex[3]}${shortHex[3]}`.toLowerCase();
      return origFillRect(x, y, rw, rh);
    }
    const rgbaMatch = /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/.exec(fsVal);
    if (rgbaMatch) {
      const prevAlpha = ctx.globalAlpha;
      ctx.fillStyle = `rgb(${rgbaMatch[1]},${rgbaMatch[2]},${rgbaMatch[3]})`;
      ctx.globalAlpha = prevAlpha * Number(rgbaMatch[4]);
      origFillRect(x, y, rw, rh);
      ctx.globalAlpha = prevAlpha;
      ctx.fillStyle = fsVal;
      return undefined;
    }
    ctx.fillStyle = fsVal.startsWith('#') ? fsVal.toLowerCase() : fsVal;
    return origFillRect(x, y, rw, rh);
  };

  const drawCalls = [];
  const origDrawImage = ctx.drawImage.bind(ctx);
  ctx.drawImage = (img, ...rest) => {
    drawCalls.push({ src: img?.__id ?? 'img', args: rest });
    return origDrawImage(img, ...rest);
  };

  const cache = new Map();
  const renderer = {
    ctx,
    cache,
    clear() {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 240, 400);
      ctx.restore();
    },
    present() {},
    loadImage(src) {
      if (cache.has(src)) return cache.get(src);
      const surface = loadStagedPng(src);
      const p = Promise.resolve(surface);
      cache.set(src, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(assetsDir, name), 'utf8')),
    href: 'http://127.0.0.1/?game=2',
  });

  const roomPaints = [];
  const origRenderRoom = rop2.renderRoom;
  rop2.renderRoom = async (options) => {
    const out = await origRenderRoom(options);
    roomPaints.push({ options: { ...options }, out });
    return out;
  };

  const timerRec = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  const timerMeta = manifestJson.images.find((i) => i.id === timerRec.imageIds[0]);
  const timerArt = await renderer.loadImage(timerMeta.src);
  const spr228Rec = manifestJson.records.find((r) => r.name === 'ino/IMG_NO_228');
  const spr228Src = manifestJson.images.find((i) => i.id === spr228Rec.imageIds[0]).src;

  let clock = 10000;
  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    Uint8Array,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas: swCanvas,
    renderer,
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2VmFn: (name) => rop2.session[name],
    rop2Host: {
      pendingLoadWhat3: null,
      pendingLoadWhat5: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        paint: () => {},
        paintMenuFrameBack: () => {},
        status: () => ({ mounted: false, phase: 'menu' }),
        hasStagedInput: () => false,
      },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {} },
      acquisition: { tick: () => {}, paint: () => {} },
      gameover: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
      credits: { stepFrame: () => {}, paint: () => {}, status: () => ({ mounted: false, running: false }) },
    },
    rop2CollectionHub: { tick: () => {}, paint: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => false,
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup: false }),
      syncExternal: () => {},
      advanceNetManage: () => {},
    },
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: createRoP2KeyLatch(),
    ROP2_NOKEY,
    rop2TakeTouchPoint,
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SoftkeyTapBusy: false,
    rop2PrevWait: null,
    rop2RenderOwnedEventPending: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2WorldSavePopupFrame: false,
    rop2CollSaveStep: 0,
    rop2WorldPendingDispatch: null,
    rop2WorldOkPending: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkDue: false,
    rop2WorldOkLatch: null,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2HfPen: { color: '#ffffff' },
    rop2TimerArt: timerArt,
    rop2TimerArtPromise: Promise.resolve(timerArt),
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    rop2SceneBackdropId,
    rop2MapViewRect,
    cursorInitRoP2,
    resolveWorldTapRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    hitTestRoP2,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_OK,
    ROP2_TRIGGER_ENTRY,
    parseSpriteRecord,
    spriteResourceNames,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    isRoP2IdleRoomOwner,
    planTimerHud,
    roP2TimerReadout,
    paintRoP2TimerHud,
    publishRoP2BandAudit: () => {},
    syncRoP2DialoguePaging: () => ({ pageCount: 1 }),
    paintRoP2WorldSavePopupHud: () => {},
    paintRoP2QuickMenuPanel: () => {},
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2FlushDeferredInputs: () => {},
    rop2EventTouchFrameHead: () => {},
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
    rop2PublishNavCursor: () => {},
    drainRoP2Audio: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => false,
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2RepaintChain: Promise.resolve(),
    rop2RepaintAfterTap: null,
    rop2RepaintScheduled: null,
  };
  vm.createContext(sandbox);
  for (const name of HOST_FN_NAMES) {
    vm.runInContext(HOST_DECLS.get(name), sandbox);
  }
  sandbox.rop2RepaintAfterTap = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: false }),
      () => sandbox.rop2RepaintNow({ scheduled: false }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };
  sandbox.rop2RepaintScheduled = () => {
    const next = sandbox.rop2RepaintChain.then(
      () => sandbox.rop2RepaintNow({ scheduled: true }),
      () => sandbox.rop2RepaintNow({ scheduled: true }),
    );
    sandbox.rop2RepaintChain = next.catch(() => {});
    return next;
  };

  async function flushRepaints() {
    await sandbox.rop2RepaintChain;
    await new Promise((r) => setImmediate(r));
    await sandbox.rop2RepaintChain;
    await new Promise((r) => setImmediate(r));
    await sandbox.rop2RepaintChain;
  }

  return {
    rop2,
    sandbox,
    swCanvas,
    drawCalls,
    roomPaints,
    spr228Src,
    flushRepaints,
    advanceClock: (ms) => { clock += ms; },
    pixel565: (x, y) => {
      const [r, g, b] = pixelAt(swCanvas.px, 240, x, y);
      return rgb888To565(r, g, b);
    },
  };
}

function settleToIdle(session) {
  for (let n = 0; n < 4000 && !(session.wait === null && session.funcQueue.length === 0); n += 1) {
    if (session.error) throw new Error(`VM error: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
}

test('S03-V01 ELF words: Map_drawMap @0x5f0a8 walks room objects before Cursor_drawCursor @0x5f6e4 -> Cursor_doingOkKey @0x30dd4', (t) => {
  if (!BIN) {
    t.diagnostic('guest ELF not present: word pins skipped');
    return;
  }
  // Map_drawMap @0x5f0a8 draws background + object lists before Cursor_drawCursor @0x5f6e4,
  // and runs the camera-effect state switch immediately after @0x5f6e8..0x5f700.
  assert.equal(branchTarget(0x5f1e0), 0x5ec18, '0x5f1e0 bl Map_drawMapImg');
  assert.equal(branchTarget(0x5f6e4), 0x30eb8, '0x5f6e4 bl Cursor_drawCursor');
  assert.equal(u32(0x5f6fc), 0xe3530011, '0x5f6fc cmp r3, #0x11 (post-cursor camera overlay switch)');

  // Cursor_drawCursor @0x30eb8 calls Cursor_doingOkKey @0x30dd4 on the terminal OK frame
  assert.equal(branchTarget(0x31124), 0x30dd4, '0x31124 bl Cursor_doingOkKey (inspect/foot terminal cell)');
  assert.equal(branchTarget(0x31170), 0x30dd4, '0x31170 bl Cursor_doingOkKey (item terminal cell)');

  // Cursor_doingOkKey @0x30dd4 pauses timer, calls EventMgr_OnEventMsgOkKey, and sets _iSpaceFrm = 4
  assert.equal(branchTarget(0x30e10), 0x430c0, '0x30e10 bl GameFrame_TimerPause');
  assert.equal(branchTarget(0x30e1c), 0x3f9e8, '0x30e1c bl EventMgr_OnEventMsgOkKey');
  assert.equal(u32(0x30e2c), 0xe3a02004, '0x30e2c mov r2, #4');
  assert.equal(u32(0x30e34), 0xe5c32000, '0x30e34 strb r2, [r3] (_iSpaceFrm = 4)');

  // Objects_setMotion @0x6d2b4 mutates placement hold/action/cell in place without repainting
  assert.equal(u32(0x6d2c8), 0xe3500003, '0x6d2c8 cmp r0, #3');
  assert.equal(u32(0x6d308), 0xe5c13019, '0x6d308 strb r3, [r1, #0x19] (hold)');
  assert.equal(u32(0x6d30c), 0xe5c12017, '0x6d30c strb r2, [r1, #0x17] (action)');
  assert.equal(u32(0x6d310), 0xe5c1c01a, '0x6d310 strb ip, [r1, #0x1a] (cell = 0)');
});

test('S03-V01 production host + boot on shipped SCR_M_94 door 2: confirming GameFrame keeps action-0 closed door (RGB565 4229) and paints action-1 child (RGB565 2) on next frame', async () => {
  const h = await createCursorConfirmHarness();
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(94);
  settleToIdle(s);
  sandbox.rop2ResetWorldNav();
  sandbox.rop2FirstDrawPending = false;

  // Prime idle room paint on SCR_M_94 / Room 39 (5층 중앙계단, switch 362 unset)
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  assert.equal(h.drawCalls.filter((c) => c.src === h.spr228Src).length, 0, 'idle room: SPR_NO_228 action 0 emits 0 parts');
  assert.equal(h.pixel565(232, 148), 4229, 'idle room pixel (232,148) matches APK closed-door backdrop RGB565=4229');

  // Move cursor to world (220, 85) over right-hand door 2 (world box 216,76 24x91 -> event 4)
  s.setRoomCursor(220, 85);
  void sandbox.rop2WorldNav.cursor; // sync nav cursor from VM block
  const pressVerdict = await sandbox.rop2IdlePressOk();
  assert.equal(pressVerdict, 'world:press:hotspot:key-ok:4', 'Cursor_pressOkKey @0x30c50 latches door 2 event 4');
  assert.equal(rop2.roomCursorOkBusy(), true);

  // Step 50 ms GameFrame slices until the terminal OK cell dispatches Cursor_doingOkKey @0x30dd4
  let confirmSteps = 0;
  while (s.wait === null && confirmSteps < 16) {
    h.drawCalls.length = 0;
    h.roomPaints.length = 0;
    h.advanceClock(50);
    sandbox.rop2GameSlice(50);
    await h.flushRepaints();
    confirmSteps += 1;
  }

  // ---- Confirming GameFrame (Frame F0) ----
  assert.ok(confirmSteps >= 1 && confirmSteps <= 12, `confirmed on terminal OK frame ${confirmSteps}`);
  assert.equal(s.game.spriteMotions[3], 1, 'VM mutated placement 3 (SPR_NO_228) action to 1 immediately');
  assert.equal(s.game.objMotion['3:3']?.action, 1, 'Objects_setMotion @0x6d30c stored action 1 immediately');
  assert.equal(s.wait, 'dialogue', 'EventMgr installed text 4 dialogue wait immediately');

  assert.equal(
    h.pixel565(232, 148),
    4229,
    'confirming GameFrame pixel (232,148) stays APK closed-door RGB565=4229 (not premature open-door RGB565=2)',
  );
  assert.equal(
    h.drawCalls.filter((c) => c.src === h.spr228Src).length,
    0,
    'confirming GameFrame MUST NOT blit IMG_NO_228 child 0 yet (Map_drawMap walked objects before Cursor_drawCursor @0x5f6e4)',
  );
  assert.equal(h.roomPaints.length, 1, 'confirming slice painted the GameFrame room once');
  const f0 = h.roomPaints[0];
  assert.equal(f0.options.frameOwnerHold, true, 'confirming slice kept frameOwnerHold');
  assert.notEqual(f0.out.cursor, null, 'Cursor_drawCursor @0x5f6e4 still painted the terminal OK cursor cell');
  assert.equal(f0.out.drawUI?.skipped, false, 'GameFrame_drawUI @0x4585c ran after Cursor_doingOkKey');
  assert.equal(f0.out.drawUI?.spaceFrm, 4, 'post-cursor _iSpaceFrm=4 (@0x30e34) painted on the confirming GameFrame');
  assert.equal(f0.out.drawUI?.alpha255, 95, '_iSpaceFrm=4 strip alpha 95 painted on confirming GameFrame');
  assert.equal(f0.out.hudBand?.owner, 'idle', 'GameFrame_drawGameBotUI @0x45860 painted idle HUD band');
  assert.equal(f0.out.hudBand?.icons?.length, 5, 'all 5 quick icons painted on confirming GameFrame');
  assert.notEqual(sandbox.canvas.dataset.rop2DialogueState, 'held', 'dialogue deferred until next frame');

  // ---- Next scheduled slice (Frame F1: EventMgr_Render @0x3fb08) ----
  h.drawCalls.length = 0;
  h.roomPaints.length = 0;
  h.advanceClock(50);
  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  assert.equal(h.roomPaints.length, 1, 'next slice painted EventMgr room once');
  const f1 = h.roomPaints[0];
  assert.equal(f1.options.frameOwnerHold, false, 'next slice released frameOwnerHold');
  const doorBlitsF1 = h.drawCalls.filter((c) => c.src === h.spr228Src);
  assert.equal(doorBlitsF1.length, 1, 'EventMgr frame blits 39x115 IMG_NO_228 child 0 once');
  assert.deepEqual(doorBlitsF1[0].args.slice(0, 2), [201, 145], 'IMG_NO_228 child 0 blitted at (201, 145)');
  assert.equal(h.pixel565(232, 148), 2, 'EventMgr frame pixel (232,148) now equals APK open-door RGB565=2');
  assert.equal(f1.out.cursor, null, 'EventMgr_Render hides world cursor');
  assert.equal(f1.out.drawUI, null, 'EventMgr_Render omits GameFrame_drawUI');
  assert.equal(sandbox.canvas.dataset.rop2DialogueState, 'held', 'dialogue text 4 painted on EventMgr frame');
});

test('S03-V01 synchronous 0-wait object change and post-cursor camera overlay follow native Map_drawMap split', async () => {
  const h = await createCursorConfirmHarness();
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(94);
  settleToIdle(s);
  sandbox.rop2ResetWorldNav();
  sandbox.rop2FirstDrawPending = false;
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  // Intercept dispatchEvent to simulate a synchronous 0-wait script batch in Cursor_doingOkKey
  // that mutates placement 3 (SPR_NO_228 -> action 1) AND triggers a camera flash (state 3),
  // returning to idle with wait === null.
  const origDispatch = s.dispatchEvent.bind(s);
  s.dispatchEvent = () => {
    s.game.spriteMotions[3] = 1;
    s.game.objMotion = { ...(s.game.objMotion ?? {}), '3:3': { action: 1, hold: 0, gen: 1 } };
    s.camFx.state = 3;
    s.camFx.count = 0;
    s.camFx.phase = 0;
    return true;
  };

  try {
    s.setRoomCursor(220, 85);
    void sandbox.rop2WorldNav.cursor;
    assert.equal(await sandbox.rop2IdlePressOk(), 'world:press:hotspot:key-ok:4');

    let confirmSteps = 0;
    while (rop2.roomCursorOkBusy() && confirmSteps < 16) {
      h.drawCalls.length = 0;
      h.roomPaints.length = 0;
      h.advanceClock(50);
      sandbox.rop2GameSlice(50);
      await h.flushRepaints();
      confirmSteps += 1;
    }

    // Confirming frame F0: pre-cursor object walk still saw action 0, while post-cursor
    // camera overlay switch (@0x5f6e8, after Cursor_drawCursor @0x5f6e4) saw state 3 flash!
    assert.equal(s.wait, null, 'script finished synchronously with 0 wait');
    assert.equal(
      h.drawCalls.filter((c) => c.src === h.spr228Src).length,
      0,
      'confirming frame holds pre-cursor SPR_NO_228 action 0 even on 0-wait dispatch',
    );
    assert.equal(h.roomPaints.length, 1);
    assert.ok(
      h.roomPaints[0].out.order.includes('camFx:flash'),
      'post-cursor Map_drawMap camera overlay (@0x5f6e8) paints on the confirming frame',
    );

    // Next slice F1: advanceRoomTick detects paintedObjectSig change and repaints action 1!
    s.camFx.state = 0;
    h.drawCalls.length = 0;
    h.roomPaints.length = 0;
    h.advanceClock(50);
    sandbox.rop2GameSlice(50);
    await h.flushRepaints();

    assert.equal(h.roomPaints.length, 1, 'next idle slice repaints updated 1-cell sprite via paintedObjectSig');
    assert.equal(h.drawCalls.filter((c) => c.src === h.spr228Src).length, 1, 'IMG_NO_228 child 0 painted on next slice');
    assert.equal(h.pixel565(232, 148), 2, 'pixel (232,148) updated to RGB565=2 on next slice');
  } finally {
    s.dispatchEvent = origDispatch;
  }
});
