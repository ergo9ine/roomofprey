/** GAME-PACK 4 (RoP4) ending-gate ops 39/42/93/118: native reversal + drain.
 *
 * Status: RED-BY-DESIGN. The four `*_lands_with_diff` tests below drive the
 * live VM and FAIL today (fail-closed halt naming the native case address);
 * they pass unchanged once the `endingops.md` VM diff lands in
 * `src/game/rop4/vm-rop4.js`. Everything else in this file is GREEN today:
 * native case addresses, widths, corpus operand fingerprints, and the static
 * drain measurement (blocker sets replayed from the rop4-drain model, no VM).
 *
 * Native ground (all `libroomofprey4.arm32`, re-derived for this file):
 * - op42 `frameMode` — case @0x8b674 (width 1): GetFuncByteToken(1) @0x874a4,
 *   StopSkip @0x7e72c, token==0 -> [_cVar+#0x10] := 5 else 6 (GOT slot 0x270
 *   = _cVar @0xfd974), then GameImpl::ChangeFrame @0x97bc8(2, 0xd):
 *   [_cVar+5] := 2, [_cVar+6] := 13. `mov r5,#0` yield; TickMovie case 42 ->
 *   DEFAULT @0x86d30. Readers: QuickSave::Init @0xc6070 (+0x10) and
 *   GameImpl::framemgr_proc @0x987a0 (+5/+6) — host frame/quicksave cells no
 *   cond, TickMovie arm, or switch bank reads back. EFFECT, no bank, no park.
 * - op118 `selectWrite` — case @0x8b4c8: SetSwitch trampoline number 0x76 ->
 *   tier-1 @0x87cf8 (3 bytes) -> tier-2 slot 0x4e @0x87ca0 -> worker @0x87ee8:
 *   index = u8(t1)+(u8(t0)<<2), value = s8(t2), tail SetSelectSwitch @0x90a04
 *   (guard idx >= 0x190 silent drop; Set2BitSwitch @0x8fea8). `mov r5,#1`
 *   CONTINUE. Reader: cond 10 @0x8bd78. STATE in selectBytes4.
 * - op93 `focusLine` — case @0x8b440 (width 1): token==1 -> StopSkip +
 *   LoadFocusLine @0x810b4 ([evmgr+#0x2ce] := 0), else FreeFocusLine @0x80a6c
 *   (:= 0xff). Skip-flag yield; TickMovie 93 -> DEFAULT @0x86d30. Reader:
 *   PostRender @0x8a544 (render-side). EFFECT, no bank, no park.
 * - op39 `soundStop` — case @0x8b6d8 (width 0): [evmgr+#0xb8] := 1, tail
 *   @0x8b1e4 -> SoundMgr::StopSound @0xc9570. `mov r5,#0`; TickMovie 39 ->
 *   DEFAULT @0x86d30. Reader: TickEvent's end-of-script arm @0x89480 ->
 *   ChangeFrame(1, 0) @0x895e8 (P4-C08): banked as `titleFlag4`, the script
 *   end becomes the title request (`pendingRequest.type === 'titleReturn'`).
 *   No cond or switch bank reads it; no park.
 *
 * Drain (measured, blocker model replayed live from fixtures): baseline 1390
 * / +42 -> 1404 / +42+118 -> 1408. bank:358:F3 (ending 19) blockers {42} ->
 * drains with +42 alone: the first ending chunk pack 4 can reach.
 * scene:104:F4 (ending 9) blockers {42,118} -> drains with the pair.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { getSwitchSelect4, ROP4_ENDING_LAYOUT } from '../src/game/rop4/state4.js';
import { getSwitchEnd } from '../src/game/profile.js';

const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-entry-edges/closure.json', import.meta.url));
const coverageFile = fileURLToPath(new URL('./fixtures/rop4-coverage/coverage.json', import.meta.url));
const proofFile = fileURLToPath(new URL('./fixtures/rop4-endingops/endingops-proof.json', import.meta.url));
const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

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

/** Two-chunk map for the skip-at-dispatch flow (skip never survives map load,
 * so StopSkip/skip-pump arms are driven through an in-map event, exactly like
 * the op35 skip test: entry runs inert op17, event 1 runs the op under test). */
function eventMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: funcHex }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Byte-walk the whole corpus (scenes + system banks) for one op's operands. */
function census(op) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...b.subarray(i, i + n)];
        i += n;
        if (o === op) out.push(args);
      }
    }
  }
  return out;
}

