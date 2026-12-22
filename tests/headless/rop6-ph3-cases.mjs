/** RoP6 (회색도시 2) PH3 boot-packaging cases (record .analysis/rop6/audit/PH3-boot-packaging.md).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ph3-cases.mjs node scripts/qa-headless.mjs --filter rop6-ph3- --workers 1
 *
 *  Every case measures the BUILT site (dist/ served statically by
 *  scripts/preview-pages.mjs under /roomofprey/) against the unbundled dev
 *  server in the SAME run (before = dev: 359 unbundled modules + the full
 *  1.75 MB manifest; after = dist: the hashed bundle + the 25 KB slim part +
 *  the service worker). Phone profile (390x844 @3, isMobile, hasTouch,
 *  Android Chrome UA), production mode (?game=6, no ?inspect), 1x CPU (CDP CPU
 *  throttling does not reach dedicated workers — PH2 §3 — so only the network
 *  is throttled), fresh contexts with the HTTP cache disabled for first
 *  visits. Assertions compare the two builds with each other (never absolute
 *  times); byte/request counts are deterministic and compared as bytes.
 *  Methodology (title observer, CDP accounting, worker-import reconciliation)
 *  mirrors tests/headless/rop6-ph-cases.mjs so the numbers join PH1/PH2's, with
 *  one deliberate difference: a racing worker's passthrough bodies are invisible
 *  to CDP (measured: 63 KB of data counted on a ~7 MB boot), so the dist
 *  first-visit boots with ?nosw=1 (the worker never registers; asserted
 *  swServed 0) and the repeat is measured only after a complete, verified fill.
 *
 *  Requires a bundled dist (node scripts/build.mjs with esbuild resolving);
 *  every case refuses to test a stand-in (no dist, no bundle, no slim part).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseFttContainer, decodeFttEntry } from '../../src/platform/primitives/ftt-container.js';
import { mountRoP6ScreenRate } from '../../src/packs/rop6/ui/screen-rate.js';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

export const PHONE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** DevTools presets (PH1 §2 / PH2) + an LTE-like 9 Mbit/s, 60 ms profile. */
const NET = {
  slow4g: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  fast3g: { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  lte9m: { offline: false, latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (9 * 1024 * 1024) / 8 },
};

/** In-page instruments, installed before any app script: long tasks + the first painted title frame. */
const PH3_INIT = `(() => {
  if (window.__ph3) return;
  const ph = window.__ph3 = { lt: [], titleAt: null, ltErr: null };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) ph.lt.push([Math.round(e.startTime), Math.round(e.duration)]); })
      .observe({ type: 'longtask', buffered: true });
  } catch (e) { ph.ltErr = String(e); }
  const arm = () => {
    const c = document.getElementById('game');
    if (!c) return false;
    let mo = null;
    const check = () => {
      const d = c.dataset;
      if (ph.titleAt === null && d.rop6State === 'title' && /^\\d+\\/\\d+$/.test(d.rop6Paint || '')) {
        ph.titleAt = performance.now();
        if (mo) mo.disconnect();
        if (typeof window.__ph3Title === 'function') window.__ph3Title(ph.titleAt);
      }
    };
    mo = new MutationObserver(check);
    mo.observe(c, { attributes: true, attributeFilter: ['data-rop6-state', 'data-rop6-paint'] });
    check();
    return true;
  };
  if (!arm()) document.addEventListener('DOMContentLoaded', arm, { once: true });
})();`;

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolvePort(port));
    });
  });
}

