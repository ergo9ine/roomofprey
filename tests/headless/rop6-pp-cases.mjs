/** RoP6 (회색도시 2) P6-PP production phone cases: QA1 B1-B4/M1-M6 by touch.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-pp-cases.mjs node scripts/qa-headless.mjs --filter rop6-pp- --workers 1
 *
 *  Rules honored: node `assert` + the Playwright page API only; every player
 *  leg is production mode (?game=6, NO ?inspect=1) driven by a REAL
 *  touchscreen gesture (hasTouch profile) or a real mouse on the desktop
 *  case. Observation (canvas dataset + sampled pixels) never drives, except
 *  three explicitly labelled harness-only legs (inspect context): the
 *  save-mint (the 2013 continue path needs a pre-existing save, exactly
 *  like QA1), the hub-screen QA-entry opens (the sub-screen twins hide
 *  behind device gates on every reachable save — CC/CI's sanctioned
 *  shell entries), and the menu-modes play entry (the shell episode verb
 *  + playEntry, like the mint). In all three, every TAP, DRAG and CLOSE
 *  is a real touchscreen gesture; the shell box is hidden (production
 *  CSS hides it) while the QA verbs stay callable.
 *  Evidence is structured NUMBERS only (dataset records + ink counts).
 */
import assert from 'node:assert/strict';
import { createToucher, tapCountedMergePop } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop6SaveSlotView } from '../../src/packs/rop6/core/save.js';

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

// [p6-TK] The game now ticks at the guest's fixed 30 fps (it used to tick once per 60 Hz rAF), so every
// frame-counted wait — op120 delays, fades, transitions, record holds, the gaps between script continuations —
// takes up to 2x the real time it did. Every tap/drag below waits a SETTLE before the oracle is read; a settle
// that used to cover N guest frames needs 2x the milliseconds, or a `delay then select` (3010: op120 8 = 0.3 s)
// ends mid-settle and the next blind tap answers the freshly opened choice, and a frontier drain reads a gap
// between continuations as "quiet". This is the one knob (tapDesign / cdpDrag settles, the continue-walk wall
// clock and the walk cases' budgets). No assertion changed.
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
    let lit = 0, changed = 0, sampled = 0;
    const prev = window.__ppprev;
    const cur = new Uint8Array(Math.ceil(data.length / 64));
    let j = 0;
    for (let i = 0; i < data.length; i += 16, j += 1) {
      sampled += 1;
      const v = (data[i] + data[i + 1] + data[i + 2]) | 0;
      if (v > 30) lit += 1;
      cur[j] = v > 255 ? 255 : v;
      if (prev && prev.length === cur.length && prev[j] !== cur[j]) changed += 1;
    }
    window.__ppprev = cur;
    return { lit, changed, sampled, first: !prev };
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
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-DP] PH-15: the LOGICAL (CSS) size the host maps taps by — the backing store is
    // now css x min(dpr, 2), so c.width is no longer the CSS width on a 3x phone.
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
    void c; // [p6-DP] PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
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

// ---------------------------------------------------------------------------
// [p6-QX] THE QUICK-TIME HANDS (THEATER rules, .analysis/rop6/audit/QX1-qte-fidelity.md). The page feeds every
// touch AS IT HAPPENS (one parser edge per event, read by the next 30 fps guest tick), so each hand below is the
// gesture a phone player makes, paced by what the page publishes — never by a replay at the lift:
// - qxSlideTrace: the slide is a checkpoint chain struck in key order (one node a frame, r = 110 design px); the
//   finger goes down on the first published node and drags to the next one only once the page shows the previous
//   one struck — a player following the drawn dots (rop6QteSlide, design units).
// - qxHold: the release fills on every frame the finger is PRESSED inside the circle (IsTouchPressed polled per
//   frame) and its clock stands meanwhile: the finger stays down until the element leaves CURRENT.
// - qxRush: the rush fills on each frame's touch-DOWN inside the circle, within a time limit of the op's first
//   operand in frames: quick taps (one every ~3 guest frames) until the element leaves CURRENT.
// ---------------------------------------------------------------------------
const QX_SLOW = 2; // the 30-fps guest knob (P6-TK's TK_SLOW): waits that cover guest frames double in wall time
const qxSlideOf = (raw) => {
  const m = /^i(\d+)\/(\d+):sub(-?\d+):(\w+):t(-?\d+)\.(\d+)\/(\d+):g([^|]*)\|(.*)$/.exec(String(raw || ''));
  if (!m) return null;
  const nodes = m[9] ? m[9].split(';').map((t) => { const [x, y, r, role] = t.split(','); return { x: +x, y: +y, r: +r, role }; }) : [];
  return { struck: +m[1], n: +m[2], sub: +m[3], state: m[4], timer: +m[5], cut: +m[6], budget: +m[7], chain: nodes.filter((p) => p.role !== 'idle') };
};
const qxFillOf = (raw) => {
  const m = /^(rush|release):(\w+):bar(-?\d+):left(-?\d+|-)\/(\d+):c(-?[\d.]+),(-?[\d.]+),(-?[\d.]+|-):held(\d+):frz(\d+)$/.exec(String(raw || ''));
  return m ? { kind: m[1], state: m[2], bar: +m[3], left: m[4] === '-' ? null : +m[4], budget: +m[5], x: +m[6], y: +m[7], r: m[8] === '-' ? null : +m[8], held: +m[9] } : null;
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
async function qxHold(page) {
  const cdp = await page.context().newCDPSession(page);
  const f0 = qxFillOf((await oracle(page)).ds.rop6QteFill);
  const [c] = await qxCss(page, [[f0 ? f0.x : 640, f0 ? f0.y : 384]]);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
  const t0 = Date.now();
  let f = f0;
  for (; Date.now() - t0 < 20000 * QX_SLOW;) {
    f = qxFillOf((await oracle(page)).ds.rop6QteFill);
    if (!f || f.state === 'success' || f.state === 'fail') break;
    await page.waitForTimeout(60);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  return { state: f ? f.state : 'gone', bar: f ? f.bar : null, held: f ? f.held : null, ms: Date.now() - t0 };
}
async function qxRush(page) {
  const cdp = await page.context().newCDPSession(page);
  const f0 = qxFillOf((await oracle(page)).ds.rop6QteFill);
  const [c] = await qxCss(page, [[f0 ? f0.x : 640, f0 ? f0.y : 384]]);
  const t0 = Date.now();
  let f = f0;
  let taps = 0;
  for (; Date.now() - t0 < 20000 * QX_SLOW;) {
    f = qxFillOf((await oracle(page)).ds.rop6QteFill);
    if (!f || f.state === 'success' || f.state === 'fail') break;
    if (f.state === 'current') {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 1 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      taps += 1;
    }
    await page.waitForTimeout(90);
  }
  await cdp.detach().catch(() => {});
  return { state: f ? f.state : 'gone', bar: f ? f.bar : null, taps, ms: Date.now() - t0 };
}
// [p6-QX2 MF2] A recorded hand WON iff a slide struck every checkpoint of its chain or a rush/release element left
// CURRENT for SUCCESS. Each hand waits for the element to leave CURRENT, so a terminal state other than 'success'
// (or a short strike count) means the gesture did not win. `hands` are `kind@block:{json}` strings (continueWalk's
// out.qx, the wall drain's qxHands). Returns the parsed receipts.
function qxHandsWon(hands, where) {
  const parsed = [];
  for (const h of hands) {
    const at = h.indexOf('@');
    const colon = h.indexOf(':', at + 1);
    const kind = h.slice(0, at);
    const block = h.slice(at + 1, colon);
    const g = JSON.parse(h.slice(colon + 1));
    parsed.push({ kind, block, ...g });
    if (kind === 'slide') assert.equal(g.struck, g.chain, `${where}: slide@${block} struck its whole chain (${g.struck}/${g.chain})`);
    else assert.equal(g.state, 'success', `${where}: ${kind}@${block} left CURRENT for SUCCESS (state ${g.state}, bar ${g.bar})`);
  }
  return parsed;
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

/** [P6-G05] Seed episode 0 cleared on the boot gameSwitch before hub entry,
 *  exactly as rop6-cases.mjs `desktop/rop6-tm-author-play` does: the hub's
 *  MainMenu gate reads T5 theatre_onoff, so the offline lobby/status carry
 *  (episode_cleared=1,0,...) sets mistCount > 0 and shows the anchored twin
 *  m_pnlTouch_MistTheaterBtn. Opt-in: only the theater case asks for it. */
async function seedOfflineClearedEpisode(page) {
  await page.evaluate(() => {
    const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
    if (gs) {
      const cleared64 = [1, ...new Array(63).fill(0)].join(',');
      gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
    }
  });
}

/** Fresh boot -> title -> ScreenRate -> hub (production, caller input). */
async function driveToHub(page, base, input, { seedClearedEpisode = false } = {}) {
  await bootFresh(page, base, '');
  if (seedClearedEpisode) await seedOfflineClearedEpisode(page);
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
    s = await oracle(page);
  }
  if (s.ds.rop6State === 'mainmenu') await dismissEntryGuide(page, 'mainmenu');
  return s;
}

/** HARNESS-ONLY hub drive (inspect context): the hub sub-screen twins hide
 *  behind device gates on every reachable save, so the sub-screen cases
 *  open through the sanctioned QA entries (shell._rop6Collection.open /
 *  shell._rop6Hub.openScreen — the same entries CC/CI prove against) and
 *  then tap + close by REAL touch. The shell BOX is hidden (production
 *  CSS hides it; in portrait it would cover the canvas) while the QA
 *  verbs stay callable. Observation never drives. */
async function driveToHubInspect(page, base) {
  await page.goto(base + '/?game=6&inspect=1', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  await bootFresh(page, base, '&inspect=1');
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
  return s;
}

/** Open a hub sub-screen through its QA entry (harness-only, see above);
 *  re-invokes until mounted (CC's pattern: the form streams in behind). */
async function openHubScreen(page, name, want) {
  const opened = await poll(page, async () => {
    await page.evaluate((n) => {
      const sh = document.getElementById('rop6-shell');
      if (n === 'collection') sh._rop6Collection.open();
      else sh._rop6Hub.openScreen(n);
    }, name);
    const v = await oracle(page);
    const ok = want ? String(v.ds.rop6MainmenuScreen || '').indexOf(want) === 0 : !!v.ds.rop6MainmenuScreen;
    return ok ? { ok: true, value: v } : { ok: false, detail: 'screen=' + (v.ds.rop6MainmenuScreen || '-') };
  }, 25000, 'open ' + name);
  if (name === 'collection') await dismissEntryGuide(page, 'collection');
  if (name === 'character') await dismissEntryGuide(page, 'costume');
  return opened;
}

/** HARNESS-ONLY play entry (inspect context): the shell episode verb +
 *  playEntry, exactly like the save-mint. Every later tap is real touch.
 *  The episode entry guide is dismissed between the episode entry and
 *  the scripted follow-up calls. */
async function enterPlayInspect(page) {
  const enteredHub = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Hub.tap(247, 340);
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(enteredHub.ok, true, 'harness enters the episode screen through the shell');
  await dismissEntryGuide(page, 'episode');
  const entered = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Episode.tapEpisodeEntry('new');
      sh._rop6Hub.playEntry();
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, 'harness enters play through the shell');
  await page.waitForTimeout(800);
}

/** HARNESS-ONLY save mint (inspect leg, like QA1): plays the 2013 scene and
 *  earns the real map-3 autosave that follows it ([p6-RS]) through the
 *  engine's own save path, then the caller transplants the bytes into a
 *  fresh production boot. Never player proof. */
export async function mintSave2013(page, base) {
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
  s = await oracle(page);
  if (s.ds.rop6State === 'mainmenu') await dismissEntryGuide(page, 'mainmenu');
  await enterPlayInspect(page);
  // [p6-RS] mint the MAP-3 autosave (3002's op114 after 2013's ChangeMap(3);
  // rop6Save names the chased block 3000), not 2013@1's: Continue now resumes
  // the SAVED MAP's band like the device (StartGame(0) skips the map arm
  // @0x1c8ea0, LoadDData restores Map+8 @0x1f0398, ShowField fires the band —
  // RS1-resume.md), so a 2013@1 save (Map+8 = 1) resumes at hub 2000 on map 1
  // (another walk). Band 3000 is exactly where this walk always continued
  // (2013 -> ChangeMap(3) -> 3000 -> 3010).
  for (let taps = 0; taps < 300; taps += 1) {
    s = await oracle(page);
    if ((s.ds.rop6Save || '') === 'saved:3000') break;
    await tapDesign(page, 640, 384, 'touch', 120, false);
  }
  const store = await page.evaluate(() => ({ save: localStorage.getItem('roomofprey6.save') }));
  assert.ok(store.save && store.save.length > 100, 'mint earns a real autosave');
  assert.equal(rop6SaveSlotView(JSON.parse(store.save)).map, 'AwAAAP////8=', '[p6-RS] the minted save is ON MAP 3 (D-tail Map leg [Map+8 = 3, Map+0xc = -1])'); // [P6-C09] D-record key
  return store.save;
}

const rop6PpB1PortraitEntry = {
  id: 'rop6-pp-b1-portrait-entry',
  title: 'P6-PP B1/M1/m1: fresh portrait player reaches the hub with NO rotate — canvas uncropped (box x=0), shell hidden, Decision works by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'b1'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await bootFresh(page, baseUrl, '');
    const b0 = await oracle(page);
    assert.equal(b0.box.x, 0, 'M1: portrait canvas not cropped (box x=0)');
    assert.equal(b0.shellDisplay, 'none', 'm1: debug shell hidden in production');
    const s = await driveToHub(page, baseUrl, 'touch');
    assert.equal(s.ds.rop6State, 'mainmenu', 'B1: Decision reaches the hub in portrait');
    assert.ok((s.ds.rop6Mainmenu || '').indexOf('hub:') === 0, 'hub mounted');
    assert.deepEqual(errs, [], 'no page errors on the fresh path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-b1-portrait-entry'] }, state: s.ds.rop6State, boxX: b0.box.x };
  },
};

const rop6PpB2EpisodeNewgame = {
  id: 'rop6-pp-b2-episode-newgame',
  title: 'P6-PP B2/M2: episode screen paints (changed>0) and entry-new starts New Game by touch — play at block 21000, zero throws',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'b2'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHub(page, baseUrl, 'touch');
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await pixels(page);
    await tapDesign(page, 247, 340, 'touch', 700);
    await dismissEntryGuide(page, 'episode');
    const s = await oracle(page);
    const px = await pixels(page);
    assert.equal(s.ds.rop6State, 'episode', 'episode screen opens');
    assert.ok(px.changed > 0, `M2: episode paints (changed=${px.changed})`);
    await tapDesign(page, 641, 361, 'touch', 900);
    const e = await oracle(page);
    assert.equal(e.ds.rop6State, 'play', 'B2: entry-new enters play by touch');
    assert.equal(e.ds.rop6Block, '21000', 'New Game starts at block 21000');
    assert.deepEqual(errs, [], 'B2: no throws on episode taps');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-b2-episode-newgame'] }, block: e.ds.rop6Block, changed: px.changed };
  },
};

const rop6PpB4OptionsRoundtrip = {
  id: 'rop6-pp-b4-options-roundtrip',
  title: 'P6-PP B4/H3: hub Options opens, taps route to tabs+rows (no softlock), Cancel backs out to the hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'b4'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHub(page, baseUrl, 'touch');
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await pixels(page);
    await tapDesign(page, 58, 100, 'touch', 600);
    let s = await oracle(page);
    const px = await pixels(page);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('options') === 0, 'options screen opens');
    assert.ok(px.changed > 0, `H3: options paints (changed=${px.changed})`);
    await tapDesign(page, 482, 43, 'touch', 400);
    s = await oracle(page);
    assert.ok((s.ds.rop6OptionsTap || '').indexOf('option-tab') >= 0, 'tab tap routes (no refusal)');
    await tapDesign(page, 640, 400, 'touch', 400);
    s = await oracle(page);
    assert.ok((s.ds.rop6OptionsTap || '').indexOf('option-row') >= 0, 'row tap routes');
    await tapDesign(page, 64, 53, 'touch', 400);
    s = await oracle(page);
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'B4: Cancel backs out, hub restored');
    assert.deepEqual(errs, [], 'no page errors on the options path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-b4-options-roundtrip'] }, restored: true };
  },
};

