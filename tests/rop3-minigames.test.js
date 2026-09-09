/** GAME-PACK 3 (RoP3) MINIGAME tests — the id→implementation table pinned
 *  from the binary's own dispatch tables (contract.js header: five `addls
 *  pc,pc,rN,lsl #2` switches re-read entry-by-entry — defaults at A+4, cases
 *  from A+8, the jump-table trap), per-game deterministic play-to-success and
 *  play-to-failure sequences asserting the EXACT switch byte latched through
 *  the REAL VM (op23 two-stage suspend + resolveMinigame + origin re-entry),
 *  the timing model pinned per game (frame-counted gauge/playback vs the
 *  wall-clock countdown), the NEW battle pair's full lifecycle, and alpha
 *  routed through src/render/rop3/alpha-domains.js with the legacy
 *  bare-`alpha` / byte-in-percent shapes proven to THROW.
 *
 *  Fail-closed: unknown minigame ids throw at BOTH seams — createMiniGame()
 *  (this pack) and vm.resolveMinigame() (registry maxId).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { getSwitchEventRop3 } from '../src/game/rop3/state3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import {
  SLOT_TABLE, ROP3_MINIGAME_TABLE, describeSlot, createMiniGame, stepMiniGame,
  miniKeyPressed, miniKeyReleased, miniTouch, miniFrame,
  KEY, POPUP, SUC_SWITCH, FAIL_SWITCH, dialCell, graspRealImgIdx,
  GRASP_ARRAY, PUZ_UNIT, UNIT_GROUP, PUZ_GROUP, battle,
} from '../src/game/rop3/minigames/index.js';
import {
  describeRoP3MinigameDraw, validateRoP3MinigameArt, paintRoP3Minigame,
} from '../src/render/rop3/minigame.js';
import { rop3AlphaPct, rop3AlphaFraction } from '../src/render/rop3/alpha-domains.js';
import {
  MINI_ACT_BASE, SLOT_STU_PAGES, stuPagesForSlot, applyMiniPointer, pointTimePressKey,
} from '../src/game/rop3/minigames/touch.js';
import {
  loadWorld, newSession, drainToBoundary, frame, ROP3_TRIGGER_OKKEY,
} from './fixtures/rop3-routes/lib.mjs';

/* ---------- helpers ---------- */

function syntheticSession({ conds, funcs, header }) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    ...(header ? { header } : {}),
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: null,
  });
}

/** op23 '17 id back' dispatched from event chunk 1 → stage 1 yields; the
 *  NEXT tickEvent frame launches. The entry chunk 0 (function 0, empty) stays
 *  separate so a minigame exit that re-enters the origin does not re-launch. */
function launchViaVm(id, back = 0xff, { runningClock = false } = {}) {
  const g = syntheticSession({ conds: ['00', '01'], funcs: ['', `17${id.toString(16).padStart(2, '0')}${back.toString(16).padStart(2, '0')}`] });
  if (runningClock) g.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  g.enterMap(0);
  assert.equal(g.wait, null, 'the entry chunk leaves the room idle');
  g.dispatchEvent(ROP3_TRIGGER_OKKEY, 1);
  assert.equal(g.wait, 'yield', 'op23 stage 1 (Token_get(2)) yields the frame');
  g.tick();
  assert.equal(g.wait, 'minigame', 'tickEvent case 0x17 ran MiniGame_LoadMiniGame');
  assert.equal(g.pendingRequest.type, 'minigame');
  assert.equal(g.pendingRequest.slot, id);
  assert.equal(g.pendingRequest.loadWhat, 6);
  return g;
}

/** Drive a game launch→done; throws if the scripted inputs don't reach exit. */
function playToOutcome(id, ctx, inputs, back = 0xff) {
  const vm = launchViaVm(id, back);
  let state = createMiniGame(id, { nowMs: 0, ...ctx });
  for (const inp of inputs) {
    const r = stepMiniGame(state, inp);
    state = r.state;
    if (r.done) return { vm, state, done: true };
  }
  throw new Error(`slot ${id}: scripted inputs never reached the exit (popup=${state.popup}, done=${state.done})`);
}

/** The exact switch byte written by the exit — via the REAL VM's
 *  resolveMinigame — plus the parked/resumed interpreter proof. */
function roundTrip(id, ctx, inputs, { outcome, bit }, back = 0xff) {
  const { vm, state, done } = playToOutcome(id, ctx, inputs, back);
  assert.equal(done, true, `slot ${id}: script must reach the exit`);
  assert.equal(state.success, outcome === 'success', `slot ${id} ${outcome}: layer verdict`);
  assert.equal(vm.wait, 'minigame', 'the interpreter stayed PARKED while the game owned the frame');
  vm.resolveMinigame({ id, outcome });
  const ev = vm.effects.filter((e) => e.type === 'minigameResult').pop();
  assert.equal(ev.minigameId, id);
  assert.equal(ev.flagSet, bit, `slot ${id} ${outcome}: exact switch byte`);
  if (bit !== null) {
    assert.equal(getSwitchEventRop3(vm.game, bit), 1, `switch event ${bit} latched`);
    const other = (outcome === 'success' ? FAIL_SWITCH : SUC_SWITCH)[id];
    if (other !== 0xff) assert.equal(getSwitchEventRop3(vm.game, other), 0, 'the OTHER verdict bit stays clear');
  }
  assert.equal(vm.mapId, 0, 'origin room re-entered (ExitMiniGame _mapToLoad = _curMapNum + setLoadWhat(4))');
  assert.equal(vm.game.miniIdx, id, '_iCurMiniIdx retained (ExitMiniGame @0x7d538 / Finalize @0x7d444 never store it)');
  assert.equal(vm.wait, 'loader', 'ExitMiniGame only REQUESTS loader4 @0x7d5a0 (tail MiniGame_Finalize @0x7d444)');
  vm.tick(50); // LoadFrame_Process + Finalize re-enters the origin, then its Render
  assert.equal(vm.mapId, 0, 'the loader frame re-entered the origin room');
  assert.equal(vm.wait, null, 'the origin entry ran on the loader frame; the room is idle again');
  return vm;
}

const tick = (frames = 1, nowMs = 0) => ({ type: 'tick', frames, nowMs });
const gateOK = KEY.OK; // dismiss a result card = ExitMiniGame(1|0)

/* ---------- the pinned table ---------- */

