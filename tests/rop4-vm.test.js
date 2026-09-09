/** GAME-PACK 4 (RoP4) VM tests: the 121-op route table + wave-2 dispatch.
 *
 * Proves the pack-scoped RoP4 execution layer WITHOUT touching games 1/2/3,
 * vm.js, the registry, or the committed RoP4 decoders:
 *  - the 121-entry route table is complete (every opcode carries its native
 *    `EventMgr::onFunction @0x8add8` case address; widths match the frozen
 *    geometry; 96 ops run, 25 fail closed with the case address named).
 *  - the condition evaluator covers 15 of the 19 codes over real shapes
 *    (cond-3 triple fingerprinted `(22,-1,-1)` from the corpus); the rest —
 *    including zero-site codes 12/13/16/17 — halt with their
 *    `EventMgr::onCondition @0x8ba6c` case address named (cond 1,
 *    charSwitchEq, runs despite zero sites: it is op110's read-back path,
 *    covered synthetically in rop4-switch.test.js).
 *  - DRIVEN OVER REAL SCENE-0 DATA: the Band-B opening entry (C0, a cond-0
 *    `getBuyItem` branch) dispatches F0 (op90 fire-and-forget + op80 scene
 *    transition arming pendingMapId 163), parks on the exact one-frame
 *    `yield` wait (TickMovie DEFAULT @0x86d30 releases it), and the tick
 *    consumes the transition (arrival halts on the unloaded destination);
 *    a first event
 *    (C1 -> F2, the inert op17) dispatches and drains; the C6 multi-func
 *    dispatch runs the new audio head (op109) then fails closed naming the
 *    next unimplemented op (op114 @0x8b3fc, SetSwitch family).
 *  - DRIVEN OVER REAL SCENE-163 (HUB) DATA: the entry (C0 -> F0) runs op90
 *    + op108[stop] + op28[hero 1] + op110[0,1,1] (char-switch 1 := 1),
 *    yields one frame, releases into op16[5]'s delay, then parks op97's
 *    palette tone (SetPTone @0x7de60, +0x764 busy) with the audited cells
 *    and releases on its exact tick into the op77 yields — the full F0
 *    drive to the op35 hold lives in rop4-wait.test.js.
 *  - DRIVEN OVER REAL SCENE-149 DATA: C8 (event 146) runs F5 end to end
 *    (op109 + op1 + op91[FadeInOut] + op16[5] + op80[79]) and arms the hop
 *    to scene 79.
 *  - DRIVEN OVER REAL SCENE-64 DATA: the entry (C0 -> F0, a lone op73
 *    dialogue) parks on the `dialogue` wait with the scene bank's string 0
 *    decoded byte-exact (NUL-terminated CP949, independently re-decoded from
 *    the served hex); tick stays parked; advanceDialogue releases to idle.
 *  - the text/dialogue family (SetTextScript @0x89ec8, case @0x8b04c):
 *    per-op string-id operands fingerprinted from the guest + corpus
  *    adjacency, non-display members (op75 icon, op79 params) yield one frame
  *    per their TickMovie DEFAULT routing, and the zero-site non-text
  *    members of 55-79 (62/70) stay fail-closed with their case address
  *    named (cutin-counter 64 and face-release 68 run since the
  *    lastmile/tier2 landings; battle 59/60 run since the battle86 landing,
  *    covered in rop4-battle.test.js).
 * No invented scenes for the driven paths; everything else is synthetic
 * minimal banks for single-op/single-cond units (unit string banks reuse the
 * real scene-64 served bytes).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  ROP4_FUNCTION_ROUTES,
  ROP4_WAIT_SLOTS,
  assertRoP4RouteWidths,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';
import { getSwitchEnd, setSwitchEndOn } from '../src/game/profile.js';
import { setSwitchEvent } from '../src/game/state.js';
import { ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

/** Real Band-B scene as a session map record (image 0 = default dims). */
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

/** Synthetic single-chunk map for isolated op/cond units. */
function synthMap(id, funcHex, condHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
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

function scene0Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(0))]) };
}

function scene64Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(64))]) };
}

/** Synthetic single-op map reusing the REAL scene-64 string bank bytes. */
function textUnitMap(id, funcHex) {
  const scenario = loadRoP4Scenario(loadFixture());
  const bank = scenario.byScene.get(64).strings;
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: bank,
  };
}

/**
 * Byte-exact bank proof: the entry MUST be NUL-terminated CP949 with no
 * interior NUL (neither the catalog `[u8 len]` framing nor UTF-16BE), decoded
 * here independently from the served hex — never inherited from entry.text.
 */
function decodeBankEntryExact(entry) {
  const bytes = Uint8Array.from(Buffer.from(entry.hex, 'hex'));
  const nul = bytes.indexOf(0);
  assert.equal(nul, bytes.length - 1, `string ${entry.id}: NUL-terminated, no interior NUL`);
  const decoded = new TextDecoder('euc-kr', { fatal: true }).decode(bytes.subarray(0, nul));
  assert.equal(decoded, entry.text, `string ${entry.id}: served text is the strict CP949 decode`);
  return decoded;
}

