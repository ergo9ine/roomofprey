/**
 * S13-V02 — Timing minigame samples its deadline during timer draw instead
 * of before background paint, preserves sampled digits across clips, and
 * evaluates failure only after painting all three clips.
 *
 * Native libroomofprey2.arm32:
 *  - MiniGame_Timing_drawTimer @0x65d2c:
 *    0x65da0 paints the timer box before the two clock reads at 0x660b8/0x660dc.
 *    The derived seconds select all three clips at 0x65ec4, 0x65f3c, 0x65fac.
 *    Only afterwards 0x65fb8 tests those seconds and tails through 0x660a0 to SetPop(2).
 *    Independent ARM execution:
 *      - at 34010 the three clipX values are [0, 0, 70] before failure
 *      - at 33010 they are [0, 7, 70]
 *      - crossing during digits retains PLAY for this callback.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../src/game/rop2/minigames/index.js';
import { createRealRoP2HostContext } from './helpers/rop2-mini-host.js';

function createTimingHost({ src, headNow, onDrawImage = null }) {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.wait = 'minigame';

  let currentNow = headNow;
  const customRenderer = {
    ctx: {
      save: () => {},
      restore: () => {},
      drawImage: (img, ...args) => {
        if (onDrawImage) onDrawImage(img, ...args);
      },
      fillRect: () => {},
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
      globalAlpha: 1,
      fillStyle: '#000',
      strokeStyle: '#000',
      font: '',
    },
  };

  const h = createRealRoP2HostContext({
    src,
    session: s,
    customRenderer,
  });
  h.sandbox.Date.now = () => currentNow;

  const mg = createMiniGame(4, { rng: () => 0, nowMs: 10000 });
  const playState = stepMiniGame(mg, KEY.OK).state; // dismiss intro -> PLAY
  assert.equal(playState.popup, 'play');

  const dummyImg = { width: 100, height: 100 };
  const stimerImages = Array.from({ length: 12 }, () => ({ width: 100, height: 100, src: 'i/IMG_STIMER', record: 'i/IMG_STIMER' }));
  const childArray = Array.from({ length: 12 }, () => dummyImg);

  h.sandbox.rop2Mini = {
    slot: 4,
    family: 'Timing',
    state: playState,
    art: {
      images: {
        'i/IMG_MINI_04': childArray,
        'i/IMG_MINI_04_T': childArray,
        'i/IMG_STIMER': stimerImages,
        'i/IMG_GAME_FRAME_02': childArray,
        0: childArray,
      },
      sprites: {},
      texts: { entries: {} },
    },
    clockMs: headNow - 50,
    lastSliceMs: 50,
    sliceCount: 1,
    slices: 1,
    env: { origin: { ox: 120, oy: 200 } },
  };

  return {
    h,
    s,
    get now() { return currentNow; },
    set now(v) { currentNow = v; },
  };
}

test('S13-V02: failure frame still paints the sampled zero digits [0, 0, 70]', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  // Head at 33990. During background draw, time advances 20 ms to 34010.
  // Remaining duration at draw: 25000 - (34010 - 10000) = 990 ms (< 1000 ms -> secs = 0).
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
    onDrawImage: () => {
      env.now = 34010;
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play', 'frame-head slice keeps play state');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  // Native: at 34010 the three clipX values are [0, 0, 70]
  assert.deepEqual(stimerClips, [0, 0, 70], 'expiry frame paints sampled 00 timer clips');
  assert.equal(audit.popup, 'failure', 'paint audit must reflect failure popup');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure', 'rop2Mini state must transition to failure');
  assert.equal(env.h.sandbox.rop2Mini.state.timer.accumMs, 24010, 'timer must bank 24010 ms on failure pause');

  const popupText = audit.text.find((t) => t.kind === 'popup');
  assert.ok(popupText, 'failure popup card must be painted');
  assert.equal(popupText.popup, 'failure');
});

test('S13-V02: an ordinary live second change updates the digits to [0, 7, 70]', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  // Head at 32990. During background draw, time advances 20 ms to 33010.
  // Frame-head had remaining: 25000 - (32990 - 10000) = 2010 ms (secs = 2 -> [0, 14, 70]).
  // Post-box timer sample at 33010 has remaining: 25000 - (33010 - 10000) = 1990 ms (secs = 1 -> [0, 7, 70]).
  const env = createTimingHost({
    src: appSrc,
    headNow: 32990,
    onDrawImage: () => {
      env.now = 33010;
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 32990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 7, 70], 'live second tick updates digits from frozen [0, 14, 70] to [0, 7, 70]');
  assert.equal(audit.popup, 'play', 'popup remains play');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');
});

test('S13-V02: crossing the deadline during clips cannot change the sampled verdict', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  // Head at 33990. Box is drawn at 33990 (secs = 1 -> clips [0, 7, 70]).
  // First STIMER clip draw takes 20 ms, pushing time to 34010 (remaining < 1000 ms).
  // Native does not recheck seconds between clips; it emits all three clips and keeps PLAY.
  let clipCostConsumed = false;
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
    onDrawImage: (img) => {
      if (img?.src === 'i/IMG_STIMER' && !clipCostConsumed) {
        env.now = 34010;
        clipCostConsumed = true;
      }
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 7, 70], 'all three clips are drawn with post-box sampled seconds');
  assert.equal(audit.popup, 'play', 'crossing during clips does not fail this frame');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');
});

test('S13-V02: independent second Timing read detects full-duration exhaustion (MC_knlCurrentTime @0x660b8/0x660dc)', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  // Native MiniGame_Timing_drawTimer @0x65d2c:
  // First read @0x660b8 calculates remaining in r6:r7.
  // Independent second read @0x660dc calculates elapsed in r2:r3.
  // 0x65e00..0x65e18 and 0x65fc4..0x65fcc test duration against second elapsed.
  // If elapsed2 >= duration, seconds forced to 0 -> clips [0, 0, 70] and SetPop(2) @0x660a0.
  let reads = 0;
  let wall = 33990;
  const env = createTimingHost({
    src: appSrc,
    headNow: 33990,
  });
  env.h.sandbox.Date.now = () => {
    reads += 1;
    const r = wall;
    wall += 1020; // 1020 ms delay makes read 2 >= 35000 duration
    return r;
  };

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  const audit = JSON.parse(env.h.canvas.dataset.rop2MiniPaint);
  const stimerClips = audit.images.filter((i) => i.src === 'i/IMG_STIMER').map((i) => i.clipX);

  assert.deepEqual(stimerClips, [0, 0, 70], 'second-read exhaustion forces [0, 0, 70] clips');
  assert.equal(audit.popup, 'failure', 'must enter failure on full-duration exhaustion');
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure');
});

test('S13-V02: timer pause sample follows all three digits (MC_knlCurrentTime @0x64d18)', () => {
  const appSrc = fs.readFileSync('src/app.js', 'utf8');

  // Box drawn at 34010. First clip takes 20 ms -> wall advances to 34030.
  // Fresh SetPop TimerPause sample at 0x64d18 samples 34030 and banks 24030 (not 24010).
  let clipCostPaid = false;
  const env = createTimingHost({
    src: appSrc,
    headNow: 34010,
    onDrawImage: (img) => {
      if (img?.src === 'i/IMG_STIMER' && !clipCostPaid) {
        env.now = 34030;
        clipCostPaid = true;
      }
    },
  });

  env.h.sandbox.rop2MiniStep({ type: 'tick', nowMs: 33990, frames: 1 });
  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'play');

  env.h.paint();

  assert.equal(env.h.sandbox.rop2Mini.state.popup, 'failure');
  assert.equal(env.h.sandbox.rop2Mini.state.timer.accumMs, 24030, 'post-digits pause sample banks 24030 ms');
});
