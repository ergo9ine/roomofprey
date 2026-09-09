/** RoP4 effect renderer — ops 20/21 + op93 + op25 DRAW (build, no guesses).
 *
 *  VERDICT: THREE FAMILIES LANDED, TWO DRAW IN BOOT'S LIVE HOOK AND 26 AT THE
 *  RENDERER ONCE THE SPRITE DEFINITIONS PARSE — AND evm+0x394
 *  IS NOW MODELLED FROM ITS FOUR WRITERS. The 35 staged pack-4 images
 *  (31 effect-band pixel records, 138 children, 1,531,486 disciplined
 *  painted pixels, byte-equal to a fresh raw-source decode per
 *  tests/rop4-cg.test.js, plus 4 draw-arm records, 28 children per
 *  tests/rop4-drawarms.test.js + tests/rop4-drawarms2.test.js) sit staged
 *  in `public/assets4/images/cg.json` (38 assets / 169 children) with
 *  resolvers in `src/render/rop4/images.js` — the boot loads them once
 *  per boot (`loadCgImageGroup`, `src/game/rop4/boot.js`), and the new
 *  `src/render/rop4/effect-sprites.js` draws three of the four opcode
 *  families at the reversed origins pinned by
 *  tests/rop4-sprite-positions.test.js:
 *  - ops 20/21 event sprites (27 records): full chain implemented —
 *    position `X0 = s16[evm+0x394]+4*s16[evm+0x3BE]`, `Y0 =
 *    s16[disp+8]+s16[disp+4]`, plus caller frame adjustment; child
 *    `action-byte & 0x1f`; PostRender gate `s8[evm+0x320] ∉ {0,1,4,5}`
 *    read LIVE from the VM bank (`session.game.battleBusy4`: op60 arms
 *    0 @0x834b8, op59 writes 4, resolveBattle writes 2/3/5/0xff),
 *    evaluated BEFORE any position word. Paint-PROVEN at the render
 *    layer (df1495_0 child 0: 7,317 disciplined pixels; df1491_0 child
 *    5: 1,527). The X0 base `s16[evm+0x394]` is now banked as a
 *    last-writer marker (`session.game.evm394`: op60 BattleStart @0x83400
 *    and op58 BattleTwo @0x89c34 mark `centre`, op67 SetCenterFace
 *    @0x7e5b4 marks `centreFace`, op66 SetTextBoxWithFace @0x83134 fails
 *    closed on unmodelled gate cells — full map in
 *    .analysis/rop4/spec-content/evm394-model.md, every branch target
 *    PC+8) and resolved at paint time against the LIVE display halves
 *    (`evm394LiveBase`: [disp+0xa] = live origin-X, [disp+0xe] = live
 *    width — zero baked values); `s16[evm+0x3BE]` is the boot's
 *    render-tick counter (seed/reset 0, `+1 iff <= 4` per hook-attempt
 *    frame @0x81708). The action-frame extents are now a port source — read
 *    from the decoded definition (`evtSprDefPlacement`, @0xca02c/@0xca03c via
 *    leaf @0xd2818) and fed to `evtSprScreenPos`; a permitted record whose def
 *    has not been resolved fails closed naming the extent (@0xca02c) — an
 *    effect placed off a guessed extent would look finished, the worst outcome.
 *    `FreeAllSpr` (op18) clears to null.
 *  - op93 focus line (df1493_0): draws END-TO-END in boot — position is
 *    display-derived (`X = s16[d+2]+(s16[d+6]>>1)`, `Y =
 *    s16[d+4]+(s16[d+8]>>1)`), the record gate reads the live
 *    `focusLine{load}` latch (free/absent reads 0xff), the child is the
 *    live boot counter (`++` per draw `@0x837ac`). Child 0: 2,312
 *    disciplined pixels, buffer-exact in the frame.
 *  - op25 eye-play (4 records): both position arms implemented (main
 *    `[0x140]==0`, alt `[0x140]!=0` off the banked `match`) and
 *    paint-PROVEN at the render layer (slot0 df1572_0 child 0: 2,421;
 *    slot1 df1563_0 child 0: 9,644). The boot hook fails
 *    closed on `[evm+0x10C]` (`@0x819ec` — no port source) and honors
 *    `applied:false` as null (the live F7 latch saying no).
 *  With the sprite definitions staged (36 records df1527_0..df1562_0 under
 *  public/assets4/defs/, byte-verified) and parsed, 26 of the 35 draw at the
 *  effect renderer: `df2124_0` (popup) + `df1493_0` (focus, which also presents
 *  def 1529's action 0) + the 24 single/presentable-action-0 event sprites, each
 *  placed on its DECODED action-0 extents + child and painted buffer-exact — the
 *  authoritative count, ids that drew, and the ids that still refuse by name are
 *  proven in tests/rop4-spritedef-build.test.js. Boot's LIVE evt-spr hook still
 *  reports 2 (focus + popup) because the boot seam (host-integration's) does not
 *  yet resolve a def into the renderer, so a permitted record fails closed naming
 *  the extent word — never a guessed draw. Nine still refuse BY NAME:
 *  `df1491_0`/def 1527 and `df1494_0`/def 1530 (action 0 is a 0x7f blank frame —
 *  need the action-index word @0x812c8), the 4 op25 banners ([0x10C] @0x819ec),
 *  the map sliver df2123_0 (MapSetBack @0x94b0c), and the 2 def-less draw arms
 *  df2128_0/df2196_0. A move back — the effect-sprite hook deleted from
 *  `paintSceneFrame`, `focus93` no longer read from live `focusLine` effects, the
 *  VM marker writes removed from op60/op58/op67, or the boot 3BE counter reseeded
 *  to anything but 0 — reverts the pins below (permit-with-marker skips name the
 *  decoded extent `extentX @0xca02c`, never `frameAdjX @0xca144`, and never a draw).
 *
 *  NOT built, by design: op101 draws no image (shake amplitude via
 *  `SetEffShake @0xa81f8` — untouched) and no case 99 was added (the
 *  port halts on op99; zero reachable sites, nothing lost).
 *
 *  HARD RULE honored: no image is ever opened/viewed. Addresses,
 *  instruction words, ids, counts, and source-text scans only.
 *
 *  Owns: this file + tests/fixtures/rop4-effect-renderer/. Reads (never
 *  writes): src/**, public/assets4/images/cg.json + manifest, the native
 *  binary, coverage/reach fixtures. Builds the rop4 effect block:
 *  effect-sprites.js, boot.js paint lines (app.js untouched — pixels
 *  ride the frame like the popup icon), the VM evm394 marker writes
 *  (vm-rop4.js opcode arms only — state4.js untouched, the marker rides
 *  undefined pre-write).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import {
  ROP4_CG_EFFECT_ASSETS,
  effectCgAssetForImage,
  eyePlayCgAssets,
  iconThumbsCgAsset,
  collectPopupCgAsset,
  mapSliverCgAsset,
  titlePlatesCgAsset,
  cgImageGroupUrl,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-effect-renderer', 'renderer-map.json'), 'utf8'));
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

/** All src .js files as text (for the zero-consumers scan; reads only). */
function srcJsFiles() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.js')) out.push(p);
    }
  };
  walk(path.join(ROOT, 'src'));
  return out;
}
/** Code (non-comment) lines mentioning `name(` — def + call sites, no prose. */
function codeHits(name) {
  const hits = [];
  for (const file of srcJsFiles()) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      const code = line.split('//')[0];
      const t = code.trim();
      if (t.startsWith('*') || t.startsWith('/*')) return;
      if (code.includes(`${name}(`)) hits.push(`${path.relative(ROOT, file).split(path.sep).join('/')}:${i + 1}:${t.slice(0, 100)}`);
    });
  }
  return hits;
}
/** Code (non-comment) lines mentioning a bare token (for baked-value scans). */
function codeTokenLines(relFile, token) {
  const lines = fs.readFileSync(path.join(ROOT, relFile), 'utf8').split('\n');
  const hits = [];
  lines.forEach((line, i) => {
    const code = line.split('//')[0];
    const t = code.trim();
    if (t.startsWith('*') || t.startsWith('/*')) return;
    if (code.includes(token)) hits.push(`${i + 1}:${t.slice(0, 100)}`);
  });
  return hits;
}

/* ---------------- 1. the seam: loader wired once per boot, cached ---------------- */

