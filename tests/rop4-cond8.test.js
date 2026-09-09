/** GAME-PACK 4 (RoP4) cond-8 dynamic dispatch: banks 466/467/469/470 + scene 91.
 *
 * What this proves (all native reads re-decoded for this port — case bodies,
 * never recon labels; full write-up in `.analysis/rop4/spec-scene/cond8.md`):
 *  - cond 8 (`checkParamValue @0x8bd18`, tail `b @0x909a4`): s8
 *    `mem = [g90+op0+0x2fa]`, s8 threshold op1, s8 mode op2; mode 0 ->
 *    `mem < threshold`, else `mem >= threshold`. Corpus: 141 sites, 132
 *    reachable, op0 {1,3,6,7,8,9}, op1 1..10, op2 {0:2, 1:139}.
 *  - The dispatch is first-true-wins over arms that AND several cond-8 GE
 *    tests: scene 91 reads cell 1 (C6: 9-arm ladder thresholds 6..1 + LT +
 *    else; C31: >=7 -> F66, >=1 -> F68, <1 -> F67); banks 466/467/469/470
 *    read cells 6/7/8/9 in C0 (22/22/16/17 arms, interleaved cond-3
 *    defaultSwTriple arms). The runtime chooser is the param bank itself.
 *  - Re-measured under the 101-op VM: all 132 reachable sites' own-arm
 *    func targets drain opcode-wise (11 chunks). Qualifications are pinned,
 *    not hidden: scene-91 C6/F2 carries the op35 tail-dispatch yield, and
 *    C31/F66 parks the op26 gameover hold BEFORE its op111[26] unlock.
 *  - A crafted save (fixture `crafted-save.json`, every cell inside the
 *    op116 [-10,10] clamp with an in-script producer) routes C31 -> F66
 *    live: gameover park, resolve, ending 26 unlocks. Ending 26 already
 *    arrives via the C30 derived route (replay SATISFIABLE ARRIVED), and no
 *    C0/C6/C31 arm target in any of the four banks carries op80/op26/op111,
 *    so the crafted save opens no scene or ending that is otherwise closed.
 *  - The one-shot shape IS present, on scene-91 entry, and it is observed
 *    through effects, never a state sample: entry 1 runs C0 -> F0
 *    (`paramAdd` [1,+4] 0->4 AND `eventSwitch` 782:=1 via op112[14,3,1]
 *    `SetSwitch70 @0x87d48`), which latches C0's own arm shut; entry 2
 *    re-routes to F1 with neither effect. Bank writebacks (F13+:
 *    op116[cell,+1] then op80) are the opposite shape — accumulators that
 *    re-fire, no consume.
 *
 * Reads only besides the owned files: the committed scenario fixture, the
 * cond-sites census, the sibling-owned VM (imported, never edited).
 * No image is opened anywhere (hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { parseRoP4ConditionChunk } from '../src/game/rop4/cond.js';
import { decodeFunctionChunk } from '../src/game/script.js';
import { ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { ROP4_EXCLUDED_LANES } from '../src/game/rop4/save4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-scenario/scenario.json`, 'utf8')));
const sites = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-conds/cond-sites.json`, 'utf8')).sites;
const dispatchMap = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-cond8/dispatch-map.json`, 'utf8'));
const crafted = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/rop4-cond8/crafted-save.json`, 'utf8'));

// 101 implemented ops: everything except the 20 fail-closed ones (STATUS §2).
const UNIMPL = new Set([8, 13, 29, 30, 31, 32, 43, 62, 65, 70, 83, 84, 85, 86, 87, 95, 96, 98, 99, 100]);

const H = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const unitOf = (kind, id) => (kind === 'scene' ? scenario.byScene.get(id) : scenario.bySystem.get(id));
const armsOf = (unit, cid) => {
  const chunk = unit.conditions.chunks.find((c) => c.id === cid);
  const nodes = parseRoP4ConditionChunk(H(chunk.hex), unit.functions.chunks.length, {});
  return nodes.flatMap((n) => (n.kind === 'branch' ? n.branches : []));
};
const armText = (arm) => arm.map((n) => (n.kind === 'cond'
  ? `c${n.code}[${Array.from(n.operands)}]` : `F${n.id}`)).join(' ');
const opsOf = (unit, fid) => decodeFunctionChunk(
  H(unit.functions.chunks.find((c) => c.id === fid).hex), {}, ROP4_GEOMETRY,
).map((i) => i.opcode);
const blockersOf = (unit, fid) => [...new Set(opsOf(unit, fid).filter((o) => UNIMPL.has(o)))].sort((a, b) => a - b);

const asMap = (record, id) => ({
  id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});
function settle(session, n = 600) {
  for (let i = 0; i < n && (session.wait !== null || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'showTitle') session.advanceShowTitle();
    else session.tick();
  }
  return session.wait;
}
const cond = (session, code, ops) => session.evaluateCondition(
  { code, operands: Uint8Array.from(ops), offset: 0 }, 0,
);

/* ------------------------- census denominator ------------------------- */

