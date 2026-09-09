/** RoP6 (회색도시 2) P6-HT touch cases: the HUD Talk twin (op196), the HUD
 *  Back twin (op127) and inventory-fired USE / PASS scripts, played by a
 *  phone finger through the production touch path.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ht-cases.mjs node scripts/qa-headless.mjs --filter rop6-ht- --workers 1
 *
 *  ENTRY (HARNESS-ONLY, labelled — the PP menu-modes precedent): no touch
 *  path reaches these maps today. New Game stops at the map-8 exit (talent +
 *  timing QTE); the episode screen routes no finger scroll or tab, so mission
 *  rows past the first ~5 of an episode (viewport 508 / row 96,
 *  ROP6_MISSION_LIST) have no reachable Start twin; and a transplanted save
 *  resumes the BLOCK but not the map (app.js loads field 1 at play creation
 *  and never restores the saved map), so a minted save cannot land on map
 *  20/25/169. The entry therefore runs in an inspect page with the shell box
 *  hidden: `?episode=E&goal=G` + `_rop6Hub.playEntry()` is the goal lane —
 *  startEpisode({epiNum,goalIdx}) + mapFirstScript(), exactly the calls the
 *  Start twin makes (rop6PpEpisodeFireStart) — or `?block=B` for a story
 *  ChangeMap block. From the first ChangeMap on, every map loads through the
 *  engine's own ShowField lane and EVERY player leg is a real touchscreen
 *  gesture on the canvas (the pointer handlers and overlay paints are the
 *  production code — nothing in them is gated on ?inspect).
 *
 *  Timing: every wait polls the canvas oracle (rop6Waits / rop6Block /
 *  rop6Cross / rop6Inven / rop6HudHits …), never a fixed frame count, so the
 *  cases hold at 60 Hz rAF and at the guest 30 Hz rate.
 *  Evidence is structured NUMBERS/strings from the oracle (and ink counts).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    return { ds: canvas ? { ...canvas.dataset } : {} };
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
    await page.waitForTimeout(150);
  }
}

/** A design-space (1280x768) tap through the real touchscreen. */
async function tapDesign(page, dx, dy, settleMs = 250) {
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
  await page.waitForTimeout(settleMs);
  return m;
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

const centre = (h) => [h.x + (h.w >> 1), h.y + (h.h >> 1)];

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

async function bootInspect(page, base, query) {
  await page.goto(`${base}/?game=6&inspect=1${query}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const ok = s.ds.rop6State === 'refused' || s.ds.rop6State === 'mainmenu' || s.ds.rop6State === 'screenrate'
      || (s.ds.rop6State === 'title' && painted);
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 180000, 'boot settles');
}

/** HARNESS-ONLY entry (see the header): fresh store, title -> ScreenRate ->
 *  hub by touch, then the shell's playEntry runs rop6EnterPlay('hub-entry')
 *  — the goal lane (?episode&goal) or the caller-named ChangeMap block. */
async function enterPlay(page, base, query) {
  await page.goto(`${base}/?game=6&inspect=1${query}`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* noop */ } });
  let s = await bootInspect(page, base, query);
  assert.notEqual(s.ds.rop6State, 'refused', `boot refused: ${s.ds.rop6Refusal || ''}`);
  await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
  if (s.ds.rop6State === 'title') {
    await tapDesign(page, 640, 384, 800);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 60000, 'title leaves');
  }
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 500);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 60000, 'hub mounts');
  }
  const entered = await page.evaluate(() => {
    try {
      document.getElementById('rop6-shell')._rop6Hub.playEntry();
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, `harness entry (${entered.text || ''})`);
  return poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} play=${v.ds.rop6Play || '-'}` };
  }, 60000, 'play entered');
}

const waitsOf = (ds) => String(ds.rop6Waits || '').split(',').filter(Boolean);
const popupLive = (ds) => { const p = ds.rop6Popup || ''; return p !== '' && p !== 'pending'; };
const itemPopLive = (ds) => (ds.rop6ItemPop || '') !== '';
const invenShown = (ds) => String(ds.rop6Inven || '').startsWith('shown');

