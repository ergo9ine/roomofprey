// @ts-check
/** Pack 6 isolated form painter for diagnostic pixel comparison.
 *
 * This command bundles only production pack 6 modules for the browser side
 * and paints each requested form onto an opaque black 1280 by 768 canvas in
 * real headless Chromium. Asset bytes come only from the local
 * public/assets6 tree through a route handler that refuses every other
 * origin. Each requested form id from 1 through 56 writes one isolated PNG
 * and one summary row holding the painted part count together with the
 * visible sprite count and the nonblack pixel count. A form that cannot be
 * painted still writes a black PNG and records its error in the row so a
 * blank result is never presented as a successful paint. Importing this
 * module only defines the command and never launches a browser.
 */
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { closeBrowserBounded, launchBrowserBounded } from '../../scripts/lib/node-resources.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ASSET_ROOT = join(ROOT, 'public', 'assets6');
const ASSET_ORIGIN = 'https://rop6-assets.invalid';
const WIDTH = 1280;
const HEIGHT = 768;
const FORMAT = 'rop6-isolated-web-v1';
const FORM_MIN = 1;
const FORM_MAX = 56;

/** Error type for command line usage failures. */
export class UsageError extends Error {}

/**
 * Shorten an unknown thrown value for reports and trim the repo root prefix.
 * @param {unknown} error thrown value to describe
 * @returns {string} one bounded message
 */
function errText(error) {
  const raw = error && typeof error === 'object' && 'message' in error
    ? String(/** @type {{ message?: unknown }} */ (error).message)
    : String(error);
  return raw.split(ROOT + '/').join('').split(ROOT).join('.').slice(0, 2000);
}

/** @returns {string} command help text */
export function usage() {
  return [
    'rop6-form-paint paints isolated pack 6 forms in headless Chromium',
    'Usage node tests/headless/rop6-form-paint.mjs --dir DIR [--forms 1,43]',
    '  --dir DIR        output directory receiving isolated PNG files and web.json',
    '  --forms 1,43     comma separated form ids from 1 to 56 (default all forms)',
    '  --help           this text',
    'QA_HEADLESS_CHROME_PATH selects the Chromium executable when set',
  ].join('\n');
}

/**
 * @param {unknown} rel candidate asset path below the pack 6 asset root
 * @returns {boolean} true when the path stays inside the local allowlist
 */
export function allowedAssetRel(rel) {
  if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('\\') || rel.includes('://')) return false;
  const parts = rel.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || !/^[A-Za-z0-9._-]+$/.test(part))) return false;
  return rel === 'manifest.json'
    || rel === 'manifest.boot.json'
    || rel.startsWith('containers/')
    || rel.startsWith('images/')
    || rel.startsWith('blobs/sprite.png/')
    || rel.startsWith('blobs/gameui.png/');
}

/**
 * @param {string} raw comma separated form id list
 * @returns {number[]} deduplicated form ids in request order
 */
function parseFormList(raw) {
  const out = [];
  for (const token of raw.split(',')) {
    const trimmed = token.trim();
    if (!/^\d+$/.test(trimmed)) throw new UsageError('bad form id ' + JSON.stringify(token));
    const id = Number(trimmed);
    if (id < FORM_MIN || id > FORM_MAX) throw new UsageError('form id out of range ' + trimmed);
    if (!out.includes(id)) out.push(id);
  }
  if (!out.length) throw new UsageError('empty form list');
  return out;
}

/**
 * @param {string[]} argv command line arguments without the node entry
 * @returns {{ dir: string | null, forms: number[], help: boolean }} parsed options
 */
