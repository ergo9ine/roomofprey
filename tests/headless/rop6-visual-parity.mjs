// @ts-check
/// <reference path="../../types/ambient.d.ts" />
/** Standalone real-Chromium visual parity gate for Pack 6 screens.
 *
 * Renders the real web runtime at a strict 1280x768 / DPR-1 viewport and
 * reaches every captured screen with genuine mouse clicks only (computed
 * from the live canvas bounding box). No host navigation verbs are called
 * and no game state is mutated from the harness: page-side reads are
 * limited to canvas dataset fields, the canvas bounding box, font loading
 * checks and a non-black pixel count.
 *
 * Each web capture is compared (SSIM / RMSE / mismatchPct) against the
 * deterministic offline reference rasterizer rendered from the checked-in
 * native golden fixture for that screen, and a structured report plus
 * per-screen web/ref/diff PNGs are written under the output directory.
 *
 * The default strict screen set covers all genuine apples-to-apples
 * full-screen opaque menus plus the exact authored modal frame of Postbox:
 *  - screenrate_default (Form 31, full 1280x768)
 *  - theater_story_default (Form 43, full 1280x768)
 *  - theater_scene_default (Form 44, full 1280x768)
 *  - theater_storage_default (Form 45, full 1280x768)
 *  - theater_board_default (Form 46, full 1280x768)
 *  - postbox_default (Form 27, exact m_sgFormSkin [121,119,1018,516] from
 *    1_26.bin and postbox_default.json op 1, excluding only the dimmed
 *    MainMenu backdrop behind the standalone modal veil)
 *
 * Additional diagnostic screens (live-vs-offline banner/slot differences,
 * unsettled native form-probe captures, or Form-36 tutorial overlays) are
 * available via --all-screens or --only <id>.
 *
 * Click targets are design coordinates (0..1280 x 0..768) verified against
 * shipped form blobs, tests/headless/rop6-cases.mjs and
 * tests/headless/rop6-hub-cases.mjs:
 *  - title surface centre (640,384)
 *  - ScreenRate Type 1 (870,501), then Decision (651,711)
 *  - hub EpisodeSelect (246,340), Option (58,58), Shop (246,571)
 *  - hub PostBox (106,732), PointBuy cash shop (857,732)
 *  - hub unlocked Summary (792,591), Collection (1167,591)
 *  - Shop Slot 5 Character (767,391), Slot 6 Mist Theater (965,391),
 *    LinkBtn (1151,578)
 *  - Mist Theater bottom-bar tabs read from live rop6TheaterHits
 *  - episode New Game entry twin (641,361)
 *
 * Usage:
 *   node tests/headless/rop6-visual-parity.mjs [--report-only|--strict]
 *     [--min-ssim 0.92] [--out-dir .analysis/rop6-visual-parity/latest]
 *     [--all-screens] [--only screenrate_default,theater_story_default]
 */

import * as childProcess from 'node:child_process';
import * as fsPromises from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// The repo ambient node types omit these members; bind them through any.
const { execFile } = /** @type {any} */ (childProcess);
const { copyFile, mkdir, readFile, realpath, stat, writeFile } = /** @type {any} */ (fsPromises);

import { chromium } from 'playwright-core';
import { sendStaticFile } from '../../scripts/lib/http-static.mjs';
import {
  closeBrowserBounded,
  closeServerBounded,
  launchBrowserBounded,
  trackServerSockets,
} from '../../scripts/lib/node-resources.mjs';

/**
 * @typedef {object} ParityScreen
 * @property {string} id
 * @property {string} goldenFixture
 * @property {readonly [number, number, number, number]} [compareRegion]
 * @property {boolean} [diagnostic]
 * @property {string} [note]
 */

/**
 * @typedef {object} ParityOptions
 * @property {string} mode
 * @property {number} minSsim
 * @property {string} outDir
 * @property {Set<string> | null} only
 * @property {boolean} allScreens
 */

/**
 * @typedef {object} ParseState
 * @property {boolean} strict
 * @property {ParityOptions} opts
 */

/**
 * @typedef {(state: ParseState, nextValue: () => string) => void} FlagHandler
 */

/**
 * @typedef {object} OracleSnapshot
 * @property {string | null} pack
 * @property {string | null} state
 * @property {string | null} paint
 * @property {string | null} paintLive
 * @property {string | null} refusal
 * @property {string | null} screenRate
 * @property {string | null} mainmenu
 * @property {string | null} mainmenuPaint
 * @property {string | null} mainmenuScreen
 * @property {string | null} mainmenuHit
 * @property {string | null} episodeReady
 * @property {string | null} episodePaint
 * @property {string | null} shopPaint
 * @property {string | null} shopTap
 * @property {string | null} theater
 * @property {string | null} theaterHits
 * @property {string | null} save
 * @property {string | null} block
 * @property {string | null} fieldPaint
 * @property {string | null} hud
 * @property {string | null} waits
 * @property {string | null} text
 * @property {string | null} tick
 * @property {number | null} canvasW
 * @property {number | null} canvasH
 * @property {number | null} clientW
 * @property {number | null} clientH
 * @property {{ x: number, y: number, width: number, height: number } | null} rect
 */

/** @typedef {(o: OracleSnapshot) => boolean} OraclePredicate */

/**
 * @typedef {object} FontsSnapshot
 * @property {boolean} RoP6NanumGothic
 * @property {boolean} slot0
 * @property {boolean} slot1
 */

/**
 * @typedef {object} ScreenFonts
 * @property {boolean | null} RoP6NanumGothic
 * @property {boolean | null} slot0
 * @property {boolean | null} slot1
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
 * @property {number[] | null} compareRegion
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

/**
 * @typedef {object} ReportSummary
 * @property {number} total
 * @property {number} captured
 * @property {number} unreachable
 * @property {number} compared
 * @property {number} passed
 * @property {number} belowThreshold
 * @property {number | null} meanSsim
 */

/**
 * @typedef {object} ParityReport
 * @property {string} format
 * @property {string} mode
 * @property {number} minSsim
 * @property {number[]} viewport
 * @property {number} deviceScaleFactor
 * @property {string} generatedAt
 * @property {{ RoP6NanumGothic: boolean | null }} fontsLoaded
 * @property {ReportSummary} summary
 * @property {ScreenResult[]} screens
 */

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const VIEW_W = 1280;
const VIEW_H = 768;
const DEFAULT_OUT_DIR = '.analysis/rop6-visual-parity/latest';
const DEFAULT_MIN_SSIM = 0.92;
const FIXTURE_DIR = 'tests/fixtures/rop6-parity-ui';

// Promise form of execFile (stdout/stderr ride the rejection, as the
// promisified child's do), without the util helper the ambient types omit.
/**
 * @param {string} file
 * @param {string[]} args
 * @param {any} options
 * @returns {Promise<{ stdout: string, stderr: string }>}
 */
