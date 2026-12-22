/** RoP6 (회색도시 2) PH2 phone boot-reality cases (record .analysis/rop6/audit/PH2-boot-reality.md).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ph-cases.mjs node scripts/qa-headless.mjs --filter rop6-ph- --workers 1
 *
 *  Every case runs the PHONE profile (390x844 @3, isMobile, hasTouch, Android Chrome UA) in PRODUCTION mode
 *  (?game=6, no ?inspect) and every player action is a real touchscreen tap. Before/after comparisons boot
 *  BOTH builds in the SAME run, back to back, each in a fresh browser context with the HTTP cache disabled:
 *  "before" = ?rop6load=legacy (the pre-PH2 loader: whole containers, main-thread LZMA, script before the
 *  title), "after" = the default PH2 path. Assertions compare the two runs with each other, never against an
 *  absolute time a loaded machine could miss; byte counts are deterministic and compared as bytes.
 *  CDP CPU throttling does NOT reach dedicated workers (measured, PH2 record §3), so the time-to-title A/B
 *  runs at 1x CPU (main thread and worker at the same speed; only the network is throttled), while the
 *  long-task case throttles the main thread 4x — a main-thread metric the worker's speed cannot flatter.
 *  Observation = the canvas dataset oracle + CDP Network events + a PerformanceObserver('longtask').
 */
import assert from 'node:assert/strict';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

export const PHONE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** DevTools/Lighthouse presets (PH1 §2): identical bandwidth, only the round trip differs. */
const NET = {
  slow4g: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
  fast3g: { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
};

/** In-page instruments, installed before any app script: long tasks + the first painted title frame. */
const PH_INIT = `(() => {
  if (window.__ph2) return;
  const ph = window.__ph2 = { lt: [], titleAt: null, ltErr: null };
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
        if (typeof window.__ph2Title === 'function') window.__ph2Title(ph.titleAt);
      }
    };
    mo = new MutationObserver(check);
    mo.observe(c, { attributes: true, attributeFilter: ['data-rop6-state', 'data-rop6-paint'] });
    check();
    return true;
  };
  if (!arm()) document.addEventListener('DOMContentLoaded', arm, { once: true });
})();`;

const STORAGE_DENIED = `(() => {
  const deny = () => { throw new DOMException('The operation is insecure.', 'SecurityError'); };
  for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) {
    try { Object.defineProperty(window, k, { configurable: true, get: deny }); } catch (e) { /* noop */ }
  }
})();`;

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    const r = canvas ? canvas.getBoundingClientRect() : null;
    return { ds: d, box: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null, now: performance.now() };
  });
}

