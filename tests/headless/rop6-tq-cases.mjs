/** RoP6 (회색도시 2) P6-TQ production phone cases: the TIMING quick-time
 *  (op137 Play_Timing) WON and LOST by a finger.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-tq-cases.mjs node scripts/qa-headless.mjs --filter rop6-tq- --workers 1
 *
 *  Rules honored: node `assert` + the Playwright page API only; every case is
 *  production mode (?game=6, NO ?inspect=1) driven by REAL touchscreen input
 *  (hasTouch profile; CDP Input.dispatchTouchEvent for held fingers). Staging
 *  is harness-only (MG1/PP precedent): a fresh engine save written at block N
 *  through the engine's own save writer, then title -> ScreenRate -> hub ->
 *  continue by touch, text/choice drained by touch.
 *  THE WINDOW IS THE ORACLE, NEVER A CLOCK: the page publishes the live widget
 *  (canvas dataset rop6TqTiming: window x/w, marker x/dir/step, flag — the
 *  plan the widget is painted from) and a finger lands when the drawn marker
 *  is inside (WIN) or far outside (LOSE) the drawn window — waits are on
 *  oracle state and guest ticks, not milliseconds, so the cases hold at any
 *  host tick rate. The verdict is the MODEL's (createRoP6QteModel), judged at
 *  the finger going DOWN (BeenTouchDown @0x27b844 — TQ1 record); the harness
 *  never resolves anything (trap #4).
 *  Staging notes: a save-staged boot resumes with the band the play entry
 *  armed (the map-1 record's 2000, not map 5's 5000 — the position record
 *  carries no band), so 5017's verdict fires land at 2000 + scp (2019/2120;
 *  the proof is the scp = fired - band, MG1's documented shape); 8481
 *  re-arms its own band (op74 SetScriptOffset(8000) at [1]), so the map-8
 *  pair advances to the real 8016/8019 blocks. On the phone canvas
 *  (390x234) the model ran at UI scale 32 (roP6QteScaleFromSurface), so a
 *  design step read 1000/bound-normalised (8103: 7 of 320 -> 22 of 1000).
 *  [p6-QX] Since QX every quick-time runs in the 1280x768 design frame (the
 *  page's qteGeomFor, scale 100, zoom 1.0 — QX1 §4): the model's numbers ARE
 *  the drawn design numbers (8103: step 20 of 1000), and the THEATER slide is a
 *  checkpoint chain the drain traces through the published nodes.
 *  Evidence is structured NUMBERS only (dataset records + sampled pixels).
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

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error('poll-timeout: ' + describe + ' :: ' + last);
    await page.waitForTimeout(150);
  }
}

/** A design-space tap through the real gesture path; asserts canvas hit. */
async function tapDesign(page, dx, dy, settleMs) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT2] DP PH-15: map by the CSS size the host maps taps by (rop6ToDesign) — the
    // backing is css x min(dpr, 2), so c.width is no longer the CSS width on a 3x phone.
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.touchscreen.tap(m.x, m.y);
  await page.waitForTimeout(settleMs || 350);
  return m;
}

async function cssOf(page, pts) {
  return page.evaluate((dpts) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    void c; // [p6-INT2] DP PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
    return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
  }, pts);
}

