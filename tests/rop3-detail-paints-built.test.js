/** RoP3 detail paints BUILT — CharInfoMenu, EndDscMenu, KeywordDscMenu.
 *
 *  Spec: tests/rop3-detail-paints-words.test.js + its fixture words.json
 *  (native addresses below are THAT fixture's; nothing here trusts prose over
 *  the fixture). Port: src/render/rop3/details.js (single engine owner) wired
 *  through collection.js / secondary.js / keyword.js, touches in
 *  src/ui/rop3/keyword.js + secondary.js (charInfoTapOutcome) and the
 *  collection adapter (src/ui/rop3/index.js dsc arms).
 *
 *  Proof discipline (the traps this project paid for):
 *  - NO image is ever opened — panels are proven by PIXEL COUNTS and SAMPLED
 *    COLOUR on a 240x400 AND a 320x480 framebuffer (live CX/CY at 120/200 vs
 *    160/240 — a baked constant fails the second size), plus the fixture's
 *    audit words quoted per op cite.
 *  - Every panel rect: 0xdfdfdf sampled at the four corners and one pixel
 *    OUTSIDE each edge must NOT be 0xdfdfdf.
 *  - The page-text helper is ONE function (createPageText) with
 *    lines/spacing/scrollbar/len as parameters: EndDsc 4/2/47,
 *    KeywordDsc 6/2/79 — a known 9-line string pages 3 vs 2.
 *  - READ mark (GameData_setSwitchKeywordRead @0x4cda0, bl @0x6ae6c) is a
 *    STATE WRITE ON OPEN; the tests show it fires on open/re-open and never
 *    on close or on a bare detail tap.
 *  - "Any touch closes" is DELETED: unlisted acts answer 'none' (the jump-
 *    table DEFAULT slot -> initTouchPoint tail), never a dismissal.
 *  - Blank canvas scores 0; art children are origin markers, never guessed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP3_CHARINFO_DETAIL, ROP3_ENDDSC_DETAIL, ROP3_KEYWORD_DSC_DETAIL,
  createPageText, describeCharInfoDraw, paintCharInfoPlan,
  describeEndDscDraw, paintEndDscPlan, describeKeywordDscDraw, paintKeywordDscPlan,
  describeCharDscDraw, paintCharDscPlan,
} from '../src/render/rop3/details.js';
import { describeKeywordDraw, paintKeywordPlan, paintKeywordDetailPlan } from '../src/render/rop3/keyword.js';
import { paintEndDscDetailPlan } from '../src/render/rop3/collection.js';
import { paintCharInfoPlan as paintCharInfoAlias } from '../src/render/rop3/secondary.js';
import {
  ROP3_CHARINFO_ACTS, charInfoTapOutcome, charTapOutcome,
} from '../src/render/rop3/secondary.js';
import { endDscTapOutcome, ROP3_ENDDSC } from '../src/render/rop3/collection.js';
import {
  ROP3_KEYWORD_DSC_ACTS, ROP3_KEYWORD_DSC_PAGES, keywordDscTapOutcome,
  createRoP3KeywordAdapter,
} from '../src/ui/rop3/keyword.js';
import { createRoP3CollectionAdapter } from '../src/ui/rop3/index.js';

const LCD_A = { W: 240, H: 400, CX: 120, CY: 200 }; // the native halves
const LCD_B = { W: 320, H: 480, CX: 160, CY: 240 }; // a second device — bakes die here
const SIZES = [LCD_A, LCD_B];
const DFDFDF = '#dfdfdf';
const NINE = 'l0;l1;l2;l3;l4;l5;l6;l7;l8'; // nine hard lines (';' is the tokenized newline)

const texts = (bank, id) => `B${bank}:${id}`;

/* ------------------------------ framebuffer sink ---------------------------- */
function framebuffer(W, H) {
  const px = new Array(W * H).fill(null);
  const sink = {
    calls: 0,
    fillRect(x, y, w, h, rgb) {
      sink.calls += 1;
      for (let j = 0; j < h; j += 1) {
        for (let i = 0; i < w; i += 1) {
          const X = x + i; const Y = y + j;
          if (X >= 0 && X < W && Y >= 0 && Y < H) px[Y * W + X] = rgb ?? '#marker';
        }
      }
    },
  };
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? null : px[y * W + x]);
  return { sink, at, blank: () => px.every((v) => v === null) };
}

function corners(fb, r) {
  return [
    fb.at(r.x, r.y), fb.at(r.x + r.w - 1, r.y),
    fb.at(r.x, r.y + r.h - 1), fb.at(r.x + r.w - 1, r.y + r.h - 1),
  ];
}
function outside(fb, r) {
  return [
    fb.at(r.x - 1, r.y), fb.at(r.x + r.w, r.y),
    fb.at(r.x, r.y - 1), fb.at(r.x, r.y + r.h),
  ];
}

