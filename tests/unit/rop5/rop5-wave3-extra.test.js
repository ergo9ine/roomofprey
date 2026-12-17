// Wave 3A (`w3a-extra`): native Extra gallery (Form 48 .. 52) canvas
// painter verified against the Unicorn native traces — `SPR 470:0:0` at
// (-159, -79) plus the `#00436f` alpha-128 navy wash (never an opaque
// black base or SET_72 panorama), Form 48 close X before the top numerals,
// medallions with cropped SET_30/32:1 unread badges, baked titles, fixed
// 507 counters and the two-colour progress text; Forms 49/50 right
// 466:45/467:9 list panels with 21px scroll pips and the callout only once
// an item is selected; Forms 51/52 folder rail/titles/counts and 22:14
// list; sidebar/rail/header drawn last on sub-forms; masked `??????`
// locked rows; Form 51 fullscreen CG; Form 52 jukebox 468:6/7.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ROP5_EXTRA_REQUIRED_SETS,
  ROP5_FORM48_HYDRATION,
  paintRoP5Extra,
} from '../../../src/packs/rop5/render/extra-paint.js';

const PLAN = Object.freeze({ viewW: 960, viewH: 640 });

function recordingCtx() {
  const fills = [];
  const strokes = [];
  const texts = [];
  const draws = [];
  const scales = [];
  const translates = [];
  const rects = [];
  let saves = 0;
  let restores = 0;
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
    save() {
      saves += 1;
    },
    restore() {
      restores += 1;
    },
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
      rects.push({ x, y, w, h });
    },
    clip: noop,
    moveTo: noop,
    lineTo: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    arc: noop,
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeRect(x, y, w, h) {
      strokes.push({ x, y, w, h, style: this.strokeStyle, lineWidth: this.lineWidth });
    },
    fillText(text, x, y) {
      texts.push({ text: String(text), x, y, style: this.fillStyle, alpha: this.globalAlpha });
    },
    strokeText: noop,
    measureText(text) {
      return { width: Array.from(String(text)).length * 9 };
    },
    drawImage(...args) {
      draws.push({ args, alpha: this.globalAlpha });
    },
    createLinearGradient: () => ({ addColorStop: noop }),
  };
  return {
    ctx, fills, strokes, texts, draws, scales, translates, rects,
    counts: () => ({ saves, restores }),
  };
}

