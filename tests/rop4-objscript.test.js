/** GAME-PACK 4 (RoP4) SetObjScript family: ops 50/51/52/54 (+53 native-shape).
 *
 * Native oracle: `EventMgr::SetObjScript @0x884d8` reached from the onFunction
 * case `@0x8b06c` (all five ops; `mov r5,#1` CONTINUE, TickMovie cases 50-54
 * all -> DEFAULT `@0x86d30`). Sub-dispatch `sub r1,#0x32 / cmp #4 @0x884f0 /
 * addls @0x884f4`, slots 0..4 = ops 50..54 at
 * `@0x88510/@0x88584/@0x885b4/@0x885e4/@0x88544` (widths 4/2/2/6/3, exactly
 * `FUNCTION_WIDTHS_ROP4` — read, not re-derived).
 *
 * What an object script IS: live per-room Objects records (kinds 1=colAni
 * +8 / 2=ncolAni +0xc / 3=zones +4 / 4=doors +0 / 5=par +0x10) addressed by
 * evtIdx scan for kinds 1/3/4 and by direct record index for kinds 2/5
 * (`GetEventObjectIndex @0xbb68c`; -1 = absent -> silent return), PLUS
 * persistent per-map GameData switch bits re-applied at load by the *Idx
 * appliers (`@0x93028..@0x934d0` <- `ObjectAutoSet @0xa7ba0` <-
 * `LoadScene @0xab570`; whole-binary BL scan, no other callers).
 *
 * Effect-vs-state verdicts (reader address each way; NO cond and NO tick
 * reads any object bit — TickMovie 50-54 all hit DEFAULT):
 * - op50 motion: EFFECT (live +0x16/+0x18/+0x19 via SetMotion @0xbb3bc;
 *   read back only on the draw path, GetEvtObjectCol @0xbc240) + banked mot
 *   nibble shadow (gd+0x550 / gd+0xd3b, even bit HIGH nibble).
 * - op51 door state: EFFECT (live +0x0a draw byte via SetDoorState @0xbb224;
 *   the door hit-test gates only on +0x1a @0x5ebac) + banked bit gd+0x14b6.
 * - op52 door exist: STATE the VM banks (live +0x1a via SetDoorExist
 *   @0xbb228 gates CheckObject @0x5ebac) + banked bit gd+0x1598.
 * - op54 show: STATE the VM banks (live +0x0a via SetShow @0xbb3f4; zone
 *   reads @0x5ed54, colAni reads @0x5ec14; par draw-only) + per-kind bit.
 * Flow ALWAYS continues (return 1); id-miss and guard-drops are recorded,
 * never silent (native silent returns are replicated as observable effects,
 * cf. the ROP4_SELECT_SWITCH_GUARD precedent — never a no-op).
 *
 * Landing impact (measured vs fixtures): 337 reachable chunks hold a family
 * op (335 op50; the brief's 473 double-counts), 55 have the family as their
 * ONLY blocker, one shadowed op80 (sys bank 379 chunk 24 -> 201,
 * out-of-scene) becomes fireable, no new scene/ending (no
 * transition/cond/ending cells written).
 *
 * Test split: corpus/domain/room-pairing locks are GREEN now; every
 * `objScript ... (red-by-design)` test asserts the post-diff VM behaviour
 * (effect + bank cell + continue) and FAILS today (the VM halts with
 * `unsupported function opcode N (native case @0x8b06c)`).
 *
 * Reads only: committed src decoders, tests/fixtures/rop4-{scenario,
 * coverage,entry-edges,mapfile,objscript}, RAW A-band dumps.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf, colAniOf } from '../src/game/rop4/mapfile4.js';
import {
  ROP4_FUNCTION_ROUTES,
  RoP4GameSession,
} from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-objscript', 'census.json'), 'utf8'));

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRecord = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`)));
const mapCache = new Map();
function roomMap(aid) {
  if (!mapCache.has(aid)) {
    mapCache.set(aid, decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` }));
  }
  return mapCache.get(aid);
}

/** Synthetic map: funcs/conds supplied as hex (established select-test pattern). */
function synthMap(id, funcHexes, condHexes) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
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

