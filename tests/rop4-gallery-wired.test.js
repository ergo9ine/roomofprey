/** RoP4 gallery WIRED: paint (src/render/rop4/gallery.js) + touch (src/ui/rop4/
 *  gallery.js) against the native ColEnd (frame 8) contract — per-cell state
 *  1/0/4 from `GetSwitchEnd @0x90458` exactly as `CE_PageComponentSet @0xd2eb0`,
 *  12 cells/page comps 0x11..0x1c at the scene-8 blob positions resolved on the
 *  LIVE halves (never baked), tabs 9..12 -> CE_TabInit modes with title
 *  strings 198..201 and tab-release SFX 1622,
 *  the "n/m" count at live W/2-0x50, H/2-0x2d (@0xd3a6c/@0xd3a74), the
 *  achievement bar through the gauges job's planAchievementBarForFrame('colend',
 *  ...), and the cell-tap seen-write `SetSwitchEnd(id,2) @0xd4c8c` through the
 *  model. Art fail-closed by name: the UI-auto namespace (uiart.md §5) stages
 *  none of the gallery sprites, so the plan names them and paints NOTHING —
 *  a blank bank scores 0 pixels and even a full page only adds the bar.
 *
 *  Synthetic gd+0x100 bank: ids 0=1, 5=2, 29=3 (+ clear id 6=1 for the
 *  re-filter). No image is opened anywhere; no browser run; no git.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4GalleryPage,
  paintRoP4GalleryPage,
  hitRoP4Gallery,
  GALLERY_SCENE8_BLOBS,
  ROP4_CE_TAB_BUTTONS,
  ROP4_GALLERY_COUNT_OFFSET,
} from '../src/render/rop4/gallery.js';
import { createRoP4GalleryController } from '../src/ui/rop4/gallery.js';
import { createRoP4CollectDetailController } from '../src/ui/rop4/collectdetail.js';
import {
  buildRoP4CollectionModel,
  getRoP4EndSwitch,
  setRoP4EndSwitch,
  ROP4_ENDING_BANK_BYTES,
} from '../src/render/rop4/collection.js';
import { ROP4_GALLERY_TABS as TITLEFLOW_TABS } from '../src/game/rop4/titleflow.js';
import { SCREEN_ROP4, UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import { expandStagedChild } from '../src/render/rop4/images.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const fillRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2186_0.json'), 'utf8')).children[0]);
const tailRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2187_0.json'), 'utf8')).children[0]);
// [rop4-parity-saves] segment 0 of the frame bars is the df2185_0 head cap (CE_DrawAchievement @0xd3738; Unicorn: tests/rop4-parity-saves-achievement.test.js)
const headRgba = expandStagedChild(JSON.parse(fs.readFileSync(path.join(IMG, 'df2185_0.json'), 'utf8')).children[0]);

function blankScreen(w = SCREEN_ROP4.w, h = SCREEN_ROP4.h) {
  return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
}

/** Synthetic live gd+0x100 bank through the model's own writer (@0x8fe70 arith). */
function syntheticBank() {
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  setRoP4EndSwitch(bank, 0, 1); // unseen death -> art state 1
  setRoP4EndSwitch(bank, 5, 2); // seen death    -> art state 0
  setRoP4EndSwitch(bank, 29, 3); // value 3       -> art state 4
  setRoP4EndSwitch(bank, 6, 1); // clear (cat 1)  — hidden by the deaths32 filter
  return bank;
}

function emptyModel() {
  return buildRoP4CollectionModel({
    endings: CONTENT.endings,
    endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0),
  });
}

/* ---------------- 1. the page, two display sizes, reader-decided states ---------------- */