/** Fake scene assets: records every (setNo, dataIdx) the painter resolves. */
function recordingAssets(seen, opts = {}) {
  return {
    spriteSet(setNo) {
      seen.push({ type: 'spriteSet', setNo });
      if ((opts.nullSets ?? []).includes(setNo)) return null;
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
    imageAt: opts.imageAt ?? (() => null),
    requestSet(setNo) {
      seen.push({ type: 'requestSet', setNo });
    },
    requestImage(setNo, idx) {
      seen.push({ type: 'requestImage', setNo, idx });
    },
    measure: () => 8,
  };
}

function seenData(seen, setNo) {
  return seen.filter((entry) => entry.type === 'data' && entry.setNo === setNo).map((entry) => entry.dataIdx);
}

function countData(seen, setNo, dataIdx) {
  return seenData(seen, setNo).filter((entry) => entry === dataIdx).length;
}

const dataOrder = (seen, setNo, dataIdx) => seen.findIndex(
  (entry) => entry.type === 'data' && entry.setNo === setNo && entry.dataIdx === dataIdx,
);

const spr = (setNo, dataIdx, x = 0, y = 0, panel = null) => ({
  kind: 'sprite',
  stage: 'uiForm',
  x,
  y,
  ...(panel ? { panel, role: 'form-card' } : {}),
  sprite: { setNo, dataIdx, cutIdx: 0 },
});

const drawAt = (rec, setNo, x, y) => rec.draws.find((draw) => draw.args[0]?.setNo === setNo
  && draw.args[1] === x && draw.args[2] === y);

function digitText(rec, drawable, glyphW, y, minX = 0) {
  const rows = rec.draws.filter((draw) => draw.args[0] === drawable
    && draw.args[6] === y && draw.args[5] >= minX);
  rows.sort((a, b) => a.args[5] - b.args[5]);
  return rows.map((draw) => String(Math.round(draw.args[1] / glyphW))).join('');
}

function assertStampBeforeClose(rec, seen) {
  const stamp = drawAt(rec, 929, 678, 0);
  assert.ok(stamp, '929:0 stamp painted at (678, 0)');
  const closeIndex = rec.draws.findIndex((draw) => draw.args[0]?.setNo === 22
    && draw.args[1] === 851 && draw.args[2] === 0);
  assert.ok(closeIndex >= 0, '22:23 close X painted at (851, 0)');
  assert.ok(rec.draws.indexOf(stamp) < closeIndex, '929:0 paints before 22:23 close X');
  assert.equal(closeIndex, rec.draws.length - 1, '22:23 close X is the last sprite');
  assert.ok(dataOrder(seen, 929, 0) < dataOrder(seen, 22, 23), '929:0 data before 22:23 data');
}

const EXTRA_KEYS = ['ending', 'achievement', 'artwork', 'soundtrack'];
const HEADER_SETS = [466, 467, 469, 468];
const HUB_PANELS = ['EndingBtn', 'AchievementBtn', 'ArtworkBtn', 'SoundBtn'];
const HUB_RECTS = [
  { x: 207, y: 225, w: 140, h: 140 },
  { x: 380, y: 225, w: 140, h: 140 },
  { x: 557, y: 225, w: 140, h: 140 },
  { x: 724, y: 225, w: 140, h: 140 },
];

/** Synthetic `createRoP5ExtraView`-shaped view (screens.js Extra model). */
function fakeExtraView(activeCategory, selected, opts = {}) {
  const hub = opts.hub === true;
  const playing = opts.playing === true;
  const locked = { title: null, description: null, unlocked: false };
  const categories = [
    {
      category: 0, label: '엔딩', unlocked: 1, total: 2,
      items: [
        { id: 0, title: '엔딩 A', description: '엔딩 설명 문장', unlocked: true },
        { id: 1, ...locked },
      ],
    },
    {
      category: 1, label: '도전과제', unlocked: 1, total: 2,
      items: [
        { id: 0, title: '첫 도전', description: '도전과제 설명 문장', unlocked: true },
        { id: 1, ...locked },
      ],
    },
    {
      category: 2, label: '아트워크', unlocked: 1, total: 2,
      items: [
        { id: 0, title: '일러스트 1', description: '아트워크 설명 문장', unlocked: true, imgSet: 572 },
        { id: 1, ...locked },
      ],
    },
    {
      category: 3, label: '사운드트랙', unlocked: 1, total: 2,
      items: [
        { id: 0, title: '메인 테마', description: '사운드트랙 설명 문장', unlocked: true, bgmId: 1 },
        { id: 1, ...locked },
      ],
    },
  ];
  const artItem = categories[2].items[selected] ?? null;
  let fullscreenArtwork = null;
  if (opts.fullscreenArtwork !== undefined) {
    fullscreenArtwork = opts.fullscreenArtwork;
  } else if (opts.fullscreen === true) {
    fullscreenArtwork = { spriteSetNo: artItem?.imgSet ?? null, title: artItem?.title ?? '', idx: selected };
  }
  return {
    categories, activeCategory, selected, page: 0, pageSize: 2,
    hub,
    formId: hub ? 48 : 49 + activeCategory,
    menu: hub ? 'hub' : EXTRA_KEYS[activeCategory],
    playingIndex: playing ? selected : -1,
    playingBgmId: playing ? 1 : null,
    playing,
    bgmPlaying: playing,
    fullscreen: opts.fullscreen === true,
    artworkFullscreen: opts.artworkFullscreen === true,
    fullscreenArtwork,
  };
}

/** `rop5ExtraRows`-shaped rows pinned to known rects (960x640 surface). */
function rowsFor(view) {
  const rows = [];
  if (view.hub === true) {
    view.categories.forEach((cat, index) => {
      rows.push({
        id: cat.category, kind: 'medallion', panel: HUB_PANELS[index],
        category: cat.category, key: cat.key, formId: 49 + cat.category,
        label: `${cat.label} ${cat.unlocked}/${cat.total}`,
        unlockedCount: cat.unlocked, totalCount: cat.total,
        reg: 10 + index, rect: { ...HUB_RECTS[index] },
      });
    });
    rows.push({
      id: 'cancel', kind: 'cancel', panel: 'ExtraCancel', label: '닫기',
      reg: 999, rect: { x: 830, y: 0, w: 130, h: 130 },
    });
    return rows;
  }
  const cat = view.categories[view.activeCategory];
  cat.items.forEach((item, idx) => {
    rows.push({
      id: idx, kind: 'item', panel: `ExtraItem_${idx}`,
      unlocked: item.unlocked,
      title: item.unlocked ? item.title : null,
      label: item.unlocked ? (item.title ?? `항목 ${idx + 1}`) : '잠김',
      description: item.unlocked ? item.description : null,
      condition: item.condition ?? null,
      artwork: item.unlocked ? item.artwork : null,
      selected: idx === view.selected,
      playing: view.activeCategory === 3 && view.playing === true && view.playingIndex === idx,
      imgSet: item.imgSet,
      bgmId: item.bgmId,
      rect: { x: 0, y: 100 + idx * 80, w: 960, h: 80 },
    });
  });
  rows.push({ id: 'prev', kind: 'prev', panel: 'ExtraPrev', label: '이전', disabled: true, rect: { x: 0, y: 540, w: 320, h: 100 } });
  rows.push({ id: 'cancel', kind: 'cancel', panel: 'ExtraCancel', label: '뒤로', rect: { x: 320, y: 540, w: 320, h: 100 } });
  rows.push({ id: 'next', kind: 'next', panel: 'ExtraNext', label: '다음', disabled: false, rect: { x: 640, y: 540, w: 320, h: 100 } });
  return rows;
}

function extraFrame(view) {
  const spriteOps = ROP5_FORM48_HYDRATION.sprites.map((sprite, i) => spr(
    sprite.set, sprite.data, (i * 37) % 800, (i * 53) % 400, sprite.panel ?? null,
  ));
  return { screen: 'extra', formId: 48, buttons: rowsFor(view), vmView: view, spriteOps };
}

function assertNoWireframes(rec) {
  for (const fill of rec.fills) {
    assert.notEqual(fill.style, '#162236', 'no #162236 wireframe fill');
    assert.ok(!String(fill.style).includes('22, 34, 54'), `wireframe fill ${fill.style}`);
  }
  assert.ok(!rec.fills.some((fill) => fill.x === 0 && fill.y === 0 && fill.h === 50),
    'no fake 50px header bar');
}

function assertNoSyntheticPanel(rec) {
  assert.ok(rec.fills.every((fill) => fill.style === '#000000' || fill.style === '#00436f'),
    'only navy wash / fullscreen dim fills, no synthetic detail plate');
  assert.ok(!rec.fills.some((fill) => fill.style === 'rgba(10, 14, 20, 0.94)'),
    'no synthetic detail-plate fill');
}

function assertNavyWash(rec) {
  assert.ok(rec.fills.length >= 1, 'navy wash painted');
  assert.equal(rec.fills[0].style, '#00436f', 'navy wash colour');
  assert.ok(Math.abs(rec.fills[0].alpha - 128 / 255) < 1e-9, 'navy wash alpha 128/255');
  assert.deepEqual(
    { x: rec.fills[0].x, y: rec.fills[0].y, w: rec.fills[0].w, h: rec.fills[0].h },
    { x: 0, y: 0, w: 960, h: 640 },
    'navy wash covers the full surface',
  );
}

test('wave3-extra: FORM48 hydration carries 470:0, 22:*, 465:* and required sets', () => {
  const pairs = ROP5_FORM48_HYDRATION.sprites.map((sprite) => `${sprite.set}:${sprite.data}`);
  const expected = [
    ['470:0', 'form-background', undefined],
    ['22:0', 'form-rail', undefined],
    ['465:0', 'form-header', undefined],
    ['22:23', 'form-cancel', 'ExtraCancel'],
    ['465:43', 'form-banner', undefined],
    ['465:3', 'form-card', 'EndingBtn'],
    ['465:7', 'form-card', 'AchievementBtn'],
    ['465:11', 'form-card', 'ArtworkBtn'],
    ['465:15', 'form-card', 'SoundBtn'],
    ['465:31', 'form-card', 'EndingBtn'],
    ['465:34', 'form-card', 'AchievementBtn'],
    ['465:37', 'form-card', 'ArtworkBtn'],
    ['465:40', 'form-card', 'SoundBtn'],
    ['465:19', 'form-card', 'EndingBtn'],
    ['465:22', 'form-card', 'AchievementBtn'],
    ['465:25', 'form-card', 'ArtworkBtn'],
    ['465:28', 'form-card', 'SoundBtn'],
  ];
  for (const [pair, role, panel] of expected) {
    assert.ok(pairs.includes(pair), `missing sprite ${pair}`);
    const entry = ROP5_FORM48_HYDRATION.sprites.find((s) => `${s.set}:${s.data}` === pair);
    assert.equal(entry.role, role, `${pair} role`);
    assert.equal(entry.panel, panel, `${pair} panel`);
  }
  assert.deepEqual(
    [...ROP5_FORM48_HYDRATION.panels],
    ['pnlBG', 'pnlTitle', 'EndingBtn', 'AchievementBtn', 'ArtworkBtn', 'SoundBtn'],
  );
  assert.deepEqual([...ROP5_FORM48_HYDRATION.hideSets], [30]);
  assert.deepEqual(
    [...ROP5_EXTRA_REQUIRED_SETS],
    [22, 30, 72, 263, 465, 466, 467, 468, 469, 470, 929],
  );
  assert.ok(Object.isFrozen(ROP5_FORM48_HYDRATION));
  assert.ok(Object.isFrozen(ROP5_FORM48_HYDRATION.panels));
  assert.ok(Object.isFrozen(ROP5_FORM48_HYDRATION.sprites));
  assert.ok(Object.isFrozen(ROP5_FORM48_HYDRATION.hideSets));
  assert.ok(Object.isFrozen(ROP5_EXTRA_REQUIRED_SETS));
});

test('wave3-extra: Form 48 hub paints 470:0 + navy wash, close X, then native Z-order', () => {
  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(0, -1, { hub: true });
  const painted = paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, recordingAssets(seen));
  assert.ok(painted > 0, 'hub sprites painted');

  assertNavyWash(rec);
  assert.equal(rec.fills.length, 1, 'hub paints only the navy wash fill');
  assert.equal(seenData(seen, 72).length, 0, 'native Extra never paints SET_72');
  assert.equal(rec.scales.length, 0, 'no scaled SET_72 panorama');
  assert.ok(seenData(seen, 470).includes(0), '470:0 painted');
  assert.equal(rec.draws[0].args[0]?.setNo, 470, '470:0 is the first sprite');
  assert.equal(rec.draws[0].args[1], -159, '470 sprite x');
  assert.equal(rec.draws[0].args[2], -79, '470 sprite y');

  for (const pair of [[470, 0], [22, 0], [22, 23], [465, 0], [465, 43], [465, 3], [465, 7], [465, 11], [465, 15],
    [465, 31], [465, 34], [465, 37], [465, 40], [465, 19], [465, 22], [465, 25], [465, 28]]) {
    assert.ok(seenData(seen, pair[0]).includes(pair[1]), `${pair[0]}:${pair[1]} painted`);
  }
  assert.ok(dataOrder(seen, 22, 23) < dataOrder(seen, 465, 31), 'close X 22:23 before top numerals');
  assert.ok(dataOrder(seen, 465, 31) < dataOrder(seen, 465, 3), 'top numerals before medallions');
  assert.ok(dataOrder(seen, 465, 3) < dataOrder(seen, 465, 19), 'medallions before baked titles');
  assert.ok(dataOrder(seen, 465, 19) < dataOrder(seen, 22, 0), 'titles before left rail at the end');
  assert.ok(dataOrder(seen, 22, 0) < dataOrder(seen, 465, 0), 'rail before header 465:0');
  assert.ok(drawAt(rec, 22, 851, 0), 'close X at (851, 0)');
  assert.ok(drawAt(rec, 465, 326, 565), 'bottom plate 465:43 at (326, 565)');
  const draws465 = rec.draws.filter((draw) => draw.args[0]?.setNo === 465);
  assert.equal(draws465.length, 14, '465 header + banner + medallions + top numerals + titles painted');
  assert.ok(draws465.every((draw) => draw.alpha === 1), 'hub art stays at full brightness');
  assert.ok(!rec.draws.some((draw) => Math.abs(draw.alpha - 0.16) < 1e-9), 'no port-era medallion dimming');

  // Exact `1_47.bin` register geometry (regs 6/9/12/15, 46/49/52/55).
  const pos465 = draws465.map((draw) => [draw.args[1], draw.args[2]]);
  for (const [x, y] of [[207, 225], [380, 225], [557, 225], [724, 225]]) {
    assert.ok(pos465.some(([px, py]) => px === x && py === y), `medallion at (${x}, ${y})`);
  }
  for (const x of [159, 332, 509, 676]) {
    assert.ok(pos465.some(([px, py]) => px === x && py === 189), `top numeral at (${x}, 189)`);
  }
  for (const x of [210, 353, 552, 698]) {
    assert.ok(pos465.some(([px, py]) => px === x && py === 376), `baked title at (${x}, 376)`);
  }

  // Titles are baked sprites; hub text is the two-colour progress pair.
  const texts = rec.texts.map((entry) => entry.text);
  assert.deepEqual(texts, ['엑스트라 달성도', '50% (4/8)'], 'unpadded two-part progress text');
  assert.equal(rec.texts[0].style, '#0c84c8', 'progress label colour');
  assert.equal(rec.texts[1].style, '#84e4f5', 'progress value colour');
  assert.ok(!texts.includes('엔딩 A'), 'hub does not paint category item titles');
  assertNoWireframes(rec);

  // Bitmap 507 counters at the native fixed starts (y=411).
  const counterSeen = [];
  const counterRec = recordingCtx();
  const digits = { img: 'digits507' };
  const slash = { img: 'slash507' };
  const counterAssets = recordingAssets(counterSeen, {
    imageAt: (setNo, idx) => {
      if (setNo === 507 && idx === 13) return { w: 110, h: 21, drawable: digits };
      if (setNo === 507 && idx === 14) return { w: 11, h: 21, drawable: slash };
      return null;
    },
  });
  paintRoP5Extra(counterRec.ctx, extraFrame(fakeExtraView(0, -1, { hub: true })), PLAN, counterAssets);
  const digitDraws = counterRec.draws.filter((draw) => draw.args[0] === digits);
  assert.equal(digitDraws.length, 16, 'four 2-digit runs (unlocked + total per category)');
  const slashDraws = counterRec.draws.filter((draw) => draw.args[0] === slash);
  assert.equal(slashDraws.length, 4, 'one 507:14 slash per category');
  const firstDigitX = [252, 422, 596, 763];
  for (let category = 0; category < 4; category += 1) {
    const first = digitDraws[category * 4];
    assert.equal(first.args[5], firstDigitX[category], `counter ${category} native start`);
    assert.equal(first.args[6], 411, `counter ${category} y`);
    assert.equal(slashDraws[category].args[1], firstDigitX[category] + 22, `slash ${category} x`);
    assert.equal(slashDraws[category].args[2], 411, `slash ${category} y`);
  }

  // Native trace counts: unlocked stays 2 digits even when total is 3 digits.
  const nativeRec = recordingCtx();
  const nativeView = fakeExtraView(0, -1, { hub: true });
  nativeView.categories.forEach((cat, index) => {
    cat.unlocked = 2;
    cat.total = [55, 47, 113, 39][index];
  });
  paintRoP5Extra(nativeRec.ctx, extraFrame(nativeView), PLAN, recordingAssets([], {
    imageAt: (setNo, idx) => {
      if (setNo === 507 && idx === 13) return { w: 110, h: 21, drawable: digits };
      if (setNo === 507 && idx === 14) return { w: 11, h: 21, drawable: slash };
      return null;
    },
  }));
  const artworkCounter = nativeRec.draws
    .filter((draw) => draw.args[0] === digits && draw.args[6] === 411 && draw.args[5] >= 590 && draw.args[5] < 700)
    .sort((a, b) => a.args[5] - b.args[5])
    .map((draw) => String(Math.round(draw.args[1] / 11))).join('');
  assert.equal(artworkCounter, '02113', 'artwork counter is 02/113');
  const nativeSlashes = nativeRec.draws.filter((draw) => draw.args[0] === slash);
  assert.equal(nativeSlashes[2].args[1], 618, 'artwork slash at 618');
  assert.deepEqual(nativeRec.texts.map((entry) => entry.text),
    ['엑스트라 달성도', '3% (8/254)'], 'native progress pair');

  // Unread badges: SET_30 art at y=225 + cropped 32:1 digits at y=243.
  const badgeSeen = [];
  const badgeRec = recordingCtx();
  const badgeView = fakeExtraView(0, -1, { hub: true });
  badgeView.categories.forEach((cat, index) => { cat.unread = [2, 15, 120, 1][index]; });
  const badgeDrawable = { img: 'badge32' };
  const badgeAssets = recordingAssets(badgeSeen, {
    imageAt: (setNo, idx) => (setNo === 32 && idx === 1 ? { w: 110, h: 16, drawable: badgeDrawable } : null),
  });
  paintRoP5Extra(badgeRec.ctx, extraFrame(badgeView), PLAN, badgeAssets);
  const badgeX = [306, 479, 656, 823];
  assert.deepEqual(
    badgeRec.draws.filter((d) => d.args[0]?.setNo === 30).map((d) => [d.args[1], d.args[2]]),
    badgeX.map((x) => [x, 225]),
    '30:* unread art at native badge x y=225',
  );
  assert.deepEqual([...seenData(badgeSeen, 30)].sort(), [0, 1, 1, 2], 'badge cuts for 2/15/120/1 unread');
  const badgeDigitDraws = badgeRec.draws.filter((d) => d.args[0] === badgeDrawable);
  assert.ok(badgeDigitDraws.every((draw) => draw.args.length >= 9), 'badge digits are all cropped');
  assert.ok(badgeDigitDraws.every((draw) => draw.args[3] === 11 && draw.args[4] === 16),
    'badge digits cropped to 11x16, never the uncropped 110x16 strip');
  assert.equal(digitText(badgeRec, badgeDrawable, 11, 243), '2151201',
    'badge digit runs for 2/15/120/1 at y=243');
  assert.equal(badgeDigitDraws.filter((draw) => draw.args[5] === 328).length, 1,
    'single-digit badge starts at badgeX+22 (328)');
  assert.equal(badgeDigitDraws.filter((draw) => draw.args[5] === 845).length, 1,
    'single-digit badge starts at badgeX+22 (845)');

  // A bare frame48 (no view at all) is still the hub.
  const bareSeen = [];
  paintRoP5Extra(recordingCtx().ctx, { screen: 'extra', formId: 48, buttons: [] }, PLAN, recordingAssets(bareSeen));
  assert.ok(seenData(bareSeen, 465).includes(3), 'bare formId 48 paints hub medallions');
  assert.equal(seenData(bareSeen, 466).length, 0, 'bare formId 48 paints no sub-form');

  assert.equal(paintRoP5Extra(null, extraFrame(view), PLAN, recordingAssets([])), 0);
  assert.equal(paintRoP5Extra(recordingCtx().ctx, null, PLAN, recordingAssets([])), 0);
});

