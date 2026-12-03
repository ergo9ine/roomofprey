// Consolidated unit suite (9 source files): tests/unit/rop4/rop4-routes.test.js
import { describe as __suiteDescribe } from 'node:test';
import { getSwitchEnd } from '../../../src/game/profile.js';
import { getSwitchEvent } from '../../../src/game/state.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { condFuncRefs as __imp_0_condFuncRefs, resolveEvtIdx } from '../../../src/packs/rop4/core/events.js';
import { tapAction4 } from '../../../src/packs/rop4/core/input.js';
import { colAniOf, doorsOf, findOp80Targets, zonesOf } from '../../../src/packs/rop4/core/map-file.js';
import { FUNCTION_WIDTHS_ROP4, ROP4_GEOMETRY } from '../../../src/packs/rop4/core/opcode.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { decodeRoP4MapFile } from '../../../src/packs/rop4/core/scene.js';
import { getSwitchSitu4, ROP4_ENDING_LAYOUT } from '../../../src/packs/rop4/core/state.js';
import { ROP4_FUNCTION_ROUTES, ROP4_ROUTE_TABLE, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { ROP4_ROW_LAYOUTS } from '../../../src/packs/rop4/resources/catalogs.js';
import { drainSession, freshReplaySession, loadReplayScenario, loadRoute, replayEnding } from '../../fixtures/rop4-routes/_replay.mjs';
import { deriveAll } from '../../fixtures/rop4-routes/derive.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop4-ending22.test.js ---
await __suiteDescribe("rop4-ending22", async () => {
  const condFuncRefs = __imp_0_condFuncRefs;
/* RoP4 ending-22 (scene 161, single op111 site): evt-10 producer census + verdict
 * in-edge audit.
 *
 * Owns: this file + tests/fixtures/rop4-ending22/**.
 * READS (never writes): src/game/rop4/*, tests/fixtures/rop4-{scenario,graph,
 * reach2, routeselect, endings, drain}, plus evidence disasm under .analysis.
 * Sibling boundary: does NOT reopen endings 23/24/25 (dead C-banks 368/369/376,
 * owned by rop4-entry-edges.test.js). No browser, no src/ writes, no VM diff.
 * No image access.
 *
 * Verdict: ending 22 has NO path. Single cause: MISSING DISPATCH (evt 10 never
 * fires in scene 86; surface exists and every load-bearing chunk drains).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const read = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(read(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const graph = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const route = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json')));
const endings = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-endings', 'endings.json')));
const drain = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-drain', 'drain.json')));
const manifest = JSON.parse(read(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

const W = FUNCTION_WIDTHS_ROP4;
const BLOCKED = new Set(drain.unimplementedOps);

function funcOps(rec) {
  const out = [];
  for (const c of rec.functions.chunks) {
    if (!c.hex) continue;
    const b = Buffer.from(c.hex, 'hex');
    let i = 0;
    while (i < b.length) {
      const o = b[i++]; const n = W[o];
      const p = [...b.subarray(i, i + n)]; i += n;
      out.push({ chunk: c.id, op: o, ops: p });
    }
  }
  return out;
}
function drains(rec, func) {
  const ch = rec.functions.chunks.find((c) => c.id === func);
  return funcOps({ functions: { chunks: [ch] } }).every((s) => !BLOCKED.has(s.op));
}
function readRecord(name) {
  const rec = byName.get(name);
  return new Uint8Array(fs.readFileSync(path.join(R4REC,
    `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
}
function mapEvts(aid) {
  const d = decodeRoP4MapFile(readRecord(`df${aid}_0`), { name: `df${aid}_0` });
  return {
    doors: doorsOf(d).map((o) => o.evtIdx),
    zones: zonesOf(d).map((o) => o.evtIdx),
    colAni: colAniOf(d).map((o) => o.evtIdx),
  };
}

/* ---------------- 1. the ending-22 site exists and drains ---------------- */

test('rop4 ending22: single site s161/F1 op111[22] @129, chunk drains', () => {
  const e = endings.endings['22'];
  assert.equal(e.siteCount, 1);
  assert.deepEqual(e.sites.map((s) => [s.scene, s.funcChunk, s.byteOffset, s.rawHex]),
    [[161, 1, 129, '6f16']]);
  assert.ok(drains(scenario.byScene.get(161), 1), 's161/F1 carries no unimplemented op');
});

/* ---------------- 2. the s86 -> 156 link: resolves, unguarded, drains ---- */

test('rop4 ending22: s86 evt10 resolves to bare C10 -> F3 -> op80 156@17', () => {
  const s86 = scenario.byScene.get(86);
  assert.equal(s86.conditions.chunks.find((c) => c.id === 10).hex, '03');
  assert.equal(resolveEvtIdx(s86, 10).status, 'chunk');
  assert.deepEqual(condFuncRefs(s86, 10).map((r) => r.func), [3]);
  assert.deepEqual(findOp80Targets(s86.functions.chunks.find((c) => c.id === 3).hex),
    [{ offset: 17, target: 156 }]);
  assert.ok(drains(s86, 3), 's86/F3 carries no unimplemented op');
});

/* ---------------- 3. evt-10 producers IN scene 86: none of any class ----- */

test('rop4 ending22: s86 script census — no producer of evt 10', () => {
  const s86 = scenario.byScene.get(86);
  const al = funcOps(s86);
  // op35 park-and-dispatch: operands are exactly {1,2,3,4,6,7,8,9} — no 10.
  assert.deepEqual(
    al.filter((s) => s.op === 35).map((s) => s.ops[0]).sort((a, b) => a - b),
    [1, 2, 3, 4, 6, 7, 8, 9]);
  // Every other dispatch class: zero sites (so no QTE/minigame/route/timer/select arm).
  for (const op of [38, 34, 41, 45, 29, 13]) {
    assert.equal(al.filter((s) => s.op === op).length, 0, `s86 op${op} sites`);
  }
  // op112 writes switch FLAG 107 — the flag namespace, never an evtIdx dispatch
  // (CheckAndDoEvent @0x88eb8 is the only evtIdx sink; op112 never calls it).
  assert.deepEqual(al.filter((s) => s.op === 112).map((s) => s.ops), [[107, 0, 1]]);
  // Entry dispatch is C0 only (arrival evaluates cond 0, never cond 10).
  assert.deepEqual(condFuncRefs(s86, 0).map((r) => r.func), [0]);
});

test('rop4 ending22: map 68 (s86/s157/s160/s161 map) has zero tap placements', () => {
  const d = decodeRoP4MapFile(readRecord('df68_0'), { name: 'df68_0' });
  assert.equal(d.exactEof, true);
  assert.equal(doorsOf(d).length, 0, 'no doors');
  assert.equal(zonesOf(d).length, 0, 'no zones');
  assert.equal(colAniOf(d).length, 0, 'no colAni');
  // graph edge rows agree: nothing leaves scene 86 by placement.
  assert.equal(graph.edges.filter((e) => e.from === 86).length, 0);
});

/* ---------------- 4. evt-10 producers corpus-wide: none that reach s86 --- */

test('rop4 ending22: corpus-wide evt-10 census (only bank-378 verdicts, dead end)', () => {
  // op35[10]: zero hosts anywhere (not just s86).
  const parks = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec)) if (s.op === 35 && s.ops[0] === 10) parks.push(rec.id);
  }
  assert.deepEqual(parks, [], 'no op35[10] corpus-wide');
  // op34 minigame verdicts with t2/t3 == 10: zero (d8=WIN/d9=LOSE settled polarity).
  let n34 = 0;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const s of funcOps(rec)) if (s.op === 34 && (s.ops[2] === 10 || s.ops[3] === 10)) n34 += 1;
  }
  assert.equal(n34, 0, 'no op34 verdict covering 10');
  // op38 QTE verdict pairs covering 10: exactly bank 378 F4/F5 (scene-local
  // dispatch into bank 378's OWN cond bank — never scene 86's).
  const qte = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const s of funcOps(rec)) {
      if (s.op === 38 && (s.ops[4] === 10 || s.ops[5] === 10)) {
        qte.push([sys ? 'b' : 's', rec.id, s.chunk, [...s.ops]]);
      }
    }
  }
  assert.deepEqual(qte, [
    ['b', 378, 4, [50, 50, 2, 4, 10, 9]],
    ['b', 378, 5, [50, 50, 2, 3, 11, 10]],
  ]);
  // Those verdict targets carry no op80 (dead end, verified live).
  const b378 = scenario.bySystem.get(378);
  for (const cid of [9, 10, 11]) {
    for (const r of condFuncRefs(b378, cid)) {
      const f = b378.functions.chunks.find((c) => c.id === r.func);
      assert.deepEqual(findOp80Targets(f.hex), [], `bank378 C${cid} F${r.func} has no op80`);
    }
  }
  // op41 route table: no row dispatches dst 10 (and s86 has no op41 site anyway).
  assert.deepEqual(route.rows.filter((r) => r.dst.includes(10)), []);
});

test('rop4 ending22: CheckAndDoEvent caller classes cannot deliver 10 to s86', () => {
  const misc = read(path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence', 'disasm-misc.txt'));
  assert.match(misc, /bl\s+#0xa0010/, 'CheckAndDoEvent -> DoEvent @0x88ec8 (sole evtIdx sink)');
  // TickEvent @0x89434 re-dispatches latched op35 values (s86 set has no 10)
  // or cond-3 (timer one-shot, never 10); DrawTimer @0x92314 is ins-timer
  // expiry (s86 has no op29 site to arm it); QTE @0x8ad98 needs an s86 op38
  // site (zero); SelectMenu fixed event is 4 (s86 has no menu site anyway).
  const op45doc = read(path.join(ROOT, '.analysis', 'rop4', 'spec-vm', 'op45.md'));
  assert.match(op45doc, /fixed event\s+`3`/, 'timer one-shot dispatches fixed event 3, never 10');
});

/* ---------------- 5. scene-161 in-edges: s159 funcs only ------------------ */

test('rop4 ending22: scene 161 has no placement or entry in-edge corpus-wide', () => {
  assert.equal(graph.edges.filter((e) => e.target === 161).length, 0, 'no placement edge to 161');
  assert.deepEqual(graph.entry.edges.filter((e) => e.target === 161), [], 'no entry edge to 161');
  const hosts = [];
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    const sys = scenario.bySystem.has(rec.id);
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target === 161) hosts.push([sys ? 'b' : 's', rec.id, c.id, hit.offset]);
      }
    }
  }
  assert.deepEqual(hosts, [['s', 159, 3, 13], ['s', 159, 24, 13], ['s', 159, 26, 21]]);
});

test('rop4 ending22: s159 C3/C25 gate the only 161 hops; neither evt is producible', () => {
  const s159 = scenario.byScene.get(159);
  const condOf = (func) => {
    const out = [];
    for (const cc of s159.conditions.chunks) {
      try {
        if (condFuncRefs(s159, cc.id).some((r) => r.func === func)) out.push(cc.id);
      } catch { /* not runnable */ }
    }
    return out;
  };
  assert.deepEqual(condOf(3), [3], 'F3 <- bare C3 only');
  assert.deepEqual(condOf(24), [25], 'F24 <- C25 only');
  assert.deepEqual(condOf(26), [25], 'F26 <- C25 only');
  // Arrival at 159 can never walk to the 161 funcs (C0 -> F2/F1/F0, all leave).
  assert.deepEqual(condFuncRefs(s159, 0).map((r) => r.func), [2, 1, 0]);
  // Map-58 tap domain excludes evts 3 and 25.
  const m = mapEvts(58);
  for (const evt of [3, 25]) {
    assert.ok(!m.doors.includes(evt), `no door evt ${evt} on map 58`);
    assert.ok(!m.zones.includes(evt), `no zone evt ${evt} on map 58`);
    assert.ok(!m.colAni.includes(evt), `no colAni evt ${evt} on map 58`);
  }
  // s159 script: no op35[3], no op34/op38/op41 at all; op35 is 18x [25] whose
  // hosts (F4..F21) sit behind C25 itself — circular, never armed.
  const al = funcOps(s159);
  assert.equal(al.filter((s) => s.op === 35 && s.ops[0] === 3).length, 0, 'no op35[3]');
  assert.deepEqual(
    al.filter((s) => s.op === 35).map((s) => s.chunk).sort((a, b) => a - b),
    [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  for (const op of [38, 34, 41]) assert.equal(al.filter((s) => s.op === op).length, 0, `s159 op${op}`);
  // The one dynamic shape (op45 F25 drain -> TickEvent fixed event 3) is
  // model-excluded AND its host sits behind C25: not a path under any
  // committed semantics.
  assert.deepEqual(al.filter((s) => s.op === 45).map((s) => [s.chunk, s.ops]), [[25, [3, 0, 0]]]);
  assert.deepEqual(condOf(25), [25], 'op45 host F25 <- C25 only');
  // Every 161-hop chunk drains — surface is present, dispatch is what is missing.
  for (const f of [3, 24, 26]) assert.ok(drains(s159, f), `s159/F${f} drains`);
});

/* ------- 6. cluster seal: no reached scene aims op80 at 155..162 -------- */

test('rop4 ending22: only s86 of the reached set aims op80 at the 155..162 cluster', () => {
  const reached = new Set(reach2.restated.scenes);
  assert.ok(reached.has(86), 's86 is reached (free state)');
  for (const dark of [155, 156, 157, 158, 159, 160, 161, 162]) {
    assert.ok(!reached.has(dark), `cluster scene ${dark} stays dark`);
  }
  const hits = [];
  for (const rec of scenario.byScene.values()) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      for (const hit of findOp80Targets(c.hex)) {
        if (hit.target >= 155 && hit.target <= 162) hits.push([rec.id, c.id, hit.target]);
      }
    }
  }
  assert.deepEqual(hits, [
    [86, 3, 156],
    [155, 0, 156],
    [156, 1, 155], [156, 2, 157], [156, 4, 157], [156, 26, 157],
    [157, 4, 156], [157, 7, 158], [157, 22, 159],
    [158, 0, 157], [158, 1, 160],
    [159, 0, 158], [159, 2, 162],
    [159, 3, 161], [159, 24, 161], [159, 26, 161],
    [160, 0, 159],
    [161, 2, 159],
  ]);
  const fromReached = hits.filter(([s]) => reached.has(s));
  assert.deepEqual(fromReached, [[86, 3, 156]], 's86->156 is the only reached-set thread');
});
});

// --- tests/rop4-endingscreen.test.js ---
await __suiteDescribe("rop4-endingscreen", async () => {
/** RoP4 ending screen: what the game DOES when op111 fires (presentation reverse).
 *
 * READ-ONLY vs the port: imports the committed VM/parsers/catalogs only to
 * READ them (routes, widths, layouts, content.json). Writes nothing under
 * src/, tests/headless/ or public/. No browser, no images: every visual
 * claim is decoded to structured data (ids, counts, offsets, sequences).
 *
 * Ground (all `libroomofprey4.arm32`, addresses re-derived by siblings):
 * op111 case @0x8b770 -> SetSwitch @0x87b00 number 0x6f -> tier-1 @0x87d04
 * (1 byte) -> tier-2 slot @0x87c84 -> body @0x87e9c: SetMissionSwitch(5,1),
 * StopSkip @0x7e72c, SetSwitchEndOn(u8 id) @0x93020 -> SetSwitchEnd @0x92f7c
 * (guard @0x92f84, all-40 loop @0x93000 -> mission 22 @0x92a48),
 * ChangeFrame(2,0xd) @0x97bc8; mov r5,#0 yield; TickMovie 111 -> DEFAULT
 * @0x86d30. Predecessor op26 @0x8b1fc -> LoadGameOver @0x80f6c.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-endingscreen');
const SPEC = JSON.parse(fs.readFileSync(path.join(FIX, 'endingscreen-spec.json'), 'utf8'));

function freshSession() {
  return new RoP4GameSession({
    maps: [{
      id: 700,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function synthSession(funcHex) {
  const session = new RoP4GameSession({
    maps: [{
      id: 701,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  return session;
}

/** Byte-walk the corpus (scenes + system banks) for one op's sites. */
function walkOp(op) {
  const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const out = [];
  const banks = [
    ...raw.scenes.map((s) => ({ kind: 'scene', id: s.id, r: s })),
    ...(raw.systemBanks || []).map((s) => ({ kind: 'bank', id: s.assetId, r: s })),
  ];
  for (const b of banks) {
    for (const c of b.r.functions.chunks) {
      if (!c.hex) continue;
      const buf = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < buf.length) {
        const off = i;
        const o = buf[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const args = [...buf.subarray(i, i + n)];
        i += n;
        if (o === op) out.push({ key: `${b.kind}:${b.id}:F${c.id}`, off, args });
      }
    }
  }
  return { raw, out };
}

/** Decode one chunk to [op, args] pairs. */
function chunkOps(raw, key) {
  const [kind, sid, fid] = key.split(':');
  const id = Number(sid);
  const list = kind === 'scene'
    ? raw.scenes.find((r) => r.id === id).functions.chunks
    : raw.systemBanks.find((r) => r.assetId === id).functions.chunks;
  const hex = list.find((c) => `F${c.id}` === fid).hex;
  const buf = Buffer.from(hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < buf.length) {
    const off = i;
    const o = buf[i++];
    const args = [...buf.subarray(i, i + FUNCTION_WIDTHS_ROP4[o])];
    i += FUNCTION_WIDTHS_ROP4[o];
    ops.push({ off, op: o, args });
  }
  return { hex, ops };
}

test('rop4 endingscreen: op111/26/43 native case addresses + widths are frozen', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[111].addr, 0x8b770);
  assert.equal(ROP4_FUNCTION_ROUTES[26].addr, 0x8b1fc);
  assert.equal(ROP4_FUNCTION_ROUTES[43].addr, 0x8b65c);
  assert.equal(ROP4_FUNCTION_ROUTES[42].addr, 0x8b674);
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[26], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[43], 0);
  assert.equal(FUNCTION_WIDTHS_ROP4[42], 1);
  assert.equal(SPEC.triggerPath.body, '0x87e9c');
  assert.ok(SPEC.predecessor.loadGameOver.startsWith('0x80f6c'), 'spec pins LoadGameOver @0x80f6c');
  assert.equal(SPEC.credits.load, '0x83630');
});

test('rop4 endingscreen: op111 census is 124 sites over ending ids 0..39 (own namespace)', () => {
  const { out } = walkOp(111);
  assert.equal(out.length, 124);
  const ids = [...new Set(out.map((s) => s.args[0]))].sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(40).keys()]);
  for (const s of out) assert.equal(s.args.length, 1, 'op111 carries exactly one operand byte');
});

test('rop4 endingscreen: bank:358:F3 (ending 19) decodes to the spec sequence', () => {
  const { raw, out } = walkOp(111);
  void out;
  const { ops } = chunkOps(raw, 'bank:358:F3');
  assert.deepEqual(ops.map((o) => o.op), SPEC.chunks['bank:358:F3'].ops.map((o) => (Array.isArray(o) ? o[0] : o)));
  assert.deepEqual(ops.map((o) => [o.op, o.args]), SPEC.chunks['bank:358:F3'].ops.map((o) => (Array.isArray(o) ? o : [o, []])));
  const idx26 = ops.findIndex((o) => o.op === 26);
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.equal(idx26, 17);
  assert.equal(idx111, 18, 'op26 immediately precedes op111 in the same chunk (death shape)');
  assert.deepEqual(ops[idx111].args, [19]);
  assert.deepEqual(ops.slice(-3).map((o) => o.op), [72, 72, 42]);
  assert.deepEqual(ops.at(-1).args, [1]);
});

test('rop4 endingscreen: scene:104:F4 (ending 9) decodes to the spec sequence', () => {
  const { raw } = walkOp(111);
  const { ops } = chunkOps(raw, 'scene:104:F4');
  assert.deepEqual(ops.map((o) => [o.op, o.args]), SPEC.chunks['scene:104:F4'].ops.map((o) => (Array.isArray(o) ? o : [o, []])));
  const idx118 = ops.findIndex((o) => o.op === 118);
  assert.deepEqual(ops[idx118].args, [55, 0, 0]);
  assert.equal(ops[idx118].args[1] + (ops[idx118].args[0] << 2), 220, 'select index 220 < 0x190 guard');
  const idx26 = ops.findIndex((o) => o.op === 26);
  const idx111 = ops.findIndex((o) => o.op === 111);
  assert.equal(idx111, idx26 + 1, 'op26 immediately precedes op111 (death shape)');
  assert.deepEqual(ops[idx111].args, [9]);
});

test('rop4 endingscreen: drain is honest — every chunk op runs', () => {
  const { raw } = walkOp(111);
  for (const key of ['bank:358:F3', 'scene:104:F4']) {
    const { ops } = chunkOps(raw, key);
    for (const o of ops) {
      assert.equal(ROP4_FUNCTION_ROUTES[o.op].route, 'run',
        `${key} op${o.op} must run post-landing (ending-gates 42/118 landed)`);
    }
  }
  // The ending unlock itself is already live: op26 + op111 + trailing text run today.
  for (const op of [26, 42, 72, 73, 111, 118]) assert.equal(ROP4_FUNCTION_ROUTES[op].route, 'run', `op${op} runs`);
});

test('rop4 endingscreen: live op111 unlocks, latches cond-5, prompts quicksave', () => {
  const session = synthSession('6f13');
  const snap = session.loadMap(701);
  assert.equal(snap.wait, 'yield', 'mov r5,#0 yield; TickMovie 111 -> DEFAULT @0x86d30');
  const ending = session.effects.find((e) => e.type === 'ending');
  assert.deepEqual(ending, { type: 'ending', mapId: 701, endingId: 19, unlocked: true, isNew: true });
  const save = session.effects.find((e) => e.type === 'profileSave');
  // 2-bit MSB-first native bank: ending 19 lives in byte 19>>2 with shift
  // 2*(3-(19&3)) = 0, value 1 — and no other byte is touched.
  assert.ok(save && save.endings[19 >> 2] === (1 << (2 * (3 - (19 & 3)))), 'profileSave tail carries the latched field');
  assert.deepEqual(save.endings, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
  const prompt = session.effects.find((e) => e.type === 'quicksavePrompt');
  assert.deepEqual(prompt, { type: 'quicksavePrompt', mapId: 701, endingId: 19 });
  assert.equal(session.tick().wait, null, 'released next frame');
  const cond = (id) => session.evaluateCondition({ code: 5, operands: Uint8Array.from([id]), offset: 0 }, 0);
  assert.equal(cond(19), true, 'cond 5 endBit @0x8bc88 reads the latch back');
  assert.equal(cond(20), false);
});

test('rop4 endingscreen: live op111 halts past maxId 39 (own namespace, no neighbour write)', () => {
  const session = synthSession('6f28');
  assert.throws(() => session.loadMap(701), /outside 0\.\.39/, 'id 40 halts rather than unlocking a neighbour bit');
  assert.deepEqual(session.profile.endings, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'no field latched by the rejected id');
});

test('rop4 endingscreen: ending copy lives in the df1588 catalog row (title/label/dsc/hint/scene)', () => {
  assert.equal(ROP4_ROW_LAYOUTS[6], 'b b t t t t s', 'csv6 Ending: type, category, title, label, dsc, hint, scene');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(content.endings.length, 40);
  assert.deepEqual(Object.keys(content.endings[0]).sort(), ['category', 'categoryLabel', 'dsc', 'hint', 'id', 'scene', 'title', 'type']);
  assert.ok(!('image' in content.endings[0] || 'sprite' in content.endings[0] || 'bg' in content.endings[0]),
    'no image column: pixels come from the scene bank / DrawGameOver path, not the row');
  assert.deepEqual(content.endings.map((e) => e.scene), SPEC.record.sceneTails);
  assert.equal(SPEC.record.imageField, null);
});

test('rop4 endingscreen: scene tails 203/211/287/288 are fingerprinted, not named', () => {
  const { raw } = walkOp(111);
  const maxScene = Math.max(...raw.scenes.map((s) => s.id));
  assert.equal(maxScene, 171, 'scene banks span 0..171');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const bgs = content.rooms.map((r) => r.bgIdx);
  assert.ok(Math.max(...bgs) < 203, 'room bgIdx never reaches the gallery tails');
  for (const id of [36, 37, 38, 39]) {
    assert.ok(content.endings[id].scene > maxScene, `ending ${id} tail ${content.endings[id].scene} is outside the scene-bank namespace`);
  }
  for (const id of [6, 18, 25]) {
    assert.ok(content.endings[id].scene >= 0 && content.endings[id].scene <= maxScene, `ending ${id} tail reads as a scene idx`);
  }
});

test('rop4 endingscreen: credits contract is measured (op43, NOT RoP2/RoP3 slots)', () => {
  const { out } = walkOp(43);
  assert.equal(out.length, 2, 'exactly 2 corpus op43 sites');
  assert.deepEqual(out.map((s) => `${s.key}@${s.off}`).sort(), [...SPEC.credits.corpusSites].sort());
  for (const s of out) assert.equal(s.args.length, 0, 'op43 is argless (width 0)');
  const { raw, out: sites111 } = walkOp(111);
  void raw;
  const with43 = new Set(out.map((s) => s.key));
  const chunks111 = new Set(sites111.map((s) => s.key));
  const both = [...with43].filter((k) => chunks111.has(k));
  assert.deepEqual(both, ['bank:455:F0'], 'only ending-35 chunk pairs credits with its own unlock (roll BEFORE op111)');
  assert.equal(SPEC.credits.tickmovie, '0x870b0');
  assert.equal(SPEC.credits.busy, '[EventMgr+0x77c] != 0');
});

test('rop4 endingscreen: NATIVE 11-byte 2-bit ending record is the layout', () => {
  // The native bank is 2-bit MSB-first (GetSwitchEnd @0x90458 ->
  // Get2BitSwitch @0x8fe70), so 40 ids need ceil(40*2/8) = 10 bytes
  // minimum, and the save record copies 11 (Common+0x01 len 0xB <- gd+0x100
  // @0x8e2c4; init clears gd+0x100..0x10A @0x938c8-8d8; maxId 39 stands via
  // guard cmp #0x270000 @0x92f84). The layout pins the fixed record shape
  // (the old shared-profile 1-bit 5-byte default is gone).
  assert.equal(Math.ceil(40 * 2 / 8), 10, '2-bit slots need 10 bytes minimum — 5 cannot hold the native bank');
  assert.deepEqual({ ...ROP4_ENDING_LAYOUT }, { bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });
});

test('rop4 endingscreen: fresh session starts with a clean latch (sanity)', () => {
  const session = freshSession();
  const cond = (id) => session.evaluateCondition({ code: 5, operands: Uint8Array.from([id]), offset: 0 }, 0);
  assert.equal(cond(19), false);
  assert.equal(cond(0), false);
});

/* --- RoP4 ending screen driver (src/render/rop4/endingscreen.js) ---
 * Standalone presentation module: no VM import below this line. Drives
 * endings 19, 9, 35, 36 against content.json + endingscreen-spec.json,
 * asserting the 11-byte 2-bit MSB unlock writes and that only ending 35
 * reaches credits. */

test('rop4 endingscreen driver: 2-bit MSB slots land in the right bytes (19/9/35/36)', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const drives = JSON.parse(fs.readFileSync(path.join(FIX, 'ending-drives.json'), 'utf8')).drives;
  assert.equal(drives.length, 4);
  for (const d of drives) {
    assert.deepEqual(m.endingSlot(d.ending), { ...d.slot, mask: 0x3 << d.slot.shift });
  }
  assert.deepEqual(m.endingSlot(19), { byte: 4, shift: 0, mask: 0x3 });
  assert.deepEqual(m.endingSlot(9), { byte: 2, shift: 4, mask: 0x30 });
  assert.deepEqual(m.endingSlot(35), { byte: 8, shift: 0, mask: 0x3 });
  assert.deepEqual(m.endingSlot(36), { byte: 9, shift: 6, mask: 0xc0 });
  const bank = m.createEndingBank();
  assert.equal(bank.length, 11);
  m.setEndingField(bank, 19, 1);
  assert.equal(bank[4], 0x01);
  assert.equal(m.getEndingField(bank, 19), 1);
  m.setEndingField(bank, 9, 1);
  assert.equal(bank[2], 0x10);
  assert.equal(bank[4], 0x01, 'neighbour slot untouched');
  assert.equal(m.getEndingField(bank, 20), 0);
  assert.equal(Math.ceil(40 * 2 / 8), 10, '5 bytes cannot hold forty 2-bit slots');
  assert.throws(() => m.setEndingField(bank, 40, 1), RangeError);
  assert.throws(() => m.getEndingField(bank, 40), RangeError);
  assert.deepEqual([...bank.slice(0, 2), ...bank.slice(3, 4), ...bank.slice(5)], [0, 0, 0, 0, 0, 0, 0, 0, 0],
    'no neighbour byte written');
});

