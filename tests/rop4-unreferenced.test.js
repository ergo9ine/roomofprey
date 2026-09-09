/** RoP4: the unreferenced assets, re-partitioned four ways (RoP4-unreferenced).
 *
 * The image census is 2,881/2,881 arithmetically (served children in served
 * records + 1,494 unreferenced children in 374 records) — but the
 * MiniMap costing job proved "unreferenced" already means "referenced by a
 * frame nobody had built yet" for at least four assets (the map picture
 * strip). This job re-partitions the 385 WITHOUT restaging anything:
 *
 *   B (121): referenced by a frame the port has not built (or built surface
 *           with unbuilt extras) — per-frame attribution list included:
 *           32 UI-auto/direct (old; was 33 — df2120 staged as the select-timer
 *           digit strip) + 83 portraits (CharMenu table-driven
 *           chain) + 3 cursor (Cursor::LoadRes) + 2 contact (Contact::Init,
 *           excluded frame) + 1 help (Help::Init).
 *   A (247): genuinely unreferenced by anything in the corpus: 48 old
 *           (19 chrome + 29 room spares) + 172 glyph second-part spares
 *           (the font loader cites only 0x693/0x694) + 27 shell spares.
 *   C (0):  referenced by something the census grouping rule missed.
 *   U (15): unattributed either way (7 CG, REACHABLE-UNPROVEN: 1496
 *           zero-loader corpus-wide + 1504/1513/1514/1516/1517/1518 at
 *           unreachable-only sites; + 6 banners, REACHABLE-UNPROVEN + 2 gauge
 *           strip-neighbours 2186/2187, CONFIRMED LIVE GAP: three
 *           table-dispatched gauge draws blit them via @0x9e7a8, port
 *           pixel-less, unstaged). df2199 left U for A (zero-loader
 *           re-derived binary-wide, 14 children, paints 4,138).
 *           The four earlier U live gaps (2123/2124/2128/2196) were staged out,
 *           and now the 23 argrole event-sprite gaps with them (LoadEvtSpr
 *           @0x81100 img 1491+t0, draw fn @0x811ac).
 *
 * A move back to 33 / 48 / 0 / 331 would mean the portrait/cursor/contact/
 * help/glyph/shell attributions below were reverted and the 248 are
 * unattributed again. A move of U back to 38 / staged back to 502 would mean
 * the argrole-23 verdicts below were reverted: the 23 staged event sprites
 * would paint nothing in reachable play again. A move of U back to 39 / A
 * back to 247 would mean the last39 verdicts below were reverted: df2199's
 * zero-loader re-derivation (U->A) and the 2186/2187 live-gap draw arms
 * (still U, now flagged).
 *
 * Measurement only. No image is ever opened: ids, dims, byte lengths,
 * hashes and counts. Hashes live in fixtures, never bytes. No `src/` write,
 * no `public/assets4` write, no lane write, no sweep, no browser run.
 *
 * Measurement only. No image is ever opened: ids, dims, byte lengths,
 * hashes and counts. Hashes live in fixtures, never bytes. No `src/` write,
 * no `public/assets4` write, no lane write, no sweep, no browser run.
 *
 * Owned files only: this test + `tests/fixtures/rop4-unreferenced/**` +
 * `.analysis/rop4/spec-content/unreferenced.md`. New files only.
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
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
const censusFix = JSON.parse(fs.readFileSync(path.join(FIX, 'census.json'), 'utf8'));
const wiresFix = JSON.parse(fs.readFileSync(path.join(FIX, 'wires.json'), 'utf8'));
const defFix = JSON.parse(fs.readFileSync(path.join(FIX, 'defmap.json'), 'utf8'));
const bucketsFix = JSON.parse(fs.readFileSync(path.join(FIX, 'buckets.json'), 'utf8'));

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
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/* ---------------- census pins: the 420 and the 2,881 ---------------- */

test('rop4 unreferenced: census pins — 370 records, 1,474 children, 2,881 total', () => {
  // Was 420 / 1,671. Thirty-five of those records were never unreferenced in
  // the sense the word implied: op20/21/25 show them in reachable play and
  // the port painted nothing. They are staged now, so they left this list —
  // which is exactly the movement this audit predicted when it called
  // "2,881/2,881 accounted for" true and misleading. The 2,881 itself does
  // not move and must not. A 36th left with the df2120 select-timer digit
  // strip (DrawSTimer @0x85a3c paints it; prior attribution bucket B
  // routeselect-direct), taking a child with it: 383/1503 -> 382/1502.
  // The eight minimap pictures, then the help illustration df2131_0,
  // and now the cursor trio df1876..df1878 left as well.
  const unref = stagedManifest.coverage.unreferenced;
  assert.equal(unref.length, 370, 'unreferenced records 370/370 (was 373; the cursor trio df1876..df1878 staged out; before 374 the help illustration, 382 the eight minimap pictures)');
  assert.deepEqual([...unref].sort(), unref, 'unreferenced list sorted');
  assert.equal(new Set(unref).size, 370, 'unreferenced names unique');
  assert.ok(!unref.includes('df2120_0'), 'df2120_0 no longer unreferenced (the select-timer digit strip is staged)');
  assert.ok(!unref.includes('df2131_0'), 'df2131_0 no longer unreferenced (the Help illustration is staged via Help::Init @0x9f828)');
  assert.ok(!unref.includes('df1876_0'), 'df1876_0 no longer unreferenced (cursor hand image staged)');
  assert.ok(!unref.includes('df1877_0'), 'df1877_0 no longer unreferenced (cursor foot image staged)');
  assert.ok(!unref.includes('df1878_0'), 'df1878_0 no longer unreferenced (cursor effect image staged)');
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
    'census splits after the cursor sprite family was staged (was [537, 1388, 373, 1493] with the help illustration, [536, 1387, 374, 1494] with the eight minimap pictures, [528, 1379, 382, 1502] with the df2120_0 digit strip)',
  );
  // The icon precedent stays outside: df483_0 is in neither census group.
  assert.ok(!unref.includes('df483_0'), 'df483_0 not in unreferenced (182-icon game-wide singleton, filed non-image)');
  assert.equal(bucketsFix.total, 370, 'fixture total 370/370 (8 CG + 4 draw-arm + 23 argrole + 2 gauge + 1 select-timer + 8 minimap + 1 help + 3 cursor records staged out)');
  assert.deepEqual(
    [bucketsFix.buckets.B.length, bucketsFix.buckets.A.length, bucketsFix.buckets.C.length, bucketsFix.buckets.U.length],
    [109, 248, 0, 13],
    're-partition 109 / 248 / 0 / 13 (B dropped df2120 + 8 minimap + df2131 help + 3 cursor df1876..df1878; U dropped 2 gauge strips; 7 CG + 6 banners stay)',
  );
  const all = [...bucketsFix.buckets.B, ...bucketsFix.buckets.A, ...bucketsFix.buckets.C, ...bucketsFix.buckets.U].map((r) => r.asset);
  assert.deepEqual([...all].sort(), unref, 'buckets cover exactly the 370, once each');
});