/** Drain the story by the player's taps (text/popup/item-pop/choice) until
 *  `until(ds)` holds. Taps ONLY while something waits for a tap — never on a
 *  quiet frontier (that would fire field objects). Choices take the next row
 *  of `choices` (the deduction answers, derived from the granting branches
 *  in the bytes). Fails on a verdict park (none is on these paths). */
async function settle(page, until, { choices = [], timeoutMs = 240000, label = 'settle', trail = null } = {}) {
  const t0 = Date.now();
  let taps = 0;
  let asked = 0;
  for (;;) {
    const o = await oracle(page);
    const ds = o.ds;
    if (trail && ds.rop6Block && trail[trail.length - 1] !== ds.rop6Block) trail.push(ds.rop6Block);
    assert.equal(ds.rop6State, 'play', `${label}: stays in play (${ds.rop6Play || ''})`);
    if (until(ds)) return { ds, taps };
    if (Date.now() - t0 > timeoutMs) {
      throw new Error(`${label}: timeout after ${taps} taps (block=${ds.rop6Block} waits=${ds.rop6Waits} inven=${ds.rop6Inven} popup=${ds.rop6Popup} itempop=${ds.rop6ItemPop} cross=${String(ds.rop6Cross || '').slice(-160)})`);
    }
    const w = waitsOf(ds);
    assert.ok(!w.some((k) => k === 'qte' || k === 'minigame' || k === 'talent'), `${label}: no verdict park on this path (waits=${ds.rop6Waits})`);
    if (popupLive(ds)) {
      const ph = parseHits(ds.rop6PopupHits);
      if (ph[0]) await tapDesign(page, ...centre(ph[0]), 300);
      else await tapDesign(page, 640, 384, 300);
      taps += 1;
    } else if (itemPopLive(ds)) {
      await tapDesign(page, 640, 384, 300);
      taps += 1;
    } else if (w.includes('choice')) {
      const rows = parseHits(ds.rop6ChoiceHits).filter((r) => /^row\d+$/.test(r.name));
      if (rows.length < 2) { await page.waitForTimeout(200); continue; }
      const want = choices[asked] ?? 0;
      const row = rows.find((r) => r.name === `row${want}`);
      assert.ok(row, `${label}: choice row ${want} published (${ds.rop6ChoiceHits})`);
      const selBefore = String(ds.rop6ChoiceSel || ''); // [+0x31]:open|locked:frames — this snapshot's select
      await tapDesign(page, ...centre(row), 400);
      // [P6-C03] ChangeAnsMot: the first release highlights, the second confirms — ask the next deduction
      // row only after THIS one confirmed (releases during the close are confirm-locked no-ops). A select
      // already locked in this snapshot never counts: its confirm was counted, and a tap that lands after
      // its close leaves the old ':confirm' leg in rop6Choice.
      if (!/:locked:/.test(selBefore) && /:confirm$/.test(String((await oracle(page)).ds.rop6Choice || ''))) asked += 1;
      taps += 1;
    } else if (w.includes('text') || w.includes('itempop') || w.includes('printpopup')) {
      await tapDesign(page, 640, 384, 220);
      taps += 1;
    } else {
      await page.waitForTimeout(200);
    }
  }
}

const crossHas = (ds, s) => String(ds.rop6Cross || '').split('>').includes(s);

/** Count painted ink of the stand-in twin stroke (#7fd4a8) on a rect's
 *  border band (canvas px) — the HUD paint numbers, never an image view.
 *  [P6-C18] The stroke is 1 backing px wide, so most of its pixels are
 *  antialiased blends with the field art under the twin; a pure-colour
 *  match (±24) counted 0 over map 22's bright field in the runner
 *  artifact, while the twin's mint fill+stroke family counted 1713 vs 0
 *  in the control. Count that FAMILY instead: green-max pixels with a
 *  mint hue ((b-r)/d in [0.08,0.92] with d=g-min(r,b)), saturation
 *  d/g < 0.52 and value g/255 > 0.32 (#7fd4a8: hue ~152, sat 0.40;
 *  sky fails hue, saturated field greens fail saturation).
 *  [audit A-02] Only the BORDER PERIMETER counts (within 1 canvas px
 *  of a rect edge, where the 1px stroke is centred): the whole-rect
 *  family also matches the centred #d7ffe9 button label (ratio 0.45,
 *  sat 0.16), so a label-only HUD passed. The perimeter excludes every
 *  centre label and keeps the terrain sample area minimal; deleting
 *  the fill+stroke calls now counts field only (label-only canary:
 *  Talk 0, Back fails the paintedTwin ratio), gated as before. */