/** Replay the rop4-drain blocker model for one reachable chunk, optionally
 * against an implementation set with ops removed (to prove load-bearing). */
function chunkOps(key, without = []) {
  const raw = JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
  const closure = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  const cov = JSON.parse(fs.readFileSync(coverageFile, 'utf8'));
  const impl = new Set(cov.implementedOps);
  for (const op of without) impl.delete(op);
  const [kind, sid, fid] = key.split(':');
  const id = Number(sid.slice(0));
  const list = kind === 'scene'
    ? raw.scenes.find((r) => r.id === id).functions.chunks
    : raw.systemBanks.find((r) => r.assetId === id).functions.chunks;
  const hex = list.find((c) => `F${c.id}` === fid).hex;
  const b = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < b.length) {
    const o = b[i++];
    ops.push(o);
    i += FUNCTION_WIDTHS_ROP4[o];
  }
  const blockers = (extra) => [...new Set(ops.filter((o) => !impl.has(o) && !extra.has(o)))].sort((a, b) => a - b);
  void closure;
  return { ops, blockers };
}

test('rop4 endingops: native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[42].addr, 0x8b674);
  assert.equal(ROP4_FUNCTION_ROUTES[118].addr, 0x8b4c8);
  assert.equal(ROP4_FUNCTION_ROUTES[93].addr, 0x8b440);
  assert.equal(ROP4_FUNCTION_ROUTES[39].addr, 0x8b6d8);
  assert.equal(FUNCTION_WIDTHS_ROP4[42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[118], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[93], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[39], 0);
});

test('rop4 endingops: op42 census is a binary flag (55 sites)', () => {
  const sites = census(42);
  assert.equal(sites.length, 55);
  const vals = {};
  for (const a of sites) vals[a[0]] = (vals[a[0]] || 0) + 1;
  assert.deepEqual(vals, { 0: 13, 1: 42 });
});

test('rop4 endingops: op118 census is select-group/index/value (111 sites)', () => {
  const sites = census(118);
  assert.equal(sites.length, 111);
  assert.deepEqual([...new Set(sites.map((a) => a[2]))].sort(), [0, 1]);
  assert.deepEqual([...new Set(sites.map((a) => a[1]))].sort(), [0, 1, 2]);
  // Group-hi is its own namespace: it ranges 0..55, past ending maxId 39,
  // so these numerals are NOT ending ids (ending ids are their own space).
  const hi = [...new Set(sites.map((a) => a[0]))].sort((a, b) => a - b);
  assert.deepEqual(hi, proof.ops[118].operandDomain.t0hi);
  assert.ok(hi[hi.length - 1] > 39);
  // No corpus site reaches the native >= 0x190 silent-drop guard.
  let max = 0;
  for (const a of sites) max = Math.max(max, a[1] + (a[0] << 2));
  assert.equal(max, 221);
  assert.ok(max < 0x190);
});

test('rop4 endingops: op93 census is binary (805 sites), op39 argless (98)', () => {
  const s93 = census(93);
  assert.equal(s93.length, 805);
  const vals = {};
  for (const a of s93) vals[a[0]] = (vals[a[0]] || 0) + 1;
  assert.deepEqual(vals, { 0: 405, 1: 400 });
  const s39 = census(39);
  assert.equal(s39.length, 98);
  assert.ok(s39.every((a) => a.length === 0));
});

test('rop4 endingops: bank:358:F3 (ending 19) drains; op42 is load-bearing', () => {
  const { ops, blockers } = chunkOps('bank:358:F3');
  assert.deepEqual(ops, proof.blockers['bank:358:F3'].ops);
  // Post-landing the chunk drains (the FIRST ending chunk pack 4 reaches).
  assert.deepEqual(blockers(new Set()), []);
  // Load-bearing: without op42 the chunk blocks on exactly {42} again.
  assert.deepEqual(chunkOps('bank:358:F3', [42]).blockers(new Set()), [42]);
});

