/**
 * S13-V01 — PLAY chapter countdown includes work done before minigame drawTimer poll.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Render @0x68748:
 *    The ten-case dispatcher at 0x68748 selects the family. Balance-6 calls
 *    Balance_Render at 0x687c0, then 0x687c4 branches to 0x6877c. The shared PLAY tail
 *    0x68790-0x687a8 resumes/polls GameFrame_drawTimer(1) only after that work.
 *  - GameFrame_getCurRemainTime @0x43058:
 *    Running path 0x4308c-0x430b8 samples MC_knlCurrentTime at 0x43094 and
 *    computes limit + start - banked - freshNow. drawTimer also samples current time
 *    at 0x457fc/0x45800 for its expiry compare.
 *  - GameFrame_HideNotify @0x43158 -> GameFrame_TimerPause @0x43170:
 *    Pause banks now-start exactly once; live precharge is consumed/deducted so hide
 *    does not duplicate accrual.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';
import { timedHost } from './helpers/rop2-s13-r4-host.js';

test('S13-V01: running minigame charges background render work to chapter clock and fires expiry', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 599935 ms, limit 600000 ms -> 65 ms remaining before this frame
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599935,
    paused: false,
  };

  let simulatedNow = 10050;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: () => {
        // Background drawing takes 20 ms, advancing wall clock to 10070
        simulatedNow = 10070;
      },
      getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      fillRect: () => {
        // Background / HUD drawing takes 20 ms, advancing wall clock to 10070
        simulatedNow = 10070;
      },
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

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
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

  // Frame head is at 10050 (50 ms slice). 599935 + 50 = 599985 ms (15 ms remaining).
  h.sandbox.rop2GameSlice(50);
  assert.equal(s.game.timer2.loaded, true, 'timer still loaded before canvas paint');

  // Paint runs: background draw advances wall clock to 10070 (20 ms work).
  // Total elapsed since last sample = 50 + 20 = 70 ms.
  // 599935 + 70 = 600005 ms >= 600000 ms -> post-family drawTimer poll expires!
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.loaded, false, 'chapter timer stopped on expiry dispatch');
  assert.notEqual(s.wait, 'minigame', 'session transitioned wait on chapter expiry');
});

test('S13-V01: hide after live poll precharge banks each millisecond only once without duplicate accrual', () => {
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
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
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

  const actualStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return actualStep(...args);
  };

  // Frame 1: head 10050, step work 20 ms -> poll precharges 20 ms to 100070
  h.sandbox.rop2GameSlice(50);
  h.paint(); // The family renderer and its following chapter poll run in paint.
  assert.equal(s.game.timer2.elapsedMs, 100070, 'Frame 1 includes 50 ms slice + 20 ms work');

  // Hide at 10080 (10 ms after 10070):
  // Outstanding precharge (20 ms) must be deducted from 10080 - 10050 = 30 ms net delta = 10 ms.
  // 100070 + 10 = 100080 ms (never 100100 ms).
  simulatedNow = 10080;
  h.sandbox.rop2OnAppHide();
  assert.equal(s.game.timer2.elapsedMs, 100080, 'Hide at 10080 banks exactly 100080 ms without duplicate accrual');
});

test('S13-V01: pre-poll precharge is deducted on the next frame to prevent double accrual across consecutive slices', () => {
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
  const h = createRealRoP2HostContext({
    src: appSrc,
    session: s,
  });
  h.sandbox.Date.now = () => simulatedNow;

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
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

  const origStep = h.sandbox.stepMiniGame;
  h.sandbox.stepMiniGame = (...args) => {
    simulatedNow += 20;
    return origStep(...args);
  };

  // Frame 1: head 10050, poll 10070 -> 50 ms + 20 ms precharge = 100070 ms
  h.sandbox.rop2GameSlice(50);
  h.paint();
  assert.equal(s.game.timer2.elapsedMs, 100070, 'Frame 1 includes 50 ms slice + 20 ms pre-poll work');

  // Frame 2: head 10100, poll 10120 -> net 30 ms + 20 ms new precharge = 100120 ms
  simulatedNow = 10100;
  h.sandbox.rop2GameSlice(50);
  h.paint();
  assert.equal(s.game.timer2.elapsedMs, 100120, 'Frame 2 nets 50 ms without duplicate accrual');
});

test('S13-V01: slice then paint then hide banks each millisecond exactly once without double deduction', () => {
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

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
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

  // Slice runs at 10050: banks 50 ms -> 100050 ms.
  h.sandbox.rop2GameSlice(50);

  // Paint runs: 20 ms drawing cost before pre-digit chapter timer poll -> 100070 ms, precharge 20 ms.
  h.sandbox.rop2PaintFrame({ scheduled: true });
  assert.equal(s.game.timer2.elapsedMs, 100070);

  // App hides at 10080 (10 ms after 10070).
  // Total time since frame head (10050) is 30 ms. Precharge is 20 ms.
  // Net uncharged time is 10 ms. Total elapsed banked must be 100080 ms.
  simulatedNow = 10080;
  h.sandbox.rop2OnAppHide();

  assert.equal(s.game.timer2.elapsedMs, 100080, 'Hide at 10080 after paint at 10070 must bank 100080 ms');
});

test('S13-V01: crossing chapter deadline during chapter digit painting waits for next callback', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });

  s.wait = 'minigame';
  // Banked 599935 ms, limit 600000 ms -> 65 ms remaining before this frame
  s.game.timer2 = {
    loaded: true,
    limitMs: 600000,
    elapsedMs: 599935,
    paused: false,
  };

  let simulatedNow = 10050;
  let digitCostPaid = false;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: (image) => {
        // In native GameFrame_drawTimer @0x4511c:
        // getCurRemainTime samples at 0x43094, and expiry sample is taken at 0x45800.
        // BOTH happen BEFORE the digit clips at 0x4533c..0x4573c.
        // If drawing the chapter digits takes 20 ms, bringing wall clock past the deadline,
        // the saved pre-digit expiry sample is used, keeping timer2.loaded = true.
        if (!digitCostPaid && image?.src === 'i/IMG_TIMER') {
          simulatedNow += 20;
          digitCostPaid = true;
        }
      },
      fillRect: () => {},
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

  const mg = createMiniGame(6, { rng: () => 0, nowMs: 10000 });
  const mgState = stepMiniGame(mg, KEY.OK).state;
  assert.equal(mgState.popup, 'play');

  h.sandbox.rop2Mini = {
    slot: 6,
    family: 'Balance',
    state: mgState,
    art: {
      images: {
        'i/IMG_TIMER': [{ width: 100, height: 20, src: 'i/IMG_TIMER' }],
      },
      sprites: {},
      texts: {},
    },
    clockMs: 10000,
    lastSliceMs: 50,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  // Slice at 10050 advances 50 ms -> 599985 ms (15 ms remaining).
  h.sandbox.rop2GameSlice(50);
  assert.equal(s.game.timer2.loaded, true);

  // Paint runs:
  // Before digit painting, elapsed is 599985 ms (15 ms remaining < limit 600000).
  // During digit painting, 20 ms elapses (wall reaches 10070).
  // Because expiry was sampled before the digit clips, timer2.loaded remains true!
  h.sandbox.rop2PaintFrame({ scheduled: true });

  assert.equal(s.game.timer2.loaded, true, 'timer2 remains loaded during the digit-painting frame');
});

// GameFrame_drawTimer @0x45108: first read 0x43094, independent expiry
// read 0x45800, eight clips, THEN the saved comparison 0x457c0/0x45824.
test('S13-V01: a zero-extra render still takes two chapter reads and expires after eight cells', () => {
  const e = timedHost({ start: 10000, bank: 599935 });
  let buttons = 0, chapterReads = 0, digits = 0;
  const ctx = e.h.sandbox.renderer.ctx;
  const draw = ctx.drawImage;
  ctx.drawImage = (image, ...args) => {
    if (image.src === 'i/IMG_MINI_06_T') buttons += 1;
    if (image.src === 'i/IMG_TIMER') {
      assert.equal(e.session.game.timer2.loaded, true, 'TimerOff follows digit drawing');
      digits += 1;
    }
    draw(image, ...args);
  };
  e.h.sandbox.Date.now = () => {
    if (buttons === 2) return chapterReads++ === 0 ? 10050 : 10070;
    return e.now;
  };
  const polls = [];
  const poll = e.session.pollTimer;
  e.session.pollTimer = function (...args) {
    polls.push({ digits, reads: chapterReads });
    return poll.apply(this, args);
  };
  e.frame();
  assert.equal(e.session.game.timer2.loaded, false, 'independent second sample reaches chapter expiry');
  assert.equal(chapterReads, 2, 'exactly the two pre-digit chapter clock reads');
  assert.equal(digits, 8);
  assert.deepEqual(polls, [{ digits: 8, reads: 2 }], 'one post-family expiry comparison per render');
});

// GameFrame_drawTimer @0x45108: the entry readout (getCurRemainTime @0x43094)
// and the expiry compare (@0x45800 vs @0x457c0) are INDEPENDENT wall samples.
// A backward CLOCK_REALTIME step between them (the guest reads ftime @0x80a14)
// keeps a chapter the entry readout already crossed:
// 599955 + 10030 - 10000 = 599985 < 600000 → eight clips, no expiry.
test('S13-V01: a backward second chapter sample preserves the chapter', () => {
  const e = timedHost({ start: 10000, bank: 599955 });
  const advance = e.session.advanceGameClock;
  e.session.advanceGameClock = function (...args) {
    const value = advance.apply(this, args);
    if (args[0] === 0 && args[3]?.deferPoll) e.now += -20;
    return value;
  };
  e.frame();
  assert.equal(e.session.game.timer2.loaded, true, 'expiry elapsed 599985 keeps the chapter loaded');
  assert.equal(e.session.game.timer2.limitMs, 600000);
  assert.equal(e.trace.filter((d) => d.record === 'i/IMG_TIMER').length, 8, 'all eight entry-sampled cells draw');
});

// The expiry arm's second read is an ABSOLUTE wall sample (@0x45800), so the
// minigame render path passes its saved delta signed; every other pollTimer
// caller keeps the historical positive-only extra.
test('S13-V01: pollTimer applies a signed second-sample delta only for the minigame render path', () => {
  const fresh = () => new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK,
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]), clearCount: 0 });
  const arm = (s) => {
    s.wait = 'minigame';
    s.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 600005, paused: false };
  };
  const other = fresh();
  arm(other);
  assert.equal(other.pollTimer(1, -20), 'expiry', 'other callers keep the positive-only extra');
  assert.equal(other.game.timer2.loaded, false);
  const render = fresh();
  arm(render);
  assert.equal(render.pollTimer(1, -20, { allowSignedExtra: true }), null, '599985 < 600000: the render path keeps the chapter');
  assert.equal(render.game.timer2.loaded, true);
  assert.equal(render.game.timer2.limitMs, 600000);
});
