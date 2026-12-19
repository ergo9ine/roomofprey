#!/usr/bin/env node
/** Standalone real-Chromium visual parity gate for Pack 5 screens.
 *
 * Renders the real web runtime at a strict 960x640 / DPR-1 viewport and
 * reaches every captured screen with genuine mouse clicks only (computed
 * from the live canvas bounding box). No host navigation verbs are called
 * and no game state is mutated from the harness: page-side reads are
 * limited to canvas dataset fields, the router stack snapshot, the canvas
 * bounding box, font loading checks and a non-black pixel count.
 *
 * Each web capture is compared (SSIM / RMSE / mismatchPct) against the
 * deterministic offline reference rasterizer rendered from the checked-in
 * native golden fixture for that screen, and a structured report plus
 * per-screen web/ref/diff PNGs are written under the output directory.
 *
 * Click targets are design coordinates (0..960 x 0..640) verified against
 * the shipped form data and tests/headless/rop5-cases.mjs:
 *  - Form 53 start button, reg 28 centre (463,422) [Form 54: (476,372)]
 *  - RouteMap node 0 rect (501,244,154,152), centre (578,320)
 *  - RouteMap OptionBtn rect (828,435,132,79), centre (894,474)
 *  - RouteMap ExtraBtn rect (0,514,131,126), centre (65,577)
 *  - RouteMap CollectionBtn rect (0,435,132,79), centre (66,474)
 *  - Intro Form 44 New Game button centre (790,585)
 *  - In-game HUD MenuBut touch rect (860,0,100,100), centre (910,50)
 *  - GameMenu SystemBut rect (841,176,119,144), centre (901,248)
 *  - SystemMenu OptionBtn rect (223,264,140,140), centre (293,334)
 *  - Dialogue advance taps at the surface centre (500,300)
 *
 * The Pack 5 web runtime has not been rewritten to native parity yet, so
 * low SSIM scores in the default report-only mode are expected evidence,
 * not a harness failure. Thresholds are never adjusted to hide them.
 *
 * Usage:
 *   node tests/headless/rop5-visual-parity.mjs [--report-only|--strict]
 *     [--min-ssim 0.92] [--out-dir .analysis/rop5-visual-parity/latest]
 *     [--only title_b_idle,routemap_hub_rest]
 */

import { execFile } from 'node:child_process';
import { copyFile, mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { chromium } from 'playwright-core';
import { sendStaticFile } from '../../scripts/lib/http-static.mjs';
import {
  closeBrowserBounded,
  closeServerBounded,
  launchBrowserBounded,
  trackServerSockets,
} from '../../scripts/lib/node-resources.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const VIEW_W = 960;
const VIEW_H = 640;
const DEFAULT_OUT_DIR = '.analysis/rop5-visual-parity/latest';
const DEFAULT_MIN_SSIM = 0.92;
const FIXTURE_DIR = 'tests/fixtures/rop5-parity-ui';

const execFileAsync = promisify(execFile);

class UnreachableError extends Error {}
class UsageError extends Error {}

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
    goldenFixture: `${FIXTURE_DIR}/episode_intro_startup.json`,
  }),
  Object.freeze({
    id: 'options_menu_default',
    goldenFixture: `${FIXTURE_DIR}/options_menu_default.json`,
    note: 'Opened from RouteMap MainMenu (SET_72+SET_470 backdrop); compare in-game olive alley (21:23+17:23) via ingame_options_default',
  }),
  Object.freeze({
    id: 'extra_main_48',
    goldenFixture: `${FIXTURE_DIR}/extra_main_48.json`,
  }),
  Object.freeze({
    id: 'collection_main_55',
    goldenFixture: `${FIXTURE_DIR}/collection_main_55.json`,
  }),
  Object.freeze({
    id: 'ingame_hud_dialogue',
    goldenFixture: `${FIXTURE_DIR}/ingame_hud_dialogue.json`,
  }),
  Object.freeze({
    id: 'ingame_gamemenu_04',
    // No standalone ingame_gamemenu_04.json fixture exists; the checked-in
    // single-frame Form 4 golden is ingame_menus_popups.json (forms [4]).
    goldenFixture: `${FIXTURE_DIR}/ingame_menus_popups.json`,
  }),
  Object.freeze({
    id: 'ingame_options_default',
    goldenFixture: `${FIXTURE_DIR}/options_menu_default.json`,
    note: 'Opened via HUD -> GameMenu -> SystemBut -> SystemMenu -> OptionBtn (in-game 21:23+17:23 backdrop)',
  }),
]);

