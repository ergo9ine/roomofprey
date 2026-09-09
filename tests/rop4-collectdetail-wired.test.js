/** RoP4 CollectDetail (2,6) WIRED: endings detail paint (src/render/rop4/
 *  collectdetail.js, on the shared src/render/rop4/detailframe.js scene-6
 *  frame) + touch (src/ui/rop4/collectdetail.js) against the native
 *  CollectDetail contract (ctor @0x54e88, Init @0x54954 arm 3, PD_SetInfo
 *  @0x53558, PreRender @0x53390, PostRender @0x5438c, onReleasedComponent
 *  @0x54120 — collectdetail.md + tests/rop4-collectdetail-faithful.test.js):
 *  title "%02d."+CSV title at W/2+24,H/2-62, the table2 locked copy
 *  ([m_pCSVData+0x1c] + category*24 + 0xc @0x53a38 = chars[category].job) at
 *  W/2-76,H/2-27 in BOTH states, the unlocked dsc (+12 -> [0xd0] @0x53a58)
 *  at W/2-76,H/2-5 wrap 220 iff unlocked, the df(531+tailU16)_0 picture
 *  (PD_LoadPicture @0x540d4) iff unlocked AND tailU16 != -1 (locked skips
 *  the art block @0x53a40), the 0xbe-dim zoom at W/2+25,H/2 with the @0x54140
 *  comp-14-only gate, prev/next clamped to the caller tab's active list
 *  (MoveCur @0xab980 @0x542bc/@0x54268), back ChangeFrame(3,8) @0x542e4,
 *  close (4,2) @0x542a8, NO native SFX, and the seen-write
 *  SetSwitchEnd(id,2) @0x92f7c @0x5397c on open/nav iff the switch is 1.
 *
 *  Every comp rides the LIVE halves (400x240 -> 800x480 shifts anchored
 *  comps exactly (+200,+120)); the base page paints ZERO pixels (text is
 *  host-text-pass data, chrome is unstaged UI-auto art) and the zoom paints
 *  the decoded dim + staged picture bytes only. Staged bytes are verified by
 *  size/sha256 below (df619_0 for ending 25); the two missing picture
 *  records (df554_0/df589_0) fail closed by name (dim-only zoom). No image
 *  is opened anywhere; no browser run; no git.
 *
 *  Synthetic gd+0x100 bank (through the @0x8fe70 fold, never hand-baked):
 *  ids {0:1, 5:2, 6:1, 25:1, 36:2} over the real served catalog.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4CollectDetail,
  paintRoP4CollectDetail,
  roP4CollectDetailNumberText,
  roP4CollectDetailLockedCopy,
  ROP4_COLLECTDETAIL_FRAME,
  ROP4_COLLECTDETAIL_COLORS,
  ROP4_COLLECTDETAIL_IMAGE_BASE,
  ROP4_COLLECTDETAIL_ART_ENDINGS,
} from '../src/render/rop4/collectdetail.js';
import { createRoP4CollectDetailController } from '../src/ui/rop4/collectdetail.js';
import { createRoP4GalleryController } from '../src/ui/rop4/gallery.js';
import {
  buildRoP4CollectionModel,
  getRoP4EndSwitch,
  setRoP4EndSwitch,
  ROP4_ENDING_BANK_BYTES,
} from '../src/render/rop4/collection.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';
import { SCREEN_ROP4 } from '../src/render/rop4/controls.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');

/** Staged picture bytes, byte-verified (size/sha256 pinned per record). */
function stagedRecord(name) {
  const raw = fs.readFileSync(path.join(IMG, `${name}.json`));
  return {
    raw,
    size: raw.length,
    sha256: crypto.createHash('sha256').update(raw).digest('hex'),
    doc: JSON.parse(raw.toString('utf8')),
  };
}
const DF619 = stagedRecord('df619_0'); // ending 25 (tailU16 88): 531+88 = 619
const RECORDS = new Map([[DF619.doc.asset, DF619.doc]]);

