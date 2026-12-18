// Wave 3 Job 1 (`w3-collection-paint`): native Collection (Form 12,
// `1_11.bin`) canvas painter — SET_17 hydration, olive-charcoal tab
// plates, locked/unlocked item rows, the selected detail inspector,
// and bottom controls. No fake 50px header bar, no navy wireframes.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_COLLECTION_DETAIL_CONTROLS,
  ROP5_FORM12_HYDRATION,
  ROP5_COLLECTION_REQUIRED_SETS,
  paintRoP5Collection,
} from '../../../src/packs/rop5/render/collection-paint.js';
import {
  COLLECTION_COMMON_WIRING,
  COMMON_INFO_WIRING,
  createRoP5CollectionView,
  roP5CollectionActivate,
  roP5CollectionViewRows,
  rop5CollectionCommonPress,
  rop5WiringForForm,
} from '../../../src/packs/rop5/ui/screens.js';

const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const strokeTexts = [];
  const texts = [];
  const draws = [];
  const rects = [];
  let clips = 0;
  const noop = () => {};
  const ctx = {
    canvas: { width: 960, height: 640 },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    clip() {
      clips += 1;
    },
    rect(x, y, w, h) {
      rects.push({ x, y, w, h });
    },
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, font: this.font });
    },
    strokeText(text, x, y) {
      strokeTexts.push({ text: String(text), x, y, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return {
    ctx, fills, strokes, strokeTexts, texts, draws, rects, clipCount: () => clips,
  };
}

/** Fake scene assets: records every (setNo, dataIdx) the scene painter resolves. */
function recordingAssets(seen, options = {}) {
  const drawable = options.drawable ?? { marker: 'detail-drawable' };
  const wrapper = { w: 80, h: 120, drawable };
  return {
    wrapper,
    drawable,
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      const datas = Array.from({ length: 512 }, () => ({ cuts: [{ frame: 0, dx: 0, dy: 0, link: 0 }] }));
      const proxied = new Proxy(datas, {
        get(target, prop, receiver) {
          if (typeof prop === 'string' && /^\d+$/.test(prop)) {
            seen.push({ type: 'data', setNo, dataIdx: Number(prop) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      return {
        frames: [{ parts: [{ image: 0, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0 }],
        links: [{ flags: 0 }],
        spriteDatas: proxied,
        datas: proxied,
      };
    },
    spriteImage: (setNo, idx) => ({ setNo, idx }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt(setNo, imgNo) {
      seen.push({ type: 'imageAt', setNo, imgNo });
      return wrapper;
    },
    requestSet(setNo) {
      seen.push({ type: 'requestSet', setNo });
    },
    requestImage(setNo, idx) {
      seen.push({ type: 'requestImage', setNo, idx });
    },
    measure: () => 8,
  };
}

function seenImages(seen) {
  return seen.filter((entry) => entry.type === 'requestImage')
    .map((entry) => `${entry.setNo}:${entry.idx}`);
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function seenRequests(seen, setNo) {
  return seen.filter((entry) => entry.type === 'requestSet' && entry.setNo === setNo);
}

function seenDataSeq(seen) {
  return seen.filter((entry) => entry.type === 'data').map((entry) => `${entry.setNo}:${entry.dataIdx}`);
}

function countSeenData(seen, setNo, dataIdx) {
  return seenData(seen, setNo).filter((idx) => idx === dataIdx).length;
}

function spriteDrawIndex(draws, setNo, x, y) {
  return draws.findIndex((args) => args[0]?.setNo === setNo && args[1] === x && args[2] === y);
}

function imageDrawIndex(draws, drawable, x, y) {
  return draws.findIndex((args) => args[0] === drawable && args[1] === x && args[2] === y);
}

function digitTextAt(draws, y, minX = 0) {
  const rows = draws.filter((args) => args.length >= 9 && args[6] === y && args[5] >= minX);
  rows.sort((a, b) => a[5] - b[5]);
  return rows.map((args) => String(Math.round(args[1] / 8))).join('');
}

function collectionTabButtons(active = 0) {
  const labels = ['인물', '사건', '지역', '잡학'];
  return labels.map((label, i) => ({
    panel: `CategoryTab_${i}`,
    kind: 'tab',
    active: i === active,
    label,
    rect: { x: 0, y: 248 + i * 96, w: 160, h: 80 },
  }));
}

const spr = (setNo, dataIdx, x = 0, y = 0) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

function sampleButtons(overrides = {}) {
  return [
    {
      panel: 'CategoryTab_0', kind: 'tab', active: true,
      rect: { x: 24, y: 70, w: 200, h: 44 }, label: '▶ 인물 2/53', unlockedCount: 2, totalCount: 53,
    },
    {
      panel: 'CategoryTab_1', kind: 'tab', active: false,
      rect: { x: 232, y: 70, w: 200, h: 44 }, label: '▶ 사건 1/40', unlockedCount: 1, totalCount: 40,
    },
    {
      panel: 'CategoryTab_2', kind: 'tab', active: false,
      rect: { x: 440, y: 70, w: 200, h: 44 }, label: '▶ 물건 0/31', unlockedCount: 0, totalCount: 31,
    },
    {
      panel: 'CategoryTab_3', kind: 'tab', active: false,
      rect: { x: 648, y: 70, w: 200, h: 44 }, label: '▶ 기타 0/12', unlockedCount: 0, totalCount: 12,
    },
    {
      panel: 'CollectionItem_0', kind: 'item', index: 0, id: 0, unlocked: false,
      rect: { x: 24, y: 130, w: 560, h: 54 }, label: '잠김', description: '잠긴 인물 설명',
      artwork: { sheet: 'SET_06', row: 40, spriteSet: 46 },
      ...overrides.locked,
    },
    {
      panel: 'CollectionItem_1', kind: 'item', index: 1, id: 1, unlocked: true,
      rect: { x: 24, y: 192, w: 560, h: 54 }, label: '양태일', description: '양태일은 회색도시 형사다',
      artwork: { sheet: 'SET_06', row: 5, spriteSet: 33 },
      ...overrides.selected,
    },
    {
      panel: 'CollectionItem_2', kind: 'item', index: 2, id: 2, unlocked: true,
      rect: { x: 24, y: 254, w: 560, h: 54 }, label: '박윤서', description: '박윤서는 사건 현장 사진가다',
      artwork: { sheet: 'SET_06', row: 9, spriteSet: 39 },
      ...overrides.other,
    },
    { panel: 'PagePrev', rect: { x: 24, y: 560, w: 140, h: 48 }, label: '이전', disabled: true },
    { panel: 'CollectionCancel', rect: { x: 410, y: 560, w: 140, h: 48 }, label: '닫기' },
    { panel: 'PageNext', rect: { x: 796, y: 560, w: 140, h: 48 }, label: '다음', disabled: true },
  ];
}

function assertNoWireframes(fills, texts) {
  for (const fill of fills) {
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
    assert.notEqual(fill.style, '#162236');
  }
  for (const entry of texts) {
    assert.notEqual(entry.text, '컬렉션', 'no fake 50px header bar title');
    assert.notEqual(entry.text, '잠긴 인물 설명', 'locked description never leaks');
  }
}

test('wave3-collection: FORM12 hydration covers the six SET_17 rest sprites', () => {
  const pairs = ROP5_FORM12_HYDRATION.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
  assert.equal(ROP5_FORM12_HYDRATION.sprites.length, 6);
  for (const pair of ['17:23', '17:0', '17:3', '17:6', '17:9', '17:15']) {
    assert.ok(pairs.includes(pair), `missing ${pair}`);
  }
  assert.deepEqual(
    [...ROP5_FORM12_HYDRATION.panels],
    ['CategoryTab_0', 'CategoryTab_1', 'CategoryTab_2', 'CategoryTab_3', 'CollectionItem_0'],
  );
  assert.deepEqual([...ROP5_FORM12_HYDRATION.hideSets], []);
  assert.ok(Object.isFrozen(ROP5_FORM12_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_FORM12_HYDRATION.sprites));
  assert.ok(Object.isFrozen(ROP5_COLLECTION_REQUIRED_SETS));
  assert.deepEqual([...ROP5_COLLECTION_REQUIRED_SETS], [16, 17, 19, 21, 30, 263, 1127, 1128, 1130]);
  for (const setNo of [16, 17, 19, 21, 30, 263, 1127, 1128, 1130]) {
    assert.ok(ROP5_COLLECTION_REQUIRED_SETS.includes(setNo), `required set ${setNo}`);
  }
});

test('wave3-collection: headless paint draws tab/item/bottom labels, no header or navy plates', () => {
  const { ctx, fills, strokes, texts } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    title: '컬렉션',
    collectionView: { selected: 1 },
    buttons: sampleButtons(),
    spriteOps: [spr(17, 23)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, null);
  assert.ok(painted > 0, 'headless fallback plates + texts painted');
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.some((text) => text.includes('인물')), 'active tab label');
  assert.ok(paintedTexts.includes('잠김'), 'locked row label');
  assert.ok(paintedTexts.includes('양태일'), 'unlocked selected title');
  assert.ok(paintedTexts.includes('닫기'), 'cancel label');
  assert.ok(paintedTexts.includes('이전'), 'prev label');
  assert.ok(paintedTexts.includes('다음'), 'next label');
  assert.ok(paintedTexts.some((text) => text.includes('회색도시 형사')), 'selected description excerpt/detail');
  assert.ok(texts.every((entry) => entry.font.includes('RoP5NanumGothic')), 'crisp Nanum labels');
  assertNoWireframes(fills, texts);
  const fillStyles = fills.map((fill) => fill.style);
  assert.ok(fillStyles.includes('rgba(46, 36, 18, 0.94)'), 'active tab olive plate');
  assert.ok(fillStyles.includes('rgba(18, 22, 16, 0.88)'), 'inactive tab olive plate');
  assert.ok(fillStyles.includes('rgba(16, 20, 24, 0.88)'), 'unlocked row plate');
  assert.ok(fillStyles.includes('rgba(10, 12, 16, 0.82)'), 'locked row plate');
  assert.ok(fillStyles.includes('rgba(11, 14, 19, 0.94)'), 'detail inspector panel');
  assert.ok(
    strokes.some((stroke) => stroke.style === '#e5b352' && stroke.lineWidth === 2),
    'selected/active gold 2px stroke',
  );
  assert.ok(
    strokes.some((stroke) => stroke.style === 'rgba(182, 162, 118, 0.52)'),
    'inactive subtle tab border',
  );
  assert.equal(paintRoP5Collection(null, frame, PLAN, null), 0, 'null ctx paints nothing');
  assert.equal(paintRoP5Collection(ctx, null, PLAN, null), 0, 'null frame paints nothing');
});

test('wave3-collection: locked selection paints no detail inspector copy', () => {
  const { ctx, fills, texts } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    title: '컬렉션',
    collectionView: {
      selected: 0,
      state: {
        activeCategory: 0,
        items: [[{
          title: '잠긴 인물 설명', unlocked: false, description: '잠긴 인물 설명',
        }]],
      },
    },
    buttons: sampleButtons(),
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, null);
  assert.ok(painted > 0);
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('잠김'), 'locked row still labelled');
  assert.ok(!paintedTexts.some((text) => text.includes('잠긴 인물')), 'locked detail never leaks');
  assert.ok(
    !fills.some((fill) => fill.style === 'rgba(11, 14, 19, 0.94)'),
    'no detail panel for a locked selection',
  );
  assertNoWireframes(fills, texts);
});

test('wave3-collection: live assets paint no opaque base, Form12 17:23 behind subform, sprite portrait detail', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, fills, texts, draws, clipCount } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    title: '컬렉션',
    collectionView: { selected: 1 },
    buttons: sampleButtons(),
    spriteOps: [
      spr(17, 23, -159, -79),
      spr(17, 15, -60, 0),
      spr(17, 13, 0, 0),
      spr(17, 21, 0, 0),
    ],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'background + subform + chrome + texts painted');
  assert.ok(
    !fills.some((fill) => fill.style === '#0a0d12'),
    'no opaque #0a0d12 base paints over the native collection forms',
  );
  assert.ok(spriteDrawIndex(draws, 17, -159, -79) >= 0, 'Form12 17:23 drawn at (-159,-79)');
  assert.equal(spriteDrawIndex(draws, 17, -60, 0), -1, 'stray supplied 17:15 at (-60,0) never paints');
  assert.ok(spriteDrawIndex(draws, 17, 160, 0) >= 0, 'subform rail 17:15 drawn at (160,0)');
  assert.equal(countSeenData(seen, 17, 15), 1, '17:15 rail emitted exactly once');
  assert.ok(!seenData(seen, 17).includes(13), 'hidden #New 17:13 never leaks');
  assert.ok(!seenData(seen, 17).includes(21), 'hidden #New 17:21 never leaks');
  assert.ok(!seenData(seen, 17).includes(0), 'Form15 detail frame 17:0 never auto-paints');
  assert.ok(seenData(seen, 263).includes(0), '263:0 close ornament painted at top-right');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > spriteDrawIndex(draws, 17, 160, 0),
    'Form58 close X paints after the subform rail',
  );
  assert.ok(!seenData(seen, 33).includes(0), '1-card dossier never paints the 33:0 in-game portrait');
  assert.ok(clipCount() >= 1, 'dossier frame clipped inside its box');
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('양태일'), 'strip name painted');
  assert.ok(!paintedTexts.includes('양태일은 회색도시 형사다'), '1-card dossier paints profile rows, not note paragraphs');
  assert.ok(paintedTexts.includes('성별'), 'profile row label painted');
  assert.ok(paintedTexts.includes('직업'), 'profile row label painted');
  assertNoWireframes(fills, texts);
});

test('wave3-collection: live imgSet detail unwraps {w,h,drawable} without passing the wrapper to drawImage', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, fills, texts, draws } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: 1, detailOpen: true },
    buttons: sampleButtons({
      selected: { artwork: { sheet: 'SET_44', imgSet: 44, imgNo: 2 } },
    }),
    spriteOps: [spr(17, 23, -159, -79), spr(17, 0, 0, 0)],
  };
  let painted = 0;
  assert.doesNotThrow(() => {
    painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  });
  assert.ok(painted > 0);
  assert.ok(
    seen.filter((entry) => entry.type === 'imageAt')
      .some((entry) => entry.setNo === 44 && entry.imgNo === 2),
    'detail image fetched from the imgSet',
  );
  assert.ok(
    draws.some((args) => args[0] === assets.drawable),
    'unwrapped drawable reaches drawImage',
  );
  assert.ok(
    draws.every((args) => args[0] !== assets.wrapper),
    'the {w,h,drawable} wrapper never reaches drawImage',
  );
  assert.ok(seenData(seen, 263).includes(0), '263:0 supplement still painted');
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('양태일'), 'detail title with image art');
  assert.ok(paintedTexts.includes('양태일은 회색도시 형사다'), 'detail description with image art');
  assertNoWireframes(fills, texts);
});