test('rop4 endingscreen driver: death ending 19 runs gameover-hold -> unlock -> quicksave -> continue', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 19, gameoverInChunk: true, creditsInChunk: false }), 'gameover-hold');
  assert.equal(screen.needsGameoverHold(), true);
  const copy = screen.overlayCopy();
  assert.equal(copy.title, content.endings[19].title);
  assert.equal(copy.categoryLabel, content.endings[19].categoryLabel);
  assert.equal(copy.dsc, content.endings[19].dsc);
  assert.equal(copy.hint, content.endings[19].hint);
  assert.equal(copy.imageColumn, null, 'no image column in the catalog row');
  assert.equal(copy.drawGameOverColumns, 'action(EventMgr+0x143) of df1535_0');
  assert.throws(() => screen.runCredits(), /no op43/, 'death ending never reaches credits');
  assert.equal(screen.releaseGameover(), 'unlock');
  const st = m.createUnlockState();
  const r = screen.unlock(st);
  assert.deepEqual(r, { endingId: 19, isNew: true, mission22: false, flag192E: 0 });
  assert.equal(st.bank[4], 0x01, 'unlock lands in 2-bit slot byte 4');
  assert.equal(st.mission5, true, 'SetMissionSwitch(5,1) body head rides the unlock');
  assert.deepEqual(screen.completeText(), []);
  assert.deepEqual(screen.quicksave(), { type: 'quicksavePrompt', endingId: 19, frame: [2, 0xd] });
  assert.deepEqual(screen.dismissQuicksave(), { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 19 });
  assert.equal(m.countUnlocked(st.bank), 1);
});

test('rop4 endingscreen driver: death ending 9 latches slot byte 2 without neighbours', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  screen.start({ endingId: 9, gameoverInChunk: true, creditsInChunk: false });
  screen.releaseGameover();
  const st = m.createUnlockState();
  assert.equal(screen.unlock(st).isNew, true);
  assert.equal(st.bank[2], 0x10);
  assert.equal(m.getEndingField(st.bank, 8), 0);
  assert.equal(m.getEndingField(st.bank, 10), 0);
  assert.throws(() => screen.runCredits(), /no op43/);
});

test('rop4 endingscreen driver: ending 35 is the only drive that reaches credits', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(m.creditsReachable(35, true), true);
  for (const id of [19, 9, 36]) assert.equal(m.creditsReachable(id, id === 35), false);
  assert.equal(m.creditsReachable(36, false), false, 'ending 36 splits credits across chunks: no op43 in the unlock chunk');
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  assert.equal(screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true }), 'credits');
  assert.equal(screen.needsGameoverHold(), false, 'gallery ending holds no gameover');
  const roll = screen.runCredits();
  assert.deepEqual(roll, { op: 43, load: '0x83630', draw: '0x81e2c', key: '0x7e720', free: '0x7ff90', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0' });
  const st = m.createUnlockState();
  assert.equal(screen.unlock(st).isNew, true);
  assert.equal(st.bank[8], 0x01);
  screen.completeText();
  assert.deepEqual(screen.quicksave().frame, [2, 0xd]);
  assert.equal(screen.dismissQuicksave().route, 'continue');
});

test('rop4 endingscreen driver: ending 36 stamps flag192E and names no pixels', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.equal(content.endings[36].scene, 203, 'gallery tail fingerprinted, outside scene banks 0..171');
  const screen = new m.RoP4EndingScreen({ endings: content.endings });
  screen.start({ endingId: 36, gameoverInChunk: false, creditsInChunk: false });
  assert.throws(() => screen.runCredits(), /no op43/);
  const copy = screen.overlayCopy();
  assert.equal(copy.imageColumn, null);
  assert.deepEqual(copy.image, { source: 'sprite', defAsset: 'df1535_0', imgAsset: 'df1499_0', columnRegister: 'EventMgr+0x143', frameRegister: 'EventMgr+0x184', endingId: 36 });
  const st = m.createUnlockState();
  const r = screen.unlock(st);
  assert.equal(r.flag192E, 1, 'id 36 stamps gd+0x192E');
  assert.equal(st.flag192E, 1);
  assert.equal(st.bank[9], 0x40);
  assert.equal(r.mission22, false, 'one unlock is not all-40');
});

test('rop4 endingscreen driver: unlock is idempotent and all-40 raises mission 22', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const st = m.createUnlockState();
  for (let id = 0; id < 40; id++) m.applyUnlock(st, id);
  assert.equal(st.mission22, true, 'all-40 loop @0x93000 -> SetMissionSwitch(22,1)');
  assert.equal(st.flag192E, 1);
  assert.equal(m.countUnlocked(st.bank), 40);
  assert.equal(st.bank.length, 11);
  assert.equal(m.applyUnlock(st, 19).isNew, false, 're-unlock is not new');
});

/* --- RoP4 DrawGameOver column source (src/render/rop4/endingscreen.js) ---
 * The ending image is the evt/gameover sprite pair, not a catalog column
 * and not scene-bank pixels: LoadGameOver @0x80f6c binds def 0x5ff (1535)
 * + image 0x5db (1499); DrawGameOver @0x81864 paints action [+0x143]
 * advancing frame [+0x184] per call, rolling per SP_GetMaxFrame; column > 3
 * runs FreeGameOver @0x809a0 ([+0x141] = 0xFF release). No images are
 * opened: only ids, words, counts and counter arithmetic are asserted. */

test('rop4 endingscreen gameover: binding is byte-pinned in the guest', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  assert.equal(m.ROP4_GAMEOVER_SPR_DEF_ID, 1535);
  assert.equal(m.ROP4_GAMEOVER_IMG_ID, 1499);
  assert.equal(m.ROP4_GAMEOVER_DEF_ASSET, 'df1535_0');
  assert.equal(m.ROP4_GAMEOVER_IMG_ASSET, 'df1499_0');
  assert.equal(m.ROP4_LOAD_GAMEOVER_ADDR, 0x80f6c);
  assert.equal(m.ROP4_DRAW_GAMEOVER_ADDR, 0x81864);
  assert.equal(m.ROP4_FREE_GAMEOVER_ADDR, 0x809a0);
  assert.equal(m.ROP4_GAMEOVER_MAX_COLUMN, 3);
  assert.equal(m.ROP4_GAMEOVER_RELEASED, 0xff);
  const BIN = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
  assert.ok(fs.existsSync(BIN), 'guest binary absent although the binding cite needs it');
  const bin = fs.readFileSync(BIN);
  const w32 = (a) => bin.readUInt32LE(a);
  assert.equal(w32(0x80f84), 0xe3a02e5f, 'LoadGameOver @0x80f84: mov r2,#0x5f0 (def 1535)');
  assert.equal(w32(0x80f88), 0xe3a03e5d, 'LoadGameOver @0x80f88: mov r3,#0x5d0 (img base 1499)');
  assert.equal(w32(0x809b8), 0xe5c10141, 'FreeGameOver @0x809b8: strb release to [+0x141]');
  // Both assets exist in the manifest; the def parses as the evt/gameover
  // sprite (4 actions) in the committed sprite census.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
  const names = new Set(manifest.records.map((r) => r.name));
  assert.ok(names.has('df1535_0'), 'gameover def record exists');
  assert.ok(names.has('df1499_0'), 'gameover image record exists');
  const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  const g = parsed.sprites['1535'];
  assert.equal(g.family, 'evt/gameover');
  assert.equal(g.imgBase, 1499, 'n==1: image id is the base verbatim');
  assert.equal(g.actions.length, 4, 'four columns for +0x143 values 0..3');
  const spec = JSON.parse(fs.readFileSync(path.join(FIX, 'gameover-columns.json'), 'utf8'));
  assert.deepEqual(spec.actions.maxFrames, g.actions.map((a) => a[1][0][1].length - 1));
});

test('rop4 endingscreen gameover: overlay resolves for reachable-and-draining endings 19 and 9', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  // Both are death shape (op26 + op111 in the same draining chunk:
  // bank:358:F3 and scene:104:F4 per the sequence tests above), so both
  // hold the same shared gameover sprite while draining.
  for (const id of [19, 9]) {
    const screen = new m.RoP4EndingScreen({ endings: content.endings });
    screen.start({ endingId: id, gameoverInChunk: true, creditsInChunk: false });
    const copy = screen.overlayCopy();
    assert.equal(copy.imageColumn, null, `ending ${id}: catalog carries no image column`);
    assert.equal(copy.drawGameOverColumns, 'action(EventMgr+0x143) of df1535_0');
    assert.deepEqual(copy.image, {
      source: 'sprite',
      defAsset: 'df1535_0',
      imgAsset: 'df1499_0',
      columnRegister: 'EventMgr+0x143',
      frameRegister: 'EventMgr+0x184',
      endingId: id,
    });
  }
});

test('rop4 endingscreen gameover: counter drain walks 4 columns then releases', async () => {
  const m = await import("../../../src/packs/rop4/render/endingscreen.js");
  const spec = JSON.parse(fs.readFileSync(path.join(FIX, 'gameover-columns.json'), 'utf8'));
  const maxFrames = spec.actions.maxFrames;
  assert.deepEqual(maxFrames, [6, 15, 39, 4]);
  // LoadGameOver zeroes both counters (@0x80fa8 / @0x809d8): column 0 frame 0.
  let st = { column: 0, frame: 0 };
  let pumps = 0;
  const seen = [];
  while (true) {
    const r = m.advanceGameOver({ column: st.column, frame: st.frame, maxFrame: maxFrames[st.column] });
    pumps++;
    st = r;
    if (r.released) break;
    if (r.frame === 0) seen.push(r.column);
    assert.ok(pumps < 1000, 'drain terminates');
  }
  assert.deepEqual(seen, [1, 2, 3], 'columns roll 0 -> 1 -> 2 -> 3');
  assert.deepEqual(st, { column: 4, frame: 0, released: true }, 'past column 3 the native tail frees');
  assert.equal(pumps, 7 + 16 + 40 + 5, 'every frame of every action is shown once (68 pumps)');
  // Unit pins: increment stores first (@0x818f8-904), roll on overflow (@0x81920-938).
  assert.deepEqual(m.advanceGameOver({ column: 0, frame: 0, maxFrame: 6 }), { column: 0, frame: 1, released: false });
  assert.deepEqual(m.advanceGameOver({ column: 0, frame: 6, maxFrame: 6 }), { column: 1, frame: 0, released: false });
  assert.deepEqual(m.advanceGameOver({ column: 3, frame: 4, maxFrame: 4 }), { column: 4, frame: 0, released: true });
  assert.throws(() => m.advanceGameOver({ column: 0, frame: 256, maxFrame: 6 }), RangeError);
  assert.throws(() => m.advanceGameOver({ column: -1, frame: 0, maxFrame: 6 }), RangeError);
});
});

// --- tests/rop4-play-routes-E1.test.js ---
await __suiteDescribe("rop4-play-routes-E1", async () => {
  const condFuncRefs = __imp_0_condFuncRefs;
/** RoP4 play-routes E1 (endings 0..9) — real-input drive scripts, VM-proven.
 *
 *  Method + the full evidence chain live in
 *  `.analysis/rop4/audit/E1-routes.md`. In one line: every drive below uses
 *  PLAYER verbs only — the title loader-frame entry `loadMap(0)`, placement
 *  taps resolved through the committed `tapAction4` at witness cells then
 *  `dispatchEvent(2, cond)` (the host tap tail), `useItemSlot` (inventory
 *  re-tap arm), `respondSelect` / `respondRoute` / `resolveQte` verdict forks,
 *  and the auto host seams (`advanceDialogue`, `dismissPopup`,
 *  `dismissItemPopup`, `resolveGameOver`, `resolveCredits`,
 *  `resolveBattleCheck`, `tick`). Site legs start from the frozen corpus
 *  `enter` loader-frame entry (`loadMap(host)`) — the ONE stand-in this lane
 *  names; never a bank writer, never the _replay guard-satisfier facade.
 *
 *  Verdicts: all ten endings are GUARD-HELD from the title (the scene-1
 *  corridor door is ungrounded — event 39's single writer hangs on ITEM 4,
 *  which has zero granters corpus-wide; the exhaustive player-verb BFS
 *  closure from the title is exactly maps {163, 1}). Four site legs
 *  (endings 1, 4, 5, 6) UNLOCK with end-bit 1 on the VM from the host
 *  entry; endings 0, 2, 3, 7, 8, 9 sweep to bit 0 with the named
 *  in-scene structural blocker (recorded per test).
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const sc = loadReplayScenario();
const mapsJson = JSON.parse(read('public/assets4/maps.json'));
const mapsByFile = new Map();
for (const entry of mapsJson.maps) {
  const m = /^df(\d+)_0$/.exec(entry.name);
  mapsByFile.set(Number(m[1]), entry.map);
}

const s8v = (b) => (b >= 0x80 ? b - 256 : b);
const s16le = (a, b) => { const w = (a & 0xff) | ((b & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

/** Full-canvas tappable-cond scan (committed CheckObject order): witness per
 *  placement-resolvable cond of the scene's own map file. */
const CELLS = new Map();
function tapCells(mapId) {
  if (CELLS.has(mapId)) return CELLS.get(mapId);
  const rec = sc.byScene.get(mapId);
  const decoded = mapsByFile.get(rec?.header?.mapFile);
  const found = new Map();
  if (decoded) {
    for (let y = 0; y <= 239; y += 2) {
      for (let x = 0; x <= 401; x += 2) {
        const r = tapAction4(decoded, rec, x, y);
        if (r.tap?.kind === 'hit' && r.resolution?.status === 'chunk' && !found.has(r.resolution.condId)) {
          found.set(r.resolution.condId, { x, y });
        }
      }
    }
  }
  CELLS.set(mapId, found);
  return found;
}

function settle(s, answers, trace) {
  let steps = 0;
  for (;;) {
    if (s.error) return { ok: false, why: 'halt', msg: String(s.error.message).slice(0, 140) };
    const snap = s.snapshot();
    if (snap.wait === null && (snap.queue ?? []).length === 0 && s.pendingMapId == null && s.rop4PendingGoto == null) return { ok: true };
    if (++steps > 9000) return { ok: false, why: 'stall', wait: snap.wait };
    const w = snap.wait;
    try {
      if (w === 'dialogue') s.advanceDialogue();
      else if (w === 'popup') s.dismissPopup();
      else if (w === 'showTitle') s.advanceShowTitle();
      else if (w === 'itemPopup') s.dismissItemPopup();
      else if (w === 'gameover') s.resolveGameOver();
      else if (w === 'credits') s.resolveCredits();
      else if (w === 'battleCheck') s.resolveBattleCheck();
      else if (w === 'battle') s.resolveBattle(2);
      else if (w === 'select' || w === 'route' || w === 'qte' || w === 'minigame') {
        const a = answers.length > 0 && answers[0].k === w ? answers.shift()
          : { k: w, r: w === 'select' || w === 'route' ? 0 : true, auto: true };
        trace.push({
          k: w, r: a.r,
          ...(w === 'select' ? { groupBase: s.select?.groupBase, opcode: s.select?.opcode } : {}),
          ...(w === 'route' ? { routeId: s.route?.routeId, dsts: [...(s.route?.dsts ?? [])] } : {}),
          ...(w === 'qte' ? { kind: s.qte?.kind } : {}),
        });
        if (w === 'select') s.respondSelect(a.r);
        else if (w === 'route') s.respondRoute(a.r);
        else if (w === 'qte') s.resolveQte(a.r);
        else s.resolveMinigame(a.r);
      } else s.tick();
    } catch (e) {
      return { ok: false, why: 'throw', wait: w, msg: String(e?.message).slice(0, 140) };
    }
  }
}

/** Player-verb drive from a loader-frame entry; throws naming the failing step. */
function drive(host, script, label) {
  const s = freshReplaySession(sc);
  s.loadMap(host);
  const answers = script.filter((a) => ['select', 'route', 'qte', 'minigame'].includes(a.k)).map((a) => ({ ...a }));
  const trace = [];
  const fail = (step, r) => {
    throw new Error(`${label}: FAILED at step ${JSON.stringify(step)} -> ${r.why}${r.wait ? ` wait=${r.wait}` : ''}${r.groupBase !== undefined ? ` groupBase=${r.groupBase}` : ''}${r.routeId !== undefined ? ` routeId=${r.routeId}` : ''}${r.msg ? `: ${r.msg}` : ''}`);
  };
  let r = settle(s, answers, trace);
  if (!r.ok) fail({ k: 'entry' }, r);
  for (const a of script) {
    if (a.k === 'tap') {
      const w = tapCells(s.mapId).get(a.c);
      assert.ok(w, `${label}: FAILED at step ${JSON.stringify(a)} -> cond ${a.c} is not a tappable cell on map ${s.mapId} (full-canvas CheckObject scan)`);
      const rec = sc.byScene.get(s.mapId);
      const t = tapAction4(mapsByFile.get(rec.header.mapFile), rec, w.x, w.y);
      assert.equal(t.resolution?.condId, a.c, `${label}: witness cell must resolve to cond ${a.c} on map ${s.mapId}`);
      const hit = s.dispatchEvent(2, a.c);
      trace.push({ k: 'tap', map: s.mapId, cond: a.c, cell: [w.x, w.y], hit, queued: s.funcQueue.map((e) => e.id) });
    } else if (a.k === 'arm') {
      const slot = (s.game.itemSlots ?? []).indexOf(a.item);
      assert.ok(slot >= 0, `${label}: FAILED at step ${JSON.stringify(a)} -> item ${a.item} not held on map ${s.mapId} (slots ${JSON.stringify(s.game.itemSlots)})`);
      const res = s.useItemSlot(slot);
      assert.equal(res.used, true, `${label}: FAILED at step ${JSON.stringify(a)} -> useItemSlot refused`);
      trace.push({ k: 'arm', slot, item: res.item });
    } else continue;
    r = settle(s, answers, trace);
    if (!r.ok) fail(a, r);
  }
  const ended = [...new Set(s.effects.filter((e) => e.type === 'ending').map((e) => e.endingId))];
  const bits = Object.fromEntries([...Array(10).keys()].map((i) => [i, getSwitchEnd(s.profile, i, ROP4_ENDING_LAYOUT)]));
  return { s, trace, ended, bits, map: s.mapId, trans: s.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId) };
}

const T = (c) => ({ k: 'tap', c });
const AR = (item) => ({ k: 'arm', item });
const SEL = (r) => ({ k: 'select', r });
const QTE = (r) => ({ k: 'qte', r });
const ROUTE = (r) => ({ k: 'route', r });
const HUB = [T(6), T(7), T(8), T(10), T(9), ROUTE(0)];

const E1_TRAIL = [
  T(14), T(12), T(7), T(12),
  T(7), T(7), T(8), T(9), T(8), T(6), T(8), SEL(0), QTE(true),
  T(12), AR(22), T(7),
];
const E4_TRAIL = [
  T(14), T(12), T(7), T(12),
  T(7), T(7), T(8), T(9), T(8), T(6), T(8), SEL(0), QTE(true),
  T(12), AR(22), T(8), T(9), T(7), T(12), AR(23), T(7), T(6), SEL(0), QTE(false),
];

test('E1 prefix: the title loader entry walks 163 hub -> c25 exit -> 176 -> 28 -> route 0 -> map 1 (player verbs only)', () => {
  const { s, trace } = drive(0, HUB, 'prefix');
  assert.deepEqual(s.effects.filter((e) => e.type === 'transition').map((e) => e.targetMapId), [163, 176, 28, 1], 'the op80 chain 0->163->176->28->1 fired in order');
  assert.equal(s.mapId, 1, 'the corridor stands on map 1');
  const route = trace.find((t) => t.k === 'route');
  assert.equal(route.routeId, 0, 'scene 28 entry parks route 0 (op41[0] LoadRouteSelect @0x87774)');
  assert.deepEqual(route.dsts, [1], 'route-table row 0 dst [1]');
  assert.deepEqual(trace.filter((t) => t.k === 'tap' && t.map === 163).map((t) => `${t.cond}:${t.hit}:${t.queued.join('+')}`),
    ['6:true:3', '7:true:5', '8:true:6', '10:true:10', '9:true:8'],
    'every hub tap resolves to its fresh else-arm chunk (s163 F3/F5/F6/F10/F8)');
  for (const id of [167, 168, 169, 170]) {
    assert.equal(getSwitchEvent(s.game, id), 1, `hub event ${id} latched (op112 SetSwitch 0x70 @0x8b4c8)`);
  }
  assert.equal(getSwitchEvent(s.game, 84), 1, 'the route answer ran s28 F1 {op112[84,0,1], op80[1,0]@87}');
});

test('E1 door block: the full map-1 sweep (armed + unarmed taps, win verdicts) keeps event 39 = 0 and never queues F30', () => {
  const { s, trace } = drive(0, [...HUB, T(11), T(8), T(7), T(7), T(6), T(6), T(9), T(10), T(12), T(13), T(14), T(15), T(16), T(17), T(11), AR(1), T(11), T(11)], 'door-block');
  assert.equal(s.mapId, 1, 'no transition leaves map 1 (F0->163 never queues: C0 arm1 always wins once the entry latches 22)');
  assert.equal(getSwitchEvent(s.game, 39), 0, 'event 39 (sole writer s1 F45@66) stays 0 under real input');
  assert.equal(getSwitchEvent(s.game, 40), 0, 'event 40 (s1 F46@15, the F44 LOSE tail) stays 0 — F44 is unreachable');
  assert.equal(getSwitchEvent(s.game, 25), 1, 'the first door tap ran F28 {op112[25,0,1]@46, op114[1,30,1]@12 keyword park}');
  const door = trace.filter((t) => t.k === 'tap' && t.cond === 11);
  assert.ok(door.every((t) => t.queued.every((f) => f !== 30)), 'the door never queued F30 (the op80[22] arm)');
  assert.ok(!s.effects.some((e) => e.type === 'ending'), 'no ending effect on the sweep');
});

test('E1 site leg ending 1 UNLOCKS: enter 5 -> 5/7 puzzle trail -> s7 C7 arm3 -> op111[1] + end-bit 1', () => {
  const leg = drive(5, E1_TRAIL, 'E1@5');
  assert.ok(leg.ended.includes(1), `ending 1 effect fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[1], 1, 'profile end-bit 1 (SetSwitchEndOn @0x93020 -> @0x92f7c, 2-bit MSB)');
  assert.equal(leg.map, 7, 'the leg ends standing on scene 7');
  const doors = leg.trace.filter((t) => t.k === 'tap' && t.map === 5 && t.cond === 12 && t.queued.includes(34));
  assert.ok(doors.length >= 1, 'the s5 C12 arm1 door (F34 op80[7]@12) opened with events 450/451/452 latched by C14/C12/C7 fresh taps');
  const arm = leg.trace.find((t) => t.k === 'arm');
  assert.equal(arm.item, 22, 'the VM-verified trail arms item 22 (s5 C29 granter F62 op48[22]@17); the useItemEq arms accept 22/23/24 (s7 F10/F17/F23)');
});

test('E1 site leg ending 4 UNLOCKS: same 5/7 trail + item 23 + select 53 row 0 + QTE LOSE -> C26 -> op111[4] + end-bit 1', () => {
  const leg = drive(5, E4_TRAIL, 'E4@5');
  assert.ok(leg.ended.includes(4), `ending 4 effect fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[4], 1, 'end-bit 4 set');
  const loss = leg.trace.filter((t) => t.k === 'qte' && t.r === false);
  assert.ok(loss.length >= 1, 'the LOSE verdict dispatched event 26 -> C26 -> F49@94 (op38 lose -> db @0xc49dc)');
});

test('E1 site leg ending 5 UNLOCKS: enter 8 -> LOSE the entry QTE -> C2 -> F2 op111[5] + end-bit 1', () => {
  const leg = drive(8, [QTE(false)], 'E5@8');
  assert.ok(leg.ended.includes(5), `ending 5 fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[5], 1, 'end-bit 5 set (site F2@40, op26@39 hold released through the gameover lane)');
  assert.equal(leg.trace[0].k, 'qte', 'the entry dispatch armed the QTE: s8 C0 armtop F0 op38[80,48,1,3,1,2] @0x8b6e4');
});

test('E1 site leg ending 6 UNLOCKS: enter 8 -> seven WIN verdicts -> 19 -> 23 entry cascade -> F1 op111[6] + end-bit 1', () => {
  const leg = drive(8, [QTE(true), QTE(true), QTE(true), QTE(true), QTE(true), QTE(true), QTE(true)], 'E6@8');
  assert.ok(leg.ended.includes(6), `ending 6 fired: ${JSON.stringify(leg.ended)}`);
  assert.equal(leg.bits[6], 1, 'end-bit 6 set (s23 F1@21)');
  assert.deepEqual(leg.trans.slice(0, 2), [19, 23], 'the WIN ladder rode op80[19] (s8 F8@123) and op80[23] (s19 F0@243)');
});

test('E1 site gate ending 0: inside scene 6 the fresh tap latches 435; the whole 446/82/item-15 gate holds and the end-bit stays 0', () => {
  const leg = drive(6, [T(9), T(7), T(12), T(16)], 'E0@6');
  assert.equal(getSwitchEvent(leg.s.game, 435), 1, 'c9 fresh else-arm F27 {op112[179,1,1]=435, op35[29]}');
  assert.equal(getSwitchEvent(leg.s.game, 446), 0, '446 needs F50 <- C27 <- the F51 QTE win — C26@6 is dispatched only by C7 arm1/arm2, both useItemEq(15) gates (item 15 granters: s4 F13, s127 F6, s129 F26 — none inside scene 6; the C7 taps here take the no-gate else-arms)');
  assert.equal(getSwitchEvent(leg.s.game, 82), 0, '82 (the C8 arm0 gate) needs C29 [435&446]');
  assert.ok(!leg.ended.includes(0), 'ending 0 does NOT fire from scene 6 alone');
  assert.equal(leg.bits[0], 0, 'end-bit 0 — GUARD-HELD');
  // and the scene-6 inbound itself is sealed: s13 C9 arm1 F6 op80[6] is tappable
  // but 13 hangs on 12, and the s4 -> 12 door (C10 arm1 [event 425]) has its
  // sole 425 writer s4 F20@53 = C9 arm0 [useItemEq(20)] — ITEM 20 HAS ZERO
  // GRANTERS corpus-wide (asserted in the seal test).
});

/* ---------- static seal proofs over the frozen scenario bytes ---------- */

function bankList() {
  return [
    ...[...sc.byScene.entries()].map(([i, r]) => ['s' + i, r]),
    ...[...sc.bySystem.entries()].map(([i, r]) => ['b' + i, r]),
  ];
}

function sealScan() {
  const granters = new Map();
  const writers = new Map();
  const producers = new Map(); // 'bank:Cn' -> labels
  const refs = new Map(); // 'bank:Fn' -> cond labels
  for (const [bank, rec] of bankList()) {
    for (const ch of rec.conditions.chunks) {
      if (typeof ch.hex !== 'string' || !ch.hex) continue;
      try {
        for (const r of condFuncRefs(rec, ch.id)) {
          const k = `${bank}:F${r.func}`;
          if (!refs.has(k)) refs.set(k, new Set());
          refs.get(k).add(`C${ch.id}${r.arm === null ? '/top' : '/arm' + r.arm}`);
        }
      } catch { /* malformed rows are pinned by rop4-scenario tests */ }
    }
  }
  for (const [bank, rec] of bankList()) {
    for (const f of rec.functions.chunks) {
      if (typeof f.hex !== 'string' || !f.hex) continue;
      let ins;
      try { ins = decodeRoP4Function(f.hex, { mapId: bank, chunkId: f.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode === 48 || i.opcode === 49) {
          const id = i.operands[0];
          if (!granters.has(id)) granters.set(id, []);
          granters.get(id).push(`${bank} F${f.id}@${i.offset} op${i.opcode}`);
        } else if (i.opcode === 112) {
          const id = s16le(i.operands[0], i.operands[1]);
          if (!writers.has(id)) writers.set(id, []);
          writers.get(id).push(`${bank} F${f.id}@${i.offset}`);
        } else if (i.opcode === 35 || i.opcode === 38) {
          const cs = i.opcode === 35 ? [s8v(i.operands[0])] : [i.operands[4], i.operands[5]];
          for (const c of cs) {
            if (!(c >= 0)) continue;
            const k = `${bank}:C${c}`;
            if (!producers.has(k)) producers.set(k, []);
            producers.get(k).push(`${bank} F${f.id}@${i.offset} op${i.opcode}${i.opcode === 38 ? (i.operands[4] === c ? 'win' : 'lose') : ''}`);
          }
        }
      }
    }
  }
  const arrivalProducers = (bank, cond) => [
    ...(producers.get(`${bank}:C${cond}`) ?? []),
    ...(tapCells(+bank.slice(1)).has(cond) ? ['tap'] : []),
  ];
  return { granters, writers, producers, refs, arrivalProducers };
}
const SEAL = sealScan();

test('E1 seal: the door/gate switches have single corpus writers and the chain roots are dead content', () => {
  assert.deepEqual(SEAL.writers.get(39), ['s1 F45@66'], 'event 39: sole op112 writer across 311 banks');
  assert.deepEqual(SEAL.writers.get(415), ['s20 F20@45'], 'event 415 (s28 c0 route-1 gate): sole writer inside the sealed web');
  assert.deepEqual(SEAL.writers.get(456), ['s16 F0@52'], 'event 456 (s28 c0 route-2 gate): sole writer inside the sealed web');
  assert.deepEqual(SEAL.writers.get(496), ['s33 F0@96'], 'event 496 (s22 quiz door to 34): sole writer = the scene-33 entry (behind s46)');
  assert.deepEqual(SEAL.granters.get(4) ?? [], [], 'ITEM 4: zero op48/op49 granters corpus-wide');
  assert.deepEqual(SEAL.granters.get(20) ?? [], [], 'ITEM 20: zero granters corpus-wide (the s4 C9 arm0 gate behind event 425, the sole 4->12 door opener — the E0 host leg)');
  assert.deepEqual(SEAL.writers.get(425), ['s4 F20@53'], 'event 425: sole writer s4 F20@53');
  assert.deepEqual(SEAL.granters.get(15), ['s4 F13@22 op48', 's127 F6@28 op48', 's129 F26@33 op49'], 'item 15 (the scene-6 C7/C8 arms) granters: s4/s127/s129 — none dispatchable from {163,1}');
  assert.ok((SEAL.producers.get('s6:C31') ?? []).includes('s6 F25@44 op38lose') && !tapCells(6).has(31), 'ending 0 arrival C31@6: QTE-lose dispatched, not a tap cell (corpus verb slip)');
  assert.deepEqual(SEAL.granters.get(3), ['s1 F47@63 op48', 's33 F39@63 op48', 's103 F14@22 op48'], 'item 3 granters: s1 F47 sits behind the dangling C31 chain (via item 4); s33/s103 inside the sealed web');
  assert.deepEqual(SEAL.writers.get(425), ['s4 F20@53'], 'event 425 (the s4 C10 arm1 door to 12): sole writer s4 F20');
  assert.deepEqual(SEAL.arrivalProducers('s17', 1), [], 's17 C1 (op80[7] via F2): no tap cell, no op35/op38 producer — dead dispatch');
});

test('E1 corpus corrections: frozen arrival verbs that no input can ever dispatch (2/3/7/9)', () => {
  const rows = [
    ['s7', 3, 3, 'ending 3 site F3@45'],
    ['s7', 4, 4, 'the sole event-472 producer (the E2 F54 box gate)'],
    ['s103', 3, 7, 'ending 7 site F2@93'],
    ['s34', 3, 9, 'ending 9 site F5@91'],
    ['s33', 3, 7, 'the alternate op111[7] producer chain at scene 33'],
  ];
  for (const [bank, cond] of rows) {
    const prods = SEAL.arrivalProducers(bank, cond);
    assert.deepEqual(prods, [], `${bank} C${cond}: no tap cell and no op35/op38 producer in 311 banks — the frozen "tap" verb has no real-input dispatch`);
  }
});

test('E1 site sweeps: endings 2/3/7/8/9 hold end-bit 0 with every player verb from the host entries', () => {
  const probes = [
    [7, [T(7), T(7), T(8), T(9), T(14), T(12), T(8), T(6), T(14), T(12), T(6), T(6), SEL(0), QTE(true), T(12), T(7)], 'enter-7 sweep', [2, 3]],
    [33, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), QTE(false), QTE(true)], 'sweep@33', [7, 8]],
    [34, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), SEL(0), QTE(false), QTE(true)], 'sweep@34', [9]],
    [103, [T(6), T(7), T(8), T(9), T(10), T(11), T(12), T(13), T(14), T(15), T(16), T(17), QTE(true), QTE(false)], 'sweep@103', [7]],
    [22, [SEL(0), SEL(1), SEL(2), SEL(0), SEL(1), SEL(2)], 'quiz sweep@22', [9]],
    [46, [], 'enter-46 bare (no placements)', [8]],
  ];
  for (const [host, script, label, ids] of probes) {
    let leg;
    try {
      leg = drive(host, script, label);
    } catch (e) {
      // sweeps may hit unanswered forks (extra select boxes); the END-BIT
      // assertion still applies to a fresh sweep without those answers.
      if (!/unanswered-fork/.test(e.message)) throw e;
      leg = drive(host, script.filter((a) => a.k !== 'select' && a.k !== 'qte'), `${label} (no-answer pass)`);
    }
    for (const id of ids) {
      assert.equal(leg.bits[id], 0, `ending ${id} end-bit stays 0 after the ${label} sweep — GUARD-HELD (never painted)`);
    }
  }
});

test('E1 host-scene inbound scan: the only op80 sources of scenes 6/7/8/23/33/34/103 all hang on the sealed web / dead conds', () => {
  const inbound = new Map();
  for (const [bank, rec] of bankList()) {
    for (const f of rec.functions.chunks) {
      if (typeof f.hex !== 'string' || !f.hex) continue;
      let ins;
      try { ins = decodeRoP4Function(f.hex, { mapId: bank, chunkId: f.id }); } catch { continue; }
      for (const i of ins) {
        if (i.opcode !== 80) continue;
        const v = s16le(i.operands[0], i.operands[1]);
        for (const t of [6, 7, 8, 23, 33, 34, 103, 5, 17, 18, 19, 46, 103]) {
          if (v === t || (t === 103 && v === 177)) {
            const k = String(t);
            if (!inbound.has(k)) inbound.set(k, []);
            inbound.get(k).push(`${bank} F${f.id}@${i.offset} <- ${[...(SEAL.refs.get(`${bank}:F${f.id}`) ?? [])].join(',') || 'UNREFERENCED'}`);
          }
        }
      }
    }
  }
  assert.deepEqual(inbound.get('7'), ['s5 F34@12 <- C12/arm1', 's17 F2@8 <- C1/top'], 'scene 7: the s5 armed-door + the dangling s17 C1');
  assert.deepEqual(inbound.get('6'), ['s13 F6@12 <- C9/arm1'], 'scene 6: s13 C9 arm1 (bare door)');
  assert.deepEqual(inbound.get('8'), ['s18 F6@24 <- C9/arm1'], 'scene 8: s18 C9 arm1 (bare door)');
  assert.deepEqual(inbound.get('23'), ['s19 F0@243 <- C0/top'], 'scene 23: s19 ENTRY auto (C0) — no tap dispatch');
  assert.deepEqual(inbound.get('34'), ['s22 F12@276 <- C1/arm0'], 'scene 34: the s22 quiz door arm0 (needs 41&42&43 + event 496)');
  assert.deepEqual(inbound.get('33'), ['s46 F3@87 <- C3/top'], 'scene 33: s46 C3 (route-4 answer on 46; 46 entry itself undispatchable)');
  assert.ok(inbound.get('103').some((x) => x.startsWith('b349')), 'scene 103: only b349 F4 (C3/top — no producer)');
});
});

// --- tests/rop4-play-routes-E2.test.js ---
await __suiteDescribe("rop4-play-routes-E2", async () => {
/** RoP4 play-routes E2 (endings 10..19) — player-facing drive proofs for the
 *  real-input corridor scripts in tests/fixtures/rop4-routes/play/ending-<id>.json.
 *
 *  Bar (pack rule): nothing is claimed PLAYABLE unless EVERY step is a real
 *  player verb (loadMap for the loader-frame entry, then dispatchEvent trigger 2
 *  for a tap, respondRoute/respondSelect, advanceDialogue, dismissItemPopup,
 *  resolveQte through the product verdict, resolveGameOver through the product
 *  gameover lane, the inventory verbs, the door walk) AND the drive lands the
 *  op111[N] ending effect with the profile end-bit set. NO bank writer and NO
 *  guard-satisfier facade is used to make a route walk — the whole range is
 *  GUARD-HELD because every site scene sits behind the scene-1 corridor door,
 *  whose grounding guard (useItemEq of item 4 — zero granters corpus-wide) is
 *  measured dead. The six UNLOCKING site legs (12, 13, 15, 16, 17, 18) prove
 *  that once the corridor job stands the player at the named scene, the script's
 *  remaining steps are real input, end to end, with zero facades.
 *
 *  Node-only, by name (`node --test tests/rop4-play-routes-E2.test.js`). No
 *  browser, no image is ever opened.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const FROZEN = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const play = (id) => JSON.parse(read(path.join(PLAY, `ending-${id}.json`)));
const frozen = (id) => JSON.parse(read(path.join(FROZEN, `ending-${id}.json`)));
const IDS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];

// ---- committed-parser measurement (pure, byte-derived) ---------------------

const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const manifest = JSON.parse(read(R4MAN));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRec = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`),
));
const mapFiles = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  try { mapFiles.set(aid, decodeRoP4MapFile(readRec(`df${aid}_0`), { name: `df${aid}_0` })); } catch { /* unused map */ }
}
const scenario = loadReplayScenario();
const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const s16le = (lo, hi) => { const w = (lo & 0xff) | ((hi & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

function funcIns(record, funcId) {
  const ch = record.functions.chunks.find((c) => c.id === funcId);
  if (!ch || !ch.hex) return [];
  return decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: funcId });
}
function opSites(record, opcode) {
  const out = [];
  for (const ch of record.functions.chunks) {
    let ins;
    try { ins = decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: ch.id }); } catch { continue; }
    for (const i of ins) if (i.opcode === opcode) out.push({ func: ch.id, offset: i.offset, operands: Array.from(i.operands) });
  }
  return out;
}
/** Conds a real finger tap can dispatch in a scene (placement evtIdx -> cond). */
function tapConds(record) {
  const map = mapFiles.get(record.header?.mapFile);
  const out = new Map();
  if (!map) return out;
  for (const [kind, list] of [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]]) {
    list.forEach((p, index) => {
      if (p.evtIdx == null) return;
      const r = resolveEvtIdx(record, p.evtIdx);
      if (r.status !== 'chunk') return;
      if (!out.has(r.condId)) out.set(r.condId, []);
      out.get(r.condId).push({ kind, index, evtIdx: p.evtIdx, x: p.x, y: p.y });
    });
  }
  return out;
}
/** Arms of a cond chunk: ordered {guards, func} with branch-local preds. */
function condArms(record, condChunk) {
  const ch = record.conditions.chunks.find((c) => c.id === condChunk);
  if (!ch || !ch.hex) return null;
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(hexBytes(ch.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: condChunk }, ROP4_GEOMETRY);
  } catch { return null; }
  const arms = [];
  const walk = (list, preds) => {
    for (const n of list) {
      if (n.kind === 'func') arms.push({ guards: preds.map((p) => ({ code: p.code, operands: Array.from(p.operands) })), func: n.id });
      else if (n.kind === 'cond') preds.push(n);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return arms;
}
/** Corpus-wide op112 writers of an event id (non-zero value), 'scene N'/'system N' tags. */
function eventWriters(id) {
  const out = [];
  const scan = (record, tag) => {
    for (const ch of record.functions.chunks) {
      for (const i of opSites(record, 112)) {
        if (i.func !== ch.id) continue;
        if (s16le(i.operands[0], i.operands[1]) === id && i.operands[2] !== 0) out.push(`${tag}F${ch.id}@${i.offset}`);
      }
    }
  };
  for (const [sid, rec] of scenario.byScene) scan(rec, `s${sid}`);
  for (const [bid, rec] of scenario.bySystem) scan(rec, `b${bid}`);
  return out;
}
function itemGranters(item) {
  const out = [];
  const scan = (record, tag) => {
    for (const ch of record.functions.chunks) {
      for (const op of [48, 49]) {
        for (const i of opSites(record, op)) {
          if (i.func !== ch.id) continue;
          if (i.operands[0] === item) out.push(`${tag}F${ch.id}@${i.offset}`);
        }
      }
    }
  };
  for (const [sid, rec] of scenario.byScene) scan(rec, `s${sid}`);
  for (const [bid, rec] of scenario.bySystem) scan(rec, `b${bid}`);
  return out;
}
function funcReferrers(record, funcId) {
  const out = [];
  for (const ch of record.conditions.chunks) {
    const arms = condArms(record, ch.id) || [];
    for (const a of arms) if (a.func === funcId) {
      out.push({ cond: ch.id, guards: a.guards.map((g) => ({ code: g.code, operands: g.operands })) });
    }
  }
  return out;
}

function assertSite(id) {
  const s = frozen(id).site;
  const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
  assert.ok(record, `E${id}: site bank present`);
  const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
  assert.ok(chunk, `E${id}: F${s.funcChunk} present`);
  assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `E${id}: raw bytes at the site`);
  const hit = funcIns(record, s.funcChunk).find((i) => i.offset === s.byteOffset);
  assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `E${id}: op111[${id}] decoded at the site`);
}