function blankTarget(w = SCREEN_ROP4.w, h = SCREEN_ROP4.h) {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Synthetic live gd+0x100 bank through the model's own writer (@0x8fe70 arith). */
function syntheticBank() {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 0, 1); // no-art death, unread
  setRoP4EndSwitch(bank, 5, 2); // no-art death, seen
  setRoP4EndSwitch(bank, 6, 1); // art ending (tail 23), unread — record MISSING
  setRoP4EndSwitch(bank, 25, 1); // art ending (tail 88), unread — record STAGED
  setRoP4EndSwitch(bank, 36, 2); // art ending (tail 203), seen
  return bank;
}

function membersModel() {
  return buildRoP4CollectionModel({
    endings: CONTENT.endings,
    endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
  });
}

function membersOf(tab) {
  return membersModel().tabs[tab].members;
}

function planOf(over = {}) {
  return buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 25, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars },
    list: membersOf(1), // e02 [6, 18, 25, 35]
    ...over,
  });
}

function controllerOf(over = {}) {
  const bank = over.bank ?? syntheticBank();
  return createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(1), endingId: 25, caller: 8, tab: 1, page: 0, ...over,
  });
}

/* ---------------- 0. staged bytes: size/sha256, 5 staged + 2 named -------- */

test('staged picture bytes verified by size/sha256: 5 staged, df554_0/df589_0 missing (fail closed by name)', () => {
  assert.equal(DF619.size, 1075, 'df619_0.json byte length');
  assert.equal(DF619.sha256, '7bdd3515e1225e953c4af6cd73b3ce6e40dc494cc76c487acbb28ccb79111668', 'df619_0.json sha256');
  assert.equal(DF619.doc.asset, 'df619_0');
  assert.equal(DF619.doc.children.length, 1);
  assert.deepEqual({ w: DF619.doc.children[0].w, h: DF619.doc.children[0].h },
    { w: 8, h: 10 }, 'ending-25 picture child dims');
  // The other art endings resolve the same 531+tail formula (audit §2.2):
  assert.deepEqual(ROP4_COLLECTDETAIL_ART_ENDINGS,
    { 6: 23, 18: 58, 25: 88, 36: 203, 37: 287, 38: 288, 39: 211 });
  assert.equal(ROP4_COLLECTDETAIL_IMAGE_BASE, 531, 'PD_LoadPicture add #0x210 / add #3 @0x540cc-@0x540d0');
  for (const [ending, tail] of Object.entries(ROP4_COLLECTDETAIL_ART_ENDINGS)) {
    const name = `df${ROP4_COLLECTDETAIL_IMAGE_BASE + tail}_0`;
    const staged = fs.existsSync(path.join(IMG, `${name}.json`));
    if (Number(ending) === 6 || Number(ending) === 18) {
      assert.equal(staged, false, `${name} (ending ${ending}) has no staged pixels -> dim-only zoom, named`);
    } else {
      assert.equal(staged, true, `${name} (ending ${ending}) staged -> zoom paints its child0`);
    }
  }
});

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every anchored comp + text/zoom exactly (+200,+120)', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  assert.equal(a.comps.length, 20, 'scene 6: 20 comps (5040..5611, collectdetail §1.1)');
  assert.equal(a.frame, 'CollectDetail');
  assert.deepEqual(a.changeFrame, [2, 6]);
  assert.equal(a.caller, 8);
  let anchored = 0;
  for (let i = 0; i < 20; i += 1) {
    const ca = a.comps[i];
    const cb = b.comps[i];
    assert.equal(cb.comp, ca.comp, 'native comp index carried');
    assert.equal(cb.blobAt, ca.blobAt, 'blob byte offset carried');
    assert.equal(cb.art, ca.art, 'wire art carried');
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
  assert.equal(anchored, 16, 'comps 2..15 + 18/19 ride the live halves');
  assert.deepEqual([a.texts.title.x, a.texts.title.y], [224, 58], 'W/2+24,H/2-62 (@0x543ec/@0x543f0)');
  assert.deepEqual([b.texts.title.x, b.texts.title.y], [424, 178]);
  assert.deepEqual([a.texts.header.x, a.texts.header.y], [124, 93], 'W/2-76,H/2-27 (@0x5446c/@0x54470)');
  assert.deepEqual([b.texts.header.x, b.texts.header.y], [324, 213]);
  assert.deepEqual([a.texts.body.x, a.texts.body.y], [124, 115], 'W/2-76,H/2-5 (@0x544e0/@0x544e8)');
  assert.deepEqual([b.texts.body.x, b.texts.body.y], [324, 235]);
  assert.equal(a.texts.body.wrapWidth, 220, 'wrap 0xdc @0x544ec');
  assert.deepEqual([a.image.zoom.x, a.image.zoom.y], [225, 120], 'W/2+25,H/2 (@0x54548/@0x5454c)');
  assert.deepEqual([b.image.zoom.x, b.image.zoom.y], [425, 240]);
  assert.equal(a.image.zoom.dimAlpha, 0xbe, 'dim alpha @0x54508');
  assert.equal(a.image.zoom.topComp, 14, 'comp 14 on top @0x54564');
  assert.throws(() => buildRoP4CollectDetail({ endingId: 25, bank: [], tables: { endings: [], chars: [] }, list: [25] }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed (no default size)');
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. locked vs unlocked copy ---------------- */

test('locked ending: title + table2 copy, NO body, NO picture; unlocked: + body + picture record', () => {
  const bank = syntheticBank();
  setRoP4EndSwitch(bank, 0, 0); // id 0 locked for this test (the gallery test keeps it unread)
  const locked = buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 0, bank,
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(0),
  });
  assert.equal(locked.field, 0, 'GetSwitchEnd @0x90458 reads 0 (the READER decides)');
  assert.equal(locked.unlocked, false);
  assert.equal(roP4CollectDetailNumberText(0), '01.', 'sprintf "%02d." @0x539c0 (id+1, width 2)');
  assert.equal(locked.texts.title.text, `01.${CONTENT.endings[0].title}`, 'strcat CSV title +4 @0x53a08 (both states)');
  const e0cat = CONTENT.endings[0].category;
  assert.equal(e0cat, 2, 'ending 0 column 1 (served category)');
  assert.equal(locked.texts.header.text, CONTENT.chars[e0cat].job, 'table2 [0x1c] + cat*24 + 0xc @0x53a38 = chars[2].job');
  assert.equal(locked.texts.header.text, roP4CollectDetailLockedCopy(CONTENT.chars, e0cat));
  assert.equal(locked.texts.body.text, null, 'locked jumps to @0x53ddc (@0x53a40) — no [0xd0]; the [0xd8] null-read @0x54580 draws nothing');
  assert.equal(locked.image.tailU16, -1, 'ending 0 scene -1 (no art)');
  assert.equal(locked.image.compActive, false, 'comp 13 hidden @0x53fb0');
  assert.equal(locked.image.record, null);
  assert.equal(locked.image.zoomed, false);
  assert.deepEqual([locked.texts.title.colors.font, locked.texts.title.colors.outline], [0x00222222, 0x00cbc4ba]);
  assert.deepEqual([locked.texts.header.colors.font, locked.texts.header.colors.outline], [0x00260b00, 0x00645a4e]);
  assert.equal(ROP4_COLLECTDETAIL_COLORS.body.font, 0x00222222);
  assert.equal(ROP4_COLLECTDETAIL_COLORS.body.outline, 0x00948b7f);

  const open = planOf({ bank }); // ending 25, value 1 (unlocked)
  assert.equal(open.field, 1);
  assert.equal(open.unlocked, true);
  assert.equal(open.texts.title.text, `26.${CONTENT.endings[25].title}`);
  assert.equal(open.texts.header.text, CONTENT.chars[0].job, 'the [0xcc] store @0x53a3c is UNCONDITIONAL — the header shows unlocked too');
  assert.equal(open.texts.body.text, CONTENT.endings[25].dsc, 'unlocked description +12 -> [0xd0] @0x53a58');
  assert.equal(open.image.tailU16, 88);
  assert.equal(open.image.record, 'df619_0', 'LoadGbm(531+88) @0x540d4');
  assert.equal(open.image.compActive, true, 'comp 13 enabled @0x53a80..@0x53a88');
  assert.equal(open.image.zoomed, false);
  assert.match(open.image.pixelsFailClosed, /^df619_0: /);

  // A locked ART ending (id 6, tail 23): comp 13 stays hidden (the @0x53a40
  // jump skips the art block) — locked paints the copy and no picture.
  const lockedArt = buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 6, bank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1),
  });
  assert.equal(lockedArt.image.tailU16, 23, 'tailU16 carried as reader evidence');
  assert.equal(lockedArt.image.compActive, false, 'locked -> comp 13 hidden (art block skipped)');
  assert.equal(lockedArt.image.record, null);
  assert.equal(lockedArt.texts.header.text, CONTENT.chars[CONTENT.endings[6].category].job);
});