test('rop4 effect-renderer: loadCgImageGroup is defined once and called once per boot (boot.js)', () => {
  const hits = codeHits('loadCgImageGroup');
  // The df2120_0 digit-strip staging added one line to ROP4_CG_EFFECT_ASSETS
  // in images.js, so the definition moved 1135 -> 1138; move this back and it
  // names a line images.js no longer has (the CG list shrank again). Match on
  // code, not a fragile line number: the INTENT (one def + one boot call) is
  // the assertion.
  // [p4-H2 move-back] the paint-pipeline hunks (camera/icon/show-title hooks)
  // shifted boot.js, so the once-per-boot call's LINE number is no longer 597
  // — normalized away the same way images.js's is; the intent (one def + one
  // boot call) is unchanged.
  const norm = (arr) => arr.map((h) => h
    .replace(/^src\/render\/rop4\/images\.js:\d+:/, 'src/render/rop4/images.js:<line>:')
    .replace(/^src\/game\/rop4\/boot\.js:\d+:/, 'src/game/rop4/boot.js:<line>:'));
  assert.deepEqual(norm(hits), [
    'src/game/rop4/boot.js:<line>:const group = await loadCgImageGroup(fetchJsonImages);',
    'src/render/rop4/images.js:<line>:export async function loadCgImageGroup(fetchJson) {',
  ], 'loadCgImageGroup has exactly two code mentions: its definition and the once-per-boot call in cgPixelsForBoot');
  // A move back to the definition-only single hit would mean the loader
  // wiring was reverted: pixelsForCurrent would serve room groups only and
  // all 38 staged effect assets would go inert again (staged files, zero
  // drawn pixels). That regression is this assertion failing.
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.ok(boot.includes('cgPixelsForBoot'), 'boot.js caches the CG group beside pixelCache (cgPixelsForBoot)');
  assert.ok(boot.includes('loadSceneImageGroup'), 'boot.js still loads scene groups (the contrast)');
  assert.ok(boot.includes('loadBankImageGroup'), 'boot.js still loads bank groups (the contrast)');
});

test('rop4 effect-renderer: boot loads the 38-asset CG group exactly once, room list unmoved', async () => {
  let cgFetches = 0;
  const fetchJson = async (p) => {
    if (p === 'images/cg.json') cgFetches += 1;
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  };
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Room list byte-identical: scene 163 renders the committed 30-call list
  // off bg df523_0 — CG wiring adds no room entry and moves no room byte.
  const { list, bgAsset, bg } = await boot.renderRoom();
  assert.equal(bgAsset, 'df523_0', 'scene 163 bg unmoved');
  assert.deepEqual([bg.w, bg.h], [324, 240], 'scene 163 bg dims unmoved');
  assert.equal(list.calls.length, 30, 'scene 163 room list still 30 calls');
  assert.equal(list.calls[0].kind, 'background', 'room list still opens on the bg');
  // The CG group loads once per boot no matter how many frames paint:
  // pixelsForCurrent (via the room paint below) + two direct reads.
  const first = await boot.cgPixels();
  assert.deepEqual([...first.group.assets].sort(), [...ROP4_CG_EFFECT_ASSETS].sort(), 'cg group == resolver list (38/38)');
  assert.ok(first.pixels.has('df2124_0'), 'popup icon asset rides the cached group');
  const report = await boot.paintSceneFrame({});
  assert.equal(report.calls, 30, 'paint report still counts the 30 room calls');
  const second = await boot.cgPixels();
  assert.ok(first === second, 'second read returns the cached object (no refetch)');
  assert.equal(cgFetches, 1, 'images/cg.json fetched exactly once per boot');
  // First-room payload unmoved: the per-room fetch is still exactly its own
  // group (scene_0.json + 1 asset file = 130,492 B on disk and manifest).
  const stagedManifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.deepEqual(stagedManifest.sizes.firstRoom, { scene: 0, assets: 1, bytes: 130492 },
    'manifest first-room still 130,492 B (CG rides a separate once-per-boot fetch)');
});

test('rop4 effect-renderer: cg.json has zero src/ consumers (group URL included)', () => {
  assert.equal(cgImageGroupUrl(), '/assets4/images/cg.json', 'cg group URL pack-local');
  const hits = codeHits('cgImageGroupUrl');
  // Line-independent (the df2120_0 staging shifted images.js by a line): the
  // INTENT is "referenced only inside its own module (def + self-call)".
  const norm = (arr) => arr.map((h) => h.replace(/^src\/render\/rop4\/images\.js:\d+:/, 'src/render/rop4/images.js:<line>:'));
  assert.deepEqual(norm(hits), [
    'src/render/rop4/images.js:<line>:export function cgImageGroupUrl() {',
    'src/render/rop4/images.js:<line>:const doc = await fetchJson(cgImageGroupUrl());',
  ], 'cgImageGroupUrl is referenced only inside its own module (def + self-call)');
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(!app.includes('loadCgImageGroup') && !app.includes('cg.json'),
    'the browser host never fetches cg.json either');
});

test('rop4 effect-renderer: staged group is 38 assets / 169 children, none drawn by the effect renderer', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'images', 'cg.json'), 'utf8'));
  assert.deepEqual(doc.assets, [...ROP4_CG_EFFECT_ASSETS], 'cg.json assets == resolver list (38/38)');
  assert.equal(doc.bindings.length, 13, '13 binding rows (9 opcode-carried + 4 op-less)');
  const manifest = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'images', 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.coverage.cg, { records: 38, children: 169 }, 'manifest cg cell 38/169 (was 35/166; +argrole-23 -> 37/168 with gauges, +df2120 -> 38/169)');
});

/* ---------------- 2. native draw addresses, per family ---------------- */

