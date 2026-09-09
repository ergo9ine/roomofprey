/** RoP4 mission frame WIRED: paint (src/render/rop4/mission.js) + touch
 *  (src/ui/rop4/mission.js) against the native Mission frame 9
 *  (9_COLLEC_MISS, ctor @0x53288) contract — the +0x92 count derived from
 *  the 24-bit bank gd+0x167a at every tab init (CM_GetAttainmentCnt @0x51bc0
 *  fold: reset @0x51c5c, GetMissionSwitch @0x90f50 -> GetBitSwitch @0x8fefc
 *  LSB-first, increment @0x51c9c), the 12-cell page comps 16..27 with
 *  reader-decided actions 1/4 (CM_PageComponentSet @0x5171c), paging through
 *  CM_MovePage @0x515c0 whose @0xab700 guard clamps and whose @0x520bc/@0x52418
 *  arms wrap, tabs 9/10/11/31 -> CM_TabInit @0x51d0c, nav 4/5/6 ->
 *  (5,4)/(5,7)/(5,8) with SFX 0x656=1622 @0x51ff0, close 28 -> TopState(4,0)
 *  with SFX 0x652=1618 @0x51f74 — every comp laid on the LIVE halves (blob
 *  record df1882_0 scene 9, byte offsets 7496..8424, re-walked below; the
 *  400x240 -> 800x480 pair shifts every anchored comp exactly (+200,+120)).
 *  The achievement bar equals the gauges job's own segment plan
 *  (buildAchievementBarSegments, div-by-24/x216 magics) and is the ONLY
 *  staged paint; every unstaged UI-auto art record and the undecoded string
 *  bank (0xcb..0xce @0x77748) FAIL CLOSED BY NAME. No image is opened; no
 *  browser run; no git.
 *
 *  Synthetic bank: ids 1,6,9,14,16,19,23 set through setRoP4MissionSwitch
 *  (the @0x8fefc arithmetic, guard @0x92a70) — expected tab counts 7/1/3/3
 *  against the served catalog groups (6/10/8, pinned by
 *  tests/rop4-mission-frame-faithful.test.js §catalog).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  buildRoP4MissionPage,
  paintRoP4MissionPage,
  hitRoP4Mission,
  MISSION_SCENE9_BLOBS,
  ROP4_CM_TAB_BUTTONS,
  ROP4_MISSION_TOTAL,
  getRoP4MissionSwitch,
  setRoP4MissionSwitch,
  roP4MissionTabList,
  roP4MissionAttainment,
} from '../src/render/rop4/mission.js';
import {
  createRoP4MissionController,
  ROP4_MISSION_SFX,
} from '../src/ui/rop4/mission.js';
import {
  buildAchievementBarSegments,
  calculateAchievementBudget,
  planAchievementBarForFrame,
  ACHIEVEMENT_BAR_FILL_ASSET,
  ACHIEVEMENT_BAR_TAIL_ASSET,
  ACHIEVEMENT_BAR_HEAD_ASSET,
} from '../src/render/rop4/achievement.js';
import { UISCENE_BLOB_ROP4 } from '../src/render/rop4/controls.js';
import { countRop4PaintedPixels } from '../src/render/rop4/itempopup.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const RECORDS = {
  [ACHIEVEMENT_BAR_FILL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_FILL_ASSET}.json`), 'utf8')),
  [ACHIEVEMENT_BAR_TAIL_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_TAIL_ASSET}.json`), 'utf8')),
  // segment 0 of the frame bars is the df2185_0 head cap (CM_DrawAchievement @0x5278c; Unicorn: tests/rop4-parity-saves-achievement.test.js)
  [ACHIEVEMENT_BAR_HEAD_ASSET]: JSON.parse(fs.readFileSync(path.join(IMG, `${ACHIEVEMENT_BAR_HEAD_ASSET}.json`), 'utf8')),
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

/** Synthetic live gd+0x167a bank through the port reader's own writer. */
function syntheticBank() {
  const bank = [0, 0, 0];
  for (const id of [1, 6, 9, 14, 16, 19, 23]) setRoP4MissionSwitch(bank, id, 1);
  return bank;
}

