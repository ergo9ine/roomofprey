// Real GameSession + real processEffects/gameStep/startTimer host owners.
// The image transport is a controlled successful decode (fake renderer), so
// the assertions are about host ordering, not measured device latency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { singleImage, loadManifest } from '../src/resources/assets.js';
import { resolveInitialBg } from '../src/resources/maps.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

const manifest = loadManifest(JSON.parse(
  readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8'),
), { base: '/' });

// Native: EventMgr_setParam1 0x38860..0x3887c (opcode 22) multiplies minutes
// by 60000 and tail-calls GameFrame_TimerOn 0x3d144. TimerOn stores the limit
// at 0x3d154, samples the running anchor at 0x3d15c..0x3d160, resumes at
// 0x3d168, and only then tail-calls DM_LoadImage 0x34b70 for i/_IMG_TN at
// 0x3d184. The guest cannot execute the following textbox opcodes (or any
// later frame/input) until that load returns.
// Approved ROP1-B267 (S18-02, round 25): the armed gas clock is paused
// while the event owns the frame, so the strip load holds the continuation
// but the decode interval is not charged to the paused clock.
test('S21-R6-01/ROP1-B267: opcode 22 anchors the clock and holds the continuation until i/_IMG_TN settles', async () => {
  // Script chunk: 16 0a (opcode 22, 10 minutes) then 25 00 01 (opcode 37
  // textbox, profile 0, string 1). Conditions chunk 0 = function 1.
  const h = makeS05Host({ w: 240, h: 206, pack: 1,
    script: '160a250001', strings: [{ id: 1, text: '시간 제한' }] });
  const c = h.c, session = h.session;
  let clock = 100000;
  const loads = [], pending = [];
  const renderer = {
    loadImage(url, format, options) {
      loads.push({ url, format, options });
      return new Promise(resolve => pending.push(resolve));
    },
  };
  Object.assign(c, {
    GAME_PACK: { id: 1 }, manifest, renderer, singleImage, resolveInitialBg,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    Date: { now: () => clock },
    gameTouchClock: () => clock,
    startTimer: null, stopTimer: null,
    preflightNativeTimerStrip: null, queueNativeFrameLoad: null,
    nativeFrameLoadBarrier: null, clearNativeFrameLoad: null,
    dropStaleNativeFrameLoad: null, nativeFrameLoad: null,
    tickDialogueReveal: () => false,
    // Map-entry branch of the same real drain: no track, no placed sprites.
    audioOwner: { markRoomTransition() {}, stopBgm() {} },
    ensureTrack: () => {}, placedSprites: { reset() {} },
    armedUseSlot: null, armedCombineSlot: null, transferDraft: null, useCursorArmed: false,
  });
  loadFunctions(c, ['startTimer', 'stopTimer', 'processEffects', 'nativeMapBgmKey']);
  // The opcode-22 load barrier is the production code under test. On the
  // base commit these owners do not exist yet, so the unchanged
  // processEffects/gameStep run without a barrier and the ordering
  // assertions below fail. Loading each name separately keeps that base
  // comparison behavioural instead of an extraction error.
  for (const name of ['preflightNativeTimerStrip', 'queueNativeFrameLoad',
    'nativeFrameLoadBarrier', 'clearNativeFrameLoad', 'dropStaleNativeFrameLoad']) {
    try { loadFunctions(c, [name]); } catch { /* absent before the fix */ }
  }

  // Re-enter the room so the same real VM pushes the timer + textbox effect
  // pair into the real host drain (the helper already consumed its boot run).
  session.enterMap(900);
  const effects = session.drainEffects();
  assert.deepEqual(effects.filter(effect => effect.type === 'timer'),
    [{ type: 'timer', mapId: 900, minutes: 10, running: true }]);
  assert.equal(effects.some(effect => effect.type === 'textbox'), true);

  const strip = singleImage(manifest, 'i/_IMG_TN');
  clock = 100000;
  c.processEffects(effects, c.request);
  // The load is requested inside the same guest callback, after the anchor.
  assert.deepEqual(loads, [{ url: strip.src, format: strip.format, options: undefined }]);
  // Approved ROP1-B267: armed paused because the textbox event owns the frame.
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.endsAt, 100000 + 600000);
  assert.equal(c.timerRun.remainingMs, 600000);
  assert.deepEqual(h.paints, [], 'the continuation is not presented during the load');

  // The next production frame waits for the same load before rendering.
  const step = c.gameStep(c.request);
  assert.equal(typeof step?.then, 'function');
  assert.deepEqual(h.paints, []);
  // A 2000 ms decode while the clock is paused is not charged.
  clock = 102000;
  pending.forEach(resolve => resolve({ width: 107, height: 11 }));
  await step;
  assert.equal(h.paints.length, 1, 'the continuation paints once after the load');
  assert.equal(c.timerRun.running, false);
  assert.equal(c.timerRun.remainingMs, 600000);
});
