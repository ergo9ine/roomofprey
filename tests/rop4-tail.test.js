/** RoP4 tail: the eighteen fail-closed opcodes — which can ever matter.
 *
 * Owns: this file. Reads (never writes): src/game/rop4/{opcode,vm-rop4}.js,
 * tests/fixtures/rop4-{scenario,coverage,drain,entry-edges,reach2}/. No
 * browser. No src/ writes except the op65 landing and the tail131329
 * (op13+op29) landing this file covers (src/game/rop4/vm-rop4.js,
 * src/game/rop4/state4.js).
 *
 * Method: every one of the eighteen still-fail-closed opcodes (the 121-op
 * space minus the 106 implemented after the op13/op29 landing) carries its native
 * case address (frozen from the onFunction @0x8add8 jump table: base PC+8 =
 * 0x8ae14, out-of-range DEFAULT in the addls+4 slot @0x8ae10 -> 0x8b000),
 * its width (READ from opcode.js, never re-derived), its total corpus site
 * count, its reachable site/chunk counts (the reach2 134-scene fixpoint +
 * closure 95-bank candidate set, guards ignored — the coverage census
 * scope), and its marginal drain (chunks that stop halting if ONLY this op
 * landed — the drain-census scope). All four columns are recomputed live
 * from scenario.json and pinned below.
 *
 * Native ground for the landed ops (all `libroomofprey4.arm32`,
 * already in-repo, no new derivation):
 * - op65 = case @0x8b27c, slot 0x8ae14+65*4 = 0x8af18: the SAME case word
 *   as op16, same width-1 `mov r1,#1` token read (`D @0x8b27c`). The
 *   handler does not branch on the opcode: token byte -> `[evmgr+#0xc4]`
 *   (word store, unconditional), yield the skip flag; TickMovie shares the
 *   @0x87104 decrement loop (release at <= 0). READER SWEEP: the cell is
 *   read back by the tick machine (the port's `delay` wait) — STATE with a
 *   park, exactly op16's contract, not an effect. Corpus: 1 site, scene 74
 *   F2 `65(5)` (5-frame beat between the op89/dialogue chain and the
 *   op108 audio tail).
 * - op13 = case @0x8b540, slot 0x8ae14+13*4 = 0x8ae48: shares its case word
 *   with op15 (SetCursorType @0x888ac, `mov r1,r6` = opcode) and the callee
 *   IS opcode-keyed (`mov r6,r1 @0x888b8`): after the shared item porch
 *   (r8 = first slot holding u8(token1) via `Item::GetItem @0xa3ba8`, else
 *   0xff), `cmp r6,#0xd @0x88900` sends op13 down the `@0x88924` arm.
 *   The arm rebuilds the enable-char list inline
 *   (`GetCountEnableChar(gd, 0) @0x9027c`, the sole r1=0 caller: ids 0..8
 *   with nonzero `GetSwitchPassChar @0x90034` = `Get2BitSwitch(gd+5, id)`
 *   fields, minus the heroChar id `@0x902a8-2b0`); guards (count <= 0
 *   `ble @0x88940`, char absent from the list `@0x88950-90`, item unheld
 *   `cmn/beq @0x88a14-18`) are silent native returns. Else three writes
 *   with three cond readers: `[gd+0x1852]` use-item (op15's exact
 *   `@0x93790` store) <- cond 14 `@0x8be64`; `[cursorobj+0x14] := 1`
 *   (`Cursor::ChangeItem @0x5f4d8`) <- cond 2 `@0x8bc38`;
 *   `[gd+0x1855] := u8(token0)` (`SetUseChar @0x90234`) <- cond 9
 *   `@0x8bd44`. Case epilogue `mov r5,#1 @0x8b550` CONTINUE; TickMovie-13
 *   -> DEFAULT @0x86d30 (pinned 0x86b30 -> 0x86d30): no park. Corpus:
 *   1 site, scene 3 F4 `13(5,12)` (char 5 = op37's `37(5,1)` pass-char
 *   write in F6/F18; item 12 = op48's `48(12)` gains in F7/F18 and op15's
 *   `15(1,12)` select in F7).
 * - op29 = case @0x8b594, slot 0x8ae14+29*4 = 0x8ae88: the SetParam1
 *   @0x88708 0x1d arm (`@0x887c8`, same `mov r1,#3 @0x8872c` token read as
 *   op44's 0x2c arm, different callee pair). Operands fingerprinted
 *   against the overlapping namespaces: value = s16 LE token0..1 (timer
 *   seconds — the identical `smulbb value,#0x3e8 @0x887ec` ms shape as
 *   op44; NOT the gd+0x2fa param bank, which SetParam1 never stores);
 *   third byte = s8 expiry event (`ldrsb @0x887f4`, the op35 event
 *   convention). value <= 0 (`ble @0x887e0`): `InsTimerOff @0x91564`
 *   (runFlag [gd+0x1929] := 0, event [gd+0x190c] := 0xff). value > 0:
 *   `InsTimerOn @0x91bd8` (limit [gd+0x1910] := value*1000, runFlag := 1,
 *   event := s8 third). Case epilogue `mov r5,#1 @0x8b5a4` CONTINUE;
 *   TickMovie-29 -> DEFAULT @0x86d30 (pinned 0x86b70 -> 0x86d30): no park.
 *   READER: `ProcInsTimer @0x91e4c` (sole caller `@0x9672c`, Draw-side
 *   per-frame wall-clock) gates on runFlag and on expiry calls
 *   `CheckAndDoEvent(-1, s16(event)) @0x88eb8` — the third operand IS the
 *   expiry event; unmodellable in-port (no Draw tick, no wall clock), so
 *   the port banks insTimerB4 + records + continues (the op44 disclosed
 *   collapse). No cond, no TickMovie arm, no other op reads the block
 *   (op30's adjuster has zero sites; GetInsTimerLimit callers are
 *   save-side; GetInsTimerPause has zero callers). Corpus: 1 site,
 *   scene 102 F14 `29(20,0,3)` (20 s, expiry event 3, mid-chain).
 * - The other fifteen have ZERO corpus sites: no chunk anywhere contains
 *   them, so no execution can ever reach them — provably unreachable by
 *   construction, not merely unreached.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const COV = read('tests/fixtures/rop4-coverage/coverage.json');
const closure = read('tests/fixtures/rop4-entry-edges/closure.json');
const reach2 = read('tests/fixtures/rop4-reach2/reach2.json');

const W = [...FUNCTION_WIDTHS_ROP4];
const scenario = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));

/** The eighteen: native case, width, corpus sites, reachable sites/chunks, marginal drain. */
const TAIL = [
  // op, case, width, sites, reachSites, reachChunks, marginal
  [8, '0x8b558', 2, 0, 0, 0, 0],
  [13, '0x8b540', 2, 1, 1, 1, 1],
  [29, '0x8b594', 3, 1, 1, 1, 1],
  [30, '0x8b900', 3, 0, 0, 0, 0],
  [31, '0x8b8b8', 1, 0, 0, 0, 0],
  [32, '0x8aff8', 0, 0, 0, 0, 0],
  [62, '0x8b04c', 0, 0, 0, 0, 0],
  [65, '0x8b27c', 1, 1, 1, 1, 1],
  [70, '0x8b04c', 2, 0, 0, 0, 0],
  [83, '0x8b2fc', 1, 0, 0, 0, 0],
  [84, '0x8b2fc', 2, 0, 0, 0, 0],
  [85, '0x8b2fc', 3, 0, 0, 0, 0],
  [86, '0x8b2fc', 3, 0, 0, 0, 0],
  [87, '0x8b2fc', 3, 0, 0, 0, 0],
  [96, '0x8b2fc', 4, 0, 0, 0, 0],
  [98, '0x8b2fc', 1, 0, 0, 0, 0],
  [99, '0x8b2fc', 5, 0, 0, 0, 0],
  [100, '0x8b2fc', 8, 0, 0, 0, 0],
];
const TAIL_OPS = TAIL.map((r) => r[0]);

