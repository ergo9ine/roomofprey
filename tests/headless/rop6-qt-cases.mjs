/** RoP6 (회색도시 2) P6-QT production cases: the TAB quick-time family played by REAL touches.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-qt-cases.mjs node scripts/qa-headless.mjs --filter rop6-qt --workers 1
 *
 *  What these cases prove (THEATER rules, record .analysis/rop6/audit/QT1-tabrush.md):
 *  - a tab ring sits at x%,y% of the 1280x768 view with radius 75 and takes a touch only while it is
 *    CURRENT (its 11 APPEAR frames ignore touches); a touch-down inside it WINS, a press outside it costs
 *    NOTHING, and an untouched ring TIMES OUT after its frame budget into a LOSE; a touch one tick after the
 *    window is LATE (the budget check runs before the touch check);
 *  - every published frame of the row-1 ring (state + frames of window left) equals the device rule computed
 *    from the record's formula by tick number — written here independently of src/render/rop6/qte.js;
 *  - a TabRush chain spawns its nodes on a delay schedule, each node is won or lost by ITS OWN ring, and
 *    the chain loses at its END when any node failed;
 *  - the WIN and LOSS verdicts are DIFFERENT script branches (3016 vs 3017 at the row-1 tab; the chain's WIN
 *    operand 401 vs LOSE 402, fired as 2401 vs 2402 — see WHERE EACH CASE RUNS) reached ONLY by the finger —
 *    nothing wins itself (trap #4);
 *  - a finger that went DOWN before the ring existed and is held across the park is never seen by the ring
 *    (BeenTouchDown @0x27b844 is the per-frame DOWN edge, status bit 0x40 @0x27b846): its lift on the ring
 *    centre while the ring is CURRENT presses nothing, and the untouched ring times out into LOSE 17;
 *  - the two WIN legs are played in portrait (390x844) AND landscape (844x390): the finger's design-unit
 *    target list is the same through two different CSS scales.
 *
 *  WHERE EACH CASE RUNS. The four 3102 tab cases (win, loss, held-across-park, landscape win) are PRODUCTION
 *  pages (?game=6, NO ?inspect=1): a transplanted 2013 save (the harness-only save-mint below), then Continue
 *  and the whole walk to the park by real touchscreen gestures. The three TabRush cases run on an INSPECT-context
 *  page (?game=6&inspect=1&block=331400): `enterChain` starts the chain scene through the inspect shell's
 *  hub/episode verbs (harness-only — the chain is unreachable by a short walk; the title and ScreenRate taps
 *  before it are real touches), and from the first ring on every gesture is a real touchscreen tap. Their verdict
 *  scripts fire as 2401 / 2402: RunEventScript adds the ARMED band (@0x177990), and the band there is 2000, the
 *  one the harness New-Game entry armed. So those three prove the chain's WIN / LOSE branch (operands 401 / 402),
 *  NOT block 331400's own continuation on the device. "Production mode" applies to the four tab cases only.
 *
 *  TICKS, NOT MILLISECONDS: every ring wait reads the oracle (dataset `rop6QteNodes` = `tag:x,y,r,state,left;…`
 *  in DESIGN units, `rop6QteLive` (`frm` = model ticks, `tap` = presses fed), `rop6Verdict`, `rop6Cross`,
 *  `rop6Waits`, `rop6Tick` = the guest ticks the page ran) and steps on state — never on a fixed delay. The finger
 *  aims at the PUBLISHED ring centre (design units -> canvas px), never at a guessed point. The walk's settles
 *  (copied PP helpers) are TK_SLOW x the pre-TK milliseconds, exactly like PP's.
 *
 *  HARNESS-ONLY FRAME GATE (see `FRAME_GATE`): while a tab-family quick-time is parked and pending, the page's
 *  next display frame waits until the finger has read the frame it just published. A ring's windows are FRAME
 *  counts (29 judged frames at block 3102), and on a loaded machine one Playwright round trip (read, then tap)
 *  can outlast the whole window: the ungated module went 1/6 on 2026-10-01 for that reason alone
 *  (`run-20261001-084342-9bri0`: "the window is still open (left=0)"). Since TK (master ff152060) the page runs
 *  the guest from the rAF TIMESTAMP through a fixed 33 ms stepper (0..2 ticks per display frame), so a held frame
 *  is released with a timestamp exactly ONE guest period after the last frame the page saw (a virtual clock that
 *  never runs backwards): every released frame runs exactly one guest tick, asserted per step from `rop6Tick`, and
 *  every tick of a park is observed (asserted). The gate judges, skips and resolves NOTHING: every touch is a real
 *  touchscreen event and the model judges it by the device rule (an 80-px-off finger loses: the mutation run in
 *  QT1-tabrush.md). `freeze()`/`thaw()` hold EVERY frame for a moment; the held-across-park case uses them to put a
 *  finger down between a text advance and the tick that parks the ring (a real ordering a player can make).
 *
 *  Rules honored: node `assert` + the Playwright page API (+ CDP touch events for a held finger) only. Evidence
 *  is structured NUMBERS/STATE only.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop6SaveSlotView } from '../../src/packs/rop6/core/save.js';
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

export const LANDSCAPE_CONTEXT_OPTIONS = {
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

export const DESKTOP_CONTEXT_OPTIONS = {
  viewport: { width: 1280, height: 800 },
};

// [p6-TK] (merged from PP's module, master ff152060) The game ticks at the guest's fixed 30 fps (it used to tick once
// per 60 Hz rAF), so a settle that covered N guest frames needs 2x the milliseconds: the walk's tapDesign / cdpDrag
// settles, its wall clock and the case budgets. The ring legs never wait on time (they step the frame gate).
const TK_SLOW = 2;

// ---------------------------------------------------------------------------
// helpers (copied from tests/headless/rop6-pp-cases.mjs — that file is not edited)
// ---------------------------------------------------------------------------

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

async function poll(page, fn, timeoutMs, describe, everyMs = 150) {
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

/** A design-space tap through the real gesture path; asserts canvas hit. */
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280; // [p6-INT3] DP PH-15: the CSS rect (was c.width: 2x on the phone)
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  if (assertTop) assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout((settleMs === undefined ? 350 : settleMs) * TK_SLOW);
  return m;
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

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return [
      { x: r.left + (ax * Math.floor(r.width)) / 1280, y: r.top + (ay * Math.floor(r.height)) / 768 }, // [p6-INT3] DP PH-15: the CSS rect
      { x: r.left + (bx * Math.floor(r.width)) / 1280, y: r.top + (by * Math.floor(r.height)) / 768 },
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

/** A finger HELD down at a design point (CDP touchStart, no end): the page sees one pointerdown and nothing else
 *  until `fingerUp` (touchEnd = pointerup at the same point) or `fingerCancel` (touchCancel = pointercancel: the
 *  gesture is withdrawn, its lift never reaches the tap legs). */
async function fingerDown(page, dx, dy) {
  const pt = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return { x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }; // [p6-INT3] DP PH-15: the CSS rect
  }, [dx, dy]);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y, id: 7 }] });
  return { cdp, pt };
}
async function fingerUp(finger) {
  await finger.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await finger.cdp.detach();
}
async function fingerCancel(finger) {
  await finger.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await finger.cdp.detach();
}

async function bootFresh(page, base, query) {
  await page.goto(base + '/?game=6' + (query || ''), { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: 'state=' + s.ds.rop6State + ' paint=' + (s.ds.rop6Paint || '-') };
  }, 120000, 'boot settles');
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

