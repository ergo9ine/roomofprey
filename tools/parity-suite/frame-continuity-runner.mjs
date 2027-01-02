#!/usr/bin/env node
// Method ⑤ live runner: frame-continuity audit over a real pack page.
//   node tools/parity-suite/frame-continuity-runner.mjs --canary
//   node tools/parity-suite/frame-continuity-runner.mjs --pack <1..6|all> [--out <file>] [--frames-per-phase 24]
// Exit codes: 0 ok, 1 findings (defect > 0), 2 error / blocked / bad args.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { attachCatchProbeToPage, collectCatchProbeFromPage } from './catch-probe-browser.mjs';
import { withParityBrowser, openPackPage } from './lib/browser-harness.mjs';
import { analyzeFrameContinuity, isFrameNearUniform, runContinuityCanary } from './lib/continuity-core.mjs';
import { installUniversalContinuityMonitor, markPhase, resetMonitor, collectMonitorTrace } from './lib/continuity-monitor.mjs';
import { createFinding, createMethodReport, writeJsonReport, defaultPackOutDir } from './lib/report-schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '..', '..');
const PACKS = [1, 2, 3, 4, 5, 6];
const PHASES = [
  'boot-settle',
  'title-neutral-clicks',
  'enter-game',
  'ingame-idle-settle',
  'ingame-neutral-clicks',
  'ingame-move-or-drag',
  'overlay-toggle',
  'post-overlay-settle',
];

export function usage() {
  return [
    'Usage: node tools/parity-suite/frame-continuity-runner.mjs --pack <1..6|all> [--out <file>] [--frames-per-phase 24] [--canary]',
    '  --canary            Pure-Node self-check of the continuity analyzer (no browser, no pack needed).',
    '  --out               Report file (single pack) or output directory (pack all).',
    '  --frames-per-phase  Monitor buffer sizing hint (default 24).',
  ].join('\n');
}

export function parseArgs(argv) {
  const opts = { pack: null, out: null, framesPerPhase: 24, canary: false, help: false };
  const errors = [];
  const takeValue = (flag, inline, i) => {
    if (inline !== null) return { value: inline, next: i };
    if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
      errors.push(`missing value for ${flag}`);
      return { value: null, next: i };
    }
    return { value: argv[i + 1], next: i + 1 };
  };
  for (let i = 0; i < argv.length; i += 1) {
    const raw = argv[i];
    const eq = raw.indexOf('=');
    const flag = eq > 0 && raw.startsWith('--') ? raw.slice(0, eq) : raw;
    const inline = eq > 0 && raw.startsWith('--') ? raw.slice(eq + 1) : null;
    if (flag === '--canary') { opts.canary = true; continue; }
    if (flag === '--help' || flag === '-h') { opts.help = true; continue; }
    if (!['--pack', '--out', '--frames-per-phase'].includes(flag)) {
      errors.push(`unknown argument: ${raw}`);
      continue;
    }
    const { value, next } = takeValue(flag, inline, i);
    i = next;
    if (value === null) continue;
    if (flag === '--pack') opts.pack = value;
    else if (flag === '--out') opts.out = value;
    else if (flag === '--frames-per-phase') opts.framesPerPhase = Number(value);
  }
  return { opts, errors };
}

function validateOpts(opts, errors) {
  const problems = [...errors];
  if (!opts.canary && opts.pack === null) problems.push('missing --pack <1..6|all>');
  if (opts.pack !== null && opts.pack !== 'all' && !PACKS.includes(Number(opts.pack))) {
    problems.push(`invalid --pack: ${opts.pack} (expected 1..6 or all)`);
  }
  if (!Number.isInteger(opts.framesPerPhase) || opts.framesPerPhase < 1) {
    problems.push(`invalid --frames-per-phase: ${opts.framesPerPhase}`);
  }
  return problems;
}

export function runCanary() {
  const { ok, checks, result } = runContinuityCanary();
  console.log(JSON.stringify({ ok, checks, summary: result.summary }));
  return ok ? 0 : 1;
}

