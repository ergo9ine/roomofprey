/** Pack 6 first entry guide cases run in the browser against local assets only.
 *
 * Run this module alone through QA_HEADLESS_CASES pointed at this file.
 * The touch case uses a fresh production profile and the raw hub twins.
 * The desktop case uses the inspect block entry from the ht cases.
 * Live switch reads and persisted save reads stay read only.
 * Every dismissal and screen action below is a real Playwright gesture.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import { ingameEntryGuideReady } from './lib/rop6-touch.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

/** Touch context for the fresh production hub case. */
export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

/** Desktop context for the inspect ingame case. */
export const DESKTOP_CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 800 },
};

const EPISODE_TWIN = Object.freeze({ x: 247, y: 340 });
const SHOP_TWIN = Object.freeze({ x: 250, y: 571 });

/**
 * Serve genuine local Pack 6 assets for routes under the assets6 prefix.
 * @param {import('playwright-core').Page} page the browser page to route
 * @returns {Promise<void>}
 */
async function installAssets6Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets6/'),
    async (route) => {
      const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(A6, rel);
      if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
      let body;
      try {
        body = fs.readFileSync(full);
      } catch {
        return route.continue();
      }
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
    },
  );
}

/**
 * Read the canvas dataset oracle and the shell display state.
 * @param {import('playwright-core').Page} page the browser page to read
 * @returns {Promise<{ ds: object, shellDisplay: string | null }>}
 */
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const sh = document.getElementById('rop6-shell');
    return {
      ds: canvas ? { ...canvas.dataset } : {},
      shellDisplay: sh ? getComputedStyle(sh).display : null,
    };
  });
}

/**
 * Poll a read function until it reports success or the timeout expires.
 * @param {import('playwright-core').Page} page the browser page to poll
 * @param {Function} fn the read function returning a poll result object
 * @param {number} timeoutMs the overall wait budget in milliseconds
 * @param {string} describe the wait name used in the timeout error
 * @returns {Promise<object>} the value from the successful poll result
 */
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

/**
 * Tap a design space point on the real canvas with touch or mouse input.
 * @param {import('playwright-core').Page} page the browser page to tap
 * @param {number} dx the design x coordinate
 * @param {number} dy the design y coordinate
 * @param {'touch' | 'mouse'} input the pointer kind to use
 * @param {number} [settleMs] the pause after the gesture in milliseconds
 * @returns {Promise<{ x: number, y: number, top: string }>} the page point tapped
 */
async function tapDesign(page, dx, dy, input, settleMs = 300) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else {
    await page.mouse.move(m.x, m.y);
    await page.mouse.down();
    await page.mouse.up();
  }
  if (settleMs > 0) await page.waitForTimeout(settleMs);
  return m;
}

/**
 * Collect page errors and console errors while a case runs.
 * @param {import('playwright-core').Page} page the browser page to watch
 * @returns {string[]} the live error list filled by the page handlers
 */