const SCREEN_IDS = new Set(SCREENS.map((s) => s.id));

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

function parseArgs(argv) {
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
      const value = Number(nextValue());
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        throw new UsageError('--min-ssim must be a number in 0..1');
      }
      opts.minSsim = value;
    } else if (arg === '--out-dir') {
      opts.outDir = nextValue();
    } else if (arg === '--only') {
      const ids = nextValue().split(',').map((s) => s.trim()).filter(Boolean);
      const unknown = ids.filter((id) => !SCREEN_IDS.has(id));
      if (ids.length === 0 || unknown.length > 0) {
        throw new UsageError(
          `--only names unknown screen(s): ${unknown.join(', ') || '(empty)'}; `
          + `valid ids: ${[...SCREEN_IDS].join(', ')}`,
        );
      }
      opts.only = new Set(ids);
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

function errorMessageOf(error) {
  return error && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
}

/** Strip absolute host paths from messages that reach stdout / report.json. */
function sanitize(text) {
  let out = String(text ?? '');
  const rootPosix = ROOT.replace(/\\/g, '/');
  out = out.split(`${rootPosix}/`).join('');
  out = out.split(rootPosix).join('.');
  out = out.split(ROOT).join('.');
  out = out.replace(/([A-Za-z]:)[\\/]+/g, '$1/');
  return out.slice(0, 2000);
}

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

async function createStaticServer() {
  const pubDir = await realpath(join(ROOT, 'public'));
  const srcDir = await realpath(join(ROOT, 'src'));
  function mapUrl(urlPath) {
    if (urlPath === '/' || urlPath === '/index.html') return join(pubDir, 'index.html');
    if (urlPath === '/styles.css') return join(pubDir, 'styles.css');
    if (urlPath === '/manifest.webmanifest') return join(pubDir, 'manifest.webmanifest');
    if (urlPath.startsWith('/icons/')) return join(pubDir, urlPath.slice(1));
    if (urlPath === '/favicon.ico') return null;
    for (const prefix of ['/assets/', '/assets2/', '/assets3/', '/assets4/', '/assets5/', '/assets6/']) {
      if (urlPath.startsWith(prefix)) return join(pubDir, urlPath.slice(1));
    }
    if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
      return join(ROOT, urlPath.slice(1));
    }
    return undefined;
  }
  const server = createServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const local = mapUrl(urlPath);
      if (local === undefined || local === null) {
        res.writeHead(local === null ? 204 : 404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(local === null ? undefined : 'Not found');
        return;
      }
      let real = null;
      try {
        real = await realpath(local);
      } catch {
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
    } catch {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Resource unavailable');
      }
    }
  });
  trackServerSockets(server);
  return server;
}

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
  ].filter(Boolean);
}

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

/** Read-only snapshot: canvas dataset, canvas box, router stack. */
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const rect = canvas && typeof canvas.getBoundingClientRect === 'function'
      ? canvas.getBoundingClientRect()
      : null;
    let stackScreens = [];
    let stackFormIds = [];
    try {
      const router = document.getElementById('rop5-shell')?._rop5Host?.router?.();
      const stack = typeof router?.stackOf === 'function' ? router.stackOf() : [];
      stackScreens = stack.map((f) => f.screen ?? null);
      stackFormIds = stack.map((f) => f.formId ?? null);
    } catch {
      stackScreens = [];
      stackFormIds = [];
    }
    const pick = (v) => (v === undefined ? null : v);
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
      stackScreens,
      stackFormIds,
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

function summarize(o) {
  if (!o) return 'no oracle snapshot';
  const stack = (o.stackScreens || []).join('>') || 'none';
  const text = JSON.stringify(String(o.playText ?? '').slice(0, 48));
  return `state=${o.state} form=${o.form} stack=${stack} phase=${o.playPhase} `
    + `block=${o.playBlock} waits=${o.playWaits} text=${text} refusal=${o.refusal ?? o.playRefusal ?? ''}`;
}