async function canvasBox(page) {
  try {
    const box = await page.evaluate(() => {
      const el = document.getElementById('game') || document.querySelector('canvas');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    return box && box.width > 0 && box.height > 0 ? box : null;
  } catch {
    /* expected: page may be navigating or closed while probing canvas geometry */
    return null;
  }
}

async function clickNeutral(page, box, fx, fy, count, gapMs) {
  if (!box) return;
  const x = Math.round(box.x + box.width * fx);
  const y = Math.round(box.y + box.height * fy);
  for (let i = 0; i < count; i += 1) {
    await page.mouse.click(x, y);
    if (i < count - 1) await page.waitForTimeout(gapMs);
  }
}

async function startControlPoint(page) {
  try {
    return await page.evaluate(() => {
      const pattern = /start|play|begin|enter|시작|플레이|입장/i;
      const els = [...document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')];
      for (const el of els) {
        const r = el.getBoundingClientRect();
        const text = `${el.textContent ?? ''} ${el.value ?? ''}`;
        if (r.width > 0 && r.height > 0 && pattern.test(text)) {
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
      }
      return null;
    });
  } catch {
    /* expected: title DOM may not be ready yet; caller falls back to canvas center */
    return null;
  }
}

async function tryEnterGame(page, box) {
  const point = await startControlPoint(page);
  if (point) {
    await page.mouse.click(point.x, point.y);
    return;
  }
  if (box) {
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return;
  }
  await page.keyboard.press('Enter');
}

async function dragShort(page, box) {
  if (!box) return;
  const x1 = box.x + box.width * 0.3;
  const y1 = box.y + box.height * 0.5;
  const x2 = x1 + box.width * 0.12;
  const y2 = y1 + box.height * 0.04;
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 8 });
  await page.mouse.up();
}

async function waitForFirstPaintedFrame(page, { maxWaitMs = 5000, pollMs = 100, postPaintSettleMs = 400 } = {}) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const trace = await collectMonitorTrace(page);
    const painted = trace.some((f) => Boolean(f?.rgba && f.rgba.length === f.w * f.h * 4 && !isFrameNearUniform(f.rgba, f.w, f.h).uniform));
    if (painted) {
      if (postPaintSettleMs > 0) await page.waitForTimeout(postPaintSettleMs);
      return true;
    }
    await page.waitForTimeout(Math.min(pollMs, Math.max(0, deadline - Date.now())));
  }
  return false;
}

async function isBootSplashActive(page, pack) {
  if (pack !== 3 && pack !== 4 && pack !== 5) return false;
  try {
    return await page.evaluate((p) => {
      const canvas = document.getElementById('game') || document.querySelector('canvas');
      const ds = canvas?.dataset ?? {};
      if (p === 3) {
        const statusText = document.getElementById('status')?.textContent ?? '';
        return ds.rop3State === 'title' && ds.rop3TitlePhase === 'title' && !statusText.includes('타이틀');
      }
      if (p === 4) {
        return ds.rop4Phase === 'splash' || ds.rop4FrontFrame === 'TitleFrame';
      }
      if (p === 5) {
        return ds.rop5State === 'logo' || ds.rop5Form === 'logo' || ds.rop5State === 'boot';
      }
      return false;
    }, pack);
  } catch {
    /* expected: page may be navigating or closed while polling splash state */
    return false;
  }
}

async function waitForNonUniformTailFrame(page, { maxWaitMs = 3000, pollMs = 100, postPaintSettleMs = 400 } = {}) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const trace = await collectMonitorTrace(page);
    const last = trace.at(-1);
    const painted = Boolean(last?.rgba && last.rgba.length === last.w * last.h * 4 && !isFrameNearUniform(last.rgba, last.w, last.h).uniform);
    if (painted) {
      if (postPaintSettleMs > 0) await page.waitForTimeout(postPaintSettleMs);
      return true;
    }
    await page.waitForTimeout(Math.min(pollMs, Math.max(0, deadline - Date.now())));
  }
  return false;
}

