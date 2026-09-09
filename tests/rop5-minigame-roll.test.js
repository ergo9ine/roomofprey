// P5-C34: op244 RollNumberLock (form 41) — dispatch, controller, verdict.
// Native expectations re-read from libmyst.original.arm32:
// family install @0x113580/`cmp r6,#0xf4` @0x11360a -> Run @0x167b60,
// SetRollNumberLockParam @0x1678b0, __InputProcRollNumber @0x1675bc
// (BeenTouchDown/Flick/Move on the single-touch parser, vtable @0x2af630),
// __DrawRollNumber @0x16792c (cut-counter thresholds @0x167962-92),
// __CheckMatchKeyNumber @0x1678e8, _pnlCancelBtn__OnKeypress @0x16785c,
// ForeLayer fire/close @0x1677d6-f8, Proc @0x1673ec via poll @0x11046c,
// RunEventScript offset @0x150f02-10, flick gate constants @0x1b9404-26.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';
import {
  createRoP5Session, ROP5_VM_UNIMPLEMENTED, ROP5_VM_WAITS,
} from '../src/game/rop5/vm.js';
import { classifyRoP5Flick, ROP5_FLICK_GATE, createRoP5PlayLoop } from '../src/game/rop5/boot.js';
import { rop5MinigameFormGeometry } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';
import {
  createRoP5RollNumberLock, stepRoP5RollNumberLock,
  roP5RollTouchDown, roP5RollDrag, roP5RollFlick, roP5RollCancel, roP5RollDone,
  roP5RollSurface, roP5RollRows, roP5RollPlan, roP5RollThreshold,
  ROP5_ROLL_FORM_ID, ROP5_ROLL_DEAD_ZONE, ROP5_ROLL_SOUND, ROP5_ROLL_STATE,
  ROP5_ROLL_AUTHORED, ROP5_ROLL_SPRITE,
} from '../src/ui/rop5/mg-roll.js';
import { parseRoP5Forms } from '../src/ui/rop5/forms.js';
import { parseRoP5SpriteSet } from '../src/render/rop5/sprite.js';
import { paintRoP5Scene, planRoP5Scene } from '../src/render/rop5/scene.js';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { loadGameui } from './fixtures/rop5-ui/regen.mjs';
import { DEFAULT_PACK, extractEntry } from '../scripts/rop5-pack.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const guest = fs.readFileSync(path.join(
  root, '.analysis/rop5/native/assets/guest/libmyst.original.arm32',
));
const bytesAt = (addr, n) => [...guest.subarray(addr, addr + n)]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

const make = (over = {}) => createRoP5RollNumberLock({
  target: 1103, success: 360, cancel: 361, ...over,
});

test('native wheels draw through CLOSING: pending 0001 overturns Cancel and locks all four', () => {
  const ctl = make({ target: 1 });
  openToPlay(ctl);
  roP5RollDrag(ctl, 3, -40);
  roP5RollCancel(ctl, 3);
  assert.equal(ctl.result, 361);
  for (let n = 0; n < 70 && !ctl.closed; n += 1) stepRoP5RollNumberLock(ctl);
  assert.equal(ctl.fired, 360);
  assert.equal(roP5RollPlan(roP5RollSurface(ctl)).ops[0].el.alpha, 0.5);
  assert.equal(classifyRoP5Flick(0, 100, 50.4).pctY, classifyRoP5Flick(0, 100, 50).pctY);
  const early = make({ target: 1000 });
  openToPlay(early);
  roP5RollDrag(early, 0, -40);
  for (let n = 0; n < 10 && early.state === 0; n += 1) stepRoP5RollNumberLock(early);
  assert.equal(early.state, 1);
  assert.deepEqual(early.wheels.slice(1).map((w) => w.cut), [1, 1, 1], 'later panels still draw after verdict on wheel0');
});

