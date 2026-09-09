// Bounded renderer-leaf control, NOT app page-owner/lifecycle parity and NOT
// a newly executed original native frame. We supply descriptor.up ourselves.
// Corrected byte-proof receipt SHA256:
// fe3a8e334eb442b163c3f00a7064ab79e035f6ab2b15ba3e6326109ffc003540
// (rop1-choice-arrow-cause-2026-10-02-v2.json; not a runtime scratch dependency).
// Native EventMgr_drawDnArrow 0x36114 selects p/RMGC[4], anchor9. MainFrame
// modulo6==1 changes only Y by -1; it never turns the bitmap off. The 23
// literal opaque points/color below come from the pinned recovered original
// asset and saved native words, not the production blitter under test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas, sha } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const WIDTH = 240, HEIGHT = 400, PIXELS = 96000, RGBA_BYTES = 384000;
const ARROW_SHA = 'ea4564a78cbfa4da19b722d769b5008c1e8f3022dd97949fbbe40212aaf2781e';
const ELF_SHA = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const ARROW_RGBA = [231, 48, 24, 255], ARROW_WORD = 0xe183;
const BLACK_RGBA = [0, 0, 0, 255];
const INK = Object.freeze([
  [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1],
  [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2],
  [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [3, 4], [4, 4], [5, 4], [4, 5],
]);
// Approved ROP1-B142 (S20-01): genuine 0x0000 black palette entries in p/RMGC[4]
// (28 outline pixels) decode as opaque black instead of transparent; only the 12
// first-0xF81F magenta-key pixels stay transparent.
const BLACK_OUTLINE = Object.freeze([
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0],
  [0, 1], [8, 1], [0, 2], [8, 2],
  [0, 3], [1, 3], [7, 3], [8, 3],
  [1, 4], [2, 4], [6, 4], [7, 4],
  [2, 5], [3, 5], [5, 5], [6, 5],
  [3, 6], [4, 6], [5, 6],
]);
const packedWord = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

