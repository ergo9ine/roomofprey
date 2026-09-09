/** RoP6 (회색도시 2) Collection screen (gap G4) proofs.
 *
 * Drives the REAL shipped form-21 blob + xlsx sheets through the real model
 * (`src/ui/rop6/collection.js`) and paint (`src/render/rop6/collection-paint.js`).
 * Guest vaddrs cite the pack-6 main binary (libmyst2.original.4a6c17d3.arm32).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseFttContainer, decodeFttEntry } from '../src/render/rop6/ftt.js';
import { parseRoP6Forms } from '../src/ui/rop6/forms.js';
import { rop6UiFormElements } from '../src/ui/rop6/binder.js';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';
import {
  ROP6_COLLECTION_ART_GUARD_DRAWS,
  ROP6_COLLECTION_CHALLENGE22,
  ROP6_COLLECTION_CLAIM_TASK,
  ROP6_COLLECTION_FORM,
  ROP6_COLLECTION_MEDAL_BODY_SLOT,
  ROP6_COLLECTION_MEDAL_SLOTS,
  ROP6_COLLECTION_MEDAL_TITLE_SLOT,
  ROP6_COLLECTION_MODES,
  ROP6_COLLECTION_RECTS,
  ROP6_COLLECTION_TABMARKS,
  ROP6_COLLECTION_TABTOUCH,
  mountRoP6CollectionScreen,
  refreshRoP6CollectionTrophyRow,
  roP6CollectionRate,
  roP6CollectionRateText,
  roP6CollectionRowsModel,
  roP6CollectionSprintfMedal,
  rop6CollectionMedalForGrade,
  rop6CollectionWindow,
  routeRoP6CollectionIntent,
} from '../src/ui/rop6/collection.js';
import {
  loadRoP6CollectionArt,
  paintRoP6CollectionArt,
  paintRoP6CollectionList,
  paintRoP6CollectionMark,
  paintRoP6CollectionModeCounts,
  paintRoP6CollectionPlan,
  paintRoP6CollectionRates,
  paintRoP6CollectionScrollbar,
  planRoP6CollectionList,
  planRoP6CollectionPaint,
  roP6CollectionGaugeFill,
  roP6CollectionIndexText,
  roP6CollectionMedals,
  roP6CollectionNewCountText,
  roP6CollectionPointsText,
  roP6CollectionProgressText,
} from '../src/render/rop6/collection-paint.js';
import { createRoP6AudioController } from '../src/game/rop6/audio.js';
import { createRoP6Net } from '../src/game/rop6/net.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');
const A6 = path.join(ROOT, 'public', 'assets6');

function loadForm21() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
  return { form: forms[ROP6_COLLECTION_FORM - 1], blob: blobs[20], info: dec.get('/0') };
}
function loadTables() {
  const b = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
  return parseRoP6Tables(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}
const { form: FORM21, blob: BLOB21, info: INFO0 } = loadForm21();
const T = loadTables();
const dvOf = (rows) => new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
const sh = (n) => T.sheets[`SET_${String(n).padStart(2, '0')}`];
const fffd = (s) => [...s].filter((c) => c === '\uFFFD').length; // decode-based: a grep for the escape false-positives

function tiersOf(id) { // SET_19 tier thresholds s16@+8/+0xc/+0x10 ([r6,#8/#0xc/#0x10] @0x1694d2/@0x1694e6/@0x1694f8)
  const v = dvOf(sh(19).rows);
  return [v.getInt16(id * 24 + 8, true), v.getInt16(id * 24 + 0xc, true), v.getInt16(id * 24 + 0x10, true)];
}
function seedsOf(id) { // SET_19 newread seeds s8@+0x14 (InitChallenge @0x151032)
  return dvOf(sh(19).rows).getInt8(id * 24 + 0x14);
}

test('P6-CC form 21: blob pins + cited rects resolve by name', () => {
  assert.equal(BLOB21.length, 8368);
  assert.equal(FORM21.formId, 21);
  const els = rop6UiFormElements(BLOB21, INFO0, FORM21);
  assert.equal(els.length, 127);
  const byName = new Map(els.map((e) => [e.name, e]));
  const want = [
    ['m_pnlTouch_TrophyBtn', 8176, 911, 79, 220, 104], ['m_pnlTouch_EndingBtn', 8208, 911, 183, 220, 104],
    ['m_pnlTouch_ArtworkBtn', 8240, 911, 288, 220, 104], ['m_pnlTouch_SoundBtn', 8272, 911, 392, 220, 104],
    ['m_pnlTouch_TabBtn0', 8048, 758, -7, 154, 84], ['m_pnlTouch_TabBtn3', 8144, 295, -7, 154, 84],
    ['m_pnlTouch_CancelBtn', 8304, 5, -7, 135, 106],
    ['m_pnlTrophyBase', 1304, 0, 86, 904, 622], ['m_pnlEndingBase', 3240, 0, 86, 904, 622],
    ['m_pnlArtSoundBase', 4144, 0, 86, 904, 622],
    ['m_pnlTrophyFileBase', 1340, 0, 86, 942, 224], ['m_pnlEndingFileBase', 3276, 0, 86, 904, 203],
    ['m_pnlArtSoundFileBase', 4180, 0, 86, 904, 150],
    ['m_pnlEachModeCompRateArea', 5896, 169, 14, 465, 35], ['m_pnlTotalCompRateArea', 5864, 16, 14, 669, 35],
    ['m_pnlArtworkScreen', 8336, 0, 0, 1281, 769],
    ['m_pnlTouch_TrophyFile_Reword_AcceptBtn', 2892, 45, 138, 127, 101],
    ['m_pnlTouch_ArtSoundFile_ViewBtn', 4904, 25, 119, 124, 75],
    ['m_pnlTrophyFile_GageArea', 1872, 56, 233, 501, 16],
    ['m_sgArtSoundFile_StopBtn', 4788, 25, 119, 124, 75],
    ['m_sgSoundPlayingMark', 5732, 307, 471, 67, 27],
    ['m_pnlUpdateCount_Trophy0', 6452, 930, 82, 22, 35],
    ['m_pnlUpdateCount_Trophy2', 6644, 901, 82, 51, 35],
    ['m_pnlUpdateCount_Sound2', 7628, 901, 395, 51, 35],
    ['m_sgTabBtn0_NewMark', 7696, 729, -19, 114, 69],
    ['m_sgTabBtn3_NewMark', 7948, 266, -19, 114, 69],
  ];
  for (const [name, off, x, y, w, h] of want) {
    const e = byName.get(name);
    assert.ok(e, `named element ${name}`);
    assert.equal(e.offset, off, name);
    assert.deepEqual({ x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h }, { x, y, w, h }, name);
  }
  // Ending rows have NO touch panel anywhere in the blob (Dummy touch @0x165b4c).
  assert.ok(!els.some((e) => /EndingFile.*(Touch|Btn)/.test(e.name)), 'no ending row tap surface');
  // No Touch_StopBtn panel exists: the Stop clone carries its own tap handler
  // (SetEventHandler @0x169db8), hit-tested as the row's [row+0x1c] button.
  assert.ok(!els.some((e) => /Stop.*Touch|Touch.*Stop/.test(e.name)), 'no stop touch panel');
  // Tab-mark const pins (reversed order, matching the tab buttons).
  assert.deepEqual(ROP6_COLLECTION_TABMARKS.map((t) => [t.x, t.w, t.off]),
    [[729, 114, 7696], [574, 114, 7780], [420, 114, 7864], [266, 114, 7948]]);
  assert.deepEqual([ROP6_COLLECTION_RECTS.playingMark.x, ROP6_COLLECTION_RECTS.playingMark.y,
    ROP6_COLLECTION_RECTS.playingMark.w, ROP6_COLLECTION_RECTS.playingMark.h], [307, 471, 67, 27]);
});

test('P6-CC sheets: counts, strides, category census, subtab/rate/locked strings', () => {
  assert.deepEqual([sh(19).count, sh(19).stride], [99, 24]);
  assert.deepEqual([sh(20).count, sh(20).stride], [103, 20]);
  assert.deepEqual([sh(21).count, sh(21).stride], [30, 12]);
  assert.deepEqual([sh(22).count, sh(22).stride], [30, 12]);
  const census = (n, stride, at) => {
    const v = dvOf(sh(n).rows); const m = new Map();
    for (let r = 0; r < sh(n).count; r += 1) { const c = v.getInt16(r * stride + at, true); m.set(c, (m.get(c) || 0) + 1); }
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  };
  assert.deepEqual(census(19, 24, 0x16), [[0, 18], [1, 7], [2, 74]]); // b22 (BE §1)
  assert.deepEqual(census(20, 20, 2), [[0, 100], [1, 1], [2, 1], [3, 1]]);
  assert.deepEqual(census(21, 12, 0), [[0, 30]]); // artwork subtabs 1,2 are empty on shipped data
  assert.deepEqual(census(22, 12, 0), [[0, 29], [1, 1]]);
  const v7 = dvOf(sh(7).rows);
  const s7 = (slot) => getRoP6Text(T, v7.getUint32(slot, true));
  assert.deepEqual([0x84, 0x88, 0x8c].map(s7), ['게임진행', '수집요소', '기타']);
  assert.deepEqual([0x90, 0x94, 0x98, 0x9c].map(s7), ['배드', '노멀', '트루', '히든']);
  assert.deepEqual([0xa0, 0xa4, 0xa8].map(s7), ['시나리오', '클로즈업', '보너스']);
  assert.deepEqual([0xac, 0xb0].map(s7), ['BGM', '보너스']);
  assert.deepEqual([0x68, 0x6c, 0x70, 0x74, 0x78].map(s7), [
    '전체 수집율 %d%% (%d/%d)', '도전과제 수집율 %d%% (%d/%d)', '엔딩 수집율 %d%% (%d/%d)',
    '아트워크 수집율 %d%% (%d/%d)', '사운드 수집율 %d%% (%d/%d)',
  ]);
  assert.equal(s7(0x7c), '--달성해야 정보 표시--');
  assert.equal(s7(0x80), '--수집하지 못한 항목--');
  for (let off = 0x68; off <= 0xb0; off += 4) assert.equal(fffd(s7(off)), 0, `SET_07 slot 0x${off.toString(16)}`);
});

test('P6-CC sheets: numeric lanes (tiers, art sets, sound ids) + 9998 leg dead', () => {
  let tierMax = 0;
  for (let id = 0; id < 99; id += 1) for (const t of tiersOf(id)) { if (t > tierMax) tierMax = t; }
  assert.ok(tierMax > 0 && tierMax <= 9998, `max tier ${tierMax} keeps the >9998 leg @0x16946a dead`);
  const v21 = dvOf(sh(21).rows);
  for (let r = 0; r < 30; r += 1) { // LoadImgSet args @0x169e82/@0x169e98
    assert.ok(v21.getInt16(r * 12 + 8, true) >= 0 && v21.getInt16(r * 12 + 8, true) < 1940, `art set row ${r}`);
    assert.equal(v21.getInt16(r * 12 + 10, true), 0, `art cut row ${r}`);
  }
  const v22 = dvOf(sh(22).rows);
  for (let r = 0; r < 30; r += 1) { // ChPlaySound arg @0x169d34; all < SOUND rows
    const id = v22.getInt16(r * 12 + 2, true);
    assert.ok(id >= 0 && id < sh(1).count, `sound id row ${r}`);
    assert.ok(getRoP6Text(T, dvOf(sh(1).rows).getUint32(id * 24 + 16, true)).length > 0);
  }
  // Newread seeds: 25 ones (fresh-device trophy badges + 25% — InitChallenge @0x151032).
  let ones = 0; const perCat = [0, 0, 0];
  const v19 = dvOf(sh(19).rows);
  for (let id = 0; id < 99; id += 1) {
    if (seedsOf(id) === 1) { ones += 1; perCat[v19.getInt16(id * 24 + 0x16, true)] += 1; }
    else assert.equal(seedsOf(id), 0, `seed row ${id}`);
  }
  assert.equal(ones, 25);
  assert.deepEqual(perCat.reduce((a, b) => a + b, 0), 25);
  assert.deepEqual(perCat, [18, 7, 0], 'AV9 C4: cats 0-1 fully new, cat 2 none');
});

test('P6-CC model fresh-zero: all locked, 0% everywhere, locked strings exact', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf } });
  assert.equal(model.modes.length, 4);
  assert.deepEqual(model.modes.map((m) => m.subs.map((s) => s.rows.length)), [[18, 7, 74], [100, 1, 1, 1], [30, 0, 0], [29, 1]]);
  assert.deepEqual(model.modes.map((m) => m.subs.map((s) => s.name)),
    [['게임진행', '수집요소', '기타'], ['배드', '노멀', '트루', '히든'], ['시나리오', '클로즈업', '보너스'], ['BGM', '보너스']]);
  for (const m of model.modes) {
    assert.equal(m.rate.got, 0, m.key); assert.equal(m.rate.pct, 0, m.key);
    for (const s of m.subs) for (const r of s.rows) {
      assert.equal(r.isNew, false);
      if (m.key === 'trophy') { assert.equal(r.achieved, false); assert.equal(r.name, '--달성해야 정보 표시--'); }
      else { assert.equal(r.unlocked, false); assert.equal(r.name, '--수집하지 못한 항목--'); }
    }
  }
  assert.deepEqual([model.totalRate.got, model.totalRate.total, model.totalRate.pct], [0, 262, 0]);
  assert.equal(model.totalRateText, '전체 수집율 0% (0/262)');
  assert.equal(model.modes[0].rateText, '도전과제 수집율 0% (0/99)');
  assert.deepEqual(model.newCounts, [0, 0, 0, 0]);
});

test('P6-CC model seeded+unlocked: badges, rates, min-1 rule, content rows', () => {
  const extra = new Map([[0, new Map([[0, 1], [1, 2], [100, 1]])], [1, new Map([[0, 1]])], [2, new Map([[0, 2]])]]);
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getExtra: (k, id) => extra.get(k)?.get(id) ?? 0, getNewread: seedsOf },
  });
  assert.deepEqual(model.newCounts, [25, 2, 1, 0]); // 25 seeds + extra==1 rows
  assert.deepEqual(model.modes[0].rate, { got: 25, total: 99, pct: 25 });
  assert.equal(model.modes[0].rateText, '도전과제 수집율 25% (25/99)');
  assert.deepEqual(model.modes[1].rate, { got: 3, total: 103, pct: 2 }); // 100*3/103 = 2.9 -> 2
  assert.equal(model.modes[1].rateText, '엔딩 수집율 2% (3/103)');
  assert.deepEqual(model.modes[3].rate, { got: 1, total: 30, pct: 3 }); // 100*1/30 = 3.3 -> 3
  const seedsOnly = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  assert.deepEqual([seedsOnly.totalRate.got, seedsOnly.totalRate.total, seedsOnly.totalRate.pct], [25, 262, 9]); // trunc(2500/262)
  assert.equal(seedsOnly.totalRateText, '전체 수집율 9% (25/262)');
  assert.deepEqual(roP6CollectionRate(1, 262), { got: 1, total: 262, pct: 1 }); // min-1 @0x16929a
  assert.deepEqual(roP6CollectionRate(0, 0), { got: 0, total: 0, pct: 0 }); // empty art subtab
  assert.equal(roP6CollectionRateText('사운드 수집율 %d%% (%d/%d)', { got: 29, total: 30, pct: 96 }), '사운드 수집율 96% (29/30)');
  const end0 = model.modes[1].subs[0].rows[0];
  assert.deepEqual([end0.unlocked, end0.isNew, end0.name], [true, true, '핸들링']);
  assert.ok(end0.desc.includes('소완국') && end0.hasHint && end0.hint.length > 0);
  assert.equal(fffd(end0.name + end0.desc + end0.hint), 0);
  const end1 = model.modes[1].subs[0].rows[1];
  assert.deepEqual([end1.unlocked, end1.isNew], [true, false]); // state 2 = seen
  const art0 = model.modes[2].subs[0].rows[0];
  assert.deepEqual([art0.name, art0.set, art0.cut], ['혼란', 727, 0]);
  const snd0 = model.modes[3].subs[0].rows[0];
  assert.equal(snd0.name, ' Twilight');
});

test('P6-CC model trophy progress: tiers, clamps, points cascade, gauge math', () => {
  const id = 21; // shipped three-tier row: [50,100,150] x [10,100,300] (BE's [20,100,597] triple exists nowhere at the code offsets)
  assert.deepEqual(tiersOf(id), [50, 100, 150]);
  const mk = (nr, grade, counter) => roP6CollectionRowsModel({
    tables: T, sw: { tiers: tiersOf, getNewread: (i) => (i === id ? nr : 0), getGrade: (i) => (i === id ? grade : 0), getCounter: (i) => (i === id ? counter : 0) },
  }).modes[0].subs.flatMap((s) => s.rows).find((r) => r.id === id);
  const r0 = mk(1, 0, 7);
  assert.deepEqual([r0.next, r0.max, r0.cur, r0.points, r0.over9998], [50, 150, 7, 10, false]);
  assert.equal(roP6CollectionProgressText(r0), '7/50');
  assert.equal(roP6CollectionGaugeFill(r0.cur, r0.next), Math.trunc((7 * 501) / 50));
  const r1 = mk(1, 1, 120);
  assert.deepEqual([r1.next, r1.cur, r1.points], [100, 120, 100]);
  assert.equal(roP6CollectionGaugeFill(r1.cur, r1.next), 501); // cur >= next -> full @0x169556
  const r2 = mk(1, 3, 9999);
  assert.deepEqual([r2.next, r2.cur, r2.points], [150, 150, 300]); // grade 3 -> tier 2 @0x150dae; cur clamps to next @0x16945c
  assert.equal(roP6CollectionGaugeFill(0, 20), 0); // cur <= 0 -> 0 @0x1695bc
  assert.equal(roP6CollectionGaugeFill(5, 0), 0);
  assert.deepEqual(roP6CollectionMedals(0), { bronze: false, silver: false, gold: false, blank: true });
  assert.deepEqual(roP6CollectionMedals(2), { bronze: true, silver: true, gold: false, blank: false });
  assert.equal(roP6CollectionIndexText({ pos: 41, achieved: true }), '42'); // pos+1 through %.2d @0x7b15d0
  assert.equal(roP6CollectionIndexText({ pos: 0, achieved: true }), '01'); // zero-padded pair
  assert.equal(roP6CollectionIndexText({ pos: 0, achieved: false }), ''); // locked = blank (empty +0x48)
  assert.equal(roP6CollectionProgressText({ next: null }), '');
  assert.equal(roP6CollectionProgressText({ cur: 7, next: 50, over9998: false }), '7/50'); // %d/%d @0x7b15e0
  assert.equal(roP6CollectionProgressText({ cur: 7, next: 10050, over9998: true }), '7/???'); // %d/??? @0x7b15d8
  assert.equal(roP6CollectionPointsText({ points: 300 }), '+300'); // +%d @0x7b15e8
  assert.equal(roP6CollectionPointsText({ points: 0 }), '');
  assert.equal(ROP6_COLLECTION_CLAIM_TASK, 0x2a); // movs r0,#0x2a @0x169a28
});

test('P6-CC mount: mode/subtab taps, form cross-check, scroll windows', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const els = rop6UiFormElements(BLOB21, INFO0, FORM21);
  assert.deepEqual([scr.state.mode, scr.state.sub], [0, 0]);
  // Every mode touch rect routes to its named panel: the centre's topmost
  // blob element is the mode panel itself, barring only the fullscreen
  // artwork overlay @8336 (hidden unless art is open — entry usability).
  for (const m of ROP6_COLLECTION_MODES) {
    const cx = m.touch.x + 4; const cy = m.touch.y + 4;
    assert.deepEqual(scr.tapMode(cx, cy), { kind: 'mode', mode: m.idx, key: m.key });
    const stack = els.filter((e) => cx >= e.rect.x && cx < e.rect.x + e.rect.w && cy >= e.rect.y && cy < e.rect.y + e.rect.h)
      .map((e) => e.offset).sort((a, b) => a - b);
    assert.ok(stack.includes(m.touch.off), `${m.key}: panel covers its centre`);
    assert.ok(stack.every((o) => o <= m.touch.off || o === 8336), `${m.key}: nothing above but the overlay`);
  }
  assert.deepEqual(scr.tapMode(0, 500), { kind: 'none', why: 'hit-elsewhere' });
  // Subtabs: ending has 4 live, sound 2; artwork sub 2 switches to an EMPTY list.
  scr.tapMode(915, 187);
  assert.equal(scr.tapTab(762, 10).sub, 0);
  assert.equal(scr.tapTab(300, 10).sub, 3);
  assert.equal(scr.subtab().rows.length, 1); // 히든 = row 102 only
  scr.tapMode(915, 396);
  assert.equal(scr.tapTab(300, 10).kind, 'none'); // only 2 live in sound mode
  scr.tapMode(915, 292);
  assert.equal(scr.tapTab(454, 10).sub, 2);
  assert.equal(scr.subtab().rows.length, 0); // 보너스 artwork: empty on shipped data
  assert.deepEqual(scr.window(), { first: 0, last: -1, y0: 0, scroll: 0, max: 0, count: 0 });
  // Scroll: trophy sub 0 (18 rows x 224 over 622): first/last/y0 verbatim.
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  assert.deepEqual(scr.window(), { first: 0, last: 2, y0: 0, scroll: 0, max: 18 * 224 - 622, count: 18 });
  scr.scrollTo(224);
  assert.deepEqual(scr.window(), { first: 1, last: 3, y0: 0, scroll: 224, max: 18 * 224 - 622, count: 18 });
  scr.scrollTo(10 ** 9);
  const wmax = scr.window();
  assert.equal(wmax.scroll, 18 * 224 - 622);
  assert.equal(wmax.last, 17);
  const r0 = scr.rowRect(1);
  assert.deepEqual([r0.x, r0.w, r0.h], [0, 904, 224]); // base origin + pitch stack @0x168894
  // Cancel + artwork-screen taps.
  assert.deepEqual(scr.tapCancel(10, 10), { kind: 'cancel', cite: '@0x16a448' });
  assert.deepEqual(scr.tapCancel(500, 500), { kind: 'none', why: 'hit-elsewhere' });
  assert.deepEqual(scr.tapArtwork(640, 384), { kind: 'none', why: 'artwork-closed' });
  assert.throws(() => mountRoP6CollectionScreen({ formId: 20 }, model), /form 21/);
  assert.throws(() => mountRoP6CollectionScreen(FORM21, { modes: [] }), /bad-model/);
});

test('P6-CC taps: claim/view/play intents, refusals, release-new writes', () => {
  const extra = new Map([[1, new Map([[0, 1]])], [2, new Map([[0, 2]])]]);
  const writes = [];
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf, getRewardable: (i) => (i === 0 ? 1 : 0),
      getExtra: (k, id) => extra.get(k)?.get(id) ?? 0,
      setExtra: (k, id, v) => writes.push(['extra', k, id, v]),
      setNewread: (id, v) => writes.push(['newread', id, v]),
    },
  });
  const hostSw = { setExtra: (k, id, v) => writes.push(['extra', k, id, v]), setNewread: (id, v) => writes.push(['newread', id, v]) };
  const scr = mountRoP6CollectionScreen(FORM21, model, { sw: hostSw });
  // Trophy row 0 (cat 0, pos 0): claim button tap -> T42 intent (routed by route()).
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  const rr = scr.rowRect(0);
  const claim = scr.tapRow(rr.x + 45 + 4, rr.y + 52 + 4);
  assert.deepEqual(claim, { kind: 'claim', id: 0, qi: 0, task: 0x2a, cite: '@0x165e20/@0x169a32' });
  assert.deepEqual(scr.tapRow(rr.x + 400, rr.y + 40), { kind: 'none', why: 'trophy-body-untappable' });
  // Ending rows: Dummy touch, always none.
  scr.tapMode(915, 187); scr.tapTab(762, 10);
  const er = scr.rowRect(0);
  assert.deepEqual(scr.tapRow(er.x + 400, er.y + 40), { kind: 'none', why: 'ending-dummy-touch (@0x165b4c)' });
  // Artwork row 0 unlocked: view -> art intent -> close by screen tap.
  scr.tapMode(915, 292); scr.tapTab(762, 10);
  const ar = scr.rowRect(0);
  const view = scr.tapRow(ar.x + 25 + 4, ar.y + 33 + 4);
  assert.deepEqual(view, { kind: 'view-art', id: 0, set: 727, cut: 0, cite: '@0x169e88' });
  assert.deepEqual(scr.tapRow(ar.x + 400, ar.y + 40), { kind: 'none', why: 'artwork-open' });
  // The 99-unit guard swallows the immediate close tap; 10 draws arm it.
  const early = scr.tapArtwork(640, 384);
  assert.equal(early.kind, 'none');
  assert.ok(early.why.includes('artwork-guard-99'));
  scr.stepArt(ROP6_COLLECTION_ART_GUARD_DRAWS);
  const closed = scr.tapArtwork(640, 384);
  assert.equal(closed.kind, 'close-art');
  // Artwork row 1 LOCKED (extra 0): no button.
  const ar1 = scr.rowRect(1);
  assert.deepEqual(scr.tapRow(ar1.x + 25 + 4, ar1.y + 33 + 4), { kind: 'none', why: 'locked-row-no-button (@0x165c3a)' });
  // Sound row 0 (state 2 = seen): play intent with the sheet sound id.
  scr.tapMode(915, 396); scr.tapTab(762, 10);
  const sr = scr.rowRect(0);
  const play = scr.tapRow(sr.x + 25 + 4, sr.y + 33 + 4);
  assert.equal(play.kind, 'play-sound');
  assert.equal(play.soundId, dvOf(sh(22).rows).getInt16(2, true)); // ChPlaySound arg @0x169d34
  // Release-new over the sound subtab: no news -> no writes; trophy subtab writes 2s.
  assert.deepEqual(scr.releaseNew(0, 28), { writes: [] });
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  const rel = scr.releaseNew(0, 17);
  assert.ok(rel.writes.length > 0 && rel.writes.every((w) => w.to === 2)); // SetChallengeNewRead(id,2) @0x16a2bc
  assert.ok(writes.some((w) => w[0] === 'newread' && w[2] === 2));
  // No host setters: named refusal, never throws.
  const bare = mountRoP6CollectionScreen(FORM21, roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } }));
  const refused = bare.releaseNew(0, 17);
  assert.equal(refused.refusal, 'rop6-collection-release-needs-host');
});

test('P6-CC paint: plans, pixels, rates, scrollbar, real artwork', async () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 0 && id < 3 ? 1 : 0) } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const px = new Uint8Array(1281 * 769);
  const texts = [];
  const ctx = {
    fill: 'none',
    setFill(k) { this.fill = k; },
    fillRect(x, y, w, h) {
      const y0 = Math.max(0, y); const y1 = Math.min(769, y + h);
      const x0 = Math.max(0, x); const x1 = Math.min(1281, x + w);
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) px[yy * 1281 + xx] = 1;
    },
    text(str, x, y, w, h, role) { texts.push({ str, x, y, w, h, role }); },
    drawImage() { texts.push({ str: '[art]', x: 0, y: 0, w: 0, h: 0, role: 'art' }); },
  };
  const plan = planRoP6CollectionList(scr);
  assert.equal(plan.mode, 'trophy');
  assert.equal(plan.rows.length, 3); // 622/224 -> first..last 0..2
  assert.ok(plan.rows[0].texts.some((t) => t.role === 'title' && t.str.length > 0));
  assert.ok(plan.rows.every((r) => r.gauge && r.medals));
  const stats = paintRoP6CollectionList(ctx, plan);
  assert.equal(stats.rows, 3);
  assert.ok(stats.texts > 0 && stats.fills > 0);
  const ink = px.reduce((a, b) => a + b, 0);
  assert.ok(ink > 20000, `non-blank paint (${ink} px)`); // a blank buffer fails here
  assert.ok(texts.some((t) => t.role === 'each-rate') === false); // rates painted separately
  const rstats = paintRoP6CollectionRates(ctx, scr);
  assert.equal(rstats.texts, 2);
  assert.ok(texts.some((t) => t.role === 'each-rate' && t.str === '도전과제 수집율 25% (25/99)'));
  assert.ok(texts.some((t) => t.role === 'total-rate' && t.str.startsWith('전체 수집율')));
  // Ending paint: locked rows show the locked template, unlocked show name+hint.
  scr.tapMode(915, 187); scr.tapTab(762, 10);
  const eplan = planRoP6CollectionList(scr);
  assert.equal(eplan.rows.length, 4); // 622/203 -> 0..3
  assert.ok(eplan.rows[0].texts.some((t) => t.role === 'title' && t.str === '핸들링'));
  assert.ok(eplan.rows[0].texts.some((t) => t.role === 'hint'));
  assert.ok(eplan.rows[3].texts.some((t) => t.role === 'locked' && t.str === '--수집하지 못한 항목--'));
  // Scrollbar: trophy sub 0 scrolls (18*224 > 622); sound sub 1 does not.
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  const sb = paintRoP6CollectionScrollbar(ctx, scr);
  assert.ok(sb.thumb && sb.thumb.h >= 20 && sb.thumb.h < 551);
  scr.tapMode(915, 396); scr.tapTab(608, 10);
  assert.deepEqual(paintRoP6CollectionScrollbar(ctx, scr), { thumb: null }); // 1x150 < 622
  // Real artwork through the real loader: opaque pixels land, blank fails.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = await loadRoP6CollectionArt({ kind: 'view-art', id: 0, set: 727, cut: 0 }, loader.loadImage);
  assert.ok(!art.refusal, `art refusal: ${art.refusal}`);
  assert.ok(art.opaquePx > 1000, `art 727/0 opaque ${art.opaquePx}`);
  const painted = paintRoP6CollectionArt(ctx, art);
  assert.equal(painted.painted, true);
  assert.deepEqual(painted.dst, { x: 0, y: 0, w: 1281, h: 769, off: 8336, id16: 0x7f });
  const bad = await loadRoP6CollectionArt({ kind: 'view-art', id: 0, set: 99999, cut: 0 }, loader.loadImage);
  assert.ok(bad.refusal.includes('rop6-collection-art-missing')); // refused by name, never throws
  assert.deepEqual(await loadRoP6CollectionArt({ kind: 'play-sound' }, loader.loadImage), { refusal: 'rop6-collection-art-bad-intent:play-sound' });
});

function makeRecordingAudio() {
  const els = new Map();
  const factory = ({ key }) => {
    const el = { loop: false, src: '', volume: 1, played: 0, paused: 0, play() { this.played += 1; }, pause() { this.paused += 1; } };
    els.set(key, el);
    return el;
  };
  const ctl = createRoP6AudioController({ tables: T, soundExists: () => true, createAudioElement: factory });
  return { ctl, els, ops: () => ctl.callsOf().map((c) => c.op) };
}

function soundRowFixture() {
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 2 && id === 0 ? 2 : 0) },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(915, 396); scr.tapTab(762, 10);
  const r = scr.rowRect(0);
  return { model, scr, pt: { x: r.x + 25 + 4, y: r.y + 33 + 4 } };
}

test('P6-CC sound route: enter→preview→preview→stop→leave order on the real controller, close→restore', async () => {
  const { scr, pt } = soundRowFixture();
  const { ctl, ops } = makeRecordingAudio();
  const soundId = scr.subtab().rows[0].soundId;
  const entered = scr.tapMode(915, 396);
  assert.deepEqual(await routeRoP6CollectionIntent(scr, entered, { audio: ctl }), { entered: false, left: false }, 'already in 3: no edge');
  assert.deepEqual(ops(), [], 'no verbs without the mode edge');
  const away = scr.tapMode(915, 83);
  assert.deepEqual(await routeRoP6CollectionIntent(scr, away, { audio: ctl }), { entered: false, left: true });
  const back = scr.tapMode(915, 396);
  assert.deepEqual(await routeRoP6CollectionIntent(scr, back, { audio: ctl }), { entered: true, left: false });
  const play1 = scr.tapRow(pt.x, pt.y);
  assert.equal(play1.kind, 'play-sound');
  assert.deepEqual(await routeRoP6CollectionIntent(scr, play1, { audio: ctl }), { previewed: 0, soundId });
  assert.deepEqual(scr.state.playing, { id: 0, soundId });
  assert.equal(scr.state.markShown, true);
  const play2 = scr.tapRow(pt.x, pt.y);
  assert.equal(play2.kind, 'stop-sound', 'the playing row shows the Stop clone (@0x169b82-8e)');
  const stopOut = await routeRoP6CollectionIntent(scr, play2, { audio: ctl });
  assert.deepEqual(stopOut, { stopped: 0 });
  assert.equal(scr.state.playing, null);
  assert.equal(scr.state.markShown, false);
  const play3 = scr.tapRow(pt.x, pt.y);
  assert.equal(play3.kind, 'play-sound', 'stop swaps the Play clone back (@0x169f8c-9e)');
  await routeRoP6CollectionIntent(scr, play3, { audio: ctl });
  const leave = scr.tapMode(915, 83);
  await routeRoP6CollectionIntent(scr, leave, { audio: ctl });
  assert.deepEqual(scr.state.playing, { id: 0, soundId }, '+0x7f4 survives the mode leave (3 writers only)');
  assert.equal(scr.state.markShown, false, 'leave hides the mark (@0x16a0b2)');
  const stop6 = ['stop', 'stop', 'stop', 'stop', 'stop', 'stop'];
  assert.deepEqual(ops(), [
    ...stop6, 'restore-skip', 'restore-skip', // the first leave (fresh backup)
    'soundmode-backup', ...stop6, // enter @0x168d78-9e
    'stop', 'volume', 'play', // preview @0x169d00-3c
    'stop', // stop @0x169f58
    'stop', 'volume', 'play', // preview again
    ...stop6, 'restore-skip', 'restore-skip', // leave @0x169ff4-46
  ]);
  // Close (cancel) while in mode 3 restores too (ShowMenu(false)+mode3 @0x16a8fc).
  const { scr: scr2 } = soundRowFixture();
  const rec2 = makeRecordingAudio();
  const cancel = scr2.tapCancel(10, 10);
  assert.equal(cancel.kind, 'cancel');
  assert.deepEqual(await routeRoP6CollectionIntent(scr2, cancel, { audio: rec2.ctl }), { noop: true, restored: true });
  assert.deepEqual(rec2.ops(), [...stop6, 'restore-skip', 'restore-skip']);
  // Missing audio refuses by name and never throws.
  assert.equal((await routeRoP6CollectionIntent(scr, play1, {})).refusal, 'rop6-collection-audio-hostless');
});

test('P6-CC stop: plan button follows [menu+0x7f4], mark paints only while playing', async () => {
  const { scr, pt } = soundRowFixture();
  const { ctl } = makeRecordingAudio();
  const texts = [];
  const ctx = { setFill() {}, fillRect() {}, text(s, x, y, w, h, role) { texts.push(role); }, drawImage() {} };
  const px = [];
  const mctx = { setFill(k) { px.push(['fill', k]); }, fillRect(x, y, w, h) { px.push(['rect', x, y, w, h]); }, text() {}, drawImage() {} };
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'play');
  assert.deepEqual(paintRoP6CollectionMark(mctx, scr), { shown: false });
  await routeRoP6CollectionIntent(scr, scr.tapRow(pt.x, pt.y), { audio: ctl });
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'stop', 'Stop clone for idx == +0x7f4 (@0x169c74)');
  const shown = paintRoP6CollectionMark(mctx, scr);
  assert.deepEqual([shown.shown, shown.rect.x, shown.rect.y, shown.rect.w, shown.rect.h], [true, 307, 471, 67, 27]);
  const stop = scr.tapRow(pt.x, pt.y);
  assert.equal(stop.kind, 'stop-sound');
  await routeRoP6CollectionIntent(scr, stop, { audio: ctl });
  assert.equal(planRoP6CollectionList(scr).rows[0].button, 'play');
  assert.deepEqual(paintRoP6CollectionMark(mctx, scr), { shown: false });
});

test('P6-CC art route: staged set loads, guard needs 10 draws, fade hides', async () => {
  assert.equal(ROP6_COLLECTION_ART_GUARD_DRAWS, 10); // Init(0,100,10) @0x169eb6, guard @0x165fde
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: { tiers: tiersOf, getNewread: seedsOf, getExtra: (k, id) => (k === 1 && id === 0 ? 1 : 0) },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(915, 292); scr.tapTab(762, 10);
  const r = scr.rowRect(0);
  const view = scr.tapRow(r.x + 25 + 4, r.y + 33 + 4);
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const out = await routeRoP6CollectionIntent(scr, view, { loadImage: loader.loadImage });
  assert.equal(out.loaded.set, 727);
  assert.ok(out.loaded.opaquePx > 1000, `staged 727/0 opaque ${out.loaded.opaquePx}`);
  assert.equal(scr.tapArtwork(640, 384).kind, 'none', 'guard swallows the fresh tap');
  scr.stepArt(9);
  assert.equal(scr.tapArtwork(640, 384).kind, 'none', '9 draws still guard');
  scr.stepArt(1);
  assert.equal(scr.tapArtwork(640, 384).kind, 'close-art', '10 draws arm the close');
  assert.ok(scr.state.artFade, 'close starts the fade-out (Init(100,0,10) @0x165ff8)');
  scr.stepArt(9);
  assert.ok(scr.state.artFade, 'fading at 9');
  scr.stepArt(1);
  assert.equal(scr.state.artFade, null, 'hide at 0 (@0x16700c)');
  assert.equal((await routeRoP6CollectionIntent(scr, view, {})).refusal, 'rop6-collection-art-no-loader');
});

test('P6-CC claim: T42 through the real net handle, medal on every success', async () => {
  // The NetCB medal dispatch (r5 @0x1698b6/@0x16992a/@0x169954/@0x16993e).
  assert.deepEqual(rop6CollectionMedalForGrade(0), { grade: -1, slot: ROP6_COLLECTION_MEDAL_SLOTS.none, path: 'none' });
  assert.deepEqual(rop6CollectionMedalForGrade(1), { grade: 0, slot: ROP6_COLLECTION_MEDAL_SLOTS.bronze, path: 'bronze' });
  assert.deepEqual(rop6CollectionMedalForGrade(2), { grade: 1, slot: ROP6_COLLECTION_MEDAL_SLOTS.silver, path: 'silver' });
  assert.deepEqual(rop6CollectionMedalForGrade(3), { grade: 2, slot: ROP6_COLLECTION_MEDAL_SLOTS.gold, path: 'gold' });
  assert.deepEqual(ROP6_COLLECTION_MEDAL_SLOTS, { none: -1, bronze: 0x2f4, silver: 0x2f8, gold: 0x2fc });
  assert.deepEqual([ROP6_COLLECTION_MEDAL_BODY_SLOT, ROP6_COLLECTION_MEDAL_TITLE_SLOT], [0x2ec, 0x2f0]);
  assert.deepEqual(
    [0x2f4, 0x2f8, 0x2fc].map((slot) => getRoP6Text(T, dvOf(sh(7).rows).getUint32(slot, true))),
    ['브론즈 메달', '실버 메달', '골드 메달'],
  ); // grade names feed r8 (@0x169932/@0x16995e/@0x169948); none feeds "" (0x7b15ec)
  assert.equal(roP6CollectionSprintfMedal('%s 보상을 받았습니다.', ''), ' 보상을 받았습니다.');
  assert.equal(roP6CollectionSprintfMedal('0%s 3%d포인트', '골드 메달', 300), '0골드 메달 3300포인트');
  for (const grade of [0, 1, 2, 3]) {
    const gsCalls = [];
    const gs = {
      setChallengeGrade: (id, v) => gsCalls.push(['grade', id, v]),
      setChallRewardable: (id, v) => gsCalls.push(['rewardable', id, v]),
      completeChallenge: () => gsCalls.push(['complete']),
    };
    const net = createRoP6Net({ gs, tables: T });
    const model = roP6CollectionRowsModel({
      tables: T,
      sw: {
        tiers: tiersOf, getNewread: seedsOf, getGrade: () => grade, getCounter: () => 7,
        getRewardable: (i) => (i === 0 ? 1 : 0),
      },
    });
    const scr = mountRoP6CollectionScreen(FORM21, model);
    scr.tapMode(915, 83); scr.tapTab(762, 10);
    const rr = scr.rowRect(0);
    const intent = scr.tapRow(rr.x + 45 + 4, rr.y + 52 + 4);
    assert.equal(intent.kind, 'claim');
    const out = await routeRoP6CollectionIntent(scr, intent, { net });
    assert.equal(out.sent, true, `grade ${grade}: T42 sent`);
    assert.equal(out.exchange.task, 42, 'StartNetwork(0x2a) @0x169a32');
    assert.equal(out.exchange.params, 'qi=0', 'qi=[row,#0x10] @0x1699c8, key @0x7b271c');
    assert.equal(out.exchange.result, 0, 'the bridge echo succeeds');
    assert.ok(JSON.stringify(out.exchange.json).includes('"result_point"'), 'the bridge echo carries the point only (bridge-side; EA)');
    assert.ok(out.exchange.skipped.some((s) => s.includes('updated_rank(absent)')), 'grade leg skips on the absent key (GetInt32Json @0x19512d + cbz @0x1991ce/d2; SetChallengeGrade @0x1991e0 skipped)');
    assert.ok(out.exchange.skipped.some((s) => s.includes('updated_reward_switch(absent)')), 'reward-switch leg skips too (cbz @0x1991ee/f2; SetChallRewardable @0x199200 skipped)');
    assert.ok(gsCalls.some((c) => c[0] === 'complete'), 'the unconditional tail runs (Save @0x199212 + CompleteChallenge @0x19921e)');
    assert.ok(out.medal, `grade ${grade}: medal fires on success (@0x169916)`);
    const want = rop6CollectionMedalForGrade(grade);
    assert.equal(out.medal.grade, want.grade);
    assert.equal(out.medal.id, 0);
    // Two sprintf buffers (@0x1698d8-8e body, @0x1698fc-904 title); r8 = grade
    // name, or "" on the none path (0x7b15ec) — never the row name.
    const gradeNames = ['', '브론즈 메달', '실버 메달', '골드 메달'];
    assert.equal(out.medal.gradeName, gradeNames[grade]);
    assert.ok(!out.medal.body.includes('%s') && !out.medal.title.includes('%s') && !out.medal.title.includes('%d'), 'both templates formatted');
    const rowPts = model.modes[0].subs[0].rows[0].points;
    assert.ok(out.medal.title.includes(String(rowPts)), `title carries [row,#0x58] points (${rowPts})`);
    if (grade === 0) {
      assert.equal(out.medal.body, ' 보상을 받았습니다.', 'none body = sprintf(0x2ec, "")');
      assert.ok(!out.medal.body.includes(model.modes[0].subs[0].rows[0].name), 'none %s is empty, not the row name');
    } else {
      assert.ok(out.medal.body.includes(gradeNames[grade]) && out.medal.title.includes(gradeNames[grade]), 'medal paths format the grade name in');
    }
  }
  // The refresh re-reads the row; unknown ids refuse by name.
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf, getRewardable: () => 0 } });
  assert.equal(refreshRoP6CollectionTrophyRow(model, 0).row.id, 0);
  assert.equal(refreshRoP6CollectionTrophyRow(model, 999).refusal, 'rop6-collection-refresh-unknown:999');
  assert.equal(refreshRoP6CollectionTrophyRow({ modes: [] }, 0).refusal, 'rop6-collection-refresh-hostless');
});

test('P6-CC claim: challenge 22 disarmed, hostless claim refuses', () => {
  assert.deepEqual(ROP6_COLLECTION_CHALLENGE22, { id: 22, cap: 533, bar: 597 });
  assert.deepEqual(tiersOf(22), [-1, -1, 597], 'SET_19 row 22: the grade-2 bar is 597');
  const cat = dvOf(sh(19).rows).getInt16(22 * 24 + 0x16, true);
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  scr.tapMode(915, 83);
  scr.tapTab([762, 608, 454][cat], 10);
  const idx = scr.subtab().rows.findIndex((r) => r.id === 22);
  assert.ok(idx >= 0, 'row 22 found in its cat subtab');
  scr.scrollTo(idx * 224); // bring row 22 into the [first..last] window
  const r = scr.rowRect(idx);
  // Fresh rewardable(22) == 0 (counter caps 533 < 597): the button never arms.
  assert.equal(scr.subtab().rows[idx].rewardable, 0);
  assert.deepEqual(scr.tapRow(r.x + 45 + 4, r.y + 52 + 4), { kind: 'none', why: 'trophy-body-untappable' });
  return routeRoP6CollectionIntent(scr, { kind: 'claim', id: 0, qi: 0, task: 0x2a }, {}).then((out) => {
    assert.equal(out.refusal, 'rop6-collection-claim-hostless', 'no net handle: named refusal, never throws');
  });
});

test('P6-CC counts: 99+ rule, per-mode digits, tab marks', () => {
  assert.deepEqual([0, 25, 99, 100, 1000].map(roP6CollectionNewCountText), ['0', '25', '99', '99+', '99+']);
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf,
      getExtra: (k, id) => ((k === 0 && id < 3) || (k === 1 && id === 0) || (k === 2 && id === 0) ? 1 : 0),
    },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const draws = [];
  const ctx = {
    setFill(k) { draws.push(['fill', k]); },
    fillRect(x, y, w, h) { draws.push(['rect', x, y, w, h]); },
    text(s, x, y, w, h, role) { draws.push(['text', s, role]); },
    drawImage() {},
  };
  const stats = paintRoP6CollectionModeCounts(ctx, scr);
  assert.deepEqual(stats.modes.map((m) => m.text), ['25', '3', '1', '1']);
  assert.deepEqual(stats.modes[0].shown, [{ ch: '5', panel: 0 }, { ch: '2', panel: 1 }], 'right-aligned: ones → panel 0');
  assert.ok(draws.some((d) => d[0] === 'text' && d[1] === '5' && d[2] === 'count-trophy-0'));
  scr.tapMode(915, 83); scr.tapTab(762, 10);
  const stats2 = paintRoP6CollectionModeCounts(ctx, scr);
  assert.ok(stats2.tabs[0].mark, 'trophy tab 0 has news (18 ones)');
});

// [p6-VPF] F3: the mode paint plan — rows at the (377,86) container origin.
test('rop6 collection VPF: ops plan rebases rows onto the template', () => {
  const model = roP6CollectionRowsModel({
    tables: T,
    sw: {
      tiers: tiersOf, getNewread: seedsOf,
      getExtra: (k, id) => ((k === 0 && id < 3) || (k === 1 && id === 0) || (k === 2 && id === 0) ? 1 : 0),
    },
  });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const { ops, refused } = planRoP6CollectionPaint(scr);
  assert.deepEqual(refused, []);
  const blobs = new Map(ops.filter((o) => o.t === 'blob').map((o) => [o.name, o]));
  assert.deepEqual([blobs.get('contentsBg').off, blobs.get('contentsBg').x, blobs.get('contentsBg').y], [248, 377, 0]);
  assert.equal(blobs.get('cancel').off, 5964);
  // Tabs: trophy has 3, sub 0 -> visual 2 Act, the rest NoAct.
  assert.equal(blobs.get('tab2Act').off, 888);
  assert.equal(blobs.get('tab0NoAct').off, 336);
  assert.equal(blobs.get('tab1NoAct').off, 588);
  assert.ok(!blobs.has('tab3NoAct'));
  // Row 0 sits on the template: BG at (377,86), title text left at x=478.
  const bg0 = blobs.get('row0Bg');
  assert.ok(bg0.off === 1444 || bg0.off === 1528);
  assert.deepEqual([bg0.x, bg0.y], [377, 86]);
  const texts = new Map(ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  const title0 = texts.get('row0-title') ?? texts.get('row0-locked');
  assert.ok(title0 && title0.str.length > 0);
  if (texts.has('row0-title')) {
    assert.deepEqual([title0.x, title0.y, title0.slot, title0.mode, title0.color], [478, 117 + 22, 0, 0x11, 0xffc9e5e5]);
  }
  // Rates ride device-abs rects (the mount's are parent-relative).
  assert.ok(texts.has('eachRate') && texts.has('totalRate'));
  assert.equal(texts.get('totalRate').y, 719 + 17);
});

// [p6-VPF] F3: the painter — populated inks, gaps refuse, never throws.
test('rop6 collection VPF: painter inks rows; gaps refuse, never throw', () => {
  const model = roP6CollectionRowsModel({ tables: T, sw: { tiers: tiersOf, getNewread: seedsOf } });
  const scr = mountRoP6CollectionScreen(FORM21, model);
  const plan = planRoP6CollectionPaint(scr);
  const calls = [];
  const target = {
    text: (str, x, y, o) => { calls.push(['text', str, x, y, o.color, o.slot]); },
    artwork: (set, cut) => { calls.push(['artwork', set, cut]); },
    blitBlob: (off, x, y) => { calls.push(['blob', off, x, y]); },
  };
  const art = { blob: () => ({}), artwork: () => ({ w: 8, h: 8 }) };
  const r = paintRoP6CollectionPlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text > 0 && r.painted.blob > 0);
  assert.ok(calls.some((c) => c[0] === 'blob' && c[1] === 248));
  const r2 = paintRoP6CollectionPlan(plan, target, { blob: () => null, artwork: () => null });
  assert.ok(r2.refused.includes('rop6-collection-blob-missing-248'));
  assert.ok(r2.painted.text > 0, 'texts survive missing art');
  const r3 = paintRoP6CollectionPlan({ ops: [null, { t: 'bogus' }, { t: 'text' }] }, target, art);
  assert.equal(r3.painted.skipped, 3);
});