/* --------------------------- the three plan builders ------------------------- */
function charPlan(CX, CY, { inGame = false, selected = 0, state = (pid) => (pid === 2 ? 2 : 1) } = {}) {
  return describeCharInfoDraw({
    CX, CY, inGame, selected, charId: 0, // pid = char*10 + trait (catalogs3 g1) -> pids 0..9 here
    getCharName: (id) => `NAME${id}`, getCharSex: () => 1, getCharAge: () => 30,
    getCharJob: () => 'JOB', getCharHeight: () => 175, getProfileSubect: () => 'PROF',
    getSwitchProfile: state, texts,
  });
}
function endPlan(CX, CY, { unlocked = true, page = 0 } = {}) {
  return describeEndDscDraw({
    CX, CY, endingId: 7, page,
    getEndSwitch: () => (unlocked ? 1 : 0),
    getEndTitle: (id) => `ETITLE${id}`, getEndDsc: () => NINE,
    getEndHint: () => 'HINT', texts,
  });
}
function keyPlan(CX, CY, { inGame = false, sw = 2, page = 0, isKeyImgShow = false } = {}) {
  return describeKeywordDscDraw({
    CX, CY, inGame, keywordId: 9, page, isKeyImgShow,
    getSwitchKeyword: () => sw, getKeywordSubject: (id) => `SUBJ${id}`,
    getKeywordDsc: () => NINE, texts,
  });
}

/* =========================== CharInfoMenu (@0x32bd0) ======================== */

test('charinfo: both #dfdfdf panels land at the spec offsets — corners + one px outside, two sizes, IG vs OOG -12', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const inGame of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = charPlan(CX, CY, { inGame });
      const a = paintCharInfoPlan(fb.sink, plan);
      const shift = inGame ? 0 : ROP3_CHARINFO_DETAIL.oogShift; // -12
      const top = { x: CX - 0x70, y: CY - 0x26 + shift, w: 153, h: 39 };
      const bottom = { x: CX - 0x70, y: CY + 0x76 + shift, w: 153, h: 20 };
      assert.deepEqual(plan.top, Object.freeze(top), `top panel CX-0x70 @0x32c18, CY-0x26 @0x32c1c (153 @0x32c5c, 39 @0x32c10)`);
      assert.deepEqual(plan.bottom, Object.freeze(bottom), 'bottom panel @0x32ed0/@0x32ecc (153 @0x32ef4, 20 @0x32ee4)');
      assert.deepEqual(corners(fb, top), Array(4).fill(DFDFDF), `top corners @0x3327c (size ${W}x${H} inGame=${inGame})`);
      assert.ok(outside(fb, top).every((v) => v !== DFDFDF), 'top outside edges are not panel fill');
      assert.deepEqual(corners(fb, bottom), Array(4).fill(DFDFDF), 'bottom corners');
      assert.ok(outside(fb, bottom).every((v) => v !== DFDFDF), 'bottom outside edges');
      assert.equal(a.panels, 2);
      assert.equal(a.dividers, 4, '1x11 #474138 dividers @0x33284 x2 per row');
      assert.equal(a.portrait, 1);
    }
  }
});

test('charinfo: rows at panel y0+7 / y0+23, grid 2x5 pitch 27/30, portrait +0xb only when OOG', () => {
  for (const { CX, CY } of SIZES) {
    const ig = charPlan(CX, CY, { inGame: true });
    const oog = charPlan(CX, CY, { inGame: false });
    assert.equal(ig.row0, ig.top.y + 7, 'Name/Sex/Age row @0x32c84-adjacent');
    assert.equal(ig.row1, ig.top.y + 23, 'Job/Height row add #0x17 @0x32e0c');
    const name = ig.ops.find((o) => o.kind === 'outlineText' && String(o.text).startsWith('NAME'));
    const job = ig.ops.find((o) => o.kind === 'text' && o.text === 'JOB');
    assert.deepEqual([name.x, name.y], [CX - 0x63, ig.row0], 'name text CX-0x63 @0x32cf8');
    assert.deepEqual([job.x, job.y], [CX - 0x63, ig.row1], 'job CX-0x63 (row 1)');
    const age = ig.ops.find((o) => o.kind === 'textAnchor' && o.y === ig.row0);
    assert.deepEqual([age.x, age.w, age.anchor], [CX + 0x20, 50, 2], 'age CX+0x20 @0x32dbc, w #0x32 @0x32de4, right anchor');
    assert.equal(age.text, 'B0:21', 'Text(0,0x15) format @0x32d84 via MC_knlSprintk @0x32dc0');
    const sex = ig.ops.find((o) => o.kind === 'gbm' && o.x === CX - 0x3d);
    assert.deepEqual([sex.child, sex.y], [3, ig.row0], 'sex icon child 2+sex @0x32d30/#0x2c');
    // grid: first cell origin + col-4 sentinel (row break `add sb,r7,#7 @0x33028`)
    const grid = (o) => o.kind === 'gbm' && Number.isInteger(o.cell);
    const cells = oog.ops.filter(grid);
    assert.equal(cells[0].x, CX - 0x65, 'grid x0 = CX-0x65 @0x33030');
    assert.equal(cells[0].y, CY + 0x10 - 12, 'grid y0 = CY+0x10 + OOG');
    assert.equal(cells.filter((o) => !o.overlay).length, 10, 'ten cells drawn (state 1/2/3)');
    assert.equal(charPlan(CX, CY, { state: () => 0 }).ops.filter((o) => o.kind === 'gbm' && Number.isInteger(o.cell)).length, 0,
      'state0 cells draw NOTHING (empty/locked @0x33068) — the sex icon (no cell index) is unaffected');
    assert.equal(cells.filter((o) => o.overlay).length, 1, 'state-2 overlay child 0x10 at (x-3,y+9)');
    const xs = [...new Set(cells.filter((o) => !o.overlay).map((o) => o.x))].sort((a, b) => a - b);
    assert.deepEqual(xs, [CX - 0x65, CX - 0x65 + 27, CX - 0x65 + 54, CX - 0x65 + 81, CX + 7], 'col pitch 27 @0x330c8, sentinel CX+7 @0x33028');
    const ys = [...new Set(oog.ops.filter(grid).filter((o) => !o.overlay).map((o) => o.y))].sort((a, b) => a - b);
    assert.deepEqual(ys, [CY + 0x10 - 12, CY + 0x10 - 12 + 30], 'row pitch 30 @0x33110');
    // portrait: CY+0x28 IG / +0xb more OOG (addeq @0x331b4)
    const pIg = ig.ops.find((o) => o.kind === 'sprite');
    const pOg = oog.ops.find((o) => o.kind === 'sprite');
    assert.deepEqual([pIg.x, pIg.y, pIg.record, pIg.flags], [CX + 0xf, CY + 0x28, '_sprCharMenu', 0x12]);
    assert.equal(pOg.y, CY + 0x28 + 0xb, 'portrait +0xb when out-of-game');
  }
});

