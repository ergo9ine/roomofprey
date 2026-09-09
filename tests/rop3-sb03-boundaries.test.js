/** SB-03 audit regressions. Execute exact AST slices of the production host
 * with the real VM, reducers, save machine, codecs and storage adapter.
 * Native oracle: guest3.arm32 TimerPause @0x500dc / RTimerPause @0x4fde4,
 * SetPop @0x7b268, ExitMiniGame @0x7d538, QuickSave_OnMsgOpen @0x530cc,
 * timerCB @0x7ea48. Rendering/audio/platform delivery are inert here. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';
import * as mini from '../src/game/rop3/minigames/index.js';
import { createRoP3SavesAdapter, projectProfileSave } from '../src/ui/rop3/saves.js';
import {
  createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3,
  incSaveCntRoP3, foldPlaytimeForSaveRoP3, decodeProfileSave, decodeRunSave,
} from '../src/game/rop3/saves3.js';
import { ROP3_OPTION_SPEED } from '../src/render/rop3/optmenu.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const names = new Set([
  'rop3MiniStep', 'resolveRoP3Minigame', 'rop3GameSlice', 'rop3Pump', 'rop3PlaytimeSlice',
  'rop3OnAppHide', 'rop3OnAppShow', 'rop3SetElementFrameRate', 'projectRoP3RunRecord',
]);
const methods = new Set([
  'minigameAdvanceClock', 'minigameBankClock', 'minigameResolve', 'pauseRoP3Timers',
  'foldPlaytimeForSave', 'saveGameState', 'incSaveCnt',
]);
const found = new Map(), adapters = new Map();
function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    assert.equal(found.has(node.id.name), false, `duplicate ${node.id.name}`);
    found.set(node.id.name, source.slice(...node.range));
  }
  if (node.type === 'VariableDeclarator' && node.id?.name === 'rop3Session') {
    for (const p of node.init.properties) if (methods.has(p.key?.name)) adapters.set(p.key.name, source.slice(...p.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
}
walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
for (const name of names) assert.ok(found.has(name), `missing production function ${name}`);
const hostSource = [...found.values(), `globalThis.rop3Session = {${[...adapters.values()].join(',\n')}};`].join('\n');
const noop = () => {};

function makeHost({ slot = null, paused = false, elapsedMs = 0 } = {}) {
  const map = { id: 92, sceneId: 92, imageId: 0, doors: [], sprites: [],
    conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, functions: { count: 0, chunks: [] }, strings: { entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(92);
  for (const name of ['timer2', 'rTimer']) s.game[name] = { limitMs: 100000, elapsedMs, paused, loaded: true };
  s.game.rTimerOn = false;
  s.game.tickTimeS = s.game.tickEvtNum = -1;
  s.game.titleBannerStep = -1;
  if (slot !== null) {
    s.wait = 'minigame';
    s.pendingRequest = { type: 'minigame', id: slot, slot, originMap: 92 };
  }
  const unmounts = [], writes = [], stored = new Map(), errors = [];
  let hostNow = 1000;
  const c = {
    rop3: { session: s, syncSceneFromVm: noop, runToIdle: noop },
    canvas: { dataset: {}, width: 240, height: 400 }, gate: { isCurrent: () => true }, token: 1,
    rop3Mini: slot === null ? null : { slot, state: mini.createMiniGame(slot, { nowMs: 0, rng: lo => lo }), clockMs: 0, wallPendingMs: 0 },
    rop3MiniKeyPressed: mini.miniKeyPressed, rop3MiniKeyReleased: mini.miniKeyReleased,
    rop3MiniTouch: mini.miniTouch, rop3MiniFrame: mini.miniFrame, rop3MiniTextFn: () => '',
    ROP3_MG_POPUP: mini.POPUP, ROP3_MG_SUC_SWITCH: mini.SUC_SWITCH, ROP3_MG_FAIL_SWITCH: mini.FAIL_SWITCH,
    getSwitchEventRop3, projectProfileSave, incSaveCntRoP3, foldPlaytimeForSaveRoP3,
    rop3Host: { select: { paint: noop, handleKey: noop }, audio: { handle: noop, poll: noop, suspend: noop, resume: noop }, saves: null },
    rop3Shell: { menu: null, leaf: null, collection: null },
    rop3SliceBusy: false, rop3GameStarted: true, rop3PumpDrainWaits: false,
    rop3RoomWallPendingMs: 0, rop3RoomWallFracMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlayClock: createRoP3PlayClock(), playtimePauseRoP3, playtimeAdvanceRoP3,
    rop3AppHidden: false, rop3PumpLastTs: 1000, rop3FramePeriodMs: 52,
    // The page wall clock the pump timestamps share (performance.now); a test
    // that pins the show anchor sets c.showNow (otherwise the synthetic clock, as
    // in a page, keeps the first post-show frame at zero room time).
    performance: { now: () => (Number.isFinite(c.showNow) ? c.showNow : hostNow) },
    rop3ShowRoomAnchorMs: null,
    rop3Fx: { lastMap: 92 }, rop3SelectFrameNo: 0, rop3HostBoundary: { flush: noop },
    ROP3_OPTION_SPEED, rop3OptionCells: () => [0, 0, 0, 0, 0, 0, c.speedIndex], speedIndex: ROP3_OPTION_SPEED.indexOf(19),
    syncRoP3SelectMount: noop, publishRoP3MiniState: noop, publishRoP3VmState: noop,
    disposeRoP3MiniGame: () => unmounts.push({ chapter: s.game.timer2.elapsedMs, r: s.game.rTimer.elapsedMs, wait: s.wait }),
    rop3ResetWorldNav: noop, notify: noop, rop3RenderRoomWithBand: async () => {}, rop3PaintRoomAndDialogue: async () => {},
    rop3PublishWorld3Dispatch: noop, drainRoP3Audio: noop, rop3ConsumeMainMenuHandoff: () => false,
    rop3PublishWorldTouchResult: noop, rop3HudPendingStep: () => 'none',
    rop3WorldNav: null, rop3PublishIdleNav: noop,
    sceneMusicByte: () => 255,
    rop3FinishWorldDispatchJournal: noop, rop3PaintWaitOverlays: noop, rop3PaintFrame: noop,
    rop3GameMenuSlice: noop, rop3QuickMenuSlice: noop, rop3NotebookSlice: noop,
    rop3MissionPopSlice: noop, rop3QuickSaveBandSlice: noop, requestAnimationFrame: noop,
  };
  vm.runInContext(hostSource, vm.createContext(c), { timeout: 10000 });
  const storage = {
    getItem: k => stored.get(k) ?? null,
    setItem: (k, v) => { writes.push({ popup: c.rop3Host.saves.quickSavePopup?.msgId, chapter: s.game.timer2.elapsedMs }); stored.set(k, v); },
    removeItem: k => stored.delete(k),
  };
  const saves = createRoP3SavesAdapter({ storage, session: c.rop3Session, canvas: c.canvas,
    publish: (k, v) => { if (k === 'rop3SaveError') errors.push(v); } });
  c.rop3Host.saves = saves;
  const check = () => {
    assert.equal(c.canvas.dataset.rop3HostError, undefined);
    assert.equal(c.canvas.dataset.rop3MiniError, undefined);
    assert.equal(c.canvas.dataset.rop3SaveError, undefined);
    assert.deepEqual(errors, []);
  };
  const slice = async ms => {
    c.rop3RoomWallPendingMs = ms;
    if (c.rop3Mini) c.rop3Mini.wallPendingMs += ms;
    s._hostPumpDeadline = hostNow + c.rop3FramePeriodMs;
    await c.rop3GameSlice();
    await Promise.resolve();
    check();
  };
  // [P3-S21-01] timerCB @0x7ea48 does not return until the owner callback finishes, so the
  // next poll is only a new delivery once rop3SliceBusy / _hostFrameBusy / rop3FrameBusy has
  // cleared and the completion-clock arm (MyTimer_setTimerAfterPaint @0x7e94c) has run.
  const pump = async ts => {
    hostNow = ts;
    c.rop3Pump(ts);
    await new Promise((resolve) => setImmediate(resolve));
    for (let guard = 0; guard < 500 && (c.rop3SliceBusy || c.rop3.session._hostFrameBusy || c.canvas.dataset.rop3FrameBusy === '1'); guard += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    await Promise.resolve();
    check();
  };
  const key = key => { c.rop3MiniStep({ type: 'key', key }); check(); };
  const clocks = (elapsed, wantPaused) => {
    for (const name of ['timer2', 'rTimer']) {
      assert.equal(s.game[name].elapsedMs, elapsed, `${name} elapsed`);
      assert.equal(s.game[name].paused, wantPaused, `${name} paused`);
    }
  };
  return { c, s, saves, stored, writes, unmounts, slice, pump, key, clocks, check, setTime: ts => { hostNow = ts; } };
}

for (const slot of [10, 11, 12]) test(`codex A-01 / sonnet A-03: actual slot ${slot} frame-driven CLR banks BEFORE unmount`, async () => {
  const h = makeHost({ slot });
  if (slot === 11) h.key(mini.KEY.OK);
  await h.slice(50); // original CPU control begins with already running clocks
  h.clocks(50, false);
  h.key(mini.KEY.CLR);
  await h.slice(75);
  h.clocks(125, true); // ExitMiniGame @0x7d578/@0x7d580, before load @0x7d5a0
  assert.deepEqual(h.unmounts, [{ chapter: 125, r: 125, wait: 'minigame' }]);
  assert.equal(h.c.rop3Mini, null);
  assert.notEqual(h.s.wait, 'minigame');
});

test('codex A-02: actual Press first-render timeout leaves load-paused chapter/R untouched', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.key(mini.KEY.OK);
  await h.slice(10001);
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  h.clocks(0, true); // already paused: beq @0x50100 bypasses banking
  await h.slice(5000);
  h.clocks(0, true);
});

test('codex A-02: first surviving PLAY render re-anchors; subsequent running interval accrues', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.c.rop3Mini.wallPendingMs = 5000; // intro dwell before OK
  h.key(mini.KEY.OK);
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 0);
  assert.equal(h.s.game.timer2.paused, false); // resume @0x50114
  assert.equal(h.s.game.rTimer.elapsedMs, 0);
  assert.equal(h.s.game.rTimer.paused, true); // @0x7dfdc returns before the R gate
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 50);
  assert.equal(h.s.game.rTimer.elapsedMs, 0); // R now re-anchors @0x4fe1c
  assert.equal(h.s.game.rTimer.paused, false);
  await h.slice(50);
  assert.equal(h.s.game.timer2.elapsedMs, 100);
  assert.equal(h.s.game.rTimer.elapsedMs, 50);
});

test('codex A-02: a result after the chapter-only resume banks chapter while R is still paused', async () => {
  const h = makeHost({ slot: 6, paused: true });
  h.key(mini.KEY.OK);
  await h.slice(50);
  await h.slice(10001);
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  assert.equal(h.s.game.timer2.elapsedMs, 10001);
  assert.equal(h.s.game.rTimer.elapsedMs, 0);
  assert.equal(h.s.game.timer2.paused, true);
  assert.equal(h.s.game.rTimer.paused, true);
});

test('S13-07: show during the minigame popup resumes both clocks and the visible dwell banks without polling', async () => {
  // Native: MiniGame_SetElementFunc @0x7d3d4 installs GameFrame_ShowNotify
  // @0x50154; @0x50168-@0x50174 calls TimerPause(0)+RTimerPause(0) with no
  // popup test. MiniGame_Render's popup arm @0x7dfc8 -> @0x7dff8 calls
  // DrawPopUp, never drawTimer(1) @0x7dfe8, so the dwell accrues with no
  // alarm/expiry poll.
  const h = makeHost({ slot: 6, paused: true });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  assert.equal(h.s.game.timer2.paused, true);
  assert.equal(h.s.game.rTimer.paused, true);
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3AppHidden, false, 'the real host show callback ran');
  assert.equal(h.s.game.timer2.paused, false, 'GameFrame_TimerPause(0) @0x50168');
  assert.equal(h.s.game.rTimer.paused, false, 'GameFrame_RTimerPause(0) @0x50170');
  h.s.game.tickTimeS = 600; // a drawTimer poll would fire this alarm
  h.s.game.tickEvtNum = 18;
  const effects = h.s.effects.length;
  await h.slice(1000);
  assert.equal(h.s.game.timer2.elapsedMs, 1000, 'the visible intro-card dwell is charged');
  assert.equal(h.s.game.rTimer.elapsedMs, 1000);
  assert.equal(h.s.game.tickTimeS, 600, 'the popup frame never polls the alarm');
  assert.equal(h.s.effects.length, effects, 'no alarm/expiry effect during the popup dwell');
  // Without the show resume (the ordinary SetPop pause) the same dwell is
  // frozen: the new bank seam accrues nothing from a paused clock (@0x500fc).
  const k = makeHost({ slot: 6, paused: true });
  await k.slice(1000);
  assert.equal(k.s.game.timer2.elapsedMs, 0);
  assert.equal(k.s.game.rTimer.elapsedMs, 0);
  assert.equal(k.c.rop3Mini.state.popup, mini.POPUP.INTRO);
});

test('S13-07: a result acknowledgement after show banks the unsliced interval and pauses both clocks (ExitMiniGame @0x7d578/@0x7d580)', async () => {
  // Native MiniGame_ExitMiniGame @0x7d538: before LoadFrame_setLoadWhat(4)
  // @0x7d5a0 it runs RTimerPause(1) @0x7d578 and TimerPause(1) @0x7d580.
  // Both are the @0x4fe24-@0x4fe40 / @0x5011c-@0x50138 banking half plus the
  // frozen byte, so the visible interval between the last anchor and the OK
  // instant is charged ONCE and the clocks stay frozen through the loader -
  // including the acknowledgement of a result card whose clocks a hide/show
  // resumed (ShowNotify @0x50168-@0x50174 never re-pauses).
  const h = makeHost({ slot: 6 });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  h.key(mini.KEY.OK); // intro card dismissed; the slot's PLAY clock starts
  await h.slice(10001); // PLAY timeout -> FAILURE card (SetPop banks + freezes)
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.FAILURE);
  h.clocks(10001, true);
  h.c.showNow = 12000; // the show callback's MC_knlCurrentTime
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow(); // ShowNotify resumes both clocks behind the result card
  h.clocks(10001, false);
  await h.slice(1000); // card frame: the visible dwell is charged on the popup seam
  h.clocks(11001, false);
  // Two real pump callbacks: the show frame at t=12000 (raw dt 0, the show
  // stamp owns the visible gap) and one 25 ms later with no slice yet.
  await h.pump(12000);
  await h.pump(12025);
  assert.equal(h.c.rop3RoomWallPendingMs, 25, '25 ms of the real pump interval is still unsliced');
  assert.equal(h.c.rop3Mini.wallPendingMs, 25, 'the local minigame wall pump holds the same 25 ms');
  const before = h.unmounts.length;
  h.key(mini.KEY.OK); // result -> done: MiniGame_ExitMiniGame
  // ExitMiniGame banks the 25 ms, then both pause (@0x7d578/@0x7d580). One
  // comparison pins both halves: a missed done arm leaves [11001,false,...].
  assert.deepEqual(
    [h.s.game.timer2.elapsedMs, h.s.game.timer2.paused, h.s.game.rTimer.elapsedMs, h.s.game.rTimer.paused],
    [11026, true, 11026, true],
    'ExitMiniGame banks the unsliced interval and freezes both clocks');
  assert.equal(h.unmounts.length, before + 1, 'the exit unmounted through resolveRoP3Minigame');
  assert.deepEqual(h.unmounts.at(-1), { chapter: 11026, r: 11026, wait: 'minigame' },
    'the clocks were banked and frozen BEFORE the loader re-entry');
});

test('S13-07: a show settles pre-hide pending time under its old eligibility and charges only the post-show interval (TimerPause(0) restamp @0x50114/@0x4fe1c)', async () => {
  // Native TimerPause(0) (chapter @0x50110-@0x50114) and RTimerPause(0)
  // (@0x4fe18-@0x4fe1c) restamp start = now on the show instant. TimerPause(1)
  // ran at the SetPop freeze; its @0x500fc byte compare returned before the
  // banking arm (@0x50100), so the intro-card dwell pending at the hide is
  // neither charged at the hide nor after the resume.
  const h = makeHost({ slot: 6, paused: true });
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.INTRO);
  h.c.rop3RoomWallPendingMs = 25; // pumped while the intro card had the clocks frozen
  h.c.rop3Mini.wallPendingMs = 25;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.paused, false, 'TimerPause(0) @0x50114');
  assert.equal(h.s.game.rTimer.paused, false, 'RTimerPause(0) @0x4fe1c');
  // The first returned frame is 50 ms after the show; the stale 25 ms is gone.
  h.c.rop3RoomWallPendingMs = (Number.isFinite(h.c.rop3RoomWallPendingMs) ? h.c.rop3RoomWallPendingMs : 0) + 50;
  h.c.rop3Mini.wallPendingMs = (Number.isFinite(h.c.rop3Mini.wallPendingMs) ? h.c.rop3Mini.wallPendingMs : 0) + 50;
  await h.c.rop3GameSlice();
  h.check();
  h.clocks(50, false);
});

test('S13-07: the show anchor charges the visible show-to-first-frame interval (TimerPause(0) start restamp @0x50114)', async () => {
  // Native MC_knlCurrentTime is the same wall clock for TimerPause(0) and the
  // frame samples: the show at t=20000 stamps start, the first returned frame
  // at t=20016 owns 16 ms and the next at t=20066 owns 50 more (66 total).
  // The minigame's own wall pump is a separate clock (MiniGame_TimerSet
  // @0x79180 / MiniGame_TimerPause @0x790f8): only the ROOM accrual anchors.
  const h = makeHost({ slot: 6, paused: true });
  h.c.showNow = 20000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.paused, false);
  assert.equal(h.s.game.rTimer.paused, false);
  await h.pump(20016); // MyTimer_setTimer @0x7ea1c initial 10 ms arm delivers at first poll (16 ms)
  h.clocks(16, false);
  await h.pump(20066); // 50 ms later the second slice runs (total 66 ms)
  h.clocks(66, false);
  assert.equal(h.c.rop3Mini.clockMs, 50, 'the local minigame clock keeps its first-frame anchor');
  assert.equal(h.c.rop3Mini.wallPendingMs, 0, 'the show gap is not charged to the local minigame timer');
});

test('S13-07: a result acknowledgement after show with non-zero pre-hide pending and late first rAF banks exact show-anchored interval (ExitMiniGame @0x7d578/@0x7d580)', async () => {
  // MiniGame_ExitMiniGame @0x7d538: TimerPause(1) @0x7d580 / RTimerPause(1) @0x7d578.
  // GameFrame_ShowNotify @0x50154 restamped start = now (MC_knlCurrentTime @0x50114/@0x4fe1c).
  // Pre-hide pending is settled at show and discarded for the frozen card; the local minigame
  // pump retains its separate pre-hide pending, but the key-instant exit banks the ROOM
  // clock's own unsliced pending (from the show instant to the key press).
  for (const P of [0, 30]) {
    const h = makeHost({ slot: 6, paused: true, elapsedMs: 10001 });
    h.c.rop3Mini.state.popup = mini.POPUP.FAILURE;
    h.c.rop3RoomWallPendingMs = P;
    h.c.rop3Mini.wallPendingMs = P;
    h.c.showNow = 3000;
    h.c.rop3AppHidden = true;
    h.c.rop3OnAppShow();
    assert.equal(h.s.game.timer2.paused, false);
    assert.equal(h.s.game.rTimer.paused, false);
    await h.pump(3016); // first rAF 16 ms after show delivers initial 10 ms arm (16 ms sliced)
    await h.pump(3033); // second rAF 17 ms later: no slice yet, 17 ms unsliced
    assert.equal(h.c.rop3RoomWallPendingMs, 17);
    h.key(mini.KEY.OK); // result -> done: ExitMiniGame
    assert.deepEqual(
      [h.s.game.timer2.elapsedMs, h.s.game.timer2.paused, h.s.game.rTimer.elapsedMs, h.s.game.rTimer.paused],
      [10034, true, 10034, true],
      `P=${P}: banks remaining 17 ms at exit (16 ms sliced + 17 ms exit bank = 33 ms from show), pauses both clocks`
    );
  }
});

test('S13-07: outside a mounted minigame, pre-hide pending is preserved for the first post-show slice', async () => {
  // Outside a mounted minigame the Notify pair banks/restamps nothing in the host
  // (room idle: GameFrame_Hide/ShowNotify bank and restamp the chapter/R clocks,
  // which the first post-show slice reproduces identically; event waits: the
  // SM-only pair installed by EventMgr_OnMsgEvent @0x41f54 leaves STimer a plain
  // wall clock), so the unsliced pending is kept for the first post-show slice
  // rather than consumed at the show callback.
  const h = makeHost();
  h.c.rop3Mini = null;
  h.s.wait = 'select';
  h.c.rop3RoomWallPendingMs = 40;
  h.c.showNow = 1000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3RoomWallPendingMs, 40, 'pre-hide pending is preserved across show');
  await h.pump(1016); // first rAF 16 ms after show delivers initial 10 ms arm: 40 + 16 = 56 ms sliced
  assert.equal(h.c.rop3RoomWallPendingMs, undefined, 'first post-show slice consumed preserved pending plus gap');
});

test('S13-07: running minigame banks pre-hide pending at show and accrues post-show gap (GameFrame_ShowNotify @0x50154)', async () => {
  // During minigame PLAY, chapter/R clocks are unpaused. GameFrame_ShowNotify
  // @0x50154 restamps start = now (MC_knlCurrentTime @0x50114/@0x4fe1c), so any
  // pre-hide pending P belongs to the pre-hide interval and must be banked on
  // the show callback; subsequent post-show frames then accrue the post-show
  // interval (K - S).
  const h = makeHost({ slot: 6, paused: false, elapsedMs: 1000 });
  h.key(mini.KEY.OK); // dismiss intro card -> enter PLAY
  assert.equal(h.c.rop3Mini.state.popup, mini.POPUP.PLAY, 'PLAY running');
  assert.equal(h.s.game.timer2.paused, false);
  assert.equal(h.s.game.rTimer.paused, false);
  const E0 = 1000;
  h.s.game.timer2.elapsedMs = E0;
  h.s.game.rTimer.elapsedMs = E0;

  const P = 30;
  h.c.rop3RoomWallPendingMs = P;
  h.c.rop3Mini.wallPendingMs = P;
  h.c.rop3AppHidden = true;

  const S = 3000;
  h.c.showNow = S;
  h.c.rop3OnAppShow();
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P, 'pre-hide pending banked immediately for running clocks');
  assert.equal(h.s.game.rTimer.elapsedMs, E0 + P);
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);

  await h.pump(3016); // first rAF 16 ms after show delivers initial 10 ms arm: 16 ms sliced
  assert.equal(h.c.rop3RoomWallPendingMs, undefined);
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P + 16);

  const K = 3068; // 52 ms later: triggers the second slice
  await h.pump(K);
  // K - S = 68 ms
  assert.equal(h.s.game.timer2.elapsedMs, E0 + P + (K - S), 'post-show slice accrues (K - S)');
  assert.equal(h.s.game.rTimer.elapsedMs, E0 + P + (K - S));
});

test('S13-07: first rAF timestamp preceding the show stamp does not overcharge room clocks on subsequent slice', async () => {
  // Chromium rAF timestamp jitter can produce a first post-show rAF timestamp
  // earlier than the performance.now() captured in the show task.
  // Allowing a negative delta for the first step preserves the net interval
  // without over-charging subsequent slices.
  const h = makeHost();
  h.c.rop3Mini = null;
  h.c.rop3RoomWallPendingMs = 0;
  h.c.showNow = 1000;
  h.c.rop3AppHidden = true;
  h.c.rop3OnAppShow();
  await h.pump(990); // 10 ms before show stamp
  assert.equal(h.c.rop3RoomWallPendingMs, -10);
  await h.pump(1040); // 40 ms after show stamp (50 ms raw delta): net interval is 40 ms
  assert.equal(h.s.game.timer2.elapsedMs, 40, 'net 40 ms charged, no 10 ms over-charge');
});

test('codex A-01/A-02: running result/key transitions bank once; result dwell never accrues or polls', async () => {
  const h = makeHost({ slot: 6 });
  h.s.game.tickTimeS = 95;
  h.s.game.tickEvtNum = 18;
  h.key(mini.KEY.OK);
  await h.slice(10001);
  h.clocks(10001, true);
  assert.equal(h.s.game.tickTimeS, 95, 'arg-1 transition banking never polls an armed alarm');
  await h.slice(5000);
  h.clocks(10001, true);
  const k = makeHost({ slot: 6 });
  k.key(mini.KEY.OK);
  k.c.rop3RoomWallPendingMs = 25.7;
  k.c.rop3Mini.wallPendingMs = 25.7;
  k.c.rop3RoomWallPendingMs = 25.7;
  for (let i = 0; i < 17; i += 1) k.key(mini.KEY.OK);
  k.clocks(25, true);
  assert.ok(Math.abs(k.c.rop3Mini.wallPendingMs - 0.7) < 1e-9);
  await k.slice(50);
  k.clocks(25, true);
});

test('codex A-03 / sonnet A-03: actual pump -> quicksave -> codec write -> dismiss resumes without dwell charge', async () => {
  const h = makeHost();
  await h.pump(1025); // unsliced running wall interval: opening between callbacks
  assert.equal(h.c.rop3RoomWallPendingMs, 25);
  assert.equal(h.saves.requestQuickSave({ mode: 0 }).ok, true);
  h.clocks(25, true);
  assert.equal(h.s.game.playTimeMs, 25, 'PlaytimePause(1) banks the same opening instant');
  assert.equal(h.writes.length, 0, 'opening is before the native write step');
  await h.pump(1077); // BUSY -> PROCESS, frozen
  h.clocks(25, true);
  await h.pump(1129); // PROCESS -> DONE; real save adapter encodes the trio
  h.clocks(25, true);
  assert.deepEqual(h.writes, [{ popup: 0x10, chapter: 25 }]);
  const envelope = JSON.parse(h.stored.get('roomofprey3.save.run'));
  const dg = decodeRunSave(Buffer.from(envelope.dg_u, 'hex'));
  const kg = decodeProfileSave(Buffer.from(envelope.kg_h, 'hex'));
  assert.equal(dg.timerLimitMs, 99975);
  assert.equal(dg.rTimerLimitMs, 99975);
  assert.equal(kg.playTimeMs, 25);
  await h.pump(6129); // visible 5 s popup hold
  h.clocks(25, true);
  assert.equal(h.s.game.playTimeMs, 25);
  assert.equal(h.saves.handleKey(mini.KEY.OK).closed, true);
  await h.pump(6181); // actual GameFrame_Process resume edge
  h.clocks(25, false);
  assert.equal(h.c.rop3PlayClock.runMs, 0, 'playtime resume restamps too');
  await h.pump(6233);
  h.clocks(77, false);
  assert.equal(h.c.rop3PlayClock.runMs, 52);
});

test('codex A-03: 25ms remaining survives first post-dismiss poll; next running frame expires', async () => {
  const h = makeHost({ elapsedMs: 99975 });
  h.saves.requestQuickSave({ mode: 0 });
  await h.pump(1052); await h.pump(1104);
  await h.pump(6104);
  h.saves.handleKey(mini.KEY.OK);
  await h.pump(6156);
  h.clocks(99975, false);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 0);
  await h.pump(6208);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 1);
});

test('codex A-03: a paused room resume still polls an already expired timer immediately', async () => {
  const h = makeHost({ paused: true, elapsedMs: 100000 });
  await h.slice(50);
  assert.equal(getSwitchEventRop3(h.s.game, 44), 1, 'drawTimer(0) runs on the resume frame');
});

test('codex A-02/A-03: each clock keeps its own running/paused eligibility', async () => {
  const h = makeHost();
  h.s.game.timer2.paused = true;
  await h.slice(75);
  assert.equal(h.s.game.timer2.elapsedMs, 0);
  assert.equal(h.s.game.rTimer.elapsedMs, 75);
  const k = makeHost({ slot: 6 });
  k.s.game.rTimer.paused = true;
  k.key(mini.KEY.OK);
  await k.slice(50);
  assert.equal(k.s.game.timer2.elapsedMs, 50);
  assert.equal(k.s.game.rTimer.elapsedMs, 0);
});

test('sonnet A-02 (re-read in SB-11): a request while the notice stands is ignored — no pause, no re-bank, no re-write', async () => {
  const h = makeHost();
  h.c.rop3Shell.leaf = { kind: 'sys', paper: { paperMot: 0x0d } };
  await h.pump(1025);
  h.saves.requestQuickSave({ mode: 0 });
  for (const ts of [1077, 1129]) {
    const result = h.saves.requestQuickSave({ mode: 0 });
    assert.equal(result.reentrant, true);
    assert.equal(result.ignored, true);
    assert.equal(result.msgId, 0x10);
    await h.pump(ts);
    h.clocks(25, true);
  }
  assert.equal(h.writes.length, 1);
  assert.equal(h.s.game.playTimeMs, 25);
});

function pumpCounter() {
  const h = makeHost(), times = [];
  h.c.rop3OnAppHide();
  h.c.rop3OnAppShow(); // MyTimer_setTimer @0x7ea1c: explicit initial 10 ms arm
  h.c.rop3SetElementFrameRate();
  h.c.rop3GameSlice = () => times.push(h.c.rop3PumpLastTs);
  h.c.rop3PlaytimeSlice = noop;
  let ts = 1000;
  const drive = async (dt, n) => {
    for (let i = 0; i < n; i += 1) {
      ts += dt; h.setTime(ts); h.c.rop3Pump(ts);
      await new Promise((resolve) => setImmediate(resolve)); // whole serialized timerCB (S18-01)
      h.check();
    }
  };
  return { ...h, times, drive };
}

for (const hz of [60, 120, 144]) test(`codex A-04 / sonnet A-01: actual pump retains the native 52ms callbacks (10ms slack) at ${hz}Hz`, async () => {
  const h = pumpCounter();
  await h.drive(1000 / hz, hz * 10);
  // [P3-S21-12] timerLoop's 10 ms early window makes a 52 ms timer due on the
  // ~50 ms poll grid (timerCB re-arms from the actual frame start).
  // The 10 ms slack can deliver as early as deadline-10, so on a coarse poll
  // grid the cadence lies between 42 and 52 ms (60 Hz lands on 50 ms).
  assert.ok(h.times.length >= Math.floor(10000 / 52) && h.times.length <= Math.ceil(10000 / (52 - 10)) + 2,
    `callbacks=${h.times.length}`);
  const last = h.times.at(-1);
  assert.ok(h.c.rop3.session._hostPumpDeadline > last && h.c.rop3.session._hostPumpDeadline <= last + 52,
    'the armed one-shot deadline sits at most one period past the last callback');
});

test('codex A-04 / sonnet A-01: a visible 1s stall owes only one callback', async () => {
  const h = pumpCounter();
  await h.drive(1000 / 60, 1); // one visible frame arms the one-shot deadline first
  h.times.length = 0;
  await h.drive(1000, 1);
  assert.equal(h.times.length, 1);
  await h.drive(1000 / 60, 20);
  assert.ok(h.times.length <= 8, 'native schedules the next callback from this delivery');
  assert.ok(h.times.slice(2).every((t, i) => t - h.times[i + 1] >= 49), 'no consecutive-rAF catch-up train');
});

test('codex A-04 / sonnet A-01: sustained 4Hz foreground delivery cannot queue recovery frames', async () => {
  const h = pumpCounter();
  await h.drive(250, 60);
  // The first overdue 250 ms poll is past the initial deadline; each delivered
  // rAF runs exactly one slice (60 callbacks).
  assert.equal(h.times.length, 60, 'one slice per delivered rAF');
  assert.ok(h.c.rop3.session._hostPumpDeadline - h.times.at(-1) <= 52);
  h.times.length = 0;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length >= 95 && h.times.length <= Math.ceil(5000 / (52 - 10)) + 2);
  assert.ok(h.c.rop3.session._hostPumpDeadline - h.times.at(-1) <= 52);
});

test('codex A-04: real speed-change and hide/show arms discard missed-frame debt', async () => {
  const h = pumpCounter();
  await h.drive(250, 60);
  const nextFps = ROP3_OPTION_SPEED[1];
  h.c.speedIndex = 1;
  h.c.rop3SetElementFrameRate();
  assert.equal(h.c.rop3FramePeriodMs, Math.trunc(1000 / nextFps));
  h.times.length = 0;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length <= Math.ceil(5000 / h.c.rop3FramePeriodMs) + 1);
  h.c.rop3OnAppHide();
  assert.equal(h.c.rop3.session._hostPumpDeadline, 0);
  const count = h.times.length;
  await h.drive(250, 40);
  assert.equal(h.times.length, count);
  h.c.rop3OnAppShow();
  assert.equal(h.c.rop3FramePeriodMs, 50);
  await h.drive(1000 / 60, 1); // MyTimer_setTimer @0x7ea1c is due at this first poll
  assert.equal(h.times.length, count + 1);
  const firstResume = h.times.length;
  await h.drive(1000 / 60, 300);
  assert.ok(h.times.length - firstResume >= 99 && h.times.length - firstResume <= 101);
});