/* ---------------- 3. pixels: base 0, zoom paints dim + staged picture ------ */

test('unlocked base paints 0; zoomed paints the 0xbe dim + the staged df619_0 child (black opaque)', () => {
  const bank = syntheticBank();
  const base = planOf({ bank });
  const t0 = blankTarget();
  const r0 = paintRoP4CollectDetail(base, { target: t0, records: RECORDS });
  assert.equal(r0.paintedPixels, 0, 'base page: text is host-pass data, chrome unstaged, picture only in zoom');
  assert.equal(r0.dimmed, false);
  assert.equal(countRop4PaintedPixels(t0.data, 400 * 240), 0, 'blank canvas scores 0');

  const zoomed = planOf({ bank, zoomed: true });
  assert.equal(zoomed.image.zoomed, true, '[this+0x94] == 1');
  const t1 = blankTarget();
  const r1 = paintRoP4CollectDetail(zoomed, { target: t1, records: RECORDS });
  assert.equal(r1.dimmed, true);
  assert.equal(r1.dimAlpha, 0xbe);
  assert.equal(r1.picturePainted, true);
  assert.deepEqual(r1.placedAt, { x: 225, y: 120, w: 8, h: 10 }, 'top-left at W/2+25,H/2 (@0x54548/@0x5454c -> @0x9e7a8)');
  // The staged child expands to 28 opaque of 80 (52 key, 3 black-opaque).
  const rgba = expandStagedChild(DF619.doc.children[0]);
  let opaque = 0;
  for (let i = 0; i < 80; i += 1) if (rgba[i * 4 + 3] !== 0) opaque += 1;
  assert.equal(opaque, 28);
  assert.equal(r1.paintedPixels, 28, 'every non-key source pixel lands (key-only alpha)');
  assert.equal(countRop4PaintedPixels(t1.data, 400 * 240), 25, 'canvas counts the 25 non-black (black scores 0, dim scores 0)');
  // Black 0x0000 is OPAQUE: dark picture pixels land at full alpha (they
  // would carry the dim alpha 0xbe if the blit skipped them).
  let darkOpaque = 0;
  let exactBlack = 0;
  let dimOnly = 0;
  for (let i = 0; i < 400 * 240; i += 1) {
    const a = t1.data[i * 4 + 3];
    const s = t1.data[i * 4] + t1.data[i * 4 + 1] + t1.data[i * 4 + 2];
    if (a === 255 && s <= 30) darkOpaque += 1;
    if (a === 255 && s === 0) exactBlack += 1;
    if (a === 0xbe && s === 0) dimOnly += 1;
  }
  assert.equal(darkOpaque, 3, 'pack-4 black-opaque: 3 near-black picture pixels land at full alpha');
  assert.ok(exactBlack >= 1, 'at least one literal (0,0,0,255) picture pixel lands');
  assert.equal(dimOnly, 400 * 240 - 28, 'everything else is the 0xbe dim (fullscreen FillRect @0x54508)');
  assert.equal(r1.failClosedByCount, 20 + 11 + 1, '20 comps + 11 chrome + the picture record named');
});

