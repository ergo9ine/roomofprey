/** Pack-3 app hide/show: the EVENT owner's notify pair never pauses a clock.
 *
 *  Native: MainFrame_ElementAt @0x6dcb8 installs the current element's own
 *  hide/show callbacks. EventMgr_OnMsgEvent @0x41f54 loads the pair through
 *  the GOT (@0x41f80-@0x41fac) and installs it at 0x41fb4; the pointers are
 *  MainFrame_GameHideNotifySM @0x6e568 and MainFrame_GameShowNotifySM
 *  @0x6e534, whose bodies only branch to SM_StopSound @0x8a438 / SM_PlayBg
 *  @0x8a564 when _bInGame (0x6e574-0x6e584 / 0x6e544-0x6e554). They contain
 *  no PlaytimePause, RTimerPause, TimerPause or STimerPause. The pausing
 *  EventMgr_HideNotify @0x42958 (PlaytimePause @0x42964, RTimerPause
 *  @0x4296c, TimerPause @0x42974, STimerPause @0x4297c) exists but the event
 *  owner does NOT install it. MainFrame_HideNotify @0x6e5f4 only stops the
 *  MyTimer deliveries (@0x6e624), preserving the clocks' current-time anchors;
 *  MainFrame_ShowNotify @0x6e5c8 restarts them.
 *
 *  Original bug: because the event owner's callbacks are audio-only, a timed
 *  choice keeps running while the application is hidden and expires on the
 *  first returning draw; the playtime clock includes the interval too.
 *
 *  Port defect: rop3OnAppHide always paused playtime and zeroed the pump's
 *  wall-clock sample; rop3OnAppShow charged only hide->show and re-anchored
 *  again. The returning slice therefore lost the pre-hide and post-show gaps
 *  (8999 ms instead of the native 10009-1000 = 9009 ms), leaving the shipped
 *  10 s choice at "1 s" instead of expiring.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../src/game/rop3/saves3.js';
import { createRoP3Boot } from '../src/game/rop3/boot.js';
import { makeCanvas, manifest, readJson } from './helpers/rop3-s06-assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const BIN = (() => { try { return readFileSync(BIN_PATH); } catch { return null; } })();

test('guest words: the event owner installs audio-only notify handlers', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x41f80, 0xe59fc074, 'EventMgr_OnMsgEvent: ldr ip,=_cMainFrame callbacks'],
    [0x41fb4, 0xeb00af3f, 'EventMgr_OnMsgEvent: bl MainFrame_ElementAt'],
    [0x6e568, 0xe59f3018, 'MainFrame_GameHideNotifySM entry'],
    [0x6e580, 0x012fff1e, 'GameHideNotifySM: bxeq lr (not in game -> nothing)'],
    [0x6e584, 0xea006fab, 'GameHideNotifySM: b SM_StopSound (audio only)'],
    [0x6e534, 0xe59f301c, 'MainFrame_GameShowNotifySM entry'],
    [0x6e554, 0xea007002, 'GameShowNotifySM: b SM_PlayBg (audio only)'],
    [0x42958, 0xe92d4010, 'EventMgr_HideNotify (NOT installed by the event owner)'],
    [0x42964, 0xeb0034ca, 'EventMgr_HideNotify: bl PlaytimePause'],
    [0x4297c, 0xebffffc2, 'EventMgr_HideNotify: bl EventMgr_STimerPause'],
    [0x50180, 0xe92d4010, 'GameFrame_HideNotify entry (room owner DOES pause)'],
    [0x5018c, 0xebfffec0, 'GameFrame_HideNotify: bl PlaytimePause'],
    [0x6e5f4, 0xe92d4070, 'MainFrame_HideNotify entry (scheduling owner)'],
    [0x6e624, 0xeb0040e8, 'MainFrame_HideNotify: bl MyTimer (stop deliveries; clocks keep their anchors)'],
    [0x6e5c8, 0xe3a03001, 'MainFrame_ShowNotify: scheduling resume flag (no PlaytimePause)'],
  ];
  for (const [a, w, why] of pins) assert.equal(BIN.readUInt32LE(a) >>> 0, w >>> 0, `@0x${a.toString(16)}: ${why}`);
});

/* ---- production hide/show/pump functions, executed from src/app.js ---- */
const source = readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const wanted = new Set(['rop3OnAppHide', 'rop3OnAppShow', 'rop3Pump', 'rop3PlaytimeSlice', 'rop3QuickMenuSlice']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true })));
for (const name of wanted) assert.ok(found.has(name), `missing production function ${name}`);