async function poll(page, pred, timeoutMs, describe, stepMs = 150) {
  const t0 = Date.now();
  let last = null;
  for (;;) {
    last = await oracle(page);
    if (pred(last)) return last;
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`poll-timeout: ${describe} :: state=${last.ds.rop6State} paint=${last.ds.rop6Paint || '-'} hold=${last.ds.rop6Ph2Hold || '-'} play=${(last.ds.rop6Play || '-').slice(0, 80)} waits=${last.ds.rop6Waits || '-'}`);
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

/** ScreenRate cells read from the SHIPPED form 31 (gameui.png /1/30 + /0) in the page (PP's method). */
async function screenRateCells(page) {
  return page.evaluate(async () => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const srm = await import('/src/packs/rop6/ui/screen-rate.js');
    const bytes = new Uint8Array(await (await fetch('/assets6/containers/gameui.png')).arrayBuffer());
    const parsed = ftt.parseFttContainer(bytes, { name: 'gameui.png' });
    const kids = [];
    const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
    walk(parsed.entries);
    const dec = new Map();
    for (const k of kids) dec.set(k.path, ftt.decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
    const mount = srm.mountRoP6ScreenRate(dec.get('/1/30'), dec.get('/0'), {});
    if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

/** HARNESS-ONLY seed (RB long-session / PP mint shape): a map-20 save
 *  envelope (epi 0, D-tail Map leg {20,-1}, position block 20000) written
 *  through the page's own save.js into the LIVE store (the memory session on
 *  a denied profile). [p6-INT4] INT4b: the within-session Continue proof
 *  seeds it ON THE EPISODE SCREEN — after the title-tap login persist and
 *  the ScreenRate-decision saveOpt (both rewrite the envelope with the
 *  boot-fresh loop switch), before the entry-continue tap, whose wiring
 *  re-reads the envelope per verb (no later incidental save exists — probed).
 *  The hub twin cannot serve here: it mounts once, gated by the envelope it
 *  reads at mount. */
async function seedContinueMap20(page) {
  await page.evaluate(async () => {
    const save = await import('/src/packs/rop6/core/save.js');
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0);
    const vm = new TextEncoder().encode(JSON.stringify({ block: 20000, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(window.localStorage, gs, vm, Date.now(), { map: { id: 20, sub: -1 } });
  });
}

/** Title -> (first-run ScreenRate: type 1 + Decision) -> hub, all by touch. [p6-INT4] INT4b. */
async function titleToHub(page) {
  await tapDesign(page, 640, 384, 300);
  let o = await poll(page, (x) => x.ds.rop6State === 'screenrate' || x.ds.rop6State === 'mainmenu', 180000, 'the title tap leaves the title');
  if (o.ds.rop6State === 'screenrate') {
    await poll(page, (x) => /^shown:31:.*:a100:.*:(ready|refused)$/.test(x.ds.rop6ScreenRate || ''), 180000, 'ScreenRate faded in');
    const cells = await screenRateCells(page);
    const t1 = cells.m_pnlTouch_ScreenTypeBtn1;
    const td = cells.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(page, Math.max(4, td.x + (td.w >> 1)), td.y + (td.h >> 1), 500);
  }
  o = await poll(page, (x) => x.ds.rop6State === 'mainmenu', 180000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  return o;
}

/** HARNESS-ONLY (the device holds every field record resident from boot —
 *  cSlm::LoadResourceData @0x1af740; the port preloads on demand): resolve
 *  the map's record through the shipped index + the app's own resolver and
 *  register it with the live loop — exactly what the boot warm does for a
 *  stored save's map (RS), which a post-boot seed cannot use. [p6-INT4] INT4b. */
async function preloadMapRecord(page, id) {
  const r = await page.evaluate(async (mapId) => {
    const field = await import('/src/packs/rop6/render/field.js');
    const idx = new Uint8Array(await (await fetch('/assets6/blobs/slm.png/0.bin')).arrayBuffer());
    const f = field.createRoP6SlmResolver(idx).fileOf(mapId);
    if (f.refusal) return { refusal: f.refusal };
    const rec = new Uint8Array(await (await fetch(`/assets6/${f.path}`)).arrayBuffer());
    const out = document.getElementById('rop6-shell')._rop6Host.play.preloadFieldBytes(rec, mapId);
    return { file: f.file, ...out };
  }, id);
  assert.equal(r.refusal ?? null, null, `map ${id} record resolves + preloads (${r.refusal || ''})`);
  assert.equal(r.resident, true, `map ${id} is resident`);
  return r;
}

/** Hub -> the episode screen by touch (the episode twin). [p6-INT4] INT4b. */
async function hubToEpisode(page) {
  let ep = null;
  for (let i = 0; i < 120 && !ep; i += 1) {
    await tapDesign(page, 247, 340, 0);
    try { ep = await poll(page, (x) => x.ds.rop6State === 'episode', 1500, 'episode screen', 100); } catch { ep = null; }
  }
  assert.ok(ep, 'the episode twin opens the episode screen by touch');
  await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
  return ep;
}

/** The anchored episode entry-continue twin (m_pnlTouch_ContinueBtn @0x1050:
 *  493,418,299,95 -> centre 642,465) by touch -> play. [p6-INT4] INT4b. */
async function episodeContinue(page) {
  let pl = null;
  for (let i = 0; i < 6 && !pl; i += 1) {
    await tapDesign(page, 642, 465, 0);
    try { pl = await poll(page, (x) => x.ds.rop6State === 'play', 8000, 'episode continue enters play', 100); } catch { pl = null; }
  }
  assert.ok(pl, 'Continue enters play by touch');
  return pl;
}

/** [p6-INT4] INT4b: every save on a memory session lands session-only (saved:true, persistent:false, refusal storage-denied). */
async function assertSessionOnlySaves(page, label) {
  const r = await page.evaluate(() => {
    const p = document.getElementById('rop6-shell')._rop6Host.play;
    return { auto: p.autosave({ auto: true }), exp: p.doSave({ via: 'ph2-case' }) };
  });
  for (const [name, s] of [['autosave', r.auto], ['explicit', r.exp]]) {
    assert.equal(s.saved, true, `${label} ${name}: the save LANDED (in memory — the player keeps playing)`);
    assert.equal(s.persistent, false, `${label} ${name}: ...but only for this session`);
    assert.equal(s.refusal, 'storage-denied', `${label} ${name}: the session refusal is named`);
  }
  return r;
}

/** Title -> (first-run ScreenRate: type 1 + Decision) -> hub -> episode twin -> entry-new -> first text, all by touch. */
async function titleToFirstText(page) {
  await tapDesign(page, 640, 384, 300);
  let o = await poll(page, (x) => x.ds.rop6State === 'screenrate' || x.ds.rop6State === 'mainmenu', 180000, 'the title tap leaves the title');
  if (o.ds.rop6State === 'screenrate') {
    // interactive once its fade reached alpha 100 and the set-465 art settled (`shown:31:..:a100:..:ready`)
    await poll(page, (x) => /^shown:31:.*:a100:.*:(ready|refused)$/.test(x.ds.rop6ScreenRate || ''), 180000, 'ScreenRate faded in');
    const cells = await screenRateCells(page);
    const t1 = cells.m_pnlTouch_ScreenTypeBtn1;
    const td = cells.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    // Decision spans design x -154..180: only its on-screen part is tappable (PH1 §8.4)
    await tapDesign(page, Math.max(4, td.x + (td.w >> 1)), td.y + (td.h >> 1), 500);
  }
  o = await poll(page, (x) => x.ds.rop6State === 'mainmenu', 180000, 'the hub mounts');
  const hubAt = o.now;
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  let ep = null;
  for (let i = 0; i < 120 && !ep; i += 1) {
    await tapDesign(page, 247, 340, 0);
    try { ep = await poll(page, (x) => x.ds.rop6State === 'episode', 1500, 'episode screen', 100); } catch { ep = null; }
  }
  assert.ok(ep, 'the episode twin opens the episode screen by touch');
  await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
  let pl = null;
  for (let i = 0; i < 120 && !pl; i += 1) {
    await tapDesign(page, 641, 361, 0);
    try { pl = await poll(page, (x) => x.ds.rop6State === 'play' && /text/.test(x.ds.rop6Waits || ''), 2000, 'first text', 100); } catch { pl = null; }
  }
  assert.ok(pl, 'entry-new starts New Game by touch and its first line waits for a tap');
  return { hubAt, play: pl };
}

/** A fresh phone context + CDP: cache off, optional CPU/network throttle, per-request wire accounting. */
async function freshPage(ctx, { cpu = 1, net = null, init = [] } = {}) {
  const browser = ctx.context.browser();
  const context = await browser.newContext({ ...PHONE_CONTEXT_OPTIONS });
  for (const s of [PH_INIT, ...init]) await context.addInitScript(s);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (net) await cdp.send('Network.emulateNetworkConditions', NET[net]);
  const reqs = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    reqs.set(e.requestId, { url: e.request.url, range: e.request.headers.Range || e.request.headers.range || null, enc: 0, wire: null, status: null });
  });
  cdp.on('Network.responseReceived', (e) => { const r = reqs.get(e.requestId); if (r) r.status = e.response.status; });
  cdp.on('Network.dataReceived', (e) => { const r = reqs.get(e.requestId); if (r) r.enc += e.encodedDataLength || e.dataLength || 0; });
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) r.wire = e.encodedDataLength; });
  // The page's CDP session does not see what a DEDICATED WORKER fetches (the decode worker's own module imports);
  // Playwright's request events do. Requests Playwright saw that the CDP session did not are added (sizes()).
  const pw = [];
  page.on('request', (r) => pw.push(r));
  const snap = () => {
    let wire = 0;
    let n = 0;
    const by = { js: 0, data: 0 };
    const urls = [];
    for (const r of reqs.values()) {
      n += 1;
      urls.push(r.url);
      const b = r.wire !== null ? r.wire : r.enc;
      wire += b;
      if (/\/src\//.test(r.url)) by.js += b; else by.data += b;
    }
    return { requests: n, wire, js: by.js, data: by.data, urls, pwCount: pw.length };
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
    return { requests: extra.length, bytes, paths: extra.map((r) => new URL(r.url()).pathname) };
  };
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  let atTitle = null;
  await page.exposeFunction('__ph2Title', (t) => { if (!atTitle) atTitle = { t, ...snap() }; });
  return { context, page, cdp, reqs, snap, errs, atTitle: () => atTitle, unseenByCdp };
}

const MB = (b) => Math.round((b / 1048576) * 100) / 100;

async function bootToTitle(fp, baseUrl, query, timeoutMs) {
  const t0 = Date.now();
  await fp.page.goto(`${baseUrl}/?game=6${query}`, { waitUntil: 'commit' });
  const o = await poll(fp.page, titlePainted, timeoutMs, `boot${query} reaches the painted title`, 250);
  // the in-page observer snapshotted the network AT the first painted title frame (binding call)
  for (let i = 0; i < 40 && !fp.atTitle(); i += 1) await fp.page.waitForTimeout(50);
  const at = fp.atTitle();
  assert.ok(at, 'the title observer fired');
  const worker = await fp.unseenByCdp(at);
  return {
    wallMs: Date.now() - t0,
    titleMs: Math.round(at.t),
    requests: at.requests + worker.requests,
    wire: at.wire + worker.bytes,
    js: at.js + worker.bytes,
    data: at.data,
    workerOnly: worker,
    ds: o.ds,
  };
}

// ---------------------------------------------------------------------------
// (a) storage denied: boots, plays the first scene by touch, says saves end with the session
// ---------------------------------------------------------------------------

const rop6PhStorageDeniedPlay = {
  id: 'rop6-ph-storage-denied-play',
  title: 'PH2 (a) [p6-INT4] INT4b: localStorage/sessionStorage/indexedDB all throw SecurityError — the phone boot still paints the title, shows the session-only notice without eating touches, raises the RB storage-denied notice LOUDLY, New Game plays its first scene by touch with session-only saves (saved:true, persistent:false, refusal storage-denied), and Continue works within the session (a seeded save continues by touch)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ph2', 'storage'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await page.addInitScript(STORAGE_DENIED);
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    const t = await poll(page, titlePainted, 180000, 'storage-denied boot paints the title');
    assert.equal(t.ds.rop6Ph2Store, 'memory:denied:SecurityError', 'the denied store was replaced by the in-memory store');
    assert.equal(t.ds.rop6Ph2Notice, 'shown', 'the notice is up on the title');
    assert.equal(t.ds.rop6Notice, 'storage-denied', 'the RB storage-denied notice is up LOUDLY beside it');
    assert.match(String(t.ds.rop6Storage || ''), /^memory:storage-denied:w\d+\/f0$/, 'a memory session, loud');
    const lit = await page.evaluate(() => {
      const c = document.getElementById('game');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 30) n += 1;
      return n;
    });
    assert.ok(lit > 0, `the title is painted, not black (${lit} lit samples)`);
    const notice = await page.evaluate(() => {
      const n = document.getElementById('rop6-ph2-notice');
      const c = document.getElementById('game').getBoundingClientRect();
      const r = n.getBoundingClientRect();
      const mid = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
      const top = document.elementFromPoint(c.x + c.width / 2, r.y + r.height / 2);
      return { text: n.textContent, pe: getComputedStyle(n).pointerEvents, h: Math.round(r.height), mid: mid && mid.id, underTop: top && top.id };
    });
    assert.equal(notice.pe, 'none', 'the notice never eats a touch');
    assert.equal(notice.underTop, 'game', 'a touch ON the notice still reaches the canvas');
    assert.ok(notice.text.includes('이번 접속 동안만 저장됩니다') && notice.h > 0, `PG6-23: the notice shows unified Korean copy (${notice.text})`);
    const { play } = await titleToFirstText(page);
    assert.equal(play.ds.rop6State, 'play');
    // the scene plays by touch: tap the text on until the block or the line changes
    const start = `${play.ds.rop6Block}|${play.ds.rop6Text || ''}`;
    let moved = null;
    for (let i = 0; i < 25 && !moved; i += 1) {
      await tapDesign(page, 640, 384, 700);
      const o = await oracle(page);
      if (`${o.ds.rop6Block}|${o.ds.rop6Text || ''}` !== start) moved = o;
    }
    assert.ok(moved, `the first scene advances by touch (still at ${start.slice(0, 60)})`);
    const mem = await page.evaluate(() => {
      const s = window.localStorage;
      return { memory: !!(s && s.rop6Ph2Memory), keys: s ? Array.from({ length: s.length }, (_, i) => s.key(i)) : [] };
    });
    assert.equal(mem.memory, true, 'window.localStorage is the in-memory store');
    assert.ok(mem.keys.some((k) => /^roomofprey6\./.test(k)), `the game saved into it (${mem.keys.join(',')})`);
    await assertSessionOnlySaves(page, 'newgame');
    const end = await oracle(page);
    assert.notEqual(end.ds.rop6State, 'refused');
    assert.equal(end.ds.rop6Notice, 'storage-denied', 'the RB notice stays up in play');
    // Page 2 (a fresh denied context): Continue works WITHIN the session —
    // a map-20 save seeded into the memory store on the episode screen is
    // resumed by the entry-continue twin by touch (the mode-4 leg,
    // StartGame(0,0,epi,-1) -> Load; no reload: the memory session would not
    // survive one, by design). Map 20 is unreachable from a fresh boot, so
    // playing there proves the memory save was continued.
    const fp = await freshPage(ctx, { init: [STORAGE_DENIED] });
    let cont;
    try {
      await fp.page.goto(`${ctx.baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
      await poll(fp.page, titlePainted, 180000, 'continue page paints the title');
      await titleToHub(fp.page);
      await hubToEpisode(fp.page);
      await seedContinueMap20(fp.page);
      const pre = await preloadMapRecord(fp.page, 20);
      assert.equal(pre.band, 20000, `the preloaded record arms band 20000 (${pre.file})`);
      const pl = await episodeContinue(fp.page);
      assert.match(String(pl.ds.rop6ResumeLane || ''), /^restored:20/, `the device continue restored the seeded map-20 tail (${pl.ds.rop6ResumeLane})`);
      assert.equal(String(pl.ds.rop6Block), '20000', 'play resumed at the saved map band (a fresh boot starts at 2009)');
      assert.equal(String(pl.ds.rop6ContinueEpi || ''), '0', 'the entry wiring read the seeded episode');
      const swapped = await poll(fp.page, (x) => x.ds.rop6State === 'play' && String(x.ds.rop6Swap || '') === '20:20000', 15000, 'ShowField(20) + band 20000 publish');
      assert.equal(String(swapped.ds.rop6Block), '20000', 'still on the saved map band when the swap publishes');
      const cstart = `${pl.ds.rop6Block}|${pl.ds.rop6Text || ''}`;
      let cmoved = null;
      for (let i = 0; i < 25 && !cmoved; i += 1) {
        await tapDesign(fp.page, 640, 384, 700);
        const co = await oracle(fp.page);
        if (`${co.ds.rop6Block}|${co.ds.rop6Text || ''}` !== cstart) cmoved = co;
      }
      assert.ok(cmoved, `the continued scene advances by touch (still at ${cstart.slice(0, 60)})`);
      await assertSessionOnlySaves(fp.page, 'continue');
      const cend = await oracle(fp.page);
      assert.equal(cend.ds.rop6Notice, 'storage-denied', 'the RB notice stays up after Continue');
      assert.deepEqual(fp.errs, [], 'no page errors on the continue page');
      cont = { block: pl.ds.rop6Block, lane: pl.ds.rop6ResumeLane, movedTo: cmoved.ds.rop6Block };
    } finally {
      await fp.context.close();
    }
    ctx.record({ case: 'rop6-ph-storage-denied-play', store: t.ds.rop6Ph2Store, lit, notice, keys: mem.keys, block: end.ds.rop6Block, save: end.ds.rop6Save || null, cont });
    return { store: t.ds.rop6Ph2Store, litSamples: lit, firstBlock: play.ds.rop6Block, movedTo: moved.ds.rop6Block, savedKeys: mem.keys, notice: end.ds.rop6Ph2Notice, cont };
  },
};

const rop6PhStorageNullQuota = {
  id: 'rop6-ph-storage-null-quota',
  title: 'PH2 (a) [p6-INT4] INT4b: a null localStorage and a zero-quota one (every setItem throws QuotaExceededError) both boot to the title on the in-memory store with the notice up and the RB storage-denied notice LOUD; the zero-quota store seeds the memory copy (an old save stays readable); both play by touch with session-only saves, and Continue works within the session',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ph2', 'storage'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const out = {};
    const variants = {
      null: `Object.defineProperty(window, 'localStorage', { configurable: true, get() { return null; } });`,
      quota: `(() => { try { if (window.localStorage.getItem('roomofprey6.ph2.seed') === null) window.localStorage.setItem('roomofprey6.ph2.seed', 'old'); } catch (e) { /* noop */ }
        Storage.prototype.setItem = function () { throw new DOMException('quota', 'QuotaExceededError'); }; })();`,
    };
    for (const [name, script] of Object.entries(variants)) {
      const fp = await freshPage(ctx, { init: [script] });
      try {
        const b = await bootToTitle(fp, ctx.baseUrl, '', 180000);
        const mem = await fp.page.evaluate(() => ({ memory: !!(window.localStorage && window.localStorage.rop6Ph2Memory), seed: window.localStorage ? window.localStorage.getItem('roomofprey6.ph2.seed') : null }));
        assert.equal(b.ds.rop6Ph2Notice, 'shown', `${name}: the notice is up`);
        assert.equal(b.ds.rop6Notice, 'storage-denied', `${name}: the RB storage-denied notice is up LOUDLY`);
        assert.match(String(b.ds.rop6Storage || ''), /^memory:storage-denied:w\d+\/f0$/, `${name}: a memory session, loud`);
        assert.equal(mem.memory, true, `${name}: the in-memory store stands in`);
        if (name === 'null') assert.equal(b.ds.rop6Ph2Store, 'memory:null');
        else {
          assert.equal(b.ds.rop6Ph2Store, 'memory:quota:QuotaExceededError');
          assert.equal(mem.seed, 'old', 'the readable-but-unwritable store seeded the memory copy');
        }
        // Within-session Continue by touch: hub -> episode screen -> seed
        // the map-20 save -> the entry-continue twin (mode-4) -> play there.
        await titleToHub(fp.page);
        await hubToEpisode(fp.page);
        await seedContinueMap20(fp.page);
        const pre = await preloadMapRecord(fp.page, 20);
        assert.equal(pre.band, 20000, `${name}: the preloaded record arms band 20000 (${pre.file})`);
        const pl = await episodeContinue(fp.page);
        assert.match(String(pl.ds.rop6ResumeLane || ''), /^restored:20/, `${name}: the device continue restored the seeded map-20 tail (${pl.ds.rop6ResumeLane})`);
        assert.equal(String(pl.ds.rop6Block), '20000', `${name}: play resumed at the saved map band`);
        const swapped = await poll(fp.page, (x) => x.ds.rop6State === 'play' && String(x.ds.rop6Swap || '') === '20:20000', 15000, `${name}: ShowField(20) + band 20000 publish`);
        assert.equal(String(swapped.ds.rop6Block), '20000', `${name}: still on the saved map band when the swap publishes`);
        const cstart = `${pl.ds.rop6Block}|${pl.ds.rop6Text || ''}`;
        let cmoved = null;
        for (let i = 0; i < 25 && !cmoved; i += 1) {
          await tapDesign(fp.page, 640, 384, 700);
          const co = await oracle(fp.page);
          if (`${co.ds.rop6Block}|${co.ds.rop6Text || ''}` !== cstart) cmoved = co;
        }
        assert.ok(cmoved, `${name}: the continued scene advances by touch (still at ${cstart.slice(0, 60)})`);
        await assertSessionOnlySaves(fp.page, name);
        const cend = await oracle(fp.page);
        assert.equal(cend.ds.rop6Notice, 'storage-denied', `${name}: the RB notice stays up in play`);
        assert.deepEqual(fp.errs, [], `${name}: no page errors`);
        out[name] = { store: b.ds.rop6Ph2Store, notice: b.ds.rop6Ph2Notice, seed: mem.seed, cont: pl.ds.rop6Block, movedTo: cmoved.ds.rop6Block };
      } finally {
        await fp.context.close();
      }
    }
    ctx.record({ case: 'rop6-ph-storage-null-quota', ...out });
    return out;
  },
};

// ---------------------------------------------------------------------------
// (c) time-to-title and bytes/requests before the title, throttled, before vs after IN ONE RUN
// ---------------------------------------------------------------------------

const rop6PhTttThrottled = {
  id: 'rop6-ph-ttt-throttled',
  title: 'PH2 (c): Slow 4G and Fast 3G phone boots, legacy loader vs PH2 back to back in one run — PH2 paints the title sooner with >= 4 MiB fewer wire bytes before it; a title tap made before the deferred script landed is held, then replayed',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ph2', 'network'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 1800000,
  run: async (ctx) => {
    const rows = [];
    for (const net of ['slow4g', 'fast3g']) {
      for (const mode of ['legacy', 'ph2']) {
        const fp = await freshPage(ctx, { cpu: 1, net });
        try {
          const b = await bootToTitle(fp, ctx.baseUrl, mode === 'legacy' ? '&rop6load=legacy' : '', 400000);
          const row = { net, mode, titleMs: b.titleMs, requests: b.requests, wireMB: MB(b.wire), jsMB: MB(b.js), dataMB: MB(b.data), workerOnly: { requests: b.workerOnly.requests, bytes: b.workerOnly.bytes, paths: b.workerOnly.paths }, load: b.ds.rop6Ph2Load || null };
          if (mode === 'ph2') {
            assert.match(b.ds.rop6Ph2Load || '', /^range:on:h1\/s1\/w1\/i0:/, 'title art by Range: image46 head + one span; image.png whole');
            assert.match(b.ds.rop6Ph2Load || '', /:defer:on:/);
            assert.ok(!/^\d/.test(b.ds.rop6Script || ''), `the script is not loaded before the title (rop6Script=${b.ds.rop6Script})`);
            const scriptBeforeTitle = [...fp.reqs.values()].filter((r) => /script000/.test(r.url));
            row.scriptRequestedBeforeTitleMs = scriptBeforeTitle.length;
            if (net === 'slow4g') {
              // the player taps at once: the script (1.25 MB at 200 KB/s) is still arriving, so the tap is HELD and replayed
              await tapDesign(fp.page, 640, 384, 0);
              const h = await oracle(fp.page);
              row.holdAtTap = h.ds.rop6Ph2Hold || null;
              const o = await poll(fp.page, (x) => x.ds.rop6State === 'screenrate' || x.ds.rop6State === 'mainmenu', 300000, 'the held title tap is replayed');
              row.holdAfter = o.ds.rop6Ph2Hold || null;
              row.leftTitleMs = Math.round(o.now);
              assert.equal(row.holdAtTap, 'held', 'a tap before the script landed is held (not dropped, not a refusal)');
              assert.equal(row.holdAfter, 'replayed', 'and replayed once it landed');
            }
            assert.ok(b.workerOnly.requests >= 1, `the decode worker's own module fetches are counted (${b.workerOnly.paths.join(',')})`);
          } else {
            assert.equal(b.ds.rop6Ph2Load, 'legacy');
            assert.match(b.ds.rop6Script || '', /^367\/39618\/303665$/, 'legacy: the script is loaded before the title');
            assert.ok(!b.workerOnly.paths.some((p) => /decode-(worker|core)/.test(p)), `legacy starts no worker (${b.workerOnly.paths.join(',')})`);
          }
          assert.deepEqual(fp.errs, [], `${net}/${mode}: no page errors`);
          rows.push(row);
          ctx.record({ case: 'rop6-ph-ttt-throttled', ...row });
        } finally {
          await fp.context.close();
        }
      }
    }
    const pairs = {};
    for (const net of ['slow4g', 'fast3g']) {
      const a = rows.find((r) => r.net === net && r.mode === 'legacy');
      const b = rows.find((r) => r.net === net && r.mode === 'ph2');
      assert.ok(b.titleMs < a.titleMs, `${net}: PH2 paints the title sooner (${b.titleMs} ms vs ${a.titleMs} ms, same run)`);
      assert.ok(b.wireMB <= a.wireMB - 4, `${net}: >= 4 MiB fewer wire bytes before the title (${b.wireMB} vs ${a.wireMB} MiB)`);
      pairs[net] = { legacyMs: a.titleMs, ph2Ms: b.titleMs, savedMs: a.titleMs - b.titleMs, legacyMB: a.wireMB, ph2MB: b.wireMB, legacyReq: a.requests, ph2Req: b.requests };
    }
    return { rows, pairs };
  },
};

