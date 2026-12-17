// RoP6 Mist Theater wave 1 — Forms 43..56 & Theater Play UI defects.
//
// Pins the structural fixes:
//   * P6-UI-R2: `parseRoP6TheaterForm` is the canonical anchored tree for every
//     Theater form (Form 50 `m_pnlTouch_CloseBtn` stays {119,88,124,123}).
//   * P6-UI-12: Form 48's StoryName EditBtn no longer shadows the SceneItem
//     AddBtn center (1125,160) after the anchored layering.
//   * P6-UI-13: a mouse release on Form 50 "만들기" consumes the live
//     `#rop6-thm-field` DOM value.
//   * P6-UI-02/14: Form 47/54/55/56 and Theater Play painters emit real
//     localized chrome and never leak `theater N` / `ci 57: -1,-1` strings;
//     a ParamSelecter (Form 56) pick closes back to ScriptEditer (55).
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { buildRoP6TheaterBundle } from '../../../src/packs/rop6/core/theater-bundle.js';
import { createRoP6TheaterPlay } from '../../../src/packs/rop6/core/theater-play.js';
import { createRoP6TheaterServer } from '../../../src/packs/rop6/core/theater-server.js';
import { createRoP6TheaterState } from '../../../src/packs/rop6/core/theater-state.js';
import { planRoP6TheaterScreen } from '../../../src/packs/rop6/render/theater-paint.js';
import { rop6PaintTheaterArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { formHitAt } from '../../../src/packs/rop6/ui/hittest.js';
import { rop6UiElementName } from '../../../src/packs/rop6/ui/binder.js';
import { mountRoP6Theater, parseRoP6TheaterForm, ROP6_THEATER_FORM48_EDIT, ROP6_THEATER_FORMS } from '../../../src/packs/rop6/ui/theater.js';
import { ROP6_THEATER_GATE_OPEN } from '../../../src/packs/rop6/ui/theater-editor-schema.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const here = path.dirname(fileURLToPath(__TESTS_URL));
const ASSETS6 = path.join(here, '..', 'public', 'assets6');
const BLOBS = path.join(ASSETS6, 'blobs', 'gameui.png');
const XLSX = path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin');

let CACHED = null;
function loadTheater() {
  if (CACHED) return CACHED;
  const info = new Uint8Array(fs.readFileSync(path.join(BLOBS, '0.bin')));
  const blobs = {};
  for (let id = 43; id <= 56; id += 1) blobs[id] = new Uint8Array(fs.readFileSync(path.join(BLOBS, `1_${id - 1}.bin`)));
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(XLSX)));
  CACHED = { info, blobs, tables };
  return CACHED;
}

function mountUi() {
  const { info, blobs, tables } = loadTheater();
  const st = createRoP6TheaterState();
  const server = createRoP6TheaterServer(st, {
    cash: 0,
    buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
  });
  const tm = mountRoP6Theater({
    blobs, infoBytes: info, server, play: { createRoP6TheaterPlay },
    tables, gate: ROP6_THEATER_GATE_OPEN,
  });
  return tm;
}

