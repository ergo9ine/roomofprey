/**
 * Pure-Node audit harness for the Pack 2 RGB565 renderer: builds a
 * headless `Rop2Renderer` (null canvas, fs-backed asset bytes) and
 * compares its framebuffer against independent reference lanes word by
 * word. Zero canvas implementations, zero DOM globals.
 *
 * Run the smoke scene with: `node tools/rop-audit/rop2-fb565-harness.mjs --smoke`
 * Render the ten Pack-2 visual categories with:
 * `node tools/rop-audit/rop2-fb565-harness.mjs --audit-surfaces`
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  Rop2Fb565,
  Rop2Renderer,
  blitRop2Image,
  createRop2Fb565ContextShim,
  executeDrawList,
} from '../../src/packs/rop2/presentation/render/index.js';
import {
  ROP2_DRAW_LIST_SCHEMA,
  acquisitionPlanToDrawList,
  selectPlanToDrawList,
  timerHudToDrawList,
  titlePlanToDrawList,
} from '../../src/packs/rop2/presentation/render/rop2-draw-list.js';
import {
  paintRoP2TimerHud,
  planTimerHud,
  rop2TimerReadout,
} from '../../src/packs/rop2/presentation/render/room.js';
import { paintRoP2BackdropBlend565 } from '../../src/packs/rop2/presentation/render/menu.js';
import { paintRoP2CollectionPlan } from '../../src/packs/rop2/presentation/render/collection.js';
import { paintRoP2SecondaryPlan } from '../../src/packs/rop2/presentation/render/secondary.js';
import { paintRoP2SelectPlan } from '../../src/packs/rop2/presentation/render/select.js';
import {
  ROP2_ACQ,
  paintRoP2Acquisition,
} from '../../src/packs/rop2/presentation/render/acquisition.js';
import { paintRoP2QuickMenu } from '../../src/packs/rop2/presentation/render/quick-menu.js';
import {
  fillRectAlphaRGB565,
  paintFadeOverlay,
  paintMapDrawEffect,
} from '../../src/packs/rop2/presentation/render/effects.js';
import {
  ROP2_POPUP_FRAME_BANDS,
  dmFillRectAlphaRGB,
  dmFillRectBlendingRGB,
} from '../../src/packs/rop2/presentation/render/prim565.js';
import { applyAnchor } from '../../src/platform/primitives/anchors.js';
import { pctToAlphaByte } from '../../src/platform/primitives/rgb565.js';

const MAX_FIRST_DIFFS = 20;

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
 * Map an asset URL to a file under `<root>/public/`: `assets2/...` and
 * `/assets2/...` resolve to `<root>/public/assets2/...`. The resolved
 * path must stay inside its base directory, so `..` traversal escapes
 * are rejected instead of reading arbitrary files.
 */
