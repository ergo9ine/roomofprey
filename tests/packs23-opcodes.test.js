/** PACKS 2+3 OPCODE CENSUS — implemented vs reachable-but-not-implemented.
 *
 * Pack 4 publishes "106 of 121 opcodes run" with pinned zeros. Packs 2 and 3
 * never stated the equivalent number. This test measures it; it reads nothing
 * off a note:
 *  - DEFINED: the frozen width-table length (opcode.js, native evidence).
 *  - IMPLEMENTED: every opcode in the defined space drives through the VM's
 *    execute() on a real staged scene WITHOUT hitting the fail-closed
 *    `unsupported function opcode` halt (fresh session per opcode, operands
 *    zero-filled to the frozen width).
 *  - ZERO-SITE: opcodes with zero occurrences across the whole staged
 *    function corpus (public/assets2|3/maps.json), decoded with the pack's
 *    own decoder (RoP2's native doInterpreteScript byte model; RoP3 incl. the 0xFF
 *    escape rule).
 *  - REACHABLE-BUT-NOT-IMPLEMENTED: opcodes with >=1 corpus site that hit
 *    the fail-closed halt. Both packs assert ZERO — that is the publishable
 *    result.
 *
 * Corpus caveat (same shape as pack 4's drain caveat): zero sites means the
 * staged corpus never emits the opcode, NOT that the opcode is dead in the
 * native game. Read-only: touches no src/ file, runs no browser/lane/sweep.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  FUNCTION_OPCODE_MAX_ROP2, FUNCTION_WIDTHS_ROP2,
} from '../src/game/rop2/opcode.js';
import { loadRoP2Scenario, decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { ROP2_FUNCTION_ROUTES, RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import {
  FUNCTION_OPCODE_MAX_ROP3, FUNCTION_WIDTHS_ROP3, decodeRoP3FunctionChunk,
} from '../src/game/rop3/opcode.js';
import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { ROP3_FUNCTION_ROUTES, RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP2_PACK, ROP3_PACK } from '../src/game/registry.js';

const root = new URL('..', import.meta.url);
const maps2File = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const maps3File = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const content3File = fileURLToPath(new URL('public/assets3/content.json', root));

// ---------- pack 2 ----------

function pack2Session(maps, mapId) {
  const s = new RoP2GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  s.mapId = mapId;
  return s;
}

test('pack2 census: 78 defined, 78 routed, 78 execute without the fail-closed halt', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(FUNCTION_OPCODE_MAX_ROP2, 77, 'defined space is bytes 0..77');
  assert.equal(FUNCTION_WIDTHS_ROP2.length, 78, 'VM file: src/game/rop2/opcode.js');
  assert.equal(ROP2_FUNCTION_ROUTES.length, 78, 'route table covers the full space');
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const unrouted = [];
  for (let op = 0; op <= 77; op += 1) {
    const s = pack2Session(maps, firstId);
    const w = FUNCTION_WIDTHS_ROP2[op];
    try {
      s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: op, operands: Uint8Array.from(new Array(w).fill(0)), offset: 0 },
      );
    } catch (error) {
      if (/unsupported function opcode/.test(error.message)) unrouted.push(op);
      else throw error;
    }
    assert.ok(!s.error || !/unsupported function opcode/.test(s.error.message ?? ''), `op${op} must not fail closed`);
  }
  assert.deepEqual(unrouted, [], 'implemented = 78/78 (no defined opcode hits the fail-closed default)');
});

test('pack2 census: zero-site opcodes are exactly {0,9,35,47} over 2595/2595 exact-EOF chunks', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const hist = new Map();
  let chunks = 0;
  const failures = [];
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      chunks += 1;
      try {
        for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
          hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
        }
      } catch (error) {
        failures.push({ scene: scene.sceneId, chunk: c.id, message: error.message });
      }
    }
  }
  assert.equal(chunks, 2595, 'corpus source: public/assets2/maps.json function chunks');
  assert.deepEqual(failures, [], 'every chunk decodes (exact EOF on the one global table, 90:53 included)');
  const zeros = [];
  for (let op = 0; op <= 77; op += 1) if ((hist.get(op) ?? 0) === 0) zeros.push(op);
  assert.deepEqual(zeros, [0, 9, 35, 47], 'measured zero-site set (corpus: 156 scenes, 2595 chunks)');
});

test('pack2 census: reachable-but-not-implemented is empty', (t) => {
  if (!maps2File) return t.skip('RoP2 maps.json not staged/analysed');
  // Every corpus site decodes inside 0..77 (previous test: zero decode
  // failures) and every opcode in 0..77 has an execute arm (first test), so
  // no reachable opcode can hit the fail-closed halt. The decode bound is
  // re-checked here so this verdict never silently depends on another test.
  const json = JSON.parse(fs.readFileSync(maps2File, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  let outOfRange = 0;
  for (const scene of scenario.byScene.values()) {
    for (const c of scene.functions.chunks) {
      for (const ins of decodeRoP2Function(c.hex, { mapId: scene.sceneId, chunkId: c.id })) {
        if (ins.opcode < 0 || ins.opcode > 77) outOfRange += 1;
      }
    }
  }
  assert.equal(outOfRange, 0, 'no corpus site falls outside the implemented 0..77 space');
});

// ---------- pack 3 ----------

function pack3Session(maps, mapId) {
  let endSections = null;
  try {
    endSections = JSON.parse(fs.readFileSync(content3File, 'utf8')).endings.map((r) => r.section);
  } catch { endSections = null; }
  const s = new RoP3GameSession({
    maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections,
  });
  s.mapId = mapId;
  return s;
}

test('pack3 census: 107 defined, 107 routed, 107 execute without the fail-closed halt', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  assert.equal(FUNCTION_OPCODE_MAX_ROP3, 106, 'defined space is bytes 0..106');
  assert.equal(FUNCTION_WIDTHS_ROP3.length, 107, 'VM file: src/game/rop3/opcode.js');
  assert.equal(ROP3_FUNCTION_ROUTES.length, 107, 'route table covers the full space');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  const scenario = loadRoP3Scenario(json);
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const firstId = maps[0].id;
  const unrouted = [];
  for (let op = 0; op <= 106; op += 1) {
    const s = pack3Session(maps, firstId);
    const w = FUNCTION_WIDTHS_ROP3[op];
    try {
      s.execute(
        { id: 0, pc: 0, instructions: [] },
        { opcode: op, operands: Uint8Array.from(new Array(w).fill(0)), offset: 0 },
      );
    } catch (error) {
      if (/unsupported function opcode/.test(error.message)) unrouted.push(op);
      else throw error;
    }
    assert.ok(!s.error || !/unsupported function opcode/.test(s.error.message ?? ''), `op${op} must not fail closed`);
  }
  assert.deepEqual(unrouted, [], 'implemented = 107/107 (dead ops 0/42/63/65/66/100 are routed, widths asserted)');
});

test('pack3 census: zero-site opcodes are exactly {0,42,63,65,66,100} over 3774/3774 exact-EOF chunks', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  const hist = new Map();
  let chunks = 0;
  let escapes = 0;
  const failures = [];
  for (const s of json.scenes) {
    for (const c of s.functions.chunks) {
      chunks += 1;
      try {
        for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: s.id, chunkId: c.id })) {
          if (ins.escape) escapes += 1;
          else hist.set(ins.opcode, (hist.get(ins.opcode) ?? 0) + 1);
        }
      } catch (error) {
        failures.push({ scene: s.id, chunk: c.id, message: error.message });
      }
    }
  }
  assert.equal(chunks, 3774, 'corpus source: public/assets3/maps.json function chunks');
  assert.deepEqual(failures, [], 'every chunk decodes (exact EOF, zero exemptions)');
  assert.equal(escapes, 0, 'no 0xFF escape at an instruction boundary in the staged corpus');
  const zeros = [];
  for (let op = 0; op <= 106; op += 1) if ((hist.get(op) ?? 0) === 0) zeros.push(op);
  assert.deepEqual(zeros, [0, 42, 63, 65, 66, 100], 'measured zero-site set (matches DEAD_FUNCTION_OPS_ROP3)');
});

test('pack3 census: reachable-but-not-implemented is empty', (t) => {
  if (!maps3File) return t.skip('RoP3 maps.json not staged/analysed');
  const json = JSON.parse(fs.readFileSync(maps3File, 'utf8'));
  let outOfRange = 0;
  for (const s of json.scenes) {
    for (const c of s.functions.chunks) {
      for (const ins of decodeRoP3FunctionChunk(c.hex, { mapId: s.id, chunkId: c.id })) {
        if (!ins.escape && (ins.opcode < 0 || ins.opcode > 106)) outOfRange += 1;
      }
    }
  }
  assert.equal(outOfRange, 0, 'no corpus site falls outside the implemented 0..106 space');
});
