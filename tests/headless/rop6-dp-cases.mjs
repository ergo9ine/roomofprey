/** RoP6 (회색도시 2) P6-DP display cases: what the phone player SEES and TOUCHES.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-dp-cases.mjs node scripts/qa-headless.mjs --filter rop6-dp- --workers 1
 *
 *  Record: .analysis/rop6/audit/DP1-display.md (PH1-phone-reality.md PH-02/03/07/15/18/19).
 *  Rules honored: node `assert` + the Playwright page API (+ CDP for throttling and
 *  metrics); production mode (?game=6, NO ?inspect=1); every player leg is a REAL
 *  touchscreen tap on the phone profile (390x844 @3x). Design points are mapped
 *  through the canvas CSS rect (the backing store is css x min(dpr, 2) now). Every
 *  wait polls the page's oracle (canvas dataset); the only fixed windows are the
 *  CPU-cost measurement windows. Staged entries write a fresh engine save through
 *  the engine's own writer (the MG lane's harness-only staging), then title ->
 *  ScreenRate -> hub -> continue by touch. The expected tap results are the
 *  BASELINE oracle values recorded on fa02644d before the DP change (DP1 §4).
 *
 *  [p6-SFB] rop6-dp-title-raster-null: the title raster canvas refuses a 2d
 *  context (a lost context answers null) — the title still paints direct with
 *  the same rop6Paint and no frame fault. RED on the pre-fix host
 *  (SFB_APP_REF=<ref> serves the pre-fix pack-6 host entry at that ref:
 *  paintTitle throws, the title stays black).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { fieldTransitionPending } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** [p6-SFB] RED/GREEN A/B for the title-raster fallback (off by default):
 *  SFB_APP_REF=<ref> serves the pack-6 host entry (src/packs/rop6/index.js)
 *  at that ref through page.route. */
const SFB_APP_REF = process.env.SFB_APP_REF ? String(process.env.SFB_APP_REF) : null;
const SFB_APP_SRC = SFB_APP_REF
  ? execFileSync('git', ['-c', 'core.autocrlf=false', 'show', `${SFB_APP_REF}:src/packs/rop6/index.js`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
  : null;
async function installSfbBaseline(page) {
  if (SFB_APP_SRC) await page.route((url) => url.pathname === '/src/packs/rop6/index.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: SFB_APP_SRC }));
}

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
export const DESKTOP_CONTEXT_OPTIONS = { viewport: { width: 1280, height: 800 } };

/** In-page recorders (installed before any app script): orientation lock and
 *  fullscreen calls, long tasks, and the transform + font of main-canvas draws. */
const PROBE = `(() => {
  if (window.__dp) return;
  const dp = window.__dp = { lock: [], fs: [], lt: [], rec: false, drawA: new Set(), text: [] };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) dp.lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* no longtask */ }
  try {
    const rf = Element.prototype.requestFullscreen;
    if (rf) Element.prototype.requestFullscreen = function (...a) { dp.fs.push(this.tagName); const r = rf.apply(this, a); if (r && r.catch) r.catch(() => {}); return r; };
    const so = screen.orientation;
    if (so && so.lock) { const lk = so.lock.bind(so); so.lock = function (o) { dp.lock.push(String(o)); const r = lk(o); if (r && r.catch) r.catch(() => {}); return r; }; }
  } catch (e) { /* spies best-effort */ }
  try {
    const P = CanvasRenderingContext2D.prototype;
    const di = P.drawImage;
    // drawA: '<main|off>:<w>x<h>:<transform a>' for draws on #game and on offscreen canvases of the
    // same size (the title raster cache). Bounded; recorded from the first frame on.
    P.drawImage = function (...a) {
      try {
        const g = document.getElementById('game');
        const cv = this.canvas;
        if (g && cv && dp.drawA.size < 64 && (cv === g || (cv.width === g.width && cv.height === g.height))) {
          dp.drawA.add((cv === g ? 'main' : 'off') + ':' + cv.width + 'x' + cv.height + ':' + (Math.round(this.getTransform().a * 1e6) / 1e6));
        }
      } catch (e) { /* probe */ }
      return di.apply(this, a);
    };
    const ft = P.fillText;
    P.fillText = function (s, ...a) {
      try {
        if (this.canvas && this.canvas.id === 'game' && /RoP6NanumGothic/.test(this.font) &&
            (!dp.dialogueGlyph || String(s) === dp.dialogueGlyph) && (dp.text.length < 40 || !dp.firstLoaded)) {
          let st = 'absent';
          for (const f of document.fonts) if (f.family.replace(/["']/g, '') === 'RoP6NanumGothic') st = f.status;
          const draw = { glyph: String(s), font: this.font, face: st, a: Math.round(this.getTransform().a * 1e6) / 1e6, t: Math.round(performance.now()) };
          if (dp.text.length < 40) dp.text.push(draw);
          if (st === 'loaded' && !dp.firstLoaded) dp.firstLoaded = draw;
        }
      } catch (e) { /* probe */ }
      return ft.call(this, s, ...a);
    };
  } catch (e) { /* recorders best-effort */ }
})();`;

async function oracle(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return {
      ds: { ...c.dataset },
      cw: c.width,
      ch: c.height,
      box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      dpr: window.devicePixelRatio,
    };
  });
}

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await page.waitForTimeout(100);
  }
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const center = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });

/** A design point -> the CSS client point through the LOGICAL (CSS) rect. */
async function clientOf(page, dx, dy) {
  return page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
}

/** Tap a design point by real touch (or mouse) and wait until `until(o, before)` holds. A
 *  screen whose forms are still streaming answers `...-pending`; a player taps again (bounded). */
async function tapUntil(page, dx, dy, until, describe, input = 'touch', timeoutMs = 20000) {
  const before = await oracle(page);
  const m = await clientOf(page, dx, dy);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  const press = async () => {
    if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
    else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  };
  await press();
  let retaps = 0;
  let pressedAt = Date.now();
  return poll(page, async () => {
    const o = await oracle(page);
    if (until(o, before)) return { ok: true, value: o };
    // the answer to THIS tap was a named "still streaming" refusal: the player taps again
    if (/-pending$/.test(o.ds.rop6Fire || '') && Date.now() - pressedAt > 600 && retaps < 20) {
      retaps += 1;
      pressedAt = Date.now();
      await press();
    }
    return { ok: false, detail: `fire=${o.ds.rop6Fire} state=${o.ds.rop6State} waits=${o.ds.rop6Waits} block=${o.ds.rop6Block} retaps=${retaps}` };
  }, timeoutMs, describe);
}
const fireChanged = (o, b) => (o.ds.rop6Fire || '') !== (b.ds.rop6Fire || '') || (o.ds.rop6State || '') !== (b.ds.rop6State || '');

