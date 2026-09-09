/** RoP4 arg-role @0x81178: the struct-driven image id behind the 30 CG containers.
 *
 * HARD RULE honored: no image is ever opened/viewed. Ids, dims, byte lengths,
 * sha256, decoder RGBA counts, guest words and addresses only. Paint evidence
 * is integer counts (alpha > 127 AND r+g+b > 30), never rendered.
 *
 * Verdict up front — bucket C stays at zero (stated before anything else):
 * the @0x81178 route is an effect-op operand route, the same shape as the
 * staged 8 CG precedent which left C at 0. What it settled was 23 LIVE GAPs:
 * reachable op20/op21 operand bytes (t0) select images 1491+t0 through
 * LoadEvtSpr @0x81100 -> SP_LoadSpriteRes @0xcb094 @0x81178, drawn by the
 * generic EvtSpr draw fn @0x811ac (sites @0x81328/@0x813bc via
 * SP_DrawSprite_Res @0xca404), while the port banked the effect pixel-less.
 * Those 23 are STAGED now (cg.json + ROP4_CG_EFFECT_ASSETS + 23 df files,
 * 106 children, every one painting >=1,000 pixels, weakest df1511_0 1,146).
 * 7 stay REACHABLE-UNPROVEN (1496: zero loader corpus-wide; 1504/1513/1514/
 * 1516/1517/1518: corpus loaders at unreachable-only sites). The 6 banners
 * stay REACHABLE-UNPROVEN: op25 operands are exactly {0,1,8} so defs
 * 1575-1580 (operands 2-7, images 1565-1570) never occur.
 *
 * Owned files only: this test + tests/fixtures/rop4-argrole/** +
 * .analysis/rop4/spec-content/argrole.md. The staging it proves lives in
 * scripts/rop4-stage.mjs + src/render/rop4/images.js + public/assets4/images/.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  decodeContainer,
  decodeChild,
  decodeChildToRgba,
} from '../src/render/rop4/image-codec.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-argrole');
const EXP = JSON.parse(fs.readFileSync(path.join(FIX, 'operands.json'), 'utf8'));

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

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} in manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}
function countPainted(rgba, n) {
  let c = 0;
  for (let i = 0; i < n; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) c += 1;
  }
  return c;
}
function paintedOf(name) {
  const bytes = readRaw(name);
  const framed = decodeContainer(bytes, { name, decodeChildren: false });
  let kids = 0;
  let painted = 0;
  for (const c of framed.children) {
    const k = decodeChild(c.bytes, { name: `${name} child` });
    kids += 1;
    painted += countPainted(decodeChildToRgba(k, {}), k.w * k.h);
  }
  return { kids, painted };
}

/* ---------------- 1. arg-role at @0x81178: caller-passed r1, never immediate ---------------- */

test('rop4 argrole: @0x81178 image id is computed from caller r1, not an immediate', () => {
  // LoadEvtSpr @0x81100 builds r2(def)=1527+t0 / r3(img)=1491+t0 from r1(t0):
  // lsl r2,r1,#0x10 @0x81144; add pair 0x5f/0x5d bases; asr back to ids.
  for (const [hex, word] of Object.entries(EXP.words)) {
    assert.equal(guestW32(Number(hex)), word, `@${hex} word`);
  }
  assert.equal(guestBranchTarget(0x81178), EXP.targets['0x81178'], '@0x81178 -> SP_LoadSpriteRes @0xcb094');
  // r3 at the BL is the asr'd sum (0x5d3+t0), r2 the 0x5f7+t0 twin: worked
  // example t0=0 -> r3=0x5d3=1491, r2=0x5f7=1527 (n=1 defs, table [0]).
  // No ldr/str of r2/r3 at the site: not a struct load here.
  assert.equal(guestW32(0x81144), 0xe1a02801, 't0 enters via lsl r2,r1,#0x10');
  assert.equal(guestW32(0x81164), 0xe1a03843, 'img asr back @0x81164');
  assert.equal(guestW32(0x81174), 0xe1a02842, 'def asr back @0x81174');
  // Destination struct pointer IS a struct address (r4+sl+0x7cc), but the id
  // is arithmetic on the caller register: the census missed it because it
  // scanned immediates, and there is no immediate id here to find.
  assert.equal(guestW32(0x81160), 0xe2811d1f, 'dest r1 = r4+sl+0x7c0');
  assert.equal(guestW32(0x81170), 0xe281100c, 'dest r1 += 0xc (-> +0x7cc)');
});