test('rop4 endingops: scene:104:F4 (ending 9) drains; {42,118} are load-bearing', () => {
  const { ops, blockers } = chunkOps('scene:104:F4');
  assert.deepEqual(ops, proof.blockers['scene:104:F4'].ops);
  // Post-landing the chunk drains (ending 9's scene-local chunk).
  assert.deepEqual(blockers(new Set()), []);
  // Load-bearing: without the pair the chunk blocks on exactly {42,118}.
  assert.deepEqual(chunkOps('scene:104:F4', [42, 118]).blockers(new Set()), [42, 118]);
  assert.deepEqual(chunkOps('scene:104:F4', [42]).blockers(new Set()), [42]);
  assert.deepEqual(chunkOps('scene:104:F4', [118]).blockers(new Set()), [118]);
  // The ending unlock itself is already live: op26 + op111 run today.
  assert.equal(ROP4_FUNCTION_ROUTES[26].route, 'run');
  assert.equal(ROP4_FUNCTION_ROUTES[111].route, 'run');
});

test('rop4 endingops: op42 token 0 lands with diff (frame slot 5 + yield)', () => {
  const session = freshSession([synthMap(710, '2a00')]);
  const snap = session.loadMap(710);
  // The mov r5,#0 parks one frame.
  assert.equal(snap.wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameMode'),
    {
      type: 'frameMode', mapId: 710, opcode: 42, operands: [0],
      slot: 5, frame: 2, sub: 13, via: 'ChangeFrame',
    },
  );
  // TickMovie case 42 -> DEFAULT @0x86d30: release on the next tick.
  assert.equal(session.tick().wait, null);
  // StopSkip @0x7e72c clears fast-forward (driven through an event: skip
  // never survives a map load).
  const skippy = freshSession([eventMap(715, '2a00')]);
  assert.equal(skippy.loadMap(715).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().skipping, false);
  assert.equal(skippy.snapshot().wait, 'yield');
  assert.equal(skippy.tick().wait, null);
});

test('rop4 endingops: op42 nonzero token lands with diff (frame slot 6)', () => {
  const session = freshSession([synthMap(711, '2a01')]);
  assert.equal(session.loadMap(711).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameMode'),
    {
      type: 'frameMode', mapId: 711, opcode: 42, operands: [1],
      slot: 6, frame: 2, sub: 13, via: 'ChangeFrame',
    },
  );
  assert.equal(session.tick().wait, null);
});

test('rop4 endingops: op118 lands with diff (select bank write + CONTINUE)', () => {
  const session = freshSession([synthMap(720, '76000201')]);
  const snap = session.loadMap(720);
  // mov r5,#1 CONTINUE: no wait, queue drained in the same tick.
  assert.equal(snap.wait, null);
  assert.equal(snap.status, 'done');
  assert.equal(getSwitchSelect4(session.game, 2), 1);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'selectWrite'),
    {
      type: 'selectWrite', mapId: 720, opcode: 118, operands: [0, 2, 1],
      index: 2, value: 1, wrote: true, via: 'SetSwitch76',
    },
  );
  // The reader: cond 10 selectSwitchEq @0x8bd78 sees the latch.
  const cond = (ops) => session.evaluateCondition(
    { code: 10, operands: Uint8Array.from(ops), offset: 0 }, 0,
  );
  assert.equal(cond([0, 2]), true);
  assert.equal(cond([0, 3]), false);
});

test('rop4 endingops: op118 guard drop lands with diff (silent, wrote:false)', () => {
  // t0=100, t1=0 -> index 400 >= 0x190: native bxhs lr, no write, no halt.
  const session = freshSession([synthMap(721, '76640001')]);
  assert.equal(session.loadMap(721).wait, null);
  const fx = session.effects.find((e) => e.type === 'selectWrite');
  assert.deepEqual([fx.index, fx.wrote], [400, false]);
  assert.equal(getSwitchSelect4(session.game, 400), 0);
});

test('rop4 endingops: op93 token 1 lands with diff (focus load + stopSkip)', () => {
  const session = freshSession([synthMap(730, '5d01')]);
  assert.equal(session.loadMap(730).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 730, opcode: 93, operands: [1],
      load: true, via: 'LoadFocusLine',
    },
  );
  assert.equal(session.tick().wait, null);
  // The load arm StopSkips first (same event flow as op42 above).
  const skippy = freshSession([eventMap(735, '5d01')]);
  assert.equal(skippy.loadMap(735).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().skipping, false);
  assert.equal(skippy.snapshot().wait, 'yield');
  assert.equal(skippy.tick().wait, null);
});