test('wave4-collection: Form58 chrome emits 19:0 once, hidden #New never leaks, close X paints after 17:15', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const formOfCalls = [];
  const hiddenTree = {
    children: [
      {
        kind: 1,
        idWord: 0x8000,
        x: 0,
        y: 0,
        children: [
          { kind: 3, idWord: 0, x: 0, y: 0, tail: { spriteSetId: 17, spriteIndex: 13 } },
          { kind: 3, idWord: 0, x: 0, y: 0, tail: { spriteSetId: 17, spriteIndex: 21 } },
        ],
      },
      { kind: 3, idWord: 0, x: 10, y: 10, tail: { spriteSetId: 17, spriteIndex: 15 } },
    ],
  };
  assets.formOf = (id) => {
    formOfCalls.push(id);
    return hiddenTree;
  };
  const { ctx, draws } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      selected: -1,
      state: {
        activeCategory: 0,
        items: {
          0: [
            { title: '양태일', unlocked: true, unread: true },
            { title: '박윤서', unlocked: true, unread: true },
          ],
        },
      },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79), spr(19, 0, 0, 0), spr(263, 0, 851, 0)],
    form58: hiddenTree,
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'native collection painted');
  assert.equal(countSeenData(seen, 19, 0), 1, '19:0 crest emitted exactly once');
  assert.equal(countSeenData(seen, 19, 3), 1, '19:3 title emitted exactly once');
  assert.equal(countSeenData(seen, 21, 0), 1, '21:0 header bar emitted exactly once');
  assert.equal(countSeenData(seen, 263, 0), 1, '263:0 close X deduplicated to one paint');
  assert.deepEqual(formOfCalls, [], 'raw assets.formOf trees are never dumped at (0,0)');
  assert.ok(!seenData(seen, 17).includes(13), 'hidden #New 17:13 never leaks');
  assert.ok(!seenData(seen, 17).includes(21), 'hidden #New 17:21 never leaks');
  const seq = seenDataSeq(seen);
  assert.ok(seq.indexOf('263:0') > seq.indexOf('17:15'), 'close X sprite painted after 17:15 rail');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > spriteDrawIndex(draws, 17, 160, 0),
    'close X draw lands after the character rail draw',
  );
  assert.ok(spriteDrawIndex(draws, 263, 851, 0) >= 0, 'close X drawn at (851,0)');
  assert.ok(
    spriteDrawIndex(draws, 21, 0, 0) > spriteDrawIndex(draws, 17, 160, 0),
    'Form58 header bar paints on top of the Form56 subform',
  );
  assert.equal(countSeenData(seen, 19, 16), 1, 'active tab 19:16 emitted once (op anchor x=0, parts carry dx=-10)');
  assert.equal(countSeenData(seen, 19, 15), 0, 'wrong active tab 19:15 never paints');
  assert.ok(spriteDrawIndex(draws, 19, 0, 248) >= 0, 'active tab drawn at (0,248)');
  assert.ok(spriteDrawIndex(draws, 19, 0, 344) >= 0, 'inactive tab 19:19 drawn at (0,344)');
  assert.equal(countSeenData(seen, 30, 1), 1, 'unread badge 30:1 for the 2 unlocked cat-0 items');
  assert.ok(spriteDrawIndex(draws, 30, 0, 248) >= 0, 'unread badge sprite drawn at (0,248)');
  assert.equal(digitTextAt(draws, 266), '2', 'badge digits render the unread count at y=266');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > spriteDrawIndex(draws, 30, 0, 248),
    'close X paints after the tab unread badges',
  );
});