function planOf(over = {}) {
  return buildRoP4MissionPage({ w: 400, h: 240, bank: syntheticBank(), missions: CONTENT.missions, ...over });
}

function controllerOf(over = {}) {
  return createRoP4MissionController({ bank: syntheticBank(), missions: CONTENT.missions, ...over });
}

/* ---------------- 1. live halves ---------------- */

test('400x240 -> 800x480 shifts every half-anchored comp exactly (+200,+120); bg comps are not anchored', () => {
  const a = planOf();
  const b = planOf({ w: 800, h: 480 });
  assert.equal(a.comps.length, 32, '32 scene-9 components (byte offsets 7496..8424)');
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
  assert.equal(anchored, 28, 'comps 2..28 + 31 ride the live halves');
  // the bar anchor is the LIVE comp-8 position (gauges (106,42) at 400x240)
  assert.deepEqual([a.achievement.anchorX, a.achievement.anchorY], [106, 42]);
  assert.deepEqual([b.achievement.anchorX, b.achievement.anchorY], [306, 162]);
  assert.deepEqual([a.achievement.startX, a.achievement.startY], [116, 73]);
  assert.deepEqual([b.achievement.startX, b.achievement.startY], [316, 193]);
  // tab-title + detail text slots sit on the live halves (@0x52bb0/@0x52bc0)
  assert.deepEqual([a.tabTitleText.x, a.tabTitleText.y], [114, 210]);
  assert.deepEqual([b.tabTitleText.x, b.tabTitleText.y], [314, 330]);
  for (const s of a.detailPopup.slots) {
    const same = b.detailPopup.slots.find((t) => t.slot === s.slot);
    assert.equal(same.x - s.x, 200, `detail slot ${s.slot} x shift`);
    assert.equal(same.y - s.y, 120, `detail slot ${s.slot} y shift`);
  }
  assert.throws(() => buildRoP4MissionPage({ bank: syntheticBank(), missions: CONTENT.missions }),
    /DEVICE-DERIVED.*never baked/, 'no display halves -> fail closed');
  assert.throws(() => planOf({ w: 400, h: 0 }), /DEVICE-DERIVED/);
});

/* ---------------- 2. the bank is the reader: +0x92 per tab ---------------- */

