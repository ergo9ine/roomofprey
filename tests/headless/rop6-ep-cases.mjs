/** RoP6 (회색도시 2) [p6-EP] the episode screen by touch — production cases.
 *
 *  Isolated case module (no shared-registry edit):
 *    QA_HEADLESS_CASES=tests/headless/rop6-ep-cases.mjs node scripts/qa-headless.mjs --filter rop6-ep- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect=1; the debug shell is never
 *  touched). Every player leg is a REAL gesture: touchscreen taps / CDP touch
 *  drags on a Pixel-7 portrait profile, the mouse on the desktop case, and
 *  real key presses into the console's own DOM inputs (#rop6-eb-field /
 *  #rop6-eb-cmd — the bridge console a phone player types into). The page is
 *  only OBSERVED (canvas dataset oracle: rop6EpisodeHits / rop6EpisodeTabs /
 *  rop6EpisodeScroll / rop6EpisodeTrans / rop6EpisodeRelease /
 *  rop6EpisodeSound / rop6State / rop6Block / rop6Swaps);
 *  waits poll oracle states, never fixed milliseconds as a pass condition.
 *  The list area is the ANCHORED m_pnlMissionListArea (130,244,979,507), so a
 *  part's max scroll is rows*96 - 507 (part 1: 933, part 2: 2181).
 *  The device rules behind every leg: src/ui/rop6/screens.js [p6-EP] and
 *  .analysis/rop6/audit/EP1-episode-touch.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createToucher, openEpisodeList } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
export const DESKTOP_CONTEXT_OPTIONS = { viewport: { width: 1280, height: 800 } };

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

/** Design (1280x768) -> page CSS px through the live canvas box. [p6-INT3] DP
 *  PH-15: the backing is css x min(dpr, 2) and rop6ToDesign divides by the CSS
 *  size, so the map goes through the CSS rect (c.width put phone taps at 2x). */
async function toPage(page, dx, dy) {
  return page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280; // [p6-INT3] was c.width (the backing)
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
}

async function tapDesign(page, dx, dy, input) {
  const m = await toPage(page, dx, dy);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  return m;
}

/** A finger drag in design units: touchStart, `steps` moves `stepMs` apart,
 *  touchEnd (CDP touch events = the browser's real touch pipeline). The
 *  elapsed time decides flick vs no flick on the device (500 ms window). */
async function dragDesign(page, input, from, to, steps, stepMs) {
  const a = await toPage(page, from.x, from.y);
  const b = await toPage(page, to.x, to.y);
  assert.equal(a.top, 'game', 'the drag starts on the canvas');
  const t0 = Date.now();
  if (input === 'touch') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
    for (let i = 1; i <= steps; i += 1) {
      if (stepMs > 0) await page.waitForTimeout(stepMs);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (let i = 1; i <= steps; i += 1) {
      if (stepMs > 0) await page.waitForTimeout(stepMs);
      await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
    }
    await page.mouse.up();
  }
  return Date.now() - t0;
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const centre = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });
/** __GetAlignBaseValue @0x1f1068 for the episode list (itemH 96, gap 0):
 *  within a quarter row of the end -> max, else the nearest row boundary. */
const alignBase = (v, max) => (v + 24 >= max ? max : Math.max(0, Math.trunc((v + 48) / 96)) * 96);
/** `value/max:count:state` and `relV:speed|-1:target|-1` oracle strings. */
const parseScroll = (s) => { const m = /^(\d+)\/(\d+):(\d+):(\w+)$/.exec(String(s || '')); return m ? { value: +m[1], max: +m[2], count: +m[3], state: m[4] } : null; };
const parseRelease = (s) => { const m = /^(\d+):(-?\d+):(-?\d+)$/.exec(String(s || '')); return m ? { value: +m[1], speed: +m[2], target: +m[3] } : null; };

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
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

/** Fresh boot -> title -> (first-run ScreenRate) -> hub -> episode screen,
 *  then the coupon AddBtn -> form 37 -> token -> submit -> the bridge console
 *  -> `clear all` -> close: every main episode opens (6 structs). */