test('rop4 route table: 121 ops, widths match, 106 run, rest fail closed by address', () => {
  assert.equal(ROP4_FUNCTION_ROUTES.length, 121);
  assert.equal(assertRoP4RouteWidths(FUNCTION_WIDTHS_ROP4), true);
  // Spot-check native case addresses from the @0x8add8 jump-table extraction.
  const at = (op) => ROP4_FUNCTION_ROUTES[op].addr;
  assert.equal(at(17), 0x8b020); // inert continue
  assert.equal(at(26), 0x8b1fc); // gameOverArgless
  assert.equal(at(90), 0x8b2e4); // screen-effect fire-and-forget
  assert.equal(at(108), 0x8b594); // SetParam1 family (BGM stop/play)
  assert.equal(at(109), 0x8b594); // SetParam1 family (effect sound)
  assert.equal(at(28), 0x8b4f8); // SetHeroChar
  assert.equal(at(7), 0x8b594); // SetParam1 family (flash light)
  assert.equal(at(80), 0x8b32c); // s16 store + yield
  assert.equal(at(111), 0x8b770); // SetSwitch family (endingUnlock routing)
  assert.equal(at(33), 0x8b84c); // menu-flag triple + yield
  assert.equal(at(35), 0x8b7fc); // reserved no-op + unconditional yield
  assert.equal(at(88), 0x8b2e4); // SetScreenEffect family (map reverse, fire-and-forget)
  assert.equal(at(89), 0x8b2fc); // SetScreenEffect family (cover in/out)
  assert.equal(at(91), 0x8b46c); // SetScreenEffect-91 (fade in/out)
  assert.equal(at(92), 0x8b2fc); // SetScreenEffect family (flash)
  assert.equal(at(94), 0x8b2fc); // SetScreenEffect family (k=12 UI-flag effect, one-frame yield)
  assert.equal(at(102), 0x8b2fc); // SetScreenEffect family (k=20 camera effect, IsEffOn collapse)
  assert.equal(at(97), 0x8b2fc); // SetScreenEffect family (palette tone)
  assert.equal(at(95), 0x8b2fc); // SetScreenEffect family (screen tail k=13)
  assert.equal(at(101), 0x8b2fc); // SetScreenEffect family (shake)
  assert.equal(at(112), 0x8b4c8); // SetSwitch family (event-bit routing)
  assert.equal(at(73), 0x8b04c); // SetTextScript family (dialogue)
  assert.equal(at(74), 0x8b04c); // SetTextScript family (popup dialogue)
  assert.equal(at(75), 0x8b04c); // SetTextScript case, icon (no display)
  assert.equal(at(79), 0x8b04c); // SetTextScript case, line params (no display)
  assert.equal(at(59), 0x8b028); // BattleEnd (NOT text)
  assert.equal(at(60), 0x8b3c0); // BattleStart (NOT text)
  assert.equal(at(68), 0x8b3b0); // face release (NOT text)
  assert.equal(at(65), 0x8b27c); // counted wait (NOT text)
  assert.equal(at(19), 0x8b15c); // SetEffectImage family (sprite-slot patch)
  assert.equal(at(21), 0x8b15c); // SetEffectImage family (double sprite load)
  assert.equal(at(49), 0x8b0b4); // InsertItem direct (Item::Store + CONTINUE, no popup)
  assert.equal(at(22), 0x8b1a8); // camera work
  assert.equal(at(23), 0x8b17c); // ChangeFrame slot 2 + yield
  assert.equal(at(24), 0x8b238); // ChangeEventCostume + yield
  assert.equal(at(82), 0x8b2fc); // SetScreenEffect family (blind, IsEffOn collapse)
  assert.equal(at(37), 0x8b788); // bit-flag store + continue
  assert.equal(at(116), 0x8b770); // SetSwitch family (param write)
  assert.equal(at(117), 0x8b3fc); // SetSwitch family (profile-bit routing)
  assert.equal(at(44), 0x8b594); // SetParam1 family (ins-timer program)
  assert.equal(at(43), 0x8b65c); // credits roll (StopSkip + LoadStaff)
  assert.equal(at(46), 0x8b0e0); // ins-timer duration program
  assert.equal(at(40), 0x8b770); // SetSwitch family (pass-char clear)
  const running = ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op);
  assert.deepEqual(running, [
    0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12,
    13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49,
    50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 63, 64,
    65, 66, 67, 68, 69, 71, 72, 73, 74, 75, 76, 77,
    78, 79, 80, 81, 82, 88, 89, 90, 91, 92, 93, 94, 95, 97, 101, 102, 103,
    104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120,
  ]);
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
});

test('rop4 vm: op82 SetBlind arms the cover machine and parks (both flag arms)', () => {
  // `52 01 02 52 00 01` = op82(1,2) then op82(0,1): the two corpus arms
  // (scene 24 F14 + scene 102 F38 carry exactly this pair). Native slot
  // @0x88380 -> Camera::SetBlind @0xa749c: flag!=0 non-skip arms state 7
  // (@0xa7538-44, [+0xc1] := 1 @0xa7528), flag==0 stores [+0xc2] := 0
  // (@0xa750c) then arms state 8 (@0xa7524-30); both converge @0xa74d8 on
  // [+0xbe] := 0, [+0xbc] := u8(t1), [+0xbb] := t1 > 0x14 ? 1 : 20/t1
  // (@0xa74e8/@0xe09dc). TickMovie-82 -> @0x87194 (IsEffOn poll-park, H1
  // `camera-effect-ops-collapse`: the park is MODELLED) and the state-3/5-8
  // countdown @0xa8950/@0xa8d28 walks ONE pump per parked frame (the hold
  // arm `bl @0xa85d8 @0x871c4`). The `b @0xa85d8 @0x9688c` tail is in
  // `GameFrame::Process @0x9678c` STATE 3 only: an event script is state 2
  // (`CheckAndDoEvent @0x88f08` SetGFState(2), Process returns at @0x967d8
  // after `EventMgr::Process`), so it never adds a second pump. Frame
  // numbers proven against the real EventMgr::onFunction/TickMovie/
  // TickEvent under unicorn (rop4-vm-cpu.py events, 'op82-chain'): op82(1,2)
  // at frame 0, op82(0,1) at frame 4, event ends at frame 7. The terminus
  // writes `covered` (@0xa897c-90: state 7 sets, state 8 clears) +
  // SetCameraEffOff @0xa7114, released on the NEXT TickMovie entry.
  const session = freshSession([synthMap(920, '520102520001', '00')]);
  session.enterMap(920);
  assert.equal(session.snapshot().wait, 'camera', 'op82 parks on IsEffOn');
  const cam = session.game.cameraFx4;
  assert.deepEqual([cam.state, cam.count, cam.effOn, cam.step, cam.zoomPhase, cam.covered],
    [7, 2, 1, 10, 0, 0], 'blind-on arms state 7 with the t1 envelope');
  session.tick(); // one pump per frame: count 2 -> 1, still armed
  assert.deepEqual([cam.state, cam.count, cam.effOn], [7, 1, 1]);
  session.tick(); // count 1 -> 0
  assert.deepEqual([cam.state, cam.count, cam.effOn], [7, 0, 1]);
  session.tick(); // third pump lands the terminus: covered := 1 + effOff
  assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 1], 'state-7 terminus sets covered');
  session.tick(); // release -> op82(0,1): covered pre-write @0xa750c, state 8 armed
  assert.deepEqual([cam.state, cam.count, cam.effOn, cam.step, cam.covered],
    [8, 1, 1, 20, 0], 'blind-off pre-writes covered and arms state 8');
  session.tick(); // count 1 -> 0
  assert.deepEqual([cam.state, cam.count, cam.effOn], [8, 0, 1]);
  session.tick(); // terminus: state 8 clears covered + effOff
  assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 0]);
  assert.equal(session.snapshot().wait, 'camera', 'the release is the NEXT TickMovie entry');
  session.tick(); // release -> chunk EOF drains to idle (frame 7, the native end)
  assert.equal(session.snapshot().wait, null);
  const fx = session.effects.filter((e) => e.opcode === 82);
  assert.equal(fx.length, 2, 'both op82 sites record');
  assert.deepEqual([fx[0].blind, fx[0].arg, fx[0].via], [true, 2, 'SetBlind']);
  assert.deepEqual([fx[1].blind, fx[1].arg, fx[1].via], [false, 1, 'SetBlind']);
});

