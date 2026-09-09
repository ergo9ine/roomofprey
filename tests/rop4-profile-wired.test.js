/** Pack-4 PROFILE page (2,5)/(5,4) ProfileBase — paint + touch wired to the native.
 *
 *  Ground: tests/rop4-profile-costume-faithful.test.js (18) +
 *  .analysis/rop4/spec-content/profile-costume.md; all addresses
 *  libroomofprey4.arm32 (VA == file offset). The bank is the persisted
 *  profileBytes4 lane (gd+0x2ce, 2-bit MSB-first, guard 0x59); every
 *  synthetic bank is built through setRoP4ProfileSwitch, never hand-baked.
 *  Text rides the served content.json profiles[]/rooms[] (CSV 4/9); art
 *  fails closed by name (records unstaged); the (2,6) detail paint REUSES
 *  buildRoP4KeywordDetail. No image opened. READ-ONLY audit of the native
 *  side; no git commit.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import {
  buildRoP4ProfilePage,
  paintRoP4ProfilePage,
  hitRoP4Profile,
  getRoP4ProfileSwitch,
  setRoP4ProfileSwitch,
  getRoP4CountEnableProfile,
  PROFILE_SCENE5_BLOBS,
  ROP4_PROFILE_FRAME,
  ROP4_PROFILE_ITEMS_PER_CHAR,
  ROP4_PROFILE_ID_MAX,
  ROP4_PROFILE_BANK_BYTES,
  ROP4_PROFILE_BAND_BASE,
  ROP4_PROFILE_ART_BASE,
} from '../src/render/rop4/profile.js';
import { createRoP4ProfileController, ROP4_PROFILE_SFX } from '../src/ui/rop4/profile.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const TABLES = { profiles: CONTENT.profiles, rooms: CONTENT.rooms };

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

/** Synthetic live gd+0x2ce bank through the port reader's own writer. */
function syntheticBank() {
  const bank = [];
  setRoP4ProfileSwitch(bank, 0, 1);
  setRoP4ProfileSwitch(bank, 3, 2);
  setRoP4ProfileSwitch(bank, 9, 1);
  setRoP4ProfileSwitch(bank, 10, 1);
  setRoP4ProfileSwitch(bank, 89, 3);
  return bank;
}

function planOf(over = {}) {
  return buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: syntheticBank(), tables: TABLES, ...over });
}

function controllerOf(over = {}) {
  return createRoP4ProfileController({ bank: syntheticBank(), charIndex: 0, tables: TABLES, ...over });
}

/* ---------------- 1. reader: 2-bit MSB-first over gd+0x2ce ---------------- */

test('profile reader: MSB-first fields (id&3==0 in bits 7:6), guard 0x59, 23 B span', () => {
  const bank = [];
  setRoP4ProfileSwitch(bank, 0, 1);
  assert.equal(bank[0], 0x40, 'id 0 value 1 -> bits 7:6 (MSB-first, @0x8fe70)');
  setRoP4ProfileSwitch(bank, 3, 2);
  assert.equal(bank[0], 0x42, 'id 3 value 2 -> bits 1:0');
  assert.equal(getRoP4ProfileSwitch(bank, 0), 1);
  assert.equal(getRoP4ProfileSwitch(bank, 1), 0, 'unset fields read 0 (fresh-run zero state)');
  assert.equal(getRoP4ProfileSwitch(bank, 3), 2);
  assert.equal(getRoP4ProfileSwitch([], 89), 0, 'id 89 (0x59) is the last addressable id');
  assert.throws(() => getRoP4ProfileSwitch(bank, 90), /guard @0x90984/);
  assert.throws(() => setRoP4ProfileSwitch(bank, 90, 1), /guard @0x90984/);
  assert.throws(() => setRoP4ProfileSwitch(bank, 0, 4), /2-bit field/);
  assert.throws(() => getRoP4ProfileSwitch(new Array(24).fill(0), 0), /0x17/);
  assert.equal(ROP4_PROFILE_ID_MAX, 0x59);
  assert.equal(ROP4_PROFILE_BANK_BYTES, 0x17);
});

/* ---------------- 2. count: GetCountEnableProfile per char ---------------- */

test('profile count: char0 {0,3,9} -> 3, char1 {10} -> 1, char2 -> 0 (membership iff != 0)', () => {
  const bank = syntheticBank();
  assert.deepEqual(getRoP4CountEnableProfile(bank, 0), { count: 3, ids: [0, 3, 9] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 1), { count: 1, ids: [10] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 2), { count: 0, ids: [] });
  assert.deepEqual(getRoP4CountEnableProfile(bank, 8).ids, [89], 'id 89 belongs to char 8 (8*10+9)');
  assert.throws(() => getRoP4CountEnableProfile(bank, 9), /CM_GetCharIndex/);
});

