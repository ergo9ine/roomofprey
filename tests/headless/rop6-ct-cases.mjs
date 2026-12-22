/** RoP6 (회색도시 2) track CT production phone cases: the countdown timers
 *  are SHOWN, a player who WAITS gets the expiry, and a save written inside
 *  a countdown continues with it (the position blob's `timer` carry).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ct-cases.mjs node scripts/qa-headless.mjs --filter rop6-ct- --workers 1
 *
 *  Rules honored: node `assert` + the Playwright page API only; production
 *  mode (?game=6, NO ?inspect=1) on the hasTouch phone profile; every entry
 *  is the MG1 staging lane (a fresh engine save at block N through the
 *  engine's own save writer, then title -> ScreenRate -> hub -> continue, all
 *  by real touch) and every text is advanced by a real tap. Waiting is the
 *  player's action here: the cases poll the page's state ORACLE (canvas
 *  dataset rop6Timer / rop6TimerFired / rop6Block / rop6Waits), never a fixed
 *  sleep, until the engine's own expiry fires. Pixels are sampled as
 *  NUMBERS (getImageData), never viewed.
 *  Byte citations: src/game/rop6/timer.js, .analysis/rop6/audit/CT1-timers.md.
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
    // [p6-INT3] DP PH-15: the backing is css x min(dpr, 2); rop6ToDesign divides by the CSS
    // size, so a design tap maps through the CSS rect (was c.width/c.height: 2x on the phone).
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

async function bootFresh(page, base) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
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

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push('pageerror:' + String(err && err.message ? err.message : err).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + String(m.text()).slice(0, 160)); });
  return errs;
}

/** MG1's staged production entry (save at N -> title -> ScreenRate -> hub ->
 *  continue, all by touch). Returns when play runs at block N. `extra` joins
 *  the position blob (e.g. the loop's own `timer` carry shape). */
async function enterStagedBlock(page, base, block, extra = {}) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate(async ([N, more]) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0); // the hub-continue twin gates on save epi >= 0 (mainmenu.js:302)
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0], ...more }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, [block, extra]);
  await bootFresh(page, base);
  let r = await oracle(page);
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
  await tapDesign(page, 1149, 195, 800); // [p6-VPF] F1 hub-continue ANCHORED (1019,151,261,88): rop6EnterPlay -> startBlock(N)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, `play starts (block ${block})`);
  assert.equal(s.ds.rop6Block, String(block), `play runs staged block ${block}`);
  return s;
}

const waitsOf = (o) => String(o.ds.rop6Waits || '').split(',').filter(Boolean);
/** rop6Timer = `<slot>:<P|R><+|->:<remainingMs>:<script>` per armed slot. */
function timerSlot(o, idx) {
  for (const part of String(o.ds.rop6Timer || '').split('|').filter(Boolean)) {
    const m = /^(\d):([PR])([+-]):(-?\d+):(-?\d+)$/.exec(part);
    if (m && Number(m[1]) === idx) return { idx, running: m[2] === 'R', on: m[3] === '+', remainingMs: Number(m[4]), script: Number(m[5]) };
  }
  return null;
}
const hangul = (t) => [...String(t || '')].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);

/** Count white sprite digits in the three 54x52 design cells at x=560,618,676.
 *  The temporary gold fallback disappears once the image font loads. */
async function countdownInk(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const g = c.getContext('2d');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const y0 = Math.floor(40 * sy);
    const w = Math.max(1, Math.ceil(54 * sx));
    const h = Math.max(1, Math.ceil(52 * sy));
    const groups = [560, 618, 676].map((x) => {
      const px = g.getImageData(Math.floor(x * sx), y0, w, h).data;
      let lit = 0;
      for (let i = 0; i < px.length; i += 4) {
        if (px[i] >= 220 && px[i + 1] >= 220 && px[i + 2] >= 220) lit += 1;
      }
      return lit;
    });
    return { ink: groups.reduce((a, b) => a + b, 0), groups, w, h };
  });
}

