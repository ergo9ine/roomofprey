// Wave 3 overlay/art regressions: P6-UI-05 (clipped CI art), P6-UI-18 (summary
// backing through the plan paint context), P6-UI-19 (CI notice banners),
// P6-UI-15 (the talent skip verb) and P6-UI-24/33 (Episode header/progress
// scrims + the Short Theater header swap).
import assert from 'node:assert/strict';
import test from 'node:test';
import { paintRop6CiOps } from '../../../src/packs/rop6/render/play-overlay.js';
import {
  paintRoP6SummaryPlan,
  planRoP6SummaryPaint,
  ROP6_SUMMARY_BACKING,
} from '../../../src/packs/rop6/render/summary-paint.js';
import { rop6PaintEpisodeArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { ROP6_PLAY_PLAYER_VERBS } from '../../../src/packs/rop6/host/boot.js';

/** Minimal canvas-2d recorder: every call lands in `calls` with its fill/stroke ink. */
function recordingCtx() {
  const calls = [];
  const stack = [];
  const ctx2d = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle]); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h, this.strokeStyle]); },
    beginPath() { calls.push(['beginPath']); },
    rect(x, y, w, h) { calls.push(['rect', x, y, w, h]); },
    clip() { calls.push(['clip']); },
    save() {
      stack.push({ fillStyle: this.fillStyle, strokeStyle: this.strokeStyle, lineWidth: this.lineWidth });
      calls.push(['save']);
    },
    restore() {
      const s = stack.pop();
      if (s) { this.fillStyle = s.fillStyle; this.strokeStyle = s.strokeStyle; this.lineWidth = s.lineWidth; }
      calls.push(['restore']);
    },
    setTransform(...m) { calls.push(['setTransform', ...m]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
  };
  return { ctx2d, calls };
}

test('P6-UI-05/19: paintRop6CiOps clips clipped art and paints notice banners', () => {
  const { ctx2d, calls } = recordingCtx();
  const spriteClip = { x: 112, y: 226, w: 50, h: 30 };
  const bannerClip = { x: 210, y: 310, w: 100, h: 40 };
  const ops = [
    { op: 'bg', fill: '#10161f' },
    { op: 'sprite', rect: { x: 110, y: 220, w: 100, h: 40 }, clip: spriteClip },
    { op: 'banner', rect: { x: 200, y: 300, w: 400, h: 80 }, clip: bannerClip },
    { op: 'rect', rect: { x: 20, y: 30, w: 40, h: 50 }, fill: '#20262e' },
    {
      op: 'notice',
      rect: { x: 340, y: 640, w: 600, h: 52 },
      text: '포인트가 부족합니다',
      backdrop: 'rgba(8,10,14,0.80)',
      fill: 0xfffff2c8,
      align: 0x12,
    },
    {
      op: 'notice',
      rect: { x: 340, y: 700, w: 600, h: 40 },
      text: '구매 완료',
    },
  ];
  const texts = [];
  const fallbacks = [];
  const result = paintRop6CiOps({
    ctx2d,
    canvas: { width: 2560, height: 1536 },
    ops,
    hsKind: 'cashshop',
    paintVpfOp: () => false,
    drawText: (run) => (run.text === '구매 완료' ? null : (texts.push(run), { w: 8 })),
    fallbackText: (...args) => fallbacks.push(args),
  });

  // The two clipped draws each open a clip path on their own rect; the plain
  // `rect` op does not (no clip on it).
  const clipRects = calls.filter((c) => c[0] === 'rect').map((c) => c.slice(1));
  assert.deepEqual(clipRects, [
    [spriteClip.x, spriteClip.y, spriteClip.w, spriteClip.h],
    [bannerClip.x, bannerClip.y, bannerClip.w, bannerClip.h],
  ]);
  assert.equal(calls.filter((c) => c[0] === 'beginPath').length, 2);
  assert.equal(calls.filter((c) => c[0] === 'clip').length, 2);
  const saves = calls.filter((c) => c[0] === 'save').length;
  const restores = calls.filter((c) => c[0] === 'restore').length;
  assert.ok(saves >= 5, `outer layer + clip wraps + notice plates (${saves})`);
  assert.equal(restores, saves, 'every save is balanced');

  // The clipped sprite still fills its full rect (clipped by the path).
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 110 && c[2] === 220 && c[3] === 100 && c[4] === 40));
  // Notices paint their backdrop plate + subtle border, never as base art.
  const noticeFill = calls.find((c) => c[0] === 'fillRect' && c[1] === 340 && c[2] === 640);
  assert.ok(noticeFill, 'notice backdrop fill');
  assert.equal(noticeFill[5], 'rgba(8,10,14,0.80)');
  assert.ok(calls.some((c) => c[0] === 'strokeRect' && c[1] === 340.5 && c[2] === 640.5));
  assert.ok(calls.filter((c) => c[0] === 'strokeRect').length >= 2, 'both notices border');

  // First notice renders through drawText exactly as specified.
  const noticeText = texts.find((t) => t.text === '포인트가 부족합니다');
  assert.ok(noticeText, 'notice text run');
  assert.equal(noticeText.slot, 1);
  assert.deepEqual([noticeText.x, noticeText.y, noticeText.w], [640, 666, 584]);
  assert.equal(noticeText.align, 0x12);
  assert.equal(noticeText.fill, 0xfffff2c8);
  assert.equal(noticeText.alpha, 100);
  // Second notice falls back when drawText has nothing for it.
  const fallback = fallbacks.find((f) => f[0] === '구매 완료');
  assert.ok(fallback, 'notice falls back to fallbackText');
  assert.equal(fallback[1], 640);
  assert.equal(fallback[2], 720);
  assert.ok(result.ink >= 5, `ink counted (${result.ink})`);
});