async function driveToClearedEpisodeScreen(page, baseUrl, input) {
  await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
  await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    return (s.ds.rop6State === 'title' && painted) ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles on a painted title');
  const shell = await oracle(page);
  assert.equal(shell.shellDisplay, 'none', 'production: the debug shell is hidden');
  await tapDesign(page, 640, 384, input);
  const leg = await poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6State === 'screenrate') return { ok: true, value: 'screenrate' };
    if (s.ds.rop6State === 'mainmenu') return { ok: true, value: 'hub' };
    return { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the title tap leaves the title');
  if (leg === 'screenrate') {
    const byName = await screenRateCells();
    for (const nm of ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']) {
      const r = byName[nm];
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input);
      await page.waitForTimeout(400);
    }
  }
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 247, 340, input); // the hub's episode twin
  await poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25' && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
  }, 30000, 'the episode screen is up and painting');
  await dismissEntryGuide(page, 'episode', { pointer: input });
  // The coupon AddBtn (form-28 touch centre 107,350) opens form 37; it may
  // need a second tap while the forms stream in ('coupon:pending').
  await poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6Coupon === 'recommend:shown') return { ok: true, value: s };
    await tapDesign(page, 107, 350, input);
    await page.waitForTimeout(500);
    return { ok: false, detail: `coupon=${s.ds.rop6Coupon} tap=${s.ds.rop6CouponTap}` };
  }, 30000, 'the coupon AddBtn opens form 37');
  await tapDesign(page, 741, 224, input); // the token field twin
  // The console's own DOM inputs: a finger taps the field (a mouse clicks it)
  // and the player types on the keyboard.
  const press = (sel) => (input === 'touch' ? page.locator(sel).tap() : page.locator(sel).click());
  await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 15000 });
  await press('#rop6-eb-field');
  await page.keyboard.type('TOKEN9');
  await tapDesign(page, 1052, 224, input); // submit (task 48) -> the console opens through the gate
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Console === 'open' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console} tap=${s.ds.rop6CouponTap}` };
  }, 30000, 'submit opens the bridge console');
  await press('#rop6-eb-cmd');
  await page.keyboard.type('clear all');
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Console === 'closed:RESTART' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console}` };
  }, 30000, 'clear all ran');
  await tapDesign(page, 178, 131, input); // form 37's close twin
  const closed = await poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6Coupon === 'closed:close-twin' && /^\d+\/6:0,1,2,3,4,5$/.test(String(s.ds.rop6EpisodeTabs || '')) && s.ds.rop6EpisodeTrans === 'idle';
    return ok ? { ok: true, value: s } : { ok: false, detail: `coupon=${s.ds.rop6Coupon} tabs=${s.ds.rop6EpisodeTabs} trans=${s.ds.rop6EpisodeTrans}` };
  }, 30000, 'form 37 closed; six episode structs listed');
  // [p6-INT3] the close twin flips rop6Coupon inside the pointer handler, but the canvas
  // loses form 37's full-screen dim (rgba(0,0,0,0.45)) only when the next guest tick
  // repaints (TK: one paint per 30 fps tick) — a pixel read in between saw the arrow fill
  // x 0.55. Wait for a tick that ran AFTER the close was observed (TK's rop6Tick counter).
  const tickOf = (s) => Number(String(s.ds.rop6Tick || '0').split('/')[0]);
  const t0 = tickOf(closed);
  await poll(page, async () => {
    const s = await oracle(page);
    return tickOf(s) > t0 ? { ok: true, value: s } : { ok: false, detail: `tick=${s.ds.rop6Tick} closedAt=${t0}` };
  }, 10000, 'a guest tick repaints the episode screen after form 37 closed');
  const overview = await oracle(page);
  assert.equal(overview.ds.rop6EpisodeMode, '0');
  assert.ok(parseHits(overview.ds.rop6EpisodeHits).some((h) => h.name === 'new'));
  assert.doesNotMatch(overview.ds.rop6EpisodeHits, /(?:start-|tab\d:)/);
  await openEpisodeList(page, (x, y) => tapDesign(page, x, y, input));
  const list = await oracle(page);
  assert.doesNotMatch(list.ds.rop6EpisodeHits, /(?:new:|continue:|down\d:)/);
  return list;
}

async function waitIdle(page, describe) {
  return poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6EpisodeTrans === 'idle' && /:idle$/.test(String(s.ds.rop6EpisodeScroll || ''));
    return ok ? { ok: true, value: s } : { ok: false, detail: `trans=${s.ds.rop6EpisodeTrans} scroll=${s.ds.rop6EpisodeScroll}` };
  }, 20000, describe);
}

/** Tap an arrow by its published twin and wait for the fade to finish on
 *  the expected struct. */
