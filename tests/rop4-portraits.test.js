/** RoP4: 83 portraits + 34 CG — loader, parity, reachability, cost (RoP4-portraits).
 *
 * HARD RULE honored: no image is ever opened/viewed. Every assertion is on
 * asset ids, dimensions, palette counts/hashes, byte lengths, sha256 and
 * guest words/addresses. Palettes are hashed as u16 words only.
 *
 * Verdict up front — NO PARITY GAP in dialogue (the most-seen surface):
 * the ORIGINAL draws no portrait in its text path either. Portraits load
 * exclusively through the table-driven char-face chain
 * (CharMenu::LoadCharSpr @0x502a0 -> SP_LoadCharSprite @0xcb014 ->
 * SP_LoadCharImage @0xcaa2c -> SP_LoadSpriteImg @0xcaa10 ->
 * LoadGbmMerger @0x9ea64), which serves the CharMenu collection-hub frame
 * (2,4), the CostumePage frames and RouteSelect extras — all unbuilt in the
 * port (menuframes doNotBuild [14,4]; costume/route-char extras unbuilt).
 * Same category as the minimap strip: file with bucket B, not a defect.
 *
 * CG three-way: 1499/1500 STAGED and shown (gameover/showtitle, parity OK);
 * 1491/1492/1493/1495 + eye-play 1563/1564/1571/1572 SHOWN IN reachable play
 * as opcode effects (ops 20/21/25) that the port banks pixel-less
 * (effect-render gap, owned by the VM collapse — staging alone renders
 * nothing); the remaining large-CG containers have no pinned loader and
 * stay UNKNOWN (CollectDetail/ColEnd candidates), staging not warranted.
 *
 * Owned files only: this test + tests/fixtures/rop4-portraits/** +
 * .analysis/rop4/spec-content/portraits.md. New files only. No src/ write,
 * no public/assets4 write, no lane, no sweep, no browser run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { decodeContainer, decodeChild } from '../src/render/rop4/image-codec.js';
import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import { layoutRoP4Dialogue } from '../src/render/rop4/dialogue.js';
import { describeCharacterMenuDraw, layoutCharacterMenu4 } from '../src/render/rop4/charactermenu.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-portraits');
const COV = path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json');
const REFLOW = path.join(ROOT, 'tests', 'fixtures', 'rop4-reachreflow', 'reflow.json');
const DIALFIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-dialogue', 'chunks.json');

const P = JSON.parse(fs.readFileSync(path.join(FIX, 'portraits.json'), 'utf8'));
const CG = JSON.parse(fs.readFileSync(path.join(FIX, 'cg.json'), 'utf8'));
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));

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
  assert.ok(rec, `${name} in manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}

/* ---------------- 1. portrait census: 83, contiguous, individually palettised ---------------- */

test('rop4 portraits: 83 contiguous records df531_0..df613_0, raw singles', () => {
  assert.equal(P.count, 83, 'portrait records 83/83');
  assert.equal(P.rows.length, 83, 'fixture rows 83/83');
  assert.deepEqual(P.rows.map((r) => r.asset), Array.from({ length: 83 }, (_, i) => `df${531 + i}_0`), 'contiguous df531..df613');
  assert.equal(new Set(P.rows.map((r) => r.sha256)).size, 83, '83 distinct sha256 (individual arts)');
  let kids = 0;
  for (const row of P.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset} size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset} sha == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.equal(framed, null, `${row.asset} raw single (not a container)`);
    const k = decodeChild(bytes, { name: `${row.asset}:raw` });
    assert.equal(`${k.w}x${k.h}/${k.bpp}`, `${row.w}x${row.h}/${row.bpp}`, `${row.asset} dims == fixture`);
    assert.equal(k.paletteCount, row.palCount, `${row.asset} palette count == fixture`);
    kids += 1;
  }
  assert.equal(kids, 83, '83 portrait children');
});

