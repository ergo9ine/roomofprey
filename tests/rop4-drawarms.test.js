/** RoP4 draw arms: df2124 (collect-popup, op117) + df2196 (event-icon, op75).
 *
 * VERDICT: BOTH WERE LIVE GAPS, NOW STAGED. A Draw reaches each record on a
 * reachable path while the port painted nothing; the 2026-09-18 staging job
 * landed df2124_0 (5 kids) + df2196_0 (20 kids, 88,103 B raw) into the shared
 * opcode-effect group WITH loader bindings (ROP4_CG_EFFECT_ASSETS +
 * resolvers + cg.json op75/op117 rows), served via the existing
 * `loadScenePixels`/`loadCgImageGroup` mechanism. The former RED-BY-DESIGN
 * test below is retired green by those pixels — a move back (files missing)
 * reopens the gap and fails loudly. The effect renderer that paints them on
 * screen is still open (staging binds pixels, it does not paint them).
 *
 * Why this is a gap and not a repeat of the portraits (bucket B):
 * portraits had a LOADER (CharMenu::LoadCharSpr @0x502a0) but their reader,
 * DrawTextFrame @0x83e40, issues ZERO image draws. Here BOTH readers draw:
 * - 2196: @0x8000c (via @0x7ffcc fallthrough) loops the SAME evmgr+0x7a0
 *   table / +0x7b2 count SetIconImg @0x8024c writes, and per entry calls
 *   @0x9ad80 (child-descriptor fetch) + @0x9e6d4 (blit). A loader is not a
 *   draw — this is the draw.
 * - 2124: popup draw @0x9544c kind-1 arm @0x95968 (op117 writes kind 1)
 *   reaches @0x95620 -> @0x9ad80(&gf+0x130, child 1) + @0x9e63c (blit),
 *   where +0x130 is the LoadGbmMerger output for img 0x84c=2124 written by
 *   SetCollectPopup's first-popup arm @0x95e48-0x95e54 (taken in BOTH +0xfc
 *   branches: the +0xfc==0 loader rejoins at @0x95d90 before the check).
 *
 * Jump-table discipline: `addls pc,pc,rN,lsl#2` tables start at PC+8, so the
 * branch in the addls+4 slot is the out-of-range DEFAULT, not case 0
 * (@0x95594 table: base @0x9559c, DEFAULT @0x95618; @0x95838 table likewise).
 *
 * Owns: this file + tests/fixtures/rop4-drawarms/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32, scenario/coverage/reach
 * fixtures, census/buckets fixtures, public/assets4 manifest files.
 * No image is ever opened: ids, dims, counts, words, hashes only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  ROP4_CG_EFFECT_ASSETS,
  collectPopupCgAsset,
  iconThumbsCgAsset,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-drawarms', 'drawarms.json'), 'utf8'));
const cov = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'census.json'), 'utf8'));
const reach2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/* ---------------- df2196: EventMgr::SetIconImg -> icon draw @0x8000c ---------------- */

test('rop4 drawarms: 2196 loader SetIconImg @0x8024c cites img 0x894 (= 2196)', () => {
  assert.equal(guestW32(0x8025c), 0xe3a01e89, '@0x8025c mov r1,#0x890');
  assert.equal(guestW32(0x80260), 0xe2811004, '@0x80260 add r1,#4 (-> 0x894 = 2196)');
  assert.equal(guestBranchTarget(0x80270), 0x9ea64, '@0x80270 -> LoadGbmMerger (2196 into evmgr+0x798)');
  // op75 slot tail-calls the loader: two UM_ByteToInt16 decodes then `b @0x8024c`.
  assert.equal(guestBranchTarget(0x8a0ec), 0x8024c, 'op75 slot @0x8a0ec -> SetIconImg @0x8024c');
});

test('rop4 drawarms: 2196 DRAW @0x8000c blits every tabled icon (not zero-draw)', () => {
  // Entry preset + loop over the SAME cells the loader writes.
  assert.equal(guestW32(0x80008), 0xe3a03e7b, 'fallthrough preset @0x80008 mov r3,#0x7b0 (count cell +0x7b2)');
  assert.equal(guestW32(0x80038), 0xe2809e79, '@0x80038 add sb,r0,#0x790 (group base arm)');
  assert.equal(guestW32(0x8003c), 0xe2804e7a, '@0x8003c add r4,r0,#0x7a0 (entry table arm)');
  assert.equal(guestW32(0x80048), 0xe2899008, '@0x80048 add sb,#8 (-> evmgr+0x798 = 2196 group)');
  assert.equal(guestW32(0x8004c), 0xe284400c, '@0x8004c add r4,#0xc (entry cursor)');
  // Per entry: child-descriptor fetch + blit — the portraits' DrawTextFrame
  // has no such pair; this reader DOES draw.
  assert.equal(guestBranchTarget(0x80060), 0x9ad80, '@0x80060 -> child fetch @0x9ad80 (0x48-stride sprite records)');
  assert.equal(guestBranchTarget(0x800b8), 0x9e6d4, '@0x800b8 -> image blit @0x9e6d4 (0x9e63c family)');
  // Draw host: @0x88f1c calls the @0x7ffcc prologue that falls into @0x8000c.
  assert.equal(guestBranchTarget(0x88f40), 0x7ffcc, '@0x88f40 -> icon draw prologue @0x7ffcc (falls into @0x8000c)');
});