test('wave4-collection: Form55 intro receives real view and renders achievement at native boxes, no-info fallback', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, rects, draws } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      tab: 'intro',
      selected: -1,
      introItems: [],
      state: {
        activeCategory: 0,
        counts: { unlocked: 0, total: 550 },
        items: { 0: [] },
      },
    },
    buttons: collectionTabButtons(-1),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'intro painted with a real {viewW,viewH} view');
  const seq = seenDataSeq(seen);
  assert.ok(seq.includes('17:15'), 'intro rail 17:15 painted');
  assert.ok(seq.includes('1127:0'), 'intro plate painted');
  assert.ok(seq.indexOf('263:0') > seq.indexOf('17:15'), 'close X paints after intro rail');
  const label = texts.find((entry) => entry.text === '총 컬렉션 달성도');
  const value = texts.find((entry) => entry.text === '0% (0/550)');
  assert.ok(label, 'achievement label painted');
  assert.ok(value, 'achievement value painted');
  assert.equal(label.y, 191, 'label baseline is box y=162 + Slot0 baseline 29');
  assert.ok(Math.abs(value.y - 198.5) < 0.01, 'value baseline is middle-anchored at y=192');
  assert.equal(label.style, '#f2fa18', 'label fill is Slot 0 reg15 yellow');
  assert.equal(value.style, '#99b113', 'value fill is Slot 1 reg16 olive');
  assert.ok(label.font.includes('RoP5Yba'), 'label uses Slot 0 RoP5Yba');
  assert.ok(value.font.includes('RoP5NanumGothic'), 'value uses Slot 1 RoP5NanumGothic');
  const labelStroke = strokeTexts.find((entry) => entry.text === '총 컬렉션 달성도');
  const valueStroke = strokeTexts.find((entry) => entry.text === '0% (0/550)');
  assert.ok(labelStroke, 'label outline painted');
  assert.ok(valueStroke, 'value outline painted');
  assert.equal(labelStroke.style, '#343a10', 'label outline is reg15 dark olive');
  assert.equal(valueStroke.style, '#4f560a', 'value outline is reg16 darker olive');
  assert.equal(value.x, 862, 'value right-aligns to the 952 right edge of box [952,192,176,24]');
  assert.equal(value.x + value.text.length * 9, 952, 'value right edge is 952');
  assert.equal(label.x, 680, 'label right-aligns inside x=433 w=336 with Slot0 letter spacing');
  assert.equal(label.x + label.text.length * 9 + label.text.length - 1, 769, 'label right edge is 769');
  assert.ok(
    rects.some((rect) => rect.x === 431 && rect.y === 160 && rect.w === 340 && rect.h === 32),
    'label clip is the inflated {433,162,336,28} rect',
  );
  assert.ok(
    rects.some((rect) => rect.x === 774 && rect.y === 178 && rect.w === 180 && rect.h === 28),
    'value clip is the inflated {776,180,176,24} rect',
  );
  for (const dataIdx of [12, 19, 26, 33]) {
    assert.equal(countSeenData(seen, 19, dataIdx), 1, `intro tab 19:${dataIdx} inactive emitted once`);
  }
  assert.equal(countSeenData(seen, 19, 15), 0, 'no active tab paints on the intro form');
  assert.equal(countSeenData(seen, 19, 16), 0, 'no active tab paints on the intro form');
  assert.ok(spriteDrawIndex(draws, 19, 0, 248) >= 0, 'inactive intro tab drawn at (0,248)');
  const noInfo = texts.find((entry) => entry.text === '현재 목표와 관련된 정보가 없습니다.');
  assert.ok(noInfo, 'empty intro paints the no-target-goal message');
  assert.equal(noInfo.style, '#7a6f69', 'no-info fill is the native muted brown');
  assert.ok(noInfo.font.includes('RoP5NanumGothic'), 'no-info uses Slot 1');
  assert.ok(
    Math.abs(noInfo.x + (noInfo.text.length * 9) / 2 - 646) < 1,
    'no-info text is centred at x=646',
  );
  assert.ok(Math.abs(noInfo.y - 474.5) < 0.01, 'no-info baseline is middle-anchored at y=468');
  const noInfoStroke = strokeTexts.find((entry) => entry.text === '현재 목표와 관련된 정보가 없습니다.');
  assert.ok(noInfoStroke, 'no-info outline painted');
  assert.equal(noInfoStroke.style, '#262121', 'no-info outline is the native dark brown');
  assert.ok(
    rects.some((rect) => rect.x === 341 && rect.y === 454 && rect.w === 611 && rect.h === 28),
    'no-info clip is the inflated {343,456,607,24} rect',
  );
  assert.ok(spriteDrawIndex(draws, 21, 0, 0) > spriteDrawIndex(draws, 17, 790, 0),
    'Form58 chrome paints after the Form55 intro rail');
});

