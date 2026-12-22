// Episode paint regressions for the Form 28 summary panel, the set 323
// completion glyphs and the anchored voice-buy button. The real Form 28
// record supplies the panel rects while unrelated sprite lanes stay loading.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { rop6PaintEpisodeArt } from '../../../src/packs/rop6/render/ui-art-host.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const FORM28_BYTES = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '1_27.bin')));
const FORM28 = parseRoP6Form(FORM28_BYTES, { formIndex: 27 });
const GLYPH_DIMS = Object.freeze({
  1: Object.freeze({ w: 24, h: 30 }),
  2: Object.freeze({ w: 17, h: 30 }),
  3: Object.freeze({ w: 12, h: 30 }),
});

function readyGlyph(img) {
  const dims = GLYPH_DIMS[img];
  if (!dims) return { st: 'loading' };
  return { st: 'ready', im: { w: dims.w, h: dims.h, rgba: `set323/${img}` } };
}

function episodeHost(options = {}) {
  const events = [];
  const imageRequests = [];
  const ctx2d = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    save() { events.push(['save']); },
    restore() { events.push(['restore']); },
    setTransform(...args) { events.push(['setTransform', ...args]); },
    beginPath() { events.push(['beginPath']); },
    rect(...args) { events.push(['rect', ...args]); },
    clip() { events.push(['clip']); },
    fillRect(...args) { events.push(['fillRect', ...args]); },
    strokeRect(...args) { events.push(['strokeRect', ...args]); },
    drawImage(...args) { events.push(['ctxDrawImage', ...args]); },
  };
  const paintCtx = {
    globalAlpha: 1,
    drawImage(drawable, x, y, w, h) { events.push(['drawImage', drawable, x, y, w, h]); },
  };
  const host = {
    ctx2d,
    canvas: { width: 640, height: 384 },
    fetchForm: (idx) => (idx === 27 ? { st: 'ready', form: FORM28, bytes: FORM28_BYTES } : { st: 'loading' }),
    infoBytes: () => INFO,
    ensureSprite: () => ({ st: 'loading' }),
    ensureImage(set, img) {
      imageRequests.push([set, img]);
      return options.imageFor ? options.imageFor(set, img) : (set === 323 ? readyGlyph(img) : { st: 'loading' });
    },
    fontReady: () => true,
    drawText: (run) => events.push(['drawText', { ...run }]),
    fallbackText: (...args) => events.push(['fallbackText', ...args]),
    paintCtx: () => paintCtx,
  };
  return { host, events, imageRequests };
}

function paintSelected(host, row, counts = [0, 0, 0]) {
  rop6PaintEpisodeArt(host, {
    w: { selected: row.index, model: { rows: [row] } },
    rows: [],
    sidePage: 0,
    tabs: [],
    counts,
    hasContinue: false,
    scState: null,
    fadeAlpha: 100,
    tick: 0,
    vis: { listShown: false, listY: 0 },
  });
}

function textRuns(events) {
  return events.filter((e) => e[0] === 'drawText').map((e) => e[1]);
}

function glyphDraws(events) {
  return events.filter((e) => e[0] === 'drawImage')
    .map((e) => [e[1].rgba, e[2], e[3], e[4], e[5]]);
}

function assertRestoredAfter(events, index) {
  const restoreAt = events.findIndex((e, i) => i > index && e[0] === 'restore');
  assert.ok(restoreAt > index, 'restore follows clipped paint');
}

function assertPercentClip(events) {
  const clipAt = events.findIndex((e) => e[0] === 'rect' && e.slice(1).join(',') === '1196,4,74,30');
  assert.ok(clipAt >= 0, 'percentage panel clip paints');
  assert.equal(events[clipAt + 1]?.[0], 'clip', 'clip follows its rect');
  const transforms = events.slice(0, clipAt).filter((e) => e[0] === 'setTransform');
  assert.deepEqual(transforms.at(-1)?.slice(1), [0.5, 0, 0, 0.5, 0, 0], 'panel clip uses the design transform');
  return clipAt;
}