test('rop4 effect-renderer: ops 20/21 SetEffectImage @0x87a0c -> LoadEvtSpr @0x81100; @0x811ac is DrawBattleFace, the event sprites are DrawEffSprite @0x837d4', () => {
  // [P4-C29, B-S11] the live draw: EventMgr::PreRender @0x8abfc -> DrawScreenEffect @0x83b54 (`b`) -> DrawEffSprite -> SP_DrawSprite @0x83944
  assert.equal(guestBranchTarget(0x8abfc), 0x83b54, '@0x8abfc -> DrawScreenEffect @0x83b54');
  assert.equal(guestBranchTarget(0x83b54), 0x837d4, 'DrawScreenEffect is `b DrawEffSprite @0x837d4`');
  assert.equal(guestBranchTarget(0x83944), 0xca4bc, 'DrawEffSprite -> SP_DrawSprite @0xca4bc');
  assert.equal(guestBranchTarget(0x8b168), 0x87a0c, '@0x8b168 -> SetEffectImage @0x87a0c');
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) {
    assert.equal(guestBranchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr @0x81100`);
  }
  assert.equal(guestBranchTarget(0x81178), 0xcb094, '@0x81178 -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 -> DrawBattleFace @0x811ac (PostRender\'s battle arm, not the event sprites)');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, '@0x89730 -> DrawBattleFace @0x811ac (DrawBattle)');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc -> SP_DrawSprite_Res @0xca404');
  assert.equal(FUNCTION_WIDTHS_ROP4[20], 4, 'op20 width 4 (N=4 GetFuncByteToken @0x874a4 @0x87a48)');
  assert.equal(FUNCTION_WIDTHS_ROP4[21], 8, 'op21 width 8 (N=8 GetFuncByteToken @0x874a4 @0x87a84)');
});

test('rop4 effect-renderer: op93 LoadFocusLine @0x810b4 immediates (def 1529 / img 1493)', () => {
  assert.equal(guestBranchTarget(0x8b9d0), 0x810b4, '@0x8b9d0 -> LoadFocusLine @0x810b4');
  assert.equal(guestW32(0x810d4), 0xe3a02e5f, '@0x810d4 mov r2,#0x5f0');
  assert.equal(guestW32(0x810e0), 0xe2822009, '@0x810e0 add #9 (-> def 1529)');
  assert.equal(guestW32(0x810d8), 0xe3a03e5d, '@0x810d8 mov r3,#0x5d0');
  assert.equal(guestW32(0x810e4), 0xe2833005, '@0x810e4 add #5 (-> img 1493)');
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, '@0x810ec -> SP_LoadSpriteRes @0xcb094');
});

test('rop4 effect-renderer: op99 scroll slot tails to SetEffScroll @0xa7ec4 (op101 is shake, not scroll)', () => {
  // PC+8 correction (tests/rop4-sprite-positions.test.js): k=17 @0x88178 is
  // op99's scroll slot, NOT op101's — op101 (k=19 @0x8811c) tails to
  // SetEffShake @0xa81f8 and draws no image.
  assert.equal(guestBranchTarget(0x881c4), 0xa7ec4, '@0x881c4 -> SetEffScroll @0xa7ec4');
  assert.equal(guestBranchTarget(0x88134), 0xa81f8, '@0x88134 -> SetEffShake @0xa81f8 (op101, imageless)');
});

test('rop4 effect-renderer: op25 LoadEyePlay @0x80fbc immediates + draw @0x819e8', () => {
  assert.equal(guestBranchTarget(0x8b22c), 0x80fbc, '@0x8b22c -> LoadEyePlay @0x80fbc');
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r0,#8 (operand guard)');
  assert.equal(guestW32(0x80fe8), 0xe2812e62, '@0x80fe8 add 0x620');
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x80ffc), 0xe3a03e61, '@0x80ffc mov r3,#0x610');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes @0xcb094');
  assert.equal(guestBranchTarget(0x8a730), 0x819e8, '@0x8a730 -> eye-play draw fn @0x819e8');
  assert.equal(guestBranchTarget(0x81aa8), 0xc9f2c, '@0x81aa8 -> SP_DrawSpriteEff @0xc9f2c');
});

test('rop4 effect-renderer: non-opcode draws (icon loop, popup kind-1, title table PC+8, map thunk)', () => {
  assert.equal(guestW32(0x8025c), 0xe3a01e89, '@0x8025c mov r1,#0x890 (icon img base)');
  assert.equal(guestW32(0x80260), 0xe2811004, '@0x80260 add r1,#4 (-> 0x894 = 2196)');
  assert.equal(guestBranchTarget(0x80060), 0x9ad80, '@0x80060 -> child fetch (icon loop @0x8000c draws)');
  assert.equal(guestBranchTarget(0x800b8), 0x9e6d4, '@0x800b8 -> image blit (icon loop @0x8000c draws)');
  assert.equal(guestW32(0x95e48), 0xe3a01d21, '@0x95e48 mov r1,#0x840 (popup img base)');
  assert.equal(guestW32(0x95e4c), 0xe281100c, '@0x95e4c add r1,#0xc (-> 0x84c = 2124)');
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, '@0x95e54 -> LoadGbmMerger (2124 into obj+0x130)');
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968 (op117 collect path, popup draw @0x9544c)');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch (popup kind-1 draws child 1)');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit (popup kind-1 draws)');
  assert.equal(guestW32(0xccebc), 0x908ff103, '@0xccebc addls pc,pc,r3,lsl#2 (SetState dispatch)');
  assert.equal(guestBranchTarget(0xccec0), 0xccf84, 'DEFAULT @0xccf84 (table base @0xccec4 = PC+8, addls+4 is NOT case 0)');
  assert.equal(guestBranchTarget(0xccf10), 0xcd224, 'slot @0xccf10 (state 20) -> 2128 arm @0xcd224');
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (title plates 2128)');
  assert.equal(guestBranchTarget(0x96a6c), 0x94b0c, '@0x96a6c -> MapSetBack draw thunk (unconditional)');
  assert.equal(guestBranchTarget(0x96740), 0x94a64, '@0x96740 -> MapSetBack draw @0x94a64 (mode-3 block)');
});

/* ---------------- 3. reachability: rank by player visibility ---------------- */

test('rop4 effect-renderer: reachable-site counts pin the visibility ranking', () => {
  const byOp = new Map(COV.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(101).reachSites, 1482, 'op101 eff-scroll reachSites 1482/1734 (rank 1)');
  assert.equal(byOp.get(93).reachSites, 718, 'op93 focus-line reachSites 718/805');
  assert.equal(byOp.get(20).reachSites, 149, 'op20 reachSites 149/188');
  assert.equal(byOp.get(21).reachSites, 14, 'op21 reachSites 14/18');
  assert.equal(byOp.get(25).reachSites, 36, 'op25 reachSites 36/63');
  assert.deepEqual(byOp.get(25).reachBankList, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(byOp.get(75).reachSites, 35, 'op75 icon reachSites 35/35');
  assert.equal(byOp.get(117).reachSites, 69, 'op117 popup reachSites 69/80');
});

/* ---------------- 4. surface map: exists or does not ---------------- */

test('rop4 effect-renderer: fixture map agrees with the resolvers (ids only)', () => {
  assert.equal(MAP.format, 'roomofprey4-effect-renderer-map-v1', 'fixture format tag');
  assert.equal(MAP.families.length + MAP.draws.length, 8, '4 opcode families + 4 non-opcode draws');
  assert.equal(effectCgAssetForImage(0), 'df1491_0', 'op20 image 0 -> 1491');
  assert.equal(effectCgAssetForImage(2), 'df1493_0', 'op93 focus-line image 2 -> 1493');
  assert.equal(effectCgAssetForImage(4), 'df1495_0', 'op20 image 4 -> 1495 (t0=4 alias through the ops 20/21 path)');
  assert.deepEqual(eyePlayCgAssets(0), ['df1572_0', 'df1563_0'], 'op25 operand 0 banners');
  assert.deepEqual(eyePlayCgAssets(1), ['df1572_0', 'df1564_0'], 'op25 operand 1 banners');
  assert.deepEqual(eyePlayCgAssets(8), ['df1572_0', 'df1571_0'], 'op25 operand 8 banners');
  assert.equal(iconThumbsCgAsset(), 'df2196_0', 'op75 icon thumbs');
  assert.equal(collectPopupCgAsset(), 'df2124_0', 'op117 collect popup');
  assert.equal(mapSliverCgAsset(), 'df2123_0', 'frame-init map sliver');
  assert.equal(titlePlatesCgAsset(), 'df2128_0', 'title-boot plates');
  const staged = new Set(ROP4_CG_EFFECT_ASSETS);
  for (const row of [...MAP.families, ...MAP.draws]) {
    for (const a of (row.assets ?? [row.asset])) assert.ok(staged.has(a), `${a} is a staged cg.json asset`);
  }
});

test('rop4 effect-renderer: effect-sprites.js exists and owns 20/21+93+25; renderer/cg-overlay still absent', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-sprites.js')),
    'effect-sprites.js exists (ops 20/21 + op93 + op25 at reversed origins, live words only)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-renderer.js')),
    'no effect-renderer module (that name stays unbuilt; positions spec pins its absence)');
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'render', 'rop4', 'cg-overlay.js')),
    'no cg-overlay module either');
  const boot = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.ok(boot.includes('effect-sprites.js'), 'boot.js imports the effect-sprite module');
  assert.ok(boot.includes('resolveFocusChild'), 'boot.js resolves focus pixels from the cached CG group');
  assert.ok(boot.includes('focus93'), 'boot.js reports the op93 paint (focus93, null when the gate says no)');
  assert.ok(boot.includes('eyeRecordGate'), 'boot.js enforces the op25 record gate');
  // [P4-C29, B-S11] the ops 20/21 sprites are DrawEffSprite's (@0x837d4): boot builds its leaf calls; the battle-face hook is gone
  assert.ok(boot.includes('evtSprUnitOps'), 'boot.js builds the DrawEffSprite leaf calls of the VM\'s frame record');
  assert.ok(boot.includes('evtSprPrepare'), 'boot.js loads the slots\' resources before a frame paints them');
  assert.ok(!boot.includes('evtSprScreenPos('), 'no DrawBattleFace placement for the event sprites');
  assert.ok(!boot.includes('evtSprPostRenderGate('), 'no battle-busy gate on the event sprites (DrawEffSprite has none)');
  assert.ok(!boot.includes('evtSprAnim3BE'), 'no 0x3BE counter on the event sprites');
  // A move back (hook deleted, or focus93 no longer read from live
  // focusLine effects) reverts df1493_0 to inert: exactly the boot
  // paint tests below fail.
});

test('rop4 effect-renderer: no case 99 added, op101 left alone (imageless shake)', () => {
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'vm-rop4.js'), 'utf8');
  assert.ok(!vm.includes('case 99:'), 'vm has no case 99 (op99 scroll halts; nothing added speculatively)');
  assert.ok(vm.includes("strength, via: 'SetEffShake'"), 'port banks op101 strength as shake envelope (no image)');
  const mod = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-sprites.js'), 'utf8');
  assert.deepEqual(codeTokenLines('src/render/rop4/effect-sprites.js', 'case 99'), [],
    'effect-sprites.js adds no case 99 either (prose may name it; code must not)');
  assert.deepEqual(codeTokenLines('src/render/rop4/effect-sprites.js', 'op101('), [], 'no op101 image path in code (prose only)');
});

test('rop4 effect-renderer: VM banks these as effect records with no pixel consumer of its own', () => {
  const vm = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'vm-rop4.js'), 'utf8');
  for (const t of ["type: 'effectImage'", "type: 'focusLine'", "type: 'battleCheck'", "type: 'iconImage'"]) {
    assert.ok(vm.includes(t), `vm banks ${t} records`);
  }
  assert.ok(vm.includes("type: 'screenEffect'"), 'vm banks screenEffect records (op101)');
  assert.ok(!vm.includes('1491') && !vm.includes('loadCgImageGroup') && !vm.includes('cg.json'),
    'the VM never references staged pixels (reader-side gap, not writer-side)');
});

/* ---------------- 5. the pin, rewritten forward: 2 draw in boot, 26 at the renderer ---------------- */

test('rop4 effect-renderer: 2 draw in boot (popup + focus), the 24 event sprites draw at the renderer (rop4-spritedef-build)', async () => {
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  globalThis.ImageData = globalThis.ImageData ?? class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Clean frame: popup unparked, no focus latch, no sprites, no eye —
  // every family null, room list unmoved.
  const plain = await boot.paintSceneFrame({});
  assert.equal(plain.popup, null, 'unparked frame carries no popup paint');
  assert.equal(plain.focus93, null, 'unlatched frame carries no focus paint');
  assert.equal(plain.evtSpr, null, 'sprite-free frame carries no evt-spr skip');
  assert.equal(plain.eye25, null, 'check-free frame carries no eye skip');
  assert.equal(plain.calls, 30, 'room list unmoved');
  // Focus latch live -> df1493_0 draws (the second of the two).
  boot.session.effects.push({
    type: 'focusLine', mapId: 163, opcode: 93, operands: [1], load: true, via: 'LoadFocusLine',
  });
  const lit = await boot.paintSceneFrame({});
  assert.equal(lit.focus93.asset, 'df1493_0', 'boot LIVE hook: 2 draw (df2124_0 popup + df1493_0 focus); the 24 event sprites draw at the renderer (rop4-spritedef-build)');
  assert.equal(lit.calls, 30, 'focus is overlay, never a room entry');
});

/* ---------------- 6. paint proof: counts only, never a view ---------------- */

/** Disciplined painted-pixel count (alpha > 127 AND r+g+b > 30), integer counts only. */
function countPaintedRgba(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

async function cgMap() {
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  return boot.cgPixels();
}

function blankTarget(w, h) {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}

/** Every disciplined source pixel lands buffer-exact (exact RGB, alpha 255). */
function assertBufferExact(target, sprite, x, y) {
  let painted = 0;
  let exact = 0;
  for (let i = 0; i < sprite.w * sprite.h; i += 1) {
    const a = sprite.rgba[i * 4 + 3];
    const s = sprite.rgba[i * 4] + sprite.rgba[i * 4 + 1] + sprite.rgba[i * 4 + 2];
    if (!(a > 127 && s > 30)) continue;
    painted += 1;
    const dx = x + (i % sprite.w);
    const dy = y + Math.floor(i / sprite.w);
    const d = (dy * target.width + dx) * 4;
    const s4 = i * 4;
    if (target.data[d] === sprite.rgba[s4] && target.data[d + 1] === sprite.rgba[s4 + 1]
      && target.data[d + 2] === sprite.rgba[s4 + 2] && target.data[d + 3] === 255) exact += 1;
  }
  return { painted, exact };
}

test('rop4 effect-renderer: df2124 child 1 is 373 painted pixels under pack-4 black-opaque', async () => {
  const { expandStagedChild } = await import('../src/render/rop4/images.js');
  const {
    layoutRoP4ItemPopup,
    popupIconPlacement,
    resolvePopupIconPixels,
    compositePopupIcon,
    countRop4PaintedPixels,
    describeRoP4ItemPopupIcon,
  } = await import('../src/render/rop4/itempopup.js');
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const cg = await boot.cgPixels();
  const icon = resolvePopupIconPixels(cg.pixels);
  assert.equal(icon.asset, 'df2124_0', 'kind-1 arm paints the collect-popup container');
  assert.equal(icon.child, 1, 'kind-1 arm paints child 1 (@0x95630 fetch / @0x95694 blit)');
  assert.deepEqual([icon.w, icon.h], [26, 28], 'staged child-1 dims');
  assert.equal(countRop4PaintedPixels(icon.rgba, icon.w * icon.h), 373,
    'child 1 paints 373 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(icon.rgba, icon.w * icon.h), 373,
    'independent recount agrees (no shared-code mirage)');
  // Pack 4's rule, pinned on staged bytes: df2124_0 child 0 carries 56
  // opaque-black pixels (alpha 255, r+g+b == 0) through the DEFAULT
  // key-only expansion. A packs-1-3 transparent-black rule would zero all
  // 56 — the compositing below must use pack 4's rule.
  const child0 = cg.pixels.get('df2124_0').children[0];
  const rgba0 = expandStagedChild(child0);
  let opaqueBlack = 0;
  for (let i = 0; i < child0.w * child0.h; i += 1) {
    if (rgba0[i * 4 + 3] > 127 && (rgba0[i * 4] + rgba0[i * 4 + 1] + rgba0[i * 4 + 2]) === 0) opaqueBlack += 1;
  }
  assert.equal(opaqueBlack, 56, 'child 0 keeps 56 opaque-black pixels (pack-4 black-OPAQUE, not keyed away)');
  // A blank canvas scores 0 by construction — the predicate's floor.
  const blank = new Uint8ClampedArray(400 * 240 * 4);
  assert.equal(countRop4PaintedPixels(blank, 400 * 240), 0, 'blank canvas scores 0');
  // Placement is the decoded native struct S (+0x14,+0x37) at the 400x240 fixture halves.
  // move back means: the fallback centering (187,164) returned in place of @0x9544c.
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.deepEqual({ ...popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 },
    'icon sits at the native collect-popup position (@0x9544c, S7c+0x14 / S80+0x37)');
  const desc = describeRoP4ItemPopupIcon(layout);
  assert.equal(desc.asset, 'df2124_0');
  assert.equal(desc.child, 1);
  assert.match(desc.position, /@0x9544c/, 'placement cites the native draw routine');
  // Unit composite into a blank buffer: 373 painted, 0 clipped.
  const target = blankTarget(400, 240);
  const done = compositePopupIcon(target, icon, { x: 20, y: 55 });
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the native placement');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 373, 'composited buffer scores exactly the icon count');
});

test('rop4 effect-renderer: the collect card is the HUD frame\'s, not a room-frame composite (no popup paint in paintSceneFrame)', async () => {
  // [rop4-parity-ui] The pre-audit compositor painted df2124_0 into the room frame for a parked 'itemPopup' wait. Natively the card is
  // GameFrame::DrawCollectPopup @0x9544c in PostRender (src/ui/rop4/frames/collectpopup.js, replayed against the shipped routine by
  // tests/rop4-parity-ui-hud2.test.js: kind 0 item icon df483_0, kinds 1..3 df2124_0 child kind at (20, 55), kind 4 child 4 bottom right),
  // free-running and never a VM wait; paintSceneFrame draws the room only.
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
    const { resolvePopupIconPixels } = await import('../src/render/rop4/itempopup.js');
    const fetchJson = async (p) => JSON.parse(
      fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({
        putImageData: () => {},
        strokeRect: () => {}, fillRect: () => {}, fillText: () => {},
        set fillStyle(_) {}, set strokeStyle(_) {}, set globalAlpha(_) {},
      }),
    };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    const plain = await boot.paintSceneFrame({});
    assert.equal(plain.popup, null, 'unparked frame carries no popup paint');
    assert.equal(plain.calls, 30, 'room list unmoved');
    // a queued card and the (never reached) legacy wait name change nothing in the room frame
    boot.session.effects.push({
      type: 'profileSwitch', mapId: 163, opcode: 117, operands: [10],
      id: 10, value: 1, before: 0, wrote: true, popupFired: true, via: 'SetSwitch75',
    });
    boot.session.queueCollect4(1, 10);
    const rep = await boot.paintSceneFrame({});
    assert.equal(rep.calls, 30, 'room list still 30 calls');
    assert.equal(rep.popup, null, 'the room frame paints no popup: the HUD frame owns the card');
    // the staged icon the HUD frame blits is still the 373-pixel decode
    const cg = await boot.cgPixels();
    const icon = resolvePopupIconPixels(cg.pixels);
    assert.deepEqual([icon.asset, icon.child, icon.w, icon.h], ['df2124_0', 1, 26, 28], 'df2124_0 child 1 is staged (26x28)');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('rop4 effect-renderer: ops 20/21 paint at the reversed origin (df1495_0 child 0: 7,317)', async () => {
  const {
    evtSprScreenPos,
    evtSprChildIndex,
    evtSprPostRenderGate,
    resolveEvtSprChild,
    compositeEffectSprite,
    countRop4PaintedPixels,
    describeEffectSpriteDraw,
  } = await import('../src/render/rop4/effect-sprites.js');
  const cg = await cgMap();
  // Live words (caller-read, never baked): X0 = 50 + 4*10 = 90
  // (@0x81218/@0x811f4/@0x81230); Y0 = 100 + 20 = 120
  // (@0x811dc/@0x811e0/@0x812ac); the action-frame extents now come from the
  // decoded definition (evtSprDefPlacement, @0xca02c/@0xca03c) — fed through 0/0
  // here to isolate the origin arithmetic (the real df1531 extents + every
  // record's decoded placement are proven in tests/rop4-spritedef-build.test.js).
  // move back: a frameAdjX/frameAdjY word here (the removed caller-adjustment
  // refusal) means the def stopped feeding placement and the 24 event sprites
  // went dark again.
  const at = evtSprScreenPos({ evm394: 50, evm3BE: 10, d4: 20, d8: 100, extentX: 0, extentY: 0 });
  assert.deepEqual({ ...at }, { x: 90, y: 120 }, 'reversed origin arithmetic (no immediates, no constants)');
  // Record gate open (state 2 draws; 0/1/4/5 do not — proven below).
  assert.equal(evtSprPostRenderGate(2), true, 'PostRender @0x8a6b8 draws state 2');
  // Child: action byte 0 & 0x1f = 0 (the op20 t0=4 alias record df1495_0,
  // 80x120, single staged child — shared with op99's scroll image).
  const child = evtSprChildIndex(0, cg.pixels.get('df1495_0').children.length);
  assert.equal(child, 0, 'action-byte & 0x1f (@0xca00c)');
  const spr = resolveEvtSprChild(cg.pixels, 4, child);
  assert.equal(spr.asset, 'df1495_0', 'op20 image 4 -> 1495 (alias, same staged record)');
  assert.deepEqual([spr.w, spr.h], [80, 120], 'staged child dims');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 7317,
    '7,317 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 7317, 'independent recount agrees');
  const desc = describeEffectSpriteDraw({
    family: 'ops20/21', op: 20, asset: spr.asset, child, x: at.x, y: at.y,
    draw: '@0x811ac', arm: '@0x8a6b8',
  });
  assert.equal(desc.asset, 'df1495_0');
  // Composite into a blank buffer at the reversed origin: exact fit
  // (90+80 x 120+120 inside 400x240), zero clipped, buffer-exact.
  // [p4-H9] the anchor word CENTRES: @0xca17c bakes 0x12 into the join's
  // DrawEffect, @0x6835c/@0x68368 subtract half the cell — box top-left
  // (90-40, 120-60) = (50,60).
  const target = blankTarget(400, 240);
  const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
  assert.deepEqual({ ...done.placedAt }, { x: 50, y: 60 }, 'drawn box = anchor minus half the footprint');
  assert.deepEqual({ ...done.anchor }, { x: 90, y: 120 }, 'the word is echoed as the anchor');
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the reversed origin');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 7317, 'composited buffer scores exactly the sprite count');
  const { painted, exact } = assertBufferExact(target, spr, 50, 60);
  assert.equal(painted, 7317, 'sprite holds 7,317 disciplined pixels');
  assert.equal(exact, 7317, 'all 7,317 land buffer-exact at the reversed origin');
});

test('rop4 effect-renderer: ops 20/21 child mask (action 0x26 -> 6, df1491_0: 1,527)', async () => {
  const {
    evtSprChildIndex,
    resolveEvtSprChild,
    compositeEffectSprite,
    countRop4PaintedPixels,
  } = await import('../src/render/rop4/effect-sprites.js');
  const cg = await cgMap();
  const child = evtSprChildIndex(0x26, cg.pixels.get('df1491_0').children.length);
  assert.equal(child, 6, '0x26 & 0x1f = 6 (@0xca00c, not the raw byte)');
  const spr = resolveEvtSprChild(cg.pixels, 0, child);
  assert.equal(spr.asset, 'df1491_0', 'op20 image 0 -> 1491');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 1527, '1,527 disciplined pixels');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 1527, 'independent recount agrees');
  // [p4-H9] the 121x74 child CENTRES on the word (@0x9e5c0 → @0x6835c):
  // anchor (10+60, 10+37) = (70,47) lands the box exactly at (10,10).
  const target = blankTarget(400, 240);
  const doneMask = compositeEffectSprite(target, spr, { x: 10 + (spr.w >> 1), y: 10 + (spr.h >> 1) });
  assert.deepEqual({ ...doneMask.placedAt }, { x: 10, y: 10 }, 'centred box top-left');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 1527, 'composited buffer scores exactly the sprite count');
});

test('rop4 effect-renderer: op93 paints the live centre (df1493_0 child 0: 2,312)', async () => {
  const {
    readRoP4DisplayLive,
    displayHalves,
    focusScreenPos,
    focusRecordGate,
    focusChildIndex,
    resolveFocusChild,
    compositeEffectSprite,
    countRop4PaintedPixels,
  } = await import('../src/render/rop4/effect-sprites.js');
  const cg = await cgMap();
  // Display halves read live (paint arg -> canvas -> registry); origin
  // halves structurally 0 (no scroll layer on the host paint path).
  const live = readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 });
  assert.deepEqual({ ...live }, { w: 400, h: 240 }, 'live view size (canvas wins over fallback)');
  const halves = displayHalves(live, 0, 0);
  const at = focusScreenPos(halves);
  assert.deepEqual({ ...at }, { x: 200, y: 120 }, 'device-derived centre (zero immediates)');
  // Record gate: load latch 0 draws; free 0xff does not.
  assert.equal(focusRecordGate(0), true, 'PostRender @0x8a558 draws while +0x2ce == 0');
  assert.equal(focusRecordGate(0xff), false, 'free arm (0xff) draws nothing');
  // Child: live counter 0 -> child 0 (89x83, 4 staged children).
  const child = focusChildIndex(0, cg.pixels.get('df1493_0').children.length);
  assert.equal(child, 0, 'counter [evm+0x310] (++ per draw @0x837ac)');
  const spr = resolveFocusChild(cg.pixels, child);
  assert.equal(spr.asset, 'df1493_0', 'img 1493 (mov @0x810d8 + add @0x810e4)');
  assert.deepEqual([spr.w, spr.h], [89, 83], 'staged child-0 dims');
  assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 2312,
    '2,312 disciplined pixels (alpha > 127 AND r+g+b > 30)');
  assert.equal(countPaintedRgba(spr.rgba, spr.w * spr.h), 2312, 'independent recount agrees');
  const target = blankTarget(400, 240);
  const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
  // [p4-H9] focus blits via @0x837a8 -> @0xca404 -> the @0xc9f2c join (hard
  // 0x12 @0xca17c): the CENTRE word (200,120) draws the 89x83 child's box at
  // (200-44, 120-41) = (156,79) (@0x6835c/@0x68368).
  assert.deepEqual({ ...done.placedAt }, { x: 156, y: 79 }, 'centred box on the live word');
  assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping at the live centre');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 2312, 'composited buffer scores exactly the sprite count');
  const { painted, exact } = assertBufferExact(target, spr, 156, 79);
  assert.equal(painted, 2312, 'sprite holds 2,312 disciplined pixels');
  assert.equal(exact, 2312, 'all 2,312 land buffer-exact at the live centre');
});

test('rop4 effect-renderer: op25 paints both arms (slot0 df1572_0: 2,421; slot1 df1563_0: 9,644)', async () => {
  const {
    eyeScreenPos,
    eyeRecordGate,
    eyeChildIndex,
    resolveEyeRow,
    compositeEffectSprite,
    countRop4PaintedPixels,
  } = await import('../src/render/rop4/effect-sprites.js');
  const cg = await cgMap();
  const halves = (match140) => ({ d2: 0, d4: 0, d6: 400, d8: 240, match140 });
  // Main arm ([0x140]==0): X = 0+400-0x69 = 295; Y = 0+0x11+(240>>1) = 137.
  const main = eyeScreenPos(halves(0));
  assert.deepEqual({ ...main }, { x: 295, y: 137, arm: 'main' }, 'main arm (@0x81a20-@0x81a3c)');
  // Alt arm ([0x140]!=0): X = 0+0x69 = 105; Y = 0+0x36+(400>>1) = 254.
  const alt = eyeScreenPos(halves(1));
  assert.deepEqual({ ...alt }, { x: 105, y: 254, arm: 'alt' }, 'alt arm (@0x81b18-@0x81b28, both arms implemented)');
  // Record gates: F7 AND 10C; either zero draws nothing.
  assert.equal(eyeRecordGate({ flagF7: 1, cell10C: 1 }), true, 'both latches draw');
  assert.equal(eyeRecordGate({ flagF7: 0, cell10C: 1 }), false, 'F7 == 0 draws nothing');
  assert.equal(eyeRecordGate({ flagF7: 1, cell10C: 0 }), false, '[0x10C] == 0 draws nothing');
  // Slot0 (df1572_0, always) child 0 at the main origin; the 400-wide
  // target clips it, so prove on a roomier buffer (canvas reality is
  // reported, never hidden — target size is scaffolding, not an origin).
  const slot = eyeChildIndex({ slotF8: 0, frame138: 0, childCount: 5 });
  assert.equal(slot, 0, 'slot + frame (@0x81a5c/@0x81ab8)');
  const spr0 = resolveEyeRow(cg.pixels, 0, 0, slot);
  assert.equal(spr0.asset, 'df1572_0', 'operand 0 slot0 (always)');
  assert.equal(countRop4PaintedPixels(spr0.rgba, spr0.w * spr0.h), 2421, '2,421 disciplined pixels');
  assert.equal(countPaintedRgba(spr0.rgba, spr0.w * spr0.h), 2421, 'independent recount agrees');
  const wide = blankTarget(800, 480);
  const done0 = compositeEffectSprite(wide, spr0, { x: main.x, y: main.y });
  // [p4-H9] @0x81aa8 calls the join DIRECTLY (hard 0x12 @0xca17c): the
  // 208x107 row CENTRES on the word — (295-104, 137-53) = (191,84).
  assert.deepEqual({ ...done0.placedAt }, { x: 191, y: 84 }, 'centred main-arm box (@0x6835c/@0x68368)');
  assert.deepEqual({ ...done0.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping on the roomier buffer');
  assert.equal(countRop4PaintedPixels(wide.data, 800 * 480), 2421, 'main-arm buffer scores exactly the row count');
  const { painted: p0, exact: e0 } = assertBufferExact(wide, spr0, 191, 84);
  assert.equal(p0, 2421, 'row holds 2,421 disciplined pixels');
  assert.equal(e0, 2421, 'all 2,421 land buffer-exact on the main arm');
  // Slot1 banner row (operand 0 -> df1563_0) resolves and paints at the
  // module layer; the banner-switch word that selects it per frame is
  // the bounded unknown, so the boot fails closed on it (proven below).
  const spr1 = resolveEyeRow(cg.pixels, 0, 1, 0);
  assert.equal(spr1.asset, 'df1563_0', 'operand 0 slot1 banner');
  assert.equal(countRop4PaintedPixels(spr1.rgba, spr1.w * spr1.h), 9644, '9,644 disciplined pixels');
  assert.equal(countPaintedRgba(spr1.rgba, spr1.w * spr1.h), 9644, 'independent recount agrees');
  const wide1 = blankTarget(800, 480);
  compositeEffectSprite(wide1, spr1, { x: main.x, y: main.y });
  assert.equal(countRop4PaintedPixels(wide1.data, 800 * 480), 9644, 'banner-row buffer scores exactly its count');
  // Alt-arm placement composites the same row without clipping on the
  // roomier buffer (native alt-Y is device-dependent; live halves rule).
  const wideAlt = blankTarget(800, 480);
  const doneAlt = compositeEffectSprite(wideAlt, spr0, { x: alt.x, y: alt.y });
  assert.deepEqual({ ...doneAlt.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, 'no clipping on the alt arm either');
  assert.equal(countRop4PaintedPixels(wideAlt.data, 800 * 480), 2421, 'alt-arm buffer scores exactly the row count');
});

/* ---------------- 7. fail-closed: the gate saying no draws nothing ---------------- */

test('rop4 effect-renderer: ops 20/21 gates fail closed (states 0/1/4/5 draw nothing; missing words named)', async () => {
  const {
    evtSprPostRenderGate,
    evtSprScreenPos,
    evtSprChildIndex,
  } = await import('../src/render/rop4/effect-sprites.js');
  for (const s of [0, 1, 4, 5]) {
    assert.equal(evtSprPostRenderGate(s), false, `PostRender @0x8a6b8 skips state ${s}`);
  }
  for (const s of [2, 3, 6, 7]) {
    assert.equal(evtSprPostRenderGate(s), true, `PostRender @0x8a6b8 draws state ${s}`);
  }
  // PIN MOVED FORWARD (battle-draw-build job): {0,1,4,5} are no longer a
  // dead refusal. The native @0x8a690-@0x8a6ac routes those states to
  // DrawBattle @0x89604 (`bl @0x8a6f0`), and the port now routes them
  // through rop4BattlePostRenderArm -> compositeBattlePostRender
  // (src/render/rop4/battle.js) instead of painting nothing. The evt-spr
  // gate above is unchanged and still correct (DrawBattle owns that frame).
  // move-back-means: deleting src/render/rop4/battle.js + the {0,1,4,5} arm
  // and hook in effect-sprites.js restores the blank room frame this pinned;
  // this import fails first.
  const { rop4BattlePostRenderArm, compositeBattlePostRender } = await import('../src/render/rop4/battle.js');
  for (const s of [0, 1, 4, 5]) {
    assert.equal(rop4BattlePostRenderArm(s), true, `PostRender @0x8a6ac routes state ${s} to DrawBattle @0x89604 (was: painted nothing)`);
  }
  for (const s of [2, 3]) {
    assert.equal(rop4BattlePostRenderArm(s), false, `state ${s} stays on the evt-spr/face/text path`);
  }
  assert.equal(typeof compositeBattlePostRender, 'function', 'the battle hook is the {0,1,4,5} arm');
  // stub 2d ctx (a plain empty buffer): fixture data, never a live sample.
  const noBattle = compositeBattlePostRender(
    { getImageData: () => ({ data: new Uint8ClampedArray(400 * 240 * 4), width: 400, height: 240 }), putImageData: () => {} },
    { w: 400, h: 240, battle: { state: 2 }, frame: 0 },
  );
  assert.equal(noBattle.visible, false, 'state 2 is not a battle arm (no battle paint)');
  assert.throws(() => evtSprScreenPos({ d4: 0, d8: 240 }),
    /evm394.*@0x81218/, 'missing X0 base names s16[evm+0x394] @0x81218');
  assert.throws(() => evtSprScreenPos({ evm394: 0, d4: 0, d8: 240 }),
    /evm3BE.*@0x811f4/, 'missing X0 stride names s16[evm+0x3BE] @0x811f4');
  assert.throws(() => evtSprScreenPos({ evm394: 0, evm3BE: 0, d4: 0, d8: 240 }),
    /extentX.*@0xca02c/, 'missing action-frame extent names the decoded width extent @0xca02c (leaf @0xd2818)');
  // move back: the old refusal named the caller frame adjustment `frameAdjX
  // @0xca144`; the def now supplies the extents, so a permitted record with no
  // resolved extent names the extent read instead (the two blank-action defs
  // and the banners still fail closed by name — @0x812c8 / [0x10C] @0x819ec).
  assert.throws(() => evtSprChildIndex(7, 1),
    /count gate @0xca19c/, 'child past the staged count names the count gate');
});

test('rop4 effect-renderer: op93 + op25 gates fail closed (0xff / 0 / missing named)', async () => {
  const {
    focusRecordGate,
    focusChildIndex,
    eyeRecordGate,
    eyeChildIndex,
    resolveEyeRow,
  } = await import('../src/render/rop4/effect-sprites.js');
  assert.equal(focusRecordGate(0xff), false, 'free arm (0xff @0x80a84) draws nothing');
  assert.throws(() => focusChildIndex(4, 4), /staged count 4/, 'focus child past count names it');
  assert.equal(eyeRecordGate({ flagF7: 0, cell10C: 0 }), false, 'both gates zero draws nothing');
  assert.throws(() => eyeRecordGate({ flagF7: 1 }), /@0x819ec/, 'missing [0x10C] names @0x819ec');
  assert.throws(() => eyeRecordGate({ cell10C: 1 }), /@0x8a520/, 'missing [0xF7] names @0x8a520');
  assert.throws(() => eyeChildIndex({ slotF8: 0, frame138: 9, childCount: 5 }), /staged count 5/, 'eye child past count names it');
  assert.throws(() => resolveEyeRow(new Map(), 2, 0, 0), /operand 2/, 'unobserved operand 2 fails closed (corpus {0,1,8})');
  assert.throws(() => resolveEyeRow(new Map(), 9, 0, 0), /operand 9/, 'guard operand 9 fails closed');
});

/* ---------------- 8. origins are read live: zero baked values ---------------- */

test('rop4 effect-renderer: positions follow the live display (no baked origin)', async () => {
  const {
    readRoP4DisplayLive,
    displayHalves,
    focusScreenPos,
    eyeScreenPos,
  } = await import('../src/render/rop4/effect-sprites.js');
  // Precedence: explicit arg -> canvas -> fallback; nothing baked.
  assert.deepEqual({ ...readRoP4DisplayLive({ displayW: 800, displayH: 480, canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }) },
    { w: 800, h: 480 }, 'explicit arg wins');
  assert.deepEqual({ ...readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }) },
    { w: 400, h: 240 }, 'canvas wins over fallback');
  assert.deepEqual({ ...readRoP4DisplayLive({ fallbackW: 400, fallbackH: 240 }) },
    { w: 400, h: 240 }, 'registry fallback last');
  assert.throws(() => readRoP4DisplayLive({}), /no live view size/, 'no source anywhere fails closed');
  // Same halves-builder, two devices: the centre moves with the device.
  const small = focusScreenPos(displayHalves({ w: 400, h: 240 }, 0, 0));
  const big = focusScreenPos(displayHalves({ w: 800, h: 480 }, 0, 0));
  assert.deepEqual({ ...small }, { x: 200, y: 120 }, 'centre on the small device');
  assert.deepEqual({ ...big }, { x: 400, y: 240 }, 'centre on the big device (a baked origin would not move)');
  const eyeSmall = eyeScreenPos({ d2: 0, d4: 0, d6: 400, d8: 240, match140: 0 });
  const eyeBig = eyeScreenPos({ d2: 0, d4: 0, d6: 800, d8: 480, match140: 0 });
  assert.notDeepEqual({ ...eyeSmall }, { ...eyeBig }, 'eye origin moves with the live halves too');
  // The module holds no display literals in code (comments excluded):
  // a baked 400/240 anywhere in the math would be correct on exactly
  // one device.
  const code = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'effect-sprites.js'), 'utf8');
  const baked = [];
  code.split('\n').forEach((line, i) => {
    const stripped = line.split('//')[0].trim();
    if (stripped.startsWith('*') || stripped.startsWith('/*')) return;
    if (/\b(400|240)\b/.test(stripped)) baked.push(`${i + 1}:${stripped.slice(0, 80)}`);
  });
  assert.deepEqual(baked, [], 'zero baked display values in effect-sprites.js code');
});

