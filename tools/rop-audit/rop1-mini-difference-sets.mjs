// Pure saved-byte diagnostics. No renderer, source loader, provenance admission,
// production-cause inference, cursor attribution, crop, mask or tolerance.
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { isProxy } from 'node:util/types';

const WIDTH = 240, HEIGHT = 400, PIXELS = WIDTH * HEIGHT, BYTES = PIXELS * 4;
const BITMAP_BYTES = PIXELS / 8;
const BANDS = Object.freeze([[0, 52], [52, 348], [348, 400]].map(Object.freeze));
const TYPED_ARRAY = Object.getPrototypeOf(Uint8Array.prototype);
const arrayLength = Object.getOwnPropertyDescriptor(TYPED_ARRAY, 'length').get;
const arrayByteLength = Object.getOwnPropertyDescriptor(TYPED_ARRAY, 'byteLength').get;
const arrayOffset = Object.getOwnPropertyDescriptor(TYPED_ARRAY, 'byteOffset').get;
const arrayBuffer = Object.getOwnPropertyDescriptor(TYPED_ARRAY, 'buffer').get;
const bufferLength = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'byteLength').get;
const bufferResizable = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, 'resizable')?.get;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export const MINI_DIFFERENCE_SET_LIMITS = Object.freeze({
  width: WIDTH, height: HEIGHT, pixels: PIXELS, rgba_bytes: BYTES,
  bitmap_bytes: BITMAP_BYTES, max_images: 3,
});

function record(value, required, optional, label) {
  if (value === null || typeof value !== 'object' || isProxy(value)
      || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError(`${label}: expected an ordinary literal data record`);
  }
  const keys = Reflect.ownKeys(value), allowed = new Set([...required, ...optional]);
  if (required.some(key => !Object.hasOwn(value, key))
      || keys.some(key => typeof key !== 'string' || !allowed.has(key))) {
    throw new TypeError(`${label}: unexpected or missing field`);
  }
  for (const key of keys) {
    const d = Object.getOwnPropertyDescriptor(value, key);
    if (!d.enumerable || !Object.hasOwn(d, 'value')) {
      throw new TypeError(`${label}.${key}: accessors and hidden fields are not input data`);
    }
  }
}

function snapshot(image, label) {
  record(image, ['width', 'height', 'rgba'], [], label);
  if (image.width !== WIDTH || image.height !== HEIGHT) {
    throw new TypeError(`${label}: exact 240 x 400 dimensions required`);
  }
  const bytes = image.rgba;
  if (isProxy(bytes) || !ArrayBuffer.isView(bytes)
      || ![Uint8Array.prototype, Uint8ClampedArray.prototype, Buffer.prototype]
        .includes(Object.getPrototypeOf(bytes))) {
    throw new TypeError(`${label}.rgba: expected an exact byte typed-array type`);
  }
  const backing = arrayBuffer.call(bytes), offset = arrayOffset.call(bytes);
  if (arrayLength.call(bytes) !== BYTES || arrayByteLength.call(bytes) !== BYTES
      || Object.getPrototypeOf(backing) !== ArrayBuffer.prototype
      || bufferLength.call(backing) < offset + BYTES
      || (bufferResizable && bufferResizable.call(backing))) {
    throw new TypeError(`${label}.rgba: bounded, attached, non-shared, non-resizable bytes required`);
  }
  // Intrinsic getters and a fresh standard view bypass caller-owned iterators,
  // species constructors and shadowed typed-array accessors. Never write input.
  const copy = new Uint8Array(BYTES);
  copy.set(new Uint8Array(backing, offset, BYTES));
  return copy;
}

const empty = () => new Uint8Array(BITMAP_BYTES);
const mark = (map, index) => { map[index >>> 3] |= 1 << (index & 7); };
const marked = (map, index) => (map[index >>> 3] >>> (index & 7)) & 1;
const rgb565 = (b, p) => ((b[p] >>> 3) << 11) | ((b[p + 1] >>> 2) << 5) | (b[p + 2] >>> 3);

