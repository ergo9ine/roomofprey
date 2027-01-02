/**
 * Pure-Node multi-surface audit harness for the Pack 3 RGB565
 * renderer: builds a headless `Rop3Renderer` (null canvas, fs-backed
 * asset bytes) and compares `Rop3Fb565` surfaces against independent
 * `rop3ArrayFb565` / `prim565` reference lanes word by word over real
 * `public/assets3/` art. Zero canvas implementations, zero DOM
 * globals, modelled directly on `rop2-fb565-harness.mjs`.
 *
 * Run the smoke scene with: `node tools/rop-audit/rop3-fb565-harness.mjs --smoke`
 * Render the eight Pack-3 surfaces with:
 * `node tools/rop-audit/rop3-fb565-harness.mjs --audit-surfaces`
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  Rop3Fb565,
  Rop3Renderer,
  createRop3Fb565ContextShim,
  executeDrawList,
} from '../../src/packs/rop3/presentation/render/index.js';
import {
  titlePlanToDrawList,
  mainMenuPlanToDrawList,
  timerHudToDrawList,
} from '../../src/packs/rop3/presentation/render/rop3-draw-list.js';
import {
  ROP3_LEAF565,
  dmBoxBlurLCD,
  dmFillRectAlphaRGB,
  dmFillRectBlendingAlphaRGB3,
  dmFillRectBlendingRGB3,
  dmFillRectRGB,
  dmGrayLcd,
  paintWidePartOp,
  rop3ArrayFb565,
} from '../../src/packs/rop3/presentation/render/prim565.js';
import {
  hsbTransformImage565,
  mirrorDoubleImage565,
} from '../../src/packs/rop3/presentation/render/rop3-draw.js';
import { describeHudBandDraw, paintRoP3HudBand } from '../../src/packs/rop3/presentation/render/hud.js';
import { planRoP3TimerHud } from '../../src/packs/rop3/presentation/render/timer-hud.js';
import {
  describeRoP3MissionPopDraw,
  paintRoP3MissionPop,
} from '../../src/packs/rop3/presentation/render/mission-popup.js';
import {
  describeRoP3SelectDraw,
  paintRoP3SelectPlan,
  rop3SelectGeometryFromLines,
} from '../../src/packs/rop3/presentation/render/select.js';
import { gmAnchorTopLeft } from '../../src/packs/rop3/presentation/ui/frames.js';
import { applyAnchor } from '../../src/platform/primitives/anchors.js';
import { colorNumber } from '../../src/platform/primitives/rgb565.js';

const MAX_FIRST_DIFFS = 20;
const FB_WIDTH = 240;
const FB_HEIGHT = 400;

/** Repository root (two levels above `tools/rop-audit/`). */
export const DEFAULT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
);

/** Resolve a root given as a path string or file URL to an absolute path. */
function toRootAbsolute(root) {
  const text = root instanceof URL ? root.href : String(root ?? '');
  if (text.startsWith('file://')) return fileURLToPath(new URL(text));
  return path.resolve(text);
}

/** Drop any query/fragment suffix from an asset URL. */
function stripUrlSuffix(url) {
  return String(url).split('?')[0].split('#')[0];
}

/** True when `resolved` stays inside `base` (or equals it). */
function isInside(base, resolved) {
  const rel = path.relative(base, resolved);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/**
 * Map an asset URL to a file under `<root>/public/`: `assets3/...` and
 * `/assets3/...` resolve to `<root>/public/assets3/...`. The resolved
 * path must stay inside its base directory, so `..` traversal escapes
 * are rejected instead of reading arbitrary files.
 */
function resolveFetchPath(rootAbs, url) {
  const raw = stripUrlSuffix(url ?? '');
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw) || /^(?:data|blob):/i.test(raw)) {
    throw new Error(`rop3-fb565-harness: refusing non-file asset URL ${String(url)}`);
  }
  const rel = raw.replace(/^\/+/, '').replace(/^\.\//, '');
  if (!rel) throw new Error(`rop3-fb565-harness: empty asset URL ${String(url)}`);
  const publicAbs = path.join(rootAbs, 'public');
  let base = publicAbs;
  let candidate = path.join(publicAbs, rel);
  if (rel.startsWith('public/')) {
    base = rootAbs;
    candidate = path.join(rootAbs, rel);
  }
  const resolved = path.resolve(candidate);
  if (!isInside(base, resolved)) {
    throw new Error(`rop3-fb565-harness: asset URL escapes root: ${String(url)}`);
  }
  return resolved;
}