/* ---------------- 4. zoom toggles on comp 13/14 (+ the @0x54140 gate) ------ */

test('comp 13 raises the zoom (dim toggles), the @0x54140 gate keeps only comp 14, comp 14 closes then pops', () => {
  const bank = syntheticBank();
  const ctl = controllerOf({ bank });
  const display = { w: 400, h: 240 };
  const d = ctl.detailPlan(display);
  const pic = d.comps.find((c) => c.comp === 13);
  const back = d.comps.find((c) => c.comp === 14);
  const zoomed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, display);
  assert.equal(zoomed.action, 'detail-picture');
  assert.equal(zoomed.record, 'df619_0');
  assert.equal(zoomed.sfx, null, 'no native SFX in @0x54120');
  assert.equal(ctl.snapshot().zoomed, true);
  const zd = ctl.detailPlan(display);
  assert.equal(zd.image.zoomed, true);
  const t1 = blankTarget();
  const r1 = paintRoP4CollectDetail(zd, { target: t1, records: RECORDS });
  assert.equal(r1.paintedPixels, 28, 'zoomed plan paints the picture');
  assert.equal(r1.dimmed, true, '... and the dim');
  // The zoom gate swallows everything but comp 14.
  const swallowed = ctl.tap(pic.rect.x + 4, pic.rect.y + 4, display);
  assert.equal(swallowed.action, 'none');
  assert.match(swallowed.note, /@0x54140/);
  const closed = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
  assert.equal(closed.action, 'detail-zoom-close', 'comp 14 dismisses the picture first (PD_FreePicture @0x54098)');
  assert.equal(ctl.snapshot().zoomed, false);
  const t0 = blankTarget();
  const r0 = paintRoP4CollectDetail(ctl.detailPlan(display), { target: t0, records: RECORDS });
  assert.equal(r0.paintedPixels, 0, 'unzoomed plan paints nothing again');
  assert.equal(r0.dimmed, false, 'the dim toggles off with the zoom');
  assert.equal(countRop4PaintedPixels(t0.data, 400 * 240), 0);
  const pop = ctl.tap(back.rect.x + 2, back.rect.y + 2, display);
  assert.deepEqual([pop.action, pop.verb, pop.sub], ['detail-back', 3, 8], 'second comp-14 tap pops ChangeFrame(3,8) @0x542e4');

  // No-art / locked rows: comp 13 takes no tap (@0x53fb0 hidden arm).
  const plain = createRoP4CollectDetailController({
    bank: syntheticBank(), endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(0), endingId: 0, caller: 8,
  });
  assert.equal(plain.detailPicture().action, 'none');
  assert.match(plain.detailPicture().note, /@0x53fb0/);
});