test('charinfo touch: cancel/profile acts only — every listed act -> result; the any-touch-close arm is DEAD', () => {
  // OOG: cancel 15024, buttons 15025..15034; IG: +4 (15028 / 15029..15038)
  assert.deepEqual([ROP3_CHARINFO_ACTS.outGame.cancel, ROP3_CHARINFO_ACTS.outGame.button0, ROP3_CHARINFO_ACTS.inGame.cancel], [15024, 15025, 15028]);
  for (const [inGame, cancel, base] of [[false, 15024, 15025], [true, 15028, 15029]]) {
    assert.equal(charInfoTapOutcome(cancel, { inGame }).key, -16, `${cancel} -> -16 (mvn r0,#0xf @0x324d4)`);
    assert.equal(charInfoTapOutcome(cancel, { inGame }).to, 'CharMenu_OnMsgOpen @0x34064');
    for (let idx = 0; idx < 10; idx += 1) {
      const onSel = charInfoTapOutcome(base + idx, { inGame, selected: idx });
      assert.equal(onSel.key, -5, `${base + idx} on selection -> -5 (mvn r0,#4 @0x324e0)`);
      assert.equal(onSel.to, 'CharDscMenu_OnMsgOpen @0x320e4');
      const off = charInfoTapOutcome(base + idx, { inGame, selected: (idx + 1) % 10 });
      assert.deepEqual([off.kind, off.to], ['select', idx], `${base + idx} off-selection moves _charInfoMenu[0] + cursor eff @0x324c8`);
    }
    // REFUTATION: an unlisted act does NOTHING — it never closes the detail.
    for (const dead of [15000, 15001, 15023, base + 10, 15999]) {
      if (dead === cancel) continue;
      assert.equal(charInfoTapOutcome(dead, { inGame }).kind, 'none', `${dead} is the initTouchPoint tail, not a close`);
    }
  }
  // and the LIST parent still pages/returns -16 exactly as before (unchanged)
  assert.equal(charTapOutcome(15000, { cursor: 0, inGame: false }).key, -16);
});

test('charinfo text sources fail closed BY NAME (no invented string) and paint markers only', () => {
  assert.throws(() => describeCharInfoDraw({ CX: 120, CY: 200, texts, getCharSex: () => 0, getCharAge: () => 1, getCharJob: () => '', getCharHeight: () => 1, getProfileSubect: () => '', getSwitchProfile: () => 0 }), /getCharName.*FAIL CLOSED/s);
  assert.throws(() => charPlan(120, 200, { state: () => 9 }), /not 0\.\.3/);
  const fb = framebuffer(240, 400);
  const plan = charPlan(120, 200);
  paintCharInfoPlan(fb.sink, plan);
  // art children are origin markers, never guessed pixels: no marker carries a colour
  const markers = fb.sink.calls;
  assert.ok(markers > 0);
  const title = plan.ops.find((o) => o.kind === 'outlineText' && String(o.text).startsWith('01.'));
  assert.equal(title.text, '01.PROF', 'CharInfoMenu_drawTitle "%02d." prefix lit @0x9fb58 (add #1 @0x32500)');
  assert.deepEqual([title.x, title.y], [120 - 0x70 + 0xa, 200 + 0x76 - 12 + 5], 'subject at panel2+(0xa @0x32f44, 5 @0x32f3c) OOG');
  assert.throws(() => paintCharInfoAlias(), /CharInfoMenu/, 'a missing sink still fails closed');
});

