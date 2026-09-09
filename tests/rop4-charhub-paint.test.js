/** RoP4 CharMenu HUB (2,4) paint plan — tests/rop4-charhub-paint.test.js.
 *
 *  Pins `src/render/rop4/charhub.js` against the NATIVE words (pitch, bank,
 *  name id, 9-loop), the committed blob (scene 4 `4_COLLEC_PRO01` cells,
 *  re-decoded byte-exact from `.analysis/rop4/analysis/records/0980-e7806031.bin`),
 *  the REAL served staging census (`public/assets4/images`), and the live
 *  halves at TWO display sizes (never a baked device value). A blank canvas
 *  scores 0 painted pixels: every unstaged record fails closed BY NAME and
 *  the composite refuses before touching the target.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_CHARHUB_NATIVE, ROP4_CHARHUB_SLOTS_ROP4, ROP4_CHARHUB_BUTTONS_ROP4,
  ROP4_CHARHUB_LOCKED_ART_ROP4, planRoP4CharHub, compositeRoP4CharHub,
  roP4CharSlotPermitted, roP4CharEnableCount, roP4CharPortraitRecord,
} from '../src/render/rop4/charhub.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';
import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P4BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const u32 = (va) => P4BIN.readUInt32LE(va);

/** Wire walk of df1882_0 per uiscene.md §2 (mirrors UIData::load @0xcee3c). */
function walkUiscene() {
  const buf = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(buf.length, UISCENE_BLOB_ROP4.recordSize, 'blob size matches the committed record');
  let p = 0;
  const u8 = () => buf[p++];
  const s16 = () => { const v = buf.readInt16LE(p); p += 2; return v; };
  const str = () => { const n = u8(); const s = buf.toString('utf8', p, p + n); p += n; return s; };
  str();
  p += 2; // groupCount (0)
  const sceneCount = u8();
  assert.equal(sceneCount, 27, 'sceneCount 27 @0xcee98');
  const scenes = [];
  for (let si = 0; si < sceneCount; si += 1) {
    const sname = str();
    const flag = u8();
    const compCount = u8();
    const comps = [];
    for (let ci = 0; ci < compCount; ci += 1) {
      const at = p;
      const label = str();
      const x = s16();
      const y = s16();
      const wp = u8();
      const hp = u8();
      const art = u8();
      const act = u8();
      const fc = u8();
      const frames = [];
      for (let f = 0; f < fc; f += 1) frames.push({ dx: s16(), dy: s16(), w: s16(), h: s16() });
      assert.equal(u8(), 0, 'no sub records in this blob');
      comps.push({ at, label: label.replace(/\0/g, ''), x, y, wp, hp, art, act, frames });
    }
    scenes.push({ sname: sname.replace(/\0/g, ''), flag, comps });
  }
  assert.equal(p, buf.length, 'exact-EOF walk');
  return scenes;
}

test('charhub paint: native words — pitch 0x48 (both sites), name 0x85A, bank 0x1848, 9-loop, live W', () => {
  assert.equal(u32(0x50b2c), 0xe3a01048, 'portrait pitch #0x48 @0x50b2c');
  assert.equal(u32(0x502a0), 0xe3a02048, 'slot pitch #0x48 @0x502a0');
  assert.equal(u32(0x50564), 0xe3550009, '9 slot comps @0x50564');
  assert.equal(u32(0x50218), 0xe3a02d61, 'mov r2,#0x1840 @0x50218');
  assert.equal(u32(0x5021c), 0xe2822008, 'gd+0x1848 char-slot bank @0x5021c');
  assert.equal(u32(0x5024c), 0xe2800e85, 'name base #0x850 @0x5024c');
  assert.equal(u32(0x50250), 0xe280000a, '+0xa -> 0x85A+code @0x50250');
  assert.equal(u32(0x50b3c), 0xe595e020, 'live draw W [r5,#0x20] @0x50b3c (DEVICE-DERIVED)');
  assert.equal(ROP4_CHARHUB_NATIVE.pitch, 0x48);
  assert.equal(ROP4_CHARHUB_NATIVE.bankOffset, 0x1848);
  assert.equal(ROP4_CHARHUB_NATIVE.nameArtBase, 0x85A);
  assert.equal(ROP4_CHARHUB_NATIVE.slotCount, 9);
  assert.equal(ROP4_CHARHUB_NATIVE.enableReader, 0x9027c, 'GetCountEnableChar(gd,1) @0x9027c is the ONLY count reader');
  assert.equal(roP4CharPortraitRecord(0), 'df2138_0', '0x85A + 0 = 2138');
  assert.equal(roP4CharPortraitRecord(8), 'df2146_0', '0x85A + 8 = 2146');
  assert.throws(() => roP4CharPortraitRecord(9), /outside 0\.\.8/, '9 codes max (cmp #9 @0x50564)');
});

