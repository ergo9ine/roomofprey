/** RoP6 (회색도시 2) [p6-HUB] the hub gates by touch — production cases.
 *
 *  Isolated case module (no shared-registry edit):
 *    QA_HEADLESS_CASES=tests/headless/rop6-hub-cases.mjs node scripts/qa-headless.mjs --filter rop6-hub- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect=1). Every leg is a REAL touch
 *  on a Pixel-7 portrait profile; the page is only OBSERVED (canvas dataset
 *  oracle). G2 (HUB1 §2): the summary/character/collection gates feed from
 *  the LIVE loop pools (op200/op106/op112 writers); the event gate is
 *  server-fed ([ServerData+0x384] via IsResponseIsJson @0x1eba76) and stays
 *  shut offline (rop6-hub-event-server). The unlock walk plays New Game to
 *  block 21002's op114 autosave (op112(2,0)+op106(0)+op200(0) set all three
 *  pools), reloads, and opens each screen by touch from the hub.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

/** Design (1280x768) -> page CSS px through the live canvas box ([p6-INT3]
 *  DP PH-15: through the CSS rect, never the backing). */
async function toPage(page, dx, dy) {
  return page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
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

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

/** The first-run ScreenRate cells (form 31), read NODE-side from the staged
 *  shipped blobs through the same mount the app uses. */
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

/** Named touch cells of a hub-screen form blob (device geometry), read
 *  NODE-side through the screen's own mount (both mount shapes: byName Map
 *  and elements array — the shop mount exposes elements). */
async function formCells(formId, modFile, mountFn) {
  const mod = await import(new URL(`../../src/packs/rop6/ui/${modFile}`, import.meta.url).href);
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${formId - 1}.bin`)));
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const mount = mod[mountFn](bytes, info, {});
  if (mount.refusal) throw new Error(`form${formId}-mount:${mount.refusal}`);
  const ox = (mount.origin && mount.origin.x) || 0;
  const oy = (mount.origin && mount.origin.y) || 0;
  const byName = {};
  const put = (nm, r) => { byName[nm] = { x: r.x + ox, y: r.y + oy, w: r.w, h: r.h }; };
  if (mount.byName instanceof Map) {
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
  } else if (Array.isArray(mount.elements)) {
    for (const el of mount.elements) if (el.name && el.rect) put(el.name, el.rect);
  } else {
    throw new Error(`form${formId}-mount-shape`);
  }
  return byName;
}

/** Fresh boot -> title -> (first-run ScreenRate) -> the hub. */
async function driveToHub(page, base, input, { clear = true } = {}) {
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  if (clear) {
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* private mode */ } });
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  }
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
  const hub = await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input === 'touch' ? 'touch' : 'mouse' });
  return hub;
}

const hubRestored = (s) => s.ds.rop6State === 'mainmenu' && (s.ds.rop6MainmenuScreen || '') === '';

/** Hub twin centres ([p6-VPF] F1: ANCHORED device twins — the hub routes
 *  taps at the OnResize cascade output. summary (700,499,185,184),
 *  character (888,499,185,184), collection (1075,499,185,184); episode and
 *  event are unmoved (al=0x0). The authored SW1 §3a points are retired.) */
const TWIN = {
  summary: { x: 792, y: 591 },
  character: { x: 980, y: 591 },
  collection: { x: 1167, y: 591 },
  event: { x: 60, y: 146 },
  episode: { x: 247, y: 340 },
  shop: { x: 250, y: 571 },
};

const rop6HubFreshGates = {
  id: 'rop6-hub-fresh-gates',
  title: 'HUB [p6-HUB] G2: fresh, the gates keep summary/character/collection/event shut (device-exact) and gated taps fall through by hit order',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const s0 = await driveToHub(page, base, 'touch');
    // Fresh: 5 twins; the save part reads epi-1 (the screenrate decision's
    // device-exact Save(3,-1,-1) wrote the envelope, epiNum -1 = no episode
    // started, so continue stays hidden and the count is what matters).
    assert.match(String(s0.ds.rop6Mainmenu || ''), /^hub:5:/, 'fresh hub: 5 twins');
    assert.equal(s0.ds.rop6MainmenuCont || '', '', 'fresh hub: no continue line (epi -1 < 0)');
    // [p6-VPF] F1: the anchored layout is clean — no twin sits behind
    // the gated ones, so every gated tap lands nowhere (the authored shop
    // fall-through is retired with the overlap).
    for (const key of ['summary', 'character', 'collection']) {
      await tapDesign(page, TWIN[key].x, TWIN[key].y, 'touch');
      const s = await oracle(page);
      assert.equal(s.ds.rop6MainmenuHit || '', '', `${key} tap hits nothing (twin hidden, no twin behind)`);
      assert.equal(s.ds.rop6MainmenuScreen || '', '', `${key} stays shut fresh (IsExistVaildItem = 0: pools zero)`);
    }
    // Event: the server-fed gate stays shut offline — refused BY NAME.
    await tapDesign(page, TWIN.event.x, TWIN.event.y, 'touch');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MainmenuHit || '', '', 'event tap hits nothing ([ServerData+0x384] = 0 offline)');
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'event stays shut offline (rop6-hub-event-server: writer IsResponseIsJson @0x1eba76, server JSON only)');
    // Shop OPENS by its own (unmoved) twin — then its own close twin
    // returns to the hub.
    const shopQuit = (await formCells(30, 'shop.js', 'mountRoP6ShopMenu')).m_pnlTouch_CloseBtn;
    const qc = { x: shopQuit.x + (shopQuit.w >> 1), y: shopQuit.y + (shopQuit.h >> 1) };
    await tapDesign(page, TWIN.shop.x, TWIN.shop.y, 'touch');
    const opened = await poll(page, async () => {
      const q = await oracle(page);
      return (q.ds.rop6MainmenuScreen || '').indexOf('shop:') === 0 ? { ok: true, value: q } : { ok: false, detail: `screen=${q.ds.rop6MainmenuScreen} hit=${q.ds.rop6MainmenuHit}` };
    }, 20000, 'the shop twin opens the shop fresh');
    assert.equal(opened.ds.rop6MainmenuHit || '', 'shop', `the tap lands on the shop button (${opened.ds.rop6MainmenuHit})`);
    await tapDesign(page, qc.x, qc.y, 'touch');
    await poll(page, async () => {
      const q = await oracle(page);
      return hubRestored(q) ? { ok: true, value: q } : { ok: false, detail: `screen=${q.ds.rop6MainmenuScreen}` };
    }, 20000, 'the shop close twin returns to the hub');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-hub-fresh-gates', hub: s0.ds.rop6Mainmenu, event: 'rop6-hub-event-server' });
    return { coverage: { maps: [], endings: [], features: ['rop6-hub-fresh-gates'] } };
  },
};

/** Tap text waits at the dialogue centre until the 21002 autosave lands
 *  (motions — mono/field/goal — resolve on guest ticks, never by tap).
 *  Naming: the 21000->21002 op3 chain runs SESSION-internal (the loop's
 *  block var stays 21000), so 21002's op114 reports `saved:21000`
 *  (lastSave.block = rbStartSnap.block, boot.js:3012). The save is complete
 *  the moment it lands: op112(idx 2) + op106(idx 32) + op200(idx 44) all
 *  precede op114 (idx 46). */
async function driveToSave21002(page, input) {
  let taps = 0;
  return poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6Save === 'saved:21000') return { ok: true, value: { s, taps } };
    const waits = String(s.ds.rop6Waits || '');
    if (s.ds.rop6State !== 'play') return { ok: false, detail: `state=${s.ds.rop6State} block=${s.ds.rop6Block} waits=${waits} taps=${taps}` };
    if (/text/.test(waits)) { await tapDesign(page, 640, 384, input); taps += 1; }
    return { ok: false, detail: `block=${s.ds.rop6Block} waits=${waits} taps=${taps} save=${s.ds.rop6Save || '-'}` };
  }, 240000, 'New Game reaches the 21002 autosave (op112+op106+op200 set the pools)');
}

/** Open one gated screen by its hub twin, touch a REAL control, close it.
 *  The form-backed screens (character/collection) fetch their blobs on
 *  first tap, so the twin is re-tapped until the mount lands (device async).
 *  Controls: summary tab0 (1231,197) answers `tab0`; a character row band
 *  answers an economy action (equip/locked/buy-question/scroll); the
 *  collection body answers the TERMINAL row-consumed none (the device hit
 *  the row and stopped — app.js rop6CollectionTap). */
async function openTouchClose(page, input, key, screenPrefix, tapDs) {
  let opened = null;
  let last = '';
  for (let i = 0; i < 10 && !opened; i += 1) {
    await tapDesign(page, TWIN[key].x, TWIN[key].y, input);
    await page.waitForTimeout(1200);
    const s = await oracle(page);
    last = `screen=${s.ds.rop6MainmenuScreen} hit=${s.ds.rop6MainmenuHit} refused=${s.ds.rop6MainmenuRefused || '-'}`;
    if ((s.ds.rop6MainmenuScreen || '').indexOf(screenPrefix) === 0) opened = s;
  }
  assert.ok(opened, `${key} opens by its hub twin :: ${last}`);
  if (key === 'collection') {
    // Clear the collection guide before the first body tap.
    await dismissEntryGuide(page, 'collection', { pointer: input === 'touch' ? 'touch' : 'mouse' });
  }
  let touched = null;
  if (key === 'summary') {
    await tapDesign(page, 1231, 197, input); // tab0 (1182,166,98,63)
    touched = await poll(page, async () => {
      const s = await oracle(page);
      return String(s.ds[tapDs] || '').indexOf('tab0') === 0 ? { ok: true, value: s } : { ok: false, detail: `${tapDs}=${s.ds[tapDs] || '-'}` };
    }, 20000, 'summary answers the tab0 tap');
  } else if (key === 'character') {
    // The hub twin opens Info with no guide. Tap the real Costume tab
    // (696,0,235,87) so the bands below run in Costume mode, then clear
    // the costume guide before the centre tap publishes the bands.
    await tapDesign(page, 813, 43, input);
    await poll(page, async () => {
      const s = await oracle(page);
      return String(s.ds[tapDs] || '').indexOf('tab:') === 0 ? { ok: true, value: s } : { ok: false, detail: `${tapDs}=${s.ds[tapDs] || '-'}` };
    }, 20000, 'character Costume tab switches from Info');
    await dismissEntryGuide(page, 'costume', { pointer: input === 'touch' ? 'touch' : 'mouse' });
    await tapDesign(page, 640, 384, input); // publishes rop6CostumeHits bands
    await page.waitForTimeout(800);
    const s0 = await oracle(page);
    const bands = String(s0.ds.rop6CostumeHits || '').split(';').map((h) => {
      const m = /^p\d+r\d+:(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
      return m ? { x: +m[1] + (+m[3] >> 1), y: +m[2] + (+m[4] >> 1) } : null;
    }).filter(Boolean);
    assert.ok(bands.length > 0, `costume row bands publish (${s0.ds.rop6CostumeHits || '-'})`);
    for (const b of bands.slice(0, 4)) {
      await tapDesign(page, b.x, b.y, input);
      await page.waitForTimeout(600);
      const s = await oracle(page);
      if (/^(equip|locked|buy-question|scroll):/.test(String(s.ds[tapDs] || ''))) { touched = s; break; }
      last = `${tapDs}=${s.ds[tapDs] || '-'}`;
    }
    assert.ok(touched, `character answers a row-band tap with an economy action :: ${last}`);
  } else {
    await tapDesign(page, 640, 384, input); // the body control
    touched = await poll(page, async () => {
      const s = await oracle(page);
      return String(s.ds[tapDs] || '') === 'none:trophy-body-untappable' ? { ok: true, value: s } : { ok: false, detail: `${tapDs}=${s.ds[tapDs] || '-'}` };
    }, 20000, 'collection answers the terminal row-consumed none');
  }
  await tapDesign(page, 64, 53, input); // the Cancel twin (all three screens)
  await poll(page, async () => {
    const s = await oracle(page);
    return hubRestored(s) ? { ok: true, value: s } : { ok: false, detail: `screen=${s.ds.rop6MainmenuScreen}` };
  }, 20000, `${key} closes back to the hub`);
  return { opened, touched };
}

const rop6HubUnlockWalk = {
  id: 'rop6-hub-unlock-walk',
  title: 'HUB [p6-HUB] G2: New Game to the 21002 autosave, reload, and summary/character/collection each open by touch from the hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await driveToHub(page, base, 'touch');
    await tapDesign(page, TWIN.episode.x, TWIN.episode.y, 'touch');
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25' && /^(main|side):\d+$/.test(String(s.ds.rop6EpisodePaint || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady} paint=${s.ds.rop6EpisodePaint}` };
    }, 30000, 'the episode screen is up and painting');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    await tapDesign(page, 641, 361, 'touch'); // anchored entry-new twin
    await poll(page, async () => {
      const s = await oracle(page);
      return (s.ds.rop6State === 'play' && s.ds.rop6Block === '21000') ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} block=${s.ds.rop6Block}` };
    }, 30000, 'New Game starts at block 21000');
    const { taps } = await driveToSave21002(page, 'touch');
    // Reload in the same context: the save + options persist, the hub
    // re-mounts over the played pools (no play->hub leg on the device).
    await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
    await poll(page, async () => {
      const s = await oracle(page);
      const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
      return (s.ds.rop6State === 'title' && painted) ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
    }, 120000, 'the reload settles on the title');
    await tapDesign(page, 640, 384, 'touch');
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
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch');
        await page.waitForTimeout(400);
      }
    }
    const hub = await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6State === 'mainmenu' && s.ds.rop6Mainmenu
        ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} hub=${s.ds.rop6Mainmenu}` };
    }, 30000, 'the hub mounts over the played save');
    await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
    assert.match(String(hub.ds.rop6Mainmenu || ''), /^hub:9:/, `played pools open the gates: 9 twins (${hub.ds.rop6Mainmenu})`);
    assert.ok((hub.ds.rop6MainmenuCont || '') !== '', 'the continue line shows the played save');
    const sum = await openTouchClose(page, 'touch', 'summary', 'summary', 'rop6SummaryTap');
    const chr = await openTouchClose(page, 'touch', 'character', 'character', 'rop6CostumeTap');
    const col = await openTouchClose(page, 'touch', 'collection', 'collection', 'rop6CollectionTap');
    // Event: still shut (server-fed, nothing arrived) — the named refusal.
    await tapDesign(page, TWIN.event.x, TWIN.event.y, 'touch');
    const ev = await oracle(page);
    assert.equal(ev.ds.rop6MainmenuScreen || '', '', 'event stays shut after progress too (rop6-hub-event-server)');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({
      case: 'rop6-hub-unlock-walk',
      taps,
      hub: hub.ds.rop6Mainmenu,
      cont: hub.ds.rop6MainmenuCont,
      summary: sum.touched.ds.rop6SummaryTap,
      character: chr.touched.ds.rop6CostumeTap,
      collection: col.touched.ds.rop6CollectionTap,
    });
    return { coverage: { maps: [], endings: [], features: ['rop6-hub-unlock-walk'] }, block: 21002 };
  },
};

export const cases = [rop6HubFreshGates, rop6HubUnlockWalk];
