/** RoP4 keyword frame WIRED: paint (src/render/rop4/keyword.js, re-exported by
 *  notebook.js) + touch (src/ui/rop4/keyword.js) against the native Keyword
 *  frame 7 (7_COLLEC_KEY, ctor @0xa6f70) contract — the 2-bit MSB-first bank
 *  (GetSwitchKeyword @0x90474 -> Get2BitSwitch @0x8fe70, fold proven word-exact
 *  and cross-checked against the committed inventory4.js lane reader), the
 *  category-filtered gd+0x13e tab lists over the served CSV 5 df1587_0 rows
 *  (category = row+1, `ldrsb r2,[r2,#1] @0x90570`; counts = the gd+0x1938/3a/
 *  3c/3e fold), the 12-cell grid with the four @0xa4b48 arms (actions 8 locked
 *  / 1,5 unread / 0,4 read / 3 unpainted), the KW_PageSet arrow guards
 *  (@0xa5484/@0xa54a8 — no wrap), the info strip at the live halves (@0xa6a70
 *  number W/2-86,H/2+91, @0xa6a88 name W/2-69,H/2+90, @0xa6ac0 room/episode
 *  line W/2+114,H/2+90 anchor 2), the CollectDetail (2,6) page (@0x543ec/
 *  @0x5446c/@0x544e0 text, df(531+imgIdx)_0 image @0x540d4, prev/next comps
 *  11/12 clamped to the tab @0xab980, back ChangeFrame(3,7) @0x542e4, close
 *  (4,2) @0x542a8, read mark SetSwitchKeyword(id,2) @0x90494 fired on detail
 *  open ONLY: @0xa62c4/@0xa631c/@0x53fa8 iff field 1 — a bare select never
 *  writes), the tap table @0xa5b24 (base @0xa5b48) with SFX 1622/1642/1618 —
 *  every comp laid on the LIVE halves (blob record df1882_0 scene 7 at
 *  5611..6545, scene 6 at 5040..5611, re-walked below; the 400x240 -> 800x480
 *  pair shifts every anchored comp exactly (+200,+120), and at 400x240 the
 *  derivation equals the rects pinned in controls.js). The achievement bar is
 *  the gauges segment helper on the per-tab bank scalars ([frame,#0xaa]/[#0xa8]
 *  @0x90764/@0x905c4, @0xa6348 arithmetic) and is the ONLY staged paint; every
 *  unstaged UI-auto art record, the undecoded string bank (0xc2..0xc5) and the
 *  unstaged df(531+imgIdx)_0 illustrations FAIL CLOSED BY NAME. No image is
 *  opened; no browser run; no git.
 *
 *  Synthetic bank (built through the @0x8fea8 fold, never hand-baked bytes):
 *  ids {c0a:1, c0b:2, c1a:1, 1:2, 3:1, 7:3} over the real served catalog
 *  (cat0 ids start at 28, cat1 at 25, cat2 at 0 — data-read below) — the
 *  locked/unread/read/unused arms and per-tab open counts are recomputed by an
 *  independent plain-JS oracle, never mirrored arithmetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4KeywordPage,
  paintRoP4KeywordPage,
  buildRoP4KeywordDetail,
  paintRoP4KeywordDetail,
  getRoP4KeywordSwitch,
  setRoP4KeywordSwitch,
  roP4KeywordTabList,
  roP4KeywordNumberText,
  KEYWORD_SCENE7_BLOBS,
  KEYWORD_SCENE6_BLOBS,
  ROP4_KW_TAB_BUTTONS,
  ROP4_KEYWORD_IMAGE_BASE,
} from '../src/render/rop4/notebook.js';
import {
  createRoP4KeywordController,
  ROP4_KEYWORD_SFX,
} from '../src/ui/rop4/keyword.js';
import { keywordField4, setKeywordField4 } from '../src/game/rop4/inventory4.js';
import { ACHIEVEMENT_BAR_FILL_ASSET, ACHIEVEMENT_BAR_TAIL_ASSET, buildAchievementBarSegments } from '../src/render/rop4/achievement.js';
import { CONTROLS_ROP4, UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const RECORDS = {
  [ACHIEVEMENT_BAR_FILL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_FILL_ASSET}.json`), 'utf8')),
  [ACHIEVEMENT_BAR_TAIL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_TAIL_ASSET}.json`), 'utf8')),
};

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

/** Category ids straight off the served catalog (independent oracle). */
const catIds = (cat) => CONTENT.keywords.filter((r) => r.flagA === cat).map((r) => r.id);
const C0 = catIds(0);
const C1 = catIds(1);
const C2 = catIds(2);
const ALL_IDS = CONTENT.keywords.map((r) => r.id);