export function parseArgs(argv) {
  /** @type {string | null} */ let dir = null;
  /** @type {number[]} */ const forms = [];
  for (let formId = FORM_MIN; formId <= FORM_MAX; formId += 1) forms.push(formId);
  let help = false;
  /**
   * @param {number} index index of the flag holding no inline value
   * @param {string} arg flag text for the error message
   * @returns {string} the following argument as a value
   */
  const valueAt = (index, arg) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) throw new UsageError('missing value for ' + arg);
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const name = eq > 0 ? arg.slice(0, eq) : arg;
    const inline = eq > 0 ? arg.slice(eq + 1) : null;
    if (name === '--dir') {
      if (inline === '') throw new UsageError('missing value for --dir');
      if (inline !== null) dir = inline;
      else { dir = valueAt(i, arg); i += 1; }
    } else if (name === '--forms') {
      if (inline === '') throw new UsageError('missing value for --forms');
      const raw = inline !== null ? inline : valueAt(i, arg);
      if (inline === null) i += 1;
      forms.length = 0;
      forms.push(...parseFormList(raw));
    } else if (name === '--help' || name === '-h') {
      if (eq > 0) throw new UsageError('unknown argument ' + arg);
      help = true;
    } else {
      throw new UsageError('unknown argument ' + arg);
    }
  }
  if (help) return { dir, forms, help: true };
  if (!dir) throw new UsageError('--dir is required');
  return { dir, forms, help: false };
}

/**
 * @returns {Promise<string | null>} Playwright Chromium path when available
 */
async function playwrightChromePath() {
  try {
    const { chromium } = await import('playwright-core');
    const pw = typeof chromium?.executablePath === 'function' ? chromium.executablePath() : null;
    return typeof pw === 'string' && pw ? pw : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the Chromium executable for Playwright.
 * An explicit QA_HEADLESS_CHROME_PATH is used alone so a configured path
 * never falls back to a different browser without a trace.
 * @returns {Promise<string | null>} executable path when one exists
 */
export async function findChrome() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH || process.env.PLAYWRIGHT_CHROME_PATH || process.env.CHROME_PATH;
  const pw = fromEnv ? null : await playwrightChromePath();
  const candidates = fromEnv
    ? [fromEnv.trim()]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome-stable', '/opt/google/chrome/chrome', ...(pw ? [pw] : [])];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      continue;
    }
  }
  return null;
}

/** Browser entry source bundled in memory for the isolated painter page.
 * The entry imports production pack 6 modules only and exposes one paint
 * function on a dedicated global. It contains no template literals so the
 * surrounding module string stays a plain literal. */
