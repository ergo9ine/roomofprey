// Method ② browser invariants: boot health, 3 open-interact-close cycles with
// lifecycle snapshots (canvas size, WebGL loss, blank frames, DOM/overlay
// leaks), a bounded scroll probe, and catch-probe defect folding.
// `evaluateLifecycleSnapshot` is pure (no browser) so it can be unit-tested
// in plain Node; `runPackBrowserInvariants` drives a real pack page.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachCatchProbeToPage, collectCatchProbeFromPage } from '../catch-probe-browser.mjs';
import { openPackPage, withParityBrowser } from './browser-harness.mjs';
import { createFinding } from './report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..', '..', '..');
const DEFAULT_TIMEOUT_MS = 45000;
const FINDING_CAP = 10;
const SCROLL_PROBE_LIMIT = 3;
const CYCLE_COUNT = 3;

function finiteOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sampleCycle(sample, index) {
  const cycle = finiteOrNull(sample?.cycle);
  return cycle ?? index + 1;
}

function perSampleIssues(samples) {
  const issues = [];
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    const cycle = sampleCycle(sample, i);
    const width = finiteOrNull(sample.canvasW);
    const height = finiteOrNull(sample.canvasH);
    if (width === 0 || height === 0) {
      issues.push({
        kind: 'canvas-collapsed',
        severity: 'defect',
        title: `Canvas collapsed at cycle ${cycle}`,
        detail: `#game size is ${width ?? '?'}x${height ?? '?'} at cycle ${cycle}`,
      });
    }
    if (sample.webglLost === true) {
      issues.push({
        kind: 'webgl-context-lost',
        severity: 'defect',
        title: `WebGL context lost at cycle ${cycle}`,
        detail: `Tracked WebGL context reported isContextLost() at cycle ${cycle}`,
      });
    }
  }
  return issues;
}

function blankAfterCloseIssue(samples) {
  let seenNonBlank = false;
  for (let i = 0; i < samples.length; i += 1) {
    const sample = samples[i];
    if (sample.nonBlank === true) {
      seenNonBlank = true;
    } else if (sample.nonBlank === false && seenNonBlank) {
      const cycle = sampleCycle(sample, i);
      return {
        kind: 'canvas-blank-after-close',
        severity: 'defect',
        title: `Canvas blank after close at cycle ${cycle}`,
        detail: `#game read as blank at cycle ${cycle} after a non-blank frame`,
      };
    }
  }
  return null;
}

function findLeakRun(values, threshold) {
  let start = 0;
  for (let i = 1; i < values.length; i += 1) {
    const prev = values[i - 1];
    const cur = values[i];
    if (prev === null || cur === null || cur < prev) {
      start = i;
      continue;
    }
    if (i - start + 1 >= 3 && cur - values[start] > threshold) {
      return { start, end: i };
    }
  }
  return null;
}

function leakIssue(samples, values, threshold, kind, label) {
  const run = findLeakRun(values, threshold);
  if (!run) return null;
  const fromCycle = sampleCycle(samples[run.start], run.start);
  const toCycle = sampleCycle(samples[run.end], run.end);
  const from = values[run.start];
  const to = values[run.end];
  return {
    kind,
    severity: 'defect',
    title: `${label} leak across cycles ${fromCycle}..${toCycle}`,
    detail: `${label} grew ${from} -> ${to} (+${to - from}) over cycles ${fromCycle}..${toCycle}`,
  };
}

/**
 * Pure lifecycle check over post-cycle samples
 * `{ cycle, canvasW, canvasH, domNodes, webglLost, nonBlank, overlayCount }`.
 * A leak is a non-decreasing run of >= 3 samples whose total growth exceeds
 * the threshold (`maxDomGrowth` for DOM nodes, > 0 for overlays).
 * @param {object[]} samples lifecycle samples in cycle order
 * @param {{ maxDomGrowth?: number }} [options]
 * @returns {{ kind: string, severity: string, title: string, detail: string }[]}
 */
export function evaluateLifecycleSnapshot(samples, { maxDomGrowth = 40 } = {}) {
  if (!Array.isArray(samples)) return [];
  const list = samples.filter((sample) => sample && typeof sample === 'object');
  const issues = perSampleIssues(list);
  const blank = blankAfterCloseIssue(list);
  if (blank) issues.push(blank);
  const limit = finiteOrNull(maxDomGrowth) ?? 40;
  const domIssue = leakIssue(list, list.map((s) => finiteOrNull(s.domNodes)), limit, 'dom-node-leak', 'DOM nodes');
  if (domIssue) issues.push(domIssue);
  const overlayIssue = leakIssue(list, list.map((s) => finiteOrNull(s.overlayCount)), 0, 'overlay-leak', 'Overlays');
  if (overlayIssue) issues.push(overlayIssue);
  return issues;
}

