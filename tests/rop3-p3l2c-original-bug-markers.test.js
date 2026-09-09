/** P3L2c-INT-01: pin the four pack-3 ORIGINAL-BUG markers and their exact
 *  APK reproductions across the P3L2b lifecycle/prompt/minigame integration.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - P3-S02-05: EventMgr_OnMsgEvent @0x41f54 pauses chapter/R (@0x41f68 /
 *     @0x41f74) and installs MainFrame_GameHideNotifySM @0x6e568 and
 *     MainFrame_GameShowNotifySM @0x6e534 via MainFrame_ElementAt @0x41fb4
 *     (GOT @0xa6d3c / @0xa7004). EventMgr_HideNotify @0x42958 (which would
 *     call EventMgr_STimerPause @0x4288c at @0x4297c) has zero callers, so
 *     an op90 timed choice keeps its STimer deadline running while hidden.
 *   - P3-S06-26: QuickMenu_OnMsgOpen @0x89dbc (@0x89ed8 TimerPause(1),
 *     @0x89ee0 RTimerPause(1), @0x89e88 ElementAt) and MiniMap_OnMsgOpen
 *     @0x86e04 (@0x86f08/@0x86f3c TimerPause(1), @0x86f10/@0x86f44
 *     RTimerPause(1), @0x86e5c ElementAt) omit GameFrame_PlaytimePause(1)
 *     @0x4fc94 and install audio-only MainFrame_GameHideNotifySM @0x6e568,
 *     so playtime keeps counting while the app is hidden over the bag or
 *     minimap.
 *   - P3-S05-18: EventMgr_initTextBox @0x48b8c and EventMgr_setTextBox
 *     @0x41c70 zero +0x8c/+0x90/+0x98 without writing +0x9c. Before the
 *     first tickTextBox @0x48384 -> setCurLineLength @0x4823c, an OK in
 *     EventMgr_keyPressedInTextBox @0x48c0c sees isProceedTalk @0x417bc
 *     (+0x98 < stale +0x9c), copies stale +0x9c into +0x98 (@0x48c88-@0x48c8c),
 *     and ignores a second OK on a longer unmeasured page (+0x8c == 0 @0x48c94).
 *   - P3-S13-07: MiniGame_SetElementFunc @0x7d3a8 (@0x7d3f0 ElementAt)
 *     installs GameFrame_HideNotify @0x50180 and GameFrame_ShowNotify
 *     @0x50154. GameFrame_ShowNotify unconditionally calls TimerPause(0)
 *     @0x5016c and RTimerPause(0) @0x50174 even while a minigame intro/result
 *     popup is up; MiniGame_Render @0x7dfc8 (`ldrsb r3,[r3,#4]; cmn r3,#1;
 *     bne 0x7dff8`) branches popup frames straight to DrawPopUp @0x7ada8
 *     without re-pausing or polling drawTimer(1) @0x7dfe8, so visible popup
 *     dwell accrues onto the room clocks without firing alarm/expiry.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS3 = path.join(ROOT, 'public', 'assets3');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = (() => { try { return fs.readFileSync(BIN_PATH); } catch { return null; } })();

const appSource = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const bootSource = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop3', 'boot.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

function extractFunctions(src, wanted) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const map = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      if (!map.has(node.id.name)) map.set(node.id.name, src.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  }(ast));
  for (const name of wanted) assert.ok(map.has(name), `missing production function ${name}`);
  return map;
}

const APP_FNS = extractFunctions(appSource, new Set([
  'rop3OnAppHide',
  'rop3OnAppShow',
  'rop3Pump',
  'rop3PlaytimeSlice',
  'rop3GameSlice',
]));
const BOOT_FNS = extractFunctions(bootSource, new Set(['completeDialogueReveal']));

test('guest ELF pins: native instructions for P3-S02-05, P3-S06-26, P3-S05-18 and P3-S13-07', (t) => {
  if (!BIN) return t.skip('guest3.arm32 not present');
  const pins = [
    // P3-S02-05: EventMgr_OnMsgEvent -> MainFrame_ElementAt(GameHideNotifySM, GameShowNotifySM)
    [0x41fb4, 0xeb00af3f, 'EventMgr_OnMsgEvent: bl MainFrame_ElementAt'],
    [0x6e568, 0xe59f3018, 'MainFrame_GameHideNotifySM entry'],
    [0x6e584, 0xea006fab, 'MainFrame_GameHideNotifySM: b SM_StopSound (audio-only)'],
    [0x42958, 0xe92d4010, 'EventMgr_HideNotify (unreferenced)'],
    // P3-S06-26: QuickMenu_OnMsgOpen & MiniMap_OnMsgOpen omit PlaytimePause(1) and install SM pair
    [0x89ed8, 0xebff187f, 'QuickMenu_OnMsgOpen: bl GameFrame_TimerPause'],
    [0x89ee0, 0xebff17bf, 'QuickMenu_OnMsgOpen: bl GameFrame_RTimerPause'],
    [0x89e88, 0xebff8f8a, 'QuickMenu_OnMsgOpen: bl MainFrame_ElementAt'],
    [0x86f08, 0xebff2473, 'MiniMap_OnMsgOpen: bl GameFrame_TimerPause'],
    [0x86f10, 0xebff23b3, 'MiniMap_OnMsgOpen: bl GameFrame_RTimerPause'],
    [0x86e5c, 0xebff9b95, 'MiniMap_OnMsgOpen: bl MainFrame_ElementAt'],
    // P3-S05-18: initTextBox/setTextBox omit +0x9c; keyPressedInTextBox copies stale +0x9c and guards +0x8c
    [0x48bb8, 0xe5c4508c, 'EventMgr_initTextBox: strb 0,[em,#0x8c] (never writes +0x9c)'],
    [0x41d3c, 0xe5c4308c, 'EventMgr_setTextBox: strb 0,[em,#0x8c] (never writes +0x9c)'],
    [0x48c88, 0xe594309c, 'EventMgr_keyPressedInTextBox: ldr r3,[em,#0x9c]'],
    [0x48c8c, 0xe5843098, 'EventMgr_keyPressedInTextBox: str r3,[em,#0x98]'],
    [0x48c94, 0xe5d4208c, 'EventMgr_keyPressedInTextBox: ldrb r2,[em,#0x8c]'],
    // P3-S13-07: MiniGame_SetElementFunc -> GameFrame_ShowNotify unpauses chapter/R; MiniGame_Render skips drawTimer on popup
    [0x7d3f0, 0xebffc230, 'MiniGame_SetElementFunc: bl MainFrame_ElementAt'],
    [0x5016c, 0xebffffda, 'GameFrame_ShowNotify: bl GameFrame_TimerPause(0)'],
    [0x50174, 0xebffff1a, 'GameFrame_ShowNotify: bl GameFrame_RTimerPause(0)'],
    [0x7dfc8, 0xe1d330d4, 'MiniGame_Render: ldrsb r3,[ctx,#4] (popup gate)'],
    [0x7dfd0, 0x1a000008, 'MiniGame_Render: bne DrawPopUp (skips drawTimer(1))'],
  ];
  for (const [va, word, desc] of pins) {
    assert.equal(BIN.readUInt32LE(va) >>> 0, word >>> 0, `@0x${va.toString(16)}: ${desc}`);
  }
});

function makeLifecycleSandbox(session) {
  const ctx = {
    nowMs: 1000,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3PumpLastTs: 1000,
    rop3PumpCarry: 52,
    rop3FramePeriodMs: 50,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: {
      audio: { suspend() {}, resume() {} },
      saves: { quickSavePopup: null },
      front: {},
    },
    rop3HostBoundary: { flush() {} },
    canvas: { dataset: {} },
    rop3: { session },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 0,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3ShowRoomAnchorMs: null,
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
    rop3WallNow: () => Math.trunc(ctx.nowMs),
    rop3MonotonicNow: () => Math.trunc(ctx.nowMs),
    performance: { now: () => ctx.nowMs },
    rop3GameSlice: () => { ctx.rop3RoomWallPendingMs = undefined; ctx.rop3RoomWallFracMs = 0; },
    rop3GameMenuSlice: () => {},
    rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
  };
  const code = [
    APP_FNS.get('rop3PlaytimeSlice'),
    APP_FNS.get('rop3OnAppHide'),
    APP_FNS.get('rop3OnAppShow'),
    APP_FNS.get('rop3Pump'),
    'globalThis.__hide = rop3OnAppHide; globalThis.__show = rop3OnAppShow; globalThis.__pump = rop3Pump; globalThis.__playSlice = rop3PlaytimeSlice;',
  ].join('\n');
  vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });
  return ctx;
}

test('P3-S02-05: marker in rop3OnAppHide and timed choice deadline keeps running while hidden', () => {
  // op90 [secs=10, style=1, prompt=1, row2, row3, group=0]
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 선택' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  s.moveSelectCursor(0 - s.select.selected);
  s.tick(50); // resumes STimer on first select draw (@0x493c0)

  const ctx = makeLifecycleSandbox(s);
  ctx.nowMs = 1020;
  ctx.__hide();
  assert.equal(ctx.rop3PlayClock.paused, 0, 'EventMgr hide leaves playtime running');
  ctx.nowMs = 10500; // > 9000 ms elapsed across hide -> displayed whole seconds reach 0
  ctx.__show();
  // S10-01-R3 / S19-06 / S18-05: MainFrame_GameShowNotifySM @0x6e534 only resumes sound; the expiry is
  // committed by the first resumed drawSelect -> drawSTimer (@0x48e88-@0x48ea4), not inside the
  // show callback.
  assert.equal(s.select.timerElapsedMs, 9500, 'STimer kept running through the hidden interval plus the 20 ms hide tail');
  assert.equal(s.select.confirmed, false, 'GameShowNotifySM @0x6e534 does not call setSelectOkKey (S19-06)');
  assert.equal(s.select.closePhase, 0, 'bars of the first resumed frame are still drawn at phase 0');
  assert.ok(((s.select.displaySeconds << 16) >> 16) <= 0, 'the hidden interval still reaches displayed second 0');
  s.tick(50); // the first resumed select frame (MainFrame 1 -> 2, even): drawSTimer reads the hidden interval and confirms
  assert.equal(s.select.confirmed, true, 'timed choice expired across the hidden interval');
  assert.equal(s.select.closePhase, 2, 'timeout started select close fade (even MainFrame word: tail step)');
  assert.ok(s.effects.some((e) => e.type === 'selectTimeout'), 'selectTimeout fired');
  assert.match(
    APP_FNS.get('rop3OnAppHide'),
    /\/\/\s*ORIGINAL-BUG\s+P3-S02-05:/,
    'rop3OnAppHide carries ORIGINAL-BUG P3-S02-05 marker comment',
  );
});

test('P3-S06-26: marker in rop3OnAppHide and bag/minimap hide keeps counting playtime', () => {
  for (const kind of ['item', 'minimap']) {
    const map = {
      id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
      conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
      functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
      strings: { count: 0, entries: [] },
    };
    const s = new RoP3GameSession({
      maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
      gamePack: ROP3_PACK, clearCount: 0,
    });
    s.enterMap(0);
    s.tick(50);

    const ctx = makeLifecycleSandbox(s);
    ctx.rop3Shell.leaf = { kind, fromMenu: false };
    ctx.__playSlice(50); // production playtime slice over open bag/minimap leaf
    assert.equal(ctx.rop3PlayClock.paused, 0, `${kind} leaf opened from room does not pause playtime`);

    ctx.nowMs = 1040;
    ctx.__hide();
    assert.equal(ctx.rop3PlayClock.paused, 0, `${kind} audio-only hide leaves playtime unpaused`);
    ctx.nowMs = 6040;
    ctx.__show();
    playtimePauseRoP3(ctx.rop3PlayClock, s.game, 1);
    assert.equal(s.game.playTimeMs, 50 + 40 + 5000, `${kind} leaf playtime counted visible + hide-tail + hidden 5000 ms`);
  }
  assert.match(
    APP_FNS.get('rop3OnAppHide'),
    /\/\/\s*ORIGINAL-BUG\s+P3-S06-26:/,
    'rop3OnAppHide carries ORIGINAL-BUG P3-S06-26 marker comment',
  );
});

test('P3-S05-18: marker in completeDialogueReveal and fresh textbox keeps stale +0x9c on first-frame OK', async () => {
  const readJson = (name) => JSON.parse(fs.readFileSync(path.join(ASSETS3, name), 'utf8'));
  const dims = new Map(readJson('manifest.json').images.map((im) => [im.src, { width: im.width, height: im.height }]));
  const ctx2d = new Proxy({ canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '#000000', font: '' }, {
    get(target, prop) { return prop in target ? target[prop] : () => ({ width: 0 }); },
    set(target, prop, value) { target[prop] = value; return true; },
  });
  const boot = await createRoP3Boot({
    renderer: {
      ctx: ctx2d,
      async loadImage(src) {
        const d = dims.get(src) ?? { width: 240, height: 320 };
        return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
      },
    },
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  boot.session.loadMap(1);
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 4, 0], offset: 0 });
  for (let i = 0; i < 6; i += 1) boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: i });
  assert.equal(boot.completeDialogueReveal(), 'reveal');
  assert.equal(boot.completeDialogueReveal(), 'close', '28-byte box closes and leaves +0x9c = 28');
  boot.session.advanceDialogue();

  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, 5, 0], offset: 0 });
  boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'first-frame OK jumps cursor to stale +0x9c');
  assert.equal(boot.dialogueRevealState().cursor, 28, 'cursor holds stale 28 bytes from previous box');
  assert.equal(boot.completeDialogueReveal(), 'reveal', 'second OK before measurement is ignored (@0x48c94)');
  assert.equal(boot.dialogueRevealState().cursor, 28);
  assert.match(
    BOOT_FNS.get('completeDialogueReveal'),
    /\/\/\s*ORIGINAL-BUG\s+P3-S05-18:/,
    'completeDialogueReveal in src/game/rop3/boot.js carries ORIGINAL-BUG P3-S05-18 marker comment',
  );
});

test('P3-S13-07: markers in rop3OnAppShow/rop3GameSlice and hide/show during minigame popup unpauses and banks room clocks', async () => {
  const mk = (id) => ({
    id, imageId: 0, doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 0, hex: '' }] },
    strings: { count: 0, entries: [] },
  });
  const s = new RoP3GameSession({
    maps: [mk(0), mk(1)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(1);
  s.execute({ id: 0, pc: 0 }, { opcode: 31, operands: [44, 1, 1], offset: 0 }); // chapter 300 s
  s.execute({ id: 0, pc: 0 }, { opcode: 33, operands: [120, 0], offset: 0 }); // R 120 s
  s.tick(50);
  s.execute({ id: 0, pc: 0 }, { opcode: 23, operands: [7, 0, 0], offset: 0 }); // launch minigame -> pauses both
  s.tick(50);
  assert.equal(s.game.timer2.paused, true);
  assert.equal(s.game.rTimer.paused, true);
  const baseChapterElapsed = s.game.timer2.elapsedMs;
  const baseRElapsed = s.game.rTimer.elapsedMs;
  s.game.tickTimeS = 600;
  s.game.tickEvtNum = 18;
  const baseEffects = s.effects.length;

  const noop = () => {};
  const mini = { loading: false, clockMs: 0, wallPendingMs: 0, state: { popup: 'intro', done: false } };
  const ctx = {
    nowMs: 2000,
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: true,
    rop3SliceBusy: false,
    rop3PumpDrainWaits: false,
    rop3PumpLastTs: 1000,
    rop3FramePeriodMs: 40,
    rop3GameStarted: true,
    rop3Mini: mini,
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3Host: {
      select: { paint: noop, handleKey: noop },
      audio: { handle: noop, resume: noop, poll: noop },
      saves: { quickSavePopup: null },
    },
    canvas: { dataset: {}, width: 240, height: 400 },
    rop3: { session: s, stepMainFrame: noop, syncSceneFromVm: noop, runToIdle: noop },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 1000,
    rop3PumpWallLastMs: 1000,
    rop3PumpPerfLastMs: 1000,
    rop3ShowRoomAnchorMs: null,
    rop3Fx: { lastMap: 1 },
    rop3SelectFrameNo: 0,
    ROP3_MG_POPUP: { PLAY: 'play' },
    rop3MiniStep: noop,
    rop3Session: {
      pauseRoP3Timers: (flag) => s.pauseRoP3Timers(flag === true),
      minigameAdvanceClock: (ms) => s.advanceGameClock(ms),
    },
    syncRoP3SelectMount: noop,
    publishRoP3MiniState: noop,
    publishRoP3VmState: noop,
    disposeRoP3MiniGame: noop,
    rop3ResetWorldNav: noop,
    notify: noop,
    rop3RenderRoomWithBand: async () => {},
    rop3PaintRoomAndDialogue: async () => {},
    rop3PublishWorld3Dispatch: noop,
    drainRoP3Audio: noop,
    rop3ConsumeMainMenuHandoff: () => false,
    rop3PublishWorldTouchResult: noop,
    rop3HudPendingStep: () => 'none',
    rop3WorldNav: null,
    rop3PublishIdleNav: noop,
    sceneMusicByte: () => 255,
    rop3FinishWorldDispatchJournal: noop,
    rop3PaintWaitOverlays: noop,
    rop3PaintFrame: noop,
    playtimePauseRoP3,
    playtimeAdvanceRoP3,
    rop3WallNow: () => Math.trunc(ctx.nowMs),
    rop3MonotonicNow: () => Math.trunc(ctx.nowMs),
    performance: { now: () => ctx.nowMs },
  };
  const code = [
    APP_FNS.get('rop3OnAppShow'),
    APP_FNS.get('rop3GameSlice'),
    'globalThis.__show = rop3OnAppShow; globalThis.__slice = rop3GameSlice;',
  ].join('\n');
  vm.runInContext(code, vm.createContext(ctx), { timeout: 10000 });

  ctx.__show();
  assert.equal(s.game.timer2.paused, false, 'GameFrame_ShowNotify @0x5016c unpaused chapter clock behind popup');
  assert.equal(s.game.rTimer.paused, false, 'GameFrame_ShowNotify @0x50174 unpaused R clock behind popup');

  // Visible popup slice of 170 ms: banks onto both unpaused clocks without polling alarm/expiry.
  ctx.rop3RoomWallPendingMs = 170;
  ctx.rop3Mini.wallPendingMs = 170;
  await ctx.__slice();
  assert.equal(ctx.canvas.dataset.rop3HostError, undefined, 'rop3GameSlice completed cleanly');
  assert.equal(s.game.timer2.elapsedMs - baseChapterElapsed, 170, 'chapter clock banked 170 ms behind popup');
  assert.equal(s.game.rTimer.elapsedMs - baseRElapsed, 170, 'R clock banked 170 ms behind popup');
  assert.equal(s.game.tickTimeS, 600, 'popup branch did not poll tickTimeS alarm');
  assert.equal(s.effects.length, baseEffects, 'no alarm/expiry effect fired during popup dwell');
  assert.equal(s.wait, 'minigame', 'no alarm/expiry poll fired while popup owns the frame');
  assert.match(
    APP_FNS.get('rop3OnAppShow'),
    /\/\/\s*ORIGINAL-BUG\s+P3-S13-07:/,
    'rop3OnAppShow carries ORIGINAL-BUG P3-S13-07 marker comment',
  );
  assert.match(
    APP_FNS.get('rop3GameSlice'),
    /\/\/\s*ORIGINAL-BUG\s+P3-S13-07:/,
    'rop3GameSlice carries ORIGINAL-BUG P3-S13-07 marker comment',
  );
});
