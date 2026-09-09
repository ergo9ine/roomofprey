/** Pack-4 COSTUME page (2,17) CostumePageList — paint + touch wired to the native.
 *
 *  Ground: tests/rop4-profile-costume-faithful.test.js (18) +
 *  .analysis/rop4/spec-content/profile-costume.md; all addresses
 *  libroomofprey4.arm32 (VA == file offset). The have bank is gd+0x1802
 *  (1-bit LSB-first, charIdx*30+setIdx*6+partIdx, 35 B record); the equip
 *  bank is gd+0x2c (36 plain u8 bytes, 9x4). Every synthetic bank is built
 *  through the costume4.js writers, never hand-baked. Rows ride the served
 *  content.json costumes[] (CSV 12, 54 = 9x6); all art fails closed by
 *  name. No image opened. READ-ONLY audit of the native side; no git commit.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import {
  buildRoP4CostumePage,
  paintRoP4CostumePage,
  hitRoP4Costume,
  COSTUME_SCENE18_BLOBS,
  ROP4_COSTUME_FRAME,
  ROP4_COSTUME_SET06,
} from '../src/render/rop4/costume.js';
import {
  makeRoP4CostumeBanks,
  getRoP4CostumePart,
  setRoP4CostumePart,
  getRoP4HaveCostume,
  setRoP4HaveCostume,
  equipRoP4CostumeSet,
  roP4CostumeSetsMission6,
  roP4CostumeSlotParts,
  roP4CostumeSlotOwned,
  ROP4_COSTUME_EQUIP_BYTES,
  ROP4_COSTUME_HAVE_BYTES,
  ROP4_COSTUME_MISSION_ID,
} from '../src/game/rop4/costume4.js';
import { createRoP4CostumeController, ROP4_COSTUME_SFX } from '../src/ui/rop4/costume.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const TABLES = { costumes: CONTENT.costumes };

/** A putImageData-backed 2D context over a real RGBA buffer (no DOM). */
function fakeCtx(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  return {
    width: w, height: h, data,
    createImageData(cw, ch) { return { width: cw, height: ch, data: new Uint8ClampedArray(cw * ch * 4) }; },
    putImageData(img, x, y) {
      for (let r = 0; r < img.height; r += 1) {
        for (let c = 0; c < img.width; c += 1) {
          const dx = x + c; const dy = y + r;
          if (dx < 0 || dy < 0 || dx >= w || dy >= h) continue;
          const si = (r * img.width + c) * 4; const di = (dy * w + dx) * 4;
          data[di] = img.data[si]; data[di + 1] = img.data[si + 1];
          data[di + 2] = img.data[si + 2]; data[di + 3] = img.data[si + 3];
        }
      }
    },
  };
}

/** Synthetic banks through the port writers (char 0 owns all of set 0 + part of set 1). */
function syntheticBanks() {
  const { equip, have } = makeRoP4CostumeBanks();
  for (let p = 0; p < 6; p += 1) setRoP4HaveCostume(have, 0, 0, p, 1);
  setRoP4HaveCostume(have, 0, 1, 0, 1);
  setRoP4HaveCostume(have, 0, 1, 1, 1);
  return { equip, have };
}

function planOf(over = {}) {
  const { equip, have } = syntheticBanks();
  return buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: have, equipBank: equip, tables: TABLES, ...over });
}

function controllerOf(over = {}) {
  const { equip, have } = syntheticBanks();
  return createRoP4CostumeController({ haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES, ...over });
}

/* ---------------- 1. model: have-bit order + equip offsets ---------------- */

test('costume model: have bits LSB-first at charIdx*30+setIdx*6+partIdx; guards throw', () => {
  const { have } = makeRoP4CostumeBanks();
  assert.equal(ROP4_COSTUME_HAVE_BYTES, 35, 'native record width (mov r2,#0x23 @0x8d014/@0x8e77c)');
  setRoP4HaveCostume(have, 0, 0, 0, 1);
  assert.equal(have[0], 0x01, 'bit 0 -> byte 0 bit 0 (LSB-first @0x8fefc)');
  setRoP4HaveCostume(have, 0, 1, 2, 1);
  assert.equal(have[1], 0x01, 'bit 8 (0*30+1*6+2) -> byte 1 bit 0');
  setRoP4HaveCostume(have, 1, 0, 0, 1);
  assert.equal(have[3], 0x40, 'bit 30 (1*30) -> byte 3 bit 6');
  assert.equal(getRoP4HaveCostume(have, 0, 0, 0), 1);
  assert.equal(getRoP4HaveCostume(have, 0, 0, 1), 0);
  setRoP4HaveCostume(have, 0, 0, 0, 0);
  assert.equal(have[0], 0x00, 'clear path masks the bit out');
  assert.throws(() => getRoP4HaveCostume(have, 0, 5, 0), /have-tracked sets/);
  assert.throws(() => getRoP4HaveCostume(have, 0, 0, 6), /6 part slots/);
  assert.throws(() => getRoP4HaveCostume(have, 9, 0, 0), /charIdx/);
  assert.throws(() => setRoP4HaveCostume(have, 0, 0, 0, 2), /1-bit/);
  assert.throws(() => getRoP4HaveCostume(new Array(34).fill(0), 0, 0, 0), /35-byte/);
});

