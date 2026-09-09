/** RoP4 sprite positions — reversal pins (no build, no image views).
 *
 *  VERDICT: ops 20/21 + op93 + op25 screen positions, child selection and
 *  record selection are REVERSED to instruction words (BUILDABLE). op101's
 *  "strength->1495 join" DOES NOT EXIST: op101 (width 1, slot k=19 @0x8811c)
 *  tails to `Camera::SetEffShake @0xa81f8` (strength -> [cam+#0xbc], no
 *  image, no sprite). Image 1495 is op99's eff-scroll CONSTANT (slot k=17
 *  @0x88178 -> `SetEffScroll @0xa7ec4` @0x881c4: def 1531 / img 1495 into
 *  slot struct+0x70; operand[4] -> scroll-mode +0xd1 in {2,3}) AND op20's
 *  t0=4 alias (1491+4, same def 1531) — drawn through the ops 20/21 path.
 *  op99 has 0 reachable sites and the port halts on it (BLOCKED, no loss).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Instruction words,
 *  branch targets, ids and counts only.
 *
 *  Owns: this file + tests/fixtures/rop4-sprite-positions/. Reads (never
 *  writes): the native binary, coverage fixture, src/** (text scans only).
 *  Builds nothing: asserts the effect-renderer/cg-overlay modules ABSENT.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { effectCgAssetForImage } from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-sprite-positions', 'positions-map.json'), 'utf8'));
const COV = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));

const guestW32 = (addr) => BIN.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

/** Every load-bearing coordinate word pinned by address. Any drift in the
 *  binary (or a misread on our side) fails here before a build can use it. */
