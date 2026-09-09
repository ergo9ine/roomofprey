// The skip byte [evmgr+0x7c5] AFTER every corpus op (EventMgr::onFunction @0x8add8 under unicorn, once with the byte 0 and once
// with it 1 before the op; the ops-vectors compare only the return class and lanes, so StopSkip ops could hide). Native rows are
// [op, operand bytes, [[ret, post] for skip 0, [ret, post] for skip 1]] in tools/rop-audit/rop4-vm-cases.mjs corpusOps() order.
// Known StopSkip owners: op20 (SetEffectImage slot @0x87a38 -> StopSkip @0x7e72c) and op26 (GameOver @0x8b1fc).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { corpusOps } from '../tools/rop-audit/rop4-vm-cases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const banks = new Map([...scenario.byScene.values(), ...scenario.bySystem.values()].map((b) => [b.id, b]));
const rows = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'rop4-vm-skip', 'skipflag-vectors.json'), 'utf8'));
const hex = (a) => Buffer.from(a).toString('hex');
const DIMS = new Map([[0, { w: 275, h: 206 }]]);

/** The native harness runs every op inside scene 0's EventMgr; BattleEnd (op 58 gauge win / op 59) dispatches scene 0's chunks. */
function opsMap(bank, op, mapFile) {
  if (op !== 58 && op !== 59) {
    return { id: bank.id, imageId: 0, doors: [], functions: bank.functions, conditions: { count: 1, chunks: [{ id: 0, hex: '' }] }, strings: bank.strings, mapFile };
  }
  const base = banks.get(0);
  const have = new Set(base.strings.entries.map((e) => e.id));
  return {
    id: bank.id, imageId: 0, doors: [],
    functions: base.functions,
    conditions: { count: base.conditions.count, chunks: base.conditions.chunks.map((c) => (c.id === 0 ? { ...c, hex: '' } : c)) },
    strings: { count: base.strings.count, entries: [...base.strings.entries, ...bank.strings.entries.filter((e) => !have.has(e.id))] },
    mapFile,
  };
}

test('post-op skip byte equals the native one for every corpus instruction and both entry values', () => {
  const corpus = corpusOps();
  assert.equal(rows.length, corpus.length);
  const mapFile = banks.get(0).header.mapFile;
  const bad = {};
  let compared = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const [op, operands, r2] = rows[i];
    const e = corpus[i];
    assert.equal(e.op, op, 'corpus order');
    const bank = banks.get(e.at[0]);
    const instr = decodeRoP4Function(hex([op, ...operands]), { mapId: bank.id, chunkId: e.at[1] });
    for (const skip of [0, 1]) {
      const n = r2[skip];
      if (!n) continue;
      const s = new RoP4GameSession({ maps: [opsMap(bank, op, mapFile)], sprites: [], imageDimensions: DIMS, gamePack: { id: 4 }, clearCount: 0 });
      s.loadMap(bank.id);
      s.wait = null; s.funcQueue.length = 0; s.effects.length = 0;
      const entry = { id: e.at[1], pc: 0, instructions: instr };
      s.funcQueue.push(entry);
      s.skipping = skip === 1;
      try { s.execute(entry, instr[0]); } catch { /* the post byte is read whatever the op threw */ }
      compared += 1;
      if ((s.skipping ? 1 : 0) !== n[1]) (bad[`op${op} skip${skip} native=${n[1]}`] ||= []).push(operands.join(','));
    }
  }
  assert.ok(compared > 15000);
  assert.deepEqual(bad, {});
});
