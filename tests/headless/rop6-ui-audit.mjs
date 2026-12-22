// @ts-check
/// <reference path="../../types/ambient.d.ts" />
/** Pack 6 inspect only live UI audit collector for the real built site.
 * Serves the existing local dist on loopback and drives Chromium with real
 * mouse clicks through title then screenrate then mainmenu then one hub
 * subscreen (episode form 28 replaces mainmenu form 25). Form ids come from the
 * forms.js registry where title is 33 and screenrate is 31 and mainmenu is
 * 25 and episode is 28 and the matching headless parity driver publishes
 * forms 28 and 25 in its episode ready marker. The audit API is read through
 * shell._rop6Audit only and pick stays diagnostic with no input dispatch.
 * Network is gated to loopback in the browser and every context is fresh so
 * no user storage is reused. Bounded evidence lands in live.json and canvas
 * PNG files inside the output directory. Usage exits 2 and failure exits 1.
 */
import * as fsPromises from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { sendStaticFile, createTrackedHttpServer } from '../../scripts/lib/http-static.mjs';
import { closeBrowserBounded, closeServerBounded, launchBrowserBounded } from '../../scripts/lib/node-resources.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const { mkdir, readFile, realpath, stat, writeFile } = /** @type {any} */ (fsPromises);
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const VIEW = { width: 1280, height: 768 };
const MOBILE_VIEW = { width: 390, height: 844 };
const DEFAULT_OUT = '.analysis/rop6-ui-audit/latest';
const DESIGN_W = 1280;
const DESIGN_H = 768;
const FORM_TITLE = 33;
const FORM_SCREENRATE = 31;
const FORM_MAINMENU = 25;
const FORM_EPISODE = 28;
const MODES = new Set(['title', 'mainmenu', 'screenrate', 'episode', 'play', null]);
const NODE_SOURCES = new Set(['layout', 'runtime']);
const FORBIDDEN_KEYS = new Set(['text', 'value', 'label', 'wrappedLines', 'caption']);
const INPUT_KEYS = new Set(['type', 'x', 'y', 'pickKey', 'screenBefore', 'screenAfter']);
const DRAW_KEYS = new Set(['kind', 'x', 'y', 'w', 'h']);
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const CHROME_RESTRICTED_PORTS = new Set([3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080]);

class UsageError extends Error {}

/** @param {unknown} e @returns {string} */
function errText(e) {
  const raw = e && typeof e === 'object' && 'message' in e ? String(/** @type {{ message?: unknown }} */ (e).message) : String(e);
  return raw.split(`${ROOT}/`).join('').split(ROOT).join('.').slice(0, 2000);
}

/** @returns {string} */
const usage = () => [
  'rop6-ui-audit — Pack 6 inspect only live UI audit collector',
  'Usage: node tests/headless/rop6-ui-audit.mjs [options]',
  `  --out-dir <dir>  output dir for live.json and canvas PNGs (default ${DEFAULT_OUT})`,
  '  --help           this text',
].join('\n');

/** @param {string[]} argv @returns {{ outDir: string }} */
function parseArgs(argv) {
  /** @type {{ outDir: string }} */ const opts = { outDir: DEFAULT_OUT };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    /** @returns {string} */
    const val = () => {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) throw new UsageError(`missing value for ${arg}`);
      i += 1;
      return v;
    };
    if (arg === '--out-dir') opts.outDir = val();
    else if (arg === '--help' || arg === '-h') { console.log(usage()); process.exit(0); }
    else throw new UsageError(`unknown argument: ${arg}`);
  }
  return opts;
}

/** @returns {Promise<{ server: any, baseUrl: string }>} loopback server for the local dist build */
async function startDistServer() {
  const distDir = await realpath(join(ROOT, 'dist'));
  const server = /** @type {any} */ (createTrackedHttpServer(async (req, res) => {
    try {
      const urlPath = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
      if (urlPath === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      const local = urlPath === '/' || urlPath === '/index.html' ? join(distDir, 'index.html') : join(distDir, urlPath.slice(1));
      let real = '';
      try { real = await realpath(local); } catch { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); return; }
      if (!(real === distDir || real.startsWith(distDir + sep))) { res.writeHead(400, { 'Content-Type': 'text/plain' }); res.end('Invalid path'); return; }
      await sendStaticFile(req, res, real);
    } catch {
      if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end('Resource unavailable'); }
    }
  }));
  /** @param {number} attempts @returns {Promise<string>} */
  const listen = (attempts) => new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') { reject(new Error('could not determine the local server port')); return; }
      if (CHROME_RESTRICTED_PORTS.has(addr.port) && attempts < 25) { server.close(() => resolvePromise(listen(attempts + 1))); return; }
      resolvePromise(`http://127.0.0.1:${addr.port}`);
    });
  });
  const baseUrl = await listen(0);
  return { server, baseUrl };
}

/** @returns {Promise<string | null>} */
async function findChrome() {
  /** @returns {string | null} */
  const playwrightChromePath = () => {
    try {
      const p = typeof chromium?.executablePath === 'function' ? chromium.executablePath() : null;
      return typeof p === 'string' && p !== '' ? p : null;
    } catch { return null; }
  };
  const pw = playwrightChromePath();
  const fromEnv = process.env.QA_HEADLESS_CHROME_PATH || process.env.PLAYWRIGHT_CHROME_PATH || process.env.CHROME_PATH;
  const candidates = [
    ...(fromEnv ? [fromEnv] : []),
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome-stable',
    '/opt/google/chrome/chrome',
    ...(pw ? [pw] : []),
  ];
  for (const candidate of candidates) {
    try { if ((await stat(candidate)).isFile()) return candidate; } catch { /* try the next candidate */ }
  }
  return null;
}

/**
 * @typedef {object} Oracle
 * @property {string | null} state
 * @property {string | null} paint
 * @property {string | null} paintLive
 * @property {string | null} screenRate
 * @property {string | null} mainmenu
 * @property {string | null} mainmenuPaint
 * @property {string | null} episodeReady
 * @property {string | null} theater
 * @property {string | null} text
 */

/** @param {import('playwright-core').Page} page @returns {Promise<Oracle>} read only dataset oracle */
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    const d = canvas?.dataset;
    /** @param {string | undefined} v @returns {string | null} */
    const pick = (v) => (v === undefined ? null : v);
    return {
      state: pick(d?.rop6State), paint: pick(d?.rop6Paint), paintLive: pick(d?.rop6PaintLive),
      screenRate: pick(d?.rop6ScreenRate), mainmenu: pick(d?.rop6Mainmenu),
      mainmenuPaint: pick(d?.rop6MainmenuPaint), episodeReady: pick(d?.rop6EpisodeReady),
      theater: pick(d?.rop6Theater), text: pick(d?.rop6Text),
    };
  });
}

/** @param {import('playwright-core').Page} page @param {string} label @param {number} timeoutMs @param {(o: Oracle) => boolean} predicate @returns {Promise<Oracle>} */
async function waitForOracle(page, label, timeoutMs, predicate) {
  const start = Date.now();
  /** @type {Oracle | null} */ let last = null;
  for (;;) {
    try { last = await oracle(page); } catch { last = null; }
    if (last && predicate(last)) return last;
    if (Date.now() - start > timeoutMs) throw new Error(`${label} did not settle within ${timeoutMs}ms; last state=${last?.state} paint=${last?.paint} screenRate=${last?.screenRate} mainmenu=${last?.mainmenu} episodeReady=${last?.episodeReady}`);
    await page.waitForTimeout(250);
  }
}