test('wave4-collection: locked Form56 character masks bio, no top arrow at start 0, divider at (555,159)', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, draws } = recordingCtx();
  const items = [
    {
      title: 'SECRETNAME',
      unlocked: false,
      job: 'SECRETJOB',
      gender: 'SECRETGEN',
      description: 'SECRETDESC',
      notes: [{ title: 'SECRETNOTE', description: 'SECRETNOTEBODY', unlocked: false }],
    },
    { title: '양태일', unlocked: true, description: '형사 설명' },
    { title: '박윤서', unlocked: true, description: '사진가 설명' },
  ];
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: 0, state: { activeCategory: 0, items: { 0: items } } },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'character pane painted');
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('???'), 'locked character paints ???');
  const joined = paintedTexts.join('\n');
  for (const secret of ['SECRETNAME', 'SECRETJOB', 'SECRETGEN', 'SECRETDESC', 'SECRETNOTE', 'SECRETNOTEBODY']) {
    assert.ok(!joined.includes(secret), `locked bio leak: ${secret}`);
  }
  const railIdx = spriteDrawIndex(draws, 17, 160, 0);
  const slotIdx = imageDrawIndex(draws, assets.drawable, 212, 161);
  assert.ok(railIdx >= 0 && slotIdx > railIdx, 'slot paints after the rail');
  assert.equal(spriteDrawIndex(draws, 21, 238, 151), -1, 'no UP arrow when the strip starts at 0');
  assert.equal(spriteDrawIndex(draws, 21, 238, 529), -1, 'no DOWN arrow when no characters remain below');
  assert.equal(spriteDrawIndex(draws, 21, 238, 532), -1, 'old +3-shifted DOWN arrow position (238,532) is gone at cut 0');
  assert.equal(countSeenData(seen, 1128, 2), 1, '1128:2 divider emitted once');
  assert.ok(spriteDrawIndex(draws, 1128, 555, 159) >= 0, 'divider drawn at (555,159)');
  assert.equal(countSeenData(seen, 264, 0), 1, 'settled bust background 264:0 emitted once at (560,0)');
  assert.ok(spriteDrawIndex(draws, 264, 560, 0) >= 0, 'settled bust background 264:0 drawn at (560,0)');
  assert.equal(countSeenData(seen, 264, 3), 1, 'settled nameplate 264:3 emitted once');
  assert.ok(spriteDrawIndex(draws, 264, 835, 171) >= 0, 'settled nameplate 264:3 drawn at (835,171)');
  assert.equal(countSeenData(seen, 264, 1), 0, 'appear bust background 264:1 never paints settled');
  assert.equal(countSeenData(seen, 264, 4), 0, 'appear nameplate 264:4 never paints settled');
  assert.equal(countSeenData(seen, 1128, 8), 1, 'dossier toggle 1128:8 emitted once');
  assert.ok(spriteDrawIndex(draws, 1128, 878, 556) >= 0, 'toggle drawn at (878,556)');
  assert.equal(countSeenData(seen, 1128, 5), 0, 'old dossier toggle 1128:5 never paints in 1-card mode');
  assert.ok(spriteDrawIndex(draws, 17, 827, 609) >= 0, 'counter slash drawn at (827,609)');
  assert.equal(digitTextAt(draws, 616), '0001', '1-card counter renders unlocked/total notes 00/01 at y=616');
  assert.equal(spriteDrawIndex(draws, 17, 119, 144), -1, 'Form15 detail frame never auto-paints over Form56');
  assert.equal(countSeenData(seen, 17, 0), 0, 'Form15 detail sprite 17:0 never paints');
  assert.ok(imageDrawIndex(draws, assets.drawable, 188, 287) >= 0, 'first strip pip at (188,287)');
  assert.equal(imageDrawIndex(draws, assets.drawable, 188, 209), -1, 'old pip position (188,209) is gone');
  const unselected = texts.find((entry) => entry.text === '양태일' && entry.x > 200 && entry.x < 340);
  assert.ok(unselected, 'unselected strip name painted');
  assert.equal(unselected.style, '#f1f403', 'unselected strip name fill');
  const unselectedStroke = strokeTexts.find((entry) => entry.text === '양태일'
    && entry.x > 200 && entry.x < 340);
  assert.ok(unselectedStroke, 'unselected strip name outline painted');
  assert.equal(unselectedStroke.style, '#5c5f0c', 'unselected strip name outline');
});

