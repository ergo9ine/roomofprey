/** RoP4 MiniMap (2,15) UNKNOWNs: close trigger + visit bank + chrome standing.
 *
 * Costing job, not a build: closes the two MiniMap UNKNOWNs from the
 * four-frame plan (`frame-buildplan.md` §4) so a later build is a clean
 * single job — the Inventory precedent (`inventory-unknowns.md`).
 *
 * Proves against the SOURCES, never against itself: guest words in
 * `libroomofprey4.arm32`, the decoded UI-scene blob (record df1882_0 via
 * the committed `UIData::load` walk shape), the analysis manifest +
 * image census, and the staged `public/assets4/images` census tallies.
 * No image is opened anywhere: ids, dims, byte lengths, hashes, counts,
 * words and addresses only. No `src/` write, no `public/assets4` write,
 * no lane write, no sweep, no browser run.
 *
 * Owned files only: this test + `tests/fixtures/rop4-minimap/scene11.json`
 * (new blob-row fixture, numbers only) +
 * `.analysis/rop4/spec-controls/minimap.md` (new notes).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { decodeChild } from '../src/render/rop4/image-codec.js';
import { ROP4_VERBS, ROP4_FRAME_CLASSES } from '../src/game/rop4/titleflow.js';
import { extendRoP4State } from '../src/game/rop4/state4.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-minimap', 'scene11.json');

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
const guestBlTarget = (at) => {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  return guestBranchTarget(at);
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} absent from the RoP4 analysis manifest`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return { rec, bytes };
}

/* ---------------- close trigger: touch-only, comp 12 ---------------- */

test('rop4 minimap: key paths are 4-byte stubs (touch-only close)', () => {
  // MiniMap::KeyPressed @0xb41d0 + KeyReleased @0xb41d4: `bx lr` each.
  // Matches the plan's "keys are provably stubs" (frame-buildplan.md §4).
  assert.equal(guestW32(0xb41d0), 0xe12fff1e, 'KeyPressed @0xb41d0 is bx lr');
  assert.equal(guestW32(0xb41d4), 0xe12fff1e, 'KeyReleased @0xb41d4 is bx lr');
});

test('rop4 minimap: release fires ONLY on comp 12 (00_c_close)', () => {
  // MiniMap::onReleasedComponent @0xb4290 (144 B): `cmp r1,#0xc @0xb4298`,
  // `beq @0xb42b0 @0xb42a8`, else pop-return @0xb42ac (ignore tail).
  assert.equal(guestW32(0xb4298), 0xe351000c, 'release @0xb4298 cmp r1,#0xc');
  assert.equal(guestW32(0xb42a8), 0x0a000000, 'release @0xb42a8 beq (cond EQ)');
  assert.equal(guestBranchTarget(0xb42a8), 0xb42b0, 'beq lands in the comp-12 arm');
  assert.equal(guestW32(0xb42ac), 0xe8bd8070, 'non-12 pops home (ignore)');
});

test('rop4 minimap: comp-12 arm hides chrome, sounds 0x652, tails with no ChangeFrame', () => {
  // Arm: Activated(9,0) / Activated(0xb,0) / Activated(comp,0), then
  // Action(8,0xe) @0xb42e0-0xb42ec, sound, touch-reset tail @0x97d98.
  // No ChangeFrame here: the POP waits for the sprite motion to complete
  // (next test) — the Inventory SetCloseInvenMot shape, not a direct call.
  assert.equal(guestW32(0xb42b0), 0xe3a01009, 'arm @0xb42b0 Activated(9,0)');
  assert.equal(guestW32(0xb42e0), 0xe3a01008, 'arm @0xb42e0 Action comp 8');
  assert.equal(guestW32(0xb42e4), 0xe3a0200e, 'arm @0xb42e4 motion 0xe');
  assert.equal(guestBlTarget(0xb42ec), 0x492e4, 'arm @0xb42ec -> UI_SetComponentAction');
  assert.equal(guestW32(0xb42f4), 0xe3a01e65, 'arm @0xb42f4 mov r1,#0x650');
  assert.equal(guestW32(0xb42f8), 0xe2811002, 'arm @0xb42f8 add -> 0x652');
  assert.equal(guestBlTarget(0xb430c), 0xc9574, 'arm @0xb430c -> SoundMgr::PlaySound');
  assert.equal(guestBranchTarget(0xb4314), 0x97d98, 'arm tails to the touch-reset tail');
});