/** Independent 2-bit MSB-first read (the @0x8fe70 fold written fresh here). */
function fieldOf(bank, id) {
  return (((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3);
}
function bankOpenCount(bank, ids) {
  return ids.filter((id) => fieldOf(bank, id) !== 0).length;
}

/** Synthetic live lane through the @0x8fea8 fold: unread/read marks + the
 *  field-3 unpainted arm; ids chosen collision-free (28/29 cat0, 25 cat1). */
function syntheticBank() {
  const bank = [];
  setRoP4KeywordSwitch(bank, 28, 1); // cat0 unread
  setRoP4KeywordSwitch(bank, 29, 2); // cat0 read
  setRoP4KeywordSwitch(bank, 25, 1); // cat1 unread
  setRoP4KeywordSwitch(bank, 1, 2); // ALL page-1 cell 1 -> READ arm (action 0)
  setRoP4KeywordSwitch(bank, 3, 1); // ALL page-1 cell 3 -> UNREAD arm (action 1)
  setRoP4KeywordSwitch(bank, 7, 3); // ALL page-1 cell 7 -> UNPAINTED arm
  return bank;
}

function planOf(over = {}) {
  return buildRoP4KeywordPage({
    w: 400, h: 240, bank: syntheticBank(), keywords: CONTENT.keywords,
    rooms: CONTENT.rooms, chars: CONTENT.chars, ...over,
  });
}

function controllerOf(over = {}) {
  return createRoP4KeywordController({
    bank: syntheticBank(), keywords: CONTENT.keywords,
    rooms: CONTENT.rooms, chars: CONTENT.chars, ...over,
  });
}

/* ---------------- 0. the reader: lane == the native gd+0x10b bank ---------- */

test('bank reader: keywordBytes4 IS the gd+0x10b 2-bit MSB-first bank — words + the committed lane fold', () => {
  const bin = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
  const u32 = (a) => bin.readUInt32LE(a);
  // GetSwitchKeyword @0x90474 -> bank = gd + 0x108 + 3 = gd+0x10b, bl Get2BitSwitch
  assert.equal(u32(0x90478), 0xe2801f42, 'add r1, r0, #0x108 @0x90478');
  assert.equal(u32(0x90480), 0xe2811003, 'add r1,r1,#3 -> gd+0x10b @0x90480');
  let off = u32(0x90484) & 0xffffff; if (off & 0x800000) off -= 0x1000000;
  assert.equal(((0x90484 + 8 + off * 4) >>> 0), 0x8fe70, 'bl Get2BitSwitch @0x90484');
  // MSB-FIRST fold: byte = bank[id>>2] (`ldrb r0,[r1,r2,asr #2] @0x8fe8c`),
  // and #3 @0x8fe88, shift 2*(3-(id&3)) @0x8fe90-@0x8fe98, asr @0x8fe9c.
  assert.equal(u32(0x8fe88), 0xe20cc003, 'and r12, r12, #3 @0x8fe88');
  assert.equal(u32(0x8fe8c), 0xe7d10142, 'ldrb r0, [r1, r2, asr #2] @0x8fe8c');
  assert.equal(u32(0x8fe90), 0xe063300c, 'rsb r3, r3, ip @0x8fe90');
  assert.equal(u32(0x8fe98), 0xe1a03083, 'lsl r3, r3, #1 @0x8fe98');
  assert.equal(u32(0x8fe9c), 0xe1a00350, 'asr r0, r0, r3 @0x8fe9c');
  // Set2BitSwitch masks #0xc0 shifted by 2*(id&3) @0x8fedc-@0x8fee0 — id&3==0 owns bits 7:6.
  assert.equal(u32(0x8fedc), 0xe3a050c0, 'mov r5, #0xc0 @0x8fedc');
  assert.equal(u32(0x8fee0), 0xe1c42255, 'bic r2, r4, r5, asr r2 @0x8fee0');
  // READ mark: SetSwitchKeywordRead @0x904b8 mov r2,#2 / b SetSwitchKeyword.
  assert.equal(u32(0x904b8), 0xe3a02002, 'mov r2, #2 @0x904b8');
  // Behavior: id 0 occupies bits 7:6 (MSB-first), not bits 1:0.
  const bank = [];
  setRoP4KeywordSwitch(bank, 0, 1);
  assert.equal(bank[0], 0x40, 'id 0 value 1 -> byte 0b01000000 (bits 7:6, @0x8fee0 mask)');
  setRoP4KeywordSwitch(bank, 3, 2);
  assert.equal(bank[0], 0x42, 'id 3 value 2 -> low bits 10; id 0 untouched (0b01000010)');
  assert.equal(getRoP4KeywordSwitch(bank, 0), 1);
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2);
  // Cross-check the committed VM-side lane fold (inventory4.js keywordField4).
  for (const id of [0, 1, 2, 3, 197, 198, 199]) {
    const lane = [];
    setKeywordField4({ keywordBytes4: lane }, id, 2);
    const own = [];
    setRoP4KeywordSwitch(own, id, 2);
    assert.deepEqual(own, lane, `writer byte-fold id ${id} (@0x8fea8 == keywordFieldSet)`);
    assert.equal(keywordField4({ keywordBytes4: own }, id), 2, `reader fold id ${id} == Get2BitSwitch`);
  }
  assert.throws(() => getRoP4KeywordSwitch([0], 200), /outside 0\.\.199/);
  assert.throws(() => setRoP4KeywordSwitch(new Array(0x34).fill(0), 0, 1), /0x33/);
});

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every anchored comp exactly (+200,+120); detail page + strip + bar too', () => {
  const a = planOf({ tab: 3, page: 1, selected: 2 });
  const b = planOf({ tab: 3, page: 1, selected: 2, w: 800, h: 480 });
  assert.equal(a.comps.length, 32, '32 scene-7 components (byte offsets 5611..6545)');
  let anchored = 0;
  for (let i = 0; i < 32; i += 1) {
    const ca = a.comps[i]; const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp, 'native comp index carried');
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art, 'art record carried');
    if (ca.anchored) {
      anchored += 1;
      assert.equal(cb.x - ca.x, 200, `comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `comp ${ca.comp} rect y shift`);
        assert.equal(cb.rect.w, ca.rect.w, 'rect w/h are blob constants, not device-scaled');
        assert.equal(cb.rect.h, ca.rect.h);
      }
    } else {
      assert.deepEqual([ca.x, ca.y, cb.x, cb.y], [0, 0, 0, 0], `comp ${ca.comp} bg has no half anchor`);
    }
  }
  assert.equal(anchored, 28, 'comps 2..29 ride the live halves');
  // at 400x240 the live derivation equals the rects pinned in controls.js
  const entry = CONTROLS_ROP4.find((row) => row.control === 'keyword');
  for (let comp = 16; comp <= 29; comp += 1) {
    const c = a.comps.find((k) => k.comp === comp);
    assert.deepEqual({ x: c.rect.x, y: c.rect.y, w: c.rect.w, h: c.rect.h }, { ...entry.rect[`comp${comp}`] }, `comp ${comp} == controls.js rect at 400x240`);
    assert.equal(c.art, entry.art[`comp${comp}`], `comp ${comp} art == controls.js`);
  }
  // the strip slots sit on the LIVE halves (@0xa6a68 asr #1 + immediates)
  assert.deepEqual([a.strip.number.x, a.strip.number.y], [114, 211], 'W/2-86, H/2+91 (@0xa6a74/@0xa6a78)');
  assert.deepEqual([b.strip.number.x, b.strip.number.y], [314, 331]);
  assert.deepEqual([a.strip.name.x, a.strip.name.y], [131, 210], 'W/2-69, H/2+90 (@0xa6a9c/@0xa6a94)');
  assert.deepEqual([b.strip.name.x, b.strip.name.y], [331, 330]);
  assert.deepEqual([a.strip.roomline.x, a.strip.roomline.y], [314, 210], 'W/2+114, H/2+90 anchor 2 (@0xa6ae0/@0xa6ae4/@0xa6aec)');
  assert.equal(a.strip.roomline.anchor, 2, 'mov ip,#2 @0xa6aec (right aligned)');
  assert.deepEqual([b.strip.roomline.x, b.strip.roomline.y], [514, 330]);
  assert.deepEqual([a.strip.description.x, a.strip.description.y], [121, 210], 'W/2-79, H/2+90 (@0xa6ba8/@0xa6bb4)');
  assert.deepEqual([b.strip.description.x, b.strip.description.y], [321, 330]);
  // the bar anchor is the LIVE comp-8 position and shifts with the halves
  assert.deepEqual([a.achievement.anchorX, a.achievement.anchorY], [106, 42]);
  assert.deepEqual([b.achievement.anchorX, b.achievement.anchorY], [306, 162]);
  // the detail page (scene 6) shifts the same way
  const da = buildRoP4KeywordDetail({ w: 400, h: 240, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  const db = buildRoP4KeywordDetail({ w: 800, h: 480, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  assert.equal(da.comps.length, 20, 'scene 6: 20 comps (5040..5611, collectdetail §4)');
  for (let i = 0; i < 20; i += 1) {
    const ca = da.comps[i]; const cb = db.comps[i];
    if (ca.anchored) {
      assert.equal(cb.x - ca.x, 200, `detail comp ${ca.comp} x shift`);
      assert.equal(cb.y - ca.y, 120, `detail comp ${ca.comp} y shift`);
      if (ca.rect) {
        assert.equal(cb.rect.x - ca.rect.x, 200, `detail comp ${ca.comp} rect x shift`);
        assert.equal(cb.rect.y - ca.rect.y, 120, `detail comp ${ca.comp} rect y shift`);
      }
    } else {
      assert.deepEqual([ca.x, ca.y], [0, 0]);
    }
  }
  assert.deepEqual([da.texts.title.x, da.texts.title.y], [224, 58], 'W/2+24,H/2-62 (@0x543ec/@0x543f0)');
  assert.deepEqual([db.texts.title.x, db.texts.title.y], [424, 178]);
  assert.deepEqual([da.texts.room.x, da.texts.room.y], [124, 93], 'W/2-76,H/2-27 (@0x5446c/@0x54470)');
  assert.deepEqual([db.texts.room.x, db.texts.room.y], [324, 213]);
  assert.deepEqual([da.texts.body.x, da.texts.body.y], [124, 115], 'W/2-76,H/2-5 (@0x544e0/@0x544e8)');
  assert.equal(da.texts.body.wrapWidth, 220, 'wrap 0xdc @0x544ec');
  assert.throws(() => buildRoP4KeywordPage({ bank: [], keywords: CONTENT.keywords }), /DEVICE-DERIVED.*never baked/);
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
  assert.throws(() => buildRoP4KeywordDetail({ row: CONTENT.keywords[0], listIndex: 0, total: 1 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. the bank is the reader: arms + tab counts ------------- */

test('synthetic bank: cells paint acts 8/1/0/5/4 per the @0xa4b48 arms and the tab counts follow the bank', () => {
  const bank = syntheticBank();
  const plan = planOf({ bank, tab: 3 });
  const cellsById = new Map(plan.cells.filter((c) => c.id !== null).map((c) => [c.id, c]));
  assert.equal(cellsById.get(0).action, 8, 'locked id 0 -> Action 8 (@0xa4bec)');
  assert.equal(cellsById.get(1).action, 0, 'READ id 1 -> Action 0 (@0xa4d08)');
  assert.equal(cellsById.get(3).action, 1, 'UNREAD id 3 -> Action 1 (@0xa4c98)');
  assert.equal(cellsById.get(7).activated, false, 'field 3 -> UNPAINTED arm (@0xa4bc4 bne @0xa4bf4)');
  assert.equal(cellsById.get(7).action, null);
  assert.equal(planOf({ bank, tab: 3, selected: 3 }).cells.find((c) => c.id === 3).action, 5, 'focused unread -> Action 5 (@0xa4da4)');
  assert.equal(planOf({ bank, tab: 3, selected: 1 }).cells.find((c) => c.id === 1).action, 4, 'focused read -> Action 4 (@0xa4d64)');
  // tab counts (gd+0x1938/3a/3c/3e totals + per-tab open != 0, @0x90764):
  assert.equal(plan.open, bankOpenCount(bank, ALL_IDS), 'ALL tab open = ids with field != 0 (independent oracle)');
  assert.deepEqual(plan.tabs.map((t) => t.total), [200, C0.length, C1.length, C2.length], 'tab totals in comp order 9..12 (the 0x193e/38/3a/3c fold)');
  assert.deepEqual([C0.length, C1.length, C2.length], [86, 89, 25], 'CSV 5 category fold: every row lands in 0..2 (spec §2.2 counts)');
  assert.deepEqual(plan.tabs.map((t) => t.open), [
    bankOpenCount(bank, ALL_IDS), bankOpenCount(bank, C0), bankOpenCount(bank, C1), bankOpenCount(bank, C2),
  ], 'per-tab open counts derive from the SAME bank at THIS call');
  assert.equal(plan.tabs.find((t) => t.tab === 3).active, true, 'comp 9 tab starts selected (Init @0xa6e44 mov r1,#3)');
  // the active list is the gd+0x13e fold: filtered by the CATEGORY byte (+1)
  assert.deepEqual(roP4KeywordTabList(CONTENT.keywords, 0), C0, 'tab0 list = flagA==0 ids, ascending');
  assert.deepEqual(roP4KeywordTabList(CONTENT.keywords, 3), ALL_IDS, 'ALL list = all 200');
  assert.equal(roP4KeywordTabList(CONTENT.keywords, 0).includes(25), false, 'id 25 (cat 1) is not in the cat-0 tab');
  // READER decides: flip the bank under the plan and the next build follows
  setRoP4KeywordSwitch(bank, 0, 1);
  const after = planOf({ bank, tab: 3 });
  assert.equal(after.cells.find((c) => c.id === 0).action, 1, 'id 0 now UNREAD — no cache');
  assert.equal(after.open, bankOpenCount(bank, ALL_IDS), 'count recomputed from the bank (@0x90764 is a reader)');
  assert.throws(() => roP4KeywordTabList(CONTENT.keywords, 4), /outside KW_TabInit modes/);
});

/* ---------------- 3. paging: arrows guard, no wrap ---------------- */

test('arrows page and REFUSE at the bounds (activation @0xa5484/@0xa54a8, deactivation @0xa54c8/@0xa54f0)', () => {
  const ctl = controllerOf();
  assert.equal(ctl.snapshot().pageCount, 17, 'ALL tab 200/12 = 17 pages');
  const n1 = ctl.tapPage(13);
  assert.equal(n1.page, 2);
  assert.equal(n1.sfx, 1622, '@0xa5d08 arm shares the 0x656 tail');
  for (let i = 0; i < 15; i += 1) ctl.tapPage(13);
  assert.equal(ctl.snapshot().page, 17);
  const p17 = ctl.plan({ w: 400, h: 240 });
  assert.equal(p17.arrows.next.active, false, 'next deactivated at the last page (@0xa54cc)');
  assert.equal(p17.arrows.prev.active, true);
  assert.equal(ctl.tapPage(13).action, 'page-refused', 'NO WRAP: a deactivated arrow takes no step (unlike mission @0x520bc)');
  assert.equal(ctl.tapPage(14).page, 16);
  ctl.tapTab(9); // page re-arms (KW_PageSet(0) @0xa5a80)
  assert.equal(ctl.snapshot().page, 1);
  assert.equal(ctl.tapPage(14).action, 'page-refused', 'prev deactivated at page 1 (@0xa54f0)');
  assert.equal(ctl.tapPage(14).sfx, null, 'a refused arrow plays nothing');
  // the small cat-2 tab (25 ids -> 3 pages) clamps too
  ctl.tapTab(12);
  assert.equal(ctl.snapshot().pageCount, 3);
  ctl.tapPage(13); ctl.tapPage(13);
  assert.equal(ctl.tapPage(13).action, 'page-refused');
  // out-of-range page numbers clamp into the plan (no invented pages)
  assert.equal(planOf({ page: 999 }).page, 17);
});

/* ---------------- 4. tabs: recount from the bank, never a cache ------------- */

test('tab taps 9..12 -> KW_TabInit modes 3/0/1/2, page re-arms, SFX 1622, counts from the bank', () => {
  const played = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: (id) => played.push(id),
  });
  const t10 = ctl.tapTab(10);
  assert.deepEqual([t10.action, t10.comp, t10.tab, t10.total, t10.open, t10.sfx, t10.page],
    ['keyword-tab', 10, 0, C0.length, bankOpenCount(bank, C0), 1622, 1], 'comp 10 -> tab 0 (cat 0)');
  const t11 = ctl.tapTab(11);
  assert.deepEqual([t11.tab, t11.total, t11.open], [1, C1.length, bankOpenCount(bank, C1)]);
  assert.equal(t11.sfx, 1622, '@0xa5c7c -> @0xa5ce4 tail');
  setRoP4KeywordSwitch(bank, 5, 1); // the bank changes under the controller (id 5 is cat 2)
  const t12 = ctl.tapTab(12);
  assert.equal(t12.tab, 2);
  assert.equal(t12.total, C2.length);
  assert.equal(t12.open, bankOpenCount(bank, C2), 'READER is the bank: recount sees the new field');
  const t9 = ctl.tapTab(9);
  assert.equal(t9.tab, 3, 'comp 9 = ALL (fixture case 0xa59e4 -> 0xa5b04)');
  assert.equal(t9.page, 1, 'page re-armed (KW_PageSet(0, tabComp) @0xa5a80)');
  assert.equal(ctl.snapshot().selected, null, 'tab tap clears the selection');
  assert.deepEqual(ROP4_KW_TAB_BUTTONS.map((t) => [t.comp, t.tab, t.strId]),
    [[9, 3, 0xc2], [10, 0, 0xc3], [11, 1, 0xc4], [12, 2, 0xc5]], 'PC+8 table @0xa59e4 cases');
  assert.throws(() => ctl.tapTab(13), /outside KW_TabInit buttons/);
  assert.ok(played.every((id) => id === 1622), 'every tab tap is 0x656');
});

/* ---------------- 5. select then detail: the read mark is an OPEN write ------ */

test('first cell tap selects WITHOUT marking; second opens CollectDetail (2,6) and marks 2; repaint follows', () => {
  const marked = [];
  const switched = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: () => {},
    changeFrame: (v, s) => switched.push([v, s]),
    markRead: (id) => { marked.push(id); setRoP4KeywordSwitch(bank, id, 2); },
  });
  const before = planOf({ bank, tab: 3 });
  assert.equal(before.cells.find((c) => c.id === 3).action, 1, 'id 3 starts UNREAD (action 1)');
  const t1 = ctl.tapCell(3); // page-1 cell 3 = list index 3 = id 3
  assert.equal(t1.action, 'keyword-cell');
  assert.equal(t1.id, 3);
  assert.equal(t1.sfx, 1642, 'select SFX 0x66a @0xa60f4/@0xa60f8');
  assert.equal(t1.markedRead, false, 'a bare select NEVER writes the bank');
  assert.deepEqual(marked, [], 'markRead seam untouched on select');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 1, 'lane unchanged after select');
  assert.equal(ctl.plan({ w: 400, h: 240 }).cells.find((c) => c.id === 3).action, 5, 'selected -> focused Action 5 (@0xa4da4)');
  const t2 = ctl.tapCell(3);
  assert.equal(t2.action, 'collect-detail');
  assert.deepEqual(t2.changeFrame, [2, 6]);
  assert.equal(t2.sfx, 1622, 'detail SFX 0x656 @0xa620c');
  assert.equal(t2.markedRead, true, 'field 1 -> SetSwitchKeyword(id,2) @0x90494 (arm @0xa62f8->@0xa631c)');
  assert.deepEqual(marked, [3], 'the write fired exactly once, on open');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2, 'lane holds the READ mark');
  assert.deepEqual(switched.at(-1), [2, 6]);
  assert.equal(ctl.snapshot().detail.open, true);
  // the REPAINT FOLLOWS THE READER: back to the page, the cell takes action 0
  const back = ctl.detailBack();
  assert.equal(back.action, 'detail-back');
  assert.deepEqual([back.verb, back.sub, back.screen], [3, 7, 'Keyword'], 'pop ChangeFrame(3, caller=7) @0x542e4');
  assert.deepEqual(switched.at(-1), [3, 7]);
  const after = ctl.plan({ w: 400, h: 240 });
  assert.equal(after.cells.find((c) => c.id === 3).action, 4, 'READ + still-selected -> Action 4 (@0xa4d64) — no stale cache');
  assert.equal(planOf({ bank, tab: 3 }).cells.find((c) => c.id === 3).action, 0, 'unfocused READ arm @0xa4d08 after the mark');
  assert.equal(after.open, before.open, 'the mark is a state write WITHIN open(!=0) — the bar scalar is untouched');
  // comp 16 opens the detail of the selection too; the write stays gated on 1
  const t3 = ctl.tapCell(5); // id 5, field 0 (locked)
  assert.equal(t3.action, 'keyword-cell');
  const more = ctl.tapMore();
  assert.equal(more.action, 'collect-detail');
  assert.equal(more.id, 5);
  assert.equal(more.markedRead, false, 'locked (field 0): the open falls through @0xa6208 without the write');
  assert.equal(getRoP4KeywordSwitch(bank, 5), 0, 'locked id stays 0 after opening its detail');
  ctl.detailBack();
  // already-read (field 2): no re-write
  const t4 = ctl.tapCell(1); // id 1 starts READ (field 2)
  assert.equal(t4.action, 'keyword-cell');
  const t4b = ctl.tapCell(1);
  assert.equal(t4b.action, 'collect-detail');
  assert.equal(t4b.markedRead, false, 'field 2 never re-writes (@0x53fa8 gate is == 1)');
  assert.equal(marked.length, 1, 'still exactly one mark this session');
  ctl.detailBack();
});

/* ---------------- 6. detail nav clamps to the active tab ------------------- */

test('detail prev/next walk the caller tab list and CLAMP at both ends (@0xab980 MoveCur arms)', () => {
  const marked = [];
  const bank = syntheticBank();
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: () => {}, changeFrame: () => {},
    markRead: (id) => { marked.push(id); setRoP4KeywordSwitch(bank, id, 2); },
  });
  ctl.tapCell(2); ctl.tapCell(2); // open id 2 (field 0 -> no mark)
  assert.equal(ctl.snapshot().detail.listIndex, 2);
  assert.equal(marked.length, 0);
  const p1 = ctl.detailPrev();
  assert.equal(p1.action, 'detail-prev');
  assert.equal(p1.id, 1);
  assert.equal(p1.markedRead, false, 'id 1 already READ (field 2) — @0x53fa8 gate == 1 only');
  const p0 = ctl.detailPrev();
  assert.equal(p0.id, 0);
  assert.equal(p0.markedRead, false, 'id 0 locked — open without a write');
  assert.equal(ctl.detailPrev().action, 'detail-refused', 'clamp at the tab head (no wrap, no cross-tab)');
  const planHead = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(planHead.prevActive, false, 'comp 11 dead at the head');
  assert.equal(planHead.nextActive, true);
  assert.equal(ctl.detailNext().id, 1);
  assert.equal(ctl.detailNext().id, 2);
  // walk to the tail and check the clamp there (ALL list = 200 ids ascending)
  for (let i = 3; i < 200; i += 1) {
    assert.equal(ctl.detailNext().action, 'detail-next');
  }
  const tail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(tail.id, 199);
  assert.equal(tail.total, 200);
  assert.equal(tail.nextActive, false, 'comp 12 dead at the tab tail');
  assert.equal(ctl.detailNext().action, 'detail-refused');
  // every unread id the walk opened got marked exactly once (PD_SetInfo @0x53fa8)
  assert.deepEqual(marked, [3, 25, 28], 'walk marks: ids 3, 25, 28 (the synthetic unread trio, ascending)');
  assert.equal(getRoP4KeywordSwitch(bank, 3), 2);
  // a category tab clamps to ITS list (no cross-tab walk)
  const cat2 = createRoP4KeywordController({
    bank: syntheticBank(), keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
  });
  cat2.tapTab(12);
  cat2.tapCell(0); cat2.tapCell(0);
  const catPlan = cat2.detailPlan({ w: 400, h: 240 });
  assert.equal(catPlan.total, C2.length, 'cat-2 detail list = the filtered tab list, not ALL');
  assert.equal(cat2.detailPrev().action, 'detail-refused', 'cat-2 list head = its own first id');
  assert.equal(catPlan.id, C2[0]);
});

/* ---------------- 7. the full tap table + SFX seam ------------------------- */

test('tap(x,y,{w,h}) routes the whole @0xa5b24 table at both sizes; nav/back return frame pairs + SFX', () => {
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    const played = [];
    const switched = [];
    const ctl = createRoP4KeywordController({
      bank: syntheticBank(), keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
      sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]),
    });
    const plan = ctl.plan(display);
    assert.equal(ctl.tap(plan.tabs.find((t) => t.comp === 10).rect.x + 5, plan.tabs.find((t) => t.comp === 10).rect.y + 5, display).tab, 0, 'tep_k01 tap -> KW_TabInit(10)');
    const next = plan.arrows.next;
    assert.equal(ctl.tap(next.rect.x + 3, next.rect.y + 3, display).action, 'page');
    const self = plan.nav.find((n) => n.comp === 5);
    assert.equal(ctl.tap(self.rect.x + 2, self.rect.y + 2, display).action, 'noop', 'comp 5 self no-op (default arm @0xa5c18)');
    const cell = plan.cells[0]; // (page is now 2) cell = list[12] = id 12
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'keyword-cell');
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'collect-detail', 'second tap opens');
    assert.equal(ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display).action, 'none', 'while the detail is up the PAGE table does not route (the native pointer is on (2,6))');
    ctl.detailBack();
    const more = plan.detailOpen;
    assert.equal(ctl.tap(more.rect.x + 4, more.rect.y + 4, display).action, 'collect-detail', 'comp 16 opens');
    ctl.detailClose();
    assert.deepEqual(switched.at(-1), [4, 2], 'detail close -> ChangeFrame(4,2) @0x542a8');
    const back = plan.back;
    const bk = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
    assert.deepEqual([bk.action, bk.verb, bk.sub, bk.screen], ['back', 4, 0, 'TopState'], 'close comp 29 -> (4,0) @0xa5be8');
    assert.equal(ctl.tap(1, 235, display).action, 'none', 'empty space hits nothing');
    // by-comp arms
    const n4 = ctl.tapNav(4);
    assert.deepEqual([n4.verb, n4.frame, n4.screen, n4.sfx], [5, 4, 'ProfileBase', 1622], '@0xa5c24');
    assert.equal(ctl.tapNav(6).verb + ctl.tapNav(6).frame, 13, 'colend (5,8) @0xa5c64');
    const n7 = ctl.tapNav(7);
    assert.deepEqual([n7.verb, n7.frame, n7.screen], [5, 9, 'Mission'], '@0xa5c70');
    assert.ok(played.includes(1618) && played.includes(1642) && played.includes(1622), `SFX 1618/1642/1622 all fired at ${display.w}x${display.h}`);
    assert.deepEqual([ROP4_KEYWORD_SFX.nav, ROP4_KEYWORD_SFX.cell, ROP4_KEYWORD_SFX.back], [1622, 1642, 1618]);
  }
});

/* ---------------- 8. strip + detail texts are CSV data, join proven --------- */

test('strip + CollectDetail texts ride the served CSV rows (number/name/room-episode/body), 200/200 join', () => {
  const row5 = CONTENT.keywords[5];
  const plan = planOf({ selected: 5 });
  assert.equal(plan.strip.number.text, roP4KeywordNumberText(5), 'ITOA(width 2)+"." fold @0xa500c/@0xa5020');
  assert.equal(plan.strip.number.text, '06.');
  assert.equal(plan.strip.name.text, row5.subject, 'CSV+0x34 row+8 @0xa504c-@0xa5050');
  const room = CONTENT.rooms.find((r) => r.id === row5.roomIdx);
  const episode = CONTENT.chars.find((r) => r.id === row5.tab);
  assert.equal(plan.strip.roomline.text, `${room.name}/${episode.job}`, 'room@CSV+0x3c+4 / @0xa5094 / episode@CSV+0x1c +0xc @0xa507c-@0xa50e0');
  assert.match(plan.strip.roomline.namedNote, /Page\/total/, 'the count label is superseded by the loaded [frame+0x94] words — disclosed, not hidden');
  assert.equal(plan.strip.description.text, row5.dsc, 'body CSV+0x34 row+12 @0xa6b24');
  const detail = buildRoP4KeywordDetail({
    w: 400, h: 240, row: row5, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 5, total: 200, field: 1,
  });
  assert.deepEqual(detail.changeFrame, [2, 6]);
  assert.equal(detail.texts.title.text, row5.subject, 'title df1587_0 +8 @ W/2+24,H/2-62');
  assert.equal(detail.texts.room.text, room.name, 'room df1591_0 +4 @ W/2-76,H/2-27');
  assert.equal(detail.texts.body.text, row5.dsc, 'body +12 @ W/2-76,H/2-5 wrap 220');
  assert.equal(detail.texts.title.colors.font, 0x00222222);
  assert.equal(detail.texts.title.colors.outline, 0x00cbc4ba);
  assert.equal(detail.texts.room.colors.font, 0x00260b00, '@0x54430');
  assert.equal(detail.texts.body.colors.font, 0x00645a4e, 'keyword-frame.md §4.2');
  assert.equal(detail.back.sub, 7, 'pop to the Keyword caller (strh #7,[g,#0xc] @0xa6224)');
  // the imgIdx mapping IS reversed now (defect 5): the id rides the row + page
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  assert.ok(imgRow, '24 served rows carry an imgIdx');
  const imgPage = Math.floor(imgRow.id / 12) + 1;
  assert.equal(planOf({ page: imgPage }).cells.find((c) => c.id === imgRow.id).imgRecord,
    `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`, 'cell rows carry their illustration id');
  const withImage = buildRoP4KeywordDetail({
    w: 400, h: 240, row: imgRow, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 1,
  });
  assert.equal(withImage.image.record, `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`, 'LoadGbm(531+imgIdx) @0x540cc-@0x540d4');
  assert.equal(withImage.image.compActive, true);
  assert.equal(fs.existsSync(path.join(IMG, `${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0.json`)), false, '...and the record has no staged pixels -> fail closed by name (test 11)');
  const noImage = buildRoP4KeywordDetail({
    w: 400, h: 240, row: CONTENT.keywords.find((r) => r.imgIdx === null), listIndex: 0, total: 1,
  });
  assert.equal(noImage.image.compActive, false, '+4 == 0xff -> comp 13 deactivated @0x53fb0');
});

/* ---------------- 9. zoom + no-SFX detail arms ----------------------------- */

test('detail zoom: comp 13 arms the 0xbe dim view (unstaged pixels), the @0x54140 gate keeps only comp 14, detail arms add no SFX', () => {
  const played = [];
  const switched = [];
  const bank = [];
  const ctl = createRoP4KeywordController({
    bank, keywords: CONTENT.keywords, rooms: CONTENT.rooms, chars: CONTENT.chars,
    sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]),
  });
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  const listIndex = ALL_IDS.indexOf(imgRow.id);
  for (let p = 1; p < Math.floor(listIndex / 12) + 1; p += 1) ctl.tapPage(13);
  assert.equal(ctl.tapCell(listIndex % 12).action, 'keyword-cell');
  const open = ctl.tapCell(listIndex % 12);
  assert.equal(open.action, 'collect-detail');
  assert.equal(open.markedRead, false, 'locked illustration row: opens, never marks');
  const d = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(d.image.record, `df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`);
  const pic = d.comps.find((c) => c.comp === 13);
  const zoomed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, { w: 400, h: 240 });
  assert.equal(zoomed.action, 'detail-picture');
  assert.match(zoomed.record, /^df\d+_0$/);
  const zd = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(zd.image.zoomed, true);
  assert.equal(zd.image.zoom.dimAlpha, 0xbe, 'dim alpha @0x54508');
  assert.deepEqual([zd.image.zoom.x, zd.image.zoom.y], [225, 120], 'W/2+25,H/2 (@0x54548/@0x5454c)');
  assert.equal(zd.image.zoom.topComp, 14, 'comp 14 drawn on top @0x54564');
  // zoom gate: anything but comp 14 is swallowed
  const swallowed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, { w: 400, h: 240 });
  assert.equal(swallowed.action, 'none');
  assert.match(swallowed.note, /@0x54140/);
  const before = played.length; // the page table played its open SFX; the detail table must add nothing
  const c14 = zd.comps.find((c) => c.comp === 14);
  const closed = ctl.tap(c14.rect.x + 2, c14.rect.y + 2, { w: 400, h: 240 });
  assert.equal(closed.action, 'detail-zoom-close', 'comp 14 dismisses the picture first (PD_FreePicture @0x54098)');
  assert.deepEqual(switched, [[2, 6]], 'no frame change while zooming (the only change so far was the open)');
  const back = ctl.tap(c14.rect.x + 2, c14.rect.y + 2, { w: 400, h: 240 });
  assert.deepEqual([back.action, back.verb, back.sub], ['detail-back', 3, 7]);
  assert.deepEqual(switched.at(-1), [3, 7]);
  assert.equal(played.length, before, 'the @0x54120 detail table adds NOTHING to the SFX stream (collectdetail.md §4)');
  const prev = ctl.tapCell(listIndex % 12);
  assert.equal(prev.action, 'collect-detail', 'detail closed: the still-selected cell re-opens cleanly');
});

/* ---------------- 10. pixels: only the bar paints, blank canvas 0 ---------- */

test('blank bank -> budget 0 and canvas 0; a full page adds only bar columns; detail paints zero', () => {
  const plan = planOf({ bank: [], tab: 3 });
  assert.equal(plan.open, 0);
  assert.equal(plan.achievement.budget, 0);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4KeywordPage(ctx, plan, null); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), 0, 'blank canvas scores 0');
  const full = fakeCtx(400, 240);
  const bank = syntheticBank();
  const six = planOf({ bank, tab: 3 });
  assert.equal(six.open, bankOpenCount(bank, ALL_IDS), 'synthetic open = 6 (28,29,25,1,3,7 — all field != 0)');
  assert.equal(six.open, 6);
  const helper = buildAchievementBarSegments({ scalar: six.open, total: 200, anchorX: 106, anchorY: 42 });
  assert.deepEqual(six.achievement.segments.map((s) => ({ ...s })), helper.segments.map((s) => ({ ...s })),
    'segments identical to the gauges job helper — pixels never re-derived here');
  const r2 = paintRoP4KeywordPage(full, six, { records: RECORDS });
  assert.equal(r2.paintedPixels, helper.budget * 12, 'only the bar columns land — cells/tabs/nav/chrome add zero pixels');
  assert.equal(countRop4PaintedPixels(full.data, 400 * 240), helper.budget * 12);
  assert.throws(() => paintRoP4KeywordPage(fakeCtx(400, 240), six, null), /fill and tail pixel bytes/,
    'non-empty bar without the staged strips fails closed');
  const dctx = fakeCtx(400, 240);
  const detail = buildRoP4KeywordDetail({ w: 400, h: 240, row: CONTENT.keywords[0], rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 200 });
  const dreceipt = paintRoP4KeywordDetail(dctx, detail);
  assert.equal(dreceipt.paintedPixels, 0, 'the detail page has NO staged pixels (image unstaged, scene-6 art UI-auto)');
  assert.equal(countRop4PaintedPixels(dctx.data, 400 * 240), 0);
});

/* ---------------- 11. fails closed BY NAME (art + strings + images) -------- */

test('unstaged art, undecoded tab strings and the df(531+imgIdx) pixels fail closed by NAME', () => {
  const plan = planOf({ tab: 3, selected: 1 });
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => [t.artFailClosed, t.titleFailClosed]),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
    arrows: [plan.arrows.next.artFailClosed, plan.arrows.prev.artFailClosed],
    detail: plan.detailOpen.artFailClosed,
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    text: plan.textFailClosed,
  });
  for (const label of ['04_c_key01', '04_c_key07', '04_c_key12', '04_c_tep_all', '04_c_tep_k01', '04_c_tep_k02', '04_c_tep_k03',
    '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss', '00_c_close', '04_c_box_nex', '04_c_box_pre',
    '04_c_boxmore', '04_c_keybg', '04_c_chain', '04_c_scrollbar', '04_c_box', '01_m_bg', '03_i_btn_back',
    '03_i_btn_next', '03_i_btn_pre', 'tag_GbmData_for_UI']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  for (const strId of ['0xc2', '0xc3', '0xc4', '0xc5']) {
    assert.ok(names.includes(`tab title text ${strId}`), `tab string ${strId} UNDECODED fails closed by name (never a labelled guess)`);
  }
  assert.ok(plan.tabs.every((t) => t.title === null), 'the string bank is undecoded: ids carried, no invented labels');
  const imgRow = CONTENT.keywords.find((r) => r.imgIdx !== null);
  const detail = buildRoP4KeywordDetail({ w: 400, h: 240, row: imgRow, rooms: CONTENT.rooms, chars: CONTENT.chars, listIndex: 0, total: 1 });
  assert.match(detail.image.pixelsFailClosed, new RegExp(`df${ROP4_KEYWORD_IMAGE_BASE + imgRow.imgIdx}_0`), 'the illustration record is NAMED with its pixels unstaged');
  assert.ok(detail.image.pixelsFailClosed.includes('UNSTAGED'));
  const dnames = JSON.stringify({ comps: detail.comps.map((c) => c.artFailClosed), chrome: detail.chromeFailClosed.map((c) => c.label) });
  for (const label of ['04_c_detailbg', '04_c_titlbg', '04_c_nextp', '04_c_tnextp', '04_c_pic', '04_c_back', '00_c_close', '04_c_prep02']) {
    assert.ok(dnames.includes(label), `detail comp ${label} named`);
  }
  // the plan-shape invariants
  assert.equal(plan.cls, 'Keyword');
  assert.equal(plan.frame, 7);
  assert.deepEqual(plan.primary, [2, 7]);
  assert.equal(plan.cellsPerPage, 12);
  assert.equal(plan.pageCount, 17, 'ALL tab 200/12 = 17 pages (the legacy count, now per-tab)');
  assert.equal(plan.cells[0].comp, 0x11);
  assert.equal(plan.cells[11].comp, 0x1c);
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(32).keys()], 'every native comp index');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.cells[0]), 'plans are frozen values');
  assert.throws(() => buildRoP4KeywordPage({ w: 400, h: 240, bank: 'x', keywords: CONTENT.keywords }), /keywordBytes4 lane/);
});

/* ---------------- 12. geometry provenance: re-walk both staged blobs ------- */

test('scene-7 + scene-6 blob cells re-walked from record df1882_0 match the tables (exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = {
    7: new Map(KEYWORD_SCENE7_BLOBS.comps.map((c) => [c.comp, c])),
    6: new Map(KEYWORD_SCENE6_BLOBS.comps.map((c) => [c.comp, c])),
  };
  assert.equal(want[7].size, 32);
  assert.equal(want[6].size, 20);
  const seen = { 7: new Map(), 6: new Map() };
  const starts = {};
  for (let s = 0; s < sceneCount; s += 1) {
    starts[s] = p;
    const sl = blob[p]; p += 1;
    p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = seen[s] !== undefined ? s : null;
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
      if (hit !== null) seen[hit].set(c, { at, label, x, y, wp, hp, art, frames });
    }
    if (s === 6) assert.equal(starts[6], KEYWORD_SCENE6_BLOBS.range[0], 'scene 6 starts at 5040 (collectdetail §4)');
    if (s === 6) assert.equal(p, KEYWORD_SCENE6_BLOBS.range[1], 'scene 6 ends at 5611');
    if (s === 7) assert.equal(p, KEYWORD_SCENE7_BLOBS.range[1], 'scene 7 ends at 6545 (keyword-frame.md §1.2)');
  }
  assert.equal(p, blob.length, 'exact-EOF walk (19718/19718)');
  assert.equal(starts[7], KEYWORD_SCENE7_BLOBS.range[0], 'scene 7 starts at 5611');
  for (const scene of [6, 7]) {
    assert.equal(seen[scene].size, want[scene].size, `all scene-${scene} comps found`);
    for (const [comp, cell] of want[scene]) {
      const got = seen[scene].get(comp);
      assert.equal(got.at, cell.at, `scene ${scene} comp ${comp} blob offset`);
      assert.equal(got.label, cell.label);
      assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
        { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
        `scene ${scene} comp ${comp} cell values`);
      if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `scene ${scene} comp ${comp} state cell`);
      else assert.equal(got.frames.length, 0, `scene ${scene} comp ${comp} frameless`);
    }
  }
});
