/**
 * S13-R4-02 — A minigame result pauses the chapter timer at the pause instant
 * rather than only the frame-head interval.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_SetPop @0x65bbc:
 *    Every changed non-PLAY popup calls GameFrame_TimerPause(1) at 0x65bf4-0x65bf8
 *    before pausing the family timer at 0x65c00.
 *  - GameFrame_TimerPause @0x430c0:
 *    The pause arm reads MC_knlCurrentTime at 0x43104 and writes
 *    accumulated + (fresh now - start) at 0x43108-0x4311c. This includes the
 *    current callback's work before the pause. Concrete ARM run: banked 100000,
 *    running start 10000, pause at 10070 -> 100070 ms.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { TIMING_OFF } from '../src/game/rop2/minigames/timing.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

test('S13-R4-02: minigame result popup banks elapsed chapter time through the pause sample', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 100000 ms, limit 600000 ms, clock running
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 1000 });
  const mgState = stepMiniGame(mg, KEY.OK).state; // dismissed intro -> PLAY
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Advance wall clock inside stepMiniGame (consuming 20 ms callback cost) rather than preloading input.nowMs
  const actualStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return actualStep(...args);
  };

  h.sandbox.rop2GameSlice(50);
  h.paint();

  assert.equal(h.sandbox.rop2Mini.state.popup, 'success');
  assert.equal(s.game.timer2.paused, true, 'chapter timer paused on result popup');

  // Native MiniGame_SetPop @0x65bbc -> GameFrame_TimerPause @0x430c0:
  // Banks 50 ms frame interval + 20 ms intra-frame work = 70 ms total -> 100070 ms.
  assert.equal(s.game.timer2.elapsedMs, 100070, 'elapsedMs must bank 70 ms (100070 ms total)');
});

test('S13-R4-02: renderer-produced minigame result includes background painting before pausing chapter timer', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 100000,
    paused: false,
  };

  let simulatedNow = 10050;
  let paintCostPaid = false;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      fillRect: () => {
        if (!paintCostPaid) {
          simulatedNow += 20;
          paintCostPaid = true;
        }
      },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: () => {},
      measureText: () => ({ width: 10 }),
      clearRect: () => {},
      setTransform: () => {},
      translate: () => {},
      scale: () => {},
      rotate: () => {},
      globalAlpha: 1,
    },
  };

  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => simulatedNow;

  // slot 6 (balance), start 1000ms. At wall 10050, 10000ms duration runs out -> success!
  const mg = createMiniGame(6, { rng: () => 0, nowMs: 1000 });
  const mgState = stepMiniGame(mg, KEY.OK).state; // dismissed intro -> PLAY
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: { images: {}, sprites: {}, texts: {} },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Process does not run Balance_Render. The live family runs during paint.
  h.sandbox.rop2GameSlice(50);
  assert.equal(h.sandbox.rop2Mini.state.popup, 'play');
  assert.equal(s.game.timer2.paused, false, 'chapter runs until the family SetPop call');

  // Background painting takes 20 ms, bringing wall clock to 10070.
  // In native ARM MiniGame_Render @0x686c4 -> Balance_Render @0x687c0 -> SetPop pause @0x43104,
  // the chapter pause sample is taken after background and family drawing.
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.elapsedMs, 100070, 'chapter elapsedMs must bank 70 ms total (50 ms slice + 20 ms background)');
});

// MiniGame_Render 0x686c4 -> Balance_drawTimer 0x67444 -> SetPop 0x66f20:
// chapter read 0x43104, ctx read 0x64d18, THEN button blits 0x674dc/0x6755c.
test('S13-R4-02: Balance pauses both clocks before its late buttons', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  e.frame();
  assert.equal(e.now, 10090);
  assert.equal(e.state.popup, 'success');
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9070);
  assert.ok(e.trace.filter(d => d.record === 'i/IMG_MINI_06_T').every(d => d.paused));
});

test('S13-R4-02: Balance seconds-zero crossing during background is judged in this frame', () => {
  const e = timedHost({ head: 9990, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.equal(e.state.timer.accumMs, 9010);
});

test('S13-R4-02: ctx pause independently samples after the chapter pause', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  const pause = e.session.pauseGameTimer;
  e.session.pauseGameTimer = function (...args) {
    const result = pause.apply(this, args);
    e.now += 3;
    return result;
  };
  e.frame();
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9073);
});

test('S13-R4-02: Timing result first reached during painting pauses chapter immediately', () => {
  const e = timedHost({ slot: 4, start: 10000, head: 33990, backgroundMs: 20 });
  e.frame();
  assert.equal(e.state.popup, 'failure');
  assert.equal(e.session.game.timer2.paused, true);
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 24010);
});

// MiniGame_SetPop @0x65bbc tails into SM_PlayEff(0,0) @0x7156c (@0x65c28 `b`,
// after the chapter pause @0x65bf8, the ctx pause @0x65c00 and the popup store
// @0x65c14) BEFORE returning to Balance_Render, which then blits its buttons
// (@0x674dc/@0x6755c). The hosted cue must fire at the SetPop boundary —
// deferring the family renderer must not delay it past the late button draws.
test('S13-R4-02: Balance result cue fires at SetPop, before the late button draws', () => {
  const e = timedHost({ backgroundMs: 20, buttonMs: 20 });
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame();
  assert.equal(e.state.popup, 'success');
  assert.deepEqual(cues, [{ time: 10070 }], 'SM_PlayEff is requested at the 10070 SetPop, not after the 20 ms button work');
  assert.equal(e.state.sfxCount | 0, 0, 'the boundary cue consumes the banked request (no post-frame replay)');
  assert.equal(e.session.game.timer2.elapsedMs, 100070);
  assert.equal(e.state.timer.accumMs, 9070);
});

// Timing_drawTimer's SetPop(2) @0x660a0 likewise precedes the keypad frame and
// the twelve i/IMG_MINI_04_T blits (@0x66390..0x663e8): one cue at the SetPop
// sample, none replayed by the post-frame drain.
test('S13-R4-02: Timing result cue fires at SetPop, before the late keypad draws', () => {
  const e = timedHost({ slot: 4, start: 10000, head: 33990, backgroundMs: 20 });
  let keypad = true;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_04_T' && keypad) { keypad = false; e.now += 15; }
    draw(image, ...args);
  };
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame();
  assert.equal(e.state.popup, 'failure');
  assert.deepEqual(cues, [{ time: 34010 }], 'SM_PlayEff is requested at the 34010 SetPop, not after the 15 ms keypad work');
  assert.equal(e.state.sfxCount | 0, 0, 'the boundary cue consumes the banked request (no post-frame replay)');
});

// P2-TC-01 through the real host: the settle frame runs TWO changed SetPops
// (createNum SetPop(1) @0x65d18, then secs==0 drawTimer SetPop(2) @0x660a0 —
// both pass the ldrsb/cmp/beq guard @0x65be0 and reach the SM_PlayEff(0,0) arm
// @0x65c10..0x65c18). Both cues fire at their own SetPop boundary, before the
// late keypad work; the post-frame drains replay neither.
test('S13-R4-02: Timing settle frame keeps BOTH result cues at their SetPop boundaries', () => {
  let st = stepMiniGame(createMiniGame(4, { nowMs: 0, rng: () => 1 }), KEY.OK).state;
  st = { ...st, mem: st.mem.slice() };
  st.mem[TIMING_OFF.rounds] = 0; // last command on screen
  for (let i = 0; i < 3; i += 1) st = stepMiniGame(st, 0x31).state;
  st = stepMiniGame(st, { type: 'tick', nowMs: 50 }).state;
  st = stepMiniGame(st, { type: 'tick', nowMs: 100 }).state;
  assert.equal(st.popup, 'play');
  const e = timedHost({ slot: 4, start: 0, head: 24001 });
  e.h.sandbox.rop2Mini.state = st;
  let keypad = true;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_04_T' && keypad) { keypad = false; e.now += 15; }
    draw(image, ...args);
  };
  const cues = [];
  e.h.sandbox.rop2Host.audio.handle = (event) => {
    if (event.type === 'minigame' && event.phase === 'pop') cues.push({ time: e.now });
  };
  e.frame(); // hosted frame samples 24001: 999 ms remain, secs == 0
  assert.equal(e.state.popup, 'failure');
  assert.deepEqual(cues, [{ time: 24001 }, { time: 24001 }], 'one cue per changed SetPop, both before the keypad work');
  assert.equal(e.state.sfxCount | 0, 0, 'both boundary cues consumed their banked requests');
});