/** The select gauge's stand-in ink (#ffd479) inside its design rect (image
 *  0x147/1, 169x19 at x 558, y 62 — hudTimerOps, pinned by tests/
 *  rop6-timer.test.js). Numbers only. */
async function gaugeInk(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const g = c.getContext('2d');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const x0 = Math.floor(558 * sx);
    const y0 = Math.floor(62 * sy);
    const w = Math.max(1, Math.ceil(169 * sx));
    const h = Math.max(1, Math.ceil(19 * sy));
    const px = g.getImageData(x0, y0, w, h).data;
    let ink = 0;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i] >= 200 && px[i + 1] >= 160 && px[i + 1] <= 235 && px[i + 2] >= 60 && px[i + 2] <= 170) ink += 1;
    }
    return { ink, w, h };
  });
}

/** Advance text waits by touch until a predicate on the oracle holds. */
async function tapTextsUntil(page, pred, budget, describe) {
  for (let i = 0; i < budget; i += 1) {
    const o = await oracle(page);
    if (pred(o)) return o;
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
      continue;
    }
    const w = waitsOf(o);
    if (w.includes('text') && !w.includes('choice')) { await tapDesign(page, 640, 384, 300); continue; } // never answer a choice by accident
    await page.waitForTimeout(200);
  }
  throw new Error(`tap budget spent: ${describe}`);
}

// ---------------------------------------------------------------------------
// [V-CT mustFix 2] THE RATE ON A FAST DISPLAY. With TK's fixed 30 fps stepper
// (src/game/rop6/stepper.js; the CT frame runs inside rop6TkTickBody) a
// countdown counts GUEST ticks (33 ms each), so it loses ~1,000 ms per real
// second whatever the refresh. Before TK the host ticked once per display
// frame: 2x fast at 60 Hz, 4x at 120 Hz. The rows below are TK's delivered-
// rate rows (tests/headless/rop6-tk-cases.mjs), measured inside the page.
// ---------------------------------------------------------------------------

const PERIOD_MS = 33; // cNixSystem::SetFps 1000/30 (__aeabi_idiv @0x297a5c) = timer.js ROP6_TIMER_TICK_MS
const RATE_HZ = [60, 120];
const CLEARLY_FASTER_HZ = 40; // TK's rule: a display slower than this cannot tell a fixed clock from a per-frame tick
const DELIVERY_TOLERANCE = 0.06;

/** The simulated display — a copy of TK's `installRafDriver` (rop6-tk-cases.mjs)
 *  without its paint probe: before any page script, requestAnimationFrame is
 *  driven on an absolute real-time lattice at a settable rate; every callback
 *  gets the lattice time (what a vsync-locked display hands a page) and a late
 *  timer drops the points it missed. The app is unmodified. */
function installRafDriver({ hz }) {
  const d = { hz, t0: performance.now(), k: 0, id: 0, queue: [], timer: 0, frames: 0, logging: false, log: [], probe: null };
  window.__tkRaf = d;
  const schedule = () => {
    if (d.timer || !d.queue.length) return;
    const period = 1000 / d.hz;
    const now = performance.now();
    const k = Math.floor((now - d.t0) / period + 1e-9);
    d.timer = setTimeout(pump, Math.max(0, d.t0 + (k + 1) * period - now));
  };
  const pump = () => {
    d.timer = 0;
    const period = 1000 / d.hz;
    const k = Math.floor((performance.now() - d.t0) / period + 1e-6);
    if (k <= d.k) { schedule(); return; }
    d.k = k;
    const ts = d.t0 + k * period;
    const cbs = d.queue;
    d.queue = [];
    d.frames += 1;
    for (const entry of cbs) {
      try { entry[1](ts); } catch (error) { setTimeout(() => { throw error; }, 0); }
    }
    if (d.logging) {
      let v = -1;
      try { v = d.probe ? d.probe() : -1; } catch { v = -2; }
      d.log.push([ts, v]);
    }
    schedule();
  };
  window.requestAnimationFrame = (cb) => { d.id += 1; d.queue.push([d.id, cb]); schedule(); return d.id; };
  window.cancelAnimationFrame = (id) => { d.queue = d.queue.filter((e) => e[0] !== id); };
  d.setHz = (h) => { d.hz = h; d.t0 = performance.now(); d.k = 0; if (d.timer) { clearTimeout(d.timer); d.timer = 0; } schedule(); };
}