function decodeAll() {
  // key -> { scene: bool, id, ops: [op], hex }
  const out = new Map();
  for (const rec of scenario.scenes) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        ops.push(op);
        i += W[op];
      }
      out.set(`scene:${rec.id}:F${c.id}`, { scene: true, id: rec.id, ops, hex: c.hex });
    }
  }
  for (const rec of scenario.systemBanks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      const ops = [];
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        ops.push(op);
        i += W[op];
      }
      out.set(`bank:${rec.assetId}:F${c.id}`, { scene: false, id: rec.assetId, ops, hex: c.hex });
    }
  }
  return out;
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

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 tail: jump table starts at PC+8, addls+4 slot is the out-of-range DEFAULT', () => {
  // Dispatch `cmp r6,#0x78 @0x8ae08` + `addls pc,pc,r6,lsl #2 @0x8ae0c`:
  // live table base PC+8 = 0x8ae14, out-of-range DEFAULT in the addls+4
  // slot @0x8ae10 (-> 0x8b000) — NOT case 0. Case 0 lives at the base.
  assert.equal(0x8ae0c + 8, 0x8ae14);
  assert.equal(0x8ae14 - 4, 0x8ae10);
  assert.equal(ROP4_FUNCTION_ROUTES[0].addr, 0x8b5d8);
  assert.equal(ROP4_FUNCTION_ROUTES[120].addr, 0x8b770);
  for (const [op] of TAIL) {
    assert.equal(0x8ae14 + op * 4 <= 0x8aff4, true, `op ${op} slot inside 0x8ae14..0x8aff4`);
  }
  // The three reachable tail slots land on their asserted cases.
  assert.equal(0x8ae14 + 13 * 4, 0x8ae48);
  assert.equal(0x8ae14 + 29 * 4, 0x8ae88);
  assert.equal(0x8ae14 + 65 * 4, 0x8af18);
});