test('synthetic bank {1,6,9,14,16,19,23}: +0x92 per CM_TabInit arm = 7/1/3/3, cell actions 1/4', () => {
  const bank = syntheticBank();
  const g0 = CONTENT.missions.filter((m) => m.group === 0).map((m) => m.id);
  const g1 = CONTENT.missions.filter((m) => m.group === 1).map((m) => m.id);
  const g2 = CONTENT.missions.filter((m) => m.group === 2).map((m) => m.id);
  assert.deepEqual([g0.length, g1.length, g2.length], [6, 10, 8], 'catalog groups match the tab totals');
  const p0 = planOf({ bank, tab: 0 });
  const p1 = planOf({ bank, tab: 1 });
  const p2 = planOf({ bank, tab: 2 });
  const p3 = planOf({ bank, tab: 3 });
  assert.equal(p0.attained, 7, 'tab0 all 24 -> +0x92 = 7 (CM_GetAttainmentCnt @0x51c70-@0x51ca8)');
  assert.equal(p1.attained, 1, 'tab1 group0 {1} -> 1');
  assert.equal(p2.attained, 3, 'tab2 group1 {6,9,14} -> 3');
  assert.equal(p3.attained, 3, 'tab3 group2 {16,19,23} -> 3');
  assert.equal(p0.attained, roP4MissionAttainment(bank, roP4MissionTabList(CONTENT.missions, 0)));
  assert.deepEqual([...p0.list], [...Array(24).keys()], 'tab0 id list = gd+0x167e catalog order 0..23');
  // reader-decided cell actions on tab0 page1: id1 achieved=1, id0 locked=4
  assert.equal(p0.cells[1].action, 1, 'achieved -> UI_SetComponentAction 1 (@0x51824)');
  assert.equal(p0.cells[0].action, 4, 'locked -> UI_SetComponentAction 4 (@0x51890)');
  assert.equal(p0.cells[6].id, 6, 'page1 cell6 = list[6] = id 6');
  const page2 = planOf({ bank, tab: 0, page: 2 });
  assert.equal(page2.cells[2].id, 14, 'page 2: (page-1)*12+2 = list[14] (@0x51844)');
  assert.equal(page2.cells[2].action, 1, 'id 14 achieved');
  assert.equal(page2.cells[0].action, 4, 'id 12 locked');
  // partial-page tab: the 6-id tab deactivates cells 6..11 (@0x51754/@0x5176c)
  for (let k = 0; k < 6; k += 1) assert.equal(p1.cells[k].activated, true);
  for (let k = 6; k < 12; k += 1) {
    assert.equal(p1.cells[k].activated, false, `cell ${k} past total 6 deactivated`);
    assert.equal(p1.cells[k].id, null);
    assert.equal(p1.cells[k].action, null);
  }
  // bank change flips state on the next build (the reader decides — no cache)
  setRoP4MissionSwitch(bank, 0, 1);
  assert.equal(planOf({ bank, tab: 0 }).cells[0].action, 1, 'READER decides: id 0 now achieved');
  assert.equal(planOf({ bank, tab: 0 }).attained, 8);
});

test('reader guards: id 24 outside the 24-bit bank (guard #0x17 @0x92a70), bank shape fails closed', () => {
  const bank = [0, 0, 0];
  assert.throws(() => getRoP4MissionSwitch(bank, 24), /outside 0\.\.23/);
  assert.throws(() => setRoP4MissionSwitch(bank, 24, 1), /@0x92a70/);
  assert.throws(() => getRoP4MissionSwitch([0, 0], 0), /3-byte gd\+0x167a/);
  assert.throws(() => createRoP4MissionController({ bank: [0, 0, 0, 0] }), /gd\+0x167a/);
  assert.equal(getRoP4MissionSwitch([0b00001000, 0, 0], 3), 1, 'LSB-first @0x8fefc fold (byte id>>3, bit id&7)');
});

/* ---------------- 3. the achievement bar IS the gauges plan ---------------- */

test('bar plan equals buildAchievementBarSegments(scalar,24,live comp8) and the painted pixels equal it', () => {
  const plan = planOf({ tab: 0 }); // attained 7
  assert.equal(plan.achievement.scalar, 7);
  assert.equal(plan.achievement.total, ROP4_MISSION_TOTAL);
  const helper = buildAchievementBarSegments({ scalar: 7, total: 24, anchorX: 106, anchorY: 42, head: true });
  assert.equal(plan.achievement.budget, calculateAchievementBudget(7, 24));
  assert.deepEqual(plan.achievement.segments.map((s) => ({ ...s })), helper.segments.map((s) => ({ ...s })),
    'segments identical to the gauges job helper — pixels never re-derived here');
  assert.match(plan.achievement.drawOrder, /@0x52b5c/);
  assert.equal(plan.barGate.needAction, 3, 'gate action(2)==3 @0x52b40 (04_c_misbg panel)');
  // the gauges resolver STILL fails closed for mission (pin unmoved) — this
  // plan composes the helper primitives, never the throwing resolver:
  assert.throws(() => planAchievementBarForFrame('mission', { count: 7 }), /unmodelled in the port \(fail closed\)/);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4MissionPage(ctx, plan, { records: RECORDS });
  assert.equal(receipt.bar.budget, helper.budget);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), helper.budget * 12,
    'pixels == budget columns x 12 rows — cells/tabs/nav/chrome add nothing');
  assert.throws(() => paintRoP4MissionPage(fakeCtx(400, 240), plan, null),
    /fill and tail pixel bytes/, 'non-empty bar without the staged strips fails closed');
  // 800x480: the same count-driven budget lands on the shifted live anchor
  const big = planOf({ tab: 0, w: 800, h: 480 });
  assert.equal(big.achievement.budget, helper.budget, 'device-independent count arithmetic');
  assert.equal(big.achievement.startX, 316);
});

