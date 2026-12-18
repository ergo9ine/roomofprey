// Wave-1 VM pins (rop5-wave1-vm): op69 ShowPrintWindow polarity, the
// op127-134 / op253-254-257 structured event payloads + GameSwitch obj
// lanes, and the pure GameCameraFocus spotlight reducer (field-state.js).
// Native refs are guest vaddrs in libmyst.original.arm32.
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import {
  createRop5CameraSpotlight, rop5CameraSpotlightOn, rop5CameraSpotlightOff,
  stepRop5CameraSpotlight, rop5CameraSpotlightDone,
  ROP5_CAMERA_SPOT_RADIUS_NORMAL_IN, ROP5_CAMERA_SPOT_RADIUS_BIG_IN,
  ROP5_CAMERA_SPOT_RADIUS_NORMAL, ROP5_CAMERA_SPOT_RADIUS_BIG,
} from '../../../src/packs/rop5/core/field-state.js';
import { createRoP5GameSwitch, createRoP5Session } from '../../../src/packs/rop5/core/vm.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const smeta = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8'));
const sbin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
const realChunk = (i) => {
  const e = smeta[i];
  return { bytes: sbin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB };
};

// ---- synthetic chunk builder (same shape as rop5-native-p5) ----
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
  const patches = [];
  let prevFwd = -1;
  const push = (op, arg, f4, f5, f6, argc, texts) => {
    const at = out.length;
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, f4, f5, f6, argc, ...arg);
    for (const [k, t] of Object.entries(texts)) {
      const off = 8 + Number(k);
      const av = (ROP5_OPCODES[op].av ?? []).find(([, o]) => o === off);
      patches.push([at + off, t, av ? av[0] : 'u32']);
    }
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 0, 0, 0, 1, {});
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, c.f4 ?? 0, c.f5 ?? 0, c.f6 ?? 0,
        c.argc ?? Math.max(0, ROP5_OPCODES[c.op].argc), c.texts ?? {});
    }
  }
  const bank = out.length;
  const enc = new TextEncoder();
  let bankLen = 0;
  const seen = new Map();
  for (const [, t] of patches) if (!seen.has(t)) { seen.set(t, bankLen); bankLen += enc.encode(t).length + 1; }
  if (bankLen === 0) bankLen = 1;
  const bytes = new Uint8Array(bank + bankLen);
  bytes.set(out, 0);
  for (const [t, off] of seen) {
    const eb = enc.encode(t);
    bytes.set(eb, bank + off);
    bytes[bank + off + eb.length] = 0;
  }
  for (const [pos, t, w] of patches) {
    const bs = (w === 'u32' || w === 'i32') ? u32le(seen.get(t)) : u16le(seen.get(t));
    bytes.set(bs, pos);
  }
  const markers = blocks.length + blocks.reduce((n, b) => n + b.cmds.filter((c) => c.op === 1).length, 0);
  return { bytes, bank, count: markers };
};
const patchArgs = (patches) => {
  let need = 0;
  for (const [off, w] of patches) need = Math.max(need, off + WW[w]);
  const a = new Array(need).fill(0);
  for (const [off, w, v] of patches) {
    if (WW[w] === 1) a[off] = v & 0xff;
    else if (w === 'u32') a.splice(off, 4, ...u32le(v));
    else a.splice(off, 2, ...u16le(v));
  }
  return a;
};

// Recording GameSwitch seam: session gs = throwing defaults overridden by
// these, so only the obj-lane writers fire in these scripts.
const mkSession = (cmds, calls) => {
  const s = createRoP5Session({
    chunks: new Map([[1, realChunk(1)], [3, buildChunk([{ id: 1700, cmds }])]]),
    gameState: {
      setSwitchObjMotion: (...a) => calls.push(['motion', ...a]),
      setSwitchObjShow: (...a) => calls.push(['show', ...a]),
      setSwitchObjShake: (...a) => calls.push(['shake', ...a]),
      setSwitchObjDoorOpen: (...a) => calls.push(['door', ...a]),
      setSwitchObjObserve: (...a) => calls.push(['observe', ...a]),
    },
  });
  s.fireBlock(1700);
  return s;
};
const evOf = (s, op) => s.takeEvents().find((e) => e.op === op);

