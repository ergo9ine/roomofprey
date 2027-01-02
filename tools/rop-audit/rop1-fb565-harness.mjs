/**
 * Pure-Node audit harness for the Pack 1 RGB565 renderer: builds a
 * headless `Rop1Renderer` (null canvas, fs-backed asset bytes) and
 * compares its framebuffer against reference RGB565 / RGBA buffers
 * pixel by pixel. Zero canvas implementations, zero DOM globals.
 *
 * Run the smoke scene with: `node tools/rop-audit/rop1-fb565-harness.mjs --smoke`
 * Render the nine Pack-1 visual categories with:
 * `node tools/rop-audit/rop1-fb565-harness.mjs --audit-surfaces`
 */
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  Rop1Fb565,
  Rop1Renderer,
  choicePlanToDrawList,
  commonNoticeToDrawList,
  createFb565ContextShim,
  creditsPlanToDrawList,
  executeDrawList,
  flashlightRadiusFor,
  gameOverPlanToDrawList,
  menuPlanToDrawList,
  notebookPlanToDrawList,
  planHudFullBottomDrawList,
  planHudOuterDrawList,
  planMapDrawList,
  planMiniPopupDrawList,
  planSceneDrawList,
  startupSplashToDrawList,
} from '../../src/packs/rop1/presentation/render/index.js';
import { creditsPlan } from '../../src/packs/rop1/presentation/render/native-credits.js';
import { describeCommonNoticeDraw } from '../../src/packs/rop1/presentation/render/native-common-notice.js';
import { describeNativeMenuDraw } from '../../src/packs/rop1/presentation/render/native-menu.js';
import { createBitmapFont } from '../../src/platform/classic/font.js';
import { layoutText } from '../../src/platform/classic/text.js';
import { viewportGeometry } from '../../src/platform/classic/viewport.js';

export { diffDrawLists } from '../../src/packs/rop1/presentation/render/draw-list.js';

const MAX_FIRST_DIFFS = 20;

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
 * Map an asset URL to a file under `<root>/public/`: `assets/...` and
 * `/assets/...` resolve to `<root>/public/assets/...`. The resolved
 * path must stay inside its base directory, so `..` traversal escapes
 * are rejected instead of reading arbitrary files.
 */