function describeSet(map) {
  let count = 0, minX = WIDTH, minY = HEIGHT, maxX = -1, maxY = -1;
  const rowCounts = Array(HEIGHT).fill(0);
  for (let i = 0; i < PIXELS; i++) if (marked(map, i)) {
    const x = i % WIDTH, y = Math.floor(i / WIDTH);
    count++; rowCounts[y]++;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return {
    count,
    bounds: count ? { x_start: minX, y_start: minY, x_end_exclusive: maxX + 1, y_end_exclusive: maxY + 1 } : null,
    row_counts: rowCounts,
    bands: BANDS.map(([start, end]) => ({ y_start: start, y_end_exclusive: end,
      count: rowCounts.slice(start, end).reduce((a, b) => a + b, 0) })),
    bitmap_bytes: BITMAP_BYTES,
    bitmap_encoding: 'row-major pixel index y*240+x; least-significant bit first; full 240x400 domain',
    bitmap_sha256: sha(map),
    bitmap_hex: Buffer.from(map.buffer, map.byteOffset, map.byteLength).toString('hex'),
  };
}

function imageSummary(bytes) {
  const nonopaque = empty(), histogram = Array(256).fill(0);
  for (let i = 0; i < PIXELS; i++) {
    const alpha = bytes[i * 4 + 3]; histogram[alpha]++;
    if (alpha !== 255) mark(nonopaque, i);
  }
  const described = describeSet(nonopaque);
  return { rgba_bytes: BYTES, rgba8_sha256: sha(bytes), opaque_pixels: histogram[255],
    nonopaque_pixels: described.count, alpha_histogram: histogram, nonopaque: described };
}

function differences(original, other) {
  const rgba8 = empty(), quantized = empty(), alpha = empty();
  for (let i = 0; i < PIXELS; i++) {
    const p = i * 4;
    if (original[p] !== other[p] || original[p + 1] !== other[p + 1]
        || original[p + 2] !== other[p + 2] || original[p + 3] !== other[p + 3]) mark(rgba8, i);
    if (rgb565(original, p) !== rgb565(other, p)) mark(quantized, i);
    if (original[p + 3] !== other[p + 3]) mark(alpha, i);
  }
  return { rgba8, rgb565: quantized, alpha };
}

function comparison(sets) {
  const rgba8 = describeSet(sets.rgba8);
  return { exact_rgba8_verdict: rgba8.count === 0 ? 'EXACT_RGBA8_EQUAL' : 'EXACT_RGBA8_DIFFERENT',
    differing_rgba8_pixels: rgba8.count,
    coordinate_sets: { rgba8, rgb565: describeSet(sets.rgb565), alpha: describeSet(sets.alpha) } };
}

function partition(raw, control) {
  const removed = empty(), residual = empty(), added = empty(), union = empty();
  for (let i = 0; i < BITMAP_BYTES; i++) {
    removed[i] = raw[i] & ~control[i];
    residual[i] = raw[i] & control[i];
    added[i] = control[i] & ~raw[i];
    union[i] = raw[i] | control[i];
  }
  const a = describeSet(removed), b = describeSet(residual), c = describeSet(added);
  return { removed: a, residual: b, new: c, union: describeSet(union),
    raw_count_preserved: a.count + b.count,
    control_count_preserved: b.count + c.count,
    partition_semantics: 'removed=raw\\control; residual=raw intersect control; new=control\\raw; coordinate sets only' };
}

/**
 * Compare literal saved images: { original, web, control?: image|null }, where
 * image={ width:240, height:400, rgba:Uint8Array|Uint8ClampedArray|Buffer }.
 * Nonopaque images remain diagnostic inputs, never native-frame admission.
 * RGB565 truncates straight RGB8 independently of alpha (no compositing).
 * An optional control is only caller-supplied bytes; this function cannot prove
 * an independent redraw, source provenance, a production cause or an OS cursor.
 */
export function compareMiniDifferenceSets(options) {
  if (arguments.length !== 1) throw new TypeError('expected exactly one comparison data record');
  record(options, ['original', 'web'], ['control'], 'comparison');
  const original = snapshot(options.original, 'original'), web = snapshot(options.web, 'web');
  const control = Object.hasOwn(options, 'control') && options.control !== null
    ? snapshot(options.control, 'control') : null;
  const rawSets = differences(original, web), raw = comparison(rawSets);
  const controlSets = control === null ? null : differences(original, control);
  return {
    schema: 'ROP1_MINI_DIFFERENCE_COORDINATE_SETS_V1',
    status: 'COUNTERFACTUAL_PARTITION_ONLY_NOT_PRODUCTION_CAUSE',
    dimensions: { width: WIDTH, height: HEIGHT, pixels: PIXELS },
    control_status: control === null ? 'NOT_SUPPLIED' : 'SUPPLIED_BYTES_ONLY_INDEPENDENT_REDRAW_NOT_PROVEN',
    source_provenance: 'NOT_ESTABLISHED_BY_THIS_HELPER',
    native_frame_admission: 'NOT_PERFORMED',
    production_cause: 'NOT_ESTABLISHED',
    os_cursor_attribution: 'NOT_ESTABLISHED',
    comparison_policy: { exact_rgba8: 'all four stored channels, no compositing',
      rgb565: 'straight RGB8 truncation r>>3,g>>2,b>>3; alpha compared separately',
      masks: 0, crops: 0, tolerance: 0, alignment_changes: 0 },
    inputs: { original: imageSummary(original), web: imageSummary(web),
      control: control === null ? null : imageSummary(control) },
    raw,
    control: controlSets === null ? null : comparison(controlSets),
    partitions: controlSets === null ? null : Object.fromEntries(['rgba8', 'rgb565', 'alpha']
      .map(key => [key, partition(rawSets[key], controlSets[key])])),
  };
}
