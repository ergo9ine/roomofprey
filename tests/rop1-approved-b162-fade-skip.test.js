// Approved ROP1-B162 (S04-02): SKIP finishes a running fade in the same tick.
// EventMgr_movieSkip 0x37a5c table 0x37a80: idx 44 at 0x37b30 and idx 47 at
// 0x37b3c both branch to 0x37b8c (mov r0,#0). Every other timed wait finishes
// at once. The port used to keep tickAlpha 0x352dc pace (47(0,5) steps
// 13,31,58,98,158,218,255 and resumes at tick 8). Pack 1 now jumps to the
// un-skipped end state and resumes in the skip tick. Packs 2-6 stay paced.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GameSession } from '../src/game/vm.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchQuest } from '../src/game/state.js';

function session(hex, pack = 1) {
  const map = {
    id: 900, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const live = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  if (pack !== 1) live.gamePack = { ...live.gamePack, id: pack };
  live.loadMap(900);
  live.drainEffects();
  return live;
}

function fadeEnd(s) {
  const fade = s.fade;
  const screen = s.game.screenAlpha;
  return {
    wait: s.wait,
    alpha: s.alpha,
    skipping: s.skipping,
    black: s.black,
    screenColor: s.screenColor,
    quest: getSwitchQuest(s.game, 1),
    fade: fade === null ? null : {
      alpha: fade.alpha, phase: fade.phase, step: fade.step, dx: fade.dx,
      kind: fade.kind, color: fade.color,
    },
    screenAlpha: screen === null ? null : {
      alpha: screen.alpha, phase: screen.phase, dx: screen.dx, floor: screen.floor,
      r: screen.r, g: screen.g, b: screen.b,
    },
  };
}

function runUnskipped(hex) {
  const s = session(hex);
  let guard = 0;
  while ((s.wait === 'fade' || s.wait === 'fade44') && guard++ < 40) s.tick();
  return fadeEnd(s);
}

test('Approved ROP1-B162 (S04-02): 47(0,5) SKIP at tick 1 reaches the un-skipped end and resumes', () => {
  // 47(0,5) then quest 1 = 1. Dispatch parks the fade at alpha 1.
  const hex = '2f00053a0101';
  const running = session(hex);
  assert.equal(running.wait, 'fade');
  assert.equal(running.alpha, 1);
  running.setSkipEvent(true);
  running.tick();
  const skipped = fadeEnd(running);
  assert.equal(skipped.wait, null, 'the script resumes in the skip tick');
  assert.equal(skipped.alpha, 255);
  assert.equal(skipped.quest, 1);
  assert.equal(skipped.skipping, false);
  assert.deepEqual(skipped, runUnskipped(hex));
  // Base keeps stepping: the first skip tick is alpha 13 and still waiting.
  assert.notEqual(skipped.alpha, 13);
});

test('Approved ROP1-B162 (S04-02): a running op-44 fade finishes at its floor on SKIP', () => {
  // 47(0,1) reaches alpha 255, then 44(0,160,0,0,0) parks at 254, then quest 1.
  const hex = '2f00012c00a00000003a0101';
  const running = session(hex);
  let guard = 0;
  while (running.wait !== 'fade44' && guard++ < 40) running.tick();
  assert.equal(running.wait, 'fade44');
  assert.equal(running.alpha, 254);
  assert.equal(running.screenColor.r, 160);
  const unskipped = runUnskipped(hex);
  running.setSkipEvent(true);
  running.tick();
  const skipped = fadeEnd(running);
  assert.equal(skipped.wait, null);
  assert.equal(skipped.alpha, 0);
  assert.equal(skipped.screenAlpha.phase, 'done');
  assert.equal(skipped.screenAlpha.alpha, 0);
  assert.equal(skipped.screenAlpha.dx, 0);
  assert.deepEqual(skipped.screenColor, { r: 160, g: 0, b: 0 });
  assert.equal(skipped.quest, 1);
  assert.deepEqual(skipped, unskipped);
});

test('Approved ROP1-B162 (S04-02): pack 2 still takes one fade step per skip tick', () => {
  const s = session('2f0005', 2);
  assert.equal(s.gamePack.id, 2);
  assert.equal(ROP2_PACK.id, 2);
  assert.equal(s.wait, 'fade');
  assert.equal(s.alpha, 1);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'fade');
  assert.equal(s.alpha, 13);
  assert.equal(s.skipping, true);
});

test('Approved ROP1-B162 (S04-02): the pack-1 marker replaced the paced-fade comment', () => {
  const src = readFileSync(new URL('../src/game/vm.js', import.meta.url), 'utf8');
  const markers = src.match(/\/\/ Approved ROP1-B162 \(S04-02\):/g) ?? [];
  assert.equal(markers.length, 1);
  assert.doesNotMatch(src, /ORIGINAL-BUG\s+S04-02/);
});