describe('wave1 op69: ShowPrintWindow(0, closeType) polarity @0x110db2', () => {
  it('op69(1) hides (show=0, boxType=1), clears text/prevName, parks 1 poll', () => {
    const s = mkSession([
      { op: 65, args: patchArgs([[0, 'u16', 3], [2, 'u16', 0xffff]]), texts: { 4: '한 마디' } },
      { op: 69, args: [1, 0, 0, 0] },
      { op: 2 },
    ], []);
    assert.equal(s.tick(1000).state, 'busy'); // op65 parks on text
    s.advanceText();
    const t1 = s.tick(1016); // op69 executes here
    assert.deepEqual(t1.waits, ['printbox']);
    const ev = evOf(s, 69);
    assert.deepEqual([ev.k, ev.show, ev.closeType], ['print-window', 0, 1]);
    const ps = s.vmPrintState();
    assert.equal(ps.boxType, 1); // [0x3f] = s8@8 close type, NOT the show bit
    assert.equal(ps.text, null); // [0x2c] cleared
    assert.equal(ps.prevNameId, -1); // [0x72] reset
    // pollPrintBox show=0 arm (@0x14729c): one false poll flips done 0->1,
    // the next poll answers true — no resolve verb needed on this arm.
    const states = [s.tick(1032).state, s.tick(1048).state];
    assert.equal(states[states.length - 1], 'done');
    assert.ok(states.filter((x) => x === 'busy').length <= 1, `at most one extra park poll, got ${states}`);
  });
});

describe('wave1 op127-129: SetChangeObjMot structured payloads', () => {
  it('op127(uid, fadeFrames, motion, loop) EP.1 block 2002 [2,1,1,0]: mode 2', () => {
    const calls = [];
    const s = mkSession([
      { op: 127, args: patchArgs([[0, 'u16', 2], [2, 'u16', 1], [4, 'u16', 1], [6, 'u8', 0]]) },
      { op: 2 },
    ], calls);
    const t1 = s.tick(1000);
    assert.deepEqual(t1.waits, ['obj']); // thread op, procEvent poll
    const ev = evOf(s, 127);
    assert.deepEqual([ev.k, ev.name], ['obj', 'SetChangeObjMot']);
    assert.deepEqual([ev.uid, ev.mode, ev.fadeFrames, ev.motion, ev.loop], [2, 2, 1, 1, 0]);
    assert.deepEqual(ev.args, [2, 1, 1, 0]);
    assert.deepEqual(calls, [['motion', -1, 2, 1]]); // SetSwitchObjMotion(s8(1)), curMap -1
    assert.equal(s.tick(1016).state, 'done'); // AND-over-empty completes
  });
  it('op127: the motion switch lane is s8(motion) @0x111bee (sxtb)', () => {
    const calls = [];
    const s = mkSession([
      { op: 127, args: patchArgs([[0, 'u16', 7], [2, 'u16', 3], [4, 'u16', 200], [6, 'u8', 1]]) },
      { op: 2 },
    ], calls);
    s.tick(1000);
    const ev = evOf(s, 127);
    assert.deepEqual([ev.uid, ev.mode, ev.fadeFrames, ev.motion, ev.loop], [7, 2, 3, 200, 1]);
    assert.deepEqual(ev.args, [7, 3, 200, 1]);
    assert.deepEqual(calls, [['motion', -1, 7, -56]]); // s8(200)
  });
  it('op128(uid, fadeFrames): mode 0 HIDE, SetSwitchObjShow always 0, show: 0', () => {
    const calls = [];
    const s = mkSession([
      { op: 128, args: patchArgs([[0, 'u16', 2], [2, 'u16', 5]]) },
      { op: 2 },
    ], calls);
    s.tick(1000);
    const ev = evOf(s, 128);
    assert.deepEqual([ev.k, ev.name], ['obj', 'SetChangeObjMot']);
    assert.deepEqual([ev.uid, ev.mode, ev.fadeFrames, ev.show], [2, 0, 5, 0]);
    assert.deepEqual(ev.args, [2, 5]);
    assert.deepEqual(calls, [['show', -1, 2, 0]]);
  });
  it('op129(uid, fadeFrames, motion, loop): mode 1 SHOW, switch val 1, show: true', () => {
    const calls = [];
    const s = mkSession([
      { op: 129, args: patchArgs([[0, 'u16', 4], [2, 'u16', 9], [4, 'u16', 8], [6, 'u8', 0xff]]) },
      { op: 2 },
    ], calls);
    s.tick(1000);
    const ev = evOf(s, 129);
    assert.deepEqual([ev.k, ev.name], ['obj', 'SetChangeObjMot']);
    // loop is the s8 byte @14: 0xff -> -1 (the host loopFlag clamps it to 0)
    assert.deepEqual([ev.uid, ev.mode, ev.fadeFrames, ev.motion, ev.loop, ev.show], [4, 1, 9, 8, -1, true]);
    assert.deepEqual(ev.args, [4, 9, 8, 0xff]);
    assert.deepEqual(calls, [['show', -1, 4, 1]]);
  });
});