test('charhub paint: 9 cell x positions = live W/2 + (i-4)*0x48 at TWO display sizes (never baked)', () => {
  const bank = [1, 1, 1, 1, 1, 1, 1, 1, 1];
  const codes = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const a = planRoP4CharHub({ display: { w: 400, h: 240 }, bank, charCodes: codes });
  assert.deepEqual(a.cells.map((c) => c.x), [-88, -16, 56, 128, 200, 272, 344, 416, 488],
    'centred band: (400>>1) + (i-4)*72 -> middle cell exactly on live W/2=200');
  const b = planRoP4CharHub({ display: { w: 360, h: 224 }, bank, charCodes: codes });
  assert.deepEqual(b.cells.map((c) => c.x), [-108, -36, 36, 108, 180, 252, 324, 396, 468],
    'same plan at a different LIVE width: every x shifts by (400>>1)-(360>>1) = 20');
  a.cells.forEach((c, i) => assert.equal(c.x - b.cells[i].x, 20, `cell ${i} shifts with live W/2 only`));
  assert.deepEqual(b.cells.map((c) => c.y), [-4, 10, 24, 38, 52, 65, 81, 94, 107],
    'row anchors live-scale too (y_i = anchor + 50*H/100, uiscene.md §3 integer form)');
  a.cells.forEach((c, i) => assert.equal(c.comp, 0xe + i, 'comps 0xe..0x16'));
  assert.throws(() => planRoP4CharHub({ display: { w: 0, h: 240 }, bank }), /never bake/, 'a zero/absent live size fails closed');
  assert.throws(() => planRoP4CharHub({ display: {}, bank }), /no live view size/);
});

test('charhub paint: permitted vs locked is the gd+0x1848 READER — nothing else', () => {
  const bank = [1, 1, 0, 1, 1, 0, 0, 0, 1];
  const codes = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const plan = planRoP4CharHub({ display: { w: 400, h: 240 }, bank, charCodes: codes });
  assert.deepEqual(plan.cells.map((c) => c.permitted), [true, true, false, true, true, false, false, false, true]);
  assert.deepEqual(plan.cells.map((c) => c.draw), ['portrait', 'portrait', 'locked', 'portrait', 'portrait', 'locked', 'locked', 'locked', 'portrait']);
  assert.deepEqual(plan.cells.filter((c) => c.draw === 'portrait').map((c) => c.record),
    ['df2138_0', 'df2139_0', 'df2141_0', 'df2142_0', 'df2146_0'], 'portrait record = 0x85A+code per permitted slot');
  for (const c of plan.cells.filter((x) => x.draw === 'locked')) {
    assert.equal(c.art, ROP4_CHARHUB_LOCKED_ART_ROP4.name, 'locked cells fail closed by NAMED unknown (no placeholder sprite)');
    assert.match(c.art, /UNKNOWN: hub locked-cell art record/);
  }
  assert.equal(roP4CharSlotPermitted(bank, 0), true);
  assert.equal(roP4CharSlotPermitted(bank, 2), false);
  assert.equal(roP4CharEnableCount(bank), 5, 'GetCountEnableChar fold: 5 permitted of 9');
  assert.throws(() => roP4CharSlotPermitted([1, 2, 3], 0), /gd\+0x1848/, 'bank must be the full 9-byte array');
  // A permitted slot with no host code fails closed too — never an invented roster row.
  const hole = planRoP4CharHub({ display: { w: 400, h: 240 }, bank: [1, 1, 1, 1, 1, 1, 1, 1, 1], charCodes: [0, 1] });
  assert.equal(hole.cells[2].draw, 'empty-slot');
  assert.ok(hole.failClosed.some((f) => /UNKNOWN: empty\/unhosted slot code/.test(f)));
});