const BROWSER_SOURCE = `
import { createRop6AssetLoader } from './src/packs/rop6/resources/assets.js';
import { parseRoP6SpriteSet } from './src/packs/rop6/render/sprite.js';
import { parseRoP6Form } from './src/packs/rop6/ui/forms.js';
import { createRop6FormTree } from './src/packs/rop6/ui/form-tree.js';
import { paintRop6FormTree } from './src/packs/rop6/render/tree-painter.js';

const WIDTH = 1280;
const HEIGHT = 768;
const ORIGIN = 'https://rop6-assets.invalid';
const MAX_IMAGE_DIM = 8192;
const MAX_IMAGE_PIXELS = 16777216;
const MAX_FORM_IMAGE_BYTES = 536870912;
const MAX_DRAWABLE_CACHE = 256;
const DUMMY_IMAGE = { w: 1, h: 1, rgba: new Uint8Array(4) };

function errorMessage(error) {
  return error && error.message ? String(error.message) : String(error);
}

function assertAssetRel(rel) {
  if (typeof rel !== 'string' || !rel || rel.charAt(0) === '/' || rel.indexOf('\\\\') >= 0 || rel.indexOf('://') >= 0) {
    throw new Error('refusing unsafe asset path ' + String(rel));
  }
  const parts = rel.split('/');
  for (const part of parts) {
    if (!part || part === '.' || part === '..' || !/^[A-Za-z0-9._-]+$/.test(part)) {
      throw new Error('refusing unsafe asset path ' + rel);
    }
  }
  const allowed = rel === 'manifest.json' || rel === 'manifest.boot.json'
    || rel.indexOf('containers/') === 0 || rel.indexOf('images/') === 0
    || rel.indexOf('blobs/sprite.png/') === 0 || rel.indexOf('blobs/gameui.png/') === 0;
  if (!allowed) throw new Error('asset path is outside the allowlist ' + rel);
  return rel;
}

async function fetchBytes(rel) {
  const clean = assertAssetRel(rel);
  const res = await fetch(ORIGIN + '/' + clean);
  if (!res.ok) throw new Error('fetch failed for ' + clean + ' with status ' + res.status);
  return new Uint8Array(await res.arrayBuffer());
}

async function fetchJson(rel) {
  const bytes = await fetchBytes(rel);
  return JSON.parse(new TextDecoder().decode(bytes));
}

let loaderPromise = null;
let infoPromise = null;

function loaderOf() {
  if (!loaderPromise) {
    loaderPromise = (async () => {
      const manifest = await fetchJson('manifest.json');
      if (!manifest || manifest.kind !== 'rop6.manifest' || !manifest.delivery
        || !Array.isArray(manifest.delivery.hotSets)
        || typeof manifest.delivery.containerDir !== 'string' || !manifest.files) {
        throw new Error('manifest.json does not describe a staged rop6 asset tree');
      }
      return createRop6AssetLoader({ fetchBytes: fetchBytes, fetchJson: fetchJson, manifest: manifest });
    })();
    loaderPromise.catch(() => { loaderPromise = null; });
  }
  return loaderPromise;
}

function infoOf() {
  if (!infoPromise) {
    infoPromise = (async () => {
      const bytes = await fetchBytes('blobs/gameui.png/0.bin');
      if (bytes.length < 12) throw new Error('gameui info blob is shorter than its header');
      return bytes;
    })();
    infoPromise.catch(() => { infoPromise = null; });
  }
  return infoPromise;
}

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return canvas;
}

function pngBase64Of(canvas) {
  const url = canvas.toDataURL('image/png');
  const marker = 'base64,';
  const at = url.indexOf(marker);
  if (at < 0) throw new Error('canvas PNG data url has no base64 payload');
  return url.slice(at + marker.length);
}

function blackPngBase64() {
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable for the black canvas');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  return pngBase64Of(canvas);
}

function countNonBlack(ctx) {
  const data = ctx.getImageData(0, 0, WIDTH, HEIGHT).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] || data[i + 1] || data[i + 2]) count += 1;
  }
  return count;
}

function rgbaBytesOf(src) {
  const rgba = src ? (src.rgba !== undefined && src.rgba !== null ? src.rgba : src.data) : null;
  if (rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray) return rgba;
  if (rgba && ArrayBuffer.isView(rgba)) return new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  return null;
}

function drawableOf(src, cache, stats) {
  if (!src || typeof src !== 'object') return src;
  if (typeof src.getContext === 'function' || typeof src.transferToImageBitmap === 'function') return src;
  const width = src.width;
  const height = src.height;
  const rgba = rgbaBytesOf(src);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0
    || width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM || !rgba || rgba.byteLength !== width * height * 4) {
    stats.skips += 1;
    return null;
  }
  let canvas = cache.get(rgba);
  if (canvas === null) return null;
  if (!canvas) {
    if (cache.size >= MAX_DRAWABLE_CACHE) {
      const oldest = cache.keys().next().value;
      const old = cache.get(oldest);
      cache.delete(oldest);
      if (old) { old.width = 0; old.height = 0; }
    }
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const cctx = canvas.getContext('2d');
    if (!cctx) {
      cache.set(rgba, null);
      stats.skips += 1;
      return null;
    }
    cctx.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height), 0, 0);
    cache.set(rgba, canvas);
  }
  return canvas;
}

function proxyCtx(ctx, stats) {
  const cache = new Map();
  return new Proxy(ctx, {
    get(target, key) {
      if (key === 'drawImage') {
        return (src, ...rest) => {
          const drawable = drawableOf(src, cache, stats);
          if (drawable !== null && drawable !== undefined) target.drawImage(drawable, ...rest);
        };
      }
      const value = target[key];
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
}

async function spriteSetsOf(ops) {
  const sets = new Map();
  const setErrors = [];
  const ids = [...new Set(ops.map((op) => op.set))]
    .filter((setNo) => Number.isInteger(setNo) && setNo >= 0)
    .sort((a, b) => a - b);
  for (const setNo of ids) {
    try {
      const bytes = await fetchBytes('blobs/sprite.png/1_' + setNo + '.bin');
      sets.set(setNo, parseRoP6SpriteSet(bytes, setNo));
    } catch (error) {
      setErrors.push({ set: setNo, error: errorMessage(error) });
    }
  }
  return { sets: sets, setErrors: setErrors, ids: ids };
}

function imageSetNoOf(sets, set) {
  const parsed = sets.get(set);
  const imageSetNo = parsed && parsed.header ? parsed.header.imageSetNo : null;
  return Number.isInteger(imageSetNo) && imageSetNo >= 0 ? imageSetNo : null;
}

function noteMissing(loadState, sets, set, image, message) {
  const imageSetNo = imageSetNoOf(sets, set);
  const key = imageSetNo === null ? ('set-' + set + '/' + image) : (imageSetNo + '/' + image);
  if (!loadState.missing.has(key)) {
    loadState.missing.set(key, { set: set, image: image, imageSetNo: imageSetNo, error: message });
  }
}

function validateLoadedImage(loaded, imageSetNo, image) {
  const label = 'image set ' + imageSetNo + ' image ' + image;
  if (!loaded || typeof loaded !== 'object') throw new Error('loaded ' + label + ' is not an image record');
  const w = loaded.w !== undefined && loaded.w !== null ? loaded.w : loaded.width;
  const h = loaded.h !== undefined && loaded.h !== null ? loaded.h : loaded.height;
  const rgba = rgbaBytesOf(loaded);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0
    || w > MAX_IMAGE_DIM || h > MAX_IMAGE_DIM || w * h > MAX_IMAGE_PIXELS) {
    throw new Error('loaded ' + label + ' has unusable dimensions ' + String(w) + 'x' + String(h));
  }
  if (!rgba || rgba.byteLength !== w * h * 4) {
    throw new Error('loaded ' + label + ' has mismatched rgba bytes');
  }
  return { w: w, h: h, rgba: rgba instanceof Uint8Array ? rgba : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
}

async function loadRequested(requested, sets, loader, loadState) {
  for (const entry of requested) {
    const key = entry[0];
    const req = entry[1];
    if (loadState.attempted.has(key)) continue;
    loadState.attempted.add(key);
    if (req.imageSetNo === null) {
      noteMissing(loadState, sets, req.set, req.image, 'sprite set has no usable image set number');
      continue;
    }
    try {
      const loaded = await loader.loadImage(req.imageSetNo, req.image);
      const rec = validateLoadedImage(loaded, req.imageSetNo, req.image);
      const bytes = rec.w * rec.h * 4;
      if (loadState.bytes + bytes > MAX_FORM_IMAGE_BYTES) {
        noteMissing(loadState, sets, req.set, req.image, 'per form image byte budget exceeded');
        continue;
      }
      loadState.images.set(key, rec);
      loadState.bytes += bytes;
    } catch (error) {
      noteMissing(loadState, sets, req.set, req.image, errorMessage(error));
    }
  }
}

function discoverRequested(tree, sets) {
  const requested = new Map();
  const note = (set, image) => {
    if (!Number.isInteger(set) || !Number.isInteger(image) || set < 0 || image < 0) return;
    const imageSetNo = imageSetNoOf(sets, set);
    const key = imageSetNo === null ? ('set-' + set + '/' + image) : (imageSetNo + '/' + image);
    if (!requested.has(key)) requested.set(key, { set: set, image: image, imageSetNo: imageSetNo });
  };
  const dims = (set, image) => { note(set, image); return { w: 1, h: 1 }; };
  const image = (set, img) => { note(set, img); return DUMMY_IMAGE; };
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable for the discovery pass');
  paintRop6FormTree(proxyCtx(ctx, { skips: 0 }), tree, null, { sets: sets, dims: dims, image: image });
  return requested;
}

function loadedImage(sets, loadState, set, image) {
  const imageSetNo = imageSetNoOf(sets, set);
  if (imageSetNo === null) {
    noteMissing(loadState, sets, set, image, 'sprite set has no usable image set number');
    return null;
  }
  const rec = loadState.images.get(imageSetNo + '/' + image);
  if (!rec) {
    noteMissing(loadState, sets, set, image, 'image was not loaded before the final paint');
    return null;
  }
  return rec;
}

async function paintFormInner(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 56) {
    throw new Error('form id out of range ' + String(formId));
  }
  const loader = await loaderOf();
  const infoBytes = await infoOf();
  const formBytes = await fetchBytes('blobs/gameui.png/1_' + (formId - 1) + '.bin');
  const form = parseRoP6Form(formBytes, { formIndex: formId - 1 });
  const tree = createRop6FormTree(form, { formBytes: formBytes, infoBytes: infoBytes });
  const ops = tree.collectVisibleSprites();
  const loadedSets = await spriteSetsOf(ops);
  const sets = loadedSets.sets;
  const loadState = { images: new Map(), attempted: new Set(), missing: new Map(), bytes: 0 };
  for (let round = 0; round < 4; round += 1) {
    const requested = discoverRequested(tree, sets);
    let fresh = false;
    for (const key of requested.keys()) {
      if (!loadState.attempted.has(key)) { fresh = true; break; }
    }
    if (!fresh) break;
    await loadRequested(requested, sets, loader, loadState);
  }
  const canvas = makeCanvas();
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable for the final canvas');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const stats = { skips: 0 };
  const painted = paintRop6FormTree(proxyCtx(ctx, stats), tree, null, {
    sets: sets,
    dims: (set, image) => { const rec = loadedImage(sets, loadState, set, image); return rec ? { w: rec.w, h: rec.h } : null; },
    image: (set, image) => loadedImage(sets, loadState, set, image),
  });
  const nonBlack = countNonBlack(ctx);
  return {
    formId: formId,
    painted: painted,
    visibleSprites: ops.length,
    ops: ops.length,
    width: WIDTH,
    height: HEIGHT,
    nonBlackPixels: nonBlack,
    nonBlack: nonBlack,
    sets: loadedSets.ids,
    spriteSets: loadedSets.ids,
    setErrors: loadedSets.setErrors,
    imagesLoaded: loadState.images.size,
    imagesRequested: loadState.attempted.size,
    missing: [...loadState.missing.values()],
    drawableSkips: stats.skips,
    pngBase64: pngBase64Of(canvas),
  };
}

async function paintForm(formId) {
  try {
    return await paintFormInner(formId);
  } catch (error) {
    return {
      formId: formId,
      painted: 0,
      visibleSprites: 0,
      ops: 0,
      width: WIDTH,
      height: HEIGHT,
      nonBlackPixels: 0,
      nonBlack: 0,
      sets: [],
      spriteSets: [],
      setErrors: [],
      imagesLoaded: 0,
      imagesRequested: 0,
      missing: [],
      drawableSkips: 0,
      error: errorMessage(error),
      pngBase64: blackPngBase64(),
    };
  }
}

globalThis.__rop6FormPaint = { paintForm: paintForm, blankPngBase64: blackPngBase64 };
`;

