// Synthetic literal bytes only: no PNG decoder, game, native CPU or renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { compareMiniDifferenceSets, MINI_DIFFERENCE_SET_LIMITS } from '../tools/rop-audit/rop1-mini-difference-sets.mjs';

const W = 240, H = 400, N = W * H, B = N * 4;
function image(Type = Uint8Array, alpha = 255) {
  const rgba = Type === Buffer ? Buffer.alloc(B) : new Type(B);
  for (let p = 3; p < B; p += 4) rgba[p] = alpha;
  return { width: W, height: H, rgba };
}
function pixel(im, x, y, values) { im.rgba.set(values, (y * W + x) * 4); return im; }
function coords(set) {
  assert.equal(set.bitmap_hex.length, 24000);
  const b = Buffer.from(set.bitmap_hex, 'hex'); assert.equal(b.length, 12000);
  assert.equal(set.bitmap_sha256, createHash('sha256').update(b).digest('hex'));
  const out = [];
  for (let i = 0; i < N; i++) if ((b[i >> 3] >> (i & 7)) & 1) out.push([i % W, Math.floor(i / W)]);
  assert.equal(out.length, set.count);
  assert.equal(set.row_counts.length, 400);
  assert.equal(set.row_counts.reduce((a, v) => a + v, 0), set.count);
  assert.equal(set.bands.reduce((a, v) => a + v.count, 0), set.count);
  return out;
}
function compare(original, web, control = null) { return compareMiniDifferenceSets({ original, web, control }); }

test('identity retains full raw equality and does not admit provenance or infer a cause', () => {
  const r = compare(image(), image());
  assert.equal(r.status, 'COUNTERFACTUAL_PARTITION_ONLY_NOT_PRODUCTION_CAUSE');
  assert.equal(r.raw.exact_rgba8_verdict, 'EXACT_RGBA8_EQUAL');
  assert.equal(r.raw.differing_rgba8_pixels, 0); assert.equal(r.control_status, 'NOT_SUPPLIED');
  assert.equal(r.partitions, null); assert.equal(r.control, null); assert.equal(r.inputs.control, null);
  assert.equal(r.source_provenance, 'NOT_ESTABLISHED_BY_THIS_HELPER');
  assert.equal(r.native_frame_admission, 'NOT_PERFORMED');
  assert.equal(r.production_cause, 'NOT_ESTABLISHED'); assert.equal(r.os_cursor_attribution, 'NOT_ESTABLISHED');
  assert.deepEqual(r.dimensions, { width: 240, height: 400, pixels: 96000 });
  for (const s of Object.values(r.raw.coordinate_sets)) {
    assert.deepEqual(coords(s), []); assert.equal(s.bounds, null);
  }
  assert.equal(r.inputs.original.opaque_pixels, N); assert.equal(r.inputs.original.nonopaque_pixels, 0);
  assert.equal(r.inputs.original.alpha_histogram[255], N);
});

test('exact edge coordinates, exclusive bounds, row counts and geometric bands retain all pixels', () => {
  const o = image(), w = image(), points = [[0, 0], [1, 51], [0, 52], [239, 347], [238, 348], [239, 399]];
  for (const [x, y] of points) pixel(w, x, y, [255, 255, 255, 255]);
  const r = compare(o, w);
  assert.equal(r.raw.differing_rgba8_pixels, 6);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgba8), points);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgb565), points);
  assert.deepEqual(coords(r.raw.coordinate_sets.alpha), []);
  assert.deepEqual(r.raw.coordinate_sets.rgba8.bounds,
    { x_start: 0, y_start: 0, x_end_exclusive: 240, y_end_exclusive: 400 });
  assert.deepEqual(r.raw.coordinate_sets.rgba8.bands,
    [{ y_start: 0, y_end_exclusive: 52, count: 2 }, { y_start: 52, y_end_exclusive: 348, count: 2 },
      { y_start: 348, y_end_exclusive: 400, count: 2 }]);
});

test('distinct exact RGBA colors in one RGB565 bucket are not an exact raw match', () => {
  const o = image(), w = image(); pixel(w, 80, 90, [7, 3, 7, 255]);
  const r = compare(o, w);
  assert.equal(r.raw.exact_rgba8_verdict, 'EXACT_RGBA8_DIFFERENT');
  assert.deepEqual(coords(r.raw.coordinate_sets.rgba8), [[80, 90]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgb565), []);
  assert.deepEqual(coords(r.raw.coordinate_sets.alpha), []);
});