// In-page helpers below are serialized by Playwright (`page.evaluate` /
// `page.addInitScript`): each must stay self-contained (no outer references).
function webglTrackerInit() {
  if (Array.isArray(globalThis.__ropActiveContexts)) return;
  const tracked = [];
  globalThis.__ropActiveContexts = tracked;
  const proto = HTMLCanvasElement.prototype;
  const original = proto.getContext;
  if (typeof original !== 'function' || original.__ropTracked) return;
  const wrapped = function (type, ...rest) {
    const ctx = original.call(this, type, ...rest);
    const kind = String(type ?? '').toLowerCase();
    if (ctx && (kind === 'webgl' || kind === 'webgl2')) {
      const seen = tracked.some((entry) => entry.ctx === ctx);
      if (!seen && tracked.length < 16) tracked.push({ ctx, type: kind });
    }
    return ctx;
  };
  wrapped.__ropTracked = true;
  try {
    proto.getContext = wrapped;
  } catch { /* expected: locked-down engine may freeze the prototype */ }
}

function lifecycleSampleInPage(cycle) {
  function measureNonBlank(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return null;
    try {
      const offscreen = document.createElement('canvas');
      offscreen.width = 32;
      offscreen.height = 32;
      const ctx = offscreen.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(canvas, 0, 0, 32, 32);
      const data = ctx.getImageData(0, 0, 32, 32).data;
      let min = 255;
      let max = 0;
      let maxAlpha = 0;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        if (lum < min) min = lum;
        if (lum > max) max = lum;
        if (data[i + 3] > maxAlpha) maxAlpha = data[i + 3];
      }
      if (maxAlpha === 0) return null;
      return max - min >= 4;
    } catch {
      /* expected: preserveDrawingBuffer:false can make the frame unreadable */
      return null;
    }
  }
  function anyContextLost() {
    const tracked = globalThis.__ropActiveContexts;
    if (!Array.isArray(tracked)) return false;
    for (const entry of tracked) {
      const ctx = entry && entry.ctx ? entry.ctx : entry;
      try {
        if (ctx && typeof ctx.isContextLost === 'function' && ctx.isContextLost()) return true;
      } catch { /* expected: a detached context may throw when queried */ }
    }
    return false;
  }
  function countOverlays() {
    const found = new Set();
    for (const el of document.querySelectorAll('dialog[open], [data-overlay], .overlay')) {
      if (el.getClientRects().length > 0) found.add(el);
    }
    return found.size;
  }
  const canvas = document.querySelector('#game');
  return {
    cycle: Number(cycle) || 0,
    canvasW: canvas ? Number(canvas.width) || 0 : 0,
    canvasH: canvas ? Number(canvas.height) || 0 : 0,
    domNodes: document.getElementsByTagName('*').length,
    webglLost: anyContextLost(),
    nonBlank: measureNonBlank(canvas),
    overlayCount: countOverlays(),
  };
}

function initialCanvasInPage() {
  const canvas = document.querySelector('#game');
  if (!canvas) return null;
  return { w: Number(canvas.width) || 0, h: Number(canvas.height) || 0 };
}

function scrollProbeInPage(limit) {
  function listScrollables() {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const scrollable = el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0;
      if (scrollable && el.getClientRects().length > 0) out.push(el);
    }
    const scroller = document.scrollingElement;
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1 && !out.includes(scroller)) {
      out.unshift(scroller);
    }
    return out;
  }
  function probeOne(el, index) {
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    let inBounds = true;
    for (const target of [240, maxScroll, -240, 0]) {
      el.scrollTop = Math.min(target, maxScroll);
      if (!(el.scrollTop >= 0 && el.scrollTop <= maxScroll + 1)) inBounds = false;
    }
    const rect = el.getBoundingClientRect();
    return {
      index,
      scrollTop: el.scrollTop,
      maxScroll,
      inBounds,
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    };
  }
  const max = Number(limit) > 0 ? Math.floor(Number(limit)) : 3;
  const all = listScrollables();
  const checked = [];
  for (let i = 0; i < Math.min(all.length, max); i += 1) checked.push(probeOne(all[i], i));
  return { count: all.length, checked, outOfBounds: checked.filter((r) => !r.inBounds).length };
}

