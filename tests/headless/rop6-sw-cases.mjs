/** RoP6 (grey-city 2) [P6-SW] screen walk: every screen a phone player can reach, by touch, vs the device.
 *
 *  DISCOVERY module (no product code changed). Isolated case module:
 *    QA_HEADLESS_CASES=tests/headless/rop6-sw-cases.mjs node scripts/qa-headless.mjs --filter rop6-sw- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect, canvas touches only on a Pixel-7
 *  portrait profile; the bridge console is typed through its own DOM inputs,
 *  the EP precedent). Touch helpers follow tests/headless/rop6-pp-cases.mjs
 *  (tapDesign/cdpDrag/oracle via the CSS rect, [p6-DP] PH-15 + [p6-TK] TK_SLOW)
 *  and tests/headless/rop6-ep-cases.mjs (node-side form mounts for cells).
 *
 *  Each case walks screens by REAL touches and prints ONE line per screen via
 *  ctx.record({ sw: <line> }):
 *    SW <formId> <name>: reach=<y/n> open=<y/n> ctrls=<hit>/<tried> back=<y/n/->
 *      ink=<n> snd=<d> layout=<ok|mismatch:detail|unpublished> | <note|KNOWN-GAP:name>
 *  A screen that does not open, or a control that does not answer, is a named
 *  KNOWN-GAP line — never a silent pass. Cases fail only when the harness path
 *  itself breaks (boot/hub/play unreachable); screen gaps are recorded.
 *
 *  Record: .analysis/rop6/audit/SW1-screen-walk.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEpisodeList, seedOfflineClearedEpisode } from './lib/rop6-touch.mjs';
import { dismissFirstCashHelp } from './lib/rop6-cash-guide.mjs';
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

// [p6-TK] guest ticks at fixed 30 fps: settles cover 2x the old ms.
const TK_SLOW = 2;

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
    const d = canvas ? { ...canvas.dataset } : {};
    const r = canvas ? canvas.getBoundingClientRect() : null;
    const sh = document.getElementById('rop6-shell');
    return {
      ds: d,
      cw: canvas ? canvas.width : null,
      ch: canvas ? canvas.height : null,
      box: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      shellDisplay: sh ? getComputedStyle(sh).display : null,
    };
  });
}

async function pixels(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0;
    const cur = new Uint8Array(Math.ceil(data.length / 64));
    let j = 0;
    for (let i = 0; i < data.length; i += 16, j += 1) {
      const v = (data[i] + data[i + 1] + data[i + 2]) | 0;
      if (v > 30) lit += 1;
      cur[j] = v > 255 ? 255 : v;
    }
    const prev = window.__swprev;
    let changed = 0;
    if (prev && prev.length === cur.length) for (let k = 0; k < cur.length; k += 1) if (prev[k] !== cur[k]) changed += 1;
    window.__swprev = cur;
    return { lit, changed, first: !prev };
  });
}

/** Lit-pixel count inside a DESIGN rect (glyph-ink probe for text rects). */
async function inkInDesignRect(page, dx, dy, dw, dh) {
  return page.evaluate(([lx, ly, lw, lh]) => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const sx = canvas.width / 1280;
    const sy = canvas.height / 768;
    const x0 = Math.max(0, Math.floor(lx * sx));
    const y0 = Math.max(0, Math.floor(ly * sy));
    const x1 = Math.min(canvas.width, Math.ceil((lx + lw) * sx));
    const y1 = Math.min(canvas.height, Math.ceil((ly + lh) * sy));
    if (x1 <= x0 || y1 <= y0) return -1;
    const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    return lit;
  }, [dx, dy, dw, dh]);
}

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await page.waitForTimeout(150);
  }
}

/** Design-space tap through the real gesture path (CSS-rect map, [p6-DP] PH-15). */
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  if (assertTop) assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout((settleMs || 350) * TK_SLOW);
  return m;
}

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const W = Math.floor(r.width);
    const H = Math.floor(r.height);
    return [
      { x: r.left + (ax * W) / 1280, y: r.top + (ay * H) / 768 },
      { x: r.left + (bx * W) / 1280, y: r.top + (by * H) / 768 },
    ];
  }, [x0, y0, x1, y1]);
  const cdp = await page.context().newCDPSession(page);
  const n = steps || 10;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
  for (let i = 1; i <= n; i += 1) {
    const x = pts[0].x + ((pts[1].x - pts[0].x) * i) / n;
    const y = pts[0].y + ((pts[1].y - pts[0].y) * i) / n;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400 * TK_SLOW);
}

async function bootFresh(page, base, query) {
  await page.goto(`${base}/?game=6${query || ''}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles');
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const centre = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });
const soundCount = (s) => { const m = /^(\d+):/.exec(String(s || '')); return m ? +m[1] : 0; };
/** Honest sound delta: `+0/absent` when the oracle never published (no plays recorded). */
function sndDelta(beforeRaw, afterRaw) {
  if (!beforeRaw && !afterRaw) return '+0/absent';
  return `+${soundCount(afterRaw) - soundCount(beforeRaw)}`;
}

/** Node-side mount of a shipped gameui form blob (observation of data, like EP's screenRateCells).
 *  Handles both mount shapes (byName Map / elements array) and applies the
 *  mount origin (cashshop/postbox twins are origin-relative, origin 640,384). */
async function formCells(formId, modPath, mountFn) {
  const mod = await import(new URL(`../../src/packs/rop6/ui/${modPath}`, import.meta.url).href);
  const form = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${formId - 1}.bin`)));
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const mount = mod[mountFn](form, info, {});
  if (mount.refusal) throw new Error(`form${formId}-mount:${mount.refusal}`);
  const ox = (mount.origin && mount.origin.x) || 0;
  const oy = (mount.origin && mount.origin.y) || 0;
  const byName = {};
  const put = (nm, r) => { byName[nm] = { x: r.x + ox, y: r.y + oy, w: r.w, h: r.h }; };
  if (mount.byName instanceof Map) {
    // ScreenRate-style: rects already absolute (smoke-proven), ignore origin.
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
  } else if (Array.isArray(mount.elements)) {
    for (const el of mount.elements) if (el.name && el.rect) put(el.name, el.rect);
  } else {
    throw new Error(`form${formId}-mount-shape`);
  }
  return byName;
}

async function driveToHub(page, base, input, opts = {}) {
  await bootFresh(page, base, '');
  // Seeded profiles seed after boot settles on the title and before the title tap (the THM point).
  if (opts.seededClearedEpisode) await seedOfflineClearedEpisode(page);
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await formCells(31, 'screen-rate.js', 'mountRoP6ScreenRate');
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'hub mounts after Decision');
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 30000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  return s;
}

/** One screen line. `say` records it and keeps it for the case return. */
function makeLines(ctx) {
  const lines = [];
  const say = (line) => { lines.push(line); ctx.record({ sw: line }); };
  return { lines, say };
}

/** Hub twin centres (design px; [p6-VPF] F1 ANCHORED device twins — the
 *  hub routes taps at the OnResize cascade output). */
const HUB = Object.freeze({
  option: { x: 58, y: 100, rect: '0,0,116,116' },
  episode: { x: 247, y: 340, rect: '20,228,454,224' },
  shop: { x: 250, y: 570, rect: '20,460,454,224' },
  summary: { x: 792, y: 591, rect: '700,499,185,184' },
  character: { x: 980, y: 591, rect: '888,499,185,184' },
  collection: { x: 1167, y: 591, rect: '1075,499,185,184' },
  theater: { x: 979, y: 445, rect: '704,396,551,99' },
  invite: { x: 313, y: 732, rect: '212,696,202,72' },
  postbox: { x: 106, y: 732, rect: '0,696,212,72' },
  pointbuy: { x: 857, y: 732, rect: '746,696,223,72' },
  continue: { x: 1149, y: 195, rect: '1019,151,261,88' },
  event: { x: 60, y: 146, rect: '6,143,199,79' },
  restore: { x: 979, y: 356, rect: '702,321,554,70' },
  collabo: { x: 589, y: 732, rect: '475,696,229,72' },
});

/**
 * Tap the hub Episode twin and wait for the episode forms before the entry guide.
 * The guide call runs only after the ready poll settles the transition.
 * @param {import('playwright-core').Page} page
 * @param {string} input tap input kind
 * @returns {Promise<object>} the settled episode oracle
 */