/* ---------------- 9. boot frame: focus paints, gates hold, skips named ---------------- */

test('rop4 effect-renderer: boot focus paints buffer-exact and counts the child up; free parks nothing', async () => {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  try {
    const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
    const { resolveFocusChild, countRop4PaintedPixels } = await import('../src/render/rop4/effect-sprites.js');
    const fetchJson = async (p) => JSON.parse(
      fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
    let held = null;
    const canvas = {
      width: 0, height: 0,
      getContext: () => ({
        putImageData: (img) => { held = img; },
        strokeRect: () => {}, fillRect: () => {}, fillText: () => {},
        set fillStyle(_) {}, set strokeStyle(_) {}, set globalAlpha(_) {},
      }),
    };
    const boot = await createRoP4Boot({ fetchJson, canvas });
    await boot.drainOpening();
    // Latch live: the real VM effect shape for op93's load arm.
    boot.session.effects.push({
      type: 'focusLine', mapId: 163, opcode: 93, operands: [1], load: true, via: 'LoadFocusLine',
    });
    const rep = await boot.paintSceneFrame({});
    assert.equal(rep.calls, 30, 'room list still 30 calls (focus is overlay, never a room entry)');
    assert.equal(rep.focus93.asset, 'df1493_0', 'latched frame composites the focus line');
    assert.equal(rep.focus93.child, 0, 'first draw uses counter 0 ([evm+0x310] @0x837ac)');
    assert.deepEqual(rep.focus93.placedAt, { x: 200, y: 120 }, 'at the live display centre');
    assert.deepEqual(rep.focus93.drawnBox, { x: 156, y: 79 }, '[p4-H9] centred box: word minus half the 89x83 child (@0xca17c 0x12, @0x6835c/@0x68368)');
    assert.equal(rep.focus93.paintedPixels, 2312, '2,312 disciplined painted pixels in the frame report');
    assert.match(rep.focus93.key, /black 0x0000 opaque/, 'report names pack-4 black-opaque rule');
    assert.match(rep.focus93.draw, /@0x8373c/, 'report names the native draw');
    assert.match(rep.focus93.arm, /@0x8a558/, 'report names the PostRender arm');
    const cg = await boot.cgPixels();
    const spr = resolveFocusChild(cg.pixels, 0);
    const { painted, exact } = assertBufferExact(held, spr, 156, 79); // [p4-H9] centred box, not the word
    assert.equal(painted, 2312, 'sprite holds 2,312 disciplined pixels');
    assert.equal(exact, 2312, 'all 2,312 land buffer-exact in the composited frame');
    // Second frame: the counter advanced (++ per draw @0x837ac).
    const rep2 = await boot.paintSceneFrame({});
    assert.equal(rep2.focus93.child, 1, 'counter ++ per draw');
    assert.equal(rep2.focus93.paintedPixels, 481, 'child 1 paints 481 disciplined pixels');
    assert.equal(countRop4PaintedPixels(spr.rgba, spr.w * spr.h), 2312, 'child-0 resolve unchanged');
    // Free arm: the gate says no — null, zero extra pixels.
    boot.session.effects.push({
      type: 'focusLine', mapId: 163, opcode: 93, operands: [0], load: false, via: 'FreeFocusLine',
    });
    const rep3 = await boot.paintSceneFrame({});
    assert.equal(rep3.focus93, null, 'free latch ([evm+0x2ce]==0xff) paints nothing');
    assert.equal(rep3.calls, 30, 'room list unmoved');
  } finally {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  }
});

test('[P4-C29] boot paints the VM\'s DrawEffSprite record on the room surface, with no battle gate; the event layer takes it when told', async () => {
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  globalThis.ImageData = globalThis.ImageData ?? class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  const s = boot.session;
  // (kept from the retired test: the battle-face cells the VM banks for DrawBattleFace, untouched by B-S11)
  assert.equal(s.game.battleId4, -1, 'op60 byte-0 cell starts banked (0x3B0 tracked as battleId4, boot value -1)');
  assert.equal(s.game.evm394, undefined, 's16[evm+0x394] starts unmarked (no writer ran in the opening drain)');
  assert.equal(s.game.evm3BE, undefined, 's16[evm+0x3BE] is banked under no VM name');
  assert.equal((await boot.paintSceneFrame({})).evtSpr, null, 'no event sprite drawn this frame');
  // op20(29,0,1,4) loaded and the frame's DrawEffSprite drew frame 0 (vm-rop4 drawEffSprite4); battle-busy states 0 / 1 / 4 / 5 refused
  // the old DrawBattleFace gate, DrawEffSprite has no such gate
  s.loadEvtSpr4(29, 0, 1, 4);
  s.evtSprDraw4 = [{ slot: 0, sprite: 29, action: 0, frame: 0, pos: 4 }];
  const fx = s.game.cameraFx4;
  for (const state of [0, 1, 4, 5, 0xff]) {
    s.game.battleBusy4 = state;
    const rep = await boot.paintSceneFrame({});
    assert.deepEqual([rep.evtSpr.layer, rep.evtSpr.painted, rep.evtSpr.parts, rep.evtSpr.fills, rep.evtSpr.skipped], ['room', true, 17, 3, 0]);
    assert.deepEqual(rep.evtSpr.draws.map((d) => [d.def, d.x, d.y]), [['df1556_0', fx.viewX + (fx.viewW >> 1), fx.viewY + (fx.viewH >> 1)]]);
    assert.deepEqual([rep.evtSpr.missing, rep.evtSpr.unpainted], [[], []]);
    assert.equal(rep.calls, 30, 'room list unmoved');
  }
  const ev = await boot.paintSceneFrame({ evtSprLayer: 'event' });
  assert.deepEqual([ev.evtSpr.layer, ev.evtSpr.painted, ev.evtSpr.ops], ['event', false, 20], 'the event frame draws it (17 leaves + 3 covers)');
  assert.equal(boot.evtSprUnit().ops.length, 20, 'the event frame\'s sink gets the same unit');
  s.freeAllSpr4();
  s.evtSprDraw4 = null;
  assert.equal((await boot.paintSceneFrame({})).evtSpr, null, 'op18 FreeAllSpr: nothing drawn');
  // the retired hook read the VM's effectImage effects; the VM owns the slots now (vm-rop4 evtSpr4 / evtSprDraw4)
  const src = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'boot.js'), 'utf8');
  assert.ok(!src.includes("e?.type === 'effectImage'"), 'boot reads no effectImage effect');
});

