/** GAME-PACK 4 (RoP4) C4 supplier RECHECK under the audited QTE-verdict sink.
 *
 * Owns: this file + tests/fixtures/rop4-c4recheck/**.
 * READS (never writes): src/game/rop4/*, .analysis/rop4/** (evidence disasm),
 *   tests/fixtures/rop4-scenario/. No browser, no src/ writes, no VM diff.
 * No image access. Sibling files (rop4-item3/qtecond/evtidx/roots/buygate,
 * tests/headless/**, STATUS.md) are read-only or untouched.
 *
 * Context: the first C4 search proved scene-48 C4 has no LOCAL dispatcher
 * (no tap: map 26 empty; op35 only {1,2}; zero op38/34/41/44/45/46 sites on
 * 48). The QTE-verdict audit then showed a verdict id IS a cond-bank row
 * (op38 @0x8b6e4 -> verdict @0x8ad98 -> CheckAndDoEvent @0x88eb8 ->
 * DoEvent @0xa0010 -> getToken @0x9fa74). This job re-asks the search under
 * that sink: is the cond-bank index scene-local or global, and does any
 * corpus-wide verdict carry 4?
 *
 * Finding (pinned below): SCENE-LOCAL. The deciding address is @0xa003c
 * (`add r0, r0, #0x18`): DoEvent takes the COND bank from its own `this`
 * (the EventMgr singleton, passed through unchanged @0x88ec8), never from
 * the verdict id — and the id is a lone signed byte with no scene field
 * (sxtb @0x8ad88-90, `mov r2, r5` @0xa0040). One bank set is open at a time
 * (open @0xa0e04 closes first @0xa0e10, then rebuilds cond/func/strings).
 * Verdict dispatch @0x8ad98 is synchronous inside Process, and getToken
 * @0xa0044 precedes doEvent @0xa0064, so resolution completes before any
 * op80 the chunk itself fires. A verdict on scene X can only ever dispatch
 * X's cond bank. Corpus-wide 4-carriers (scene8/51 QTE WIN, scene86/88 +
 * sys377 op35 tails) all live in other banks. Scene-48 C4 still has no
 * supplier: the earlier verdict HARDENS (dead is the finding; none invented).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');
const NAT = path.join(ROOT, '.analysis', 'rop4', 'native');
const readText = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const own = JSON.parse(readText(
  path.join(__dirname, 'fixtures', 'rop4-c4recheck', 'c4recheck.json')));

function units() {
  const out = [];
  for (const [id, rec] of scenario.byScene) out.push({ unit: `scene${id}`, rec });
  for (const [id, rec] of scenario.bySystem) out.push({ unit: `sys${id}`, rec });
  return out;
}

function funcOps(rec, label) {
  const rows = [];
  for (const ch of (rec.functions?.chunks ?? [])) {
    let ns;
    try {
      ns = decodeRoP4Function(ch.hex, { mapId: label, chunkId: ch.id });
    } catch { continue; }
    for (const n of ns) rows.push({ func: ch.id, op: n.opcode, ops: [...n.operands] });
  }
  return rows;
}

/* ---------------- A. scene-local, with the address that resolves it ---------------- */