test('shipped form 41 rejects OPENING capture and paints the original frame and Cancel', async () => {
  const geometry = await rop5MinigameFormGeometry(readMinigameBytes, 41, { width: 960, height: 640 });
  const { play } = await minigameHost(244, [...mgU32(1), ...mgU16(1506), ...mgU16(1507)], { rollGeometry: geometry });
  play.frame();
  assert.equal(play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 610, y: 300 }).verb, 'roll-hidden');
  for (let n = 0; n < 12; n += 1) play.frame();
  play.frame([{ seq: 2, kind: 'touch', phase: 'moved', x: 610, y: 250 }]);
  let f = play.frame();
  assert.deepEqual(f.runner.roll.digits, [0, 0, 0, 0]);
  const plan = roP5RollPlan(f.runner.roll);
  assert.ok(plan.ops.some((op) => op.role === 'roll-frame' && op.sprite.dataIdx === 42));
  assert.ok(plan.ops.some((op) => op.role === 'roll-cancel' && op.x === 851));
  play.frame([{ seq: 3, kind: 'touch', phase: 'press', x: 905, y: 50 }, { seq: 4, kind: 'touch', phase: 'release', x: 905, y: 50 }]);
  for (let n = 0; n < 20 && !play.status().events.includes('roll:1507'); n += 1) f = play.frame();
  assert.ok(play.status().events.includes('roll:1507'));
});
const openToPlay = (ctl) => {
  for (let i = 0; i < 20 && ctl.state === ROP5_ROLL_STATE.OPENING; i += 1) {
    stepRoP5RollNumberLock(ctl);
  }
  assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY);
};
const settle = (ctl, wheel, cap = 200) => {
  let n = 0;
  while (ctl.wheels[wheel].mode >= 2 && n < cap) {
    stepRoP5RollNumberLock(ctl);
    n += 1;
  }
  return n;
};
// One drag past the dead zone + draws until the wheel settles.
const rollOnce = (ctl, wheel, dy) => {
  roP5RollDrag(ctl, wheel, dy);
  return settle(ctl, wheel);
};

describe('rop5-minigame-roll: native byte pins', () => {
  test('Run / input / verdict / sounds carry the proven bytes', () => {
    assert.equal(bytesAt(0x167b74, 2), '2921', 'movs r1,#0x29 (form 41) @0x167b74');
    assert.equal(bytesAt(0x11360a, 2), 'f42e', 'cmp r6,#0xf4 @0x11360a');
    assert.equal(bytesAt(0x167680, 2), '1f2a', 'dead zone cmp #0x1f @0x167680');
    assert.equal(bytesAt(0x167900, 2), '9ab9', 'cbnz mode bail @0x167900');
    assert.equal(bytesAt(0x1679ea, 2), '3c21', 'sound 60 @0x1679ea');
    assert.equal(bytesAt(0x16771a, 2), '3e21', 'sound 62 @0x16771a');
    assert.equal(bytesAt(0x16789a, 2), '3f21', 'sound 63 @0x16789a');
    assert.equal(bytesAt(0x167994, 2), '34db', 'blt threshold return @0x167994');
    assert.equal(bytesAt(0x150f0e, 4), '236aed18', 'offset add @0x150f0e-10');
    assert.equal(ROP5_ROLL_FORM_ID, 41);
    assert.equal(ROP5_ROLL_DEAD_ZONE, 0x1f);
    assert.deepEqual({ ...ROP5_ROLL_SOUND }, { SETTLE: 60, SUCCESS: 62, CANCEL: 63 });
    assert.deepEqual({ ...ROP5_FLICK_GATE }, { maxElapsed: 500, minDist: 16, velDiv: 80 });
  });

  test('SET_40 words + staged set-458 cuts back ROP5_ROLL_SPRITE', async () => {
    const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
    const tables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    const s40 = tables.sheets.SET_40;
    const dv = new DataView(s40.rows.buffer, s40.rows.byteOffset, s40.rows.byteLength);
    assert.equal(dv.getInt16(0x570, true), ROP5_ROLL_SPRITE.setNo);
    assert.equal(dv.getInt16(0x576, true), ROP5_ROLL_SPRITE.bases[0]);
    assert.equal(dv.getInt16(0x582, true), ROP5_ROLL_SPRITE.bases[1]);
    assert.equal(dv.getInt16(0x57a, true), ROP5_ROLL_SPRITE.bases[2]);
    assert.equal(dv.getInt16(0x57e, true), ROP5_ROLL_SPRITE.bases[3]);
    const parsed = parseRoP5SpriteSet(
      fs.readFileSync(path.join(root, 'public/assets5/blobs/sprite.png/1_458.bin')), 458,
    );
    for (const mode of [0, 1, 2, 3]) {
      for (let digit = 0; digit <= 9; digit += 1) {
        const rec = parsed.spriteDatas[ROP5_ROLL_SPRITE.bases[mode] + digit];
        assert.equal(rec.cutCount, ROP5_ROLL_SPRITE.cuts[mode], `mode ${mode} digit ${digit}`);
        assert.ok(rec.cuts.every((c) => c.duration === 0), 'all wheel cut durations 0');
      }
    }
  });
});

