import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSprites, directionParts } from '../src/resources/sprites.js';
import { createBitmapFont } from '../src/render/font.js';
import { Renderer } from '../src/render/renderer.js';
import { layoutText } from '../src/render/text.js';
import { hostContext } from './helpers/s07-host.js';
import {
  createNativeTitleMenu,
  describeControls,
  describeEndingDetail,
  describeEndingGrid,
  normalizeEndingSource,
} from '../src/ui/native-title-menu.js';
import {
  BACKDROP_DIM_ALPHA,
  CANCEL_GLYPH,
  COLORS,
  DIM_ALPHA,
  ENDING_DETAIL,
  HEADING_CONFIRM,
  HEADING_ENDING,
  MENU_BACKDROP,
  NEW_HEADING,
  NOTEBOOK_CONFIRM,
  NOTEBOOK_ENDING,
  backdropAlphaForCounter,
  confirmationPlan,
  deleteNoticePlan,
  drawFrameForCounter,
  endingDetailPlan,
  endingGridPlan,
  mainMenuPlan,
  newGamePlan,
  paintMenuPlan,
  paintMenuPlanGuarded,
  prepareAndPaintMenu,
} from '../src/render/native-title-menu.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const spritesJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'));
const sprites = loadSprites(spritesJson);
const rcm = sprites.get('s/RCM');
const rcno = sprites.get('s/RCNO');
const font = createBitmapFont(JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'font.json'), 'utf8')));
const catalogs = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'catalogs.json'), 'utf8'));
const linkedText = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));

const STATIC_CHILD = [28, 22, 25, 18, 3, 6, 15, 0, 12];
const ANIM_CHILDREN = [[29, 30], [23, 24], [26, 27], [19, 20], [4, 5], [7, 8], [16, 17], [1, 2], [13, 14]];

const PREVIEW = Object.freeze({ mapTitle: '5층 창고', playtime: '01:23:45', route: 1 });
const LOAD_TEXT = Object.freeze({
  0: '신규 데이터를 작성합니다',
  1: '데이터를 불러 게임을 시작합니다.',
  2: 'OK',
  4: 'no data',
  5: '이전 데이터는 삭제됩니다 새로 하시겠습니까?',
  6: '이어하기',
  7: '2회차 재도전',
});
const loadText = (id) => {
  if (!Object.hasOwn(LOAD_TEXT, id)) throw new RangeError(`no load text ${id}`);
  return LOAD_TEXT[id];
};

function controllerFor(view, options = {}) {
  // Handoff long past (HandsOnFrame_Finalize 0x490a0 /
  // TitleFrame_KeyPressed 0x5e1f0-0x5e204 gate open): these plans cover
  // post-handoff views, not the ~0.5s title input gate.
  const controller = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options });
  controller.pressKey('ok');
  if (view === 'main') return controller;
  controller.pressKey('ok');
  if (view === 'new') return controller;
  throw new Error(`unsupported view ${view}`);
}

test('s/RCM proves 9 sequences of 13 frames; static direction2 frame0 only', () => {
  assert.equal(rcm.parsed.sequenceCount, 9);
  for (const sequence of rcm.parsed.sequences) {
    assert.equal(sequence.frameCount, 13);
    sequence.frames.forEach((frame, index) => {
      const staticParts = frame.directions[1].parts;
      if (index === 0) assert.equal(staticParts.length, 1);
      else assert.equal(staticParts.length, 0);
    });
  }
});

test('static rows use the exact s/RMM child per sequence; animation uses variants plus scratch 21', () => {
  for (const sequence of rcm.parsed.sequences) {
    const seq = sequence.index;
    const staticParts = directionParts(rcm, seq, 0, 2);
    assert.equal(staticParts.length, 1);
    assert.equal(staticParts[0].image, STATIC_CHILD[seq]);
    const animated = new Set();
    for (let frame = 0; frame < 13; frame++) {
      for (const part of directionParts(rcm, seq, frame, 1)) animated.add(part.image);
    }
    assert.deepEqual([...animated].sort((a, b) => a - b), [STATIC_CHILD[seq], ...ANIM_CHILDREN[seq], 21].sort((a, b) => a - b));
  }
});

test('sprite parts keep original signed offsets, order, and child index', () => {
  const parts = directionParts(rcm, 3, 0, 2);
  assert.deepEqual({ ...parts[0] }, { index: 0, flags: 0, image: 18, x: -27, y: -17, hex: '0012e5ef' });
  const animated = directionParts(rcm, 3, 0, 1);
  assert.equal(animated.length, 6);
  assert.ok(animated.every((part) => Number.isInteger(part.x) && Number.isInteger(part.y)));
});

test('main plan: proven rows, origins, selected animation, dim alpha', () => {
  const controller = controllerFor('main');
  controller.pressKey('down');
  const plan = mainMenuPlan(controller.state, { rcm });
  assert.equal(plan.view, 'main');
  assert.equal(plan.generation, controller.state.generation);
  assert.equal(plan.owner, controller.state.owner);
  assert.equal(plan.revision, controller.state.revision);
  assert.equal(plan.owner, controller.owner);
  assert.equal(plan.ops[0].op, 'fill');
  assert.deepEqual({ ...plan.ops[1] }, { op: 'image', group: 'background', x: 120, y: 255, anchor: 0x12, alpha: 1 });
  const rows = plan.ops.filter((op) => op.op === 'sprite');
  assert.deepEqual(rows.map((row) => row.seq), [3, 4, 5, 6, 8]);
  assert.deepEqual(rows.map((row) => [row.x, row.y]), [[120, 127], [120, 164], [120, 201], [120, 238], [120, 275]]);
  assert.deepEqual(rows.map((row) => [row.direction, row.frame, row.alpha]), [
    [2, 0, DIM_ALPHA], [1, 0, 1], [2, 0, DIM_ALPHA], [2, 0, DIM_ALPHA], [2, 0, DIM_ALPHA],
  ]);
  // Static rows resolve to the exact s/RMM child; selected row animates.
  assert.equal(rows[0].parts[0].image, 18);
  assert.equal(rows[2].parts[0].image, 6);
  assert.ok(rows[1].parts.length > 1 || rows[1].parts[0].image !== 3);
});

