import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';

function stubContext(log) {
  return {
    canvas: { width: 240, height: 400 },
    getImageData(x, y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) }; },
    putImageData(image, x, y) { log.fills += 1; log.rects.push([x, y, image.width, image.height]); },
    save() { log.saves += 1; },
    restore() { log.restores += 1; },
    beginPath() {},
    rect() {},
    clip() {},
    drawImage(source, x, y) { log.draws.push(source && source.tag); log.drawXY.push([x, y]); },
    fillRect(x, y, w, h) { log.fills += 1; log.rects.push([x, y, w, h]); },
    fillText() {},
    strokeRect() { log.strokes += 1; },
  };
}

function stubFont(log) {
  return {
    measureLine(text) { return { width: text.length * 7, items: [] }; },
    drawLine(ctx, text, x, y) { log.texts.push({ text, x, y }); return { width: 0, drawn: text.length }; },
    drawGlyph(ctx, ch, x, y) { log.texts.push({ text: ch, x, y }); },
    drawFallbackBox() {},
  };
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

class DeferredRenderer extends Renderer {
  constructor(log) {
    super({ width: 0, height: 0, getContext: () => stubContext(log) });
    this.pending = new Map();
  }

  loadImage(url) {
    const slot = this.pending.get(url);
    if (!slot) throw new Error(`renderer test: unexpected load ${url}`);
    return slot.promise;
  }
}

const image = (tag, width = 10, height = 10) => ({ tag, width, height });
const ref = (url) => ({ url, format: 'png' });

const mapState = {
  screen: 'map',
  background: ref('bg'),
  mapW: 100,
  mapH: 100,
  sprites: [{ images: [ref('s0')], parts: [], x: 10, y: 10 }],
  markers: [],
};

const titleState = {
  screen: 'title',
  background: ref('tbg'),
  backgroundAnchor: { x: 120, y: 255, anchor: 0x12 },
  group: [ref('g0')],
  corner: ref('c0'),
  ops: [{ op: 'image', index: 0, x: 1, y: 2, anchor: 9, alpha: 1 }],
};

test('stale map render aborts before touching shared context', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = new DeferredRenderer(log);
  for (const url of ['bg', 's0', 'tbg', 'g0', 'c0']) renderer.pending.set(url, deferred());

  const mapTask = renderer.render(mapState);
  const titleTask = renderer.render(titleState);
  // Title assets resolve first even though the map started earlier.
  renderer.pending.get('tbg').resolve(image('tbg', 97, 113));
  renderer.pending.get('g0').resolve(image('g0'));
  renderer.pending.get('c0').resolve(image('c0', 59, 69));
  assert.equal(await titleTask, 'painted');
  // The late map must not paint over the title.
  renderer.pending.get('bg').resolve(image('bg'));
  renderer.pending.get('s0').resolve(image('s0'));
  assert.equal(await mapTask, null);

  assert.deepEqual(log.draws.filter((tag) => tag === 'bg'), []);
  assert.ok(log.draws.includes('tbg'));
  assert.equal(log.saves, log.restores);
});

test('fresh map render keeps save/restore balanced and returns geometry', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = new DeferredRenderer(log);
  for (const url of ['bg', 's0']) renderer.pending.set(url, deferred());
  const task = renderer.render(mapState);
  renderer.pending.get('bg').resolve(image('bg', 100, 100));
  renderer.pending.get('s0').resolve(image('s0'));
  const geometry = await task;
  assert.deepEqual([geometry.originX, geometry.originY], [70, 150]);
  // Map owner, background, one sprite, effect suffix and cursor have
  // independent balanced clips; the native badge can use LCD coordinates
  // between cursor and suffix without leaking the room clip.
  assert.equal(log.saves, 5);
  assert.equal(log.restores, log.saves);
  assert.ok(log.draws.includes('bg'));
});

const sceneBase = (over = {}) => ({
  screen: 'scene',
  map: {
    background: ref('mbg'), mapW: 100, mapH: 100,
    sprites: [], markers: [],
  },
  overlay: null,
  effectSprite: null,
  effectImage: null,
  face: null,
  frame: null,
  name: null,
  text: null,
  popup: null,
  icons: null,
  ...over,
});

function sceneRenderer(log) {
  const renderer = new DeferredRenderer(log);
  renderer.setFont(stubFont(log));
  return renderer;
}