/** TK's deliveredRow: a row is judged at the refresh the driver DELIVERED and
 *  counts only when that ran clearly faster than the 30 Hz guest rate. */
function deliveredRow(caseId, hz, displayHz) {
  const delivered = Math.abs(displayHz - hz) <= hz * DELIVERY_TOLERANCE;
  const counted = displayHz >= CLEARLY_FASTER_HZ;
  const got = displayHz.toFixed(1);
  const label = delivered ? `${hz} Hz (delivered ${got})` : `${got} Hz delivered (asked ${hz})`;
  let line = null;
  if (!counted) line = `INCOMPLETE ${caseId}@${hz}Hz: the driver delivered ${got} Hz, not clearly faster than the 30 Hz guest rate (< ${CLEARLY_FASTER_HZ} Hz); recorded, not counted`;
  else if (!delivered) line = `INCOMPLETE ${caseId}@${hz}Hz: the driver delivered ${got} Hz of the ${hz} Hz asked; the row is judged as a ${got} Hz display and makes no ${hz} Hz claim`;
  return { delivered, counted, label, line };
}

/** One in-page window over a timer slot: the loop's guest frames, the stepper's
 *  executed ticks (rop6Tick), the display frames delivered, and the slot's own
 *  elapsed ms (read-only play.timerState(), the state the painter and the
 *  rop6Timer oracle read). */
async function timerWindow(page, slot, windowMs) {
  return page.evaluate(async ([idx, ms]) => {
    const d = window.__tkRaf;
    const play = document.getElementById('rop6-shell')._rop6Host.play;
    const run = () => { const t = document.getElementById('game').dataset.rop6Tick; return t ? Number(t.split('/')[0]) : -1; };
    const snap = () => {
      const s = play.timerState().slots[idx];
      return { frame: play.frame, run: run(), armed: !!(s && s.armed), paused: s ? s.paused : null, on: s ? s.on : null, elapsedMs: s ? s.elapsedMs : null, remainingMs: s ? s.remainingMs : null, waits: play.waits().join(',') };
    };
    d.log = [];
    d.probe = () => play.frame;
    d.logging = true;
    const f0 = d.frames;
    const t0 = performance.now();
    const a = snap();
    await new Promise((resolve) => setTimeout(resolve, ms));
    const t1 = performance.now();
    const b = snap();
    d.logging = false;
    return { dt: t1 - t0, frames: d.frames - f0, a, b, log: d.log };
  }, [slot, windowMs]);
}

/** The rows: one window per refresh in RATE_HZ. Every row (any delivered
 *  rate): the slot ran ON and UNPAUSED through the window, its elapsed grew
 *  by exactly 33 ms per guest tick, one stepper tick = one loop tick, at most
 *  2 ticks per display frame. A COUNTED row: 30 +/- 1 guest ticks and ~1,000 ms
 *  of countdown per real second. No counted row = INCOMPLETE by name. */