test('rop3 minigame table: 16 slots pinned from the binary dispatch tables, byte-identical to the registry freeze', () => {
  assert.equal(SLOT_TABLE.length, 16);
  // SUC/FAIL bytes as re-read from @0xa8114 / @0xa8124 (contract.js header).
  assert.deepEqual([...SUC_SWITCH], [51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
  assert.deepEqual([...FAIL_SWITCH], [0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);
  // the registry's frozen copy (what resolveMinigame reads) must agree:
  assert.deepEqual([...ROP3_PACK.minigames.successSwitches], [...SUC_SWITCH]);
  assert.deepEqual([...ROP3_PACK.minigames.failureSwitches], [...FAIL_SWITCH]);
  assert.equal(ROP3_PACK.minigames.maxId, 15);
  assert.equal(ROP3_MINIGAME_TABLE.maxId, 15);
  assert.deepEqual([...ROP3_MINIGAME_TABLE.noTimerPause], [1, 12]);
  // families per slot — agreement of the five re-read tables:
  assert.deepEqual(SLOT_TABLE.map((r) => r.family), [
    'Ana', 'Peek', 'Light', 'Light', 'Digi', 'Digi', 'Press', 'Press', 'Release', 'Release',
    'Grasp', 'Puzzle', 'Peek', 'Ana', 'Ana', 'Ana',
  ]);
  assert.deepEqual(SLOT_TABLE.map((r) => r.successBit), SUC_SWITCH.map((b) => (b === 0xff ? null : b)));
  assert.deepEqual(SLOT_TABLE.map((r) => r.failBit), FAIL_SWITCH.map((b) => (b === 0xff ? null : b)));
  // anchors settle the numbering: the two no-timer-pause ids are exactly the
  // two bare-return CheckSucFail entries, both switch-less peeks.
  for (const s of [1, 12]) {
    assert.equal(SLOT_TABLE[s].noTimerPause, true);
    assert.equal(SLOT_TABLE[s].check, '0x7b38c(return1)');
  }
  // case-0 of the KeyProc table is Ana's handler @0x7da6c, NOT the default
  // arm at addls+4 (@0x7d7d8 → 0x7d8b4 consume) — the trap, avoided:
  assert.equal(describeSlot(0).keys, '0x7da6c');
  // dial cell mapping: (d+9)%10 — the 0x7b3bc smull magic:
  assert.deepEqual([1, 2, 4, 5].map(dialCell), [0, 1, 3, 4]);
});

test('fail-closed: unknown minigame id THROWS at both seams (never silently succeeds)', () => {
  for (const bad of [16, 61, -1, 3.5, '4', null]) {
    assert.throws(() => describeSlot(bad), RangeError, `describeSlot(${String(bad)})`);
    assert.throws(() => createMiniGame(bad, { rng: (lo) => lo, answer: [1, 1, 1, 1] }), RangeError, `createMiniGame(${String(bad)})`);
  }
  // the id-61 site (scene 3, the known broken request) still latches nothing:
  const vm61 = syntheticSession({ conds: ['00'], funcs: ['173dff'] }); // op23 id 61 (0x3d), back −1
  vm61.enterMap(0);
  vm61.tick();
  assert.equal(vm61.wait, 'minigame', 'the VM latches the request like native (tables take their default arms)');
  assert.throws(() => vm61.resolveMinigame({ id: 61, outcome: 'success' }), RangeError,
    'resolveMinigame refuses slot 61 (registry maxId 15) — an unknown id can never auto-succeed');
  assert.equal(getSwitchEventRop3(vm61.game, 51), 0);
});

/* ---------- Ana (slots 0/13/14/15) ---------- */

/** Cursor walk on the dial (0x7da6c chain — cursor id is linear over the
 *  2-column × 5-row column-major grid the render maps as X[i/5], Y[i%5]):
 *  DOWN/UP change the column, RIGHT drops row1→row2 (+5, same column), LEFT
 *  climbs (−5); DOWN at column 4 ARMS submit (0x7dc0c); then OK judges. */
function dialKeys(cells) {
  const keys = [];
  let cur = 0;
  const move = (to) => {
    while (cur !== to) {
      const row = cur >= 5 ? 1 : 0;
      const trow = to >= 5 ? 1 : 0;
      if (row === 0 && trow === 1) { keys.push(KEY.RIGHT); cur += 5; }
      else if (row === 1 && trow === 0) { keys.push(KEY.LEFT); cur -= 5; }
      else if (cur < to) { keys.push(KEY.DOWN); cur += 1; }
      else { keys.push(KEY.UP); cur -= 1; }
    }
  };
  for (const cell of cells) { move(cell); keys.push(KEY.OK); }
  const base = cur >= 5 ? 5 : 0;
  move(base + 4);
  keys.push(KEY.DOWN, KEY.OK);          // arm (DOWN at col4) then submit
  return keys;
}

test('ana slot 0 (random dial): code submit wins bit 51 through the REAL VM; wrong submit FAIL[0]=ff latches NOTHING', () => {
  const code = [1, 2, 4, 5];
  roundTrip(0, { answer: code }, [gateOK, ...dialKeys(code.map(dialCell)), gateOK], { outcome: 'success', bit: 51 });
  roundTrip(0, { answer: code }, [gateOK, ...dialKeys([0, 2, 4, 6]), gateOK], { outcome: 'failure', bit: null });
});

test('ana slot 13 (static {2,4,6,9} → cells {1,3,5,8}): win latches 69, wrong submit latches FAIL 70', () => {
  assert.deepEqual(SLOT_TABLE[13].params.code, [2, 4, 6, 9]);
  assert.deepEqual(SLOT_TABLE[13].params.code.map(dialCell), [1, 3, 5, 8]);
  roundTrip(13, {}, [gateOK, ...dialKeys([1, 3, 5, 8]), gateOK], { outcome: 'success', bit: 69 });
  roundTrip(13, {}, [gateOK, ...dialKeys([0, 2, 4, 6]), gateOK], { outcome: 'failure', bit: 70 });
});

test('ana slots 14/15: static rows of _iAnalogKey_0 @0xa8138; bits 71/72 and 73/74', () => {
  assert.deepEqual(SLOT_TABLE[14].params.code, [7, 6, 2, 5]);
  assert.deepEqual(SLOT_TABLE[15].params.code, [2, 5, 4, 7]);
  roundTrip(14, {}, [gateOK, ...dialKeys(SLOT_TABLE[14].params.code.map(dialCell)), gateOK], { outcome: 'success', bit: 71 });
  roundTrip(15, {}, [gateOK, ...dialKeys(SLOT_TABLE[15].params.code.map(dialCell)), gateOK], { outcome: 'success', bit: 73 });
  roundTrip(15, {}, [gateOK, ...dialKeys([0, 1, 2, 3]), gateOK], { outcome: 'failure', bit: 74 });
});

test('ana input model: UP disarms first (0x7da8c), count caps at 4 — at count 4 only an already-set cell reacts (0x7dd3c); slot 0 REFUSES to launch without the persisted answer', () => {
  assert.throws(() => createMiniGame(0, {}), /requires ctx.answer/);
  let g = createMiniGame(13, {});
  g = stepMiniGame(g, KEY.OK).state;                             // close the intro card first
  for (let i = 0; i < 4; i += 1) { g = stepMiniGame(g, KEY.OK).state; g = stepMiniGame(g, KEY.DOWN).state; } // cells 0..3 lit, cursor 4
  assert.equal(g.count, 4);
  g = stepMiniGame(g, KEY.DOWN).state;               // cursor 4 → armed (0x7dc0c)
  assert.equal(g.armed, 1);
  g = stepMiniGame(g, KEY.UP).state;                 // armed → UP only DISARMS (0x7da94), never moves
  assert.equal(g.armed, 0);
  assert.equal(g.cursor, 4, 'the UP disarm branch returns before the column walk');
  g = stepMiniGame(g, KEY.UP).state;                 // disarmed: cursor%5!=0 → 4→3
  assert.equal(g.cursor, 3);
  g = stepMiniGame(g, KEY.OK).state;                 // count==4, cursor 3 IS set → un-toggle (0x7dd48→0x7dcec)
  assert.equal(g.count, 3);
  g = stepMiniGame(g, KEY.DOWN).state;               // back to 4 (unset), count<4 → plain toggle
  g = stepMiniGame(g, KEY.OK).state;
  assert.equal(g.count, 4);
});

/* ---------- Light (slots 2/3) ---------- */

function lightPresses(combos) {
  const keys = [];
  let cur = 0;
  for (const c of combos) {
    // RIGHT is the forward shift: table @0x7ca2c → `b 0x7cb1c` → shiftCurSel3
    // @0x772fc `cmn r2,#4; beq 0x77324` (add). move-back-means: this helper
    // once shifted with KEY.DOWN, pinning the table misread — native entry
    // @0x7ca34 (idx3, DOWN −2) is `b 0x7cb18` = `pop {r4, pc}`: consumed, the
    // combo never moves.
    while (cur !== c) { keys.push(KEY.RIGHT); cur = (cur + 1) % 6; } // combo shift (0x7cb1c)
    keys.push(KEY.OK);                                              // pressSelect (0x7cb30)
  }
  return keys;
}

test('light: UNIT_GROUP/PUZ_UNIT read from the binary make combos {0,2,3} solve variant 0 → bit 52; slot 3 row set {2,3} → bit 53', () => {
  assert.deepEqual([...UNIT_GROUP[0]], [0, 1, 15, 3, 4, 5]);
  const xor = (units) => units.reduce((acc, u) => acc.map((v, i) => v ^ PUZ_UNIT[u][i]), new Array(16).fill(0));
  assert.equal(xor([UNIT_GROUP[0][0], UNIT_GROUP[0][2], UNIT_GROUP[0][3]]).every((b) => b !== 0), true);
  assert.equal(xor([UNIT_GROUP[2][0], UNIT_GROUP[2][3], UNIT_GROUP[2][4], UNIT_GROUP[2][5]]).every((b) => b !== 0), true);
  // rng draws the variant: slot 2 rng(0,1)→0 (row 0), slot 3 rng(2,3)→2 (row 2):
  roundTrip(2, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 2, 3]), gateOK], { outcome: 'success', bit: 52 });
  roundTrip(3, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 3, 4, 5]), gateOK], { outcome: 'success', bit: 53 });
});

