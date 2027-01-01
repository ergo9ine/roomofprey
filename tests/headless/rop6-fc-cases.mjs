/** RoP6 (회색도시 2) [p6-FC] desktop frame continuity — production cases.
 *
 *  Isolated case module (auto-discovered by scripts/rop6-gate.mjs):
 *    QA_HEADLESS_CASES=tests/headless/rop6-fc-cases.mjs node scripts/qa-headless.mjs --filter rop6-fc- --workers 1
 *
 *  Desktop 1440x900, production mode only (/?game=6&nosw=1; the debug shell
 *  is never touched and no asset route shim is installed — the QA server
 *  already serves the pack-6 bytes directly). The per-guest-tick continuity
 *  monitor (tests/headless/lib/rop6-frame-continuity.mjs) is installed
 *  BEFORE the first navigation and phases are marked around real mouse
 *  clicks (page.mouse at design coords through the live canvas rect), with
 *  the one-time entry guides dismissed before each monitored phase so they
 *  cannot pollute the click legs. The page is only OBSERVED through the
 *  canvas dataset oracle (rop6State / rop6Paint / rop6Episode* /
 *  rop6Waits / rop6Text / rop6Banner / rop6FieldHits / rop6FieldCam /
 *  rop6MenuScreen).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import {
  collectContinuityTrace,
  formatContinuitySummary,
  installFrameContinuityMonitor,
  markContinuityPhase,
  parseRop6Cam,
  resetContinuityMonitor,
} from './lib/rop6-frame-continuity.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

/** Canvas dataset oracle (observation only; nothing is written to the page). */
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    return canvas ? { ...canvas.dataset } : {};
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
    await page.waitForTimeout(120);
  }
}

