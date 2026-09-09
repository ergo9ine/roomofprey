/** GAME-PACK 4 (RoP4) evtIdx-27 gate verdict: dead content, not a decode gap.
 *
 * The playthrough walk mapped scene 1 (map file 0) completely on foot and
 * parked: C11's only exiting arm (event 39 -> F30 -> op80[22,0]) needs an
 * event whose sole writer (scene-1 F45) is reachable only through cond 27,
 * and no scene-1 placement carries evtIdx 27. This test locks the verdict
 * from the committed decoders plus the raw bytes behind them:
 *
 * - df0_0 is walked byte-by-byte (record 1, hash 0f4959ce): every entry is
 *   flag-set so every extra byte is present, offsets pin the committed
 *   decode, EOF lands exact at 209. There is no room for a dropped field;
 *   27 is genuinely absent from map 0, not lost by the decoder.
 * - the evtIdx domain is swept corpus-wide (172 unique maps): 27 exists
 *   (17 placements on 11 maps), so the decoder handles 27 fine elsewhere.
 * - event 39 has exactly one writer corpus-wide (scenes + system banks):
 *   scene-1 F45 @66; F45's sole referrer is cond 27; the tap + op35-goto
 *   closure over scene 1 never reaches F45 (no op35[27] site exists).
 * - the F51 arm cannot open the gate either: op13's sole corpus site is
 *   scene-3 F4, and F51 is a bare text token with no transition.
 * - the graph's static-candidate entry edge 1 -> 163 (C0 default arm F0)
 *   can never fire: arm 1 is a bare func ref, so first-true-wins always
 *   skips arm 2 (live appends: fresh [1], ev22=1 [2], never [0]).
 *
 * SUPERSEDED, and this file's headline claim with it. That non-claim used to
 * read: scene-1 QTE funcs carry verdict pairs (22,23)/(27,28)/(29,30), but the
 * verdict -> cond-index mapping is PROBABLE only, so a verdict of 27 is not a
 * committed dispatch of cond 27.
 *
 * The sink leg has since been audited end to end (see tests/rop4-qtecond.test.js):
 * a QTE verdict id IS a cond-bank row, forwarded by CheckAndDoEvent @0x88eb8 into
 * DoEvent @0xa0010, which indexes the COND bank at +0x18 @0xa003c with getToken
 * @0x9fa74 bounding it. F44 is reachable, and a WIN dispatches cond 27 -> F45 ->
 * op112[39], which gives event 39 a PLAYER-REACHABLE producer. The gate is alive.
 *
 * So what survives below is narrower than it once was, and deliberately so: the
 * assertions here cover only the VERDICT-FREE fragment of scene 1 -- the tap +
 * entry + op35-goto closure. `!reach.has(45)` says F45 is unreachable WITHOUT a
 * QTE verdict; it does not say F45 is unreachable. Do not read it as the latter
 * again.
 *
 * Reads only: RAW A-band dumps + the committed scenario fixture + the one
 * owned fixture. Imports (never edits) the sibling-owned VM/state for the
 * live arm-table drive, same standing as rop4-events.test.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import {
  loadRoP4Scenario,
  decodeRoP4Function,
  decodeRoP4Condition,
} from '../src/game/rop4/scenario.js';
import {
  resolveEvtIdx,
  condFuncRefs,
} from '../src/game/rop4/events4.js';
import {
  doorsOf,
  zonesOf,
  colAniOf,
  findOp80Targets,
} from '../src/game/rop4/mapfile4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { setSwitchEvent } from '../src/game/state.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OWN = path.join(ROOT, 'tests', 'fixtures', 'rop4-evtidx', 'evtidx.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO, 'utf8')));
const own = JSON.parse(fs.readFileSync(OWN, 'utf8'));

function readRecord(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} missing from manifest`);
  return {
    rec,
    raw: new Uint8Array(fs.readFileSync(
      path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`))),
  };
}

const s16at = (raw, off) => {
  const w = raw[off] | (raw[off + 1] << 8);
  return w >= 0x8000 ? w - 0x10000 : w;
};

const sceneMap = (record) => ({
  id: record.id, imageId: 0, doors: [],
  functions: record.functions, conditions: record.conditions, strings: record.strings,
});
const freshSession = (records) => new RoP4GameSession({
  maps: records, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 }, clearCount: 0,
});

/* ------------------------- 1. map-0 raw bytes ------------------------- */

