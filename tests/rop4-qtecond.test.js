/** GAME-PACK 4 (RoP4) QTE verdict -> cond-index mapping: AUDITED, and
 * scene-1 F44(27,28) CAN dispatch cond 27 on WIN (map-1 exit alive).
 *
 * Owns: this file + tests/fixtures/rop4-qtecond/**.
 * READS (never writes): src/game/rop4/*, .analysis/rop4/** (evidence disasm),
 *   tests/fixtures/rop4-{scenario,verdicts}/, sibling evtidx/verdicts tests.
 * No browser, no src/ writes, no VM diff. No image access.
 *
 * The one caveat the dead-gate finding was filed with (verdict -> cond-index
 * mapping PROBABLE only) is settled here from the binary, one address per
 * step: the sampled verdict number lands in the SAME CheckAndDoEvent ->
 * DoEvent -> getToken sink as every tap/minigame verdict, and getToken
 * bounds it as a COND-bank row. F44 (scene 1, op38 [80,48,1,3,27,28]) is in
 * the tap+op35 closure, so WIN -> 27 -> C27 -> F45 -> switch 39 -> C11/F30
 * -> scene 22 fires in the original. The port's dead verdict is wrong.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, decodeRoP4Function, decodeRoP4Condition } from '../src/game/rop4/scenario.js';
import { resolveEvtIdx, condFuncRefs } from '../src/game/rop4/events4.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf, colAniOf, findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { qteVerdictEvent } from './fixtures/rop4-verdicts/verdict-map.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const EV = path.join(ROOT, '.analysis', 'rop4', 'spec-minigames', 'evidence');
const NAT = path.join(ROOT, '.analysis', 'rop4', 'native');
const SEND = path.join(ROOT, '.analysis', 'rop4', 'spec-endings', '_dis_doEvent.txt');
const readText = (p) => fs.readFileSync(p, 'utf8');
const scenario = loadRoP4Scenario(JSON.parse(readText(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'))));
const own = JSON.parse(readText(
  path.join(__dirname, 'fixtures', 'rop4-qtecond', 'qtecond.json')));
const s1 = scenario.byScene.get(1);

/* ---------------- 1. the F44 site + its pair ---------------- */

test('rop4 qtecond: scene-1 F44 is op38 [80,48,1,3,27,28], pair (27,28)', () => {
  const f44 = s1.functions.chunks.find((c) => c.id === own.f44.func);
  assert.equal(f44.hex, own.f44.hex);
  assert.equal(f44.position, own.f44.position);
  const b = Buffer.from(f44.hex, 'hex');
  assert.equal(b[0], 38, 'F44 opens with op38');
  assert.deepEqual([...b.subarray(1, 7)], own.f44.ops);
  assert.equal(own.f44.da, 27);
  assert.equal(own.f44.db, 28);
  // Only scene-1 QTE site whose pair covers 27 (scan every op38 da/db).
  const pairs = [];
  for (const ch of s1.functions.chunks) {
    if (!ch.hex || Buffer.from(ch.hex, 'hex')[0] !== 38) continue;
    const ops = [...Buffer.from(ch.hex, 'hex').subarray(1, 7)];
    pairs.push({ func: ch.id, da: ops[4], db: ops[5] });
  }
  assert.deepEqual(pairs, [
    { func: 43, da: 22, db: 23 },
    { func: 44, da: 27, db: 28 },
    { func: 49, da: 29, db: 30 },
  ]);
  assert.equal(pairs.filter((p) => p.da === 27 || p.db === 27).length, 1);
});

/* ---------------- 2. F44 is reachable (tap + op35 closure, no verdicts) ---------------- */