test('rop4 vm: op24 ChangeEventCostume records and yields one frame', () => {
  // `18 07 02 04 04 04` = op24(7,2,4,4,4) (scene 58 F0 domain). Native case
  // @0x8b238 -> GameData::ChangeEventCostume @0x91040, `mov r5,#0`
  // unconditional yield; TickMovie-24 -> DEFAULT @0x86d30 releases next tick.
  // Readers are costume sprite loaders only (no cond/TickMovie/op reader):
  // effect, banked no pixel.
  const session = freshSession([synthMap(921, '180702040404', '00')]);
  session.enterMap(921);
  assert.equal(session.snapshot().wait, 'yield', 'op24 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 24);
  assert.ok(fx, 'op24 records its costume effect');
  assert.deepEqual([fx.slot, fx.mode, fx.a, fx.b, fx.c, fx.via], [7, 2, 4, 4, 4, 'ChangeEventCostume']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op24');
});

test('rop4 vm: op23 ChangeFrame slot 2 yields one frame', () => {
  // `17` = op23() (scene 20 F22, argless). Native case @0x8b17c: StopSkip +
  // ChangeFrame(2, 0xd) @0x97bc8 (the op42-audited callee, slot byte 2 vs
  // op42's 5/6), `mov r5,#0` unconditional yield; TickMovie-23 -> DEFAULT
  // @0x86d30 releases next tick.
  const session = freshSession([synthMap(922, '17', '00')]);
  session.enterMap(922);
  assert.equal(session.snapshot().wait, 'yield', 'op23 yields exactly one frame');
  const fx = session.effects.find((e) => e.opcode === 23);
  assert.ok(fx, 'op23 records its frame effect');
  assert.deepEqual([fx.slot, fx.frame, fx.sub, fx.via], [2, 2, 13, 'ChangeFrame']);
  session.tick();
  assert.equal(session.snapshot().wait, null, 'TickMovie DEFAULT releases op23');
});

test('rop4 wait model: slots derived from the RoP4 guest, not copied', () => {
  // Latch +0xc8 (strh @0x8ade8 / TickMovie ldrh @0x86ae4), skip +0x7c5,
  // frame counter +0xc4 (arm @0x8b27c / dec @0x87104), gameover busy +0x141
  // (case 26 @0x870c0), tone busy +0x764 (arm @0x7de60 / TickMovie @0x86f10),
  // tone countdown +0x765 (ProcEvt @0x7e42c) and tone mode +0x768 (ProcEvt
  // dispatch), staff busy +0x77c (LoadStaff @0x83630 / TickMovie-43
  // @0x870b0) and screen gate +0x776 (op95 tail @0x7e790 / TickMovie-95
  // @0x86e4c) — none of RoP2's 0x4b4/slot-26 or RoP3's 0x5c9/slot-30.
  assert.deepEqual({ ...ROP4_WAIT_SLOTS }, {
    latch: 0xc8, skip: 0x7c5, frameCounter: 0xc4, gameOverBusy: 0x141,
    toneBusy: 0x764, toneCounter: 0x765, toneMode: 0x768,
    showTitleBusy: 0x18c, battleBusy: 0x320,
    staffBusy: 0x77c, screenGate: 0x776,
  });
});

test('rop4 entry: scene-0 C0 dispatches F0 (op90 + op80 transition to 163)', () => {
  const { session } = scene0Session();
  const snap = session.loadMap(0);
  // C0: cond-0 getBuyItem false on both arms (fresh buyItems) -> func 0.
  assert.equal(snap.mapId, 0);
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 2, length: 2 }]);
  // op90[1,0,0,0,0] fired and continued; op80[163,0] is the scene transition
  // (native case @0x8b32c `strh [GOT+0x328]+2`, the ChangeLoadRes @0x96944
  // pending-scene cell): it arms pendingMapId and yields one frame.
  const kinds = session.effects.map((e) => e.type);
  assert.ok(kinds.includes('mapEnter'));
  const fx = session.effects.find((e) => e.type === 'screenEffect');
  assert.deepEqual([fx.opcode, fx.operands], [90, [1, 0, 0, 0, 0]]);
  const hop = session.effects.find((e) => e.type === 'transition');
  assert.deepEqual([hop.targetMapId, hop.via], [163, 'op80']);
  assert.equal(session.pendingMapId, 163);
  // The tick releases the TickMovie-DEFAULT one-frame yield, drains, and the
  // base postDrain consumes the transition: with only scene 0 loaded the
  // arrival halts naming the missing destination (consumption proved — the
  // session tried to enter 163, it did not stay in 0).
  assert.throws(() => session.tick(), /unknown map 163/);
});

function scene149Session() {
  const scenario = loadRoP4Scenario(loadFixture());
  return { scenario, session: freshSession([sceneMap(scenario.byScene.get(149))]) };
}

test('rop4 first event: C1 dispatches F16 (inert op17) and drains to idle', () => {
  // Scene 149's entry (C0) is empty, so the load settles to idle with no
  // transition armed — scene 0 cannot host this test (its entry always
  // transitions via op80, so no event can ever dispatch there past the
  // first tick; see tests/rop4-nav.test.js).
  const { scenario, session } = scene149Session();
  const entered = session.loadMap(149);
  assert.equal(entered.wait, null);
  assert.deepEqual(entered.queue, []);
  const map = session.mapsById.get(149);
  const chunk = map.conditions.chunks.find((c) => c.id === 1);
  const appended = session.evaluateAndQueue(map, chunk, 1);
  assert.deepEqual(appended.map((e) => e.id), [16]);
  assert.equal(scenario.byScene.get(149).functions.chunks[16].hex, '11');
  session.pump();
  const snap = session.snapshot();
  assert.equal(snap.wait, null);
  assert.deepEqual(snap.queue, []);
  assert.equal(snap.status, 'done');
});