describe('rop5-minigame-roll: controller (form 41)', () => {
  test('create = SetRollNumberLockParam: result -1, wheels 0000, opening', () => {
    const ctl = make();
    const s = roP5RollSurface(ctl);
    assert.equal(s.formId, 41);
    assert.equal(s.phase, 'opening');
    assert.equal(s.fore, 100);
    assert.deepEqual([...s.digits], [0, 0, 0, 0]);
    assert.equal(s.result, -1);
    assert.deepEqual(s.wheels.map((w) => [w.motion, w.cut]), [[0, 0], [0, 0], [0, 0], [0, 0]]);
    assert.deepEqual(roP5RollDrag(ctl, 0, -100), [], 'input gated while opening @0x1675c8');
  });

  test('opening ForeLayer ramp: -10 per tick, play at the clamp', () => {
    const ctl = make();
    for (let i = 0; i < 10; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fore, 0);
    assert.equal(ctl.state, ROP5_ROLL_STATE.OPENING);
    stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY);
  });

  test('threshold table (@0x167962-92)', () => {
    assert.equal(roP5RollThreshold(11, 7), 2);
    assert.equal(roP5RollThreshold(25, 7), 2);
    assert.equal(roP5RollThreshold(10, 7), 3);
    assert.equal(roP5RollThreshold(6, 7), 3);
    assert.equal(roP5RollThreshold(5, 7), 4);
    assert.equal(roP5RollThreshold(3, 7), 4);
    assert.equal(roP5RollThreshold(2, 7), 5);
    assert.equal(roP5RollThreshold(1, 7), 5);
    assert.equal(roP5RollThreshold(0, 7), 6, 'steps0 = GetCutCount-1');
    assert.equal(roP5RollThreshold(0, 9), 8);
    assert.equal(roP5RollThreshold(0, 1), 0);
  });

  test('cadence: a steps-0 drag advances on the 7th draw, cuts 0..6', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollDrag(ctl, 3, -40);
    let s = roP5RollSurface(ctl);
    assert.deepEqual(
      { mode: s.wheels[3].mode, motion: s.wheels[3].motion, cut: s.wheels[3].cut },
      { mode: 2, motion: 10, cut: 0 },
    );
    for (let draw = 1; draw <= 6; draw += 1) {
      const fx = stepRoP5RollNumberLock(ctl);
      s = roP5RollSurface(ctl);
      assert.equal(s.digits[3], 0, `draw ${draw}: below threshold, no advance`);
      assert.equal(s.wheels[3].cut, draw, `draw ${draw}: counter ticked`);
      assert.deepEqual(fx, [], 'no sound before the advance');
      // a second drag while rolling is ignored (mode gate @0x16765a)
      assert.deepEqual(roP5RollDrag(ctl, 3, -40), []);
    }
    const fx = stepRoP5RollNumberLock(ctl); // 7th draw: sb=6 >= 6
    s = roP5RollSurface(ctl);
    assert.equal(s.digits[3], 1);
    assert.deepEqual(fx, [{ type: 'sound', sound: 60 }]);
    // advance re-armed idle motion for the NEW digit: motion changed -> cut 0
    assert.deepEqual(
      { mode: s.wheels[3].mode, motion: s.wheels[3].motion, cut: s.wheels[3].cut },
      { mode: 0, motion: 1, cut: 0 },
    );
  });

  test('cadence accelerates with steps: steps=2 settles in 6+6+7 draws', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 2 });
    const seen = [];
    for (let i = 0; i < 19; i += 1) {
      stepRoP5RollNumberLock(ctl);
      seen.push(ctl.game.digits[3]);
    }
    // thr5 (steps2): advance at draw6; thr5 (steps1): draw12; thr6: draw19
    assert.equal(seen[4], 0);
    assert.equal(seen[5], 1);
    assert.equal(seen[10], 1);
    assert.equal(seen[11], 2);
    assert.equal(seen[17], 2);
    assert.equal(seen[18], 3);
    assert.equal(ctl.wheels[3].mode, 0, 'settled after steps+1 advances');
  });

  test('drag dead zone + direction (up=+1 pinned by both native legs)', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.deepEqual(roP5RollDrag(ctl, 3, -31), []);
    assert.deepEqual(roP5RollDrag(ctl, 3, -1), [{ type: 'roll-start', wheel: 3, mode: 2 }]);
    settle(ctl, 3);
    assert.equal(ctl.game.digits[3], 1);
    roP5RollDrag(ctl, 0, 32); // down: mode 3, 0 -> 9
    assert.equal(ctl.wheels[0].mode, 3);
    assert.equal(ctl.wheels[0].motion, 20);
    settle(ctl, 0);
    assert.equal(ctl.game.digits[0], 9);
  });

  test('s8 accumulator wraps like the native uxtb store', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollDrag(ctl, 0, 20);
    assert.deepEqual(roP5RollDrag(ctl, 0, 236), [], 'u8 wrap to 0 stays idle');
    assert.equal(roP5RollSurface(ctl).wheels[0].accum, 0);
    roP5RollDrag(ctl, 2, 20);
    roP5RollDrag(ctl, 2, 20);
    assert.equal(ctl.wheels[2].mode, 3, 'accum 40 crosses');
  });

  test('touch-down clears accum+steps mid-roll (not a release leg)', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 0, { dyTotal: -10, stepsByte: 20 }); // steps 5
    assert.equal(ctl.wheels[0].steps, 5);
    for (let i = 0; i < 6; i += 1) stepRoP5RollNumberLock(ctl); // advance#1 at draw 5 (thr 4)
    const digitAfterFirst = ctl.game.digits[0];
    assert.equal(digitAfterFirst, 1);
    roP5RollTouchDown(ctl, 0);
    assert.equal(ctl.wheels[0].steps, 0);
    assert.equal(ctl.wheels[0].mode, 2, 'mode untouched by the down leg');
    settle(ctl, 0);
    assert.equal(ctl.game.digits[0], digitAfterFirst + 1, 'one final advance, then settle');
  });

  test('zero-step flick clears accum+steps, mode untouched (@0x167624-30)', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 1, { dyTotal: -10, steps: 3 });
    assert.equal(ctl.wheels[1].mode, 2);
    const fx = roP5RollFlick(ctl, 1, { dyTotal: 90, stepsByte: 3 }); // 3>>2 = 0
    assert.deepEqual(fx, []);
    assert.equal(ctl.wheels[1].steps, 0);
    assert.equal(ctl.wheels[1].accum, 0);
    assert.equal(ctl.wheels[1].mode, 2, 'still rolling up, not re-armed down');
    settle(ctl, 1);
    assert.equal(ctl.game.digits[1], 1, 'settles on its next eligible advance');
  });

  test('flick re-arms mid-roll; same motion keeps the cut counter', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 0 });
    assert.equal(ctl.wheels[3].mode, 0, 'zero-step flick on idle wheel starts nothing');
    roP5RollDrag(ctl, 3, -40); // mode2 motion10
    stepRoP5RollNumberLock(ctl);
    stepRoP5RollNumberLock(ctl); // cut 2
    assert.equal(ctl.wheels[3].cut, 2);
    roP5RollFlick(ctl, 3, { dyTotal: -80, steps: 4 }); // same mode+digit -> same motion
    assert.equal(ctl.wheels[3].steps, 4);
    assert.equal(ctl.wheels[3].cut, 2, 'SetActionIndex same-action: no reset @0x1928e6');
    roP5RollFlick(ctl, 3, { dyTotal: 80, steps: 4 }); // direction flip -> motion 20
    assert.equal(ctl.wheels[3].motion, 20);
    assert.equal(ctl.wheels[3].cut, 0, 'motion changed: counter reset @0x1928fc');
  });

  test('verdict waits for settle, then success hold + closing fire order', () => {
    const ctl = make({ target: 2, success: 56, cancel: 57 });
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 1 }); // 2 advances total
    for (let i = 0; i < 6; i += 1) stepRoP5RollNumberLock(ctl); // advance#1 at draw6
    assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY, 'no verdict mid-roll');
    let fx = [];
    for (let i = 0; i < 7; i += 1) fx = stepRoP5RollNumberLock(ctl); // advance#2 settles
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    assert.equal(ctl.result, 56);
    assert.ok(fx.some((f) => f.type === 'sound' && f.sound === 62));
    assert.ok(ctl.wheels.every((w) => w.mode === 1 && w.motion >= 30));
    for (let i = 0; i < 30; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.CLOSING);
    assert.equal(ctl.fore, 10, 'ForeLayer runs after BGLayer changed to CLOSING');
    for (let i = 0; i < 9; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fore, 100);
    fx = stepRoP5RollNumberLock(ctl);
    assert.deepEqual(fx, [
      { type: 'run-event-script', script: 56 },
      { type: 'roll-close', formId: 41 },
    ]);
    assert.equal(roP5RollDone(ctl), true);
  });

  test('cancel: types 1/2 visual only, type 3 fires; gated outside play', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.deepEqual(roP5RollCancel(ctl, 1), [{ type: 'roll-cancel-visual', touchType: 1 }]);
    const fx = roP5RollCancel(ctl, 3);
    assert.equal(ctl.result, 361);
    assert.ok(fx.some((f) => f.type === 'sound' && f.sound === 63));
    for (let i = 0; i < 12 && !ctl.closed; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fired, 361);
    const ctl2 = make();
    assert.deepEqual(roP5RollCancel(ctl2, 3), [], 'opening: hidden container, unreachable');
    assert.equal(ctl2.result, -1);
  });

  test('full shipped launcher: 1103 by repeated drags (7 draws each)', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.equal(rollOnce(ctl, 0, -40), 7);
    rollOnce(ctl, 1, -40);
    rollOnce(ctl, 3, -40); rollOnce(ctl, 3, -40); rollOnce(ctl, 3, -40);
    assert.deepEqual([...ctl.game.digits], [1, 1, 0, 3]);
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    assert.equal(ctl.result, 360);
  });
});