function scrollRecheckInPage(index) {
  function listScrollables() {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      const scrollable = el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0;
      if (scrollable && el.getClientRects().length > 0) out.push(el);
    }
    const scroller = document.scrollingElement;
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1 && !out.includes(scroller)) {
      out.unshift(scroller);
    }
    return out;
  }
  const el = listScrollables()[Number(index) || 0];
  if (!el) return null;
  const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
  return { scrollTop: el.scrollTop, maxScroll, inBounds: el.scrollTop >= 0 && el.scrollTop <= maxScroll + 1 };
}

async function installWebglTracker(page) {
  await page.addInitScript(webglTrackerInit);
}

async function safeEvaluate(page, fn, arg, fallback) {
  try {
    return await page.evaluate(fn, arg);
  } catch { /* expected: page may be navigating or closed during probes */ }
  return fallback;
}

function fallbackSample(cycle) {
  return { cycle, canvasW: null, canvasH: null, domNodes: null, webglLost: false, nonBlank: null, overlayCount: null };
}

async function readLifecycleSample(page, cycle) {
  const sample = await safeEvaluate(page, lifecycleSampleInPage, cycle, null);
  if (!sample || typeof sample !== 'object') return fallbackSample(cycle);
  return { ...sample, cycle };
}

async function getCanvasPoint(page, fx, fy) {
  try {
    const box = await page.locator('#game').boundingBox({ timeout: 1000 });
    if (!box) return null;
    return { x: box.x + box.width * fx, y: box.y + box.height * fy };
  } catch { /* expected: canvas may be absent or detached mid-cycle */ }
  return null;
}

async function tapCanvasPoint(page, fx, fy) {
  const point = await getCanvasPoint(page, fx, fy);
  if (!point) return false;
  try {
    await page.mouse.click(point.x, point.y);
    return true;
  } catch { /* expected: page may close during the tap */ }
  return false;
}

async function clickFirstControl(page) {
  try {
    const controls = page.locator('button[data-control]');
    const total = await controls.count();
    for (let i = 0; i < Math.min(total, 5); i += 1) {
      const candidate = controls.nth(i);
      if (await candidate.isVisible()) {
        await candidate.click({ timeout: 1500 });
        return true;
      }
    }
  } catch { /* expected: native controls may be absent, hidden, or covered */ }
  return false;
}

async function pressKey(page, key) {
  try {
    await page.keyboard.press(key);
    return true;
  } catch { /* expected: page may close during the key press */ }
  return false;
}

async function mouseWheel(page, deltaY) {
  try {
    await page.mouse.wheel(0, deltaY);
    return true;
  } catch { /* expected: page may close during the wheel scroll */ }
  return false;
}

async function moveMouse(page, point) {
  try {
    await page.mouse.move(point.x, point.y);
    return true;
  } catch { /* expected: page may close while moving to the scroll region */ }
  return false;
}

async function waitMs(page, ms) {
  try {
    await page.waitForTimeout(ms);
  } catch { /* expected: page may close while settling */ }
}

async function runInteractCycle(page) {
  const actions = {
    control: false, centerTap: false, cornerTap: false,
    wheelDown: false, wheelUp: false, tab: false, enter: false, escape: false,
  };
  actions.control = await clickFirstControl(page);
  actions.centerTap = await tapCanvasPoint(page, 0.5, 0.5);
  actions.cornerTap = await tapCanvasPoint(page, 0.08, 0.08);
  actions.wheelDown = await mouseWheel(page, 240);
  actions.wheelUp = await mouseWheel(page, -240);
  actions.tab = await pressKey(page, 'Tab');
  actions.enter = await pressKey(page, 'Enter');
  actions.escape = await pressKey(page, 'Escape');
  await waitMs(page, 300);
  return actions;
}

async function runCycles(page) {
  const samples = [];
  const cycles = [];
  for (let cycle = 1; cycle <= CYCLE_COUNT; cycle += 1) {
    const actions = await runInteractCycle(page);
    const sample = await readLifecycleSample(page, cycle);
    samples.push(sample);
    cycles.push({ cycle, actions, sample });
    await waitMs(page, 200);
  }
  return { samples, cycles };
}

function capped(list, cap) {
  return Array.isArray(list) ? list.slice(0, cap) : [];
}

function bootFindings(opened, pack) {
  if (opened.ready) return [];
  return [createFinding({
    pack, method: 'invariants', kind: 'boot-not-ready', severity: 'defect',
    title: 'Pack page did not become ready',
    detail: String(opened.readyReason ?? 'unknown reason'),
  })];
}