test('a composed frame paints the blocking choice once and propagates overlay failure', () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const resolved = { state: {}, showMap: null, geometry: null };
  let calls = 0;
  const choice = target => {
    assert.equal(target, renderer);
    calls++;
    target.ctx.globalAlpha = 210 / 255;
    target.ctx.fillRect(32, 132, 176, 20);
    target.ctx.globalAlpha = 1;
  };
  assert.equal(renderer.paintComposedScene(resolved, { choice }).status, 'painted');
  assert.equal(calls, 1, 'a second alpha fill makes the native choice bars opaque');
  assert.equal(log.rects.filter(r => r.join(',') === '32,132,176,20').length, 1);
  const failure = new Error('choice art unavailable');
  assert.throws(() => renderer.paintComposedScene(resolved, { choice() { throw failure; } }), error => error === failure);
});

test('scene paints namebox before name with exact native rects', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.pending.set('mbg', deferred());
  const state = sceneBase({
    map: null,
    frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
    name: {
      text: '???', x: 6, y: 315, align: 'left', color: '#000',
      box: { x: 1, y: 313, w: 43, h: 15 },
      slants: [
        { x: 44, y: 314, w: 2, h: 14 },
        { x: 46, y: 315, w: 1, h: 13 },
        { x: 47, y: 316, w: 1, h: 12 },
        { x: 48, y: 318, w: 1, h: 10 },
      ],
    },
  });
  const task = renderer.render(state);
  const result = await task;
  assert.equal(result.status, 'painted');
  // Namebox rect + 4 slant strips + frame fill = fills; box drawn first.
  assert.ok(log.rects.some((r) => r.join(',') === '1,313,43,15'));
  assert.ok(log.rects.some((r) => r.join(',') === '44,314,2,14'));
  const boxIndex = log.rects.findIndex((r) => r.join(',') === '1,313,43,15');
  const frameIndex = log.rects.findIndex((r) => r.join(',') === '1,328,238,57');
  assert.ok(boxIndex > frameIndex); // frame, then namebox, then name text
  assert.ok(log.texts.some((t) => t.text === '???' && t.x === 6 && t.y === 315));
});

test('scene popup uses native font heading+subject; unknown id diagnoses', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const known = await renderer.render(sceneBase({
    map: null, popup: { keywordId: 79, heading: '키워드 입수', subject: '퀵세이브' },
  }));
  assert.equal(known.status, 'painted');
  assert.ok(log.texts.some((t) => t.text === '키워드 입수'));
  assert.ok(log.texts.some((t) => t.text === '퀵세이브'));
  assert.ok(log.strokes >= 1); // plain readable box (styling NOT pixel-identical)

  const log2 = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer2 = sceneRenderer(log2);
  const unknown = await renderer2.render(sceneBase({ map: null, popup: { keywordId: 99 } }));
  assert.equal(unknown.status, 'painted');
  assert.ok(log2.texts.some((t) => t.text.includes('99')), 'unknown id must diagnose, never blank');
});

test('scene skips map when skipMap set and keeps painted/stale contract', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  // No 'mbg' pending entry: a map paint would throw on unexpected load.
  const result = await renderer.render(sceneBase({ map: { background: ref('mbg'), mapW: 10, mapH: 10, sprites: [], markers: [] }, skipMap: true }));
  assert.equal(result.status, 'painted');
  assert.equal(result.geometry, null);
  assert.equal(log.saves, 0); // paintMap clip scope never entered

  // Stale scene render never touches the shared context.
  const logS = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const staleRenderer = sceneRenderer(logS);
  staleRenderer.pending.set('mbg', deferred());
  const first = staleRenderer.render(sceneBase());
  const second = staleRenderer.render(sceneBase({ map: null }));
  assert.equal((await second).status, 'painted');
  staleRenderer.pending.get('mbg').resolve(image('mbg', 10, 10));
  const staleResult = await first;
  assert.equal(staleResult.status, 'stale');
  assert.equal(staleResult.geometry, null);
  assert.ok(!logS.draws.includes('mbg'), 'stale scene must never paint');
});

