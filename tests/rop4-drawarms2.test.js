/** RoP4 draw arms 2: df2123 (map sliver) + df2128 (title plates).
 *
 * VERDICT: BOTH WERE LIVE GAPS, NOW STAGED. A Draw reaches each record on a
 * reachable path while the port painted nothing; the 2026-09-18 staging job
 * landed df2123_0 (1 kid) + df2128_0 (2 kids, 12,788 B raw) into the shared
 * opcode-effect group WITH loader bindings (ROP4_CG_EFFECT_ASSETS +
 * resolvers + cg.json frame-init/title-boot rows), served via the existing
 * `loadScenePixels`/`loadCgImageGroup` mechanism. The former RED-BY-DESIGN
 * test below is retired green by those pixels — a move back (files missing)
 * reopens the gap and fails loudly. Neither record has a carrying scenario
 * opcode (frame-init / state-machine loads); the paint bindings that draw
 * them ride the GameFrame map paint and the title paint, both still open
 * (staging binds pixels, it does not paint them).
 *
 * Why these are gaps and not repeats of the portraits (bucket B):
 * portraits had a LOADER (CharMenu::LoadCharSpr @0x502a0) but their reader,
 * DrawTextFrame @0x83e40, issues ZERO image draws. Here BOTH readers draw:
 * - 2123: GameFrame +0x138 sprite slot (def 2135 / img 2123 via
 *   SP_LoadSpriteRes @0xcb094 @0x94b58) is drawn two ways: the @0x94b0c
 *   thunk (-> @0xca93c -> @0xca8d4 -> @0x9e838 per-child blit, called
 *   UNCONDITIONALLY from vtable-reachable @0x9698c @0x96a6c) and the
 *   @0x94a64 draw (-> @0xca404 -> @0xc9f2c backend, mode-3 path @0x96740).
 * - 2128: TitleFrame::SetState state-20 arm @0xcd224 loads 2128
 *   (mov r1,#0x850 @0xcd228 + bl LoadGbmMerger @0x9ea64 @0xcd22c into
 *   obj+0xc4) on the UNCONDITIONAL boot chain state1 -> 20 -> 6; state-20
 *   draw @0xce01c and state-6 draw @0xcdcd4 both re-read +0xc4 via
 *   @0x9ad80 + @0x9e7a8 blits.
 *
 * Jump-table discipline (applied, not assumed): `addls pc,pc,rN,lsl#2`
 * tables start at PC+8, so the branch in the addls+4 slot is the
 * out-of-range DEFAULT, not case 0. SetState @0xccebc: base @0xccec4,
 * DEFAULT @0xccf84 (@0xccec0); the 2128 arm @0xcd224 sits at slot @0xccf10
 * = r3 19 = state 20 (NOT case 0, NOT state 12). Title dispatch @0xcd6b8:
 * base @0xcd6c0, DEFAULT @0xcd71c (@0xcd6bc); state1 -> 20 via slot @0xcd6c0.
 * Draw dispatch @0xcdc70: base @0xcdc78; state6 -> @0xcdcd4 (@0xcdc8c),
 * state20 -> @0xce01c (@0xcdcc4).
 *
 * Neither record has a carrying scenario opcode (frame-init / state-machine
 * loads, not opcode effects like op75/op117): site counts are given as the
 * SetState caller census (12 sites) and the single-caller loader pins, with
 * DEAD-SCENE (none — built surfaces, not scene banks) kept separate from
 * GATED (map-data presence, mode checks, frame counters — satisfied in play).
 *
 * Owns: this file + tests/fixtures/rop4-drawarms2/. Reads (never writes):
 * .analysis/rop4/native/libroomofprey4.arm32, buckets/census fixtures,
 * public/assets4 manifest files. No image is ever opened: ids, dims,
 * counts, words, hashes only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_CG_EFFECT_ASSETS,
  mapSliverCgAsset,
  titlePlatesCgAsset,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-drawarms2', 'drawarms2.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'census.json'), 'utf8'));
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

/* ---------------- df2123 loader: LoadMapSetBack @0x94b30 ---------------- */

