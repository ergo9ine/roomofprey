// @ts-check
/** Independent Chromium replay of staged Pack 6 form operations.
 *
 * This command reads only ops.json and RGBA files staged in the directory
 * named by --dir. It paints each of the 56 forms onto an opaque black
 * 1280 by 768 canvas and writes one new PNG per form into that directory.
 * Unsupported operations fail before any browser work starts. Importing
 * this module only defines the command and never launches a browser.
 */
import { lstat, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findChrome } from './rop6-form-paint.mjs';

const WIDTH = 1280;
const HEIGHT = 768;
const FORMS = 56;
const MAX_DIM = 8192;
const MAX_TAGS = 32;
const MAX_OPS = 10000;
const MAX_BYTES = 67108864;
const ORIGIN = 'http://local.invalid';
const BLENDS = new Set(['source-over', 'lighter', 'multiply', 'overlay']);

/** Error type for command line usage failures. */
export class UsageError extends Error {}

/** @returns {string} command help text */
export function usage() {
  return [
    'rop6-form-replay paints staged pack 6 forms in headless Chromium',
    'Usage node tests/headless/rop6-form-replay.mjs --dir DIR',
    '  --dir DIR  staging directory holding ops.json and RGBA files',
    '  --help     this text',
    'QA_HEADLESS_CHROME_PATH selects the Chromium executable when set',
  ].join('\n');
}

/**
 * Shorten a thrown value for reports and trim the replay directory prefix.
 * @param {unknown} error thrown value to describe
 * @param {string} [dir] replay directory to trim when known
 * @returns {string} one bounded message
 */
function errText(error, dir = '') {
  const raw = error && typeof error === 'object' && 'message' in error
    ? String(/** @type {any} */ (error).message)
    : String(error);
  const clean = dir ? raw.split(dir + '/').join('').split(dir).join('.') : raw;
  return clean.slice(0, 2000);
}

/**
 * Parse command line arguments without the node entry.
 * @param {string[]} argv command line arguments
 * @returns {{ dir: string | null, help: boolean }} parsed options
 */
export function parseArgs(argv) {
  /** @type {string | null} */ let dir = null;
  let help = false;
  /**
   * @param {number} index index of the flag holding no inline value
   * @param {string} arg flag text for the error message
   * @returns {string} the following argument as a value
   */
  const valueAt = (index, arg) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--')) {
      throw new UsageError('missing value for ' + arg);
    }
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const name = eq > 0 ? arg.slice(0, eq) : arg;
    const inline = eq > 0 ? arg.slice(eq + 1) : null;
    if (name === '--dir' && dir === null && inline !== '') {
      dir = inline !== null ? inline : valueAt(i, arg);
      if (inline === null) i += 1;
    } else if (name === '--dir') {
      throw new UsageError('bad argument ' + arg);
    } else if ((name === '--help' || name === '-h') && eq < 0) {
      help = true;
    } else {
      throw new UsageError('unknown argument ' + arg);
    }
  }
  if (help) return { dir, help: true };
  if (!dir) throw new UsageError('--dir is required');
  return { dir, help: false };
}

/**
 * Validate one staged operation and record its asset dimensions.
 * @param {unknown} op candidate operation
 * @param {number} formId owning form id from 1 through 56
 * @param {number} index operation index inside the form
 * @param {Map<string, { w: number, h: number }>} assets asset records by file name
 * @returns {void}
 */