test('rop4 drawarms: op75 sites re-measured 35/35 reachable (all banks in fixpoint)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  let total = 0;
  const banks = new Set();
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op === 75) { total += 1; banks.add(rec.id); }
        i += W[op];
      }
    }
  }
  assert.equal(total, 35, 'op75 total sites 35 (independent byte-scan)');
  assert.deepEqual([...banks].sort((a, b) => a - b), [0, 1, 2, 3, 4, 7, 9, 22, 26, 163], 'op75 banks');
  const fix = new Set(reach2.restated.scenes);
  for (const bank of banks) assert.ok(fix.has(bank), `op75 bank ${bank} inside the 134-scene fixpoint`);
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(75).reachSites, 35, 'fixture reachSites 35/35 agrees');
});

/* ---------------- df2124: SetCollectPopup -> popup draw kind-1 arm ---------------- */

test('rop4 drawarms: 2124 loader first-popup arm cites img 0x84c (= 2124)', () => {
  assert.equal(guestW32(0x95e48), 0xe3a01d21, '@0x95e48 mov r1,#0x840');
  assert.equal(guestW32(0x95e4c), 0xe281100c, '@0x95e4c add r1,#0xc (-> 0x84c = 2124)');
  assert.equal(guestW32(0x95e50), 0xe2840e13, '@0x95e50 add r0,r4,#0x130 (group slot)');
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, '@0x95e54 -> LoadGbmMerger (2124 into obj+0x130)');
  // The +0xfc==0 loader rejoins at @0x95d90 BEFORE the +0x130 check, so the
  // merger path is taken on first popup in BOTH branches — no +0xfc gate.
});

test('rop4 drawarms: 2124 DRAW kind-1 arm @0x95968 reaches @0x9ad80+@0x9e63c', () => {
  // Jump table with DEFAULT in the addls+4 slot (not case 0).
  assert.equal(guestW32(0x95594), 0x908ff101, '@0x95594 addls pc,pc,r1,lsl#2 (kind dispatch)');
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95618 (out-of-range kinds)');
  // Popup draw stages &obj+0x130 for the image fetch.
  assert.equal(guestW32(0x95554), 0xe285ce13, '@0x95554 add ip,r5,#0x130');
  assert.equal(guestW32(0x9555c), 0xe58dc05c, '@0x9555c str ip,[sp,#0x5c] (fetch base)');
  // Kind-1 (op117's kind) arm draws child 1, then unconditionally blits:
  // re-read kind, `bne @0x95620` (kind 1 != 0: always taken), @0x95618's
  // `beq done` only skips kind 0.
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968 (op117 collect path)');
  assert.equal(guestW32(0x959dc), 0xe58d2058, 'kind-1 sets child slot [sp,#0x58] = 1');
  assert.equal(guestW32(0x95a2c), 0xe7d32102, 'kind-1 re-reads list kind byte');
  assert.equal(guestW32(0x95a30), 0xe3520000, 'kind-1 cmp kind,#0');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne -> image path @0x95620');
  assert.equal(guestW32(0x95618), 0xe3520000, '@0x95620 gate cmp kind,#0');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'kind 0 skips (kind-1 falls into the draw)');
  assert.equal(guestW32(0x95624), 0xe59d005c, '@0x95624 r0 = &obj+0x130 (2124 group)');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit @0x9e63c');
  // Draw host: popup draw @0x9544c is called unconditionally from @0x96294
  // (vtable slot: data ref @0xdfb8).
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, '@0x962f4 -> popup draw @0x9544c (unconditional)');
});