test('episode summary text uses the scaled panel clip on a half size canvas', () => {
  const { host, events } = episodeHost();
  paintSelected(host, { index: 0, title: 'Chapter title', summary: 'Episode summary', completion: { pct: 0 } });

  const run = textRuns(events).find((r) => r.text === 'Episode summary');
  assert.ok(run, 'summary text run');
  assert.deepEqual(
    [run.slot, run.x, run.y, run.w, run.align, run.fill, run.shadow],
    [0, 640, 607, 1280, 0x12, 0xffffffff, 0xff9e9485],
  );

  const summaryClips = events.filter((e) => e[0] === 'rect' && e.slice(1).join(',') === '0,265,640,76');
  assert.equal(summaryClips.length, 1, 'summary panel clip scaled to CSS pixels');
  const clipAt = events.findIndex((e) => e[0] === 'rect' && e.slice(1).join(',') === '0,265,640,76');
  const textAt = events.findIndex((e) => e[0] === 'drawText' && e[1].text === 'Episode summary');
  assert.ok(clipAt >= 0 && clipAt < textAt, 'clip opens before the summary text');
  assertRestoredAfter(events, textAt);
});

test('selected scene paints 0 percent with right anchored set 323 glyphs', () => {
  const { host, events } = episodeHost();
  paintSelected(host, { index: 0, title: 'Chapter title', backgroundSet: 542, completion: { pct: 0 } });

  assert.deepEqual(glyphDraws(events), [
    ['set323/2', 1229, 4, 17, 30],
    ['set323/1', 1246, 4, 24, 30],
  ]);
  assert.equal(textRuns(events).some((r) => r.text === '0%'), false, 'ready glyphs replace the text run');

  const clipAt = assertPercentClip(events);
  const drawAt = events.map((e, i) => (e[0] === 'drawImage' ? i : -1)).filter((i) => i >= 0);
  assert.ok(drawAt.length === 2 && drawAt.every((i) => i > clipAt), 'glyphs paint inside the panel clip');
  assertRestoredAfter(events, drawAt.at(-1));
});

test('selected scene paints 100 percent with right anchored set 323 glyphs', () => {
  const { host, events } = episodeHost();
  paintSelected(host, { index: 0, title: 'Chapter title', backgroundSet: 542, completion: { pct: 100 } });

  assert.deepEqual(glyphDraws(events), [
    ['set323/3', 1200, 4, 12, 30],
    ['set323/2', 1212, 4, 17, 30],
    ['set323/2', 1229, 4, 17, 30],
    ['set323/1', 1246, 4, 24, 30],
  ]);
  assert.equal(textRuns(events).some((r) => r.text === '100%'), false, 'ready glyphs replace the text run');

  const clipAt = assertPercentClip(events);
  const drawAt = events.map((e, i) => (e[0] === 'drawImage' ? i : -1)).filter((i) => i >= 0);
  assert.ok(drawAt.length === 4 && drawAt.every((i) => i > clipAt), 'glyphs paint inside the panel clip');
  assertRestoredAfter(events, drawAt.at(-1));
});

test('pending or missing set 323 glyphs keep the percentage text without partial paint', () => {
  const scenarios = [
    {
      name: 'pending digit',
      imageFor: (set, img) => (set !== 323 || img === 3 ? { st: 'loading' } : readyGlyph(img)),
    },
    {
      name: 'missing percent glyph',
      imageFor: (set, img) => (set !== 323 ? { st: 'loading' } : (img === 1 ? null : readyGlyph(img))),
    },
  ];
  for (const scenario of scenarios) {
    const { host, events, imageRequests } = episodeHost({ imageFor: scenario.imageFor });
    paintSelected(host, { index: 0, title: 'Chapter title', backgroundSet: 542, completion: { pct: 100 } });

    const requested = [...new Set(imageRequests.filter(([set]) => set === 323).map(([, img]) => img))]
      .sort((a, b) => a - b);
    assert.deepEqual(requested, [1, 2, 3], `${scenario.name} requests every glyph`);
    assert.deepEqual(glyphDraws(events), [], `${scenario.name} paints no partial glyphs`);
    assert.equal(
      events.some((e) => e[0] === 'rect' && e.slice(1).join(',') === '1196,4,74,30'),
      false,
      `${scenario.name} skips the glyph clip`,
    );

    const run = textRuns(events).find((r) => r.text === '100%');
    assert.ok(run, `${scenario.name} keeps the percentage text`);
    assert.deepEqual(
      [run.slot, run.x, run.y, run.w, run.align, run.fill],
      [1, 1270, 19, 74, 0x14, 0xffeef6ff],
    );
  }
});