test('light slot 2: five misses exhaust the attempts → SetPop(2) → FAIL[2]=0xff → NO bit (retry is by re-approach)', () => {
  const { vm, state } = playToOutcome(2, { rng: (lo) => lo }, [gateOK, ...lightPresses([0, 1, 2, 3, 4]), gateOK]);
  assert.equal(state.success, false);
  vm.resolveMinigame({ id: 2, outcome: 'failure' });
  assert.equal(vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  for (const b of [51, 52, 53]) assert.equal(getSwitchEventRop3(vm.game, b), 0);
});

/* ---------- Digi (slots 4/5) — the frame-counted echo ---------- */

const digiKeyFor = (v) => (v <= 8 ? 0x31 + v : v === 9 ? 0x2a : v === 10 ? 0x30 : 0x23);

function scriptedRng(seed = 0) {
  let n = seed;
  return (lo, hi) => lo + (n++ % (hi - lo + 1)); // successive values — no adjacent repeats
}

function digiRun(state, { wrongFirst = false } = {}) {
  let f = 0;
  let out = state;
  const echoes = [];
  for (let round = 0; round < 3; round += 1) {
    while (out.phase !== 3) out = stepMiniGame(out, tick(1, (f += 1))).state;
    echoes.push(out.cmd.slice(0, out.len));
    for (let i = 0; i < out.len; i += 1) {
      const v = wrongFirst && i === 0 ? (out.cmd[0] + 1) % 12 : out.cmd[i];
      out = stepMiniGame(out, digiKeyFor(v)).state;
    }
    out = stepMiniGame(out, tick(1, (f += 1))).state; // the renderer tail judges
    if (out.popup !== POPUP.PLAY) break;
  }
  return { out, echoes, frames: f };
}

// gState+3..9 is the 7-byte command buffer (Digi_CreateNumber @0x7a488 fills
// it with −1 first); the echo is its first `len` bytes. The input window opens
// after 4 idle + 4 prompt + 5·len playback frames (Digi_Render tail
// @0x7c520/@0x7c4d4, Unicorn-proven in rop3-parity-minigames) — move-back-
// means: this test once pinned 8+5·(len+1), five frames late (P3-DIGI-PHASE).
test('digi slot 4: intro close arms round 0 (PopKeyProc 0x7d634); three clean echoes (len 3→4→5) win bit 54; the input window opens ONLY at frame 8+5·len and digits before it are rejected', () => {
  const vm = launchViaVm(4);
  let state = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.popup, POPUP.PLAY);
  assert.equal(state.round, 0);
  assert.deepEqual(state.cmd.slice(0, state.len), [0, 1, 2], 'CreateRanNum(0,11) rolls 3 digits for round 0');
  assert.deepEqual(state.cmd.slice(state.len), [-1, -1, -1, -1], 'the rest of the 7-byte buffer stays −1 (0x7a4b8)');
  assert.equal(stepMiniGame(state, 0x31).state.pos, 0, 'phase 0 rejects pad digits (0x7d82c cmp #3)');
  const echoes = [];
  let f = 0;
  for (let round = 0; round < 3; round += 1) {
    let opened = 0;
    while (state.phase !== 3) { state = stepMiniGame(state, tick(1, (f += 1))).state; opened += 1; }
    // rounds 1/2: the judging frame's StartNew @0x7b4f8 runs inside Digi_Render,
    // whose tail @0x7c520 already counts that frame as idle tick 1.
    assert.equal(opened, (round === 0 ? 8 : 7) + 5 * state.len, `round ${round}: input opens at exactly ${round === 0 ? 8 : 7}+5·len frames — never wall-clock`);
    echoes.push(state.cmd.slice(0, state.len));
    for (const d of state.cmd.slice(0, state.len)) state = stepMiniGame(state, digiKeyFor(d)).state;
    state = stepMiniGame(state, tick(1, (f += 1))).state; // the renderer tail judges (0x7c7dc)
  }
  assert.deepEqual(echoes, [[0, 1, 2], [3, 4, 5, 6], [7, 8, 9, 10, 11]], 'rounds echo len 3,4,5');
  assert.equal(state.popup, POPUP.SUCCESS, 'round 2 (round>1) match → SetPop(1) (0x7b4f0 bgt)');
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.done, true);
  vm.resolveMinigame({ id: 4, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 54), 1);
  assert.equal(getSwitchEventRop3(vm.game, 55), 0);
});

test('digi slot 4: one wrong echo → SetPop(2) → FAIL 55, never auto-succeeds (and CLR is NOT an exit here — refuted by the @0x7d81c chain)', () => {
  const vm = launchViaVm(4);
  let state = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;
  const { out } = digiRun(state, { wrongFirst: true });
  assert.equal(out.popup, POPUP.FAILURE);
  const stillIn = stepMiniGame(out, KEY.CLR).state; // result gate DOES accept CLR (0x7d65c path) → exits
  assert.equal(stillIn.done, true);
  assert.equal(stillIn.success, false);
  vm.resolveMinigame({ id: 4, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 55), 1);
  assert.equal(getSwitchEventRop3(vm.game, 54), 0);
});