test('wave4b-collection: Form56 1-card paints profile rows clear of the divider, no dossier name text', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, rects, draws } = recordingCtx();
  const items = [{
    title: '홍길동이름',
    unlocked: true,
    gender: '남',
    age: 27,
    birthday: '12월 12일',
    heightCm: 182,
    weightKg: 76,
    bloodType: 'A',
    job: '형사직업',
    description: '형사 설명 본문',
  }];
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: 0, state: { activeCategory: 0, items: { 0: items } } },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'dossier pane painted');
  assert.ok(spriteDrawIndex(draws, 1128, 555, 159) >= 0, '1128:2 divider drawn at (555,159)');
  assert.ok(spriteDrawIndex(draws, 264, 835, 171) >= 0, 'vertical watermark sprite at (835,171)');
  assert.ok(
    !texts.some((entry) => entry.text === '홍길동이름' && entry.x >= 835),
    'no dossier name text over the watermark sprite',
  );
  assert.ok(!texts.some((entry) => entry.text === '형사 설명 본문'), 'note paragraph never paints in 1-card mode');
  for (const label of ['성별', '연령', '생일', '신장', '체중', '혈액형', '직업']) {
    assert.ok(texts.some((entry) => entry.text === label), `profile label ${label} painted`);
  }
  const genderLabel = texts.find((entry) => entry.text === '성별');
  assert.ok(
    Math.abs(genderLabel.x + genderLabel.text.length * 9 + genderLabel.text.length - 1 - 556) < 2,
    'profile labels right-align to the 556 divider edge',
  );
  assert.ok(rects.some((rect) => rect.x === 382 && rect.y === 201 && rect.w === 176 && rect.h === 32),
    'first profile label clip is the inflated {384,203,172,28} rect');
  const job = texts.find((entry) => entry.text === '형사직업' && entry.x === 587);
  assert.ok(job, 'profile job value paints at x=587');
  assert.equal(job.style, '#f4f7a2', 'profile value fill');
  const jobStroke = strokeTexts.find((entry) => entry.text === '형사직업');
  assert.ok(jobStroke, 'profile value outline painted');
  assert.equal(jobStroke.style, '#373906', 'profile value outline');
  assert.ok(texts.some((entry) => entry.text === '27' && entry.x === 587), 'age value paints');
  assert.ok(texts.some((entry) => entry.text === '182cm' && entry.x === 587), 'height value paints');
  assert.ok(texts.some((entry) => entry.text === '76kg' && entry.x === 587), 'weight value paints');
});

test('wave4b-collection: Form56 2-card mode places cards, body text, pips and arrows natively', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, draws } = recordingCtx();
  const items = [
    { title: '첫째인물', unlocked: true, description: '첫째 설명' },
    { title: '둘째인물', unlocked: true, description: '둘째 설명' },
    { title: '셋째인물', unlocked: true, description: '셋째 설명' },
  ];
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      selected: 0, dossierMode: 0, state: { activeCategory: 0, items: { 0: items } },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, '2-card pane painted');
  const card1Idx = spriteDrawIndex(draws, 1128, 376, 134);
  const card2Idx = spriteDrawIndex(draws, 1128, 376, 357);
  assert.ok(card1Idx >= 0, 'card 1 1128:0 drawn at (376,134)');
  assert.ok(card2Idx > card1Idx, 'card 2 1128:0 drawn at (376,357) after card 1');
  assert.equal(countSeenData(seen, 1128, 0), 2, 'both cards emit 1128:0');
  assert.equal(countSeenData(seen, 1128, 1), 0, 'shrunken animation card 1128:1 never paints');
  assert.equal(spriteDrawIndex(draws, 1128, 362, 64), -1, 'old card 1 position (362,64) is gone');
  assert.equal(spriteDrawIndex(draws, 1128, 362, 324), -1, 'old card 2 position (362,324) is gone');
  const firstBody = texts.find((entry) => entry.text === '첫째 설명' && entry.x === 402);
  const secondBody = texts.find((entry) => entry.text === '둘째 설명' && entry.x === 402);
  assert.ok(firstBody, 'first card body paints in Slot 0 at x=402');
  assert.ok(secondBody, 'second card body paints in Slot 0 at x=402');
  assert.ok(secondBody.y > firstBody.y + 200, 'second card body sits in the y=357 card band');
  assert.equal(firstBody.style, '#adab92', 'card body fill is the native dossier olive');
  assert.ok(firstBody.font.includes('RoP5Yba'), 'card body uses Slot 0 RoP5Yba');
  const bodyStroke = strokeTexts.find((entry) => entry.text === '첫째 설명');
  assert.ok(bodyStroke, 'card body outline painted');
  assert.equal(bodyStroke.style, '#3f401a', 'card body outline is the native dark olive');
  assert.ok(
    !texts.some((entry) => entry.text === '첫째인물' && entry.x === 464),
    'old white character-name card title is gone',
  );
  assert.equal(digitTextAt(draws, 325), '01', 'first card index renders 01 at y=325');
  assert.equal(digitTextAt(draws, 548), '02', 'second card index renders 02 at y=548');
  assert.equal(imageDrawIndex(draws, assets.drawable, 384, 118), -1, 'no unread badge without unread items');
  const pipIdx = imageDrawIndex(draws, assets.drawable, 340, 243);
  assert.ok(pipIdx >= 0, 'file pips paint at x=340 y=243');
  assert.ok(imageDrawIndex(draws, assets.drawable, 340, 265) >= 0, 'second file pip steps 22px to y=265');
  assert.equal(imageDrawIndex(draws, assets.drawable, 344, 203), -1, 'old pip position (344,203) is gone');
  assert.equal(spriteDrawIndex(draws, 21, 612, 92), -1, 'no UP arrow on file page 0');
  const downIdx = spriteDrawIndex(draws, 21, 612, 554);
  assert.ok(downIdx > card2Idx, 'DOWN arrow 21:10 at (612,554) paints after both cards');
  assert.equal(spriteDrawIndex(draws, 21, 622, 582), -1, 'old DOWN arrow position is gone');
  assert.equal(countSeenData(seen, 1128, 5), 1, '2-card toggle 1128:5 emitted once');
  assert.ok(spriteDrawIndex(draws, 1128, 878, 556) >= 0, 'toggle drawn at (878,556)');
  assert.equal(countSeenData(seen, 1128, 6), 0, 'alpha toggle cut 1128:6 never paints');
  assert.equal(countSeenData(seen, 1128, 8), 0, '1-card toggle 1128:8 never paints in 2-card mode');
  assert.equal(countSeenData(seen, 1128, 2), 0, '1-card divider never paints in 2-card mode');
  assert.equal(countSeenData(seen, 17, 32), 1, 'card slash 17:32 painted exactly once');
  assert.ok(spriteDrawIndex(draws, 17, 827, 609) >= 0, 'card slash drawn at (827,609)');
  assert.equal(digitTextAt(draws, 616), '0103', '2-card counter renders 01/03 at y=616');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > card2Idx,
    'Form58 close X paints after the 2-card pane',
  );
});

