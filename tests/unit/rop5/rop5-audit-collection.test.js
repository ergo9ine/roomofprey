// Pack 5 audit fixes #17/#18 (Collection): character portrait taps must
// select the character under the finger on Form 56 (never open the
// same-numbered case detail), locked/wrong-category entries must fail
// closed in both the screens reducer and the cfl-ui bridge snapshot,
// and the Form 15 detail body must paint every wrapped line instead of
// clipping to its one-row (63px) panel rect.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createRoP5FormRouter, ROP5_COLLECTION_DETAIL_SCROLL_LATCH_TICKS } from '../../../src/packs/rop5/ui/router.js';
import { createRoP5CflUiBridge } from '../../../src/packs/rop5/host/cfl-ui-bridge.js';
import { ROP5_FONT_METRICS } from '../../../src/packs/rop5/render/font-metrics.js';
import { getRop5FontMetrics, setRop5FontMetrics } from '../../../src/packs/rop5/render/typography.js';
import {
  createRoP5CollectionView,
  roP5CollectionActivate,
  roP5CollectionHit,
  roP5CollectionViewRows,
  rop5CollectionCommonPress,
} from '../../../src/packs/rop5/ui/screens.js';
import { createCflUiManager, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiCollectionForm } from '../../../src/packs/rop5/ui/cfl-ui/forms/index.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const GAMEUI_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'gameui.png');
const SURFACE = Object.freeze({ width: 960, height: 640 });

const formCache = new Map();
function realParsedForm(formId) {
  if (!formCache.has(formId)) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI_DIR, `1_${formId - 1}.bin`)));
    formCache.set(formId, parseRoP5Form(bytes, { formIndex: formId - 1 }));
  }
  return formCache.get(formId);
}

afterEach(() => {
  setRop5FontMetrics(null);
});

function withFontMetrics(fn) {
  try {
    setRop5FontMetrics(ROP5_FONT_METRICS);
    return fn();
  } finally {
    setRop5FontMetrics(null);
  }
}

function recordingCtx() {
  const noop = () => {};
  const rec = { texts: [], rects: [], draws: [], clips: 0 };
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    save: noop, restore: noop, translate: noop, scale: noop, rotate: noop, setTransform: noop,
    beginPath: noop,
    rect(x, y, w, h) { rec.rects.push({ x, y, w, h }); },
    clip() { rec.clips += 1; },
    moveTo: noop, lineTo: noop, closePath: noop, fill: noop, stroke: noop, arc: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText(text, x, y) { rec.texts.push({ text: String(text), x, y }); },
    strokeText(text, x, y) { rec.texts.push({ text: String(text), x, y }); },
    measureText(text) { return { width: Array.from(String(text)).length * 9 }; },
    drawImage(...args) { rec.draws.push(args); },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, ...rec };
}

/** Hand-built collection state: 9 characters (2 and 4 locked), cases with
 *  locked #0/#2, one locked location, locked misc #0. */
