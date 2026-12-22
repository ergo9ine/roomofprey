// Live core mini-game engines using the same form state projection as boot.
import {
  createRoP5DialLock, pressRoP5DialLock, moveRoP5DialLock, releaseRoP5DialLock,
  stepRoP5DialLock, roP5DialSurface,
} from '../../src/packs/rop5/core/minigames/dial.js';
import { classifyRoP5Flick, rop5DialFormGeometry, rop5MontageFormGeometry } from '../../src/packs/rop5/host/boot.js';
import { createRoP5Montage, roP5MontageAction, roP5MontageTick } from '../../src/packs/rop5/core/minigames/montage.js';
import {
  createRoP5RollNumberLock, roP5RollTouchDown, roP5RollDrag, roP5RollFlick,
  stepRoP5RollNumberLock, roP5RollSurface,
} from '../../src/packs/rop5/core/minigames/roll.js';
import { createRoP5Keypad, pressRoP5Keypad, tickRoP5Keypad, roP5KeypadSurface } from '../../src/packs/rop5/core/minigames/keypad.js';
import { extractMinigamePayload } from '../../src/packs/rop5/host/cfl-ui-bridge.js';
import {
  createRoP5LockPick, roP5LockPickGeometry, stepRoP5LockPick, ROP5_LOCKPICK_STATE,
} from '../../src/packs/rop5/core/minigames/lockpick.js';

function syncGame(p, id, game) {
  for (const sound of game.sounds.splice(0)) p.surface.playSound(sound);
  const state = extractMinigamePayload(id, { state: game });
  p.adapters.get(id).setState(state);
}

export async function lockpick(p) {
  let input = {};
  function onContact({ phase, x, y }) {
    if (phase === 'press') input = { press: [x, y] };
    else input = { pointer: [x, y], released: phase === 'release' };
  }
  const row = Array.from({ length: 20 }, (_, i) => p.models.value(27, 0, i * 2));
  await p.open(36, 'lockPick', { row, onContact });
  const form = await p.surface.load(36);
  const geometry = roP5LockPickGeometry(form, p.surface.spriteSet(449), p.tables, row, 960, 640);
  const game = createRoP5LockPick({ rowIndex: 0, successScript: 38, failScript: 39 }, { row, geometry });
  p.begin();
  // LockPick consumes the input and advances its engine once per Draw.
  // The UI manager is not processed on this direct-form path.
  function draw() {
    stepRoP5LockPick(game, input);
    input = {};
    syncGame(p, 36, game);
  }
  draw();
  draw();
  const frames = [await p.frame(0, 0)];
  draw();
  for (let i = 0; i < 10; i += 1) {
    draw();
    p.advance(1, false);
  }
  frames.push(await p.frame(10, 0));
  draw();
  const box = geometry.pickGrabFrame;
  const x = game.pickX + box.x + Math.max(0, box.w - 24);
  const y = game.pickY + box.y + Math.max(0, (box.h >> 1) - 4);
  p.drag(Array.from({ length: 71 }, (_, i) => [x + i * 10, y]), {
    process: false, releaseDx: 5,
    afterSample(type) {
      if (type === 'pointermove') p.advance(1, false);
      draw();
    },
    stop: () => game.state !== ROP5_LOCKPICK_STATE.PLAY,
  });
  for (let i = 0; i < 6; i += 1) draw();
  frames.push(await p.frame(25, 0));
  return frames;
}

async function montage(p, frames) {
  const geometry = await rop5MontageFormGeometry(p.fetchBytes, p.tables, p.manager.surface);
  if (!geometry) throw new Error('Montage geometry unavailable');
  let game = createRoP5Montage({ match: 0, mismatch: 38, cancel: 39, geometry });
  const model = () => extractMinigamePayload(39, { state: game });
  function action(input) {
    const result = roP5MontageAction(game, input);
    game = result.state;
    for (const id of result.sounds) p.surface.playSound(id);
    adapter.setState(model());
  }
  const adapter = await p.open(39, 'montage', {
    ...model(),
    onConfirm: ({ action: key }) => action({ type: key === 'check' ? 'testimony-check' : key }),
    onSelectPart: ({ partIndex, dir }) => action({ type: 'part', part: partIndex, dir }),
  });
  p.pump.afterTick = () => {
    const prev = game.state;
    game = roP5MontageTick(game);
    if (game.state !== prev) adapter.setState(model());
  };
  frames.push(await p.frame(15, 15));
  p.advance(25);
  p.tap(487, 475);
  p.advance(15);
  p.advance(10, false);
  p.advance(15);
  p.tap(740, 178);
  frames.push(await p.frame(25, 15));
  p.pump.afterTick = null;
  p.close(39);
}