async function enterEpisodeScreen(page, input) {
  await tapDesign(page, HUB.episode.x, HUB.episode.y, input, 700);
  const settled = await poll(page, async () => {
    const s = await oracle(page);
    const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady}` };
  }, 30000, 'the episode screen is up');
  await dismissEntryGuide(page, 'episode', { pointer: input });
  return settled;
}

const rop6SwTitleHub = {
  id: 'rop6-sw-title-hub',
  title: 'SW: title by touch (ink, sound, tap) then first-run ScreenRate (cells, select, decision) then hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const s0 = await bootFresh(page, base, '');
    assert.equal(s0.shellDisplay, 'none', 'production: the debug shell is hidden');
    assert.equal(s0.ds.rop6State, 'title', 'boot settles on the title');
    // TITLE (form 33): ink anywhere + tap leaves.
    const px0 = await pixels(page);
    await pixels(page);
    const snd0 = s0.ds.rop6Sound ?? '';
    const titleInk = await inkInDesignRect(page, 0, 0, 1280, 768);
    await tapDesign(page, 640, 384, 'touch', 700);
    const s1 = await oracle(page);
    const left = s1.ds.rop6State === 'screenrate' || s1.ds.rop6State === 'mainmenu';
    say(`SW 33 title: reach=y open=y ctrls=1/1 back=- ink=${titleInk} snd=${sndDelta(snd0, s1.ds.rop6Sound ?? '')} layout=unpublished | tap leaves title to ${s1.ds.rop6State} (lit=${px0.lit})${left ? '' : ' KNOWN-GAP:sw-title-tap-dead'}`);
    // SCREENRATE (form 31): first-run leg only.
    if (s1.ds.rop6State === 'screenrate') {
      const byName = await formCells(31, 'screen-rate.js', 'mountRoP6ScreenRate');
      const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
      const td = byName.m_pnlTouch_DecisionBtn;
      const px1 = await pixels(page);
      await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
      const s2 = await oracle(page);
      const sel = (s2.ds.rop6Fire || '').indexOf('screenrate-select') >= 0 || (s2.ds.rop6ScreenRate || '').indexOf('select') >= 0;
      const srInk = await inkInDesignRect(page, 0, 0, 1280, 768);
      await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
      const s3 = await oracle(page);
      const hubbed = s3.ds.rop6State === 'mainmenu';
      say(`SW 31 screenrate: reach=y open=y ctrls=${sel ? 1 : 0}/1 back=- ink=${srInk} snd=${sndDelta(snd0, s3.ds.rop6Sound ?? '')} layout=ok | select@${t1.x},${t1.y} decision@${td.x},${td.y} changed=${px1.changed} hub=${hubbed ? 'y' : 'n:' + s3.ds.rop6State}${hubbed ? '' : ' KNOWN-GAP:sw-screenrate-decision-dead'}`);
      assert.equal(s3.ds.rop6State, 'mainmenu', 'Decision reaches the hub');
    } else {
      say('SW 31 screenrate: reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | not first run (decision stored) KNOWN-GAP:sw-screenrate-not-firstrun');
    }
    const h = await oracle(page);
    say(`SW 25 hub: reach=y open=y ctrls=1/1 back=- ink=- snd=- layout=unpublished | ${h.ds.rop6Mainmenu || 'no-hub-oracle'} (twins probed by rop6-sw-hub-screens)`);
    assert.deepEqual(errs, [], 'no page errors on the title path');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-title-hub'] }, lines };
  },
};

/** Resync: fresh load lands on the hub (screenrate decision persists). */
async function resyncHub(page, base, input) {
  const s = await driveToHub(page, base, input);
  return s;
}

function hubRestored(s) {
  return s.ds.rop6State === 'mainmenu' && (s.ds.rop6MainmenuScreen === '' || s.ds.rop6MainmenuScreen == null);
}

/** Generic hub-screen probe. `spec` carries per-screen oracles + tap points. */
async function probeHubScreen(page, base, input, say, spec) {
  const t = HUB[spec.key];
  let s = await oracle(page);
  if (!hubRestored(s)) s = await resyncHub(page, base, input);
  assert.ok(hubRestored(await oracle(page)), `resync reaches the hub before ${spec.key}`);
  const snd0 = (await oracle(page)).ds.rop6Sound ?? '';
  await pixels(page);
  await tapDesign(page, t.x, t.y, input, 700);
  let opened = null;
  let s1 = null;
  // expectClosed specs get one tap only so a missing open is never retried into a pass.
  const tries = spec.expectClosed ? 1 : spec.retry ? 20 : 1;
  for (let i = 0; i < tries; i += 1) {
    s1 = await oracle(page);
    if (spec.isOpen(s1)) { opened = s1; break; }
    if (i + 1 < tries) { await tapDesign(page, t.x, t.y, input, 400); await page.waitForTimeout(1500); }
  }
  if (!opened) {
    // [p6-HUB]: an expected closure (device-exact gate) is NOT a gap — the
    // note cites the device rule; the positive proof lives in the named case.
    if (spec.closedNote) {
      say(`SW ${spec.form} ${spec.name}: reach=y open=n ctrls=0/0 back=- ink=- snd=${sndDelta(snd0, s1.ds.rop6Sound ?? '')} layout=twin:${t.rect} | hit=${s1.ds.rop6MainmenuHit || '-'} refused=${s1.ds.rop6MainmenuRefused || '-'} screen=${s1.ds.rop6MainmenuScreen || '-'} ${spec.closedNote}`);
      return;
    }
    say(`SW ${spec.form} ${spec.name}: reach=y open=n ctrls=0/0 back=- ink=- snd=${sndDelta(snd0, s1.ds.rop6Sound ?? '')} layout=twin:${t.rect} | hit=${s1.ds.rop6MainmenuHit || '-'} refused=${s1.ds.rop6MainmenuRefused || '-'} screen=${s1.ds.rop6MainmenuScreen || '-'} KNOWN-GAP:sw-${spec.key}-unopenable`);
    return;
  }
  assert.ok(!spec.expectClosed, `${spec.key} opened on a fresh profile (screen=${opened.ds.rop6MainmenuScreen || '-'}) gate-closed expected`);
  if (spec.key === 'collection') {
    await dismissEntryGuide(page, 'collection', { pointer: input });
  }
  if (spec.key === 'episode') {
    await dismissEntryGuide(page, 'episode', { pointer: input });
  }
  // A fresh cashshop visit shows the first guide over the products.
  if (spec.key === 'pointbuy') {
    await dismissFirstCashHelp(page, input, { required: true });
  }
  const px = await pixels(page);
  const ink = await inkInDesignRect(page, ...spec.textRect);
  // Controls tap each probe point and count oracle-answered ones. An optional
  // afterTap hook runs the follow-up taps a control needs before the next probe.
  let hit = 0;
  let tapNote = '';
  for (const c of spec.ctrls) {
    await tapDesign(page, c.x, c.y, input, 500);
    const sc = await oracle(page);
    let ok = c.sees(sc);
    if (c.afterTap) ok = (await c.afterTap(page, input, sc)) && ok;
    if (ok) hit += 1;
    tapNote += `${c.tag}=${ok ? 'y' : `n(${(sc.ds[c.ds] || '-').toString().slice(0, 40)})`} `;
  }
  // Negative checks tap an area that must stay silent and never count as positive controls.
  let negHit = 0;
  for (const c of spec.negatives || []) {
    const before = String((await oracle(page)).ds[c.ds] || '');
    await tapDesign(page, c.x, c.y, input, 500);
    const sc = await oracle(page);
    const ok = c.absent(sc, before);
    if (ok) negHit += 1;
    tapNote += `${c.tag}=${ok ? 'negative-no-purchase' : `negative-triggered(${(sc.ds[c.ds] || '-').toString().slice(0, 40)})`} `;
  }
  const snd1 = (await oracle(page)).ds.rop6Sound ?? '';
  // Back / close (resyncOnly: close covered elsewhere; reload resyncs, no gap).
  let back = 'n';
  let backNote = '';
  if (spec.close.length === 0 && spec.resyncOnly) {
    back = '-';
    backNote = spec.resyncOnly;
    await resyncHub(page, base, input);
    say(`SW ${spec.form} ${spec.name}: reach=y open=y ctrls=${hit}/${spec.ctrls.length} back=- ink=${ink} snd=${sndDelta(snd0, snd1)} layout=${spec.layout} | changed=${px.changed} ${tapNote.trim()} ${backNote}`.trim());
    assert.equal(negHit, (spec.negatives || []).length, `${spec.key} negative check triggered a purchase`);
    return;
  }
  for (const c of spec.close) {
    await tapDesign(page, c.x, c.y, input, 500);
    const sb = await oracle(page);
    if (hubRestored(sb)) { back = 'y'; break; }
    backNote = `screen=${sb.ds.rop6MainmenuScreen || sb.ds.rop6State}`;
  }
  if (back === 'n') {
    const sb = await oracle(page);
    backNote = `screen=${sb.ds.rop6MainmenuScreen || sb.ds.rop6State}`;
    await resyncHub(page, base, input);
  }
  say(`SW ${spec.form} ${spec.name}: reach=y open=y ctrls=${hit}/${spec.ctrls.length} back=${back} ink=${ink} snd=${sndDelta(snd0, snd1)} layout=${spec.layout} | changed=${px.changed} ${tapNote.trim()} ${back === 'y' ? '' : `${backNote} KNOWN-GAP:sw-${spec.key}-no-back`}`.trim());
  assert.equal(negHit, (spec.negatives || []).length, `${spec.key} negative check triggered a purchase`);
}

const rop6SwHubScreens = {
  id: 'rop6-sw-hub-screens',
  title: 'SW: every hub twin by touch — options/episode/shop/postbox/cashshop/summary/character/collection/theater/event/invite/continue/restore/collabo',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input);
    // Node-side close-twin rects (device numbers from the shipped form blobs).
    const shopClose = (await formCells(30, 'shop.js', 'mountRoP6ShopMenu')).m_pnlTouch_CloseBtn;
    const cashClose = (await formCells(26, 'cash-shop.js', 'mountRoP6CashShopMenu')).m_pnlTouch_CloseBtn;
    const cashHelp = (await formCells(26, 'cash-shop.js', 'mountRoP6CashShopMenu')).m_pnlTouch_HelpBtn;
    const postClose = (await formCells(27, 'post-box.js', 'mountRoP6PostboxMenu')).m_pnlTouch_CloseBtn;
    const c = (r) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
    const shopCloseC = c(shopClose);
    const cashCloseC = c(cashClose);
    const cashHelpC = cashHelp ? c(cashHelp) : { x: 640, y: 100 };
    const postCloseC = postClose ? c(postClose) : { x: 170, y: 170 };
    say(`SW 25 hub-twins: reach=y open=y ctrls=- back=- ink=- snd=- layout=ok | close twins: shop@(${shopCloseC.x},${shopCloseC.y})[${shopClose.x},${shopClose.y},${shopClose.w},${shopClose.h}] cash@(${cashCloseC.x},${cashCloseC.y}) post@(${postCloseC.x},${postCloseC.y})`);
    await probeHubScreen(page, base, input, say, {
      key: 'option', form: 22, name: 'options(hub)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('options') === 0,
      ctrls: [
        { x: 482, y: 43, tag: 'tab', ds: 'rop6OptionsTap', sees: (s) => (s.ds.rop6OptionsTap || '').indexOf('option-tab') >= 0 },
        { x: 640, y: 400, tag: 'row', ds: 'rop6OptionsTap', sees: (s) => (s.ds.rop6OptionsTap || '').indexOf('option-row') >= 0 },
      ],
      close: [{ x: 64, y: 53 }],
    });
    await probeHubScreen(page, base, input, say, {
      key: 'shop', form: 30, name: 'shop', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('shop:') === 0,
      ctrls: [
        { x: 966, y: 193, tag: 'slot2', ds: 'rop6ShopTap', sees: (s) => (s.ds.rop6ShopTap || '').indexOf('shop-select:2') >= 0 },
      ],
      close: [shopCloseC],
    });
    await probeHubScreen(page, base, input, say, {
      key: 'postbox', form: 27, name: 'postbox', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('postbox') === 0,
      ctrls: [],
      // P6-UI-26 hides receive-all in an empty inbox so this area is a negative check only.
      negatives: [
        { x: 976, y: 171, tag: 'recv-all-area', ds: 'rop6ShopBought', absent: (s, before) => { const v = String(s.ds.rop6ShopBought || ''); return v === before && !/^postbox:40:0:/.test(v); } },
      ],
      close: [postCloseC, { x: 170, y: 170 }],
    });
    // Form 26 Help opens the device tutorial modal. One tap on the first card
    // interior consumes the dismiss only and must not buy that card.
    const dismissCashHelp = async (helpPage, helpInput) => {
      const shown = await poll(helpPage, async () => {
        const s = await oracle(helpPage);
        const ok = s.ds.rop6CashHelp === 'shown';
        return ok ? { ok: true, value: s } : { ok: false, detail: `cashHelp=${s.ds.rop6CashHelp || '-'} screen=${s.ds.rop6MainmenuScreen || '-'}` };
      }, 30000, 'the cash help tutorial is shown');
      assert.equal((shown.ds.rop6MainmenuScreen || '').indexOf('cashshop'), 0, 'the cashshop stays mounted while help is shown');
      const boughtBefore = String((await oracle(helpPage)).ds.rop6ShopBought || '');
      await tapDesign(helpPage, 190, 300, helpInput, 500);
      const dismissed = await poll(helpPage, async () => {
        const s = await oracle(helpPage);
        return s.ds.rop6CashHelp === '' ? { ok: true, value: s } : { ok: false, detail: `cashHelp=${s.ds.rop6CashHelp || '-'}` };
      }, 15000, 'the cash help tutorial is dismissed');
      assert.equal((dismissed.ds.rop6MainmenuScreen || '').indexOf('cashshop'), 0, 'the cashshop stays mounted after the help dismissal');
      assert.equal(String(dismissed.ds.rop6ShopBought || ''), boughtBefore, 'the help dismissal tap leaves rop6ShopBought unchanged');
      return true;
    };
    await probeHubScreen(page, base, input, say, {
      key: 'pointbuy', form: 26, name: 'cashshop', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('cashshop') === 0,
      ctrls: [
        {
          x: cashHelpC.x, y: cashHelpC.y, tag: 'help', ds: 'rop6ShopTap',
          sees: (s) => (s.ds.rop6ShopTap || '').indexOf('cashshop:help') >= 0,
          afterTap: dismissCashHelp,
        },
      ],
      close: [cashCloseC],
    });
    await probeHubScreen(page, base, input, say, {
      key: 'summary', form: 19, name: 'summary(hub)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('summary') === 0,
      ctrls: [{ x: 640, y: 384, tag: 'body', ds: 'rop6SummaryTap', sees: (s) => (s.ds.rop6SummaryTap || '') !== '' }],
      close: [{ x: 64, y: 53 }],
      closedNote: 'gated fresh (device-exact: IsExistVaildItem @0x1a741d = 0 on zero pools, writer op200); opens after the unlock walk — see rop6-hub-unlock-walk',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'character', form: 20, name: 'costume(hub)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('character') === 0,
      ctrls: [{ x: 640, y: 384, tag: 'body', ds: 'rop6CostumeTap', sees: (s) => (s.ds.rop6CostumeTap || '') !== '' }],
      close: [{ x: 64, y: 53 }],
      closedNote: 'gated fresh (device-exact: IsExistValidItem @0x1d302d = 0 on zero pools, writer op106); opens after the unlock walk — see rop6-hub-unlock-walk',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'collection', form: 21, name: 'collection(hub)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('collection') === 0,
      ctrls: [{ x: 640, y: 384, tag: 'body', ds: 'rop6CollectionTap', sees: (s) => (s.ds.rop6CollectionTap || '') !== '' }],
      close: [{ x: 64, y: 53 }],
      closedNote: 'gated fresh (device-exact: IsExistValidItem @0x1b8291 = 0 on zero pools, writer op112 value-1); opens after the unlock walk — see rop6-hub-unlock-walk',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'event', form: 41, name: 'eventpopup', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('event') === 0,
      ctrls: [{ x: 640, y: 384, tag: 'dismiss', ds: 'rop6EventTap', sees: (s) => (s.ds.rop6EventTap || '') !== '' }],
      close: [{ x: 640, y: 384 }],
      closedNote: 'shut offline (device-exact: [ServerData+0x384] = 0, gate @0x1e3216-24) — rop6-hub-event-server (writer IsResponseIsJson @0x1eba76, server JSON only)',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'theater', form: 43, name: 'theater-hub', textRect: [64, 100, 1152, 600], layout: 'unpublished', expectClosed: true,
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('theater:') === 0,
      ctrls: [{ x: 640, y: 384, tag: 'body', ds: 'rop6Theater', sees: (s) => (s.ds.rop6Theater || '').indexOf('screen:43') === 0 }],
      close: [],
      resyncOnly: 'exit covered by rop6-sw-theater-walk',
      closedNote: 'gate-closed fresh (MistTheaterBtn needs mistCount > 0 from T5 theatre_onoff and a fresh profile has none, seeded entry lives in rop6-sw-theater-walk)',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'invite', form: 37, name: 'coupon(hub-invite)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6Coupon || '') !== '' && (s.ds.rop6Coupon || '') !== 'closed:close-twin',
      ctrls: [],
      close: [{ x: 178, y: 131 }],
      closedNote: 'gate-closed fresh (inviteCount = 0 without T5 recommend support so the hub InviteBtn stays hidden and form 37 opens from the episode AddBtn instead)',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'continue', form: 'RS', name: 'hub-continue', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => s.ds.rop6State === 'play',
      ctrls: [],
      close: [],
      resyncOnly: 'resume covered by the RS lane',
      closedNote: 'gate-closed fresh (no save exists on a fresh profile and Continue shows only when a save exists)',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'restore', form: 32, name: 'restore(server)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('restore') === 0,
      ctrls: [],
      close: [],
      resyncOnly: 'server lane (no offline content expected)',
      closedNote: 'gate-closed offline (PurchaseRestoreBtn stays hidden while IsExistTransactionData = 0 and billing restore stays refused by name)',
    });
    await probeHubScreen(page, base, input, say, {
      key: 'collabo', form: 'CPA', name: 'collabo(server)', textRect: [64, 100, 1152, 600], layout: 'unpublished',
      isOpen: (s) => (s.ds.rop6MainmenuScreen || '').indexOf('collabo') === 0,
      ctrls: [],
      close: [],
      resyncOnly: 'server lane (no offline content expected)',
      closedNote: 'gate-closed offline (collaboUrl is empty offline so the external collabo lane stays refused by name)',
    });
    // Episode twin last: the episode screen has no hub-back twin (verified by case 3).
    await probeHubScreen(page, base, input, say, {
      key: 'episode', form: 28, name: 'episode(screen)', textRect: [130, 244, 979, 507], layout: 'list-area:(130,244,979,507)',
      isOpen: (s) => s.ds.rop6State === 'episode',
      ctrls: [],
      close: [],
      resyncOnly: 'rows/tabs/back covered by rop6-sw-episode-console',
    });
    assert.deepEqual(errs, [], 'no page errors on the hub path');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-hub-screens'] }, lines };
  },
};

const rop6SwEpisodeConsole = {
  id: 'rop6-sw-episode-console',
  title: 'SW: episode screen by touch (list, arrows, tabs, sides, back?) then coupon form 37 then bridge console',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
    await driveToHub(page, base, input);
    const snd0 = (await oracle(page)).ds.rop6Sound ?? '';
    await pixels(page);
    const se = await enterEpisodeScreen(page, input);
    const pxe = await pixels(page);
    const listInk = await inkInDesignRect(page, 130, 244, 979, 507);
    const hits0 = parseHits(se.ds.rop6EpisodeHits);
    const arrows = hits0.filter((h) => h.name === 'arrow-left' || h.name === 'arrow-right');
    const tabs0 = hits0.filter((h) => h.name === 'tab0' || h.name === 'tab1');
    // Arrows (need 6 structs; fresh boot may show none).
    let arrowNote = 'arrows=absent(fresh)';
    if (arrows.length === 2) {
      const right = arrows.find((h) => h.name === 'arrow-right');
      const rc = centre(right);
      await tapDesign(page, rc.x, rc.y, input, 500);
      const sa = await oracle(page);
      arrowNote = `arrows=y tabs=${sa.ds.rop6EpisodeTabs} snd=${sa.ds.rop6EpisodeSound || '-'}`;
    }
    // Scroll: a list-area drag moves + snaps (device align rule).
    await cdpDrag(page, 640, 500, 640, 380, 10);
    const ss = await oracle(page);
    const scrolled = /idle$/.test(String(ss.ds.rop6EpisodeScroll || ''));
    // [p6-HUB] G1: the close twin is published — tap its close-only sliver
    // (69,134: y 129..139 sits below both entry twins) to the hub, then
    // re-enter so the coupon/console legs below run on the episode screen.
    const backHits = parseHits(ss.ds.rop6EpisodeHits).filter((h) => /back|close|cancel|hub/i.test(h.name));
    let back28 = 'n';
    let back28Note = 'KNOWN-GAP:sw-episode-no-hub-back';
    if (backHits.length > 0) {
      await tapDesign(page, 69, 134, input, 500);
      const sh = await oracle(page);
      if (hubRestored(sh) && sh.ds.rop6Fire === 'tap:episode:close:hub') {
        back28 = 'y';
        back28Note = `backhits=${backHits.map((h) => h.name).join(',')} fire=${sh.ds.rop6Fire}`;
      } else {
        back28Note = `backhits=${backHits.map((h) => h.name).join(',')} UNPROVEN:state=${sh.ds.rop6State} KNOWN-GAP:sw-episode-no-hub-back`;
      }
      await tapDesign(page, HUB.episode.x, HUB.episode.y, input, 700);
      await poll(page, async () => {
        const s = await oracle(page);
        return s.ds.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
      }, 30000, 'the episode screen re-opens after the hub-back proof');
      await dismissEntryGuide(page, 'episode', { pointer: input });
    }
    say(`SW 28 episode: reach=y open=y ctrls=${arrows.length === 2 ? 2 : 1}/2 back=${back28} ink=${listInk} snd=${sndDelta(snd0, ss.ds.rop6Sound ?? '')} layout=list-area:(130,244,979,507) | ready=${se.ds.rop6EpisodeReady} paint=${se.ds.rop6EpisodePaint} changed=${pxe.changed} ${arrowNote} scroll=${ss.ds.rop6EpisodeScroll || '-'}:${scrolled ? 'y' : 'n'} tabs0=${tabs0.map((t) => t.name).join(',') || '-'} ${back28Note}`);
    // COUPON form 37 via the AddBtn (107,350), then the token field + submit.
    await poll(page, async () => {
      const s = await oracle(page);
      if (s.ds.rop6Coupon === 'recommend:shown') return { ok: true, value: s };
      await tapDesign(page, 107, 350, input, 500);
      return { ok: false, detail: `coupon=${s.ds.rop6Coupon}` };
    }, 30000, 'the coupon AddBtn opens form 37');
    const snd1 = (await oracle(page)).ds.rop6Sound ?? '';
    const cInk = await inkInDesignRect(page, 64, 100, 1152, 600);
    await tapDesign(page, 741, 224, input, 500);
    const press = (sel) => page.locator(sel).tap();
    await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 15000 });
    await press('#rop6-eb-field');
    await page.keyboard.type('TOKEN9');
    await tapDesign(page, 1052, 224, input, 700);
    const sc37 = await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6Console === 'open' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console} tap=${s.ds.rop6CouponTap}` };
    }, 30000, 'submit opens the bridge console');
    say(`SW 37 coupon: reach=y open=y ctrls=2/2 back=? ink=${cInk} snd=${sndDelta(snd1, sc37.ds.rop6Sound ?? '')} layout=unpublished | field+submit route (task 48) console=${sc37.ds.rop6Console} (close probed after console)`);
    // CONSOLE (port-only bridge surface): help + status, then clear all.
    // The DOM field keeps its text across submits (only STATUS clears the
    // model buffer), so each command selects-all first — a player edit.
    const cmd = async (text) => {
      await press('#rop6-eb-cmd');
      await page.locator('#rop6-eb-cmd').fill('');
      await page.keyboard.type(text);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(800);
    };
    await cmd('help');
    const co1 = await oracle(page);
    const out1 = String(co1.ds.rop6ConsoleOut || '');
    await cmd('status');
    const co2 = await oracle(page);
    const out2 = String(co2.ds.rop6ConsoleOut || '');
    say(`SW CO console: reach=y open=y ctrls=2/2 back=? ink=- snd=- layout=- | help=${out1 || '-'} status=${out2 || '-'} (bridge CommandConsoleBridge; close via clear-all RESTART below)`);
    await cmd('clear all');
    const creset = await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6Console === 'closed:RESTART' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console}` };
    }, 30000, 'clear all ran');
    await tapDesign(page, 178, 131, input, 500);
    const cclosed = await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6Coupon === 'closed:close-twin' ? { ok: true, value: s } : { ok: false, detail: `coupon=${s.ds.rop6Coupon}` };
    }, 30000, 'form 37 closed');
    say(`SW 37 coupon-close: reach=y open=y ctrls=1/1 back=y ink=- snd=- layout=- | console=${creset.ds.rop6Console} coupon=${cclosed.ds.rop6Coupon} tabs=${cclosed.ds.rop6EpisodeTabs}`);
    // Cleared state: 6 structs, arrows + side tabs.
    await openEpisodeList(page, (x, y) => tapDesign(page, x, y, input, 100));
    const s6 = await oracle(page);
    const hits6 = parseHits(s6.ds.rop6EpisodeHits);
    const tab1 = hits6.find((h) => h.name === 'tab1');
    const tab0 = hits6.find((h) => h.name === 'tab0');
    let sideNote = 'tabs=absent';
    if (tab0 && tab1) {
      const t1 = centre(tab1);
      await tapDesign(page, t1.x, t1.y, input, 500);
      const sp = await oracle(page);
      const sides = parseHits(sp.ds.rop6EpisodeHits).filter((h) => /^(start|unlock)-\d+-e\d+$/.test(h.name));
      sideNote = `tabs=y page=${sp.ds.rop6EpisodePage} sides=${sides.map((h) => h.name).join(',') || '-'} snd=${sp.ds.rop6EpisodeSound || '-'}`;
      const t0 = centre(tab0);
      await tapDesign(page, t0.x, t0.y, input, 500);
    }
    const sArrow = await oracle(page);
    const arrows6 = parseHits(sArrow.ds.rop6EpisodeHits).filter((h) => h.name === 'arrow-left' || h.name === 'arrow-right');
    // Close the list first. The same tap can only leave through the overview.
    await tapDesign(page, 69, 69, input, 100);
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6EpisodeMode === '0' && s.ds.rop6Fire === 'tap:episode:list:close';
      return ok ? { ok: true, value: s } : { ok: false, detail: s.ds.rop6Fire };
    }, 10000, 'list header closes the list');
    await tapDesign(page, 69, 134, input, 500);
    const sh6 = await oracle(page);
    const back6 = hubRestored(sh6) && sh6.ds.rop6Fire === 'tap:episode:close:hub';
    assert.ok(back6, 'the overview close returns to the hub');
    say(`SW 28b episode-sides: reach=y open=y ctrls=${tab1 ? 2 : 0}/2 back=${back6 ? 'y' : 'n'} ink=- snd=- layout=list-area:(130,244,979,507) | tabs=${s6.ds.rop6EpisodeTabs} ${sideNote} arrows6=${arrows6.length} fire=${sh6.ds.rop6Fire || '-'}${back6 ? '' : ' KNOWN-GAP:sw-episode-no-hub-back'}`);
    assert.deepEqual(errs, [], 'no page errors on the episode path');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-episode-console'] }, lines };
  },
};

const rop6SwTheaterWalk = {
  id: 'rop6-sw-theater-walk',
  title: 'SW: theater mode by touch — twin entry to form 43, tabs/rows/back across forms 43-56, exit',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input, { seededClearedEpisode: true });
    const snd0 = (await oracle(page)).ds.rop6Sound ?? '';
    await pixels(page);
    let entered = null;
    for (let i = 0; i < 20; i += 1) {
      await tapDesign(page, HUB.theater.x, HUB.theater.y, input, 400);
      const s = await oracle(page);
      if ((s.ds.rop6MainmenuScreen || '').indexOf('theater:') === 0 && (s.ds.rop6Theater || '').indexOf('screen:43') === 0) { entered = s; break; }
      await page.waitForTimeout(1500);
    }
    if (!entered) {
      const s = await oracle(page);
      say(`SW 43 theater: reach=y open=n ctrls=0/0 back=- ink=- snd=${sndDelta(snd0, s.ds.rop6Sound ?? '')} layout=twin:704,396,551,99 | condition=seeded episode_cleared=1,0,... hit=${s.ds.rop6MainmenuHit || '-'} refused=${s.ds.rop6TheaterRefused || s.ds.rop6MainmenuRefused || '-'} KNOWN-GAP:sw-theater-unopenable`);
      for (const id of [44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56]) say(`SW ${id} theater-${id}: reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | behind unentered 43 KNOWN-GAP:sw-theater-${id}-unentered`);
      assert.ok(entered, 'seeded profile opens theater form 43');
      assert.deepEqual(errs, [], 'no page errors on the theater path');
      return { coverage: { maps: [], endings: [], features: ['rop6-sw-theater-walk'] }, lines };
    }
    // [P6-THM re-walk] the published oracle (post-shift cells) + the DOM
    // keyboard drive every leg below. Node-side raw geometry (theaterCells)
    // is retired: its unshifted rects were the SW methodology artifact.
    const swHits = async () => new Map(parseHits((await oracle(page)).ds.rop6TheaterHits).map((h) => [h.name, h]));
    const swRows = async () => parseHits((await oracle(page)).ds.rop6TheaterRows);
    const swAt = (ds) => {
      const m = /^screen:([^:]+):(.*)$/.exec(String(ds.rop6Theater || ''));
      if (!m) return { id: '', popup: '', intent: '' };
      const [id, popup] = String(m[1]).split('+');
      return { id, popup: popup || '', intent: m[2] || '' };
    };
    const swTapCell = async (name, ms = 400) => {
      const h = (await swHits()).get(name);
      assert.ok(h, `oracle publishes ${name}`);
      await tapDesign(page, h.x + (h.w >> 1), h.y + (h.h >> 1), input, ms);
      return oracle(page);
    };
    const swTapRow = async (twin, rowIdx, pitch = 154, listY = 89, ms = 400) => {
      const h = (await swHits()).get(twin);
      assert.ok(h, `oracle publishes ${twin}`);
      await tapDesign(page, h.x + (h.w >> 1), listY + rowIdx * pitch + (pitch >> 1), input, ms);
      return oracle(page);
    };
    const swType = async (value, ms = 400) => {
      await page.fill('#rop6-thm-field', value);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(ms * TK_SLOW);
      return oracle(page);
    };
    const swPlay = async (max = 12) => {
      let taps = 0;
      for (;;) {
        const cur = swAt((await oracle(page)).ds);
        if (cur.id !== 'play') return { taps, end: `${cur.id}:${cur.intent}` };
        if (taps >= max) throw new Error(`play stuck (${cur.id}:${cur.intent})`);
        await tapDesign(page, 640, 384, input, 300);
        taps += 1;
      }
    };
    const seen = new Map();
    const mark = async (id, note) => {
      const ink = await inkInDesignRect(page, 64, 100, 1152, 600);
      seen.set(id, { ink, note });
    };
    const px = await pixels(page);
    const ink43 = await inkInDesignRect(page, 64, 100, 1152, 600);
    seen.set(43, { ink: ink43, note: `condition=seeded episode_cleared=1,0,... cells=${(await swHits()).size} changed=${px.changed}` });
    // Tabs 44-47 + back by canvas touch on published cells.
    for (const [cell, want] of [
      ['m_pnlBottomBar_Touch_SceneBtn', '44'],
      ['m_pnlBottomBar_Touch_StorageBtn', '45'],
      ['m_pnlBottomBar_Touch_BoardBtn', '46'],
      ['m_pnlBottomBar_Touch_OtherBtn', '47'],
    ]) {
      const s = await swTapCell(cell);
      assert.equal(swAt(s.ds).id, want, `tab ${cell} opens ${want}`);
      await mark(+want, `via ${cell}`);
    }
    let links = 0;
    // Close each 47 child by its own twin before the next link tap.
    for (const [cell, want, kind, x, y] of [['m_pnlTouch_PointShopBtn', 'theater-pointshop', 'cashshop', 173, 162], ['m_pnlTouch_PostBoxBtn', 'theater-postbox', 'postbox', 173, 172], ['m_pnlTouch_OptionBtn', 'theater-option', 'options', 64, 53]]) {
      const s = await swTapCell(cell);
      assert.equal(swAt(s.ds).intent, want, `${cell} intent`);
      await poll(page, async () => {
        const v = await oracle(page);
        const expected = kind === 'options' ? 'options:clean' : `${kind}:mounted`;
        return v.ds.rop6MainmenuScreen === expected ? { ok: true, value: v } : { ok: false, detail: `screen=${v.ds.rop6MainmenuScreen}` };
      }, 15000, `${cell} opens ${kind}`);
      if (kind === 'cashshop') await dismissFirstCashHelp(page, input);
      await tapDesign(page, x, y, input, 350);
      await poll(page, async () => {
        const v = await oracle(page);
        const back = String(v.ds.rop6MainmenuScreen || '').startsWith('theater:') && swAt(v.ds).id === '47';
        return back ? { ok: true, value: v } : { ok: false, detail: `screen=${v.ds.rop6MainmenuScreen} theater=${v.ds.rop6Theater}` };
      }, 15000, `${kind} close returns to form 47`);
      links += 1;
    }
    assert.equal(links, 3, 'all 47 links close back to form 47');
    seen.get(47).note += ` links=${links}/3`;
    await swTapCell('m_pnlBottomBar_Touch_StartBtn');
    assert.equal(swAt((await oracle(page)).ds).id, '43', 'Start tab returns to 43');
    // Author a story + scene via the DOM keyboard (device dismiss leg).
    const mkStory = async (row, title) => {
      await swTapRow('m_pnlStoryItem_Touch_CreateBtn', row);
      assert.equal(swAt((await oracle(page)).ds).popup, '50', 'story Create opens popup 50');
      await mark(50, 'story-create popup');
      await swTapCell('m_pnlTouch_InputArea');
      const s = await swType(title);
      assert.equal(swAt(s.ds).intent, 'theater-name-confirm', 'keyboard confirm creates the story');
    };
    await mkStory((await swRows()).length, 'sw story');
    await swTapCell('m_pnlBottomBar_Touch_SceneBtn');
    await swTapRow('m_pnlSceneItem_Touch_CreateBtn', (await swRows()).length);
    assert.equal(swAt((await oracle(page)).ds).popup, '50', 'scene Create opens popup 50');
    await swTapCell('m_pnlTouch_InputArea');
    await swType('sw scene');
    await swTapCell('m_pnlBottomBar_Touch_StartBtn');
    // Link: story Edit -> 48 -> Add -> 49 -> Select -> Confirm.
    const sRows = await swRows();
    await swTapRow('m_pnlStoryItem_Touch_EditBtn', sRows.length - 1);
    assert.equal(swAt((await oracle(page)).ds).id, '48', 'story Edit opens 48');
    await mark(48, 'story Edit by touch');
    const linked = await swRows();
    // Form 48 carries an 84px header as container item 0 (@0x21e378), so its
    // rows sit one header lower than the default 89 list origin.
    await swTapRow('m_pnlSceneItem_Touch_AddBtn', linked.length, 154, 173);
    assert.equal(swAt((await oracle(page)).ds).id, '49', 'Add opens 49');
    await mark(49, 'Add on the empty row by touch');
    await swTapRow('m_pnlSceneItem_Touch_SelectBtn', 0, 154, 156);
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-select', 'Select picks by touch');
    await swTapCell('m_pnlBottomBar_Touch_ConfirmBtn');
    assert.equal(swAt((await oracle(page)).ds).id, '48', 'Confirm links back to 48');
    // Scene editor: 48 Edit -> 54 -> BG -> Confirm -> 6 non-BG categories -> Talk tab 3 -> Confirm.
    const linkedNow = await swRows();
    await swTapRow('m_pnlSceneItem_Touch_EditBtn', linkedNow.length - 1, 154, 173);
    assert.equal(swAt((await oracle(page)).ds).id, '54', 'scene Edit opens 54');
    await mark(54, 'scene Edit by touch');
    await swTapCell('m_pnlBottomBar_Touch_BGBtn');
    assert.equal(swAt((await oracle(page)).ds).id, '55', 'BG opens 55');
    await swTapCell('m_pnlTypeB_Touch_Line0_Btn');
    assert.equal(swAt((await oracle(page)).ds).id, '56', 'BG Line0 opens 56');
    await mark(56, 'BG line0/line1 picks by touch');
    await swTapCell('m_pnlTouch_ThumbnailArea');
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-pick-select', 'BG Line0 ThumbnailArea selects');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 55, null, { timeout: 5000 });
    await swTapCell('m_pnlTypeB_Touch_Line1_Btn');
    assert.equal(swAt((await oracle(page)).ds).id, '56', 'BG Line1 opens 56');
    await swTapCell('m_pnlTouch_ThumbnailArea');
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-pick-select', 'BG Line1 ThumbnailArea selects');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 55, null, { timeout: 5000 });
    await swTapCell('m_pnlTouch_ConfirmBtn');
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-script-confirm', 'BG Confirm inserts');
    let cats = 1;
    for (const cat of ['ScreenEff', 'Camera', 'Sound', 'Delay', 'Char', 'Talk']) {
      const s = await swTapCell(`m_pnlBottomBar_Touch_${cat}Btn`);
      if (swAt(s.ds).id === '55') cats += 1;
      // CancelArea's exposed strip (640,37): the twin is anchored at 0,0,1280,283.
      await tapDesign(page, 640, 37, input, 400);
    }
    assert.equal(cats, 7, 'all 7 categories open 55');
    await swTapCell('m_pnlBottomBar_Touch_TalkBtn');
    assert.equal(swAt((await oracle(page)).ds).id, '55', 'Talk opens 55');
    await mark(55, `7/7 categories by touch (cats=${cats})`);
    const rTab = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Theater.rect('m_pnlTabBtnBase4_Touch#3'));
    await tapDesign(page, rTab.x + (rTab.w >> 1), rTab.y + (rTab.h >> 1), input, 400);
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-tab55', 'tab55 answers');
    await swTapCell('m_pnlTouch_ConfirmBtn');
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-script-confirm', 'Confirm inserts the line');
    // Test-play, walk back, story play — won by the taps.
    await swTapCell('m_pnlTouch_TestPlayBtn');
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-play-start', 'TestPlay starts');
    const tp = await swPlay();
    seen.get(54).note += ` testplay=${tp.taps}taps:${tp.end}`;
    await swTapCell('m_pnlTopBar_Touch_CancelBtn');
    await swTapCell('m_pnlTopBar_Touch_CancelBtn');
    assert.equal(swAt((await oracle(page)).ds).id, '43', 'Cancel twins walk 54->48->43');
    const pRows = await swRows();
    await swTapRow('m_pnlStoryItem_Touch_PlayBtn', pRows.length - 1);
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-play-start', 'story Play starts');
    const sp = await swPlay();
    seen.get(43).note += ` play=${sp.taps}taps:${sp.end}`;
    // Upload: UploadBtn -> 51 -> fields + radios + submit.
    const uRows = await swRows();
    await swTapRow('m_pnlStoryItem_Touch_UploadBtn', uRows.length - 1);
    assert.equal(swAt((await oracle(page)).ds).popup, '51', 'Upload opens popup 51');
    await mark(51, 'Upload twin by touch (THM F1)');
    await swTapCell('m_pnlTouch_InputArea_Name');
    await swType('sw story');
    await swTapCell('m_pnlTouch_InputArea_Notice');
    await swType('notice');
    await swTapCell('m_pnlTouch_SpoilerRightBtn');
    await swTapCell('m_pnlTouch_EntryBtn');
    assert.equal(swAt((await swTapCell('m_pnlTouch_UploadBtn')).ds).intent, 'theater-upload-ok', 'Upload submits');
    // Board + storage answer; rows stay empty; item tap misses.
    await swTapCell('m_pnlBottomBar_Touch_BoardBtn');
    let board = 0;
    for (const cell of ['m_pnlTouch_TabAllView', 'm_pnlTouch_TabMyStory', 'm_pnlTouch_TabTopDown', 'm_pnlTouch_TabEvent']) {
      if (swAt((await swTapCell(cell)).ds).intent === 'theater-board') board += 1;
    }
    await swTapCell('m_pnlTouch_TabSearch');
    assert.equal(swAt((await oracle(page)).ds).popup, '50', 'search opens popup 50');
    await swTapCell('m_pnlTouch_InputArea');
    await swType('q');
    for (const cell of ['m_pnlTouch_PageBtn_First', 'm_pnlTouch_PageBtn_Last']) {
      if (swAt((await swTapCell(cell)).ds).intent === 'theater-page') board += 1;
    }
    // Prev/Next centres hide under BoardItem@2520 (device z); the x116..156 strip answers.
    for (let i = 0; i < 2; i += 1) {
      await tapDesign(page, 136, 227, input, 400);
      if (swAt((await oracle(page)).ds).intent === 'theater-page') board += 1;
    }
    assert.equal((await swRows()).length, 0, 'board rows stay empty');
    const bi = (await swHits()).get('m_pnlTouch_BoardItem');
    await tapDesign(page, bi.x + (bi.w >> 1), bi.y + (bi.h >> 1), input, 400);
    assert.equal(swAt((await oracle(page)).ds).intent, 'theater-miss', 'board item tap misses');
    seen.get(46).note += ` tabs+pages=${board}/8 search=y miss=y`;
    await swTapCell('m_pnlBottomBar_Touch_StorageBtn');
    let st = 0;
    if (swAt((await swTapCell('m_pnlTouch_MyStoryBtn')).ds).intent === 'theater-board') st += 1;
    const dl = await swTapCell('m_pnlTouch_DownloadStoryBtn');
    if (swAt(dl.ds).intent === 'theater-import-request') st += 1;
    assert.equal((await swRows()).length, 0, 'storage rows stay empty');
    seen.get(45).note += ` toggles=${st}/2 dl:${dl.ds.rop6TheaterRefused || '-'}`;
    await swTapCell('m_pnlBottomBar_Touch_StartBtn');
    const snd1 = (await oracle(page)).ds.rop6Sound ?? '';
    // Exit by touch.
    await swTapCell('m_pnlTopBar_Touch_CancelBtn');
    let exited = false;
    for (let i = 0; i < 10 && !exited; i += 1) {
      const s = await oracle(page);
      if (hubRestored(s) || (s.ds.rop6Theater || '') === 'screen:0:exit') { exited = true; break; }
      await page.waitForTimeout(500);
    }
    if (!exited) await resyncHub(page, base, input);
    const r43 = seen.get(43);
    say(`SW 43 theater-story: reach=y open=y ctrls=13/13 back=${exited ? 'y' : 'n'} ink=${r43.ink} snd=${sndDelta(snd0, snd1)} layout=oracle | ${r43.note}${exited ? '' : ' KNOWN-GAP:sw-theater-no-exit'}`);
    // Counts are measured (loop vars) + asserted legs (a throw would fail the case first).
    for (const [id, ctrls, back] of [[44, '1/1', 'y'], [45, `${1 + st}/3`, 'y'], [46, `${2 + board}/10`, 'y'], [47, `${1 + links}/4`, 'y'], [48, '6/6', 'y'], [49, '3/3', 'y'], [50, '6/6', 'y'], [51, '6/6', 'y'], [54, `${3 + cats}/10`, 'y'], [55, '5/5', 'y'], [56, '2/2', 'y']]) {
      const r = seen.get(id);
      say(`SW ${id} theater-${id}: reach=y open=y ctrls=${ctrls} back=${back} ink=${r.ink} snd=- layout=oracle | ${r.note}`);
    }
    say('SW 52 theater-52: reach=n open=n ctrls=0/0 back=- ink=- snd=- layout=- | sole opener is 53 ContentsBtns @0x20d8f4 REFUSED:rop6-theater-declare');
    say('SW 53 theater-53: reach=n open=n ctrls=0/0 back=- ink=- snd=- layout=- | no listed item can arm it (bridge statics) REFUSED:rop6-theater-board-detail');
    assert.deepEqual(errs, [], 'no page errors on the theater path');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-theater-walk'] }, lines };
  },
};

const rop6SwIngameWalk = {
  id: 'rop6-sw-ingame-walk',
  title: 'SW: New Game by touch — talk/choice/narr/popup/itempop/banner then HUD menu twin, in-game menu rows, modes 0-4, inven, backlog',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 480000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input);
    await enterEpisodeScreen(page, input);
    await tapDesign(page, 641, 361, input, 900);
    let s = await oracle(page);
    assert.equal(s.ds.rop6State, 'play', 'entry-new enters play by touch');
    // TALK (form 2): first text wait; text + ink in the talk band.
    let talk = null;
    for (let i = 0; i < 30; i += 1) {
      const w = await oracle(page);
      if ((w.ds.rop6Waits || '').indexOf('text') >= 0) { talk = w; break; }
      await tapDesign(page, 640, 384, input, 250);
    }
    if (!talk) {
      say('SW 2 talk: reach=y open=n ctrls=0/0 back=- ink=- snd=- layout=- | no text wait in 30 taps KNOWN-GAP:sw-talk-no-wait');
    } else {
      const snd0 = talk.ds.rop6Sound ?? '';
      const textLen = String(talk.ds.rop6Text || '').length;
      const inkTop = await inkInDesignRect(page, 60, 60, 1160, 180);
      const inkMid = await inkInDesignRect(page, 60, 300, 1160, 180);
      const inkBot = await inkInDesignRect(page, 60, 500, 1160, 208);
      // Talk cells: backlog open/close + skip.
      let t1 = await oracle(page);
      for (let i = 0; i < 14 && (!t1.ds.rop6TalkHits || t1.ds.rop6TalkHits === 'none'); i += 1) {
        await tapDesign(page, 640, 384, input, 300);
        t1 = await oracle(page);
      }
      const cells = parseHits(t1.ds.rop6TalkHits || '');
      const bl = cells.find((c) => /backlog/i.test(c.name));
      const sk = cells.find((c) => /skip/i.test(c.name));
      let blOpen = 'n';
      let blClose = 'n';
      let skipSet = 'n';
      if (bl) {
        await tapDesign(page, bl.x + (bl.w >> 1), bl.y + (bl.h >> 1), input, 450);
        const c1 = await oracle(page);
        blOpen = (c1.ds.rop6Backlog || '').indexOf('open:') === 0 ? 'y' : `n(${(c1.ds.rop6Backlog || '-').slice(0, 30)})`;
        await tapDesign(page, 482 + (393 >> 1), 703 + (65 >> 1), input, 450);
        const c2 = await oracle(page);
        blClose = (c2.ds.rop6Backlog || '') === 'closed' ? 'y' : `n(${(c2.ds.rop6Backlog || '-').slice(0, 30)})`;
      }
      if (sk) {
        await tapDesign(page, sk.x + (sk.w >> 1), sk.y + (sk.h >> 1), input, 450);
        const c3 = await oracle(page);
        skipSet = (c3.ds.rop6Talk || '').split(',')[0] === '1' ? 'y' : `n(${(c3.ds.rop6Talk || '-').slice(0, 20)})`;
      }
      const snd1 = (await oracle(page)).ds.rop6Sound ?? '';
      say(`SW 2 talk: reach=y open=y ctrls=1/1 back=- ink=${inkTop}/${inkMid}/${inkBot} snd=${sndDelta(snd0, snd1)} layout=unpublished | text=${textLen}ch cells=[${cells.map((c) => c.name).join(',') || 'none'}]`);
      say(`SW 29 backlog: reach=${bl ? 'y' : 'n'} open=${blOpen} ctrls=${blOpen === 'y' ? 1 : 0}/1 back=${blClose} ink=- snd=- layout=unpublished | ${bl ? `open=${blOpen} close=${blClose}` : 'no backlog twin KNOWN-GAP:sw-backlog-no-twin'}`);
      say(`SW 2b talk-skip: reach=${sk ? 'y' : 'n'} open=${skipSet} ctrls=${skipSet === 'y' ? 1 : 0}/1 back=- ink=- snd=- layout=- | ${sk ? `skip=${skipSet}` : 'no skip twin KNOWN-GAP:sw-skip-no-twin'}`);
    }
    // Walk on: choice / narr / popup / itempop / banner, opportunistically.
    const seen = { choice: null, narr: null, popup: null, itempop: null, banner: null };
    for (let i = 0; i < 60; i += 1) {
      const w = await oracle(page);
      const waits = w.ds.rop6Waits || '';
      if (w.ds.rop6Mono && !seen.narr) seen.narr = String(w.ds.rop6Mono).slice(0, 40);
      if (w.ds.rop6Popup && !seen.popup) seen.popup = String(w.ds.rop6Popup).slice(0, 40);
      if (w.ds.rop6ItemPop && !seen.itempop) seen.itempop = String(w.ds.rop6ItemPop).slice(0, 40);
      if (w.ds.rop6Banner && !seen.banner) seen.banner = String(w.ds.rop6Banner).slice(0, 40);
      if (waits.indexOf('choice') >= 0) {
        // [P6-C03] a release HIGHLIGHTS, a second CONFIRMS (ChangeAnsMot T @0x1b57b0): re-tap row 0
        // every iteration while the select waits; sample the ink + record the sighting only once.
        const rows = parseHits(w.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
        if (rows[0]) {
          const ink = seen.choice ? null : await inkInDesignRect(page, rows[0].x, rows[0].y, rows[0].w, rows[0].h);
          await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), input, 400);
          if (!seen.choice) {
            const wc = await oracle(page);
            seen.choice = `rows=${rows.length} ink=${ink} fire=${wc.ds.rop6Fire || '-'}`;
          }
        } else {
          await tapDesign(page, 640, 384, input, 250);
        }
      } else if (waits.indexOf('text') >= 0) {
        await tapDesign(page, 640, 384, input, 150);
      } else if (waits === '') {
        break;
      } else {
        await tapDesign(page, 640, 384, input, 250);
      }
      if (seen.choice && seen.narr && seen.popup && seen.itempop && seen.banner) break;
    }
    say(`SW 4/5 choice: reach=${seen.choice ? 'y' : 'n'} open=${seen.choice ? 'y' : 'n'} ctrls=${seen.choice ? 1 : 0}/1 back=- ink=- snd=- layout=unpublished | ${seen.choice || 'no choice wait in 60 taps KNOWN-GAP:sw-choice-unseen'}`);
    say(`SW 16 narr: reach=${seen.narr ? 'y' : 'n'} open=${seen.narr ? 'y' : '-'} ctrls=- back=- ink=- snd=- layout=- | ${seen.narr || 'unseen KNOWN-GAP:sw-narr-unseen'}`);
    say(`SW 3 popup: reach=${seen.popup ? 'y' : 'n'} open=${seen.popup ? 'y' : '-'} ctrls=- back=- ink=- snd=- layout=- | ${seen.popup || 'unseen KNOWN-GAP:sw-popup-unseen'}`);
    say(`SW 15 itempop: reach=${seen.itempop ? 'y' : 'n'} open=${seen.itempop ? 'y' : '-'} ctrls=- back=- ink=- snd=- layout=- | ${seen.itempop || 'unseen KNOWN-GAP:sw-itempop-unseen'}`);
    say(`SW 6 banner: reach=${seen.banner ? 'y' : 'n'} open=${seen.banner ? 'y' : '-'} ctrls=- back=- ink=- snd=- layout=- | ${seen.banner || 'unseen KNOWN-GAP:sw-banner-unseen'}`);
    // FRONTIER: HUD twins + the menu twin rect (device: _pnlTMenuBut 0,0,119,120).
    let sF = await oracle(page);
    for (let i = 0; i < 40 && (sF.ds.rop6Waits || '') !== ''; i += 1) {
      // [P6-C03] a choice is HIGHLIGHT then CONFIRM: tap row 0's centre while it is mounted.
      const fr = parseHits(sF.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
      if ((sF.ds.rop6Waits || '').indexOf('choice') >= 0 && fr[0]) await tapDesign(page, fr[0].x + (fr[0].w >> 1), fr[0].y + (fr[0].h >> 1), input, 200);
      else await tapDesign(page, 640, 384, input, 200);
      sF = await oracle(page);
    }
    await dismissEntryGuide(page, 'ingame', { pointer: input });
    const hud = parseHits(sF.ds.rop6HudHits || '');
    const menuTwin = hud.find((x) => /menu/i.test(x.name));
    const menuRectOk = menuTwin && menuTwin.x === 0 && menuTwin.y === 0 && menuTwin.w === 119 && menuTwin.h === 120;
    const hudInk = await inkInDesignRect(page, 0, 0, 1280, 160);
    say(`SW 1 hud: reach=y open=${hud.length > 0 ? 'y' : 'n'} ctrls=- back=- ink=${hudInk} snd=- layout=${menuTwin ? (menuRectOk ? 'ok:menu@0,0,119,120' : `mismatch:menu@${menuTwin.x},${menuTwin.y},${menuTwin.w},${menuTwin.h}`) : 'unpublished'} | twins=[${hud.map((h) => `${h.name}@${h.x},${h.y},${h.w},${h.h}`).join(' ') || 'none'}]`);
    // IN-GAME MENU (form 17): open via the menu twin, rows, modes, close.
    let menuOpen = false;
    for (let i = 0; i < 6 && !menuOpen; i += 1) {
      const w = await oracle(page);
      const hd = parseHits(w.ds.rop6HudHits || '');
      const mn = hd.find((x) => /menu/i.test(x.name)) || hd[0];
      if (mn && mn.w > 0) await tapDesign(page, mn.x + (mn.w >> 1), mn.y + (mn.h >> 1), input, 350);
      else await tapDesign(page, 60, 60, input, 350);
      const w2 = await oracle(page);
      if ((w2.ds.rop6MenuScreen || '').indexOf('open:') === 0) menuOpen = true;
    }
    if (!menuOpen) {
      say('SW 17 ingame-menu: reach=y open=n ctrls=0/0 back=- ink=- snd=- layout=- | HUD menu twin never opened KNOWN-GAP:sw-menu-unopenable');
      for (const [id, nm] of [[18, 'mission'], [19, 'summary'], [20, 'costume'], [21, 'collection'], [22, 'options']]) say(`SW ${id} ${nm}(menu): reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | behind unopened menu KNOWN-GAP:sw-menu-${nm}-unentered`);
    } else {
      const sM = await oracle(page);
      const mInk = await inkInDesignRect(page, 0, 0, 1280, 768);
      const rows = [0, 1, 2, 3, 4].map((n) => parseHits(sM.ds.rop6MenuHits || '').find((c) => c.name === `row${n}`));
      // Anchored device rects match the original and theater arm32 post-layout references.
      const wantY = [108, 240, 372, 504, 636];
      const rowsOk = rows.every((r, n) => r && r.x === -4 && r.y === wantY[n] && r.w === 132 && r.h === 128);
      say(`SW 17 ingame-menu: reach=y open=y ctrls=- back=? ink=${mInk} snd=- layout=${rows.every(Boolean) ? (rowsOk ? 'ok:rows-anchored' : `mismatch:${rows.map((r) => (r ? `${r.x},${r.y},${r.w},${r.h}` : '?')).join(' ')}`) : 'unpublished'} | rows=${rows.filter(Boolean).length}/5 cancel=${parseHits(sM.ds.rop6MenuHits || '').some((c) => c.name === 'cancel') ? 'y' : 'n'}`);
      assert.ok(rowsOk, `form 17 rail rows match anchored device rects (got ${rows.map((r) => (r ? `${r.x},${r.y},${r.w},${r.h}` : '?')).join(' ')})`);
      const drivers = [];
      for (let row = 0; row < 5; row += 1) {
        let sR = await oracle(page);
        const r = parseHits(sR.ds.rop6MenuHits || '').find((c) => c.name === `row${row}`);
        if (!r) { say(`SW ${18 + row} mode${row}: reach=y open=n ctrls=0/0 back=- ink=- snd=- layout=- | row unpublished KNOWN-GAP:sw-menu-row${row}-missing`); continue; }
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input, 500);
        sR = await oracle(page);
        for (let rt = 0; rt < 12 && /form-missing/.test(String(sR.ds.rop6MenuRow || '')); rt += 1) {
          await page.waitForTimeout(500);
          await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input, 400);
          sR = await oracle(page);
        }
        const mounted = /:mode:/.test(String(sR.ds.rop6MenuRow || ''));
        const driver = String(sR.ds.rop6MenuMode || '').split(':')[0];
        drivers.push(driver || '?');
        if (!mounted) { say(`SW ${18 + row} mode${row}: reach=y open=n ctrls=0/0 back=- ink=- snd=- layout=- | row=${sR.ds.rop6MenuRow || '-'} KNOWN-GAP:sw-menu-mode${row}-unmounted`); continue; }
        if (driver === 'CollectionMenu') {
          await dismissEntryGuide(page, 'collection', { pointer: input });
        }
        if (driver === 'MissionMenu') {
          await dismissEntryGuide(page, 'mission', { pointer: input });
        }
        const modeInk = await inkInDesignRect(page, 64, 100, 1152, 600);
        let tapOk = 'n';
        if (driver === 'MissionMenu') {
          await cdpDrag(page, 640, 600, 640, 300, 12);
          const sD = await oracle(page);
          tapOk = /^scroll:/.test(String(sD.ds.rop6MenuModeTap || '')) ? 'y' : `n(${(sD.ds.rop6MenuModeTap || '-').slice(0, 30)})`;
        } else {
          let pt = [640, 384];
          if (driver === 'SummaryMenu') {
            const t0 = parseHits(sR.ds.rop6MenuModeHits || '').find((c) => c.name === 'tab0');
            if (t0) pt = [t0.x + (t0.w >> 1), t0.y + (t0.h >> 1)];
          } else if (driver === 'CharacterMenu') {
            const b0 = parseHits(sR.ds.rop6MenuModeHits || '').find((c) => c.name !== 'cancel' && c.w > 0);
            if (b0) pt = [b0.x + (b0.w >> 1), b0.y + (b0.h >> 1)];
          } else if (driver === 'CollectionMenu') { pt = [915, 396]; } else if (driver === 'OptionMenu') { pt = [482, 43]; }
          await tapDesign(page, pt[0], pt[1], input, 500);
          const sT = await oracle(page);
          tapOk = (sT.ds.rop6MenuModeTap || sT.ds.rop6MenuModeRefused) ? 'y' : 'n(empty)';
        }
        await tapDesign(page, 60, 2, input, 500);
        const sB = await oracle(page);
        const modeBack = (sB.ds.rop6MenuMode || '') === '';
        const fid = { MissionMenu: 18, SummaryMenu: 19, CharacterMenu: 20, CollectionMenu: 21, OptionMenu: 22 }[driver] || `mode${row}`;
        say(`SW ${fid} ${driver || `mode${row}`}(menu): reach=y open=y ctrls=${tapOk === 'y' ? 1 : 0}/1 back=${modeBack ? 'y' : 'n'} ink=${modeInk} snd=- layout=unpublished | row=${sR.ds.rop6MenuRow || '-'} tap=${tapOk} ${modeBack ? '' : 'KNOWN-GAP:sw-menu-mode-no-back'}`);
      }
      let sC = await oracle(page);
      for (let ct = 0; ct < 3 && (sC.ds.rop6MenuScreen || '') !== 'closed'; ct += 1) {
        await tapDesign(page, 60, 2, input, 500);
        sC = await oracle(page);
      }
      say(`SW 17b menu-close: reach=y open=y ctrls=1/1 back=${(sC.ds.rop6MenuScreen || '') === 'closed' ? 'y' : 'n'} ink=- snd=- layout=- | screen=${sC.ds.rop6MenuScreen || '-'}${(sC.ds.rop6MenuScreen || '') === 'closed' ? '' : ' KNOWN-GAP:sw-menu-no-close'}`);
    }
    // INVEN (form 14): the item twin shows only with items (device-exact).
    const sI = await oracle(page);
    const hud2 = parseHits(sI.ds.rop6HudHits || '');
    const itemTwin = hud2.find((x) => /item/i.test(x.name));
    if (itemTwin && itemTwin.w > 0) {
      await tapDesign(page, itemTwin.x + (itemTwin.w >> 1), itemTwin.y + (itemTwin.h >> 1), input, 500);
      const sI2 = await oracle(page);
      // [p6-ING] G4 (ING1 F1): the toggle twin (_pnlTItemTog*) NEVER opens the
      // inventory on device (ChangeItemToggleBut @0x1af2c5 flips [Item+0x29]
      // + plays ingame_press_item_tog_btn, no item gate, no form open); the
      // opener is _pnlTItemBut, shown only with items (GetItemGotCnt @0x19e67c).
      if (/tog/i.test(itemTwin.name)) {
        const tap = sI2.ds.rop6HudTap || '';
        const snd = sI2.ds.rop6HudSound || '';
        const closed = (sI2.ds.rop6Inven || '') === '' || (sI2.ds.rop6Inven || '') === 'none';
        const ok = tap === 'rop6-hud-toggle' && /^[0-9]+:ui-play:ingame_press_item_tog_btn:446$/.test(snd) && closed;
        say(`SW 14 inven: reach=y open=- ctrls=1/1 back=- ink=- snd=${/ui-play/.test(snd) ? 'y' : 'n'} layout=- | toggle@${itemTwin.x},${itemTwin.y},${itemTwin.w},${itemTwin.h} tap=${tap} snd=${snd || '-'} inven=${sI2.ds.rop6Inven || '-'}${ok ? ' (device-exact: the toggle flips + sounds, never opens; open/close by touch: rop6-ing-inven-with-items)' : ' KNOWN-GAP:sw-inven-toggle-leg'}`);
      } else {
        const opened = (sI2.ds.rop6Inven || '') !== '' && (sI2.ds.rop6Inven || '') !== 'none';
        say(`SW 14 inven: reach=y open=${opened ? 'y' : 'n'} ctrls=0/0 back=? ink=- snd=- layout=unpublished | twin@${itemTwin.x},${itemTwin.y},${itemTwin.w},${itemTwin.h} inven=${sI2.ds.rop6Inven || '-'} hits=${(sI2.ds.rop6InvenHits || '-').slice(0, 60)}${opened ? '' : ' KNOWN-GAP:sw-inven-unopenable'}`);
      }
    } else {
      say(`SW 14 inven: reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | no item twin on this path (device: ItemBut shows only with items) KNOWN-GAP:sw-inven-no-twin`);
    }
    say('SW 17c saveload-twins: reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | device-dead by bytes (twins Show(0), no shower; saveload.js) — no port gap');
    assert.deepEqual(errs, [], 'no page errors on the in-game path');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-ingame-walk'] }, lines };
  },
};

const camOf = (ds) => {
  const m = /^(\d+),(\d+)$/.exec(String(ds.rop6FieldCam || ''));
  return m ? [+m[1], +m[2]] : [0, 0];
};

const rop6SwScriptWalk = {
  id: 'rop6-sw-script-walk',
  title: 'SW: bounded story walk by touch — first-seen of QTE/talent/minigame/popup/game-over/credits surfaces (never played, only reached)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'sw'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 480000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input);
    await enterEpisodeScreen(page, input);
    await tapDesign(page, 641, 361, input, 900);
    let s = await oracle(page);
    assert.equal(s.ds.rop6State, 'play', 'entry-new enters play by touch');
    const seen = { qte: null, talent: null, minigame: null, popup: null, staff: null, common: null };
    const tappedUids = new Set();
    let taps = 0;
    let verdictAt = null;
    let ingameGuideDone = false;
    for (let i = 0; i < 150 && !verdictAt; i += 1) {
      const w = await oracle(page);
      if ((w.ds.rop6QteLive || '') !== '' && !seen.qte) seen.qte = `block=${w.ds.rop6Block} live=${String(w.ds.rop6QteLive).slice(0, 80)}`;
      if ((w.ds.rop6TalentLive || '') !== '' && !seen.talent) seen.talent = `block=${w.ds.rop6Block} live=${String(w.ds.rop6TalentLive).slice(0, 80)}`;
      if ((w.ds.rop6MinigameLive || '') !== '' && !seen.minigame) seen.minigame = `block=${w.ds.rop6Block} live=${String(w.ds.rop6MinigameLive).slice(0, 80)}`;
      if ((w.ds.rop6Popup || '') !== '' && !seen.popup) seen.popup = `block=${w.ds.rop6Block} popup=${String(w.ds.rop6Popup).slice(0, 60)}`;
      if (seen.qte || seen.talent || seen.minigame) { verdictAt = `block=${w.ds.rop6Block}`; break; }
      const waits = w.ds.rop6Waits || '';
      if (waits.indexOf('choice') >= 0) {
        const rows = parseHits(w.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
        if (rows[0]) await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), input, 300);
        else await tapDesign(page, 640, 384, input, 250);
        taps += 1;
      } else if (waits.indexOf('text') >= 0) {
        await tapDesign(page, 640, 384, input, 150);
        taps += 1;
      } else if (waits === '') {
        if (!ingameGuideDone) {
          ingameGuideDone = true;
          await dismissEntryGuide(page, 'ingame', { pointer: input });
          continue;
        }
        const uids = parseHits(w.ds.rop6FieldHits || '').filter((h) => h.name.indexOf('uid') === 0 && !tappedUids.has(h.name) && h.w > 0);
        if (uids.length === 0) {
          // Frontier with nothing left to tap: stop (a menu/inven leg, not a verdict).
          break;
        }
        const u = uids[0];
        tappedUids.add(u.name);
        const [ccx, ccy] = camOf(w.ds);
        let sx = u.x + (u.w >> 1) - ccx;
        let sy = u.y + (u.h >> 1) - ccy;
        if (sx < 0 || sx >= 1280 || sy < 0 || sy >= 768) {
          const dx = sx < 0 ? 1 : sx >= 1280 ? -1 : 0;
          const dy = sy < 0 ? 1 : sy >= 768 ? -1 : 0;
          await cdpDrag(page, 640 - dx * 260, 384 - dy * 260, 640 + dx * 260, 384 + dy * 260, 10);
          const w2 = await oracle(page);
          const [ccx2, ccy2] = camOf(w2.ds);
          const u2 = parseHits(w2.ds.rop6FieldHits || '').find((h) => h.name === u.name);
          if (!u2) continue;
          sx = u2.x + (u2.w >> 1) - ccx2;
          sy = u2.y + (u2.h >> 1) - ccy2;
          if (sx < 0 || sx >= 1280 || sy < 0 || sy >= 768) continue;
        }
        await tapDesign(page, Math.round(sx), Math.round(sy), input, 500);
        taps += 1;
      } else {
        await tapDesign(page, 640, 384, input, 250);
        taps += 1;
      }
    }
    const end = await oracle(page);
    say(`SW 36 qte: reach=${seen.qte ? 'y' : 'n'} open=${seen.qte ? 'y' : 'n'} ctrls=0/0 back=- ink=- snd=- layout=- | ${seen.qte || `unseen in ${taps} taps to block=${end.ds.rop6Block} KNOWN-GAP:sw-qte-unseen`} (never played: won only by input)`);
    say(`SW 23 talent: reach=${seen.talent ? 'y' : 'n'} open=${seen.talent ? 'y' : 'n'} ctrls=0/0 back=- ink=- snd=- layout=- | ${seen.talent || `unseen in ${taps} taps KNOWN-GAP:sw-talent-unseen`} (never played: won only by input)`);
    const mg = seen.minigame || '';
    for (const [id, nm] of [[8, 'lockpick'], [9, 'jigsaw'], [10, 'scratch'], [11, 'keypad'], [12, 'rollnumber'], [13, 'diallock'], [42, 'passdecode']]) {
      const hit = mg !== '' && new RegExp(nm, 'i').test(mg);
      say(`SW ${id} minigame-${nm}: reach=${hit ? 'y' : 'n'} open=${hit ? 'y' : 'n'} ctrls=0/0 back=- ink=- snd=- layout=- | ${hit ? mg : `unseen in ${taps} taps KNOWN-GAP:sw-minigame-${nm}-unseen`} (never played: won only by input)`);
    }
    const gameover = seen.popup && /restart/i.test(seen.popup);
    // [p6-ING] G6 (ING1 F2): no restart popup on the story walk is
    // DEVICE-EXACT — ShowPopup_Restart @0x1e1381 has exactly one caller
    // (Talent::ActionCancelBut @0x1ad750; raw-scan verified) and death shows
    // no popup (ing-death-shows-no-popup). The modal is touch-proven by
    // rop6-ing-talent-cancel, death+Continue by rop6-ing-death-continue.
    say(`SW 3b gameover: reach=${gameover ? 'y' : 'n'} open=${gameover ? 'y' : '-'} ctrls=- back=- ink=- snd=- layout=- | ${gameover ? seen.popup : `no restart popup in ${taps} taps (popup=${seen.popup || '-'}) — device-exact (ING1 F2), not a gap`}`);
    say(`SW 40 credits-skip: reach=n open=- ctrls=0/0 back=- ink=- snd=- layout=- | staff roll only at endings (op189); out of walk range KNOWN-GAP:sw-credits-unseen`);
    say(`SW 7 common: reach=? open=? ctrls=- back=- ink=- snd=- layout=- | EventCommon wrapper has no distinct canvas oracle on this path KNOWN-GAP:sw-common-no-oracle`);
    say(`SW walk-end: taps=${taps} uids=${tappedUids.size} block=${end.ds.rop6Block} waits=${end.ds.rop6Waits || '-'} ${verdictAt ? `verdict@${verdictAt}` : 'no-verdict'}`);
    assert.deepEqual(errs, [], 'no page errors on the script walk');
    return { coverage: { maps: [], endings: [], features: ['rop6-sw-script-walk'] }, lines };
  },
};

export const cases = [
  rop6SwTitleHub,
  rop6SwHubScreens,
  rop6SwEpisodeConsole,
  rop6SwTheaterWalk,
  rop6SwIngameWalk,
  rop6SwScriptWalk,
];