// ---- player-verb drive (no facades): a pump that STOPS at decision parks ---

const PARKS = new Set(['select', 'route', 'qte', 'minigame', 'gameover', 'credits']);
/** Pump to the next decision park (or idle). Dialogue/popup/showTitle/itemPopup
 *  release through their host seams (the product tap lane's releases); yields/
 *  delays/tone/cutin tick. Returns the park name, or null at idle. Throws are
 *  returned as 'halt:<message>' evidence, never swallowed. */
function pumpToPark(session, rec = {}, limit = 9000) {
  let steps = 0;
  for (;;) {
    if (session.error) return `halt:${session.error.message}`;
    const snap = session.snapshot();
    const queueEmpty = (snap.queue ?? []).length === 0;
    if (snap.wait === null && queueEmpty && session.pendingMapId == null && session.rop4PendingGoto == null) return null;
    if (--steps >= limit) return 'stall';
    const w = snap.wait;
    try {
      if (w === 'dialogue') { session.advanceDialogue(); rec.dialogues = (rec.dialogues ?? 0) + 1; }
      else if (w === 'popup') { session.dismissPopup(); rec.popups = (rec.popups ?? 0) + 1; }
      else if (w === 'itemPopup') { session.dismissItemPopup(); rec.itemPopups = (rec.itemPopups ?? 0) + 1; }
      else if (w === 'showTitle') { session.advanceShowTitle(); rec.showTitles = (rec.showTitles ?? 0) + 1; }
      else if (PARKS.has(w)) return w;
      else session.tick();
    } catch (e) {
      return `halt:${e?.message ?? String(e)}`;
    }
  }
}

/** Resolve every decision park with a deterministic REAL choice (bar 0 /
 *  verdict / gameover tap) so sweeps never leave the VM busy; records parks. */
function settle(session, seen) {
  for (let guard = 0; guard < 64; guard += 1) {
    const park = pumpToPark(session, {});
    if (park === null) return;
    if (typeof park === 'string' && park.startsWith('halt')) assert.fail(`sweep: VM halted (${park})`);
    seen.push(park);
    if (park === 'select') session.respondSelect(0);
    else if (park === 'route') session.respondRoute(0);
    else if (park === 'qte') session.resolveQte(true);
    else if (park === 'minigame') session.resolveMinigame(true);
    else if (park === 'gameover') session.resolveGameOver();
    else if (park === 'credits') session.resolveCredits();
    else assert.fail(`sweep: unknown park ${park}`);
  }
  assert.fail('sweep: park loop exceeded 64 releases');
}

function step(session, action, at) {
  try {
    if (action.tap !== undefined) {
      const ok = session.dispatchEvent(2, action.tap);
      if (ok !== true) return 'no-dispatch';
    } else if (action.select !== undefined) session.respondSelect(action.select);
    else if (action.route !== undefined) session.respondRoute(action.route);
    else if (action.qte !== undefined) session.resolveQte(action.qte === 'win');
    else if (action.gameover !== undefined) session.resolveGameOver();
    else if (action.use !== undefined) session.useItemSlot(action.use);
    else throw new Error(`unknown action ${JSON.stringify(action)}`);
  } catch (e) {
    assert.fail(`${at}: verb threw ${e?.message ?? e}`);
  }
  return pumpToPark(session, {});
}

/** The proven title->scene-1 corridor (player verbs only), fresh session. */
function corridorToScene1() {
  const session = freshReplaySession(scenario);
  session.loadMap(0);
  let park = pumpToPark(session, {});
  assert.equal(park, null, 'corridor: the boot chain (0 -> 163) settles to idle without decisions');
  assert.equal(session.mapId, 163, 'corridor: fresh newgame lands the boot room 163');
  for (const c of [6, 8, 9]) {
    assert.equal(step(session, { tap: c }, `ladder tap cond ${c}`), null, `corridor: ladder tap cond ${c} drains to idle on 163`);
  }
  park = step(session, { tap: 10 }, 'exit tap cond 10');
  assert.equal(park, 'route', 'corridor: the exit tap chains 163 -> 176 -> 28 and parks the op41 route menu');
  const route = session.route;
  assert.equal(route.routeId, 0, 'corridor: scene 28 parks route row 0');
  assert.deepEqual([...route.dsts], [1], 'corridor: route row 0 dst is [1]');
  park = step(session, { route: 0 }, 'route bar 0');
  assert.equal(park, null, 'corridor: the route answer -> c1 -> F1 -> op80[1] settles to idle');
  assert.equal(session.mapId, 1, 'corridor: the walk holds on scene 1');
  const trans = session.effects.filter((e) => e.type === 'transition').map((e) => `${e.mapId}->${e.targetMapId}`);
  assert.deepEqual(trans, ['0->163', '163->176', '176->28', '28->1'], 'corridor: exact transition chain');
  return session;
}

// ---- format + honesty lock -------------------------------------------------

test('E2 play scripts: valid format, all GUARD-HELD, terminals mirror the frozen sites', () => {
  for (const id of IDS) {
    const p = play(id);
    const f = frozen(id);
    assert.equal(p.ending, id, `E${id}: ending field`);
    assert.equal(p.source, `ending-${id}.json`, `E${id}: source points at the frozen fixture`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(p.status), `E${id}: status`);
    assert.notEqual(p.status, 'PLAYABLE', `E${id}: the scene-1 door is sealed (item 4 has no granter) - no clean real-input walk exists, do not overclaim`);
    assert.equal(p.corpusStatus, f.status, `E${id}: corpusStatus tracks the frozen fixture`);
    assert.equal(p.status, 'GUARD-HELD', `E${id}: derived site behind the sealed door -> GUARD-HELD`);
    for (const s of p.steps) {
      assert.ok(s.at && s.act && s.target && s.expect && s.evidence, `E${id}: every step carries at/act/target/expect/evidence`);
      assert.ok(/^(title|scene:.+|wait:.+)$/.test(s.at), `E${id}: step at-form (${s.at})`);
      assert.ok(['newgame', 'continue', 'tap', 'key', 'route', 'select', 'advance', 'dismiss', 'qte', 'minigame', 'item-use', 'notebook', 'walk'].includes(s.act), `E${id}: step act (${s.act})`);
    }
    for (const g of p.guards) {
      assert.ok(['item', 'keyword', 'switch', 'situ', 'timer'].includes(g.kind), `E${id}: guard kind (${g.kind})`);
      assert.ok(g.id && g.satisfiedBy && g.evidence, `E${id}: guard carries id/satisfiedBy/evidence`);
    }
    assert.deepEqual(p.terminal.site, f.site, `E${id}: terminal.site equals the frozen site`);
    assert.ok(['quicksave', 'gameover', 'credits'].includes(p.terminal.presentation), `E${id}: terminal presentation`);
    assert.equal(p.terminal.returnBy, 'state', `E${id}: returnBy`);
    assert.ok(Array.isArray(p.unresolved) && p.unresolved.length > 0, `E${id}: GUARD-HELD names what blocks it`);
    const door = p.steps.find((s) => s.act === 'tap' && s.target?.cond === 11 && s.target?.site === 'scene:1');
    assert.ok(door, `E${id}: script carries the scene-1 door step (the blocking guard)`);
    assert.ok(p.steps[0].act === 'newgame' && p.steps[0].at === 'title', `E${id}: script starts at the title`);
  }
});

// ---- the corridor + the sealed door ----------------------------------------

test('E2 corridor: title -> boot-room four-tap ladder -> 176/28 -> route bar -> scene 1 (player verbs only)', () => {
  const session = corridorToScene1();
  assert.equal(getSwitchEvent(session.game, 167), 1, 'corridor: ladder armed event 167');
  assert.equal(getSwitchEvent(session.game, 168), 1, 'corridor: ladder armed event 168');
  assert.equal(getSwitchEvent(session.game, 169), 1, 'corridor: ladder armed event 169');
  assert.equal(getSwitchEvent(session.game, 170), 1, 'corridor: ladder armed event 170');
  const t = tapConds(scenario.byScene.get(1));
  assert.ok(t.has(11), 'corridor: the scene-1 door cond 11 IS a real tap cell (the corridor stops exactly here)');
});

test('E2 sealed door: item 4 has zero granters, event 39 one writer, and no scene-1 sweep crosses to 22', () => {
  assert.deepEqual(itemGranters(4), [], 'door: op48/op49 granters of item 4 corpus-wide = ZERO (E7-shape dead content)');
  const w39 = eventWriters(39);
  assert.deepEqual(w39, ['s1F45@66'], 'door: event 39 has exactly one op112 writer corpus-wide');
  // F45's only referrer is s1 cond 27; c27's only producer is the F44 QTE pair.
  const s1 = scenario.byScene.get(1);
  const f44Refs = funcReferrers(s1, 44);
  assert.ok(f44Refs.every((r) => [24, 26].includes(r.cond)), 'door: F44 (the 27/28 QTE launcher) is referenced only by cond 24/26');
  assert.deepEqual(opSites(s1, 35).filter((x) => x.operands[0] === 31).map((x) => `F${x.func}@${x.offset}`), ['F26@13'], 'door: cond 31 is produced only by op35[31]@F26');
  const c10arms = condArms(s1, 10);
  const f26arms = c10arms.filter((a) => a.func === 26);
  assert.equal(f26arms.length, 1, 'door: F26 has a single referrer arm (cond 10)');
  assert.ok(f26arms[0].guards.some((g) => g.code === 14 && g.operands[0] === 4), 'door: that arm gates on useItemEq(4) - unsatisfiable (zero granters)');
  // live: swept from the walked state, no tap of any placement cell crosses the door.
  const session = corridorToScene1();
  const t = tapConds(s1);
  const parks = [];
  for (let round = 0; round < 3; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      const before = session.effects.length;
      settle(session, parks);
      try { session.dispatchEvent(2, c); } catch (e) { assert.fail(`door sweep: cond ${c} dispatch threw ${e.message}`); }
      settle(session, parks);
      const crossed = session.effects.slice(before).some((e) => e.type === 'transition' && e.targetMapId === 22);
      assert.ok(!crossed, `door sweep round ${round} cond ${c}: no transition to 22`);
      for (const slot of (session.game.itemSlots ?? []).keys()) session.useItemSlot(slot);
      settle(session, parks);
    }
  }
  assert.equal(session.mapId, 1, 'door: the swept walk never leaves map 1');
  assert.equal(getSwitchEvent(session.game, 39), 0, 'door: event 39 (the c11->F30->22 key) stays 0 under all real taps');
  for (const id of IDS) {
    assert.equal(getSwitchEnd(session.profile, id, ROP4_ENDING_LAYOUT), 0, `door: no end-bit ${id} on the swept walk`);
  }
});

// ---- six UNLOCKING site legs (player verbs after the loader-frame entry) ---

