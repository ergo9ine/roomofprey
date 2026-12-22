// @ts-check
/// <reference path="../../types/ambient.d.ts" />
/** Standalone real-Chromium visual parity gate for Pack 5 screens.
 *
 * Renders the real web runtime at a strict 960x640 / DPR-1 viewport and
 * reaches every captured screen with genuine mouse clicks only (computed
 * from the live canvas bounding box), optionally seeding sanctioned
 * storage-port save fixtures (`tests/fixtures/rop5-saves/*.json`) into
 * `window.localStorage` before `page.goto`. No host navigation verbs are
 * called and no game state is mutated from the harness: page-side reads are
 * limited to canvas dataset fields, read-only router queries, the canvas
 * bounding box, font loading checks and a non-black pixel count.
 *
 * Each web capture is compared (FULL 960x640 SSIM / RMSE / mismatchPct)
 * against the deterministic offline reference rasterizer rendered from the
 * checked-in native golden fixture for that screen, and a structured report
 * plus per-screen web/ref/diff PNGs are written under the output directory.
 *
 * Click targets are design coordinates (0..960 x 0..640) verified against
 * the shipped `public/assets5/blobs/gameui.png` form rects:
 *  - Form 53 start button, reg 28 centre (463,422) [Form 54: (476,372)]
 *  - RouteMap node 0 rect (403,244,154,152), centre (480,320)
 *  - RouteMap ExtraBtn rect (0,514,131,126), centre (65,577)
 *  - RouteMap CollectionBtn rect (0,435,132,79), centre (66,474)
 *  - Extra Form 48 EndingBtn reg 74 rect (207,225,140,140), centre (277,295)
 *  - Collection Form 58 CaseFileBtn reg 52 rect (0,358,150,80), centre (75,398)
 *  - Intro Form 44 RightBottomBtn1 (New Game / Continue) reg 98 centre (790,585)
 *  - In-game HUD MenuBut touch rect (860,0,100,100), centre (910,50)
 *  - GameMenu SystemBut rect (841,176,119,144), centre (901,248)
 *  - SystemMenu OptionBtn rect (223,264,140,140), centre (293,334)
 *
 * Usage:
 *   node tests/headless/rop5-visual-parity.mjs [--report-only|--strict]
 *     [--min-ssim 0.92] [--out-dir .analysis/rop5-visual-parity/latest]
 *     [--only title_b_idle,routemap_hub_rest]
 */

import * as childProcess from 'node:child_process';
import * as fsPromises from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright-core';
import { readRoP5SaveFixture } from '../fixtures/rop5-saves/index.mjs';
import { sendStaticFile } from '../../scripts/lib/http-static.mjs';
import {
  closeBrowserBounded,
  closeServerBounded,
  launchBrowserBounded,
  trackServerSockets,
} from '../../scripts/lib/node-resources.mjs';

// Minimal repo ambient node types omit these members; bind through any.
const { execFile } = /** @type {any} */ (childProcess);
const { copyFile, mkdir, readFile, realpath, stat, writeFile } = /** @type {any} */ (fsPromises);

/**
 * @typedef {object} ParityScreen
 * @property {string} id
 * @property {string} goldenFixture
 * @property {number} [frameIndex]
 * @property {readonly string[]} [saveFixtures]
 * @property {string} [note]
 */

/**
 * @typedef {object} ParityOptions
 * @property {'report-only' | 'strict'} mode
 * @property {number} minSsim
 * @property {string} outDir
 * @property {Set<string> | null} only
 */

/**
 * @typedef {object} OracleSnapshot
 * @property {string | null} pack
 * @property {string | null} state
 * @property {string | null} form
 * @property {string | null} formState
 * @property {string | null} tick
 * @property {string | null} paint
 * @property {string | null} refusal
 * @property {string | null} playPhase
 * @property {boolean} hudLive
 * @property {string | null} playBlock
 * @property {string | null} playWaits
 * @property {string | null} playText
 * @property {string | null} playRefusal
 * @property {string | null} font
 * @property {string | null} routerStack
 * @property {Array<string | null>} stackScreens
 * @property {Array<number | null>} stackFormIds
 * @property {number | null} extraFormId
 * @property {number | null} collectionFormId
 * @property {string | null} collectionTab
 * @property {number | null} canvasW
 * @property {number | null} canvasH
 * @property {number | null} clientW
 * @property {number | null} clientH
 * @property {{ x: number, y: number, width: number, height: number } | null} rect
 */

/** @typedef {(o: OracleSnapshot) => boolean} OraclePredicate */

/**
 * @typedef {object} FontsSnapshot
 * @property {boolean} RoP5Yba
 * @property {boolean} RoP5NanumGothic
 */

/**
 * @typedef {object} ScreenFonts
 * @property {boolean | null} RoP5Yba
 * @property {boolean | null} RoP5NanumGothic
 */

/**
 * @typedef {object} PageDiagnostics
 * @property {string[]} httpErrors
 * @property {string[]} requestFailures
 * @property {string[]} pageErrors
 */

/**
 * @typedef {object} ScreenResult
 * @property {string} id
 * @property {string} goldenFixture
 * @property {number | null} frameIndex
 * @property {string[]} saveFixtures
 * @property {string | null} note
 * @property {string} status
 * @property {number | null} nonBlackPixels
 * @property {number | null} refNonBlackPixels
 * @property {number | null} ssim
 * @property {number | null} rmse
 * @property {number | null} mismatchPct
 * @property {number[] | null} diffBbox
 * @property {string | null} webPng
 * @property {string | null} refPng
 * @property {string | null} diffPng
 * @property {string[]} navigationLog
 * @property {ScreenFonts} fontsLoaded
 * @property {string | null} error
 */

/**
 * @typedef {object} OpenedPage
 * @property {import('playwright-core').BrowserContext} context
 * @property {import('playwright-core').Page} page
 * @property {PageDiagnostics} diag
 * @property {OracleSnapshot} boot
 */

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const VIEW_W = 960;
const VIEW_H = 640;
const DEFAULT_OUT_DIR = '.analysis/rop5-visual-parity/latest';
const DEFAULT_MIN_SSIM = 0.92;
const FIXTURE_DIR = 'tests/fixtures/rop5-parity-ui';
const EVENT_FIXTURE_DIR = 'tests/fixtures/rop5-parity-ui-events';

class UnreachableError extends Error {}
class UsageError extends Error {}