test('rop4 drawarms2: 2123 loader cites def 2135 / img 2123 via SP @0xcb094', () => {
  assert.equal(guestW32(0x94b44), 0xe3a02e85, '@0x94b44 mov r2,#0x850 (def base)');
  assert.equal(guestW32(0x94b48), 0xe3a03d21, '@0x94b48 mov r3,#0x840 (img base)');
  assert.equal(guestW32(0x94b4c), 0xe59000b4, '@0x94b4c ldr r0,[r0,#0xb4] (sprite mgr)');
  assert.equal(guestW32(0x94b50), 0xe2822007, '@0x94b50 add r2,#7 (-> def 0x857 = 2135)');
  assert.equal(guestW32(0x94b54), 0xe283300b, '@0x94b54 add r3,#0xb (-> img 0x84b = 2123)');
  assert.equal(guestBranchTarget(0x94b58), 0xcb094, '@0x94b58 -> SP_LoadSpriteRes (2123 into gameframe+0x138)');
  // Single BL caller: LoadGameRes @0x96b54 @0x96c18. Straight-line loader
  // (no branch before the tail-B): every LoadGameRes that passes the
  // map-data gates loads 2123.
  assert.equal(guestBranchTarget(0x96c18), 0x94b30, '@0x96c18 -> LoadMapSetBack @0x94b30 (sole caller)');
});

test('rop4 drawarms2: 2123 DRAW-A (unconditional thunk @0x94b0c -> @0xca93c -> @0x9e838)', () => {
  // Thunk reads the SAME +0x138 slot the loader writes, then draws it.
  assert.equal(guestW32(0x94b14), 0xe2801f4e, '@0x94b14 add r1,r0,#0x138 (2123 sprite slot)');
  assert.equal(guestBranchTarget(0x94b24), 0xca93c, '@0x94b24 -> sprite draw @0xca93c');
  // @0xca93c always falls into @0xca8d4 (the beq only skips the @0xca5ac
  // pre-pass); @0xca8d4 blits every child via @0x9e838 (0x48-stride loop,
  // same family as @0x9e63c/@0x9e6d4). The portraits reader has no such pair.
  assert.equal(guestW32(0xca93c), 0xe5913014, '@0xca93c ldr r3,[r1,#0x14]');
  assert.equal(guestBranchTarget(0xca960), 0xca8d4, '@0xca960 -> per-child draw @0xca8d4');
  assert.equal(guestW32(0xca8d4), 0xe5913044, '@0xca8d4 ldr r3,[r1,#0x44] (child list)');
  assert.equal(guestBranchTarget(0xca90c), 0x9e838, '@0xca90c -> image blit @0x9e838');
  assert.equal(guestW32(0x9e838), 0xe2503000, '@0x9e838 subs guard (draw-loop entry)');
  // Host: @0x96a6c calls the thunk unconditionally inside vtable-reachable
  // @0x9698c (the 0x96a48 beq rejoins at @0x96a64 above the call).
  assert.equal(guestBranchTarget(0x96a6c), 0x94b0c, '@0x96a6c -> MapSetBack draw thunk (unconditional in @0x9698c)');
});

test('rop4 drawarms2: 2123 DRAW-B (@0x94a64 -> @0xca404 backend, mode-3 path)', () => {
  assert.equal(guestW32(0x94adc), 0xe2842f4e, '@0x94adc add r2,r4,#0x138 (same 2123 slot)');
  assert.equal(guestBranchTarget(0x94aec), 0xca404, '@0x94aec -> draw backend @0xca404 (-> @0xc9f2c)');
  // Host: mode==3 arm calls @0x94a64 (@0x96600 cmp #3 beq @0x966f0 block).
  assert.equal(guestBranchTarget(0x96740), 0x94a64, '@0x96740 -> MapSetBack draw @0x94a64 (mode-3 block)');
});

