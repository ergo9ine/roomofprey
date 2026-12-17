// Wave 2 Job 3 (`w2-route-paint`): native Form 43 (`1_42.bin`) RouteMap
// painter and branching node timeline — hydrated native sprites for every
// 1_42 button (social dock, resource bar, perimeter rails included),
// SET_463 emblems on the main spine / sub branch, and zero `#162236`
// wireframe cards or fake 50px header bars. Wave 2 polish adds the SET_72
// panoramic BG + SET_512 chapter numeral paint order and the native
// HScrollBar thumb (1407:0 art via drawImage when scrollAlpha > 0, else
// silent skip — never a synthetic vector thumb).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_FORM43_HYDRATION,
  ROP5_ROUTE_REQUIRED_SETS,
  paintRoP5RouteMap,
} from '../../../src/packs/rop5/render/route-paint.js';
import {
  ROP5_COLLECTION_CATEGORY,
  SUBCHAPTER_KIND_SUB,
  adjustRoP5RouteControls,
  buildRoP5CollectionState,
  buildRoP5ExtraState,
  buildRouteNodes,
  readRoP5CollectionItem,
  rop5RouteLayout,
  rop5RouteScrollMetrics,
  routeNodeRows,
} from '../../../src/packs/rop5/ui/screens.js';

const PLAN = Object.freeze({ viewW: 960, viewH: 640 });
const TWELVE_BUTTONS = Object.freeze([
  'InvitationBtn', 'FriendBtn', 'GiftBoxBtn',
  'FilmBuyBtn', 'TokenBuyBtn', 'CashBuyBtn', 'CPI_Icon',
  'ExtraBtn', 'ShopBtn', 'ReflashBtn', 'OptionBtn', 'CollectionBtn',
]);
// Offline-hidden in native Form 43: hydrated, but the painter does not
// emit them unless frame.showCpiIcon / frame.showReflashBtn (or a press).
const OFFLINE_HIDDEN_BUTTONS = Object.freeze(['CPI_Icon', 'ReflashBtn']);

function recordingCtx() {
  const fills = [];
  const texts = [];
  const segments = [];
  const draws = [];
  const scales = [];
  const translates = [];
  const rects = [];
  let current = null;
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
    translate(x, y) {
      translates.push([x, y]);
    },
    scale(x, y) {
      scales.push([x, y]);
    },
    rotate: noop,
    setTransform: noop,
    beginPath: noop,
    rect(x, y, w, h) {
      rects.push([x, y, w, h]);
    },
    clip: noop,
    moveTo(x, y) {
      current = { x, y };
    },
    lineTo(x, y) {
      if (current) {
        segments.push({
          x1: current.x, y1: current.y, x2: x, y2: y,
          style: this.strokeStyle, lineWidth: this.lineWidth,
        });
      }
      current = { x, y };
    },
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle });
    },
    strokeRect: noop,
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push(args);
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return { ctx, fills, texts, segments, draws, scales, translates, rects };
}