test('rop4 first event: C8 dispatch runs F5 end to end, arming the hop to 79', () => {
  // Same relocation as above: scene 149 idles (empty C0), and its C8 arm
  // (cond-3 event 146 on) queues F5 (`6d1f...` = op109[31] + op1[1,8,2] +
  // op91[1,0,5] + op16[5] + op80[79]). The audio head RUNS (PlaySound
  // 0x652+31, then the movePos — op1 routes to `SetEvtSmoothCamera` arg5=1
  // @0x88c8c: cursorBusy [+0xc6] := 1 @0xa836c, CONTINUE per @0x8b020). The
  // op91 fade is NO LONGER collapsed (H1 `camera-effect-ops-collapse`):
  // SetFadeInOut @0xa7608 arms state 13 with pct [+0xe8] := 100 (in) and
  // rate [+0xe9] := -20 (`__aeabi_idiv(100,5)` negated @0xa76a0-0xa76b0),
  // and TickMovie-91 @0x87194 parks on IsEffOn until the walk @0xa8a8c
  // terminates (ONE pump per frame, the hold arm `bl @0x871c4`: the `b
  // @0x9688c` tail is GameFrame::Process state 3 only, and an event runs in
  // state 2 — `CheckAndDoEvent @0x88f08`). Then the delay drains and op80 arms
  // pendingMapId 79 — no halt anywhere in the chunk. Frames proven against the
  // real EventMgr under unicorn (rop4-vm-cpu.py events, 'c8-f5-scene149'):
  // op109/op1/op91 at frame 0, op16 at frame 7, op80 at frame 12.
  const { scenario, session } = scene149Session();
  session.loadMap(149);
  assert.equal(scenario.byScene.get(149).functions.chunks[5].hex, '6d1f010108025b0100051005504f00');
  setSwitchEvent(session.game, 146, 1);
  assert.equal(session.dispatchEvent(255, 8), true);
  assert.equal(session.snapshot().wait, 'camera', 'op91 arms the fade park (H1 models it)');
  assert.equal(session.game.cameraFx4.cursorBusy, 1, 'op1 @0xa836c raised IsCursorMoving');
  const snd = session.effects.find((e) => e.type === 'sound');
  assert.deepEqual([snd.opcode, snd.soundId, snd.via], [109, 0x652 + 31, 'PlaySound']);
  const mv = session.effects.find((e) => e.type === 'movePos');
  assert.deepEqual([mv.opcode, mv.operands], [1, [1, 8, 2]]);
  assert.equal(session.effects.find((e) => e.type === 'screenEffect').via, 'SetFadeInOut');
  for (let i = 0; i < 6; i += 1) {
    session.tick(); // fade walk: one pump per frame, the terminus lands on frame 6
    assert.equal(session.snapshot().wait, 'camera');
  }
  session.tick(); // frame 7: the release tick runs op16 (native TickMovie release + Interpreter::tick)
  assert.equal(session.snapshot().wait, 'delay', 'fade released; op16 armed the delay');
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.pendingMapId, 79);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'transition'),
    { type: 'transition', mapId: 149, targetMapId: 79, via: 'op80' },
  );
  // The tick consumes the transition: with only scene 149 loaded the
  // arrival halts naming the missing destination (consumption proved).
  assert.throws(() => session.tick(), /unknown map 79/);
});

