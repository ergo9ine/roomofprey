/** RoP6 (회색도시 2) [p6-FCM] frame-continuity lane: mobile touch and desktop
 *  fullview=0 letterbox click/viewport stability — production cases.
 *
 *  Isolated case module, auto-discovered by scripts/rop6-gate.mjs
 *  (module-filters.json selects `rop6-fcm-`):
 *    QA_HEADLESS_CASES=tests/headless/rop6-fcm-cases.mjs node scripts/qa-headless.mjs --filter rop6-fcm- --workers 1
 *
 *  Production mode (?game=6&nosw=1, NO ?inspect=1). No `/assets6/` route shim:
 *  scripts/qa-headless.mjs already serves `/assets6/` directly with 206
 *  byte-range support. The frame-continuity monitor is installed BEFORE the
 *  first navigation, phases are marked around the mainmenu/episode idles, and
 *  the collected trace must show no page errors, no monitor error, >= 20
 *  unique guest ticks, zero A-B-A flickers and zero canvas resizes (the resize
 *  check also covers unexpected scrollX/scrollY shifts). Every player leg is a
 *  real gesture — touchscreen taps on the phone profile, mouse move/down/up
 *  on the desktop profile — converted from design coords through the live
 *  `#game` rect, with the page observed only through its canvas dataset.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  collectContinuityTrace,
  formatContinuitySummary,
  installFrameContinuityMonitor,
  markContinuityPhase,
  resetContinuityMonitor,
} from './lib/rop6-frame-continuity.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const sh = document.getElementById('rop6-shell');
    return { ds: canvas ? { ...canvas.dataset } : {}, shellDisplay: sh ? getComputedStyle(sh).display : null };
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
  return page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const top = document.elementFromPoint(x, y)?.id ?? null;
    return { x, y, top };
  }, [dx, dy]);
}

/** A real touchscreen tap at design coords; the point must land on #game. */
async function tapDesignTouch(page, dx, dy) {
  const m = await toPage(page, dx, dy);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.touchscreen.tap(m.x, m.y);
  return m;
}