test('individual RGB565 channel bucket boundaries are compared independently', () => {
  const o = image(), w = image();
  pixel(w, 1, 1, [8, 0, 0, 255]); pixel(w, 2, 1, [0, 4, 0, 255]); pixel(w, 3, 1, [0, 0, 8, 255]);
  assert.deepEqual(coords(compare(o, w).raw.coordinate_sets.rgb565), [[1, 1], [2, 1], [3, 1]]);
});

test('alpha-only changes are raw differences even when RGB565 is equal', () => {
  const o = image(), w = image(); pixel(w, 4, 5, [0, 0, 0, 254]);
  const r = compare(o, w);
  assert.equal(r.raw.exact_rgba8_verdict, 'EXACT_RGBA8_DIFFERENT');
  assert.deepEqual(coords(r.raw.coordinate_sets.alpha), [[4, 5]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgb565), []);
  assert.equal(r.inputs.original.nonopaque_pixels, 0); assert.equal(r.inputs.web.nonopaque_pixels, 1);
  assert.equal(r.inputs.web.alpha_histogram[254], 1); assert.equal(r.inputs.web.alpha_histogram[255], N - 1);
  assert.deepEqual(coords(r.inputs.web.nonopaque), [[4, 5]]);
});

test('transparent RGB bytes are not composited away or treated as an opaque admission', () => {
  const o = image(Uint8Array, 0), w = image(Uint8Array, 0);
  pixel(w, 8, 9, [255, 0, 0, 0]); const r = compare(o, w);
  assert.equal(r.inputs.original.nonopaque_pixels, N); assert.equal(r.inputs.web.nonopaque_pixels, N);
  assert.equal(r.inputs.original.opaque_pixels, 0); assert.equal(r.native_frame_admission, 'NOT_PERFORMED');
  assert.deepEqual(coords(r.raw.coordinate_sets.rgba8), [[8, 9]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgb565), [[8, 9]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.alpha), []);
});

test('equal overlapping totals retain distinct removed, residual and new coordinate sets', () => {
  const o = image(), w = image(), c = image();
  for (const x of [1, 2, 3]) pixel(w, x, 10, [255, 0, 0, 255]);
  for (const x of [2, 3, 4]) pixel(c, x, 10, [255, 0, 0, 255]);
  const r = compare(o, w, c), p = r.partitions.rgba8;
  assert.equal(r.raw.differing_rgba8_pixels, 3); assert.equal(r.control.differing_rgba8_pixels, 3);
  assert.deepEqual(coords(p.removed), [[1, 10]]); assert.deepEqual(coords(p.residual), [[2, 10], [3, 10]]);
  assert.deepEqual(coords(p.new), [[4, 10]]); assert.deepEqual(coords(p.union), [[1, 10], [2, 10], [3, 10], [4, 10]]);
  assert.equal(p.raw_count_preserved, 3); assert.equal(p.control_count_preserved, 3);
  assert.equal(r.raw.exact_rgba8_verdict, 'EXACT_RGBA8_DIFFERENT');
  assert.equal(r.control_status, 'SUPPLIED_BYTES_ONLY_INDEPENDENT_REDRAW_NOT_PROVEN');
});

test('residual means shared coordinates even if control changes the differing value again', () => {
  const o = image(), w = image(), c = image();
  pixel(w, 1, 2, [8, 0, 0, 255]); pixel(c, 1, 2, [16, 0, 0, 255]);
  const r = compare(o, w, c);
  for (const metric of ['rgba8', 'rgb565']) {
    assert.deepEqual(coords(r.partitions[metric].residual), [[1, 2]]);
    assert.deepEqual(coords(r.partitions[metric].removed), []); assert.deepEqual(coords(r.partitions[metric].new), []);
  }
});