async function startServer(script, portEnv, port, readyPath) {
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', script)], {
    cwd: ROOT,
    env: { ...process.env, ROP_LOCAL_SAVE_DB: ':memory:', [portEnv]: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += String(d); });
  const url = `http://127.0.0.1:${port}${readyPath}`;
  const t0 = Date.now();
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.ok) { await r.text(); return child; }
    } catch { /* not listening yet */ }
    if (child.exitCode !== null) throw new Error(`${script} exited (${child.exitCode}): ${stderr}`);
    if (Date.now() - t0 > 15000) throw new Error(`${script} did not answer ${url}: ${stderr}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((r) => {
    child.once('exit', r);
    child.kill();
    setTimeout(() => { if (child.exitCode === null) child.kill('SIGKILL'); }, 3000);
  });
}

/** Refuse to test a stand-in: dist must be a bundled build with the slim part. */
function requireBundledDist() {
  const dist = path.join(ROOT, 'dist');
  assert.ok(fs.existsSync(path.join(dist, 'assets6', 'manifest.json')), 'dist/ is built (run node scripts/build.mjs first) — refusing to test a stand-in');
  assert.ok(fs.existsSync(path.join(dist, 'assets6', 'manifest.boot.json')), 'dist/ carries the slim part (rebuild: node scripts/build.mjs) — refusing to test a stand-in');
  const b = path.join(dist, 'b');
  assert.ok(fs.existsSync(b), 'dist/ is bundled (rebuild WITH esbuild resolving) — refusing to test a legacy dist');
  const names = fs.readdirSync(b).filter((n) => n.endsWith('.js'));
  assert.ok(names.some((n) => /^entry\.[A-Za-z0-9]+\.js$/.test(n)), `dist/b/ carries the entry bundle (saw: ${names.join(', ')})`);
  return { dist, bundleFiles: names };
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    return { ds: d, now: performance.now() };
  });
}

async function poll(page, pred, timeoutMs, describe, stepMs = 250) {
  const t0 = Date.now();
  let last = null;
  for (;;) {
    last = await oracle(page);
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`poll-timeout: ${describe} :: state=${last.ds.rop6State} paint=${last.ds.rop6Paint || '-'} play=${(last.ds.rop6Play || '-').slice(0, 80)} refusal=${last.ds.rop6Refusal || '-'}`);
    }
    await page.waitForTimeout(stepMs);
  }
}

const titlePainted = (o) => o.ds.rop6State === 'title' && /^\d+\/\d+$/.test(String(o.ds.rop6Paint || ''));

/** A design-space (1280x768) tap through the real touchscreen; the point must hit the canvas. */
async function tapDesign(page, dx, dy, settleMs = 300) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * r.width) / 1280;
    const y = r.top + (ly * r.height) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.touchscreen.tap(m.x, m.y);
  if (settleMs) await page.waitForTimeout(settleMs);
  return m;
}

/** ScreenRate cells from the SHIPPED form 31 in dist/assets6/containers/gameui.png
 *  (computed in Node because dist/src/ is retired in the canonical bundled build). */
async function screenRateCells(_page) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'dist', 'assets6', 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const mount = mountRoP6ScreenRate(dec.get('/1/30'), dec.get('/0'), {});
  if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
  const byName = {};
  for (const [nm, el] of mount.byName) byName[nm] = el.rect;
  return byName;
}

/** Title -> (first-run ScreenRate: type 1 + Decision) -> hub, all by touch. */
async function titleToHub(page) {
  await tapDesign(page, 640, 384, 300);
  const o = await poll(page, (x) => x.ds.rop6State === 'screenrate' || x.ds.rop6State === 'mainmenu', 180000, 'the title tap leaves the title');
  if (o.ds.rop6State === 'screenrate') {
    await poll(page, (x) => /^shown:31:.*:a100:.*:(ready|refused)$/.test(x.ds.rop6ScreenRate || ''), 180000, 'ScreenRate faded in');
    const cells = await screenRateCells(page);
    const t1 = cells.m_pnlTouch_ScreenTypeBtn1;
    const td = cells.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(page, Math.max(4, td.x + (td.w >> 1)), td.y + (td.h >> 1), 500);
  }
  // The HUB MOUNT, not only state == mainmenu (AV21: state sets before the hub mounts;
  // a tap into the gap is swallowed — probed on LTE).
  const hub = await poll(page, (x) => x.ds.rop6State === 'mainmenu' && /^hub:\d+:/.test(x.ds.rop6Mainmenu || ''), 180000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  return hub;
}

/** A fresh phone context + CDP: optional network throttle, per-request wire accounting, SW-hit counting. */
async function freshPage(ctx, { net = null, cacheDisabled = true, init = [] } = {}) {
  const browser = ctx.context.browser();
  const context = await browser.newContext({ ...PHONE_CONTEXT_OPTIONS });
  for (const s of [PH3_INIT, ...init]) await context.addInitScript(s);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled });
  if (net) await cdp.send('Network.emulateNetworkConditions', NET[net]);
  const reqs = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    reqs.set(e.requestId, { url: e.request.url, enc: 0, wire: null, status: null, sw: false });
  });
  // [p6-INT6] aua x ph3 seam: record per-response SW service so the repeat bar can count true
  // network bytes (wireNet). CDP counts media-pipeline bytes as wire even when the SW serves
  // them from cache (the title BGM s471, ~3 MB, buffered by the <audio> element).
  cdp.on('Network.responseReceived', (e) => { const r = reqs.get(e.requestId); if (r) { r.status = e.response.status; r.sw = e.response.fromServiceWorker === true; } });
  cdp.on('Network.dataReceived', (e) => { const r = reqs.get(e.requestId); if (r) r.enc += e.encodedDataLength || e.dataLength || 0; });
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) r.wire = e.encodedDataLength; });
  // The page's CDP session does not see what a DEDICATED WORKER fetches (the decode worker's chunk
  // imports); Playwright's request events do. Requests Playwright saw that CDP did not are added.
  const pw = [];
  page.on('request', (r) => pw.push(r));
  let swServed = 0;
  const swUrls = [];
  page.on('response', (r) => {
    try {
      if (typeof r.fromServiceWorker === 'function' && r.fromServiceWorker()) { swServed += 1; swUrls.push(r.url()); }
    } catch { /* a response that will not answer never breaks accounting */ }
  });
  let pending = 0;
  page.on('request', () => { pending += 1; });
  page.on('requestfinished', () => { pending = Math.max(0, pending - 1); });
  page.on('requestfailed', () => { pending = Math.max(0, pending - 1); });
  const snap = () => {
    let wire = 0;
    let wireNet = 0;
    let n = 0;
    const by = { js: 0, data: 0 };
    const urls = [];
    for (const r of reqs.values()) {
      n += 1;
      urls.push(r.url);
      const b = r.wire !== null ? r.wire : r.enc;
      wire += b;
      if (!r.sw) wireNet += b; // [p6-INT6] aua x ph3 seam: bytes NOT served by the SW (true network)
      if (/\/src\/|\/b\//.test(r.url)) by.js += b; else by.data += b;
    }
    return { requests: n, wire, wireNet, js: by.js, data: by.data, urls, pwCount: pw.length };
  };
  const unseenByCdp = async (at) => {
    const left = new Map();
    for (const u of at.urls) left.set(u, (left.get(u) || 0) + 1);
    const extra = [];
    for (const r of pw.slice(0, at.pwCount)) {
      const k = left.get(r.url()) || 0;
      if (k > 0) left.set(r.url(), k - 1); else extra.push(r);
    }
    let bytes = 0;
    for (const r of extra) {
      try { const s = await r.sizes(); bytes += s.responseBodySize + s.responseHeadersSize; } catch { /* unfinished: body unknown */ }
    }
    return { requests: extra.length, bytes, paths: extra.map((r) => { try { return new URL(r.url()).pathname; } catch { return r.url(); } }) };
  };
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  let atTitle = null;
  await page.exposeFunction('__ph3Title', (t) => { if (!atTitle) atTitle = { t, ...snap() }; });
  return {
    context, page, cdp, reqs, snap, errs,
    atTitle: () => atTitle,
    unseenByCdp,
    pending: () => pending,
    swServed: () => ({ n: swServed, urls: [...swUrls] }),
    resetTitleMark: () => { atTitle = null; },
  };
}

const MB = (b) => Math.round((b / 1048576) * 100) / 100;

async function bootToTitle(fp, url, timeoutMs) {
  const t0 = Date.now();
  await fp.page.goto(url, { waitUntil: 'commit' });
  const o = await poll(fp.page, titlePainted, timeoutMs, `boot ${url} reaches the painted title`);
  // the in-page observer snapshotted the network AT the first painted title frame (binding call)
  for (let i = 0; i < 40 && !fp.atTitle(); i += 1) await fp.page.waitForTimeout(50);
  const at = fp.atTitle();
  assert.ok(at, 'the title observer fired');
  const worker = await fp.unseenByCdp(at);
  const sw = fp.swServed();
  return {
    wallMs: Date.now() - t0,
    titleMs: Math.round(at.t),
    requests: at.requests + worker.requests,
    wire: at.wire + worker.bytes,
    wireNet: at.wireNet + worker.bytes, // worker imports are direct fetches (never SW-counted here)
    js: at.js + worker.bytes,
    data: at.data,
    urls: at.urls,
    workerOnly: worker,
    swServed: sw.n,
    ds: o.ds,
  };
}

/** Sustained fetch quiet (bounded), so a server stop cannot strand an in-flight request. */
async function drain(fp, { quietMs = 1000, boundMs = 60000 } = {}) {
  const t0 = Date.now();
  let quietSince = fp.pending() === 0 ? t0 : null;
  for (;;) {
    if (fp.pending() === 0) {
      if (quietSince === null) quietSince = Date.now();
      if (Date.now() - quietSince >= quietMs) break;
    } else {
      quietSince = null;
    }
    if (Date.now() - t0 > boundMs) break;
    await fp.page.waitForTimeout(100);
  }
  return { pending: fp.pending(), drainMs: Date.now() - t0 };
}

/** A repeat boot on the SAME page (same context: SW + HTTP cache): delta accounting off the live snap. */
async function bootRepeat(fp, url, timeoutMs) {
  const pre = fp.snap();
  const preSw = fp.swServed().n;
  const preSwUrls = fp.swServed().urls.length;
  const t0 = Date.now();
  await fp.page.goto(url, { waitUntil: 'commit' });
  const o = await poll(fp.page, titlePainted, timeoutMs, `repeat boot ${url} reaches the painted title`);
  const post = fp.snap();
  return {
    wallMs: Date.now() - t0,
    titleMs: Math.round(o.now),
    requests: post.requests - pre.requests,
    wire: post.wire - pre.wire,
    wireNet: post.wireNet - pre.wireNet,
    js: post.js - pre.js,
    data: post.data - pre.data,
    urls: post.urls.slice(pre.urls.length),
    workerOnly: { requests: 0, bytes: 0, note: 'excluded on repeats (worker chunk imports come from the SW cache: ~1 KB of headers)' },
    swServed: fp.swServed().n - preSw,
    swUrls: fp.swServed().urls.slice(preSwUrls), // [p6-INT6] aua x ph3 seam: which repeat responses the SW served
    preSwN: preSwUrls, // the cumulative SW-url count before the repeat (re-slice after a wait)
    ds: o.ds,
  };
}

/** Wait (bounded) for a repeat-leg response the SW served. The BGM fetch starts AT title
 * paint, so its response event can land just after the title snapshot: poll the SW-url log
 * instead of trusting the at-paint slice. Only call when the request was seen (repeat.urls). */
async function waitForRepeatSwFile(fp, preSwN, name, timeoutMs) {
  const t0 = Date.now();
  for (;;) {
    if (hasFile(fp.swServed().urls.slice(preSwN), name)) return true;
    if (Date.now() - t0 > timeoutMs) return false;
    await fp.page.waitForTimeout(250);
  }
}

const hasFile = (urls, name) => urls.some((u) => {
  try { return new URL(u).pathname.endsWith(`/${name}`); } catch { return u.endsWith(`/${name}`); }
});

const shortBoot = (b) => ({
  titleMs: b.titleMs, requests: b.requests, wire: b.wire, wireMiB: MB(b.wire),
  wireNet: b.wireNet ?? null, wireNetMiB: b.wireNet == null ? null : MB(b.wireNet),
  js: b.js, data: b.data, swServed: b.swServed, workerOnly: b.workerOnly,
  defer: String(b.ds.rop6Ph2Load || '').match(/defer:(on|fast|off)[^:]*/) ? String(b.ds.rop6Ph2Load).match(/defer:(on|fast|off)[^:]*/)[0] : null,
  decode: b.ds.rop6Ph2Decode ?? null,
});

function tttCase(profile, { expectBeforeDefer, expectAfterDefer, bootTimeoutMs, timeoutMs }) {
  return {
    id: `rop6-ph3-ttt-${profile}`,
    title: `PH3 time-to-title on ${profile}: dev (unbundled + full manifest) vs dist (bundle + slim part) vs dist repeat (service worker) — bytes, requests, title time in one run`,
    layer: 'browser-live',
    tags: ['build', 'ph3', 'boot', 'rop6', 'game6'],
    timeoutMs,
    run: async (ctx) => {
      const { bundleFiles } = requireBundledDist();
      const devPort = await freePort();
      const distPort = await freePort();
      const devChild = await startServer('dev-server.mjs', 'PORT', devPort, '/');
      const distChild = await startServer('preview-pages.mjs', 'PAGES_PORT', distPort, '/roomofprey/');
      const devBase = `http://127.0.0.1:${devPort}`;
      const distBase = `http://127.0.0.1:${distPort}/roomofprey`;
      const fps = [];
      try {
        const beforeFp = await freshPage(ctx, { net: profile });
        fps.push(beforeFp);
        const before = await bootToTitle(beforeFp, `${devBase}/?game=6`, bootTimeoutMs);
        ctx.record({ case: `rop6-ph3-ttt-${profile}`, leg: 'before', ...shortBoot(before) });
        const afterFp = await freshPage(ctx, { net: profile });
        fps.push(afterFp);
        // V1 (?nosw=1): the worker never registers, so CDP counts the TRUE first-visit
        // network bytes (a racing worker's passthrough bodies are invisible to CDP).
        const after = await bootToTitle(afterFp, `${distBase}/?game=6&nosw=1`, bootTimeoutMs);
        ctx.record({ case: `rop6-ph3-ttt-${profile}`, leg: 'after', ...shortBoot(after) });
        // Warm the worker deterministically: register on the live page, fill the shell
        // unthrottled, boot V1b fully under the worker (runtime + wanted complete), fill.
        const regged = await afterFp.page.evaluate(async () => {
          await navigator.serviceWorker.register('./sw.js');
          const ready = await navigator.serviceWorker.ready;
          return !!ready.active;
        });
        assert.equal(regged, true, 'the worker registered on demand');
        await afterFp.cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await fillNow(afterFp.page);
        await waitForCached(afterFp.page, [...bundleFiles, 'manifest.boot.json'], 120000);
        await afterFp.page.goto(`${distBase}/?game=6`, { waitUntil: 'commit' });
        await poll(afterFp.page, titlePainted, 120000, 'the warm boot reaches the painted title');
        await fillNow(afterFp.page);
        await waitForCached(afterFp.page, [...bundleFiles, 'manifest.boot.json', 'xlsx', 'image46.png', 'image-index.json', 'image.png'], 180000);
        await afterFp.cdp.send('Network.emulateNetworkConditions', NET[profile]);
        await afterFp.cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
        const repeat = await bootRepeat(afterFp, `${distBase}/?game=6`, bootTimeoutMs);
        ctx.record({ case: `rop6-ph3-ttt-${profile}`, before: shortBoot(before), after: shortBoot(after), repeat: shortBoot(repeat) });
        assert.equal(after.swServed, 0, 'V1 measured with the worker off (?nosw=1 honored)');
        // The wiring proof: which manifest part each build fetched.
        assert.ok(hasFile(after.urls, 'manifest.boot.json'), 'the built boot fetches the slim part');
        assert.ok(!hasFile(after.urls, 'manifest.json'), 'the built boot never fetches the full record');
        assert.ok(hasFile(before.urls, 'manifest.json'), 'the dev boot fetches the full record');
        assert.ok(!hasFile(before.urls, 'manifest.boot.json'), 'the dev boot never touches the slim part');
        // Bytes + requests collapse.
        assert.ok(after.requests <= Math.floor(before.requests * 0.5) && after.requests < before.requests - 50, `requests collapse: ${before.requests} -> ${after.requests}`);
        assert.ok(after.requests < 60, `the built title path stays small (${after.requests} requests)`);
        assert.ok(after.wire <= Math.floor(before.wire * 0.55) && after.wire < before.wire - 4 * 1024 * 1024, `wire collapses: ${MB(before.wire)} -> ${MB(after.wire)} MiB`);
        assert.ok(after.js <= Math.floor(before.js * 0.45) && after.js < before.js - 2 * 1024 * 1024, `JS collapses: ${MB(before.js)} -> ${MB(after.js)} MiB`);
        assert.ok(after.titleMs < before.titleMs, `the title paints sooner: ${before.titleMs} -> ${after.titleMs} ms (page clock)`);
        // The adaptive deferral still reads the link through the slim part.
        assert.match(String(after.ds.rop6Ph2Load || ''), new RegExp(`defer:${expectAfterDefer}:`), `dist deferral ${expectAfterDefer} (${after.ds.rop6Ph2Load})`);
        assert.match(String(before.ds.rop6Ph2Load || ''), new RegExp(`defer:${expectBeforeDefer}:`), `dev deferral ${expectBeforeDefer} (${before.ds.rop6Ph2Load})`);
        // The repeat visit is served, not downloaded.
        // [p6-INT6] aua x ph3 seam: the title now plays its device-true BGM (s471.mp3, 3.9 MB;
        // TitleMenu::__Init T @0x1cf1b0, aua/V-AUA4) where ph3's tree was silent — the media
        // element buffers ~3 MB on every title boot. The SW serves it from cache (pinned
        // below), but CDP counts media-pipeline bytes as wire even when SW-served, so the
        // repeat bar counts true NETWORK bytes (wireNet: every non-SW response). Gross wire
        // still reports (shortBoot) for the before/after collapse math above, which is unchanged.
        assert.ok(repeat.wireNet < 250 * 1024, `repeat visit costs ~0 NETWORK wire (${repeat.wireNet} B net of ${repeat.wire} B gross)`);
        // The BGM pin waits: its response can land just after the title snapshot (INT6: seen live).
        // Conditional on the request (a refused BGM arms nothing — then wireNet alone proves the bar).
        if (hasFile(repeat.urls, 's471.mp3')) assert.ok(await waitForRepeatSwFile(afterFp, repeat.preSwN, 's471.mp3', 30000), 'the title BGM came from the service worker (cached, not network)');
        assert.ok(repeat.swServed >= 10, `the service worker served the repeat (${repeat.swServed} responses)`);
        assert.ok(repeat.titleMs < after.titleMs, `repeat title sooner than first: ${after.titleMs} -> ${repeat.titleMs} ms`);
        assert.deepEqual([...beforeFp.errs, ...afterFp.errs], [], 'no page/console errors across the three boots');
        return { profile, before: shortBoot(before), after: shortBoot(after), repeat: shortBoot(repeat) };
      } finally {
        for (const fp of fps) {
          try { await drain(fp); } catch { /* drain is best-effort; the context close below is the gate */ }
          try { await fp.context.close(); } catch { /* already closed */ }
        }
        await stopServer(devChild);
        await stopServer(distChild);
      }
    },
  };
}