async function timerRateRows(ctx, caseId, slot, windowMs, still) {
  const { page } = ctx;
  const table = [];
  const notProven = [];
  for (const hz of RATE_HZ) {
    await page.evaluate((h) => window.__tkRaf.setHz(h), hz);
    await page.waitForTimeout(300);
    const out = await timerWindow(page, slot, windowMs);
    const sec = out.dt / 1000;
    const dTicks = out.b.frame - out.a.frame;
    const dCountdownMs = out.b.elapsedMs - out.a.elapsedMs;
    const displayHz = out.frames / sec;
    const deltas = out.log.slice(1).map((e, i) => e[1] - out.log[i][1]);
    const v = deliveredRow(caseId, hz, displayHz);
    const row = {
      hz, displayHz: Number(displayHz.toFixed(1)), delivered: v.delivered, counted: v.counted, label: v.label,
      ticksPerSecond: Number((dTicks / sec).toFixed(2)), dTicks, dRun: out.b.run - out.a.run,
      dCountdownMs, countdownMsPerSecond: Math.round(dCountdownMs / sec), oneTickPerDisplayFrameWouldBe: Math.round(PERIOD_MS * displayHz),
      maxPerFrame: deltas.length ? Math.max(...deltas) : null, remainingAtEnd: out.b.remainingMs, waitsAtEnd: out.b.waits,
    };
    table.push(row);
    if (typeof ctx.record === 'function') ctx.record({ case: caseId, ...row });
    if (v.line) { notProven.push(v.line); if (typeof ctx.record === 'function') ctx.record({ case: caseId, type: 'row-not-proven', line: v.line }); console.log(`  ${v.line}`); }
    for (const [k, s] of [['start', out.a], ['end', out.b]]) {
      assert.ok(s.armed && s.paused === false && s.on === true, `${v.label}: slot ${slot} armed, running and on at the window ${k} (${JSON.stringify(s)})`);
      assert.ok(still(s), `${v.label}: the scene is still the one under test at the window ${k} (waits=${s.waits})`);
    }
    assert.equal(dCountdownMs, PERIOD_MS * dTicks, `${v.label}: the countdown advanced exactly ${PERIOD_MS} ms per guest tick (${dTicks} ticks)`);
    assert.equal(row.dRun, dTicks, `${v.label}: every stepper tick is one play-loop tick`);
    assert.ok(row.maxPerFrame !== null && row.maxPerFrame <= 2, `${v.label}: at most 2 guest ticks per display frame (max ${row.maxPerFrame})`);
    if (!v.counted) continue;
    assert.ok(Math.abs(row.ticksPerSecond - 30) <= 1, `${v.label}: ${row.ticksPerSecond} guest ticks per real second is 30 +/- 1`);
    assert.ok(Math.abs(row.countdownMsPerSecond - 1000) <= 45, `${v.label}: the countdown loses ${row.countdownMsPerSecond} ms per real second (~1,000; one tick per display frame would be ${row.oneTickPerDisplayFrameWouldBe})`);
  }
  if (!table.some((r) => r.counted)) {
    throw new Error(`INCOMPLETE ${caseId}: no row ran clearly faster than the 30 Hz guest rate (delivered ${table.map((r) => `${r.displayHz}/${r.hz}`).join(', ')} Hz). ${notProven.join(' | ')}`);
  }
  return { table, notProven };
}

const rop6CtMinigameTimeout = {
  id: 'rop6-ct-minigame-timeout',
  title: 'CT: 89009 by touch — the 30 s countdown runs on the RollNumber; a player who WAITS gets 89008 (the minigame is killed, the timeout fires RAW)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'timer', 'minigame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 89009); // op67, op213 StartTimer(2, 30 s, 89008, show), op231 RollNumber, op2
    const parked = await poll(page, async () => {
      const o = await oracle(page);
      const t = timerSlot(o, 2);
      return waitsOf(o).includes('minigame') && t && t.running && t.on ? { ok: true, value: { o, t } } : { ok: false, detail: `waits=${o.ds.rop6Waits} timer=${o.ds.rop6Timer}` };
    }, 30000, 'the RollNumber parks with the countdown running (op231 resumes it @0x19a4e0)');
    assert.equal(parked.t.script, 89008, 'the expiry script is op213 u32@12 = 89008');
    assert.ok(parked.t.remainingMs <= 30000, `remaining ${parked.t.remainingMs} <= 30000`);
    const moved = await poll(page, async () => {
      const t = timerSlot(await oracle(page), 2);
      return t && t.remainingMs <= parked.t.remainingMs - 1000 ? { ok: true, value: t } : { ok: false, detail: `timer=${JSON.stringify(t)}` };
    }, 60000, 'the countdown moves while the player waits');
    const fired = await poll(page, async () => {
      const o = await oracle(page);
      return /^2:89008@\d+$/.test(String(o.ds.rop6TimerFired || '')) ? { ok: true, value: o } : { ok: false, detail: `fired=${o.ds.rop6TimerFired} timer=${o.ds.rop6Timer} block=${o.ds.rop6Block}` };
    }, 150000, 'the countdown expires (DrawTimer @0x1b5cc8 -> RunEventScript(89008,1))');
    const after = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Block === '89008' && !waitsOf(o).includes('minigame') ? { ok: true, value: o } : { ok: false, detail: `block=${o.ds.rop6Block} waits=${o.ds.rop6Waits}` };
    }, 30000, 'the timeout scene runs and the minigame park is gone');
    assert.equal(timerSlot(after, 2), null, 'InitTimer(2) @0x1b5ce8: the slot is clear');
    assert.ok(String(after.ds.rop6Cross || '').split('>').includes('timer:2:89008'), `the ONE timer cross (rop6Cross=${after.ds.rop6Cross})`);
    const line = await poll(page, async () => {
      const o = await oracle(page);
      return hangul(o.ds.rop6Text) ? { ok: true, value: o.ds.rop6Text } : { ok: false, detail: `text=${o.ds.rop6Text}` };
    }, 30000, "89008's first line prints");
    assert.deepEqual(errs, [], 'no page errors on the timeout path');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-ct-minigame-timeout'] },
      remainingAtPark: parked.t.remainingMs, remainingMoved: moved.remainingMs, fired: fired.ds.rop6TimerFired, line: line.slice(0, 40),
    };
  },
};

