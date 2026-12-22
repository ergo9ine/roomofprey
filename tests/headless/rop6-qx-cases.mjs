/** RoP6 (회색도시 2) P6-QX production phone cases: EVERY quick-time kind WON and LOST by a finger, by the THEATER
 *  rules (record .analysis/rop6/audit/QX1-qte-fidelity.md).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-qx-cases.mjs node scripts/qa-headless.mjs --filter rop6-qx- --workers 1
 *
 *  Rules honored: node `assert` + the Playwright page API only; every case is PRODUCTION mode (?game=6, NO
 *  ?inspect=1) on the phone profile (390x844, DPR 3, hasTouch) driven by REAL touch input (CDP
 *  Input.dispatchTouchEvent for fingers that stay down, the touchscreen for taps). Staging is harness-only (the
 *  MG1/TQ precedent): a fresh engine save written at block N through the engine's own save writer, then title ->
 *  ScreenRate -> hub -> continue by touch, text drained by touch. A save-staged boot resumes under the band the
 *  play entry armed (2000, TQ1 §5c), so a verdict fires at 2000 + scp: the proof is the SCP (fired - band) the
 *  model chose, WIN or LOSE — the operands of the command, never a harness answer (trap #4).
 *  THE PAGE IS THE ORACLE: every finger is paced by what the page publishes (rop6QteFill / rop6QteSlide /
 *  rop6QteNodes / rop6TqTiming in DESIGN units, rop6QxTouch = the last parser edge the page fed), never by a
 *  clock. Each quick-time keeps the device's TIME LIMIT (rush/release/slide/tab) — the LOSE legs below are real
 *  touches that do not satisfy the rule and then run out of time:
 *    rush 5012 (op135 @5131: 90 frames, rate 288/10)   — WIN: quick taps inside; LOSE: a finger RESTING on the circle
 *                                                         (a rush reads only touch-DOWN edges), then taps outside it.
 *    release 3016 (op136 @3103: 60 frames, rate 288/30) — WIN: a still finger held inside (the pressed point is polled
 *                                                         every guest tick and the clock stands); LOSE: held outside.
 *    slide 5019 (op138 @5134: key "159", 90 frames)      — WIN: the finger traced through the drawn nodes in order;
 *                                                         LOSE: the old straight drag across the middle (no node).
 *    timing 5017 (op137 @5133)                           — WIN: down on the drawn window; LOSE: down off it.
 *    tab 3111 (op141 @3102: ring (640,460) r 75, 30 frames) — WIN: a tap on the ring; LOSE: taps off it, timeout.
 *  Evidence is structured NUMBERS only (dataset records).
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
    const d = canvas ? { ...canvas.dataset } : {};
    return { ds: d, cw: canvas ? canvas.width : null, ch: canvas ? canvas.height : null };
  });
}

async function poll(page, fn, timeoutMs, describe, everyMs = 120) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error('poll-timeout: ' + describe + ' :: ' + last);
    await page.waitForTimeout(everyMs);
  }
}

/** A design-space tap through the real touchscreen (or the mouse, for the desktop case); asserts the canvas is hit. */
async function tapDesign(page, dx, dy, settleMs, input = page.__qxInput || 'touch') {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT5] DP PH-15: map by the CSS size the host maps taps by (rop6ToDesign) — the backing is
    // css x min(dpr, 2), so c.width is 2x the CSS width on a 3x phone (the qx branch predates PH-15).
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'mouse') { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); } else await page.touchscreen.tap(m.x, m.y);
  await page.waitForTimeout(settleMs || 350);
  return m;
}

async function bootFresh(page, base, query) {
  await page.goto(base + '/?game=6' + (query || ''), { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: 'state=' + s.ds.rop6State + ' paint=' + (s.ds.rop6Paint || '-') };
  }, 180000, 'boot settles');
}

async function screenRateCells(page) {
  return page.evaluate(async () => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const srm = await import('/src/packs/rop6/ui/screen-rate.js');
    const res = await fetch('/assets6/containers/gameui.png');
    const bytes = new Uint8Array(await res.arrayBuffer());
    const parsed = ftt.parseFttContainer(bytes, { name: 'gameui.png' });
    const kids = [];
    const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
    walk(parsed.entries);
    const dec = new Map();
    for (const k of kids) dec.set(k.path, ftt.decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
    const mount = srm.mountRoP6ScreenRate(dec.get('/1/30'), dec.get('/0'), {});
    if (mount.refusal) throw new Error('screenrate-mount:' + mount.refusal);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push('pageerror:' + String(err && err.message ? err.message : err).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + String(m.text()).slice(0, 160)); });
  return errs;
}

/** Production staged entry (TQ/MG1): an engine save at block N through the engine's own writer, then title ->
 *  ScreenRate -> hub -> continue, all by real touch. `screenType` is the ScreenRate choice (default 1,
 *  fullview — under [P6-UI-25] it fills the whole surface); the mouse-capture case passes 0 for the 5:3
 *  letterbox, whose gutters are genuinely off-canvas. `explorationTutorialSeen` defaults to false and
 *  marks tutorial switch 1 seen in the staged save when the caller sets it. */
