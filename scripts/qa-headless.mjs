#!/usr/bin/env node
/*global document:readonly, window:readonly*/
// ^ Browser-executed page.evaluate() callbacks only (Playwright serializes
// these functions into Chromium): every bare document/window reference in
// this file lives inside such a callback. Node-side code stays on Node
// globals per eslint.config.mjs (scripts layer).
// Headless parallel verification kit — RUNNER owner.
// Serves actual public/ + src/ plus test fixtures under /__qa/ (mapped to
// tests/headless/), runs scenario cases from tests/headless/cases.mjs in
// isolated browser contexts with a bounded worker pool, and writes one JSON +
// one Markdown report. No scenarios and no product edits live here.
import { createServer } from 'node:http';
import { appendFileSync } from 'node:fs';
import { mkdir, readFile, realpath, readdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sendStaticFile } from './lib/http-static.mjs';
import {
  trackServerSockets,
  closeServerBounded as closeTrackedServerBounded,
  launchBrowserBounded,
  closeBrowserBounded,
  installGracefulShutdown,
} from './lib/node-resources.mjs';
// PACK-AWARE gate constants come from the product registry (the single source
// of per-game profile namespace / ending count / bank width, docs/MULTI_GAME.md)
// instead of a hardcoded game-1/2 table. The registry imports only pure modules.
import { ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
// Scenarios module path. Defaults to the tracked tests/headless/cases.mjs;
// QA_HEADLESS_CASES lets a lane owner run a module they own WITHOUT editing the
// shared cases.mjs registration file (the module must export `cases` array).
const CASES_PATH = process.env.QA_HEADLESS_CASES
  ? resolve(ROOT, process.env.QA_HEADLESS_CASES)
  : join(ROOT, 'tests', 'headless', 'cases.mjs');
const LAYERS = new Set(['browser-live', 'render-fixture', 'runtime-seam']);
// The ONLY documented harmless network exception. The local server answers
// /favicon.ico with 204 so well-behaved runs produce no favicon noise at all;
// a remote server's favicon 404 is likewise ignored and logged as harmless.
const FAVICON_SUFFIX = '/favicon.ico';

// Bounded-harness budgets (ms). Every phase that can hang has a bound:
// per-case run, per-case cleanup/artifacts, browser launch/close, local
// server close, fingerprint snapshots. Detached async work after a timeout is
// dropped (noop handlers) so it cannot affect other cases.
const LAUNCH_TIMEOUT_MS = 60_000;
const BROWSER_CLOSE_MS = 20_000;
const SERVER_CLOSE_MS = 5_000;
const FINGERPRINT_TIMEOUT_MS = 120_000;
const OVERALL_SLACK_MS = 30_000;
// Per-case run budgets: a case may declare its validated default via
// `timeoutMs`; cases without one fall back to DEFAULT_CASE_TIMEOUT_MS.
// An explicit --case-timeout-ms is a deliberate uniform override for every
// selected case (it may intentionally time out long cases).
const DEFAULT_CASE_TIMEOUT_MS = 120_000;
const CASE_TIMEOUT_MIN_MS = 5_000;
// Per-case browser context emulation (mobile/touch): a case may declare
// `contextOptions` with ONLY allowlisted Playwright BrowserContext options.
// The effective options merge over DEFAULT_CONTEXT_OPTIONS, are validated in
// loadCases (schema errors drop the case), and are recorded per result.
const DEFAULT_CONTEXT_OPTIONS = { viewport: { width: 1280, height: 800 } };
const CONTEXT_OPTION_KEYS = new Set([
  'viewport',
  'deviceScaleFactor',
  'isMobile',
  'hasTouch',
  'userAgent',
  'locale',
  'colorScheme',
  'reducedMotion',
]);

function isPlainRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

// Pure validator + merger for per-case context emulation. Throws on any
// unknown key or wrong shape; otherwise returns the effective options
// (defaults with the declared subset merged over; viewport replaced whole).
function resolveContextOptions(caseMeta, defaults = DEFAULT_CONTEXT_OPTIONS) {
  const base = defaults && isPlainRecord(defaults) ? defaults : DEFAULT_CONTEXT_OPTIONS;
  const raw = caseMeta ? caseMeta.contextOptions : undefined;
  if (raw === undefined) {
    return {
      viewport: { width: base.viewport.width, height: base.viewport.height },
      ...Object.fromEntries(
        Object.entries(base).filter(([key]) => key !== 'viewport' && CONTEXT_OPTION_KEYS.has(key)),
      ),
    };
  }
  if (!isPlainRecord(raw)) {
    throw new Error('contextOptions must be an object when present');
  }
  for (const key of Object.keys(raw)) {
    if (!CONTEXT_OPTION_KEYS.has(key)) {
      throw new Error(`contextOptions: unknown key "${key}" (allowlist: ${[...CONTEXT_OPTION_KEYS].join(', ')})`);
    }
  }
  const merged = { ...base };
  if (raw.viewport !== undefined) {
    const viewport = raw.viewport;
    if (!isPlainRecord(viewport)
      || !Number.isInteger(viewport.width) || viewport.width < 1
      || !Number.isInteger(viewport.height) || viewport.height < 1) {
      throw new Error('contextOptions.viewport must be { width: int >= 1, height: int >= 1 }');
    }
    if (Object.keys(viewport).some((key) => key !== 'width' && key !== 'height')) {
      throw new Error('contextOptions.viewport allows only width/height');
    }
    merged.viewport = { width: viewport.width, height: viewport.height };
  }
  if (raw.deviceScaleFactor !== undefined) {
    if (typeof raw.deviceScaleFactor !== 'number'
      || !Number.isFinite(raw.deviceScaleFactor) || raw.deviceScaleFactor <= 0) {
      throw new Error('contextOptions.deviceScaleFactor must be a finite number > 0');
    }
    merged.deviceScaleFactor = raw.deviceScaleFactor;
  }
  for (const key of ['isMobile', 'hasTouch']) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'boolean') {
        throw new Error(`contextOptions.${key} must be a boolean`);
      }
      merged[key] = raw[key];
    }
  }
  for (const key of ['userAgent', 'locale']) {
    if (raw[key] !== undefined) {
      if (typeof raw[key] !== 'string' || raw[key].length === 0) {
        throw new Error(`contextOptions.${key} must be a non-empty string`);
      }
      merged[key] = raw[key];
    }
  }
  if (raw.colorScheme !== undefined) {
    if (!['light', 'dark', 'no-preference'].includes(raw.colorScheme)) {
      throw new Error('contextOptions.colorScheme must be light|dark|no-preference');
    }
    merged.colorScheme = raw.colorScheme;
  }
  if (raw.reducedMotion !== undefined) {
    if (!['reduce', 'no-preference'].includes(raw.reducedMotion)) {
      throw new Error('contextOptions.reducedMotion must be reduce|no-preference');
    }
    merged.reducedMotion = raw.reducedMotion;
  }
  return merged;
}

// Pure listing flag: true only when the case declares mobile emulation.
function isMobileCase(caseMeta) {
  return !!(caseMeta && caseMeta.contextOptions && caseMeta.contextOptions.isMobile === true);
}
// Full per-case event stream goes to events.jsonl; only a bounded tail is
// kept in memory and in report.json so late ending/failure evidence is never
// truncated away.
const EVENT_TAIL_KEEP = 50;
const MAX_FINGERPRINT_FILES = 5000;

function usage(exitCode = 2) {
  const text = `qa-headless — real-Chromium parallel verification runner
Usage: npm run qa:headless -- [options]
  --workers N          parallel cases, 1..8 (default 4)
  --filter REGEX       run cases whose "id title tags" match REGEX
  --list               print case id/layer/title/tags, run nothing
                       (exits nonzero when the cases module has schema errors)
  --base-url URL       read-only smoke against a remote server (browser-live
                       cases only, unless remote also serves /__qa/ fixtures)
  --out DIR            report directory (default .analysis/qa/<unique-run>/)
  --game N             ending-bank pack for the gate (default 1), driven off
                        src/game/registry.js (storage.profileKey /
                        endings.count-1 / endings.bankBytes):
                        1 = roomofprey.profile, endings 0..17, 3-byte bank;
                        2 = roomofprey2.profile, endings 0..29, 4-byte bank;
                        3 = roomofprey3.profile, endings 0..29, 4-byte bank;
                        4 = roomofprey4.profile, endings 0..39, 11-byte 2-bit
                        MSB bank (pack-4 op111 walks; fullPlaythroughVerified
                        stays false, same design position as the game-2 fast lane).
  --require-ending ID|all
                        coverage gate: ID 0..17 (--game 1) or 0..29
                        (--game 2/3) or 0..39 (--game 4), or all (expands to
                        the selected game's full range). Missing
                       browser-live proof of required endings => INCOMPLETE.
  --case-timeout-ms N  uniform per-case run() bound in ms, applied to EVERY
                        selected case (overrides declared per-case defaults;
                        min 5000). Unset by default: each case uses its
                        declared timeoutMs, else --default-case-timeout-ms.
  --default-case-timeout-ms N
                        fallback run() bound for cases without a declared
                        timeoutMs (default 120000, min 5000)
  --case-cleanup-ms N  per-case cleanup/artifact bound in ms (default 45000,
                        min 10000). Overall case budget = run + cleanup + slack.
  --selftest NAME      runner self-test, no scenarios module needed.
                        NAME=media: media-abort policy canaries (genuine audio
                        404 must FAIL via classifier; healthy audio must verify
                        via real decode; real Ogg as application/octet-stream
                        must verify via decoder + diagnostic; corrupt,
                        oversized, truncated, and stalled generic bytes must
                        reject).
                       NAME=evidence: ending-evidence gate canaries
                       (malformed claims must reject; well-formed proves).
  --help               this text
Env overrides: QA_HEADLESS_CHROME_PATH (or PLAYWRIGHT_CHROME_PATH, CHROME_PATH);
  QA_HEADLESS_CASES=<repo-relative .mjs> runs a lane-owned cases module instead
  of tests/headless/cases.mjs (must export a cases array).`;
  console.log(text);
  process.exit(exitCode);
}

function parseArgs(argv) {
  const opts = {
    workers: 4,
    filter: null,
    list: false,
    baseUrl: null,
    out: null,
    game: 1,
    requireEnding: null,
    caseTimeoutMs: null,
    defaultCaseTimeoutMs: DEFAULT_CASE_TIMEOUT_MS,
    caseCleanupMs: 45_000,
    selftest: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[i + 1];
      if (v === undefined) {
        console.error(`Missing value for ${a}`);
        usage(2);
      }
      i += 1;
      return v;
    };
    if (a === '--workers') {
      const n = Number(next());
      if (!Number.isInteger(n) || n < 1 || n > 8) {
        console.error('--workers must be an integer 1..8');
        process.exit(2);
      }
      opts.workers = n;
    } else if (a === '--filter') opts.filter = next();
    else if (a === '--list') opts.list = true;
    else if (a === '--base-url') opts.baseUrl = next().replace(/\/+$/, '');
    else if (a === '--out') opts.out = next();
    else if (a === '--game') {
      const n = Number(next());
      if (!Number.isInteger(n) || !NATIVE_BANK_PROFILES_BY_GAME.has(n)) {
        console.error(`--game must be one of: ${[...NATIVE_BANK_PROFILES_BY_GAME.keys()].join(', ')}`);
        process.exit(2);
      }
      opts.game = n;
    } else if (a === '--require-ending') opts.requireEnding = next();
    else if (a === '--case-timeout-ms') {
      const n = Number(next());
      if (!Number.isFinite(n) || n < CASE_TIMEOUT_MIN_MS) {
        console.error(`--case-timeout-ms must be a number >= ${CASE_TIMEOUT_MIN_MS}`);
        process.exit(2);
      }
      opts.caseTimeoutMs = Math.floor(n);
    } else if (a === '--default-case-timeout-ms') {
      const n = Number(next());
      if (!Number.isFinite(n) || n < CASE_TIMEOUT_MIN_MS) {
        console.error(`--default-case-timeout-ms must be a number >= ${CASE_TIMEOUT_MIN_MS}`);
        process.exit(2);
      }
      opts.defaultCaseTimeoutMs = Math.floor(n);
    } else if (a === '--case-cleanup-ms') {
      const n = Number(next());
      if (!Number.isFinite(n) || n < 10000) {
        console.error('--case-cleanup-ms must be a number >= 10000');
        process.exit(2);
      }
      opts.caseCleanupMs = Math.floor(n);
    } else if (a === '--selftest') opts.selftest = next();
    else if (a === '--help' || a === '-h') usage(0);
    else {
      console.error(`Unknown argument: ${a}`);
      usage(2);
    }
  }
  if (opts.filter !== null) {
    try {
      new RegExp(opts.filter);
    } catch {
      console.error(`--filter is not a valid regex: ${opts.filter}`);
      process.exit(2);
    }
  }
  if (opts.selftest !== null && opts.selftest !== 'media' && opts.selftest !== 'evidence') {
    console.error(`--selftest supports only "media" or "evidence" (got: ${opts.selftest})`);
    process.exit(2);
  }
  return opts;
}

function withTimeout(promise, ms, message) {
  let timer = null;
  const gate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
    timer.unref?.();
  });
  return Promise.race([promise, gate]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function resolveChrome() {
  const fromEnv =
    process.env.QA_HEADLESS_CHROME_PATH ||
    process.env.PLAYWRIGHT_CHROME_PATH ||
    process.env.CHROME_PATH;
  const candidates = [
    fromEnv,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  return { fromEnv: fromEnv || null, candidates };
}

async function fileExists(path) {
  try {
    const info = await stat(path);
    return info.isFile();
  } catch {
    return false;
  }
}

async function findChrome(candidates) {
  for (const c of candidates) {
    if (await fileExists(c)) return c;
  }
  try {
    const { chromium } = await import('playwright-core');
    const pwChrome = chromium.executablePath();
    if (pwChrome && await fileExists(pwChrome)) return pwChrome;
  } catch { /* expected: playwright-core or managed chromium may be absent */ }
  return null;
}

function chromeMissingMessage(candidates) {
  return [
    'No Chrome/Edge executable found. The runner needs real Chromium headless.',
    `Checked: ${candidates.join(' | ')}`,
    'Fix: install Google Chrome, or set QA_HEADLESS_CHROME_PATH to the exact',
    'executable path, e.g. set QA_HEADLESS_CHROME_PATH=C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'Then re-run: npm run qa:headless -- --list',
  ].join('\n');
}

// Static server: actual public/ + src/ (same mapping as scripts/dev-server.mjs)
// plus read-only test fixtures under /__qa/ -> tests/headless/. Localhost only.
// Containment uses realpath on every request so symlink escapes are rejected.
// Media requests are byte-ranged by Chromium (and bypass page.route), so the
// generic file path answers 206/416 via scripts/lib/http-static.mjs streaming.
async function serveQaGenericMime(req, res, urlPath, pubDir) {
  // Runner selftest fixtures only (never product): same audio bytes a
  // generic host (e.g. Sites) would serve as application/octet-stream,
  // plus deterministic negative shapes. Same origin so the real-browser
  // decode probe exercises the exact production classifier path.
  // Negative shapes: corrupt (wrong magic, undecodable), truncated (OggS
  // magic + corrupt body, undecodable — magic alone never verifies),
  // oversized (advertised length above the byte cap, rejected before
  // reading), stall (headers then no body on GET, client must abort at
  // its deadline).
  if (
    urlPath === '/__qa_generic_mime/real.ogg' ||
    urlPath === '/__qa_generic_mime/corrupt.ogg' ||
    urlPath === '/__qa_generic_mime/truncated.ogg' ||
    urlPath === '/__qa_generic_mime/oversized.ogg' ||
    urlPath === '/__qa_generic_mime/stall.ogg'
  ) {
    const loadRealOgg = async () => {
      const preferred = join(pubDir, 'assets', 'audio', '93ed5a5e.ogg');
      try {
        return await readFile(preferred);
      } catch {
        /* expected: missing preferred ogg falls through to sorted fallback */
      }
      const names = (await readdir(join(pubDir, 'assets', 'audio'))).filter((f) => /\.ogg$/i.test(f)).sort();
      if (names.length > 0) {
        return readFile(join(pubDir, 'assets', 'audio', names[0]));
      }
      return null;
    };
    if (urlPath.endsWith('/stall.ogg')) {
      // Stall only the GET body: HEAD still answers headers immediately
      // so header verification stays fast and the stall is proven by the
      // aborted body read, not by a hung HEAD.
      const real = await loadRealOgg().catch(() => null);
      const size = real ? real.length : 275841;
      if (req.method === 'HEAD') {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': size,
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end();
        return true;
      }
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      // Hold the body open; client abort ends this via req close.
      // Server close (sockets destroyed) reaps it if the client never
      // aborts. No body bytes are written.
      await new Promise((resolvePromise) => {
        req.on('close', () => resolvePromise());
      });
      try {
        res.destroy();
      } catch {
        /* expected: response already torn down on client abort */
      }
      return true;
    }
    let data = null;
    let advertisedLength = null;
    if (urlPath.endsWith('/real.ogg')) {
      data = await loadRealOgg().catch(() => null);
      if (!data) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
      return true;
      }
    } else if (urlPath.endsWith('/truncated.ogg')) {
      // Corrupt Ogg shape: valid OggS container magic followed by a
      // deterministic invalid body. A mere 4KB real prefix would still
      // decode (first pages play ~0.16s), so the negative canary needs a
      // body the decoder must reject — proving magic alone never
      // verifies.
      const body = Buffer.alloc(4096);
      body.write('OggS', 0, 'utf8');
      for (let i = 4; i < body.length; i += 1) body[i] = (i * 31 + 7) % 256;
      data = body;
    } else if (urlPath.endsWith('/oversized.ogg')) {
      // Advertised length above the probe/verify byte cap; the body is
      // a short partial so both the advertised-length guard and the
      // truncated body point at rejection.
      data = Buffer.from('OggS-PARTIAL-OVERSIZED-ADVERTISED', 'utf8');
      advertisedLength = MEDIA_DECODE_MAX_BYTES + 1;
    } else {
      data = Buffer.from('NOT-OGG-CORRUPT-BYTES-FOR-QA-SELFTEST-0123456789abcdef', 'utf8');
    }
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': advertisedLength ?? data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
    return true;
  }
  return false;
}

function createStaticServer(realDirs) {
  const { pubDir, srcDir, qaDir, legacyRendererFile, legacyMaskFile } = realDirs;

  function mapUrl(urlPath) {
    if (urlPath === '/' || urlPath === '/index.html') return join(pubDir, 'index.html');
    if (urlPath === '/styles.css') return join(pubDir, 'styles.css');
    if (urlPath === '/manifest.webmanifest') return join(pubDir, 'manifest.webmanifest');
    if (urlPath.startsWith('/icons/') && urlPath.endsWith('.png')) return join(pubDir, urlPath.slice(1));
    if (urlPath === '/favicon.ico') return null; // handled as 204
    if (urlPath.startsWith('/assets/')) return join(pubDir, urlPath.slice(1));
    if (urlPath.startsWith('/assets2/')) return join(pubDir, urlPath.slice(1));
    if (urlPath.startsWith('/assets3/')) return join(pubDir, urlPath.slice(1));
    if (urlPath.startsWith('/assets4/')) return join(pubDir, urlPath.slice(1));
    // P5-DD (H-boot-2 gap): pack-5 staged bytes, same static shape as the
    // other packs. Chromium media range requests bypass page.route, so the
    // cases' /assets5/ transport shim cannot cover them — the server must.
    if (urlPath.startsWith('/assets5/')) return join(pubDir, urlPath.slice(1));
    // [p6-AO] (AJ handoff): pack-6 (회색도시 2) staged bytes, same reason —
    // the product <audio> lane's /assets6/audio/*.mp3 range requests bypass
    // page.route, so QA answers them from disk (206/416 via the generic
    // ranged path below) and the play-lane audio proof needs no inspect proxy.
    if (urlPath.startsWith('/assets6/')) return join(pubDir, urlPath.slice(1));
    if (urlPath === '/tests/helpers/legacy-canvas2d-renderer.js') return legacyRendererFile;
    if (urlPath === '/tests/helpers/legacy-native-mask.js') return legacyMaskFile;
    if (urlPath.startsWith('/src/') && (urlPath.endsWith('.js') || urlPath.endsWith('.mjs'))) {
      return join(resolve(pubDir, '..'), urlPath.slice(1));
    }
    if (urlPath.startsWith('/__qa/')) {
      return join(qaDir, decodeURIComponent(urlPath.slice('/__qa/'.length)));
    }
    return undefined; // not found
  }

  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method not allowed');
        return;
      }
      const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      if (await serveQaGenericMime(req, res, urlPath, pubDir)) return;
      const local = mapUrl(urlPath);
      if (local === undefined || local === null) {
        res.writeHead(local === null ? 204 : 404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(local === null ? undefined : 'Not found');
        return;
      }
      if (local.includes('\0')) throw Object.assign(new Error('Invalid path'), { code: 'EINVAL' });
      // Realpath containment: resolves symlinks, rejects escapes outside the
      // allowlisted real directories. Missing files realpath-reject to 404.
      let real = null;
      try {
        real = await realpath(local);
      } catch {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const allowed = [pubDir, srcDir, qaDir];
      const inside = real === legacyRendererFile || real === legacyMaskFile || allowed.some((d) => real === d || real.startsWith(d + sep));
      if (!inside) throw Object.assign(new Error('Invalid path'), { code: 'EINVAL' });
      await sendStaticFile(req, res, real);
    } catch (error) {
      if (!res.headersSent) {
        const code = error && error.code === 'ENOENT' ? 404 : 400;
        res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Resource unavailable');
      }
    }
  });
  trackServerSockets(server);
  return server;
}