test('rop4 cond8 dispatch: census pins 141 sites / 132 reachable', () => {
  const c8 = sites.filter((s) => s.code === 8);
  assert.equal(c8.length, 141);
  assert.equal(c8.filter((s) => s.reachable).length, 132);
  assert.deepEqual([...new Set(c8.map((s) => s.ops[0]))].sort((a, b) => a - b), [1, 3, 6, 7, 8, 9]);
});

/* ------------------------- dispatch fixture drift ------------------------- */

test('rop4 cond8 dispatch: fixture matches the live parse (arm counts)', () => {
  const expect = { 'scene:91': ['C6', 'C31'], 'bank:466': ['C0'], 'bank:467': ['C0'], 'bank:469': ['C0'], 'bank:470': ['C0'] };
  for (const [key, chunks] of Object.entries(expect)) {
    const [kind, id] = key.split(':');
    const live = armsOf(unitOf(kind, Number(id)), Number(chunks[0].slice(1)));
    assert.ok(live.length > 0, `${key} parses`);
    for (const c of chunks) {
      const liveArms = armsOf(unitOf(kind, Number(id)), Number(c.slice(1)));
      const pinned = dispatchMap.chunks[key][c];
      assert.equal(liveArms.length, pinned.length, `${key} ${c} arm count`);
      assert.deepEqual(liveArms.map(armText), pinned.map((arm) => arm.map((n) => (n.func !== undefined
        ? `F${n.func}` : `c${n.cond}[${n.ops}]`)).join(' ')), `${key} ${c} arms`);
    }
  }
  assert.deepEqual(
    Object.fromEntries(Object.entries(dispatchMap.chunks).map(([k, v]) => [k,
      Object.keys(v).filter((x) => x[0] === 'C').map((c) => [c, v[c].length])])),
    {
      'scene:91': [['C6', 9], ['C31', 3]],
      'bank:466': [['C0', 22]],
      'bank:467': [['C0', 22]],
      'bank:469': [['C0', 16]],
      'bank:470': [['C0', 17]],
    },
  );
});

/* ------------------------- what the gate leads to ------------------------- */

test('rop4 cond8 dispatch: scene-91 C6 ladder thresholds 6..1 + LT + else', () => {
  const s91 = unitOf('scene', 91);
  assert.deepEqual(armsOf(s91, 6).map(armText), [
    'c2[1] F70',
    'c3[15,3,255,255,255,255] c8[1,6,1] F9',
    'c3[15,3,255,255,255,255] c8[1,5,1] F8',
    'c3[15,3,255,255,255,255] c8[1,4,1] F7',
    'c3[15,3,255,255,255,255] c8[1,3,1] F6',
    'c3[15,3,255,255,255,255] c8[1,2,1] F5',
    'c3[15,3,255,255,255,255] c8[1,1,1] F4',
    'c3[15,3,255,255,255,255] c8[1,1,0] F3',
    'F2',
  ]);
  assert.deepEqual(armsOf(s91, 31).map(armText), [
    'c8[1,7,1] F66',
    'c8[1,1,1] F68',
    'c8[1,1,0] F67',
  ]);
});