describe('rop5-minigame-roll: flick classifier (boot, native gate)', () => {
  test('gate + percent formula (@0x1b9cfa-34, @0x1b9d52-9a)', () => {
    assert.equal(classifyRoP5Flick(0, -100, 500), null, 'elapsed >= 500 is not a flick');
    assert.equal(classifyRoP5Flick(0, -15, 100), null, 'dist < 16px is not a flick');
    assert.equal(classifyRoP5Flick(3, 4, 100), null, 'dist 5 < 16');
    const f = classifyRoP5Flick(0, -100, 100);
    // pctY = min(100, trunc(100 * trunc(100*10/100) / 80)) = trunc(1000/80) = 12
    assert.deepEqual({ ...f }, { pctX: 0, pctY: 12, dyTotal: -100 });
    assert.equal(f.pctY >> 2, 3, 'steps = pctY>>2 @0x167628');
    const fast = classifyRoP5Flick(0, -640, 16);
    assert.equal(fast.pctY, 100, 'percent clamps at 100');
    const zeroElapsed = classifyRoP5Flick(0, -100, 0);
    assert.equal(zeroElapsed.pctY, 100, 'elapsed<=0 -> 100 @0x1b9d40');
  });
});

describe('rop5-minigame-roll: paint', () => {
  test('plan = dim + live wheel sprites + fore, executes on a recording ctx', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollDrag(ctl, 3, -40);
    stepRoP5RollNumberLock(ctl);
    stepRoP5RollNumberLock(ctl); // wheel3 cut 2, motion 10
    const surface = roP5RollSurface(ctl);
    const plan = roP5RollPlan(surface);
    const sprites = plan.ops.filter((o) => o.kind === 'sprite');
    assert.equal(sprites.length, 4);
    assert.deepEqual(sprites[3].sprite, { setNo: 458, dataIdx: 10, cutIdx: 2, tick: 0 });
    assert.equal(sprites[3].x, 91 + 480);
    assert.equal(sprites[3].y, -111 + 320);
    // execute through the real scene painter with the staged set 458
    const parsed = parseRoP5SpriteSet(
      fs.readFileSync(path.join(root, 'public/assets5/blobs/sprite.png/1_458.bin')), 458,
    );
    const calls = [];
    const ctx = new Proxy({ measureText: () => ({ width: 8 }) }, {
      get(obj, k) {
        if (k in obj) return obj[k];
        if (typeof k === 'symbol') return undefined;
        return (...a) => calls.push({ op: k, a });
      },
      set(obj, k, v) { obj[k] = v; return true; },
    });
    const scenePlan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: false, slm: false,
      fx: plan.ops.map((op) => ({ stage: 'qte', ...op })),
    });
    const painted = paintRoP5Scene(ctx, scenePlan, {
      measure: () => 8,
      imageAt: () => null,
      spriteSet: (s) => (s === 458 ? parsed : null),
      spriteImage: () => ({ tag: 'part' }),
      imageSize: () => ({ w: 8, h: 8 }),
    });
    assert.ok(painted > 0, 'ops painted');
    assert.ok(calls.some((c) => c.op === 'drawImage'), 'wheel sprite parts drew');
    assert.ok(calls.some((c) => c.op === 'fillRect'), 'BG dim drew');
  });

  test('rows come from the shipped form-41 blob', async () => {
    const { info, blobs } = await loadGameui();
    const form = parseRoP5Forms(info, blobs).forms[40];
    assert.equal(form.formId, 41);
    for (let i = 0; i < 4; i += 1) {
      const c = form.regOrder[12 + i];
      assert.deepEqual({ x: c.x, y: c.y, w: c.w, h: c.h }, { ...ROP5_ROLL_AUTHORED.wheels[i] });
      const d = form.regOrder[3 + i];
      assert.deepEqual({ x: d.x, y: d.y, w: d.w, h: d.h }, { ...ROP5_ROLL_AUTHORED.drawWheels[i] });
    }
    // reg11 = the touch container [0xb0]: authored hidden (cancel gate ground)
    assert.equal(form.regOrder[11].idWord & 0x8000, 0x8000);
    const ctl = make();
    openToPlay(ctl);
    const rows = roP5RollRows(roP5RollSurface(ctl), 960, 640);
    assert.equal(rows[0].rect.x, -174 + 480);
    assert.equal(rows[3].rect.x, 91 + 480);
  });
});