function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(
    `pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|404/i.test(m.text())) {
      errs.push(`console:${String(m.text()).slice(0, 160)}`);
    }
  });
  return errs;
}

/**
 * Read the first run ScreenRate cells from the shipped blobs node side.
 * @returns {Promise<object>} the named ScreenRate cell rectangles
 */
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

/**
 * Parse a published hit list string into named rectangles.
 * @param {string} raw the raw hit list from the dataset
 * @returns {{ name: string, x: number, y: number, w: number, h: number }[]} parsed hits
 */
function parseHits(raw) {
  return String(raw || '').split(';').filter(Boolean).map((h) => {
    const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
    return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
  }).filter(Boolean);
}

/**
 * Return the centre point of a hit rectangle in design coordinates.
 * @param {{ x: number, y: number, w: number, h: number }} hit the hit rectangle
 * @returns {{ x: number, y: number }} the rectangle centre
 */
function centreOf(hit) {
  return { x: hit.x + (hit.w >> 1), y: hit.y + (hit.h >> 1) };
}

/**
 * Read the live tutorial switches 0 and 1 and 23 from the shell game switch.
 * @param {import('playwright-core').Page} page the browser page to read
 * @returns {Promise<object>} the live tutorial switch values
 */
async function readLiveSwitches(page) {
  return page.evaluate(() => {
    const gs = document.getElementById('rop6-shell')?._rop6Host?.play?.gameSwitch?.();
    if (!gs) return { sw0: null, sw1: null, sw23: null };
    return {
      sw0: gs.getSwitchTutorial(0),
      sw1: gs.getSwitchTutorial(1),
      sw23: gs.getSwitchTutorial(23),
    };
  });
}

/**
 * Read persisted tutorial switches through the product save reader.
 * The D files JSON comes from the stored envelope in the same read.
 * @param {import('playwright-core').Page} page the browser page to read
 * @returns {Promise<object>} persisted switches and the D files JSON text
 */
async function readPersisted(page) {
  return page.evaluate(async () => {
    const raw = localStorage.getItem('roomofprey6.save');
    if (raw === null) {
      return { dFilesJson: null, sw0: null, sw1: null, sw23: null, aPresent: null };
    }
    const env = JSON.parse(raw);
    const save = await import('/src/packs/rop6/core/save.js');
    const rd = save.readRoP6Save(localStorage);
    return {
      dFilesJson: JSON.stringify(env.dFiles ?? null),
      sw0: rd.gs ? rd.gs.getSwitchTutorial(0) : null,
      sw1: rd.gs ? rd.gs.getSwitchTutorial(1) : null,
      sw23: rd.gs ? rd.gs.getSwitchTutorial(23) : null,
      aPresent: Array.isArray(rd.aPresent) ? rd.aPresent : null,
    };
  });
}

/**
 * Return the guest tick run counter from a dataset snapshot.
 * @param {object} ds the dataset snapshot to read
 * @returns {number | null} the tick run counter or null when unreadable
 */
function tickRun(ds) {
  const run = Number.parseInt(String(ds.rop6Tick || '').split('/')[0], 10);
  return Number.isFinite(run) && run >= 0 ? run : null;
}

/**
 * Read the guest run counter from the shell host clock.
 * @param {import('playwright-core').Page} page the browser page to read
 * @returns {Promise<number | null>} the guest run counter or null when unreadable
 */
async function readGuestRun(page) {
  return page.evaluate(() => {
    const clock = document.getElementById('rop6-shell')?._rop6Host?.clock?.();
    const run = clock ? Number(clock.run) : Number.NaN;
    return Number.isFinite(run) && run >= 0 ? run : null;
  });
}

/**
 * Poll until the entry guide marker equals the wanted value.
 * @param {import('playwright-core').Page} page the browser page to poll
 * @param {string} wanted the exact marker value to wait for
 * @param {number} [timeoutMs] the wait budget in milliseconds
 * @returns {Promise<object>} the oracle snapshot at the wanted marker
 */
async function waitMarker(page, wanted, timeoutMs = 60000) {
  return poll(page, async () => {
    const s = await oracle(page);
    const marker = String(s.ds.rop6EntryGuide || '');
    return marker === wanted
      ? { ok: true, value: s }
      : { ok: false, detail: `marker=${marker || '-'} state=${s.ds.rop6State}` };
  }, timeoutMs, `entry marker ${wanted}`);
}

/**
 * Wait for sixty more guest ticks while no mainmenu marker ever appears.
 * @param {import('playwright-core').Page} page the browser page to poll
 * @param {object} hub the oracle snapshot taken when the hub mounted
 * @returns {Promise<number>} the guest tick counter at the end of the wait
 */
async function waitSixtyTicksNoGuide(page, hub) {
  const start = tickRun(hub.ds);
  assert.ok(start !== null, `guest tick counter readable at the hub (${hub.ds.rop6Tick || '-'})`);
  return poll(page, async () => {
    const s = await oracle(page);
    const marker = String(s.ds.rop6EntryGuide || '');
    if (marker.startsWith('mainmenu:')) {
      throw new Error(`mainmenu guide reappeared after reload (marker=${marker})`);
    }
    const now = tickRun(s.ds);
    const ok = now !== null && now >= start + 60 && marker === '';
    return ok
      ? { ok: true, value: now }
      : { ok: false, detail: `tick=${s.ds.rop6Tick || '-'} start=${start} marker=${marker || '-'}` };
  }, 30000, 'sixty guest ticks with no mainmenu guide');
}

/**
 * Wait until the painted title is showing.
 * @param {import('playwright-core').Page} page the browser page to poll
 * @returns {Promise<object>} the oracle snapshot at the painted title
 */
async function waitPaintedTitle(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    return (s.ds.rop6State === 'title' && painted)
      ? { ok: true, value: s }
      : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles on a painted title');
}

/**
 * Complete the first run ScreenRate form with type 1 and the decision twin.
 * @param {import('playwright-core').Page} page the browser page to tap
 * @param {'touch' | 'mouse'} input the pointer kind to use
 * @returns {Promise<void>}
 */
async function completeScreenRate(page, input) {
  const byName = await screenRateCells();
  for (const nm of ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']) {
    const r = byName[nm];
    assert.ok(r && r.w > 0 && r.h > 0, `ScreenRate cell ${nm} published node side`);
    const c = centreOf(r);
    await tapDesign(page, c.x, c.y, input, 400);
  }
}

/**
 * Tap the painted title and drive through ScreenRate when it shows.
 * @param {import('playwright-core').Page} page the browser page to drive
 * @param {'touch' | 'mouse'} input the pointer kind to use
 * @returns {Promise<object>} the oracle snapshot when the hub mounts
 */
async function tapTitleToHub(page, input) {
  await tapDesign(page, 640, 384, input, 600);
  const leg = await poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6State === 'screenrate') return { ok: true, value: 'screenrate' };
    if (s.ds.rop6State === 'mainmenu') return { ok: true, value: 'hub' };
    return { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 60000, 'the title tap leaves the title');
  if (leg === 'screenrate') await completeScreenRate(page, input);
  return poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu'
      ? { ok: true, value: s }
      : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 60000, 'the hub mounts');
}

const rop6EntryMainTouch = {
  id: 'rop6-entry-main-touch',
  title: 'P6-ENTRY fresh touch hub twins stay consumed behind the mainmenu guide and the episode twin works after reload',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'entry-guide', 'mainmenu', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
    await waitPaintedTitle(page);
    const boot = await oracle(page);
    assert.equal(boot.shellDisplay, 'none', 'production keeps the debug shell hidden');
    await tapTitleToHub(page, 'touch');
    const shown = await waitMarker(page, 'mainmenu:1:shown', 60000);
    assert.equal(shown.ds.rop6State, 'mainmenu', 'page 1 shows over the hub state');
    assert.equal(shown.ds.rop6MainmenuScreen || '', '', 'no hub screen under guide page 1');
    assert.equal(shown.ds.rop6MainmenuHit || '', '', 'no hub hit under guide page 1');
    const liveBefore = await readLiveSwitches(page);
    assert.equal(liveBefore.sw0, 0, 'switch 0 stays unseen at guide page 1');
    const persistedBefore = await readPersisted(page);
    assert.equal(persistedBefore.sw0, 0, 'persisted switch 0 stays unseen at guide page 1');
    const episodeTap = centreOf(EPISODE_TWIN);
    await tapDesign(page, episodeTap.x, episodeTap.y, 'touch', 400);
    const page2 = await waitMarker(page, 'mainmenu:2:shown', 60000);
    assert.equal(page2.ds.rop6State, 'mainmenu', 'the episode twin tap stays behind guide page 2');
    assert.notEqual(page2.ds.rop6State, 'episode', 'no episode opens behind guide page 2');
    assert.equal(page2.ds.rop6MainmenuScreen || '', '', 'no hub screen under guide page 2');
    const livePage2 = await readLiveSwitches(page);
    assert.equal(livePage2.sw0, 0, 'switch 0 finishes only after the final page');
    const shopTap = centreOf(SHOP_TWIN);
    await tapDesign(page, shopTap.x, shopTap.y, 'touch', 400);
    const done = await poll(page, async () => {
      const s = await oracle(page);
      const marker = String(s.ds.rop6EntryGuide || '');
      if (marker !== '') return { ok: false, detail: `marker=${marker}` };
      const live = await readLiveSwitches(page);
      return live.sw0 === 2
        ? { ok: true, value: { s, live } }
        : { ok: false, detail: `switch0=${live.sw0}` };
    }, 60000, 'the mainmenu guide clears with switch 0 seen');
    assert.equal(done.s.ds.rop6State, 'mainmenu', 'the shop twin tap leaves the hub mounted');
    assert.equal(done.s.ds.rop6MainmenuScreen || '', '', 'no hub screen opens from the consumed shop tap');
    const persistedAfter = await readPersisted(page);
    assert.equal(persistedAfter.sw0, 2, 'switch 0 persists after the final page');
    assert.equal(
      persistedAfter.dFilesJson, persistedBefore.dFilesJson,
      'the D files stay untouched through the mainmenu guide',
    );
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
    await waitPaintedTitle(page);
    const hubAgain = await tapTitleToHub(page, 'touch');
    const ticks = await waitSixtyTicksNoGuide(page, hubAgain);
    const liveReload = await readLiveSwitches(page);
    assert.equal(liveReload.sw0, 2, 'switch 0 stays seen after reload');
    const persistedReload = await readPersisted(page);
    assert.equal(persistedReload.sw0, 2, 'persisted switch 0 stays seen after reload');
    await tapDesign(page, episodeTap.x, episodeTap.y, 'touch', 400);
    const episode = await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'episode'
        && s.ds.rop6EpisodeReady === 'forms:28,25'
        && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
      return ok
        ? { ok: true, value: s }
        : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
    }, 60000, 'the episode twin opens the episode after reload');
    const episodeShown = await waitMarker(page, 'episode:1:shown', 60000);
    assert.equal(episodeShown.ds.rop6State, 'episode', 'page 1 shows over the episode state');
    const liveEpisode = await readLiveSwitches(page);
    assert.equal(liveEpisode.sw23, 0, 'switch 23 stays unseen at the episode guide');
    const newHit = parseHits(episodeShown.ds.rop6EpisodeHits)
      .find((h) => h.name === 'new');
    assert.ok(
      newHit && newHit.w > 0 && newHit.h > 0,
      `the new twin is published (${episodeShown.ds.rop6EpisodeHits || '-'})`,
    );
    const newCentre = centreOf(newHit);
    await tapDesign(page, newCentre.x, newCentre.y, 'touch', 400);
    const episodeDone = await poll(page, async () => {
      const s = await oracle(page);
      const marker = String(s.ds.rop6EntryGuide || '');
      if (marker !== '') return { ok: false, detail: `marker=${marker}` };
      const live = await readLiveSwitches(page);
      return live.sw23 === 2
        ? { ok: true, value: { s, live } }
        : { ok: false, detail: `switch23=${live.sw23}` };
    }, 60000, 'the episode guide clears with switch 23 seen');
    assert.equal(
      episodeDone.s.ds.rop6State, 'episode',
      'the new twin tap behind the guide stays on the episode screen',
    );
    assert.notEqual(
      episodeDone.s.ds.rop6State, 'play',
      'the new twin tap behind the guide starts no play',
    );
    assert.ok(
      parseHits(episodeDone.s.ds.rop6EpisodeHits).some((h) => h.name === 'new'),
      `the new twin stays published (${episodeDone.s.ds.rop6EpisodeHits || '-'})`,
    );
    const persistedEpisode = await readPersisted(page);
    assert.equal(persistedEpisode.sw23, 2, 'persisted switch 23 is seen after the episode guide');
    assert.equal(persistedEpisode.sw0, 2, 'persisted switch 0 stays seen through the episode guide');
    const closeHit = parseHits(episodeDone.s.ds.rop6EpisodeHits)
      .find((h) => h.name === 'close');
    assert.ok(
      closeHit && closeHit.w > 0 && closeHit.h > 0,
      `the close twin is published (${episodeDone.s.ds.rop6EpisodeHits || '-'})`,
    );
    const closeCentre = centreOf(closeHit);
    await tapDesign(page, closeCentre.x, closeCentre.y, 'touch', 400);
    const hubBack = await poll(page, async () => {
      const s = await oracle(page);
      const marker = String(s.ds.rop6EntryGuide || '');
      const ok = s.ds.rop6State === 'mainmenu'
        && (s.ds.rop6MainmenuScreen || '') === ''
        && s.ds.rop6Fire === 'tap:episode:close:hub'
        && marker === '';
      return ok
        ? { ok: true, value: s }
        : {
          ok: false,
          detail: `state=${s.ds.rop6State} screen=${s.ds.rop6MainmenuScreen} `
            + `fire=${s.ds.rop6Fire} marker=${marker || '-'}`,
        };
    }, 60000, 'the close twin returns to the hub with no guide');
    assert.equal(String(hubBack.ds.rop6EntryGuide || ''), '', 'no mainmenu guide on the hub return');
    await tapDesign(page, episodeTap.x, episodeTap.y, 'touch', 400);
    const episodeAgain = await poll(page, async () => {
      const s = await oracle(page);
      const marker = String(s.ds.rop6EntryGuide || '');
      const ok = s.ds.rop6State === 'episode'
        && s.ds.rop6EpisodeReady === 'forms:28,25'
        && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''))
        && marker === '';
      return ok
        ? { ok: true, value: s }
        : {
          ok: false,
          detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} `
            + `paint=${s.ds.rop6EpisodePaint} marker=${marker || '-'}`,
        };
    }, 60000, 'the episode twin reopens the episode with no guide');
    assert.equal(String(episodeAgain.ds.rop6EntryGuide || ''), '', 'no episode guide on the next visit');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({
      case: 'rop6-entry-main-touch',
      switch0Before: liveBefore.sw0,
      switch0After: done.live.sw0,
      switch23Before: liveEpisode.sw23,
      switch23After: episodeDone.live.sw23,
      switch23Persisted: persistedEpisode.sw23,
      dFilesUnchanged: persistedAfter.dFilesJson === persistedBefore.dFilesJson,
      guestTicksAfterReload: ticks,
      episodeAfterReload: episode.ds.rop6EpisodeReady,
      episodeAgain: episodeAgain.ds.rop6EpisodeReady,
    });
    return { coverage: { maps: [], endings: [], features: ['rop6-entry-main-touch'] } };
  },
};