test('RGBA8, RGB565 and alpha partitions are independent; control cannot overwrite raw counts', () => {
  const o = image(), w = image(), c = image();
  pixel(w, 1, 2, [7, 3, 7, 255]); pixel(w, 2, 2, [0, 0, 0, 64]); pixel(w, 3, 2, [8, 0, 0, 255]);
  pixel(c, 2, 2, [0, 0, 0, 32]); pixel(c, 4, 2, [0, 0, 0, 0]);
  const r = compare(o, w, c);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgba8), [[1, 2], [2, 2], [3, 2]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.rgb565), [[3, 2]]);
  assert.deepEqual(coords(r.raw.coordinate_sets.alpha), [[2, 2]]);
  assert.deepEqual(coords(r.partitions.rgba8.removed), [[1, 2], [3, 2]]);
  assert.deepEqual(coords(r.partitions.alpha.residual), [[2, 2]]);
  assert.deepEqual(coords(r.partitions.alpha.new), [[4, 2]]);
  assert.equal(r.inputs.control.nonopaque_pixels, 2); assert.equal(r.raw.differing_rgba8_pixels, 3);
});

test('equal raw images stay equal when an unrelated control adds differences', () => {
  const o = image(), w = image(), c = image(); pixel(c, 30, 40, [255, 255, 255, 255]);
  const r = compare(o, w, c);
  assert.equal(r.raw.exact_rgba8_verdict, 'EXACT_RGBA8_EQUAL'); assert.equal(r.raw.differing_rgba8_pixels, 0);
  assert.deepEqual(coords(r.partitions.rgba8.new), [[30, 40]]);
  assert.equal(r.control.exact_rgba8_verdict, 'EXACT_RGBA8_DIFFERENT');
});

test('full-domain checkerboard has a fixed-size exact bitmap and no coordinate truncation', () => {
  const o = image(), w = image();
  for (let i = 0; i < N; i += 2) w.rgba[i * 4] = 255;
  const r = compare(o, w), s = r.raw.coordinate_sets.rgba8;
  assert.equal(s.count, 48000); assert.equal(s.bitmap_hex, '55'.repeat(12000));
  assert.deepEqual(s.row_counts, Array(400).fill(120));
  assert.deepEqual(s.bounds, { x_start: 0, y_start: 0, x_end_exclusive: 239, y_end_exclusive: 400 });
  assert.equal(coords(s).length, 48000);
  assert.deepEqual(s.bands.map(b => b.count), [6240, 35520, 6240]);
});

test('all differing pixels include the final pixel with complete full-domain bounds', () => {
  const o = image(), w = image(); for (let p = 0; p < B; p += 4) w.rgba[p] = 255;
  const s = compare(o, w).raw.coordinate_sets.rgba8;
  assert.equal(s.count, 96000); assert.equal(s.bitmap_hex, 'ff'.repeat(12000));
  assert.deepEqual(s.bounds, { x_start: 0, y_start: 0, x_end_exclusive: 240, y_end_exclusive: 400 });
  assert.equal(s.row_counts[399], 240);
});

test('Uint8Array, Uint8ClampedArray and Buffer are accepted without mutating their bytes or descriptors', () => {
  const original = image(Uint8Array), web = image(Uint8ClampedArray), control = image(Buffer);
  pixel(web, 1, 1, [9, 8, 7, 6]); pixel(control, 2, 2, [5, 4, 3, 2]);
  const inputs = [original, web, control], snapshots = inputs.map(im => Buffer.from(im.rgba));
  const refs = inputs.map(im => im.rgba), r = compare(original, web, control);
  inputs.forEach((im, i) => { assert.equal(im.rgba, refs[i]); assert.deepEqual(Buffer.from(im.rgba), snapshots[i]);
    assert.deepEqual(Object.keys(im), ['width', 'height', 'rgba']); });
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r);
  assert.deepEqual(compare(original, web, control), r);
  assert.ok(JSON.stringify(r).length < 800000, 'fixed-domain serializable output is bounded');
});

test('ordinary frozen records and fixed-length subviews are accepted', () => {
  const backing = new Uint8Array(B + 100), rgba = new Uint8Array(backing.buffer, 50, B);
  for (let p = 3; p < B; p += 4) rgba[p] = 255;
  const im = Object.freeze({ width: W, height: H, rgba });
  const opts = Object.freeze({ original: im, web: im });
  assert.equal(compareMiniDifferenceSets(opts).raw.exact_rgba8_verdict, 'EXACT_RGBA8_EQUAL');
});

test('typed-array shadow getters and iterators are not invoked', () => {
  const o = image(), w = image(); let calls = 0;
  Object.defineProperty(w.rgba, 'buffer', { get() { calls++; throw new Error('shadow buffer'); } });
  Object.defineProperty(w.rgba, 'length', { get() { calls++; throw new Error('shadow length'); } });
  w.rgba[Symbol.iterator] = () => { calls++; throw new Error('iterator'); };
  assert.equal(compare(o, w).raw.differing_rgba8_pixels, 0); assert.equal(calls, 0);
});