async function realDirs() {
  const pubDir = await realpath(join(ROOT, 'public')).catch(() => resolve(ROOT, 'public'));
  const srcDir = await realpath(join(ROOT, 'src')).catch(() => resolve(ROOT, 'src'));
  const qaDir = await realpath(join(ROOT, 'tests', 'headless')).catch(() =>
    resolve(ROOT, 'tests', 'headless'),
  );
  const legacyRendererFile = await realpath(join(ROOT, 'tests', 'helpers', 'legacy-canvas2d-renderer.js')).catch(() => resolve(ROOT, 'tests', 'helpers', 'legacy-canvas2d-renderer.js'));
  const legacyMaskFile = await realpath(join(ROOT, 'tests', 'helpers', 'legacy-native-mask.js')).catch(() => resolve(ROOT, 'tests', 'helpers', 'legacy-native-mask.js'));
  return { pubDir, srcDir, qaDir, legacyRendererFile, legacyMaskFile };
}

// [p6-HX] Chromium's restricted-port list, taken as DATA from
// net/base/port_util.cc (kRestrictedPorts, chromium main): navigating to one
// of these ports fails with net::ERR_UNSAFE_PORT. server.listen(0) draws
// from the OS ephemeral range, which on the lane machines starts at 1024 —
// inside it sit 17 restricted ports (1719..10080) — so a run sometimes boots
// its dev server on one (seen: 3659) and every case fails in under 2 s.
// listenLocalhost below retries until the port is unrestricted.
const CHROME_RESTRICTED_PORTS = Object.freeze([
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77,
  79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135,
  137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531,
  532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720,
  1723, 2049, 3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669,
  6697, 10080,
]);

function isChromeRestrictedPort(port) {
  return CHROME_RESTRICTED_PORTS.includes(Number(port));
}

function listenLocalhost(server, { maxAttempts = 25 } = {}) {
  return new Promise((resolvePromise, reject) => {
    server.on('error', reject);
    let attempts = 0;
    const attempt = () => {
      attempts += 1;
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
          reject(new Error('Could not determine local server port'));
          return;
        }
        // [p6-HX] A restricted port would fail every navigation with
        // net::ERR_UNSAFE_PORT: close and draw again. Past maxAttempts the
        // last port is returned (today's behaviour — never a new failure).
        if (isChromeRestrictedPort(addr.port) && attempts < maxAttempts) {
          server.close(() => attempt());
          return;
        }
        resolvePromise(`http://127.0.0.1:${addr.port}`);
      });
    };
    attempt();
  });
}

function closeServerBounded(server) {
  return closeTrackedServerBounded(server, SERVER_CLOSE_MS);
}

async function loadCases() {
  const warnings = [];
  let exists = false;
  try {
    const info = await stat(CASES_PATH);
    exists = info.isFile();
  } catch {
    exists = false;
  }
  if (!exists) {
    warnings.push(
      'tests/headless/cases.mjs is absent (scenarios owner has not landed it yet). ' +
        'Runner schema/server/pool paths are still verifiable via --list.',
    );
    return { cases: [], warnings, schemaErrors: [] };
  }
  let mod;
  try {
    mod = await import(`${pathToFileURL(CASES_PATH).href}?t=${Date.now()}`);
  } catch (error) {
    return {
      cases: [],
      warnings,
      schemaErrors: [`cases.mjs failed to import: ${error && error.message ? error.message : String(error)}`],
    };
  }
  if (!mod || !Array.isArray(mod.cases)) {
    return { cases: [], warnings, schemaErrors: ['cases.mjs must export `cases`, an array'] };
  }
  const cases = [];
  const schemaErrors = [];
  const seen = new Set();
  mod.cases.forEach((c, index) => {
    const where = `cases[${index}]`;
    if (!c || typeof c !== 'object') {
      schemaErrors.push(`${where} is not an object`);
      return;
    }
    const problems = [];
    if (typeof c.id !== 'string' || c.id.length === 0) problems.push('id:string required');
    if (typeof c.title !== 'string' || c.title.length === 0) problems.push('title:string required');
    if (typeof c.layer !== 'string' || !LAYERS.has(c.layer)) {
      problems.push(`layer must be one of ${[...LAYERS].join('|')}`);
    }
    if (!Array.isArray(c.tags) || !c.tags.every((t) => typeof t === 'string')) {
      problems.push('tags:string[] required');
    }
    if (typeof c.run !== 'function') problems.push('run:async(ctx)=>details required');
    if (c.timeoutMs !== undefined && (!Number.isInteger(c.timeoutMs) || c.timeoutMs < CASE_TIMEOUT_MIN_MS)) {
      problems.push(`timeoutMs must be an integer >= ${CASE_TIMEOUT_MIN_MS} when present`);
    }
    if (c.contextOptions !== undefined) {
      try {
        resolveContextOptions(c, DEFAULT_CONTEXT_OPTIONS);
      } catch (error) {
        problems.push(`contextOptions invalid: ${errorMessage(error)}`);
      }
    }
    if (c.id && seen.has(c.id)) problems.push(`duplicate id "${c.id}"`);
    if (problems.length > 0) {
      schemaErrors.push(`${where}${c.id ? ` (${c.id})` : ''}: ${problems.join('; ')}`);
      return;
    }
    seen.add(c.id);
    cases.push(c);
  });
  return { cases, warnings, schemaErrors };
}

async function remoteServesQa(baseUrl) {
  try {
    const res = await withTimeout(
      fetch(`${baseUrl}/__qa/cases.mjs`, { method: 'HEAD' }),
      8000,
      'remote /__qa/ probe timed out',
    );
    return res.ok;
  } catch {
    return false;
  }
}

function gitHead() {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

async function walkAllFiles(dirAbs, out, budget) {
  const entries = await readdir(dirAbs, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (out.length >= budget) return;
    const abs = join(dirAbs, e.name);
    if (e.isDirectory()) await walkAllFiles(abs, out, budget);
    else if (e.isFile()) out.push(abs);
  }
}

// Fingerprint scope: full sha256 (not shortened) over everything that defines
// the version under test — src, public shell, asset manifests + media,
// runner + scenarios, package configs. Reports and case artifacts are
// git-ignored and excluded, so the runner never drifts itself.
async function collectFingerprintPaths() {
  const rels = ['package.json', 'package-lock.json', 'scripts/qa-headless.mjs', 'scripts/qa-maintain.mjs'];
  const dirs = [
    join(ROOT, 'src'),
    join(ROOT, 'tests', 'headless'),
    join(ROOT, 'public', 'assets'),
  ];
  for (const d of dirs) {
    const abs = [];
    await walkAllFiles(d, abs, MAX_FINGERPRINT_FILES);
    for (const f of abs) rels.push(f.slice(ROOT.length).replace(/^[/\\]/, '').replace(/\\/g, '/'));
  }
  const pubTop = await readdir(join(ROOT, 'public'), { withFileTypes: true }).catch(() => []);
  for (const e of pubTop) {
    if (e.isFile()) rels.push(`public/${e.name}`);
  }
  return [...new Set(rels)].sort();
}

async function snapshotFingerprints() {
  const paths = await collectFingerprintPaths();
  const out = {};
  for (const rel of paths) {
    try {
      const data = await readFile(join(ROOT, ...rel.split('/')));
      out[rel] = `sha256:${createHash('sha256').update(data).digest('hex')}`;
    } catch {
      out[rel] = 'missing';
    }
  }
  return out;
}

function diffFingerprints(before, after) {
  const changed = [];
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[key] !== after[key]) {
      changed.push({ file: key, before: before[key] ?? 'absent', after: after[key] ?? 'absent' });
    }
  }
  changed.sort((a, b) => (a.file < b.file ? -1 : 1));
  return changed;
}

function uniqueRunId(prefix = 'run') {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${stamp}-${rand}`;
}

// 'all' expands over the SELECTED game pack's native ending-bank range
// (--game 1 => 0..17, --game 2/3 => 0..29, --game 4 => 0..39), driven off
// the pack table, never a hardcoded 0..17.
function parseRequireEnding(raw, game = 1) {
  const endingMax = NATIVE_BANK_PROFILES_BY_GAME.get(game).endingMax;
  if (raw === null || raw === undefined) return { expected: [], label: 'none' };
  if (raw === 'all') {
    return { expected: Array.from({ length: endingMax + 1 }, (_, i) => i), label: 'all' };
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > endingMax) {
    console.error(`--require-ending must be an ending ID 0..${endingMax} (game ${game}) or "all"`);
    process.exit(2);
  }
  return { expected: [n], label: String(n) };
}

function unionSorted(arrays) {
  return [...new Set(arrays.flat())].sort((a, b) => (a > b ? 1 : -1));
}

function asNumberArray(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'number') : [];
}

function asStringArray(value) {
  return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : [];
}

function errorMessage(error) {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message);
  return String(error);
}

// Effective per-case run budget: an explicit --case-timeout-ms overrides
// everything; otherwise the case's declared timeoutMs wins; otherwise the
// fallback default. Declared values below the minimum are ignored here
// (loadCases already reports them as schema errors and drops the case).
function effectiveCaseTimeoutMs(testCase, opts) {
  if (opts && opts.caseTimeoutMs !== null && opts.caseTimeoutMs !== undefined) return opts.caseTimeoutMs;
  if (testCase && Number.isInteger(testCase.timeoutMs) && testCase.timeoutMs >= CASE_TIMEOUT_MIN_MS) {
    return testCase.timeoutMs;
  }
  if (opts && Number.isFinite(opts.defaultCaseTimeoutMs)) return opts.defaultCaseTimeoutMs;
  return DEFAULT_CASE_TIMEOUT_MS;
}

// Case ids become directory names. Sanitize so independent case assertions
// can never rewrite outside the run outDir; dedupe deterministically.
function assignArtifactDirs(selected, outDir) {
  const used = new Set();
  return new Map(
    selected.map((c) => {
      let safe = String(c.id).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
      if (!safe) safe = 'case';
      if (safe.length > 80) safe = safe.slice(0, 80);
      let candidate = safe;
      let n = 2;
      while (used.has(candidate)) {
        candidate = `${safe}-${n}`;
        n += 1;
      }
      used.add(candidate);
      const dir = join(outDir, 'artifacts', candidate);
      const inside = resolve(dir).startsWith(resolve(outDir, 'artifacts') + sep);
      if (!inside) throw new Error(`Unsafe artifact path for case id "${c.id}"`);
      return [c.id, { dir, name: candidate }];
    }),
  );
}

// Ending evidence contract (exact; also documented in docs/HEADLESS_QA.md).
// coverage.endings alone never proves an ending: arbitrary strings such as
// newgame.action='x' / terminal.readback='x' MUST reject. A claimed ending E
// counts as proven only when ALL of the following hold, cross-checked
// against runner-observed state (never case assertions alone):
//  1. details.endingEvidence contains an entry with ending === E, and the
//     entry carries no seeded/mocked/cheat flag.
//  2. entry.newgame.action is a descriptive string (>= 4 chars) AND
//     entry.newgame.trace is an ordered start-newgame trace: >= 2 steps,
//     each {step: non-empty string, t: number} with non-decreasing t, and
//     EVERY step appears in the case's runner-recorded event stream
//     (artifacts/<id>/events.jsonl). The trace must start at the actual
//     new-game action and end at the terminal screen.
//  3. entry.terminal.readback is a string >= 8 chars AND
//     entry.terminal.boundary names the terminal gameplay screen
//     (>= 3 chars, e.g. credits/gameover/newcycle/profile-ending), AND the
//     readback appears verbatim in the runner-captured terminal text
//     (full inspector readback + status, read via page.evaluate only).
//  4. entry.store = {key, path} addresses a localStorage value the runner
//     snapshotted BEFORE (case start) and AFTER (case end) via read-only
//     page.evaluate. The addressed value must be UNSET at start (absent,
//     null, 0, false, '') — a persistently preloaded unlock never counts —
//     and SET (truthy) at end, i.e. newly set during this legally driven
//     run. If the entry declares store.before/store.after, they must
//     deep-equal the runner-observed values.
// The runner never writes to the page or storage: all observations are
// read-only page.evaluate snapshots. No actual proof => INCOMPLETE gate.
function isUnsetStoreValue(value) {
  return value === undefined || value === null || value === false || value === 0 || value === '';
}

function parseStoreRaw(raw) {
  if (raw === undefined) return { present: false, value: undefined };
  try {
    return { present: true, value: JSON.parse(raw) };
  } catch {
    return { present: true, value: raw };
  }
}

function walkStorePath(parsed, path) {
  if (path === '' || path === null || path === undefined) return parsed;
  const parts = String(path).split('.');
  let node = parsed;
  for (const part of parts) {
    if (node === null || typeof node !== 'object' || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

// Native packed-ending bank (exact; also documented in docs/HEADLESS_QA.md).
// PACK-AWARE (registry layouts, docs/MULTI_GAME.md): every real profile
// storage key owns its own bank — `roomofprey.profile` (game 1) holds
// `{endings: [b0, b1, b2]}` (u8 x3, LSB-first; src/game/profile.js +
// src/storage/profile.js) with content endings 0..17; `roomofprey2.profile`
// (game 2) holds u8 x4 with content endings 0..29 (byteIndex = ending >> 3
// in 0..3). Identical bit shape in every pack: byteIndex = ending >> 3,
// mask = 1 << (ending & 7). The claimed BIT is derived from `ending`, never
// from caller truthiness or a caller mask. Generic legacy keys keep the
// strict truthy/unset object behavior; a real profile key always uses its
// own pack's native branch (no field required so current case APIs keep
// working). The choice is driven off store.key, never a global constant.
// Pack-derived from src/game/registry.js. The gate's content-ending range is
// pack.endings.count (0..count-1): game 1 = 18 -> 0..17 (3-byte bank), games
// 2 and 3 = 30 -> 0..29 (4-byte bank). `endings.maxId` is the NATIVE guard
// (larger, e.g. 23/31/29) and is deliberately NOT the gate range. The storage
// format string is the pack's own storage.profileFormat. For games 1/2 these
// derive to exactly the previously hardcoded values (regression-safe); game 3
// (roomofprey3.profile) is now pack-aware instead of unroutable.
const NATIVE_ENDING_ENCODING = 'native-ending-bank';
const NATIVE_ENDING_BANK_BYTES = ROP1_PACK.endings.bankBytes;
const NATIVE_PROFILE_FORMAT = ROP1_PACK.storage.profileFormat;
const NATIVE_PROFILE_VERSION = 1;
const NATIVE_OPTIONS_LEN = 5;
function nativeBankProfile(pack) {
  // Pack 4's native record is 2-bit MSB (src/game/rop4/state4.js
  // ROP4_ENDING_LAYOUT, registry count 40 / bankBytes 11 / maxId 39);
  // packs 1-3 are 1-bit LSB. Branched strictly by pack id so packs 1-3
  // keep byte-identical behavior.
  const twoBit = pack.id === 4;
  // Pack 2 persists SEVEN option bytes (OptMenu_saveFile @0x466b0 `cmp r3,#7`,
  // src/packs/rop2/application/vm.js exportProfile); packs 1/3/4 keep the shared
  // five-option profile shape.
  const optionsLen = pack.id === 2 ? 7 : NATIVE_OPTIONS_LEN;
  return Object.freeze({
    game: pack.id,
    endingMax: pack.endings.count - 1,
    bankBytes: pack.endings.bankBytes,
    format: pack.storage.profileFormat,
    optionsLen,
    bits: twoBit ? 2 : 1,
    order: twoBit ? 'msb' : 'lsb',
  });
}
const NATIVE_BANK_PROFILES = Object.freeze(
  Object.fromEntries(
    [ROP1_PACK, ROP2_PACK, ROP3_PACK, ROP4_PACK].map((pack) => [pack.storage.profileKey, nativeBankProfile(pack)]),
  ),
);
const NATIVE_BANK_PROFILES_BY_GAME = new Map(
  Object.values(NATIVE_BANK_PROFILES).map((profile) => [profile.game, profile]),
);

function isValidNativeBank(value, bankBytes = NATIVE_ENDING_BANK_BYTES) {
  return (
    Array.isArray(value) &&
    value.length === bankBytes &&
    value.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  );
}

function isValidNativeOptions(options, expectedLen = NATIVE_OPTIONS_LEN) {
  if (options === undefined || options === null) return true;
  return (
    Array.isArray(options) &&
    options.length === expectedLen &&
    options.every((v) => Number.isInteger(v))
  );
}

// Accepted envelope mirrors src/storage/profile.js normalizeProfile /
// fromStored + src/game/profile.js importProfile: format absent means a
// legacy core export (core version 1 required); format present must equal
// the storage format with version 1. Omitted/null options normalize to
// defaults; supplied options must be exactly the pack's persisted option
// count (5, or 7 for Pack 2). Unknown extra fields are ignored, as the real
// adapter drops them.
function isAcceptedNativeEnvelope(value, format = NATIVE_PROFILE_FORMAT, optionsLen = NATIVE_OPTIONS_LEN) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.format === undefined) {
    if (value.version !== NATIVE_PROFILE_VERSION) return false;
  } else {
    if (value.format !== format) return false;
    if (value.version !== NATIVE_PROFILE_VERSION) return false;
  }
  return isValidNativeOptions(value.options, optionsLen);
}

function nativeBankOf(parsed, bankProfile = null) {
  if (!parsed.present) return { absent: true };
  const value = parsed.value;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { invalid: true };
  if (!isValidNativeBank(value.endings, bankProfile ? bankProfile.bankBytes : NATIVE_ENDING_BANK_BYTES)) return { invalid: true };
  if (!isAcceptedNativeEnvelope(
    value,
    bankProfile ? bankProfile.format : NATIVE_PROFILE_FORMAT,
    bankProfile ? bankProfile.optionsLen : NATIVE_OPTIONS_LEN,
  )) return { invalid: true };
  return { absent: false, bank: [...value.endings] };
}