test('rop4 portraits: 68x100x100/8 + 15x240x240/8, 83 distinct palettes', () => {
  const tally = {};
  for (const r of P.rows) tally[`${r.w}x${r.h}/${r.bpp}`] = (tally[`${r.w}x${r.h}/${r.bpp}`] || 0) + 1;
  assert.deepEqual(tally, { '100x100/8': 68, '240x240/8': 15 }, '68 small + 15 large');
  assert.equal(new Set(P.rows.map((r) => r.palHash)).size, 83, '83 distinct palette hashes (individual arts, not sheets)');
  const pc = {};
  for (const r of P.rows) pc[r.palCount] = (pc[r.palCount] || 0) + 1;
  assert.deepEqual(pc, { 255: 53, 150: 4, 256: 23, 52: 3 }, 'palette-count spread (53x255 + 4x150 + 23x256 + 3x52)');
  // Re-hash palettes from the wire (u16 words only, never pixels) and require the fixture.
  for (const row of P.rows) {
    const k = decodeChild(readRaw(row.asset), { name: `${row.asset}:raw` });
    const h = createHash('sha256').update(Buffer.from(k.palette.map((v) => String(v)).join(','))).digest('hex');
    assert.equal(h, row.palHash, `${row.asset} palette hash == fixture`);
  }
});

/* ---------------- 2. char-face loader chain, address per step ---------------- */

test('rop4 portraits: loader chain words + branch targets (CharMenu hub path)', () => {
  // CharMenu::UI_InitCharacter @0x50488 -> bl CharMenu::LoadCharSpr @0x502a0.
  assert.equal(guestW32(0x504bc), 0xebffff77, '@0x504bc bl LoadCharSpr');
  assert.equal(guestBranchTarget(0x504bc), 0x502a0, '@0x504bc -> 0x502a0');
  // LoadCharSpr @0x502a0: GetCostume @0x9110c, SprIdx @0xc978c, GbmIdx @0xc97d8 x4.
  assert.equal(guestBranchTarget(0x502f8), 0x9110c, '@0x502f8 -> GetCostume');
  assert.equal(guestBranchTarget(0x50328), 0xc978c, '@0x50328 -> SP_GetCharSprIdx');
  for (const at of [0x5033c, 0x50354, 0x5036c, 0x50388]) {
    assert.equal(guestBranchTarget(at), 0xc97d8, `@${at.toString(16)} -> SP_GetCharGbmIdx`);
  }
  // -> SP_LoadCharSprite @0xcb014 -> SP_LoadCharImage @0xcaa2c.
  assert.equal(guestW32(0x503ec), 0xeb01eb08, '@0x503ec bl SP_LoadCharSprite');
  assert.equal(guestBranchTarget(0x503ec), 0xcb014, '@0x503ec -> 0xcb014');
  assert.equal(guestW32(0xcb050), 0xeafffe75, '@0xcb050 b SP_LoadCharImage');
  assert.equal(guestBranchTarget(0xcb050), 0xcaa2c, '@0xcb050 -> 0xcaa2c');
  // SP_LoadCharImage fans out 4x to SP_LoadSpriteImg @0xcaa10.
  for (const at of [0xcaa4c, 0xcaa60, 0xcaa74]) assert.equal(guestBranchTarget(at), 0xcaa10, `@${at.toString(16)} -> SP_LoadSpriteImg`);
  assert.equal(guestBranchTarget(0xcaa8c), 0xcaa10, '@0xcaa8c tail -> SP_LoadSpriteImg');
  // SP_LoadSpriteImg: register-indirect id (ldr r1,[r0,r2,lsl#3]) -> merger.
  assert.equal(guestW32(0xcaa14), 0xe7901182, '@0xcaa14 ldr r1,[r0,r2,lsl#3] (table-driven id)');
  assert.equal(guestW32(0xcaa28), 0xeaff500d, '@0xcaa28 b LoadGbmMerger');
  assert.equal(guestBranchTarget(0xcaa28), 0x9ea64, '@0xcaa28 -> LoadGbmMerger @0x9ea64');
  // RouteSelect second consumer: ChangeSelRouteSel @0x82c24+0x108 -> LoadRouteChr @0x82ae0 -> same SP path.
  assert.equal(guestBranchTarget(0x82d2c), 0x82ae0, '@0x82d2c -> LoadRouteChr @0x82ae0');
  assert.equal(guestBranchTarget(0x82c08), 0xcb014, 'LoadRouteChr @0x82c08 -> SP_LoadCharSprite');
});