function center(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

function tapCenter(tm, rect, text) {
  const c = center(rect);
  return tm.tap(c.x, c.y, text);
}

function tapName(tm, name, text) {
  const r = tm.touchRect(name);
  assert.ok(r, `rect ${name} on screen ${tm.state.screen}`);
  return tapCenter(tm, r, text);
}

function tapRow(tm, twin, row) {
  const r = tm.rowTouchRect(twin, row);
  assert.ok(r, `row ${twin}#${row}`);
  return tapCenter(tm, r);
}

function fakeHost(tm) {
  const texts = [];
  const runs = [];
  const fills = [];
  const blits = [];
  const ctx2d = {
    globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    save() {}, restore() {}, setTransform() {},
    fillRect(x, y, w, h) { fills.push({ x, y, w, h, fill: this.fillStyle }); },
    strokeRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, arc() {},
    closePath() {}, clip() {}, rect() {},
  };
  return {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    ensureSprite() { return null; },
    ensureImage() { return null; },
    spriteSetsToParsed() { return []; },
    images: new Map(),
    paintCtx() { return ctx2d; },
    fetchForm(index) {
      const m = tm.mounted.get(index + 1);
      return m ? { st: 'ready', form: m.form, bytes: m.bytes } : { st: 'loading' };
    },
    infoBytes() { return loadTheater().info; },
    blitSteady() { blits.push(1); return 'ready'; },
    fontReady() { return false; },
    fallbackText(text, x, y, size, color, align) {
      const s = String(text);
      texts.push(s);
      runs.push({ text: s, x, y, align, fill: color, via: 'fallback' });
    },
    drawText(d) {
      const s = String(d.text);
      texts.push(s);
      runs.push({ text: s, x: d.x, y: d.y, w: d.w, align: d.align, fill: d.fill, via: 'drawText' });
    },
    fallbackRect() {},
    cssOf() { return '#ffffff'; },
    texts,
    runs,
    fills,
    blits,
  };
}

function paintState(tm, state) {
  const ops = planRoP6TheaterScreen(state, tm.mounted);
  const host = fakeHost(tm);
  const ink = rop6PaintTheaterArt(host, { state, ops, tick: 0 });
  return { ops, host, ink };
}

function assertCleanTexts(texts) {
  for (const text of texts) {
    assert.ok(!/^theater(\s|$)/.test(text), `debug theater string: ${text}`);
    assert.ok(!text.includes('theater play'), `debug play string: ${text}`);
    assert.ok(!text.includes('ci 57'), `raw ci telemetry: ${text}`);
    assert.ok(!text.includes('-1,-1'), `raw telemetry: ${text}`);
    assert.notEqual(text.trim(), '?', 'placeholder ? icon');
  }
}

// ---------------------------------------------------------------------------
// P6-UI-R2 / P6-UI-14: canonical parse is the anchored tree.
// ---------------------------------------------------------------------------

test('P6-UI-R2: parseRoP6TheaterForm anchors every form; Form 50 CloseBtn is exact', () => {
  const { info, blobs } = loadTheater();
  for (const desc of ROP6_THEATER_FORMS) {
    const m = parseRoP6TheaterForm(desc.id, blobs[desc.id], info);
    assert.ok(m.adj instanceof Map, `form ${desc.id} adjusted map`);
    assert.equal(m.adj.size, desc.total, `form ${desc.id} adjust covers every control`);
    assert.equal(m.elements.length, desc.reg, `form ${desc.id} binder rows`);
    for (const e of m.elements) {
      if (desc.id === 48 && (e.name === 'm_sgStoryNameItem_Touch_EditBtn' || e.name === 'm_sgStoryNameItem_EditBtn')) {
        assert.deepEqual(e.rect, ROP6_THEATER_FORM48_EDIT, 'Form 48 separated story edit');
      } else {
        const a = m.adj.get(e.offset);
        assert.deepEqual(
          { x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h },
          { x: a.x, y: a.y, w: a.w, h: a.h },
          `form ${desc.id} ${e.name}`,
        );
      }
    }
  }
  const m50 = parseRoP6TheaterForm(50, blobs[50], info);
  const close = m50.elements.find((e) => e.name === 'm_pnlTouch_CloseBtn');
  assert.deepEqual(close.rect, { x: 119, y: 88, w: 124, h: 123 }, 'P6-UI-R2 CloseBtn');
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m50.adj.get(close.offset)),
    { x: 119, y: 88, w: 124, h: 123 },
    'P6-UI-R2 CloseBtn 0px diff under rop6AdjustFormTree',
  );
});

test('P6-UI-12: Form 48 AddBtn center is not shadowed by StoryName EditBtn', () => {
  const { info, blobs } = loadTheater();
  const m = parseRoP6TheaterForm(48, blobs[48], info);
  const add = m.elements.find((e) => e.name === 'm_pnlSceneItem_Touch_AddBtn').rect;
  const edit = m.elements.find((e) => e.name === 'm_sgStoryNameItem_Touch_EditBtn').rect;
  const c = { x: 1125, y: 160 };
  assert.deepEqual(add, { x: 1067, y: 89, w: 116, h: 143 }, 'AddBtn native adjusted cell');
  assert.ok(!(c.x >= edit.x && c.x < edit.x + edit.w && c.y >= edit.y && c.y < edit.y + edit.h), 'edit cell must not contain AddBtn center');
  const hit = formHitAt(m.form, c.x, c.y);
  const name = hit?.control ? rop6UiElementName(blobs[48], info, hit.control) : null;
  assert.notEqual(name, 'm_sgStoryNameItem_Touch_EditBtn', 'center must not hit story rename');
});