test('rop4 op88: map-reverse effect records and continues (both flag arms)', () => {
  // Native ground: case @0x8b2e4 (`mov r1,r6; bl SetScreenEffect @0x87fec;
  // mov r5,#1` CONTINUE, pinned) via token slot k=6 @0x87f78 (width 1) into
  // the arm @0x882f4: `Camera::SetMapReverse((u8t0 == 1)) @0xa78c8` on the
  // camera object. TickMovie case 88 targets DEFAULT @0x86d30 (pinned): no
  // park, no bank (op90 fire-and-forget precedent). Corpus: 14 sites,
  // token0 in {0,1} (both arms covered here).
  for (const [hex, byte, reverse] of [['5801', 1, true], ['5800', 0, false]]) {
    const session = freshSession([synthMap(912, hex, '00')]);
    assert.equal(session.loadMap(912).wait, null);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'screenEffect'),
      {
        type: 'screenEffect', mapId: 912, opcode: 88, operands: [byte],
        reverse, via: 'SetMapReverse',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op92: flash effect arms the countdown and parks on IsEffOn (all corpus operands)', () => {
  // Native ground: case @0x8b2fc (skip-flag yield, pinned) via token slot
  // k=10 @0x87f88 (width 2) into the arm @0x8823c:
  // `Camera::SetEffFlash(u8t0, s8t1) @0xa7554` on the camera object —
  // non-skip ONLY (@0xa7580 bne -> RETURN): state 3 (@0xa7584), flash mode
  // [+0xba] := s8(t1) @0xa7590, busy [+0xc1] := 1 @0xa7594, countdown
  // [+0xbc] := u8(t0) @0xa7598. TickMovie case 92 -> @0x87194 IsEffOn poll
  // (pinned) — the park is MODELLED (H1 `camera-effect-ops-collapse`): the
  // shared countdown @0xa8950/@0xa8d28 walks ONE pump per parked frame
  // (hold arm `bl @0x871c4`; the `b @0x9688c` tail is GameFrame::Process
  // state 3 only, an event is state 2 — CheckAndDoEvent @0x88f08) and
  // terminates with SetCameraEffOff, released on the next TickMovie entry:
  // the event ends on frame count+2 (real EventMgr under unicorn,
  // rop4-vm-cpu.py ops/events: op92[2,1] 4, op92[5,x] 7); state 3 writes NO
  // covered flag (@0xa897c-90 arms 5-8 only). Corpus: 42 sites over
  // {(2,1),(5,1),(5,0)}.
  for (const [hex, flash, arg1] of [['5c0201', 2, 1], ['5c0501', 5, 1], ['5c0500', 5, 0]]) {
    const session = freshSession([synthMap(913, hex, '00')]);
    assert.equal(session.loadMap(913).wait, 'camera', 'op92 arms the flash ramp');
    const cam = session.game.cameraFx4;
    assert.deepEqual([cam.state, cam.effOn, cam.count, cam.flashMode], [3, 1, flash, arg1]);
    let frames = 0;
    while (session.snapshot().wait === 'camera' && frames < 8) { session.tick(); frames += 1; }
    assert.equal(session.snapshot().wait, null, `countdown ${flash} drains and releases`);
    assert.equal(frames, flash + 2, `parked ${frames} frames for count ${flash} (native: count + 2)`);
    assert.deepEqual([cam.state, cam.effOn, cam.covered], [0, 0, 0], 'state 3 never touches covered');
    assert.deepEqual(
      session.effects.find((e) => e.type === 'screenEffect'),
      {
        type: 'screenEffect', mapId: 913, opcode: 92, operands: [flash, arg1],
        flash, arg1, via: 'SetEffFlash',
      },
    );
  }
});

test('rop4 op19: sprite-slot patch records the SetEffectImage effect and yields one frame', () => {
  // Native ground: shared SetEffectImage @0x87a0c entry (case @0x8b15c),
  // slot 1 @0x87ad0: GetFuncByteToken(3), `bl @0x7de24(s8 t0, s8 t1, s8 t2)`
  // (conditional slot-param patch, no VM reader — effect-class), return 0
  // -> `mov r5,#0` unconditional yield; TickMovie case 19 -> DEFAULT
  // @0x86d30 (both pinned). Corpus scene-bank pairs, e.g. scene 86 chunk 0
  // `19(3,1,0) 19(3,2,0)` ahead of the op105 select.
  for (const [hex, slot, a, b] of [['13030100', 3, 1, 0], ['130f0200', 15, 2, 0], ['13060401', 6, 4, 1]]) {
    const session = freshSession([synthMap(914, hex, '00')]);
    assert.equal(session.loadMap(914).wait, 'yield');
    assert.deepEqual(
      session.effects.find((e) => e.type === 'effectImage'),
      {
        type: 'effectImage', mapId: 914, opcode: 19, operands: [slot, a, b],
        slot, a, b, via: 'SetEffectImage19',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op22: camera work yields the honest one-frame TickMovie-22 park', () => {
  // Native ground: case @0x8b1a8 (width 3): StopSkip @0x7e72c,
  // GetFuncByteToken(3), `bl @0x89224(s8 t0, u8 t1, u8 t2)` (camera block
  // 0x7b4..0x7bc + camera-object dispatch), yield `ldrb r5,[evmgr+#0x7c5]`;
  // TickMovie case 22 @0x870e0 holds while [ev+#0x7ba] != 0 (pinned). H1
  // `camera-effect-ops-collapse` models the park to its exact in-port
  // length: @0x89264 arms [+0x7ba] := 0xff, but every dispatch-time path
  // reaches @0x88f1c, which clears it SYNCHRONOUSLY (@0x7ffcc/@0x7ffd8);
  // StopSkip already ate the skip flag, so the epilogue yields and
  // TickMovie-22 samples the CLEARED byte -> a one-frame `yield`, released
  // by the next TickMovie DEFAULT resume (@0x86d30). The old same-tick
  // continue ate that frame. Corpus: all 5 sites (scene 48 F3 wall + scene 89).
  // [rop4-parity-saves] @0x89224 IS EventMgr::SetEpBuyPop(s8 part, short ev, short ev2): the camera effect carries the part-select
  // verdict (`epBuy`): part 0 (`beq @0x89304`, @0x89274) always runs the event (RunEpBuyEvent @0x88f1c = StopScript +
  // CheckAndDoEvent(-1, ev)); a part > 0 needs its buy flag (GetBuyItem(2, part - 1) @0x892dc), which a fresh install lacks, so the
  // purchase popup (the retired online store) is only the recorded effect and nothing dispatches.
  for (const [hex, mode, a, b] of [['16000306', 0, 3, 6], ['16010406', 1, 4, 6], ['16020506', 2, 5, 6], ['16020102', 2, 1, 2]]) {
    const session = freshSession([synthMap(915, hex, '00')]);
    assert.equal(session.loadMap(915).wait, 'yield', 'op22 yields the TickMovie-22 sample frame');
    assert.equal(session.game.cam22Busy4, 0, '@0x88f1c cleared the busy byte synchronously');
    const bought = mode === 0;
    assert.deepEqual(
      session.effects.find((e) => e.type === 'cameraEffect'),
      {
        type: 'cameraEffect', mapId: 915, opcode: 22, operands: [mode, a, b],
        mode, a, b, via: 'CameraWork22', epBuy: { part: mode, event: a, bought },
      },
    );
    const goto = session.effects.find((e) => e.via === 'RunEpBuyEvent' && e.type === 'eventGoto');
    assert.equal(Boolean(goto), bought, 'only the always-open part 0 runs its event; unbought parts open the (retired) purchase popup');
    if (goto) assert.deepEqual([goto.eventId, goto.trigger], [a, 255], 'CheckAndDoEvent(-1, ev) = trigger 0xFF');
    assert.equal(session.skipping, false);
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op37: bit-flag store records the effect and continues (both on/off arms)', () => {
  // Native ground: case @0x8b788 (width 2): GetFuncByteToken(2),
  // `bl @0x900bc([gd+0x90], u8 t0, u8 t1 != 0)` (ALWAYS the @0x8fea8
  // bitfield-bit set; plus the @0x90080 flag byte iff on and 0 <= t0 <= 4 —
  // no VM reader anywhere, effect-class), `mov r5,#1` CONTINUE; TickMovie
  // case 37 -> DEFAULT @0x86d30, never consulted (both pinned). Scene 53
  // chunk-3 arms, e.g. `37(4,1) 37(2,1) 37(1,1) 37(5,0)`.
  for (const [hex, index, on] of [['250401', 4, true], ['250201', 2, true], ['250101', 1, true], ['250500', 5, false], ['250300', 3, false]]) {
    const session = freshSession([synthMap(916, hex, '00')]);
    assert.equal(session.loadMap(916).wait, null);
    assert.deepEqual(
      session.effects.find((e) => e.type === 'bitFlag'),
      {
        type: 'bitFlag', mapId: 916, opcode: 37, operands: [index, on ? 1 : 0],
        index, on, via: 'op37',
      },
    );
    assert.equal(session.tick().wait, null);
  }
});

test('rop4 op16: counted frame wait parks delay and ticks down exactly', () => {
  const session = freshSession([synthMap(90, '1003', '00')]);
  const snap = session.loadMap(90);
  assert.equal(snap.wait, 'delay');
  assert.equal(session.delayTicks, 3);
  assert.equal(session.game.frameDelay4, 3);
  session.tick();
  assert.equal(session.delayTicks, 2);
  session.tick();
  session.tick();
  const idle = session.snapshot();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
});

test('rop4 op26: argless gameover parks the typed gameover wait', () => {
  const session = freshSession([synthMap(91, '1a', '00')]);
  const snap = session.loadMap(91);
  assert.equal(snap.wait, 'gameover');
  assert.deepEqual(session.pendingRequest, { type: 'gameover', id: null });
  assert.equal(session.effects.filter((e) => e.type === 'gameover').length, 1);
  // Resolution is mapped (never RoP1 kinds — op26 is argless): the host verb
  // models `FreeGameOver @0x809a0` (busy +0x141 := 0xFF, column cleared) and
  // resumes the same chunk. A lone op26 chunk has no scripted tail, so the
  // release drains the queue to idle with no ending effect.
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0x00 });
  const out = session.resolveGameOver();
  assert.deepEqual(session.gameoverHold, { column: 0, frame: 0, busy: 0xff });
  assert.equal(session.effects.filter((e) => e.type === 'gameoverResolve').length, 1);
  assert.equal(session.effects.filter((e) => e.type === 'ending').length, 0);
  assert.equal(out.wait, null);
  assert.deepEqual(out.queue, []);
  // Outside the hold the verb fails closed, never a silent no-op.
  assert.throws(() => session.resolveGameOver(), /not waiting for game over/);
});

test('rop4 op111: ending unlock writes the profile bit + quicksave seam, then yields', () => {
  const session = freshSession([synthMap(92, '6f05', '00')]);
  const snap = session.loadMap(92);
  assert.equal(snap.wait, 'yield');
  assert.equal(getSwitchEnd(session.getProfile(), 5, ROP4_ENDING_LAYOUT), 1);
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual([ending.endingId, ending.isNew], [5, true]);
  assert.ok(session.effects.some((e) => e.type === 'profileSave'));
  assert.ok(session.effects.some((e) => e.type === 'quicksavePrompt'));
  const idle = session.tick();
  assert.equal(idle.wait, null);
  // Out-of-namespace ending ids halt instead of unlocking a neighbour bit.
  const bad = freshSession([synthMap(93, '6fff', '00')]);
  assert.throws(() => bad.loadMap(93), /op111 ending id 255/);
});

test('rop4 conds: getBuyItem / triple / endBit / haveItem / useItemEq / hardFalse', () => {
  const { session } = scene0Session();
  session.loadMap(0);
  const cond = (code, operands) => session.evaluateCondition({ code, operands: Uint8Array.from(operands), offset: 0 }, 0);
  assert.equal(cond(0, [0]), false); // operand 0 -> false (@0x8bbc4 beq)
  assert.equal(cond(0, [2]), false); // fresh flags
  assert.equal(cond(15, []), false); // hardFalse IS the default epilogue
  // defaultSwTriple (22,-1,-1): the corpus shape; -1 arms ignored.
  assert.equal(cond(3, [22, 0, 255, 255, 255, 255]), false);
  setSwitchEvent(session.game, 22, 1);
  assert.equal(cond(3, [22, 0, 255, 255, 255, 255]), true);
  // endBit: out-of-layout ids are false, never a neighbour read.
  assert.equal(cond(5, [40]), false);
  assert.equal(cond(5, [0]), false);
  setSwitchEndOn(session.getProfile(), 0, ROP4_ENDING_LAYOUT);
  assert.equal(cond(5, [0]), true);
  // haveItem over the shared inventory.
  assert.equal(cond(6, [7]), false);
  session.game.itemSlots.push(7);
  assert.equal(cond(6, [7]), true);
  // useItemEq gates on the armed item cursor (@0x8badc/@0x8be64).
  assert.equal(cond(14, [7]), false);
  session.game.cursorType = 1;
  session.game.useData = [7, -1, -1];
  assert.equal(cond(14, [7]), true);
  assert.equal(cond(14, [8]), false);
});

test('rop4 cond18: edge-map setter always true, out-of-range slots halt', () => {
  // Scene 149 idles on entry (empty C0), so no tick is needed and no
  // transition fires — scene 0's entry always transitions via op80.
  const { session } = scene149Session();
  session.loadMap(149);
  assert.equal(session.evaluateCondition({ code: 18, operands: Uint8Array.from([2, 1]), offset: 0 }, 0), true);
  assert.equal(session.game.edgeMap[2], 1);
  assert.throws(
    () => session.evaluateCondition({ code: 18, operands: Uint8Array.from([4, 1]), offset: 0 }, 0),
    /cond 18 edge slot 4/,
  );
});

test('rop4 entry dialogue: scene-64 C0 dispatches F0 (lone op73), parks byte-exact', () => {
  const { scenario, session } = scene64Session();
  const scene = scenario.byScene.get(64);
  assert.equal(scene.functions.chunks[0].hex, '49ff00');
  const snap = session.loadMap(64);
  // op73 [0xff, 0x00]: SetTextBox(string 0, mode 0) @0x8a0f0 -> park path
  // @0x8a118; TickMovie case 73 -> @0x86fc4 stays BUSY until the textbox
  // idles, so the port parks the shared `dialogue` wait.
  assert.equal(snap.wait, 'dialogue');
  assert.deepEqual(snap.queue, [{ id: 0, pc: 1, length: 1 }]);
  const entry = scene.strings.entries.find((e) => e.id === 0);
  const exact = decodeBankEntryExact(entry);
  assert.equal(session.dialogue.textId, 0);
  assert.equal(session.dialogue.rawText, exact);
  const fx = session.effects.find((e) => e.type === 'dialogue');
  assert.deepEqual([fx.opcode, fx.textId, fx.mode], [73, 0, 0]);
  assert.equal(fx.rawText, exact);
  assert.equal(fx.hex, entry.hex);
  // A tick stays parked (native TickMovie returns BUSY = 1); only the host
  // advance releases — never auto-advances.
  const parked = session.tick();
  assert.equal(parked.wait, 'dialogue');
  assert.deepEqual(parked.queue, [{ id: 0, pc: 1, length: 1 }]);
  assert.equal(session.dialogue.rawText, exact);
  const idle = session.advanceDialogue();
  assert.equal(idle.wait, null);
  assert.deepEqual(idle.queue, []);
  assert.equal(idle.status, 'done');
});

test('rop4 text ops: per-op string-id operand routes to the same bank entry', () => {
  // Each row: [op, funcHex, expectedTextId]; the id-operand index is cited
  // per op in vm-rop4.js (SetTextScript slot bodies @0x89ec8 extent).
  const rows = [
    [55, '37000001', 1], // SetPrintAlphaLine: id = token byte 2
    [56, '3800000100', 1], // SetPrintAlphaLine: id = token byte 2
    [57, '390000010000', 1], // SetPrintAlphaLine: id = token byte 2
    [58, '3a00000000000100', 1], // BattleTwo: id = token byte 5
    [61, '3d0101', 1], // SetTextBox(token0, 2)
    [63, '3f000001', 1], // cutin + SetTextBox(token2, 0)
    [66, '42010001', 1], // WithFace -> SetTextBox(token2, 0)
    [67, '43080601', 1], // CenterFace -> SetTextBox(token2, 0)
    [69, '4500ff01', 1], // LoadCloseImage + SetTextBox(token2, 0)
    [71, '470101', 1], // SetTextBox(token0, 2), shared body with op61
    [72, '48020100', 1], // SetTextBox(token1, token0+5)
    [73, '49ff01', 1], // SetTextBox(token1, 0)
    [74, '4a0102', 1], // SetTextPopup(token0, token1, 4)
    [78, '4e01', 1], // SetTextBox(token0, 1)
  ];
  const { scenario } = scene64Session();
  const entry = scenario.byScene.get(64).strings.entries.find((e) => e.id === 1);
  const exact = decodeBankEntryExact(entry);
  for (const [op, hex, textId] of rows) {
    const session = freshSession([textUnitMap(100 + op, hex)]);
    const snap = session.loadMap(100 + op);
    assert.equal(snap.wait, 'dialogue', `op${op} parks dialogue`);
    assert.equal(session.dialogue.textId, textId, `op${op} reads string ${textId}`);
    assert.equal(session.dialogue.rawText, exact, `op${op} emits the byte-exact bank string`);
    const idle = session.advanceDialogue();
    assert.equal(idle.wait, null, `op${op} releases on advance`);
    assert.equal(idle.status, 'done');
  }
  // Out-of-range string ids halt instead of showing a neighbour string.
  const bad = freshSession([textUnitMap(200, '49ff63')]);
  assert.throws(() => bad.loadMap(200), /unknown string 99/);
});

test('rop4 text ops: skipping discards the text and keeps pumping', () => {
  const { scenario } = scene64Session();
  const bank = scenario.byScene.get(64).strings;
  const session = freshSession([{
    id: 201,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '49ff01' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: bank,
  }]);
  session.loadMap(201); // entry runs the inert op17, drains to idle
  assert.equal(session.snapshot().wait, null);
  session.setSkipEvent(true);
  // Native SetTextScript early-outs on the skip flag (@0x89f20 -> @0x8a008):
  // no park, the event drains in the same dispatch.
  assert.equal(session.dispatchEvent(255, 1), true);
  const snap = session.snapshot();
  assert.equal(snap.wait, null);
  assert.deepEqual(snap.queue, []);
  assert.equal(session.dialogue, null);
  const fx = session.effects.find((e) => e.type === 'dialogue');
  assert.deepEqual([fx.opcode, fx.textId, fx.via], [73, 1, 'skip']);
});

test('rop4 non-display text-range ops: op75 icon + op79 params yield one frame', () => {
  // Slot @0x8a0a4 tail-calls SetIconImg @0x8024c (no string, no park);
  // TickMovie case 75 -> DEFAULT @0x86d30 releases on the next tick.
  const icon = freshSession([textUnitMap(202, '4b0100030002')]);
  assert.equal(icon.loadMap(202).wait, 'yield');
  assert.equal(icon.effects.some((e) => e.type === 'iconImage'), true);
  assert.equal(icon.tick().wait, null);
  // Slot @0x8a078 stores line/paging params only; TickMovie case 79 ->
  // DEFAULT @0x86d30: same one-frame yield.
  const params = freshSession([textUnitMap(203, '4f0102')]);
  assert.equal(params.loadMap(203).wait, 'yield');
  assert.equal(params.effects.some((e) => e.type === 'textParams'), true);
  assert.equal(params.tick().wait, null);
});
test('rop4 fail-closed: zero-site conds and non-text 55-79 members name their address', () => {
  const { session } = scene0Session();
  session.loadMap(0);
  // Cond 16 (Map::SetBgiType map-reload arm, @0x8bb0c) has zero corpus sites: native-only width. (Cond 12 timerRemain
  // @0x8bde0 and cond 13 eventTrigger @0x8be44 run since the rop4-parity-vm audit, condfuzz-vector verified.)
  assert.throws(
    () => session.evaluateCondition({ code: 16, operands: new Uint8Array(6), offset: 0 }, 0),
    /unsupported condition code 16/,
  );
  // Zero-site non-text members of 55-79 stay fail-closed with the case address
  // named: face-out 62 and counter-only 70 (both @0x8b04c). Both have zero
  // corpus sites, so only their native read exists. (Op64 cutin-counter runs
  // since the lastmile landing — `cutin` wait, covered in
  // rop4-lastmile.test.js; op68 face-release @0x8b3b0 runs since the tier2
  // landing: effect-slot release + CONTINUE, covered in rop4-tier2.test.js;
  // battle 59/60 run since the battle86 landing, covered in
  // rop4-battle.test.js.)
  const closed = [
    ['3e', 62, '8b04c'],
    ['460001', 70, '8b04c'],
  ];
  for (const [hex, op, addr] of closed) {
    const s = freshSession([synthMap(300 + op, hex, '00')]);
    assert.throws(() => s.loadMap(300 + op), new RegExp(`unsupported function opcode ${op}.*${addr}`));
  }
});

test('rop4 op108: SetPlayBg stop/play/restore records the bgm effect and continues', () => {
  // Case @0x8b594 via SetParam1 @0x88708 (`cmp r4,#0x6c; beq @0x88838`):
  // `ldrsb r1,[evmgr+#0xd6]`, tail to SetPlayBg @0x83558; the shared
  // epilogue `mov r5,#1 @0x8b5a4` keeps pumping (TickMovie never consulted).
  // Corpus: 1462 sites (534 stop, ids 0..21, zero 100s — restore is
  // native-only but still decoded by the same three arms).
  const stop = freshSession([synthMap(310, '6cff', '00')]); // s8 -1 -> stop
  assert.equal(stop.loadMap(310).wait, null);
  assert.deepEqual(
    stop.effects.find((e) => e.type === 'bgm'),
    { type: 'bgm', mapId: 310, opcode: 108, operands: [255], bgmId: -1, mode: 'stop', via: 'SetPlayBg' },
  );
  const play = freshSession([synthMap(311, '6c06', '00')]); // hub-163 byte: play 6
  assert.equal(play.loadMap(311).wait, null);
  assert.deepEqual(
    play.effects.find((e) => e.type === 'bgm'),
    { type: 'bgm', mapId: 311, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  );
  const restore = freshSession([synthMap(312, '6c64', '00')]); // 100 -> restore
  assert.equal(restore.loadMap(312).wait, null);
  assert.equal(restore.effects.find((e) => e.type === 'bgm').mode, 'restore');
  for (const s of [stop, play, restore]) {
    assert.equal(s.snapshot().status, 'done');
    assert.deepEqual(s.snapshot().queue, []);
  }
});

test('rop4 op109: PlaySound records soundId u8+0x652 and continues', () => {
  // Case @0x8b594 via SetParam1 @0x88708 (`cmp r4,#0x6d; beq @0x8880c`):
  // `ldrb r1,[evmgr+#0xd6]; r1 += 0x652`, sound-manager object from
  // `[r3,#0xb0]`, tail-call PlaySound @0xc9574; `mov r5,#1` continues.
  // 4966 corpus sites over bytes 0..63.
  const session = freshSession([synthMap(313, '6d20', '00')]); // hub byte 32
  assert.equal(session.loadMap(313).wait, null);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'sound'),
    { type: 'sound', mapId: 313, opcode: 109, operands: [32], soundId: 0x652 + 32, via: 'PlaySound' },
  );
  assert.equal(session.snapshot().status, 'done');
});

test('rop4 op7: SetFlashLight records the camera flag and continues', () => {
  // Same @0x8b594 case (`cmp r4,#7; beq @0x8884c`): byte==1 selects the
  // flag (`cmp r1,#1; movne/mov eq @0x88858-60`) for Camera::SetFlashLight
  // @0xa78fc on the camera object; host-side only, `mov r5,#1` continues.
  // 33 corpus sites, domain {0,1}.
  const on = freshSession([synthMap(314, '0701', '00')]);
  assert.equal(on.loadMap(314).wait, null);
  assert.deepEqual(
    on.effects.find((e) => e.type === 'flashLight'),
    { type: 'flashLight', mapId: 314, opcode: 7, operands: [1], on: true, via: 'SetFlashLight' },
  );
  const off = freshSession([synthMap(315, '0700', '00')]);
  assert.equal(off.loadMap(315).wait, null);
  assert.equal(off.effects.find((e) => e.type === 'flashLight').on, false);
});

test('rop4 op28: SetHeroChar writes the hero byte and mirrors gd+0x1855', () => {
  // Case @0x8b4f8: `GetFuncByteToken(1)`, `ldrsb r1,[evmgr+#0xd6]`,
  // `mov r5,#1` CONTINUE, `GameData::SetHeroChar @0x901d8` (gd+0 := byte)
  // whose `InitUseChar @0x90020` tail mirrors it to gd+0x1855 — the cell
  // cond 9 reads (`ldrsb [g+0x90]+0x1855 @0x8bd44`). Both banks move.
  // 22 corpus sites, domain {0,1,2,4,6}.
  const session = freshSession([synthMap(316, '1c01', '00')]); // hub-163 byte
  assert.equal(session.loadMap(316).wait, null);
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'heroChar'),
    { type: 'heroChar', mapId: 316, opcode: 28, operands: [1], charId: 1, via: 'SetHeroChar' },
  );
  // The mirror is sign-extended through InitUseChar's ldrb/strb + cond 9's
  // ldrsb: a high byte stays negative on both banks.
  const neg = freshSession([synthMap(317, '1cfe', '00')]);
  neg.loadMap(317);
  assert.equal(neg.game.heroChar, -2);
  assert.equal(neg.game.contextByte, -2);
});