/** `fetchBytes(url, signal?)` backed by `node:fs/promises` under `rootAbs`. */
function createNodeFetchBytes(rootAbs) {
  return async (url, signal) => {
    if (signal?.aborted) throw signal.reason;
    const file = resolveFetchPath(rootAbs, url);
    const buf = signal ? await readFile(file, { signal }) : await readFile(file);
    return new Uint8Array(buf);
  };
}

/** `Uint16Array` words of a raw word buffer or an fb-like `{ words }` / `{ data }`. */
function wordsOf(value) {
  if (value instanceof Uint16Array) return value;
  if (value?.words instanceof Uint16Array) return value.words;
  if (value?.data instanceof Uint16Array) return value.data;
  throw new TypeError('rop3-fb565-harness: expected Uint16Array words or an fb565 framebuffer');
}

/**
 * Compare two RGB565 word buffers pixel by pixel in one O(N) index
 * loop (never `assert.deepEqual` on TypedArrays). Returns
 * `{ match, diffCount, firstDiffs }` with up to 20
 * `{ index, x, y, actual, expected }` entries (`width` defaults to
 * 240); a length mismatch counts the unpaired tail as diffs.
 */
export function compareFb565Words(actual, expected, width = 240) {
  const a = wordsOf(actual);
  const e = wordsOf(expected);
  const w = Number.isInteger(width) && width > 0 ? width : 240;
  const total = Math.max(a.length, e.length);
  let diffCount = 0;
  const firstDiffs = [];
  for (let i = 0; i < total; i += 1) {
    if (a[i] === e[i]) continue;
    diffCount += 1;
    if (firstDiffs.length < MAX_FIRST_DIFFS) {
      firstDiffs.push({ index: i, x: i % w, y: Math.floor(i / w), actual: a[i], expected: e[i] });
    }
  }
  return { match: diffCount === 0, diffCount, firstDiffs };
}

/** Count RGB565 words that are not zero. */
function countNonZeroWords(words) {
  let count = 0;
  for (let i = 0; i < words.length; i += 1) {
    if (words[i] !== 0) count += 1;
  }
  return count;
}

/* ------------------------------------------------------------------ harness */

/** Manifest image entries owned by one record (`[]` when it owns none). */
function imagesForRecord(manifest, record) {
  const byId = new Map((manifest.images ?? []).map((item) => [item.id, item]));
  return (record?.imageIds ?? []).map((id) => byId.get(id)).filter(Boolean);
}

/**
 * Build a headless Pack-3 harness rooted at `root` (path or file URL):
 * null canvas renderer, traversal-safe `fetchBytes` under
 * `<root>/public/`, and the parsed `public/assets3/manifest.json`
 * (read through the same guard). `loadRecordImages(name)` decodes
 * every image of one manifest record (e.g. `'i/IMG_TITLE_GRA'`);
 * `findManifestRecord(predicate)` returns the first record matching
 * `predicate(record, recordImages)` (a string matches by name).
 */
export async function createRop3Fb565Harness(root = DEFAULT_ROOT) {
  const rootAbs = toRootAbsolute(root);
  const fetchBytes = createNodeFetchBytes(rootAbs);
  const manifestBytes = await fetchBytes('assets3/manifest.json');
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  const renderer = new Rop3Renderer(null, { fetchBytes });
  const findManifestRecord = (predicate) => {
    const records = Array.isArray(manifest.records) ? manifest.records : [];
    if (typeof predicate === 'string') {
      return records.find((record) => record?.name === predicate) ?? null;
    }
    return records.find((record) => predicate(record, imagesForRecord(manifest, record))) ?? null;
  };
  const loadRecordImages = async (recordName) => {
    const record = findManifestRecord(String(recordName));
    if (!record) return [];
    const entries = imagesForRecord(manifest, record);
    const images = [];
    for (const entry of entries) images.push(await renderer.loadImage(entry.src, entry.format));
    return images;
  };
  return { root: rootAbs, manifest, renderer, fetchBytes, findManifestRecord, loadRecordImages };
}