/* ---------------- df2128: SetState table (PC+8) + state-20 loader ---------------- */

test('rop4 drawarms2: SetState table starts at PC+8; 2128 arm is state 20, not case 0', () => {
  // addls pc,pc,r3,lsl#2 @0xccebc (r3 = state-1): target base = PC+8 =
  // @0xccec4. The branch in the addls+4 slot (@0xccec0 -> @0xccf84) is the
  // out-of-range DEFAULT, not case 0.
  assert.equal(guestW32(0xccebc), 0x908ff103, '@0xccebc addls pc,pc,r3,lsl#2 (state dispatch)');
  assert.equal(guestBranchTarget(0xccec0), 0xccf84, 'DEFAULT @0xccf84 (out-of-range states store + return)');
  // Case r3=0 lands at @0xccec4 (b @0xcd028) — proving the table starts at
  // PC+8: @0xccec0 is NOT case 0.
  assert.equal(guestBranchTarget(0xccec4), 0xcd028, 'case r3=0 (state 1) -> @0xcd028 (table base @0xccec4 = PC+8)');
  // The 2128 loader arm @0xcd224 hangs off slot @0xccf10:
  // (@0xccf10 - @0xccec4)/4 = 0x4c/4 = 19 -> r3 19 -> state 20.
  assert.equal(guestBranchTarget(0xccf10), 0xcd224, 'slot @0xccf10 (r3 19 = state 20) -> 2128 arm @0xcd224');
  // Loader words: mov r1,#0x850 (= 2128) + BL merger into obj+0xc4.
  assert.equal(guestW32(0xcd224), 0xe28400c4, '@0xcd224 add r0,r4,#0xc4 (2128 group slot)');
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (2128 into obj+0xc4)');
});

test('rop4 drawarms2: title boot chain state1 -> 20 (loads 2128) -> 6, all unconditional', () => {
  // Title dispatch @0xcd6b8 (r3 = [r0,#0x79]-1): base @0xcd6c0, DEFAULT
  // @0xcd71c (@0xcd6bc) — same PC+8 discipline.
  assert.equal(guestW32(0xcd6b8), 0x908ff103, '@0xcd6b8 addls pc,pc,r3,lsl#2 (title tick dispatch)');
  assert.equal(guestBranchTarget(0xcd6bc), 0xcd71c, 'title DEFAULT @0xcd71c (no state change)');
  // State 1 -> SetState(20): slot @0xcd6c0 (r3 0) -> @0xcd85c block
  // (mov r1,#0x14, pop, tail-B SetState). No gate between.
  assert.equal(guestBranchTarget(0xcd6c0), 0xcd85c, 'state 1 -> @0xcd85c (SetState 20)');
  assert.equal(guestW32(0xcd85c), 0xe3a01014, '@0xcd85c mov r1,#0x14 (= state 20)');
  assert.equal(guestBranchTarget(0xcd868), 0xcce84, '@0xcd868 -> SetState @0xcce84 (state 20 call site)');
  // State 20 -> SetState(6): slot @0xcd70c (r3 19) -> @0xcd750 block ends in
  // SetState(6) (@0xcd774 mov r1,#6, straight fallthrough, no taken branch).
  assert.equal(guestBranchTarget(0xcd70c), 0xcd750, 'state 20 -> @0xcd750 (SetState 6 block)');
  assert.equal(guestW32(0xcd774), 0xe3a01006, '@0xcd774 mov r1,#6 (state 6 after 2128 load)');
  // Boot enters at state 1: init tail-B SetState(1) @0xce32c (mov r1,#1).
  assert.equal(guestW32(0xce320), 0xe3a01001, '@0xce320 mov r1,#1 (title init state)');
  assert.equal(guestBranchTarget(0xce32c), 0xcce84, '@0xce32c -> SetState @0xcce84 (boot SetState(1))');
  // Caller census: 12 tail-B sites; state-20 site reachable via the chain above.
  assert.deepEqual(FIX.sites.setStateCalls.states.slice().sort((a, b) => a - b), [1, 1, 2, 4, 5, 6, 6, 7, 12, 20, 22, 23], 'SetState caller states');
  assert.equal(FIX.sites.setStateCalls.count, 12, 'SetState tail-B sites 12/12');
});