async function waitForBootSplashExit(page, pack, { maxWaitMs = 15000, pollMs = 150 } = {}) {
  if (pack !== 3 && pack !== 4 && pack !== 5) return true;
  const startedAt = Date.now();
  const deadline = startedAt + maxWaitMs;
  let lastClickAt = 0;
  let pack4BgmReadyAt = 0;
  while (Date.now() < deadline) {
    const active = await isBootSplashActive(page, pack);
    if (!active) {
      await waitForNonUniformTailFrame(page, { maxWaitMs: 3000, pollMs: 100, postPaintSettleMs: 400 });
      return true;
    }
    if (pack === 4) {
      const bgmReady = await page.evaluate(() => {
        const canvas = document.getElementById('game') || document.querySelector('canvas');
        return canvas?.dataset?.rop4AudioBgm === 'play:0';
      }).catch(() => false);
      if (bgmReady) {
        if (pack4BgmReadyAt === 0) pack4BgmReadyAt = Date.now();
        if (Date.now() - pack4BgmReadyAt >= 1200 && Date.now() - lastClickAt >= 400) {
          const box = await canvasBox(page);
          if (box) {
            await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
            lastClickAt = Date.now();
          }
        }
      }
    }
    if (pack === 5 && Date.now() - startedAt >= 600 && Date.now() - lastClickAt >= 500) {
      const canSkip = await page.evaluate(() => {
        const canvas = document.getElementById('game') || document.querySelector('canvas');
        const sub = canvas?.dataset?.rop5LogoSubstate ?? '';
        return sub !== '' && Number(sub) >= 1;
      }).catch(() => false);
      if (canSkip) {
        const box = await canvasBox(page);
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          lastClickAt = Date.now();
        }
      }
    }
    await page.waitForTimeout(Math.min(pollMs, Math.max(0, deadline - Date.now())));
  }
  return false;
}

async function drivePhases(page, pack) {
  const errors = [];
  const step = async (fn) => {
    try {
      await fn();
    } catch (err) {
      errors.push(String(err?.message ?? err));
    }
  };
  await step(async () => {
    await resetMonitor(page);
    await markPhase(page, 'boot-settle');
    await waitForFirstPaintedFrame(page, { maxWaitMs: 5000, pollMs: 100, postPaintSettleMs: 400 });
    await waitForBootSplashExit(page, pack, { maxWaitMs: 15000, pollMs: 150 });
  });
  const titleBox = await canvasBox(page);
  await step(async () => {
    await markPhase(page, 'title-neutral-clicks');
    await clickNeutral(page, titleBox, 0.12, 0.88, 5, 180);
  });
  await step(async () => {
    await markPhase(page, 'enter-game');
    await tryEnterGame(page, titleBox);
    await page.waitForTimeout(600);
  });
  await step(async () => {
    await markPhase(page, 'ingame-idle-settle');
    await page.waitForTimeout(800);
  });
  const gameBox = await canvasBox(page);
  await step(async () => {
    await markPhase(page, 'ingame-neutral-clicks');
    await clickNeutral(page, gameBox, 0.08, 0.85, 5, 200);
  });
  await step(async () => {
    await markPhase(page, 'ingame-move-or-drag');
    await dragShort(page, gameBox);
    await page.waitForTimeout(400);
  });
  await step(async () => {
    await markPhase(page, 'overlay-toggle');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
  });
  await step(async () => {
    await markPhase(page, 'post-overlay-settle');
    await page.waitForTimeout(800);
  });
  return errors;
}

async function collectLivePack(context, baseUrl, pack, root, framesPerPhase) {
  const beforeNavigate = async (page) => {
    await installUniversalContinuityMonitor(page, { maxFrames: Math.max(600, framesPerPhase * 25) });
    await attachCatchProbeToPage(page, { root });
  };
  const opened = await openPackPage(context, baseUrl, pack, { inspect: pack <= 4, beforeNavigate });
  const { page } = opened;
  const driveErrors = await drivePhases(page, pack);
  let trace = [];
  try {
    trace = await collectMonitorTrace(page);
  } catch {
    /* expected: dead page yields an empty trace; the report is still written */
  }
  const catchReport = await collectCatchProbeFromPage(page);
  try {
    await page.close();
  } catch {
    /* expected: page may already be closed */
  }
  return { opened, trace, catchReport, driveErrors };
}

