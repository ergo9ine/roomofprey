// Pack 1 UI draw-list converters: pure IR mirrors of the native painters
// in src/render/native-*.js. Every converter must emit plain frozen
// `rop1-draw-list/1` ops in exact painter order with native coordinates,
// alphas, colors, anchors and sprite-part offsets.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  acquisitionToDrawList,
  choicePlanToDrawList,
  commonNoticeToDrawList,
  creditsPlanToDrawList,
  gameOverPlanToDrawList,
  menuPlanToDrawList,
  networkPlanToDrawList,
  notebookPlanToDrawList,
  startupSplashToDrawList,
} from '../../../src/packs/rop1/presentation/render/ui-plans.js';
import {
  commonNoticePenX,
  describeCommonNoticeDraw,
} from '../../../src/packs/rop1/presentation/render/native-common-notice.js';
import { describeNativeMenuDraw } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { creditsPlan } from '../../../src/packs/rop1/presentation/render/native-credits.js';
import { describeAcquisitionDraw } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';

function img(id, width = 10, height = 10) {
  return Object.freeze({ id, width, height });
}

function group(prefix, count, width = 10, height = 10) {
  return Array.from({ length: count }, (_, i) => img(`${prefix}[${i}]`, width, height));
}

const fontStub = {
  drawLine() { return { width: 0, drawn: 0 }; },
  drawGlyph() {},
  advanceForChar(ch) { return ch.codePointAt(0) <= 0x7f ? 7 : 11; },
  extentForChar(ch) { return ch.codePointAt(0) <= 0x7f ? 6 : 10; },
  measureLine(text) { return { width: [...text].reduce((n, ch) => n + (ch.codePointAt(0) <= 0x7f ? 7 : 11), 0) }; },
};

function blit(image, x, y, alpha = 255, nativeAlpha = false) {
  return {
    op: 'blit', image, x, y, sx: 0, sy: 0, sw: null, sh: null,
    dw: null, dh: null, flipH: false, flipV: false, alpha, nativeAlpha,
  };
}

function assertList(list, tag) {
  assert.equal(list.schema, 'rop1-draw-list/1');
  assert.equal(list.owner, 'rop1-ui');
  assert.equal(list.tag, tag);
  assert.ok(Object.isFrozen(list), 'list frozen');
  assert.ok(Object.isFrozen(list.ops), 'ops array frozen');
  assert.ok(list.ops.every((op) => Object.isFrozen(op)), 'every op frozen');
}

test('startupSplashToDrawList: white fill + anchored EA/mobile blits', () => {
  const ea = img('p/RMH[4]', 69, 78);
  const mobile = img('p/RMH[5]', 79, 17);
  const list = startupSplashToDrawList(ea, mobile);
  assertList(list, 'startup-splash');
  assert.deepEqual(list.ops, [
    { op: 'fillRect', x: 0, y: 0, w: 240, h: 400, color: '#ffffff' },
    blit(ea, 86, 142),
    blit(mobile, 81, 220),
  ]);
  assert.throws(() => startupSplashToDrawList(null, mobile), /startup-splash art unavailable: p\/RMH\[4\]/);
});

function choiceRow({ y, selected, text, ink }) {
  const shade = selected ? 150 : 0;
  return {
    index: selected ? 0 : 1,
    label: text[0],
    lines: text,
    lineCount: text.length,
    x: 20, y, w: 216, h: 24,
    selected,
    emphasized: true,
    fill: { x: 22, y, w: 212, h: 24, color: shade },
    outerLeft: { x0: 20, y0: y + 2, x1: 20, y1: y + 21 },
    outerRight: { x0: 235, y0: y + 2, x1: 235, y1: y + 21 },
    innerLeft: { x0: 21, y0: y + 1, x1: 21, y1: y + 22 },
    innerRight: { x0: 234, y0: y + 1, x1: 234, y1: y + 22 },
    text: { x: 27, y: y + 5, width: 202, color: ink, lines: text },
    cursor: selected ? { child: 1, x: 20, y, anchor: 9 } : null,
  };
}