// ---- synthetic chunk builder (the rop5-vm.test.js shape) ----
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const minFwd = (op) => {
  let m = 0;
  for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
  return m;
};
const buildChunk = (blocks) => {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg, argc) => {
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, Math.max(0, ROP5_OPCODES[c.op].argc));
    }
  }
  const bank = out.length;
  const bytes = new Uint8Array(bank + 1);
  bytes.set(out, 0);
  return { bytes, bank, count: blocks.length };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0,
  getSwitchCollData: () => 0, getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, getSwitchExtra: () => 0,
  getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }),
  isItemCursorState: () => false, getItemCursor: () => 0, readMgrByte: () => 0,
  getLoadingGuard: () => 1, isFormType1Open: () => false,
  isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0, setSwitchGoalShown: () => {},
  getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {}, getTalkCharBefMotData: () => 0,
});
const realChunks = () => {
  const meta = JSON.parse(fs.readFileSync(
    path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
  ));
  const bin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
  return new Map(meta.slice(1).map((e, j) => [j + 1, {
    bytes: bin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB,
  }]));
};

describe('rop5-minigame-roll: VM op244 dispatch + park', () => {
  test('op244 parks `minigame-roll-number-lock`, publishes operands, fires by the S01 verb', () => {
    assert.equal(ROP5_VM_UNIMPLEMENTED[244], undefined);
    assert.equal(ROP5_VM_WAITS['minigame-roll-number-lock'], 'resolveMinigameRollNumberLock');
    assert.equal(ROP5_VM_UNIMPLEMENTED[243], undefined);
    assert.equal(ROP5_VM_UNIMPLEMENTED[245], undefined);
    const args = [...u32le(1103), ...u16le(360), ...u16le(361)];
    const chunk = buildChunk([{
      id: 1650,
      cmds: [{ op: 244, args }, { op: 17, args: [0, 0, 0, 0] }, { op: 7, args: u16le(0) }, { op: 2 }],
    }, { id: 1661, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] }]);
    const chunks = realChunks();
    chunks.set(3, chunk);
    const s = createRoP5Session({ chunks, gameState: stub(), rng: () => 0x12345678 });
    s.fireBlock(1650);
    const st1 = s.tick(1000);
    assert.equal(st1.state, 'busy');
    assert.deepEqual(st1.waits, ['minigame-roll-number-lock']);
    const evts = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 244);
    assert.equal(evts.length, 1);
    assert.deepEqual(
      { target: evts[0].params.p0, success: evts[0].params.p1, cancel: evts[0].params.p2 },
      { target: 1103, success: 360, cancel: 361 },
    );
    const ctl = createRoP5RollNumberLock({
      target: evts[0].params.p0, success: evts[0].params.p1, cancel: evts[0].params.p2,
    });
    openToPlay(ctl);
    roP5RollCancel(ctl, 3);
    for (let i = 0; i < 20 && !ctl.closed; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fired, 361);
    s.loadDefOffset(1300, true);
    s.resolveMinigameRollNumberLock(ctl.fired);
    let done;
    for (let i = 0; i < 8; i += 1) {
      done = s.tick(1016 + i * 16);
      if (done.waits.includes('delay-frames')) break;
    }
    assert.equal(done.state, 'busy');
    assert.equal(done.block, 1661, 'S01 fires 361 + locked band 1300');
    assert.deepEqual(done.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      done = s.tick(1200 + i * 16);
      if (done.state === 'done') break;
    }
    assert.equal(done.state, 'done', 'result and launcher both finish');
  });
});