const rop6CtFieldCountdown = {
  id: 'rop6-ct-field-countdown',
  title: 'CT: 340046 by touch — the 10 s countdown shows on the field HUD (its pixels land) and a player who WAITS at the frontier gets 340015',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'timer', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 340046); // op133, op64, op67, op213 StartTimer(2, 10 s, 340015, show), op195 x2, op2
    const inkScene = await countdownInk(page); // the scene before any countdown is armed
    // The dialogue plays by real taps; the countdown starts PAUSED (StartTimer's
    // PauseTimer pair @0x1b2e8e/@0x1b2e98) and runs once the HUD is up.
    const frontier = await tapTextsUntil(page, (o) => {
      const t = timerSlot(o, 2);
      return t && t.running && t.on && waitsOf(o).length === 0;
    }, 60, 'the scene drains to the field and the HUD resumes the countdown');
    const t0 = timerSlot(frontier, 2);
    assert.equal(t0.script, 340015, 'op213 u32@12 = 340015');
    assert.ok(String(frontier.ds.rop6Play || '').startsWith('done:'), `the frontier (rop6Play=${frontier.ds.rop6Play})`);
    if (String(frontier.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
    }
    const shown = await poll(page, async () => {
      const o = await oracle(page);
      const t = timerSlot(o, 2);
      if (!t || !t.running) return { ok: false, detail: `timer=${o.ds.rop6Timer}` };
      const k = await countdownInk(page);
      return k.ink > 20 && k.groups.every((n) => n > 5) ? { ok: true, value: { t, k } } : { ok: false, detail: `ink=${k.ink}` };
    }, 30000, 'the countdown frame + digits paint (numeric pixel count)');
    const fired = await poll(page, async () => {
      const o = await oracle(page);
      return /^2:340015@\d+$/.test(String(o.ds.rop6TimerFired || '')) ? { ok: true, value: o } : { ok: false, detail: `fired=${o.ds.rop6TimerFired} timer=${o.ds.rop6Timer}` };
    }, 90000, 'waiting at the frontier expires the countdown (RunEventScript(340015,1))');
    const after = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Block === '340015' ? { ok: true, value: o } : { ok: false, detail: `block=${o.ds.rop6Block}` };
    }, 30000, 'the expiry block runs');
    assert.equal(timerSlot(after, 2), null, 'the slot is clear after the expiry');
    const gone = await countdownInk(page);
    assert.ok(shown.k.ink > inkScene.ink, `the countdown adds its own pixels (scene ${inkScene.ink} -> ${shown.k.ink})`);
    assert.ok(gone.ink < shown.k.ink / 2, `the countdown is gone from the screen (ink ${shown.k.ink} -> ${gone.ink})`);
    assert.deepEqual(errs, [], 'no page errors on the field countdown path');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-ct-field-countdown'] },
      remainingAtFrontier: t0.remainingMs, inkScene: inkScene.ink, ink: shown.k.ink, inkAfter: gone.ink, fired: fired.ds.rop6TimerFired,
    };
  },
};