test('E2 site leg ending 12: enter 51, FAIL both entry QTEs (lose -> evt 5 -> F5 -> lose -> evt 6 -> c6 gate) -> gameover tap -> op111[12]', () => {
  assertSite(12);
  const session = freshReplaySession(scenario);
  session.loadMap(51); // the loader-frame entry the frozen `enter` step names
  let park = pumpToPark(session, {});
  assert.equal(park, 'qte', 'E12 step enter(51): the entry cascade parks the kind-7 QTE (op38@F0@71 pair 1/5)');
  assert.equal(step(session, { qte: 'lose' }, 'E12 entry QTE 1 (lose)'), 'qte', 'E12 step QTE1 lose -> evt 5 -> c5 -> F5 parks the kind-5 QTE (op38@F5@57 pair 3/6)');
  park = step(session, { qte: 'lose' }, 'E12 entry QTE 2 (lose)');
  assert.equal(park, 'gameover', 'E12 step QTE2 lose -> evt 6 -> c6 (the unconditional gate, F6) -> op26@102 parks the gameover screen');
  assert.equal(session.mapId, 51, 'E12: the scene was never left (the win-cascade leaves for 41 - the player answer is to fail)');
  step(session, { gameover: 1 }, 'E12 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 12), 'E12: op111[12] ending effect at F6@103 (re-found bytes-in-chunk)');
  assert.equal(getSwitchEnd(session.profile, 12, ROP4_ENDING_LAYOUT), 1, 'E12: profile end-bit 12 = 1 -> the SITE LEG is fully player-executable');
});

test('E2 site leg ending 13: enter 60 -> entry select (group 8) answered BAR 1 -> op35[12] -> c12 -> gameover tap -> op111[13]', () => {
  assertSite(13);
  const session = freshReplaySession(scenario);
  session.loadMap(60);
  const park = pumpToPark(session, {});
  assert.equal(park, 'select', 'E13 step enter(60): the entry queues F0 which opens the op107 group-8 select (@F0@105)');
  assert.equal(session.select.groupBase, 8, 'E13: select groupBase 8 (the frozen gate switch)');
  assert.equal(session.select.options.length, 2, 'E13: two bars');
  assert.equal(step(session, { select: 1 }, 'E13 step answer BAR 1'), 'gameover', 'E13: row 1 latches idx 33 and F0 op35[12]@112 chains c12 -> F12 -> op26@105 parks');
  const sel13 = session.effects.find((e) => e.type === 'selectResult' && e.groupBase === 8 && e.index === 1 && e.latched === true);
  assert.ok(sel13, 'E13: SetSelectOkKey @0x85990 latched idx (8<<2)+1 = 33 (the site F12 head op118[8,1,0]@0 drains the latch by design)');
  step(session, { gameover: 1 }, 'E13 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 13), 'E13: op111[13] ending effect at F12@106');
  assert.equal(getSwitchEnd(session.profile, 13, ROP4_ENDING_LAYOUT), 1, 'E13: profile end-bit 13 = 1');
});

test('E2 site leg ending 15: enter 75 -> entry kind-5 QTE FAILED (lose -> evt 26 -> c26 -> F44) -> gameover tap -> op111[15]', () => {
  assertSite(15);
  const session = freshReplaySession(scenario);
  session.loadMap(75);
  const park = pumpToPark(session, {});
  assert.equal(park, 'qte', 'E15 step enter(75): entry F0 parks the kind-5 QTE (op38@F0@150 pair 25/26)');
  assert.equal(step(session, { qte: 'lose' }, 'E15 step QTE lose'), 'gameover', 'E15: lose -> dispatch(255,26) -> c26 else -> F44 -> op26@125 parks');
  assert.equal(session.mapId, 75, 'E15: map stays 75');
  step(session, { gameover: 1 }, 'E15 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 15), 'E15: op111[15] ending effect at F44@126');
  assert.equal(getSwitchEnd(session.profile, 15, ROP4_ENDING_LAYOUT), 1, 'E15: profile end-bit 15 = 1');
});

test('E2 site leg ending 16: enter 56 -> F0 arms event 132 -> op80[71] -> entry [132] -> F3 -> op80[77] -> gate F2 -> gameover tap -> op111[16]', () => {
  assertSite(16);
  const session = freshReplaySession(scenario);
  session.loadMap(56);
  const park = pumpToPark(session, {});
  assert.equal(park, 'gameover', 'E16 step enter(56): the entry cascade runs 56 -> 71 -> 77 and parks the op26@167 screen');
  const trans = session.effects.filter((e) => e.type === 'transition').map((e) => `${e.mapId}->${e.targetMapId}`);
  assert.deepEqual(trans, ['56->71', '71->77'], 'E16: the two-op80 cascade through scenes 71/77');
  assert.equal(park, 'gameover', 'E16: the cascade parks 77/F2 op26@167');
  step(session, { gameover: 1 }, 'E16 step gameover tap');
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 16), 'E16: op111[16] ending effect at F2@168');
  assert.equal(getSwitchEnd(session.profile, 16, ROP4_ENDING_LAYOUT), 1, 'E16: profile end-bit 16 = 1');
});

test('E2 site leg ending 17: enter 79 -> hop 78 -> tap c10[142] -> 76 -> tap c16[142] -> 57 -> auto 79 -> select group 11 BAR 0 -> c24 -> gameover tap -> op111[17]', () => {
  assertSite(17);
  const session = freshReplaySession(scenario);
  session.loadMap(79);
  pumpToPark(session, {});
  assert.equal(session.mapId, 78, 'E17 step enter(79): the fresh entry queues F0 (arms 734+142) and hops to 78 (the frozen entryHop, real input)');
  assert.equal(getSwitchEvent(session.game, 142), 1, 'E17: the hop armed event 142');
  assert.equal(getSwitchEvent(session.game, 734), 1, 'E17: the hop armed event 734');
  step(session, { tap: 10 }, 'E17 step tap 78 c10 (doors#4@(298,110))');
  assert.equal(session.mapId, 76, 'E17: c10 arm [142] -> F17 -> op80[76]');
  const park = step(session, { tap: 16 }, 'E17 step tap 76 c16 (doors#0@(24,74))');
  assert.equal(session.mapId, 79, 'E17: c16 arm [142] -> F37 -> 57 -> the 57 entry [142] arm -> op80[79] -> re-entry [734] arm queues F1');
  assert.equal(park, 'select', 'E17: F1 opens the group-11 select');
  assert.equal(session.select.groupBase, 11, 'E17: groupBase 11 (the frozen gate switch)');
  step(session, { select: 0 }, 'E17 step answer BAR 0');
  const sel17 = session.effects.find((e) => e.type === 'selectResult' && e.groupBase === 11 && e.index === 0 && e.latched === true);
  assert.ok(sel17, 'E17: idx (11<<2)+0 = 44 latched (the site F5 head op118[11,0,0]@0 drains it by design)');
  const park2 = pumpToPark(session, {});
  assert.ok(park2 === 'gameover' || park2 === null, `E17: op35[24] -> c24 arm [11:0] -> F5 -> op26@152 parks (got ${park2})`);
  if (park2 === 'gameover') {
    step(session, { gameover: 1 }, 'E17 step gameover tap');
  } else {
    settle(session, []);
  }
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 17), 'E17: op111[17] ending effect at F5@153');
  assert.equal(getSwitchEnd(session.profile, 17, ROP4_ENDING_LAYOUT), 1, 'E17: profile end-bit 17 = 1');
});

test('E2 site leg ending 18: enter 58 -> entry F0 op35[1]@672 -> c1 -> F1 -> op111[18] (auto-chain, no tap producer)', () => {
  assertSite(18);
  const rec = scenario.byScene.get(58);
  assert.equal(rec.conditions.count, 2, 'E18: scene 58 has a 2-cond bank (c0/c1)');
  assert.ok(!tapConds(rec).has(1), 'E18: cond 1 is not a tap cell (every mapfile-61 evtIdx dangles on the 2-cond bank)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 1).map((x) => `F${x.func}@${x.offset}`), ['F0@672'], 'E18: cond 1 is produced by the entry F0 re-dispatch only');
  const session = freshReplaySession(scenario);
  session.loadMap(58);
  settle(session, []);
  assert.ok(session.effects.some((e) => e.type === 'ending' && e.endingId === 18), 'E18: op111[18] ending effect at F1@7 (after op115@5, no gameover park)');
  assert.equal(getSwitchEnd(session.profile, 18, ROP4_ENDING_LAYOUT), 1, 'E18: profile end-bit 18 = 1');
});

// ---- four held site legs (measured blocks) ---------------------------------

test('E2 held ending 10: scene 67 - cond 27 has no tap cell and its only producer chain is the circular item-47 leg', () => {
  assertSite(10);
  const rec = scenario.byScene.get(67);
  const t = tapConds(rec);
  assert.ok(!t.has(27), 'E10: arrival cond 27 is not a tap cell (mapfile-50 cells resolve evt 6..25)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 27), [], 'E10: no op35[27] re-dispatch in the s67 bank');
  assert.deepEqual(opSites(rec, 38).map((x) => ({ f: x.func, win: x.operands[4], lose: x.operands[5] })), [{ f: 14, win: 26, lose: 27 }], 'E10: the ONLY c27 producer is the F14 QTE pair (win 26 / LOSE 27)');
  assert.deepEqual(funcReferrers(rec, 14).map((r) => r.cond), [8], 'E10: F14 is referenced only by cond 8');
  const c8 = condArms(rec, 8);
  assert.deepEqual(c8[0].guards.map((g) => `${g.code}:${g.operands[0]}`), ['14:47'], 'E10: c8 arm0 gates on useItemEq(47)');
  assert.deepEqual(itemGranters(47), ['s67F18@22'], 'E10: item 47 is granted ONLY by s67 F18');
  assert.deepEqual(funcReferrers(rec, 18).map((r) => `${r.cond}:${JSON.stringify(r.guards)}`), ['10:[{"code":3,"operands":[131,2,127,2,255,255]}]'], 'E10: F18 = c10 arm [event s16le(131,2)=643 + event s16le(127,2)=639]');
  assert.deepEqual(eventWriters(643).filter((x) => !x.startsWith('s70')), [], 'E10: event 643 writers live ONLY in scene 70 (downstream of 67)');
  assert.deepEqual(eventWriters(639), ['s67F12@34'], 'E10: event 639 is written only by s67 F12 - itself gated on 643 (c8 arm [131,2]) -> the whole item-47 chain roots at scene 70');
  assert.deepEqual(funcReferrers(rec, 12).map((r) => r.cond), [8], 'E10: F12 referrer is c8 arm [643]');
  for (const s of [68, 69]) {
    const back = scenario.byScene.get(s);
    assert.ok(!tapConds(back).has(1), `E10: s${s} c1 (the op80[67] arm) is not a tap cell`);
    assert.deepEqual(opSites(back, 35).filter((x) => x.operands[0] === 1), [], `E10: s${s} has no op35[1] producer for the return`);
  }
  const session = freshReplaySession(scenario);
  session.loadMap(67);
  pumpToPark(session, {});
  const parks10 = [];
  for (let round = 0; round < 4; round += 1) {
    const cur = scenario.byScene.get(session.mapId) ?? rec;
    for (const c of [...tapConds(cur).keys()].sort((a, b) => a - b)) {
      settle(session, parks10);
      session.dispatchEvent(2, c);
      settle(session, parks10);
    }
  }
  assert.equal(getSwitchEnd(session.profile, 10, ROP4_ENDING_LAYOUT), 0, 'E10: the in-scene sweep unlocks nothing (bit 10 = 0)');
});

test('E2 held ending 11: scene 70 - the c6 gate needs item 48 whose granter has no producing referrer (missing dispatch)', () => {
  assertSite(11);
  const rec = scenario.byScene.get(70);
  assert.ok(tapConds(rec).has(6), 'E11: arrival cond 6 IS a real tap cell');
  const arms = condArms(rec, 6);
  const siteArm = arms.find((a) => a.func === 14);
  assert.deepEqual(siteArm.guards.map((g) => g.code), [14, 3], 'E11: site arm = useItemEq + defaultSwTriple');
  assert.deepEqual(eventWriters(651), ['s70F11@118'], 'E11: event 651 has a single writer (s70 F11)');
  const s67 = scenario.byScene.get(67);
  assert.deepEqual(itemGranters(48), ['s53F11@29', 's67F37@21'], 'E11: item 48 has exactly two granters - s67 F37 (dead referrer, below) and s53 F11 which runs AFTER scene 70 on the trunk');
  assert.deepEqual(funcReferrers(s67, 37).map((r) => r.cond), [26], 'E11: the s67 F37 referrer is s67 cond 26');
  assert.ok(!tapConds(s67).has(26), 'E11: s67 cond 26 is not a tap cell (cells cover 6..25)');
  assert.deepEqual(opSites(s67, 35).filter((x) => x.operands[0] === 26), [], 'E11: no op35[26] producer in the s67 bank (its op35 set is {28}) -> that granter is missing-dispatch');
  // no edge back into scene 70 from the downstream cluster (the 53-granter can never be collected before arrival)
  for (const id of [53, 71, 72, 73, 74, 75, 76, 77, 78, 79, 56, 57, 58]) {
    const recN = scenario.byScene.get(id);
    const back = [];
    for (const ch of recN.functions.chunks) {
      for (const i of funcIns(recN, ch.id)) if (i.opcode === 80 && i.operands[0] === 70) back.push(`F${ch.id}@${i.offset}`);
    }
    assert.deepEqual(back, [], `E11: scene ${id} carries no op80[70] return edge`);
  }
  const session = freshReplaySession(scenario);
  session.loadMap(70);
  pumpToPark(session, {});
  const t = tapConds(rec);
  const parks11 = [];
  for (let round = 0; round < 4; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      settle(session, parks11);
      session.dispatchEvent(2, c);
      settle(session, parks11);
      for (const slot of (session.game.itemSlots ?? []).keys()) session.useItemSlot(slot);
    }
  }
  assert.equal(getSwitchEnd(session.profile, 11, ROP4_ENDING_LAYOUT), 0, 'E11: sweep end-bit 11 = 0 (651/656 never both arm)');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 11), 'E11: no op111[11] ending effect under player taps');
});

test('E2 held ending 14: scene 71 - the gate switch 687 has NO producing path (its writer F17 needs 686 <- F71 <- cond 25: no tap cell, no op35[25])', () => {
  assertSite(14);
  const s71 = scenario.byScene.get(71);
  assert.ok(tapConds(s71).has(6), 'E14: arrival cond 6 IS a real tap cell');
  const arms = condArms(s71, 6);
  assert.ok(arms.some((a) => a.func === 20 && a.guards.some((g) => g.code === 14 && g.operands[0] === 68) && a.guards.some((g) => g.code === 3 && g.operands[0] === 175)), 'E14: site arm useItemEq(68) + [175,2]=687');
  assert.deepEqual(eventWriters(687), ['s71F17@58'], 'E14: event 687 has exactly ONE op112 writer corpus-wide (s71 F17)');
  assert.deepEqual(funcReferrers(s71, 17).map((r) => r.cond), [6], 'E14: F17 is referenced only by cond 6 (arm gated on event 686)');
  assert.deepEqual(eventWriters(686), ['s71F71@57'], 'E14: event 686 has exactly ONE op112 writer (s71 F71)');
  assert.deepEqual(funcReferrers(s71, 71).map((r) => r.cond), [25], 'E14: F71 is referenced only by cond 25');
  assert.ok(!tapConds(s71).has(25), 'E14: cond 25 is NOT a tap cell (cells cover 6..24, 28)');
  assert.deepEqual(opSites(s71, 35).filter((x) => x.operands[0] === 25), [], 'E14: no op35[25] producer in the s71 bank -> 686/687 are missing dispatch -> the gate arm never opens');
  assert.deepEqual(eventWriters(707), ['s75F0@146'], 'E14: event 707 (the item-68 granter key, s71 c7 F27) has exactly ONE writer: the s75 entry F0 - and reaching 75 from 71 needs cond 12 gated on event 694 (writer s71 F33, referrer cond 7 arm [179,2=707] - the same 707 that lives in scene 75) - circular');
  const session = freshReplaySession(scenario);
  session.loadMap(71);
  pumpToPark(session, {});
  step(session, { tap: 10 }, 'E14 step c10 (colAni#4@(184,185)) -> F47 arms event 702');
  assert.equal(getSwitchEvent(session.game, 702), 1, 'E14: 702 armed in-scene');
  for (let k = 0; k < 6; k += 1) step(session, { tap: 6 }, `E14 step c6 tap ${k} (in-scene ladder probe)`);
  settle(session, []);
  assert.equal(getSwitchEvent(session.game, 683), 1, 'E14: the c6 else-arm F9 armed event 683');
  assert.equal(getSwitchEvent(session.game, 687), 0, 'E14: six c6 taps never arm 687 (the F17 arm stays dead)');
  assert.equal(session.mapId, 71, 'E14: no tap of the real cells leaves scene 71');
  assert.equal(getSwitchEnd(session.profile, 14, ROP4_ENDING_LAYOUT), 0, 'E14: end-bit 14 = 0 under player taps');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 14), 'E14: no op111[14] ending effect under player verbs');
});

test('E2 held ending 19: scene 83 - cond 3 has NO player producer and the 19 alternatives stand in system banks', () => {
  assertSite(19);
  const rec = scenario.byScene.get(83);
  const t = tapConds(rec);
  assert.ok(!t.has(3), 'E19: arrival cond 3 is not a tap cell (cells resolve evt 6..27)');
  assert.deepEqual(opSites(rec, 35).filter((x) => x.operands[0] === 3), [], 'E19: no op35[3] re-dispatch in the s83 bank');
  assert.deepEqual(opSites(rec, 38), [], 'E19: no op38 QTE producer');
  assert.deepEqual(opSites(rec, 41), [], 'E19: no op41 route producer');
  const mg = opSites(rec, 34);
  assert.ok(mg.length > 0, 'E19: the s83 bank DOES carry op34 minigame sites');
  assert.deepEqual([...new Set(mg.flatMap((x) => [x.operands[2], x.operands[3]]))].sort((a, b) => a - b), [28, 29], 'E19: ... but their {t2,t3} verdict events are 28/29 - cond 3 is produced by NOTHING (missing dispatch)');
  // every other op111[19] site stands in a system bank
  let sceneSites = 0;
  let sysSites = 0;
  for (const r of scenario.byScene.values()) for (const ch of r.functions.chunks) for (const i of funcIns(r, ch.id)) if (i.opcode === 111 && i.operands[0] === 19) sceneSites += 1;
  for (const r of scenario.bySystem.values()) for (const ch of r.functions.chunks) for (const i of funcIns(r, ch.id)) if (i.opcode === 111 && i.operands[0] === 19) sysSites += 1;
  assert.equal(sceneSites, 1, 'E19: exactly one scene site (83) - the other 19 are system banks (no canvas/shell dispatch, route-choice.md)');
  assert.equal(sysSites, 19, 'E19: 19 system-bank sites');
  const session = freshReplaySession(scenario);
  session.loadMap(83);
  pumpToPark(session, {});
  for (let round = 0; round < 3; round += 1) {
    for (const c of [...t.keys()].sort((a, b) => a - b)) {
      settle(session, []);
      session.dispatchEvent(2, c);
      settle(session, []);
    }
  }
  assert.equal(session.mapId, 83, 'E19: no tap in scene 83 leaves the scene (all lower arms are in-scoped)');
  assert.equal(getSwitchEnd(session.profile, 19, ROP4_ENDING_LAYOUT), 0, 'E19: the full tappable sweep unlocks nothing');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 19), 'E19: no ending effect under player taps');
});

// ---- frozen-chain facade proofs (analysis-only; names the site chains fine) --

test('E2 facade chain statuses (replayer): every site CHAIN arrives once its arrival cond is dispatched (the walk is the blocker, not the route)', () => {
  const EXPECT_FALSE = {
    10: 'ARRIVED', 11: 'WRONG-CHUNK', 12: 'ENTRY-NAVIGATED', 13: 'GATE-HELD', 14: 'WRONG-CHUNK',
    15: 'ARRIVED', 16: 'WRONG-CHUNK', 17: 'ARRIVED', 18: 'ARRIVED', 19: 'ARRIVED',
  };
  const EXPECT_TRUE = {
    10: 'ARRIVED', 11: 'ARRIVED', 12: 'ENTRY-NAVIGATED', 13: 'ARRIVED', 14: 'ARRIVED',
    15: 'ARRIVED', 16: 'ARRIVED', 17: 'ARRIVED', 18: 'ARRIVED', 19: 'ARRIVED',
  };
  for (const id of IDS) {
    assertSite(id);
    const a = replayEnding(id, { satisfy: false, scenario });
    assert.equal(a.status, EXPECT_FALSE[id], `E${id} facade satisfy=false pins ${EXPECT_FALSE[id]} (got ${a.status}: ${a.detail})`);
    const b = replayEnding(id, { satisfy: true, scenario });
    assert.equal(b.status, EXPECT_TRUE[id], `E${id} facade satisfy=true pins ${EXPECT_TRUE[id]} (got ${b.status}: ${b.detail})`);
    if (id === 12) assert.match(b.detail, /entry transitioned 51 -> 41/, 'E12: the committed bare-enter loss is 51 -> 41');
  }
});
});

// --- tests/rop4-play-routes-E3.test.js ---
await __suiteDescribe("rop4-play-routes-E3", async () => {
/** RoP4 play-routes E3 (endings 20..29) — player-facing drive proofs for the
 *  real-input corridor scripts in tests/fixtures/rop4-routes/play/ending-<id>.json.
 *
 *  Bar (pack rule): nothing is ever claimed PLAYABLE unless every step is a real
 *  player verb (loadMap for the loader-frame entry, then dispatchEvent trigger 2
 *  for a tap, respondSelect/respondRoute, advanceDialogue, dismissItemPopup,
 *  resolveQte, the inventory verbs, the door walk) AND the drive lands the
 *  op111[N] ending effect with the profile end-bit set. NO bank writer and NO
 *  guard-satisfier facade is ever used to make a route walk — a route that needs
 *  one is reported GUARD-HELD, exactly as the corridor consumes it.
 *
 *  Node-only, by name (`node --test tests/rop4-play-routes-E3.test.js`). No
 *  browser, no image is ever opened.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const read = (p) => fs.readFileSync(p, 'utf8');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const FROZEN = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const play = (id) => JSON.parse(read(path.join(PLAY, `ending-${id}.json`)));
const frozen = (id) => JSON.parse(read(path.join(FROZEN, `ending-${id}.json`)));

// ---- committed-parser measurement (pure, byte-derived) --------------------

const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const manifest = JSON.parse(read(R4MAN));
const byName = new Map(manifest.records.map((r) => [r.name, r]));
const readRec = (name) => new Uint8Array(fs.readFileSync(
  path.join(R4REC, `${String(byName.get(name).index).padStart(4, '0')}-${byName.get(name).hash}.bin`),
));
const maps = new Map();
for (let aid = 0; aid <= 171; aid += 1) {
  try { maps.set(aid, decodeRoP4MapFile(readRec(`df${aid}_0`), { name: `df${aid}_0` })); } catch { /* unused map */ }
}
const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
const draining = new Set([...(reach2.endingAndDraining?.scenes ?? []), 23, 60, 154]);

const hexBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const s16le = (lo, hi) => { const w = (lo & 0xff) | ((hi & 0xff) << 8); return w > 32767 ? w - 65536 : w; };

function funcIns(record, funcId) {
  const ch = record.functions.chunks.find((c) => c.id === funcId);
  if (!ch || !ch.hex) return [];
  return decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: funcId });
}

/** Every op of `opcode` in the scene, as {func, offset, operands}. */
function opSites(record, opcode) {
  const out = [];
  for (const ch of record.functions.chunks) {
    let ins;
    try { ins = decodeRoP4Function(ch.hex, { mapId: record.id, chunkId: ch.id }); } catch { continue; }
    for (const i of ins) if (i.opcode === opcode) out.push({ func: ch.id, offset: i.offset, operands: Array.from(i.operands) });
  }
  return out;
}

/** Conds a real finger tap can dispatch in a scene: {cond -> [placement...]}. */
function tapConds(record) {
  const map = maps.get(record.header.mapFile);
  const out = new Map();
  if (!map) return out;
  for (const [kind, list] of [['door', doorsOf(map)], ['zone', zonesOf(map)], ['colAni', colAniOf(map)]]) {
    list.forEach((p, i) => {
      if (p.evtIdx == null) return;
      const r = resolveEvtIdx(record, p.evtIdx);
      if (r.status !== 'chunk') return;
      if (!out.has(r.condId)) out.set(r.condId, []);
      out.get(r.condId).push({ kind, index: i, evtIdx: p.evtIdx, x: p.x, y: p.y });
    });
  }
  return out;
}

/** Dynamic re-dispatch producers of a cond inside a scene: op35[event]. */
function op35Producers(record, cond) {
  return opSites(record, 35).filter((x) => x.operands[0] === cond);
}

/** Which event-switch ids a scene's op112 writers set (non-zero value). */
function op112Written(record) {
  const out = new Map();
  for (const x of opSites(record, 112)) {
    if (x.operands.length >= 3 && x.operands[2] !== 0) {
      const id = s16le(x.operands[0], x.operands[1]);
      if (!out.has(id)) out.set(id, []);
      out.get(id).push(`F${x.func}@${x.offset}`);
    }
  }
  return out;
}

function condRefs(record, cond) {
  const ch = record.conditions.chunks.find((c) => c.id === cond);
  if (!ch || !ch.hex) return null;
  try {
    const nodes = parseRoP4ConditionChunk(hexBytes(ch.hex), record.functions.chunks.length,
      { mapId: record.id, chunkId: cond }, ROP4_GEOMETRY);
    const f = [];
    const walk = (l) => { for (const n of l) { if (n.kind === 'func') f.push(n.id); else if (n.kind === 'branch') n.branches.forEach(walk); } };
    walk(nodes);
    return f;
  } catch { return null; }
}

/** Prove the recorded op111[N] site decodes bytes-in-chunk at the offset. */
function assertSite(id) {
  const s = frozen(id).site;
  const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
  assert.ok(record, `E${id}: site bank present`);
  const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
  assert.ok(chunk, `E${id}: F${s.funcChunk} present`);
  assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `E${id}: raw bytes at the site`);
  const hit = funcIns(record, s.funcChunk).find((i) => i.offset === s.byteOffset);
  assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `E${id}: op111[${id}] decoded at the site`);
}

function freshLog() {
  return { ticks: 0, dialogues: 0, popups: 0, selects: [], routes: [], showTitles: 0, itemPopups: 0, minigames: [], qtes: [], battles: [], gameovers: 0, credits: 0, battleChecks: 0 };
}

// ---- format + honesty lock ------------------------------------------------

test('E3 play scripts: valid format, statuses in range, no PLAYABLE claimed', () => {
  for (let id = 20; id <= 29; id += 1) {
    const p = play(id);
    assert.equal(p.ending, id, `E${id}: ending field`);
    assert.equal(p.source, `ending-${id}.json`, `E${id}: source points at the frozen corpus`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(p.status), `E${id}: status is one of the three`);
    assert.notEqual(p.status, 'PLAYABLE', `E${id}: none of the 20..29 routes is a clean real-input walk; do not overclaim`);
    const f = frozen(id);
    assert.equal(p.corpusStatus, f.status === 'VERIFIED-STATIC' ? 'VERIFIED-STATIC' : 'NOT-DERIVED', `E${id}: corpusStatus tracks the frozen fixture`);
    if (f.status === 'NOT-DERIVED') {
      assert.equal(p.status, 'NOT-DERIVED', `E${id}: a NOT-DERIVED site stays NOT-DERIVED in the play script`);
      assert.deepEqual(p.steps, [], `E${id}: NOT-DERIVED carries no steps`);
      assert.equal(p.terminal, null, `E${id}: NOT-DERIVED carries no terminal`);
      continue;
    }
    assert.equal(p.status, 'GUARD-HELD', `E${id}: derived site but not real-input playable -> GUARD-HELD`);
    for (const step of p.steps) {
      assert.ok(step.at && step.act && step.target && step.evidence, `E${id}: every step carries at/act/target/evidence`);
    }
    for (const g of p.guards) {
      assert.ok(['item', 'keyword', 'switch', 'situ', 'timer'].includes(g.kind), `E${id}: guard kind`);
      assert.ok(g.id && g.satisfiedBy && g.evidence, `E${id}: guard carries id/satisfiedBy/evidence`);
    }
    assert.ok(p.terminal && ['quicksave', 'gameover', 'credits'].includes(p.terminal.presentation), `E${id}: terminal presentation`);
    assert.ok(Array.isArray(p.unresolved) && p.unresolved.length > 0, `E${id}: GUARD-HELD names what blocks it`);
  }
});

// ---- 22..25 NOT-DERIVED ---------------------------------------------------

test('E22/E23/E24/E25: NOT-DERIVED sites stand in dark scenes (161/88)', () => {
  assert.equal(play(22).status, 'NOT-DERIVED');
  for (const [id, scene] of [[22, 161], [23, 88], [24, 88], [25, 88]]) {
    assert.deepEqual(frozen(id).scenes, [scene], `E${id}: frozen marker names dark scene ${scene}`);
    assert.ok(!draining.has(scene), `E${id}: scene ${scene} stays dark (never reaches+drains)`);
    assert.match(play(id).unresolved.join(' '), /dark scene/, `E${id}: play script states the dark-scene blocker`);
  }
});

// ---- 20 / 21: scene 86, unconditional gate, NO producing dispatch ---------

for (const [id, cond, chunk, offset, raw] of [[20, 20, 2, 112, '6f14'], [21, 5, 1, 281, '6f15']]) {
  test(`E${id}: arrival cond ${cond} in scene 86 has no player producer (missing dispatch)`, () => {
    assertSite(id);
    assert.equal(frozen(id).gate.condChunk, cond, `E${id}: frozen gate is cond ${cond}`);
    assert.equal(frozen(id).site.funcChunk, chunk);
    assert.equal(frozen(id).site.byteOffset, offset);
    assert.equal(frozen(id).site.rawHex, raw);
    const rec = scenario.byScene.get(86);
    assert.equal(rec.header.mapFile, 68, `E${id}: scene 86 rides map 68`);
    assert.equal(tapConds(rec).size, 0, `E${id}: map 68 has zero tap surface (no door/zone/colAni resolves a cond)`);
    assert.ok(!tapConds(rec).has(cond), `E${id}: no placement tap dispatches cond ${cond}`);
    assert.deepEqual(op35Producers(rec, cond), [], `E${id}: no op35[${cond}] re-dispatch in scene 86`);
    const r = replayEnding(id, { satisfy: false, scenario });
    assert.deepEqual(r.titleReturn, { type: 'titleReturn', mapId: 86, due: true }, `E${id}: scene 86 entry terminates at op39 titleReturn`);
    if (id === 20) {
      assert.equal(r.status, 'ARRIVED', `E20: entry battle bar-0 chain arrives at F2@112 (${r.detail})`);
    } else {
      // On bar-0 entry drain, F0 -> F5 -> F7 -> BattleEnd(20) -> C20 -> F2 terminates
      // the GameFrame at ending 20's op39 ChangeFrame(1, 0) before C5 can run; prove
      // the C5 -> F1@281 terminal chain on a fresh boundary session instead of
      // erasing pendingRequest on the terminated session.
      assert.equal(r.status, 'ENTRY-TITLE-RETURN', `E21: bar-0 entry terminates at ending 20's op39 (${r.detail})`);
      const session = freshReplaySession(scenario);
      const log = freshLog();
      session.loadMap(86);
      session.funcQueue.length = 0;
      session.wait = null;
      assert.equal(session.dispatchEvent(2, 5), true, 'E21 boundary: C5 dispatches on live scene-86 session');
      assert.equal(drainSession(session, log).stopped, 'idle', 'E21 boundary: C5 -> F1 drains to idle');
      assert.equal(getSwitchEnd(session.profile, 21, ROP4_ENDING_LAYOUT), 1, 'E21 boundary: C5 -> F1 unlocks end-bit 21');
      assert.deepEqual(session.pendingRequest, { type: 'titleReturn', mapId: 86, due: true }, 'E21 boundary: F1 ends at op39 titleReturn');
    }
  });
}