test('scene icon callback uses drawX once (no second -3)', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const art = image('icon0', 23, 11);
  renderer.loadImage = async () => art;
  const page = {
    lines: [{
      width: 23, occupied: 23,
      items: [{ kind: 'icon', iconIndex: 0, letter: 'a', x: 10, drawX: 7, advance: 23, color: '#fff', rawIndex: 0 }],
    }],
  };
  const result = await renderer.render(sceneBase({ map: null, text: { page, x: 11, y: 337 }, icons: [{ url: 'i0', format: 'png' }] }));
  assert.equal(result.status, 'painted');
  // drawX (7) + originX (11) = 18; logical x (10) would give 21.
  assert.deepEqual(log.drawXY[log.drawXY.length - 1], [18, 337]);
});

test('deferred minimap overlay resolved after close paints nothing', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.setFont(stubFont(log));
  const plan = {
    available: true,
    note: { images: [ref('note')], parts: [], x: 0, y: 0 },
    drawList: [],
    currentRoomDraw: null,
    titles: [{ text: '5층', x: 120, y: 124, color: '#000', align: 'right' }],
  };
  renderer.pending.set('note', deferred());
  let valid = true;
  const task = renderer.renderMinimapOverlay(plan, { isValid: () => valid });
  valid = false; // close/forceClose before assets resolve
  renderer.invalidate(); // generation cancellation without a later repaint
  renderer.pending.get('note').resolve(image('note'));
  assert.equal(await task, 'stale');
  assert.equal(log.fills, 0); // ZERO canvas mutations
  assert.deepEqual(log.draws, []);
  assert.deepEqual(log.texts, []);
  // A later valid overlay still paints (stale work never clobbered it).
  const log2 = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer2 = sceneRenderer(log2);
  renderer2.setFont(stubFont(log2));
  const plan2 = {
    available: true,
    note: { images: [{ url: 'n2', format: 'png' }], parts: [], x: 0, y: 0 },
    drawList: [],
    currentRoomDraw: null,
    titles: [],
  };
  renderer2.loadImage = async () => image('n2');
  assert.equal(await renderer2.renderMinimapOverlay(plan2, { isValid: () => true }), 'painted');
  assert.ok(log2.fills >= 1);
});

test('minimap overlay with a dead opening never consumes a generation', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  renderer.setFont(stubFont(log));
  const before = renderer.generation;
  const plan = { available: true, note: null, drawList: [], currentRoomDraw: null, titles: [] };
  assert.equal(await renderer.renderMinimapOverlay(plan, { isValid: () => false }), 'stale');
  assert.equal(renderer.generation, before); // no bump, so a live overlay stays current
  assert.equal(log.fills, 0);
});

test('scene rejects non-finite draw positions', async () => {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  await assert.rejects(() => renderer.render(sceneBase({ map: null, name: { text: 'x', x: NaN, y: 315 } })), TypeError);
  await assert.rejects(() => renderer.render(sceneBase({ map: null, text: { page: { lines: [] }, x: 11, y: Infinity } })), TypeError);
});

function titleOrderHarness() {
  const log = { saves: 0, restores: 0, draws: [], drawXY: [], fills: 0, rects: [], strokes: 0, texts: [] };
  const renderer = sceneRenderer(log);
  const order = [];
  const fillRect = renderer.ctx.fillRect.bind(renderer.ctx);
  renderer.ctx.fillRect = (x, y, w, h) => {
    if (w === 240 && h === 31) order.push('title');
    return fillRect(x, y, w, h);
  };
  const resolved = { state: { title: { counter: 10, showW: 240, showBottom: 348 } }, showMap: null, geometry: null };
  return { renderer, order, resolved };
}

test('pack1 room commit paints the acquisition popup after choice but before the map title', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const out = renderer.paintComposedScene(resolved, {
    choice: () => { order.push('choice'); },
    acquire: (target) => { assert.equal(target, renderer); order.push('acquire'); },
  });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['choice', 'acquire', 'title']);
});

test('commitPreparedScene threads the acquisition closure ahead of the title', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const prepared = { status: 'ready', generation: renderer.generation, geometry: null, resolved };
  const out = renderer.commitPreparedScene(prepared, {
    acquire: (target) => { assert.equal(target, renderer); order.push('acquire'); },
  });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['acquire', 'title']);
});

test('room commit without an acquisition keeps the choice-then-title order', () => {
  const { renderer, order, resolved } = titleOrderHarness();
  const out = renderer.paintComposedScene(resolved, { choice: () => { order.push('choice'); } });
  assert.equal(out.status, 'painted');
  assert.deepEqual(order, ['choice', 'title']);
});