/* ---------------- 4. paging: clamp like CM_MovePage, wrap per the arms ---------------- */

test('paging: tab0 1<->2 with wrap (@0x520bc/@0x52418), single-page tabs clamp (@0xab700), detail clears', () => {
  const ctl = controllerOf();
  const next1 = ctl.tapPage(12);
  assert.equal(next1.page, 2, 'tab0 next -> page 2 (@0x522d8 SetPage(12*page))');
  assert.equal(next1.pageCount, 2, '24/12 = 2 pages');
  assert.equal(next1.sfx, 1622, '@0x52138 add #6 (0x656)');
  const next2 = ctl.tapPage(12);
  assert.equal(next2.page, 1, 'next from the last page wraps to 1 (@0x520bc SetPage(0))');
  const prev = ctl.tapPage(13);
  assert.equal(prev.page, 2, 'prev from page 1 wraps to the last (@0x52168 -> @0x52418 SetPage(12*(max-1)))');
  ctl.tapDetail();
  assert.equal(ctl.snapshot().detail, true);
  ctl.tapPage(12);
  assert.equal(ctl.snapshot().detail, false, 'paging clears the [frame,#0x98] flag (@0x52120/@0x521e0)');
  // tab1: 6 ids -> 1 page; the @0xab700 guard refuses any advance
  ctl.tapTab(10);
  assert.equal(ctl.snapshot().page, 1);
  assert.equal(ctl.tapPage(12).page, 1, 'single-page next clamps');
  assert.equal(ctl.tapPage(13).page, 1, 'single-page prev clamps');
  assert.equal(ctl.tapPage(12).pageCount, 1);
  const p1 = ctl.plan({ w: 400, h: 240 });
  assert.equal(p1.cells[5].listIndex, 5, '6-id tab: page 1 rows 0..5');
  assert.equal(p1.cells[5].activated, true);
});

/* ---------------- 5. tabs recount from the bank, never a cache ---------------- */

test('tab tap recounts after the bank changes under it; CM_TabInit totals 24/6/10/8', () => {
  const bank = syntheticBank();
  const ctl = controllerOf({ bank, sfx: () => {} });
  assert.equal(ctl.tapTab(9).attained, 7, 'tab0 -> 7');
  assert.equal(ctl.tapTab(10).attained, 1, 'tab1 -> 1');
  setRoP4MissionSwitch(bank, 2, 1); // group 0 gains id 2 (bank changes under the controller)
  const re = ctl.tapTab(9);
  assert.equal(re.tab, 0);
  assert.equal(re.total, 24);
  assert.equal(re.attained, 8, 'READER is the bank: recount @0x51bc0 sees the new bit');
  assert.equal(ctl.tapTab(10).attained, 2, 'tab1 recount sees id 2 too');
  assert.equal(ctl.tapTab(11).attained, 3, 'tab2 {6,9,14}');
  assert.equal(ctl.tapTab(31).tab, 3);
  assert.equal(ctl.tapTab(31).total, 8);
  assert.deepEqual(ROP4_CM_TAB_BUTTONS.map((t) => t.total), [24, 6, 10, 8], '@0x90f0c arms');
  assert.deepEqual(ROP4_CM_TAB_BUTTONS.map((t) => t.comp), [9, 10, 11, 31]);
  assert.throws(() => ctl.tapTab(12), /outside CM_TabInit buttons/);
  // tab tap resets page + detail + selection (CM_TabInit re-arm @0xab6d4/@0xab71c/@0xab6f0)
  ctl.tapPage(12);
  ctl.tapDetail();
  const t0 = ctl.tapTab(9);
  assert.equal(t0.page, 1);
  assert.equal(ctl.snapshot().detail, false, 'tab arm clears [frame,#0x98] (@0x52074-@0x52078)');
  assert.equal(ctl.snapshot().selected, null, 'tab arm clears the selection flag (@0x52064-@0x52068)');
});