async function arrow(page, input, side, wantStruct) {
  const s0 = await waitIdle(page, `idle before the ${side} arrow`);
  const h = parseHits(s0.ds.rop6EpisodeHits).find((x) => x.name === `arrow-${side}`);
  assert.ok(h, `the ${side} arrow is published (hits ${s0.ds.rop6EpisodeHits})`);
  const c = centre(h);
  await tapDesign(page, c.x, c.y, input);
  const fire = await poll(page, async () => {
    const s = await oracle(page);
    return /^tap:episode:arrow:/.test(String(s.ds.rop6Fire)) ? { ok: true, value: s.ds.rop6Fire } : { ok: false, detail: `fire=${s.ds.rop6Fire}` };
  }, 10000, `${side} arrow tap recorded`);
  assert.equal(fire, `tap:episode:arrow:${side}:to:${wantStruct}`, `${side} arrow targets struct ${wantStruct}`);
  const s = await waitIdle(page, `the fade to struct ${wantStruct} finishes`);
  assert.match(String(s.ds.rop6EpisodeTabs), new RegExp(`^${wantStruct}/6:`), `struct ${wantStruct} is shown (${s.ds.rop6EpisodeTabs})`);
  assert.match(String(s.ds.rop6EpisodeSwitch), new RegExp(`^${wantStruct}:${wantStruct}@10$`), `the switch landed on fade tick 10 (${s.ds.rop6EpisodeSwitch})`);
  return s;
}

/** Drag the list until the Start twin of `goal` shows, then tap it. */
async function scrollToGoalAndStart(page, input, goal, { flick = false } = {}) {
  let s = await waitIdle(page, 'idle before scrolling');
  let hit = null;
  const drags = [];
  for (let k = 0; k < 6 && !hit; k += 1) {
    hit = parseHits(s.ds.rop6EpisodeHits).find((x) => new RegExp(`^start-\\d+-g${goal}$`).test(x.name) && x.h >= 60) ?? null;
    if (hit) break;
    // A drag on the row text (x 620: no twin there): finger up 440 design px.
    // A flick must end within the device's 500 ms window: 3 moves, no waits.
    const ms = flick
      ? await dragDesign(page, input, { x: 620, y: 700 }, { x: 620, y: 260 }, 3, 0)
      : await dragDesign(page, input, { x: 620, y: 700 }, { x: 620, y: 260 }, 22, 45);
    s = await waitIdle(page, `the list settles after drag ${k + 1}`);
    drags.push({ ms, scroll: s.ds.rop6EpisodeScroll, fire: s.ds.rop6Fire, release: s.ds.rop6EpisodeRelease });
  }
  assert.ok(hit, `goal ${goal}'s Start twin shows after scrolling (${JSON.stringify(drags)})`);
  const c = centre(hit);
  await tapDesign(page, c.x, c.y, input);
  return { hit, drags };
}

/** The Start tap of `goal` fired its first script `block`: the row verb's own
 *  record (rop6Fire) plus the cross trail, whose FIRST step is the fired
 *  slot (`map-first-slot:<block>`). rop6Block alone races: a short first
 *  block crosses to its map's band (e.g. 1051 -> 68000) within one poll. */