/**
 * Enter the named inspect block through the hub play entry lane.
 * The mainmenu guide is mandatory here and leaves switch 0 seen.
 * @param {import('playwright-core').Page} page the browser page to drive
 * @param {string} base the origin base URL without a trailing slash
 * @returns {Promise<object>} the oracle snapshot when play starts
 */
async function enterBlock178035(page, base) {
  await page.goto(`${base}/?game=6&inspect=1&block=178035`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
  let s = await poll(page, async () => {
    const o = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(o.ds.rop6Paint || ''));
    const ok = o.ds.rop6State === 'refused' || o.ds.rop6State === 'mainmenu'
      || o.ds.rop6State === 'screenrate' || (o.ds.rop6State === 'title' && painted);
    return ok
      ? { ok: true, value: o }
      : { ok: false, detail: `state=${o.ds.rop6State} paint=${o.ds.rop6Paint || '-'}` };
  }, 120000, 'inspect boot settles');
  assert.notEqual(s.ds.rop6State, 'refused', `inspect boot refused (${s.ds.rop6Refusal || ''})`);
  await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    if (sh) sh.style.display = 'none';
  });
  if (s.ds.rop6State === 'title') {
    await tapDesign(page, 640, 384, 'mouse', 800);
    s = await poll(page, async () => {
      const o = await oracle(page);
      return (o.ds.rop6State === 'mainmenu' || o.ds.rop6State === 'screenrate')
        ? { ok: true, value: o }
        : { ok: false, detail: `state=${o.ds.rop6State}` };
    }, 60000, 'the title tap leaves the title');
  }
  if (s.ds.rop6State === 'screenrate') {
    await completeScreenRate(page, 'mouse');
    s = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6State === 'mainmenu'
        ? { ok: true, value: o }
        : { ok: false, detail: `state=${o.ds.rop6State}` };
    }, 60000, 'the hub mounts');
  }
  assert.equal(s.ds.rop6State, 'mainmenu', 'the hub mounts over the fresh inspect profile');
  const dismissed = await dismissEntryGuide(
    page, 'mainmenu', { required: true, pointer: 'mouse' });
  assert.equal(dismissed, 2, 'the mandatory mainmenu guide shows both pages');
  const liveHub = await readLiveSwitches(page);
  assert.equal(liveHub.sw0, 2, 'switch 0 is seen before the block entry');
  const entered = await page.evaluate(() => {
    try {
      document.getElementById('rop6-shell')._rop6Hub.playEntry();
      return { ok: true, text: '' };
    } catch (err) {
      return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) };
    }
  });
  assert.equal(entered.ok, true, `the hub play entry runs (${entered.text})`);
  return poll(page, async () => {
    const o = await oracle(page);
    return o.ds.rop6State === 'play'
      ? { ok: true, value: o }
      : { ok: false, detail: `state=${o.ds.rop6State} play=${o.ds.rop6Play || '-'}` };
  }, 60000, 'play entered for block 178035');
}