test('rop4 minimap: sprite-end (8,0xe) closes via ChangeFrame(3,2) = verb-3 POP', () => {
  // MiniMap::UI_OnSpriteEndFrame @0xb4214: r1==8 else ignore; r2==0xd is the
  // show arm; r2==0xe sets (3,2) and tails into GameImpl::ChangeFrame.
  // framemgr_proc (frame-1)=2 -> verb 3 ReturnFrame POP @0x4a138 — the SAME
  // verb as Inventory's CloseInven ChangeFrame(3,2), NOT the hub's verb 4.
  assert.equal(guestW32(0xb4214), 0xe3510008, 'endframe @0xb4214 cmp r1,#8');
  assert.equal(guestW32(0xb422c), 0xe352000d, 'endframe @0xb422c cmp r2,#0xd (show)');
  assert.equal(guestW32(0xb4234), 0xe352000e, 'endframe @0xb4234 cmp r2,#0xe (close)');
  assert.equal(guestW32(0xb423c), 0xe3a00003, 'close @0xb423c mov r0,#3');
  assert.equal(guestW32(0xb4240), 0xe3a01002, 'close @0xb4240 mov r1,#2');
  assert.equal(guestBranchTarget(0xb4248), 0x97bc8, 'close @0xb4248 -> ChangeFrame');
  assert.equal(ROP4_FRAME_CLASSES[15].cls, 'MiniMap', 'frame 15 is MiniMap');
  assert.equal(ROP4_VERBS[3].method, 'BaseFrame::ReturnFrame', 'verb 3 is ReturnFrame');
  assert.equal(ROP4_VERBS[3].addr, '0x4a138', 'verb-3 POP @0x4a138');
  assert.equal(ROP4_VERBS[3].semantics, 'pop', 'verb 3 pops to the pushing parent');
  assert.equal(ROP4_VERBS[4].semantics, 'pop-to-root', 'verb 4 (hub) is NOT used here');
});

test('rop4 minimap: open is SelectMenu idx-4 ChangeFrame(2,15), gated on gd+0x187a', () => {
  // SelectMenu idx-4 arm @0x97364: gd+0x187a (mov 0x1840 @0x97368 +
  // add 0x3a @0x9736c, read @0x97378) nonzero-gated, then
  // ChangeFrame(2,15) @0x973b0-0x973b8. Every open is PUSHed, so the
  // verb-3 return above is load-bearing: no close strands the player.
  assert.equal(guestW32(0x97368), 0xe3a03d61, 'gate @0x97368 mov r3,#0x1840');
  assert.equal(guestW32(0x9736c), 0xe283303a, 'gate @0x9736c add -> 0x187a');
  assert.equal(guestW32(0x97378), 0xe7d23003, 'gate @0x97378 ldrb [gd+off]');
  assert.equal(guestW32(0x973b0), 0xe3a00002, 'open @0x973b0 mov r0,#2');
  assert.equal(guestW32(0x973b4), 0xe3a0100f, 'open @0x973b4 mov r1,#0xf');
  assert.equal(guestBlTarget(0x973b8), 0x97bc8, 'open @0x973b8 -> ChangeFrame(2,15)');
});

/* ---------------- visit bank: gd+0x16AE, writer Init, mission-19 tail ---------------- */

