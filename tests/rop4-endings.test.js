/** RoP4 ending-site census — VM-INDEPENDENT static lock (no browser, no VM).
 *
 * The route corpora Pack 4 will mine are produced BY a VM, so a VM-semantics
 * bug would bake itself identically into both sides of any replay comparison
 * (oracle circularity — RoP2's cond-6 incident). This test closes that hole
 * from the OTHER direction: it re-derives, from the native scenario bytes
 * alone (parsers in src/game/rop4/{scenario,cond,opcode}.js — never the VM),
 * where all 40 endings live (op111 sites), what gates dominate each terminal
 * func, and whether the Ending catalog's `scene` agrees with the bytes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDoc } from './fixtures/rop4-endings/extract-endings.mjs';
import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-endings');
const read = (p) => fs.readFileSync(p, 'utf8');
const DOC = JSON.parse(read(path.join(FIX, 'endings.json'))).endings;

/** Measured op111 site census (124 sites); the re-derivation lock below is the
 *  real guard, this table makes a drift readable at a glance. */
const EXPECTED_COUNTS = {
  0: 1, 1: 3, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2,
  10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 20,
  20: 4, 21: 2, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1, 27: 1, 28: 8, 29: 3,
  30: 1, 31: 1, 32: 1, 33: 3, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 45,
};

test('rop4 endings: the fixture re-derives byte-identically from the scenario bytes (lock)', () => {
  const fresh = buildDoc();
  const tracked = JSON.parse(read(path.join(FIX, 'endings.json')));
  assert.deepEqual(fresh, tracked,
    'endings.json no longer matches a fresh static derivation — scenario data or the parsers moved; node tests/fixtures/rop4-endings/extract-endings.mjs');
});

test('rop4 endings: the chain imports no VM and constructs no session', () => {
  const src = read(path.join(FIX, 'extract-endings.mjs'));
  for (const banned of ['vm-', 'vm.js', 'GameSession', 'state4', 'registry', 'new Session', 'createSession']) {
    assert.ok(!src.includes(banned), `extractor must never reference a VM/session (${banned})`);
  }
  assert.ok(!/import[^;]*\bsession\b/i.test(src), 'extractor must never import a session');
  assert.ok(src.includes('scenario.js') && src.includes('cond.js') && src.includes('opcode.js'),
    'the chain is built from the committed parsers only');
});

test('rop4 endings: all 40 ids 0..39 represented, 124 sites, namespace is endings (not events/items)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1, 'op111 carries exactly one operand byte (the ending id)');
  assert.deepEqual(Object.keys(DOC).map(Number).sort((a, b) => a - b), [...Array(40).keys()]);
  let total = 0;
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    assert.equal(e.siteCount, EXPECTED_COUNTS[id], `ending ${id} site count`);
    assert.equal(e.sites.length, e.siteCount);
    total += e.siteCount;
    for (const s of e.sites) {
      assert.equal(s.op, 111);
      assert.equal(s.ending, id, 'the op111 operand IS the ending id (own namespace, not event/item)');
      assert.equal(s.rawHex.slice(0, 2), '6f', 'op byte is 0x6f = 111');
      assert.equal(s.rawHex.slice(2), id.toString(16).padStart(2, '0'), 'operand byte is the ending id');
    }
  }
  assert.equal(total, 124, 'corpus op111 site census');
});

test('rop4 endings: every terminal func has a static gate (cond chunk -> func ref)', () => {
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    for (const b of e.gates) {
      assert.ok(b.gates.length > 0, `ending ${id} bank asset ${b.asset}: no cond chunk references F${b.funcs}`);
      for (const g of b.gates) {
        for (const r of g.refs) {
          for (const p of r.preds) {
            assert.ok(Number.isInteger(p.code) && p.code >= 0 && p.code <= 18, 'predicate code in the RoP4 19-code space');
            assert.ok(typeof p.name === 'string' && Array.isArray(p.operands));
          }
        }
      }
    }
  }
});