/* ---------------- 6. nav + back + SFX seams ---------------- */

test('nav 4/5/6 -> (5,4)/(5,7)/(5,8) + SFX 1622; comp 7 noop; back 28 -> TopState(4,0) + SFX 1618', () => {
  const played = [];
  const switched = [];
  const ctl = controllerOf({ sfx: (id) => played.push(id), changeFrame: (v, s) => switched.push([v, s]) });
  const a4 = ctl.tapNav(4);
  assert.deepEqual([a4.verb, a4.frame, a4.screen], [5, 4, 'ProfileBase'], 'comp 4 -> (5,4) @0x51fdc');
  assert.equal(a4.sfx, 1622);
  assert.match(a4.via, /@0x51fd/);
  const a5 = ctl.tapNav(5);
  assert.deepEqual([a5.verb, a5.frame, a5.screen], [5, 7, 'Keyword'], 'comp 5 -> (5,7) @0x5201c');
  const a6 = ctl.tapNav(6);
  assert.deepEqual([a6.verb, a6.frame, a6.screen], [5, 8, 'ColEnd'], 'comp 6 -> (5,8) @0x5202c (SFX 1622 @0x51ff0)');
  assert.equal(ctl.tapNav(7).action, 'noop', 'comp 7 = self, table slot @0x51eb4 -> @0x51fcc');
  const back = ctl.tapBack();
  assert.deepEqual([back.verb, back.sub, back.screen], [4, 0, 'TopState'], 'comp 28 -> TopState(4,0) @0x51f5c');
  assert.equal(back.sfx, 1618, 'SFX 0x652 @0x51f74');
  assert.match(back.via, /@0x51f5c/);
  assert.deepEqual(switched, [[5, 4], [5, 7], [5, 8], [4, 0]], 'the host changeFrame seam carried every frame pair');
  assert.deepEqual(played, [1622, 1622, 1622, 1618], 'the host sfx seam played exactly the named ids');
  assert.deepEqual([ROP4_MISSION_SFX.nav, ROP4_MISSION_SFX.back], [1622, 1618], 'tap-table ids (0x656/0x652)');
});

/* ---------------- 7. tap(x,y,{w,h}) routes the LIVE rects ---------------- */

test('tap(x,y,{w,h}) resolves tabs/cells/back/pages/detail from the live plan at both sizes', () => {
  const ctl = controllerOf({ sfx: () => {}, changeFrame: () => {} });
  for (const display of [{ w: 400, h: 240 }, { w: 800, h: 480 }]) {
    ctl.tapTab(9); // reset selection/detail/page per size leg
    const plan = ctl.plan(display);
    const tab31 = plan.tabs.find((t) => t.comp === 31);
    assert.equal(ctl.tap(tab31.rect.x + 5, tab31.rect.y + 5, display).tab, 3, 'tep_m03 tap -> CM_TabInit(31)');
    const next = plan.pageComps.next;
    assert.equal(ctl.tap(next.rect.x + 3, next.rect.y + 3, display).action, 'page');
    const cell = plan.cells[0];
    const cellTap = ctl.tap(cell.rect.x + 2, cell.rect.y + 2, display);
    assert.equal(cellTap.action, 'mission-cell', 'id 0 selected (locked cell is still selectable @0x52208)');
    assert.equal(cellTap.sfx, 1642, 'cell tap SFX 0x66a @0x52354');
    const detail = plan.detailToggle;
    assert.equal(ctl.tap(detail.rect.x + 5, detail.rect.y + 5, display).action, 'mission-detail');
    const back = plan.back;
    assert.equal(ctl.tap(back.rect.x + 2, back.rect.y + 2, display).action, 'back');
    assert.equal(ctl.tap(0, 0, display).action, 'none', 'empty space hits nothing');
    // deactivated past-total cells are NOT hittable (tab1: cells 6..11)
    ctl.tapTab(10);
    const p1 = ctl.plan(display);
    assert.equal(hitRoP4Mission(p1, p1.cells[9].rect.x + 1, p1.cells[9].rect.y + 1), null,
      'comp 25 deactivated on a 6-id tab — no tap (@0x51754)');
    assert.deepEqual(hitRoP4Mission(p1, p1.cells[1].rect.x + 1, p1.cells[1].rect.y + 1).id, 1);
  }
});