test('choicePlanToDrawList: exact paintNativeChoice order, alphas and close', () => {
  const cursor = img('p/RMGM[1]', 18, 24);
  const plan = {
    id: 1, phase: 9, selection: 0, emphasized: true, alpha: 210, B: 216, x: 20, y: 100,
    rows: [
      choiceRow({ y: 100, selected: true, text: ['예', '아니오'], ink: 255 }),
      choiceRow({ y: 128, selected: false, text: ['취소'], ink: 57 }),
    ],
  };
  const list = choicePlanToDrawList(plan, { rmgm: [img('p/RMGM[0]'), cursor] }, fontStub);
  assertList(list, 'choice');
  const line = (x, y, h, shade) => ({
    op: 'fillAlphaRect', x, y, w: 1, h, alpha: 210, color: Object.freeze([shade, shade, shade]),
  });
  assert.deepEqual(list.ops.slice(0, 8), [
    { op: 'fillAlphaRect', x: 22, y: 100, w: 212, h: 24, alpha: 210, color: [150, 150, 150] },
    line(20, 102, 20, 150),
    line(235, 102, 20, 150),
    line(21, 101, 22, 150),
    line(234, 101, 22, 150),
    { op: 'textLine', text: '예', x: 27, y: 105, color: '#ffffff', align: 'left', boxWidth: 202 },
    { op: 'textLine', text: '아니오', x: 27, y: 120, color: '#ffffff', align: 'left', boxWidth: 202 },
    blit(cursor, 20, 100),
  ]);
  assert.deepEqual(list.ops[8], {
    op: 'fillAlphaRect', x: 22, y: 128, w: 212, h: 24, alpha: 210, color: [0, 0, 0],
  });
  assert.deepEqual(list.ops[13], {
    op: 'textLine', text: '취소', x: 27, y: 133, color: 'rgb(57,57,57)', align: 'left', boxWidth: 202,
  });
  assert.equal(list.ops.length, 14);
  assert.ok(Object.isFrozen(list.ops[0].color));

  const closed = choicePlanToDrawList({ close: true, rows: [] }, {});
  assertList(closed, 'choice');
  assert.deepEqual(closed.ops, []);
  assert.throws(
    () => choicePlanToDrawList(plan, { rmgm: [img('only')], font: fontStub }),
    /native choice art unavailable: p\/RMGM\[1\] missing/,
  );
});

test('commonNoticeToDrawList: fill, border, shadow row, native penX', () => {
  assert.equal(commonNoticePenX('저장 중'), 100);
  assert.equal(commonNoticePenX('저장 완료'), 94);
  for (const [text, penX] of [['저장 중', 100], ['저장 완료', 94]]) {
    const ops = describeCommonNoticeDraw({ text, width: 80 });
    const list = commonNoticeToDrawList(ops, fontStub);
    assertList(list, 'common-notice');
    assert.deepEqual(list.ops, [
      { op: 'fillRect', x: 80, y: 186, w: 80, h: 27, color: 'rgb(221,223,218)' },
      { op: 'strokeRect', x: 80, y: 186, w: 80, h: 27, color: '#000' },
      { op: 'fillRect', x: 81, y: 213, w: 78, h: 1, color: '#000' },
      { op: 'textLine', text, x: penX, y: 194, color: '#000', align: 'left', boxWidth: null },
    ]);
  }
});