function resolveFetchPath(rootAbs, url) {
  const raw = stripUrlSuffix(url ?? '');
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw) || /^(?:data|blob):/i.test(raw)) {
    throw new Error(`rop2-fb565-harness: refusing non-file asset URL ${String(url)}`);
  }
  const rel = raw.replace(/^\/+/, '').replace(/^\.\//, '');
  if (!rel) throw new Error(`rop2-fb565-harness: empty asset URL ${String(url)}`);
  const publicAbs = path.join(rootAbs, 'public');
  let base = publicAbs;
  let candidate = path.join(publicAbs, rel);
  if (rel.startsWith('public/')) {
    base = rootAbs;
    candidate = path.join(rootAbs, rel);
  }
  const resolved = path.resolve(candidate);
  if (!isInside(base, resolved)) {
    throw new Error(`rop2-fb565-harness: asset URL escapes root: ${String(url)}`);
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

/** `Uint16Array` words of a raw word buffer or an fb-like `{ words }`. */
function wordsOf(value) {
  if (value instanceof Uint16Array) return value;
  if (value?.words instanceof Uint16Array) return value.words;
  throw new TypeError('rop2-fb565-harness: expected Uint16Array words or an fb565 framebuffer');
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
 * Build a headless Pack-2 harness rooted at `root` (path or file URL):
 * null canvas renderer, traversal-safe `fetchBytes` under
 * `<root>/public/`, and the parsed `public/assets2/manifest.json`
 * (read through the same guard). `loadRecordImages(name)` decodes
 * every image of one manifest record (e.g. `'i/IMG_TITLE'`);
 * `findManifestRecord(predicate)` returns the first record matching
 * `predicate(record, recordImages)` (a string matches by name).
 */
export async function createRop2Fb565Harness(root = DEFAULT_ROOT) {
  const rootAbs = toRootAbsolute(root);
  const fetchBytes = createNodeFetchBytes(rootAbs);
  const manifestBytes = await fetchBytes('assets2/manifest.json');
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
  const renderer = new Rop2Renderer(null, { fetchBytes });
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

/** Fill a framebuffer with one opaque CSS colour. */
function fillAll(fb, color = '#202020') {
  fb.fillRectRgb(0, 0, fb.width, fb.height, color);
}

/** Fresh independent lane pair: framebuffers plus their context shims. */
function lanePair() {
  const a = new Rop2Fb565(240, 400);
  const b = new Rop2Fb565(240, 400);
  return {
    a,
    b,
    ctxA: createRop2Fb565ContextShim(a),
    ctxB: createRop2Fb565ContextShim(b),
  };
}

/** Category verdict: word parity plus non-zero content on the reference lane. */
function verdict(name, reference, other, extra = {}) {
  const cmp = compareFb565Words(reference.words, other.words, reference.width);
  const nonZeroPixels = countNonZeroWords(reference.words);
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

/** Wrap bare ops in the frozen Pack-2 draw-list envelope. */
function envelope(ops) {
  return Object.freeze({ schema: ROP2_DRAW_LIST_SCHEMA, ops: Object.freeze([...ops]) });
}

/* -------------------------------------------------------------------- smoke */

/** Blit one image on two fresh lanes (direct fb vs shim) and compare words. */
function blitParity(image, x, y) {
  const { a, b, ctxB } = lanePair();
  fillAll(a);
  fillAll(b);
  a.blitImage(image, x, y);
  ctxB.drawImage(image, x, y);
  const cmp = compareFb565Words(a.words, b.words, a.width);
  return { diffs: cmp.diffCount, nonZeroPixels: countNonZeroWords(a.words) };
}

/**
 * Smoke: load one real `rgb565-indexed` and one real plain `png` image
 * from `public/assets2/manifest.json`, verify direct
 * `fb.blitImage` vs shim `drawImage` parity for both, then replay a
 * minimal `rop2-draw-list/1` list through the live renderer.
 */
export async function runRop2Smoke(root = DEFAULT_ROOT) {
  const harness = await createRop2Fb565Harness(root);
  const { manifest, renderer } = harness;
  const indexedEntry = firstImageEntry(manifest, 'rgb565-indexed');
  const pngEntry = largestImageEntry(manifest, 'png');
  if (!indexedEntry || !pngEntry) {
    throw new Error('rop2-fb565-harness: manifest carries no rgb565-indexed or png image');
  }
  const indexedImage = await renderer.loadImage(indexedEntry.src, indexedEntry.format);
  const pngImage = await renderer.loadImage(pngEntry.src, pngEntry.format);
  const indexed = blitParity(indexedImage, 0, 90);
  const png = blitParity(pngImage, 0, 40);
  const list = titlePlanToDrawList({
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#101010' },
      { kind: 'image', image: indexedImage, x: 120, y: 200, anchor: 0x12, alpha: 255 },
    ],
  });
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
  if (!fallback) throw new Error(`rop2-fb565-harness: no image record for ${name}`);
  return harness.loadRecordImages(fallback.name);
}

/** Real decoded art every audit category draws from. */
async function loadAuditAssets(harness) {
  const pngEntry = largestImageEntry(harness.manifest, 'png');
  if (!pngEntry) throw new Error('rop2-fb565-harness: manifest carries no png image');
  const [title, timer, stimer, gov, gui, cmenu, items] = await Promise.all([
    recordImagesOrFallback(harness, 'i/IMG_TITLE'),
    recordImagesOrFallback(harness, 'i/IMG_TIMER'),
    recordImagesOrFallback(harness, 'i/IMG_STIMER'),
    recordImagesOrFallback(harness, 'i/IMG_GOV'),
    recordImagesOrFallback(harness, 'i/IMG_GUI'),
    recordImagesOrFallback(harness, 'i/IMG_CMENU'),
    recordImagesOrFallback(harness, 'i/IMG_I'),
  ]);
  const png = await harness.renderer.loadImage(pngEntry.src, pngEntry.format);
  return { title, timer, stimer, gov, gui, cmenu, items, png };
}

/** `[r8, g8, b8]` channels of a `0xRRGGBB` popup band colour. */
function bandRgb(color) {
  return [(color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff];
}

/** Reference lane for a style-1 popup frame: seven alpha bands on words. */
function paintPopupBandsReference(fb, x, y, w, h, alphaPct) {
  const alpha = pctToAlphaByte(alphaPct);
  const body = h - 6;
  const rows = [
    { dy: 0, hh: 1 }, { dy: 1, hh: 1 }, { dy: 2, hh: 1 },
    { dy: 3, hh: body }, { dy: 3 + body, hh: 1 }, { dy: 4 + body, hh: 1 }, { dy: 5 + body, hh: 1 },
  ];
  rows.forEach((row, index) => {
    fb.fillAlphaRect(x, y + row.dy, w, row.hh, alpha, bandRgb(ROP2_POPUP_FRAME_BANDS[index]));
  });
}

/* --------------------------------------------------------- audit categories */

/** 1. Title: draw-list IR (clear + real bank image) vs direct blit. */
function auditTitle({ title }) {
  const image = title[0];
  const { a, b, ctxB } = lanePair();
  const list = titlePlanToDrawList({
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#202020' },
      { kind: 'image', image, x: 120, y: 200, anchor: 0x12, alpha: 255 },
    ],
  });
  executeDrawList(a, list);
  fillAll(b);
  const [ax, ay] = applyAnchor(120, 200, image.width, image.height, 0x12);
  blitRop2Image(ctxB, image, ax, ay);
  return verdict('title', a, b, { record: 'i/IMG_TITLE', ops: list.ops.length });
}

/** 2. Room timer HUD: timer painter vs timer draw-list sub-rect blits. */
function auditTimerHud({ timer }) {
  const strip = timer[0];
  const cells = planTimerHud({ readout: rop2TimerReadout(75430), showY: 219 });
  const { a, b, ctxA } = lanePair();
  fillAll(a, '#101010');
  fillAll(b, '#101010');
  paintRoP2TimerHud(ctxA, cells, strip);
  const ops = timerHudToDrawList(cells, strip);
  executeDrawList(b, envelope(ops));
  return verdict('room-timer-hud', a, b, { record: 'i/IMG_TIMER', cells: cells.length, ops: ops.length });
}

/** 3. Menu backdrop: backdrop blend painter vs direct blending fill. */
function auditMenuBackdrop({ title }) {
  const { a, b, ctxA, ctxB } = lanePair();
  fillAll(a);
  fillAll(b);
  a.blitImage(title[1], 20, 60);
  b.blitImage(title[1], 20, 60);
  const d = { x: 15, y: 55, w: 190, h: 170, rgb: '#7a6a55', blendMode: 3 };
  dmFillRectBlendingRGB(ctxA, d.x, d.y, d.w, d.h, d.blendMode, d.rgb);
  const painted = paintRoP2BackdropBlend565(ctxB, d);
  const result = verdict('menu-backdrop', a, b, { record: 'i/IMG_TITLE', painted });
  return { ...result, ok: result.ok && painted === true };
}

/** 4. Collection: collection painter vs direct blit + word rects/bands. */
function auditCollection({ items }) {
  const icon = items[0];
  const plan = {
    kind: 'rop2-collection',
    view: 'main',
    draws: [
      { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#141414' },
      { kind: 'rect', x: 20, y: 30, w: 200, h: 14, rgb: '#2a2a2a' },
      { kind: 'slot-icon', bank: 'I', child: 0, x: 40, y: 60, anchor: 9 },
      { kind: 'popup-frame', x: 30, y: 300, w: 180, h: 40, alphaPct: 80 },
    ],
  };
  const { a, b, ctxB } = lanePair();
  fillAll(a, '#141414');
  a.fillRectRgb(20, 30, 200, 14, '#2a2a2a');
  a.blitImage(icon, 40, 60);
  paintPopupBandsReference(a, 30, 300, 180, 40, 80);
  paintRoP2CollectionPlan(ctxB, plan, { banks: { I: items } });
  return verdict('collection', a, b, { record: 'i/IMG_I', icon: `${icon.width}x${icon.height}` });
}

/** 5. Secondary opt-menu: secondary painter vs direct rect/blit/bands. */
function auditSecondaryOptMenu({ cmenu }) {
  const art = cmenu[16];
  const plan = {
    kind: 'rop2-opt-menu',
    draws: [
      { kind: 'rect', x: 24, y: 40, w: 120, h: 10, color: '#3a4a3a' },
      { kind: 'image', bank: 'CMENU', child: 16, x: 180, y: 44, anchor: 9 },
      { kind: 'popup-frame', x: 30, y: 300, w: 180, h: 36, alphaPct: 80 },
    ],
  };
  const { a, b, ctxB } = lanePair();
  fillAll(a);
  fillAll(b);
  a.fillRectRgb(24, 40, 120, 10, '#3a4a3a');
  a.blitImage(art, 180, 44);
  paintPopupBandsReference(a, 30, 300, 180, 36, 80);
  paintRoP2SecondaryPlan(ctxB, plan, { banks: { CMENU: cmenu } });
  return verdict('secondary-optmenu', a, b, { record: 'i/IMG_CMENU', child: 16 });
}

/** 6. Game over: real art flip parity (fb blit vs shim transform draw). */
function auditGameOver({ gov }) {
  const image = gov[0];
  const { a, b, ctxA, ctxB } = lanePair();
  fillAll(a, '#181818');
  fillAll(b, '#181818');
  blitRop2Image(ctxA, image, 8, 8, { flipH: true });
  blitRop2Image(ctxA, image, 108, 200, { flipV: true });
  ctxB.save();
  ctxB.translate(8 + image.width, 8);
  ctxB.scale(-1, 1);
  ctxB.drawImage(image, 0, 0);
  ctxB.restore();
  ctxB.save();
  ctxB.translate(108, 200 + image.height);
  ctxB.scale(1, -1);
  ctxB.drawImage(image, 0, 0);
  ctxB.restore();
  return verdict('gameover', a, b, { record: 'i/IMG_GOV' });
}

/** 7. Select: select painter vs select draw-list (strip sub-rect clips). */
function auditSelect({ stimer }) {
  const plan = {
    kind: 'rop2-select',
    draws: [
      { kind: 'rect', x: 0, y: 150, w: 240, h: 90, color: '#191817', alphaPct: 80 },
      { kind: 'strip-cell', bank: 'STIMER', srcX: 7, x: 100, y: 170, w: 7, h: 9 },
      { kind: 'strip-cell', bank: 'STIMER', srcX: 70, x: 113, y: 170, w: 7, h: 9 },
      { kind: 'select-frame', x: 39, y: 190, w: 161, h: 22, alphaPct: 100 },
    ],
  };
  const { a, b, ctxB } = lanePair();
  fillAll(a, '#101010');
  fillAll(b, '#101010');
  const list = selectPlanToDrawList(plan, { banks: { STIMER: stimer } });
  executeDrawList(a, list);
  paintRoP2SelectPlan(ctxB, plan, { banks: { STIMER: stimer } });
  return verdict('select', a, b, { record: 'i/IMG_STIMER', ops: list.ops.length });
}

/** 8. Acquisition: acquisition painter vs acquisition draw-list. */
function auditAcquisition({ gui }) {
  const plan = {
    kind: 'rop2-acquisition',
    type: 1,
    draws: [
      { kind: 'popup-frame', ...ROP2_ACQ.frame },
      { kind: 'icon', bank: 'GUI', child: 11, x: 72, y: 165, anchor: 9 },
      { kind: 'arrow', bank: 'GUI', child: 14, x: 191, y: 186, anchor: 9 },
      { kind: 'arrow', bank: 'GUI', child: 13, x: 187, y: 186, anchor: 9 },
    ],
  };
  const { a, b, ctxB } = lanePair();
  fillAll(a, '#141414');
  fillAll(b, '#141414');
  const list = acquisitionPlanToDrawList(plan, { banks: { GUI: gui } });
  executeDrawList(a, list);
  paintRoP2Acquisition(ctxB, plan, { banks: { GUI: gui } });
  return verdict('acquisition', a, b, { record: 'i/IMG_GUI', ops: list.ops.length });
}

/** 9. Quick menu + credits bands: alpha blit/fill parity with real art. */
function auditQuickMenuCredits({ title, gui }) {
  const { a, b, ctxA, ctxB } = lanePair();
  fillAll(a);
  fillAll(b);
  a.blitImage(title[0], 10, 120, { alpha: 128 });
  ctxB.globalAlpha = 128 / 255;
  ctxB.drawImage(title[0], 10, 120);
  ctxB.globalAlpha = 1;
  a.fillAlphaRect(20, 40, 120, 24, pctToAlphaByte(60), [0x88, 0x99, 0xaa]);
  a.blitImage(gui[0], 150, 300);
  dmFillRectAlphaRGB(ctxA, 150, 300, 70, 40, 70, '#a08060');
  paintRoP2QuickMenu(ctxB, [
    ['arect', 20, 40, 120, 24, 60, 0x8899aa],
    ['img', '_cGUIImage', 0, 150, 300, 9],
  ], { banks: { GUI: gui } });
  dmFillRectAlphaRGB(ctxB, 150, 300, 70, 40, 70, '#a08060');
  return verdict('quickmenu-credits', a, b, { record: 'i/IMG_TITLE+i/IMG_GUI' });
}

/** Pixel read/write context over a shim framebuffer (no `.fb` fast lane). */
function pixelContext(shim) {
  return {
    canvas: shim.canvas,
    getImageData: (x, y, w, h) => shim.getImageData(x, y, w, h),
    putImageData: (image, x, y) => shim.putImageData(image, x, y),
  };
}

/** 10. Minigame effects: fade/invert/alpha-fill words lane vs pixel lane. */
function auditMinigameEffects({ title }) {
  const { a, b, ctxA, ctxB } = lanePair();
  fillAll(a);
  fillAll(b);
  a.blitImage(title[0], 0, 90);
  b.blitImage(title[0], 0, 90);
  const effect = { on: true, kind: 17, param: 200 };
  const fadeA = paintFadeOverlay(ctxA, 0x3a2a1a, 0.7, 240, 400, 3);
  const invertA = paintMapDrawEffect(ctxA, effect, 240, 400);
  fillRectAlphaRGB565(ctxA, 30, 40, 120, 90, 0x8899aa, 45);
  const pxB = pixelContext(ctxB);
  const fadeB = paintFadeOverlay(pxB, 0x3a2a1a, 0.7, 240, 400, 3);
  const invertB = paintMapDrawEffect(pxB, effect, 240, 400);
  fillRectAlphaRGB565(pxB, 30, 40, 120, 90, 0x8899aa, 45);
  const result = verdict('minigame-effects', a, b, {
    record: 'i/IMG_TITLE',
    fade: fadeA.overlay,
    invertPixels: invertA.pixels,
  });
  const sameAudit = fadeA.overlay === fadeB.overlay && invertA.pixels === invertB.pixels;
  return { ...result, ok: result.ok && sameAudit === true };
}

/**
 * Multi-surface audit: render the ten Pack-2 visual categories over
 * real `public/assets2/` art on two independent fresh framebuffers
 * per category, verifying non-zero words plus word-level parity
 * between the direct/dm/IR lane and the shim/painter lane.
 */
export async function runRop2AuditSurfaces(root = DEFAULT_ROOT) {
  const harness = await createRop2Fb565Harness(root);
  const assets = await loadAuditAssets(harness);
  const categories = [
    auditTitle(assets),
    auditTimerHud(assets),
    auditMenuBackdrop(assets),
    auditCollection(assets),
    auditSecondaryOptMenu(assets),
    auditGameOver(assets),
    auditSelect(assets),
    auditAcquisition(assets),
    auditQuickMenuCredits(assets),
    auditMinigameEffects(assets),
  ];
  const passed = categories.filter((category) => category.ok).length;
  return { ok: passed === categories.length, passed, total: 10, categories };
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
  runRop2AuditSurfaces(path.resolve(process.cwd())).then(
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
  runRop2Smoke(path.resolve(process.cwd())).then(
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