test('rop4 tail: all eighteen enumerated — case, width, sites, reachable, marginal', () => {
  const chunks = decodeAll();
  // Total corpus sites per op (whole 172-scene + 139-bank corpus).
  const sites = new Map(TAIL_OPS.map((op) => [op, 0]));
  for (const v of chunks.values()) {
    for (const op of v.ops) {
      if (sites.has(op)) sites.set(op, sites.get(op) + 1);
    }
  }
  // Reachable scope: the coverage census fixpoint (reach2 134 scenes + closure 95 banks).
  const reachS = new Set(reach2.restated.scenes);
  const reachB = new Set(closure.banks);
  const reachSites = new Map(TAIL_OPS.map((op) => [op, 0]));
  const reachChunks = new Map(TAIL_OPS.map((op) => [op, 0]));
  for (const v of chunks.values()) {
    const inScope = v.scene ? reachS.has(v.id) : reachB.has(v.id);
    if (!inScope) continue;
    const seen = new Set();
    for (const op of v.ops) {
      if (!sites.has(op)) continue;
      reachSites.set(op, reachSites.get(op) + 1);
      if (!seen.has(op)) {
        seen.add(op);
        reachChunks.set(op, reachChunks.get(op) + 1);
      }
    }
  }
  // Marginal drain over the LIVE implemented set (op65+op13+op29 landed):
  // chunks whose blocker set (unimplemented ops contained) is emptied by
  // landing only op.
  const impl = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  assert.equal(impl.size, 106);
  const liveChunks = [];
  for (const [key, v] of chunks) {
    const inScope = v.scene ? reachS.has(v.id) : reachB.has(v.id);
    if (!inScope) continue;
    liveChunks.push([key, [...new Set(v.ops.filter((o) => !impl.has(o)))]]);
  }
  const marginal = new Map();
  for (const op of impl) marginal.set(op, 0);
  for (const [op] of TAIL) {
    if (impl.has(op)) {
      marginal.set(op, 0);
      continue;
    }
    let n = 0;
    for (const [, bl] of liveChunks) {
      if (bl.length === 0) continue;
      if (bl.every((x) => x === op)) n += 1;
    }
    marginal.set(op, n);
  }
  // Pin every column. Widths are read from opcode.js (the assertion below
  // re-reads them — any drift fails here, not silently in the walk).
  for (const [op, kase, width, expSites, expReachSites, expReachChunks, expMarginal] of TAIL) {
    assert.equal(`0x${ROP4_FUNCTION_ROUTES[op].addr.toString(16)}`, kase, `op ${op} case`);
    assert.equal(FUNCTION_WIDTHS_ROP4[op], width, `op ${op} width`);
    assert.equal(sites.get(op), expSites, `op ${op} corpus sites`);
    assert.equal(reachSites.get(op), expReachSites, `op ${op} reachable sites`);
    assert.equal(reachChunks.get(op), expReachChunks, `op ${op} reachable chunks`);
    if (impl.has(op)) continue; // landed ops price nothing marginally now
    assert.equal(marginal.get(op), expMarginal, `op ${op} marginal drain`);
  }
  // The zeros published: fifteen ops occur nowhere in the corpus.
  const zeroSite = TAIL.filter((r) => r[3] === 0).map((r) => r[0]);
  assert.deepEqual(zeroSite, [8, 30, 31, 32, 62, 70, 83, 84, 85, 86, 87, 96, 98, 99, 100]);
  // Cross-check against the frozen census (equal — never relaxed).
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  for (const [op, , , expSites, expReachSites, expReachChunks] of TAIL) {
    if (op === 65) continue; // landed here: census predates the landing
    assert.equal(byOp.get(op).sites, expSites, `census op ${op} sites`);
    assert.equal(byOp.get(op).reachSites, expReachSites, `census op ${op} reachSites`);
    assert.equal(byOp.get(op).reachChunks, expReachChunks, `census op ${op} reachChunks`);
  }
});