test('rop4 evtidx: df0_0 raw bytes pin the committed decode with exact EOF', () => {
  const { rec, raw } = readRecord('df0_0');
  assert.equal(rec.index, own.map0.record);
  assert.equal(rec.hash, own.map0.hash);
  assert.equal(raw.length, own.map0.byteLength);
  assert.equal(s16at(raw, 0), own.map0.header.n0);
  assert.equal(s16at(raw, own.map0.header.n1At), own.map0.header.n1);
  assert.equal(s16at(raw, own.map0.header.n2At), own.map0.header.n2);
  assert.equal(raw[own.map0.header.nSecAt], own.map0.header.nSec);
  // Zones: 12 entries of 9 B (8 B fields + 1 B extra, v0 < 0 every time).
  assert.deepEqual([raw[own.map0.zones.sectionAt], raw[own.map0.zones.sectionAt + 1]], [0, 12]);
  own.map0.zones.entries.forEach((want, i) => {
    const v0 = s16at(raw, want.off);
    assert.ok(v0 < 0, `zone#${i} v0 must be flag-set (got ${v0})`);
    assert.equal(raw[want.off + 8], want.extra, `zone#${i} extra`);
  });
  // Door: 1 entry of 9 B at 137.
  assert.deepEqual([raw[own.map0.door.sectionAt], raw[own.map0.door.sectionAt + 1]], [1, 1]);
  assert.ok(s16at(raw, 137) < 0, 'door v0 flag-set');
  assert.equal(raw[137 + 8], own.map0.door.entries[0].extra);
  // Col-Ani: 6 entries of 7 B (6 B fields + 1 B extra, v1 < 0 every time).
  assert.equal(raw[own.map0.colAni.c1At], own.map0.colAni.c1);
  own.map0.colAni.entries.forEach((want, i) => {
    const v1 = s16at(raw, want.off + 2);
    assert.ok(v1 < 0, `keyedA#${i} v1 must be flag-set (got ${v1})`);
    assert.equal(raw[want.off + 6], want.extra, `keyedA#${i} extra`);
  });
  assert.equal(raw[own.map0.c2At], own.map0.c2);
  assert.equal(raw[own.map0.c3At], own.map0.c3);
  // Exact EOF: C2 body (2 x 6 B) + C3 body (1 x 6 B) ends at 209.
  assert.equal(own.map0.c3At + 1 + 6, own.map0.byteLength);
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  assert.equal(dec.exactEof, true);
  assert.deepEqual(zonesOf(dec).map((p) => p.evtIdx), own.map0.zones.entries.map((e) => e.extra));
  assert.deepEqual(doorsOf(dec).map((p) => p.evtIdx), [own.map0.door.entries[0].extra]);
  assert.deepEqual(colAniOf(dec).map((p) => p.evtIdx), own.map0.colAni.entries.map((e) => e.extra));
});

test('rop4 evtidx: map 0 carries 6..17 and no 27', () => {
  const { raw } = readRecord('df0_0');
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const got = [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]
    .map((p) => p.evtIdx).sort((a, b) => a - b);
  assert.deepEqual([...new Set(got)], own.map0.domain);
  assert.equal(own.map0.has27, false);
  assert.ok(!got.includes(27), 'no map-0 placement carries evtIdx 27');
  // Scene 1 (the only map-0 user) owns cond 27 but cannot tap it.
  const sc1 = scenario.byScene.get(1);
  assert.equal(sc1.header.mapFile, 0);
  assert.ok(sc1.conditions.chunks.some((c) => c.id === 27), 'scene-1 cond 27 exists');
  for (const e of new Set(got)) {
    assert.notEqual(e, 27);
    assert.equal(resolveEvtIdx(sc1, 27).status, 'chunk');
  }
});