test('rop4 endingops: op93 token 0 lands with diff (focus free; skip pumps)', () => {
  const free = freshSession([synthMap(731, '5d00')]);
  assert.equal(free.loadMap(731).wait, 'yield');
  assert.deepEqual(
    free.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 731, opcode: 93, operands: [0],
      load: false, via: 'FreeFocusLine',
    },
  );
  assert.equal(free.tick().wait, null);
  // Free arm has no StopSkip: dispatched while skipping, the skip-flag
  // yield keeps pumping (native r5 = 1) instead of parking.
  const skippy = freshSession([eventMap(736, '5d00')]);
  assert.equal(skippy.loadMap(736).wait, null);
  skippy.setSkipEvent(true);
  assert.equal(skippy.dispatchEvent(255, 1), true);
  assert.equal(skippy.snapshot().wait, null);
  assert.deepEqual(skippy.snapshot().queue, []);
  assert.deepEqual(
    skippy.effects.find((e) => e.type === 'focusLine'),
    {
      type: 'focusLine', mapId: 736, opcode: 93, operands: [0],
      load: false, via: 'FreeFocusLine',
    },
  );
});

test('rop4 endingops: op39 lands with diff (sound stop + one-frame yield)', () => {
  const session = freshSession([synthMap(740, '27')]);
  assert.equal(session.loadMap(740).wait, 'yield');
  assert.deepEqual(
    session.effects.find((e) => e.type === 'soundStop'),
    { type: 'soundStop', mapId: 740, opcode: 39, operands: [], via: 'StopSound' },
  );
  assert.equal(session.titleFlag4, 1, '[P4-C08] strb 1,[ev+0xb8] @0x8b6dc');
  // TickMovie case 39 -> DEFAULT @0x86d30: release on the next tick. The script is then exhausted and TickEvent's +0xb8 arm
  // requests ChangeFrame(1, 0) (@0x89480 -> @0x895e8, P4-C08): the EventMgr is finished, the GameFrame awaits the title menu.
  assert.equal(session.tick().wait, null);
  assert.equal(session.pendingRequest?.type, 'titleReturn');
});

test('rop4 endingops: ending-chunk routes go run with diff', () => {
  // bank:358:F3 needs {42} run; scene:104:F4 needs {42,118} run.
  // op26 (gameover park, host-resolved) and op111 are already run.
  for (const op of [26, 42, 111]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} must run for bank:358:F3`);
  }
  for (const op of [26, 42, 111, 118]) {
    assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} must run for scene:104:F4`);
  }
});

// ---- [P4-C08] op39's EventMgr+0xb8 and TickEvent's end-of-script title request ------------------------------------------
// Native (B-S04 design §1, unicorn V-A..V-H): onFunction case 39 stores [ev+0xb8] := 1 (@0x8b6dc). When Interpreter::tick
// @0xa0300 has nothing left (TickEvent @0x89454), TickEvent asks Camera::IsCameraMoving (@0x8946c; moving -> return 1 @0x89474),
// runs InitTemp (@0x8947c) and, with the flag set (@0x89480 / @0x89488), requests ChangeFrame(1, r8 = 0) (@0x895e8-0x895f0) and
// returns 0: no ChangeGameState, no +0xb9 replay return, no [_cGVar+2] scene load. The flag is cleared only by the EventMgr
// constructors and every scene load (InitValue @0x8737c); TickEvent's latch-arm misses (@0x8943c -> @0x89588) never read it.

const shippedScenario = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/assets4/scenario.json', import.meta.url)), 'utf8'));
/** One shipped bank as a session map: scenes 0..171 by id, system banks at their op80 value id (asset - 172). */
function shippedSession(vm) {
  const rec = vm < 172 ? shippedScenario.scenes.find((s) => s.id === vm) : shippedScenario.systemBanks.find((b) => b.assetId === vm + 172);
  return freshSession([{ ...rec, id: vm, imageId: 0, doors: [] }]);
}
const TITLE_RETURN_VIA = 'TickEvent@0x89480 -> ChangeFrame(1,0) @0x895f0';
const titleReturns = (session) => session.effects.filter((e) => e.type === 'titleReturn');