test('costume model: equip u8 at gd+0x2c+charIdx*4+part; 36 B exact', () => {
  const { equip } = makeRoP4CostumeBanks();
  assert.equal(ROP4_COSTUME_EQUIP_BYTES, 36);
  assert.equal(equip.length, 36);
  assert.ok(equip.every((v) => v === 0), 'fresh banks are the FS_InitCostumeData @0x8ce88 zero shape');
  setRoP4CostumePart(equip, 2, 3, 7);
  assert.equal(equip[2 * 4 + 3], 7, 'charIdx*4+part (@0x91020: add r1,r0,r1,lsl#2; add r2,r1,r2)');
  assert.equal(getRoP4CostumePart(equip, 2, 3), 7);
  assert.throws(() => setRoP4CostumePart(equip, 0, 4, 1), /0..3/);
  assert.throws(() => setRoP4CostumePart(equip, 0, 0, 256), /u8/);
  assert.throws(() => getRoP4CostumePart(new Array(35).fill(0), 0, 0), /36-byte/);
});

test('costume model: mission-6 iff any written part != 0 (the @0x5d1a8/@0x5d1b4 predicate)', () => {
  assert.equal(ROP4_COSTUME_MISSION_ID, 6);
  assert.equal(roP4CostumeSetsMission6([0, 0, 0, 0]), false, 'all-default main path @0x5d260-@0x5d2a8 skips mission 6');
  assert.equal(roP4CostumeSetsMission6([1, 0, 0, 0]), true);
  assert.equal(roP4CostumeSetsMission6([0, 0, 0, 5]), true);
  assert.deepEqual(roP4CostumeSlotParts(0), [0, 0, 0, 0], 'slot 0 zeros DECODED (default arm @0x5d814-@0x5d81c)');
  assert.deepEqual(roP4CostumeSlotParts(3), [3, 3, 3, 3], 'uniform-slot FOLD (value protocol undecoded)');
  const { equip } = makeRoP4CostumeBanks();
  const r1 = equipRoP4CostumeSet(equip, 1, [2, 2, 2, 2]);
  assert.equal(r1.mission6, true);
  assert.deepEqual(equip.slice(4, 8), [2, 2, 2, 2], 'char 1 writes at offset 4..7');
  const r2 = equipRoP4CostumeSet(equip, 1, [0, 0, 0, 0]);
  assert.equal(r2.mission6, false, 'no bank comparison (native performs none) — pure function of the written parts');
});

/* ---------------- 2. paint: rows follow the have bank ---------------- */

test('costume paint: rows show part-bits/owned/equipped from the banks + served set names', () => {
  const plan = planOf({ selected: 1 });
  assert.equal(plan.cls, 'CostumePageList');
  assert.equal(plan.uiScene, '18_COSTUME02');
  assert.deepEqual(plan.primary, [2, 17]);
  assert.equal(plan.frame, 17);
  assert.equal(plan.rows.length, 6);
  const [d, s1, s2] = [plan.rows[0], plan.rows[1], plan.rows[2]];
  assert.equal(d.slot, 0); assert.equal(d.comp, 13); assert.equal(d.partBits, null);
  assert.equal(d.owned, true, 'slot 0 owns no bits (definitionally owned)');
  assert.equal(d.setName, CONTENT.costumes.find((r) => r.char === 0 && r.slot === 0).setName);
  assert.equal(s1.slot, 1); assert.equal(s1.comp, 7); assert.equal(s1.setIdx, 0);
  assert.deepEqual(s1.partBits, [1, 1, 1, 1, 1, 1], 'exact have-bits from the bank (READER)');
  assert.equal(s1.owned, true, 'all-6 rollup fold');
  assert.equal(s1.selected, true);
  assert.equal(s2.partBits.slice(0, 2).join(','), '1,1');
  assert.equal(s2.owned, false, 'partial bits -> not owned (all-6 fold)');
  assert.deepEqual(s1.parts, [1, 1, 1, 1]);
  assert.equal(s1.equipped, false, 'fresh equip bank is all-default');
  assert.equal(d.equipped, true, 'slot 0 [0,0,0,0] matches the fresh bank');
  assert.match(s1.artFailClosed, /set01.*owned/);
  assert.match(s2.artFailClosed, /set02.*locked/);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.rows[1]), 'plans are frozen values');
});