function validateEndingEvidence(details, observed) {
  const claimed = asNumberArray(details?.coverage?.endings);
  const raw = details?.endingEvidence;
  const list = Array.isArray(raw) ? raw : [];
  const proven = [];
  const unproven = [];
  if (claimed.length === 0) return { proven, unproven };
  const obs = observed && typeof observed === 'object' ? observed : null;
  for (const ending of claimed) {
    const fail = (reason) => unproven.push({ ending, reason });
    const entry = list.find((e) => e && typeof e === 'object' && e.ending === ending);
    if (!entry) {
      fail('no endingEvidence entry for this ending');
      continue;
    }
    if (entry.seeded === true || entry.mocked === true || entry.cheat === true) {
      fail('evidence carries seeded/mocked/cheat flag');
      continue;
    }
    const newgame = entry.newgame && typeof entry.newgame === 'object' ? entry.newgame : null;
    const action = newgame ? newgame.action : undefined;
    if (typeof action !== 'string' || action.trim().length < 4) {
      fail('evidence.newgame.action must be descriptive (>= 4 chars); arbitrary strings rejected');
      continue;
    }
    const trace = newgame ? newgame.trace : undefined;
    if (!Array.isArray(trace) || trace.length < 2) {
      fail('evidence.newgame.trace must be an ordered start-newgame trace (>= 2 steps)');
      continue;
    }
    let traceOk = true;
    let traceReason = '';
    let lastT = -Infinity;
    for (const step of trace) {
      if (!step || typeof step !== 'object' || typeof step.step !== 'string' || step.step.trim().length === 0 || typeof step.t !== 'number' || !Number.isFinite(step.t)) {
        traceOk = false;
        traceReason = 'trace steps must be {step: non-empty string, t: finite number}';
        break;
      }
      if (step.t < lastT) {
        traceOk = false;
        traceReason = 'trace t values must be non-decreasing (ordered actual trace)';
        break;
      }
      lastT = step.t;
    }
    if (!traceOk) {
      fail(traceReason);
      continue;
    }
    const eventsJson = obs && Array.isArray(obs.eventsJson) ? obs.eventsJson : [];
    const missingStep = trace.map((s) => s.step.trim()).find((name) => !eventsJson.some((line) => String(line).includes(name)));
    if (missingStep !== undefined) {
      fail(`trace step not found in runner-recorded event stream: "${missingStep.slice(0, 120)}"`);
      continue;
    }
    const terminal = entry.terminal && typeof entry.terminal === 'object' ? entry.terminal : null;
    const readback = terminal ? terminal.readback : undefined;
    if (typeof readback !== 'string' || readback.trim().length < 8) {
      fail('evidence.terminal.readback must be substantive (>= 8 chars); arbitrary strings rejected');
      continue;
    }
    const boundary = terminal ? terminal.boundary : undefined;
    if (typeof boundary !== 'string' || boundary.trim().length < 3) {
      fail('evidence.terminal.boundary must name the terminal gameplay screen (e.g. credits/gameover/newcycle)');
      continue;
    }
    const terminalText = obs && typeof obs.terminalText === 'string' ? obs.terminalText : '';
    if (terminalText.length === 0 || !terminalText.includes(readback.trim())) {
      fail('terminal readback not found in runner-observed terminal text (inspector/status snapshot)');
      continue;
    }
    const store = entry.store && typeof entry.store === 'object' ? entry.store : null;
    if (!store || typeof store.key !== 'string' || store.key.length === 0 || typeof store.path !== 'string') {
      fail('evidence.store must be {key: non-empty localStorage key, path: dot-path string}');
      continue;
    }
    if (!obs || obs.storageBefore === null || obs.storageBefore === undefined || obs.storageEnd === null || obs.storageEnd === undefined) {
      fail('runner storage observation unavailable; ending cannot be proven');
      continue;
    }
    // Origin metadata is MANDATORY: both phases must carry successful
    // snapshots taken with the trusted collection method and bound to the
    // runner's canonical expected origin (obs.storageOrigin, passed
    // independently of the snapshots). Mere equality of the two metas is
    // insufficient — two equally wrong origins must not prove. A merely
    // absent origin (originPresent:false, status ok) stays a valid empty
    // baseline and is handled by the per-key logic below.
    const beforeMeta = obs.storageBeforeMeta;
    const endMeta = obs.storageEndMeta;
    const expectedOrigin = obs.storageOrigin;
    const bound =
      typeof expectedOrigin === 'string' && expectedOrigin.length > 0 &&
      beforeMeta && endMeta && typeof beforeMeta === 'object' && typeof endMeta === 'object' &&
      beforeMeta.method === 'context.storageState' && endMeta.method === 'context.storageState' &&
      beforeMeta.status === 'ok' && endMeta.status === 'ok' &&
      beforeMeta.origin === expectedOrigin && endMeta.origin === expectedOrigin;
    if (!bound) {
      fail('storage origin metadata missing/mismatched/unavailable; ending cannot be proven');
      continue;
    }
    if (obs.storageTruncated && (!(store.key in obs.storageBefore) || !(store.key in obs.storageEnd))) {
      fail('storage snapshot truncated; store.key unverifiable');
      continue;
    }
    const declaredEncoding = store.encoding;
    const declaredMask = store.bitMask !== undefined ? store.bitMask : store.mask;
    if (declaredEncoding !== undefined && declaredEncoding !== NATIVE_ENDING_ENCODING) {
      fail(`unknown store.encoding "${String(declaredEncoding).slice(0, 64)}" (only "${NATIVE_ENDING_ENCODING}" supported)`);
      continue;
    }
    const bankProfile = Object.prototype.hasOwnProperty.call(NATIVE_BANK_PROFILES, store.key)
      ? NATIVE_BANK_PROFILES[store.key]
      : null;
    if (declaredEncoding === NATIVE_ENDING_ENCODING && bankProfile === null) {
      fail(`store.encoding "${NATIVE_ENDING_ENCODING}" requires key ${Object.keys(NATIVE_BANK_PROFILES).map((k) => `"${k}"`).join(' or ')}`);
      continue;
    }
    if (bankProfile !== null) {
      if (!Number.isInteger(ending) || ending < 0 || ending > bankProfile.endingMax) {
        fail(`native ending bank requires integer ending 0..${bankProfile.endingMax} (got ${String(ending).slice(0, 32)})`);
        continue;
      }
      // Pack 4 is a 2-bit MSB record (one byte holds endings 4k..4k+3, value
      // 1 = fresh unlock); packs 1-3 are 1-bit LSB. The layout is driven off
      // store.key, never a global constant; the 1-bit path below is
      // byte-identical to before.
      const twoBit = bankProfile.bits === 2 && bankProfile.order === 'msb';
      const byteIndex = twoBit ? ending >> 2 : ending >> 3;
      const fieldShift = twoBit ? 2 * (3 - (ending & 3)) : (ending & 7);
      const fieldMask = twoBit ? 3 : 1;
      const derivedMask = twoBit ? 1 << fieldShift : 1 << (ending & 7);
      const expectedPath = `endings.${byteIndex}`;
      if (store.path !== expectedPath) {
        fail(`native ending bank mismatched path: store.path must be exactly "${expectedPath}" for ending ${ending} (got "${String(store.path).slice(0, 64)}")`);
        continue;
      }
      if (declaredMask !== undefined && declaredMask !== derivedMask) {
        fail(`native ending bank mismatched mask: bitMask must be ${derivedMask} for ending ${ending} (got ${String(declaredMask).slice(0, 32)})`);
        continue;
      }
      const beforeParsed = parseStoreRaw(obs.storageBefore[store.key]);
      const afterParsed = parseStoreRaw(obs.storageEnd[store.key]);
      const beforeBank = nativeBankOf(beforeParsed, bankProfile);
      const afterBank = nativeBankOf(afterParsed, bankProfile);
      if (beforeBank.invalid) {
        fail(`native ending bank unverifiable: start profile has invalid schema/envelope/bank (accepted profile envelope with ${bankProfile.bankBytes} u8 bytes required)`);
        continue;
      }
      if (afterBank.invalid) {
        fail(`native ending bank unverifiable: end profile has invalid schema/envelope/bank (accepted profile envelope with ${bankProfile.bankBytes} u8 bytes required)`);
        continue;
      }
      const beforeField = beforeBank.absent ? 0 : ((beforeBank.bank[byteIndex] >>> fieldShift) & fieldMask);
      if (beforeField !== 0) {
        fail('ending bit already set at case start (persistent preloaded unlock never counts)');
        continue;
      }
      if (afterBank.absent) {
        fail('ending bit not set at case end');
        continue;
      }
      const afterField = (afterBank.bank[byteIndex] >>> fieldShift) & fieldMask;
      // A fresh native unlock records exactly value 1 in its 2-bit field
      // (the in-page expectedEndingBank pins); any other nonzero value is
      // not a proven fresh unlock.
      if (afterField !== 1) {
        fail('ending bit not set at case end');
        continue;
      }
      const beforeByte = beforeBank.absent ? undefined : beforeBank.bank[byteIndex];
      const afterByte = afterBank.bank[byteIndex];
      if (store.before !== undefined && !sameJson(store.before, beforeByte)) {
        fail('declared store.before does not match runner-observed start byte');
        continue;
      }
      if (store.after !== undefined && !sameJson(store.after, afterByte)) {
        fail('declared store.after does not match runner-observed end byte');
        continue;
      }
      proven.push(ending);
      continue;
    }
    const beforeParsed = parseStoreRaw(obs.storageBefore[store.key]);
    const afterParsed = parseStoreRaw(obs.storageEnd[store.key]);
    const before = beforeParsed.present ? walkStorePath(beforeParsed.value, store.path) : undefined;
    const after = afterParsed.present ? walkStorePath(afterParsed.value, store.path) : undefined;
    if (!isUnsetStoreValue(before)) {
      fail('ending bit already set at case start (persistent preloaded unlock never counts)');
      continue;
    }
    if (isUnsetStoreValue(after)) {
      fail('ending bit not set at case end');
      continue;
    }
    if (sameJson(before, after)) {
      fail('ending bit unchanged between case start and end');
      continue;
    }
    if (store.before !== undefined && !sameJson(store.before, before)) {
      fail('declared store.before does not match runner-observed start value');
      continue;
    }
    if (store.after !== undefined && !sameJson(store.after, after)) {
      fail('declared store.after does not match runner-observed end value');
      continue;
    }
    proven.push(ending);
  }
  return { proven, unproven };
}

// Media-abort policy: native BGM changes intentionally cancel the previous
// load, which surfaces as requestfailed net::ERR_ABORTED on a media resource.
// ONLY that exact signal may be classified as an expected cancellation, and
// only after verifying (a) the resource exists (HTTP 200, bounded size) and
// (b) no browser media element carries a MediaError and (c) real Chromium
// AudioContext.decodeAudioData proves the bytes are decodable audio
// (OggS/container + positive duration/channels/sampleRate). A generic
// application/octet-stream is accepted ONLY for an expected audio path with
// successful real decode, and is still reported with the original MIME plus
// a diagnostic warning — extension or magic alone never verifies. Everything
// else — other aborts, script/document/xhr/fetch resources, 404s/5xx,
// network errors, corrupt/undecodable bytes — FAILs.
function isMediaAbortCandidate(failure) {
  return failure.errorText === 'net::ERR_ABORTED' && failure.resourceType === 'media';
}

// Bounded real-decode budgets: fetch + decode of one candidate must settle
// quickly; candidates are rare (usually 0-2 per case) so per-candidate bounds
// keep the case budget intact. 8MB covers real BGM (~0.3MB) with headroom.
// Fetch/decode/close bounds are enforced INSIDE the browser probe (abort +
// stream cap + decode race + bounded close) so a stalled server or hung
// decoder cannot leak work after the outer timeout; the outer withTimeout is
// only final protection.
const MEDIA_DECODE_MAX_BYTES = 8_000_000;
const MEDIA_DECODE_FETCH_TIMEOUT_MS = 15_000;
const MEDIA_DECODE_TIMEOUT_MS = 20_000;
const MEDIA_DECODE_CLOSE_TIMEOUT_MS = 5_000;
const MEDIA_VERIFY_TIMEOUT_MS = 15_000;
const GENERIC_MIME_ALLOWLIST = new Set(['application/octet-stream', 'binary/octet-stream']);
const EXPECTED_AUDIO_EXT_RE = /\.(ogg|oga|opus|mp3|wav)$/i;

function normalizeMime(mime) {
  return String(mime || '').split(';')[0].trim().toLowerCase();
}

function isAudioMime(mime) {
  return normalizeMime(mime).startsWith('audio/');
}

function isGenericOctetMime(mime) {
  return GENERIC_MIME_ALLOWLIST.has(normalizeMime(mime));
}

function isExpectedAudioPath(url) {
  try {
    return EXPECTED_AUDIO_EXT_RE.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

async function verifyMediaResource(url) {
  // Abort-backed attempt: the AbortController actually cancels the Node
  // fetch at the deadline (withTimeout alone would only settle the caller
  // and leave the socket running).
  const attempt = async (method) => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }, MEDIA_VERIFY_TIMEOUT_MS);
    try {
      return await withTimeout(
        fetch(url, { method, signal: ctrl.signal }),
        MEDIA_VERIFY_TIMEOUT_MS + 2_000,
        `media verify ${method} timed out for ${url}`,
      );
    } finally {
      clearTimeout(timer);
    }
  };
  let res = null;
  try {
    res = await attempt('HEAD');
  } catch {
    res = null;
  }
  if (!res || res.status === 405 || res.status === 501) {
    try {
      res = await attempt('GET');
    } catch (error) {
      return { ok: false, fatal: true, reason: `resource fetch failed: ${errorMessage(error).slice(0, 300)}` };
    }
  }
  if (!res) return { ok: false, fatal: true, reason: 'resource fetch failed' };
  const mime = res.headers.get('content-type') || '';
  let contentLength = null;
  const rawLength = res.headers.get('content-length');
  if (rawLength !== null && rawLength !== '') {
    const n = Number(rawLength);
    if (Number.isFinite(n) && n >= 0) contentLength = Math.floor(n);
  }
  try {
    if (res.body) await res.body.cancel();
  } catch {
    // ignore
  }
  if (res.status !== 200) return { ok: false, fatal: true, status: res.status, mime, contentLength, reason: `HTTP ${res.status}` };
  if (contentLength !== null && contentLength > MEDIA_DECODE_MAX_BYTES) {
    return { ok: false, fatal: true, status: res.status, mime, contentLength, reason: `response too large: ${contentLength} bytes` };
  }
  if (!isAudioMime(mime)) {
    // MIME mismatch is NOT fatal here: generic octet-stream on an expected
    // audio path stays eligible for positive real-decoder verification in
    // classifyMediaAborts; transport/size failures above are fatal.
    return { ok: false, fatal: false, status: res.status, mime, contentLength, reason: `non-audio MIME: ${mime || '(missing)'}` };
  }
  return { ok: true, fatal: false, status: res.status, mime, contentLength };
}

// Real-browser proof: fetch the bytes inside the case page context and run
// them through actual Chromium AudioContext.decodeAudioData. Creates a fresh
// AudioContext per probe, closes it in a finally (no leak), touches no game
// state (no DOM writes, no globals, no media elements) — a probe decode via
// page.evaluate, not VM execution of game code. All bounds live INSIDE the
// browser callback: an AbortController deadline cancels a stalled fetch/body,
// the body is consumed through a reader with an incremental byte cap (never
// a single unbounded arrayBuffer), advertised oversized lengths are rejected
// before reading, only exact GET HTTP 200 is accepted (never 206), the
// decode runs in a bounded promise race so finally can execute, and close()
// itself is bounded. The outer withTimeout is only final protection.
async function probeMediaDecodeInBrowser(page, url, overrides = {}) {
  const fetchMs =
    Number.isFinite(overrides.fetchMs) && overrides.fetchMs > 0
      ? Math.floor(overrides.fetchMs)
      : MEDIA_DECODE_FETCH_TIMEOUT_MS;
  const decodeMs =
    Number.isFinite(overrides.decodeMs) && overrides.decodeMs > 0
      ? Math.floor(overrides.decodeMs)
      : MEDIA_DECODE_TIMEOUT_MS;
  const closeMs =
    Number.isFinite(overrides.closeMs) && overrides.closeMs > 0
      ? Math.floor(overrides.closeMs)
      : MEDIA_DECODE_CLOSE_TIMEOUT_MS;
  const outcome = await withTimeout(
    page.evaluate(async ({ targetUrl, maxBytes, fetchDeadlineMs, decodeDeadlineMs, closeDeadlineMs }) => {
      let ctx = null;
      let ctrl = null;
      let fetchTimer = null;
      let reader = null;
      const clearFetchTimer = () => {
        if (fetchTimer) {
          clearTimeout(fetchTimer);
          fetchTimer = null;
        }
      };
      try {
        ctrl = new AbortController();
        fetchTimer = setTimeout(() => {
          try {
            ctrl.abort();
          } catch {
            // ignore
          }
          try {
            if (reader) reader.cancel('decode probe fetch deadline').catch(() => {});
          } catch {
            // ignore
          }
        }, fetchDeadlineMs);
        let fetched = null;
        try {
          fetched = await fetch(targetUrl, { signal: ctrl.signal });
        } catch (fetchError) {
          const aborted = fetchError && fetchError.name === 'AbortError';
          return { ok: false, reason: aborted ? `decode fetch aborted after ${fetchDeadlineMs}ms (stalled or slow)` : `decode fetch failed: ${(fetchError && fetchError.message) || String(fetchError)}`.slice(0, 300) };
        }
        // Exact GET 200 only: partial-content or other statuses never verify.
        if (fetched.status !== 200) {
          try {
            if (fetched.body) await fetched.body.cancel();
          } catch {
            // ignore
          }
          return { ok: false, reason: `decode fetch HTTP ${fetched.status} (exact 200 required)` };
        }
        const advertisedRaw = fetched.headers.get('content-length');
        if (advertisedRaw !== null && advertisedRaw !== '') {
          const advertised = Number(advertisedRaw);
          if (!Number.isFinite(advertised) || advertised < 0) {
            try {
              if (fetched.body) await fetched.body.cancel();
            } catch {
              // ignore
            }
            return { ok: false, reason: `decode fetch invalid content-length "${String(advertisedRaw).slice(0, 32)}"` };
          }
          if (Math.floor(advertised) > maxBytes) {
            try {
              if (fetched.body) await fetched.body.cancel();
            } catch {
              // ignore
            }
            return { ok: false, reason: `decode fetch advertised too large: ${Math.floor(advertised)} bytes`, bytes: Math.floor(advertised) };
          }
          if (Math.floor(advertised) === 0) {
            try {
              if (fetched.body) await fetched.body.cancel();
            } catch {
              // ignore
            }
            return { ok: false, reason: 'decode fetch returned 0 bytes', bytes: 0 };
          }
        }
        if (!fetched.body) {
          return { ok: false, reason: 'decode fetch has no body' };
        }
        // Incremental stream cap: abort/cancel as soon as bytes exceed max.
        reader = fetched.body.getReader();
        const chunks = [];
        let total = 0;
        for (;;) {
          let step = null;
          try {
            step = await reader.read();
          } catch (readError) {
            const aborted = readError && readError.name === 'AbortError';
            return { ok: false, reason: aborted ? `decode fetch aborted after ${fetchDeadlineMs}ms (stalled body)` : `decode body read failed: ${(readError && readError.message) || String(readError)}`.slice(0, 300), bytes: total };
          }
          if (step.done) break;
          const chunk = step.value;
          total += chunk ? chunk.byteLength : 0;
          if (total > maxBytes) {
            try {
              await reader.cancel('decode probe byte cap exceeded');
            } catch {
              // ignore
            }
            return { ok: false, reason: `decode fetch too large: ${total} bytes streamed`, bytes: total };
          }
          if (chunk) chunks.push(chunk);
        }
        clearFetchTimer();
        if (total === 0) return { ok: false, reason: 'decode fetch returned 0 bytes', bytes: 0 };
        const combined = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          combined.set(chunk, offset);
          offset += chunk.byteLength;
        }
        const head = combined.slice(0, 4);
        let magic = '';
        for (const b of head) magic += String.fromCharCode(b);
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return { ok: false, reason: 'AudioContext unavailable', bytes: total, magic };
        ctx = new AudioCtx();
        // Copy: decodeAudioData detaches the passed buffer.
        const buf = combined.buffer.slice(0);
        let decoded = null;
        let decodeTimer = null;
        const decodeTimeout = new Promise((_, reject) => {
          decodeTimer = setTimeout(() => reject(new Error(`decode timed out after ${decodeDeadlineMs}ms`)), decodeDeadlineMs);
        });
        try {
          decoded = await Promise.race([ctx.decodeAudioData(buf), decodeTimeout]);
        } catch (decodeError) {
          return { ok: false, reason: `decodeAudioData rejected: ${(decodeError && decodeError.message) || String(decodeError)}`.slice(0, 300), bytes: total, magic };
        } finally {
          if (decodeTimer) clearTimeout(decodeTimer);
        }
        const duration = decoded ? decoded.duration : 0;
        const channels = decoded ? decoded.numberOfChannels : 0;
        const sampleRate = decoded ? decoded.sampleRate : 0;
        if (!(duration > 0) || !(channels >= 1) || !(sampleRate > 0)) {
          return { ok: false, reason: `decoded but invalid params duration=${duration} channels=${channels} sampleRate=${sampleRate}`, bytes: total, magic, duration, channels, sampleRate };
        }
        return { ok: true, bytes: total, magic, duration, channels, sampleRate };
      } catch (error) {
        return { ok: false, reason: `decode probe failed: ${(error && error.message) || String(error)}`.slice(0, 300) };
      } finally {
        clearFetchTimer();
        if (ctx) {
          try {
            // Bounded close so a hung context cannot leak the probe.
            await Promise.race([
              ctx.close(),
              new Promise((resolve) => setTimeout(resolve, closeDeadlineMs)),
            ]);
          } catch {
            // ignore close errors; probe result already decided
          } finally {
            ctx = null;
          }
        }
      }
    }, { targetUrl: url, maxBytes: MEDIA_DECODE_MAX_BYTES, fetchDeadlineMs: fetchMs, decodeDeadlineMs: decodeMs, closeDeadlineMs: closeMs }),
    fetchMs + decodeMs + closeMs + 10_000,
    `media decode probe timed out for ${url}`,
  );
  if (!outcome || typeof outcome !== 'object') return { ok: false, reason: 'decode probe returned no result' };
  // Container check for Ogg-family paths: real Ogg must start with OggS.
  // The decoder alone is not trusted for container identity; magic alone is
  // not trusted for decodability — both must hold.
  if (outcome.ok && /\.(ogg|oga|opus)$/i.test(url.split('?')[0].split('#')[0])) {
    if (outcome.magic !== 'OggS') {
      return { ...outcome, ok: false, reason: `missing OggS container magic (got "${String(outcome.magic || '').slice(0, 16)}")` };
    }
  }
  return outcome;
}

async function inspectMediaElements(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('audio,video')];
    return els.map((el) => ({
      tag: el.tagName.toLowerCase(),
      src: el.currentSrc || el.getAttribute('src') || '',
      errorCode: el.error ? el.error.code : 0,
      errorMessage: el.error ? el.error.message || '' : '',
      readyState: el.readyState,
      networkState: el.networkState,
    }));
  });
}