async function twinInk(page, h) {
  return page.evaluate((r) => {
    const c = document.getElementById('game');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const ex0 = r.x * sx; const ey0 = r.y * sy;
    const ex1 = (r.x + r.w) * sx; const ey1 = (r.y + r.h) * sy;
    const x0 = Math.max(0, Math.floor(ex0) - 2);
    const y0 = Math.max(0, Math.floor(ey0) - 2);
    const w = Math.min(c.width - x0, Math.ceil(ex1) - x0 + 4);
    const hh = Math.min(c.height - y0, Math.ceil(ey1) - y0 + 4);
    const d = c.getContext('2d').getImageData(x0, y0, w, hh).data;
    let stroke = 0;
    let sampled = 0;
    for (let yy = 0; yy < hh; yy += 1) {
      for (let xx = 0; xx < w; xx += 1) {
        const px = x0 + xx; const py = y0 + yy;
        const band = Math.min(Math.abs(px - ex0), Math.abs(px - ex1), Math.abs(py - ey0), Math.abs(py - ey1));
        if (band > 1) continue;
        sampled += 1;
        const i = (yy * w + xx) * 4;
        const rr = d[i]; const gg = d[i + 1]; const bb = d[i + 2];
        if (gg < rr || gg < bb) continue;
        const dd = gg - Math.min(rr, bb);
        if (dd <= 0) continue;
        const ratio = (bb - rr) / dd;
        if (ratio >= 0.08 && ratio <= 0.92 && dd / gg < 0.52 && gg / 255 > 0.32) stroke += 1;
      }
    }
    return { stroke, sampled };
  }, h);
}

/** The twin's stroke ink must stand out against the same-size control rect
 *  400 design px away (no HUD paint there): painted, not just published.
 *  [P6-C18] Anchored Talk/Back twins sit at the bottom edge, so the control
 *  goes 400 px UP when 400 px down would leave the 768 design canvas. */
async function paintedTwin(ctx, h, label) {
  const { page } = ctx;
  const twin = await twinInk(page, h);
  const cy = h.y + 400 + h.h <= 768 ? h.y + 400 : h.y - 400;
  const controlRect = { x: h.x, y: cy, w: h.w, h: h.h };
  const ctrl = await twinInk(page, controlRect);
  ctx.record({ type: 'rop6-hud-twin-ink', label, rect: h, controlRect, twin, control: ctrl });
  assert.ok(twin.stroke >= 12 && twin.stroke > 3 * ctrl.stroke,
    `the ${label} twin is painted (stroke ink ${twin.stroke}/${twin.sampled} vs control ${ctrl.stroke}/${ctrl.sampled})`);
  return { stroke: twin.stroke, control: ctrl.stroke };
}

/** The quiet frontier with the named HUD twin published by the paint. */
async function frontierWith(page, twin, label, opts = {}) {
  const { ds } = await settle(page, (d) => waitsOf(d).length === 0 && !popupLive(d) && !itemPopLive(d) && !invenShown(d)
    && parseHits(d.rop6HudHits).some((h) => h.name === twin) && (!opts.block || String(d.rop6Block || '').startsWith(opts.block)), { ...opts, label });
  return ds;
}

/** The inventory is open (op251 re-open, or the ItemBut close leg). */
async function invenOpen(page, label, opts = {}) {
  const { ds } = await settle(page, (d) => waitsOf(d).length === 0 && !popupLive(d) && !itemPopLive(d) && invenShown(d)
    && parseHits(d.rop6InvenHits).some((h) => /^slot\di\d+$/.test(h.name)), { ...opts, label });
  return ds;
}

const slotOf = (ds, item) => {
  const s = parseHits(ds.rop6InvenHits).find((h) => new RegExp(`^slot\\di${item}$`).test(h.name));
  return s ? { hit: s, slot: Number(/^slot(\d)/.exec(s.name)[1]) } : null;
};