test('rop4 endings: op35 park-and-dispatch chains (the RoP2-op21 analogue, VM-free)', () => {
  const tracked = JSON.parse(read(path.join(FIX, 'endings.json')));
  const d = tracked.dispatch;
  assert.equal(d.op, 35, 'the park-and-dispatch opcode is op35 (pump latch 0x23 @0x89390)');
  assert.equal(d.latch, 0x23);
  assert.equal(d.hopCap, 4, 'hop cap covers every simple park path the bytes contain (depths 1..4 exercised, 5+ zero)');
  assert.deepEqual(d.dynamicOps, [34, 41, 45], 'latch arms with dynamic targets are recorded, never followed');
  assert.deepEqual(d.chainEndingIds, [1, 2, 6, 13, 17, 18, 23, 24, 25, 26, 27, 32, 36, 37, 38, 39],
    '16 of the 40 endings gain a chain-reachable gate that direct refs alone missed');
  assert.deepEqual(d.oorSites, [], 'no out-of-range op35 park sits in an ending bank (native no-op @0xa00c8)');
  // Every chain hop re-decodes from the bytes: the hopped-from func really
  // holds op35[chunk] at op35Offset, and every chunk id is a cond chunk of
  // the same bank (cond namespace, never an ending/event id).
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  let depths = new Set();
  let chains = 0;
  for (let id = 0; id < 40; id += 1) {
    const e = tracked.endings[id];
    let sum = 0;
    for (const b of e.gates) {
      sum += b.chains.length;
      const record = b.bank === 'scene' ? scenario.byScene.get(b.scene) : scenario.bySystem.get(b.asset);
      const cc = record.conditions.chunks.length;
      for (const c of b.chains) {
        chains += 1;
        depths.add(c.depth);
        assert.ok(c.depth >= 1 && c.depth <= d.hopCap, `ending ${id}: chain depth in 1..${d.hopCap}`);
        assert.ok(c.headCondChunk >= 0 && c.headCondChunk < cc, 'head chunk in cond range');
        assert.ok(c.innerCondChunk >= 0 && c.innerCondChunk < cc, 'inner chunk in cond range');
        for (const h of c.hops) {
          assert.ok(h.chunk >= 0 && h.chunk < cc, 'hop target in cond range (else a native no-op)');
          const fchunk = record.functions.chunks.find((x) => x.id === h.func);
          assert.ok(fchunk, `F${h.func} present in asset ${b.asset}`);
          const hit = decodeRoP4Function(fchunk.hex, { mapId: record.id, chunkId: fchunk.id })
            .find((i) => i.offset === h.op35Offset);
          assert.ok(hit, `an instruction starts at the hop offset F${h.func}@${h.op35Offset}`);
          assert.equal(hit.opcode, 35, 'the hop instruction IS op35');
          const signed = hit.operands[0] > 127 ? hit.operands[0] - 256 : hit.operands[0];
          assert.equal(signed, h.chunk, 'the hop chunk is s8(op35 operand) — the stashed byte');
        }
        for (const p of [...c.headPreds, ...c.preds]) {
          assert.ok(Number.isInteger(p.code) && p.code >= 0 && p.code <= 18, 'chain pred code in the RoP4 19-code space');
          assert.ok(typeof p.name === 'string' && Array.isArray(p.operands));
        }
      }
    }
    assert.equal(e.chainGates, sum, `ending ${id}: chainGates counts its banks' chains`);
  }
  assert.ok(chains > 0 && depths.has(1) && depths.has(4), `chains exercise depths 1..4 (saw [${[...depths].sort().join(',')}])`);
});

test('rop4 endings: catalog scene cross-check (agreements + the valuable disagreements)', () => {
  const agree = [6, 18, 25];
  const disagree = [36, 37, 38, 39];
  for (let id = 0; id < 40; id += 1) {
    const e = DOC[id];
    if (agree.includes(id)) {
      assert.equal(e.catalogAgreement, 'agree-scene-idx', `ending ${id}: catalog scene ${e.catalogScene} must read as a scene idx`);
      assert.ok(e.sites.some((s) => s.scene === e.catalogScene));
    } else if (disagree.includes(id)) {
      assert.equal(e.catalogAgreement, 'disagree', `ending ${id}: catalog scene ${e.catalogScene} matches no site under either reading`);
    } else {
      assert.equal(e.catalogScene, -1, `ending ${id}: catalog carries no scene claim`);
      assert.equal(e.catalogAgreement, 'no-claim');
    }
  }
});

test('rop4 endings: four byte-exact spot checks (raw hex vs decoded op/operand/chunk)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  const spots = [
    { ending: 6, bank: 'scene', scene: 23, asset: 195, funcChunk: 1, byteOffset: 21, rawHex: '6f06' },
    { ending: 18, bank: 'scene', scene: 58, asset: 230, funcChunk: 1, byteOffset: 7, rawHex: '6f12' },
    { ending: 25, bank: 'scene', scene: 88, asset: 260, funcChunk: 4, byteOffset: 13, rawHex: '6f19' },
    { ending: 36, bank: 'system', scene: null, asset: 456, funcChunk: 1, byteOffset: 22, rawHex: '6f24' },
  ];
  assert.equal(spots.length, 4);
  for (const sp of spots) {
    const record = sp.bank === 'scene' ? scenario.byScene.get(sp.scene) : scenario.bySystem.get(sp.asset);
    assert.ok(record, `bank asset ${sp.asset} present`);
    assert.equal(record.assetId, sp.asset);
    const chunk = record.functions.chunks.find((c) => c.id === sp.funcChunk);
    assert.ok(chunk, `F${sp.funcChunk} present in asset ${sp.asset}`);
    assert.equal(chunk.hex.slice(sp.byteOffset * 2, sp.byteOffset * 2 + 4), sp.rawHex, 'raw bytes at the site');
    const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    const hit = ins.find((i) => i.offset === sp.byteOffset);
    assert.ok(hit, 'an instruction starts exactly at the site offset');
    assert.equal(hit.opcode, 111);
    assert.deepEqual(Array.from(hit.operands), [sp.ending]);
    const fixtureHit = DOC[sp.ending].sites.find((s) => s.asset === sp.asset && s.funcChunk === sp.funcChunk && s.byteOffset === sp.byteOffset);
    assert.ok(fixtureHit, 'the fixture records this exact site');
    assert.equal(fixtureHit.rawHex, sp.rawHex);
  }
});