function pageErrorFindings(list, pack) {
  return capped(list, FINDING_CAP).map((entry, i) => createFinding({
    pack, method: 'invariants', kind: 'page-error', severity: 'defect',
    title: `Page error ${i + 1}: ${String(entry?.message ?? entry ?? 'unknown').slice(0, 160)}`,
    detail: String(entry?.stack ?? entry?.message ?? entry ?? '').slice(0, 500),
  }));
}

function consoleErrorFindings(list, pack) {
  return capped(list, FINDING_CAP).map((entry, i) => createFinding({
    pack, method: 'invariants', kind: 'console-error', severity: 'warning',
    title: `Console error ${i + 1}: ${String(entry?.text ?? entry ?? '').slice(0, 160)}`,
    detail: String(entry?.text ?? entry ?? '').slice(0, 500),
    extra: { location: entry?.location ?? null },
  }));
}

function failedRequestFindings(list, pack) {
  return capped(list, FINDING_CAP).map((entry) => createFinding({
    pack, method: 'invariants', kind: 'failed-request', severity: 'warning',
    title: `${entry?.method ?? 'GET'} ${entry?.status ?? 'failed'} ${String(entry?.url ?? '').slice(0, 160)}`,
    detail: String(entry?.url ?? '').slice(0, 500),
    extra: { url: entry?.url ?? null, status: entry?.status ?? null, method: entry?.method ?? null },
  }));
}

function collectorFindings(opened, pack) {
  return [
    ...pageErrorFindings(opened.pageErrors, pack),
    ...consoleErrorFindings(opened.consoleErrors, pack),
    ...failedRequestFindings(opened.failedRequests, pack),
  ];
}

function lifecycleFindings(issues, pack) {
  const list = Array.isArray(issues) ? issues : [];
  return list.map((issue) => createFinding({
    pack, method: 'invariants', kind: issue.kind, severity: issue.severity, title: issue.title, detail: issue.detail,
  }));
}

function catchFindings(probeReport, pack) {
  const events = Array.isArray(probeReport?.events) ? probeReport.events : [];
  return events
    .filter((event) => event?.classification === 'defect')
    .map((event) => createFinding({
      pack, method: 'invariants', kind: 'swallowed-error', severity: 'defect',
      title: `Swallowed ${event.name} at ${event.file}:${event.line}`,
      detail: String(event.message ?? '').slice(0, 500),
      location: `${event.file}:${event.line}`,
      extra: {
        classification: 'defect', file: event.file, line: event.line, name: event.name,
        message: event.message, count: event.count, firstStack: String(event.firstStack ?? '').slice(0, 1000),
      },
    }));
}

function outOfBoundsFinding(pack, result) {
  return createFinding({
    pack, method: 'invariants', kind: 'scroll-out-of-bounds', severity: 'defect',
    title: `Scroll out of bounds at container ${result.index ?? '?'}`,
    detail: `scrollTop=${result.scrollTop} outside [0, ${(result.maxScroll ?? 0) + 1}]`,
    extra: { index: result.index ?? null, scrollTop: result.scrollTop ?? null, maxScroll: result.maxScroll ?? null },
  });
}

function scrollPageErrorFinding(pack, message, delta) {
  return createFinding({
    pack, method: 'invariants', kind: 'scroll-page-error', severity: 'defect',
    title: `Scroll probe fired ${delta} page error(s)`,
    detail: String(message ?? '').slice(0, 500),
  });
}

async function runScrollProbe(page, pack, pageErrors) {
  const findings = [];
  const before = Array.isArray(pageErrors) ? pageErrors.length : 0;
  const probe = await safeEvaluate(page, scrollProbeInPage, SCROLL_PROBE_LIMIT, null);
  const checked = Array.isArray(probe?.checked) ? probe.checked : [];
  for (const result of checked) {
    if (result && result.inBounds === false) findings.push(outOfBoundsFinding(pack, result));
  }
  let mode = 'canvas';
  if (checked.length > 0 && checked[0]?.center) {
    mode = 'dom';
    if (await moveMouse(page, checked[0].center)) {
      await mouseWheel(page, 240);
      await mouseWheel(page, -240);
      const recheck = await safeEvaluate(page, scrollRecheckInPage, 0, null);
      if (recheck && recheck.inBounds === false) findings.push(outOfBoundsFinding(pack, { ...recheck, index: 0 }));
    }
  } else {
    const point = await getCanvasPoint(page, 0.5, 0.5);
    if (point && await moveMouse(page, point)) {
      await mouseWheel(page, 240);
      await mouseWheel(page, -240);
    }
  }
  const after = Array.isArray(pageErrors) ? pageErrors.length : before;
  const delta = Math.max(0, after - before);
  if (delta > 0) findings.push(scrollPageErrorFinding(pack, pageErrors?.[before]?.message, delta));
  return {
    metrics: { mode, containers: probe?.count ?? 0, checked: checked.length, outOfBounds: probe?.outOfBounds ?? 0, pageErrorsDelta: delta },
    findings,
  };
}