// ---------------------------------------------------------------------------
// (b) the longest main-thread task, boot and first map load, legacy vs PH2 in one run (4x CPU)
// ---------------------------------------------------------------------------

const rop6PhLongtaskFirstMap = {
  id: 'rop6-ph-longtask-first-map',
  title: 'PH2 (b): at 4x CPU the longest main-thread task of the boot and of the first map load (title tap -> ScreenRate -> hub -> New Game first line, by touch) drops with the decode worker vs the legacy loader in the same run; the worker really decoded (its own counters, no main-thread runs)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ph2', 'worker'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const rows = [];
    for (const mode of ['legacy', 'ph2']) {
      const fp = await freshPage(ctx, { cpu: 4 });
      try {
        const b = await bootToTitle(fp, ctx.baseUrl, mode === 'legacy' ? '&rop6load=legacy' : '', 400000);
        const tapAt = (await oracle(fp.page)).now;
        const { play } = await titleToFirstText(fp.page);
        await fp.page.waitForTimeout(2000);
        const endAt = (await oracle(fp.page)).now;
        const lt = await fp.page.evaluate(() => window.__ph2.lt.slice());
        const win = (a, z) => {
          const xs = lt.filter(([s]) => s >= a && s < z);
          return { n: xs.length, max: xs.reduce((m, [, d]) => Math.max(m, d), 0), sum: xs.reduce((m, [, d]) => m + d, 0) };
        };
        const row = { mode, boot: win(0, b.titleMs), firstMap: win(tapAt, endAt), firstBlock: play.ds.rop6Block, titleMs: b.titleMs };
        if (mode === 'ph2') {
          const w = await fp.page.evaluate(async () => {
            const m = await import('/src/packs/rop6/resources/decode-client.js');
            const dc = m.rop6Ph2PageDecoder();
            const st = await dc.remoteStats();
            return { describe: dc.describe(), child: st.child, image: st.image, alone: st.alone, decodeMs: Math.round(st.decodeMs) };
          });
          row.worker = w;
          assert.match(w.describe, /^worker:s\d+\/a\d+\/m0\/r0$/, 'every decode went to the worker (m0: no main-thread runs)');
          assert.ok(w.child >= 3 && w.image >= 14 && w.alone >= 366, `the WORKER decoded the children, images and LZMA-alone payloads (${JSON.stringify(w)})`);
        } else {
          assert.equal(b.ds.rop6Ph2Load, 'legacy');
        }
        assert.deepEqual(fp.errs, [], `${mode}: no page errors`);
        rows.push(row);
        ctx.record({ case: 'rop6-ph-longtask-first-map', ...row });
      } finally {
        await fp.context.close();
      }
    }
    const [a, b] = rows;
    assert.ok(b.boot.max < a.boot.max, `boot: the longest main-thread task drops (${b.boot.max} ms vs ${a.boot.max} ms)`);
    assert.ok(b.firstMap.max < a.firstMap.max, `first map load: the longest main-thread task drops (${b.firstMap.max} ms vs ${a.firstMap.max} ms)`);
    return { rows };
  },
};

