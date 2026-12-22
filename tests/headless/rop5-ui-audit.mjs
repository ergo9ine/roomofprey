// @ts-check
/// <reference path="../../types/ambient.d.ts" />
/** Pack 5 inspect-mode UI audit collector (lean; reuses visual-parity).
 * One isolated 1440x900 context per SCREENS route: genuine-click navigation
 * from rop5-visual-parity.mjs, contract checks on the untouched
 * `#rop5-shell._rop5Audit.snapshot()` written to snapshots/<id>.json.
 * Title also exercises the audit panel; plain ?game=5 must stay audit-free.
 * Menu/options may sit over HUD, so stack checks are inclusion-based.
 * A dev server must already run (--url). Exit 1 on failure, 2 on usage. */
import * as fsPromises from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { closeBrowserBounded, launchBrowserBounded } from '../../scripts/lib/node-resources.mjs';
import { SCREENS, attachPageDiagnostics, bootToTitle, findChrome, navigateToScreen, seedSaveFixtures } from './rop5-visual-parity.mjs';
const { mkdir, writeFile } = /** @type {any} */ (fsPromises);
/** @typedef {{ httpErrors: string[], requestFailures: string[], pageErrors: string[] }} Diag */
/** @typedef {{ toggle: boolean, refresh: boolean, svgPointerEventsNone: boolean, download: string | null, disposal: boolean | null, overlayToggle: boolean, search: boolean, layout: any[] }} PanelCheck */
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const VIEW = { width: 1440, height: 900 };
const DEFAULT_URL = 'http://127.0.0.1:4180';
const DEFAULT_OUT = '.analysis/rop5-ui-audit/latest';
const IDS = new Set(SCREENS.map((s) => s.id));
class UsageError extends Error {}
/** @type {Record<string, { forms: readonly number[], screens?: readonly string[] }>} */
const EXPECT = {
  title_b_idle: { forms: [53, 54] }, routemap_hub_rest: { forms: [43], screens: ['route'] },
  episode_intro_startup: { forms: [44] }, extra_main_48: { forms: [48], screens: ['extra'] },
  extra_ending_49: { forms: [49], screens: ['extra'] }, collection_main_55: { forms: [55], screens: ['collection'] },
  collection_theater_57: { forms: [57], screens: ['collection'] }, ingame_gamemenu_04: { forms: [4], screens: ['gameMenu'] },
  ingame_options_default: { forms: [14], screens: ['options'] },
};
/** @param {unknown} e @returns {string} */
function errText(e) {
  const raw = e && typeof e === 'object' && 'message' in e ? String(/** @type {{ message?: unknown }} */ (e).message) : String(e);
  return raw.split(`${ROOT}/`).join('').split(ROOT).join('.').slice(0, 2000);
}
/** @param {string} id @returns {Record<string, any>} */
const emptyResult = (id) => ({
  id, status: 'failed', file: null, screen: null, stack: [], nodes: 0, visible: 0, inputs: null, hasDraws: null,
  pickKey: null, pickUnobserved: true, panel: null, pageErrors: [], httpErrors: [], requestFailures: [], navigationLog: [], error: null,
});
/** @returns {string} */
const usage = () => [
  'rop5-ui-audit — Pack 5 inspect-mode UI audit collector', 'Usage: node tests/headless/rop5-ui-audit.mjs [options]',
  `  --url <base>     running dev-server base URL (default ${DEFAULT_URL})`, `  --out-dir <dir>  output dir; snapshots under <dir>/snapshots/ (default ${DEFAULT_OUT})`,
  '  --only <csv>     comma-separated SCREENS id subset', '  --help           this text', `Screens: ${[...IDS].join(', ')}`,
].join('\n');
/** @param {string[]} argv @returns {{ baseUrl: string, outDir: string, only: Set<string> | null }} */
function parseArgs(argv) {
  /** @type {{ baseUrl: string, outDir: string, only: Set<string> | null }} */ const opts = { baseUrl: DEFAULT_URL, outDir: DEFAULT_OUT, only: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const val = () => { const v = argv[i + 1]; if (v === undefined || v.startsWith('--')) throw new UsageError(`missing value for ${arg}`); i += 1; return v; };
    if (arg === '--url') {
      let u; try { u = new URL(val()); } catch { throw new UsageError(`--url is not a valid http(s) URL: ${argv[i]}`); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UsageError(`--url must be http(s): ${argv[i]}`);
      opts.baseUrl = u.href.replace(/\/+$/, '');
    } else if (arg === '--out-dir') opts.outDir = val();
    else if (arg === '--only') {
      const ids = val().split(',').map((s) => s.trim()).filter(Boolean); const bad = ids.filter((id) => !IDS.has(id));
      if (ids.length === 0 || bad.length > 0) throw new UsageError(`--only unknown/empty: ${bad.join(', ') || '(empty)'}; valid: ${[...IDS].join(', ')}`);
      opts.only = new Set(ids);
    } else if (arg === '--help' || arg === '-h') { console.log(usage()); process.exit(0); }
    else throw new UsageError(`unknown argument: ${arg}`);
  }
  return opts;
}
/** @param {import('playwright-core').Browser} browser @param {string} url @param {readonly string[]} fixtures @param {Diag} diag @returns {Promise<{ context: import('playwright-core').BrowserContext, page: import('playwright-core').Page, boot: any, log: string[] }>} */
async function openPage(browser, url, fixtures, diag) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 });
  /** @type {string[]} */ const log = [];
  try {
    await seedSaveFixtures(context, fixtures, log);
    const page = await context.newPage(); attachPageDiagnostics(page, diag);
    await page.goto(url, { waitUntil: 'domcontentloaded' }); log.push(`goto ${url} (viewport ${VIEW.width}x${VIEW.height}, DPR 1)`);
    const boot = await bootToTitle(page, log);
    return { context, page, boot, log };
  } catch (e) { await context.close().catch(() => {}); throw e; }
}
/** @param {import('playwright-core').Page} page @returns {Promise<boolean>} */
async function waitAudit(page) {
  for (let i = 0; i < 120; i += 1) {
    try {
      const ready = await page.evaluate(() => {
        const shell = /** @type {any} */ (document.querySelector('#rop5-shell'));
        return document.documentElement.dataset.inspect === '1' && typeof shell?._rop5Audit?.snapshot === 'function'
          && typeof shell?._rop5Audit?.pick === 'function' && document.querySelector('#rop5-audit-panel') !== null;
      });
      if (ready) return true;
    } catch { /* expected: page still booting */ }
    await page.waitForTimeout(250);
  }
  return false;
}
/** @param {any} snap @returns {{ x: number, y: number } | null} centre of topmost known touchable node, or null when unobserved */
function pickPoint(snap) {
  const surf = snap?.surface;
  if (!surf || !(surf.width > 0) || !(surf.height > 0) || !Array.isArray(snap.nodes)) return null;
  for (let i = snap.nodes.length - 1; i >= 0; i -= 1) {
    const n = snap.nodes[i]; const r = n?.rect;
    if (n?.visible !== true || n?.touchable !== true || !r || !(r.w > 0) || !(r.h > 0)) continue;
    const p = { x: r.x + r.w / 2, y: r.y + r.h / 2 }; const clip = n.effectiveClip ?? n.clip;
    if (clip && !(p.x >= clip.x && p.x < clip.x + clip.w && p.y >= clip.y && p.y < clip.y + clip.h)) continue;
    if (p.x >= 0 && p.y >= 0 && p.x < surf.width && p.y < surf.height) return p;
  }
  return null;
}
/** @param {string} id @param {any} snap @param {string[]} failures @returns {{ screen: string | null, stack: any[], nodes: number, visible: number, inputs: number | null, hasDraws: boolean | null }} */
function validate(id, snap, failures) {
  /** @type {{ screen: string | null, stack: any[], nodes: number, visible: number, inputs: number | null, hasDraws: boolean | null }} */
  const out = { screen: null, stack: [], nodes: 0, visible: 0, inputs: null, hasDraws: null };
  const fail = (/** @type {string} */ m) => failures.push(`[${id}] ${m}`);
  if (!snap || typeof snap !== 'object') { fail('snapshot() returned no object (미관측)'); return out; }
  const exp = EXPECT[id] ?? { forms: [] };
  const nodes = Array.isArray(snap.nodes) ? snap.nodes : []; const stack = Array.isArray(snap.stack) ? snap.stack : [];
  const visible = nodes.filter((n) => n?.visible === true && n.rect && n.rect.w > 0 && n.rect.h > 0);
  out.screen = typeof snap.screen === 'string' ? snap.screen : null; out.stack = stack; out.nodes = nodes.length; out.visible = visible.length;
  out.hasDraws = Array.isArray(snap.draws) ? true : ('draws' in snap ? false : null);
  if (snap.version !== 1) fail(`version=${JSON.stringify(snap.version)}, want 1`);
  if (!snap.surface || !(snap.surface.width > 0) || !(snap.surface.height > 0)) fail(`surface=${JSON.stringify(snap.surface)}, want positive width/height`);
  if (typeof snap.screen !== 'string') fail('screen is not a string');
  if (!Array.isArray(snap.stack)) fail('stack is not an array');
  if (!Array.isArray(snap.issues)) fail('issues is not an array');
  if (nodes.length === 0) fail('nodes missing/empty');
  const keys = nodes.map((n) => n?.key);
  if (keys.some((k) => typeof k !== 'string' || k === '')) fail('a node key is not a non-empty string');
  if (new Set(keys).size !== keys.length) fail('duplicate snapshot node keys');
  if (visible.length === 0) fail('no visible node with a positive rect');
  if (!visible.some((n) => exp.forms.includes(n.formId))) fail(`no visible node for form ${exp.forms.join('/')}; visible forms=[${[...new Set(visible.map((n) => n.formId))].join(',')}]`);
  if (exp.screens && !stack.some((e) => exp.forms.includes(e?.formId) || (exp.screens ?? []).includes(e?.screen))) fail(`stack lacks expected form/screen ${exp.forms.join('/')}/${exp.screens.join('|')}: ${JSON.stringify(stack)}`);
  if (!Array.isArray(snap.inputs)) fail('inputs is not an array (pointer history 미관측)');
  else { out.inputs = snap.inputs.length; if (id !== 'title_b_idle' && snap.inputs.length === 0) fail('inputs empty on non-title route after genuine clicks'); }
  if (Array.isArray(snap.draws) && snap.draws.some((d) => d && typeof d === 'object' && ('text' in d || 'wrappedLines' in d || 'value' in d))) {
    fail('snapshot.draws leaks forbidden field text/wrappedLines/value (whitelist violation)');
  }
  return out;
}
/** @param {import('playwright-core').Page} page @returns {Promise<PanelCheck>} */
async function checkPanel(page) {
  /** @type {PanelCheck} */ const out = { toggle: false, refresh: false, svgPointerEventsNone: false, download: null, disposal: null, overlayToggle: false, search: false, layout: [] };
  const panel = page.locator('#rop5-audit-panel'); const toggle = panel.locator('.rop5-audit-toggle'); const body = page.locator('#rop5-audit-panel-body'); const overlay = page.locator('#rop5-audit-overlay'); const nodeButtons = panel.locator('.node-btn').filter({ visible: true });
  /** @returns {Promise<boolean>} */
  const hasNodes = async () => (await nodeButtons.count()) > 0;
  /** @returns {Promise<boolean>} */
  const checkSearch = async () => {
    try {
      const key = await page.evaluate(() => /** @type {any} */ (document.getElementById('rop5-shell'))._rop5Audit.snapshot().nodes[0].key).catch(() => null);
      if (typeof key !== 'string' || key === '') return false;
      const search = panel.locator('input[type=search]');
      if ((await search.count()) === 0 || !(await search.isVisible())) return false;
      const originalCount = await nodeButtons.count();
      await search.fill(key);
      const filteredCount = await nodeButtons.count();
      const labels = await nodeButtons.allTextContents();
      await search.fill('');
      return originalCount > 0 && filteredCount > 0 && labels.length === filteredCount && labels.every((label) => label.includes(key)) && (await nodeButtons.count()) === originalCount;
    } catch { return false; }
  };
  await page.locator('#game').hover(); const collapsedHidden = !(await overlay.isVisible());
  await toggle.click(); const opened = await toggle.getAttribute('aria-expanded') === 'true' && await body.isVisible();
  const firstOpen = (await hasNodes()) && await overlay.isVisible();
  await toggle.click(); const closed = await toggle.getAttribute('aria-expanded') !== 'true' && !(await body.isVisible()) && !(await overlay.isVisible());
  out.toggle = opened && closed;
  await toggle.click(); const reopened = await hasNodes();
  out.overlayToggle = collapsedHidden && firstOpen && closed && reopened;
  out.search = await checkSearch();
  await panel.locator('.rop5-audit-refresh').click();
  const st = await panel.locator('.status').textContent({ timeout: 3000 }).catch(() => null);
  const rects = await page.evaluate(() => [...document.querySelectorAll('#rop5-audit-overlay rect, #rop5-audit-panel svg rect')]
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length).catch(() => 0);
  out.refresh = typeof st === 'string' && /갱신함 · 노드 \d+/.test(st) && rects > 0;
  out.svgPointerEventsNone = await page.evaluate(() => { const el = document.querySelector('#rop5-audit-overlay'); return Boolean(el && getComputedStyle(el).pointerEvents === 'none'); });
  try {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 3000 }), panel.locator('.rop5-audit-download').click()]);
    const name = dl.suggestedFilename();
    out.download = /\.json$/i.test(name) ? name : null;
  } catch { out.download = null; /* unobserved download; disposal still asserted below */ }
  const original = page.viewportSize() ?? { ...VIEW };
  /** @returns {Promise<any>} */
  const measureLayout = async () => page.evaluate(() => {
    /** @param {string} sel @returns {any} */
    const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; };
    const gameEl = document.querySelector('#game');
    const gameRect = gameEl ? gameEl.getBoundingClientRect() : null;
    const gameContent = gameEl && gameRect
      ? {
          x: gameRect.x + (gameEl.clientLeft || 0),
          y: gameRect.y + (gameEl.clientTop || 0),
          w: gameEl.clientWidth > 0 ? gameEl.clientWidth : gameRect.width,
          h: gameEl.clientHeight > 0 ? gameEl.clientHeight : gameRect.height,
        }
      : null;
    return { vw: window.innerWidth, vh: window.innerHeight, game: box('#game'), gameContent, overlay: box('#rop5-audit-overlay'), panel: box('#rop5-audit-panel') };
  });
  /** @returns {Promise<any>} */
  const measureAfterFrames = async () => {
    await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined))); }));
    return measureLayout();
  };
  /** @param {any} m @returns {boolean} */
  const overlayAligned = (m) => Boolean(m?.gameContent && m?.overlay && Math.abs(m.gameContent.x - m.overlay.x) <= 1.5 && Math.abs(m.gameContent.y - m.overlay.y) <= 1.5 && Math.abs(m.gameContent.w - m.overlay.w) <= 1.5 && Math.abs(m.gameContent.h - m.overlay.h) <= 1.5);
  /** @param {any} r @returns {number[] | null} */
  const boxArray = (r) => (r ? [r.x, r.y, r.w, r.h].map((v) => Math.round(v * 10) / 10) : null);
  try {
    for (const [width, height] of [[390, 844], [844, 390], [568, 320], [1101, 600]]) {
      try {
        await page.setViewportSize({ width, height });
        let m = await measureAfterFrames();
        if (!overlayAligned(m)) { await panel.locator('.rop5-audit-refresh').click(); m = await measureAfterFrames(); }
        const g = m?.game; const o = m?.overlay; const p = m?.panel;
        const overlapX = g && p ? Math.min(g.right, p.right) - Math.max(g.x, p.x) : 0;
        const overlapY = g && p ? Math.min(g.bottom, p.bottom) - Math.max(g.y, p.y) : 0;
        const onViewport = Boolean(g && g.w > 0 && g.h > 0 && g.x >= 0 && g.y >= 0 && g.right <= m.vw && g.bottom <= m.vh);
        const ok = onViewport && overlayAligned(m) && Boolean(p) && !(overlapX > 1 && overlapY > 1);
        out.layout.push({ viewport: [width, height], ok, game: boxArray(g), overlay: boxArray(o), panel: boxArray(p), overlap: [Math.round(overlapX * 10) / 10, Math.round(overlapY * 10) / 10] });
      } catch (e) { out.layout.push({ viewport: [width, height], ok: false, error: errText(e) }); }
    }
  } finally {
    await page.setViewportSize(original).catch(() => {});
  }
  out.disposal = await page.evaluate(() => {
    const shell = /** @type {any} */ (document.querySelector('#rop5-shell'));
    if (typeof shell?._rop5Host?.dispose !== 'function') return false;
    shell._rop5Host.dispose();
    return !shell._rop5Audit && document.querySelector('#rop5-audit-panel') === null && document.querySelector('#rop5-audit-overlay') === null;
  }).catch(() => false);
  return out;
}
/** @param {Diag} diag @param {string} stage @param {string[]} failures @returns {void} */
function diagFailures(diag, stage, failures) {
  if (diag.pageErrors.length > 0) failures.push(`${stage}: page errors: ${diag.pageErrors.slice(0, 4).join('; ')}`);
  if (diag.httpErrors.length > 0) failures.push(`${stage}: http errors: ${diag.httpErrors.slice(0, 4).join('; ')}`);
  if (diag.requestFailures.length > 0) failures.push(`${stage}: request failures: ${diag.requestFailures.slice(0, 4).join('; ')}`);
}
/** @param {import('playwright-core').Browser} browser @param {string} baseUrl @param {{ id: string, saveFixtures?: readonly string[] }} screen @param {string} snapshotsDir @returns {Promise<{ result: Record<string, any>, failures: string[] }>} */
async function collect(browser, baseUrl, screen, snapshotsDir) {
  /** @type {string[]} */ const failures = [];
  /** @type {Diag} */ const diag = { httpErrors: [], requestFailures: [], pageErrors: [] };
  /** @type {Record<string, any>} */ const result = emptyResult(screen.id);
  const fail = (/** @type {string} */ m) => failures.push(`[${screen.id}] ${m}`);
  /** @type {any} */ let opened = null;
  try {
    opened = await openPage(browser, `${baseUrl}/?game=5&inspect=1`, screen.saveFixtures ?? [], diag);
    if (!(await waitAudit(opened.page))) throw new Error('audit API/panel not ready under ?game=5&inspect=1 (미관측)');
    await navigateToScreen(opened.page, opened.log, screen.id, opened.boot);
    const snap = await opened.page.evaluate(() => { const shell = /** @type {any} */ (document.querySelector('#rop5-shell')); return typeof shell?._rop5Audit?.snapshot === 'function' ? shell._rop5Audit.snapshot() : null; });
    Object.assign(result, validate(screen.id, snap, failures));
    if (snap && typeof snap === 'object') { result.file = `snapshots/${screen.id}.json`; await writeFile(join(snapshotsDir, `${screen.id}.json`), `${JSON.stringify(snap, null, 2)}\n`, 'utf8'); }
    const pt = pickPoint(snap);
    if (pt) {
      result.pickUnobserved = false;
      const picked = await opened.page.evaluate(({ x, y }) => { const shell = /** @type {any} */ (document.querySelector('#rop5-shell')); return typeof shell?._rop5Audit?.pick === 'function' ? shell._rop5Audit.pick(x, y) : null; }, pt);
      if (picked && typeof picked.key === 'string' && picked.key !== '') result.pickKey = picked.key;
      else fail(`pick(${pt.x.toFixed(1)},${pt.y.toFixed(1)}) at known touchable centre returned no non-empty key`);
    }
    if (screen.id === 'title_b_idle') {
      result.panel = await checkPanel(opened.page); const p = /** @type {PanelCheck} */ (result.panel);
      if (!(p.toggle && p.refresh && p.svgPointerEventsNone && p.download && p.disposal && p.overlayToggle && p.search && p.layout.length === 4 && p.layout.every((entry) => entry.ok))) fail(`panel check failed: ${JSON.stringify(p)}`);
    }
  } catch (e) { fail(errText(e)); }
  finally { if (opened) { result.navigationLog = opened.log; await opened.context.close().catch(() => {}); } }
  diagFailures(diag, `[${screen.id}]`, failures);
  Object.assign(result, { pageErrors: diag.pageErrors, httpErrors: diag.httpErrors, requestFailures: diag.requestFailures });
  result.error = failures.length > 0 ? failures.join('; ') : null; result.status = failures.length > 0 ? 'failed' : 'ok';
  return { result, failures };
}
/** @param {import('playwright-core').Browser} browser @param {string} baseUrl @returns {Promise<{ observed: Record<string, any>, failures: string[] }>} */
async function plainCheck(browser, baseUrl) {
  /** @type {string[]} */ const failures = [];
  /** @type {Record<string, any>} */ const observed = { inspectFlag: null, panel: false, hasSnapshot: false, hasPick: false, auditScripts: [], auditResources: [] };
  /** @type {Diag} */ const diag = { httpErrors: [], requestFailures: [], pageErrors: [] };
  /** @type {any} */ let opened = null;
  try {
    opened = await openPage(browser, `${baseUrl}/?game=5`, [], diag);
    await opened.page.waitForTimeout(500);
    const probe = await opened.page.evaluate(() => {
      const shell = /** @type {any} */ (document.querySelector('#rop5-shell')); const audit = shell?._rop5Audit ?? null;
      const scripts = [...document.scripts].map((s) => s.src).filter(Boolean);
      const resources = performance.getEntriesByType('resource').map((e) => e.name);
      const has = (/** @type {string} */ n) => n.includes('ui-audit');
      return { inspectFlag: document.documentElement.dataset.inspect ?? null, panel: document.querySelector('#rop5-audit-panel') !== null, hasSnapshot: typeof audit?.snapshot === 'function', hasPick: typeof audit?.pick === 'function', auditScripts: scripts.filter(has), auditResources: resources.filter(has) };
    });
    Object.assign(observed, probe);
    if (probe.inspectFlag === '1') failures.push('normal-mode: dataset.inspect=1 under plain ?game=5');
    if (probe.panel) failures.push('normal-mode: #rop5-audit-panel present under plain ?game=5');
    if (probe.hasSnapshot || probe.hasPick) failures.push('normal-mode: _rop5Audit API present under plain ?game=5');
    if (probe.auditScripts.length > 0 || probe.auditResources.length > 0) failures.push(`normal-mode: audit script loaded under plain ?game=5: ${[...probe.auditScripts, ...probe.auditResources].join(', ')}`);
  } catch (e) { failures.push(`normal-mode: ${errText(e)}`); }
  finally { if (opened) await opened.context.close().catch(() => {}); }
  diagFailures(diag, 'normal-mode', failures);
  return { observed, failures };
}
/** @returns {Promise<void>} */
async function main() {
  /** @type {{ baseUrl: string, outDir: string, only: Set<string> | null }} */ let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) {
    if (e instanceof UsageError) { console.error(errText(e)); console.error(usage()); process.exit(2); }
    throw e;
  }
  const outAbs = resolve(ROOT, opts.outDir); const snapDir = join(outAbs, 'snapshots');
  await mkdir(snapDir, { recursive: true });
  const selected = SCREENS.filter((s) => !opts.only || opts.only.has(s.id));
  /** @type {Record<string, any>[]} */ const results = [];
  /** @type {string[]} */ const failures = [];
  /** @type {any} */ let browser = null; /** @type {any} */ let normal = null;
  try {
    const chrome = await findChrome();
    if (!chrome) throw new Error('no Chrome/Edge executable found; set QA_HEADLESS_CHROME_PATH to a Chromium executable');
    browser = await launchBrowserBounded(() => chromium.launch({ executablePath: chrome, headless: true }), 60_000, 'browser launch exceeded 60000ms');
    for (const screen of selected) {
      process.stderr.write(`[rop5-ui-audit] ${screen.id} ...\n`);
      const { result, failures: f } = await collect(browser, opts.baseUrl, screen, snapDir);
      results.push(result); failures.push(...f);
      process.stderr.write(`[rop5-ui-audit] ${screen.id}: ${result.status}\n`);
    }
    normal = await plainCheck(browser, opts.baseUrl); failures.push(...normal.failures);
  } catch (e) { failures.push(`harness: ${errText(e)}`); }
  finally { if (browser) await closeBrowserBounded(browser, 20_000).catch(() => {}); }
  for (const s of selected) if (!results.some((r) => r.id === s.id)) results.push({ ...emptyResult(s.id), error: 'not collected (see failures)' });
  const failedRoutes = results.filter((r) => r.status !== 'ok').map((r) => r.id);
  /** @type {any} */ const report = {
    format: 'rop5-ui-audit-v1', generatedAt: new Date().toISOString(), baseUrl: opts.baseUrl, viewport: [VIEW.width, VIEW.height], deviceScaleFactor: 1,
    screens: results, failedRoutes, panel: results.find((r) => r.id === 'title_b_idle')?.panel ?? null,
    normalMode: normal ? { observed: normal.observed, passed: normal.failures.length === 0 } : null, failures,
  };
  let written = true;
  try { await writeFile(join(outAbs, 'report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8'); }
  catch (e) { written = false; console.error(`rop5-ui-audit: could not write report: ${errText(e)}`); }
  for (const r of results) console.log(`${r.id} | ${r.status} | ${r.screen ?? '-'} | nodes=${r.nodes} visible=${r.visible} inputs=${r.inputs ?? '-'} pick=${r.pickKey ?? '-'}`);
  if (normal) console.log(`normal ?game=5: inspect=${normal.observed.inspectFlag} panel=${normal.observed.panel} snapshotApi=${normal.observed.hasSnapshot} pickApi=${normal.observed.hasPick} auditScripts=${normal.observed.auditScripts.length} auditResources=${normal.observed.auditResources.length} passed=${normal.failures.length === 0}`);
  for (const f of failures) console.error(`FAIL: ${f}`);
  console.log(`report: ${join(outAbs, 'report.json')}\nsnapshots: ${join(snapDir, '<screen-id>.json')}`);
  if (!written || failures.length > 0 || failedRoutes.length > 0 || !normal) process.exitCode = 1;
}
main().catch((e) => { console.error(`rop5-ui-audit: harness crashed: ${errText(e)}`); process.exitCode = 1; });