export const cases = [
  tttCase('slow4g', { expectBeforeDefer: 'on', expectAfterDefer: 'on', bootTimeoutMs: 300000, timeoutMs: 600000 }),
  tttCase('fast3g', { expectBeforeDefer: 'on', expectAfterDefer: 'on', bootTimeoutMs: 300000, timeoutMs: 600000 }),
  tttCase('lte9m', { expectBeforeDefer: 'fast', expectAfterDefer: 'on', bootTimeoutMs: 120000, timeoutMs: 300000 }),
  {
    id: 'rop6-ph3-repeat-cache',
    title: 'PH3 repeat visit (LTE): after the idle fill the title boots from the service worker — bundle + data served, ~0 wire',
    layer: 'browser-live',
    tags: ['build', 'ph3', 'sw', 'rop6', 'game6'],
    timeoutMs: 300000,
    run: async (ctx) => {
      const { bundleFiles } = requireBundledDist();
      const distPort = await freePort();
      const distChild = await startServer('preview-pages.mjs', 'PAGES_PORT', distPort, '/roomofprey/');
      const distBase = `http://127.0.0.1:${distPort}/roomofprey`;
      const fps = [];
      try {
        const fp = await freshPage(ctx, { net: 'lte9m' });
        fps.push(fp);
        const first = await bootToTitle(fp, `${distBase}/?game=6`, 120000);
        const filled = await fillNow(fp.page);
        assert.ok(filled.hasWorker, `a service worker is registered (scope ${filled.scope})`);
        const cached = await waitForCached(fp.page, [...bundleFiles, 'manifest.boot.json', 'image46.png'], 120000);
        ctx.record({ case: 'rop6-ph3-repeat-cache-fill', cached });
        await fp.cdp.send('Network.setCacheDisabled', { cacheDisabled: false });
        const repeat = await bootRepeat(fp, `${distBase}/?game=6`, 120000);
        ctx.record({ case: 'rop6-ph3-repeat-cache', first: { ...shortBoot(first), wireNote: 'CDP-undercounted (worker racing, PH3-F2); true first-visit bytes: ttt V1 = 6,921,609 B' }, repeat: shortBoot(repeat) });
        // [p6-INT6] aua x ph3 seam: same as the ttt repeat above — the title BGM (s471) buffers
        // ~3 MB of SW-served media bytes that CDP counts as wire; the bar is true network bytes.
        assert.ok(repeat.wireNet < 250 * 1024, `repeat visit costs ~0 NETWORK wire (${repeat.wireNet} B net of ${repeat.wire} B gross)`);
        if (hasFile(repeat.urls, 's471.mp3')) assert.ok(await waitForRepeatSwFile(fp, repeat.preSwN, 's471.mp3', 30000), 'the title BGM came from the service worker (cached, not network)');
        assert.ok(repeat.swServed >= 15, `the service worker served the repeat (${repeat.swServed} responses)`);
        const swUrls = fp.swServed().urls;
        assert.ok(swUrls.some((u) => /\/b\/entry\.[A-Za-z0-9]+\.js$/.test(u)), 'the bundle itself came from the service worker');
        assert.ok(swUrls.some((u) => u.endsWith('/manifest.boot.json')), 'the slim part came from the service worker');
        assert.ok(repeat.titleMs < first.titleMs, `repeat title sooner than first: ${first.titleMs} -> ${repeat.titleMs} ms`);
        assert.deepEqual(fp.errs, [], 'no page/console errors across first + repeat');
        return { first: shortBoot(first), repeat: shortBoot(repeat) };
      } finally {
        for (const fp of fps) {
          try { await drain(fp); } catch { /* best-effort */ }
          try { await fp.context.close(); } catch { /* already closed */ }
        }
        await stopServer(distChild);
      }
    },
  },
  {
    id: 'rop6-ph3-offline',
    title: 'PH3 offline play (LTE): after one online visit + fill, the game boots to the title and enters the hub with the network cut — by touch',
    layer: 'browser-live',
    tags: ['build', 'ph3', 'sw', 'offline', 'rop6', 'game6'],
    timeoutMs: 600000,
    run: async (ctx) => {
      const { bundleFiles } = requireBundledDist();
      const distPort = await freePort();
      const distChild = await startServer('preview-pages.mjs', 'PAGES_PORT', distPort, '/roomofprey/');
      const distBase = `http://127.0.0.1:${distPort}/roomofprey`;
      const fps = [];
      try {
        const fp = await freshPage(ctx, { net: 'lte9m' });
        fps.push(fp);
        // Online leg (setup, not measurement), in two boots on the same page:
        //  A. production: title -> hub by touch. The first-run ScreenRate edge taps need the
        //     full production canvas (?inspect=1 shifts it: design x=13 maps off-viewport).
        //     The choice persists, so boot B skips ScreenRate.
        //  B. ?inspect=1 (the episode harness handles exist only in test mode): title tap ->
        //     hub directly -> episode tap -> entry-new -> first text (warms the hub set).
        const first = await bootToTitle(fp, `${distBase}/?game=6`, 120000);
        await titleToHub(fp.page);
        await fp.page.goto(`${distBase}/?game=6&inspect=1`, { waitUntil: 'commit' });
        await poll(fp.page, titlePainted, 120000, 'the inspect boot reaches the painted title');
        await titleToHub(fp.page);
        await tapDesign(fp.page, 247, 340, 300);
        await poll(fp.page, (x) => x.ds.rop6State === 'episode', 60000, 'the hub episode tap entered the episode screen');
        // The episode state sets before the episode view mounts its harness handle (over a
        // throttled link the mount lags by seconds): wait for the handle, like AV21's hub.
        await fp.page.waitForFunction(() => !!document.getElementById('rop6-shell')._rop6Episode, null, { timeout: 60000 });
        await dismissEntryGuide(fp.page, 'episode', { pointer: 'touch' });
        const arm = await fp.page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
        assert.equal(arm.started, true, 'entry-new arms the episode');
        await fp.page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
        const play = await poll(fp.page, (x) => x.ds.rop6State === 'play' && /text/.test(x.ds.rop6Waits || ''), 60000, 'entry-new reached the first text');
        ctx.record({ case: 'rop6-ph3-offline-online', first: { ...shortBoot(first), wireNote: 'CDP-undercounted (worker racing, PH3-F2); true first-visit bytes: ttt V1 = 6,921,609 B' }, block: play.ds.rop6Block });
        const filled = await fillNow(fp.page);
        assert.ok(filled.hasWorker, `a service worker is registered (scope ${filled.scope})`);
        const cached = await waitForCached(fp.page, [...bundleFiles, 'manifest.boot.json', 'image46.png', 'script000'], 180000);
        ctx.record({ case: 'rop6-ph3-offline-fill', cached });
        // Offline: cut the network, reload, play title -> hub by touch.
        await fp.context.setOffline(true);
        const t0 = Date.now();
        await fp.page.goto(`${distBase}/?game=6`, { waitUntil: 'commit' });
        const title = await poll(fp.page, titlePainted, 60000, 'the title paints with the network cut');
        assert.ok(!/refused/.test(String(title.ds.rop6State || '')), 'no refusal offline');
        await tapDesign(fp.page, 640, 384, 300);
        const hub = await poll(fp.page, (x) => x.ds.rop6State === 'mainmenu' || x.ds.rop6State === 'screenrate', 60000, 'the offline title tap leaves the title');
        if (hub.ds.rop6State === 'screenrate') {
          // A first-run store shows ScreenRate (its set-465 art is an image46 span: cached).
          await poll(fp.page, (x) => /^shown:31:.*:a100:.*:(ready|refused)$/.test(x.ds.rop6ScreenRate || ''), 60000, 'offline ScreenRate faded in');
          const cells = await screenRateCells(fp.page);
          const t1 = cells.m_pnlTouch_ScreenTypeBtn1;
          const td = cells.m_pnlTouch_DecisionBtn;
          await tapDesign(fp.page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
          await tapDesign(fp.page, Math.max(4, td.x + (td.w >> 1)), td.y + (td.h >> 1), 500);
          await poll(fp.page, (x) => x.ds.rop6State === 'mainmenu', 60000, 'the offline hub mounts after ScreenRate');
        }
        const ink = await fp.page.evaluate(() => {
          const canvas = document.getElementById('game');
          const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
          let lit = 0;
          for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
          return { lit, sampled: Math.ceil(data.length / 16) };
        });
        assert.ok(ink.lit > 1000, `the offline hub paints real ink (lit=${ink.lit}/${ink.sampled})`);
        ctx.record({ case: 'rop6-ph3-offline', offlineMs: Date.now() - t0, ink });
        await fp.context.setOffline(false);
        assert.deepEqual(fp.errs, [], 'no page/console errors across the online + offline legs');
        return { offlineMs: Date.now() - t0, ink };
      } finally {
        for (const fp of fps) {
          try { await fp.context.setOffline(false); } catch { /* already closed */ }
          try { await drain(fp); } catch { /* best-effort */ }
          try { await fp.context.close(); } catch { /* already closed */ }
        }
        await stopServer(distChild);
      }
    },
  },
  {
    id: 'rop6-ph3-sw-version',
    title: 'PH3 service worker versioning: cache names carry the stamped build id; deploying a new build purges the old build caches on activate',
    layer: 'browser-live',
    tags: ['build', 'ph3', 'sw', 'rop6', 'game6'],
    timeoutMs: 180000,
    run: async (ctx) => {
      const { bundleFiles } = requireBundledDist();
      const swPath = path.join(ROOT, 'dist', 'sw.js');
      const swSrc = fs.readFileSync(swPath, 'utf-8');
      const buildA = (swSrc.match(/const BUILD_ID = '([0-9a-f]{12})'/) || [])[1];
      assert.ok(buildA, 'dist/sw.js carries a stamped 12-hex build id');
      // The "next deploy": the same worker with a flipped build id (precache names are
      // content-hashed, so the list is unchanged). Restored in the finally below.
      const flip = buildA.slice(-1) === '0' ? '1' : '0';
      const buildB = buildA.slice(0, -1) + flip;
      const distPort = await freePort();
      const distChild = await startServer('preview-pages.mjs', 'PAGES_PORT', distPort, '/roomofprey/');
      const distBase = `http://127.0.0.1:${distPort}/roomofprey`;
      const fps = [];
      try {
        const fp = await freshPage(ctx, {});
        fps.push(fp);
        await fp.page.goto(`${distBase}/?game=6`, { waitUntil: 'commit' });
        await poll(fp.page, titlePainted, 60000, 'the built boot reaches the painted title');
        await fillNow(fp.page);
        await waitForCached(fp.page, [...bundleFiles, 'manifest.boot.json', 'image46.png'], 120000);
        const keys1 = await fp.page.evaluate(() => caches.keys());
        assert.ok(keys1.includes(`rop-ph3-shell-${buildA}`), `shell cache carries the build id (${keys1.join(',')})`);
        assert.ok(keys1.includes(`rop-ph3-data-${buildA}`), `data cache carries the build id (${keys1.join(',')})`);
        await drain(fp);
        // Deploy build B: the navigation update check installs it, skipWaiting activates it,
        // and the activate purges every rop-ph3-* cache that is not B's.
        fs.writeFileSync(swPath, swSrc.replace(buildA, buildB), 'utf-8');
        await fp.page.goto(`${distBase}/?game=6`, { waitUntil: 'commit' });
        await poll(fp.page, titlePainted, 60000, 'the title paints under the new build');
        // The update installs + activates B, which purges every rop-ph3-* cache that is not B's.
        // (That boot's own fetches still rode A, so B has only its precache at first.)
        // Wait for the purge first, so the fill message provably reaches B, not A.
        const tp = Date.now();
        for (;;) {
          const keys = await fp.page.evaluate(() => caches.keys());
          if (!keys.some((k) => k.startsWith('rop-ph3-') && !k.endsWith(buildB))) break;
          assert.ok(Date.now() - tp < 60000, `the update purged the old build caches (keys: ${keys.join(',')})`);
          await fp.page.waitForTimeout(500);
        }
        await fillNow(fp.page);
        const t0 = Date.now();
        let keys2 = [];
        for (;;) {
          keys2 = await fp.page.evaluate(() => caches.keys());
          const stale = keys2.filter((k) => k.startsWith('rop-ph3-') && !k.endsWith(buildB));
          if (stale.length === 0 && keys2.includes(`rop-ph3-shell-${buildB}`)) break;
          assert.ok(Date.now() - t0 < 60000, `B filled its shell after the update (keys: ${keys2.join(',')})`);
          await fp.page.waitForTimeout(500);
        }
        // A second boot, fully under B's control from the first fetch: B serves and caches it.
        await fp.page.goto(`${distBase}/?game=6`, { waitUntil: 'commit' });
        await poll(fp.page, titlePainted, 60000, 'the title paints on the second boot under B');
        const t1 = Date.now();
        let keys3 = [];
        for (;;) {
          keys3 = await fp.page.evaluate(() => caches.keys());
          const stale = keys3.filter((k) => k.startsWith('rop-ph3-') && !k.endsWith(buildB));
          if (stale.length === 0 && keys3.includes(`rop-ph3-data-${buildB}`)) break;
          assert.ok(Date.now() - t1 < 60000, `B serves the second boot into its data cache (keys: ${keys3.join(',')})`);
          await fp.page.waitForTimeout(500);
        }
        ctx.record({ case: 'rop6-ph3-sw-version', buildA, buildB, before: keys1, updated: keys2, secondBoot: keys3 });
        assert.deepEqual(fp.errs, [], 'no page/console errors across the version cycle');
        return { buildA, buildB, purged: keys1.filter((k) => k.startsWith('rop-ph3-')) };
      } finally {
        try { fs.writeFileSync(swPath, swSrc, 'utf-8'); } catch { /* restore is best-effort; the file is a gitignored build output */ }
        for (const fp of fps) {
          try { await drain(fp); } catch { /* best-effort */ }
          try { await fp.context.close(); } catch { /* already closed */ }
        }
        await stopServer(distChild);
      }
    },
  },
  {
    id: 'rop6-ph3-packs-smoke',
    title: 'PH3 every pack still boots from the built bundle: the bare URL shows the series chooser (whose pack-1 card boots pack 1) and packs 1-5 reach their title markers with paint and no errors',
    layer: 'browser-live',
    tags: ['build', 'ph3', 'smoke', 'packs'],
    timeoutMs: 300000,
    run: async (ctx) => {
      requireBundledDist();
      const distPort = await freePort();
      const distChild = await startServer('preview-pages.mjs', 'PAGES_PORT', distPort, '/roomofprey/');
      const distBase = `http://127.0.0.1:${distPort}/roomofprey`;
      const browser = ctx.context.browser();
      const context = await browser.newContext({ ...PHONE_CONTEXT_OPTIONS });
      const failures = [];
      const summary = {};
      try {
        const boots = [
          { q: '', pack: 'default' },
          { q: '?game=1', pack: '1' },
          { q: '?game=2', pack: '2' },
          { q: '?game=3', pack: '3' },
          { q: '?game=4', pack: '4' },
          { q: '?game=5', pack: '5' },
        ];
        for (const { q, pack } of boots) {
          const page = await context.newPage();
          page.on('response', (r) => {
            if (r.status() < 400) return;
            // Pre-existing, identical on the dev server (probed): pack 3 asks for
            // assets3/particles.json, which is not staged. Not this track's.
            if (pack === '3' && r.url().endsWith('/assets3/particles.json')) return;
            failures.push(`${pack}: HTTP ${r.status()} ${r.url().slice(-80)}`);
          });
          page.on('pageerror', (err) => failures.push(`${pack}: pageerror:${String(err && err.message ? err.message : err).slice(0, 120)}`));
          page.on('console', (m) => {
            if (m.type() !== 'error') return;
            let loc = '';
            try { loc = (m.location() && m.location().url) || ''; } catch { loc = ''; }
            if (pack === '3' && (loc.endsWith('/assets3/particles.json') || /particles\.json/.test(m.text()))) return;
            failures.push(`${pack}: console:${String(m.text()).slice(0, 120)}`);
          });
          await page.goto(`${distBase}/${q}`, { waitUntil: 'commit' });
          const t0 = Date.now();
          let settled = null;
          for (;;) {
            // [p6-PH3B] the bare URL is the series chooser (entry bundle), not
            // a game boot: six cards, no canvas ink expected.
            settled = pack === 'default' ? await page.evaluate(() => {
              const cards = [...document.querySelectorAll('#series-select .series-card')];
              const res = (performance.getEntriesByType('resource') || []).map((r) => String(r.name));
              return {
                select: document.documentElement.getAttribute('data-series-select'),
                cards: cards.map((a) => a.getAttribute('data-game')),
                hrefs: cards.map((a) => a.getAttribute('href')),
                title: document.getElementById('series-select-title')?.textContent ?? null,
                bundle: res.some((u) => /\/b\/entry\.[A-Za-z0-9]+\.js$/.test(u)),
                fromSrc: res.some((u) => /\/src\//.test(u)),
              };
            }) : await page.evaluate(() => {
              const c = document.getElementById('game');
              const d = c ? { ...c.dataset } : {};
              const start = document.getElementById('btn-start');
              let lit = -1;
              try {
                const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                lit = 0;
                for (let i = 0; i < data.length; i += 64) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
              } catch { lit = -1; }
              return {
                pack: document.documentElement.getAttribute('data-pack'),
                startDisabled: start ? start.disabled : null,
                lit,
                rop2State: d.rop2State ?? null,
                rop3State: d.rop3State ?? null,
                rop4State: d.rop4State ?? null,
                rop4Phase: d.rop4Phase ?? null,
                rop5State: d.rop5State ?? null,
                rop5Title: d.rop5Title ?? null,
              };
            });
            const done = pack === 'default' ? settled.select === '1' && settled.cards.length === 6 && settled.bundle === true
              : pack === '1' ? settled.startDisabled === false && settled.lit > 500
              : pack === '2' ? settled.rop2State !== null && settled.lit > 500
              : pack === '3' ? settled.rop3State === 'title' && settled.lit > 500
              : pack === '4' ? settled.rop4State === 'title' && settled.rop4Phase === 'splash'
              : settled.rop5State !== null && settled.lit > 500;
            if (done || Date.now() - t0 > 45000) break;
            await page.waitForTimeout(500);
          }
          summary[pack] = { ...settled, ms: Date.now() - t0 };
          if (pack === 'default') {
            assert.equal(settled.select, '1', 'default: the chooser mounts (html[data-series-select])');
            assert.deepEqual(settled.cards, ['1', '2', '3', '4', '5', '6'], 'default: six series cards in order');
            assert.ok(settled.hrefs.every((h) => /^\?game=[1-6]$/.test(h || '')), `default: every card links ?game=N (${settled.hrefs.join(',')})`);
            assert.equal(settled.bundle, true, 'default: the chooser ran from the entry bundle (/b/entry.*.js requested)');
            assert.equal(settled.fromSrc, false, 'default: ...not from the wholesale src/');
            // The chooser's pack-1 card navigates to a real pack-1 boot from the bundle.
            await page.click('#series-select .series-card[data-game="1"]');
            const t1 = Date.now();
            let booted = null;
            for (;;) {
              booted = await page.evaluate(() => {
                const c = document.getElementById('game');
                const start = document.getElementById('btn-start');
                let lit = -1;
                try {
                  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
                  lit = 0;
                  for (let i = 0; i < data.length; i += 64) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
                } catch { lit = -1; }
                return { startDisabled: start ? start.disabled : null, lit };
              });
              if ((booted.startDisabled === false && booted.lit > 500) || Date.now() - t1 > 45000) break;
              await page.waitForTimeout(500);
            }
            summary['default>1'] = { ...booted, ms: Date.now() - t1 };
            assert.equal(booted.startDisabled, false, 'default>1: the pack-1 card boots pack 1 (start button enables)');
            assert.ok(booted.lit > 500, `default>1: the pack-1 title paints (lit=${booted.lit})`);
          } else if (pack === '1') {
            assert.equal(settled.startDisabled, false, 'pack 1: the start button enables (title up)');
            assert.ok(settled.lit > 500, `pack 1: the title paints (lit=${settled.lit})`);
          } else if (pack === '2') {
            assert.ok(settled.rop2State !== null, 'pack 2: the boot oracle publishes');
            assert.ok(settled.lit > 500, `pack 2: the title paints (lit=${settled.lit})`);
          } else if (pack === '3') {
            assert.equal(settled.rop3State, 'title', 'pack 3: title state');
            assert.ok(settled.lit > 500, `pack 3: the title paints (lit=${settled.lit})`);
          } else if (pack === '4') {
            assert.equal(settled.rop4State, 'title', 'pack 4: title state (dev-identical splash)');
            assert.equal(settled.rop4Phase, 'splash', 'pack 4: splash phase (dev-identical)');
          } else {
            assert.ok(settled.rop5State !== null, 'pack 5: the boot oracle publishes');
            assert.ok(settled.lit > 500, `pack 5: the title paints (lit=${settled.lit})`);
          }
          await page.close();
        }
        ctx.record({ case: 'rop6-ph3-packs-smoke', summary });
        assert.deepEqual(failures, [], 'no HTTP failures / pageerrors / console errors across packs 1-5 (pack 3 particles.json excepted: pre-existing, dev-identical)');
        return summary;
      } finally {
        try { await context.close(); } catch { /* already closed */ }
        await stopServer(distChild);
      }
    },
  },
];

/** Ask the active worker to fill now (the idle timer would do it on its own). */
function fillNow(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sw = reg && (reg.active || reg.waiting || reg.installing);
    if (sw) sw.postMessage('rop3-fill-now');
    return { hasWorker: !!sw, scope: reg ? reg.scope : null };
  });
}

/** Poll Cache Storage until every needle substring matches a cached URL (or timeout). */
async function waitForCached(page, needles, timeoutMs) {
  const t0 = Date.now();
  let last = null;
  for (;;) {
    last = await page.evaluate(async () => {
      const keys = await caches.keys();
      const urls = [];
      for (const k of keys) {
        const c = await caches.open(k);
        for (const r of await c.keys()) urls.push(r.url);
      }
      return { keys, urls };
    });
    const missing = needles.filter((n) => !last.urls.some((u) => u.includes(n)));
    if (missing.length === 0) return { keys: last.keys, cached: last.urls.length, waitedMs: Date.now() - t0 };
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`cache-fill timeout: missing ${JSON.stringify(missing)} after ${last.urls.length} cached (keys: ${last.keys.join(',')})`);
    }
    await page.waitForTimeout(1000);
  }
}