test('rop4 unreferenced: every one of the 420 re-decodes here (1,505 live kids after the argrole-23 staging; fixture still sums 1,671)', () => {
  assert.equal(censusFix.records, 420, 'fixture records 420/420');
  assert.equal(censusFix.rows.length, 420, 'fixture rows 420/420');
  let containers = 0;
  let raw = 0;
  let kids = 0;
  for (const row of censusFix.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset}: size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset}: sha256 == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    const dims = {};
    if (framed) {
      for (const c of framed.children) {
        const k = decodeChild(c.bytes, { name: `${row.asset} child` });
        dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
      }
      assert.equal(row.kind, 'container', `${row.asset}: kind == fixture`);
      assert.equal(row.kids, framed.childCount, `${row.asset}: kids == fixture`);
      containers += 1;
    } else {
      const k = decodeChild(bytes, { name: `${row.asset}:raw` });
      dims[`${k.w}x${k.h}/${k.bpp}`] = 1;
      assert.equal(row.kind, 'raw-single', `${row.asset}: kind == fixture`);
      assert.equal(row.kids, 1, `${row.asset}: raw single holds one child`);
      raw += 1;
    }
    assert.deepEqual(row.dims, dims, `${row.asset}: dims == fixture`);
    kids += row.kids;
  }
  assert.equal(containers, 301, 'unreferenced containers 301/301');
  assert.equal(raw, 119, 'unreferenced raw singles 119/119');
  assert.equal(kids, 1671, 'unreferenced children 1671/1671');
  assert.equal(1210 + kids, 2881, 'served + unreferenced = 2881/2881 (arithmetic intact)');
});

/* ---------------- UI-auto namespace re-derived, not trusted ---------------- */

test('rop4 unreferenced: wire+1945=def, container=1886+slot re-derived from sources', () => {
  // Code pins for the namespace (uiauto.md): def = wire + 1945, container base 1886.
  assert.equal(guestW32(0x4a08c), 0xe2833e79, 'TopState @0x4a08c add r3,#0x790 (1945 base lo)');
  assert.equal(guestW32(0x4a090), 0xe2833009, 'TopState @0x4a090 add r3,#9 (1945 base hi)');
  // Every blob wire 0..173 has a def record; re-parse slots from raw bytes.
  for (let w = 0; w <= 173; w += 1) {
    const fix = defFix.defs[w];
    const dn = `df${1945 + w}_0`;
    if (!byName.has(dn)) {
      assert.equal(fix, null, `wire ${w}: no def record, fixture agrees`);
      continue;
    }
    const bytes = readRaw(dn);
    const n = bytes[1];
    assert.ok(bytes.length >= 2 + 2 * n, `def ${dn}: ${bytes.length} bytes hold ${n} slots`);
    const slots = Array.from({ length: n }, (_, i) => bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8));
    assert.equal(fix.def, dn, `wire ${w}: def == fixture`);
    assert.equal(fix.n, n, `wire ${w}: n == fixture`);
    assert.deepEqual(fix.slots, slots, `wire ${w}: slots == fixture`);
    assert.deepEqual(fix.containers, slots.map((s) => 1886 + s), `wire ${w}: containers == fixture`);
  }
  // Method validation: every STAGED UI-auto prediction in the stage script's
  // table resolves to a staged file (the formula is corroborated, not assumed).
  const stagedSet = new Set(uiDoc.assets);
  const predictedStaged = [1886, 1889, 1890, 1892, 1893, 1895, 1896, 1897, 1899, 1901, 1902, 1910, 1918, 1921, 1928, 1941, 1944];
  for (const c of predictedStaged) assert.ok(stagedSet.has(`df${c}_0`), `df${c}_0 staged (formula corroborated)`);
  // No def slot anywhere cites offsets 8/57: 1894/1943 are wire-orphans.
  // Slot 5 IS cited (wire 89 = def df2034_0) and slot 23 (df1909_0) by wires
  // 48/74 — but wires 74/89 ship ZERO comps in the 27-scene blob, and wire 48
  // only frameless ones: ghost-wire consumers, still genuinely unreferenced.
  const cited = new Set();
  for (const d of Object.values(defFix.defs)) {
    if (d && d.slots) for (const s of d.slots) cited.add(s);
  }
  for (const orphan of [8, 57]) {
    assert.ok(!cited.has(orphan), `no def cites slot ${orphan} (df${1886 + orphan}_0 has no wire consumer)`);
  }
  assert.ok(cited.has(5), 'slot 5 cited (wire-89 def df2034_0 exists)');
  const blobWires = new Set();
  for (const sc of wiresFix.scenes) for (const c of sc.comps) blobWires.add(c.wire);
  for (const ghost of [74, 89]) {
    assert.ok(!blobWires.has(ghost), `wire ${ghost} ships no blob comp (ghost-wire consumer)`);
  }
});

test('rop4 unreferenced: blob walk exact-EOF, 27 scenes, framed-wire attribution re-derived', () => {
  const bytes = readRaw(wiresFix.record);
  assert.equal(bytes.length, wiresFix.size, 'blob size == fixture');
  let off = 0;
  const u8 = () => bytes[off++];
  const s16 = () => {
    const v = bytes[off] | (bytes[off + 1] << 8);
    off += 2;
    return v & 0x8000 ? v - 0x10000 : v;
  };
  off += 1 + u8() + 2;
  assert.equal(off, 0x11, 'sceneCount at file+0x11');
  assert.equal(u8(), wiresFix.scenes.length, 'scene count == fixture');
  let compTotal = 0;
  const framedBy = {};
  for (const sc of wiresFix.scenes) {
    const sl = u8();
    const sname = Buffer.from(bytes.slice(off, off + sl)).toString().replace(/\0/g, '');
    off += sl;
    assert.equal(sname, sc.name, `scene ${sc.scene}: name == fixture`);
    u8();
    const cc = u8();
    assert.equal(cc, sc.comps.length, `scene ${sc.scene}: comp count == fixture`);
    for (const fx of sc.comps) {
      const at = off;
      const cl = u8();
      const label = Buffer.from(bytes.slice(off, off + cl)).toString().replace(/\0/g, '');
      off += cl;
      const x = s16();
      const y = s16();
      const wp = u8();
      const hp = u8();
      const art = u8();
      u8();
      const nf = u8();
      off += nf * 8;
      const nsub = u8();
      off += nsub * 0x56;
      assert.equal(label, fx.label, `scene ${sc.scene} comp ${fx.comp}: label == fixture`);
      assert.equal(art, fx.wire, `scene ${sc.scene} comp ${fx.comp}: wire == fixture`);
      assert.equal(nf, fx.frames, `scene ${sc.scene} comp ${fx.comp}: frames == fixture`);
      assert.equal(`0x${at.toString(16)}`, fx.at, `scene ${sc.scene} comp ${fx.comp}: offset == fixture`);
      void x; void y; void wp; void hp;
      compTotal += 1;
      if (nf > 0) (framedBy[art] = framedBy[art] || []).push(`${sc.scene}:${fx.comp}:${label}`);
    }
  }
  assert.equal(off, bytes.length, 'blob walk exact EOF');
  assert.equal(compTotal, 685, 'components 685/685');
  // Recompute the UI-auto bucket split from wire+def+framed and require the fixture.
  const wiresFor = {};
  for (const [w, d] of Object.entries(defFix.defs)) {
    if (!d || !d.containers) continue;
    for (const ct of d.containers) (wiresFor[ct] = wiresFor[ct] || []).push(Number(w));
  }
  const recomputedB = new Set();
  const recomputedA = new Set();
  for (const row of censusFix.rows) {
    const id = parseInt(row.asset.slice(2), 10);
    if (id < 1886 || id > 1944 || id === 2120 || id === 2127 || (id >= 2188 && id <= 2195)) continue;
    const framed = [];
    for (const w of (wiresFor[id] || [])) for (const fc of (framedBy[w] || [])) framed.push(`w${w}@${fc}`);
    if (framed.length) recomputedB.add(row.asset);
    else recomputedA.add(row.asset);
  }
  const fixB = new Set(bucketsFix.buckets.B.filter((r) => r.via === 'ui-auto-framed').map((r) => r.asset));
  // The 199 A-promotions (glyph/shell spares) carry their own vias; the
  // UI-auto re-derivation below covers only the 19 original chrome entries.
  const OLD_A_VIAS = new Set(['ghost-wire-only', 'no-wire-consumer', 'ui-auto-frameless-only']);
  const fixA = new Set(bucketsFix.buckets.A.filter((r) => OLD_A_VIAS.has(r.via)).map((r) => r.asset));
  assert.deepEqual([...recomputedB].sort(), [...fixB].sort(), 'ui-auto-framed set == fixture (23 assets)');
  assert.deepEqual([...recomputedA].sort(), [...fixA].sort(), 'ui-auto-frameless/orphan set == fixture (19 assets)');
  assert.equal(fixB.size, 23, 'ui-auto-framed containers 23/23');
  assert.equal(fixA.size, 19, 'ui-auto-frameless/orphan containers 19/19');
});