test('page at 400x240: cells 0/5/29/6 list in row order with art states 1/0/4, no titles, count at live halves', () => {
  const bank = syntheticBank();
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, page: 0, display: { w: 400, h: 240 } });
  assert.deepEqual(plan.list, [0, 5, 6, 29], 'filtered-unlocked list in row order (CE_GetAttainmentCnt @0xd31bc loop)');
  assert.equal(plan.cells.length, 12, '12 cells/page (mov #0xc @0xd2ee8)');
  const byCell = Object.fromEntries(plan.cells.map((c) => [c.cell, c]));
  assert.equal(byCell[0].id, 0);
  assert.equal(byCell[0].display.state, 1, 'value 1 -> comp state 1 (cmp #1 @0xd2f9c)');
  assert.equal(byCell[1].id, 5);
  assert.equal(byCell[1].display.state, 0, 'value 2 -> state 0 (@0xd2f28 -> @0xd3038)');
  assert.equal(byCell[2].id, 6);
  assert.equal(byCell[2].display.state, 1);
  assert.equal(byCell[3].id, 29);
  assert.equal(byCell[3].display.state, 4, 'value 3 -> state 4 (@0xd2f40, r2=#4 @0xd2f34)');
  for (let k = 4; k < 12; k += 1) {
    assert.equal(byCell[k].id, null, 'page past the list: HIDDEN sprite, no placeholder (@0xd2e64)');
    assert.equal(byCell[k].hidden, true);
  }
  for (const c of plan.cells) {
    assert.equal(c.title, null, 'the native paints NO title on a cell — nothing invented');
    assert.ok(c.artFailClosed.includes('tag_GbmData_for_UI') || c.hidden, 'cell art fails closed by NAME (unstaged UI-auto namespace)');
  }
  assert.ok(!/title/.test(JSON.stringify(plan.cells.map((c) => c.display))), 'no title survives on any cell display');
  // Count "n/m" at the LIVE halves (device-derived, @0xd3a6c/@0xd3a74).
  assert.equal(plan.countText.text, '4/40', '[this,#0x88]/[this,#0x9a] of the all-tab');
  assert.equal(plan.countText.x, 400 / 2 - ROP4_GALLERY_COUNT_OFFSET.x);
  assert.equal(plan.countText.y, 240 / 2 - ROP4_GALLERY_COUNT_OFFSET.y);
  // Bar from the existing gauges-job plan, keyed to the live pair.
  assert.equal(plan.achievement.scalar, 4);
  assert.equal(plan.achievement.total, 40);
  assert.match(plan.achievement.drawOrder, /@0xd3be8/);
});

test('page at 480x270: every rect re-derives from the LIVE halves — nothing baked', () => {
  const bank = syntheticBank();
  const small = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { w: 400, h: 240 } });
  const big = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { w: 480, h: 270 } });
  assert.equal(small.cells[0].rect.x, 115, 'cell0 X = -85 + 0 + trunc(50*400/100)');
  assert.equal(small.cells[0].rect.y, 98, 'cell0 Y = -22 + 0 + trunc(50*240/100)');
  assert.equal(big.cells[0].rect.x, -85 + Math.trunc(50 * 480 / 100));
  assert.equal(big.cells[0].rect.y, -22 + Math.trunc(50 * 270 / 100));
  assert.notEqual(small.cells[0].rect.x, big.cells[0].rect.x, 'the same cell lands elsewhere at another size — live halves, not a baked pair');
  assert.equal(big.countText.x, 480 / 2 - 0x50);
  assert.equal(big.countText.y, 270 / 2 - 0x2d);
  assert.notEqual(small.countText.x, big.countText.x);
  assert.throws(() => buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3 }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed (no default size)');
});

/* ---------------- 2. tabs re-filter; seen-write; CollectDetail STATE ---------------- */

test('tab tap re-filters: deaths32 keeps ids 0,5,29 only; count becomes 3/32; title strings 198..201, release SFX 1622', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const hit = ctl.tapTab(10); // CE_TabInit: button 10 -> tab 0
  assert.equal(hit.tab, 0);
  assert.equal(hit.sfx, 1622, 'every tab release plays SFX 1622 (ColEnd::onReleasedComponent @0xd44ec)');
  assert.equal(hit.stringId, 199, 'the title getString id stays 199');
  assert.match(hit.via, /CE_TabInit @0xd4228/);
  const plan = ctl.plan({ w: 400, h: 240 });
  assert.deepEqual(plan.list, [0, 5, 29], 'the clear id 6 is filtered out (cat==1 arm @0xd3458 keeps it for e02 only)');
  assert.equal(plan.cells[3].id, null);
  assert.equal(plan.countText.text, '3/32');
  assert.equal(plan.achievement.total, 32);
  for (const t of ROP4_CE_TAB_BUTTONS) {
    assert.equal(t.stringId, 198 + (t.button - 9), 'title getString ids 198..201 (@0xd4320/@0xd4308/@0xd42f0/@0xd4258)');
    assert.equal(t.sfx, 1622, 'tab-release SFX 1622, not the string id');
  }
  assert.deepEqual(
    TITLEFLOW_TABS.map((t) => [t.button, t.tab, t.sfx]),
    ROP4_CE_TAB_BUTTONS.map((t) => [t.button, t.tab, t.stringId]),
    'titleflow (getString ids) and the paint share ONE CE_TabInit contract',
  );
  // Move BACK means: restoring `sfx: 198..201` in the paint makes the two
  // sfx columns diverge from titleflow's string ids and the tabs go silent.
});