test('selected frame wraps 12 to 0 in plans; backdrop dims at counters 11 and 13', () => {
  assert.equal(drawFrameForCounter(12), 12);
  assert.equal(drawFrameForCounter(13), 0);
  assert.equal(backdropAlphaForCounter(11), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(13), BACKDROP_DIM_ALPHA);
  assert.equal(backdropAlphaForCounter(0), 1);
  assert.equal(backdropAlphaForCounter(12), 1);
  assert.throws(() => drawFrameForCounter(14), RangeError);
  const controller = controllerFor('main');
  for (let i = 0; i < 13; i++) controller.commitPaint(controller.state);
  assert.equal(controller.state.anim, 13);
  const wrapped = mainMenuPlan(controller.state, { rcm });
  const selectedRow = wrapped.ops.filter((op) => op.op === 'sprite')[0];
  assert.equal(selectedRow.direction, 1);
  assert.equal(selectedRow.frame, 0);
  assert.equal(wrapped.ops.filter((op) => op.op === 'sprite')[1].frame, 0);
  assert.equal(wrapped.ops[1].alpha, BACKDROP_DIM_ALPHA);
});

test('new plan: proven rows, seq3 heading, cancel glyph', () => {
  const controller = controllerFor('new');
  const plan = newGamePlan(controller.state, { rcm });
  const rows = plan.ops.filter((op) => op.op === 'sprite' && op.group === 'rmm' && op.y >= 164);
  assert.deepEqual(rows.map((row) => row.seq), [0, 1, 2]);
  assert.deepEqual(rows.map((row) => [row.x, row.y]), [[120, 164], [120, 201], [120, 238]]);
  const heading = plan.ops.find((op) => op.op === 'sprite' && op.y === NEW_HEADING.y);
  assert.deepEqual(
    { seq: heading.seq, direction: heading.direction, frame: heading.frame, x: heading.x, y: heading.y, alpha: heading.alpha },
    { seq: 3, direction: 2, frame: 0, x: 150, y: 134, alpha: 130 / 255 },
  );
  assert.deepEqual({ ...plan.ops.at(-1) }, { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
  assert.deepEqual({ ...CANCEL_GLYPH }, { group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
});

test('confirmation plans record exact text ids, anchors, and underline vectors', () => {
  const fresh = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  fresh.pressKey('up');
  fresh.pressKey('ok');
  assert.equal(fresh.state.confirm.kind, 'fresh');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: PREVIEW });
  const notebook = freshPlan.ops.find((op) => op.op === 'sprite');
  assert.deepEqual(
    { seq: notebook.seq, direction: notebook.direction, frame: notebook.frame, x: notebook.x, y: notebook.y },
    { ...NOTEBOOK_CONFIRM },
  );
  assert.equal(rcno.parsed.sequences[2].frameCount, 1);
  const heading = freshPlan.ops.find((op) => op.group === 'rmmt');
  assert.deepEqual(
    { child: heading.child, x: heading.x, y: heading.y, anchor: heading.anchor },
    { child: 0, ...HEADING_CONFIRM },
  );
  const texts = Object.fromEntries(freshPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(texts['load:5'].text, LOAD_TEXT[5]);
  assert.deepEqual([texts['load:5'].x, texts['load:5'].y], [120, 201]);
  assert.equal(texts['rtcm:11'].text, '예');
  assert.deepEqual([texts['rtcm:11'].x, texts['rtcm:11'].y], [90, 252]);
  assert.equal(texts['rtcm:12'].text, '아니오');
  assert.deepEqual([texts['rtcm:12'].x, texts['rtcm:12'].y], [150, 252]);
  assert.equal(texts['preview:title'].text, '5층 창고');
  assert.deepEqual([texts['preview:title'].x, texts['preview:title'].y, texts['preview:title'].color], [120, 156, '#000000']);
  // Approved ROP1-B50 / ROP1-B78 (S19-V01) fills the APK's empty NewGameSub_Render 0x59b48 time line at (174,167).
  assert.deepEqual([texts['preview:time'].text, texts['preview:time'].x, texts['preview:time'].y,
    texts['preview:time'].color, texts['preview:time'].align], [PREVIEW.playtime, 174, 167, COLORS.black, 'right']);
  assert.equal(texts['preview:route-star'].text, '*');
  assert.equal(texts['preview:route-star'].color, COLORS.routeStar);
  const underline = freshPlan.ops.find((op) => op.group === 'rmgm');
  assert.deepEqual({ child: underline.child, x: underline.x, y: underline.y, anchor: underline.anchor }, { child: 3, x: 150, y: 265, anchor: 0x11 });

  // Continue with ending bit1: two choices with the exact ids and underline pitch.
  const cont = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [1], createdAt: 0, now: () => 60_000 });
  cont.pressKey('ok');
  cont.pressKey('ok');
  cont.pressKey('ok');
  cont.pressKey('down');
  const contPlan = confirmationPlan(cont.state, { rcno }, { loadText, preview: PREVIEW });
  const contTexts = Object.fromEntries(contPlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(contTexts['load:6'].text, '이어하기');
  assert.deepEqual([contTexts['load:6'].x, contTexts['load:6'].y], [120, 237]);
  assert.equal(contTexts['load:7'].text, '2회차 재도전');
  assert.deepEqual([contTexts['load:7'].x, contTexts['load:7'].y], [120, 256]);
  const contUnderline = contPlan.ops.find((op) => op.group === 'rmgm');
  assert.deepEqual([contUnderline.x, contUnderline.y], [120, 269]);

  // Continue with no checkpoint uses the literal OK label and ID0 header.
  const bare = createNativeTitleMenu({ hasCheckpoint: false, endings: [1], createdAt: 0, now: () => 60_000 });
  bare.pressKey('ok');
  bare.pressKey('ok');
  bare.pressKey('down');
  bare.pressKey('ok');
  const barePlan = confirmationPlan(bare.state, { rcno }, { loadText, preview: null });
  const bareTexts = Object.fromEntries(barePlan.ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));
  assert.equal(bareTexts['load:2'].text, 'OK');
  assert.equal(bareTexts['load:0'].text, LOAD_TEXT[0]);
  assert.equal(bareTexts['load:4'].text, 'no data');
});

// Approved ROP1-B238 (S15-05): NewGameSub_Render 0x598ec reads _isFileExist;
// 0x59910 sets the no-save first-option id sb=2 ('OK'), and with a save
// 0x59944 sets sb=6 ('이어하기') only for _iMaxSel==2. The APK's one-option
// branch 0x59c98 ignores sb and always draws getLinkedText(7,6); the dual
// branch 0x599f8 uses sb. The approved port draws the computed id in both.
test('Approved ROP1-B238 (S15-05): the no-save one-option confirmation draws load id 2 OK', () => {
  const openConfirm = (options) => {
    const controller = createNativeTitleMenu({
      hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000, ...options,
    });
    controller.pressKey('ok');
    controller.pressKey('ok');
    if (controller.state.newSelected !== 1) controller.pressKey('down');
    assert.equal(controller.pressKey('ok').next.view, 'confirm');
    return controller;
  };
  const textsOf = (controller, preview) => Object.fromEntries(
    confirmationPlan(controller.state, { rcno }, { loadText, preview })
      .ops.filter((op) => op.op === 'text').map((op) => [op.textId, op]));

  // No save, no ending 1: one option, correct label OK.
  const noSave = openConfirm({});
  assert.deepEqual(noSave.state.confirm,
    { kind: 'continue', maxSel: 1, sel: 0, hasFile: false });
  const noSaveTexts = textsOf(noSave, null);
  assert.ok(noSaveTexts['load:2'], 'the no-save single choice uses load id 2');
  assert.equal(noSaveTexts['load:2'].text, 'OK');
  assert.equal(noSaveTexts['load:6'], undefined, 'the APK-only 이어하기 label is gone');
  assert.deepEqual([noSaveTexts['load:2'].x, noSaveTexts['load:2'].y], [120, 236],
    'the one-option label position is unchanged');
  const singleControl = describeControls(noSave.state).find((entry) => entry.id === 'continue-0');
  assert.equal(singleControl.label, 'OK');
  assert.deepEqual(singleControl.rect, [95, 233, 50, 22],
    'Approved ROP1-B218 touch union is unchanged by the shorter label');

  // A save exists: the one-option label stays 이어하기 and the same geometry.
  const withSave = openConfirm({ hasCheckpoint: true, checkpointPreview: PREVIEW });
  assert.deepEqual(withSave.state.confirm,
    { kind: 'continue', maxSel: 1, sel: 0, hasFile: true });
  const withSaveTexts = textsOf(withSave, PREVIEW);
  assert.equal(withSaveTexts['load:6'].text, '이어하기');
  assert.equal(withSaveTexts['load:2'], undefined);
  assert.deepEqual([withSaveTexts['load:6'].x, withSaveTexts['load:6'].y], [120, 236]);
  assert.equal(describeControls(withSave.state).find((entry) => entry.id === 'continue-0').label, '이어하기');
  assert.deepEqual(describeControls(withSave.state).find((entry) => entry.id === 'continue-0').rect,
    [95, 233, 50, 22]);

  // Packs 2-6 keep the previous one-option label and behaviour exactly.
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = openConfirm({ packId });
    assert.equal(other.state.packId, packId);
    const otherTexts = textsOf(other, null);
    assert.equal(otherTexts['load:6'].text, '이어하기', `pack ${packId}`);
    assert.equal(otherTexts['load:2'], undefined, `pack ${packId}`);
    assert.equal(describeControls(other.state).find((entry) => entry.id === 'continue-0').label,
      '이어하기', `pack ${packId}`);
  }

  // Ending 1 unlocked without a save: the dual layout is identical to the base.
  const dual = openConfirm({ endings: [1] });
  assert.deepEqual(dual.state.confirm,
    { kind: 'continue', maxSel: 2, sel: 0, hasFile: false });
  const dualTexts = textsOf(dual, null);
  assert.equal(dualTexts['load:2'].text, 'OK');
  assert.equal(dualTexts['load:7'].text, '2회차 재도전');
  assert.deepEqual([dualTexts['load:2'].x, dualTexts['load:2'].y], [120, 237]);
  assert.deepEqual([dualTexts['load:7'].x, dualTexts['load:7'].y], [120, 256]);
  assert.deepEqual(describeControls(dual.state).filter((entry) => entry.id.startsWith('continue-'))
    .map((entry) => [entry.id, entry.label]), [['continue-0', 'OK'], ['continue-1', '2회차 재도전']]);
});