test('rop4 tail: the three reachable sites and their chunks', () => {
  const chunks = decodeAll();
  // Scene 3 F4 ends `13(5,12)` then the op112 event-bit write; scene 102
  // F14 carries `29(20,0,3)` mid-chain; scene 74 F2 carries `65(5)`.
  const f4 = chunks.get('scene:3:F4');
  assert.deepEqual(f4.ops.slice(-2), [13, 112]);
  assert.equal(f4.hex.endsWith('0d050c70450000'), true);
  const f14 = chunks.get('scene:102:F14');
  assert.ok(f14.ops.includes(29));
  assert.ok(f14.hex.includes('1d140003'));
  const f2 = chunks.get('scene:74:F2');
  assert.ok(f2.ops.includes(65));
  assert.ok(f2.hex.includes('4105'));
});

test('rop4 tail: op65 runs — width, case, counted-wait park, skip gate', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[65], 1); // direct mov r1,#1 @0x8b27c
  assert.equal(ROP4_FUNCTION_ROUTES[65].addr, 0x8b27c); // op16's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[65].route, 'run');
  // Scene-74's real `65(5)` parks the delay wait for exactly 5 ticks.
  const session = freshSession([synthMap(940, '4105')]);
  assert.equal(session.loadMap(940).wait, 'delay');
  assert.equal(session.delayTicks, 5);
  assert.equal(session.game.frameDelay4, 5);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'frameDelay' && e.opcode === 65),
    { type: 'frameDelay', mapId: 940, opcode: 65, frames: 5 },
  );
  for (let i = 0; i < 4; i += 1) {
    assert.equal(session.tick().wait, 'delay');
  }
  assert.equal(session.tick().wait, null);
  assert.deepEqual(session.snapshot().queue, []);
  // Value 0 stores and continues (no park), exactly like op16.
  const zero = freshSession([synthMap(941, '4100')]);
  assert.equal(zero.loadMap(941).wait, null);
  assert.equal(zero.game.frameDelay4, 0);
  // While skipping, a parked delay releases on the next tick (native
  // yields the skip flag; TickMovie bypasses the @0x87104 hold via
  // MovieSkip) — but the word store already armed.
  const skipped = freshSession([synthMap(942, '4105')]);
  assert.equal(skipped.loadMap(942).wait, 'delay');
  skipped.setSkipEvent(true);
  assert.equal(skipped.tick().wait, null);
  assert.equal(skipped.game.frameDelay4, 5);
});