/** First manifest image entry of one source format, or null. */
function firstImageEntry(manifest, format) {
  const images = Array.isArray(manifest?.images) ? manifest.images : [];
  return images.find((item) => item?.format === format && typeof item.src === 'string') ?? null;
}

/** Largest manifest image entry of one source format by pixel area, or null. */
function largestImageEntry(manifest, format) {
  const images = Array.isArray(manifest?.images) ? manifest.images : [];
  let best = null;
  for (const item of images) {
    if (item?.format !== format || typeof item.src !== 'string') continue;
    if (!best || item.width * item.height > best.width * best.height) best = item;
  }
  return best;
}

/** Owning record name of a manifest image entry (first occurrence), or null. */
function entryRecordName(entry) {
  return entry?.occurrences?.[0]?.recordName ?? null;
}

/** Fill a `Rop3Fb565` with one opaque CSS colour. */
function fillAll(fb, color = '#202020') {
  fb.fillRectRgb(0, 0, fb.width, fb.height, color);
}

/** Fill an array-fb reference lane with one opaque CSS colour via prim565. */
function fillArray(fb, color = '#202020') {
  dmFillRectRGB(fb, 0, 0, fb.width, fb.height, color);
}

/** Fresh lane pair: `Rop3Fb565` lane A, `rop3ArrayFb565` lane B, shim over A. */
function lanePair() {
  const a = new Rop3Fb565(FB_WIDTH, FB_HEIGHT);
  const b = rop3ArrayFb565(FB_WIDTH, FB_HEIGHT);
  return { a, b, ctxA: createRop3Fb565ContextShim(a) };
}

/** Category verdict: word parity plus non-zero content on the reference lane. */
function verdict(name, reference, other, extra = {}) {
  const cmp = compareFb565Words(wordsOf(reference), wordsOf(other), reference.width ?? FB_WIDTH);
  const nonZeroPixels = countNonZeroWords(wordsOf(reference));
  return {
    name,
    ...extra,
    ok: cmp.match === true && nonZeroPixels > 0,
    nonZeroPixels,
    diffCount: cmp.diffCount,
    match: cmp.match,
    firstDiffs: cmp.firstDiffs,
  };
}

/* ------------------------------------------- independent reference replicas
 * The array lane cannot run `Fb565.blitImage` (it is a plain
 * `{ data, get, set, fillOpaque }` surface), so the harness re-derives
 * the documented canvas-blend blit semantics (platform fb565
 * `blendedBlitWord` / `blendCanvasWord`: effective alpha
 * `round(srcA * alpha / 255)`, truncated working channels, `/255`
 * source-over rounded per channel) plus the opaque Pack-3 wide-blend
 * leaf (mode table over 5-bit channels, green via `(tG << 6) & 0x7e0`)
 * directly over the array words. Both replicas were pinned against
 * the live framebuffer during harness development (0 diffs). */

/** Canvas `/255` source-over of truncated channels into one 565 word. */
function blendCanvasWordReplica(dstWord, sR, sG, sB, a) {
  const inv = 255 - a;
  const dR = (dstWord >>> 11) << 3;
  const dG = ((dstWord >>> 5) & 0x3f) << 2;
  const dB = (dstWord & 0x1f) << 3;
  const r = Math.round((sR * a + dR * inv) / 255);
  const g = Math.round((sG * a + dG * inv) / 255);
  const b = Math.round((sB * a + dB * inv) / 255);
  return (((r >> 3) << 11) | (((g >> 2) & 0x3f) << 5) | (b >> 3)) & 0xffff;
}

/** Plot one source word onto the array lane with canvas alpha semantics. */
function plotReferencePixel(data, dstX, dstY, srcWord, srcAlpha, alpha) {
  if (srcAlpha === 0) return;
  const effA = Math.round((srcAlpha * alpha) / 255);
  if (effA <= 0) return;
  const p = dstY * FB_WIDTH + dstX;
  if (effA >= 255) {
    data[p] = srcWord & 0xffff;
    return;
  }
  data[p] = blendCanvasWordReplica(
    data[p],
    (srcWord >>> 11) << 3,
    ((srcWord >>> 5) & 0x3f) << 2,
    (srcWord & 0x1f) << 3,
    effA,
  );
}