test('rop4 portraits: char 0..7 guards + def bases 1686/1695 (mapping is runtime-tabled)', () => {
  // SP_GetCharSprIdx @0xc978c: char>7 fails (mvn), base 0x690 +6/+0xf +char.
  assert.equal(guestW32(0xc9794), 0xe3520008, '@0xc9794 cmp r2,#8 (char 0..7)');
  assert.equal(guestW32(0xc97a8), 0xe3a00e69, '@0xc97a8 mov r0,#0x690');
  assert.equal(guestW32(0xc97b4), 0xe282200f, '@0xc97b4 add #0xf (-> 0x69F = 1695 variant B)');
  assert.equal(guestW32(0xc97b8), 0xe2800006, '@0xc97b8 add #6 (-> 0x696 = 1686 variant A)');
  assert.equal(guestW32(0xc97c8), 0xe0800001, '@0xc97c8 add r0,r0,r1 (+char)');
  // SP_GetCharGbmIdx @0xc97d8: char>8 fails, 8-way table, costume idx>3 fails per arm.
  assert.equal(guestW32(0xc97e0), 0xe3510008, '@0xc97e0 cmp r1,#8');
  assert.equal(guestW32(0xc97e4), 0x908ff101, '@0xc97e4 addls pc,pc,r1,lsl#2 (8-way costume table)');
  // Per-slot portrait id is a runtime-table read (register-indirect): the exact
  // char/costume->df531..613 mapping is NOT statically derivable. Resolving read:
  // CSVData GetCostume @0x9110c table + SP_GetCharGbmIdx per-(char,costume) gbm table.
  // Served char-face defs pin their slot shape (n=4, table [0,1,2,3]) from raw bytes:
  for (const id of [1686, 1695]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 4, `def df${id}_0 n=4 slots`);
    assert.deepEqual([0, 1, 2, 3].map((i) => bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8)), [0, 1, 2, 3], `def df${id}_0 table [0,1,2,3]`);
  }
});

/* ---------------- 3. dialogue negative: original draws no portrait in text ---------------- */

test('rop4 portraits: NO PARITY GAP in dialogue — DrawTextFrame calls no image loader', () => {
  const forb = new Set([0x9ea64, 0x9ead8, 0xcaa10, 0xcaa2c, 0xcb014, 0xcb094, 0xcaad0]);
  const hits = [];
  for (let at = 0x83e40; at < 0x84360; at += 4) {
    const word = guestW32(at);
    const op = (word >>> 24) & 0xf;
    if (op !== 0xa && op !== 0xb) continue;
    let imm = (word & 0xffffff) << 2;
    if (imm & 0x02000000) imm -= 0x04000000;
    const t = (at + 8 + imm) >>> 0;
    if (forb.has(t)) hits.push(`@${at.toString(16)}->@${t.toString(16)}`);
  }
  assert.deepEqual(hits, [], 'DrawTextFrame @0x83e40 range issues zero image loads (text only)');
  // SetTalkerMotion @0x7ddfc (the `#NN` look event) is store-only: no branch at all.
  let branches = 0;
  for (let at = 0x7ddfc; at < 0x7de20; at += 4) {
    const op = (guestW32(at) >>> 24) & 0xf;
    if (op === 0xa || op === 0xb) branches += 1;
  }
  assert.equal(branches, 0, 'SetTalkerMotion @0x7ddfc branch-free (motion-state store, loads nothing)');
  // The port likewise draws no portrait in dialogue: markup emits text/color/
  // pause/nl/look/speed only, laid out as lines — never an image ref.
  const fix = JSON.parse(fs.readFileSync(DIALFIX, 'utf8'));
  const allowed = new Set(['text', 'color', 'pause', 'nl', 'look', 'speed']);
  for (const e of fix.entries) {
    const parts = e.hex ? [e] : [e.question, ...(e.options ?? [])];
    for (const p of parts) {
      const body = Uint8Array.from(Buffer.from(p.hex, 'hex').subarray(0, -1));
      for (const s of parseRoP4Markup(body, `${p.assetId} e${p.entryId}`)) {
        assert.ok(allowed.has(s.t), `${p.assetId} e${p.entryId}: segment ${s.t} is not an image`);
      }
      const laid = layoutRoP4Dialogue(parseRoP4Markup(body, 'x'), 'x');
      assert.ok(!JSON.stringify(laid).match(/portrait|face|df53|df6|image|png|jpg/i), 'laid-out dialogue carries no portrait ref');
    }
  }
});