function makeHost(session) {
  const calls = { suspend: 0, resume: 0, flush: 0 };
  const c = {
    gate: { isCurrent: () => true }, token: 1,
    rop3AppHidden: false, rop3PumpLastTs: 1000, rop3PumpCarry: 12, rop3FramePeriodMs: 52,
    rop3GameStarted: true, rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3Host: {
      audio: { suspend: () => { calls.suspend += 1; }, resume: () => { calls.resume += 1; } },
      saves: { quickSavePopup: null }, // production has the saves adapter mounted
    },
    rop3HostBoundary: { flush: () => { calls.flush += 1; } },
    canvas: { dataset: {} },
    rop3: { session },
    rop3PlayClock: createRoP3PlayClock(),
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3HiddenWallMs: 0, rop3PumpWallLastMs: 1000, rop3PumpPerfLastMs: 1000,
    rop3HiddenEventOwner: false,
    playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3WallNow: () => Math.trunc(c.nowMs),
    rop3MonotonicNow: () => Math.trunc(c.nowMs),
    rop3Session: {
      pauseRoP3Timers(flag, opts) {
        if (flag === true) {
          playtimePauseRoP3(c.rop3PlayClock, session.game, 1);
        }
        return session.pauseRoP3Timers(flag === true, opts);
      },
    },
    performance: { now: () => c.nowMs },
    nowMs: 1000,
    // The async host slices downstream of the pump are stand-ins except the
    // real playtime slice; rop3GameSlice captures the wall ms the production
    // GameSlice would consume (sliceWallMs = floor(rop3RoomWallPendingMs)).
    gameSlicePend: null,
    rop3GameSlice: () => { c.gameSlicePend = c.rop3RoomWallPendingMs; c.rop3RoomWallPendingMs = undefined; c.rop3RoomWallFracMs = 0; },
    rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {}, rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {}, rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
  };
  vm.runInContext(`${[...found.values()].join('\n')}\nglobalThis.__rop3Hide = rop3OnAppHide; globalThis.__rop3Show = rop3OnAppShow; globalThis.__rop3Pump = rop3Pump; globalThis.__rop3QuickMenuSlice = rop3QuickMenuSlice;`,
    vm.createContext(c), { timeout: 10000 });
  return { c, calls };
}

/** The lifecycle fix also feeds the hidden wall interval into the returning
 *  menu's Map_drawMap particle clock. Run the production pump + QuickMenu
 *  slice, with the real VM menuRenderFrame in the painter, so the assertion is
 *  on the host -> painter -> VM particle clock path. */
function makePumpHost(session) {
  const h = makeHost(session);
  let elapsed = null;
  Object.assign(h.c, {
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PumpCarry: 50,
    rop3PlaytimeSlice: () => {},
    rop3GameMenuSlice: () => {},
    rop3NotebookSlice: () => {},
    rop3MissionPopSlice: () => {},
    rop3QuickSaveBandSlice: () => {},
    rop3GameSlice: async () => {},
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    rop3OwnerPaintStart: () => {},
    rop3OwnerPaintDone: () => {},
    rop3QmBusy: false,
    rop3QmExec: () => {},
    rop3SelectFrameNo: 0,
    rop3Content: null,
    rop3ShellText: () => '',
    rop3ShellCatalog: () => '',
    getRoP3ItemName: () => 0,
    getRoP3ItemDsc: () => 0,
    getCharName: () => 0,
    getCharJob: () => 0,
    rop3Host: {
      audio: { suspend: () => {}, resume: () => {} },
      saves: { quickSavePopup: null, tick: () => {} },
    },
    rop3: {
      session,
      paintQuickMenu: async ({ elapsedMs }) => {
        elapsed = elapsedMs;
        session.menuRenderFrame({ drawCursor: 0, elapsedMs });
        return { calls: [] };
      },
    },
    // The production fallback reads Date.now when performance.now is 0; the
    // test drives one fake wall clock so the hidden interval is 1000 ms.
    Date: { now: () => h.c.nowMs },
  });
  return { ...h, elapsed: () => elapsed };
}

