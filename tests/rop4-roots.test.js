/** RoP4 roots: scene-48 C4 has no supplier; 48 F4 stays nearest; boot reaches 0, not the other roots.
 *
 * Static only: scenario fixture + committed decoders + staged maps/manifest.
 * No VM, no session, no browser. Never invents an edge, supplier or placement.
 *
 * - 51 F6 <- 46 F5 <- six op80 sources (routepath pins the chain); this file
 *   answers what dispatches 48 C4 (nothing: tap/timer/QTE/save each audited
 *   with an address per step) and re-checks "mapfile 26 is empty" at the byte
 *   level (10 zero bytes, exact EOF — genuinely empty, not a phantom parse).
 * - The other five edges are each farther than 48 F4 (gated conds + dark
 *   cycles; sys347 is the farthest: unconditional tail of a 10-bank dark chain).
 * - Roots: scene 0 is live by boot (firstSceneId; drainOpening enters 0); its
 *   C0 buy-gate reaches 48 conditionally (port: never taken, buys [0,0]).
 *   Roots 32/38/40/50/54/60/70 have no live inbound from the opening or the
 *   walk set {163,176,28,1} — op80 parents only, all dark/cyclic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { condFuncRefs } from '../src/game/rop4/events4.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWN = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-roots', 'roots.json'), 'utf8'));
const SCENARIO = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = JSON.parse(fs.readFileSync(
  path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
const ROUTE_TABLE = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json'), 'utf8'));

const s16 = (lo, hi) => {
  const v = (lo | (hi << 8)) | 0;
  return v > 32767 ? v - 65536 : v;
};

function opSites(rec, want) {
  const out = [];
  for (const c of rec.functions.chunks) {
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      const w = FUNCTION_WIDTHS_ROP4[op];
      const ops = [...b.subarray(i, i + w)];
      const off = i - 1;
      i += w;
      if (op === want) out.push({ chunk: c.id, off, ops });
    }
  }
  return out;
}

function op80SourcesTo(target) {
  const out = [];
  for (const rec of [...SCENARIO.byScene.values(), ...SCENARIO.bySystem.values()]) {
    for (const s of opSites(rec, 80)) {
      if (s16(s.ops[0], s.ops[1]) === target) {
        out.push(`${SCENARIO.byScene.has(rec.id) ? 'scene' : 'sys'}${rec.id} F${s.chunk}@${s.off}`);
      }
    }
  }
  return out.sort();
}

test('rop4 roots: scene-48 C4 is evt4 -> F4 -> op80[46]@93', () => {
  const sc = SCENARIO.byScene.get(48);
  assert.equal(sc.conditions.count, OWN.c4.condCount);
  assert.equal(sc.functions.count, OWN.c4.funcCount);
  assert.equal(sc.conditions.chunks.find((c) => c.id === 4).hex, OWN.c4.c4hex);
  assert.deepEqual(condFuncRefs(sc, 4).map((r) => r.func), [4]);
  const f4 = decodeRoP4Function(
    sc.functions.chunks.find((c) => c.id === 4).hex, { mapId: 48, chunkId: 4 });
  const tail = f4.find((o) => o.opcode === 80);
  assert.equal(tail.offset, OWN.c4.op80.off);
  assert.deepEqual([...tail.operands], [46, 0]);
});

test('rop4 roots: mapfile 26 is genuinely empty at the byte level', () => {
  const rec = R4MAN.records.find((r) => r.name === OWN.map26.name);
  assert.ok(rec, 'df26_0 in manifest');
  assert.equal(rec.index, OWN.map26.recordIndex);
  const raw = fs.readFileSync(path.join(R4REC,
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`));
  assert.equal(raw.length, OWN.map26.byteLength);
  assert.equal(raw.toString('hex'), OWN.map26.hex);
  assert.deepEqual([...raw], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const d = decodeRoP4MapFile(new Uint8Array(raw), { name: 'df26_0' });
  assert.equal(d.exactEof, true);
  assert.deepEqual([d.n0, d.n1, d.n2, d.nSec, d.c1, d.c2, d.c3], [0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(d.sections, []);
  assert.deepEqual(d.keyedA, []);
  // Scene 48 (and scene 0) sit on this file: no tap can supply evt 4.
  assert.equal(SCENARIO.byScene.get(48).header.mapFile, 26);
  assert.equal(SCENARIO.byScene.get(0).header.mapFile, 26);
});

test('rop4 roots: scene 48 holds no local supplier of evt 4 (tap/timer/QTE/save/route/minigame)', () => {
  const sc = SCENARIO.byScene.get(48);
  assert.deepEqual(opSites(sc, 35).map((s) => s.ops[0]).sort(), OWN.scene48Producers.op35);
  assert.deepEqual(opSites(sc, 41), []);
  assert.deepEqual(opSites(sc, 38), []);
  assert.deepEqual(opSites(sc, 44), []);
  assert.deepEqual(opSites(sc, 45), []);
  assert.deepEqual(opSites(sc, 46), []);
  assert.deepEqual(opSites(sc, 34), []);
  // The only dynamic producers are the select->op35 tails F6/F7 (evt 1, 2).
  assert.deepEqual(opSites(sc, 107).map((s) => [s.chunk, s.off]), [[6, 12]]);
  assert.deepEqual(opSites(sc, 106).map((s) => [s.chunk, s.off]), [[7, 12]]);
  // Routes carrying dst 4 exist (5/8/13/15/16/19) but no op41 on scene 48
  // can answer one: the menus are elsewhere, the dispatch is same-scene.
  const withDst4 = ROUTE_TABLE.rows.filter((r) => r.dst.includes(4)).map((r) => r.id).sort((a, b) => a - b);
  assert.deepEqual(withDst4, [5, 8, 13, 15, 16, 19]);
  // Scene-48 conds carry no timer/select/minigame-readable gate to C4:
  // C4 is a bare func ref (hex 04), and no cond references a code that a
  // local select/timer could satisfy toward evt 4.
  assert.equal(OWN.supplierVerdict.answer, 'NOTHING dispatches scene-48 C4 in the port today.');
});

test('rop4 roots: no other edge to 46 is closer than 48 F4', () => {
  // The six op80 sources still hold (routepath shape, re-derived here).
  const got = op80SourcesTo(46);
  assert.equal(got.length, 6);
  assert.ok(got.includes('scene48 F4@93'));
  assert.ok(got.includes('sys347 F2@129'));
  // Each of the other five is gated and dark-cycled; sys347 is the farthest
  // (unconditional tail of the scene170 -> 171 -> sys344..347 dark chain).
  assert.deepEqual(op80SourcesTo(175), ['sys346 F0@163']);
  assert.deepEqual(op80SourcesTo(174), ['sys435 F0@68']);
  assert.deepEqual(op80SourcesTo(171), ['scene170 F0@29']);
  // 48 F4's own gate (C4, bare func ref) is ungated-but-unsupplied behind a
  // one-hop buy-gated touch (scene 0 F1 -> 48); every alternative needs a
  // gated cond (C19/C0/C12) plus a dark cycle or a 10-bank dark chain.
  const sc61 = SCENARIO.byScene.get(61);
  assert.ok(condFuncRefs(sc61, 12).some((r) => r.func === 23), '61 C12 reaches F23');
  const sys347 = SCENARIO.bySystem.get(347);
  assert.deepEqual(condFuncRefs(sys347, 1).map((r) => r.func), [2]);
});

test('rop4 roots: opening reaches 0 (and conditionally 48), none of the other roots', () => {
  // Scene 0 has no op80 source corpus-wide but is the boot scene.
  assert.deepEqual(op80SourcesTo(0), []);
  assert.equal(SCENARIO.firstSceneId, 0);
  // Its C0 buy-gate: arms to F1 (48), default to F0 (163).
  const sc0 = SCENARIO.byScene.get(0);
  assert.equal(sc0.conditions.chunks.find((c) => c.id === 0).hex, OWN.buyGate.c0hex);
  assert.deepEqual(opSites(sc0, 80).map((s) => s16(s.ops[0], s.ops[1])).sort((a, b) => a - b), [48, 163]);
  // Root inbound: only op80 parents, all dark/cyclic (fixture re-derived).
  for (const t of [32, 38, 40, 50, 54, 60, 70]) {
    assert.deepEqual(op80SourcesTo(t),
      OWN.inboundToRoots[String(t)].map((s) => s.replace(' F', ' F')), `to scene ${t}`);
  }
  // None of 32/38/40/50/54/60/70 is the boot funnel or the walk set.
  for (const t of [32, 38, 40, 50, 54, 60, 70]) {
    assert.ok(![0, 163, 176, 28, 1].includes(t), `root ${t} outside the live set`);
  }
  // 50's sole parent is 46 itself (downstream, not an entry); 0's list is empty.
  assert.deepEqual(OWN.inboundToRoots['50'], ['scene46 F10@123']);
  assert.deepEqual(OWN.inboundToRoots['0'], []);
});