function bundleMetrics(args) {
  const {
    opened, viewport, initialCanvas, samples, cycles, lifecycleIssues, scrollMetrics, catchReport, startedAt,
  } = args;
  return {
    viewport,
    ready: Boolean(opened.ready),
    readyReason: opened.readyReason ?? null,
    url: opened.url ?? null,
    initialCanvas: initialCanvas ?? null,
    pageErrors: opened.pageErrors?.length ?? 0,
    consoleErrors: opened.consoleErrors?.length ?? 0,
    failedRequests: opened.failedRequests?.length ?? 0,
    cycles,
    lifecycleSamples: samples,
    lifecycleIssueKinds: lifecycleIssues.map((issue) => issue.kind),
    scrollProbe: scrollMetrics,
    catchProbe: catchReport
      ? { totalCalls: catchReport.totalCalls, uniqueCount: catchReport.uniqueCount, counts: catchReport.counts }
      : null,
    durationMs: Date.now() - startedAt,
  };
}

async function runInvariantsInBrowser({ context, baseUrl, root, pack, timeoutMs, viewport }) {
  const startedAt = Date.now();
  const beforeNavigate = async (page) => {
    await attachCatchProbeToPage(page, { root });
    await installWebglTracker(page);
  };
  const opened = await openPackPage(context, baseUrl, pack, {
    beforeNavigate, inspect: Number(pack) <= 4, readyTimeoutMs: timeoutMs, settleMs: 600,
  });
  const page = opened.page;
  const findings = [...bootFindings(opened, pack)];
  const initialCanvas = await safeEvaluate(page, initialCanvasInPage, undefined, null);
  const { samples, cycles } = await runCycles(page);
  const lifecycleIssues = evaluateLifecycleSnapshot(samples);
  findings.push(...lifecycleFindings(lifecycleIssues, pack));
  const scroll = await runScrollProbe(page, pack, opened.pageErrors);
  findings.push(...scroll.findings);
  let catchReport = null;
  try {
    catchReport = await collectCatchProbeFromPage(page);
  } catch { /* expected: probe collection is best-effort after the cycles */ }
  findings.push(...catchFindings(catchReport, pack));
  findings.push(...collectorFindings(opened, pack));
  const hasDefect = findings.some((finding) => finding.severity === 'defect');
  const status = hasDefect ? 'findings' : 'ok';
  return {
    pack,
    method: 'invariants',
    ok: status === 'ok',
    status,
    metrics: bundleMetrics({
      opened, viewport, initialCanvas, samples, cycles, lifecycleIssues,
      scrollMetrics: scroll.metrics, catchReport, startedAt,
    }),
    findings,
  };
}

function errorReport(pack, error) {
  return {
    pack,
    method: 'invariants',
    ok: false,
    status: 'error',
    metrics: { errorName: String(error?.name ?? 'Error') },
    findings: [createFinding({
      pack, method: 'invariants', kind: 'browser-invariants-error', severity: 'defect',
      title: 'Browser invariant run failed',
      detail: String(error?.message ?? error ?? 'unknown error').slice(0, 1000),
      extra: { stack: String(error?.stack ?? '').slice(0, 1000) },
    })],
  };
}

/**
 * Run boot/lifecycle/scroll/catch-probe invariants for one pack page.
 * @param {{ root?: string, pack: number|string, timeoutMs?: number }} [options]
 * @returns {Promise<{ pack: unknown, method: string, ok: boolean, status: string, metrics: object, findings: object[] }>}
 */
export async function runPackBrowserInvariants({ root, pack, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const effectiveRoot = typeof root === 'string' && root !== '' ? root : DEFAULT_ROOT;
  const timeoutValue = Number(timeoutMs);
  const effectiveTimeout = Number.isFinite(timeoutValue) && timeoutValue > 0 ? timeoutValue : DEFAULT_TIMEOUT_MS;
  const viewport = Number(pack) >= 5 ? { width: 1280, height: 800 } : { width: 960, height: 720 };
  try {
    return await withParityBrowser(
      { root: effectiveRoot, viewport },
      async ({ context, baseUrl }) => runInvariantsInBrowser({
        context, baseUrl, root: effectiveRoot, pack, timeoutMs: effectiveTimeout, viewport,
      }),
    );
  } catch (error) {
    return errorReport(pack, error);
  }
}