describe('wave1 op130/131/133/134: switch-obj structured payloads', () => {
  it('op130 SetSwitchObjShake: on=(c==1), direct-byte a/b, s8(e)', () => {
    const calls = [];
    const s = mkSession([
      { op: 130, args: patchArgs([[0, 'u16', 3], [2, 'u8', 250], [3, 'u8', 7], [4, 'u16', 1], [6, 'u16', 300]]) },
      { op: 2 },
    ], calls);
    assert.equal(s.tick(1000).state, 'done'); // sync op
    const ev = evOf(s, 130);
    assert.deepEqual([ev.uid, ev.on, ev.a, ev.b, ev.c, ev.e], [3, true, -6, 7, 1, 44]);
    assert.deepEqual(calls, [['shake', -1, 3, 1, -6, 7, 44]]);
  });
  it('op131 SetSwitchObjDoorOpen: open is the direct s8@10', () => {
    const calls = [];
    const s = mkSession([
      { op: 131, args: patchArgs([[0, 'u16', 5], [2, 'u8', 0xfe]]) },
      { op: 2 },
    ], calls);
    s.tick(1000);
    const ev = evOf(s, 131);
    assert.deepEqual([ev.uid, ev.open], [5, -2]);
    assert.deepEqual(calls, [['door', -1, 5, -2]]);
  });
  it('op133 SetObserveModeEnable_EachObj: enable=(value==1)', () => {
    const calls = [];
    const s = mkSession([
      { op: 133, args: patchArgs([[0, 'u16', 6], [2, 'u16', 1]]) },
      { op: 2 },
    ], calls);
    s.tick(1000);
    const ev = evOf(s, 133);
    assert.deepEqual([ev.uid, ev.enable, ev.value], [6, true, 1]);
    assert.deepEqual(calls, [['observe', -1, 6, 1]]);
  });
  it('op134 SetEventMoveData: uid + the six decoded values ride along', () => {
    const s = mkSession([
      { op: 134, args: patchArgs([[0, 'u32', 11], [4, 'u32', 22], [8, 'u32', 33], [12, 'u32', 44], [16, 'u32', 55], [20, 'i16', 66], [22, 'i16', 77]]) },
      { op: 2 },
    ], []);
    s.tick(1000);
    const ev = evOf(s, 134);
    assert.equal(ev.uid, 11);
    assert.deepEqual(ev.values, [22, 33, 44, 55, 66, 77]);
  });
});

describe('wave1 op253/254/257: tutorial/scroll/observable derivations', () => {
  it('op253 EnableTutorialIcon: enable=(arg2==1), tutorialId=s8(arg1)', () => {
    const s = mkSession([
      { op: 253, args: patchArgs([[0, 'u16', 9], [2, 'u16', 2], [4, 'u16', 1]]) },
      { op: 2 },
    ], []);
    s.tick(1000);
    const ev = evOf(s, 253);
    assert.deepEqual([ev.k, ev.name, ev.enable, ev.tutorialId], ['tutorial', 'EnableTutorialIcon', true, 2]);
  });
  it('op254 SetScrollLock: locked=(s16(arg0)!=0), [0,0,0] unlocks', () => {
    const s = mkSession([
      { op: 254, args: patchArgs([[0, 'u16', 0], [2, 'u16', 0], [4, 'u16', 0]]) },
      { op: 254, args: patchArgs([[0, 'u16', 2], [2, 'u16', 10], [4, 'u16', 20]]) },
      { op: 2 },
    ], []);
    s.tick(1000);
    const locked = s.takeEvents().filter((e) => e.op === 254).map((e) => [e.k, e.name, e.locked]);
    assert.deepEqual(locked, [['tutorial', 'SetScrollLock', false], ['tutorial', 'SetScrollLock', true]]);
  });
  it('op257 SetCurrentFieldObservable: observable=(i32(arg0)==1)', () => {
    const s = mkSession([
      { op: 257, args: patchArgs([[0, 'u32', 1]]) },
      { op: 257, args: patchArgs([[0, 'u32', 0]]) },
      { op: 2 },
    ], []);
    s.tick(1000);
    const seen = s.takeEvents().filter((e) => e.op === 257).map((e) => [e.k, e.name, e.observable]);
    assert.deepEqual(seen, [['scene', 'SetCurrentFieldObservable', true], ['scene', 'SetCurrentFieldObservable', false]]);
  });
});