async function enterStagedBlock(page, base, block, screenType = 1, { explorationTutorialSeen = false } = {}) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ({ block: N, explorationTutorialSeen }) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0); // the hub-continue twin gates on save epi >= 0
    // Exploration guide switch 1 takes seen state 2 in the staged save
    if (explorationTutorialSeen) gs.setSwitchTutorial(1, 2);
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, { block, explorationTutorialSeen });
  await bootFresh(page, base, '');
  const r = await oracle(page);
  assert.ok((r.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (rop6Resume=${r.ds.rop6Resume})`);
  await tapDesign(page, 640, 384, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName[`m_pnlTouch_ScreenTypeBtn${screenType}`], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 700);
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'mainmenu', `hub reached (block ${block})`);
  await dismissEntryGuide(page, 'mainmenu');
  await tapDesign(page, 1149, 195, 800); // hub-continue: rop6EnterPlay -> startBlock(N)
  return poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, `play starts (block ${block})`);
}

/** The last verdict fire the loop chased: {fired, band, scp} (fired = band + scp). */
const lastQteFire = (ds) => {
  const all = [...String(ds.rop6Cross || '').matchAll(/verdict:qte:(-?\d+)/g)].map((m) => +m[1]);
  if (!all.length) return null;
  const fired = all[all.length - 1];
  return { fired, band: fired - (fired % 1000), scp: fired % 1000, count: all.length };
};

const qxSlideOf = (raw) => {
  const m = /^i(\d+)\/(\d+):sub(-?\d+):(\w+):t(-?\d+)\.(\d+)\/(\d+):g([^|]*)\|(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  const nodes = m[9] ? m[9].split(';').map((t) => { const [x, y, r, role] = t.split(','); return { x: +x, y: +y, r: +r, role }; }) : [];
  return { struck: +m[1], n: +m[2], sub: +m[3], state: m[4], timer: +m[5], cut: +m[6], budget: +m[7], chain: nodes.filter((p) => p.role !== 'idle'), all: nodes };
};
const qxFillOf = (raw) => {
  const m = /^(rush|release):(\w+):bar(-?\d+):left(-?\d+|-)\/(\d+):c(-?[\d.]+),(-?[\d.]+),(-?[\d.]+|-):held(\d+):frz(\d+)$/.exec(String(raw || ''));
  return m ? { kind: m[1], state: m[2], bar: +m[3], left: m[4] === '-' ? null : +m[4], budget: +m[5], x: +m[6], y: +m[7], r: m[8] === '-' ? null : +m[8], held: +m[9], frozen: +m[10] } : null;
};
const qxNodesOf = (raw) => String(raw || '').split(';').filter(Boolean).map((t) => {
  const m = /^(\d+):(-?\d+),(-?\d+),(\d+),(\w+),(-?\d+|-)$/.exec(t);
  return m ? { tag: +m[1], x: +m[2], y: +m[3], r: +m[4], state: m[5], left: m[6] === '-' ? null : +m[6] } : null;
}).filter(Boolean);

async function cssOf(page, pts) {
  return page.evaluate((dpts) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    void c; // [p6-INT5] DP PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
    return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
  }, pts);
}
const touch = (cdp, type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt.x, y: pt.y, id: 1 }] : [] });

/** Drain the staged scene BY TOUCH until a quick-time of `kind` is live and publishing (text: a tap; choice: row 0;
 *  popup: its dismiss rect). Any other quick-time on the way is a harness error. */
async function drainToPark(page, kind, label, budget = 160) {
  const pubOf = (ds) => (kind === 'rush' || kind === 'release' ? qxFillOf(ds.rop6QteFill)
    : kind === 'slide' ? qxSlideOf(ds.rop6QteSlide)
      : kind === 'tab' ? (qxNodesOf(ds.rop6QteNodes).length ? qxNodesOf(ds.rop6QteNodes) : null)
        : (String(ds.rop6TqTiming || '').indexOf('x0:') === 0 ? ds.rop6TqTiming : null));
  for (let i = 0; i < budget; i += 1) {
    const o = await oracle(page);
    const ds = o.ds;
    if (String(ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    const verdict = String(ds.rop6Verdict || '');
    const pub = verdict === `qte:${kind}:0` ? pubOf(ds) : null;
    // Geometry is still loading during a frozen APPEAR. Preserve the first real radius for the assertions below.
    if (pub && pub.kind === kind && (kind === 'rush' || kind === 'release') && pub.state === 'appear' && pub.r === null) {
      await page.waitForTimeout(80);
      continue;
    }
    if (pub) return o;
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.includes('qte')) {
      if (verdict.indexOf(`qte:${kind}:`) === 0 || !verdict) { await page.waitForTimeout(80); continue; } // the widget publishes next tick / a verdict's chase is one tick away
      throw new Error(`${label}: unplanned quick-time ${verdict} at ${ds.rop6Block}`);
    }
    const pop = ds.rop6Popup || '';
    if (pop && pop !== 'pending') {
      const ph = parseHits(ds.rop6PopupHits || '');
      if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 350);
      else await tapDesign(page, 640, 384, 300);
      continue;
    }
    if (waits.includes('choice')) {
      const rows = parseHits(ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 1, `${label}: choice rows published at ${ds.rop6Block}`);
      await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 400);
      continue;
    }
    if (waits.includes('text') || waits.includes('mono')) { await tapDesign(page, 640, 384, 150); continue; }
    if (waits.includes('talent') || waits.includes('minigame')) throw new Error(`${label}: parked on ${waits.join('+')} at ${ds.rop6Block}`);
    await page.waitForTimeout(150);
  }
  throw new Error(`${label}: no ${kind} quick-time within the drain budget`);
}

/** Wait until the live quick-time resolved (its verdict script fired) and return {o, fire}. */
async function waitVerdict(page, kind, label, timeoutMs = 60000) {
  const o = await poll(page, async () => {
    const v = await oracle(page);
    const live = String(v.ds.rop6Verdict || '').indexOf(`qte:${kind}:`) === 0;
    return !live && lastQteFire(v.ds) ? { ok: true, value: v } : { ok: false, detail: `${v.ds.rop6Verdict} ${v.ds.rop6QteFill || v.ds.rop6QteSlide || v.ds.rop6QteNodes || ''}` };
  }, timeoutMs, `${label}: the ${kind} verdict fires`, 80);
  return { o, fire: lastQteFire(o.ds) };
}

/** Wait for the rush/release element to reach CURRENT (its 18-frame APPEAR reads no touch). */
async function fillCurrent(page, label) {
  return poll(page, async () => {
    const f = qxFillOf((await oracle(page)).ds.rop6QteFill);
    return f && f.state === 'current' ? { ok: true, value: f } : { ok: false, detail: JSON.stringify(f) };
  }, 30000, `${label}: CURRENT`, 40);
}

const caseBase = (id, title, tags, run) => ({
  id, title, layer: 'browser-live', tags: ['mobile', 'touch', 'rop6', 'game6', 'qx', 'qte', ...tags],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS }, timeoutMs: 600000, run,
});

// ---------------------------------------------------------------------------
// RUSH (op135 @5131 via 5012): win 13, lose 14, 90 frames, rate 28.8 a tap
// ---------------------------------------------------------------------------
const rop6QxRushWin = caseBase('rop6-qx-rush-win',
  'P6-QX rush 5012 (@5131, 90 frames): quick taps INSIDE the published circle (640,384 r 144, design) fill 28.8 a tap and WIN (scp 13); taps during the 18-frame APPEAR count for nothing',
  ['rush'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 5012);
    const park = await drainToPark(page, 'rush', 'rush-win');
    const f0 = qxFillOf(park.ds.rop6QteFill);
    assert.deepEqual([f0.x, f0.y, f0.r, f0.budget], [640, 384, 144, 90], `the circle and the time limit (rop6QteFill=${park.ds.rop6QteFill})`);
    const cdp = await page.context().newCDPSession(page);
    const [c] = await cssOf(page, [[f0.x, f0.y]]);
    const trail = [];
    let taps = 0;
    for (let i = 0; i < 400; i += 1) {
      const f = qxFillOf((await oracle(page)).ds.rop6QteFill);
      if (!f || f.state === 'success' || f.state === 'fail') { trail.push(f ? `${f.state}:${f.bar}` : 'gone'); break; }
      if (!trail.length || trail[trail.length - 1] !== `${f.state}:${f.bar}`) trail.push(`${f.state}:${f.bar}`);
      await touch(cdp, 'touchStart', c); await touch(cdp, 'touchEnd', null);
      taps += 1;
      await page.waitForTimeout(90);
    }
    const appearBars = trail.filter((t) => t.indexOf('appear:') === 0).map((t) => +t.split(':')[1]);
    assert.ok(appearBars.every((b) => b === 0), `taps during the APPEAR phase filled nothing (${trail.join(' ')})`);
    assert.equal(trail[trail.length - 1].split(':')[0], 'success', `the element reached SUCCESS (${trail.join(' ')})`);
    const bars = trail.filter((t) => t.indexOf('current:') === 0).map((t) => +t.split(':')[1]);
    assert.ok(bars.length >= 3 && bars.every((b, i) => i === 0 || b > bars[i - 1]), `the bar climbed tap by tap in CURRENT (${bars.join(',')})`);
    const { o, fire } = await waitVerdict(page, 'rush', 'rush-win');
    assert.equal(fire.scp, 13, `WIN fired the op135 win operand 13 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [5], endings: [], features: ['rop6-qx-rush-win'] }, taps, trail, fire };
  });