/** A polyline drag through CDP touch events (the slide QTE's drag + lift). */
async function cdpDragPath(page, cdp, pts, settleMs, subdiv) {
  const pathPts = [];
  const n = subdiv || 0;
  for (let i = 1; i < pts.length; i += 1) {
    pathPts.push(pts[i - 1]);
    for (let k = 1; k <= n; k += 1) {
      const f = k / (n + 1);
      pathPts.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
    }
  }
  pathPts.push(pts[pts.length - 1]);
  const css = await cssOf(page, pathPts);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
  for (let i = 1; i < css.length; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[i].x, y: css[i].y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(settleMs ?? 400);
}

// ---------------------------------------------------------------------------
// [p6-QX] THE SLIDE HAND (THEATER rules, .analysis/rop6/audit/QX1-qte-fidelity.md). The page feeds every
// touch AS IT HAPPENS (one parser edge per event, read by the next 30 fps guest tick), so each hand below is the
// gesture a phone player makes, paced by what the page publishes — never by a replay at the lift:
// - qxSlideTrace: the slide is a checkpoint chain struck in key order (one node a frame, r = 110 design px); the
//   finger goes down on the first published node and drags to the next one only once the page shows the previous
//   one struck — a player following the drawn dots (rop6QteSlide, design units).
// ---------------------------------------------------------------------------
const QX_SLOW = 2; // the 30-fps guest knob (P6-TK's TK_SLOW): waits that cover guest frames double in wall time
const qxSlideOf = (raw) => {
  const m = /^i(\d+)\/(\d+):sub(-?\d+):(\w+):t(-?\d+)\.(\d+)\/(\d+):g([^|]*)\|(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  const nodes = m[9] ? m[9].split(';').map((t) => { const [x, y, r, role] = t.split(','); return { x: +x, y: +y, r: +r, role }; }) : [];
  return { struck: +m[1], n: +m[2], sub: +m[3], state: m[4], timer: +m[5], cut: +m[6], budget: +m[7], chain: nodes.filter((p) => p.role !== 'idle') };
};
async function qxCss(page, pts) {
  return page.evaluate((dpts) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    void c; // [p6-INT5] DP PH-15: map by the CSS rect (the backing is css x min(dpr, 2); the qx branch predates PH-15)
    return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
  }, pts);
}
async function qxSlideTrace(page) {
  const cdp = await page.context().newCDPSession(page);
  const t0 = Date.now();
  let s = null;
  for (; Date.now() - t0 < 15000 * QX_SLOW;) {
    s = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
    if (s && s.chain.length) break;
    await page.waitForTimeout(60);
  }
  assert.ok(s && s.chain.length, `the slide publishes its checkpoint chain (${s ? JSON.stringify(s) : 'none'})`);
  const css = await qxCss(page, s.chain.map((p) => [p.x, p.y]));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
  let struck = 0;
  for (let k = 0; k < css.length;) {
    const t1 = Date.now();
    let now = null;
    for (; Date.now() - t1 < 4000 * QX_SLOW;) {
      now = qxSlideOf((await oracle(page)).ds.rop6QteSlide);
      if (!now || now.struck > k) break;
      await page.waitForTimeout(25);
    }
    if (!now) break; // the element is gone (its verdict fired)
    if (now.struck <= k) break; // the node did not take the finger: give up, the timer will judge
    struck = now.struck;
    k = now.struck;
    if (k < css.length) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[k].x, y: css[k].y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  return { chain: s.chain.length, struck, ms: Date.now() - t0 };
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

/** Production staged entry (MG1's enterStagedBlock): a fresh engine save at
 *  block N through the engine's own writer, then title -> ScreenRate -> hub
 *  -> continue, all by real touch. Returns when play runs block N. */
async function enterStagedBlock(page, base, block) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (N) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0); // the hub-continue twin gates on save epi >= 0 (mainmenu.js:302)
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, block);
  await bootFresh(page, base, '');
  const r = await oracle(page);
  assert.ok((r.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (rop6Resume=${r.ds.rop6Resume})`);
  await tapDesign(page, 640, 384, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 700);
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'mainmenu', `hub reached (block ${block})`);
  await dismissEntryGuide(page, 'mainmenu');
  await tapDesign(page, 1149, 195, 800); // [p6-VPF] F1 hub-continue ANCHORED: rop6EnterPlay -> startBlock(N)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, `play starts (block ${block})`);
  // A block with no tap wait at its head (8481: op74 + effects, then the show-field
  // cross to 8482) may already have moved on when the poll first sees play: the
  // entry is proven by the saved resume above plus a block in the same band.
  const at = Number(s.ds.rop6Block);
  assert.ok(at === block || Math.floor(at / 1000) === Math.floor(block / 1000), `play runs staged block ${block} (now ${s.ds.rop6Block}, cross ${s.ds.rop6Cross || '-'})`);
  return s;
}

/** rop6TqTiming = `x0:..:bar:..:win:X,W:mk:M:dir:D:step:S:inw:F:art:A:stand:N:draws:K:frm:T` */
const parseTiming = (raw) => {
  const m = /^x0:(-?\d+):bar:(-?\d+):win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):art:(\d+):stand:(\d+):draws:(\d+):frm:(\d+)$/.exec(String(raw || ''));
  return m ? {
    x0: +m[1], barY: +m[2], winX: +m[3], winW: +m[4], mk: +m[5], dir: +m[6], step: +m[7],
    inw: m[8] === '1', art: +m[9], stand: +m[10], draws: +m[11], frm: +m[12],
  } : null;
};
/** The last verdict fire the loop chased: {fired, band, scp} (fired = band + scp, bands are k*1000). */
const lastQteFire = (ds) => {
  const all = [...String(ds.rop6Cross || '').matchAll(/verdict:qte:(-?\d+)/g)].map((m) => +m[1]);
  if (!all.length) return null;
  const fired = all[all.length - 1];
  return { fired, band: fired - (fired % 1000), scp: fired % 1000, count: all.length };
};
const liveTiming = (ds) => String(ds.rop6Verdict || '') === 'qte:timing:0' && !!parseTiming(ds.rop6TqTiming);

/** Drain the scene BY TOUCH until a timing quick-time is live (text: tap;
 *  choice: row 0; popup: its dismiss rect; slide QTE: PP's horizontal drag
 *  + lift; tab QTE: a press on the CURRENT ring QT publishes). Throws on
 *  anything unplanned. */
async function drainToTiming(page, cdp, label, budget) {
  const log = [];
  let empty = 0;
  for (let i = 0; i < (budget || 120); i += 1) {
    const o = await oracle(page);
    const ds = o.ds;
    if (String(ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    if (liveTiming(ds)) return { o, log };
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    const pop = ds.rop6Popup || '';
    if (pop && pop !== 'pending') {
      const ph = parseHits(ds.rop6PopupHits || '');
      if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 350);
      else await tapDesign(page, 640, 384, 300);
      log.push(`popup@${ds.rop6Block}`);
      empty = 0;
      continue;
    }
    if (waits.includes('qte')) {
      const kind = String(ds.rop6Verdict || '').split(':')[1] || '';
      // [p6-QX] a quick-time verdict resolves INSIDE a guest tick and the park releases on the next tick's chase: for that one
      // tick the page shows waits `qte` with no live verdict — settle, never call it an unplanned quick-time
      if (!kind) { await page.waitForTimeout(80); continue; }
      if (kind === 'timing') { await page.waitForTimeout(100); continue; } // the widget plan lands next frame
      if (kind === 'slide') {
        // [p6-QX] the THEATER slide is a checkpoint chain (QX1 §3): trace the published nodes in order, then wait out
        // its result animation (~80 guest frames) so the next tap meets the scene, not the dimmed widget.
        // [p6-INT5] QX's strict slide replaces the blind drag (the INT5 seam rule: follow the nodes).
        await qxSlideTrace(page);
        await poll(page, async () => {
          const v = await oracle(page);
          return String(v.ds.rop6Verdict || '').indexOf('qte:slide') !== 0 ? { ok: true, value: v } : { ok: false, detail: `${v.ds.rop6Verdict} ${v.ds.rop6QteSlide || ''}` };
        }, 30000 * QX_SLOW, `${label}: the slide resolves`);
      }
      else if (kind === 'tab') {
        // [p6-INT3] QT x TQ: QT's device tab (QT1-tabrush.md §3, render/rop6/qte.js createTabElement) is won
        // only by a touch-DOWN inside the CURRENT ring (radius 75, movs r2,#0x4b @0x1f8148) centred at its %
        // operands; this scene's op141 ring is x30% y60% = (384,460) (block 8101 row, rop6-qte-judges), 256
        // design px from the blind centre tap this drain made before QT (the pre-QT port took any press).
        // The finger waits out APPEAR (touches ignored) and presses the PUBLISHED centre (rop6QteNodes, design
        // units), as QT's own lane does; a ring already resolved (success / fail motion) waits for its verdict.
        // [p6-INT5] kept over QX's inline parse: same published source and target, plus the in-page APPEAR wait.
        const ring = await tabRingTarget(page);
        if (!ring) { await page.waitForTimeout(100); continue; }
        await tapDesign(page, ring.x, ring.y, 350);
      } else throw new Error(`${label}: unplanned ${kind} quick-time at ${ds.rop6Block}`);
      log.push(`${kind}@${ds.rop6Block}`);
      empty = 0;
      continue;
    }
    if (waits.includes('choice')) {
      const rows = parseHits(ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 1, `${label}: choice rows published at ${ds.rop6Block}`);
      await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 400);
      log.push(`choice@${ds.rop6Block}`);
      empty = 0;
      continue;
    }
    if (waits.includes('mono')) {
      // Timed narration advances on its own now and a tap would only reveal text or spend one tick.
      // Consecutive automatic narrations chain with no non-mono frame published between them, so the run is one wait here.
      await page.waitForFunction(() => { const c = document.getElementById('game'); return !!c && !String(c.dataset.rop6Waits || '').split(',').includes('mono'); }, null, { timeout: 30000 });
      log.push(`mono@${ds.rop6Block}`);
      empty = 0;
      continue;
    }
    if (waits.includes('text')) { await tapDesign(page, 640, 384, 150); empty = 0; continue; }
    if (waits.includes('talent') || waits.includes('minigame')) throw new Error(`${label}: parked on ${waits.join('+')} at ${ds.rop6Block} before a timing QTE`);
    empty += 1;
    if (empty > 40) throw new Error(`${label}: drain stalled at ${ds.rop6Block} (waits=${waits.join(',') || '-'}, state=${ds.rop6State}, play=${ds.rop6Play})`);
    await page.waitForTimeout(250);
  }
  throw new Error(`${label}: drain budget spent without a timing quick-time`);
}

/** [p6-INT3] QT x TQ: the tab ring the finger presses — the first CURRENT ring of QT's published list
 *  (`rop6QteNodes` = `tag:x,y,radius,state,left;…`, DESIGN units), read in-page per animation frame while a
 *  ring is still APPEARING; null once no ring is appearing or current (resolved: its verdict lands next). */
async function tabRingTarget(page, timeoutMs = 30000) {
  const h = await page.waitForFunction(() => {
    const c = document.getElementById('game');
    const nodes = String((c && c.dataset.rop6QteNodes) || '');
    const cur = /(?:^|;)\d+:(-?\d+),(-?\d+),(\d+),current,/.exec(nodes);
    if (cur) return { x: +cur[1], y: +cur[2], r: +cur[3] };
    return /(?:^|;)\d+:-?\d+,-?\d+,\d+,appear,/.test(nodes) ? null : { none: nodes || '-' };
  }, null, { polling: 'raf', timeout: timeoutMs });
  const v = await h.jsonValue();
  return v && v.none === undefined ? v : null;
}

/** Wait (in-page, per animation frame) until the DRAWN marker sits where the
 *  finger wants it, and return that plan: 'win' = inside the drawn window at
 *  most 2 steps past its entry edge on this pass (the longest remaining run);
 *  'lose' = outside and moving AWAY from the window by >= 2 steps (the
 *  longest time before it can come back). Rate-agnostic: frames, not ms. */
async function waitForFingerMoment(page, want, timeoutMs) {
  return page.waitForFunction((w) => {
    const c = document.getElementById('game');
    const m = /^x0:(-?\d+):bar:(-?\d+):win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):art:(\d+):stand:(\d+):draws:(\d+):frm:(\d+)$/.exec(String(c && c.dataset.rop6TqTiming || ''));
    if (!m || String(c.dataset.rop6Verdict || '') !== 'qte:timing:0') return null;
    if (+m[12] < 10) return null; // PG6-30: 9-cut appear phase (frames 1..9) ignores input before phase 1
    const winX = +m[3]; const winW = +m[4]; const mk = +m[5]; const dir = +m[6]; const step = +m[7]; const inw = m[8] === '1';
    let ok = false;
    if (w === 'win') ok = inw && (dir === 1 ? mk <= winX + 2 * step : mk >= winX + winW - 2 * step);
    else ok = !inw && (dir === -1 ? mk <= winX - 2 * step : mk >= winX + winW + 2 * step);
    return ok ? { raw: c.dataset.rop6TqTiming, play: c.dataset.rop6Play } : null;
  }, want, { polling: 'raf', timeout: timeoutMs });
}

/** One REAL finger on the timing QTE: touch-DOWN at the chosen moment, an
 *  optional hold of N guest ticks (the play frame counter), then the lift.
 *  Returns the harness's view at the down, the page's judged record
 *  (rop6TqPress: the model state the press met + its verdict), and the lift
 *  leg (rop6Fire). */
async function fingerOnTiming(page, cdp, want, holdTicks) {
  const [pt] = await cssOf(page, [[640, 560]]); // position-free judge (@0x1fbca4 passes NULL,NULL): any canvas point
  const moment = await waitForFingerMoment(page, want, 120000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y, id: 1 }] });
  const seen = await moment.jsonValue();
  const atDown = await poll(page, async () => {
    const o = await oracle(page);
    return o.ds.rop6TqPress ? { ok: true, value: o } : { ok: false, detail: 'no press record' };
  }, 15000, 'the down judged the timing QTE');
  const pressTick = (parsePress(atDown.ds.rop6TqPress) || { tick: -1 }).tick;
  assert.ok(pressTick >= 0, `the press record carries the loop tick (${atDown.ds.rop6TqPress})`);
  let heldTo = null;
  if (holdTicks > 0) {
    // Guest ticks (rop6TqTick = the loop frame, published in every play status), not ms.
    heldTo = await poll(page, async () => {
      const o = await oracle(page);
      const tk = Number(o.ds.rop6TqTick);
      return tk >= pressTick + holdTicks ? { ok: true, value: tk } : { ok: false, detail: `tick ${tk} < ${pressTick + holdTicks}` };
    }, 180000, `hold ${holdTicks} ticks`);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
  const after = await oracle(page);
  return { seen: parseTiming(seen.raw), seenPlay: seen.play, press: atDown.ds.rop6TqPress, pressTick, heldTo, liftFire: after.ds.rop6Fire || '', after };
}

/** The press record: `${n}:tk${tick}:ph${phase}:pos${pos}:inw${0|1}:frm${frames}:${verdicts JSON}`. */
const parsePress = (raw) => {
  const m = /^(\d+):tk(\d+):ph(\d+):pos(-?\d+):inw([01]):frm(\d+):(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  let verdicts = null;
  try { verdicts = JSON.parse(m[7]); } catch { verdicts = m[7]; }
  return { n: +m[1], tick: +m[2], phase: +m[3], pos: +m[4], inw: m[5] === '1', frames: +m[6], verdicts };
};

/** Numeric paint proof (no image viewing): in ONE page task read the plan the
 *  frame painted and sample the canvas — the drawn window row is brighter
 *  than the drawn track outside it (the 0xFFD9E7ED rect under the 80% grey
 *  track, set-225 image 2), and the marker disc (image 3, orange-brown) sits
 *  at the planned marker x. Returns numbers only. */
async function sampleWidget(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const raw = String(c.dataset.rop6TqTiming || '');
    const m = /^x0:(-?\d+):bar:(-?\d+):win:(-?\d+),(\d+):mk:(-?\d+):dir:(-?1):step:(\d+):inw:([01]):art:(\d+):stand:(\d+)/.exec(raw);
    if (!m) return { raw };
    const ctx = c.getContext('2d');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const x0 = +m[1]; const barY = +m[2]; const winX = +m[3]; const winW = +m[4]; const mk = +m[5];
    const px = (dx, dy) => {
      const d = ctx.getImageData(Math.max(0, Math.min(c.width - 1, Math.round(dx * sx))), Math.max(0, Math.min(c.height - 1, Math.round(dy * sy))), 1, 1).data;
      return [d[0], d[1], d[2]];
    };
    const lum = (p) => (p[0] * 299 + p[1] * 587 + p[2] * 114) / 1000;
    // sample points on the bar row, kept >= 40 design px from the marker
    const inside = [];
    const outside = [];
    for (let x = winX + 8; x <= winX + winW - 8; x += 16) if (Math.abs(x - mk) > 40) inside.push(lum(px(x, barY)));
    for (let x = x0 + 12; x <= x0 + 1000 - 12; x += 16) if ((x < winX - 12 || x > winX + winW + 12) && Math.abs(x - mk) > 40) outside.push(lum(px(x, barY)));
    const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
    const mkPx = px(mk, barY);
    return {
      raw, art: +m[9], stand: +m[10], cw: c.width, ch: c.height,
      windowLum: avg(inside), trackLum: avg(outside), nIn: inside.length, nOut: outside.length,
      marker: mkPx,
    };
  });
}

const rop6TqTiming5017 = {
  id: 'rop6-tq-5017-timing',
  title: 'P6-TQ 5017 timing (op137 @5133, window 300..700 of 1000, step 30): the drawn widget, a finger landing on the drawn window WINS (scp 19), a mistimed finger LOSES (scp 120) — both judged at the touch-down',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tq', 'qte', 'timing'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const cdp = await page.context().newCDPSession(page);
    // ---- WIN: a finger on the drawn window (re-staged at most twice when the
    // page's own record shows the down met the marker OUTSIDE — a harness
    // latency miss, never a gifted verdict).
    let win = null;
    const winTries = [];
    for (let attempt = 1; attempt <= 3 && !win; attempt += 1) {
      await enterStagedBlock(page, baseUrl, 5017);
      const d = await drainToTiming(page, cdp, `5017 win #${attempt}`, 80);
      assert.equal(d.o.ds.rop6Block, '5017', 'the timing QTE parks inside 5017 (CallBlock 5133)');
      // The drawn widget, numerically: the set-225 art lands, the window row is brighter than the track.
      const art = await poll(page, async () => {
        const w = await sampleWidget(page);
        return w.art >= 5 && w.windowLum !== null && w.trackLum !== null ? { ok: true, value: w } : { ok: false, detail: JSON.stringify(w).slice(0, 160) };
      }, 60000, 'set-225 widget art paints');
      const t = parseTiming(art.raw);
      assert.deepEqual([t.x0, t.barY, t.winX, t.winW], [140, 184, 440, 400], 'design layout: bar x0 140 / y 184, window 300..700 of 1000');
      assert.ok(art.windowLum - art.trackLum >= 12, `the drawn window reads brighter than the track (${art.windowLum.toFixed(1)} vs ${art.trackLum.toFixed(1)})`);
      assert.ok(art.marker[0] - art.marker[2] >= 30, `the marker disc (orange-brown img3) sits at the planned x (rgb ${art.marker.join(',')})`);
      const f = await fingerOnTiming(page, cdp, 'win', 0);
      const p = parsePress(f.press);
      winTries.push({ attempt, seen: f.seen, press: p });
      if (p && p.inw === false) continue; // latency: the down met the marker outside (30f hold ends in lose)
      win = { art, f, p };
    }
    assert.ok(win, `a finger landed on the drawn window within 3 stagings (${JSON.stringify(winTries)})`);
    assert.equal(win.p.phase, 1, 'WIN down met active phase 1 (past 9-cut appear)');
    assert.equal(win.p.inw, true, 'the down met the marker inside the window');
    assert.deepEqual(win.p.verdicts, [], 'PG6-30: WIN enters phase 2 and holds 30 frames before firing scp 19');
    assert.equal(win.f.liftFire, 'tap:qte:timing:down', 'the lift is spent (never a second tap)');
    const winFire = await poll(page, async () => {
      const o = await oracle(page);
      const f = lastQteFire(o.ds);
      return f ? { ok: true, value: { ...f, tick: Number(o.ds.rop6TqTick) } } : { ok: false, detail: 'cross=' + o.ds.rop6Cross };
    }, 30000, 'the win fire chases after 30f ResultCommon hold');
    assert.equal(winFire.scp, 19, `the win fire is band + 19 (${JSON.stringify(winFire)})`);
    assert.ok(winFire.tick >= win.f.pressTick + 29, `PG6-30: win fire waited for 30f ResultCommon hold (press=${win.f.pressTick}, fire=${winFire.tick})`);
    // ---- LOSE: a finger while the drawn marker is away from the window.
    await enterStagedBlock(page, baseUrl, 5017);
    await drainToTiming(page, cdp, '5017 lose', 80);
    const l = await fingerOnTiming(page, cdp, 'lose', 0);
    const lp = parsePress(l.press);
    assert.equal(lp.phase, 1, 'LOSE down met active phase 1 (past 9-cut appear)');
    assert.equal(lp.inw, false, 'the down met the marker outside the window');
    assert.deepEqual(lp.verdicts, [], 'PG6-30: LOSE enters phase 3 and holds 30 frames before firing scp 120');
    assert.equal(l.liftFire, 'tap:qte:timing:down', 'the lift is spent');
    const loseFire = await poll(page, async () => {
      const o = await oracle(page);
      const f = lastQteFire(o.ds);
      return f ? { ok: true, value: { ...f, tick: Number(o.ds.rop6TqTick) } } : { ok: false, detail: 'cross=' + o.ds.rop6Cross };
    }, 30000, 'the lose fire chases after 30f ResultCommon hold');
    assert.equal(loseFire.scp, 120, `the lose fire is band + 120 (${JSON.stringify(loseFire)})`);
    assert.ok(loseFire.tick >= l.pressTick + 29, `PG6-30: lose fire waited for 30f ResultCommon hold (press=${l.pressTick}, fire=${loseFire.tick})`);
    assert.deepEqual(errs, [], 'no page errors on the 5017 timing path');
    return {
      coverage: { maps: [5], endings: [], features: ['rop6-tq-timing-5017'] },
      win: { attempts: winTries.length, seen: win.f.seen, press: win.p, fire: winFire, pixels: { windowLum: win.art.windowLum, trackLum: win.art.trackLum, marker: win.art.marker, canvas: `${win.art.cw}x${win.art.ch}` } },
      lose: { seen: l.seen, press: lp, fire: loseFire },
    };
  },
};