async function classifyMediaAborts({ candidates, page, decodeOverrides = {} }) {
  const expected = [];
  const fatal = [];
  if (candidates.length === 0) return { expected, fatal };
  const resourceCache = new Map();
  const decodeCache = new Map();
  let elements = null;
  let elementsError = null;
  try {
    elements = await withTimeout(
      inspectMediaElements(page),
      15000,
      'media element inspection timed out',
    );
  } catch (error) {
    elementsError = errorMessage(error).slice(0, 300);
  }
  const broken = (elements || []).filter((el) => el.errorCode !== 0);
  for (const c of candidates) {
    let check = resourceCache.get(c.url);
    if (!check) {
      try {
        check = await verifyMediaResource(c.url);
      } catch (error) {
        check = { ok: false, reason: errorMessage(error).slice(0, 300) };
      }
      resourceCache.set(c.url, check);
    }
    // No generic skipping of transport/size errors: fatal header state
    // (fetch failure, non-200, oversized) never reaches the browser probe.
    // MIME mismatch (fatal:false) stays eligible for positive decoder proof.
    if (!check || check.fatal === true || check.status !== 200) {
      fatal.push(`${c.method} ${c.url} :: aborted media whose resource verify failed (${check?.reason || check?.status || 'no response'})`);
      continue;
    }
    if (elementsError) {
      fatal.push(`${c.method} ${c.url} :: aborted media, element state unverifiable (${elementsError})`);
      continue;
    }
    if (broken.length > 0) {
      fatal.push(
        `${c.method} ${c.url} :: aborted media with ${broken.length} MediaError element(s) (${broken[0].tag} code ${broken[0].errorCode})`,
      );
      continue;
    }
    const mime = check.mime || '';
    const audioMime = isAudioMime(mime);
    const genericMime = isGenericOctetMime(mime);
    if (!audioMime && !genericMime) {
      fatal.push(`${c.method} ${c.url} :: aborted media with non-audio MIME (${mime || '(missing)'})`);
      continue;
    }
    if (genericMime && !isExpectedAudioPath(c.url)) {
      fatal.push(`${c.method} ${c.url} :: generic MIME (${mime}) for non-audio path — decode not attempted`);
      continue;
    }
    // Real-decoder proof (both paths): audio/* is also decoded so corrupt
    // bytes served with an audio MIME still fail; generic octet-stream is
    // accepted only on successful decode of an expected audio path.
    let decode = decodeCache.get(c.url);
    if (!decode) {
      try {
        decode = await probeMediaDecodeInBrowser(page, c.url, decodeOverrides);
      } catch (error) {
        decode = { ok: false, reason: errorMessage(error).slice(0, 300) };
      }
      decodeCache.set(c.url, decode);
    }
    if (!decode || !decode.ok) {
      fatal.push(`${c.method} ${c.url} :: aborted media whose bytes failed real decode (${decode?.reason || 'no decode result'}; mime=${mime || '(missing)'})`);
      continue;
    }
    if (genericMime) {
      const detail = `OggS container, duration=${Number(decode.duration).toFixed(3)}s channels=${decode.channels} sampleRate=${decode.sampleRate} bytes=${decode.bytes}`;
      expected.push({
        url: c.url,
        reason: 'expected cancellation: native BGM change aborts the prior media load',
        warning: `MIME mismatch (diagnostic, not fatal): served as "${mime}" but verified by real Chromium AudioContext.decodeAudioData (${detail})`,
        verified: {
          http: check.status,
          mime,
          mimeMismatch: true,
          mediaElements: (elements || []).length,
          mediaErrors: 0,
          decode: {
            decoded: true,
            bytes: decode.bytes,
            magic: decode.magic,
            duration: decode.duration,
            channels: decode.channels,
            sampleRate: decode.sampleRate,
          },
        },
      });
    } else {
      expected.push({
        url: c.url,
        reason: 'expected cancellation: native BGM change aborts the prior media load',
        verified: {
          http: check.status,
          mime,
          mediaElements: (elements || []).length,
          mediaErrors: 0,
          decode: {
            decoded: true,
            bytes: decode.bytes,
            magic: decode.magic,
            duration: decode.duration,
            channels: decode.channels,
            sampleRate: decode.sampleRate,
          },
        },
      });
    }
  }
  return { expected, fatal };
}

// Read-only localStorage snapshots via BrowserContext.storageState() (the
// runner never writes to the page or storage). The case page starts at
// about:blank, where a document localStorage read throws SecurityError, so
// the baseline MUST NOT come from page.evaluate: a catch that forges an
// empty map would let an unobserved baseline prove a 0->1 transition.
// Instead both snapshots select the exact expected origin
// (scheme/host/port from baseUrl, never substring/hostname-only/first-entry)
// from the context snapshot. Values stay raw strings; the evidence
// validator JSON-parses and walks store paths itself. Bounded at 1MB total
// with an explicit truncation flag so a cut snapshot can never silently
// verify a store key. Any unavailable/malformed/timeout read keeps data
// null (never {}) with explicit status metadata, and null observations can
// never prove an ending.
const STORAGE_SNAPSHOT_BUDGET = 1_000_000;
const STORAGE_SNAPSHOT_TIMEOUT_MS = 15_000;
const TERMINAL_INSPECTOR_FULL = 200_000;
const TERMINAL_INSPECTOR_EXCERPT = 10_000;
const EVENTS_LOG_READ_CAP = 20_000;

function applyStorageBudget(data) {
  const capped = {};
  let total = 0;
  let truncated = false;
  for (const [key, value] of Object.entries(data)) {
    const size = key.length + (value === null ? 0 : String(value).length);
    if (total + size > STORAGE_SNAPSHOT_BUDGET) {
      truncated = true;
      break;
    }
    capped[key] = value;
    total += size;
  }
  return { data: capped, truncated };
}

// Pure exact-origin selection over a storageState() result. EVERY record is
// validated before any absence claim: malformed records (null, non-object,
// missing/non-string origin, non-array localStorage, non-string entry
// names/values) are snapshot errors, never observed absence. Zero exact
// matches is a valid observed absence (originPresent:false). Duplicate
// exact-origin records are ambiguous; duplicate key names inside the target
// record are ambiguous too — a later entry must never overwrite an observed
// (possibly unlocked) value.
function selectOriginStorage(state, expectedOrigin) {
  if (!state || typeof state !== 'object' || !Array.isArray(state.origins)) {
    return { ok: false, reason: 'malformed storageState (origins not an array)' };
  }
  for (const record of state.origins) {
    if (!record || typeof record !== 'object' || typeof record.origin !== 'string') {
      return { ok: false, reason: 'malformed origin record (string origin required)' };
    }
    if (!Array.isArray(record.localStorage)) {
      return { ok: false, reason: `malformed origin storage for ${record.origin} (localStorage not an array)` };
    }
    for (const entry of record.localStorage) {
      if (!entry || typeof entry !== 'object' || typeof entry.name !== 'string' || typeof entry.value !== 'string') {
        return { ok: false, reason: `malformed localStorage entry for ${record.origin} (name/value strings required)` };
      }
    }
  }
  const hits = state.origins.filter((o) => o.origin === expectedOrigin);
  if (hits.length > 1) {
    return { ok: false, reason: `duplicate exact-origin entries for ${expectedOrigin}` };
  }
  if (hits.length === 0) {
    return { ok: true, data: {}, originPresent: false };
  }
  const seen = new Set();
  for (const entry of hits[0].localStorage) {
    if (seen.has(entry.name)) {
      return { ok: false, reason: `duplicate localStorage key "${entry.name}" for ${expectedOrigin}` };
    }
    seen.add(entry.name);
  }
  const data = {};
  for (const entry of hits[0].localStorage) {
    data[entry.name] = entry.value;
  }
  return { ok: true, data, originPresent: true };
}

async function captureContextStorage(context, expectedOrigin) {
  const at = new Date().toISOString();
  const base = { method: 'context.storageState', origin: expectedOrigin ?? null, at };
  if (!expectedOrigin || expectedOrigin === 'null') {
    return { ...base, data: null, truncated: false, originPresent: false, status: 'unavailable', error: 'opaque or missing expected origin' };
  }
  let state = null;
  try {
    state = await withTimeout(
      context.storageState(),
      STORAGE_SNAPSHOT_TIMEOUT_MS,
      'context.storageState timed out',
    );
  } catch (error) {
    return { ...base, data: null, truncated: false, originPresent: false, status: 'unavailable', error: errorMessage(error).slice(0, 300) };
  }
  const selected = selectOriginStorage(state, expectedOrigin);
  if (!selected.ok) {
    return { ...base, data: null, truncated: false, originPresent: false, status: 'error', error: selected.reason };
  }
  const capped = applyStorageBudget(selected.data);
  return { ...base, data: capped.data, truncated: capped.truncated, originPresent: selected.originPresent, status: 'ok' };
}

async function readEventsLog(artifactDir) {
  try {
    const text = await readFile(join(artifactDir, 'events.jsonl'), 'utf8');
    return text.split('\n').filter((line) => line.length > 0).slice(-EVENTS_LOG_READ_CAP);
  } catch {
    return [];
  }
}

async function captureFailureArtifacts({ page, context, artifactDir, error, traceStarted }) {
  const artifacts = {};
  const save = async (name, fn) => {
    try {
      const rel = await fn();
      if (rel) artifacts[name] = rel;
    } catch (artifactError) {
      artifacts[`${name}Error`] = errorMessage(artifactError).slice(0, 500);
    }
  };
  await save('pagePng', async () => {
    const p = join(artifactDir, 'page.png');
    await withTimeout(page.screenshot({ path: p }), 20000, 'page screenshot timed out');
    return 'page.png';
  });
  await save('canvasPng', async () => {
    const canvas = page.locator('#game');
    if ((await canvas.count()) === 0) return null;
    const p = join(artifactDir, 'canvas.png');
    await withTimeout(canvas.screenshot({ path: p }), 20000, 'canvas screenshot timed out');
    return 'canvas.png';
  });
  await save('dom.txt', async () => {
    const html = await withTimeout(
      page.evaluate(() => document.documentElement.outerHTML),
      15000,
      'DOM capture timed out',
    );
    const p = join(artifactDir, 'dom.txt');
    await writeFile(p, String(html).slice(0, 200_000), 'utf8');
    return 'dom.txt';
  });
  await save('inspector.txt', async () => {
    const text = await withTimeout(
      page.evaluate(() => {
        const root = document.querySelector('#inspector');
        if (!root) return '(no #inspector element)';
        const pre = root.querySelector('pre');
        return (pre ? pre.innerText : root.innerText || root.textContent || '').slice(0, 50_000);
      }),
      15000,
      'inspector capture timed out',
    );
    const p = join(artifactDir, 'inspector.txt');
    await writeFile(p, String(text), 'utf8');
    return 'inspector.txt';
  });
  await save('error.json', async () => {
    const payload = {
      message: errorMessage(error).slice(0, 4000),
      stack: error && error.stack ? String(error.stack).slice(0, 8000) : null,
    };
    const p = join(artifactDir, 'error.json');
    await writeFile(p, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    return 'error.json';
  });
  if (traceStarted) {
    await save('trace.zip', async () => {
      const p = join(artifactDir, 'trace.zip');
      await withTimeout(context.tracing.stop({ path: p }), 20000, 'trace stop timed out');
      return 'trace.zip';
    });
  }
  return artifacts;
}

function harnessFailEntry(testCase, message, startOffsetMs) {
  const stamp = new Date().toISOString();
  return {
    id: testCase.id,
    title: testCase.title,
    layer: testCase.layer,
    tags: testCase.tags,
    status: 'FAIL',
    startTime: stamp,
    endTime: stamp,
    elapsedMs: 0,
    startOffsetMs,
    contextOptions: null,
    details: null,
    coverage: { maps: [], endings: [], features: [] },
    endingEvidence: { proven: [], unproven: [] },
    failure: `harness: ${message}`,
    eventCount: 0,
    eventsTail: [],
    eventsPath: null,
    observationsPath: null,
    storagePath: null,
    terminalInspectorPath: null,
    pageErrors: [],
    consoleErrors: [],
    requestFailures: [],
    httpErrors: [],
    expectedMediaCancellations: [],
    artifacts: {},
  };
}

async function runSingleCase({ browser, testCase, artifactDir, baseUrl, caseTimeoutMs, caseCleanupMs, startedOffset }) {
  const startTime = new Date().toISOString();
  const startMono = Date.now();
  const state = { abandoned: false };
  const eventsPath = join(artifactDir, 'events.jsonl');
  let eventCount = 0;
  const eventTail = [];
  const record = (event) => {
    const stamped = { t: Date.now() - startMono };
    if (event && typeof event === 'object' && !Array.isArray(event)) Object.assign(stamped, event);
    else stamped.value = event;
    eventCount += 1;
    eventTail.push(stamped);
    if (eventTail.length > EVENT_TAIL_KEEP) eventTail.shift();
    try {
      appendFileSync(eventsPath, `${JSON.stringify(stamped)}\n`, 'utf8');
    } catch {
      // Filesystem failures must never break the case itself.
    }
  };
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  const httpErrors = [];
  let context = null;
  let page = null;
  let traceStarted = false;
  let status = 'PASS';
  let details = null;
  let failure = null;
  let expectedMediaCancellations = [];
  let endingEvidence = { proven: [], unproven: [] };
  let observationsPath = null;
  let storagePath = null;
  let terminalInspectorPath = null;
  // Runner-observed ending-proof state (read-only snapshots, never injected).
  // storageBefore/storageEnd are raw-string maps or null. Null means the
  // read was unavailable and can never prove an ending (never forged to {}).
  let storageBefore = null;
  let storageEnd = null;
  let storageTruncated = false;
  let storageOrigin = null;
  let storageBeforeMeta = null;
  let storageEndMeta = null;
  let terminalFullText = '';
  // Effective per-case browser context options (defaults merged with the
  // case-declared allowlisted subset; validated in loadCases, resolved here
  // so the recorded value is exactly what the context was created with).
  let effectiveContextOptions = null;
  const caseAbort = new AbortController();

  const runBody = async () => {
    effectiveContextOptions = resolveContextOptions(testCase, DEFAULT_CONTEXT_OPTIONS);
    await mkdir(artifactDir, { recursive: true });
    // Fresh context per case: isolated localStorage/cookies, never shared.
    context = await browser.newContext(effectiveContextOptions);
    try {
      await context.tracing.start({ screenshots: true, snapshots: true });
      traceStarted = true;
    } catch {
      traceStarted = false;
    }
    page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(errorMessage(error).slice(0, 2000)));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 2000));
    });
    page.on('requestfailed', (request) => {
      const failureInfo = request.failure();
      requestFailures.push({
        method: request.method(),
        url: request.url(),
        errorText: failureInfo?.errorText || 'failed',
        resourceType: request.resourceType(),
      });
    });
    page.on('response', (response) => {
      const code = response.status();
      if (code >= 400 && !response.url().endsWith(FAVICON_SUFFIX)) {
        httpErrors.push(`${code} ${response.url()}`.slice(0, 1000));
      }
    });

    record({ type: 'case-start', case: testCase.id, layer: testCase.layer, baseUrl, contextOptions: effectiveContextOptions });
    // Clean-starting profile observation: snapshot the exact expected
    // origin BEFORE the case drives anything, so ending bits must be newly
    // set, never preloaded. Read-only context API (no navigation, no page
    // document read, no writes); an unavailable read stays null and is
    // recorded, never fatal here — but it can never prove an ending later.
    try {
      storageOrigin = new URL(baseUrl).origin;
    } catch {
      storageOrigin = null;
    }
    {
      const snap = await captureContextStorage(context, storageOrigin);
      const { data, ...meta } = snap;
      storageBeforeMeta = meta;
      if (snap.status === 'ok') {
        storageBefore = data;
        if (snap.truncated) {
          storageTruncated = true;
          record({ type: 'harness-warning', message: 'start storage snapshot truncated at 1MB budget' });
        }
      } else {
        storageBefore = null;
        record({ type: 'harness-warning', message: `start storage snapshot unavailable: ${(snap.error || snap.status).slice(0, 200)}` });
      }
    }
    const ctx = { page, context, baseUrl, artifactDir, record, signal: caseAbort.signal };
    const runPromise = testCase.run(ctx);
    // If the overall budget fires first, this noop handler detaches the late
    // settlement so it cannot reject unhandled or affect other cases.
    runPromise.then(
      () => {},
      () => {},
    );
    try {
      details = await withTimeout(
        runPromise,
        caseTimeoutMs,
        `Case run() exceeded ${caseTimeoutMs}ms (bounded per-case run budget)`,
      );
    } catch (error) {
      caseAbort.abort(error);
      throw error;
    }
    if (details !== null && (typeof details !== 'object' || Array.isArray(details))) {
      throw new Error('Case run() must resolve to a details object (or throw on failure)');
    }
    details = details || {};
  };

  const cleanupBody = async () => {
    // Terminal observation persisted for every case (pass or fail). The full
    // inspector text is kept (up to 200k) for ending-readback matching so
    // the profile is never lost to excerpt truncation; observations.json
    // keeps only a bounded excerpt plus artifact paths.
    let terminal = { url: null, title: null, status: null, inspector: null };
    try {
      terminal = await withTimeout(
        (async () => {
          const inspectorFull = await page.evaluate(() => {
            const root = document.querySelector('#inspector');
            if (!root) return '(no #inspector element)';
            const pre = root.querySelector('pre');
            return pre ? pre.innerText : root.innerText || root.textContent || '';
          });
          const statusEl = await page.evaluate(
            () => document.getElementById('status')?.textContent?.slice(0, 2000) ?? null,
          );
          return {
            url: page.url(),
            title: await page.title(),
            status: statusEl,
            inspectorFull: String(inspectorFull).slice(0, TERMINAL_INSPECTOR_FULL),
          };
        })(),
        20000,
        'terminal observation timed out',
      );
      terminalFullText = `${terminal.inspectorFull || ''}\n${terminal.status || ''}\n${terminal.title || ''}`;
      terminal = {
        url: terminal.url,
        title: terminal.title,
        status: terminal.status,
        inspector: (terminal.inspectorFull || '').slice(0, TERMINAL_INSPECTOR_EXCERPT),
      };
    } catch (error) {
      terminal = { url: null, title: null, status: null, inspector: null, error: errorMessage(error).slice(0, 300) };
      terminalFullText = '';
    }
    // End-of-run storage snapshot (same read-only context API and exact
    // origin as the baseline; never a different-origin store). Unavailable
    // stays null and is recorded; it can never prove an ending later.
    if (context) {
      const snap = await captureContextStorage(context, storageOrigin);
      const { data, ...meta } = snap;
      storageEndMeta = meta;
      if (snap.status === 'ok') {
        storageEnd = data;
        if (snap.truncated) {
          storageTruncated = true;
          record({ type: 'harness-warning', message: 'end storage snapshot truncated at 1MB budget' });
        }
      } else {
        storageEnd = null;
        record({ type: 'harness-warning', message: `end storage snapshot unavailable: ${(snap.error || snap.status).slice(0, 200)}` });
      }
    }
    try {
      terminalInspectorPath = 'terminal-inspector.txt';
      await writeFile(join(artifactDir, terminalInspectorPath), terminalFullText.slice(0, TERMINAL_INSPECTOR_FULL), 'utf8');
    } catch {
      terminalInspectorPath = null;
    }
    try {
      storagePath = 'storage.json';
      await writeFile(
        join(artifactDir, storagePath),
        `${JSON.stringify({ before: storageBefore, end: storageEnd, truncated: storageTruncated, origin: storageOrigin, beforeMeta: storageBeforeMeta, endMeta: storageEndMeta }, null, 2)}\n`,
        'utf8',
      );
    } catch {
      storagePath = null;
    }
    const observations = {
      start: { case: testCase.id, layer: testCase.layer, baseUrl, startTime },
      end: { ...terminal, endTime: new Date().toISOString() },
      storagePath,
      terminalInspectorPath,
      storageTruncated,
      storage: {
        origin: storageOrigin,
        method: 'context.storageState',
        before: storageBeforeMeta ? { status: storageBeforeMeta.status, originPresent: storageBeforeMeta.originPresent, error: storageBeforeMeta.error ?? null } : null,
        end: storageEndMeta ? { status: storageEndMeta.status, originPresent: storageEndMeta.originPresent, error: storageEndMeta.error ?? null } : null,
      },
    };
    try {
      observationsPath = 'observations.json';
      await writeFile(join(artifactDir, observationsPath), `${JSON.stringify(observations, null, 2)}\n`, 'utf8');
    } catch {
      observationsPath = null;
    }
    record({ type: 'case-end', url: terminal.url, title: terminal.title });

    // Split request failures: exact media ERR_ABORTED candidates go through
    // verification; everything else stays fatal.
    const fatalRequestFailures = [];
    const mediaCandidates = [];
    for (const f of requestFailures) {
      const line = `${f.method} ${f.url} :: ${f.errorText} [${f.resourceType}]`.slice(0, 1000);
      if (isMediaAbortCandidate(f)) mediaCandidates.push(f);
      else fatalRequestFailures.push(line);
    }
    const { expected, fatal } = await classifyMediaAborts({ candidates: mediaCandidates, page });
    expectedMediaCancellations = expected;
    for (const e of expected) {
      record({ type: 'media-expected-cancellation', url: e.url, reason: e.reason, verified: e.verified });
    }
    const fatalMedia = fatal;

    // Any unhandled game error or missing essential asset fails the case:
    // captured signals are never swallowed into a pass.
    const captured = [...pageErrors, ...consoleErrors, ...fatalRequestFailures, ...fatalMedia, ...httpErrors];
    if (captured.length > 0) {
      throw new Error(
        `Captured ${captured.length} error signal(s) during run: ${captured.slice(0, 3).join(' || ').slice(0, 1000)}`,
      );
    }
  };

  const closeBody = async () => {
    if (traceStarted && context) {
      try {
        await withTimeout(context.tracing.stop(), 15000, 'trace stop timed out');
      } catch {
        // Discard-only stop; never masks the case result.
      } finally {
        traceStarted = false;
      }
    }
    if (page) {
      try {
        await withTimeout(page.close(), 10000, 'page close timed out');
      } catch {
        // ignore
      } finally {
        page = null;
      }
    }
    if (context) {
      try {
        // Guaranteed termination: a context that will not close is abandoned
        // after the bound; the run-level browser close reaps it.
        await withTimeout(context.close(), 15000, 'context close timed out');
      } catch (error) {
        record({ type: 'harness-warning', message: `context close exceeded bound: ${errorMessage(error).slice(0, 200)}` });
      } finally {
        context = null;
      }
    }
  };

  // Abandonment trigger for run+cleanup. Firing it does NOT end the case's
  // wall clock: failure artifacts may spend the cleanup budget again and
  // closeBody again (run + 3*cleanup + slack worst case, which the
  // maintenance outer bound covers). Late settlements are detached below.
  const overallMs = caseTimeoutMs + caseCleanupMs + OVERALL_SLACK_MS;
  try {
    await withTimeout(
      (async () => {
        // Terminal observations and media verification run even when run()
        // throws, so failure evidence is complete; the FIRST failure wins.
        try {
          await runBody();
        } catch (error) {
          status = 'FAIL';
          failure = error;
        }
        if (!state.abandoned) {
          try {
            await withTimeout(
              cleanupBody(),
              caseCleanupMs,
              `Case cleanup/artifacts exceeded ${caseCleanupMs}ms (bounded cleanup budget)`,
            );
          } catch (error) {
            record({ type: 'harness-cleanup', message: errorMessage(error).slice(0, 500) });
            if (status === 'PASS') {
              status = 'FAIL';
              failure = error;
            }
          }
        }
        if (state.abandoned) throw new Error('case abandoned after budget timeout');
      })(),
      overallMs,
      `Case exceeded overall budget of ${overallMs}ms (run ${caseTimeoutMs}ms + cleanup ${caseCleanupMs}ms)`,
    );
  } catch (error) {
    status = 'FAIL';
    if (!failure) failure = error;
    state.abandoned = true;
    caseAbort.abort(error);
    record({ type: 'harness-case-timeout', message: errorMessage(error).slice(0, 500) });
  }

  // Failure artifacts are bounded by the cleanup budget remainder: each
  // capture carries its own timeout and failures are recorded, not thrown.
  let artifacts = {};
  if (status === 'FAIL' && page && context) {
    try {
      artifacts = await withTimeout(
        captureFailureArtifacts({ page, context, artifactDir, error: failure, traceStarted }),
        caseCleanupMs,
        'failure artifact capture exceeded cleanup budget',
      );
      traceStarted = false; // stopped inside capture
    } catch (error) {
      record({ type: 'harness-warning', message: `artifact capture bounded: ${errorMessage(error).slice(0, 200)}` });
      artifacts = {};
    }
  }
  try {
    await withTimeout(closeBody(), caseCleanupMs, 'case close exceeded cleanup budget');
  } catch (error) {
    record({ type: 'harness-warning', message: `case close bounded: ${errorMessage(error).slice(0, 200)}` });
    traceStarted = false;
    page = null;
    context = null;
  }

  if (status === 'PASS') {
    // Ending proof is validated against runner-observed state: the full
    // recorded event stream, the before/after storage snapshots, and the
    // full terminal text. Case strings alone prove nothing.
    const observed = {
      eventsJson: await readEventsLog(artifactDir),
      storageOrigin,
      storageBefore,
      storageEnd,
      storageTruncated,
      storageBeforeMeta,
      storageEndMeta,
      terminalText: terminalFullText,
    };
    endingEvidence = validateEndingEvidence(details, observed);
  }

  const flatRequestFailures = requestFailures.map((f) =>
    `${f.method} ${f.url} :: ${f.errorText} [${f.resourceType}]`.slice(0, 1000),
  );
  const endMono = Date.now();
  return {
    id: testCase.id,
    title: testCase.title,
    layer: testCase.layer,
    tags: testCase.tags,
    status,
    startTime,
    endTime: new Date().toISOString(),
    elapsedMs: endMono - startMono,
    startOffsetMs: startedOffset,
    runBudgetMs: caseTimeoutMs,
    contextOptions: effectiveContextOptions,
    details: status === 'PASS' ? details : null,
    coverage:
      status === 'PASS'
        ? {
            maps: asNumberArray(details?.coverage?.maps),
            endings: asNumberArray(details?.coverage?.endings),
            features: asStringArray(details?.coverage?.features),
          }
        : { maps: [], endings: [], features: [] },
    endingEvidence,
    failure: failure ? errorMessage(failure).slice(0, 4000) : null,
    eventCount,
    eventsTail: eventTail.slice(-EVENT_TAIL_KEEP),
    eventsPath: 'events.jsonl',
    observationsPath,
    storagePath,
    terminalInspectorPath,
    pageErrors: pageErrors.slice(0, 50),
    consoleErrors: consoleErrors.slice(0, 50),
    requestFailures: flatRequestFailures.slice(0, 50),
    httpErrors: httpErrors.slice(0, 50),
    expectedMediaCancellations,
    artifacts,
  };
}