test('wave3-extra: frame48 + extraView sub-forms render SET_466..469, never the hub', () => {
  const subforms = [
    { category: 0, setNo: 466, sidebar: 6, data: [0, 6, 45], title: '엔딩 A' },
    { category: 1, setNo: 467, sidebar: 6, data: [0, 6, 9], title: '첫 도전' },
    { category: 2, setNo: 469, sidebar: 3, data: [0, 3], title: '일러스트 1' },
    { category: 3, setNo: 468, sidebar: 3, data: [0, 3], title: '메인 테마' },
  ];
  for (const def of subforms) {
    const seen = [];
    const rec = recordingCtx();
    const painted = paintRoP5Extra(
      rec.ctx, extraFrame(fakeExtraView(def.category, -1)), PLAN, recordingAssets(seen),
    );
    assert.ok(painted > 0, `category ${def.category} paints`);
    assertNavyWash(rec);
    assert.equal(seenData(seen, 72).length, 0, 'sub-form never paints SET_72');
    for (const dataIdx of def.data) {
      assert.ok(seenData(seen, def.setNo).includes(dataIdx), `${def.setNo}:${dataIdx} painted`);
    }
    assert.equal(countData(seen, 22, 6), 0, 'no up arrow at page 0');
    assert.equal(countData(seen, 22, 10), 0, 'no down arrow when only 2 items (fake)');
    assert.ok(drawAt(rec, def.setNo, 0, -63), `${def.setNo}:${def.sidebar} left sidebar at (0, -63)`);
    if (def.category <= 1) {
      assert.ok(drawAt(rec, def.setNo, 379, 25), `${def.setNo} right list panel at (379, 25)`);
      assert.equal(countData(seen, def.setNo, def.category === 0 ? 9 : 12), 0,
        'no callout detail before an item is selected');
    } else {
      assert.ok(drawAt(rec, 22, 340, 90), '22:14 list panel at (340, 90)');
    }
    assert.ok(seenData(seen, 22).includes(23), '22:23 close X kept on every sub-form');
    assert.ok(drawAt(rec, 22, 851, 0), '22:23 close X at (851, 0)');
    assert.ok(dataOrder(seen, 22, 23) < dataOrder(seen, def.setNo, def.sidebar),
      'sidebar/rail/header draw after the close X, on top at the end');
    assert.ok(seenData(seen, 470).includes(0), '470:0 vignette reused by sub-form');
    assert.ok(seenData(seen, 22).includes(0), '22:0 rail reused by sub-form');
    assert.equal(seenData(seen, 929).length, 0, 'list view paints no 929:0 stamp');
    const requested = seen.filter((entry) => entry.type === 'requestSet').map((entry) => entry.setNo);
    for (const setNo of [470, 22, def.setNo]) {
      assert.ok(requested.includes(setNo), `requestSet(${setNo})`);
    }
    assert.ok(!seenData(seen, 465).length, 'sub-form does not paint the Form 48 hub medallions');
    if (def.category === 3) {
      assert.equal(countData(seen, 468, 6), 1, 'rest jukebox 468:6 always drawn when stopped');
      assert.equal(countData(seen, 468, 7), 0, 'playing jukebox 468:7 omitted when stopped');
    }
    assert.ok(rec.texts.some((entry) => entry.text === def.title), 'sub-form item rows paint');
    assertNoWireframes(rec);
    assertNoSyntheticPanel(rec);
  }

  // The live router shape: frame.formId stays 48, extraView carries the sub-form.
  for (let category = 0; category < 4; category += 1) {
    const seen = [];
    const rec = recordingCtx();
    const view = fakeExtraView(category, 0);
    const frame = { screen: 'extra', formId: 48, extraView: view, buttons: [] };
    paintRoP5Extra(rec.ctx, frame, PLAN, recordingAssets(seen));
    assert.ok(seenData(seen, HEADER_SETS[category]).includes(0),
      `frame48+extraView category ${category} paints SET_${HEADER_SETS[category]}:0`);
    assert.equal(seenData(seen, 465).length, 0,
      `frame48+extraView category ${category} is not trapped on the hub`);
  }

  // Direct formId 49..52 frames (no view) resolve to their own sub-form.
  for (let formId = 49; formId <= 52; formId += 1) {
    const seen = [];
    paintRoP5Extra(recordingCtx().ctx, { screen: 'extra', formId, buttons: [] }, PLAN, recordingAssets(seen));
    assert.ok(seenData(seen, HEADER_SETS[formId - 49]).includes(0), `direct form ${formId} header`);
    assert.equal(seenData(seen, 465).length, 0, `direct form ${formId} is not the hub`);
  }
});