/** @type {readonly ParityScreen[]} */
const SCREENS = Object.freeze([
  Object.freeze({
    id: 'title_b_idle',
    goldenFixture: `${FIXTURE_DIR}/title_b_idle.json`,
  }),
  Object.freeze({
    id: 'routemap_hub_rest',
    goldenFixture: `${FIXTURE_DIR}/routemap_hub_rest.json`,
  }),
  Object.freeze({
    id: 'episode_intro_startup',
    goldenFixture: `${EVENT_FIXTURE_DIR}/event_title_to_intro_close.json`,
    frameIndex: 2,
    note: 'Settled opaque APK Form 44 (frame index 2, tick 117)',
  }),
  Object.freeze({
    id: 'extra_main_48',
    goldenFixture: `${FIXTURE_DIR}/extra_main_48.json`,
    saveFixtures: Object.freeze(['profile_seeded']),
  }),
  Object.freeze({
    id: 'extra_ending_49',
    goldenFixture: `${FIXTURE_DIR}/extra_ending_49.json`,
    saveFixtures: Object.freeze(['profile_seeded']),
  }),
  Object.freeze({
    id: 'collection_main_55',
    goldenFixture: `${FIXTURE_DIR}/collection_main_55.json`,
    saveFixtures: Object.freeze(['profile_seeded']),
  }),
  Object.freeze({
    id: 'collection_theater_57',
    goldenFixture: `${FIXTURE_DIR}/collection_theater_57.json`,
    saveFixtures: Object.freeze(['profile_seeded']),
  }),
  Object.freeze({
    id: 'ingame_gamemenu_04',
    goldenFixture: `${FIXTURE_DIR}/ingame_menus_popups.json`,
    saveFixtures: Object.freeze(['checkpoint_ep1_map0_field']),
    note: 'Continue checkpoint_ep1_map0_field -> HUD MenuBut -> GameMenu Form 4',
  }),
  Object.freeze({
    id: 'ingame_options_default',
    goldenFixture: `${FIXTURE_DIR}/options_menu_default.json`,
    saveFixtures: Object.freeze(['checkpoint_ep1_map0_field', 'options_vib_off']),
    note: 'Continue checkpoint_ep1_map0_field + options_vib_off -> HUD -> GameMenu -> SystemMenu -> OptionBtn',
  }),
]);

const SCREEN_IDS = new Set(SCREENS.map((s) => s.id));

/** @param {number} code @returns {void} */
function setExitCode(code) {
  /** @type {any} */ (process).exitCode = code;
}

/**
 * @param {string} file
 * @param {string[]} args
 * @param {Record<string, any>} options
 * @returns {Promise<{ stdout: string, stderr: string }>}
 */
function execFileAsync(file, args, options) {
  return new Promise((resolvePromise, reject) => {
    execFile(file, args, options, (/** @type {any} */ err, /** @type {string} */ stdout, /** @type {string} */ stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        reject(err);
        return;
      }
      resolvePromise({ stdout, stderr });
    });
  });
}

/** @returns {string} */
function usageText() {
  return [
    'rop5-visual-parity — real-Chromium Pack 5 visual parity gate (960x640, DPR 1)',
    'Usage: node tests/headless/rop5-visual-parity.mjs [options]',
    '  --report-only        exit 0 even when SSIM < threshold (default)',
    '  --strict             exit 1 if any screen is black, failed,',
    '                       unreachable, or has ssim < --min-ssim',
    '  --min-ssim <float>   SSIM threshold, 0..1 (default 0.92)',
    `  --out-dir <dir>      output directory (default ${DEFAULT_OUT_DIR})`,
    '  --only <csv>         comma-separated screen id subset',
    '  --help               this text',
    `Screens: ${[...SCREEN_IDS].join(', ')}`,
  ].join('\n');
}

/**
 * @param {string} raw
 * @returns {number}
 */
function parseMinSsim(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new UsageError('--min-ssim must be a number in 0..1');
  }
  return value;
}

/**
 * @param {string} raw
 * @returns {Set<string>}
 */
function parseOnlyIds(raw) {
  const ids = raw.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = ids.filter((id) => !SCREEN_IDS.has(id));
  if (ids.length === 0 || unknown.length > 0) {
    throw new UsageError(
      `--only names unknown screen(s): ${unknown.join(', ') || '(empty)'}; `
      + `valid ids: ${[...SCREEN_IDS].join(', ')}`,
    );
  }
  return new Set(ids);
}

/**
 * @param {string[]} argv
 * @returns {ParityOptions}
 */
function parseArgs(argv) {
  /** @type {ParityOptions} */
  const opts = {
    mode: 'report-only',
    minSsim: DEFAULT_MIN_SSIM,
    outDir: DEFAULT_OUT_DIR,
    only: null,
  };
  let strict = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const nextValue = () => {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new UsageError(`missing value for ${arg}`);
      }
      i += 1;
      return value;
    };
    if (arg === '--strict') {
      strict = true;
    } else if (arg === '--report-only') {
      // Explicit spelling of the default; --strict wins when both appear.
    } else if (arg === '--min-ssim') {
      opts.minSsim = parseMinSsim(nextValue());
    } else if (arg === '--out-dir') {
      opts.outDir = nextValue();
    } else if (arg === '--only') {
      opts.only = parseOnlyIds(nextValue());
    } else if (arg === '--help' || arg === '-h') {
      console.log(usageText());
      process.exit(0);
    } else {
      throw new UsageError(`unknown argument: ${arg}`);
    }
  }
  if (strict) opts.mode = 'strict';
  return opts;
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function errorMessageOf(error) {
  return error && typeof error === 'object' && 'message' in error
    ? String(/** @type {{ message?: unknown }} */ (error).message)
    : String(error);
}

/** Strip absolute host paths from messages that reach stdout / report.json.
 * @param {unknown} text
 * @returns {string}
 */
function sanitize(text) {
  let out = String(text ?? '');
  const rootPosix = ROOT.replace(/\\/g, '/');
  out = out.split(`${rootPosix}/`).join('');
  out = out.split(rootPosix).join('.');
  out = out.split(ROOT).join('.');
  out = out.replace(/([A-Za-z]:)[\\/]+/g, '$1/');
  return out.slice(0, 2000);
}

/**
 * @param {string} absPath
 * @returns {string}
 */
function toRepoRelative(absPath) {
  const rel = relative(ROOT, resolve(absPath));
  if (rel.startsWith('..')) return resolve(absPath).replace(/\\/g, '/');
  return rel.replace(/\\/g, '/');
}