test('rop4 c4recheck: DoEvent indexes THIS+0x18, never the verdict id (@0xa003c decides)', () => {
  const d = readText(path.join(EV, 'disasm-battle2.txt'));
  const doe = d.slice(d.indexOf('Interpreter::DoEvent'));
  assert.match(doe, /add\s+r0, r0, #0x18/, 'COND Scripts bank = this+0x18 @0xa003c');
  assert.match(doe, /mov\s+r2, r5/, 'verdict id -> getToken index only @0xa0040 (no scene field)');
  assert.match(doe, /bl\s+#0x9fa74/, 'getToken @0xa0044 precedes doEvent @0xa0064');
  assert.match(doe, /bl\s+#0x9fc94/, 'doEvent @0xa0064 (resolution before any op80 the chunk fires)');
});

test('rop4 c4recheck: CheckAndDoEvent passes its own EventMgr* through (@0x88eb8-88ec8)', () => {
  const misc = readText(path.join(EV, 'disasm-misc.txt'));
  const c = misc.slice(misc.indexOf('EventMgr::CheckAndDoEvent'));
  assert.match(c, /mov\s+r1, r2/, 'id forwarded @0x88ec0');
  assert.match(c, /mov\s+r4, r0/, 'this saved @0x88ec4 (r0 NOT replaced)');
  assert.match(c, /bl\s+#0xa0010/, 'DoEvent @0x88ec8 with r0 = EventMgr*');
});

test('rop4 c4recheck: Process dispatches the verdict synchronously on EventMgr (@0x8ad8c-98)', () => {
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /lsl\s+r2, r5, #0x18/, 'sxtb high half: verdict is one signed byte @0x8ad88');
  assert.match(proc, /asr\s+r2, r2, #0x18/, 'sxtb low half @0x8ad90 (no room for a scene tag)');
  assert.match(proc, /mov\s+r0, r4/, 'this = EventMgr restored @0x8ad8c');
  assert.match(proc, /mvn\s+r1, #0/, 'trigger -1 @0x8ad94');
  assert.match(proc, /bl\s+#0x88eb8/, 'CheckAndDoEvent @0x8ad98 before any LoadScene can intervene');
});

test('rop4 c4recheck: one bank set open at a time (open closes first @0xa0e04-0e10)', () => {
  const open = readText(path.join(NAT, 'disasm-open.txt'));
  const o = open.slice(open.indexOf('Interpreter::open'));
  assert.match(o, /bl\s+#0xa0b70/, 'close runs first @0xa0e10');
  assert.match(o, /add\s+r0, r4, #0x18/, 'cond bank rebuilt @0xa0eec');
  assert.match(o, /bl\s+#0xa04f4/, 'Scripts::init @0xa0ef0/@0xa0f08 (cond + func)');
  assert.match(o, /000a0f04\s+add\s+r0, r4, #4/, 'func bank rebuilt @0xa0f04');
  assert.match(o, /add\s+r0, r4, #0x2c/, 'strings rebuilt @0xa0f14');
  const interp = readText(path.join(NAT, 'disasm-interpreter.txt'));
  const close = interp.slice(interp.indexOf('Interpreter::stopScript'));
  void close;
  const init = interp.slice(interp.indexOf('Interpreter::Scripts::init'));
  assert.match(init, /str\s+r3, \[r7\]/, 'cond count stored @0xa0514 (per-open count bounds every verdict)');
});

/* ---------------- B. corpus-wide 4-carrier census ---------------- */

test('rop4 c4recheck: corpus totals reproduce the committed census (125/31/311)', () => {
  const rows = [];
  for (const { rec, unit } of units()) rows.push(...funcOps(rec, unit));
  assert.equal(rows.filter((r) => r.op === 38).length, own.totals.op38);
  assert.equal(rows.filter((r) => r.op === 34).length, own.totals.op34);
  assert.equal(rows.filter((r) => r.op === 35).length, own.totals.op35);
});

test('rop4 c4recheck: every corpus-wide 4-carrier pinned (op38 WIN=da idx4, LOSE=db idx5; op34 WIN=idx2 LOSE=idx3)', () => {
  const got38 = [];
  const got34 = [];
  const got35 = [];
  for (const { rec, unit } of units()) {
    for (const r of funcOps(rec, unit)) {
      if (r.op === 38 && (r.ops[4] === 4 || r.ops[5] === 4)) {
        got38.push({ unit, func: r.func, ops: r.ops, win: r.ops[4], db: r.ops[5] });
      }
      if (r.op === 34 && (r.ops[2] === 4 || r.ops[3] === 4)) got34.push({ unit, func: r.func, ops: r.ops });
      if (r.op === 35 && r.ops[0] === 4) got35.push({ unit, func: r.func, ops: r.ops });
    }
  }
  const norm = (l) => [...l].sort((a, b) => (`${a.unit} ${a.func}`).localeCompare(`${b.unit} ${b.func}`));
  assert.deepEqual(norm(got38), norm(own.fourCarriers.op38), 'op38 4-carriers: scene8/51 F3 WIN only');
  assert.deepEqual(norm(got34), norm(own.fourCarriers.op34), 'op34 4-carriers: none corpus-wide');
  assert.deepEqual(norm(got35), norm(own.fourCarriers.op35), 'op35[4]: scene86/88 + sys377 only');
  assert.ok(!got38.some((r) => r.unit === 'scene48'), 'no 4-carrier on scene 48');
  assert.ok(!got34.some((r) => r.unit === 'scene48'), 'no 4-carrier on scene 48');
  assert.ok(!got35.some((r) => r.unit === 'scene48'), 'no 4-carrier on scene 48');
});

test('rop4 c4recheck: scene-48 census reproduces the first search (zeros + op35{1,2})', () => {
  const s48 = scenario.byScene.get(48);
  assert.equal(s48.conditions.count, own.scene48.condCount);
  assert.equal(s48.functions.chunks.length, own.scene48.funcCount);
  assert.equal(s48.conditions.chunks.find((c) => c.id === 4).hex, own.scene48.c4hex);
  const rows = funcOps(s48, 'scene48');
  for (const op of [38, 34, 41, 44, 45, 46]) {
    assert.equal(rows.filter((r) => r.op === op).length, 0, `zero op${op} sites on 48`);
  }
  assert.deepEqual(
    rows.filter((r) => r.op === 35).map((r) => [r.func, r.ops]),
    own.scene48.op35,
  );
});

/* ---------------- C. C4 verdict: no supplier (hardens, not reopens) ---------------- */

test('rop4 c4recheck: scene-48 C4 still has no supplier under the audited sink', () => {
  const s48 = scenario.byScene.get(48);
  assert.equal(resolveEvtIdx(s48, 4).status, 'chunk', 'C4 would resolve IF dispatched (bound passes)');
  assert.deepEqual(condFuncRefs(s48, 4).map((r) => r.func), [own.scene48.c4func]);
  // The edge itself is real: F4 ends op80[46]@93 (pinned, not invented).
  const f4 = s48.functions.chunks.find((c) => c.id === own.scene48.c4func);
  const tail = decodeRoP4Function(f4.hex, { mapId: 48, chunkId: 4 }).at(-1);
  assert.equal(tail.opcode, own.scene48.f4tail[0]);
  assert.deepEqual([...tail.operands], own.scene48.f4tail[1]);
  assert.equal(tail.offset, own.scene48.f4tail[2]);
  // Every corpus-wide 4-carrier resolves in its HOST bank only (scene-local,
  // section A): none names scene 48, and no scene-48 site emits 4.
  for (const c of own.fourCarriers.op38) assert.notEqual(c.unit, 'scene48');
});

test('rop4 c4recheck: the two verdict-4s open no road (their C4->F4 chunks hold no op80)', () => {
  for (const [sid, fid] of [[8, 4], [51, 4]]) {
    const rec = scenario.byScene.get(sid);
    const ch = rec.functions.chunks.find((c) => c.id === fid);
    const ops = decodeRoP4Function(ch.hex, { mapId: sid, chunkId: fid }).map((n) => n.opcode);
    assert.ok(!ops.includes(80), `scene${sid} F4 (verdict-4 target) holds no op80`);
  }
  assert.equal(own.verdict4onward.scene8F4hasOp80, false);
  assert.equal(own.verdict4onward.scene51F4hasOp80, false);
});

/* ---------------- D. the other five edges into 46: no status change ---------------- */

test('rop4 c4recheck: no five-edge gate head is verdict-supplied on its own unit', () => {
  const specs = [
    { key: '25', need: 25 },
    { key: '39', need: 39 },
    { key: '53', need: 53 },
    { key: '61', need: 61 },
  ];
  for (const { key, need } of specs) {
    const rec = scenario.byScene.get(Number(key));
    const verdictIds = new Set();
    const rows = funcOps(rec, `scene${key}`);
    for (const r of rows) {
      if (r.op === 38) { verdictIds.add(r.ops[4]); verdictIds.add(r.ops[5]); }
      if (r.op === 34) { verdictIds.add(r.ops[2]); verdictIds.add(r.ops[3]); }
    }
    const pinned = own.edges[key];
    assert.deepEqual([...verdictIds].sort((a, b) => a - b), [...pinned.verdictIds].sort((a, b) => a - b),
      `scene ${key} verdict-id set pinned`);
    assert.ok(!verdictIds.has(pinned.neededCond),
      `scene ${key}: needed C${pinned.neededCond} is not verdict-dispatched (need=${need})`);
    assert.equal(pinned.verdictSuppliesHead, false);
  }
  const sys = scenario.bySystem.get(347);
  const sysRows = funcOps(sys, 'sys347');
  assert.ok(!sysRows.some((r) => r.op === 38 || r.op === 34 || r.op === 35 || r.op === 41),
    'sys347 has no verdict/tail/route launcher at all');
  assert.equal(own.edges.sys347.verdictSuppliesHead, false);
});
