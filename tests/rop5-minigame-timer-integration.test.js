import test from 'node:test';
import assert from 'node:assert/strict';
import {
  rop5DialFormGeometry, rop5LockPickFormGeometry, rop5ScratchFormGeometry,
  rop5MontageFormGeometry, rop5MinigameFormGeometry, rop5RouterForms,
} from '../src/game/rop5/boot.js';
import { rop5MinigameForOp } from '../src/render/rop5/minigame.js';
import { createRoP5FormRouter } from '../src/ui/rop5/router.js';
import { minigameHost, readMinigameBytes, mgU16, mgU32 } from './helpers/rop5-minigame-host.js';

// Native integration boundaries, reread from libmyst.original.arm32:
// RunEventScript @0x150eb8 pauses both lanes before its band-relative fire;
// the minigame Run methods only show their forms and set parameters.
// NotifySuspend @0x1505d4 pauses; NotifyResume @0x1511b8 adds 0xfa0 ms to
// existing arms and resumes unconditionally, even while an event form lives.
// IsTimerOnState @0x150038 gates processing to field mode / live QTE, not
// minigame presence. The new field form resumes once AFTER DrawTimer at
// _cusAfterDraw @0x14ac8a-0x14aca8. These tests exercise the real boot callback
// and controller mounts; existing per-family tests cover the input verdicts.
const armBlocks = [
  { id: 1500, cmds: [
    { op: 228, args: [...mgU16(1), ...mgU16(10), ...mgU32(1701)] },
    { op: 233, args: [...mgU32(10), ...mgU32(1702)] },
  ] },
  { id: 1701, cmds: [] },
  { id: 1702, cmds: [] },
];

function operands(op) {
  const first = op === 241 ? 1506 : op === 244 ? 9601 : 0;
  return op === 245
    ? [...mgU16(1), 13, 20, 41, 0xff, ...mgU16(1506), ...mgU16(1507)]
    : [...mgU32(first), ...mgU16(1506), ...mgU16(1507)];
}

async function geometry(boot, op) {
  const fetch = readMinigameBytes;
  const surface = boot.surface;
  switch (op) {
    case 239: return { lockpickGeometry: await rop5LockPickFormGeometry(fetch, boot.tables, surface) };
    case 240: return { router: createRoP5FormRouter({ forms: await rop5RouterForms(fetch), surface }) };
    case 241: return { montageGeometry: await rop5MontageFormGeometry(fetch, boot.tables, surface) };
    case 242: return { scratchGeometry: await rop5ScratchFormGeometry(fetch, surface) };
    case 243: return { keypadGeometry: await rop5MinigameFormGeometry(fetch, 40, surface) };
    case 244: return { rollGeometry: await rop5MinigameFormGeometry(fetch, 41, surface) };
    case 245: {
      const dial = await rop5DialFormGeometry(fetch, surface);
      return { dialCenter: () => dial };
    }
    default: throw new Error(`unexpected opcode ${op}`);
  }
}