test('ending plan: notebook, heading, icons, marker, footer, cancel', () => {
  const controller = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  const endings = normalizeEndingSource([3]);
  const reader = {
    title: (id) => `제목${id}`,
    outline: (id) => `개요${id}`,
  };
  const grid = describeEndingGrid(controller.state, endings, reader);
  const plan = endingGridPlan(controller.state, { rcno }, grid);
  assert.equal(plan.ops[0].op, 'fill');
  const notebook = plan.ops[1];
  assert.deepEqual(
    { seq: notebook.seq, x: notebook.x, y: notebook.y },
    { seq: NOTEBOOK_ENDING.seq, x: NOTEBOOK_ENDING.x, y: NOTEBOOK_ENDING.y },
  );
  assert.deepEqual({ ...NOTEBOOK_ENDING }, { seq: 2, direction: 1, frame: 0, x: 120, y: 166 });
  const heading = plan.ops[2];
  assert.deepEqual({ child: heading.child, x: heading.x, y: heading.y, anchor: heading.anchor }, { ...HEADING_ENDING });
  const icons = plan.ops.filter((op) => op.group === 'rmkw');
  assert.equal(icons.length, 18);
  // Locked cells use p/RMKW[2]; the single unlocked cell 3 uses [0] here (unselected).
  assert.deepEqual(icons.map((icon) => icon.child), Array.from({ length: 18 }, (_, id) => (id === 3 ? 0 : 2)));
  assert.deepEqual([icons[4].x, icons[4].y, icons[4].anchor], [153, 120, 9]);
  assert.deepEqual([icons[17].x, icons[17].y], [109, 180]);
  // Selected locked cell 0 carries the marker; footer shows only RTCM10.
  const markers = plan.ops.filter((op) => op.group === 'rmgm');
  assert.equal(markers.length, 1);
  assert.deepEqual({ child: markers[0].child, x: markers[0].x, y: markers[0].y, anchor: markers[0].anchor }, { child: 1, x: 65, y: 120, anchor: 0x12 });
  const box = plan.ops.find((op) => op.op === 'box');
  assert.deepEqual({ ...box }, { op: 'box', x: 1, y: 323, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaaaaa' });
  const footerTexts = plan.ops.filter((op) => op.op === 'text');
  assert.equal(footerTexts.length, 1);
  assert.deepEqual(
    { text: footerTexts[0].text, x: footerTexts[0].x, y: footerTexts[0].y, color: footerTexts[0].color },
    { text: '미확인 엔딩', x: 120, y: 339, color: '#ffffff' },
  );
  assert.deepEqual({ ...plan.ops.at(-1) }, { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 });
});

test('ending plan refuses forged locked footers and accepts unlocked title/outline', () => {
  const controller = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  const endings = normalizeEndingSource([3]);
  const forged = describeEndingGrid(controller.state, endings, { title: () => '가짜', outline: () => '가짜' });
  const tampered = { ...forged, footer: { kind: 'locked', title: '가짜', outline: null } };
  assert.throws(() => endingGridPlan(controller.state, { rcno }, tampered), Error);
  controller.pressKey('right');
  controller.pressKey('right');
  controller.pressKey('right');
  const grid = describeEndingGrid(controller.state, endings, { title: (id) => `제목${id}`, outline: (id) => `개요${id}` });
  const plan = endingGridPlan(controller.state, { rcno }, grid);
  const footerTexts = plan.ops.filter((op) => op.op === 'text');
  assert.deepEqual(
    footerTexts.map((op) => [op.text, op.x, op.y, op.color]),
    [['제목3', 120, 339, '#ffcc00'], ['개요3', 120, 354, '#ffffff']],
  );
});

function stubRenderer(calls, { withFont = false } = {}) {
  return {
    font: withFont ? font : null,
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect(...args) { calls.push(['fillRect', ...args]); },
      strokeRect(...args) { calls.push(['strokeRect', ...args]); },
      drawImage(...args) { calls.push(['drawImage', args[0]?.id ?? null, ...args.slice(1)]); },
    },
    clear() { calls.push(['clear']); },
    drawAnchored(source, x, y, anchor, alpha) { calls.push(['anchored', source?.id ?? null, x, y, anchor, alpha]); },
    drawSpriteParts(images, parts, x, y, alpha) {
      for (const part of parts) {
        if (!images[part.image]) throw new Error(`stub renderer: sprite part images[${part.image}] missing`);
      }
      calls.push(['sprite', images.map((image) => image?.id ?? null), parts.map((part) => part.image), x, y, alpha]);
    },
    drawRunText(text, x, y, color, align) { calls.push(['text', text, x, y, color, align]); },
  };
}

const stubImage = (id) => ({ id });

function stubAssets() {
  return {
    background: stubImage('i/RTBP'),
    rmm: Array.from({ length: 31 }, (_, i) => stubImage(`s/RMM:${i}`)),
    rmno: Array.from({ length: 19 }, (_, i) => stubImage(`s/RMNO:${i}`)),
    rmmt: Array.from({ length: 10 }, (_, i) => stubImage(`p/RMMT:${i}`)),
    rmgm: Array.from({ length: 7 }, (_, i) => stubImage(`p/RMGM:${i}`)),
    rmkw: Array.from({ length: 9 }, (_, i) => stubImage(`p/RMKW:${i}`)),
    rpt1: Array.from({ length: 10 }, (_, i) => stubImage(`c/RPT1:${i}`)),
  };
}

test('Approved ROP1-B78 (S19-V01) / ROP1-B50: replacement confirmation paints saved playtime', () => {
  // NewGameMenu_extern_init 0x5a584/0x5a5a4/0x5a5a8 clears _chTime
  // (0x8f96c). NewGameSub_LoadFile 0x59dcc-0x59df4 loads elapsed time
  // into _lPlayTime instead; NewGameSub_Render 0x59b48-0x59b88 still
  // draws the empty _chTime at (174,167), even with a valid checkpoint.
  for (const route of [0, 1]) {
    const preview = { mapTitle: '5층 시작의 관', playtime: '00:01:58', route };
    const controller = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: preview, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    controller.pressKey('ok');
    controller.pressKey('ok');
    controller.pressKey('up');
    controller.pressKey('ok');
    assert.equal(controller.state.confirm.kind, 'fresh');
    assert.equal(controller.state.confirm.hasFile, true);
    assert.deepEqual(controller.checkpointPreview, preview, 'valid nonzero metadata is retained');

    const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: controller.checkpointPreview });
    const textOps = plan.ops.filter((op) => op.op === 'text');
    assert.deepEqual(textOps.map((op) => [op.textId, op.text, op.x, op.y]), [
      ['load:5', LOAD_TEXT[5], 120, 201],
      ['preview:title', preview.mapTitle, 120, 156],
      ['preview:time', preview.playtime, 174, 167],
      ...(route === 1 ? [['preview:route-star', '*', 115, 167]] : []),
      ['rtcm:11', '예', 90, 252],
      ['rtcm:12', '아니오', 150, 252],
    ], 'the populated preview displays saved playtime text');
    // HF_DrawTextAnchorH2 0x59b70 passes anchor 2: the right edge stays at x=174.
    assert.equal(textOps.find((op) => op.textId === 'preview:time').align, 'right');

    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
    assert.deepEqual(calls.filter((call) => call[0] === 'text').map((call) => call.slice(1, 4)), [
      [preview.mapTitle, 120, 156],
      [preview.playtime, 174, 167],
      ...(route === 1 ? [['*', 115, 167]] : []),
    ]);
    assert.equal(calls.find((call) => call[1] === preview.playtime)[5], 'right');
    assert.equal(calls.some((call) => call[0] === 'fillRect' && call[2] >= 167 && call[2] < 178), false,
      'the time is one right-aligned run rather than width-constrained text');
  }
});