test('digi slot 5 (dead slot): len base 5 → echoes 5,6,7; bits 56/57; never launched per the op23 histogram', () => {
  assert.equal(SLOT_TABLE[5].params.neverLaunched, true);
  let st = createMiniGame(5, { rng: scriptedRng(0), nowMs: 0 });
  st = stepMiniGame(st, gateOK).state;
  assert.equal(st.len, 5);
  assert.deepEqual(st.cmd.slice(0, st.len), [0, 1, 2, 3, 4]);
  const { out } = digiRun(st, { wrongFirst: true });
  assert.equal(out.popup, POPUP.FAILURE);
  const vm = launchViaVm(5);
  vm.resolveMinigame({ id: 5, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 57), 1);
});

/* ---------- Press / Release — the two clocks must not trade places ---------- */

test('press slot 6: +6 per press, clamp→100 wins bit 58; decay is −3 per 9 render FRAMES (not ms), expiry is WALL CLOCK', () => {
  roundTrip(6, {}, [gateOK, ...Array.from({ length: 17 }, () => KEY.OK), gateOK], { outcome: 'success', bit: 58 });

  const vm = launchViaVm(6, 0xff, { runningClock: true });
  assert.equal(vm.game.timer2.paused, true, 'id 6 pauses the room clock (LoadMiniGame @0x7d068)');
  let state = createMiniGame(6, { nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;                    // intro close starts the countdown (0x7d6b0)
  assert.equal(state.timer.paused, false);
  for (let i = 0; i < 16; i += 1) state = stepMiniGame(state, KEY.OK).state;
  assert.equal(state.gauge, 96, '16 presses × +6 ([st+3]=6 @0x7e568)');
  for (let i = 0; i < 8; i += 1) state = stepMiniGame(state, tick(1, 0)).state; // 8 FRAMES, zero wall clock
  assert.equal(state.gauge, 96, '[st+1] counts 8→0; decay fires on the WRAP frame');
  state = stepMiniGame(state, tick(1, 0)).state;                // 9th frame
  assert.equal(state.gauge, 93, 'wrap: reload 8 + gagePlus(−3) (0x7bc68..0x7bc74) — frame-counted');
  state = stepMiniGame(state, { type: 'tick', frames: 1, nowMs: 10001 }).state; // expiry on frame 10
  assert.equal(state.popup, POPUP.FAILURE, 'Press_drawTimer @0x7bc9c tail → CheckSucFail → SetPop(2) at 10000 ms');
  state = stepMiniGame(state, gateOK).state;
  assert.equal(state.done, true);
  vm.resolveMinigame({ id: 6, outcome: 'failure' });
  assert.equal(getSwitchEventRop3(vm.game, 59), 1);
  assert.equal(getSwitchEventRop3(vm.game, 58), 0);
});

test('press slot 7: +4 per press — 25 mashes land EXACTLY 100 with NO verdict, the 26th pops success → bit 60 (FAIL 61)', () => {
  // gagePlus @0x7b684 stores the s8 sum FIRST, then @0x7b6bc `cmp r1,#0x64`
  // / @0x7b6c0 `bxle lr` — a sum of exactly 100 RETURNS without judging; the
  // CheckSucFail tail `b 0x7b2f4` @0x7b6cc only runs when the sum EXCEEDS
  // 100. move-back-means: this script once won on 25 presses, pinning the
  // old ==100-pops verdict.
  let state = createMiniGame(7, { nowMs: 0 });
  state = stepMiniGame(state, gateOK).state;                              // intro close
  for (let i = 0; i < 25; i += 1) state = stepMiniGame(state, KEY.OK).state;
  assert.equal(state.gauge, 100, '25×4 = exactly 100');
  assert.equal(state.popup, POPUP.PLAY, 'no verdict at exactly 100 (bxle lr @0x7b6c0)');
  state = stepMiniGame(state, KEY.OK).state;                              // 100+4 = 104 → clamp + judge
  assert.equal(state.gauge, 100, 'stored clamped to 100 (@0x7b6c4/0x7b6c8)');
  assert.equal(state.popup, POPUP.SUCCESS, 'the 26th press pops the success card (CheckSucFail @0x7b440 beq → SetPop(1))');
  roundTrip(7, {}, [gateOK, ...Array.from({ length: 26 }, () => KEY.OK), gateOK], { outcome: 'success', bit: 60 });
  roundTrip(7, {}, [gateOK, ...Array.from({ length: 24 }, () => KEY.OK), { type: 'tick', frames: 1, nowMs: 8001 }, gateOK], { outcome: 'failure', bit: 61 });
});

test('release slot 8: OK-hold adds +3 per frame (keyup clears the @0xbcae0 stamp); win 62, timeout 63; slot 9 = 8 s', () => {
  roundTrip(8, {}, [gateOK, KEY.OK, { type: 'tick', frames: 40, nowMs: 900 }, gateOK], { outcome: 'success', bit: 62 });
  roundTrip(8, {}, [gateOK, KEY.OK, { type: 'keyup', key: KEY.OK }, tick(1, 1), { type: 'tick', frames: 1, nowMs: 10001 }, gateOK], { outcome: 'failure', bit: 63 });
  roundTrip(9, {}, [gateOK, KEY.OK, { type: 'tick', frames: 40, nowMs: 700 }, gateOK], { outcome: 'success', bit: 64 });
  roundTrip(9, {}, [gateOK, { type: 'tick', frames: 1, nowMs: 8001 }, gateOK], { outcome: 'failure', bit: 65 });
});

/* ---------- Grasp (slot 10) — the render-time swap ---------- */

function graspScript() {
  const keys = [];
  const tiles = GRASP_ARRAY.map((_, i) => i);
  let cur = 0;
  const move = (to) => {
    while (cur !== to) {
      if (cur % 4 > to % 4) { keys.push(KEY.LEFT); cur -= 1; }
      else if (cur % 4 < to % 4) { keys.push(KEY.RIGHT); cur += 1; }
      else if (cur + 4 <= 15 && to >= cur + 4) { keys.push(KEY.DOWN); cur += 4; }
      else if (cur - 4 >= 0 && to <= cur - 4) { keys.push(KEY.UP); cur -= 4; }
      else throw new Error('grasp move: unreachable cell');
    }
  };
  for (let i = 0; i < 16; i += 1) {
    if (tiles[i] === GRASP_ARRAY[i]) continue;
    const p = tiles.indexOf(GRASP_ARRAY[i]);
    move(i); keys.push(KEY.OK);           // pick A (held = cursor, 0x7db08)
    move(p); keys.push(KEY.OK);           // request swap: [st+0x12]=2 — APPLIED RENDER-TIME
    const t = tiles[i]; tiles[i] = tiles[p]; tiles[p] = t;
    keys.push(tick(1, 1));
  }
  return keys;
}

test('grasp slot 10: solving to GRASP_ARRAY latches bit 66; CLR is ExitMiniGame(0) with FAIL[10]=0xff → NO bit', () => {
  assert.deepEqual([...GRASP_ARRAY], [0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]); // @0xa050c
  assert.equal(graspRealImgIdx(3), 1);   // @0x78d30 verbatim table (dup rows included)
  assert.equal(graspRealImgIdx(2), 2);
  roundTrip(10, {}, [...graspScript(), gateOK], { outcome: 'success', bit: 66 });
  const r = playToOutcome(10, {}, [KEY.CLR]);
  assert.equal(r.state.success, false);
  r.vm.resolveMinigame({ id: 10, outcome: 'failure' });
  assert.equal(r.vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

test('grasp swap timing: the second OK only SETS the stage — the swap and the verdict land on the NEXT render tick (0x7cb44 render-time)', () => {
  let st = createMiniGame(10, {});
  st = stepMiniGame(st, KEY.OK).state;                    // held=0
  st = stepMiniGame(st, KEY.DOWN).state;                  // cursor 4
  st = stepMiniGame(st, KEY.OK).state;                    // stage 2 — NOT yet applied
  assert.deepEqual(st.tiles.slice(0, 5), [0, 1, 2, 3, 4], 'no swap on the key frame');
  st = stepMiniGame(st, tick(1, 1)).state;
  assert.deepEqual(st.tiles.slice(0, 5), [4, 1, 2, 3, 0], 'swapped on the render tick');
});

/* ---------- Puzzle (slot 11) — key-time slide ---------- */

const PUZZLE_SOLUTION_ROW0 = [5, 4, 7, 8, 5, 4, 1, 0, 3, 6, 7, 4, 1, 2, 5, 4, 3, 0, 1, 4, 3, 6, 7, 8]; // @0xa04cc row 0, BFS-reversed

test('puzzle slot 11: legal slides only (MovCheck @0x7b588), solved board latches 67, CLR give-up latches nothing', () => {
  assert.equal(PUZZLE_SOLUTION_ROW0.length, 24);
  const inputs = [gateOK, ...PUZZLE_SOLUTION_ROW0.map((m) => 0x31 + m), gateOK];
  const { vm, state } = playToOutcome(11, { start: PUZ_GROUP[0] }, inputs);
  assert.equal(state.success, true);
  assert.deepEqual([...state.tiles], [0, 1, 2, 3, 4, 5, 6, 7, 99]);
  vm.resolveMinigame({ id: 11, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 67), 1);
  // illegal slides (not blank-adjacent) do nothing:
  let st = createMiniGame(11, { start: PUZ_GROUP[0] });
  const before = st.tiles.join();
  st = stepMiniGame(st, 0x31).state; // cell 0, blank at 8 — illegal
  assert.equal(st.tiles.join(), before);
  const r = playToOutcome(11, { start: PUZ_GROUP[0] }, [gateOK, KEY.CLR]);
  assert.equal(r.state.success, false);
  r.vm.resolveMinigame({ id: 11, outcome: 'failure' });
  assert.equal(r.vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
});

/* ---------- Peeks (slots 1/12) ---------- */

test('peeks: slot 1 CLR exits via SUCCESS, slot 12 via FAILURE (the documented asymmetry) — both latch NOTHING; the peek leaves the room clock RUNNING', () => {
  const v1 = launchViaVm(1);
  const r1 = stepMiniGame(createMiniGame(1, { answer: [0, 5, 1, 2] }), KEY.CLR);
  assert.equal(r1.done, true);
  assert.equal(r1.state.success, true, '0x7da60 mov r0,#1 → Exit(1)');
  v1.resolveMinigame({ id: 1, outcome: 'success' });
  assert.equal(v1.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  const vm = syntheticSession({ conds: ['00'], funcs: ['170cff'] });
  vm.game.timer2 = { limitMs: 60000, elapsedMs: 0, paused: false, loaded: true };
  vm.enterMap(0);
  vm.tick();
  assert.equal(vm.wait, 'minigame');
  assert.equal(vm.game.timer2.paused, false, 'LoadMiniGame @0x7d068 cmp #0xc/cmpne #1: ids {1,12} do not pause the clock');
  const r12 = stepMiniGame(createMiniGame(12, {}), KEY.CLR);
  assert.equal(r12.state.success, false, '0x7d8d8 mov r0,#0 → Exit(0)');
  vm.resolveMinigame({ id: 12, outcome: 'failure' });
  assert.equal(vm.effects.filter((e) => e.type === 'minigameResult').pop().flagSet, null);
  for (let b = 51; b <= 74; b += 1) assert.equal(getSwitchEventRop3(vm.game, b), 0, 'peek exits latch no bits');
});

/* ---------- the NEW battle pair (op46/op47) ---------- */

test('battle pair: full lifecycle — start creates i/MGR_BATTLE + the byte model, textbox ops RESTART it, end releases; zero blocking, zero switches', () => {
  const vm = syntheticSession({ conds: ['00'], funcs: ['2f2e'] }); // op47 then op46
  vm.enterMap(0);
  assert.equal(vm.wait, null, 'both handlers return 1 (CONT) — the pair never suspends the interpreter');
  const kinds = vm.effects.filter((e) => e.type === 'battleStart' || e.type === 'battleEnd').map((e) => e.type);
  assert.deepEqual(kinds, ['battleStart', 'battleEnd']);
  assert.equal(vm.game.battle, null, 'the VM released it on op46 (seam)');
  // byte-accurate overlay model driven from the VM effect stream (module mirrors
  // @0x4a0ec/@0x48a78 exactly — including that BOTH halves write +0x76 = −1):
  const ov = battle.battleOverlayFromEffects([
    { type: 'battleStart' },
    { type: 'textbox', battle: 'two' },  // setTextBox_BattleTwo @0x4a2c0 embeds end+start
  ]);
  assert.equal(ov.active, true);
  assert.equal(ov.gbm, 'i/MGR_BATTLE');
  assert.equal(ov.facesReleased, 3, 'releaseAllFaceData runs on start, on end, and on the box restart');
  battle.applyBattleStart(ov);
  assert.equal(ov.gbm, 'i/MGR_BATTLE', 'create is guarded (0x4a108 cmp r3,#0 / bne) — no double alloc');
  assert.equal(ov.uiKind, -1, '+0x76 = 0xff (mvn r1,#0) — the ACTIVE-UI-KIND byte, not a literal 1');
  const plan = battle.describeRoP3BattleDraw(ov, {});
  assert.equal(plan.draws[0].op, 'battleGra');
  assert.equal(plan.draws[0].src, 'i/MGR_BATTLE');
  battle.applyBattleEnd(ov);
  assert.equal(ov.gbm, null, 'Gbm_ReleaseGbmData @0x4a890');
  assert.equal(ov.active, false);
  assert.equal(battle.describeRoP3BattleDraw(ov, {}), null, 'inactive overlay paints nothing');
  // termination is scripted; nothing writes back:
  assert.equal(vm.game.swEventBytes.every((b) => b === 0), true, 'battle ops latch no event bits, ever');
});

test('battle pair on the corpus: op47/op46 are width 0 and the scene walks through the pair with zero halts, waits included', () => {
  const vm = syntheticSession({ conds: ['00'], funcs: ['2e2f'] }); // end-before-start (also shipped: scene 91 has 4 chunk-leading ends)
  vm.enterMap(0);
  assert.equal(vm.error, null, 'zero halts walking through the pair');
  assert.equal(vm.game.battle.active, true, 'the second op47 re-armed the overlay (scripted lifecycle)');
});

/* ---------- the request-and-resume round trip, end to end ---------- */

test('op23/op46/op47 seam against the REAL VM: suspend is honest (ticks stay parked), resume re-enters the origin, and the latched bit gates a re-launch', () => {
  const vm = launchViaVm(11, 0x0b); // scene 85's only backIdx-11 request
  assert.equal(vm.pendingRequest.backImgIdx, 11);
  // several ticks must NOT advance the world or un-park the interpreter:
  for (let i = 0; i < 5; i += 1) vm.tick();
  assert.equal(vm.wait, 'minigame', 'the minigame owns the frame (LoadFrame 6)');
  assert.equal(vm.pendingRequest.slot, 11);
  let st = createMiniGame(11, { start: PUZ_GROUP[0] });
  st = stepMiniGame(st, gateOK).state; // close the intro first
  for (const m of PUZZLE_SOLUTION_ROW0) st = stepMiniGame(st, 0x31 + m).state;
  assert.equal(st.popup, POPUP.SUCCESS);
  st = stepMiniGame(st, gateOK).state;
  assert.equal(st.done, true);
  vm.resolveMinigame({ id: 11, outcome: 'success' });
  assert.equal(getSwitchEventRop3(vm.game, 67), 1);
  // ExitMiniGame only requests loader4; the loader frame re-enters the origin
  // and runs its entry chunk (here empty). A fresh request still re-launches:
  // natively the entry gate that guards op23 is script-side, and the latched
  // bit is the resume signal the conditions watch.
  assert.equal(vm.wait, 'loader');
  vm.tick();
  assert.equal(vm.wait, null, 'the loader frame re-entered the origin room');
  vm.dispatchEvent(ROP3_TRIGGER_OKKEY, 1);
  assert.equal(vm.wait, 'yield');
  vm.tick();
  assert.equal(vm.wait, 'minigame', 'the tail re-launched — exactly why scripts gate on the latched bit');
  const battleVm = syntheticSession({ conds: ['00'], funcs: ['2f2e2f'] });
  battleVm.enterMap(0);
  assert.deepEqual(battleVm.effects.filter((e) => e.type.startsWith('battle')).map((e) => e.type),
    ['battleStart', 'battleEnd', 'battleStart']);
});

/* ---------- alpha domains ---------- */

test('alpha: every painted alpha carries its domain in the FIELD NAME; the legacy shapes throw', () => {
  const f = rop3AlphaPct(0x12, 'band');
  assert.equal(f, 0.18, '0x12 in the percent slot is 18% (NOT 18/255 — the old mis-scale)');
  assert.notEqual(f, 0x12 / 255);
  assert.equal(rop3AlphaFraction({ alpha255: 0x5a }, 'popImg'), 0x5a / 255); // GM_DrawEffect byte
  assert.throws(() => rop3AlphaFraction({ alphaPct: 0xff }, 'band'), RangeError, '0xff in a percent slot wraps to 138/255 natively — scrambled, must throw here');
  assert.throws(() => rop3AlphaFraction({ alpha: 0x12 }, 'legacy'), RangeError, 'a bare `alpha` field declares no domain');
  assert.throws(() => rop3AlphaFraction({ alphaPct: 50, alpha255: 128 }, 'mixed'), RangeError);
});

// move-back-means: these two tests once pinned a non-native plan (black fill,
// room, an 18 % top band of 60 px, a HUD step, a Map_getDPY *scroll* of the
// imb). MiniGame_Render @0x7dd98 really draws FillRectRGB(0,0,W,H) → the room
// image → DM_FillRectAlphaRGB(0,0,W,H, 0x3c = 60 %, 0) over the WHOLE LCD
// (0x7de84 `mov ip,#0x3c`, h = [_lcdG+0x4e]) → the imb (slots {0,13,14,15} at
// (ox, Map_getDPY) anchor 0x11, {4,5} skipped, else (ox,oy) anchor 0x12) —
// no GameFrame_drawUI. Unicorn-proven in rop3-parity-minigames.
test('painter: MiniGame_Render frame order, slot {4,5} imb exclusion, {0,13,14,15} imb at Map_getDPY, touch-bank popup texts — all domain-named alphas', () => {
  const base = createMiniGame(4, { rng: scriptedRng(0), backImgIdx: 4, showY: 45 });
  const p4 = describeRoP3MinigameDraw(stepMiniGame(base, tick(1, 50)).state, { roomImage: 'mt/IMG_M_02' });
  assert.deepEqual(p4.draws.slice(0, 3).map((d) => d.k), ['fill', 'img', 'fillA']);
  assert.deepEqual(p4.draws[0], { k: 'fill', x: 0, y: 0, w: 240, h: 400, rgb: 0 });
  assert.deepEqual(p4.draws[1], { k: 'img', src: 'room', c: 0, x: 120, y: 45, anchor: 0x11 });
  assert.deepEqual(p4.draws[2], { k: 'fillA', x: 0, y: 0, w: 240, h: 400, alphaPct: 60, rgb: 0 });
  assert.deepEqual(p4.draws[3], { k: 'img', src: 'i/IMG_MINI_B_04', c: 0, x: 120, y: 194, anchor: 0x12 }, 'MiniGame_Render skips the imb for {4,5}; Digi_Render @0x7c344 draws it at (ox, oy−6)');
  const texts = (bank, i) => (bank === 0xb ? ['아날로그 도어락', '자물쇠의;네 자리 번호를 입력하라!', '---'][i] : 'WRONG BANK');
  const a0 = createMiniGame(0, { answer: [1, 2, 4, 5], backImgIdx: 0, dpy: 45, texts });
  const p0 = describeRoP3MinigameDraw(stepMiniGame(a0, tick(1, 50)).state, {});
  assert.deepEqual(p0.draws[3], { k: 'img', src: 'i/IMG_MINI_B_00', c: 0, x: 120, y: 45, anchor: 0x11 });
  const titles = p0.draws.filter((d) => d.k === 'textOutline' || d.k === 'text');
  assert.deepEqual(titles.map((d) => d.text), [[0xb, 0], [0xb, 1], [0xb, 2]], 'DrawPopUp reads t/T_TOUCH_MINI (bank 0xb) on the touch build');
  assert.equal(titles[2].y, 154 + 10 + 2 * 16, 'body2 y = body1 y + 10 + lines·(HEIGHT_HAN+5)');
  for (const plan of [p4, p0]) {
    for (const d of plan.draws) {
      for (const [k, v] of Object.entries(d)) {
        if (/alpha/i.test(k)) {
          assert.ok(k.endsWith('Pct') || k.endsWith('255'), `field ${k} must carry its domain`);
          assert.ok(Number.isInteger(v) && v >= 0 && v <= (k.endsWith('Pct') ? 100 : 255), `${k}=${v} outside ${k.endsWith('Pct') ? 'percent 0..100' : 'byte 0..255'}`);
        }
      }
    }
  }
  const assets = {
    images: {
      'i/MGR_MINI_00': [{ width: 29, height: 24 }, { width: 16, height: 12 }],
      'i/IMG_MINI_B_00': [{ width: 152, height: 219 }],
      'i/MGR_MINI_POP': [{ width: 7, height: 72 }, { width: 113, height: 7 }],
    },
  };
  assert.equal(validateRoP3MinigameArt(p0, assets), true);
  assert.throws(() => validateRoP3MinigameArt(p0, { ...assets, images: { ...assets.images, 'i/MGR_MINI_00': [{ width: 29, height: 24 }, { width: 16, height: 13 }] } }), /i\/MGR_MINI_00\[1\] 16x13 != 16x12/);
  assert.throws(() => validateRoP3MinigameArt(p0, { images: {} }), /art unavailable/);
});

test('painter: a fake 2D context replays the leaf stream; the dim is the full-LCD 60 % DM_FillRectAlphaRGB', () => {
  const calls = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage() { calls.push(['drawImage']); },
  };
  const state = stepMiniGame(createMiniGame(12, {}), tick(1, 50)).state;
  const plan = describeRoP3MinigameDraw(state, {});
  const audit = paintRoP3Minigame(ctx, plan, { images: {} });
  assert.ok(audit.ops >= 4);
  const dim = calls.filter((c) => c[0] === 'fillRect' && c[1] === 0 && c[2] === 0 && c[3] === 240 && c[4] === 400);
  assert.equal(dim.length, 2, 'black fill + the 60 % dim, both full-LCD');
  assert.ok(Math.abs(dim[1][6] - 0.6) < 0.01, 'DM_FillRectAlphaRGB percent 60 (fallback path without pixel access)');
});

/* ---------- touch walk (the host pointer half) ---------- */

test('touch: slot page attachments mirror MiniGame_Initialize; unknown slot fails closed', () => {
  assert.equal(MINI_ACT_BASE, 15000, 'act base 0x3a98');
  assert.deepEqual(stuPagesForSlot(7), SLOT_STU_PAGES[7]);
  assert.deepEqual([0, 13, 14, 15].map((s) => stuPagesForSlot(s).set), [[0], [0], [0], [0]], 'ana siblings share page 0');
  assert.deepEqual(stuPagesForSlot(10), { set: [5], attach: [6] }, 'grasp set+attach');
  assert.deepEqual(stuPagesForSlot(11), { set: [7], attach: [8] }, 'puzzle set+attach');
  assert.deepEqual(stuPagesForSlot(12), { set: [9], attach: [] }, 'rule-compare page 9');
  assert.throws(() => stuPagesForSlot(16), RangeError, 'slot 16 has no stu page');
  assert.throws(() => stuPagesForSlot(61), RangeError, 'id 61 has no stu page');
});

test('touch: popup gate — any tap injects OK; done swallows; zone miss walks', () => {
  const intro = createMiniGame(7, { nowMs: 0 });
  assert.equal(intro.popup, POPUP.INTRO);
  assert.equal(applyMiniPointer(intro, -1).key, KEY.OK, 'intro: even a zone miss closes');
  assert.equal(applyMiniPointer(intro, MINI_ACT_BASE).key, KEY.OK, 'intro: any act closes');
  const done = { ...intro, done: true };
  assert.equal(applyMiniPointer(done, MINI_ACT_BASE).key, null, 'done: no injection');
  const playMiss = applyMiniPointer(stepMiniGame(intro, KEY.OK).state, -1);
  assert.equal(playMiss.key, null, 'play-phase miss walks (no key)');
});

test('touch: press/digi/puzzle/peek play-phase acts inject the native keys', () => {
  const press = stepMiniGame(createMiniGame(7, { nowMs: 0 }), KEY.OK).state;
  assert.equal(press.popup, POPUP.PLAY);
  assert.equal(applyMiniPointer(press, MINI_ACT_BASE).key, KEY.OK, 'press: OK-button act mashes');
  assert.equal(applyMiniPointer(press, MINI_ACT_BASE + 1).key, null, 'press: nothing else reacts (0x7d2d0)');
  const digi = (() => {
    let s = createMiniGame(4, { rng: scriptedRng(0), nowMs: 0 });
    s = stepMiniGame(s, KEY.OK).state; // intro close arms round 1
    for (let i = 0; i < 12; i += 1) s = stepMiniGame(s, tick(1, 0)).state; // idle+prompt+first playback
    return s;
  })();
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 0).key, 0x31, 'digi pad 0 -> 1');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 8).key, 0x39, 'digi pad 8 -> 9');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 9).key, KEY.STAR, 'digi 0x3aa1 -> star');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 10).key, 0x30, 'digi 0x3aa2 -> 0');
  assert.equal(applyMiniPointer(digi, MINI_ACT_BASE + 11).key, KEY.HASH, 'digi 0x3aa3 -> hash');
  const puzzle = createMiniGame(11, { start: [0, 1, 2, 3, 4, 5, 6, 99, 7], nowMs: 0 });
  const steppedPuzzle = stepMiniGame(puzzle, KEY.OK).state;
  assert.equal(applyMiniPointer(steppedPuzzle, MINI_ACT_BASE + 7).key, 0x38, 'puzzle cell 7 -> 8');
  assert.equal(applyMiniPointer(steppedPuzzle, MINI_ACT_BASE + 9).key, KEY.CLR, 'puzzle 0x3aa1 -> CLR give-up');
  const peek = createMiniGame(12, {});
  assert.equal(peek.popup, POPUP.PLAY, 'peek skips the intro card');
  assert.equal(applyMiniPointer(peek, MINI_ACT_BASE).key, KEY.CLR, 'peek: the act exits CLR');
  const after = stepMiniGame(peek, applyMiniPointer(peek, MINI_ACT_BASE).key);
  assert.equal(after.done, true, 'peek CLR reaches the exit');
  assert.equal(after.success, false, 'slot 12 CLR exits failure (FAIL 0xff: silent)');
});