function auditState() {
  const item = (idx, unlocked, extra = {}) => Object.freeze({
    id: idx, index: idx, title: `항목${idx}`, name: `항목${idx}`,
    description: `설명${idx}`, unlocked, ...extra,
  });
  const character = (idx, unlocked, extra = {}) => item(idx, unlocked, {
    title: `인물${idx}`, name: `인물${idx}`, notes: Object.freeze([]), ...extra,
  });
  const characters = [
    character(0, true, {
      name: '양시백', title: '양시백', gender: '남', age: 27, birthday: '12월 12일',
      heightCm: 182, weightKg: 76, bloodType: 'A', job: '태권도 사범',
      notes: Object.freeze([
        { index: 0, text: '양시백 메모', unlocked: true },
        { index: 1, text: '두 번째 메모', unlocked: true },
        { index: 2, text: '세 번째 메모', unlocked: true },
      ]),
    }),
    character(1, true, {
      name: '권혜연', title: '권혜연', gender: '여', age: 29, birthday: '3월 3일',
      heightCm: 165, weightKg: 52, bloodType: 'B', job: '교사',
      notes: Object.freeze([{ index: 10, text: '권혜연 메모', unlocked: true }]),
    }),
    character(2, false, {
      name: '잠긴인물실명', title: '잠긴인물실명', gender: '비밀성별', job: '비밀직업',
      notes: Object.freeze([{ index: 20, text: '잠긴메모비밀', unlocked: false }]),
    }),
    character(3, true),
    character(4, false),
    character(5, true),
    character(6, true),
    character(7, true),
    character(8, true),
  ];
  const cases = [
    item(0, false, { title: '비밀사건제목', description: '비밀사건본문' }),
    item(1, true, { title: '공개사건', description: '공개사건본문' }),
    item(2, false, { title: '비밀사건둘', description: '비밀본문둘' }),
    item(3, true, { title: '공개사건둘', description: '공개본문둘' }),
  ];
  const locations = [item(0, true, { title: '공개지역' }), item(1, false, { title: '비밀지역' })];
  const misc = [item(0, false, { title: '비밀잡학' }), item(1, true, { title: '공개잡학', description: '공개잡학본문' })];
  const byCategory = {
    0: { unlocked: characters.filter((c) => c.unlocked).length, total: characters.length },
    1: { unlocked: 2, total: cases.length },
    2: { unlocked: 1, total: locations.length },
    3: { unlocked: 1, total: misc.length },
  };
  return Object.freeze({
    activeCategory: 0,
    selectedIndex: 0,
    labels: Object.freeze({}),
    items: Object.freeze({
      0: Object.freeze(characters),
      1: Object.freeze(cases),
      2: Object.freeze(locations),
      3: Object.freeze(misc),
    }),
    counts: Object.freeze({
      total: 9 + cases.length + locations.length + misc.length,
      unlocked: Object.values(byCategory).reduce((sum, c) => sum + c.unlocked, 0),
      byCategory: Object.freeze(Object.fromEntries(
        Object.entries(byCategory).map(([k, v]) => [k, Object.freeze(v)]),
      )),
    }),
  });
}

test('audit-collection #17: character hit rows sit on the painted portraits and select that character', () => {
  const view = createRoP5CollectionView(auditState(), { tab: 'character', pageSize: 5 });
  const rows = roP5CollectionViewRows(view, 960, 640);
  const portraits = rows.filter((r) => r.kind === 'item');
  assert.deepEqual(portraits.map((r) => r.id), [0, 1, 2], 'window 0 shows the first three characters');
  assert.deepEqual(portraits.map((r) => ({ ...r.rect })), [
    { x: 212, y: 161, w: 110, h: 130 },
    { x: 212, y: 281, w: 110, h: 130 },
    { x: 212, y: 401, w: 110, h: 130 },
  ], 'rects match the drawn Form 56 portrait slots');
  // Points recorded in the audit playback of the real build.
  assert.equal(roP5CollectionHit(rows, 266, 195).id, 0, 'first portrait upper tap');
  assert.equal(roP5CollectionHit(rows, 266, 246).id, 0, 'first portrait lower tap was the second generic row');
  assert.equal(roP5CollectionHit(rows, 266, 336).id, 1, 'second portrait face tap was the third generic row');
  assert.equal(roP5CollectionHit(rows, 267, 466).id, 2, 'third portrait centre tap');

  const picked = roP5CollectionActivate(view, roP5CollectionHit(rows, 266, 336));
  assert.equal(picked.view.tab, 'character', 'portrait tap stays on Form 56');
  assert.equal(picked.view.formId, 56);
  assert.equal(picked.view.selected, 1);
  assert.equal(picked.view.charStart, 0, 'window does not jump on select');
  assert.equal(picked.view.state.activeCategory, 0);
  assert.equal(picked.view.state.selectedIndex, 1);
  assert.deepEqual(picked.fx, [{
    type: 'collection-character-select', category: 0, index: 1, dossierMode: 1,
  }], 'selection fx is a Form 56 character select, never a case detail open');

  // Dossier state is preserved through the tap (2-card mode stays 2-card).
  const listView = createRoP5CollectionView(auditState(), { tab: 'character', dossierMode: 0 });
  const listPicked = roP5CollectionActivate(
    listView,
    roP5CollectionViewRows(listView, 960, 640).find((r) => r.kind === 'item' && r.id === 0),
  );
  assert.equal(listPicked.view.dossierMode, 0);
  assert.equal(listPicked.fx[0].dossierMode, 0);
  assert.equal(listPicked.view.selected, 0);
});