/* ------------------------- 2. corpus domain ------------------------- */

test('rop4 evtidx: corpus domain pins 27 present elsewhere, decoder drops nothing', () => {
  const hist = new Map();
  let tot = 0;
  let nulls = 0;
  const with27 = [];
  for (let aid = 0; aid <= 171; aid += 1) {
    const { raw } = readRecord(`df${aid}_0`);
    const dec = decodeRoP4MapFile(raw, { name: `df${aid}_0` });
    let local27 = 0;
    for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
      tot += 1;
      if (p.evtIdx === null || p.evtIdx === undefined) { nulls += 1; continue; }
      hist.set(p.evtIdx, (hist.get(p.evtIdx) ?? 0) + 1);
      if (p.evtIdx === 27) local27 += 1;
    }
    if (local27 > 0) with27.push(aid);
  }
  assert.equal(tot, own.corpusEvtIdxDomain.placements);
  assert.equal(nulls, own.corpusEvtIdxDomain.nullExtra);
  assert.deepEqual([...hist.entries()].sort((a, b) => a[0] - b[0]), own.corpusEvtIdxDomain.histogram);
  assert.deepEqual(with27, own.corpusEvtIdxDomain.mapsWith27);
  assert.equal(hist.get(27), own.corpusEvtIdxDomain.count27);
});

/* ------------------------- 3. the gate ------------------------- */

test('rop4 evtidx: scene-1 C11 is the pinned four-arm gate', () => {
  const sc1 = scenario.byScene.get(1);
  const c11 = sc1.conditions.chunks.find((c) => c.id === 11);
  assert.equal(c11.hex, own.gate.c11Hex);
  const refs = condFuncRefs(sc1, 11).map((r) => r.func);
  assert.deepEqual(refs, own.gate.c11Arms.map((a) => a.func));
});

test('rop4 evtidx: F30 is the only live tap exit; F0 never queues', () => {
  const sc1 = scenario.byScene.get(1);
  const carriers = [];
  for (const ch of sc1.functions.chunks) {
    if (findOp80Targets(ch.hex).length > 0) carriers.push(ch.id);
  }
  assert.deepEqual(carriers, own.gate.scene1Op80Funcs);
  const f30 = sc1.functions.chunks.find((c) => c.id === 30);
  assert.deepEqual(
    findOp80Targets(f30.hex).map((t) => [t.offset, t.target]),
    own.gate.f30Op80.map((t) => [t.offset, t.target]),
  );
  // Live arm table on sibling-owned VM sessions (read-only drive):
  // C0 fresh -> [1], ev22=1 -> [2], never [0]: the graph's static-candidate
  // entry edge 1 -> 163 via F0 can never fire (arm 1 is a bare func ref,
  // first-true-wins always skips arm 2).
  const map = sceneMap(sc1);
  const c0 = sc1.conditions.chunks.find((c) => c.id === 0);
  assert.equal(c0.hex, own.gate.c0Shadow.c0Hex);
  let s = freshSession([map]);
  assert.deepEqual(s.evaluateAndQueue(map, c0, 0).map((a) => a.id), [1]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 22, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c0, 0).map((a) => a.id), [2]);
  // C11 live arms match the static decode exactly.
  const c11 = sc1.conditions.chunks.find((c) => c.id === 11);
  s = freshSession([map]);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [28]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 25, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [29]);
  s = freshSession([map]);
  setSwitchEvent(s.game, 39, 1);
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [30]);
  s = freshSession([map]);
  s.game.cursorType = 1;
  assert.deepEqual(s.evaluateAndQueue(map, c11, 11).map((a) => a.id), [51]);
});