/** The carry the loop's op114 writes at 340035 after 3,300 ms of the 340046
 *  countdown (pinned by tests/rop6-timer.test.js 'the carry'). */
const CARRY_340035 = { initialMs: [-1, -1, 10000], remainingMs: [-1, -1, 6700], show: [0, 0, 1], script: [-1, -1, 340015] };

const rop6CtContinueCarry = {
  id: 'rop6-ct-continue-carry',
  title: 'CT: a save written INSIDE the 340046 countdown (at 340035, 6.7 s left) continues by touch with the countdown restored (6 s, paused until the HUD is up) and a player who WAITS gets 340015',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'timer', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const entered = await enterStagedBlock(page, baseUrl, 340035, { timer: CARRY_340035 });
    const load = JSON.parse(String(entered.ds.rop6TimerLoad || 'null'));
    assert.deepEqual(load, { loaded: true, slots: [{ idx: 2, sec: 6, stale: false }] }, `the continue lane ran LoadTimerData (rop6TimerLoad=${entered.ds.rop6TimerLoad})`);
    const parked = await poll(page, async () => {
      const o = await oracle(page);
      const t = timerSlot(o, 2);
      return t ? { ok: true, value: { o, t } } : { ok: false, detail: `timer=${o.ds.rop6Timer}` };
    }, 15000, 'the restored slot publishes');
    assert.equal(parked.t.script, 340015);
    assert.equal(parked.t.running, false, 'restored PAUSED (StartTimer @0x1b3bc4 starts paused)');
    assert.equal(parked.t.remainingMs, 6700, 'ROP6-B11 patched mode preserves sub-second 6,700 ms remaining');
    const frontier = await tapTextsUntil(page, (o) => {
      const t = timerSlot(o, 2);
      return t && t.running && t.on && waitsOf(o).length === 0;
    }, 80, 'the resumed scene drains and the HUD resumes the countdown');
    assert.ok(timerSlot(frontier, 2).remainingMs <= 6700);
    if (String(frontier.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame');
    }
    const fired = await poll(page, async () => {
      const o = await oracle(page);
      return /^2:340015@\d+$/.test(String(o.ds.rop6TimerFired || '')) ? { ok: true, value: o } : { ok: false, detail: `fired=${o.ds.rop6TimerFired} timer=${o.ds.rop6Timer}` };
    }, 90000, 'waiting at the frontier expires the restored countdown');
    const after = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Block === '340015' ? { ok: true, value: o } : { ok: false, detail: `block=${o.ds.rop6Block}` };
    }, 30000, 'the expiry block runs');
    assert.equal(timerSlot(after, 2), null, 'the slot is clear after the expiry');
    assert.deepEqual(errs, [], 'no page errors on the continue-carry path');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-ct-continue-carry'] },
      load: entered.ds.rop6TimerLoad, remainingAtFrontier: timerSlot(frontier, 2).remainingMs, fired: fired.ds.rop6TimerFired,
    };
  },
};

/** [V-CT mustFix 3] THE ENTRY THAT ARMS MAP 89's BAND. The continue lane runs a
 *  resumed block on map 1's band 2000 (the position blob carries no map; CT1
 *  section 6.9, owner [p6-Q]), so a save staged AT 89002 sends the default
 *  branch to 2004 — a block no chunk ships (a silent miss, no scene). The case
 *  therefore stages the scene BEFORE it: 88002 ends with op72
 *  CloseBackLogAndPrintWindow + ChangeMap(89) (@0x14a40c -> @0x15f2f8), the
 *  host fetches map 89's record on that arm (the k:'map' backstop), the
 *  ShowField moment arms band 89000 (@0x177ad2) and runs map 89's first script
 *  89000, which opens 89002's timed choice — the engine's own path, every text
 *  by a real tap. Headless (same entry): 63 texts, `map-first:89000`, the
 *  timeout after 305 ticks, `select-timeout:89004`, whose first line is
 *  "왜 그렇게 뜸을 들입니까?". */