/* ---------------- 5. the seen-write: 2 iff 1, gallery repaints from it ----- */

test('open writes SetSwitchEnd(id,2) @0x5397c iff the switch was 1; the gallery repaint follows the reader', () => {
  const bank = syntheticBank(); // {0:1, 5:2, 6:1, 25:1, 36:2}
  const model = membersModel();
  const gallery = createRoP4GalleryController({ model, endingBank: bank, tab: 0 });
  const before = gallery.plan({ w: 400, h: 240 });
  assert.equal(before.cells[0].display.state, 1, 'id 0 value 1 paints state 1 (@0xd2f9c)');
  const tap = gallery.tapCell(0); // id 0: gallery writes 2 @0xd4c8c
  assert.equal(tap.markedSeen, true);
  assert.equal(getRoP4EndSwitch(bank, 0), 2);
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  assert.equal(detail.opened().markedSeen, false, 'the gallery tap already wrote 2 — PD_SetInfo @0x5397c (iff 1) sees 2');
  assert.equal(detail.opened().valueAfter, 2);
  const after = gallery.plan({ w: 400, h: 240 });
  assert.equal(after.cells[0].display.state, 0, 'the repaint follows the READER: id 0 now paints state 0 (@0xd2f28)');

  // Direct opens: 1 -> marked, 2/0 -> untouched (native fall-through arms).
  const b2 = syntheticBank();
  const unread = createRoP4CollectDetailController({
    bank: b2, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 25, caller: 8,
  });
  assert.equal(unread.opened().markedSeen, true, 'field 1 -> SetSwitchEnd(id,2) @0x92f7c @0x5397c');
  assert.equal(getRoP4EndSwitch(b2, 25), 2, 'the live gd+0x100 record carries the seen bit');
  const seen = createRoP4CollectDetailController({
    bank: b2, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(2), endingId: 36, caller: 8,
  });
  assert.equal(seen.opened().markedSeen, false, 'field 2 never re-writes (@0x5397c gate is == 1)');
  const b3 = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  const locked = createRoP4CollectDetailController({
    bank: b3, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 6, caller: 8,
  });
  assert.equal(locked.opened().markedSeen, false, 'locked (field 0): the open falls through without the write');
  assert.equal(getRoP4EndSwitch(b3, 6), 0, 'locked id stays 0 after opening its detail');
});