async function bootFresh(page, base, query = '') {
  await page.goto(`${base}/?game=6${query}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const ok = s.ds.rop6State === 'refused' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu' || s.ds.rop6State === 'play';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 180000, 'boot settles to a painted title');
}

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

/** Title -> (ScreenRate type 1 + Decision) -> hub, all by touch. */
async function toHub(page, input = 'touch') {
  const s = await tapUntil(page, 640, 384, (o) => o.ds.rop6State === 'screenrate' || o.ds.rop6State === 'mainmenu', 'title tap leaves the title', input, 60000);
  if (s.ds.rop6State === 'screenrate') {
    await poll(page, async () => {
      const v = await oracle(page);
      return /:a100:/.test(v.ds.rop6ScreenRate || '') ? { ok: true, value: v } : { ok: false, detail: v.ds.rop6ScreenRate };
    }, 60000, 'screenrate fade done');
    const b = await screenRateCells(page);
    const t1 = center(b.m_pnlTouch_ScreenTypeBtn1);
    const td = center(b.m_pnlTouch_DecisionBtn);
    await tapUntil(page, t1.x, t1.y, (o, b) => o.ds.rop6ScreenRate !== b.ds.rop6ScreenRate || /:sel1:/.test(o.ds.rop6ScreenRate || '') || o.ds.rop6State === 'mainmenu', 'type-1 cell answers', input);
    await tapUntil(page, td.x, td.y, (o) => o.ds.rop6State === 'mainmenu', 'Decision reaches the hub', input, 60000);
  }
  // the hub model mounts once its forms stream in (rop6Mainmenu = hub:<n>:epi<k>)
  const hub = await poll(page, async () => {
    const o = await oracle(page);
    return o.ds.rop6State === 'mainmenu' && /^hub:/.test(o.ds.rop6Mainmenu || '') ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} hub=${o.ds.rop6Mainmenu}` };
  }, 60000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  return hub;
}

/** Harness-only staging (MG precedent): a fresh engine save at block N, then continue by touch. */
async function stageBlock(page, base, block) {
  // A neutral same-origin document prevents the previous game from
  // overwriting the save on unload or starting a second font fetch.
  await page.goto(`${base}/styles.css`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (N) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0);
    save.writeRoP6Save(localStorage, gs, new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] })), Date.now(), {});
  }, block);
}