function locOf(rec) {
  const seq = rec.seq ?? rec.startSeq ?? '?';
  return `${rec.phase ?? '?'} seq=${seq}`;
}

function pctOf(value) {
  return Number(value ?? 0).toFixed(2);
}

function camText(cam) {
  return cam ? `(${cam.x},${cam.y})` : '(none)';
}

function toFindings(pack, analysis, pageErrors) {
  const findings = [];
  const add = (kind, severity, title, detail, extra) => {
    findings.push(createFinding({ pack, method: 'continuity', kind, severity, title, detail, extra }));
  };
  for (const r of analysis.abaFlickers) {
    add('aba-flicker', 'defect', `A-B-A flicker (${r.kind ?? 'aba'})`,
      `${locOf(r)}: changed ${pctOf(r.changedPct)}% then returned to ${pctOf(r.returnPct)}% of baseline.`,
      { ...r });
  }
  for (const r of analysis.camOscillations) {
    add('cam-oscillation', 'defect', 'Camera oscillation',
      `${locOf(r)}: ${camText(r.from ?? r.p0)} -> ${camText(r.to ?? r.p1)} -> ${camText(r.returnTo ?? r.pReturn)}.`,
      { ...r });
  }
  for (const r of analysis.blankFrames) {
    add('blank-frame', 'defect', 'Blank frame',
      `${locOf(r)}: kind=${r.kind ?? '?'} reasons=${(r.reasons ?? []).join(',') || '?'}.`,
      { ...r });
  }
  const artSeverity = analysis.artDrops.length >= 2 || analysis.blankFrames.length > 0 ? 'defect' : 'warning';
  for (const r of analysis.artDrops) {
    add('art-drop', artSeverity, 'Art drop', `${locOf(r)}: kind=${r.kind ?? '?'}.`, { ...r });
  }
  for (const r of analysis.canvasResizes) {
    const prev = r.prev ?? {};
    const cur = r.cur ?? {};
    add('canvas-resize', 'warning', 'Canvas resize',
      `${locOf(r)}: cw/ch ${prev.cw}x${prev.ch} -> ${cur.cw}x${cur.ch}.`,
      { ...r });
  }
  for (const r of analysis.catchCorrelatedTicks) {
    const ev = r.event ?? {};
    const where = ev.file ? `${ev.file}:${ev.line ?? 0}` : '?';
    add('catch-correlated-discontinuity', 'defect', 'Catch-correlated discontinuity',
      `${locOf(r)}: catch ${ev.name ?? 'Error'} at ${where} (${ev.message ?? ''}) correlated with ${r.category ?? '?'}/${r.kind ?? '?'}.`,
      { ...r });
  }
  for (const err of pageErrors) {
    const message = String(err?.message ?? err ?? 'page error');
    add('page-error', 'defect', `Page error: ${message.slice(0, 120)}`, message, { stack: err?.stack ?? null });
  }
  return findings;
}

function buildContinuityReport({ pack, status, startedAt, durationMs, metrics, findings, pageUrl }) {
  return createMethodReport({
    pack,
    method: 'continuity',
    ok: status === 'ok',
    status,
    startedAt,
    durationMs,
    metrics,
    findings,
    artifacts: pageUrl ? { pageUrl } : {},
  });
}

function resolveOutPath(root, pack, opts) {
  if (opts.out) {
    const out = resolve(opts.out);
    return opts.pack === 'all' ? join(out, `pack${pack}`, 'continuity.json') : out;
  }
  return join(defaultPackOutDir(root, pack), 'continuity.json');
}