test('charhub paint: buttons 2..7 + slot anchors are byte-equal to the re-decoded blob; rects live-scaled', () => {
  const scenes = walkUiscene();
  const s4 = scenes[4];
  assert.equal(s4.sname, '4_COLLEC_PRO01');
  assert.equal(s4.comps.length, 35);
  for (const slot of ROP4_CHARHUB_SLOTS_ROP4) {
    const c = s4.comps[slot.comp];
    assert.equal(c.at, slot.blobAt, `prolist comp 0x${slot.comp.toString(16)} blob offset`);
    assert.equal(c.label, slot.label);
    assert.equal(c.x, slot.x);
    assert.equal(c.y, slot.y);
    assert.equal(c.art, slot.art);
    assert.deepEqual(c.frames, [], 'prolist cells are FRAMELESS (display rows, never hittable)');
  }
  for (const btn of ROP4_CHARHUB_BUTTONS_ROP4) {
    const c = s4.comps[btn.comp];
    assert.equal(c.at, btn.blobAt, `button comp ${btn.comp} blob offset`);
    assert.equal(c.label, btn.label);
    assert.equal(c.art, btn.art);
    assert.deepEqual(c.frames, btn.frame ? [btn.frame] : [], `button comp ${btn.comp} state cells`);
  }
  const plan = planRoP4CharHub({ display: { w: 400, h: 240 }, bank: [1, 1, 1, 1, 1, 1, 1, 1, 1], charCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
  assert.deepEqual(plan.buttons.map((b) => b.comp), [2, 3, 4, 5, 6, 7]);
  assert.deepEqual({ ...plan.buttons.find((b) => b.comp === 4).rect }, { x: 43, y: 56, w: 44, h: 28 });
  assert.deepEqual({ ...plan.buttons.find((b) => b.comp === 5).rect }, { x: 43, y: 90, w: 43, h: 25 });
  assert.deepEqual({ ...plan.buttons.find((b) => b.comp === 6).rect }, { x: 43, y: 125, w: 43, h: 26 });
  assert.deepEqual({ ...plan.buttons.find((b) => b.comp === 7).rect }, { x: 44, y: 162, w: 43, h: 25 });
  assert.equal(plan.buttons.find((b) => b.comp === 2).rect, null, 'pro1bg frameless: no rect');
  assert.equal(plan.buttons.find((b) => b.comp === 3).rect, null, 'chain frameless: no rect');
  const other = planRoP4CharHub({ display: { w: 360, h: 224 }, bank: [1, 1, 1, 1, 1, 1, 1, 1, 1], charCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8] });
  assert.deepEqual({ ...other.buttons.find((b) => b.comp === 4).rect }, { x: 23, y: 48, w: 44, h: 28 },
    'button geometry re-scales from the live halves (x: -160+180+3, y: -65+112+1), never baked at 400x240');
});

test('charhub paint: hub art is UNSTAGED in the real served census — the plan fails closed by name', () => {
  const served = new Set(fs.readdirSync(path.join(ROOT, 'public', 'assets4', 'images')));
  for (const id of [2138, 2139, 2140, 2141, 2142, 2143, 2144, 2145, 2146]) {
    assert.ok(!served.has(`df${id}_0.json`), `portrait gbm df${id}_0 (0x85A band) must be unstaged today (staging spec charhub-build.md §4)`);
  }
  const plan = planRoP4CharHub({
    display: { w: 400, h: 240 },
    bank: [1, 1, 0, 1, 1, 0, 0, 0, 1],
    charCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    stagedArt: [...served],
  });
  assert.ok(plan.failClosed.some((f) => /UNSTAGED: df2138_0 \(LoadGbm 0x85A\+0 @0x5024c\/@0x50250\)/.test(f)),
    `a permitted cell names the exact unstaged record it would paint: ${plan.failClosed[0]}`);
  assert.ok(plan.failClosed.some((f) => /UNSTAGED: hub chrome comp 5 \(04_c_m_key\)/.test(f)), 'hub chrome fails closed by name too');
  assert.ok(plan.failClosed.some((f) => f === ROP4_CHARHUB_LOCKED_ART_ROP4.name), 'locked art named');
  for (const c of plan.cells.filter((x) => x.draw === 'portrait')) {
    assert.equal(c.staged, false);
    assert.equal(c.composite, false);
  }
});

test('charhub paint: composite refuses unstaged art before touching the target — a blank canvas scores 0', () => {
  const target = { data: new Uint8ClampedArray(400 * 240 * 4), width: 400, height: 240 };
  const plan = planRoP4CharHub({
    display: { w: 400, h: 240 },
    bank: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    charCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  });
  assert.throws(() => compositeRoP4CharHub(plan, target), /rop4 charhub: composite .* UNSTAGED: df2138_0/,
    'fails closed BY NAME (the first unstaged record), not by silence');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 0, 'blank canvas scores 0 — no invented pixels, no partial blit');
  // The gate is NAME-based: with every cited record staged, the same plan
  // composites (and a locked cell still closes the door by name).
  const all9 = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((c) => `df${2138 + c}_0`);
  const chrome = [35, 34, 30, 31, 32, 33];
  const stagedPlan = planRoP4CharHub({
    display: { w: 400, h: 240 }, bank: [1, 1, 1, 1, 1, 1, 1, 1, 1],
    charCodes: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    stagedArt: [...all9, ...chrome],
  });
  assert.deepEqual(stagedPlan.failClosed.filter((f) => /^UNSTAGED: df213[89]|df214/.test(f)), [], 'fully staged -> no portrait fail-closes');
  const receipt = compositeRoP4CharHub(stagedPlan, target);
  assert.equal(receipt.painted, 0, 'the gate returns a zero-paint receipt: blit bytes are the host path, never this module');
  assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 0, 'blank canvas still scores 0');
});