/* ---------------- static server (public/ + src/, like qa-headless) ------- */

// Chromium restricted ports (net/base/port_util.cc), as data: a server
// drawn onto one of these ports fails every navigation, so retry draws.
const CHROME_RESTRICTED_PORTS = new Set([
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77,
  79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720,
  1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6697, 10080,
]);

const ASSET_PREFIXES = Object.freeze([
  '/assets/', '/assets2/', '/assets3/', '/assets4/', '/assets5/', '/assets6/',
]);

/**
 * @param {string} urlPath
 * @param {string} pubDir
 * @returns {string | null | undefined}
 */
function mapStaticUrl(urlPath, pubDir) {
  if (urlPath === '/' || urlPath === '/index.html') return join(pubDir, 'index.html');
  if (urlPath === '/styles.css') return join(pubDir, 'styles.css');
  if (urlPath === '/manifest.webmanifest') return join(pubDir, 'manifest.webmanifest');
  if (urlPath.startsWith('/icons/')) return join(pubDir, urlPath.slice(1));
  if (urlPath === '/favicon.ico') return null;
  for (const prefix of ASSET_PREFIXES) {
    if (urlPath.startsWith(prefix)) return join(pubDir, urlPath.slice(1));
  }
  if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
    return join(ROOT, urlPath.slice(1));
  }
  return undefined;
}

/**
 * @param {any} req
 * @param {any} res
 * @param {string} pubDir
 * @param {string} srcDir
 * @returns {Promise<void>}
 */
async function handleStaticRequest(req, res, pubDir, srcDir) {
  const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  if (urlPath === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }
  const local = mapStaticUrl(urlPath, pubDir);
  if (local === undefined || local === null) {
    res.writeHead(local === null ? 204 : 404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(local === null ? undefined : 'Not found');
    return;
  }
  let real = null;
  try {
    real = await realpath(local);
  } catch {
    /* expected: missing static asset returns 404 */
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const inside = [pubDir, srcDir].some((d) => real === d || real.startsWith(d + sep));
  if (!inside) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Invalid path');
    return;
  }
  await sendStaticFile(req, res, real);
}

/** @returns {Promise<any>} */
async function createStaticServer() {
  const pubDir = await realpath(join(ROOT, 'public'));
  const srcDir = await realpath(join(ROOT, 'src'));
  const server = createServer(async (req, res) => {
    try {
      await handleStaticRequest(req, res, pubDir, srcDir);
    } catch {
      /* expected: malformed URL or closed socket returns 500 if headers unsent */
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Resource unavailable');
      }
    }
  });
  trackServerSockets(server);
  return server;
}

/**
 * @param {any} server
 * @returns {Promise<string>}
 */
function listenLocalhost(server) {
  return new Promise((resolvePromise, reject) => {
    let attempts = 0;
    const attempt = () => {
      attempts += 1;
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('could not determine the local server port'));
          return;
        }
        if (CHROME_RESTRICTED_PORTS.has(addr.port) && attempts < 25) {
          server.close(() => attempt());
          return;
        }
        resolvePromise(`http://127.0.0.1:${addr.port}`);
      });
    };
    server.once('error', reject);
    attempt();
  });
}

/* ---------------- browser resolution (system Chrome/Edge) ---------------- */

/** @returns {string | null} */
function playwrightChromePath() {
  try {
    return chromium.executablePath();
  } catch {
    return null; /* expected: playwright-core browser may not be installed */
  }
}

/** @returns {string[]} */
function chromeCandidates() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  return [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    playwrightChromePath(),
  ].filter((v) => typeof v === 'string' && v.length > 0);
}

/** @returns {Promise<string | null>} */
async function findChrome() {
  for (const candidate of chromeCandidates()) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      /* expected: probe next installed browser candidate */
    }
  }
  return null;
}

/* ---------------- page observation (read-only) --------------------------- */

/**
 * Read-only snapshot: canvas dataset, canvas box, router stack & subform ids.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<OracleSnapshot>}
 */
async function oracle(page) {
  return page.evaluate(() => {
    /** @param {any} router @returns {number | null} */
    function readExtraFormId(router) {
      if (!router || typeof router.formStackOf !== 'function') return null;
      const entries = router.formStackOf()?.entries ?? [];
      for (let i = entries.length - 1; i >= 0; i -= 1) {
        const frame = entries[i]?.payload?.frame;
        if (!frame || frame.screen !== 'extra') continue;
        if (Number.isInteger(frame.vmView?.formId)) return frame.vmView.formId;
        if (Number.isInteger(frame.formId)) return frame.formId;
      }
      return null;
    }

    /** @param {any} router @returns {{ formId: number | null, tab: string | null }} */
    function readCollectionView(router) {
      const view = typeof router?.collectionViewOf === 'function' ? router.collectionViewOf() : null;
      const info = typeof router?.frameInfoOf === 'function' ? router.frameInfoOf('collection') : null;
      let formId = null;
      if (Number.isInteger(view?.formId)) formId = view.formId;
      else if (Number.isInteger(info?.formId)) formId = info.formId;
      let tab = null;
      if (typeof view?.tab === 'string') tab = view.tab;
      else if (typeof info?.tab === 'string') tab = info.tab;
      return { formId, tab };
    }

    function readRouterSnapshot() {
      /** @type {{ hudLive: boolean, stackScreens: Array<string | null>, stackFormIds: Array<number | null>, extraFormId: number | null, collectionFormId: number | null, collectionTab: string | null }} */
      const empty = {
        hudLive: false,
        stackScreens: [],
        stackFormIds: [],
        extraFormId: null,
        collectionFormId: null,
        collectionTab: null,
      };
      try {
        const shell = /** @type {any} */ (document.getElementById('rop5-shell'));
        const router = shell?._rop5Host?.router?.();
        const stack = typeof router?.stackOf === 'function' ? router.stackOf() : [];
        const coll = readCollectionView(router);
        return {
          hudLive: shell?._rop5Host?.play?.()?.status?.()?.hud?.live === true,
          stackScreens: stack.map((/** @type {any} */ f) => f.screen ?? null),
          stackFormIds: stack.map((/** @type {any} */ f) => f.formId ?? null),
          extraFormId: readExtraFormId(router),
          collectionFormId: coll.formId,
          collectionTab: coll.tab,
        };
      } catch {
        /* expected: router is not mounted yet during early boot */
        return empty;
      }
    }

    /** @param {HTMLCanvasElement | null} canvas */
    function readCanvasBox(canvas) {
      if (!canvas) {
        return { canvasW: null, canvasH: null, clientW: null, clientH: null, rect: null };
      }
      const r = typeof canvas.getBoundingClientRect === 'function'
        ? canvas.getBoundingClientRect()
        : null;
      return {
        canvasW: canvas.width,
        canvasH: canvas.height,
        clientW: canvas.clientWidth,
        clientH: canvas.clientHeight,
        rect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
      };
    }

    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    const d = canvas ? canvas.dataset : {};
    const pick = (/** @type {string | undefined} */ v) => (v === undefined ? null : v);
    const router = readRouterSnapshot();
    const box = readCanvasBox(canvas);
    return {
      pack: document.documentElement.getAttribute('data-pack'),
      state: pick(d.rop5State),
      form: pick(d.rop5Form),
      formState: pick(d.rop5FormState),
      tick: pick(d.rop5Tick),
      paint: pick(d.rop5Paint),
      refusal: pick(d.rop5Refusal),
      playPhase: pick(d.rop5PlayPhase),
      playBlock: pick(d.rop5PlayBlock),
      playWaits: pick(d.rop5PlayWaits),
      playText: pick(d.rop5PlayText),
      playRefusal: pick(d.rop5PlayRefusal),
      font: pick(d.rop5Font),
      routerStack: pick(d.rop5RouterStack),
      ...router,
      ...box,
    };
  });
}

