/** Approved ROP1-B242 (S07-01): pack-1 title prompt blink.
 *
 * Native TitleFrame_Render 0x5de7c advances the sprite counter _titleSprite+0xc
 * (0x91004) at 0x5e014..0x5e030 and hides the prompt when the post-increment
 * value is 12 mod 13 (0x5e068..0x5e098, divide-by-13 magic 0x4ec4ec4f,
 * literal 0x5e1b0). SS_DrawSpriteFrame 0x5d24c wraps that same counter at 41
 * (0x5d26c..0x5d290), so the APK's hidden ticks are 12, 25, 38, 53, 66, ...
 * (one 15-tick gap per 41-frame cycle). The owner-approved correction keeps
 * the sprite animation at 41 frames but drives the prompt from a separate
 * non-wrapping paint tick, so it hides exactly at 12 + 13k.
 *
 * These tests drive the production drawTitle/titleOps path in src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostContext } from './helpers/s07-host.js';
import { createStartupSplash } from '../src/ui/native-startup-splash.js';
import { TITLE_FRAME_COUNT, titleDrawList, titleLayout } from '../src/render/title.js';

const HIDDEN_200 = [];
for (let tick = 12; tick <= 200; tick += 13) HIDDEN_200.push(tick);

function fixture(pack = 1) {
  const renders = [];
  const spriteFrames = [];
  const directionParts = (rct, seq, frame) => {
    spriteFrames.push([seq, frame]);
    return [];
  };
  const c = hostContext(['titleOps', 'drawTitle', 'handoffSplashToTitle', 'enterStartupSplash'], {
    GAME_PACK: { id: pack }, screen: 'title', request: 7, appHidden: false,
    titleFrame: 0, titleBlinkTick: 0, TITLE_FRAME_COUNT, TITLE_CADENCE_MS: 50,
    titleDrawList, titleLayout, directionParts,
    sprites: new Map([['s/RCT', {}]]), manifest: {}, childItems: () => [],
    singleImage: () => ({ src: 'image', format: 'png' }),
    gate: { isCurrent: token => token === 7 },
    renderer: {
      invalidate() {},
      present() {},
      render(input) { renders.push(input); return Promise.resolve('painted'); },
    },
    ensureTrack() {}, notify() {}, buildTitleMenu() {}, syncChrome() {},
    paintStartupLoader() {}, gameTouchClock: () => 1000,
    splash: null, splashArt: null, splashTitleReady: false, splashShownThisBoot: false,
    lastSplashTick: 0, lastTick: 0, lastPanelSig: null, startBtn: {},
    createStartupSplash, SPLASH_COUNTER_LIMIT: 50, gameFrame: 0, INSPECT: false,
    splashLive: () => true,
  });
  return {
    c, renders, spriteFrames,
    hiddenTicks() {
      return renders
        .map((input, index) => (input.ops.some((op) => op.id === 'prompt') ? null : index + 1))
        .filter((tick) => tick !== null);
    },
    setSplash() {
      c.splash = {
        presented: true, counter: 51, markFinished: () => true, retire() {},
      };
      c.splashTitleReady = true;
      c.splashArt = {};
    },
  };
}

test('ROP1-B242 (S07-01): 200 pack-1 title paints hide the prompt exactly on 12 + 13k', async () => {
  const h = fixture(1);
  for (let paint = 0; paint < 200; paint++) await h.c.drawTitle(7);
  assert.deepEqual(h.hiddenTicks(), HIDDEN_200,
    'the approved blink tick hides on 12, 25, 38, 51, 64, ... (never the APK 15-tick gap)');
  for (let i = 1; i < HIDDEN_200.length; i++) {
    assert.equal(HIDDEN_200[i] - HIDDEN_200[i - 1], 13, `interval before tick ${HIDDEN_200[i]}`);
  }
  // The sprite animation still runs 0..40 and wraps, independent of the blink.
  const drawn = [];
  for (let i = 0; i < h.spriteFrames.length; i += 3) drawn.push(h.spriteFrames[i][1]);
  assert.deepEqual(drawn, Array.from({ length: 200 }, (_, tick) => tick % TITLE_FRAME_COUNT));
  assert.equal(h.c.titleBlinkTick, 200);
});

test('ROP1-B242 (S07-01): packs 2-6 keep the APK frame-bound prompt rule', async () => {
  for (let frame = 0; frame < TITLE_FRAME_COUNT; frame++) {
    const ops = titleDrawList(frame);
    const hidden = (frame + 1) % 13 === 12;
    assert.equal(ops.some((op) => op.id === 'prompt'), !hidden, `frame ${frame}`);
  }
  const h = fixture(2);
  for (const [frame, hidden] of [[11, true], [24, true], [37, true], [38, false], [40, false]]) {
    h.renders.length = 0;
    h.c.titleFrame = frame;
    await h.c.drawTitle(7);
    assert.equal(!h.renders[0].ops.some((op) => op.id === 'prompt'), hidden, `pack2 frame ${frame}`);
  }
});

test('ROP1-B242 (S07-01): title entry restarts the sprite frame and the blink tick', async () => {
  const h = fixture(1);
  h.c.titleFrame = 17;
  h.c.titleBlinkTick = 41;
  h.setSplash();
  assert.equal(h.c.handoffSplashToTitle(7), true);
  assert.equal(h.c.titleFrame, 0, 'title entry still resets the 41-frame sprite counter');
  assert.equal(h.c.titleBlinkTick, 0, 'title entry restarts the prompt tick at the same point');

  h.c.titleFrame = 23;
  h.c.titleBlinkTick = 77;
  h.c.enterStartupSplash(7);
  assert.equal(h.c.titleFrame, 0, 'boot entry resets the sprite counter as before');
  assert.equal(h.c.titleBlinkTick, 0, 'boot entry resets the prompt tick as before');

  // After the restart the first hidden paint is again tick 12.
  const h2 = fixture(1);
  h2.c.titleFrame = 17;
  h2.c.titleBlinkTick = 41;
  h2.setSplash();
  h2.c.handoffSplashToTitle(7);
  for (let paint = 0; paint < 13; paint++) await h2.c.drawTitle(7);
  assert.deepEqual(h2.hiddenTicks(), [12]);
});