function renderMarkdown(report) {
  const lines = [];
  lines.push('# Headless QA report');
  lines.push('');
  lines.push(`- run: \`${report.runId}\``);
  lines.push(`- started: ${report.startedAt} (elapsed ${report.elapsedMs}ms)`);
  lines.push(`- git HEAD: \`${report.gitHead}\``);
  lines.push(`- baseUrl: ${report.baseUrl}${report.remote ? ' (remote read-only smoke)' : ' (local isolated server)'}`);
  lines.push(`- workers: requested ${report.workersRequested}, max observed active ${report.maxObservedActiveCases}`);
  lines.push(`- case run budgets: override=${report.caseTimeoutMsOverride ?? 'none'} default=${report.defaultCaseTimeoutMs} (per-case runBudgetMs in JSON caseBudgets/results)`);
  lines.push(`- status: **${report.status}**`);
  lines.push(`- fullPlaythroughVerified: **${report.fullPlaythroughVerified}**`);
  if (report.modelConsistencyVerified !== undefined) {
    lines.push(`- modelConsistencyVerified: **${report.modelConsistencyVerified}** (game-2 fast lane is a VM model-consistency lock, never a full-playthrough proof)`);
    lines.push(`- realInputVerified: **${report.realInputVerified}** (true only with an \`inputLayer === 'canvas-input'\` tag on every claimed ending)`);
    lines.push(`- nativeStartVerified: **${report.nativeStartVerified}** (true only when a case started without \`?inspect=1\`)`);
    lines.push(`- pack-2 ending proof: **${report.provenEndingCount} proven of ${report.requestedEndingCount} requested**`);
  }
  if (report.pack4EndingProof !== undefined && report.pack4EndingProof !== null) {
    lines.push(`- pack-4 ending proof: **${report.pack4EndingProof.provenCount} proven of ${report.pack4EndingProof.requestedCount} requested** (op111 site-arrival walks, never full-playthrough proof; fullPlaythroughVerified stays false by design)`);
  }
  lines.push('');
  lines.push('## Cases');
  lines.push('');
  if (report.results.length === 0) lines.push('(no cases ran)');
  for (const r of report.results) {
    lines.push(`- ${r.status} \`${r.id}\` [${r.layer}] ${r.title} (${r.elapsedMs}ms of ${r.runBudgetMs ?? '?'}ms budget)`);
    lines.push(`  - contextOptions: ${JSON.stringify(r.contextOptions ?? null)}`);
    lines.push(`  - events: ${r.eventCount} (tail in JSON; full stream: artifacts/<id>/events.jsonl)`);
    if (r.status === 'FAIL') {
      lines.push(`  - failure: ${r.failure || 'unknown'}`);
      const names = Object.keys(r.artifacts || {});
      if (names.length > 0) lines.push(`  - artifacts: ${names.join(', ')}`);
    }
    if ((r.expectedMediaCancellations || []).length > 0) {
      lines.push(`  - expected media cancellations: ${r.expectedMediaCancellations.length} (verified, see JSON)`);
    }
  }
  if (report.skipped.length > 0) {
    lines.push('');
    lines.push('## Skipped (not counted as pass)');
    lines.push('');
    for (const s of report.skipped) lines.push(`- SKIP \`${s.id}\`: ${s.reason}`);
  }
  if (report.schemaErrors.length > 0) {
    lines.push('');
    lines.push('## Schema errors');
    lines.push('');
    for (const e of report.schemaErrors) lines.push(`- ${e}`);
  }
  lines.push('');
  lines.push('## Coverage');
  lines.push('');
  const gateBank = NATIVE_BANK_PROFILES_BY_GAME.get(report.game) ?? NATIVE_BANK_PROFILES_BY_GAME.get(1);
  lines.push(`- ending-bank game: ${gateBank.game} (key ${Object.keys(NATIVE_BANK_PROFILES).find((k) => NATIVE_BANK_PROFILES[k] === gateBank)}, endings 0..${gateBank.endingMax}, ${gateBank.bankBytes}-byte bank)`);
  lines.push(`- required endings: ${report.expectedEndings.length > 0 ? report.expectedEndings.join(', ') : '(none requested)'}`);
  lines.push(`- observed endings (browser-live PASS + evidence only): ${report.observedEndingsLive.length > 0 ? report.observedEndingsLive.join(', ') : '(none)'}`);
  if (report.endingsWithoutEvidence.length > 0) {
    lines.push('- endings claimed without valid evidence (NOT counted):');
    for (const u of report.endingsWithoutEvidence) {
      lines.push(`  - ending ${u.ending} in \`${u.caseId}\`: ${u.reason}`);
    }
  }
  if (Array.isArray(report.unreachableEndings) && report.unreachableEndings.length > 0) {
    lines.push('- excluded endings (driver door-verb audit, named, NOT counted as proven):');
    for (const u of report.unreachableEndings) {
      lines.push(`  - ending ${u.ending}: unreachable: ${u.tags.join(' + ')} (${u.cases.join(', ')})`);
    }
  }
  lines.push(`- observed maps (browser-live PASS only): ${report.observedMapsLive.length > 0 ? report.observedMapsLive.join(', ') : '(none)'}`);
  lines.push(`- observed features (browser-live PASS only): ${report.observedFeaturesLive.length > 0 ? report.observedFeaturesLive.join(', ') : '(none)'}`);
  if (Array.isArray(report.unreachableEndings)) {
    lines.push(`- observed input layers (browser-live PASS game-2 cases): ${[...new Set(Object.values(report.inputLayersByCase ?? {}).filter((v) => typeof v === 'string'))].join(', ') || '(none tagged)'}`);
  }
  if (report.status === 'INCOMPLETE') lines.push(`- gate note: ${report.gateNote}`);
  lines.push('');
  lines.push('## Source fingerprints (drift gate)');
  lines.push('');
  lines.push(`- before: ${report.fingerprints.count} files hashed (sha256, full)`);
  if (report.drift.length === 0) lines.push('- drift: none (before == after)');
  else {
    lines.push(`- drift: ${report.drift.length} file(s) changed during the run => INCOMPLETE`);
    for (const d of report.drift.slice(0, 100)) lines.push(`  - ${d.file}`);
    if (report.drift.length > 100) lines.push(`  - ... and ${report.drift.length - 100} more (see JSON)`);
  }
  if (report.harnessWarnings.length > 0) {
    lines.push('');
    lines.push('## Harness warnings');
    lines.push('');
    for (const w of report.harnessWarnings) lines.push(`- ${w}`);
  }
  lines.push('');
  lines.push('## Concurrency proof');
  lines.push('');
  lines.push(`- maxObservedActiveCases: ${report.maxObservedActiveCases}`);
  lines.push(`- planned: ${report.plannedIds.length}, completed: ${report.completedIds.length}`);
  if (report.missingIds.length > 0) lines.push(`- missing (harness FAIL): ${report.missingIds.join(', ')}`);
  for (const r of report.results) {
    lines.push(`- \`${r.id}\`: startOffsetMs=${r.startOffsetMs} elapsedMs=${r.elapsedMs}`);
  }
  lines.push('');
  lines.push('Evidence split: this runner report covers orchestration only. Unit/model evidence lives in');
  lines.push('`node --test` suites; fixture evidence is marked per-case `layer`; only `browser-live`');
  lines.push('PASS routes with valid ending evidence count as actual browser route evidence.');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

// Runner self-test: ending-evidence gate canaries. Pure validator checks,
// no browser needed. Legacy generic shapes (fabricated 'x' strings, missing
// store/trace/boundary, preloaded unlocks, untraced steps, unread readbacks,
// seeded flags, non-ordered traces, declared-store mismatches, unset end
// bits) MUST reject; a well-formed claim against matching runner-observed
// state MUST prove; empty endings MUST stay safe and empty. Native packed
// bank canaries (`roomofprey.profile`, endings u8 x3, byteIndex=ending>>3,
// mask=1<<(ending&7)) MUST prove bit-level 0->1 transitions (including
// co-set sibling bits, absent-before profiles, and valid legacy core
// exports with null/omitted options) and MUST reject
// wrong-bit, preloaded-bit, wrong-path, invalid bank/len, invalid
// envelope (bad format/version/options), overflow/
// negative/fractional endings, declared-byte mismatches, and
// encoding/mask mismatches. PACK-AWARE game-2 canaries (`roomofprey2.profile`,
// endings u8 x4, ids 0..29) prove the same contract on the 4-byte bank
// (including ids 18..29, the former weak-lane range) and reject id 30,
// preloaded bits, wrong paths/masks, and game-1-shaped banks.
// PACK-AWARE game-4 canaries (`roomofprey4.profile`, 11-byte 2-bit MSB
// record, ids 0..39) prove 0->1 field transitions (fresh unlock value
// exactly 1, neighbour isolation) and reject id 40, preloaded fields,
// non-1 end values, wrong paths/masks, short banks, and wrong envelopes.
// Storage-origin canaries MUST reject null
// baseline/end observations, omitted metadata, a missing expected origin,
// mismatched/unavailable metadata, a wrong method, and two equally wrong
// origins, while matching successful metadata preserves a genuine proof.
async function runEvidenceSelftest() {
  const stamp = uniqueRunId('selftest-evidence');
  const outDir = join(ROOT, '.analysis', 'qa', stamp);
  await mkdir(outDir, { recursive: true });
  const profileEnd = (bit) => JSON.stringify({ endings: { 3: bit } });
  // Every synthetic observation carries the now-mandatory origin binding,
  // exactly as the runner emits it: canonical expected storageOrigin plus
  // successful context.storageState metadata for both phases.
  const SELFTEST_ORIGIN = 'http://127.0.0.1:4021';
  const selftestMeta = (originPresent) => ({ method: 'context.storageState', origin: SELFTEST_ORIGIN, at: '2026-09-10T00:00:00.000Z', originPresent, status: 'ok' });
  const observedBase = () => ({
    eventsJson: [
      '{"type":"newgame-click","t":5,"label":"start button"}',
      '{"type":"opening-complete","t":340,"maps":[105,106]}',
      '{"type":"ending-credits","t":1200,"map":16}',
    ],
    storageOrigin: SELFTEST_ORIGIN,
    storageBefore: {},
    storageEnd: { 'rop:profile': profileEnd(1) },
    storageTruncated: false,
    storageBeforeMeta: selftestMeta(false),
    storageEndMeta: selftestMeta(true),
    terminalText: 'map 16 CREDITS clear\n엔딩 3 클리어\nprofile endings bit 3 set\nstatus: 클리어',
  });
  const goodEntry = () => ({
    ending: 3,
    newgame: {
      action: 'clicked #btn-start on title',
      trace: [
        { step: 'newgame-click', t: 5 },
        { step: 'opening-complete', t: 340 },
        { step: 'ending-credits', t: 1200 },
      ],
    },
    terminal: { readback: '엔딩 3 클리어', boundary: 'credits' },
    store: { key: 'rop:profile', path: 'endings.3' },
  });
  const detailsFor = (entry) => ({ coverage: { maps: [16], endings: [entry.ending], features: [] }, endingEvidence: [entry] });
  const checks = [];
  const expectProven = (name, details, observed, want) => {
    const { proven } = validateEndingEvidence(details, observed);
    const pass = sameJson([...proven].sort(), [...want].sort());
    checks.push({ name, pass, detail: pass ? `proven=[${proven.join(',')}]` : `expected proven=[${want.join(',')}] got=[${proven.join(',')}]` });
  };
  const expectUnproven = (name, details, observed, ending, reasonPart) => {
    const { proven, unproven } = validateEndingEvidence(details, observed);
    const hit = unproven.find((u) => u.ending === ending && u.reason.includes(reasonPart));
    const pass = proven.length === 0 && Boolean(hit);
    checks.push({ name, pass, detail: pass ? `rejected: ${hit.reason.slice(0, 120)}` : `proven=[${proven.join(',')}] unproven=${JSON.stringify(unproven).slice(0, 200)}` });
  };

  const good = detailsFor(goodEntry());
  expectProven('wellformed-claim-proves', good, observedBase(), [3]);

  const fabricated = detailsFor({ ...goodEntry(), newgame: { action: 'x', trace: [{ step: 'x', t: 0 }] }, terminal: { readback: 'x', boundary: 'z' } });
  expectUnproven('fabricated-strings-reject', fabricated, observedBase(), 3, 'descriptive');

  const strippedStore = goodEntry();
  delete strippedStore.store;
  const noStore = detailsFor(strippedStore);
  expectUnproven('missing-store-rejects', noStore, observedBase(), 3, 'evidence.store');

  const preloadedObs = observedBase();
  preloadedObs.storageBefore = { 'rop:profile': profileEnd(1) };
  expectUnproven('preloaded-unlock-rejects', good, preloadedObs, 3, 'already set at case start');

  const untraced = detailsFor({
    ...goodEntry(),
    newgame: { action: 'clicked #btn-start on title', trace: [{ step: 'newgame-click', t: 5 }, { step: 'warp-to-ending', t: 6 }] },
  });
  expectUnproven('untraced-step-rejects', untraced, observedBase(), 3, 'not found in runner-recorded event stream');

  const unread = detailsFor({ ...goodEntry(), terminal: { readback: '엔딩 9 클리어 확정', boundary: 'credits' } });
  expectUnproven('unread-readback-rejects', unread, observedBase(), 3, 'not found in runner-observed terminal text');

  const seeded = detailsFor({ ...goodEntry(), seeded: true });
  expectUnproven('seeded-flag-rejects', seeded, observedBase(), 3, 'seeded/mocked/cheat');

  const unordered = detailsFor({
    ...goodEntry(),
    newgame: { action: 'clicked #btn-start on title', trace: [{ step: 'newgame-click', t: 5 }, { step: 'ending-credits', t: 1200 }, { step: 'opening-complete', t: 340 }] },
  });
  expectUnproven('unordered-trace-rejects', unordered, observedBase(), 3, 'non-decreasing');

  const noBoundary = detailsFor({ ...goodEntry(), terminal: { readback: '엔딩 3 클리어' } });
  expectUnproven('missing-boundary-rejects', noBoundary, observedBase(), 3, 'terminal.boundary');

  const mismatch = detailsFor({ ...goodEntry(), store: { key: 'rop:profile', path: 'endings.3', after: 2 } });
  expectUnproven('declared-store-mismatch-rejects', mismatch, observedBase(), 3, 'store.after does not match');

  const unsetEndObs = observedBase();
  unsetEndObs.storageEnd = { 'rop:profile': profileEnd(0) };
  expectUnproven('unset-end-bit-rejects', good, unsetEndObs, 3, 'not set at case end');

  const nativeProfile = (bytes) =>
    JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [...bytes] });
  const nativeTerminalText = 'map 109 gameover1 엔딩 1 클리어\n엔딩 17 클리어\nstatus: gameover';
  const nativeObserved = (beforeBytes, afterBytes) => ({
    eventsJson: [
      '{"type":"newgame-click","t":5,"label":"start button"}',
      '{"type":"opening-complete","t":340,"maps":[105,106]}',
      '{"type":"ending-credits","t":1200,"map":16}',
    ],
    storageOrigin: SELFTEST_ORIGIN,
    storageBefore: beforeBytes === null ? {} : { 'roomofprey.profile': nativeProfile(beforeBytes) },
    storageEnd: { 'roomofprey.profile': nativeProfile(afterBytes) },
    storageTruncated: false,
    storageBeforeMeta: selftestMeta(beforeBytes !== null),
    storageEndMeta: selftestMeta(true),
    terminalText: nativeTerminalText,
  });
  const nativeEntry = (ending, extraStore = {}, readback = null) => ({
    ending,
    newgame: {
      action: 'clicked #btn-start on title',
      trace: [
        { step: 'newgame-click', t: 5 },
        { step: 'opening-complete', t: 340 },
        { step: 'ending-credits', t: 1200 },
      ],
    },
    terminal: { readback: readback ?? (ending === 17 ? '엔딩 17 클리어' : '엔딩 1 클리어'), boundary: 'gameover' },
    store: { key: 'roomofprey.profile', path: `endings.${ending >> 3}`, ...extraStore },
  });

  expectProven('native-ending1-packed-proves', detailsFor(nativeEntry(1)), nativeObserved([0, 0, 0], [2, 0, 0]), [1]);
  expectProven('native-ending1-absent-before-proves', detailsFor(nativeEntry(1)), nativeObserved(null, [2, 0, 0]), [1]);
  expectProven(
    'native-ending1-cobit-proves',
    detailsFor(nativeEntry(1)),
    nativeObserved([1, 0, 0], [3, 0, 0]),
    [1],
  );
  expectProven(
    'native-ending17-explicit-encoding-proves',
    detailsFor(nativeEntry(17, { encoding: 'native-ending-bank', bitMask: 2 })),
    nativeObserved([0, 0, 0], [0, 0, 2]),
    [17],
  );

  expectUnproven(
    'native-ending1-wrong-bit-rejects',
    detailsFor(nativeEntry(1)),
    nativeObserved([0, 0, 0], [1, 0, 0]),
    1,
    'not set at case end',
  );
  expectUnproven(
    'native-ending1-preloaded-rejects',
    detailsFor(nativeEntry(1)),
    nativeObserved([2, 0, 0], [3, 0, 0]),
    1,
    'already set at case start',
  );
  expectUnproven(
    'native-ending17-wrong-path-rejects',
    detailsFor(nativeEntry(17, { path: 'endings.0' })),
    nativeObserved([0, 0, 0], [0, 0, 2]),
    17,
    'mismatched path',
  );
  expectUnproven(
    'native-ending1-wrong-path-rejects',
    detailsFor(nativeEntry(1, { path: 'endings.1' })),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    1,
    'mismatched path',
  );
  const nativeInvalidByteObs = nativeObserved([0, 0, 0], [2, 0, 0]);
  nativeInvalidByteObs.storageEnd = { 'roomofprey.profile': nativeProfile([256, 0, 0]) };
  expectUnproven('native-invalid-byte-rejects', detailsFor(nativeEntry(1)), nativeInvalidByteObs, 1, 'unverifiable');
  const nativeInvalidLenObs = nativeObserved([0, 0, 0], [2, 0, 0]);
  nativeInvalidLenObs.storageEnd = { 'roomofprey.profile': JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0] }) };
  expectUnproven('native-invalid-len-rejects', detailsFor(nativeEntry(1)), nativeInvalidLenObs, 1, 'unverifiable');
  expectUnproven(
    'native-overflow-ending-rejects',
    detailsFor(nativeEntry(18)),
    nativeObserved([0, 0, 0], [0, 0, 64]),
    18,
    '0..17',
  );
  expectUnproven(
    'native-negative-ending-rejects',
    detailsFor({ ...nativeEntry(1), ending: -1, store: { key: 'roomofprey.profile', path: 'endings.0' } }),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    -1,
    '0..17',
  );
  expectUnproven(
    'native-fractional-ending-rejects',
    detailsFor({ ...nativeEntry(1), ending: 1.5, store: { key: 'roomofprey.profile', path: 'endings.0' } }),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    1.5,
    '0..17',
  );
  expectUnproven(
    'native-declared-after-mismatch-rejects',
    detailsFor(nativeEntry(1, { after: 1 })),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    1,
    'store.after does not match',
  );
  expectUnproven(
    'native-unknown-encoding-rejects',
    detailsFor(nativeEntry(1, { encoding: 'bogus-encoding' })),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    1,
    'unknown store.encoding',
  );
  expectUnproven(
    'native-encoding-wrong-key-rejects',
    detailsFor({ ...goodEntry(), store: { key: 'rop:profile', path: 'endings.3', encoding: 'native-ending-bank' } }),
    observedBase(),
    3,
    'requires key',
  );
  expectUnproven(
    'native-mask-mismatch-rejects',
    detailsFor(nativeEntry(1, { bitMask: 1 })),
    nativeObserved([0, 0, 0], [2, 0, 0]),
    1,
    'mismatched mask',
  );
  const nativeEnvelope = (bytes, patch = {}) =>
    JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [...bytes], ...patch });
  const nativeRawObserved = (beforeRaw, afterRaw) => ({
    eventsJson: [
      '{"type":"newgame-click","t":5,"label":"start button"}',
      '{"type":"opening-complete","t":340,"maps":[105,106]}',
      '{"type":"ending-credits","t":1200,"map":16}',
    ],
    storageOrigin: SELFTEST_ORIGIN,
    storageBefore: beforeRaw === null ? {} : { 'roomofprey.profile': beforeRaw },
    storageEnd: { 'roomofprey.profile': afterRaw },
    storageTruncated: false,
    storageBeforeMeta: selftestMeta(beforeRaw !== null),
    storageEndMeta: selftestMeta(true),
    terminalText: nativeTerminalText,
  });
  expectUnproven(
    'native-invalid-start-version-rejects',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(nativeEnvelope([0, 0, 0], { version: 99 }), nativeEnvelope([2, 0, 0])),
    1,
    'unverifiable',
  );
  expectUnproven(
    'native-invalid-end-version-rejects',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(nativeEnvelope([0, 0, 0]), nativeEnvelope([2, 0, 0], { version: 99 })),
    1,
    'unverifiable',
  );
  expectUnproven(
    'native-invalid-end-format-rejects',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(nativeEnvelope([0, 0, 0]), nativeEnvelope([2, 0, 0], { format: 'unrelated-profile' })),
    1,
    'unverifiable',
  );
  expectUnproven(
    'native-invalid-end-options-rejects',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(nativeEnvelope([0, 0, 0]), nativeEnvelope([2, 0, 0], { options: 'invalid' })),
    1,
    'unverifiable',
  );
  expectProven(
    'native-core-export-null-options-proves',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(null, JSON.stringify({ version: 1, endings: [2, 0, 0], options: null })),
    [1],
  );
  expectProven(
    'native-core-export-omitted-options-proves',
    detailsFor(nativeEntry(1)),
    nativeRawObserved(null, JSON.stringify({ version: 1, endings: [2, 0, 0] })),
    [1],
  );
  // Storage-origin binding: an unavailable baseline/end (null, never a
  // forged {}) rejects; metadata is mandatory and bound to the canonical
  // expected origin with the trusted method — omitted metadata, a missing
  // expected origin, mismatched/unavailable metadata, a wrong method, or
  // two equally wrong origins all reject. Matching successful metadata
  // preserves a genuine absent->set proof (as in every fixture above).
  const nullBeforeObs = nativeObserved(null, [2, 0, 0]);
  nullBeforeObs.storageBefore = null;
  expectUnproven('native-null-baseline-rejects', detailsFor(nativeEntry(1)), nullBeforeObs, 1, 'observation unavailable');
  const nullEndObs = nativeObserved(null, [2, 0, 0]);
  nullEndObs.storageEnd = null;
  expectUnproven('native-null-end-rejects', detailsFor(nativeEntry(1)), nullEndObs, 1, 'observation unavailable');
  const omittedMetaObs = nativeObserved(null, [2, 0, 0]);
  delete omittedMetaObs.storageBeforeMeta;
  delete omittedMetaObs.storageEndMeta;
  expectUnproven('native-omitted-meta-rejects', detailsFor(nativeEntry(1)), omittedMetaObs, 1, 'origin metadata');
  const missingOriginObs = nativeObserved(null, [2, 0, 0]);
  delete missingOriginObs.storageOrigin;
  expectUnproven('native-missing-expected-origin-rejects', detailsFor(nativeEntry(1)), missingOriginObs, 1, 'origin metadata');
  const metaMismatchObs = nativeObserved(null, [2, 0, 0]);
  metaMismatchObs.storageEndMeta = { ...metaMismatchObs.storageEndMeta, origin: 'http://127.0.0.1:9999' };
  expectUnproven('native-origin-meta-mismatch-rejects', detailsFor(nativeEntry(1)), metaMismatchObs, 1, 'origin metadata');
  const bothWrongObs = nativeObserved(null, [2, 0, 0]);
  bothWrongObs.storageBeforeMeta = { ...bothWrongObs.storageBeforeMeta, origin: 'http://127.0.0.1:9999' };
  bothWrongObs.storageEndMeta = { ...bothWrongObs.storageEndMeta, origin: 'http://127.0.0.1:9999' };
  expectUnproven('native-origin-meta-both-wrong-rejects', detailsFor(nativeEntry(1)), bothWrongObs, 1, 'origin metadata');
  const metaDownObs = nativeObserved(null, [2, 0, 0]);
  metaDownObs.storageEndMeta = { ...metaDownObs.storageEndMeta, status: 'unavailable', error: 'context.storageState timed out' };
  expectUnproven('native-origin-meta-unavailable-rejects', detailsFor(nativeEntry(1)), metaDownObs, 1, 'origin metadata');
  const metaMethodObs = nativeObserved(null, [2, 0, 0]);
  metaMethodObs.storageBeforeMeta = { ...metaMethodObs.storageBeforeMeta, method: 'untrusted' };
  metaMethodObs.storageEndMeta = { ...metaMethodObs.storageEndMeta, method: 'untrusted' };
  expectUnproven('native-origin-meta-wrong-method-rejects', detailsFor(nativeEntry(1)), metaMethodObs, 1, 'origin metadata');
  expectProven('native-origin-meta-ok-proves', detailsFor(nativeEntry(1)), nativeObserved(null, [2, 0, 0]), [1]);

  // Pack-aware game-2 native bank: key `roomofprey2.profile`, endings u8 x4
  // (byteIndex = ending >> 3 in 0..3, mask = 1 << (ending & 7)), content
  // endings 0..29, envelope format `roomofprey2-profile-v1`. Identical
  // contract shape to game 1; the layout is driven off store.key. Overflow
  // (id 30), preloaded bits, wrong paths/masks, and game-1-shaped banks
  // under the game-2 key MUST reject; legal 0->1 transitions (including the
  // former weak-lane range 18..29) MUST prove.
  const native2Profile = (bytes) =>
    JSON.stringify({ format: 'roomofprey2-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [...bytes] });
  const native2Observed = (beforeBytes, afterBytes, terminalText = 'map 220 gameover1 엔딩 18 클리어\n엔딩 29 클리어\nstatus: gameover') => ({
    eventsJson: [
      '{"type":"rop2-fast-goto-game2","t":5,"label":"start button"}',
      '{"type":"rop2-fast-newgame-opening","t":340,"maps":[105,106]}',
      '{"type":"rop2-fast-terminal-gameover","t":1200,"map":16}',
    ],
    storageOrigin: SELFTEST_ORIGIN,
    storageBefore: beforeBytes === null ? {} : { 'roomofprey2.profile': native2Profile(beforeBytes) },
    storageEnd: { 'roomofprey2.profile': native2Profile(afterBytes) },
    storageTruncated: false,
    storageBeforeMeta: selftestMeta(beforeBytes !== null),
    storageEndMeta: selftestMeta(true),
    terminalText,
  });
  const native2Entry = (ending, extraStore = {}) => ({
    ending,
    newgame: {
      action: 'clicked #btn-start on title',
      trace: [
        { step: 'rop2-fast-goto-game2', t: 5 },
        { step: 'rop2-fast-newgame-opening', t: 340 },
        { step: 'rop2-fast-terminal-gameover', t: 1200 },
      ],
    },
    terminal: { readback: ending === 29 ? '엔딩 29 클리어' : '엔딩 18 클리어', boundary: 'gameover' },
    store: { key: 'roomofprey2.profile', path: `endings.${ending >> 3}`, ...extraStore },
  });

  expectProven('game2-native-ending29-packed-proves', detailsFor(native2Entry(29)), native2Observed([0, 0, 0, 0], [0, 0, 0, 32]), [29]);
  expectProven('game2-native-ending29-absent-before-proves', detailsFor(native2Entry(29)), native2Observed(null, [0, 0, 0, 32]), [29]);
  expectProven(
    'game2-native-ending18-explicit-encoding-proves',
    detailsFor(native2Entry(18, { encoding: 'native-ending-bank', bitMask: 4 })),
    native2Observed([0, 0, 0, 0], [0, 0, 4, 0]),
    [18],
  );
  expectProven(
    'game2-native-ending29-cobit-proves',
    detailsFor(native2Entry(29)),
    native2Observed([0, 0, 0, 1], [0, 0, 0, 33]),
    [29],
  );
  expectUnproven(
    'game2-native-ending30-overflow-rejects',
    detailsFor(native2Entry(30)),
    native2Observed([0, 0, 0, 0], [0, 0, 0, 0]),
    30,
    '0..29',
  );
  expectUnproven(
    'game2-native-ending29-preloaded-rejects',
    detailsFor(native2Entry(29)),
    native2Observed([0, 0, 0, 32], [0, 0, 0, 32]),
    29,
    'already set at case start',
  );
  expectUnproven(
    'game2-native-ending29-wrong-bit-rejects',
    detailsFor(native2Entry(29)),
    native2Observed([0, 0, 0, 0], [0, 0, 0, 16]),
    29,
    'not set at case end',
  );
  expectUnproven(
    'game2-native-ending29-wrong-path-rejects',
    detailsFor(native2Entry(29, { path: 'endings.2' })),
    native2Observed([0, 0, 0, 0], [0, 0, 0, 32]),
    29,
    'mismatched path',
  );
  expectUnproven(
    'game2-native-mask-mismatch-rejects',
    detailsFor(native2Entry(29, { bitMask: 16 })),
    native2Observed([0, 0, 0, 0], [0, 0, 0, 32]),
    29,
    'mismatched mask',
  );
  const game2ShortBankObs = native2Observed([0, 0, 0, 0], [0, 0, 0, 32]);
  game2ShortBankObs.storageEnd = {
    'roomofprey2.profile': JSON.stringify({ format: 'roomofprey2-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
  };
  expectUnproven('game2-native-3byte-bank-rejects', detailsFor(native2Entry(29)), game2ShortBankObs, 29, 'unverifiable');
  const game2WrongFormatObs = native2Observed([0, 0, 0, 0], [0, 0, 0, 32]);
  game2WrongFormatObs.storageEnd = {
    'roomofprey2.profile': JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0, 32] }),
  };
  expectUnproven('game2-native-game1-envelope-rejects', detailsFor(native2Entry(29)), game2WrongFormatObs, 29, 'unverifiable');

  // Pack-aware game-4 native bank: key `roomofprey4.profile`, 11-byte 2-bit
  // MSB record (byteIndex = ending >> 2, shift = 2*(3-(ending&3)), fresh
  // unlock value exactly 1), content endings 0..39, envelope format
  // `roomofprey4-profile-v1`. Same contract shape as games 1/2; the layout
  // is driven off store.key. Legal 0->1 transitions (including neighbour
  // isolation) MUST prove; wrong paths/masks, preloaded fields, non-1 end
  // values, short banks, wrong envelopes, and overflow (id 40) MUST reject.
  // Games 1-3 canaries above are untouched by this block.
  const native4Profile = (bytes) =>
    JSON.stringify({ format: 'roomofprey4-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [...bytes] });
  const native4Observed = (beforeBytes, afterBytes, terminalText = 'map 211 gallery 엔딩 39 클리어\nstatus: quicksave') => ({
    eventsJson: [
      '{"type":"helper","helper":"gotoGame4","t":5}',
      '{"type":"rop4Walk39","t":340,"queued":[5]}',
      '{"type":"rop4Presented39","t":1200,"mounted":true}',
    ],
    storageOrigin: SELFTEST_ORIGIN,
    storageBefore: beforeBytes === null ? {} : { 'roomofprey4.profile': native4Profile(beforeBytes) },
    storageEnd: { 'roomofprey4.profile': native4Profile(afterBytes) },
    storageTruncated: false,
    storageBeforeMeta: selftestMeta(beforeBytes !== null),
    storageEndMeta: selftestMeta(true),
    terminalText,
  });
  const native4Entry = (ending, extraStore = {}) => ({
    ending,
    newgame: {
      action: 'pack-4 host boot to scene entry, dispatch to the op111 run chunk',
      trace: [
        { step: 'gotoGame4', t: 5 },
        { step: 'rop4Walk39', t: 340 },
        { step: 'rop4Presented39', t: 1200 },
      ],
    },
    terminal: { readback: '엔딩 39 클리어', boundary: 'quicksave' },
    store: { key: 'roomofprey4.profile', path: `endings.${ending >> 2}`, ...extraStore },
  });

  expectProven('game4-native-ending39-packed-proves', detailsFor(native4Entry(39)), native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]), [39]);
  expectProven('game4-native-ending39-absent-before-proves', detailsFor(native4Entry(39)), native4Observed(null, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]), [39]);
  expectProven(
    'game4-native-ending39-neighbour-proves',
    detailsFor(native4Entry(39)),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]),
    [39],
  );
  expectProven(
    'game4-native-ending0-explicit-encoding-proves',
    detailsFor(native4Entry(0, { encoding: 'native-ending-bank', bitMask: 64 })),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [64, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    [0],
  );
  expectUnproven(
    'game4-native-ending40-overflow-rejects',
    detailsFor(native4Entry(40)),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    40,
    '0..39',
  );
  expectUnproven(
    'game4-native-ending39-preloaded-rejects',
    detailsFor(native4Entry(39)),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]),
    39,
    'already set at case start',
  );
  expectUnproven(
    'game4-native-ending39-wrong-bit-rejects',
    detailsFor(native4Entry(39)),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0]),
    39,
    'not set at case end',
  );
  expectUnproven(
    'game4-native-ending39-wrong-path-rejects',
    detailsFor(native4Entry(39, { path: 'endings.8' })),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]),
    39,
    'mismatched path',
  );
  expectUnproven(
    'game4-native-mask-mismatch-rejects',
    detailsFor(native4Entry(39, { bitMask: 2 })),
    native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]),
    39,
    'mismatched mask',
  );
  const game4ShortBankObs = native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  game4ShortBankObs.storageEnd = {
    'roomofprey4.profile': JSON.stringify({ format: 'roomofprey4-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0] }),
  };
  expectUnproven('game4-native-3byte-bank-rejects', detailsFor(native4Entry(39)), game4ShortBankObs, 39, 'unverifiable');
  const game4WrongFormatObs = native4Observed([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
  game4WrongFormatObs.storageEnd = {
    'roomofprey4.profile': JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0] }),
  };
  expectUnproven('game4-native-game1-envelope-rejects', detailsFor(native4Entry(39)), game4WrongFormatObs, 39, 'unverifiable');

  const empty = validateEndingEvidence({ coverage: { maps: [], endings: [], features: [] } }, observedBase());
  const emptyPass = empty.proven.length === 0 && empty.unproven.length === 0;
  checks.push({ name: 'empty-endings-safe', pass: emptyPass, detail: emptyPass ? 'no claims, nothing proven' : JSON.stringify(empty).slice(0, 200) });

  const pass = checks.every((c) => c.pass);
  const payload = { tool: 'qa-headless-selftest', name: 'evidence', startedAt: new Date().toISOString(), pass, checks };
  await writeFile(join(outDir, 'selftest.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  for (const c of checks) console.log(`SELFTEST ${c.pass ? 'PASS' : 'FAIL'} ${c.name} :: ${c.detail}`);
  console.log(`selftest report: ${outDir}`);
  process.exit(pass ? 0 : 1);
}

// Runner self-test: media-abort policy canaries. Needs no scenarios module.
// Canary 1 (must FAIL): a genuinely missing audio URL returns HTTP 404, which
// the pipeline must classify as fatal. Probe 2 (must verify): a real audio
// asset must return HTTP 200 + audio MIME with no element MediaError and a
// successful real Chromium decode. Canary 3 (must verify with diagnostic):
// the same real Ogg bytes served as application/octet-stream are accepted
// ONLY via real decode, keeping the original MIME + warning. Negative
// canaries (must reject): corrupt generic bytes, oversized advertised
// length (fatal at header, never decoded), truncated OggS head (magic
// without decodability), stalled body (aborted at the in-browser deadline).
// Canary 5 (classifier): a 404 candidate through the exact production
// classifier stays fatal.
async function runMediaSelftest({ chromePath }) {
  const stamp = uniqueRunId('selftest-media');
  const outDir = join(ROOT, '.analysis', 'qa', stamp);
  await mkdir(outDir, { recursive: true });
  const dirs = await realDirs();
  const checks = [];
  let server = null;
  let browser = null;
  let context = null;
  let baseUrl = null;
  const uninstallShutdown = installGracefulShutdown(
    async () => {
      if (context) {
        await withTimeout(context.close(), 5000, 'selftest context close timed out').catch(() => {});
        context = null;
      }
      if (browser) {
        await closeBrowserBounded(browser, BROWSER_CLOSE_MS).catch(() => {});
        browser = null;
      }
      if (server) {
        await closeServerBounded(server).catch(() => {});
        server = null;
      }
    },
    { exitCode: 130 },
  );
  try {
    server = createStaticServer(dirs);
    baseUrl = await withTimeout(listenLocalhost(server), 15000, 'selftest server listen timed out');
    const { chromium } = await import('playwright-core');
    browser = await launchBrowserBounded(
      () => chromium.launch({ executablePath: chromePath, headless: true }),
      LAUNCH_TIMEOUT_MS,
      'selftest browser launch timed out',
    );
    context = await browser.newContext();
    const page = await context.newPage();
    const httpErrors = [];
    const requestFailures = [];
    page.on('response', (response) => {
      if (response.status() >= 400 && !response.url().endsWith(FAVICON_SUFFIX)) {
        httpErrors.push(`${response.status()} ${response.url()}`);
      }
    });
    page.on('requestfailed', (request) => {
      requestFailures.push({
        url: request.url(),
        errorText: request.failure()?.errorText || 'failed',
        resourceType: request.resourceType(),
      });
    });
    await page.goto(baseUrl, { waitUntil: 'load', timeout: 30000 });

    // Canary 1: genuine missing audio must FAIL the pipeline.
    await page.evaluate(() => {
      const el = document.createElement('audio');
      el.src = '/assets/audio/__qa_canary_missing_404.ogg';
      el.load();
      document.body.appendChild(el);
    });
    await page.waitForTimeout(2500);
    const canary404Fatal = httpErrors.some((l) => l.startsWith('404') && l.includes('__qa_canary_missing_404'));
    checks.push({
      name: 'genuine-missing-audio-404-is-fatal',
      pass: canary404Fatal,
      detail: canary404Fatal
        ? `pipeline observed fatal: ${httpErrors.find((l) => l.includes('__qa_canary_missing_404'))}`
        : `expected a fatal 404 signal, got httpErrors=${JSON.stringify(httpErrors)} failures=${JSON.stringify(requestFailures)}`,
    });

    // Probe 2: real asset verifies cleanly (existence + MIME + element state
    // + real decode). The canary-404 element above legitimately carries a
    // MediaError, so it is removed first: probe 2 must observe only healthy
    // state.
    await page.evaluate(() => {
      document.querySelectorAll('audio,video').forEach((el) => el.remove());
    });
    const audioDir = join(ROOT, 'public', 'assets', 'audio');
    const audioFiles = await readdir(audioDir).catch(() => []);
    const realAudio = audioFiles.filter((f) => /\.(ogg|mp3|wav)$/i.test(f)).sort()[0] || null;
    if (!realAudio) {
      checks.push({ name: 'real-audio-verifies', pass: false, detail: 'no audio asset under public/assets/audio' });
    } else {
      const url = `${baseUrl}/assets/audio/${realAudio}`;
      const verify = await verifyMediaResource(url);
      await page.evaluate((src) => {
        const el = document.createElement('audio');
        el.src = src;
        el.load();
        document.body.appendChild(el);
      }, `/assets/audio/${realAudio}`);
      await page.waitForTimeout(2500);
      let elements = [];
      try {
        elements = await inspectMediaElements(page);
      } catch (error) {
        checks.push({ name: 'real-audio-verifies', pass: false, detail: `element inspect failed: ${errorMessage(error)}` });
      }
      if (elements.length > 0 || verify.ok) {
        const broken = elements.filter((el) => el.errorCode !== 0);
        let decode = null;
        try {
          decode = await probeMediaDecodeInBrowser(page, url);
        } catch (error) {
          decode = { ok: false, reason: errorMessage(error).slice(0, 300) };
        }
        const pass = verify.ok === true && broken.length === 0 && Boolean(decode?.ok) && Number(decode.duration) > 0 && Number(decode.channels) >= 1 && Number(decode.sampleRate) > 0;
        checks.push({
          name: 'real-audio-verifies',
          pass,
          detail: `asset=${realAudio} http=${verify.status} mime=${verify.mime} elements=${elements.length} mediaErrors=${broken.length} decode=${decode?.ok === true ? `ok duration=${Number(decode.duration).toFixed(3)} channels=${decode.channels} sampleRate=${decode.sampleRate} magic=${decode.magic} bytes=${decode.bytes}` : `FAIL ${decode?.reason || 'no result'}`}`,
        });
      }
    }

    // Clean slate: classifier canaries below need zero MediaError elements so
    // only the candidate under test decides the verdict.
    await page.evaluate(() => {
      document.querySelectorAll('audio,video').forEach((el) => el.remove());
    });

    // Canary 3: real Ogg bytes served as generic MIME verify ONLY via real
    // Chromium decode, keeping the original MIME plus a diagnostic warning.
    const genericRealUrl = `${baseUrl}/__qa_generic_mime/real.ogg`;
    try {
      const header = await verifyMediaResource(genericRealUrl);
      const headerIsGeneric = header.status === 200 && header.fatal === false && isGenericOctetMime(header.mime) && header.ok === false;
      const candidate = { method: 'GET', url: genericRealUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page });
      const hit = verdict.expected[0] || null;
      const pass =
        headerIsGeneric &&
        verdict.fatal.length === 0 &&
        Boolean(hit) &&
        hit.verified?.mimeMismatch === true &&
        typeof hit.warning === 'string' &&
        hit.warning.includes('application/octet-stream') &&
        hit.verified?.decode?.decoded === true &&
        Number(hit.verified.decode.duration) > 0 &&
        Number(hit.verified.decode.channels) >= 1 &&
        Number(hit.verified.decode.sampleRate) > 0;
      checks.push({
        name: 'generic-mime-real-ogg-decodes',
        pass,
        detail: pass
          ? `header mime=${header.mime} http=${header.status} => expected with warning + decode duration=${Number(hit.verified.decode.duration).toFixed(3)} channels=${hit.verified.decode.channels} sampleRate=${hit.verified.decode.sampleRate} magic=${hit.verified.decode.magic}`
          : `header=${JSON.stringify(header).slice(0, 200)} expected=${JSON.stringify(verdict.expected).slice(0, 400)} fatal=${JSON.stringify(verdict.fatal).slice(0, 400)}`,
      });
    } catch (error) {
      checks.push({ name: 'generic-mime-real-ogg-decodes', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Canary 4: corrupt bytes served as generic MIME must be rejected — magic
    // and extension alone never verify; only a successful decode accepts.
    const genericCorruptUrl = `${baseUrl}/__qa_generic_mime/corrupt.ogg`;
    try {
      const probe = await probeMediaDecodeInBrowser(page, genericCorruptUrl);
      const candidate = { method: 'GET', url: genericCorruptUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page });
      const pass = probe.ok === false && verdict.expected.length === 0 && verdict.fatal.length === 1;
      checks.push({
        name: 'generic-mime-corrupt-rejected',
        pass,
        detail: pass
          ? `probe correctly rejected (${probe.reason}); classifier fatal: ${verdict.fatal[0].slice(0, 200)}`
          : `probe=${JSON.stringify(probe).slice(0, 200)} expected=${JSON.stringify(verdict.expected).slice(0, 300)} fatal=${JSON.stringify(verdict.fatal).slice(0, 300)}`,
      });
    } catch (error) {
      checks.push({ name: 'generic-mime-corrupt-rejected', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Canary 5: the exact production classifier keeps a genuine 404 fatal
    // (no generic skipping of transport errors).
    try {
      const missingUrl = `${baseUrl}/assets/audio/__qa_canary_missing_404.ogg`;
      const candidate = { method: 'GET', url: missingUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page });
      const pass = verdict.expected.length === 0 && verdict.fatal.length === 1 && /HTTP 404/.test(verdict.fatal[0]);
      checks.push({
        name: 'classifier-missing-audio-404-is-fatal',
        pass,
        detail: pass ? `classifier fatal as required: ${verdict.fatal[0].slice(0, 200)}` : `expected=${JSON.stringify(verdict.expected).slice(0, 300)} fatal=${JSON.stringify(verdict.fatal).slice(0, 300)}`,
      });
    } catch (error) {
      checks.push({ name: 'classifier-missing-audio-404-is-fatal', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Canary 6: oversized advertised length is fatal at the header layer
    // (fatal:true, never reaches the decoder) and stays fatal through the
    // exact classifier — size failures are not MIME mismatches.
    try {
      const oversizedUrl = `${baseUrl}/__qa_generic_mime/oversized.ogg`;
      const header = await verifyMediaResource(oversizedUrl);
      const candidate = { method: 'GET', url: oversizedUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page });
      const pass =
        header.fatal === true &&
        /too large/.test(header.reason || '') &&
        verdict.expected.length === 0 &&
        verdict.fatal.length === 1 &&
        /too large/.test(verdict.fatal[0]);
      checks.push({
        name: 'generic-mime-oversized-rejected',
        pass,
        detail: pass
          ? `header fatal as required (${header.reason}); classifier fatal: ${verdict.fatal[0].slice(0, 200)}`
          : `header=${JSON.stringify(header).slice(0, 200)} expected=${JSON.stringify(verdict.expected).slice(0, 300)} fatal=${JSON.stringify(verdict.fatal).slice(0, 300)}`,
      });
    } catch (error) {
      checks.push({ name: 'generic-mime-oversized-rejected', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Canary 7: corrupt Ogg shape (OggS magic + invalid body) must reject —
    // the container magic is present yet decode fails, proving magic alone
    // never verifies.
    try {
      const truncatedUrl = `${baseUrl}/__qa_generic_mime/truncated.ogg`;
      const probe = await probeMediaDecodeInBrowser(page, truncatedUrl);
      const candidate = { method: 'GET', url: truncatedUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page });
      const pass = probe.ok === false && verdict.expected.length === 0 && verdict.fatal.length === 1;
      checks.push({
        name: 'generic-mime-truncated-rejected',
        pass,
        detail: pass
          ? `probe correctly rejected (${probe.reason}); classifier fatal: ${verdict.fatal[0].slice(0, 200)}`
          : `probe=${JSON.stringify(probe).slice(0, 200)} expected=${JSON.stringify(verdict.expected).slice(0, 300)} fatal=${JSON.stringify(verdict.fatal).slice(0, 300)}`,
      });
    } catch (error) {
      checks.push({ name: 'generic-mime-truncated-rejected', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Canary 8: stalled body (headers then no bytes) is aborted at the
    // in-browser fetch deadline and stays fatal — the probe never hangs the
    // selftest. Short overrides keep this canary fast; production uses the
    // full defaults.
    try {
      const stallUrl = `${baseUrl}/__qa_generic_mime/stall.ogg`;
      const started = Date.now();
      const probe = await probeMediaDecodeInBrowser(page, stallUrl, { fetchMs: 3000, decodeMs: 5000, closeMs: 2000 });
      const probeMs = Date.now() - started;
      const candidate = { method: 'GET', url: stallUrl, errorText: 'net::ERR_ABORTED', resourceType: 'media' };
      const verdict = await classifyMediaAborts({ candidates: [candidate], page, decodeOverrides: { fetchMs: 3000, decodeMs: 5000, closeMs: 2000 } });
      const pass =
        probe.ok === false &&
        /abort/.test(probe.reason || '') &&
        probeMs < 15_000 &&
        verdict.expected.length === 0 &&
        verdict.fatal.length === 1;
      checks.push({
        name: 'generic-mime-stalled-rejected',
        pass,
        detail: pass
          ? `probe aborted in ${probeMs}ms (${probe.reason}); classifier fatal: ${verdict.fatal[0].slice(0, 200)}`
          : `probe=${JSON.stringify(probe).slice(0, 200)} probeMs=${probeMs} expected=${JSON.stringify(verdict.expected).slice(0, 300)} fatal=${JSON.stringify(verdict.fatal).slice(0, 300)}`,
      });
    } catch (error) {
      checks.push({ name: 'generic-mime-stalled-rejected', pass: false, detail: `threw: ${errorMessage(error).slice(0, 300)}` });
    }

    // Observation only (never gating): attempt a real load-abort and report
    // what the pipeline saw. Localhost is usually too fast to abort, so a
    // missing abort here is informative, not a failure.
    const abortObserved = requestFailures.some(
      (f) => f.errorText === 'net::ERR_ABORTED' && f.resourceType === 'media',
    );
    checks.push({
      name: 'abort-observation',
      pass: true,
      detail: abortObserved
        ? `observed media ERR_ABORTED in selftest page: ${JSON.stringify(requestFailures)}`
        : 'no media abort occurred on fast localhost (informational only)',
    });
    if (context) {
      await context.close();
      context = null;
    }
  } finally {
    uninstallShutdown();
    if (context) {
      try {
        await withTimeout(context.close(), 5000, 'selftest context close timed out');
      } catch {
        /* expected: teardown timeout on aborted selftest context */
      }
      context = null;
    }
    if (browser) {
      try {
        await closeBrowserBounded(browser, BROWSER_CLOSE_MS);
      } catch {
        /* expected: closeBrowserBounded already reaped the Chromium process tree */
      }
      browser = null;
    }
    if (server) {
      try {
        await closeServerBounded(server);
      } catch {
        /* expected: teardown timeout on selftest static server */
      }
      server = null;
    }
  }
  const gated = checks.filter((c) => c.name !== 'abort-observation');
  const pass = gated.every((c) => c.pass);
  const payload = { tool: 'qa-headless-selftest', name: 'media', startedAt: new Date().toISOString(), baseUrl, pass, checks };
  await writeFile(join(outDir, 'selftest.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  for (const c of checks) console.log(`SELFTEST ${c.pass ? 'PASS' : 'FAIL'} ${c.name} :: ${c.detail}`);
  console.log(`selftest report: ${outDir}`);
  process.exit(pass ? 0 : 1);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const runStarted = Date.now();
  const startedAt = new Date().toISOString();
  const harnessWarnings = [];

  const { candidates } = resolveChrome();
  if (opts.selftest === 'evidence') {
    // Pure validator canaries: no browser, no scenarios module.
    await runEvidenceSelftest();
    return;
  }
  if (opts.selftest) {
    const chromePath = await findChrome(candidates);
    if (!chromePath) {
      console.error(chromeMissingMessage(candidates));
      process.exit(2);
    }
    await runMediaSelftest({ chromePath });
    return;
  }

  const { cases, warnings, schemaErrors } = await loadCases();

  if (opts.list) {
    console.log(`cases: ${cases.length}`);
    for (const c of cases) {
      console.log(`- ${c.id} [${c.layer}] ${c.title} (tags: ${c.tags.join(', ')}) budgetMs=${effectiveCaseTimeoutMs(c, opts)}${isMobileCase(c) ? ' mobile' : ''}`);
    }
    for (const w of warnings) console.log(`warning: ${w}`);
    for (const e of schemaErrors) console.log(`schema error: ${e}`);
    if (cases.length === 0 && schemaErrors.length === 0) {
      console.log('No scenarios yet. Scenarios owner: implement tests/headless/cases.mjs.');
    }
    // Schema errors mean the contract is broken: nonzero, never silent.
    process.exit(schemaErrors.length > 0 ? 1 : 0);
  }

  const { expected: expectedEndings, label: requireLabel } = parseRequireEnding(opts.requireEnding, opts.game);

  let selected = cases;
  if (opts.filter !== null) {
    const re = new RegExp(opts.filter);
    selected = cases.filter((c) => re.test(`${c.id} ${c.title} ${c.tags.join(' ')}`));
  }

  let skipped = [];
  let baseUrl = opts.baseUrl;
  let remote = Boolean(opts.baseUrl);
  let server = null;
  if (!baseUrl) {
    server = createStaticServer(await realDirs());
    try {
      baseUrl = await withTimeout(listenLocalhost(server), 15000, 'local server listen timed out');
    } catch (error) {
      await closeServerBounded(server).catch(() => {});
      console.error(`Local server failed to start: ${errorMessage(error)}`);
      process.exit(2);
    }
  } else {
    // Remote mode is read-only smoke: fixture layers need local /__qa/ files,
    // so they are skipped unless the remote host explicitly serves them.
    const qaAvailable = await remoteServesQa(baseUrl);
    if (!qaAvailable) {
      const dropped = selected.filter((c) => c.layer !== 'browser-live');
      if (dropped.length > 0) {
        skipped = dropped.map((c) => ({
          id: c.id,
          title: c.title,
          layer: c.layer,
          reason: 'remote --base-url without /__qa/ fixtures: only browser-live cases run',
        }));
        selected = selected.filter((c) => c.layer === 'browser-live');
      }
    }
  }

  const closeLocalServer = async () => {
    if (server) {
      try {
        await closeServerBounded(server);
      } catch (error) {
        harnessWarnings.push(`local server close exceeded bound: ${errorMessage(error).slice(0, 200)}`);
      } finally {
        server = null;
      }
    }
  };

  // Schema-invalid entries can never pass; record them as failures without a browser.
  const schemaFailures = schemaErrors.map((message) => ({
    id: '(schema)',
    title: message,
    layer: 'browser-live',
    tags: [],
    status: 'FAIL',
    startTime: new Date().toISOString(),
    endTime: new Date().toISOString(),
    elapsedMs: 0,
    startOffsetMs: 0,
    details: null,
    coverage: { maps: [], endings: [], features: [] },
    endingEvidence: { proven: [], unproven: [] },
    failure: message,
    eventCount: 0,
    eventsTail: [],
    eventsPath: null,
    observationsPath: null,
    storagePath: null,
    terminalInspectorPath: null,
    pageErrors: [],
    consoleErrors: [],
    requestFailures: [],
    httpErrors: [],
    expectedMediaCancellations: [],
    artifacts: {},
    contextOptions: null,
  }));

  if (selected.length === 0 && schemaFailures.length === 0) {
    await closeLocalServer();
    console.error(
      opts.filter !== null
        ? `--filter matched 0 of ${cases.length} case(s). INCOMPLETE: nothing was verified.`
        : 'No cases available (tests/headless/cases.mjs absent or empty). INCOMPLETE: nothing was verified.',
    );
    process.exit(1);
  }

  const chromePath = await findChrome(candidates);
  if (!chromePath) {
    await closeLocalServer();
    console.error(chromeMissingMessage(candidates));
    process.exit(2);
  }

  const runId = uniqueRunId();
  const outDir = opts.out ? resolve(ROOT, opts.out) : join(ROOT, '.analysis', 'qa', runId);
  let artifactDirs = null;
  try {
    artifactDirs = assignArtifactDirs(selected, outDir);
  } catch (error) {
    await closeLocalServer();
    console.error(`Unsafe case ids: ${errorMessage(error)}`);
    process.exit(2);
  }
  await mkdir(join(outDir, 'artifacts'), { recursive: true });

  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch (error) {
    await closeLocalServer();
    console.error(
      `playwright-core is not installed: ${errorMessage(error)}\nFix: npm.cmd install --save-dev --save-exact playwright-core@1.62.1`,
    );
    process.exit(2);
  }

  // Fingerprint BEFORE the run: the version under test is pinned here.
  let fingerprintsBefore = {};
  try {
    fingerprintsBefore = await withTimeout(
      snapshotFingerprints(),
      FINGERPRINT_TIMEOUT_MS,
      'before-run fingerprint snapshot timed out',
    );
  } catch (error) {
    await closeLocalServer();
    console.error(`Harness setup failed (fingerprints): ${errorMessage(error)}`);
    process.exit(1);
  }

  let browser = null;
  const results = [...schemaFailures];
  let active = 0;
  let maxObservedActiveCases = 0;
  const queue = [...selected];
  // exitCode is decided from case results BEFORE report generation so a report
  // error can never mask real failures (or invent a pass).
  let exitCode = 0;
  let gateNote = '';
  const plannedIds = selected.map((c) => c.id);
  const uninstallShutdown = installGracefulShutdown(
    async (signal) => {
      harnessWarnings.push(`headless runner interrupted by ${signal}`);
      if (browser) {
        try {
          await closeBrowserBounded(browser, BROWSER_CLOSE_MS);
        } catch {
          /* expected: closeBrowserBounded already reaped the Chromium process tree */
        } finally {
          browser = null;
        }
      }
      await closeLocalServer();
    },
    { exitCode: 130 },
  );
  try {
    // Fresh headed-off browser per run; never attaches to the user's browser.
    browser = await launchBrowserBounded(
      () => chromium.launch({ executablePath: chromePath, headless: true }),
      LAUNCH_TIMEOUT_MS,
      `Browser launch exceeded ${LAUNCH_TIMEOUT_MS}ms`,
    );
    const workerCount = Math.max(Math.min(opts.workers, queue.length), 1);
    const runOffset0 = Date.now();
    const worker = async () => {
      for (;;) {
        const testCase = queue.shift();
        if (!testCase) return;
        active += 1;
        if (active > maxObservedActiveCases) maxObservedActiveCases = active;
        try {
          // mkdir-before-try used to reject the whole pool; now every
          // harness error becomes an explicit per-case FAIL entry.
          const result = await runSingleCase({
            browser,
            testCase,
            artifactDir: artifactDirs.get(testCase.id).dir,
            baseUrl,
            caseTimeoutMs: effectiveCaseTimeoutMs(testCase, opts),
            caseCleanupMs: opts.caseCleanupMs,
            startedOffset: Date.now() - runOffset0,
          });
          results.push(result);
          console.log(`${result.status} ${result.id} (${result.elapsedMs}ms) [${result.layer}]`);
          if (result.status === 'FAIL' && result.failure) console.log(`  :: ${result.failure.slice(0, 500)}`);
        } catch (harnessError) {
          const entry = harnessFailEntry(testCase, errorMessage(harnessError).slice(0, 1000), Date.now() - runOffset0);
          results.push(entry);
          console.log(`FAIL ${testCase.id} (harness) :: ${entry.failure.slice(0, 500)}`);
        } finally {
          active -= 1;
        }
      }
    };
    // allSettled: every worker settles; planned vs completed is reconciled
    // below so no case is ever silently omitted.
    await Promise.allSettled(Array.from({ length: workerCount }, () => worker()));
  } catch (error) {
    console.error(`Runner crashed before completing cases: ${errorMessage(error)}`);
    harnessWarnings.push(`runner-level crash: ${errorMessage(error).slice(0, 500)}`);
    exitCode = 1;
  } finally {
    uninstallShutdown();
    if (browser) {
      try {
        await closeBrowserBounded(browser, BROWSER_CLOSE_MS);
      } catch (error) {
        harnessWarnings.push(`browser close exceeded bound; Chromium process tree killed: ${errorMessage(error).slice(0, 200)}`);
      } finally {
        browser = null;
      }
    }
    await closeLocalServer();
  }

  const completedIds = results.filter((r) => r.id !== '(schema)').map((r) => r.id);
  const missingIds = plannedIds.filter((id) => !completedIds.includes(id));
  for (const id of missingIds) {
    const testCase = selected.find((c) => c.id === id);
    results.push(harnessFailEntry(testCase, `case "${id}" was planned but never completed (worker did not settle)`, 0));
    console.log(`FAIL ${id} (harness) :: planned but never completed`);
  }

  // Fingerprint AFTER the run: parallel OpenCode writes during the run are
  // detected here. Any drift => INCOMPLETE (mixed versions prove nothing).
  let fingerprintsAfter = {};
  let drift = [];
  try {
    fingerprintsAfter = await withTimeout(
      snapshotFingerprints(),
      FINGERPRINT_TIMEOUT_MS,
      'after-run fingerprint snapshot timed out',
    );
    drift = diffFingerprints(fingerprintsBefore, fingerprintsAfter);
  } catch (error) {
    harnessWarnings.push(`after-run fingerprints failed: ${errorMessage(error).slice(0, 300)}`);
    drift = [{ file: '(fingerprint unavailable)', before: 'n/a', after: 'n/a' }];
  }

  // Order results like the requested selection for stable reports.
  const order = new Map(selected.map((c, i) => [c.id, i]));
  results.sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999));

  const livePass = results.filter((r) => r.status === 'PASS' && r.layer === 'browser-live');
  // Endings count ONLY from browser-live PASS cases WITH valid ending
  // evidence (new-game action + terminal readback, no seeded flags).
  const provenEndings = [];
  const endingsWithoutEvidence = [];
  for (const r of livePass) {
    for (const e of r.endingEvidence.proven) provenEndings.push(e);
    for (const u of r.endingEvidence.unproven) {
      endingsWithoutEvidence.push({ caseId: r.id, ending: u.ending, reason: u.reason });
    }
  }
  const observedEndingsLive = unionSorted([provenEndings]);
  const observedMapsLive = unionSorted(livePass.map((r) => r.coverage.maps));
  const observedFeaturesLive = unionSorted(livePass.map((r) => r.coverage.features)).sort();
  const failed = results.filter((r) => r.status === 'FAIL');

  // Pack 2 full-playthrough eligibility. Only a full route from a fresh New
  // Game with no walked-prefix checkpoint and no skip-drive tail qualifies:
  // the plain console lane or the native canvas lane. The fast lane stays a
  // model-consistency lock. A run may claim fullPlaythroughVerified only when
  // every required ending is proven by such a full claim.
  const isPlainFullPlaythroughClaim = (r) => {
    const features = Array.isArray(r.details?.coverage?.features)
      ? r.details.coverage.features
      : (Array.isArray(r.coverage?.features) ? r.coverage.features : []);
    const mode = r.details?.phaseLog?.mode;
    const inputLayer = r.details?.coverage?.inputLayer ?? r.coverage?.inputLayer;
    const fullLane = mode === 'plain-step-by-step'
      || mode === 'native-canvas-step-by-step'
      || inputLayer === 'canvas-input';
    return fullLane
      && !features.includes('fast-playthrough')
      && !features.includes('prefix-checkpoint')
      && !features.includes('skip-drive');
  };

  // Honest gate: only actual browser-live legal routes with evidence prove
  // endings. Fixture or seam evidence never flips this flag; default false.
  let fullPlaythroughVerified = false;
  if (expectedEndings.length > 0) {
    const missing = expectedEndings.filter((e) => !observedEndingsLive.includes(e));
    if (missing.length === 0 && failed.length === 0 && exitCode === 0 && drift.length === 0) {
      fullPlaythroughVerified = true;
    } else {
      const parts = [];
      if (failed.length > 0) parts.push(`${failed.length} case(s) failed; required endings not proven`);
      if (missing.length > 0) parts.push(`missing browser-live evidence for ending(s): ${missing.join(', ')}`);
      if (drift.length > 0) parts.push(`source drift during run (${drift.length} file(s))`);
      gateNote = `${parts.join('; ')}. INCOMPLETE, never PASS.`;
    }
  }

  // GAME-PACK 2 honesty: the RoP2 fast lane (skip pump, prefix checkpoint,
  // console verbs) is a MODEL-CONSISTENCY regression lock, never a
  // full-playthrough proof. For --game 2 the gate therefore emits
  //   modelConsistencyVerified  — the SAME computation as fullPlaythroughVerified,
  //                             run over the required endings minus the named
  //                             driver exclusions (unreachable: ...);
  //   realInputVerified        — true only when every ending-claiming case's
  //                             evidence carries coverage.inputLayer ===
  //                             'canvas-input' (item 5 tags; today no RoP2
  //                             driver reaches the canvas, so this is false);
  //   nativeStartVerified      — true only when the run contains a case that
  //                             started the game WITHOUT ?inspect=1 (driver
  //                             publishes details.nativeStart === true).
  // fullPlaythroughVerified is TRUE only for a full plain/native run that
  // proves every required ending without a fast/checkpoint/skip claim; the
  // fast lane can never set it. Game 1 output is byte-identical to before.
  const game2 = opts.game === 2;
  let modelConsistencyVerified = false;
  let realInputVerified = false;
  let nativeStartVerified = false;
  const unreachableEndings = [];
  if (game2) {
    const byEnding = new Map();
    for (const r of results) {
      const ex = Array.isArray(r.details?.excluded) ? r.details.excluded : [];
      for (const item of ex) {
        if (!item || typeof item.ending !== 'number' || typeof item.unreachable !== 'string') continue;
        if (!byEnding.has(item.ending)) byEnding.set(item.ending, { ending: item.ending, tags: [], cases: [] });
        const rec = byEnding.get(item.ending);
        if (!rec.tags.includes(item.unreachable)) rec.tags.push(item.unreachable);
        if (!rec.cases.includes(r.id)) rec.cases.push(r.id);
      }
    }
    // A named exclusion only counts when the ending is NOT proven elsewhere
    // in the same run (a clean fast claim wins over another lane's exclusion).
    for (const rec of [...byEnding.values()].sort((a, b) => a.ending - b.ending)) {
      if (observedEndingsLive.includes(rec.ending)) continue;
      rec.tags.sort();
      rec.tag = rec.tags.includes('timer-not-modelled') ? 'timer-not-modelled' : rec.tags[0];
      unreachableEndings.push(rec);
    }
    const excludedSet = new Set(unreachableEndings.map((u) => u.ending));
    const gateExpected = expectedEndings.filter((e) => !excludedSet.has(e));
    const missingModel = gateExpected.filter((e) => !observedEndingsLive.includes(e));
    modelConsistencyVerified = gateExpected.length > 0
      && missingModel.length === 0 && failed.length === 0 && exitCode === 0 && drift.length === 0;
    const claimingResults = livePass.filter((r) => asNumberArray(r.details?.coverage?.endings).length > 0);
    realInputVerified = observedEndingsLive.length > 0
      && claimingResults.every((r) => r.details?.coverage?.inputLayer === 'canvas-input');
    nativeStartVerified = observedEndingsLive.length > 0
      && livePass.some((r) => r.details?.nativeStart === true);
    const plainProofComplete = expectedEndings.length > 0
      && expectedEndings.every((e) => {
        const proving = livePass.filter((r) => asNumberArray(r.endingEvidence?.proven).includes(e));
        return proving.length > 0 && proving.every(isPlainFullPlaythroughClaim);
      });
    fullPlaythroughVerified = plainProofComplete
      && missingModel.length === 0
      && failed.length === 0
      && exitCode === 0
      && drift.length === 0
      && unreachableEndings.length === 0;
    // The game-1 gate note above was computed over the FULL expected set;
    // for game 2 the honest note is model-consistency + named exclusions.
    // A clean plain full proof leaves gateNote null (nothing incomplete).
    const noteParts = [];
    if (failed.length > 0) noteParts.push(`${failed.length} case(s) failed`);
    if (drift.length > 0) noteParts.push(`source drift during run (${drift.length} file(s))`);
    if (expectedEndings.length > 0) {
      const missing = gateExpected.filter((e) => !observedEndingsLive.includes(e));
      if (missing.length > 0) noteParts.push(`missing browser-live model-consistency evidence for ending(s): ${missing.join(', ')}`);
      if (unreachableEndings.length > 0) {
        noteParts.push(`${unreachableEndings.length} ending(s) excluded by name (driver door-verb audit, never counted as proven): `
          + `${unreachableEndings.map((u) => `${u.ending}=${u.tag}`).join(', ')}`);
        noteParts.push(`fast lane proves model consistency only: realInputVerified=${realInputVerified}, nativeStartVerified=${nativeStartVerified}`);
      }
    }
    gateNote = fullPlaythroughVerified
      ? null
      : (noteParts.length > 0
        ? `${noteParts.join('; ')}. INCOMPLETE, never PASS.`
        : `Pack 2 is relabeled: the fast lane is a model-consistency lock (proven ${observedEndingsLive.length}/${expectedEndings.length}), never a full-playthrough claim.`);
    // Surface the per-case input layer (item 5) in game-2 reports only.
    for (const r of results) {
      r.coverage.inputLayer = (r.status === 'PASS' && typeof r.details?.coverage?.inputLayer === 'string')
        ? r.details.coverage.inputLayer
        : null;
    }
  }

  // GAME-PACK 4 honesty relabel: the RoP4 op111 ending walks (corpus route
  // -> host-boot entry -> dispatch -> run chunk -> live op111 unlock with
  // automatic presentation) are OP111-SITE ARRIVAL walks, never a
  // full-playthrough proof. For --game 4 the gate therefore keeps
  // fullPlaythroughVerified FALSE by design (same position as --game 2)
  // and reports the pack-4 proof counts honestly. Pack-4 walks today
  // return coverage.endings with NO endingEvidence entry (their cases file
  // is sibling-owned and frozen), boot with ?inspect=1 (never a native
  // start), drive the unlock through in-page session verbs (never canvas
  // input), and keep the latch in session memory (profileSave effects;
  // nothing persists roomofprey4.profile to localStorage mid-walk) with
  // canvas/in-memory presentation (no ending readback in runner-observed
  // terminal text) — so the trace, readback and store legs are genuinely
  // unsatisfiable yet and stay UNCLAIMED. This block only names the
  // position; it never invents evidence and never touches games 1-3.
  const game4 = opts.game === 4;
  let pack4EndingProof = null;
  if (game4) {
    fullPlaythroughVerified = false;
    pack4EndingProof = {
      proven: [...observedEndingsLive],
      provenCount: observedEndingsLive.length,
      requestedCount: expectedEndings.length,
      missing: expectedEndings.filter((e) => !observedEndingsLive.includes(e)),
    };
    const pack4NoteParts = [];
    if (failed.length > 0) pack4NoteParts.push(`${failed.length} case(s) failed`);
    if (drift.length > 0) pack4NoteParts.push(`source drift during run (${drift.length} file(s))`);
    if (expectedEndings.length > 0) {
      if (pack4EndingProof.missing.length > 0) {
        pack4NoteParts.push(`missing browser-live ending evidence for ending(s): ${pack4EndingProof.missing.join(', ')} (pack-4 walks carry coverage.endings with no endingEvidence entry; trace/readback/store legs unsatisfiable yet)`);
      }
      pack4NoteParts.push('pack-4 op111 walks are site-arrival walks from the ?inspect=1 host boot, not full-playthrough proof: fullPlaythroughVerified stays false by design');
    }
    gateNote = pack4NoteParts.length > 0
      ? `${pack4NoteParts.join('; ')}. INCOMPLETE, never PASS.`
      : gateNote;
  }

  let status = 'PASS';
  if (failed.length > 0 || exitCode !== 0 || results.length === 0) {
    // No zero-tests PASS: an empty result set is a harness failure.
    if (results.length === 0) {
      harnessWarnings.push('harness produced zero results for a non-empty plan');
    }
    status = 'FAIL';
    exitCode = 1;
  } else if (expectedEndings.length > 0 && !(game2 ? (modelConsistencyVerified || fullPlaythroughVerified) : fullPlaythroughVerified)) {
    status = 'INCOMPLETE';
    exitCode = 1;
  } else if (game2 && expectedEndings.length > 0 && unreachableEndings.length > 0) {
    // A required-ending run with named exclusions can never report a clean
    // 30/30: the gate says how much was actually proven and stops at
    // INCOMPLETE (loud, nonzero), never PASS.
    status = 'INCOMPLETE';
    exitCode = 1;
  } else if (drift.length > 0) {
    status = 'INCOMPLETE';
    gateNote = `Source drift during run (${drift.length} file(s) changed); mixed versions prove nothing. INCOMPLETE, never PASS.`;
    exitCode = 1;
  }
  if (expectedEndings.length === 0) fullPlaythroughVerified = false;

  const report = {
    tool: 'qa-headless',
    runId,
    startedAt,
    finishedAt: new Date().toISOString(),
    elapsedMs: Date.now() - runStarted,
    gitHead: gitHead(),
    fingerprints: {
      count: Object.keys(fingerprintsBefore).length,
      before: fingerprintsBefore,
      after: fingerprintsAfter,
    },
    drift,
    baseUrl,
    remote,
    filter: opts.filter,
    game: opts.game,
    requireEnding: requireLabel,
    expectedEndings,
    observedEndingsLive,
    endingsWithoutEvidence,
    endingEvidencePolicy:
      'coverage.endings count only with details.endingEvidence[{ending, newgame:{action(>=4), trace(>=2 ordered steps, every step in the recorded event stream)}, terminal:{readback(>=8, verbatim in runner-observed terminal text), boundary}, store:{key, path}}], validated against runner-observed start/end localStorage (bit must be newly set, never preloaded) — browser-live PASS only. Pack-4 key roomofprey4.profile uses its native 11-byte 2-bit MSB bank (byteIndex=ending>>2, shift=2*(3-(ending&3)), fresh unlock value exactly 1)',
    observedMapsLive,
    observedFeaturesLive,
    fullPlaythroughVerified,
    ...(game2 ? {
      modelConsistencyVerified,
      realInputVerified,
      nativeStartVerified,
      provenEndingCount: observedEndingsLive.length,
      requestedEndingCount: expectedEndings.length,
      unreachableEndings,
      inputLayersByCase: Object.fromEntries(results.map((r) => [r.id, r.coverage.inputLayer ?? null])),
      game2GateMeaning:
        'modelConsistencyVerified = same computation as fullPlaythroughVerified (all non-excluded required endings proven by browser-live evidence, zero failures, zero drift); realInputVerified = every ending-claiming case carries coverage.inputLayer === "canvas-input"; nativeStartVerified = the run contains a case that started the game without ?inspect=1; fullPlaythroughVerified is true only when every required ending is proven by a full plain or native canvas lane (details.phaseLog.mode === "plain-step-by-step" or "native-canvas-step-by-step", or details.coverage.inputLayer === "canvas-input") with no fast-playthrough/prefix-checkpoint/skip-drive feature, and stays false for the fast lane',
    } : {}),
    ...(game4 ? {
      pack4EndingProof,
      game4GateMeaning:
        'pack-4 op111 ending walks are site-arrival walks from the ?inspect=1 host boot, never full-playthrough proof: fullPlaythroughVerified is always false for --game 4; proven counts browser-live evidence only (pack-4 walks today carry coverage.endings with no endingEvidence entry, so trace/readback/store legs stay unclaimed)',
    } : {}),
    status,
    gateNote,
    workersRequested: opts.workers,
    workersUsed: Math.min(opts.workers, selected.length),
    maxObservedActiveCases,
    caseTimeoutMsOverride: opts.caseTimeoutMs,
    defaultCaseTimeoutMs: opts.defaultCaseTimeoutMs,
    caseCleanupMs: opts.caseCleanupMs,
    caseBudgets: selected.map((c) => ({ id: c.id, runBudgetMs: effectiveCaseTimeoutMs(c, opts) })),
    chrome: { executable: chromePath, envOverride: process.env.QA_HEADLESS_CHROME_PATH || null },
    counts: {
      total: results.length,
      pass: results.length - failed.length,
      fail: failed.length,
      skipped: skipped.length,
    },
    plannedIds,
    completedIds: results.map((r) => r.id),
    missingIds,
    harnessWarnings,
    warnings,
    schemaErrors,
    results,
    skipped,
    // Only documented harmless exception: local /favicon.ico is 204; a remote
    // favicon 404 is ignored. Everything else HTTP>=400 fails its case.
    harmlessNetworkExceptions: ['favicon.ico (204 locally, ignored remotely)'],
    mediaPolicy:
      'exact net::ERR_ABORTED on media resources only, verified by HTTP 200 exact (abort-backed header check, oversized fatal before decode) + zero MediaErrors + real Chromium AudioContext.decodeAudioData with in-browser abort/stream-cap/decode/close bounds (exact 200, advertised + incremental byte caps, OggS/container + positive duration/channels/sampleRate); generic application/octet-stream accepted only for expected audio paths with successful decode and kept as MIME-mismatch warning with original MIME + decode evidence; all other aborts/404s/5xx/stalled/oversized/truncated/corrupt bytes are fatal',
  };

  try {
    await mkdir(outDir, { recursive: true });
    await withTimeout(
      (async () => {
        await writeFile(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
        await writeFile(join(outDir, 'report.md'), renderMarkdown(report), 'utf8');
      })(),
      60000,
      'report generation timed out',
    );
    console.log(`report: ${resolve(outDir)}`);
    console.log(`status: ${status} (pass ${report.counts.pass}/${report.counts.total})`);
    console.log(`fullPlaythroughVerified: ${fullPlaythroughVerified}`);
    if (game2) {
      console.log(`modelConsistencyVerified: ${modelConsistencyVerified}`);
      console.log(`realInputVerified: ${realInputVerified}`);
      console.log(`nativeStartVerified: ${nativeStartVerified}`);
      console.log(`pack-2 ending proof: ${observedEndingsLive.length} proven of ${expectedEndings.length} requested `
        + `(observed: ${observedEndingsLive.length > 0 ? observedEndingsLive.join(',') : 'none'})`);
      if (unreachableEndings.length > 0) {
        console.log(`excluded (unreachable, not counted as proven): ${unreachableEndings.map((u) => `${u.ending}=${u.tag}`).join(', ')}`);
      }
      const layers = [...new Set(results.map((r) => r.coverage.inputLayer).filter((v) => typeof v === 'string'))];
      console.log(`inputLayers seen: ${layers.length > 0 ? layers.join(', ') : '(none tagged)'}`);
    }
    if (game4) {
      console.log(`pack-4 ending proof: ${pack4EndingProof.provenCount} proven of ${pack4EndingProof.requestedCount} requested `
        + `(observed: ${pack4EndingProof.proven.length > 0 ? pack4EndingProof.proven.join(',') : 'none'}; site-arrival walks are never full-playthrough proof)`);
    }
    if (drift.length > 0) console.log(`drift: ${drift.length} file(s) changed during run (see report)`);
    if (status === 'INCOMPLETE') console.log(`gate: ${gateNote}`);
  } catch (reportError) {
    // Never let report generation mask real case results.
    console.error(`Report generation failed (case results preserved): ${errorMessage(reportError)}`);
    if (exitCode === 0) exitCode = 1;
  }
  process.exit(exitCode);
}

// Import-safe exports for focused orchestration probes (tests/*.test.js):
// importing this module must not launch the runner.
export {
  DEFAULT_CASE_TIMEOUT_MS,
  CASE_TIMEOUT_MIN_MS,
  OVERALL_SLACK_MS,
  STORAGE_SNAPSHOT_BUDGET,
  DEFAULT_CONTEXT_OPTIONS,
  parseArgs,
  parseRequireEnding,
  loadCases,
  effectiveCaseTimeoutMs,
  resolveContextOptions,
  isMobileCase,
  applyStorageBudget,
  selectOriginStorage,
  captureContextStorage,
  validateEndingEvidence,
  // [p6-AO] (AJ handoff serve proof): the static server factory is exported
  // so a probe can drive the SHIPPED mapUrl + generic ranged path over HTTP
  // and prove /assets6/ answers 206 — no lane mounts a real <audio> (all
  // rop6 cases run ?inspect=1 with the recording proxy), so no browser lane
  // can exercise the arm.
  createStaticServer,
  realDirs,
  listenLocalhost,
  // [p6-HX] unsafe-port retry data + predicate (tests/qa-headless-port.test.js).
  CHROME_RESTRICTED_PORTS,
  isChromeRestrictedPort,
};

const invokedAsMain = (() => {
  try {
    return resolve(process.argv[1] ?? '') === join(ROOT, 'scripts', 'qa-headless.mjs');
  } catch {
    return false;
  }
})();
if (invokedAsMain) {
  await main();
}