/* ---------------- 4. port shows none; hub art unbuilt (file with minimap strip) ---------------- */

test('rop4 portraits: port stages 0/83 and draws 0 (hub frame unbuilt, not a defect)', () => {
  const staged = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8')).assets);
  for (const f of fs.readdirSync(IMG).filter((x) => x.startsWith('df') && x.endsWith('.json'))) {
    staged.add(f.replace(/\.json$/, ''));
  }
  const portraitIds = P.rows.map((r) => r.asset);
  assert.deepEqual(portraitIds.filter((a) => staged.has(a)), [], '0/83 portraits staged anywhere');
  const unref = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8')).coverage.unreferenced);
  for (const a of portraitIds) assert.ok(unref.has(a), `${a} still filed unreferenced`);
  // The port character-menu overlay draws stroke chrome + labels only (staged
  // UI-auto art refs, never portrait pixels).
  const layout = layoutCharacterMenu4();
  const drawn = describeCharacterMenuDraw(layout);
  const kinds = new Set(drawn.calls.map((c) => c.kind));
  assert.deepEqual([...kinds].sort(), ['char-menu-cell', 'char-menu-label'], 'overlay draws chrome+labels only');
  assert.ok(!JSON.stringify(drawn).match(/df53[1-9]|df5[4-9][0-9]|df60[0-9]|df61[0-3]/), 'no portrait record cited by the overlay');
});

/* ---------------- 5. CG: census + three-way ---------------- */

test('rop4 portraits: CG census 34 records / 184 children (33 unique sha)', () => {
  assert.equal(CG.count, 34, 'CG records 34/34');
  assert.equal(CG.rows.length, 34, 'fixture rows 34/34');
  assert.deepEqual(CG.rows.map((r) => r.asset), [...Array(8).keys()].map((i) => `df${1491 + i}_0`).concat([...Array(26).keys()].map((i) => `df${1501 + i}_0`)), 'df1491..1498 + df1501..1526 (staged 1499/1500 excluded)');
  let kids = 0;
  for (const row of CG.rows) {
    const bytes = readRaw(row.asset);
    assert.equal(bytes.length, row.size, `${row.asset} size == fixture`);
    assert.equal(sha256(bytes), row.sha256, `${row.asset} sha == fixture`);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.ok(framed, `${row.asset} is a container (CG shape: multi-child, unlike portraits)`);
    assert.equal(row.kind, 'container', `${row.asset} kind == fixture`);
    assert.equal(row.kids, framed.childCount, `${row.asset} kids == fixture`);
    const dims = {};
    for (const c of framed.children) {
      const k = decodeChild(c.bytes, { name: `${row.asset} child` });
      dims[`${k.w}x${k.h}/${k.bpp}`] = (dims[`${k.w}x${k.h}/${k.bpp}`] || 0) + 1;
    }
    assert.deepEqual(row.dims, dims, `${row.asset} dims == fixture`);
    kids += row.kids;
  }
  assert.equal(kids, 184, 'CG children 184/184');
  assert.equal(kids, CG.kids, 'fixture kids 184/184');
  assert.equal(new Set(CG.rows.map((r) => r.sha256)).size, 33, '33 unique sha (df1520_0 == df1521_0 byte-identical pair)');
});