test('rop4 cond8 dispatch: bank C0 arms AND cells 6..9; writebacks carry op116 then op80', () => {
  // Spot-check the conjunction shape (every arm ANDs GE tests, first true wins).
  const b466 = unitOf('bank', 466);
  const arms = armsOf(b466, 0).map(armText);
  assert.equal(arms[1], 'c8[6,9,1] c8[7,9,1] c8[8,9,1] c8[9,9,1] F7');
  assert.equal(arms[21], 'F0');
  // Writeback funcs (C6..C9 arms): op116[cell,+1] then the op80 hop.
  // op80 operands are s16 LE: [39,1] = 295, [42,1] = 298, [38,1] = 294,
  // [40,1] = 296, [41,1] = 297, [47,1] = 303. Bank 469 is asymmetric in
  // the corpus itself (op1/op89/op116 agree inside each func, so this is
  // script shape, not a decode slip): its C8/C9 c3-arms (F22/F24) both
  // pump cell 7, leaving cells 8/9 to the else-arms (F21/F23).
  const writebacks = {
    466: { count: 4, cells: [6, 7, 8, 9], hops: [295] },
    467: { count: 4, cells: [6, 7, 8, 9], hops: [298] },
    469: { count: 8, cells: [6, 6, 7, 7, 7, 7, 8, 9], hops: [294, 296] },
    470: { count: 4, cells: [6, 7, 8, 9], hops: [297] },
  };
  for (const [bank, spec] of Object.entries(writebacks)) {
    const u = unitOf('bank', Number(bank));
    const f = dispatchMap.chunks[`bank:${bank}`].funcs;
    const hits = Object.entries(f).filter(([, v]) => v.op116 && v.op80);
    assert.equal(hits.length, spec.count, `bank-${bank} writeback func count`);
    assert.deepEqual(hits.map(([, v]) => v.op116[0][0]).sort((a, b) => a - b), spec.cells, `bank-${bank} pumped cells`);
    for (const [, v] of hits) assert.ok(spec.hops.includes(v.op80[0]), `bank-${bank} hop`);
    void u;
  }
});

/* ------------------------- chooser rule over the bank ------------------------- */

test('rop4 cond8 dispatch: GE/LT arms read live param cells (bank cells 6..9)', () => {
  const session = freshSession([{
    id: 700, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  }]);
  session.loadMap(700);
  session.game.paramBytes4 = [0, 0, 0, 0, 0, 0, 9, 6, 4, 3, 0, 0, 0, 0, 0];
  assert.equal(cond(session, 8, [6, 9, 1]), true); // bank-466 arm-1 head
  assert.equal(cond(session, 8, [7, 9, 1]), false);
  assert.equal(cond(session, 8, [8, 9, 1]), false);
  assert.equal(cond(session, 8, [9, 9, 1]), false);
  session.game.paramBytes4[7] = 9;
  session.game.paramBytes4[8] = 9;
  session.game.paramBytes4[9] = 9;
  assert.equal(cond(session, 8, [7, 9, 1]), true);
  assert.equal(cond(session, 8, [1, 1, 0]), true); // default-zero cell reads LT true
});

/* ------------------------- re-measure: 132/132 past the gate ------------------------- */

test('rop4 cond8 dispatch: re-measured 132/132 own-arm targets drain under 101 ops', () => {
  const reachable = sites.filter((s) => s.code === 8 && s.reachable);
  assert.equal(reachable.length, 132);
  const byChunk = new Map();
  for (const s of reachable) {
    const k = `${s.kind}:${s.id}:C${s.chunk}`;
    if (!byChunk.has(k)) byChunk.set(k, []);
    byChunk.get(k).push(s);
  }
  assert.equal(byChunk.size, 11);
  let drained = 0;
  const held = [];
  for (const [k, list] of byChunk) {
    const [kind, id, c] = k.split(':');
    const u = unitOf(kind, Number(id));
    const arms = armsOf(u, Number(c.slice(1)));
    for (const s of list) {
      const arm = arms.find((a) => a.some((n) => n.kind === 'cond' && n.code === 8
        && Array.from(n.operands).join(',') === s.ops.join(',')));
      assert.ok(arm, `${k} ${s.ops} sits in exactly one arm`);
      const target = arm.find((n) => n.kind === 'func').id;
      const blockers = blockersOf(u, target);
      if (blockers.length === 0) drained += 1;
      else held.push(`${k} [${s.ops}] -> F${target} halts at op${blockers}`);
    }
  }
  assert.deepEqual(held, [], 'no reachable cond-8 arm halts on an unimplemented op');
  assert.equal(drained, 132);
  // Qualifications, pinned not hidden: F2 yields through the op35
  // tail-dispatch (`mov r5,#1` HOLD released by MovieSkip @0x86968, never a
  // route block); F66 parks the op26 gameover hold BEFORE op111[26].
  const s91 = unitOf('scene', 91);
  assert.ok(opsOf(s91, 2).includes(35), 'scene-91 F2 carries the op35 yield');
  const f66 = opsOf(s91, 66);
  assert.ok(f66.includes(26) && f66.includes(111), 'scene-91 F66 parks gameover before ending unlock');
  assert.ok(f66.indexOf(26) < f66.indexOf(111), 'park precedes the unlock in F66');
});