for (const op of [239, 240, 241, 242, 243, 244, 245]) {
  const entry = rop5MinigameForOp(op);
  test(`S01/S03 integration: ${entry.game} freezes on suspend and preserves native timer return`, async () => {
    let clock = 1000;
    const args = operands(op);
    const { play, boot, art, sounds } = await minigameHost(op, args, async (b) => ({
      ...await geometry(b, op), extraBlocks: armBlocks, initialBlock: 1500,
      bankText: '9601', now: () => clock,
    }));
    const frame = (ms = 16) => { clock += ms; return play.frame(); };
    frame();
    const session = play.sessionOf();
    const lanes = () => {
      const timers = session.vmTimerState();
      return [timers.main, timers.lane2];
    };
    assert.deepEqual(lanes().map((t) => t.paused), [false, false]);
    frame(2000);
    assert.deepEqual(lanes().map((t) => t.remainingMs), [8000, 8000]);

    session.runEventScript(1505, true);
    let f = frame();
    await art.drain();
    f = frame(60000);
    assert.equal(f.refusal, null, 'shipped form and art mounted');
    assert.ok(f.waits.includes(entry.waitKind));
    assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
      [[false, true, 8000], [false, true, 8000]], 'event entry holds the scenario lanes');
    assert.ok(!play.status().events.some((e) => e.endsWith(':timer-expire')));

    const projection = () => {
      const v = play.sceneView();
      return JSON.stringify({ runner: v.runner, fx: v.fx, jigsow: play.jigsowOf?.() });
    };
    const before = projection();
    const soundCount = sounds.length;
    boot.suspend();
    const frozenTimers = session.vmTimerState();
    clock += 120000; // no hidden frame: notification must already have paused
    for (const phase of ['press', 'moved', 'release']) {
      const ignored = play.handleTouch({ kind: 'touch', phase, seq: 1, x: 500, y: 300 });
      assert.equal(ignored.reason, 'suspended');
      const held = play.frame([{ kind: 'touch', phase, seq: 2, x: 500, y: 300 }]);
      assert.equal(held.suspended, true);
      assert.equal(held.frames, f.frames);
    }
    assert.equal(projection(), before, 'controller state and paint do not advance while hidden');
    assert.equal(sounds.length, soundCount, 'hidden frames do not consume sounds');
    assert.deepEqual(session.vmTimerState(), frozenTimers);

    boot.resume();
    assert.deepEqual(lanes().map((t) => [t.durationMs, t.remainingMs, t.paused]),
      [[14000, 12000, false], [14000, 12000, false]], 'native +4000 grace then resume');
    boot.resume();
    assert.deepEqual(lanes().map((t) => t.durationMs), [14000, 14000], 'one lifecycle transition');
    f = frame(2000);
    assert.ok(f.waits.includes(entry.waitKind), 'resume does not release the game');
    assert.ok(lanes().every((t) => !t.on), 'an event-mode minigame does not enable timer processing');

    // Exercise S01's controller-to-VM terminal boundary, including a locked
    // band offset. Per-family tests independently prove the real verdict tap.
    session.loadDefOffset(1500, true);
    session[entry.verb](7);
    assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[true, 10000], [true, 10000]]);
    assert.equal(session.state().block, 1507, 'result adds the band despite the write lock');
    for (let i = 0; i < 40 && session.vmInGameState().mode !== 0; i += 1) f = frame();
    assert.equal(f.refusal, null);
    assert.equal(session.vmInGameState().mode, 0, `continuation returned to the field: ${JSON.stringify({ phase: f.phase, waits: f.waits, state: session.state() })}`);
    assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[false, 10000], [false, 10000]]);
    session.pauseAllTimers(true);
    frame();
    assert.ok(lanes().every((t) => t.paused), 'the consumed after-draw flag cannot resume twice');
  });

  test(`S01/S03 integration: ${entry.game} direct Run keeps field timers live across suspend`, async () => {
    let clock = 1000;
    const args = operands(op);
    const extraBlocks = armBlocks.map((block) => block.id === 1500
      ? { ...block, cmds: [...block.cmds, { op, args }] } : block);
    const { play, boot, art } = await minigameHost(op, args, async (b) => ({
      ...await geometry(b, op), extraBlocks, initialBlock: 1500,
      bankText: '9601', now: () => clock,
    }));
    const frame = (ms = 16) => { clock += ms; return play.frame(); };
    frame();
    await art.drain();
    let f = frame(2000);
    const session = play.sessionOf();
    const lanes = () => {
      const timers = session.vmTimerState();
      return [timers.main, timers.lane2];
    };
    assert.equal(f.refusal, null, 'shipped form and art mounted');
    assert.ok(f.waits.includes(entry.waitKind));
    assert.equal(session.vmInGameState().mode, 0);
    assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
      [[true, false, 8000], [true, false, 8000]], 'Run itself does not pause scenario timers');

    boot.suspend();
    assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[true, 8000], [true, 8000]]);
    clock += 120000;
    assert.equal(play.frame().suspended, true);
    boot.resume();
    assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
      [[true, false, 12000], [true, false, 12000]], 'hidden time excluded and +4000 grace applied');
    f = frame(2000);
    assert.equal(f.refusal, null);
    assert.ok(f.waits.includes(entry.waitKind), 'resuming still holds the minigame park');
    assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
      [[true, false, 10000], [true, false, 10000]], 'field countdown continues after resume');
  });
}
