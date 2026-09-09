/** S18 round 2: MiniGame_KeyPressed takes its clock at the input event.
 *
 * Native: MiniGame_KeyPressed @0x7d720 sends ids 6/7 straight to
 * Press_KeyProc @0x7d6cc; its 0x7d6b4 PopKeyProc arm calls TimerPause(0)
 * @0x79134-@0x79138, which samples and stores MC_knlCurrentTime at the input
 * instant. A later MiniGame_Render @0x7dd98 therefore measures from the key
 * time, not from the last host pump sample.
 *
 * The test executes the REAL `mountRoP3Minigame` / `rop3MiniStep` functions
 * sliced from src/app.js with the real minigame module.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import * as M from '../src/game/rop3/minigames/index.js';
import * as T from '../src/game/rop3/minigames/touch.js';
import * as L from '../src/resources/rop3/touch-layout.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { hostContext, objectMethodSource } from './helpers/rop3-s18-host.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');
const cut = (first, next) => {
  const a = src.indexOf(first);
  const b = src.indexOf(next, a + first.length);
  assert.ok(a >= 0 && b > a, `extract ${first}`);
  return src.slice(a, b);
};
const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
const stepSrc = cut('    function rop3MiniStep(input) {', '    async function resolveRoP3Minigame(s) {');
const layouts = L.loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));

function hostFor(slot, { wallNow = 1025, pumpWall = 1000 } = {}) {
  const fns = {
    canvas: { dataset: {} },
    rop3: { session: { pendingRequest: { type: 'minigame', slot, backImgIdx: -1 } } },
    rop3Session: { minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }), minigameBankClock() {}, pauseRoP3Timers() {}, minigameResolve() {} },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}),
    rop3Host: { audio: { handle() {} } },
    ensureRoP3MiniArt: () => Promise.resolve({}),
    warmRoP3MinigameArt: () => {},
    createRoP3MiniGame: M.createMiniGame,
    createRoP3Stu: () => ({ initWithResource() {}, setPage() {}, attachPage() {}, page: () => ({ zones: [] }) }),
    rop3MiniStuPages: () => ({ set: [4], attach: [] }),
    rop3MiniPointTimeKey: T.pointTimePressKey,
    TOUCH_PRESS: L.TOUCH_PRESS,
    ROP3_MG_KEY: M.KEY,
    ROP3_MG_POPUP: M.POPUP,
    rop3MiniKeyPressed: M.miniKeyPressed,
    rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniFrame: M.miniFrame,
    rop3MiniTouch: M.miniTouch,
    rop3MiniTextFn: () => '',
    publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
    rop3WallNow: () => wallNow,
    rop3PumpWallLastMs: pumpWall,
    rop3PumpPerfLastMs: 1000,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice() {},
  };
  const host = new Function(...Object.keys(fns), `let rop3Mini = null;\n${mountSrc}\n${stepSrc}\nreturn {
    mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini,
  };`)(...Object.values(fns));
  return { host, fns };
}

/** The REAL production minigameCreateCtx method, mounted by the REAL
 *  mountRoP3Minigame: the ctx clock and the frame clock are one domain. */
function productionHostFor(slot, { state, ensureArt }) {
  const ctxSrc = objectMethodSource('rop3Session', 'minigameCreateCtx');
  const fns = {
    canvas: { dataset: {} },
    rop3: {
      session: {
        pendingRequest: { type: 'minigame', slot, backImgIdx: -1 },
        gameTimeMs: 1000, game: {}, rng: (lo) => lo,
        pauseRoP3Timers() {}, bankRoP3Timers() {},
      },
    },
    rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}),
    rop3Host: { audio: { handle() {} } },
    ensureRoP3MiniArt: ensureArt,
    warmRoP3MinigameArt: () => {},
    createRoP3MiniGame: M.createMiniGame,
    createRoP3Stu: () => ({ initWithResource() {}, setPage() {}, attachPage() {}, page: () => ({ zones: [] }) }),
    rop3MiniStuPages: () => ({ set: [4], attach: [] }),
    rop3MiniPointTimeKey: T.pointTimePressKey,
    TOUCH_PRESS: L.TOUCH_PRESS,
    ROP3_MG_KEY: M.KEY,
    ROP3_MG_POPUP: M.POPUP,
    rop3MiniKeyPressed: M.miniKeyPressed,
    rop3MiniKeyReleased: M.miniKeyReleased,
    rop3MiniFrame: M.miniFrame,
    rop3MiniTouch: M.miniTouch,
    rop3MiniTextFn: () => '',
    publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
    rop3WallNow: () => state.wall,
    rop3PumpPerfLastMs: 0,
    rop3RoomWallPendingMs: 0,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice() {},
  };
  const prelude = `let rop3Mini = null;\nlet rop3PumpWallLastMs = ${Number(state.pumpWall)};\nconst rop3Session = ({\n${ctxSrc}\n});`;
  const host = new Function(...Object.keys(fns), `${prelude}\n${mountSrc}\n${stepSrc}\nreturn {
    mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini,
    setPumpWall: (v) => { rop3PumpWallLastMs = v; },
    getPumpWall: () => rop3PumpWallLastMs,
  };`)(...Object.values(fns));
  return { host, fns };
}