/* ------------------------- transition observed, not sampled ------------------------- */

test('rop4 cond8 dispatch: bank-466 C6 -> F13 latches cell 6 and fires the 295 hop', () => {
  const b466 = unitOf('bank', 466);
  const session = freshSession([asMap(b466, 466)]);
  session.game.cursorType = 0; // C6 arm 0 needs cursor == 1; 0 falls to F13
  session.loadMap(466);
  assert.equal(settle(session), null, 'bank entry settles idle');
  const mark = session.effects.length;
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  // H1 `camera-effect-ops-collapse`: op89[1,2,2] no longer runs through —
  // SetEffCoverOut @0xa7e14 arms state 5 [+0xbc] := 2 and TickMovie-89
  // @0x87194 holds until SetCameraEffOff, so the latch waits for the ramp.
  assert.equal(session.snapshot().wait, 'camera', 'F13 parks at the op89 cover-out');
  assert.deepEqual(session.effects.slice(mark).filter((e) => e.type === 'paramAdd'), [],
    'op116 has not run behind the park');
  for (let i = 0; i < 8 && session.snapshot().wait === 'camera'; i += 1) session.tick();
  const ran = session.effects.slice(mark);
  // Past the release the dispatch runs synchronously through op116; the
  // op80 yield parks.
  assert.equal(session.snapshot().wait, 'yield', 'the park released into the op80 yield');
  assert.deepEqual(
    ran.filter((e) => e.type === 'paramAdd').map((e) => [e.id, e.delta, e.before, e.after]),
    [[6, 1, 0, 1]],
  );
  assert.equal(session.game.paramBytes4[6], 1);
  // One tick releases the op80 yield: the transition effect fires, then the
  // hop itself throws at the single-map harness boundary (map 295 is not a
  // shipped scene/bank). The effect — not the hop — is the assertion.
  try {
    settle(session);
  } catch (error) {
    assert.match(error.message, /unknown map 295/, 'hop targets map 295 past the harness');
  }
  const hop = session.effects.slice(mark).find((e) => e.type === 'transition');
  assert.deepEqual([hop.mapId, hop.targetMapId, hop.via], [466, 295, 'op80']);
});

test('rop4 cond8 dispatch: scene-91 entry one-shot latches its own arm shut', () => {
  const s91 = unitOf('scene', 91);
  const session = freshSession([asMap(s91, 91)]);
  session.loadMap(91);
  assert.notEqual(settle(session), undefined);
  const entry = session.effects.filter((e) => e.type === 'paramAdd' || e.type === 'eventSwitch');
  // C0 else-arm F0: op116[1,+4] (`SetParamValue @0x92ef8`) pumps cell 1 AND
  // op112[14,3,1] (`SetSwitch70 @0x87d48`) latches event 782 — the exact
  // switch C0 arm 0 tests (`c3[14,3,...]`).
  assert.deepEqual(entry.map((e) => e.type), ['paramAdd', 'eventSwitch']);
  assert.deepEqual([entry[0].id, entry[0].delta, entry[0].before, entry[0].after], [1, 4, 0, 4]);
  assert.deepEqual([entry[1].id, entry[1].value, entry[1].wrote], [782, 1, true]);
  assert.equal(session.game.paramBytes4[1], 4);
  const mark = session.effects.length;
  session.loadMap(91);
  settle(session);
  // Re-entry re-routes C0 -> F1: no pump, no latch write. Observed through
  // the effect stream (a state sample alone would show 4 either way).
  assert.deepEqual(
    session.effects.slice(mark).filter((e) => e.type === 'paramAdd' || e.type === 'eventSwitch'),
    [],
  );
  assert.equal(session.game.paramBytes4[1], 4);
});

