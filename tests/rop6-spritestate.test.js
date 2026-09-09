/** P6-VPF sprite steady-art tables: 7-slot reads + slot-1 steady + the NextCut stepper. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  roP6SpriteSlots7,
  roP6SpriteSteadyAt,
  roP6MenuRowSteady,
  roP6MenuChromeSteady,
  roP6ChoiceRowSteady,
  roP6BacklogCloseSteady,
  roP6BacklogFrameSteady,
  roP6BacklogVoiceSteady,
  roP6TitlePromptSteady,
  roP6PopupOkSteady,
  roP6CutAtTick,
  roP6CutParts,
} from '../src/render/rop6/spritestate.js';
import { parseRoP6SpriteSet, describeRoP6NextCut, freshRoP6Anim } from '../src/render/rop6/sprite.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', `1_${n}.bin`)));
const set = (n) => parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'sprite.png', `1_${n}.bin`))), n);
const F17 = blob(16);
const F4 = blob(3);
const F29 = blob(28);
const F33 = blob(32);
const F3 = blob(2);

test('rop6 spritestate: 7-slot reads match the record bytes (u32 = data<<16|set)', () => {
  assert.deepEqual(roP6SpriteSlots7(F17, 272), [
    { set: 73, data: 1 }, { set: 73, data: 0 }, { set: 73, data: 2 },
    { set: 0xffff, data: 0xffff }, { set: 73, data: 3 },
    { set: 0xffff, data: 0xffff }, { set: 0xffff, data: 0xffff },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F17, 320).slice(0, 5), [
    { set: 73, data: 5 }, { set: 73, data: 4 }, { set: 73, data: 6 },
    { set: 0xffff, data: 0xffff }, { set: 73, data: 7 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F17, 932).slice(0, 2), [
    { set: 0xffff, data: 0xffff }, { set: 72, data: 0 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F4, 248).slice(0, 3), [
    { set: 9, data: 1 }, { set: 9, data: 0 }, { set: 9, data: 2 },
  ]);
  assert.deepEqual(roP6SpriteSlots7(F29, 464).slice(0, 2), [{ set: 326, data: 11 }, { set: 326, data: 10 }]);
  assert.deepEqual(roP6SpriteSlots7(F29, 112).slice(0, 2), [{ set: 326, data: 1 }, { set: 326, data: 0 }]);
  assert.deepEqual(roP6SpriteSlots7(F29, 580).slice(0, 2), [{ set: 326, data: 7 }, { set: 326, data: 6 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 496).slice(0, 2), [{ set: 394, data: 10 }, { set: 394, data: 9 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 412).slice(0, 2), [{ set: 394, data: 13 }, { set: 394, data: 12 }]);
  assert.deepEqual(roP6SpriteSlots7(F33, 612).slice(0, 2), [{ set: 394, data: 20 }, { set: 394, data: 19 }]);
  assert.deepEqual(roP6SpriteSlots7(F3, 372).slice(0, 2), [{ set: 12, data: 4 }, { set: 12, data: 3 }]);
  assert.throws(() => roP6SpriteSlots7(F17, F17.length), /rop6-spritestate-oob/);
});

test('rop6 spritestate: state->slot follows the ChangeState tbb (0/1/2/3+5/4)', () => {
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 0), { set: 73, data: 1 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 1), { set: 73, data: 0 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 272, 4), { set: 73, data: 3 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 320, 0), { set: 73, data: 5 });
  assert.deepEqual(roP6SpriteSteadyAt(F17, 320, 1), { set: 73, data: 4 });
  assert.ok(roP6SpriteSteadyAt(F17, 272, 3).refusal, 'slot 3 is none -> named refusal');
  assert.ok(roP6SpriteSteadyAt(F17, 272, 9).refusal, 'state 9 -> named refusal');
});

test('rop6 spritestate VPF3: every visible menu sprite rests at state 1 (no tap history)', () => {
  assert.deepEqual(roP6MenuRowSteady(0, 0), { sprite: 'Act', set: 73, state: 1, data: 4 });
  assert.deepEqual(roP6MenuRowSteady(3, 0), { sprite: 'NoAct', set: 76, state: 1, data: 0 });
  assert.deepEqual(roP6MenuRowSteady(2, 2), { sprite: 'Act', set: 75, state: 1, data: 4 });
  assert.deepEqual(roP6MenuRowSteady(0, 2), { sprite: 'NoAct', set: 73, state: 1, data: 0 });
  assert.deepEqual(roP6MenuChromeSteady(), {
    bg: { set: 70, state: 1, data: 0 },
    cancel: { set: 71, state: 1, data: 0 },
    sel: { set: 72, state: 1, data: 0 },
  });
  assert.throws(() => roP6MenuRowSteady(5, 0), /rop6-spritestate-menu-mode/);
});

test('rop6 spritestate VPF3: the stepper matches NextCut tick-for-tick on every loop data', () => {
  // Closed-form pins: cut k shows for duration[k]+1 ticks; tick 0 = cut 0.
  assert.equal(roP6CutAtTick([{ duration: 0 }], 999), 0, 'single-cut datas never move');
  const durs = (ds) => ds.map((d) => ({ duration: d }));
  assert.deepEqual([0, 1, 2, 8, 9, 17, 18, 19].map((t) => roP6CutAtTick(durs([0, 0, 0, 0, 0, 0, 0, 0, 0]), t)), [0, 1, 2, 8, 0, 8, 0, 1]);
  assert.deepEqual([0, 20, 21, 23, 24, 28, 29, 31, 32].map((t) => roP6CutAtTick(durs([20, 2, 4, 2]), t)), [0, 0, 1, 1, 2, 2, 3, 3, 0]);
  assert.deepEqual([0, 59, 60, 61, 133, 134].map((t) => roP6CutAtTick(durs([59, ...Array(37).fill(1)]), t)), [0, 0, 1, 1, 37, 0]);
  assert.throws(() => roP6CutAtTick([], 0), /rop6-spritestate-no-cuts/);
  assert.throws(() => roP6CutAtTick(durs([0]), -1), /rop6-spritestate-tick/);
  // Cross-validation against the independent NextCut port on every VPF loop + single.
  const datas = [[72, 0], [9, 0], [326, 10], [326, 0], [326, 6], [394, 9], [394, 19], [394, 6], [84, 18], [84, 22], [73, 0], [73, 4], [70, 0], [71, 0], [394, 12], [12, 3]];
  for (const [sn, dn] of datas) {
    const sd = set(sn).spriteDatas[dn];
    const period = sd.cuts.reduce((a, c) => a + c.duration + 1, 0);
    let st = freshRoP6Anim(dn);
    assert.equal(roP6CutAtTick(sd.cuts, 0), st.cutIdx, `${sn}:${dn} tick 0`);
    for (let t = 1; t <= period * 2 + 3; t += 1) {
      st = describeRoP6NextCut(sd, st).state;
      assert.equal(roP6CutAtTick(sd.cuts, t), st.cutIdx, `${sn}:${dn} tick ${t}`);
    }
  }
});

test('rop6 spritestate VPF3: cut parts pin the device slot-1 frames (blob truth)', () => {
  const s73 = set(73);
  assert.deepEqual(roP6CutParts(s73, 0, 0), { frame: 0, cut: 0, parts: [{ image: 0, dx: -4, dy: 0, link: 0 }, { image: 2, dx: 41, dy: 77, link: 0 }] });
  assert.deepEqual(roP6CutParts(s73, 4, 500), { frame: 20, cut: 0, parts: [{ image: 1, dx: -4, dy: 0, link: 0 }, { image: 3, dx: 41, dy: 77, link: 0 }] });
  assert.deepEqual(roP6CutParts(set(70), 0, 0).parts.map((p) => [p.image, p.dx, p.dy]), [[0, 0, 0], [0, 0, 192], [0, 0, 384], [0, 0, 576], [0, 0, 768]]);
  assert.deepEqual(roP6CutParts(set(71), 0, 7).parts.map((p) => [p.image, p.dx, p.dy]), [[0, -4, 0], [1, 25, 10]]);
  const ch0 = roP6CutParts(set(9), 0, 0);
  assert.equal(ch0.frame, 0);
  assert.deepEqual(ch0.parts, [{ image: 0, dx: -180, dy: 0, link: 0 }, { image: 25, dx: -2, dy: 0, link: 0 }]);
  const cl0 = roP6CutParts(set(326), 10, 0);
  assert.equal(cl0.frame, 77);
  assert.equal(cl0.parts.length, 3, 'the close cut-0 carries its glow part');
  assert.deepEqual(roP6CutParts(set(394), 9, 15), { frame: 111, cut: 15, parts: [{ image: 5, dx: 0, dy: 0, link: 106 }] });
  assert.equal(roP6CutParts(set(394), 19, 0).frame, 183);
  assert.equal(roP6CutParts(set(394), 19, 60).parts.length, 3, 'the logo shine joins at cut 1');
  assert.deepEqual([roP6CutParts(set(84), 18, 0).frame, roP6CutParts(set(84), 18, 26).frame], [61, 63]);
  assert.equal(roP6CutParts(set(72), 0, 9).frame, 9);
  assert.throws(() => roP6CutParts(s73, 99, 0), /rop6-spritestate-no-data/);
});

test('rop6 spritestate VPF3: choice/backlog/title/popup steady tables (slot 1)', () => {
  assert.deepEqual(roP6ChoiceRowSteady(), { set: 9, state: 1, data: 0 });
  assert.deepEqual(roP6BacklogCloseSteady(), { set: 326, state: 1, data: 10 });
  assert.deepEqual(roP6BacklogFrameSteady(), { set: 326, state: 1, data: 0 });
  assert.deepEqual(roP6BacklogVoiceSteady(), { set: 326, state: 1, data: 6 });
  assert.deepEqual(roP6TitlePromptSteady(), {
    notice: { set: 394, state: 1, data: 9 },
    credit: { set: 394, state: 1, data: 12 },
  });
  assert.deepEqual(roP6PopupOkSteady(), { set: 12, state: 1, data: 3 });
});