/* ---------------- direct-load pins: words, not claims ---------------- */

test('rop4 unreferenced: Timeline df2127_0 merger load re-read from the binary', () => {
  // Timeline::Init tail: mov r1,#0x840 @0xccae4, add r1,#0xf @0xccaec, B LoadGbmMerger @0xccaf4.
  assert.equal(guestW32(0xccae4), 0xe3a01d21, 'timeline tail @0xccae4 mov r1,#0x840 (2112)');
  assert.equal(guestW32(0xccaec), 0xe281100f, 'timeline tail @0xccaec add r1,#0xf (-> 0x84f = 2127)');
  assert.equal(guestBranchTarget(0xccaf4), 0x9ea64, 'timeline tail @0xccaf4 -> LoadGbmMerger');
  // df2127_0 is a 1-child container (42x26/4), not a raw single.
  const framed = decodeContainer(readRaw('df2127_0'), { name: 'df2127_0', decodeChildren: false });
  assert.equal(framed.childCount, 1, 'df2127_0 holds one child');
  const k = decodeChild(framed.children[0].bytes, { name: 'df2127_0 child[0]' });
  assert.equal(k.w, 42, 'df2127_0 width 42');
  assert.equal(k.h, 26, 'df2127_0 height 26');
});

test('rop4 unreferenced: RouteSelect df2120_0 merger load re-read from the binary', () => {
  // EventMgr::LoadRouteSelect: mov r1,#0x840 @0x8790c, add r1,#8 @0x87914, BL merger @0x87918.
  assert.equal(guestW32(0x8790c), 0xe3a01d21, 'routeselect @0x8790c mov r1,#0x840');
  assert.equal(guestW32(0x87914), 0xe2811008, 'routeselect @0x87914 add r1,#8 (-> 0x848 = 2120)');
  assert.equal(guestBranchTarget(0x87918), 0x9ea64, 'routeselect @0x87918 -> LoadGbmMerger');
});