/**
 * Reference blit of a whole image or sub-rect onto array words at
 * (`x`, `y`), clipped to the 240x400 surface. Supports `sx/sy/sw/sh`,
 * `flipH`, and byte `alpha` (no scaling: `dw === sw` cases only).
 */
function referenceBlit(data, image, x, y, opts = {}) {
  const sx = opts.sx ?? 0;
  const sy = opts.sy ?? 0;
  const sw = opts.sw ?? image.width - sx;
  const sh = opts.sh ?? image.height - sy;
  const alpha = opts.alpha ?? 255;
  for (let j = 0; j < sh; j += 1) {
    for (let i = 0; i < sw; i += 1) {
      const dx = x + i;
      const dy = y + j;
      if (dx < 0 || dy < 0 || dx >= FB_WIDTH || dy >= FB_HEIGHT) continue;
      const srcI = i >= 0 && opts.flipH === true ? image.width - 1 - i : i;
      const si = (sy + j) * image.width + sx + srcI;
      plotReferencePixel(data, dx, dy, image.words[si], image.alpha[si], alpha);
    }
  }
}

/** Reference canvas-alpha rect fill (shim `globalAlpha` + `fillRect` shape). */
function referenceFillCanvasAlpha(data, x, y, w, h, alpha, color) {
  const rgb = colorNumber(color);
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  for (let j = y; j < y + h; j += 1) {
    for (let i = x; i < x + w; i += 1) {
      if (i < 0 || j < 0 || i >= FB_WIDTH || j >= FB_HEIGHT) continue;
      const p = j * FB_WIDTH + i;
      data[p] = blendCanvasWordReplica(data[p], r, g, b, alpha);
    }
  }
}

/**
 * Reference opaque wide-part blend (Pack-3 leaf, alpha 255, no
 * mirror/transpose/scale): every non-transparent source pixel maps
 * through `ROP3_LEAF565.tableValue` per 5-bit channel.
 */
function referenceWideBlendOpaque(data, image, left, top, blend) {
  const tableValue = ROP3_LEAF565.tableValue;
  for (let j = 0; j < image.height; j += 1) {
    for (let i = 0; i < image.width; i += 1) {
      const dx = left + i;
      const dy = top + j;
      if (dx < 0 || dy < 0 || dx >= FB_WIDTH || dy >= FB_HEIGHT) continue;
      const si = j * image.width + i;
      if (image.alpha[si] === 0) continue;
      const src = image.words[si];
      const p = dy * FB_WIDTH + dx;
      const dst = data[p];
      const tR = tableValue(blend, src >> 11, dst >> 11);
      const tG = tableValue(blend, ((src >> 5) & 0x3f) >> 1, ((dst >> 5) & 0x3f) >> 1);
      const tB = tableValue(blend, src & 0x1f, dst & 0x1f);
      data[p] = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
    }
  }
}

/* -------------------------------------------------------------------- smoke */

/** Blit parity of one image: direct fb lane vs array replica lane. */
function blitParity(image, x, y, alpha = 255) {
  const { a, b } = lanePair();
  fillAll(a);
  fillArray(b);
  a.blitImage(image, x, y, { alpha });
  const opts = alpha === 255 ? {} : { alpha };
  referenceBlit(b.data, image, x, y, opts);
  const cmp = compareFb565Words(a.words, b.data, FB_WIDTH);
  return { diffs: cmp.diffCount, nonZeroPixels: countNonZeroWords(a.words) };
}

/**
 * Smoke: load one real `rgb565-indexed` and one real plain `png` image
 * from `public/assets3/manifest.json`, verify `Rop3Fb565` blits
 * against the independent `rop3ArrayFb565` reference for both, then
 * replay a minimal Pack-3 draw list through the live renderer.
 */