test('wave4-collection: Form57 derives grouped folders, renders counters, paints arrow pairs, no banner', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, draws } = recordingCtx();
  const items = [];
  for (let i = 0; i < 60; i += 1) {
    items.push({
      title: `사건${i}`, tag: '메인스트림', unlocked: i < 10, unread: i === 0,
    });
  }
  for (let i = 0; i < 44; i += 1) {
    items.push({ title: `후속사건${i}`, tag: '위기의 남자', unlocked: true });
  }
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: -1, state: { activeCategory: 1, items: { 1: items } } },
    buttons: collectionTabButtons(1),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'other pane painted');
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('메인스트림'), 'first derived folder name painted');
  assert.ok(paintedTexts.includes('위기의 남자'), 'second derived folder name painted');
  const selectedFolder = texts.find((entry) => entry.text === '메인스트림' && entry.style === '#ffe700');
  assert.ok(selectedFolder, 'selected folder title uses the native yellow fill');
  const selectedStroke = strokeTexts.find((entry) => entry.text === '메인스트림' && entry.style === '#b97000');
  assert.ok(selectedStroke, 'selected folder outline painted');
  const unselectedFolder = texts.find((entry) => entry.text === '위기의 남자' && entry.style === '#b2b810');
  assert.ok(unselectedFolder, 'unselected folder title uses the native olive fill');
  const unselectedStroke = strokeTexts.find((entry) => entry.text === '위기의 남자' && entry.style === '#321e00');
  assert.ok(unselectedStroke, 'unselected folder outline painted');
  assert.ok(
    !texts.some((entry) => entry.text === '메인스트림' && entry.x >= 662),
    'fabricated banner title never paints',
  );
  assert.equal(countSeenData(seen, 17, 18), 0, 'fabricated 17:18 banner header never paints');
  assert.equal(digitTextAt(draws, 282), '1060', 'folder 0 digits are 10/60, not 00/00');
  assert.equal(digitTextAt(draws, 401), '4444', 'folder 1 digits are 44/44');
  assert.equal(digitTextAt(draws, 520), '', 'no ghost third folder digits');
  assert.equal(digitTextAt(draws, 283), '', 'no stray folder digit row at old y=283');
  assert.equal(digitTextAt(draws, 616, 900), '60', 'folder total renders full 60 at the native y=616 position');
  assert.equal(digitTextAt(draws, 616), '1060', 'folder counter renders 10/60 at y=616');
  assert.ok(spriteDrawIndex(draws, 17, 897, 609) >= 0, 'list counter slash drawn at (897,609)');
  assert.equal(countSeenData(seen, 17, 32), 1, 'list counter slash 17:32 emitted once');
  assert.equal(countSeenData(seen, 21, 6), 0, 'no UP arrows at scroll start 0 (folder strip + list)');
  assert.equal(countSeenData(seen, 21, 10), 2, 'two yellow DOWN arrows (folder strip + list)');
  const folderSlotIdx = imageDrawIndex(draws, assets.drawable, 216, 178);
  const folderPipIdx = imageDrawIndex(draws, assets.drawable, 165, 210);
  assert.ok(folderPipIdx >= 0 && folderPipIdx < folderSlotIdx, 'folder pips paint before folder icons');
  const folderDownIdx = spriteDrawIndex(draws, 21, 238, 529);
  assert.ok(folderDownIdx > folderSlotIdx && folderSlotIdx >= 0, 'folder DOWN arrow paints after folder slots');
  assert.ok(imageDrawIndex(draws, assets.drawable, 238, 181) >= 0, 'folder unread badge at (238,181)');
  const rowIdx = imageDrawIndex(draws, assets.drawable, 455, 186);
  const listDownIdx = spriteDrawIndex(draws, 21, 622, 529);
  const listFrameIdx = spriteDrawIndex(draws, 1130, 340, 146);
  assert.ok(rowIdx >= 0, 'first row icon 18:13 paints at (455,186)');
  assert.equal(imageDrawIndex(draws, assets.drawable, 470, 192), -1, 'old row icon position is gone');
  assert.ok(listDownIdx > -1 && listDownIdx < rowIdx, 'list DOWN arrow paints before list rows');
  assert.ok(listDownIdx > listFrameIdx && listFrameIdx >= 0, 'list DOWN arrow paints after the 1130 frame');
  assert.equal(spriteDrawIndex(draws, 21, 238, 532), -1, 'old +3-shifted folder DOWN arrow position (238,532) is gone at cut 0');
  assert.equal(spriteDrawIndex(draws, 21, 622, 532), -1, 'old +3-shifted list DOWN arrow position (622,532) is gone at cut 0');
  assert.equal(digitTextAt(draws, 180), '01', 'first row index renders 01 at y=180');
  const rowTitle = texts.find((entry) => entry.text === '사건0' && entry.x === 510);
  assert.ok(rowTitle, 'unlocked row title paints in Slot 0 at x=510');
  assert.equal(rowTitle.style, '#c78716', 'unlocked row title fill');
  const rowStroke = strokeTexts.find((entry) => entry.text === '사건0');
  assert.ok(rowStroke, 'unlocked row outline painted');
  assert.equal(rowStroke.style, '#361c0b', 'unlocked row title outline');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > listFrameIdx,
    'Form58 close X paints after the Form57 list frame',
  );
  const scrolledSeen = [];
  const scrolled = recordingCtx();
  const scrolledFrame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      selected: -1,
      folderStart: 1,
      page: 1,
      state: { activeCategory: 1, items: { 1: items } },
    },
    buttons: collectionTabButtons(1),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(scrolled.ctx, scrolledFrame, PLAN, recordingAssets(scrolledSeen));
  assert.equal(countSeenData(scrolledSeen, 21, 6), 2, 'UP arrows paint when scrolled (folder strip + list)');
  assert.ok(spriteDrawIndex(scrolled.draws, 21, 238, 151) >= 0, 'folder UP arrow at (238,151) when scrolled');
  assert.ok(spriteDrawIndex(scrolled.draws, 21, 622, 154) >= 0, 'list UP arrow at (622,154) when scrolled');
});

test('wave3b-collection: standalone Form58 common paints only the common rail chrome', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, fills, draws } = recordingCtx();
  const items = Array.from({ length: 12 }, (_, i) => ({ title: `인물${i}`, unlocked: true, unread: true }));
  const frame = {
    screen: 'collection',
    formId: 58,
    collectionView: {
      tab: 'common', selected: -1, state: { activeCategory: 0, items: { 0: items } },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  const painted = paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'standalone common chrome painted');
  assert.equal(countSeenData(seen, 21, 0), 1, '21:0 header bar emitted once');
  assert.equal(countSeenData(seen, 19, 0), 1, '19:0 crest emitted once');
  assert.equal(countSeenData(seen, 19, 3), 1, '19:3 title emitted once');
  for (const dataIdx of [12, 19, 26, 33]) {
    assert.equal(countSeenData(seen, 19, dataIdx), 1, `standalone tab 19:${dataIdx} inactive once`);
  }
  assert.equal(countSeenData(seen, 19, 15), 0, 'no active tab on standalone common');
  assert.equal(countSeenData(seen, 19, 16), 0, 'no active tab on standalone common');
  assert.ok(spriteDrawIndex(draws, 19, 0, 248) >= 0, 'inactive standalone tab drawn at (0,248)');
  assert.equal(countSeenData(seen, 30, 0), 1, 'badge 30:0 for 12 unread cat-0 items');
  assert.ok(spriteDrawIndex(draws, 30, 0, 248) >= 0, 'badge sprite at (0,248)');
  assert.equal(digitTextAt(draws, 266), '12', 'badge digits render 12 centred at y=266');
  assert.equal(countSeenData(seen, 17, 15), 0, 'no subform rail behind standalone common');
  assert.equal(seenData(seen, 1127).length, 0, 'no Form55 intro sprites');
  assert.equal(seenData(seen, 1128).length, 0, 'no Form56 sprites');
  assert.equal(seenData(seen, 1130).length, 0, 'no Form57 sprites');
  assert.equal(imageDrawIndex(draws, assets.drawable, 212, 161), -1, 'no character portrait');
  assert.equal(countSeenData(seen, 263, 0), 1, 'close X emitted once');
  assert.ok(
    spriteDrawIndex(draws, 263, 851, 0) > spriteDrawIndex(draws, 19, -30, 535),
    'close X paints after the last tab',
  );
  assert.ok(!fills.some((fill) => fill.style === '#0a0d12'), 'no opaque base on standalone common');
});