/**
 * @param {OracleSnapshot | null} o
 * @returns {string}
 */
function summarize(o) {
  if (!o) return 'no oracle snapshot';
  const stack = (o.stackScreens || []).join('>') || 'none';
  const text = JSON.stringify(String(o.playText ?? '').slice(0, 48));
  return `state=${o.state} form=${o.form} stack=${stack} extraForm=${o.extraFormId ?? '-'} `
    + `collForm=${o.collectionFormId ?? '-'} phase=${o.playPhase} hud=${o.hudLive} block=${o.playBlock} `
    + `waits=${o.playWaits} text=${text} refusal=${o.refusal ?? o.playRefusal ?? ''}`;
}

/**
 * Load both Pack 5 faces explicitly, then report which are usable.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<FontsSnapshot>}
 */
async function ensureFonts(page) {
  return page.evaluate(async () => {
    const sample = '회색도시';
    try { await document.fonts.load('38px "RoP5Yba"', sample); } catch { /* expected: reported below */ }
    try { await document.fonts.load('28px "RoP5NanumGothic"', sample); } catch { /* expected: reported below */ }
    try { await document.fonts.ready; } catch { /* expected: reported below */ }
    let yba = false;
    let nanum = false;
    try { yba = document.fonts.check('38px "RoP5Yba"', sample); } catch { /* expected: font check fallback */ yba = false; }
    try { nanum = document.fonts.check('28px "RoP5NanumGothic"', sample); } catch { /* expected: font check fallback */ nanum = false; }
    return { RoP5Yba: yba === true, RoP5NanumGothic: nanum === true };
  });
}

/**
 * Non-black pixel count over the live backing store (r+g+b > 0).
 * @param {import('playwright-core').Page} page
 * @returns {Promise<number | null>}
 */
async function countNonBlack(page) {
  return page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    const ctx2d = canvas ? canvas.getContext('2d') : null;
    if (!ctx2d || !canvas) return null;
    const shot = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
    let nonBlack = 0;
    for (let i = 0; i < shot.data.length; i += 4) {
      if (shot.data[i] + shot.data[i + 1] + shot.data[i + 2] > 0) nonBlack += 1;
    }
    return nonBlack;
  });
}

/* ---------------- real-mouse navigation ---------------------------------- */

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} label
 * @param {number} dx
 * @param {number} dy
 * @returns {Promise<void>}
 */
async function tapDesign(page, log, label, dx, dy) {
  const box = await page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    if (!canvas) throw new Error('no #game canvas');
    const r = canvas.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const clientX = box.x + (dx * box.width) / VIEW_W;
  const clientY = box.y + (dy * box.height) / VIEW_H;
  await page.mouse.click(clientX, clientY);
  log.push(
    `click ${label} design (${dx},${dy}) -> client (${clientX.toFixed(1)},${clientY.toFixed(1)})`,
  );
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string} label
 * @param {number} timeoutMs
 * @param {OraclePredicate} predicate
 * @returns {Promise<OracleSnapshot>}
 */
async function waitForOracle(page, label, timeoutMs, predicate) {
  const start = Date.now();
  let last = null;
  for (;;) {
    try {
      last = await oracle(page);
    } catch {
      /* expected: transient evaluation miss while page settles */
      last = null;
    }
    if (last && predicate(last)) return last;
    if (Date.now() - start > timeoutMs) {
      throw new UnreachableError(
        `${label} did not settle within ${timeoutMs}ms; last: ${summarize(last)}`,
      );
    }
    await page.waitForTimeout(250);
  }
}