function summaryScreen() {
  return {
    tabCount: () => 2,
    tab: () => 0,
    page: () => '1부 01.',
    title: () => 'TITLE',
    quote: () => 'QUOTE',
    body: () => 'BODY',
    filmstrip: () => ({ items: [] }),
    scrollButtons: () => ({ prev: { shown: false, state: 2 }, next: { shown: false, state: 2 } }),
  };
}

test('P6-UI-18: paintRoP6SummaryPlan paints the opaque film backing via target.fillRect', () => {
  const plan = planRoP6SummaryPaint(summaryScreen());
  const backing = plan.ops.find((o) => o.t === 'backing');
  assert.ok(backing, 'backing op present');
  const fills = [];
  const target = {
    // createPlanPaintContext contract: (x, y, w, h, packedArgb|css)
    fillRect: (x, y, w, h, argb) => fills.push([x, y, w, h, argb]),
    text: () => {},
    still: () => {},
    blitBlob: () => {},
  };
  const result = paintRoP6SummaryPlan(plan, target, { still: () => ({ w: 1, h: 1 }), blob: () => ({}) });
  assert.equal(result.painted.backing, 1);
  assert.equal(result.refused.length, 0, `no refusals (${result.refused.join(',')})`);
  assert.equal(fills.length, 1, 'only the backing op fills through the context');
  assert.deepEqual(fills[0].slice(0, 4), [
    ROP6_SUMMARY_BACKING.x, ROP6_SUMMARY_BACKING.y, ROP6_SUMMARY_BACKING.w, ROP6_SUMMARY_BACKING.h,
  ]);
  assert.equal(fills[0][4], ROP6_SUMMARY_BACKING.color);
  assert.equal((fills[0][4] >>> 24) & 0xff, 0xff, 'backing color stays opaque ARGB');
});

function episodeHost(calls) {
  const ctx2d = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    fillRect(x, y, w, h) { calls.push(['fillRect', x, y, w, h, this.fillStyle]); },
    strokeRect(x, y, w, h) { calls.push(['strokeRect', x, y, w, h]); },
    beginPath() { calls.push(['beginPath']); },
    rect(x, y, w, h) { calls.push(['rect', x, y, w, h]); },
    clip() { calls.push(['clip']); },
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    setTransform(...m) { calls.push(['setTransform', ...m]); },
    drawImage(...a) { calls.push(['drawImage', ...a]); },
  };
  return {
    ctx2d,
    canvas: { width: 1280, height: 768 },
    tables: () => ({ sheets: {} }),
    ensureSprite: () => ({ st: 'loading' }),
    ensureImage: () => ({ st: 'loading' }),
    fontReady: () => true,
    drawText: (run) => { calls.push(['text', run]); return { w: 8 }; },
    fallbackText: (...args) => calls.push(['fallback', ...args]),
  };
}