async function waitStarted(page, goal, block) {
  return poll(page, async () => {
    const s = await oracle(page);
    const cross = String(s.ds.rop6Cross || '').split('>');
    const ok = s.ds.rop6State === 'play' && s.ds.rop6EntryVia === 'episode-firestart'
      && s.ds.rop6Fire === `tap:episode:row:started:${goal}` && cross[0] === `map-first-slot:${block}`;
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} fire=${s.ds.rop6Fire} cross=${String(s.ds.rop6Cross || '').slice(0, 90)}` };
  }, 20000, `the Start twin of goal ${goal} fires block ${block}`);
}

/** One canvas pixel at a design point (observation only). */
async function pixelAtDesign(page, dx, dy) {
  return page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(Math.floor((lx * c.width) / 1280), Math.floor((ly * c.height) / 768), 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [dx, dy]);
}

async function waitMap(page, map) {
  return poll(page, async () => {
    const s = await oracle(page);
    const swaps = String(s.ds.rop6Swaps || '');
    const ok = new RegExp(`\\|${map}:\\d+`).test(swaps);
    // Text waits are answered by the player's tap (centre), never by the loop.
    if (!ok && /text/.test(String(s.ds.rop6Waits || ''))) await tapDesign(page, 640, 384, 'touch').catch(() => {});
    return ok ? { ok: true, value: s } : { ok: false, detail: `swaps=${swaps.slice(-80)} block=${s.ds.rop6Block} waits=${s.ds.rop6Waits}` };
  }, 60000, `map ${map} is shown`);
}

const rop6EpPart2Start = {
  id: 'rop6-ep-part2-start',
  title: 'EP: after the console clear all, the episode arrows switch parts by touch (wrap both ways) and part 2\'s first row starts by its Start twin',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const s0 = await driveToClearedEpisodeScreen(page, baseUrl, 'touch');
    assert.match(String(s0.ds.rop6EpisodeTabs), /^0\/6:/, 'a fresh save opens on struct 0');
    assert.ok(parseHits(s0.ds.rop6EpisodeHits).some((h) => h.name === 'arrow-left'), 'the arrows show with six structs');
    // The finger sees what it taps: both Form-28 arrow sprites (252:0/4) carry real painted contrast.
    const arrowSpread = async (rx, ry, rw, rh) => page.evaluate(([x, y, w, h]) => {
      const c = document.getElementById('game');
      const x0 = Math.max(0, Math.floor((x * c.width) / 1280));
      const y0 = Math.max(0, Math.floor((y * c.height) / 768));
      const cw = Math.min(c.width - x0, Math.max(1, Math.ceil((w * c.width) / 1280)));
      const ch = Math.min(c.height - y0, Math.max(1, Math.ceil((h * c.height) / 768)));
      const d = c.getContext('2d').getImageData(x0, y0, cw, ch).data;
      let lo = 255; let hi = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        if (l < lo) lo = l;
        if (l > hi) hi = l;
      }
      return Math.round(hi - lo);
    }, [rx, ry, rw, rh]);
    const sl = await arrowSpread(0, 304, 100, 118);
    const sr = await arrowSpread(1180, 304, 100, 118);
    assert.ok(sl > 40 && sr > 40, `the arrow sprites are painted (left spread ${sl}, right spread ${sr})`);
    await arrow(page, 'touch', 'right', 1);
    await arrow(page, 'touch', 'left', 0);
    await arrow(page, 'touch', 'left', 5); // wraps to count-1
    await arrow(page, 'touch', 'right', 0); // wraps to 0
    const s1 = await arrow(page, 'touch', 'right', 1);
    assert.match(String(s1.ds.rop6EpisodeListed), /^1:120,101,102,41,/, `part 2 lists its ordinal ladder (${String(s1.ds.rop6EpisodeListed).slice(0, 40)})`);
    assert.match(String(s1.ds.rop6EpisodeScroll), /^0\//, 'the switch reset the scroll');
    const first = parseHits(s1.ds.rop6EpisodeHits).find((h) => h.name === 'start-0-g120');
    assert.ok(first, `part 2's first row publishes its Start twin (${s1.ds.rop6EpisodeHits})`);
    const c = centre(first);
    await tapDesign(page, c.x, c.y, 'touch');
    const st = await waitStarted(page, 120, 1052); // goal 120 fires its first script 1052
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-part2-start', tabs: s1.ds.rop6EpisodeTabs, listed: String(s1.ds.rop6EpisodeListed).slice(0, 60), fire: st.ds.rop6Fire, cross: String(st.ds.rop6Cross || '').slice(0, 90), swaps: String(st.ds.rop6Swaps || '').slice(-60) });
    return { coverage: { maps: [], endings: [], features: ['rop6-ep-part2-start'] }, block: 1052 };
  },
};