/* ---------------- 6. prev/next clamp to the active tab list ----------------- */

test('detail prev/next walk the caller tab list and CLAMP at both ends (@0xab980 MoveCur arms)', () => {
  const bank = syntheticBank(); // e02 [6:1, 18:0, 25:1, 35:0]
  const ctl = createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars, list: membersOf(1), endingId: 6, caller: 8, tab: 1, page: 0,
  });
  assert.equal(ctl.opened().markedSeen, true, 'opening id 6 (field 1) marks it');
  assert.deepEqual(membersOf(1), [6, 18, 25, 35], 'e02 active list = tab members (locked-inclusive, row order)');
  assert.equal(ctl.detailPrev().action, 'detail-refused', 'clamp at the tab head (no wrap, no cross-tab)');
  const head = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(head.prevActive, false, 'comp 11 dead at the head');
  assert.equal(head.nextActive, true);
  assert.equal(head.id, 6);
  const n1 = ctl.detailNext();
  assert.equal(n1.action, 'detail-next');
  assert.equal(n1.id, 18);
  assert.equal(n1.markedSeen, false, 'id 18 locked — nav lands without a write');
  const lockedPlan = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(lockedPlan.texts.body.text, null, 'the walk CAN land on a locked ending (locked page reachable)');
  assert.equal(lockedPlan.texts.header.text, CONTENT.chars[CONTENT.endings[18].category].job);
  const n2 = ctl.detailNext();
  assert.equal(n2.id, 25);
  assert.equal(n2.markedSeen, true, 'id 25 unread — PD_SetInfo @0x5397c marks on nav');
  assert.equal(getRoP4EndSwitch(bank, 25), 2);
  const n3 = ctl.detailNext();
  assert.equal(n3.id, 35);
  assert.equal(n3.markedSeen, false, 'id 35 locked — no write');
  assert.equal(ctl.detailNext().action, 'detail-refused', 'clamp at the tab tail');
  const tail = ctl.detailPlan({ w: 400, h: 240 });
  assert.equal(tail.nextActive, false, 'comp 12 dead at the tail');
  assert.equal(tail.prevActive, true);
  const p1 = ctl.detailPrev();
  assert.equal(p1.id, 25);
  assert.equal(p1.markedSeen, false, 'id 25 already seen — no re-write');
  assert.equal(p1.sfx, null, 'no SFX on the walk');
});

/* ---------------- 7. back pops to the gallery, same tab/page ---------------- */