export async function runRop3Smoke(root = DEFAULT_ROOT) {
  const harness = await createRop3Fb565Harness(root);
  const { manifest, renderer } = harness;
  const indexedEntry = firstImageEntry(manifest, 'rgb565-indexed');
  const pngEntry = largestImageEntry(manifest, 'png');
  if (!indexedEntry || !pngEntry) {
    throw new Error('rop3-fb565-harness: manifest carries no rgb565-indexed or png image');
  }
  const indexedImage = await renderer.loadImage(indexedEntry.src, indexedEntry.format);
  const pngImage = await renderer.loadImage(pngEntry.src, pngEntry.format);
  const indexed = blitParity(indexedImage, 0, 90);
  const png = blitParity(pngImage, 0, 40);
  const graImages = await harness.loadRecordImages('i/IMG_TITLE_GRA');
  const list = titlePlanToDrawList({
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#101010' },
      { kind: 'gm-image', bank: 'TITLE_GRA', child: 0, x: 120, y: 200, anchor: 9, alpha255: 255 },
    ],
  }, { banks: { 'i/IMG_TITLE_GRA': graImages } });
  renderer.executeDrawList(list);
  const drawListNonZero = countNonZeroWords(renderer.fb.words);
  const nonZeroPixels = indexed.nonZeroPixels + png.nonZeroPixels;
  const ok = indexed.diffs === 0 && png.diffs === 0 && nonZeroPixels > 0
    && drawListNonZero > 0 && renderer.lastDrawList === list;
  return {
    ok,
    nonZeroPixels,
    indexedDiffs: indexed.diffs,
    pngDiffs: png.diffs,
    drawListOps: list.ops.length,
    indexedRecord: entryRecordName(indexedEntry),
    pngRecord: entryRecordName(pngEntry),
  };
}

/* ------------------------------------------------------------ audit assets */

/** Decoded images of `name`, falling back to the first record with art. */
async function recordImagesOrFallback(harness, name) {
  const exact = await harness.loadRecordImages(name);
  if (exact.length > 0) return exact;
  const fallback = harness.findManifestRecord(
    (record) => record?.kind === 'images' && (record.imageIds?.length ?? 0) > 0,
  );
  if (!fallback) throw new Error(`rop3-fb565-harness: no image record for ${name}`);
  return harness.loadRecordImages(fallback.name);
}

/** Real decoded art every audit category draws from. */
async function loadAuditAssets(harness) {
  const indexedEntry = firstImageEntry(harness.manifest, 'rgb565-indexed');
  if (!indexedEntry) throw new Error('rop3-fb565-harness: manifest carries no rgb565-indexed image');
  const [gra, grade, ea, mm, timer, gui, cm, mini] = await Promise.all([
    recordImagesOrFallback(harness, 'i/IMG_TITLE_GRA'),
    recordImagesOrFallback(harness, 'i/IMG_GRADE_12'),
    recordImagesOrFallback(harness, 'i/IMG_EA'),
    recordImagesOrFallback(harness, 'i/MGR_MM'),
    recordImagesOrFallback(harness, 'i/MGR_TIMER'),
    recordImagesOrFallback(harness, 'i/MGR_GUI'),
    recordImagesOrFallback(harness, 'i/MGR_CM'),
    recordImagesOrFallback(harness, 'i/MGR_MINI_10'),
  ]);
  const indexed = await harness.renderer.loadImage(indexedEntry.src, indexedEntry.format);
  return { gra, grade, ea, mm, timer, gui, cm, mini, indexed };
}

/* --------------------------------------------------------- audit categories */