function glyphInk() {
  const rects = [];
  const ctx = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    fillStyle: '#000000',
    fillRect(x, y, w, h) { rects.push({ x, y, w, h, color: this.fillStyle }); },
    drawImage() {},
    strokeRect() {},
  };
  return { rects, canvas: { width: 0, height: 0, getContext: () => ctx } };
}

test('ROP1-B50: route-1 confirmation time is black and clear of the star', () => {
  // NewGameSub_Render 0x59b38..0x59b88 sets white and draws the empty time
  // buffer through HF_DrawTextAnchorH2 0x48570 anchor 2 (x - width at
  // 0x485c8..0x485ec) at frameX+0x36 = 174, y = 167. The route star at
  // 0x59d00 is frameX-5 = 115; the '*' bitmap inks columns 116..119.
  // HF_GetWidth2 0x470f4 counts 1+7 per ASCII glyph, so eight glyphs start
  // at x = 117 and cover the star. The approved preview keeps the run at
  // x >= 123 and paints it black on the notebook.
  let playtimeMs = 0;
  const storage = { getItem: () => 'saved-bytes' };
  const bindings = {
    migrateLegacyRunSlots() {},
    peekSave: () => ({ envelope: { checkpoint: { route: 1, mapId: 105 }, playtimeMs, mapTitle: '5층 창고' } }),
    slotKey: () => 'checkpoint',
    RUN_SLOT: 'quick:0',
    GAME_PACK: { id: 1 },
    mapTitleText: () => '5층 창고',
  };
  const checkpoint = hostContext(['chooseTitleCheckpoint', 'formatPlaytime'], bindings);
  const samples = [
    [3723456, '1:02:03'],
    [123456789, '34:17'],
    [100 * 3600 * 1000, '100:00'],
    [9999 * 3600 * 1000, '9999:00'],
    [10000 * 3600 * 1000, '10000'],
    [0, '0:00:00'],
  ];
  for (const [ms, expected] of samples) {
    playtimeMs = ms;
    const choice = checkpoint.chooseTitleCheckpoint(storage);
    const playtime = choice.preview.playtime;
    const menu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: choice.preview, endings: [], createdAt: 0, now: () => 60_000,
    });
    menu.pressKey('ok');
    menu.pressKey('ok');
    menu.pressKey('ok');
    assert.equal(menu.state.view, 'confirm');
    const plan = confirmationPlan(menu.state, { rcno }, { loadText, preview: choice.preview });
    const op = plan.ops.find((item) => item.textId === 'preview:time');
    const { canvas, rects } = glyphInk();
    const renderer = new Renderer(canvas);
    renderer.setFont(font);
    renderer.drawAnchored = () => {};
    renderer.drawSpriteParts = () => {};
    assert.equal(paintMenuPlan(renderer, stubAssets(), plan, { nativeAlpha: true }), 'painted');
    const time = rects.filter((rect) => rect.w === 1 && rect.h === 1 && rect.color === op.color && rect.y >= 167 && rect.y < 185);
    const star = rects.filter((rect) => rect.w === 1 && rect.h === 1 && rect.color === COLORS.routeStar);
    assert.ok(time.length > 0, `${playtime} paints time ink`);
    assert.ok(star.length > 0, 'route star paints ink');
    const starAt = new Set(star.map((rect) => `${rect.x},${rect.y}`));
    const overlap = time.filter((rect) => starAt.has(`${rect.x},${rect.y}`)).map((rect) => [rect.x, rect.y]);
    assert.deepEqual(overlap, [], `${playtime} time pixels meet the route star`);
    const left = Math.min(...time.map((rect) => rect.x));
    assert.ok(left >= 123, `${playtime} left edge ${left}`);
    assert.notEqual(op.color, COLORS.white);
    assert.equal(op.color, COLORS.black);
    assert.equal(playtime, expected);
  }
  const pack2 = hostContext(['chooseTitleCheckpoint', 'formatPlaytime'], { ...bindings, GAME_PACK: { id: 2 } });
  playtimeMs = 3723456;
  assert.equal(pack2.chooseTitleCheckpoint(storage).preview.playtime, '');
});