export async function runPackContinuity(root, pack, opts = {}) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const packNum = Number(pack);
  const framesPerPhase = opts.framesPerPhase ?? 24;
  const viewport = packNum >= 5 ? { width: 1280, height: 800 } : { width: 960, height: 720 };
  const outPath = resolveOutPath(root, packNum, opts);
  let opened = null;
  let trace = [];
  let catchReport = { events: [], totalCalls: 0, uniqueCount: 0, counts: {} };
  let driveErrors = [];
  let harnessError = null;
  try {
    const live = await withParityBrowser({ root, viewport }, ({ context, baseUrl }) =>
      collectLivePack(context, baseUrl, packNum, root, framesPerPhase));
    opened = live.opened;
    trace = live.trace;
    catchReport = live.catchReport;
    driveErrors = live.driveErrors;
  } catch (err) {
    harnessError = String(err?.message ?? err);
  }
  const analysis = analyzeFrameContinuity(trace, {
    steadyPhaseFilter: (phase) => !['boot-settle', 'enter-game', 'overlay-toggle', 'ingame-move-or-drag'].includes(phase),
    catchEvents: catchReport.events,
  });
  const pageErrors = opened ? [...opened.pageErrors] : [];
  const findings = toFindings(packNum, analysis, pageErrors);
  let status;
  if (harnessError) status = 'error';
  else if (!opened?.ready || analysis.summary.framesAnalyzed === 0) status = 'blocked';
  else status = findings.some((f) => f.severity === 'defect') ? 'findings' : 'ok';
  const metrics = {
    framesAnalyzed: analysis.summary.framesAnalyzed,
    summary: analysis.summary,
    phases: PHASES,
    viewport,
    inspect: packNum <= 4,
    ready: Boolean(opened?.ready),
    readyReason: opened?.readyReason ?? null,
    driveErrors,
    pageErrorCount: pageErrors.length,
    consoleErrorCount: opened?.consoleErrors?.length ?? 0,
    failedRequestCount: opened?.failedRequests?.length ?? 0,
    catchTotalCalls: catchReport.totalCalls ?? 0,
    catchUniqueCount: catchReport.uniqueCount ?? 0,
    framesPerPhase,
    ...(harnessError ? { error: harnessError } : {}),
  };
  const makeReport = (st, extraMetrics) =>
    buildContinuityReport({
      pack: packNum,
      status: st,
      startedAt,
      durationMs: Date.now() - t0,
      metrics: { ...metrics, ...extraMetrics },
      findings,
      pageUrl: opened?.url ?? null,
    });
  let report = makeReport(status);
  let writeError = null;
  try {
    writeJsonReport(outPath, report);
  } catch (err) {
    writeError = String(err?.message ?? err);
    report = makeReport('error', { writeError });
  }
  return {
    pack: packNum,
    method: 'continuity',
    status: report.status,
    ok: report.ok,
    out: outPath,
    framesAnalyzed: analysis.summary.framesAnalyzed,
    counts: report.counts,
    findings: findings.length,
    ...(writeError ? { writeError } : {}),
    ...(harnessError ? { error: harnessError } : {}),
  };
}

export async function main(argv = process.argv.slice(2)) {
  const { opts, errors } = parseArgs(argv);
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  if (opts.canary && errors.length === 0) return runCanary();
  const problems = validateOpts(opts, errors);
  if (problems.length > 0) {
    console.error(`${usage()}\nerror: ${problems.join('; ')}`);
    return 2;
  }
  const packs = opts.pack === 'all' ? [...PACKS] : [Number(opts.pack)];
  let worst = 0;
  for (const pack of packs) {
    try {
      const summary = await runPackContinuity(REPO_ROOT, pack, opts);
      console.log(JSON.stringify(summary));
      if (summary.status === 'error' || summary.status === 'blocked') worst = 2;
      else if (summary.status === 'findings' && worst === 0) worst = 1;
    } catch (err) {
      console.error(JSON.stringify({ pack, method: 'continuity', status: 'error', message: String(err?.message ?? err) }));
      worst = 2;
    }
  }
  return worst;
}

const isMain = Boolean(process.argv[1])
  && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main()
    .then((code) => { process.exitCode = code; })
    .catch((err) => {
      console.error(JSON.stringify({ status: 'error', method: 'continuity', message: String(err?.message ?? err) }));
      process.exitCode = 2;
    });
}