test('rop4 unreferenced: minimap strip loader re-read (LoadGbm 0x88c+b-1, fixed 2195)', () => {
  assert.equal(guestW32(0xb41d8), 0xe2810d22, 'loader @0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, 'loader @0xb41dc add #0xc (-> 0x88c base)');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, 'loader @0xb41e0 -> GrpMgr::LoadGbm');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, 'init @0xb48fc mov r1,#7 (fixed image 7 -> 0x88c+7 = 2195)');
  // Strip dims re-decoded (numbers only): seven 178x116 + one 24x18.
  for (const name of ['df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0']) {
    const k = decodeChild(readRaw(name), { name: `${name}:raw` });
    assert.equal(k.w, 178, `${name} width`);
    assert.equal(k.h, 116, `${name} height`);
  }
  const kf = decodeChild(readRaw('df2195_0'), { name: 'df2195_0:raw' });
  assert.deepEqual([kf.w, kf.h], [24, 18], 'df2195_0 fixed 24x18');
});

test('rop4 unreferenced: Contact::Init @0x580cc loads shells 2129+2130 (named, bucket B)', () => {
  // The "unnamed frame" is Contact::Init (288 B @0x580cc, next symbol
  // CostumePageBase::CP_GetCharIndex @0x58368): one symbol read, done.
  // mov r1,#0x850 (2128) @0x58164, add r1,#1 @0x5816c (-> 2129), BL merger @0x58174.
  assert.equal(guestW32(0x58164), 0xe3a01e85, '@0x58164 mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x5816c), 0xe2811001, '@0x5816c add r1,#1 (-> 2129)');
  assert.equal(guestBranchTarget(0x58174), 0x9ea64, '@0x58174 -> LoadGbmMerger (2129)');
  // mov r1,#0x850 @0x581a4, add r1,#2 @0x581ac (-> 0x852 = 2130), BL merger @0x581b0.
  assert.equal(guestW32(0x581a4), 0xe3a01e85, '@0x581a4 mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x581ac), 0xe2811002, '@0x581ac add r1,#2 (-> 0x852 = 2130)');
  assert.equal(guestBranchTarget(0x581b0), 0x9ea64, '@0x581b0 -> LoadGbmMerger');
  for (const a of ['df2129_0', 'df2130_0']) {
    const hit = bucketsFix.buckets.B.find((r) => r.asset === a);
    assert.ok(hit, `${a} sits in B (loader real AND frame named: Contact, excluded from build)`);
    assert.match(hit.frame, /contact/, `${a} B-frame is contact`);
  }
  // A move back to UNKNOWN means the Contact::Init symbol read above was
  // reverted; the words stay either way.
});

test('rop4 unreferenced: Help::Init @0x9f700 loads the illustration 2131 (staged out of bucket B)', () => {
  // mov r1,#0x850 (2128) @0x9f81c, add r1,#3 @0x9f824 (-> 2131), BL merger @0x9f828.
  assert.equal(guestW32(0x9f81c), 0xe3a01e85, '@0x9f81c mov r1,#0x850 (2128)');
  assert.equal(guestW32(0x9f824), 0xe2811003, '@0x9f824 add r1,#3 (-> 2131)');
  assert.equal(guestBranchTarget(0x9f828), 0x9ea64, '@0x9f828 -> LoadGbmMerger (2131)');
  // The Help (2,25) frame was built (render/rop4/help.js) and the 226x80/4
  // illustration staged, so df2131_0 left bucket B for nowServed.moved.
  // A move back into B means the system-menu build was reverted: the Help
  // illustration is unstaged again and the frame paints no illustration.
  const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === 'df2131_0');
  assert.ok(hit, 'df2131_0 moved to nowServed.moved (staged out of B by the help-frame build)');
  assert.equal(hit.bucket, 'B', 'df2131_0 came out of bucket B');
  assert.match(hit.entry.frame, /help/, 'df2131_0 nowServed frame is help');
  assert.ok(!bucketsFix.buckets.B.some((r) => r.asset === 'df2131_0'), 'df2131_0 no longer sits in B');
  assert.ok(fs.existsSync(path.join(IMG, 'df2131_0.json')), 'df2131_0 is staged');
});

/* ---------------- bucket C is empty: the grouping rule missed nothing ---------------- */

test('rop4 unreferenced: no scene or bank references any of the 420 (bucket C empty, re-derived)', () => {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const union = new Set();
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    union.add(`df${0x1e4 + scene.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  const SAVE_ONLY = [368, 369, 376, 378, 382, 437, 471, 472, 473, 474, 476, 477, 478, 479, 480];
  for (const { target, asset } of targets.overDistinct.map(({ target, asset }) => ({ target, asset }))) {
    void target;
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  for (const asset of SAVE_ONLY) {
    const bank = scenario.bySystem.get(asset);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    union.add(`df${0x1e4 + bank.header.bg}_0`);
    for (const e of mf.keyedA) union.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) union.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) union.add(`df${1460 + e[0]}_0`);
  }
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const name of unref) {
    assert.ok(!union.has(name), `${name}: no scene/bank table cites it (bucket C stays empty)`);
  }
  // UI group likewise cites none of the 420.
  for (const a of uiDoc.assets) assert.ok(!unref.has(a), `${a}: UI-served, not listed unreferenced`);
  // Every staged df file serves a non-unreferenced asset.
  for (const f of fs.readdirSync(IMG).filter((x) => x.startsWith('df') && x.endsWith('.json'))) {
    assert.ok(!unref.has(f.replace(/\.json$/, '')), `${f}: staged file claims no unreferenced asset`);
  }
  assert.equal(bucketsFix.buckets.C.length, 0, 'bucket C 0/0: the census meaning holds, its arithmetic holds');
});

/* ---------------- per-frame attribution list (the valuable half) ---------------- */

test('rop4 unreferenced: bucket B pins the frame for every one of the original 33 (24 left, df2120 + the 8 minimap staged)', () => {
  // The 33 ORIGINAL bucket-B entries (the 89 promotions carry their own
  // pins in the portrait/cursor/contact/help tests below). df2120_0 was the
  // 33rd (routeselect-direct) and has now STAGED (select-timer digit strip,
  // DrawSTimer @0x85a3c), so it left bucket B for nowServed.moved; 32 remain.
  const old33 = new Set(['df1887_0', 'df1888_0', 'df1898_0', 'df1908_0', 'df1912_0', 'df1913_0', 'df1914_0', 'df1915_0', 'df1916_0', 'df1917_0', 'df1919_0', 'df1924_0', 'df1925_0', 'df1926_0', 'df1927_0', 'df1930_0', 'df1931_0', 'df1932_0', 'df1933_0', 'df1935_0', 'df1936_0', 'df1938_0', 'df1939_0', 'df2127_0', 'df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0', 'df2195_0']);
  const byAsset = new Map(bucketsFix.buckets.B.filter((r) => old33.has(r.asset)).map((r) => [r.asset, r]));
  assert.equal(byAsset.size, 24, 'bucket B old-33 24/24 left (was 33; df2120 then the eight minimap pictures staged out; 113 total with promotions)');
  assert.ok(!old33.has('df2120_0'), 'df2120_0 dropped from the old-33 frame set (staged via the select-timer countdown)');
  const expect = {
    df1887_0: 'inventory+hub+costume01',
    df1888_0: 'submenu-popup+gamestart+newload+save-slot+costume03',
    df1898_0: 'hub+costume01+costume02',
    df1908_0: 'hub+collection-pro02+collection-detail+keyword+collection-end+mission',
    df1912_0: 'collection-pro02',
    df1913_0: 'collection-pro02+hub+costume01',
    df1914_0: 'collection-detail+help',
    df1915_0: 'collection-detail',
    df1916_0: 'collection-pro02',
    df1917_0: 'collection-end',
    df1919_0: 'mission',
    df1924_0: 'timeline',
    df1925_0: 'main',
    df1926_0: 'gamestart',
    df1927_0: 'newload+save-slot+redeem',
    df1930_0: 'save-slot+redeem',
    df1931_0: 'save-slot+costume01+costume02+costume03+costume04+redeem',
    df1932_0: 'costume02',
    df1933_0: 'costume04',
    df1935_0: 'costume02',
    df1936_0: 'costume02',
    df1938_0: 'help',
    df1939_0: 'community',
    df2127_0: 'timeline-direct',
    // df2188_0..df2195_0 (the eight minimap pictures) left B for nowServed.moved
    // when the (2,15) frame was built — STAGED via MiniMap::LoadMiniMapImg
    // @0xb41d8; move BACK means: unstaging them returns them to B.
  };
  assert.deepEqual(Object.keys(expect).sort(), [...byAsset.keys()].sort(), 'bucket B asset set exact');
  for (const [asset, frame] of Object.entries(expect)) {
    assert.equal(byAsset.get(asset).frame, frame, `${asset}: frame == ${frame}`);
  }
  // Bucket B children: 158 UI-auto + 9 direct = 167 live frame-art children
  // inside the "unreferenced" (was 158 + 10 = 168 before df2120 staged out).
  let bKids = 0;
  for (const row of censusFix.rows) {
    if (byAsset.has(row.asset)) bKids += row.kids;
  }
  assert.equal(bKids, 159, 'bucket B old-frame children 159/159 (was 167; the eight minimap raw-single children staged out with their records)');
});

test('rop4 unreferenced: bucket A (248) and U (15) tallies with band counts', () => {
  assert.equal(bucketsFix.buckets.A.length, 248, 'bucket A 248/248 (was 247; +df2199 zero-loader re-derived)');
  assert.equal(bucketsFix.buckets.U.length, 13, 'U 13/13 (was 15; the 2 gauge gaps staged out)');
  const bandOf = (name) => {
    const id = parseInt(name.slice(2), 10);
    if (id >= 531 && id <= 613) return 'portrait';
    if (id >= 696 && id <= 928) return 'room-spare-colAni';
    if (id >= 1277 && id <= 1351) return 'room-spare-ncolAni';
    if (id >= 1491 && id <= 1526) return 'cg';
    if (id >= 1563 && id <= 1572) return 'banner';
    if (id >= 1704 && id <= 1878) return 'glyph';
    if (id >= 1886 && id <= 1944) return 'ui-chrome';
    if (id >= 2120 && id <= 2164) return 'shell';
    return 'strip';
  };
  const tally = (rows) => {
    const h = {};
    for (const r of rows) h[bandOf(r.asset)] = (h[bandOf(r.asset)] || 0) + 1;
    return h;
  };
  assert.deepEqual(
    tally(bucketsFix.buckets.A),
    { 'ui-chrome': 19, 'room-spare-colAni': 17, 'room-spare-ncolAni': 12, glyph: 172, shell: 27, strip: 1 },
    'bucket A bands: 19 chrome + 29 room spares (old) + 172 glyph + 27 shell spares + 1 strip (2199, zero-loader re-derived)',
  );
  assert.deepEqual(
    tally(bucketsFix.buckets.U),
    { cg: 7, banner: 6 },
    'U bands: 7 CG (1496 + 1504/1513/1514/1516/1517/1518, REACHABLE-UNPROVEN) + 6 banners; '
    + 'the 23 staged argrole gaps left the cg band and 2199 left the strip band for A; '
    + 'the 2 gauge-gap strips (2186/2187) staged out; '
    + 'the shell band stays EMPTY (2123/2124/2128 were traced to live draw arms and staged)',
  );
  assert.deepEqual(
    tally(bucketsFix.buckets.B),
    { 'ui-chrome': 23, shell: 3, portrait: 83 },
    'bucket B bands: 23 chrome + 3 shell (df2127 + 2129/2130 contact; df2120 staged out, 2131 help staged out, and df1876-df1878 cursor trio staged out) + 83 portraits; the 8-strip minimap band left B when the (2,15) frame was staged',
  );
  // A move back to {19,17,12} / {83,30,6,175,33,4} / {23,2,8} means the
  // portrait/cursor/contact/help/glyph/shell attributions were reverted.
});

/* ---------------- cost: what staging the frame art would move ---------------- */

test('rop4 unreferenced: staging cost measured, first-room payload unmoved', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  const rows = new Map(censusFix.rows.map((r) => [r.asset, r]));
  const bBytes = bucketsFix.buckets.B.reduce((n, r) => n + rows.get(r.asset).size, 0);
  const aBytes = bucketsFix.buckets.A.reduce((n, r) => n + rows.get(r.asset).size, 0);
  const uBytes = bucketsFix.buckets.U.reduce((n, r) => n + rows.get(r.asset).size, 0);
  // Was 696,547 / 622,520 / 7,071,898 (33/48/331). The 288 attributions moved
  // bytes between buckets, which left the SUM unchanged. Staging is different:
  // staged records LEAVE the unreferenced set entirely, so the sum drops by
  // exactly their raw size. 8,290,074 - 1,897,142 = 6,392,932, and that
  // 1,897,142 is the same total the argrole fixture measured independently
  // (the draw-arms precedent: 8,390,965 - 100,891 = 8,290,074). Then the
  // gauge strips (76 B) and finally the df2120_0 digit strip (802 B) left B,
  // taking 878 B out of the bucket-sum on the way down to 6,392,054.
  assert.equal(bBytes, 2140091, 'bucket B raw VFS bytes 2,140,091 (was 2,147,878; the cursor trio df1876-df1878 carried 7,787 B out to the served set)');
  assert.equal(aBytes, 3338059, 'bucket A raw VFS bytes 3,338,059 (was 3,334,293; +df2199 3,766 U->A)');
  assert.equal(uBytes, 748353, 'U raw VFS bytes 748,353 (was 748,429; the 2 gauge strips carried 76 B out)');
  assert.equal(bBytes + aBytes + uBytes, 6226503, 'bucket raw bytes sum == full unreferenced raw (6,234,290 - 7,787 cursor trio staged out)');
  // Staged expansion ratio measured on the served set (staged JSON vs raw VFS).
  const servedRaw = (() => {
    const served = new Set(uiDoc.assets);
    for (const f of fs.readdirSync(IMG)) {
      // cg.json is a group file too — omitting it undercounted the served set
      // by its 8 records and skewed the expansion ratio below.
      if (/^scene_\d+\.json$/.test(f) || /^bank_\d+\.json$/.test(f) || f === 'cg.json') {
        for (const a of JSON.parse(fs.readFileSync(path.join(IMG, f), 'utf8')).assets) served.add(a);
      }
    }
    let n = 0;
    for (const a of served) n += byName.get(a).size;
    return { n, count: served.size };
  })();
  assert.equal(servedRaw.count, 540, 'served records 540/540 (was 537; the cursor trio df1876..df1878 joined UI group; before that 536/528/527/525/502/498/490)');
  const ratio = stagedManifest.sizes.stagedImagesBytes / servedRaw.n;
  assert.ok(ratio > 1.4 && ratio < 1.5, `staged expansion ratio ${ratio.toFixed(3)} sane`);
  const bStagedEst = Math.round(bBytes * ratio);
  assert.ok(bStagedEst > 3000000 && bStagedEst < 3250000, `bucket B staged estimate ~3.1 MB (${bStagedEst} B; portraits dominate, frame unbuilt so not warranted — dropped from ~3.3 MB when the minimap strip left B)`);
  // The two live-gap suspects would cost a fraction: 2124 (5,763 B) + 2196
  // (82,340 B) = 88,103 raw -> ~128 KB staged. Pinned here for the staging
  // job; this test stages nothing.
  const gapRaw = rows.get('df2124_0').size + rows.get('df2196_0').size;
  assert.equal(gapRaw, 88103, 'live-gap suspect raw bytes 88,103 (2124 + 2196)');
  const gapStagedEst = Math.round(gapRaw * ratio);
  assert.ok(gapStagedEst > 120000 && gapStagedEst < 135000, `live-gap suspects would stage ~0.13 MB (${gapStagedEst} B)`);
  // First room loads exactly df524_0: no bucket-B/U asset is in it.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  const bu = new Set([...bucketsFix.buckets.B, ...bucketsFix.buckets.U].map((r) => r.asset));
  for (const a of group0.assets) assert.ok(!bu.has(a), `${a}: first-room asset is not bucket-B/U`);
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes (127.4 KB)');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 B (was 16,104,938; +18,193 B for the df1876-df1878 cursor trio)');
});

/* ---------------- the 248: glyph-parts verdict (bucket C stays zero) ---------------- */

test('rop4 unreferenced: font loader cites ONLY 0x693/0x694 — glyph band is a second part-set', () => {
  // EFont::LoadFont @0x7dbc4: add r0,r8,#3 (r8=0x690 -> 0x693=1683) then
  // UM_LoadRes; add r0,r8,#4 (-> 0x694=1684) then UM_LoadRes. Nothing else.
  assert.equal(guestW32(0x7dbf8), 0xe2880003, '@0x7dbf8 add r0,r8,#3 (0x690+3 = 0x693 = 1683)');
  assert.equal(guestBranchTarget(0x7dbfc), 0xd2a80, '@0x7dbfc -> UM_LoadRes (1683 bytes)');
  assert.equal(guestW32(0x7dc04), 0xe2880004, '@0x7dc04 add r0,r8,#4 (0x690+4 = 0x694 = 1684)');
  assert.equal(guestBranchTarget(0x7dc08), 0xd2a80, '@0x7dc08 -> UM_LoadRes (1684 bytes)');
  // The live text path (drawpath verdict) reaches GetEIMFEx @0x375d0 over
  // exactly these two staged faces — 16,701 strings render through it. No
  // font route cites 1704..1878, so the census grouping rule misses nothing:
  // bucket C stays zero (re-asserted by the scene/bank test above, which
  // covers all 412 including the glyph band).
  const glyphU = bucketsFix.buckets.U.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 1704 && id <= 1878;
  });
  assert.equal(glyphU.length, 0, 'no glyph-band asset left unattributed without a loader verdict');
});

test('rop4 unreferenced: 83 portraits file with bucket B (CharMenu chain re-pinned)', () => {
  // CharMenu::UI_InitCharacter @0x50488 -> bl LoadCharSpr @0x502a0.
  assert.equal(guestBranchTarget(0x504bc), 0x502a0, '@0x504bc -> CharMenu::LoadCharSpr @0x502a0');
  // -> SP_LoadCharSprite @0xcb014 -> SP_LoadCharImage @0xcaa2c (table-driven).
  assert.equal(guestBranchTarget(0x503ec), 0xcb014, '@0x503ec -> SP_LoadCharSprite');
  assert.equal(guestBranchTarget(0xcb050), 0xcaa2c, '@0xcb050 -> SP_LoadCharImage');
  assert.equal(guestW32(0xcaa14), 0xe7901182, '@0xcaa14 ldr r1,[r0,r2,lsl#3] (table-driven id)');
  assert.equal(guestBranchTarget(0xcaa28), 0x9ea64, '@0xcaa28 -> LoadGbmMerger');
  // RouteSelect second consumer: @0x82d2c -> LoadRouteChr @0x82ae0 -> SP path.
  assert.equal(guestBranchTarget(0x82d2c), 0x82ae0, '@0x82d2c -> LoadRouteChr');
  assert.equal(guestBranchTarget(0x82c08), 0xcb014, 'LoadRouteChr @0x82c08 -> SP_LoadCharSprite');
  const bPortraits = bucketsFix.buckets.B.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 531 && id <= 613;
  });
  assert.equal(bPortraits.length, 83, '83/83 portraits in B');
  assert.deepEqual(
    bPortraits.map((r) => r.asset).sort(),
    Array.from({ length: 83 }, (_, i) => `df${531 + i}_0`).sort(),
    'portraits contiguous df531..df613',
  );
  for (const r of bPortraits) assert.match(r.frame, /charmenu/, `${r.asset} B-frame names the menu chain`);
  let kids = 0;
  for (const r of bPortraits) kids += censusFix.rows.find((row) => row.asset === r.asset).kids;
  assert.equal(kids, 83, 'portrait children 83/83 (raw singles)');
  // A move back to U means the CharMenu loader read above was reverted; the
  // portraits test (not owned here) carries the full chain + dialogue negative.
});

test('rop4 unreferenced: Cursor::LoadRes @0x60508 owns the top of the glyph band (3 to B)', () => {
  // mov r4,#0x750 (1872) @0x6051c; three SP_LoadSpriteRes @0xcb094 calls with
  // (def,img) = (1879,1876) @0x60534, (1880,1877) @0x60548, (1881,1878) @0x6055c.
  assert.equal(guestW32(0x6051c), 0xe3a04e75, '@0x6051c mov r4,#0x750 (1872)');
  for (const at of [0x60534, 0x60548, 0x6055c]) {
    assert.equal(guestBranchTarget(at), 0xcb094, `@${at.toString(16)} -> SP_LoadSpriteRes`);
  }
  // Defs are n=1 (id = caller imgBase exactly): pin from raw bytes.
  for (const [def, img] of [[1879, 1876], [1880, 1877], [1881, 1878]]) {
    const bytes = readRaw(`df${def}_0`);
    void img;
    assert.ok(bytes.length < 7000, `def df${def}_0 small (${bytes.length} B)`);
  }
  for (const a of ['df1876_0', 'df1877_0', 'df1878_0']) {
    const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === a);
    assert.ok(hit, `${a} moved to nowServed.moved (staged out of B by cursor decoders)`);
    assert.match(hit.entry.frame, /cursor/, `${a} nowServed frame is cursor`);
    assert.ok(!bucketsFix.buckets.B.some((r) => r.asset === a), `${a} no longer sits in B`);
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} is staged`);
  }
  let kids = 0;
  for (const a of ['df1876_0', 'df1877_0', 'df1878_0']) {
    kids += censusFix.rows.find((row) => row.asset === a).kids;
  }
  assert.equal(kids, 19, 'cursor children 10+6+3 = 19/19');
});

test('rop4 unreferenced: glyph-172 are second-part spares (bucket A, measured)', () => {
  const aGlyph = bucketsFix.buckets.A.filter((r) => {
    const id = parseInt(r.asset.slice(2), 10);
    return id >= 1704 && id <= 1875;
  });
  assert.equal(aGlyph.length, 172, 'glyph spares 172/172 in A (df1704..df1875)');
  let kids = 0;
  let bytes = 0;
  const dims = {};
  for (const r of aGlyph) {
    const row = censusFix.rows.find((x) => x.asset === r.asset);
    kids += row.kids;
    bytes += row.size;
    for (const [k, v] of Object.entries(row.dims)) dims[k] = (dims[k] || 0) + v;
  }
  assert.equal(kids, 974, 'glyph-spare children 974/974 (993 band - 19 cursor)');
  assert.equal(bytes, 2434737, 'glyph-spare raw bytes 2,434,737 (2,442,524 band - 7,787 cursor trio)');
  assert.equal(dims['1x1/4'], 326, '1x1/4 micro-dots 326/326 all live in the spare set');
  // Below the UI-auto floor (1886), above the banner band: no wire cites them.
  for (const r of aGlyph) {
    const id = parseInt(r.asset.slice(2), 10);
    assert.ok(id < 1886 && id > 1572, `${r.asset}: outside every wire-cited range`);
  }
  // A move back to U means a loader for one of the 172 was found after all;
  // name it with an address or the spare verdict stands.
});

/* ---------------- shells + strip: pinned loaders, paint, reachability ---------------- */

function countPainted4(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

function paintedOf(asset) {
  const bytes = readRaw(asset);
  const framed = decodeContainer(bytes, { name: asset, decodeChildren: false });
  let kids = 0;
  let painted = 0;
  const dims = {};
  for (const c of framed.children) {
    const k = decodeChild(c.bytes, { name: `${asset} child` });
    kids += 1;
    dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
    painted += countPainted4(decodeChildToRgba(k, {}), k.w * k.h);
  }
  return { kids, painted, dims };
}

test('rop4 unreferenced: collect-popup 2124 + event-icon 2196 are live-gap suspects (reachable + pixel-less + paint)', () => {
  // Loaders re-read from the binary (see fixture evidence for the full words).
  assert.equal(guestBranchTarget(0x95e54), 0x9ea64, 'SetCollectPopup @0x95e54 -> LoadGbmMerger (2124)');
  assert.equal(guestBranchTarget(0x80270), 0x9ea64, 'SetIconImg @0x80270 -> LoadGbmMerger (2196)');
  // Reachability re-read from the coverage fixture (not trusted).
  const cov = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json'), 'utf8'));
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(117).reachSites, 69, 'op117 (SetCollectPopup) reachSites 69/80');
  assert.equal(byOp.get(75).reachSites, 35, 'op75 (SetIconImg) reachSites 35/35');
  // These two were filed U as live-gap SUSPECTS and asserted UNSTAGED, because
  // when this was written staging was a later job. That job has run: their
  // native draw arms were traced, both came back LIVE GAP, and the pixels are
  // staged. So the assertion is inverted rather than deleted -- it now proves
  // they left bucket U by being FIXED, not by being reclassified.
  for (const a of ['df2124_0', 'df2196_0']) {
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} is staged (the live gap is closed)`);
    assert.ok(
      !bucketsFix.buckets.U.some((r) => r.asset === a),
      `${a} no longer sits in bucket U`,
    );
  }
  // A move back -- either file missing, or the asset reappearing in U -- means
  // the staging was reverted and an image the native draws in reachable play
  // paints nothing again.
  // Proven to paint (disciplined predicate, blank canvas scores 0 by construction).
  assert.deepEqual(paintedOf('df2124_0'), { kids: 5, painted: 2060, dims: { '17x20/8': 1, '26x28/8': 2, '25x39/8': 1, '26x33/8': 1 } }, '2124 paints 2,060/5 kids');
  const p2196 = paintedOf('df2196_0');
  assert.equal(p2196.kids, 20, '2196 children 20/20 (60x60/8 thumbs)');
  assert.equal(p2196.painted, 58604, '2196 paints 58,604 disciplined pixels');
  // If a staging job lands these two, they leave this list exactly like the 8
  // CG did (landed: the re-partition now reads 122 / 248 / 0 / 38 after the
  // last39 verdicts).
});

test('rop4 unreferenced: map 2123 + title 2128 have pinned loaders on built surfaces (stay U)', () => {
  // LoadMapSetBack @0x94b30 (called once, from LoadGameRes @0x96c18):
  // def 2135 (r2 = 0x850+7), img 2123 (r3 = 0x840+0xb), tail-B merger consumer.
  assert.equal(guestW32(0x94b44), 0xe3a02e85, '@0x94b44 mov r2,#0x850');
  assert.equal(guestW32(0x94b50), 0xe2822007, '@0x94b50 add r2,#7 (-> def 2135)');
  assert.equal(guestW32(0x94b54), 0xe283300b, '@0x94b54 add r3,#0xb (-> img 2123)');
  assert.equal(guestBranchTarget(0x94b58), 0xcb094, '@0x94b58 -> SP_LoadSpriteRes (2123)');
  // TitleFrame::SetState @0xcce84: mov r1,#0x850 (= 2128) @0xcd228, BL merger @0xcd22c.
  assert.equal(guestW32(0xcd228), 0xe3a01e85, '@0xcd228 mov r1,#0x850 (= 2128)');
  assert.equal(guestBranchTarget(0xcd22c), 0x9ea64, '@0xcd22c -> LoadGbmMerger (2128)');
  // These two were held U with the note "loader pinned, but the surface is
  // built: extra-vs-shown TBD" -- an honest refusal to guess. The TBD was then
  // resolved by reading their draw arms: 2123's reader is called
  // unconditionally from the vtable @0x96a6c, and 2128's arm is selected
  // through the @0xccec4 table (PC+8, DEFAULT @0xccf84) on the unconditional
  // boot chain. Both LIVE GAP, both now staged, so both left U.
  for (const a of ['df2123_0', 'df2128_0']) {
    assert.ok(
      !bucketsFix.buckets.U.some((r) => r.asset === a),
      `${a} left bucket U by being staged, not by being reclassified`,
    );
  }
  // Both paint, so the TBD matters: 2123 is an 87-pixel sliver, 2128 two
  // 103x121/4 plates at 15,099. Guessing either way has been wrong before.
  assert.equal(paintedOf('df2123_0').painted, 87, '2123 paints 87 (24x6/4 sliver)');
  assert.equal(paintedOf('df2128_0').painted, 15099, '2128 paints 15,099 (2x103x121/4)');
});

test('rop4 unreferenced: bucket B children 245/245 (kids move with the records)', () => {
  const inB = new Set(bucketsFix.buckets.B.map((r) => r.asset));
  let kids = 0;
  for (const row of censusFix.rows) {
    if (inB.has(row.asset)) kids += row.kids;
  }
  // Was 168 (33 old). +83 portraits +19 cursor +3 contact +1 help = 274; then
  // the df2120_0 digit strip (1 child) staged out of B -> 273; then the eight
  // minimap pictures (8 children) staged out with the (2,15) build -> 265; then
  // the df2131_0 help illustration (1 child) staged out with the system-menu
  // build -> 264; then the cursor trio df1876..df1878 (19 children) staged out -> 245.
  assert.equal(kids, 245, 'bucket B holds 245 children (was 264; the cursor trio df1876..df1878 staged out with 19 children)');
});

/* ---------------- last39: df2186/df2187 LIVE GAP, 2199 to A, CG/banner refutation ---------------- */

test('rop4 unreferenced: last39 — df2186/df2187 are a LIVE GAP (three gauge draws blit them)', () => {
  // Loaders: four 0x880-base triplets store LoadGbm @0x9ead8 handles.
  // Mission::CM_LoadGageImg @0x52d24: mov r5,#0x880, +9/+0xa/+0xb.
  assert.equal(guestW32(0x52d28), 0xe3a05d22, 'CM_LoadGageImg @0x52d28 mov r5,#0x880');
  assert.equal(guestBranchTarget(0x52d34), 0x9ead8, '@0x52d34 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0x52d40), 0x9ead8, '@0x52d40 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0x52d4c), 0x9ead8, '@0x52d4c -> LoadGbm (2187)');
  assert.equal(guestW32(0x52d38), 0xe5840084, '@0x52d38 str [r4,#0x84] (2185 cell)');
  assert.equal(guestW32(0x52d44), 0xe5840088, '@0x52d44 str [r4,#0x88] (2186 cell)');
  assert.equal(guestW32(0x52d50), 0xe584008c, '@0x52d50 str [r4,#0x8c] (2187 cell)');
  // Keyword::KW_LoadGageImg @0xa698c: cells +0xb4/+0xb8/+0xbc.
  assert.equal(guestW32(0xa6990), 0xe3a05d22, 'KW_LoadGageImg @0xa6990 mov r5,#0x880');
  assert.equal(guestBranchTarget(0xa699c), 0x9ead8, '@0xa699c -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xa69a8), 0x9ead8, '@0xa69a8 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xa69b4), 0x9ead8, '@0xa69b4 -> LoadGbm (2187)');
  assert.equal(guestW32(0xa69a0), 0xe58400b4, '@0xa69a0 str [r4,#0xb4] (2185 cell)');
  assert.equal(guestW32(0xa69ac), 0xe58400b8, '@0xa69ac str [r4,#0xb8] (2186 cell)');
  assert.equal(guestW32(0xa69b8), 0xe58400bc, '@0xa69b8 str [r4,#0xbc] (2187 cell)');
  // @0xd40e8 triplet: cells +0x8c/+0x90/+0x94.
  assert.equal(guestW32(0xd40ec), 0xe3a05d22, '@0xd40ec mov r5,#0x880');
  assert.equal(guestBranchTarget(0xd40f8), 0x9ead8, '@0xd40f8 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xd4104), 0x9ead8, '@0xd4104 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xd4110), 0x9ead8, '@0xd4110 -> LoadGbm (2187)');
  assert.equal(guestW32(0xd40fc), 0xe584008c, '@0xd40fc str [r4,#0x8c]');
  assert.equal(guestW32(0xd4108), 0xe5840090, '@0xd4108 str [r4,#0x90]');
  assert.equal(guestW32(0xd4114), 0xe5840094, '@0xd4114 str [r4,#0x94]');
  // ColEnd::CE_LoadGageImg @0xd41f4: cells +0x8c/+0x90/+0x94.
  assert.equal(guestW32(0xd41f8), 0xe3a05d22, 'CE_LoadGageImg @0xd41f8 mov r5,#0x880');
  assert.equal(guestBranchTarget(0xd4204), 0x9ead8, '@0xd4204 -> LoadGbm (2185)');
  assert.equal(guestBranchTarget(0xd4210), 0x9ead8, '@0xd4210 -> LoadGbm (2186)');
  assert.equal(guestBranchTarget(0xd421c), 0x9ead8, '@0xd421c -> LoadGbm (2187)');
  assert.equal(guestW32(0xd4208), 0xe584008c, '@0xd4208 str [r4,#0x8c]');
  assert.equal(guestW32(0xd4214), 0xe5840090, '@0xd4214 str [r4,#0x90]');
  assert.equal(guestW32(0xd4220), 0xe5840094, '@0xd4220 str [r4,#0x94]');
  // Draws: each cell is ldred as the r1 image operand of blit @0x9e7a8
  // (convention pinned by the @0xcdda4 reference: r0=struct, r1=image).
  // Mission draw @0x5265c via wrapper @0x52b20 (BL @0x52b5c).
  assert.equal(guestBranchTarget(0x52b5c), 0x5265c, '@0x52b5c -> Mission gauge draw @0x5265c');
  assert.equal(guestW32(0x5271c), 0xe594a088, '@0x5271c ldr r10,[r4,#0x88] (2186)');
  assert.equal(guestW32(0x5278c), 0xe594a084, '@0x5278c ldr r10,[r4,#0x84] (2185)');
  assert.equal(guestW32(0x527d4), 0xe594a08c, '@0x527d4 ldr r10,[r4,#0x8c] (2187)');
  assert.equal(guestBranchTarget(0x52764), 0x9e7a8, '@0x52764 -> image blit (2186 loop / 2187 tail)');
  assert.equal(guestBranchTarget(0x5281c), 0x9e7a8, '@0x5281c -> image blit (2185 loop)');
  // Keyword draw @0xa6348 via wrapper @0xa6b24 (BL @0xa6b68).
  assert.equal(guestBranchTarget(0xa6b68), 0xa6348, '@0xa6b68 -> Keyword gauge draw @0xa6348');
  assert.equal(guestW32(0xa6418), 0xe59470b8, '@0xa6418 ldr r7,[r4,#0xb8] (2186)');
  assert.equal(guestW32(0xa6488), 0xe594a0b4, '@0xa6488 ldr r10,[r4,#0xb4] (2185)');
  assert.equal(guestW32(0xa64d0), 0xe594a0bc, '@0xa64d0 ldr r10,[r4,#0xbc] (2187)');
  assert.equal(guestBranchTarget(0xa6460), 0x9e7a8, '@0xa6460 -> image blit (all three cells)');
  // ColEnd draw @0xd3600 via wrapper @0xd3bac (BL @0xd3be8).
  assert.equal(guestBranchTarget(0xd3be8), 0xd3600, '@0xd3be8 -> ColEnd gauge draw @0xd3600');
  assert.equal(guestW32(0xd36c8), 0xe5947090, '@0xd36c8 ldr r7,[r4,#0x90] (2186)');
  assert.equal(guestW32(0xd3738), 0xe594a08c, '@0xd3738 ldr r10,[r4,#0x8c] (2185)');
  assert.equal(guestW32(0xd3780), 0xe594a094, '@0xd3780 ldr r10,[r4,#0x94] (2187)');
  assert.equal(guestBranchTarget(0xd3710), 0x9e7a8, '@0xd3710 -> image blit (2186)');
  assert.equal(guestBranchTarget(0xd37c8), 0x9e7a8, '@0xd37c8 -> image blit (2185 loop / 2187 tail)');
  // Table dispatch (no BL callers: vtable-driven like df2123's @0x96a6c host).
  assert.equal(guestW32(0xe768), 0x5265c, 'Mission draw in frame table @0xe768');
  // Both paint: 1x12 raw-singles, 12/12 disciplined pixels (numbers only).
  for (const name of ['df2186_0', 'df2187_0']) {
    const k = decodeChild(readRaw(name), { name: `${name}:raw` });
    assert.deepEqual([k.w, k.h], [1, 12], `${name} dims 1x12`);
    assert.equal(countPainted4(decodeChildToRgba(k, {}), k.w * k.h), 12, `${name} paints 12/12`);
    assert.ok(fs.existsSync(path.join(IMG, `${name}.json`)), `${name} staged (port tiles achievement bar)`);
    const hit = bucketsFix.nowServed.moved.find((r) => r.entry.asset === name);
    assert.ok(hit, `${name} moved to nowServed.moved (staged out of U)`);
    assert.equal(hit.entry.via, 'live-gap-gauge-draw', `${name} flagged live-gap-gauge-draw`);
  }
  // Moving back means either file was deleted/unstaged, or the draw-arm read above was reverted.
});

test('rop4 unreferenced: last39 — df2199 zero-loader re-derived, CG/banner refutation (immediates)', () => {
  // Re-derivation, not inheritance: decode ARM immediates in a 0x30 window
  // before EVERY LoadGbm-family BL binary-wide (23x @0x9ead8, 13x merger
  // @0x9ea64, 26x @0x9ea8c, 28x SP_LoadSpriteRes @0xcb094 = 90 sites) and
  // require that no r0-r3 value is an unattributed id. Bound: immediates
  // only; struct-driven SP sites (e.g. @0x81178) pass ids from memory and
  // stay open (noted in the fixture evidence strings).
  const cgIds = new Set(bucketsFix.buckets.U.filter((r) => r.via === 'unattributed-cg').map((r) => parseInt(r.asset.slice(2), 10)));
  assert.equal(cgIds.size, 7, 'CG unattributed set 7/7 (the 23 staged argrole gaps left U; 1496 + 1504/1513/1514/1516/1517/1518 stay)');
  const bannerIds = new Set(bucketsFix.buckets.U.filter((r) => r.via === 'unattributed-banner').map((r) => parseInt(r.asset.slice(2), 10)));
  assert.equal(bannerIds.size, 6, 'banner unattributed set 6/6');
  const watched = new Set([...cgIds, ...bannerIds, 0x897]);
  const ror = (v, s) => (((v >>> (s % 32)) | (v << (32 - (s % 32)))) >>> 0);
  const armImm = (wd) => ror(wd & 0xff, ((wd >>> 8) & 0xf) * 2);
  const blSites = [];
  for (let at = 0; at + 4 <= bin.length; at += 4) {
    const wd = guestW32(at);
    if (((wd >>> 24) & 0xf) !== 0xb) continue;
    let imm = (wd & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (at + 8 + imm) >>> 0;
    if (t === 0x9ead8 || t === 0x9ea64 || t === 0x9ea8c || t === 0xcb094) blSites.push([at, t]);
  }
  assert.equal(blSites.length, 90, 'LoadGbm-family BL sites 23+13+26+28 = 90/90');
  const found = [];
  for (const [s] of blSites) {
    const regs = new Map();
    for (let at = s - 0x30; at < s; at += 4) {
      const wd = guestW32(at);
      if (((wd >>> 26) & 3) !== 0 || ((wd >>> 25) & 1) !== 1) continue;
      const op = (wd >>> 21) & 0xf;
      const rn = (wd >>> 16) & 0xf;
      const rd = (wd >>> 12) & 0xf;
      if (op === 0xd) regs.set(rd, armImm(wd));
      else if (op === 0x4) regs.set(rd, ((regs.get(rn) ?? 0) + armImm(wd)) >>> 0);
      else if (op === 0x2) regs.set(rd, ((regs.get(rn) ?? 0) - armImm(wd)) >>> 0);
    }
    for (const v of regs.values()) {
      if (watched.has(v)) found.push([s, v]);
    }
  }
  assert.deepEqual(found, [], 'no unattributed CG/banner id and no 0x897 at any immediate loader site');
  // df2199 sits in A now: 14 children, paints, unstaged, zero-loader by the scan above.
  const hit = bucketsFix.buckets.A.find((r) => r.asset === 'df2199_0');
  assert.ok(hit, 'df2199_0 sits in A (genuinely unreferenced)');
  assert.equal(hit.via, 'strip-spare-zero-loader', 'df2199_0 via names the re-derivation');
  const row = censusFix.rows.find((x) => x.asset === 'df2199_0');
  assert.equal(row.kids, 14, 'df2199_0 children 14/14');
  assert.ok(!fs.existsSync(path.join(IMG, 'df2199_0.json')), 'df2199_0 unstaged');
  // A move back (2199 in U again) means a loader was found after all: name
  // it with an address or the zero-loader verdict stands.
});