// ---------------------------------------------------------------------------
// (b) no Worker: the same decode on the main thread, the game still plays
// ---------------------------------------------------------------------------

const rop6PhNoWorkerFallback = {
  id: 'rop6-ph-noworker-fallback',
  title: 'PH2 (b): a browser without Worker boots the PH2 path on the main-thread decoder (named main:no-worker) and New Game plays its first line by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ph2', 'worker'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await page.addInitScript('try { delete window.Worker; } catch (e) { /* noop */ } try { window.Worker = undefined; } catch (e) { /* noop */ }');
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    const t = await poll(page, titlePainted, 180000, 'no-Worker boot paints the title');
    assert.equal(await page.evaluate(() => typeof window.Worker), 'undefined', 'the page really has no Worker');
    assert.match(t.ds.rop6Ph2Decode || '', /^main:no-worker:s0\/a0\/m[1-9]\d*\/r0$/, `the main-thread decoder ran (${t.ds.rop6Ph2Decode})`);
    assert.match(t.ds.rop6Ph2Load || '', /^range:on:/, 'the Range transport still serves the title');
    const { play } = await titleToFirstText(page);
    const end = await oracle(page);
    assert.match(end.ds.rop6Script || '', /^367\/39618\/303665$/, 'the deferred script landed through the fallback decoder');
    ctx.record({ case: 'rop6-ph-noworker-fallback', decode: end.ds.rop6Ph2Decode, load: end.ds.rop6Ph2Load, block: play.ds.rop6Block });
    return { decode: end.ds.rop6Ph2Decode, load: end.ds.rop6Ph2Load, firstBlock: play.ds.rop6Block };
  },
};