/** Fake scene assets: records every (setNo, dataIdx) the scene painter resolves. */
function recordingAssets(seen) {
  return {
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
    imageAt: () => null,
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function firstDataIndex(seen, setNo, dataIdx) {
  return seen.findIndex((entry) => entry.type === 'data' && entry.setNo === setNo && entry.dataIdx === dataIdx);
}

function allDataIndices(seen, setNo, dataIdx) {
  return seen.flatMap((entry, i) => (
    entry.type === 'data' && entry.setNo === setNo && entry.dataIdx === dataIdx ? [i] : []
  ));
}

const spr = (setNo, dataIdx, x = 0, y = 0, panel = null) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  ...(panel ? { panel, role: 'form-card' } : {}),
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

function assertNoWireframes(fills) {
  for (const fill of fills) {
    assert.notEqual(fill.style, '#162236', 'no #162236 wireframe card fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
}

/** Synthetic buildRouteNodes-shaped model: 9 mains (incl. kind-3) + 1 sub. */
function fakeRoute(withParts = false) {
  const mains = Array.from({ length: 8 }, (_, i) => ({
    kind: 1, row: i, index: i, chapter: i,
    parent: i === 0 ? null : i - 1, state: 0, playable: true,
    completion: 80 + i, numeral: `제 ${i + 1}막`, title: `메인 에피소드 ${i + 1}`,
    layout: { x: i * 314, y: 0 },
  }));
  mains.push({
    kind: 3, row: 8, index: 20, chapter: 20,
    parent: 7, state: 0, playable: true,
    completion: 12, numeral: '제 21막', title: '퀴즈 에피소드',
    layout: { x: 8 * 314, y: 0 },
  });
  const sub = {
    kind: SUBCHAPTER_KIND_SUB, row: 9, index: 10, chapter: 1,
    parent: 1, state: 0, playable: true,
    completion: 55, numeral: '외전 1막', title: '숨겨진 이야기',
    layout: { x: 314, y: 146 },
  };
  const parts = [0, 1, 2, 3].map((partIdx) => ({
    kind: 0, row: 100 + partIdx, index: 100 + partIdx, chapter: partIdx,
    parent: null, state: 0, playable: false,
    completion: 0, numeral: `${partIdx + 1}부`, title: `${partIdx + 1}부`, partIdx,
    layout: { x: partIdx * 314, y: 0 },
  }));
  return {
    nodes: withParts ? [...mains, ...parts] : [...mains],
    vector: [mains[0], mains[1], sub, ...mains.slice(2)],
  };
}

const paintCenterY = (row) => row.paintRect.y + row.paintRect.h / 2;

test('wave2-route: FORM43 hydration covers all 12 native buttons + chrome', () => {
  const pairs = ROP5_FORM43_HYDRATION.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
  const chrome = [
    ['470:0', 'form-background'], ['460:37', 'form-shelf'], ['460:0', 'form-rail'],
    ['460:30', 'form-banner'], ['895:0', 'form-resource-plus'],
  ];
  for (const [pair, role] of chrome) {
    assert.ok(pairs.includes(pair), `missing chrome ${pair}`);
    const entry = ROP5_FORM43_HYDRATION.sprites.find((s) => `${s.set}:${s.data}` === pair);
    assert.equal(entry.role, role, `${pair} role`);
  }
  assert.ok(!pairs.includes('1047:0'), 'hidden-at-rest 1047:0 omitted from hydration sprites');
  for (const panel of TWELVE_BUTTONS) {
    assert.ok(ROP5_FORM43_HYDRATION.panels.includes(panel), `panels include ${panel}`);
    const entry = ROP5_FORM43_HYDRATION.sprites.find((s) => s.panel === panel);
    assert.ok(entry, `sprite face for ${panel}`);
    assert.equal(entry.role, 'form-card', `${panel} role`);
  }
  // CPI_Icon / ReflashBtn stay hydrated (the tree collects them) but are
  // offline-hidden: paintRoP5RouteMap must not emit them by default.
  for (const panel of OFFLINE_HIDDEN_BUTTONS) {
    assert.ok(
      ROP5_FORM43_HYDRATION.panels.includes(panel),
      `${panel} panel known while offline-hidden in the painter`,
    );
  }
  const buttonPairs = [
    '896:0', '896:4', '896:8', '892:0', '893:0', '894:0', '1167:0',
    '460:7', '460:26', '460:3', '460:40', '460:45',
  ];
  for (const pair of buttonPairs) assert.ok(pairs.includes(pair), `missing button sprite ${pair}`);
  assert.deepEqual([...ROP5_FORM43_HYDRATION.hideSets], [30]);
  assert.ok(ROP5_ROUTE_REQUIRED_SETS.includes(72), 'SET_72 panoramic BG warmed');
  assert.ok(ROP5_ROUTE_REQUIRED_SETS.includes(512), 'SET_512 chapter numeral warmed');
  assert.deepEqual(
    [...ROP5_ROUTE_REQUIRED_SETS],
    [72, 512, 470, 460, 461, 462, 463, 892, 893, 894, 895, 896, 1047, 1167, 471, 545, 891],
  );
  assert.ok(Object.isFrozen(ROP5_FORM43_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_ROUTE_REQUIRED_SETS));
});

test('wave2-route: native corridor layout and timeline scroll metrics', () => {
  const layout = rop5RouteLayout(960, 640);
  assert.deepEqual({ ...layout.viewport }, { x: 148, y: 62, w: 812, h: 448 });
  assert.equal(layout.leftRail, 148);
  assert.equal(layout.rightRail, 0, '1_42.bin reg 5: RouteMapArea spans to x=960, no right rail');
  assert.equal(layout.track.x, 148);
  assert.equal(layout.track.w, 812);
  assert.ok(layout.track.y >= 510 && layout.track.y + layout.track.h <= 530, 'track clears FriendBtn dock');

  // Wave 4b: with `rightRail = 0`, a node painting at x=841 (past the old
  // 812 right edge) stays visible and clickable at scrollX=0, and a fully
  // inside node keeps its unclipped hit width. At the native 1:1 pitch
  // (314px), layout x=693 paints at viewport.x + 693 = 841.
  const edgeRoute = {
    vector: [0, 314, 693].map((x, i) => ({
      kind: 1, index: i === 2 ? 3 : i, chapter: i, playable: true, layout: { x, y: 0 },
    })),
  };
  const edgeRows = routeNodeRows(edgeRoute, 960, 640, { scrollX: 0 });
  const edgeNode = edgeRows.find((row) => row.paintRect.x === 841);
  assert.ok(edgeNode, 'edge node paints at x=841');
  assert.equal(edgeNode.panel, 'RouteNode#3');
  assert.equal(edgeNode.visible, true, 'RouteNode#3 at x=841 is visible at scrollX=0');
  assert.ok(edgeNode.rect.w > 0, 'RouteNode#3 keeps a clickable hit rect');
  assert.equal(edgeNode.rect.w, 119, '841..960 leaves 119px clickable');
  assert.equal(edgeRows[1].rect.w, edgeRows[1].paintRect.w, 'inside node stays unclipped');

  const metrics = rop5RouteScrollMetrics(9, 960, 640);
  assert.equal(metrics.pitch, 314, 'native 1:1 pitch (0x9c + 0x9e) beside 154px emblems');
  assert.equal(metrics.cellW, metrics.pitch, 'cellW aliases the native pitch');
  assert.equal(metrics.tileW, 154);
  assert.equal(metrics.yMain, 320, 'main spine centre at surfH * 0.5 on 960x640');
  assert.ok(metrics.maxScroll > 0, 'nine mains scroll past the viewport');
  assert.equal(metrics.contentW, metrics.maxScroll + layout.viewport.w);

  // Small surfaces: every hit rect stays inside the surface.
  for (const [surfW, surfH] of [[390, 844], [358, 239]]) {
    const small = rop5RouteScrollMetrics(21, surfW, surfH);
    assert.equal(small.pitch, Math.max(small.tileW + 6, Math.round(314 * (surfW / 960))),
      `${surfW}x${surfH}: pitch scales 1:1 from the native step`);
    const tiles = routeNodeRows(
      { vector: Array.from({ length: 21 }, (_, i) => ({ kind: 1, index: i, chapter: i, playable: true })) },
      surfW, surfH,
    );
    assert.ok(tiles.every((row) => row.rect.x >= 0 && row.rect.x + row.rect.w <= surfW
      && row.rect.y >= 0 && row.rect.y + row.rect.h <= surfH),
    `${surfW}x${surfH}: rects stay on-surface`);
  }
});

test('wave2-route: mains on the spine, sub branched below its parent, clean scroll clamp', () => {
  const route = fakeRoute();
  const layout = rop5RouteLayout(960, 640);
  // Native spine centre y = surfH * 0.5 (= 320 on 960x640); sub branches
  // +146px (0x92) but clamps so its 152px tile stays inside the viewport
  // (bottom 510 - 76 = 434).
  const yMain = 320;
  const ySub = 434;
  assert.equal(rop5RouteScrollMetrics(9, 960, 640).yMain, yMain, 'metrics yMain at surfH/2');
  assert.equal(rop5RouteScrollMetrics(9, 960, 640).ySub, ySub, 'metrics ySub clamped inside viewport');
  const rows = routeNodeRows(route, 960, 640, { scrollX: 0 });
  assert.equal(rows.length, 10, '9 mains + 1 unlocked sub');

  const mains = rows.filter((row) => row.nodeKind !== SUBCHAPTER_KIND_SUB);
  const sub = rows.find((row) => row.nodeKind === SUBCHAPTER_KIND_SUB);
  assert.ok(sub, 'sub-chapter row present');
  for (const main of mains) {
    assert.ok(Math.abs(paintCenterY(main) - yMain) <= 1, `main ${main.nodeIndex} on spine y=${yMain}`);
  }
  for (let i = 1; i < mains.length; i += 1) {
    assert.equal(mains[i].paintRect.x - mains[i - 1].paintRect.x, 314, 'mains keep the native 314px pitch');
  }
  assert.ok(Math.abs(paintCenterY(sub) - ySub) <= 1, `sub on branch y=${ySub}`);
  const parent = mains.find((row) => row.nodeIndex === sub.parentNodeIndex);
  assert.ok(parent, 'sub parent resolves to a main row');
  assert.equal(sub.parent, 1);
  assert.equal(sub.parentNodeIndex, parent.nodeIndex);
  assert.equal(sub.paintRect.x, parent.paintRect.x, 'sub sits directly below its parent');
  assert.equal(sub.title, '숨겨진 이야기');
  assert.equal(sub.numeral, '외전 1막');
  assert.equal(sub.completion, 55);
  assert.equal(sub.kind, 'route-node');
  assert.equal(sub.visible, true);
  assert.equal(sub.clipped, false);
  assert.deepEqual({ ...sub.viewport }, { ...layout.viewport });

  const kind3 = rows.find((row) => row.nodeIndex === 20);
  assert.equal(kind3.nodeKind, 3, 'kind-3 node rides the main spine');
  assert.ok(Math.abs(paintCenterY(kind3) - yMain) <= 1);

  // Scrolling pans by exactly scrollX and clamps beyond maxScroll.
  const maxScroll = rop5RouteScrollMetrics(9, 960, 640).maxScroll;
  const scrolled = routeNodeRows(route, 960, 640, { scrollX: maxScroll });
  assert.equal(scrolled[0].scrollX, maxScroll);
  assert.equal(scrolled[0].paintRect.x, rows[0].paintRect.x - maxScroll);
  const last = scrolled.filter((row) => row.nodeKind !== SUBCHAPTER_KIND_SUB).at(-1);
  assert.equal(last.rect.x + last.rect.w, layout.viewport.x + layout.viewport.w, 'last main ends at the right edge');
  const beyond = routeNodeRows(route, 960, 640, { scrollX: maxScroll + 9999 });
  assert.equal(beyond[0].scrollX, maxScroll, 'scrollX clamps to maxScroll');
  for (const row of [...rows, ...scrolled]) {
    assert.ok(row.rect.x >= row.viewport.x && row.rect.x + row.rect.w <= row.viewport.x + row.viewport.w,
      `node ${row.nodeIndex} rect clamped inside viewport horizontally`);
    assert.ok(row.rect.y >= row.viewport.y && row.rect.y + row.rect.h <= row.viewport.y + row.viewport.h,
      `node ${row.nodeIndex} rect clamped inside viewport vertically`);
  }

  assert.throws(() => routeNodeRows(null, 960, 640), (e) => e.code === 'route-model');
  assert.throws(() => routeNodeRows({ nodes: [] }, 960, 640), (e) => e.code === 'route-model');
});

test('wave2-route: adjustRoP5RouteControls keeps the native top bar and separates Shop from Option', () => {
  const rows = [
    { panel: 'FilmBuyBtn', rect: { x: 323, y: 0, w: 248, h: 56 } },
    { panel: 'TokenBuyBtn', rect: { x: 571, y: 2, w: 120, h: 56 } },
    { panel: 'CashBuyBtn', rect: { x: 691, y: 4, w: 120, h: 56 } },
    { panel: 'CPI_Icon', rect: { x: 828, y: 6, w: 132, h: 60 } },
    { panel: 'InvitationBtn', rect: { x: 397, y: 530, w: 190, h: 110 } },
    { panel: 'OptionBtn', rect: { x: 828, y: 435, w: 132, h: 79 } },
    { panel: 'ShopBtn', rect: { x: 845, y: 507, w: 115, h: 126 } },
  ];
  const adjusted = adjustRoP5RouteControls(rows, 960, 640);
  const byPanel = new Map(adjusted.map((row) => [row.panel, row]));
  assert.ok(byPanel.get('FilmBuyBtn').rect.y < 20, 'FilmBuyBtn keeps native top-bar y');
  assert.equal(byPanel.get('FilmBuyBtn').rect.y, 0, 'FilmBuyBtn untouched');
  assert.equal(byPanel.get('TokenBuyBtn').rect.y, 2, 'TokenBuyBtn untouched');
  assert.equal(byPanel.get('CashBuyBtn').rect.y, 4, 'CashBuyBtn untouched');
  assert.equal(byPanel.get('CPI_Icon').rect.y, 6, 'CPI_Icon untouched');
  assert.equal(byPanel.get('OptionBtn').rect.y, 435, 'OptionBtn untouched');
  assert.equal(byPanel.get('ShopBtn').rect.y, 514, 'ShopBtn starts where OptionBtn ends (435+79)');
  assert.equal(byPanel.get('ShopBtn').rect.h, 126, 'ShopBtn height preserved');
  assert.equal(rows.find((row) => row.panel === 'ShopBtn').rect.y, 507, 'input rows not mutated');

  const shopOnly = adjustRoP5RouteControls(
    [{ panel: 'ShopBtn', abs: { x: 845, y: 507, w: 115, h: 126 } }],
    960,
    640,
  );
  assert.equal(shopOnly[0].abs.y, 507, 'no OptionBtn row: ShopBtn unchanged');
  assert.throws(() => adjustRoP5RouteControls(null), (e) => e.code === 'route-rows');
});

function routePaintFrame(pressedPanel, routeModel = null) {
  const rows = routeNodeRows(routeModel ?? fakeRoute(), 960, 640, { scrollX: 0 });
  const buttons = [
    ...rows.map((row) => ({ ...row })),
    { panel: 'HScrollBar', kind: 'route-scroll', rect: { x: 148, y: 516, w: 664, h: 10 } },
  ];
  const spriteOps = ROP5_FORM43_HYDRATION.sprites.map((sprite, i) => spr(
    sprite.set, sprite.data, (i * 37) % 800, (i * 53) % 560, sprite.panel ?? null,
  ));
  return {
    screen: 'route',
    formId: 43,
    pressedPanel,
    routeViewport: { x: 148, y: 62, w: 664, h: 448 },
    scrollMax: 834,
    scrollX: 0,
    buttons,
    spriteOps,
  };
}

test('wave2-route: paintRoP5RouteMap draws native sprites, emblems, branch, part dividers, bitmaps, tap burst; no wireframes/header', () => {
  const seen = [];
  const { ctx, fills, texts, segments, draws } = recordingCtx();
  const assets = recordingAssets(seen);
  const bitmapCalls = [];
  assets.imageAt = (setNo, imgNo) => {
    bitmapCalls.push([setNo, imgNo]);
    return { bitmap: `${setNo}:${imgNo}` };
  };
  const frame = routePaintFrame('FriendBtn', fakeRoute(true));
  frame.routeState = { tapBurst: { nodeIndex: 1, cutIdx: 3 } };
  const painted = paintRoP5RouteMap(ctx, frame, PLAN, assets);
  assert.ok(painted > 0, 'sprites + timeline painted');

  // Native chrome/buttons from frame.spriteOps, FriendBtn pressed swap 4->6.
  // Offline-hidden 460:3 (ReflashBtn) is not in the default frame at all.
  for (const data of [0, 37, 30, 7, 26, 40, 45]) assert.ok(seenData(seen, 460).includes(data), `460:${data}`);
  assert.ok(!seenData(seen, 460).includes(3), '460:3 ReflashBtn hidden offline by default');
  assert.ok(seenData(seen, 896).includes(6), 'FriendBtn pressed variant 896:6');
  assert.ok(!seenData(seen, 896).includes(4), 'FriendBtn rest 896:4 swapped out');
  for (const data of [0, 8]) assert.ok(seenData(seen, 896).includes(data), `896:${data}`);
  assert.ok(seenData(seen, 470).includes(0), '470:0 background');
  assert.equal(seenData(seen, 1047).length, 0, 'hidden-at-rest 1047:0 not painted');
  for (const setNo of [892, 893, 894, 895]) {
    assert.ok(seenData(seen, setNo).includes(0), `${setNo}:0 painted`);
  }
  assert.equal(seenData(seen, 1167).length, 0, '1167:0 CPI icon hidden offline by default');
  assert.equal(seenData(seen, 895).filter((data) => data === 0).length, 3, 'three 895:0 + buttons painted');
  assert.deepEqual(
    draws.filter((args) => args[0]?.setNo === 895).map((args) => args[1]),
    [515, 714, 899],
    '895:0 + buttons at native x positions',
  );

  // Native Form 43 Z-order (first sprite-data resolution wins the slot):
  // 72 BG -> 545 watermark -> 460:37 shelf -> 470 vignette -> timeline
  // (connectors, Part 0 before Chapter 0) -> 896 dock -> 460:0 rail ->
  // top bar (892, 895, divider, 893, 895, 894, 895) -> corners -> 512
  // numeral (data 1) -> 460:30 crest.
  const at = (setNo, dataIdx) => firstDataIndex(seen, setNo, dataIdx);
  const order = [
    [72, 0], [545, 0], [460, 37], [470, 0], [463, 29], [463, 0], [463, 23],
    [896, 0], [460, 0], [892, 0], [895, 0], [460, 44], [893, 0], [894, 0],
    [460, 7], [512, 1], [460, 30],
  ].map(([setNo, dataIdx]) => at(setNo, dataIdx));
  assert.ok(order.every((idx) => idx >= 0), `every Z-order sprite resolved: ${order}`);
  for (let i = 1; i < order.length; i += 1) {
    assert.ok(order[i] > order[i - 1], `Z-order step ${i} resolves after the previous (${order})`);
  }
  const plusAt = allDataIndices(seen, 895, 0);
  assert.equal(plusAt.length, 3, 'three 895 resolutions in the top bar sequence');
  assert.ok(plusAt[1] > at(893, 0), 'second 895 + button follows the token bar');
  assert.ok(plusAt[2] > at(894, 0), 'third 895 + button follows the cash bar');
  assert.ok(at(460, 7) > plusAt[2], 'corner buttons follow the whole top bar (timeline behind chrome)');
  assert.ok(at(463, 0) < at(463, 23), 'Part 0 medallion 463:0 draws before Chapter 0 card 463:23');

  // Top-bar counters (1155 strip) and completion % gauge (505:19 digits +
  // 505:20 percent sign) paint as bitmaps in the live-assets path.
  assert.ok(bitmapCalls.some(([setNo, imgNo]) => setNo === 1155 && imgNo === 0), '1155 counter strip consulted');
  assert.ok(
    draws.some((args) => args[0]?.bitmap === '1155:0' && args.length === 9),
    '1155 bitmap digits drawn',
  );
  assert.ok(bitmapCalls.some(([setNo, imgNo]) => setNo === 505 && imgNo === 19), '505 digit strip consulted');
  assert.ok(bitmapCalls.some(([setNo, imgNo]) => setNo === 505 && imgNo === 20), '505 percent sign consulted');
  assert.ok(
    draws.some((args) => args[0]?.bitmap === '505:20' && args.length === 3),
    '505 % sign drawn',
  );
  assert.equal(texts.length, 0, 'live-assets paint uses sprites/bitmaps, not text');

  // SET_463 timeline on the sheet (0..60): at the native 314px pitch only
  // layouts 0/314/628 stay in the 812px viewport, so part dividers 0..2,
  // card 23 for every un-cleared main (463:22 is the cleared emblem), 26
  // for the sub, rest frame 37 on the visible playable nodes (the focus
  // node is the off-viewport kind-3 tail), plus bright spine connectors
  // 29 (target open/cleared) out of every visible source incl. Part 0,
  // and branch 33.
  for (const data of [0, 1, 2]) assert.ok(seenData(seen, 463).includes(data), `463 part divider ${data}`);
  assert.ok(!seenData(seen, 463).includes(3), 'part divider 463:3 scrolls off-viewport at native pitch');
  for (const data of [23, 26, 37]) assert.ok(seenData(seen, 463).includes(data), `463 card/frame ${data}`);
  assert.ok(!seenData(seen, 463).includes(22), 'no cleared-main emblem 463:22 on an un-cleared route');
  assert.equal(seenData(seen, 463).filter((data) => data === 29).length, 4, '4 spine connectors 463:29 (Part 0 + 3 visible mains as sources)');
  assert.equal(seenData(seen, 463).filter((data) => data === 33).length, 1, '1 branch connector 463:33');
  assert.equal(seenData(seen, 463).filter((data) => data === 57).length, 1, '463 tap burst 57 once for node 1');
  assert.ok(seenData(seen, 463).every((data) => data >= 0 && data <= 60), 'emblem dataIdx within SET_463 0..60');

  // SET_471 portrait faceplates for the visible playable nodes (m0/m1/sub/m2).
  for (const data of [0, 1, 2]) assert.ok(seenData(seen, 471).includes(data), `471 portrait ${data}`);

  // SET_463 connectors replace the synthetic vector segments entirely.
  assert.equal(segments.length, 0, 'no synthetic vector timeline lines');
  assert.equal(seenData(seen, 461).length, 0, 'no SET_461 connectors');
  assert.equal(seenData(seen, 462).length, 0, 'no SET_462 connectors');

  // No synthetic vector scrollbar: alpha is 0 at rest (scrollX 0), so the
  // 1407 thumb silent-skips and no track/thumb fill is painted.
  assert.ok(
    !fills.some((fill) => String(fill.style).includes('224, 206, 158')),
    'no synthetic vector scrollbar fallback',
  );

  // Headless fallback (assets === null): Korean node copy — numerals,
  // titles, completion percentages — with no fake header.
  const headless = recordingCtx();
  paintRoP5RouteMap(headless.ctx, routePaintFrame('FriendBtn', fakeRoute(true)), PLAN, null);
  const paintedTexts = headless.texts.map((entry) => entry.text);
  for (const text of ['제 1막', '메인 에피소드 1', '80%', '외전 1막', '숨겨진 이야기', '55%', '1부']) {
    assert.ok(paintedTexts.includes(text), `headless painted text ${text}`);
  }
  assert.ok(!paintedTexts.includes('회색도시 — 챕터 선택'), 'no fake 50px header title');
  assert.ok(headless.texts.filter((entry) => entry.style === '#ffffff').length > 0, 'white node text');
  assert.equal(headless.segments.length, 0, 'no synthetic vector lines headless');
  assertNoWireframes(fills);
  assertNoWireframes(headless.fills);
});

test('wave2-route: paintRoP5RouteMap pressed frame swaps 35->36 (focus) and 37->39 (non-focus); null inputs paint nothing', () => {
  const node = (panel, nodeIndex, extra = {}) => {
    const box = { x: 148 + nodeIndex * 168, y: 214, w: 154, h: 154 };
    return {
      kind: 'route-node', panel, nodeIndex, vectorIndex: nodeIndex,
      nodeKind: 1, chapter: nodeIndex, state: 0, playable: true, completion: 80,
      numeral: `제 ${nodeIndex + 1}막`, title: `메인 에피소드 ${nodeIndex + 1}`,
      paintRect: box, rect: { ...box },
      viewport: { x: 148, y: 62, w: 664, h: 448 }, visible: true,
      ...extra,
    };
  };
  const frameWith = (pressedPanel) => ({
    screen: 'route',
    formId: 43,
    pressedPanel,
    routeViewport: { x: 148, y: 62, w: 664, h: 448 },
    scrollMax: 0,
    scrollX: 0,
    buttons: [
      node('RouteNode#0', 0, { isFocus: true }),
      node('RouteNode#1', 1),
    ],
    spriteOps: [spr(470, 0, 100, 100)],
  });
  const paintSeen = (pressedPanel) => {
    const seen = [];
    const rec = recordingCtx();
    paintRoP5RouteMap(rec.ctx, frameWith(pressedPanel), PLAN, recordingAssets(seen));
    assertNoWireframes(rec.fills);
    return seenData(seen, 463);
  };

  // Rest: settled focus loop 35 + non-focus frame 37, no pressed variants.
  const rest = paintSeen(null);
  assert.ok(rest.includes(35), 'rest focus frame 35');
  assert.ok(rest.includes(37), 'rest non-focus frame 37');
  assert.ok(!rest.includes(36), 'no pressed focus frame 36 at rest');
  assert.ok(!rest.includes(39), 'no pressed non-focus frame 39 at rest');

  // Pressed focus node swaps 35 -> 36; the other node keeps 37.
  const pressedFocus = paintSeen('RouteNode#0');
  assert.ok(pressedFocus.includes(36), 'pressed focus frame 36');
  assert.ok(!pressedFocus.includes(35), 'rest focus frame 35 swapped out');
  assert.ok(pressedFocus.includes(37), 'non-focus frame 37 kept');
  assert.ok(!pressedFocus.includes(39), 'no pressed non-focus frame 39');

  // Pressed non-focus node swaps 37 -> 39; the focus node keeps 35.
  const pressedOther = paintSeen('RouteNode#1');
  assert.ok(pressedOther.includes(39), 'pressed non-focus frame 39');
  assert.ok(!pressedOther.includes(37), 'rest non-focus frame 37 swapped out');
  assert.ok(pressedOther.includes(35), 'focus frame 35 kept');
  assert.ok(!pressedOther.includes(36), 'no pressed focus frame 36');

  assert.equal(paintRoP5RouteMap(null, frameWith(null), PLAN, recordingAssets([])), 0);
  assert.equal(paintRoP5RouteMap(recordingCtx().ctx, null, PLAN, recordingAssets([])), 0);
});

/**
 * Minimal synthetic tables for `buildRouteNodes`: a 30x48 SET_32 sheet of
 * kind-1 mains whose sprite-set s16 fields at +0x0c/+0x0e/+0x10 carry
 * distinct per-row values (72+r / 512+r / 545+r, EP.1 row 0 = 72/512/545),
 * with 999/888 sentinels in the neighbouring +0x0a/+0x12 slots. Pool
 * pointers stay 0 (the empty string), so no extracted assets are needed.
 */
function fakeSubchapterTables() {
  const rows = new Uint8Array(30 * 48);
  const view = new DataView(rows.buffer);
  for (let r = 0; r < 30; r += 1) {
    const base = r * 48;
    view.setInt16(base + 0, r, true);
    view.setUint8(base + 2, 1);
    view.setInt16(base + 0x0a, 999, true);
    view.setInt16(base + 0x0c, 72 + r, true);
    view.setInt16(base + 0x0e, 512 + r, true);
    view.setInt16(base + 0x10, 545 + r, true);
    view.setInt16(base + 0x12, 888, true);
  }
  return { pool: new Uint8Array([0]), sheets: { SET_32: { count: 30, stride: 48, rows } } };
}

test('wave2-route: buildRouteNodes reads SET_32 sprite sets and routeNodeRows forwards them', () => {
  const completion = {};
  const open = [];
  for (let i = 0; i < 30; i += 1) {
    completion[i] = 0;
    open.push(i);
  }
  const route = buildRouteNodes(fakeSubchapterTables(), { curChapter: 0, clear: [], open, completion });
  assert.equal(route.nodes.length, 30);
  for (const node of route.nodes) {
    assert.equal(node.bgSpriteSet, 72 + node.index, `row ${node.row} bgSpriteSet`);
    assert.equal(node.numSpriteSet, 512 + node.index, `row ${node.row} numSpriteSet`);
    assert.equal(node.titleSpriteSet, 545 + node.index, `row ${node.row} titleSpriteSet`);
  }
  assert.deepEqual(
    { bg: route.nodes[0].bgSpriteSet, num: route.nodes[0].numSpriteSet, title: route.nodes[0].titleSpriteSet },
    { bg: 72, num: 512, title: 545 },
    'EP.1 sprite sets from StartUp',
  );
  const rows = routeNodeRows(route, 960, 640);
  assert.equal(rows.length, 30);
  for (const row of rows) {
    assert.equal(row.bgSpriteSet, 72 + row.nodeIndex, `row ${row.nodeIndex} forwarded bg`);
    assert.equal(row.numSpriteSet, 512 + row.nodeIndex, `row ${row.nodeIndex} forwarded num`);
  }
  const adjusted = adjustRoP5RouteControls(rows, 960, 640);
  assert.equal(adjusted[0].bgSpriteSet, 72, 'adjust keeps forwarded bg');
  assert.equal(adjusted[0].numSpriteSet, 512, 'adjust keeps forwarded num');
  assert.equal(adjusted[1].bgSpriteSet, 73, 'adjust keeps second-row bg');
});

/** Minimal frame (one 470 op, no nodes): BG/numeral fall back to 72/512. */
function minimalRouteFrame() {
  return {
    screen: 'route',
    formId: 43,
    pressedPanel: null,
    routeViewport: { x: 148, y: 62, w: 664, h: 448 },
    scrollMax: 0,
    scrollX: 0,
    buttons: [{ panel: 'HScrollBar', kind: 'route-scroll', rect: { x: 148, y: 516, w: 664, h: 10 } }],
    spriteOps: [spr(470, 0, 100, 100)],
  };
}

const dataOrder = (seen, setNo) => seen.findIndex((entry) => entry.type === 'data' && entry.setNo === setNo);
const drawForSet = (draws, setNo) => draws.find((args) => args[0]?.setNo === setNo);

test('wave2-route: paint skips black base when 72:0 paints at 83% zoom, then 512:1 at (0,0) anchor', () => {
  const seen = [];
  const { ctx, fills, draws, scales } = recordingCtx();
  const painted = paintRoP5RouteMap(ctx, minimalRouteFrame(), PLAN, recordingAssets(seen));
  assert.ok(painted > 0, 'BG + vignette + numeral painted');

  // Step 1: no #000000 base when assets paint bgSetNo (72:0 covers the screen).
  assert.ok(
    !fills.some((fill) => fill.style === '#000000' && fill.w === 960 && fill.h === 640),
    'no opaque #000000 base under a painted BG',
  );
  const seenFallback = [];
  const fallbackCtx = recordingCtx();
  const fallbackAssets = recordingAssets(seenFallback);
  const realSpriteSet = fallbackAssets.spriteSet;
  fallbackAssets.spriteSet = (setNo) => (setNo === 72 ? null : realSpriteSet(setNo));
  paintRoP5RouteMap(fallbackCtx.ctx, minimalRouteFrame(), PLAN, fallbackAssets);
  assert.deepEqual(
    { ...fallbackCtx.fills[0] },
    { x: 0, y: 0, w: 960, h: 640, style: '#000000' },
    'opaque #000000 base paints only when the BG paints nothing',
  );

  // Step 2: SET_72:0 resolves before the 470:0 vignette at the native 83%
  // integer zoom (floor(640*100/768) = 83), tiles landing near (-157, 1).
  assert.ok(seenData(seen, 72).includes(0), '72:0 BG painted');
  assert.ok(dataOrder(seen, 72) >= 0 && dataOrder(seen, 72) < dataOrder(seen, 470), '72:0 before 470:0');
  assert.equal(scales.length, 1, 'BG scaled exactly once');
  assert.ok(Math.abs(scales[0][0] - 0.83) < 1e-9, 'BG scale sx = 83% integer zoom');
  assert.ok(Math.abs(scales[0][1] - 0.83) < 1e-9, 'BG scale sy = 83% integer zoom');
  const bgDraw = drawForSet(draws, 72);
  assert.ok(bgDraw, '72 drawable drawn');
  assert.equal(bgDraw[1], -189, 'BG centered x in scaled space for 960x640 ((960/0.83-1536)/2)');
  assert.equal(bgDraw[2], 1, 'BG y = 1 in scaled space');

  // Step 3/4: 470:0 at its op position, then SET_512:1 numeral anchored at
  // (0, 0) (real part dx=-80, alpha 10% lands the art at (-80, 0) a=26).
  const vignetteDraw = drawForSet(draws, 470);
  assert.ok(vignetteDraw, '470 drawable drawn');
  assert.equal(vignetteDraw[1], 100, '470 op x preserved');
  assert.ok(seenData(seen, 512).includes(1), '512:1 numeral painted');
  assert.ok(!seenData(seen, 512).includes(0), 'opaque 512:0 numeral not painted');
  assert.ok(dataOrder(seen, 470) < dataOrder(seen, 512), '512:1 after frame.spriteOps');
  const numeralDraw = drawForSet(draws, 512);
  assert.ok(numeralDraw, '512 drawable drawn');
  assert.equal(numeralDraw[1], 0, 'numeral anchored at x=0 (part dx -80 lands art at -80)');
  assert.equal(numeralDraw[2], 0, 'numeral anchored at y=0');
  assert.ok(draws.indexOf(bgDraw) < draws.indexOf(vignetteDraw), 'draw order BG before vignette');
  assert.ok(draws.indexOf(vignetteDraw) < draws.indexOf(numeralDraw), 'draw order vignette before numeral');
});

function nodeButtonForTest(panel, nodeIndex, extra = {}) {
  const box = { x: 148 + nodeIndex * 168, y: 214, w: 154, h: 154 };
  return {
    kind: 'route-node', panel, nodeIndex, vectorIndex: nodeIndex,
    nodeKind: 1, chapter: nodeIndex, state: 0, playable: true, completion: 80,
    numeral: '제 1막', title: '메인 에피소드 1',
    paintRect: box, rect: { ...box },
    viewport: { x: 148, y: 62, w: 664, h: 448 }, visible: true,
    ...extra,
  };
}

test('wave2-route: selected node sprite sets win over the EP.1 defaults', () => {
  const seen = [];
  const frame = {
    ...minimalRouteFrame(),
    buttons: [
      nodeButtonForTest('RouteNode#0', 0, { bgSpriteSet: 72, numSpriteSet: 512 }),
      nodeButtonForTest('RouteNode#1', 1, { selected: true, bgSpriteSet: 88, numSpriteSet: 600 }),
    ],
  };
  paintRoP5RouteMap(recordingCtx().ctx, frame, PLAN, recordingAssets(seen));
  assert.ok(seenData(seen, 88).includes(0), 'selected BG set 88 painted');
  assert.ok(seenData(seen, 600).includes(1), 'selected numeral set 600 painted as data 1');
  assert.equal(seenData(seen, 72).length, 0, 'default BG not painted');
  assert.equal(seenData(seen, 512).length, 0, 'default numeral not painted');
});

test('wave2-route: stripped nodes recover sprite sets from frame.nodeRows', () => {
  // Twin row (same panel): enrichRouteNode restores bg/num detail fields.
  const seenTwin = [];
  const twinFrame = {
    ...minimalRouteFrame(),
    buttons: [nodeButtonForTest('RouteNode#0', 0)],
    nodeRows: [nodeButtonForTest('RouteNode#0', 0, { bgSpriteSet: 771, numSpriteSet: 513 })],
  };
  paintRoP5RouteMap(recordingCtx().ctx, twinFrame, PLAN, recordingAssets(seenTwin));
  assert.ok(seenData(seenTwin, 771).includes(0), 'twin-row BG 771 painted');
  assert.ok(seenData(seenTwin, 513).includes(1), 'twin-row numeral 513 painted as data 1');
  assert.equal(seenData(seenTwin, 72).length, 0, 'twin-row BG replaces default');

  // Unmatched stripped button: the active-row scan of nodeRows still resolves.
  const seenScan = [];
  const scanFrame = {
    ...minimalRouteFrame(),
    buttons: [nodeButtonForTest('RouteNode#9', 9)],
    nodeRows: [nodeButtonForTest('RouteNode#0', 0, { bgSpriteSet: 772, numSpriteSet: 514 })],
  };
  paintRoP5RouteMap(recordingCtx().ctx, scanFrame, PLAN, recordingAssets(seenScan));
  assert.ok(seenData(seenScan, 772).includes(0), 'active-row BG 772 painted');
  assert.ok(seenData(seenScan, 514).includes(1), 'active-row numeral 514 painted as data 1');
  assert.equal(seenData(seenScan, 72).length, 0, 'active-row BG replaces default');
});

test('wave2-route: 1407 thumb art paints via drawImage at (thumbX, viewH-13) when scrollAlpha=100', () => {
  const seen = [];
  const { ctx, fills, draws } = recordingCtx();
  const thumb = { thumbArt: true };
  const imageCalls = [];
  const assets = recordingAssets(seen);
  assets.imageAt = (setNo, dataIdx) => {
    imageCalls.push([setNo, dataIdx]);
    return setNo === 1407 && dataIdx === 0 ? thumb : null;
  };
  const frame = routePaintFrame(null);
  frame.routeState = { scrollAlpha: 100 };
  paintRoP5RouteMap(ctx, frame, PLAN, assets);
  assert.ok(imageCalls.some(([setNo, dataIdx]) => setNo === 1407 && dataIdx === 0), 'imageAt(1407, 0) consulted');
  const thumbDraw = draws.find((args) => args[0] === thumb);
  assert.ok(thumbDraw, 'thumb drawable drawn');
  assert.equal(thumbDraw.length, 3, 'drawImage(drawable, thumbX, y)');
  assert.equal(thumbDraw[1], 0, 'thumbX at scrollX=0 (0 * (960-100) / 834)');
  assert.equal(thumbDraw[2], 627, 'thumb drawn at y = viewH - 13');
  assert.ok(
    !fills.some((fill) => String(fill.style).includes('224, 206, 158')),
    'no synthetic vector scrollbar thumb',
  );
});

test('wave2-route: mount wrapper thumb entry unwraps { w, h, drawable } for drawImage', () => {
  const seen = [];
  const { ctx, fills, draws } = recordingCtx();
  const fakeBitmap = { bitmap: 'thumb1407' };
  const wrapper = { w: 100, h: 10, drawable: fakeBitmap };
  const assets = recordingAssets(seen);
  assets.imageAt = (setNo, dataIdx) => (setNo === 1407 && dataIdx === 0 ? wrapper : null);
  const frame = { ...routePaintFrame(null), scrollX: 417 };
  frame.routeState = { scrollAlpha: 100 };
  paintRoP5RouteMap(ctx, frame, PLAN, assets);
  const thumbDraw = draws.find((args) => args[0] === fakeBitmap);
  assert.ok(thumbDraw, 'unwrapped drawable passed to drawImage');
  assert.ok(!draws.some((args) => args[0] === wrapper), 'mount wrapper itself never drawn');
  assert.equal(thumbDraw.length, 3, 'drawImage(drawable, thumbX, y)');
  assert.equal(thumbDraw[1], 430, 'thumbX at half scroll (417 * (960-100) / 834)');
  assert.equal(thumbDraw[2], 627, 'thumb drawn at y = viewH - 13');
  assert.ok(
    !fills.some((fill) => String(fill.style).includes('224, 206, 158')),
    'no synthetic vector scrollbar thumb',
  );
});

test('wave2-route: null drawable thumb entry silent-skips with no vector thumb fallback', () => {
  const seen = [];
  const { ctx, fills, draws } = recordingCtx();
  const wrapper = { w: 100, h: 10, drawable: null };
  const imageCalls = [];
  const assets = recordingAssets(seen);
  assets.imageAt = (setNo, dataIdx) => {
    imageCalls.push([setNo, dataIdx]);
    return setNo === 1407 && dataIdx === 0 ? wrapper : null;
  };
  const frame = routePaintFrame(null);
  frame.routeState = { scrollAlpha: 100 };
  paintRoP5RouteMap(ctx, frame, PLAN, assets);
  assert.ok(imageCalls.some(([setNo, dataIdx]) => setNo === 1407 && dataIdx === 0), 'imageAt(1407, 0) consulted');
  assert.ok(!draws.some((args) => args[0] === wrapper), 'wrapper never passed to drawImage');
  assert.ok(!draws.some((args) => args[0] == null), 'no null drawable passed to drawImage');
  assert.ok(
    !fills.some((fill) => String(fill.style).includes('224, 206, 158')),
    'no synthetic vector scrollbar fallback',
  );
});

test('wave2-route: timeline clip extends right edge to viewW keeping viewport.x; hydration omits hidden 1047:0', () => {
  assert.ok(
    !ROP5_FORM43_HYDRATION.sprites.some((sprite) => sprite.set === 1047 && sprite.data === 0),
    'ROP5_FORM43_HYDRATION.sprites omits hidden-at-rest 1047:0',
  );
  const seen = [];
  const { ctx, rects } = recordingCtx();
  const frame = routePaintFrame(null);
  frame.buttons = [{
    kind: 'route-node', panel: 'RouteNode#3', nodeIndex: 3, vectorIndex: 3,
    nodeKind: 1, chapter: 3, state: 0, playable: true, completion: 80,
    numeral: '제 4막', title: '메인 에피소드 4',
    paintRect: { x: 735, y: 214, w: 154, h: 154 },
    rect: { x: 735, y: 214, w: 154, h: 154 },
    viewport: { x: 148, y: 62, w: 664, h: 448 }, visible: true,
  }];
  frame.spriteOps = [];
  paintRoP5RouteMap(ctx, frame, PLAN, recordingAssets(seen));
  assert.deepEqual(
    rects,
    [[148, 62, 812, 448]],
    'clip keeps left at viewport.x=148 and extends right edge to viewW=960 (148+812)',
  );
  assert.ok(seenData(seen, 463).includes(23), 'node centred near x=812 emblem painted');
  assert.ok(seenData(seen, 463).includes(35), 'node centred near x=812 focus frame painted (not hidden)');
});

test('wave2-route: offline-hidden CPI/Reflash ops paint only when explicitly enabled or pressed', () => {
  const frameWith = (extra) => ({
    ...minimalRouteFrame(),
    spriteOps: [
      spr(470, 0, 100, 100),
      spr(1167, 0, 840, 50, 'CPI_Icon'),
      spr(460, 3, 27, 288, 'ReflashBtn'),
    ],
    ...extra,
  });
  const paintSeen = (extra) => {
    const seen = [];
    paintRoP5RouteMap(recordingCtx().ctx, frameWith(extra), PLAN, recordingAssets(seen));
    return seen;
  };

  const hidden = paintSeen({});
  assert.equal(seenData(hidden, 1167).length, 0, '1167:0 CPI icon hidden offline by default');
  assert.ok(!seenData(hidden, 460).includes(3), '460:3 ReflashBtn hidden offline by default');

  const shown = paintSeen({ showCpiIcon: true, showReflashBtn: true });
  assert.ok(seenData(shown, 1167).includes(0), 'showCpiIcon paints 1167:0');
  assert.ok(seenData(shown, 460).includes(3), 'showReflashBtn paints 460:3');

  // Caller-passed ops still honour ROUTE_PRESS_SWAPS when pressed.
  const pressedCpi = paintSeen({ pressedPanel: 'CPI_Icon' });
  assert.ok(seenData(pressedCpi, 1167).includes(2), 'pressed CPI_Icon swaps 1167:0 -> 1167:2');
  assert.ok(!seenData(pressedCpi, 1167).includes(0), 'pressed CPI rest variant swapped out');
  const pressedReflash = paintSeen({ pressedPanel: 'ReflashBtn' });
  assert.ok(seenData(pressedReflash, 460).includes(5), 'pressed ReflashBtn swaps 460:3 -> 460:5');
  assert.ok(!seenData(pressedReflash, 460).includes(3), 'pressed Reflash rest variant swapped out');

  // Hydration-derived ops (the real tree path): hidden by default, emitted
  // from the default hydration sprites only when explicitly enabled.
  const hydraSeen = [];
  const hydraFrame = routePaintFrame(null);
  paintRoP5RouteMap(recordingCtx().ctx, hydraFrame, PLAN, recordingAssets(hydraSeen));
  assert.equal(seenData(hydraSeen, 1167).length, 0, 'hydration CPI op not emitted by default');
  assert.ok(!seenData(hydraSeen, 460).includes(3), 'hydration Reflash op not emitted by default');
  const hydraShownSeen = [];
  const hydraShown = { ...routePaintFrame(null), showCpiIcon: true, showReflashBtn: true };
  paintRoP5RouteMap(recordingCtx().ctx, hydraShown, PLAN, recordingAssets(hydraShownSeen));
  assert.ok(seenData(hydraShownSeen, 1167).includes(0), 'showCpiIcon emits hydration 1167:0');
  assert.ok(seenData(hydraShownSeen, 460).includes(3), 'showReflashBtn emits hydration 460:3');
});

test('wave2-route: 1183 key HUD draws max(keyCount-10,0) clamped at 99+ only when keyCount > 9', () => {
  const keyAssets = (seen, imageCalls) => {
    const assets = recordingAssets(seen);
    assets.imageAt = (setNo, imgNo) => {
      imageCalls.push([setNo, imgNo]);
      return { bitmap: `${setNo}:${imgNo}` };
    };
    return assets;
  };
  const paintKeys = (keyCount) => {
    const seen = [];
    const imageCalls = [];
    const { ctx, draws } = recordingCtx();
    paintRoP5RouteMap(ctx, { ...minimalRouteFrame(), keyCount }, PLAN, keyAssets(seen, imageCalls));
    return { draws, imageCalls };
  };

  for (const keyCount of [undefined, 9, Number.NaN]) {
    const { imageCalls } = paintKeys(keyCount);
    assert.ok(
      !imageCalls.some(([setNo]) => setNo === 1183),
      `keyCount ${String(keyCount)}: no 1183 HUD`,
    );
  }

  // 109 keys -> extra 99 -> "99+" in 1183:9 slices (src x = digit * 20), plus at x=840.
  const plus = paintKeys(109);
  assert.ok(plus.imageCalls.some(([s, i]) => s === 1183 && i === 9), '1183:9 digit strip consulted');
  assert.ok(plus.imageCalls.some(([s, i]) => s === 1183 && i === 10), '1183:10 + glyph consulted');
  const digitDraws = plus.draws.filter((args) => args[0]?.bitmap === '1183:9' && args.length === 9);
  assert.deepEqual(digitDraws.map((args) => args[1]), [180, 180], 'two 9 digits from the 1183:9 strip');
  assert.deepEqual(digitDraws.map((args) => args[5]), [800, 820], '99 digits at x=800,820');
  const plusDraw = plus.draws.find((args) => args[0]?.bitmap === '1183:10' && args.length === 3);
  assert.ok(plusDraw, '1183:10 + glyph drawn whole');
  assert.equal(plusDraw[1], 840, '+ glyph at x=840');
  assert.equal(plusDraw[2], 17, '+ glyph at y=17');

  // 20 keys -> extra 10 -> "10" with no plus glyph.
  const ten = paintKeys(20);
  const tenDraws = ten.draws.filter((args) => args[0]?.bitmap === '1183:9' && args.length === 9);
  assert.deepEqual(tenDraws.map((args) => args[1]), [20, 0], 'digits 1 then 0 from the 1183:9 strip');
  assert.ok(
    !ten.draws.some((args) => args[0]?.bitmap === '1183:10'),
    'no + glyph below the 99 clamp',
  );
});

/** Real-layout hub route: Part 0 (x=0), Node 0 current (353), Node 1/2 locked. */
function hubRouteForTest() {
  const part = {
    kind: 0, row: 0, index: 0, chapter: 0, parent: null, state: 3, playable: false,
    completion: 0, numeral: '1부', title: '1부', partIdx: 0, layout: { x: 0, y: 0 },
  };
  const node0 = {
    kind: 1, row: 1, index: 0, chapter: 0, parent: 0, state: 0, playable: true,
    completion: 0, numeral: '제 1막', title: '메인 에피소드 1', layout: { x: 353, y: 0 },
  };
  const node1 = {
    kind: 1, row: 2, index: 1, chapter: 1, parent: 1, state: 1, playable: false,
    completion: 0, numeral: '제 2막', title: '메인 에피소드 2', layout: { x: 667, y: 0 },
  };
  const node2 = {
    kind: 1, row: 3, index: 2, chapter: 2, parent: 2, state: 1, playable: false,
    completion: 0, numeral: '제 3막', title: '메인 에피소드 3', layout: { x: 981, y: 0 },
  };
  return { nodes: [part, node0, node1, node2], vector: [node0, node1, node2] };
}

test('wave2-route: locked main chapters stay in routeNodeRows as inert locked rows', () => {
  const rows = routeNodeRows(hubRouteForTest(), 960, 640, { scrollX: 0, includeLocked: true });
  assert.equal(rows.length, 4, 'Part 0 + Node 0 current + Node 1/2 locked all tile');
  const byPanel = new Map(rows.map((row) => [row.panel, row]));
  assert.equal(byPanel.get('RouteNode#0').playable, true);
  assert.equal(byPanel.get('RouteNode#0').clickable, true);
  for (const panel of ['RouteNode#1', 'RouteNode#2']) {
    assert.equal(byPanel.get(panel).playable, false, `${panel} locked not playable`);
    assert.equal(byPanel.get(panel).clickable, false, `${panel} locked not clickable`);
    assert.equal(byPanel.get(panel).state, 1, `${panel} carries LOCKED state`);
  }
  // Layout invariant untouched: paintRect pitch stays the native 314px chain.
  const mains = rows.filter((row) => row.nodeKind !== 0);
  assert.equal(mains[1].paintRect.x - mains[0].paintRect.x, 314, 'locked mains keep native pitch');
});

test('wave2-route: hub_rest parity — -98px visual shift, 29/30 connectors, locked 463:23 only, focus 35, 0% at (467,360)', () => {
  const rows = routeNodeRows(hubRouteForTest(), 960, 640, { scrollX: 0, includeLocked: true });
  const frame = {
    screen: 'route',
    formId: 43,
    pressedPanel: null,
    routeViewport: { x: 148, y: 62, w: 812, h: 448 },
    scrollMax: 323,
    scrollX: 0,
    buttons: [...rows, { panel: 'HScrollBar', kind: 'route-scroll', rect: { x: 148, y: 516, w: 664, h: 10 } }],
    spriteOps: [],
  };
  const seen = [];
  const { ctx, fills, draws, scales } = recordingCtx();
  const assets = recordingAssets(seen);
  assets.imageAt = (setNo, imgNo) => ({ bitmap: `${setNo}:${imgNo}` });
  paintRoP5RouteMap(ctx, frame, PLAN, assets);

  assert.ok(Math.abs(scales[0][0] - 0.83) < 1e-9, 'BG at 83% integer zoom');
  assert.ok(!fills.some((fill) => fill.style === '#000000'), 'no black base when BG paints');

  // Connectors first (N015..N017), anchors (322,320) (636,320) (950,320):
  // with real part dx=-117/dy=-14 those land at (205,306) (519,306) (833,306).
  const datas463 = seenData(seen, 463);
  assert.deepEqual(datas463.slice(0, 3), [29, 30, 30], 'Part->Node0 bright 29, then locked-target 30s');
  const connectorDraws = draws.filter((args) => args[0]?.setNo === 463).slice(0, 3);
  assert.deepEqual(connectorDraws.map((args) => args[1]), [322, 636, 950], 'connector anchors at prev-step');
  assert.deepEqual(connectorDraws.map((args) => args[2]), [320, 320, 320], 'connector anchors on the 320 centreline');

  // Emblem anchors are visual centres: Part 0 (127,320) lands art at
  // (50,243) via part dx=-77; Node 0 (480,320) lands at (440,279) via -40,-41.
  const draws463 = draws.filter((args) => args[0]?.setNo === 463).map((args) => [args[1], args[2]]);
  assert.ok(draws463.some(([x, y]) => x === 127 && y === 320), 'Part 0 centre (127,320)');
  assert.ok(draws463.some(([x, y]) => x === 480 && y === 320), 'Node 0 centre (480,320)');
  assert.equal(datas463.filter((data) => data === 23).length, 2, '463:23 for current Node 0 + locked Node 1 only');
  assert.deepEqual(seenData(seen, 471), [0], 'face 471:0 only for the current node, never locked');
  // 463:35 is the focus enter leg (`nodeFrameOps`): it renders only while
  // `timelineDrawCount` is inside the 35 window, then settles on 463:34.
  // Raw `spriteDatas[35]` accesses conflate the cut-duration probe
  // (`cutDurationsOf`) with the actual paint, so verify rendered
  // drawImage calls instead: this dedicated 463 mount carries each
  // dataIdx as its cut frame's image index, making every rendered
  // 463 sprite identifiable in `draws`.
  const focusAssets = recordingAssets([]);
  const baseSpriteSet = focusAssets.spriteSet;
  focusAssets.spriteSet = (setNo) => {
    if (setNo !== 463) return baseSpriteSet(setNo);
    const frames463 = Array.from({ length: 64 }, (_, i) => ({
      parts: [{ image: i, dx: 0, dy: 0, link: 0, flip: 0 }], linkIdx: 0,
    }));
    const datas463mount = Array.from({ length: 64 }, (_, i) => ({
      cuts: [{ frame: i, dx: 0, dy: 0, link: 0 }],
    }));
    return { frames: frames463, links: [{ flags: 0 }], spriteDatas: datas463mount, datas: datas463mount };
  };
  const rendered463At = (timelineDrawCount) => {
    const rec = recordingCtx();
    paintRoP5RouteMap(rec.ctx, { ...frame, timelineDrawCount }, PLAN, focusAssets);
    return rec.draws.filter((args) => args[0]?.setNo === 463);
  };
  const inWindow35 = rendered463At(0).filter((args) => args[0]?.idx === 35);
  assert.equal(inWindow35.length, 1, '463:35 renders once in its draw window');
  const pastWindow = rendered463At(999);
  assert.equal(pastWindow.filter((args) => args[0]?.idx === 35).length, 0,
    '463:35 no longer renders past its draw window');
  assert.equal(pastWindow.filter((args) => args[0]?.idx === 34).length, 1,
    'focus settles on the 463:34 loop past the 35 window');
  assert.ok(!datas463.includes(37) && !datas463.includes(22), 'no rest frame / cleared emblem on the hub route');

  // Completion 0% only under the current node: digit at (467,360), % at (476,360).
  const digitDraw = draws.find((args) => args[0]?.bitmap === '505:19' && args.length === 9);
  assert.ok(digitDraw, '505:19 digit drawn');
  assert.deepEqual([digitDraw[5], digitDraw[6]], [467, 360], '0 digit at (467,360)');
  const pctDraw = draws.find((args) => args[0]?.bitmap === '505:20' && args.length === 3);
  assert.ok(pctDraw, '505:20 percent drawn');
  assert.deepEqual([pctDraw[1], pctDraw[2]], [476, 360], '% sign at (476,360)');

  // Top bar film order: film digits -> maxFilm (1157:2) -> slash (1157:3).
  const filmIdx = draws.findIndex((args) => args[0]?.bitmap === '1155:0');
  const maxIdx = draws.findIndex((args) => args[0]?.bitmap === '1157:2');
  const slashIdx = draws.findIndex((args) => args[0]?.bitmap === '1157:3');
  assert.ok(filmIdx >= 0 && maxIdx > filmIdx && slashIdx > maxIdx, 'film -> maxFilm -> slash draw order');
  assert.deepEqual([draws[slashIdx][1], draws[slashIdx][2]], [499, 17], 'slash at (499,17)');

  // keys99plus currencies 9/9, 105, 105 keep the native right-aligned boxes.
  const seen2 = [];
  const rec2 = recordingCtx();
  const assets2 = recordingAssets(seen2);
  assets2.imageAt = (setNo, imgNo) => ({ bitmap: `${setNo}:${imgNo}` });
  const rich = { ...frame, routeState: { currencies: { film: 9, maxFilm: 9, token: 105, cash: 105 } } };
  paintRoP5RouteMap(rec2.ctx, rich, PLAN, assets2);
  const richDigits = rec2.draws.filter((args) => args[0]?.bitmap === '1155:0' && args.length === 9);
  assert.deepEqual(
    richDigits.map((args) => args[5]),
    [488, 687, 699, 711, 872, 884, 896],
    'film 9 at 488, token 105 at 687/699/711, cash 105 at 872/884/896',
  );
  const richMax = rec2.draws.find((args) => args[0]?.bitmap === '1157:2' && args.length === 9);
  assert.deepEqual([richMax[5], richMax[6]], [507, 17], 'maxFilm 9 at (507,17)');
});

/** Minimal synthetic collection/extra tables (pool offset 0 = empty string). */
function fakeCollectionTables() {
  const sheet = (count, stride, fill = null) => {
    const rows = new Uint8Array(count * stride);
    const dv = new DataView(rows.buffer);
    if (fill) fill(dv, stride);
    return { count, stride, rows };
  };
  const set06 = sheet(2, 52, (dv, st) => {
    dv.setInt16(0x18, 25, true);
    dv.setInt16(0x1a, 180, true);
    dv.setInt16(0x1c, 70, true);
    dv.setInt16(0x1e, 7, true);
    dv.setInt16(0x20, 0, true);
    dv.setInt16(0x22, 33, true);
    dv.setInt16(st + 0x1e, 8, true);
    dv.setInt16(st + 0x20, -1, true);
  });
  const set17 = sheet(2, 16, (dv, st) => {
    dv.setInt8(0, 7);
    dv.setInt8(st, 8);
  });
  const set19 = sheet(2, 32, (dv, st) => {
    dv.setInt16(2, 7, true);
    dv.setInt16(st + 2, 9, true);
  });
  const set18 = sheet(3, 32, (dv, st) => {
    dv.setInt16(0, 5, true);
    dv.setInt16(st, -1, true);
    dv.setInt16(2 * st, 2, true);
  });
  const blank32 = (count) => sheet(count, 32);
  return {
    pool: new Uint8Array([0]),
    sheets: {
      SET_06: set06, SET_17: set17, SET_16: sheet(1, 48), SET_19: set19, SET_18: set18,
      SET_12: blank32(2), SET_10: blank32(2), SET_13: blank32(2), SET_11: blank32(2),
    },
  };
}

test('wave2-route: SET_06 attributes and SET_18/19 validity fields are exposed', () => {
  const tables = fakeCollectionTables();
  const character = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.CHARACTER, 0);
  assert.equal(character.age, 25, 'SET_06 +0x18 age');
  assert.equal(character.heightCm, 180, 'SET_06 +0x1a heightCm');
  assert.equal(character.weightKg, 70, 'SET_06 +0x1c weightKg');
  assert.equal(character.charImgIdx, 7, 'SET_06 +0x1e charImgIdx');
  const location = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.LOCATION, 0);
  assert.equal(location.chapterIdx, 7, 'SET_19 +0x02 chapterIdx');
  assert.equal(location.imgSet, 7, 'SET_19 imgSet kept alongside chapterIdx');
  const miscReal = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.MISCELLANY, 0);
  assert.equal(miscReal.groupId, 5, 'SET_18 +0x00 groupId');
  const miscDummy = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.MISCELLANY, 1);
  assert.equal(miscDummy.groupId, -1, 'SET_18 dummy row groupId -1');
});