test('Approved ROP1-B78 (S19-V01): chooseTitleCheckpoint playtime reaches the confirmation plan', () => {
  // NewGameSub_LoadFile 0x59e18 stores _lPlayTime and never formats _chTime 0x8f96c.
  const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const take = (name) => {
    const start = appSource.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, name);
    const end = appSource.indexOf('\n}', start);
    return appSource.slice(start, end + 2).replace(/^export /, '');
  };
  const envelope = { checkpoint: { route: 1, mapId: 105 }, playtimeMs: 5025000, mapTitle: '저장된 방' };
  const state = {
    RUN_SLOT: 'quick:0', slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
    peekSave: () => ({ ok: true, envelope }), mapTitleText: () => '시작의 방',
    GAME_PACK: { id: 1 },
  };
  const storage = { getItem: () => 'saved bytes' };
  const { chooseTitleCheckpoint } = new Function('state', `with (state) { ${take('formatPlaytime')}\n${take('chooseTitleCheckpoint')}; return { chooseTitleCheckpoint }; }`)(state);
  const choice = chooseTitleCheckpoint(storage);
  assert.equal(choice.preview.playtime, '1:23:45');
  const controller = createNativeTitleMenu({
    hasCheckpoint: true, checkpointPreview: choice.preview, endings: [],
    createdAt: 0, now: () => 60_000,
  });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: choice.preview });
  const time = plan.ops.find((op) => op.textId === 'preview:time');
  assert.equal(time.text, '1:23:45');
  assert.equal(time.align, 'right');
  assert.equal(time.x, 174);
  assert.equal(time.y, 167);
});