/** Select a held item by its slot third (the drag surface's press+release). */
async function invenSelect(page, item) {
  const ds0 = (await oracle(page)).ds;
  const s = slotOf(ds0, item);
  assert.ok(s, `item ${item} held (${ds0.rop6InvenHits})`);
  await tapDesign(page, ...centre(s.hit), 400);
  const ds = (await oracle(page)).ds;
  assert.equal(ds.rop6InvenTap || '', `select:${s.slot}`, `slot ${s.slot} (item ${item}) selects`);
  return { ds, slot: s.slot };
}

/** Strike a published inventory sprite twin by name. */
async function invenStrike(page, name) {
  const ds0 = (await oracle(page)).ds;
  const h = parseHits(ds0.rop6InvenHits).find((x) => x.name === name);
  assert.ok(h && h.w > 0, `${name} published (${ds0.rop6InvenHits})`);
  await tapDesign(page, ...centre(h), 450);
  return (await oracle(page)).ds;
}

// ---------------------------------------------------------------------------
// 1. map 20 -> 22 -> 23: USE of item 20 fires its own script (20014), the
//    armed uid tap leaves map 20, and map 22 is left through the Talk twin.
// ---------------------------------------------------------------------------
const rop6HtTalkMap22 = {
  id: 'rop6-ht-talk-map22',
  title: 'P6-HT: row 24 -> map 20: USE item 20 fires 20014 by touch (form leaves, arm kept), armed uid taps -> 20023 -> map 22; the painted Talk twin fires op196 script 10 -> 22010 -> map 23',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ht', 'hud', 'talk', 'inven', 'use'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const e = await enterPlay(page, baseUrl, '&episode=0&goal=24');
    assert.match(e.ds.rop6EntryLane || '', /^epigoal:24->1020$/, `goal lane arms row 24's first script (${e.ds.rop6EntryLane})`);
    const trail = [];
    // Map 20's intro drains to the frontier (3 items held -> ItemBut live).
    let ds = await frontierWith(page, '_pnlTItemBut', 'map-20 frontier', { block: '20', trail });
    assert.ok(crossHas(ds, 'map-first:20000'), `map 20 entered by ChangeMap (${ds.rop6Cross})`);
    // ItemBut twin -> IngameClose mode 0 -> the inventory (USE type).
    const ib = parseHits(ds.rop6HudHits).find((h) => h.name === '_pnlTItemBut');
    await tapDesign(page, ...centre(ib), 500);
    ds = await invenOpen(page, 'inventory opens');
    assert.equal(ds.rop6HudTap || '', 'mot0:state2', 'ItemBut closes into IngameClose mode 0 (SetIngameState 2)');
    const sel = await invenSelect(page, 20);
    ds = await invenStrike(page, `_sgUseBut${sel.slot}`);
    assert.equal(ds.rop6InvenTap || '', `use:${sel.slot}:20014`, 'USE item 20 fires its own USE script 14 (+20000)');
    assert.equal(ds.rop6Inven || '', 'fired:20014', 'the fired script leaves the form (SetIngameState(1) -> FreeIngameState frees form 0xe)');
    // The fired block RUNS (the loop chased it) and drains back to the frontier.
    ds = await frontierWith(page, '_pnlTItemBut', 'after the USE fire', { block: '20', trail });
    assert.ok(crossHas(ds, `inven-use:${sel.slot}:20014`), `20014 reached (${ds.rop6Cross})`);
    // A quiet tap (clean miss, top strip) publishes the live field rects.
    await tapDesign(page, 640, 30, 400);
    ds = (await settle(page, (d) => waitsOf(d).length === 0 && !popupLive(d) && !itemPopLive(d), { label: 'probe drain', trail })).ds;
    const tapUid = async (uid, want) => {
      const g = (await oracle(page)).ds;
      const c = parseHits(g.rop6FieldHits).find((h) => h.name === `uid${uid}`);
      assert.ok(c && c.w > 0, `uid${uid} live (${g.rop6FieldHits})`);
      const m = /^(-?\d+),(-?\d+)$/.exec(g.rop6FieldCam || '0,0');
      const [cx, cy] = m ? [+m[1], +m[2]] : [0, 0];
      await tapDesign(page, c.x + (c.w >> 1) - cx, c.y + (c.h >> 1) - cy, 500);
      const f = (await oracle(page)).ds;
      assert.equal(f.rop6Fire || '', want, `uid${uid} fires ${want}`);
      return f;
    };
    // uid7 with item 20 still armed: 20020's op211 passes, the cursor leg
    // runs 20023 (first: the flashback leg sets flag 113) ...
    await tapUid(7, 'tap:field:20020');
    ds = await frontierWith(page, '_pnlTMenuBut', 'flashback drains', { block: '20', trail });
    assert.equal((await oracle(page)).ds.rop6Block, '20020', 'still on map 20 after the flashback leg');
    // ... and again: 20023's flag-113 leg removes the items and ChangeMaps 22.
    await tapUid(7, 'tap:field:20020');
    ds = await frontierWith(page, '_pnlTTalk', 'map-22 frontier (Talk armed by 22002 op196(1,10))', { block: '22', trail });
    assert.ok(crossHas(ds, 'map-first:22000'), `map 22 entered (${ds.rop6Cross})`);
    const talk = parseHits(ds.rop6HudHits).find((h) => h.name === '_pnlTTalk');
    assert.deepEqual([talk.x, talk.y, talk.w, talk.h], [1148, 651, 132, 117], 'Talk twin = _pnlTTalk anchored (1148,651,132,117) [P6-C18 native Anchor2], live while [GS+0x334] != -1');
    const ink = await paintedTwin(ctx, talk, 'Talk');
    // The Talk twin: mot 2 -> IngameClose mode 2 -> RunEventScript(10) -> 22010.
    await tapDesign(page, ...centre(talk), 500);
    ds = (await oracle(page)).ds;
    assert.equal(ds.rop6HudTap || '', 'mot2:statex:fired10', 'Talk closes into mode 2 and fires the armed script 10');
    ds = (await settle(page, (d) => crossHas(d, 'map-first:23000'), { label: 'Talk exit drains to map 23', trail })).ds;
    assert.ok(crossHas(ds, 'menu-fire:2:22010'), `the loop chased 10 + 22000 (${ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [20, 22, 23], endings: [], features: ['rop6-ht-talk-map22', 'hud-talk-button', 'inven-fired-script:use'] },
      cross: String(ds.rop6Cross || '').split('>').slice(-8).join('>'), blocks: trail.join('>'), talkInk: `${ink.stroke}/${ink.control}`,
    };
  },
};

// ---------------------------------------------------------------------------
// 2. op127 Back: 178035 (the story's ChangeMap into 169) -> 169000 arms the
//    back script 5 -> the painted Back twin fires it -> 169005 -> map 178.
// ---------------------------------------------------------------------------
const rop6HtBackMap169 = {
  id: 'rop6-ht-back-map169',
  title: 'P6-HT: 178035 ChangeMap -> map 169 (169000 op127(1,5) arms Back); the painted Back twin closes into IngameClose mode 1 -> 169005 -> ChangeMap 178',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ht', 'hud', 'back'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const e = await enterPlay(page, baseUrl, '&block=178035');
    assert.match(e.ds.rop6Play || '', /^running:178035$|^running:/, `the ChangeMap block runs (${e.ds.rop6Play})`);
    const trail = [];
    let ds = await frontierWith(page, '_pnlTBackBut', 'map-169 frontier (Back armed)', { block: '169', trail });
    assert.ok(crossHas(ds, 'map-first:169000'), `map 169 entered by ChangeMap (${ds.rop6Cross})`);
    const back = parseHits(ds.rop6HudHits).find((h) => h.name === '_pnlTBackBut');
    assert.deepEqual([back.x, back.y, back.w, back.h], [576, 705, 128, 63], 'Back twin = _pnlTBackBut anchored (576,705,128,63) [P6-C18 native Anchor2], live while [Event+0x10] != -1');
    const ink = await paintedTwin(ctx, back, 'Back');
    await tapDesign(page, ...centre(back), 500);
    ds = (await oracle(page)).ds;
    assert.equal(ds.rop6HudTap || '', 'mot1:statex:fired5', 'Back closes into mode 1 and fires the op127 script 5');
    ds = (await settle(page, (d) => crossHas(d, 'map-first:178000'), { label: 'Back exit drains to map 178', trail })).ds;
    assert.ok(crossHas(ds, 'menu-fire:1:169005'), `the loop chased 5 + 169000 (${ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [169, 178], endings: [], features: ['rop6-ht-back-map169', 'hud-back-button'] },
      cross: String(ds.rop6Cross || '').split('>').slice(-6).join('>'), blocks: trail.join('>'), backInk: `${ink.stroke}/${ink.control}`,
    };
  },
};