const CG_DRAWABLE = { setNo: 572, idx: 0, img: 'cg' };

test('wave3-extra: artwork fullscreen unwraps imageAt {w,h,drawable} without throwing', () => {
  const seen = [];
  const rec = recordingCtx();
  const assets = recordingAssets(seen, {
    nullSets: [572],
    imageAt: (setNo, idx) => (setNo === 572 && idx === 0 ? { w: 640, h: 480, drawable: CG_DRAWABLE } : null),
  });
  let painted = 0;
  assert.doesNotThrow(() => {
    painted = paintRoP5Extra(rec.ctx, extraFrame(fakeExtraView(2, 0, { fullscreen: true })), PLAN, assets);
  });
  assert.ok(painted > 0, 'fullscreen CG painted');

  assert.ok(seen.some((entry) => entry.type === 'requestSet' && entry.setNo === 572), 'requestSet(572)');
  assert.ok(
    seen.some((entry) => entry.type === 'requestImage' && entry.setNo === 572 && entry.idx === 0),
    'requestImage(572, 0)',
  );
  const cgDraw = rec.draws.find((draw) => draw.args[0] === CG_DRAWABLE);
  assert.ok(cgDraw, 'CG drawable drawn aspect-fitted');
  assert.ok(cgDraw.args[3] > 0 && cgDraw.args[4] > 0, 'CG draw size positive');
  assert.ok(Math.abs(cgDraw.args[3] / cgDraw.args[4] - 640 / 480) < 0.02, 'CG aspect preserved');
  assert.ok(Math.abs(cgDraw.args[1] + cgDraw.args[3] / 2 - 480) < 1, 'CG centred horizontally');

  assertNoSyntheticPanel(rec);
  assert.equal(rec.fills.length, 1, 'only the fullscreen dim fill (no base wash in fullscreen)');
  assert.equal(rec.fills[0].alpha, 0.9, 'fullscreen dim alpha');
  assert.equal(rec.texts.length, 0, 'fullscreen paints no synthetic detail text');
  assertStampBeforeClose(rec, seen);
  assertNoWireframes(rec);
});

test('wave3-extra: artwork fullscreen also paints through spriteSet(572), center-anchored', () => {
  const seen = [];
  const rec = recordingCtx();
  const painted = paintRoP5Extra(
    rec.ctx, extraFrame(fakeExtraView(2, 0, { fullscreen: true })), PLAN, recordingAssets(seen),
  );
  assert.ok(painted > 0);
  assert.ok(seen.some((entry) => entry.type === 'requestSet' && entry.setNo === 572), 'requestSet(572)');
  assert.ok(seenData(seen, 572).includes(0), '572:0 sprite painted');
  assert.ok(
    !seen.some((entry) => entry.type === 'requestImage' && entry.setNo === 572),
    'sprite path wins over imageAt',
  );
  const cgDraw = drawAt(rec, 572, 480, 320);
  assert.ok(cgDraw, '572:0 centre-anchored at (480, 320)');
  assertNoSyntheticPanel(rec);
  assertStampBeforeClose(rec, seen);
  assertNoWireframes(rec);
});

test('wave3-extra: artwork falls back to the row imgSet when the item carries none', () => {
  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(2, 0, { fullscreen: true });
  delete view.categories[2].items[0].imgSet;
  view.fullscreenArtwork = null;
  const frame = extraFrame(view);
  frame.buttons.find((button) => button.panel === 'ExtraItem_0').imgSet = 585;
  const assets = recordingAssets(seen, {
    nullSets: [585],
    imageAt: (setNo) => (setNo === 585 ? { w: 320, h: 240, drawable: { img: 'cg585' } } : null),
  });
  let painted = 0;
  assert.doesNotThrow(() => {
    painted = paintRoP5Extra(rec.ctx, frame, PLAN, assets);
  });
  assert.ok(painted > 0);
  assert.ok(seen.some((entry) => entry.type === 'requestSet' && entry.setNo === 585), 'requestSet(btn.imgSet)');
  const cgDraw = rec.draws.find((draw) => draw.args[0]?.img === 'cg585');
  assert.ok(cgDraw, 'row CG drawn');
  assert.ok(Math.abs(cgDraw.args[3] / cgDraw.args[4] - 320 / 240) < 0.02, 'row CG aspect preserved');
  assertNoSyntheticPanel(rec);
  assertStampBeforeClose(rec, seen);
});

test('wave3-extra: Form 52 soundtrack paints jukebox 468:6/7 + native rows, live and headless', () => {
  for (const playing of [false, true]) {
    for (const live of [true, false]) {
      const seen = [];
      const rec = recordingCtx();
      const painted = paintRoP5Extra(
        rec.ctx, extraFrame(fakeExtraView(3, 0, { playing })), PLAN,
        live ? recordingAssets(seen) : null,
      );
      const mode = `${playing ? 'playing' : 'stopped'} ${live ? 'live' : 'headless'}`;
      assert.ok(painted > 0, `soundtrack rows painted (${mode})`);
      const title = rec.texts.find((entry) => entry.text === '메인 테마');
      assert.ok(title, `soundtrack title (${mode})`);
      assert.equal(title.x, 510, `track row text x (${mode})`);
      assert.equal(title.style, playing ? '#ffffff' : '#01c2ee', `native ${playing ? 'playing' : 'unlocked'} row colour (${mode})`);
      assert.ok(!rec.texts.some((entry) => entry.text.includes('재생 중')), `no synthetic status (${mode})`);
      assert.ok(!rec.texts.some((entry) => entry.text === '사운드트랙 설명 문장'),
        `no synthetic detail description (${mode})`);
      assertNoSyntheticPanel(rec);
      if (live) {
        assert.equal(rec.fills.length, 1, `only the navy wash fill (${mode})`);
        assert.equal(rec.fills[0].style, '#00436f', `navy wash (${mode})`);
        const cut = playing ? 7 : 6;
        assert.ok(seenData(seen, 468).includes(cut), `jukebox 468:${cut} painted (${mode})`);
        assert.ok(!seenData(seen, 468).includes(playing ? 6 : 7), `other jukebox cut skipped (${mode})`);
        assert.ok(drawAt(rec, 468, 0, 540), `jukebox equalizer at (0, 540) (${mode})`);
        assert.ok(
          seen.some((entry) => entry.type === 'requestSet' && entry.setNo === 468),
          `requestSet(468) (${mode})`,
        );
        assert.ok(drawAt(rec, 22, 851, 0), `close X at (851, 0) (${mode})`);
      } else {
        assert.equal(rec.draws.length, 0, `headless mode draws no sprites (${mode})`);
        assert.equal(seen.length, 0, `headless mode resolves no sprite sets (${mode})`);
        assert.equal(rec.fills.length, 0, `no navy wash without live assets (${mode})`);
      }
      assertNoWireframes(rec);
    }
  }
});