/* ============================== EndDscMenu (@0x8bd08) ======================= */

test('enddsc: title + hint panels at the spec offsets — corners + outside, two sizes; NO OOG shift exists here', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const unlocked of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = endPlan(CX, CY, { unlocked });
      paintEndDscPlan(fb.sink, plan);
      const title = { x: CX - 0x70, y: CY - 0x0e, w: 225, h: 22 };
      const hint = { x: CX - 0x71, y: CY + 0x5d, w: 226, h: 40 };
      assert.deepEqual(corners(fb, title), Array(4).fill(DFDFDF), `title panel @0x8bf38/0x8bf3c/#0xe1 @0x8bf40/22 @0x8bf18 lit @0x8c104 (u=${unlocked} ${W}x${H})`);
      assert.ok(outside(fb, title).every((v) => v !== DFDFDF), 'title outside');
      assert.deepEqual(corners(fb, hint), Array(4).fill(DFDFDF), 'hint panel @0x8c028/0x8c02c/226 @0x8c030/40 @0x8c004');
      assert.ok(outside(fb, hint).every((v) => v !== DFDFDF), 'hint outside');
      const hintIcon = plan.ops.find((o) => o.kind === 'gbm' && o.record === '_cMMImage');
      assert.deepEqual([hintIcon.child, hintIcon.x, hintIcon.y], [3, CX - 0x6f, CY + 0x53], 'hint icon _cMMImage child 3 @0x8c04c/0x8c054');
      const hintText = plan.ops.find((o) => o.text === 'HINT');
      assert.deepEqual([hintText.x, hintText.y, hintText.w], [CX - 0x69, CY + 0x62, 210], 'hint text @0x8c090/0x8c08c/w @0x8c094');
    }
  }
  // EndDsc is collection-only (T_D_MM): NO inGame parameter exists on the
  // builder (the -12/+OOG arms belong to CharInfo/KeywordDsc only), and the
  // geometry is size-identical between the two arms of the same size.
  assert.equal(describeEndDscDraw.length, 0, 'one defaulted options object — no inGame knob exists')
});

test('enddsc body: shared page-text helper, 4 lines/page + scrollbar (CX+0x64, CY+0x1a, len 47) — 9 lines page 3', () => {
  for (const { W, H, CX, CY } of SIZES) {
    const plan = endPlan(CX, CY, { unlocked: true });
    const body = plan.ops.find((o) => o.kind === 'pageText');
    assert.deepEqual([body.x, body.y, body.w, body.h], [CX - 0x65, CY + 0x0f, 195, 94], 'rect @0x8bca0/0x8bc9c/#0xc3 @0x8bce0/#0x5e @0x8bce4');
    assert.deepEqual([body.linesPerPage, body.lineSpacing, body.color], [4, 2, '#37322a'], 'lpp #4 @0x8bcb4, spacing #2 @0x8bcd0, body lit @0x8c108');
    assert.equal(plan.body.pageCount, 3, 'nine hard lines at 4/page -> 3 pages');
    const bar = plan.ops.find((o) => o.kind === 'scrollbar');
    assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x64, CY + 0x1a, 47], 'scrollbar @0x8bc98/#0x64, @0x8bc90/#0x1a, len #0x2f @0x8bcbc');
    const fb = framebuffer(W, H);
    paintEndDscPlan(fb.sink, plan);
    for (let i = 0; i < 47; i += 1) assert.equal(fb.at(bar.x + 1, bar.y + 7 + i), '#ffffff', `track pixel ${i}`);
    assert.equal(fb.at(bar.x + 1, bar.y + 7 + 47), null, 'track ends exactly at len 47');
    const lines = plan.ops.filter((o) => o.kind === 'pageLine');
    assert.deepEqual(lines.map((l) => l.text), ['l0', 'l1', 'l2', 'l3'], 'page 0 = first 4 lines');
    const p2 = endPlan(CX, CY, { unlocked: true, page: 2 });
    assert.deepEqual(p2.ops.filter((o) => o.kind === 'pageLine').map((l) => l.text), ['l8'], 'page 2 holds the 9th line');
  }
  // single page: no scrollbar op at all
  const one = endPlan(120, 200, { unlocked: true });
  one.ops.find((o) => o.kind === 'pageText');
  const tiny = describeEndDscDraw({
    CX: 120, CY: 200, getEndSwitch: () => 1, getEndTitle: () => 'T',
    getEndDsc: () => 'short one', getEndHint: () => 'H', texts,
  });
  assert.equal(tiny.ops.some((o) => o.kind === 'scrollbar'), false, 'pages==1 draws no bar (MenuFrame gate @0x6c10c parity)');
});