test('back pops ChangeFrame(3,8) to the gallery with the same tab/page; close goes TopState (4,2)', () => {
  const bank = syntheticBank();
  const model = membersModel();
  const gallery = createRoP4GalleryController({ model, endingBank: bank, tab: 1 });
  const snapBefore = gallery.snapshot();
  assert.deepEqual(snapBefore, { tab: 1, page: 0, pageCount: 1 });
  const tap = gallery.tapCell(0); // filtered e02 list [6, 25] (bank {6:1, 25:1}) -> id 6
  assert.equal(tap.id, 6);
  const switched = [];
  const detail = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8,
    tab: tap.detail.tab, page: tap.detail.page,
    changeFrame: (v, s) => switched.push([v, s]),
  });
  detail.detailNext(); // walk to 18 (proves the gallery context, not the walk position, returns)
  const back = detail.detailBack();
  assert.deepEqual([back.action, back.verb, back.sub, back.screen], ['detail-back', 3, 8, 'ColEnd']);
  assert.equal(back.tab, 1, 'same tab returns');
  assert.equal(back.page, 0, 'same page returns');
  assert.equal(back.sfx, null);
  assert.deepEqual(switched.at(-1), [3, 8]);
  assert.deepEqual(gallery.snapshot(), snapBefore, 'the gallery ctl is untouched — its repaint follows the reader');
  const repaint = gallery.plan({ w: 400, h: 240 });
  assert.equal(repaint.cells[0].display.state, 0, 'id 6 marked seen by the open — paints state 0 now');

  const closer = createRoP4CollectDetailController({
    bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: membersOf(1), endingId: 25, caller: 8, changeFrame: (v, s) => switched.push([v, s]),
  });
  const close = closer.detailClose();
  assert.deepEqual([close.action, close.verb, close.sub], ['detail-close', 4, 2], 'comp 15 -> (4,2) @0x542a8');
  assert.deepEqual(switched.at(-1), [4, 2]);
});

/* ---------------- 8. missing records fail closed by name (dim-only zoom) --- */

test('missing picture records (df554_0/df589_0) name the record and paint the dim only', () => {
  for (const [endingId, record] of [[6, 'df554_0'], [18, 'df589_0']]) {
    const bank = syntheticBank();
    setRoP4EndSwitch(bank, endingId, 2); // unlocked, so the art arm runs
    const plan = buildRoP4CollectDetail({
      w: 400, h: 240, endingId, bank,
      tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1), zoomed: true,
    });
    assert.equal(plan.image.record, record, `LoadGbm(531+${plan.image.tailU16}) @0x540d4`);
    assert.equal(plan.image.compActive, true);
    assert.match(plan.image.pixelsFailClosed, new RegExp(`^${record}: `), 'the record is NAMED with its pixels unstaged');
    const target = blankTarget();
    const receipt = paintRoP4CollectDetail(plan, { target, records: RECORDS }); // no bytes for this record
    assert.equal(receipt.picturePainted, false);
    assert.equal(receipt.paintedPixels, 0, 'no guessed pixels');
    assert.equal(receipt.dimmed, true, 'the decoded 0xbe dim still paints (it is not staged art)');
    assert.equal(countRop4PaintedPixels(target.data, 400 * 240), 0, 'dim-only canvas scores 0');
  }
});

/* ---------------- 9. the full @0x54120 table at the live halves ------------- */

