// Consolidated unit suite (9 source files): tests/unit/rop2/rop2-slices-s01-12-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent, setSwitchEvent } from '../../../src/game/state.js';
import { createRoP2Boot, rop2DialoguePageView } from '../../../src/packs/rop2/core/boot.js';
import { getRoP2FrameSliceMs, installRoP2DefaultFrameRate, restoreRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs } from '../../../src/packs/rop2/core/cadence.js';
import { applyPointer, createMiniGame, disposeMiniGame, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH, miniKeyProcClearsLatch, POPUP as ROP2_MG_POPUP, SLOT_ART as ROP2_MG_SLOT_ART, stepMiniGame, SUC_SWITCH as ROP2_MG_SUC_SWITCH } from '../../../src/packs/rop2/core/minigames/index.js';
import { backgroundName, decodeRoP2Function, decodeRoP2FunctionBytes, loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { rop2SkyIgnoresHash } from '../../../src/packs/rop2/core/sky.js';
import { getSwitchSelect } from '../../../src/packs/rop2/core/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { describeRoP2MenuDraw } from '../../../src/packs/rop2/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame as realPaintRoP2Minigame, validateRoP2MinigameArt } from '../../../src/packs/rop2/render/minigame.js';
import { describeRoP2SelectDraw, rop2SelectGeometryFromTexts, rop2SelectTimerValue } from '../../../src/packs/rop2/render/select.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { rop2TextBoxWrapWidth } from '../../../src/packs/rop2/render/text.js';
import { rop2DrawWalk, rop2OpenTextBox, rop2TextBoxDrawPlan } from '../../../src/packs/rop2/render/textbox.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/ui/host/acquisition.js';
import { createRoP2SelectAdapter } from '../../../src/packs/rop2/ui/host/select.js';
import { createRoP2KeyLatch, rop2MiniGameProcessFrame, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { ROP2_KEY, ROP2_NOKEY, rop2KeyIntent, rop2NativeKeyForBrowserKey } from '../../../src/packs/rop2/ui/keys.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/ui/menu.js';
import { isPointInRoP2Zone, ROP2_HUD_DESCRIPTOR } from '../../../src/render/native-hud.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { APP_SRC, extractFunction, extractRoP2KeydownListener, extractSeamMethods } from '../../helpers/rop2-host-test-harness.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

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

// --- tests/rop2-s01-01-dialogue-pen-leak.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-01-dialogue-pen-leak", async () => {
/** S01-01 (round 4, reproduce-original): Dialogue colour escapes do not reset
 *  the shared HF pen, leaking to later unpainted menus (e.g. data management).
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_drawTextFrame @0x3c830: 0x3c878-0x3c87c sets white (mvn r0, #0xff000000;
 *     bl #0x52c50 HF_SetColor) BEFORE calling HF_DrawTextAnchorH2 at 0x3c98c;
 *     the return path 0x3c990-0x3c9c8 has no later colour reset.
 *   - HF_GetColorBy @0x52a78: converts CTT escape RGB and writes _fontColor at
 *     0xa18ac. Shipped '}' maps to RGB(198,159,89), RGB565 0xc4eb (#c69f59).
 *   - GameFrame_drawUIBack @0x44424: 0x444d0-0x444d8 returns before HF_SetColor
 *     when the selected actor is the hero. Idle room frames preserve the pen.
 *   - NetMenu_drawBox @0x6abb8: 0x6ac4c calls HF_DrawTextAnchorH2 directly with
 *     NO HF_SetColor before or after, inheriting whatever global HF pen is active.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  if ((instr & 0x0f000000) === 0x0b000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

test('S01-01 native words: EventMgr_drawTextFrame @0x3c830 has no post-draw HF_SetColor and NetMenu_drawBox @0x6abb8 inherits pen', () => {
  // EventMgr_drawTextFrame sets white before draw
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x3c878)), 0xe3e004ff, 'mvn r0, #0xff000000 @0x3c878');
  assert.equal(branchTarget(BIN, 0x3c87c), 0x52c50, 'bl HF_SetColor @0x3c87c');
  // HF_DrawTextAnchorH2 @0x3c98c
  assert.equal(branchTarget(BIN, 0x3c98c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x3c98c');
  // Return path 0x3c990-0x3c9c8 has no HF_SetColor (0x52c50) calls
  for (let va = 0x3c990; va <= 0x3c9c8; va += 4) {
    const target = branchTarget(BIN, va);
    assert.notEqual(target, 0x52c50, `unexpected HF_SetColor at 0x${va.toString(16)}`);
  }
  // NetMenu_drawBox @0x6abb8 draws text directly without HF_SetColor
  assert.equal(branchTarget(BIN, 0x6ac4c), 0x55188, 'bl HF_DrawTextAnchorH2 @0x6ac4c in NetMenu_drawBox');
});

test('S01-01 unit: rop2DrawWalk and rop2TextBoxDrawPlan propagate final HF pen color from escapes', () => {
  // Shipped scene 3 function 5 string: '}잠긴 철문이다.' (gold door line, no trailing &)
  const goldDoor = '}잠긴 철문이다.';
  const walkGold = rop2DrawWalk(goldDoor, { width: 220, pauseSkip: Infinity });
  assert.equal(walkGold.color, '#c69f59', 'rop2DrawWalk color is gold');
  assert.equal(walkGold.penColor, '#c69f59', 'rop2DrawWalk penColor is gold');

  // Trailing reset '&' resets to white
  const walkReset = rop2DrawWalk(goldDoor + '&', { width: 220, pauseSkip: Infinity });
  assert.equal(walkReset.color, '#ffffff', 'trailing & resets walk color to white');
  assert.equal(walkReset.penColor, '#ffffff', 'trailing & resets walk penColor to white');

  // Draw plan propagates penColor
  const tb = rop2OpenTextBox({ raw: goldDoor, width: 220, maxLines: 3 });
  tb.cursor = tb.total;
  const plan = rop2TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
  assert.equal(plan.color, '#c69f59', 'plan color is gold');
  assert.equal(plan.penColor, '#c69f59', 'plan penColor is gold');
});

test('S01-01 boot unit: paintDialogue returns penColor from textbox plan', async () => {
  const dummyCtx = {
    save() {}, restore() {}, fillRect() {}, clearRect() {},
    beginPath() {}, stroke() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, closePath() {},
    drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    measureText: () => ({ width: 10 }),
  };
  const renderer = {
    canvas: { width: 240, height: 400 },
    ctx: dummyCtx,
    worldCtx: dummyCtx,
    uiCtx: dummyCtx,
    bgCtx: dummyCtx,
    present: () => true,
    dirty: () => {},
    loadImage: async () => ({ width: 8, height: 8 }),
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => {
      const p = path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, ''));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });

  const painted = boot.paintDialogue('}잠긴 철문이다.');
  assert.equal(painted.penColor, '#c69f59', 'paintDialogue returns gold penColor');
});

test('S01-01 host production route: dialogue gold escape updates rop2HfPen and is inherited by unpainted NetMenu state 4', () => withStrictOriginalRoP2(async () => {
  const hfPen = { color: '#ffffff' };
  const dialogueText = '}잠긴 철문이다.';

  const scope = {
    rop2: {
      paintingEnteredEventBeforeMenu: false,
      menuLoading: false,
      session: {
        snapshot: () => ({
          wait: 'dialogue',
          dialogue: { rawText: dialogueText },
          error: false,
          queue: [],
          mapId: 3,
        }),
      },
      renderRoom: async () => ({ spritesDrawn: 0, partsDrawn: 0, actorBadge: false, title: null }),
      ensureDialogueArt: async () => {},
      paintDialogue: () => ({ drawn: 8, penColor: '#c69f59' }),
    },
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2HfPen: hfPen,
    rop2Host: null,
    canvas: { dataset: {} },
    syncRoP2DialoguePaging: () => {},
    rop2DialoguePaging: { pageIndex: 0 },
    publishRoP2BandAudit: () => {},
    paintRoP2Overlays: () => {},
    rop2GameStarted: true,
    rop2Mini: null,
  };

  const fnSrc = extractFunction(APP_SRC, 'rop2RepaintNow');
  const repaint = new Function(...Object.keys(scope), `${fnSrc}; return rop2RepaintNow;`)(...Object.values(scope));

  // 1. Repaint dialogue line with '}' escape
  await repaint();
  assert.equal(hfPen.color, '#c69f59', 'host rop2HfPen.color retains gold pen from dialogue colour escape');

  // 2. Open menu, switch to Options tab, key UP to row 7, key OK to enter NetMenu state 4 without render
  const menu = createRoP2NativeMenu({
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });
  menu.syncExternal({ inGame: true });
  menu.open(4); // Options tab
  menu.key('up'); // row 7
  menu.key('OK'); // enters NetMenu state 4

  const snap = menu.snapshot();
  assert.ok(snap.netmanage, 'NetMenu data-management opened');
  assert.equal(snap.netmanage.fontColor, '#c69f59', 'NetMenu state 4 inherits gold pen from dialogue');
  assert.equal(menu.netManagePaintPen(), '#c69f59', 'NetMenu paint pen is gold (#c69f59)');

  const draw = describeRoP2MenuDraw(snap, { inventory: [] }, content);
  const label = draw.draws.find((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(label, 'found data management body label');
  assert.equal(label.color, '#c69f59', 'data management body label emitted in gold (#c69f59)');
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-02-op20-parse-frame-handoff.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-02-op20-parse-frame-handoff", async () => {
/** S01-02 — Opcode 20 parks for its parse frame so EventMgr_Render draws the
 *  final event frame (including focusLine cell 3 in Scene 92 F0 / Scene 118 F0)
 *  before the next EventMgr_tickEvent callback loads the minigame and resets
 *  the event.
 *
 *  Native rules in libroomofprey2.arm32:
 *   - EventMgr_onFunctions @0x3e9c0 (jump table @0x3e9f0, case 20 @0x3ea40 ->
 *     @0x3ec94-@0x3ecac): stores opcode 0x14 at [ev+8] (@0x3e9dc), copies the
 *     two operands via Token_get(..., &ev[0xe], 2) (@0x3eca4), and executes
 *     `mov r0, #0; b 0x3eb5c` (@0x3eca8-@0x3ecac). It neither calls
 *     MiniGame_LoadMiniGame nor clears the queue, and bypasses the @0x3eb4c
 *     skip-byte epilogue so op20 always parks for its parse frame.
 *   - EventMgr_tickEvent @0x3fa04: on the parse callback, EventMgr_tick
 *     (@0x3fa90 -> @0x3f868) returns 1 and `cmp r0, #0; bne 0x3fa44`
 *     (@0x3fa94-@0x3fa98) returns busy=1. Only on the NEXT callback does the
 *     head check `ldrsb r3, [r5, #8]; cmp r3, #0x14; beq 0x3fa6c`
 *     (@0x3fa24-@0x3fa2c) invoke `MiniGame_LoadMiniGame((s8)ev[0xe], (s8)ev[0xf])`
 *     (@0x3fa6c-@0x3fa74 -> @0x67ce0) and `EventMgr_initTemp` (@0x3fa78 ->
 *     @0x3bcbc), then return 0 (@0x3fa7c-@0x3fa80).
 *   - EventMgr_Render @0x3fb08: on the parse callback tickEvent returns 1, so
 *     `cmp r0, #0; beq 0x3fc98` (@0x3fb60-@0x3fb64) does NOT exit — when not
 *     skipping, Map_drawMap (@0x3fbb8) and EventMgr_drawFocusLine (@0x3fc24-
 *     @0x3fc2c -> @0x3fd8c -> @0x3bb84: SP_drawSprite @0x3bbe0 then +1 store
 *     to [ev+0x4a0] @0x3bbe4-@0x3bbe8) draw the final event frame. On the next
 *     callback tickEvent returns 0 and @0x3fb64 exits without drawing, keeping
 *     that parse frame's framebuffer until LoadFrame(6) mounts the minigame.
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
const spritesJson = JSON.parse(fs.readFileSync(path.join(assetsDir, 'sprites.json'), 'utf8'));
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

function makeFakeContext(canvas, drawLog = []) {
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
    fill() { drawLog.push({ op: 'fill' }); },
    fillRect(x, y, w, h) { drawLog.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { drawLog.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(_img, ...rest) { drawLog.push({ op: 'drawImage', args: rest }); },
    fillText(text, x, y) { drawLog.push({ op: 'fillText', text, x, y }); },
    putImageData(_img, x, y) { drawLog.push({ op: 'putImageData', x, y }); },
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

async function createHostHarness({ startClock = 40000 } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const drawLog = [];
  const ctx = makeFakeContext(canvas, drawLog);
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
      const img = { width, height, px: new Uint8ClampedArray(width * height * 4) };
      const p = Promise.resolve(img);
      cache.set(key, p);
      return p;
    },
  };

  const rop2 = await createRoP2Boot({
    renderer,
    href: 'http://127.0.0.1/?game=2',
    fetchJson: async (rel) => JSON.parse(fs.readFileSync(path.join(assetsDir, rel), 'utf8')),
  });

  const roomRenders = [];
  let roomTicks = 0;
  let overlayPaints = 0;
  const realRenderRoom = rop2.renderRoom.bind(rop2);
  const realAdvanceRoomTick = rop2.advanceRoomTick.bind(rop2);
  rop2.renderRoom = async (...args) => {
    const res = await realRenderRoom(...args);
    roomRenders.push({
      wait: rop2.session.wait,
      gameFrameCount: rop2.session.gameFrameCount,
      drawUI: res?.drawUI ? { ...res.drawUI } : null,
      hudBand: res?.hudBand ? { ...res.hudBand } : null,
      focus: res?.focus ? { ...res.focus } : null,
      focusState: { ...rop2.session.focusLine },
    });
    return res;
  };
  rop2.advanceRoomTick = (...args) => {
    roomTicks += 1;
    return realAdvanceRoomTick(...args);
  };

  let clock = startClock;
  const keyLatch = createRoP2KeyLatch();
  const miniFrames = [];

  const fnNames = [
    'rop2DialogueKey',
    'syncRoP2DialoguePaging',
    'rop2AdvanceDialogueTap',
    'rop2GameFrameOwnsKeys',
    'rop2MovieSkipArm',
    'rop2EventOwnsTouch',
    'rop2EventTouchFrame',
    'rop2EventTouchFrameHead',
    'routeRoP2LogicalTap',
    'rop2PollRoomTimerAfterInput',
    'mountRoP2Minigame',
    'publishRoP2MiniState',
    'ensureRoP2MiniArt',
    'rop2MiniStep',
    'resolveRoP2Minigame',
    'paintRoP2MiniFrame',
    'renderRoP2MenuFrame',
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
  const keydownSrc = extractRoP2KeydownListener(appSrc);

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    String,
    JSON,
    Promise,
    Set,
    Uint8Array,
    document: { getElementById: () => null },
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
    ROP2_NOKEY,
    ROP2_KEY,
    ROP2_GF_DEFERRED_KEYS: new Set([ROP2_KEY.CLR, 0x30, 0x31, 0x33, ROP2_KEY.STAR, 0x37, 0x39]),
    rop2NativeKeyForBrowserKey,
    rop2KeyIntent,
    rop2SkyIgnoresHash,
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
      miniFrames.push({
        gameFrameCount: rop2.session.gameFrameCount,
        popup: plan.popup,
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
    ensureRoP2MenuArt: async () => ({}),
    ROP2_MENU_BOTTOM: { eraseBottom: { x: 0, y: 364, w: 240, h: 36 } },
    syncRoP2MenuChrome: () => {},
    rop2MenuSaveRunner: null,
    rop2MenuLastResolvedCell: null,
    rop2TimerArt: null,
    rop2GameStarted: true,
    rop2AppHidden: false,
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    isEditableKeyTarget: () => false,
    rop2WorldSaveModalInput: () => false,
    rop2DeferInput: () => {},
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
    rop2WorldNav: { mapId: 92, cursor: { x: 120, y: 120, type: 0 }, camera: { x: 0, y: 0 }, hover: null, view: { showY: 36 } },
    rop2WorldNavPublished: '92:120:120:0:0',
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
      audio: { handle: () => {}, noteGesture: () => {} },
      title: { status: () => ({ mounted: false, phase: 'menu' }), tick: () => {}, paint: () => {}, paintMenuFrameBack: () => false },
      select: { tick: () => {}, paint: () => {}, invalidate: () => {}, handlePointer: () => 'none', handleKey: () => 'none' },
      acquisition: {
        tick: () => {},
        paint: () => {},
        handleKey: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
        handlePointer: () => {
          rop2.session.dismissPopup();
          return 'dismiss';
        },
      },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame: () => {} },
    },
    paintRoP2Overlays: () => { overlayPaints += 1; },
    publishRoP2BandAudit: () => {},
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
  vm.runInContext(`${fnNames.map((n) => decls.get(n)).join('\n\n')}\n\nglobalThis.rop2OnKeydown = ${keydownSrc};`, sandbox);

  return {
    rop2,
    session: rop2.session,
    sandbox,
    keyLatch,
    roomRenders,
    drawLog,
    miniFrames,
    realAdvanceRoomTick,
    getRoomTicks: () => roomTicks,
    resetRoomTicks: () => { roomTicks = 0; },
    getOverlayPaints: () => overlayPaints,
    resetOverlayPaints: () => { overlayPaints = 0; },
    pressKey: async (key) => {
      const event = { key, target: null, preventDefault() {}, stopPropagation() {} };
      sandbox.rop2OnKeydown(event);
      await flushAsync();
    },
    pumpAt: async (ms) => {
      clock = ms;
      sandbox.rop2Pump();
      await sandbox.rop2RepaintChain;
      await flushAsync();
    },
  };
}

test('S01-02 ELF words: EventMgr_onFunctions case 20 (@0x3ec94) parks for one EventMgr_Render frame before EventMgr_tickEvent (@0x3fa24/@0x3fa6c) loads the minigame', () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  // EventMgr_onFunctions @0x3e9c0 -> jump table @0x3e9f0 entry 20 (@0x3ea40 -> @0x3ec94-@0x3ecac):
  assert.equal(u32(0x3e9dc), 0xe5c30008, '0x3e9dc: strb r0, [r3, #8] stores opcode 0x14');
  assert.equal(u32(0x3ea40), 0xea000093, '0x3ea40: b 0x3ec94 (opcode 20 branch entry)');
  assert.equal(u32(0x3eca4), 0xeb005e3b, '0x3eca4: bl Token_get copies 2 operand bytes into ev+0xe..0xf');
  assert.equal(u32(0x3eca8), 0xe3a00000, '0x3eca8: mov r0, #0');
  assert.equal(u32(0x3ecac), 0xeaffffaa, '0x3ecac: b 0x3eb5c (returns 0 directly, parking op20 even under skip)');

  // EventMgr_tickEvent @0x3fa04: parse callback returns busy=1 (@0x3fa90-@0x3fa98);
  // NEXT callback takes the op20 arm (@0x3fa24-@0x3fa2c -> @0x3fa6c-@0x3fa80):
  assert.equal(u32(0x3fa24), 0xe1d530d8, '0x3fa24: ldrsb r3, [r5, #8]');
  assert.equal(u32(0x3fa28), 0xe3530014, '0x3fa28: cmp r3, #0x14');
  assert.equal(u32(0x3fa2c), 0x0a00000e, '0x3fa2c: beq 0x3fa6c');
  assert.equal(u32(0x3fa6c), 0xe1d500de, '0x3fa6c: ldrsb r0, [r5, #0xe]');
  assert.equal(u32(0x3fa70), 0xe1d510df, '0x3fa70: ldrsb r1, [r5, #0xf]');
  assert.equal(u32(0x3fa74), 0xeb00a099, '0x3fa74: bl MiniGame_LoadMiniGame (@0x67ce0)');
  assert.equal(u32(0x3fa78), 0xebfff08f, '0x3fa78: bl EventMgr_initTemp (@0x3bcbc)');
  assert.equal(u32(0x3fa7c), 0xe3a00000, '0x3fa7c: mov r0, #0');
  assert.equal(u32(0x3fa80), 0xe8bd8070, '0x3fa80: pop {r4, r5, r6, pc}');
  assert.equal(u32(0x3fa90), 0xebffff74, '0x3fa90: bl EventMgr_tick (@0x3f868)');
  assert.equal(u32(0x3fa94), 0xe3500000, '0x3fa94: cmp r0, #0');
  assert.equal(u32(0x3fa98), 0x1affffe9, '0x3fa98: bne 0x3fa44 (returns busy=1 on op20 parse callback)');

  // EventMgr_Render @0x3fb08 & EventMgr_drawFocusLine @0x3bb84:
  assert.equal(u32(0x3fb5c), 0xebffffa8, '0x3fb5c: bl EventMgr_tickEvent (@0x3fa04)');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(u32(0x3fb64), 0x0a00004b, '0x3fb64: beq 0x3fc98 (exits on r0==0 handoff, draws on r0==1 parse frame)');
  assert.equal(u32(0x3fb6c), 0xe5d63017, '0x3fb6c: ldrb r3, [r6, #0x17] (_bSkipEvent)');
  assert.equal(u32(0x3fb70), 0xe3530000, '0x3fb70: cmp r3, #0');
  assert.equal(u32(0x3fb74), 0x1a000047, '0x3fb74: bne 0x3fc98 (exits without any room paint while skip is set)');
  assert.equal(u32(0x3fbb8), 0xeb007d3a, '0x3fbb8: bl Map_drawMap (@0x5fc0c)');
  assert.equal(u32(0x3fc24), 0xe5d3345f, '0x3fc24: ldrb r3, [r3, #0x45f] (focusLine active byte)');
  assert.equal(u32(0x3fc2c), 0x1a000056, '0x3fc2c: bne 0x3fd8c');
  assert.equal(u32(0x3fd8c), 0xebffef7c, '0x3fd8c: bl EventMgr_drawFocusLine (@0x3bb84)');
  assert.equal(u32(0x3bbe0), 0xeb00d8f7, '0x3bbe0: bl SP_drawSprite');
  assert.equal(u32(0x3bbe4), 0xe2800001, '0x3bbe4: add r0, r0, #1');
  assert.equal(u32(0x3bbe8), 0xe5c404a0, '0x3bbe8: strb r0, [r4, #0x4a0]');

  // EventMgr_KeyPressed @0x3d29c: '#' (0x23) over non-popup / non-sky event wait sets [ev+0x17] = 1:
  assert.equal(u32(0x3d378), 0xe3550023, '0x3d378: cmp r5, #0x23 (# key)');
  assert.equal(u32(0x3d380), 0xebfff109, '0x3d380: bl EventMgr_isNtPopup (@0x397ac)');
  assert.equal(u32(0x3d38c), 0xe5d634e0, '0x3d38c: ldrb r3, [r6, #0x4e0] (sky active gate)');
  assert.equal(u32(0x3d394), 0x03a03001, '0x3d394: moveq r3, #1');
  assert.equal(u32(0x3d398), 0x05c63017, '0x3d398: strbeq r3, [r6, #0x17] (arms _bSkipEvent)');
});

test('S01-02 shipped Scene 92 F0 & Scene 118 F0 (38 01 3c 05 14 08 ff): production host slice paints all 9 CCTR focus cells [0,1,2,3,4,0,1,2,3], hands off without room repaint on the next callback, and mounts slot 8 on loadWhat-6', async () => {
  setRoP2FrameSliceMs(50);

  // Verify SPR_CCTR cells 2 and 3 have visibly distinct part placements.
  const cctrEntry = (spritesJson.sprites ?? []).find((s) => s.kind === 'definition' && s.name === 's/SPR_CCTR');
  assert.ok(cctrEntry?.payloadHex, 'shipped sprites.json carries s/SPR_CCTR');
  const cctrRec = parseSpriteRecord(Buffer.from(cctrEntry.payloadHex, 'hex'), 's/SPR_CCTR');
  const cell2Parts = cctrRec.actions[0].dirs[0].cells[2].parts.map((p) => `${p.child}@${p.x},${p.y}:${p.param}x${p.p5}`);
  const cell3Parts = cctrRec.actions[0].dirs[0].cells[3].parts.map((p) => `${p.child}@${p.x},${p.y}:${p.param}x${p.p5}`);
  assert.notDeepEqual(cell3Parts, cell2Parts, 's/SPR_CCTR cell 3 has distinct part positions from cell 2');

  for (const [sceneId, expectedSuffixOff] of [[92, 44], [118, 56]]) {
    const f0 = scenario.byScene.get(sceneId).functions.chunks.find((c) => c.id === 0);
    assert.equal(f0.hex.slice(expectedSuffixOff * 2).toLowerCase(), '38013c051408ff', `Scene ${sceneId} F0 ends with 38 01 3c 05 14 08 ff`);
    const insns = decodeRoP2Function(f0.hex, { mapId: sceneId, chunkId: 0 });
    assert.deepEqual(
      insns.slice(-3).map((i) => [i.opcode, Array.from(i.operands)]),
      [[56, [1]], [60, [5]], [20, [8, 255]]],
    );

    const h = await createHostHarness({ startClock: 40000 });
    let t = 40000;
    h.rop2.enterScene(sceneId);
    // Arm a running chapter timer so we also verify MiniGame_LoadMiniGame pauses on handoff, NOT on parse.
    h.session.execute({ id: 0, pc: 0, instructions: [] }, { opcode: 28, operands: Uint8Array.from([5]), offset: 0 });
    assert.equal(h.session.game.timer2.paused, false);

    await h.rop2.renderRoom({ gameFrame: false, ptone: false });
    h.roomRenders.length = 0;
    h.sandbox.rop2PrevWait = h.session.wait;
    await h.pumpAt(t);

    // Step through Scene 92 / 118 F0 until op56[1] activates focusLine and op20[8,255] parks on its parse frame.
    const perCallbackFocusCells = [];
    let guard = 0;
    while (guard++ < 500) {
      if (h.session.focusLine.active && h.session.wait === 'yield' && h.session.focusLine.frame === 4 && h.session.focusLine.drawnFrame === 3 && !h.session.camFx.effOn && !h.session.mapFadeWait) {
        break;
      }
      if (h.session.wait === 'minigame') break;
      if (h.session.wait === 'dialogue' || h.session.wait === 'popup') {
        rop2SetTouchPoint(h.keyLatch, 120, 200);
      }
      const paintHoldBefore = h.rop2.isScenePaintPending?.() === true;
      t += 50;
      await h.pumpAt(t);
      if (!paintHoldBefore && h.session.focusLine.active && h.session.wait !== 'minigame') {
        const latestFocus = h.roomRenders.at(-1)?.focus;
        if (latestFocus?.painted === true) {
          perCallbackFocusCells.push(latestFocus.drawnCell);
        }
      }
    }

    // Parse frame (Frame 8 of CCTR -> shake5 -> op20[8,255]):
    assert.equal(h.session.wait, 'yield', `Scene ${sceneId}: op20 parks on wait='yield' for its parse frame`);
    assert.deepEqual(h.session.snapshot().queue, [0], `Scene ${sceneId}: funcQueue stays parked on parse frame`);
    assert.ok(h.session.gameFrameCount > 0, `Scene ${sceneId}: MainFrame[0] not zeroed on op20 parse frame`);
    assert.equal(h.session.pendingRequest, null, `Scene ${sceneId}: MiniGame_LoadMiniGame has not run on parse frame`);
    assert.equal(h.session.game.timer2.paused, false, `Scene ${sceneId}: chapter timer stays unpaused through op20 parse frame`);
    assert.equal(h.session.focusLine.drawnFrame, 3, `Scene ${sceneId}: parse frame stepped focusLine drawnFrame=3`);
    assert.equal(h.session.focusLine.frame, 4, `Scene ${sceneId}: parse frame advanced [ev+0x4a0] to 4`);
    assert.equal(h.sandbox.rop2Mini, null);
    assert.equal(h.roomRenders.at(-1)?.focus?.drawnCell, 3, `Scene ${sceneId}: final painted room frame before minigame drew SPR_CCTR cell 3`);

    assert.deepEqual(
      perCallbackFocusCells,
      [0, 1, 2, 3, 4, 0, 1, 2, 3],
      `Scene ${sceneId}: host painted all 9 focus cells including final cell 3 on op20 parse frame`,
    );

    const rendersBeforeHandoff = h.roomRenders.length;
    const roomTicksBeforeHandoff = h.getRoomTicks();
    const chapElapsedBeforeHandoff = h.session.game.timer2.elapsedMs;

    // Next callback (Frame 9): EventMgr_tickEvent @0x3fa24/@0x3fa6c loads minigame + initTemp and returns 0.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'minigame', `Scene ${sceneId}: next callback retires to wait='minigame'`);
    assert.equal(h.session.pendingRequest?.slot, 8, `Scene ${sceneId}: pendingRequest.slot === 8`);
    assert.equal(h.session.pendingRequest?.backImgIdx, -1, `Scene ${sceneId}: s8 operand 255 -> -1`);
    assert.deepEqual(h.session.snapshot().queue, [], `Scene ${sceneId}: EventMgr_initTemp Queue_reset cleared funcQueue`);
    assert.equal(h.session.gameFrameCount, 0, `Scene ${sceneId}: EventMgr_initTemp -> initTextBox zeroed MainFrame[0]`);
    assert.equal(h.session.game.timer2.paused, true, `Scene ${sceneId}: MiniGame_LoadMiniGame paused chapter timer`);
    assert.equal(
      h.session.game.timer2.elapsedMs - chapElapsedBeforeHandoff,
      50,
      `Scene ${sceneId}: handoff callback accrued its 50 ms before TimerPause(1) @0x67cf4`,
    );
    assert.equal(h.roomRenders.length, rendersBeforeHandoff, `Scene ${sceneId}: EventMgr_Render @0x3fb64 did not repaint room on handoff`);
    assert.equal(h.getRoomTicks(), roomTicksBeforeHandoff, `Scene ${sceneId}: EventMgr_Render @0x3fb64 did not advance room cells on handoff`);
    assert.equal(h.sandbox.rop2Mini, null, `Scene ${sceneId}: minigame not yet mounted before loadWhat-6 callback`);
    assert.equal(h.miniFrames.length, 0);

    // Following callback (Frame 10): LoadFrame_Process(6) mounts and paints slot 8 at MainFrame[0] === 1.
    t += 50;
    await h.pumpAt(t);
    assert.ok(h.sandbox.rop2Mini, `Scene ${sceneId}: loadWhat-6 callback mounted slot-8 minigame`);
    assert.equal(h.sandbox.rop2Mini.slot, 8);
    assert.equal(h.session.gameFrameCount, 1);
    assert.equal(h.miniFrames.length, 1);
    assert.equal(h.miniFrames[0].gameFrameCount, 1);
  }
});

test('S01-02 skip mode (#): EventMgr_onFunctions @0x3eca8-@0x3ecac parks op20 even when skipping, and EventMgr_tickEvent @0x3fa24/@0x3fa78 clears skip on the next callback', async () => {
  const h = await createHostHarness({ startClock: 90000 });
  h.rop2.enterScene(5);
  while (h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) {
    if (h.session.wait === 'dialogue') h.session.advanceDialogue();
    else if (h.session.wait === 'popup') h.session.dismissPopup();
    else h.session.tick(0);
  }
  // Shipped Scene 5 inspect(8) -> F14: op2[103,0,48,0,2] -> op43[255,88] -> op20[2,1].
  assert.equal(h.session.inspect(8), true);
  h.session.setSkipEvent(true);
  let guard = 0;
  let sawParkedOp20UnderSkip = false;
  while (h.session.wait !== 'minigame' && guard++ < 50) {
    h.session.tick(0);
    const head = h.session.funcQueue[0];
    const lastOp = head?.instructions?.[head.pc - 1]?.opcode;
    if (h.session.wait === 'yield' && lastOp === 20) {
      sawParkedOp20UnderSkip = true;
      assert.equal(h.session.skipping, true, 'op20 parse frame leaves [ev+0x17] set');
      assert.equal(h.session.pendingRequest, null, 'not yet handed off on parse frame');
      break;
    }
  }
  assert.equal(sawParkedOp20UnderSkip, true, 'skip drain stopped on op20 parse-frame yield');

  h.session.tick(0);
  assert.equal(h.session.wait, 'minigame', 'next tickEvent @0x3fa24 services op20 before tickMovie');
  assert.equal(h.session.skipping, false, 'EventMgr_initTemp @0x3bcf8 cleared [ev+0x17]');
  assert.equal(h.session.game.titleBannerStep, -1, 'EventMgr_initTemp @0x3bcf4 restored titleBannerStep = -1');
  assert.equal(h.session.pendingRequest?.slot, 2);
});

test('S01-02 host skip mode (# keydown & right-softkey SKIP tap on Scene 5 inspect(8) -> F14): EventMgr_Render @0x3fb6c-@0x3fb74 suppresses room tick and room repaint on skipped op20 parse frame, keeping preceding idle HUD intact', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped Scene 5 F14 is op2[103,0,48,0,2] -> op43[255,88] -> op20[2,1].
  const f14 = scenario.byScene.get(5).functions.chunks.find((c) => c.id === 14);
  assert.equal(f14.hex.toLowerCase(), '0267003000022bff58140201');
  assert.deepEqual(
    decodeRoP2Function(f14.hex, { mapId: 5, chunkId: 14 }).map((i) => [i.opcode, Array.from(i.operands)]),
    [[2, [103, 0, 48, 0, 2]], [43, [255, 88]], [20, [2, 1]]],
  );

  for (const inputKind of ['keydown-hash', 'softkey-skip']) {
    const h = await createHostHarness({ startClock: 120000 });
    let t = 120000;
    h.rop2.enterScene(5);
    await h.rop2.renderRoom({ gameFrame: false, ptone: false });
    h.sandbox.rop2PrevWait = h.session.wait;
    await h.pumpAt(t);

    // Drain Scene 5 entry through the real host loop until idle GameFrame owns the screen.
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard++ < 400) {
      if (h.session.wait === 'dialogue' || h.session.wait === 'popup') {
        rop2SetTouchPoint(h.keyLatch, 120, 200);
      }
      t += 50;
      await h.pumpAt(t);
    }
    assert.equal(h.session.wait, null, `Scene 5 (${inputKind}): reached idle`);

    // Scroll idle camera to camX=20 (Scene 5 mapW=260, maxCamX=20) and step idle GameFrame
    // slices so the real host loop paints the idle room + idle HUD (GameFrame_Render @0x45850 -> drawUI @0x4585c).
    // When op2[103,0,48,0,2] is later skipped by '#', movieSkip snaps camX 20 -> 0.
    h.rop2.setRoomCamera({ sceneId: 5, x: 20, y: 0 });
    t += 50;
    await h.pumpAt(t);
    t += 50;
    await h.pumpAt(t);
    const idleRender = h.roomRenders.at(-1);
    assert.ok(idleRender, `Scene 5 (${inputKind}): host painted idle GameFrame`);
    assert.notEqual(idleRender.drawUI, null, `Scene 5 (${inputKind}): preceding idle frame drew GameFrame HUD`);
    assert.notEqual(idleRender.hudBand, null, `Scene 5 (${inputKind}): preceding idle frame drew bottom HUD band`);
    assert.ok(h.drawLog.length > 0, `Scene 5 (${inputKind}): canvas holds preceding idle room + HUD raster`);

    // Reset counters so we measure strictly from inspect(8) onward.
    h.roomRenders.length = 0;
    h.resetRoomTicks();
    h.resetOverlayPaints();
    h.drawLog.length = 0;

    // Trigger inspect(8) -> F14 parks on op2[103,0,48,0,2] camera glide (wait='screenFx').
    assert.equal(h.session.inspect(8), true, `Scene 5 (${inputKind}): inspect(8) dispatched F14`);
    assert.equal(h.session.wait, 'screenFx', `Scene 5 (${inputKind}): F14 parked on op2 camera glide`);
    assert.equal(h.session.mapFadeWait, true);

    if (inputKind === 'keydown-hash') {
      // Press '#' via the real extracted app.js keydown listener (EventMgr_KeyPressed @0x3d378-@0x3d398).
      await h.pressKey('#');
      assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, 'key:#:start-skip');
      assert.equal(h.session.skipping, true, 'native KeyPressed 0x23 @0x3d398 armed [ev+0x17] over op2 camera park');
      assert.equal(h.roomRenders.length, 0);
      assert.equal(h.getRoomTicks(), 0);
      assert.equal(h.drawLog.length, 0);
    } else {
      // Tap right softkey SKIP (220, 390) via real routeRoP2LogicalTap (consumed at next frame head @0x3fcb8 -> @0x5bb80).
      h.sandbox.routeRoP2LogicalTap(220, 390);
      assert.equal(h.sandbox.canvas.dataset.rop2SoftkeyTap, '220,390:event:touch-pending');
      assert.equal(h.roomRenders.length, 0);
      assert.equal(h.drawLog.length, 0);
    }

    // Callback 1 (50 ms): skipped op20 parse frame.
    // EventMgr_tickMovie snaps op2 camera -> EventMgr_tick skips op43 -> op20[2,1] parks on wait='yield'
    // with skipping=true and pendingMinigame={slot:2, backImgIdx:1}.
    // Native EventMgr_Render @0x3fb6c-@0x3fb74 exits immediately without any room tick or room repaint.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'yield', `Scene 5 (${inputKind}): skipped op20 parks on wait='yield'`);
    assert.equal(h.session.skipping, true, `Scene 5 (${inputKind}): [ev+0x17] remains set on skipped op20 parse frame`);
    assert.deepEqual(h.session.pendingMinigame, { slot: 2, backImgIdx: 1 });
    assert.equal(h.session.pendingRequest, null, `Scene 5 (${inputKind}): MiniGame_LoadMiniGame not yet called on parse frame`);
    assert.equal(
      h.roomRenders.length,
      0,
      `Scene 5 (${inputKind}): EventMgr_Render @0x3fb6c-@0x3fb74 must produce roomPaints === 0 while pendingMinigame && skipping (preserving preceding idle HUD)`,
    );
    assert.equal(
      h.getRoomTicks(),
      0,
      `Scene 5 (${inputKind}): skipped op20 parse frame must produce roomTicks === 0`,
    );
    assert.equal(h.getOverlayPaints(), 0, `Scene 5 (${inputKind}): rop2PaintFrame must not paint overlays while pendingMinigame && skipping`);
    assert.equal(h.drawLog.length, 0, `Scene 5 (${inputKind}): zero canvas draw ops on skipped op20 parse frame; preceding idle HUD stays intact`);
    assert.deepEqual(h.session.snapshot().pendingMinigame, { slot: 2, backImgIdx: 1 });

    // Direct entry-point guards while pendingMinigame && skipping:
    assert.equal(h.realAdvanceRoomTick(), false, 'boot.advanceRoomTick returns false while pendingMinigame && skipping');
    await h.sandbox.rop2RepaintAfterTap();
    await h.sandbox.rop2RepaintScheduled();
    await h.sandbox.rop2RepaintNow();
    h.sandbox.rop2PaintFrame({ scheduled: true });
    await h.sandbox.renderRoP2MenuFrame();
    assert.equal(h.roomRenders.length, 0, 'all host repaint entry points gated while pendingMinigame && skipping');
    assert.equal(h.getOverlayPaints(), 0);
    assert.equal(h.drawLog.length, 0);

    // Callback 2 (+50 ms): EventMgr_tickEvent @0x3fa24/@0x3fa6c loads minigame + initTemp and returns 0;
    // EventMgr_Render @0x3fb64 exits on r0==0 without painting.
    t += 50;
    await h.pumpAt(t);

    assert.equal(h.session.wait, 'minigame', `Scene 5 (${inputKind}): handoff callback retires to wait='minigame'`);
    assert.equal(h.session.skipping, false, `Scene 5 (${inputKind}): EventMgr_initTemp @0x3bcfc cleared [ev+0x17]`);
    assert.equal(h.session.pendingMinigame, null);
    assert.equal(h.session.snapshot().pendingMinigame, null);
    assert.equal(h.session.pendingRequest?.slot, 2);
    assert.equal(h.session.pendingRequest?.backImgIdx, 1);
    assert.equal(h.session.game.titleBannerStep, -1);
    assert.equal(h.session.gameFrameCount, 0);
    assert.equal(h.roomRenders.length, 0, `Scene 5 (${inputKind}): handoff callback still produces roomPaints === 0`);
    assert.equal(h.getRoomTicks(), 0, `Scene 5 (${inputKind}): handoff callback still produces roomTicks === 0`);
    assert.equal(h.drawLog.length, 0, `Scene 5 (${inputKind}): preceding idle HUD remains untouched until loadWhat-6 mount`);

    // Callback 3 (+50 ms): LoadFrame_Process(6) mounts slot 2 and paints minigame frame 1.
    t += 50;
    await h.pumpAt(t);

    assert.ok(h.sandbox.rop2Mini, `Scene 5 (${inputKind}): loadWhat-6 callback mounted slot-2 minigame`);
    assert.equal(h.sandbox.rop2Mini.slot, 2);
    assert.equal(h.session.gameFrameCount, 1);
    assert.equal(h.miniFrames.length, 1);
    assert.equal(h.miniFrames[0].gameFrameCount, 1);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-r5-01-clock-rollback-repro.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-r5-01-clock-rollback-repro", async () => {
/** S01-01 (Round 5): Reproduce signed wall-clock rollback across selection, chapter, and playtime clocks.
 *
 * Native rules in libroomofprey2.arm32:
 *   - MIDASKernelManager::currentTime @0x80a14 (via MC_knlCurrentTime @0x79b6c):
 *       0x80a20 bl ftime (@0x1d89c PLT -> host system_clock::now)
 *       0x80a24..0x80a3c returns signed 64-bit sec*1000 + millitm (non-monotonic wall clock)
 *   - EventMgr_OnMsgEvent @0x39b9c:
 *       0x39ba0..0x39bc4 installs MainFrame_GameHideNotifySM @0x5c01c and
 *       MainFrame_GameShowNotifySM @0x5bfe8 via MainFrame_ElementAt @0x5b980;
 *       both callbacks are sound-only and leave STimer, _lPlayTime, and an
 *       unpaused chapter timer anchored to wall time.
 *   - EventMgr_drawSTimer @0x3d484 (running arm @0x3d77c..0x3d7e0, render @0x3d4c8..0x3d8dc):
 *       0x3d7a8..0x3d7c4 computes signed 64-bit remaining = anchor + limit - accum - now1
 *       0x3d7d4..0x3d7e0 computes signed 64-bit elapsed = accum - anchor + now2
 *       0x3d500 cmp r8, r3 / 0x3d518 bgt #0x3d7f4 treats negative elapsed (r3 = -1 < 0)
 *       as un-expired (limit > elapsed); elapsed = -2000 on a 15 s timer yields
 *       remaining = 17000, displaySeconds = 17, digit srcX [7, 49], 65 px bar bg (@0x3d6e0)
 *       and 73 px fill bar ((17 * 65) / 15 @0x3d8bc..0x3d8d0, @0x3d6f8..0x3d724).
 *   - EventMgr_STimerPause @0x3a25c (pause arm @0x3a2a8..0x3a2cc):
 *       0x3a2bc..0x3a2c8 folds signed 64-bit accum - anchor + now without zero-clamping.
 *   - GameFrame_PlaytimePause @0x42f98 (pause arm @0x42fd4..0x42ff8):
 *       0x42fe8..0x42ff8 folds signed 64-bit _lPlayTime - anchor + now without clamping.
 *   - GameFrame_HideNotify @0x43158 / GameFrame_ShowNotify @0x43138 / GameFrame_TimerPause @0x430c0:
 *       0x43164 bl PlaytimePause(1) then 0x43170 b TimerPause(1); TimerPause @0x43100..0x4311c
 *       folds signed 64-bit elapsed - anchor + now without clamping; ShowNotify @0x43148/@0x43154
 *       re-anchors both without counting hidden time.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'))
  && fs.existsSync(path.join(ASSETS, 'manifest.json'));

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

function createShippedSession() {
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
  return { scenario, session };
}

function reachScene2TimedChoice(scenario, session) {
  const scene2 = scenario.byScene.get(2);
  const fn21Chunk = scene2.functions.chunks.find((c) => c.id === 21);
  const fn21Ins = decodeRoP2Function(fn21Chunk.hex, { mapId: 2, chunkId: 21 });
  const itemSite = fn21Ins.find((ins) => ins.offset === 54);
  assert.equal(itemSite?.opcode, 31, 'shipped SCR_M_02 F21+54 grants item 9');
  assert.deepEqual(Array.from(itemSite?.operands ?? []), [9]);

  const fn25Chunk = scene2.functions.chunks.find((c) => c.id === 25);
  const fn25Ins = decodeRoP2Function(fn25Chunk.hex, { mapId: 2, chunkId: 25 });
  const choiceSite = fn25Ins.find((ins) => ins.offset === 79);
  assert.equal(choiceSite?.opcode, 65, 'shipped SCR_M_02 F25+79 is timed 2-option choice');
  assert.deepEqual(Array.from(choiceSite?.operands ?? []), [15, 104, 105, 106, 0, 1]);

  session.enterMap(2);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 300) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 2 entry drained to idle');

  session.execute({ id: 21, pc: 0 }, { opcode: 31, operands: [9], offset: 54 });
  if (session.wait === 'popup') session.dismissPopup();
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 500) {
    guard += 1;
    session.tick(50);
  }
  const slot9 = session.game.itemSlots.indexOf(9);
  assert.ok(slot9 >= 0, 'remote item 9 inserted into inventory');
  session.selectUseSlot(slot9);
  session.setUseCursorIndex(9);
  assert.equal(session.inspect(7), true, 'shipped condition 7 routes item 9 to action 25');

  while (session.wait !== 'select' && guard < 600) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
  }
  assert.equal(session.wait, 'select');
  assert.equal(session.select.timerTotalSec, 15);
  assert.equal(session.select.bodyTextId, 104);
}

function makeExtraScope() {
  return {
    rop2AccrueInheritedMenuPlaytime() {},
    rop2GameFrameKeyProcFrame() {},
    rop2PollRoomTimerAfterInput() {},
    rop2ReplayLatchedWorldOk() {},
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav() {},
    rop2PublishNavCursor() {},
    rop2PublishRoomCursor() {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone() {},
    ROP2_DRAW_BACK: null,
    rop2MenuScheduledStep() {},
    rop2MenuRenderTailTouch() {},
    rop2MenuAnimPending: false,
    async rop2RepaintScheduled() {},
  };
}

function makeOpsCtx() {
  const ops = [];
  return {
    ops,
    fillStyle: '',
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    save() { ops.push({ op: 'save' }); },
    restore() { ops.push({ op: 'restore' }); },
    translate(x, y) { ops.push({ op: 'translate', x, y }); },
    scale(sx, sy) { ops.push({ op: 'scale', sx, sy }); },
    fillRect(x, y, w, h) {
      ops.push({ op: 'fillRect', x, y, w, h, color: this.fillStyle, alpha: this.globalAlpha });
    },
    drawImage(img, ...args) { ops.push({ op: 'drawImage', tag: img?.tag ?? '?', args }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y }); },
  };
}

test('S01-01 native ELF words: EventMgr sound-only callbacks, signed STimer/Playtime/TimerPause arithmetic, and ftime import', { skip: !BIN && 'guest binary not staged' }, () => {
  const u32 = (va) => BIN.readUInt32LE(vaOff(BIN, va));

  // EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM @0x5c01c ([sp]) and MainFrame_GameShowNotifySM @0x5bfe8 ([sp, #4]).
  const gotBase = 0x39bb4 + 8 + u32(0x39bfc);
  const hideSlot = gotBase + u32(0x39c0c);
  const showSlot = gotBase + u32(0x39c04);
  assert.equal(u32(hideSlot), 0x5c01c, 'EventMgr_OnMsgEvent GOT hide callback -> MainFrame_GameHideNotifySM @0x5c01c');
  assert.equal(u32(showSlot), 0x5bfe8, 'EventMgr_OnMsgEvent GOT show callback -> MainFrame_GameShowNotifySM @0x5bfe8');
  assert.equal(branchTarget(BIN, 0x39bec), 0x5b980, '0x39bec: bl MainFrame_ElementAt');
  assert.equal(branchTarget(BIN, 0x5c038), 0x714f4, 'MainFrame_GameHideNotifySM @0x5c038 tail-calls SM_StopSound');
  assert.equal(branchTarget(BIN, 0x5c008), 0x71618, 'MainFrame_GameShowNotifySM @0x5c008 tail-calls SM_PlayBg');

  // MIDASKernelManager::currentTime @0x80a14 calls ftime PLT @0x1d89c.
  assert.equal(branchTarget(BIN, 0x80a20), 0x1d89c, '0x80a20: bl ftime PLT');

  // EventMgr_STimerPause @0x3a25c pause arm @0x3a2bc..0x3a2c8: signed accum - anchor + now.
  assert.equal(u32(0x3a2bc), 0xe0562002, '0x3a2bc: subs r2, r6, r2');
  assert.equal(u32(0x3a2c0), 0xe0c73003, '0x3a2c0: sbc r3, r7, r3');
  assert.equal(u32(0x3a2c4), 0xe0922000, '0x3a2c4: adds r2, r2, r0');
  assert.equal(u32(0x3a2c8), 0xe0a33001, '0x3a2c8: adc r3, r3, r1');

  // EventMgr_drawSTimer @0x3d484: signed remaining (0x3d7b4..0x3d7c4), signed elapsed (0x3d7d4..0x3d7e0),
  // signed high-word compare (0x3d500 cmp r8, r3; 0x3d518 bgt 0x3d7f4), and 65px bar math (0x3d6e0, 0x3d8bc..0x3d8cc).
  assert.equal(u32(0x3d7b4), 0xe0566002, '0x3d7b4: subs r6, r6, r2');
  assert.equal(u32(0x3d7b8), 0xe0c77003, '0x3d7b8: sbc r7, r7, r3');
  assert.equal(u32(0x3d7d4), 0xe0582002, '0x3d7d4: subs r2, r8, r2');
  assert.equal(u32(0x3d7d8), 0xe0c93003, '0x3d7d8: sbc r3, r9, r3');
  assert.equal(u32(0x3d7dc), 0xe0922000, '0x3d7dc: adds r2, r2, r0');
  assert.equal(u32(0x3d7e0), 0xe0a33001, '0x3d7e0: adc r3, r3, r1');
  assert.equal(u32(0x3d500), 0xe1580003, '0x3d500: cmp r8, r3 (signed high word)');
  assert.equal(u32(0x3d518), 0xca0000b5, '0x3d518: bgt 0x3d7f4 (un-expired when limit > signed elapsed)');
  assert.equal(u32(0x3d6e0), 0xe3a03041, '0x3d6e0: mov r3, #0x41 (65px timer bar background)');
  assert.equal(u32(0x3d8bc), 0xe3a01041, '0x3d8bc: mov r1, #0x41 (65px fill multiplier)');
  assert.equal(u32(0x3d8c4), 0xe1610183, '0x3d8c4: smulbb r1, r3, r1 (displaySeconds * 65)');

  // GameFrame_PlaytimePause @0x42f98 and GameFrame_TimerPause @0x430c0 signed fold.
  assert.equal(u32(0x42fe8), 0xe0522006, '0x42fe8: subs r2, r2, r6');
  assert.equal(u32(0x42fec), 0xe0c33007, '0x42fec: sbc r3, r3, r7');
  assert.equal(u32(0x42ff0), 0xe0922000, '0x42ff0: adds r2, r2, r0');
  assert.equal(u32(0x42ff4), 0xe0a33001, '0x42ff4: adc r3, r3, r1');
  assert.equal(u32(0x4310c), 0xe0562002, '0x4310c: subs r2, r6, r2');
  assert.equal(u32(0x43110), 0xe0c73003, '0x43110: sbc r3, r7, r3');
  assert.equal(u32(0x43114), 0xe0922000, '0x43114: adds r2, r2, r0');
  assert.equal(u32(0x43118), 0xe0a33001, '0x43118: adc r3, r3, r1');
});

test('S01-01 shipped SCR_M_02 timed choice: pre-hide wall-clock rollback preserves 4000 ms elapsed / 11 s remaining across selection, chapter, and playtime clocks', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const { scenario, session } = createShippedSession();
  reachScene2TimedChoice(scenario, session);

  // Align choice start at wall time 100000 ms, with running playtime and an unpaused 10-minute chapter timer.
  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 600000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: -1,
    tickAlarmEventId: 0,
  };

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 100000,
  });

  // Observe 5000 ms elapsed at wall time 105000 ms through the real host slice.
  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.select.timerElapsedMs, 5000, 'choice observed at 5000 ms elapsed');
  assert.equal(session.select.displaySeconds, 10, 'choice displays 10 s at 105000 ms');
  assert.equal(session.game.playTimeMs, 5000, 'playtime observed at 5000 ms');
  assert.equal(session.game.timer2.elapsedMs, 5000, 'unpaused chapter timer observed at 5000 ms');

  // OS wall-clock correction moves clock backward to 103000 ms before hide (-2000 ms pre-hide delta),
  // then app resumes at 104000 ms (+1000 ms hidden interval) => net 4000 ms elapsed, 11 s remaining.
  h.setNow(103000);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.select.timerElapsedMs, 3000, 'pre-hide -2000 ms rollback folded into selection clock');
  assert.equal(session.select.displaySeconds, 12, 'selection displays 12 s after pre-hide rollback to 3000 ms');
  assert.equal(session.game.playTimeMs, 3000, 'pre-hide -2000 ms rollback folded into playtime');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'pre-hide -2000 ms rollback folded into unpaused chapter clock');

  h.setNow(104000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(104000);

  assert.equal(session.select.timerElapsedMs, 4000, 'APK selection elapsed after 103000 hide / 104000 show is 4000 ms');
  assert.equal(session.select.displaySeconds, 11, 'APK selection displays 11 seconds remaining');
  assert.equal(session.game.playTimeMs, 4000, 'APK playtime is 4000 ms');
  assert.equal(session.game.timer2.elapsedMs, 4000, 'APK unpaused chapter elapsed is 4000 ms');
}));

test('S01-01 shipped SCR_M_02 timed choice: rollback past timer start preserves -2000 ms elapsed, 17 s display, 73 px fill bar, and delayed auto-commit', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const { scenario, session } = createShippedSession();
  reachScene2TimedChoice(scenario, session);

  session.select.timerElapsedMs = 0;
  session.select.displaySeconds = 15;
  session.select.firstDrawDone = true;
  session.select.timerAnchorMs = null;
  session.game.playTimeMs = 0;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 100000,
    chapterClockSampleAt: 0,
  });

  // Sample at 105000 ms (5000 ms elapsed), hide at 105000 ms, then roll wall clock back to 98000 ms (-7000 ms).
  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.select.timerElapsedMs, 5000);

  h.setNow(105000);
  h.sandbox.rop2OnAppHide();
  h.setNow(98000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(98000);

  assert.equal(session.select.timerElapsedMs, -2000, 'APK preserves signed -2000 ms choice elapsed');
  assert.equal(session.select.displaySeconds, 17, 'APK displays 17 seconds remaining for -2000 ms elapsed');
  assert.equal(session.game.playTimeMs, -2000, 'APK preserves signed -2000 ms playtime');

  // Direct render helper and full createRoP2SelectAdapter paint path:
  const timerVal = rop2SelectTimerValue(15, -2000);
  assert.deepEqual(timerVal, { remaining: 17000, displaySeconds: 17, expired: false });

  const texts = session.select.options.map((o) => o.labelText);
  const geometry = rop2SelectGeometryFromTexts(texts, { lcdW: 240, lcdH: 400, showY: 36 });
  const drawPlan = describeRoP2SelectDraw({
    geometry,
    texts,
    sel: 0,
    timer: { totalSec: 15, elapsedMs: -2000 },
    closePhase: 0,
  });
  const stimerCells = drawPlan.draws.filter((d) => d.kind === 'strip-cell' && d.bank === 'STIMER');
  assert.deepEqual(stimerCells.map((d) => d.srcX), [7, 49, 70], 'digits "17" use srcX 7 and 49, unit cell 70');
  const barRects = drawPlan.draws.filter((d) => d.kind === 'rect' && d.h === 2 && d.alphaPct === undefined);
  assert.equal(barRects.length, 2, 'opaque background and fill bar rects emitted');
  assert.equal(barRects[0].w, 65, 'timer background bar width is 65 px (@0x3d6e0)');
  assert.equal(barRects[1].w, 73, 'timer fill bar width is floor(17 * 65 / 15) = 73 px (@0x3d8bc..0x3d8d0)');

  const published = {};
  const opsCtx = makeOpsCtx();
  const selectAdapter = createRoP2SelectAdapter({
    canvas: { width: 240, height: 400 },
    ctx: opsCtx,
    publish: (k, v) => { published[k] = v; },
    assets: () => ({ banks: { STIMER: [{ width: 77, height: 9, tag: 'stimer' }] } }),
    session: {
      selectState: () => ({
        opcode: 65,
        selected: session.select.selected,
        closePhase: session.select.closePhase,
        id: session.select.id,
        options: session.select.options,
        timerTotalSec: session.select.timerTotalSec,
        timerElapsedMs: session.select.timerElapsedMs,
      }),
      selectShowY: () => 36,
    },
  });
  selectAdapter.mount();
  const audit = selectAdapter.paint();
  assert.equal(audit?.kind, 'rop2-select');
  assert.equal(published.rop2SelectError, '');
  const publishedTimer = JSON.parse(published.rop2SelectTimer);
  assert.equal(publishedTimer.elapsedMs, -2000);
  assert.equal(publishedTimer.remaining, 17000);
  assert.equal(publishedTimer.displaySeconds, 17);
  assert.equal(publishedTimer.expired, false);
  const blits = opsCtx.ops.filter((o) => o.op === 'drawImage');
  assert.deepEqual(blits.map((o) => o.args[0]).slice(0, 3), [7, 49, 70]);

  // Auto-selection requires 16001 ms after 98000 (at 112001 ms elapsed is 12001 ms -> still 2 s open;
  // at 114000 ms elapsed is 14000 ms -> 1 s open; at 114001 ms elapsed is 14001 ms -> 0 s auto-commits).
  h.setNow(112001);
  h.sandbox.rop2FrameLastSample = 112001;
  h.sandbox.rop2GameSlice(14001);
  assert.equal(session.select.confirmed, false, 'at +14001 ms from 98000 (elapsed 12001 ms), choice has NOT auto-committed');
  assert.equal(session.select.displaySeconds, 2);

  h.setNow(114000);
  h.sandbox.rop2FrameLastSample = 114000;
  h.sandbox.rop2GameSlice(1999);
  assert.equal(session.select.confirmed, false, 'at elapsed 14000 ms (remaining 1000 ms = 1 s), choice is still open');
  assert.equal(session.select.displaySeconds, 1);

  h.setNow(114001);
  h.sandbox.rop2FrameLastSample = 114001;
  h.sandbox.rop2GameSlice(1);
  assert.equal(session.select.confirmed, true, 'at elapsed 14001 ms (displaySeconds 0), choice auto-commits');
}));

test('S01-01 shipped SCR_M_24 op28 [10] idle GameFrame chapter timer: pre-hide rollback preserves 3000 ms elapsed / 597000 ms remaining and pauses hidden time', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, () => withStrictOriginalRoP2(async () => {
  const { scenario, session } = createShippedSession();
  const scene24 = scenario.byScene.get(24);
  const fn0Chunk = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(fn0Chunk.hex, { mapId: 24, chunkId: 0 });
  const timerSite = fn0Ins.find((ins) => ins.offset === 121);
  assert.equal(timerSite?.opcode, 28, 'shipped SCR_M_24 F0+121 is op28 TimerOn');
  assert.deepEqual(Array.from(timerSite?.operands ?? []), [10]);

  session.enterMap(24);
  let guard = 0;
  while ((session.wait !== null || (session.funcQueue?.length ?? 0) > 0) && guard < 400) {
    guard += 1;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'loader') session.completePendingLoader();
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'scene 24 entry drained to idle GameFrame');
  assert.equal(session.game.timer2.loaded, true);
  assert.equal(session.game.timer2.limitMs, 600000);
  assert.equal(session.game.timer2.paused, false);

  // Start clean idle observation at wall time 100000 ms, advance to 105000 ms (5000 ms elapsed).
  session.entrySettle = false;
  session.game.playTimeMs = 0;
  session.game.timer2.elapsedMs = 0;

  const h = createRealRoP2HostContext({
    src: APP_SRC,
    session,
    extraScope: makeExtraScope(),
  });
  Object.assign(h.sandbox.rop2, {
    appHidden: false,
    menuLoading: null,
    collSaveBusy: false,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 100000,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 100000,
  });

  h.setNow(105000);
  h.sandbox.rop2FrameLastSample = 105000;
  h.sandbox.rop2GameSlice(5000);
  assert.equal(session.game.timer2.elapsedMs, 5000, 'chapter timer at 5000 ms elapsed');
  assert.equal(session.game.playTimeMs, 5000, 'playtime at 5000 ms');

  // Hide at rolled-back wall time 103000 ms (-2000 ms), then show at 104000 ms (idle pauses while hidden).
  h.setNow(103000);
  h.sandbox.rop2OnAppHide();
  assert.equal(session.game.timer2.paused, true, 'GameFrame_HideNotify pauses chapter timer');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'APK chapter timer folds -2000 ms pre-hide delta -> 3000 ms');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 597000, 'APK chapter timer retains 597000 ms remaining');
  assert.equal(session.game.playTimeMs, 3000, 'APK playtime folds -2000 ms pre-hide delta -> 3000 ms');

  h.setNow(104000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(104000);

  assert.equal(session.game.timer2.paused, false, 'GameFrame_ShowNotify resumes chapter timer');
  assert.equal(session.game.timer2.elapsedMs, 3000, 'hidden interval 103000..104000 is not counted while paused');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 597000, '597000 ms remaining after resume');
  assert.equal(session.game.playTimeMs, 3000, 'hidden interval is not counted in idle playtime');

  // Monotonic increasing-clock control: hide at 105500 (+1500 ms from 104000), show at 110000 => 4500 ms elapsed, 595500 ms remaining.
  h.setNow(105500);
  h.sandbox.rop2OnAppHide();
  h.setNow(110000);
  h.sandbox.rop2OnAppShow();
  await h.sandbox.rop2FrameOwnerOnce(110000);
  assert.equal(session.game.timer2.elapsedMs, 4500, 'increasing-clock control banks +1500 ms pre-hide tail');
  assert.equal(session.game.timer2.limitMs - session.game.timer2.elapsedMs, 595500);
  assert.equal(session.game.playTimeMs, 4500);
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-v01-idle-hide-timer-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-v01-idle-hide-timer-pause", async () => {
/** S01-V01: Idle app-hide folds the chapter timer at the earlier playtime sample.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_HideNotify @0x43158:
 *       0x4315c bl SM_StopSound @0x714f4
 *       0x43160 mov r0, #1
 *       0x43164 bl GameFrame_PlaytimePause @0x42f98
 *       0x43168 mov r0, #1
 *       0x43170 b  GameFrame_TimerPause @0x430c0
 *   - GameFrame_PlaytimePause @0x42f98:
 *       0x42fd4 bl MC_knlCurrentTime @0x79b6c
 *       0x42fe4-0x42ff8 folds now - anchor into _lPlayTime
 *   - GameFrame_TimerPause @0x430c0:
 *       0x43104 bl MC_knlCurrentTime @0x79b6c
 *       0x43108-0x4311c folds now - anchor into timer2 (gameFrame+0x20)
 *   - MC_knlCurrentTime @0x79b6c -> MIDASKernelManager::currentTime @0x80a14:
 *       0x80a20 bl ftime PLT @0x1d89c
 *     Two successive clock calls can cross a millisecond boundary.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  // 0xeb000000 bl imm24 or 0xea000000 b imm24
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.readFileSync(BIN_PATH);

test('S01-V01 native words: GameFrame_HideNotify calls GameFrame_PlaytimePause then GameFrame_TimerPause, each sampling MC_knlCurrentTime', () => {
  // GameFrame_HideNotify @0x43158
  assert.equal(branchTarget(BIN, 0x4315c), 0x714f4, 'bl SM_StopSound @0x4315c');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43160)), 0xe3a00001, 'mov r0, #1 @0x43160');
  assert.equal(branchTarget(BIN, 0x43164), 0x42f98, 'bl GameFrame_PlaytimePause @0x43164');
  assert.equal(BIN.readUInt32LE(vaOff(BIN, 0x43168)), 0xe3a00001, 'mov r0, #1 @0x43168');
  assert.equal(branchTarget(BIN, 0x43170), 0x430c0, 'b GameFrame_TimerPause @0x43170');

  // GameFrame_PlaytimePause @0x42f98 calls MC_knlCurrentTime @0x42fd4
  assert.equal(branchTarget(BIN, 0x42fd4), 0x79b6c, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause');

  // GameFrame_TimerPause @0x430c0 calls MC_knlCurrentTime @0x43104
  assert.equal(branchTarget(BIN, 0x43104), 0x79b6c, 'bl MC_knlCurrentTime @0x43104 in GameFrame_TimerPause');

  // MC_knlCurrentTime tail-branch to currentTime @0x80a14
  assert.equal(branchTarget(BIN, 0x79b78), 0x80a14, 'b MIDASKernelManager::currentTime @0x79b78');
});

test('S01-V01 host production route: idle app-hide folds chapter timer at fresh clock sample after playtime fold', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = null;
  session.game.playTimeMs = 0;
  session.game.timer2 = {
    limitMs: 1200000,
    elapsedMs: 0,
    paused: false,
    loaded: true,
    tickAlarmMinutes: 8,
    tickAlarmEventId: 17,
  };

  const samples = [100123, 100124, 100124, 100124];
  let sampleIdx = 0;
  const mockDate = {
    now: () => {
      const val = samples[sampleIdx] ?? 100124;
      sampleIdx += 1;
      return val;
    },
  };

  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    rop2HostBoundary: null,
    rop2Host: { title: { hideNotify() {} }, audio: { suspend() {} } },
    rop2GameStarted: true,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2EventHiddenAt: null,
    rop2MiniHiddenAt: null,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    canvas: { dataset: {} },
    rop2: {
      session,
      gameplayResumeAt: 100000,
      lastClockSampleAt: 0,
      selectClockSampleAt: 0,
      chapterClockSampleAt: 0,
      playtimePaused: false,
    },
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    Date: mockDate,
    Math,
    Boolean,
  };

  const hideSrc = extractFunction(APP_SRC, 'rop2OnAppHide');
  const onHide = new Function(...Object.keys(scope), `${hideSrc}; return rop2OnAppHide;`)(...Object.values(scope));

  onHide();

  // Playtime folded at sample 1 (100123 - 100000 = 123 ms)
  assert.equal(session.game.playTimeMs, 123, 'playtime folded at first sample (123 ms)');

  // Chapter timer folded at sample 2 (100124 - 100000 = 124 ms)
  assert.equal(session.game.timer2.elapsedMs, 124, 'chapter timer folded at successive sample (124 ms)');
  assert.equal(session.game.timer2.paused, true, 'chapter timer is paused');
  assert.equal(scope.rop2.playtimePaused, true, 'playtimePaused is true');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-v01-op21-handoff-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-v01-op21-handoff-frame", async () => {
/** S01-V01 — Opcode 21 chained event: the APK's handoff frame paints nothing,
 *  and first draws the child event's wait one 50 ms frame later.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_onFunctions @0x3e9c0, case 21 @0x3ec78-0x3ec90:
 *     stores opcode 21 in [G+8] (@0x3e9dc), reads 1-byte operand into [G+0xe]
 *     via Token_get (@0x3ec84-0x3ec88), and returns 0 (@0x3ec8c `mov r0, #0`).
 *     EventMgr_tick @0x3f8a8-0x3f8ac (`cmp r0, #0; beq 0x3f928`) returns 1,
 *     so Frame N (the frame that executed op21) still renders normally.
 *   - EventMgr_tickEvent @0x3fa04, op21 arm @0x3fa24-0x3fa68:
 *     on Frame N+1, `ldrsb r3, [r5, #8]; cmp r3, #0x15; beq 0x3fa4c` runs
 *     `EventMgr_initTemp` (@0x3fa4c -> @0x3bcbc), loads `ldrb r1, [r5, #0xe]`
 *     (@0x3fa50) and `mvn r0, #0` (@0x3fa54), and calls
 *     `EventMgr_checkAndDoEvent` (@0x3fa58 -> @0x3f938).
 *   - EventMgr_checkAndDoEvent @0x3f938:
 *     when `EventMgr_checkEvent` (@0x3f95c) queues a matching child function,
 *     it runs a nested `EventMgr_tickEvent` (@0x3f96c) — executing the child's
 *     first action batch (e.g. op64 select or op43 dialogue) — and returns 1
 *     (@0x3f978 / @0x3f984). Back in the outer `EventMgr_tickEvent`, `r4 != 0`
 *     (@0x3fa5c-0x3fa60) falls through to `mov r0, #0; pop` (@0x3fa64-0x3fa68).
 *   - EventMgr_Render @0x3fb08:
 *     calls `EventMgr_tickEvent` (@0x3fb5c) and immediately checks
 *     `cmp r0, #0; beq 0x3fc98` (@0x3fb60-0x3fb64), returning BEFORE
 *     gameover (@0x3fb78), staff (@0x3fb84), clear/Map_drawMap (@0x3fbb4-0x3fbb8),
 *     drawEffSprite (@0x3fbe8), drawText (@0x3fbec/@0x3fdf4), and drawSelect
 *     (@0x3fc04). Frame N+1 therefore paints nothing (keeping Frame N's picture),
 *     and Frame N+2 is the first frame that ticks and draws the child's wait.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json'));
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function extractSelectSeamMethods(src) {
  const start = src.indexOf('// ---- select (op64/65) seam ----');
  const end = src.indexOf('// ---- acquisition popup seam ----', start);
  assert.ok(start >= 0 && end > start, 'select popup seam methods found in src/app.js');
  return src.slice(start, end);
}

async function createProductionSliceRig() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const contentJson = readJson(path.join(ASSETS, 'content.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const spies = {
    renderRoom: 0,
    paintDialogue: 0,
    selectPaint: 0,
    acqPaint: 0,
    ctxOps: 0,
  };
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
    fill() { spies.ctxOps += 1; },
    roundRect() {},
    fillText() { spies.ctxOps += 1; },
    fillRect() { spies.ctxOps += 1; },
    drawImage() { spies.ctxOps += 1; },
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() { spies.ctxOps += 1; },
  };
  const renderer = {
    ctx,
    cache: new Map(),
    loadImage(src) {
      const d = dims.get(src) ?? { width: 0, height: 0 };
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

  const realRenderRoom = boot.renderRoom.bind(boot);
  const realPaintDialogue = boot.paintDialogue.bind(boot);
  boot.renderRoom = async (...args) => {
    spies.renderRoom += 1;
    return realRenderRoom(...args);
  };
  boot.paintDialogue = (...args) => {
    spies.paintDialogue += 1;
    return realPaintDialogue(...args);
  };

  const fakeBankImg = { width: 24, height: 24, px: new Uint8ClampedArray(24 * 24 * 4) };
  const fakeFont = {
    ready: true,
    measure: (s) => String(s ?? '').length * 10,
    drawText: () => { spies.ctxOps += 1; },
    drawGlyph: () => { spies.ctxOps += 1; },
  };
  const fakeAssets = {
    banks: { 0: [fakeBankImg], 1: [fakeBankImg], 2: [fakeBankImg], 3: [fakeBankImg] },
    font: fakeFont,
  };

  const rop2Host = {
    title: { tick() {}, paint() {}, paintMenuFrameBack() {} },
    select: null,
    acquisition: null,
    gameover: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    credits: { tick() {}, stepFrame() {}, paint() {}, status: () => ({ mounted: false, running: false }) },
    audio: { noteGesture() {}, handle() {} },
  };

  const rop2KeyLatch = createRoP2KeyLatch();
  const code = `
let rop2SessionTickedThisSlice = false;
let rop2GameStarted = true;
let rop2OptOverlay = null;
let rop2Mini = null;
let rop2RouteBusy = false;
let rop2ScenePaintInFlight = false;
let rop2FirstDrawPending = false;
let rop2WorldOkDue = false;
let rop2CollSaveStep = 0;
let rop2WorldSaveStep = 0;
let rop2WorldNav = null;
let rop2WorldNavPublished = '';
let rop2PrevWait = null;
let rop2FrameDue = 0;
let rop2FrameLastSample = 0;
let rop2FrameBusy = false;
let rop2MenuAnimPending = false;
let rop2RepaintChain = Promise.resolve();
let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
const rop2CollectionHub = { status: () => ({ mounted: false }), tick() {}, paint() {} };
const rop2Menu = { isOpen: () => false };
const rop2Qm = { open: false };
const gate = { isCurrent: () => true };
const token = 's01-v01';

function getRoP2FrameSliceMs() { return 50; }
function installRoP2DefaultFrameRate() { return 50; }
function rop2EventTouchFrameHead() {}
function rop2PreGameTouchFrameHead() {}
function rop2WorldTouchFrameHead() {}
function rop2WorldNavStale() { return false; }
function rop2ResetWorldNav() {}
function rop2PublishNavCursor() {}
function rop2PublishRoomCursor() {}
function rop2WorldData() { return {}; }
function cursorHandoffRescanRoP2(c) { return { cursor: c, hover: null, edgeDir: -1 }; }
function rop2GameFrameKeyProcFrame() {}
function rop2ReplayLatchedWorldOk() {}
function rop2RunWorldOkDone() {}
function rop2PollRoomTimerAfterInput() { return false; }
function rop2DrawBackStep() {}
function drainRoP2Audio() {}
function rop2FinishWorldDispatchJournal() {}
function rop2WorldSaveAdvance() {}
function rop2CollectionSaveAdvance() {}
function rop2SaveTouchFrameHead() {}
function rop2ConsumeMenuHandoff() {}
function publishRoP2BandAudit() {}
function paintRoP2RoomTimerHud() {}
function paintRoP2WorldSavePopupHud() {}
function paintRoP2QuickMenuPanel() {}
async function renderRoP2MenuFrame() {}
async function openRoP2SelectMenuOverSelect() {}
function paintRoP2TitleOptions() {}
function paintRoP2MiniFrame() {}

function rop2VmFn(name) {
  const fn = rop2.session?.[name];
  if (typeof fn !== 'function') throw new Error('missing ' + name);
  return fn;
}

const rop2Session = {
  ${extractSelectSeamMethods(APP_SRC)}
  ${extractSeamMethods(APP_SRC)}
  gameoverId() {
    if (rop2.session.wait !== 'gameover' || rop2.session.pendingRequest?.type !== 'gameover') return null;
    return rop2.session.pendingRequest.id;
  },
  gameoverPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  gameoverChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
  creditsPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
  creditsChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
};

${extractFunction(APP_SRC, 'rop2PublishWaitState')}
${extractFunction(APP_SRC, 'rop2DialogueKey')}
${extractFunction(APP_SRC, 'syncRoP2DialoguePaging')}
${extractFunction(APP_SRC, 'rop2RepaintAfterTap')}
${extractFunction(APP_SRC, 'rop2RepaintScheduled')}
${extractFunction(APP_SRC, 'rop2RepaintNow')}
${extractFunction(APP_SRC, 'paintRoP2Overlays')}
${extractFunction(APP_SRC, 'rop2PaintFrame')}
${extractFunction(APP_SRC, 'ensureRoP2GameOverMount')}
${extractFunction(APP_SRC, 'ensureRoP2CreditsMount')}
${extractFunction(APP_SRC, 'syncRoP2SurfaceTransitions')}
${extractFunction(APP_SRC, 'rop2GameSlice')}
${extractFunction(APP_SRC, 'rop2FrameOwnerOnce')}

return {
  rop2Session,
  rop2RepaintAfterTap,
  getPrevWait: () => rop2PrevWait,
  setPrevWait: (w) => { rop2PrevWait = w; },
  async stepFrame(nowMs) {
    rop2FrameDue = 0;
    const ran = await rop2FrameOwnerOnce(nowMs);
    await rop2RepaintChain;
    return ran;
  },
};
`;

  const host = new Function(
    'rop2', 'canvas', 'rop2Host', 'rop2KeyLatch',
    'rop2DialoguePageView', 'rop2TextBoxWrapWidth',
    code,
  )(boot, canvas, rop2Host, rop2KeyLatch, rop2DialoguePageView, rop2TextBoxWrapWidth);

  const realSelect = createRoP2SelectAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    assets: () => fakeAssets,
  });
  realSelect.mount();
  rop2Host.select = {
    ...realSelect,
    paint() {
      spies.selectPaint += 1;
      return realSelect.paint();
    },
  };

  const realAcq = createRoP2AcquisitionAdapter({
    canvas,
    ctx,
    publish: (k, v) => { canvas.dataset[k] = String(v); },
    session: host.rop2Session,
    content: () => boot.content ?? contentJson,
    assets: () => fakeAssets,
  });
  realAcq.mount();
  rop2Host.acquisition = {
    ...realAcq,
    paint() {
      spies.acqPaint += 1;
      return realAcq.paint();
    },
  };

  const resetSpies = () => {
    spies.renderRoom = 0;
    spies.paintDialogue = 0;
    spies.selectPaint = 0;
    spies.acqPaint = 0;
    spies.ctxOps = 0;
  };

  return { boot, session: boot.session, canvas, host, spies, resetSpies };
}

test('S01-V01: ELF pins EventMgr_onFunctions op21 park, EventMgr_tickEvent 0-return handoff, and EventMgr_Render early exit', { skip: !BIN && 'guest binary not staged at .analysis/rop2/native/...' }, () => {
  const u32 = (va) => BIN.readUInt32LE(va);
  const blTarget = (va) => {
    const insn = u32(va);
    assert.equal((insn >>> 24) & 0x0f, 0x0b, `expected BL at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };
  const beqTarget = (va) => {
    const insn = u32(va);
    assert.equal(insn >>> 24, 0x0a, `expected BEQ at 0x${va.toString(16)}`);
    const imm24 = (insn & 0x00ffffff) << 8 >> 6;
    return (va + 8 + imm24) >>> 0;
  };

  // EventMgr_onFunctions @0x3e9c0, op21 arm @0x3ec78-0x3ec90:
  // Token_get(1) -> [G+0xe], then `mov r0, #0` ends the batch (Frame N still renders).
  assert.equal(u32(0x3ec84), 0xe283100e, '0x3ec84: add r1, r3, #0xe');
  assert.equal(blTarget(0x3ec88), 0x56598, '0x3ec88: bl Token_get @0x56598');
  assert.equal(u32(0x3ec8c), 0xe3a00000, '0x3ec8c: mov r0, #0');

  // EventMgr_tickEvent @0x3fa04, op21 arm @0x3fa24-0x3fa68:
  // initTemp -> checkAndDoEvent(-1, [r5,#0xe]) -> even when child found (r4 != 0), returns 0!
  assert.equal(u32(0x3fa24), 0xe1d530d8, '0x3fa24: ldrsb r3, [r5, #8]');
  assert.equal(u32(0x3fa30), 0xe3530015, '0x3fa30: cmp r3, #0x15 (op21)');
  assert.equal(beqTarget(0x3fa34), 0x3fa4c, '0x3fa34: beq 0x3fa4c');
  assert.equal(blTarget(0x3fa4c), 0x3bcbc, '0x3fa4c: bl EventMgr_initTemp @0x3bcbc');
  assert.equal(u32(0x3fa50), 0xe5d5100e, '0x3fa50: ldrb r1, [r5, #0xe]');
  assert.equal(u32(0x3fa54), 0xe3e00000, '0x3fa54: mvn r0, #0 (-1)');
  assert.equal(blTarget(0x3fa58), 0x3f938, '0x3fa58: bl EventMgr_checkAndDoEvent @0x3f938');
  assert.equal(u32(0x3fa5c), 0xe2504000, '0x3fa5c: subs r4, r0, #0');
  assert.equal(beqTarget(0x3fa60), 0x3fadc, '0x3fa60: beq 0x3fadc (no child)');
  assert.equal(u32(0x3fa64), 0xe3a00000, '0x3fa64: mov r0, #0 (child ran, outer tickEvent returns 0)');
  assert.equal(u32(0x3fa68), 0xe8bd8070, '0x3fa68: pop {r4, r5, r6, pc}');

  // EventMgr_checkAndDoEvent @0x3f938 runs nested tickEvent (@0x3f96c) and returns 1 (@0x3f978 / @0x3f984).
  assert.equal(blTarget(0x3f96c), 0x3fa04, '0x3f96c: bl EventMgr_tickEvent @0x3fa04');
  assert.equal(u32(0x3f978), 0xe3a00001, '0x3f978: mov r0, #1');
  assert.equal(u32(0x3f984), 0xe3a00001, '0x3f984: mov r0, #1');

  // EventMgr_Render @0x3fb08: `bl tickEvent; cmp r0, #0; beq 0x3fc98` skips the entire draw pass.
  assert.equal(blTarget(0x3fb5c), 0x3fa04, '0x3fb5c: bl EventMgr_tickEvent @0x3fa04');
  assert.equal(u32(0x3fb60), 0xe3500000, '0x3fb60: cmp r0, #0');
  assert.equal(beqTarget(0x3fb64), 0x3fc98, '0x3fb64: beq 0x3fc98 (epilogue before clear/drawMap/drawText/drawSelect)');
  assert.equal(u32(0x3fc9c), 0xe8bd8ff0, '0x3fc9c: pop {r4..fp, pc}');
});

test('S01-V01: shipped Scene 67 F13 op21[13] -> C13 -> F17 op64 select: handoff frame runs child batch with zero paints, next frame draws first', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, spies, resetSpies } = await createProductionSliceRig();
  boot.enterScene(67);
  for (let n = 0; n < 500 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await host.rop2RepaintAfterTap();
  host.setPrevWait(null);

  // Queue Scene 67 Function 13 at its final dialogue (op43[255,25], op71[123,1,1], op76[35,0], op21[13]).
  const sc67 = boot.pack2.scenario.byScene.get(67);
  const f13Chunk = sc67.functions.chunks.find((c) => c.id === 13);
  const f13Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f13Chunk.hex, 'hex')));
  assert.equal(f13Ins[9].opcode, 43, 'f13[9] is op43[255,25]');
  assert.equal(f13Ins[12].opcode, 21, 'f13[12] is op21[13]');
  assert.equal(f13Ins[12].operands[0], 13);

  s.funcQueue.push({ id: 13, pc: 9, instructions: f13Ins });
  s.pump();
  assert.equal(s.wait, 'dialogue');
  await host.rop2RepaintAfterTap();
  host.setPrevWait('dialogue');

  // Acknowledge closing op43[255,25] so the next scheduled frame (Frame N)
  // consumes the ack and executes op71[123,1,1] + op76[35,0] + op21[13].
  let nowMs = 1000;
  assert.equal(s.requestDialogueAdvance(() => true), true);
  await host.stepFrame(nowMs); // Frame N: executes op71 + op76 + op21[13] (parks on yield, renders Frame N)
  assert.equal(s.wait, 'yield', 'Frame N parked on op21[13] yield');
  assert.equal(s.pendingEventDispatch, 13, 'Frame N latched condition chunk 13');
  assert.equal(canvas.dataset.rop2State, 'wait:yield', 'Frame N published wait:yield');

  // Reset paint spies after Frame N finished rendering.
  resetSpies();

  // Frame N+1: op21 handoff frame.
  // Native EventMgr_tickEvent runs initTemp + checkAndDoEvent(-1, 13) -> C13 -> F17 op64 (textId 59),
  // then returns 0 -> EventMgr_Render @0x3fb64 exits immediately without painting!
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'select', 'Frame N+1 already ran child F17 first batch (op64 select)');
  assert.equal(s.dialogue?.textId, 59, 'child F17 installed body textId 59');
  assert.equal(s.select?.options.length, 3, 'child F17 installed 3-option select');
  assert.equal(spies.renderRoom, 0, 'handoff frame must NOT call renderRoom (Map_drawMap skipped @0x3fb64)');
  assert.equal(spies.paintDialogue, 0, 'handoff frame must NOT call paintDialogue (drawText skipped @0x3fb64)');
  assert.equal(spies.selectPaint, 0, 'handoff frame must NOT call select.paint (drawSelect skipped @0x3fb64)');
  assert.equal(spies.acqPaint, 0, 'handoff frame must NOT call acquisition.paint');
  assert.equal(spies.ctxOps, 0, 'handoff frame must leave the previous frame picture untouched');
  assert.notEqual(canvas.dataset.rop2Select, 'open', 'select surface is not painted open on handoff frame');
  assert.equal(boot.dialogueRevealState().armed, true, 'body textbox armed at cursor 0 on handoff frame');
  assert.equal(boot.dialogueRevealState().typed, 0, 'handoff frame did not tick textbox cursor (+0x88 == 0)');
  assert.equal(s.op21HandoffFrame, true, 'Frame N+1 marked op21HandoffFrame');

  // Frame N+2: first frame that ticks and draws the child's select + body text.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false, 'op21HandoffFrame clears on Frame N+2');
  assert.equal(s.wait, 'select', 'select wait still active on Frame N+2');
  assert.equal(boot.dialogueRevealState().cursor, 2, 'Frame N+2 types the first 2 printable glyphs ("무열")');
  assert.equal(boot.dialogueRevealState().typed, 5, 'Frame N+2 advances +0x88 to 5 CP949 bytes ("}무열")');
  assert.equal(spies.renderRoom, 1, 'Frame N+2 renders the room exactly once');
  assert.equal(spies.paintDialogue, 1, 'Frame N+2 paints the select body text once');
  assert.ok(spies.selectPaint >= 1, 'Frame N+2 paints the select bars');
  assert.equal(canvas.dataset.rop2State, 'wait:select', 'Frame N+2 publishes wait:select');
  assert.equal(canvas.dataset.rop2Select, 'open', 'Frame N+2 opens the select overlay');
});

test('S01-V01: shipped Scene 2 F25 op21[14] -> C14 -> F44 op43 dialogue: handoff frame skips paint, next frame types and paints first', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { boot, session: s, canvas, host, spies, resetSpies } = await createProductionSliceRig();
  boot.enterScene(2);
  for (let n = 0; n < 500 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await host.rop2RepaintAfterTap();

  const sc2 = boot.pack2.scenario.byScene.get(2);
  const f25Chunk = sc2.functions.chunks.find((c) => c.id === 25);
  const f25Ins = decodeRoP2FunctionBytes(Uint8Array.from(Buffer.from(f25Chunk.hex, 'hex')));
  const op21Idx = f25Ins.findIndex((ins) => ins.opcode === 21);
  assert.ok(op21Idx >= 0 && f25Ins[op21Idx].operands[0] === 14, 'Scene 2 F25 ends with op21[14]');

  // Drive Scene 2 F25 to its timed choice, confirm option 0, and walk the 15-frame close fade + Frame 16 op21[14].
  s.funcQueue.push({ id: 25, pc: 0, instructions: f25Ins });
  s.pump();
  for (let n = 0; n < 300 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  await host.rop2RepaintAfterTap();
  host.setPrevWait('select');
  s.beginSelectConfirm(0, s.select.id);

  let nowMs = 2000;
  for (let f = 1; f <= 16; f += 1) {
    nowMs += 50;
    await host.stepFrame(nowMs);
  }
  assert.equal(s.wait, 'yield', 'Frame 16 parked on op21[14]');
  assert.equal(s.pendingEventDispatch, 14, 'Frame 16 latched condition chunk 14');
  assert.equal(canvas.dataset.rop2State, 'wait:yield');
  resetSpies();

  // Frame N+1 (Frame 17): op21[14] handoff -> C14 -> F44 op43 dialogue.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.wait, 'dialogue', 'Frame N+1 executed child F44 op43 dialogue');
  assert.equal(spies.renderRoom, 0, 'handoff frame must NOT render room');
  assert.equal(spies.paintDialogue, 0, 'handoff frame must NOT paint child dialogue');
  assert.notEqual(canvas.dataset.rop2DialogueState, 'held', 'handoff frame does not publish held dialogue yet');
  assert.equal(boot.dialogueRevealState().typed, 0, 'handoff frame armed dialogue at cursor 0');
  assert.equal(s.op21HandoffFrame, true, 'Frame N+1 marked op21HandoffFrame');

  // Frame N+2: first drawn frame of child F44 dialogue.
  nowMs += 50;
  await host.stepFrame(nowMs);
  assert.equal(s.op21HandoffFrame, false);
  assert.ok(boot.dialogueRevealState().typed > 0, 'Frame N+2 typed the first glyph pair');
  assert.equal(spies.renderRoom, 1, 'Frame N+2 renders room once');
  assert.equal(spies.paintDialogue, 1, 'Frame N+2 paints child dialogue once');
  assert.equal(canvas.dataset.rop2DialogueState, 'held', 'Frame N+2 publishes held dialogue');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-v02-textbox-stale-byte-pagelen.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-v02-textbox-stale-byte-pagelen", async () => {
/** S01-V02 — A fresh dialogue box inherits the previous box's page length (+0x8c)
 *  in CP949 BYTES; two quick OKs before its first tickTextBox page/close by byte span.
 *
 * Native rules in libroomofprey2.arm32 (ORIGINAL_BUG reproduced per parity policy):
 *   - EventMgr_initTextBox @0x3a3b8 (@0x3a3e8-0x3a42c): clears +0xc0, +0x7e(-1),
 *     +0x84, +0x80, +0x88, +0x94, +0x90, +0xbf, +0x9c, +0x78(-1), +0xac(-1), +0x98,
 *     but NEVER clears +0x8c (page byte length).
 *   - EventMgr_setTextBox @0x3c5a4: stores +0x98, +0x7c, +0x7e, +0x84 =
 *     EventMgr_getStringSize(id) - 1 (@0x3c5d4-0x3c5e0, CP949 byte length), +0xa0,
 *     +0x78, +0x94, +0xbf, +0x80, +0x90 (@0x3c60c-0x3c63c), and NEVER writes +0x8c.
 *     +0x8c is first updated on the next frame by EventMgr_tickTextBox @0x3dc94 ->
 *     EventMgr_setCurLineLength @0x3d140 (HF_GetByteLenPrintable @0x526f0 -> +0x8c @0x3d178).
 *   - EventMgr_keyPressedInTextBox @0x3d1f8: OK #1 sees +0x88 (0) < +0x8c (stale byte len)
 *     via EventMgr_isProceedTalk @0x39598 (@0x3d230) and sets +0x88 := +0x8c (@0x3d270-0x3d274).
 *     OK #2 before the next frame computes r3 = +0x88 + +0x80 (@0x3d23c-0x3d248) and
 *     compares against +0x84 (CP949 byte total, @0x3d24c): if r3 < +0x84 it advances
 *     +0x80 := r3, increments +0xbf, calls EventMgr_setCurLineLength, and zeroes +0x88
 *     (@0x3d254-0x3d268) instead of closing.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function sliceFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `missing function ${name} in src/app.js`);
  return APP_SOURCE.slice(found.start, found.end);
}

function slicePack2KeydownHandler() {
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
    ) {
      handlers.push(APP_SOURCE.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  const found = handlers.find((code) => code.includes('rop2AdvanceDialogueTap'));
  assert.ok(found, 'pack-2 keydown handler not found in src/app.js');
  return found;
}

async function bootAtScene0VendingText53() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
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
      const d = dims.get(src) ?? { width: 0, height: 0 };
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
  boot.enterScene(0);
  for (let n = 0; n < 2000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  // Scene 0 condition 13 branch 0: use item 0 (coin) on vending machine zone 13 -> function 19.
  s.game.useData[0] = 0;
  s.setItemCursor(0);
  assert.equal(s.dispatchEvent(2, 13), true);
  for (let n = 0; n < 200; n += 1) {
    if (s.wait === 'dialogue' && s.dialogue?.textId === 53) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue?.textId, 53);
  return { boot, s };
}

function makeHostInputHarness(boot) {
  const keyFnBody = sliceFunction('rop2DialogueKey');
  const syncBody = sliceFunction('syncRoP2DialoguePaging');
  const tapBody = sliceFunction('rop2AdvanceDialogueTap');
  const keydownCode = slicePack2KeydownHandler();
  const canvas = { width: 240, height: 400, dataset: {} };
  const scope = {
    gate: { isCurrent: () => true },
    token: 's01-v02',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: {
      audio: { noteGesture() {} },
      gameover: { handleKey: () => 'none' },
      credits: { handleKey: () => 'none' },
      select: { handleKey: () => 'none' },
      acquisition: { handleKey: () => 'none' },
    },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2NativeKeyForBrowserKey,
    rop2MovieSkipArm: async () => 'none',
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyIntent,
    rop2KeyLatch: { code: -1 },
    rop2GameFrameOwnsKeys: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2Status: () => {},
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2PrevWait: 'dialogue',
    rop2: boot,
    canvas,
  };
  const wired = new Function('scope', `with (scope) {
${keyFnBody}
${syncBody}
${tapBody}
const keydown = ${keydownCode};
return { advanceTap: rop2AdvanceDialogueTap, keydown };
}`)(scope);
  const pressOkKey = ({ repeat = false } = {}) => {
    let prevented = false;
    wired.keydown({
      key: 'Enter',
      repeat,
      target: null,
      preventDefault() { prevented = true; },
      stopPropagation() {},
    });
    return { prevented, softkeyTap: canvas.dataset.rop2SoftkeyTap, dialogueKey: canvas.dataset.rop2DialogueKey };
  };
  return { ...wired, pressOkKey, canvas };
}

test('S01-V02: guest ELF words prove EventMgr_initTextBox and EventMgr_setTextBox preserve +0x8c in CP949 bytes', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  // EventMgr_initTextBox @0x3a3b8..0x3a434 zeroes +0x84, +0x80, +0x88, never +0x8c.
  assert.equal(word(0x3a3f0), 0xe5845084, '0x3a3f0: str r5,[r4,#0x84]');
  assert.equal(word(0x3a3f4), 0xe5845080, '0x3a3f4: str r5,[r4,#0x80]');
  assert.equal(word(0x3a3f8), 0xe5845088, '0x3a3f8: str r5,[r4,#0x88]');
  for (let addr = 0x3a3b8; addr < 0x3a438; addr += 4) {
    assert.notEqual(word(addr) & 0x0ff00fff, 0x0580008c, `initTextBox must not store +0x8c (@0x${addr.toString(16)})`);
  }
  // EventMgr_setTextBox @0x3c5a4..0x3c680 sets +0x84 = getStringSize(id) - 1 (CP949 bytes), never +0x8c.
  assert.equal(word(0x3c5d4), 0xebfff2f2, '0x3c5d4: bl 0x391a4 <EventMgr_getStringSize>');
  assert.equal(word(0x3c5dc), 0xe2401001, '0x3c5dc: sub r1,r0,#1');
  assert.equal(word(0x3c5e0), 0xe5841084, '0x3c5e0: str r1,[r4,#0x84]');
  for (let addr = 0x3c5a4; addr < 0x3c684; addr += 4) {
    assert.notEqual(word(addr) & 0x0ff00fff, 0x0580008c, `setTextBox must not store +0x8c (@0x${addr.toString(16)})`);
  }
  // EventMgr_keyPressedInTextBox @0x3d1f8 compares (+0x88 + +0x80) against +0x84 in bytes.
  assert.equal(word(0x3d23c), 0xe5941088, '0x3d23c: ldr r1,[r4,#0x88]');
  assert.equal(word(0x3d240), 0xe5943080, '0x3d240: ldr r3,[r4,#0x80]');
  assert.equal(word(0x3d244), 0xe5942084, '0x3d244: ldr r2,[r4,#0x84]');
  assert.equal(word(0x3d248), 0xe0813003, '0x3d248: add r3,r1,r3');
  assert.equal(word(0x3d24c), 0xe1530002, '0x3d24c: cmp r3,r2');
  assert.equal(word(0x3d250), 0xaa00000c, '0x3d250: bge 0x3d288 <initTextBox>');
  assert.equal(word(0x3d258), 0xe5843080, '0x3d258: str r3,[r4,#0x80]');
  assert.equal(word(0x3d264), 0xebffffb5, '0x3d264: bl 0x3d140 <EventMgr_setCurLineLength>');
  assert.equal(word(0x3d270), 0xe594308c, '0x3d270: ldr r3,[r4,#0x8c]');
  assert.equal(word(0x3d274), 0xe5843088, '0x3d274: str r3,[r4,#0x88]');
});

test('S01-V02: shipped scene 0 f19 vending machine (text 53 -> text 54) — fresh box inherits 28-byte pageLen so two quick OKs page to 1-byte "?" instead of closing', () => withStrictOriginalRoP2(async () => {
  // Schedule A: two quick OKs on text 54 before its first tickTextBox frame.
  {
    const { boot, s } = await bootAtScene0VendingText53();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    // Text 53 ("}준용씨가 자판기 앞에 섰다.&"): 17 JS chars, 28 CP949 bytes.
    assert.equal(s.dialogue.rawText.length, 17);
    boot.advanceRoomTick(); // creation frame (cursor = 0)
    boot.advanceRoomTick(); // first typing tick measures +0x8c = 28 bytes

    // Close text 53 with two OKs; the scheduled VM frame installs op39 text 54.
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.wait, 'dialogue');
    assert.equal(s.dialogue?.textId, 54);
    // Text 54 ("왜, 음료수라도 뽑아먹고 싶어?"): also 17 JS chars, but 29 CP949 bytes!
    assert.equal(s.dialogue.rawText.length, 17);

    // Creation frame of text 54 arms the box (cursor = 0) BEFORE its first tickTextBox:
    // +0x8c still holds text 53's 28-byte pageLen.
    boot.advanceRoomTick();
    const fresh54 = boot.dialogueRevealState();
    assert.equal(fresh54.typed, 0);

    // Two OKs arrive before the next 50 ms frame:
    // OK #1 reveals 28 bytes (up to "왜, 음료수라도 뽑아먹고 싶어", omitting trailing '?').
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    const afterOk1 = boot.dialogueRevealState();

    // OK #2 sees pageStart(0) + cursor(28) = 28 < total(29) and turns to page 1 ('?') instead of closing!
    const k2 = host.pressOkKey({ repeat: true });
    assert.equal(k2.dialogueKey, 'page', 'second OK must turn to page 1 (28 < 29 bytes), not close');
    assert.equal(s.wait, 'dialogue');
    assert.equal(s.dialogue?.textId, 54, 'text 54 remains open on page 1');
    assert.equal(fresh54.pageLen, 28, 'fresh text 54 inherits stale +0x8c = 28 CP949 bytes');
    assert.equal(afterOk1.typed, 28);
    assert.equal(afterOk1.pageLen, 28);
    assert.equal(afterOk1.page, 0);
    const afterOk2 = boot.dialogueRevealState();
    assert.equal(afterOk2.page, 1);
    assert.equal(afterOk2.pageStart, 28);
    assert.equal(afterOk2.pageLen, 1, 'remaining page span is 1 byte ("?")');
    assert.equal(afterOk2.typed, 0);

    // Next frame types the 1-byte page "?", and a third OK closes text 54.
    boot.advanceRoomTick();
    const typedPage1 = boot.dialogueRevealState();
    assert.equal(typedPage1.typed, 1);
    assert.equal(typedPage1.glyphs, 1);
    const painted = boot.paintDialogue(s.dialogue.rawText);
    assert.equal(painted.drawn, 1);
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
  }

  // Schedule B: one OK per frame re-measures text 54 to 29 bytes on its first tickTextBox and closes in 2 OKs.
  {
    const { boot, s } = await bootAtScene0VendingText53();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick();
    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.dialogue?.textId, 54);

    boot.advanceRoomTick(); // creation frame (stale 28)
    boot.advanceRoomTick(); // first tickTextBox re-measures +0x8c = 29 bytes
    assert.equal(boot.dialogueRevealState().pageLen, 29);
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
  }
}));
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s01-v03-dialogue-double-ok-pause.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s01-v03-dialogue-double-ok-pause", async () => {
/** S01-V03 — Two OK keys inside one frame skip a dialogue pause stop.
 *
 * Native rules in libroomofprey2.arm32:
 *   - EventMgr_keyPressedInTextBox @0x3d1f8:
 *       * +0x78 > 0 dwell lock (@0x3d20c-0x3d218) -> return;
 *       * _iPauseState == 1 (@0x3d21c-0x3d22c) -> EventMgr_PauseText(0) @0x3d284;
 *       * EventMgr_isProceedTalk @0x39598 (+0x88 < +0x8c, @0x3d230-0x3d238) ->
 *         +0x88 := +0x8c (@0x3d270-0x3d274) and return;
 *       * else page/close (@0x3d23c-0x3d28c).
 *     Nothing in EventMgr_keyPressedInTextBox inspects the string or sets
 *     _iPauseState (@0xa18bb) to 1.
 *   - EventMgr_PauseText @0x3981c: the r0 != 0 arm (@0x3982c-0x39844, state := 1)
 *     is called ONLY from the glyph drawers HF_DrawTextAnchorH2 @0x55de4 and
 *     HF_DrawItemTextAnchorH2 @0x550a8 when drawing [pageStart, pageStart+cursor)
 *     on a render frame.
 *   - EventMgr_KeyPressed @0x3d29c: OK on a talk state tail-calls
 *     EventMgr_keyPressedInTextBox (@0x3d3e0-0x3d3e8, @0x3d468) immediately per
 *     key event, so a second OK before the next EventMgr_Render sees
 *     _iPauseState still != 1 and takes the page/close arm.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'index.js'), 'utf8');
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function sliceFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `missing function ${name} in src/app.js`);
  return APP_SOURCE.slice(found.start, found.end);
}

function slicePack2KeydownHandler() {
  const handlers = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'CallExpression'
      && node.callee?.type === 'MemberExpression'
      && node.callee.property?.name === 'addEventListener'
      && node.arguments?.[0]?.value === 'keydown'
    ) {
      handlers.push(APP_SOURCE.slice(node.arguments[1].start, node.arguments[1].end));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  const found = handlers.find((code) => code.includes('rop2AdvanceDialogueTap'));
  assert.ok(found, 'pack-2 keydown handler not found in src/app.js');
  return found;
}

async function bootAtSceneText(sceneId, setupAndDispatch, targetTextId) {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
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
      const d = dims.get(src) ?? { width: 0, height: 0 };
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
  boot.enterScene(sceneId);
  for (let n = 0; n < 2000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  await boot.renderRoom({ gameFrame: true });
  setupAndDispatch(s);
  for (let n = 0; n < 400; n += 1) {
    if (s.wait === 'dialogue' && s.dialogue?.textId === targetTextId) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue?.textId, targetTextId);
  return { boot, s };
}

function makeHostInputHarness(boot) {
  const keyFnBody = sliceFunction('rop2DialogueKey');
  const syncBody = sliceFunction('syncRoP2DialoguePaging');
  const tapBody = sliceFunction('rop2AdvanceDialogueTap');
  const keydownCode = slicePack2KeydownHandler();
  const canvas = { width: 240, height: 400, dataset: {} };
  const scope = {
    gate: { isCurrent: () => true },
    token: 's01-v03',
    rop2InputLive: () => true,
    rop2MenuKeyConsumed: false,
    rop2Host: {
      audio: { noteGesture() {} },
      gameover: { handleKey: () => 'none' },
      credits: { handleKey: () => 'none' },
      select: { handleKey: () => 'none' },
      acquisition: { handleKey: () => 'none' },
    },
    rop2Menu: { isOpen: () => false },
    isEditableKeyTarget: () => false,
    rop2GameStarted: true,
    rop2NativeKeyForBrowserKey,
    rop2MovieSkipArm: async () => 'none',
    rop2WorldSaveModalInput: () => false,
    rop2Qm: { open: false },
    rop2Mini: null,
    rop2KeyIntent,
    rop2KeyLatch: { code: -1 },
    rop2GameFrameOwnsKeys: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
    rop2Status: () => {},
    rop2RepaintAfterTap: async () => boot.session.snapshot(),
    rop2DialoguePageView,
    rop2TextBoxWrapWidth,
    rop2DialoguePaging: { key: null, pageIndex: 0, pageCount: 0, hasMore: false },
    rop2PrevWait: 'dialogue',
    rop2: boot,
    canvas,
  };
  const wired = new Function('scope', `with (scope) {
${keyFnBody}
${syncBody}
${tapBody}
const keydown = ${keydownCode};
return { advanceTap: rop2AdvanceDialogueTap, keydown };
}`)(scope);
  const pressOkKey = ({ repeat = false } = {}) => {
    let prevented = false;
    wired.keydown({
      key: 'Enter',
      repeat,
      target: null,
      preventDefault() { prevented = true; },
      stopPropagation() {},
    });
    return { prevented, softkeyTap: canvas.dataset.rop2SoftkeyTap, dialogueKey: canvas.dataset.rop2DialogueKey };
  };
  return { ...wired, pressOkKey, canvas };
}

test('S01-V03: guest ELF words prove EventMgr_keyPressedInTextBox never calls EventMgr_PauseText(1)', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const word = (addr) => BIN.readUInt32LE(addr);
  // EventMgr_keyPressedInTextBox @0x3d1f8:
  //   0x3d228: cmp r3, #1 (_iPauseState == 1)
  //   0x3d270: ldr r3, [r4, #0x8c]; 0x3d274: str r3, [r4, #0x88] (+0x88 := +0x8c)
  //   0x3d278: pop {r4, r5, r6, pc} (returns immediately without calling PauseText(1))
  //   0x3d27c: mov r0, #0; pop {r4, r5, r6, lr}; b EventMgr_PauseText @0x3981c
  assert.equal(word(0x3d228), 0xe3530001, '0x3d228: cmp r3,#1');
  assert.equal(word(0x3d270), 0xe594308c, '0x3d270: ldr r3,[r4,#0x8c]');
  assert.equal(word(0x3d274), 0xe5843088, '0x3d274: str r3,[r4,#0x88]');
  assert.equal(word(0x3d278), 0xe8bd8070, '0x3d278: pop {r4, r5, r6, pc}');
  assert.equal(word(0x3d27c), 0xe3a00000, '0x3d27c: mov r0,#0');
  assert.equal(word(0x3d284), 0xeafff164, '0x3d284: b 0x3981c <EventMgr_PauseText>');
  // HF_DrawTextAnchorH2 @0x55de0: mov r0,#1; bl 0x3981c <EventMgr_PauseText>
  assert.equal(word(0x55de0), 0xe3a00001, '0x55de0: mov r0,#1');
  assert.equal(word(0x55de4), 0xebff8e8c, '0x55de4: bl 0x3981c <EventMgr_PauseText>');
});

test('S01-V03: shipped scene 48 f11 op38 text 23 — two OK keys in one frame skip the pause and close; one OK per frame pauses', async () => {
  // Reach scene 48 condition 8 branch 0 (use item 65 on zone 8 -> function 11 -> op38 text 23).
  const reachText23 = () => bootAtSceneText(48, (s) => {
    s.game.useData[0] = 65;
    s.setItemCursor(65);
    assert.equal(s.dispatchEvent(2, 8), true);
  }, 23);

  // Schedule A: two OK keys inside one 50 ms frame while typing before '`'.
  {
    const { boot, s } = await reachText23();
    await boot.primeFrameArt();
    assert.equal(boot.dialogueInputBlocked(), false);
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick(); // creation frame sync (cursor = 0)
    boot.advanceRoomTick(); // first typing tick: 2 glyphs typed, before '`'
    const beforeKeys = boot.dialogueRevealState();
    assert.equal(beforeKeys.armed, true);
    assert.equal(beforeKeys.pauseState, 0);
    assert.ok(beforeKeys.typed > 0 && beforeKeys.typed < beforeKeys.pageLen);

    // OK #1 reveals the whole page; _iPauseState remains 0 because no frame draw ran yet.
    const k1 = host.pressOkKey({ repeat: false });
    assert.equal(k1.dialogueKey, 'reveal');
    const afterOk1 = boot.dialogueRevealState();
    assert.equal(afterOk1.typed, afterOk1.pageLen);
    assert.equal(afterOk1.pauseState, 0, 'OK #1 must not arm pauseState at key time');
    assert.equal(afterOk1.pauseSkip, 0);

    // OK #2 (auto-repeat in the same frame before next advanceRoomTick) sees pauseState == 0 and closes.
    const k2 = host.pressOkKey({ repeat: true });
    assert.equal(k2.dialogueKey, 'close');
    // Scheduled VM frame continues past text 23 to text 24.
    s.tick(50);
    assert.equal(s.dialogue?.textId, 24);
  }

  // Schedule B: one OK per 50 ms frame still arms the pause on the intervening frame draw.
  {
    const { boot, s } = await reachText23();
    await boot.primeFrameArt();
    const host = makeHostInputHarness(boot);

    boot.advanceRoomTick(); // creation frame
    boot.advanceRoomTick(); // first typing tick
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
    assert.equal(boot.dialogueRevealState().pauseState, 0);

    // Next 50 ms frame runs rop2TextBoxTick -> observeDraw (HF_DrawTextAnchorH2 @0x55de4), arming pauseState = 1.
    boot.advanceRoomTick();
    assert.equal(boot.dialogueRevealState().pauseState, 1, 'next frame draw arms pauseState = 1');

    // OK on the following frame unpauses instead of closing.
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'unpause');
    assert.equal(boot.dialogueRevealState().pauseState, 2);
    assert.equal(boot.dialogueRevealState().pauseSkip, 1);
    assert.equal(s.dialogue?.textId, 23, 'box stays open after unpausing');

    boot.advanceRoomTick();
    assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'close');
    s.tick(50);
    assert.equal(s.dialogue?.textId, 24);
  }
});

test('S01-V03: shipped scene 48 f20 op39 text 57 (two pauses) — unpausing pause #1 does not arm pause #2 before the next frame', async () => {
  const { boot, s } = await bootAtSceneText(48, (s48) => {
    setSwitchEvent(s48.game, 211, 1);
    s48.setItemCursor(-1);
    assert.equal(s48.dispatchEvent(2, 19), true);
  }, 57);
  await boot.primeFrameArt();
  const host = makeHostInputHarness(boot);

  boot.advanceRoomTick(); // creation frame
  boot.advanceRoomTick(); // first typing tick before pause #1
  // Reveal full page in frame 1, then let frame 2's draw arm pause #1 while cursor == pageLen.
  assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'reveal');
  boot.advanceRoomTick();
  assert.equal(boot.dialogueRevealState().pauseState, 1, 'paused at first backtick with full page cursor');

  // Now two OKs inside one frame: (1) unpause pause #1 -> state 2 (must NOT arm pause #2), (2) close!
  assert.equal(host.pressOkKey({ repeat: false }).dialogueKey, 'unpause');
  assert.equal(boot.dialogueRevealState().pauseState, 2, 'unpause must not arm pause #2 at key time');
  assert.equal(host.pressOkKey({ repeat: true }).dialogueKey, 'close');
  s.tick(50);
  assert.equal(s.dialogue?.textId, 58);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r3-01-event-hide-active-fraction.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r3-01-event-hide-active-fraction", async () => {
/** S02-01 (round 3) — Hiding the page folds the active wall-clock fraction on
 *  event-owned and inherited clocks before clearing the host clock anchors.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameShowNotifySM @0x5bfe8
 *     and MainFrame_GameHideNotifySM @0x5c01c (sound-only; EventMgr_HideNotify
 *     @0x39958 and EventMgr_ShowNotify @0x3995c are bare `bx lr` stubs).
 *   - EventMgr_STimerOn @0x3a484 stores duration (@0x3a4a4) and MC_knlCurrentTime
 *     start (@0x3a4a8..@0x3a4b0 at eventManager+0x3a0); EventMgr_drawSTimer
 *     @0x3d484 subtracts live wall time (@0x3d77c..@0x3d7e0) and commits the
 *     selected switch when the displayed second reaches 0 (@0x3d728..@0x3d770).
 *   - GameFrame_PlaytimePause @0x42f98 folds `now - runningStart` into _lPlayTime
 *     (@0x42fd4..@0x42ff8), and GameFrame_getCurRemainTime @0x43058 computes
 *     `limit + start - accum - now` (@0x4308c..@0x430b8) for an unpaused chapter
 *     timer armed by GameFrame_TimerOn @0x43174 (@0x43198).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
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
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function vaOff(va) {
  const phoff = BIN.readUInt32LE(28);
  const phentsize = BIN.readUInt16LE(42);
  const phnum = BIN.readUInt16LE(44);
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

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

const HOST_FN_NAMES = [
  'rop2VmFn',
  'rop2PollRoomTimerAfterInput',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

function createEventHideHarness({ sceneId, startClock = 1000 }) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(sceneId);

  let clock = startClock;
  let preTickWorkMs = 0;
  let intraTickWorkMs = 0;
  let menuOpen = false;
  const origStepMainFrame = session.stepMainFrame.bind(session);
  session.stepMainFrame = () => {
    const res = origStepMainFrame();
    if (intraTickWorkMs > 0) {
      clock += intraTickWorkMs;
      intraTickWorkMs = 0;
    }
    return res;
  };
  let selectPopup = false;
  const canvas = { dataset: {} };
  const keyLatch = createRoP2KeyLatch();
  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    noteGameFrameSetElement: () => {},
    noteEventReturnFrame: () => {},
    advanceRoomTick: () => false,
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Host: {
      pendingLoadWhat3: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        status: () => ({ mounted: false }),
        hideNotify: () => {},
        showNotify: () => {},
        networkHide: () => {},
        flushHostFrameTail: () => {},
      },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, playtimePaused: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => menuOpen,
      open: (_tab = -1, opts = {}) => {
        menuOpen = true;
        selectPopup = opts.selectPopup === true;
      },
      close: () => {
        menuOpen = false;
        selectPopup = false;
      },
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup }),
      syncExternal: () => {},
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2HostBoundary: { flush: () => {} },
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackLineY: 400,
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    rop2EventTouchFrameHead: () => {
      if (preTickWorkMs > 0) {
        clock += preTickWorkMs;
        preTickWorkMs = 0;
      }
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
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    pumpAt: async (ms, { preTickMs = 0, intraTickMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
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

function assertNoHostErrors(h) {
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined, 'no rop2HostError emitted');
  for (const [k, v] of Object.entries(h.sandbox.canvas.dataset)) {
    assert.ok(!k.endsWith('Error'), `unexpected dataset error ${k}=${v}`);
  }
}

test('S02-01 ELF words: EventMgr lifecycle callbacks leave STimer, playtime, and unpaused chapter clocks anchored to wall time', () => {
  // EventMgr_HideNotify @0x39958 / ShowNotify @0x3995c are bare bx lr stubs
  assert.equal(u32(0x39958), 0xe12fff1e, 'bx lr @0x39958 (EventMgr_HideNotify)');
  assert.equal(u32(0x3995c), 0xe12fff1e, 'bx lr @0x3995c (EventMgr_ShowNotify)');

  // EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM @0x5c01c ([sp]) and MainFrame_GameShowNotifySM @0x5bfe8 ([sp,#4])
  const gotBase = 0x39bb4 + 8 + u32(0x39bfc);
  const hideSlot = gotBase + u32(0x39c0c); // [sp] -> HideNotify
  const showSlot = gotBase + u32(0x39c04); // [sp, #4] -> ShowNotify
  assert.equal(u32(showSlot), 0x5bfe8, 'EventMgr_OnMsgEvent GOT show callback -> MainFrame_GameShowNotifySM @0x5bfe8');
  assert.equal(u32(hideSlot), 0x5c01c, 'EventMgr_OnMsgEvent GOT hide callback -> MainFrame_GameHideNotifySM @0x5c01c');

  // EventMgr_STimerOn @0x3a484 and EventMgr_STimerPause(0) @0x3a25c stamp MC_knlCurrentTime at the operation instant
  assert.equal(u32(0x3a4a8), 0xeb00fdaf, 'bl MC_knlCurrentTime @0x3a4a8 in EventMgr_STimerOn');
  assert.equal(u32(0x3a4b0), 0xe18500f3, 'strd r0, [r5, r3] @0x3a4b0 (eventManager+0x3a0 start)');
  assert.equal(u32(0x3a298), 0xeb00fe33, 'bl MC_knlCurrentTime @0x3a298 in EventMgr_STimerPause(0)');
  assert.equal(u32(0x3a2a0), 0xe18400f3, 'strd r0, [r4, r3] @0x3a2a0 (eventManager+0x3a0 resume)');

  // EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime (@0x3d798) and commits on displayed sec == 0 (@0x3d728..@0x3d770)
  assert.equal(u32(0x3d798), 0xeb00f0f3, 'bl MC_knlCurrentTime @0x3d798 in EventMgr_drawSTimer');
  assert.equal(u32(0x3d764), 0xeb000be3, 'bl GameData_setSelectSwitch @0x3d764 on STimer timeout');

  // GameFrame_TimerOn @0x43174, GameFrame_PlaytimePause @0x42f98, and GameFrame_getCurRemainTime @0x43058
  assert.equal(u32(0x4318c), 0xeb00da76, 'bl MC_knlCurrentTime @0x4318c in GameFrame_TimerOn');
  assert.equal(u32(0x43198), 0xe1c501f8, 'strd r0, [r5, #0x18] @0x43198 in GameFrame_TimerOn');
  assert.equal(u32(0x42fd4), 0xeb00dae4, 'bl MC_knlCurrentTime @0x42fd4 in GameFrame_PlaytimePause');
  assert.equal(u32(0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');
});

test('S02-01 shipped SCR_M_08 timed choice: hiding at 1025 after 1000 anchor folds 25 ms into STimer and playtime, committing switch 14 at 15010', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_08 function 5 offset 64 is opcode 65 [15, 19, 20, 21, 14, 15].
  const chunk5 = scenario.byScene.get(8).functions.chunks.find((c) => c.id === 5);
  const fn5Ins = decodeRoP2Function(chunk5.hex, { mapId: 8, chunkId: 5 });
  const op65Site = fn5Ins.find((ins) => ins.offset === 64);
  assert.equal(op65Site?.opcode, 65);
  assert.deepEqual(Array.from(op65Site?.operands ?? []), [15, 19, 20, 21, 14, 15]);

  async function reachScene8TimedChoiceAnchored({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t);
      assertNoHostErrors(h);
    }
    assert.equal(h.session.wait, null, 'scene 8 entry settled to idle room');
    assert.equal(h.session.inspect(6), true, 'normal inspection 6 selects chunk 6 -> function 5');

    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t, { preTickMs: t === 3850 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    assert.ok(t > 1000, 'reached shipped SCR_M_08 timed choice on a scheduled host pump frame');
    assert.equal(h.session.wait, 'select', 'reached shipped SCR_M_08 timed choice');
    assert.deepEqual(h.session.select.selectIds, [14, 15]);
    assert.equal(h.session.select.timerElapsedMs, 0);
    return { h, anchor: t };
  }

  // 1) Default row 0 commits switch 14 at resumed draw anchor + 14010 (+25 pre-hide, +13975 hidden, +10 resumed).
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    assert.equal(h.rop2.lastClockSampleAt, anchor);
    const playBase = h.session.game.playTimeMs;

    h.hideAt(anchor + 25);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 25, 'hide folds 25 ms pre-hide active fraction into STimer');
    assert.equal(h.session.select.closePhase, 0, 'hide does not commit timeout');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(h.session.game.playTimeMs - playBase, 25, 'hide folds 25 ms pre-hide active fraction into _lPlayTime');

    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'show adds 13,975 ms hidden gap without committing');
    assert.equal(h.session.select.closePhase, 0, 'show leaves selection open until EventMgr_Render');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'show accrues hidden gap onto _lPlayTime');

    await h.pumpAt(anchor + 14010);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14010, 'resumed draw reaches native 14,010 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'displayed second == 0 commits select switch 14');
    assert.ok(h.session.select.closePhase >= 1, 'timeout enters close phase');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime includes full 14,010 ms');
  }

  // 2) Pre-render row move after show (before anchor + 14010 draw) is accepted and commits row 1 (switch 15).
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    h.hideAt(anchor + 25);
    await h.showAt(anchor + 14000);
    const moved = h.session.moveSelectCursor(1);
    assert.equal(moved.moved, true, 'row move accepted before first resumed EventMgr_Render');
    await h.pumpAt(anchor + 14010);
    assertNoHostErrors(h);
    assert.equal(getSwitchSelect(h.session.game, 14), 0);
    assert.equal(getSwitchSelect(h.session.game, 15), 1, 'timeout commits updated row 1');
  }

  // 3) Notebook-paused choice (EventMgr_STimerPause(1) @0x3a25c + selectPopup GameMenu):
  //    STimer stays frozen across hide/show while inherited _lPlayTime folds the 25 ms pre-hide fraction.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    const playBase = h.session.game.playTimeMs;
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    h.hideAt(anchor + 25);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 0, 'paused STimer does not accrue on hide');
    assert.equal(h.session.game.playTimeMs - playBase, 25, 'selectPopup menu folds 25 ms pre-hide playtime');
    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 0, 'paused STimer stays frozen across hidden gap');
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'selectPopup menu accrues hidden gap onto playtime');
  }
});

test('S02-01 shipped SCR_M_08 pre-tick work: hiding at anchor+75 after 20 ms pre-tick work folds 75 ms and commits switch 14 at anchor+14010', async () => {
  setRoP2FrameSliceMs(50);

  async function reachScene8TimedChoiceAnchored({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t);
      assertNoHostErrors(h);
    }
    assert.equal(h.session.inspect(6), true);
    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.requestDialogueAdvance(() => true);
      } else if (h.session.wait === 'popup') {
        h.session.dismissPopup();
      }
      t += 50;
      await h.pumpAt(t, { preTickMs: t === 3850 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    return { h, anchor: t };
  }

  // 1) Round-2 witness (MyTimer_timerCB @0x68c60 -> EventMgr_Render @0x3fb08 -> EventMgr_drawSTimer @0x3d484):
  //    already-running choice frame at anchor + 50 with 20 ms pre-tick work charges [anchor, anchor + 50]
  //    in tick(), and S18-R3-02's drawSTimer Render sample (@0x3d798) adds the 20 ms Process work:
  //    the draw reads [anchor, anchor + 70] = 70 ms. Hiding at anchor + 75 then folds
  //    [anchor + 70, anchor + 75] = 5 ms (total 75 ms, NOT 55 ms) and commits switch 14 at
  //    resumed draw anchor + 14010.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored();
    const playBase = h.session.game.playTimeMs;

    await h.pumpAt(anchor + 50, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 70,
      'the drawSTimer Render sample charges the 50 ms slice plus the 20 ms pre-tick Process work');

    h.hideAt(anchor + 75);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 75, 'hide at anchor + 75 reaches native 75 ms (not 55 ms)');
    assert.equal(h.session.game.playTimeMs - playBase, 75, 'playtime at anchor + 75 reaches native 75 ms (not 55 ms)');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.showAt(anchor + 14000);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'show at anchor + 14000 reaches 14,000 ms');
    assert.equal(h.session.game.playTimeMs - playBase, 14000, 'playtime at anchor + 14000 reaches 14,000 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.pumpAt(anchor + 14010, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14030,
      'resumed draw at anchor + 14010 + 20 ms Process work reads the native 14,030 ms Render sample');
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'EventMgr_drawSTimer @0x3d764 commits switch 14 at the 14,030 ms draw');
    assert.ok(h.session.select.closePhase >= 1, 'timeout enters close phase');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');
  }

  // 2) Separate genuine arm/resume anchors (EventMgr_STimerOn @0x3a4a8 / EventMgr_STimerPause(0) @0x3a298):
  //    when op65 arms or STimerPause(0) resumes after 20 ms of pre-tick work, already-running playtime
  //    keeps frameHeadAt while STimer records its real wall arm/resume timestamp.
  {
    const { h, anchor } = await reachScene8TimedChoiceAnchored({ armPreTickMs: 20 });
    const playAtArm = h.session.game.playTimeMs;

    // Next frame at anchor + 50 without hide deducts the 20 ms pre-arm offset from STimer and
    // adds the S18-R3-02 Render sample (15 ms pre-tick) -> [anchor + 20, anchor + 65] = 45 ms:
    await h.pumpAt(anchor + 50, { preTickMs: 15 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 45, 'next frame charges [anchor + 20, anchor + 65] = 45 ms to STimer');
    assert.equal(h.session.game.playTimeMs - playAtArm, 50, 'already-running playtime charges full [anchor, anchor + 50] = 50 ms');

    // Pause over selectPopup menu, close menu, and resume on anchor + 150 with 20 ms pre-tick work:
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    await h.pumpAt(anchor + 100, { preTickMs: 10 });
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 45);
    h.sandbox.rop2Menu.close();

    await h.pumpAt(anchor + 150, { preTickMs: 20 }); // EventMgr_STimerPause(0) resumes at anchor + 170
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerPaused, false);
    assert.equal(h.session.select.timerElapsedMs, 45, 'resume frame charges 0 ms to STimer');

    const playBeforeHide = h.session.game.playTimeMs;
    h.hideAt(anchor + 195);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 70, 'hide at anchor + 195 folds [anchor + 170, anchor + 195] = 25 ms onto STimer');
    assert.equal(h.session.game.playTimeMs - playBeforeHide, 45, 'hide at anchor + 195 folds [anchor + 150, anchor + 195] = 45 ms onto playtime');
  }
});

test('S02-01 shipped SCR_M_126 unpaused chapter timer and repeated hides keep every pre-hide active fraction', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_126 function 0 offset 108 starts op28 [3] (180,000 ms) and yields on op54 at offset 113.
  const chunk0 = scenario.byScene.get(126).functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 126, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 108)?.opcode, 28);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 108)?.operands ?? []), [3]);
  assert.equal(fn0Ins.find((ins) => ins.offset === 113)?.opcode, 54);

  const h = createEventHideHarness({ sceneId: 126, startClock: 2550 });
  let t = 2550;
  await h.pumpAt(t);
  assertNoHostErrors(h);

  // Drive first-entry dialogue/delays solely through the real host pump until op28[3] arms at t = 10050.
  let guard = 0;
  while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.advanceDialogue();
      continue;
    }
    if (h.session.wait === 'popup') {
      h.session.dismissPopup();
      continue;
    }
    t += 50;
    await h.pumpAt(t);
    assertNoHostErrors(h);
  }
  const anchor = t;
  assert.equal(anchor, 10050, 'shipped scene 126 op28[3] armed on the t = 10050 host pump frame');
  assert.equal(h.session.game.timer2.limitMs, 180000, 'shipped scene 126 entry armed 180,000 ms chapter timer');
  assert.equal(h.session.game.timer2.paused, false, 'entry-armed chapter timer runs unpaused during the event');
  assert.equal(h.session.game.timer2.elapsedMs, 0, 'freshly armed chapter timer starts at 0 ms elapsed');
  assert.notEqual(h.session.wait, null, 'scene 126 entry event is still active on op54 yield');
  const playBase = h.session.game.playTimeMs;

  // Same 25 ms pre-hide + 13,975 ms hidden + 10 ms resumed witness
  // -> 14,010 ms elapsed => 165,990 ms remaining and +14,010 ms playtime.
  h.hideAt(anchor + 25);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'hide folds 25 ms into unpaused event chapter timer');
  assert.equal(h.session.game.playTimeMs - playBase, 25);

  await h.showAt(anchor + 14000);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 166000, 'show folds 13,975 ms hidden gap');
  assert.equal(h.session.game.playTimeMs - playBase, 14000);

  await h.pumpAt(anchor + 14010);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed event frame reaches native 165,990 ms remaining');
  assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');

  // Repeated hide before the next 10 ms frame after show: +12 ms pre-hide + 78 ms hidden + 6 ms pre-hide + 94 ms hidden = +190 ms -> 14,200 ms total.
  h.hideAt(anchor + 14022);
  await h.showAt(anchor + 14100);
  h.hideAt(anchor + 14106);
  await h.showAt(anchor + 14200);
  assertNoHostErrors(h);
  assert.equal(h.session.snapshot().timer2.remainingMs, 180000 - 14200, 'back-to-back hides preserve every pre-hide active fraction');
  assert.equal(h.session.game.playTimeMs - playBase, 14200);
});

test('S02-01 shipped SCR_M_126 pre-tick work: running event chapter timer folds from charged frame head while op28 arm retains real wall anchor', async () => {
  setRoP2FrameSliceMs(50);

  async function reachScene126Timer({ armPreTickMs = 0 } = {}) {
    const h = createEventHideHarness({ sceneId: 126, startClock: 2550 });
    let t = 2550;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.advanceDialogue();
        continue;
      }
      if (h.session.wait === 'popup') {
        h.session.dismissPopup();
        continue;
      }
      t += 50;
      await h.pumpAt(t, { preTickMs: t === 10050 ? armPreTickMs : 0 });
      assertNoHostErrors(h);
    }
    return { h, anchor: t };
  }

  // 1) Already-running chapter timer at anchor + 50 with 20 ms pre-tick work:
  //    hiding at anchor + 75 folds [anchor + 50, anchor + 75] = 25 ms -> 75 ms elapsed (179,925 ms remaining).
  {
    const { h, anchor } = await reachScene126Timer();
    const playBase = h.session.game.playTimeMs;

    await h.pumpAt(anchor + 50, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179950);

    h.hideAt(anchor + 75);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179925, 'hide at anchor + 75 reaches native 179,925 ms remaining (75 ms elapsed)');
    assert.equal(h.session.game.playTimeMs - playBase, 75, 'playtime reaches native 75 ms');

    await h.showAt(anchor + 14000);
    await h.pumpAt(anchor + 14010, { preTickMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed event frame reaches native 165,990 ms remaining');
    assert.equal(h.session.game.playTimeMs - playBase, 14010, 'playtime reaches native 14,010 ms');
  }

  // 2) Mid-frame op28[3] arm (GameFrame_TimerOn @0x43174 -> MC_knlCurrentTime @0x4318c) after 20 ms pre-tick work:
  //    playtime keeps frameHeadAt (anchor), while chapter timer retains its genuine wall arm (anchor + 20).
  {
    const { h, anchor } = await reachScene126Timer({ armPreTickMs: 20 });
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(anchor + 45);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'newly armed chapter timer folds [anchor + 20, anchor + 45] = 25 ms');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [anchor, anchor + 45] = 45 ms');
  }
});

test('S02-01 intra-tick arm/resume anchors: work INSIDE tick before op28, op65, or STimerPause(0) stamps the real operation instant', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Shipped SCR_M_126 fn 0 offset 108 (GameFrame_TimerOn @0x4318c/@0x43198):
  //    tick at 10550, 20 ms work INSIDE tick before op28[3] at 10570, hide at 10595
  //    -> remainingMs = 179,975 (native 25 ms elapsed, NOT pre-tick 45 ms -> 179,955).
  {
    const h = createEventHideHarness({ sceneId: 126, startClock: 3050 });
    let t = 3050;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.advanceDialogue();
        continue;
      }
      if (h.session.wait === 'popup') {
        h.session.dismissPopup();
        continue;
      }
      t += 50;
      await h.pumpAt(t, { intraTickMs: t === 10550 ? 20 : 0 });
      assertNoHostErrors(h);
    }
    assert.equal(t, 10550, 'tick entered at 10550 while op28[3] executed after 20 ms intra-tick work at 10570');
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(10595);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179975, 'hide at 10595 folds [10570, 10595] = 25 ms -> 179,975 ms remaining');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [10550, 10595] = 45 ms');

    await h.showAt(24570);
    await h.pumpAt(24580);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 165990, 'resumed draw at 24580 reaches native 165,990 ms remaining (14,010 ms elapsed since 10570)');
  }

  // 2) Shipped SCR_M_126 without hide: intra-tick 20 ms offset before op28[3] at 10570
  //    deducts 20 ms on the following 10600 tick ([10570, 10600] = 30 ms -> 179,970 ms remaining).
  {
    const h = createEventHideHarness({ sceneId: 126, startClock: 3050 });
    let t = 3050;
    await h.pumpAt(t);
    let guard = 0;
    while (h.session.game.timer2.limitMs !== 180000 && guard < 400) {
      guard += 1;
      if (h.session.wait === 'dialogue') {
        h.session.advanceDialogue();
        continue;
      }
      if (h.session.wait === 'popup') {
        h.session.dismissPopup();
        continue;
      }
      t += 50;
      await h.pumpAt(t, { intraTickMs: t === 10550 ? 20 : 0 });
    }
    await h.pumpAt(10600);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 179970, 'following tick at 10600 charges only [10570, 10600] = 30 ms');
  }
});

test('S02-01 intra-tick STimer arm/resume on shipped SCR_M_08: op65 at 3870 after 3850 tick folds 25 ms at 3895 and leaves switch 14 unset at 17870', async () => {
  setRoP2FrameSliceMs(50);

  // Shipped SCR_M_08 fn 5 offset 64 (EventMgr_STimerOn @0x3a4a8/@0x3a4b0) and intra-tick STimerPause(0) (@0x3a298/@0x3a2a0):
  // tick at 3850, 20 ms work INSIDE tick before op65 at 3870, hide at 3895 -> 25 ms (NOT 45 ms);
  // show at 17860 / draw at 17870 reaches 14,000 ms (remain 1000 ms -> 1 s > 0) and leaves switch 14 unset,
  // committing switch 14 on the next draw.
  {
    const h = createEventHideHarness({ sceneId: 8, startClock: 1000 });
    let t = 1000;
    await h.pumpAt(t);
    assertNoHostErrors(h);
    let guard = 0;
    while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      t += 50;
      await h.pumpAt(t);
    }
    assert.equal(h.session.inspect(6), true);
    guard = 0;
    while (h.session.wait !== 'select' && guard < 200) {
      guard += 1;
      if (h.session.wait === 'dialogue') h.session.requestDialogueAdvance(() => true);
      else if (h.session.wait === 'popup') h.session.dismissPopup();
      t += 50;
      await h.pumpAt(t, { intraTickMs: t === 3850 ? 20 : 0 });
    }
    assert.equal(t, 3850, 'tick entered at 3850 while op65 armed STimer after 20 ms intra-tick work at 3870');
    const playAtArm = h.session.game.playTimeMs;

    h.hideAt(3895);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 25, 'hide at 3895 folds [3870, 3895] = 25 ms (not 45 ms)');
    assert.equal(h.session.game.playTimeMs - playAtArm, 45, 'already-running playtime folds [3850, 3895] = 45 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.showAt(17860);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 13990, 'show at 17860 adds 13,965 ms hidden gap -> 13,990 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    await h.pumpAt(17870);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'draw at 17870 reaches 14,000 ms (1000 ms remaining -> 1 s > 0)');
    assert.equal(getSwitchSelect(h.session.game, 14), 0, 'switch 14 remains unset at 14,000 ms elapsed');
    assert.equal(h.session.select.closePhase, 0, 'choice stays open at 14,000 ms elapsed');

    // Pause over selectPopup menu, close menu, and resume on 17920 with 20 ms work INSIDE tick before STimerPause(0) at 17940:
    h.session.setSelectTimerPaused(true);
    h.sandbox.rop2Menu.open(-1, { selectPopup: true });
    await h.pumpAt(17920);
    assert.equal(h.session.select.timerElapsedMs, 14000);
    h.sandbox.rop2Menu.close();

    await h.pumpAt(17970, { intraTickMs: 20 }); // STimerPause(0) resumes at 17990
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerPaused, false);
    assert.equal(h.session.select.timerElapsedMs, 14000, 'resume frame charges 0 ms and does not expire at 14,000 ms');
    assert.equal(getSwitchSelect(h.session.game, 14), 0);

    h.hideAt(17995);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14005, 'hide at 17995 folds [17990, 17995] = 5 ms from intra-tick STimerPause(0) anchor');
    await h.showAt(17995);
    await h.pumpAt(18005);
    assertNoHostErrors(h);
    assert.equal(h.session.select.timerElapsedMs, 14015);
    assert.equal(getSwitchSelect(h.session.game, 14), 1, 'subsequent resumed draw past 14,000 ms commits switch 14');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s02-r3-v01-room-timer-render-poll.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s02-r3-v01-room-timer-render-poll", async () => {
/** S02-V01 (round 3) — Room chapter-timer polls sample the live chapter clock
 *  through the render poll (including visible work since the frame head) and
 *  advance the chapter clock anchor without double-charging on the next frame
 *  or on a post-poll background hide.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Process @0x458b4 runs input/KeyProc (@0x458e4) and unpauses a
 *     paused chapter clock via GameFrame_TimerPause(0) (@0x4594c) before
 *     MainFrame_Render reaches GameFrame_Render @0x45850.
 *   - GameFrame_Render @0x45850 runs Map_procCamera (@0x45854), Map_drawMap
 *     (@0x45858), and the HUD draws (@0x4585c..@0x45874) before calling
 *     GameFrame_drawTimer(0) at @0x45880.
 *   - GameFrame_drawTimer @0x45108 calls GameFrame_getCurRemainTime @0x43058 at
 *     @0x4511c, whose running arm (@0x4308c..@0x430b8) reads MC_knlCurrentTime
 *     (@0x43094) and returns `limit + start - accum - now`.
 *   - Strict alarm check (@0x4574c..@0x45788) compares that render-time sample
 *     against `minutes * 60000`, disarming both bytes, calling
 *     GameFrame_TimerPause(1) (@0x4579c), and dispatching
 *     EventMgr_checkAndDoEvent(-1, eventId) (@0x457b0). The running expiry arm
 *     re-samples MC_knlCurrentTime at @0x45800 for the @0x457c0 expiry check.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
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
  ...s,
  id: s.sceneId,
  conditions: s.conditions,
  functions: s.functions,
  strings: s.strings,
}));
const imgDims = new Map(Array.from({ length: 160 }, (_, i) => [i, { w: 275, h: 206 }]));

function vaOff(va) {
  const phoff = BIN.readUInt32LE(28);
  const phentsize = BIN.readUInt16LE(42);
  const phnum = BIN.readUInt16LE(44);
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
  'rop2VmFn',
  'rop2PollRoomTimerAfterInput',
  'rop2MenuInheritsPlaytime',
  'rop2AccrueInheritedMenuPlaytime',
  'openRoP2NativeMenu',
  'rop2GameSlice',
  'rop2PaintFrame',
  'rop2FrameOwnerOnce',
  'rop2Pump',
  'rop2OnAppHide',
  'rop2OnAppShow',
];
const HOST_DECLS = extractDeclarations(appSrc, HOST_FN_NAMES);

async function flushMicrotasks(turns = 12) {
  for (let i = 0; i < turns; i += 1) {
    await Promise.resolve();
  }
}

function createRoomPollHarness({ sceneId = 24, startClock = 1000 } = {}) {
  const session = new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: imgDims,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
  session.loadMap(sceneId);

  let clock = startClock;
  let preTickWorkMs = 0;
  let intraTickWorkMs = 0;
  let visibleWorkMs = 0;
  const origStepMainFrame = session.stepMainFrame.bind(session);
  session.stepMainFrame = () => {
    const res = origStepMainFrame();
    if (intraTickWorkMs > 0) {
      clock += intraTickWorkMs;
      intraTickWorkMs = 0;
    }
    return res;
  };
  let openMenuDuringKeyProc = false;
  let menuOpen = false;
  let selectPopup = false;
  const canvas = { dataset: {} };
  const keyLatch = createRoP2KeyLatch();

  const rop2 = {
    session,
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    lastClockSampleAt: 0,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    collSaveBusy: false,
    dialogueInputBlocked: () => false,
    isScenePaintPending: () => false,
    primeFrameArt: () => {},
    noteDialogueArt: () => {},
    syncSceneFromVm: () => {},
    noteGameFrameSetElement: () => {},
    noteEventReturnFrame: () => {},
    advanceRoomTick: () => {
      if (visibleWorkMs > 0) {
        clock += visibleWorkMs;
        visibleWorkMs = 0;
      }
      return false;
    },
    takeRoomCursorOkDone: () => false,
    roomCursorOkBusy: () => false,
    tickGameFrameSitu: () => false,
  };

  const sandbox = {
    Date: { now: () => clock },
    Math,
    Number,
    Boolean,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
    renderer: { present: () => {} },
    hostCtx: { gameTickMs: 50 },
    rop2,
    rop2Host: {
      pendingLoadWhat3: null,
      audio: { handle: () => {}, suspend: () => {}, resume: () => {} },
      title: {
        tick: () => {},
        status: () => ({ mounted: false }),
        hideNotify: () => {},
        showNotify: () => {},
        networkHide: () => {},
        flushHostFrameTail: () => {},
      },
      select: { tick: () => {} },
      acquisition: { tick: () => {} },
      gameover: { stepFrame: () => {}, status: () => ({ mounted: false, playtimePaused: false }) },
      credits: { stepFrame: () => {}, status: () => ({ mounted: false }) },
    },
    rop2CollectionHub: { tick: () => {}, status: () => ({ mounted: false, artPending: false }) },
    rop2Menu: {
      isOpen: () => menuOpen,
      open: (_tab = -1, opts = {}) => {
        menuOpen = true;
        selectPopup = opts?.selectPopup === true;
      },
      close: () => {
        menuOpen = false;
        selectPopup = false;
      },
      snapshot: () => ({ overview: true, installed: null, tab: 0, selectPopup }),
      syncExternal: () => {},
      advanceNetManage: () => {},
      networkHide: () => {},
    },
    rop2Qm: { open: false },
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: keyLatch,
    rop2TakeTouchPoint,
    rop2HostBoundary: { flush: () => {} },
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2FirstDrawPending: false,
    rop2MenuClosedRepaintPending: false,
    rop2MenuAnimPending: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2OptOverlay: null,
    rop2Mini: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuArt: {},
    globalFrame: 0,
    ROP2_DRAW_BACK: { closed: 400 },
    rop2DrawBackLineY: 400,
    rop2DrawBackOpen: () => {},
    rop2DrawBackStep: () => {},
    rop2MenuScheduledStep: () => {},
    rop2MenuRenderTailTouch: () => {},
    renderRoP2MenuFrame: async () => {},
    ensureRoP2MenuArt: async () => ({}),
    rop2KeywordAccessBytes: () => [0, 0, 0, 2],
    getRoP2FrameSliceMs,
    setRoP2FrameSliceMs,
    installRoP2DefaultFrameRate,
    restoreRoP2DefaultFrameSliceMs,
    setRoP2NetworkCadence: () => {},
    requestAnimationFrame: () => {},
    rop2RepaintAfterTap: () => Promise.resolve(session.snapshot()),
    rop2RepaintScheduled: () => Promise.resolve(session.snapshot()),
    paintRoP2Overlays: () => {},
    paintRoP2RoomTimerHud: () => {},
    rop2EventTouchFrameHead: () => {
      if (preTickWorkMs > 0) {
        clock += preTickWorkMs;
        preTickWorkMs = 0;
      }
    },
    rop2WorldTouchFrameHead: () => {},
    rop2GameFrameKeyProcFrame: () => {
      if (openMenuDuringKeyProc) {
        openMenuDuringKeyProc = false;
        void sandbox.openRoP2NativeMenu();
      }
    },
    rop2ReplayLatchedWorldOk: () => {},
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2: (cursor) => ({ cursor, edgeDir: -1, hover: null }),
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2ConsumeMenuHandoff: () => false,
    ensureRoP2GameOverMount: () => {},
    ensureRoP2CreditsMount: () => {},
  };

  vm.createContext(sandbox);
  vm.runInContext(HOST_FN_NAMES.map((n) => HOST_DECLS.get(n)).join('\n\n'), sandbox);

  return {
    session,
    sandbox,
    rop2,
    latchMenuOpenForNextFrame: () => {
      openMenuDuringKeyProc = true;
    },
    openMenuNow: () => sandbox.openRoP2NativeMenu(),
    closeMenuNow: () => {
      sandbox.rop2Menu.close();
      sandbox.rop2FirstDrawPending = true;
    },
    pumpAt: async (ms, { preTickMs = 0, intraTickMs = 0, workMs = 0 } = {}) => {
      clock = ms;
      preTickWorkMs = preTickMs;
      intraTickWorkMs = intraTickMs;
      visibleWorkMs = workMs;
      sandbox.rop2Pump();
      await flushMicrotasks();
    },
    hideAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppHide();
    },
    showAt: (ms) => {
      clock = ms;
      sandbox.rop2OnAppShow();
    },
  };
}

function assertNoHostErrors(h) {
  assert.equal(h.sandbox.canvas.dataset.rop2HostError, undefined, 'no rop2HostError emitted');
  for (const [k, v] of Object.entries(h.sandbox.canvas.dataset)) {
    assert.ok(!k.endsWith('Error'), `unexpected dataset error ${k}=${v}`);
  }
}

async function settleScene24ToAnchoredIdle(startClock = 1000) {
  const h = createRoomPollHarness({ sceneId: 24, startClock });
  let t = startClock;
  await h.pumpAt(t);
  let guard = 0;
  while ((h.session.wait !== null || (h.session.funcQueue?.length ?? 0) > 0) && guard < 400) {
    guard += 1;
    if (h.session.wait === 'dialogue') {
      h.session.requestDialogueAdvance(() => true);
    } else if (h.session.wait === 'popup') {
      h.session.dismissPopup();
    } else if (h.session.wait === 'select') {
      h.session.respondSelect(0);
    }
    t += 50;
    await h.pumpAt(t);
  }
  // Run the post-retire first idle GameFrame callback so rop2FrameLastSample
  // and rop2.chapterClockSampleAt are cleanly anchored with 0 ms elapsed.
  t += 50;
  await h.pumpAt(t);
  assertNoHostErrors(h);
  assert.equal(h.session.wait, null, 'scene 24 settled to idle GameFrame');
  assert.equal(h.session.game.timer2.limitMs, 600000);
  assert.equal(h.session.game.timer2.paused, false);
  assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
  assert.equal(h.session.game.timer2.tickAlarmEventId, 18);
  const baseElapsed = h.session.game.timer2.elapsedMs;
  const basePlay = h.session.game.playTimeMs;
  return { h, anchor: t - baseElapsed, frameAt: t, baseElapsed, basePlay };
}

test('S02-V01 ELF words: GameFrame_Render polls GameFrame_drawTimer -> GameFrame_getCurRemainTime at render wall time after Process/KeyProc', () => {
  // GameFrame_Process @0x458b4: KeyProc @0x458e4 and TimerPause(0) @0x4594c -> @0x430f4/@0x430f8
  assert.equal(u32(0x458e4), 0xebfffd14, 'bl GameFrame_KeyProc @0x458e4 in GameFrame_Process');
  assert.equal(u32(0x4594c), 0xebfff5db, 'bl GameFrame_TimerPause @0x4594c in GameFrame_Process');
  assert.equal(u32(0x430f4), 0xeb00da9c, 'bl MC_knlCurrentTime @0x430f4 in GameFrame_TimerPause(0)');
  assert.equal(u32(0x430f8), 0xe1c401f8, 'strd r0, [r4, #0x18] @0x430f8 in GameFrame_TimerPause(0)');

  // GameFrame_Render @0x45850: Map_drawMap @0x45858 precedes GameFrame_drawTimer(0) @0x45880
  assert.equal(u32(0x45858), 0xeb006612, 'bl Map_drawMap @0x45858 in GameFrame_Render');
  assert.equal(u32(0x45880), 0xebfffe20, 'bl GameFrame_drawTimer @0x45880 in GameFrame_Render');

  // GameFrame_getCurRemainTime @0x43058: running arm samples MC_knlCurrentTime @0x43094
  assert.equal(u32(0x43094), 0xeb00dab4, 'bl MC_knlCurrentTime @0x43094 in GameFrame_getCurRemainTime');

  // GameFrame_drawTimer @0x45108: entry getCurRemainTime @0x4511c, strict alarm < @0x45788,
  // TimerPause(1) @0x4579c, checkAndDoEvent @0x457b0, and second expiry sample @0x45800
  assert.equal(u32(0x4511c), 0xebfff7cd, 'bl GameFrame_getCurRemainTime @0x4511c in GameFrame_drawTimer');
  assert.equal(u32(0x45788), 0x9a00000c, 'bls #0x457c0 @0x45788 (strict remain < alarmMs)');
  assert.equal(u32(0x4579c), 0xebfff647, 'bl GameFrame_TimerPause @0x4579c on alarm');
  assert.equal(u32(0x457b0), 0xebffe860, 'bl EventMgr_checkAndDoEvent @0x457b0 on alarm');
  assert.equal(u32(0x45800), 0xeb00d0d9, 'bl MC_knlCurrentTime @0x45800 for expiry re-sample');
});

test('S02-V01 shipped SCR_M_24 witness: 119,990 ms at frame head + 20 ms visible work reaches 479,990 ms at render poll and fires function 41', async () => {
  setRoP2FrameSliceMs(50);

  // Verify shipped SCR_M_24 function 0 offsets 121/123 and condition chunk 18.
  const scene24 = scenario.byScene.get(24);
  const chunk0 = scene24.functions.chunks.find((c) => c.id === 0);
  const fn0Ins = decodeRoP2Function(chunk0.hex, { mapId: 24, chunkId: 0 });
  assert.equal(fn0Ins.find((ins) => ins.offset === 121)?.opcode, 28);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 121)?.operands ?? []), [10]);
  assert.equal(fn0Ins.find((ins) => ins.offset === 123)?.opcode, 29);
  assert.deepEqual(Array.from(fn0Ins.find((ins) => ins.offset === 123)?.operands ?? []), [8, 18]);
  const cond18 = scene24.conditions.chunks.find((c) => c.id === 18);
  assert.equal(cond18?.hex, 'ff020404f503002af5080029');

  // 1) Native witness: frame head at anchor + 119,990, render poll at anchor + 120,010 (+20 ms visible work)
  //    -> remainMs = 479,990 < 480,000, pauses timer, disarms alarm, and queues shipped function 41.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 119990, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 120010, 'render poll folds 20 ms visible work into elapsedMs');
    assert.equal(h.session.snapshot().timer2.remainingMs, 479990, 'remainingMs matches native 479,990 ms');
    assert.equal(h.session.game.timer2.paused, true, 'alarm calls GameFrame_TimerPause(1)');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, -1, 'alarm disarms _iTimerTickTime');
    assert.equal(h.session.game.timer2.tickAlarmEventId, -1, 'alarm disarms _iTimerTickEvtNum');

    const alarmFx = h.session.effects.find((e) => e.type === 'timerAlarm');
    assert.ok(alarmFx, 'timerAlarm effect emitted on this frame');
    assert.equal(alarmFx.eventId, 18);
    assert.equal(alarmFx.remainMs, 479990);
    assert.notEqual(h.session.wait, null, 'condition chunk 18 queued and started warning function 41');
  }

  // 2) Strict `<` boundary (@0x45784..@0x45788): frame head at anchor + 119,980 + 20 ms work
  //    = 120,000 ms elapsed (480,000 ms remaining == threshold) waits for the next poll.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 119980, { workMs: 20 });
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000);
    assert.equal(h.session.game.timer2.paused, false, 'equality does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null);

    await h.pumpAt(anchor + 120030, { workMs: 0 });
    assert.equal(h.session.snapshot().timer2.remainingMs, 479970);
    assert.equal(h.session.game.timer2.paused, true, 'subsequent poll below threshold fires alarm');
    assert.notEqual(h.session.wait, null);
  }
});

test('S02-V01 chapter render-poll anchor never double-charges across subsequent frames, hides, menu resume, or expiry', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Non-expiring visible work is not double-charged on the next frame OR on a post-poll hide.
  {
    const { h, anchor, basePlay } = await settleScene24ToAnchoredIdle(1000);

    // Frame 1 at anchor + 100 with 20 ms visible work before poll (pollAt = anchor + 120):
    await h.pumpAt(anchor + 100, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 120, 'poll at anchor + 120 includes 20 ms visible work');

    // Frame 2 at anchor + 150 with 0 ms visible work: total must be 150 ms, NOT 170 ms!
    await h.pumpAt(anchor + 150, { workMs: 0 });
    assert.equal(h.session.game.timer2.elapsedMs, 150, 'next frame charges only [120, 150], not [100, 150]');
    assert.equal(h.session.game.playTimeMs - basePlay + (h.session.game.timer2.elapsedMs - 150), h.session.game.playTimeMs - basePlay);

    // Frame 3 at anchor + 200 with 20 ms visible work (pollAt = anchor + 220), then hide at anchor + 235:
    const playAt150 = h.session.game.playTimeMs;
    await h.pumpAt(anchor + 200, { workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 220);
    h.hideAt(anchor + 235);
    assert.equal(h.session.game.timer2.elapsedMs, 235, 'post-poll hide folds only [220, 235] = 15 ms onto chapter');
    assert.equal(h.session.game.playTimeMs - playAt150, 85, 'playtime folds [150, 200] + [200, 235] = 85 ms');

    // Show at anchor + 1235 and run resumed frame (arm at 1235, fire at 1285 with 10 ms visible work -> +60 ms):
    h.showAt(anchor + 1235);
    await h.pumpAt(anchor + 1235);
    await h.pumpAt(anchor + 1285, { workMs: 10 });
    assert.equal(h.session.game.timer2.elapsedMs, 295, 'resumed frame adds 50 + 10 ms with no stale deduction');
  }

  // 2) Resume frame after GameFrame-origin menu: GameFrame_Process TimerPause(0) unpauses at frame head,
  //    and the same frame's 20 ms visible work before drawTimer is included at the render poll.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 100, { workMs: 0 });
    const elapsedBeforeMenu = h.session.game.timer2.elapsedMs;
    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(anchor + 150); // menu frame (paused)
    h.closeMenuNow();
    await h.pumpAt(anchor + 200, { workMs: 20 }); // GameFrame_Process resumes at 200, drawTimer polls at 220
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 20, 'resume frame counts its 20 ms visible work');
  }

  // 3) Input-before-poll order preserved, and visible work crossing total limit triggers expiry on that frame.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.game.timer2.tickAlarmMinutes = -1;
    h.session.game.timer2.tickAlarmEventId = -1;

    // KeyProc opening menu on the deadline frame suppresses drawTimer poll:
    h.latchMenuOpenForNextFrame();
    await h.pumpAt(anchor + 599990, { workMs: 20 });
    assert.equal(getSwitchEvent(h.session.game, 44), 0, 'KeyProc menu open prevents expiry poll');
    h.closeMenuNow();

    // Unpaused idle frame starting 10 ms before 600,000 ms and spending 15 ms visible work expires now:
    await h.pumpAt(anchor + 600040, { workMs: 15 }); // resume frame unpauses at 600040; elapsed was 599990 + 15 = 600005
    assertNoHostErrors(h);
    assert.equal(getSwitchEvent(h.session.game, 44), 1, 'visible work crossing limitMs sets expiry bit 44');
    assert.equal(h.session.game.timer2.limitMs, 0, 'GameFrame_TimerOff disarmed expired timer');
  }
});

test('S02-V01 shipped SCR_M_24 pre-tick + post-tick work: 119,970 ms at frame head + 20 ms pre-tick + 20 ms post-tick reaches 479,990 ms and dispatches chunk 18', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Reviewer witness (GameFrame_Render @0x45850 -> GameFrame_drawTimer @0x45880 -> GameFrame_getCurRemainTime @0x43058):
  //    frame head at anchor + 119,970 + 20 ms pre-tick work + 20 ms post-tick work
  //    -> elapsed 120,010 ms / remaining 479,990 ms, pauses timer, disarms alarm, dispatches chunk 18 (function 41).
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 119970, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 120010, 'render poll folds both 20 ms pre-tick and 20 ms post-tick work');
    assert.equal(h.session.snapshot().timer2.remainingMs, 479990, 'remainingMs reaches native 479,990 ms (not 480,010 ms)');
    assert.equal(h.session.game.timer2.paused, true, 'GameFrame_drawTimer @0x4579c pauses timer on alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, -1);
    assert.equal(h.session.game.timer2.tickAlarmEventId, -1);

    const alarmFx = h.session.effects.find((e) => e.type === 'timerAlarm');
    assert.ok(alarmFx, 'timerAlarm effect emitted');
    assert.equal(alarmFx.eventId, 18);
    assert.equal(alarmFx.remainMs, 479990);
    assert.notEqual(h.session.wait, null, 'condition chunk 18 dispatched shipped function 41');
  }

  // 2) Strict `<` equality boundary (@0x45784..@0x45788) with pre-tick + post-tick work:
  //    anchor + 119,960 + 20 ms pre-tick + 20 ms post-tick = 120,000 ms elapsed / 480,000 ms remaining -> no alarm.
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    await h.pumpAt(anchor + 119960, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000);
    assert.equal(h.session.game.timer2.paused, false, 'equality at 480,000 ms does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null);
  }

  // 3) Alarm precedes expiry when a single render poll crosses both thresholds (@0x45744 then @0x457c0):
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);
    h.session.effects.length = 0;

    await h.pumpAt(anchor + 599970, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    const timerFxTypes = h.session.effects
      .filter((e) => e.type === 'timerAlarm' || e.type === 'timerExpiry')
      .map((e) => e.type);
    assert.deepEqual(timerFxTypes, ['timerAlarm', 'timerExpiry'], 'GameFrame_drawTimer runs alarm (@0x45744) before expiry (@0x457c0)');
    assert.equal(getSwitchEvent(h.session.game, 44), 1);
    assert.equal(h.session.game.timer2.limitMs, 0);
  }

  // 4) Exact supplement deduction on the next tick and genuine resume anchor retention:
  {
    const { h, anchor } = await settleScene24ToAnchoredIdle(1000);

    // Running timer: anchor + 100 + 20 ms pre-tick + 20 ms post-tick = 140 ms (40 ms supplement);
    // next frame at anchor + 150 deducts that exact 40 ms supplement -> 150 ms total.
    await h.pumpAt(anchor + 100, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 140, 'running timer supplements 40 ms at render poll');

    await h.pumpAt(anchor + 150, { preTickMs: 0, workMs: 0 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 150, 'next tick deducts exact 40 ms render supplement');

    // Menu pause + resume frame with pre-tick + post-tick work:
    // GameFrame_Process TimerPause(0) (@0x4594c) resumes at anchor + 270 (250 + 20 ms pre-tick),
    // so render poll at anchor + 290 (+20 ms post-tick) charges only the 20 ms post-resume work,
    // and next frame at anchor + 300 (+15 ms pre-tick + 10 ms post-tick -> poll at 325) reaches +55 ms since 270.
    const elapsedBeforeMenu = h.session.game.timer2.elapsedMs;
    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(anchor + 200, { preTickMs: 10 });
    assertNoHostErrors(h);
    h.closeMenuNow();

    await h.pumpAt(anchor + 250, { preTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 20, 'resume frame retains real TimerPause(0) anchor (270) and supplements [270, 290] = 20 ms');

    await h.pumpAt(anchor + 300, { preTickMs: 15, workMs: 10 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, elapsedBeforeMenu + 55, 'following frame reaches exact [270, 325] = 55 ms since resume');
  }
});

test('S02-V01 intra-tick TimerPause(0) resume on shipped SCR_M_24: resume at 5720 after 5700 tick accrues 20 ms at 5740 and holds 480,000 ms equality at 125670', async () => {
  setRoP2FrameSliceMs(50);

  // 1) Reviewer witness (GameFrame_Process @0x4594c -> GameFrame_TimerPause(0) @0x430f4/@0x430f8):
  //    50 ms banked at 5600 before normal menu open, menu frame at 5650, menu close,
  //    resume frame/tick at 5700, actual TimerPause(0) after 20 ms intra-tick process work at 5720,
  //    render poll after another 20 ms at 5740 -> accrues 20 ms (70 ms total, NOT 40 ms -> 90 ms).
  //    Subsequent draw polling at 125670 (50 + (125670 - 5720) = 120,000 ms elapsed) holds remaining
  //    480,000 ms with no alarm, and the next poll crosses < 480,000 ms to dispatch chunk 18.
  {
    const { h, frameAt, baseElapsed } = await settleScene24ToAnchoredIdle(1000);
    assert.equal(frameAt, 5600);
    assert.equal(baseElapsed, 50, '50 ms banked before menu open');
    h.session.effects.length = 0;

    await h.openMenuNow();
    assert.equal(h.session.game.timer2.paused, true);
    await h.pumpAt(5650);
    assert.equal(h.session.game.timer2.elapsedMs, 50);
    h.closeMenuNow();

    await h.pumpAt(5700, { intraTickMs: 20, workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.paused, false);
    assert.equal(
      h.session.game.timer2.elapsedMs - baseElapsed,
      20,
      'resume at 5720 + render at 5740 accrues 20 ms since resume (not 40 ms from pre-tick 5700)',
    );
    assert.equal(h.session.snapshot().timer2.remainingMs, 599930);

    // Draw polling at 125670 (frame head 125650 + 20 ms render work -> 125670):
    // 50 + (125670 - 5720) = 120,000 ms elapsed -> 480,000 ms remaining (strict `<` does not fire alarm).
    await h.pumpAt(125650, { workMs: 20 });
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 480000, 'draw at 125670 reaches exact native 480,000 ms remaining');
    assert.equal(h.session.game.timer2.paused, false, '480,000 ms equality does not fire alarm');
    assert.equal(h.session.game.timer2.tickAlarmMinutes, 8);
    assert.equal(h.session.wait, null, 'chunk 18 is not dispatched at 125670');

    // Following frame at 125700 crosses < 480,000 ms and dispatches condition chunk 18 (function 41):
    await h.pumpAt(125700);
    assertNoHostErrors(h);
    assert.equal(h.session.snapshot().timer2.remainingMs, 479970);
    assert.equal(h.session.game.timer2.paused, true);
    assert.equal(h.session.effects.find((e) => e.type === 'timerAlarm')?.eventId, 18);
    assert.notEqual(h.session.wait, null, 'chunk 18 dispatched on next poll below 480,000 ms');
  }

  // 2) Next-tick deduction and post-poll hide after intra-tick TimerPause(0) resume:
  //    5700 tick -> 5720 resume -> 5740 poll (70 ms); next tick at 5750 deducts both 20 ms intra-tick
  //    offset and 20 ms render supplement -> 80 ms total; post-poll hide at 5765 folds [5750, 5765] = 15 ms -> 95 ms.
  {
    const { h } = await settleScene24ToAnchoredIdle(1000);
    await h.openMenuNow();
    await h.pumpAt(5650);
    h.closeMenuNow();

    await h.pumpAt(5700, { intraTickMs: 20, workMs: 20 });
    assert.equal(h.session.game.timer2.elapsedMs, 70);

    await h.pumpAt(5750, { workMs: 0 });
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 80, 'next tick at 5750 reaches exact 50 + (5750 - 5720) = 80 ms');

    h.hideAt(5765);
    assertNoHostErrors(h);
    assert.equal(h.session.game.timer2.elapsedMs, 95, 'hide at 5765 reaches exact 50 + (5765 - 5720) = 95 ms');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