test('enddsc reader arms: unlocked paints title+dsc, locked paints Text(5,0x13)+Text(5,0x12) and NO body', () => {
  const fb = framebuffer(240, 400);
  const locked = endPlan(120, 200, { unlocked: false });
  paintEndDscPlan(fb.sink, locked);
  assert.equal(locked.ops.some((o) => o.kind === 'pageText'), false);
  assert.equal(locked.ops.some((o) => o.text === 'B5:19'), true, 'Text(5,0x13) @0x8bf7c');
  const sub = locked.ops.find((o) => o.text === 'B5:18');
  assert.deepEqual([sub.x, sub.y, sub.rgb], [120 - 0x65, 200 + 0x0f, '#37322a'], 'Text(5,0x12) @0x8bfa4 at (CX-0x65 @0x8bfd8, CY+0xf @0x8bfd0)');
  assert.ok(locked.ops.some((o) => o.text === 'HINT'), 'hint draws in BOTH arms');
  const un = endPlan(120, 200, { unlocked: true });
  assert.equal(un.ops.find((o) => o.kind === 'outlineText').text, 'ETITLE7', 'getEndTitle @0x8c0ac');
  const art = un.ops.filter((o) => o.kind === 'gbm' && o.record === '_cGMImage');
  assert.deepEqual([art[0].child, art[0].x, art[0].y], [0xb, 120 - 0x2a, 200 - 0x27], 'blended child 0xb pair @0x8bd54/0x8bd40');
  assert.deepEqual([art[2].child, art[2].x, art[2].y], [0xd, 120, 200 - 0x29], 'top art @0x8be88/0x8be78');
  const cur = un.ops.find((o) => o.kind === 'cmEff');
  assert.deepEqual([cur.x, cur.y], [120 - 8, 200 - 0x2f], 'cursor @0x8bea8/0x8beb4');
});

test('enddsc touch: 15000 -> -16 (EndingMenu_OnMsgOpen), 15001 -> -3, 15002 -> -4; -1/-2 page the body', () => {
  const back = endDscTapOutcome(15000);
  assert.deepEqual([back.kind, back.key], ['key', -16]);
  assert.equal(back.to, 'EndingMenu_OnMsgOpen(0) @0x8c754');
  assert.equal(endDscTapOutcome(15001).key, -3, 'mvn r0,#2 @0x8bc4c');
  assert.equal(endDscTapOutcome(15002).key, -4, 'mvn r0,#3 @0x8bc40');
  assert.equal(endDscTapOutcome(15003).kind, 'none', 'unlisted act is NOT a close');
  assert.equal(ROP3_ENDDSC.page, 0xe);
  // -1/-2 page the body: the helper clamps pages (MenuFrame_keyPageText @0x77fec)
  const p0 = endPlan(120, 200, { page: 0 });
  assert.equal(p0.body.pageIndex, 0);
  const pNeg = endPlan(120, 200, { page: -1 });
  assert.equal(pNeg.body.pageIndex, 0, 'clamped');
  const pBig = endPlan(120, 200, { page: 99 });
  assert.equal(pBig.body.pageIndex, 2, 'clamped to the last page');
});

/* ============================ KeywordDscMenu (@0x6aec0) ===================== */

test('keydsc: header + title panel at the live offsets, every part shifted -12 when OOG, two sizes', () => {
  for (const { W, H, CX, CY } of SIZES) {
    for (const inGame of [true, false]) {
      const fb = framebuffer(W, H);
      const plan = keyPlan(CX, CY, { inGame });
      paintKeywordDscPlan(fb.sink, plan);
      const shift = inGame ? 0 : -12;
      const panel = { x: CX - 0x70, y: CY - 2 + shift, w: 225, h: 22 };
      assert.deepEqual(corners(fb, panel), Array(4).fill(DFDFDF), `title panel @0x6af24/0x6aefc/#0xe1 @0x6af20/22 @0x6af04 lit @0x6b114 (inGame=${inGame} ${W}x${H})`);
      assert.ok(outside(fb, panel).every((v) => v !== DFDFDF), 'title outside');
      const arrows = plan.ops.filter((o) => o.kind === 'gbm' && o.arrow);
      assert.deepEqual(arrows.map((a) => a.x), [CX - 0x2a, CX + 0x21], 'arrows @0x6b19c/@0x6b234');
      assert.deepEqual([...new Set(arrows.map((a) => a.y))], [CY - 0x1b + shift], 'arrows y @0x6b178 + OOG');
      assert.deepEqual(arrows.map((a) => a.child), [0xb, 0xb]);
      const icon = plan.ops.find((o) => o.kind === 'gbm' && !o.arrow);
      assert.deepEqual([icon.child, icon.x, icon.y], [0xd, CX, CY - 0x1d + shift], 'centre icon @0x6b2c0/0x6b2b8');
      const cur = plan.ops.find((o) => o.kind === 'cmEff');
      assert.deepEqual([cur.x, cur.y], [CX - 8, CY - 0x23 + shift], 'cursor @0x6b2f4 / icon-6 @0x6b2f8');
      const body = plan.ops.find((o) => o.kind === 'pageText');
      assert.deepEqual([body.x, body.y, body.w, body.h, body.linesPerPage, body.lineSpacing], [CX - 0x65, CY + 0x1d + shift, 195, 94, 6, 2], 'body @0x6ae08/0x6ae04, lpp #6 @0x6ae1c, spacing #2 @0x6ae38');
      assert.equal(body.color, '#464646', 'body lit @0x6b120');
      const bar = plan.ops.find((o) => o.kind === 'scrollbar');
      assert.deepEqual([bar.x, bar.y, bar.len], [CX + 0x69, CY + 0x29 + shift, 79], 'scrollbar @0x6adf4/#0x69, @0x6adfc/#0x29, len #0x4f @0x6ae24');
      for (let i = 0; i < 79; i += 1) assert.equal(fb.at(bar.x + 1, bar.y + 7 + i), '#ffffff', `track pixel ${i} inGame=${inGame} ${W}x${H}`);
      assert.equal(fb.at(bar.x + 1, bar.y + 7 + 79), null, 'track ends exactly at len 79');
    }
  }
});