const rop6PpCellsSkipBacklog = {
  id: 'rop6-pp-cells-skip-backlog',
  title: 'P6-PP M5/H5: talk window cells by touch — backlog twin opens the log modal, close twin dismisses it, skip twin sets skip=1',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'm5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHub(page, baseUrl, 'touch');
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await tapDesign(page, 247, 340, 'touch', 700);
    await dismissEntryGuide(page, 'episode');
    await tapDesign(page, 641, 361, 'touch', 900);
    let s = await oracle(page);
    assert.equal(s.ds.rop6State, 'play', 'in play');
    for (let i = 0; i < 30; i += 1) {
      const w = await oracle(page);
      if (String(w.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
        await dismissEntryGuide(page, 'ingame');
        continue;
      }
      if ((w.ds.rop6Waits || '').indexOf('text') >= 0) break;
      await tapDesign(page, 640, 384, 'touch', 250);
    }
    let t0 = await oracle(page);
    for (let i = 0; i < 14 && (!t0.ds.rop6TalkHits || t0.ds.rop6TalkHits === 'none'); i += 1) {
      await tapDesign(page, 640, 384, 'touch', 300);
      t0 = await oracle(page);
    }
    const hits = t0.ds.rop6TalkHits || '';
    assert.ok(hits.indexOf('_pnlTSkip') >= 0 && hits.indexOf('_pnlTBacklog') >= 0, `talk twins published (${hits})`);
    const cells = parseHits(hits);
    const bl = cells.find((c) => /backlog/i.test(c.name));
    const sk = cells.find((c) => /skip/i.test(c.name));
    assert.ok(bl && sk, 'backlog + skip cells addressable');
    // [p6-VD] the twins exist only while the talk window is up. Block 21002 hides the window
    // between lines (op67 ShowPrintWindow) and then waits op121(1): ONE SECOND since F1
    // (SetDelayT @0x1b061c x1000; it was one tick), so a center tap of the loop above can leave
    // the twins tapped into that pause (first PP run: fire=tap:delay). Wait for the text wait.
    await poll(page, async () => {
      const w = await oracle(page);
      return (w.ds.rop6Waits || '').indexOf('text') >= 0 ? { ok: true, value: w } : { ok: false, detail: `waits=${w.ds.rop6Waits || ''}` };
    }, 20000, 'the talk window is up (text wait) before the backlog twin tap');
    // The backlog overlay is modal: open -> close by touch, then Skip.
    await tapDesign(page, bl.x + (bl.w >> 1), bl.y + (bl.h >> 1), 'touch', 450);
    let c1 = await oracle(page);
    assert.equal(c1.ds.rop6TalkTap || '', 'backlog', 'backlog twin routes (talkTap=backlog)');
    assert.ok((c1.ds.rop6Backlog || '').indexOf('open:') === 0, `backlog opens with loop lines (${c1.ds.rop6Backlog || ''})`);
    await tapDesign(page, 482 + (393 >> 1), 703 + (65 >> 1), 'touch', 450);
    c1 = await oracle(page);
    assert.equal(c1.ds.rop6Backlog || '', 'closed', 'close twin dismisses the modal');
    assert.ok((c1.ds.rop6Waits || '').indexOf('text') >= 0, 'talk resumes its text wait after close');
    await tapDesign(page, sk.x + (sk.w >> 1), sk.y + (sk.h >> 1), 'touch', 450);
    c1 = await oracle(page);
    assert.equal((c1.ds.rop6Talk || '').split(',')[0], '1', 'skip twin sets skip=1');
    assert.deepEqual(errs, [], 'no page errors on the talk path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-cells-skip-backlog'] }, backlog: true, skip: true };
  },
};

/** Title -> (screenrate type 1 + Decision) -> hub continue twin -> play (the
 *  continueWalk prelude, factored so the choice cases reuse it). */
async function continueFromTitle(page) {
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
  await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1: anchored continue twin (1019,151,261,88)
  s = await oracle(page);
  assert.equal(s.ds.rop6State, 'play', 'continue enters play');
  return s;
}

/** [P6-C03] Park on a live choice: poll until the oracle waits on `choice` and
 *  publishes `row0:` hits. Popups are answered by their first hit (or the
 *  centre); text/itempop/printpopup by a centre tap. */
async function parkOnChoice(page, timeoutMs) {
  return poll(page, async () => {
    const o = await oracle(page);
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      return { ok: false, detail: 'ingame entry guide' };
    }
    const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    if (w.indexOf('choice') >= 0 && String(o.ds.rop6ChoiceHits || '').indexOf('row0:') === 0) return { ok: true, value: o };
    const pop = o.ds.rop6Popup || '';
    if (pop && pop !== 'pending') {
      const ph = parseHits(o.ds.rop6PopupHits);
      const c = ph[0] ? { x: ph[0].x + (ph[0].w >> 1), y: ph[0].y + (ph[0].h >> 1) } : { x: 640, y: 384 };
      await tapDesign(page, c.x, c.y, 'touch', 300);
      return { ok: false, detail: `popup ${pop}` };
    }
    if (w.some((x) => ['text', 'itempop', 'printpopup'].includes(x))) {
      await tapDesign(page, 640, 384, 'touch', 300); // a centre tap is a MISS on Sel2 rows, so it can no longer answer
      return { ok: false, detail: `waits=${o.ds.rop6Waits}` };
    }
    return { ok: false, detail: `waits=${o.ds.rop6Waits} hits=${o.ds.rop6ChoiceHits || ''}` };
  }, timeoutMs, 'the select parks');
}

/** HARNESS-ONLY staging (dp-cases enterStaged): a fresh engine save at block N,
 *  then continue by touch. */