/**
 * Bundle the browser entry in memory through the esbuild JS API.
 * The entry resolves production pack 6 modules from the repo root only.
 * @returns {Promise<string>} bundled browser script text
 */
export async function buildBrowserBundle() {
  let esbuild = null;
  try {
    esbuild = await import('esbuild');
  } catch (error) {
    throw new Error('esbuild could not be loaded because ' + errText(error));
  }
  if (!esbuild || typeof esbuild.build !== 'function') {
    throw new Error('esbuild does not export a build function');
  }
  let result = null;
  try {
    result = await esbuild.build({
      stdin: { contents: BROWSER_SOURCE, resolveDir: ROOT, loader: 'js', sourcefile: 'rop6-form-paint-entry.js' },
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      define: { ROP6_PH3_SLIM: 'false' },
    });
  } catch (error) {
    throw new Error('esbuild failed to bundle the browser paint entry because ' + errText(error));
  }
  const files = result && Array.isArray(result.outputFiles) ? result.outputFiles : [];
  const file = files.find((entry) => entry && typeof entry.text === 'string' && entry.text.length > 0);
  if (!file) throw new Error('esbuild emitted no browser bundle text');
  return file.text;
}

/**
 * @param {string} rel validated asset path below the asset root
 * @returns {string} response content type for the fulfilled route body
 */