test('rop4 tail: the fifteen still-closed ops halt naming their native case', () => {
  const closed = [
    ['080000', 8, '8b558'],
    ['1e000000', 30, '8b900'],
    ['1f00', 31, '8b8b8'],
    ['20', 32, '8aff8'],
    ['3e', 62, '8b04c'],
    ['460000', 70, '8b04c'],
    ['5300', 83, '8b2fc'],
    ['540000', 84, '8b2fc'],
    ['55000000', 85, '8b2fc'],
    ['56000000', 86, '8b2fc'],
    ['57000000', 87, '8b2fc'],
    ['6000000000', 96, '8b2fc'],
    ['6200', 98, '8b2fc'],
    ['630000000000', 99, '8b2fc'],
    ['640000000000000000', 100, '8b2fc'],
  ];
  assert.equal(closed.length, 15);
  for (const [hex, op, addr] of closed) {
    const s = freshSession([synthMap(950 + op, hex)]);
    assert.throws(
      () => s.loadMap(950 + op),
      new RegExp(`unsupported function opcode ${op}.*${addr}`),
      `op ${op} fails closed at @0x${addr}`,
    );
  }
  assert.equal(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'fail-closed').length, 15);
});

test('rop4 tail: op13 runs — width, case, char+item use, guards, no park', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[13], 2); // SetCursorType N=2 @0x888c0
  assert.equal(ROP4_FUNCTION_ROUTES[13].addr, 0x8b540); // op15's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[13].route, 'run');
  // Full select: op37(5,1) enables char 5, op49(12) gains item 12 without
  // the op48 popup, then 13(5,12) writes all three cells and continues
  // (mov r5,#1 @0x8b550; TickMovie-13 -> DEFAULT @0x86d30).
  const session = freshSession([synthMap(960, '250501310c0d050c')]);
  assert.equal(session.loadMap(960).wait, null);
  assert.deepEqual(session.game.useData, [12, -1, -1]); // [gd+0x1852] <- cond 14
  assert.equal(session.game.cursorType, 1); // [cursorobj+0x14] <- cond 2
  assert.equal(session.game.contextByte, 5); // [gd+0x1855] <- cond 9
  assert.deepEqual(
    session.effects.find((e) => e.type === 'cursorType' && e.opcode === 13),
    {
      type: 'cursorType', mapId: 960, opcode: 13, operands: [5, 12],
      selected: true, item: 12, charId: 5, applied: true, via: 'SetCursorType13select',
    },
  );
  assert.deepEqual(session.snapshot().queue, []);
  // Guard 1: no enabled char (empty pass-char bank) -> silent no-op.
  const g1 = freshSession([synthMap(961, '0d050c')]);
  assert.equal(g1.loadMap(961).wait, null);
  assert.deepEqual(g1.game.useData, [-1, -1, -1]);
  assert.equal(g1.game.contextByte, 0);
  assert.deepEqual(
    g1.effects.find((e) => e.type === 'cursorType'),
    {
      type: 'cursorType', mapId: 961, opcode: 13, operands: [5, 12],
      selected: false, applied: false, reason: 'no-enabled-char', via: 'SetCursorType13noop',
    },
  );
  // Guard 2: char 6 not in the enable list (only 5 enabled).
  const g2 = freshSession([synthMap(962, '250501310c0d060c')]);
  assert.equal(g2.loadMap(962).wait, null);
  assert.deepEqual(g2.game.useData, [-1, -1, -1]);
  assert.equal(g2.effects.find((e) => e.type === 'cursorType').reason, 'char-not-enabled');
  // Guard 3: char enabled but item 12 unheld.
  const g3 = freshSession([synthMap(963, '2505010d050c')]);
  assert.equal(g3.loadMap(963).wait, null);
  assert.deepEqual(g3.game.useData, [-1, -1, -1]);
  assert.equal(g3.effects.find((e) => e.type === 'cursorType').reason, 'item-unheld');
  // Hero skip: op28(5) makes 5 the hero, so it drops out of the enable
  // list (`cmp r3,[gd+0] @0x902a8`) even though pass-char 5 is set (char 4
  // stays enabled so the list itself is nonempty and the search guard is
  // the one that fires).
  const g4 = freshSession([synthMap(964, '1c05250501250401310c0d050c')]);
  assert.equal(g4.loadMap(964).wait, null);
  assert.equal(g4.game.heroChar, 5);
  assert.equal(g4.game.contextByte, 5); // op28's mirror still stands
  assert.deepEqual(g4.game.useData, [-1, -1, -1]); // op13 wrote nothing
  assert.equal(g4.effects.find((e) => e.via === 'SetCursorType13noop').reason, 'char-not-enabled');
});