test('audit-collection #17: locked portraits and forged rows refuse without selecting or opening detail', () => {
  const view = createRoP5CollectionView(auditState(), { tab: 'character' });
  const rows = roP5CollectionViewRows(view, 960, 640);
  const lockedRow = rows.find((r) => r.kind === 'item' && r.id === 2);
  assert.equal(lockedRow.unlocked, false);
  assert.equal(lockedRow.title, null, 'locked portrait row carries no identity');
  const refused = roP5CollectionActivate(view, lockedRow);
  assert.equal(refused.view, view, 'locked tap leaves the view untouched');
  assert.equal(refused.view.selected, -1);
  assert.ok(refused.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-item-locked'));

  // A forged row claiming the locked character is unlocked still refuses:
  // validation runs against the live state list, not the row flag.
  const forged = roP5CollectionActivate(view, Object.freeze({ ...lockedRow, unlocked: true, title: '잠긴인물실명' }));
  assert.equal(forged.view, view);
  assert.ok(forged.fx.some((e) => e.type === 'refusal'));

  // Same-numbered locked case must never be reachable from a character tap.
  assert.equal(refused.view.tab, 'character');
  assert.equal(refused.view.state.activeCategory, 0);
});

test('audit-collection #17: case/location/misc taps open Form 15 only for validated open entries', () => {
  const caseView = createRoP5CollectionView(auditState(), { tab: 'case', pageSize: 5 });
  const caseRows = roP5CollectionViewRows(caseView, 960, 640).filter((r) => r.kind === 'item');
  const opened = roP5CollectionActivate(caseView, caseRows.find((r) => r.id === 1));
  assert.equal(opened.view.tab, 'detail');
  assert.equal(opened.view.formId, 15);
  assert.equal(opened.view.selected, 1);
  assert.ok(opened.fx.some((e) => e.type === 'collection-select' && e.category === 1 && e.index === 1));

  const lockedCase = caseRows.find((r) => r.id === 0);
  const refused = roP5CollectionActivate(caseView, lockedCase);
  assert.equal(refused.view, caseView);
  assert.ok(refused.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-item-locked'));
  const forgedCase = roP5CollectionActivate(caseView, Object.freeze({ ...lockedCase, unlocked: true }));
  assert.equal(forgedCase.view, caseView, 'forged unlocked flag cannot open a locked case');

  const miscView = createRoP5CollectionView(auditState(), { tab: 'misc' });
  const miscOpened = roP5CollectionActivate(
    miscView,
    roP5CollectionViewRows(miscView, 960, 640).find((r) => r.kind === 'item' && r.id === 1),
  );
  assert.equal(miscOpened.view.tab, 'detail');
  assert.ok(miscOpened.fx.some((e) => e.type === 'collection-select' && e.category === 3));

  const locView = createRoP5CollectionView(auditState(), { tab: 'location' });
  const locRefused = roP5CollectionActivate(
    locView,
    roP5CollectionViewRows(locView, 960, 640).find((r) => r.kind === 'item' && r.id === 1),
  );
  assert.equal(locRefused.view, locView, 'locked location refuses');
});

test('audit-collection #17: character window scrolls by folder/file press and rows follow', () => {
  const view = createRoP5CollectionView(auditState(), { tab: 'character' });
  const down1 = rop5CollectionCommonPress(view, 66);
  assert.equal(down1.view.charStart, 1, 'folder scroll down steps the window by one portrait');
  assert.deepEqual(
    roP5CollectionViewRows(down1.view, 960, 640).filter((r) => r.kind === 'item').map((r) => r.id),
    [1, 2, 3],
  );
  const up = rop5CollectionCommonPress(down1.view, 65);
  assert.equal(up.view.charStart, 0, 'folder scroll up steps back');

  // Explicit window start (e.g. restored state) drives the same rects.
  const windowed = createRoP5CollectionView(auditState(), { tab: 'character', charStart: 3 });
  const wrows = roP5CollectionViewRows(windowed, 960, 640);
  assert.deepEqual(wrows.filter((r) => r.kind === 'item').map((r) => r.id), [3, 4, 5]);
  assert.equal(roP5CollectionHit(wrows, 266, 195).id, 3, 'slot 0 of window 1 is character 3');
  const picked = roP5CollectionActivate(windowed, roP5CollectionHit(wrows, 266, 195));
  assert.equal(picked.view.selected, 3);
  assert.equal(picked.view.charStart, 3);

  // File/bottom paging in 1-card mode pages the portrait window and
  // preserves the selection; in 2-card mode it pages the note file list.
  const selected = roP5CollectionActivate(
    view,
    roP5CollectionViewRows(view, 960, 640).find((r) => r.kind === 'item' && r.id === 1),
  ).view;
  const paged = rop5CollectionCommonPress(selected, 68);
  assert.equal(paged.view.charStart, 3);
  assert.equal(paged.view.page, 1);
  assert.equal(paged.view.selected, 1, 'window paging keeps the selected character');
  const last = rop5CollectionCommonPress(paged.view, 68);
  assert.equal(last.view.charStart, 6);
  const floor = rop5CollectionCommonPress(last.view, 68);
  assert.equal(floor.view, last.view);
  assert.ok(floor.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-page-max'));
  const lastRows = roP5CollectionViewRows(last.view, 960, 640);
  assert.equal(lastRows.find((r) => r.kind === 'next').disabled, true, 'next disables at the last window');
  assert.equal(lastRows.find((r) => r.kind === 'prev').disabled, false);

  const twoCard = createRoP5CollectionView(auditState(), { tab: 'character', dossierMode: 0 });
  const cardPaged = rop5CollectionCommonPress(twoCard, 68);
  assert.equal(cardPaged.view.page, 1, '2-card file scroll pages notes via page');
  assert.equal(cardPaged.view.charStart, 0, '2-card file scroll does not move the portrait window');
});

/* ---------------- bridge snapshot (Form 15 / Form 56 paints) ---------------- */

function fakeAssets() {
  const datas = Array.from({ length: 512 }, () => ({
    cuts: [{ frame: 0, dx: 0, dy: 0, duration: 0, link: 0 }],
    cutCount: 1,
  }));
  const set = {
    frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0 }], linkIdx: 0 }],
    links: [{ flags: 0, index: 0 }],
    spriteDatas: datas,
    datas,
  };
  const wrapper = { w: 80, h: 120, drawable: { width: 80, height: 120 } };
  return {
    spriteSet: () => set,
    spriteImage: () => ({ width: 8, height: 8 }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => wrapper,
    measure: () => 8,
  };
}