test('rop4 drawarms2: 2128 DRAWs re-read +0xc4 (state-20 arm @0xce01c, state-6 arm @0xcdcd4)', () => {
  // Draw dispatch @0xcdc70 (r3 = state-1, base @0xcdc78): state6 -> @0xcdcd4
  // (@0xcdc8c), state20 -> @0xce01c (@0xcdcc4).
  assert.equal(guestW32(0xcdc70), 0x908ff103, '@0xcdc70 addls pc,pc,r3,lsl#2 (title draw dispatch)');
  assert.equal(guestBranchTarget(0xcdc8c), 0xcdcd4, 'state 6 draw -> @0xcdcd4');
  assert.equal(guestBranchTarget(0xcdcc4), 0xce01c, 'state 20 draw -> @0xce01c');
  // State-6 arm reads the 2128 slot and blits child 1: the loader wrote +0xc4
  // in state 20 and no other state overwrites it, so this IS the 2128 group.
  assert.equal(guestW32(0xcdcd4), 0xe59030c4, '@0xcdcd4 ldr r3,[r0,#0xc4] (slot check)');
  assert.equal(guestW32(0xcdd80), 0xe28400c4, '@0xcdd80 add r0,r4,#0xc4 (2128 group)');
  assert.equal(guestBranchTarget(0xcdd84), 0x9ad80, '@0xcdd84 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0xcdda4), 0x9e7a8, '@0xcdda4 -> image blit @0x9e7a8 (0x9e63c family)');
  // State-20 arm draws the slot in the SAME state that loads it.
  assert.equal(guestW32(0xce020), 0xe59430c4, '@0xce020 ldr r3,[r4,#0xc4] (slot check)');
  assert.equal(guestW32(0xce034), 0xe28480c4, '@0xce034 add r8,r4,#0xc4 (2128 group)');
  assert.equal(guestBranchTarget(0xce040), 0x9ad80, '@0xce040 -> child fetch @0x9ad80');
});

/* ---------------- port serves both (staged + loader-bound, gap closed) ---------------- */

test('rop4 drawarms2: both records staged and loader-bound (gap closed)', () => {
  const cg = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const kids = { df2123_0: 1, df2128_0: 2 };
  for (const [a, n] of Object.entries(kids)) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged pixel file present`);
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${a}.json`), 'utf8'));
    assert.equal(doc.childCount, n, `${a} child count ${n}/${n} (fresh-decode proved by the image audit)`);
    assert.ok(cg.assets.includes(a), `${a} listed in the shared cg.json group`);
    assert.ok(ROP4_CG_EFFECT_ASSETS.includes(a), `${a} bound in ROP4_CG_EFFECT_ASSETS (staged file + loader change, never one without the other)`);
    const row = censusFix.rows.find((r) => r.asset === a);
    assert.ok(row && row.kids === n, `${a} census row still cites ${n} kids`);
  }
  assert.equal(mapSliverCgAsset(), 'df2123_0', 'frame-init map-sliver resolver');
  assert.equal(titlePlatesCgAsset(), 'df2128_0', 'title-boot plates resolver');
  const rows = cg.bindings.filter((b) => !b.op);
  assert.deepEqual(rows.find((b) => b.images.includes('df2123_0')).reach, 'frame-init/unconditional-draw', 'cg 2123 binding (no carrying opcode)');
  assert.deepEqual(rows.find((b) => b.images.includes('df2128_0')).reach, 'title-boot/state1-20-6', 'cg 2128 binding (no carrying opcode)');
  // Raw cost of the pair (raw-source fact, unchanged by staging).
  const byAsset = new Map(censusFix.rows.map((r) => [r.asset, r]));
  assert.equal(byAsset.get('df2123_0').size + byAsset.get('df2128_0').size, 12788, 'pair raw bytes 12,788 (120 + 12,668)');
  // The buckets fixture still files these as U mapsetback/titlestate-tbd: it
  // moves under the unreferenced job (U 43 -> 39 with the drawarms pair), not
  // here. df2186/df2187 stay unstaged: four LoadGbm sites each but no draw
  // was found (REACHABLE-UNPROVEN, writer-present is not gate-satisfiable).
});

