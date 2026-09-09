/** S04-01 — Minigame entry after an accepted room interaction must not repeat
 *  the confirming GameFrame_Render's initial HUD-strip flash frame (alpha 95).
 *
 *  Native libroomofprey2.arm32:
 *   - Cursor_doingOkKey @0x30dd4: @0x30e1c calls EventMgr_OnEventMsgOkKey
 *     (@0x3f9e8), and on non-zero return @0x30e20-@0x30e34 writes _iSpaceFrm=4
 *     (@0xa1734). Cursor_drawCursor (@0x30eb8) calls Cursor_doingOkKey at
 *     @0x31124 / @0x31170 from Map_drawMap (@0x5f6e4).
 *   - GameFrame_Render @0x45850: @0x45858 calls Map_drawMap (@0x5f0a8) and
 *     immediately @0x4585c calls GameFrame_drawUI (@0x42b0c) on the SAME
 *     confirming frame even when the cursor installed the EventMgr owner.
 *   - GameFrame_drawUI @0x42b0c: @0x42ba0-@0x42bbc and @0x42c14-@0x42c2c compute
 *     alpha = (-40 * frm - 1) & 0xff for both IMG_SPACE strips, then
 *     @0x42c80-@0x42c90 decrements a positive signed frame byte (subgt/strbgt).
 *     The confirming room frame therefore paints alpha 95 (frm 4) and stores 3.
 *   - EventMgr_Render @0x3fb08 and LoadFrame_Render @0x5b5c4 never call
 *     GameFrame_drawUI or touch _iSpaceFrm.
 *   - MiniGame_Render @0x68620: @0x686f0 calls GameFrame_drawUI (@0x42b0c), so
 *     the first minigame frame reads _iSpaceFrm=3 (alpha 135) and stores 2, and
 *     the first four minigame frames paint 135, 175, 215, 255.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2DialoguePageView, rop2SceneBackdropId } from '../src/game/rop2/boot.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import {
  ROP2_EDGE_NONE,
  ROP2_TRIGGER_OK,
  ROP2_TRIGGER_ENTRY,
  ROP2_EVENT_NONE,
  rop2MapViewRect,
  cursorInitRoP2,
  cursorRefreshRoP2,
  cursorHandoffRescanRoP2,
  hitTestRoP2,
} from '../src/game/rop2/cursor2.js';
import { loadManifest } from '../src/resources/assets.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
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
const ELF_PATH = locatePack2Elf(ROOT);
const requiresNative = { skip: !fs.existsSync(ELF_PATH) && 'original ELF not available' };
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
const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
const spaceImgMeta = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]);

function readElfWord(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phent = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const o = phoff + i * phent;
    if (buf.readUInt32LE(o) !== 1) continue;
    const off = buf.readUInt32LE(o + 4);
    const segVa = buf.readUInt32LE(o + 8);
    const filesz = buf.readUInt32LE(o + 16);
    if (va >= segVa && va + 4 <= segVa + filesz) {
      return buf.readUInt32LE(off + (va - segVa));
    }
  }
  throw new Error(`VA 0x${va.toString(16)} not mapped in PT_LOAD`);
}

function branchTarget(buf, va) {
  const ins = readElfWord(buf, va);
  const off24 = ins & 0x00ffffff;
  const signed = (off24 & 0x00800000) ? (off24 | ~0x00ffffff) : off24;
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

function parseCssRgb(c) {
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
  m = /^#([0-9a-f]{3})$/i.exec(c);
  if (m) return [...m[1]].map((d) => parseInt(d + d, 16));
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
  if (m) return [Number(m[1]) & 0xff, Number(m[2]) & 0xff, Number(m[3]) & 0xff];
  return [0, 0, 0];
}

function makeSoftwareContext(canvas) {
  const w = canvas.width;
  const h = canvas.height;
  const fb = new Uint8ClampedArray(w * h * 4);
  const stack = [];
  let tx = 0;
  let ty = 0;
  let sy = 1;
  const ctx = {
    canvas,
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'top',
    imageSmoothingEnabled: false,
    save() { stack.push({ fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha, tx, ty, sy }); },
    restore() {
      const s = stack.pop();
      if (!s) return;
      ctx.fillStyle = s.fillStyle;
      ctx.globalAlpha = s.globalAlpha;
      tx = s.tx;
      ty = s.ty;
      sy = s.sy;
    },
    beginPath() {},
    rect() {},
    clip() {},
    translate(dx, dy) { tx += dx; ty += dy; },
    scale(_sx, dsy) { sy *= dsy; },
    rotate() {},
    arc() {},
    roundRect() {},
    fill() {},
    stroke() {},
    strokeRect() {},
    fillText() {},
    fillRect(x, y, fw, fh) {
      const [r, g, b] = parseCssRgb(ctx.fillStyle);
      const x0 = Math.max(0, Math.round(tx + x));
      const y0 = Math.max(0, Math.round(ty + y));
      const x1 = Math.min(w, x0 + Math.round(fw));
      const y1 = Math.min(h, y0 + Math.round(fh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          fb.set([r, g, b, 255], (yy * w + xx) * 4);
        }
      }
    },
    drawImage(img, dx = 0, dy = 0) {
      if (!img?.px || !img.width || !img.height) return;
      for (let sr = 0; sr < img.height; sr += 1) {
        const dstY = sy < 0 ? Math.round(ty - 1 - (dy + sr)) : Math.round(ty + dy + sr);
        if (dstY < 0 || dstY >= h) continue;
        for (let sc = 0; sc < img.width; sc += 1) {
          const dstX = Math.round(tx + dx + sc);
          if (dstX < 0 || dstX >= w) continue;
          const si = (sr * img.width + sc) * 4;
          const di = (dstY * w + dstX) * 4;
          fb[di] = img.px[si];
          fb[di + 1] = img.px[si + 1];
          fb[di + 2] = img.px[si + 2];
          fb[di + 3] = 255;
        }
      }
    },
    getImageData(x, y, cw, ch) {
      const width = Math.max(1, cw | 0);
      const height = Math.max(1, ch | 0);
      const out = new Uint8ClampedArray(width * height * 4);
      for (let yy = 0; yy < height; yy += 1) {
        const row = y + yy;
        if (row < 0 || row >= h) continue;
        const xStart = Math.max(0, x | 0);
        const xEnd = Math.min(w, (x | 0) + width);
        if (xEnd > xStart) {
          out.set(fb.subarray((row * w + xStart) * 4, (row * w + xEnd) * 4), (yy * width + (xStart - (x | 0))) * 4);
        }
      }
      return { width, height, data: out };
    },
    putImageData(img, x, y) {
      for (let yy = 0; yy < img.height; yy += 1) {
        const row = (y | 0) + yy;
        if (row < 0 || row >= h) continue;
        const xStart = Math.max(0, x | 0);
        const xEnd = Math.min(w, (x | 0) + img.width);
        if (xEnd > xStart) {
          const srcOff = (yy * img.width + (xStart - (x | 0))) * 4;
          fb.set(img.data.subarray(srcOff, srcOff + (xEnd - xStart) * 4), (row * w + xStart) * 4);
        }
      }
    },
    createImageData(cw, ch) {
      const width = Math.max(1, cw | 0);
      const height = Math.max(1, ch | 0);
      return { width, height, data: new Uint8ClampedArray(width * height * 4) };
    },
  };
  const readRgb = (x, y) => [...fb.subarray((y * w + x) * 4, (y * w + x) * 4 + 3)];
  return { ctx, readRgb };
}

function makeSpaceStripImage(src) {
  // Non-black RGB565 pixel [90, 89, 90] (0x5acb, within the shipped IMG_SPACE palette 0x2945..0x5acb)
  const px = new Uint8ClampedArray(240 * 24 * 4);
  for (let i = 0; i < 240 * 24; i += 1) {
    px.set([90, 89, 90, 255], i * 4);
  }
  return { __src: src, width: 240, height: 24, px };
}

const EXPECTED_STRIP_RGB = Object.freeze({
  95: [24, 28, 24],
  135: [41, 44, 41],
  175: [57, 56, 57],
  215: [66, 69, 66],
  255: [90, 89, 90],
});

const flushAsync = async () => {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

async function createScene5HudHandoffHarness({ startClock = 50000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const { ctx, readRgb } = makeSoftwareContext(canvas);
  const cache = new Map();
  const stripImg = makeSpaceStripImage(spaceImgMeta.src);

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
      let img;
      if (key.endsWith(spaceImgMeta.src) || key.includes(spaceImgMeta.id)) {
        img = stripImg;
      } else {
        const { width, height } = resolveDims(key);
        img = { __src: key, width, height, px: new Uint8ClampedArray(width * height * 4) };
      }
      const p = Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const roomDrawUILog = [];
  const miniHudLog = [];

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const realRenderRoom = rop2.renderRoom.bind(rop2);
  rop2.renderRoom = async (opts) => {
    const out = await realRenderRoom(opts);
    if (out?.drawUI && !out.drawUI.skipped) {
      roomDrawUILog.push({
        alpha255: out.drawUI.alpha255,
        spaceFrm: out.drawUI.spaceFrm,
        topPixel: readRgb(2, 34),
        bottomPixel: readRgb(2, 365),
      });
    }
    return out;
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();

  const fnNames = [
    'rop2WorldCameraState',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2ResetWorldNav',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2PublishWorldGate',
    'rop2PublishNavCursor',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'rop2DrainWorldDispatch',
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
    Boolean,
    Array,
    Object,
    Map,
    Set,
    JSON,
    Promise,
    Uint8Array,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer,
    rop2,
    rop2Hud: ROP2_HUD_DESCRIPTOR,
    isPointInRoP2Zone,
    ROP2_EDGE_NONE,
    ROP2_TRIGGER_OK,
    ROP2_TRIGGER_ENTRY,
    ROP2_EVENT_NONE,
    rop2SceneBackdropId,
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    hitTestRoP2,
    spriteResourceNames,
    rop2SpriteDefCache: new Map(),
    rop2WorldAni: null,
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkPending: null,
    rop2WorldPendingDispatch: null,
    rop2WorldOkSeq: 0,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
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
      const audit = realPaintRoP2Minigame(paintCtx, plan, art);
      const hud = plan.draws.find((d) => d.op === 'hud');
      miniHudLog.push({
        slice: sandbox.rop2Mini?.slices ?? 0,
        iconsAlpha: hud && !hud.skipped ? hud.icons.map((i) => i.alpha255) : [],
        topPixel: readRgb(2, 34),
        bottomPixel: readRgb(2, 365),
      });
      return audit;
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
    rop2QmPublish: () => {},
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
    paintRoP2RoomTimerHud: () => {},
    publishRoP2BandAudit: () => {},
    rop2MovieSkipArm: async () => 'start-skip',
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {},
    rop2ReplayLatchedWorldOk: () => {},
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
    sandbox,
    keyLatch,
    roomDrawUILog,
    miniHudLog,
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await flushAsync();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S04-01 ELF words: Cursor_doingOkKey @0x30dd4, GameFrame_Render @0x45850, GameFrame_drawUI @0x42b0c, MiniGame_Render @0x68620', requiresNative, () => {
  const BIN = fs.readFileSync(ELF_PATH);
  // Cursor_drawCursor @0x30eb8 calls Cursor_doingOkKey @0x30dd4 at 0x31124 and 0x31170
  assert.equal(branchTarget(BIN, 0x31124), 0x30dd4, '0x31124: bl Cursor_doingOkKey');
  assert.equal(branchTarget(BIN, 0x31170), 0x30dd4, '0x31170: bl Cursor_doingOkKey');
  // Cursor_doingOkKey @0x30dd4 writes _iSpaceFrm = 4 on accepted EventMgr_OnEventMsgOkKey (@0x3f9e8)
  assert.equal(branchTarget(BIN, 0x30e1c), 0x3f9e8, '0x30e1c: bl EventMgr_OnEventMsgOkKey');
  assert.equal(readElfWord(BIN, 0x30e20), 0xe3500000, '0x30e20: cmp r0, #0');
  assert.equal(readElfWord(BIN, 0x30e2c), 0xe3a02004, '0x30e2c: mov r2, #4');
  assert.equal(readElfWord(BIN, 0x30e34), 0xe5c32000, '0x30e34: strb r2, [r3] (_iSpaceFrm := 4)');
  // GameFrame_Render @0x45850 runs Map_drawMap @0x45858 immediately followed by GameFrame_drawUI @0x4585c
  assert.equal(branchTarget(BIN, 0x45858), 0x5f0a8, '0x45858: bl Map_drawMap');
  assert.equal(branchTarget(BIN, 0x4585c), 0x42b0c, '0x4585c: bl GameFrame_drawUI');
  // GameFrame_drawUI @0x42b0c computes (-40 * frm - 1) & 0xff and immediately decrements positive signed frm
  assert.equal(readElfWord(BIN, 0x42b84), 0xe3e02027, '0x42b84: mvn r2, #0x27 (-40)');
  assert.equal(readElfWord(BIN, 0x42ba0), 0xe5d93000, '0x42ba0: ldrb r3, [sb] (top strip read)');
  assert.equal(readElfWord(BIN, 0x42c14), 0xe5d93000, '0x42c14: ldrb r3, [sb] (bottom strip read)');
  assert.equal(readElfWord(BIN, 0x42c80), 0xe5d93000, '0x42c80: ldrb r3, [sb]');
  assert.equal(readElfWord(BIN, 0x42c8c), 0xc2433001, '0x42c8c: subgt r3, r3, #1');
  assert.equal(readElfWord(BIN, 0x42c90), 0xc5c93000, '0x42c90: strbgt r3, [sb]');
  // MiniGame_Render @0x68620 calls GameFrame_drawUI @0x42b0c at 0x686f0
  assert.equal(branchTarget(BIN, 0x686f0), 0x42b0c, '0x686f0: bl GameFrame_drawUI');
});

test('S04-01 shipped Scene 5 lock zone 8 -> keypad slot 2: room OK paints alpha 95 and minigame HUD strips run 135, 175, 215, 255', async (tCtx) => {
  tCtx.after(() => restoreRoP2DefaultFrameSliceMs());
  setRoP2FrameSliceMs(50);

  // Verify shipped Scene 5 data: zone 8 at (99,42) 14x14 -> fn 14 (pan + text 88 + op20 [2,1]), IMG_MB_01 174x206
  const scene5 = scenario.byScene.get(5);
  const chunk14 = scene5.functions.chunks.find((c) => c.id === 14);
  const fn14Ins = decodeRoP2Function(chunk14.hex, { mapId: 5, chunkId: 14 });
  assert.equal(fn14Ins[0].opcode, 2, 'fn 14 opens with camera pan');
  assert.deepEqual([...fn14Ins[0].operands], [0x67, 0x00, 0x30, 0x00, 0x02], 'pan to (103, 48) speed 2');
  assert.equal(fn14Ins[1].opcode, 43, 'fn 14 shows dialogue text 88');
  assert.equal(fn14Ins[2].opcode, 20, 'fn 14 byte 9 launches minigame');
  assert.deepEqual([...fn14Ins[2].operands], [2, 1], 'slot 2 (Digi keypad), IMG_MB_01');
  const imb01Rec = manifestJson.records.find((r) => r.name === 'imb/IMG_MB_01');
  const imb01Img = manifestJson.images.find((i) => i.id === imb01Rec.imageIds[0]);
  assert.deepEqual({ w: imb01Img.width, h: imb01Img.height }, { w: 174, h: 206 },
    'IMG_MB_01 at centre covers y 97..302 and leaves IMG_SPACE strips at y 26..49 and y 350..373 uncovered');

  const h = await createScene5HudHandoffHarness({ startClock: 50000 });
  let t = 50000;
  h.rop2.enterScene(5);
  await h.rop2.renderRoom({ gameFrame: true, ptone: false });
  h.sandbox.rop2PrevWait = h.rop2.session.wait;
  await h.pumpAt(t);

  // Drain Scene 5 opening event to idle GameFrame
  let guard = 0;
  while ((h.rop2.session.wait !== null || (h.rop2.session.funcQueue?.length ?? 0) > 0) && guard++ < 300) {
    if (h.rop2.session.wait === 'dialogue' || h.rop2.session.wait === 'popup') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.rop2.session.wait, null, 'Scene 5 settled to idle');
  assert.equal(getSwitchEvent(h.rop2.session.game, 73), 0, 'switch 73 is unsolved');

  // Position ordinary inspect cursor (type 0) on lock zone 8 (99..112, 42..55) and press OK via real rop2IdlePressOk
  h.sandbox.rop2ResetWorldNav();
  h.rop2.session.setRoomCursor(105, 48);
  assert.equal(h.rop2.roomCursorVisual().type, 0, 'ordinary inspect cursor (type 0)');
  h.roomDrawUILog.length = 0;
  const pressVerdict = await h.sandbox.rop2IdlePressOk();
  assert.equal(pressVerdict, 'world:press:hotspot:key-ok:8', 'rop2IdlePressOk latches zone 8 hotspot OK');

  // Pump through cursor OK motion, confirming GameFrame_Render (rop2RunWorldOkDone), pan, dialogue 88, and op20 [2,1]
  guard = 0;
  while (h.rop2.session.wait !== 'minigame' && guard++ < 300) {
    if (h.rop2.session.wait === 'dialogue' || h.rop2.session.wait === 'popup') {
      rop2SetTouchPoint(h.keyLatch, 120, 200);
    }
    t += 50;
    await h.pumpAt(t);
  }
  assert.equal(h.rop2.session.wait, 'minigame', 'reached keypad minigame wait without returning to idle GameFrame');
  assert.equal(h.rop2.session.pendingRequest?.slot, 2);

  // Confirming room OK frame drew alpha 95 (and no EventMgr frame drew GameFrame_drawUI afterwards)
  const confirmingDraws = h.roomDrawUILog.filter((d) => d.alpha255 === 95);
  assert.ok(confirmingDraws.length >= 1, 'confirming GameFrame_Render painted IMG_SPACE at alpha 95');
  assert.deepEqual(confirmingDraws[0].topPixel, EXPECTED_STRIP_RGB[95], 'confirming room top strip RGB565 alpha 95');
  assert.deepEqual(confirmingDraws[0].bottomPixel, EXPECTED_STRIP_RGB[95], 'confirming room bottom strip RGB565 alpha 95');
  assert.equal(h.roomDrawUILog[h.roomDrawUILog.length - 1].alpha255, 95,
    'no intervening GameFrame_drawUI ran during EventMgr pan/dialogue');
  assert.equal(h.miniHudLog.length, 0, 'minigame has not rendered before loadWhat-6 callback');

  // First minigame callback (loadWhat-6): settles room-OK decrement (4->3), paints 135, steps (3->2)
  t += 50;
  await h.pumpAt(t);
  assert.equal(h.miniHudLog.length, 1, 'first minigame frame painted');
  assert.deepEqual(h.miniHudLog[0].iconsAlpha, [135, 135], 'first minigame frame paints alpha 135, never repeating 95');
  assert.deepEqual(h.miniHudLog[0].topPixel, EXPECTED_STRIP_RGB[135], 'minigame frame 0 visible top strip RGB565 at alpha 135');
  assert.deepEqual(h.miniHudLog[0].bottomPixel, EXPECTED_STRIP_RGB[135], 'minigame frame 0 visible bottom strip RGB565 at alpha 135');
  assert.equal(h.rop2.spaceFlashFrames(), 2, 'first minigame frame stored _iSpaceFrm = 2 after painting 3');

  // Unscheduled browser rAF repaint on the same minigame slice retains 135 without consuming another step
  h.sandbox.paintRoP2MiniFrame();
  assert.equal(h.miniHudLog.length, 2);
  assert.deepEqual(h.miniHudLog[1].iconsAlpha, [135, 135], 'same-slice repaint retains alpha 135');
  assert.equal(h.rop2.spaceFlashFrames(), 2, 'same-slice repaint does not decrement _iSpaceFrm');

  // Next three minigame frames run 175, 215, 255
  const miniSliceAlphas = [h.miniHudLog[0].iconsAlpha[0]];
  for (let i = 0; i < 3; i += 1) {
    const before = h.miniHudLog.length;
    t += 50;
    await h.pumpAt(t);
    assert.ok(h.miniHudLog.length > before, `minigame frame ${i + 1} painted`);
    const entry = h.miniHudLog[h.miniHudLog.length - 1];
    assert.equal(entry.iconsAlpha[0], entry.iconsAlpha[1]);
    miniSliceAlphas.push(entry.iconsAlpha[0]);
    assert.deepEqual(entry.topPixel, EXPECTED_STRIP_RGB[entry.iconsAlpha[0]], `minigame frame ${i + 1} top strip RGB565`);
    assert.deepEqual(entry.bottomPixel, EXPECTED_STRIP_RGB[entry.iconsAlpha[0]], `minigame frame ${i + 1} bottom strip RGB565`);
  }
  assert.deepEqual(miniSliceAlphas, [135, 175, 215, 255], 'minigame strip sequence is 135, 175, 215, 255');
  assert.equal(h.rop2.spaceFlashFrames(), 0, '_iSpaceFrm reaches 0');
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined);
});