test('rop4 effect-renderer: boot eye fails closed naming [0x10C]; applied:false parks nothing', async () => {
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const fetchJson = async (p) => JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'assets4', p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: null });
  await boot.drainOpening();
  // Guard/skip path first: applied:false IS the F7 latch saying no.
  boot.session.effects.push({
    type: 'battleCheck', mapId: 163, opcode: 25, operands: [9],
    applied: false, reason: 'operand-guard', via: 'op25',
  });
  const repGuard = await boot.paintSceneFrame({});
  assert.equal(repGuard.eye25, null, 'applied:false (F7 == 0) paints nothing');
  // Live check: F7 latched, but [evm+0x10C] has no port source — fail
  // closed naming @0x819ec (both arms; the match cell rides the record).
  boot.session.effects.push({
    type: 'battleCheck', mapId: 163, opcode: 25, operands: [0],
    applied: true, battleId: 8, match: 0, via: 'op25',
  });
  const rep = await boot.paintSceneFrame({});
  assert.match(rep.eye25.skipped, /0x10C/, 'skip names [evm+0x10C]');
  assert.match(rep.eye25.skipped, /@0x819ec/, 'skip names the native draw gate');
  assert.equal(rep.calls, 30, 'room list unmoved');
});

/* ---------------- 10. evm+0x394: four writers, three marks, one fail-closed ---------------- */