test('cell tap marks SEEN: value-1 cell writes 2 into the bank (@0xd48f4 gate -> @0xd4c8c); value-2/3 cells keep the bank', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 0 });
  const tap = ctl.tapCell(0); // list[0] = id 0, value 1
  assert.equal(tap.action, 'collect-detail');
  assert.equal(tap.id, 0);
  assert.equal(tap.markedSeen, true);
  assert.equal(tap.valueBefore, 1);
  assert.equal(tap.valueAfter, 2, 'SetSwitchEnd(id,2) through the model');
  assert.equal(getRoP4EndSwitch(bank, 0), 2, 'the live gd+0x100 record carries the seen bit');
  const again = ctl.tapCell(1); // id 5, value 2 -> gate @0xd48f4 fails, no write
  assert.equal(again.markedSeen, false);
  assert.equal(again.valueAfter, 2);
  const three = ctl.tapCell(2); // id 29, value 3 -> no write either
  assert.equal(three.markedSeen, false);
  assert.equal(getRoP4EndSwitch(bank, 29), 3);
  const re = ctl.plan({ w: 400, h: 240 });
  assert.equal(re.cells[0].display.state, 0, 'the repaint follows the READER: id 0 now paints state 0');
  // CollectDetail (2,6) is LIVE here (collectDetail-build.md): the tap
  // returns the detail route — ending id + the caller tab's ACTIVE list +
  // the live bank — for createRoP4CollectDetailController. Move BACK means:
  // restoring `paintFailClosed` re-swallows the tap (the gallery repaints,
  // the detail never opens — collectdetail.md §5).
  assert.deepEqual(tap.changeFrame, [2, 6]);
  assert.equal(tap.detail.screen, 'CollectDetail');
  assert.equal(tap.detail.caller, 8, 'Init arm 3 (caller frame 8 ColEnd) @0x54a30');
  assert.equal(tap.detail.endingId, 0);
  assert.deepEqual([...tap.detail.list], [...emptyModel().tabs[0].members], 'active tab list = tab members (detail prev/next clamp to it)');
  assert.equal(tap.detail.listIndex, 0, 'id 0 heads the e01 members');
  assert.equal(tap.detail.tab, 0);
  assert.equal(tap.detail.page, 0);
  assert.equal(tap.detail.bank, bank, 'the LIVE gd+0x100 record rides the route (shared ref)');
  assert.ok(!('paintFailClosed' in tap), 'the named fail-closed is replaced by the live route');
  assert.match(tap.detail.via, /PD_SetInfo @0x53558/);
  const opened = createRoP4CollectDetailController({
    bank: tap.detail.bank, endings: CONTENT.endings, chars: CONTENT.chars,
    list: tap.detail.list, endingId: tap.detail.endingId, caller: 8, tab: tap.detail.tab, page: tap.detail.page,
  });
  assert.equal(opened.snapshot().endingId, 0);
  assert.equal(opened.opened().markedSeen, false, 'the gallery tap already wrote 2 — the PD_SetInfo open (@0x5397c iff 1) sees 2');
});

test('nav comps answer with the named sibling frames; back pops to the title root; pages refuse out of range', () => {
  const bank = syntheticBank();
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const pro = ctl.tapNav(4);
  assert.deepEqual([pro.verb, pro.frame, pro.screen], [5, 4, 'ProfileBase'], 'comp 4 -> ProfileBase (5,4) @0xd4588');
  assert.match(pro.via, /@0xd4588/);
  const key = ctl.tapNav(5);
  assert.deepEqual([key.verb, key.frame, key.screen], [5, 7, 'Keyword'], 'comp 5 -> Keyword (5,7) @0xd4598');
  const miss = ctl.tapNav(7);
  assert.deepEqual([miss.verb, miss.frame, miss.screen], [5, 9, 'Mission'], 'comp 7 -> Mission (5,9) @0xd45a8');
  assert.equal(ctl.tapNav(6).action, 'noop', 'comp 6 = self no-op');
  const back = ctl.tapBack();
  assert.equal(back.verb, 4, 'back comp 0x1d -> TopState(4,0) @0xd4548 — to the title');
  assert.match(back.via, /@0xd4544/);
  assert.equal(ctl.tapPage(0xd).action, 'page-refused', '1-page list: next refuses (no wrap, no clamp)');
  assert.equal(ctl.tapPage(0xe).action, 'page-refused', 'prev below page 0 refuses');
});