test('voice buy button and NEW marker take the anchored position for the episode counts', () => {
  const scenarios = [
    { counts: [0, 3, 0], voice: [497, 687], marker: [482, 687] },
    { counts: [6, 3, 0], voice: [151, 687], marker: [135, 696] },
  ];
  for (const scenario of scenarios) {
    const { host } = episodeHost();
    const blits = [];
    host.blitSteady = (slots, state, origin, tick) => {
      blits.push({ slots, state, origin, tick });
      return 'ready';
    };
    paintSelected(
      host,
      { index: 0, title: 'Chapter title', backgroundSet: 542, completion: { pct: 0 } },
      scenario.counts,
    );

    const label = `counts ${scenario.counts.join(',')}`;
    const hasSlot = (blit, set, data) => blit.slots?.some((s) => s.set === set && s.data === data);
    const atOrigin = (blit, [x, y]) => blit.origin?.x === x && blit.origin?.y === y;

    const voice = blits.filter((b) => hasSlot(b, 255, 10));
    assert.equal(voice.length, 1, `${label} paints the voice button once`);
    assert.ok(atOrigin(voice[0], scenario.voice), `${label} voice button origin`);

    const markers = blits.filter((b) => hasSlot(b, 98, 0));
    assert.ok(markers.some((b) => atOrigin(b, scenario.marker)), `${label} NEW marker origin`);
  }
});

test('episode overview trace paints the verified tick 45 sprite ops', async () => {
  const { runWebEpisodeOverview, runWebScenario } = await import('../../../tools/diff-harness/rop6_web_trace.mjs');
  const frame = await runWebEpisodeOverview();
  assert.equal(frame.tick, 45);
  const firstFullRect = frame.ops.find((o) => o.kind === 'rect' && Array.isArray(o.box) && o.box.join(',') === '0,0,1280,768');
  assert.ok(firstFullRect, 'full viewport rect paints');
  assert.equal(firstFullRect.color, '#000000', 'full viewport rect clears black');
  const expected = [
    [256, 0, 36, 497, 301, [497, 301, 289, 132]],
    [252, 0, 6, 0, 304, [0, 304, 100, 118]],
    [252, 4, 6, 1180, 304, [1180, 304, 100, 118]],
    [255, 5, 16, 841, 709, [841, 687, 295, 81]],
    [255, 10, 16, 497, 709, [497, 687, 295, 81]],
    [98, 0, 13, 492, 687, [482, 687, 92, 52]],
  ];
  for (const [setNo, dataIdx, cutIdx, x, y, clip] of expected) {
    const op = frame.ops.find((o) => o.kind === 'sprite' && o.setNo === setNo && o.dataIdx === dataIdx);
    assert.ok(op, `set ${setNo} data ${dataIdx} paints`);
    assert.deepEqual([op.cutIdx, op.x, op.y, op.clip], [cutIdx, x, y, clip], `set ${setNo} data ${dataIdx} placement`);
  }

  const legacy = await runWebScenario('episode_menu_default');
  const legacyOps = legacy.frames[0].ops;
  assert.ok(legacyOps.some((o) => o.kind === 'sprite' && o.setNo === 255 && o.dataIdx === 10 && o.x === 151), 'bare overview keeps the left voice button');
  assert.equal(legacyOps.some((o) => o.setNo === 98), false, 'bare overview paints no NEW marker');
});