test('rop4 minimap: visit accessors are a 1-bit LSB bank at gd+0x16AE, ids <= 0x4A', () => {
  // GetMiniMapSwitch @0x90f60: gd+0x1680+0x2e = gd+0x16AE -> GetBitSwitch.
  assert.equal(guestW32(0x90f60), 0xe1a02001, 'get @0x90f60 mov r2,r1');
  assert.equal(guestW32(0x90f64), 0xe2801d5a, 'get @0x90f64 add #0x1680');
  assert.equal(guestW32(0x90f68), 0xe281102e, 'get @0x90f68 add -> 0x16AE');
  assert.equal(guestBranchTarget(0x90f6c), 0x8fefc, 'get @0x90f6c -> GetBitSwitch');
  // SetMiniMapSwitch @0x92dfc: `cmp r1,#0x4a` guard (above-74 silent drop),
  // then SetBitSwitch at the same gd+0x16AE base.
  assert.equal(guestW32(0x92dfc), 0xe351004a, 'set @0x92dfc guard cmp r1,#0x4a');
  assert.equal(guestBlTarget(0x92e24), 0x8ff2c, 'set @0x92e24 -> SetBitSwitch');
  // All-complete tail: groups {1..7, 10..13, 15..36, 70..73} all set ->
  // SetMissionSwitch(19,1) @0x92a48 (RoP3's mission-15-on-open parallel).
  assert.equal(guestW32(0x92ee8), 0xe3a01013, 'tail @0x92ee8 mov r1,#0x13 (19)');
  assert.equal(guestW32(0x92eec), 0xe3a02001, 'tail @0x92eec mov r2,#1');
  assert.equal(guestBranchTarget(0x92ef4), 0x92a48, 'tail @0x92ef4 -> SetMissionSwitch');
});

test('rop4 minimap: the ONLY bank writer is Init stamping the current room on open', () => {
  // MiniMap::Init @0xb47b8 passes gd ([r5,#0x90]) to SetMiniMapSwitch.
  // Whole-binary BL sweep (see notes): no script opcode calls @0x92dfc and
  // no draw method calls @0x90f60 — the bank is stamp-on-open plus the
  // all-complete check, never a draw input.
  assert.equal(guestW32(0xb4800), 0xe5950090, 'init @0xb4800 ldr r0,[r5,#0x90] (gd)');
  assert.equal(guestBlTarget(0xb4804), 0x92dfc, 'init @0xb4804 -> SetMiniMapSwitch');
});

test('rop4 minimap: the port models the draw index (gd+0x187E) AND the visit bank (gd+0x16AE)', () => {
  // PostRender reads s8 gd+0x187E twice (@0xb4468/@0xb44f0) to index map art;
  // that cell is op113's saveByte4 — banked STATE (state4.js/vm-rop4.js).
  // [rop4-parity-saves] The gd+0x16AE visit bank IS banked now: `miniMapBytes4`, the Common record's +0x5d
  // lane (`FS_SaveCommonDGameData @0x8e26c`: `memcpy rec+0x5d <- gd+0x16ae len 0xa @0x8e338`), written by
  // `SetMiniMapSwitch @0x92dfc` (src/game/rop4/common4.js `setMiniMapSwitch4`, the mission-19 award).
  const s = extendRoP4State({});
  assert.equal(s.saveByte4, 0, 'saveByte4 (gd+0x187E) banked, default 0');
  assert.deepEqual(s.menuFlags4, [0, 0, 0], 'menu flags (gd+0x1878..7a) banked');
  assert.ok(Array.isArray(s.opaqueCommonBytes), 'opaqueCommonBytes lane exists');
  const minimapKeys = Object.keys(s).filter((k) => /minimap/i.test(k));
  assert.deepEqual(minimapKeys, ['miniMapBytes4'], 'the RoP4 minimap visit bank is modelled');
  assert.equal(s.miniMapBytes4.length, 10, 'gd+0x16AE, 10 bytes');
});

/* ---------------- scene-11 rows: comp identities ---------------- */