/** Load both Pack 5 faces explicitly, then report which are usable. */
async function ensureFonts(page) {
  return page.evaluate(async () => {
    const sample = '회색도시';
    try { await document.fonts.load('38px "RoP5Yba"', sample); } catch { /* reported below */ }
    try { await document.fonts.load('28px "RoP5NanumGothic"', sample); } catch { /* reported below */ }
    try { await document.fonts.ready; } catch { /* reported below */ }
    let yba = false;
    let nanum = false;
    try { yba = document.fonts.check('38px "RoP5Yba"', sample); } catch { yba = false; }
    try { nanum = document.fonts.check('28px "RoP5NanumGothic"', sample); } catch { nanum = false; }
    return { RoP5Yba: yba === true, RoP5NanumGothic: nanum === true };
  });
}

/** Non-black pixel count over the live backing store (r+g+b > 0). */
async function countNonBlack(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const ctx2d = canvas ? canvas.getContext('2d') : null;
    if (!ctx2d) return null;
    const shot = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
    let nonBlack = 0;
    for (let i = 0; i < shot.data.length; i += 4) {
      if (shot.data[i] + shot.data[i + 1] + shot.data[i + 2] > 0) nonBlack += 1;
    }
    return nonBlack;
  });
}

/* ---------------- real-mouse navigation ---------------------------------- */

async function tapDesign(page, log, label, dx, dy) {
  const box = await page.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const clientX = box.x + (dx * box.width) / VIEW_W;
  const clientY = box.y + (dy * box.height) / VIEW_H;
  await page.mouse.click(clientX, clientY);
  log.push(
    `click ${label} design (${dx},${dy}) -> client (${clientX.toFixed(1)},${clientY.toFixed(1)})`,
  );
}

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

/** Boot lands on the Logo, then Form 53 (big UI at 960 wide). A logo still
 *  showing is skipped with a real centre click, at most once per second. */