// ---- 27: scene 112, op35[27] host conds 26/29 are themselves unproduced ---

test('E27: cond 27 is op35-only (nested chain), never a tap cell, and no player tap sweep reaches it', () => {
  assertSite(27);
  assert.equal(frozen(27).gate.condChunk, 27);
  assert.equal(frozen(27).guardClass, 'unconditional', 'E27: the blocker is dispatch reach, not a state guard');
  const rec = scenario.byScene.get(112);
  const t = tapConds(rec);
  assert.ok(!t.has(27), 'E27: cond 27 is not a tap cell (no direct finger producer)');
  const hosts = op35Producers(rec, 27);
  assert.ok(hosts.length > 0, 'E27: cond 27 is produced only via op35[27] re-dispatch');
  // Each op35[27] host func is reached through a cond that is itself not a tap
  // cell and not directly op35-reachable from the entry/tap surface -> the whole
  // chain is a nested op35 cascade (e.g. F10 op35[26] -> cond 26 -> F31 op35[27]),
  // never grounded in a plain tap. A full sweep of every real tap cell must
  // therefore unlock nothing.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(112);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E27: scene 112 loader-frame entry drains to idle');
  for (const evt of new Set([...t.values()].flat().map((c) => c.evtIdx))) {
    try { if (session.dispatchEvent(2, evt) === true) drainSession(session, log); } catch { /* busy park */ }
  }
  assert.equal(getSwitchEnd(session.profile, 27, ROP4_ENDING_LAYOUT), 0, 'E27: a full player-tap sweep of scene 112 unlocks no end-bit');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 27), 'E27: no op111[27] ending effect under player taps');
  const r = replayEnding(27, { satisfy: false, scenario });
  assert.equal(r.status, 'ARRIVED', `E27: the terminal chain does arrive on a facade cond-27 dispatch (${r.detail}) -> the blocker is the ungrounded op35 producer chain, not the run`);
});

// ---- 28: scene 113, cond 3 unproduced + door-into-113 guard has no writer --

test('E28: arrival cond 3 unproduced and the 112->113 door guard switch 876 has no op112 writer', () => {
  assertSite(28);
  assert.equal(frozen(28).gate.condChunk, 3);
  const rec = scenario.byScene.get(113);
  const t = tapConds(rec);
  assert.ok(!t.has(3), 'E28: cond 3 is not a tap cell');
  assert.deepEqual(op35Producers(rec, 3), [], 'E28: no op35[3] re-dispatch');
  assert.deepEqual(condRefs(rec, 3), [5, 6, 5], 'E28: cond 3 references the site func F5 (plus F6)');
  // the door into 113 is guarded by defaultSwTriple(108:3)=876; no op112 writes 876 anywhere.
  let writerFound = false;
  for (const [, scene] of scenario.byScene) if (op112Written(scene).has(876)) writerFound = true;
  assert.ok(!writerFound, 'E28: event switch 876 has no op112 producer corpus-wide');
  const r = replayEnding(28, { satisfy: false, scenario });
  assert.equal(r.status, 'ARRIVED', `E28: chain arrives on a facade dispatch (${r.detail}) -> blockers are the unproduced cond 3 and the 876 door guard`);
});

// ---- 26: scene 91, op35[30] arrival dispatchable but guard switches hold ---

test('E26: arrival is player-dispatchable via op35[30] but the 789/790/791 guard never latches on a fresh bank', () => {
  assertSite(26);
  assert.equal(frozen(26).gate.condChunk, 30);
  const rec = scenario.byScene.get(91);
  const t = tapConds(rec);
  assert.ok(!t.has(30), 'E26: cond 30 is not itself a tap cell');
  const hosts = op35Producers(rec, 30);
  assert.ok(hosts.length > 0, 'E26: cond 30 is produced via op35[30]');
  const hostFuncs = new Set(hosts.map((h) => h.func));
  const hostConds = rec.conditions.chunks.map((c) => c.id)
    .filter((cid) => { const refs = condRefs(rec, cid); return refs && refs.some((r) => hostFuncs.has(r)) && t.has(cid); });
  assert.ok(hostConds.length > 0, 'E26: an op35[30] host cond is a real tap cell (arrival is dispatchable by a finger tap)');
  // the guard: op112 writers of 789/790/791 exist in-scene but their arms do not
  // fire on a fresh bank -> the switches stay 0 and cond 30 routes the wrong func.
  const writers = op112Written(rec);
  for (const id of [789, 790, 791]) assert.ok(writers.has(id), `E26: op112 writes event switch ${id} somewhere in scene 91`);
  const unsatisfied = replayEnding(26, { satisfy: false, scenario });
  assert.equal(unsatisfied.status, 'WRONG-CHUNK', `E26: with no guard satisfaction the arrival routes the wrong func (${unsatisfied.detail})`);
  // and drive the whole thing with player verbs only (no bank writer): tap the
  // three writer conds then the arrival host; switches must stay 0, no ending.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(91);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E26: scene 91 loader-frame entry drains to idle');
  for (const evt of [12, 13, 14, 11]) {
    assert.equal(session.dispatchEvent(2, evt), true, `E26: tap verb dispatchEvent(2,${evt}) fires`);
    assert.equal(drainSession(session, log).stopped, 'idle', `E26: after tap evt ${evt} the drain settles`);
  }
  for (const id of [789, 790, 791]) assert.equal(getSwitchEvent(session.game, id), 0, `E26: tap sweep left event switch ${id} at 0 (writer arms do not fire on a fresh bank)`);
  assert.equal(getSwitchEnd(session.profile, 26, ROP4_ENDING_LAYOUT), 0, 'E26: no profile end-bit -> route is GUARD-HELD, not player-walkable');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 26), 'E26: no op111[26] ending effect under player verbs');
});

// ---- 29: scene 132, real tap cell but item-use + switch 987 hold the gate --

test('E29: arrival cond 11 is a real tap cell but useItemEq[97] + switch 987 hold the gate (routes F17)', () => {
  assertSite(29);
  assert.equal(frozen(29).gate.condChunk, 11);
  const rec = scenario.byScene.get(132);
  const t = tapConds(rec);
  assert.ok(t.has(11), 'E29: cond 11 has a genuine tap cell (the arrival is player-dispatchable)');
  assert.ok(t.get(11).some((c) => c.kind === 'zone' && c.x === 79 && c.y === 91), 'E29: zone cell @(79,91) resolves to evt 11');
  assert.ok(t.get(11).some((c) => c.kind === 'colAni' && c.x === 98 && c.y === 100), 'E29: colAni cell @(98,100) resolves to evt 11');
  // the gate preds
  const gate = frozen(29).steps.find((s) => s.dispatch !== undefined).gate.map((g) => g.name);
  assert.deepEqual(gate, ['useItemEq', 'defaultSwTriple'], 'E29: gate is item-use + event switch');
  // item 97 is granted in-scene (op48) and switch 987 has op112 writers (behind un-fired arms)
  const op48 = opSites(rec, 48).filter((x) => x.operands[0] === 97);
  assert.ok(op48.length > 0, 'E29: item 97 granted by op48 SetItemScript in scene 132');
  assert.ok(op112Written(rec).has(987), 'E29: op112 writes event switch 987 in scene 132');
  const unsatisfied = replayEnding(29, { satisfy: false, scenario });
  assert.equal(unsatisfied.status, 'WRONG-CHUNK', `E29: fresh-bank tap of the real cell routes the wrong func (${unsatisfied.detail})`);
  // drive the arrival with player verbs only: tapping evt 11 on a fresh bank must
  // queue F17, not the site F22, and unlock nothing.
  const session = freshReplaySession(scenario);
  const log = freshLog();
  session.loadMap(132);
  assert.equal(drainSession(session, log).stopped, 'idle', 'E29: scene 132 loader-frame entry drains to idle');
  assert.equal(session.dispatchEvent(2, 11), true, 'E29: tap verb dispatchEvent(2,11) fires (real producing cell)');
  assert.ok(session.funcQueue.map((e) => e.id).includes(17), 'E29: unsatisfied arrival queues F17 (gate arm), not the site F22');
  assert.ok(!session.funcQueue.map((e) => e.id).includes(22), 'E29: the site F22 is not reachable while the gate holds');
  drainSession(session, log);
  assert.equal(getSwitchEnd(session.profile, 29, ROP4_ENDING_LAYOUT), 0, 'E29: no profile end-bit under player verbs -> GUARD-HELD');
  assert.ok(!session.effects.some((e) => e.type === 'ending' && e.endingId === 29), 'E29: no op111[29] ending effect under player verbs');
});

// ---- cross-check: E20/21/27/28 sit in a scene whose entry rides a guarded door
test('E3 entry legs: the scene-86/112/113/132 in-doors are cursorTypeEq[1]-guarded (item cursor)', () => {
  const graph = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json')));
  const doorGuard = (target) => graph.edges.filter((e) => e.target === target && e.guarded);
  // scene 86 entered from 85 (door1/colAni2 evt 9) guarded cursorTypeEq(1)
  assert.ok(doorGuard(86).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E20/E21: in-door into 86 guarded by item-use cursor');
  assert.ok(doorGuard(112).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E27: in-door into 112 guarded by item-use cursor');
  assert.ok(doorGuard(132).every((e) => e.guards.some((g) => g.name === 'cursorTypeEq')), 'E29: in-door into 132 guarded by item-use cursor');
  // scene 113 in-door (from 112) additionally guarded by defaultSwTriple(108:3)
  assert.ok(doorGuard(113).some((e) => e.guards.some((g) => g.name === 'defaultSwTriple')), 'E28: in-door into 113 carries a switch guard');
});
});

// --- tests/rop4-play-routes-E4.test.js ---
await __suiteDescribe("rop4-play-routes-E4", async () => {
/** RoP4 pack-4 endings 30..39 — real-input drive scripts proven on the pack VM (job rop4-play-routes-E4).
 *
 *  Node-only (no browser, no shared registries). Per ending:
 *   - the frozen op111 site re-found bytes-in-chunk (derive.mjs method),
 *   - the arrival leg driven through PLAYER-FACING verbs only on a fresh
 *     RoP4GameSession built the way _replay.mjs builds it (loadMap ONLY at
 *     the documented bank-entry boundary; then dispatchEvent(2|255) hot-spot
 *     verb, resolveQte product verdict, respondSelect, dismissItemPopup,
 *     resolveGameOver/resolveCredits host releases, advanceDialogue, tick —
 *     NEVER a bank writer, NEVER applySatisfiers),
 *   - where the gate cond has no port dispatcher, the gate dispatch is a
 *     NAMED stand-in (test name + detail say so; the ending is GUARD-HELD in
 *     tests/fixtures/rop4-routes/play/ending-N.json, never PLAYABLE),
 *   - the component seal: from the title boot set {0,48(purchased),163} the
 *     player-dispatchable closure never reaches any E4 host bank/scene.
 *
 *  Report: .analysis/rop4/audit/E4-routes.md. Frozen corpus read, never edited.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const PLAY = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes', 'play');
const scenario = loadReplayScenario();
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'maps.json'), 'utf8'));
const byMapFile = new Map(mapsJson.maps.map((e) => [e.assetId, e.map]));

const s16 = (lo, hi) => (lo & 0xff) | ((hi & 0xff) << 8);
const hexb = (h) => Uint8Array.from(Buffer.from(h, 'hex'));
const ENDINGS = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39];

/** Player-facing pump: releases waits through their host seams; never answers
 *  select/route/qte/minigame (those are the SCRIPT's steps, asserted per case). */
function pumpToIdle(s, log, opts = {}) {
  let guard = 0;
  for (;;) {
    if (s.error) throw new Error(`${log.label ?? ''} VM halt at wait=${s.wait}: ${s.error.message}`);
    const idle = s.wait === null && s.funcQueue.length === 0 && s.rop4PendingGoto == null && s.pendingMapId == null;
    if (idle) return;
    guard += 1;
    assert.ok(guard <= 200000, `${log.label ?? ''} pump budget exceeded (wait=${s.wait})`);
    switch (s.wait) {
      case 'dialogue':
        s.advanceDialogue();
        log.dialogues += 1;
        break;
      case 'itemPopup':
        s.dismissItemPopup();
        log.itemPopups += 1;
        break;
      case 'showTitle':
        s.advanceShowTitle();
        log.showTitles += 1;
        break;
      case 'gameover':
        if (!opts.holdGameover) {
          s.resolveGameOver(); // FreeGameOver @0x809a0 (+0x141:=0xFF @0x809b8) — boot/app host seam
          log.gameovers += 1;
        }
        break;
      case 'credits':
        if (!opts.holdCredits) {
          s.resolveCredits(); // Draw-side FreeStaff @0x7ff90 (+0x77c:=0 @0x7ffbc) — render host seam
          log.credits += 1;
        }
        break;
      case 'qte':
        if (opts.qteVerdict !== undefined) {
          s.resolveQte(opts.qteVerdict); // product verdict lane (rop4FeedVerdict -> resolveQte)
          log.qtes.push(opts.qteVerdict);
          if (opts.qteOnce !== false) opts.qteVerdict = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected QTE park (no scripted verdict)`);
        }
        break;
      case 'select':
        if (opts.selectAnswer !== undefined) {
          s.respondSelect(opts.selectAnswer); // SetSelectOkKey @0x85990 commit+release (host tap seam)
          log.selects.push(opts.selectAnswer);
          opts.selectAnswer = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected select park (no scripted answer)`);
        }
        break;
      case 'route':
        if (opts.routeAnswer !== undefined) {
          s.respondRoute(opts.routeAnswer); // DrawPostRouteSelect @0x82140 commit -> CheckAndDoEvent(255,dst)
          log.routes.push(opts.routeAnswer);
          opts.routeAnswer = undefined;
        } else {
          throw new Error(`${log.label ?? ''} unexpected route park (no scripted answer)`);
        }
        break;
      default:
        s.tick(opts.clockMs ?? null); // delay/yield/tone/cutin/camera/battleCheck parks + op35/op45 tails
        if (opts.clockMs != null) opts.clockMs += 25; // the 25 ms pump lane (H5 rop4SurfaceTick)
        log.ticks += 1;
        break;
    }
  }
}

function freshLog(label) {
  return { label, dialogues: 0, itemPopups: 0, showTitles: 0, gameovers: 0, credits: 0, qtes: [], selects: [], routes: [], ticks: 0 };
}

function assertUnlock(s, N, log, detail) {
  const fx = s.effects.filter((e) => e.type === 'ending' && e.endingId === N);
  const bit = getSwitchEnd(s.profile, N, ROP4_ENDING_LAYOUT);
  assert.equal(fx.length, 1, `ending ${N}: exactly one ending effect with id ${N} (${JSON.stringify(log)}) ${detail ?? ''}`);
  assert.equal(bit, 1, `ending ${N}: profile end-bit set via SetSwitchEnd @0x92f7c path (got ${bit})`);
  return { fx: fx[0], bit };
}

function siteOf(N) {
  const route = loadRoute(N);
  assert.equal(route.status, 'VERIFIED-STATIC', `frozen fixture ${N} must stay VERIFIED-STATIC`);
  const { site } = route;
  const rec = site.bank === 'scene' ? scenario.byScene.get(site.scene) : scenario.bySystem.get(site.asset);
  assert.ok(rec, `ending ${N}: host bank ${site.bank}:${site.bank === 'scene' ? site.scene : site.asset} present`);
  const chunk = rec.functions.chunks.find((c) => c.id === site.funcChunk);
  assert.ok(chunk, `ending ${N}: F${site.funcChunk} present`);
  assert.equal(chunk.hex.slice(site.byteOffset * 2, site.byteOffset * 2 + 4), site.rawHex, `ending ${N}: raw bytes at the site`);
  const ins = decodeRoP4Function(chunk.hex, { mapId: rec.id, chunkId: chunk.id });
  const hit = ins.find((i) => i.offset === site.byteOffset);
  assert.ok(hit && hit.opcode === 111 && hit.operands[0] === N, `ending ${N}: op111[${N}] decoded bytes-in-chunk at F${site.funcChunk}@${site.byteOffset}`);
  return { route, site, rec, ins };
}

function placementEvts(mapFile) {
  const d = byMapFile.get(mapFile);
  if (!d) return null;
  return new Set([...doorsOf(d), ...zonesOf(d)].map((x) => x.evtIdx).filter((e) => Number.isInteger(e) && e >= 0));
}

function armFuncs(rec, cid) {
  const cc = rec.conditions.chunks.find((c) => c.id === cid);
  if (!cc) return [];
  let nodes;
  try {
    nodes = parseRoP4ConditionChunk(hexb(cc.hex), rec.functions.chunks.length, { mapId: rec.id, chunkId: cid }, ROP4_GEOMETRY);
  } catch {
    return [];
  }
  const out = [];
  const walk = (l, preds) => {
    for (const n of l) {
      if (n.kind === 'func') out.push({ preds: preds.slice(), f: n.id });
      else if (n.kind === 'cond') preds.push(n.code);
      else if (n.kind === 'branch') for (const b of n.branches) walk(b, preds.slice());
    }
  };
  walk(nodes, []);
  return out;
}

// ---- seal fixpoint helpers -------------------------------------------------

/** Pred classes closed for the seal (never assume): 5 endBit (fresh profile),
 *  8 checkParamValue (save record +0x13B1 only), 4/9 context bytes (NO in-port
 *  writer located), 15 hardFalse. Everything else generous-OPEN (cond 0 =
 *  purchased boot, 3/10/11/1/2/6/7/14/18 = walk-satisfiable classes). */
const SEAL_CLOSED = new Set([4, 5, 8, 9, 15]);
function armOpen(preds) {
  return preds.every((code) => !SEAL_CLOSED.has(code));
}

function funcNavs(rec, fid) {
  const chunk = rec.functions.chunks.find((c) => c.id === fid);
  if (!chunk) return { targets: [], events: [] };
  let ins;
  try {
    ins = decodeRoP4Function(chunk.hex, { mapId: rec.id, chunkId: fid });
  } catch {
    return { targets: [], events: [] };
  }
  const targets = [];
  const events = [];
  for (const i of ins) {
    if (i.opcode === 80) targets.push(s16(i.operands[0], i.operands[1] ?? 0));
    else if (i.opcode === 35) {
      const e = i.operands[0] & 0xff;
      if (e !== 0xff) events.push(e);
    } else if (i.opcode === 38) {
      events.push(i.operands[4] & 0xff, i.operands[5] & 0xff);
    } else if (i.opcode === 34) {
      events.push(i.operands[2] & 0xff, i.operands[3] & 0xff);
    } else if (i.opcode === 41) {
      const row = ROP4_ROUTE_TABLE[i.operands[0] & 0xff];
      if (row) events.push(...row.dsts);
    } else if (i.opcode === 44) {
      if (s16(i.operands[0], i.operands[1] ?? 0) > 0) events.push(3); // zero handoff id (@0x92854 CheckAndDoEvent(-1,3))
    } else if (i.opcode === 46) {
      events.push(i.operands[2] & 0xff); // programmed expiry event (corpus: 3 at every site)
    }
  }
  return { targets, events: [...new Set(events)].filter((e) => e !== 0xff) };
}

// ---- cases ----------------------------------------------------------------

test('E4 sites 30..39: every frozen op111 site re-found bytes-in-chunk (derive method)', () => {
  for (const N of ENDINGS) siteOf(N);
});

test('E4 fixtures: play/ scripts for 30..39 are well-formed and site-consistent', () => {
  for (const N of ENDINGS) {
    const raw = fs.readFileSync(path.join(PLAY, `ending-${N}.json`), 'utf8');
    assert.ok(!raw.includes('\ufffd'), `ending-${N}.json must be mojibake-free`);
    const j = JSON.parse(raw);
    assert.equal(j.ending, N);
    assert.equal(j.source, `ending-${N}.json`);
    assert.ok(['PLAYABLE', 'GUARD-HELD', 'NOT-DERIVED'].includes(j.status), `ending ${N}: honest status, got ${j.status}`);
    assert.equal(j.corpusStatus, 'VERIFIED-STATIC');
    assert.ok(Array.isArray(j.steps) && j.steps.length > 0, `ending ${N}: steps present`);
    assert.ok(j.steps.every((s) => ['title', 'scene', 'wait', 'bank'].some((k) => String(s.at).startsWith(k))), `ending ${N}: every step names its at`);
    assert.ok(Array.isArray(j.guards) && j.guards.every((g) => g.kind && g.id && g.satisfiedBy), `ending ${N}: guards carry kind+id+satisfiedBy`);
    assert.ok(j.terminal && j.terminal.site && ['quicksave', 'gameover', 'credits'].includes(j.terminal.presentation) && j.terminal.returnBy === 'state', `ending ${N}: terminal shape`);
    const { site } = siteOf(N);
    assert.deepEqual(j.terminal.site, site, `ending ${N}: terminal.site equals the frozen site`);
    assert.ok(j.steps.some((s) => JSON.stringify(s.expect).includes(`"ending": ${N}`) || JSON.stringify(s.expect).includes(String(N))), `ending ${N}: a step expects the unlock`);
  }
});

test('E4 title funnel: free newgame lands 163; the purchased cash-seam lands 48 then 163', () => {
  // Free boot (shipped port state): the NEW GAME button's loader-frame entry is the ONLY loadMap.
  const free = freshReplaySession(scenario);
  const lfree = freshLog('free');
  free.loadMap(0); // title NewLoad slot handoff (GameFrame start): the loader-frame entry
  pumpToIdle(free, lfree);
  assert.equal(free.mapId, 163, 'free boot: scene 0 default arm F0 -> op80[163] (titleflow evalScene0Entry)');
  assert.deepEqual(free.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId), [0, 163], 'free boot map chain');

  // Purchased boot: buyItems[1] models the cash-file restore (FS_LoadCashData @0x8e6c4
  // strb [gd+0x1847] @0x8e7a4) — an INSTALL transaction, not an in-run bank write
  // (Network_SetBuyComp @0xb7e60 / Network_SuccessRedeem @0xb7a34 / cash file — buygate.md §3b).
  const buy = freshReplaySession(scenario);
  buy.game.buyItems[1] = 1;
  const lbuy = freshLog('purchased');
  buy.loadMap(0);
  pumpToIdle(buy, lbuy);
  assert.equal(buy.mapId, 163, 'purchased boot: 0 -> 48 (F1 arm, cond-0 @0x8bbc4 slot 2), then 48 takes its DEFAULT arm F0 -> op80[163] (fresh profile closes the endBit arms)');
  assert.deepEqual(buy.effects.filter((e) => e.type === 'mapEnter').map((e) => e.mapId), [0, 48, 163], 'purchased boot map chain visits 48');
});

test('E4 hub seal (roots method on C5/C7): scene 48 cannot dispatch its gallery arms', () => {
  const rec = scenario.byScene.get(48);
  const rows = placementEvts(rec.header.mapFile);
  assert.ok(rows && rows.size === 0, 'scene 48 mapFile 26 (shared by 0 and 349): ZERO door/zone rows (df26_0 exact-EOF, roots.md §1) — no tap reaches C4/C5/C7');
  const dyn = [];
  for (const ch of rec.functions.chunks) {
    const nav = funcNavs(rec, ch.id);
    for (const e of nav.events) dyn.push(e);
    for (const t of nav.targets) if (t === 177 || t === 287) dyn.push(`target${t}@F${ch.id}`);
  }
  assert.ok(!dyn.includes(4) && !dyn.includes(5) && !dyn.includes(7), 'no op35/op41/op38/op34/timer site on 48 dispatches events 4/5/7 (only F6 op35[1], F7 op35[2])');
  // The entry arms themselves: fresh profile closes cond 5, so the F1->459 hop is unreachable
  // on a first run; the default arm navigates 163 (proven by the funnel case above).
  const c0 = armFuncs(rec, 0);
  assert.ok(c0.some((a) => a.preds.includes(5) && a.f === 1), 'C0 carries the endBit(36)+buy arm -> F1 -> op80 v287 (the ONLY corpus source into bank 459)');
});

test('E4 component seal: the player-dispatchable closure from {0,48,163} reaches NO E4 host', () => {
  const banks = new Map();
  for (const [id, rec] of scenario.byScene) banks.set(`S${id}`, rec);
  for (const [asset, rec] of scenario.bySystem) banks.set(`Y${asset}`, rec);
  const seen = new Set(['S0', 'S48', 'S163']);
  const queue = [...seen];
  while (queue.length) {
    const key = queue.shift();
    const rec = banks.get(key);
    if (!rec) continue;
    const open = new Set([0]); // entry dispatch on arrival
    const mf = rec.header?.mapFile; // generous: every bank's A-band rows count as tappable
    const rows = mf != null ? placementEvts(mf) : null;
    if (rows) for (const e of rows) open.add(e);
    const queuedFuncs = new Set();
    const condQueue = [...open];
    while (condQueue.length) {
      const cid = condQueue.shift();
      for (const arm of armFuncs(rec, cid)) {
        if (!armOpen(arm.preds) || queuedFuncs.has(arm.f)) continue;
        queuedFuncs.add(arm.f);
        const nav = funcNavs(rec, arm.f);
        for (const e of nav.events) if (!condQueue.includes(e) && !open.has(e)) { open.add(e); condQueue.push(e); }
        for (const t of nav.targets) {
          const next = t >= 172 && t <= 310 ? `Y${t + 172}` : `S${t}`;
          if (!seen.has(next)) { seen.add(next); queue.push(next); }
        }
      }
    }
  }
  const hosts = ['S89', 'S90', 'S91', 'S97', 'S102', 'S113', 'S125', 'S127', 'S138', 'S147', 'S150', 'S151', 'S152', 'S153', 'S154', 'Y349', 'Y350', 'Y372', 'Y373', 'Y377', 'Y380', 'Y381', 'Y383', 'Y455', 'Y456', 'Y459', 'Y461'];
  const leaked = hosts.filter((h) => seen.has(h));
  assert.deepEqual(leaked, [], `no E4 host is player-reachable from the title (G-HUB: the scene-48 C5 walk into 349 has no supplier; cond5/8/4/9 closed, everything else generous; closure size ${seen.size})`);
  // Positive control: the SAME fixpoint standing the player INSIDE the hub (the
  // blocked G-HUB entry) opens the corridor — 349 -> 90/91 rooms and the
  // 380/381/350 route toward ending 32.
  const fromHub = seen.size; // (closure already includes the free half)
  const reachFrom = (boot) => {
    const s2 = new Set(boot);
    const q2 = [...boot];
    while (q2.length) {
      const key = q2.shift();
      const rec = banks.get(key);
      if (!rec) continue;
      const open = new Set([0]);
      const mf = rec.header?.mapFile;
      const rows = mf != null ? placementEvts(mf) : null;
      if (rows) for (const e of rows) open.add(e);
      // generous dynamic: also allow the bare C1..C8 on a hub reached by the boundary
      for (let c = 1; c <= 8; c += 1) if (rec.conditions.chunks.find((x) => x.id === c)) open.add(c);
      const cq = [...open];
      const done = new Set();
      while (cq.length) {
        const cid = cq.shift();
        for (const arm of armFuncs(rec, cid)) {
          if (!armOpen(arm.preds) || done.has(arm.f)) continue;
          done.add(arm.f);
          const nav = funcNavs(rec, arm.f);
          for (const e of nav.events) if (!cq.includes(e) && !open.has(e)) { open.add(e); cq.push(e); }
          for (const t of nav.targets) {
            const next = t >= 172 && t <= 310 ? `Y${t + 172}` : `S${t}`;
            if (!s2.has(next)) { s2.add(next); q2.push(next); }
          }
        }
      }
    }
    return s2;
  };
  const hub = reachFrom(['Y349']);
  for (const h of ['S90', 'S91', 'Y380', 'Y381', 'Y350', 'S150', 'S154']) {
    assert.ok(hub.has(h), `control: standing on 349 (the blocked G-HUB boundary) opens ${h}`);
  }
  assert.ok(hub.size > fromHub, 'control: the hub boundary reaches strictly more than the sealed boot');
});