/** A real mouse click (move/down/up) at design coords; the point must land on #game. */
async function clickDesignMouse(page, dx, dy) {
  const m = await toPage(page, dx, dy);
  assert.equal(m.top, 'game', `click (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.mouse.move(m.x, m.y);
  await page.mouse.down();
  await page.mouse.up();
  return m;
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

/** Boot settles on a painted title (or has already advanced to screenrate/mainmenu). */
async function waitForBootTitle(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const ok = (s.ds.rop6State === 'title' && painted)
      || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles on a painted title (or screenrate/mainmenu)');
}

/** The title gesture leaves the title: first-run ScreenRate, else straight to the hub. */
async function waitLeaveTitle(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the title tap leaves the title');
}

async function waitMainmenu(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the hub mounts');
}

const rop6FcmMobileTouchContinuity = {
  id: 'rop6-fcm-mobile-touch-continuity',
  title: 'FCM mobile: touch title -> screenrate -> mainmenu idle taps -> episode, frame-continuity trace stays flicker/resize-free',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'continuity', 'fcm'],
  contextOptions: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
    await installFrameContinuityMonitor(page);
    await page.goto(`${base}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    const boot = await waitForBootTitle(page);
    if (boot.ds.rop6State === 'title') await tapDesignTouch(page, 640, 384);
    const leg = await waitLeaveTitle(page);
    if (leg.ds.rop6State === 'screenrate') {
      const byName = await screenRateCells();
      for (const nm of ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']) {
        const r = byName[nm];
        assert.ok(r, `screenrate cell ${nm} mounted`);
        await tapDesignTouch(page, r.x + (r.w >> 1), r.y + (r.h >> 1));
        await page.waitForTimeout(400);
      }
    }
    await waitMainmenu(page);
    await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
    await resetContinuityMonitor(page, 'mobile-mainmenu-idle');
    await page.waitForTimeout(750);
    await tapDesignTouch(page, 640, 200);
    await page.waitForTimeout(250);
    await tapDesignTouch(page, 640, 200);
    await page.waitForTimeout(350);
    await tapDesignTouch(page, 247, 340); // the hub's episode twin
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25'
        && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
    }, 30000, 'the episode screen is up and painting');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    await markContinuityPhase(page, 'mobile-episode-idle');
    await page.waitForTimeout(600);
    const { analysis, dropped, err } = await collectContinuityTrace(page);
    assert.equal(pageErrors.length, 0, `no page errors: ${pageErrors.join(' | ')}`);
    assert.ok(!err, `continuity monitor error: ${err}\n${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.summary.uniqueTicks >= 20, `expected >= 20 unique ticks\n${formatContinuitySummary(analysis)}`);
    assert.equal(analysis.abaFlickers.length, 0, `no A-B-A flickers\n${formatContinuitySummary(analysis)}`);
    assert.equal(analysis.canvasResizes.length, 0, `no canvas resizes (or scroll shifts)\n${formatContinuitySummary(analysis)}`);
    return { summary: analysis.summary, dropped };
  },
};

const rop6FcmDesktopFullview0Stability = {
  id: 'rop6-fcm-desktop-fullview0-stability',
  title: 'FCM desktop fullview=0: mouse title -> ScreenTypeBtn0 letterbox -> mainmenu clicks -> episode, frame-continuity trace stays flicker/resize-free',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'continuity', 'fcm'],
  contextOptions: { viewport: { width: 1440, height: 900 } },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page } = ctx;
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
    await installFrameContinuityMonitor(page);
    await page.goto(`${base}/?game=6&nosw=1`, { waitUntil: 'domcontentloaded' });
    const boot = await waitForBootTitle(page);
    if (boot.ds.rop6State === 'title') await clickDesignMouse(page, 640, 384);
    const leg = await waitLeaveTitle(page);
    if (leg.ds.rop6State === 'screenrate') {
      const byName = await screenRateCells();
      // Type 2 is fullview=0: the letterboxed 1280x768 display.
      for (const nm of ['m_pnlTouch_ScreenTypeBtn0', 'm_pnlTouch_DecisionBtn']) {
        const r = byName[nm];
        assert.ok(r, `screenrate cell ${nm} mounted`);
        await clickDesignMouse(page, r.x + (r.w >> 1), r.y + (r.h >> 1));
        await page.waitForTimeout(400);
      }
    }
    await waitMainmenu(page);
    await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
    await resetContinuityMonitor(page, 'fullview0-mainmenu-clicks');
    await page.waitForTimeout(600);
    const rect = await page.evaluate(() => {
      const c = document.getElementById('game');
      if (!c) return { width: 0, height: 0 };
      const r = c.getBoundingClientRect();
      return { width: r.width, height: r.height };
    });
    assert.ok(rect.width > 0 && rect.height > 0, `#game has a non-zero rect (${rect.width}x${rect.height})`);
    const aspect = rect.width / rect.height;
    const wantAspect = 1280 / 768;
    assert.ok(
      Math.abs(aspect - wantAspect) / wantAspect <= 0.1,
      `#game is letterboxed at the 1280/768 aspect (got ${aspect}, rect ${rect.width}x${rect.height})`,
    );
    await clickDesignMouse(page, 640, 200);
    await page.waitForTimeout(250);
    await clickDesignMouse(page, 640, 200);
    await page.waitForTimeout(350);
    await clickDesignMouse(page, 247, 340); // the hub's episode twin
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25';
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady}` };
    }, 30000, 'the episode screen is up and painting');
    await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
    await markContinuityPhase(page, 'fullview0-episode-idle');
    await page.waitForTimeout(600);
    const { analysis, dropped, err } = await collectContinuityTrace(page);
    assert.equal(pageErrors.length, 0, `no page errors: ${pageErrors.join(' | ')}`);
    assert.ok(!err, `continuity monitor error: ${err}\n${formatContinuitySummary(analysis)}`);
    assert.ok(analysis.summary.uniqueTicks >= 20, `expected >= 20 unique ticks\n${formatContinuitySummary(analysis)}`);
    assert.equal(analysis.abaFlickers.length, 0, `no A-B-A flickers\n${formatContinuitySummary(analysis)}`);
    assert.equal(analysis.canvasResizes.length, 0, `no canvas resizes (or scroll shifts)\n${formatContinuitySummary(analysis)}`);
    return { summary: analysis.summary, dropped };
  },
};

export const cases = [rop6FcmMobileTouchContinuity, rop6FcmDesktopFullview0Stability];