/** @param {Oracle} o @returns {boolean} */
const isTitle = (o) => o.state === 'title' && /^\d+\/\d+$/.test(o.paint ?? '');
/** @param {Oracle} o @returns {boolean} */
const isScreenRate = (o) => o.state === 'screenrate' && /^shown:31:/.test(o.screenRate ?? '');
/** @param {Oracle} o @returns {boolean} */
const isMainMenu = (o) => o.state === 'mainmenu' && /^hub:\d+:/.test(o.mainmenu ?? '') && /^\d+\/\d+\/\d+$/.test(o.mainmenuPaint ?? '');
/** @param {Oracle} o @returns {boolean} */
const isEpisode = (o) => o.state === 'episode' && o.episodeReady === 'forms:28,25';

/** @param {import('playwright-core').Page} page @param {string[]} log @param {string} label @param {number} dx @param {number} dy @returns {Promise<void>} real mouse click at a design point */
async function tapDesign(page, log, label, dx, dy) {
  const box = await page.evaluate(() => {
    const canvas = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
    if (!canvas) throw new Error('no #game canvas');
    const r = canvas.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const clientX = box.x + (dx * box.width) / DESIGN_W;
  const clientY = box.y + (dy * box.height) / DESIGN_H;
  await page.mouse.click(clientX, clientY);
  log.push(`click ${label} design (${dx},${dy})`);
}

/**
 * @typedef {{ pageErrors: string[], httpErrors: string[], requestFailures: string[], external: string[] }} Diag
 * @param {import('playwright-core').Page} page
 * @param {Diag} diag
 * @returns {void}
 */
function attachDiagnostics(page, diag) {
  page.on('pageerror', (err) => diag.pageErrors.push(errText(err)));
  page.on('response', (res) => { if (res.status() >= 400) diag.httpErrors.push(`${res.status()} ${res.url()}`); });
  page.on('requestfailed', (req) => diag.requestFailures.push(`${req.url()} ${req.failure()?.errorText ?? ''}`));
}

/**
 * Gate the browser context to loopback only and record every blocked attempt.
 * @param {import('playwright-core').BrowserContext} context
 * @param {Diag} diag
 * @returns {Promise<void>}
 */
async function gateNetwork(context, diag) {
  await context.route('**/*', async (route) => {
    let host = '';
    let protocol = '';
    try { const u = new URL(route.request().url()); host = u.hostname; protocol = u.protocol; } catch { /* malformed URL falls to abort */ }
    if (protocol === 'data:' || protocol === 'blob:' || protocol === 'about:' || LOOPBACK_HOSTS.has(host)) {
      await route.continue();
      return;
    }
    diag.external.push(route.request().url());
    await route.abort('blockedbyclient');
  });
}

/** @param {import('playwright-core').Page} page @returns {Promise<boolean>} true when the audit API and toggle are mounted */
async function waitAudit(page) {
  for (let i = 0; i < 160; i += 1) {
    try {
      const ready = await page.evaluate(() => {
        const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
        return document.documentElement.dataset.inspect === '1'
          && typeof shell?._rop6Audit?.snapshot === 'function'
          && typeof shell?._rop6Audit?.pick === 'function'
          && document.querySelector('#rop6-audit-toggle') !== null
          && document.querySelector('#rop6-audit-panel') !== null;
      });
      if (ready) return true;
    } catch { /* page still booting */ }
    await page.waitForTimeout(250);
  }
  return false;
}

/** @param {import('playwright-core').Page} page @returns {Promise<any>} detached audit snapshot or null */
async function auditSnapshot(page) {
  return page.evaluate(() => {
    const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
    return typeof shell?._rop6Audit?.snapshot === 'function' ? shell._rop6Audit.snapshot() : null;
  });
}

/**
 * Verify a live entry guide through the audit API and dismiss it.
 * The guide stays above its underlying form while the full surface router target wins picks.
 * Recorded guide taps must carry the dismiss pick key on down and up events.
 * @param {import('playwright-core').Page} page
 * @param {string} stage failure prefix label
 * @param {string[]} failures
 * @param {{ lane: 'mainmenu' | 'episode', underlyingFormId: number, expectedPages: number }} opts selected guide lane and parent form and page count
 * @returns {Promise<number>} dismissed page count
 */
async function verifyAndDismissEntryGuide(page, stage, failures, opts) {
  const { lane, underlyingFormId, expectedPages } = opts;
  /** @param {string} m @returns {void} */
  const fail = (m) => { failures.push(`[${stage}] entry guide ${m}`); };
  let live = false;
  let lastScreen = null;
  let lastStack = null;
  for (let i = 0; i < 40 && !live; i += 1) {
    const snap = await auditSnapshot(page).catch(() => null);
    const stack = Array.isArray(snap?.stack) ? snap.stack : [];
    const top = stack[stack.length - 1];
    const target = (Array.isArray(snap?.targets) ? snap.targets : [])
      .find((t) => t?.name === 'entry-guide-dismiss');
    lastScreen = snap?.screen ?? null;
    lastStack = stack;
    live = snap?.screen === 'entry-guide'
      && top?.formId === 36 && top?.source === 'entry-guide'
      && stack.some((e) => e?.formId === underlyingFormId)
      && target?.key === 'router36:entry-guide-dismiss'
      && target?.source === 'router' && target?.formId === 36
      && target?.rect?.x === 0 && target?.rect?.y === 0
      && target?.rect?.w === DESIGN_W && target?.rect?.h === DESIGN_H;
    if (!live) await page.waitForTimeout(250);
  }
  if (!live) {
    fail(`live audit layer absent with screen ${JSON.stringify(lastScreen)} and stack ${JSON.stringify(lastStack)}`);
  } else {
    const picks = await page.evaluate(() => {
      const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
      const audit = shell?._rop6Audit;
      if (!audit || typeof audit.pick !== 'function') return null;
      return [audit.pick(640, 384), audit.pick(58, 58)].map((p) => (
        p ? { key: p.key ?? null, source: p.source ?? null, name: p.name ?? null, formId: p.formId ?? null } : null
      ));
    }).catch(() => null);
    const picksOk = Array.isArray(picks) && picks.length === 2 && picks.every((p) => p
      && p.key === 'router36:entry-guide-dismiss' && p.source === 'router'
      && p.name === 'entry-guide-dismiss' && p.formId === 36);
    if (!picksOk) fail(`audit pick did not resolve the dismiss target and returned ${JSON.stringify(picks)}`);
  }
  let dismissed = 0;
  try {
    dismissed = await dismissEntryGuide(page, lane, { required: true });
  } catch (e) {
    fail(`required dismissal failed ${errText(e)}`);
  }
  if (dismissed !== 0 && dismissed !== expectedPages) fail(`dismissal returned ${dismissed} pages and the ${lane} lane has ${expectedPages}`);
  const after = await auditSnapshot(page).catch(() => null);
  const guideInputs = (Array.isArray(after?.inputs) ? after.inputs : [])
    .filter((i) => i?.screenBefore === 'entry-guide' && i?.pickKey === 'router36:entry-guide-dismiss');
  if (!guideInputs.some((i) => i?.type === 'pointerdown')
    || !guideInputs.some((i) => i?.type === 'pointerup')) {
    fail(`recorded guide taps miss a pointerdown or pointerup entry with the dismiss pick key`);
  }
  if (after?.screen === 'entry-guide') fail(`audit layer stayed active after dismissal`);
  return dismissed;
}

/**
 * Contract validation for one captured snapshot.
 * @param {string} name
 * @param {any} snap
 * @param {readonly number[]} expectedForms
 * @param {{ requireNodes: boolean, oracleText: string | null, expectedScreen: string, expectedModes: readonly (string | null)[], minInputs: number }} opts
 * @param {string[]} failures
 * @returns {{ stackFormIds: number[], nodeCount: number, inputCount: number, drawCount: number }}
 */
function validateSnapshot(name, snap, expectedForms, opts, failures) {
  const out = { stackFormIds: [], nodeCount: 0, inputCount: 0, drawCount: 0 };
  /** @param {string} m @returns {void} */
  const fail = (m) => { failures.push(`[${name}] ${m}`); };
  if (!snap || typeof snap !== 'object') { fail('snapshot() returned no object'); return out; }
  if (snap.format !== 'rop6-ui-audit-v1') fail(`format is ${JSON.stringify(snap.format)} and the contract wants rop6-ui-audit-v1`);
  if (!snap.surface || snap.surface.width !== DESIGN_W || snap.surface.height !== DESIGN_H) fail(`surface is ${JSON.stringify(snap.surface)} and the contract wants 1280x768 design space`);
  if (!MODES.has(snap.mode ?? null)) fail(`mode is ${JSON.stringify(snap.mode)} outside the contract set`);
  if (!opts.expectedModes.includes(snap.mode ?? null)) fail(`mode is ${JSON.stringify(snap.mode)} and the stage allows ${opts.expectedModes.map((m) => JSON.stringify(m)).join(' or ')}`);
  if (snap.screen !== opts.expectedScreen) fail(`screen is ${JSON.stringify(snap.screen)} and the stage expects ${opts.expectedScreen}`);
  if (!(snap.patchMode === null || typeof snap.patchMode === 'string')) fail('patchMode is neither string nor null');
  if (!Array.isArray(snap.stack)) fail('stack is not an array');
  if (!Array.isArray(snap.nodes)) fail('nodes is not an array');
  if (!Array.isArray(snap.targets)) fail('targets is not an array');
  if (!Array.isArray(snap.issues) || snap.issues.some((i) => typeof i !== 'string')) fail('issues is not an array of strings');
  const stack = Array.isArray(snap.stack) ? snap.stack : [];
  const nodes = Array.isArray(snap.nodes) ? snap.nodes : [];
  const targets = Array.isArray(snap.targets) ? snap.targets : [];
  out.stackFormIds = stack.map((e) => e?.formId).filter((v) => typeof v === 'number');
  out.nodeCount = nodes.length;
  if (stack.some((e) => typeof e?.formId !== 'number' || typeof e?.source !== 'string')) fail('a stack entry lacks a numeric formId or a string source');
  // The live host replaces the whole stack on each transition so the stage
  // stack must equal the expected form list exactly with no stale form left
  // active from the preceding stage.
  if (JSON.stringify(out.stackFormIds) !== JSON.stringify([...expectedForms])) {
    fail(`stack forms are ${out.stackFormIds.join(',')} and the stage expects exactly ${expectedForms.join(',')}`);
  }
  const expectedSet = new Set(expectedForms);
  for (const n of [...nodes, ...targets]) {
    if (typeof n?.formId === 'number' && !expectedSet.has(n.formId)) fail(`entry ${String(n.key)} carries form ${n.formId} outside the active stage forms`);
  }
  if (opts.requireNodes && nodes.length === 0) fail('nodes empty at the hub capture');
  /** @param {any} n @param {string} kindLabel @returns {void} */
  const checkNode = (n, kindLabel) => {
    if (!n || typeof n !== 'object') { fail(`${kindLabel} entry is not an object`); return; }
    if (typeof n.key !== 'string' || n.key === '' || /\s/.test(n.key)) fail(`${kindLabel} key is not a whitespace free identifier`);
    if (typeof n.formId !== 'number') fail(`${kindLabel} ${String(n.key)} lacks a numeric formId`);
    if (!(n.name === null || (typeof n.name === 'string' && !/\s/.test(n.name)))) fail(`${kindLabel} ${String(n.key)} name is not null or a whitespace free identifier`);
    const r = n.rect;
    if (!r || ![r.x, r.y, r.w, r.h].every((v) => typeof v === 'number' && Number.isFinite(v))) fail(`${kindLabel} ${String(n.key)} rect is not finite geometry`);
    if (!(n.clip === null || (n.clip && [n.clip.x, n.clip.y, n.clip.w, n.clip.h].every((v) => typeof v === 'number' && Number.isFinite(v))))) fail(`${kindLabel} ${String(n.key)} clip is neither null nor finite geometry`);
    if (!(n.visible === null || typeof n.visible === 'boolean')) fail(`${kindLabel} ${String(n.key)} visible is not boolean or null`);
    if (!(n.touchable === null || typeof n.touchable === 'boolean')) fail(`${kindLabel} ${String(n.key)} touchable is not boolean or null`);
    for (const bad of FORBIDDEN_KEYS) if (bad in n) fail(`${kindLabel} ${String(n.key)} leaks forbidden field ${bad}`);
  };
  nodes.forEach((n) => checkNode(n, 'node'));
  targets.forEach((n) => { checkNode(n, 'target'); if (n?.source !== 'router') fail(`target ${String(n?.key)} source is not router`); });
  if (nodes.some((n) => n?.source !== undefined && !NODE_SOURCES.has(n.source))) fail('a node source is outside layout and runtime');
  const keys = nodes.map((n) => n?.key);
  if (new Set(keys).size !== keys.length) fail('duplicate node keys');
  const inputs = Array.isArray(snap.inputs) ? snap.inputs : null;
  if (!inputs) fail('inputs history is missing from the mounted snapshot');
  else {
    out.inputCount = inputs.length;
    if (inputs.length < opts.minInputs) fail(`inputs history holds ${inputs.length} entries and the stage requires at least ${opts.minInputs} after genuine clicks`);
    for (const inp of inputs) {
      if (!inp || typeof inp !== 'object') { fail('an input entry is not an object'); continue; }
      for (const k of Object.keys(inp)) if (!INPUT_KEYS.has(k)) fail(`an input entry leaks field ${k}`);
      if (!(Number.isInteger(inp.x) && inp.x >= 0 && inp.x < DESIGN_W && Number.isInteger(inp.y) && inp.y >= 0 && inp.y < DESIGN_H)) fail(`an input entry sits outside integer design coordinates at ${inp.x},${inp.y}`);
    }
  }
  const draws = Array.isArray(snap.draws) ? snap.draws : null;
  if (!draws) fail('draws history is missing from the mounted snapshot');
  else {
    out.drawCount = draws.length;
    for (const d of draws) {
      if (!d || typeof d !== 'object') { fail('a draw entry is not an object'); continue; }
      for (const k of Object.keys(d)) if (!DRAW_KEYS.has(k)) fail(`a draw entry leaks field ${k}`);
      if (![d.x, d.y, d.w, d.h].every((v) => typeof v === 'number' && Number.isFinite(v))) fail('a draw entry lacks finite geometry');
      if (d.kind !== 'image' && d.kind !== 'rect') fail(`a draw entry kind is ${JSON.stringify(d.kind)} outside image and rect`);
    }
  }
  const json = JSON.stringify(snap);
  const liveText = opts.oracleText ?? '';
  if (liveText.length > 8 && json.includes(liveText)) fail('snapshot JSON contains live game text from the canvas dataset');
  return out;
}

/** @param {Diag} diag @param {string} stage @param {string[]} failures @returns {void} */
function diagFailures(diag, stage, failures) {
  if (diag.pageErrors.length > 0) failures.push(`${stage} page errors ${diag.pageErrors.slice(0, 4).join(' | ')}`);
  if (diag.httpErrors.length > 0) failures.push(`${stage} http errors ${diag.httpErrors.slice(0, 4).join(' | ')}`);
  if (diag.external.length > 0) failures.push(`${stage} non loopback requests blocked ${diag.external.slice(0, 4).join(' | ')}`);
}

/**
 * Capture one screen entry with its canvas PNG and contract validation.
 * @param {import('playwright-core').Page} page
 * @param {string} name
 * @param {readonly number[]} expectedForms
 * @param {string} outAbs
 * @param {string[]} failures
 * @param {{ requireNodes: boolean, expectedScreen: string, expectedModes: readonly (string | null)[], minInputs: number, requiredNames: readonly string[], pickPoints: readonly { label: string, name: string, x: number, y: number }[], expectedRects: readonly { name: string, rect: { x: number, y: number, w: number, h: number } }[] }} opts
 * @returns {Promise<{ name: string, snapshot: any, stackFormIds: number[], nodeCount: number, inputCount: number, drawCount: number, png: string | null, pngWidth: number | null, pngHeight: number | null, pickKey: string | null }>}
 */
async function captureScreen(page, name, expectedForms, outAbs, failures, opts) {
  /** @type {Oracle | null} */ let orc = null;
  try { orc = await oracle(page); } catch { orc = null; }
  const snap = await auditSnapshot(page);
  const info = validateSnapshot(name, snap, expectedForms, { requireNodes: opts.requireNodes, oracleText: orc?.text ?? null, expectedScreen: opts.expectedScreen, expectedModes: opts.expectedModes, minInputs: opts.minInputs }, failures);
  const targetNames = new Set(Array.isArray(snap?.targets) ? snap.targets.map((n) => n?.name) : []);
  for (const requiredName of opts.requiredNames) {
    if (!targetNames.has(requiredName)) failures.push(`[${name}] required audit target ${requiredName} is absent from snapshot targets`);
  }
  /** @type {string | null} */ let png = null;
  /** @type {number | null} */ let pngWidth = null;
  /** @type {number | null} */ let pngHeight = null;
  try {
    const canvas = page.locator('#game');
    if ((await canvas.count()) > 0) {
      // Capture at the current rendered CSS size with no resize or upscale
      // so inspect mode shrinkage stays visible in the saved PNG itself.
      const cssBox = await page.evaluate(() => {
        const el = document.getElementById('game');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height };
      });
      png = `${name}.png`;
      const pngPath = join(outAbs, png);
      await canvas.screenshot({ path: pngPath });
      const bytes = /** @type {Buffer} */ (await readFile(pngPath));
      const isPng = bytes.length >= 24 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
      if (!isPng) failures.push(`[${name}] canvas screenshot is not a PNG file`);
      else {
        pngWidth = bytes.readUInt32BE(16);
        pngHeight = bytes.readUInt32BE(20);
      }
      if (!(pngWidth > 0) || !(pngHeight > 0)) failures.push(`[${name}] PNG IHDR size is not positive at ${pngWidth}x${pngHeight}`);
      else if (cssBox && (Math.abs(pngWidth - cssBox.width) > 1 || Math.abs(pngHeight - cssBox.height) > 1)) {
        failures.push(`[${name}] PNG IHDR size ${pngWidth}x${pngHeight} disagrees with the CSS canvas box ${cssBox.width}x${cssBox.height}`);
      }
    } else {
      failures.push(`[${name}] no #game canvas element to screenshot`);
    }
  } catch (e) { failures.push(`[${name}] canvas screenshot failed ${errText(e)}`); }
  const targets = Array.isArray(snap?.targets) ? snap.targets : [];
  for (const expected of opts.expectedRects) {
    const found = targets.find((t) => t?.name === expected.name);
    if (!found) failures.push(`[${name}] anchored rect target ${expected.name} is absent from snapshot targets`);
    else if (!found.rect || found.rect.x !== expected.rect.x || found.rect.y !== expected.rect.y || found.rect.w !== expected.rect.w || found.rect.h !== expected.rect.h) {
      failures.push(`[${name}] anchored rect for ${expected.name} is ${JSON.stringify(found.rect)} and the live hit rect expects ${JSON.stringify(expected.rect)}`);
    }
  }
  // Diagnostic pick must resolve router targets on every screen. Known
  // design points are checked by target name and every other active router
  // target is checked at its own centre on these non-overlapping screens.
  /** @type {{ label: string, x: number, y: number, expectedKey: string | null }[]} */
  const probes = [];
  for (const point of opts.pickPoints) {
    const target = targets.find((t) => t?.name === point.name);
    probes.push({ label: point.label, x: point.x, y: point.y, expectedKey: target?.key ?? null });
    if (!target) failures.push(`[${name}] pick target ${point.name} for ${point.label} is absent from snapshot targets`);
  }
  for (const target of targets) {
    const r = target?.rect;
    if (target?.visible === false || target?.touchable === false || !r || !(r.w > 0) || !(r.h > 0)) continue;
    probes.push({ label: `centre ${String(target.name)}`, x: r.x + r.w / 2, y: r.y + r.h / 2, expectedKey: target.key });
  }
  const pickedList = await page.evaluate((points) => {
    const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
    const audit = shell?._rop6Audit;
    if (!audit || typeof audit.pick !== 'function') return points.map(() => null);
    return points.map((p) => {
      try {
        const picked = audit.pick(p.x, p.y);
        return picked ? { key: picked.key ?? null, source: picked.source ?? null } : null;
      } catch { return null; }
    });
  }, probes).catch(() => probes.map(() => null));
  /** @type {string | null} */ let pickKey = null;
  probes.forEach((probe, index) => {
    const picked = pickedList[index] ?? null;
    if (!picked || picked.source !== 'router' || typeof picked.key !== 'string' || picked.key === '') {
      failures.push(`[${name}] pick at ${probe.label} (${probe.x},${probe.y}) returned no router target`);
      return;
    }
    if (probe.expectedKey !== null && picked.key !== probe.expectedKey) {
      failures.push(`[${name}] pick at ${probe.label} (${probe.x},${probe.y}) resolved ${picked.key} and the expected router target is ${probe.expectedKey}`);
      return;
    }
    if (index === 0) pickKey = picked.key;
  });
  if (pickKey === null) failures.push(`[${name}] primary pick point produced no router pickKey`);
  return { name, snapshot: snap, ...info, png, pngWidth, pngHeight, pickKey };
}

/**
 * Panel toggle and overlay and export and disposal checks on the live page.
 * @param {import('playwright-core').Page} page
 * @param {string} outAbs
 * @param {string[]} log
 * @returns {Promise<{ toggle: boolean, overlayRects: number, overlayPointerEventsNone: boolean, noInterference: boolean, exportFile: string | null, exportValid: boolean, disposal: boolean }>}
 */
async function checkPanel(page, outAbs, log) {
  const out = { toggle: false, overlayRects: 0, overlayPointerEventsNone: false, noInterference: false, exportFile: null, exportValid: false, disposal: false };
  const toggle = page.locator('#rop6-audit-toggle');
  const panel = page.locator('#rop6-audit-panel');
  const overlay = page.locator('#rop6-audit-overlay');
  const collapsedPanelHidden = !(await panel.isVisible().catch(() => false));
  const toggleText = await toggle.textContent().catch(() => '');
  await toggle.click();
  await page.waitForTimeout(600);
  const opened = (await toggle.getAttribute('aria-expanded').catch(() => null)) === 'true'
    && await panel.isVisible().catch(() => false)
    && typeof toggleText === 'string' && toggleText.includes('검수');
  out.overlayRects = await overlay.locator('rect').count().catch(() => 0);
  out.overlayPointerEventsNone = await page.evaluate(() => {
    const el = document.querySelector('#rop6-audit-overlay');
    return Boolean(el && getComputedStyle(el).pointerEvents === 'none');
  }).catch(() => false);
  const viewBoxOk = await page.evaluate(() => document.querySelector('#rop6-audit-overlay')?.getAttribute('viewBox') === '0 0 1280 768').catch(() => false);
  log.push(`panel open toggle=${opened} rects=${out.overlayRects} viewBoxOk=${viewBoxOk}`);
  // Pointer reach test with the panel open. The audit input counter must
  // grow after a real canvas centre click so overlay rendering cannot be
  // eating game taps.
  const before = await auditSnapshot(page).then((s) => (Array.isArray(s?.inputs) ? s.inputs.length : 0)).catch(() => 0);
  await tapDesign(page, log, 'panel open canvas centre probe', 640, 384).catch(() => {});
  // The hub-episode centre tap starts play so the panel probe is only
  // interference free once the audit snapshot settles into play mode.
  let reachedPlay = false;
  for (let i = 0; i < 40 && !reachedPlay; i += 1) {
    const snapNow = await auditSnapshot(page).catch(() => null);
    const count = Array.isArray(snapNow?.inputs) ? snapNow.inputs.length : 0;
    if (count > before) out.noInterference = true;
    if (snapNow?.mode === 'play') reachedPlay = true;
    else await page.waitForTimeout(250);
  }
  out.noInterference = out.noInterference && reachedPlay;
  if (!reachedPlay) log.push('panel open centre tap did not settle into play mode');
  try {
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 8000 }),
      page.locator('#rop6-audit-export').click(),
    ]);
    const suggested = dl.suggestedFilename();
    const safeName = /^[A-Za-z0-9._-]+$/.test(suggested) ? suggested : 'rop6-ui-audit-export.json';
    const target = join(outAbs, safeName);
    await dl.saveAs(target);
    const parsed = JSON.parse(await readFile(target, 'utf8'));
    out.exportFile = safeName;
    const exportedStack = Array.isArray(parsed?.stack) ? parsed.stack : [];
    const exportedNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
    const exportedTargets = Array.isArray(parsed?.targets) ? parsed.targets : [];
    out.exportValid = parsed?.format === 'rop6-ui-audit-v1'
      && parsed?.surface?.width === DESIGN_W && parsed?.surface?.height === DESIGN_H
      && Array.isArray(parsed?.nodes)
      && parsed?.mode === 'play'
      && exportedStack.some((e) => e?.formId === 1)
      && !exportedStack.some((e) => e?.formId === FORM_EPISODE)
      && exportedNodes.every((n) => n?.formId !== FORM_EPISODE)
      && exportedTargets.every((n) => n?.formId !== FORM_EPISODE);
    if (!out.exportValid) log.push(`export parsed but contract check failed from ${safeName}`);
  } catch (e) {
    log.push(`export download unobserved ${errText(e)}`);
  }
  await toggle.click().catch(() => {});
  await page.waitForTimeout(300);
  const closedNow = (await toggle.getAttribute('aria-expanded').catch(() => null)) !== 'true'
    && !(await panel.isVisible().catch(() => false));
  out.toggle = collapsedPanelHidden && opened && closedNow && out.overlayRects > 0 && viewBoxOk;
  out.disposal = await page.evaluate(() => {
    const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
    if (typeof shell?._rop6Host?.dispose !== 'function') return false;
    shell._rop6Host.dispose();
    return !shell._rop6Audit
      && document.querySelector('#rop6-audit-toggle') === null
      && document.querySelector('#rop6-audit-panel') === null
      && document.querySelector('#rop6-audit-overlay') === null;
  }).catch(() => false);
  return out;
}