/* ---------------- 3. paint: locked/unlocked items + the count ---------------- */

test('profile paint: items follow the bank (locked/unlocked/fields) and carry the served text join', () => {
  const plan = planOf({ selected: 3 });
  assert.equal(plan.cls, 'ProfileBase');
  assert.equal(plan.uiScene, '5_COLLEC_PRO02');
  assert.deepEqual(plan.primary, [2, 5]);
  assert.equal(plan.frame, 5);
  assert.equal(plan.enabledCount, 3, '[this,#0x7d] mirror @0xc457c');
  assert.deepEqual(plan.enabledIds, [0, 3, 9]);
  assert.equal(plan.items.length, 10);
  const [i0, i1, i3, i9] = [plan.items[0], plan.items[1], plan.items[3], plan.items[9]];
  assert.equal(i0.profileId, 0); assert.equal(i0.field, 1); assert.equal(i0.unlocked, true);
  assert.equal(i1.profileId, 1); assert.equal(i1.field, 0); assert.equal(i1.unlocked, false);
  assert.equal(i3.field, 2); assert.equal(i3.unlocked, true, 'value 2 is unlocked (membership iff != 0)');
  assert.equal(i3.selected, true);
  assert.equal(i9.profileId, 9); assert.equal(i9.unlocked, true);
  assert.equal(i0.subject, CONTENT.profiles[0].subject, 'CSV-4 row+4 subject (@0xc3a50)');
  assert.equal(i0.roomName, CONTENT.rooms[CONTENT.profiles[0].roomIdx].name, 'CSV-9 roomIdx join (row*12+4 @0xc3a90)');
  assert.equal(i0.rowFailClosed, null);
  // ids 80..89 have no served row: char 8 item 9 fails closed by name, never invents
  const p8 = planOf({ charIndex: 8 });
  assert.equal(p8.items[9].profileId, 89);
  assert.equal(p8.items[9].subject, null);
  assert.match(p8.items[9].rowFailClosed, /CSV 4 row 89 past the served 80-row table/);
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.items[0]), 'plans are frozen values');
});

test('profile paint: detail texts at the live halves +55/+20/+40 with the decoded colors', () => {
  const plan = planOf({ selected: 0 });
  assert.deepEqual([plan.detailTexts.title.x, plan.detailTexts.title.y], [200 + 55, 120 + 20], 'W/2+55 @0xc436c, H/2+20 @0xc4364');
  assert.deepEqual([plan.detailTexts.room.x, plan.detailTexts.room.y], [200 + 55, 120 + 40], 'W/2+55 @0xc43a0, H/2+40 @0xc43a4');
  assert.deepEqual(plan.detailTexts.title.colors, { font: 0x00260b00, out: 0x00000000 });
  assert.deepEqual(plan.detailTexts.room.colors, { font: 0x004e5a64, out: 0x00222222 });
  assert.equal(plan.detailTexts.title.text, CONTENT.profiles[0].subject);
  assert.match(plan.detailTexts.title.formatFailClosed, /knlSprintk @0xdb988 format @0xc3a20/);
  const unselected = planOf();
  assert.equal(unselected.detailTexts.title.text, null, 'no selection -> no text (buffers unbuilt)');
  assert.equal(unselected.detail.gateOpen, false);
  assert.equal(plan.detail.gateOpen, true, 'selected item 0 unlocked -> the @0xc3e08 gate opens');
  assert.equal(planOf({ selected: 1 }).detail.gateOpen, false, 'selected item 1 locked -> gate shut');
});

test('profile paint: art records df(2138+c)/df(2147+c) anchored at comps 8/9, pixels fail closed', () => {
  const plan = planOf({ charIndex: 2 });
  assert.equal(plan.art.band.record, `df${ROP4_PROFILE_BAND_BASE + 2}_0`);
  assert.equal(plan.art.pic.record, `df${ROP4_PROFILE_ART_BASE + 2}_0`);
  assert.equal(plan.art.band.comp, 8); assert.equal(plan.art.pic.comp, 9);
  assert.deepEqual([plan.art.band.x, plan.art.band.y], [-105 + 200, -57 + 120], 'comp-8 anchor live');
  assert.deepEqual([plan.art.pic.x, plan.art.pic.y], [15 + 200, -120 + 120], 'comp-9 anchor live');
  assert.match(plan.art.band.pixelsFailClosed, /df2140_0/);
  assert.match(plan.art.pic.pixelsFailClosed, /df2149_0/);
  assert.match(plan.art.band.via, /LoadGbm\(0x85a\+charIdx\) @0xc40d8/);
  assert.match(plan.art.pic.via, /LoadGbm\(0x863\+charIdx\) @0xc40f8/);
});