test('wave3-extra: locked selection opens no CG/detail and keeps the masked identity', () => {
  const seen = [];
  const rec = recordingCtx();
  const painted = paintRoP5Extra(rec.ctx, extraFrame(fakeExtraView(3, 1)), PLAN, recordingAssets(seen));
  assert.ok(painted > 0);
  const texts = rec.texts.map((entry) => entry.text);
  assert.ok(texts.includes('??????'), 'locked row stays masked as ??????');
  assert.ok(!texts.includes('???'), 'locked row is not the old 3-mark mask');
  assert.ok(!texts.includes('잠김'), 'locked row is not labelled 잠김');
  const lockedRow = rec.texts.find((entry) => entry.text === '??????');
  assert.equal(lockedRow.style, '#7d7d7d', 'locked row colour');
  assertNoSyntheticPanel(rec);
  assert.equal(rec.fills.length, 1, 'only the navy wash fill');
  assertNoWireframes(rec);

  const artSeen = [];
  const artRec = recordingCtx();
  const artView = fakeExtraView(2, 1, { fullscreen: true });
  artView.categories[2].items[1].imgSet = 572;
  paintRoP5Extra(artRec.ctx, extraFrame(artView), PLAN, recordingAssets(artSeen));
  assert.equal(seenData(artSeen, 572).length, 0, 'locked artwork opens no fullscreen CG');
  assert.equal(seenData(artSeen, 929).length, 0, 'locked artwork paints no stamp');
  assert.ok(drawAt(artRec, 22, 851, 0), 'locked fullscreen still paints the close X');
  assertNoSyntheticPanel(artRec);
});

test('wave3-extra: item rows stay in their native column clear of the sidebar and bubble', () => {
  for (let category = 0; category < 4; category += 1) {
    for (const selected of [-1, 0]) {
      const seen = [];
      const rec = recordingCtx();
      paintRoP5Extra(rec.ctx, extraFrame(fakeExtraView(category, selected)), PLAN, recordingAssets(seen));
      const minRowX = category <= 1 ? 580 : 510;
      const rows = rec.texts.filter((entry) => entry.x >= minRowX);
      assert.ok(rows.length > 0, `category ${category} item rows painted`);
      for (const entry of rows) {
        assert.ok(entry.x >= 150, `category ${category} item row text at x=${entry.x} clear of sidebar`);
        assert.ok(entry.x >= minRowX, `category ${category} item row text at x=${entry.x} in native list`);
      }
      if (category <= 1) {
        const bubble = rec.texts.filter((entry) => entry.x < minRowX);
        if (selected < 0) {
          assert.equal(bubble.length, 0, `category ${category} no detail bubble before selection`);
        } else {
          assert.ok(bubble.length > 0, `category ${category} detail bubble texts painted`);
          assert.ok(bubble.every((entry) => entry.x >= 122 && entry.x <= 430),
            `category ${category} bubble texts inside the left callout`);
        }
      }
    }
  }
});

test('wave3-extra: sub-forms omit the up arrow at page 0 and show the native down arrow', () => {
  const sevenItems = () => Array.from({ length: 7 }, (_, i) => ({
    id: i, title: `항목 ${i + 1}`, description: '설명', unlocked: i < 2,
  }));
  for (let category = 0; category < 4; category += 1) {
    const arrowX = category <= 1 ? 614 : 622;
    for (const page of [0, 1]) {
      const seen = [];
      const rec = recordingCtx();
      const view = fakeExtraView(category, 0);
      view.categories[category].items = sevenItems();
      view.categories[category].unlocked = 2;
      view.categories[category].total = 7;
      view.page = page;
      paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, recordingAssets(seen));
      const mode = `${category} page ${page}`;
      assert.equal(countData(seen, 22, 6), page > 0 ? 1 : 0, `up arrow (${mode})`);
      assert.equal(countData(seen, 22, 10), page === 0 ? 1 : 0, `down arrow (${mode})`);
      assert.equal(countData(seen, 466, 24) + countData(seen, 466, 28), 0, `no 466 arrows (${mode})`);
      assert.equal(countData(seen, 467, 27) + countData(seen, 467, 31), 0, `no 467 arrows (${mode})`);
      if (page === 0) {
        assert.ok(drawAt(rec, 22, arrowX, 460), `22:10 down arrow at (${arrowX}, 460) (${mode})`);
      } else {
        assert.ok(drawAt(rec, 22, arrowX, 98), `22:6 up arrow at (${arrowX}, 98) (${mode})`);
      }
    }
    // Two-item lists paint no arrows at all.
    const seen = [];
    paintRoP5Extra(recordingCtx().ctx, extraFrame(fakeExtraView(category, -1)), PLAN, recordingAssets(seen));
    assert.equal(countData(seen, 22, 6) + countData(seen, 22, 10), 0,
      `no arrows for a 2-item list (category ${category})`);
  }
});

test('wave3-extra: Form 51 list view paints no 929:0 stamp; fullscreen stamp precedes close X', () => {
  for (const selected of [-1, 0]) {
    const seen = [];
    const rec = recordingCtx();
    paintRoP5Extra(rec.ctx, extraFrame(fakeExtraView(2, selected)), PLAN, recordingAssets(seen));
    assert.equal(seenData(seen, 929).length, 0, `list view (selected ${selected}) paints no 929 stamp`);
    assert.ok(!drawAt(rec, 929, 678, 0), 'list view has no stamp draw at (678, 0)');
    assert.ok(drawAt(rec, 22, 851, 0), 'list view still paints the close X');
  }
  const seen = [];
  const rec = recordingCtx();
  paintRoP5Extra(rec.ctx, extraFrame(fakeExtraView(2, 0, { fullscreen: true })), PLAN, recordingAssets(seen));
  assertStampBeforeClose(rec, seen);
});

test('wave3-extra: staged duplicate arrows do not duplicate; list view paints no stamp', () => {
  for (const selected of [-1, 0]) {
    const seen = [];
    const rec = recordingCtx();
    const view = fakeExtraView(2, selected);
    const frame = extraFrame(view);
    frame.spriteOps = [
      spr(469, 0, 0, 0),
      spr(22, 6, 218, 97),
      spr(22, 10, 218, 475),
      spr(22, 6, 622, 98),
      spr(22, 10, 622, 460),
      spr(929, 0, 678, 0),
      spr(22, 23, 851, 0),
    ];
    paintRoP5Extra(rec.ctx, frame, PLAN, recordingAssets(seen));
    const arrows = seenData(seen, 22);
    assert.equal(arrows.filter((dataIdx) => dataIdx >= 6 && dataIdx <= 9).length, 0,
      'no up arrow at page 0, staged arrows ignored');
    assert.equal(arrows.filter((dataIdx) => dataIdx >= 10 && dataIdx <= 13).length, 0,
      'no down arrow for a 2-item list, staged arrows ignored');
    assert.equal(seenData(seen, 929).length, 0, 'staged stamp never paints in list view');
    assert.ok(!drawAt(rec, 929, 678, 0), 'no stamp draw in list view');
    assert.ok(drawAt(rec, 22, 851, 0), 'close X still paints in list view');
    const arrowAt = (x, y) => rec.draws.some((draw) => draw.args[0]?.setNo === 22
      && draw.args[1] === x && draw.args[2] === y);
    assert.ok(!arrowAt(218, 97) && !arrowAt(218, 475), 'no folder-rail arrows at (218, *)');
    assert.ok(!arrowAt(622, 98) && !arrowAt(622, 460), 'staged right-column arrows never paint');
  }
});

test('wave3-extra: Form 49/50 detail paints inside the left native speech bubble', () => {
  const cases = [
    { category: 0, title: '엔딩 A', desc: '엔딩 설명 문장', callout: [466, 9], sidebar: [466, 6] },
    { category: 1, title: '첫 도전', desc: '도전과제 설명 문장', callout: [467, 12], sidebar: [467, 6] },
  ];
  for (const entry of cases) {
    const seen = [];
    const rec = recordingCtx();
    const view = fakeExtraView(entry.category, 0);
    paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, recordingAssets(seen));
    assertNoSyntheticPanel(rec);
    assert.ok(!rec.fills.some((fill) => fill.x === 557), `category ${entry.category} leaves right list clear`);
    assert.equal(countData(seen, entry.callout[0], entry.callout[1]), 1,
      `category ${entry.category} native callout sprite painted once`);
    assert.equal(countData(seen, entry.sidebar[0], entry.sidebar[1]), 1,
      `category ${entry.category} left sidebar badge painted once`);
    assert.ok(drawAt(rec, entry.sidebar[0], 0, -63),
      `category ${entry.category} sidebar at (0, -63)`);
    assert.ok(drawAt(rec, entry.callout[0], 61, 79),
      `category ${entry.category} callout at (61, 79)`);
    if (entry.category === 0) {
      assert.equal(countData(seen, 466, 40), 1, 'replay rest is 466:40');
      assert.ok(drawAt(rec, 466, 184, 373), 'replay button at (184, 373)');
      assert.equal(countData(seen, 466, 32) + countData(seen, 466, 35) + countData(seen, 466, 36), 0,
        'old replay codes 466:32/35/36 never paint');
    }
    if (entry.category === 1) {
      assert.equal(countData(seen, 467, 9), 1, '467:9 is the achievement right list panel');
      assert.equal(countData(seen, 467, 12), 1, '467:12 is the achievement callout');
    }
    const title = rec.texts.find((text) => text.text === entry.title
      && text.style === '#01c2ee' && text.x >= 122 && text.x <= 430);
    assert.ok(title, `category ${entry.category} title inside left bubble`);
    const desc = rec.texts.find((text) => text.text === entry.desc
      && text.style === '#e6ecf5' && text.x >= 122 && text.x <= 430);
    assert.ok(desc, `category ${entry.category} description inside left bubble`);
    assert.ok(rec.texts.some((text) => text.text === entry.title && text.x >= 580
      && text.style === '#01c2ee'), 'right item list still paints the selected row natively');
  }
  const lockedView = fakeExtraView(1, 1);
  lockedView.categories[1].items[1].condition = '도전과제 조건 문장';
  const recLocked = recordingCtx();
  paintRoP5Extra(recLocked.ctx, extraFrame(lockedView), PLAN, recordingAssets([]));
  assertNoSyntheticPanel(recLocked);
  assert.ok(recLocked.texts.some((text) => text.text === '???'
    && text.style === '#8a93a1' && text.x >= 122 && text.x <= 430), 'locked title masked in bubble');
  assert.ok(recLocked.texts.some((text) => text.text === '아직 입수하지 못한 항목입니다.'
    && text.style === '#8a93a1' && text.x >= 122 && text.x <= 430), 'locked desc in bubble');
  assert.ok(!recLocked.texts.some((text) => text.text === '도전과제 조건 문장'),
    'locked bubble shows the native lock message, not the raw condition');

  const pressedSeen = [];
  const pressedRec = recordingCtx();
  const pressedFrame = extraFrame(fakeExtraView(0, 0));
  pressedFrame.pressedPanel = 'ExtraReplay';
  paintRoP5Extra(pressedRec.ctx, pressedFrame, PLAN, recordingAssets(pressedSeen));
  assert.equal(countData(pressedSeen, 466, 41), 1, 'pressed replay is 466:41');
  assert.equal(countData(pressedSeen, 466, 40), 0, 'rest replay skipped while pressed');

  const replayLockedSeen = [];
  paintRoP5Extra(recordingCtx().ctx, extraFrame(fakeExtraView(0, 1)), PLAN, recordingAssets(replayLockedSeen));
  assert.equal(countData(replayLockedSeen, 466, 44), 1, 'locked replay is 466:44');
  assert.equal(countData(replayLockedSeen, 466, 40) + countData(replayLockedSeen, 466, 41), 0,
    'rest/pressed replay skipped while locked');
});