test('rop4 minimap: scene-11 blob rows pin comp 12 as 00_c_close', () => {
  const { rec, bytes } = readRaw('df1882_0');
  assert.equal(rec.size, 19718, 'df1882_0 size');
  const fix = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  assert.equal(fix.format, 'roomofprey4-minimap-scene11-v1', 'owned fixture format');
  assert.equal(fix.sceneName, '11_GITA_MINIMAP', 'owned fixture scene');
  assert.equal(fix.comps.length, 14, 'scene 11 ships 14 comps');
  // Re-walk the raw record with the committed UIData shape (controls test)
  // and require the owned fixture to match byte-for-byte of meaning.
  const raw = Buffer.from(bytes);
  let off = 0;
  const u8 = () => raw[off++];
  const s16 = () => { const v = raw[off] | (raw[off + 1] << 8); off += 2; return v & 0x8000 ? v - 0x10000 : v; };
  off += 1 + u8() + 2; // name + groupCount
  assert.equal(off, 0x11, 'sceneCount at file+0x11');
  const scenes = u8();
  assert.equal(scenes, 27, '27 scenes');
  const labels = [];
  let comp12 = null;
  for (let s = 0; s < scenes; s += 1) {
    const sl = u8();
    const sname = Buffer.from(raw.slice(off, off + sl)).toString();
    off += sl;
    u8();
    const cc = u8();
    for (let c = 0; c < cc; c += 1) {
      const at = off;
      const cl = u8();
      const label = Buffer.from(raw.slice(off, off + cl)).toString().replace(/\0$/, '');
      off += cl;
      const x = s16();
      const y = s16();
      const wp = u8();
      const hp = u8();
      const art = u8();
      u8();
      const nf = u8();
      const frames = [];
      for (let i = 0; i < nf; i += 1) frames.push({ dx: s16(), dy: s16(), w: s16(), h: s16() });
      const nsub = u8();
      off += nsub * 0x56;
      if (s === 11) {
        labels.push(label);
        const fx = fix.comps[c];
        assert.equal(fx.label, label, `scene-11 comp ${c} label`);
        assert.equal(fx.art, art, `scene-11 comp ${c} wire art`);
        assert.equal(fx.at, `0x${at.toString(16)}`, `scene-11 comp ${c} wire offset`);
        if (c === 12) comp12 = { x, y, wp, hp, art, frames };
      }
    }
  }
  assert.deepEqual(
    labels,
    ['01_m_bg', '01_m_hand', '01_m_chang', '01_m_inven', '01_m_collect', '01_m_time',
      '01_m_map', '01_m_menu', '06_map_bg', '06_map_line', '06_map_chain', '06_map_floor',
      '00_c_close', '03_i_btn_back'],
    'scene-11 labels in comp order',
  );
  // Close rect by the committed rule (controls.js LAYOUT_STRUCT_ROP4):
  // X = 118 + (-8) + 50*400/100 = 310, Y = -117 + (-3) + 50*240/100 = 0.
  assert.deepEqual(comp12.frames, [{ dx: -8, dy: -3, w: 28, h: 30 }], 'comp-12 state-0 frame');
  assert.deepEqual(
    { x: comp12.x + comp12.frames[0].dx + (comp12.wp * 400) / 100,
      y: comp12.y + comp12.frames[0].dy + (comp12.hp * 240) / 100,
      w: 28, h: 30 },
    { x: 310, y: 0, w: 28, h: 30 },
    'comp-12 runtime rect (310,0,28,30)',
  );
  assert.equal(comp12.art, 2, 'comp-12 wire art 2 (shared close chrome)');
  assert.equal(off, raw.length, 'blob walk exact EOF');
});

/* ---------------- chrome: what is staged, what is not ---------------- */