test('rop4 endingops: [P4-C08] the tick after op39 ends the script into ChangeFrame(1, 0); the GameFrame takes nothing more (V-A)', () => {
  const session = freshSession([eventMap(741, '27')]);
  assert.equal(session.loadMap(741).wait, null, 'the entry (inert op17) leaves the room idle');
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.wait, 'yield', 'V-A: op39 runs in the dispatch pass and yields');
  assert.equal(session.titleFlag4, 1, 'strb 1,[ev+0xb8] @0x8b6dc');
  assert.equal(session.pendingRequest, null);
  const snap = session.tick();
  assert.equal(snap.wait, null, 'V-A frame 1: TickMovie 39 releases and the script is exhausted (latch -1, no token)');
  assert.deepEqual(snap.queue, []);
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 741, due: true }, 'V-A frame 1: InitTemp + ChangeFrame(1, 0), return 0');
  assert.deepEqual(titleReturns(session), [{ type: 'titleReturn', mapId: 741, frame: 1, id: 0, via: TITLE_RETURN_VIA }]);
  assert.equal(session.skipping, false, 'InitTemp @0x87314-0x8732c clears the skip byte');
  // framemgr_proc frees the GameFrame on the next update: no second request, no dispatch, no clock, no checkpoint
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(titleReturns(session).length, 1);
  assert.equal(session.dispatchEvent(255, 1), false);
  assert.equal(session.timerRunning4(), false, 'the GameFrame never returns to state 3: the clocks stay paused');
  assert.throws(() => session.exportRoP4Checkpoint(), /pending handoff/);
});

test('rop4 endingops: [P4-C08] the shipped decline functions request on the native frame (scene 89 F1: V-A, scene 48 F2: V-B)', () => {
  // [vm, event, frame op39 runs in (0 = the dispatch pass), frame of the request] from the unicorn runs V-A / V-B
  for (const [vm, event, op39Frame, requestFrame] of [[89, 2, 0, 1], [48, 6, 7, 8]]) {
    const session = shippedSession(vm);
    session.loadMap(vm);
    session.stopScript4('P4-C08 fixture: the entry is not under test');
    session.rop4PendingGoto = null;
    let frame = 0;
    const op39At = [];
    const orig = session.execute.bind(session);
    session.execute = (e, ins) => { if (ins.opcode === 39) op39At.push(frame); return orig(e, ins); };
    assert.equal(session.dispatchEvent(255, event), true, `scene ${vm} C${event} dispatches`);
    let request = null;
    for (frame = 1; frame <= 20 && request === null; frame += 1) {
      session.tick();
      if (session.pendingRequest?.type === 'titleReturn') request = frame;
    }
    assert.deepEqual({ op39At, request }, { op39At: [op39Frame], request: requestFrame }, `scene ${vm} C${event}`);
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: vm, due: true });
  }
});

test('rop4 endingops: [P4-C08] the request waits while Camera::IsCameraMoving reads [cam+0xc6] != 0 (V-C)', () => {
  const session = freshSession([eventMap(742, '27')]);
  session.loadMap(742);
  assert.equal(session.dispatchEvent(255, 1), true);
  session.stepMovingCamera4 = () => {}; // the camera stays where the test puts it
  session.game.cameraFx4.cursorBusy = 1;
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 742, due: false }, 'V-C: TickEvent returns 1 @0x89474, no request');
  assert.deepEqual(titleReturns(session), []);
  // a '#' release during the hold (EventMgr::KeyReleased @0x86338 stores the skip byte [ev+0x7c5]): InitTemp has not run
  session.skipping = true;
  session.tick();
  assert.equal(session.pendingRequest.due, false);
  assert.equal(session.skipping, true, 'V-C frames 1-3: TickEvent returns 1 at @0x89474, before InitTemp @0x8947c');
  assert.equal(session.dispatchEvent(255, 1), false, 'the GameFrame stays in its event state meanwhile');
  session.game.cameraFx4.cursorBusy = 0; // the camera arrived
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 742, due: true }, 'V-C frame 4: ChangeFrame(1, 0)');
  assert.equal(session.skipping, false, 'V-C frame 4: InitTemp (@0x87314-0x8732c clears the skip byte) runs in the request frame');
  assert.equal(titleReturns(session).length, 1);
});

test('rop4 endingops: [P4-C08] the +0xb8 arm wins over a pending op80 scene load (V-D)', () => {
  const session = freshSession([eventMap(743, '500a0027')]);
  session.loadMap(743);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.pendingMapId, 10, 'op80: [_cGVar+2] := 10');
  session.tick(); // op39
  assert.equal(session.titleFlag4, 1);
  session.tick();
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 743, due: true }, 'V-D: ChangeFrame(1, 0) without SetGFState(1)');
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.mapId, 743, 'the scene load never runs (map 10 is not even staged here)');
  assert.equal(session.pendingMapId, 10, '[_cGVar+2] stays as it was: the GameFrame dies with it');
});