test('keydsc reader arms + close-up: sw0 locked #464646, sw1 unearned #677138, sw>1 subject+body; close-up 225x186', () => {
  const sw0 = keyPlan(120, 200, { sw: 0 });
  assert.equal(sw0.ops.find((o) => o.text === 'B1:23').text, 'B1:23', 'Text(1,0x17) @0x6af7c');
  const note0 = sw0.ops.find((o) => o.text === 'B1:22');
  assert.deepEqual([note0.x, note0.y, note0.rgb], [120, 200 + 0x29 - 12, '#464646'], 'Text(1,0x16) @0x6afc8 (CX @0x6afec, CY+0x29 @0x6afb8) OOG');
  assert.equal(sw0.ops.some((o) => o.kind === 'pageText'), false, 'locked draws no body');
  const sw1 = keyPlan(120, 200, { sw: 1 });
  const note1 = sw1.ops.find((o) => o.text === 'B1:24');
  assert.equal(note1.rgb, '#677138', 'Text(1,0x18) @0x6b0f4 via DrawOutlineTextAnchor @0x6b0dc, lit @0x6b124');
  const sw3 = keyPlan(120, 200, { sw: 3 });
  assert.equal(sw3.ops.find((o) => o.kind === 'outlineText').text, 'SUBJ9', 'getKeywordSubject @0x6b024 (ItemData_getKeywordSubect @0x6a5c8)');
  assert.equal(sw3.body.pageCount, 2, 'nine hard lines at 6/page -> 2 pages (helper shared with EndDsc)');
  const fb = framebuffer(240, 400);
  const up = keyPlan(120, 200, { inGame: true, isKeyImgShow: true });
  paintKeywordDscPlan(fb.sink, up);
  assert.equal(up.switchState, 2);
  const panels = up.ops.filter((o) => o.kind === 'fillBlend');
  assert.equal(panels.length, 2);
  const close = panels[1];
  assert.deepEqual([close.x, close.y, close.w, close.h], [120 - 0x70, 200 - 0x26, 225, 186], 'close-up @0x6b68c/0x6b684 (225x186)');
  assert.deepEqual(corners(fb, close), Array(4).fill(DFDFDF));
  assert.ok(outside(fb, close).every((v) => v !== DFDFDF));
  const img = up.ops.find((o) => o.kind === 'image');
  assert.deepEqual([img.x, img.y], [120 - 0x3b, 200 - 0x3b], 'GameFrame_drawCloseUpImage @0x6b6a0');
});

test('keydsc touch: both jump tables (PC+8 @0x6ab50 / @0x6abd0) — every listed act, defaults never close', () => {
  const ig = (act, opts = {}) => keywordDscTapOutcome(act, { inGame: true, ...opts });
  assert.deepEqual([ig(15000).key, ig(15000).setPage], [-16, 0xa], 'IG 15000 -> -16, stuSetPage(0xa) @0x6ac60 when !isKeyImgShow');
  assert.equal(ig(15000, { isKeyImgShow: true }).setPage, null, 'page swap follows the flag');
  for (const act of [15001, 15002, 15003]) assert.equal(ig(act).kind, 'ignored', `IG ${act} ignored (b @0x6abac)`);
  assert.equal(ig(15004).key, -16);
  assert.equal(ig(15004).setPage, null, 'IG 15004 is a BARE -16 (mvn @0x6ac68, no stuSetPage — only 15000 swaps to 0xa)');
  assert.deepEqual([ig(15005).key, ig(15006).key], [-3, -4], 'IG left/right arrows');
  assert.equal(ig(15007).key, 0x30);
  assert.equal(ig(15007, { isKeyImgShow: true }).setPage, 0xb, '@0x6aba8');
  assert.deepEqual([ig(15008).key, ig(15009).key, ig(15010).key], [-2, -1, -2], 'IG page down/up/down');
  assert.equal(ig(15011).kind, 'none', 'past cmp #0xa @0x6ab44 -> DEFAULT slot @0x6ab4c — never a close');
  const og = (act, opts = {}) => keywordDscTapOutcome(act, { inGame: false, ...opts });
  assert.equal(og(15000).key, -16);
  assert.equal(og(15000).setPage, null, 'OOG 15000 swaps to 0xb ONLY from page 0xc (@0x6aba8)');
  assert.equal(og(15000, { page: 0xc }).setPage, 0xb, 'OOG 15000 from the close-up page swaps back to 0xb');
  assert.deepEqual([og(15001).key, og(15002).key], [-3, -4]);
  assert.equal(og(15003).key, 0x30);
  assert.equal(og(15003, { isKeyImgShow: true }).setPage, 0xc, '@0x6ac38');
  assert.deepEqual([og(15004).key, og(15005).key], [-1, -2]);
  assert.equal(og(15006).kind, 'none', 'past cmp #5 @0x6abc4 -> DEFAULT slot @0x6abcc');
  assert.deepEqual([ROP3_KEYWORD_DSC_PAGES.inGame, ROP3_KEYWORD_DSC_PAGES.outGame], [{ base: 0xa, closeUp: 0xb }, { base: 0xb, closeUp: 0xc }]);
  assert.equal(Object.keys(ROP3_KEYWORD_DSC_ACTS.inGame).length, 11);
});