test('costume paint: badges follow the bank in slot-major part-bit pairs; slot-0 badges lit', () => {
  const plan = planOf();
  assert.equal(plan.badges.length, 18);
  // slot 1 (setIdx 0): all bits set -> its 3 badges (idx 3,4,5) lit
  assert.deepEqual(plan.badges.slice(3, 6).map((b) => b.lit), [true, true, true]);
  // slot 2 (setIdx 1): bits 0,1 set -> pair 0 lit, pairs 1,2 dark
  assert.deepEqual(plan.badges.slice(6, 9).map((b) => b.lit), [true, false, false]);
  // slot 0: always lit (default definitionally owned)
  assert.deepEqual(plan.badges.slice(0, 3).map((b) => b.lit), [true, true, true]);
  assert.equal(plan.badges[0].slot, 0); assert.equal(plan.badges[3].slot, 1);
  assert.match(plan.badges[0].litFold, /layout fold/);
  assert.deepEqual([plan.badges[0].x, plan.badges[0].y], [-45 + 200, -68 + 120], 'badge anchor live');
});

/* ---------------- 3. geometry: live halves +200/+120 ---------------- */

test('costume geometry: 400x240 -> 800x480 shifts every 50/50 comp by (+200,+120); 0/0 comps stay', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  for (const ca of a.comps) {
    const cb = b.comps.find((c) => c.comp === ca.comp);
    const anchored = ca.anchored;
    assert.equal(cb.x - ca.x, anchored ? 200 : 0, `comp ${ca.comp} x shift`);
    assert.equal(cb.y - ca.y, anchored ? 120 : 0, `comp ${ca.comp} y shift`);
    if (ca.rect) {
      assert.equal(cb.rect.x - ca.rect.x, anchored ? 200 : 0, `comp ${ca.comp} rect x shift`);
      assert.equal(cb.rect.y - ca.rect.y, anchored ? 120 : 0, `comp ${ca.comp} rect y shift`);
      assert.equal(cb.rect.w, ca.rect.w, `comp ${ca.comp} w stable`);
      assert.equal(cb.rect.h, ca.rect.h, `comp ${ca.comp} h stable`);
    }
  }
  assert.deepEqual([a.equip.rect.x, a.equip.rect.y], [96 - 8 + 200, 51 - 6 + 120], 'equip comp-32 rect live');
  assert.throws(() => buildRoP4CostumePage({ charIndex: 0, haveBank: [], equipBank: [], tables: TABLES }), /live display/);
});

/* ---------------- 4. touch: select, equip write, mission-6 ---------------- */

test('costume touch: set select (SFX 1622) then equip writes the 36-B bank at the native offset + mission 6', () => {
  const sfx = []; const frames = []; const missions = [];
  const { equip, have } = syntheticBanks();
  const ctl = createRoP4CostumeController({
    haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES,
    sfx: (id) => sfx.push(id), changeFrame: (v, s) => frames.push([v, s]),
    missionSwitch: (id, v) => missions.push([id, v]),
  });
  const sel = ctl.tapSet(9);
  assert.equal(sel.action, 'costume-set');
  assert.equal(sel.setIdx, 2); assert.equal(sel.slot, 3);
  assert.equal(sel.sfx, 1622);
  assert.throws(() => ctl.tapSet(12), /not a select/, 'comp 12 is the (2,18) nav, never a select');
  const eq = ctl.tapEquip();
  assert.equal(eq.action, 'equip');
  assert.deepEqual(eq.parts, [3, 3, 3, 3]);
  assert.equal(eq.bankOffset, 0, 'gd+0x2c+charIdx*4+part (@0x91020)');
  assert.deepEqual(equip.slice(0, 4), [3, 3, 3, 3], 'the 36-B bank written in place');
  assert.deepEqual(eq.before, [0, 0, 0, 0]);
  assert.deepEqual(eq.after, [3, 3, 3, 3]);
  assert.equal(eq.mission6, true, 'non-default parts -> the @0x5d1a8/@0x5d1b4 gate paths set mission 6');
  assert.deepEqual(eq.missionEffect, { type: 'missionSwitch', id: 6, value: 1, via: 'CPL_ChangeCostume' });
  assert.deepEqual(missions, [[6, 1]], 'missionSwitch seam fires once');
  assert.deepEqual(eq.quicksaveArmed.changeFrame, [2, 13], '(2,13) ARMED as data (@0x5d290-@0x5d2a8 stores, no bl)');
  assert.deepEqual(frames, [], 'equip performs NO synchronous ChangeFrame');
  assert.equal(eq.sfx, 1618);
  assert.deepEqual(sfx, [1622, 1618]);
  // repaint follows the READER: the equipped markers flip
  const repaint = ctl.plan({ w: 400, h: 240 });
  assert.equal(repaint.rows[3].equipped, true);
  assert.equal(repaint.rows[0].equipped, false);
  assert.deepEqual(repaint.equippedParts, [3, 3, 3, 3]);
});