test('wave3b-collection: Form15 detail popup paints only when explicitly open', () => {
  const makeFrame = (extraView) => ({
    screen: 'collection',
    formId: 12,
    collectionView: {
      selected: 0,
      ...extraView,
      state: {
        activeCategory: 0,
        items: { 0: [{ title: '홍길동이름', unlocked: true, description: '형사 설명 본문' }] },
      },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  });
  const closedSeen = [];
  const closedAssets = recordingAssets(closedSeen);
  const closed = recordingCtx();
  paintRoP5Collection(closed.ctx, makeFrame({}), PLAN, closedAssets);
  assert.equal(
    spriteDrawIndex(closed.draws, 17, 119, 144), -1,
    'selected unlocked item alone never opens the Form15 frame',
  );
  assert.equal(spriteDrawIndex(closed.draws, 263, 759, 112), -1, 'no detail close X when closed');
  assert.ok(!closed.texts.some((entry) => entry.x === 450), 'no detail title column when closed');
  const openSeen = [];
  const openAssets = recordingAssets(openSeen);
  const open = recordingCtx();
  paintRoP5Collection(open.ctx, makeFrame({ detailOpen: true }), PLAN, openAssets);
  assert.ok(spriteDrawIndex(open.draws, 17, 119, 144) >= 0, 'detail frame paints at (119,144) when open');
  assert.ok(spriteDrawIndex(open.draws, 263, 759, 112) >= 0, 'detail close X paints when open');
  assert.ok(
    open.texts.some((entry) => entry.text === '홍길동이름' && entry.x === 450),
    'detail title paints at x=450 when open',
  );
});

test('wave3b-collection: strip unread badge at (252,y+10), selected name colours, arrows follow start', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, strokeTexts, draws } = recordingCtx();
  const items = Array.from({ length: 7 }, (_, i) => ({
    title: `인물${i}`, unlocked: true, unread: i === 3,
  }));
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: 3, state: { activeCategory: 0, items: { 0: items } } },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(imageDrawIndex(draws, assets.drawable, 252, 171) >= 0, 'unread badge 18:7 at (252,171)');
  assert.equal(imageDrawIndex(draws, assets.drawable, 252, 161), -1, 'old badge position (252,161) is gone');
  assert.ok(spriteDrawIndex(draws, 21, 238, 151) >= 0, 'UP arrow paints when the strip is scrolled');
  assert.ok(spriteDrawIndex(draws, 21, 238, 529) >= 0, 'DOWN arrow at (238,529) when more remain');
  const selectedName = texts.find((entry) => entry.text === '인물3');
  assert.ok(selectedName, 'selected strip name painted');
  assert.equal(selectedName.style, '#ffffff', 'selected strip name fill');
  const selectedStroke = strokeTexts.find((entry) => entry.text === '인물3');
  assert.ok(selectedStroke, 'selected strip name outline painted');
  assert.equal(selectedStroke.style, '#34a0ea', 'selected strip name outline');
});

test('wave3b-collection: 2-card mode draws selected character note bodies, badge and note indices', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, draws } = recordingCtx();
  const items = [{
    title: '첫째인물',
    unlocked: true,
    description: '인물 설명',
    notes: [
      { description: '노트본문일', unread: true, index: 14 },
      { description: '노트본문이', index: 13 },
    ],
  }];
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      selected: 0, dossierMode: 0, state: { activeCategory: 0, items: { 0: items } },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.ok(texts.some((entry) => entry.text === '노트본문일' && entry.x === 402), 'first note body at x=402');
  assert.ok(texts.some((entry) => entry.text === '노트본문이' && entry.x === 402), 'second note body at x=402');
  assert.ok(imageDrawIndex(draws, assets.drawable, 384, 118) >= 0, 'note unread badge at (384,118)');
  assert.equal(digitTextAt(draws, 325), '15', 'first card index is note index+1 (15)');
  assert.equal(digitTextAt(draws, 548), '14', 'second card index is note index+1 (14)');
  assert.equal(digitTextAt(draws, 616), '0202', 'counter renders unlocked/total notes 02/02');
});

test('wave3b-collection: locked Form57 folders and rows mask names as ??????', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts, draws } = recordingCtx();
  const items = Array.from({ length: 5 }, (_, i) => ({
    title: `SECRETROW${i}`, tag: '잠긴폴더', unlocked: false,
  }));
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: { selected: -1, state: { activeCategory: 1, items: { 1: items } } },
    buttons: collectionTabButtons(1),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(ctx, frame, PLAN, assets);
  const joined = texts.map((entry) => entry.text).join('\n');
  assert.ok(!joined.includes('SECRETROW'), 'locked row titles never leak');
  assert.ok(!joined.includes('잠긴폴더'), 'locked folder name never leaks');
  assert.ok(texts.some((entry) => entry.text === '??????' && entry.x === 510), 'locked row paints ??????');
  const lockedRow = texts.find((entry) => entry.text === '??????' && entry.x === 510);
  assert.equal(lockedRow.style, '#828282', 'locked row fill');
  assert.ok(imageDrawIndex(draws, assets.drawable, 455, 186) >= 0, 'locked row icon paints at (455,186)');
  assert.ok(
    seen.some((entry) => entry.type === 'imageAt' && entry.setNo === 18 && entry.imgNo === 1),
    'locked row icon is IMG 18:1',
  );
  assert.ok(
    seen.some((entry) => entry.type === 'imageAt' && entry.setNo === 18 && entry.imgNo === 21),
    'locked row index is IMG 18:21',
  );
  assert.equal(digitTextAt(draws, 282), '0005', 'locked folder counts render 00/05');
});

test('wave3b-collection: intro with hasTargetGoal=false paints no-info instead of goal items', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, texts } = recordingCtx();
  const frame = {
    screen: 'collection',
    formId: 12,
    collectionView: {
      tab: 'intro',
      selected: -1,
      hasTargetGoal: false,
      introItems: [{ title: '목표항목', unlocked: true }],
      state: { activeCategory: 0, counts: { unlocked: 1, total: 2 }, items: { 0: [] } },
    },
    buttons: collectionTabButtons(0),
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(ctx, frame, PLAN, assets);
  const paintedTexts = texts.map((entry) => entry.text);
  assert.ok(paintedTexts.includes('현재 목표와 관련된 정보가 없습니다.'), 'no-info message paints');
  assert.ok(!paintedTexts.includes('목표항목'), 'goal item title never paints without a target goal');
  assert.ok(
    !seen.some((entry) => entry.type === 'imageAt' && entry.setNo === 20),
    'no intro goal grid images paint',
  );
});