/** HARNESS-ONLY save mint (inspect leg, like PP/QA1): plays the 2013 scene and earns the real map-3
 *  autosave that follows it through the engine's own save path; the caller transplants the bytes into a
 *  fresh production boot. Never player proof. [p6-INT3] RS x QT: RS's change to PP's mintSave2013,
 *  mirrored - Continue resumes the SAVED MAP's band like the device (RS1-resume.md), so a 2013@1 save
 *  (Map+8 = 1) would resume at hub 2000 on map 1; band 3000 is where this walk always went
 *  (2013 -> ChangeMap(3) -> 3000 -> 3010 -> the row-1 branch's 3012 slide and 3111 tab). */
async function mintSave2013(page, base) {
  await bootFresh(page, base, '&inspect=1&block=2013');
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  await bootFresh(page, base, '&inspect=1&block=2013');
  await tapDesign(page, 640, 384, 'touch', 800, false);
  let s = await poll(page, async () => {
    const v = await oracle(page);
    return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'mint settles');
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) {
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
    }
    await page.waitForTimeout(800);
  }
  await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'hub mounts after Decision');
  await dismissEntryGuide(page, 'mainmenu');
  const enteredEpisode = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Hub.tap(247, 340);
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(enteredEpisode.ok, true, 'mint enters the episode screen through the shell');
  await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'episode'
      ? { ok: true, value: v }
      : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'episode screen mounts');
  await dismissEntryGuide(page, 'episode');
  const entered = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Episode.tapEpisodeEntry('new');
      sh._rop6Hub.playEntry();
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, 'mint enters play through the shell');
  await page.waitForTimeout(800);
  for (let taps = 0; taps < 300; taps += 1) {
    s = await oracle(page);
    if ((s.ds.rop6Save || '') === 'saved:3000') break; // [p6-INT3] RS: the map-3 autosave (was the first 'saved:')
    await tapDesign(page, 640, 384, 'touch', 120, false);
  }
  const store = await page.evaluate(() => ({ save: localStorage.getItem('roomofprey6.save') }));
  assert.ok(store.save && store.save.length > 100, 'mint earns a real autosave');
  assert.equal(rop6SaveSlotView(JSON.parse(store.save)).map, 'AwAAAP////8=', '[p6-RS] the minted save is ON MAP 3 (D-tail Map leg [Map+8 = 3, Map+0xc = -1])'); // [P6-C09] D-record key
  return store.save;
}

// ---------------------------------------------------------------------------
// P6-QT helpers
// ---------------------------------------------------------------------------

/** Parse the published ring list `tag:x,y,radius,state,left;…` (DESIGN units). */
function parseRings(str) {
  return String(str || '').split(';').filter(Boolean).map((h) => {
    const m = /^(\d+):(-?\d+),(-?\d+),(\d+),([a-z]+),(-?\d+|-)$/.exec(h);
    return m ? { tag: +m[1], x: +m[2], y: +m[3], r: +m[4], state: m[5], left: m[6] === '-' ? null : +m[6] } : null;
  }).filter(Boolean);
}

/** The model's own counters from `rop6QteLive` (`…:frm<ticks>:tap<presses judged>:…`). */
const liveCounts = (ds) => {
  const m = /:frm([0-9]+):tap([0-9]+):/.exec(String(ds.rop6QteLive || ''));
  return m ? { frm: +m[1], taps: +m[2] } : { frm: null, taps: null };
};

/** IN-PAGE recorder of every ring's state sequence (a MutationObserver on the oracle attribute).
 *  `window.__qtRings.seen[tag]` is the ordered list of DISTINCT states the ring showed (appear, current,
 *  success|fail). */
async function installRingRecorder(page) {
  await page.evaluate(() => {
    const c = document.getElementById('game');
    window.__qtRings = { seen: {} };
    const re = /([0-9]+):(-?[0-9]+),(-?[0-9]+),([0-9]+),([a-z]+),(-?[0-9]+|-)/g;
    new MutationObserver(() => {
      const v = c.dataset.rop6QteNodes || '';
      re.lastIndex = 0;
      for (let m = re.exec(v); m; m = re.exec(v)) {
        const seen = window.__qtRings.seen[m[1]] || (window.__qtRings.seen[m[1]] = []);
        if (seen[seen.length - 1] !== m[5]) seen.push(m[5]);
      }
    }).observe(c, { attributes: true, attributeFilter: ['data-rop6-qte-nodes'] });
  });
}
const ringStates = (page) => page.evaluate(() => (window.__qtRings ? window.__qtRings.seen : {}));

/** ATOMIC (one synchronous evaluate; the gate holds the next frame anyway): the first ring that is CURRENT and
 *  the number of canvas pixels inked in the current-ring colour (#ffd479, tolerance +-40) inside its bounding
 *  box — a numeric proof that the stand-in ring PIXELS landed, not merely that the state says so. */
async function currentRingInk(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const first = String(c.dataset.rop6QteNodes || '').split(';')[0];
    const m = /^([0-9]+):(-?[0-9]+),(-?[0-9]+),([0-9]+),([a-z]+),(-?[0-9]+|-)$/.exec(first);
    if (!m || m[5] !== 'current') return null;
    const x = +m[2], y = +m[3], r = +m[4];
    const sx = c.width / 1280, sy = c.height / 768;
    const x0 = Math.max(0, Math.floor((x - r - 4) * sx)), y0 = Math.max(0, Math.floor((y - r - 4) * sy));
    const w = Math.min(c.width - x0, Math.ceil((2 * r + 8) * sx)), h = Math.min(c.height - y0, Math.ceil((2 * r + 8) * sy));
    if (w <= 0 || h <= 0) return { x, y, r, ink: 0, box: [x0, y0, w, h] };
    const d = c.getContext('2d').getImageData(x0, y0, w, h).data;
    let ink = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 255) <= 40 && Math.abs(d[i + 1] - 212) <= 40 && Math.abs(d[i + 2] - 121) <= 50) ink += 1;
    return { x, y, r, ink, box: [x0, y0, w, h], left: m[6] === '-' ? null : +m[6] };
  });
}

const crossPath = (ds) => String(ds.rop6Cross || '').split('>').filter(Boolean);

/** The quick-time verdict scripts fired so far as RELATIVE ids. The loop chases `relative id + armed band`
 *  (RunEventScript(id,0) adds [Event+4] @0x177990), and the band is whatever scene the walk armed (3000 on
 *  the row-1 branch, 2000 after the hub's New Game) — so the op's own WIN/LOSE operand is the id mod 1000. */
const verdictsRel = (ds) => crossPath(ds).filter((p) => /^verdict:qte:[0-9]+$/.test(p)).map((p) => Number(p.split(':')[2]) % 1000);
/** The same ids as FIRED (relative id + the armed band). */
const verdictsAbs = (ds) => crossPath(ds).filter((p) => /^verdict:qte:[0-9]+$/.test(p)).map((p) => Number(p.split(':')[2]));

/** HARNESS-ONLY FRAME GATE (an init script, installed before any page script of every navigation; the same
 *  technique as TK's rAF driver in rop6-tk-cases.mjs). It wraps requestAnimationFrame: when the app asks for
 *  its next frame while its own oracle says a tab-family quick-time is parked and pending (`rop6Verdict` =
 *  `qte:tab:0` / `qte:tabRush:0`, published earlier in that same frame), the callback is HELD until the
 *  finger calls `__qtGate.step()`, which releases the held callbacks into the next real display frame and
 *  resolves after they ran. Outside a pending tab-family park every frame runs at the display rate. The gate
 *  never touches the model, the verdict or the input: it only decides WHEN the next frame may run.
 *  THE TIMESTAMP (TK, master ff152060): the page's frame() feeds the rAF timestamp to its fixed-step stepper
 *  (src/game/rop6/stepper.js: period 33 ms, at most 2 ticks per display frame; after any step the anchor sits in
 *  (t - period, t]). A released batch is therefore handed ONE timestamp = the last timestamp the page saw + one
 *  period (published by the page itself: `rop6Tick` = run/periodMs/...), so the stepper grants EXACTLY one tick per
 *  released frame. Natural frames get real time + the offset the last release left (monotonic: the page's clock
 *  never runs backwards). `freeze()` holds every frame (parked or not) until `thaw()` releases them as one step. */