/**
 * Install the one shot barrier for the ingame guide first body.
 * The first matching request records itself and waits until released.
 * Release continues through the local assets shim by route fallback.
 * @param {import('playwright-core').Page} page the browser page to route
 * @returns {Promise<object>} the slow guide barrier state
 */
async function installSlowGuideArtBarrier(page) {
  let releaseGuide;
  const barrier = new Promise((resolve) => { releaseGuide = resolve; });
  const slowGuide = {
    requested: false,
    released: false,
    pendingStartRun: null,
    ticks: 0,
    release: () => { releaseGuide(); },
  };
  await page.route(
    (url) => url.pathname === '/assets6/blobs/sprite.png/1_481.bin',
    async (route) => {
      slowGuide.requested = true;
      await barrier;
      return route.fallback();
    },
    { times: 1 },
  );
  return slowGuide;
}

/**
 * Track the pending ingame guide against the slow guide art barrier.
 * The first pending marker proves the guide body request already started.
 * Release happens once at least 72 guest ticks pass under that marker.
 * A different marker before release fails at once.
 * @param {import('playwright-core').Page} page the browser page to poll
 * @param {string} marker the entry guide marker from the current snapshot
 * @param {object} slowGuide the slow guide barrier state
 * @returns {Promise<number>} measured guest ticks under the pending guide
 */