/**
 * Routed theater tabs in inspect mode inside one ephemeral context.
 * Navigates with real clicks only from title through the hub and shop into
 * the theater story screen, then walks the bottom bar tabs in order. The
 * stack form sequence and picked router tab names are returned as extras
 * evidence only when every tab checks out.
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {string[]} failures
 * @returns {Promise<{ forms: number[], picks: string[] } | null>}
 */
async function checkTheaterTabs(browser, baseUrl, failures) {
  /** @type {Diag} */ const diag = { pageErrors: [], httpErrors: [], requestFailures: [], external: [] };
  /** @type {any} */ let ctx = null;
  /** @type {number[]} */ const forms = [];
  /** @type {string[]} */ const picks = [];
  /** @param {string} m @returns {void} */
  const fail = (m) => { failures.push(`[theater] ${m}`); };
  try {
    ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, acceptDownloads: true });
    await gateNetwork(ctx, diag);
    const page = await ctx.newPage();
    attachDiagnostics(page, diag);
    /** @type {string[]} */ const log = [];
    await page.goto(`${baseUrl}/?game=6&inspect=1&nosw=1`, { waitUntil: 'domcontentloaded' });
    if (!(await waitAudit(page))) throw new Error('audit API or panel not ready under inspect');
    await waitForOracle(page, 'theater boot title', 60_000, isTitle);
    await tapDesign(page, log, 'title centre', 640, 384);
    await waitForOracle(page, 'theater screenrate form 31', 30_000, isScreenRate);
    await page.waitForTimeout(1000);
    await tapDesign(page, log, 'screenrate Type 1', 870, 501);
    await page.waitForTimeout(400);
    await tapDesign(page, log, 'screenrate Decision', 651, 711);
    await waitForOracle(page, 'theater mainmenu hub', 30_000, isMainMenu);
    await page.waitForTimeout(2000);
    /**
     * Poll the live audit snapshot until its stack top reaches a form.
     * @param {number} formId @param {number} timeoutMs @returns {Promise<any>}
     */
    const waitStackTop = async (formId, timeoutMs) => {
      const start = Date.now();
      /** @type {any} */ let snap = null;
      for (;;) {
        snap = await auditSnapshot(page).catch(() => null);
        const stack = Array.isArray(snap?.stack) ? snap.stack : [];
        if (stack[stack.length - 1]?.formId === formId) return snap;
        if (Date.now() - start > timeoutMs) throw new Error(`stack top did not reach form ${formId} within ${timeoutMs}ms; last stack ${JSON.stringify(stack)}`);
        await page.waitForTimeout(250);
      }
    };
    const theaterGuidePages = await verifyAndDismissEntryGuide(page, 'theater', failures, {
      lane: 'mainmenu', underlyingFormId: FORM_MAINMENU, expectedPages: 2,
    });
    log.push(`theater mainmenu entry guide dismissed ${theaterGuidePages} page(s)`);
    await tapDesign(page, log, 'hub ShopBtn', 246, 571);
    await waitStackTop(30, 20_000);
    await page.waitForTimeout(800);
    await tapDesign(page, log, 'shop Slot 6 Mist Theater', 965, 391);
    await page.waitForTimeout(400);
    await tapDesign(page, log, 'shop LinkBtn to Mist Theater', 1151, 578);
    await waitForOracle(page, 'theater story form 43', 30_000, (o) => /^screen:43/.test(o.theater ?? ''));
    let snap = await waitStackTop(43, 20_000);
    forms.push(43);
    /** @param {any} s @returns {void} */
    const checkNoEditTargets = (s) => {
      const leaked = (Array.isArray(s?.targets) ? s.targets : []).some((t) => String(t?.name ?? '').includes('BottomBar_Edit_Touch'));
      if (leaked) fail('BottomBar_Edit_Touch targets leaked into snapshot targets');
    };
    checkNoEditTargets(snap);
    const tabs = [
      { form: 44, name: 'm_pnlBottomBar_Touch_SceneBtn' },
      { form: 45, name: 'm_pnlBottomBar_Touch_StorageBtn' },
      { form: 46, name: 'm_pnlBottomBar_Touch_BoardBtn' },
      { form: 43, name: 'm_pnlBottomBar_Touch_StartBtn' },
      { form: 47, name: 'm_pnlBottomBar_Touch_OtherBtn' },
      { form: 43, name: 'm_pnlBottomBar_Touch_StartBtn' },
    ];
    for (const tab of tabs) {
      // Every tab assertion runs on the source form before the tap because
      // the destination form rebuilds its own target list during navigation.
      const sourceForm = forms[forms.length - 1];
      const stackNow = Array.isArray(snap?.stack) ? snap.stack : [];
      if (stackNow[stackNow.length - 1]?.formId !== sourceForm) { fail(`stack top is not form ${sourceForm} before tapping ${tab.name}`); break; }
      checkNoEditTargets(snap);
      const target = (Array.isArray(snap?.targets) ? snap.targets : []).find((t) => t?.name === tab.name);
      if (!target || target.source !== 'router' || target.visible !== true || target.touchable !== true || target.formId !== sourceForm || !target.rect) {
        fail(`tab ${tab.name} is not a visible touchable router target on current form ${sourceForm}`);
        break;
      }
      if (target.rect.y !== 658) fail(`anchored ${tab.name} rect y is ${target.rect.y} on form ${sourceForm} and the live hit rect expects 658`);
      const centre = { x: target.rect.x + target.rect.w / 2, y: target.rect.y + target.rect.h / 2 };
      const picked = await page.evaluate(({ x, y }) => {
        const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
        return typeof shell?._rop6Audit?.pick === 'function' ? shell._rop6Audit.pick(x, y) : null;
      }, centre).catch(() => null);
      if (!picked || picked.key !== target.key || picked.source !== 'router') {
        fail(`pick at ${tab.name} centre resolved ${JSON.stringify(picked?.key ?? null)} and the expected router target is ${target.key}`);
        break;
      }
      const pickedName = String(picked.name ?? tab.name);
      await tapDesign(page, log, `theater tab ${tab.name}`, centre.x, centre.y);
      await waitForOracle(page, `theater screen ${tab.form}`, 20_000, (o) => new RegExp(`^screen:${tab.form}`).test(o.theater ?? ''));
      snap = await waitStackTop(tab.form, 20_000);
      forms.push(tab.form);
      picks.push(pickedName);
    }
  } catch (e) { fail(errText(e)); }
  finally { if (ctx) await ctx.close().catch(() => {}); }
  diagFailures(diag, '[theater]', failures);
  return forms.length === 7 && picks.length === 6 ? { forms, picks } : null;
}