describe('wave1 GameSwitch obj lanes (@0x119d38 init + setters)', () => {
  it('show lane inits all-ones; motion nibbles, door 2-bit=2, shake bytes, observe', () => {
    const gs = createRoP5GameSwitch();
    assert.equal(gs.getSwitchObjShow(0, 0), 1); // fill 0xff @0x119d94
    gs.setSwitchObjShow(0, 0, 0);
    assert.equal(gs.getSwitchObjShow(0, 0), 0);
    gs.setSwitchObjShow(0, 1, 1);
    assert.equal(gs.getSwitchObjShow(0, 1), 1);
    assert.equal(gs.getSwitchObjMotion(2, 7), 0);
    gs.setSwitchObjMotion(2, 7, 3);
    gs.setSwitchObjMotion(2, 8, 15);
    assert.equal(gs.getSwitchObjMotion(2, 7), 3);
    assert.equal(gs.getSwitchObjMotion(2, 8), 15);
    assert.equal(gs.getSwitchObjMotion(2, 9), 0);
    assert.equal(gs.getSwitchObjDoorOpen(1, 0), 2); // fill 0xaa @0x119da2
    gs.setSwitchObjDoorOpen(1, 0, 1);
    assert.equal(gs.getSwitchObjDoorOpen(1, 0), 1);
    assert.equal(gs.getSwitchObjDoorOpen(1, 1), 2);
    gs.setSwitchObjShake(3, 4, 1, 250, 7, 44);
    assert.deepEqual({ ...gs.getSwitchObjShake(3, 4) }, { on: 1, a: 250, b: 7, c: 44 });
    assert.equal(gs.getSwitchObjObserve(0, 5), 0); // fill 0 @0x119e02
    gs.setSwitchObjObserve(0, 5, 1);
    assert.equal(gs.getSwitchObjObserve(0, 5), 1);
    // Show normalizes val>0 (@0x11a088); Observe stores raw (on iff ==1 @0x119c04).
    gs.setSwitchObjShow(0, 2, 5);
    assert.equal(gs.getSwitchObjShow(0, 2), 1, 'show val 5 normalizes to 1');
    gs.setSwitchObjObserve(0, 6, 2);
    assert.equal(gs.getSwitchObjObserve(0, 6), 0, 'observe val 2 clears (==1 only)');
    // Negative map aliases into the neighbouring lane byte (contiguous GS region):
    // door idx -70 reads the show lane trailing 0xff; its setter shifts out of the byte.
    assert.equal(gs.getSwitchObjDoorOpen(-1, 0), 3);
    gs.setSwitchObjDoorOpen(-1, 0, 1);
    assert.equal(gs.getSwitchObjDoorOpen(-1, 0), 3, 'door setter at idx -70 leaves the byte unchanged');
    assert.equal(gs.getSwitchObjDoorOpen(0, 0), 2, 'door lane itself untouched');
    gs.setSwitchObjMotion(-1, 0, 5);
    assert.equal(gs.getSwitchObjMotion(-1, 0), 5, 'motion idx -70 lands in the gap lane nibble');
    gs.setSwitchObjShake(-1, 0, 1, 9, 9, 9);
    assert.deepEqual({ ...gs.getSwitchObjShake(-1, 0) }, { on: 1, a: 9, b: 9, c: 9 });
    // Masking: motion 31 reads back 15; door val 4 at idx 1 packs 0 into its field.
    gs.setSwitchObjMotion(0, 3, 31);
    assert.equal(gs.getSwitchObjMotion(0, 3), 15);
    const gd = createRoP5GameSwitch();
    gd.setSwitchObjDoorOpen(0, 1, 4);
    assert.equal(gd.getSwitchObjDoorOpen(0, 1), 0);
    assert.equal(gd.getSwitchObjDoorOpen(0, 0), 3);
  });

  it('goal state/show, pass-char list and extra-menu lock match the native lanes', () => {
    const rows = { 5: { kind: 1, arg: 0xffff }, 7: { kind: 2, arg: 0xffff } };
    const gs = createRoP5GameSwitch({
      goalSheet: { count: () => 200, row: (i) => rows[i] ?? { kind: 0, arg: 0 } },
      passSheet: { count: () => 100, passableField: () => 0 },
    });
    assert.equal(gs.getSwitchGoalShown(5), 0);
    gs.setSwitchGoalState(5, 1); // kind 1, arg == big (0xffff fresh) -> small0
    assert.deepEqual([...gs.goalScalars()], [-1, 5, -1, -1]);
    assert.equal(gs.getSwitchGoalShown(5), 0, 'kind != 0 tail does not mark shown');
    assert.equal(gs.getSwitchGoalState(5), 1);
    gs.setSwitchGoalState(7, 5); // mode clamps to 2; kind 2 does not clear
    assert.equal(gs.getSwitchGoalState(7), 2);
    assert.deepEqual([...gs.goalScalars()], [-1, 5, -1, -1]);
    assert.deepEqual(gs.showAllLastSmallGoal().map((r) => [...r]), [[5, 0, -1]], 'state-2 small goal is skipped');
    gs.setSwitchExtraMenuLock(3, 2);
    assert.equal(gs.getSwitchExtraMenuLock(3), 0, 'lock stores on iff ==1 (@0x11ae30)');
    gs.setSwitchExtraMenuLock(3, 1);
    assert.equal(gs.getSwitchExtraMenuLock(3), 1);
    assert.equal(gs.getSwitchExtraMenuLock(4), -1);
    assert.equal(gs.getSwitchExtraMenuLock(-1), -1);
    gs.setSwitchPassChar(10, 1);
    gs.setSwitchPassChar(3, 1);
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => gs.getPassCharIndex(i)), [3, 10, -1, -1, -1, -1], 'insertion sorts');
    assert.equal(gs.checkCntExistPassChar(), 2);
    gs.setSwitchPassChar(10, 1); // duplicate with flag 1: refused by IsAddable
    assert.equal(gs.checkCntExistPassChar(), 2);
    gs.setSwitchPassChar(0, 1); // char 0 is a valid slot-0 id
    assert.equal(gs.getPassCharIndex(0), 0);
    gs.setSwitchPassChar(127, 1); // > SET_06 count 100: ignored
    gs.setSwitchPassChar(3, 0); // removal shifts left
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => gs.getPassCharIndex(i)), [0, 10, -1, -1, -1, -1]);
    gs.setSwitchExtra(1, 9, 300);
    assert.equal(gs.getSwitchExtra(1, 9), 0, 'extra stores val & 3');
    gs.setSwitchExtra(1, 9, 2);
    assert.equal(gs.getSwitchExtra(1, 9), 2);
    assert.equal(gs.getSwitchExtraNewRead(1, 9), 0, 'extra val 2 clears ExtraNewRead');
  });
});