test('rop4 qtecond: F44 in tap+op35 closure via F9[24] and F10[26]; F45 out', () => {
  const hosts = new Map();
  for (const ch of s1.functions.chunks) {
    for (const n of decodeRoP4Function(ch.hex, { mapId: 1, chunkId: ch.id })) {
      if (n.opcode === 35) hosts.set(`${ch.id}->${n.operands[0]}`, { func: ch.id, target: n.operands[0], offset: n.offset });
    }
  }
  for (const w of own.op35hosts) {
    assert.deepEqual(hosts.get(`${w.func}->${w.target}`), w, `op35 host F${w.func}[${w.target}] pinned`);
  }
  // Seeds: entry F1/F2 + map-0 taps (evts 6..17, domain pinned by the sibling).
  const { raw } = (() => {
    const man = JSON.parse(readText(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')));
    const rec = man.records.find((r) => r.name === 'df0_0');
    const f = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records',
      `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
    return { raw: new Uint8Array(fs.readFileSync(f)) };
  })();
  const dec = decodeRoP4MapFile(raw, { name: 'df0_0' });
  const reach = new Set([1, 2]);
  for (const p of [...doorsOf(dec), ...zonesOf(dec), ...colAniOf(dec)]) {
    if (p.evtIdx === null || p.evtIdx === undefined) continue;
    if (resolveEvtIdx(s1, p.evtIdx).status !== 'chunk') continue;
    for (const r of condFuncRefs(s1, p.evtIdx)) reach.add(r.func);
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const fid of [...reach]) {
      const ch = s1.functions.chunks.find((c) => c.id === fid);
      if (!ch) continue;
      for (const n of decodeRoP4Function(ch.hex, { mapId: 1, chunkId: fid })) {
        if (n.opcode !== 35) continue;
        try {
          for (const r of condFuncRefs(s1, n.operands[0])) {
            if (!reach.has(r.func)) { reach.add(r.func); changed = true; }
          }
        } catch { /* dangle target: not a path */ }
      }
    }
  }
  // F9 <- C7/arm0 (tap evt 7), F10 <- C7/arm3 (tap evt 7): static candidates.
  assert.ok(reach.has(9), 'F9 (op35[24] host) in closure');
  assert.ok(reach.has(10), 'F10 (op35[26] host) in closure');
  // C24 arm0 = F44 (keyword12-guarded), arm1 = F56 -> op35[26] -> C26 -> F44.
  assert.deepEqual(condFuncRefs(s1, 24).map((r) => r.func), [44, 56]);
  assert.deepEqual(condFuncRefs(s1, 26).map((r) => r.func), [44]);
  assert.ok(reach.has(44), 'F44 in tap+op35 closure (no verdicts needed to arm it)');
  assert.ok(!reach.has(45), 'F45 still out without the verdict edge (the dead-gate shape)');
});

/* ---------------- 3. the sink: verdict number IS a cond-bank row ---------------- */

test('rop4 qtecond: op38 routes da/db to the QTE latch (@0x8b6e4 -> @0xc55cc)', () => {
  const oph = readText(path.join(EV, 'disasm-op-handlers.txt'));
  const op38 = oph.slice(oph.indexOf('=== op38(QTE)'));
  assert.match(op38, /mov\s+r1, #6/, 'fetch 6 operand bytes @0x8b72c (GetFuncByteToken @0x874a4)');
  assert.match(op38, /ldrsb\s+lr, \[r4, #0xda\]/, 'da fetched @0x8b73c');
  assert.match(op38, /ldrsb\s+ip, \[r4, #0xdb\]/, 'db fetched @0x8b740');
  assert.match(op38, /stm\s+sp, \{r5, lr\}/, 'd9,da pushed @0x8b754');
  assert.match(op38, /str\s+ip, \[sp, #8\]/, 'db stacked @0x8b758');
  assert.match(op38, /bl\s+#0xc55cc/, 'QTE::init @0x8b75c');
  assert.match(op38, /strb\s+r3, \[r4, #0xba\]/, 'active flag [ev+#0xba] := 1 @0x8b764');
});

test('rop4 qtecond: latch da->+0x5b / db->+0x5c, WIN selects da (@0xc55cc/@0xc49d0)', () => {
  const qte = readText(path.join(EV, 'disasm-qte.txt'));
  const init = qte.slice(qte.indexOf('QTE::init'), qte.indexOf('QTE::proc'));
  assert.match(init, /strb\s+r0, \[r4, #0x5b\]/, 'da -> [+0x5b] @0xc5690');
  assert.match(init, /strb\s+r1, \[r4, #0x5c\]/, 'db -> [+0x5c] @0xc5694');
  assert.match(init, /strb\s+r5, \[r4, #0x6e\]/, '[+0x6e] cleared @0xc56a8');
  const g = qte.slice(qte.indexOf('getProcEvtNum'));
  assert.match(g, /ldrb\s+r3, \[r0, #0x6e\]/, 'verdict flag read @0xc49d0');
  assert.match(g, /ldrbne\s+r0, \[r0, #0x5b\]/, 'WIN -> [+0x5b] (da) @0xc49d8');
  assert.match(g, /ldrbeq\s+r0, \[r0, #0x5c\]/, 'LOSE -> [+0x5c] (db) @0xc49dc');
});

test('rop4 qtecond: Process drains then dispatches the verdict id (@0x8ad54-98)', () => {
  const evtpg = readText(path.join(EV, 'disasm-evtpg.txt'));
  const proc = evtpg.slice(evtpg.indexOf('EventMgr::Process'));
  assert.match(proc, /bl\s+#0xc5560/, 'QTE::proc @0x8ad54');
  assert.match(proc, /bl\s+#0xc49d0/, 'getProcEvtNum @0x8ad60 (sampled while latched)');
  assert.match(proc, /cmp\s+r8, #0xff/, 'still-running iff low byte 0xff @0x8ad64');
  assert.match(proc, /bl\s+#0x91cd8/, 'TimerPause @0x8ad74');
  assert.match(proc, /bl\s+#0x8482c/, 'FreeQTE @0x8ad80 destroys the latch first');
  assert.match(proc, /mvn\s+r1, #0/, 'trigger -1 @0x8ad94');
  assert.match(proc, /bl\s+#0x88eb8/, 'CheckAndDoEvent @0x8ad98 (r2 = sxtb verdict id)');
});

test('rop4 qtecond: CheckAndDoEvent passes the verdict id straight to DoEvent', () => {
  const misc = readText(path.join(EV, 'disasm-misc.txt'));
  const c = misc.slice(misc.indexOf('CheckAndDoEvent'));
  assert.match(c, /strb\s+r1, \[r0, #0xc0\]/, 'trigger -> [ev+#0xc0] @0x88ebc');
  assert.match(c, /mov\s+r1, r2/, 'event number forwarded @0x88ec0');
  assert.match(c, /bl\s+#0xa0010/, 'DoEvent @0x88ec8');
});

test('rop4 qtecond: DoEvent indexes the COND bank; getToken bounds it (the mapping)', () => {
  const battle2 = readText(path.join(EV, 'disasm-battle2.txt'));
  const d = battle2.slice(battle2.indexOf('Interpreter::DoEvent'));
  assert.match(d, /ldr\s+r3, \[r0, #0x3c\]/, 'busy guard @0xa0014');
  assert.match(d, /add\s+r0, r0, #0x18/, 'COND Scripts bank @0xa003c');
  assert.match(d, /mov\s+r2, r5/, 'verdict id -> getToken index @0xa0040');
  assert.match(d, /bl\s+#0x9fa74/, 'Scripts::getToken @0xa0044');
  assert.match(d, /bl\s+#0x9fc94/, 'doEvent @0xa0064 (same id)');
  const interp = readText(path.join(NAT, 'disasm-interpreter.txt'));
  const gt = interp.slice(interp.indexOf('Scripts::getToken'));
  assert.match(gt, /cmp\s+r3, r2/, 'idx < cond count @0x9fa7c');
  assert.match(gt, /orrs\s+r3, r3, r2, lsr #31/, 'idx >= 0 @0x9fa88');
  assert.match(gt, /beq\s+#0x9fa98/, 'miss returns 0 @0x9fa9c');
  assert.match(gt, /cmp\s+r1, r2/, 'empty chunk (offsets equal) misses @0x9fab8');
  const doe = readText(SEND);
  assert.match(doe, /bl\s+#0x9fa74/, 'doEvent re-indexes via getToken @0x9fd40 (same domain)');
  assert.match(doe, /ldr\s+r3, \[sb, #4\]/, 'funcCount bound base @0x9fd18');
  assert.match(doe, /cmp\s+r6, r3/, 'b < funcCount queues @0x9fd1c (dispatch rule)');
});

test('rop4 qtecond: trigger value cannot reroute the verdict (no code-13 in scene 1)', () => {
  // Verdict dispatches with trigger -1, taps with 2; only cond code 13 reads
  // the trigger (ldrsb @0x8be4c), and scene 1 encodes none of it.
  const codes = new Set();
  const walk = (ns) => {
    for (const n of ns) {
      if (n.kind === 'cond') codes.add(n.code);
      if (n.branches) for (const b of n.branches) walk(b);
    }
  };
  for (const c of s1.conditions.chunks) {
    walk(decodeRoP4Condition(c.hex, s1.functions.chunks.length, { mapId: 1, chunkId: c.id }));
  }
  assert.ok(!codes.has(13), `scene-1 cond codes {${[...codes].sort((a, b) => a - b)}} exclude 13`);
});

/* ---------------- 4. the answer: WIN -> 27 -> C27 -> F45 -> gate ---------------- */

test('rop4 qtecond: WIN dispatches 27 and 27 < nc with a non-empty chunk', () => {
  assert.equal(qteVerdictEvent([...own.f44.ops], true), 27, 'WIN -> da = 27');
  assert.equal(qteVerdictEvent([...own.f44.ops], false), 28, 'LOSE -> db = 28');
  assert.ok(27 < own.nc && 27 < s1.conditions.count, '27 inside getToken count bound');
  const c27 = s1.conditions.chunks.find((c) => c.id === 27);
  assert.equal(c27.hex, own.c27.hex, 'C27 non-empty (offsets differ -> getToken hits)');
  assert.equal(resolveEvtIdx(s1, 27).status, 'chunk');
  assert.deepEqual(condFuncRefs(s1, 27).map((r) => r.func), [45], 'C27 bare -> F45');
  assert.equal(resolveEvtIdx(s1, 28).status, 'chunk');
  assert.deepEqual(condFuncRefs(s1, 28).map((r) => r.func), [46], 'C28 bare -> F46 (lose arm)');
});

test('rop4 qtecond: F45 writes switch 39; C11/F30 carry it to scene 22', () => {
  const ops = [];
  for (const n of decodeRoP4Function(
    s1.functions.chunks.find((c) => c.id === 45).hex, { mapId: 1, chunkId: 45 })) {
    if (n.opcode === 112) ops.push({ operands: [...n.operands], offset: n.offset });
  }
  assert.deepEqual(ops, [own.f45op112], 'sole scene-1 switch-39 writer: F45 op112 @66');
  assert.deepEqual(condFuncRefs(s1, 11).map((r) => r.func), [51, 30, 29, 28],
    'C11 arms incl. switch-39 -> F30');
  assert.deepEqual(
    findOp80Targets(s1.functions.chunks.find((c) => c.id === 30).hex)
      .map((t) => [t.offset, t.target]),
    own.f30op80.map((t) => [t.offset, t.target]),
    'F30 op80 -> scene 22 (map-1 exit)',
  );
});

test('rop4 qtecond: recon tags F44 backwards (evtFail=27 is the WIN event)', () => {
  const launch = JSON.parse(readText(path.join(EV, 'launch-sites.json')));
  const row = launch.sites.find((s) => s.scene === 1 && s.op === 38 && s.chunk === 44);
  assert.equal(row.evtFail, own.reconF44.evtFail, 'recon evtFail = da');
  assert.equal(row.evtSucc, own.reconF44.evtSucc, 'recon evtSucc = db');
  // Audited polarity is WIN -> da (ldrbne @0xc49d8): recon Fail == actual WIN.
  assert.equal(qteVerdictEvent([...own.f44.ops], true), row.evtFail);
});