describe('rop5-minigame-roll: boot play loop', () => {
  const mounted = ({ locked = false } = {}) => {
    const custom = buildChunk([
      { id: 1650, cmds: [{ op: 244, args: [...u32le(1103), ...u16le(360), ...u16le(361)] }, { op: 2 }] },
      { id: 11361, cmds: [{ op: 2 }] }, // 361 + band offset 11000
      { id: 11360, cmds: [{ op: 2 }] }, // 360 + 11000
    ]);
    const chunks = realChunks();
    chunks.set(3, custom);
    const calls = [];
    const ctx = new Proxy({ measureText: () => ({ width: 8 }) }, {
      get(obj, k) {
        if (k in obj) return obj[k];
        if (typeof k === 'symbol') return undefined;
        return (...a) => calls.push({ op: k, a });
      },
      set(obj, k, v) { obj[k] = v; return true; },
    });
    const sounds = [];
    const audio = {
      playAudioEvent() {}, tickSound() {},
      snapshot: () => ({ options: {}, slots: [] }),
      playUiSound: (n) => sounds.push(n), setOption() {}, playBgmFromSaved() {},
    };
    let clock = 1000;
    const play = createRoP5PlayLoop({
      boot: { script: { streams: chunks }, ctx2dOf: () => ctx, suspendedOf: () => false },
      tables: { sheets: { SET_01: { count: 0 } } },
      audio, surface: { width: 960, height: 640 }, measure: () => 8, now: () => clock,
    });
    play.startBlock(1650);
    play.sessionOf().loadDefOffset(11000, locked);
    let seq = 0;
    const touch = (phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
    const frame = () => { clock += 16; return play.frame(); };
    return { play, frame, touch, calls, sounds, tickClock: (ms) => { clock += ms; } };
  };
  const toPark = (m) => {
    let f;
    for (let i = 0; i < 30; i += 1) {
      f = m.frame();
      if ((f.waits ?? []).includes('minigame-roll-number-lock')) break;
    }
    assert.ok((f.waits ?? []).includes('minigame-roll-number-lock'), 'roll park reached');
    for (let i = 0; i < 12; i += 1) f = m.frame(); // opening ramp
    return f;
  };

  test('paint: frame plan carries the roll sprite ops while parked', () => {
    const m = mounted();
    const f = toPark(m);
    assert.ok(f.ops.filter((k) => k === 'sprite').length >= 4, `ops: ${f.ops.join(',')}`);
    assert.ok(f.ops.includes('rect'), 'dim/fore rects in plan');
    assert.ok(m.calls.some((c) => c.op === 'fillRect'), 'dim actually painted');
  });

  test('locked band: cancel fires 361+offset (never the raw relative id)', () => {
    const m = mounted({ locked: true });
    toPark(m);
    assert.deepEqual(
      { ...m.play.sessionOf().defOffsetState() }, { offset: 11000, locked: true },
    );
    m.touch('press', 50, 50);
    m.touch('release', 50, 50);
    let f;
    for (let i = 0; i < 20; i += 1) {
      f = m.frame();
      if (!(f.waits ?? []).includes('minigame-roll-number-lock')) break;
    }
    assert.ok(!(f.waits ?? []).includes('minigame-roll-number-lock'), 'park released, no hang');
    assert.equal(f.block, 11361, 'fired 361+11000, not the raw relative 361');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'roll:361').length, 1);
  });

  test('flick drive: fast release spins multiple steps, slow release none', () => {
    const m = mounted();
    toPark(m);
    const x = 91 + 480 + 43; // wheel 3 strip centre
    m.touch('press', x, 400);
    m.tickClock(50);
    const rel = m.touch('release', x, 300); // dy -100 in 50ms -> flick pctY 25 -> steps 6
    assert.equal(rel.verb, 'roll-flick');
    assert.equal(rel.stepsByte, 25);
    let f;
    for (let i = 0; i < 60; i += 1) f = m.frame();
    assert.equal(f.runner.roll.digits[3], 7, 'steps 6 -> 7 advances (steps+1)');
    // slow release: elapsed >= 500 -> no flick, no motion
    m.touch('press', x, 400);
    m.tickClock(600);
    const rel2 = m.touch('release', x, 300);
    assert.equal(rel2.verb, 'roll-release');
    for (let i = 0; i < 10; i += 1) f = m.frame();
    assert.equal(f.runner.roll.digits[3], 7);
  });
});