async function trackSlowGuidePending(page, marker, slowGuide) {
  if (slowGuide.released) return slowGuide.ticks;
  if (slowGuide.pendingStartRun === null && marker !== 'ingame:1:pending') {
    return slowGuide.ticks;
  }
  assert.ok(
    slowGuide.requested,
    'the guide 481 request started no later than the pending guide',
  );
  if (slowGuide.pendingStartRun !== null) {
    assert.equal(
      marker, 'ingame:1:pending',
      `the guide stays pending while its art waits (ticks=${slowGuide.ticks})`,
    );
  }
  const run = await readGuestRun(page);
  assert.ok(
    run !== null,
    'the guest run counter stayed readable during the pending guide',
  );
  if (slowGuide.pendingStartRun === null) slowGuide.pendingStartRun = run;
  slowGuide.ticks = Math.max(slowGuide.ticks, run - slowGuide.pendingStartRun);
  if (slowGuide.ticks >= 72) {
    slowGuide.released = true;
    slowGuide.release();
  }
  return slowGuide.ticks;
}

/**
 * Drain story prompts with mouse taps until the ingame guide shows.
 * No tap happens while an ingame marker is active and not yet ready.
 * The slow art barrier releases only after the map 169 art hold
 * runs continuously for at least 45 guest ticks with no guide marker
 * and with field idle held at zero.
 * The slow guide barrier releases after at least 72 guest ticks
 * under the pending ingame guide while its first body stays held.
 * @param {import('playwright-core').Page} page the browser page to drive
 * @param {Function} releaseSlowArt releases the held map 169 art request
 * @param {object} slowGuide the slow guide barrier state
 * @returns {Promise<object>} guide snapshot with taps and hold ticks
 */