const FRAME_GATE = () => {
  if (window.__qtGate) return;
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCancel = window.cancelAnimationFrame.bind(window);
  const game = () => document.getElementById('game');
  const parked = () => {
    const c = game();
    return !!c && /^qte:tab(Rush)?:0$/.test(String(c.dataset.rop6Verdict || ''));
  };
  const period = () => {
    const c = game();
    const p = Number(String((c && c.dataset.rop6Tick) || '').split('/')[1]);
    return Number.isFinite(p) && p > 0 ? p : 33;
  };
  const g = { held: [], live: new Map(), next: 1, heldFrames: 0, steps: 0, frozen: false, offset: 0, lastTs: null };
  const schedule = (id, cb) => {
    g.live.set(id, realRaf((ts) => {
      g.live.delete(id);
      const v = ts + g.offset;
      g.lastTs = g.lastTs === null ? v : Math.max(g.lastTs, v);
      cb(g.lastTs);
    }));
  };
  window.requestAnimationFrame = (cb) => {
    const id = g.next;
    g.next += 1;
    if (g.frozen || parked()) { g.held.push({ id, cb }); g.heldFrames += 1; } else schedule(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    const i = g.held.findIndex((h) => h.id === id);
    if (i >= 0) { g.held.splice(i, 1); return; }
    if (g.releasing && g.releasing.has(id)) { g.releasing.delete(id); return; }
    const r = g.live.get(id);
    if (r !== undefined) { realCancel(r); g.live.delete(id); }
  };
  const release = () => new Promise((resolve) => {
    const batch = g.held.splice(0);
    g.releasing = new Set(batch.map((h) => h.id));
    g.steps += 1;
    realRaf((ts) => {
      const v = g.lastTs === null ? ts : g.lastTs + period();
      g.offset = v - ts;
      g.lastTs = v;
      for (const h of batch) {
        if (!g.releasing.has(h.id)) continue;
        try { h.cb(v); } catch (error) { setTimeout(() => { throw error; }, 0); }
      }
      g.releasing = null;
      resolve(batch.length);
    });
  });
  g.step = release;
  g.freeze = () => { g.frozen = true; };
  g.thaw = () => { g.frozen = false; return release(); };
  window.__qtGate = g;
};
const installFrameGate = (page) => page.addInitScript(FRAME_GATE);

/** The gate is holding the page's next frame (a tab-family park is pending and nothing runs until the finger
 *  steps). Asserted right after every park so a gate that never engaged cannot pass silently. */
async function assertGateHolds(page, label) {
  const g = await page.evaluate(() => (window.__qtGate ? { held: window.__qtGate.held.length, heldFrames: window.__qtGate.heldFrames } : null));
  assert.ok(g && g.held >= 1, `${label}: the frame gate holds the parked page (${JSON.stringify(g)})`);
}

/** One frame: release the held frame (or wait one display frame when the gate is open) and read the oracle the
 *  frame published, with the number of guest ticks the page ran in it (`rop6Tick` run counter, [p6-TK]). */
async function gateStep(page) {
  return page.evaluate(async () => {
    const g = window.__qtGate;
    const c = document.getElementById('game');
    const run = () => Number(String((c && c.dataset.rop6Tick) || '').split('/')[0]);
    const before = run();
    const released = g ? await g.step() : await new Promise((r) => requestAnimationFrame(() => r(0)));
    return { released, ticks: run() - before, ds: c ? { ...c.dataset } : {} };
  });
}

/** One released frame is exactly one guest tick (the gate's timestamp contract with TK's stepper). */
function assertOneTick(st, describe) {
  if (st.released > 0) assert.equal(st.ticks, 1, `a released frame runs exactly ONE guest tick (ran ${st.ticks}) — ${describe}`);
}

const frameRow = (ds) => ({ ...liveCounts(ds), verdict: ds.rop6Verdict || '', rings: parseRings(ds.rop6QteNodes), v: verdictsRel(ds).length });

/** Step frames until `pred(ds)`; every observed frame lands in `trace`. */
async function stepUntil(page, pred, describe, trace, maxSteps = 1500) {
  let ds = null;
  for (let i = 0; i < maxSteps; i += 1) {
    const st = await gateStep(page);
    assertOneTick(st, describe);
    ds = st.ds;
    if (trace) trace.push(frameRow(ds));
    if (pred(ds)) return ds;
  }
  throw new Error(`gate steps exhausted (${maxSteps}): ${describe} :: rings=${(ds && ds.rop6QteNodes) || '-'} verdict=${(ds && ds.rop6Verdict) || '-'} live=${(ds && ds.rop6QteLive) || '-'}`);
}

/** One real touchscreen tap at a DESIGN point while the gate holds the frame, and proof that its touch-DOWN reached
 *  the page's ring finger (`rop6QteTouch` = `down:x,y` in design units, written at pointerdown) before any frame
 *  ran — the press the next tick judges is this one, at this point. */
async function pressRing(page, x, y) {
  await page.evaluate(() => { delete document.getElementById('game').dataset.rop6QteTouch; });
  await tapDesign(page, x, y, 'touch', 0);
  const d = await page.evaluate(() => document.getElementById('game').dataset.rop6QteTouch || '');
  const m = /^down:(-?[0-9]+),(-?[0-9]+)$/.exec(d);
  assert.ok(m && Math.abs(+m[1] - x) <= 2 && Math.abs(+m[2] - y) <= 2, `the touch-DOWN reached the ring finger at (${x},${y}) design (rop6QteTouch=${d || '-'})`);
}

/** THE DEVICE RULE of one standalone ring by model tick f (1 = its first `__Update`), budget B and hit tick H
 *  (null = never hit), from QT1-tabrush.md §3 (APPEAR = set-29 motion 0, 11 cuts, @0x1f7cd0; CURRENT from tick 12,
 *  counter +1 per tick @0x1f8212-0x1f8224, the budget check BEFORE the touch check @0x1f76b4/@0x1f811e; SUCCESS
 *  25 cuts @0x1f7cf4; FAIL 21 cuts @0x1f7d18). Returns [state, frames of window left]. */
function tabRuleAt(f, B, H) {
  if (H !== null && f >= H) return ['success', B - (H - 12)];
  if (f <= 11) return ['appear', B];
  if (f <= 11 + B) return ['current', B - (f - 11)];
  return ['fail', 0];
}

/** Every observed pending frame of the standalone ring must equal `tabRuleAt`, EVERY tick of the park must have been
 *  observed (one released frame = one tick), and the verdict tick (H+26 after a hit, T+22 after the timeout T = 12+B)
 *  must follow the last pending frame. Returns what was checked. */
function checkTabRule(trace, B, H, label) {
  const rows = trace.filter((t) => t.verdict === 'qte:tab:0' && Number.isInteger(t.frm) && t.frm >= 1);
  for (const t of rows) {
    const ring = t.rings.find((r) => r.tag === 1);
    assert.ok(ring, `${label}: tick ${t.frm} publishes the ring`);
    const want = tabRuleAt(t.frm, B, H);
    assert.deepEqual([ring.state, ring.left], want, `${label}: tick ${t.frm} shows ${ring.state}/left ${ring.left}; the device rule says ${want[0]}/left ${want[1]}`);
  }
  const frms = [...new Set(rows.map((t) => t.frm))].sort((a, b) => a - b);
  const first = frms[0];
  const last = frms[frms.length - 1];
  const everyTick = frms.length > 0 && last - first === frms.length - 1;
  const verdictTick = H !== null ? H + 26 : 12 + B + 22;
  assert.ok(everyTick, `${label}: every tick ${first}..${last} of the park was observed (${frms.length} distinct ticks; one released frame = one guest tick)`);
  assert.ok(first <= 2, `${label}: the gate caught the park on its first ticks (first observed tick ${first})`);
  assert.equal(last, verdictTick - 1, `${label}: the verdict lands on tick ${verdictTick} (the last pending tick is ${last})`);
  return { checked: rows.length, first, last, everyTick, verdictTick };
}

/** One minted 2013 save per process (the mint walk costs ~1 minute; every case that needs the row-1
 *  branch reuses the bytes — the save is data, each case still walks and plays its own browser). */
let savePromise = null;
function sharedSave(page, base) {
  if (!savePromise) savePromise = mintSave2013(page, base);
  return savePromise;
}

/** The scene that calls the row-1 tab: block 3111 = `… 64 64 67 op3[3102]` (its last text, then the call; the
 *  published block stays the op3 caller during the park — QT1-tabrush.md §8). */
const TAB_CALLER_BLOCK = '3111';

/** Hold every frame of the page from now on (the frame already queued runs first: wait until the app's next frame
 *  request is held, so no guest tick can run until `thaw`). */
async function freezeFrames(page) {
  await page.evaluate(() => window.__qtGate.freeze());
  await poll(page, async () => {
    const n = await page.evaluate(() => window.__qtGate.held.length);
    return n >= 1 ? { ok: true, value: n } : { ok: false, detail: `held ${n}` };
  }, 10000, 'the frozen page holds its next frame', 20);
}

/** A text advance whose lift lets the VM go on, then — frames frozen, so no guest tick runs in between — a SECOND
 *  finger goes DOWN at `hold` while no ring exists, then frames run again. If the VM's next ticks park the tab, that
 *  finger is down ACROSS THE PARK (returned, still held). Otherwise it is withdrawn by a touchCancel (pointercancel:
 *  no lift reaches the tap legs, so it advances nothing) and the walk goes on. The ordering is a player's (a second
 *  finger landing right after a tap); the freeze only makes it deterministic. */
async function advanceWithFingerDown(page, hold) {
  await freezeFrames(page);
  await tapDesign(page, 640, 384, 'touch', 0);
  await page.evaluate(() => { delete document.getElementById('game').dataset.rop6QteTouch; });
  const finger = await fingerDown(page, hold.x, hold.y);
  const fed = await page.evaluate(() => document.getElementById('game').dataset.rop6QteTouch || '');
  assert.equal(fed, '', `a finger that goes down while no ring exists feeds nothing (rop6QteTouch=${fed})`);
  const run0 = Number(String((await oracle(page)).ds.rop6Tick || '').split('/')[0]);
  await page.evaluate(() => window.__qtGate.thaw());
  const r = await poll(page, async () => {
    const v = await oracle(page);
    const ran = Number(String(v.ds.rop6Tick || '').split('/')[0]) - run0;
    if (/^qte:tab:0$/.test(v.ds.rop6Verdict || '')) return { ok: true, value: { parked: true, o: v, ran } };
    if (ran >= 45) return { ok: true, value: { parked: false, o: v, ran } };
    return { ok: false, detail: `ticks ${ran} waits=${v.ds.rop6Waits || '-'} block=${v.ds.rop6Block}` };
  }, 30000 * TK_SLOW, 'the tab parks or 45 ticks pass after the advance', 40);
  if (r.parked) return { o: r.o, finger, ran: r.ran };
  await fingerCancel(finger);
  return null;
}

/** Continue-walk from a transplanted 2013 save, choice row 1, to the PARK of the first tab after the
 *  3012 slide (the 3102 ring behind block 3111): production taps only. Stops the moment the tab model
 *  is live (`rop6Verdict` = qte:tab:0 with the QTE wait up) — the frame gate holds the page there.
 *  `hold` = {x,y}: every text of the caller block is advanced by `advanceWithFingerDown`, so the park is reached
 *  with a finger DOWN at `hold` since before the ring existed (returned as `finger`). */
async function walkToTabPark(page, base, saveBytes, answerRow, hold = null) {
  // establish the app origin first (a fresh context is about:blank: localStorage would throw silently)
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, saveBytes);
  await bootFresh(page, base, '');
  await installRingRecorder(page);
  await tapDesign(page, 640, 384, 'touch', 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
    s = await oracle(page);
  }
  if (s.ds.rop6State === 'mainmenu') await dismissEntryGuide(page, 'mainmenu');
  // Continue: the hub's twin may still be streaming its form on a cold context — re-tap until play starts
  for (let attempt = 0; attempt < 8 && s.ds.rop6State !== 'play'; attempt += 1) {
    await tapDesign(page, 1149, 195, 'touch', 1000); // [p6-VPF] F1: anchored continue twin
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'play', 'continue enters play');
  const t0 = Date.now();
  for (let taps = 0; taps < 400 && Date.now() - t0 < 4 * 60 * 1000 * TK_SLOW;) {
    const o = await oracle(page);
    assert.equal(o.ds.rop6State, 'play', 'walk stays in play');
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const verdict = o.ds.rop6Verdict || '';
    if (waits.indexOf('qte') >= 0 && /^qte:tab:/.test(verdict)) {
      assert.ok(!hold, `the tab parked without the held finger (block ${o.ds.rop6Block}): the hold leg never ran`);
      return { o, taps };
    }
    const pop = o.ds.rop6Popup || '';
    if (pop && pop !== 'pending') {
      let ph = parseHits(o.ds.rop6PopupHits);
      if (!ph.length) { await tapDesign(page, 640, 384, 'touch', 300); taps += 1; ph = parseHits((await oracle(page)).ds.rop6PopupHits); }
      for (const hb of ph.slice(0, 4)) {
        await tapDesign(page, hb.x + (hb.w >> 1), hb.y + (hb.h >> 1), 'touch', 350); taps += 1;
        if (!((await oracle(page)).ds.rop6Popup || '')) break;
      }
      continue;
    }
    if (waits.indexOf('choice') >= 0) {
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 2, `choice rows published (${o.ds.rop6ChoiceHits || ''})`);
      const r = rows.find((x) => x.name === `row${answerRow}`) || rows[0];
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400);
      taps += 1;
      continue;
    }
    if (waits.indexOf('qte') >= 0) {
      const kind = (verdict.split(':')[1] || '').trim();
      // [p6-QX] a quick-time verdict resolves INSIDE a guest tick and the park releases on the next tick's chase: for that one
      // tick the page shows waits `qte` with no live verdict — settle, never call it an unplanned quick-time
      if (!kind) { await page.waitForTimeout(80); continue; }
      if (kind === 'slide') {
        // [p6-QX] the THEATER slide is a checkpoint chain (QX1 §3): trace the published nodes in order, then let its
        // result animation run out (the verdict lands ~80 guest frames after the win) before the walk taps on.
        await qxSlideTrace(page);
        taps += 1;
        await poll(page, async () => {
          const v = await oracle(page);
          return String(v.ds.rop6Waits || '').indexOf('qte') < 0 || String(v.ds.rop6Verdict || '').indexOf('qte:slide') !== 0
            ? { ok: true, value: v } : { ok: false, detail: `${v.ds.rop6Verdict} ${v.ds.rop6QteSlide || ''}` };
        }, 30000 * QX_SLOW, 'the slide resolves');
        continue;
      }
      throw new Error(`walk met a ${kind || '?'} quick-time before the tab (${verdict}) at block ${o.ds.rop6Block}`);
    }
    if (hold && o.ds.rop6Block === TAB_CALLER_BLOCK && waits.indexOf('text') >= 0) {
      const got = await advanceWithFingerDown(page, hold);
      taps += 1;
      if (got) return { o: got.o, taps, finger: got.finger, ran: got.ran };
      continue;
    }
    await tapDesign(page, 640, 384, 'touch', 260);
    taps += 1;
  }
  throw new Error('walkToTabPark: the tab never parked');
}

