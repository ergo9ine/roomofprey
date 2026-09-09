import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP5_EXTRAPOP, createRoP5ExtraPop } from '../src/game/rop5/extrapop.js';
import {
  describeRoP5NextCut,
  freshRoP5Anim,
  parseRoP5SpriteSet,
} from '../src/render/rop5/sprite.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('[p5-S07] P5-C52 set 295 action ticks match 1_295.bin NextCut counts', () => {
  const bytes = new Uint8Array(
    fs.readFileSync(path.join(ROOT, 'public/assets5/blobs/sprite.png/1_295.bin')),
  );
  const parsed = parseRoP5SpriteSet(bytes, 295);
  assert.equal(parsed.spriteDatas.length, 9);
  const counts = parsed.spriteDatas.map((data, a) => {
    let anim = freshRoP5Anim(a);
    let n = 0;
    for (;;) {
      const step = describeRoP5NextCut(data, anim);
      n += 1;
      anim = step.state;
      if (step.ended) return n;
    }
  });
  assert.deepEqual(counts, [...ROP5_EXTRAPOP.actionTicks]);
  assert.deepEqual(counts, [1, 22, 10, 1, 22, 10, 2, 22, 10]);
});

test('[p5-S07] P5-C52 extra popup timing, drawn cuts, net legs, queue, and reset', () => {
  for (const kind of [1, 2, 3]) {
    const base = 3 * (kind - 1);
    let cbCount = 0;
    const ep = createRoP5ExtraPop();
    assert.equal(ep.add(kind, 51, () => { cbCount += 1; }), true);
    assert.equal(ep.holdsCallback(), true);
    const states = [];
    const drawn = [];
    for (let step = 1; step <= 53; step += 1) {
      ep.step();
      states.push(ep.snapshot()?.state ?? null);
      drawn.push(ep.drawn());
      if (step < 52) assert.equal(cbCount, 0, `kind ${kind} step ${step}`);
      if (step === 52) assert.equal(cbCount, 1, `kind ${kind} callback fires on step 52`);
    }
    assert.deepEqual(states.slice(0, 21), new Array(21).fill(1));
    assert.deepEqual(states.slice(21, 41), new Array(20).fill(2));
    assert.deepEqual(states.slice(41, 51), new Array(10).fill(4));
    assert.equal(states[51], null);
    assert.equal(states[52], null);
    assert.equal(ep.holdsCallback(), false);
    assert.deepEqual(drawn[0], { set: 295, action: base + 1, cut: 0, state: 1, kind, idx: 51 });
    assert.deepEqual(drawn[21], { set: 295, action: base + 1, cut: 21, state: 1, kind, idx: 51 });
    assert.deepEqual(drawn[22], { set: 295, action: base, cut: 0, state: 2, kind, idx: 51 });
    assert.deepEqual(drawn[41], { set: 295, action: base, cut: kind === 3 ? 1 : 0, state: 2, kind, idx: 51 });
    assert.deepEqual(drawn[42], { set: 295, action: base + 2, cut: 0, state: 4, kind, idx: 51 });
    assert.deepEqual(drawn[51], { set: 295, action: base + 2, cut: 9, state: 4, kind, idx: 51 });
    assert.equal(drawn[52], null);
  }

  // Invalid kinds and netGuard != 0
  const guarded = createRoP5ExtraPop({ netGuard: () => 1 });
  assert.equal(guarded.add(2, 51), false);
  const badKind = createRoP5ExtraPop();
  assert.equal(badKind.add(0, 51), false);
  assert.equal(badKind.add(4, 51), false);

  // Net leg: kind 2 idx 51 -> 0x42 + onExtraSet(2, 51) on step 42
  {
    const nets = [];
    const extras = [];
    const ep = createRoP5ExtraPop({
      onNet: (req, front) => nets.push([stepAt, req, front.kind, front.idx]),
      onExtraSet: (k, i) => extras.push([stepAt, k, i]),
    });
    let stepAt = 0;
    ep.add(2, 51);
    for (stepAt = 1; stepAt <= 52; stepAt += 1) ep.step();
    assert.deepEqual(nets, [[42, 0x42, 2, 51]]);
    assert.deepEqual(extras, [[42, 2, 51]]);
  }

  // Net leg: kind 1 idx 33 -> 0x42 then 0x40 on step 42, no onExtraSet
  {
    const nets = [];
    const extras = [];
    const ep = createRoP5ExtraPop({
      onNet: (req, front) => nets.push([stepAt, req, front.kind, front.idx]),
      onExtraSet: (k, i) => extras.push([stepAt, k, i]),
    });
    let stepAt = 0;
    ep.add(1, 33);
    for (stepAt = 1; stepAt <= 52; stepAt += 1) ep.step();
    assert.deepEqual(nets, [[42, 0x42, 1, 33], [42, 0x40, 1, 33]]);
    assert.deepEqual(extras, []);
  }

  // Queue: two popups with callbacks A then B -> only B is called on step 104
  {
    const called = [];
    const ep = createRoP5ExtraPop();
    ep.add(1, 33, () => called.push('A'));
    ep.add(2, 51, () => called.push('B'));
    for (let step = 1; step <= 104; step += 1) {
      ep.step();
      if (step < 104) assert.deepEqual(called, []);
    }
    assert.deepEqual(called, ['B']);
    assert.equal(ep.snapshot(), null);
  }

  // reset() drops the queue without calling the callback
  {
    let called = 0;
    const ep = createRoP5ExtraPop();
    ep.add(2, 51, () => { called += 1; });
    ep.step();
    assert.notEqual(ep.snapshot(), null);
    ep.reset();
    assert.equal(ep.snapshot(), null);
    assert.equal(ep.holdsCallback(), false);
    assert.equal(ep.drawn(), null);
    assert.equal(called, 0);
  }
});