/* ---------------- 2. caller r1 is a struct byte: only 3 BL callers ---------------- */

test('rop4 argrole: LoadEvtSpr has exactly 3 callers, all in SetEffectImage, all struct bytes', () => {
  const sites = [];
  for (let at = 0; at + 4 <= bin.length; at += 4) {
    const wd = guestW32(at);
    if (((wd >>> 24) & 0xf) !== 0xb) continue;
    let imm = (wd & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    if (((at + 8 + imm) >>> 0) === 0x81100) sites.push(at);
  }
  assert.deepEqual(sites, [0x87a68, 0x87aa4, 0x87ac0], 'BL to LoadEvtSpr: 3/3, all @0x87a**');
  for (const s of sites) assert.equal(guestBranchTarget(s), 0x81100, `@${s.toString(16)} -> LoadEvtSpr`);
  // First-slot t0: ldrsb r1,[r4,#0xd6] @0x87a58; second-slot t0 pair:
  // ldrsb r1,[r4,#0xd6] @0x87a90 then ldrsb r1,[r4,#0xda] @0x87aac.
  assert.equal(guestW32(0x87a58), 0xe1d41dd6, 'slot2 t0 = [ev+#0xd6]');
  assert.equal(guestW32(0x87a90), 0xe1d41dd6, 'slot3 first t0 = [ev+#0xd6]');
  assert.equal(guestW32(0x87aac), 0xe1d41dda, 'slot3 second t0 = [ev+#0xda]');
});

/* ---------------- 3. filler: GetFuncByteToken writes ev+0xd6 from script bytes ---------------- */

test('rop4 argrole: filler is GetFuncByteToken @0x874a4 (script operands, N=4/8)', () => {
  assert.equal(guestW32(0x874a4), 0xe92d41f0, '@0x874a4 push (GetFuncByteToken)');
  assert.equal(guestW32(0x874d0), 0xe5c600d6, 'strb r0,[r6,#0xd6] (fills t0 field)');
  assert.equal(guestW32(0x874d8), 0xe2866001, 'add r6,#1 (sequential operand fill)');
  assert.equal(guestBranchTarget(0x874c0), 0x9f9f0, 'stream reader @0x9f9f0');
  // Widths pin the fill counts: op20 N=4 @0x87a48, op21 N=8 @0x87a84.
  assert.equal(guestW32(0x87a48), 0xe3a01004, 'op20 fill count mov r1,#4');
  assert.equal(guestW32(0x87a84), 0xe3a01008, 'op21 fill count mov r1,#8');
  assert.equal(FUNCTION_WIDTHS_ROP4[20], 4, 'opcode.js width op20=4');
  assert.equal(FUNCTION_WIDTHS_ROP4[21], 8, 'opcode.js width op21=8');
});

/* ---------------- 4. operand census: reachable t0 carries 23/30 CG ids ---------------- */

function decodeAll() {
  const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reach2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  const closure = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
  const rs = new Set([...reach2.restated.scenes, ...closure.banks]);
  const W = [...FUNCTION_WIDTHS_ROP4];
  const dec = (hex) => {
    const b = Buffer.from(hex, 'hex');
    const out = [];
    let i = 0;
    while (i < b.length) {
      const op = b[i++];
      out.push([op, [...b.slice(i, i + W[op])]]);
      i += W[op];
    }
    assert.equal(i, b.length, 'chunk exact EOF');
    return out;
  };
  const reachByImg = new Map();
  const corpusByImg = new Map();
  let chunks = 0;
  for (const grp of [sc.scenes, sc.systemBanks]) {
    for (const m of grp) {
      for (const ch of m.functions.chunks) {
        chunks += 1;
        for (const [op, oper] of dec(ch.hex)) {
          if (op === 20) {
            const img = 1491 + oper[0];
            corpusByImg.set(img, (corpusByImg.get(img) ?? 0) + 1);
            if (rs.has(m.id)) reachByImg.set(img, (reachByImg.get(img) ?? 0) + 1);
          }
          if (op === 21) {
            for (const t of [oper[0], oper[4]]) {
              const img = 1491 + t;
              corpusByImg.set(img, (corpusByImg.get(img) ?? 0) + 1);
              if (rs.has(m.id)) reachByImg.set(img, (reachByImg.get(img) ?? 0) + 1);
            }
          }
        }
      }
    }
  }
  assert.equal(chunks, 5320, 'function chunks 5320/5320 exact EOF');
  return { reachByImg, corpusByImg };
}

test('rop4 argrole: 23/30 CG were LIVE GAP (reachable t0), now staged; 7 stay U', () => {
  const { reachByImg, corpusByImg } = decodeAll();
  const live = new Set(EXP.liveGap);
  const still = new Set(EXP.stillU);
  assert.equal(live.size, 23, 'live-gap set 23/23');
  assert.equal(still.size, 7, 'still-U set 7/7');
  assert.deepEqual(
    [...live].sort(),
    ['df1494_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0', 'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0', 'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0', 'df1526_0'].sort(),
    'live-gap asset set exact',
  );
  for (const a of live) {
    const img = parseInt(a.slice(2), 10);
    assert.ok((reachByImg.get(img) ?? 0) >= 1, `${a}: >=1 reachable op20/21 site (reach=${reachByImg.get(img)})`);
  }
  // The 7: 1496 has no loader corpus-wide; the other six have corpus loaders
  // at unreachable-only sites (proven by the fixpoint, not by not looking).
  assert.equal(corpusByImg.get(1496) ?? 0, 0, 'df1496_0 (t0=5): zero op20/21 sites corpus-wide');
  for (const [img, where] of [[1504, 'scene 19'], [1513, 'sys 346/453'], [1514, 'scene 29/sys 438'], [1516, 'scene 161'], [1517, 'scene 157-159'], [1518, 'scene 157-159']]) {
    assert.ok((corpusByImg.get(img) ?? 0) >= 1, `df${img}_0: corpus loader exists (${where})`);
    assert.equal(reachByImg.get(img) ?? 0, 0, `df${img}_0: zero REACHABLE sites`);
  }
  // Draw path is the staged-8 reader, generic over slots (no id filter):
  // draw fn @0x811ac with engine-arm callers, paint sites via SP_DrawSprite_Res.
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 -> EvtSpr draw fn');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, '@0x89730 -> EvtSpr draw fn');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 -> SP_DrawSprite_Res');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc -> SP_DrawSprite_Res');
  // Port is pixel-bound on all 23 now (staged df file + cg.json membership,
  // loader-bound in ROP4_CG_EFFECT_ASSETS by the cg suite) and pixel-less on
  // the 7 (still unreferenced, no staged file); every one of the 30 paints
  // (disciplined counts, weakest 1146 on df1511_0).
  const staged = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8')).coverage.unreferenced);
  const cgGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  for (const a of live) {
    assert.ok(!staged.has(a), `${a} no longer unreferenced (staged, gap closed)`);
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged pixel file present`);
    assert.ok(cgGroup.assets.includes(a), `${a} listed in the shared cg.json group`);
  }
  for (const a of still) {
    assert.ok(staged.has(a), `${a} still unreferenced (port pixel-less, unstaged)`);
    assert.ok(!fs.existsSync(path.join(IMG, `${a}.json`)), `${a} has no staged pixel file`);
    assert.ok(!cgGroup.assets.includes(a), `${a} not in the cg.json group`);
  }
  let weakest = null;
  for (const a of [...live, ...still]) {
    const { painted } = paintedOf(a);
    assert.ok(painted >= 1000, `${a} paints ${painted} disciplined pixels (>=1000)`);
    if (!weakest || painted < weakest[1]) weakest = [a, painted];
  }
  assert.deepEqual(weakest, ['df1511_0', 1146], 'weakest of the 30 paints 1146 (df1511_0)');
  // A move back (any of the 23 missing from disk/cg.json, or reappearing in
  // unreferenced) means the staging was reverted and an image the native
  // draws in reachable play paints nothing again.
});

/* ---------------- 5. banners: same shape, opposite verdict ---------------- */

test('rop4 argrole: 6 banners stay U (op25 operands exactly {0,1,8})', () => {
  const sc = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'));
  const reach2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-reach2', 'reach2.json'), 'utf8'));
  const closure = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'closure.json'), 'utf8'));
  const rs = new Set([...reach2.restated.scenes, ...closure.banks]);
  const W = [...FUNCTION_WIDTHS_ROP4];
  const corp = new Map();
  const reach = new Map();
  for (const grp of [sc.scenes, sc.systemBanks]) {
    for (const m of grp) {
      for (const ch of m.functions.chunks) {
        const b = Buffer.from(ch.hex, 'hex');
        let i = 0;
        while (i < b.length) {
          const op = b[i++];
          const oper = [...b.slice(i, i + W[op])];
          i += W[op];
          if (op === 25) {
            corp.set(oper[0], (corp.get(oper[0]) ?? 0) + 1);
            if (rs.has(m.id)) reach.set(oper[0], (reach.get(oper[0]) ?? 0) + 1);
          }
        }
      }
    }
  }
  assert.deepEqual([...corp.keys()].sort((a, b) => a - b), [0, 1, 8], 'corpus op25 operands {0,1,8}');
  assert.deepEqual([...reach.keys()].sort((a, b) => a - b), [0, 1, 8], 'reachable op25 operands {0,1,8}');
  assert.equal([...corp.values()].reduce((a, b) => a + b, 0), 63, 'op25 sites 63/63');
  assert.equal([...reach.values()].reduce((a, b) => a + b, 0), 36, 'op25 reachable 36/36');
  // Defs 1575-1580 (operands 2-7 -> images 1565-1570) exist as n=2 records
  // but their operands never occur: the banners have no loader.
  for (const a of ['df1565_0', 'df1566_0', 'df1567_0', 'df1568_0', 'df1569_0', 'df1570_0']) {
    const bytes = readRaw(a);
    assert.ok(bytes.length > 18000, `${a} banner-sized (${bytes.length} B)`);
  }
  // Guard that gates the same route, pinned at the loader.
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r1,#8 (op25 guard)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes');
});

/* ---------------- 6. cost: MEASURED for the 23, payload verdict ---------------- */

test('rop4 argrole: staging cost (MEASURED) and payload verdict', () => {
  let raw = 0;
  for (const a of EXP.liveGap) raw += byName.get(a).size;
  assert.equal(raw, EXP.liveGapRawBytes, 'live-gap raw 1,897,142 B');
  // The on-record estimate stays pinned as provenance (it is still what the
  // fixture says), but the landed cost is the measurement below it.
  assert.equal(EXP.stagedEstimateLabel, 'ESTIMATE', 'fixture estimate stays labelled ESTIMATE (provenance, not the cost)');
  assert.equal(EXP.stagedEstimateBytes, 2751425, 'fixture ESTIMATE still 2,751,425 (1,897,142 x 1.4503)');
  // Measured, not estimated: the 23 df files sum 2,587,103 B on disk and the
  // staged total moves 13,287,732 -> 15,875,867 (+2,588,135 with the cg.json
  // and manifest.json growth). The 1.4503-ratio ESTIMATE (2,751,425) was
  // arithmetically sane and semantically high by 164,322 — counts get
  // corrected by measurement.
  let files = 0;
  for (const a of EXP.liveGap) files += fs.statSync(path.join(IMG, `${a}.json`)).size;
  assert.equal(files, 2587103, 'staged df files 2,587,103 B measured');
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 B (argrole-23 landed 15,875,867; gauge strips +1,685 -> 15,877,552; df2120 digit strip +1,874 -> 15,879,426; minimap +211,315 -> 16,090,741; H2 help illustration +14,197 -> 16,104,938; H6 cursor trio +18,193 -> 16,123,131)');
  // Sanity: measured ratio sits below the estimate band, sane for opaque
  // pack-4 children (1522-1526 stage key -1).
  const ratio = files / raw;
  assert.ok(ratio > 1.3 && ratio < 1.5, `measured ratio ${ratio.toFixed(4)} sane`);
  // First-room payload unmoved: scene_0 loads only df524_0; none of the 30
  // or the 6 banners is in it.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  for (const a of [...EXP.liveGap, ...EXP.stillU]) assert.ok(!group0.assets.includes(a), `${a} not in first room`);
  const sizeOf = (p) => fs.statSync(p).size;
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'first-room payload still 130,492 B');
});