async function settleToIngameGuide(page, releaseSlowArt, slowGuide) {
  const t0 = Date.now();
  let taps = 0;
  let holdStartRun = null;
  let holdTicks = 0;
  for (;;) {
    const s = await oracle(page);
    const ds = s.ds;
    assert.equal(ds.rop6State, 'play', `stays in play while draining (${ds.rop6Play || ''})`);
    if (Date.now() - t0 > 240000) {
      throw new Error(
        `settle to the ingame guide timed out after ${taps} taps `
        + `(block=${ds.rop6Block} waits=${ds.rop6Waits} popup=${ds.rop6Popup} `
        + `itempop=${ds.rop6ItemPop} hold=${ds.rop6Hold || '-'} idle=${ds.rop6FieldIdle || '-'} `
        + `cross=${String(ds.rop6Cross || '').slice(-160)})`,
      );
    }
    const marker = String(ds.rop6EntryGuide || '');
    const hold = String(ds.rop6Hold || '');
    if (hold.startsWith('169:art:')) {
      assert.equal(
        marker, '',
        `no guide marker while the art hold runs (marker=${marker} hold=${hold})`,
      );
      assert.equal(
        Number(ds.rop6FieldIdle || 0), 0,
        `field idle stays zero while the art hold runs (idle=${ds.rop6FieldIdle || '-'} hold=${hold})`,
      );
      const run = await readGuestRun(page);
      assert.ok(run !== null, `guest run counter readable during the art hold (hold=${hold})`);
      if (holdStartRun === null) holdStartRun = run;
      holdTicks = Math.max(holdTicks, run - holdStartRun);
      if (run - holdStartRun >= 45) releaseSlowArt();
      await page.waitForTimeout(200);
      continue;
    }
    holdStartRun = null;
    const slowGuideTicks = await trackSlowGuidePending(page, marker, slowGuide);
    const guideReady = marker === 'ingame:1:shown' && ingameEntryGuideReady(ds);
    if (marker.startsWith('ingame:') && !guideReady) {
      await page.waitForTimeout(200);
      continue;
    }
    if (guideReady) return { ds, taps, holdTicks, slowGuideTicks };
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    assert.ok(
      !waits.some((k) => k === 'qte' || k === 'minigame' || k === 'talent'),
      `no verdict park waits on this path (waits=${ds.rop6Waits})`,
    );
    const popupLive = String(ds.rop6Popup || '') !== '' && String(ds.rop6Popup || '') !== 'pending';
    const itemPopLive = String(ds.rop6ItemPop || '') !== '';
    if (popupLive) {
      const ph = parseHits(ds.rop6PopupHits)[0];
      const pt = ph ? centreOf(ph) : { x: 640, y: 384 };
      await tapDesign(page, pt.x, pt.y, 'mouse', 300);
      taps += 1;
    } else if (itemPopLive) {
      await tapDesign(page, 640, 384, 'mouse', 300);
      taps += 1;
    } else if (waits.includes('choice')) {
      const rows = parseHits(ds.rop6ChoiceHits).filter((r) => /^row\d+$/.test(r.name));
      if (rows.length < 2) {
        await page.waitForTimeout(200);
        continue;
      }
      const row = rows.find((r) => r.name === 'row0');
      assert.ok(row, `choice row0 published (${ds.rop6ChoiceHits})`);
      const rc = centreOf(row);
      await tapDesign(page, rc.x, rc.y, 'mouse', 400);
      taps += 1;
    } else if (waits.includes('text') || waits.includes('itempop') || waits.includes('printpopup')) {
      await tapDesign(page, 640, 384, 'mouse', 220);
      taps += 1;
    } else {
      await page.waitForTimeout(200);
    }
  }
}