/** Post-diff bank read-backs (local: the landing job adds these homes to state4.js). */
function objBit(game, base, bit) {
  const bank = game.objSwitch4;
  assert.ok(bank instanceof Map, 'objSwitch4 bank missing (lands with the diff)');
  return bank.get(`${base}:${bit}`) ?? 0;
}
function objMot(game, base, bit) {
  const bank = game.objMotion4;
  assert.ok(bank instanceof Map, 'objMotion4 bank missing (lands with the diff)');
  return bank.get(`${base}:${bit}`) ?? 0;
}
function objEffect(session, op) {
  return session.effects.find((e) => e.type === 'objScript' && e.opcode === op) ?? null;
}

// ---- green: geometry + routing (read, never re-derived) ----

test('rop4 objscript: ops 50-54 route to case @0x8b06c with widths 4/2/2/6/3', () => {
  assert.deepEqual(
    [50, 51, 52, 53, 54].map((op) => ROP4_FUNCTION_ROUTES[op].addr),
    [0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c, 0x8b06c],
  );
  assert.deepEqual(
    [50, 51, 52, 53, 54].map((op) => FUNCTION_WIDTHS_ROP4[op]),
    [4, 2, 2, 6, 3],
  );
  assert.equal(ROP4_GEOMETRY.functionOpcodeMax, 120);
});

// ---- green: live corpus census reproduces the fixture (all 2,116 sites) ----

test('rop4 objscript: live byte-scan reproduces site counts + kind domains', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
  const banks = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  const sites = { 50: 0, 51: 0, 52: 0, 53: 0, 54: 0 };
  const kinds = { 50: new Set(), 54: new Set() };
  for (const rec of banks) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        const w = FUNCTION_WIDTHS_ROP4[op];
        if (op in sites) {
          sites[op] += 1;
          if (op === 50 || op === 54) kinds[op].add(b[i]);
        }
        i += w;
      }
    }
  }
  for (const op of [50, 51, 52, 53, 54]) {
    assert.equal(sites[op], CENSUS.ops[String(op)].counts.sites, `op ${op} sites`);
  }
  assert.deepEqual([...kinds[50]].sort((a, b) => a - b), CENSUS.ops['50'].domains.kinds);
  assert.deepEqual([...kinds[54]].sort((a, b) => a - b), CENSUS.ops['54'].domains.kinds);
  // op54 kind 4 (door arm @0x88640) is dead in data; doors are driven by op51.
  assert.ok(!kinds[54].has(4), 'op54 kind 4 has zero corpus sites');
});

// ---- green: every checked operand id resolves in its own room table ----

test('rop4 objscript: op ids resolve to live records in their own rooms', () => {
  // scene 96 (map df76): op52 id 16 is a door evtIdx here.
  assert.ok(doorsOf(roomMap(76)).map((d) => d.evtIdx).includes(16));
  // op50 kind-1 evtIdx ids pair with colAni tables.
  assert.ok(colAniOf(roomMap(58)).map((d) => d.evtIdx).includes(30));
  assert.ok(colAniOf(roomMap(82)).map((d) => d.evtIdx).includes(29));
  assert.ok(colAniOf(roomMap(94)).map((d) => d.evtIdx).includes(30));
  // op54 kind-3 evtIdx ids pair with zone tables.
  assert.ok(zonesOf(roomMap(38)).map((d) => d.evtIdx).includes(23));
  assert.ok(zonesOf(roomMap(50)).map((d) => d.evtIdx).includes(10));
  assert.ok(zonesOf(roomMap(53)).map((d) => d.evtIdx).includes(11));
  assert.ok(zonesOf(roomMap(59)).map((d) => d.evtIdx).includes(6));
});