/** 1. Title: title draw-list IR (clear + GM-anchored logos) vs GM-anchor reference blits. */
function auditTitle({ gra, grade, ea }) {
  const plan = {
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
      { kind: 'gm-image', bank: 'TITLE_GRA', child: 0, x: 120, y: 40, anchor: 9, alpha255: 255 },
      { kind: 'gm-image', bank: 'GRADE', child: 0, x: 240, y: 0, flip: 0x10, angle: 0, scale: [100, 100], gray: 0, alpha255: 0xff, anchor: 0x21 },
      { kind: 'gm-image', bank: 'EA', child: 0, x: 120, y: 326, flip: 0, angle: 0, scale: [100, 100], gray: 0, alpha255: 0xff, anchor: 0x11 },
    ],
  };
  const banks = { 'i/IMG_TITLE_GRA': gra, 'i/IMG_GRADE_12': grade, 'i/IMG_EA': ea };
  const list = titlePlanToDrawList(plan, { banks });
  const { a, b } = lanePair();
  executeDrawList(a, list);
  fillArray(b, '#000000');
  const graTop = gmAnchorTopLeft(120, 40, gra[0].width, gra[0].height, 9);
  referenceBlit(b.data, gra[0], graTop[0], graTop[1]);
  const gradeTop = gmAnchorTopLeft(240, 0, grade[0].width, grade[0].height, 0x21);
  referenceBlit(b.data, grade[0], gradeTop[0], gradeTop[1]);
  const eaTop = gmAnchorTopLeft(120, 326, ea[0].width, ea[0].height, 0x11);
  referenceBlit(b.data, ea[0], eaTop[0], eaTop[1]);
  return verdict('title', a, b, { record: 'i/IMG_TITLE_GRA', ops: list.ops.length });
}

/** 2. Main menu: main-menu draw-list IR (clear + gbm rows) vs DM-anchor reference blits. */
function auditMainMenu({ mm }) {
  const plan = {
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
      { kind: 'gbm', record: 'i/MGR_MM', child: 0, x: 120, y: 212, anchor: 0x12 },
      { kind: 'gbm', record: 'i/MGR_MM', child: 5, x: 120, y: 140, anchor: 0x11, alpha255: 0x7f },
    ],
  };
  const list = mainMenuPlanToDrawList(plan, { banks: { 'i/MGR_MM': mm } });
  const { a, b } = lanePair();
  executeDrawList(a, list);
  fillArray(b, '#000000');
  const head = applyAnchor(120, 212, mm[0].width, mm[0].height, 0x12);
  referenceBlit(b.data, mm[0], head[0], head[1]);
  const row = applyAnchor(120, 140, mm[5].width, mm[5].height, 0x11);
  referenceBlit(b.data, mm[5], row[0], row[1], { alpha: 0x7f });
  return verdict('mainmenu', a, b, { record: 'i/MGR_MM', ops: list.ops.length });
}

/** 3. HUD band: HUD painter (mirrored GUI frame pair + buttons) vs anchor reference blits. */
function auditHud({ gui }) {
  const frame = gui[0x16];
  const decodedIG = {
    pages: [{ zones: [{ act: 0, absX1: 0, absY1: FB_HEIGHT - frame.height, absX2: FB_WIDTH, absY2: FB_HEIGHT }] }],
  };
  const plan = describeHudBandDraw({
    decodedIG, barHeight: frame.height, frameWidth: frame.width, touch: true,
  });
  const { a, b, ctxA } = lanePair();
  fillAll(a, '#181818');
  fillArray(b, '#181818');
  const painted = paintRoP3HudBand(ctxA, plan, { banks: { 'i/MGR_GUI': gui } });
  for (const op of plan.ops) {
    const img = gui[op.child];
    const [lx, ty] = applyAnchor(op.x, op.y, img.width, img.height, op.anchor ?? 9);
    const flipped = op.mirror === true || op.mode === 8;
    referenceBlit(b.data, img, lx, ty, flipped ? { flipH: true } : {});
  }
  const result = verdict('hud', a, b, { record: 'i/MGR_GUI', painted: painted.painted });
  return { ...result, ok: result.ok && painted.missing.length === 0 && painted.painted === plan.ops.length };
}

/** 4. Timer HUD: timer draw-list IR (plate passes + strip glyph crops) vs anchor/crop reference. */
function auditTimerHud({ timer }) {
  const plan = planRoP3TimerHud({
    lcd: { CX: 120, CY: 200, W: 240, H: 400, dpy: 20 }, remainingMs: 75430, visible: true,
  });
  const list = timerHudToDrawList(plan, { banks: { 'i/MGR_TIMER': timer } });
  const { a, b } = lanePair();
  executeDrawList(a, list);
  const plate = timer[0];
  const strip = timer[1];
  for (const pass of plan.plate.passes) {
    const [lx, ty] = applyAnchor(plan.plate.x, plan.plate.y, plate.width, plate.height, pass.code);
    referenceBlit(b.data, plate, lx, ty, (pass.mode & 8) !== 0 ? { flipH: true } : {});
  }
  for (const glyph of plan.glyphs) {
    referenceBlit(b.data, strip, glyph.x, glyph.y, { sx: glyph.cropX, sy: 0, sw: glyph.w, sh: glyph.h });
  }
  return verdict('timerhud', a, b, { record: 'i/MGR_TIMER', glyphs: plan.glyphs.length, ops: list.ops.length });
}