function resolveFetchPath(rootAbs, url) {
  const raw = stripUrlSuffix(url ?? '');
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(raw) || /^(?:data|blob):/i.test(raw)) {
    throw new Error(`rop1-fb565-harness: refusing non-file asset URL ${String(url)}`);
  }
  const rel = raw.replace(/^\/+/, '').replace(/^\.\//, '');
  if (!rel) throw new Error(`rop1-fb565-harness: empty asset URL ${String(url)}`);
  const publicAbs = path.join(rootAbs, 'public');
  let base = publicAbs;
  let candidate = path.join(publicAbs, rel);
  if (rel.startsWith('assets/')) {
    candidate = path.join(publicAbs, rel);
  } else if (rel.startsWith('public/')) {
    base = rootAbs;
    candidate = path.join(rootAbs, rel);
  }
  const resolved = path.resolve(candidate);
  if (!isInside(base, resolved)) {
    throw new Error(`rop1-fb565-harness: asset URL escapes root: ${String(url)}`);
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

/** Load `public/assets/font.json` through `fetchBytes` and install it. */
async function loadFontFromAssets(renderer, fetchBytes) {
  const bytes = await fetchBytes('assets/font.json');
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const font = createBitmapFont(data);
  renderer.setFont(font);
  return font;
}

/**
 * Apply the `opts.font` option: a font instance is installed
 * synchronously; `true` lazily loads `public/assets/font.json` (the
 * returned promise is exposed as `renderer.fontReady`); a function is
 * called and its font (or promise of one) installed.
 */
function applyFontOption(renderer, fontOpt, fetchBytes) {
  if (fontOpt === undefined || fontOpt === null || fontOpt === false) return null;
  if (fontOpt === true) {
    const ready = loadFontFromAssets(renderer, fetchBytes);
    renderer.fontReady = ready;
    return ready;
  }
  if (typeof fontOpt === 'function') {
    const produced = fontOpt();
    if (produced && typeof produced.then === 'function') {
      const ready = produced.then((font) => {
        renderer.setFont(font);
        return font;
      });
      renderer.fontReady = ready;
      return ready;
    }
    renderer.setFont(produced);
    renderer.fontReady = Promise.resolve(produced);
    return null;
  }
  if (typeof fontOpt === 'object' && typeof fontOpt.glyphForChar === 'function') {
    renderer.setFont(fontOpt);
    renderer.fontReady = Promise.resolve(fontOpt);
    return null;
  }
  throw new TypeError('rop1-fb565-harness: opts.font must be true, a font, or a font factory');
}

/**
 * Build a headless `Rop1Renderer` rooted at `root` (path or file URL):
 * null canvas, native RGB565 presentation flag on, and a pure
 * `node:fs/promises` byte source resolving asset URLs under
 * `<root>/public/`. `opts.font` opts into font installation (see
 * `applyFontOption`); `opts.fetchBytes`, `opts.policy`, and
 * `opts.assetLoadTimeoutMs` pass through to the renderer.
 */
export function createNodeRop1Renderer(root, opts = {}) {
  const options = opts ?? {};
  const rootAbs = toRootAbsolute(root);
  const fetchBytes = typeof options.fetchBytes === 'function'
    ? options.fetchBytes
    : createNodeFetchBytes(rootAbs);
  const renderer = new Rop1Renderer(null, {
    nativeRgb565Presentation: options.nativeRgb565Presentation ?? true,
    assetLoadTimeoutMs: options.assetLoadTimeoutMs ?? 0,
    fetchBytes,
    policy: options.policy ?? null,
  });
  applyFontOption(renderer, options.font, fetchBytes);
  return renderer;
}

/** Read and parse one JSON file under `rootAbs` synchronously (fixed audit paths only). */
function readRootJsonSync(rootAbs, rel) {
  return JSON.parse(readFileSync(path.join(rootAbs, rel), 'utf8'));
}

/**
 * Pure-JS replacement software environment (zero Skia binary, zero
 * DOM): the real manifest and bitmap font from `public/assets/`, a
 * traversal-safe `fetchBytes` under `<root>/public/`, RGB565-backed
 * canvases via `createFb565ContextShim(new Rop1Fb565(w, h)).canvas`,
 * and headless renderers via `createNodeRop1Renderer`. `loadFont()`
 * is synchronous, so awaiting its result works too. `opts.manifest`
 * and `opts.fetchBytes` override the on-disk manifest / byte source.
 */
export function createFb565SoftwareEnv(root, opts = {}) {
  const options = opts ?? {};
  const rootAbs = toRootAbsolute(root);
  const manifest = options.manifest ?? readRootJsonSync(rootAbs, 'public/assets/manifest.json');
  const fetchBytes = typeof options.fetchBytes === 'function'
    ? options.fetchBytes
    : createNodeFetchBytes(rootAbs);
  return {
    root: rootAbs,
    manifest,
    createCanvas(width, height) {
      return createFb565ContextShim(new Rop1Fb565(width, height)).canvas;
    },
    fetchBytes,
    loadFont() {
      return createBitmapFont(readRootJsonSync(rootAbs, 'public/assets/font.json'));
    },
    createRenderer(rendererOpts) {
      return createNodeRop1Renderer(rootAbs, rendererOpts);
    },
  };
}

/** Require a framebuffer-shaped `{ width, height, words }` argument. */
function requireFb(fb565) {
  const valid = fb565 && Number.isInteger(fb565.width) && Number.isInteger(fb565.height)
    && fb565.words instanceof Uint16Array
    && fb565.words.length === fb565.width * fb565.height;
  if (!valid) throw new TypeError('rop1-fb565-harness: fb565 must be a Rop1Fb565 framebuffer');
  return fb565;
}

/** Truncation working channels `[r8, g8, b8]` of one RGB565 word. */
function workingChannels(word) {
  return [(word >>> 11) << 3, ((word >>> 5) & 0x3f) << 2, (word & 0x1f) << 3];
}

/** Largest per-channel working-space delta between two RGB565 words. */
function wordChannelDelta(a, b) {
  const ca = workingChannels(a);
  const cb = workingChannels(b);
  return Math.max(Math.abs(ca[0] - cb[0]), Math.abs(ca[1] - cb[1]), Math.abs(ca[2] - cb[2]));
}

/**
 * Compare little-endian RGB565 bytes (`width * height * 2`) against a
 * framebuffer pixel by pixel. `firstDiffs` (capped at 20) records
 * `{ x, y, nativeWord, actualWord }`; `maxChannelDelta` is the largest
 * truncation-working channel delta over all differing pixels.
 */
export function compareFb565ToNative(nativeRgb565Le, fb565) {
  const fb = requireFb(fb565);
  const totalPixels = fb.width * fb.height;
  if (!nativeRgb565Le || nativeRgb565Le.byteLength !== totalPixels * 2) {
    throw new RangeError(
      `rop1-fb565-harness: native RGB565 buffer must be ${totalPixels * 2} bytes, got ${nativeRgb565Le?.byteLength}`,
    );
  }
  let diffCount = 0;
  let maxChannelDelta = 0;
  const firstDiffs = [];
  for (let i = 0; i < totalPixels; i += 1) {
    const nativeWord = nativeRgb565Le[2 * i] | (nativeRgb565Le[2 * i + 1] << 8);
    const actualWord = fb.words[i];
    if (nativeWord === actualWord) continue;
    diffCount += 1;
    maxChannelDelta = Math.max(maxChannelDelta, wordChannelDelta(nativeWord, actualWord));
    if (firstDiffs.length < MAX_FIRST_DIFFS) {
      firstDiffs.push({
        x: i % fb.width,
        y: Math.floor(i / fb.width),
        nativeWord,
        actualWord,
      });
    }
  }
  return { match: diffCount === 0, diffCount, totalPixels, maxChannelDelta, firstDiffs };
}

/**
 * Compare an RGBA buffer against `fb565.toDisplayRgba()` (the UNORM
 * display expansion), or `fb565.toWorkingRgba()` when
 * `opts.working === true`. `firstDiffs` (capped at 20) records
 * `{ x, y, expected, actual }` with `expected` taken from the
 * framebuffer and `actual` from the supplied buffer.
 */
export function compareFb565ToRgba(rgba, fb565, opts = {}) {
  const fb = requireFb(fb565);
  const expected = opts?.working === true ? fb.toWorkingRgba() : fb.toDisplayRgba();
  if (!rgba || rgba.byteLength !== expected.byteLength) {
    throw new RangeError(
      `rop1-fb565-harness: RGBA buffer must be ${expected.byteLength} bytes, got ${rgba?.byteLength}`,
    );
  }
  const totalPixels = fb.width * fb.height;
  let diffCount = 0;
  let maxChannelDelta = 0;
  const firstDiffs = [];
  for (let i = 0; i < totalPixels; i += 1) {
    const o = i * 4;
    let delta = 0;
    for (let c = 0; c < 4; c += 1) delta = Math.max(delta, Math.abs(expected[o + c] - rgba[o + c]));
    if (delta === 0) continue;
    diffCount += 1;
    maxChannelDelta = Math.max(maxChannelDelta, delta);
    if (firstDiffs.length < MAX_FIRST_DIFFS) {
      firstDiffs.push({
        x: i % fb.width,
        y: Math.floor(i / fb.width),
        expected: [...expected.subarray(o, o + 4)],
        actual: [...rgba.subarray(o, o + 4)],
      });
    }
  }
  return { match: diffCount === 0, diffCount, totalPixels, maxChannelDelta, firstDiffs };
}

/* ------------------------------------------------------------------ smoke */

/** Read and parse one JSON file under `rootAbs` (fixed audit paths only). */
async function readRootJson(rootAbs, rel) {
  return JSON.parse(await readFile(path.join(rootAbs, rel), 'utf8'));
}

/** First PNG manifest item (`{ src, format, width, height }`), or null. */
function firstPngItem(manifest) {
  const images = Array.isArray(manifest?.images) ? manifest.images : [];
  return images.find((item) => item?.format === 'png' && typeof item.src === 'string') ?? null;
}

/** Count pixels with a non-zero RGB565 word in little-endian bytes. */
function countNonZeroPixels(bytes) {
  let count = 0;
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    if (bytes[i] !== 0 || bytes[i + 1] !== 0) count += 1;
  }
  return count;
}

/** Paint the smoke scene: clear + alpha rect + blit + mask + text. */
function paintSmokeScene(renderer, image, font) {
  const fb = renderer.fb;
  renderer.clear();
  fb.fillAlphaRect(8, 8, 120, 60, 140, [200, 120, 40]);
  if (image) fb.blitImage(image, 16, 80, { nativeAlpha: true, alpha: 200 });
  fb.maskShape(120, 220, 60, { x: 0, y: 120, w: 240, h: 200 }, { closedDisc: true });
  if (font) {
    const ko = font.data?.unicodeKeys?.[0] ?? '';
    renderer.drawRunText(`ROP1 ${ko}Aa`, 12, 330, '#ffffff', 'left');
  }
}

/**
 * Smoke: load the real manifest/font and one real PNG, paint a small
 * scene, and verify the 240x400 RGB565 bytes round-trip with 0 diffs.
 * Prints one compact JSON summary line; returns the success flag.
 */
async function runSmoke(rootAbs) {
  const renderer = createNodeRop1Renderer(rootAbs, { font: true });
  const font = await renderer.fontReady;
  const manifest = await readRootJson(rootAbs, 'public/assets/manifest.json');
  const pngItem = firstPngItem(manifest);
  const image = pngItem ? await renderer.loadImage(pngItem.src, pngItem.format) : null;
  paintSmokeScene(renderer, image, font);
  const bytes = renderer.toRgb565Bytes();
  const cmp = compareFb565ToNative(bytes, renderer.fb);
  const nonZeroPixels = countNonZeroPixels(bytes);
  const ok = bytes.length === 240 * 400 * 2 && nonZeroPixels > 0 && cmp.match === true;
  const summary = {
    ok,
    width: renderer.fb.width,
    height: renderer.fb.height,
    bytes: bytes.length,
    nonZeroPixels,
    diffCount: cmp.diffCount,
    totalPixels: cmp.totalPixels,
    match: cmp.match,
    png: pngItem ? { src: pngItem.src, width: image?.width ?? null, height: image?.height ?? null } : null,
    fontLoaded: Boolean(font),
  };
  console.log(JSON.stringify(summary));
  return ok;
}

/* ------------------------------------------------------- audit surfaces */

/** Largest PNG manifest item by pixel area (`{ src, format, width, height }`), or null. */
function largestPngItem(manifest) {
  const images = Array.isArray(manifest?.images) ? manifest.images : [];
  let best = null;
  for (const item of images) {
    if (item?.format !== 'png' || typeof item.src !== 'string') continue;
    if (!best || item.width * item.height > best.width * best.height) best = item;
  }
  return best;
}

/** `count` slots all holding `image` (planner groups reuse decoded art). */
function filledImages(image, count) {
  return Array.from({ length: count }, () => image);
}

/** Frozen `rop1-draw-list/1` envelope concatenating planner op lists in order. */
function mergeDrawLists(tag, lists) {
  return Object.freeze({
    schema: 'rop1-draw-list/1',
    owner: 'rop1-audit',
    tag,
    ops: Object.freeze(lists.flatMap((list) => [...list.ops])),
  });
}

/**
 * Render `list` twice onto fresh 240x400 framebuffers and verify the
 * repeat is a deterministic 0-diff (`compareFb565ToNative` match).
 */
function auditSurface(name, list, font) {
  const fb1 = new Rop1Fb565(240, 400);
  executeDrawList(fb1, list, { font });
  const bytes = fb1.toRgb565LeBytes();
  const fb2 = new Rop1Fb565(240, 400);
  executeDrawList(fb2, list, { font });
  const cmp = compareFb565ToNative(bytes, fb2);
  const nonZeroPixels = countNonZeroPixels(bytes);
  const ok = list.schema === 'rop1-draw-list/1' && nonZeroPixels > 0 && cmp.match === true;
  return {
    name,
    schema: list.schema,
    ops: list.ops.length,
    nonZeroPixels,
    diffCount: cmp.diffCount,
    totalPixels: cmp.totalPixels,
    match: cmp.match,
    ok,
  };
}

/** One choice row in `paintNativeChoice` geometry (selected row carries the cursor). */
function auditChoiceRow(y, { selected, texts, ink }) {
  const shade = selected ? 150 : 0;
  return {
    selected,
    emphasized: true,
    fill: { x: 22, y, w: 212, h: 24, color: shade },
    outerLeft: { x0: 20, y0: y + 2, x1: 20, y1: y + 21 },
    outerRight: { x0: 235, y0: y + 2, x1: 235, y1: y + 21 },
    innerLeft: { x0: 21, y0: y + 1, x1: 21, y1: y + 22 },
    innerRight: { x0: 234, y0: y + 1, x1: 234, y1: y + 22 },
    text: { x: 27, y: y + 5, width: 202, color: ink, lines: texts },
    cursor: selected ? { child: 1, x: 20, y, anchor: 9 } : null,
  };
}

/** 1. Splash: white fill + EA/mobile blits from real decoded PNGs. */
function buildSplashSurface({ small, big }) {
  return startupSplashToDrawList(big, small);
}

/** 2. Title: clear + backdrop + sprite + cancel icon (real PNG art). */
function buildTitleSurface({ small, big, font }) {
  const assets = { background: big, rmm: [small, small], rpt1: filledImages(small, 10) };
  const plan = {
    view: 'main',
    ops: [
      { op: 'fill' },
      { op: 'image', group: 'background', x: 120, y: 255, anchor: 0x12, alpha: 150 / 255 },
      {
        op: 'sprite',
        group: 'rmm',
        parts: [{ image: 0, x: -80, y: -10 }, { image: 1, x: 5, y: 7 }],
        x: 120,
        y: 127,
        alpha: 60 / 255,
      },
      { op: 'icon', group: 'rpt1', child: 9, x: 240, y: 400, anchor: 0x24 },
    ],
  };
  return menuPlanToDrawList(plan, assets, font);
}

/** 3. Map + HUD spotlight: map with flashlight mask, then outer + full-bottom HUD. */
function buildMapHudSurface({ small, big }) {
  const geometry = viewportGeometry(240, 400, 0, 0);
  const sprites = [{ x: 20, y: 20, parts: [{ image: 0, x: 0, y: 0 }] }];
  const map = planMapDrawList(geometry, big, [[small]], sprites, [], {
    flashlight: { x: 30, y: 30, radius: flashlightRadiusFor(1) },
  });
  const hudUi = [small, small, small, small, big, small];
  return mergeDrawLists('map-hud-spotlight', [
    map,
    planHudOuterDrawList(hudUi),
    planHudFullBottomDrawList(hudUi, big, undefined, 5),
  ]);
}

/** 4. Dialogue: frame + namebox + Korean/ASCII text page, no map layer. */
function buildDialogueSurface({ font, ko1, ko2 }) {
  const laid = layoutText(`${ko1}Aa ${ko2}Bb`, { font, width: 200, maxLines: 3 });
  return planSceneDrawList({
    state: {
      frame: { x: 1, y: 328, w: 238, h: 57, fillAlpha: 150 / 255, border: '#aaa' },
      name: {
        text: `${ko1}${ko2}`,
        x: 6,
        y: 331,
        align: 'left',
        color: '#000',
        box: { x: 1, y: 329, w: 60, h: 15 },
        slants: [{ x: 62, y: 330, w: 2, h: 14 }],
      },
      text: { page: laid.pages[0], x: 11, y: 340 },
    },
  }, { font });
}

/** 5. Choice: selected + unselected rows with bitmap text and cursor art. */
function buildChoiceSurface({ small, font, ko1 }) {
  const plan = {
    id: 1,
    phase: 9,
    selection: 0,
    emphasized: true,
    alpha: 210,
    B: 216,
    x: 20,
    y: 100,
    rows: [
      auditChoiceRow(100, { selected: true, texts: [ko1, 'Aa'], ink: 255 }),
      auditChoiceRow(128, { selected: false, texts: [ko1], ink: 57 }),
    ],
  };
  return choicePlanToDrawList(plan, { rmgm: [small, small] }, font);
}

/** 6. Common notice: filled/bordered box with native-pen bitmap text. */
function buildCommonNoticeSurface({ font, ko1 }) {
  const ops = describeCommonNoticeDraw({ text: `${ko1}Aa`, width: 80 });
  return commonNoticeToDrawList(ops, font);
}

/** 7. Notebook: bag leaf with slot name/description and popup (real PNG art). */
function buildNotebookSurface({ small, font, ko1, ko2 }) {
  const menu = {
    open: true, tab: 0, leaf: true, bagSel: 0, popupOpen: true, popupSel: 1,
    transferPage: 0, transferSel: 0, notice: null, noticeWidth: null,
  };
  const ops = describeNativeMenuDraw(menu, { inventory: [13] }, null, {});
  const assets = {
    noteImages: [small],
    noteParts: Array.from({ length: 81 }, () => ({ image: 0, x: 0, y: 0 })),
    rmni: filledImages(small, 10),
    rmnt: filledImages(small, 6),
    rmgm: filledImages(small, 7),
    rmi: filledImages(small, 14),
    rmgc: filledImages(small, 8),
    rpt1: filledImages(small, 10),
  };
  const texts = {
    itemName: (t) => `${ko1}${t}`,
    itemDsc: (t) => `${ko2}${t}`,
    bagName: ko1,
    emptySlot: ko2,
    uiText: (id) => `Aa${id}`,
  };
  return notebookPlanToDrawList(ops, assets, texts, {}, font);
}

/** 8. Terminal: game-over sky bars/fills, then credits glyphs/bands/fade. */
function buildTerminalSurface({ small, font, ko1, ko2 }) {
  const assets = {
    rem0: filledImages(small, 8),
    rem1: filledImages(small, 10),
    rem2: filledImages(small, 11),
    rec0: filledImages(small, 4),
    'rec1-rem1': filledImages(small, 4),
    'rec1-rem2': filledImages(small, 4),
  };
  const gameOver = gameOverPlanToDrawList({
    ops: [
      { op: 'fill' },
      { op: 'sprite', group: 'rec1-rem2', parts: [{ image: 1, x: -10, y: 5 }], x: 120, y: 206, alpha: 1 },
      { op: 'cover', x: 0, y: 0, w: 240, h: 97 },
      { op: 'cover', x: 0, y: 303, w: 240, h: 97 },
      { op: 'bars', mode: 1, height: 124 },
      { op: 'fill-white', alpha: 0.5 },
      { op: 'fill-rgb', r: 62, g: 52, b: 39, alpha: 0.25 },
      { op: 'bars', mode: 0, height: 27, alpha: 0.5 },
    ],
  }, assets);
  const creditsState = { owner: {}, revision: 1, generation: 2, phase: 2, y: 120, counter: 5, threshold: 100 };
  const credits = creditsPlanToDrawList(creditsPlan(creditsState, { roll: `${ko1}Aa`, end: `${ko2};Bb` }), font);
  return mergeDrawLists('terminal', [gameOver, credits]);
}

/** 9. Minigame popup: alpha fill + outline + glyph lines + arrow. */
function buildMinigamePopupSurface({ small }) {
  return planMiniPopupDrawList({ id: 0, popup: 0 }, { arrow: small, frame: 0 });
}

/** Real font + two distinct real PNGs (first and largest) decoded through the env renderer. */
async function loadAuditAssets(env) {
  const font = env.loadFont();
  const loader = env.createRenderer({ font });
  const smallItem = firstPngItem(env.manifest);
  const bigItem = largestPngItem(env.manifest);
  if (!smallItem || !bigItem) throw new Error('rop1-fb565-harness: manifest carries no PNG images');
  const small = await loader.loadImage(smallItem.src, smallItem.format);
  const big = await loader.loadImage(bigItem.src, bigItem.format);
  const ko1 = font.data?.unicodeKeys?.[0] ?? '가';
  const ko2 = font.data?.unicodeKeys?.[1234] ?? '각';
  return { font, small, big, ko1, ko2 };
}

/** The nine audit entries in fixed report order. */
function auditEntries(assets) {
  return [
    { name: 'splash', list: buildSplashSurface(assets) },
    { name: 'title', list: buildTitleSurface(assets) },
    { name: 'map-hud-spotlight', list: buildMapHudSurface(assets) },
    { name: 'dialogue', list: buildDialogueSurface(assets) },
    { name: 'choice', list: buildChoiceSurface(assets) },
    { name: 'common-notice', list: buildCommonNoticeSurface(assets) },
    { name: 'notebook', list: buildNotebookSurface(assets) },
    { name: 'terminal', list: buildTerminalSurface(assets) },
    { name: 'minigame-popup', list: buildMinigamePopupSurface(assets) },
  ];
}

/**
 * Multi-surface audit: render the nine Pack-1 visual categories
 * through the pure planners/executor on real manifest PNGs and the
 * real bitmap font, verifying schema, non-zero pixels, and a
 * deterministic 0-diff repeat render per surface.
 */
export async function runAuditSurfaces(root) {
  const env = createFb565SoftwareEnv(root ?? process.cwd());
  const assets = await loadAuditAssets(env);
  const surfaces = auditEntries(assets).map(({ name, list }) => auditSurface(name, list, assets.font));
  const surfacesPassed = surfaces.filter((surface) => surface.ok).length;
  return {
    ok: surfacesPassed === surfaces.length,
    mode: 'audit-surfaces',
    surfacesPassed,
    totalSurfaces: surfaces.length,
    surfaces,
  };
}

/** True only when this module is the process entry point. */
function isMainModule() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(path.resolve(entry)).href;
  } catch {
    return false;
  }
}

if (isMainModule() && process.argv.includes('--audit-surfaces')) {
  runAuditSurfaces(path.resolve(process.cwd())).then(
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
  runSmoke(path.resolve(process.cwd())).then(
    (ok) => {
      if (!ok) process.exitCode = 1;
    },
    (error) => {
      console.error(JSON.stringify({ ok: false, error: String(error?.message ?? error) }));
      process.exitCode = 1;
    },
  );
}