// ---------------------------------------------------------------------------
// PH-08: the steady-state frame budget — an idle dialogue at 4x CPU
// ---------------------------------------------------------------------------

const rop6PhFrameBudget = {
  id: 'rop6-ph-frame-budget',
  title: 'PH-08: at 4x CPU an idle dialogue (New Game first line, by touch) runs 20 s with no long task, a bounded frame tail and a bounded dataset-churn rate; the oracle values still publish every tick',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'perf'],
  contextOptions: { ...PHONE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const fp = await freshPage(ctx, { cpu: 4 });
    try {
      const page = fp.page;
      await page.goto(`${ctx.baseUrl}/?game=6`, { waitUntil: 'commit' });
      await poll(page, titlePainted, 400000, 'boot paints the title');
      const { play } = await titleToFirstText(page);
      assert.match(play.ds.rop6Block || '', /^21000$/, `first line parks at block 21000 (${play.ds.rop6Block})`);
      await page.evaluate(() => {
        if (window.__phBudget) return;
        // The window starts here (t0): `buffered: true` replays pre-window
        // (boot) longtasks into the observer, so each entry carries its
        // startTime and only entries starting inside the window count —
        // the same reset the ph08 probe does (`__ph8.lt.length = 0`).
        const s = window.__phBudget = { t0: performance.now(), lt: [], frames: 0, over50: 0, mut: 0, last: -1 };
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) s.lt.push([Math.round(e.startTime), Math.round(e.duration)]);
        }).observe({ type: 'longtask', buffered: true });
        const loop = (t) => {
          if (s.last >= 0) {
            s.frames += 1;
            if (t - s.last > 50) s.over50 += 1;
          }
          s.last = t;
          requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
        const arm = () => {
          const c = document.getElementById('game');
          if (!c) return false;
          new MutationObserver((m) => { s.mut += m.length; }).observe(c, { attributes: true });
          return true;
        };
        if (!arm()) document.addEventListener('DOMContentLoaded', arm, { once: true });
      });
      const SEC = 20;
      await page.waitForTimeout(SEC * 1000);
      const s = await page.evaluate(() => ({
        t0: window.__phBudget.t0, lt: window.__phBudget.lt.slice(), frames: window.__phBudget.frames,
        over50: window.__phBudget.over50, mut: window.__phBudget.mut,
      }));
      const end = await oracle(page);
      const mutPerS = s.mut / SEC;
      const lt = s.lt.filter(([st]) => st >= s.t0).map(([, d]) => d);
      const bootLt = s.lt.length - lt.length;
      assert.ok(lt.length <= 1, `at most one long task in ${SEC} s idle dialogue at 4x (got ${lt.length}; ${bootLt} pre-window boot entries excluded)`);
      assert.ok(Math.max(0, ...lt) < 200, `no long task reaches 200 ms (max ${Math.max(0, ...lt)})`);
      assert.ok(s.frames >= 400, `rAF keeps pumping (>= 20 fps over ${SEC} s, got ${s.frames} frames)`);
      assert.ok(s.over50 <= 2 * SEC, `frame gaps over 50 ms stay bounded (got ${s.over50} in ${SEC} s)`);
      assert.ok(mutPerS < 400, `dataset churn stays bounded (got ${Math.round(mutPerS)}/s; uncached publishes were ~1350/s)`);
      assert.match(end.ds.rop6Play || '', /^running:\d+$/, `the oracle still publishes the tick (${end.ds.rop6Play})`);
      assert.equal(end.ds.rop6Block, '21000', 'the block still publishes');
      assert.ok((end.ds.rop6Text || '').length > 0, 'the dialogue text still publishes');
      assert.ok((end.ds.rop6Waits || '').includes('text'), 'the text wait still publishes');
      assert.deepEqual(fp.errs, [], 'no page errors');
      ctx.record({
        case: 'rop6-ph-frame-budget', seconds: SEC, frames: s.frames, over50: s.over50,
        longtasks: lt.length, ltMax: Math.max(0, ...lt), mutPerS: Math.round(mutPerS),
        block: end.ds.rop6Block, bootLongtasks: bootLt,
      });
      return { seconds: SEC, frames: s.frames, longtasks: lt.length, mutPerS: Math.round(mutPerS) };
    } finally {
      await fp.context.close();
    }
  },
};

export const cases = [
  rop6PhStorageDeniedPlay,
  rop6PhStorageNullQuota,
  rop6PhNoWorkerFallback,
  rop6PhLongtaskFirstMap,
  rop6PhTttThrottled,
  rop6PhFrameBudget,
];
