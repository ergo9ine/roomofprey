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
  rop2MiniGameProcessFrame,
} from '../src/ui/rop2/keylatch.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2SelectAdapter } from '../src/ui/rop2/host/select.js';
import { rop2BrowserKeyIntent } from '../src/ui/rop2/keys.js';
import {
  POPUP as ROP2_MG_POPUP,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH,
  FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
  createMiniGame,
  stepMiniGame,
  disposeMiniGame,
  applyPointer,
  miniKeyProcClearsLatch,
} from '../src/game/rop2/minigames/index.js';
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
const BIN_PATH = locatePack2Elf(ROOT);
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS, 'maps.json')) && fs.existsSync(path.join(ASSETS, 'manifest.json'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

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