const WORDS = [
  // SetScreenEffect jump table: PC+8 base, DEFAULT, k17 (op99) / k19 (op101).
  [0x88010, 0x908ff106], [0x88014, 0xea000024], [0x88018, 0xea0000d8],
  [0x8805c, 0xea000045], [0x88060, 0xea000034], [0x88064, 0xea00002c],
  // SetEffectImage jump table: PC+8 base, DEFAULT, cases 0..3 (ops 18..21).
  [0x87a20, 0x908ff101], [0x87a24, 0xea000013],
  [0x87a28, 0xea000031], [0x87a2c, 0xea000027],
  [0x87a30, 0xea000000], [0x87a34, 0xea000012],
  // ops 20/21 token widths + t0 reads + LoadEvtSpr calls + t2 flag store.
  [0x87a48, 0xe3a01004], [0x87a58, 0xe1d41dd6],
  [0x87a84, 0xe3a01008], [0x87a90, 0xe1d41dd6],
  [0x87a68, 0xebffe5a4], [0x87aa4, 0xebffe595], [0x87ac0, 0xebffe58e],
  [0x87a6c, 0xe5d430d8], [0x87ac8, 0xe5c40788],
  // LoadEvtSpr @0x81100: slot cap, stride, def/img math, slot stores, count.
  [0x81104, 0xe5d0a860], [0x81130, 0xda000000],
  [0x81138, 0xe3a0304c], [0x8113c, 0xe00a0a93],
  [0x81150, 0xe282365d], [0x81154, 0xe282265f],
  [0x81158, 0xe2822807], [0x8115c, 0xe2833803],
  [0x81160, 0xe2811d1f], [0x81170, 0xe281100c], [0x81178, 0xeb0127c5],
  [0x81184, 0xe5ca77c8], [0x81194, 0xe5d43860],
  [0x81198, 0xe2833001], [0x8119c, 0xe5c43860],
  // EvtSpr draw @0x811ac: state dispatch, X0/Y0 words, variant selects.
  [0x811b8, 0xe5d03320], [0x811c8, 0xe35e0301],
  [0x811e8, 0xe5d4231f], [0x811ec, 0xe3520001],
  [0x811f4, 0xe3a03fef], [0x81200, 0xe3a03fea], [0x81218, 0xe5941394],
  [0x8122c, 0xe081b00b], [0x81230, 0xe0811002],
  [0x81240, 0xe3530803], [0x81250, 0xe35e0403], [0x81258, 0xe3a03e3b],
  [0x81278, 0xe5d4331d], [0x81284, 0xe594234c], [0x812ac, 0xe080c00c],
  [0x812d0, 0xe58dc020], [0x81304, 0xe58d1008],
  [0x81314, 0xe1a01007], [0x81320, 0xe58de00c],
  [0x81328, 0xeb012435], [0x81348, 0xe3a03fe6], [0x813bc, 0xeb012410],
  // PostRender evt-spr gate + battle one-shot arm + kill.
  [0x8a690, 0xe5d43320], [0x8a694, 0xe1a02c03],
  [0x8a69c, 0xe3520004], [0x8a6a0, 0x13530001],
  [0x8a6a4, 0x9a00000f], [0x8a6a8, 0xe3520005], [0x8a6ac, 0x0a00000d],
  [0x8a6b8, 0xebffdabb],
  [0x89728, 0xe1a01008], [0x8972c, 0xe1a00004], [0x89730, 0xebffde9d],
  [0x89754, 0xe1a00004], [0x89758, 0xe5c45320],
  // c9f2c join (X/Y) + child/frame words.
  [0xca144, 0xe59da094], [0xca150, 0xe08a2842],
  [0xca158, 0xe59d0098], [0xca170, 0xe0803843],
  [0xca178, 0xe1a01009], [0xca180, 0xe59d0058],
  [0xca00c, 0xe200001f], [0xca018, 0xebff4358],
  [0xca02c, 0xeb0021f9], [0xca03c, 0xeb0021f5], [0xca090, 0xe2844006],
  [0xca19c, 0xe2866001], [0xca1a4, 0xe15c0006], [0xca1a8, 0xe1a06826],
  // op93 load + reader + focus draw + counter.
  [0x810d0, 0xe5c052ce], [0x810d4, 0xe3a02e5f], [0x810d8, 0xe3a03e5d],
  [0x810e0, 0xe2822009], [0x810e4, 0xe2833005], [0x810e8, 0xe2841e2d],
  [0x810ec, 0xeb0127e8], [0x810f0, 0xe5c45310],
  [0x8a544, 0xe5d432ce], [0x8a548, 0xe35300ff],
  [0x8a54c, 0x0a000002], [0x8a558, 0xebffe477],
  [0x83758, 0xe5952098], [0x8375c, 0xe280ee31],
  [0x8376c, 0xe1d260f6], [0x83770, 0xe1d2e0f2], [0x83774, 0xe08ee0c6],
  [0x83778, 0xe58de008], [0x8377c, 0xe1d260f4], [0x83780, 0xe1d220f8],
  [0x8378c, 0xe08660c2], [0x83790, 0xe58d600c],
  [0x83794, 0xe2842e2d], [0x837a8, 0xeb011b15],
  [0x837ac, 0xe5d43310], [0x837b4, 0xe2833001], [0x837b8, 0xe5c43310],
  // op25 load + gates + eye draw (both position paths).
  [0x80fc0, 0xe3510008], [0x80fd8, 0xe5d067c5],
  [0x80fe8, 0xe2812e62], [0x80ff0, 0xe2822005],
  [0x80ffc, 0xe3a03e61], [0x81004, 0xe283300b], [0x8100c, 0xe28410f8],
  [0x81010, 0xeb01281f], [0x81000, 0xe5c010f7],
  [0x81018, 0xe19430f3], [0x81034, 0xe5c45140],
  [0x8a520, 0xe5d430f7], [0x8a528, 0x1a00007e],
  [0x8a72c, 0xe1a01006], [0x8a730, 0xebffdcac],
  [0x819ec, 0xe590310c], [0x819f8, 0xe3530000],
  [0x81a08, 0xe5d0e140], [0x81a0c, 0xe35e0000], [0x81a10, 0x1a00003d],
  [0x81a20, 0xe1d3b0b4], [0x81a24, 0xe1d320f8],
  [0x81a28, 0xe1d390b2], [0x81a2c, 0xe1d330b6],
  [0x81a30, 0xe28bb011], [0x81a34, 0xe08bb0c2],
  [0x81a38, 0xe0899003], [0x81a3c, 0xe2499069],
  [0x81a5c, 0xe285a0f8], [0x81a98, 0xe58d900c], [0x81a9c, 0xe58db010],
  [0x81aa8, 0xeb01211f],
  [0x81b18, 0xe1d390b2], [0x81b20, 0xe2893036],
  [0x81b24, 0xe083b0cb], [0x81b28, 0xe2899069],
  // op101 shake slot + SetEffShake stores; op99 scroll load + mode.
  [0x88120, 0xe5d510d6], [0x88128, 0xe5930098], [0x88134, 0xea00802f],
  [0xa8230, 0xe3a01f7d], [0xa823c, 0xe5c560bc], [0xa8240, 0xe5c530c1],
  [0xa7f88, 0xe3a02e5f], [0xa7f8c, 0xe3a03e5d],
  [0xa7f94, 0xe282200b], [0xa7f9c, 0xe2833007], [0xa7f98, 0xe2841070],
  [0xa7fa0, 0xeb008c3b], [0xa7fa8, 0xe3a01015],
  [0xa7fb4, 0xe3580000], [0xa7fb8, 0x03a08002],
  [0xa7fbc, 0x13a08003], [0xa7fc0, 0xe5c480d1],
  [0x881b8, 0xe1d53dda], [0x881c4, 0xea007f3e],
];

test('rop4 sprite-positions: every load-bearing coordinate word matches the binary', () => {
  assert.equal(MAP.format, 'roomofprey4-sprite-positions-map-v1', 'fixture format tag');
  assert.equal(MAP.families.length, 5, 'ops20/21 + op93 + op25 + op101-correction + op99');
  for (const [addr, word] of WORDS) {
    assert.equal(guestW32(addr), word,
      `@0x${addr.toString(16)} word drift (binary moved or misread — rebuild nothing on drift)`);
  }
});