test('rop4 hub entry: scene-163 C0 runs F0 head into the first op97 tone', () => {
  // Real bytes: F0 opens `5a0100000000` (op90) + `6cff` (op108 stop) +
  // `1c01` (op28 hero 1) + `6e000101` (op110 [0,1,1]: char-switch 1 := 1,
  // SetSwitch number 0x6e -> @0x87e30, case @0x8b3fc, one-frame yield) +
  // `1005` (op16 delay 5) + `61...` (op97 [1,0,0,0,0,100,0,1]: SetPTone
  // @0x7de60 via slot @0x88070, case @0x8b2fc). The head parks the tone
  // with the audited cells (+0x764 busy, +0x765 countdown 1) and releases
  // on its exact tick into the op77 yields; the full F0 drive to the op35
  // hold lives in rop4-wait.test.js.
  const scenario = loadRoP4Scenario(loadFixture());
  const session = freshSession([sceneMap(scenario.byScene.get(163))]);
  assert.equal(
    scenario.byScene.get(163).functions.chunks[0].hex.slice(0, 28),
    '5a01000000006cff1c016e000101',
  );
  const snap = session.loadMap(163);
  assert.equal(snap.wait, 'yield');
  const kinds = session.effects.map((e) => e.type);
  // [tick-fix] audit H10 (V2-A4): scene load runs ObjectAutoSet @0xa7ba0 ->
  // CheckSituSwOn @0x935d4 -> SetSituDraw @0x93e1c BEFORE the function head,
  // so enterMap publishes the situDraw effect first (the situ-B consumer the
  // port never modelled). Moving back = the consumer is unmodelled again.
  assert.deepEqual(kinds, ['situDraw', 'mapEnter', 'screenEffect', 'bgm', 'heroChar', 'charSwitch']);
  assert.equal(session.effects.find((e) => e.type === 'bgm').mode, 'stop');
  assert.equal(session.game.heroChar, 1);
  assert.equal(session.game.contextByte, 1);
  // The yield releases into op16[5]'s delay; draining it parks the first
  // tone with the audited cells, and two more ticks observe the busy
  // clear and the release into the op77 face-slot yield.
  assert.equal(session.tick().wait, 'delay');
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.snapshot().wait, 'tone');
  assert.deepEqual(
    [session.game.toneBusy4, session.game.toneMode4, session.game.toneLeft4],
    [1, 1, 1],
  );
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.tick().wait, 'tone');
  assert.equal(session.game.toneBusy4, 0);
  assert.equal(session.tick().wait, 'yield');
  assert.equal(session.effects.find((e) => e.type === 'plate').opcode, 77);
  assert.equal(session.plate4?.textId, 0, '[P4-C10] op77(0) raised the caption plate (string 0)');
  assert.equal(session.mapId, 163);
});