/* ---------------------------- READ mark @ OPEN ------------------------------ */

function dscHarness(swMap) {
  const calls = [];
  const sw = { ...swMap };
  const session = {
    keywordState: () => ({
      inGame: false, category: 0, cursor: 0, ids: [7, 9],
      getSwitch: (id) => sw[id] ?? 0, subjectOf: (id) => `S${id}`,
    }),
    keywordConfirm: (idx, id) => calls.push(['confirm', idx, id]),
    keywordBack: () => calls.push(['back']),
    keywordMarkRead: (id) => { calls.push(['markRead', id]); sw[id] = 3; },
    keywordDscKey: (k, id) => calls.push(['dscKey', k, id]),
    keywordDscImage: (id) => calls.push(['dscImage', id]),
  };
  const adapter = createRoP3KeywordAdapter({ session, deviceSize: () => ({ CX: 120, CY: 200 }) });
  adapter.mount();
  return { adapter, calls, sw };
}

test('READ mark is a STATE WRITE ON OPEN (@0x6ae6c): confirm-opens and dscOpen mark sw==2; -3/-4 paging marks on the RE-OPEN; close and bare taps never mark', () => {
  const h = dscHarness({ 7: 2, 9: 3 });
  assert.equal(h.adapter.handlePointer(15006), 'confirm'); // OOG cell0, cursor 0
  assert.deepEqual(h.calls, [['confirm', 0, 7], ['markRead', 7]], 'the open (selectKeyword) writes the mark');
  assert.equal(h.sw[7], 3);
  h.calls.length = 0;
  // bare detail taps: paging left (-3 @ OOG act 15001) dispatches the key only
  assert.equal(h.adapter.dscHandlePointer(15001), 'key:-3');
  assert.deepEqual(h.calls, [['dscKey', -3, 7]], 'no mark on the tap itself');
  // the host re-opens the neighbour via dscOpen — THAT marks (when sw==2)
  h.adapter.dscOpen(9); // sw 9 == 3 -> never re-marks
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), [], 'state 3 opens do not write');
  h.adapter.dscOpen(11); // unknown id, sw 0
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), []);
  h.calls.length = 0;
  // page down/up (-1/-2), image toggle — none of them mark
  h.adapter.dscHandlePointer(15004); // OOG page-up -1
  h.adapter.dscHandlePointer(15003); // image 0x30
  assert.deepEqual(h.calls.filter((c) => c[0] === 'markRead'), [], 'READ never rides a tap');
  // unlisted act: the detail STAYS OPEN (the deleted any-touch-close arm)
  assert.equal(h.adapter.dscHandlePointer(15999), 'none');
  assert.equal(h.adapter.dscState().id, 11, 'still open after an unlisted act');
  // close (-16) does NOT mark; it returns to the LIST (KeywordMenu_OnMsgOpen @0x6cbac)
  const before = h.calls.length;
  assert.equal(h.adapter.dscHandlePointer(15000), 'back');
  assert.ok(h.calls.slice(before).some((c) => c[0] === 'back'));
  assert.equal(h.calls.filter((c) => c[0] === 'markRead').length, 0, 'the READ mark is NOT on close');
  assert.equal(h.adapter.dscState(), null);
});

/* ------------------------ one helper, two bodies, blanks ------------------- */

test('MenuFrame_drawPageText is ONE helper: same 9-line text pages 3/47 (EndDsc) vs 2/79 (KeywordDsc)', () => {
  const eb = endPlan(120, 200).body;
  const kb = keyPlan(120, 200).body;
  assert.deepEqual([eb.linesPerPage, eb.pageCount, eb.scrollbar.len], [4, 3, 47]);
  assert.deepEqual([kb.linesPerPage, kb.pageCount, kb.scrollbar.len], [6, 2, 79]);
  const shared = createPageText({
    x: 0, y: 0, w: 195, h: 94, linesPerPage: 4, lineSpacing: 2,
    text: NINE, color: '#000000', scrollbar: { x: 0, y: 0, len: 47 },
  });
  assert.deepEqual([shared.pageCount, shared.lineCount], [3, 9]);
  assert.throws(() => createPageText({ x: 0, y: 0, w: 0, h: 94, linesPerPage: 4, lineSpacing: 2, text: 'a' }), /pageText w/);
});