test('wave3-extra: 113-item Artwork renders 113 (never 13) and folder 0 derives 0/113', () => {
  const digits17 = { img: 'digits23-17' };
  const digits15 = { img: 'digits23-15' };
  const slash16 = { img: 'slash23-16' };
  const makeAssets = (seen) => recordingAssets(seen, {
    imageAt: (setNo, imgNo) => {
      if (setNo === 23 && imgNo === 17) return { w: 170, h: 22, drawable: digits17 };
      if (setNo === 23 && imgNo === 15) return { w: 110, h: 15, drawable: digits15 };
      if (setNo === 23 && imgNo === 16) return { w: 11, h: 15, drawable: slash16 };
      if (setNo === 21) return { w: 102, h: 98, drawable: { img: `folder21-${imgNo}` } };
      return null;
    },
  });

  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(2, 0);
  view.categories[2].items = Array.from({ length: 113 }, (_, i) => ({
    id: i, title: `아트 ${i + 1}`, unlocked: false,
  }));
  view.categories[2].unlocked = 0;
  view.categories[2].total = 113;
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, makeAssets(seen));

  assert.equal(digitText(rec, digits17, 17, 609, 900), '113', 'total renders full 113, never truncated to 13');
  assert.equal(digitText(rec, digits17, 17, 609), '0113',
    'bottom counter is the unpadded unlocked/total 0/113 (native lz=False)');
  const counterDraws = rec.draws.filter((draw) => draw.args[0] === digits17
    && draw.args.length >= 9 && draw.args[6] === 609);
  assert.equal(counterDraws.length, 4, 'one unlocked digit + three total digits');
  assert.equal(counterDraws[0].args[5], 880, 'unlocked NUM at x=880');
  assert.equal(counterDraws[1].args[5], 927, 'total NUM at x=927');
  assert.ok(drawAt(rec, 22, 907, 609), 'bottom slash at fixed (907, 609)');
  assert.equal(seenData(seen, 929).length, 0, '113-item list view paints no 929 stamp');

  assert.equal(digitText(rec, digits15, 11, 228), '00113', 'folder 0 digits are 00/113, not 00/00');
  assert.equal(rec.draws.filter((draw) => draw.args[0] === digits15 && draw.args[6] === 228).length, 5,
    'folder 0 digits paint (2 unlocked + 3 total)');
  assert.deepEqual(
    rec.draws.filter((draw) => draw.args[0] === slash16).map((draw) => [draw.args[1], draw.args[2]]),
    [[242, 228], [242, 347], [242, 466]],
    'every folder paints its IMG 23:16 slash at x=242',
  );
  for (const [img, x, y] of [['folder21-1', 196, 124], ['folder21-2', 196, 243], ['folder21-4', 196, 362]]) {
    assert.ok(rec.draws.some((draw) => draw.args[0]?.img === img && draw.args[1] === x && draw.args[2] === y),
      `${img} folder icon at (${x}, ${y})`);
  }
  const story = rec.texts.find((text) => text.text === '스토리');
  assert.ok(story && Math.abs(story.x + 13.5 - 247) < 0.01 && story.style === '#ffe700',
    'selected folder title 스토리 centred at 247 (fake measure 9px/char)');
  for (const label of ['보너스', '프로필']) {
    const entry = rec.texts.find((text) => text.text === label);
    assert.ok(entry && Math.abs(entry.x + 13.5 - 247) < 0.01 && entry.style === '#b2b810',
      `unselected folder title ${label}`);
  }

  const soundSeen = [];
  const soundRec = recordingCtx();
  const soundView = fakeExtraView(3, 0);
  soundView.categories[3].items = Array.from({ length: 39 }, (_, i) => ({
    id: i, title: `곡 ${i + 1}`, unlocked: false,
  }));
  soundView.categories[3].unlocked = 0;
  soundView.categories[3].total = 39;
  paintRoP5Extra(soundRec.ctx, extraFrame(soundView), PLAN, makeAssets(soundSeen));
  assert.equal(digitText(soundRec, digits15, 11, 224), '0039', 'soundtrack folder 0 digits are 00/39 at y=224');
  assert.equal(digitText(soundRec, digits17, 17, 609), '039', 'soundtrack counter renders 0/39');
  const bgm = soundRec.texts.find((text) => text.text === 'BGM');
  assert.ok(bgm && Math.abs(bgm.x + 13.5 - 247) < 0.01 && bgm.style === '#ffe700', 'selected BGM folder title');
  assert.ok(!soundRec.draws.some((draw) => draw.args[0]?.img === 'folder21-4'),
    'soundtrack paints only its two folders');
});

test('wave3-extra: ending list matches native rows, icons, 21px pips and counter', () => {
  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(0, -1);
  view.categories[0].unlocked = 2;
  view.categories[0].total = 55;
  view.categories[0].items = Array.from({ length: 55 }, (_, i) => ({
    id: i,
    title: i === 0 ? '빗나간 추궁' : (i === 1 ? '잃어버린 표적' : null),
    unlocked: i < 2,
  }));
  const iconOpen = { img: '508:34' };
  const iconLocked = { img: '508:31' };
  const pipActive = { img: 'pip20' };
  const pipIdle = { img: 'pip21' };
  const digits17 = { img: 'digits23-17' };
  const digits18 = { img: 'digits23-18' };
  const assets = recordingAssets(seen, {
    imageAt: (setNo, imgNo) => {
      if (setNo === 508 && imgNo === 34) return { w: 55, h: 50, drawable: iconOpen };
      if (setNo === 508 && imgNo === 31) return { w: 55, h: 50, drawable: iconLocked };
      if (setNo === 23 && imgNo === 20) return { w: 24, h: 22, drawable: pipActive };
      if (setNo === 23 && imgNo === 21) return { w: 24, h: 22, drawable: pipIdle };
      if (setNo === 23 && imgNo === 17) return { w: 170, h: 22, drawable: digits17 };
      if (setNo === 23 && imgNo === 18) return { w: 170, h: 22, drawable: digits18 };
      return null;
    },
  });
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, assets);

  assert.ok(drawAt(rec, 466, 379, 25), '466:45 right list panel at (379, 25)');
  assert.ok(drawAt(rec, 22, 614, 460), 'down arrow at (614, 460)');
  assert.equal(countData(seen, 22, 6), 0, 'no up arrow at page 0');

  assert.ok(rec.draws.some((draw) => draw.args[0] === iconOpen && draw.args[1] === 525 && draw.args[2] === 142),
    'unlocked ending icon 508:34 at (525, 142)');
  assert.ok(rec.draws.some((draw) => draw.args[0] === iconLocked && draw.args[1] === 525 && draw.args[2] === 286),
    'locked ending icon 508:31 at (525, 286)');
  assert.equal(digitText(rec, digits17, 17, 156), '01', 'row 0 index 01 at y=156 (132+24)');
  assert.equal(digitText(rec, digits18, 17, 300), '03', 'row 2 index 03 at y=300 (276+24)');

  const openTitle = rec.texts.find((text) => text.text === '빗나간 추궁');
  assert.ok(openTitle && openTitle.x === 580 && openTitle.style === '#01c2ee', 'unlocked row title native colour');
  const lockedTitles = rec.texts.filter((text) => text.text === '??????');
  assert.equal(lockedTitles.length, 3, 'three locked rows on the first page');
  assert.ok(lockedTitles.every((text) => text.x === 580 && text.style === '#7d7d7d'),
    'locked rows masked ?????? in native grey');

  const activePips = rec.draws.filter((draw) => draw.args[0] === pipActive);
  const idlePips = rec.draws.filter((draw) => draw.args[0] === pipIdle);
  assert.equal(activePips.length, 1, 'one active pip');
  assert.deepEqual([activePips[0].args[1], activePips[0].args[2]], [459, 147], 'active pip at (459, 147)');
  assert.equal(idlePips.length, 50, '51 total pips for 55 endings (total-4)');
  assert.deepEqual([idlePips[0].args[1], idlePips[0].args[2]], [459, 168], 'idle pips step 21px');
  assert.equal(idlePips[idlePips.length - 1].args[2], 1197, 'last pip at y=1197');

  assert.equal(digitText(rec, digits17, 17, 609), '255', 'bottom counter renders 2/55 unpadded');
  assert.ok(drawAt(rec, 22, 907, 609), 'bottom slash at (907, 609)');
});