// ---------------------------------------------------------------------------
// the cases
// ---------------------------------------------------------------------------

const TAB_BUDGET = 30; // block 3102's op141 budget (u32@8), QT1-tabrush.md §2

/** The row-1 tab WIN, parametrised by the phone geometry it is played in (portrait 390x844 / landscape 844x390):
 *  the design-unit target list and the canvas-pixel feed are the same numbers through two different CSS scales.
 *  `late`: the finger waits until the window is nearly spent (1..2 frames left) — a hit is a hit anywhere inside it. */
const tabWinCase = ({ id, where, contextOptions, tags, late }) => ({
  id,
  title: `P6-QT tab WIN${where}: the row-1 tab (3102) is won by a touch-down at the PUBLISHED ring centre while the ring is CURRENT${late ? ' (on the last frames of its window)' : ''} — WIN verdict script 16, the ring is at x50%,y60% (640,460) r75, every frame follows the device rule`,
  layer: 'browser-live',
  tags: [...tags, 'touch', 'rop6', 'game6', 'qt', 'qte', 'tab'],
  contextOptions: { ...contextOptions },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installFrameGate(page);
    const errs = collectErrors(page);
    const save = await sharedSave(page, baseUrl);
    const park = await walkToTabPark(page, baseUrl, save, 1);
    assert.equal(park.o.ds.rop6Verdict, 'qte:tab:0', 'the tab model is live and pending');
    await assertGateHolds(page, id);
    const before = verdictsRel(park.o.ds).length; // the 3012 slide's verdict (14) already sits in the path
    const trace = [frameRow(park.o.ds)];
    // the ring: published in DESIGN units — block 3102's operands 50%/60% of 1280x768, radius 75 (@0x1f8148).
    // A touch while it is still APPEARING is ignored by the device (@0x1f7cd0), so the finger waits for the
    // published state, then strikes the published centre (design -> canvas inside tapDesign).
    const cur = await stepUntil(page, (ds) => {
      const r = parseRings(ds.rop6QteNodes);
      return r.length === 1 && r[0].state === 'current' && (!late || (r[0].left !== null && r[0].left <= 2));
    }, late ? 'the ring is current with 1..2 frames of window left' : 'the ring becomes current', trace);
    const ring = parseRings(cur.rop6QteNodes)[0];
    assert.deepEqual([ring.x, ring.y, ring.r], [640, 460, 75], 'ring = (x%*1280/100, y%*768/100) radius 75');
    assert.ok(ring.left !== null && ring.left >= 1, `the window is still open (left=${ring.left})`);
    const ink = await currentRingInk(page);
    assert.ok(ink && ink.ink >= 40, `the ring PIXELS landed: ${ink && ink.ink} canvas px in the current-ring colour inside its box ${JSON.stringify(ink && ink.box)}`);
    const pressTick = liveCounts(cur).frm;
    assert.ok(Number.isInteger(pressTick), `the model tick is published (${cur.rop6QteLive})`);
    await pressRing(page, ring.x, ring.y);
    const won = await stepUntil(page, (ds) => verdictsRel(ds).length > before, 'the tab verdict script fires', trace);
    const path1 = crossPath(won);
    assert.deepEqual(verdictsRel(won).slice(before), [16], `the WIN script (op141 win operand 16 -> 3016) fired, never the LOSE 17: ${path1.join('>')}`);
    assert.deepEqual(verdictsAbs(won).slice(before), [3016], 'fired as 3016 (the row-1 branch band 3000 of the production walk)');
    // the press is judged on the NEXT tick (BeenTouchDown is the frame's touch-down flag): H = pressTick + 1
    const rule = checkTabRule(trace, TAB_BUDGET, pressTick + 1, id);
    const seenWin = await ringStates(page);
    assert.deepEqual(seenWin[1] || [], ['appear', 'current', 'success'], `the ring went appear -> current -> success (recorder: ${JSON.stringify(seenWin)})`);
    assert.deepEqual(errs, [], 'no page errors on the tab win path');
    return { coverage: { maps: [], endings: [], features: [id] }, cross: path1.slice(-3), ring: [ring.x, ring.y, ring.r], left: ring.left, pressTick, rule, ink: ink.ink };
  },
});
const rop6QtTabWin = tabWinCase({ id: 'rop6-qt-tab-win', where: '', contextOptions: MOBILE_CONTEXT_OPTIONS, tags: ['mobile'], late: false });
const rop6QtTabWinLandscape = tabWinCase({ id: 'rop6-qt-tab-win-landscape', where: ' (landscape 844x390)', contextOptions: LANDSCAPE_CONTEXT_OPTIONS, tags: ['mobile', 'landscape'], late: true });