test('S18-06: the intro OK resumes the Press timer at the input wall sample, not the last pump', async () => {
  const { host } = hostFor(6); // the last pump sampled 1000; the OK arrives at 1025
  host.mount();
  await Promise.resolve(); await Promise.resolve();
  const mini = host.get();
  assert.equal(mini.loading, false);
  assert.equal(mini.state.popup, 'intro');
  assert.equal(mini.state.timer.paused, true, 'MiniGame_LoadRes armed the ctx timer paused');
  assert.equal(mini.state.timer.startMs, 1000);
  assert.equal(mini.clockMs, 1000);
  assert.equal(mini.wallPendingMs, undefined, 'the loader time is not charged');
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(mini.state.popup, 'play', 'PopKeyProc dismissed the intro');
  assert.equal(mini.state.timer.paused, false, 'TimerPause(0) @0x79134 resumed the countdown');
  assert.equal(mini.state.timer.startMs, 1025, 'the resume anchor is the input wall sample');
  host.step({ type: 'tick', nowMs: 1050, wallMs: 25 });
  assert.equal(M.timerRemaining(mini.state, 1050), 9975,
    'a draw at 1050 has 9975 ms left (native 1025 anchor), not 9950 from the stale pump');
});

test('S18-06: a key at the pump sample adds no tail', async () => {
  const { host } = hostFor(6, { wallNow: 1025, pumpWall: 1025 });
  host.mount();
  await Promise.resolve(); await Promise.resolve();
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(host.get().state.timer.startMs, 1000, 'no new wall time since the pump: no synthetic tail');
});

// MiniGame_TimerSet @0x7919c and TimerPause @0x79134/@0x79138 sample
// MC_knlCurrentTime; Press_drawTimer @0x7c0c8-@0x7c0ec subtracts the same
// clock. The ctx timer must not include the LoadFrame interval the frame
// clock discards: mount at wall 1000, a real 1000 ms art load, OK at 1025
// after the load (the last pump sample was 2000), draw at 2050.
test('S18-06: a successful 1000 ms art load is not added to the Press timer', async () => {
  const state = { wall: 1_800_000_001_000, pumpWall: 1_800_000_001_000 };
  let resolveArt;
  const art = new Promise((resolve) => { resolveArt = resolve; });
  const { host } = productionHostFor(6, { state, ensureArt: () => art });
  host.mount();
  assert.equal(host.get().loading, true, 'LoadFrame owns the frame until the art lands');
  // The loader finishes while the frame clock still reports the mount sample.
  state.wall = 1_800_000_002_000;
  host.setPumpWall(state.wall);
  resolveArt({});
  await new Promise((resolve) => setImmediate(resolve));
  const mini = host.get();
  assert.equal(mini.loading, false, 'Finalize installs the minigame element');
  assert.equal(mini.clockMs, 1000, 'the frame clock starts at the mount ctx sample');
  assert.equal(mini.wallPendingMs, undefined, 'Finalize discards the loader interval');
  // OK arrives 25 ms after the load; the next draw is 25 ms later.
  state.wall = 1_800_000_002_025;
  host.step({ type: 'key', key: M.KEY.OK });
  assert.equal(mini.state.timer.paused, false);
  assert.equal(mini.state.timer.startMs, 1025,
    'TimerPause(0) @0x79134 samples the same translated frame clock as the key');
  host.step({ type: 'tick', nowMs: 1050, wallMs: 25 });
  assert.equal(M.timerRemaining(mini.state, 1050), 9975,
    'a 10 s Press timer loses only the 25 ms after OK, never the 1000 ms art load');
});

// Native: MiniGame_TimerPause(0) @0x79134 samples the SAME currentTime domain
// the Press draw reads (@0x7c0d0: remaining = dur + start - accum - now).
// The port's frame domain discards the async art-load wall time, while the
// production ctx clock falls back to the mount-relative wall span when no
// mount is installed. The intro-OK resume must take the host-passed key
// nowMs (the frame-domain key instant), never re-sample that clock: with a
// 1000 ms load behind it, OK at frame 25 and the draw at frame 50 leave
// 9975 ms of the 10 s Press timer, not 10975.
test('S18-06: the intro OK resumes at the passed key instant even when the ctx clock still spans the load', () => {
  const E = 1800000000000;
  const map = {
    id: 0, sceneId: 0, imageId: 0, doors: [], sprites: [],
    conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
  s.enterMap(0);
  let wall = E + 1000;
  const h = hostContext(vm, { rop3: { session: s }, rop3WallNow: () => wall },
    [`globalThis.ctx = ({${objectMethodSource('rop3Session', 'minigameCreateCtx')}});`]);
  const ctx = h.ctx.minigameCreateCtx(6);
  assert.equal(typeof ctx.clock, 'function', 'the production ctx carries its wall clock');
  let state = M.createMiniGame(6, ctx);
  const startCtx = ctx.nowMs;
  wall = E + 2025; // 1000 ms of art loading, then OK 25 ms later
  state = M.miniKeyPressed(state, M.KEY.OK, startCtx + 25);
  assert.equal(state.timer.paused, false, 'TimerPause(0) @0x79134 resumed the countdown');
  assert.equal(state.timer.startMs, startCtx + 25,
    'the resume anchor is the frame-domain key instant, not the mount-relative wall sample');
  wall = E + 2050;
  state = M.miniFrame(state, startCtx + 50).state;
  assert.equal(M.timerRemaining(state), 9975,
    'the draw reads the same domain as the resume: 10000 - (50 - 25)');
});