test('P6-UI-R2: Form 48+50 closes cleanly at the visual (180,152) X', () => {
  const tm = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'closable');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 0);
  assert.equal(tm.state.screen, 48);
  tapName(tm, 'm_sgStoryNameItem_Touch_EditBtn');
  assert.equal(tm.state.popup?.form, 50, 'story rename popup over 48');
  const r = tm.tap(180, 152);
  assert.equal(r.intent, 'theater-popup-close');
  assert.equal(tm.state.popup, null);
  assert.equal(tm.state.screen, 48);
});

// ---------------------------------------------------------------------------
// P6-UI-13: mouse CreateBtn reads the DOM field.
// ---------------------------------------------------------------------------

test('P6-UI-13: Form 50 mouse CreateBtn consumes #rop6-thm-field', () => {
  const tm = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  assert.equal(tm.state.popup.form, 50);
  const previous = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === 'rop6-thm-field' ? { value: 'mouse-made' } : null),
  };
  try {
    const r = tapName(tm, 'm_pnlTouch_CreateBtn'); // NO text argument (mouse release)
    assert.equal(r.intent, 'theater-name-confirm');
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
  assert.equal(tm.state.stories.length, 1);
  assert.equal(tm.state.stories[0].title, 'mouse-made');
});

// ---------------------------------------------------------------------------
// P6-UI-02/14: real paint output, zero debug/telemetry strings.
// ---------------------------------------------------------------------------