async function stagedPlay(page, base, block) {
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (N) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0);
    save.writeRoP6Save(localStorage, gs, new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] })), Date.now(), {});
  }, block);
  const b = await bootFresh(page, base);
  assert.ok((b.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (${b.ds.rop6Resume})`);
  const s = await continueFromTitle(page);
  assert.equal(s.ds.rop6Block, String(block), `play runs staged block ${block}`);
  return s;
}

/** Shared continue-walk: transplanted 2013 save, production taps. answerRow
 *  picks the 3010 branch. Returns the witnessed milestones. */
export async function continueWalk(page, base, saveBytes, answerRow) {
  const seen = [];
  const out = { choice: '', slideCleared: '', tabCleared: '', releaseCleared: '', popupClosed: '', loop: '', blocks: [] };
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, saveBytes);
  await bootFresh(page, base, '');
  await continueFromTitle(page);
  const T = createToucher(page, { base });
  const t0 = Date.now();
  let taps = 0;
  for (; taps < 600 && Date.now() - t0 < 5 * 60 * 1000 * TK_SLOW;) {
    const o = await oracle(page);
    assert.equal(o.ds.rop6State, 'play', 'walk stays in play');
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const block = o.ds.rop6Block || '?';
    if (seen[seen.length - 1] !== block) {
      seen.push(block);
      out.blocks = seen.slice();
      const nb = seen.length;
      if (nb >= 6 && seen[nb - 1] === seen[nb - 3] && seen[nb - 3] === seen[nb - 5]
        && seen[nb - 2] === seen[nb - 4] && seen[nb - 4] === seen[nb - 6]
        && seen[nb - 1] !== seen[nb - 2]) { out.loop = `${seen[nb - 2]}:${seen[nb - 1]}`; break; }
    }
    const pop = o.ds.rop6Popup || '';
    // P6-UI-11 keeps the completed band head quiet. A further centre tap
    // can select a different object before the planned investigation.
    if (block === '4000' && !waits.length && !pop && /^done:/.test(o.ds.rop6Play || '')) {
      // Hit rectangles are published on a real frontier touch. Probe a
      // verified empty spot rather than firing the object under the centre.
      await T.ensureCast([3, 4]);
      out.frontier = block;
      break;
    }
    if (pop && pop !== 'pending') {
      let ph = parseHits(o.ds.rop6PopupHits);
      if (!ph.length) { await tapDesign(page, 640, 384, 'touch', 300); taps += 1; ph = parseHits((await oracle(page)).ds.rop6PopupHits); }
      for (const hb of ph.slice(0, 4)) {
        await tapDesign(page, hb.x + (hb.w >> 1), hb.y + (hb.h >> 1), 'touch', 350); taps += 1;
        if (!((await oracle(page)).ds.rop6Popup || '')) { out.popupClosed = block; break; }
      }
      continue;
    }
    if (waits.indexOf('choice') >= 0) {
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 2, `choice rows published (${o.ds.rop6ChoiceHits || ''})`);
      const r = rows.find((x) => x.name === `row${answerRow}`) || rows[0];
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400);
      taps += 1;
      const a = await oracle(page);
      out.choice = `${block}:${a.ds.rop6Choice || ''}`;
      continue;
    }
    if (waits.indexOf('qte') >= 0) {
      const verdict = o.ds.rop6Verdict || '';
      const kind = (verdict.split(':')[1] || '').trim();
      if (kind === 'slide' || kind === 'release' || kind === 'rush') {
        // [p6-QX] the device gestures (THEATER, QX1): trace the published checkpoints / hold the circle / tap fast —
        // then wait out the element's result animation (the verdict lands after it) before the walk taps on.
        const g = kind === 'slide' ? await qxSlideTrace(page) : kind === 'release' ? await qxHold(page) : await qxRush(page);
        (out.qx = out.qx || []).push(`${kind}@${block}:${JSON.stringify(g)}`);
        taps += 1;
        const a = await poll(page, async () => {
          const v = await oracle(page);
          return (v.ds.rop6Waits || '').indexOf('qte') < 0 ? { ok: true, value: v } : { ok: false, detail: `${v.ds.rop6Verdict} ${v.ds.rop6QteFill || v.ds.rop6QteSlide || ''}` };
        }, 30000 * TK_SLOW, `${kind}@${block} resolves`);
        if (kind === 'slide') out.slideCleared = block;
        if (kind === 'release') out.releaseCleared = block;
        void a;
        continue;
      }
      if (kind === 'tab') {
        // At 3111 the 75px ring is centered at (640,460). The canvas
        // center is just outside. Follow the published current ring.
        const before = T.stats.taps;
        const result = await T.winQte({ kind });
        assert.ok(result.won && T.stats.taps > before, 'tab resolved after a ring tap');
        const after = await T.ds();
        assert.ok(after.rop6Cross.split('>').includes('verdict:qte:3016'), 'the 3111 tab takes its win branch');
        out.tabCleared = block;
        taps += T.stats.taps - before;
        continue;
      }
      await tapDesign(page, 640, 384, 'touch', 350);
      taps += 1;
      continue;
    }
    if (waits.indexOf('talent') >= 0 || waits.indexOf('minigame') >= 0) { out.park = `${waits.join('+')}:${block}`; break; }
    // Do not sweep arbitrary points while a fade or camera movement is
    // running. The next frame may contain an active ring or a field object.
    if (waits.includes('text') || waits.includes('mono')) {
      await tapDesign(page, 640, 384, 'touch', 85);
      taps += 1;
    } else {
      await page.waitForTimeout(100);
    }
  }
  out.taps = taps;
  return out;
}

const rop6PpRow1ReleaseMenu = {
  id: 'rop6-pp-row1-release-menu',
  title: 'P6-PP row-1 branch: choice row 1 -> 3012 slide + 3111 tab + 3016 release all won by touch, popup closed, frontier menu opens/5 modes/back/closes, toggle flips both ways',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'qte', 'menu'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const save = await mintSave2013(page, baseUrl);
    const out = await continueWalk(page, baseUrl, save, 1);
    assert.ok(out.choice.indexOf('1:hit') >= 0, `row 1 answered (${out.choice})`);
    assert.equal(out.slideCleared, '3012', '3012 slide won by a real drag');
    assert.equal(out.tabCleared, '3111', '3111 tab won by a tap on the live ring');
    assert.equal(out.releaseCleared, '3016', '3016 release won by hold-drags');
    // [p6-QX2 MF2] cleared-by-polling is not won (a LOSE clears the wait too, and 3015/3019 rejoin the same path):
    // 3012 -> 3013 -> 3101 slide win14/lose15, so 3014 is visited ONLY on the WIN (3014/3015 end in op73, neither
    // calls the other); 3016 -> 3103 release win18/lose19, so 3018 is visited ONLY on the WIN (3018/3019 end in
    // op72, neither calls the other). The hands' own receipts must show the wins too.
    assert.ok(out.blocks.includes('3014') && out.blocks.includes('3018'), `3012 slide WON to 3014 and 3016 release WON to 3018 (${out.blocks.join('>')})`);
    qxHandsWon((out.qx || []).filter((h) => h.indexOf('slide@') === 0 || h.indexOf('release@') === 0), 'row1');
    assert.equal(out.frontier, '4000', `walk reaches the completed map 4 band (loop=${out.loop || '-'} taps=${out.taps}; ${out.blocks.join('>')})`);
    // Frontier: HUD twins -> menu open -> all rows -> cancel strip -> toggle on/off.
    const f0 = await oracle(page);
    assert.equal(f0.ds.rop6Waits || '', '', 'frontier waits drain to empty');
    const hits = parseHits(f0.ds.rop6HudHits);
    assert.ok(hits.some((h) => h.name === '_pnlTMenuBut'), `menu twin published (${f0.ds.rop6HudHits || ''})`);
    const menuTwin = hits.find((h) => h.name === '_pnlTMenuBut');
    // The ItemBut twin (0,0,166,86) overlaps the menu twin's top (the walk
    // now picks items up en route): strike the menu twin's visible strip
    // below ItemBut's live bottom edge — the part a finger can see.
    const itemTwin = hits.find((h) => h.name === '_pnlTItemBut');
    const menuY = itemTwin ? ((itemTwin.y + itemTwin.h + menuTwin.y + menuTwin.h) >> 1) : (menuTwin.y + (menuTwin.h >> 1));
    await tapDesign(page, menuTwin.x + (menuTwin.w >> 1), menuY, 'touch', 500);
    let m1 = await oracle(page);
    assert.ok((m1.ds.rop6MenuScreen || '').indexOf('open') === 0, 'menu opens by twin tap');
    const mrows = parseHits(m1.ds.rop6MenuHits);
    assert.equal(mrows.filter((r) => r.name.indexOf('row') === 0).length, 5, 'five menu rows published');
    // Each row opens its submenu mode through AX's router; back out
    // through the Cancel y-sliver (row0's touch eats the band center).
    const mc = mrows.find((x) => x.name === 'cancel');
    assert.ok(mc, 'cancel band published');
    const cancelX = mc.x + (mc.w >> 1), cancelY = mc.y + 2;
    for (const r of mrows.filter((x) => x.name.indexOf('row') === 0)) {
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 350);
      let q = await oracle(page);
      for (let rt = 0; rt < 12 && /form-missing/.test(q.ds.rop6MenuRow || ''); rt += 1) {
        await page.waitForTimeout(500);
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 350);
        q = await oracle(page);
      }
      assert.ok(/:mode:/.test(q.ds.rop6MenuRow || ''), `row ${r.name} opens its mode (${q.ds.rop6MenuRow || ''})`);
      const modeDriver = String(q.ds.rop6MenuMode || '').split(':')[0];
      if (modeDriver === 'CollectionMenu') await dismissEntryGuide(page, 'collection');
      if (modeDriver === 'MissionMenu') await dismissEntryGuide(page, 'mission');
      await tapDesign(page, cancelX, cancelY, 'touch', 400);
      q = await oracle(page);
      assert.equal(q.ds.rop6MenuMode || '', '', `mode backs out to the rows (${r.name})`);
    }
    await tapDesign(page, cancelX, cancelY, 'touch', 400);
    m1 = await oracle(page);
    assert.equal(m1.ds.rop6MenuScreen || '', 'closed', 'menu closes by Cancel-strip tap');
    // Native IngameGame::OnConstruct @0x15e2fc publishes the item toggle twin
    // only while an item is armed (armedSlot >= 0 && armedItem >= 0): pick up
    // Map-4 item 1 (uid4 -> 4040), arm it through inventory USE, then verify
    // live toggle on -> off -> on.
    assert.ok(!hits.some((h) => h.name === '_pnlTItemTogOff' || h.name === '_pnlTItemTogOn'), 'item toggle hidden before arming');
    const camM = /^(\d+),(\d+)$/.exec(m1.ds.rop6FieldCam || '');
    const [cx4, cy4] = camM ? [+camM[1], +camM[2]] : [0, 0];
    const u4 = parseHits(m1.ds.rop6FieldHits || '').find((h) => h.name === 'uid4');
    assert.ok(u4 && u4.w > 0, `uid4 live rect published (${m1.ds.rop6FieldHits || ''})`);
    await tapDesign(page, u4.x + (u4.w >> 1) - cx4, u4.y + (u4.h >> 1) - cy4, 'touch', 500);
    let p4 = await oracle(page);
    assert.equal(p4.ds.rop6Fire || '', 'tap:field:4040', 'uid4 fires item-1 pickup');
    for (let dd = 0; dd < 40; dd += 1) {
      const dw = (p4.ds.rop6Waits || '').split(',').filter(Boolean);
      if (dw.length === 0) break;
      if (dw.length === 1 && dw[0] === 'delay') await page.waitForTimeout(250 * TK_SLOW);
      else await tapDesign(page, 640, 384, 'touch', 250);
      p4 = await oracle(page);
    }
    assert.equal(p4.ds.rop6Waits || '', '', 'item-1 pickup drains to empty');
    const itemBtn = await poll(page, async () => {
      const v = await oracle(page);
      const b = parseHits(v.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemBut');
      return b ? { ok: true, value: b } : { ok: false, detail: v.ds.rop6HudHits || 'none' };
    }, 10000 * TK_SLOW, 'ItemBut publishes after pickup');
    await tapDesign(page, itemBtn.x + (itemBtn.w >> 1), itemBtn.y + (itemBtn.h >> 1), 'touch', 500);
    let inv = await oracle(page);
    assert.ok((inv.ds.rop6Inven || '').startsWith('shown:'), `inven opens (${inv.ds.rop6Inven || ''})`);
    const s0 = parseHits(inv.ds.rop6InvenHits || '').find((h) => /^slot\di1$/.test(h.name));
    assert.ok(s0, `item-1 slot published (${inv.ds.rop6InvenHits || ''})`);
    await tapDesign(page, s0.x + (s0.w >> 1), s0.y + (s0.h >> 1), 'touch', 450);
    inv = await oracle(page);
    const useBtn = parseHits(inv.ds.rop6InvenHits || '').find((h) => /use/i.test(h.name));
    assert.ok(useBtn && useBtn.x >= 0, `USE twin published (${inv.ds.rop6InvenHits || ''})`);
    await tapDesign(page, useBtn.x + (useBtn.w >> 1), useBtn.y + (useBtn.h >> 1), 'touch', 500);
    inv = await oracle(page);
    assert.equal(inv.ds.rop6InvenTap || '', 'use:0:armed', 'USE arms item 1');
    assert.equal(inv.ds.rop6Inven || '', 'closed', 'USE closes inventory without disarming');
    const togOn0 = await poll(page, async () => {
      const v = await oracle(page);
      const t = parseHits(v.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemTogOn');
      return t ? { ok: true, value: t } : { ok: false, detail: v.ds.rop6HudHits || 'none' };
    }, 10000 * TK_SLOW, 'item toggle-on twin published when armed');
    await tapDesign(page, togOn0.x + (togOn0.w >> 1), togOn0.y + (togOn0.h >> 1), 'touch', 400);
    const togOff = await poll(page, async () => {
      const v = await oracle(page);
      const t = parseHits(v.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemTogOff');
      return t ? { ok: true, value: t } : { ok: false, detail: v.ds.rop6HudHits || 'none' };
    }, 10000 * TK_SLOW, 'toggle flips on->off live');
    await tapDesign(page, togOff.x + (togOff.w >> 1), togOff.y + (togOff.h >> 1), 'touch', 400);
    await poll(page, async () => {
      const v = await oracle(page);
      const t = parseHits(v.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemTogOn');
      return t ? { ok: true, value: t } : { ok: false, detail: v.ds.rop6HudHits || 'none' };
    }, 10000 * TK_SLOW, 'toggle flips off->on live');
    assert.deepEqual(errs, [], 'no page errors on the row-1 path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-row1-release-menu'] }, choice: out.choice, loop: out.loop, taps: out.taps };
  },
};

const rop6PpRow0Slide = {
  id: 'rop6-pp-row0-slide',
  title: 'P6-PP B3/M4 row 0: choice row 0 -> 3011 (the QA1 stop) and the slide is won by a real drag',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'b3'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const save = await mintSave2013(page, baseUrl);
    const out = await continueWalk(page, baseUrl, save, 0);
    assert.ok(out.choice.indexOf('0:hit') >= 0, `row 0 answered (${out.choice})`);
    assert.equal(out.slideCleared, '3011', 'B3: the 3011 slide is won by a real drag');
    assert.ok(out.blocks.indexOf('3014') >= 0, `verdict crosses to 3014 (${out.blocks.join('>')})`);
    qxHandsWon((out.qx || []).filter((h) => h.indexOf('slide@') === 0), 'row0'); // [p6-QX2 MF2] the receipt too, not just the crossing
    assert.deepEqual(errs, [], 'no page errors on the row-0 path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-row0-slide'] }, choice: out.choice, slide: out.slideCleared };
  },
};

async function advanceEntryText(page, base, desktop) {
  const T = createToucher(page, { base, desktop });
  const before = await poll(page, async () => {
    const ds = await T.ds();
    if (String(ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      return { ok: false, detail: 'ingame entry guide' };
    }
    return ds.rop6Waits?.includes('text') ? { ok: true, value: ds }
      : { ok: false, detail: `waits=${ds.rop6Waits} block=${ds.rop6Block}` };
  }, 120000, 'the first dialogue follows the opening narration and field load');
  // An early release completes the typewriter. Require an actual advance
  // from the next release, then check the visible dialogue changed.
  await T.advanceOnePrint(before);
  await poll(page, async () => {
    const ds = await T.ds();
    return ds.rop6Text !== before.rop6Text || ds.rop6Block !== before.rop6Block
      ? { ok: true, value: ds } : { ok: false, detail: ds.rop6TextTap };
  }, 5000, 'entry dialogue advances');
}

const rop6PpLandscapeEntry = {
  id: 'rop6-pp-landscape-entry',
  title: 'P6-PP landscape lane: fresh boot -> hub -> episode -> entry-new -> text advance, all by touch at 844x390',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'landscape', 'rop6', 'game6', 'pp'],
  contextOptions: { ...LANDSCAPE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHub(page, baseUrl, 'touch');
    assert.equal(h.ds.rop6State, 'mainmenu', 'landscape hub reached');
    await tapDesign(page, 247, 340, 'touch', 700);
    await dismissEntryGuide(page, 'episode');
    await tapDesign(page, 641, 361, 'touch', 900);
    const e = await oracle(page);
    assert.equal(e.ds.rop6State, 'play', 'landscape entry-new enters play');
    await advanceEntryText(page, baseUrl, false);
    assert.deepEqual(errs, [], 'no page errors on the landscape path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-landscape-entry'] }, state: e.ds.rop6State };
  },
};

const rop6PpDesktopEntry = {
  id: 'rop6-pp-desktop-entry',
  title: 'P6-PP desktop lane: fresh boot -> hub -> episode -> entry-new -> text advance, all by mouse at 1280x800',
  layer: 'browser-live',
  tags: ['desktop', 'mouse', 'rop6', 'game6', 'pp'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHub(page, baseUrl, 'mouse');
    assert.equal(h.ds.rop6State, 'mainmenu', 'desktop hub reached');
    await tapDesign(page, 247, 340, 'mouse', 700);
    await dismissEntryGuide(page, 'episode');
    await tapDesign(page, 641, 361, 'mouse', 900);
    const e = await oracle(page);
    assert.equal(e.ds.rop6State, 'play', 'desktop entry-new enters play');
    assert.equal(e.ds.rop6Block, '21000', 'desktop New Game at 21000');
    await advanceEntryText(page, baseUrl, true);
    assert.deepEqual(errs, [], 'no page errors on the desktop path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-desktop-entry'] }, block: e.ds.rop6Block };
  },
};

const rop6PpHubSummary = {
  id: 'rop6-pp-hub-summary',
  title: 'P6-PP hub summary: QA-entry open, tab0 + prev route by touch, Cancel backs out to the hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHubInspect(page, baseUrl);
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await openHubScreen(page, 'summary', 'summary');
    await tapDesign(page, 640, 384, 'touch', 500, false);
    let s = await oracle(page);
    if ((s.ds.rop6MainmenuScreen || '').indexOf('summary') !== 0) await openHubScreen(page, 'summary', 'summary');
    s = await oracle(page);
    const cells = parseHits(s.ds.rop6SummaryHits || '');
    const tab0 = cells.find((c) => c.name === 'tab0');
    const prev = cells.find((c) => c.name === 'prev');
    const cancel = cells.find((c) => c.name === 'cancel');
    assert.ok(tab0 && prev && cancel, `summary hits published (${s.ds.rop6SummaryHits || ''})`);
    await tapDesign(page, tab0.x + (tab0.w >> 1), tab0.y + (tab0.h >> 1), 'touch', 500, false);
    s = await oracle(page);
    assert.equal(s.ds.rop6SummaryTap || '', 'tab0', 'tab0 tap routes (fresh tabCount=1)');
    await tapDesign(page, prev.x + (prev.w >> 1), prev.y + (prev.h >> 1), 'touch', 500, false);
    s = await oracle(page);
    assert.equal(s.ds.rop6SummaryTap || '', 'prev', 'prev tap routes');
    await tapDesign(page, cancel.x + (cancel.w >> 1), cancel.y + (cancel.h >> 1), 'touch', 500, false);
    s = await oracle(page);
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'Cancel backs out, hub restored');
    assert.deepEqual(errs, [], 'no page errors on the summary path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-hub-summary'] }, restored: true };
  },
};

const rop6PpHubCollection = {
  id: 'rop6-pp-hub-collection',
  title: 'P6-PP hub collection: QA-entry open, sound-rail + row + cancel route by touch (CC cells), hub restored',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHubInspect(page, baseUrl);
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await openHubScreen(page, 'collection', 'collection:mounted');
    // Form 21 anchoring (ROP6_COLLECTION_MODES): the mode rail is on the LEFT (x 158..378);
    // the sound button {158,390,220,104} centres at (268,442) — the old right-side rail point is gone.
    await tapDesign(page, 268, 442, 'touch', 600, false);
    let s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6CollectionTap ? { ok: true, value: v } : { ok: false, detail: 'no-tap-yet' };
    }, 8000, 'collection mode tap lands');
    assert.equal(s.ds.rop6CollectionTap, 'mode:3', 'sound rail routes to mode 3');
    await tapDesign(page, 29, 209, 'touch', 600, false);
    s = await oracle(page);
    assert.ok(/^(row|none)/.test(String(s.ds.rop6CollectionTap || '')), `row tap routes (${s.ds.rop6CollectionTap || ''})`);
    await tapDesign(page, 10, 10, 'touch', 600, false);
    s = await oracle(page);
    assert.ok(/^cancel/.test(String(s.ds.rop6CollectionTap || '')), `cancel routes (${s.ds.rop6CollectionTap || ''})`);
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'cancel backs out, hub restored');
    assert.deepEqual(errs, [], 'no page errors on the collection path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-hub-collection'] }, restored: true };
  },
};

async function runHubCharacter(ctx) {
  const { page, baseUrl } = ctx;
  await installAssets6Shim(page);
  const errs = collectErrors(page);
  const h = await driveToHubInspect(page, baseUrl);
  assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
  await openHubScreen(page, 'character', 'character');
  await tapDesign(page, 640, 384, 'touch', 500, false);
  let s = await oracle(page);
  if ((s.ds.rop6MainmenuScreen || '').indexOf('character') !== 0) await openHubScreen(page, 'character', 'character');
  s = await oracle(page);
  const bands = parseHits(s.ds.rop6CostumeHits || '').filter((c) => c.name !== 'cancel' && c.w > 0);
  assert.ok(bands.length > 0, `costume bands published (${s.ds.rop6CostumeHits || ''})`);
  await tapDesign(page, bands[0].x + (bands[0].w >> 1), bands[0].y + (bands[0].h >> 1), 'touch', 500, false);
  s = await oracle(page);
  assert.ok(/:/.test(String(s.ds.rop6CostumeTap || '')), `band tap routes (${s.ds.rop6CostumeTap || ''})`);
  await tapDesign(page, 64, 53, 'touch', 500, false);
  s = await oracle(page);
  assert.equal(s.ds.rop6MainmenuScreen || '', '', 'cancel backs out, hub restored');
  assert.deepEqual(errs, [], 'no page errors on the character path');
  return { coverage: { maps: [], endings: [], features: ['rop6-pp-hub-character'] }, restored: true };
}

const rop6PpHubCharacter = {
  id: 'rop6-pp-hub-character',
  title: 'P6-PP hub character (portrait): QA-entry open, band tap routes, cancel @10976 backs out to the hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: runHubCharacter,
};

const rop6PpHubCharacterLandscape = {
  id: 'rop6-pp-hub-character-landscape',
  title: 'P6-PP hub character (landscape): QA-entry open, band tap routes, cancel backs out to the hub',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'landscape', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...LANDSCAPE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: runHubCharacter,
};

const rop6PpHubEvent = {
  id: 'rop6-pp-hub-event',
  title: 'P6-PP hub event: QA-entry open, live Form 41 mount handles slot tap and closes via CloseBtn, hub restored',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHubInspect(page, baseUrl);
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await openHubScreen(page, 'event', 'event');
    await poll(page, async () => {
      const cur = await oracle(page);
      const ready = String(cur.ds.rop6Forms || '').split(',').includes('40:r');
      return cur.ds.rop6MainmenuScreen === 'event:mounted' || (cur.ds.rop6MainmenuScreen === 'event:pending' && ready)
        ? { ok: true, value: cur }
        : { ok: false, detail: `screen=${cur.ds.rop6MainmenuScreen || '-'} forms=${cur.ds.rop6Forms || '-'}` };
    }, 30000, 'PG6-09 Form 41 upgrades to mounted/ready');
    await tapDesign(page, 640, 384, 'touch', 500, false);
    const s = await oracle(page);
    assert.equal(s.ds.rop6EventTap || '', 'event-slot', 'PG6-09 live Form 41 BannerSlot0 routes without closing');
    assert.ok(/^event(:mounted|:pending)?$/.test(s.ds.rop6MainmenuScreen || ''), `slot tap keeps EventPopup open (${s.ds.rop6MainmenuScreen || '-'})`);
    const closeBtn = parseHits(s.ds.rop6EventHits || '').find((x) => x.name === 'm_pnlTouch_CloseBtn');
    assert.ok(closeBtn, `m_pnlTouch_CloseBtn published (${s.ds.rop6EventHits || '-'})`);
    await tapDesign(page, closeBtn.x + (closeBtn.w >> 1), closeBtn.y + (closeBtn.h >> 1), 'touch', 500, false);
    const c = await oracle(page);
    assert.equal(c.ds.rop6EventTap || '', 'event-close', 'CloseBtn dismisses mounted EventPopup');
    assert.equal(c.ds.rop6MainmenuScreen || '', '', 'dismiss restores the hub');
    assert.deepEqual(errs, [], 'no page errors on the event path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-hub-event'] }, restored: true };
  },
};

const rop6PpMenuModes = {
  id: 'rop6-pp-menu-modes',
  title: 'P6-PP in-game menu: harness play entry, skip walk to the frontier, HUD menu opens, 5 modes tap + drag + back out, menu closes',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'menu'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const h = await driveToHubInspect(page, baseUrl);
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await enterPlayInspect(page);
    let s = await oracle(page);
    assert.equal(s.ds.rop6State, 'play', 'in play');
    let talkHits = '';
    for (let i = 0; i < 30; i += 1) {
      const w = await oracle(page);
      if (String(w.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
        await dismissEntryGuide(page, 'ingame');
        continue;
      }
      if (w.ds.rop6TalkHits && w.ds.rop6TalkHits !== 'none') { talkHits = w.ds.rop6TalkHits; break; }
      await tapDesign(page, 640, 384, 'touch', 250, false);
    }
    const skip = parseHits(talkHits).find((c) => /skip/i.test(c.name));
    assert.ok(skip, `skip twin published (${talkHits})`);
    await tapDesign(page, skip.x + (skip.w >> 1), skip.y + (skip.h >> 1), 'touch', 400, false);
    let menuOpen = false;
    for (let i = 0; i < 250 && !menuOpen; i += 1) {
      s = await oracle(page);
      assert.equal(s.ds.rop6State, 'play', 'walk stays in play');
      if ((s.ds.rop6MenuScreen || '').indexOf('open:') === 0) { menuOpen = true; break; }
      if (String(s.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
        await dismissEntryGuide(page, 'ingame');
        continue;
      }
      const waits = s.ds.rop6Waits || '';
      if (waits.indexOf('choice') >= 0) {
        const rows = parseHits(s.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
        if (rows[0]) await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 'touch', 300, false);
        else await tapDesign(page, 640, 384, 'touch', 250, false);
      } else if (waits.indexOf('text') >= 0) {
        await tapDesign(page, 640, 384, 'touch', 150, false);
      } else {
        const hud = parseHits(s.ds.rop6HudHits || '');
        const menu = hud.find((x) => /menu/i.test(x.name)) || hud[0];
        if (menu && menu.w > 0) await tapDesign(page, menu.x + (menu.w >> 1), menu.y + (menu.h >> 1), 'touch', 350, false);
        else await tapDesign(page, 60, 60, 'touch', 350, false);
        s = await oracle(page);
        if ((s.ds.rop6MenuScreen || '').indexOf('open:') === 0) { menuOpen = true; break; }
      }
    }
    assert.equal(menuOpen, true, 'HUD menu twin opens the menu by touch');
    const drivers = [];
    for (let row = 0; row < 5; row += 1) {
      s = await oracle(page);
      const r = parseHits(s.ds.rop6MenuHits || '').find((c) => c.name === `row${row}`);
      assert.ok(r, `menu row ${row} published`);
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
      s = await oracle(page);
      for (let rt = 0; rt < 24 && /form-missing/.test(String(s.ds.rop6MenuRow || '')); rt += 1) {
        await page.waitForTimeout(500);
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400, false);
        s = await oracle(page);
      }
      assert.ok(/:mode:/.test(String(s.ds.rop6MenuRow || '')), `row ${row} opens its mode (${s.ds.rop6MenuRow || ''})`);
      const driver = String(s.ds.rop6MenuMode || '').split(':')[0];
      drivers.push(driver);
      if (driver === 'CollectionMenu') await dismissEntryGuide(page, 'collection');
      if (driver === 'MissionMenu') {
        await dismissEntryGuide(page, 'mission');
        await cdpDrag(page, 640, 600, 640, 300, 12);
        s = await oracle(page);
        assert.ok(/^scroll:/.test(String(s.ds.rop6MenuModeTap || '')), `mission drag scrolls (${s.ds.rop6MenuModeTap || ''})`);
      } else {
        let pt = [640, 384];
        if (driver === 'SummaryMenu') {
          const t0 = parseHits(s.ds.rop6MenuModeHits || '').find((c) => c.name === 'tab0');
          if (t0) pt = [t0.x + (t0.w >> 1), t0.y + (t0.h >> 1)];
        } else if (driver === 'CharacterMenu') {
          const b0 = parseHits(s.ds.rop6MenuModeHits || '').find((c) => c.name !== 'cancel' && c.w > 0);
          if (b0) pt = [b0.x + (b0.w >> 1), b0.y + (b0.h >> 1)];
        } else if (driver === 'CollectionMenu') { pt = [268, 442]; } else if (driver === 'OptionMenu') { pt = [482, 43]; } // Form 21: collection mode rail is LEFT-anchored (sound {158,390,220,104} centre)
        await tapDesign(page, pt[0], pt[1], 'touch', 500, false);
        s = await oracle(page);
        assert.ok(s.ds.rop6MenuModeTap || s.ds.rop6MenuModeRefused, `${driver} tap routes (${s.ds.rop6MenuModeTap || s.ds.rop6MenuModeRefused || ''})`);
      }
      await tapDesign(page, 60, 2, 'touch', 500, false);
      s = await oracle(page);
      assert.equal(s.ds.rop6MenuMode || '', '', `${driver} backs out to the rows`);
    }
    assert.deepEqual(drivers, ['MissionMenu', 'SummaryMenu', 'CharacterMenu', 'CollectionMenu', 'OptionMenu'], 'rows open modes 0-4 in order');
    for (let ct = 0; ct < 3 && (s.ds.rop6MenuScreen || '') !== 'closed'; ct += 1) {
      await tapDesign(page, 60, 2, 'touch', 500, false);
      s = await oracle(page);
    }
    assert.equal(s.ds.rop6MenuScreen || '', 'closed', 'menu closes by Cancel-strip tap');
    assert.deepEqual(errs, [], 'no page errors on the menu path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-menu-modes'] }, drivers };
  },
};

const rop6PpShopTheater = {
  id: 'rop6-pp-shop-theater',
  title: 'P6-PP shop vs theater: deep-shop point mounts the shop, theater twin enters theater:43 once forms 43-56 stream in',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'hub'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    let h = await driveToHub(page, baseUrl, 'touch', { seedClearedEpisode: true });
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
    await tapDesign(page, 250, 570, 'touch', 700);
    let s = await oracle(page);
    assert.equal(s.ds.rop6MainmenuHit || '', 'shop', 'deep-shop point hits the shop twin');
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('shop:') === 0, `shop mounts (${s.ds.rop6MainmenuScreen || ''})`);
    h = await driveToHub(page, baseUrl, 'touch', { seedClearedEpisode: true });
    assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached again');
    const t0 = Date.now();
    let entered = '';
    for (let i = 0; i < 45; i += 1) {
      // [p6-VPF] F1: the mist-theater twin rides ANCHORED (704,396,551,99);
      // (300,446) is the stale authored point (hits nothing post-F1).
      await tapDesign(page, 979, 445, 'touch', 400);
      s = await oracle(page);
      entered = s.ds.rop6MainmenuScreen || '';
      if (entered.indexOf('theater:') === 0) break;
      await page.waitForTimeout(1500);
    }
    assert.ok(entered.indexOf('theater:') === 0, `theater twin enters once streamed (screen=${entered || '-'}, dt=${Date.now() - t0})`);
    assert.equal(s.ds.rop6MainmenuHit || '', 'theater', 'theater hit recorded');
    assert.deepEqual(errs, [], 'no page errors on the shop/theater path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-shop-theater'] }, theater: entered };
  },
};

const rop6PpWall4000Staging = {
  id: 'rop6-pp-wall-4000-staging',
  title: 'P6-PP 4000 wall to map 8 and on: maps 4-5 exit, USE item3 (517), 5028 QTE (519), 5010 chain (4 QTEs) to 6000, map-6 USE item4/item5 (16/12) to 7000, pan + rope chain (sw41) to 8000, 8021 roll (3195) won by finger to 8023, map-8 uid4/uid5/uid3 walked — all by live-rect touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'wall'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 720000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const save = await mintSave2013(page, baseUrl);
    const out = await continueWalk(page, baseUrl, save, 1);
    assert.equal(out.frontier, '4000', `walk reaches the completed map 4 band (loop=${out.loop || '-'} taps=${out.taps}; ${out.blocks.join('>')})`);
    const drainFrontier = async (pickRow) => {
      const noteCross = (ds) => { // [p6-HX] retain every cross entry while fresh (see crossSeen)
        for (const e of String((ds || {}).rop6Cross || '').split('>').filter(Boolean)) crossSeen.add(e);
      };
      const tickOf = (ds) => Number(String((ds || {}).rop6Tick || '').split('/')[0]) || 0;
      let quietAnchor = null;
      let f = await oracle(page);
      noteCross(f.ds);
      for (let dd = 0; dd < 180; dd += 1) {
        // [p6-FA] FA3 MF1: a held ShowField moment is a loading state, not quiet — wait it out, never tap it.
        // Bounded by this loop (180 polls, including reveal and advance taps); the loop's own budget is ROP6_FIELD_HOLD_FRAMES (600 ticks).
        // On the rope exit, 8000 is published on the cross tick before
        // its network and dialogue waits. The previous HUD is still stale.
        if (f.ds.rop6Hold || /^cross:/.test(f.ds.rop6Play || '')) {
          quietAnchor = null;
          await page.waitForTimeout(250 * TK_SLOW);
          f = await oracle(page);
          noteCross(f.ds);
          continue;
        }
        const dw = (f.ds.rop6Waits || '').split(',').filter(Boolean);
        wallTrace.push(`d${dd}:${f.ds.rop6Block || '?'}|${f.ds.rop6Waits || '-'}|${f.ds.rop6Play || ''}|${f.ds.rop6Fire || ''}|${f.ds.rop6Choice || ''}`); // [p6-VD] diagnostics
        // A live popup eats every tap first (modal overlay): strike its
        // dismiss rect, never the blind center (the 4120 itempop parks
        // forever under center taps — probe-verified). The drain only
        // ends with NO waits AND no live popup: the 4035 tail leaves an
        // OnlyText up with zero waits, which stranded every later tap
        // on stale keys until this leg dismissed it.
        const pop = f.ds.rop6Popup || '';
        // an empty sample is not quiet until play is done or the tick counter advances at least two on the same block
        if (dw.length === 0 && (!pop || pop === 'pending')) {
          if (/^done:/.test(f.ds.rop6Play || '')) return f;
          const block = f.ds.rop6Block || '';
          const tick = tickOf(f.ds);
          if (!quietAnchor || quietAnchor.block !== block || tick <= quietAnchor.tick) quietAnchor = { block, tick };
          else if (tick >= quietAnchor.tick + 2) return f;
          await page.waitForTimeout(40 * TK_SLOW);
          f = await oracle(page);
          noteCross(f.ds);
          continue;
        }
        quietAnchor = null;
        if (pop && pop !== 'pending') {
          const ph = parseHits(f.ds.rop6PopupHits || '');
          if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 'touch', 350);
          else await tapDesign(page, 640, 384, 'touch', 300);
        } else if (dw.includes('choice')) {
          const rows = parseHits(f.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
          const pick = rows[pickRow || 0] || rows[0];
          assert.ok(pick, 'choice rows published');
          answers.push(`${pick.name}@${f.ds.rop6Block || '?'}`);
          await tapDesign(page, pick.x + (pick.w >> 1), pick.y + (pick.h >> 1), 'touch', 400);
        } else if (dw.includes('qte')) {
          // The 4037 release quick-time is won by real hold-drags (the
          // row-1 pattern); every QTE sighting is recorded for the assert.
          const kind = ((f.ds.rop6Verdict || '').split(':')[1] || '').trim();
          const qblk = f.ds.rop6Block || '?';
          qteSeen.push(`${kind || '?'}@${qblk}`);
          if (qblk === '5017' && kind === 'timing' && !seen5017) {
            // [p6-HX] 5017 timing: EITHER leg parks a slide (bytes say win
            // 19 -> 5019, lose 120 -> 5120 — MC1 map-census section 10
            // INFO, re-proved headlessly per scenario; the old "win skips
            // the slide" comment mislabeled the fork). The load flake is
            // the TAP-THROUGH, not the leg: a down+up pair that lands
            // while the 5019/5120 slide is parked wins it (the slide
            // distance is refused, so the model wins on any lift) with no
            // slide sighting. So: poll for the judgeable window (device
            // state, bounded), let the next drain iteration tap once, and
            // name the fork outcome below from sightings x the verdict
            // crosses — never a silent pass.
            seen5017 = true;
            fork5017tap = await poll(page, async () => {
              const g = await oracle(page);
              const live = String(g.ds.rop6QteLive || '');
              const judgeable = live.indexOf('timing:') === 0 && live.indexOf(':win1:') >= 0;
              if ((g.ds.rop6Waits || '').indexOf('qte') < 0) return { ok: true, value: `resolved:${live || '-'}` };
              if (judgeable) return { ok: true, value: live };
              return { ok: false, detail: `live=${live || '-'} waits=${g.ds.rop6Waits || '-'}` };
            }, 30000, '5017 timing judgeable (rop6QteLive win1)');
            // [p6-INT6] merge: HX2's judgeable poll above supersedes HEAD's empirical 25 s wait-out
            // (the old "win skips the slide" comment mislabeled the fork — both legs park slides).
          } else if (kind === 'release' || kind === 'slide' || kind === 'rush') {
            // [p6-QX] the device gestures (QX1): hold the circle / trace the published checkpoints / tap fast, then let
            // the element's result animation run out before the drain taps on.
            // [p6-INT6] merge: HEAD's QX gestures kept (INT5-verified; hx's base predates QX, its cdpDrag legs are stale).
            const g = kind === 'slide' ? await qxSlideTrace(page) : kind === 'release' ? await qxHold(page) : await qxRush(page);
            qxHands.push(`${kind}@${qblk}:${JSON.stringify(g)}`);
            await poll(page, async () => {
              const v = await oracle(page);
              return (v.ds.rop6Waits || '').indexOf('qte') < 0 ? { ok: true, value: v } : { ok: false, detail: `${v.ds.rop6Verdict} ${v.ds.rop6QteFill || v.ds.rop6QteSlide || ''}` };
            }, 30000 * TK_SLOW, `${kind}@${qblk} resolves`);
          } else {
            await tapDesign(page, 640, 384, 'touch', 350);
          }
        } else if (dw.length === 1 && (dw[0] === 'delay' || dw[0] === 'obj')) {
          // a bare obj wait is an animation park and takes no input either
          // [p6-VD] a bare timed wait (op120 frames, op121 SECONDS since F1: SetDelayT @0x1b061c x1000)
          // takes no input, and F1 makes it ~30x longer, so the drain would fire ~30x more blind centre
          // taps into it. A centre tap (640,384) MISSES both Sel2 rows (y 175..259, 296..380); since P6-C03
          // a miss answers nothing (rop6Choice `miss:640,384`, CHOICE-04 — before, the host answered row 0).
          // Wait it out instead, like settleMotion does.
          await page.waitForTimeout(250 * TK_SLOW);
        } else {
          await tapDesign(page, 640, 384, 'touch', dw.includes('text') || dw.includes('mono') ? 100 : 220);
        }
        f = await oracle(page);
        noteCross(f.ds);
      }
      // the 180 batch is spent so the caller continues from this sample and this return is not a quiet verdict
      return f;
    };
    // R13 pan: published rects are FIELD-space, taps ride SCREEN-space
    // (field - cam). camOf reads the live cam from the SAME oracle as the
    // rects (single snapshot — consistent pair). Cam 0 = no-op.
    const camOf = (ds) => {
      const m = /^(\d+),(\d+)$/.exec(ds.rop6FieldCam || '');
      return m ? [+m[1], +m[2]] : [0, 0];
    };
    // Pan the target's field center on-screen by real drags (a player
    // pans to off-view triggers — map-8 uid5's center sits at field
    // 1328, off-canvas at cam 0). No-op when already on-screen or
    // set-pending (the residency path owns that). Drag left to see
    // right: fieldPan(down − up) shifts cam toward down − up.
    const panUidIntoView = async (uid) => {
      for (let i = 0; i < 6; i += 1) {
        const g = await oracle(page);
        const c = parseHits(g.ds.rop6FieldHits || '').find((h) => h.name === `uid${uid}`);
        if (!c || c.w <= 0) return;
        const [ccx, ccy] = camOf(g.ds);
        const sx = c.x + (c.w >> 1) - ccx;
        const sy = c.y + (c.h >> 1) - ccy;
        if (sx >= 0 && sx < 1280 && sy >= 0 && sy < 768) return;
        const dx = sx < 0 ? 1 : sx >= 1280 ? -1 : 0;
        const dy = sy < 0 ? 1 : sy >= 768 ? -1 : 0;
        await cdpDrag(page, 640 - dx * 260, 384 - dy * 260, 640 + dx * 260, 384 + dy * 260, 10);
      }
    };
    const uidCenter = async (uid) => {
      const f = await oracle(page);
      const c = parseHits(f.ds.rop6FieldHits || '').find((h) => h.name === `uid${uid}`);
      assert.ok(c && c.w > 0, `live rect for uid${uid} (${f.ds.rop6FieldHits || ''})`);
      const [cx, cy] = camOf(f.ds);
      return [c.x + (c.w >> 1) - cx, c.y + (c.h >> 1) - cy];
    };
    const qteSeen = [];
    const qxHands = []; // [p6-QX] the device gestures the drain made (kind@block:result)
    let seen5017 = false; // [p6-HX] was seen5017Lose: the tap takes EITHER leg (both park slides); the fork is named below
    let fork5017tap = ''; // [p6-HX] the device timing state the 5017 tap was driven from
    let fork5017 = null; // [p6-HX] the fork outcome, named by sightings x verdict crosses
    const crossSeen = new Set(); // [p6-HX] verdict crosses as they land (the live path is capped at 256 — RB — so a late read cannot prove the fork)
    const answers = [];
    const wallTrace = []; // [p6-VD] diagnostics: drain / hudQuiet steps (printed by the map-6 assertion)
    const openInven = async () => {
      const v0 = await refreshHud();
      const ib = parseHits(v0.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemBut');
      assert.ok(ib, 'ItemBut shows with items held');
      await tapDesign(page, ib.x + (ib.w >> 1), ib.y + (ib.h >> 1), 'touch', 500);
      const v1 = await oracle(page);
      assert.ok((v1.ds.rop6Inven || '').indexOf('shown:') === 0, `inven opens (${v1.ds.rop6Inven || ''})`);
      return v1;
    };
    let f = await drainFrontier();
    assert.equal(f.ds.rop6Waits || '', '', 'frontier waits drain to empty');
    // Map identity comes from the live cast (rop6Field is the boot record,
    // stale after ChangeMap): uid3+uid4 = map 4 (probe diag fieldNo=4).
    const cast0 = parseHits(f.ds.rop6FieldHits || '').map((h) => h.name);
    assert.ok(cast0.includes('uid3') && cast0.includes('uid4'), `map-4 cast live (${f.ds.rop6FieldHits || ''})`);
    // Exchange: two plain uid3 taps from the LIVE rect (both fire 4030
    // directly; 4021/4031 run interiorly and set bits 3,4 — probe-verified).
    for (let ex = 0; ex < 2; ex += 1) {
      const [ux, uy] = await uidCenter(3);
      await tapDesign(page, ux, uy, 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6Fire || '', 'tap:field:4030', `uid3 tap ${ex} fires the exchange (live rect)`);
      f = await drainFrontier();
    }
    // Pickups (skipped if already held — the walk sweep may have fired).
    const refreshHud = async () => {
      await tapDesign(page, 640, 30, 'touch', 200);
      return oracle(page);
    };
    const held = async () => {
      const v = await refreshHud();
      const hud = parseHits(v.ds.rop6HudHits || '');
      if (!hud.some((h) => h.name === '_pnlTItemBut')) return [];
      const ib = hud.find((h) => h.name === '_pnlTItemBut');
      await tapDesign(page, ib.x + (ib.w >> 1), ib.y + (ib.h >> 1), 'touch', 500);
      const w = await oracle(page);
      const items = parseHits(w.ds.rop6InvenHits || '').filter((h) => h.name.indexOf('slot') === 0).map((h) => h.name);
      const gg = parseHits(w.ds.rop6InvenHits || '').find((h) => h.name === '_sgGoGame');
      if (gg) {
        await tapDesign(page, gg.x + (gg.w >> 1), gg.y + (gg.h >> 1), 'touch', 400);
        const w2 = await oracle(page);
        assert.equal(w2.ds.rop6Inven || '', 'closed', 'inven closes by GoGame');
      }
      return items;
    };
    let slots = await held();
    if (!slots.some((n) => /i1$/.test(n))) {
      const [ux, uy] = await uidCenter(4);
      await tapDesign(page, ux, uy, 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6Fire || '', 'tap:field:4040', 'uid4 fires the item-1 pickup (live rect)');
      f = await drainFrontier();
      slots = await held();
    }
    assert.ok(slots.some((n) => /i1$/.test(n)), `item 1 held (${slots.join(',')})`);
    if (!slots.some((n) => /i2$/.test(n))) {
      // uid12 is a sprite: wait for set residency (live area replaces the
      // @set-pending mark once the prefetch lands), then tap it.
      let u12 = null;
      let u12Cam = [0, 0];
      for (let w12 = 0; w12 < 30; w12 += 1) {
        await tapDesign(page, 640, 30, 'touch', 200);
        const fh = await oracle(page);
        u12 = parseHits(fh.ds.rop6FieldHits || '').find((h) => h.name === 'uid12');
        if (u12 && u12.w > 0) { u12Cam = camOf(fh.ds); break; }
        u12 = null;
        await page.waitForTimeout(400);
      }
      assert.ok(u12, 'uid12 live area resolves after prefetch');
      // Field-space rect, screen-space tap (uidCenter's rule): field - cam.
      await tapDesign(page, u12.x + (u12.w >> 1) - u12Cam[0], u12.y + (u12.h >> 1) - u12Cam[1], 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6Fire || '', 'tap:field:4120', 'uid12 fires the item-2 pickup (live area)');
      f = await drainFrontier();
      slots = await held();
    }
    assert.ok(slots.some((n) => /i2$/.test(n)), `item 2 held (${slots.join(',')})`);
    await panUidIntoView(3);
    // Arm item 1 and spend it: select by live third, USE by live twin.
    f = await openInven();
    const s1 = parseHits(f.ds.rop6InvenHits || '').find((h) => /i1$/.test(h.name) && h.name.indexOf('slot') === 0);
    assert.ok(s1, `item-1 slot published (${f.ds.rop6InvenHits || ''})`);
    await tapDesign(page, s1.x + (s1.w >> 1), s1.y + (s1.h >> 1), 'touch', 450);
    f = await oracle(page);
    const selSlot = Number((s1.name.match(/^slot(\d+)i1$/) || [])[1]);
    assert.equal(f.ds.rop6InvenTap || '', `select:${selSlot}`, 'slot tap selects item 1');
    const use = parseHits(f.ds.rop6InvenHits || '').find((h) => /use/i.test(h.name));
    assert.ok(use, 'USE twin publishes for the selected slot');
    assert.equal(use.x, 327, `[P6-C18] USE twin on-screen at anchored x=327 (${use.name}@${use.x},${use.y})`);
    await tapDesign(page, use.x + (use.w >> 1), use.y + (use.h >> 1), 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6InvenTap || '', `use:${selSlot}:armed`, 'USE tap arms item 1');
    assert.equal(f.ds.rop6Inven || '', 'closed', 'USE script -1 closes without disarming');

    // uid3 with item 1 armed: fires the 4030 band head; 4035 runs
    // interiorly (item 1 consumed — probe-verified slots [2]).
    const [ax, ay] = await uidCenter(3);
    await tapDesign(page, ax, ay, 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6Fire || '', 'tap:field:4030', 'armed uid3 tap fires the 4030 band head');
    f = await drainFrontier();
    assert.equal(f.ds.rop6Waits || '', '', '4035 chain drains to empty');
    slots = await held();
    assert.deepEqual(slots, ['slot0i2'], `item 1 spent, item 2 shifts to slot 0 (${slots.join(',')})`);
    // Arm item 2 (re-tapping selected slot 0 is a key no-op — probed —
    // so the USE result itself proves the selection), then uid3: the
    // 4030 band fires, 4036 -> 4037 release QTE (won by hold-drags)
    // -> 4039 run interiorly, back at the 4000 band head.
    await panUidIntoView(3);
    f = await openInven();
    const s2 = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === 'slot0i2');
    assert.ok(s2, `item-2 slot published (${f.ds.rop6InvenHits || ''})`);
    await tapDesign(page, s2.x + (s2.w >> 1), s2.y + (s2.h >> 1), 'touch', 450);
    f = await oracle(page);
    const use2 = parseHits(f.ds.rop6InvenHits || '').find((h) => /use/i.test(h.name));
    assert.ok(use2 && use2.x === 327, `[P6-C18] USE twin still on-screen at anchored x=327 for item 2 (${use2 && `${use2.x},${use2.y}`})`);
    await tapDesign(page, use2.x + (use2.w >> 1), use2.y + (use2.h >> 1), 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6InvenTap || '', 'use:0:armed', 'USE tap arms item 2 in slot 0');
    assert.equal(f.ds.rop6Inven || '', 'closed', 'USE closes without disarming');
    const [bx, by] = await uidCenter(3);
    await tapDesign(page, bx, by, 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6Fire || '', 'tap:field:4030', 'armed uid3 tap fires the 4030 band head');
    const qteBefore = qteSeen.length;
    f = await drainFrontier();
    assert.equal(f.ds.rop6Waits || '', '', '4036-4039 chain drains to empty');
    assert.ok(qteSeen.length > qteBefore && qteSeen.some((q) => q.indexOf('release@') === 0), `4037 release QTE sighted + won (${qteSeen.join(',')})`);
    // R13 pan gap: the winning release-drag's up is a pan now (device:
    // drag consumes, no Collision @0x20295d). Pre-pan that up fired a
    // phantom field tap which crossed this quiet gap; without it the
    // drain stops at 4039. One frontier tap advances (or fires
    // drainable chatter if already home) — the 5053-gap rule.
    // Bounded retry: the first tap can land before the frontier is due
    // (fieldIdle < 30 and play not yet done -> a no-op advance tap), so
    // re-tap after a settle wait until the hub frontier reads back. Since
    // [P6-UI-11] a drained frontier miss no longer re-fires the map-first
    // script (4000) from an empty pixel (reshow gate: loadState 5/6 only),
    // the chain's return reads block 4039 (last script run), waits empty —
    // the plain uid3 tap below fires from there exactly as on device.
    for (let gap = 0; gap < 8 && !['4000', '4039'].includes(f.ds.rop6Block || ''); gap += 1) {
      await tapDesign(page, 640, 384, 'touch', 300);
      f = await drainFrontier();
      await page.waitForTimeout(400 * TK_SLOW);
      f = await oracle(page);
    }
    assert.ok((f.ds.rop6Block || '') === '4000' || (f.ds.rop6Block || '') === '4039', `chain returns to the hub frontier (block=${f.ds.rop6Block || '-'} waits=${f.ds.rop6Waits || '-'} fire=${f.ds.rop6Fire || '-'} cam=${f.ds.rop6FieldCam || '-'} hits=${f.ds.rop6FieldHits || '-'} hold=${f.ds.rop6Hold || '-'} trace=${wallTrace.slice(-6).join(' ; ')})`);
    slots = await held();
    assert.deepEqual(slots, ['slot0i2'], `item 2 still held (${slots.join(',')})`);
    await panUidIntoView(3);
    // Plain uid3: the 4030 band fires, 4034 runs interiorly -> map 5.
    const castBefore = (await oracle(page)).ds.rop6FieldHits || '';
    const [cx, cy] = await uidCenter(3);
    await tapDesign(page, cx, cy, 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6Fire || '', 'tap:field:4030', 'plain uid3 tap fires the 4030 band head');
    f = await drainFrontier();
    assert.equal(f.ds.rop6Waits || '', '', '4034 chain drains to empty');
    assert.equal(f.ds.rop6Block || '', '5000', '4034 ChangeMaps to the map-5 entry block');
    // One frontier tap publishes map 5's live cast (the drain's last taps
    // may predate the ChangeMap, leaving the map-4 cast stale).
    // [p6-FA] MF3: the map-5 ShowField moment now also waits for map 5's art (the device's
    // synchronous load), so the frontier (30 idle ticks) may open after the first publish tap:
    // re-tap until the published cast is map 5's (bounded; (640,30) hits nothing on map 5 here).
    f = await refreshHud();
    let castAfter = f.ds.rop6FieldHits || '';
    for (let rc = 0; rc < 10 && !(castAfter && castAfter !== 'none' && castAfter !== castBefore); rc += 1) {
      f = await drainFrontier();
      await page.waitForTimeout(500 * TK_SLOW);
      f = await refreshHud();
      castAfter = f.ds.rop6FieldHits || '';
    }
    assert.ok(castAfter && castAfter !== 'none' && castAfter !== castBefore, `map-5 cast replaces the map-4 cast (was ${castBefore.slice(0, 120)} / now ${castAfter.slice(0, 120)})`);
    // Round 12: the map-5 exit by touch — baseline 5020 (sets 1000), USE
    // item 2 on uid2 (5024 sets 7+812), uid5 (5050 -> 5052 cutscene on
    // map 135 -> 5054 grants item 3). Armed fires go DIRECT to the live
    // rect: no publish tap while armed (a publish tap fires a wrong-item
    // band whose op211 denial loops forever — round-12 wall 2).
    // The engine advances the script ASYNC (rAF/poll ticks, not in the
    // tap handler): a drain can break on a gap between continuations and
    // the next tap lands mid-continuation (observed: 'tap:fadestate' on
    // the map-6 6020 tap with zero taps since a quiet drain). Poll-driven
    // motion parks settle by themselves — wait them out WITHOUT tapping
    // (taps would feed the park, and an armed USE must survive). Player
    // waits (text/choice/qte/popup) need fingers: return at once so the
    // caller taps/asserts exactly as before.
    const settleMotion = async () => {
      for (let i = 0; i < 12; i += 1) {
        const g = await oracle(page);
        // [p6-FA] FA3 MF1: a held ShowField moment is a loading state, not quiet — wait it out, never return it.
        // Bounded by the field-hold budget (600 ticks ~20 s at 30 fps): 80 polls of 250 ms.
        if (g.ds.rop6Hold) {
          for (let h = 0; h < 80; h += 1) {
            await page.waitForTimeout(250);
            if (!((await oracle(page)).ds.rop6Hold)) break;
          }
          continue;
        }
        const gw = (g.ds.rop6Waits || '').split(',').filter(Boolean);
        const gpop = g.ds.rop6Popup || '';
        if (gw.length === 0 && (!gpop || gpop === 'pending')) return g;
        if (gpop && gpop !== 'pending') return g;
        if (gw.some((w) => ['text', 'choice', 'qte', 'printpopup', 'itempop', 'printbox', 'talent', 'minigame'].includes(w))) return g;
        await page.waitForTimeout(250);
      }
      return oracle(page);
    };
    // Sprite residency (probe rule, walkMap5): a sprite whose set has
    // not landed is published `uidN@setM` with a placeholder rect, and
    // taps fall through to whatever trigger sits under it. Worse, the
    // publish refreshes ONLY on frontier taps, so a no-tap poll never
    // sees the set land: tap the placeholder (unarmed, then drain what
    // fires) until the exact `uidN` name resolves. Triggers return on
    // the first oracle. NEVER call while armed (a stimulus tap would
    // fire foreign bands into the op211 denial wedge) — armed legs
    // call this BEFORE opening inven instead.
    const residentUid = async (nm) => {
      // Returns { g, seen }: the fires the stimulus taps produced. A
      // stimulus tap can fire the WANT band itself (map-7 uid3's
      // placeholder falls through to 7030) — the caller skips its main
      // tap then (the band ran by touch; refiring is redundant).
      const seen = [];
      for (let rs = 0; rs < 6; rs += 1) {
        const g = await oracle(page);
        const hits = g.ds.rop6FieldHits || '';
        const c = parseHits(hits).find((h) => h.name === nm);
        if (c && c.w > 0) return { g, seen };
        const pend = parseHits(hits).find((h) => h.name.indexOf(`${nm}@set`) === 0);
        if (!pend) return { g, seen };
        const [rcx, rcy] = camOf(g.ds);
        const px = pend.x + (pend.w >> 1) - rcx;
        const py = pend.y + (pend.h >> 1) - rcy;
        if (px >= 0 && px < 1280 && py >= 0 && py < 768) await tapDesign(page, px, py, 'touch', 400);
        else await tapDesign(page, 640, 384, 'touch', 300);
        const v = await oracle(page);
        seen.push(v.ds.rop6Fire || '');
        f = await drainFrontier();
      }
      return { g: await oracle(page), seen };
    };
    // Resolver sweep (read-only): the published rect is only the
    // sprite's FIRST area, so rect-subtraction can miss multi-area
    // occluders. Ask the engine's own hit-tester what a coarse grid
    // over the target rect fires; return the most-interior SCREEN
    // point (field − live cam) resolving to uid — geometric fallback
    // when the resolver matches nothing, null when unhittable. Match
    // by OBJECT UID, not band (scriptNum 30 ≠ fired 7030). Shared by
    // fireUid's occlusion branch and the armed legs (sweep BEFORE
    // arming: a foreign band while armed is the op211 denial wedge).
    // The tap stays a real production touch — only the POINT comes
    // from the resolver (same as live rects).
    // sweepCam records the cam the last swept point was projected at:
    // a camera-focus pan can still be animating when fireLive taps, so
    // the point is re-projected (field point preserved) at tap time.
    let sweepCam = null;
    const sweepUid = async (nm, uid) => {
      const g = await oracle(page);
      const [sx, sy] = camOf(g.ds);
      sweepCam = [sx, sy];
      const all = parseHits(g.ds.rop6FieldHits || '');
      const t = all.find((h) => h.name === nm);
      if (!t || t.w <= 0) return null;
      const pts = [];
      const stepX = Math.max(16, Math.floor(t.w / 6));
      const stepY = Math.max(16, Math.floor(t.h / 6));
      for (let yy = t.y + 4; yy < t.y + t.h - 2 && pts.length < 48; yy += stepY) {
        for (let xx = t.x + 4; xx < t.x + t.w - 2 && pts.length < 48; xx += stepX) {
          const px = xx - sx;
          const py = yy - sy;
          if (px >= 0 && px < 1280 && py >= 0 && py < 768) pts.push([px, py]);
        }
      }
      const hits = await page.evaluate(async ([list]) => {
        try {
          const f = await import('/src/packs/rop6/render/field.js');
          const play = document.getElementById('rop6-shell')._rop6Host.play;
          return list.map(([x, y]) => {
            try {
              const r = f.roP6FieldTapResolve(play.fieldView(), { x, y }, { armTouchEffect: false });
              return r && r.resolved ? { uid: r.resolved.uid ?? null, fires: !!r.resolved.fires, script: r.resolved.scriptNum ?? null } : null;
            } catch { return null; }
          });
        } catch { return null; }
      }, [pts]).catch(() => null);
      if (Array.isArray(hits)) {
        const matches = [];
        for (let i = 0; i < pts.length; i += 1) {
          if (hits[i] && hits[i].fires && Number(hits[i].uid) === uid) matches.push(pts[i]);
        }
        const score = ([x, y]) => {
          const fx = x + sx;
          const fy = y + sy;
          let m = Math.min(fx - t.x, t.x + t.w - fx, fy - t.y, t.y + t.h - fy);
          for (const h of all) {
            if (h.name === nm || h.w <= 0) continue;
            if (fx >= h.x && fx < h.x + h.w && fy >= h.y && fy < h.y + h.h) return -1;
            const dx = Math.max(h.x - fx, 0, fx - (h.x + h.w));
            const dy = Math.max(h.y - fy, 0, fy - (h.y + h.h));
            m = Math.min(m, Math.hypot(dx, dy));
          }
          return m;
        };
        matches.sort((a, b) => score(b) - score(a));
        if (matches[0]) return matches[0];
      }
      const inside = (fx, fy) => all.some((h) => h.name !== nm && h.w > 0 && fx >= h.x && fx < h.x + h.w && fy >= h.y && fy < h.y + h.h);
      const cands = [
        [t.x + (t.w >> 1), t.y + (t.h >> 1)],
        [t.x + (t.w >> 1), t.y + 8], [t.x + (t.w >> 1), t.y + t.h - 8],
        [t.x + 8, t.y + (t.h >> 1)], [t.x + t.w - 8, t.y + (t.h >> 1)],
        [t.x + (t.w >> 2), t.y + (t.h >> 2)], [t.x + t.w - (t.w >> 2), t.y + (t.h >> 2)],
        [t.x + (t.w >> 2), t.y + t.h - (t.h >> 2)], [t.x + t.w - (t.w >> 2), t.y + t.h - (t.h >> 2)],
      ].filter(([fx, fy]) => fx >= t.x && fx < t.x + t.w && fy >= t.y && fy < t.y + t.h && !inside(fx, fy))
        .map(([fx, fy]) => [fx - sx, fy - sy])
        .filter(([x, y]) => x >= 0 && x < 1280 && y >= 0 && y < 768);
      return cands[0] || null;
    };
    const fireUid = async (uid, want, finalDrain) => {
      await settleMotion();
      const pre = await residentUid(`uid${uid}`);
      if (pre.seen.includes(want)) return (finalDrain || drainFrontier)();
      f = await drainFrontier();
      await panUidIntoView(uid);
      const tryTap = async (pt) => {
        await tapDesign(page, pt[0], pt[1], 'touch', 500);
        return oracle(page);
      };
      let v = await tryTap(await uidCenter(uid));
      let occTried = false;
      for (let rt = 0; rt < 3 && (v.ds.rop6Fire || '') !== want; rt += 1) {
        const fr = v.ds.rop6Fire || '';
        if (/^tap:field:\d+$/.test(fr) && !occTried) {
          // Occlusion: a FOREIGN band fired (map-7 uid9's strip covers
          // uid3's center once its set lands — device-true, a player taps
          // the visible remainder). Drain the foreign leg, then retry at a
          // point of the target rect that no other live rect covers.
          occTried = true;
          f = await drainFrontier();
          // The foreign leg can flush sprite residency (map-7's 7090 leg
          // re-shows `uid3@set130` post-drain): re-establish the target
          // before the sweep (unarmed-safe — fireUid never runs armed).
          // The stimulus itself may fire want (7030 via fall-through).
          const re = await residentUid(`uid${uid}`);
          if (re.seen.includes(want)) return (finalDrain || drainFrontier)();
          await panUidIntoView(uid);
          const pt = await sweepUid(`uid${uid}`, uid);
          if (!pt) break;
          v = await tryTap(pt);
        } else if (fr.indexOf(':field:') < 0) {
          // Wait-feed: an async continuation armed a park between the
          // pre-tap oracle and the tap (observed 'tap:fadestate' /
          // 'tap:text' with zero taps since a quiet drain). Drain what
          // armed and re-tap the live center — a player taps again.
          f = await drainFrontier();
          await residentUid(`uid${uid}`);
          v = await tryTap(await uidCenter(uid));
        } else break;
      }
      assert.equal(v.ds.rop6Fire || '', want, `uid${uid} fires ${want} (live rect)`);
      return (finalDrain || drainFrontier)();
    };
    f = await fireUid(2, 'tap:field:5020');
    assert.equal(f.ds.rop6Waits || '', '', '5021 chain drains to empty');
    f = await openInven();
    const t2 = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === 'slot0i2');
    assert.ok(t2, `item-2 third published (${f.ds.rop6InvenHits || ''})`);
    await tapDesign(page, t2.x + (t2.w >> 1), t2.y + (t2.h >> 1), 'touch', 450);
    f = await oracle(page);
    const uu2 = parseHits(f.ds.rop6InvenHits || '').find((h) => /use/i.test(h.name));
    assert.ok(uu2 && uu2.x === 327, `[P6-C18] USE twin on-screen at anchored x=327 for item 2 (${uu2 && `${uu2.x},${uu2.y}`})`);
    await tapDesign(page, uu2.x + (uu2.w >> 1), uu2.y + (uu2.h >> 1), 'touch', 500);
    f = await oracle(page);
    assert.equal(f.ds.rop6InvenTap || '', 'use:0:armed', 'USE tap arms item 2');
    assert.equal(f.ds.rop6Inven || '', 'closed', 'USE closes without disarming');
    {
      const g = await oracle(page);
      const c = parseHits(g.ds.rop6FieldHits || '').find((h) => h.name === 'uid2');
      assert.ok(c && c.w > 0, `uid2 live after arm (${g.ds.rop6FieldHits || ''})`);
      await tapDesign(page, c.x + (c.w >> 1), c.y + (c.h >> 1), 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6Fire || '', 'tap:field:5020', 'armed uid2 tap fires 5020 (direct, no publish tap)');
      f = await drainFrontier();
      assert.equal(f.ds.rop6Waits || '', '', '5024 chain drains to empty');
    }
    f = await fireUid(5, 'tap:field:5050');
    // 5053 ends mid-chain at a quiet gap (running, no waits, no popup):
    // one frontier tap advances into 5054 (drainFrontier stops at gaps).
    f = await refreshHud();
    f = await drainFrontier();
    slots = await held();
    assert.ok(slots.some((n) => /i3$/.test(n)), `item 3 held (${slots.join(',')})`);
    // Round-12 step b: CH landed the open-reset (SetState(2)
    // @0x1aa342-4a clears the confirmed slot on inventory OPEN), so
    // slot 1 now selects and item 3 arms. USE it on uid3 below.
    await residentUid('uid3');
    f = await openInven();
    const t3 = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === 'slot1i3');
    assert.ok(t3, `item-3 third published (${f.ds.rop6InvenHits || ''})`);
    await tapDesign(page, t3.x + (t3.w >> 1), t3.y + (t3.h >> 1), 'touch', 450);
    f = await oracle(page);
    assert.equal(f.ds.rop6InvenTap || '', 'select:1', 'slot-1 tap selects item 3 (CH open-reset)');
    const uu3 = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === '_sgUseBut1');
    assert.ok(uu3 && uu3.x >= 0, `slot-1 USE twin on-screen (${f.ds.rop6InvenHits || ''})`);
    // Round-12 step b, onward by touch. Armed fires go DIRECT to the
    // live rect (no publish tap while armed); inven opens only at the
    // quiet frontier (the talk window covers HUD twins mid-text, so a
    // corner tap that fires chatter must be drained before reading).
    const hudQuiet = async (pickRow) => {
      let g = null;
      for (let i = 0; i < 4; i += 1) {
        { const h0 = await oracle(page); wallTrace.push(`hq${i}:${h0.ds.rop6Block || '?'}|${h0.ds.rop6Waits || '-'}|${h0.ds.rop6Play || ''}|${h0.ds.rop6Choice || ''}`); } // [p6-VD] diagnostics
        await tapDesign(page, 640, 30, 'touch', 300);
        g = await drainFrontier(pickRow);
        if ((g.ds.rop6Waits || '') === '' && !(g.ds.rop6Popup || '')) return g;
      }
      return g;
    };
    const openInvenQuiet = async () => {
      const g = await hudQuiet();
      if ((g.ds.rop6Inven || '').startsWith('shown')) return g;
      const ib = parseHits(g.ds.rop6HudHits || '').find((h) => h.name === '_pnlTItemBut');
      assert.ok(ib, `ItemBut shows at quiet (${g.ds.rop6HudHits || ''})`);
      await tapDesign(page, ib.x + (ib.w >> 1), ib.y + (ib.h >> 1), 'touch', 500);
      f = await oracle(page);
      assert.ok((f.ds.rop6Inven || '').startsWith('shown'), `inven opens (${f.ds.rop6Inven || ''})`);
      return f;
    };
    const armSlot = async (slotName, useName, wantTap) => {
      const s = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === slotName);
      assert.ok(s, `${slotName} published (${f.ds.rop6InvenHits || ''})`);
      await tapDesign(page, s.x + (s.w >> 1), s.y + (s.h >> 1), 'touch', 450);
      f = await oracle(page);
      const u = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === useName);
      assert.ok(u && u.x >= 0, `${useName} on-screen`);
      await tapDesign(page, u.x + (u.w >> 1), u.y + (u.h >> 1), 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6InvenTap || '', wantTap, `${wantTap} records`);
      assert.equal(f.ds.rop6Inven || '', 'closed', 'USE closes without disarming');
    };
    const fireLive = async (uid, want, pt, finalDrain) => {
      await settleMotion();
      f = await drainFrontier();
      let preTap = null;
      const tapLive = async () => {
        // A pickup can leave the next item target outside the viewport.
        if (!pt) await panUidIntoView(Number(uid.slice(3)));
        const g = await oracle(page);
        preTap = g;
        if (pt) {
          // Caller-swept screen point (armed legs sweep BEFORE arming;
          // the fire assert below verifies the hit — no blind faith).
          // Re-project if the cam panned since the sweep (focus pans
          // animate over ticks; the field point must not drift).
          const [tx, ty] = camOf(g.ds);
          const adj = sweepCam ? [pt[0] + sweepCam[0] - tx, pt[1] + sweepCam[1] - ty] : pt;
          await tapDesign(page, adj[0], adj[1], 'touch', 500);
          return oracle(page);
        }
        const c = parseHits(g.ds.rop6FieldHits || '').find((h) => h.name === uid);
        assert.ok(c && c.w > 0, `${uid} live (${g.ds.rop6FieldHits || ''})`);
        const [lx, ly] = camOf(g.ds);
        await tapDesign(page, c.x + (c.w >> 1) - lx, c.y + (c.h >> 1) - ly, 'touch', 500);
        return oracle(page);
      };
      f = await tapLive();
      // Wait-feed retry only (drain + re-tap, arm-safe: waits route
      // before the field, drains never tap it). NO geometric retry:
      // a foreign band while armed is the op211 denial wedge.
      for (let rt = 0; rt < 2 && (f.ds.rop6Fire || '') !== want && (f.ds.rop6Fire || '').indexOf(':field:') < 0; rt += 1) {
        f = await drainFrontier();
        f = await tapLive();
      }
      assert.equal(f.ds.rop6Fire || '', want, `${uid} fires ${want} (pt=${pt} preCam=${(preTap && preTap.ds.rop6FieldCam) || '-'} preBlock=${(preTap && preTap.ds.rop6Block) || '-'} preHits=${(preTap && preTap.ds.rop6FieldHits) || '-'})`);
      return (finalDrain || drainFrontier)();
    };
    const heldQuiet = async () => {
      f = await openInvenQuiet();
      const names = parseHits(f.ds.rop6InvenHits || '').filter((h) => /^slot\di\d+$/.test(h.name)).map((h) => h.name);
      const gg = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === '_sgGoGame');
      assert.ok(gg, 'GoGame shows');
      await tapDesign(page, gg.x + (gg.w >> 1), gg.y + (gg.h >> 1), 'touch', 400);
      f = await oracle(page);
      assert.equal(f.ds.rop6Inven || '', 'closed', 'inven closes by GoGame');
      return names;
    };
    // USE item 3 on uid3 (5034 sets 517, consumes item 3).
    await armSlot('slot1i3', '_sgUseBut1', 'use:1:armed');
    f = await fireLive('uid3', 'tap:field:5030');
    assert.equal(f.ds.rop6Block, '5030', '5034 drains at 5030');
    // USE item 2 on uid2 (5024 517-leg -> 5028 release-QTE -> 5026
    // sets 519, consumes item 2). ItemBut hides with empty hands.
    await residentUid('uid2');
    f = await openInvenQuiet();
    await armSlot('slot0i2', '_sgUseBut0', 'use:0:armed');
    f = await fireLive('uid2', 'tap:field:5020');
    assert.ok(qteSeen.some((q) => q === 'release@5020'), `5028 QTE won (${qteSeen.join(',')})`);
    f = await hudQuiet();
    assert.ok(!parseHits(f.ds.rop6HudHits || '').some((h) => h.name === '_pnlTItemBut'), 'ItemBut hidden with no items');
    // 5060 by grid (uid6's center is shadowed by uid4's sprite), then
    // the 5010 chain: row1, rush, row1, release, timing (device-gated
    // tap — [p6-HX]: win 19 -> 5019 / lose 120 -> 5120, BOTH park the
    // slide; the old "win skips it" note mislabeled the fork), slide won
    // by the standard drag, or tap-through (named by the crosses), to 6000.
    let f5060 = null;
    for (const [gx, gy] of [[160, 350], [480, 350], [160, 550], [480, 550]]) {
      await settleMotion();
      await tapDesign(page, gx, gy, 'touch', 500);
      const v = await oracle(page);
      if ((v.ds.rop6Fire || '') === 'tap:field:5060') { f5060 = v; break; }
      f = await drainFrontier();
      f = await hudQuiet();
    }
    assert.ok(f5060, '5060 fires by grid');
    f = await drainFrontier(1);
    for (let i = 0; i < 6 && f.ds.rop6Block !== '6000'; i += 1) { f = await hudQuiet(1); f = await drainFrontier(1); }
    assert.equal(f.ds.rop6Block, '6000', `5010 chain reaches map 6 (answers ${answers.join(',')}; qte ${qteSeen.join(',')}; choice ${f.ds.rop6Choice || ''}; trace ${wallTrace.slice(-40).join(' ; ')})`);
    assert.ok(answers.includes('row1@5060') && answers.includes('row1@5013'), `choices answered (${answers.join(',')})`);
    for (const q of ['rush@5012', 'release@5016', 'timing@5017']) assert.ok(qteSeen.includes(q), `${q} won (${qteSeen.join(',')})`);
    // [p6-HX] the 5017 fork, named by the device (sightings x verdict
    // crosses): 'slide@5019' (timing win 19), 'slide@5120' (timing lose
    // 120), or 'tap-through' (no slide sighting: a down+up pair won the
    // null-distance slide between reads — cross-proven, never silent).
    // Every arm requires the slide-win cross verdict:qte:5121, so a
    // slide-lose (5122) or an unjudged timing still fails here.
    {
      const sawSlide5019 = qteSeen.includes('slide@5019');
      const sawSlide5120 = qteSeen.includes('slide@5120');
      const v5019 = crossSeen.has('verdict:qte:5019');
      const v5120 = crossSeen.has('verdict:qte:5120');
      const v5121 = crossSeen.has('verdict:qte:5121');
      if (sawSlide5019 && !sawSlide5120 && v5019 && v5121) fork5017 = 'slide@5019';
      else if (sawSlide5120 && !sawSlide5019 && v5120 && v5121) fork5017 = 'slide@5120';
      else if (!sawSlide5019 && !sawSlide5120 && (v5019 !== v5120) && v5121) fork5017 = 'tap-through';
      assert.ok(fork5017, `5017 fork resolved by name (tap from ${fork5017tap || '-'}; qte=[${qteSeen.join(',')}]; v5019=${v5019} v5120=${v5120} v5121=${v5121})`);
    }
    // Map 6: 6020 (11), 6050 (15), 6070 (item 4).
    f = await fireUid(2, 'tap:field:6020');
    f = await fireUid(5, 'tap:field:6050');
    f = await fireUid(7, 'tap:field:6070');
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i4$/.test(n)), `item 4 held (${slots.join(',')})`);
    // USE item 4 on uid5 (6054 sets 16, consumes item 4), plain uid5
    // (6053 grants item 5), USE item 5 on uid2 (6024 rush-QTE -> 6026
    // sets 12), plain uid2 (6023 exits to map 7).
    await residentUid('uid5');
    f = await openInvenQuiet();
    await armSlot('slot0i4', '_sgUseBut0', 'use:0:armed');
    f = await fireLive('uid5', 'tap:field:6050');
    f = await hudQuiet();
    assert.ok(!parseHits(f.ds.rop6HudHits || '').some((h) => h.name === '_pnlTItemBut'), 'ItemBut hidden after item 4 spent');
    // [p6-FA] MF4: 6054 retargets uid5 to data 1 (op122 [13]: set 114 data 1 cut 0 names no
    // area) and uid14 to data 2 (op122 [14]: Show(1) + an area at 677,484) — both fire script
    // 50. The device's HitTest @0x203e54 tests the LIVE object, so the plain 6050 tap is uid14's.
    f = await fireUid(14, 'tap:field:6050');
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i5$/.test(n)), `item 5 held (${slots.join(',')})`);
    await residentUid('uid2');
    await panUidIntoView(2);
    f = await openInvenQuiet();
    await armSlot('slot0i5', '_sgUseBut0', 'use:0:armed');
    f = await fireLive('uid2', 'tap:field:6020');
    assert.ok(qteSeen.some((q) => q === 'rush@6020'), `6028 QTE won (${qteSeen.join(',')})`);
    f = await fireUid(2, 'tap:field:6020');
    for (let i = 0; i < 4 && f.ds.rop6Block !== '7000'; i += 1) { f = await hudQuiet(); f = await drainFrontier(); }
    assert.equal(f.ds.rop6Block, '7000', '6023 exits to map 7');
    // Map 7 (step b): plains uid3 (7030/27), uid4 (7040/28), uid6
    // (7060/30), uid8 (7080/32), uid9 (7090/36), uid10 (7100/37+item
    // 13), uid11 (7110), grid 7020 (26) + 7000 (25); USE item 5 on
    // uid6 (7065 sets 31). Bands 7010/7050/7070/7150/7160 have no
    // published/grid source (7050+7070 resolve off-screen).
    f = await fireUid(3, 'tap:field:7030');
    f = await fireUid(4, 'tap:field:7040');
    f = await fireUid(6, 'tap:field:7060');
    f = await fireUid(8, 'tap:field:7080');
    f = await fireUid(9, 'tap:field:7090');
    f = await fireUid(10, 'tap:field:7100');
    f = await fireUid(11, 'tap:field:7110');
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i13$/.test(n)), `item 13 held (${slots.join(',')})`);
    // The plain-band scenes camera-focus pan the view (cam 256 by the
    // uid11 leg): the grid points below are cam-0 design points (field
    // (1120,350) is uid2's rect; at cam 256 it lands on uid5/7050), so
    // drag the cam home first (drag right by the live cam offset).
    f = await oracle(page);
    const homeX = camOf(f.ds)[0];
    if (homeX > 0) {
      await settleMotion();
      await cdpDrag(page, 300, 384, 300 + homeX, 384, 20);
      f = await oracle(page);
    }
    // The old second grid point (160,150)->7000 relied on the pre-[P6-UI-11]
    // empty-pixel re-show refire of the map-first script; the gate now
    // allows that only from loadState 5/6, and at this hub the point
    // slop-snaps to uid21 (7080 flavour). Block 7000 itself is asserted at
    // the map-7 entry above ('6023 exits to map 7'), so only the 7020 grid
    // leg remains here.
    for (const [gx, gy, want] of [[1120, 350, 'tap:field:7020']]) {
      await settleMotion();
      await tapDesign(page, gx, gy, 'touch', 500);
      f = await oracle(page);
      const gfire = f.ds.rop6Fire || '';
      assert.ok(gfire === want, `@${gx},${gy} fires ${want} (${gfire}; block=${f.ds.rop6Block || '-'} waits=${f.ds.rop6Waits || '-'} cam=${f.ds.rop6FieldCam || '-'} hits=${f.ds.rop6FieldHits || '-'})`);
      f = await drainFrontier();
    }
    await residentUid('uid6');
    f = await openInvenQuiet();
    await armSlot('slot0i5', '_sgUseBut0', 'use:0:armed');
    f = await fireLive('uid6', 'tap:field:7060');
    // The window cut-in returns from 130% to 100%. The last-frame
    // camera used to stay at x=716, leaving a black strip 460px wide.
    await settleMotion();
    const windowScene = await oracle(page);
    assert.equal(windowScene.ds.rop6FieldZoom, '100');
    assert.deepEqual(camOf(windowScene.ds), [256, 0], 'map 7 window returns to the right edge of the 1536px field');
    const lit = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const data = canvas.getContext('2d').getImageData(
        Math.floor(canvas.width * 0.75), Math.floor(canvas.height * 0.3),
        Math.floor(canvas.width * 0.2), Math.floor(canvas.height * 0.45),
      ).data;
      let painted = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 30) painted += 1;
      }
      return painted / (data.length / 4);
    });
    assert.ok(lit > 0.1, `the right side of the room has visible art (${lit})`);
    ctx.record({ block: '7060', windowCam: windowScene.ds.rop6FieldCam, rightLit: lit });
    f = await fireUid(2, 'tap:field:7020');
    // Round 13: THE WALL IS DOWN — the rope chain (LX2-map7-wall). One
    // pan opens the right band (uid5 shell + uid15 door are off-screen
    // at cam 0); merges assemble cutter 11 -> rope 9 -> rope 10;
    // USE-10@uid15 ties the rope (sw41); uid6 fires 7064 ChangeMap(8).
    // All legs stay at cam 256 (every target on-screen there; helpers
    // subtract live cam, so no pan-backs).
    const panTo = async (x0, x1, wantMin, wantMax) => {
      await settleMotion();
      await cdpDrag(page, x0, 384, x1, 384, 20);
      f = await oracle(page);
      const m = /^pan:(\d+),(\d+)$/.exec(f.ds.rop6Fire || '');
      assert.ok(m && +m[1] >= wantMin && +m[1] <= wantMax && +m[2] === 0, `drag pans into [${wantMin},${wantMax}] (${f.ds.rop6Fire || ''})`);
      assert.equal(f.ds.rop6FieldCam || '', `${m[1]},${m[2]}`, 'cam publishes the pan');
      return f;
    };
    const slotFor = (names, item) => names.find((n) => new RegExp(`i${item}$`).test(n));
    const mergePair = async (aItem, bItem) => {
      slots = await heldQuiet();
      const an = slotFor(slots, aItem);
      const bn = slotFor(slots, bItem);
      assert.ok(an && bn, `merge pair ${aItem}+${bItem} held (${slots.join(',')})`);
      f = await openInvenQuiet();
      const at = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === an);
      assert.ok(at, `${an} third published`);
      await tapDesign(page, at.x + (at.w >> 1), at.y + (at.h >> 1), 'touch', 450);
      f = await oracle(page);
      const bIdx = Number((bn.match(/^slot(\d+)i\d+$/) || [])[1]);
      const addTwin = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === `_sgAddBut${bIdx}`);
      assert.ok(addTwin && addTwin.w > 0, `Add twin for ${bn} published`);
      await tapDesign(page, addTwin.x + (addTwin.w >> 1), addTwin.y + (addTwin.h >> 1), 'touch', 500);
      f = await oracle(page);
      assert.ok((f.ds.rop6InvenTap || '').indexOf(`add:`) === 0, `merge tap merges (${f.ds.rop6InvenTap || ''})`);
      if (/:itempop:/.test(f.ds.rop6InvenTap || '')) {
        // Tap each counted ready result once and let the close marker prove the landing.
        const readDs = async () => (await oracle(page)).ds;
        const tapHit = async (hit) => {
          await tapDesign(page, hit.x + (hit.w >> 1), hit.y + (hit.h >> 1), 'touch', 100);
        };
        const pollFn = (fn, ms, msg) => poll(page, fn, ms, msg);
        const closedPop = await tapCountedMergePop(readDs, tapHit, pollFn, 10000 * TK_SLOW);
        f = { ds: closedPop.ds };
      }
      if ((f.ds.rop6Inven || '').indexOf('shown:') === 0) {
        const gg = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === '_sgGoGame');
        if (gg) {
          await tapDesign(page, gg.x + (gg.w >> 1), gg.y + (gg.h >> 1), 'touch', 400);
          f = await oracle(page);
        }
      }
      f = await drainFrontier();
      slots = await heldQuiet();
      return f;
    };
    const useArmedAt = async (slotName, useName, wantTap, nm, uid, band) => {
      await residentUid(nm);
      f = await openInvenQuiet();
      await armSlot(slotName, useName, wantTap);
      await settleMotion();
      await panUidIntoView(uid);
      const pt = await sweepUid(nm, uid);
      assert.ok(pt, `sweep finds ${nm} (cam-aware)`);
      f = await fireLive(nm, `tap:field:${band}`, pt);
      return f;
    };
    await panTo(900, 644, 250, 262);
    f = await fireUid(5, 'tap:field:7050');
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i12$/.test(n)), `shell 12 held (${slots.join(',')})`);
    await mergePair(13, 12);
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i11$/.test(n)) && !slots.some((n) => /i1[23]$/.test(n)), `cutter 11 assembled (${slots.join(',')})`);
    await useArmedAt('slot1i11', '_sgUseBut1', 'use:1:armed', 'uid2', 2, 7020);
    await useArmedAt('slot1i11', '_sgUseBut1', 'use:1:armed', 'uid4', 4, 7040);
    await useArmedAt('slot1i11', '_sgUseBut1', 'use:1:armed', 'uid8', 8, 7080);
    slots = await heldQuiet();
    assert.ok(!slots.some((n) => /i11$/.test(n)) && slots.filter((n) => /i6$/.test(n)).length === 2 && slots.some((n) => /i7$/.test(n)), `cutter broke, wire+curtain held (${slots.join(',')})`);
    await mergePair(6, 7);
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i9$/.test(n)) && !slots.some((n) => /i7$/.test(n)) && slots.filter((n) => /i6$/.test(n)).length === 1, `rope 9 joined (${slots.join(',')})`);
    await mergePair(6, 9);
    slots = await heldQuiet();
    assert.ok(slots.some((n) => /i10$/.test(n)) && !slots.some((n) => /i[69]$/.test(n)), `long rope 10 made (${slots.join(',')})`);
    await useArmedAt('slot1i10', '_sgUseBut1', 'use:1:armed', 'uid15', 15, 7150);
    slots = await heldQuiet();
    assert.ok(slots.length === 1 && /i5$/.test(slots[0]), `rope tied at the door, hands [5] (${slots.join(',')})`);
    // The exit often lands WITHOUT the re-tap (7154-TRUE chains to 7064
    // through the drain, or heldQuiet's corner tap crosses uid6): loop to
    // 8000, tapping uid6 explicitly only while still on map 7.
    for (let i = 0; i < 4 && f.ds.rop6Block !== '8000'; i += 1) {
      f = await hudQuiet();
      f = await drainFrontier();
      if ((f.ds.rop6Block || '').indexOf('70') === 0) f = await fireUid(6, 'tap:field:7060');
    }
    assert.equal(f.ds.rop6Block, '8000', 'rope tied: map 8 reached');
    // Map-8 first touches (committed): uid6/7/8 fire plain and drain.
    f = await fireUid(6, 'tap:field:8060');
    f = await fireUid(7, 'tap:field:8070');
    f = await fireUid(8, 'tap:field:8030');
    // Round 14: MG1 wired the production minigame finger (app.js
    // [p6-MG]); the 8020 chain's roll twin (key 3195, win 23 / lose
    // 24) is playable by touch now. uid2/uid4/uid5/uid3 walk on.
    const readLive = async () => {
      const o = await oracle(page);
      const raw = o.ds.rop6MinigameLive || '';
      return raw ? JSON.parse(raw) : null;
    };
    const readMgHits = async () => parseHits((await oracle(page)).ds.rop6MinigameHits || '');
    const waitLive = (pred, ms, what) => poll(page, async () => {
      const lv = await readLive();
      return lv && pred(lv)
        ? { ok: true, value: lv }
        : { ok: false, detail: 'live=' + JSON.stringify(lv).slice(0, 120) };
    }, ms, what);
    const waitMgTerminal = (ms, what) => waitLive((l) => l.terminal === true, ms, what);
    const waitMgRelease = (ms, what) => poll(page, async () => {
      const o = await oracle(page);
      const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
      return w.includes('minigame') ? { ok: false, detail: 'waits=' + w.join(',') } : { ok: true, value: o };
    }, ms, what);
    // Drain text/choice/popup by touch until the minigame parks (MG1's
    // drainToMinigame twin — drainFrontier's blind center-tap would
    // step the wheels once the overlay mounts).
    const drainToMinigame = async () => {
      await poll(page, async () => {
        const o = await oracle(page);
        const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
        return w.length ? { ok: true, value: o } : { ok: false, detail: 'waits empty (chain settling)' };
      }, 15000, 'waits surface after the 8020 tap');
      let streak = 0;
      for (let i = 0; i < 40; i += 1) {
        const o = await oracle(page);
        const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
        if (w.includes('minigame')) return o;
        const pop = o.ds.rop6Popup || '';
        if (pop && pop !== 'pending') {
          streak = 0;
          const ph = parseHits(o.ds.rop6PopupHits || '');
          if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 'touch', 350);
          else await tapDesign(page, 640, 384, 'touch', 300);
          continue;
        }
        if (w.includes('text')) {
          streak = 0;
          await tapDesign(page, 640, 384, 'touch', 300);
          continue;
        }
        if (w.includes('choice')) {
          streak = 0;
          const rows = parseHits(o.ds.rop6ChoiceHits || '').filter((r) => r.name.indexOf('row') === 0);
          assert.ok(rows.length >= 1, 'choice rows published on the 8020 chain');
          await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 'touch', 400);
          continue;
        }
        if (w.length === 0) {
          streak += 1;
          if (streak >= 8) throw new Error(`8020 chain stalled with no minigame (block=${o.ds.rop6Block})`);
          await page.waitForTimeout(500);
          continue;
        }
        throw new Error(`8020 chain hit [${w.join(',')}] at block ${o.ds.rop6Block}`);
      }
      throw new Error('8020 chain budget spent with no minigame park');
    };
    // Drain until quiet or a verdict park (minigame/talent/qte) — the
    // unknown-leg drain: never taps blind into a verdict overlay.
    const drainToQuietOrPark = async () => {
      for (let dd = 0; dd < 60; dd += 1) {
        const o = await oracle(page);
        const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
        if (w.includes('minigame') || w.includes('talent') || w.includes('qte')) return o;
        const pop = o.ds.rop6Popup || '';
        if (w.length === 0 && (!pop || pop === 'pending')) return o;
        if (pop && pop !== 'pending') {
          const ph = parseHits(o.ds.rop6PopupHits || '');
          if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 'touch', 350);
          else await tapDesign(page, 640, 384, 'touch', 300);
        } else if (w.includes('choice')) {
          const rows = parseHits(o.ds.rop6ChoiceHits || '').filter((r) => r.name.indexOf('row') === 0);
          assert.ok(rows.length >= 1, 'choice rows published');
          await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 'touch', 400);
        } else {
          await tapDesign(page, 640, 384, 'touch', 220);
        }
      }
      return oracle(page);
    };
    // Roll one wheel to its target by drags, closed-loop on the live
    // wheels (MG1's rollWheelTo twin on this module's cdpDrag).
    const rollWheelTo = async (hits, wi, target, assertFirst) => {
      const h = hits.get(`W${wi}`);
      assert.ok(h, `strip W${wi} published`);
      const cx = h.x + (h.w >> 1);
      const cy = h.y + (h.h >> 1);
      let first = !!assertFirst;
      for (let guard = 0; guard < 8; guard += 1) {
        const lv = await readLive();
        if (lv && lv.terminal) return lv;
        const cur = lv.wheels[wi];
        if (cur === target) return lv;
        const up = (target - cur + 10) % 10;
        const dn = (cur - target + 10) % 10;
        const dirUp = up <= dn;
        const steps = dirUp ? up : dn;
        const span = steps * 31 + 15;
        await cdpDrag(page, cx, dirUp ? cy + span / 2 : cy - span / 2, cx, dirUp ? cy - span / 2 : cy + span / 2, Math.max(6, steps * 2));
        const after = await readLive();
        if (first) {
          first = false;
          const expect = dirUp ? (cur + steps) % 10 : (cur - steps + 10) % 10;
          assert.equal(after.wheels[wi], expect, `drag ${dirUp ? 'up=+1' : 'down=-1'} (w${wi} ${cur}->${after.wheels[wi]}, want ${expect})`);
        }
      }
      throw new Error(`wheel ${wi} never reached ${target}`);
    };
    // Win the parked rollNumber by finger: wheels to 3195, terminal
    // scp 23, park releases. Returns the post-release oracle.
    const playRollWin = async () => {
      const lv0 = await waitLive((l) => l.game === 'rollNumber' && Array.isArray(l.wheels), 15000, 'roll parks');
      assert.deepEqual(lv0.wheels, [0, 0, 0, 0], 'wheels start 0000');
      const rh = new Map((await readMgHits()).map((hh) => [hh.name, hh]));
      assert.ok(rh.has('W0') && rh.has('W3') && rh.has('CancelBtn'), 'roll strips + cancel published');
      assert.equal((await oracle(page)).ds.rop6MinigamePaint, 'painted:rollNumber', 'roll overlay paints');
      const key = [3, 1, 9, 5];
      for (let i = 0; i < 4; i += 1) await rollWheelTo(rh, i, key[i], i === 0);
      const term = await waitMgTerminal(15000, 'roll win terminal');
      assert.equal(term.verdictScp, 23, 'roll win fires scp 23');
      assert.equal(term.game, 'rollNumber', 'terminal names the game');
      return waitMgRelease(15000, 'roll win releases the park');
    };
    // USE item 5 at a map-8 uid: ensure sprite residency while unarmed,
    // open inven & arm (draining any corner-tap camera focus), then pan
    // into view and run read-only sweepUid at live cam before fireLive
    // (both pan and read-only sweep are arm-safe). Resolve the USE twin
    // generically (`slot0` twin name unpinned — map-4 legs match /use/i).
    const useArmedAt5 = async (nm, uid, band, drain) => {
      await residentUid(nm);
      f = await openInvenQuiet();
      const s = parseHits(f.ds.rop6InvenHits || '').find((h) => h.name === 'slot0i5');
      assert.ok(s, `slot0i5 published (${f.ds.rop6InvenHits || ''})`);
      await tapDesign(page, s.x + (s.w >> 1), s.y + (s.h >> 1), 'touch', 450);
      f = await oracle(page);
      const u = parseHits(f.ds.rop6InvenHits || '').find((h) => /use/i.test(h.name));
      assert.ok(u && u.x >= 0, `USE twin on-screen (${f.ds.rop6InvenHits || ''})`);
      await tapDesign(page, u.x + (u.w >> 1), u.y + (u.h >> 1), 'touch', 500);
      f = await oracle(page);
      assert.equal(f.ds.rop6InvenTap || '', 'use:0:armed', 'USE tap arms item 5');
      assert.equal(f.ds.rop6Inven || '', 'closed', 'USE closes without disarming');
      await settleMotion();
      await panUidIntoView(uid);
      const pt = await sweepUid(nm, uid);
      assert.ok(pt, `sweep finds ${nm} (cam-aware)`);
      f = await fireLive(nm, `tap:field:${band}`, pt, drain);
      return f;
    };
    f = await fireUid(2, 'tap:field:8020', drainToMinigame);
    // The chain head (8020) labels the oracle at park time — the twin
    // (8021/8022) is named by the parked game, not the block number.
    const rollParkedLive = await readLive();
    assert.ok(rollParkedLive && rollParkedLive.game === 'rollNumber', `roll parked (block ${f.ds.rop6Block})`);
    const rollParked = f.ds.rop6Block;
    f = await playRollWin();
    assert.equal(f.ds.rop6Block, '8023', 'win leg fires 8023 (band-relative scp 23)');
    f = await drainFrontier();
    assert.equal(f.ds.rop6Waits || '', '', '8023 drains (texts + autosave)');
    // [p6-FA] FA3 MF2: 8023[5] is op122 uid2 a5 b1 -> set 122 data 1 has 0 cuts, so uid2 has no live area.
    const uidLiveNow = async (uid) => parseHits((await oracle(page)).ds.rop6FieldHits || '').some((h) => h.name === `uid${uid}` && h.w > 0);
    // The 8023 texts left the published cast stale (field hits publish only on frontier taps): one neutral
    // tap republishes it ((640,30) hits no map-8 eventable: sprites none per q21, triggers y>=80/x>=831).
    await tapDesign(page, 640, 30, 'touch', 200);
    assert.ok(!(await uidLiveNow(2)), '8023 moved uid2 to set 122 data 1 (0 cuts): no live area');
    f = await fireUid(4, 'tap:field:8040');
    const after8040 = `${f.ds.rop6Block}/${f.ds.rop6Waits || 'quiet'}`;
    f = await fireUid(5, 'tap:field:8050');
    const after8050 = `${f.ds.rop6Block}/${f.ds.rop6Waits || 'quiet'}`;
    // The 8030 re-fire can ChangeMap (8035 leg -> map 131): drain
    // careful and stop at any verdict park.
    f = await fireUid(3, 'tap:field:8030', drainToQuietOrPark);
    // Second visits: the flag state moved (sw44/45 set, 8023 saved),
    // so the 8020/8040/8030 forks may route new legs. A parked
    // verdict STOPS the walk (named below); the roll twin replays.
    const waitsOf = (o) => (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const parkedVerdict = (o) => waitsOf(o).some((w) => w === 'minigame' || w === 'talent' || w === 'qte');
    let wallNote = '';
    // [p6-FA] MF4 + FA3 MF2: uid2 has no live area after 8023 (asserted above); the re-fire below runs
    // only if the live cast still lists uid2 (device: HitTest @0x203e54 -> GetAreaData @0x24de60).
    if (await uidLiveNow(2)) f = await fireUid(2, 'tap:field:8020', drainToQuietOrPark);
    if (waitsOf(f).includes('minigame')) {
      f = await playRollWin();
      assert.equal(f.ds.rop6Block, '8023', 're-win leg fires 8023 again');
      f = await drainFrontier();
    } else if (parkedVerdict(f)) {
      wallNote = `8020-refire parks ${waitsOf(f).join('+')}`;
    }
    const after8020b = `${f.ds.rop6Block}/${f.ds.rop6Waits || 'quiet'}`;
    if (!wallNote) {
      f = await fireUid(4, 'tap:field:8040', drainToQuietOrPark);
      if (parkedVerdict(f)) wallNote = `8040-refire parks ${waitsOf(f).join('+')}`;
    }
    if (!wallNote) {
      f = await fireUid(3, 'tap:field:8030', drainToQuietOrPark);
      if (parkedVerdict(f)) wallNote = `8030-rerefire parks ${waitsOf(f).join('+')}`;
    }
    const afterRefire = `${f.ds.rop6Block}/${f.ds.rop6Waits || 'quiet'}`;
    // USE-5 round: item 5 held since map 7, never used on map 8, and
    // 8020's op211 reads it. Armed USE at each event uid; a parked
    // verdict or a spent item 5 stops the round (both are findings).
    const use5Legs = [['uid2', 2, 8020], ['uid4', 4, 8040], ['uid5', 5, 8050], ['uid3', 3, 8030]];
    for (const [nm5, uid5n, band5] of use5Legs) {
      if (wallNote) break;
      if (uid5n === 2 && !(await uidLiveNow(2))) continue; // [p6-FA] MF4: 8023 removed uid2 (no live area, no USE target)
      f = await useArmedAt5(nm5, uid5n, band5, drainToQuietOrPark);
      if (waitsOf(f).includes('minigame')) {
        f = await playRollWin();
        f = await drainFrontier();
      } else if (parkedVerdict(f)) {
        wallNote = `USE-5 @${nm5} parks ${waitsOf(f).join('+')}`;
        break;
      }
      const hans = await heldQuiet();
      if (!hans.some((n) => /i5$/.test(n))) {
        wallNote = `USE-5 @${nm5} spent item 5 (hands [${hans.join(',')}])`;
        break;
      }
    }
    const afterUse5 = `${f.ds.rop6Block}/${f.ds.rop6Waits || 'quiet'}`;
    const wallBlock = f.ds.rop6Block || '?';
    const wallWaits = (f.ds.rop6Waits || '').split(',').filter(Boolean);
    const wallCast = parseHits(f.ds.rop6FieldHits || '').map((hh) => hh.name).join(',');
    let wallSlots = slots;
    if (wallWaits.length === 0 && wallBlock.indexOf('80') === 0 && !(f.ds.rop6Popup && f.ds.rop6Popup !== 'pending')) {
      wallSlots = await heldQuiet();
    }
    assert.deepEqual(errs, [], 'no page errors on the wall path');
    // [p6-QX2 MF2] every rush/release/slide leg the drain played must have WON (state success / struck === chain),
    // not merely cleared its wait — and the receipts are returned with the result (qx) instead of dropped.
    qxHandsWon(qxHands, 'wall-4000');
    return { coverage: { maps: [4, 5, 6, 7, 8], endings: [], features: ['rop6-pp-wall-4000-map8'] }, slots: wallSlots, qte: qteSeen, qx: qxHands, fork5017, fork5017tap, cast5: castAfter.slice(0, 160), roll: `${rollParked}->8023:23`, after8040, after8050, after8020b, afterRefire, afterUse5, wall: `${wallNote ? `${wallNote}@` : ''}${wallBlock}/${wallWaits.join('+') || 'quiet'}/${wallCast.slice(0, 120)}` };
  },
};

const rop6PpSf2ExitHub = {
  id: 'rop6-pp-sf2-exit-hub',
  title: 'P6-SF2 XS-G10: 2352 drains by touch and the scene-exit Push lands on the hub (rop6State=mainmenu, rop6ExitPush=hub:2)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'sf2', 'g10'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // HARNESS-ONLY entry (?block=2352, the mintSave2013 precedent): 2352 =
    // [op1, op80 field-move, op64 text, op77, op2]. ?block= steers the
    // entry scene but the boot still lands on title/screenrate, so drive
    // title -> Decision -> hub -> playEntry like the mint. Every later tap
    // is real touch; the exit itself is automatic (the device Push).
    await bootFresh(page, baseUrl, '&inspect=1&block=2352');
    await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
    await tapDesign(page, 640, 384, 'touch', 800, false);
    let s = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
    }, 30000, 'entry settles');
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
    await enterPlayInspect(page);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} block=${v.ds.rop6Block}` };
    }, 30000, 'play starts at the forced block');
    for (let taps = 0; taps < 60; taps += 1) {
      s = await oracle(page);
      if (s.ds.rop6State === 'mainmenu') break;
      await tapDesign(page, 640, 384, 'touch', 250, false);
    }
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} block=${v.ds.rop6Block}` };
    }, 30000, 'exit Push lands on the hub');
    assert.equal(s.ds.rop6ExitPush, 'hub:2', 'op77 pushed hub (arm 2 -> state 7 -> Push(3,1) = MainMenuState @0x1e2ee8)');
    assert.ok((s.ds.rop6Mainmenu || '').indexOf('hub:') === 0, 'hub mounted after the exit');
    assert.deepEqual(errs, [], 'no page errors on the exit path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-sf2-exit-hub'] }, state: s.ds.rop6State, exit: s.ds.rop6ExitPush };
  },
};

const rop6PpSf2ChallengeToast = {
  id: 'rop6-pp-sf2-challenge-toast',
  title: 'P6-SF2 XS-G8: 233095 drains by touch and the op199(68) cross toasts (rop6ChallengePop=[68], task-0x29 refused offline)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'sf2', 'g8'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // HARNESS-ONLY entry (?block=233095): [op1, op64x5, op199(id 68),
    // op195x2, op2]; row 68 = [-1,-1,1], so the first feed crosses.
    // ?block= steers the entry scene but the boot still lands on
    // title/screenrate, so drive title -> Decision -> hub -> playEntry
    // like the mint. Every later tap is real touch; the toast is
    // automatic (ShowChallPop).
    await bootFresh(page, baseUrl, '&inspect=1&block=233095');
    await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
    await tapDesign(page, 640, 384, 'touch', 800, false);
    {
      const e = await poll(page, async () => {
        const v = await oracle(page);
        return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
      }, 30000, 'entry settles');
      if (e.ds.rop6State === 'screenrate') {
        const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
        for (const r of [sr.touch1, sr.touchDecision]) {
          await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
        }
        await poll(page, async () => {
          const v = await oracle(page);
          return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
        }, 30000, 'hub mounts after Decision');
      }
    }
    await dismissEntryGuide(page, 'mainmenu');
    await enterPlayInspect(page);
    await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} block=${v.ds.rop6Block}` };
    }, 30000, 'play starts at the forced block');
    const s = await poll(page, async () => {
      const v = await oracle(page);
      if ((v.ds.rop6ChallengePop || '') !== '') return { ok: true, value: v };
      await tapDesign(page, 640, 384, 'touch', 250, false);
      return { ok: false, detail: `block=${v.ds.rop6Block} waits=${v.ds.rop6Waits}` };
    }, 60000, 'challenge toast publishes');
    assert.equal(s.ds.rop6ChallengePop, '[68]', 'the exact tier hit toasted id 68');
    assert.equal(s.ds.rop6ChallengePost, '68:offline', 'the task-0x29 post refused offline by name');
    assert.deepEqual(errs, [], 'no page errors on the toast path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-sf2-challenge-toast'] }, toast: s.ds.rop6ChallengePop };
  },
};