test('touch: ana/light/grasp select-then-confirm; release has no zones', () => {
  const ana = createMiniGame(13, { nowMs: 0 });
  const anaPlay = stepMiniGame(ana, KEY.OK).state;
  const first = applyMiniPointer(anaPlay, MINI_ACT_BASE + 3);
  assert.equal(first.key, KEY.OK, 'ana cell tap injects OK');
  assert.equal(first.state.cursor, 3, '...after moving the cursor (single-tap toggle)');
  const submit = applyMiniPointer(anaPlay, MINI_ACT_BASE + 10);
  assert.equal(submit.key, KEY.OK, 'ana SUBMIT injects OK');
  assert.equal(submit.state.armed, 1, '...after arming');
  const light = stepMiniGame(createMiniGame(2, { rng: scriptedRng(1), nowMs: 0 }), KEY.OK).state;
  const sel = applyMiniPointer(light, MINI_ACT_BASE + 4);
  assert.equal(sel.key, null, 'light first tap only selects the combo');
  assert.equal(sel.state.combo, 4);
  assert.equal(applyMiniPointer(sel.state, MINI_ACT_BASE + 4).key, KEY.OK, 'light second tap on the same combo inputs it');
  const grasp = createMiniGame(10, { nowMs: 0 });
  const g1 = applyMiniPointer(grasp, MINI_ACT_BASE + 5);
  assert.equal(g1.key, null, 'grasp first tap only moves the cursor');
  assert.equal(g1.state.cursor, 5);
  assert.equal(applyMiniPointer(g1.state, MINI_ACT_BASE + 5).key, KEY.OK, 'grasp double-tap confirms');
  assert.equal(applyMiniPointer(grasp, MINI_ACT_BASE + 16).key, KEY.CLR, 'grasp 0x3aa8 -> CLR give-up');
  const release = stepMiniGame(createMiniGame(8, { nowMs: 0 }), KEY.OK).state;
  assert.equal(applyMiniPointer(release, MINI_ACT_BASE).key, null, 'release: MiniGame_checkTouchPoint routine 0x7d1d0 is a no-op — the press half is MainFrame_setTouchPointTime (pointTimePressKey)');
});