function contentTypeOf(rel) {
  if (rel.endsWith('.json')) return 'application/json';
  if (rel.endsWith('.png')) return 'image/png';
  return 'application/octet-stream';
}

/**
 * Fulfill one intercepted request from the local asset tree only.
 * Requests to any other origin are aborted so no network traffic can occur.
 * @param {any} route Playwright route for the intercepted request
 * @param {string} assetRootReal resolved asset root used for containment
 * @returns {Promise<void>} route handling completion
 */
async function serveAssetRoute(route, assetRootReal) {
  const request = route.request();
  /** @type {URL | null} */ let url = null;
  try {
    url = new URL(request.url());
  } catch {
    await route.fulfill({ status: 400, contentType: 'text/plain', body: 'bad request url' });
    return;
  }
  if (/** @type {URL} */ (url).origin !== ASSET_ORIGIN) {
    await route.abort('blockedbyclient');
    return;
  }
  if (request.method() !== 'GET') {
    await route.fulfill({ status: 405, contentType: 'text/plain', body: 'method not allowed' });
    return;
  }
  /** @type {string} */ let rel = '';
  try {
    rel = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  } catch {
    await route.fulfill({ status: 400, contentType: 'text/plain', body: 'bad request path' });
    return;
  }
  if (!allowedAssetRel(rel)) {
    await route.fulfill({ status: 403, contentType: 'text/plain', body: 'asset path refused' });
    return;
  }
  const candidate = join(ASSET_ROOT, ...rel.split('/'));
  /** @type {string} */ let real = '';
  try {
    real = await realpath(candidate);
  } catch {
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'asset not found' });
    return;
  }
  if (real !== assetRootReal && !real.startsWith(assetRootReal + sep)) {
    await route.fulfill({ status: 403, contentType: 'text/plain', body: 'asset path refused' });
    return;
  }
  /** @type {any} */ let info = null;
  try {
    info = await stat(real);
  } catch {
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'asset not found' });
    return;
  }
  if (!info.isFile()) {
    await route.fulfill({ status: 404, contentType: 'text/plain', body: 'asset not found' });
    return;
  }
  const body = await readFile(real);
  await route.fulfill({
    status: 200,
    contentType: contentTypeOf(rel),
    headers: { 'Access-Control-Allow-Origin': '*' },
    body,
  });
}