function execFileAsync(file, args, options) {
  return new Promise((resolvePromise, rejectPromise) => {
    execFile(file, args, options, (error, stdout, stderr) => {
      if (error) {
        const failure = /** @type {any} */ (error);
        failure.stdout = stdout;
        failure.stderr = stderr;
        rejectPromise(failure);
        return;
      }
      resolvePromise({ stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

class UnreachableError extends Error {}
class UsageError extends Error {}

// Exact authored m_sgFormSkin rect of Form 27 (PostboxMenu):
// public/assets6/blobs/gameui.png/1_26.bin authors m_sgFormSkin at
// (-519,-265,1018,516) anchored to the 1280x768 centre (640,384) ->
// (121,119,1018,516), matching postbox_default.json op 1 verbatim
// (setNo 244, dataIdx 0, x 121, y 119, w 1018, h 516). Comparing this
// authored modal frame grades the complete Postbox popup while excluding
// only the unrelated dimmed MainMenu backdrop behind the 184/255 veil.
/** @type {readonly [number, number, number, number]} */
const POSTBOX_FORM_SKIN_REGION = Object.freeze([121, 119, 1018, 516]);

/** @type {readonly ParityScreen[]} */
const STRICT_SCREENS = Object.freeze([
  Object.freeze({
    id: 'screenrate_default',
    goldenFixture: `${FIXTURE_DIR}/screenrate_default.json`,
  }),
  Object.freeze({
    id: 'theater_story_default',
    goldenFixture: `${FIXTURE_DIR}/theater_story_default.json`,
  }),
  Object.freeze({
    id: 'theater_scene_default',
    goldenFixture: `${FIXTURE_DIR}/theater_scene_default.json`,
  }),
  Object.freeze({
    id: 'theater_storage_default',
    goldenFixture: `${FIXTURE_DIR}/theater_storage_default.json`,
  }),
  Object.freeze({
    id: 'theater_board_default',
    goldenFixture: `${FIXTURE_DIR}/theater_board_default.json`,
  }),
  Object.freeze({
    id: 'postbox_default',
    goldenFixture: `${FIXTURE_DIR}/postbox_default.json`,
    compareRegion: POSTBOX_FORM_SKIN_REGION,
    note: 'Form 27 modal compared on exact 1_26.bin m_sgFormSkin [121,119,1018,516] (excludes dimmed MainMenu backdrop behind modal veil)',
  }),
]);

/** @type {readonly ParityScreen[]} */
const DIAGNOSTIC_SCREENS = Object.freeze([
  Object.freeze({
    id: 'title_idle',
    goldenFixture: `${FIXTURE_DIR}/title_idle.json`,
    diagnostic: true,
    note: 'Diagnostic: standalone golden overlays black #000000 while live runtime renders animated title backdrop',
  }),
  Object.freeze({
    id: 'mainmenu_rest',
    goldenFixture: `${FIXTURE_DIR}/mainmenu_rest.json`,
    diagnostic: true,
    note: 'Diagnostic: golden freezes Form 36 set 479 tutorial + offline gray banners vs live staged banners',
  }),
  Object.freeze({
    id: 'episode_menu_default',
    goldenFixture: `${FIXTURE_DIR}/episode_menu_default.json`,
    diagnostic: true,
    note: 'Diagnostic: bare ShowForm golden has refNonBlack=0 (no __Init selection)',
  }),
  Object.freeze({
    id: 'options_default',
    goldenFixture: `${FIXTURE_DIR}/options_default.json`,
    diagnostic: true,
    note: 'Diagnostic: standalone golden captured mid-fade at alpha=26',
  }),
  Object.freeze({
    id: 'shop_default',
    goldenFixture: `${FIXTURE_DIR}/shop_default.json`,
    diagnostic: true,
    note: 'Diagnostic: offline golden shows 2 slots + gray banner vs live 8 slots + staged banner',
  }),
  Object.freeze({
    id: 'cashshop_default',
    goldenFixture: `${FIXTURE_DIR}/cashshop_default.json`,
    diagnostic: true,
    note: 'Diagnostic: offline golden shows Form 36 set 562 + 0 cards vs live 5 IAP cards',
  }),
  Object.freeze({
    id: 'costume_character_default',
    goldenFixture: `${FIXTURE_DIR}/costume_character_default.json`,
    diagnostic: true,
    note: 'Diagnostic: live rop6HubOpenCharacter omits mode:0/charSwitch/profileSwitch + bleeds hub backdrop',
  }),
  Object.freeze({
    id: 'collection_main',
    goldenFixture: `${FIXTURE_DIR}/collection_main.json`,
    diagnostic: true,
    note: 'Diagnostic: golden includes Form 36 set 508 tutorial; live hub Collection omits Form 36 + bleeds hub backdrop',
  }),
  Object.freeze({
    id: 'summary_default',
    goldenFixture: `${FIXTURE_DIR}/summary_default.json`,
    diagnostic: true,
    note: 'Diagnostic: empty-pool golden vs unlocked Summary 0 required by hub summaryValid gate',
  }),
  Object.freeze({
    id: 'ingame_hud',
    goldenFixture: `${FIXTURE_DIR}/ingame_hud.json`,
    diagnostic: true,
    note: 'Diagnostic: standalone golden paints HUD + Form 36 set 481 over #000000 black vs live play field',
  }),
]);

/** @type {readonly ParityScreen[]} */
const SCREENS = Object.freeze([...STRICT_SCREENS, ...DIAGNOSTIC_SCREENS]);

const STRICT_SCREEN_IDS = STRICT_SCREENS.map((s) => s.id);
const DIAGNOSTIC_SCREEN_IDS = DIAGNOSTIC_SCREENS.map((s) => s.id);
const SCREEN_IDS = new Set(SCREENS.map((s) => s.id));

function usageText() {
  return [
    'rop6-visual-parity — real-Chromium Pack 6 visual parity gate (1280x768, DPR 1)',
    'Usage: node tests/headless/rop6-visual-parity.mjs [options]',
    '  --report-only        exit 0 even when SSIM < threshold (default)',
    '  --strict             exit 1 if any screen is black, failed,',
    '                       unreachable, or has ssim < --min-ssim',
    '  --min-ssim <float>   SSIM threshold, 0..1 (default 0.92)',
    `  --out-dir <dir>      output directory (default ${DEFAULT_OUT_DIR})`,
    '  --all-screens        include diagnostic screens alongside strict screens',
    '  --only <csv>         comma-separated screen id subset (strict or diagnostic)',
    '  --help               this text',
    `Strict screens (${STRICT_SCREEN_IDS.length}): ${STRICT_SCREEN_IDS.join(', ')}`,
    `Diagnostic screens (${DIAGNOSTIC_SCREEN_IDS.length}): ${DIAGNOSTIC_SCREEN_IDS.join(', ')}`,
  ].join('\n');
}

/**
 * @param {ParseState} state
 * @returns {void}
 */
function applyStrict(state) {
  state.strict = true;
}

/**
 * @param {ParseState} state
 * @param {() => string} nextValue
 * @returns {void}
 */
function applyReportOnly(state, nextValue) {
  // Explicit spelling of the default; --strict wins when both appear.
  void state;
  void nextValue;
}

/**
 * @param {ParseState} state
 * @param {() => string} nextValue
 * @returns {void}
 */
function applyMinSsim(state, nextValue) {
  const value = Number(nextValue());
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new UsageError('--min-ssim must be a number in 0..1');
  }
  state.opts.minSsim = value;
}

/**
 * @param {ParseState} state
 * @param {() => string} nextValue
 * @returns {void}
 */
function applyOutDir(state, nextValue) {
  state.opts.outDir = nextValue();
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
 * @param {ParseState} state
 * @param {() => string} nextValue
 * @returns {void}
 */
function applyOnly(state, nextValue) {
  state.opts.only = parseOnlyIds(nextValue());
}

/**
 * @param {ParseState} state
 * @returns {void}
 */
function applyAllScreens(state) {
  state.opts.allScreens = true;
}

/**
 * @param {string[]} argv
 * @returns {ParityOptions}
 */
function parseArgs(argv) {
  /** @type {ParseState} */
  const state = {
    strict: false,
    opts: {
      mode: 'report-only',
      minSsim: DEFAULT_MIN_SSIM,
      outDir: DEFAULT_OUT_DIR,
      only: null,
      allScreens: false,
    },
  };
  /** @type {Map<string, FlagHandler>} */
  const handlers = new Map([
    ['--strict', applyStrict],
    ['--report-only', applyReportOnly],
    ['--min-ssim', applyMinSsim],
    ['--out-dir', applyOutDir],
    ['--only', applyOnly],
    ['--all-screens', applyAllScreens],
  ]);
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
    if (arg === '--help' || arg === '-h') {
      console.log(usageText());
      process.exit(0);
    }
    const handler = handlers.get(arg);
    if (!handler) {
      throw new UsageError(`unknown argument: ${arg}`);
    }
    handler(state, nextValue);
  }
  if (state.strict) state.opts.mode = 'strict';
  return state.opts;
}

/**
 * Set the process exit code (absent from the repo ambient process type).
 * @param {number} code
 * @returns {void}
 */
function setExitCode(code) {
  const proc = /** @type {any} */ (process);
  proc.exitCode = code;
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function errorMessageOf(error) {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
}

/**
 * Strip absolute host paths from messages that reach stdout / report.json.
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

/* ---------------- static server (dist/, like the production entry) ------- */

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

/**
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {string} text
 * @returns {void}
 */
function sendPlain(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(text);
}

/**
 * @param {string} distDir
 * @param {string} urlPath
 * @returns {string}
 */
function mapDistUrl(distDir, urlPath) {
  if (urlPath === '/' || urlPath === '/index.html') return join(distDir, 'index.html');
  return join(distDir, urlPath.slice(1));
}

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} distDir
 * @param {string} urlPath
 * @returns {Promise<void>}
 */
async function serveDistFile(req, res, distDir, urlPath) {
  const local = mapDistUrl(distDir, urlPath);
  let real = '';
  try {
    real = await realpath(local);
  } catch {
    sendPlain(res, 404, 'Not found');
    return;
  }
  if (!(real === distDir || real.startsWith(distDir + sep))) {
    sendPlain(res, 400, 'Invalid path');
    return;
  }
  await sendStaticFile(req, res, real);
}

/**
 * @returns {Promise<import('node:http').Server>}
 */
async function createStaticServer() {
  const distDir = await realpath(join(ROOT, 'dist'));
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      await serveDistFile(req, res, distDir, urlPath);
    } catch {
      if (!res.headersSent) {
        sendPlain(res, 500, 'Resource unavailable');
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

/**
 * @returns {string[]}
 */
function chromeCandidates() {
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH
    || process.env.PLAYWRIGHT_CHROME_PATH
    || process.env.CHROME_PATH;
  return [
    ...(fromEnv ? [fromEnv] : []),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ];
}

/**
 * @returns {Promise<string | null>}
 */
async function findChrome() {
  for (const candidate of chromeCandidates()) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

/* ---------------- page observation (read-only) --------------------------- */

/**
 * Read-only snapshot: canvas dataset fields and the canvas box.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<OracleSnapshot>}
 */
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    const d = canvas?.dataset;
    const rect = canvas?.getBoundingClientRect();
    const pick = (/** @type {string | undefined} */ v) => (v === undefined ? null : v);
    return {
      pack: document.documentElement.getAttribute('data-pack'),
      state: pick(d?.rop6State),
      paint: pick(d?.rop6Paint),
      paintLive: pick(d?.rop6PaintLive),
      refusal: pick(d?.rop6Refusal),
      screenRate: pick(d?.rop6ScreenRate),
      mainmenu: pick(d?.rop6Mainmenu),
      mainmenuPaint: pick(d?.rop6MainmenuPaint),
      mainmenuScreen: pick(d?.rop6MainmenuScreen),
      mainmenuHit: pick(d?.rop6MainmenuHit),
      episodeReady: pick(d?.rop6EpisodeReady),
      episodePaint: pick(d?.rop6EpisodePaint),
      shopPaint: pick(d?.rop6ShopPaint),
      shopTap: pick(d?.rop6ShopTap),
      theater: pick(d?.rop6Theater),
      theaterHits: pick(d?.rop6TheaterHits),
      save: pick(d?.rop6Save),
      block: pick(d?.rop6Block),
      fieldPaint: pick(d?.rop6FieldPaint),
      hud: pick(d?.rop6Hud),
      waits: pick(d?.rop6Waits),
      text: pick(d?.rop6Text),
      tick: pick(d?.rop6Tick),
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      clientW: canvas ? canvas.clientWidth : null,
      clientH: canvas ? canvas.clientHeight : null,
      rect: rect
        ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
        : null,
    };
  });
}

/**
 * @param {OracleSnapshot | null} o
 * @returns {string}
 */
function summarize(o) {
  if (!o) return 'no oracle snapshot';
  const text = JSON.stringify(String(o.text ?? '').slice(0, 48));
  return `state=${o.state} paint=${o.paint} live=${o.paintLive} `
    + `screenRate=${o.screenRate} hub=${o.mainmenu} hubPaint=${o.mainmenuPaint} `
    + `screen=${o.mainmenuScreen} hit=${o.mainmenuHit} `
    + `episodeReady=${o.episodeReady} episodePaint=${o.episodePaint} `
    + `shopPaint=${o.shopPaint} theater=${o.theater} save=${o.save} `
    + `block=${o.block} fieldPaint=${o.fieldPaint} hud=${o.hud} waits=${o.waits} `
    + `text=${text} tick=${o.tick} refusal=${o.refusal ?? ''}`;
}

/**
 * Load the Pack 6 face explicitly at both slots, then report usability.
 * @param {import('playwright-core').Page} page
 * @returns {Promise<FontsSnapshot>}
 */
async function ensureFonts(page) {
  return page.evaluate(async () => {
    try { await document.fonts.load('38px "RoP6NanumGothic"', '회색도시'); } catch { /* reported below */ }
    try { await document.fonts.load('28px "RoP6NanumGothic"', '회색도시'); } catch { /* reported below */ }
    try { await document.fonts.ready; } catch { /* reported below */ }
    let slot0 = false;
    let slot1 = false;
    try { slot0 = document.fonts.check('38px "RoP6NanumGothic"', '회색도시'); } catch { slot0 = false; }
    try { slot1 = document.fonts.check('28px "RoP6NanumGothic"', '회색도시'); } catch { slot1 = false; }
    return { RoP6NanumGothic: slot0 && slot1, slot0, slot1 };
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
    const ctx2d = canvas
      ? /** @type {CanvasRenderingContext2D | null} */ (canvas.getContext('2d'))
      : null;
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

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isSettledTitlePaint(o) {
  return /^9\/\d+$/.test(o.paint ?? '') && /^5\/\d+$/.test(o.paintLive ?? '');
}

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isSettledTitle(o) {
  return o.state === 'title' && isSettledTitlePaint(o);
}

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isAnyPaintedTitle(o) {
  return o.state === 'title' && /^\d+\/\d+$/.test(o.paint ?? '');
}

/** Boot lands on the painted title. Prefer the settled paint window; after
 *  20s of still-animating live paint, any painted title is accepted so a
 *  slow logo cycle never stalls every screen. No clicks are fired here. */
async function bootToTitle(page, log) {
  const start = Date.now();
  let last = null;
  for (;;) {
    try {
      last = await oracle(page);
    } catch {
      last = null;
    }
    if (last && isSettledTitle(last)) {
      log.push(`boot settled: state=title paint=${last.paint} paintLive=${last.paintLive}`);
      return last;
    }
    if (last?.state === 'refused') {
      throw new UnreachableError(
        `boot refused (rop6State=refused): ${last.refusal ?? 'no refusal text published'}`,
      );
    }
    const elapsed = Date.now() - start;
    if (last && elapsed >= 20_000 && isAnyPaintedTitle(last)) {
      log.push(
        `boot fallback after ${elapsed}ms: painted title paint=${last.paint} `
        + `paintLive=${last.paintLive} (settled window not reached)`,
      );
      return last;
    }
    if (elapsed > 60_000) {
      throw new UnreachableError(
        `boot did not settle to a painted title within 60000ms; last: ${summarize(last)}`,
      );
    }
    await page.waitForTimeout(250);
  }
}

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isScreenRateShown(o) {
  return o.state === 'screenrate' && /^shown:31:/.test(o.screenRate ?? '');
}

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToScreenRateShown(page, log) {
  const shown = await waitForOracle(page, 'ScreenRate form 31', 20_000, isScreenRateShown);
  log.push(`screenrate settled: state=${shown.state} screenRate=${shown.screenRate}`);
  return shown;
}

/**
 * Title tap into the first-run ScreenRate screen (fresh contexts).
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<OracleSnapshot>}
 */
async function goToScreenRate(page, log) {
  await tapDesign(page, log, 'title centre', 640, 384);
  return goToScreenRateShown(page, log);
}

/**
 * ScreenRate Type 1, then Decision, by genuine clicks.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<void>}
 */
async function continueFromScreenRate(page, log) {
  await tapDesign(page, log, 'ScreenRate Type 1', 870, 501);
  await page.waitForTimeout(400);
  log.push('screenrate Type 1 select wait 400ms');
  await tapDesign(page, log, 'ScreenRate Decision', 651, 711);
}

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isPaintedMainMenu(o) {
  return o.state === 'mainmenu'
    && /^hub:\d+:/.test(o.mainmenu ?? '')
    && /^\d+\/\d+\/\d+$/.test(o.mainmenuPaint ?? '');
}

/** Title -> ScreenRate (fresh) -> hub, then a 2000ms hub settle so the
 *  prefetched subscreen form blobs land before any hub twin is tapped. */
async function goToMainMenu(page, log) {
  await tapDesign(page, log, 'title centre', 640, 384);
  const leg = await waitForOracle(
    page,
    'title tap exit',
    30_000,
    (o) => o.state === 'screenrate' || o.state === 'mainmenu',
  );
  if (leg.state === 'screenrate') {
    await goToScreenRateShown(page, log);
    await continueFromScreenRate(page, log);
  }
  const hub = await waitForOracle(page, 'MainMenu hub', 30_000, isPaintedMainMenu);
  log.push(
    `hub settled: mainmenu=${hub.mainmenu} paint=${hub.mainmenuPaint} hit=${hub.mainmenuHit}`,
  );
  await page.waitForTimeout(2000);
  log.push('hub settle wait 2000ms (Form 36 fade open + prefetched blobs + banners)');
  return hub;
}

/**
 * @param {OracleSnapshot} o
 * @returns {boolean}
 */
function isEpisodeReady(o) {
  return o.state === 'episode'
    && o.episodeReady === 'forms:28,25'
    && /^(main|side):\d+$/.test(o.episodePaint ?? '');
}

/**
 * Reach the episode screen (settling only when settleMs is positive).
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {number} settleMs
 * @returns {Promise<OracleSnapshot>}
 */
async function goToEpisodeMenu(page, log, settleMs) {
  await goToMainMenu(page, log);
  await tapDesign(page, log, 'hub EpisodeSelect', 246, 340);
  const settled = await waitForOracle(page, 'Episode menu', 20_000, isEpisodeReady);
  log.push(
    `episode settled: episodeReady=${settled.episodeReady} `
    + `episodePaint=${settled.episodePaint} hit=${settled.mainmenuHit}`,
  );
  if (settleMs > 0) {
    await page.waitForTimeout(settleMs);
    log.push(`episode settle wait ${settleMs}ms`);
  }
  return settled;
}

/**
 * @param {OracleSnapshot} o
 * @param {string} prefix
 * @returns {boolean}
 */
function screenStartsWith(o, prefix) {
  return (o.mainmenuScreen ?? '').startsWith(prefix);
}

/**
 * @param {OracleSnapshot} o
 * @param {string} prefix
 * @returns {boolean}
 */
function shopPaintStartsWith(o, prefix) {
  return (o.shopPaint ?? '').startsWith(prefix);
}

/** Hub twin tap, then poll up to 20s for the subscreen dataset, then the
 *  shared 1500ms paint settle. Async form-blob arrival is absorbed here. */
async function clickHubAndWait(page, log, label, dx, dy, waitLabel, predicate) {
  await goToMainMenu(page, log);
  await tapDesign(page, log, label, dx, dy);
  const settled = await waitForOracle(page, waitLabel, 20_000, predicate);
  log.push(
    `${waitLabel} settled: screen=${settled.mainmenuScreen} `
    + `shopPaint=${settled.shopPaint} hit=${settled.mainmenuHit}`,
  );
  await page.waitForTimeout(1500);
  log.push(`${waitLabel} settle wait 1500ms`);
  return settled;
}

/**
 * Open Shop from the hub via real mouse clicks.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {number} settleMs
 * @returns {Promise<OracleSnapshot>}
 */
async function goToShop(page, log, settleMs) {
  await goToMainMenu(page, log);
  await tapDesign(page, log, 'hub ShopBtn', 246, 571);
  const settled = await waitForOracle(
    page,
    'Shop screen',
    20_000,
    (o) => screenStartsWith(o, 'shop:') && shopPaintStartsWith(o, 'shop:'),
  );
  log.push(
    `Shop screen settled: screen=${settled.mainmenuScreen} `
    + `shopPaint=${settled.shopPaint} hit=${settled.mainmenuHit}`,
  );
  if (settleMs > 0) {
    await page.waitForTimeout(settleMs);
    log.push(`Shop screen settle wait ${settleMs}ms`);
  }
  return settled;
}

/**
 * Parse a named control centre from read-only rop6TheaterHits (`name:x,y,w,h;...`).
 * @param {string | null} hitsRaw
 * @param {string} targetName
 * @returns {{ x: number, y: number }}
 */
function parseTheaterHitCenter(hitsRaw, targetName) {
  const entries = String(hitsRaw ?? '').split(';').filter(Boolean);
  for (const entry of entries) {
    const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(entry);
    if (!m || m[1] !== targetName) continue;
    return {
      x: Number(m[2]) + (Number(m[4]) >> 1),
      y: Number(m[3]) + (Number(m[5]) >> 1),
    };
  }
  throw new UnreachableError(
    `Mist Theater hit ${targetName} absent from rop6TheaterHits`,
  );
}

/**
 * Enter Mist Theater Story (Form 43) via Hub -> Shop -> Slot 6 -> LinkBtn.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {number} settleMs
 * @returns {Promise<OracleSnapshot>}
 */
async function goToTheaterStory(page, log, settleMs) {
  await goToShop(page, log, 800);
  await tapDesign(page, log, 'Shop Slot 6 (Mist Theater)', 965, 391);
  await page.waitForTimeout(400);
  log.push('shop slot 6 select wait 400ms');
  await tapDesign(page, log, 'Shop LinkBtn (go to Mist Theater)', 1151, 578);
  const settled = await waitForOracle(
    page,
    'Mist Theater Story (Form 43)',
    20_000,
    (o) => /^screen:43/.test(o.theater ?? '') && Boolean(o.theaterHits),
  );
  log.push(
    `theater story settled: screen=${settled.mainmenuScreen} theater=${settled.theater}`,
  );
  if (settleMs > 0) {
    await page.waitForTimeout(settleMs);
    log.push(`theater story settle wait ${settleMs}ms`);
  }
  return settled;
}

/**
 * Switch from Mist Theater Form 43 to a bottom-bar tab (Forms 44/45/46).
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} btnName
 * @param {string} label
 * @param {RegExp} expectRe
 * @returns {Promise<OracleSnapshot>}
 */
async function goToTheaterTab(page, log, btnName, label, expectRe) {
  const story = await goToTheaterStory(page, log, 1000);
  const pt = parseTheaterHitCenter(story.theaterHits, btnName);
  await tapDesign(page, log, label, pt.x, pt.y);
  const settled = await waitForOracle(
    page,
    label,
    20_000,
    (o) => expectRe.test(o.theater ?? '') && Boolean(o.theaterHits),
  );
  log.push(`${label} settled: screen=${settled.mainmenuScreen} theater=${settled.theater}`);
  await page.waitForTimeout(2000);
  log.push(`${label} settle wait 2000ms`);
  return settled;
}

/**
 * Play New Game by real dialogue taps until block 21002's op114 autosave
 * unlocks the hub Summary/Character/Collection gates (`rop6Save=saved:21000`).
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @returns {Promise<void>}
 */
async function driveNewGameToSave21002(page, log) {
  await goToEpisodeMenu(page, log, 0);
  await tapDesign(page, log, 'episode New Game entry twin', 641, 361);
  await waitForOracle(
    page,
    'New Game block 21000',
    30_000,
    (o) => o.state === 'play' && o.block === '21000',
  );
  const start = Date.now();
  let taps = 0;
  for (;;) {
    const snap = await oracle(page);
    if (snap.save === 'saved:21000') {
      log.push(`autosave reached after ${taps} text taps: save=${snap.save}`);
      return;
    }
    if (Date.now() - start > 180_000) {
      throw new UnreachableError(
        `block 21002 autosave timed out after ${taps} taps; last: ${summarize(snap)}`,
      );
    }
    if (/text/.test(snap.waits ?? '')) {
      await tapDesign(page, log, `dialogue advance #${taps + 1}`, 640, 384);
      taps += 1;
    }
    await page.waitForTimeout(150);
  }
}

/**
 * Reach the unlocked hub (`hub:9:...`) via genuine play to autosave + reload.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} baseUrl
 * @returns {Promise<OracleSnapshot>}
 */
async function goToUnlockedMainMenu(page, log, baseUrl) {
  await driveNewGameToSave21002(page, log);
  await page.goto(`${baseUrl}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
  log.push('reloaded /?game=6&nosw=1 over saved progression');
  await bootToTitle(page, log);
  await ensureFonts(page);
  await page.waitForTimeout(300);
  return goToMainMenu(page, log);
}

/**
 * Open a gated hub subscreen (Summary/Collection) after the genuine unlock walk.
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} baseUrl
 * @param {string} label
 * @param {number} dx
 * @param {number} dy
 * @param {string} prefix
 * @returns {Promise<void>}
 */
async function openUnlockedHubScreen(page, log, baseUrl, label, dx, dy, prefix) {
  await goToUnlockedMainMenu(page, log, baseUrl);
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    await tapDesign(page, log, `${label} (try ${attempt})`, dx, dy);
    await page.waitForTimeout(1000);
    const snap = await oracle(page);
    if (screenStartsWith(snap, prefix)) {
      log.push(`${label} settled: screen=${snap.mainmenuScreen}`);
      await page.waitForTimeout(1500);
      log.push(`${label} settle wait 1500ms`);
      return;
    }
  }
  throw new UnreachableError(`${label} did not open after 6 hub taps`);
}

async function navigateTitleIdle(page, log, boot) {
  log.push(`title settled at boot: paint=${boot.paint} paintLive=${boot.paintLive}`);
  await page.waitForTimeout(800);
  log.push('title settle wait 800ms');
}

async function navigateScreenRateDefault(page, log) {
  await goToScreenRate(page, log);
  await page.waitForTimeout(1500);
  log.push('screenrate settle wait 1500ms (set 465 BG decode + fade settle)');
}

async function navigateTheaterStoryDefault(page, log) {
  await goToTheaterStory(page, log, 3000);
}

async function navigateTheaterSceneDefault(page, log) {
  await goToTheaterTab(
    page, log, 'm_pnlBottomBar_Touch_SceneBtn', 'Mist Theater Scene (Form 44)', /^screen:44/,
  );
}

async function navigateTheaterStorageDefault(page, log) {
  await goToTheaterTab(
    page, log, 'm_pnlBottomBar_Touch_StorageBtn', 'Mist Theater Storage (Form 45)', /^screen:45/,
  );
}

async function navigateTheaterBoardDefault(page, log) {
  await goToTheaterTab(
    page, log, 'm_pnlBottomBar_Touch_BoardBtn', 'Mist Theater Board (Form 46)', /^screen:46/,
  );
}

async function navigateMainMenuRest(page, log) {
  await goToMainMenu(page, log);
}

async function navigateEpisodeMenuDefault(page, log) {
  await goToEpisodeMenu(page, log, 1500);
}

async function navigateOptionsDefault(page, log) {
  await clickHubAndWait(
    page, log, 'hub OptionBtn', 58, 58, 'Options screen',
    (o) => screenStartsWith(o, 'options:'),
  );
}

async function navigateShopDefault(page, log) {
  await goToShop(page, log, 1500);
}

async function navigatePostboxDefault(page, log) {
  await clickHubAndWait(
    page, log, 'hub PostBoxBtn', 106, 732, 'Postbox screen',
    (o) => screenStartsWith(o, 'postbox:') && shopPaintStartsWith(o, 'postbox:'),
  );
}

async function navigateCashshopDefault(page, log) {
  await clickHubAndWait(
    page, log, 'hub PointBuyBtn', 857, 732, 'CashShop screen',
    (o) => screenStartsWith(o, 'cashshop:') && shopPaintStartsWith(o, 'cashshop:'),
  );
}

async function navigateCostumeCharacterDefault(page, log) {
  await goToShop(page, log, 800);
  await tapDesign(page, log, 'Shop Slot 5 (Character/Costume)', 767, 391);
  await page.waitForTimeout(400);
  log.push('shop slot 5 select wait 400ms');
  await tapDesign(page, log, 'Shop LinkBtn (go to Character)', 1151, 578);
  const settled = await waitForOracle(
    page,
    'Character/Costume screen (Form 20)',
    20_000,
    (o) => screenStartsWith(o, 'character:'),
  );
  log.push(`character settled: screen=${settled.mainmenuScreen}`);
  await page.waitForTimeout(1500);
  log.push('character settle wait 1500ms');
}

async function navigateCollectionMain(page, log, _boot, baseUrl) {
  await openUnlockedHubScreen(page, log, baseUrl, 'hub CollectionBtn', 1167, 591, 'collection:');
}

async function navigateSummaryDefault(page, log, _boot, baseUrl) {
  await openUnlockedHubScreen(page, log, baseUrl, 'hub SummaryBtn', 792, 591, 'summary:');
}

async function navigateIngameHud(page, log) {
  await goToEpisodeMenu(page, log, 0);
  await tapDesign(page, log, 'episode New Game entry twin', 641, 361);
  const started = await waitForOracle(
    page,
    'New Game play scene',
    30_000,
    (o) => o.state === 'play' && Boolean(o.block),
  );
  log.push(
    `play started: state=${started.state} block=${started.block} `
    + `fieldPaint=${started.fieldPaint} hud=${started.hud}`,
  );
  await page.waitForTimeout(2500);
  log.push('play settle wait 2500ms (opening play scene + HUD paint)');
}

/** @typedef {(page: import('playwright-core').Page, log: string[], boot: OracleSnapshot, baseUrl: string) => Promise<void>} ScreenNavigator */

/** @type {Map<string, ScreenNavigator>} */
const SCREEN_NAVIGATORS = new Map([
  ['title_idle', navigateTitleIdle],
  ['screenrate_default', navigateScreenRateDefault],
  ['theater_story_default', navigateTheaterStoryDefault],
  ['theater_scene_default', navigateTheaterSceneDefault],
  ['theater_storage_default', navigateTheaterStorageDefault],
  ['theater_board_default', navigateTheaterBoardDefault],
  ['mainmenu_rest', navigateMainMenuRest],
  ['episode_menu_default', navigateEpisodeMenuDefault],
  ['options_default', navigateOptionsDefault],
  ['shop_default', navigateShopDefault],
  ['postbox_default', navigatePostboxDefault],
  ['cashshop_default', navigateCashshopDefault],
  ['costume_character_default', navigateCostumeCharacterDefault],
  ['collection_main', navigateCollectionMain],
  ['summary_default', navigateSummaryDefault],
  ['ingame_hud', navigateIngameHud],
]);

/**
 * @param {import('playwright-core').Page} page
 * @param {string[]} log
 * @param {string} screenId
 * @param {OracleSnapshot} boot
 * @param {string} baseUrl
 * @returns {Promise<void>}
 */
async function navigateToScreen(page, log, screenId, boot, baseUrl) {
  const navigator = SCREEN_NAVIGATORS.get(screenId);
  if (!navigator) {
    throw new UnreachableError(`no navigation defined for screen ${screenId}`);
  }
  await navigator(page, log, boot, baseUrl);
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
 * @param {unknown} error
 * @returns {string}
 */
function rasterErrorDetail(error) {
  const e = /** @type {any} */ (error);
  return [e?.stdout, e?.stderr, errorMessageOf(error)]
    .filter(Boolean)
    .join('\n')
    .trim();
}

/**
 * @param {string[]} args
 * @returns {Promise<any>}
 */
async function runRasterizer(args) {
  try {
    const { stdout } = await execFileAsync(process.execPath, [join(ROOT, 'scripts', 'run-python.mjs'), join(ROOT, 'tools', 'diff-harness', 'pack6_ref_raster.py'), ...args], {
      cwd: ROOT,
      timeout: 300_000,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    return parseLastJsonLine(stdout);
  } catch (error) {
    throw new Error(sanitize(rasterErrorDetail(error) || 'reference rasterizer invocation failed'));
  }
}

/**
 * First frame of either the Pack 6 framed summary or a plain frame array.
 * @param {any} manifest
 * @returns {any}
 */
function firstFrameOf(manifest) {
  if (Array.isArray(manifest)) return manifest[0] ?? null;
  if (manifest && Array.isArray(manifest.frames)) return manifest.frames[0] ?? null;
  return null;
}

/**
 * @param {any} frame
 * @returns {unknown}
 */
function frameIndexOf(frame) {
  return frame.frame ?? frame.index ?? 0;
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
    compareRegion: screen.compareRegion ? [...screen.compareRegion] : null,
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
    fontsLoaded: { RoP6NanumGothic: null, slot0: null, slot1: null },
    error: null,
  };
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
 * Fresh context + page, boot to the painted title, font check.
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {ScreenResult} result
 * @param {string[]} log
 * @returns {Promise<OpenedPage>}
 */
async function openScreenPage(browser, baseUrl, result, log) {
  /** @type {import('playwright-core').BrowserContext | null} */
  let context = null;
  try {
    context = await browser.newContext({
      viewport: { width: VIEW_W, height: VIEW_H },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    /** @type {PageDiagnostics} */
    const diag = { httpErrors: [], requestFailures: [], pageErrors: [] };
    attachPageDiagnostics(page, diag);
    await page.goto(`${baseUrl}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    log.push(`goto /?game=6&nosw=1 (viewport ${VIEW_W}x${VIEW_H}, DPR 1)`);
    const boot = await bootToTitle(page, log);
    result.fontsLoaded = await ensureFonts(page);
    log.push(
      `fonts: RoP6NanumGothic=${result.fontsLoaded.RoP6NanumGothic} `
      + `slot0=${result.fontsLoaded.slot0} slot1=${result.fontsLoaded.slot1}`,
    );
    await page.waitForTimeout(300);
    return { context, page, diag, boot };
  } catch (error) {
    if (context) {
      try {
        await context.close();
      } catch {
        // context teardown is best-effort; the browser close is bounded
      }
    }
    throw error;
  }
}

/**
 * Verify the live canvas box, count non-black pixels, capture the PNG.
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
  if (!result.fontsLoaded.RoP6NanumGothic) {
    notes.push(`fonts not loaded: ${JSON.stringify(result.fontsLoaded)}`);
  }
  return notes;
}

/**
 * @param {ScreenResult} result
 * @param {string[]} notes
 * @returns {void}
 */
function applyCaptureOutcome(result, notes) {
  if ((result.nonBlackPixels ?? 0) === 0) {
    result.status = 'error';
    result.error = 'black capture: nonBlackPixels=0';
  } else {
    result.status = 'ok';
  }
  if (notes.length === 0) return;
  const note = sanitize(notes.join('; '));
  if (result.status === 'ok') result.status = 'error';
  result.error = result.error ? `${result.error}; ${note}` : note;
}

/**
 * @param {ParityScreen} screen
 * @returns {Promise<boolean>}
 */
async function goldenFixtureExists(screen) {
  try {
    return (await stat(join(ROOT, screen.goldenFixture))).isFile();
  } catch {
    return false;
  }
}

/**
 * Render the golden trace to the reference PNG for this screen.
 * @param {ParityScreen} screen
 * @param {string} outDirAbs
 * @param {ScreenResult} result
 * @param {string[]} log
 * @returns {Promise<string>}
 */
async function rasterizeReference(screen, outDirAbs, result, log) {
  const goldenAbs = join(ROOT, screen.goldenFixture);
  const refWorkDir = join(outDirAbs, 'ref-tmp', screen.id);
  await mkdir(refWorkDir, { recursive: true });
  const manifest = await runRasterizer(['--trace', goldenAbs, '--out-dir', refWorkDir]);
  const frame0 = firstFrameOf(manifest);
  if (!frame0) {
    throw new Error(`reference rasterizer produced no frames for ${screen.goldenFixture}`);
  }
  const refAbs = join(outDirAbs, `${screen.id}.ref.png`);
  await copyFile(join(refWorkDir, String(frame0.path ?? '')), refAbs);
  result.refPng = toRepoRelative(refAbs);
  result.refNonBlackPixels = Number.isInteger(frame0.nonBlackPixels)
    ? frame0.nonBlackPixels
    : null;
  log.push(
    `reference frame ${frameIndexOf(frame0)} tick=${frame0.tick} ${frame0.width}x${frame0.height} `
    + `nonBlackPixels=${frame0.nonBlackPixels} opsRendered=${frame0.opsRendered} opsSkipped=${frame0.opsSkipped}`,
  );
  return refAbs;
}

/**
 * Compare the reference PNG against the web capture; write the diff PNG.
 * @param {ParityScreen} screen
 * @param {string} refAbs
 * @param {string} webAbs
 * @param {string} outDirAbs
 * @param {ScreenResult} result
 * @param {string[]} log
 * @returns {Promise<void>}
 */
async function compareReference(screen, refAbs, webAbs, outDirAbs, result, log) {
  const diffAbs = join(outDirAbs, `${screen.id}.diff.png`);
  const args = ['--compare', refAbs, webAbs, '--diff-out', diffAbs];
  if (screen.compareRegion) {
    const regionArg = screen.compareRegion.join(',');
    args.push('--region', regionArg);
    log.push(`compare region: ${regionArg} (authored modal frame)`);
  }
  const compared = await runRasterizer(args);
  result.diffPng = toRepoRelative(diffAbs);
  result.ssim = typeof compared.ssim === 'number' ? compared.ssim : null;
  result.rmse = typeof compared.rmse === 'number' ? compared.rmse : null;
  result.mismatchPct = typeof compared.mismatchPct === 'number' ? compared.mismatchPct : null;
  result.diffBbox = Array.isArray(compared.diffBbox) ? compared.diffBbox : null;
}

/**
 * Golden check + reference render + compare for one captured screen.
 * @param {ParityScreen} screen
 * @param {string} webAbs
 * @param {string} outDirAbs
 * @param {ScreenResult} result
 * @param {string[]} log
 * @param {string[]} notes
 * @returns {Promise<void>}
 */
async function compareWithReference(screen, webAbs, outDirAbs, result, log, notes) {
  if (!(await goldenFixtureExists(screen))) {
    result.status = 'no_golden';
    const base = `no golden fixture at ${screen.goldenFixture}`;
    result.error = notes.length > 0 ? `${base}; ${sanitize(notes.join('; '))}` : base;
    return;
  }
  const refAbs = await rasterizeReference(screen, outDirAbs, result, log);
  await compareReference(screen, refAbs, webAbs, outDirAbs, result, log);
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
    const opened = await openScreenPage(browser, baseUrl, result, log);
    context = opened.context;
    await navigateToScreen(opened.page, log, screen.id, opened.boot, baseUrl);
    const webAbs = await captureCanvasPng(opened.page, screen, outDirAbs, result, log);
    const notes = assetNotesOf(result, opened.diag);
    await compareWithReference(screen, webAbs, outDirAbs, result, log, notes);
    if (result.status !== 'no_golden') applyCaptureOutcome(result, notes);
    return result;
  } catch (error) {
    if (error instanceof UnreachableError) {
      result.status = 'unreachable';
      result.error = sanitize(error.message);
    } else {
      result.status = 'error';
      result.error = sanitize(errorMessageOf(error));
    }
    log.push(`failed: ${result.error}`);
    return result;
  } finally {
    if (context) {
      try {
        await context.close();
      } catch {
        // context teardown is best-effort; the browser close below is bounded
      }
    }
  }
}

/* ---------------- report -------------------------------------------------- */

/**
 * @param {number | null} value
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
 * @param {ScreenResult[]} compared
 * @returns {number | null}
 */
function meanSsimOf(compared) {
  if (compared.length === 0) return null;
  return compared.reduce((sum, s) => sum + (s.ssim ?? 0), 0) / compared.length;
}

/**
 * @param {ScreenResult[]} ordered
 * @param {ParityOptions} opts
 * @returns {ReportSummary}
 */
function summarizeScreens(ordered, opts) {
  const compared = ordered.filter((s) => typeof s.ssim === 'number');
  const passed = compared.filter(
    (s) => (s.ssim ?? 0) >= opts.minSsim && (s.nonBlackPixels ?? 0) > 0,
  );
  const belowThreshold = compared.filter(
    (s) => (s.ssim ?? 0) < opts.minSsim || (s.nonBlackPixels ?? 0) === 0,
  );
  return {
    total: ordered.length,
    captured: ordered.filter((s) => s.webPng !== null).length,
    unreachable: ordered.filter((s) => s.status === 'unreachable').length,
    compared: compared.length,
    passed: passed.length,
    belowThreshold: belowThreshold.length,
    meanSsim: meanSsimOf(compared),
  };
}

/**
 * @param {ScreenResult[]} ordered
 * @returns {boolean | null}
 */
function fontsLoadedOf(ordered) {
  const seen = ordered
    .map((s) => s.fontsLoaded.RoP6NanumGothic)
    .filter((v) => v !== null && v !== undefined);
  if (seen.length === 0) return null;
  return seen.every(Boolean);
}

/**
 * @param {ScreenResult[]} ordered
 * @param {ParityOptions} opts
 * @returns {ParityReport}
 */
function buildReport(ordered, opts) {
  return {
    format: 'rop6-visual-parity-v1',
    mode: opts.mode,
    minSsim: opts.minSsim,
    viewport: [VIEW_W, VIEW_H],
    deviceScaleFactor: 1,
    generatedAt: new Date().toISOString(),
    fontsLoaded: {
      RoP6NanumGothic: fontsLoadedOf(ordered),
    },
    summary: summarizeScreens(ordered, opts),
    screens: ordered,
  };
}

/**
 * @param {string} outDirAbs
 * @param {ParityReport} report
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
    console.error(`rop6-visual-parity: could not write report: ${sanitize(errorMessageOf(error))}`);
    return false;
  }
}

/**
 * @param {ParityReport} report
 * @param {string} outDirAbs
 * @param {ParityOptions} opts
 * @returns {void}
 */
function printReportFooter(report, outDirAbs, opts) {
  const summary = report.summary;
  console.log(
    `summary: total=${summary.total} captured=${summary.captured} `
    + `unreachable=${summary.unreachable} compared=${summary.compared} `
    + `passed=${summary.passed} belowThreshold=${summary.belowThreshold} `
    + `meanSsim=${formatFixed(summary.meanSsim, 4)} minSsim=${opts.minSsim} mode=${opts.mode}`,
  );
  console.log(`fontsLoaded: RoP6NanumGothic=${report.fontsLoaded.RoP6NanumGothic}`);
  console.log(`report: ${toRepoRelative(join(outDirAbs, 'report.json'))}`);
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
 * @param {ScreenResult[]} results
 * @param {readonly ParityScreen[]} selected
 * @param {string} message
 * @returns {void}
 */
function noteMissingResults(results, selected, message) {
  for (const screen of selected) {
    if (results.some((r) => r.id === screen.id)) continue;
    const failed = emptyScreenResult(screen);
    failed.status = 'error';
    failed.error = message;
    failed.navigationLog.push(`harness failed before capture: ${message}`);
    results.push(failed);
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
    process.stderr.write(`[rop6-visual-parity] ${screen.id} ...\n`);
    const result = await captureScreen(browser, baseUrl, screen, outDirAbs);
    results.push(result);
    process.stderr.write(
      `[rop6-visual-parity] ${screen.id}: ${result.status} ssim=${formatFixed(result.ssim, 4)}\n`,
    );
  }
}

/**
 * Parse CLI args, printing usage to stderr and exiting 2 on misuse.
 * @returns {ParityOptions}
 */
function parseArgsOrExit() {
  try {
    return parseArgs(process.argv.slice(2));
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(sanitize(error.message));
      console.error(usageText());
      process.exit(2);
    }
    throw error;
  }
}

/**
 * Bounded browser/server teardown; never throws.
 * @param {any} browser
 * @param {any} server
 * @returns {Promise<void>}
 */
async function closeHarnessResources(browser, server) {
  if (browser) await closeBrowserBounded(browser, 20_000).catch(() => {});
  if (server) await closeServerBounded(server, 5_000).catch(() => {});
}

/**
 * Select the screen list: `--only` selects any named screen(s), `--all-screens`
 * includes diagnostic screens, and the default runs the strict set.
 * @param {ParityOptions} opts
 * @returns {readonly ParityScreen[]}
 */
function selectScreens(opts) {
  if (opts.only) return SCREENS.filter((s) => opts.only?.has(s.id));
  return opts.allScreens ? SCREENS : STRICT_SCREENS;
}

/**
 * @returns {Promise<void>}
 */
async function main() {
  const opts = parseArgsOrExit();
  const selected = selectScreens(opts);
  const outDirAbs = resolve(ROOT, opts.outDir);
  await mkdir(outDirAbs, { recursive: true });

  /** @type {ScreenResult[]} */
  const results = [];
  /** @type {import('node:http').Server | null} */
  let server = null;
  /** @type {import('playwright-core').Browser | null} */
  let browser = null;
  /** @type {unknown} */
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
    await closeHarnessResources(browser, server);
  }

  if (fatal) {
    const message = sanitize(errorMessageOf(fatal));
    console.error(`rop6-visual-parity: harness failed: ${message}`);
    noteMissingResults(results, selected, message);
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
  printReportFooter(report, outDirAbs, opts);

  if (fatal || !reportWritten) {
    setExitCode(1);
    return;
  }
  if (opts.mode === 'strict' && strictShouldFail(ordered, opts.minSsim)) {
    setExitCode(1);
  }
}

main().catch((error) => {
  console.error(`rop6-visual-parity: harness crashed: ${sanitize(errorMessageOf(error))}`);
  setExitCode(1);
});