/**
 * Plain mode absence and mobile viewport checks in fresh contexts.
 * @param {import('playwright-core').Browser} browser
 * @param {string} baseUrl
 * @param {string[]} failures
 * @returns {Promise<{ plain: any, mobile: any }>}
 */
async function checkPlainAndMobile(browser, baseUrl, failures) {
  /** @type {any} */ const plain = { inspectFlag: null, hasAudit: null, hasToggle: false, hasPanel: false };
  /** @type {any} */ const mobile = { surface: null, inputsAfterTap: 0, auditPresent: false, panelOpened: false, overlayAligned: false, overlayDelta: null, noOcclusion: false, svgRemovedOnClose: false };
  /** @type {Diag} */ const plainDiag = { pageErrors: [], httpErrors: [], requestFailures: [], external: [] };
  /** @type {any} */ let ctx = null;
  try {
    ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, acceptDownloads: true });
    await gateNetwork(ctx, plainDiag);
    const page = await ctx.newPage();
    attachDiagnostics(page, plainDiag);
    await page.goto(`${baseUrl}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    await waitForOracle(page, 'plain mode title', 60_000, isTitle);
    await page.waitForTimeout(1500);
    const probe = await page.evaluate(() => {
      const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
      return {
        inspectFlag: document.documentElement.dataset.inspect ?? null,
        hasAudit: Boolean(shell?._rop6Audit),
        hasToggle: document.querySelector('#rop6-audit-toggle') !== null,
        hasPanel: document.querySelector('#rop6-audit-panel') !== null,
      };
    });
    Object.assign(plain, probe);
    if (probe.inspectFlag === '1') failures.push('[plain] dataset inspect is 1 without the inspect parameter');
    if (probe.hasAudit || probe.hasToggle || probe.hasPanel) failures.push('[plain] audit surface present without the inspect parameter');
  } catch (e) { failures.push(`[plain] ${errText(e)}`); }
  finally { if (ctx) await ctx.close().catch(() => {}); }
  diagFailures(plainDiag, '[plain]', failures);
  plain.requestFailures = plainDiag.requestFailures;

  /** @type {Diag} */ const mobDiag = { pageErrors: [], httpErrors: [], requestFailures: [], external: [] };
  /** @type {any} */ let mctx = null;
  try {
    mctx = await browser.newContext({ viewport: MOBILE_VIEW, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true });
    await gateNetwork(mctx, mobDiag);
    const page = await mctx.newPage();
    attachDiagnostics(page, mobDiag);
    await page.goto(`${baseUrl}/?game=6&inspect=1&nosw=1`, { waitUntil: 'domcontentloaded' });
    if (!(await waitAudit(page))) throw new Error('mobile audit API or panel not ready under inspect');
    await waitForOracle(page, 'mobile title', 60_000, isTitle);
    const snap0 = await auditSnapshot(page);
    mobile.auditPresent = true;
    mobile.surface = snap0?.surface ?? null;
    if (!snap0?.surface || snap0.surface.width !== DESIGN_W || snap0.surface.height !== DESIGN_H) failures.push('[mobile] snapshot surface is not the 1280x768 design space');
    // Open the guide panel with a real touch on the collapsed toggle and
    // wait until the panel actually shows before judging any geometry.
    const toggleLocator = page.locator('#rop6-audit-toggle');
    const panelLocator = page.locator('#rop6-audit-panel');
    /** @returns {Promise<boolean>} */
    const touchToggle = async () => {
      const box = await toggleLocator.boundingBox().catch(() => null);
      if (!box) return false;
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      return true;
    };
    if (!(await touchToggle())) throw new Error('mobile audit toggle has no bounding box to touch');
    for (let i = 0; i < 40 && !mobile.panelOpened; i += 1) {
      mobile.panelOpened = await panelLocator.isVisible().catch(() => false);
      if (!mobile.panelOpened) await page.waitForTimeout(250);
    }
    if (!mobile.panelOpened) failures.push('[mobile] touch on the audit toggle did not open the guide panel');
    // The overlay SVG must track the rendered canvas box within one pixel.
    // Poll because panel alignment settles on the next animation frame.
    for (let i = 0; i < 40 && !mobile.overlayAligned; i += 1) {
      const boxes = await page.evaluate(() => {
        const canvasEl = document.getElementById('game');
        const overlayEl = document.getElementById('rop6-audit-overlay');
        if (!canvasEl || !overlayEl) return null;
        const c = canvasEl.getBoundingClientRect();
        const o = overlayEl.getBoundingClientRect();
        const cl = Number.isFinite(canvasEl.clientLeft) ? canvasEl.clientLeft : 0;
        const ct = Number.isFinite(canvasEl.clientTop) ? canvasEl.clientTop : 0;
        const cw = canvasEl.clientWidth > 0 ? canvasEl.clientWidth : c.width;
        const ch = canvasEl.clientHeight > 0 ? canvasEl.clientHeight : c.height;
        const box = { x: c.left + cl, y: c.top + ct, width: cw, height: ch };
        const delta = Math.max(Math.abs(box.x - o.x), Math.abs(box.y - o.y), Math.abs(box.width - o.width), Math.abs(box.height - o.height));
        return { delta, canvas: box, overlay: { x: o.x, y: o.y, width: o.width, height: o.height } };
      }).catch(() => null);
      if (boxes) {
        mobile.overlayDelta = Math.round(boxes.delta * 100) / 100;
        if (boxes.delta <= 1) mobile.overlayAligned = true;
      }
      if (!mobile.overlayAligned) await page.waitForTimeout(250);
    }
    if (mobile.panelOpened && !mobile.overlayAligned) failures.push(`[mobile] overlay SVG misaligned with the canvas by ${mobile.overlayDelta}px`);
    // With the panel open a canvas centre touch must still reach the game.
    const inputsBefore = await auditSnapshot(page).then((s) => (Array.isArray(s?.inputs) ? s.inputs.length : 0)).catch(() => 0);
    const centreBox = await page.evaluate(() => {
      const canvasEl = /** @type {HTMLCanvasElement | null} */ (document.getElementById('game'));
      if (!canvasEl) return null;
      const r = canvasEl.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (centreBox) await page.touchscreen.tap(centreBox.x, centreBox.y);
    for (let i = 0; i < 40 && !mobile.noOcclusion; i += 1) {
      const snap = await auditSnapshot(page).catch(() => null);
      mobile.inputsAfterTap = Array.isArray(snap?.inputs) ? snap.inputs.length : 0;
      if (mobile.inputsAfterTap > inputsBefore) mobile.noOcclusion = true;
      else await page.waitForTimeout(250);
    }
    if (mobile.panelOpened && !mobile.noOcclusion) failures.push('[mobile] canvas touch with the guide panel open recorded no new audit input');
    if (mobile.inputsAfterTap === 0) failures.push('[mobile] touch tap recorded no audit input in design coordinates');
    // Closing with a real touch must remove the SVG from the document.
    if (mobile.panelOpened) {
      // Close through the actual visible panel button. The bottom toggle
      // sits hidden behind the open panel on mobile so tapping it would
      // never reach the close handler.
      const closeButton = page.locator('#rop6-audit-panel').getByRole('button', { name: 'UI 검수 패널 닫기' });
      await closeButton.tap({ timeout: 8000 }).catch((e) => failures.push(`[mobile] panel close button tap failed ${errText(e)}`));
      for (let i = 0; i < 40 && !mobile.svgRemovedOnClose; i += 1) {
        const gone = await page.evaluate(() => document.getElementById('rop6-audit-overlay') === null).catch(() => false);
        const panelHidden = !(await panelLocator.isVisible().catch(() => false));
        mobile.svgRemovedOnClose = gone && panelHidden;
        if (!mobile.svgRemovedOnClose) await page.waitForTimeout(250);
      }
    }
    if (mobile.panelOpened && !mobile.svgRemovedOnClose) failures.push('[mobile] closing the guide panel left the overlay SVG in the document');
  } catch (e) { failures.push(`[mobile] ${errText(e)}`); }
  finally { if (mctx) await mctx.close().catch(() => {}); }
  diagFailures(mobDiag, '[mobile]', failures);
  mobile.requestFailures = mobDiag.requestFailures;
  return { plain, mobile };
}

/** @returns {Promise<void>} */
async function main() {
  /** @type {{ outDir: string }} */ let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) {
    if (e instanceof UsageError) { console.error(errText(e)); console.error(usage()); process.exit(2); }
    throw e;
  }
  const outAbs = resolve(ROOT, opts.outDir);
  await mkdir(outAbs, { recursive: true });
  /** @type {string[]} */ const failures = [];
  /** @type {string[]} */ const log = [];
  /** @type {any[]} */ const screens = [];
  /** @type {any} */ let panel = null;
  /** @type {any} */ let extras = null;
  /** @type {Diag} */ const diag = { pageErrors: [], httpErrors: [], requestFailures: [], external: [] };
  /** @type {any} */ let browser = null;
  /** @type {any} */ let server = null;
  try {
    const chrome = await findChrome();
    if (!chrome) throw new Error('no Chromium executable found and QA_HEADLESS_CHROME_PATH is unset');
    browser = await launchBrowserBounded(() => chromium.launch({ executablePath: chrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] }), 60_000, 'browser launch exceeded 60000ms');
    const started = await startDistServer();
    const baseUrl = started.baseUrl;
    server = started.server;
    log.push(`serving local dist at ${baseUrl}`);
    const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, acceptDownloads: true });
    try {
      await gateNetwork(context, diag);
      const page = await context.newPage();
      attachDiagnostics(page, diag);
      await page.goto(`${baseUrl}/?game=6&inspect=1&nosw=1`, { waitUntil: 'domcontentloaded' });
      if (!(await waitAudit(page))) throw new Error('audit API or panel not ready under inspect (unobserved)');
      log.push('audit mounted under inspect');
      await waitForOracle(page, 'boot title', 60_000, isTitle);
      log.push('boot settled at the painted title');
      await page.waitForTimeout(800);
      screens.push(await captureScreen(page, 'title', [FORM_TITLE], outAbs, failures, { requireNodes: true, expectedScreen: 'title', expectedModes: ['title'], minInputs: 0, requiredNames: ['m_pnlTouch_AllOver'], pickPoints: [{ label: 'title tap', name: 'm_pnlTouch_AllOver', x: 640, y: 384 }], expectedRects: [] }));
      await tapDesign(page, log, 'title centre', 640, 384);
      await waitForOracle(page, 'screenrate form 31', 30_000, isScreenRate);
      log.push('screenrate form 31 shown');
      await page.waitForTimeout(1500);
      screens.push(await captureScreen(page, 'screenrate', [FORM_SCREENRATE], outAbs, failures, { requireNodes: true, expectedScreen: 'screenrate', expectedModes: ['screenrate'], minInputs: 1, requiredNames: ['m_pnlTouch_DecisionBtn'], pickPoints: [{ label: 'screenrate decision', name: 'm_pnlTouch_DecisionBtn', x: 651, y: 711 }], expectedRects: [] }));
      await tapDesign(page, log, 'screenrate Type 1', 870, 501);
      await page.waitForTimeout(400);
      await tapDesign(page, log, 'screenrate Decision', 651, 711);
      await waitForOracle(page, 'mainmenu hub', 30_000, isMainMenu);
      await page.waitForTimeout(2000);
      log.push('mainmenu hub settled');
      const guidePages = await verifyAndDismissEntryGuide(page, 'mainmenu', failures, {
        lane: 'mainmenu', underlyingFormId: FORM_MAINMENU, expectedPages: 2,
      });
      log.push(`mainmenu entry guide dismissed ${guidePages} page(s)`);
      const mainEntry = await captureScreen(page, 'mainmenu', [FORM_MAINMENU], outAbs, failures, {
        requireNodes: true, expectedScreen: 'mainmenu', expectedModes: ['mainmenu'], minInputs: 2,
        requiredNames: ['m_pnlTouch_OptionBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_PointBuyBtn', 'm_pnlTouch_EpisodeSelectBtn'],
        pickPoints: [
          { label: 'hub episode select', name: 'm_pnlTouch_EpisodeSelectBtn', x: 246, y: 340 },
          { label: 'hub option', name: 'm_pnlTouch_OptionBtn', x: 58, y: 58 },
          { label: 'hub postbox', name: 'm_pnlTouch_PostBoxBtn', x: 106, y: 732 },
          { label: 'hub pointbuy', name: 'm_pnlTouch_PointBuyBtn', x: 857, y: 732 },
        ],
        expectedRects: [
          { name: 'm_pnlTouch_PostBoxBtn', rect: { x: 0, y: 696, w: 212, h: 72 } },
          { name: 'm_pnlTouch_PointBuyBtn', rect: { x: 746, y: 696, w: 223, h: 72 } },
        ],
      });
      screens.push(mainEntry);
      const decisionInput = (Array.isArray(mainEntry.snapshot?.inputs) ? mainEntry.snapshot.inputs : [])
        .find((i) => i?.screenBefore === 'screenrate' && i?.screenAfter === 'entry-guide');
      if (!decisionInput || typeof decisionInput.pickKey !== 'string' || !decisionInput.pickKey.startsWith('router')) {
        failures.push('[mainmenu] the screenrate to entry-guide decision input carries no router pickKey');
      }
      if (mainEntry.drawCount === 0) failures.push('[mainmenu] no draw geometry recorded by the audit at the hub');
      if (mainEntry.inputCount === 0) failures.push('[mainmenu] no pointer input history recorded after genuine clicks');
      // Detached snapshot proof at the hub. Mutating one returned copy must
      // leave the next snapshot untouched.
      const detachedOk = await page.evaluate(() => {
        const shell = /** @type {any} */ (document.querySelector('#rop6-shell'));
        const audit = shell?._rop6Audit;
        if (!audit || typeof audit.snapshot !== 'function') return false;
        const one = audit.snapshot();
        const node = Array.isArray(one?.nodes) ? one.nodes.find((n) => n?.rect) : null;
        if (!node) return false;
        const originalX = node.rect.x;
        node.rect.x = -99999;
        if (Array.isArray(one.issues)) one.issues.push('mutated by the harness');
        const two = audit.snapshot();
        const again = Array.isArray(two?.nodes) ? two.nodes.find((n) => n?.key === node.key) : null;
        return Boolean(again?.rect && again.rect.x === originalX && !(Array.isArray(two?.issues) && two.issues.includes('mutated by the harness')));
      }).catch(() => false);
      if (!detachedOk) failures.push('[mainmenu] snapshot mutation leaked into a later snapshot');
      extras = { detached: detachedOk };
      await tapDesign(page, log, 'hub EpisodeSelect', 246, 340);
      await waitForOracle(page, 'episode hub subscreen', 30_000, isEpisode);
      await page.waitForTimeout(1500);
      log.push('episode hub subscreen settled');
      const episodeGuidePages = await verifyAndDismissEntryGuide(page, 'hub-episode', failures, {
        lane: 'episode', underlyingFormId: FORM_EPISODE, expectedPages: 1,
      });
      log.push(`episode entry guide dismissed ${episodeGuidePages} page(s)`);
      // Choosing an episode leaves the hub so only form 28 stays active and
      // the preceding mainmenu stage above proves form 25 was active first.
      const hubEntry = await captureScreen(page, 'hub-episode', [FORM_EPISODE], outAbs, failures, { requireNodes: true, expectedScreen: 'episode', expectedModes: ['episode'], minInputs: 1, requiredNames: ['new'], pickPoints: [{ label: 'episode new', name: 'new', x: 641, y: 361 }], expectedRects: [] });
      screens.push(hubEntry);
      const episodeInput = (Array.isArray(hubEntry.snapshot?.inputs) ? hubEntry.snapshot.inputs : [])
        .find((i) => i?.screenBefore === 'mainmenu' && i?.screenAfter === 'entry-guide');
      if (!episodeInput || typeof episodeInput.pickKey !== 'string' || !episodeInput.pickKey.startsWith('router')) {
        failures.push('[hub-episode] the mainmenu to entry-guide input carries no router pickKey');
      }
      if (hubEntry.drawCount === 0) failures.push('[hub-episode] no draw geometry recorded by the audit at the hub subscreen');
      panel = await checkPanel(page, outAbs, log);
      if (!panel.toggle) failures.push(`[panel] toggle or overlay contract failed ${JSON.stringify(panel)}`);
      if (!panel.overlayPointerEventsNone) failures.push('[panel] overlay pointer events are not none');
      if (!panel.noInterference) failures.push('[panel] canvas click with the panel open recorded no audit input');
      if (!panel.exportValid) failures.push('[panel] export download missing or not a valid audit JSON snapshot');
      if (!panel.disposal) failures.push('[panel] host disposal left audit API or panel DOM behind');
    } finally {
      await context.close().catch(() => {});
    }
    diagFailures(diag, '[live]', failures);
    extras = { ...(extras ?? {}), plainAndMobile: await checkPlainAndMobile(browser, baseUrl, failures) };
    const theaterTabs = await checkTheaterTabs(browser, baseUrl, failures);
    if (theaterTabs) extras = { ...(extras ?? {}), theaterTabs };
  } catch (e) {
    failures.push(`harness ${errText(e)}`);
  } finally {
    if (browser) await closeBrowserBounded(browser, 20_000).catch(() => {});
    if (server) {
      // The tracked server closes through its bounded helper in node-resources.
      try { await closeServerBounded(/** @type {any} */ (server), 5000).catch(() => {}); } catch { /* server handle already closed */ }
    }
  }
  const ok = failures.length === 0 && screens.length === 4;
  /** @type {any} */ const report = {
    format: 'rop6-live-audit-v1',
    ok,
    generatedAt: new Date().toISOString(),
    screens: screens.map((s) => ({
      name: s.name, snapshot: s.snapshot, stackFormIds: s.stackFormIds,
      nodeCount: s.nodeCount, inputCount: s.inputCount, drawCount: s.drawCount,
      png: s.png, pngWidth: s.pngWidth, pngHeight: s.pngHeight, pickKey: s.pickKey,
    })),
    panel,
    extras,
    diagnostics: { pageErrors: diag.pageErrors, httpErrors: diag.httpErrors, requestFailures: diag.requestFailures, externalRequests: diag.external },
    navigationLog: log,
    failures,
  };
  let written = true;
  try { await writeFile(join(outAbs, 'live.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8'); }
  catch (e) { written = false; console.error(`rop6-ui-audit could not write live.json ${errText(e)}`); }
  for (const s of screens) console.log(`${s.name} | nodes=${s.nodeCount} inputs=${s.inputCount} draws=${s.drawCount} pick=${s.pickKey ?? '-'} png=${s.png ?? '-'} pngSize=${s.pngWidth ?? '-'}x${s.pngHeight ?? '-'}`);
  if (panel) console.log(`panel | toggle=${panel.toggle} rects=${panel.overlayRects} export=${panel.exportFile ?? '-'} valid=${panel.exportValid} disposal=${panel.disposal}`);
  for (const f of failures) console.error(`FAIL ${f}`);
  console.log(`live.json ${join(outAbs, 'live.json')}`);
  if (!written || !ok) process.exitCode = 1;
}

main().catch((e) => { console.error(`rop6-ui-audit harness crashed ${errText(e)}`); process.exitCode = 1; });