test('[P3-C39] MainFrame_setTouchPointTime @0x6e3b8: slots 8/9 press OK at the touch-down on act 15000; the held frames gain, the release stops it', () => {
  for (const slot of [8, 9]) {
    assert.equal(pointTimePressKey(slot, MINI_ACT_BASE), KEY.OK, `slot ${slot} act 15000 (Unicorn: KeyPressed(-5))`);
    for (const act of [MINI_ACT_BASE + 1, -1]) assert.equal(pointTimePressKey(slot, act), null, `slot ${slot} act ${act}`);
  }
  for (const slot of [0, 2, 4, 6, 7, 10, 11, 12]) assert.equal(pointTimePressKey(slot, MINI_ACT_BASE), null, `slot ${slot} (ElementPointXY)`);
  for (const slot of [8, 9]) {
    let s = stepMiniGame(createMiniGame(slot, { nowMs: 0 }), KEY.OK).state; // INTRO closed
    s = miniKeyPressed(s, pointTimePressKey(slot, MINI_ACT_BASE), 100);  // the press half
    s = miniTouch(s, MINI_ACT_BASE);                                      // the frame half (no-op in play)
    const held = []; for (let f = 1; f <= 5; f += 1) { s = miniFrame(s, 100 + 50 * f).state; held.push(s.gauge); }
    assert.deepEqual(held, [3, 6, 9, 12, 15], 'Release_Render gagePlus(3) per held frame (@0x7c178-@0x7c184)');
    s = miniKeyReleased(s); // setTouchReleaseTime @0x6e39c
    const g = s.gauge; s = miniFrame(s, 400).state;
    assert.ok(s.gauge <= g, 'no gain after the release');
    let t = stepMiniGame(createMiniGame(slot, { nowMs: 0 }), KEY.OK).state; // HEAD: touch only
    t = miniTouch(t, MINI_ACT_BASE);
    for (let f = 1; f <= 5; f += 1) t = miniFrame(t, 100 + 50 * f).state;
    assert.equal(t.gauge, 0, 'without the press half a touch never stamps _lMouseCTime');
    let u = createMiniGame(slot, { nowMs: 0 }); // INTRO: press + preamble close once, no stamp
    u = miniKeyPressed(u, KEY.OK, 10); u = miniTouch(u, MINI_ACT_BASE); u = miniFrame(u, 60).state;
    assert.equal(u.popup, POPUP.PLAY); assert.equal(u.gauge, 0);
  }
});