/* ---------------- 4. geometry: live halves +200/+120 ---------------- */

test('profile geometry: 400x240 -> 800x480 shifts every 50/50 comp by (+200,+120); 0/0 comps stay', () => {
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
  assert.deepEqual([a.items[0].rect.x, a.items[0].rect.y], [-100 + 1 + 200, 27 + 1 + 120]);
  assert.throws(() => buildRoP4ProfilePage({ bank: [], charIndex: 0, tables: TABLES }), /live display/);
});

/* ---------------- 5. touch: select, detail via the keyword builder ---------------- */

test('profile touch: item tap selects (no bank write); comp 21 opens (2,6) via buildRoP4KeywordDetail', () => {
  const seen = [];
  const bank = syntheticBank();
  const bankBefore = JSON.stringify(bank);
  const ctl = createRoP4ProfileController({ bank, charIndex: 0, tables: TABLES, changeFrame: (v, s) => seen.push([v, s]) });
  const sel = ctl.tapItem(3);
  assert.equal(sel.action, 'profile-item');
  assert.equal(sel.comp, 14); assert.equal(sel.profileId, 3); assert.equal(sel.unlocked, true);
  assert.equal(sel.sfx, null); assert.equal(sel.markedWrite, false);
  assert.equal(JSON.stringify(bank), bankBefore, 'selection writes nothing to the bank');
  // second tap on the selected item re-selects — the native table has NO second-tap-opens arm
  const again = ctl.tapItem(3);
  assert.equal(again.action, 'profile-item', 'no invented push (the (2,6) arm lives only in comp 21 @0xc3de0)');
  const open = ctl.tapMore();
  assert.equal(open.action, 'collect-detail');
  assert.deepEqual(open.changeFrame, [2, 6]);
  assert.equal(open.item, 3); assert.equal(open.profileId, 3);
  assert.equal(open.sfx, null);
  assert.match(open.detailVia, /buildRoP4KeywordDetail \(REUSED/);
  assert.deepEqual(seen, [[2, 6]]);
  const detail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(detail.kind, 'rop4-keyword-detail', 'REUSED builder, not a duplicate');
  assert.equal(detail.id, 3);
  assert.equal(detail.texts.title.text, CONTENT.profiles[3].subject);
  assert.equal(detail.image.compActive, false, 'profiles carry no imgIdx -> comp 13 deactivates (the 0xff arm)');
  assert.equal(detail.total, ROP4_PROFILE_ITEMS_PER_CHAR);
});

test('profile touch: locked item and missing selection refuse the (2,6) push (the @0xc3e08 gate)', () => {
  const ctl = controllerOf();
  ctl.tapItem(1); // locked (field 0)
  const locked = ctl.tapMore();
  assert.equal(locked.action, 'detail-refused');
  assert.match(locked.via, /GetSwitchProfile @0x908d0 @0xc3e08 == 0/);
  assert.throws(() => ctl.detailPlan({ w: 400, h: 240 }), /locked/);
  const fresh = controllerOf();
  const none = fresh.tapMore();
  assert.equal(none.action, 'detail-refused');
  assert.match(none.note, /no selection/);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: [], tables: TABLES, selected: 10 }), /comps 11..20/);
});

/* ---------------- 6. nav/back/close: pairs + (no) SFX ---------------- */

test('profile touch: nav (5,7)/(5,8)/(5,9), back (3,4), close (4,2) — all SFX-free', () => {
  const seen = [];
  const ctl = controllerOf({ changeFrame: (v, s) => seen.push([v, s]) });
  const nav5 = ctl.tapNav(5);
  assert.deepEqual(nav5, { action: 'profile-nav', comp: 5, verb: 5, frame: 7, screen: 'Keyword', sfx: null, via: nav5.via });
  assert.match(nav5.via, /ChangeFrame\(5,7\) @0xc3c24/);
  assert.equal(ctl.tapNav(6).frame, 8);
  assert.equal(ctl.tapNav(7).frame, 9);
  assert.throws(() => ctl.tapNav(4), /outside nav 5..7/);
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub], [3, 4]);
  const close = ctl.tapClose();
  assert.deepEqual([close.verb, close.sub], [4, 2]);
  assert.deepEqual(seen, [[5, 7], [5, 8], [5, 9], [3, 4], [4, 2]], 'changeFrame seam order');
  assert.deepEqual(ROP4_PROFILE_SFX, {
    nav: null, item: null, detail: null, back: null, close: null,
    via: ROP4_PROFILE_SFX.via,
  });
  assert.match(ROP4_PROFILE_SFX.via, /extent sweep 0xc3800..0xc4a00/);
});