const SELECT_TIMEOUT_ENTRY = 88002;
const SELECT_TIMEOUT_LINE = '뜸을 들입니까';

const rop6CtSelectTimeout = {
  id: 'rop6-ct-select-timeout',
  title: 'CT: 88002 -> ChangeMap(89) -> 89002 by touch — a timed choice (10 s, SetSelectStart @0x1b4dc0) shows its gauge and a player who WAITS gets the default branch 89004 (SelectAns(-1) @0x1b5ce0, band 89000 + 4) and its first line',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'timer', 'choice'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, SELECT_TIMEOUT_ENTRY); // ... op72 ChangeMap(89) -> map-first 89000 -> 89002: op100 (s16@12 = 10 s, default s16@14 = 4)
    const open = await tapTextsUntil(page, (o) => {
      const t = timerSlot(o, 0);
      return waitsOf(o).includes('choice') && t && t.running && t.on;
    }, 400, 'the scene changes to map 89 and the timed choice opens with its select timer running while the rows show');
    assert.equal(timerSlot(open, 0).script, 4, 'the default branch = op100 s16@14 = 4');
    assert.equal(open.ds.rop6Swap, '89:89000', `88002's ChangeMap(89) showed map 89 and armed its band (rop6Swap=${open.ds.rop6Swap}, rop6Swaps=${open.ds.rop6Swaps})`);
    assert.ok(String(open.ds.rop6Cross || '').split('>').includes('map-first:89000'), `map 89's first script ran (rop6Cross=${open.ds.rop6Cross})`);
    const shown = await poll(page, async () => {
      const o = await oracle(page);
      if (!waitsOf(o).includes('choice')) return { ok: false, detail: `waits=${o.ds.rop6Waits}` };
      const k = await gaugeInk(page);
      return k.ink > 20 ? { ok: true, value: k } : { ok: false, detail: `ink=${k.ink} timer=${o.ds.rop6Timer}` };
    }, 20000, 'the select gauge paints (numeric pixel count)');
    const fired = await poll(page, async () => {
      const o = await oracle(page);
      return /^0:4@\d+$/.test(String(o.ds.rop6TimerFired || '')) ? { ok: true, value: o } : { ok: false, detail: `fired=${o.ds.rop6TimerFired} timer=${o.ds.rop6Timer} waits=${o.ds.rop6Waits}` };
    }, 60000, 'waiting out the choice expires the select timer');
    // The default branch rides the band lane: SelectAns(-1) -> RunEventScript(4, 0)
    // @0x1b5790, flag 0 = the band add -> 89000 + 4. The block must be the
    // SHIPPED 89004 and its scene must play (a fire into a block no chunk ships
    // would be a silent miss — never a pass).
    const after = await poll(page, async () => {
      const o = await oracle(page);
      const hop = String(o.ds.rop6Cross || '').split('>').find((p) => p.startsWith('select-timeout:'));
      return hop && !waitsOf(o).includes('choice') && o.ds.rop6Block === hop.split(':')[1] ? { ok: true, value: { o, target: Number(hop.split(':')[1]) } } : { ok: false, detail: `block=${o.ds.rop6Block} waits=${o.ds.rop6Waits} cross=${o.ds.rop6Cross}` };
    }, 30000, 'the default branch runs through the SelectAns(-1) lane and the rows are gone');
    assert.equal(after.target, 89004, `band 89000 + the default branch 4 (target ${after.target}, cross ${after.o.ds.rop6Cross})`);
    assert.equal(timerSlot(after.o, 0), null, 'InitTimer(0) @0x1b5ce8: the select slot is clear');
    const line = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Block === '89004' && waitsOf(o).includes('text') && hangul(o.ds.rop6Text) ? { ok: true, value: o.ds.rop6Text } : { ok: false, detail: `block=${o.ds.rop6Block} text=${o.ds.rop6Text}` };
    }, 30000, "89004's first line prints");
    assert.ok(String(line).includes(SELECT_TIMEOUT_LINE), `89004's first line is the shipped "왜 그렇게 뜸을 들입니까?" (rop6Text=${line})`);
    assert.deepEqual(errs, [], 'no page errors on the select-timeout path');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-ct-select-timeout'] },
      entry: SELECT_TIMEOUT_ENTRY, swap: open.ds.rop6Swap, remainingAtOpen: timerSlot(open, 0).remainingMs, gaugeInk: shown.ink,
      fired: fired.ds.rop6TimerFired, target: after.target, line: String(line).slice(0, 40),
    };
  },
};