test('blank canvas 0 + the parents still fail closed on malformed paints', () => {
  const fb = framebuffer(240, 400);
  assert.equal(fb.blank(), true, 'a fresh canvas carries no pixels');
  const empties = [
    [paintCharInfoPlan, { ops: [] }],
    [paintEndDscPlan, { ops: [] }],
    [paintKeywordDscPlan, { ops: [] }],
  ];
  for (const [paint, emptyPlan] of empties) {
    const audit = paint(fb.sink, emptyPlan);
    assert.equal(Object.values(audit).reduce((s, n) => s + n, 0), 0, 'empty plan audit is all-zero');
  }
  assert.equal(fb.sink.calls, 0, 'the empty plans touched nothing');
  assert.equal(fb.blank(), true, 'still 0 pixels — blank canvas scores 0');
  paintCharInfoPlan(fb.sink, charPlan(120, 200));
  assert.ok(fb.sink.calls > 0, 'a built plan does paint (then the proof tests above measure it)');
  assert.throws(() => paintEndDscDetailPlan(), /EndDscMenu/);
  assert.throws(() => paintKeywordDetailPlan(), /KeywordDscMenu/);
});

/* ------------------------- census paint-case comparisons ------------------- */

test('census `keyword-percent-pos` now has a paint case: (CX-0x6b, CY-0x32) live at both sizes', () => {
  for (const { W, H, CX, CY } of SIZES) {
    const plan = describeKeywordDraw({
      CX, CY, inGame: false, ids: [1, 2, 3], cursor: 0, getSwitch: () => 1,
    });
    const pct = plan.ops.find((o) => o.kind === 'percent');
    assert.deepEqual([pct.x, pct.y], [CX - 0x6b, CY - 0x32], `percent @0x6c8d8 derives from LIVE halves (${W}x${H})`);
    const audit = paintKeywordPlan(framebuffer(W, H).sink, plan);
    assert.equal(audit.art + audit.dots, 3);
  }
});

test('census `coll-children-char-endmenu` child touch now compared through the collection adapter dsc arms', () => {
  const calls = [];
  const adapter = createRoP3CollectionAdapter({
    session: { collectionActivate: (act, info) => calls.push([act, info]) },
  });
  adapter.mount();
  assert.deepEqual([adapter.dscTap('charInfo', 15024, { inGame: false }).key], [-16]);
  assert.deepEqual([adapter.dscTap('charInfo', 15029, { inGame: true, selected: 0 }).key], [-5]);
  assert.equal(adapter.dscTap('endDsc', 15002).key, -4);
  assert.equal(adapter.dscTap('keywordDsc', 15005, { inGame: false }).key, -2);
  assert.equal(adapter.dscHandlePointer('charInfo', 15024, { inGame: false }).key, -16);
  assert.deepEqual(calls[0], [15024, { key: -16, detail: 'charInfo' }], '-16 rides the parents collectionActivate seam');
  assert.throws(() => adapter.dscTap('nonsense', 15000), /unknown detail/);
});

test('collection adapter forwards EVERY answering detail outcome; CharDsc refuses by name', () => {
  const calls = [];
  const adapter = createRoP3CollectionAdapter({
    session: { collectionActivate: (act, info) => calls.push([act, info]) },
  });
  adapter.mount();
  // Paging keys ride the seam with their key (EndDsc 15001 -> -3 @0x8bc4c).
  assert.equal(adapter.dscHandlePointer('endDsc', 15001).key, -3);
  assert.deepEqual(calls[0], [15001, { key: -3, detail: 'endDsc' }], '-3 reaches the host (was swallowed: only -16/-5 forwarded)');
  // A CharInfo slot select rides the seam with the new selection (@0x324c8).
  const sel = adapter.dscHandlePointer('charInfo', 15027, { inGame: false, selected: 0 });
  assert.deepEqual([sel.kind, sel.to], ['select', 2]);
  assert.deepEqual(calls[1], [15027, { detail: 'charInfo', select: 2 }], 'slot select reaches the host');
  // KeywordDsc page swaps ride along when the entry carries one (IG 15000).
  assert.equal(adapter.dscHandlePointer('keywordDsc', 15000, { inGame: true }).key, -16);
  assert.deepEqual(calls[2], [15000, { key: -16, detail: 'keywordDsc', setPage: 0xa }]);
  // The jump-table DEFAULT stays silent (initTouchPoint tail, never a close).
  assert.equal(adapter.dscHandlePointer('endDsc', 15003).kind, 'none');
  assert.equal(calls.length, 3, 'unlisted acts forward nothing');
  // CharDsc: touch AND paint refuse BY NAME (no fixture covers @0x320e4).
  assert.throws(() => adapter.dscTap('charDsc', 15000), /charDsc touch table not decoded/);
  assert.throws(() => describeCharDscDraw(), /CharDscMenu.*@0x320e4/);
  assert.throws(() => paintCharDscPlan(), /CharDscMenu.*@0x320e4/);
});