/** 5. Mission pop: mission painter (gbm + alpha line + blend strips) vs prim565 array reference. */
function auditMissionPop({ cm }) {
  const ops = describeRoP3MissionPopDraw({ x: 200, y: 100, alpha: 80, alpha2: 0, id: 0 });
  const { a, b, ctxA } = lanePair();
  fillAll(a, '#303030');
  fillArray(b, '#303030');
  const audit = paintRoP3MissionPop(ctxA, ops, { cm });
  for (const op of ops) {
    if (op.kind === 'gbm') referenceBlit(b.data, cm[op.child], op.x - cm[op.child].width, op.y);
    else if (op.kind === 'fillAlpha') dmFillRectAlphaRGB(b, op.x, op.y, op.w, op.h, op.pct, op.color);
    else if (op.kind === 'fillBlendAlpha') dmFillRectBlendingAlphaRGB3(b, op.x, op.y, op.w, op.h, op.mode, op.alpha, op.color);
  }
  const result = verdict('missionpop', a, b, { record: 'i/MGR_CM', painted: audit.painted });
  return { ...result, ok: result.ok && audit.missing.length === 0 };
}

/** 6. Select: select painter (backdrop + GUI clock cells; shim texts are no-ops) vs array reference. */
function auditSelect({ gui }) {
  const geometry = rop3SelectGeometryFromLines({
    op: 87, W: 240, H: 400, lineCounts: [1, 1, 1], factors: [0, 0, 0],
  });
  const plan = describeRoP3SelectDraw({
    geometry,
    texts: ['YES', 'NO', 'MAYBE'],
    sel: 1,
    screen: { W: 240, H: 400, CX: 120 },
    timer: { displaySeconds: 7, frameNo: 0 },
  });
  const { a, b, ctxA } = lanePair();
  fillAll(a, '#101010');
  fillArray(b, '#101010');
  const audit = paintRoP3SelectPlan(ctxA, plan, { clockBank: gui });
  const backdrop = plan.draws.find((d) => d.kind === 'backdrop') ?? null;
  const divider = plan.draws.find((d) => d.kind === 'divider') ?? null;
  const clock = plan.draws.find((d) => d.kind === 'clock') ?? null;
  if (backdrop) referenceFillCanvasAlpha(b.data, backdrop.x, backdrop.y, backdrop.w, backdrop.h, 128, backdrop.rgb);
  if (divider) dmFillRectRGB(b, divider.x, divider.y, divider.w, divider.h, divider.rgb);
  if (clock) {
    if (clock.gateOpen) referenceBlit(b.data, gui[clock.cells.tens.child], clock.x + clock.cells.tens.dx, clock.y);
    referenceBlit(b.data, gui[clock.cells.units.child], clock.x + clock.cells.units.dx, clock.y);
  }
  return verdict('select', a, b, { record: 'i/MGR_GUI', painted: audit.painted, gateOpen: clock?.gateOpen ?? null });
}