function folderDrawables() {
  return {
    digits15: { img: 'digits23-15' },
    slash16: { img: 'slash23-16' },
    digits17: { img: 'digits23-17' },
    digits18: { img: 'digits23-18' },
    pipActive: { img: 'pip20' },
    pipIdle: { img: 'pip21' },
    badge23: { img: 'badge23-23' },
    iconOpen: { img: 'icon29' },
    iconLocked: { img: 'icon28' },
  };
}

function folderAssets(seen, d) {
  return recordingAssets(seen, {
    imageAt: (setNo, imgNo) => {
      if (setNo === 23 && imgNo === 15) return { w: 110, h: 15, drawable: d.digits15 };
      if (setNo === 23 && imgNo === 16) return { w: 11, h: 15, drawable: d.slash16 };
      if (setNo === 23 && imgNo === 17) return { w: 170, h: 22, drawable: d.digits17 };
      if (setNo === 23 && imgNo === 18) return { w: 170, h: 22, drawable: d.digits18 };
      if (setNo === 23 && imgNo === 20) return { w: 24, h: 22, drawable: d.pipActive };
      if (setNo === 23 && imgNo === 21) return { w: 24, h: 22, drawable: d.pipIdle };
      if (setNo === 23 && imgNo === 23) return { w: 88, h: 57, drawable: d.badge23 };
      if (setNo === 23 && imgNo === 29) return { w: 55, h: 59, drawable: d.iconOpen };
      if (setNo === 23 && imgNo === 28) return { w: 55, h: 59, drawable: d.iconLocked };
      if (setNo === 21) return { w: 102, h: 98, drawable: { img: `folder21-${imgNo}` } };
      return null;
    },
  });
}

function taggedItems(groups) {
  const items = [];
  let id = 0;
  for (const group of groups) {
    for (let i = 0; i < group.count; i += 1) {
      const unlocked = i < (group.unlocked ?? 0);
      items.push({
        id,
        title: unlocked ? `${group.folder} ${i + 1}` : null,
        description: '설명',
        unlocked,
        categoryName: group.folder,
        unread: unlocked && i === 0 && group.unread === true,
      });
      id += 1;
    }
  }
  return items;
}

function pipDraws(rec, d) {
  return rec.draws.filter((draw) => draw.args[0] === d.pipActive || draw.args[0] === d.pipIdle);
}

test('wave3-extra: Form 51 folders derive 2/27, 0/4, 0/82 with badge, 23 pips, folder counter and native Z-order', () => {
  const d = folderDrawables();
  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(2, -1);
  view.categories[2].items = taggedItems([
    { folder: '스토리', count: 27, unlocked: 2, unread: true },
    { folder: '보너스', count: 4, unlocked: 0 },
    { folder: '프로필', count: 82, unlocked: 0 },
  ]);
  view.categories[2].unlocked = 2;
  view.categories[2].total = 113;
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, folderAssets(seen, d));

  assert.equal(digitText(rec, d.digits15, 11, 228), '0227', 'story folder counter 02/27 at y=228');
  assert.equal(digitText(rec, d.digits15, 11, 347), '0004', 'bonus folder counter 00/04 at y=347');
  assert.equal(digitText(rec, d.digits15, 11, 466), '0082', 'profile folder counter 00/82 at y=466');
  assert.deepEqual(
    rec.draws.filter((draw) => draw.args[0] === d.slash16).map((draw) => [draw.args[1], draw.args[2]]),
    [[242, 228], [242, 347], [242, 466]],
    'folder slashes at x=242',
  );
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'only the story folder holds an unlocked unread item');
  assert.deepEqual(
    [badges[0].args[1], badges[0].args[2], badges[0].args[3], badges[0].args[4]],
    [203, 139, 88, 57],
    'folder 0 unread badge 23:23 at native (203, 139) 88x57',
  );
  assert.ok(rec.texts.some((entry) => entry.text === '스토리 1'), 'rows filter to the active story folder');
  assert.ok(!rec.texts.some((entry) => entry.text === '보너스 1'), 'no bonus rows in the story folder');

  const pips = pipDraws(rec, d);
  assert.equal(pips.length, 23, '23 pips for 27 story items (27-5+1)');
  assert.deepEqual([pips[0].args[1], pips[0].args[2]], [390, 147], 'first pip at native (390, 147)');
  assert.equal(pips[1].args[2], 168, 'pips step 21px');
  assert.equal(pips[pips.length - 1].args[2], 609, 'last of 23 pips at y=609');
  assert.equal(digitText(rec, d.digits17, 17, 609), '2113', 'bottom counter is the category 2/113');
  assert.ok(drawAt(rec, 22, 907, 609), 'bottom slash at (907, 609)');

  const at = (draw) => rec.draws.indexOf(draw);
  const panel = drawAt(rec, 22, 340, 90);
  const arrow = drawAt(rec, 22, 622, 460);
  const firstRow = rec.draws.find((draw) => draw.args[0] === d.iconOpen);
  const counter = rec.draws.find((draw) => draw.args[0] === d.digits17 && draw.args[6] === 609);
  const header = drawAt(rec, 469, 0, 0);
  assert.ok(panel && arrow && firstRow && counter && header, '51 Z-order landmarks painted');
  assert.ok(at(panel) < at(pips[0]), '51 panel 22:14 before pips');
  assert.ok(at(pips[0]) < at(arrow), '51 pips before 22:10 down arrow at (622, 460)');
  assert.ok(at(arrow) < at(firstRow), '51 down arrow before list rows');
  assert.ok(at(firstRow) < at(counter), '51 rows before bottom counter');
  assert.ok(at(counter) < at(header), '51 counter before 469:0 header');
});

test('wave3-extra: Form 51 folder badge and rows follow the active folder', () => {
  const d = folderDrawables();
  const view = fakeExtraView(2, -1);
  view.categories[2].items = taggedItems([
    { folder: '스토리', count: 2, unlocked: 2 },
    { folder: '보너스', count: 2, unlocked: 1, unread: true },
    { folder: '프로필', count: 1, unlocked: 0 },
  ]);
  view.categories[2].unlocked = 3;
  view.categories[2].total = 5;
  const rec = recordingCtx();
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, folderAssets([], d));
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'only the bonus folder holds an unlocked unread item');
  assert.deepEqual([badges[0].args[1], badges[0].args[2]], [203, 258], 'bonus badge at folder 1 native y');

  const bonusView = fakeExtraView(2, -1);
  bonusView.categories[2].items = view.categories[2].items;
  bonusView.categories[2].unlocked = 3;
  bonusView.categories[2].total = 5;
  bonusView.folderIndex = 1;
  const bonusRec = recordingCtx();
  paintRoP5Extra(bonusRec.ctx, extraFrame(bonusView), PLAN, folderAssets([], d));
  assert.ok(bonusRec.texts.some((entry) => entry.text === '보너스 1'), 'folder 1 rows filter to bonus items');
  assert.ok(!bonusRec.texts.some((entry) => entry.text === '스토리 1'), 'folder 1 shows no story rows');
  assert.equal(digitText(bonusRec, d.digits17, 17, 609), '35', 'bottom counter is the category 3/5');
});