test('rop4 drawarms: op117 sites re-measured 80 total, 69 reachable, 11 dead-scene', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
  const W = [...FUNCTION_WIDTHS_ROP4];
  let total = 0;
  const perBank = new Map();
  let t0Always1 = true;
  for (const rec of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const c of rec.functions.chunks) {
      if (!c.hex) continue;
      const b = Buffer.from(c.hex, 'hex');
      let i = 0;
      while (i < b.length) {
        const op = b[i++];
        if (op === 117) {
          total += 1;
          perBank.set(rec.id, (perBank.get(rec.id) || 0) + 1);
          if (b[i] !== 1) t0Always1 = false;
        }
        i += W[op];
      }
    }
  }
  assert.equal(total, 80, 'op117 total sites 80 (independent byte-scan)');
  assert.equal(perBank.size, 45, 'op117 spans 45 banks');
  assert.ok(t0Always1, 'op117 t0 always 1 (popup arm, never the t0==0 yield)');
  // The 11 non-reachable sites: 6 banks, ALL outside the 134-scene fixpoint
  // (dead, not gated, not unbuilt-frame): 7 in missed endings 23/60/88/154.
  const dead = { 23: 2, 60: 1, 88: 2, 151: 3, 154: 2, 162: 1 };
  assert.deepEqual(Object.entries(dead).reduce((n, [, v]) => n + v, 0), 11, 'dead sites sum to 11');
  const fix = new Set(reach2.restated.scenes);
  for (const [bank, n] of Object.entries(dead)) {
    assert.equal(perBank.get(Number(bank)), n, `dead bank ${bank} holds ${n} op117 sites`);
    assert.ok(!fix.has(Number(bank)), `dead bank ${bank} outside the fixpoint`);
  }
  assert.deepEqual(reach2.restated.endingMissed.sort((a, b) => a - b), [23, 60, 88, 154, 157, 161], 'missed endings incl. 23/60/88/154');
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(117).reachSites, 69, 'fixture reachSites 69/80 agrees');
  assert.deepEqual(FIX.sites.op117.deadBanks, dead, 'fixture dead-bank map agrees');
});

/* ---------------- port serves both (staged + loader-bound, gap closed) ---------------- */

test('rop4 drawarms: both suspects staged and loader-bound (gap closed)', () => {
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const kids = { df2124_0: 5, df2196_0: 20 };
  for (const [a, n] of Object.entries(kids)) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged pixel file present`);
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${a}.json`), 'utf8'));
    assert.equal(doc.childCount, n, `${a} child count ${n}/${n} (fresh-decode proved by the image audit)`);
    assert.ok(cg.assets.includes(a), `${a} listed in the shared cg.json group`);
    assert.ok(ROP4_CG_EFFECT_ASSETS.includes(a), `${a} bound in ROP4_CG_EFFECT_ASSETS (staged file + loader change, never one without the other)`);
    const row = censusFix.rows.find((r) => r.asset === a);
    assert.ok(row && row.kids === n, `${a} census row still cites ${n} kids`);
  }
  assert.equal(collectPopupCgAsset(), 'df2124_0', 'op117 collect-popup resolver');
  assert.equal(iconThumbsCgAsset(), 'df2196_0', 'op75 event-icon resolver');
  const byOp = new Map(cg.bindings.filter((b) => typeof b.op === 'number').map((b) => [b.op, b]));
  assert.deepEqual(byOp.get(75).images, ['df2196_0'], 'cg op75 binding serves the icon thumbs');
  assert.equal(byOp.get(75).reach, '35/35', 'cg op75 reach 35/35');
  assert.deepEqual(byOp.get(117).images, ['df2124_0'], 'cg op117 binding serves the popup icon');
  assert.equal(byOp.get(117).reach, '69/80', 'cg op117 reach 69/80');
  // Raw cost of the pair (raw-source fact, unchanged by staging).
  const rows = new Map(censusFix.rows.map((r) => [r.asset, r]));
  assert.equal(rows.get('df2124_0').size + rows.get('df2196_0').size, 88103, 'suspect raw bytes 88,103');
  // The buckets fixture still files these as U live-gap-suspects: it moves
  // under the unreferenced job (B 122 / A 247 / C 0 / U 43 -> U 39 with the
  // drawarms2 pair), not here.
});

/* ---------------- RETIRED RED-BY-DESIGN: green since the staging landed ---------------- */

test('rop4 drawarms: df2124_0 + df2196_0 staged with paint (LIVE GAP, staged)', () => {
  // WAS RED-BY-DESIGN AND FAILED UNTIL 2026-09-18. Both records are drawn by
  // reachable native code (arms pinned above); the staging job landed
  // df2124_0 (5 kids) + df2196_0 (20 kids) into the opcode-effect group WITH
  // loader bindings (ROP4_CG_EFFECT_ASSETS + resolvers + cg.json op75/op117
  // rows — staging alone renders nothing, the CG precedent). Retired by
  // landing the pixels, never by deleting the test: if the files go missing
  // again this fails and the gap is open.
  // (Bucket movement on landing: unreferenced test moves 122/247/0/43 ->
  // 122/247/0/39 together with the drawarms2 pair; first-room payload stays
  // 130,492 B; staged total 13,129,416 -> 13,287,732 measured.)
  for (const a of ['df2124_0', 'df2196_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `STAGED: ${a} staged pixels present — a move back reopens the live gap`);
  }
});