/* ---------------- bonus: df2186/2187 overturned, df2199 confirmed ---------------- */

test('rop4 drawarms2 bonus: df2186/2187 HAVE LoadGbm loaders (4 sites each); df2199 has none', () => {
  // mov r5,#0x880 + add r0,r5,#0xa/#0xb -> 0x88a/0x88b = 2186/2187 via
  // GrpMgr::LoadGbm @0x9ead8 — the same 0x880-base triplets that load staged
  // 2185 (0x889) alongside. Four sites each: @0x52d40/@0xa69a8/@0xd4104/
  // @0xd4210 (2186) and @0x52d4c/@0xa69b4/@0xd4110/@0xd421c (2187).
  assert.equal(guestW32(0x52d28), 0xe3a05d22, '@0x52d28 mov r5,#0x880');
  assert.equal(guestW32(0x52d3c), 0xe285000a, '@0x52d3c add r0,r5,#0xa (-> 0x88a = 2186)');
  assert.equal(guestBranchTarget(0x52d40), 0x9ead8, '@0x52d40 -> LoadGbm (2186)');
  assert.equal(guestW32(0x52d48), 0xe285000b, '@0x52d48 add r0,r5,#0xb (-> 0x88b = 2187)');
  assert.equal(guestBranchTarget(0x52d4c), 0x9ead8, '@0x52d4c -> LoadGbm (2187)');
  // Same pattern at the other three triplets (spot-check the BL targets).
  for (const bl of [0xa69a8, 0xd4104, 0xd4210]) {
    assert.equal(guestBranchTarget(bl), 0x9ead8, `@${bl.toString(16)} -> LoadGbm (2186 pattern)`);
  }
  // df2199 (0x897): no loader window computes it binary-wide (fixture scan).
  assert.deepEqual(FIX.bonus.df2199_0.loaders, [], 'df2199 zero loader sites (confirmed)');
  assert.deepEqual(FIX.bonus.df2186_0.loaders.length, 4, 'df2186 four loader sites (overturned)');
  assert.deepEqual(FIX.bonus.df2187_0.loaders.length, 4, 'df2187 four loader sites (overturned)');
});

/* ---------------- RETIRED RED-BY-DESIGN: green since the staging landed ---------------- */

test('rop4 drawarms2: df2123_0 + df2128_0 staged with paint (LIVE GAP, staged)', () => {
  // WAS RED-BY-DESIGN AND FAILED UNTIL 2026-09-18. Both records are drawn by
  // reachable native code (arms pinned above); the staging job landed
  // df2123_0 (1 kid) + df2128_0 (2 kids) into the shared opcode-effect group
  // WITH loader bindings (ROP4_CG_EFFECT_ASSETS + resolvers + cg.json
  // frame-init/title-boot rows — staging alone renders nothing, the CG
  // precedent). Retired by landing the pixels, never by deleting the test:
  // if the files go missing again this fails and the gap is open.
  // (Bucket movement on landing: unreferenced test moves 122/247/0/43 ->
  // 122/247/0/39 together with the drawarms pair; first-room payload stays
  // 130,492 B; staged total 13,129,416 -> 13,287,732 measured.)
  for (const a of ['df2123_0', 'df2128_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `STAGED: ${a} staged pixels present — a move back reopens the live gap`);
  }
});