test('rop4 evtidx: event 39 has one writer and its only path is undispatchable', () => {
  // Sole writer corpus-wide (scenes + system banks): scene-1 F45 @66.
  const writers = [];
  const all = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  for (const rec of all) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const n of nodes) {
        if (n.opcode === 112 && (n.operands[0] | (n.operands[1] << 8)) === 39) {
          writers.push([scenario.byScene.has(rec.id) ? 'sc' : 'sys', rec.id, ch.id, n.offset]);
        }
      }
    }
  }
  const w = own.gate.event39Writer;
  assert.deepEqual(writers, [['sc', w.scene, w.func, w.offset]]);
  // Sole referrer of F45 is cond 27.
  const sc1 = scenario.byScene.get(1);
  const referrers = sc1.conditions.chunks
    .filter((c) => { try { return condFuncRefs(sc1, c.id).some((r) => r.func === 45); } catch { return false; } })
    .map((c) => c.id);
  assert.deepEqual(referrers, own.gate.f45Referrers);
  // Tap + entry + op35-goto closure over scene 1 never reaches F45
  // (no op35[27]). Seeds: tap-reachable funcs plus entry C0's live outcomes
  // {F1, F2} (C0 fresh appends [1], ev22=1 appends [2] — pinned above).
  const { raw } = readRecord('df0_0');
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const reach = new Set([1, 2]);
  for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
    if (p.evtIdx === null || p.evtIdx === undefined) continue;
    if (resolveEvtIdx(sc1, p.evtIdx).status !== 'chunk') continue;
    for (const r of condFuncRefs(sc1, p.evtIdx)) reach.add(r.func);
  }
  const gotos = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const fid of [...reach]) {
      const ch = sc1.functions.chunks.find((c) => c.id === fid);
      if (!ch) continue;
      const nodes = decodeRoP4Function(ch.hex, { mapId: 1, chunkId: fid });
      for (const n of nodes) {
        if (n.opcode === 35) {
          gotos.add(n.operands[0]);
          try {
            for (const r of condFuncRefs(sc1, n.operands[0])) {
              if (!reach.has(r.func)) { reach.add(r.func); changed = true; }
            }
          } catch { /* dangle target: not a path */ }
        }
      }
    }
  }
  assert.deepEqual([...gotos].sort((a, b) => a - b), own.gate.scene1Op35GotoTargets);
  // Verdict-free fragment only: a QTE WIN at F44 DOES reach F45 (qtecond audit).
  assert.ok(!reach.has(45), 'F45 unreachable by tap + op35 goto ALONE, without a QTE verdict');
  assert.ok(!gotos.has(27), 'no op35[27] site in scene 1');
  assert.ok(!sc1.functions.chunks.some((c) => {
    try {
      return decodeRoP4Function(c.hex, { mapId: 1, chunkId: c.id })
        .some((n) => n.opcode === 41 || n.opcode === 34);
    } catch { return false; }
  }), 'no route/minigame dispatch in scene 1 either');
});

test('rop4 evtidx: the F51 arm cannot open the gate', () => {
  // op13's sole corpus site is scene-3 F4 (not scene 1), and F51 is a bare
  // text token with no transition either way.
  const hits = [];
  const all = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  for (const rec of all) {
    for (const ch of rec.functions.chunks) {
      let nodes;
      try {
        nodes = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch { continue; }
      for (const n of nodes) {
        if (n.opcode === 13) hits.push([rec.id, ch.id, n.offset, ...Array.from(n.operands)]);
      }
    }
  }
  const o = own.gate.op13.site;
  assert.deepEqual(hits, [[o.scene, o.func, o.offset, ...o.operands]]);
  const sc1 = scenario.byScene.get(1);
  const f51 = sc1.functions.chunks.find((c) => c.id === 51);
  assert.equal(f51.hex, own.gate.op13.f51Hex);
  assert.deepEqual(
    decodeRoP4Function(f51.hex, { mapId: 1, chunkId: 51 })
      .map((n) => [n.opcode, Array.from(n.operands)]),
    own.gate.op13.f51Decode,
  );
  assert.equal(findOp80Targets(f51.hex).length, 0, 'F51 carries no transition');
});

/* ------------------------- 4. counts move none ------------------------- */

test('rop4 evtidx: committed counts are unchanged (C band 139)', () => {
  assert.equal(scenario.systemBankCount, 139, 'C band still 139 banks');
  assert.equal(scenario.sceneCount, 172, 'still 172 scenes');
});