const rop6EpScrollRow24 = {
  id: 'rop6-ep-scroll-goal24-map20',
  title: 'EP: after the console clear all, a finger drag scrolls part 1\'s list 1:1 and snaps to a row; goal 24\'s Start twin starts block 1020 and map 20 shows',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const s0 = await driveToClearedEpisodeScreen(page, baseUrl, 'touch');
    assert.match(String(s0.ds.rop6EpisodeTabs), /^0\/6:/);
    assert.equal(parseHits(s0.ds.rop6EpisodeHits).some((h) => /-g24$/.test(h.name)), false, 'goal 24 (slot 11) is below the list unscrolled');
    // Tap vs drag as the device classifies it: a drag that starts on a BOUND
    // Detail twin (slot 1 = goal 0, which has sub-goals) presses it and never
    // scrolls; one that starts on goal 111's Detail area (slot 0, no
    // sub-goals: no Detail clone, cmp/beq @0x1dc450) scrolls 50 px and snaps
    // to row 1 (align(50) = 96).
    await dragDesign(page, 'touch', { x: 920, y: 388 }, { x: 920, y: 338 }, 10, 70);
    const pressed = await waitIdle(page, 'a drag from a bound Detail twin settles');
    assert.match(String(pressed.ds.rop6EpisodeScroll), /^0\/933:15:idle$/, `a pressed twin keeps the list still; max = 15*96 - 507 (${pressed.ds.rop6EpisodeScroll})`);
    assert.equal(pressed.ds.rop6Fire, 'tap:episode:list:press:release', 'released off the pressed Detail twin: no fire');
    await dragDesign(page, 'touch', { x: 920, y: 300 }, { x: 920, y: 250 }, 10, 70);
    const moved = await waitIdle(page, 'a drag from an unbound Detail area settles');
    assert.match(String(moved.ds.rop6EpisodeScroll), /^96\/933:15:idle$/, `the unbound Detail area scrolls 1:1 and snaps (${moved.ds.rop6EpisodeScroll})`);
    assert.equal(moved.ds.rop6Fire, 'tap:episode:list:container:release');
    const mr = parseRelease(moved.ds.rop6EpisodeRelease);
    assert.ok(mr && mr.speed === -1 && alignBase(mr.value, 933) === 96, `the finger let go at ~50 (1:1, no flick event) and the align took row 1 (${moved.ds.rop6EpisodeRelease})`);
    const { hit, drags } = await scrollToGoalAndStart(page, 'touch', 24);
    assert.match(hit.name, /^start-11-g24$/, 'goal 24 is slot 11');
    for (const d of drags) {
      assert.match(String(d.fire), /^tap:episode:list:container:release$/, `a slow drag is a container release, never a flick or a fire (${d.fire}, ${d.ms} ms)`);
      const sc = parseScroll(d.scroll);
      const rel = parseRelease(d.release);
      assert.ok(sc && rel, `scroll + release published (${d.scroll} / ${d.release})`);
      assert.equal(sc.max, 933, 'part 1: 15*96 - 507');
      assert.equal(rel.speed, -1, `a ${d.ms} ms drag feeds the container no flick event (500 ms window)`);
      assert.equal(sc.value, alignBase(rel.value, sc.max), `let go at ${rel.value}, settled by __GetAlignBaseValue (${d.scroll})`);
    }
    const st = await waitStarted(page, 24, 1020); // goal 24 fires its first script 1020
    const m = await waitMap(page, 20);
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-scroll-goal24-map20', drags, fire: st.ds.rop6Fire, cross: String(st.ds.rop6Cross || '').slice(0, 90), swaps: String(m.ds.rop6Swaps || '').slice(-80) });
    return { coverage: { maps: [20], endings: [], features: ['rop6-ep-scroll-goal24-map20'] }, block: 1020 };
  },
};

const rop6EpFlickLastRow = {
  id: 'rop6-ep-flick-part2-last',
  title: 'EP: a quick finger flick carries part 2\'s list (the longest, 28 rows) to its end; the last row\'s Start twin starts block 1051',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await driveToClearedEpisodeScreen(page, baseUrl, 'touch');
    await arrow(page, 'touch', 'right', 1);
    const { hit, drags } = await scrollToGoalAndStart(page, 'touch', 119, { flick: true });
    assert.match(hit.name, /^start-27-g119$/, 'the last row of part 2 is slot 27');
    // Every release is checked against the container rules: a flick of speed
    // s adds trunc(s/10) rows to the let-go value and the target snaps
    // (__SetFlickTargetValue -> __GetAlignBaseValue); the list settles there.
    let carried = 0;
    for (const d of drags) {
      const sc = parseScroll(d.scroll);
      const rel = parseRelease(d.release);
      assert.ok(sc && rel, `scroll + release published (${d.scroll} / ${d.release})`);
      assert.equal(sc.max, 2181, 'part 2 (28 rows): 28*96 - 507');
      const m = /:flick(\d+)$/.exec(String(d.fire));
      const rows = m ? Math.trunc(Number(m[1]) / 10) : 0;
      if (!m || rows === 0 || rel.target === -1) {
        assert.equal(sc.value, alignBase(rel.value, sc.max), `no flick rows: the release aligned (${d.fire} / ${d.release} / ${d.scroll})`);
        continue;
      }
      assert.equal(rel.speed, Number(m[1]), 'the published release carries the flick speed');
      const want = alignBase(rel.value + rows * 96, sc.max);
      assert.equal(rel.target, want, `flick ${m[1]} from ${rel.value}: +${rows} rows -> target ${want}`);
      assert.equal(sc.value, want, `the flick carried the list to its target (${d.scroll})`);
      if (want > alignBase(rel.value, sc.max)) carried += 1;
    }
    assert.ok(carried >= 1, `at least one flick carried the list past where a plain release would snap (${JSON.stringify(drags)})`);
    const st = await waitStarted(page, 119, 1051); // goal 119 fires its first script 1051
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-flick-part2-last', drags, fire: st.ds.rop6Fire, cross: String(st.ds.rop6Cross || '').slice(0, 90) });
    return { coverage: { maps: [], endings: [], features: ['rop6-ep-flick-part2-last'] }, block: 1051 };
  },
};