/* ---------------- 8. cells, detail toggle, CollectDetail STATE ---------------- */

test('cell select/unselect + detail toggle flip + already-open arms carry the CollectDetail (2,6) STATE', () => {
  const switched = [];
  const ctl = controllerOf({ sfx: () => {}, changeFrame: (v, s) => switched.push([v, s]) });
  const sel = ctl.tapCell(1);
  assert.equal(sel.action, 'mission-cell');
  assert.equal(sel.id, 1);
  assert.equal(sel.achieved, true);
  assert.match(sel.via, /CM_SetMissionInfo @0x514a8/);
  const un = ctl.tapCell(1);
  assert.equal(un.action, 'mission-cell-unselect', 'second tap deselects (@0x5224c-@0x522d0 -> action 4)');
  const d1 = ctl.tapDetail();
  assert.equal(d1.action, 'mission-detail');
  assert.equal(d1.detail, true, 'flip [frame,#0x98] (mission-frame.md §1/§3)');
  assert.equal(d1.sfx, 1622, '@0x51fb8 add r1,#6 (0x656)');
  assert.equal(d1.collectDetail, undefined, 'first flip only arms the popup');
  ctl.tapCell(1); // reselect with detail up
  const d2 = ctl.tapDetail();
  assert.equal(d2.detail, false);
  assert.deepEqual(d2.collectDetail.changeFrame, [2, 6], 'already-open path @0x523f8 ChangeFrame(2,6)');
  assert.match(d2.collectDetail.returnMarker, /@0x52410/);
  assert.deepEqual(switched.at(-1), [2, 6]);
  assert.equal(ctl.snapshot().selected, 1, 'the CollectDetail arm keeps the selection (@0x523f8 touches only the flag path)');
  assert.equal(ctl.tapCell(1).action, 'mission-cell-unselect');
  const sel2 = ctl.tapCell(1);
  assert.equal(sel2.action, 'mission-cell');
  ctl.tapDetail(); // detail up again
  const cd = ctl.tapCell(1);
  assert.equal(cd.action, 'collect-detail', 'selected cell + detail -> CollectDetail @0x5239c');
  assert.deepEqual(cd.changeFrame, [2, 6]);
  assert.match(cd.paintFailClosed.paint, /PD_SetInfo @0x5397c/);
  assert.match(cd.paintFailClosed.paint, /hub-faithful\.md/);
  assert.deepEqual(switched.at(-1), [2, 6]);
  // deactivated past-total cells take no tap at all
  ctl.tapTab(10); // tab1: 6 ids
  const off = ctl.tapCell(6);
  assert.equal(off.action, 'none');
  assert.match(off.note, /deactivated past-total/);
});

/* ---------------- 9. pixels: only the bar paints, blank canvas 0 ---------------- */