// Independent full-frame oracle. It does not call applyAnchor, drawAnchored,
// the renderer, the decoder, or any production bitmap/reveal helper.
function expectedFrame({ x = 219, y = 377, up = false, present = true } = {}) {
  const rgba = Buffer.alloc(RGBA_BYTES), words = new Uint16Array(PIXELS);
  for (let p = 0; p < PIXELS; p++) rgba[p * 4 + 3] = 255;
  let visibleInk = 0;
  if (present) for (const [dx, dy] of INK) {
    const px = x + dx, py = y - (up ? 1 : 0) + dy;
    if (px < 0 || px >= WIDTH || py < 0 || py >= HEIGHT) continue;
    const p = py * WIDTH + px;
    rgba.set(ARROW_RGBA, p * 4); words[p] = ARROW_WORD; visibleInk++;
  }
  return { rgba, words, visibleInk };
}
function actualFrame(renderer) {
  const rgba = Buffer.from(renderer.ctx.getImageData(0, 0, WIDTH, HEIGHT).data);
  assert.equal(rgba.length, RGBA_BYTES);
  const words = new Uint16Array(PIXELS);
  for (let p = 0; p < PIXELS; p++) words[p] = packedWord(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
  return { rgba, words };
}
function assertFrame(renderer, expected, label = '') {
  const actual = actualFrame(renderer);
  assert.deepEqual(actual.words, expected.words, `${label}: every one of 96,000 RGB565 words`);
  assert.deepEqual(actual.rgba, expected.rgba, `${label}: every one of 384,000 RGBA bytes, including outside black/opaque pixels`);
  assert.equal(actual.words.filter(word => word === ARROW_WORD).length, expected.visibleInk, `${label}: literal visible ink count`);
  return actual;
}
async function withCanvas(run) {
  const env = createSoftwareCanvas(ROOT, { gammaControl: true });
  try { await run(env); } finally { env.restore(); }
}
function entryFor(env, child) {
  const record = env.manifest.records.find(row => row.name === 'p/RMGC');
  assert.ok(record && record.imageIds.length > child, 'original p/RMGC child order');
  const entry = env.manifest.images.find(row => row.id === record.imageIds[child]);
  assert.ok(entry); assert.equal(sha(readFileSync(resolve(ROOT, 'public', entry.src.slice(1)))), entry.id);
  return entry;
}
async function arrowAsset(env, renderer) {
  const entry = entryFor(env, 4);
  assert.equal(entry.id, ARROW_SHA); assert.deepEqual([entry.width, entry.height], [9, 7]);
  // Real production asset loading + actual software Canvas, not a dummy image.
  const image = await renderer.loadImage(entry.src, entry.format); await env.settle();
  assert.deepEqual([image.width, image.height], [9, 7]);
  return { image, entry };
}
function paint(renderer, image, descriptor = { x: 219, y: 377, up: false }, choice) {
  // Other layers are absent controls. The real clear/arrow/choice composition
  // executes; this test neither calls the app owner nor claims a whole route.
  const resolved = { state: { arrow: descriptor }, showMap: null, geometry: null, arrowImage: image };
  const result = renderer.paintComposedScene(resolved, { choice });
  assert.equal(result.status, 'painted');
}

test('original ELF arrow leaf selects child4/anchor9 and changes only Y on modulo6 phase1', () => {
  const native = readReviewedNative(readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(native.sha256, ELF_SHA);
  for (const [at, hex] of [
    [0x36134, '09e0a0e3'], // mov lr,#9: fifth argument (anchor), stored at sp below
    [0x3613c, '0610a0e3'], // mov r1,#6 in the reviewed remainder calculation
    [0x36158, '010053e3'], // cmp remainder,#1
    [0x3615c, '0530a011'], // movne r3,r5: ordinary Y
    [0x36160, '01304502'], // subeq r3,r5,#1: phase1 Y-only change
    [0x36164, '0420a0e1'], // mov r2,r4: X unchanged
    [0x36168, '0410a0e3'], // mov r1,#4: child4
    [0x3616c, '00e08de5'], // str lr,[sp]: anchor9 fifth argument
    [0x36170, 'c72300eb'], // BL Gbm_DrawGbmImg, not a line primitive
  ]) assert.equal(native.read(at, 4).toString('hex'), hex, `reviewed native @${at.toString(16)}`);
  const call = native.read(0x36170, 4).readUInt32LE();
  assert.equal(0x36170 + 8 + ((call << 8) >> 8) * 4, 0x3f094);
});

test('Approved ROP1-B142 (S20-01): decoded 9x7 asset has the literal 23 ink pixels, 28 opaque black outline pixels, and 12 transparent key pixels', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const data = image.getContext('2d').getImageData(0, 0, 9, 7).data;
  let count = 0, outlineCount = 0, transparentCount = 0;
  for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) {
    const pixel = [...data.subarray((y * 9 + x) * 4, (y * 9 + x) * 4 + 4)];
    const ink = INK.some(([dx, dy]) => dx === x && dy === y);
    const outline = BLACK_OUTLINE.some(([dx, dy]) => dx === x && dy === y);
    if (ink) { assert.deepEqual(pixel, ARROW_RGBA); assert.equal(packedWord(...pixel), ARROW_WORD); count++; }
    else if (outline) { assert.deepEqual(pixel, BLACK_RGBA, `opaque black outline pixel ${x},${y}`); outlineCount++; }
    else { assert.equal(pixel[3], 0, `transparent magenta-key pixel ${x},${y}`); transparentCount++; }
  }
  assert.equal(count, 23);
  assert.equal(outlineCount, 28);
  assert.equal(transparentCount, 12);
}));

test('actual composed renderer matches literal native full-frame pixels for phases0..5 and 1000/1001/0 wrap descriptors', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const phases = [0, 1, 2, 3, 4, 5, 1000, 1001, 0], frames = [];
  for (const phase of phases) {
    // Explicit renderer-leaf descriptor control: this does NOT prove the app
    // advances/wraps MainFrame correctly or chooses whether an arrow exists.
    const descriptor = { x: 219, y: 377, up: phase % 6 === 1 };
    paint(renderer, image, descriptor);
    frames.push(assertFrame(renderer, expectedFrame(descriptor), `phase${phase}`));
  }
  for (const i of [2, 3, 4, 5, 6, 7, 8]) assert.deepEqual(frames[i].rgba, frames[0].rgba);
  let shiftedPixels = 0;
  for (let p = 0; p < PIXELS; p++) if (frames[0].words[p] !== frames[1].words[p]) shiftedPixels++;
  assert.equal(shiftedPixels, 14, 'same original bitmap, one-pixel Y shift, not an off phase');
}));