/** op90 [secs=10][style=1][prompt=1][row2][row3][group 0]: the shipped timed
 *  choice shape. The cursor starts on "none"; moving it to a row starts the
 *  STimer on the next select frame (drawSelect @0x493c0). */
function timedSelectSession() {
  const hex = '5a0a0101020300';
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: hex.length / 2, hex }] },
    strings: { count: 1, entries: [{ id: 1, text: '열 초 안에 골라라' }] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  return s;
}

test('a hidden timed choice keeps its deadline (APK original behaviour)', async () => {
  const s = timedSelectSession();
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 10);
  s.moveSelectCursor(0 - s.select.selected); // a row is under the cursor
  s.tick(50); // drawSelect resumes the paused STimer (accrues nothing yet)
  const h = makeHost(s);
  // Production pump sample at t=1000: this is the MC_knlCurrentTime anchor
  // the native drawSTimer/playtime stamps read.
  h.c.rop3PumpLastTs = 0;
  h.c.rop3PumpCarry = 52;
  h.c.rop3.session._hostPumpDeadline = 1;
  h.c.__rop3Pump(1000);
  await new Promise((resolve) => setImmediate(resolve)); // the whole timerCB callback settles (S18-01)
  assert.equal(h.c.rop3PumpLastTs, 1000, 'the pump sampled the wall clock at 1000');
  assert.equal(h.c.gameSlicePend, 0, 'no elapsed time between the samples');
  h.c.nowMs = 1010;
  h.c.__rop3Hide();
  assert.equal(h.c.rop3AppHidden, true);
  assert.equal(h.c.rop3PlayClock.paused, 0, 'the event owner never pauses playtime');
  assert.equal(h.c.rop3PumpLastTs, 1000, 'hide does NOT re-anchor the wall clock');
  assert.equal(h.calls.suspend, 1, 'SM_StopSound leg');
  assert.equal(h.calls.flush, 1, 'the host flush precedes the notify effects');
  h.c.nowMs = 9959; // ten seconds in the background
  h.c.__rop3Show();
  assert.equal(h.c.rop3HiddenEventOwner, false, 'consumed');
  assert.equal(h.c.rop3PumpLastTs, 0, 'show re-anchors the pump; STimer/playtime credit in show (S18-02)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'nothing is charged at show time (the last slice consumed it)');
  assert.equal(h.calls.resume, 1, 'SM_PlayBg leg');

  // Returning draw at 10009: the native current-time read charges the remaining 50 ms slice.
  h.c.nowMs = 10009;
  h.c.rop3PumpCarry = 52;
  h.c.rop3.session._hostPumpDeadline = 1;
  h.c.__rop3Pump(10009);
  await new Promise((resolve) => setImmediate(resolve)); // the returning timerCB callback
  assert.equal(h.c.gameSlicePend, 50, 'the returning slice owns 10009 - 9959 = 50 ms');
  assert.equal(h.c.rop3PlayClock.runMs, 9009, 'event playtime includes the hidden interval');

  // The production select arm hands the slice wall ms to the real VM tick.
  const pending = h.c.gameSlicePend;
  s.tick(Math.floor(pending));
  assert.equal(s.select.confirmed, true, 'the 10 s choice expired while hidden (991 ms left -> whole seconds 0)');
  assert.equal(s.select.confirmedIndex, 0, 'timeout commits the cursor row (setSelectOkKey)');
  assert.equal(s.select.closePhase, 2, 'drawSTimer @0x48e88 confirms and the close fade starts');
  assert.ok(s.effects.some((e) => e.type === 'selectTimeout'), 'the timeout effect fired');
  // The playtime fold later includes it.
  h.c.playtimePauseRoP3(h.c.rop3PlayClock, s.game, 1);
  assert.equal(s.game.playTimeMs, 9009, 'the run playtime absorbed the hidden interval');
});

test('the ROOM owner still pauses (GameFrame_HideNotify @0x50180) and drops the gap', () => {
  const s = timedSelectSession();
  s.tick(50);
  // Drain the choice to room idle through the release/resume frames.
  s.beginSelectConfirm(0, s.select.id);
  for (let i = 0; i < 40 && s.wait === 'select'; i += 1) s.tick(50);
  assert.equal(s.wait, null, 'room idle');
  const h = makeHost(s);
  h.c.playtimeAdvanceRoP3(h.c.rop3PlayClock, 300); // a running playtime interval
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'GameFrame_HideNotify folds and pauses');
  h.c.nowMs += 5000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.paused, 0, 'GameFrame_ShowNotify re-stamps');
  assert.equal(h.c.rop3PlayClock.runMs, 0, 'the hidden gap is NOT charged to the room owner');
  assert.equal(h.c.rop3RoomWallPendingMs, 0, 'nothing queued for the STimer');
  assert.equal(h.c.rop3PumpLastTs, 0, 'the pausing owner re-anchors the pump (gap dropped)');
});