test('rop4 tail: op29 runs — width, case, timer program/stop, no park', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[29], 3); // SetParam1 0x1d arm mov r1,#3 @0x8872c
  assert.equal(ROP4_FUNCTION_ROUTES[29].addr, 0x8b594); // op44's twin word
  assert.equal(ROP4_FUNCTION_ROUTES[29].route, 'run');
  // Scene-102's real `29(20,0,3)`: 20 s x 1000, expiry event 3, runFlag 1,
  // the wall-stamp armed lazy with no injected clock (`InsTimerOn @0x91bd8`
  // stores `currentTime @0x97f68` into [gd+0x1918] @0x91c08 and zeroes the
  // rebase acc [gd+0x1920] @0x91c28), and the chunk continues
  // (mov r5,#1 @0x8b5a4; TickMovie-29 DEFAULT).
  const session = freshSession([synthMap(970, '1d140003')]);
  assert.equal(session.loadMap(970).wait, null);
  // [rop4-parity-saves] InsTimerOn @0x91bd8 = InsTimerPause(0) @0x91c30 + tail InsTimerPause(1) @0x91c40: armed PAUSED.
  assert.deepEqual(session.game.insTimerB4, { limitMs: 20000, eventId: 3, runFlag: 1, accMs: 0, stampMs: null, paused: 1 });
  assert.deepEqual(
    session.effects.find((e) => e.type === 'timerProgram' && e.opcode === 29),
    {
      type: 'timerProgram', mapId: 970, opcode: 29, operands: [20, 0, 3],
      value: 20, event: 3, limitMs: 20000, via: 'op29program',
    },
  );
  assert.deepEqual(session.snapshot().queue, []);
  // Value 0 takes the InsTimerOff arm (full @0x91528 init zero: runFlag 0,
  // event s8 -1, limit 0, acc 0, stamp un-stamped).
  const zero = freshSession([synthMap(971, '1d000003')]);
  assert.equal(zero.loadMap(971).wait, null);
  assert.deepEqual(zero.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
  // Negative s16 (0xffff = -1) is the same stop arm (ble @0x887e0).
  const neg = freshSession([synthMap(972, '1dffff00')]);
  assert.equal(neg.loadMap(972).wait, null);
  assert.deepEqual(neg.game.insTimerB4, { limitMs: 0, eventId: -1, runFlag: 0, accMs: 0, stampMs: null, paused: 0 });
});

test('rop4 tail: scene-74 F2 drains statically under the live 106-op set', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const f2 = scenario.scenes.find((r) => r.id === 74).functions.chunks.find((c) => c.id === 2);
  const b = Buffer.from(f2.hex, 'hex');
  const blockers = new Set();
  let i = 0;
  while (i < b.length) {
    const op = b[i++];
    if (!run.has(op)) blockers.add(op);
    i += W[op];
  }
  assert.deepEqual([...blockers].sort((a, b2) => a - b2), []);
});

test('rop4 tail: scene-3 F4 and scene-102 F14 drain statically under the live 106-op set', () => {
  const run = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  for (const [sceneId, chunkId] of [[3, 4], [102, 14]]) {
    const chunk = scenario.scenes.find((r) => r.id === sceneId).functions.chunks.find((c) => c.id === chunkId);
    const b = Buffer.from(chunk.hex, 'hex');
    const blockers = new Set();
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      if (!run.has(op)) blockers.add(op);
      i += W[op];
    }
    assert.deepEqual([...blockers].sort((a, b2) => a - b2), [], `scene:${sceneId}:F${chunkId}`);
  }
});