test('P6-UI-24/33: rop6PaintEpisodeArt scrims and swaps in the Short Theater header', () => {
  const calls = [];
  const host = episodeHost(calls);
  rop6PaintEpisodeArt(host, {
    w: { selected: 0, model: { rows: [{ index: 0, title: '2부. 늪 속으로', completion: { pct: 42 } }] } },
    rows: [],
    sidePage: 1,
    tabs: [],
    counts: [0, 0, 0],
    hasContinue: false,
    scState: null,
    fadeAlpha: 100,
    tick: 0,
  });

  // Dark plates under both sky-overlaid strings, drawn under the design transform.
  const headerPlate = calls.find((c) => c[0] === 'fillRect' && c[5] === 'rgba(8,10,14,0.68)');
  assert.ok(headerPlate, 'header scrim');
  assert.deepEqual(headerPlate.slice(1, 5), [314, 42, 656, 60]);
  const progressPlate = calls.find((c) => c[0] === 'fillRect' && c[5] === 'rgba(6,10,16,0.74)');
  assert.ok(progressPlate, 'progress scrim');
  assert.deepEqual(progressPlate.slice(1, 5), [344, 107, 592, 46]);

  const runs = calls.filter((c) => c[0] === 'text').map((c) => c[1]);
  const header = runs.find((t) => t.text === '단편 극장');
  assert.ok(header, 'page-1 banner swaps to 단편 극장');
  assert.equal(header.slot, 0);
  assert.deepEqual([header.x, header.y, header.w, header.align, header.fill], [642, 72, 620, 0x12, 0xfff4f8fc]);

  const achievement = runs.find((t) => t.text.includes('에피소드 달성도 42%'));
  assert.ok(achievement, 'numeric achievement line rendered on the empty row list');
  assert.equal(achievement.slot, 1);
  assert.deepEqual([achievement.x, achievement.y, achievement.w, achievement.fill], [642, 130, 560, 0xffeef6ff]);

  // Scrims paint before their text (both inside the saved art layer).
  const headerPlateAt = calls.indexOf(headerPlate);
  const headerTextAt = calls.findIndex((c) => c[0] === 'text' && c[1].text === '단편 극장');
  assert.ok(headerPlateAt >= 0 && headerPlateAt < headerTextAt, 'header scrim under header text');
  const progressTextAt = calls.findIndex((c) => c[0] === 'text' && c[1].text.includes('에피소드 달성도'));
  assert.ok(calls.indexOf(progressPlate) < progressTextAt, 'progress scrim under progress text');
});

test('P6-UI-33: main overview always shows 0% and Short Theater rows get a scrim + 본편 tab', () => {
  const mainCalls = [];
  rop6PaintEpisodeArt(episodeHost(mainCalls), {
    w: { selected: 0, model: { rows: [{ index: 0, title: '1부. 늪 속으로' }] } },
    rows: [],
    sidePage: 0,
    tabs: [],
    counts: [0, 0, 0],
    hasContinue: false,
    scState: null,
    fadeAlpha: 100,
    tick: 0,
  });
  const zero = mainCalls.filter((c) => c[0] === 'text').map((c) => c[1])
    .find((t) => t.text === '음성 있음 / 에피소드 달성도 0%');
  assert.ok(zero, 'null completion still yields the mandatory numeric 0% line');
  assert.ok(mainCalls.some((c) => c[0] === 'fillRect' && c[5] === 'rgba(6,10,16,0.74)'), 'progress scrim');

  const sideCalls = [];
  rop6PaintEpisodeArt(episodeHost(sideCalls), {
    w: { selected: 0, model: { rows: [{ index: 0, title: '1부. 늪 속으로', completion: { pct: 42 } }] } },
    rows: [{ rect: { x: 150, y: 300, w: 800, h: 84 }, title: '[보상: 100P] 단편 하나' }],
    sidePage: 1,
    tabs: [{}],
    counts: [1, 1, 0],
    hasContinue: false,
    scState: null,
    fadeAlpha: 100,
    tick: 0,
  });
  const rowPlate = sideCalls.find((c) => c[0] === 'fillRect' && c[5] === 'rgba(14,18,26,0.78)');
  assert.ok(rowPlate, 'short-theater reward rows get their dark plate');
  assert.deepEqual(rowPlate.slice(1, 5), [150, 300, 800, 84]);
  const backPlate = sideCalls.find((c) => c[0] === 'fillRect' && c[5] === 'rgba(10,14,22,0.88)');
  assert.ok(backPlate, '본편 return tab backing');
  assert.deepEqual(backPlate.slice(1, 5), [500, 137, 289, 104]);
  const back = sideCalls.filter((c) => c[0] === 'text').map((c) => c[1]).find((t) => t.text === '본편');
  assert.ok(back, '본편 return hint');
  assert.deepEqual([back.x, back.y, back.align], [500 + (289 >> 1), 137 + (104 >> 1), 0x12]);
  assert.ok(backPlate && sideCalls.indexOf(backPlate) < sideCalls.indexOf(
    sideCalls.find((c) => c[0] === 'text' && c[1].text === '본편'),
  ), '본편 plate paints before its label');
});

test('P6-UI-15: ROP6_PLAY_PLAYER_VERBS exposes the talent skip verb', () => {
  assert.equal(ROP6_PLAY_PLAYER_VERBS.includes('talentSkip'), true);
});