/**
 * Assert the parked frontier fields stayed untouched behind the guide.
 * @param {object} ds the dataset snapshot to check
 * @param {object} held the captured frontier field values
 * @param {string} label the check name used in assertion messages
 * @returns {void}
 */
function assertGuideHeld(ds, held, label) {
  assert.equal(ds.rop6State, 'play', `${label} stays in play`);
  assert.equal(String(ds.rop6Block || ''), held.block, `${label} keeps the parked block`);
  assert.equal(String(ds.rop6HudTap || ''), held.hudTap, `${label} never activates a HUD twin`);
  assert.equal(String(ds.rop6MenuScreen || ''), held.menuScreen, `${label} never opens the menu`);
  assert.equal(String(ds.rop6Cross || ''), held.cross, `${label} never advances the block`);
  assert.equal(String(ds.rop6Waits || ''), '', `${label} keeps the quiet frontier`);
}

const rop6EntryHudMouse = {
  id: 'rop6-entry-hud-mouse',
  title: 'P6-ENTRY desktop ingame guide consumes menu and back HUD clicks and saves switch 1',
  layer: 'browser-live',
  tags: ['desktop', 'mouse', 'rop6', 'game6', 'entry-guide', 'ingame', 'hud', 'inspect'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    let resolveSlowArt;
    const slowArtBarrier = new Promise((resolve) => { resolveSlowArt = resolve; });
    const releaseSlowArt = () => { resolveSlowArt(); };
    await page.route(
      (url) => url.pathname === '/assets6/containers/image123.png',
      async (route) => {
        await slowArtBarrier;
        return route.fallback();
      },
      { times: 1 },
    );
    const slowGuide = await installSlowGuideArtBarrier(page);
    const errs = collectErrors(page);
    let settled;
    try {
      await enterBlock178035(page, base);
      settled = await settleToIngameGuide(page, releaseSlowArt, slowGuide);
    } finally {
      releaseSlowArt();
      slowGuide.release();
    }
    assert.ok(settled.holdTicks >= 45, `the slow art hold ran for ${settled.holdTicks} guest ticks`);
    assert.ok(
      settled.slowGuideTicks >= 72,
      `the slow guide art hold ran for ${settled.slowGuideTicks} guest ticks`,
    );
    const guideDs = settled.ds;
    assert.ok(
      String(guideDs.rop6Block || '').startsWith('169'),
      `the guide waits at the map 169 frontier (block=${guideDs.rop6Block})`,
    );
    assert.equal(
      String(guideDs.rop6Block || ''), '169000',
      `the guide waits at block 169000 (block=${guideDs.rop6Block})`,
    );
    assert.equal(
      String(guideDs.rop6Save || ''), 'saved:169000',
      `block 169000 saved before the guide taps (save=${guideDs.rop6Save || '-'})`,
    );
    const hits = parseHits(guideDs.rop6HudHits);
    const menuHit = hits.find((h) => h.name === '_pnlTMenuBut');
    const backHit = hits.find((h) => h.name === '_pnlTBackBut');
    assert.ok(menuHit && menuHit.w > 0 && menuHit.h > 0, `the menu twin is active (${guideDs.rop6HudHits})`);
    assert.ok(backHit && backHit.w > 0 && backHit.h > 0, `the back twin is active (${guideDs.rop6HudHits})`);
    const liveBefore = await readLiveSwitches(page);
    assert.equal(liveBefore.sw0, 2, 'switch 0 stays seen at the ingame guide');
    assert.equal(liveBefore.sw1, 0, 'switch 1 stays unseen at ingame guide page 1');
    const persistedBefore = await readPersisted(page);
    assert.equal(persistedBefore.sw1, 0, 'persisted switch 1 stays unseen at page 1');
    const held = {
      block: String(guideDs.rop6Block || ''),
      hudTap: String(guideDs.rop6HudTap || ''),
      menuScreen: String(guideDs.rop6MenuScreen || ''),
      cross: String(guideDs.rop6Cross || ''),
    };
    const menuCentre = centreOf(menuHit);
    await tapDesign(page, menuCentre.x, menuCentre.y, 'mouse', 500);
    const page2 = await waitMarker(page, 'ingame:2:shown', 60000);
    assertGuideHeld(page2.ds, held, 'the menu click behind page 1');
    const livePage2 = await readLiveSwitches(page);
    assert.equal(livePage2.sw1, 0, 'switch 1 finishes only after the final page');
    const backCentre = centreOf(backHit);
    await tapDesign(page, backCentre.x, backCentre.y, 'mouse', 500);
    const done = await poll(page, async () => {
      const s = await oracle(page);
      const marker = String(s.ds.rop6EntryGuide || '');
      if (marker !== '') return { ok: false, detail: `marker=${marker}` };
      const live = await readLiveSwitches(page);
      return live.sw1 === 2
        ? { ok: true, value: { s, live } }
        : { ok: false, detail: `switch1=${live.sw1}` };
    }, 60000, 'the ingame guide clears with switch 1 seen');
    assertGuideHeld(done.s.ds, held, 'the back click behind page 2');
    assert.equal(done.live.sw0, 2, 'switch 0 stays seen through the ingame guide');
    assert.equal(done.live.sw1, 2, 'switch 1 is seen after the final page');
    const persistedAfter = await readPersisted(page);
    assert.equal(persistedAfter.sw0, 2, 'persisted switch 0 stays seen');
    assert.equal(persistedAfter.sw1, 2, 'the A tutorial slot saves switch 1 as seen');
    assert.ok(
      Array.isArray(persistedAfter.aPresent) && persistedAfter.aPresent.includes('tutorial'),
      `the tutorial A slot is present after saving (${persistedAfter.aPresent})`,
    );
    assert.equal(
      persistedAfter.dFilesJson, persistedBefore.dFilesJson,
      'no D file mutates while the ingame guide runs',
    );
    const fresh = await oracle(page);
    const freshMenu = parseHits(fresh.ds.rop6HudHits).find((h) => h.name === '_pnlTMenuBut');
    assert.ok(freshMenu && freshMenu.w > 0, `the menu twin republishes after the guide (${fresh.ds.rop6HudHits})`);
    const freshCentre = centreOf(freshMenu);
    await tapDesign(page, freshCentre.x, freshCentre.y, 'mouse', 500);
    const opened = await poll(page, async () => {
      const s = await oracle(page);
      return String(s.ds.rop6MenuScreen || '').startsWith('open:')
        ? { ok: true, value: s }
        : {
          ok: false,
          detail: `menuScreen=${s.ds.rop6MenuScreen || '-'} hudTap=${s.ds.rop6HudTap || '-'}`,
        };
    }, 60000, 'a fresh menu click opens the menu after the guide');
    assert.ok(
      String(opened.ds.rop6HudTap || '').startsWith('mot4:'),
      `the fresh click records the menu mot (${opened.ds.rop6HudTap})`,
    );
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({
      case: 'rop6-entry-hud-mouse',
      taps: settled.taps,
      slowArtTicks: settled.holdTicks,
      slowGuideTicks: settled.slowGuideTicks,
      guideArtRequested: slowGuide.requested,
      block: held.block,
      switch0: done.live.sw0,
      switch1: done.live.sw1,
      dFilesUnchanged: persistedAfter.dFilesJson === persistedBefore.dFilesJson,
      menu: opened.ds.rop6MenuScreen,
    });
    return { coverage: { maps: [169], endings: [], features: ['rop6-entry-hud-mouse'] } };
  },
};

/** The two Pack 6 entry guide browser live cases in run order. */
export const cases = [rop6EntryMainTouch, rop6EntryHudMouse];