const rop6QtTabLoss = {
  id: 'rop6-qt-tab-loss',
  title: 'P6-QT tab LOSS: an EARLY touch (APPEAR) is ignored, presses OUTSIDE the ring cost nothing, a touch at the ring centre one tick after the window is LATE, and the ring TIMES OUT into the LOSE branch (script 17 — never the WIN 16); every frame follows the device rule',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'qt', 'qte', 'tab'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installFrameGate(page);
    const errs = collectErrors(page);
    const save = await sharedSave(page, baseUrl);
    const park = await walkToTabPark(page, baseUrl, save, 1);
    assert.equal(park.o.ds.rop6Verdict, 'qte:tab:0', 'the tab model is live and pending');
    await assertGateHolds(page, 'rop6-qt-tab-loss');
    const before = verdictsRel(park.o.ds).length; // the 3012 slide's verdict (14) already sits in the path
    const trace = [frameRow(park.o.ds)];
    // EARLY: a touch on the ring centre while it is APPEARING (tick <= 8, so its judging tick is still inside
    // the 11 APPEAR ticks at either clock) — the APPEAR proc runs no result check
    const app = await stepUntil(page, (ds) => {
      const r = parseRings(ds.rop6QteNodes);
      const c = liveCounts(ds);
      return r.length === 1 && c.frm !== null && c.frm >= 1;
    }, 'the ring is published', trace);
    const ringA = parseRings(app.rop6QteNodes)[0];
    assert.equal(ringA.state, 'appear', `the gate caught the ring while it APPEARS (tick ${liveCounts(app).frm})`);
    assert.ok(liveCounts(app).frm <= 8, `the early press is made on tick ${liveCounts(app).frm} <= 8`);
    const tapsA = liveCounts(app).taps;
    await pressRing(page, ringA.x, ringA.y);
    const early = await stepUntil(page, (ds) => liveCounts(ds).taps > tapsA, 'the early press is consumed by a tick', trace);
    assert.equal(parseRings(early.rop6QteNodes)[0].state, 'appear', 'an EARLY touch is ignored: the ring keeps appearing');
    // CURRENT
    const cur = await stepUntil(page, (ds) => { const r = parseRings(ds.rop6QteNodes); return r.length === 1 && r[0].state === 'current'; }, 'the ring becomes current', trace);
    const ring = parseRings(cur.rop6QteNodes)[0];
    assert.deepEqual([ring.x, ring.y, ring.r], [640, 460, 75]);
    // MISS: three touches far from the ring (design 200..280,140: ~500 px away), each judged on its own tick.
    // The device has no miss counter — the ring stays CURRENT and only the frame clock moves.
    let last = cur;
    for (let i = 0; i < 3; i += 1) {
      const tapsNow = liveCounts(last).taps;
      await pressRing(page, 200 + 40 * i, 140);
      last = await stepUntil(page, (ds) => liveCounts(ds).taps > tapsNow, 'the outside press is judged', trace);
      const rs = parseRings(last.rop6QteNodes);
      assert.ok(rs.length === 1 && rs[0].state === 'current', `an outside press costs nothing: the ring stays current (${last.rop6QteNodes})`);
      assert.equal(last.rop6Verdict, 'qte:tab:0', 'the verdict stays pending');
      assert.equal(verdictsRel(last).length, before, 'an outside press fires no verdict script');
    }
    // LATE: the first frame whose window is spent (published left 0, still CURRENT): a touch at the ring centre is
    // judged on the next tick, where the budget check (@0x1f76b4) runs BEFORE the touch check (@0x1f811e) -> FAIL.
    // Every tick is observed (one released frame = one tick), so the left-0 frame is never skipped: tick 11+B = 41.
    const spent = await stepUntil(page, (ds) => { const r = parseRings(ds.rop6QteNodes)[0]; return !r || r.state !== 'current' || r.left === 0; }, 'the window is spent', trace);
    const rS = parseRings(spent.rop6QteNodes)[0];
    const lateExact = !!rS && rS.state === 'current' && rS.left === 0;
    const lateTick = liveCounts(spent).frm;
    assert.ok(lateExact, `the finger meets the spent window itself: the ring is CURRENT with left 0 (${spent.rop6QteNodes})`);
    assert.equal(lateTick, 11 + TAB_BUDGET, `the window is spent on tick 11+B = ${11 + TAB_BUDGET}`);
    await pressRing(page, ring.x, ring.y);
    const failed = await stepUntil(page, (ds) => verdictsRel(ds).length > before, 'the ring times out and the LOSE script fires', trace);
    const path1 = crossPath(failed);
    assert.deepEqual(verdictsRel(failed).slice(before), [17], `the LOSE script (op141 lose operand 17 -> 3017) fired: ${path1.join('>')}`);
    assert.deepEqual(verdictsAbs(failed).slice(before), [3017], 'fired as 3017 (the row-1 branch band 3000 of the production walk)');
    assert.ok(!verdictsRel(failed).slice(before).includes(16), 'the WIN branch never ran — the verdicts differ as the device rule says');
    // no press ever hit: the ring's every frame is the never-hit rule (the early, outside and late presses changed nothing)
    const rule = checkTabRule(trace, TAB_BUDGET, null, 'rop6-qt-tab-loss');
    const seenLoss = await ringStates(page);
    assert.deepEqual(seenLoss[1] || [], ['appear', 'current', 'fail'], `the ring went appear -> current -> fail (recorder: ${JSON.stringify(seenLoss)})`);
    // a touch AFTER the verdict at the old ring position revives nothing (the gate is open again: natural frames)
    await tapDesign(page, ring.x, ring.y, 'touch', 500);
    const after = await oracle(page);
    assert.ok(!verdictsRel(after.ds).slice(before).includes(16), 'a touch after the verdict does not win it');
    assert.deepEqual(errs, [], 'no page errors on the tab loss path');
    return { coverage: { maps: [], endings: [], features: ['rop6-qt-tab-loss'] }, cross: path1.slice(-3), states: seenLoss[1], lateExact, lateTick, rule };
  },
};