describe('wave1 GameCameraFocus spotlight reducer (field-state.js)', () => {
  it('native radii are 240/550 in, 100/230 settled (not the flashlight 230/330)', () => {
    assert.deepEqual(
      [ROP5_CAMERA_SPOT_RADIUS_NORMAL_IN, ROP5_CAMERA_SPOT_RADIUS_BIG_IN,
        ROP5_CAMERA_SPOT_RADIUS_NORMAL, ROP5_CAMERA_SPOT_RADIUS_BIG],
      [240, 550, 100, 230],
    );
  });
  it('lifecycle idle -> focusIn -> current -> focusOut -> idle (normal)', () => {
    let s = createRop5CameraSpotlight();
    assert.deepEqual([s.state, s.target, s.radius, rop5CameraSpotlightDone(s)], ['idle', -1, 100, true]);
    s = rop5CameraSpotlightOn(s, { target: 7, big: false, speed: 2, durCur: 2, durOut: 2 });
    assert.deepEqual([s.state, s.target, s.radius, s.radiusByte, rop5CameraSpotlightDone(s)],
      ['focusIn', 7, 240, 0, false]);
    s = stepRop5CameraSpotlight(s); // tick 1 of 2: ramp halfway
    assert.deepEqual([s.state, s.radius, s.radiusByte], ['focusIn', 170, 40]);
    s = stepRop5CameraSpotlight(s); // tick 2 -> current (0x11713e -> __ChangeState(3))
    assert.deepEqual([s.state, s.radius, s.radiusByte, rop5CameraSpotlightDone(s)],
      ['current', 100, 80, false]); // ProcCameraFocus @0x10d46c: durCur > 0 still waits out the hold
    s = stepRop5CameraSpotlight(s); // current tick 1 of 2: holds
    assert.equal(s.state, 'current');
    s = stepRop5CameraSpotlight(s); // current expires -> focusOut (0x117128)
    assert.deepEqual([s.state, s.byteStep], ['focusOut', -40]);
    assert.equal(rop5CameraSpotlightDone(s), false);
    s = stepRop5CameraSpotlight(s); // byte lane 80 -> 40
    assert.deepEqual([s.state, s.radiusByte], ['focusOut', 40]);
    s = stepRop5CameraSpotlight(s); // -> idle (0x1170f0 -> __ChangeState(0))
    assert.deepEqual([s.state, rop5CameraSpotlightDone(s)], ['idle', true]);
  });
  it('big radius 550 settles at 230; centre form clears the target', () => {
    let s = rop5CameraSpotlightOn(createRop5CameraSpotlight(),
      { cx: 300, cy: 200, big: true, speed: 1, durCur: 3, durOut: 1 });
    assert.deepEqual([s.state, s.big, s.target, s.cx, s.cy, s.radius], ['focusIn', true, -1, 300, 200, 550]);
    s = stepRop5CameraSpotlight(s);
    assert.deepEqual([s.state, s.radius], ['current', 230]);
  });
  it('skip snaps focusIn -> current and focusOut -> idle (Skip @0x1171ac)', () => {
    let s = rop5CameraSpotlightOn(createRop5CameraSpotlight(),
      { target: 9, speed: 8, durCur: 3, durOut: 4 });
    s = stepRop5CameraSpotlight(s, { skip: true });
    // ProcCameraFocus @0x10d46c: durCur 3 is a timed hold, not done yet.
    assert.deepEqual([s.state, s.radius, rop5CameraSpotlightDone(s)], ['current', 100, false]);
    s = rop5CameraSpotlightOff(s, 4); // RunFocusOut @0x1171ca
    assert.deepEqual([s.state, s.durOut, s.byteStep], ['focusOut', 4, -20]);
    s = stepRop5CameraSpotlight(s, { skip: true });
    assert.deepEqual([s.state, rop5CameraSpotlightDone(s)], ['idle', true]);
  });
  it('speed 0 clamps to one tick (max(v,1) idiom), like the native clamp', () => {
    const s = rop5CameraSpotlightOn(createRop5CameraSpotlight(), { target: 1, speed: 0 });
    assert.equal(s.durIn, 1);
    assert.equal(stepRop5CameraSpotlight(s).state, 'current');
  });
  it('durCur 0 (default indefinite hold): current is done but never auto-transitions', () => {
    let s = rop5CameraSpotlightOn(createRop5CameraSpotlight(),
      { target: 5, speed: 1, durCur: 0, durOut: 2 });
    s = stepRop5CameraSpotlight(s);
    assert.equal(s.state, 'current');
    // ProcCameraFocus @0x10d46c: current is done iff [0x22] === 0 (the default
    // indefinite hold), unlike a timed hold which is still waiting.
    assert.equal(rop5CameraSpotlightDone(s), true);
    // __UpdateState_Current @0x117128 gates on durIn > 0: a zero hold never
    // auto-transitions, no matter how many ticks elapse.
    for (let i = 0; i < 8; i += 1) {
      s = stepRop5CameraSpotlight(s);
      assert.equal(s.state, 'current', `tick ${i + 1} stays in current`);
    }
    s = rop5CameraSpotlightOff(s, 2); // RunFocusOut @0x1171ca
    assert.deepEqual([s.state, s.durOut], ['focusOut', 2]);
    s = stepRop5CameraSpotlight(s);
    assert.equal(s.state, 'focusOut');
    s = stepRop5CameraSpotlight(s);
    assert.deepEqual([s.state, rop5CameraSpotlightDone(s)], ['idle', true]);
  });
});