function bridgeHarness() {
  const events = [];
  const forms = new Map([12, 15, 55, 56, 57, 58].map((id) => [id, realParsedForm(id)]));
  const bridge = createRoP5CflUiBridge({
    cflUi: createCflUiManager({ surface: SURFACE }),
    factories: {
      collection: (parsed, initOpts) => createCflUiCollectionForm(parsed, initOpts),
    },
    designSurface: SURFACE,
    artMount: { requestSet() {}, requestImage() {} },
    emitTrace: (event) => { events.push(event); },
    parseForm: (formId) => forms.get(formId) ?? null,
  });
  const assets = fakeAssets();
  const paintTexts = (collectionView, canvas = false) => {
    events.length = 0;
    const rec = recordingCtx();
    const count = bridge.paintRouterFrame(rec.ctx, {
      screen: 'collection', formId: 12, collectionView,
    }, assets);
    assert.ok(count > 0, 'collection frame paints');
    if (canvas) return rec.texts.map((op) => op.text).join('\n');
    return events.map((e) => e.op).filter((op) => op.kind === 'text').map((op) => op.text).join('|');
  };
  return { bridge, paintTexts, events };
}

test('audit-collection #17: bridge detail snapshot fails closed for locked and character-category frames', () => {
  withFontMetrics(() => {
    const { bridge, paintTexts } = bridgeHarness();
    const state = auditState();

    // Character-origin detail (the leak path): category 0 must never be
    // re-read as the case list.
    const charOrigin = paintTexts({ tab: 'detail', selected: 0, state });
    assert.ok(!charOrigin.includes('비밀사건제목'), 'locked case title does not leak');
    assert.ok(!charOrigin.includes('비밀사건본문'), 'locked case body does not leak');
    assert.ok(!charOrigin.includes('공개사건'), 'no case entry is substituted');

    // Locked case opened directly.
    const lockedCase = paintTexts({ tab: 'case', detailOpen: true, selected: 0, state });
    assert.ok(!lockedCase.includes('비밀사건제목'));
    assert.ok(!lockedCase.includes('비밀사건본문'));

    // Forged direct detail item for a locked entry.
    const forgedDirect = paintTexts({
      tab: 'case', detailOpen: true, selected: 1,
      detailItem: { title: '비밀직접제목', description: '비밀직접본문', unlocked: false },
      state,
    });
    assert.ok(!forgedDirect.includes('비밀직접제목'));
    assert.ok(!forgedDirect.includes('비밀직접본문'));

    // Positive control: an unlocked case still paints its detail.
    const opened = paintTexts({ tab: 'case', detailOpen: true, selected: 1, state });
    assert.ok(opened.includes('공개사건'), 'unlocked case title paints');
    assert.ok(opened.includes('공개사건본문'), 'unlocked case body paints');

    bridge.dispose?.();
  });
});