test('empty bank: budget 0 paints NOTHING (canvas scores 0); full-page paint adds only bar columns', () => {
  const plan = planOf({ bank: [0, 0, 0], tab: 0 });
  assert.equal(plan.attained, 0);
  assert.equal(plan.achievement.budget, 0);
  const ctx = fakeCtx(400, 240);
  const receipt = paintRoP4MissionPage(ctx, plan, null); // no strips needed at budget 0
  assert.equal(receipt.paintedPixels, 0);
  assert.equal(countRop4PaintedPixels(ctx.data, 400 * 240), 0, 'blank canvas scores 0');
  const full = fakeCtx(400, 240);
  const seven = planOf({ tab: 0 });
  const r2 = paintRoP4MissionPage(full, seven, { records: RECORDS });
  assert.equal(seven.achievement.budget, 62, '7/24 -> pct 29 -> floor(29*216/100) = 62');
  assert.equal(r2.paintedPixels, 62 * 12);
  assert.equal(countRop4PaintedPixels(full.data, 400 * 240), 62 * 12,
    'only the bar columns land — 12-cell page, tabs, nav, chrome add zero pixels');
});

/* ---------------- 10. fails closed BY NAME (art + strings) ---------------- */

test('unstaged art and undecoded strings fail closed by NAME (cell frames still painted in the plan)', () => {
  const plan = planOf({ tab: 3, detail: true, selected: 0 });
  const names = JSON.stringify({
    comps: plan.comps.map((c) => c.artFailClosed),
    cells: plan.cells.map((c) => c.artFailClosed),
    tabs: plan.tabs.map((t) => [t.artFailClosed, t.titleFailClosed]),
    nav: plan.nav.map((n) => n.artFailClosed),
    back: plan.back.artFailClosed,
    pages: [plan.pageComps.next.artFailClosed, plan.pageComps.prev.artFailClosed],
    detail: plan.detailToggle.artFailClosed,
    chrome: plan.chromeFailClosed.map((c) => `${c.label}:${c.art}`),
    text: plan.textFailClosed,
  });
  for (const label of ['04_c_miss01', '04_c_miss12', '04_c_tep_all', '04_c_tep_m01', '04_c_tep_m02', '04_c_tep_m03',
    '04_c_m_pro', '04_c_m_key', '04_c_m_end', '04_c_m_miss', '00_c_close', '04_c_box_nex', '04_c_box_pre',
    '04_c_boxmore', '04_c_misbg', '04_c_chain', '04_c_scrollbar', '04_c_box', '01_m_bg', '03_i_btn_back',
    '03_i_btn_next', '03_i_btn_pre', 'tag_GbmData_for_UI']) {
    assert.ok(names.includes(label), `${label} named in the fail-closed set`);
  }
  assert.equal(plan.comps.find((c) => c.comp === 31).art, 171, 'tab-3 art id carried (UI-auto unstaged)');
  assert.match(plan.comps.find((c) => c.comp === 31).artFailClosed, /04_c_tep_m03/);
  // the string bank: ids decoded, strings UNDECODED -> named, never invented
  assert.match(plan.tabTitleText.failClosed, /tab title text 206 .*@0x77748 UNDECODED/, 'tab3 title text 206 fails closed by name');
  assert.match(plan.tabTitleText.paintedBy, /host text pass/);
  const category = plan.detailPopup.slots.find((s) => s.slot === 'category');
  assert.equal(category.text, null);
  assert.equal(category.textId, 206, '0xcc + group(id 16 == 2) @0x515ac');
  assert.match(category.failClosed, /category label text.*UNDECODED/);
  // catalog text is data, not invented: the selected row's title/dsc ride through
  assert.equal(plan.list[0], 16, 'tab3 (group 2) list starts at catalog id 16');
  assert.equal(plan.detailPopup.selected.id, 16);
  assert.equal(plan.detailPopup.slots.find((s) => s.slot === 'title').text, CONTENT.missions.find((m) => m.id === 16).title);
  assert.equal(plan.detailPopup.slots.find((s) => s.slot === 'dsc').text, CONTENT.missions.find((m) => m.id === 16).dsc);
  // cell frames (rects) are painted in the PLAN even while the art fails closed
  for (const c of plan.cells) assert.ok(c.rect.w > 0 && c.rect.h > 0, `${c.label} rect carried`);
});