test('rop4 portraits: CG three-way — staged pair, effect subset, unknown remainder', () => {
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  const stagedSet = new Set(JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8')).assets);
  // (a) SHOWN IN PLAY + STAGED (parity OK): gameover 1499, showtitle 1500.
  // LoadGameOver @0x80f6c: mov r3,#0x5d0 @0x80f88 + add #0xb @0x80f98 -> 0x5DB=1499.
  assert.equal(guestW32(0x80f88), 0xe3a03e5d, '@0x80f88 mov r3,#0x5d0');
  assert.equal(guestW32(0x80f98), 0xe283300b, '@0x80f98 add #0xb (-> 1499)');
  assert.equal(guestBranchTarget(0x80f9c), 0xcb094, '@0x80f9c -> SP_LoadSpriteRes');
  // LoadShowTitle @0x81058: mov #0x5d0 @0x81074 + add #0xc @0x8107c -> 0x5DC=1500.
  assert.equal(guestW32(0x81074), 0xe3a03e5d, '@0x81074 mov r3,#0x5d0');
  assert.equal(guestW32(0x8107c), 0xe283300c, '@0x8107c add #0xc (-> 1500)');
  assert.equal(guestBranchTarget(0x8108c), 0xcb094, '@0x8108c -> SP_LoadSpriteRes');
  for (const a of ['df1499_0', 'df1500_0']) {
    assert.ok(stagedSet.has(a), `${a} staged`);
    assert.ok(!stagedManifest.coverage.unreferenced.includes(a), `${a} not unreferenced`);
  }
  // n=1 defs: table[0] ignored, id = caller imgBase exactly (grammar §3).
  for (const id of [1527, 1528, 1529, 1531, 1535, 1536]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 1, `def df${id}_0 n=1`);
  }
  // (b) SHOWN IN reachable play, port pixel-less (effect-render gap, staging alone inert):
  // focus-line 1493 (LoadFocusLine @0x810b4: def 0x5F9=1529, img 0x5D5=1493).
  assert.equal(guestW32(0x810e0), 0xe2822009, '@0x810e0 add #9 (-> def 1529)');
  assert.equal(guestW32(0x810e4), 0xe2833005, '@0x810e4 add #5 (-> img 1493)');
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, '@0x810ec -> SP_LoadSpriteRes');
  // event sprites 1491/1492 (LoadEvtSpr @0x81100: def 1527+r1, img 1491+r1), 3 SetEffectImage slots.
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) assert.equal(guestBranchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr`);
  // eye-play banners (LoadEyePlay @0x80fbc: def 1573+r1, imgBase 1563; op25 caller).
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes');
  assert.equal(guestBranchTarget(0x8b22c), 0x80fbc, 'op25 case @0x8b22c -> LoadEyePlay');
  assert.deepEqual(CG.defTables['1573'], { n: 2, table: [9, 0] }, 'def 1573 table [9,0] -> images 1572+1563');
  assert.deepEqual(CG.defTables['1574'], { n: 2, table: [9, 1] }, 'def 1574 table [9,1] -> images 1572+1564');
  assert.deepEqual(CG.defTables['1581'], { n: 2, table: [9, 8] }, 'def 1581 table [9,8] -> images 1572+1571');
  assert.equal(CG.banners.count, 10, 'banner band 10/10 (eye-play image pool 1563..1572)');
  // (c) UNKNOWN remainder: no reachable loader; staging not warranted.
  // The argrole-23 left this set by staging (LoadEvtSpr @0x81100 img 1491+t0
  // with reachable t0, draw fn @0x811ac): the pinned set grows 4 -> 27 and
  // the remainder shrinks 30 -> 7 (1496 + 1504/1513/1514/1516/1517/1518).
  const pinnedCG = new Set(['df1491_0', 'df1492_0', 'df1493_0', 'df1495_0',
    'df1494_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0',
    'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0',
    'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0',
    'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0', 'df1526_0']);
  const unknownCG = CG.rows.map((r) => r.asset).filter((a) => !pinnedCG.has(a));
  assert.equal(unknownCG.length, 7, '7/34 CG without a reachable loader (1496 zero-loader + 6 unreachable-only sites)');
  assert.deepEqual(unknownCG.sort(), ['df1496_0', 'df1504_0', 'df1513_0', 'df1514_0', 'df1516_0', 'df1517_0', 'df1518_0'], 'remainder is exactly the 7 reachable-unproven');
  const staged = stagedSet;
  for (const a of [...pinnedCG, ...unknownCG]) assert.ok(!staged.has(a), `${a} unstaged`);
});

test('rop4 portraits: effect CG shown in reachable play (ops 20/21/25 reach sites)', () => {
  const cov = JSON.parse(fs.readFileSync(COV, 'utf8'));
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(25).reachSites, 36, 'op25 eye-play reachSites 36/63');
  assert.deepEqual(byOp.get(25).reachBankList, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(byOp.get(20).reachSites, 149, 'op20 LoadEvtSpr reachSites 149/188');
  assert.equal(byOp.get(21).reachSites, 14, 'op21 double-evt reachSites 14/18');
  assert.equal(byOp.get(19).reachSites, 169, 'op19 motion-patch reachSites 169/223');
  const reflow = JSON.parse(fs.readFileSync(REFLOW, 'utf8'));
  assert.ok(reflow.sets.C_scenes.includes(26), 'scene 26 reachable (eye-play + evt)');
  assert.ok(reflow.sets.C_scenes.includes(86), 'scene 86 reachable (eye-play + evt)');
  assert.ok(!reflow.sets.C_scenes.includes(157), 'scene 157 missed (op25 site there is dead weight)');
  assert.deepEqual([reflow.closures.C_verdictUnion.scenes, reflow.closures.C_verdictUnion.banks], [153, 107], 'settled closure 153/107');
});

/* ---------------- 6. cost: staging estimate, first-room payload unmoved ---------------- */

test('rop4 portraits: staging cost measured, first-room payload still 130,492', () => {
  assert.equal(P.rawBytes, 1584982, 'portrait raw VFS bytes 1,584,982');
  assert.equal(CG.banners.rawBytes, 224827, 'banner raw VFS bytes 224,827');
  const effectCG = ['df1491_0', 'df1492_0', 'df1493_0', 'df1495_0'];
  const byAsset = new Map(CG.rows.map((r) => [r.asset, r]));
  const effectBytes = effectCG.reduce((n, a) => n + byAsset.get(a).size, 0);
  assert.equal(effectBytes, 102002 + 7116 + 25519 + 9654, 'effect-CG raw bytes (1491/1492/1493/1495)');
  // Staged expansion ratio re-derived on the served set (unreferenced §6 method).
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  const served = new Set(uiDoc.assets);
  for (const f of fs.readdirSync(IMG)) {
    // cg.json joined the group files when the CG staging landed. Enumerating
    // only scene_/bank_ undercounted the served set by its 8 records — the
    // number was right for what it looked at and wrong about the world.
    if (/^scene_\d+\.json$/.test(f) || /^bank_\d+\.json$/.test(f) || f === 'cg.json') {
      for (const a of JSON.parse(fs.readFileSync(path.join(IMG, f), 'utf8')).assets) served.add(a);
    }
  }
  // MOVED by the CG staging (eight containers / 32 children for assets
  // op20/21/25 show in reachable play), the four draw arms, the argrole-23
  // (23 containers / 106 children), the two gauge strips, and the df2120
  // select-timer digit strip. A move back toward the old numbers means that
  // staging was reverted and the CG effects / countdown paint nothing again.
  assert.equal(served.size, 540, 'served records 540/540 (was 536; +1 help illustration df2131_0, +3 cursor trio df1876..df1878; before that 528/525/502/498/490)');
  let servedRaw = 0;
  for (const a of served) servedRaw += byName.get(a).size;
  const ratio = stagedManifest.sizes.stagedImagesBytes / servedRaw;
  assert.ok(ratio > 1.4 && ratio < 1.5, `expansion ratio ${ratio.toFixed(3)} sane`);
  const portraitStagedEst = Math.round(P.rawBytes * ratio);
  assert.ok(portraitStagedEst > 2250000 && portraitStagedEst < 2400000, `83 portraits would stage ~2.3 MB (${portraitStagedEst} B) — not warranted: frame unbuilt`);
  const bannerStagedEst = Math.round(CG.banners.rawBytes * ratio);
  assert.ok(bannerStagedEst > 300000 && bannerStagedEst < 350000, `10 banners would stage ~0.33 MB (${bannerStagedEst} B) — inert without an effect renderer`);
  // First room loads exactly df524_0: no portrait/CG/banner asset is in it.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  const sizeOf = (p) => fs.statSync(p).size;
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes');
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 B (was 16,090,741; help illustration +14,197 -> 16,104,938; cursor trio +18,193 -> 16,123,131)');
});