/* ---------------- 3. geometry provenance: re-walk the staged blob ---------------- */

test('scene-8 blob cells re-walked from record df1882_0 match the table the paint embeds', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map();
  for (const [comp, cell] of Object.entries(GALLERY_SCENE8_BLOBS.cells)) want.set(Number(comp), cell);
  for (const c of GALLERY_SCENE8_BLOBS.cellComps) want.set(c.comp, c);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1; p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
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
      if (s === 8 && want.has(c)) seen.set(c, { at, label, x, y, wp, hp, art, frames });
    }
  }
  assert.equal(p, blob.length, 'exact-EOF walk');
  assert.equal(seen.size, 12 + 15, 'all 27 cited comps found in scene 8');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp.toString(16)} blob offset`);
    assert.equal(got.label, cell.label);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp.toString(16)} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp.toString(16)} state cell`);
  }
});

/* ---------------- 4. pixels: only the bar paints; blank canvas scores 0 ---------------- */

test('blank bank: the page paints ZERO pixels and every surface fails closed by name', () => {
  const plan = buildRoP4GalleryPage({
    model: emptyModel(), endingBank: new Array(ROP4_ENDING_BANK_BYTES).fill(0), tab: 3, display: { ...SCREEN_ROP4 },
  });
  assert.equal(plan.list.length, 0);
  assert.equal(plan.countText.text, '0/40');
  assert.equal(plan.achievement.budget, 0);
  const target = blankScreen();
  const receipt = paintRoP4GalleryPage(plan, { target }); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height), 0, 'blank canvas scores 0');
});

test('full page: exactly the bar strips land — cells/tabs/nav/back/chrome add NO invented pixels', () => {
  const bank = syntheticBank();
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display: { ...SCREEN_ROP4 } });
  const target = blankScreen();
  const receipt = paintRoP4GalleryPage(plan, { target, fillRgba, tailRgba, headRgba });
  assert.equal(plan.achievement.budget, receipt.bar.budget);
  assert.equal(countRop4PaintedPixels(target.data, target.width * target.height),
    plan.achievement.budget * 12, 'pixels == budget columns x 12 rows — nothing else painted');
  assert.throws(() => paintRoP4GalleryPage(plan, { target: blankScreen() }),
    /fill and tail pixel bytes/, 'a non-empty bar without the staged strips fails closed (no guessed pixels)');
  const names = JSON.stringify({
    fail: plan.chromeFailClosed,
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => t.artFailClosed),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
  });
  for (const art of ['04_c_endbg', '04_c_chain', '04_c_scrollbar', '04_c_end01', '04_c_tep_all', '04_c_m_pro', '00_c_close']) {
    assert.ok(names.includes(art), `${art} named in the fail-closed set`);
  }
});

/* ---------------- 5. hit test on the live plan ---------------- */

test('hit test: tab button, cell and back resolve from the LIVE rects (inclusive AABB @0x97e24)', () => {
  const bank = syntheticBank();
  const display = { w: 400, h: 240 };
  const plan = buildRoP4GalleryPage({ model: emptyModel(), endingBank: bank, tab: 3, display });
  const tab = plan.tabs.find((t) => t.button === 12);
  assert.deepEqual(hitRoP4Gallery(plan, tab.rect.x + 5, tab.rect.y + 5), { kind: 'tab', button: 12, comp: 12 });
  const cell = plan.cells[1];
  assert.deepEqual(hitRoP4Gallery(plan, cell.rect.x + 1, cell.rect.y + 1), { kind: 'cell', cell: 1, comp: cell.comp, id: cell.id });
  assert.equal(hitRoP4Gallery(plan, plan.back.rect.x + 2, plan.back.rect.y + 2).kind, 'back');
  const ctl = createRoP4GalleryController({ model: emptyModel(), endingBank: bank, tab: 3 });
  const res = ctl.tap(cell.rect.x + 1, cell.rect.y + 1, display);
  assert.equal(res.action, 'collect-detail', 'a tap routes through the plan to the model write');
  assert.equal(res.id, 5, 'cell 1 = id 5');
  assert.equal(res.markedSeen, false, 'value 2 stays 2 (gate @0xd48f4)');
});