test('costume touch: default equip writes zeros and SKIPS mission 6; no selection refuses', () => {
  const missions = [];
  const { equip, have } = syntheticBanks();
  equip[0] = 2; equip[1] = 2; equip[2] = 2; equip[3] = 2;
  const ctl = createRoP4CostumeController({
    haveBank: have, equipBank: equip, charIndex: 0, tables: TABLES,
    missionSwitch: (id, v) => missions.push([id, v]),
  });
  const def = ctl.tapDefault();
  assert.equal(def.slot, 0); assert.equal(def.sfx, 1618);
  const eq = ctl.tapEquip();
  assert.deepEqual(eq.parts, [0, 0, 0, 0]);
  assert.deepEqual(equip.slice(0, 4), [0, 0, 0, 0]);
  assert.equal(eq.mission6, false, 'all-default main path @0x5d260-@0x5d2a8 never sets mission 6');
  assert.equal(eq.missionEffect, null);
  assert.deepEqual(missions, [], 'missionSwitch seam silent');
  const fresh = controllerOf();
  const refused = fresh.tapEquip();
  assert.equal(refused.action, 'equip-refused');
  assert.match(refused.note, /never writes unasked/);
  assert.equal(refused.sfx, null);
});

/* ---------------- 5. nav: set06/back/close pairs + SFX ---------------- */

test('costume touch: set06 -> (2,18) fail-closed, back (3,16), close (4,2) — SFX pinned per arm', () => {
  const sfx = []; const frames = [];
  const ctl = controllerOf({ sfx: (id) => sfx.push(id), changeFrame: (v, s) => frames.push([v, s]) });
  const s06 = ctl.tapSet06();
  assert.equal(s06.action, 'costume-set06');
  assert.deepEqual(s06.changeFrame, [2, 18]);
  assert.equal(s06.landing, 'placeholder');
  assert.match(s06.absentInPort, /frame \(2,18\) — no port module/);
  assert.equal(s06.sfx, 1622);
  assert.match(s06.via, /ChangeFrame\(2,18\) @0x5d7c8/);
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub], [3, 16]);
  assert.equal(back.screen, 'CostumePageBase');
  assert.equal(back.sfx, 1618);
  const close = ctl.tapClose();
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  assert.equal(close.screen, 'TopState');
  assert.equal(close.sfx, 1618);
  assert.deepEqual(frames, [[2, 18], [3, 16], [4, 2]]);
  assert.deepEqual(sfx, [1622, 1618, 1618]);
  assert.deepEqual(ROP4_COSTUME_SFX, { set: 1622, set06: 1622, default: 1618, equip: 1618, back: 1618, close: 1618 });
  assert.equal(ROP4_COSTUME_SET06.sub, 18);
});

test('costume touch: hit-test routes every kind through the live plan; armless comps noop', () => {
  const ctl = controllerOf();
  const plan = ctl.plan({ w: 400, h: 240 });
  const center = (r) => [r.x + Math.trunc(r.w / 2), r.y + Math.trunc(r.h / 2)];
  const [sx, sy] = center(plan.sets[0].rect);
  assert.equal(ctl.tap(sx, sy, { w: 400, h: 240 }).action, 'costume-set');
  const [gx, gy] = center(plan.set06.rect);
  assert.equal(ctl.tap(gx, gy, { w: 400, h: 240 }).action, 'costume-set06');
  const [dx, dy] = center(plan.defaultSel.rect);
  assert.equal(ctl.tap(dx, dy, { w: 400, h: 240 }).action, 'costume-default');
  const [ex, ey] = center(plan.equip.rect);
  assert.equal(ctl.tap(ex, ey, { w: 400, h: 240 }).action, 'equip', 'default selected -> equip writes zeros');
  const [bx, by] = center(plan.back.rect);
  const back = ctl.tap(bx, by, { w: 400, h: 240 });
  assert.deepEqual([back.verb, back.sub], [3, 16]);
  const [cx, cy] = center(plan.close.rect);
  const close = ctl.tap(cx, cy, { w: 400, h: 240 });
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  const tab = plan.comps.find((c) => c.comp === 4);
  const [ox, oy] = center(tab.rect);
  const noop = ctl.tap(ox, oy, { w: 400, h: 240 });
  assert.equal(noop.action, 'noop');
  assert.match(noop.via, /DEFAULT @0x5d5f0/);
  assert.equal(ctl.tap(-50, -50, { w: 400, h: 240 }).action, 'none');
});