async function bootToTitle(page, log) {
  const start = Date.now();
  let lastLogoClick = 0;
  let last = null;
  for (;;) {
    try {
      last = await oracle(page);
    } catch {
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

async function goToIntro(page, log) {
  await tapDesign(page, log, 'RouteMap node 0', 578, 320);
  const intro = await waitForOracle(
    page,
    'Episode intro Form 44',
    20_000,
    (o) => o.form === '44',
  );
  log.push(`intro settled: form=${intro.form} state=${intro.state}`);
  return intro;
}

async function startNewGame(page, log) {
  await tapDesign(page, log, 'Intro Form 44 New Game', 790, 585);
  const started = await waitForOracle(
    page,
    'New Game play scene',
    30_000,
    (o) => o.playPhase === 'scene',
  );
  log.push(
    `play started: phase=${started.playPhase} block=${started.playBlock} form=${started.form}`,
  );
  return started;
}

/** Wait (no clicks) for the first dialogue line to publish, then let the
 *  reveal finish drawing before the caller captures. */
async function waitForFirstDialogue(page, log) {
  const first = await waitForOracle(
    page,
    'first dialogue line',
    90_000,
    (o) => o.playPhase === 'scene' && typeof o.playText === 'string' && o.playText.length > 0,
  );
  log.push(`first dialogue published: ${JSON.stringify(String(first.playText).slice(0, 48))}`);
  await page.waitForTimeout(2500);
  const settled = await oracle(page);
  log.push(`dialogue reveal settle 2500ms: waits=${settled.playWaits} text=${JSON.stringify(String(settled.playText ?? '').slice(0, 48))}`);
  return settled;
}

/** Advance the prologue to `done` with two-stage real centre taps per line
 *  (reveal-skip, then the acknowledgement tap), waiting out the engine's
 *  own delay waits between lines. Mouse moves/clicks only. */
async function driveDialogueToDone(page, log) {
  const start = Date.now();
  const deadlineMs = 240_000;
  let tapPairs = 0;
  let last = null;
  for (;;) {
    try {
      last = await oracle(page);
    } catch {
      last = null;
    }
    if (last && last.playRefusal) {
      throw new UnreachableError(
        `play refused before done: ${last.playRefusal}; last: ${summarize(last)}`,
      );
    }
    if (last && last.playPhase === 'done') {
      log.push(`dialogue reached done after ${tapPairs} two-stage tap pair(s)`);
      return last;
    }
    if (Date.now() - start > deadlineMs) {
      throw new UnreachableError(
        `dialogue did not reach done within ${deadlineMs}ms after ${tapPairs} tap pair(s); last: ${summarize(last)}`,
      );
    }
    const waits = typeof last?.playWaits === 'string' ? last.playWaits.split(',') : [];
    const hasText = typeof last?.playText === 'string' && last.playText.length > 0;
    if (last && last.playPhase === 'scene' && waits.includes('text') && hasText) {
      tapPairs += 1;
      await tapDesign(page, log, `dialogue tap pair ${tapPairs} reveal`, 500, 300);
      await page.waitForTimeout(400);
      await tapDesign(page, log, `dialogue tap pair ${tapPairs} advance`, 500, 300);
      await page.waitForTimeout(400);
    } else {
      await page.waitForTimeout(300);
    }
  }
}

/** Shared in-game GameMenu lane: RouteMap -> intro -> New Game -> drive
 *  the prologue to done -> real HUD MenuBut tap -> GameMenu settle. */
async function goToGameMenu(page, log) {
  await goToRouteMap(page, log);
  await goToIntro(page, log);
  await startNewGame(page, log);
  await driveDialogueToDone(page, log);
  await page.waitForTimeout(800);
  log.push('play-done settle wait 800ms');
  await tapDesign(page, log, 'HUD MenuBut', 910, 50);
  const settled = await waitForOracle(
    page, 'GameMenu Form 4 via HUD MenuBut', 20_000,
    (o) => o.stackScreens.includes('gameMenu'),
  );
  log.push(`gamemenu settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
  await page.waitForTimeout(1500);
  log.push('gamemenu settle wait 1500ms (appear animation)');
  return settled;
}

async function navigateToScreen(page, log, screenId, boot) {
  if (screenId === 'title_b_idle') {
    log.push(`title settled at boot: form=${boot.form}`);
    await page.waitForTimeout(1200);
    log.push('title settle wait 1200ms');
    return;
  }
  if (screenId === 'routemap_hub_rest') {
    await goToRouteMap(page, log);
    return;
  }
  if (screenId === 'episode_intro_startup') {
    await goToRouteMap(page, log);
    await goToIntro(page, log);
    await page.waitForTimeout(1000);
    log.push('intro startup settle wait 1000ms');
    return;
  }
  if (screenId === 'options_menu_default') {
    await goToRouteMap(page, log);
    await tapDesign(page, log, 'RouteMap OptionBtn', 894, 474);
    const settled = await waitForOracle(
      page, 'Options screen', 20_000,
      (o) => o.stackScreens.includes('options'),
    );
    log.push(`options settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('options settle wait 1500ms (appear animation)');
    return;
  }
  if (screenId === 'extra_main_48') {
    await goToRouteMap(page, log);
    await tapDesign(page, log, 'RouteMap ExtraBtn', 65, 577);
    const settled = await waitForOracle(
      page, 'Extra screen', 20_000,
      (o) => o.stackScreens.includes('extra'),
    );
    log.push(`extra settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('extra settle wait 1500ms');
    return;
  }
  if (screenId === 'collection_main_55') {
    await goToRouteMap(page, log);
    await tapDesign(page, log, 'RouteMap CollectionBtn', 66, 474);
    const settled = await waitForOracle(
      page, 'Collection screen', 20_000,
      (o) => o.stackScreens.includes('collection'),
    );
    log.push(`collection settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
    await page.waitForTimeout(2000);
    log.push('collection settle wait 2000ms');
    return;
  }
  if (screenId === 'ingame_hud_dialogue') {
    await goToRouteMap(page, log);
    await goToIntro(page, log);
    await startNewGame(page, log);
    await waitForFirstDialogue(page, log);
    return;
  }
  if (screenId === 'ingame_gamemenu_04') {
    await goToGameMenu(page, log);
    return;
  }
  if (screenId === 'ingame_options_default') {
    await goToGameMenu(page, log);
    await tapDesign(page, log, 'GameMenu SystemBut', 901, 248);
    const menuSettled = await waitForOracle(
      page, 'SystemMenu via GameMenu SystemBut', 20_000,
      (o) => o.stackScreens.includes('menu'),
    );
    log.push(`system menu settled: stack=${menuSettled.stackScreens.join('>')} forms=${menuSettled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('system menu settle wait 1500ms (appear animation)');
    await tapDesign(page, log, 'SystemMenu OptionBtn', 293, 334);
    const settled = await waitForOracle(
      page, 'In-game Options screen', 20_000,
      (o) => o.stackScreens.includes('options'),
    );
    log.push(`options settled: stack=${settled.stackScreens.join('>')} forms=${settled.stackFormIds.join(',')}`);
    await page.waitForTimeout(1500);
    log.push('options settle wait 1500ms (appear animation)');
    return;
  }
  throw new UnreachableError(`no navigation defined for screen ${screenId}`);
}

/* ---------------- reference rasterizer + comparator ---------------------- */

function pythonExe() {
  if (process.platform === 'win32') return join(ROOT, '.venv', 'Scripts', 'python.exe');
  return join(ROOT, '.venv', 'bin', 'python');
}

function parseLastJsonLine(text) {
  const lines = String(text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length === 0) throw new Error('reference tool printed no JSON');
  return JSON.parse(lines[lines.length - 1]);
}

async function runRasterizer(args) {
  const script = join(ROOT, 'tools', 'diff-harness', 'pack5_ref_raster.py');
  try {
    const { stdout } = await execFileAsync(pythonExe(), [script, ...args], {
      cwd: ROOT,
      timeout: 300_000,
      maxBuffer: 16 * 1024 * 1024,
      windowsHide: true,
    });
    return parseLastJsonLine(stdout);
  } catch (error) {
    const detail = [error?.stdout, error?.stderr, errorMessageOf(error)]
      .filter(Boolean)
      .join('\n')
      .trim();
    throw new Error(sanitize(detail || 'reference rasterizer invocation failed'));
  }
}

async function pngDimensions(absPath) {
  const buf = await readFile(absPath);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`not a PNG file: ${toRepoRelative(absPath)}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/* ---------------- per-screen capture ------------------------------------- */

function emptyScreenResult(screen) {
  return {
    id: screen.id,
    goldenFixture: screen.goldenFixture,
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

async function captureScreen(browser, baseUrl, screen, outDirAbs) {
  const result = emptyScreenResult(screen);
  const log = result.navigationLog;
  let context = null;
  const httpErrors = [];
  const requestFailures = [];
  const pageErrors = [];
  try {
    context = await browser.newContext({
      viewport: { width: VIEW_W, height: VIEW_H },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.on('response', (response) => {
      if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
        httpErrors.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on('requestfailed', (request) => {
      requestFailures.push(
        `${request.resourceType()} ${request.url()} ${request.failure()?.errorText ?? ''}`.trim(),
      );
    });
    page.on('pageerror', (error) => {
      pageErrors.push(String(error).slice(0, 300));
    });

    await page.goto(`${baseUrl}/?game=5`, { waitUntil: 'domcontentloaded' });
    log.push(`goto /?game=5 (viewport ${VIEW_W}x${VIEW_H}, DPR 1)`);
    const boot = await bootToTitle(page, log);

    result.fontsLoaded = await ensureFonts(page);
    log.push(
      `fonts: RoP5Yba=${result.fontsLoaded.RoP5Yba} RoP5NanumGothic=${result.fontsLoaded.RoP5NanumGothic}`,
    );
    await page.waitForTimeout(300);

    await navigateToScreen(page, log, screen.id, boot);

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

    const assetNotes = [];
    if (httpErrors.length > 0) assetNotes.push(`http errors: ${httpErrors.slice(0, 4).join('; ')}`);
    if (pageErrors.length > 0) assetNotes.push(`page errors: ${pageErrors.slice(0, 4).join('; ')}`);
    const fontFailures = requestFailures.filter((f) => f.startsWith('font'));
    if (fontFailures.length > 0) assetNotes.push(`font request failures: ${fontFailures.slice(0, 4).join('; ')}`);
    if (!result.fontsLoaded.RoP5Yba || !result.fontsLoaded.RoP5NanumGothic) {
      assetNotes.push(`fonts not loaded: ${JSON.stringify(result.fontsLoaded)}`);
    }

    const goldenAbs = join(ROOT, screen.goldenFixture);
    let goldenExists = false;
    try {
      goldenExists = (await stat(goldenAbs)).isFile();
    } catch {
      goldenExists = false;
    }
    if (!goldenExists) {
      result.status = 'no_golden';
      result.error = `no golden fixture at ${screen.goldenFixture}`;
      if (assetNotes.length > 0) result.error += `; ${assetNotes.join('; ')}`;
      return result;
    }

    const refWorkDir = join(outDirAbs, 'ref-tmp', screen.id);
    await mkdir(refWorkDir, { recursive: true });
    const manifest = await runRasterizer(['--trace', goldenAbs, '--out-dir', refWorkDir]);
    if (!Array.isArray(manifest) || manifest.length === 0) {
      throw new Error(`reference rasterizer produced no frames for ${screen.goldenFixture}`);
    }
    const frame0 = manifest[0];
    const refAbs = join(outDirAbs, `${screen.id}.ref.png`);
    await copyFile(join(refWorkDir, frame0.path), refAbs);
    result.refPng = toRepoRelative(refAbs);
    result.refNonBlackPixels = Number.isInteger(frame0.nonBlackPixels)
      ? frame0.nonBlackPixels
      : null;
    log.push(
      `reference frame ${frame0.frame} tick=${frame0.tick} ${frame0.width}x${frame0.height} `
      + `nonBlackPixels=${frame0.nonBlackPixels} opsRendered=${frame0.opsRendered} opsSkipped=${frame0.opsSkipped}`,
    );

    const diffAbs = join(outDirAbs, `${screen.id}.diff.png`);
    const compared = await runRasterizer([
      '--compare', refAbs, webAbs, '--diff-out', diffAbs,
    ]);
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

function formatFixed(value, digits) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '-';
}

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

async function main() {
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
    for (const screen of selected) {
      process.stderr.write(`[rop5-visual-parity] ${screen.id} ...\n`);
      const result = await captureScreen(browser, baseUrl, screen, outDirAbs);
      results.push(result);
      process.stderr.write(
        `[rop5-visual-parity] ${screen.id}: ${result.status} ssim=${formatFixed(result.ssim, 4)}\n`,
      );
    }
  } catch (error) {
    fatal = error;
  } finally {
    if (browser) {
      await closeBrowserBounded(browser, 20_000).catch(() => {});
      browser = null;
    }
    if (server) {
      await closeServerBounded(server, 5_000).catch(() => {});
      server = null;
    }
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
  const ordered = selected
    .map((s) => results.find((r) => r.id === s.id))
    .filter(Boolean);

  const comparedScreens = ordered.filter((s) => typeof s.ssim === 'number');
  const passed = comparedScreens.filter(
    (s) => s.ssim >= opts.minSsim && (s.nonBlackPixels ?? 0) > 0,
  );
  const belowThreshold = comparedScreens.filter(
    (s) => s.ssim < opts.minSsim || (s.nonBlackPixels ?? 0) === 0,
  );
  const meanSsim = comparedScreens.length > 0
    ? comparedScreens.reduce((sum, s) => sum + s.ssim, 0) / comparedScreens.length
    : null;

  const fontsOf = (family) => {
    const seen = ordered
      .map((s) => s.fontsLoaded?.[family])
      .filter((v) => v !== null && v !== undefined);
    if (seen.length === 0) return null;
    return seen.every(Boolean);
  };

  const report = {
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

  let reportWritten = false;
  try {
    await mkdir(dirname(join(outDirAbs, 'report.json')), { recursive: true });
    await writeFile(
      join(outDirAbs, 'report.json'),
      `${JSON.stringify(report, null, 2)}\n`,
      'utf8',
    );
    reportWritten = true;
  } catch (error) {
    console.error(`rop5-visual-parity: could not write report: ${sanitize(errorMessageOf(error))}`);
  }

  printSummaryTable(ordered);
  console.log(
    `summary: total=${report.summary.total} captured=${report.summary.captured} `
    + `unreachable=${report.summary.unreachable} compared=${report.summary.compared} `
    + `passed=${report.summary.passed} belowThreshold=${report.summary.belowThreshold} `
    + `meanSsim=${formatFixed(meanSsim, 4)} minSsim=${opts.minSsim} mode=${opts.mode}`,
  );
  console.log(
    `fontsLoaded: RoP5Yba=${report.fontsLoaded.RoP5Yba} `
    + `RoP5NanumGothic=${report.fontsLoaded.RoP5NanumGothic}`,
  );
  console.log(`report: ${toRepoRelative(join(outDirAbs, 'report.json'))}`);

  if (fatal || !reportWritten) {
    process.exitCode = 1;
    return;
  }
  if (opts.mode === 'strict') {
    const strictFailed = ordered.some(
      (s) => s.status !== 'ok'
        || (s.nonBlackPixels ?? 0) === 0
        || typeof s.ssim !== 'number'
        || s.ssim < opts.minSsim,
    );
    if (strictFailed) {
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(`rop5-visual-parity: harness crashed: ${sanitize(errorMessageOf(error))}`);
  process.exitCode = 1;
});
