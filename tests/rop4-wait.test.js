/** GAME-PACK 4 (RoP4) wait-contract tests: op97's palette-tone park and the hub tail.
 *
 * Reverses RoP4's per-pack wait contract for the `+0x764` cell (measured from
 * `libroomofprey4.arm32` — never ported from RoP2/RoP3):
 *
 * - SET: op97's slot `@0x88070` (op 97 = 82+15 in `SetScreenEffect @0x87fec`'s
 *   `sub r6,#0x52 / cmp #0x15` table) calls `EventMgr::SetPTone @0x7de60`,
 *   whose non-skip arm `@0x7deb4` writes `+0x764 := 1` (busy), `+0x768 := 1`
 *   (mode) and `+0x765 := s8(token byte 7)` (countdown; forced to 2 when s8
 *   token byte 5 > 100). Case `@0x8b2fc` yields the skip flag. Table pins
 *   (verified by raw word reads this pass): onFunction DEFAULT `@0x8ae10` ->
 *   `0x8b000`, case 97 `@0x8af98` -> `0x8b2fc`, SetScreenEffect slot 15
 *   `@0x88054` -> `@0x88070`.
 * - PARK: `TickMovie @0x86f10` (case 97 pinned) holds while `+0x764 != 0`;
 *   its hold tail `@0x86e68` pumps `EventMgr::ProcEvt @0x7e0e0` once per
 *   frame and returns HOLD.
 * - ADVANCE: ProcEvt's mode-1 arm (`@0x7e2b0` -> `@0x7e42c`) decrements
 *   `+0x765` once per pump (clearers `@0x7e2f0/@0x7e2ec` via `@0x7e2c4`);
 *   the ONLY other `+0x764` writers are the sibling tone setters
 *   (`SetSTone @0x7e018`, `SetMosaic @0x7e770/@0x7e7c4`,
 *   `ChangeSTone @0x7e0a0`, `ChangePTone @0x7df64`), the ctors, and ProcEvt
 *   itself — none on the hub path. The ramp cells (`+0x760/+0x75e/+0x766/
 *   +0x767`, rate `@0xe09dc`) are presentation-side: no park/release
 *   decision reads them, so the port does not step them.
 * - RELEASE: once ProcEvt reads `+0x765 <= 0` it clears `+0x764/+0x768`
 *   (TickMovie still HOLDs that frame); the NEXT TickMovie sees
 *   `+0x764 == 0` and releases via `@0x86d30`. Parked ticks = countdown + 1
 *   with the release observed on the following tick. Skipping releases on
 *   the next tick (`MovieSkip` case 97 -> `@0x869f4` returns nonzero,
 *   pinned); the dispatch-time skip arm `@0x7de7c` sets no busy byte.
 * - op35's tail event-goto (same file): case `@0x8b7fc` yields r5 = 0 and
 *   `TickEvent`'s latch-`0x23` arm (`@0x893F0-41C`, driven per-frame by
 *   `PreRender @0x8a958`) dispatches `CheckAndDoEvent(0xFF, s8(operand))`
 *   on the next frame. All 311 corpus sites are chunk-final tail-gotos
 *   (operands 1..34); the `TickMovie` case-35 `@0x86d88` hold fires only
 *   for operand 0xFF (zero corpus sites — the native-only arm is kept
 *   exactly there).
 *
 * How this differs from the sibling contracts: RoP2 parks slot 26 on
 * `_eventManager[0x4b4]` until `EventMgr_freeStaff @0x3b844` clears it
 * (staff-teardown release); RoP3 parks slot 30 on `0x5c9` cleared at
 * `@0x46120` (launch-table release). RoP4 parks the LATCHED OPCODE's tone
 * cell `+0x764`, cleared by the PER-FRAME ProcEvt countdown pump — a timed
 * fade, not a teardown flag. The latch/skip/frame/gameover cells
 * (+0xc8/+0x7c5/+0xc4/+0x141) are shared machinery, not the contract.
 *
 * The hub drive (scene 163 F0, plan in fixtures/rop4-wait/hub163-f0.json)
 * runs entry to completion: every tone releases on its exact tick, the
 * gated neighbours (33/89/91/101/112 + already-run 76/77/109) execute, and
 * the entry ends at op35's tail-dispatch (operand 24) with the queue
 * drained — the next tick dispatches cond-24 through the shared dynamic
 * helper (keyword 0 unset -> F28, which runs through its op114 keyword
 * latches to the trailing op81 showTitle since greedy2 landed the writer).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_WAIT_SLOTS,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { getSwitchEvent } from '../src/game/state.js';
import { getMenuFlags4, getSwitchKeyword4 } from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const hubPlanFile = fileURLToPath(new URL('./fixtures/rop4-wait/hub163-f0.json', import.meta.url));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 wait contract: route addresses + slot constants are pinned', () => {
  // Native case bodies (onFunction @0x8add8 table, verified by raw reads):
  // 33 -> @0x8b84c, 35 -> @0x8b7fc, 89/97/101 -> @0x8b2fc, 91 -> @0x8b46c,
  // 112 -> @0x8b4c8, 59 -> @0x8b028, 60 -> @0x8b3c0, 25 -> @0x8b214.
  // TickMovie @0x86ac8 table: 97 -> @0x86f10 (tone hold),
  // 35 -> @0x86d88 (unconditional hold), 33/76/77/109/112 -> DEFAULT
  // @0x86d30 (one-frame release), 89/91/101 -> @0x87194 (Camera::IsEffOn),
  // 60 -> @0x86e2c (battle hold while +0x320 <= 1), 59 -> @0x86fa0
  // (transient {4,5} window), 25 -> @0x870d0 (hold while +0xf7 != 0,
  // collapsed: the clearer is Draw-side only), 43 -> @0x8b65c (credits:
  // StopSkip + LoadStaff), 95 -> @0x8b2fc (screen tail, shared case).
  // TickMovie holds: 43 -> @0x870b0 (staff busy +0x77c), 95 -> @0x86e4c
  // (tone busy + gate +0x776).
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(33), 0x8b84c);
  assert.equal(at(35), 0x8b7fc);
  assert.equal(at(89), 0x8b2fc);
  assert.equal(at(91), 0x8b46c);
  assert.equal(at(95), 0x8b2fc);
  assert.equal(at(97), 0x8b2fc);
  assert.equal(at(101), 0x8b2fc);
  assert.equal(at(112), 0x8b4c8);
  assert.equal(at(25), 0x8b214);
  assert.equal(at(43), 0x8b65c);
  assert.equal(at(59), 0x8b028);
  assert.equal(at(60), 0x8b3c0);
  for (const op of [25, 33, 35, 43, 59, 60, 89, 91, 95, 97, 101, 112]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run');
  }
  assert.deepEqual({ ...ROP4_WAIT_SLOTS }, {
    latch: 0xc8,
    skip: 0x7c5,
    frameCounter: 0xc4,
    gameOverBusy: 0x141,
    toneBusy: 0x764,
    toneCounter: 0x765,
    toneMode: 0x768,
    showTitleBusy: 0x18c,
    battleBusy: 0x320,
    staffBusy: 0x77c,
    screenGate: 0x776,
  });
});

test('rop4 op97 unit: parks tone with the audited cells, releases on tick 3 for countdown 1', () => {
  // F0 = op97[flag 1, target 100, countdown 1] + inert op17.
  const session = freshSession([synthMap(700, '61010000000064000111')]);
  const snap = session.loadMap(700);
  assert.equal(snap.wait, 'tone');
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.game.toneMode4, 1);
  assert.equal(session.game.toneLeft4, 1);
  const fx = session.effects.find((e) => e.type === 'paletteTone');
  assert.deepEqual([fx.flag, fx.target, fx.countdown, fx.via], [true, 100, 1, 'SetPTone']);
  // Tick 1: ProcEvt @0x7e42c decrements 1 -> 0; TickMovie @0x86e68 HOLDs.
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneLeft4, 0);
  assert.equal(session.game.toneBusy4, 1);
  // Tick 2: countdown reads <= 0 -> ProcEvt clears busy/mode (@0x7e2c4);
  // the clear is the TRANSITION (sampled here), TickMovie still HOLDs.
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.game.toneMode4, 0);
  // Tick 3: @0x86f10 sees +0x764 == 0 -> RELEASE via @0x86d30; the inert
  // op runs and the queue drains to idle.
  const idle = session.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: countdown 0 releases on tick 2; countdown 10 on tick 12', () => {
  const zero = freshSession([synthMap(701, '61000000000064000011')]);
  assert.equal(zero.loadMap(701).wait, 'tone');
  assert.equal(zero.game.toneLeft4, 0);
  assert.equal(zero.tick().wait, 'tone');
  assert.equal(zero.game.toneBusy4, 0);
  assert.equal(zero.tick().wait, null);
  // Hub-163 bytes (flag 0, countdown 10): parked ticks = 10 + 1 = 11,
  // release observed on the 12th tick.
  const ten = freshSession([synthMap(702, '61000000000064000a11')]);
  assert.equal(ten.loadMap(702).wait, 'tone');
  for (let i = 0; i < 11; i += 1) {
    assert.equal(ten.tick().wait, 'tone', `tick ${i + 1} stays parked`);
  }
  assert.equal(ten.game.toneBusy4, 0);
  const idle = ten.tick();
  assert.equal(idle.wait, null);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: skip at dispatch continues; mid-park skip releases', () => {
  // Skip never survives a map load (enterMap clears it, base vm.js), so the
  // dispatch-time skip arm is driven through an event dispatch: C0 idles,
  // C1 runs the tone op. Native skip arm @0x7de7c sets no busy byte.
  const skipMap = {
    id: 704,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '610100000000640001' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const skipFirst = freshSession([skipMap]);
  assert.equal(skipFirst.loadMap(704).wait, null);
  skipFirst.setSkipEvent(true);
  assert.equal(skipFirst.dispatchEvent(255, 1), true);
  assert.equal(skipFirst.snapshot().wait, null);
  assert.equal(skipFirst.game.toneBusy4, 0);
  assert.equal(skipFirst.effects.find((e) => e.type === 'paletteTone').via, 'skip');
  assert.equal(skipFirst.snapshot().status, 'done');
  // Mid-park skip: MovieSkip case 97 -> @0x869f4 releases on the next tick.
  const parked = freshSession([synthMap(705, '61000000000064000a11')]);
  assert.equal(parked.loadMap(705).wait, 'tone');
  parked.tick();
  assert.equal(parked.game.toneBusy4, 1);
  parked.setSkipEvent(true);
  const idle = parked.tick();
  assert.equal(idle.wait, null);
  assert.equal(parked.game.toneBusy4, 0);
  assert.equal(idle.status, 'done');
});

test('rop4 op97 unit: target above 100 forces the countdown to 2 (native-only arm)', () => {
  // Zero corpus sites arm target 100 (645/645), so this synthetic op
  // (target 101, countdown byte 40) covers the `cmp r3,#0x64; movgt`
  // override `@0x7deb4-c8` alone.
  const session = freshSession([synthMap(706, '61000000000065002811')]);
  assert.equal(session.loadMap(706).wait, 'tone');
  assert.equal(session.game.toneLeft4, 2);
  session.tick();
  session.tick();
  assert.equal(session.game.toneLeft4, 0);
  assert.equal(session.game.toneBusy4, 1);
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.tick().wait, null);
});

test('rop4 op33 unit: kinds 0-3 bank the menu triple, then yield one frame', () => {
  const expected = { 0: [1, 1, 1], 1: [0, 1, 1], 2: [0, 1, 0], 3: [0, 0, 0] };
  for (const [byte, triple] of Object.entries(expected)) {
    const session = freshSession([synthMap(710 + Number(byte), `210${byte}`)]);
    assert.equal(session.loadMap(710 + Number(byte)).wait, 'yield');
    assert.deepEqual(getMenuFlags4(session.game), triple.map(Number));
    const fx = session.effects.find((e) => e.type === 'menuFlags');
    assert.deepEqual([fx.kind, fx.wrote], [Number(byte), true]);
    assert.equal(session.tick().wait, null);
  }
  // Kind > 3 (@0x8b174: no write, same yield) — native-only, zero corpus
  // sites (domain is exactly {0,1,2,3} over 149 sites).
  const other = freshSession([synthMap(720, '2104')]);
  assert.equal(other.loadMap(720).wait, 'yield');
  assert.deepEqual(getMenuFlags4(other.game), [0, 0, 0]);
  assert.equal(other.effects.find((e) => e.type === 'menuFlags').wrote, false);
  assert.equal(other.tick().wait, null);
});

test('rop4 op35 unit: tail-dispatches the operand event; 0xFF keeps the hold', () => {
  // F0 = op35[1]; C1 = func ref 1; F1 = op80 -> 7 (LE bytes, exact EOF).
  // The case yields unconditionally and the TickEvent latch-0x23 arm fires
  // on the next tick through the shared dynamic helper.
  const dispatchMap = {
    id: 730,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '2301' }, { id: 1, hex: '500700' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const session = freshSession([dispatchMap]);
  const snap = session.loadMap(730);
  assert.equal(snap.wait, 'yield');
  assert.equal(session.rop4PendingGoto, 1);
  const fx = session.effects.find((e) => e.type === 'eventGoto');
  assert.deepEqual([fx.eventId, fx.trigger, fx.opcode], [1, 255, 35]);
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.pendingMapId, 7);
  assert.equal(session.snapshot().wait, 'yield');
  // A dispatch miss (no chunk 24 here) is the native silent no-op: the
  // eventGoto is recorded, the yield releases, nothing enqueues.
  const missMap = {
    id: 731,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '2318' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
  const missy = freshSession([missMap]);
  assert.equal(missy.loadMap(731).wait, null);
  missy.setSkipEvent(true);
  assert.equal(missy.dispatchEvent(255, 1), true);
  assert.equal(missy.snapshot().wait, 'yield');
  assert.deepEqual(
    [missy.effects.find((e) => e.type === 'eventGoto').eventId, missy.rop4PendingGoto],
    [24, 24],
  );
  assert.equal(missy.tick().wait, null);
  assert.deepEqual(missy.snapshot().queue, []);
  assert.equal(missy.snapshot().status, 'done');
  // Operand 0xFF keeps the native hold arm exactly (zero corpus sites):
  // ticks stay parked, skipping takes the MovieSkip-35 release path.
  const hold = freshSession([synthMap(732, '23ff')]);
  assert.equal(hold.loadMap(732).wait, 'hold');
  assert.ok(hold.effects.some((e) => e.type === 'reservedHold'));
  for (let i = 0; i < 5; i += 1) {
    const parked = hold.tick();
    assert.equal(parked.wait, 'hold');
    assert.deepEqual(parked.queue, [{ id: 0, pc: 1, length: 1 }]);
  }
  hold.setSkipEvent(true);
  const idle = hold.tick();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 camera effects: op89 both cover arms, op91 fade + stopSkip, op101 shake', () => {
  // H1 `camera-effect-ops-collapse`: every park below is the TickMovie
  // @0x87194 IsEffOn hold pumped ONCE per frame (hold arm `bl @0xa85d8
  // @0x871c4`; the `b @0xa85d8 @0x9688c` tail is GameFrame::Process state 3
  // only, an event is state 2 — CheckAndDoEvent @0x88f08 SetGFState(2)),
  // released on the next TickMovie entry after SetCameraEffOff @0xa7114.
  // Per-frame (state, IsEffOn, count) timelines proven against the real
  // Camera::ProcCamera under unicorn (tests/rop4-parity-vm.test.js camera
  // vectors): op89[1,1,1] [5,1,1] [5,1,0] [0,0,255] release on frame 3;
  // op89[0,3,5] ends on frame 7; op91[0,0,1] ends on frame 2; op101[5] frame 7.
  const out = freshSession([synthMap(740, '59010101')]);
  out.game.cameraFx4.coverFrame = 7; // [P4-C28] a stale frame byte of the wipe slot
  assert.equal(out.loadMap(740).wait, 'camera', 'op89(1,1,1) arms SetEffCoverOut state 5');
  // [P4-C28] SP_LoadSpriteRes(+0x28, 0x5f8, 0x5d4) @0xa7e68 on an empty slot: SP_LoadSprite's tail zeroes [cam+0x68] (@0xcad28)
  assert.deepEqual([out.game.cameraFx4.coverLoaded, out.game.cameraFx4.coverFrame], [1, 0]);
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.count, out.game.cameraFx4.kind, out.game.cameraFx4.effOn],
    [5, 1, 1, 1], '@0xa7e70-74 + the shared envelope tail @0xa7e84-8c');
  out.tick(); // frame 1: pump 1 -> 0, still armed
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.effOn, out.game.cameraFx4.count], [5, 1, 0]);
  out.tick(); // frame 2: the terminus lands: covered := 1
  assert.deepEqual([out.game.cameraFx4.state, out.game.cameraFx4.effOn, out.game.cameraFx4.covered], [0, 0, 1]);
  assert.equal(out.game.cameraFx4.coverLoaded, 0, '[P4-C28] the terminus frees the slot: SP_FreeAll(cam+0x28) @0xa89b0');
  assert.equal(out.tick().wait, null, 'release frame 3');
  assert.deepEqual(
    out.effects.find((e) => e.type === 'screenEffect'),
    { type: 'screenEffect', mapId: 740, opcode: 89, operands: [1, 1, 1], cover: 'out', via: 'SetEffCoverOut' },
  );
  const inn = freshSession([synthMap(741, '59000305')]);
  assert.equal(inn.loadMap(741).wait, 'camera', 'op89(0,3,5) arms SetEffCoverIn state 6');
  assert.deepEqual([inn.game.cameraFx4.state, inn.game.cameraFx4.count, inn.game.cameraFx4.kind, inn.game.cameraFx4.effOn],
    [6, 5, 3, 1], '@0xa7dc0-cc: state 6, [+0xbc] := t2, [+0xc0] := t1, [+0xc1] := 1');
  let frames = 0;
  while (inn.snapshot().wait === 'camera' && frames < 8) { inn.tick(); frames += 1; }
  assert.equal(frames, 7, 'countdown 5: one pump per frame (6 pumps) + release = native frame 7');
  assert.equal(inn.game.cameraFx4.covered, 0, 'state-6 terminus CLEARS covered @0xa897c-90');
  assert.equal(inn.snapshot().wait, null);
  // op91 consumes the skip flag up front (@0x8b46c ldrb/strbne = StopSkip)
  // BEFORE the callee reads it (@0xa7644) — so the setter's skip arm is dead
  // for this caller and the fade ARMS even when skipping (H1 re-read).
  const fade = freshSession([synthMap(742, '5b000001')]);
  fade.setSkipEvent(true);
  assert.equal(fade.loadMap(742).wait, 'camera', 'StopSkip ate the flag first: the fade arms anyway');
  assert.equal(fade.snapshot().skipping, false);
  assert.deepEqual([fade.game.cameraFx4.state, fade.game.cameraFx4.fadePct, fade.game.cameraFx4.fadeRate],
    [13, 1, 100], 'out: [+0xe8] := 1, rate := 100/1 @0xa76a0');
  fade.tick(); // entry pump: 1 + 100 = 101 > 99 -> snap 100, rate 0, terminus latches fadeDark @0xa8af0-00
  assert.deepEqual([fade.game.cameraFx4.fadeDark, fade.game.cameraFx4.effOn], [0, 0], 'dir==0 latches fadeDark 0');
  assert.equal(fade.tick().wait, null, 'release frame');
  const shake = freshSession([synthMap(743, '6505')]);
  assert.equal(shake.loadMap(743).wait, 'camera', 'op101 arms SetEffShake state 4');
  assert.deepEqual([shake.game.cameraFx4.state, shake.game.cameraFx4.count, shake.game.cameraFx4.effOn], [4, 5, 1]);
  shake.rng4 = (lo, hi) => lo; // deterministic: UM_Rand(-5,5)'s floor
  shake.tick();
  assert.equal(shake.game.cameraFx4.shakeX, 0xff - 5 + 1, 'state 4 draws a fresh rand each pump (@0xa8930-48)');
  let sf = 0;
  while (shake.snapshot().wait === 'camera' && sf < 8) { shake.tick(); sf += 1; }
  assert.equal(shake.game.cameraFx4.shakeX, 0, 'terminus snaps the offsets to 0 @0xa8788-9c');
  assert.equal(shake.snapshot().wait, null);
});

test('rop4 op112 unit: event bit latches; -1 skips; above-guard and negative halt', () => {
  const session = freshSession([synthMap(750, '70a50001')]);
  assert.equal(session.loadMap(750).wait, null);
  assert.equal(getSwitchEvent(session.game, 165), 1);
  const fx = session.effects.find((e) => e.type === 'eventSwitch');
  assert.deepEqual([fx.id, fx.value, fx.wrote, fx.via], [165, 1, true, 'SetSwitch70']);
  // s16 -1 takes the @0x87d30 early return: no write, still CONTINUEs.
  // Zero corpus sites (ids run 16..1229), so synthetic-only.
  const skip = freshSession([synthMap(751, '70ffff00')]);
  assert.equal(skip.loadMap(751).wait, null);
  assert.equal(skip.effects.find((e) => e.type === 'eventSwitch').wrote, false);
  // Above the @0x90434 <= 0x513 guard: the native silent drop halts loudly.
  const drop = freshSession([synthMap(752, '70140501')]); // s16(0x14,0x05) = 1300
  assert.throws(() => drop.loadMap(752), /op112 event id 1300 above the native/);
  // Negative ids (other than -1) would floor-map natively: halt, no write.
  const neg = freshSession([synthMap(753, '70feff01')]); // 0xfffe = -2
  assert.throws(() => neg.loadMap(753), /op112 event id -2 is negative/);
});

test('rop4 hub plan: F0 decodes byte-exact to the fixture', () => {
  const scenario = loadScenario();
  const plan = JSON.parse(fs.readFileSync(hubPlanFile, 'utf8'));
  const hex = scenario.byScene.get(163).functions.chunks[0].hex;
  const live = decodeRoP4Function(hex, { mapId: 163, chunkId: 0 }).map((i) => ({
    off: i.offset, op: i.opcode, ops: Array.from(i.operands),
  }));
  assert.deepEqual(live, plan.ops.map(({ off, op, ops }) => ({ off, op, ops })));
});

test('rop4 hub drive: 0 -> 48 -> 163, entry completes at the op35[24] tail', () => {
  const scenario = loadScenario();
  const session = freshSession([
    sceneMap(scenario.byScene.get(0)),
    sceneMap(scenario.byScene.get(48)),
    sceneMap(scenario.byScene.get(163)),
  ]);
  session.game.buyItems = [0, 1];
  session.loadMap(0);
  assert.equal(session.mapId, 0);
  session.tick();
  assert.equal(session.mapId, 48);
  session.tick();
  assert.equal(session.mapId, 163);
  assert.equal(session.pendingMapId, null);
  // Drive the entry: dialogue needs the host advance, the camera effects
  // tick through their parks. The terminus is op35[24] (F0 pc 37/37): an
  // eventGoto recorded, a one-frame yield parked, the dispatch pending for
  // the next tick.
  let ticks = 0;
  let dialogues = 0;
  for (let i = 0; i < 500 && session.rop4PendingGoto !== 24; i += 1) {
    if (session.snapshot().wait === 'dialogue') {
      session.advanceDialogue();
      dialogues += 1;
    } else {
      session.tick();
      ticks += 1;
    }
  }
  // Per-segment loop ticks (arming tick counted once, in its own segment):
  // 6 (op110 yield + delay 5) + 3 (tone C=1) + 2 (op77 yields) +
  // 12 (tone C=10) + 60 (delay 60) + 12 (tone C=10) + 1 (op76) +
  // 3 (tone C=1) + 10 (delay 10) + 10 (delay 10) + 1 (op33) + 10 (delay 10)
  // = 130 to the cover head, then the H1 `camera-effect-ops-collapse`
  // parks (TickMovie @0x87194 pumps IsEffOn ONCE per parked frame — the hold
  // arm @0x871c4; the @0x9688c tail is GameFrame::Process state 3 only — and
  // releases on the NEXT entry after SetCameraEffOff): 3 (op89 out, count 1)
  // + 2 (op91 out, one pump walks 1+100 past the >99 snap) + 7 (op89 in,
  // count 5) + 5 (delay) + 7 (op101, count 5) + 5 (delay) + 5 (delay) +
  // 7 (op91 in, five pumps + terminus + release) + 6 (op91 out) = 47; 4
  // dialogue advances (op66/op73/op66/op73). The op schedule of this very
  // chunk (op89@0 op91@3 op89@5 op16@12 op101@17 op16@24 op109@29, op91@37
  // op91@45 around the dialogues) is the real EventMgr's (unicorn).
  assert.equal(ticks, 177);
  assert.equal(dialogues, 4);
  const snap = session.snapshot();
  assert.equal(session.mapId, 163);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 37, length: 37 }]);
  assert.equal(snap.status, 'waiting');
  assert.equal(session.rop4PendingGoto, 24);
  // Banks the entry wrote: hero 1 (+ InitUseChar mirror), char-switch 1,
  // menu triple [1,1,1] (op33 kind 0), event 165 (op112 [a5,0,1]).
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.deepEqual(getMenuFlags4(session.game), [1, 1, 1]);
  assert.equal(getSwitchEvent(session.game, 165), 1);
  // Tone cells are clear (all four fades released through ProcEvt).
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.game.toneMode4, 0);
  // Effects in script order: the four palette tones carry countdowns
  // 1/10/10/1, the bgm head is stop-then-play-6, sounds are 32/7/16/20.
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'paletteTone').map((e) => e.countdown),
    [1, 10, 10, 1],
  );
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'bgm').map((e) => e.mode),
    ['stop', 'play'],
  );
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'sound').map((e) => e.soundId - 0x652),
    [32, 7, 16, 20],
  );
  const last = session.effects[session.effects.length - 1];
  assert.deepEqual([last.type, last.opcode, last.eventId, last.trigger], ['eventGoto', 35, 24, 255]);
  // The next tick dispatches cond-24 through the shared helper. Keyword 0
  // is unset, so C24 takes the else arm (F28: op109[0] sound + op74
  // dialogue park — NOT F2's lone showTitle).
  session.tick();
  assert.equal(session.error, null);
  assert.equal(session.snapshot().wait, 'dialogue');
  assert.equal(session.dialogue.textId, 62);
  assert.ok(session.effects.some((e) => e.type === 'sound' && e.soundId === 0x652));
  assert.ok(!session.effects.some((e) => e.type === 'showTitle'));
  // F28's writer wall fell with greedy2: the four op114 [0,id,1] keyword
  // latches (SetSwitch number 0x72, arm @0x87d7c) run with one-frame
  // yields, then op112 latches event 166 and the trailing op81 parks the
  // title card. No halt anywhere on the drive.
  let guard = 0;
  while (session.error === null && guard++ < 300) {
    const w = session.snapshot().wait;
    if (w === null || w === 'showTitle') break;
    if (w === 'dialogue') session.advanceDialogue();
    else if (w === 'itemPopup') session.dismissItemPopup();
    else session.tick();
  }
  assert.equal(session.error, null, 'entry + F28 drive never halts');
  for (const id of [0, 1, 2, 3]) {
    assert.equal(getSwitchKeyword4(session.game, id), 1, `F28 latches keyword ${id}`);
  }
  assert.equal(getSwitchEvent(session.game, 166), 1, 'F28 op112 latches event 166');
  assert.equal(session.snapshot().wait, 'showTitle', 'F28 reaches its trailing op81');
  assert.ok(session.effects.some((e) => e.type === 'showTitle'));
});

test('rop4 hub exit: the only onward hop needs events the entry never sets', () => {
  // Scene 163's sole op80 lives in F25 (-> 176); C25 guards it behind
  // cond-3 (167,170,169) + (168,-1,-1). The entry sets event 165 only, so
  // no hop past 163 can fire from the entry — the trigger wiring belongs
  // to the sibling's events4.js (untouched here). The entry now ends at
  // the op35[24] tail-dispatch (not a hold), so the drive loop terminates
  // on the pending goto instead.
  const scenario = loadScenario();
  const record = scenario.byScene.get(163);
  const s16 = (lo, hi) => {
    const word = (lo & 0xff) | ((hi & 0xff) << 8);
    return word > 32767 ? word - 65536 : word;
  };
  const hops = [];
  for (const chunk of record.functions.chunks) {
    for (const item of decodeRoP4Function(chunk.hex, {})) {
      if (item.opcode === 80) hops.push({ chunk: chunk.id, target: s16(item.operands[0], item.operands[1]) });
    }
  }
  assert.deepEqual(hops, [{ chunk: 25, target: 176 }]);
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  session.loadMap(163);
  let guard = 0;
  while (session.rop4PendingGoto !== 24 && guard++ < 1000) {
    if (session.snapshot().wait === 'dialogue') session.advanceDialogue();
    else session.tick();
  }
  assert.equal(session.rop4PendingGoto, 24);
  for (const id of [167, 168, 169, 170]) {
    assert.equal(getSwitchEvent(session.game, id), 0);
  }
});