/* ---------------- 6. paint: zero staged pixels; blank banks paint 0 ---------------- */

test('costume paint: zero pixels, every surface named; blank banks lock rows and light slot-0 badges only', () => {
  const ctx = fakeCtx(400, 240);
  const plan = planOf({ selected: 2 });
  const receipt = paintRoP4CostumePage(ctx, plan);
  assert.equal(receipt.paintedPixels, 0, 'all scene-18 art UI-auto: nothing staged');
  assert.equal(receipt.failClosedByCount, plan.comps.length + plan.chromeFailClosed.length);
  assert.equal(receipt.failClosedByCount, 41 + 8);
  assert.equal(ctx.data.every((v) => v === 0), true, 'canvas untouched (blank canvas 0)');
  assert.throws(() => paintRoP4CostumePage(null, plan), /2D context/);
  assert.throws(() => paintRoP4CostumePage(ctx, { kind: 'nope' }), /buildRoP4CostumePage plan/);

  const { equip, have } = makeRoP4CostumeBanks();
  const blank = buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: have, equipBank: equip, tables: TABLES });
  assert.ok(blank.rows.slice(1).every((r) => r.owned === false && r.partBits.every((b) => b === 0)));
  assert.equal(blank.rows[0].owned, true);
  assert.deepEqual(blank.badges.slice(0, 3).map((b) => b.lit), [true, true, true]);
  assert.ok(blank.badges.slice(3).every((b) => b.lit === false));
  const ctx2 = fakeCtx(400, 240);
  assert.equal(paintRoP4CostumePage(ctx2, blank).paintedPixels, 0);
  assert.equal(ctx2.data.every((v) => v === 0), true);
});

/* ---------------- 7. geometry provenance: re-walk the staged blob ---------------- */

test('scene-18 blob cells re-walked from record df1882_0 match the table the paint embeds (41 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(COSTUME_SCENE18_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 41);
  assert.deepEqual(COSTUME_SCENE18_BLOBS.range, [15937, 16915]);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('18_COSTUME02');
    for (let c = 0; c < compCount; c += 1) {
      const at = p;
      const cl = blob[p]; p += 1;
      const label = blob.toString('latin1', p, p + cl).replace(/\x00+$/, ''); p += cl;
      const x = blob.readInt16LE(p); const y = blob.readInt16LE(p + 2);
      const wp = blob[p + 4]; const hp = blob[p + 5]; const art = blob[p + 6];
      p += 8;
      const nf = blob[p]; p += 1;
      const frames = [];
      for (let f = 0; f < nf; f += 1) {
        frames.push({ dx: blob.readInt16LE(p + f * 8), dy: blob.readInt16LE(p + 2 + f * 8), w: blob.readInt16LE(p + 4 + f * 8), h: blob.readInt16LE(p + 6 + f * 8) });
      }
      p += nf * 8;
      const subs = blob[p]; p += 1; p += subs * 0x56;
      if (hit) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(seen.size, 41, 'all 41 scene-18 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (15937..16915)`);
    assert.equal(got.label, cell.label, `comp ${comp} label`);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 8. plan shape ---------------- */

test('plan carries native comp indices 0..40, art records, live positions, and the reader fields', () => {
  const plan = planOf({ charIndex: 3, selected: 4 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(41).keys()], 'every native comp index');
  assert.equal(plan.charIndex, 3);
  assert.equal(plan.selected, 4);
  assert.equal(plan.sets.length, 5, 'set buttons 7..11 only (comp 12 is the (2,18) nav)');
  assert.equal(plan.set06.comp, 12);
  assert.equal(plan.prerender.fill, 0xff000000, 'opaque black');
  assert.equal(plan.chromeFailClosed.length, 8);
  assert.throws(() => buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: [], equipBank: [], tables: TABLES }), /35-byte/);
  assert.throws(() => buildRoP4CostumePage({ w: 400, h: 240, charIndex: 0, haveBank: new Array(35).fill(0), equipBank: new Array(36).fill(0), tables: { costumes: [] } }), /54-row costumes catalog/);
});