test('paint uses renderer sprite/anchor/font APIs and never swallows missing assets', () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  const calls = [];
  const status = paintMenuPlan(stubRenderer(calls), stubAssets(), plan);
  assert.equal(status, 'painted');
  assert.equal(calls[0][0], 'clear');
  assert.deepEqual(calls[1].slice(0, 5), ['anchored', 'i/RTBP', 120, 255, 0x12]);
  const spritesCalls = calls.filter((call) => call[0] === 'sprite');
  assert.equal(spritesCalls.length, 5);
  // Static row resolves through the exact s/RMM child image.
  assert.ok(spritesCalls[0][1].length > 0);
  assert.throws(() => paintMenuPlan(stubRenderer([]), { ...stubAssets(), rmm: [] }, plan), Error);
  assert.throws(() => paintMenuPlan(stubRenderer([]), { ...stubAssets(), background: null }, plan), Error);
  assert.throws(() => paintMenuPlan(stubRenderer([]), stubAssets(), { ops: [{ op: 'mystery' }] }), Error);
  // Ending paint covers icons, marker, box, locked footer, cancel.
  const ending = createNativeTitleMenu({ endings: [], createdAt: 0, now: () => 60_000 });
  ending.pressKey('ok');
  ending.pressKey('ok');
  ending.pressKey('down');
  ending.pressKey('down');
  ending.pressKey('ok');
  const grid = describeEndingGrid(ending.state, normalizeEndingSource([]), null);
  const endingPlan = endingGridPlan(ending.state, { rcno }, grid);
  const endingCalls = [];
  assert.equal(paintMenuPlan(stubRenderer(endingCalls), stubAssets(), endingPlan), 'painted');
  assert.ok(endingCalls.some((call) => call[0] === 'fillRect'));
  assert.ok(endingCalls.some((call) => call[0] === 'text' && call[1] === '미확인 엔딩'));
  // Confirmation paint covers notebook, heading, description, options, cancel.
  const fresh = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000 });
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  fresh.pressKey('ok');
  const freshPlan = confirmationPlan(fresh.state, { rcno }, { loadText, preview: null });
  const freshCalls = [];
  assert.equal(paintMenuPlan(stubRenderer(freshCalls, { withFont: true }), stubAssets(), freshPlan), 'painted');
  // Width-constrained option labels paint as bitmap glyph runs (1x1
  // pixels), while the short no-data line keeps its single text run.
  assert.ok(freshCalls.some((call) => call[0] === 'fillRect' && call[3] === 1 && call[4] === 1));
  assert.ok(freshCalls.some((call) => call[0] === 'text' && call[1] === 'no data'));
  // Width-constrained text without the recovered font throws instead
  // of substituting a system font.
  assert.throws(() => paintMenuPlan(stubRenderer([]), stubAssets(), freshPlan), Error);
});

test('guarded paint goes stale without touching the renderer', () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  const calls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(calls), stubAssets(), plan, controller.state), 'painted');
  assert.ok(calls.length > 0);
  controller.pressKey('down');
  const staleCalls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(staleCalls), stubAssets(), plan, controller.state), 'stale');
  assert.equal(staleCalls.length, 0);
  // Only a painted result authorizes the animation commit.
  const before = controller.state.anim;
  controller.commitPaint(plan);
  assert.equal(controller.state.anim, before);
});

test('closed owner plan is stale against a replacement owner at equal numerals', () => {
  const closed = controllerFor('main');
  const closedPlan = mainMenuPlan(closed.state, { rcm });
  closed.invalidate();
  const replacement = controllerFor('main');
  assert.equal(replacement.state.revision, closedPlan.revision);
  assert.notEqual(replacement.state.owner, closedPlan.owner);
  const calls = [];
  const status = paintMenuPlanGuarded(stubRenderer(calls), stubAssets(), closedPlan, replacement.state);
  assert.equal(status, 'stale');
  assert.equal(calls.length, 0);
  const before = replacement.state.anim;
  replacement.commitPaint(closedPlan);
  assert.equal(replacement.state.anim, before);
  // The live owner's own current plan still paints and commits once.
  const livePlan = mainMenuPlan(replacement.state, { rcm });
  const liveCalls = [];
  assert.equal(paintMenuPlanGuarded(stubRenderer(liveCalls), stubAssets(), livePlan, replacement.state), 'painted');
  assert.ok(liveCalls.length > 0);
  replacement.commitPaint(livePlan);
  assert.equal(replacement.state.anim, 1);
});

test('async preparation rechecks the live owner before any canvas write', async () => {
  const controller = controllerFor('main');
  const plan = mainMenuPlan(controller.state, { rcm });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const pending = prepareAndPaintMenu(
    stubRenderer([]),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  // Ownership changes while assets resolve: the paint must go stale.
  controller.pressKey('down');
  release();
  const staleCalls = [];
  const staleStatus = await prepareAndPaintMenu(
    stubRenderer(staleCalls),
    () => gate.then(() => stubAssets()),
    plan,
    () => controller.state,
  );
  assert.equal(staleStatus, 'stale');
  assert.equal(staleCalls.length, 0);
  assert.equal(await pending, 'stale');
  // A current plan through the same async path paints.
  const livePlan = mainMenuPlan(controller.state, { rcm });
  const liveCalls = [];
  const liveStatus = await prepareAndPaintMenu(
    stubRenderer(liveCalls),
    async () => stubAssets(),
    livePlan,
    () => controller.state,
  );
  assert.equal(liveStatus, 'painted');
  assert.ok(liveCalls.length > 0);
  await assert.rejects(prepareAndPaintMenu(stubRenderer([]), null, livePlan, () => controller.state));
  await assert.rejects(prepareAndPaintMenu(stubRenderer([]), async () => stubAssets(), livePlan, null));
});

test('paint then commit advances only on main/new label views', async () => {
  // Confirmation paint + commit preserves the shared counter.
  const controller = freshConfirmController();
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: PREVIEW });
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  assert.ok(calls.length > 0);
  const committed = controller.commitPaint(plan);
  assert.equal(committed.anim, 0);
  assert.equal(committed.revision, plan.revision);
  // Ending grid paint + commit preserves it too.
  const grid = createNativeTitleMenu({ endings: [3], createdAt: 0, now: () => 60_000 });
  grid.pressKey('ok');
  grid.pressKey('ok');
  grid.pressKey('down');
  grid.pressKey('down');
  grid.pressKey('ok');
  const model = describeEndingGrid(grid.state, normalizeEndingSource([3]), null);
  const gridPlan = endingGridPlan(grid.state, { rcno }, model);
  assert.equal(paintMenuPlan(stubRenderer([], { withFont: true }), stubAssets(), gridPlan), 'painted');
  assert.equal(grid.commitPaint(gridPlan).anim, 0);
  // Main label paint + commit still wraps 12 -> 13 -> 1.
  const main = controllerFor('main');
  for (let i = 0; i < 12; i++) main.commitPaint(mainMenuPlan(main.state, { rcm }));
  assert.equal(main.state.anim, 12);
  const wrap = mainMenuPlan(main.state, { rcm });
  assert.equal(paintMenuPlan(stubRenderer([]), stubAssets(), wrap), 'painted');
  main.commitPaint(wrap);
  assert.equal(main.state.anim, 13);
  const zero = mainMenuPlan(main.state, { rcm });
  assert.equal(zero.ops.filter((op) => op.op === 'sprite')[0].frame, 0);
  assert.equal(paintMenuPlan(stubRenderer([]), stubAssets(), zero), 'painted');
  main.commitPaint(zero);
  assert.equal(main.state.anim, 1);
});