test('wave3b-collection: pressed Cancel swaps the close X to 263:2, badge 30:2 at 100+', () => {
  const seen = [];
  const assets = recordingAssets(seen);
  const { ctx, draws } = recordingCtx();
  const buttons = collectionTabButtons(0).map((btn, i) => (
    i === 0 ? { ...btn, unreadCount: 101 } : btn
  ));
  const frame = {
    screen: 'collection',
    formId: 58,
    pressedPanel: 'CollectionCancel',
    collectionView: {
      tab: 'common', selected: -1, state: { activeCategory: 0, items: { 0: [] } },
    },
    buttons,
    spriteOps: [spr(17, 23, -159, -79)],
  };
  paintRoP5Collection(ctx, frame, PLAN, assets);
  assert.equal(countSeenData(seen, 263, 2), 1, 'pressed Cancel emits 263:2');
  assert.equal(countSeenData(seen, 263, 0), 0, 'rest close X 263:0 never paints while held');
  assert.ok(spriteDrawIndex(draws, 263, 851, 0) >= 0, 'pressed close X drawn at (851,0)');
  assert.equal(countSeenData(seen, 30, 2), 1, 'badge 30:2 for 101 unread');
  assert.equal(digitTextAt(draws, 266), '101', 'badge digits render 101 centred at y=266');
});

function m2CollectionState() {
  const item = (idx, unlocked, extra = {}) => Object.freeze({
    id: idx, title: `항목${idx}`, unlocked, description: '설명', ...extra,
  });
  return Object.freeze({
    activeCategory: 0,
    selectedIndex: 0,
    labels: Object.freeze({}),
    items: Object.freeze({
      0: Object.freeze([item(0, true, { tag: '갑' }), item(1, false, { tag: '갑' }), item(2, true, { tag: '을' }), item(3, true, { tag: '병' })]),
      1: Object.freeze([item(0, true)]),
      2: Object.freeze([]),
      3: Object.freeze([]),
    }),
    counts: Object.freeze({
      total: 5, unlocked: 4,
      byCategory: Object.freeze({
        0: Object.freeze({ unlocked: 3, total: 4 }),
        1: Object.freeze({ unlocked: 1, total: 1 }),
        2: Object.freeze({ unlocked: 0, total: 0 }),
        3: Object.freeze({ unlocked: 0, total: 0 }),
      }),
    }),
  });
}

test('m2-p5: Form 15 wiring + detail rows page prev/next over valid entries', () => {
  assert.equal(rop5WiringForForm(15), COMMON_INFO_WIRING);
  const ev1 = COMMON_INFO_WIRING.filter((r) => r.event === 1).map((r) => r.reg);
  assert.deepEqual(ev1, [1, 25, 26, 27, 28]);
  assert.deepEqual(ROP5_COLLECTION_DETAIL_CONTROLS[25], { x: 0, y: 100, w: 100, h: 540 });
  assert.deepEqual(ROP5_COLLECTION_DETAIL_CONTROLS[26], { x: 860, y: 100, w: 100, h: 540 });
  assert.deepEqual(ROP5_COLLECTION_DETAIL_CONTROLS[27], { x: 830, y: 0, w: 130, h: 130 });

  const view = createRoP5CollectionView(m2CollectionState(), { tab: 'detail', selected: 0, pageSize: 2 });
  const rows = roP5CollectionViewRows(view, 960, 640);
  const prev = rows.find((r) => r.kind === 'detail-prev');
  const next = rows.find((r) => r.kind === 'detail-next');
  assert.ok(prev && next, 'detail tab carries Form 15 page rows');
  assert.equal(prev.panel, 'pnlLeftPageBtn');
  assert.equal(next.panel, 'pnlRightPageBtn');
  assert.deepEqual(prev.rect, { x: 0, y: 100, w: 100, h: 540 });
  assert.deepEqual(next.rect, { x: 860, y: 100, w: 100, h: 540 });

  const stepped = roP5CollectionActivate(view, next);
  assert.equal(stepped.view.selected, 2, 'next skips the locked entry (valid-index step)');
  assert.ok(stepped.fx.some((e) => e.type === 'sound' && e.id === 34), '__SetPageScrollDir sound 34');
  assert.ok(stepped.fx.some((e) => e.type === 'collection-detail-page' && e.index === 2));
  const back = roP5CollectionActivate(stepped.view, prev);
  assert.equal(back.view.selected, 0);
  const wrapped = roP5CollectionActivate(stepped.view, next);
  assert.equal(wrapped.view.selected, 3);
  const wrappedBack = roP5CollectionActivate(wrapped.view, next);
  assert.equal(wrappedBack.view.selected, 0, 'next wraps to the first valid entry');
});

test('m2-p5: Form 58 common press drives tabs/scrolls/profile/cancel', () => {
  assert.equal(rop5WiringForForm(58), COLLECTION_COMMON_WIRING);
  const ev1Regs = COLLECTION_COMMON_WIRING.filter((r) => r.event === 1).map((r) => r.reg);
  assert.deepEqual(ev1Regs, [50, 51, 52, 53, 54, 56, 57, 58, 59, 60, 61, 62, 63, 65, 66, 67, 68, 69, 71, 72, 73, 74]);

  const view = createRoP5CollectionView(m2CollectionState(), { tab: 'character', pageSize: 2 });
  const inert = rop5CollectionCommonPress(view, 51, 1);
  assert.equal(inert.view, view, 'touch type 1 only swaps sprites natively');
  assert.deepEqual(inert.fx, []);

  const tabbed = rop5CollectionCommonPress(view, 52);
  assert.equal(tabbed.view.tab, 'case');
  assert.ok(tabbed.fx.some((e) => e.type === 'sound' && e.id === 24));

  const pageDown = rop5CollectionCommonPress(view, 68);
  assert.equal(pageDown.view.page, 1, 'file scroll down steps the page');
  const pageFloor = rop5CollectionCommonPress(pageDown.view, 68);
  assert.ok(pageFloor.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-page-max'));

  const folder = rop5CollectionCommonPress(view, 66);
  assert.equal(folder.view, view, 'folder window cannot scroll past the last page (3 folders, window 3)');
  assert.ok(folder.fx.some((e) => e.type === 'refusal' && e.reason === 'rop5-collection-folder-max'));

  const profile = rop5CollectionCommonPress(view, 69);
  assert.equal(profile.view.dossierMode, 0, 'ProfileBtn toggles dossier mode');
  assert.ok(profile.fx.some((e) => e.type === 'sound' && e.id === 28));

  const closed = rop5CollectionCommonPress(view, 50);
  assert.ok(closed.fx.some((e) => e.type === 'close'));
  assert.ok(closed.fx.some((e) => e.type === 'sound' && e.id === 18));
});