/** 7. Effects: box blur + grey + mode-5 blend fills + alpha-0 no-op on both lanes. */
function auditEffectsBlurGray({ indexed }) {
  const { a, b, ctxA } = lanePair();
  fillAll(a);
  fillArray(b);
  a.blitImage(indexed, 0, 90);
  referenceBlit(b.data, indexed, 0, 90);
  const blurA = dmBoxBlurLCD(ctxA, 3);
  const blurB = dmBoxBlurLCD(b, 3);
  const grayA = dmGrayLcd(ctxA);
  const grayB = dmGrayLcd(b);
  dmFillRectBlendingRGB3(ctxA, 10, 10, 100, 50, 5, '#a08060');
  dmFillRectBlendingRGB3(b, 10, 10, 100, 50, 5, '#a08060');
  const beforeNoop = Uint16Array.from(a.words);
  dmFillRectBlendingAlphaRGB3(ctxA, 150, 300, 50, 40, 3, 0, '#a08060');
  dmFillRectBlendingAlphaRGB3(b, 150, 300, 50, 40, 3, 0, '#a08060');
  const noopA = compareFb565Words(a.words, beforeNoop, FB_WIDTH).diffCount === 0;
  const noopB = compareFb565Words(b.data, beforeNoop, FB_WIDTH).diffCount === 0;
  const result = verdict('effects-blur-gray', a, b, { record: 'indexed', blur: blurA, gray: grayA });
  const exact = blurA === 'exact' && blurB === 'exact' && grayA === 'exact' && grayB === 'exact';
  return { ...result, ok: result.ok && exact && noopA && noopB, alphaZeroNoop: noopA && noopB };
}

/** 8. Minigame HSB blend: HSB shift + mirror-double blit, then ROP3_LEAF565 wide part. */
function auditMinigameHsbBlend({ mini }) {
  const src = mini[1] ?? mini[0];
  const shifted = hsbTransformImage565(src, 30, 20, -10);
  const doubled = mirrorDoubleImage565(shifted, 'double');
  const { a, b, ctxA } = lanePair();
  fillAll(a);
  fillArray(b);
  a.blitImage(doubled, 0, 0);
  referenceBlit(b.data, doubled, 0, 0);
  const part = {
    op: 'drawEffect', child: 1, left: 10, top: 80, boxW: src.width, boxH: src.height,
    mode: 0x10, scale: 3, alpha255: 255, angle: 0,
    effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 255 },
    leaf565: ROP3_LEAF565,
  };
  const wide = paintWidePartOp(ctxA, part, src, undefined, 'minigame-hsb-blend');
  referenceWideBlendOpaque(b.data, src, 10, 80, 3);
  const widePixels = wide?.pixels ?? 0;
  const result = verdict('minigame-hsb-blend', a, b, {
    record: 'i/MGR_MINI_10', hsb: '30,20,-10', widePixels,
  });
  return { ...result, ok: result.ok && widePixels > 0 && wide?.audit?.fallback == null };
}

/**
 * Multi-surface audit: render the eight Pack-3 surfaces over real
 * `public/assets3/` art on a `Rop3Fb565` lane and an independent
 * `rop3ArrayFb565` / `prim565` reference lane, verifying non-zero
 * words plus word-level parity across all 96,000 pixels each.
 */
export async function runRop3AuditSurfaces(root = DEFAULT_ROOT) {
  const harness = await createRop3Fb565Harness(root);
  const assets = await loadAuditAssets(harness);
  const categories = [
    auditTitle(assets),
    auditMainMenu(assets),
    auditHud(assets),
    auditTimerHud(assets),
    auditMissionPop(assets),
    auditSelect(assets),
    auditEffectsBlurGray(assets),
    auditMinigameHsbBlend(assets),
  ];
  const passed = categories.filter((category) => category.ok).length;
  return { ok: passed === categories.length, passed, total: 8, categories };
}

/* --------------------------------------------------------------------- CLI */

/** True only when this module is the process entry point. */
function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    /* expected: non-file entry probes fail closed */
    return false;
  }
}

if (isMainModule() && process.argv.includes('--audit-surfaces')) {
  runRop3AuditSurfaces(path.resolve(process.cwd())).then(
    (summary) => {
      console.log(JSON.stringify(summary));
      if (!summary.ok) process.exitCode = 1;
    },
    (error) => {
      console.error(JSON.stringify({ ok: false, mode: 'audit-surfaces', error: String(error?.message ?? error) }));
      process.exitCode = 1;
    },
  );
} else if (isMainModule() && process.argv.includes('--smoke')) {
  runRop3Smoke(path.resolve(process.cwd())).then(
    (summary) => {
      console.log(JSON.stringify(summary));
      if (!summary.ok) process.exitCode = 1;
    },
    (error) => {
      console.error(JSON.stringify({ ok: false, mode: 'smoke', error: String(error?.message ?? error) }));
      process.exitCode = 1;
    },
  );
}
