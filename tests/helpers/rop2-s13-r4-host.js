import fs from 'node:fs';
import { RoP2GameSession } from '../../src/packs/rop2/core/vm.js';
import { ROP2_PACK } from '../../src/game/registry.js';
import { createMiniGame, stepMiniGame, KEY } from '../../src/packs/rop2/core/minigames/index.js';
import { createRealRoP2HostContext } from './rop2-mini-host.js';

/** Real app.js Process, family render, chapter render and lifecycle functions. */
export function timedHost({ slot = 6, start = 1000, head = 10050, bank = 100000,
  backgroundMs = 0, buttonMs = 0, digitMs = 0, familyDigitMs = 0 } = {}) {
  const session = new RoP2GameSession({ maps: [], sprites: [], gamePack: ROP2_PACK,
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]), clearCount: 0 });
  session.wait = 'minigame';
  session.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: bank, paused: false };
  session.game.playTimeMs = 100000;
  let now = head;
  let background = true, button = true, digit = true, familyDigit = true;
  const trace = [];
  const ctx = {
    save() {}, restore() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, stroke() {}, fill() {}, fillText() {}, clearRect() {},
    setTransform() {}, translate() {}, scale() {}, rotate() {}, globalAlpha: 1,
    measureText: () => ({ width: 10 }),
    fillRect() { if (background) { background = false; now += backgroundMs; } },
    drawImage(image, ...args) {
      trace.push({ record: image.src, args, now, chapter: session.game.timer2.elapsedMs,
        paused: session.game.timer2.paused });
      if (image.src === 'i/IMG_MINI_06_T' && button) { button = false; now += buttonMs; }
      if (image.src === 'i/IMG_TIMER' && digit) { digit = false; now += digitMs; }
      if (image.src === 'i/IMG_STIMER' && familyDigit) { familyDigit = false; now += familyDigitMs; }
    },
  };
  const h = createRealRoP2HostContext({ src: fs.readFileSync(new URL('../../src/packs/rop2/index.js', import.meta.url), 'utf8'),
    session, customRenderer: { ctx } });
  h.sandbox.Date.now = () => now;
  const images = {};
  for (const [record, width, height, count] of [
    ['i/IMG_STIMER', 77, 9, 1], ['i/IMG_MINI_06', 204, 12, 2],
    ['i/IMG_MINI_06_T', 40, 24, 2], ['i/IMG_MINI_04', 200, 80, 12],
    ['i/IMG_MINI_04_T', 29, 27, 12], ['i/IMG_TIMER', 99, 13, 1],
  ]) images[record] = Array.from({ length: count }, () => ({ src: record, width, height }));
  const state = stepMiniGame(createMiniGame(slot, { nowMs: start, rng: () => 0 }), KEY.OK).state;
  h.sandbox.rop2Mini = { slot, family: state.family, state, art: { images, sprites: {}, texts: { entries: {} } },
    clockMs: head - 50, lastSliceMs: 50, slices: 1, env: { origin: { ox: 120, oy: 200 } } };
  return { h, session, trace, get now() { return now; }, set now(value) { now = value; },
    get state() { return h.sandbox.rop2Mini.state; },
    frame(ms = 50) { h.sandbox.rop2GameSlice(ms); h.paint(); },
  };
}