const rop6CtCountdownRate = {
  id: 'rop6-ct-countdown-rate',
  title: 'CT x TK: the 89009 countdown (slot 2, running on the RollNumber) counts 30 guest ticks = ~1,000 ms per real second on a simulated 60 Hz and 120 Hz phone display, never one tick per display frame',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'tk', 'timer', 'clock'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await page.addInitScript(installRafDriver, { hz: 60 });
    const errs = collectErrors(page);
    await enterStagedBlock(page, baseUrl, 89009); // op67, op213 StartTimer(2, 30 s, 89008, show), op231 RollNumber
    const parked = await poll(page, async () => {
      const o = await oracle(page);
      const t = timerSlot(o, 2);
      return waitsOf(o).includes('minigame') && t && t.running && t.on ? { ok: true, value: t } : { ok: false, detail: `waits=${o.ds.rop6Waits} timer=${o.ds.rop6Timer}` };
    }, 30000, 'the RollNumber parks with the countdown running');
    // nobody touches the wheels: the rows only watch the clock (nothing wins, nothing is answered)
    const { table, notProven } = await timerRateRows(ctx, 'rop6-ct-countdown-rate', 2, 3000, (s) => s.waits.split(',').includes('minigame'));
    assert.deepEqual(errs, [], 'no page errors while the countdown runs');
    return { coverage: { maps: [], endings: [], features: ['rop6-ct-countdown-rate'] }, remainingAtPark: parked.remainingMs, table, notProven };
  },
};

const rop6CtChoiceRate = {
  id: 'rop6-ct-choice-rate',
  title: 'CT x TK: a timed choice (89002, slot 0, 10 s) counts 30 guest ticks = ~1,000 ms per real second on a simulated 60 Hz and 120 Hz phone display while its rows show',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ct', 'tk', 'timer', 'clock', 'choice'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await page.addInitScript(installRafDriver, { hz: 60 });
    const errs = collectErrors(page);
    // Staged AT 89002: only the clock is measured, and the case never answers and never waits the
    // choice out, so the continue lane's band (2000 here, CT1 section 6.9) plays no part.
    await enterStagedBlock(page, baseUrl, 89002); // ... op100 (s16@12 = 10 s, default s16@14 = 4)
    const open = await tapTextsUntil(page, (o) => {
      const t = timerSlot(o, 0);
      return waitsOf(o).includes('choice') && t && t.running && t.on;
    }, 120, 'the timed choice opens and its select timer runs while the rows show');
    // two 2.5 s windows (+ settles) fit inside the 10 s the rows stay up
    const { table, notProven } = await timerRateRows(ctx, 'rop6-ct-choice-rate', 0, 2500, (s) => s.waits.split(',').includes('choice'));
    assert.deepEqual(errs, [], 'no page errors while the timed choice runs');
    return { coverage: { maps: [], endings: [], features: ['rop6-ct-choice-rate'] }, remainingAtOpen: timerSlot(open, 0).remainingMs, table, notProven };
  },
};

export const cases = [
  rop6CtMinigameTimeout,
  rop6CtFieldCountdown,
  rop6CtContinueCarry,
  rop6CtSelectTimeout,
  rop6CtCountdownRate,
  rop6CtChoiceRate,
];