// ---------------------------------------------------------------------------
// 3. map 25 (report submission): OK/USE and PASS fired scripts, the four
//    result-less merges with their deduction choices, item 30 handed to
//    char 1 -> 25028 -> 25004 -> ChangeMap 26. Played inside the form the
//    scripts re-open themselves (op251 SetIngameState(3) = OK type).
// ---------------------------------------------------------------------------
const rop6HtUsePassMap25 = {
  id: 'rop6-ht-usepass-map25',
  title: 'P6-HT: row 27 -> map 25 played in the op251-opened inventory by touch: OK 22/25 (25010/25013 -> item 23), merges with deduction rows, PASS 27 to char 1 (25025), PASS 30 to char 1 -> 25028 -> 25004 -> map 26',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ht', 'inven', 'use', 'pass', 'merge'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const e = await enterPlay(page, baseUrl, '&episode=0&goal=27');
    assert.match(e.ds.rop6EntryLane || '', /^epigoal:27->1022$/, `goal lane arms row 27's first script (${e.ds.rop6EntryLane})`);
    const trail = [];
    // 25002: op194 x2 (pass chars 1, 17), items 22/25, op251(1) -> the form.
    let ds = await invenOpen(page, 'map-25 intro opens the form (op251 -> state 3)', { trail, timeoutMs: 300000 });
    assert.ok(crossHas(ds, 'map-first:25000'), `map 25 entered by ChangeMap (${ds.rop6Cross})`);
    assert.ok(parseHits(ds.rop6InvenHits).every((h) => h.name !== '_sgGoGame'), 'state 3 = OK type: no GoGame twin');
    const steps = [];
    const okItem = async (item, script) => {
      const sel = await invenSelect(page, item);
      ds = await invenStrike(page, `_sgOkBut${sel.slot}`);
      assert.equal(ds.rop6InvenTap || '', `use:${sel.slot}:${script}`, `OK item ${item} fires ${script}`);
      assert.equal(ds.rop6Inven || '', `fired:${script}`, `the ${script} fire leaves the form`);
      steps.push(`ok${item}:${script}`);
      ds = await invenOpen(page, `${script} ends in op251 -> the form re-opens`, { trail });
      assert.ok(crossHas(ds, `inven-use:${sel.slot}:${script}`), `${script} ran (${ds.rop6Cross})`);
    };
    const passItem = async (item, script) => {
      const sel = await invenSelect(page, item);
      // [P6-C18] Anchored, the two PassBut sprites are disjoint (form 14:
      // _sgPassBut0 (8,506,205,65) / _sgPassBut1 (1047,506,205,65) — the
      // authored 34 px stack was a port artefact of the unanchored rects).
      // A finger that hands the report to pass slot 0 (char 1) strikes
      // PassBut0's centre.
      const g = (await oracle(page)).ds;
      const hs = parseHits(g.rop6InvenHits);
      const p0 = hs.find((h) => h.name === '_sgPassBut0');
      const p1 = hs.find((h) => h.name === '_sgPassBut1');
      assert.ok(p0 && p1, `both pass twins published (${g.rop6InvenHits})`);
      assert.ok(p1.x > p0.x, 'PassBut1 sits right of PassBut0');
      await tapDesign(page, p0.x + (p0.w >> 1), p0.y + (p0.h >> 1), 450);
      ds = (await oracle(page)).ds;
      assert.equal(ds.rop6InvenTap || '', `pass:${sel.slot}:${script}`, `PASS item ${item} to pass slot 0 fires ${script}`);
      assert.equal(ds.rop6Inven || '', `fired:${script}`, `the ${script} fire leaves the form`);
      steps.push(`pass${item}:${script}`);
    };
    const mergeItems = async (a, b, script, row) => {
      const sa = await invenSelect(page, a);
      const sb = slotOf((await oracle(page)).ds, b);
      assert.ok(sb, `item ${b} held`);
      ds = await invenStrike(page, `_sgAddBut${sb.slot}`);
      assert.equal(ds.rop6InvenTap || '', `add:${sa.slot}+${sb.slot}:fired:${script}`, `merge ${a}+${b} is result-less and fires ${script}`);
      assert.equal(ds.rop6Inven || '', `fired:${script}`, `the ${script} fire leaves the form`);
      steps.push(`merge${a}+${b}:${script}:row${row}`);
      ds = await invenOpen(page, `${script}'s deduction (row ${row}) grants the next report`, { trail, choices: [row] });
    };
    await okItem(22, 25010);
    await okItem(25, 25013);
    assert.ok(slotOf(ds, 23), `25005 granted item 23 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await mergeItems(22, 23, 25030, 0);
    assert.ok(slotOf(ds, 27), `25300 granted item 27 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await passItem(27, 25025);
    ds = await invenOpen(page, '25025 (char 1 leg) grants 24 + 26 and re-opens', { trail });
    assert.ok(slotOf(ds, 24) && slotOf(ds, 26), `25025 granted items 24 + 26 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await mergeItems(26, 25, 25031, 1);
    assert.ok(slotOf(ds, 28), `25311 granted item 28 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await mergeItems(27, 24, 25032, 0);
    assert.ok(slotOf(ds, 29), `25320 granted item 29 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await mergeItems(29, 28, 25033, 0);
    assert.ok(slotOf(ds, 30), `25330 granted item 30 (${ds.rop6InvenHits} | ${String(ds.rop6Cross || '').slice(-200)})`);
    await passItem(30, 25028);
    ds = (await settle(page, (d) => crossHas(d, 'map-first:26000'), { label: '25028 -> 25004 -> ChangeMap 26', trail, timeoutMs: 300000 })).ds;
    const path25 = String(ds.rop6Cross || '').split('>');
    for (const want of ['inven-pass:0:25028', 'map-first:26000']) assert.ok(path25.includes(want), `${want} on the route (${ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [25, 26], endings: [], features: ['rop6-ht-usepass-map25', 'inven-fired-script:use', 'inven-fired-script:pass', 'inven-merge:rc0'] },
      steps: steps.join(' '), cross: path25.slice(-10).join('>'), blocks: trail.join('>'),
    };
  },
};

const rop6HtTalkLabelOnly = {
  id: 'rop6-ht-talk-label-only-canary',
  title: 'P6-HT: removing the HUD fill and stroke leaves center labels that must fail the Talk border check',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ht', 'hud', 'talk', 'canary'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: rop6HtTalkMap22.timeoutMs,
  run: async (ctx) => {
    let removed = false;
    await ctx.page.route('**/src/app.js', async (route) => {
      const response = await route.fetch();
      let body = await response.text();
      for (const statement of [
        "rop6PpRect(h, 'rgba(127,212,168,0.22)', true);",
        "rop6PpRect(h, '#7fd4a8', false);",
      ]) {
        assert.equal(body.split(statement).length, 2, 'canary removes exactly one HUD paint statement');
        body = body.replace(statement, 'void h; /* label-only paint canary */');
      }
      removed = true;
      await route.fulfill({ response, body });
    });
    await assert.rejects(() => rop6HtTalkMap22.run(ctx), {
      code: 'ERR_ASSERTION',
      message: /the Talk twin is painted \(stroke ink /,
    });
    assert.ok(removed, 'canary removed the actual HUD fill and stroke');
    return { coverage: { maps: [20, 22], endings: [], features: ['rop6-hud-label-only-rejected'] } };
  },
};

export const cases = [rop6HtTalkMap22, rop6HtBackMap169, rop6HtUsePassMap25, rop6HtTalkLabelOnly];