const rop6QxRushLose = caseBase('rop6-qx-rush-lose',
  'P6-QX rush 5012: a finger RESTING on the circle fills nothing (a rush reads only touch-DOWN edges), taps OUTSIDE it fill nothing, and the 90-frame clock runs out: LOSE (scp 14) — nothing wins by itself',
  ['rush'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 5012);
    const park = await drainToPark(page, 'rush', 'rush-lose');
    const f0 = qxFillOf(park.ds.rop6QteFill);
    const cdp = await page.context().newCDPSession(page);
    const [c, out] = await cssOf(page, [[f0.x, f0.y], [1180, 120]]);
    await fillCurrent(page, 'rush-lose');
    await touch(cdp, 'touchStart', c); // ONE down edge in CURRENT, then the finger rests on the circle
    await page.waitForTimeout(150);
    const rest0 = qxFillOf((await oracle(page)).ds.rop6QteFill);
    await page.waitForTimeout(800);
    const rest = qxFillOf((await oracle(page)).ds.rop6QteFill);
    await touch(cdp, 'touchEnd', null);
    assert.ok(rest0 && rest0.bar <= 28, `the down edge filled one tap at most (bar ${rest0 && rest0.bar})`);
    assert.equal(rest.bar, rest0.bar, `a RESTING finger fills nothing more (bar ${rest0.bar} -> ${rest.bar}; BeenTouchDown is an edge, @0x1f8180)`);
    const restBar = rest.bar;
    let outside = 0;
    for (let i = 0; i < 400; i += 1) {
      const f = qxFillOf((await oracle(page)).ds.rop6QteFill);
      if (!f || f.state !== 'current') break;
      assert.equal(f.bar, restBar, 'taps outside the circle fill nothing');
      await touch(cdp, 'touchStart', out); await touch(cdp, 'touchEnd', null);
      outside += 1;
      await page.waitForTimeout(150);
    }
    const end = qxFillOf((await oracle(page)).ds.rop6QteFill);
    assert.ok(!end || end.state === 'fail', `the clock ran out: FAIL (${JSON.stringify(end)})`);
    const { o, fire } = await waitVerdict(page, 'rush', 'rush-lose');
    assert.equal(fire.scp, 14, `LOSE fired the op135 lose operand 14 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [5], endings: [], features: ['rop6-qx-rush-lose'] }, restBar, outside, fire };
  });

// ---------------------------------------------------------------------------
// RELEASE (op136 @3103 via 3016): win 18, lose 19, 60 frames, rate 9.6 a held frame
// ---------------------------------------------------------------------------
const rop6QxReleaseWin = caseBase('rop6-qx-release-win',
  'P6-QX release 3016 (@3103, 60 frames): a STILL finger held inside the circle fills every guest tick (IsTouchPressed polled per frame — no move events) while the clock stands; SUCCESS comes while the finger is still down: WIN (scp 18)',
  ['release'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 3016);
    const park = await drainToPark(page, 'release', 'release-win');
    const f0 = qxFillOf(park.ds.rop6QteFill);
    assert.deepEqual([f0.x, f0.y, f0.r, f0.budget], [640, 384, 144, 60], `the circle and the time limit (rop6QteFill=${park.ds.rop6QteFill})`);
    const cur = await fillCurrent(page, 'release-win');
    const cdp = await page.context().newCDPSession(page);
    const [c] = await cssOf(page, [[f0.x, f0.y]]);
    await touch(cdp, 'touchStart', c);
    const edge0 = (await oracle(page)).ds.rop6QxTouch || '';
    const samples = [];
    for (let i = 0; i < 200; i += 1) {
      const o = await oracle(page);
      const f = qxFillOf(o.ds.rop6QteFill);
      if (!f) break;
      samples.push({ state: f.state, bar: f.bar, held: f.held, left: f.left, edge: o.ds.rop6QxTouch || '' });
      if (f.state === 'success' || f.state === 'fail') break;
      await page.waitForTimeout(60);
    }
    const last = samples[samples.length - 1];
    assert.equal(last.state, 'success', `SUCCESS while the finger is still down (${JSON.stringify(samples.slice(-3))})`);
    assert.ok(samples.every((s) => s.edge === edge0), 'no touch event reached the page while the finger was held: the fill is the per-tick pressed poll, not a move stream');
    assert.ok(last.held >= 10, `>= 10 held frames filled the bar (${last.held})`);
    const leftHeld = samples[0].left;
    assert.ok(cur.left >= leftHeld, 'the clock counted only before the finger went down');
    assert.ok(samples.filter((s) => s.state === 'current').every((s) => s.left === leftHeld), `the clock stood while the finger held inside (left ${leftHeld} throughout: ${samples.map((s) => s.left).join(',')})`);
    await touch(cdp, 'touchEnd', null);
    const { o, fire } = await waitVerdict(page, 'release', 'release-win');
    assert.equal(fire.scp, 18, `WIN fired the op136 win operand 18 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [3], endings: [], features: ['rop6-qx-release-win'] }, held: last.held, samples: samples.length, fire };
  });

