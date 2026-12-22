/** RoP6 (회색도시 2) P6-MG1 production phone cases: every shipped minigame
 *  kind played BY A FINGER.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-mg-cases.mjs node scripts/qa-headless.mjs --filter rop6-mg- --workers 1
 *
 *  Rules honored: node `assert` + the Playwright page API only; every case
 *  is production mode (?game=6, NO ?inspect=1) driven by REAL touchscreen
 *  gestures (hasTouch profile). Each minigame opens from its staged block
 *  (a fresh engine save staged at block N through the engine's own save
 *  writer, then title -> ScreenRate -> hub -> continue by touch, then
 *  text/choice drains by touch), and the finger plays it to
 *  its win AND to its lose/cancel. Keys come from the shipped script000
 *  bytes (cited per case); the case still performs every tap/drag by touch
 *  (the key is the oracle, like the QTE window — never an auto-win).
 *  Staging note: ?block= boots arm defOffset 0 (fields arm bands at
 *  runtime), so post-verdict fires miss by name — the finger's proof is the
 *  verdict scp (sticky terminal) + the park release, not the block advance.
 *  Evidence is structured NUMBERS only (dataset records).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { minigameParked, minigameTargetsReady } from './lib/rop6-touch.mjs';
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

async function pollFast(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error('poll-timeout: ' + describe + ' :: ' + last);
    await page.waitForTimeout(50);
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
  await page.waitForTimeout(settleMs || 350);
  return m;
}

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  await cdpDragPath(page, [[x0, y0], [x1, y1]], 400, steps || 10);
}

/** A polyline drag through CDP touch events (arcs, zigzags, micro-steps). */
async function cdpDragPath(page, pts, settleMs, subdiv) {
  const path = [];
  const n = subdiv || 0;
  for (let i = 1; i < pts.length; i += 1) {
    path.push(pts[i - 1]);
    for (let k = 1; k <= n; k += 1) {
      const f = k / (n + 1);
      path.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]);
    }
  }
  path.push(pts[pts.length - 1]);
  const css = await page.evaluate((dpts) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    void c; // [p6-DP] PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
    return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
  }, path);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
  for (let i = 1; i < css.length; i += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[i].x, y: css[i].y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(settleMs ?? 400);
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

/** Production staged entry: a fresh engine save staged at block N (written
 *  through the engine's own save writer — harness-only staging, PP's
 *  transplant precedent), then title -> ScreenRate -> hub -> continue, all
 *  by real touch. Returns when play runs at block N. */
async function enterStagedBlock(page, base, block) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (N) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0); // the hub-continue twin gates on save epi >= 0 (mainmenu.js:302); no staged leg reads [GS+6]
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, block);
  await bootFresh(page, base, '');
  let r = await oracle(page);
  assert.ok((r.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (rop6Resume=${r.ds.rop6Resume})`);
  await tapDesign(page, 640, 384, 'touch', 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'mainmenu', `hub reached (block ${block})`);
  await dismissEntryGuide(page, 'mainmenu');
  await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1 hub-continue ANCHORED (1019,151,261,88) (PP continueWalk): rop6EnterPlay -> startBlock(N)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, `play starts (block ${block})`);
  assert.equal(s.ds.rop6Block, String(block), `play runs staged block ${block}`);
  return s;
}

// [p6-INT2] TK x MG: the guest ticks at a fixed 30 fps now (TK1-clock.md §4.1: a settle that
// covered N guest frames needs TK_SLOW = 2x the ms; TK applied it to the PP helpers, not here).
// Measured on the loop with TK's clock from 8021's text: tap -> delay (7 ticks) -> camera ->
// fieldzoom -> text at tap+10 ticks, so the old 300 ms read (18 ticks at the old 60 Hz host, past
// that text) lands at tap+9 ticks = the camera/fieldzoom window and the drain threw
// "unexpected waits [fieldzoom]" (2 of 2 INT2 runs; 1 of 2 on the rs tree, master + RS).
// Text 300 -> 600 ms, choice 400 -> 800 ms restore the old GUEST-time phase. No assertion changed.
const TK_SLOW = 2;

// [p6-SFB] INT2(a): waits the drain TOLERATES — motion parks the loop drives
// host-side (=== ROP6_VM_SEAM_KINDS.motion in src/game/rop6/vm.js, pinned
// equal in tests/rop6-sfb.test.js) clear on the next ticks with no finger, so
// the drain waits instead of throwing (the TK settle fix only moved the read
// past the camera/fieldzoom window; a loaded machine still lands inside it).
// Verdict parks (qte) and unknown waits still throw — nothing is auto-won.
export const ROP6_MG_DRAIN_MOTION = Object.freeze(['mono', 'field', 'fieldzoom', 'camera', 'camera2', 'flashlightcam', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay', 'network', 'clear', 'costume']);

/** The drain's pure decision for one waits snapshot: 'minigame' (done),
// 'choice' / 'text' (tap), 'empty' (settle), 'motion-wait' (wait a window,
// the park clears on the next ticks) or 'unexpected' (throw). */
export function rop6MgDrainStep(waits) {
  const w = (Array.isArray(waits) ? waits : []).filter(Boolean);
  if (w.includes('minigame')) return 'minigame';
  if (w.includes('choice')) return 'choice';
  if (w.includes('text')) return 'text';
  if (w.length === 0) return 'empty';
  if (w.every((k) => ROP6_MG_DRAIN_MOTION.includes(k))) return 'motion-wait';
  return 'unexpected';
}

/** Drain text/choice waits by touch until the minigame parks (or throw). */
async function drainToMinigame(page, block, budget) {
  await poll(page, async () => {
    const o = await oracle(page);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    return waits.length ? { ok: true, value: o } : { ok: false, detail: 'waits empty (entry settling)' };
  }, 15000, `waits surface (block ${block})`);
  let emptyStreak = 0;
  for (let i = 0; i < (budget || 40); i += 1) {
    const o = await oracle(page);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    const step = rop6MgDrainStep(waits); // [p6-SFB] INT2(a): one pure decision (motion parks wait, verdicts throw)
    if (step === 'minigame') return o;
    if (step === 'choice') {
      emptyStreak = 0;
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 1, `choice rows published at block ${block}`);
      await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 'touch', 400 * TK_SLOW); // [p6-INT2] TK x MG
      continue;
    }
    if (step === 'text') {
      emptyStreak = 0;
      await tapDesign(page, 640, 384, 'touch', 300 * TK_SLOW); // [p6-INT2] TK x MG
      continue;
    }
    if (step === 'motion-wait') { // [p6-SFB] INT2(a): a motion park clears on the next ticks with no finger — wait, never tap, never throw
      emptyStreak = 0;
      await page.waitForTimeout(250);
      continue;
    }
    if (step === 'empty') {
      const live = o.ds.rop6MinigameLive || '';
      if (live.indexOf('"terminal":true') >= 0) return o; // released between polls
      emptyStreak += 1;
      if (emptyStreak >= 8) throw new Error(`drain stalled at block ${block}: waits empty, no minigame (state=${o.ds.rop6State} block=${o.ds.rop6Block})`);
      await page.waitForTimeout(500);
      continue;
    }
    throw new Error(`drain hit unexpected waits [${waits.join(',')}] at block ${block}`);
  }
  throw new Error(`drain budget spent at block ${block} without a minigame park`);
}

const readLive = async (page) => {
  const o = await oracle(page);
  const raw = o.ds.rop6MinigameLive || '';
  return raw ? JSON.parse(raw) : null;
};

const readHits = async (page) => {
  const o = await oracle(page);
  return parseHits(o.ds.rop6MinigameHits);
};

async function waitLive(page, pred, timeoutMs, describe) {
  return poll(page, async () => {
    const o = await oracle(page);
    const raw = o.ds.rop6MinigameLive || '';
    const live = raw ? JSON.parse(raw) : null;
    if (live && pred(live, o.ds.rop6MinigameHits || '')) return { ok: true, value: live };
    return { ok: false, detail: 'live=' + JSON.stringify(live).slice(0, 120) };
  }, timeoutMs, describe);
}

async function waitTerminal(page, timeoutMs, describe) {
  return waitLive(page, (l) => l.terminal === true, timeoutMs, describe);
}

async function waitWaitsClear(page, timeoutMs, describe) {
  return poll(page, async () => {
    const o = await oracle(page);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    return waits.includes('minigame') ? { ok: false, detail: 'waits=' + waits.join(',') } : { ok: true, value: o };
  }, timeoutMs, describe);
}

const hitCenter = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });
const hitsByName = (hits) => { const m = new Map(); for (const h of hits) m.set(h.name, h); return m; };

const keyHitName = (ch) => (ch === '*' ? 'KeyStar' : ch === '#' ? 'KeySharp' : `Key${ch}`);

/** Tap one pad cell by its published hit name; returns the tap leg and the live snapshot from the same oracle read. */
async function tapPadCell(page, hits, name) {
  const h = hits.get(name);
  assert.ok(h, `hit ${name} published (${[...hits.keys()].join(',')})`);
  const c = hitCenter(h);
  await tapDesign(page, c.x, c.y, 'touch', 250);
  const o = await oracle(page);
  const raw = o.ds.rop6MinigameLive || '';
  return { leg: o.ds.rop6MinigameTap || '', live: raw ? JSON.parse(raw) : null };
}

/** Type a full code on a keypad/passDecode pad + ENTER, all by touch. */
async function typePadCode(page, code, opts = {}) {
  const hits = hitsByName(await readHits(page));
  const digits = String(code);
  for (let i = 0; i < digits.length; i += 1) {
    const { leg, live } = await tapPadCell(page, hits, keyHitName(digits[i]));
    assert.ok(leg.indexOf(':key:') >= 0, `digit ${digits[i]} routes (${leg})`);
    if (opts.passDecode) {
      assert.ok(live, `passDecode live snapshot after digit ${digits[i]}`);
      assert.equal(live.game, 'passDecode', `passDecode digit ${digits[i]} game (game=${live.game})`);
      assert.equal(live.mode, 0, `passDecode digit ${digits[i]} lands in mode 0 (mode=${live.mode})`);
      assert.equal(live.count, i + 1, `passDecode digit ${digits[i]} count (input=${JSON.stringify(live.input)})`);
      assert.deepEqual(Array.isArray(live.input) ? live.input.slice(0, i + 1) : [], [...digits.slice(0, i + 1)], `passDecode input prefix ${digits.slice(0, i + 1)} (input=${JSON.stringify(live.input)})`);
    }
  }
  const { leg: eleg } = await tapPadCell(page, hits, 'KeyEnter');
  assert.ok(eleg.indexOf(':enter') >= 0, `ENTER routes (${eleg})`);
}

/** Roll one wheel to its target by drags (closed loop on live wheels). */
async function rollWheelTo(page, hits, wi, target, assertFirst) {
  const h = hits.get(`W${wi}`);
  assert.ok(h, `strip W${wi} published`);
  const cx = h.x + (h.w >> 1);
  const cy = h.y + (h.h >> 1);
  let first = true;
  for (let guard = 0; guard < 8; guard += 1) {
    const live = await readLive(page);
    if (live && live.terminal) return live;
    const cur = live.wheels[wi];
    if (cur === target) return live;
    const up = (target - cur + 10) % 10;
    const dn = (cur - target + 10) % 10;
    const dirUp = up <= dn;
    const steps = dirUp ? up : dn;
    const span = steps * 31 + 15;
    await cdpDrag(page, cx, dirUp ? cy + span / 2 : cy - span / 2, cx, dirUp ? cy - span / 2 : cy + span / 2, Math.max(6, steps * 2));
    const after = await readLive(page);
    if (first && assertFirst) {
      first = false;
      const expect = dirUp ? (cur + steps) % 10 : (cur - steps + 10) % 10;
      assert.equal(after.wheels[wi], expect, `byte direction rule: drag ${dirUp ? 'up=+1' : 'down=-1'} (w${wi} ${cur} to ${after.wheels[wi]}, want ${expect})`);
    }
  }
  throw new Error(`wheel ${wi} never reached ${target}`);
}

const rop6MgRoll = {
  id: 'rop6-mg-roll',
  title: 'P6-MG1 rollNumber by touch: 8021 wins to scp 23 by wheel drags, 8022 cancel loses to scp 24',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'roll'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN at 8021 (T231 key 3195 win 23 lose 24 — the PP wall block).
    await enterStagedBlock(page, baseUrl, 8021);
    await drainToMinigame(page, 8021, 40);
    let live = await waitLive(page, minigameParked('rollNumber', (l) => Array.isArray(l.wheels)), 15000, 'roll parks');
    assert.deepEqual(live.wheels, [0, 0, 0, 0], 'wheels start 0000 (T __Init @0x1fe3a1)');
    const hits = hitsByName(await readHits(page));
    assert.ok(hits.has('W0') && hits.has('W3') && hits.has('CancelBtn'), 'roll strips + cancel published');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:rollNumber', 'roll overlay paints');
    const key = [3, 1, 9, 5];
    for (let i = 0; i < 4; i += 1) await rollWheelTo(page, hits, i, key[i], i === 0);
    const term = await waitTerminal(page, 15000, 'roll win terminal');
    assert.equal(term.verdictScp, 23, 'roll win fires scp 23 (u16@12 of the T231 command)');
    s = await waitWaitsClear(page, 15000, 'roll win releases the park');
    assert.equal(term.game, 'rollNumber', 'terminal names the game');
    // LOSE at 8022 by the cancel button (same spec, fresh boot).
    await enterStagedBlock(page, baseUrl, 8022);
    await drainToMinigame(page, 8022, 40);
    await waitLive(page, minigameParked('rollNumber'), 15000, 'roll parks (lose boot)');
    const hits2 = hitsByName(await readHits(page));
    const w0 = hits2.get('W0'); // tap path routes (A1 upper-half=+1 assumed; the byte proof is the drag rule above)
    await tapDesign(page, w0.x + (w0.w >> 1), w0.y + 100, 'touch', 300);
    const tapped = await readLive(page);
    assert.equal(tapped.wheels[0], 1, 'upper-half tap steps W0 to 1 (tap path routes)');
    const cc = hitCenter(hits2.get('CancelBtn'));
    await tapDesign(page, cc.x, cc.y, 'touch', 400);
    const term2 = await waitTerminal(page, 15000, 'roll cancel terminal');
    assert.equal(term2.verdictScp, 24, 'roll cancel fires scp 24 (u16@14)');
    await waitWaitsClear(page, 15000, 'roll cancel releases the park');
    assert.deepEqual(errs, [], 'no page errors on the roll path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-roll'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

const rop6MgKeypad = {
  id: 'rop6-mg-keypad',
  title: 'P6-MG1 keypad by touch: 9400 wins "1189" to scp 25, wrong code loses to scp 26',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'keypad'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN: 9400 key "1189" (T228 u32@8=1087 -> bank text "1189"), win 25.
    await enterStagedBlock(page, baseUrl, 9400);
    await drainToMinigame(page, 9400, 10);
    await waitLive(page, minigameParked('keypad'), 15000, 'keypad parks');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:keypad', 'keypad overlay paints');
    await typePadCode(page, '1189');
    const term = await waitTerminal(page, 20000, 'keypad win terminal (pause 60 + outro 11 ticks)');
    assert.equal(term.verdictScp, 25, 'keypad win fires scp 25');
    await waitWaitsClear(page, 15000, 'keypad win releases the park');
    // LOSE: wrong last digit.
    await enterStagedBlock(page, baseUrl, 9400);
    await drainToMinigame(page, 9400, 10);
    await waitLive(page, minigameParked('keypad'), 15000, 'keypad parks (lose boot)');
    await typePadCode(page, '1188');
    const term2 = await waitTerminal(page, 20000, 'keypad lose terminal');
    assert.equal(term2.verdictScp, 26, 'keypad wrong code fires scp 26');
    await waitWaitsClear(page, 15000, 'keypad lose releases the park');
    assert.deepEqual(errs, [], 'no page errors on the keypad path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-keypad'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

async function playKeypadBoot(page, baseUrl, block, code, wantScp, label) {
  await enterStagedBlock(page, baseUrl, block);
  await drainToMinigame(page, block, 20);
  await waitLive(page, minigameParked('keypad'), 15000, `keypad parks (${label})`);
  await typePadCode(page, code);
  const term = await waitTerminal(page, 20000, `keypad terminal (${label})`);
  assert.equal(term.verdictScp, wantScp, `${label} fires scp ${wantScp}`);
  await waitWaitsClear(page, 15000, `keypad release (${label})`);
  return term;
}

const rop6MgKeypadVariants = {
  id: 'rop6-mg-keypad-variants',
  title: 'P6-MG1 keypad variants by touch: type2 359026 + morse 2351 win and lose',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'keypad'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // CreateType2: 359026 key "82871061101" (11 chars, T229), win 27 / lose 28.
    const t2w = await playKeypadBoot(page, baseUrl, 359026, '82871061101', 27, 'type2 win');
    const t2l = await playKeypadBoot(page, baseUrl, 359026, '82871061100', 28, 'type2 lose');
    // Morse: 2351 key "1358" (T230), win 351 / lose 352.
    const mow = await playKeypadBoot(page, baseUrl, 2351, '1358', 351, 'morse win');
    const mol = await playKeypadBoot(page, baseUrl, 2351, '1359', 352, 'morse lose');
    assert.deepEqual(errs, [], 'no page errors on the variant path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-keypad-variants'] }, t2: [t2w.verdictScp, t2l.verdictScp], morse: [mow.verdictScp, mol.verdictScp] };
  },
};

const rop6MgPassDecode = {
  id: 'rop6-mg-passdecode',
  title: 'P6-MG1 passDecode by touch: 357037 wins "962" to scp 35, tries-exhaust loses to scp 36',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'passdecode'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN: 357037 key "962" maxTries 6 (T233), win 35.
    await enterStagedBlock(page, baseUrl, 357037);
    await drainToMinigame(page, 357037, 10);
    let live = await waitLive(page, minigameParked('passDecode', (l) => l.mode === 0), 15000, 'passDecode parks at mode 0');
    assert.equal(live.maxTries, 6, 'maxTries 6 from the T233 bytes');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:passDecode', 'passDecode overlay paints');
    await typePadCode(page, '962', { passDecode: true });
    const term = await waitTerminal(page, 20000, 'passDecode win terminal');
    assert.equal(term.verdictScp, 35, 'passDecode win fires scp 35');
    await waitWaitsClear(page, 15000, 'passDecode win releases the park');
    // LOSE: six wrong codes exhaust the tries.
    await enterStagedBlock(page, baseUrl, 357037);
    await drainToMinigame(page, 357037, 10);
    await waitLive(page, minigameParked('passDecode', (l) => l.mode === 0), 15000, 'passDecode parks at mode 0 (lose boot)');
    for (let t = 0; t < 6; t += 1) {
      await typePadCode(page, '000', { passDecode: true });
      if (t < 5) await waitLive(page, (l, rawHits) => !l.terminal && l.game === 'passDecode' && l.mode === 0 && l.tries === t + 1 && minigameTargetsReady('passDecode', rawHits), 15000, `tries climb to ${t + 1} (model counts UP to maxTries)`);
    }
    const term2 = await waitTerminal(page, 20000, 'passDecode lose terminal');
    assert.equal(term2.verdictScp, 36, 'tries-exhaust fires scp 36');
    await waitWaitsClear(page, 15000, 'passDecode lose releases the park');
    assert.deepEqual(errs, [], 'no page errors on the passDecode path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-passdecode'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

/** Parse the dial centre hit `C:cx,cy,60,160`. */
const parseDialC = (hits) => {
  const raw = String(hits || '');
  const m = /(?:^|;)C:(-?\d+),(-?\d+),(\d+),(\d+)/.exec(raw);
  return m ? { cx: +m[1], cy: +m[2], lo: +m[3], hi: +m[4] } : null;
};

/** One clockwise arc that EXITS the ring (unarm, no commit) for closed-loop dialling. */
async function dialArcExit(page, cx, cy, radius, fromDeg, toDeg, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI / 180;
    pts.push([cx + radius * Math.cos(a), cy - radius * Math.sin(a)]);
  }
  const aEnd = toDeg * Math.PI / 180;
  pts.push([cx + 200 * Math.cos(aEnd), cy - 200 * Math.sin(aEnd)]); // outside 160: move-outside unarms
  await cdpDragPath(page, pts, 300);
  const o = await oracle(page);
  return o.ds.rop6MinigameTap || '';
}

/** Dial wheel `wi` to `target` closed-loop (arcs + exit-ring stages, then a tap-commit). */
async function dialWheelTo(page, cx, cy, wi, target) {
  const R = 130;
  for (let guard = 0; guard < 10; guard += 1) {
    const live = await readLive(page);
    if (live.terminal) return live;
    assert.equal(live.wheelIdx, wi, `still dialling wheel ${wi}`);
    const r5 = live.r5;
    if (r5 === target) {
      await tapDesign(page, cx + R, cy, 'touch', 350); // press+lift on the ring commits the wheel
      const o = await oracle(page);
      assert.ok((o.ds.rop6MinigameTap || '').indexOf('dialLock:commit') >= 0, `wheel ${wi} commits (${o.ds.rop6MinigameTap})`);
      return readLive(page);
    }
    const err = (target - r5 + 50) % 50; // clockwise detents (clockwise = r5++, T @0x1fb482)
    const deg = Math.max(Math.min(err * 7.2, 60) - 1.5, 10); // undershoot bias, but >= one full detent (sub-detent gestures shed nothing)
    const leg = await dialArcExit(page, cx, cy, R, 90, 90 - deg, 10);
    assert.ok(leg.indexOf('move-outside-ring') >= 0, `stage arc unarms without commit (${leg})`);
  }
  throw new Error(`wheel ${wi} never reached r5 ${target}`);
}

const rop6MgDial = {
  id: 'rop6-mg-dial',
  title: 'P6-MG1 dialLock by touch: 222075 dials (6,33,35) to scp 76, wrong commits lose to scp 77',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'dial'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN: 222075 key (6,33,35) count 3 (T232), win 76.
    await enterStagedBlock(page, baseUrl, 222075);
    await drainToMinigame(page, 222075, 10);
    await waitLive(page, minigameParked('dialLock', (l) => l.mode === 0), 15000, 'dial intro runs to mode 0');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:dialLock', 'dial overlay paints');
    const dc = parseDialC(s.ds.rop6MinigameHits);
    assert.ok(dc, `dial centre published (${s.ds.rop6MinigameHits})`);
    const key = [6, 33, 35];
    for (let wi = 0; wi < 3; wi += 1) await dialWheelTo(page, dc.cx, dc.cy, wi, key[wi]);
    const term = await waitTerminal(page, 20000, 'dial win terminal');
    assert.equal(term.verdictScp, 76, 'dial win fires scp 76');
    await waitWaitsClear(page, 15000, 'dial win releases the park');
    // LOSE: three ring-taps commit r5 0/0/0 (wrong) -> scp 77.
    await enterStagedBlock(page, baseUrl, 222075);
    await drainToMinigame(page, 222075, 10);
    await waitLive(page, minigameParked('dialLock', (l) => l.mode === 0), 15000, 'dial parks (lose boot)');
    s = await oracle(page);
    const dc2 = parseDialC(s.ds.rop6MinigameHits);
    for (let wi = 0; wi < 3; wi += 1) await tapDesign(page, dc2.cx + 130, dc2.cy, 'touch', 350);
    const term2 = await waitTerminal(page, 20000, 'dial lose terminal');
    assert.equal(term2.verdictScp, 77, 'dial wrong commits fire scp 77');
    await waitWaitsClear(page, 15000, 'dial lose releases the park');
    assert.deepEqual(errs, [], 'no page errors on the dial path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-dial'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

const xov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w;
const yov = (a, b) => a.y < b.y + b.h && b.y < a.y + a.h;

/** One press+drag+lift micro-gesture at the live fat-box centre, clamped
 *  on-screen (the +dx move lands pos+dx via the grab offset, exact to the
 *  design-floor ±2px). The move carries a +10 y-wiggle: sub-slop straight
 *  moves are dropped as taps by the touch stack, so a bare +1/+2 would
 *  never reach the model (the model reads x only; the wiggle is inert).
 *  `live` skips the re-read when the caller holds a fresh snapshot. */
async function pickStep(page, dx, live) {
  const l = live || await readLive(page);
  const fb = l.pickFat;
  const px = Math.min(1260, Math.max(20, Math.floor(fb.x + fb.w / 2)));
  const py = Math.min(738, Math.max(20, Math.floor(fb.y + fb.h / 2)));
  await cdpDragPath(page, [[px, py], [px + dx, py + 10]], 120);
}

/** Tip (right edge) of the thin judging box in design px — the only pick
 *  coordinate the device tests (areas22 #2 is a 732px shaft; the tip is
 *  pos, minigame.js pickBox/pinBox/checks). */
const pickTip = (live) => live.pickThin.x + live.pickThin.w;

/** Wait for the current pin's WIDE win-crossing window: armed mid-sweep
 *  (cuts 9..20 of the cuts-7..29 y-clear run — even a 6-tick round trip
 *  lands the judging tick inside the clear run). Returns fresh live. */
async function waitWinWindow(page) {
  return pollFast(page, async () => {
    const l = await readLive(page);
    if (l.terminal) return { ok: true, value: l };
    const pin = l.pins[l.idx];
    if (!pin) return { ok: true, value: l }; // idx == count: nothing left to cross
    const ok = pin.rec7 === 0 && pin.cut >= 9 && pin.cut <= 20;
    return ok ? { ok: true, value: l }
      : { ok: false, detail: `idx=${l.idx} rec7=${pin.rec7} cut=${pin.cut}` };
  }, 60000, 'armed mid-sweep window (rec7 0, cut 9..20)');
}

/** Tip-crossing win driver (T225 set 0): per pin, fast unguarded hops while
 *  the landing stays 14px x-clear of the pin's left edge, then ONE
 *  window-guarded +12 hop across it (the gesture replays atomically between
 *  ticks, lift-grace skips a tick, and the judging tick sees y-clear and
 *  advances idx the same tick — each crossing risks exactly one tick).
 *  After the last pin no death leg can fire, so the tip rushes the
 *  keyhole. Short landings are x-clear-safe and simply retry. */
async function drivePickWin(page) {
  for (let guard = 0; guard < 400; guard += 1) {
    const live = await readLive(page);
    if (live.terminal) return live;
    if (live.mode !== 0) { await page.waitForTimeout(100); continue; }
    const tip = pickTip(live);
    if (live.idx >= live.count) { // rush: no death legs left — any tip past the keyhole wins
      if (xov(live.pickThin, live.endZone) && yov(live.pickThin, live.endZone)) { await page.waitForTimeout(100); continue; }
      await pickStep(page, 16, live);
      continue;
    }
    const edge = live.pins[live.idx].box.x;
    if (tip > edge) { await page.waitForTimeout(100); continue; } // crossed; idx catches up on the next judged tick
    if (tip > edge - 14) { // the +12 hop may cross: guard it with the window
      const fresh = await waitWinWindow(page);
      if (fresh.terminal) return fresh;
      await pickStep(page, 12, fresh);
    } else {
      await pickStep(page, Math.max(10, Math.min(32, Math.floor(edge - 14 - tip))), live);
    }
  }
  throw new Error('lockpick win driver exhausted its gesture budget');
}

/** Tight trap poll: back-to-back reads for the overlap-run START (armed
 *  cuts 0..1 — the judging tick then lands inside cuts 0..6). No sleep:
 *  each read is ~1 tick, so detection costs ~2 ticks of the ~5-7 tick
 *  run. Returns the detection snapshot (fresh fat box, no re-read). */
async function waitKillWindow(page) {
  const t0 = Date.now();
  for (;;) {
    const l = await readLive(page);
    if (l.terminal) return l;
    const pin = l.pins[l.idx];
    if (!pin) return l;
    if (l.mode === 0 && pin.rec7 === 0 && pin.cut <= 1) return l;
    if (Date.now() - t0 > 60000) throw new Error(`poll-timeout: kill window :: idx=${l.idx} rec7=${pin.rec7} cut=${pin.cut}`);
  }
}

/** Death driver: per pin, hop to the foothold (tip within 14px x-clear of
 *  the pin's left edge), then step +12 in exactly on the overlap-run
 *  start. A survived pin (round-trip outran the run) is simply passed and
 *  the next pin gets its own trap. Returns 'dead' or 'passed' (all three
 *  survived — the caller re-stages and retries). */
async function drivePickDeath(page) {
  for (let guard = 0; guard < 400; guard += 1) {
    const live = await readLive(page);
    if (live.terminal) return 'dead';
    if (live.mode !== 0) { await page.waitForTimeout(100); continue; }
    if (live.idx >= live.count) return 'passed';
    const tip = pickTip(live);
    const edge = live.pins[live.idx].box.x;
    if (tip > edge) { await page.waitForTimeout(100); continue; }
    if (tip > edge - 14) {
      const fresh = await waitKillWindow(page);
      if (fresh.terminal) return 'dead';
      if (fresh.idx >= fresh.count) return 'passed';
      await pickStep(page, 12, fresh); // into the pin on the overlap run
    } else {
      await pickStep(page, Math.max(10, Math.min(32, Math.floor(edge - 14 - tip))), live);
    }
  }
  throw new Error('lockpick death driver exhausted its gesture budget');
}

const rop6MgLockpick = {
  id: 'rop6-mg-lockpick',
  title: 'P6-MG1 lockpick by touch: 36025 careful crossing wins to scp 22, armed-pin touch loses to scp 23',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'lockpick'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN: 36025 cylinder set 0 (T225), win 22.
    await enterStagedBlock(page, baseUrl, 36025);
    await drainToMinigame(page, 36025, 10);
    await waitLive(page, minigameParked('lockpick', (l) => l.mode === 0), 15000, 'lockpick intro runs to mode 0');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:lockpick', 'lockpick overlay paints');
    await drivePickWin(page);
    const term = await waitTerminal(page, 20000, 'lockpick win terminal');
    assert.equal(term.verdictScp, 22, 'lockpick crossing fires scp 22');
    await waitWaitsClear(page, 15000, 'lockpick win releases the park');
    // LOSE: touch an armed pin (a survived run re-stages and retries —
    // three traps per run, each ~coin-flip-or-better, so three runs are
    // ~certain while every attempt is still a real finger).
    let term2 = null;
    for (let attempt = 0; attempt < 3 && !term2; attempt += 1) {
      await enterStagedBlock(page, baseUrl, 36025);
      await drainToMinigame(page, 36025, 10);
      await waitLive(page, minigameParked('lockpick', (l) => l.mode === 0), 15000, `lockpick parks (lose boot ${attempt})`);
      if (await drivePickDeath(page) === 'dead') term2 = await waitTerminal(page, 20000, 'lockpick death terminal');
    }
    assert.ok(term2, 'an armed-pin touch died within 3 attempts');
    assert.equal(term2.verdictScp, 23, 'armed-pin touch fires scp 23');
    await waitWaitsClear(page, 15000, 'lockpick lose releases the park');
    assert.deepEqual(errs, [], 'no page errors on the lockpick path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-lockpick'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

const rop6MgScratch = {
  id: 'rop6-mg-scratch',
  title: 'P6-MG1 scratch by touch: 178301 rubs to 80% for scp 302, cancel loses to scp 303',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'mg', 'minigame', 'scratch'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    // WIN: 178301 (T227 key 0), win 302.
    await enterStagedBlock(page, baseUrl, 178301);
    await drainToMinigame(page, 178301, 10);
    await waitLive(page, minigameParked('scratch'), 15000, 'scratch parks');
    let s = await oracle(page);
    assert.equal(s.ds.rop6MinigamePaint, 'painted:scratch', 'scratch overlay paints');
    const area = hitsByName(await readHits(page)).get('area');
    assert.ok(area, `scratch area published (${s.ds.rop6MinigameHits})`);
    for (let stroke = 0; stroke < 48; stroke += 1) {
      const live = await readLive(page);
      if (live && live.terminal) break;
      const y = area.y + 8 + ((stroke * 15) % Math.max(1, area.h - 16));
      const ltr = stroke % 2 === 0;
      const pts = [];
      for (let k = 0; k <= 12; k += 1) {
        const f = ltr ? k / 12 : 1 - k / 12;
        pts.push([area.x + 8 + (area.w - 16) * f, y]);
      }
      await cdpDragPath(page, pts, 200);
    }
    const term = await waitTerminal(page, 15000, 'scratch win terminal');
    assert.equal(term.verdictScp, 302, 'scratch 80% fires scp 302');
    await waitWaitsClear(page, 15000, 'scratch win releases the park');
    // LOSE: the cancel button.
    await enterStagedBlock(page, baseUrl, 178301);
    await drainToMinigame(page, 178301, 10);
    await waitLive(page, minigameParked('scratch'), 15000, 'scratch parks (lose boot)');
    const cc = hitCenter(hitsByName(await readHits(page)).get('CancelBtn'));
    await tapDesign(page, cc.x, cc.y, 'touch', 400);
    const term2 = await waitTerminal(page, 15000, 'scratch cancel terminal');
    assert.equal(term2.verdictScp, 303, 'scratch cancel fires scp 303');
    await waitWaitsClear(page, 15000, 'scratch cancel releases the park');
    assert.deepEqual(errs, [], 'no page errors on the scratch path');
    return { coverage: { maps: [], endings: [], features: ['rop6-mg-scratch'] }, win: term.verdictScp, lose: term2.verdictScp };
  },
};

export const cases = [
  rop6MgRoll,
  rop6MgKeypad,
  rop6MgKeypadVariants,
  rop6MgPassDecode,
  rop6MgDial,
  rop6MgLockpick,
  rop6MgScratch,
];