test('audit-collection #17: bridge character snapshot never exposes a locked character profile or notes', () => {
  withFontMetrics(() => {
    const { bridge, paintTexts, events } = bridgeHarness();
    const state = auditState();

    const locked = paintTexts({ tab: 'character', viewMode: '1card', selected: 2, state });
    assert.ok(!events.some(({ op }) => op.role === 'bustBg' || op.role === 'bustName'));
    assert.ok(!locked.includes('잠긴인물실명'), 'locked character name is masked');
    assert.ok(locked.includes('???'), 'locked slot shows the mask name');
    assert.ok(!locked.includes('비밀성별'), 'locked profile values never paint');
    assert.ok(!locked.includes('잠긴메모비밀'), 'locked notes never paint');

    const lockedCards = paintTexts({ tab: 'character', viewMode: '2card', selected: 2, state });
    assert.ok(!lockedCards.includes('잠긴메모비밀'), 'locked cards never paint in 2-card mode');

    // Screens-selected unlocked character drives the bridge paint in both
    // dossier modes (profile values 1-card, note text 2-card).
    const view = createRoP5CollectionView(state, { tab: 'character' });
    const pickedRow = roP5CollectionViewRows(view, 960, 640)
      .find((r) => r.kind === 'item' && r.id === 1);
    const picked = roP5CollectionActivate(view, pickedRow).view;
    const profile = paintTexts({ ...picked, state: picked.state });
    assert.ok(profile.includes('권혜연'), 'selected character name paints');
    assert.ok(profile.includes('교사'), 'selected character profile paints in 1-card mode');

    const listView = createRoP5CollectionView(state, { tab: 'character', dossierMode: 0 });
    const listPicked = roP5CollectionActivate(listView, pickedRow).view;
    const cards = paintTexts({ ...listPicked, state: listPicked.state });
    assert.ok(cards.includes('권혜연 메모'), 'selected character note paints in 2-card mode');

    bridge.dispose?.();
  });
});

test('audit-collection #17: grouped rows keep their true IDs even across disjoint source ranges', () => {
  const base = auditState();
  const misc = ['문화', '사물', '문화', '사물'].map((categoryName, index) => ({
    index, categoryName, unlocked: index !== 1, title: `자료 ${index}`,
  }));
  const state = { ...base, items: { ...base.items, 3: misc } };
  let view = createRoP5CollectionView(state, { tab: 'misc' });
  const rows = () => roP5CollectionViewRows(view, 960, 640);
  const ids = () => rows().filter((r) => r.kind === 'item').map((r) => r.id);
  const tap = (x, y) => roP5CollectionActivate(view, roP5CollectionHit(rows(), x, y));
  assert.deepEqual(ids(), [0, 2]);
  view = tap(267, 348).view;
  assert.deepEqual(ids(), [1, 3]);
  assert.equal(tap(587, 205).fx[0].type, 'refusal');
  assert.equal(tap(587, 275).view.selected, 3);
});