const rop6QxReleaseLose = caseBase('rop6-qx-release-lose',
  'P6-QX release 3016: a finger held OUTSIDE the circle fills nothing and does not stand the clock — the 60 CURRENT frames run out: LOSE (scp 19)',
  ['release'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 3016);
    await drainToPark(page, 'release', 'release-lose');
    await fillCurrent(page, 'release-lose');
    const cdp = await page.context().newCDPSession(page);
    const [out] = await cssOf(page, [[1180, 650]]);
    await touch(cdp, 'touchStart', out);
    const lefts = [];
    for (let i = 0; i < 300; i += 1) {
      const f = qxFillOf((await oracle(page)).ds.rop6QteFill);
      if (!f || f.state !== 'current') break;
      assert.equal(f.bar, 0, 'a finger outside the circle fills nothing');
      lefts.push(f.left);
      await page.waitForTimeout(80);
    }
    await touch(cdp, 'touchEnd', null);
    assert.ok(lefts.length >= 3 && lefts[lefts.length - 1] < lefts[0], `the clock ran while the finger was held outside (${lefts.slice(0, 3).join(',')} .. ${lefts[lefts.length - 1]})`);
    const { o, fire } = await waitVerdict(page, 'release', 'release-lose');
    assert.equal(fire.scp, 19, `LOSE fired the op136 lose operand 19 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [3], endings: [], features: ['rop6-qx-release-lose'] }, lefts: lefts.length, fire };
  });

// ---------------------------------------------------------------------------
// SLIDE (op138 @5134 via 5019): key "159", win 121, lose 122, 90 frames
// ---------------------------------------------------------------------------
const rop6QxSlideWin = caseBase('rop6-qx-slide-win',
  'P6-QX slide 5019 (@5134, key "159"): the page draws the 3x3 checkpoints (r 110 design) — the finger goes down on node 1 (126,176) and drags through node 5 (640,406) to node 9 (1154,636), each struck while the finger is down: WIN (scp 121)',
  ['slide'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 5019);
    const park = await drainToPark(page, 'slide', 'slide-win');
    const s0 = qxSlideOf(park.ds.rop6QteSlide);
    assert.deepEqual(s0.chain.map((p) => [p.x, p.y, p.r]), [[126, 176, 110], [640, 406, 110], [1154, 636, 110]], `the key's checkpoints in order (${park.ds.rop6QteSlide})`);
    assert.equal(s0.all.length, 9, 'all nine checkpoints are drawn');
    // A player watches the device's own demonstration first (the guide runs the path at 60 px a frame, then the timer
    // appears): the finger starts once the slide is CURRENT, inside its 90-frame countdown. (Strikes made during the
    // demonstration count too — pinned in tests/rop6-qte-judges.test.js; the PP walk traces at once.)
    const guideSeen = [];
    await poll(page, async () => {
      const v = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
      if (v && v.sub === 0 && guideSeen.length < 3) guideSeen.push(v.state);
      return v && v.state === 'current' ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, 30000, 'slide-win: CURRENT after the demonstration', 30);
    const cdp = await page.context().newCDPSession(page);
    const css = await cssOf(page, s0.chain.map((p) => [p.x, p.y]));
    await touch(cdp, 'touchStart', css[0]);
    const struckAt = [];
    for (let k = 0; k < css.length;) {
      const s = await poll(page, async () => {
        const v = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
        return v && v.struck > k ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
      }, 8000, `slide-win: node ${k + 1} struck`, 25);
      struckAt.push(`${s.struck}:${s.state}`);
      k = s.struck;
      if (k < css.length) await touch(cdp, 'touchMove', css[k]);
    }
    const down = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
    assert.equal(down.struck, 3, 'every node was struck while the finger was still down (no lift judgement)');
    await touch(cdp, 'touchEnd', null);
    const { o, fire } = await waitVerdict(page, 'slide', 'slide-win', 90000);
    assert.equal(fire.scp, 121, `WIN fired the op138 win operand 121 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    // each strike was observed in CURRENT; the poll that saw the LAST strike may already see SUCCESS (the result check of the
    // very next guest tick, `+0x50 >= N` @0x1ffe8e) — never APPEAR: the finger started after the demonstration
    assert.ok(struckAt.slice(0, -1).every((t) => t.endsWith(':current')) && /:(current|success)$/.test(struckAt[struckAt.length - 1]), `every node struck inside the CURRENT countdown (${struckAt.join(',')})`);
    return { coverage: { maps: [5], endings: [], features: ['rop6-qx-slide-win'] }, guideSeen, struckAt, fire };
  });

const rop6QxSlideLose = caseBase('rop6-qx-slide-lose',
  'P6-QX slide 5019: the round-9 gesture — a straight drag across the middle (440,384)->(840,384) and a lift — strikes no checkpoint of "159"; nothing judges the lift, and the timer runs out: LOSE (scp 122)',
  ['slide'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 5019);
    await drainToPark(page, 'slide', 'slide-lose');
    await poll(page, async () => {
      const v = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
      return v && v.state === 'current' ? { ok: true, value: v } : { ok: false, detail: JSON.stringify(v) };
    }, 30000, 'slide-lose: CURRENT', 40);
    const cdp = await page.context().newCDPSession(page);
    const pts = [];
    for (let x = 440; x <= 840; x += 40) pts.push([x, 384]);
    const css = await cssOf(page, pts);
    await touch(cdp, 'touchStart', css[0]);
    for (let i = 1; i < css.length; i += 1) { await touch(cdp, 'touchMove', css[i]); await page.waitForTimeout(30); }
    await touch(cdp, 'touchEnd', null);
    const after = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
    assert.ok(after && after.struck === 0, `the straight drag struck no node (${JSON.stringify(after)})`);
    assert.equal(after.state, 'current', 'and the lift judged nothing: still CURRENT');
    const { o, fire } = await waitVerdict(page, 'slide', 'slide-lose', 90000);
    assert.equal(fire.scp, 122, `LOSE fired the op138 lose operand 122 (${o.ds.rop6Cross})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [5], endings: [], features: ['rop6-qx-slide-lose'] }, fire };
  });