test('rop4 sprite-positions: PC+8 applied on both jump tables (DEFAULT is not case 0)', () => {
  // SetScreenEffect @0x88010: PC+8 -> base @0x88018; DEFAULT @0x88014.
  assert.equal(guestBranchTarget(0x88014), 0x880ac, 'DEFAULT @0x88014 -> @0x880ac');
  assert.equal(guestBranchTarget(0x88018), 0x88380, 'case k=0 is @0x88018, not the DEFAULT slot');
  assert.equal(guestBranchTarget(0x8805c), 0x88178, 'k=17 (op99 scroll) -> @0x88178');
  assert.equal(guestBranchTarget(0x88060), 0x88138, 'k=18 (op100) -> @0x88138');
  assert.equal(guestBranchTarget(0x88064), 0x8811c, 'k=19 (op101 shake) -> @0x8811c');
  // SetEffectImage @0x87a20: PC+8 -> base @0x87a28; DEFAULT @0x87a24.
  assert.equal(guestBranchTarget(0x87a24), 0x87a78, 'DEFAULT @0x87a24 -> @0x87a78');
  assert.equal(guestBranchTarget(0x87a28), 0x87af4, 'case 0 (op18) is @0x87a28, not the DEFAULT slot');
  assert.equal(guestBranchTarget(0x87a2c), 0x87ad0, 'case 1 (op19) -> @0x87ad0');
  assert.equal(guestBranchTarget(0x87a30), 0x87a38, 'case 2 (op20) -> @0x87a38');
  assert.equal(guestBranchTarget(0x87a34), 0x87a84, 'case 3 (op21) -> @0x87a84');
});

test('rop4 sprite-positions: ops 20/21 loader chain and 1491+t0 / 1495 alias', () => {
  assert.equal(guestBranchTarget(0x87a68), 0x81100, 'op20 -> LoadEvtSpr @0x81100');
  assert.equal(guestBranchTarget(0x87aa4), 0x81100, 'op21 first -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x87ac0), 0x81100, 'op21 second -> LoadEvtSpr');
  assert.equal(guestBranchTarget(0x81178), 0xcb094, 'LoadEvtSpr -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x81328), 0xca404, 'blit1 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, 'blit2 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, 'PostRender arm -> EvtSpr draw @0x811ac');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, 'battle one-shot arm -> EvtSpr draw @0x811ac');
  // Id math from the pinned adds: img = t0 + (0x5d00000+0x30000)>>16.
  assert.equal((0x5d00000 + 0x30000) >>> 16, 0x5d3, 'img base 0x5d3 = 1491');
  assert.equal((0x5f00000 + 0x70000) >>> 16, 0x5f7, 'def base 0x5f7 = 1527');
  // The df1495_0 shared record: op20 t0=4 hits the same img/def as op99.
  assert.equal(effectCgAssetForImage(4), 'df1495_0', 'op20 image 4 -> 1495 (alias, same staged record)');
  assert.equal(0x5d0 + 0x7, 0x5d7, 'op99 img constant 0x5d7 = 1495 (single record, not a table)');
  assert.equal(0x5f0 + 0xb, 0x5fb, 'op99 def constant 0x5fb = 1531');
});

test('rop4 sprite-positions: op93 + op25 loader/draw bindings', () => {
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, 'LoadFocusLine -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8a558), 0x8373c, 'PostRender focus reader -> draw @0x8373c');
  assert.equal(guestBranchTarget(0x837a8), 0xca404, 'focus draw -> SP_DrawSprite_Res');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, 'LoadEyePlay -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8a730), 0x819e8, 'eye arm -> draw @0x819e8');
  assert.equal(guestBranchTarget(0x81aa8), 0xc9f2c, 'eye draw calls SP_DrawSpriteEff DIRECTLY');
  assert.equal(effectCgAssetForImage(2), 'df1493_0', 'op93 focus-line image 2 -> 1493');
});

test('rop4 sprite-positions: op101 is shake (no image); op99 unreachable and unimplemented', () => {
  assert.equal(guestBranchTarget(0x88134), 0xa81f8, 'op101 slot -> SetEffShake @0xa81f8');
  assert.equal(guestBranchTarget(0x881c4), 0xa7ec4, 'op99 slot -> SetEffScroll @0xa7ec4');
  assert.equal(guestBranchTarget(0xa7fa0), 0xcb094, 'SetEffScroll loads via SP_LoadSpriteRes');
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(101).reachSites, 1482, 'op101 shake reachSites 1482 (imageless)');
  for (const op of [96, 98, 99, 100]) {
    assert.equal(byOp.get(op).reachSites, 0, `op${op} has zero reachable sites`);
  }
  // The port halts on op99: no case, not in IMPLEMENTED_OPS (read-only scan).
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'vm-rop4.js'), 'utf8');
  assert.ok(!vm.includes('case 99:'), 'vm has no case 99 (op99 scroll halts)');
  assert.ok(vm.includes("strength, via: 'SetEffShake'"), 'port banks op101 strength as shake envelope');
});

test('rop4 sprite-positions: built nothing (no renderer module appeared)', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-renderer.js')),
    'no effect-renderer module (positions reversed, nothing built)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'cg-overlay.js')),
    'no cg-overlay module either');
});