test('E4 gate cond rows: 150/C29, 154/C3, 372/C3, 373/C20, 383/C5 carry NO placement hotspot (corpus corrections)', () => {
  const checks = [
    [30, 'S', 150, 115, 29],
    [31, 'S', 154, 132, 3],
    [33, 'Y', 372, 155, 3],
    [34, 'Y', 373, 156, 20],
    [39, 'Y', 383, 171, 5],
  ];
  for (const [N, kind, bankId, mapFile, gate] of checks) {
    const rows = placementEvts(mapFile);
    assert.ok(rows, `map ${mapFile} staged`);
    assert.ok(!rows.has(gate), `ending ${N}: gate cond ${gate} on ${kind}${bankId} has NO door/zone row (df${mapFile}_0 evts {${[...rows].sort((a, b) => a - b).join(',')}}) — the frozen 'tap'/'system-chain' arrival is a verdict/timer/pager dispatch or a facade, never a hot-spot tap`);
  }
  // ending 39 census: all 45 gallery banks carry zero rows.
  let empty = 0;
  for (let a = 383; a <= 427; a += 1) {
    const rec = scenario.bySystem.get(a);
    if (!rec) continue;
    const rows = placementEvts(rec.header.mapFile);
    if (rows && rows.size === 0) empty += 1;
  }
  assert.equal(empty, 45, 'every gallery bank 383..427 is placement-empty (df-map A-band census)');
});

test('E4 dead gallery doors: items 174..177 have zero op48/op49 granters corpus-wide', () => {
  const hits = [];
  const scan = (rec, label) => {
    for (const ch of rec.functions.chunks) {
      let ins;
      try {
        ins = decodeRoP4Function(ch.hex, { mapId: rec.id, chunkId: ch.id });
      } catch {
        continue;
      }
      for (const i of ins) {
        if ((i.opcode === 48 || i.opcode === 49) && [174, 175, 176, 177].includes(i.operands[0])) hits.push(`${label}:F${ch.id}@${i.offset}`);
      }
    }
  };
  for (const [k, r] of scenario.byScene) scan(r, `S${k}`);
  for (const [k, r] of scenario.bySystem) scan(r, `Y${k}`);
  assert.deepEqual(hits, [], 'items 174..177 (the scene-91 gallery-door arms toward banks 383/460/462/463) have no granter anywhere (pack-3 item-64 class; gate-satisfiable.md §3 re-confirmed)');
});

// ---- arrival legs, player verbs after the documented bank-entry boundary ----

test('E30 arrival leg (scene 150, boundary loadMap 150): entry-QTE LOSE -> C29 -> F31 -> gameover -> op111[30]', () => {
  siteOf(30);
  const s = freshReplaySession(scenario);
  s.loadMap(150); // boundary: the 147-door / 349-route arrival the corridor drives live
  const log = freshLog('E30');
  pumpToIdle(s, log, { qteVerdict: false, qteOnce: true }); // LOSE the entry QTE (op38 F0@97 db=29)
  assert.ok(log.qtes.length >= 1, 'the entry QTE verdict was the real-input step');
  assert.ok(log.gameovers >= 1, 'op26 @127 gameover hold released through the FreeGameOver @0x809a0 host seam');
  assert.equal(s.mapId, 150, 'arrival stays on 150 (F31 drains in place)');
  assertUnlock(s, 30, log, '(F31@128 site, profile bit 1)');
});

test('E30 alternate run shape: all-WIN ladder leaves 150 toward 151 (ending 31 leg, no unlock)', () => {
  siteOf(30);
  const s = freshReplaySession(scenario);
  s.loadMap(150);
  const log = freshLog('E30-ladder');
  // win each QTE as it parks: the ladder F0->C25->F27->C26->F28->C27->F29->C28->F30->v151
  pumpToIdle(s, log, { qteVerdict: true, qteOnce: false });
  assert.equal(s.mapId, 151, 'the WIN x4 corridor navigates 150 -> 151 (C28 -> F30 op80[151]@69)');
  assert.equal(s.effects.filter((e) => e.type === 'ending' && e.endingId === 30).length, 0, 'the WIN leg must NOT unlock 30 (choice-dependent wall, route-choice.md B2)');
  assert.equal(log.qtes.length, 4, 'four QTE verdicts armed and won (F0@97, F27@100, F28@82, F29@64)');
});

test('E31 arrival leg (scene 154, boundary loadMap 154): chapter-clock zero handoff -> evt 3 -> F2 -> gameover -> op111[31]', () => {
  siteOf(31);
  const s = freshReplaySession(scenario);
  s.loadMap(154);
  const log = freshLog('E31');
  pumpToIdle(s, log, { clockMs: 1000 }); // entry F0 arms op44[180,0,1]@235 from the injected clock
  assert.equal(s.game.insTimer4.runFlag, 1, 'the 154 chapter clock armed (180 s, show=1)');
  const t0 = s.game.insTimer4;
  // the player stands still: the host pump keeps ticking with a future clock (rop4SurfaceTick lane)
  const clk = t0.baseMs + t0.accMs + 1000; // 181 s after the arm stamp
  s.tick(clk); // DrawTimer @0x92214 frame with remaining <= 0 -> @0x92854 handoff
  log.clockJump = clk - (t0.baseMs + t0.accMs);
  pumpToIdle(s, log, { clockMs: clk });
  const expiry = s.effects.filter((e) => e.type === 'timerExpiry');
  assert.ok(expiry.length >= 1, 'the @0x92854 zero handoff fired (TimerGameOver @0x921d8 -> CheckAndDoEvent(-1, 3))');
  assert.ok(log.gameovers >= 1, 'F2 op26@106 gameover hold released (FreeGameOver @0x809a0)');
  assert.equal(s.mapId, 154, 'arrival stays on 154');
  assertUnlock(s, 31, log, '(F2@107 site, profile bit 1)');
});