test('wave2-route: unread/profileRead opts mark collection + extra items without moving counts', () => {
  const tables = fakeCollectionTables();
  const plain = buildRoP5CollectionState(tables);
  const plainChar = plain.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0];
  assert.ok(!('unread' in plainChar), 'no unread field without opts (backward compatible)');
  assert.ok(!('unread' in plainChar.notes[0]), 'no note unread field without opts');

  const unreadAll = buildRoP5CollectionState(tables, null, { unread: true, profileRead: [0] });
  assert.deepEqual({ ...unreadAll.counts }, { ...plain.counts }, 'counts unchanged by unread opts');
  const char = unreadAll.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0];
  assert.equal(char.unread, true, 'unlocked character unread');
  assert.equal(char.notes[0].unread, true, 'unlocked SET_17 note unread');
  assert.equal(char.profileRead, true, 'ordinal 0 profileRead');
  const misc = unreadAll.items[ROP5_COLLECTION_CATEGORY.MISCELLANY];
  assert.equal(misc[0].unread, true, 'real misc row unread');
  assert.equal(misc[1].unread, false, 'SET_18 dummy row (groupId -1) never unread');
  assert.equal(
    unreadAll.items[ROP5_COLLECTION_CATEGORY.LOCATION][0].unread,
    true,
    'default-unlocked location unread',
  );

  const unreadLoc = buildRoP5CollectionState(tables, null, {
    unread: (cat, idx) => cat === ROP5_COLLECTION_CATEGORY.LOCATION && idx === 0,
    profileRead: new Set([1]),
  });
  assert.equal(unreadLoc.items[ROP5_COLLECTION_CATEGORY.LOCATION][0].unread, true, 'predicate location unread');
  assert.equal(unreadLoc.items[ROP5_COLLECTION_CATEGORY.LOCATION][1].unread, false, 'predicate location 1 read');
  assert.equal(unreadLoc.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0].unread, false, 'predicate character read');
  assert.equal(
    unreadLoc.items[ROP5_COLLECTION_CATEGORY.CHARACTER][0].profileRead,
    false,
    'Set profileRead without ordinal 0',
  );

  const extraPlain = buildRoP5ExtraState(tables, () => true);
  assert.equal(extraPlain.categories[0].unread, 0, 'extra category unread stays 0 without opts');
  assert.ok(!('unread' in extraPlain.categories[0].items[0]), 'no extra item unread without opts');
  const extraUnread = buildRoP5ExtraState(tables, () => true, { unread: true });
  for (const category of extraUnread.categories) {
    assert.equal(category.unread, category.total, `extra ${category.key} unread count`);
    assert.ok(category.items.every((item) => item.unread === true), `extra ${category.key} items unread`);
  }
});