const SCENARIO_FILE_394 = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', import.meta.url));

function synthMap394(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

/** Synthetic single-op map reusing the REAL scene-64 string bank bytes. */
async function textUnitMap394(id, funcHex) {
  const { loadRoP4Scenario } = await import('../src/game/rop4/scenario.js');
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE_394, 'utf8')));
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: scenario.byScene.get(64).strings,
  };
}

async function freshSession394(maps) {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 effect-renderer: VM/marker protocol is one shared pair (no drift)', async () => {
  const vm = await import('../src/game/rop4/vm-rop4.js');
  const fx = await import('../src/render/rop4/effect-sprites.js');
  assert.equal(vm.ROP4_EVM394_CENTRE, fx.EVM394_CENTRE, 'centre marker identical both sides');
  assert.equal(vm.ROP4_EVM394_CENTRE_FACE, fx.EVM394_CENTRE_FACE, 'centreFace marker identical both sides');
  assert.equal(vm.ROP4_EVM394_CENTRE, 'centre', 'centre wire value pinned');
  assert.equal(vm.ROP4_EVM394_CENTRE_FACE, 'centreFace', 'centreFace wire value pinned');
});

test('rop4 effect-renderer: evm394LiveBase resolves live, moves with the device, refuses unknown', async () => {
  const {
    readRoP4DisplayLive,
    displayHalves,
    evm394LiveBase,
    EVM394_CENTRE,
    EVM394_CENTRE_FACE,
  } = await import('../src/render/rop4/effect-sprites.js');
  const small = displayHalves(readRoP4DisplayLive({ canvasW: 400, canvasH: 240, fallbackW: 1, fallbackH: 1 }), 0, 0);
  const big = displayHalves(readRoP4DisplayLive({ displayW: 800, displayH: 480, fallbackW: 1, fallbackH: 1 }), 0, 0);
  // Writers 2/3/4 value: s16[disp+0xa]+(s16[disp+0xe]>>1) = 0+(W>>1).
  assert.equal(evm394LiveBase(EVM394_CENTRE, small), 200, 'centre on the small device (0 + 400>>1)');
  assert.equal(evm394LiveBase(EVM394_CENTRE, big), 400, 'centre on the big device (a baked origin would not move)');
  // Writer 1 value: minus 0x4b (sub @0x7e5ac).
  assert.equal(evm394LiveBase(EVM394_CENTRE_FACE, small), 125, 'centreFace small (200 - 0x4b)');
  assert.equal(evm394LiveBase(EVM394_CENTRE_FACE, big), 325, 'centreFace big (400 - 0x4b)');
  // Fail-closed: no writer ran (undefined) or an unknown marker names the word.
  assert.throws(() => evm394LiveBase(undefined, small), /@0x81218/, 'unmarked names s16[evm+0x394] @0x81218');
  assert.throws(() => evm394LiveBase('centre??', small), /@0x81218/, 'unknown marker names the word');
  assert.throws(() => evm394LiveBase(EVM394_CENTRE, {}), /disp/, 'missing halves fail closed (read live, never baked)');
});