test('E32 arrival leg (bank 350, boundary loadMap 350): entry select ANSWER ROW 1 -> op35[24] -> C24 -> F25 -> gameover -> op111[32]', () => {
  siteOf(32);
  const s = freshReplaySession(scenario);
  s.loadMap(350);
  const log = freshLog('E32');
  // run the entry to the select park (no auto-answer)
  for (let guard = 0; guard < 200000; guard += 1) {
    if (s.wait === 'select' || (s.wait === null && s.funcQueue.length === 0 && s.rop4PendingGoto == null && s.pendingMapId == null)) break;
    if (s.error) throw new Error(`E32 entry halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'itemPopup') s.dismissItemPopup();
    else if (s.wait === 'showTitle') s.advanceShowTitle();
    else s.tick();
  }
  assert.equal(s.wait, 'select', 'the 350 entry op107[10,1,26,27,28,31] parked the choice box (SetSelect @0x874e4)');
  assert.equal(s.select.groupBase, 31, 'select group base = 31 (the frozen gate names switch 31 row 1)');
  assert.equal(s.select.options.length, 2, 'op107 = 2 bars (SetSelMenu @0xab6d4 sb=2)');
  s.respondSelect(1); // the REAL answer latches (31<<2)+1 = 125 via commitSelect4 (@0x85990/@0x90a04)
  pumpToIdle(s, log, {});
  assert.ok(log.gameovers >= 1, 'F25 op26@177 gameover hold released');
  assert.equal(s.mapId, 350, 'arrival stays on bank 350');
  assertUnlock(s, 32, log, '(F25@178 site — the gate taken by the player answer, no setSwitchSelect4 facade)');
});

test('E32 negative control: row 0 answers into F24 (sets situ 11) and does NOT unlock 32', () => {
  const s = freshReplaySession(scenario);
  s.loadMap(350);
  for (let guard = 0; guard < 200000; guard += 1) {
    if (s.wait === 'select') break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'itemPopup') s.dismissItemPopup();
    else s.tick();
  }
  s.respondSelect(0);
  const log = freshLog('E32-row0');
  pumpToIdle(s, log);
  assert.equal(s.effects.filter((e) => e.type === 'ending' && e.endingId === 32).length, 0, 'row 0 is the sibling leg (F24 -> op119[11,1] situ + v-179 walk-forward), never the site');
  assert.equal(getSwitchSitu4(s.game, 11), 1, 'F24 set the situ-11 flag that arms 350 C12 -> F9 -> v179 (the tail toward endings 33/34)');
});

test('E33 arrival leg (bank 372, boundary loadMap 372): DOCUMENTED evt-3 stand-in -> F7 -> gameover -> op111[33]', () => {
  siteOf(33);
  const s = freshReplaySession(scenario);
  s.loadMap(372);
  const log = freshLog('E33');
  pumpToIdle(s, log);
  // Stand-in, named: the gate evt 3's only native supplier class is the chapter-clock
  // zero handoff (CheckAndDoEvent(-1, 3) @0x92854 — proven live in the E31 case); its
  // arm sites (Y358 F10@128, Y373 F51/F52) sit behind conds this pass could not dispatch.
  assert.equal(s.dispatchEvent(255, 3), true, 'the 372 gate chunk dispatched F7 (gate BARE — holds vacuously per the frozen fixture)');
  pumpToIdle(s, log);
  assert.ok(log.gameovers >= 1, 'F7 op26@35 gameover hold released');
  assert.equal(s.mapId, 372, 'arrival stays on bank 372');
  assertUnlock(s, 33, log, '(F7@36 site; ending 33 stays GUARD-HELD — see play/ending-33.json G-EVT3)');
});

test('E34 arrival leg (bank 373, boundary loadMap 373): DOCUMENTED evt-20 stand-in -> F54 -> gameover -> op111[34]', () => {
  siteOf(34);
  const s = freshReplaySession(scenario);
  s.loadMap(373);
  const log = freshLog('E34');
  pumpToIdle(s, log);
  // Stand-in, named: evt 20's only suppliers are the op38@F18/F20 LOSE legs, and those
  // launchers sit behind contextByteEq(5) (cond 9 — no located writer) + event switch
  // 1203 behind an ungranted item arm. The dynamic trigger 255 is the verdict class
  // (CheckAndDoEvent @0x88eb8 same-bank); the site run below is the real chain.
  assert.equal(s.dispatchEvent(255, 20), true, 'the 373 gate chunk dispatched F54');
  pumpToIdle(s, log);
  assert.ok(log.gameovers >= 1, 'F54 op26@88 gameover hold released');
  assert.equal(s.mapId, 373, 'arrival stays on bank 373');
  assertUnlock(s, 34, log, '(F54@89 site; GUARD-HELD — G-CTX5, see play/ending-34.json)');
});

test('E35 arrival leg (bank 455, boundary loadMap 455): entry -> F0 credits -> resolveCredits -> op111[35]', () => {
  siteOf(35);
  const s = freshReplaySession(scenario);
  s.loadMap(455);
  const log = freshLog('E35');
  pumpToIdle(s, log);
  assert.ok(log.credits >= 1, 'op43 @180 LoadStaff @0x83630 rolled; the Draw-side FreeStaff @0x7ff90 release (resolveCredits) is the render host seam');
  assert.equal(s.mapId, 455, 'arrival stays on bank 455');
  assertUnlock(s, 35, log, '(F0@213 site, after the roll — the route-choice ENTRY-THROW pin is an H1-era fact, closed by the op43/resolveCredits landing)');
});

test('E36 arrival leg (bank 456, boundary loadMap 456): entry -> credits -> op35[1] -> C1 -> F1 -> op111[36]', () => {
  siteOf(36);
  const s = freshReplaySession(scenario);
  s.loadMap(456);
  const log = freshLog('E36');
  pumpToIdle(s, log);
  assert.ok(log.credits >= 1, 'the F0 credits roll released through resolveCredits (host seam)');
  assert.equal(s.mapId, 456, 'arrival stays on bank 456');
  assertUnlock(s, 36, log, '(F1@22 site via the in-run op35[1]@716 handoff — no bank write anywhere)');
});

test('E37 arrival leg (bank 459, boundary loadMap 459): entry -> dialogues -> op35[1] -> C1 -> F1 -> op111[37]', () => {
  siteOf(37);
  const s = freshReplaySession(scenario);
  s.loadMap(459);
  const log = freshLog('E37');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 459, 'arrival stays on bank 459');
  assertUnlock(s, 37, log, '(F1@10 site; the walk-in is the scene-48 endBit36+purchase arm — GUARD-HELD ordering on ending 36, buygate.md §6)');
});

test('E38 arrival leg (bank 461, boundary loadMap 461): entry -> F0 -> op35[1] -> C1 -> F2 -> op111[38]', () => {
  siteOf(38);
  const s = freshReplaySession(scenario);
  s.loadMap(461);
  const log = freshLog('E38');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 461, 'arrival stays on bank 461');
  assertUnlock(s, 38, log, '(F2@10 site; walk-in behind the dead item-174 gallery door, see the granters case)');
});

test('E39 arrival leg (bank 383, boundary loadMap 383): DOCUMENTED evt-5 stand-in -> F5 -> op111[39]', () => {
  siteOf(39);
  const s = freshReplaySession(scenario);
  s.loadMap(383);
  const log = freshLog('E39');
  pumpToIdle(s, log);
  assert.equal(getSwitchSitu4(s.game, 47), 1, 'the entry F0 set situ switch 47 (op119[47,1]@55, SetSwitchSitu @0x93620) — the bank armed its own pager flag');
  // Stand-in, named: evt 5's only in-bank supplier is the F3 op35[5] tail and F3 needs
  // C3 dispatched; gallery banks 383..427 carry ZERO placement rows (census case).
  assert.equal(s.dispatchEvent(255, 5), true, 'the 383 gate chunk dispatched F5');
  pumpToIdle(s, log);
  assert.equal(s.mapId, 383, 'arrival stays on bank 383 (one-op site run)');
  assertUnlock(s, 39, log, '(F5@10 site of 45 twins; GUARD-HELD — G-ITEM-175 + G-EVT5-383)');
});
});

// --- tests/rop4-routes.test.js ---
await __suiteDescribe("rop4-routes", async () => {
/** RoP4 route corpus locks — static derivation discipline (no browser, no VM).
 *
 * Guards the thing RoP2 paid for three times: a recorded fixture is not a
 * proof, an oracle that imports the VM proves the VM against itself, and a
 * test that swallows its own failure is invisible coverage. Every assertion
 * below re-derives from the scenario bytes or fails loudly.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-routes');
const read = (p) => fs.readFileSync(p, 'utf8');

/** Measured op111 site census (124 sites, locked by rop4-endings.test.js). */
const EXPECTED_COUNTS = {
  0: 1, 1: 3, 2: 1, 3: 2, 4: 1, 5: 1, 6: 1, 7: 2, 8: 2, 9: 2,
  10: 1, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1, 17: 1, 18: 1, 19: 20,
  20: 4, 21: 2, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1, 27: 1, 28: 8, 29: 3,
  30: 1, 31: 1, 32: 1, 33: 3, 34: 1, 35: 1, 36: 1, 37: 1, 38: 1, 39: 45,
};

/** Endings with no honest route: every site stands in a dark scene. */
const EXPECTED_MARKERS = { 22: [161], 23: [88], 24: [88], 25: [88] };

test('rop4 routes: the chain imports no VM and constructs no session', () => {
  for (const file of ['derive.mjs', 'freeze.mjs']) {
    const src = read(path.join(FIX, file));
    for (const banned of ['vm-', 'vm.js', 'GameSession', 'state4', 'registry', 'new Session', 'createSession', 'scene4', 'boot.js', 'save4']) {
      assert.ok(!src.includes(banned), `${file} must never reference a VM/session (${banned})`);
    }
    assert.ok(!/import[^;]*\bsession\b/i.test(src), `${file} must never import a session`);
    // Session-verb *calls* (dot-form facades), not documentation mentions of
    // native addresses: derive.mjs cites e.g. CheckAndDoEvent @0x88eb8 in
    // evidence strings, which must not trip this lock.
    assert.ok(!/\.(loadMap|dispatchEvent|inspect|moveEdge|selectUseSlot|tick|advanceDialogue)\s*\(/.test(src), `${file} constructs no session verbs`);
    assert.ok(!/\b(newSession|cloneSession|new\s+Session)\s*\(/.test(src), `${file} constructs no session`);
  }
  const deriveSrc = read(path.join(FIX, 'derive.mjs'));
  for (const mod of ['opcode.js', 'scenario.js', 'cond.js', 'events4.js', 'mapfile4.js']) {
    assert.ok(deriveSrc.includes(mod), `derive.mjs must read the committed data module ${mod}`);
  }
});

test('rop4 routes: fresh derivation reproduces every frozen fixture byte-identically (40/40)', () => {
  const fresh = deriveAll();
  const tracked = JSON.parse(read(path.join(FIX, 'derived.json')));
  assert.deepEqual(fresh, tracked, 'derived.json no longer matches a fresh static derivation — node tests/fixtures/rop4-routes/freeze.mjs');
  let match = 0;
  for (let id = 0; id < 40; id += 1) {
    const res = fresh.endings[id];
    const got = JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
    assert.equal(got.ending, id);
    assert.equal(got.status, res.status === 'DERIVED' ? 'VERIFIED-STATIC' : 'NOT-DERIVED', `ending ${id}: fixture status disagrees with derivation`);
    match += 1;
  }
  assert.equal(match, 40, 're-derivation tally');
});

test('rop4 routes: 36 derived, 4 loud markers on the dark scenes', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  assert.equal(doc.derived, 36);
  assert.equal(doc.total, 40);
  assert.deepEqual(
    Object.entries(doc.endings).filter(([, e]) => e.status !== 'DERIVED').map(([id]) => Number(id)).sort((a, b) => a - b),
    [22, 23, 24, 25],
  );
  for (const [id, scenes] of Object.entries(EXPECTED_MARKERS)) {
    const fix = JSON.parse(read(path.join(FIX, `ending-${id}.json`)));
    assert.equal(fix.status, 'NOT-DERIVED', `ending ${id} must be a loud marker, never a route`);
    assert.deepEqual(fix.scenes, scenes, `ending ${id} marker must name the dark scene(s)`);
    assert.ok(/dark in the original/.test(fix.fail), `ending ${id} marker must say why`);
    assert.ok(!Array.isArray(fix.steps) && !fix.site, `ending ${id} marker must carry no route material`);
  }
});

test('rop4 routes: every derived site re-founds bytes-in-chunk, census 124', () => {
  const scenario = loadRoP4Scenario(JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
  assert.equal(FUNCTION_WIDTHS_ROP4[111], 1);
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  let total = 0;
  for (let id = 0; id < 40; id += 1) {
    // Full per-ending site census straight from the bytes.
    let count = 0;
    const records = [...scenario.byScene.values()].map((r) => [r, 'scene'])
      .concat([...scenario.bySystem.values()].map((r) => [r, 'system']));
    for (const [record] of records) {
      for (const chunk of record.functions.chunks) {
        let ins;
        try { ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id }); } catch { continue; }
        for (const i of ins) if (i.opcode === 111 && i.operands[0] === id) count += 1;
      }
    }
    assert.equal(count, EXPECTED_COUNTS[id], `ending ${id} op111 site census`);
    total += count;
    // The frozen route's chosen site is one of them, byte-exact.
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const s = res.route.site;
    const record = s.bank === 'scene' ? scenario.byScene.get(s.scene) : scenario.bySystem.get(s.asset);
    assert.ok(record, `ending ${id}: site bank present`);
    const chunk = record.functions.chunks.find((c) => c.id === s.funcChunk);
    assert.ok(chunk, `ending ${id}: F${s.funcChunk} present`);
    assert.equal(chunk.hex.slice(s.byteOffset * 2, s.byteOffset * 2 + 4), s.rawHex, `ending ${id}: raw bytes at the site`);
    const ins = decodeRoP4Function(chunk.hex, { mapId: record.id, chunkId: chunk.id });
    const hit = ins.find((i) => i.offset === s.byteOffset);
    assert.ok(hit && hit.opcode === 111 && hit.operands[0] === id, `ending ${id}: op111[${id}] decoded at the site`);
  }
  assert.equal(total, 124, 'corpus op111 site census');
});

test('rop4 routes: no route quietly ignores a guard', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const { gate, guardClass, satisfiedBy, steps, arrival } = res.route;
    assert.ok(gate && Number.isInteger(gate.condChunk), `ending ${id}: route names its gate cond chunk`);
    assert.ok(['unconditional', 'satisfiable', 'save-dependent'].includes(guardClass), `ending ${id}: honest guard class`);
    const statePreds = (steps.find((s) => s.dispatch !== undefined)?.gate ?? [])
      .filter((p) => p.code !== 15 && p.code !== 18 && !(p.code === 3 && p.operands.every((o) => o === 255)));
    if (guardClass === 'unconditional') {
      assert.equal(statePreds.length, 0, `ending ${id}: unconditional route must have no state gate`);
      assert.deepEqual(satisfiedBy, [], `ending ${id}: unconditional route satisfies nothing`);
    } else {
      assert.ok(statePreds.length > 0, `ending ${id}: ${guardClass} route must name its gate`);
      assert.ok(satisfiedBy.length > 0, `ending ${id}: ${guardClass} route must say by what`);
      if (guardClass === 'save-dependent') {
        assert.ok(statePreds.some((p) => p.code === 8), `ending ${id}: save-dependent route must hinge on cond 8`);
      } else {
        assert.ok(!statePreds.some((p) => p.code === 8), `ending ${id}: cond-8 gate without the save-dependent class is the failure mode`);
      }
      assert.ok(!statePreds.some((p) => p.code === 15), `ending ${id}: hardFalse-guarded route can never fire`);
    }
    // Step shape: scene routes walk enter -> dispatch -> op111; system routes dispatch -> op111.
    const terms = steps.filter((s) => s.op === 111);
    assert.equal(terms.length, 1, `ending ${id}: exactly one terminal step`);
    assert.equal(terms[0].ending, id, `ending ${id}: terminal unlocks this ending`);
    assert.ok(['entry', 'tap', 'system-chain', 'system-entry'].includes(arrival.verb), `ending ${id}: named arrival verb`);
  }
});

test('rop4 routes: entry-hop audit — only ending 17 needs a scripted return', () => {
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  const approachIds = [];
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const { route } = res;
    const legs = route.steps.filter((s) => s.returnTo !== undefined || s.reenter !== undefined);
    if (route.site.bank !== 'scene') {
      assert.equal(legs.length, 0, `ending ${id}: system route must not carry approach legs`);
      continue;
    }
    if (legs.length > 0) approachIds.push(id);
  }
  // General rule (derive.mjs scriptedApproach: fresh-bank entry func ends
  // chunk-final op80 away AND a scripted hop-target -> site edge exists).
  // Only scene 79 qualifies: F0 ends op80(78) with 78 -> 79 inventoried.
  // Scenes 51/150 also hop away on entry (replay pins 12/30 ENTRY-NAVIGATED)
  // but via op38-placement chains, and neither hop target edges back
  // (41 -> 51, 151 -> 150 absent from graph.json) — no return is derivable,
  // so their bare enters stand and this list must stay exactly [17].
  assert.deepEqual(approachIds, [17], 'approach routes');
  const r17 = doc.endings[17].route;
  assert.equal(r17.steps[0].enter, 79);
  assert.equal(r17.steps[0].entryHop.target, 78);
  const ret = r17.steps.find((s) => s.returnTo !== undefined);
  assert.equal(ret.from, 78);
  assert.equal(ret.returnTo, 79);
  assert.equal(ret.returnRun, 10);
  assert.deepEqual(ret.gate, [{ code: 3, name: 'defaultSwTriple', operands: [221, 2, 255, 255, 255, 255] }]);
  const re = r17.steps.find((s) => s.reenter !== undefined);
  assert.equal(re.reenter, 79);
  assert.equal(re.runFunc, 1);
  assert.equal(re.chain35, r17.gate.condChunk);
});

test('rop4 routes: chosen sites stand in draining scenes, markers in dark ones', () => {
  const reach2 = JSON.parse(read(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json')));
  const draining = new Set([...(reach2.endingAndDraining?.scenes ?? []), 23, 60, 154]);
  assert.equal(draining.size, 32, '32 ending scenes reach and drain');
  const doc = JSON.parse(read(path.join(FIX, 'derived.json')));
  for (let id = 0; id < 40; id += 1) {
    const res = doc.endings[id];
    if (res.status !== 'DERIVED') continue;
    const s = res.route.site;
    if (s.bank === 'scene') assert.ok(draining.has(s.scene), `ending ${id}: site scene ${s.scene} must reach and drain`);
  }
});
});

// --- tests/rop4-routeselect.test.js ---
await __suiteDescribe("rop4-routeselect", async () => {
/** GAME-PACK 4 (RoP4) routeSelect (op41) + dynamic dispatch reversal.
 *
 * What this proves, all from the RoP4 guest (never ported, never assumed):
 *  - op41 IS NOT one of the selects 104-107. Its case @0x8b6bc calls StopSkip
 *    @0x7e72c then EventMgr::LoadRouteSelect @0x87774 (which fetches its own
 *    single token byte @0x874a4, hence width 1). The answer does NOT touch
 *    the select-switch bank (no SetSelectSwitch/MakeSelectedData on the whole
 *    route path): the chosen value parks at [evmgr+#0x2CB] (strb @0x82154 in
 *    DrawPostRouteSelect) and is consumed by TickEvent's latch-0x29 arm
 *    (@0x89408-434) as CheckAndDoEvent(trigger=0xFF, event=s8(+0x2CB)).
 *    A select result is the transient one-shot router this project was warned
 *    about: sampling the bank after the drain shows nothing.
 *  - the route table is CSV group 11 (asset df1593, 22 rows) TRANSPOSED by
 *    CSVData::Set_RouteSel @0x4e220: native T[3g+k] = csv[6k+g]. Count =
 *    non--1 T[0..2] (LoadRouteSelect @0x877E0-83C); answer k dispatches event
 *    T[15+k] (commit @0x82140-154). Dsts corpus-wide are cond events 1..8.
 *  - op35 is NOT a hold. Its case @0x8b7fc yields unconditionally, and
 *    TickEvent's latch-0x23 arm (@0x893F0 -> @0x894CC -> @0x89420) dispatches
 *    CheckAndDoEvent(0xFF, s8(operand)) the next PreRender frame. All 311
 *    corpus sites are chunk-final with operands 1..34 (zero 0xFF): every one
 *    is a tail event-goto. The hold arm (TickMovie case 35 @0x86D88) only runs
 *    for operand 0xFF, which has zero corpus sites. The committed hold model
 *    in vm-rop4.js is REFUTED by this file (see FUTURE tests).
 *  - hub 163's evt25 is SOLVED: F3/F6/F8/F10 end in op35[25], which dispatches
 *    cond-25 (trigger 0xFF; cond 13 has zero sites so the trigger is
 *    unobservable) -> C25 arm0 (flags 167/168/169/170, written by op112 in
 *    F0/F3/F6/F8/F10) -> F25 -> op80 -> bank 176. No placement, no SelectMenu
 *    path, no minigame is involved. The "trigger-4" hypothesis is REFUTED:
 *    GameFrame::SelectMenu @0x973E4 dispatches FIXED event 4 (not trigger 4)
 *    with trigger 0xFF, gated on menu +0xD0.
 *  - trigger table: 10 CheckAndDoEvent sites (7 bl + 3 b tail-calls) carry
 *    exactly TWO trigger values: 2 (the tap, OnEventMsgOkKey @0x8A428 only)
 *    and 0xFF (everything dynamic). Minigame results are static per site
 *    ({t2,t3} = token[2..3]); QTE verdicts are per-site {op[4],op[5]}
 *    (PROBABLE: cell mapping trace incomplete); op45 chains to cond-3 iff
 *    +0xEA==1 (TimerTimePlus return, unaudited); timer cells and fixed polls
 *    (cond-2/cond-4) are gate-unaudited and stay out of the closure.
 *  - restated reachability (static-candidate, guards ignored): 63 scenes
 *    (+1, +4, +5), 103 banks (+176,177,201,208,283,285,288,293), endings
 *    still 14/35. 21 ending scenes still dark: 20 behind unreached
 *    single-parent sources, 1 (scene 7) behind unreached s5-C12.
 *
 * Suite shape: green reversal/static tests + RED-BY-DESIGN FUTURE tests that
 * assert the desired op41/op35 pump behavior. They halt today (op41 fail-closed
 * @0x8B6BC; op35 parks hold) and must pass UNCHANGED once the VM diff in
 * .analysis/rop4/spec-scene/routeselect.md lands.
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));
const routeFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/route-table.json', __TESTS_URL));
const triggerFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/trigger-table.json', __TESTS_URL));
const edgesFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/dispatch-edges.json', __TESTS_URL));
const closureFile = fileURLToPath(new URL('./fixtures/rop4-routeselect/closure.json', __TESTS_URL));

function loadFixture() {
  return JSON.parse(fs.readFileSync(scenarioFile, 'utf8'));
}

function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(loadFixture());
  return scenario.byScene.get(sceneId).strings;
}

function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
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

function allFuncSites(op) {
  const raw = loadFixture();
  const out = [];
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      const ops = [];
      while (i < b.length) {
        const o = b[i++];
        const n = FUNCTION_WIDTHS_ROP4[o];
        const p = [...b.subarray(i, i + n)];
        i += n;
        ops.push([o, p]);
      }
      ops.forEach(([o, p], j) => {
        if (o === op) out.push({ scene: s.id, chunk: c.id, ops: p, final: j === ops.length - 1 });
      });
    }
  }
  return out;
}

function decodeFunc(hex) {
  const b = Buffer.from(hex, 'hex');
  let i = 0;
  const out = [];
  while (i < b.length) {
    const op = b[i++];
    const n = FUNCTION_WIDTHS_ROP4[op];
    const ops = [...b.subarray(i, i + n)];
    i += n;
    out.push({ op, ops });
  }
  return out;
}

function condFuncRefs(raw, sceneId, sys, condId) {
  const list = sys ? raw.systemBanks : raw.scenes;
  const s = list.find((x) => x.id === sceneId);
  const ch = s.conditions.chunks.find((x) => x.id === condId);
  const nodes = parseRoP4ConditionChunk(
    Buffer.from(ch.hex, 'hex'), s.functions.chunks.length,
    { mapId: sceneId, chunkId: condId }, ROP4_GEOMETRY,
  );
  const refs = [];
  const walk = (l) => {
    for (const n of l) {
      if (n.kind === 'func') refs.push(n.id);
      else if (n.kind === 'branch') n.branches.forEach(walk);
    }
  };
  walk(nodes);
  return refs;
}

test('rop4 routeselect: op41 geometry and corpus sites', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[41], 1);
  const route = ROP4_FUNCTION_ROUTES[41];
  assert.equal(route.addr, 0x8b6bc);
  assert.equal(route.route, 'run');
  const sites = allFuncSites(41);
  assert.equal(sites.length, 22);
  assert.deepEqual(sites.map((s) => s.ops[0]).sort((a, b) => a - b),
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  // Bank 349 (system) holds the 13-arm chapter select: routes 9..21.
  const b349 = sites.filter((s) => s.scene === 349);
  assert.equal(b349.length, 13);
  assert.deepEqual(b349.map((s) => s.ops[0]).sort((a, b) => a - b),
    [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
});

test('rop4 routeselect: route table shape and transpose proof', () => {
  const { rows } = JSON.parse(fs.readFileSync(routeFile, 'utf8'));
  assert.equal(rows.length, 22);
  for (const r of rows) {
    // Native row T[3g+k] = csv[6k+g] (Set_RouteSel @0x4E220): count reads
    // T[0..2], answers read T[15+k].
    assert.deepEqual([r.nativeRow[0], r.nativeRow[1], r.nativeRow[2]],
      [r.csvRaw[0], r.csvRaw[6], r.csvRaw[12]]);
    assert.deepEqual([r.nativeRow[15], r.nativeRow[16], r.nativeRow[17]],
      [r.csvRaw[5], r.csvRaw[11], r.csvRaw[17]]);
    assert.ok([1, 2, 3].includes(r.count), `route ${r.id} count ${r.count}`);
    assert.equal(r.dst.length, r.count);
    for (const d of r.dst) assert.ok(d >= 1 && d <= 8, `route ${r.id} dst ${d}`);
  }
  // Spot anchors: R0 single (dst 1), R13 triple (dst 4,5,6), R21 single (dst 8).
  const byId = new Map(rows.map((r) => [r.id, r]));
  assert.deepEqual([byId.get(0).count, byId.get(0).dst], [1, [1]]);
  assert.deepEqual([byId.get(13).count, byId.get(13).dst], [3, [4, 5, 6]]);
  assert.deepEqual([byId.get(21).count, byId.get(21).dst], [1, [8]]);
  // Chapter-select rows 9..21 never leave cond events 1..8.
  const dsts = new Set(rows.filter((r) => r.id >= 9).flatMap((r) => r.dst));
  assert.deepEqual([...dsts].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('rop4 routeselect: bank-349 conds 1..8 fan to the chapter scenes', () => {
  const raw = loadFixture();
  const b349 = raw.systemBanks.find((s) => s.id === 349);
  const targets = {};
  for (let c = 1; c <= 8; c += 1) {
    const refs = condFuncRefs(raw, 349, true, c);
    const ops = refs.flatMap((fid) => {
      const f = b349.functions.chunks.find((x) => x.id === fid);
      return decodeFunc(f.hex).filter((o) => o.op === 80)
        .map((o) => o.ops[0] | (o.ops[1] << 8));
    });
    targets[c] = ops;
  }
  assert.deepEqual(targets, {
    1: [90], 2: [98], 3: [103], 4: [113], 5: [127], 6: [138], 7: [150], 8: [208],
  });
});

test('rop4 routeselect: op35 is a chunk-final event-goto, never a hold site', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[35], 1);
  assert.equal(ROP4_FUNCTION_ROUTES[35].addr, 0x8b7fc);
  const sites = allFuncSites(35);
  assert.equal(sites.length, 311);
  assert.ok(sites.every((s) => s.final), 'all 311 op35 sites end their chunk');
  const dom = [...new Set(sites.map((s) => s.ops[0]))].sort((a, b) => a - b);
  assert.deepEqual(dom, [1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34]);
  assert.ok(!dom.includes(255), 'zero 0xFF sites: the TickMovie-35 hold arm is native-only');
  const hub = sites.filter((s) => s.scene === 163 && s.ops[0] === 25);
  assert.deepEqual(hub.map((s) => s.chunk).sort((a, b) => a - b), [3, 6, 8, 10]);
});

test('rop4 routeselect: hub-163 evt25 chain is static end to end', () => {
  const raw = loadFixture();
  // C25 -> funcs 25 + 26 (arm0 guarded by evt flags 167/168/169/170).
  assert.deepEqual(condFuncRefs(raw, 163, false, 25), [25, 26]);
  const sc = raw.scenes.find((s) => s.id === 163);
  const f25 = sc.functions.chunks.find((x) => x.id === 25);
  const op80 = decodeFunc(f25.hex).filter((o) => o.op === 80)
    .map((o) => o.ops[0] | (o.ops[1] << 8));
  assert.deepEqual(op80, [176]);
  // The flag writers share the same chunks that end in op35 (static-candidate).
  const writers = [];
  for (const f of sc.functions.chunks) {
    for (const { op, ops } of decodeFunc(f.hex)) {
      if (op === 112) {
        const id = ops[0] | (ops[1] << 8);
        if ([167, 168, 169, 170].includes(id)) writers.push([f.id, id]);
      }
    }
  }
  assert.deepEqual(writers, [[0, 165], [3, 167], [6, 170], [8, 169], [10, 168]].filter(([, id]) => id !== 165));
});

test('rop4 routeselect: trigger table has exactly two values', () => {
  const { sites } = JSON.parse(fs.readFileSync(triggerFile, 'utf8'));
  assert.equal(sites.length, 10);
  const triggers = [...new Set(sites.map((s) => s.trigger))].sort((a, b) => a - b);
  assert.deepEqual(triggers, [-1, 2]);
  assert.deepEqual(sites.filter((s) => s.trigger === 2).map((s) => s.addr), ['0x8A428']);
});

test('rop4 routeselect: cond 13 (the sole trigger reader) has zero corpus sites', async () => {
  const { parseRoP4ConditionChunk: parse } = await import("../../../src/packs/rop4/core/cond.js");
  const { ROP4_GEOMETRY: geo } = await import("../../../src/packs/rop4/core/opcode.js");
  const raw = loadFixture();
  let hits = 0;
  let chunks = 0;
  for (const s of [...raw.scenes, ...(raw.systemBanks || [])]) {
    for (const c of s.conditions.chunks) {
      if (!c.hex) continue;
      chunks += 1;
      let nodes;
      try {
        nodes = parse(Buffer.from(c.hex, 'hex'), s.functions.chunks.length,
          { mapId: s.id, chunkId: c.id }, geo);
      } catch { continue; }
      const walk = (l) => {
        for (const n of l) {
          if (n.kind === 'cond' && n.code === 13) hits += 1;
          else if (n.kind === 'branch') n.branches.forEach(walk);
        }
      };
      walk(nodes);
    }
  }
  assert.ok(chunks > 3800, `walked ${chunks} cond chunks`);
  assert.equal(hits, 0);
});

test('rop4 routeselect: minigame results are static per-site pairs', () => {
  const edges = JSON.parse(fs.readFileSync(edgesFile, 'utf8'));
  assert.equal(edges.op34.count, 31);
  for (const p of edges.op34.pairs) {
    assert.ok(p.t2 >= 0 && p.t2 < 64 && p.t3 >= 0 && p.t3 < 64,
      `scene${p.scene} F${p.chunk} result pair ${p.t2},${p.t3}`);
  }
  assert.equal(edges.op38.count, 125);
  for (const p of edges.op38.pairs) {
    assert.ok(p.e >= 0 && p.e < 64 && p.f >= 0 && p.f < 64,
      `scene${p.scene} QTE pair ${p.e},${p.f}`);
  }
});

test('rop4 routeselect: restated closure totals', () => {
  const c = JSON.parse(fs.readFileSync(closureFile, 'utf8'));
  assert.deepEqual([c.base.scenes, c.base.banks, c.base.endingsHit], [60, 95, 14]);
  assert.deepEqual([c.restated.sceneCount, c.restated.bankCount, c.restated.endingsHitCount],
    [63, 103, 14]);
  assert.deepEqual(c.restated.newScenes, [1, 4, 5]);
  assert.deepEqual(c.restated.newBanks, [176, 177, 201, 208, 283, 285, 288, 293]);
  assert.equal(c.restated.endingsUnreached.length, 21);
  assert.deepEqual(c.restated.endingsUnreached,
    [6, 7, 8, 23, 33, 34, 51, 58, 60, 67, 70, 71, 75, 77, 79, 83, 86, 88, 154, 157, 161]);
});

test('rop4 routeselect: op41 parks the route menu (fail-closed before the diff)', () => {
  const session = freshSession([synthMap(900, ['2909'], ['00'], bankOf(53))]);
  const snap = session.loadMap(900);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.routeId, 9);
  assert.equal(session.route.count, 1);
});

test('rop4 routeselect FUTURE: op41 parks the route menu and the answer transitions', () => {
  // Desired behavior after the VM diff lands (halts today at @0x8B6BC).
  // Synth bank: F0 = op41[route 9] (chapter menu 9, count 1, dst [1]);
  // C1 = func ref 1; F1 = op80 -> 90 (bank-349 C1/F1 geometry, no strings).
  const session = freshSession([synthMap(910, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  const snap = session.loadMap(910);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.routeId, 9);
  assert.equal(session.route.count, 1);
  const idle = session.respondRoute(0);
  assert.equal(idle.wait, null);
  assert.equal(session.pendingMapId, 90);
  const result = session.effects.find((e) => e.type === 'routeResult');
  assert.deepEqual([result.index, result.eventId, result.trigger], [0, 1, 255]);
});

test('rop4 routeselect FUTURE: op41 answers reject out-of-range bars like SetCurSel', () => {
  const session = freshSession([synthMap(911, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  session.loadMap(911); // route 9 builds 1 bar: index 1 is unaddressable
  assert.throws(() => session.respondRoute(1), /out of range for 1 option/);
  assert.equal(session.snapshot().wait, 'route');
});

test('rop4 routeselect FUTURE: op35 tail-dispatches its operand as event 0xFF', () => {
  // Desired behavior after the VM diff lands (parks hold today).
  // F0 = op35[1]; C1 = func ref 1; F1 = op80 -> 7.
  const session = freshSession([synthMap(912, ['2301', '500700'], ['00', '01'], bankOf(53))]);
  session.loadMap(912);
  let armed = null;
  for (let i = 0; i < 6; i += 1) {
    session.tick();
    assert.equal(session.error, null, `tick ${i} errored`);
    if (session.pendingMapId !== null) { armed = session.pendingMapId; break; }
  }
  assert.equal(armed, 7);
  const fx = session.effects.find((e) => e.type === 'eventGoto');
  assert.deepEqual([fx.eventId, fx.trigger], [1, 255]);
});

test('rop4 routeselect: op35 operand 0xFF keeps the native hold arm', () => {
  // Zero corpus sites; the port keeps the committed hold exactly here.
  const session = freshSession([synthMap(913, ['23ff'], ['00'], bankOf(53))]);
  session.loadMap(913);
  assert.equal(session.snapshot().wait, 'hold');
  session.tick();
  assert.equal(session.snapshot().wait, 'hold');
});

test('rop4 routeselect UI: route 0 lays out one served bar, never authored', async () => {
  // Served data only: content.json routeSelect row 0 + the live park shape.
  // Route 0 entries[0] = [optKind 1, switch 9, value 20, condA 0, condB 0, dst 1].
  const ui = await import("../../../src/packs/rop4/legacy-v1/render/routeselect.js");
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', __TESTS_URL)), 'utf8'));
  const row = ui.routeEntriesFor(content.routeSelect, 0);
  assert.deepEqual(row.entries[0], [1, 9, 20, 0, 0, 1]);
  assert.deepEqual(row.entries.slice(1), [null, null]);
  const layout = ui.layoutRoP4RouteSelect({ routeId: 0, count: 1, dsts: [1] }, row.entries);
  assert.equal(layout.bars.length, 1);
  const bar = layout.bars[0];
  assert.deepEqual(
    [bar.index, bar.optKind, bar.switch, bar.value, bar.condA, bar.condB, bar.dst],
    [0, 1, 9, 20, 0, 0, 1],
  );
  assert.deepEqual(bar.rect, { x: 60, y: 148, w: 280, h: 24 });
  assert.match(bar.label, /이벤트 1/);
  assert.match(bar.art, /^UNSTAGED:gbm-condA-0/);
  assert.match(bar.color, /^UNSTAGED:csv-color-condB-0/);
  assert.equal(ui.routeHitAt(layout, 200, 160), 0);
  assert.equal(ui.routeHitAt(layout, 59, 160), null);
  assert.equal(ui.routeHitAt(layout, 200, 147), null);
});

test('rop4 routeselect UI: route 13 stacks three served bars with per-bar columns', async () => {
  // Route 13 is the only triple: dsts [4,5,6]; middle bar carries
  // optKind 6 / switch 11 / value 40 / condA 3 / condB 3.
  const ui = await import("../../../src/packs/rop4/legacy-v1/render/routeselect.js");
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', __TESTS_URL)), 'utf8'));
  const row = ui.routeEntriesFor(content.routeSelect, 13);
  const layout = ui.layoutRoP4RouteSelect({ routeId: 13, count: 3, dsts: [4, 5, 6] }, row.entries);
  assert.deepEqual(layout.bars.map((b) => b.dst), [4, 5, 6]);
  assert.deepEqual(layout.bars.map((b) => b.rect.y), [148, 178, 208]);
  const mid = layout.bars[1];
  assert.deepEqual([mid.optKind, mid.switch, mid.value, mid.condA, mid.condB], [6, 11, 40, 3, 3]);
  assert.equal(ui.routeHitAt(layout, 200, 155), 0);
  assert.equal(ui.routeHitAt(layout, 200, 190), 1);
  assert.equal(ui.routeHitAt(layout, 200, 220), 2);
  assert.equal(ui.routeHitAt(layout, 200, 235), null);
  const desc = ui.describeRoP4RouteDraw(layout);
  assert.equal(desc.calls.length, 6);
  assert.deepEqual(desc.calls.filter((c) => c.kind === 'route-bar').map((c) => c.drawParams),
    [{ switch: 11, value: 40 }, { switch: 11, value: 40 }, { switch: 11, value: 40 }]);
  assert.ok(desc.calls.every((c) => c.kind !== 'route-bar' || c.stroke === '#fff'));
});

test('rop4 routeselect UI: served park and VM table agree on all 22 rows', async () => {
  // No hand-authored served data anywhere on the path: every served row's
  // live-branch dsts equal the committed ROP4_ROUTE_TABLE row the VM parks.
  const ui = await import("../../../src/packs/rop4/legacy-v1/render/routeselect.js");
  const { ROP4_ROUTE_TABLE } = await import("../../../src/packs/rop4/core/vm.js");
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', __TESTS_URL)), 'utf8'));
  assert.equal(content.routeSelect.length, 22);
  for (let id = 0; id < 22; id += 1) {
    const row = ui.routeEntriesFor(content.routeSelect, id);
    const live = row.entries.filter((e) => e !== null);
    assert.equal(live.length, ROP4_ROUTE_TABLE[id].count, `route ${id} count`);
    assert.deepEqual(live.map((e) => e[5]), [...ROP4_ROUTE_TABLE[id].dsts], `route ${id} dsts`);
    const layout = ui.layoutRoP4RouteSelect(
      { routeId: id, count: ROP4_ROUTE_TABLE[id].count, dsts: [...ROP4_ROUTE_TABLE[id].dsts] },
      row.entries,
    );
    assert.equal(layout.bars.length, ROP4_ROUTE_TABLE[id].count);
  }
});

test('rop4 routeselect UI: park-vs-served mismatches fail closed', async () => {
  const ui = await import("../../../src/packs/rop4/legacy-v1/render/routeselect.js");
  const content = JSON.parse(fs.readFileSync(
    fileURLToPath(new URL('../public/assets4/content.json', __TESTS_URL)), 'utf8'));
  const row0 = ui.routeEntriesFor(content.routeSelect, 0);
  assert.throws(() => ui.routeEntriesFor(content.routeSelect, 22), /outside the 22-row table/);
  assert.throws(() => ui.routeEntriesFor(content.routeSelect, 9).entries && ui.layoutRoP4RouteSelect(
    { routeId: 9, count: 1, dsts: [2] }, ui.routeEntriesFor(content.routeSelect, 9).entries,
  ), /served dst 1 != parked dst 2/);
  assert.throws(() => ui.layoutRoP4RouteSelect(
    { routeId: 0, count: 2, dsts: [1, 2] }, row0.entries,
  ), /live branches 1 != parked count 2/);
  assert.throws(() => ui.layoutRoP4RouteSelect(
    { routeId: 0, count: 0, dsts: [] }, row0.entries,
  ), /bad bar count/);
  assert.throws(() => ui.routeHitAt(null, 0, 0), /layout with bars required/);
});
});

// --- tests/rop4-tokenroutes.test.js ---
await __suiteDescribe("rop4-tokenroutes", async () => {
/** RoP4: base+token loader routes vs bucket A (RoP4-tokenroutes).
 *
 * Bucket A (248 records, "genuinely unreferenced") was classified by the
 * 90-site immediate census — the same method that filed thirty CG containers
 * REACHABLE-UNPROVEN while missing the script-token route entirely
 * (LoadEvtSpr @0x81100 takes 1491+t0 / 1527+t0 from a caller register, the
 * token arriving through script bytes via GetFuncByteToken @0x874a4).
 * An exhaustive search is only exhaustive over the question it asked, so this
 * job re-asks the question for A: enumerate every loader whose id argument is
 * BASE + token (token = script byte, struct field, or table entry), compute
 * the FULL static range of each, and intersect with A's 248.
 *
 * Verdicts per route: PROVEN-EMPTY (static range disjoint from A),
 * OBSERVED-EMPTY (static range admits A ids but the corpus never supplies the
 * token), REACHABLE-UNPROVEN (loader fires, A id in range, NO draw pinned —
 * never called a gap: a loader is not a draw), REMAINDER (could not bound).
 * Bucket C is asserted FIRST: it stays ZERO. No bucket move is applied here;
 * REACHABLE-UNPROVEN sets are reported as diffs in
 * .analysis/rop4/spec-content/tokenroutes.md.
 *
 * HARD RULE honored: no image is ever opened/viewed — addresses, instruction
 * words, struct offsets, ids and counts only.
 *
 * Owned files only: this test + tests/fixtures/rop4-tokenroutes/** +
 * .analysis/rop4/spec-content/tokenroutes.md. Reads (never writes):
 * buckets/census/wires/defmap fixtures, scenario/coverage/op80 fixtures,
 * the staged manifest, the asset manifest + record dumps (def bytes only).
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-tokenroutes');
const UREF_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const bucketsFix = JSON.parse(fs.readFileSync(path.join(UREF_FIX, 'buckets.json'), 'utf8'));
const wiresFix = JSON.parse(fs.readFileSync(path.join(UREF_FIX, 'wires.json'), 'utf8'));
const routesFix = JSON.parse(fs.readFileSync(path.join(FIX, 'routes.json'), 'utf8'));
const observedFix = JSON.parse(fs.readFileSync(path.join(FIX, 'tokens-observed.json'), 'utf8'));
const umCallersFix = JSON.parse(fs.readFileSync(path.join(FIX, 'um-caller-r1.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}

const ASET = new Set(bucketsFix.buckets.A.map((r) => r.asset));
const AID = new Set([...ASET].map((a) => parseInt(a.slice(2), 10)));
assert.equal(ASET.size, 248, 'bucket A pins 248 (fixture precondition)');
const UNREF = new Set(stagedManifest.coverage.unreferenced);
const inA = (ids) => ids.filter((id) => AID.has(id)).map((id) => `df${id}_0`).sort();

/* ---------------- bucket C first: it stays ZERO ---------------- */

test('rop4 tokenroutes: bucket C stays ZERO — scene/bank/map union cites no unreferenced record', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const union = new Set();
  // Same union as the census grouping rule: scene bg + keyedA/B/C image tables,
  // over all scenes, op80-targeted banks and the SAVE_ONLY banks.
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    union.add(`df${0x1e4 + scene.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  const SAVE_ONLY = [368, 369, 376, 378, 382, 437, 471, 472, 473, 474, 476, 477, 478, 479, 480];
  const addBank = (asset) => {
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  };
  for (const { asset } of targets.overDistinct) addBank(asset);
  for (const asset of SAVE_ONLY) addBank(asset);
  // The R7/R8/R9 token domains ARE this map data (finite): the base+token
  // room routes are the grouping rule itself, not a missed rule.
  for (const name of UNREF) {
    assert.ok(!union.has(name), `${name}: no scene/bank table cites it (bucket C stays empty)`);
  }
  const aHit = [...ASET].filter((a) => union.has(a));
  assert.deepEqual(aHit, [], 'no bucket-A record in the scene/bank union');
  assert.equal(bucketsFix.buckets.C.length, 0, 'bucket C 0/0');
});

/* ---------------- R1: event sprites (the route that started this) ---------------- */

test('rop4 tokenroutes: R1 event-sprite route pins + full range disjoint from A', () => {
  // SetEffectImage @0x87a0c dispatch: op-0x12 jump table, op20 -> N=4, op21 -> N=8.
  assert.equal(guestW32(0x87a48), 0xe3a01004, '@0x87a48 mov r1,#4 (op20 N=4)');
  assert.equal(guestW32(0x87a84), 0xe3a01008, '@0x87a84 mov r1,#8 (op21 N=8)');
  assert.equal(guestW32(0x87a58), 0xe1d41dd6, '@0x87a58 ldrsb r1,[r4,#0xd6] (op20 token, SIGNED)');
  assert.equal(guestW32(0x87a90), 0xe1d41dd6, '@0x87a90 ldrsb r1,[r4,#0xd6] (op21 token)');
  assert.equal(guestW32(0x87aac), 0xe1d41dda, '@0x87aac ldrsb r1,[r4,#0xda] (op21 second token)');
  assert.equal(guestBranchTarget(0x87a68), 0x81100, '@0x87a68 -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87aa4), 0x81100, '@0x87aa4 -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87ac0), 0x81100, '@0x87ac0 -> LoadEvtSpr');
  // LoadEvtSpr body: r3 = 1491+t0, r2 = 1527+t0 (shift-add immediates).
  assert.equal(guestW32(0x81150), 0xe282365d, '@0x81150 add r3,+0x5d00000');
  assert.equal(guestW32(0x81154), 0xe282265f, '@0x81154 add r2,+0x5f00000');
  assert.equal(guestW32(0x81158), 0xe2822807, '@0x81158 add r2,+0x70000 (-> 0x5f07>> = 1527)');
  assert.equal(guestW32(0x8115c), 0xe2833803, '@0x8115c add r3,+0x30000 (-> 0x5d03>> = 1491)');
  assert.equal(guestW32(0x81164), 0xe1a03843, '@0x81164 asr r3 (signed: token is SIGNED)');
  assert.equal(guestW32(0x81174), 0xe1a02842, '@0x81174 asr r2');
  assert.equal(guestBranchTarget(0x81178), 0xcb094, '@0x81178 -> SP_LoadSpriteRes');
  // FULL static range: signed byte -128..127.
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 1363 + k)), [], 'R1 img range 1363..1618 holds no A id');
  const defRange = Array.from({ length: 256 }, (_, k) => 1399 + k);
  assert.deepEqual(inA(defRange), [], 'R1 def range 1399..1654 holds no A id');
  // A bands near the range end at 1351 below and resume at 1704 above.
  assert.ok(Math.max(...[...AID].filter((id) => id < 1491)) === 1351, 'greatest A id below R1 is 1351');
  assert.ok(Math.min(...[...AID].filter((id) => id > 1527)) === 1704, 'least A id above R1 is 1704');
  // Observed corpus tokens (exact-EOF decode, pinned in fixture).
  assert.deepEqual(observedFix.ops['20'].t0, [0, 3, 6, 7, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29], 'op20 observed t0');
  assert.deepEqual(observedFix.ops['21'].t0, [6, 10, 11, 23, 31, 32, 33, 34, 35], 'op21 observed t0');
  assert.deepEqual(inA(observedFix.ops['20'].t0.map((t) => 1491 + t)), [], 'op20 observed images avoid A');
  assert.deepEqual(inA(observedFix.ops['21'].t0.map((t) => 1491 + t)), [], 'op21 observed images avoid A');
});

/* ---------------- R2: eye-play (guard-bounded) ---------------- */

test('rop4 tokenroutes: R2 eye-play route pins + guard range disjoint from A', () => {
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r0,#8 (operand guard)');
  assert.equal(guestW32(0x80fe8), 0xe2812e62, '@0x80fe8 add 0x620');
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x80ffc), 0xe3a03e61, '@0x80ffc mov r3,#0x610');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes');
  // Guard 0..8: defs 1573..1581, images 1563..1571 + shared 1572 via n=2 def tables.
  assert.deepEqual(inA([1563, 1564, 1565, 1566, 1567, 1568, 1569, 1570, 1571, 1572, 1573, 1581]), [], 'R2 guard range holds no A id');
  assert.deepEqual(observedFix.ops['25'].t0, [0, 1, 8], 'op25 observed t0 {0,1,8}');
});

/* ---------------- R3/R4: cutin + close (static admits A, corpus does not, no draw) ---------------- */