const rop6EpDesktopMouse = {
  id: 'rop6-ep-desktop-mouse',
  title: 'EP desktop: the same episode screen by mouse — arrow to part 3, drag its list, start goal 166 (the last row)',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'ep', 'desktop'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await driveToClearedEpisodeScreen(page, baseUrl, 'mouse');
    await arrow(page, 'mouse', 'right', 1);
    const s2 = await arrow(page, 'mouse', 'right', 2);
    assert.match(String(s2.ds.rop6EpisodeListed), /^2:127,/, 'part 3 lists goal 127 first');
    const { hit } = await scrollToGoalAndStart(page, 'mouse', 166);
    assert.match(hit.name, /^start-11-g166$/);
    const st = await waitStarted(page, 166, 1064); // goal 166 fires its first script 1064
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-desktop-mouse', fire: st.ds.rop6Fire, cross: String(st.ds.rop6Cross || '').slice(0, 90) });
    return { coverage: { maps: [], endings: [], features: ['rop6-ep-desktop-mouse'] }, block: 1064 };
  },
};

/** Tap a published tab twin and wait for its verb AND its device sound
 *  (OnAction_MissionListBtn_Up @0x1db368: the switch or the close, then
 *  PlayUISoundFx by page). The sound oracle counts plays, so a repeat of the
 *  same name is still seen. */
async function tapTab(page, hit, wantFire, wantSound) {
  const n0 = Number(String((await oracle(page)).ds.rop6EpisodeSound || '0:').split(':')[0]) || 0;
  const c = centre(hit);
  await tapDesign(page, c.x, c.y, 'touch');
  return poll(page, async () => {
    const s = await oracle(page);
    const snd = String(s.ds.rop6EpisodeSound || '');
    const ok = s.ds.rop6Fire === wantFire && snd === `${n0 + 1}:ui-play:${wantSound}:450`;
    return ok ? { ok: true, value: s } : { ok: false, detail: `fire=${s.ds.rop6Fire} sound=${snd} (want ${n0 + 1}:ui-play:${wantSound}:450)` };
  }, 15000, `${hit.name}: ${wantFire} + ${wantSound}`);
}