test('rop4 effect-renderer: stepEvm3BE carries the exact normal-arm bounds', async () => {
  const { stepEvm3BE } = await import('../src/render/rop4/effect-sprites.js');
  assert.equal(stepEvm3BE(0), 1, 'seed 0 steps to 1 (first draw after BattleStart reads 0)');
  assert.equal(stepEvm3BE(4), 5, '+1 iff <= 4 (strhle @0x81708 taken)');
  assert.equal(stepEvm3BE(5), 5, 'saturates at 5 (strhle not taken past 4)');
  assert.equal(stepEvm3BE(-4), -3, 'negative side steps while <= 4');
  assert.equal(stepEvm3BE(-5), -4, 'floor side still steps (the >= -4 bound belongs to the unstepped decrement arm @0x81794)');
  assert.throws(() => stepEvm3BE(1.5), /integer/, 'non-integer counter throws');
});

test('rop4 effect-renderer: op60 marks centre unconditionally (both arms of the old-id test reach the @0x83400 store), even while skipping', async () => {
  // `3c 0806000805` = op60[8,6,0,8,5] (scene-86 F0 site verbatim).
  const session = await freshSession394([synthMap394(910, '3c0806000805')]);
  assert.equal(session.loadMap(910).wait, 'battle');
  assert.equal(session.game.evm394, 'centre', 'op60 BattleStart @0x83400 marks centre');
  // [rop4-parity-battle] `cmn r3,#1 ; beq @0x83540` (@0x833cc) reads the old +0x3b0 but only decides LoadFace(a) first: the @0x83400 store
  // runs either way (tests/rop4-parity-battle.test.js replays BattleStart from the -1 boot state and from every other id under Unicorn).
  const fresh = await freshSession394([synthMap394(911, '3c0806000805')]);
  fresh.game.battleId4 = -1;
  assert.equal(fresh.loadMap(911).wait, 'battle');
  assert.equal(fresh.game.battleId4, 8, 'the id bank moves');
  assert.equal(fresh.game.evm394, 'centre', 'old id -1: the mark is still written');
  // No skip early-out in @0x83320: mid-chunk skip banks the mark and pumps on.
  const skip = await freshSession394([synthMap394(912, '10053c0806000805')]);
  assert.equal(skip.loadMap(912).wait, 'delay');
  skip.setSkipEvent(true);
  assert.equal(skip.tick().wait, null);
  assert.equal(skip.game.evm394, 'centre', 'op60 marks even while skipping');
});