test('rop4 tokenroutes: R3/R4 cutin+close pins, ranges, observed tokens avoid A, no draw', () => {
  // LoadCutInImage @0x81de4: r0 = r5 + 0x254 + 3 = 599 + token.
  assert.equal(guestW32(0x81df4), 0xe2850f95, '@0x81df4 add r0,r5,#0x254 (596)');
  assert.equal(guestW32(0x81df8), 0xe2800003, '@0x81df8 add #3 (-> 599)');
  assert.equal(guestBranchTarget(0x81dfc), 0x9ead8, '@0x81dfc -> LoadGbm');
  // LoadCloseImage @0x81e08: r0 = r5 + 0x210 + 3 = 531 + token.
  assert.equal(guestW32(0x81e18), 0xe2850e21, '@0x81e18 add r0,r5,#0x210 (528)');
  assert.equal(guestW32(0x81e1c), 0xe2800003, '@0x81e1c add #3 (-> 531)');
  assert.equal(guestBranchTarget(0x81e20), 0x9ead8, '@0x81e20 -> LoadGbm');
  // Callers pass the UNSIGNED first script byte (ops 63/64 -> cutin, ops 69/70 -> close).
  assert.equal(guestW32(0x89fac), 0xe5d410d6, '@0x89fac ldrb r1,[r4,#0xd6] (cutin token, UNSIGNED)');
  assert.equal(guestBranchTarget(0x89fb0), 0x81de4, '@0x89fb0 -> LoadCutInImage');
  assert.equal(guestW32(0x8a39c), 0xe5d410d6, '@0x8a39c ldrb r1,[r4,#0xd6] (close token)');
  assert.equal(guestBranchTarget(0x8a3a0), 0x81e08, '@0x8a3a0 -> LoadCloseImage');
  // Op dispatch for the 63/64/69 arms: sub r6,#0x37 / gate 0x18 (ops 55..79).
  assert.equal(guestW32(0x89f2c), 0xe2463037, '@0x89f2c sub r3,r6,#0x37');
  assert.equal(guestW32(0x89f30), 0xe3530018, '@0x89f30 cmp #0x18');
  assert.equal(guestW32(0x89f34), 0x908ff103, '@0x89f34 addls pc (jump table)');
  // FULL static ranges (u8 token): cutin 599..854 admits 3 A ids; close 531..786 admits 1.
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 599 + k)),
    ['df696_0', 'df810_0', 'df847_0'],
    'R3 static range admits exactly 3 A ids (696 needs t0=97, 810 needs 211, 847 needs 248)',
  );
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 531 + k)),
    ['df696_0'],
    'R4 static range admits exactly df696_0 (needs t0=165)',
  );
  // Observed corpus tokens (complete: 54/34/303 sites decoded, 0 failures).
  assert.deepEqual(observedFix.ops['63'].t0, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14], 'op63 observed t0 (max 14)');
  assert.deepEqual(observedFix.ops['64'].t0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14], 'op64 observed t0 (max 14)');
  const t69 = observedFix.ops['69'].t0;
  assert.equal(Math.max(...t69), 67, 'op69 observed t0 max 67');
  assert.equal(t69.length, 58, 'op69 observed t0 count 58');
  assert.deepEqual(inA(observedFix.ops['63'].t0.map((t) => 599 + t)), [], 'op63 observed avoids A');
  assert.deepEqual(inA(observedFix.ops['64'].t0.map((t) => 599 + t)), [], 'op64 observed avoids A');
  assert.deepEqual(inA(t69.map((t) => 531 + t)), [], 'op69 observed avoids A (all B portraits)');
  // A loader is not a draw: the [ev+#0x74c] handle has ONE reader, the free helper.
  assert.equal(guestW32(0x81c84), 0xe590074c, '@0x81c84 ldr r0,[r0,#0x74c] (sole reader)');
  assert.equal(guestBranchTarget(0x81c88), 0x9ea8c, '@0x81c88 -> struct-op (free), NOT a blit');
  // So the static A hits are REACHABLE-UNPROVEN, never gaps. Report, do not move.
  const r = routesFix.routes.find((x) => x.id === 'R3-cutin');
  assert.deepEqual(r.aHitsStatic, ['df696_0', 'df810_0', 'df847_0'], 'fixture R3 static hits match');
});

/* ---------------- R5: portrait-signed (struct byte, proven empty) ---------------- */

test('rop4 tokenroutes: R5 portrait-signed route pins + range disjoint from A', () => {
  assert.equal(guestW32(0x540cc), 0xe2850e21, '@0x540cc add r0,r5,#0x210 (528)');
  assert.equal(guestW32(0x540d0), 0xe2800003, '@0x540d0 add #3 (-> 531)');
  assert.equal(guestBranchTarget(0x540d4), 0x9ead8, '@0x540d4 -> LoadGbm');
  assert.equal(guestW32(0x54230), 0xe1d51dde, '@0x54230 ldrsb r1,[r5,#0xde] (SIGNED struct byte)');
  assert.equal(guestBranchTarget(0x54234), 0x540bc, '@0x54234 -> portrait-signed loader');
  // Signed byte: 531-128..531+127 = 403..658. Greatest A below is none >= 403..658 (A colAni starts at 696).
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 403 + k)), [], 'R5 range 403..658 holds no A id');
});

/* ---------------- R14/R17: costume shells (reachable loader, dynamic token, no draw) ---------------- */

test('rop4 tokenroutes: R14 costume-shell route pins + 27 A shells in static range, no draw', () => {
  // Token: char-table byte [ip+r1+#0x1848], sign-extended; id = 0x85a + byte.
  assert.equal(guestW32(0x50228), 0xe08c1001, '@0x50228 add r1,ip,r1 (table index)');
  assert.equal(guestW32(0x5022c), 0xe7d13002, '@0x5022c ldrb r3,[r1,r2] (table byte, r2=0x1848)');
  assert.equal(guestW32(0x5024c), 0xe2800e85, '@0x5024c add r0,#0x850');
  assert.equal(guestW32(0x50250), 0xe280000a, '@0x50250 add #0xa (-> 0x85a = 2138)');
  assert.equal(guestBranchTarget(0x50254), 0x9ead8, '@0x50254 -> LoadGbm');
  // Callers sit on CharMenu paths (same frame as the 83 B portraits).
  for (const c of [0x5042c, 0x5096c, 0x509c8, 0x50d70]) {
    assert.equal(guestBranchTarget(c), 0x50200, `@${c.toString(16)} -> costume loader @0x50200`);
  }
  const SHELLS27 = ['df2122_0', 'df2138_0', 'df2139_0', 'df2140_0', 'df2141_0', 'df2142_0', 'df2143_0', 'df2144_0', 'df2145_0', 'df2146_0', 'df2147_0', 'df2148_0', 'df2149_0', 'df2150_0', 'df2151_0', 'df2152_0', 'df2153_0', 'df2154_0', 'df2155_0', 'df2156_0', 'df2157_0', 'df2158_0', 'df2159_0', 'df2161_0', 'df2162_0', 'df2163_0', 'df2164_0', 'df2199_0'];
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 2010 + k)),
    SHELLS27,
    'R14 static range 2010..2265 admits the 27 A shells + df2199_0 (2138+61)',
  );
  for (const a of SHELLS27) assert.ok(ASET.has(a), `${a} is bucket A today`);
  // No draw: +0x3e8 handle readers are destructors / byte getters, never a blit.
  assert.equal(guestW32(0x5afbc), 0xe59063e8, '@0x5afbc ldr r6,[r0,#0x3e8] (free path)');
  assert.equal(guestW32(0x5dcbc), 0xe59063e8, '@0x5dcbc ldr r6,[r0,#0x3e8] (free path)');
  assert.equal(guestW32(0xab658), 0xe12fff1e, '@0xab658 bx lr (callee is a stub, not a draw)');
  // Verdict recorded, NOT applied: REACHABLE-UNPROVEN. A keeps all 27.
  const r = routesFix.routes.find((x) => x.id === 'R14-costume-shell');
  assert.deepEqual(r.aHitsStatic, SHELLS27, 'fixture R14 static hits match');
  assert.equal(r.verdict[0], 'R', 'R14 verdict is REACHABLE-UNPROVEN, not a move');
});

test('rop4 tokenroutes: R17 a1-shell route pins + same 27 A shells, handle freed not drawn', () => {
  assert.equal(guestW32(0xa1c94), 0xe7d40003, '@0xa1c94 ldrb r0,[r4,r3] (char-table byte +0x1848)');
  assert.equal(guestW32(0xa1c98), 0xe2800e86, '@0xa1c98 add r0,#0x860');
  assert.equal(guestW32(0xa1c9c), 0xe280000c, '@0xa1c9c add #0xc (-> 0x86c = 2156)');
  assert.equal(guestBranchTarget(0xa1ca0), 0x9ead8, '@0xa1ca0 -> LoadGbm');
  assert.equal(guestBranchTarget(0xa2a4c), 0xa1c5c, '@0xa2a4c -> a1-shell loader');
  assert.equal(guestBranchTarget(0xa35cc), 0xa1c5c, '@0xa35cc -> a1-shell loader');
  // UNSIGNED table byte: 2156..2411. A shells inside: 2156..2159, 2161..2164
  // (2122 and 2138..2155 sit below the unsigned range; 2160/2165/2166 served).
  const SHELLS8 = ['df2156_0', 'df2157_0', 'df2158_0', 'df2159_0', 'df2161_0', 'df2162_0', 'df2163_0', 'df2164_0', 'df2199_0'];
  assert.deepEqual(
    inA(Array.from({ length: 256 }, (_, k) => 2156 + k)),
    SHELLS8,
    'R17 static range 2156..2411 admits 8 A shells + df2199_0 (2156+43)',
  );
  for (const a of SHELLS8) assert.ok(ASET.has(a), `${a} is bucket A today`);
  // The filled cell [struct+#0x9c] is released, not drawn.
  assert.equal(guestW32(0xa1950), 0xe590009c, '@0xa1950 ldr r0,[r0,#0x9c]');
  assert.equal(guestBranchTarget(0xa195c), 0x9ea8c, '@0xa195c -> struct-op (free), NOT a blit');
  const r17 = routesFix.routes.find((x) => x.id === 'R17-a1-shell');
  assert.deepEqual(r17.aHitsStatic, SHELLS8, 'fixture R17 static hits match');
});

/* ---------------- R16/R18: c40-shell (no static caller) + minimap (2199 static-only) ---------------- */

test('rop4 tokenroutes: R16 c40-shell pins but fn @0xc4470 has no static caller', () => {
  assert.equal(guestW32(0xc389c), 0xe1d008d8, '@0xc389c ldrsb r0,[r0,#0x88] (SIGNED struct byte)');
  assert.equal(guestW32(0xc40d0), 0xe2800e85, '@0xc40d0 add r0,#0x850');
  assert.equal(guestW32(0xc40d4), 0xe280000a, '@0xc40d4 add #0xa (-> 2138)');
  assert.equal(guestBranchTarget(0xc40d8), 0x9ead8, '@0xc40d8 -> LoadGbm (2138+b)');
  assert.equal(guestW32(0xc40f0), 0xe2800e86, '@0xc40f0 add r0,#0x860');
  assert.equal(guestW32(0xc40f4), 0xe2800003, '@0xc40f4 add #3 (-> 2147)');
  assert.equal(guestBranchTarget(0xc40f8), 0x9ead8, '@0xc40f8 -> LoadGbm (2147+b)');
  assert.equal(guestBranchTarget(0xc4540), 0xc4088, '@0xc4540 -> c40-shell loader');
  // Static range admits the same 27 A shells — but the enclosing fn @0xc4470
  // (push @0xc4470) has no B/BL caller binary-wide: vtable-or-dead. No move.
  const r = routesFix.routes.find((x) => x.id === 'R16-c40-shell');
  assert.equal(r.verdict[0], 'R', 'R16 is REMAINDER, not a move');
});

test('rop4 tokenroutes: R18 minimap pins — static admits df2199_0, observed strip does not', () => {
  assert.equal(guestW32(0xb41d8), 0xe2810d22, '@0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, '@0xb41dc add #0xc (-> 0x88c = 2188)');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, '@0xb41e0 -> LoadGbm');
  assert.equal(guestW32(0xb48dc), 0xe1d418d4, '@0xb48dc ldrsb r1,[r4,#0x84] (table byte b)');
  assert.equal(guestW32(0xb48e0), 0xe3510000, '@0xb48e0 cmp r1,#0 (guard b > 0)');
  assert.equal(guestW32(0xb48e8), 0xe2411001, '@0xb48e8 sub r1,#1');
  assert.equal(guestBranchTarget(0xb48f0), 0xb41d8, '@0xb48f0 -> LoadMiniMapImg (2188+b-1)');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, '@0xb48fc mov r1,#7 (fixed 2195)');
  assert.equal(guestBranchTarget(0xb4900), 0xb41d8, '@0xb4900 -> LoadMiniMapImg (fixed)');
  // Signed b in 1..127: 2187..2314. df2199_0 = 2188+11 needs b=12.
  assert.deepEqual(inA(Array.from({ length: 128 }, (_, k) => 2187 + k)), ['df2199_0'], 'R18 static range admits exactly df2199_0 (b=12)');
  // Observed: the staged strip is exactly 2188..2194 + fixed 2195 (b in 1..7).
  for (const id of [2188, 2189, 2190, 2191, 2192, 2193, 2194, 2195]) {
    assert.ok(!ASET.has(`df${id}_0`), `df${id}_0 not bucket A (strip member)`);
  }
  assert.ok(ASET.has('df2199_0'), 'df2199_0 stays bucket A (REACHABLE-UNPROVEN via b=12, unobserved, no draw)');
});

/* ---------------- R19: UI-text 1886+slot (def-slot model re-derived) ---------------- */

test('rop4 tokenroutes: R19 ui-text route pins + cited-slot re-derivation leaves 2 A-chrome loader-cited', () => {
  // Callers pass container base 1886 and def = wire+1945.
  assert.equal(guestW32(0x49484), 0xe3a0ce75, '@0x49484 mov ip,#0x750');
  assert.equal(guestW32(0x49490), 0xe28cc00e, '@0x49490 add ip,#0xe (-> 0x75e = 1886)');
  assert.equal(guestW32(0x4a08c), 0xe2833e79, '@0x4a08c add r3,#0x790 (1945 base lo)');
  assert.equal(guestW32(0x4a090), 0xe2833009, '@0x4a090 add r3,#9 (1945 base hi)');
  // Merger takes r1 = saved 1886 + table halfword.
  assert.equal(guestW32(0xcb254), 0xe59d3004, '@0xcb254 ldr r3,[sp,#4] (saved 1886)');
  assert.equal(guestW32(0xcb258), 0xe1a01802, '@0xcb258 lsl r1,r2,#0x10');
  assert.equal(guestW32(0xcb25c), 0xe0831841, '@0xcb25c add r1,r3,r1,asr#16');
  assert.equal(guestBranchTarget(0xcb260), 0x9ea64, '@0xcb260 -> LoadGbmMerger');
  // Re-derive the cited-slot set from def raw bytes (not trusted): every slot
  // value any def record cites, WITH the citing wire. def = wire+1945.
  const cited = new Set();
  const citingWire = new Map();
  for (let w = 0; w <= 173; w += 1) {
    const dn = `df${1945 + w}_0`;
    if (!byName.has(dn)) continue;
    const bytes = readRaw(dn);
    const n = bytes[1];
    assert.ok(bytes.length >= 2 + 2 * n, `def ${dn} holds ${n} slots`);
    for (let i = 0; i < n; i += 1) {
      const s = bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8);
      cited.add(s);
      if (!citingWire.has(s)) citingWire.set(s, []);
      citingWire.get(s).push(w);
    }
  }
  assert.ok(cited.size > 40, `cited slots ${cited.size} (nontrivial union)`);
  // A-chrome ids -> slots.
  const aChrome = [...ASET].map((a) => parseInt(a.slice(2), 10)).filter((id) => id >= 1886 && id <= 1944);
  assert.equal(aChrome.length, 19, 'A chrome 19/19');
  const uncited = aChrome.filter((id) => !cited.has(id - 1886)).map((id) => `df${id}_0`).sort();
  assert.deepEqual(uncited, ['df1894_0', 'df1943_0'], 'slots 8/57 cited by NO def (df1894_0/df1943_0 unreachable via R19)');
  const citedA = aChrome.filter((id) => cited.has(id - 1886)).map((id) => `df${id}_0`).sort();
  assert.deepEqual(citedA, ['df1891_0', 'df1900_0', 'df1903_0', 'df1904_0', 'df1905_0', 'df1906_0', 'df1907_0', 'df1909_0', 'df1911_0', 'df1920_0', 'df1922_0', 'df1923_0', 'df1929_0', 'df1934_0', 'df1937_0', 'df1940_0', 'df1942_0'], '17 A-chrome loader-cited (slots 5/14/17-21/23/25/34/36/37/43/48/51/54/56)');
  // Framed-wire check per slot: NO wire citing any A-chrome slot has a FRAMED
  // blob comp — loader-cited, never drawn. (Framed comps are the draw paths.)
  const framedWires = new Set();
  for (const sc of wiresFix.scenes) {
    for (const c of sc.comps) if (c.frames > 0) framedWires.add(c.wire);
  }
  for (const a of citedA) {
    const slot = parseInt(a.slice(2), 10) - 1886;
    const framed = (citingWire.get(slot) || []).filter((w) => framedWires.has(w));
    assert.deepEqual(framed, [], `${a} (slot ${slot}, wires [${citingWire.get(slot)}]): no framed citing wire`);
  }
  // So the 17 are REACHABLE-UNPROVEN (loader, not draw). No move.
  const r = routesFix.routes.find((x) => x.id === 'R19-uitext');
  assert.deepEqual(r.aHitsStatic, citedA, 'fixture R19 static hits match');
});

/* ---------------- R20/R21/R22: UM routes (all disjoint from A) ---------------- */

test('rop4 tokenroutes: R20 UM-wrapper index 0..12 at all 56 call sites -> assets 1582..1594 (served)', () => {
  assert.equal(guestW32(0x4f8dc), 0xe2810e62, '@0x4f8dc add r0,r1,#0x620 (1568)');
  assert.equal(guestW32(0x4f8e0), 0xe280000e, '@0x4f8e0 add #0xe (-> 0x62e = 1582)');
  assert.equal(guestBranchTarget(0x4f8e4), 0xd2a80, '@0x4f8e4 -> UM_LoadRes');
  assert.equal(guestW32(0x4f8f8), 0xe354000c, '@0x4f8f8 cmp r4,#0xc (jump-table bound: index <= 12)');
  // Every static caller passes an index in 0..12 (mov words pinned per site).
  const vals = new Set();
  for (const [site, pin] of Object.entries(umCallersFix)) {
    if (pin.kind === 'loop0to12') {
      assert.equal(guestW32(0x4fa38), 0xe351040d, 'loop bound cmp r1,#0xd000000 @0x4fa38 (13 iterations: r1 in 0..12)');
      for (let k = 0; k <= 12; k += 1) vals.add(k);
      continue;
    }
    assert.equal(guestW32(parseInt(pin.movAddr, 16)), parseInt(pin.movWord, 16), `${site}: mov r1,${pin.r1} word pins`);
    vals.add(pin.r1);
  }
  assert.deepEqual([...vals].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 'R20 index domain exactly 0..12');
  const got = [...vals].map((v) => 1582 + v);
  assert.deepEqual(inA(got), [], 'R20 assets 1582..1594 hold no A id');
  for (const id of got) assert.ok(!UNREF.has(`df${id}_0`), `df${id}_0 served (not unreferenced)`);
});

test('rop4 tokenroutes: R21 UM-opcase (1480+s8) + R22 UM-scene (172+v) disjoint from A', () => {
  // R21: jump table on r3 (cmp #8), case 0 loads UM(0x5c0+8+r1) = 1480 + script s8.
  assert.equal(guestW32(0x80db8), 0xe3530008, '@0x80db8 cmp r3,#8 (9 cases)');
  assert.equal(guestW32(0x80dbc), 0x908ff103, '@0x80dbc addls pc (jump table)');
  assert.equal(guestW32(0x8840c), 0xe1d51dd7, '@0x8840c ldrsb r1,[r5,#0xd7] (SIGNED script byte)');
  assert.equal(guestBranchTarget(0x88424), 0x80d9c, '@0x88424 -> UM-opcase fn');
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 1352 + k)), [], 'R21 range 1352..1607 holds no A id (A ends 1351, resumes 1704)');
  // R22: Scene::LoadScene UM(0xac + v) = 172 + op80 target (VM-guarded 0..310).
  assert.equal(guestW32(0xab508), 0xe28800ac, '@0xab508 add r0,r8,#0xac (172+v)');
  assert.equal(guestBranchTarget(0xab50c), 0xd2a80, '@0xab50c -> UM_LoadRes');
  assert.deepEqual(inA(Array.from({ length: 311 }, (_, k) => 172 + k)), [], 'R22 range 172..482 holds no A id');
  // R11 scene-bg UM + R12 route-bg share base 484 with signed bytes.
  assert.equal(guestBranchTarget(0xab558), 0xaac30, '@0xab558 -> Map::LoadMapImage (UM 0x1e4+s8bg per scenerender verdict)');
  assert.equal(guestW32(0x82ce8), 0xe1d700d9, '@0x82ce8 ldrsb r0,[r7,#9] (SIGNED)');
  assert.equal(guestW32(0x82cec), 0xe2800f79, '@0x82cec add r0,#0x1e4 (484)');
  assert.equal(guestBranchTarget(0x82cf0), 0x9ead8, '@0x82cf0 -> LoadGbm');
  assert.deepEqual(inA(Array.from({ length: 256 }, (_, k) => 356 + k)), [], '484+s8 range 356..611 holds no A id');
});

/* ---------------- room batch R7/R8/R9/R10 pins ---------------- */

test('rop4 tokenroutes: R7/R8/R9/R10 room-batch layer pins (bases 614/1262/1460/1481)', () => {
  // Layer 1: img = H+0x264+2 = 614, def = H+0x3a8+2 = 938.
  assert.equal(guestW32(0xbd038), 0xe2803f99, '@0xbd038 add r3,+0x264 (612)');
  assert.equal(guestW32(0xbd03c), 0xe2802fea, '@0xbd03c add r2,+0x3a8 (936)');
  assert.equal(guestW32(0xbd040), 0xe2822002, '@0xbd040 add r2,#2 (-> 938)');
  assert.equal(guestW32(0xbd044), 0xe2833002, '@0xbd044 add r3,#2 (-> 614)');
  assert.equal(guestBranchTarget(0xbd06c), 0xcb094, '@0xbd06c -> SP_LoadSpriteRes (614+H)');
  // Layer 2: img = H+0x4e0+0xe = 1262, def = H+0x550+1 = 1361.
  assert.equal(guestW32(0xbd130), 0xe2803e4e, '@0xbd130 add r3,+0x4e0 (1248)');
  assert.equal(guestW32(0xbd134), 0xe2802e55, '@0xbd134 add r2,+0x550 (1360)');
  assert.equal(guestW32(0xbd13c), 0xe283300e, '@0xbd13c add r3,#0xe (-> 1262)');
  assert.equal(guestBranchTarget(0xbd164), 0xcb094, '@0xbd164 -> SP_LoadSpriteRes (1262+H)');
  // Layer 3 raw: UM(H+0x5c0+9) = 1481+H; then SP def 1470+H / img 1460+H.
  assert.equal(guestW32(0xbd260), 0xe2800d17, '@0xbd260 add r0,+0x5c0 (1472)');
  assert.equal(guestW32(0xbd264), 0xe2800009, '@0xbd264 add #9 (-> 1481)');
  assert.equal(guestBranchTarget(0xbd268), 0xd2a80, '@0xbd268 -> UM_LoadRes (1481+H)');
  assert.equal(guestW32(0xbd29c), 0xe286365b, '@0xbd29c add r3,+0x5b00000');
  assert.equal(guestW32(0xbd2a4), 0xe283280e, '@0xbd2a4 add r2,+0xe0000 (-> def 1470+H)');
  assert.equal(guestW32(0xbd2a8), 0xe2833701, '@0xbd2a8 add r3,+0x40000 (-> img 1460+H)');
  assert.equal(guestW32(0xbd2b4), 0xe1a02842, '@0xbd2b4 asr r2 (signed H)');
  assert.equal(guestW32(0xbd2b8), 0xe1a03843, '@0xbd2b8 asr r3');
  assert.equal(guestBranchTarget(0xbd2bc), 0xcb094, '@0xbd2bc -> SP_LoadSpriteRes (1460+H)');
  // Token domains are map data (d2818 halfwords) — finite; the C test above
  // already proves the 614/1262/1460 unions cite no A record. 1481+H needs
  // H>=223 for A: no map evidence (observed par keys are single digits).
  assert.deepEqual(inA([1481, 1490]), [], 'R10 low edge 1481..1490 holds no A id');
});

/* ---------------- remainder + B bonus + fixture consistency ---------------- */

test('rop4 tokenroutes: B bonus — close/cutin observed domains stay inside B portraits', () => {
  const BSET = new Set(bucketsFix.buckets.B.map((r) => r.asset));
  // Move BACK to 113 means the help illustration df2131_0 was un-staged (it
  // left B for nowServed with the (2,25) Help frame build, f79ea1d).
  assert.equal(BSET.size, 109, 'bucket B pins 109 (precondition; was 112 until audit H6 staged the three cursor records df1876_0..df1878_0 out of B [tick-fix]; was 113 / 121; the eight minimap pictures then the help illustration df2131_0 staged out of B)');
  for (const t of observedFix.ops['69'].t0) assert.ok(BSET.has(`df${531 + t}_0`), `op69 t0=${t} -> df${531 + t}_0 in B`);
  for (const t of observedFix.ops['63'].t0) assert.ok(BSET.has(`df${599 + t}_0`), `op63 t0=${t} -> df${599 + t}_0 in B`);
  for (const t of observedFix.ops['64'].t0) assert.ok(BSET.has(`df${599 + t}_0`), `op64 t0=${t} -> df${599 + t}_0 in B`);
});

test('rop4 tokenroutes: routes.json is consistent with the computed verdicts', () => {
  assert.equal(routesFix.format, 'roomofprey4-tokenroutes-v1', 'routes fixture format');
  assert.equal(routesFix.routes.length, 27, '27 routes enumerated (R1-R27)');
  assert.equal(routesFix.bucketC[0], 'C', 'C verdict stated first in fixture');
  const empty = routesFix.routes.filter((r) => String(r.verdict).startsWith('PROVEN-EMPTY')).map((r) => r.id).sort();
  assert.deepEqual(empty, ['R1-evt', 'R11-scenebg-UM', 'R12-routebg', 'R2-eye', 'R20-UM-wrapper', 'R21-UM-opcase', 'R22-UM-scene', 'R24-gauge', 'R25-font', 'R26-cursor', 'R27-fixed', 'R5-portrait-signed', 'R6-char-table', 'R7-roomA', 'R8-roomB', 'R9-roomC'].sort(), 'proven-empty set');
  const reproven = routesFix.routes.filter((r) => String(r.verdict).startsWith('REACHABLE-UNPROVEN')).map((r) => r.id).sort();
  assert.deepEqual(reproven, ['R14-costume-shell', 'R17-a1-shell'], 'reachable-unproven set (R3/R4/R18/R19 are OBSERVED-EMPTY with static tails)');
  const observed = routesFix.routes.filter((r) => String(r.verdict).startsWith('OBSERVED-EMPTY')).map((r) => r.id).sort();
  assert.deepEqual(observed, ['R10-roomC-raw', 'R18-minimap', 'R19-uitext', 'R3-cutin', 'R4-close'], 'observed-empty set');
  const rem = routesFix.routes.filter((r) => String(r.verdict).startsWith('REMAINDER')).map((r) => r.id).sort();
  assert.deepEqual(rem, ['R13-mapbg-dead', 'R15-shell-dead', 'R16-c40-shell', 'R23-UM-struct'], 'remainder set');
  // No route claims a bucket move: A/C tallies untouched. B and U move only
  // under the staging jobs that retire it (argrole-23: U 38 -> 15; the gauge
  // strips: U 15 -> 13; the df2120 digit strip: B 122 -> 121); this job still
  // moves nothing itself.
  assert.deepEqual(
    [bucketsFix.buckets.B.length, bucketsFix.buckets.A.length, bucketsFix.buckets.C.length, bucketsFix.buckets.U.length],
    [109, 248, 0, 13],
    'partition 109/248/0/13 (was 112/248/0/13 before H6 moved the cursor trio to served [tick-fix]) — this job moves nothing, it reports (U holds 7 CG + 6 banners; B lost the df2120 digit strip, the eight minimap pictures, then the help illustration df2131_0 — move back means df2131_0 un-staged)',
  );
});
});