// ---------------------------------------------------------------------------
// TIMING (op137 @5133 via 5017): win 19, lose 120 — judged at the touch-down (P6-TQ), design units now
// ---------------------------------------------------------------------------
const timingOf = (raw) => {
  const m = /^x0:(-?\d+):bar:(-?\d+):win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):/.exec(String(raw || ''));
  return m ? { winX: +m[3], winW: +m[4], mk: +m[5], dir: +m[6], step: +m[7], inw: m[8] === '1' } : null;
};
async function timingFinger(page, want) {
  // Wait (in-page, per animation frame) for the drawn marker to sit where the finger wants it, then go down at once.
  const seen = await page.evaluate((w) => new Promise((resolve) => {
    const c = document.getElementById('game');
    const t0 = performance.now();
    const step = () => {
      const m = /:win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):/.exec(String(c.dataset.rop6TqTiming || ''));
      if (m) {
        const winX = +m[1], winW = +m[2], mk = +m[3], dir = +m[4], st = +m[5];
        const inside = mk >= winX && mk <= winX + winW;
        const ok = w === 'win' ? inside && (dir > 0 ? mk + 3 * st <= winX + winW : mk - 3 * st >= winX)
          : !inside && ((dir > 0 && mk > winX + winW) || (dir < 0 && mk < winX)) && Math.min(Math.abs(mk - winX), Math.abs(mk - winX - winW)) >= 2 * st;
        if (ok) { resolve(c.dataset.rop6TqTiming); return; }
      }
      if (performance.now() - t0 > 20000) { resolve(null); return; }
      requestAnimationFrame(step);
    };
    step();
  }), want);
  return seen;
}
const timingCase = (want) => caseBase(`rop6-qx-timing-${want}`,
  want === 'win' ? 'P6-QX timing 5017 (@5133, design frame: window 300..700 of 1000, step 30): the finger goes DOWN while the drawn marker is inside the drawn window: WIN (scp 19)'
    : 'P6-QX timing 5017: the finger goes DOWN while the drawn marker is off the window and moving away: LOSE (scp 120)',
  ['timing'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const tries = [];
    let fire = null;
    for (let attempt = 1; attempt <= 3 && !fire; attempt += 1) {
      await enterStagedBlock(page, baseUrl, 5017);
      const park = await drainToPark(page, 'timing', `timing-${want}`);
      const t0 = timingOf(park.ds.rop6TqTiming);
      assert.deepEqual([t0.winX, t0.winW, t0.step], [440, 400, 30], `the design-frame window (${park.ds.rop6TqTiming})`);
      const seen = await timingFinger(page, want);
      assert.ok(seen, `timing-${want}: the marker reached the wanted moment`);
      const [c] = await cssOf(page, [[640, 600]]);
      await page.touchscreen.tap(c.x, c.y);
      const press = String((await oracle(page)).ds.rop6TqPress || '');
      const v = await waitVerdict(page, 'timing', `timing-${want}`);
      tries.push({ attempt, seen, press, fire: v.fire });
      if (v.fire.scp === (want === 'win' ? 19 : 120)) fire = v.fire;
    }
    assert.ok(fire, `timing-${want} judged as wanted within 3 stagings (${JSON.stringify(tries)})`);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [5], endings: [], features: [`rop6-qx-timing-${want}`] }, tries, fire };
  });