test('rop4 effect-renderer: op58 marks centre unconditionally (bypasses the skip check)', async () => {
  // `3a 00000000000100` = op58, string id = byte 5 = 1 (scene-64 bank).
  const session = await freshSession394([await textUnitMap394(920, '3a00000000000100')]);
  assert.equal(session.loadMap(920).wait, 'dialogue');
  assert.equal(session.game.evm394, 'centre', 'op58 BattleTwo @0x89c34 marks centre');
  assert.equal(session.dialogue.textId, 1, 'the dialogue still parks on string 1');
  session.advanceDialogue();
  // Two-chunk drive under skip (skip cannot cross a map load): the op58
  // beq @0x8a314 predates the @0x89f20 skip check, so the mark lands anyway.
  const banked = await textUnitMap394(921, '3a00000000000100');
  const skip = await freshSession394([{
    id: 921, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '3a00000000000100' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: banked.strings,
  }]);
  skip.loadMap(921);
  assert.equal(skip.snapshot().wait, null);
  skip.setSkipEvent(true);
  assert.equal(skip.dispatchEvent(255, 1), true);
  assert.equal(skip.game.evm394, 'centre', 'op58 marks while skipping (no skip read on the path)');
});

test('rop4 effect-renderer: op67 marks centreFace off-skip only; op66 never marks (fail closed)', async () => {
  // `43 080601` = op67, string id = byte 2 = 1 (scene-64 bank).
  const face = await freshSession394([await textUnitMap394(930, '43080601')]);
  assert.equal(face.loadMap(930).wait, 'dialogue');
  assert.equal(face.game.evm394, 'centreFace', 'op67 SetCenterFace @0x7e5b4 marks centreFace');
  face.advanceDialogue();
  // Under skip the @0x89f20 early-out bypasses the slot: no mark.
  const banked = await textUnitMap394(931, '43080601');
  const skip = await freshSession394([{
    id: 931, imageId: 0, doors: [],
    functions: { count: 2, chunks: [{ id: 0, hex: '11' }, { id: 1, hex: '43080601' }] },
    conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
    strings: banked.strings,
  }]);
  skip.loadMap(931);
  skip.setSkipEvent(true);
  assert.equal(skip.dispatchEvent(255, 1), true);
  assert.equal(skip.game.evm394, undefined, 'op67 while skipping writes nothing (bne @0x8a008)');
  // `42 010001` = op66, string id = byte 2 = 1: displays and parks, but
  // the @0x83134 store's gate cells ([0x39a]/[0x3a0]) are unmodelled, so
  // no marker — a sprite at the centre here would be placed by guess.
  const withFace = await freshSession394([await textUnitMap394(932, '42010001')]);
  assert.equal(withFace.loadMap(932).wait, 'dialogue', 'op66 still parks dialogue');
  assert.equal(withFace.game.evm394, undefined, 'op66 SetTextBoxWithFace @0x83134 failed closed by name (unmodelled gates)');
  withFace.advanceDialogue();
});