test('P6-UI-14: 47/54/55/56/Play painters emit localized chrome without telemetry', () => {
  const tm = mountUi();
  tm.enter();
  const strings = tm.state.strings;

  const painted47 = paintState(tm, { screen: 47, keys: 0, strings });
  // The four tile sprites bake `포인트 구매 / 우편함 / 환경설정 / 메인화면으로`:
  // no duplicate labels are stamped over them.
  for (const dup of ['포인트 상점', '우편함', '설정', '메인메뉴']) {
    assert.ok(!painted47.host.texts.includes(dup), `47 tile caption ${dup} stays baked`);
  }
  const title47 = (strings instanceof Map ? strings.get('other_menu_title') : strings?.other_menu_title) || '둘러보기';
  assert.ok(painted47.host.texts.includes(title47), '47 localized title');
  assert.ok(painted47.host.texts.includes('0'), '47 native key badge 0');
  assert.ok(!painted47.host.texts.some((t) => t.includes('🔑')), '47 key badge omits synthetic emoji');

  const painted54 = paintState(tm, { screen: 54, editMode: false, itemEditMode: 0, scripts: [], draft: { ci: 0, params: [] }, strings });
  // The Form 54 bar captions are baked into the shipped sprite art: the host
  // must never stamp duplicates over them (the header title still paints).
  for (const label of ['배경', '화면 효과', '카메라', '사운드', '딜레이', '인물', '대사']) {
    assert.ok(!painted54.host.texts.includes(label), `54 bar label ${label} stays baked`);
  }
  assert.ok(painted54.host.texts.includes('씬 편집'), '54 localized header title');

  const editor = { cat: 2, tab: 0, content: 2, draft: { params: [{ key: 'cmd_param_name_fade_0', text: '0', line: 'A0' }] } };
  const painted55 = paintState(tm, { screen: 55, editor, tabLabels: ['전체', '커버', '진동'], strings });
  assert.ok(!painted55.host.texts.includes('확인'), '55 native confirm caption stays baked');
  assert.ok(!painted55.host.texts.includes('취소'), '55 back arrow never gets a 취소 stamp');
  assert.ok(painted55.host.texts.includes('전체'), '55 tab labels remain');

  const picker = {
    cats: [{ text: '에피소드 1' }], cat: 0, first: 0, last: 0, selected: null,
    items: [{ entry: { text: '씬 하나' }, thumb: true, state: 0 }], sc: { state: { value: 0 } },
  };
  const painted56 = paintState(tm, { screen: 56, editor, tabLabels: ['전체', '커버', '진동'], strings, picker });
  assert.ok(painted56.host.texts.includes('씬 하나'), '56 parameter card');
  assert.ok(painted56.host.texts.includes('선택'), '56 confirm affordance');
  assert.ok(painted56.host.texts.includes('취소'), '56 cancel affordance');
  assert.ok(painted56.ops.some((o) => o.op === 'scrim'), '56 dims the 54 backdrop');
  assert.ok(!painted56.host.texts.includes('확인'), '56 never inherits Form 55 confirm');
  assert.ok(!painted56.host.texts.some((t) => t.startsWith('cmd_param_name_')), '56 never inherits Form 55 parameter rows');
  const cancel56 = painted56.host.runs.find((r) => r.text === '취소' && r.via === 'fallback');
  assert.ok(cancel56.x > 90, '56 취소 clears the bottom-left back icon');

  const paintedPlay = paintState(tm, {
    screen: 'play', strings,
    playing: { at: 0, scenes: [{}, {}], storyIdx: 0 },
    stories: [{ idx: 0, title: '테스트 스토리' }],
  });
  assert.ok(paintedPlay.host.texts.includes('테스트 스토리'), 'play header');
  assert.ok(paintedPlay.host.texts.includes('✕ 닫기'), 'play close control');
  const counter = paintedPlay.ops.find((o) => o.op === 'text' && o.text === '1/2');
  assert.ok(counter, 'play scene counter');
  assert.deepEqual(counter.rect, { x: 860, y: 696, w: 210, h: 60 }, 'play counter clears the ✕ 닫기 control at x=1100');

  for (const painted of [painted47, painted54, painted55, painted56, paintedPlay]) {
    assert.ok(painted.ink > 0, 'visible paint ink');
    assert.ok(painted.host.texts.length > 0, 'visible labels');
    assertCleanTexts(painted.host.texts);
  }
  assert.ok(painted54.host.blits.length > 0, '54 staged bottom chrome');
  assert.ok(painted56.host.blits.length > 0, '56 staged picker chrome');
});

test('P6-UI-14: Form 43 rows paint separate Play/Upload/Edit actions (no ••0)', () => {
  const tm = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'row-story');
  tm.tick();
  const painted = paintState(tm, tm.state);
  const row = painted.ops.find((o) => o.op === 'row' && o.kind === 'item');
  assert.ok(row, 'story row op');
  assert.equal(row.index, '1');
  const names = (row.actions ?? []).map((a) => a.name);
  for (const name of ['m_sgStoryItem_PlayBtn', 'm_sgStoryItem_UploadBtn', 'm_sgStoryItem_EditBtn']) {
    assert.ok(names.includes(name), `43 action ${name}`);
  }
  assert.ok(!painted.host.texts.some((t) => t.includes('••')), 'no bullet overlap text');
  assert.ok(painted.host.texts.includes('스토리'), '43 localized title');
  assertCleanTexts(painted.host.texts);
});

// ---------------------------------------------------------------------------
// P6-UI-02: Form 56 selection leaves the picker.
// ---------------------------------------------------------------------------

test('P6-UI-14: Form 46 keeps native tab captions and the header clears the back arrow', () => {
  const tm = mountUi();
  tm.enter();
  const painted = paintState(tm, { screen: 46, strings: tm.state.strings, board: [] });
  assert.ok(painted.host.texts.includes('게시판'), '46 localized header');
  for (const dup of ['전체', '내 스토리', '최신순', '이벤트', '검색']) {
    assert.ok(!painted.host.texts.includes(dup), `46 tab caption ${dup} stays baked`);
  }
  const header = painted.host.runs.find((r) => r.text === '게시판');
  assert.ok(header.x >= 104, `46 header x ${header.x} clears the < icon`);
  assert.equal(header.fill, '#1c2026', '46 cream banner carries dark charcoal ink');
});