/** MF1 of the verifier (V-QT): a finger that went DOWN before the ring existed is never seen by it. The ring's only
 *  input is cflInputSingleTouchParser::BeenTouchDown @0x27b844 (polled @0x1f813a), the per-frame touch-DOWN edge
 *  (status bit 0x40 @0x27b846), which the END of every frame clears: cGfMain::Run runs cGameManager::Run (@0x1495a2)
 *  and then cflInput::Unlock (vptr+0x20 @0x1495c4 = 0x27c608), whose per-parser call (member pointer {0x10,1}
 *  @0x27c630-0x27c640) is SingleTouchParser::Unlock @0x27b7e0 = `and r3,#0xf` @0x27b7e2. So a down that landed
 *  before Play_Tab created the element is gone by the time the ring is CURRENT, however long the finger stays, and
 *  the lift is an UP edge (bit 0x400, BeenTouchUp @0x27b864). So the lift of such a finger on the ring
 *  centre, inside the window, presses NOTHING (before the fix the port's pointerup leg pressed at the DOWN point and
 *  won), and the untouched ring times out into LOSE 17 — exactly the idle rule. */
const rop6QtTabHeldAcrossPark = {
  id: 'rop6-qt-tab-held-across-park',
  title: 'P6-QT tab: a finger that went DOWN before the ring existed and is held across the park is never seen by the ring — its lift on the ring centre while the ring is CURRENT presses nothing (BeenTouchDown @0x27b844 is the per-frame down edge) and the untouched ring times out into LOSE 17',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'qt', 'qte', 'tab'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const id = 'rop6-qt-tab-held-across-park';
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installFrameGate(page);
    const errs = collectErrors(page);
    const save = await sharedSave(page, baseUrl);
    // the ring will sit at (640,460) (block 3102: x50%,y60% of 1280x768) — the finger goes down THERE before it exists
    const park = await walkToTabPark(page, baseUrl, save, 1, { x: 640, y: 460 });
    assert.ok(park.finger, 'the tab parked while the finger was down');
    assert.equal(park.o.ds.rop6Verdict, 'qte:tab:0', 'the tab model is live and pending');
    await assertGateHolds(page, id);
    const before = verdictsRel(park.o.ds).length;
    const trace = [frameRow(park.o.ds)];
    // the finger stays down through APPEAR (11 ticks) into CURRENT, with most of the window still open
    const cur = await stepUntil(page, (ds) => {
      const r = parseRings(ds.rop6QteNodes);
      return r.length === 1 && r[0].state === 'current' && r[0].left !== null && r[0].left <= TAB_BUDGET - 2;
    }, 'the ring is CURRENT under the held finger', trace);
    const ring = parseRings(cur.rop6QteNodes)[0];
    assert.deepEqual([ring.x, ring.y, ring.r], [640, 460, 75], 'ring = (x%*1280/100, y%*768/100) radius 75 — under the held finger');
    assert.ok(ring.left >= 1, `the window is open at the lift (left=${ring.left})`);
    assert.equal(liveCounts(cur).taps, 0, 'the held finger fed the ring nothing while it was down');
    const heldTicks = liveCounts(cur).frm;
    assert.ok(heldTicks >= 12, `the finger has been down for ${heldTicks} ticks of the park (>= 12: APPEAR + the first CURRENT tick)`);
    // the LIFT, on the ring centre, inside the window
    await fingerUp(park.finger);
    const lift = await page.evaluate(() => document.getElementById('game').dataset.rop6QteTouch || '');
    const lost = await stepUntil(page, (ds) => verdictsRel(ds).length > before, 'the verdict script fires', trace);
    const path1 = crossPath(lost);
    assert.deepEqual(verdictsRel(lost).slice(before), [17], `the lift of a finger whose DOWN the ring never saw presses nothing: the untouched ring times out into LOSE 17, never the WIN 16 (rop6QteTouch at the lift: ${lift || '-'}; ${path1.join('>')})`);
    assert.deepEqual(verdictsAbs(lost).slice(before), [3017], 'fired as 3017 (the row-1 branch band 3000 of the production walk)');
    const lastPending = [...trace].reverse().find((t) => t.verdict === 'qte:tab:0');
    assert.equal(lastPending && lastPending.taps, 0, 'the model was fed NO press over the whole park (presses fed = 0 on its last pending tick)');
    const m = /^up-unseen:(-?[0-9]+),(-?[0-9]+)$/.exec(lift);
    assert.ok(m && Math.abs(+m[1] - 640) <= 3 && Math.abs(+m[2] - 460) <= 3, `the lift reached the ring leg at the ring centre and was NOT fed (rop6QteTouch=${lift || '-'})`);
    const rule = checkTabRule(trace, TAB_BUDGET, null, id);
    const seen = await ringStates(page);
    assert.deepEqual(seen[1] || [], ['appear', 'current', 'fail'], `the ring went appear -> current -> fail (recorder: ${JSON.stringify(seen)})`);
    assert.deepEqual(errs, [], 'no page errors on the held-finger path');
    return { coverage: { maps: [], endings: [], features: [id] }, cross: path1.slice(-3), lift, heldTicks, liftLeft: ring.left, parkAfterTicks: park.ran, rule };
  },
};