test('rop4 endingops: [P4-C08] a scene load clears +0xb8 before the destination entry runs (InitValue @0x8737c, V-F)', () => {
  const session = freshSession([eventMap(744, '27'), synthMap(745, '11')]);
  session.loadMap(744);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.titleFlag4, 1);
  session.enterMap(745);
  assert.equal(session.titleFlag4, 0);
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.pendingRequest, null);
  assert.equal(session.mapId, 745);
  assert.deepEqual(titleReturns(session), []);
});

test('rop4 endingops: [P4-C08] op39 then op42(1): the checkpoint reload clears the flag before any TickEvent (scenes 113-120)', () => {
  const session = freshSession([eventMap(746, '272a01')]);
  session.hostQuickSave4 = true;
  session.loadMap(746);
  assert.equal(session.dispatchEvent(255, 1), true);
  assert.equal(session.titleFlag4, 1);
  session.tick(); // op42(1): [_cVar+0x10] := 6, ChangeFrame(2, 13)
  assert.deepEqual([session.wait, session.quickSave4?.mode], ['quicksave', 6]);
  // QuickSave mode 6: FS_LoadEventData + SetGFState(1); the GameFrame comes back in state 1 (GameFrame::PreRender runs no
  // EventMgr::PreRender below state 2, @0x965e4-0x965f4) and ChangeLoadRes -> Scene::LoadScene -> InitValue clears +0xb8
  session.resolveQuickSave4({ record: null });
  assert.equal(session.titleFlag4, 0);
  for (let n = 0; n < 3; n += 1) session.tick();
  assert.equal(session.pendingRequest, null);
  assert.deepEqual(titleReturns(session), []);
});

test('rop4 endingops: [P4-C08] a latch-arm miss keeps +0xb8 and the next script end requests (V-G)', () => {
  const session = freshSession([eventMap(747, '27237f')]);
  session.loadMap(747);
  assert.equal(session.dispatchEvent(255, 1), true); // op39 yields
  session.tick(); // op35(0x7f): the deferred goto (latch 0x23)
  assert.equal(session.rop4PendingGoto, 127);
  session.tick(); // CheckAndDoEvent(-1, 127) misses: InitTemp + ChangeGameState (V-G frame 1)
  session.tick(); // a state-3 frame: no TickEvent
  assert.equal(session.titleFlag4, 1, 'the miss arm (@0x8943c -> @0x89588) never reads +0xb8');
  assert.equal(session.pendingRequest, null);
  assert.equal(session.dispatchEvent(255, 0), true, 'the room takes the next event (C0 -> F0, inert op17)');
  assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 747, due: true }, 'its script end takes the +0xb8 arm (V-G frame 2)');
});

test('rop4 endingops: [P4-C08] a shipped death roll (scene 58 F1) and the normal ending 36 tail (bank 456 F1) end at the title request', () => {
  for (const [vm, chunk, ending] of [[58, 1, 18], [284, 1, 36]]) {
    const session = shippedSession(vm);
    session.loadMap(vm);
    session.stopScript4('P4-C08 fixture: the entry is not under test');
    session.rop4PendingGoto = null;
    session.funcQueue.push({ id: chunk, pc: 0, instructions: session.decodeFunction(session.mapsById.get(vm), chunk) });
    for (let n = 0; n < 2000 && session.pendingRequest?.type !== 'titleReturn'; n += 1) {
      const w = session.wait; // (op26 parks with its own pendingRequest { type: 'gameover' })
      if (w === 'gameover') session.resolveGameOver();
      else if (w === 'credits') session.resolveCredits();
      else if (w === 'dialogue') session.advanceDialogue();
      else if (w === 'popup') session.dismissPopup();
      else session.tick();
    }
    assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === ending), `ending ${ending} unlocked on the way`);
    assert.equal(getSwitchEnd(session.profile, ending, ROP4_ENDING_LAYOUT), 1, 'op111 leaves field value 1; the title return writes no ending field');
    assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: vm, due: true }, `scene ${vm} F${chunk} ends at ChangeFrame(1, 0)`);
    assert.equal(session.wait, null);
    assert.equal(session.mapId, vm);
  }
});