/** Design (1280x768) -> page CSS px through the live canvas box. */
async function toPage(page, dx, dy) {
  return page.evaluate(([dx, dy]) => {
    const canvas = document.getElementById('game');
    const r = canvas.getBoundingClientRect();
    const x = r.left + (dx * r.width) / 1280;
    const y = r.top + (dy * r.height) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
}

/** A real mouse click (move/down/up) at a design point on the canvas. */
async function clickDesign(page, dx, dy) {
  const m = await toPage(page, dx, dy);
  assert.equal(m.top, 'game', `click (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.mouse.move(m.x, m.y);
  await page.mouse.down();
  await page.mouse.up();
  return m;
}

/** A horizontal mouse drag in design units, in 10 mouse move steps. */
async function dragDesign(page, from, to) {
  const a = await toPage(page, from.dx, from.dy);
  const b = await toPage(page, to.dx, to.dy);
  assert.equal(a.top, 'game', 'the drag starts on the canvas');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i += 1) {
    await page.waitForTimeout(24);
    await page.mouse.move(a.x + ((b.x - a.x) * i) / 10, a.y + ((b.y - a.y) * i) / 10);
  }
  await page.mouse.up();
}

/** `name:x,y,w,h;...` -> [{name,x,y,w,h}] (the published hit-list shape). */
const parseEpisodeHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const centre = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });

/** Fresh save: prefer the goal-0 Start twin, else the first live start-*,
 *  else the Episode 0 `new` entry twin a fresh save publishes instead. */
function pickEpisodeStart(hits) {
  const live = hits.filter((h) => h.w > 0 && h.h > 0);
  return live.find((h) => /^start-.*-g0$/.test(h.name))
    || live.find((h) => h.name.startsWith('start-'))
    || live.find((h) => h.name === 'new')
    || null;
}

/** `uid<N>[@hidden|@setM]:x,y,w,h;...` -> [{name,hidden,x,y,w,h}] (field space). */
function parseFieldHits(s) {
  return String(s || '').split(';').filter(Boolean).map((tok) => {
    const m = /^uid(\d+)(@hidden|@set\d+)?:(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(tok.trim());
    return m ? { name: `uid${m[1]}`, hidden: m[2] === '@hidden', x: +m[3], y: +m[4], w: +m[5], h: +m[6] } : null;
  }).filter(Boolean);
}

/** Live field hits in SCREEN design coords: rop6FieldHits rects are
 *  field-space, so the camera comes off before any click point is chosen. */
function liveScreenHits(ds) {
  const cam = parseRop6Cam(ds.rop6FieldCam) || { x: 0, y: 0 };
  const out = [];
  for (const h of parseFieldHits(ds.rop6FieldHits)) {
    if (h.hidden) continue;
    if (h.w <= 0 || h.h <= 0) continue;
    out.push({ name: h.name, x: h.x - cam.x, y: h.y - cam.y, w: h.w, h: h.h });
  }
  return out;
}

/** First design point in [160..1120] x [160..540] on no live hit rect and
 *  clear of the top-right HUD button (x > 1130 && y < 140). */
function findEmptyPoint(rects) {
  for (let dy = 160; dy <= 540; dy += 20) {
    for (let dx = 160; dx <= 1120; dx += 20) {
      if (dx > 1130 && dy < 140) continue;
      const blocked = rects.some((r) => dx >= r.x && dx < r.x + r.w && dy >= r.y && dy < r.y + r.h);
      if (!blocked) return { dx, dy };
    }
  }
  return { dx: 640, dy: 350 };
}

/** Hotspot click point: uid21090 if live, else the first live rect centre,
 *  clamped to [10..1270] x [10..758]. */
function hotspotPoint(rects) {
  const hit = rects.find((r) => r.name === 'uid21090') || rects[0] || null;
  if (!hit) return null;
  const cx = hit.x + (hit.w >> 1);
  const cy = hit.y + (hit.h >> 1);
  return { dx: Math.min(1270, Math.max(10, cx)), dy: Math.min(758, Math.max(10, cy)) };
}

/** The first-run ScreenRate cells (form 31), read NODE-side from the staged
 *  shipped blobs through the same mount the app uses — observation of data,
 *  nothing runs in the page. */
async function screenRateCells() {
  const srm = await import(new URL('../../src/packs/rop6/ui/screen-rate.js', import.meta.url).href);
  const form = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_30.bin')));
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const mount = srm.mountRoP6ScreenRate(form, info, {});
  if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
  const byName = {};
  for (const [nm, el] of mount.byName) byName[nm] = el.rect;
  return byName;
}

/** Title -> (first-run ScreenRate: type 1 + decision) -> hub, with the hub
 *  entry guide dismissed before any monitored phase starts. */
async function walkTitleToMainmenu(page) {
  await poll(page, async () => {
    const ds = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(ds.rop6Paint || ''));
    const ok = (ds.rop6State === 'title' && painted) || ds.rop6State === 'screenrate' || ds.rop6State === 'mainmenu';
    return ok ? { ok: true, value: ds } : { ok: false, detail: `state=${ds.rop6State} paint=${ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles on a painted title');
  await clickDesign(page, 640, 384);
  const leg = await poll(page, async () => {
    const ds = await oracle(page);
    if (ds.rop6State === 'screenrate') return { ok: true, value: 'screenrate' };
    if (ds.rop6State === 'mainmenu') return { ok: true, value: 'hub' };
    return { ok: false, detail: `state=${ds.rop6State}` };
  }, 30000, 'the title tap leaves the title');
  if (leg === 'screenrate') {
    const byName = await screenRateCells();
    for (const nm of ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']) {
      const r = byName[nm];
      await clickDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1));
      await page.waitForTimeout(400);
    }
  }
  await poll(page, async () => {
    const ds = await oracle(page);
    return ds.rop6State === 'mainmenu' ? { ok: true, value: ds } : { ok: false, detail: `state=${ds.rop6State}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
}

/** Poll until the episode screen is up and painting. */
async function waitEpisodeReady(page) {
  return poll(page, async () => {
    const ds = await oracle(page);
    const ok = ds.rop6State === 'episode' && ds.rop6EpisodeReady === 'forms:28,25' && /^(main|side):\d+$/.test(String(ds.rop6EpisodePaint || ''));
    return ok ? { ok: true, value: ds } : { ok: false, detail: `state=${ds.rop6State} ready=${ds.rop6EpisodeReady} paint=${ds.rop6EpisodePaint}` };
  }, 30000, 'the episode screen is up and painting');
}

/** Title -> ScreenRate -> hub -> episode screen (episode guide dismissed). */
async function driveToEpisodeScreen(page) {
  await walkTitleToMainmenu(page);
  await clickDesign(page, 247, 340);
  await waitEpisodeReady(page);
  await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
}

const rop6FcDesktopHubContinuity = {
  id: 'rop6-fc-desktop-hub-continuity',
  title: 'FC desktop hub: mainmenu idle clicks and episode navigation keep guest-tick frame continuity',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'continuity', 'fc'],
  contextOptions: { viewport: { width: 1440, height: 900 } },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const pageErrors = [];
    page.on('pageerror', (error) => { pageErrors.push(String(error && error.message ? error.message : error)); });
    await installFrameContinuityMonitor(page);
    await page.goto(`${base}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    await walkTitleToMainmenu(page);
    await resetContinuityMonitor(page, 'mainmenu-idle');
    await page.waitForTimeout(900);
    await clickDesign(page, 640, 200);
    await page.waitForTimeout(250);
    await clickDesign(page, 640, 200);
    await page.waitForTimeout(400);
    await markContinuityPhase(page, 'episode-nav');
    await clickDesign(page, 247, 340);
    await waitEpisodeReady(page);
    await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
    await page.waitForTimeout(600);
    // The episode guide dismissal just ran inside this navigation; start a
    // fresh idle phase after it so its clicks cannot read as flicker/resize.
    await markContinuityPhase(page, 'episode-idle');
    await page.waitForTimeout(650);
    const { analysis, dropped, err } = await collectContinuityTrace(page);
    assert.ok(pageErrors.length === 0, `pageErrors: ${pageErrors.join(' | ')}`);
    assert.ok(!err, `monitor error: ${err} :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.summary.uniqueTicks >= 20, `uniqueTicks >= 20 :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.abaFlickers.length === 0, `abaFlickers :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.canvasResizes.length === 0, `canvasResizes :: ${formatContinuitySummary(analysis)}`);
    return { summary: analysis.summary, dropped };
  },
};

const rop6FcDesktopPlayClickContinuity = {
  id: 'rop6-fc-desktop-play-click-continuity',
  title: 'FC desktop play: opening, banner sampling, field clicks, drag and HUD toggle keep guest-tick frame continuity',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'continuity', 'fc'],
  contextOptions: { viewport: { width: 1440, height: 900 } },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const pageErrors = [];
    page.on('pageerror', (error) => { pageErrors.push(String(error && error.message ? error.message : error)); });
    await installFrameContinuityMonitor(page);
    await page.goto(`${base}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    await driveToEpisodeScreen(page);
    const startHit = await poll(page, async () => {
      const ds = await oracle(page);
      const hit = pickEpisodeStart(parseEpisodeHits(ds.rop6EpisodeHits));
      return hit ? { ok: true, value: hit } : { ok: false, detail: `episodeHits=${ds.rop6EpisodeHits || '-'}` };
    }, 30000, 'a live start-* or new rect is published');
    const sc = centre(startHit);
    await clickDesign(page, sc.x, sc.y);
    await poll(page, async () => {
      const ds = await oracle(page);
      return ds.rop6State === 'play' ? { ok: true, value: ds } : { ok: false, detail: `state=${ds.rop6State}` };
    }, 60000, 'play starts');
    await dismissEntryGuide(page, 'ingame', { pointer: 'mouse' });
    await resetContinuityMonitor(page, 'opening-and-banner');
    for (let i = 0; i < 50; i += 1) {
      const ds = await oracle(page);
      const waits = String(ds.rop6Waits || '');
      const text = String(ds.rop6Text || '');
      const banner = String(ds.rop6Banner || '');
      const fieldHits = String(ds.rop6FieldHits || '');
      const menuScreen = String(ds.rop6MenuScreen || '');
      if (banner !== '' || waits.includes('goal')) {
        // Sample the Mission Banner animation for ~20 guest ticks first.
        await page.waitForTimeout(700);
        const again = await oracle(page);
        const waitsAgain = String(again.rop6Waits || '');
        const bannerAgain = String(again.rop6Banner || '');
        const textAgain = String(again.rop6Text || '');
        if (bannerAgain !== '' || waitsAgain !== '' || textAgain !== '') {
          await clickDesign(page, 640, 620);
        }
        continue;
      }
      if (/\b(text|choice|mono|printpopup|itempop)\b/.test(waits) || text !== '') {
        await clickDesign(page, 640, 620);
        await page.waitForTimeout(350);
        continue;
      }
      if (fieldHits !== '' && fieldHits !== 'none' && waits === '' && text === '' && banner === '' && menuScreen === '') break;
      await page.waitForTimeout(300);
    }
    await markContinuityPhase(page, 'field-clicks-scrolled');
    const camBefore = parseRop6Cam((await oracle(page)).rop6FieldCam) || { x: 0, y: 0 };
    await page.waitForTimeout(350);
    for (let n = 0; n < 2; n += 1) {
      const pt = findEmptyPoint(liveScreenHits(await oracle(page)));
      await clickDesign(page, pt.dx, pt.dy);
      if (n === 0) await page.waitForTimeout(300);
    }
    const hot = hotspotPoint(liveScreenHits(await oracle(page)));
    if (hot) await clickDesign(page, hot.dx, hot.dy);
    await page.waitForTimeout(450);
    for (let n = 0; n < 2; n += 1) {
      const ds = await oracle(page);
      const waits = String(ds.rop6Waits || '');
      if (!/\b(text|choice|mono|printpopup|itempop)\b/.test(waits) && String(ds.rop6Text || '') === '') break;
      await clickDesign(page, 640, 620);
      await page.waitForTimeout(350);
    }
    await markContinuityPhase(page, 'field-drag-and-unscrolled');
    const camNow = parseRop6Cam((await oracle(page)).rop6FieldCam) || camBefore;
    const from = camNow.x > 0 ? { dx: 360, dy: 360 } : { dx: 920, dy: 360 };
    const to = camNow.x > 0 ? { dx: 920, dy: 360 } : { dx: 360, dy: 360 };
    await dragDesign(page, from, to);
    await page.waitForTimeout(400);
    const pt2 = findEmptyPoint(liveScreenHits(await oracle(page)));
    await clickDesign(page, pt2.dx, pt2.dy);
    await page.waitForTimeout(350);
    try {
      // Briefly toggle the top-right HUD pause/menu, then close it again.
      // Best-effort: a fresh HUD button may not be mounted yet.
      await clickDesign(page, 1222, 57);
      await page.waitForTimeout(350);
      const afterHud = await oracle(page);
      if (String(afterHud.rop6MenuScreen || '') !== '') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(350);
      }
    } catch {
      // Fresh HUD button not mounted yet: the toggle leg is best-effort.
    }
    const { analysis, dropped, err } = await collectContinuityTrace(page);
    assert.ok(pageErrors.length === 0, `pageErrors: ${pageErrors.join(' | ')}`);
    assert.ok(!err, `monitor error: ${err} :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.summary.uniqueTicks >= 30, `uniqueTicks >= 30 :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.camMismatches.length === 0, `camMismatches :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.camOscillations.length === 0, `camOscillations :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.hudDrops.length === 0, `hudDrops :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.faRegressions.length === 0, `faRegressions :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.abaFlickers.length === 0, `abaFlickers :: ${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.canvasResizes.length === 0, `canvasResizes :: ${formatContinuitySummary(analysis)}`);
    return { summary: analysis.summary, dropped };
  },
};

export const cases = [rop6FcDesktopHubContinuity, rop6FcDesktopPlayClickContinuity];