async function keypad(p, frames) {
  const game = createRoP5Keypad({ code: '1234', okScript: 38, failScript: 39 });
  const adapter = await p.open(40, 'keypad', {
    maxDigits: game.len, onKey: ({ key }) => pressRoP5Keypad(game, key),
  });
  for (let i = 0; i < 15; i += 1) tickRoP5Keypad(game);
  const update = () => adapter.setState(extractMinigamePayload(40, { state: roP5KeypadSurface(game) }));
  update();
  const start = await p.frame(40, 15);
  frames.push(start);
  // One sampled draw and a warmup to resolve the key centre.
  tickRoP5Keypad(game);
  tickRoP5Keypad(game);
  const face = start.ops.find((op) => op.kind === 'sprite' && op.w >= 16 && op.h >= 16);
  p.tap(face.x + (face.w >> 1), face.y + (face.h >> 1));
  p.advance(0);
  syncGame(p, 40, game);
  p.advance(10);
  for (let i = 0; i < 10; i += 1) tickRoP5Keypad(game);
  update();
  frames.push(await p.frame(50, 0));
  p.close(40);
}

async function wheels(p, frames) {
  const game = createRoP5RollNumberLock({ target: 1234, success: 38, cancel: 39 });
  let down;
  let lastY;
  function play(effects) {
    for (const fx of effects) if (fx.type === 'sound') p.surface.playSound(fx.sound);
  }
  function onContact({ phase, x, y, wheel }) {
    if (phase === 'press') {
      down = [x, y];
      lastY = y;
      roP5RollTouchDown(game, wheel);
    } else if (phase === 'move') {
      play(roP5RollDrag(game, wheel, y - lastY));
      lastY = y;
    } else {
      // The script queues the whole arc before advancing the guest timer.
      const flick = classifyRoP5Flick(x - down[0], y - down[1], 0);
      if (flick) play(roP5RollFlick(game, wheel, { stepsByte: flick.pctY, dyTotal: flick.dyTotal }));
    }
  }
  const model = () => extractMinigamePayload(41, { state: roP5RollSurface(game) });
  const adapter = await p.open(41, 'roll', { ...model(), onContact });
  function draw() {
    play(stepRoP5RollNumberLock(game));
    adapter.setState(model());
  }
  p.pump.afterTick = draw;
  frames.push(await p.frame(65, 15));
  draw();
  p.drag([[349, 320], [349, 300], [349, 280], [349, 260]]);
  frames.push(await p.frame(75, 10));
  p.pump.afterTick = null;
  p.close(41);
}

async function dialGame(p, frames) {
  const geometry = await rop5DialFormGeometry(p.fetchBytes, p.manager.surface);
  let game = createRoP5DialLock({ enabled: true, targets: [1, 2, 3, 4], successScript: 38, cancelScript: 39 }, geometry);
  const model = () => extractMinigamePayload(42, { state: roP5DialSurface(game) });
  function onContact({ phase, x, y }) {
    if (phase === 'press') game = pressRoP5DialLock(game, x, y).state;
    else if (phase === 'move') game = moveRoP5DialLock(game, x, y).state;
    else game = releaseRoP5DialLock(game).state;
  }
  const adapter = await p.open(42, 'dial', { ...model(), onContact });
  let played = 0;
  function draw() {
    game = stepRoP5DialLock(game);
    while (played < game.sounds.length) p.surface.playSound(game.sounds[played++]);
    adapter.setState(model());
  }
  p.pump.afterTick = draw;
  frames.push(await p.frame(90, 15));
  draw();
  p.drag([[591, 351], [587, 379], [576, 406], [559, 429], [536, 446]]);
  frames.push(await p.frame(100, 10));
  p.pump.afterTick = null;
}

export async function minigames(p) {
  const frames = [];
  await montage(p, frames);
  await keypad(p, frames);
  await wheels(p, frames);
  await dialGame(p, frames);
  return frames;
}