const rop6PpChoiceTwoTap = {
  id: 'rop6-pp-choice-two-tap',
  title: 'P6-C03 CHOICE-01/04: 3010 releases HIGHLIGHT then CONFIRM (ChangeAnsMot T @0x1b57b0), the branch fires after the TalkBack close; a release over no row (gap/corner/edge) answers NOTHING and uses no slop',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'choice', 'c03'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const save = await mintSave2013(page, baseUrl);
    await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch { /* noop */ } }, save);
    await bootFresh(page, baseUrl, '');
    await continueFromTitle(page);
    let o = await parkOnChoice(page, 180000 * TK_SLOW);
    assert.equal(o.ds.rop6ChoiceHits, 'row0:0,175,1350,85;row1:0,296,1350,85', `the 3010 anchored rows (${o.ds.rop6ChoiceHits})`);
    assert.equal(o.ds.rop6ChoiceSel, '-1:open:-', 'the untimed select opens unhighlighted');
    const hits0 = o.ds.rop6ChoiceHits;
    const cross0 = o.ds.rop6Cross || '';
    const slop0 = o.ds.rop6Slop || ''; // only the frontier route ever writes it (the choice slop is gone)
    assert.ok(!/^choice:/.test(slop0), `no choice slop was ever recorded on the way here (${slop0})`);
    // [P6-C03] CHOICE-04: the gap, the corner, and a point next to each half-open edge (BeenHit T @0x247d64).
    // A CSS px is 3.28 design units at this phone scale and the host floors twice (canvasPoint,
    // rop6ToDesign), so design y lands at floor(floor(y*234/768)*768/234): 280 -> 278, 295 (the gap's last
    // line) -> 292, 263 -> 262 — the closest a finger gets to row 0's edge, since 260 itself lands on 259,
    // a row-0 HIT. tests/rop6-dp-slop.test.js T8 pins the exact edges (259/260, 295/296) at design scale;
    // the live claim is the `miss:` leg itself (no row captured, nothing answered).
    const misses = [];
    for (const [x, y] of [[640, 280], [50, 50], [640, 263], [640, 295]]) {
      await tapDesign(page, x, y, 'touch', 300);
      o = await oracle(page);
      const m = /^miss:(\d+),(\d+)$/.exec(String(o.ds.rop6Choice || ''));
      assert.ok(m, `(${x},${y}) is a plain miss (${o.ds.rop6Choice})`);
      misses.push(`${x},${y}->${m[1]},${m[2]}`);
      assert.equal(o.ds.rop6ChoiceSel, '-1:open:-', 'a miss changes no select byte');
      assert.ok((o.ds.rop6Waits || '').includes('choice'), 'the select stays parked after a miss');
      assert.equal(o.ds.rop6Cross || '', cross0, 'a miss fires no branch');
      assert.equal(o.ds.rop6Slop || '', slop0, 'a miss consults no slop (the slop record is untouched)');
    }
    // [P6-C03 / A-01] DOWN capture: invalid drags (gap -> row0, row0 -> row1) capture nothing / release outside;
    // native ChangeAnsMot (0x1b57ca) requires CheckAreaTouchTypeState == 3 (release inside the captured element).
    await cdpDrag(page, 640, 280, 640, 217); // gap miss to row 0
    o = await oracle(page);
    assert.match(String(o.ds.rop6Choice || ''), /^miss:/, 'gap-to-row drag captures nothing at DOWN');
    assert.equal(o.ds.rop6ChoiceSel, '-1:open:-', 'invalid drag does not highlight');
    assert.equal(o.ds.rop6ChoiceSfx || '', '', 'invalid drag plays no sound');
    assert.ok((o.ds.rop6Waits || '').includes('choice'));
    assert.equal(o.ds.rop6Cross || '', cross0);

    await cdpDrag(page, 640, 217, 640, 338); // row 0 to row 1
    o = await oracle(page);
    assert.match(String(o.ds.rop6Choice || ''), /^miss:/, 'row0-to-row1 drag releases outside captured row 0');
    assert.equal(o.ds.rop6ChoiceSel, '-1:open:-', 'cross-row drag does not highlight');
    assert.equal(o.ds.rop6ChoiceSfx || '', '', 'invalid drag plays no sound');
    assert.ok((o.ds.rop6Waits || '').includes('choice'));
    assert.equal(o.ds.rop6Cross || '', cross0);

    await tapDesign(page, 640, 338, 'touch', 300); // row 1 centre
    o = await oracle(page);
    assert.equal(o.ds.rop6Choice, '1:hit:12:highlight', 'row 1 only HIGHLIGHTS');
    assert.equal(o.ds.rop6ChoiceSfx, 'select_first_select');
    assert.equal(o.ds.rop6ChoiceSel, '1:open:-');
    assert.match(o.ds.rop6ChoiceArtPlan || '', /^0:ans:1:\d+:100;1:sans:[01]:\d+:100$/, 'the swap paints SAns on row 1');
    await page.waitForTimeout(1500);
    o = await oracle(page);
    assert.ok((o.ds.rop6Waits || '').includes('choice'), 'a highlight answers nothing');
    assert.equal(o.ds.rop6Cross || '', cross0, 'a highlight fires no branch');
    assert.match(o.ds.rop6ChoiceArtPlan || '', /^0:ans:1:\d+:100;1:sans:1:\d+:100$/, 'the SAns appear settles into its steady loop');
    await tapDesign(page, 640, 217, 'touch', 300); // row 0
    o = await oracle(page);
    assert.equal(o.ds.rop6Choice, '0:hit:11:highlight', 'row 0 takes the highlight (the swap moves)');
    assert.equal(o.ds.rop6ChoiceSel, '0:open:-');
    await tapDesign(page, 640, 217, 'touch', 50); // row 0 again
    o = await oracle(page);
    assert.equal(o.ds.rop6Choice, '0:hit:11:confirm', 'the highlighted row CONFIRMS');
    assert.equal(o.ds.rop6ChoiceSfx, 'select_second_select');
    assert.match(o.ds.rop6ChoiceSel || '', /^0:locked:\d+$/, 'the confirm locks the select');
    assert.ok((o.ds.rop6Waits || '').includes('choice'), 'the fire waits for the TalkBack close');
    assert.equal(o.ds.rop6Cross || '', cross0, 'no branch before the close ends');
    assert.match(o.ds.rop6ChoiceArtPlan || '', /^0:(sans:2:\d+:\d+|hidden);1:(ans:2:\d+:\d+|hidden)$/, 'the close paints the rows');
    await tapDesign(page, 640, 338, 'touch', 50); // row 1 during the close
    o = await oracle(page);
    if ((o.ds.rop6Waits || '').includes('choice')) assert.equal(o.ds.rop6Choice, '1:hit:12:choice-confirm-locked', 'a release during the close is confirm-locked');
    o = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6Waits || '').includes('choice') ? { ok: false, detail: v.ds.rop6Waits } : { ok: true, value: v };
    }, 10000 * TK_SLOW, 'the select closes at the TalkBack end');
    const cross = String(o.ds.rop6Cross || '').split('>').filter(Boolean);
    assert.ok(cross.includes('select-answer:3011') && !cross.includes('select-answer:3012'), `row 0 fires 3011 (${o.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors on the two-tap path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-choice-two-tap'] }, hits: hits0, misses, final: cross[cross.length - 1] };
  },
};

const rop6PpChoiceTimedRow0 = {
  id: 'rop6-pp-choice-timed-row0',
  title: 'P6-C03: timed 39004 opens with row 0 pre-highlighted (SetSelectStart @0x1b4e32); ONE release confirms and fires 39006 after the close',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'pp', 'choice', 'c03'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await stagedPlay(page, baseUrl, 39004);
    let o = await parkOnChoice(page, 180000 * TK_SLOW);
    assert.equal(o.ds.rop6ChoiceSel, '0:open:-', 'the timed select opens on row 0');
    assert.match(o.ds.rop6ChoiceArtPlan || '', /^0:sans:1:/, 'row 0 paints its SAns steady loop');
    await tapDesign(page, 640, 217, 'touch', 50); // row 0 centre
    o = await oracle(page);
    assert.equal(o.ds.rop6Choice, '0:hit:6:confirm', 'a pre-highlighted row confirms on the FIRST release');
    assert.equal(o.ds.rop6ChoiceSfx, 'select_second_select');
    o = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6Waits || '').includes('choice') ? { ok: false, detail: v.ds.rop6Waits } : { ok: true, value: v };
    }, 10000 * TK_SLOW, 'the timed select closes');
    assert.ok(String(o.ds.rop6Cross || '').split('>').includes('select-answer:39006'), `row 0 fires 39006 (${o.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors on the timed choice path');
    return { coverage: { maps: [], endings: [], features: ['rop6-pp-choice-timed-row0'] }, sel: o.ds.rop6ChoiceSel };
  },
};

export const cases = [
  rop6PpChoiceTwoTap,
  rop6PpChoiceTimedRow0,
  rop6PpB1PortraitEntry,
  rop6PpB2EpisodeNewgame,
  rop6PpB4OptionsRoundtrip,
  rop6PpCellsSkipBacklog,
  rop6PpRow1ReleaseMenu,
  rop6PpRow0Slide,
  rop6PpLandscapeEntry,
  rop6PpDesktopEntry,
  rop6PpHubSummary,
  rop6PpHubCollection,
  rop6PpHubCharacter,
  rop6PpHubCharacterLandscape,
  rop6PpHubEvent,
  rop6PpMenuModes,
  rop6PpShopTheater,
  rop6PpWall4000Staging,
  rop6PpSf2ExitHub,
  rop6PpSf2ChallengeToast,
];
