// @ts-check
/// <reference path="../../types/ambient.d.ts" />
/** Pack 5 remaining-forms web capture: verified review dir in, 960x640 visual/web-*.png + startup-*.png (isolated offline ShowForm preview) out, then pack5_remaining_visual.py. Loopback only; no saves/external/service access. */
import * as childProcess from 'node:child_process';
import * as fsPromises from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { closeBrowserBounded, launchBrowserBounded } from '../../scripts/lib/node-resources.mjs';
import { traceTicksFor, visualTicksFor } from '../../tools/diff-harness/rop5_remaining_diff.mjs';
import { validateNativeCapture } from '../../tools/diff-harness/rop5_remaining_review.mjs';
import { bootToTitle, findChrome, seedSaveFixtures } from './rop5-visual-parity.mjs';
const { execFile } = /** @type {any} */ (childProcess);
const { mkdir, readFile, readdir, stat, writeFile } = /** @type {any} */ (fsPromises);
const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DEFAULT_URL = 'http://127.0.0.1:4180';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const STARTUP_MODULE = 'tools/diff-harness/rop5_offline_startup.mjs';
const STARTUP_PATHNAME = `/${STARTUP_MODULE}`;
const STARTUP_FILE = join(ROOT, STARTUP_MODULE);
class UsageError extends Error {}
const USAGE = 'rop5-remaining — Pack 5 remaining-forms web capture (960x640) + visual compare\nUsage: node tests/headless/rop5-remaining.mjs --review-dir <dir> [--url http://127.0.0.1:4180]\n  --review-dir <dir>  review output dir; visual/ must be absent or empty\n  --url <base>        loopback dev-server origin (default http://127.0.0.1:4180)\n  --help, -h          this text';
/** @param {unknown} e @returns {string} */ const errText = (e) => (e instanceof Error ? e.message : String(e)).split(`${ROOT}/`).join('').split(ROOT).join('.').slice(0, 2000);
/** @param {any} v @returns {boolean} */ const isRecord = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** @param {any} v @returns {boolean} */ const isNonEmptyStr = (v) => typeof v === 'string' && v.length > 0;
/** @param {string} raw @returns {string} bare loopback http(s) origin */
export function loopbackBaseUrl(raw) {
  /** @type {URL} */ let u; try { u = new URL(raw); } catch { throw new UsageError(`--url is not a valid URL: ${raw}`); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new UsageError(`--url must be http(s): ${raw}`);
  if (!LOOPBACK.has(u.hostname.toLowerCase()) || u.username || u.password || (u.pathname !== '/' && u.pathname !== '') || u.search || u.hash) throw new UsageError(`--url must be a bare loopback origin without credentials/path/search/hash: ${raw}`);
  return u.origin;
}
/** @param {string[]} argv @returns {{ help: boolean, reviewDir: string, baseUrl: string }} */
export function parseCliArgs(argv) {
  /** @type {any} */ let values;
  try { ({ values } = parseArgs({ args: argv, allowPositionals: false, strict: true, options: { 'review-dir': { type: 'string' }, url: { type: 'string', default: DEFAULT_URL }, help: { type: 'boolean', short: 'h', default: false } } })); } catch (e) { throw new UsageError(errText(e)); }
  if (values.help) return { help: true, reviewDir: '', baseUrl: DEFAULT_URL };
  if (!values['review-dir']) throw new UsageError('--review-dir is required (see --help)');
  return { help: false, reviewDir: values['review-dir'], baseUrl: loopbackBaseUrl(values.url) };
}
/** @param {any} frames @param {readonly number[]} expected @param {string} label @returns {void} */
function assertFrameTicks(frames, expected, label) {
  const ticks = Array.isArray(frames) ? frames.map((/** @type {any} */ f) => f?.tick) : null;
  if (!ticks || ticks.length !== expected.length || ticks.some((tick, i) => tick !== expected[i])) {
    throw new Error(`${label} frame ticks must be exactly [${expected.join(',')}] (got [${ticks ? ticks.join(',') : 'non-array'}])`);
  }
}
/** Validate summary ids/startup presence, then native via validateNativeCapture; generic/driver frames must carry the full dense trace ticks, returned ticks are the sampled visual ticks.
 * @param {any} summary @param {any} nativeData @returns {{ formId: number, ticks: number[], startupTicks: number[] | null }[]} */
export function validateReviewInputs(summary, nativeData) {
  if (!isRecord(summary)) throw new Error('summary.json must be a JSON object');
  if (summary.format !== 'rop5-remaining-review-v1') throw new Error(`summary.json format must be "rop5-remaining-review-v1" (got ${String(summary.format)})`);
  if (summary.ok !== true) throw new Error(`summary.json ok must be true (got ${String(summary.ok)}); refusing visual capture for a failed review`);
  if (!Array.isArray(summary.forms) || summary.forms.length === 0) throw new Error('summary.json forms must be a nonempty array');
  if (summary.startupTotals !== undefined && !isRecord(summary.startupTotals)) throw new Error('summary.startupTotals must be an object when present');
  for (let i = 0; i < summary.forms.length; i += 1) {
    const form = summary.forms[i];
    if (!isRecord(form) || !Number.isInteger(form.formId) || form.formId < 1 || form.formId > 76) throw new Error(`summary.forms[${i}] must have an integer formId in 1..76`);
    if (i > 0 && form.formId <= summary.forms[i - 1].formId) throw new Error(`summary.forms formIds must be strictly increasing without duplicates (form ${form.formId} at index ${i})`);
    if (form.driver !== null && !isNonEmptyStr(form.driver)) throw new Error(`summary form ${form.formId}: driver must be a nonempty string or null`);
    if (form.startup !== null && (!isRecord(form.startup) || form.startup.ok !== true)) throw new Error(`summary form ${form.formId}: startup must be null or an object with ok:true`);
  }
  const checked = validateNativeCapture(nativeData, summary.forms);
  /** @type {{ formId: number, ticks: number[], startupTicks: number[] | null }[]} */ const targets = [];
  for (let i = 0; i < summary.forms.length; i += 1) {
    const form = summary.forms[i];
    const nativeForm = checked.forms[i];
    const driver = nativeForm.driver ?? null;
    if (driver !== null && form.startup === null) throw new Error(`native form ${form.formId}: native driver present but summary startup is null (stale mismatch)`);
    if (driver === null && form.startup !== null) throw new Error(`native form ${form.formId}: summary startup present but native driver is null (stale mismatch)`);
    if (driver !== null && (!isRecord(driver) || !Array.isArray(driver.frames))) throw new Error(`native form ${form.formId}: driver must be an object with a frames array`);
    if (driver !== null && (driver.formId !== form.formId || driver.driver !== form.driver)) throw new Error(`native form ${form.formId}: driver identity mismatch (native ${String(driver.driver)}, summary ${String(form.driver)})`);
    const traceTicks = traceTicksFor(form.formId);
    assertFrameTicks(nativeForm.frames, traceTicks, `native form ${form.formId}`);
    if (driver !== null) assertFrameTicks(driver.frames, traceTicks, `native form ${form.formId} driver`);
    const ticks = [...visualTicksFor(form.formId)];
    const startupTicks = driver === null ? null : [...visualTicksFor(form.formId)];
    targets.push({ formId: form.formId, ticks, startupTicks });
  }
  return targets;
}
/** @param {string} reviewDir @returns {Promise<{ summary: any, nativeData: any }>} */
async function loadReviewInputs(reviewDir) {
  /** @param {string} name @returns {Promise<any>} */
  const readJson = async (name) => {
    const file = join(reviewDir, name); /** @type {string} */ let text;
    try { text = await readFile(file, 'utf8'); } catch (e) { throw new Error(`cannot read ${name} '${file}': ${errText(e)}`); }
    try { return JSON.parse(text); } catch (e) { throw new Error(`${name} is not valid JSON: ${errText(e)}`); }
  };
  const [summary, nativeData] = await Promise.all([readJson('summary.json'), readJson('native.json')]); return { summary, nativeData };
}
/** @param {string} reviewDir @returns {Promise<string>} fresh visual dir; stale non-empty dir rejected */
async function prepareVisualDir(reviewDir) {
  const dir = join(reviewDir, 'visual'); /** @type {any} */ let info = null;
  try { info = await stat(dir); } catch { info = null; /* expected: no visual dir yet */ }
  if (info) {
    if (!info.isDirectory()) throw new Error(`visual path '${dir}' exists but is not a directory`);
    const entries = await readdir(dir);
    if (entries.length > 0) throw new Error(`stale visual directory '${dir}' is not empty (${entries.length} entries); remove it before re-running`);
  }
  await mkdir(dir, { recursive: true }); return dir;
}
/** Serve the offline startup module from disk at the configured origin; continue only that origin (plus about/data/blob), abort everything else.
 * @param {any} route @param {string[]} blocked @param {string} devOrigin @returns {Promise<void>} */
async function handleRoute(route, blocked, devOrigin) {
  const requestUrl = route.request().url();
  /** @type {URL | null} */ let parsed = null;
  try { parsed = new URL(requestUrl); } catch { parsed = null; }
  if (!parsed) {
    blocked.push(`unparseable request URL: ${requestUrl}`);
    await route.abort().catch(() => {});
    return;
  }
  if (parsed.origin === devOrigin && parsed.pathname === STARTUP_PATHNAME) {
    try {
      const body = await readFile(STARTUP_FILE, 'utf8');
      await route.fulfill({ contentType: 'text/javascript; charset=utf-8', body });
    } catch (e) {
      blocked.push(`startup module ${STARTUP_PATHNAME}: ${errText(e)}`);
      await route.abort().catch(() => {});
    }
    return;
  }
  if (parsed.origin === devOrigin || parsed.protocol === 'about:' || parsed.protocol === 'data:' || parsed.protocol === 'blob:') {
    await route.continue().catch(() => {});
    return;
  }
  blocked.push(parsed.href);
  await route.abort().catch(() => {});
}
/** Freeze clock/rAF; pin backing canvas to 960x640. @param {import('playwright-core').Page} page @returns {Promise<void>} */
async function freezePage(page) {
  await page.evaluate(() => {
    const shell = /** @type {any} */ (document.querySelector('#rop5-shell'));
    const h = shell?._rop5Host;
    if (!h) throw new Error('no _rop5Host on #rop5-shell after bootToTitle');
    const clock = typeof h.clock === 'function' ? h.clock() : h.clock; clock?.pause?.();
    window.requestAnimationFrame = () => 0;
    const canvas = h.boot().ctx2dOf().canvas;
    canvas.width = 960; canvas.height = 640;
    const surf = h.cflUi().surface;
    if (surf?.width !== 960 || surf?.height !== 640) throw new Error(`design surface is ${surf?.width}x${surf?.height}, want 960x640`);
  });
}
/** Render one form generically (startup=false) or as isolated offline startup preview (startup=true). @param {import('playwright-core').Page} page @param {{ formId: number, ticks: any[], startup: boolean }} target @returns {Promise<{ tick: number, png: string }[]>} */
async function captureForm(page, target) {
  const shots = await page.evaluate(async ({ formId, ticks, startup }) => {
    const shell = /** @type {any} */ (document.querySelector('#rop5-shell'));
    const h = shell?._rop5Host;
    if (!h) throw new Error(`form ${formId}: no _rop5Host on #rop5-shell`);
    const s = h.cflUiSurface;
    if (!s) throw new Error(`form ${formId}: cflUiSurface is unavailable`);
    const ctx = h.boot().ctx2dOf();
    /** @type {any} */ let configureStartupPreview = null;
    if (startup) {
      const startupUrl = new URL('/tools/diff-harness/rop5_offline_startup.mjs', location.href).href;
      ({ configureStartupPreview } = await import(startupUrl));
    }
    const formUrl = new URL('/src/packs/rop5/ui/cfl-ui/form.js', location.href).href;
    const { createCflUiForm } = await import(formUrl);
    try {
      const form = createCflUiForm(await s.load(formId), { formId, surface: h.cflUi().surface });
      if (startup) configureStartupPreview(form, h.boot().tables);
      s.show(form);
      const sampled = new Set(ticks);
      /** @type {{ tick: number, png: string }[]} */ const out = [];
      for (let t = 0; t <= ticks[ticks.length - 1]; t += 1) {
        if (t) s.tick({ foreground: true, present: true });
        if (!sampled.has(t)) continue;
        let settled = false;
        for (let pass = 0; pass < 12; pass += 1) {
          ctx.save(); ctx.resetTransform(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 960, 640); ctx.restore();
          s.draw();
          if (!s.pending()) { settled = true; break; }
          await s.drain();
        }
        if (!settled) throw new Error(`form ${formId} tick ${t}: surface still pending after 12 draw passes`);
        const dataUrl = ctx.canvas.toDataURL();
        if (!dataUrl.startsWith('data:image/png;base64,')) throw new Error(`form ${formId} tick ${t}: canvas did not produce a PNG data URL`);
        out.push({ tick: t, png: dataUrl.slice(dataUrl.indexOf(',') + 1) });
      }
      return out;
    } finally { try { s.close(formId); } catch { /* expected: close is best-effort after a capture failure */ } }
  }, target);
  if (!Array.isArray(shots) || shots.length !== target.ticks.length || shots.length === 0 || shots.some((s, i) => !s || s.tick !== target.ticks[i] || typeof s.png !== 'string' || s.png.length === 0)) {
    throw new Error(`form ${target.formId}: browser returned malformed or empty captures`);
  }
  return shots;
}
/** Capture one variant and write {prefix}-{formId}-{tick}.png files. @param {import('playwright-core').Page} page @param {string} visualDir @param {number} formId @param {any[]} ticks @param {string} prefix @param {boolean} startup @returns {Promise<number>} */
async function writeCaptures(page, visualDir, formId, ticks, prefix, startup) {
  const shots = await captureForm(page, { formId, ticks, startup });
  for (const shot of shots) {
    const buf = Buffer.from(shot.png, 'base64');
    if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) throw new Error(`form ${formId} tick ${shot.tick}: capture is not a PNG`);
    await writeFile(join(visualDir, `${prefix}-${formId}-${shot.tick}.png`), buf);
  }
  process.stderr.write(`[rop5-remaining] form ${formId} (${prefix}): wrote ${shots.length} PNG(s)\n`);
  return shots.length;
}
/** @param {string} file @param {string[]} args @param {Record<string, any>} options @returns {Promise<{ stdout: string, stderr: string }>} */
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
/** Run Python visual comparator (no shell); its exit status gates visual/visual.json. @param {string} reviewDir @returns {Promise<void>} */
async function runVisualPython(reviewDir) {
  const runner = join(ROOT, 'scripts/run-python.mjs'); const script = join(ROOT, 'tools/diff-harness/pack5_remaining_visual.py');
  /** @type {{ stdout: string, stderr: string }} */ let out;
  try { out = await execFileAsync(process.execPath, [runner, script, '--review-dir', reviewDir], { cwd: ROOT, timeout: 600_000, maxBuffer: 16 * 1024 * 1024, windowsHide: true }); } catch (e) {
    const err = /** @type {any} */ (e);
    const detail = [err?.stdout, err?.stderr, errText(e)].filter(Boolean).join('\n').trim();
    throw new Error(`pack5_remaining_visual.py failed (expected visual/visual.json): ${detail.slice(0, 4000) || 'no output'}`);
  }
  const tail = String(out.stdout || '').trim().split(/\r?\n/).filter(Boolean).slice(-3).join('\n'); if (tail) process.stdout.write(`${tail}\n`);
}
/** @param {string[]} argv @returns {Promise<number>} */
async function main(argv) {
  /** @type {{ help: boolean, reviewDir: string, baseUrl: string }} */ let opts;
  try { opts = parseCliArgs(argv); } catch (e) { if (e instanceof UsageError) { process.stderr.write(`${errText(e)}\n\n${USAGE}\n`); return 2; } throw e; }
  if (opts.help) { process.stdout.write(`${USAGE}\n`); return 0; }
  const reviewDir = resolve(opts.reviewDir);
  const { summary, nativeData } = await loadReviewInputs(reviewDir);
  const targets = validateReviewInputs(summary, nativeData);
  const visualDir = await prepareVisualDir(reviewDir);
  const genericFrames = targets.reduce((n, t) => n + t.ticks.length, 0);
  const startupFrames = targets.reduce((n, t) => n + (t.startupTicks ? t.startupTicks.length : 0), 0);
  /** @type {string[]} */ const log = []; const pageErrors = []; const blocked = [];
  /** @type {any} */ let browser = null; let context = null;
  try {
    const chrome = await findChrome();
    if (!chrome) throw new Error('no Chrome/Edge executable found; set QA_HEADLESS_CHROME_PATH to a Chromium executable');
    browser = await launchBrowserBounded(() => chromium.launch({ executablePath: chrome, headless: true }), 60_000, 'browser launch exceeded 60000ms');
    context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await seedSaveFixtures(context, [], log);
    const page = await context.newPage();
    page.on('pageerror', (/** @type {any} */ error) => { const message = String(error?.message ?? error).slice(0, 500); pageErrors.push(message); process.stderr.write(`[rop5-remaining] pageerror: ${message}\n`); });
    await page.route('**/*', (/** @type {any} */ route) => handleRoute(route, blocked, opts.baseUrl));
    await page.goto(`${opts.baseUrl}/?game=5&inspect=1`, { waitUntil: 'domcontentloaded' });
    await bootToTitle(page, log);
    await freezePage(page);
    for (const target of targets) {
      process.stderr.write(`[rop5-remaining] form ${target.formId} ticks=[${target.ticks.join(',')}] ...\n`);
      await writeCaptures(page, visualDir, target.formId, target.ticks, 'web', false);
      if (target.startupTicks) await writeCaptures(page, visualDir, target.formId, target.startupTicks, 'startup', true);
    }
    if (pageErrors.length > 0) throw new Error(`page errors during capture: ${pageErrors.slice(0, 4).join('; ')}`);
    if (blocked.length > 0) throw new Error(`blocked/failed requests during capture: ${blocked.slice(0, 4).join('; ')}`);
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await closeBrowserBounded(browser, 20_000).catch(() => {});
  }
  await runVisualPython(reviewDir);
  console.log(`rop5-remaining: forms=${targets.length} genericFrames=${genericFrames} startupFrames=${startupFrames} visual=${join(reviewDir, 'visual/visual.json')}`);
  return 0;
}
const isMain = (() => { try { return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(resolve(process.argv[1])).href; } catch { return false; } })();
if (isMain) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (error) => { process.stderr.write(`rop5-remaining: ${errText(error)}\n`); process.exitCode = 1; });