/** Boot lands on the Logo, then Form 53 (big UI at 960 wide). A logo still
 *  showing is skipped with a real centre click, at most once per second.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function bootToTitle(page, log) {
  const start = Date.now();
  let lastLogoClick = 0;
  let last = null;
  for (;;) {
    try {
      last = await oracle(page);
    } catch {
      /* expected: transient evaluation miss during initial page load */
      last = null;
    }
    if (last && (last.form === '53' || last.form === '54') && last.state === 'title') {
      log.push(`boot settled: form=${last.form} state=title paint=${last.paint}`);
      return last;
    }
    if (last && last.state === 'refused') {
      throw new UnreachableError(
        `boot refused (rop5State=refused): ${last.refusal ?? 'no refusal text published'}`,
      );
    }
    if (last && last.state === 'logo' && Date.now() - lastLogoClick > 1000) {
      lastLogoClick = Date.now();
      await tapDesign(page, log, 'logo skip', 480, 320);
    }
    if (Date.now() - start > 60_000) {
      throw new UnreachableError(
        `boot did not settle to Form 53/54 within 60000ms; last: ${summarize(last)}`,
      );
    }
    await page.waitForTimeout(250);
  }
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToRouteMap(page, log) {
  const ready = await waitForOracle(
    page,
    'Form 53 pre-title',
    15_000,
    (o) => o.form === '53' || o.form === '54',
  );
  const centre = ready.form === '54' ? { x: 476, y: 372 } : { x: 463, y: 422 };
  await tapDesign(page, log, `Form ${ready.form} start button`, centre.x, centre.y);
  const routed = await waitForOracle(
    page,
    'RouteMap Form 43',
    20_000,
    (o) => o.form === '43' || o.stackScreens.includes('route'),
  );
  log.push(`route settled: form=${routed.form} stack=${routed.stackScreens.join('>')}`);
  await page.waitForTimeout(1600);
  log.push('route settle wait 1600ms (appear/timeline animation)');
  return routed;
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToIntro(page, log) {
  await tapDesign(page, log, 'RouteMap node 0', 480, 320);
  const intro = await waitForOracle(
    page,
    'Episode intro Form 44',
    20_000,
    (o) => o.form === '44',
  );
  log.push(`intro settled: form=${intro.form} state=${intro.state}`);
  return intro;
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToExtraMain(page, log) {
  await goToRouteMap(page, log);
  await tapDesign(page, log, 'RouteMap ExtraBtn', 65, 577);
  const settled = await waitForOracle(
    page,
    'Extra Form 48',
    20_000,
    (o) => o.stackScreens.includes('extra'),
  );
  log.push(`extra settled: stack=${settled.stackScreens.join('>')} extraForm=${settled.extraFormId}`);
  await page.waitForTimeout(1500);
  log.push('extra settle wait 1500ms');
  return settled;
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToCollectionMain(page, log) {
  await goToRouteMap(page, log);
  await tapDesign(page, log, 'RouteMap CollectionBtn', 66, 474);
  const settled = await waitForOracle(
    page,
    'Collection Form 55',
    20_000,
    (o) => o.stackScreens.includes('collection'),
  );
  log.push(`collection settled: stack=${settled.stackScreens.join('>')} collForm=${settled.collectionFormId}`);
  await page.waitForTimeout(2000);
  log.push('collection settle wait 2000ms');
  return settled;
}

/** Continue a saved checkpoint via Intro Form 44 RightBottomBtn1 into live
 *  SLM field play, then open GameMenu Form 4 via the HUD MenuBut click.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToGameMenuFromContinue(page, log) {
  await goToRouteMap(page, log);
  await goToIntro(page, log);
  await page.waitForTimeout(800);
  log.push('intro settle wait 800ms before Continue');
  await tapDesign(page, log, 'Intro Form 44 Continue', 790, 585);
  const live = await waitForOracle(
    page,
    'Continue live in-game field with active HUD',
    30_000,
    (o) => o.state === 'play' && o.playPhase === 'done' && o.hudLive,
  );
  log.push(`continue live: state=${live.state} phase=${live.playPhase} block=${live.playBlock}`);
  // The entry overlay can still consume input after the script has stopped.
  log.push('HUD input ready after map entry');
  await tapDesign(page, log, 'HUD MenuBut', 910, 50);
  const settled = await waitForOracle(
    page,
    'GameMenu Form 4 via HUD MenuBut',
    20_000,
    (o) => o.stackScreens.includes('gameMenu'),
  );
  log.push(`gamemenu settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
  await page.waitForTimeout(1500);
  log.push('gamemenu settle wait 1500ms (appear animation)');
  return settled;
}

/** @typedef {(page: import('playwright-core').Page, log: string[], boot: OracleSnapshot) => Promise<void>} ScreenNavigator */

/** @type {Readonly<Record<string, ScreenNavigator>>} */
const SCREEN_NAVIGATORS = Object.freeze({
  async title_b_idle(page, log, boot) {
    log.push(`title settled at boot: form=${boot.form}`);
    await page.waitForTimeout(1200);
    log.push('title settle wait 1200ms');
  },
  async routemap_hub_rest(page, log) {
    await goToRouteMap(page, log);
  },
  async episode_intro_startup(page, log) {
    await goToRouteMap(page, log);
    await goToIntro(page, log);
    await page.waitForTimeout(1500);
    log.push('intro startup settle wait 1500ms');
  },
  async extra_main_48(page, log) {
    await goToExtraMain(page, log);
  },
  async extra_ending_49(page, log) {
    await goToExtraMain(page, log);
    await tapDesign(page, log, 'Extra Form 48 EndingBtn', 277, 295);
    const settled = await waitForOracle(
      page,
      'Extra Ending Form 49',
      20_000,
      (o) => o.extraFormId === 49,
    );
    log.push(`extra ending settled: extraForm=${settled.extraFormId}`);
    await page.waitForTimeout(1500);
    log.push('extra ending settle wait 1500ms');
  },
  async collection_main_55(page, log) {
    await goToCollectionMain(page, log);
  },
  async collection_theater_57(page, log) {
    await goToCollectionMain(page, log);
    await tapDesign(page, log, 'Collection Form 58 CaseFileBtn', 75, 398);
    const settled = await waitForOracle(
      page,
      'Collection Theater Form 57',
      20_000,
      (o) => o.collectionFormId === 57 || o.collectionTab === 'case',
    );
    log.push(`collection theater settled: collForm=${settled.collectionFormId} tab=${settled.collectionTab}`);
    await page.waitForTimeout(1500);
    log.push('collection theater settle wait 1500ms');
  },
  async ingame_gamemenu_04(page, log) {
    await goToGameMenuFromContinue(page, log);
  },
  async ingame_options_default(page, log) {
    await goToGameMenuFromContinue(page, log);
    await tapDesign(page, log, 'GameMenu SystemBut', 901, 248);
    const menuSettled = await waitForOracle(
      page,
      'SystemMenu via GameMenu SystemBut',
      20_000,
      (o) => o.stackScreens.includes('menu'),
    );
    log.push(`system menu settled: stack=${menuSettled.stackScreens.join('>')} forms=${menuSettled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('system menu settle wait 1500ms (appear animation)');
    await tapDesign(page, log, 'SystemMenu OptionBtn', 293, 334);
    const settled = await waitForOracle(
      page,
      'In-game Options screen',
      20_000,
      (o) => o.stackScreens.includes('options'),
    );
    log.push(`options settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('options settle wait 1500ms (appear animation)');
  },
});

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} screenId
 * @param {OracleSnapshot} boot
 * @returns {Promise<void>}
 */
async function navigateToScreen(page, log, screenId, boot) {
  const nav = SCREEN_NAVIGATORS[screenId];
  if (!nav) throw new UnreachableError(`no navigation defined for screen ${screenId}`);
  await nav(page, log, boot);
}

/* ---------------- reference rasterizer + comparator ---------------------- */

/**
 * @param {unknown} text
 * @returns {any}
 */
function parseLastJsonLine(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length === 0) throw new Error('reference tool printed no JSON');
  return JSON.parse(lines[lines.length - 1]);
}

/**
 * @param {string[]} args
 * @returns {Promise<any>}
 */
async function runRasterizer(args) {
  const runner = join(ROOT, 'scripts', 'run-python.mjs');
  const script = join(ROOT, 'tools', 'diff-harness', 'pack5_ref_raster.py');
  try {
    const { stdout } = await execFileAsync(process.execPath, [runner, script, ...args], {
      cwd: ROOT,
      timeout: 300_000,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    return parseLastJsonLine(stdout);
  } catch (error) {
    const err = /** @type {any} */ (error);
    const detail = [err?.stdout, err?.stderr, errorMessageOf(error)]
      .filter(Boolean)
      .join('\n')
      .trim();
    throw new Error(sanitize(detail || 'reference rasterizer invocation failed'), { cause: error });
  }
}

/**
 * @param {string} absPath
 * @returns {Promise<{ width: number, height: number }>}
 */
async function pngDimensions(absPath) {
  const buf = await readFile(absPath);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`not a PNG file: ${toRepoRelative(absPath)}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/* ---------------- per-screen capture ------------------------------------- */

/**
 * @param {ParityScreen} screen
 * @returns {ScreenResult}
 */
function emptyScreenResult(screen) {
  return {
    id: screen.id,
    goldenFixture: screen.goldenFixture,
    frameIndex: Number.isInteger(screen.frameIndex) ? /** @type {number} */ (screen.frameIndex) : null,
    saveFixtures: [...(screen.saveFixtures ?? [])],
    note: screen.note ?? null,
    status: 'error',
    nonBlackPixels: null,
    refNonBlackPixels: null,
    ssim: null,
    rmse: null,
    mismatchPct: null,
    diffBbox: null,
    webPng: null,
    refPng: null,
    diffPng: null,
    navigationLog: [],
    fontsLoaded: { RoP5Yba: null, RoP5NanumGothic: null },
    error: null,
  };
}

/**
 * Seed sanctioned storage-port save fixtures into `localStorage` before `page.goto`.
 * @param {import('playwright-core').BrowserContext} context
 * @param {readonly string[]} fixtureNames
 * @param {string[]} log
 * @returns {Promise<void>}
 */
async function seedSaveFixtures(context, fixtureNames, log) {
  if (fixtureNames.length === 0) return;
  /** @type {Record<string, string>} */
  const merged = {};
  for (const name of fixtureNames) {
    Object.assign(merged, readRoP5SaveFixture(name));
  }
  const keys = Object.keys(merged).sort();
  await context.addInitScript((entries) => {
    if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') return;
    for (const [k, v] of Object.entries(entries)) {
      window.localStorage.setItem(k, v);
    }
  }, merged);
  log.push(`seeded localStorage fixtures=[${fixtureNames.join(',')}] keys=[${keys.join(',')}]`);
}

/**
 * @param {import('playwright-core').Page} page
 * @param {PageDiagnostics} diag
 * @returns {void}
 */
function attachPageDiagnostics(page, diag) {
  page.on('response', (response) => {
    if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
      diag.httpErrors.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('requestfailed', (request) => {
    diag.requestFailures.push(
      `${request.resourceType()} ${request.url()} ${request.failure()?.errorText ?? ''}`.trim(),
    );
  });
  page.on('pageerror', (error) => {
    diag.pageErrors.push(String(error).slice(0, 300));
  });
}

/**
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {ParityScreen} screen
 * @param {ScreenResult} result
 * @param {string[]} log
 * @returns {Promise<OpenedPage>}
 */
async function openScreenPage(browser, baseUrl, screen, result, log) {
  /** @type {import('playwright-core').BrowserContext | null} */
  let context = null;
  try {
    context = await browser.newContext({
      viewport: { width: VIEW_W, height: VIEW_H },
      deviceScaleFactor: 1,
    });
    await seedSaveFixtures(context, screen.saveFixtures ?? [], log);
    const page = await context.newPage();
    /** @type {PageDiagnostics} */
    const diag = { httpErrors: [], requestFailures: [], pageErrors: [] };
    attachPageDiagnostics(page, diag);
    await page.goto(`${baseUrl}/?game=5`, { waitUntil: 'domcontentloaded' });
    log.push(`goto /?game=5 (viewport ${VIEW_W}x${VIEW_H}, DPR 1)`);
    const boot = await bootToTitle(page, log);
    result.fontsLoaded = await ensureFonts(page);
    log.push(
      `fonts: RoP5Yba=${result.fontsLoaded.RoP5Yba} RoP5NanumGothic=${result.fontsLoaded.RoP5NanumGothic}`,
    );
    await page.waitForTimeout(300);
    return { context, page, diag, boot };
  } catch (error) {
    if (context) {
      try {
        await context.close();
      } catch {
        /* expected: context teardown is best-effort; browser close is bounded */
      }
    }
    throw error;
  }
}

/**
 * @param {import('playwright-core').Page} page
 * @param {ParityScreen} screen
 * @param {string} outDirAbs
 * @param {ScreenResult} result
 * @param {string[]} log
 * @returns {Promise<string>}
 */
async function captureCanvasPng(page, screen, outDirAbs, result, log) {
  const before = await oracle(page);
  log.push(`pre-capture: ${summarize(before)}`);
  if (
    !before.rect
    || Math.round(before.rect.width) !== VIEW_W
    || Math.round(before.rect.height) !== VIEW_H
    || before.clientW !== VIEW_W
    || before.clientH !== VIEW_H
  ) {
    throw new Error(
      `canvas box is not ${VIEW_W}x${VIEW_H}: rect=${JSON.stringify(before.rect)} `
      + `client=${before.clientW}x${before.clientH} backing=${before.canvasW}x${before.canvasH}`,
    );
  }
  result.nonBlackPixels = await countNonBlack(page);
  const webAbs = join(outDirAbs, `${screen.id}.web.png`);
  await page.locator('#game').screenshot({ path: webAbs });
  result.webPng = toRepoRelative(webAbs);
  const dims = await pngDimensions(webAbs);
  log.push(
    `captured canvas screenshot ${dims.width}x${dims.height} nonBlackPixels=${result.nonBlackPixels}`,
  );
  if (dims.width !== VIEW_W || dims.height !== VIEW_H) {
    throw new Error(`captured PNG is ${dims.width}x${dims.height}, want ${VIEW_W}x${VIEW_H}`);
  }
  return webAbs;
}

/**
 * @param {ScreenResult} result
 * @param {PageDiagnostics} diag
 * @returns {string[]}
 */
function assetNotesOf(result, diag) {
  const notes = [];
  if (diag.httpErrors.length > 0) notes.push(`http errors: ${diag.httpErrors.slice(0, 4).join('; ')}`);
  if (diag.pageErrors.length > 0) notes.push(`page errors: ${diag.pageErrors.slice(0, 4).join('; ')}`);
  const fontFailures = diag.requestFailures.filter((f) => f.startsWith('font'));
  if (fontFailures.length > 0) notes.push(`font request failures: ${fontFailures.slice(0, 4).join('; ')}`);
  if (!result.fontsLoaded.RoP5Yba || !result.fontsLoaded.RoP5NanumGothic) {
    notes.push(`fonts not loaded: ${JSON.stringify(result.fontsLoaded)}`);
  }
  return notes;
}

/**
 * @param {ParityScreen} screen
 * @param {string} webAbs
 * @param {string} outDirAbs
 * @param {ScreenResult} result
 * @param {string[]} assetNotes
 * @returns {Promise<void>}
 */
async function compareAgainstGolden(screen, webAbs, outDirAbs, result, assetNotes) {
  const log = result.navigationLog;
  const goldenAbs = join(ROOT, screen.goldenFixture);
  let goldenExists = false;
  try {
    goldenExists = (await stat(goldenAbs)).isFile();
  } catch {
    /* expected: missing golden fixture is reported as no_golden */
    goldenExists = false;
  }
  if (!goldenExists) {
    result.status = 'no_golden';
    result.error = `no golden fixture at ${screen.goldenFixture}`;
    if (assetNotes.length > 0) result.error += `; ${assetNotes.join('; ')}`;
    return;
  }

  const refWorkDir = join(outDirAbs, 'ref-tmp', screen.id);
  await mkdir(refWorkDir, { recursive: true });
  const rasterArgs = ['--trace', goldenAbs, '--out-dir', refWorkDir];
  if (Number.isInteger(screen.frameIndex)) {
    rasterArgs.push('--frame-index', String(screen.frameIndex));
  }
  const manifest = await runRasterizer(rasterArgs);
  if (!Array.isArray(manifest) || manifest.length === 0) {
    throw new Error(`reference rasterizer produced no frames for ${screen.goldenFixture}`);
  }
  const frame0 = manifest[0];
  const refAbs = join(outDirAbs, `${screen.id}.ref.png`);
  await copyFile(join(refWorkDir, frame0.path), refAbs);
  result.refPng = toRepoRelative(refAbs);
  result.refNonBlackPixels = Number.isInteger(frame0.nonBlackPixels) ? frame0.nonBlackPixels : null;
  log.push(
    `reference frame ${frame0.frame} tick=${frame0.tick} ${frame0.width}x${frame0.height} `
    + `nonBlackPixels=${frame0.nonBlackPixels} opsRendered=${frame0.opsRendered} opsSkipped=${frame0.opsSkipped}`,
  );

  const diffAbs = join(outDirAbs, `${screen.id}.diff.png`);
  const compared = await runRasterizer(['--compare', refAbs, webAbs, '--diff-out', diffAbs]);
  result.diffPng = toRepoRelative(diffAbs);
  result.ssim = typeof compared.ssim === 'number' ? compared.ssim : null;
  result.rmse = typeof compared.rmse === 'number' ? compared.rmse : null;
  result.mismatchPct = typeof compared.mismatchPct === 'number' ? compared.mismatchPct : null;
  result.diffBbox = Array.isArray(compared.diffBbox) ? compared.diffBbox : null;

  if (result.nonBlackPixels === 0) {
    result.status = 'error';
    result.error = 'black capture: nonBlackPixels=0';
  } else {
    result.status = 'ok';
  }
  if (assetNotes.length > 0) {
    result.status = result.status === 'ok' ? 'error' : result.status;
    const note = assetNotes.join('; ');
    result.error = result.error ? `${result.error}; ${note}` : note;
  }
}

/**
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {ParityScreen} screen
 * @param {string} outDirAbs
 * @returns {Promise<ScreenResult>}
 */
async function captureScreen(browser, baseUrl, screen, outDirAbs) {
  const result = emptyScreenResult(screen);
  const log = result.navigationLog;
  /** @type {import('playwright-core').BrowserContext | null} */
  let context = null;
  try {
    const opened = await openScreenPage(browser, baseUrl, screen, result, log);
    context = opened.context;
    await navigateToScreen(opened.page, log, screen.id, opened.boot);
    const webAbs = await captureCanvasPng(opened.page, screen, outDirAbs, result, log);
    const notes = assetNotesOf(result, opened.diag);
    await compareAgainstGolden(screen, webAbs, outDirAbs, result, notes);
    return result;
  } catch (error) {
    result.status = error instanceof UnreachableError ? 'unreachable' : 'error';
    result.error = sanitize(errorMessageOf(error));
    log.push(`failed: ${result.error}`);
    return result;
  } finally {
    if (context) {
      try {
        await context.close();
      } catch {
        /* expected: context teardown is best-effort; browser close is bounded */
      }
    }
  }
}

/* ---------------- report -------------------------------------------------- */

/**
 * @param {unknown} value
 * @param {number} digits
 * @returns {string}
 */
function formatFixed(value, digits) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '-';
}

/**
 * @param {ScreenResult[]} screens
 * @returns {void}
 */
function printSummaryTable(screens) {
  console.log('id | status | webNonBlack | ssim | rmse | mismatchPct');
  for (const s of screens) {
    console.log([
      s.id,
      s.status,
      s.nonBlackPixels ?? '-',
      formatFixed(s.ssim, 4),
      formatFixed(s.rmse, 2),
      formatFixed(s.mismatchPct, 2),
    ].join(' | '));
  }
}

/**
 * @param {ScreenResult[]} ordered
 * @param {ParityOptions} opts
 * @returns {Record<string, any>}
 */
function buildReport(ordered, opts) {
  const comparedScreens = ordered.filter((s) => typeof s.ssim === 'number');
  const passed = comparedScreens.filter(
    (s) => /** @type {number} */ (s.ssim) >= opts.minSsim && (s.nonBlackPixels ?? 0) > 0,
  );
  const belowThreshold = comparedScreens.filter(
    (s) => /** @type {number} */ (s.ssim) < opts.minSsim || (s.nonBlackPixels ?? 0) === 0,
  );
  const meanSsim = comparedScreens.length > 0
    ? comparedScreens.reduce((sum, s) => sum + /** @type {number} */ (s.ssim), 0) / comparedScreens.length
    : null;
  const fontsOf = (/** @type {'RoP5Yba' | 'RoP5NanumGothic'} */ family) => {
    const seen = ordered
      .map((s) => s.fontsLoaded?.[family])
      .filter((v) => v !== null && v !== undefined);
    if (seen.length === 0) return null;
    return seen.every(Boolean);
  };
  return {
    format: 'rop5-visual-parity-v1',
    mode: opts.mode,
    minSsim: opts.minSsim,
    viewport: [VIEW_W, VIEW_H],
    deviceScaleFactor: 1,
    generatedAt: new Date().toISOString(),
    fontsLoaded: {
      RoP5Yba: fontsOf('RoP5Yba'),
      RoP5NanumGothic: fontsOf('RoP5NanumGothic'),
    },
    summary: {
      total: ordered.length,
      captured: ordered.filter((s) => s.webPng !== null).length,
      unreachable: ordered.filter((s) => s.status === 'unreachable').length,
      compared: comparedScreens.length,
      passed: passed.length,
      belowThreshold: belowThreshold.length,
      meanSsim,
    },
    screens: ordered,
  };
}

/**
 * @param {ScreenResult[]} ordered
 * @param {number} minSsim
 * @returns {boolean}
 */
function strictShouldFail(ordered, minSsim) {
  return ordered.some(
    (s) => s.status !== 'ok'
      || (s.nonBlackPixels ?? 0) === 0
      || typeof s.ssim !== 'number'
      || s.ssim < minSsim,
  );
}

/**
 * @param {string} outDirAbs
 * @param {Record<string, any>} report
 * @returns {Promise<boolean>}
 */
async function writeReportFile(outDirAbs, report) {
  try {
    await mkdir(dirname(join(outDirAbs, 'report.json')), { recursive: true });
    await writeFile(
      join(outDirAbs, 'report.json'),
      `${JSON.stringify(report, null, 2)}\n`,
      'utf8',
    );
    return true;
  } catch (error) {
    console.error(`rop5-visual-parity: could not write report: ${sanitize(errorMessageOf(error))}`);
    return false;
  }
}

/**
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {readonly ParityScreen[]} selected
 * @param {string} outDirAbs
 * @param {ScreenResult[]} results
 * @returns {Promise<void>}
 */
async function captureSelected(browser, baseUrl, selected, outDirAbs, results) {
  for (const screen of selected) {
    process.stderr.write(`[rop5-visual-parity] ${screen.id} ...\n`);
    const result = await captureScreen(browser, baseUrl, screen, outDirAbs);
    results.push(result);
    process.stderr.write(
      `[rop5-visual-parity] ${screen.id}: ${result.status} ssim=${formatFixed(result.ssim, 4)}\n`,
    );
  }
}

/** @returns {Promise<void>} */
async function main() {
  /** @type {ParityOptions} */
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(sanitize(error.message));
      console.error(usageText());
      process.exit(2);
    }
    throw error;
  }
  const selected = SCREENS.filter((s) => !opts.only || opts.only.has(s.id));
  const outDirAbs = resolve(ROOT, opts.outDir);
  await mkdir(outDirAbs, { recursive: true });

  /** @type {ScreenResult[]} */
  const results = [];
  let server = null;
  let browser = null;
  let fatal = null;
  try {
    server = await createStaticServer();
    const baseUrl = await listenLocalhost(server);
    const chromePath = await findChrome();
    if (!chromePath) {
      throw new Error(
        'no Chrome/Edge executable found; install Google Chrome or set '
        + 'QA_HEADLESS_CHROME_PATH to a Chromium executable',
      );
    }
    browser = await launchBrowserBounded(
      () => chromium.launch({ executablePath: chromePath, headless: true }),
      60_000,
      'browser launch exceeded 60000ms',
    );
    await captureSelected(browser, baseUrl, selected, outDirAbs, results);
  } catch (error) {
    fatal = error;
  } finally {
    if (browser) await closeBrowserBounded(browser, 20_000).catch(() => {});
    if (server) await closeServerBounded(server, 5_000).catch(() => {});
  }

  if (fatal) {
    const message = sanitize(errorMessageOf(fatal));
    console.error(`rop5-visual-parity: harness failed: ${message}`);
    for (const screen of selected) {
      if (!results.some((r) => r.id === screen.id)) {
        const failed = emptyScreenResult(screen);
        failed.status = 'error';
        failed.error = message;
        failed.navigationLog.push(`harness failed before capture: ${message}`);
        results.push(failed);
      }
    }
  }
  /** @type {ScreenResult[]} */
  const ordered = [];
  for (const screen of selected) {
    const found = results.find((r) => r.id === screen.id);
    if (found) ordered.push(found);
  }

  const report = buildReport(ordered, opts);
  const reportWritten = await writeReportFile(outDirAbs, report);

  printSummaryTable(ordered);
  console.log(
    `summary: total=${report.summary.total} captured=${report.summary.captured} `
    + `unreachable=${report.summary.unreachable} compared=${report.summary.compared} `
    + `passed=${report.summary.passed} belowThreshold=${report.summary.belowThreshold} `
    + `meanSsim=${formatFixed(report.summary.meanSsim, 4)} minSsim=${opts.minSsim} mode=${opts.mode}`,
  );
  console.log(
    `fontsLoaded: RoP5Yba=${report.fontsLoaded.RoP5Yba} `
    + `RoP5NanumGothic=${report.fontsLoaded.RoP5NanumGothic}`,
  );
  console.log(`report: ${toRepoRelative(join(outDirAbs, 'report.json'))}`);

  if (fatal || !reportWritten) {
    setExitCode(1);
    return;
  }
  if (opts.mode === 'strict' && strictShouldFail(ordered, opts.minSsim)) {
    setExitCode(1);
  }
}

export { SCREENS, findChrome, bootToTitle, navigateToScreen, seedSaveFixtures, attachPageDiagnostics };

const isMainModule = typeof process.argv[1] === 'string' && process.argv[1] !== ''
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMainModule) {
  main().catch((error) => {
    console.error(`rop5-visual-parity: harness crashed: ${sanitize(errorMessageOf(error))}`);
    setExitCode(1);
  });
}