// ---------------------------------------------------------------------------
// TAB (op141 @3102 via 3111): ring (640,460) r 75, 30 frames, win 16, lose 17 (P6-QT rule)
// ---------------------------------------------------------------------------
const tabCase = (want) => caseBase(`rop6-qx-tab-${want}`,
  want === 'win' ? 'P6-QX tab 3111 -> 3102: a tap on the CURRENT ring (640,460) r 75: WIN (scp 16)'
    : 'P6-QX tab 3111 -> 3102: taps off the ring cost nothing and the 30-frame window times out: LOSE (scp 17)',
  ['tab'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 3111);
    await drainToPark(page, 'tab', `tab-${want}`);
    const ring = await poll(page, async () => {
      const n = qxNodesOf((await oracle(page)).ds.rop6QteNodes)[0];
      return n && n.state === 'current' ? { ok: true, value: n } : { ok: false, detail: JSON.stringify(n) };
    }, 30000, `tab-${want}: the ring is CURRENT`, 30);
    assert.deepEqual([ring.x, ring.y, ring.r], [640, 460, 75]);
    if (want === 'win') {
      const [c] = await cssOf(page, [[ring.x, ring.y]]);
      await page.touchscreen.tap(c.x, c.y);
    } else {
      const [off] = await cssOf(page, [[1100, 150]]);
      for (let i = 0; i < 3; i += 1) { await page.touchscreen.tap(off.x, off.y); await page.waitForTimeout(100); }
    }
    const { o, fire } = await waitVerdict(page, 'tab', `tab-${want}`);
    assert.equal(fire.scp, want === 'win' ? 16 : 17, `${want.toUpperCase()} fired the op141 ${want} operand (${o.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [3], endings: [], features: [`rop6-qx-tab-${want}`] }, fire };
  });

// ---------------------------------------------------------------------------
// TQ's optional items (QX f): a finger down BEFORE the timing widget arms is never judged (not at its lift either), and a
// mouse released OFF the canvas still ends the claim (the pointer is captured at the down)
// ---------------------------------------------------------------------------
const rop6QxTimingDownBeforeArm = caseBase('rop6-qx-timing-down-before-arm',
  'P6-QX timing 5017: a finger put down BEFORE the last text tap, and held while a second finger taps the text and through the timing arming, is never judged — neither while it rests nor at its lift (the device sees only the down edge, which came before the element existed); a fresh tap on the window then WINS (scp 19)',
  ['timing'], async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 5017);
    const cdp = await page.context().newCDPSession(page);
    const [mid, rest] = await cssOf(page, [[640, 384], [300, 600]]);
    let armedDown = null;
    let fingerHeld = false;
    for (let i = 0; i < 60 && !armedDown; i += 1) {
      const o = await oracle(page);
      if (fingerHeld && o.ds.rop6Verdict === 'qte:timing:0') { armedDown = o; break; }
      if (String(o.ds.rop6Verdict || '').indexOf('qte:timing:') === 0) throw new Error('the timing armed before the trick (no finger was down)');
      const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
      if (!waits.includes('text')) { await page.waitForTimeout(150); continue; }
      // [p6-INT5] finger A goes down at rest FIRST and stays down; finger B taps the text (down + up) while A
      // rests. A's down predates the advance (and the park it may trigger) by CDP send order — no tick race:
      // a tick between the fingers only consumes an edge no model can read yet, and the birth tick never
      // judges a pre-birth edge (unit: play [p6-INT5]). touchEnd lists the points ENDING (probed), so B's
      // lift carries B only and A stays down; B is non-primary, ignored by the QX tracker, but its lift
      // still runs the unfiltered tap leg (advanceText).
      // Keep A held across reveal-only taps. Releasing it here can advance the last page.
      if (!fingerHeld) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rest.x, y: rest.y, id: 1 }] });
        fingerHeld = true;
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rest.x, y: rest.y, id: 1 }, { x: mid.x, y: mid.y, id: 2 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: mid.x, y: mid.y, id: 2 }] });
      const t0 = Date.now();
      for (; Date.now() - t0 < 3000;) {
        const v = await oracle(page);
        if (String(v.ds.rop6Verdict || '') === 'qte:timing:0') { armedDown = v; break; }
        if (String(v.ds.rop6Waits || '').indexOf('text') >= 0 && Date.now() - t0 > 600) break; // another text page: tap with B again
        await page.waitForTimeout(40);
      }
    }
    assert.ok(armedDown, 'the timing widget armed while the first finger was down');
    assert.equal(armedDown.ds.rop6TqPress || '', '', 'the down before the arming claimed nothing (no timing press)');
    await page.waitForTimeout(500); // the finger rests on the screen for ~15 guest ticks
    const resting = await oracle(page);
    assert.equal(resting.ds.rop6Verdict, 'qte:timing:0', 'a resting finger judges nothing');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: rest.x, y: rest.y, id: 1 }, { x: mid.x, y: mid.y, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: mid.x, y: mid.y, id: 2 }] });
    const secondary = await oracle(page);
    assert.equal(secondary.ds.rop6TqPress || '', '', 'a second finger cannot claim timing while the first is held');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    const lifted = await oracle(page);
    assert.equal(lifted.ds.rop6Verdict, 'qte:timing:0', 'its LIFT judges nothing either (no THEATER quick-time reads BeenTouchUp)');
    assert.equal(lifted.ds.rop6TqPress || '', '', 'still no timing press');
    assert.match(String(lifted.ds.rop6QxTouch || ''), /:release:/, 'the lift reached the page (the pressed point is clear)');
    const seen = await timingFinger(page, 'win');
    assert.ok(seen, 'the marker reached the window');
    const [c] = await cssOf(page, [[640, 600]]);
    await page.touchscreen.tap(c.x, c.y);
    const { o, fire } = await waitVerdict(page, 'timing', 'timing-down-before-arm');
    assert.equal(fire.scp, 19, `the fresh tap on the window WON (${o.ds.rop6Cross}; press ${o.ds.rop6TqPress})`);
    await cdp.detach().catch(() => {});
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [5], endings: [], features: ['rop6-qx-timing-down-before-arm'] }, fire };
  });

const rop6QxTimingMouseCapture = {
  ...caseBase('rop6-qx-timing-mouse-capture',
    'P6-QX timing 5017 on DESKTOP (mouse): the button goes down on the canvas (the timing is judged at that down and the gesture claimed), the mouse leaves the canvas and is released OFF it — the captured pointer still delivers its pointerup to the canvas, so the claim ends there and the next click on the following text advances it (a stale claim used to swallow it)',
    ['timing', 'desktop'], async (ctx) => {
      const { page, baseUrl } = ctx;
      page.__qxInput = 'mouse';
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      // [P6-UI-25] ScreenRate type 1 (fullview) fills all 1280x800 here, leaving no off-canvas gutter;
      // type 0 letterboxes the canvas to 1280x768 (y=16..784), so a release in the top gutter is
      // genuinely off the canvas and only the captured pointer can deliver it.
      // Seed switch 1 as seen so the 2019 guide cannot consume the sentinel click
      await enterStagedBlock(page, baseUrl, 5017, 0, { explorationTutorialSeen: true });
      await drainToPark(page, 'timing', 'timing-mouse');
      const geo = await page.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: window.innerWidth, vh: window.innerHeight }; });
      const [c] = await cssOf(page, [[640, 600]]);
      // the release point off the canvas: the top letterbox gutter when there is one (type 0 above),
      // else any other off-canvas side (below, right, left)
      const offPt = geo.y > 3 ? [c.x, Math.max(1, geo.y - 2)] : geo.y + geo.h < geo.vh - 3 ? [c.x, geo.y + geo.h + 2] : geo.x + geo.w < geo.vw - 3 ? [geo.x + geo.w + 2, c.y]
        : geo.x > 3 ? [geo.x - 2, c.y] : [c.x, Math.max(1, geo.y - 2)];
      const off = await page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? (el.id || el.tagName) : 'null'; }, offPt);
      assert.notEqual(off, 'game', `the release point is OFF the canvas (${JSON.stringify({ geo, offPt, off })})`);
      await page.mouse.move(c.x, c.y);
      await page.mouse.down(); // TQ judges the timing at this down and claims the pointer
      await page.mouse.move(offPt[0], offPt[1], { steps: 4 }); // off the canvas, button still down
      await page.mouse.up();
      await page.waitForTimeout(200);
      const up = await oracle(page);
      assert.equal(up.ds.rop6Fire, 'tap:qte:timing:down', 'the off-canvas release reached the canvas (pointer capture) and ended the claim');
      const v = await waitVerdict(page, 'timing', 'timing-mouse');
      await page.waitForTimeout(400);
      // The NEXT click must run the page's normal tap leg, not the claimed-lift leg of a stale gesture (which would answer
      // `tap:qte:timing:down` again and return). A harness sentinel in the dataset shows which leg the click ran.
      const beforeSentinel = await oracle(page);
      assert.ok(!beforeSentinel.ds.rop6EntryGuide,
        `no active entry guide before the sentinel click (rop6EntryGuide=${beforeSentinel.ds.rop6EntryGuide || '-'})`);
      await page.evaluate(() => { document.getElementById('game').dataset.rop6Fire = 'qx-sentinel'; });
      await tapDesign(page, 640, 384, 400, 'mouse');
      const after = await oracle(page);
      assert.notEqual(after.ds.rop6Fire, 'qx-sentinel', 'the click reached the pointerup handler');
      assert.notEqual(after.ds.rop6Fire, 'tap:qte:timing:down', `the click was not swallowed by a stale claim (rop6Fire=${after.ds.rop6Fire})`);
      assert.deepEqual(errs, [], 'no page errors');
      return { coverage: { maps: [5], endings: [], features: ['rop6-qx-timing-mouse-capture'] }, fire: v.fire };
    }),
  tags: ['desktop', 'rop6', 'game6', 'qx', 'qte', 'timing', 'mouse'],
  contextOptions: { viewport: { width: 1280, height: 800 } },
};

export const cases = [
  rop6QxRushWin,
  rop6QxRushLose,
  rop6QxReleaseWin,
  rop6QxReleaseLose,
  rop6QxSlideWin,
  rop6QxSlideLose,
  timingCase('win'),
  timingCase('lose'),
  tabCase('win'),
  tabCase('lose'),
  rop6QxTimingDownBeforeArm,
  rop6QxTimingMouseCapture,
];