test('audit-collection #18: body drag and wheel reach the last line and reset on page changes', () => {
  withFontMetrics(() => {
    const base = auditState();
    const lines = Array.from({ length: 12 }, (_, i) => `사건 기록 ${i + 1}`);
    const cases = [0, 1].map((index) => ({
      index, unlocked: true, title: `사건 ${index}`, description: lines.join('\n'),
    }));
    const collection = { ...base, items: { ...base.items, 1: cases } };
    const router = createRoP5FormRouter({ forms: { 12: realParsedForm(12) }, surface: SURFACE, collection });
    const tap = (x, y) => {
      router.press(x, y);
      router.release(x, y);
      for (let i = 0; i < 14; i++) router.tick();
    };
    router.open('collection');
    tap(65, 385);
    tap(560, 205);
    const view = () => router.collectionViewOf();
    assert.equal(view().tab, 'detail');
    const { bridge, paintTexts } = bridgeHarness();
    const fullText = paintTexts(view());
    assert.ok(fullText.includes('사건 기록 12'), 'complete text remains in the native draw command');
    assert.ok(!paintTexts(view(), true).includes('사건 기록 12'));
    router.press(405, 530);
    router.move(405, 115);
    router.release(405, 115);
    assert.equal(view().bodyLine, 6);
    assert.equal(view().selected, 0);
    assert.equal(view().detailFullscreen, false);
    const bottom = paintTexts(view(), true);
    assert.ok(bottom.includes('사건 기록 12'));
    assert.ok(!bottom.includes('사건 기록 1\n'));
    router.wheel(-120);
    assert.equal(view().bodyLine, 5);
    for (let i = 0; i < ROP5_COLLECTION_DETAIL_SCROLL_LATCH_TICKS; i++) router.tick();
    tap(937, 327);
    assert.equal(view().selected, 1);
    assert.equal(view().bodyLine, 0);
    bridge.dispose();
  });
});

test('audit-collection #18: Form 15 multiline body paints all lines (no 63px clip)', () => {
  withFontMetrics(() => {
    const bodyText = '첫줄입니다\n둘째줄입니다\n셋째줄입니다';
    const coll = createCflUiCollectionForm(realParsedForm(15), {
      surface: SURFACE,
      title: '제목',
      categoryLabel: '사건',
      bodyText,
      itemIndex: 1,
      itemTotal: 3,
    });
    const rec = recordingCtx();
    const ops = [];
    drawCflUiForm(rec.ctx, coll.form, fakeAssets(), { traceSink: (op) => ops.push(op) });

    const bodyOps = ops.filter((op) => op.kind === 'text' && op.role === 'detailBody');
    assert.equal(bodyOps.length, 1, 'one native detailBody text op');
    assert.equal(bodyOps[0].text, bodyText);
    assert.deepEqual(bodyOps[0].box, [62, 243, 836, 63], 'trace panel rect stays one row high');
    assert.deepEqual(bodyOps[0].wrappedLines, ['첫줄입니다', '둘째줄입니다', '셋째줄입니다']);

    // The canvas clip for the body block must cover all three 63px rows:
    // rect y=243-2 (outline slack), h=3*63+4. Before the fix this clip
    // was 63+4 high and lines 2-3 were clipped away on a real canvas.
    const bodyClip = rec.rects.find((r) => r.y === 241);
    assert.ok(bodyClip, 'body clip rect recorded');
    assert.ok(bodyClip.h >= 3 * 63 + 4, `body clip covers 3 lines (h=${bodyClip.h})`);
    const thirdLine = rec.texts.find((t) => t.text.includes('셋째줄'));
    assert.ok(thirdLine, 'third line reaches fillText');
    assert.ok(thirdLine.y > 243 + 63, 'third line paints below the first row');
  });
  assert.equal(getRop5FontMetrics(), null);
});