/** HARNESS-ONLY chain entry (inspect context, like PP's hub/play entries): `&block=N` names the scene and the
 *  shell's playEntry() starts it — the production New Game tap always starts block 21000, and a TabRush
 *  chain sits hundreds of blocks deep. Title and ScreenRate are real touches; from the first ring on, every
 *  gesture is a real touchscreen tap. */
async function enterChain(page, base, block) {
  await page.goto(base + '/?game=6&inspect=1', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  await bootFresh(page, base, `&inspect=1&block=${block}`);
  await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
  await tapDesign(page, 640, 384, 'touch', 800, false);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) {
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
    }
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
    }, 30000, 'hub mounts after Decision');
  }
  if (s.ds.rop6State === 'mainmenu') await dismissEntryGuide(page, 'mainmenu');
  await installRingRecorder(page);
  const enteredEpisode = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Hub.tap(247, 340);
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(enteredEpisode.ok, true, 'the harness enters the episode screen through the shell');
  await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'episode'
      ? { ok: true, value: v }
      : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'episode screen mounts');
  await dismissEntryGuide(page, 'episode');
  const entered = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Episode.tapEpisodeEntry('new');
      sh._rop6Hub.playEntry();
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, 'the harness enters play through the shell');
  // the chain parks within the scene's first ticks; the gate then holds the page on its first frames
  const e = await poll(page, async () => {
    const v = await oracle(page);
    return /^qte:tabRush:/.test(v.ds.rop6Verdict || '') ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} block=${v.ds.rop6Block} verdict=${v.ds.rop6Verdict || '-'}` };
  }, 30000, 'the chain parks', 50);
  assert.equal(e.ds.rop6State, 'play', 'play started');
  assert.equal(e.ds.rop6Block, String(block), 'the named chain scene is running');
  await assertGateHolds(page, `chain ${block}`);
  return e.ds;
}

/** Play a chain with the finger, frame by frame: every ring that is CURRENT and not in `skip` gets ONE touch at
 *  its published centre (one touch per frame — the device's single-touch parser keeps the frame's latest down).
 *  Returns the tags touched, the ring positions seen and the final frame. */
async function playChainByFinger(page, { skip = new Set(), doneWhen, trace, startDs, maxSteps = 1500 }) {
  const touched = new Set();
  const seen = new Map();
  let ds = startDs;
  for (let i = 0; i < maxSteps; i += 1) {
    for (const r of parseRings(ds.rop6QteNodes)) seen.set(r.tag, [r.x, r.y]);
    if (doneWhen(ds)) return { touched, seen, ds };
    const target = parseRings(ds.rop6QteNodes).find((r) => r.state === 'current' && !skip.has(r.tag) && !touched.has(r.tag));
    if (target) {
      touched.add(target.tag);
      await pressRing(page, target.x, target.y);
    }
    const st = await gateStep(page);
    assertOneTick(st, 'the chain frame');
    ds = st.ds;
    if (trace) trace.push(frameRow(ds));
  }
  throw new Error(`chain not finished in ${maxSteps} frames: rings=${ds.rop6QteNodes || '-'} cross=${ds.rop6Cross || '-'}`);
}

/** The chain's moments as MODEL TICKS (`frm` of the first frame showing them). The gate releases exactly one guest
 *  tick per frame (TK's stepper, see FRAME_GATE), so EVERY tick is observed (asserted) and the moments must equal
 *  section 3's schedule exactly. (Before the merge with TK this degraded to an order check at a coarse clock; the
 *  un-adapted gate did degrade on the merged tree: `run-20261001-151215-btkjf`, everyTick false.) */
function checkChainTicks(trace, got, want, label) {
  const frms = trace.map((t) => t.frm).filter((f) => f !== null);
  const everyTick = frms.length > 1 && frms.every((f, i) => i === 0 || f === frms[i - 1] + 1);
  assert.ok(everyTick, `${label}: every chain tick ${frms[0]}..${frms[frms.length - 1]} was observed (${frms.length} frames; one released frame = one guest tick)`);
  assert.deepEqual(got, want, `${label}: the chain's moments by tick follow the spawn schedule (delay <= counter, or no live child) and the per-node windows`);
  return everyTick;
}
const firstTick = (trace, pred) => { const t = trace.find(pred); return t ? t.frm : null; };
const lastPendingTick = (trace) => { const t = [...trace].reverse().find((r) => /^qte:tabRush:0$/.test(r.verdict) && r.frm !== null); return t ? t.frm : null; };

// The chain the browser cases play: block 331400 (chunk 302) = op139 (win 401, lose 402) + four op140 nodes,
// each with a 50-frame CURRENT window at the corners of the screen: (30%,25%) (30%,65%) (60%,25%) (60%,65%) =
// design (384,192) (384,499) (768,192) (768,499), delays 10/20/30/40. The first node spawns at once (the live
// list is empty — the delay only paces the NEXT spawn), the others on their delay schedule.
const CHAIN_BLOCK = 331400;
// The band the chain's verdict ids are fired in: RunEventScript(id,0) adds the ARMED band [Event+4] (@0x177990), and
// on this inspect page the band is the one the harness New-Game entry armed (2000), NOT the band block 331400 runs in
// on the device. The chain cases prove the WIN/LOSE operand branch (401/402) only — see the header.
const CHAIN_HARNESS_BAND = 2000;
const CHAIN_RINGS = [[384, 192], [384, 499], [768, 192], [768, 499]];

const tabRushWinCase = ({ id, where, contextOptions, tags }) => ({
  id,
  title: `P6-QT TabRush WIN${where}: the 331400 chain (4 nodes at the screen corners, 50-frame windows) is won by touching each node at its published position inside its window — verdict script 401, every ring current -> success`,
  layer: 'browser-live',
  tags: [...tags, 'touch', 'rop6', 'game6', 'qt', 'qte', 'tabrush'],
  contextOptions: { ...contextOptions },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installFrameGate(page);
    const errs = collectErrors(page);
    const parkDs = await enterChain(page, baseUrl, CHAIN_BLOCK);
    const trace = [frameRow(parkDs)];
    const first = parseRings(parkDs.rop6QteNodes).length ? parkDs
      : await stepUntil(page, (ds) => parseRings(ds.rop6QteNodes).length >= 1, 'the chain shows its first ring', trace);
    const r1 = parseRings(first.rop6QteNodes)[0];
    assert.deepEqual([r1.tag, r1.x, r1.y, r1.r], [1, ...CHAIN_RINGS[0], 75], 'node 1 = (30%*1280, 25%*768) radius 75');
    const { touched, seen, ds: o } = await playChainByFinger(page, { trace, startDs: first, doneWhen: (ds) => verdictsRel(ds).length > 0 });
    const path1 = crossPath(o);
    assert.deepEqual(verdictsRel(o), [401], `the chain WIN script (op139 win operand 401) fired, never the LOSE 402: ${path1.join('>')}`);
    assert.deepEqual(verdictsAbs(o), [CHAIN_HARNESS_BAND + 401], `fired as ${CHAIN_HARNESS_BAND + 401}: operand 401 in the harness entry's band (inspect page, not 331400's own continuation)`);
    assert.deepEqual([...touched].sort(), [1, 2, 3, 4], 'all four nodes were touched, each at its own ring');
    CHAIN_RINGS.forEach((xy, i) => assert.deepEqual(seen.get(i + 1), xy, `node ${i + 1} sits at its x%,y% of the view`));
    const stWin = await ringStates(page);
    for (const tag of [1, 2, 3, 4]) assert.deepEqual(stWin[tag] || [], ['appear', 'current', 'success'], `node ${tag} went appear -> current -> success (recorder: ${JSON.stringify(stWin)})`);
    // every node hit on the tick after its first CURRENT frame: node 2 spawns on its delay (21), node 3 on its delay (51); node 3
    // notifies on 89, so on tick 90 NO child is alive and node 4 spawns AT ONCE (its delay 40 would wait for 91); node 4 is hit on
    // 102, notifies on 128, and the chain WINS on 129 (the last pending tick is 128)
    const ticks = {
      spawn2: firstTick(trace, (t) => t.rings.some((x) => x.tag === 2)),
      spawn3: firstTick(trace, (t) => t.rings.some((x) => x.tag === 3)),
      spawn4: firstTick(trace, (t) => t.rings.some((x) => x.tag === 4)),
      lastPending: lastPendingTick(trace),
    };
    const everyTick = checkChainTicks(trace, ticks, { spawn2: 21, spawn3: 51, spawn4: 90, lastPending: 128 }, id);
    assert.deepEqual(errs, [], 'no page errors on the chain win path');
    return { coverage: { maps: [], endings: [], features: [id] }, cross: path1.slice(-3), nodes: [...seen.entries()], frames: trace.length, ticks, everyTick };
  },
});
const rop6QtTabRushWin = tabRushWinCase({ id: 'rop6-qt-tabrush-win', where: '', contextOptions: MOBILE_CONTEXT_OPTIONS, tags: ['mobile'] });
const rop6QtTabRushWinLandscape = tabRushWinCase({ id: 'rop6-qt-tabrush-win-landscape', where: ' (landscape 844x390)', contextOptions: LANDSCAPE_CONTEXT_OPTIONS, tags: ['mobile', 'landscape'] });