test('profile touch: hit-test routes every kind through the live plan; armless comps noop', () => {
  const ctl = controllerOf();
  const plan = ctl.plan({ w: 400, h: 240 });
  const center = (r) => [r.x + Math.trunc(r.w / 2), r.y + Math.trunc(r.h / 2)];
  const [ix, iy] = center(plan.items[2].rect);
  assert.equal(ctl.tap(ix, iy, { w: 400, h: 240 }).action, 'profile-item');
  const [nx, ny] = center(plan.nav[0].rect);
  assert.equal(ctl.tap(nx, ny, { w: 400, h: 240 }).frame, 7);
  const [dx, dy] = center(plan.detail.rect);
  ctl.tapItem(0);
  assert.equal(ctl.tap(dx, dy, { w: 400, h: 240 }).action, 'collect-detail');
  const [bx, by] = center(plan.back.rect);
  assert.deepEqual([ctl.tap(bx, by, { w: 400, h: 240 }).verb, ctl.tap(bx, by, { w: 400, h: 240 }).sub], [3, 4]);
  const [cx, cy] = center(plan.close.rect);
  assert.deepEqual([ctl.tap(cx, cy, { w: 400, h: 240 }).verb, ctl.tap(cx, cy, { w: 400, h: 240 }).sub], [4, 2]);
  const self = plan.comps.find((c) => c.comp === 4);
  const [ox, oy] = center(self.rect);
  const noop = ctl.tap(ox, oy, { w: 400, h: 240 });
  assert.equal(noop.action, 'noop');
  assert.match(noop.via, /DEFAULT @0xc3c18/);
  assert.equal(ctl.tap(-50, -50, { w: 400, h: 240 }).action, 'none');
});

/* ---------------- 7. paint: zero staged pixels; blank bank paints 0 ---------------- */

test('profile paint: zero pixels, every surface named; blank bank locks all items and counts 0', () => {
  const ctx = fakeCtx(400, 240);
  const plan = planOf({ selected: 0 });
  const receipt = paintRoP4ProfilePage(ctx, plan);
  assert.equal(receipt.paintedPixels, 0, 'portrait records unstaged + scene-5 art UI-auto: nothing staged');
  assert.equal(receipt.failClosedByCount, plan.comps.length + plan.chromeFailClosed.length + 2);
  assert.equal(receipt.failClosedByCount, 26 + 7 + 2);
  assert.equal(ctx.data.every((v) => v === 0), true, 'canvas untouched (blank canvas 0)');
  assert.throws(() => paintRoP4ProfilePage(null, plan), /2D context/);
  assert.throws(() => paintRoP4ProfilePage(ctx, { kind: 'nope' }), /buildRoP4ProfilePage plan/);

  const blank = planOf({ bank: [] });
  assert.equal(blank.enabledCount, 0, 'fresh-run zero state counts 0 (the CharMenu locked-popup gate @0x50904)');
  assert.ok(blank.items.every((it) => it.unlocked === false && it.field === 0));
  const ctx2 = fakeCtx(400, 240);
  assert.equal(paintRoP4ProfilePage(ctx2, blank).paintedPixels, 0);
  assert.equal(ctx2.data.every((v) => v === 0), true);
});

/* ---------------- 8. geometry provenance: re-walk the staged blob ---------------- */

test('scene-5 blob cells re-walked from record df1882_0 match the table the paint embeds (26 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(PROFILE_SCENE5_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 26);
  assert.deepEqual(PROFILE_SCENE5_BLOBS.range, [4258, 5040]);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('5_COLLEC_PRO02');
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
  assert.equal(seen.size, 26, 'all 26 scene-5 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (4258..5040)`);
    assert.equal(got.label, cell.label, `comp ${comp} label (note 20 = 04_c_prolis10 truncated)`);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 9. plan shape ---------------- */

test('plan carries native comp indices 0..25, art records, live positions, and the reader fields', () => {
  const plan = planOf({ charIndex: 1, selected: 5 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(26).keys()], 'every native comp index');
  assert.equal(plan.charIndex, 1);
  assert.equal(plan.bankBytes.length <= 23, true);
  assert.equal(plan.items[5].selected, true);
  assert.equal(plan.items[5].profileId, 15, 'charIdx*10+k (@0x908f0 loop)');
  assert.equal(plan.prerender.fill, 0xff000000, 'opaque black @0xc3854');
  assert.equal(plan.chromeFailClosed.length, 7);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 9, bank: [], tables: TABLES }), /CM_GetCharIndex/);
  assert.throws(() => buildRoP4ProfilePage({ w: 400, h: 240, charIndex: 0, bank: [], tables: { profiles: [], rooms: [] } }), /80-row profiles catalog/);
});