test('menu backdrop anchor and notebook origins match the audited layout', () => {
  assert.deepEqual({ ...MENU_BACKDROP }, { x: 120, y: 255, anchor: 0x12 });
  assert.deepEqual({ ...NOTEBOOK_CONFIRM }, { seq: 2, direction: 1, frame: 0, x: 120, y: 200 });
  assert.deepEqual({ ...NOTEBOOK_ENDING }, { seq: 2, direction: 1, frame: 0, x: 120, y: 166 });
  assert.deepEqual({ ...HEADING_CONFIRM }, { x: 182, y: 125, anchor: 0x21 });
  assert.deepEqual({ ...HEADING_ENDING }, { child: 2, x: 182, y: 91, anchor: 0x21 });
  assert.deepEqual({ ...ENDING_DETAIL.frame }, { x: 10, y: 10, w: 220, h: 304 });
  assert.deepEqual({ ...ENDING_DETAIL.body }, { x: 29, y: 29, width: 177 });
});

test('real t/_T_L5 warning lays out to two 15px lines at width140', () => {
  const source = linkedText.banks.load.entries.find((entry) => entry.id === 5).text;
  assert.equal(source, '이전 데이터는 삭제됩니다 새로 하시겠습니까?');
  const laid = layoutText(source, { font, width: 140, maxLines: 32, align: 'center' });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 2);
  assert.deepEqual(laid.pages[0].lines.map((line) => line.width), [135, 102]);
  assert.deepEqual(laid.pages[0].lines.map((line) => line.items[0].y), [0, 15]);
});

test('all confirmation/load strings fit one width140 page with no raw markup', () => {
  for (const entry of linkedText.banks.load.entries) {
    if (entry.id === 8) continue;
    const laid = layoutText(entry.text, { font, width: 140, maxLines: 32, align: 'center' });
    assert.equal(laid.pages.length, 1, `load:${entry.id} paginates`);
    for (const line of laid.pages[0].lines) {
      for (const item of line.items) {
        assert.ok(item.kind !== 'glyph' || ![';', '&', '|', '{', '}', '$', '\\'].includes(item.char),
          `load:${entry.id} leaks markup ${JSON.stringify(item.char)}`);
      }
    }
  }
});

function freshConfirmController() {
  const controller = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [], createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  assert.equal(controller.state.confirm.kind, 'fresh');
  return controller;
}

test('fresh warning paint stays inside width140 with two glyph bands', () => {
  const controller = freshConfirmController();
  const plan = confirmationPlan(controller.state, { rcno }, { loadText, preview: PREVIEW });
  const desc = plan.ops.find((op) => op.textId === 'load:5');
  assert.deepEqual([desc.x, desc.y, desc.width, desc.align], [120, 201, 140, 'center']);
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  const glyphs = calls.filter((call) => call[0] === 'fillRect' && call[3] === 1 && call[4] === 1);
  assert.ok(glyphs.length > 0);
  // Description lines sit at y201/216; option labels paint at y252+.
  const descGlyphs = glyphs.filter((call) => call[2] < 245);
  assert.ok(descGlyphs.length > 0);
  const xs = descGlyphs.map((call) => call[1]);
  const ys = descGlyphs.map((call) => call[2]);
  // Centered width140 box spans x50..190: the old single-run paint
  // clipped at x-2, the laid-out paint never leaves the box.
  assert.ok(Math.min(...xs) >= 50, `min x ${Math.min(...xs)}`);
  assert.ok(Math.max(...xs) < 190, `max x ${Math.max(...xs)}`);
  const bands = [...new Set(ys.map((y) => Math.floor((y - 201) / 15)))].sort((a, b) => a - b);
  assert.deepEqual(bands, [0, 1]);
});

function endingDetailController(id, unlocked) {
  const controller = createNativeTitleMenu({ endings: unlocked, createdAt: 0, now: () => 60_000 });
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  for (let i = 0; i < id; i++) controller.pressKey('right');
  const opened = controller.pressKey('ok');
  assert.equal(opened.next.view, 'ending-detail');
  return controller;
}

test('ending detail overlay uses the confirmed frame and body geometry', () => {
  const id = 3;
  const controller = endingDetailController(id, [3]);
  const endings = normalizeEndingSource([3]);
  const reader = {
    title: (i) => catalogs.groups['1'].rows[i].title,
    outline: (i) => catalogs.groups['1'].rows[i].outline,
    dsc: (i) => catalogs.groups['1'].rows[i].dsc,
  };
  const grid = describeEndingGrid(controller.state, endings, reader);
  const detail = describeEndingDetail(id, endings, reader);
  const plan = endingDetailPlan(controller.state, { rcno }, grid, detail);
  assert.equal(plan.owner, controller.state.owner);
  const box = plan.ops.filter((op) => op.op === 'box').at(-1);
  assert.deepEqual({ ...box }, { op: 'box', x: 10, y: 10, w: 220, h: 304, fillAlpha: 150 / 255, border: '#aaaaaa' });
  const body = plan.ops.find((op) => op.textId === `ending:dsc:${id}`);
  assert.deepEqual([body.x, body.y, body.width, body.align, body.color], [29, 29, 177, 'left', '#ffffff']);
  const calls = [];
  assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  assert.ok(calls.some((call) => call[0] === 'fillRect' && call[1] === 10 && call[2] === 10));
  // Locked detail is refused before any plan exists.
  assert.throws(() => describeEndingDetail(0, endings, reader), RangeError);
});