const rop6QtTabRushLoss = {
  id: 'rop6-qt-tabrush-loss',
  title: 'P6-QT TabRush LOSS: node 2 is left alone and times out, yet the chain keeps running (node 4 spawns AFTER that failure and is won) and LOSES only at its END (script 402, never 401); a wrong-position touch consumes nothing',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'qt', 'qte', 'tabrush'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installFrameGate(page);
    const errs = collectErrors(page);
    const parkDs = await enterChain(page, baseUrl, CHAIN_BLOCK);
    const trace = [frameRow(parkDs)];
    // node 1 at its published centre once it is current; then the recorder must show it SUCCEEDED
    const n1 = await stepUntil(page, (ds) => parseRings(ds.rop6QteNodes).some((x) => x.tag === 1 && x.state === 'current'), 'node 1 is current', trace);
    const ring1 = parseRings(n1.rop6QteNodes).find((x) => x.tag === 1);
    await pressRing(page, ring1.x, ring1.y);
    const j1 = await stepUntil(page, (ds) => { const r = parseRings(ds.rop6QteNodes).find((x) => x.tag === 1); return !r || r.state !== 'current'; }, 'node 1 is judged', trace);
    const r1 = parseRings(j1.rop6QteNodes).find((x) => x.tag === 1);
    assert.ok(r1 && r1.state === 'success', `node 1 SUCCEEDED on the tick after its touch (${j1.rop6QteNodes})`);
    // a touch that misses every ring (far corner) while node 2 is alive: judged on its tick and ignored
    const n2 = await stepUntil(page, (ds) => parseRings(ds.rop6QteNodes).some((x) => x.tag === 2), 'node 2 has spawned', trace);
    const taps2 = liveCounts(n2).taps;
    await pressRing(page, 60, 700);
    const s2 = await stepUntil(page, (ds) => liveCounts(ds).taps > taps2, 'the wrong-position press is judged', trace);
    assert.ok(/^qte:tabRush:0$/.test(s2.rop6Verdict || ''), `the wrong-position touch decided nothing (${s2.rop6Verdict})`);
    const r2 = parseRings(s2.rop6QteNodes).find((x) => x.tag === 2);
    assert.ok(r2 && (r2.state === 'appear' || r2.state === 'current'), `the wrong-position touch consumed nothing: node 2 is still live (${s2.rop6QteNodes})`);
    // node 2 is left alone; nodes 3 and 4 are touched in their windows. A failed node does not stop the chain
    // (QTEElementTabRush::__ResultCheck @0x1f7808 decides only when every node spawned and none is alive).
    const { touched, ds: o } = await playChainByFinger(page, { skip: new Set([1, 2]), trace, startDs: s2, doneWhen: (ds) => verdictsRel(ds).length > 0 });
    const path1 = crossPath(o);
    assert.deepEqual(verdictsRel(o), [402], `the chain LOSE script (op139 lose operand 402) fired: ${path1.join('>')}`);
    assert.deepEqual(verdictsAbs(o), [CHAIN_HARNESS_BAND + 402], `fired as ${CHAIN_HARNESS_BAND + 402}: operand 402 in the harness entry's band (inspect page, not 331400's own continuation)`);
    assert.ok(!verdictsRel(o).includes(401), 'the chain did not win: one node failed (success 3 < N 4)');
    assert.deepEqual([...touched].sort(), [3, 4], 'the finger touched nodes 3 and 4 (node 1 before, node 2 never)');
    const stLoss = await ringStates(page);
    for (const tag of [1, 3, 4]) assert.deepEqual(stLoss[tag] || [], ['appear', 'current', 'success'], `node ${tag} went appear -> current -> success (recorder: ${JSON.stringify(stLoss)})`);
    assert.deepEqual(stLoss[2] || [], ['appear', 'current', 'fail'], 'node 2 went appear -> current -> fail: it timed out untouched');
    // the END: node 2 failed, THEN node 4 spawned and was played, and only then did the chain decide
    const idx = (pred) => trace.findIndex(pred);
    const fail2 = idx((t) => t.rings.some((x) => x.tag === 2 && x.state === 'fail'));
    const spawn4 = idx((t) => t.rings.some((x) => x.tag === 4));
    const win4 = idx((t) => t.rings.some((x) => x.tag === 4 && x.state === 'success'));
    const decided = idx((t) => t.v > 0);
    assert.ok(fail2 >= 0 && spawn4 > fail2 && win4 > spawn4 && decided > win4, `the chain ran on after node 2 failed and decided at its END (frames: node 2 fail ${fail2}, node 4 spawn ${spawn4}, node 4 success ${win4}, verdict ${decided})`);
    // the same moments as MODEL TICKS: node 2 (spawned on 21) times out — APPEAR 11 + its 50-tick window — and FAILS on 82;
    // node 2's FAIL keeps a child alive until 104, so node 4 waits its full delay: 40 ticks after node 3's spawn (51) = 91;
    // node 4 is hit on 103, notifies on 129, and only then (tick 130) does the chain decide: the last pending tick is 129
    const ticks = {
      spawn2: firstTick(trace, (t) => t.rings.some((x) => x.tag === 2)),
      spawn3: firstTick(trace, (t) => t.rings.some((x) => x.tag === 3)),
      fail2: trace[fail2].frm,
      spawn4: trace[spawn4].frm,
      win4: trace[win4].frm,
      lastPending: lastPendingTick(trace),
    };
    const everyTick = checkChainTicks(trace, ticks, { spawn2: 21, spawn3: 51, fail2: 82, spawn4: 91, win4: 103, lastPending: 129 }, 'rop6-qt-tabrush-loss');
    assert.deepEqual(errs, [], 'no page errors on the chain loss path');
    return { coverage: { maps: [], endings: [], features: ['rop6-qt-tabrush-loss'] }, cross: path1.slice(-3), frames: trace.length, order: { fail2, spawn4, win4, decided }, ticks, everyTick };
  },
};

export const cases = [
  rop6QtTabWin,
  rop6QtTabLoss,
  rop6QtTabHeldAcrossPark,
  rop6QtTabRushWin,
  rop6QtTabRushLoss,
  rop6QtTabWinLandscape,
  rop6QtTabRushWinLandscape,
];