function validateOp(op, formId, index, assets) {
  const at = 'form ' + formId + ' op ' + index;
  /** @param {string} message failure detail to prefix with the location */
  const fail = (message) => { throw new Error(at + ' ' + message); };
  /**
   * @param {unknown} value candidate value
   * @param {number} lo lowest accepted integer
   * @param {number} hi highest accepted integer
   * @returns {boolean} true when the value is an integer in range
   */
  const int = (value, lo, hi) => Number.isSafeInteger(value)
    && /** @type {number} */ (value) >= lo
    && /** @type {number} */ (value) <= hi;
  if (!op || typeof op !== 'object' || Array.isArray(op)) fail('must be an object');
  const r = /** @type {Record<string, any>} */ (op);
  if (r.kind !== 'sprite') fail('kind must be sprite');
  if (r.formId !== formId) fail('formId must be ' + formId);
  if (r.flip !== false) fail('flip must be false');
  if (r.tint) fail('tint is unsupported');
  if (!Array.isArray(r.root) || r.root.length !== 2 || r.root[0] !== 100 || r.root[1] !== 100) {
    fail('root must be [100,100]');
  }
  if (!int(r.setNo, 0, Number.MAX_SAFE_INTEGER)
    || !int(r.imgNo, 0, Number.MAX_SAFE_INTEGER)) {
    fail('setNo and imgNo must be nonnegative integers');
  }
  const src = r.srcRect;
  if (!Array.isArray(src) || src.length !== 4 || src[0] !== 0 || src[1] !== 0
    || !int(src[2], 1, MAX_DIM) || !int(src[3], 1, MAX_DIM)) {
    fail('srcRect must be the full image at 0,0');
  }
  const clip = r.clip;
  if (!Array.isArray(clip) || clip.length !== 4
    || !clip.every((value) => Number.isSafeInteger(value))
    || clip[2] < 0 || clip[3] < 0) {
    fail('clip must be four integers with nonnegative size');
  }
  if (typeof r.blend !== 'string' || !BLENDS.has(r.blend)) fail('blend is unsupported');
  if (!int(r.alpha, 0, 255)) fail('alpha must be an integer from 0 through 255');
  if (!int(r.pct, 0, 100)) fail('pct must be an integer from 0 through 100');
  if (!Number.isSafeInteger(r.px) || !Number.isSafeInteger(r.py)) {
    fail('px and py must be integers');
  }
  if (!Array.isArray(r.tags) || r.tags.length > MAX_TAGS) fail('tags are unsupported');
  for (const tag of r.tags) {
    if (!Array.isArray(tag) || tag.length !== 3 || typeof tag[0] !== 'string'
      || !int(tag[1], -32768, 32767) || !int(tag[2], -32768, 32767)) {
      fail('tag entries must hold a name and two signed16 integers');
    }
    if (tag[0] === '0x100') {
      if (tag[1] <= 0 || tag[2] <= 0) fail('scale values must be positive');
    } else if (tag[0] === '0x4000002') {
      if (tag[2] !== 0) fail('rotation tag third field must be zero');
    } else {
      fail('tag ' + tag[0] + ' is unsupported');
    }
  }
  const name = r.setNo + '-' + r.imgNo + '.rgba';
  const known = assets.get(name);
  if (known && (known.w !== src[2] || known.h !== src[3])) {
    fail('asset ' + name + ' dimensions differ across operations');
  }
  if (!known) assets.set(name, { w: src[2], h: src[3] });
}

/**
 * Validate the full staged operation table before any browser work.
 * @param {unknown} data parsed ops.json content
 * @returns {{ forms: any[], assets: Map<string, { w: number, h: number }> }} validated forms and assets
 */
export function validateReplayOps(data) {
  if (!Array.isArray(data) || data.length !== FORMS) {
    throw new Error('ops.json must hold arrays for 56 forms');
  }
  /** @type {Map<string, { w: number, h: number }>} */ const assets = new Map();
  data.forEach((ops, i) => {
    if (!Array.isArray(ops) || ops.length > MAX_OPS) {
      throw new Error('form ' + (i + 1) + ' ops must be a bounded array');
    }
    ops.forEach((op, j) => validateOp(op, i + 1, j, assets));
  });
  return { forms: data, assets };
}

/**
 * Read and validate staged files inside the replay directory.
 * @param {string} dir resolved replay directory
 * @returns {Promise<{ forms: any[], assets: Map<string, { w: number, h: number }> }>} validated inputs
 */
async function readStaged(dir) {
  const path = join(dir, 'ops.json');
  /** @type {any} */ let info = null;
  try {
    info = await lstat(path);
  } catch {
    throw new Error('ops.json is unavailable in the replay directory');
  }
  if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_BYTES) {
    throw new Error('ops.json must be a bounded regular file');
  }
  /** @type {string} */ let raw = '';
  try {
    raw = await readFile(path, 'utf8');
  } catch {
    throw new Error('ops.json could not be read');
  }
  /** @type {unknown} */ let data = null;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('ops.json is not valid JSON');
  }
  const checked = validateReplayOps(data);
  for (const [name, rec] of checked.assets) {
    /** @type {any} */ let assetInfo = null;
    try {
      assetInfo = await lstat(join(dir, name));
    } catch {
      throw new Error('asset ' + name + ' is missing');
    }
    if (!assetInfo.isFile() || assetInfo.isSymbolicLink()
      || assetInfo.size !== rec.w * rec.h * 4) {
      throw new Error('asset ' + name + ' must be a regular file with matching bytes');
    }
  }
  return checked;
}

/**
 * Paint staged operations in the page and return PNG base64 text.
 * Playwright serializes this function so it must stay self contained.
 * @param {any[]} parts operations for one form
 * @returns {Promise<string>} base64 PNG payload
 */