test('actual renderer clips the original ink at all framebuffer edges without changing any outside pixel', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  for (const descriptor of [
    { x: -5, y: 10, up: false }, { x: 236, y: 10, up: false },
    { x: 10, y: -3, up: false }, { x: 10, y: 398, up: false },
    { x: 236, y: 398, up: false }, { x: -5, y: -3, up: true },
    { x: 10, y: 0, up: true }, { x: 240, y: 400, up: false },
    { x: -9, y: 10, up: false }, { x: 10, y: -7, up: false },
  ]) {
    paint(renderer, image, descriptor);
    assertFrame(renderer, expectedFrame(descriptor), JSON.stringify(descriptor));
  }
}));

test('an absent arrow or unavailable resolved image leaves the complete black/opaque framebuffer unchanged', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  paint(renderer, image); // Seed a previous visible arrow: absence must really clear it.
  paint(renderer, image, null);
  assertFrame(renderer, expectedFrame({ present: false }), 'descriptor absent');
  paint(renderer, null);
  assertFrame(renderer, expectedFrame({ present: false }), 'resolved image absent');
}));

test('arrow is fully painted exactly once before the actual composition choice callback', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer), calls = [];
  const draw = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (...args) => { calls.push({ kind: 'arrow', image: args[0], x: args[1], y: args[2], anchor: args[3] }); return draw(...args); };
  paint(renderer, image, { x: 219, y: 377, up: false }, target => {
    calls.push({ kind: 'choice' });
    assert.equal(target, renderer);
    assertFrame(target, expectedFrame(), 'complete arrow must exist upon choice callback entry');
    // A visible callback marker proves there is no later arrow repaint that
    // could restore the original orange pixel or duplicate the callback.
    target.ctx.fillStyle = 'rgb(0,255,0)'; target.ctx.fillRect(220, 378, 1, 1);
  });
  assert.deepEqual(calls.map(c => c.kind), ['arrow', 'choice']);
  assert.equal(calls[0].image, image); assert.deepEqual([calls[0].x, calls[0].y, calls[0].anchor], [219, 377, 9]);
  const expected = expectedFrame();
  expected.rgba.set([0, 255, 0, 255], (378 * WIDTH + 220) * 4); expected.words[378 * WIDTH + 220] = 0x07e0; expected.visibleInk--;
  assertFrame(renderer, expected, 'callback remains above arrow, once only');
}));

test('independent whole-frame oracle detects wrong child, color, Y phase and always-arrow negative controls', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const wrongEntry = entryFor(env, 3), wrongChild = await renderer.loadImage(wrongEntry.src, wrongEntry.format); await env.settle();
  const wrongColor = env.createCanvas(9, 7), colorCtx = wrongColor.getContext('2d');
  colorCtx.drawImage(image, 0, 0);
  const pixels = colorCtx.getImageData(0, 0, 9, 7);
  for (let i = 0; i < pixels.data.length; i += 4) if (pixels.data[i + 3]) pixels.data[i] = 232;
  colorCtx.putImageData(pixels, 0, 0);
  const mutants = [
    { name: 'wrong child3', source: wrongChild, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame() },
    { name: 'wrong RGB565 red channel', source: wrongColor, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame() },
    { name: 'missing phase1 Y shift', source: image, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame({ up: true }) },
    { name: 'always arrow despite absent descriptor', source: image, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame({ present: false }) },
  ];
  for (const mutant of mutants) {
    paint(renderer, mutant.source, mutant.descriptor);
    const actual = actualFrame(renderer);
    assert.notDeepEqual(actual.words, mutant.expected.words, `${mutant.name}: RGB565 oracle must reject`);
    assert.notDeepEqual(actual.rgba, mutant.expected.rgba, `${mutant.name}: RGBA oracle must reject`);
    assert.throws(() => assertFrame(renderer, mutant.expected, mutant.name), assert.AssertionError);
  }
}));