/* ---------- [P3-C20/ACR-03] the minigame return parks on its authored text --- */

test('[P3-C20/ACR-03] slot 13\'s scene-78 return parks on its authored text with the SUC/FAIL bit still set', () => {
  const world = loadWorld();
  const cases = [
    { outcome: 'success', bit: 69, otherBit: 70, textId: 62 },
    { outcome: 'failure', bit: 70, otherBit: 69, textId: 57 },
  ];
  for (const { outcome, bit, otherBit, textId } of cases) {
    const s = newSession(world);
    // Scene 78 entry gates the op23[13] request behind switch 491; set the bit
    // natively BEFORE the entry script runs.
    s.game.swEventBytes[491 >> 3] |= 1 << (491 & 7);
    s.loadMap(78);
    drainToBoundary(s);
    // The scene-78 OK event 9 arms the minigame request; the next boundary is it.
    s.dispatchEvent(ROP3_TRIGGER_OKKEY, 9);
    const b = drainToBoundary(s);
    assert.deepEqual(b, { boundary: 'minigame' }, `${outcome}: the entry reaches the minigame request`);
    assert.equal(s.pendingRequest.slot, 13, `${outcome}: slot 13`);
    // ExitMiniGame only requests loader4; the NEXT frame re-enters the origin
    // and its entry parks on screenFx first (the origin cover/ramp).
    s.resolveMinigame({ id: 13, outcome });
    assert.equal(s.wait, 'loader', `${outcome}: ExitMiniGame requests the loader @0x7d5a0`);
    let n = 0;
    while (n < 400 && s.wait !== 'dialogue') { frame(s); n += 1; }
    assert.equal(s.wait, 'dialogue', `${outcome}: the re-entry parks on its authored text`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: first authored text`);
    assert.equal(s.dialogue.opcode, 56, `${outcome}: op56 tap box`);
    assert.equal(s.dialogue.dwell, null, `${outcome}: tap box carries no dwell`);
    assert.equal(getSwitchEventRop3(s.game, bit), 1, `${outcome}: SUC/FAIL bit ${bit} still set at the park`);
    assert.equal(getSwitchEventRop3(s.game, otherBit), 0, `${outcome}: the other bit stays clear`);
    for (let i = 0; i < 30; i += 1) frame(s);
    assert.equal(s.wait, 'dialogue', `${outcome}: 30 frames leave the box parked (tickMovie @0x49f94)`);
    assert.equal(s.dialogue.textId, textId, `${outcome}: the text did not advance without a key`);
  }
});

test('[P3-C31] DG-006: LoadMiniGame and ExitMiniGame never touch _iMiniMapIdx (0xbe365, not _iCurMiniIdx 0xbe424)', () => {
  // [SCR[5], op23 bytes, slot, s8 backdrop]: Grasp10 `17 0a ff` (scene 63 c24/c25
  // ships it; DG-006's example room 13) and Digi4 `17 04 04` (scene 41 c27, SCR[5] 10).
  for (const [b5, fn, slot, back] of [[13, '170aff', 10, -1], [10, '170404', 4, 4]]) {
    const g = syntheticSession({ conds: ['00'], funcs: [fn], header: { room: 0, b5 } });
    g.enterMap(0);
    assert.equal(g.game.miniMapIdx, b5, 'Map_eventSceneInfo @0x72308');
    g.tick();
    assert.equal(g.wait, 'minigame');
    assert.equal(g.game.miniIdx, slot, 'LoadMiniGame @0x7d0a8: the SLOT');
    assert.equal(g.game.backImgIdx, back, 'LoadMiniGame @0x7d0b0: s8 backdrop');
    assert.equal(g.game.miniMapIdx, b5, 'the launch leaves _iMiniMapIdx alone');
    g.resolveMinigame({ id: slot, outcome: 'failure' });
    assert.equal(g.game.miniIdx, slot, 'ExitMiniGame/Finalize never store _iCurMiniIdx');
    assert.equal(g.game.backImgIdx, back, '… nor _iBackImgIdx');
    assert.equal(g.game.miniMapIdx, b5, 'exit + origin re-entry: the same SCR[5]');
  }
});