const rop6TqTimingMap8 = {
  id: 'rop6-tq-map8-pair',
  title: 'P6-TQ map-8 exit scene from 8481 (band 8000 via its own op74): slide/tab/slide by touch, 8103 WON by a finger that goes down on the window and lifts only after the marker would have left it (judged at the DOWN) -> 8016, 8104 LOST by a mistimed finger -> 8019',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tq', 'qte', 'timing'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const cdp = await page.context().newCDPSession(page);
    let won = null;
    const tries = [];
    let d1 = null;
    for (let attempt = 1; attempt <= 3 && !won; attempt += 1) {
      await enterStagedBlock(page, baseUrl, 8481);
      d1 = await drainToTiming(page, cdp, `8103 #${attempt}`, 160);
      assert.ok(d1.log.includes('slide@8482') && d1.log.includes('tab@8010') && d1.log.includes('slide@8012'), `slide/tab/slide won by touch first (${d1.log.join(',')})`);
      const t0 = parseTiming(d1.o.ds.rop6TqTiming);
      // 8103: step 20, window 350..700 of 1000 (op137 s16@8=20, s16@10=350, i32@12=350);
      // the design step is 1000/bound-normalised off the surface-scale model (header note).
      assert.deepEqual([t0.winX, t0.winW], [490, 350], '8103 window 350..700 of 1000');
      assert.ok(Math.abs(t0.step - 20) <= 3, `8103 step ~20 design units per tick (${t0.step})`);
      // HOLD the finger long enough that a lift-judged press would have met the marker outside.
      const hold = Math.ceil(t0.winW / t0.step) + 4;
      const f = await fingerOnTiming(page, cdp, 'win', hold);
      const p = parsePress(f.press);
      tries.push({ attempt, seen: f.seen, press: p, hold, pressTick: f.pressTick, heldTo: f.heldTo, liftFire: f.liftFire });
      if (p && p.inw === false) continue; // latency miss at the down (30f hold ends in lose)
      won = { f, p, hold };
    }
    assert.ok(won, `8103 won within 3 stagings (${JSON.stringify(tries)})`);
    assert.equal(won.p.phase, 1, '8103 down met active phase 1 (past 9-cut appear)');
    assert.equal(won.p.inw, true, '8103: the down met the marker inside the window');
    assert.deepEqual(won.p.verdicts, [], 'PG6-30: 8103 WIN enters phase 2 and holds 30 frames before firing scp 16');
    // The hold outlasts any in-window run (ceil(winW/step) + 4 ticks): wherever the
    // marker met the down, a lift-judged press would have met it OUTSIDE the window.
    assert.ok(won.f.heldTo - won.f.pressTick >= won.hold, `the finger stayed down ${won.hold}+ ticks past the down (tick ${won.f.pressTick} -> ${won.f.heldTo})`);
    assert.equal(won.f.liftFire, 'tap:qte:timing:down', 'the late lift is spent (no re-judge, no text advance)');
    // Wait for 8103's 30f ResultCommon hold to finish and chase 8016 BEFORE draining to 8104.
    const w8103 = await poll(page, async () => {
      const o = await oracle(page);
      return String(o.ds.rop6Cross || '').includes('verdict:qte:8016')
        ? { ok: true, value: { o, tick: Number(o.ds.rop6TqTick) } }
        : { ok: false, detail: `cross=${o.ds.rop6Cross} tick=${o.ds.rop6TqTick}` };
    }, 60000, '8103 win chased 8016 after 30f hold');
    assert.ok(w8103.tick >= won.f.pressTick + 29, `PG6-30: 8103 waited for 30f ResultCommon hold (press=${won.f.pressTick}, fire=${w8103.tick})`);
    const d2 = await drainToTiming(page, cdp, '8104', 120);
    assert.ok(String(d2.o.ds.rop6Cross || '').includes('verdict:qte:8016'), `8103 win chased 8016 (${d2.o.ds.rop6Cross})`);
    const t1 = parseTiming(d2.o.ds.rop6TqTiming);
    assert.deepEqual([t1.winX, t1.winW], [440, 400], '8104 window 300..700 of 1000');
    assert.ok(Math.abs(t1.step - 20) <= 3, `8104 step ~20 design units per tick (${t1.step})`);
    const l = await fingerOnTiming(page, cdp, 'lose', 0);
    const lp = parsePress(l.press);
    assert.equal(lp.phase, 1, '8104 down met active phase 1 (past 9-cut appear)');
    assert.equal(lp.inw, false, '8104: the down met the marker outside the window');
    assert.deepEqual(lp.verdicts, [], 'PG6-30: 8104 LOSE enters phase 3 and holds 30 frames before firing scp 19');
    const end = await poll(page, async () => {
      const o = await oracle(page);
      return String(o.ds.rop6Cross || '').includes('verdict:qte:8019')
        ? { ok: true, value: { o, tick: Number(o.ds.rop6TqTick) } }
        : { ok: false, detail: 'cross=' + o.ds.rop6Cross };
    }, 60000, '8104 lose chased 8019 after 30f hold');
    assert.ok(end.tick >= l.pressTick + 29, `PG6-30: 8104 waited for 30f ResultCommon hold (press=${l.pressTick}, fire=${end.tick})`);
    assert.deepEqual(errs, [], 'no page errors on the map-8 timing path');
    return {
      coverage: { maps: [8, 131], endings: [], features: ['rop6-tq-timing-8103', 'rop6-tq-timing-8104'] },
      drain: d1.log, tries, lose: { seen: l.seen, press: lp }, cross: end.o.ds.rop6Cross,
    };
  },
};

export const cases = [
  rop6TqTiming5017,
  rop6TqTimingMap8,
];