test('a menu over the event keeps the pausing policy', () => {
  const s = timedSelectSession();
  s.tick(50);
  const h = makeHost(s);
  h.c.rop3Shell.menu = { open: true }; // the shell owns the frame
  h.c.playtimePauseRoP3(h.c.rop3PlayClock, s.game, 1); // GameMenu_OnMsgOpen @0x59198 pauses when opened
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'menu owners stay paused');
  h.c.nowMs += 5000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.paused, 1, 'show keeps chapter clock paused (S18-02)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);
});

/** Real pack-3 boot on blank art buffers: the shipped first room carries the
 *  kind-5 ambient par set (`po/PAR_PO_00`) the menu draw re-runs. */
function bootRenderer() {
  const dims = new Map(manifest().images.map((img) => [img.src, { width: img.width, height: img.height }]));
  const ctx = makeCanvas(240, 400);
  return {
    ctx,
    async loadImage(src) {
      const d = dims.get(src) ?? { width: 240, height: 320 };
      return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
}

async function firstRoomBoot() {
  const boot = await createRoP3Boot({
    renderer: bootRenderer(),
    fetchJson: async (name) => readJson(path.join(ROOT, 'public', 'assets3', name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; guard < 8000; guard += 1) {
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { s.dismissPopup(); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50);
  return { boot, s };
}

test('bag/minimap hide/show carries hidden interval into particle clock and playtime', async () => {
  const { boot, s } = await firstRoomBoot();
  assert.equal(s.wait, null, 'first room idle');
  const par = s._parSets?.[0];
  assert.ok(par?.set, 'the shipped first room carries the po/PAR_PO_00 ambient particle set');
  const partAge = () => par.set.parts[8] | (par.set.parts[9] << 8) | (par.set.parts[10] << 16) | (par.set.parts[11] << 24);
  assert.ok((par.set.hdr[0x20] | (par.set.hdr[0x21] << 8)) > 0, 'the ambient set has live particles');
  const h = makePumpHost(s);
  h.c.rop3Shell.leaf = { kind: 'item', qm: { frame: 0, firstPaint: false }, qmSnapshot: {} };
  h.c.rop3RoomWallPendingMs = 0;
  const clockBeforeHide = s._particleClockMs;
  const hideAgeBefore = partAge();
  h.c.__rop3Hide();
  assert.equal(h.c.rop3PlayClock.paused, 0, 'the bag owner never pauses playtime');
  h.c.nowMs += 1000;
  h.c.__rop3Show();
  assert.equal(h.c.rop3PlayClock.runMs, 1000, 'playtime includes the hidden second');
  assert.equal(s._particleClockMs - clockBeforeHide, 1000,
    'ShowNotify charges the hidden wall interval into the particle clock once (S18-V01)');
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'consumed at show by advanceParticleClock');
  // First returning menu paint: the REAL rop3Pump hands the pending interval
  // plus the next 50 ms frame to rop3QuickMenuSlice -> boot.paintQuickMenu ->
  // QuickMenu_Render / Map_drawMap(0) -> ParticleOnIdle.
  const q = {
    bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1,
    mergeItem: -1, partner: -1, menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  h.c.rop3Shell.leaf.qm = q;
  h.c.rop3.paintQuickMenu = boot.paintQuickMenu;
  h.c.rop3PumpLastTs = 2000;
  h.c.nowMs = 2050; // the next visible wall sample is 50 ms after the show
  const clockBefore = s._particleClockMs;
  const ageBefore = partAge();
  h.c.__rop3Pump(2050);
  for (let i = 0; i < 1000 && s._particleClockMs === clockBefore; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
  assert.equal(s._particleClockMs - clockBeforeHide, 1050,
    'particle clock advanced by hidden interval (1000ms) + next frame interval (50ms)');
  assert.equal(partAge() - ageBefore, 1050,
    'ParticleOnIdle @0x85a78 ages the live first-room particles by the hidden wall interval too');
});