/* ------------------------- crafted save: opens nothing new ------------------------- */

test('rop4 cond8 dispatch: crafted save round-trips byte-identical, native-shaped', () => {
  assert.equal(crafted.paramBytes4.length, 15, '15 s8 cells, save record +0x13B1 extent');
  assert.ok(crafted.paramBytes4.every((v) => Number.isInteger(v) && v >= -10 && v <= 10),
    'every cell inside the op116 clamp: a playthrough could write it');
  for (const lane of crafted.excludedLanes) assert.ok(ROP4_EXCLUDED_LANES.includes(lane), `${lane} stays excluded`);
  const synth = () => {
    const session = freshSession([{
      id: 7, imageId: 0, doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }]);
    session.enterMap(7);
    return session;
  };
  const session = synth();
  session.game.paramBytes4 = [...crafted.paramBytes4];
  const before = session.exportRoP4Checkpoint();
  const fresh2 = synth();
  fresh2.importRoP4Checkpoint(before);
  assert.deepEqual(fresh2.exportRoP4Checkpoint().paramBytes4, before.paramBytes4);
  assert.deepEqual(fresh2.game.paramBytes4, crafted.paramBytes4);
});

test('rop4 cond8 dispatch: crafted cell1=10 routes C31 -> F66, parks, resolves to ending 26', () => {
  const s91 = unitOf('scene', 91);
  const session = freshSession([asMap(s91, 91)]);
  session.loadMap(91);
  settle(session);
  session.game.paramBytes4[1] = 10; // the crafted-save arm: C31 arm 0 (1,7,1)
  assert.equal(session.dispatchDynamicEvent(255, 31), true);
  settle(session);
  assert.equal(session.wait, 'gameover', 'F66 parks the op26 hold before op111[26]');
  assert.ok(session.effects.some((e) => e.type === 'gameover' && e.via === 'op26'), 'park observed as an effect');
  assert.equal(session.pendingMapId, null, 'no scene opens on the way to the park');
  const mark = session.effects.length;
  session.resolveGameOver();
  settle(session);
  const ending = session.effects.slice(mark).find((e) => e.type === 'ending');
  assert.deepEqual([ending?.endingId, ending?.unlocked], [26, true], 'op111[26] fires past the resolved hold');
});

test('rop4 cond8 dispatch: no C0/C6/C31 arm target leaves its host (nothing new to open)', () => {
  // Every arm target in the five dispatch chunks stays intra-host: zero
  // op80 (scene transition), zero op26, zero op111 — except scene-91 F66
  // (op26 + op111[26], covered above; ending 26 already arrives via the
  // C30 derived route, replay SATISFIABLE ARRIVED). A crafted save can only
  // pick WHICH intra-host presentation runs, never a new scene or ending.
  const chunks = [['scene', 91, [6, 31]], ['bank', 466, [0]], ['bank', 467, [0]], ['bank', 469, [0]], ['bank', 470, [0]]];
  const leavers = [];
  for (const [kind, id, cids] of chunks) {
    const u = unitOf(kind, id);
    for (const cid of cids) {
      const targets = new Set(armsOf(u, cid).flatMap((a) => a.filter((n) => n.kind === 'func').map((n) => n.id)));
      for (const fid of targets) {
        const ops = opsOf(u, fid);
        const marks = [80, 26, 111].filter((o) => ops.includes(o));
        if (marks.length > 0 && !(kind === 'scene' && id === 91 && fid === 66)) {
          leavers.push(`${kind}:${id}:C${cid} -> F${fid} carries op${marks}`);
        }
      }
    }
  }
  assert.deepEqual(leavers, [], 'dispatch stays intra-host');
  // And the producers are in-script, so the satisfying values are
  // playthrough-reachable, not save-hack-only: scene-91 F0/F62-65 write
  // cell 1, banks 359-363/471-480 write cell 3, the four banks write 6..9.
  const f = dispatchMap.chunks['scene:91'].funcs;
  assert.deepEqual(f.F0.op116, [[1, 4]], 'entry pumps cell 1 without any save');
  assert.deepEqual(f.F64.op116, [[1, 1]], 'C30 re-pumps cell 1 in-script');
});
