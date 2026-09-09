/**
 * RoP5 dial-lock minigame (op245, form 42) — G-MG-7 / P5-C35.
 *
 * Native expectations are byte-derived this batch from
 * `libmyst.original.arm32` (see src/ui/rop5/mg-dial.js header):
 *  - install @0x113676: boolnorm(u16@8), sxtb x4, sxth x2 -> Run @0x1630c4
 *  - SetDialLockParam @0x1628c0: targets [0x138..0x13b], count of >=0
 *    at [0x140] (-1 sentinel), success [0x148], cancel [0x14c]
 *  - sector 7.2deg (0x40e66666 @0x162162), number formula @0x162a7c-ae
 *  - commit memcmp @0x162b30 -> ChangeState(1|2) @0x162354, sounds
 *    63/64/65/66/67, fade close + RunEventScript([0x144]) @0x1624e8
 * Shipped launchers pinned here: block 153022 (0,13,20,41,-1,27,28)
 * and block 22034 (1,7,34,27,-1,35,36) operand shapes.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createRoP5DialLock,
  stepRoP5DialLock,
  rotateRoP5DialLock,
  pressRoP5DialLock,
  moveRoP5DialLock,
  releaseRoP5DialLock,
  cancelRoP5DialLock,
  roP5DialNumberFromAngle,
  roP5DialAngleFromNumber,
  roP5DialDigits,
  roP5DialSurface,
  roP5DialPlan,
  ROP5_DIAL_STATE,
} from '../src/ui/rop5/mg-dial.js';
import { createRoP5Session } from '../src/game/rop5/vm.js';
import { ROP5_OPCODES } from '../src/game/rop5/opcodes.js';
import { createRoP5PlayLoop } from '../src/game/rop5/boot.js';
import { rop5DialFormGeometry } from '../src/game/rop5/boot.js';
import { minigameHost, readMinigameBytes, mgU16 } from './helpers/rop5-minigame-host.js';
import { paintRoP5Scene } from '../src/render/rop5/scene.js';

const GEO = { cx: 480, cy: 320, radius: 120 }; // press samples must sit in the 60..160 annulus
const SHIPPED_153022 = { enabled: false, targets: [13, 20, 41, -1], successScript: 27, cancelScript: 28 };
const SHIPPED_22034 = { enabled: true, targets: [7, 34, 27, -1], successScript: 35, cancelScript: 36 };

it('native form42 uses the real dial image, animated digit sprites, one OnProcess leg and fresh-block teardown', async () => {
  const geo = await rop5DialFormGeometry(readMinigameBytes);
  assert.deepEqual([geo.cx, geo.cy, geo.radius], [481, 351, 155]);
  assert.deepEqual(geo.cancelRect, { x: 850, y: 0, w: 110, h: 110 });
  const st = createRoP5DialLock({ targets: [0, 0, -1, -1] }, geo);
  const plan = roP5DialPlan(roP5DialSurface(st));
  assert.ok(plan.ops.some((op) => op.role === 'dial-face' && op.setNo === 501 && op.imageIdx === 1));
  assert.equal(plan.ops.filter((op) => op.role === 'dial-number').length, 4);
  const calls = [];
  const ctx = { save() {}, restore() {}, translate: (...v) => calls.push(['translate', ...v]),
    rotate: (v) => calls.push(['rotate', v]), drawImage: (...v) => calls.push(['image', ...v]) };
  const face = plan.ops.find((op) => op.role === 'dial-face');
  paintRoP5Scene(ctx, { ops: [face] }, { imageAt: () => ({ w: 311, h: 311, drawable: 'original-501-1' }) });
  assert.deepEqual(calls[0], ['translate', 481, 351]);
  assert.deepEqual(calls[2], ['image', 'original-501-1', -155, -155]);
  const hostCtx = new Proxy({ fail: false }, {
    get: (obj, key) => key === 'fillRect' ? () => { if (obj.fail) throw new Error('paint failure reproducer'); }
      : key in obj ? obj[key] : () => {},
  });
  const { play } = await minigameHost(245, [...mgU16(0), 0, 0, 255, 255, ...mgU16(1506), ...mgU16(1507)], { dialCenter: () => geo, ctx2d: hostCtx });
  for (let n = 0; n < 12; n += 1) play.frame();
  const point = { x: geo.cx + 100, y: geo.cy };
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', ...point },
    { seq: 2, kind: 'touch', phase: 'moved', x: geo.cx, y: geo.cy - 100 },
    { seq: 3, kind: 'touch', phase: 'release', ...point },
  ]);
  let f = play.frame();
  assert.equal(f.runner.dial.index, 0, 'press wins when Up finds no existing capture; Move is not also applied');
  play.frame([{ seq: 4, kind: 'touch', phase: 'release', ...point }]);
  f = play.frame();
  assert.equal(f.runner.dial.index, 1);
  play.frame([{ seq: 5, kind: 'touch', phase: 'press', ...point }]);
  play.frame([{ seq: 6, kind: 'touch', phase: 'release', ...point }]);
  for (let n = 0; n < 90 && !play.status().events.includes('dial:1506'); n += 1) play.frame();
  assert.ok(play.status().events.includes('dial:1506'));
  play.startBlock(1505);
  play.frame();
  hostCtx.fail = true;
  play.frame();
  assert.equal(play.phaseOf(), 'refused');
  hostCtx.fail = false;
  play.startBlock(1506);
  f = play.frame();
  assert.ok(!f.ops.includes('dial-image'), 'new block never paints an old mounted dial');
});

function toInput(st) {
  let next = st;
  for (let i = 0; i < 12 && next.state === ROP5_DIAL_STATE.FADE_IN; i += 1) {
    next = stepRoP5DialLock(next);
  }
  assert.equal(next.state, ROP5_DIAL_STATE.INPUT);
  return next;
}

function enterNumber(st, number) {
  // rotate(+s) lowers the number by s (native mapping); take the
  // shortest sector path, then press+release to commit.
  const cur = st.currentNumber;
  const plusSteps = ((cur - number) % 50 + 50) % 50;
  const usePlus = plusSteps <= 25;
  let next = rotateRoP5DialLock(st, usePlus ? plusSteps : -(50 - plusSteps));
  assert.equal(next.currentNumber, number, `rotate to ${number}`);
  next = pressRoP5DialLock(next, GEO.cx + GEO.radius, GEO.cy).state;
  return releaseRoP5DialLock(next).state;
}

function finish(st) {
  // sprite-a 11 + hold 31 + sprite-b 10 + fade-out 11 = 63 frames.
  let next = st;
  for (let i = 0; i < 80 && !next.finished; i += 1) next = stepRoP5DialLock(next);
  assert.equal(next.finished, true);
  return next;
}

describe('dial-lock params (SetDialLockParam @0x1628c0)', () => {
  it('count stops at the first negative (loop `blt` exit @0x1628fa)', () => {
    const st = createRoP5DialLock(
      { enabled: true, targets: [5, 9, -1, 3], successScript: 10, cancelScript: 11 }, GEO,
    );
    assert.equal(st.count, 2);
    assert.deepEqual([...st.targets], [5, 9]);
  });

  it('counts only non-negative targets (the -1 sentinel excludes slot 4)', () => {
    const st = createRoP5DialLock(SHIPPED_153022, GEO);
    assert.equal(st.count, 3);
    assert.deepEqual([...st.targets], [13, 20, 41]);
    assert.equal(st.state, ROP5_DIAL_STATE.FADE_IN);
    assert.equal(st.fade, 100);
    assert.equal(st.successScript, 27);
    assert.equal(st.cancelScript, 28);
    assert.equal(st.enabled, false);
  });

  it('keeps four targets when no sentinel is present', () => {
    const st = createRoP5DialLock(
      { enabled: true, targets: [1, 2, 3, 4], successScript: 10, cancelScript: 11 }, GEO,
    );
    assert.equal(st.count, 4);
    assert.deepEqual([...st.targets], [1, 2, 3, 4]);
  });

  it('accepts degenerate params like native (count 0/1, target > 49)', () => {
    // SetDialLockParam stores any s8 and counts 0..4 (@0x1628c0-926);
    // shipped launchers never do this, but the form still opens.
    const one = createRoP5DialLock({ enabled: true, targets: [5, -1, -1, -1], successScript: 1, cancelScript: 2 }, GEO);
    assert.equal(one.count, 1);
    const big = createRoP5DialLock({ enabled: true, targets: [50, 7, -1, -1], successScript: 1, cancelScript: 2 }, GEO);
    assert.deepEqual([...big.targets], [50, 7]);
    const zero = toInput(createRoP5DialLock(
      { enabled: false, targets: [-1, -1, -1, -1], successScript: 1, cancelScript: 2 }, GEO,
    ));
    assert.equal(zero.count, 0);
    // Count 0: ProcChange bails (@0x162a74-78) — release commits
    // nothing, only the cancel button exits.
    let st = pressRoP5DialLock(zero, GEO.cx + 100, GEO.cy).state;
    st = releaseRoP5DialLock(st).state;
    assert.deepEqual([...st.entered], []);
    assert.equal(finish(cancelRoP5DialLock(st).state).fired, 2);
  });
});

describe('dial number formula (__ProcChangeDialNumber @0x162a60)', () => {
  it('maps angle to number with the native wrap and half-sector rounding', () => {
    assert.equal(roP5DialNumberFromAngle(0), 0);
    assert.equal(roP5DialNumberFromAngle(7.2), 49);
    assert.equal(roP5DialNumberFromAngle(266.4), 13);
    assert.equal(roP5DialNumberFromAngle(352.8), 1);
    assert.equal(roP5DialNumberFromAngle(180), 25);
  });

  it('angleFromNumber inverts numberFromAngle at sector centres', () => {
    for (const n of [0, 1, 7, 13, 20, 27, 34, 41, 49]) {
      assert.equal(roP5DialNumberFromAngle(roP5DialAngleFromNumber(n)), n, `n=${n}`);
    }
  });

  it('draws two digits (idiv tens + remainder @0x162ac6-e8)', () => {
    assert.deepEqual([...roP5DialDigits(41)], [4, 1]);
    assert.deepEqual([...roP5DialDigits(7)], [0, 7]);
    assert.deepEqual([...roP5DialDigits(0)], [0, 0]);
  });
});

describe('dial fade-in (__ChangeState(3) -> ForeLayer @0x162481)', () => {
  it('test-before-step: fade hits 0 on frame 10, INPUT lands on frame 11', () => {
    // ForeLayer @0x1624a4-b0: fade <= 0 -> ChangeState(0), else -10.
    let st = createRoP5DialLock(SHIPPED_153022, GEO);
    for (let i = 0; i < 10; i += 1) st = stepRoP5DialLock(st);
    assert.equal(st.state, ROP5_DIAL_STATE.FADE_IN);
    assert.equal(st.fade, 0);
    st = stepRoP5DialLock(st);
    assert.equal(st.state, ROP5_DIAL_STATE.INPUT);
    assert.equal(st.fade, 0);
  });

  it('ignores rotation before INPUT (OnProcess state-0 gate @0x162bec)', () => {
    const st = createRoP5DialLock(SHIPPED_153022, GEO);
    const out = rotateRoP5DialLock(st, 5);
    assert.equal(out.currentNumber, 0);
    assert.equal(out.angle, 0);
  });
});

describe('dial verdicts (memcmp @0x162b30 -> __ChangeState @0x162354)', () => {
  it('entering the shipped 153022 combination succeeds: result 27, sounds 64..65,66', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    assert.deepEqual([...st.entered], [13]);
    assert.equal(st.sounds.at(-1), 65); // entry advance @0x162ba8
    st = enterNumber(st, 20);
    st = enterNumber(st, 41);
    assert.equal(st.state, ROP5_DIAL_STATE.SUCCESS);
    assert.equal(st.result, 27); // [0x144]=[0x148] @0x1623cc
    assert.equal(st.sounds.at(-1), 66); // @0x1623d6
    assert.equal(st.sounds.filter((s) => s === 65).length, 2, 'two entry advances');
    assert.ok(st.sounds.filter((s) => s !== 65 && s !== 66).every((s) => s === 64), 'bool off -> plain ticks');
    const done = finish(st);
    assert.equal(done.fired, 27); // RunEventScript @0x1624e8
    assert.equal(done.fade, 100);
  });

  it('a wrong final number fails: result is the cancel script, sound 67', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    st = enterNumber(st, 20);
    st = enterNumber(st, 40);
    assert.equal(st.state, ROP5_DIAL_STATE.FAIL);
    assert.equal(st.result, 28); // [0x144]=[0x14c] @0x16240a
    assert.equal(st.sounds.at(-1), 67); // @0x162414
    assert.equal(finish(st).fired, 28);
  });

  it('cancel writes the cancel script and fades out (sound 63, @0x162540)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    const out = cancelRoP5DialLock(st);
    assert.equal(out.state.state, ROP5_DIAL_STATE.FADE_OUT);
    assert.equal(out.state.result, 28);
    assert.equal(out.state.sounds.at(-1), 63);
    assert.equal(finish(out.state).fired, 28);
  });

  it('hint latch: 65 on a target hit, BG shake clears it on the 4th draw', () => {
    // Latch [0x1df] + shake index [0x1de]=0 set @0x162b9e-a4; the BG
    // draw @0x16229c shakes 4 draws then clears on the 5th (@0x1622ec).
    let st = toInput(createRoP5DialLock(
      { enabled: true, targets: [13, 20, 41, -1], successScript: 27, cancelScript: 28 }, GEO,
    ));
    st = rotateRoP5DialLock(st, -13); // one jump, one tick: lands on 13
    assert.equal(st.currentNumber, 13);
    assert.deepEqual([...st.sounds], [65]);
    assert.equal(st.matchLatched, true);
    st = rotateRoP5DialLock(st, -7); // lands on 20 while still latched
    assert.equal(st.currentNumber, 20);
    assert.equal(st.sounds.at(-1), 64, 'latched hits tick plain (@0x162bc2-c8)');
    for (let i = 0; i < 3; i += 1) st = stepRoP5DialLock(st);
    assert.equal(st.matchLatched, true);
    st = stepRoP5DialLock(st);
    assert.equal(st.matchLatched, false, 'index3 falls through to clear on draw4');
    st = rotateRoP5DialLock(st, -21); // lands on 41
    assert.equal(st.currentNumber, 41);
    assert.equal(st.sounds.at(-1), 65, 'hint sounds again after the reset');
  });

  it('result teardown: sprite-a 11 + hold 31 + sprite-b 10, then the 11-draw fade', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    st = enterNumber(st, 20);
    st = enterNumber(st, 41);
    assert.equal(st.resultPhase, 'sprite-a');
    let frames = 0;
    while (!st.finished && frames < 80) {
      st = stepRoP5DialLock(st);
      frames += 1;
      if (frames === 11) assert.equal(st.resultPhase, 'hold');
      if (frames === 42) assert.equal(st.resultPhase, 'sprite-b');
      if (frames === 52) assert.equal(st.state, ROP5_DIAL_STATE.FADE_OUT);
    }
    assert.equal(frames, 63, '11 + 31 + 10 + 11 frames to the fire');
    assert.equal(st.fired, 27);
    assert.equal(st.holdFrame, 31);
  });
});

describe('dial pointer drag (_cusDialProc__OnProcess @0x162bdc)', () => {
  // Screen coords (y down): a point at screen angle deg around centre.
  const pt = (deg, r = 100) => [
    GEO.cx + r * Math.cos((deg * Math.PI) / 180),
    GEO.cy + r * Math.sin((deg * Math.PI) / 180),
  ];

  it('east -> north enters 12 (executed native trace: angle -86.4)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state; // east, dist 100
    assert.equal(st.dragging, true);
    st = moveRoP5DialLock(st, ...pt(0)).state; // first sample baselines only
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // north (screen up)
    assert.equal(st.currentNumber, 12);
    const out = releaseRoP5DialLock(st);
    assert.deepEqual([...out.state.entered], [12]);
    assert.equal(out.fx[0].type, 'dial-enter');
  });

  it('press captures only inside the 60..160 annulus (@0x162c92-b0)', () => {
    const st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    for (const d of [0, 30, 59, 161, 200]) {
      const out = pressRoP5DialLock(st, GEO.cx + d, GEO.cy);
      assert.equal(out.state.dragging, false, `dist ${d} must not capture`);
      const rel = releaseRoP5DialLock(out.state);
      assert.deepEqual([...rel.state.entered], [], `dist ${d} release commits nothing`);
    }
    for (const d of [60, 100, 160]) {
      assert.equal(pressRoP5DialLock(st, GEO.cx + d, GEO.cy).state.dragging, true, `dist ${d}`);
    }
  });

  it('out-of-annulus moves drop the sample and un-baseline (@0x162dd8-f6)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state;
    st = moveRoP5DialLock(st, ...pt(0)).state; // baseline
    st = moveRoP5DialLock(st, GEO.cx + 400, GEO.cy).state; // dropped
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // re-baselines only
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(180)).state; // -90 -> 180 wraps to -90 travel
    assert.equal(st.currentNumber, 12);
  });

  it('idle >2 frames arms the 20px deadzone that swallows one sample (@0x162f12)', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = pressRoP5DialLock(st, ...pt(0)).state;
    st = moveRoP5DialLock(st, ...pt(0)).state; // baseline
    for (let i = 0; i < 4; i += 1) st = stepRoP5DialLock(st); // idle, held (move frame + 3)
    assert.ok(st.deadzone > 0, 'deadzone armed');
    st = moveRoP5DialLock(st, ...pt(-90)).state; // swallowed by the budget
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(-90)).state; // re-baseline
    assert.equal(st.currentNumber, 0);
    st = moveRoP5DialLock(st, ...pt(180)).state;
    assert.equal(st.currentNumber, 12);
  });

  it('no published centre refuses the pointer legs by name', () => {
    const st = toInput(createRoP5DialLock(SHIPPED_153022, {}));
    const out = pressRoP5DialLock(st, 10, 10);
    assert.equal(out.fx[0].type, 'refusal');
    assert.match(out.fx[0].reason, /rop5-dial-geometry-unsettled/);
    // The step legs stay drivable without geometry.
    assert.equal(rotateRoP5DialLock(st, 1).currentNumber, 49);
  });

  it('surface projects phase, digits and entered slots', () => {
    let st = toInput(createRoP5DialLock(SHIPPED_153022, GEO));
    st = enterNumber(st, 13);
    const s = roP5DialSurface(st);
    assert.equal(s.phase, 'input');
    assert.deepEqual([...s.entered], [13]);
    assert.deepEqual([...s.enteredDigits[0]], [1, 3]);
    assert.equal(s.count, 3);
    assert.equal(s.finished, false);
  });
});

// ---- VM dispatch (op245 case @0x113676 -> dial park @0x110472) ----
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const smeta = JSON.parse(fs.readFileSync(
  path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};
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
  const push = (op, arg, f4, f5, f6, argc) => {
    const fwd = arg.length;
    const bwd = prevFwd < 0 ? 0 : prevFwd;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, bwd, f4, f5, f6, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0, c.argc ?? Math.max(0, ROP5_OPCODES[c.op].argc));
    }
  }
  const bytes = new Uint8Array(out.length + 1);
  bytes.set(out, 0);
  const markers = blocks.length + blocks.reduce((n, b) => n + b.cmds.filter((c) => c.op === 1).length, 0);
  return { bytes, bank: out.length, count: markers };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0,
  getSwitchCollData: () => 0, getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, getSwitchExtra: () => 0,
  getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }), isItemCursorState: () => false,
  getItemCursor: () => 0, readMgrByte: () => 0, getLoadingGuard: () => 1,
  isFormType1Open: () => false, isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0,
  setSwitchGoalShown: () => {}, getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {}, getTalkCharBefMotData: () => 0,
});
// op245 arg image: u16@8, i8@10..13, i16@14, i16@16 (offsets - 8).
const dialArgs = ({ u16 = 0, targets = [13, 20, 41, -1], success = 27, cancel = 28 } = {}) => [
  ...u16le(u16),
  targets[0] & 0xff, targets[1] & 0xff, targets[2] & 0xff, targets[3] & 0xff,
  ...u16le(success & 0xffff), ...u16le(cancel & 0xffff),
];

describe('op245 VM dispatch (install @0x113676, poll @0x110472)', () => {
  it('parks on minigame-dial-lock, publishes S01 params, fires via resolveMinigameDialLock', () => {
    const s = createRoP5Session({
      chunks: new Map([[1, realChunk(1)], [3, buildChunk([
        { id: 1501, cmds: [{ op: 245, args: dialArgs({}) }, { op: 26 }] },
        // Hold the result briefly so its takeover is visible before End.
        { id: 1527, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
      ])]]),
      gameState: stub(),
      rng: () => 0x12345678,
    });
    s.fireBlock(1501);
    const st1 = s.tick(1000);
    assert.equal(st1.state, 'busy');
    assert.deepEqual(st1.waits, ['minigame-dial-lock']);
    const evs = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 245);
    assert.equal(evs.length, 1);
    assert.equal(evs[0].formId, 42);
    assert.deepEqual(evs[0].params, { dial: 0, b: [13, 20, 41, -1], p5: 27, p6: 28 });
    s.loadDefOffset(1500, false);
    s.resolveMinigameDialLock(27);
    // FireScript schedules the new block through the engine pump; the
    // first tick can yield while installing it (S01 keeps that cadence).
    let st2;
    for (let i = 0; i < 8; i += 1) {
      st2 = s.tick(1016 + i * 16);
      if (st2.waits.includes('delay-frames')) break;
    }
    assert.equal(st2.state, 'busy');
    assert.equal(st2.block, 1527, 'result fires once through the S01 band-relative verb');
    assert.deepEqual(st2.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      st2 = s.tick(1200 + i * 16);
      if (st2.state === 'done') break;
    }
    assert.equal(st2.state, 'done', 'result and launcher both finish');
  });

  it('hint bool is equality-to-one (sub/rsbs/adc @0x1136d6-e0), not nonzero', () => {
    // Executed native dispatch vectors: words 0/1/2/9/65535 -> 0/1/0/0/0.
    for (const [word, enabled] of [[0, false], [1, true], [2, false], [9, false], [65535, false]]) {
      const s = createRoP5Session({
        chunks: new Map([[1, realChunk(1)], [3, buildChunk([
          { id: 1502, cmds: [{ op: 245, args: dialArgs({ u16: word, targets: [7, 34, 27, -1], success: 35, cancel: 36 }) }, { op: 26 }] },
        ])]]),
        gameState: stub(),
        rng: () => 0x12345678,
      });
      s.fireBlock(1502);
      s.tick(1000);
      const ev = s.takeEvents().find((e) => e.k === 'minigame' && e.op === 245);
      assert.equal(ev.params.dial, Number(enabled), `word ${word}`);
      assert.deepEqual(ev.params.b, [7, 34, 27, -1]);
      s.resolveMinigameDialLock();
      assert.equal(s.tick(1016).state, 'done');
      assert.equal(s.state().finishedBlock, 1502, 'bare release fires nothing');
    }
  });
});

// ---- Boot playthrough (handleTouch -> frame -> fireBlock) ----
describe('op245 boot playthrough (shipped block 153022 operands)', () => {
  const GEO_BOOT = { cx: 480, cy: 320, radius: 155, cancelRect: { x: 0, y: 0, w: 110, h: 110 } };
  const ptB = (deg, r = 100) => [
    GEO_BOOT.cx + r * Math.cos((deg * Math.PI) / 180),
    GEO_BOOT.cy + r * Math.sin((deg * Math.PI) / 180),
  ];

  function mountedDial() {
    let clock = 1000;
    const audioCalls = [];
    const audio = {
      playAudioEvent: () => {},
      tickSound: () => {},
      snapshot: () => ({ ch: [], opt: {} }),
      playUiSound: (id) => { audioCalls.push(id); },
    };
    const boot = {
      script: {
        streams: new Map([[1, realChunk(1)], [155, buildChunk([
          { id: 153022, cmds: [{ op: 245, args: dialArgs({}) }, { op: 26 }] },
          { id: 153027, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
          { id: 153028, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] },
        ])]]),
      },
      ctx2dOf: () => null,
      suspendedOf: () => false,
    };
    const tables = { sheets: { SET_01: { count: 0, rows: new Uint8Array(), stride: 1 } } };
    const play = createRoP5PlayLoop({
      boot, tables, audio,
      surface: { width: 960, height: 640 },
      now: () => clock,
      measure: (_b, _p, len) => len * 7,
      rng: () => 123,
      dialCenter: () => GEO_BOOT,
    });
    const frame = () => { clock += 16; return play.frame(); };
    const touch = (phase, x, y) => play.handleTouch({ seq: 1, kind: 'touch', phase, x, y });
    play.startBlock(153022);
    play.sessionOf().loadDefOffset(153000, false);
    return { play, frame, touch, audioCalls };
  }

  function toDialInput(m) {
    let f;
    for (let i = 0; i < 20; i += 1) {
      f = m.frame();
      if (f.runner?.dial?.phase === 'input') return f;
    }
    throw new Error(`dial never reached input: ${JSON.stringify(f?.runner?.dial)}`);
  }

  function enterViaTouch(m, target) {
    // Shortest signed number travel; pointer screen-delta = -travel*7.2.
    const before = m.frame().runner.dial.currentNumber;
    assert.ok(Number.isInteger(before), 'live dial mounted on the loop surface');
    let travel = ((target - before) % 50 + 50) % 50;
    if (travel > 25) travel -= 50;
    const deltaDeg = -travel * 7.2;
    m.touch('press', ...ptB(0));
    m.frame();
    m.touch('moved', ...ptB(0)); // baseline sample
    m.frame();
    m.touch('moved', ...ptB(deltaDeg));
    m.frame();
    m.touch('release', ...ptB(deltaDeg));
    m.frame();
  }

  it('success: touch-entering 13/20/41 fires relative 27 with paint + sounds', () => {
    const m = mountedDial();
    const f0 = toDialInput(m);
    assert.deepEqual(f0.waits, ['minigame-dial-lock']);
    assert.ok(f0.ops.includes('dial-image'), 'scene plan carries the dial op');
    enterViaTouch(m, 13);
    enterViaTouch(m, 20);
    enterViaTouch(m, 41);
    let f;
    for (let i = 0; i < 120; i += 1) {
      f = m.frame();
      if (f.block === 153027 && !f.waits?.includes('minigame-dial-lock')) break;
    }
    assert.ok(!f.waits?.includes('minigame-dial-lock'), 'dial park released');
    assert.equal(f.block, 153027, 'success fires the authored relative result');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'dial:27').length, 1);
    assert.ok(m.audioCalls.includes(65), 'entry-advance sound routed');
    assert.ok(m.audioCalls.includes(66), 'success sound routed');
  });

  it('cancel: a tap inside the form-42 cancel rect fires relative 28', () => {
    const m = mountedDial();
    toDialInput(m);
    m.touch('press', 20, 20);
    const rel = m.touch('release', 20, 20);
    assert.equal(rel.verb, 'dial-cancel');
    let f;
    for (let i = 0; i < 40; i += 1) {
      f = m.frame();
      if (f.block === 153028 && !f.waits?.includes('minigame-dial-lock')) break;
    }
    assert.ok(!f.waits?.includes('minigame-dial-lock'), 'dial park released by cancel');
    assert.equal(f.block, 153028, 'cancel fires the authored relative result');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'dial:28').length, 1);
    assert.ok(m.audioCalls.includes(63), 'cancel sound routed');
  });
});