/**
 * Produce a black canvas PNG through a fresh page evaluation.
 * This lane exists only when the bundled paint entry itself failed.
 * @param {any} page Playwright page already holding the browser context
 * @returns {Promise<string>} base64 PNG payload
 */
async function blankPngBase64(page) {
  const payload = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable for the black canvas');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 1280, 768);
    const url = canvas.toDataURL('image/png');
    return url.slice(url.indexOf(',') + 1);
  });
  if (typeof payload !== 'string' || !payload) throw new Error('black canvas evaluation returned no PNG payload');
  return payload;
}

/**
 * @param {unknown} value candidate count from the browser result
 * @returns {number} finite non-negative integer count or zero
 */
function intOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : 0;
}

/**
 * Paint every requested form and write the isolated outputs plus web.json.
 * @param {string[]} [argv] command line arguments without the node entry
 * @returns {Promise<void>} completion after every requested output is written
 */
export async function main(argv = process.argv.slice(2)) {
  /** @type {{ dir: string | null, forms: number[], help: boolean }} */ let opts;
  try {
    opts = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(errText(error));
      console.error(usage());
      process.exitCode = 2;
      return;
    }
    throw error;
  }
  if (opts.help) {
    console.log(usage());
    return;
  }
  const outDir = resolve(/** @type {string} */ (opts.dir));
  const isolatedDir = join(outDir, 'isolated');
  /** @type {string} */ let assetRootReal = '';
  try {
    assetRootReal = await realpath(ASSET_ROOT);
    await stat(join(assetRootReal, 'manifest.json'));
  } catch (error) {
    throw new Error('local pack 6 asset tree unavailable because ' + errText(error));
  }
  const bundle = await buildBrowserBundle();
  const chrome = await findChrome();
  if (!chrome) {
    throw new Error('no Chromium executable found and QA_HEADLESS_CHROME_PATH is unset or invalid');
  }
  /** @type {any} */ let chromium = null;
  try {
    chromium = (await import('playwright-core')).chromium;
  } catch (error) {
    throw new Error('playwright-core could not be loaded because ' + errText(error));
  }
  /** @type {any[]} */ const rows = [];
  /** @type {any} */ let browser = null;
  try {
    browser = await launchBrowserBounded(
      () => chromium.launch({ executablePath: chrome, headless: true }),
      60000,
      'browser launch exceeded 60000ms',
    );
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(300000);
      page.on('pageerror', (error) => { console.error('pageerror ' + errText(error)); });
      page.on('console', (message) => {
        if (message.type() === 'error') console.error('browser console ' + errText(message.text()));
      });
      await page.route('**/*', (route) => serveAssetRoute(route, assetRootReal));
      await page.addScriptTag({ content: bundle });
      const ready = await page.evaluate(
        () => typeof /** @type {any} */ (globalThis).__rop6FormPaint?.paintForm === 'function',
      ).catch(() => false);
      if (!ready) throw new Error('browser paint entry did not register after script injection');
      await mkdir(isolatedDir, { recursive: true });
      for (const formId of opts.forms) {
        /** @type {any} */ let result = null;
        let failure = '';
        try {
          result = await page.evaluate(
            (id) => /** @type {any} */ (globalThis).__rop6FormPaint.paintForm(id),
            formId,
          );
        } catch (error) {
          failure = errText(error);
        }
        if (result && (result.formId !== formId || typeof result.pngBase64 !== 'string' || !result.pngBase64)) {
          failure = failure || 'browser paint returned no usable PNG payload';
          result = null;
        }
        if (!result) {
          result = {
            formId,
            painted: 0,
            visibleSprites: 0,
            ops: 0,
            width: WIDTH,
            height: HEIGHT,
            nonBlackPixels: 0,
            nonBlack: 0,
            sets: [],
            spriteSets: [],
            setErrors: [],
            imagesLoaded: 0,
            imagesRequested: 0,
            missing: [],
            drawableSkips: 0,
            error: failure,
            pngBase64: await blankPngBase64(page),
          };
        }
        const pngBytes = Buffer.from(result.pngBase64, 'base64');
        if (!pngBytes.length) throw new Error('browser paint returned an empty PNG for form ' + formId);
        const webRel = 'isolated/' + formId + '.web.png';
        await writeFile(join(outDir, webRel), pngBytes);
        /** @type {any} */ const row = {
          formId,
          painted: intOrZero(result.painted),
          visibleSprites: intOrZero(result.visibleSprites),
          ops: intOrZero(result.ops),
          width: intOrZero(result.width) || WIDTH,
          height: intOrZero(result.height) || HEIGHT,
          nonBlackPixels: intOrZero(result.nonBlackPixels),
          nonBlack: intOrZero(result.nonBlack),
          sets: Array.isArray(result.sets) ? result.sets : [],
          spriteSets: Array.isArray(result.spriteSets) ? result.spriteSets : [],
          setErrors: Array.isArray(result.setErrors) ? result.setErrors : [],
          imagesLoaded: intOrZero(result.imagesLoaded),
          imagesRequested: intOrZero(result.imagesRequested),
          missing: Array.isArray(result.missing) ? result.missing : [],
          drawableSkips: intOrZero(result.drawableSkips),
          web: webRel,
        };
        if (result.error) row.error = String(result.error);
        rows.push(row);
        console.log(
          'form ' + formId
          + ' painted=' + row.painted
          + ' visibleSprites=' + row.visibleSprites
          + ' nonBlackPixels=' + row.nonBlackPixels
          + ' png=' + webRel,
        );
      }
    } finally {
      await context.close().catch(() => undefined);
    }
  } finally {
    if (browser) await closeBrowserBounded(browser, 20000).catch(() => undefined);
  }
  await writeFile(join(isolatedDir, 'web.json'), JSON.stringify({ format: FORMAT, forms: rows }, null, 2) + '\n', 'utf8');
  console.log('wrote ' + rows.length + ' form rows under ' + isolatedDir);
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  main().catch((error) => {
    console.error(errText(error));
    process.exitCode = 1;
  });
}