// ---- red-by-design: the VM diff (effect + bank cell + continue) ----

test('rop4 objScript op50 (red-by-design): motion records effect + mot bank, continues', () => {
  // op50 [kind=1, id=6, motA=2, motB=1] (df76-shaped operands).
  const session = freshSession([synthMap(920, ['3201060201'], ['00'])]);
  const snap = session.loadMap(920);
  assert.equal(snap.wait, null);
  const effect = objEffect(session, 50);
  assert.deepEqual(
    [effect.kind, effect.id, effect.motA, effect.motB],
    [1, 6, 2, 1],
  );
  // Mot bank stores motA (the +0x16 value) at the colAni base gd+0x550.
  assert.equal(objMot(session.game, '0x550', 6), 2);
});

test('rop4 objScript op51 (red-by-design): inverted state latches + door-state bit, continues', () => {
  // op51 [doorEvtIdx=16, inv=0] -> state 1 (RSBS @0x8859c); inv=1 -> state 0.
  const session = freshSession([synthMap(921, ['331000'], ['00'])]);
  const snap = session.loadMap(921);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 51).state, 1);
  assert.equal(objBit(session.game, '0x14b6', 16), 1);
  const off = freshSession([synthMap(922, ['331001'], ['00'])]);
  assert.equal(off.loadMap(922).wait, null);
  assert.equal(objEffect(off, 51).state, 0);
  assert.equal(objBit(off.game, '0x14b6', 16), 0);
});

test('rop4 objScript op52 (red-by-design): exist latches + door-exist bit, continues', () => {
  // op52 [doorEvtIdx=11, exist=1] (corpus operands).
  const session = freshSession([synthMap(923, ['340b01'], ['00'])]);
  const snap = session.loadMap(923);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 52).exist, 1);
  assert.equal(objBit(session.game, '0x1598', 11), 1);
});

test('rop4 objScript op54 (red-by-design): zone show latches + zone bit, continues', () => {
  // op54 [kind=3, id=11, show=0] (df53-shaped operands).
  const session = freshSession([synthMap(924, ['36030b00'], ['00'])]);
  const snap = session.loadMap(924);
  assert.equal(snap.wait, null);
  assert.equal(objEffect(session, 54).show, 0);
  assert.equal(objBit(session.game, '0x1131', 11), 0);
});

test('rop4 objScript guards (red-by-design): invalid kind skips, over-guard drops, both continue', () => {
  // op50 kind=3 is rejected by the kind-1<=1 guard (@0xbca98): recorded skip.
  const bad = freshSession([synthMap(925, ['3203060201'], ['00'])]);
  assert.equal(bad.loadMap(925).wait, null);
  assert.equal(objEffect(bad, 50).skipped, true);
  // Bit past the colAni-show guard (< 0xe10) drops observably, like the
  // select-switch guard precedent — never a silent no-op.
  const drop = freshSession([synthMap(926, ['3201060201'], ['00'])]);
  assert.equal(drop.loadMap(926).wait, null);
  const over = objEffect(drop, 50);
  assert.ok(over !== null);
});

test('rop4 objScript op53/op54-kind4 (red-by-design): native-shape arms continue', () => {
  // op53 [kind=1, id=6, x=16, y=-32]: live-only reposition, zero corpus sites.
  const move = freshSession([synthMap(927, ['3501061000e0ff'], ['00'])]);
  assert.equal(move.loadMap(927).wait, null);
  const effect = objEffect(move, 53);
  assert.deepEqual([effect.x, effect.y], [16, -32]);
  // op54 kind=4 door arm (@0x88640): zero sites, synthetic proof only.
  const door = freshSession([synthMap(928, ['36041001'], ['00'])]);
  assert.equal(door.loadMap(928).wait, null);
  assert.equal(objEffect(door, 54).state, 1);
  assert.equal(objBit(door.game, '0x14b6', 16), 1);
});