test('acquisitionToDrawList: alpha-140 fill, border, icon, texts, arrow phase', () => {
  const icon = img('p/RMI[3]', 18, 16);
  const arrow = img('p/RMGC[4]', 12, 12);
  const rmi = group('p/RMI', 4, 18, 16);
  rmi[3] = icon;
  const rmgc = group('p/RMGC', 5, 12, 12);
  rmgc[4] = arrow;
  const ops = describeAcquisitionDraw({ type: 0, itemId: 3, name: '열쇠', common: '아이템을 얻었다' });
  const list = acquisitionToDrawList(ops, { rmi, rmgc }, false, fontStub);
  assertList(list, 'acquisition');
  assert.deepEqual(list.ops, [
    { op: 'fillAlphaRect', x: 61, y: 131, w: 117, h: 51, alpha: 140, color: [0, 0, 0] },
    { op: 'strokeRect', x: 61, y: 131, w: 117, h: 51, color: 'rgb(100,100,100)' },
    blit(icon, 70, 140),
    { op: 'textLine', text: '열쇠', x: 92, y: 143, color: 'rgb(232,173,74)', align: 'left', boxWidth: null },
    { op: 'textLine', text: '아이템을 얻었다', x: 91, y: 161, color: 'rgb(255,255,255)', align: 'left', boxWidth: null },
    blit(arrow, 166, 174),
  ]);
  const phased = acquisitionToDrawList(ops, { rmi, rmgc }, true, fontStub);
  assert.equal(phased.ops.at(-1).y, 173);

  const person = img('gameUi[0]', 10, 12);
  const ops1 = describeAcquisitionDraw({ type: 1, characterRow: 2, name: '동료', common: '동행을 얻었다' });
  const list1 = acquisitionToDrawList(ops1, { gameUi: [person], rmgc }, false);
  assert.deepEqual(list1.ops[2], blit(person, 73, 143));

  assert.throws(() => acquisitionToDrawList(ops, { rmi, rmgc: [] }), /native acquisition art unavailable: p\/RMGC/);
});

function titleAssets() {
  return {
    background: img('bg', 240, 400),
    rmm: group('rmm', 3, 20, 20),
    rmno: group('rmno', 2, 20, 20),
    rmmt: group('rmmt', 6, 20, 20),
    rmgm: group('rmgm', 4, 20, 20),
    rmkw: group('rmkw', 3, 20, 20),
    rpt1: group('rpt1', 10, 20, 20),
  };
}

test('menuPlanToDrawList: main plan clear/backdrop/sprite/cancel', () => {
  const assets = titleAssets();
  const plan = {
    view: 'main',
    ops: [
      { op: 'fill' },
      { op: 'image', group: 'background', x: 120, y: 255, anchor: 0x12, alpha: 150 / 255 },
      {
        op: 'sprite', group: 'rmm', parts: [{ image: 0, x: -80, y: -10 }, { image: 1, x: 5, y: 7 }],
        x: 120, y: 127, alpha: 60 / 255,
      },
      { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 },
    ],
  };
  const list = menuPlanToDrawList(plan, assets, fontStub);
  assertList(list, 'menu-plan');
  assert.deepEqual(list.ops, [
    { op: 'clear', word: 0 },
    blit(assets.background, 0, 55, 150),
    blit(assets.rmm[0], 40, 117, 60),
    blit(assets.rmm[1], 125, 134, 60),
    blit(assets.rpt1[9], 220, 380),
  ]);
});