test('tap(x,y,{w,h}) routes nav/paging/prev/next/picture/back/close with NO sfx on any arm', () => {
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    const switched = [];
    const ctl = createRoP4CollectDetailController({
      bank: syntheticBank(), endings: CONTENT.endings, chars: CONTENT.chars,
      list: membersOf(1), endingId: 25, caller: 8, tab: 1, page: 0,
      changeFrame: (v, s) => switched.push([v, s]),
    });
    const plan = ctl.detailPlan(display);
    const at = (comp, dx = 3, dy = 3) => {
      const c = plan.comps.find((k) => k.comp === comp);
      return ctl.tap(c.rect.x + dx, c.rect.y + dy, display);
    };
    assert.deepEqual([at(4).verb, at(4).frame], [5, 4], 'comp 4 -> ProfileBase (5,4) @0x541d8');
    assert.deepEqual([at(5).verb, at(5).frame], [5, 7], 'comp 5 -> Keyword (5,7) @0x541ec');
    assert.deepEqual([at(6).verb, at(6).frame], [5, 8], 'comp 6 -> ColEnd (5,8) @0x54290');
    assert.deepEqual([at(7).verb, at(7).frame], [5, 9], 'comp 7 -> Mission (5,9) @0x542d0');
    assert.equal(at(9).action, 'none', 'comp 9 paging arm @0x541b4 refused by name (UNDECODED walk)');
    assert.equal(at(10).action, 'none', 'comp 10 paging arm @0x541b4 refused by name');
    assert.equal(at(11).action, 'detail-prev', 'comp 11 prev @0x542b8');
    assert.equal(at(12).action, 'detail-next', 'comp 12 next @0x54264');
    assert.equal(at(13).action, 'detail-picture', 'comp 13 picture @0x54208');
    assert.equal(at(14).action, 'detail-zoom-close', 'comp 14 dismisses the zoom (@0x54098)');
    assert.equal(ctl.tap(1, 235, display).action, 'none', 'empty space hits nothing');
    // Every arm above returned sfx: null (collectdetail.md §4: no native SFX).
    for (const comp of [4, 5, 6, 7]) assert.equal(at(comp).sfx, null, `comp ${comp} adds no SFX`);
    assert.equal(plan.comps.find((k) => k.comp === 8).rect, null,
      'comp 8 (04_c_titlbg) is frameless chrome — untappable, inert @0x54200');
    assert.equal(at(15).action, 'detail-close', 'comp 15 close @0x542a8 (ends the session)');
    assert.deepEqual(switched.at(-1), [4, 2]);
  }
  assert.deepEqual([ROP4_COLLECTDETAIL_FRAME.verb, ROP4_COLLECTDETAIL_FRAME.frame], [2, 6]);
  assert.equal(ROP4_COLLECTDETAIL_FRAME.ctor, '0x54e88');
  assert.equal(ROP4_COLLECTDETAIL_FRAME.alloc, 0xe8);
});

/* ---------------- 10. plan-shape invariants + fail-closed names ------------- */

test('plan shape frozen; every unstaged surface named; prerender opaque black', () => {
  const plan = planOf();
  assert.equal(plan.kind, 'rop4-collectdetail');
  assert.equal(plan.uiScene, '6_COLLEC_DTAIL');
  assert.deepEqual(plan.prerender, { fill: 0xff000000, addr: plan.prerender.addr });
  assert.match(plan.prerender.addr, /@0x533a4/);
  assert.deepEqual(plan.back, { comp: 14, verb: 3, sub: 8, via: plan.back.via, artFailClosed: plan.back.artFailClosed });
  assert.match(plan.back.via, /@0x542e4/);
  assert.deepEqual(plan.close.verb, 4);
  assert.deepEqual(plan.close.sub, 2);
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    image: plan.image.pixelsFailClosed,
  });
  for (const label of ['04_c_detailbg', '04_c_chain', '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss',
    '04_c_titlbg', '04_c_nextp', '04_c_prep', '04_c_tnextp', '04_c_tprep', '04_c_pic', '04_c_back',
    '00_c_close', '04_c_prep02', '04_c_prep03', 'tag_GbmData_for_UI', 'df619_0']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.texts.title) && Object.isFrozen(plan.image), 'plans are frozen values');
  assert.throws(() => buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 0, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: membersOf(1),
  }), /not in the caller tab list/, 'ending outside the list fails closed (no cross-tab)');
  assert.throws(() => buildRoP4CollectDetail({
    w: 400, h: 240, endingId: 40, bank: syntheticBank(),
    tables: { endings: CONTENT.endings, chars: CONTENT.chars }, list: [40],
  }), /outside 0\.\.39/, 'id guard @0x92f84');
  assert.throws(() => paintRoP4CollectDetail(planOf(), {}), /target/, 'no target -> fail closed');
});