test('rop4 minimap: submenu/close chrome is staged (shared), map chrome is not', () => {
  // Census tallies re-read, not trusted: a move here fails loudly.
  assert.equal(stagedManifest.coverage.total, '2881/2881', 'census total');
  // MOVED by the CG staging: eight containers / 32 children landed for assets
  // op20/21/25 show in reachable play, then the four draw arms, then the
  // argrole-23 live gaps. A move back toward the old numbers means
  // that staging was reverted and the CG effects paint nothing again.
  // +23 records / +106 children: the argrole-23 event sprites (LoadEvtSpr
  // @0x81100 img 1491+t0, draw fn @0x811ac) — proven live gaps whose native
  // draw arms reach them in play while the port painted none.
  assert.equal(stagedManifest.coverage.servedRecords, 540, 'served records 540 (was 537; +3 cursor trio df1876..df1878; before that 536/528/525/502/498/490)');
  assert.equal(stagedManifest.coverage.servedChildren, 1407, 'served children 1407 (was 1388; +19 cursor children)');
  assert.equal(stagedManifest.coverage.unreferenced.length, 370, 'unreferenced records 370 (was 373; cursor trio left the list)');
  assert.equal(uiDoc.assets.length, 51, 'UI group records (was 48; +3 cursor trio)');
  const ui = new Set(uiDoc.assets);
  // Scene-11 comps 0..7 (wire 8, 9..15) + comp 12 (wire 2): staged through
  // the SHARED submenu/close surfaces (controls-wire/inventory/menu-frame).
  for (const a of ['df1893_0', 'df1895_0', 'df1890_0', 'df1886_0']) {
    assert.ok(ui.has(a), `${a} served by the UI group`);
    assert.ok(fs.existsSync(path.join(IMG, `${a}.json`)), `${a} staged file on disk`);
  }
  // Map pictures (LoadGbm 0x88c+b-1, fixed 0x88c+7=0x893=2195): MOVED FORWARD
  // by the minimap build — the (2,15) frame is now BUILT, so the seven 178x116
  // pictures + the 24x18 marker are STAGED in the UI group (df2188_0..df2195_0
  // with staged files and a `minimap` surface row in ui.json). A move BACK to
  // "unserved" means the minimap staging was reverted and the frame paints no
  // map/marker again.
  const unref = new Set(stagedManifest.coverage.unreferenced);
  for (const name of ['df2188_0', 'df2189_0', 'df2194_0', 'df2195_0']) {
    assert.ok(!unref.has(name), `${name} is no longer unreferenced (staged for the built frame)`);
    assert.ok(ui.has(name), `${name} served by the UI group`);
    assert.ok(fs.existsSync(path.join(IMG, `${name}.json`)), `${name} has a staged file`);
  }
  // Wire arts 91/93/92/94 (06_map_bg/line/chain/floor) + 54 (btn_back):
  // no ui.json surface cites them (UI-auto binds only wires
  // 1..15/19..23/50/51/87/108..169 per rop4-stage.mjs).
  const cited = new Set();
  for (const s of uiDoc.surfaces) for (const id of s.ids || []) cited.add(String(id));
  for (const w of ['91', '92', '93', '94', '54']) {
    assert.ok(!cited.has(w), `wire ${w} cited by no staged surface`);
  }
});

test('rop4 minimap: LoadMiniMapImg pulls GrpMgr ids 0x88c+b-1 and 0x88c+7, both blob-decodable', () => {
  // LoadMiniMapImg @0xb41d8: r0 = idx + 0x880 + 0xc = idx + 0x88c, then
  // GrpMgr::LoadGbm. Init calls it with (frame+0x84 byte - 1) and with 7.
  assert.equal(guestW32(0xb41d8), 0xe2810d22, 'loader @0xb41d8 add r0,r1,#0x880');
  assert.equal(guestW32(0xb41dc), 0xe280000c, 'loader @0xb41dc add #0xc');
  assert.equal(guestBranchTarget(0xb41e0), 0x9ead8, 'loader @0xb41e0 -> GrpMgr::LoadGbm');
  assert.equal(guestBlTarget(0xb48f0), 0xb41d8, 'init @0xb48f0 loads (byte-1)');
  assert.equal(guestW32(0xb48fc), 0xe3a01007, 'init @0xb48fc mov r1,#7');
  assert.equal(guestBlTarget(0xb4900), 0xb41d8, 'init @0xb4900 loads image 7 -> id 2195');
  // Numbers only, never pixels: the strip decodes through the committed
  // decoder with the census dims (seven 178x116 map pictures + 24x18 fixed).
  const pictures = ['df2188_0', 'df2189_0', 'df2194_0'];
  for (const name of pictures) {
    const { rec, bytes } = readRaw(name);
    assert.equal(bytes.length, rec.size, `${name} size`);
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} is a GBM image`);
    assert.equal(k.w, 178, `${name} width`);
    assert.equal(k.h, 116, `${name} height`);
  }
  const fixed = readRaw('df2195_0');
  assert.equal(fixed.bytes.length, fixed.rec.size, 'df2195_0 size');
  const kf = decodeChild(fixed.bytes, { name: 'df2195_0:raw' });
  assert.equal(kf.w, 24, 'df2195_0 width');
  assert.equal(kf.h, 18, 'df2195_0 height');
  // Distinct hashes: sampled pictures differ, not one repeated asset.
  const hashes = new Set(pictures.map((name) => byName.get(name).hash));
  assert.equal(hashes.size, pictures.length, 'sampled picture hashes distinct');
});