test('wave3-extra: explicit folder totals slice untagged catalogue items in folder order', () => {
  const d = folderDrawables();
  const view = fakeExtraView(2, -1);
  view.categories[2].items = Array.from({ length: 9 }, (_, i) => ({
    id: i,
    title: `항목 ${i + 1}`,
    description: '설명',
    unlocked: i === 0 || i === 5,
    unread: i === 5,
  }));
  view.categories[2].unlocked = 2;
  view.categories[2].total = 9;
  view.explicitFolders = [
    { title: '스토리', unlocked: 1, total: 5 },
    { title: '보너스', unlocked: 1, total: 4 },
    { title: '프로필', unlocked: 0, total: 0 },
  ];
  view.folderIndex = 1;
  const rec = recordingCtx();
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, folderAssets([], d));
  assert.ok(rec.texts.some((entry) => entry.text === '항목 6'), 'folder 1 rows are the second catalogue slice');
  assert.ok(!rec.texts.some((entry) => entry.text === '항목 1'), 'folder 1 shows no first-slice rows');
  assert.equal(digitText(rec, d.digits17, 17, 609), '29', 'bottom counter is the category 2/9');
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'unread badge follows the sliced bonus folder');
  assert.deepEqual([badges[0].args[1], badges[0].args[2]], [203, 258], 'bonus badge at folder 1');
});

test('wave3-extra: Form 52 folders derive 2/24, 0/15 with badge, 20 pips, folder counter, Z-order and jukebox gate', () => {
  const d = folderDrawables();
  const seen = [];
  const rec = recordingCtx();
  const view = fakeExtraView(3, 0);
  view.categories[3].items = taggedItems([
    { folder: 'BGM', count: 24, unlocked: 2, unread: true },
    { folder: '보너스', count: 15, unlocked: 0 },
  ]);
  view.categories[3].unlocked = 2;
  view.categories[3].total = 39;
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, folderAssets(seen, d));

  assert.equal(digitText(rec, d.digits15, 11, 224), '0224', 'BGM folder counter 02/24 at y=224');
  assert.equal(digitText(rec, d.digits15, 11, 343), '0015', 'bonus folder counter 00/15 at y=343');
  const badges = rec.draws.filter((draw) => draw.args[0] === d.badge23);
  assert.equal(badges.length, 1, 'only the BGM folder holds an unlocked unread item');
  assert.deepEqual(
    [badges[0].args[1], badges[0].args[2], badges[0].args[3], badges[0].args[4]],
    [203, 119, 88, 57],
    'Form 52 folder 0 unread badge at native (203, 119) 88x57',
  );
  const pips = pipDraws(rec, d);
  assert.equal(pips.length, 20, '20 pips for 24 BGM items (24-5+1)');
  assert.deepEqual([pips[0].args[1], pips[0].args[2]], [390, 147], 'first pip at native (390, 147)');
  assert.equal(pips[pips.length - 1].args[2], 546, 'last of 20 pips at y=546');
  assert.equal(digitText(rec, d.digits17, 17, 609), '239', 'bottom counter is the category 2/39');
  assert.ok(drawAt(rec, 22, 907, 609), 'bottom slash at (907, 609)');
  assert.ok(rec.texts.some((entry) => entry.text === 'BGM 1'), 'rows filter to the active BGM folder');

  const at = (draw) => rec.draws.indexOf(draw);
  const panel = drawAt(rec, 22, 340, 90);
  const arrow = drawAt(rec, 22, 622, 460);
  const firstRow = rec.draws.find((draw) => draw.args[0] === d.iconOpen);
  const counter = rec.draws.find((draw) => draw.args[0] === d.digits17 && draw.args[6] === 609);
  const header = drawAt(rec, 468, 0, 0);
  const jukebox = drawAt(rec, 468, 0, 540);
  assert.ok(panel && arrow && firstRow && counter && header && jukebox, '52 Z-order landmarks painted');
  assert.ok(at(panel) < at(arrow), '52 panel 22:14 before down arrow');
  assert.ok(at(arrow) < at(firstRow), '52 down arrow at (622, 460) before list rows');
  assert.ok(at(firstRow) < at(pips[0]), '52 rows before pips');
  assert.ok(at(pips[0]) < at(counter), '52 pips before bottom counter');
  assert.ok(at(counter) < at(header), '52 counter before header');
  assert.ok(at(header) < at(jukebox), '52 header before jukebox 468:6 at (0, 540)');
  assert.ok(seenData(seen, 468).includes(6), 'selected rest track draws jukebox 468:6');

  const restSeen = [];
  paintRoP5Extra(
    recordingCtx().ctx, extraFrame(fakeExtraView(3, -1, { playing: false })), PLAN,
    recordingAssets(restSeen),
  );
  assert.equal(countData(restSeen, 468, 6), 1, 'no selection and stopped still draws 468:6');
  assert.equal(countData(restSeen, 468, 7), 0, 'no selection and stopped omits 468:7');
  const playSeen = [];
  paintRoP5Extra(
    recordingCtx().ctx, extraFrame(fakeExtraView(3, -1, { playing: true })), PLAN,
    recordingAssets(playSeen),
  );
  assert.equal(countData(playSeen, 468, 7), 1, 'playing draws jukebox 468:7 with no selection');
  assert.equal(countData(playSeen, 468, 6), 0, 'playing omits 468:6');
});

test('wave3-extra: Forms 49/50 pips and counters use category totals with native Z-order', () => {
  const cases = [
    { category: 0, panelSet: 466, total: 31, pips: 27, lastY: 693, counter: '231' },
    { category: 1, panelSet: 467, total: 71, pips: 67, lastY: 1533, counter: '271' },
  ];
  for (const entry of cases) {
    const d = folderDrawables();
    const rec = recordingCtx();
    const view = fakeExtraView(entry.category, -1);
    view.categories[entry.category].items = Array.from({ length: entry.total }, (_, i) => ({
      id: i,
      title: i < 2 ? `항목 ${i + 1}` : null,
      description: '설명',
      unlocked: i < 2,
    }));
    view.categories[entry.category].unlocked = 2;
    view.categories[entry.category].total = entry.total;
    paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, folderAssets([], d));
    const mode = `category ${entry.category}`;
    const pips = pipDraws(rec, d);
    assert.equal(pips.length, entry.pips, `${mode} pips are total-5+1`);
    assert.deepEqual([pips[0].args[1], pips[0].args[2]], [459, 147], `${mode} first pip at (459, 147)`);
    assert.equal(pips[1].args[2], 168, `${mode} pips step 21px`);
    assert.equal(pips[pips.length - 1].args[2], entry.lastY, `${mode} last pip y`);
    assert.equal(digitText(rec, d.digits17, 17, 609), entry.counter, `${mode} bottom counter 2/${entry.total}`);
    assert.ok(drawAt(rec, 22, 907, 609), `${mode} bottom slash at (907, 609)`);

    const at = (draw) => rec.draws.indexOf(draw);
    const panel = drawAt(rec, entry.panelSet, 379, 25);
    const arrow = drawAt(rec, 22, 614, 460);
    const firstRow = rec.draws.find((draw) => draw.args[0] === d.digits17 && draw.args[6] === 156);
    const counter = rec.draws.find((draw) => draw.args[0] === d.digits17 && draw.args[6] === 609);
    const header = drawAt(rec, entry.panelSet, 0, 0);
    assert.ok(panel && arrow && firstRow && counter && header, `${mode} Z-order landmarks painted`);
    assert.ok(at(panel) < at(arrow), `${mode} panel before 22:10 down arrow at (614, 460)`);
    assert.ok(at(arrow) < at(firstRow), `${mode} down arrow before rows`);
    assert.ok(at(firstRow) < at(pips[0]), `${mode} rows before pips`);
    assert.ok(at(pips[0]) < at(counter), `${mode} pips before counter`);
    assert.ok(at(counter) < at(header), `${mode} counter before header`);
  }
});

test('wave3-extra: Form 48 hub badges derive 30:1 from unlocked unread items', () => {
  const badgeDrawable = { img: 'badge32-items' };
  const rec = recordingCtx();
  const view = fakeExtraView(0, -1, { hub: true });
  view.categories.forEach((cat) => {
    cat.items = [
      { id: 0, title: '새 항목', description: '설명', unlocked: true, unread: true },
      { id: 1, title: '새 항목 2', description: '설명', unlocked: true, unread: true },
      { id: 2, title: null, description: null, unlocked: false, unread: true },
    ];
    cat.unlocked = 2;
    cat.total = 3;
  });
  paintRoP5Extra(rec.ctx, extraFrame(view), PLAN, recordingAssets([], {
    imageAt: (setNo, idx) => (setNo === 32 && idx === 1 ? { w: 110, h: 16, drawable: badgeDrawable } : null),
  }));
  assert.deepEqual(
    rec.draws.filter((d) => d.args[0]?.setNo === 30).map((d) => [d.args[1], d.args[2]]),
    [[306, 225], [479, 225], [656, 225], [823, 225]],
    '30:1 badges at native hub x positions y=225, locked unread items excluded',
  );
  assert.equal(digitText(rec, badgeDrawable, 11, 243), '2222', 'one 32:1 digit per category at y=243');
  for (const x of [328, 501, 678, 845]) {
    assert.equal(
      rec.draws.filter((d) => d.args[0] === badgeDrawable && d.args[5] === x).length,
      1,
      `single-digit badge starts at x=${x}`,
    );
  }
});