const invalidOptions = [
  ['undefined options', () => undefined], ['null options', () => null], ['array options', () => []],
  ['null prototype options', () => Object.assign(Object.create(null), { original: image(), web: image() })],
  ['missing original', () => ({ web: image() })], ['missing web', () => ({ original: image() })],
  ['unknown label cannot grant source provenance', () => ({ original: image(), web: image(), source: 'APK VERIFIED' })],
  ['symbol override', () => ({ original: image(), web: image(), [Symbol('mask')]: false })],
  ['undefined explicit control', () => ({ original: image(), web: image(), control: undefined })],
  ['extra crop option', () => ({ original: image(), web: image(), crop: [0, 0, 1, 1] })],
];
for (const [name, make] of invalidOptions) test(`reject ${name}`, () => assert.throws(() => compareMiniDifferenceSets(make()), TypeError));

const invalidImages = [
  ['width string', () => ({ ...image(), width: '240' })], ['height mismatch', () => ({ ...image(), height: 399 })],
  ['negative width', () => ({ ...image(), width: -240 })], ['fractional height', () => ({ ...image(), height: 400.5 })],
  ['NaN dimension', () => ({ ...image(), width: NaN })], ['missing dimension', () => ({ height: H, rgba: new Uint8Array(B) })],
  ['extra image field', () => ({ ...image(), cursor: 'OS' })], ['ordinary byte array', () => ({ ...image(), rgba: Array(B).fill(0) })],
  ['DataView', () => ({ ...image(), rgba: new DataView(new ArrayBuffer(B)) })],
  ['Uint16Array', () => ({ ...image(), rgba: new Uint16Array(B / 2) })],
  ['too few bytes', () => ({ ...image(), rgba: new Uint8Array(B - 1) })],
  ['too many bytes', () => ({ ...image(), rgba: new Uint8Array(B + 1) })],
  ['typed-array subclass', () => { class Custom extends Uint8Array {} return { ...image(), rgba: new Custom(B) }; }],
  ['shared backing', () => ({ ...image(), rgba: new Uint8Array(new SharedArrayBuffer(B)) })],
  ['resizable backing', () => ({ ...image(), rgba: new Uint8Array(new ArrayBuffer(B, { maxByteLength: B + 1 })) })],
  ['detached backing', () => { const b = new ArrayBuffer(B), rgba = new Uint8Array(b); structuredClone(b, { transfer: [b] }); return { ...image(), rgba }; }],
  ['proxy bytes', () => ({ ...image(), rgba: new Proxy(new Uint8Array(B), {}) })],
  ['proxy image', () => new Proxy(image(), {})],
];
for (const [name, make] of invalidImages) test(`reject ${name}`, () => assert.throws(() => compareMiniDifferenceSets({ original: image(), web: make() }), TypeError));

test('accessor and non-enumerable input fields are rejected before getter execution', () => {
  let calls = 0;
  const get = () => { calls++; throw new Error('must never execute'); };
  const options = { original: image(), web: image() };
  Object.defineProperty(options, 'control', { enumerable: true, get });
  assert.throws(() => compareMiniDifferenceSets(options), TypeError);
  const im = image(); Object.defineProperty(im, 'rgba', { enumerable: true, get });
  assert.throws(() => compareMiniDifferenceSets({ original: image(), web: im }), TypeError);
  const hidden = { original: image(), web: image() }; Object.defineProperty(hidden, 'control', { value: null });
  assert.throws(() => compareMiniDifferenceSets(hidden), TypeError); assert.equal(calls, 0);
});

test('strict single-record API rejects extra positional arguments and proxy options', () => {
  assert.throws(() => compareMiniDifferenceSets({ original: image(), web: image() }, null), TypeError);
  assert.throws(() => compareMiniDifferenceSets(new Proxy({ original: image(), web: image() }, {})), TypeError);
  assert.deepEqual(MINI_DIFFERENCE_SET_LIMITS, { width: W, height: H, pixels: N, rgba_bytes: B, bitmap_bytes: 12000, max_images: 3 });
  assert.equal(Object.isFrozen(MINI_DIFFERENCE_SET_LIMITS), true);
});