async function replayForm(parts) {
  const doc = globalThis.document;
  const ImgData = globalThis.ImageData;
  const get = globalThis.fetch;
  /**
   * @param {number} w canvas width
   * @param {number} h canvas height
   * @returns {HTMLCanvasElement} a blank canvas
   */
  const make = (w, h) => {
    const canvas = doc.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };
  const canvas = make(1280, 768);
  const g = canvas.getContext('2d');
  if (!g) throw new Error('2d context unavailable');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 1280, 768);
  const imgs = new Map();
  for (const op of parts) {
    if (op.root?.join() !== '100,100' || op.flip) {
      throw new Error('unexpected root or flip');
    }
    const w = op.srcRect[2];
    const h = op.srcRect[3];
    const key = op.setNo + '-' + op.imgNo + '.rgba';
    if (!imgs.has(key)) {
      const res = await get(key);
      if (!res.ok) throw new Error('asset fetch failed for ' + key);
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength !== w * h * 4) {
        throw new Error('asset size mismatch for ' + key);
      }
      const el = make(w, h);
      const ectx = el.getContext('2d');
      if (!ectx) throw new Error('2d context unavailable for ' + key);
      ectx.putImageData(new ImgData(new Uint8ClampedArray(bytes), w, h), 0, 0);
      imgs.set(key, el);
    }
    g.save();
    g.beginPath();
    g.rect(op.clip[0], op.clip[1], op.clip[2], op.clip[3]);
    g.clip();
    g.globalAlpha = op.pct / 100;
    g.globalCompositeOperation = op.blend;
    for (const entry of op.tags.slice().reverse()) {
      const cx = op.px + w / 2;
      const cy = op.py + h / 2;
      g.translate(cx, cy);
      if (entry[0] === '0x100') g.scale(entry[1] / 100, entry[2] / 100);
      else if (entry[0] === '0x4000002') g.rotate(entry[1] * Math.PI / 180);
      else throw new Error('unsupported tag ' + entry[0]);
      g.translate(-cx, -cy);
    }
    g.drawImage(imgs.get(key), op.px, op.py);
    g.restore();
  }
  const url = canvas.toDataURL('image/png');
  const marker = 'base64,';
  const at = url.indexOf(marker);
  if (at < 0) throw new Error('canvas PNG data url has no base64 payload');
  return url.slice(at + marker.length);
}

/**
 * Serve only validated staged RGBA files to the isolated page.
 * @param {any} route Playwright route for the intercepted request
 * @param {string} dir resolved replay directory
 * @param {Map<string, { w: number, h: number }>} assets validated asset records
 * @returns {Promise<void>} route handling completion
 */
async function serveRoute(route, dir, assets) {
  const request = route.request();
  /** @type {URL | null} */ let url = null;
  try {
    url = new URL(request.url());
  } catch {
    await route.abort();
    return;
  }
  if (!url || url.origin !== ORIGIN || request.method() !== 'GET' || url.search) {
    await route.abort();
    return;
  }
  if (url.pathname === '/') {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html>',
    });
    return;
  }
  const match = /^\/(\d+-\d+\.rgba)$/.exec(url.pathname);
  if (!match || !assets.has(match[1])) {
    await route.abort();
    return;
  }
  /** @type {Buffer | null} */ let body = null;
  try {
    body = await readFile(join(dir, match[1]));
  } catch {
    await route.abort();
    return;
  }
  await route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
}

/**
 * Replay every staged form and write one PNG per form into the staging dir.
 * @param {string[]} [argv] command line arguments without the node entry
 * @returns {Promise<void>} completion after every PNG is written
 */
export async function main(argv = process.argv.slice(2)) {
  /** @type {{ dir: string | null, help: boolean }} */ let opts;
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
  /** @type {string} */ let dirReal = '';
  try {
    dirReal = await realpath(resolve(/** @type {string} */ (opts.dir)));
    if (!(await stat(dirReal)).isDirectory()) throw new Error('not a directory');
  } catch {
    throw new Error('replay directory is unavailable');
  }
  const staged = await readStaged(dirReal);
  const chrome = await findChrome();
  if (!chrome) {
    throw new Error('no Chromium executable found and QA_HEADLESS_CHROME_PATH is unset or invalid');
  }
  /** @type {any} */ let chromium = null;
  try {
    chromium = (await import('playwright-core')).chromium;
  } catch {
    throw new Error('playwright-core is unavailable');
  }
  /** @type {any} */ let browser = null;
  try {
    try {
      browser = await chromium.launch({ executablePath: chrome, headless: true });
    } catch {
      throw new Error('browser launch failed');
    }
    const page = await browser.newPage();
    await page.route('**/*', (route) => serveRoute(route, dirReal, staged.assets));
    await page.goto(ORIGIN + '/');
    for (let i = 0; i < FORMS; i += 1) {
      /** @type {unknown} */ let payload = null;
      try {
        payload = await page.evaluate(replayForm, staged.forms[i]);
      } catch (error) {
        throw new Error('form ' + (i + 1) + ' replay failed because ' + errText(error, dirReal));
      }
      const bytes = typeof payload === 'string' && payload
        ? Buffer.from(payload, 'base64')
        : Buffer.alloc(0);
      if (bytes.length < 4 || bytes[0] !== 137 || bytes[1] !== 80
        || bytes[2] !== 78 || bytes[3] !== 71) {
        throw new Error('form ' + (i + 1) + ' returned malformed PNG bytes');
      }
      await writeFile(join(dirReal, (i + 1) + '.png'), bytes, { flag: 'wx' })
        .catch(() => { throw new Error('form ' + (i + 1) + ' PNG write failed'); });
      console.log('form ' + (i + 1) + ' png=' + (i + 1) + '.png');
    }
  } finally {
    if (browser) await browser.close().catch(() => undefined);
  }
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (invokedPath === import.meta.url) {
  main().catch((error) => {
    console.error(errText(error));
    process.exitCode = 1;
  });
}