test('menuPlanToDrawList: wrapped text page, box, delete popup, plain text', () => {
  const assets = titleAssets();
  const wrapped = menuPlanToDrawList({
    view: 'confirm',
    ops: [{
      op: 'text', textId: 'load:5', text: '설명 문장입니다',
      x: 120, y: 201, width: 140, color: '#484a45', align: 'center',
    }],
  }, assets, fontStub);
  assertList(wrapped, 'menu-plan');
  assert.equal(wrapped.ops.length, 1);
  assert.equal(wrapped.ops[0].op, 'textPage');
  assert.equal(wrapped.ops[0].x, 50);
  assert.equal(wrapped.ops[0].y, 201);
  assert.equal(wrapped.ops[0].defaultColor, '#484a45');
  assert.equal(wrapped.ops[0].colorOverride, null);
  assert.equal(wrapped.ops[0].lineHeight, 15);
  assert.deepEqual(wrapped.ops[0].icons, assets.rpt1);
  assert.ok(Object.isFrozen(wrapped.ops[0].icons));
  assert.equal(wrapped.ops[0].page.lines.flatMap((l) => l.items).map((i) => i.char).join(''), '설명 문장입니다');

  const boxes = menuPlanToDrawList({
    view: 'endings',
    ops: [
      { op: 'box', x: 1, y: 323, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaaaaa' },
      { op: 'title-delete-popup', x: 80, y: 186, w: 80, h: 27 },
      { op: 'text', textId: 'rtcm:10', text: '미확인 엔딩', x: 120, y: 339, color: '#ffffff', align: 'center' },
    ],
  }, assets, fontStub);
  assert.deepEqual(boxes.ops, [
    { op: 'fillAlphaRect', x: 1, y: 323, w: 238, h: 57, alpha: 150, color: [0, 0, 0] },
    { op: 'strokeRect', x: 1, y: 323, w: 238, h: 57, color: '#aaaaaa' },
    { op: 'fillRect', x: 80, y: 186, w: 80, h: 27, color: 'rgb(221,223,218)' },
    { op: 'strokeRect', x: 80, y: 186, w: 80, h: 27, color: '#000' },
    { op: 'fillRect', x: 81, y: 213, w: 78, h: 1, color: '#000' },
    { op: 'textLine', text: '미확인 엔딩', x: 120, y: 339, color: '#ffffff', align: 'center', boxWidth: null },
  ]);
  assert.throws(() => menuPlanToDrawList({ ops: [{ op: 'mystery' }] }, assets), /unknown plan op/);

  // Painter rule (native-title-menu.js:672): nativeAlign wins only when
  // nativeAlpha is on; otherwise the plain align is preserved.
  const star = {
    op: 'text', textId: 'preview:route-star', text: '*', x: 115, y: 167,
    color: '#f7b477', align: 'center', nativeAlign: 'left',
  };
  const plainAlign = menuPlanToDrawList({ ops: [star] }, assets, fontStub);
  assert.deepEqual(plainAlign.ops, [{
    op: 'textLine', text: '*', x: 115, y: 167, color: '#f7b477', align: 'center', boxWidth: null,
  }]);
  const nativeAlign = menuPlanToDrawList({ ops: [star] }, assets, fontStub, { nativeAlpha: true });
  assert.deepEqual(nativeAlign.ops, [{
    op: 'textLine', text: '*', x: 115, y: 167, color: '#f7b477', align: 'left', boxWidth: null,
  }]);
});

function notebookAssets() {
  return {
    noteImages: [img('noteImg[0]', 160, 200)],
    noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
    rmni: group('rmni', 10, 10, 14),
    rmnt: group('rmnt', 6, 30, 12),
    rmgm: group('rmgm', 7, 18, 18),
    rmi: group('rmi', 14, 12, 12),
    rmgc: group('rmgc', 8, 10, 10),
    rpt1: group('rpt1', 10, 20, 20),
  };
}

test('notebookPlanToDrawList: bag leaf with name, desc, popup in painter order', () => {
  const menu = {
    open: true, tab: 0, leaf: true, bagSel: 0, popupOpen: true, popupSel: 1,
    transferPage: 0, transferSel: 0, notice: null, noticeWidth: null,
  };
  const ops = describeNativeMenuDraw(menu, { inventory: [13] }, null, {});
  const assets = notebookAssets();
  const texts = {
    itemName: (t) => `이름${t}`,
    itemDsc: (t) => `설명${t}`,
    bagName: '가방',
    emptySlot: '빈 슬롯',
    uiText: (id) => `라벨${id}`,
  };
  const list = notebookPlanToDrawList(ops, assets, texts, {}, fontStub);
  assertList(list, 'notebook');
  assert.equal(list.ops.length, 120);
  assert.deepEqual(list.ops[0], { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 200, color: [0, 0, 0] });
  assert.deepEqual(list.ops[1], blit(assets.noteImages[0], 82, 166));
  assert.equal(list.ops.slice(1, 82).filter((op) => op.image === assets.noteImages[0]).length, 81);
  assert.deepEqual(list.ops[82], blit(assets.rmni[5], 14, 94));
  assert.deepEqual(list.ops[87], blit(assets.rmgm[2], 8, 97));
  assert.deepEqual(list.ops[88], blit(assets.rmnt[0], 149, 89));
  assert.deepEqual(list.ops[89], blit(assets.rmgm[4], 63, 124));
  assert.deepEqual(list.ops[90], blit(assets.rmi[13], 66, 127));
  assert.deepEqual(list.ops[105], blit(assets.rmgm[6], 66, 209));
  assert.deepEqual(list.ops[106], {
    op: 'textLine', text: '이름13', x: 117, y: 214, color: '#fff', align: 'center', boxWidth: null,
  });
  assert.deepEqual(list.ops[107], { op: 'fillAlphaRect', x: 1, y: 323, w: 238, h: 57, alpha: 150, color: [0, 0, 0] });
  assert.deepEqual(list.ops[108], { op: 'strokeRect', x: 1, y: 323, w: 238, h: 57, color: 'rgb(170,170,170)' });
  assert.deepEqual(list.ops[109], {
    op: 'textLine', text: '설명13', x: 11, y: 332, color: '#fff', align: 'left', boxWidth: null,
  });
  assert.deepEqual(list.ops[110], blit(assets.rmgm[1], 63, 124));
  assert.deepEqual(list.ops[111], blit(assets.rpt1[9], 220, 380));
  assert.deepEqual(list.ops[112], { op: 'fillRect', x: 76, y: 177, w: 88, h: 46, color: 'rgb(221,223,218)' });
  assert.deepEqual(list.ops[114], { op: 'fillRect', x: 77, y: 223, w: 86, h: 1, color: '#000' });
  assert.deepEqual(list.ops[116], {
    op: 'textLine', text: '라벨8', x: 142, y: 185, color: '#000', align: 'center', boxWidth: null,
  });
  assert.deepEqual(list.ops[117], blit(assets.rmgm[3], 133, 196));

  const itemOnly = notebookPlanToDrawList(ops, assets, texts, { part: 'item' }, fontStub);
  assert.deepEqual(itemOnly.ops[0], blit(assets.rmgm[4], 63, 124));
  assert.ok(!itemOnly.ops.some((op) => op.image === assets.rmni[5]));

  const native = notebookPlanToDrawList(ops, assets, texts, { nativeAlpha: true }, fontStub);
  const page = native.ops.find((op) => op.op === 'textPage');
  assert.ok(page);
  assert.equal(page.x, 11);
  assert.equal(page.y, 332);
  assert.deepEqual(page.icons, assets.rpt1);
  assert.equal(page.page.lines.flatMap((l) => l.items).map((i) => i.char).join(''), '설명13');

  assert.throws(
    () => notebookPlanToDrawList(ops, { ...assets, noteParts: [] }, texts, {}, fontStub),
    /native menu art unavailable/,
  );
});

function gameOverAssets() {
  return {
    rem0: group('rem0', 8, 20, 20),
    rem1: group('rem1', 10, 20, 20),
    rem2: group('rem2', 11, 20, 20),
    rec0: group('rec0', 4, 20, 20),
    'rec1-rem1': group('rec1-rem1', 4, 20, 20),
    'rec1-rem2': group('rec1-rem2', 4, 20, 20),
  };
}

test('gameOverPlanToDrawList: character flower/child and sky bars/fills', () => {
  const assets = gameOverAssets();
  assets.rem0[5] = img('flower', 40, 30);
  const character = gameOverPlanToDrawList({
    ops: [
      { op: 'reset-alpha' },
      { op: 'fill' },
      { op: 'image', group: 'rem0', child: 5, x: 120, y: 210, anchor: 0x12, alpha: 0.5, nativeAlpha: true },
      { op: 'image', group: 'rem0', child: 7, x: 235, y: 395, anchor: 0x24, alpha: 0.5 },
    ],
  }, assets);
  assertList(character, 'game-over');
  assert.deepEqual(character.ops, [
    { op: 'clear', word: 0 },
    blit(assets.rem0[5], 100, 195, 128, true),
    blit(assets.rem0[7], 215, 375, 128, false),
  ]);

  const sky = gameOverPlanToDrawList({
    ops: [
      { op: 'fill' },
      { op: 'sprite', group: 'rec1-rem2', parts: [{ image: 1, x: -10, y: 5 }], x: 120, y: 206, alpha: 1 },
      { op: 'cover', x: 0, y: 0, w: 240, h: 97 },
      { op: 'cover', x: 0, y: 303, w: 240, h: 97 },
      { op: 'bars', mode: 1, height: 124 },
      { op: 'fill-white', alpha: 0.5 },
      { op: 'fill-rgb', r: 62, g: 52, b: 39, alpha: 0.25 },
      { op: 'bars', mode: 0, height: 27, alpha: 0.5 },
    ],
  }, assets);
  assert.deepEqual(sky.ops.slice(0, 3), [
    { op: 'clear', word: 0 },
    blit(assets['rec1-rem2'][1], 110, 211),
    { op: 'fillRect', x: 0, y: 0, w: 240, h: 97, color: '#000' },
  ]);
  assert.deepEqual(sky.ops.slice(4, 6), [
    { op: 'fillRect', x: 0, y: 0, w: 240, h: 124, color: '#000' },
    { op: 'fillRect', x: 0, y: 276, w: 240, h: 124, color: '#000' },
  ]);
  assert.deepEqual(sky.ops[6], { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 128, color: [255, 255, 255] });
  assert.deepEqual(sky.ops[7], { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 64, color: [62, 52, 39] });
  assert.deepEqual(sky.ops.slice(8), [
    { op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 27, alpha: 128, color: [0, 0, 0] },
    { op: 'fillAlphaRect', x: 0, y: 373, w: 240, h: 27, alpha: 128, color: [0, 0, 0] },
  ]);
  assert.throws(() => gameOverPlanToDrawList({ ops: [{ op: 'nope' }] }, assets), /unknown plan op/);
  assert.throws(
    () => gameOverPlanToDrawList({ ops: [{ op: 'image', group: 'rem0', child: 0, x: 0, y: 0, anchor: 9, alpha: 1 }] }, { ...assets, rem0: [] }),
    /image rem0\[0\] missing/,
  );
});

test('creditsPlanToDrawList: clear, glyph lines, 8 bands in order, phase-2 fade', () => {
  const state = {
    owner: {}, revision: 1, generation: 2, phase: 2, y: 120, counter: 5, threshold: 100,
  };
  const plan = creditsPlan(state, { roll: '롤 텍스트', end: '끝;두째줄' });
  const list = creditsPlanToDrawList(plan, fontStub);
  assertList(list, 'credits');
  assert.deepEqual(list.ops[0], { op: 'clear', word: 0 });
  const glyphs = list.ops.filter((op) => op.op === 'glyphs');
  assert.equal(glyphs.length, 2);
  assert.deepEqual(
    glyphs.map((op) => ({ x: op.x, y: op.y, color: op.color, text: op.items.map((i) => i.char).join('') })),
    [
      { x: 114, y: 120, color: '#c8c8c8', text: '끝' },
      { x: 103, y: 135, color: '#c8c8c8', text: '두째줄' },
    ],
  );
  const bands = list.ops.filter((op) => op.op === 'fillAlphaRect' && op.w === 240 && op.h === 26);
  assert.deepEqual(bands.map((op) => [op.y, op.alpha]), [
    [0, 250], [296, 100], [26, 200], [322, 150],
    [52, 150], [348, 200], [78, 100], [374, 250],
  ]);
  assert.ok(bands.every((op) => op.color[0] === 0 && op.color[1] === 0 && op.color[2] === 0));
  assert.deepEqual(list.ops.at(-1), {
    op: 'fillAlphaRect', x: 0, y: 0, w: 240, h: 400, alpha: 125, color: [0, 0, 0],
  });
  assert.equal(list.ops.length, 12);
});

function networkAssets() {
  return {
    rcnoImages: [img('rcno[0]', 160, 120)],
    rmmt: group('rmmt', 6, 30, 10),
    rmgm: group('rmgm', 4, 36, 6),
  };
}

test('networkPlanToDrawList: notebook, heading, raw-H2 centred rows, bar, underline', () => {
  const assets = networkAssets();
  const plan = {
    kind: 'network-menu', rawCursorH2: true,
    ops: [
      { op: 'sprite', group: 'rcno', parts: [{ image: 0, x: -80, y: -60 }], x: 120, y: 200, alpha: 1 },
      { op: 'icon', group: 'rmmt', child: 5, x: 182, y: 125, anchor: 0x21 },
      { op: 'text', textId: 'net:best-record', text: '최고기록:NOT CLEAR', x: 120, y: 159, width: 124, color: '#0800ce', align: 'center' },
      { op: 'fill-rect', x: 67, y: 203, w: 100, h: 3, color: 'rgb(134,134,134)' },
      { op: 'icon', group: 'rmgm', child: 3, x: 90, y: 239, anchor: 0x11 },
      { op: 'touch-zone', x: 188, y: 368, w: 50, h: 30, action: 'cancel' },
    ],
  };
  const list = networkPlanToDrawList(plan, assets, fontStub);
  assertList(list, 'network-menu');
  assert.deepEqual(list.ops, [
    blit(assets.rcnoImages[0], 40, 140),
    blit(assets.rmmt[5], 152, 125),
    { op: 'textLine', text: '최고기록:NOT CLEAR', x: 63, y: 159, color: '#0800ce', align: 'left', boxWidth: null },
    { op: 'fillRect', x: 67, y: 203, w: 100, h: 3, color: 'rgb(134,134,134)' },
    blit(assets.rmgm[3], 72, 239),
  ]);

  const rawLines = networkPlanToDrawList({
    kind: 'network-menu', rawCursorH2: true,
    ops: [{ op: 'text', text: '가나;다라', x: 120, y: 159, width: 124, color: '#4a4c47', align: 'center' }],
  }, assets);
  assert.deepEqual(rawLines.ops, [
    { op: 'textLine', text: '가나', x: 109, y: 159, color: '#4a4c47', align: 'left', boxWidth: null },
    { op: 'textLine', text: '다라', x: 109, y: 174, color: '#4a4c47', align: 'left', boxWidth: null },
  ]);

  const wrapped = networkPlanToDrawList({
    kind: 'network-menu', rawCursorH2: false,
    ops: [{ op: 'text', text: '첫째;둘째', x: 120, y: 159, width: 124, color: '#4a4c47', align: 'center' }],
  }, assets);
  assert.deepEqual(wrapped.ops, [
    { op: 'textLine', text: '첫째', x: 120, y: 159, color: '#4a4c47', align: 'center', boxWidth: null },
    { op: 'textLine', text: '둘째', x: 120, y: 174, color: '#4a4c47', align: 'center', boxWidth: null },
  ]);

  assert.throws(
    () => networkPlanToDrawList(plan, { ...assets, rcnoImages: [] }),
    /sprite part images\[0\] missing/,
  );
});