/* ---------------- 11. geometry provenance: re-walk the staged blob ---------------- */

test('scene-9 blob cells re-walked from record df1882_0 match the table the paint embeds (32 comps, exact EOF)', () => {
  const blob = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
  assert.equal(crypto.createHash('sha256').update(blob).digest('hex'), UISCENE_BLOB_ROP4.recordSha256, 'record identity');
  let p = 0;
  const nlen = blob[p]; p += 1; p += nlen; p += 2;
  const sceneCount = blob[p]; p += 1;
  assert.equal(sceneCount, 27);
  const want = new Map(MISSION_SCENE9_BLOBS.comps.map((c) => [c.comp, c]));
  assert.equal(want.size, 32);
  const seen = new Map();
  for (let s = 0; s < sceneCount; s += 1) {
    const sl = blob[p]; p += 1;
    const sceneName = blob.toString('latin1', p, p + sl); p += sl;
    p += 1;
    const compCount = blob[p]; p += 1;
    const hit = sceneName.includes('9_COLLEC_MISS');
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
  assert.equal(seen.size, 32, 'all 32 scene-9 comps found');
  for (const [comp, cell] of want) {
    const got = seen.get(comp);
    assert.equal(got.at, cell.at, `comp ${comp} blob offset (7496..8424)`);
    assert.equal(got.label, cell.label);
    assert.deepEqual({ x: got.x, y: got.y, wp: got.wp, hp: got.hp, art: got.art },
      { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art },
      `comp ${comp} cell values`);
    if (cell.frame) assert.deepEqual(got.frames[0], cell.frame, `comp ${comp} state cell`);
    else assert.equal(got.frames.length, 0, `comp ${comp} frameless`);
  }
});

/* ---------------- 12. plan shape: per-comp native index + art + live pos ---------------- */

test('plan carries native comp indices 0..31, art records, live positions, and the reader fields', () => {
  const plan = planOf({ tab: 0, page: 2 });
  assert.deepEqual([...new Set(plan.comps.map((c) => c.comp))], [...Array(32).keys()], 'every native comp index');
  assert.equal(plan.cls, 'Mission');
  assert.equal(plan.uiScene, '9_COLLEC_MISS');
  assert.deepEqual(plan.primary, [2, 9]);
  assert.equal(plan.frame, 9, 'native frame sub 9 carried (gallery spread shape)');
  assert.equal(plan.verb, 5, 'sibling verb 5');
  assert.equal(plan.cellsPerPage, 12, 'mov fp,#0xc @0x517dc');
  assert.equal(plan.page, 2);
  assert.equal(planOf({ tab: 0, page: 99 }).page, 2, 'page clamps into pageCount (@0xab700 guard)');
  assert.throws(() => planOf({ page: 0 }), /@0xab750 clamp/);
  assert.equal(plan.cells[0].listIndex, 12, 'page 2 starts at list index (page-1)*12 @0x51844');
  assert.equal(plan.cells[0].comp, 16, 'mov r5,#0x10 @0x517f8');
  assert.equal(plan.cells[11].rect.y, 34 + 120, 'row 2 y = 34 + trunc(50*240/100)');
  assert.equal(plan.tabs.filter((t) => t.active).length, 1, 'one active tab (tab reset @0x51d50-@0x51d90)');
  assert.equal(plan.nav.length, 4, 'comps 4/5/6/7 with the self no-op');
  assert.deepEqual(plan.bankBytes, syntheticBank(), 'the bank is echoed for the audit, never mutated by the build');
  assert.ok(Object.isFrozen(plan) && Object.isFrozen(plan.cells[0]), 'plans are frozen values');
});
