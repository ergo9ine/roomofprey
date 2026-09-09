/** S03-01 — Timer alarm paints its new room effects one frame early and drops
 *  the current frame's HUD.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - GameFrame_Render @0x45850..0x458a8:
 *     0x45854 bl Map_procCamera (@0x60410)
 *     0x45858 bl Map_drawMap (@0x5f0a8)
 *     0x4585c bl GameFrame_drawUI (@0x42b0c)
 *     0x45860 bl GameFrame_drawGameBotUI (@0x44bb0)
 *     0x45864 bl GameFrame_drawGameSituation (@0x44b58)
 *     0x45874 bl GameFrame_drawUIBack (@0x44424)
 *     0x45880 bl GameFrame_drawTimer(0) (@0x45108)
 *     0x45884..0x458a4 optional bl GameFrame_drawTitle (@0x43d44)
 *   - GameFrame_drawTimer @0x45108..0x45834:
 *     0x4511c bl GameFrame_getCurRemainTime (@0x43058) — entry remain sample
 *     0x45164..0x4573c 8x bl GM_DrawEffectClip (@0x4bd20) — timer digits drawn first
 *     0x45740..0x457bc mode==0 strict remain < _cTimerMin*60000 check:
 *       0x4579c bl GameFrame_TimerPause(1) (@0x430c0)
 *       0x457b0 bl EventMgr_checkAndDoEvent(-1, _cTimerEvent) (@0x3f938)
 *       0x457b8 bl GameFrame_KeyReleased(-5) (@0x45068)
 *   - EventMgr_checkAndDoEvent @0x3f938..0x3f988:
 *     0x3f96c bl EventMgr_tickEvent (@0x3fa04) — runs initial script batch
 *     0x3f980 bl EventMgr_OnMsgEvent (@0x39b9c) — installs EventMgr for NEXT frame
 *   - Map_setMapReverse @0x5cc48:
 *     writes [camera+0x36], read only inside Map_drawMap (@0x5ec18 / @0x5f26c),
 *     which already finished at 0x45858 before GameFrame_drawTimer ran at 0x45880.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { rop2MapViewRect, cursorInitRoP2, cursorHandoffRescanRoP2 } from '../src/game/rop2/cursor2.js';
import { createRoP2KeyLatch, ROP2_NOKEY, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import {
  getRoP2FrameSliceMs,
  setRoP2FrameSliceMs,
  installRoP2DefaultFrameRate,
  restoreRoP2DefaultFrameSliceMs,
} from '../src/game/rop2/cadence.js';
import {
  isRoP2IdleRoomOwner,
  planTimerHud,
  roP2TimerReadout,
  paintRoP2TimerHud,
} from '../src/render/rop2/room.js';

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
const assetsDir = path.join(ROOT, 'public', 'assets2');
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

async function createAlarmProductionHarness({ intraPauseExtraMs = 0 } = {}) {
  const dimsBySrc = new Map(manifestJson.images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ops = [];
  const canvas = { width: 240, height: 400, dataset: {} };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000000',
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); },
    translate(x, y) { ops.push(['translate', x, y]); },
    scale(x, y) { ops.push(['scale', x, y]); },
    beginPath() {},
    rect() {},
    fill() {},
    roundRect() {},
    fillText() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, ctx.fillStyle]); },
    drawImage(img, ...rest) { ops.push(['drawImage', img?.__id ?? 'img', ...rest]); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height]); },
  };
  const cache = new Map();
  const renderer = {
    ctx,
    cache,
    present() {},
    loadImage(src) {
      if (cache.has(src)) return cache.get(src);
      const d = dimsBySrc.get(src) ?? { width: 16, height: 16 };
      const p = Promise.resolve({
        __id: src,
        width: d.width,
        height: d.height,
        canvas: { __id: src, width: d.width, height: d.height },
        px: new Uint8ClampedArray(d.width * d.height * 4),
      });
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

  let clock = 10000;
  let dateReadsInPoll = 0;
  let inTimerPoll = false;
  const origPollRoomTimer = rop2.session.pollRoomTimer.bind(rop2.session);
  rop2.session.pollRoomTimer = (clockFn, renderDeltaMs, opts) => {
    inTimerPoll = true;
    dateReadsInPoll = 0;
    try {
      return origPollRoomTimer(clockFn, renderDeltaMs, opts);
    } finally {
      inTimerPoll = false;
    }
  };

  const timerRec = manifestJson.records.find((r) => r.name === 'i/IMG_TIMER');
  const timerMeta = manifestJson.images.find((i) => i.id === timerRec.imageIds[0]);
  const timerArt = await renderer.loadImage(timerMeta.src);
  const spaceRec = manifestJson.records.find((r) => r.name === 'i/IMG_SPACE');
  const spaceSrc = manifestJson.images.find((i) => i.id === spaceRec.imageIds[0]).src;
  const guiRec = manifestJson.records.find((r) => r.name === 'i/IMG_GUI');
  const quickSrcs = new Set([0, 1, 2, 3, 4].map((idx) => manifestJson.images.find((i) => i.id === guiRec.imageIds[idx]).src));
  const menuSrc = manifestJson.images.find((i) => i.id === guiRec.imageIds[12]).src;

  const sandbox = {
    Date: {
      now: () => {
        if (inTimerPoll) {
          dateReadsInPoll += 1;
          if (dateReadsInPoll >= 1 && intraPauseExtraMs > 0) {
            return clock + intraPauseExtraMs;
          }
        }
        return clock;
      },
    },
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    JSON,
    Error,
    gate: { isCurrent: () => true },
    token: 1,
    canvas,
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
    rop2QmTick: () => {},
    rop2QuickMenuArtBlocked: () => false,
    rop2KeyLatch: createRoP2KeyLatch(),
    ROP2_NOKEY,
    rop2TakeTouchPoint,
    rop2AppHidden: false,
    rop2GameStarted: true,
    rop2RouteBusy: false,
    rop2ScenePaintInFlight: false,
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
    rop2WorldOkDue: false,
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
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
    rop2WorldNavStale: () => false,
    rop2ResetWorldNav: () => {},
    rop2PublishNavCursor: () => {},
    rop2PublishRoomCursor: () => {},
    cursorHandoffRescanRoP2,
    rop2WorldData: () => ({}),
    rop2RunWorldOkDone: () => {},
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
  }

  function advanceClock(ms) {
    clock += ms;
  }

  return {
    rop2,
    sandbox,
    ops,
    roomPaints,
    timerSrc: timerMeta.src,
    spaceSrc,
    quickSrcs,
    menuSrc,
    flushRepaints,
    advanceClock,
    getClock: () => clock,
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

test('S03-01 ELF words: GameFrame_Render @0x45850 draws Map_drawMap and HUD before GameFrame_drawTimer @0x45880 dispatches alarm @0x457b0', (t) => {
  if (!BIN) {
    t.diagnostic('guest ELF not present: word pins skipped');
    return;
  }
  // GameFrame_Render @0x45850 call order:
  assert.equal(branchTarget(0x45854), 0x60698, '0x45854 bl Map_procCamera');
  assert.equal(branchTarget(0x45858), 0x5f0a8, '0x45858 bl Map_drawMap');
  assert.equal(branchTarget(0x4585c), 0x42b0c, '0x4585c bl GameFrame_drawUI');
  assert.equal(branchTarget(0x45860), 0x44bb0, '0x45860 bl GameFrame_drawGameBotUI');
  assert.equal(branchTarget(0x45864), 0x44b58, '0x45864 bl GameFrame_drawGameSituation');
  assert.equal(branchTarget(0x45874), 0x44424, '0x45874 bl GameFrame_drawUIBack');
  assert.equal(branchTarget(0x45880), 0x45108, '0x45880 bl GameFrame_drawTimer');
  assert.equal(branchTarget(0x458a4), 0x43d44, '0x458a4 b GameFrame_drawTitle');

  // GameFrame_drawTimer @0x45108: entry remain sample -> 8 digit blits -> alarm dispatch -> expiry dispatch
  assert.equal(branchTarget(0x4511c), 0x43058, '0x4511c bl GameFrame_getCurRemainTime');
  assert.equal(branchTarget(0x4573c), 0x4bcc0, '0x4573c last bl GM_DrawEffectClip before alarm check');
  assert.equal(branchTarget(0x4579c), 0x430c0, '0x4579c bl GameFrame_TimerPause');
  assert.equal(branchTarget(0x457b0), 0x3f938, '0x457b0 bl EventMgr_checkAndDoEvent (alarm)');
  assert.equal(branchTarget(0x457b8), 0x45068, '0x457b8 bl GameFrame_KeyReleased(-5)');
  assert.equal(branchTarget(0x457f4), 0x3f938, '0x457f4 bl EventMgr_checkAndDoEvent (expiry)');

  // EventMgr_checkAndDoEvent @0x3f938 runs one tickEvent and installs EventMgr for next frame
  assert.equal(branchTarget(0x3f96c), 0x3fa04, '0x3f96c bl EventMgr_tickEvent');
  assert.equal(branchTarget(0x3f980), 0x39b9c, '0x3f980 bl EventMgr_OnMsgEvent');
});

test('S03-01 production host + boot on shipped SCR_M_126: alarm frame holds pre-alarm room, flashlight, cursor, HUD and entry-sampled digits until next slice', async () => {
  // intraPauseExtraMs = 35 verifies GameFrame_drawTimer @0x4511c entry-sampled digits
  // paint 00:59:99 (remain 59990 ms) even when GameFrame_TimerPause(1) @0x4579c
  // resamples MC_knlCurrentTime 35 ms later (remain 59955 ms -> 00:59:95).
  const h = await createAlarmProductionHarness({ intraPauseExtraMs: 35 });
  const { rop2, sandbox } = h;
  const s = rop2.session;

  rop2.enterScene(126);
  settleToIdle(s);

  const view = rop2MapViewRect(240, 300);
  const initCursor = cursorInitRoP2(view, -1);
  sandbox.rop2WorldNav = {
    mapId: 126,
    block: s.camFx,
    view,
    cursor: initCursor,
    camera: { x: view.camX, y: view.camY },
  };
  rop2.setRoomCursor({ sceneId: 126, x: initCursor.x, y: initCursor.y, verb: 'init' });

  // Prime initial idle room paint so P2HL-1 gate is open
  await sandbox.rop2RepaintAfterTap();
  await h.flushRepaints();
  sandbox.rop2PrevWait = null;

  assert.equal(s.game.timer2.loaded, true);
  assert.equal(s.game.timer2.limitMs, 180000);
  assert.equal(s.game.timer2.tickAlarmMinutes, 1);
  assert.equal(s.game.timer2.tickAlarmEventId, 5);
  assert.equal(s.camFx.reverse, 0, 'pre-alarm SCR_M_126 reverse is 0');
  assert.equal(s.camFx.flashLight, 1, 'pre-alarm SCR_M_126 flashlight is on');

  // Anchor pump clock so the next 50 ms GameFrame slice crosses 00:59:99 (elapsed 120010 ms -> remain 59990 ms)
  s.game.timer2.elapsedMs = 119960;
  rop2.frameSampleAt = h.getClock();
  rop2.chapterClockSampleAt = h.getClock();
  h.advanceClock(50);
  rop2.frameSampleAt = h.getClock();

  h.ops.length = 0;
  h.roomPaints.length = 0;

  // Frame F0: GameFrame slice whose drawTimer(0) fires the 1-minute alarm (event 18)
  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  // VM state already ran event 18's initial tickEvent (op5(0), op55(1), op29(2)) and TimerPause(1)
  assert.equal(s.wait, 'delay', 'alarm chunk 18 parked on op29(2) delay');
  assert.equal(s.camFx.reverse, 1, 'VM camera reverse byte is already 1 after checkAndDoEvent');
  assert.equal(s.camFx.flashLight, 0, 'VM flashlight byte is already 0 after checkAndDoEvent');
  assert.equal(s.game.timer2.paused, true, 'TimerPause(1) paused the chapter timer');
  assert.equal(s.game.timer2.tickAlarmMinutes, -1, 'alarm disarmed');
  assert.equal(s.game.timer2.elapsedMs, 120045, 'TimerPause(1) banked the +35 ms pause sample');

  // Yet Frame F0's painted picture MUST be the pre-alarm GameFrame render!
  assert.ok(h.roomPaints.length >= 1, 'alarm slice repainted');
  const f0 = h.roomPaints[0].out;
  assert.equal(f0.background.background, 'plain', 'Frame F0 map background is NOT inverted yet');
  assert.equal(
    h.ops.filter((o) => o[0] === 'fillRect' && o[5] === '#ffffff').length,
    0,
    'Frame F0 map background has no reverse white fill',
  );
  assert.notEqual(f0.flashLight, null, 'Frame F0 still paints the pre-alarm flashlight mask');
  assert.ok(f0.order.includes('mask'), 'Frame F0 layer order includes mask');
  assert.notEqual(f0.cursor, null, 'Frame F0 still paints the world cursor');
  assert.equal(f0.drawUI?.skipped, false, 'Frame F0 paints GameFrame_drawUI strips');
  assert.equal(f0.hudBand.owner, 'idle', 'Frame F0 paints GameFrame_drawGameBotUI idle band');
  assert.equal(f0.hudBand.icons.length, 5, 'Frame F0 paints all 5 quick icons');
  assert.equal(h.roomPaints.length, 1, 'alarm slice repainted exactly once');
  assert.equal(h.roomPaints[0].options.frameOwnerHold, true, 'alarm slice painted with frameOwnerHold: true');
  assert.equal(sandbox.rop2RenderOwnedEventPending, true, 'alarm slice holds GameFrame render ownership');
  assert.equal(sandbox.rop2PrevWait, null, 'surface transition is deferred to the next slice');
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.spaceSrc).length,
    2,
    'Frame F0 blits both i/IMG_SPACE letterbox strips',
  );
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && h.quickSrcs.has(o[1])).length,
    5,
    'Frame F0 blits all 5 quick-icon sprites',
  );
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.menuSrc).length,
    1,
    'Frame F0 blits the MENU label',
  );

  // Entry-sampled timer digits on Frame F0: 59990 ms -> 00:59:99 (NOT post-pause 59955 ms -> 00:59:95)
  const f0TimerOps = h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.timerSrc);
  assert.equal(f0TimerOps.length, 8, 'Frame F0 paints all 8 chapter timer cells');
  assert.deepEqual(
    f0TimerOps.map((o) => o[2]),
    [0, 0, 90, 45, 81, 90, 81, 81],
    'Frame F0 timer cells match entry sample 00:59:99',
  );

  // Frame F1: the next scheduled 50 ms callback runs EventMgr_Render
  h.advanceClock(50);
  rop2.frameSampleAt = h.getClock();
  h.ops.length = 0;
  h.roomPaints.length = 0;

  sandbox.rop2GameSlice(50);
  await h.flushRepaints();

  assert.equal(sandbox.rop2RenderOwnedEventPending, false, 'next slice clears render-owned hold');
  assert.equal(h.roomPaints.length, 1, 'next slice paints the newly installed EventMgr frame');
  assert.equal(h.roomPaints[0].options.frameOwnerHold, false);
  const f1 = h.roomPaints[0].out;
  assert.equal(f1.background.background, 'effect', 'Frame F1 paints the op55(1) effect map background');
  assert.equal(f1.background.blend, 0x11, 'Frame F1 paints the op55(1) inverted blend 0x11');
  assert.equal(
    h.ops.filter((o) => o[0] === 'fillRect' && o[5] === '#ffffff').length,
    1,
    'Frame F1 fills the show rect white under blend 0x11',
  );
  assert.equal(f1.flashLight, null, 'Frame F1 reflects op5(0) flashlight off');
  assert.equal(f1.cursor, null, 'Frame F1 hides the world cursor under EventMgr');
  assert.equal(f1.drawUI, null, 'EventMgr_Render omits GameFrame_drawUI');
  assert.equal(f1.hudBand.owner, 'event-none', 'EventMgr_Render delay omits GameFrame_drawGameBotUI');
  assert.equal(
    h.ops.filter((o) => o[0] === 'drawImage' && o[1] === h.timerSrc).length,
    0,
    'EventMgr_Render draws no chapter timer cells on Frame F1',
  );
});