const rop6EpTabsSideStart = {
  id: 'rop6-ep-tabs-side-start',
  title: 'EP: after the console clear all, the mission-type tabs switch pages by touch and play the device\'s tab sounds (main / secret mission button, also on the current tab), and a side row\'s Start twin starts side story 6',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const s0 = await driveToClearedEpisodeScreen(page, baseUrl, 'touch');
    assert.equal(s0.ds.rop6EpisodePage, '0');
    assert.equal(s0.ds.rop6EpisodeSound, undefined, 'no tab sound before a tab tap');
    const hits0 = parseHits(s0.ds.rop6EpisodeHits);
    const tab0 = hits0.find((h) => h.name === 'tab0');
    const tab1 = hits0.find((h) => h.name === 'tab1');
    assert.ok(tab0 && tab1, `clear all also opens the side stories: the Main and ShortStory tabs show (${s0.ds.rop6EpisodeHits})`);
    assert.equal(hits0.some((h) => h.name === 'tab2'), false, 'no type-2 side rows offline: the Secret tab stays hidden');
    // Another tab: __ChangeMissionListType(1), then "episode_menu_secret_mission_btn" (bl @0x1db3ec).
    await tapTab(page, tab1, 'tap:episode:tab:1', 'episode_menu_secret_mission_btn');
    const s1 = await waitIdle(page, 'idle on page 1');
    assert.equal(s1.ds.rop6EpisodePage, '1');
    assert.match(String(s1.ds.rop6EpisodeScroll), /^0\/0:3:idle$/, `page 1 lists 3 side rows: 288 < 507, no scroll (${s1.ds.rop6EpisodeScroll})`);
    const side = parseHits(s1.ds.rop6EpisodeHits).filter((h) => /^(start|unlock)-\d+-e\d+$/.test(h.name));
    assert.deepEqual(side.map((h) => h.name), ['start-0-e6', 'start-1-e7', 'start-2-e8'], `the side rows' Start twins (${s1.ds.rop6EpisodeHits})`);
    // Current Up closes with the same sound. The overview offers Down again.
    const sAgain = await tapTab(page, tab1, 'tap:episode:tab:1:close', 'episode_menu_secret_mission_btn');
    assert.equal(sAgain.ds.rop6EpisodePage, '1');
    const overview = await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6EpisodeMode === '0' ? { ok: true, value: s } : { ok: false, detail: s.ds.rop6EpisodeMode };
    }, 15000, 'current Up returns to the overview');
    assert.match(overview.ds.rop6EpisodeHits, /down1:/);
    assert.match(overview.ds.rop6EpisodeHits, /new:/);
    assert.doesNotMatch(overview.ds.rop6EpisodeHits, /(?:start-|tab\d:)/);
    await openEpisodeList(page, (x, y) => tapDesign(page, x, y, 'touch'), 1);
    // Back to Main: "episode_menu_main_mission_btn" (bl @0x1db3be); the scroll resets.
    await tapTab(page, tab0, 'tap:episode:tab:0', 'episode_menu_main_mission_btn');
    const s2 = await waitIdle(page, 'idle on page 0');
    assert.equal(s2.ds.rop6EpisodePage, '0');
    assert.match(String(s2.ds.rop6EpisodeScroll), /^0\/933:15:idle$/, `page 0 again, from the top (${s2.ds.rop6EpisodeScroll})`);
    await tapTab(page, tab1, 'tap:episode:tab:1', 'episode_menu_secret_mission_btn');
    const s3 = await waitIdle(page, 'idle on page 1 again');
    const row = parseHits(s3.ds.rop6EpisodeHits).find((h) => h.name === 'start-0-e6');
    assert.ok(row, `side row 0 (episode 6) publishes its Start twin (${s3.ds.rop6EpisodeHits})`);
    const rc = centre(row);
    await tapDesign(page, rc.x, rc.y, 'touch');
    const st = await poll(page, async () => {
      const s = await oracle(page);
      const cross = String(s.ds.rop6Cross || '').split('>');
      const ok = s.ds.rop6State === 'play' && s.ds.rop6EntryVia === 'episode-firestart'
        && s.ds.rop6Fire === 'tap:episode:side:started:6' && cross[0] === 'map-first-band:113000';
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} fire=${s.ds.rop6Fire} cross=${String(s.ds.rop6Cross || '').slice(0, 90)}` };
    }, 20000, 'the side row Start twin starts side story 6 (band 113000)');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-tabs-side-start', sound: st.ds.rop6EpisodeSound, side: side.map((h) => h.name), fire: st.ds.rop6Fire, cross: String(st.ds.rop6Cross || '').slice(0, 90) });
    return { coverage: { maps: [], endings: [], features: ['rop6-ep-tabs-side-start'] }, block: 113000 };
  },
};

/** [p6-HUB] G1: fresh boot -> title -> (first-run ScreenRate) -> hub ->
 *  the episode screen (UNCLEARED: one struct, entries showing). */
async function driveToFreshEpisodeScreen(page, baseUrl, input) {
  await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
  await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    return (s.ds.rop6State === 'title' && painted) ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles on a painted title');
  await tapDesign(page, 640, 384, input);
  const leg = await poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6State === 'screenrate') return { ok: true, value: 'screenrate' };
    if (s.ds.rop6State === 'mainmenu') return { ok: true, value: 'hub' };
    return { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the title tap leaves the title');
  if (leg === 'screenrate') {
    const byName = await screenRateCells();
    for (const nm of ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']) {
      const r = byName[nm];
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input);
      await page.waitForTimeout(400);
    }
  }
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 247, 340, input); // the hub's episode twin
  const up = await poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25' && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
  }, 30000, 'the episode screen is up and painting');
  await dismissEntryGuide(page, 'episode', { pointer: input });
  return up;
}

const rop6EpCloseBack = {
  id: 'rop6-ep-close-back',
  title: 'EP [p6-HUB] G1: the close twin is published; its sliver tap returns to the hub, and the overlap point still starts the entry (entry-first)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const s0 = await driveToFreshEpisodeScreen(page, baseUrl, 'touch');
    const close = parseHits(s0.ds.rop6EpisodeHits).find((h) => h.name === 'close');
    assert.ok(close, `the close cell is published (${s0.ds.rop6EpisodeHits})`);
    assert.deepEqual([close.x, close.y, close.w, close.h], [0, 0, 139, 139], 'm_pnlTouch_CloseBtn @0xef0 binder geometry');
    // Close button (0,0,139,139) is anchored at top-left, disjoint from anchored entry twins:
    await tapDesign(page, 69, 69, 'touch');
    const hub = await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'mainmenu' && (s.ds.rop6MainmenuScreen || '') === '' && s.ds.rop6Fire === 'tap:episode:close:hub';
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} screen=${s.ds.rop6MainmenuScreen} fire=${s.ds.rop6Fire}` };
    }, 20000, 'the close tap returns to the hub (CheckClose case 0 -> MainMenu)');
    assert.match(String(hub.ds.rop6Mainmenu || ''), /^hub:5:/, 'the hub re-mounts fresh (5 twins; the epi part reads epi-1 from the screenrate decision save)');
    assert.equal(hub.ds.rop6MainmenuCont || '', '', 'fresh hub: no continue line');
    await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
    // Back in: tap the anchored entry-new center (641,361 inside 497,300,289,123) to start New Game.
    await tapDesign(page, 247, 340, 'touch'); // the hub's episode twin again
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25' && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
    }, 30000, 'the episode screen re-opens and paints');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    await tapDesign(page, 641, 361, 'touch');
    const st = await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'play' && s.ds.rop6Block === '21000' && /^tap:episode:entry:new:started$/.test(String(s.ds.rop6Fire || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} block=${s.ds.rop6Block} fire=${s.ds.rop6Fire}` };
    }, 30000, 'the anchored entry-new tap starts New Game');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-ep-close-back', close: `${close.x},${close.y},${close.w},${close.h}`, hub: hub.ds.rop6Mainmenu, entry: st.ds.rop6Fire, block: st.ds.rop6Block });
    return { coverage: { maps: [], endings: [], features: ['rop6-ep-close-back'] }, block: 21000 };
  },
};

// The actual end-of-chapter save has both mission rows and a Continue file.
// Restore only before boot. All menu actions use the shipping input path.
const rop6EpReopen = ['new', 'continue'].map((entry) => ({
  id: 'rop6-ep-reopen-' + entry,
  title: 'EP: a cleared chapter can still ' + (entry === 'new' ? 'start over' : 'continue') + ' after opening and closing its mission list',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ep'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const fixture = new URL('./lib/rop6-ladder-samples.plan.json', import.meta.url);
    const { chainEnd } = JSON.parse(fs.readFileSync(fixture, 'utf8'));
    await T.neutralPage();
    await T.restoreStorage(chainEnd.snapshot);
    await T.bootPage('');
    await T.titleToHub();
    await T.hubToEpisode();
    await openEpisodeList(page, (x, y) => tapDesign(page, x, y, 'touch'));
    const list = await T.ds();
    assert.match(list.rop6EpisodeHits, /start-0-g/);
    assert.doesNotMatch(list.rop6EpisodeHits, /(?:new:|continue:|down\d:)/);
    // Escape first returns to this chapter. A second press would leave it.
    await page.keyboard.press('Escape');
    const overview = await T.poll(async () => {
      const d = await T.ds();
      return { ok: d.rop6State === 'episode' && d.rop6EpisodeMode === '0', value: d, detail: d.rop6State + '/' + d.rop6EpisodeMode };
    }, 10000, 'back from the mission list');
    assert.equal(overview.rop6EpisodeListY, '');
    assert.doesNotMatch(overview.rop6EpisodeHits, /(?:start-|tab\d:)/);
    for (const key of ['new', 'continue', 'down0']) assert.ok(parseHits(overview.rop6EpisodeHits).some((h) => h.name === key), key);
    const point = centre(parseHits(overview.rop6EpisodeHits).find((h) => h.name === entry));
    await tapDesign(page, point.x, point.y, 'touch');
    const block = entry === 'continue' ? '30000' : '21000';
    const start = await T.poll(async () => {
      const d = await T.ds();
      return { ok: d.rop6State === 'play' && d.rop6Block === block, value: d, detail: [d.rop6State, d.rop6Block, d.rop6Fire].join('/') };
    }, 30000, 'the selected entry reaches its own map');
    assert.equal(start.rop6Fire, 'tap:episode:entry:' + entry + ':started');
    assert.deepEqual(errs, []);
    assert.deepEqual(T.errors, []);
    ctx.record({ entry, block, list: list.rop6EpisodeScroll, overview: overview.rop6EpisodeHits });
    return { coverage: { maps: [entry === 'continue' ? 30 : 21], endings: [], features: ['rop6-ep-reopen-' + entry] }, block };
  },
}));

export const cases = [rop6EpPart2Start, rop6EpScrollRow24, rop6EpFlickLastRow, rop6EpDesktopMouse, rop6EpTabsSideStart, rop6EpCloseBack, ...rop6EpReopen];