test('P6-UI-14: Form 50 parchment panels stay unfilled and carry readable ink', () => {
  const tm = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  assert.equal(tm.state.popup.form, 50);
  const painted = paintState(tm, tm.state);
  for (const name of ['m_pnlTitleArea', 'm_pnlParamTitleArea', 'm_pnlInputTextArea', 'm_pnlNoticeTextArea']) {
    const op = painted.ops.find((o) => o.op === 'panel' && o.name === name);
    assert.ok(op, `${name} anchor stays planned`);
    assert.equal(op.transparent, true, `${name} is a transparent anchor`);
  }
  assert.ok(!painted.host.fills.some((f) => f.fill === '#1c2030'), 'no navy plate covers the parchment');
  const title = painted.host.runs.find((r) => r.fill === '#f4f6fa');
  assert.ok(title, '50 title ink is crisp white');
  const param = painted.host.runs.find((r) => r.fill === '#1c2026');
  assert.ok(param, '50 body param ink is dark charcoal');
  assert.ok(painted.host.texts.length > 0, '50 labels remain visible');
});

test('P6-UI-02: Form 56 pick selection closes back to 55', () => {
  const tm = mountUi();
  tm.enter();
  tapRow(tm, 'm_pnlStoryItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 's1');
  tapName(tm, 'm_pnlBottomBar_Touch_SceneBtn');
  tapRow(tm, 'm_pnlSceneItem_Touch_CreateBtn', 0);
  tapName(tm, 'm_pnlTouch_CreateBtn', 'c1');
  tapName(tm, 'm_pnlBottomBar_Touch_StartBtn');
  tapRow(tm, 'm_pnlStoryItem_Touch_EditBtn', 0);
  assert.equal(tm.state.screen, 48);
  tapRow(tm, 'm_pnlSceneItem_Touch_AddBtn', 1);
  assert.equal(tm.state.screen, 49);
  tapRow(tm, 'm_pnlSceneItem_Touch_SelectBtn', 1);
  tapName(tm, 'm_pnlBottomBar_Touch_ConfirmBtn');
  assert.equal(tm.state.screen, 48);
  tapRow(tm, 'm_pnlSceneItem_Touch_EditBtn', 1);
  assert.equal(tm.state.screen, 54);
  tm.tick();
  const painted54 = paintState(tm, tm.state);
  assert.ok(painted54.host.texts.includes('0/500'), '54 unclipped slot counter');
  const slotRun = painted54.host.runs.find((r) => r.text === '0/500');
  assert.equal(slotRun.x, 51 + 1134 - 22, '54 slot counter clears the right diagonal chamfer');
  tapName(tm, 'm_pnlBottomBar_Touch_BGBtn');
  assert.equal(tm.state.screen, 55);
  tm.tick();
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  assert.equal(tm.state.screen, 56);
  tm.tick();
  const painted56 = paintState(tm, tm.state);
  assert.ok(!painted56.host.texts.includes('0/500'), '56 never stamps the 54 slot counter over the picker labels');
  assert.ok(!painted56.ops.some((o) => o.op === 'slot' && o.text), 'the 54 backdrop plans no slot text under 56');
  const confirmed = tapName(tm, 'm_pnlTouch_ConfirmBtn');
  assert.equal(confirmed.intent, 'theater-pick-confirm');
  assert.equal(tm.state.screen, 55, 'explicit confirm returns to ScriptEditer');
  assert.equal(tm.state.picker, null);
  tapName(tm, 'm_pnlTypeB_Touch_Line0_Btn');
  assert.equal(tm.state.screen, 56);
  tm.tick();
  const picked = tapName(tm, 'm_pnlTouch_ThumbnailArea');
  assert.equal(picked.intent, 'theater-pick-select');
  for (let i = 0; i < 5; i += 1) tm.tick();
  assert.equal(tm.state.screen, 55, 'picker selection returns to ScriptEditer');
  assert.equal(tm.state.picker, null);
});