async function enterStaged(page, base, block) {
  await stageBlock(page, base, block);
  const b = await bootFresh(page, base);
  assert.ok((b.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (${b.ds.rop6Resume})`);
  await toHub(page);
  const p = await tapUntil(page, 1149, 195, (o) => o.ds.rop6State === 'play', 'hub continue enters play (ANCHORED (1019,151,261,88) [p6-VPF] F1)', 'touch', 30000);
  assert.equal(p.ds.rop6Block, String(block), `play runs staged block ${block}`);
  return p;
}

/** Drain player waits by touch until a STABLE empty frontier (8 quiet polls); 150 s budget. */
async function drainFrontier(page) {
  let quiet = 0;
  let o = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    o = await oracle(page);
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
      quiet = 0;
      continue;
    }
    const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const pop = o.ds.rop6Popup || '';
    if (w.length === 0 && (!pop || pop === 'pending')) {
      // A pending field transition means work is still in flight so polling continues without a tap.
      if (fieldTransitionPending(o.ds)) {
        quiet = 0;
        await page.waitForTimeout(100);
        continue;
      }
      quiet += 1;
      if (quiet >= 8) return o;
      await page.waitForTimeout(100);
      continue;
    }
    quiet = 0;
    // A drain tap that shows no change within 5 s is simply followed by the next poll (a
    // repeated line or a slow continuation is not a failure; the 150 s budget bounds the drain).
    const soft = async (p) => { try { await p; } catch { /* next poll decides */ } };
    if (pop && pop !== 'pending') {
      const ph = parseHits(o.ds.rop6PopupHits);
      const c = ph[0] ? center(ph[0]) : { x: 640, y: 384 };
      await soft(tapUntil(page, c.x, c.y, (v, b) => (v.ds.rop6Popup || '') !== (b.ds.rop6Popup || '') || fireChanged(v, b), 'popup answers', 'touch', 5000));
    } else if (w.includes('choice')) {
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.startsWith('row'));
      assert.ok(rows.length, 'choice rows published');
      const c = center(rows[0]);
      await soft(tapUntil(page, c.x, c.y, (v) => !(v.ds.rop6Waits || '').includes('choice'), 'choice answers', 'touch', 5000));
    } else if (w.some((x) => ['text', 'printpopup', 'itempop'].includes(x))) {
      await soft(tapUntil(page, 640, 384, (v, b) => v.ds.rop6TextTap !== b.ds.rop6TextTap || v.ds.rop6Text !== b.ds.rop6Text || v.ds.rop6Waits !== b.ds.rop6Waits || v.ds.rop6Block !== b.ds.rop6Block, 'text advances', 'touch', 5000));
    } else if (w.some((x) => ['qte', 'minigame', 'talent'].includes(x))) {
      throw new Error(`the drain met a verdict park (${w.join(',')}) at block ${o.ds.rop6Block} — never auto-won`);
    } else {
      await page.waitForTimeout(100); // motion/delay waits settle host-side (never a player verb)
    }
  }
  throw new Error(`the frontier never settled (block=${o && o.ds.rop6Block} waits=${o && o.ds.rop6Waits} popup=${o && o.ds.rop6Popup})`);
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

// ------------------------------------------------------------------ cases

const rop6DpBacking = {
  id: 'rop6-dp-backing-dpr',
  title: 'P6-DP PH-15: phone backing = CSS x min(dpr,2) (780x468 for 390x234); the title raster is drawn design->backing (a=0.609375) and blitted 1:1; rotation under ScreenRate type 1 (fullview=1, [P6-UI-25]) re-mounts the full 844x390 surface / 1688x780@2 backing and a hub tap still lands',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'dpr'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await page.addInitScript(PROBE);
    const t = await bootFresh(page, baseUrl);
    assert.equal(t.dpr, 3, 'phone profile dpr 3');
    assert.deepEqual([t.box.w, t.box.h], [390, 234], 'portrait letterbox CSS box 390x234');
    assert.deepEqual([t.cw, t.ch], [Math.ceil(390 * 2), Math.ceil(234 * 2)], 'backing = ceil(css x min(dpr,2))');
    assert.equal(t.ds.rop6Backing, '780x468@2');
    assert.equal(t.ds.rop6Surface, '390x234', 'the logical surface stays CSS px');
    const drawA = await poll(page, async () => {
      const s = await page.evaluate(() => [...window.__dp.drawA]);
      return s.includes('main:780x468:1') ? { ok: true, value: s } : { ok: false, detail: s.join(',') };
    }, 10000, 'title draws recorded');
    assert.ok(drawA.includes('off:780x468:0.609375'), `title parts paint design->backing 780/1280 into the raster (${drawA.join(',')})`);
    // [p6-VPF] VPF3: the mandated live title loops (touch blink + logo shine,
    // boot.js ROP6_TITLE_LIVE_OFFS) paint direct-to-main at the design scale
    // every tick -- that ONE non-1:1 main entry is by design; all others stay
    // forbidden (a stray scale still fails).
    assert.ok(!drawA.some((s) => /^main:.*:(?!1$)/.test(s) && s !== 'main:780x468:0.609375'), `the main canvas only takes 1:1 blits at the title (${drawA.join(',')})`);
    const h = await toHub(page);
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    // [P6-UI-25] toHub chose ScreenRate type 1 (fullview=1): landscape rotation
    // expands to the FULL 844x390 surface (no 5:3 650x390 letterbox), so the
    // backing is css x min(dpr,2) = 1688x780@2. The portrait 390x234 5:3
    // containment asserted above is unchanged.
    // Emulate the phone rotation here because resizing the window fails in the full screen headless shell.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 844,
      height: 390,
      screenWidth: 844,
      screenHeight: 390,
      mobile: true,
      deviceScaleFactor: MOBILE_CONTEXT_OPTIONS.deviceScaleFactor,
      screenOrientation: { type: 'landscapePrimary', angle: 90 },
    });
    const l = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Surface === '844x390' ? { ok: true, value: o } : { ok: false, detail: `surface=${o.ds.rop6Surface} backing=${o.ds.rop6Backing}` };
    }, 20000, 'rotation re-mounts the backing');
    assert.equal(l.dpr, 3, 'landscape rotation retains device ratio 3');
    assert.deepEqual([l.cw, l.ch], [1688, 780], 'landscape fullview backing 1688x780 (844x390 @2)');
    assert.equal(l.ds.rop6Backing, '1688x780@2');
    assert.equal(l.ds.rop6Surface, '844x390', 'fullview landscape surface is the full viewport (P6-UI-25)');
    const e = await tapUntil(page, 247, 340, (o) => o.ds.rop6State === 'episode', 'episode button after rotation');
    assert.equal(e.ds.rop6Fire, 'tap:hub:episode', 'the hub tap lands after rotation (baseline value)');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-backing-dpr'] }, backing: t.ds.rop6Backing, landscape: l.ds.rop6Backing, drawA };
  },
};

const rop6DpBackingDesktop = {
  id: 'rop6-dp-backing-desktop',
  title: 'P6-DP PH-15: desktop dpr 1 keeps the 1:1 backing (1280x768@1) and the unit title transform; a hub tap by mouse lands',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'dp', 'dpr', 'desktop'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await page.addInitScript(PROBE);
    const t = await bootFresh(page, baseUrl);
    assert.equal(t.dpr, 1);
    assert.deepEqual([t.box.w, t.box.h, t.cw, t.ch], [1280, 768, 1280, 768], 'CSS box = backing = 1280x768');
    assert.equal(t.ds.rop6Backing, '1280x768@1');
    const drawA = await poll(page, async () => {
      const s = await page.evaluate(() => [...window.__dp.drawA]);
      return s.includes('main:1280x768:1') ? { ok: true, value: s } : { ok: false, detail: s.join(',') };
    }, 10000, 'title draws recorded');
    assert.deepEqual(drawA.slice().sort(), ['main:1280x768:1', 'off:1280x768:1'], `identity everywhere at 1280x768 (${drawA.join(',')})`);
    const h = await toHub(page, 'mouse');
    assert.equal(h.ds.rop6State, 'mainmenu');
    const e = await tapUntil(page, 247, 340, (o) => o.ds.rop6State === 'episode', 'episode button', 'mouse');
    assert.equal(e.ds.rop6Fire, 'tap:hub:episode');
    await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-backing-desktop'] }, backing: t.ds.rop6Backing };
  },
};

const rop6DpOrientation = {
  id: 'rop6-dp-orientation-landscape',
  title: 'P6-DP PH-02: the first tap requests fullscreen + orientation.lock(landscape) for pack 6, never portrait; the portrait letterbox stays 390x234 inside the screen',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'orientation'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await page.addInitScript(PROBE);
    const t = await bootFresh(page, baseUrl);
    assert.equal(t.box.x, 0);
    assert.deepEqual([t.box.w, t.box.h], [390, 234], 'portrait letterbox');
    assert.ok(t.box.y >= 0 && t.box.y + t.box.h <= 844, `frame inside the screen (y=${t.box.y})`);
    await toHub(page);
    const rec = await poll(page, async () => {
      const r = await page.evaluate(() => ({ lock: window.__dp.lock.slice(), fs: window.__dp.fs.slice() }));
      return r.lock.length && r.fs.length ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r) };
    }, 10000, 'first gesture asks for fullscreen + a lock');
    assert.ok(rec.fs.length >= 1, 'fullscreen requested on the first gesture');
    assert.ok(rec.lock.every((o) => o === 'landscape'), `every lock is landscape (${rec.lock.join(',')})`);
    assert.equal(rec.lock.includes('portrait'), false, 'pack 6 is never locked portrait');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-orientation-landscape'] }, locks: rec.lock, fullscreen: rec.fs };
  },
};

const rop6DpTapsHub = {
  id: 'rop6-dp-taps-hub',
  title: 'P6-DP taps still land (hub): episode button -> tap:hub:episode, entry-new -> play block 21000 (baseline values)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'taps'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await bootFresh(page, baseUrl);
    await toHub(page);
    const e = await tapUntil(page, 247, 340, (o) => o.ds.rop6State === 'episode', 'episode opens');
    assert.equal(e.ds.rop6Fire, 'tap:hub:episode');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    const p = await tapUntil(page, 641, 361, (o) => o.ds.rop6State === 'play' && o.ds.rop6Block === '21000', 'entry-new plays block 21000');
    assert.equal(p.ds.rop6Fire, 'tap:episode:entry:new:started');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-taps-hub'] }, block: p.ds.rop6Block };
  },
};

async function stagedChoice(page, baseUrl) {
  await enterStaged(page, baseUrl, 3010);
  const o = await poll(page, async () => {
    const v = await oracle(page);
    if (String(v.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
      return { ok: false, detail: 'ingame entry guide' };
    }
    if ((v.ds.rop6Waits || '').includes('choice') && v.ds.rop6ChoiceHits) return { ok: true, value: v };
    if ((v.ds.rop6Waits || '').includes('text')) {
      try {
        await tapUntil(page, 640, 384, (w, b) => w.ds.rop6TextTap !== b.ds.rop6TextTap || w.ds.rop6Text !== b.ds.rop6Text || w.ds.rop6Waits !== b.ds.rop6Waits, 'text advances', 'touch', 5000);
      } catch { /* the next poll decides */ }
    }
    return { ok: false, detail: `waits=${v.ds.rop6Waits}` };
  }, 90000, 'the 3010 choice parks');
  // [p6-VPF] VPF3 anchored twins. The x is 0, not 1: rop6ZoomScale100 is identity (P6-B003,
  // codex A-01 — THEATER cflUiElement::Construct bypasses the +0.5 trunc for zoom 1.0, so the
  // authored x=-640 stays; the old x=1 was that bypassed +0.5 shift). Verified live.
  assert.equal(o.ds.rop6ChoiceHits, 'row0:0,175,1350,85;row1:0,296,1350,85', 'the 3010 rows (baseline)');
  return parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.startsWith('row'));
}

const rop6DpTapsChoice = {
  id: 'rop6-dp-taps-choice',
  title: 'P6-DP taps still land (choice): 3010 row 1 centre highlights, a second release confirms and 3012 runs after the close; [P6-C03] CHOICE-04: a gap miss 3 units above row 1 answers NOTHING (no slop)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'taps', 'choice'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 360000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    let rows = await stagedChoice(page, baseUrl);
    const c1 = center(rows[1]);
    const h = await tapUntil(page, c1.x, c1.y, (o) => (o.ds.rop6Choice || '') === '1:hit:12:highlight', 'row 1 highlights');
    assert.ok((h.ds.rop6Waits || '').includes('choice'), 'a highlight leaves the select parked');
    const a = await tapUntil(page, c1.x, c1.y, (o) => !(o.ds.rop6Waits || '').includes('choice'), 'row 1 confirms; the select closes');
    assert.equal(a.ds.rop6Choice, '1:hit:12:confirm', 'the second release confirms (ChangeAnsMot T @0x1b57b0)');
    assert.equal(a.ds.rop6Slop || '', '', 'a faithful release never consults the slop');
    await poll(page, async () => ((await oracle(page)).ds.rop6Block === '3012' ? { ok: true, value: 1 } : { ok: false, detail: 'block' }), 10000, 'branch 3012 runs');
    rows = await stagedChoice(page, baseUrl);
    // [P6-C03] CHOICE-04: the SAME tap the PH-19 baseline resolved to row 1 by slop — 3 units above row 1, in
    // the half-open gap (y 260..295). A CSS px is 3.28 design units at this phone scale and the host floors
    // twice (canvasPoint, rop6ToDesign), so the release lands at (98,292): still a miss, and the removed slop
    // grew row 1 over it. The leg is matched as `miss:`, not as the exact input point.
    const gy = rows[1].y - 3;
    const before = (await oracle(page)).ds.rop6Cross || '';
    const g = await tapUntil(page, 100, gy, (o) => /^miss:/.test(o.ds.rop6Choice || ''), 'the gap tap misses');
    await page.waitForTimeout(1000);
    const g2 = await oracle(page);
    assert.ok((g2.ds.rop6Waits || '').includes('choice'), 'the gap miss leaves the select parked');
    assert.equal(g2.ds.rop6Slop || '', '', 'no slop on the choice route (CHOICE-04)');
    assert.equal(g2.ds.rop6Cross || '', before, 'the gap miss fires nothing');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-taps-choice'] }, faithful: a.ds.rop6Choice, miss: g.ds.rop6Choice };
  },
};

/** The first resolver-validated eventable objects at the live frontier (engine resolver, no side effects). */
const pickTargets = (page) => page.evaluate(async () => {
  const f = await import('/src/packs/rop6/render/field.js');
  const play = document.getElementById('rop6-shell')._rop6Host.play;
  const v = play.fieldView();
  const fs0 = play.fieldState();
  const out = [];
  for (const o of v.objects) {
    if (!o || !o.eventFlag || o.frameDraw || !o.visible) continue;
    let r = (o.real && Number.isFinite(o.real.x)) ? o.real : o;
    let cut = null; let cutCenters = null;
    // [p6-INT6] fan reads the LIVE cut, so the observed rect center rides the
    // cut clock: capture the cut and every cut's center in THIS snapshot.
    if (o.kind === 'sprite') { const a = f.roP6FieldSpriteAreas(o, v.sprites, v.zoom); if (!a || !a.rects || !a.rects.length) continue; r = a.rects[0]; cut = Number.isInteger(o.cut) ? o.cut : 0; cutCenters = [];
      const set = v.sprites && typeof v.sprites.get === 'function' ? v.sprites.get(o.setNo) : null;
      const data = set && Array.isArray(set.spriteDatas) ? set.spriteDatas[o.motion >>> 0] : null;
      const n = data && Array.isArray(data.cuts) ? data.cuts.length : 0;
      for (let i = 0; i < n; i++) { const ai = f.roP6FieldSpriteAreas({ ...o, cut: i }, v.sprites, v.zoom); if (ai && ai.rects && ai.rects.length) cutCenters.push([Math.trunc(ai.rects[0].x + ai.rects[0].w / 2 - v.cam.x), Math.trunc(ai.rects[0].y + ai.rects[0].h / 2 - v.cam.y)]); }
    }
    const x = Math.trunc(r.x + r.w / 2 - v.cam.x);
    const y = Math.trunc(r.y + r.h / 2 - v.cam.y);
    if (x < 0 || y < 0 || x >= 1280 || y >= 768) continue;
    const q = f.roP6FieldTapResolve(v, { x, y }, { armTouchEffect: false });
    if (q && q.resolved && q.resolved.uid === o.uid && q.fires) out.push({ uid: o.uid, kind: o.kind, x, y, script: q.scriptId, cut, cutCenters });
  }
  return { field: fs0.fieldNo, band: fs0.band, status: play.status, targets: out };
});

const rop6DpTapsFieldHud = {
  id: 'rop6-dp-taps-field-hud',
  title: 'P6-DP taps still land (frontier): staged 4000 field uid2 -> tap:field:2020, HUD (59,60) -> tap:hud:_pnlTMenuBut (P6-C18 anchored form-1 twins: Menu (0,0), Talk (1148,651))',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'taps', 'field', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 360000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await enterStaged(page, baseUrl, 4000);
    await drainFrontier(page);
    const t0 = await pickTargets(page);
    assert.equal(t0.targets[0] && t0.targets[0].uid, 2, `the first validated target is uid2 (baseline) (${JSON.stringify(t0.targets.slice(0, 3))})`);
    const f1 = await tapUntil(page, t0.targets[0].x, t0.targets[0].y, fireChanged, 'uid2 fires');
    assert.equal(f1.ds.rop6Fire, 'tap:field:2020', 'field uid2 (baseline)');
    assert.equal(f1.ds.rop6Slop || '', '', 'a faithful field hit never consults the slop');
    await drainFrontier(page);
    // P6-C18 anchored form-1 twins: Menu is (0,0), Talk is (1148,651), so (59,60) hits _pnlTMenuBut.
    const hud = await tapUntil(page, 59, 60, fireChanged, 'HUD twin answers');
    assert.equal(hud.ds.rop6Fire, 'tap:hud:_pnlTMenuBut', 'HUD (59,60) (P6-C18 Menu twin)');
    assert.equal(hud.ds.rop6Slop || '', '', 'a faithful HUD hit never consults the slop');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-taps-field-hud'] }, field: f1.ds.rop6Fire, hud: hud.ds.rop6Fire, band: t0.band };
  },
};

const rop6DpTapsSprite = {
  id: 'rop6-dp-taps-sprite',
  title: 'P6-DP taps still land (field SPRITE): staged 4034 -> field-5 frontier; a frontier tap (640,30) on the drained field-5 scene is a clean miss (tap:field:rop6-field-tap-miss, [P6-UI-11] \u2014 no band refire) and streams the sprite sets; the first resolver-validated visible sprite uid3 -> tap:field:5030 (baseline)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'taps', 'field', 'sprite'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 360000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await enterStaged(page, baseUrl, 4034);
    await drainFrontier(page);
    const s0 = await tapUntil(page, 640, 30, fireChanged, 'the frontier tap answers');
    assert.equal(s0.ds.rop6Fire, 'tap:field:rop6-field-tap-miss', 'a clean miss on the drained field-5 scene answers tap:field:rop6-field-tap-miss ([P6-UI-11]: no map-first-band refire)');
    await drainFrontier(page);
    // the prefetch the frontier tap started lands asynchronously (the host's sprite map = the view's map)
    const t = await poll(page, async () => {
      const v = await pickTargets(page);
      const sp = v.targets.find((x) => x.kind === 'sprite');
      return sp ? { ok: true, value: { ...v, sp } } : { ok: false, detail: JSON.stringify(v.targets.map((x) => `${x.kind}:uid${x.uid}`)) };
    }, 20000, 'a visible eventable sprite resolves');
    assert.deepEqual([t.field, t.sp.uid, t.sp.kind, t.sp.script], [5, 3, 'sprite', 30], `the first validated sprite is uid3 script 30 (baseline) (${JSON.stringify(t.sp)})`);
    // [p6-INT6] fan reads the LIVE cut (was: cut 0 pinned at (506,162)): the
    // observed center must be one of this motion's per-cut centers from the
    // SAME snapshot (timing-robust, still drift-detecting).
    assert.ok(Array.isArray(t.sp.cutCenters) && t.sp.cutCenters.some((c) => c[0] === t.sp.x && c[1] === t.sp.y), `the observed center rides the live cut ${t.sp.cut} (${JSON.stringify(t.sp)})`);
    const f1 = await tapUntil(page, t.sp.x, t.sp.y, fireChanged, 'uid3 fires');
    assert.equal(f1.ds.rop6Fire, 'tap:field:5030', 'field sprite uid3 (baseline)');
    assert.equal(f1.ds.rop6Slop || '', '', 'a faithful sprite hit never consults the slop');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-taps-sprite'] }, sprite: t.sp, fire: f1.ds.rop6Fire };
  },
};

/** New Game by touch, then drain the tutorial to its field-21 frontier. */
async function newGameFrontier(page, baseUrl) {
  await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* noop */ } });
  await bootFresh(page, baseUrl);
  await toHub(page);
  await tapUntil(page, 247, 340, (o) => o.ds.rop6State === 'episode', 'episode opens');
  await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
  await tapUntil(page, 641, 361, (o) => o.ds.rop6State === 'play', 'New Game');
  // [p6-INT6] the frontier this lane proves is FIELD 21: a bare drain can settle early in the
  // 21000 ShowField transition (field 1 still shown, empty waits across the art hold), so drain
  // until field 21 shows (bounded; each leg drains to quiet and holds release by themselves).
  const t0 = Date.now();
  for (;;) {
    const o = await drainFrontier(page);
    const f = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.fieldState().fieldNo);
    if (f === 21) return o;
    if (Date.now() - t0 > 240000) throw new Error(`the New Game drain never reached field 21 (block=${o.ds.rop6Block} waits=${o.ds.rop6Waits})`);
  }
}

/** A CLEAN miss beside a small trigger, chosen in WHOLE CSS px the way the host sees a finger:
 *  canvasPoint floors to CSS px and rop6ToDesign floors to design px (3.28 design units per CSS
 *  px on the portrait phone), and the engine's own collision test already carries a 15-unit pad
 *  per axis (roP6FieldHitBand, `p-15 < lo && lo < p+15`) — a point inside that pad is a FAITHFUL
 *  hit and is never offered as a slop miss. The expected pick is computed with the SAME pure slop
 *  and targets the host builds (HUD twins + eventable visible objects, resolver-validated). The
 *  faithful leg taps the trigger's centre CSS px. Tap points are `(css + 0.25)` so a floor or a
 *  round of the touch coordinate lands on the same CSS px. */
const findSlopPoint = (page) => page.evaluate(async () => {
  const f = await import('/src/packs/rop6/render/field.js');
  const s = await import('/src/packs/rop6/ui/touch-slop.js');
  const c = document.getElementById('game');
  const r = c.getBoundingClientRect();
  const W = Math.floor(r.width);
  const H = Math.floor(r.height);
  const scale = { sx: W / 1280, sy: H / 768 };
  const host = (cx, cy) => ({ x: Math.floor((cx * 1280) / W), y: Math.floor((cy * 768) / H) }); // canvasPoint + rop6ToDesign
  const play = document.getElementById('rop6-shell')._rop6Host.play;
  const v = play.fieldView();
  const hud = String(c.dataset.rop6HudHits || '').split(';').filter(Boolean).map((h) => {
    const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
    return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
  }).filter(Boolean);
  const targets = hud.map((h) => ({ kind: 'hud', name: h.name, rect: h }));
  for (const o of v.objects) {
    if (!o || !o.eventFlag || o.frameDraw || !o.visible) continue;
    let rects = [(o.real && Number.isFinite(o.real.x)) ? o.real : o];
    if (o.kind === 'sprite') {
      const a = f.roP6FieldSpriteAreas(o, v.sprites, v.zoom);
      if (!a || !a.rects || !a.rects.length) continue;
      rects = a.rects;
    }
    for (const q of rects) targets.push({ kind: 'field', uid: o.uid, rect: { x: q.x - v.cam.x, y: q.y - v.cam.y, w: q.w, h: q.h } });
  }
  const accept = (t, x, y) => {
    if (t.kind === 'hud') return true;
    const q = f.roP6FieldTapResolve(v, { x, y }, { armTouchEffect: false });
    return !!(q && q.resolved && q.resolved.uid === t.uid && q.fires);
  };
  for (const o of v.objects) {
    if (!o || !o.eventFlag || o.frameDraw || !o.visible || o.kind !== 'trigger') continue;
    const rr = { x: o.real.x - v.cam.x, y: o.real.y - v.cam.y, w: o.real.w, h: o.real.h };
    const cc = { x: Math.floor(((rr.x + rr.w / 2) * W) / 1280), y: Math.floor(((rr.y + rr.h / 2) * H) / 768) };
    const hc = host(cc.x, cc.y);
    const qc = f.roP6FieldTapResolve(v, hc, { armTouchEffect: false });
    if (!(qc && qc.resolved && qc.resolved.uid === o.uid && qc.fires)) continue; // the faithful centre must fire this trigger
    const x0 = Math.floor((rr.x * W) / 1280);
    const x1 = Math.floor(((rr.x + rr.w - 1) * W) / 1280);
    const y0 = Math.floor((rr.y * H) / 768);
    const y1 = Math.floor(((rr.y + rr.h - 1) * H) / 768);
    for (let k = 1; k <= 24; k += 1) { // outward in whole CSS px from each edge, on the centre lines
      for (const [cx, cy] of [[x0 - k, cc.y], [x1 + k, cc.y], [cc.x, y0 - k], [cc.x, y1 + k]]) {
        if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
        const hp = host(cx, cy);
        if (hud.some((h) => s.roP6InRect(h, hp.x, hp.y))) continue; // a HUD twin hit is not a miss
        const q = f.roP6FieldTapResolve(v, hp, { armTouchEffect: false });
        if (q && q.resolved) continue; // a faithful hit (the device's own 15-unit pad included)
        const pick = s.roP6SlopTarget(hp, targets, scale, { accept });
        if (!pick || pick.target.kind !== 'field' || pick.target.uid !== o.uid) continue;
        return {
          uid: o.uid, script: qc.scriptId, field: play.fieldState().fieldNo, W, H, cssOff: k,
          centre: { css: cc, host: hc }, miss: { css: { x: cx, y: cy }, host: hp },
          moved: { x: pick.x, y: pick.y }, slop: `frontier:uid${o.uid}:${pick.dist.toFixed(1)}`,
        };
      }
    }
  }
  return null;
});
/** The design point whose client mapping (clientOf) lands a quarter px into CSS px (cx, cy). */
const cssTap = (p, W, H) => ({ x: ((p.x + 0.25) * 1280) / W, y: ((p.y + 0.25) * 768) / H });

const rop6DpSlopField = {
  id: 'rop6-dp-slop-field',
  title: 'P6-DP PH-19 frontier slop: on the New Game field-21 frontier a clean near-miss beside a small trigger fires exactly what a faithful tap inside it fires (two boots, same result)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'slop', 'field'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    // Boot A: the faithful tap at the trigger's centre.
    await newGameFrontier(page, baseUrl);
    const a = await findSlopPoint(page);
    assert.ok(a, 'a small trigger with a clean near-miss (outside the device 15-unit pad) exists on this frontier');
    assert.equal(a.field, 21, `the slop proof runs on the field-21 frontier (field ${a.field})`);
    const ca = cssTap(a.centre.css, a.W, a.H);
    const fa = await tapUntil(page, ca.x, ca.y, fireChanged, 'faithful tap inside the trigger');
    assert.equal(fa.ds.rop6Slop || '', '', 'the faithful tap never consults the slop');
    assert.ok(/^tap:field:\d+$/.test(fa.ds.rop6Fire || ''), `the trigger fires (${fa.ds.rop6Fire})`);
    // Boot B: the same frontier, the clean near-miss (a miss for the engine's own padded test).
    await newGameFrontier(page, baseUrl);
    const b = await findSlopPoint(page);
    assert.deepEqual(b, a, 'the same frontier geometry on the second boot');
    const cb = cssTap(b.miss.css, b.W, b.H);
    const fb = await tapUntil(page, cb.x, cb.y, fireChanged, 'slop tap');
    assert.equal(fb.ds.rop6Slop, a.slop, `the host slop moved the miss ${JSON.stringify(a.miss.host)} to uid${a.uid} (${fb.ds.rop6Slop})`);
    assert.equal(fb.ds.rop6Fire, fa.ds.rop6Fire, `the near-miss fires what the faithful tap fired (${fb.ds.rop6Fire})`);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-slop-field'] }, target: a, fire: fb.ds.rop6Fire, slop: fb.ds.rop6Slop };
  },
};

const rop6DpTapsKeypad = {
  id: 'rop6-dp-taps-keypad',
  title: 'P6-DP taps still land (minigame): staged 9400 keypad Key1 -> minigame:keypad:key:1 (baseline)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'taps', 'minigame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await enterStaged(page, baseUrl, 9400);
    const o = await poll(page, async () => {
      const v = await oracle(page);
      if (String(v.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
        await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
        return { ok: false, detail: 'ingame entry guide' };
      }
      if (/"game":"keypad"/.test(v.ds.rop6MinigameLive || '') && v.ds.rop6MinigameHits) return { ok: true, value: v };
      if ((v.ds.rop6Waits || '').includes('text')) {
        try {
          await tapUntil(page, 640, 384, (w, b) => w.ds.rop6TextTap !== b.ds.rop6TextTap || w.ds.rop6Text !== b.ds.rop6Text || w.ds.rop6Waits !== b.ds.rop6Waits, 'text advances', 'touch', 5000);
        } catch { /* the next poll decides */ }
      }
      return { ok: false, detail: `waits=${v.ds.rop6Waits}` };
    }, 90000, 'keypad parks');
    const k1 = parseHits(o.ds.rop6MinigameHits).find((h) => h.name === 'Key1');
    assert.deepEqual(k1, { name: 'Key1', x: 371, y: 265, w: 132, h: 100 }, 'Key1 rect (P6-B003 rop6ZoomScale100)');
    const c = center(k1);
    const a = await tapUntil(page, c.x, c.y, (x, b) => (x.ds.rop6MinigameTap || '') !== (b.ds.rop6MinigameTap || ''), 'Key1 routes');
    assert.equal(a.ds.rop6MinigameTap, 'minigame:keypad:key:1', 'keypad Key1 (baseline)');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-taps-keypad'] }, key: a.ds.rop6MinigameTap };
  },
};

/** One title-idle window: main-thread busy %, script %, long tasks per second. */
async function titleWindow(page, cdp, ms) {
  await page.evaluate(() => { window.__dp.lt.length = 0; });
  const m0 = await cdp.send('Performance.getMetrics');
  const w0 = Date.now();
  await page.waitForTimeout(ms); // a fixed MEASUREMENT window (not a wait for state)
  const w1 = Date.now();
  const m1 = await cdp.send('Performance.getMetrics');
  const get = (m, k) => (m.metrics.find((x) => x.name === k) || { value: 0 }).value;
  const wall = (w1 - w0) / 1000;
  const lt = await page.evaluate(() => window.__dp.lt.length);
  return {
    wallS: +wall.toFixed(2),
    busyPct: +((100 * (get(m1, 'TaskDuration') - get(m0, 'TaskDuration'))) / wall).toFixed(1),
    scriptPct: +((100 * (get(m1, 'ScriptDuration') - get(m0, 'ScriptDuration'))) / wall).toFixed(1),
    longTasks: lt,
    longTasksPerS: +(lt / wall).toFixed(2),
  };
}

async function settledTitle(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    const { rop6Paint: still, rop6PaintLive: live, rop6FrameErr: fault } = s.ds;
    assert.ok(!fault, `no title frame fault (${fault})`);
    // Form 33 opens on one background. Wait for all nine static parts
    // and the five live parts (vignette, logo and touch prompt).
    const ready = /^9\/\d+$/.test(still) && /^5\/\d+$/.test(live);
    return ready ? { ok: true, value: s } : { ok: false, detail: `static=${still} live=${live}` };
  }, 60000, 'complete static and animated title');
}

const rop6DpTitleCost = {
  id: 'rop6-dp-title-cost',
  title: 'P6-DP PH-07: title idle at CDP CPU 4x — the fixed title (opaque memo + static raster cache) vs the pre-fix painter (per-frame countOpaque + per-frame draw), same page, before-leg sources served by route',
  layer: 'browser-live',
  tags: ['mobile', 'rop6', 'game6', 'dp', 'perf'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await page.addInitScript(PROBE);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'boot.js'), 'utf8');
    const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop6', 'host', 'frame-input.js'), 'utf8');
    const memoLine = 'pixels += opaqueOf(im.rgba);';
    const rasterLine = "const c2 = cv.getContext('2d');";
    assert.equal(bootSrc.split(memoLine).length, 2, 'one per-part opacity memo');
    assert.equal(appSrc.split(rasterLine).length, 2, 'one title raster allocation');
    // Keep the live passes identical. The reference rescans opacity and
    // forces the real direct painter to redraw the static parts every tick.
    const bootBefore = bootSrc.replace(memoLine, 'pixels += countOpaque(im.rgba);');
    const appBefore = appSrc.replace(rasterLine, 'const c2 = null;');
    const measure = async (variant) => {
      if (variant === 'before') {
        await page.route('**/src/packs/rop6/host/boot.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'cache-control': 'no-store' }, body: bootBefore }));
        await page.route('**/src/packs/rop6/host/frame-input.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'cache-control': 'no-store' }, body: appBefore }));
      }
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const t = await bootFresh(page, baseUrl);
      assert.equal(t.ds.rop6State, 'title', `${variant}: title`);
      await settledTitle(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.waitForTimeout(1500); // let the throttle settle (measurement protocol)
      const w = await titleWindow(page, cdp, 6000);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const paint = (await oracle(page)).ds.rop6Paint;
      if (variant === 'before') { await page.unroute('**/src/packs/rop6/host/boot.js'); await page.unroute('**/src/packs/rop6/host/frame-input.js'); }
      return { ...w, paint };
    };
    const base = await measure('before');
    const fixed = await measure('after');
    ctx.record({ case: 'rop6-dp-title-cost', cpu: 4, before: base, after: fixed });
    // Both variants publish the static source art, regardless of the
    // allocation path. The steady-state CPU window measures the saved work.
    assert.equal(fixed.paint, base.paint, 'identical static parts and source pixels');
    // [p6-VPF] VPF4: the 60% before-floor sat inside the machine-variance
    // band (observed before-busy 57.6/57.7/60+/71 across runs -- VPF3's own
    // workload change 14->11 static parts, 1206198->904419 summed px,
    // lowered the before-leg from the VPF1 81.6%). Relativized gate: the
    // STABLE signal is the drop (always < -50pp: -50.3/-56.5 observed),
    // plus a reachable before-floor (>= 40, holds in every regime).
    assert.ok(base.busyPct >= 40, `the defect reproduces before the fix (busy ${base.busyPct}%)`);
    assert.ok(fixed.busyPct < base.busyPct - 25, `busy drops by > 25 points (${base.busyPct}% -> ${fixed.busyPct}%)`);
    // [p6-INT4] PH2's decode worker removes the title's long tasks on its own, so the 'before'
    // variant (DP's memo reverted) can already sit at 0: then the fix must not add any; otherwise it must drop.
    assert.ok(base.longTasksPerS === 0 ? fixed.longTasksPerS === 0 : fixed.longTasksPerS < base.longTasksPerS, `long tasks/s drop or stay at 0 (${base.longTasksPerS} -> ${fixed.longTasksPerS})`);
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-title-cost'] }, before: base, after: fixed };
  },
};

const rop6DpLoading = {
  id: 'rop6-dp-loading-indicator',
  title: 'P6-DP PH-03: on a throttled network the canvas shows a loading indicator with byte progress while the pack-6 data loads, then hands over to the title',
  layer: 'browser-live',
  tags: ['mobile', 'rop6', 'game6', 'dp', 'loading'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    // ~12 Mbit/s, 40 ms RTT: the ~10 MB data leg takes seconds, not a flash.
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1.5 * 1024 * 1024, uploadThroughput: 512 * 1024 });
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'commit' });
    const samples = [];
    const final = await poll(page, async () => {
      const s = await page.evaluate(() => {
        const c = document.getElementById('game');
        if (!c) return null;
        let lit = -1;
        try {
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          lit = 0;
          for (let i = 0; i < d.length; i += 64) if (d[i] + d[i + 1] + d[i + 2] > 60) lit += 1;
        } catch { lit = -2; }
        return { state: c.dataset.rop6State || null, loading: c.dataset.rop6Loading || null, backing: c.dataset.rop6Backing || null, lit, paint: c.dataset.rop6Paint || null };
      });
      if (s) samples.push(s);
      return s && s.state === 'title' && /^\d+\/\d+$/.test(s.paint || '') ? { ok: true, value: s } : { ok: false, detail: JSON.stringify(s) };
    }, 360000, 'throttled boot reaches the title');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const during = samples.filter((s) => s.state === 'boot' && /^on:/.test(s.loading || ''));
    const kbOf = (s) => Number(String(s.loading).split(':')[1].split('/')[0]);
    ctx.record({ case: 'rop6-dp-loading-indicator', samples: samples.length, during: during.length, first: during[0] || null, last: during[during.length - 1] || null, final });
    assert.ok(during.length >= 3, `the indicator is up during the boot (${during.length} samples of ${samples.length})`);
    assert.ok(during.some((s) => s.lit > 0), 'the indicator puts lit pixels on the canvas while loading');
    assert.ok(kbOf(during[during.length - 1]) > kbOf(during[0]), `byte progress grows (${kbOf(during[0])} KB -> ${kbOf(during[during.length - 1])} KB)`);
    assert.ok(/^off:\d+\/\d+:\d+$/.test(final.loading || ''), `handed over to the title (${final.loading})`);
    assert.ok(kbOf(final) > 5000, `the boot data leg counted > 5 MB (${kbOf(final)} KB)`);
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-loading-indicator'] }, during: during.length, final: final.loading };
  },
};

const dpFontCase = (timeout) => ({
  id: timeout ? 'rop6-dp-font-timeout' : 'rop6-dp-font-face',
  title: timeout
    ? 'P6-DP PH-18: delayed face falls back after the gate and recovers in the same dialogue'
    : 'P6-DP PH-18: first dialogue waits for RoP6NanumGothic and draws with the loaded face',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'dp', 'font'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await page.addInitScript(PROBE);
    // New Game has multiple timed monologues before its first dialogue,
    // well beyond the 5s font gate. Start directly at a dialogue instead.
    await stageBlock(page, baseUrl, 3010);
    let release = null;
    const held = new Promise((r) => { release = r; });
    let fontRequests = 0;
    await page.route('**/assets6/fonts/NanumBarunGothic.ttf', async (route) => {
      fontRequests += 1;
      await held;
      await route.fulfill({ status: 200, contentType: 'font/otf', body: fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'fonts', 'NanumBarunGothic.ttf')) });
    });
    const t = await bootFresh(page, baseUrl);
    assert.equal(t.ds.rop6Font, 'pending', 'the face is registered and loading after the title');
    // [p6-INT3] DP x TXT: ONE fetch serves TXT's hmtx measurer AND the one registration (the
    // FontFace is built from the fetched bytes), so while this route holds the bytes, "loading
    // after the title" is proven by the face's single request being in flight, and the face
    // joins document.fonts when its bytes land (asserted 'loaded' after the release below).
    // Was: a FontFace(url) in document.fonts with status 'loading' here.
    await poll(page, async () => (fontRequests === 1 ? { ok: true, value: 1 } : { ok: false, detail: `font requests ${fontRequests}` }), 20000, 'the face request is in flight after the title');
    const faces = await page.evaluate(() => [...document.fonts].map((f) => `${f.family.replace(/["']/g, '')}:${f.status}`));
    assert.ok(!faces.includes('RoP6NanumGothic:loaded'), `the face is not loaded while its bytes are held (${faces.join(',')})`);
    await toHub(page);
    await tapUntil(page, 1149, 195, (o) => o.ds.rop6State === 'play', 'continue to the dialogue');
    const w = await poll(page, async () => {
      const o = await oracle(page);
      return (o.ds.rop6Waits || '').includes('text') && o.ds.rop6Text ? { ok: true, value: o } : { ok: false, detail: `waits=${o.ds.rop6Waits}` };
    }, 120000, 'the first dialogue line waits for a tap');
    // The skip button can paint first in backing pixels. Only the first
    // dialogue glyph exercises the CSS transform checked below. Count all
    // Nanum draws up to this point so the pending-font guard stays strict.
    const glyph = w.ds.rop6Text.match(/[가-힣]/u)?.[0];
    assert.equal(glyph, '안', 'the first dialogue glyph in block 3010');
    const gated = await page.evaluate((target) => {
      window.__dp.dialogueGlyph = target;
      return window.__dp.text.length;
    }, glyph);
    assert.equal(gated, 0, 'no RoP6NanumGothic text is drawn while the face is pending (the gate holds)');
    assert.equal(w.ds.rop6Font, 'pending');
    if (timeout) {
      await poll(page, async () => {
        const o = await oracle(page);
        assert.equal(o.ds.rop6Text, w.ds.rop6Text, 'same dialogue while waiting');
        const first = await page.evaluate(() => window.__dp.text[0]);
        return o.ds.rop6Font === 'timeout:fallback-face' && first?.face === 'absent'
          ? { ok: true, value: first } : { ok: false, detail: `font=${o.ds.rop6Font}` };
      }, 20000, 'a stalled download permits an explicit fallback');
    }
    release();
    const drawn = await poll(page, async () => {
      const r = await page.evaluate((afterTimeout) => {
        if (afterTimeout) return window.__dp.firstLoaded ? [window.__dp.firstLoaded] : [];
        return window.__dp.text.slice(0, 3);
      }, timeout);
      return r.length ? { ok: true, value: r } : { ok: false, detail: 'no text yet' };
    }, 20000, 'the first line paints once the face loads');
    assert.equal(drawn[0].glyph, glyph, 'sample the dialogue, not the skip button');
    assert.equal(drawn[0].face, 'loaded', `the first dialogue text is drawn with the loaded face (${JSON.stringify(drawn[0])})`);
    assert.equal(drawn[0].a, 2, 'the dialogue text is drawn at 2 backing px per CSS px');
    const f = await oracle(page);
    assert.equal(f.ds.rop6Font, 'loaded:RoP6NanumGothic');
    const facesAfter = await page.evaluate(() => [...document.fonts].map((x) => `${x.family.replace(/["']/g, '')}:${x.status}`));
    assert.ok(facesAfter.includes('RoP6NanumGothic:loaded'), `document.fonts holds the pack-6 face, loaded (${facesAfter.join(',')})`); // [p6-INT3] the registration check, after the bytes land
    assert.equal(fontRequests, 1, 'the face is fetched once');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: [timeout ? 'rop6-dp-font-timeout' : 'rop6-dp-font-face'] }, first: drawn[0], font: f.ds.rop6Font };
  },
});

const rop6DpTitleRasterNull = {
  id: 'rop6-dp-title-raster-null',
  title: '[p6-SFB] DP: the title raster canvas refuses a 2d context (a lost context answers null) — the title still paints direct every frame with the same rop6Paint and no frame fault',
  layer: 'browser-live',
  tags: ['mobile', 'rop6', 'game6', 'dp', 'raster'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const errs = collectErrors(page);
    await installSfbBaseline(page); // SFB_APP_REF only (RED/GREEN A/B: the int3 paintTitle has no fallback)
    // HARNESS-ONLY (the failure being tested): an offscreen canvas sized
    // exactly like the live backing — the title raster — gets no 2d context
    // (a lost context / canvas-memory cap answers null). The live canvas and
    // every other canvas are untouched; the title drawables are ImageBitmaps.
    await page.addInitScript(() => {
      window.__sfbRasterNulls = 0;
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        if (kind === '2d' && this.id !== 'game') {
          const g = document.getElementById('game');
          if (g && this.width > 0 && this.width === g.width && this.height === g.height) {
            window.__sfbRasterNulls += 1;
            return null;
          }
        }
        return orig.call(this, kind, ...rest);
      };
    });
    const booted = await bootFresh(page, baseUrl);
    assert.equal(booted.ds.rop6State, 'title', 'the title shows with the raster context refused');
    const t = await settledTitle(page);
    const ref = await page.context().newPage();
    try {
      await bootFresh(ref, baseUrl);
      const r = await settledTitle(ref);
      assert.equal(t.ds.rop6Paint, r.ds.rop6Paint, 'the direct path paints all static title parts with the same source pixels');
      assert.equal(t.ds.rop6PaintLive.split('/')[0], r.ds.rop6PaintLive.split('/')[0], 'matching live parts');
    } finally { await ref.close(); }
    const nulls = await page.evaluate(() => window.__sfbRasterNulls);
    assert.ok(nulls >= 1, `the sabotage engaged (the raster getContext refused ${nulls}x)`);
    assert.equal(String(t.ds.rop6FrameErr || ''), '', 'no frame fault (the fallback throws nothing)');
    const lit = await page.evaluate(() => {
      const c = document.getElementById('game');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 64) if (d[i] + d[i + 1] + d[i + 2] > 60) n += 1;
      return n;
    });
    assert.ok(lit > 500, `the title paints real pixels direct (${lit} lit samples)`);
    const kept = await poll(page, async () => {
      const o = await oracle(page);
      return /^\d+\/\d+$/.test(String(o.ds.rop6Paint || '')) && (o.ds.rop6FrameErr || '') === ''
        ? { ok: true, value: o } : { ok: false, detail: `paint=${o.ds.rop6Paint} err=${o.ds.rop6FrameErr}` };
    }, 15000, 'the direct title keeps publishing with no fault');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-dp-title-raster-null', paint: t.ds.rop6Paint, nulls, lit, kept: kept.ds.rop6Paint });
    return { coverage: { maps: [], endings: [], features: ['rop6-dp-title-raster-null'] }, paint: t.ds.rop6Paint };
  },
};

export const cases = [
  rop6DpBacking,
  rop6DpBackingDesktop,
  rop6DpOrientation,
  rop6DpTapsHub,
  rop6DpTapsChoice,
  rop6DpTapsFieldHud,
  rop6DpTapsSprite,
  rop6DpSlopField,
  rop6DpTapsKeypad,
  rop6DpTitleCost,
  rop6DpLoading,
  dpFontCase(false),
  dpFontCase(true),
  rop6DpTitleRasterNull, // [p6-SFB] the null-context fallback
];