test('all 18 ending descriptions paint markup-free inside width177', () => {
  const reader = {
    title: (i) => catalogs.groups['1'].rows[i].title,
    outline: (i) => catalogs.groups['1'].rows[i].outline,
    dsc: (i) => catalogs.groups['1'].rows[i].dsc,
  };
  const endings = normalizeEndingSource(catalogs.groups['1'].rows.map((row) => row.id));
  const allIds = catalogs.groups['1'].rows.map((row) => row.id);
  for (const row of catalogs.groups['1'].rows) {
    const laid = layoutText(row.dsc, { font, width: 177, maxLines: 32, align: 'left' });
    assert.equal(laid.pages.length, 1, `ending ${row.id} paginates`);
    assert.ok(laid.pages[0].lines.length <= 19, `ending ${row.id} exceeds the overlay frame`);
    for (const line of laid.pages[0].lines) {
      for (const item of line.items) {
        assert.ok(item.kind !== 'glyph' || ![';', '&', '|', '{', '}', '$', '\\'].includes(item.char),
          `ending ${row.id} leaks markup ${JSON.stringify(item.char)}`);
      }
    }
    const controller = endingDetailController(row.id, allIds);
    const grid = describeEndingGrid(controller.state, endings, reader);
    const plan = endingDetailPlan(controller.state, { rcno }, grid, describeEndingDetail(row.id, endings, reader));
    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), plan), 'painted');
  }
});

test('Approved ROP1-B134 (S19-01): confirmation popup backdrop always draws at alpha 255 (1) regardless of frozen list counter', () => {
  // MenuFrame_drawBack 0x5205c reads _mainSprite+0xc at 0x5206c and sets alpha 150 (0x96)
  // if counter is 11 or 13, else alpha 255 (0xff).
  // NewGameSub_Render 0x598d0 (bl 0x5205c at 0x59958) renders the confirmation popup
  // but never advances _mainSprite+0xc, freezing the counter reached by MenuFrame_Render
  // (0x52170/78) or NewGame_Render (0x5a4e4/ec).
  // Under Approved ROP1-B134, the port corrects this APK presentation quirk:
  // confirmationPlan always draws the menu backdrop at alpha 255 (1), while main
  // and new game menus preserve their native dim frames at counters 11 and 13.
  for (const frozenAnim of [0, 10, 11, 12, 13]) {
    // 1. Fresh new game confirmation popup
    const freshMenu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    freshMenu.pressKey('ok'); // title -> main
    freshMenu.pressKey('ok'); // main -> new
    // Select "처음부터" (up/down resets anim to 0 in NewGame_KeyPressed 0x5a2ec)
    freshMenu.pressKey('up');

    // Advance list animation to frozenAnim
    for (let i = 0; i < frozenAnim; i++) {
      freshMenu.commitPaint(newGamePlan(freshMenu.state, { rcm }));
    }
    assert.equal(freshMenu.state.anim, frozenAnim);

    // Verify that the new game menu itself still dims at 11 and 13 (native rule preserved)
    const newPlan = newGamePlan(freshMenu.state, { rcm });
    if (frozenAnim === 11 || frozenAnim === 13) {
      assert.equal(newPlan.ops[1].alpha, BACKDROP_DIM_ALPHA);
    } else {
      assert.equal(newPlan.ops[1].alpha, 1);
    }

    // Enter fresh confirmation (OK does not reset anim; freezes counter reached)
    freshMenu.pressKey('ok');
    assert.equal(freshMenu.state.view, 'confirm');
    assert.equal(freshMenu.state.confirm.kind, 'fresh');
    assert.equal(freshMenu.state.anim, frozenAnim, 'anim counter is frozen');

    const freshPlan = confirmationPlan(freshMenu.state, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(freshPlan.ops[1].alpha, 1, `fresh confirmation backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);

    const calls = [];
    assert.equal(paintMenuPlan(stubRenderer(calls, { withFont: true }), stubAssets(), freshPlan), 'painted');
    const bgCall = calls.find((c) => c[0] === 'anchored' && c[4] === 0x12);
    assert.ok(bgCall, 'backdrop image painted');
    assert.equal(bgCall[5], 1, `backdrop painted with alpha 1 when anim is ${frozenAnim}`);

    // 2. Continue confirmation popup
    const contMenu = createNativeTitleMenu({
      hasCheckpoint: true, checkpointPreview: PREVIEW, endings: [],
      createdAt: 0, now: () => 60_000,
    });
    contMenu.pressKey('ok'); // title -> main
    contMenu.pressKey('ok'); // main -> new
    for (let i = 0; i < frozenAnim; i++) {
      contMenu.commitPaint(newGamePlan(contMenu.state, { rcm }));
    }
    contMenu.pressKey('ok'); // default selection on new is continue (이어하기)
    assert.equal(contMenu.state.view, 'confirm');
    assert.equal(contMenu.state.confirm.kind, 'continue');
    assert.equal(contMenu.state.anim, frozenAnim);

    const contPlan = confirmationPlan(contMenu.state, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(contPlan.ops[1].alpha, 1, `continue confirmation backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);

    // 3. Delete notice plan
    const deleteNoticeState = {
      ...freshMenu.state,
      view: 'delete-notice',
      confirm: { kind: 'delete-notice', text: '데이터를 삭제했습니다' },
    };
    const deletePlan = deleteNoticePlan(deleteNoticeState, { rcno }, { loadText, preview: PREVIEW });
    assert.equal(deletePlan.ops[1].alpha, 1, `delete notice backdrop alpha must be 1 (alpha 255) when anim is ${frozenAnim}`);
  }
});

