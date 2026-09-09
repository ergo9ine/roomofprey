/** RoP6 (회색도시 2) [p6-TK] fixed-guest-clock browser cases: the REAL app ticks the
 *  game at 30 fps (period 33 ms) whatever the display refresh, pauses while
 *  hidden, and never bursts after a stall or a background -> foreground.
 *
 *  REGISTRATION (lane-owned, runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-tk-cases.mjs node scripts/qa-headless.mjs --filter rop6-tk- --workers 1
 *
 *  HOW THE REFRESH IS SIMULATED: `page.addInitScript` installs, before any page
 *  script, a `requestAnimationFrame` DRIVER (window.__tkRaf) that delivers frames
 *  on an absolute real-time lattice at a settable rate (30 / 60 / 120 / 144 Hz).
 *  Every callback receives the lattice time — exactly what a vsync-locked
 *  display hands a page — and a late timer drops the lattice points it missed
 *  (a real display drops frames too). The app under test is unmodified; it only
 *  ever sees a display of that refresh. Measurements are taken INSIDE the page
 *  (performance.now() deltas of the published oracle counter) so harness latency
 *  never enters the rate. Playwright's page.clock is not used: its fake rAF is a
 *  fixed 16 ms timer and cannot express 30/120/144 Hz.
 *
 *  What it proves, browser-live:
 *   - rop6-tk-title-rate: ticks per real second = 30 +/- 1 at 30/60/120/144 Hz,
 *     EXACT per the drift-free lattice, never above 2 per display frame, and the
 *     canvas is repainted per TICK (~30 full paints/s), never per display frame;
 *     each row is judged at the refresh the driver DELIVERED and counts only when
 *     that ran clearly faster than 30 Hz (deliveredRow: a short delivery is a named
 *     SKIP / INCOMPLETE line, never a FAIL, never a pass for the asked rate);
 *   - rop6-tk-native-rate: with NO simulated display (the browser's own rAF) the
 *     title still ticks at 30 +/- 1 per real second;
 *   - rop6-tk-play-rate: the play loop's frame counter and its ms clock run at
 *     30 frames/s and +33 ms per frame at every refresh (the same delivered-refresh
 *     rule for the rate; the +33 ms clock read, the 2-tick cap and the parked scene
 *     are judged on every row);
 *   - rop6-tk-delay-frames: a REAL frame-counted script mechanic (op120 EventDelay,
 *     8 guest frames, then the first text) takes the same ~264 ms of real time at
 *     every refresh (8 polls x 33 ms since [p6-VD] F2; it was 9 polls = ~300 ms
 *     before, and a 60 Hz display used to run it in ~150 ms);
 *   - rop6-tk-visibility-stall: hidden pauses the game (0 ticks), the return is
 *     ONE tick (no burst), a 600 ms main-thread stall grants 2 and forgives the rest.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const PERIOD_MS = 33; // cNixSystem::SetFps 1000/30 (__aeabi_idiv) = RetailFramePacer FRAME_PERIOD_MILLIS

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      rel = decodeURIComponent(new URL(route.request().url()).pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

/** Runs in the page before any script: the simulated display (see the header). */
function installRafDriver({ hz }) {
  const q = new URLSearchParams(location.search).get('tkhz');
  const d = {
    hz: Number(q) || hz, t0: performance.now(), k: 0, id: 0, queue: [], timer: 0, frames: 0,
    paused: false, logging: false, log: [], paints: 0, probe: null,
  };
  window.__tkRaf = d;
  const schedule = () => {
    if (d.timer || d.paused || !d.queue.length) return;
    const period = 1000 / d.hz;
    const now = performance.now();
    const k = Math.floor((now - d.t0) / period + 1e-9);
    d.timer = setTimeout(pump, Math.max(0, d.t0 + (k + 1) * period - now));
  };
  const pump = () => {
    d.timer = 0;
    if (d.paused) return;
    const period = 1000 / d.hz;
    const k = Math.floor((performance.now() - d.t0) / period + 1e-6);
    if (k <= d.k) { schedule(); return; } // fired early: not a new lattice point yet
    d.k = k;
    const ts = d.t0 + k * period; // the vsync time a page is handed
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
  d.pause = () => { d.paused = true; if (d.timer) { clearTimeout(d.timer); d.timer = 0; } };
  d.resume = () => { d.paused = false; d.t0 = performance.now(); d.k = 0; schedule(); };
  d.setHidden = (v) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => v });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (v ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  // paint probe: one full-canvas fill on the game canvas = one repaint of the frame (clearFrame / a full background)
  const fr = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function fillRectProbe(x, y, w, h) {
    if (this.canvas && this.canvas.id === 'game' && w >= this.canvas.width && h >= this.canvas.height) d.paints += 1;
    return fr.call(this, x, y, w, h);
  };
  // the QA probe for the tick counter (the published oracle): rop6Tick = `run/period/forgiven/suspends`
  d.runOf = () => {
    const el = document.getElementById('game');
    const t = el && el.dataset.rop6Tick;
    return t ? Number(t.split('/')[0]) : -1;
  };
  d.probe = d.runOf;
}

/** Once per case: the transport shim + the simulated display (runs before every page script of every navigation). */
async function prepare(ctx, { hz }) {
  const { page } = ctx;
  await installAssets6Shim(page);
  await page.addInitScript(installRafDriver, { hz });
  ctx.record({ helper: 'prepare', simulatedHz: hz, note: 'assets6 shim + requestAnimationFrame driver (window.__tkRaf)' });
}

async function gotoTitle(ctx, { inspect = true, query = '' } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  const url = `${base}/?game=6${inspect ? '&inspect=1' : ''}${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoTitle', url });
  return waitTitle(page);
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    return {
      game: d.game ?? null,
      rop6State: d.rop6State ?? null,
      rop6Refusal: d.rop6Refusal ?? null,
      rop6Paint: d.rop6Paint ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Play: d.rop6Play ?? null,
      rop6Block: d.rop6Block ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Tick: d.rop6Tick ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function poll(page, fn, { timeoutMs = 30000, intervalMs = 120, describe = 'condition' } = {}) {
  const t0 = Date.now();
  let last = null;
  for (;;) {
    last = await fn();
    if (last && last.ok) return last.value;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timeout waiting for ${describe}: ${last?.detail ?? 'no detail'}`);
    await page.waitForTimeout(intervalMs);
  }
}

async function waitTitle(page) {
  return poll(page, async () => {
    const s = await oracle(page);
    if (s.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${s.rop6Refusal}`);
    const painted = /^\d+\/\d+$/.test(String(s.rop6Paint ?? ''));
    return s.rop6State === 'title' && painted && s.rop6Tick ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} paint=${s.rop6Paint ?? '-'} tick=${s.rop6Tick ?? '-'}` };
  }, { timeoutMs: 90000, describe: 'the pack-6 title painted and ticking' });
}

/** One in-page measurement window: executed ticks (the oracle counter), display frames, full-canvas paints, lattice log. */
async function measure(page, ms) {
  return page.evaluate(async (windowMs) => {
    const d = window.__tkRaf;
    const run = () => d.runOf();
    d.log = [];
    d.logging = true;
    d.paints = 0;
    const f0 = d.frames;
    const t0 = performance.now();
    const r0 = run();
    await new Promise((resolve) => setTimeout(resolve, windowMs));
    const t1 = performance.now();
    const r1 = run();
    d.logging = false;
    return { dt: t1 - t0, dticks: r1 - r0, frames: d.frames - f0, paints: d.paints, log: d.log };
  }, ms);
}

const perFrameDeltas = (log) => log.slice(1).map((e, i) => e[1] - log[i][1]);

// ---- the title -> hub -> episode -> play path every play case shares (mirrors rop6-cases.mjs) ----
async function tapCanvasCenter(page) {
  const box = await page.locator('#game').boundingBox();
  await page.mouse.move(Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
  await page.mouse.down();
  await page.mouse.up();
  return box;
}

async function tapDesign(page, box, canvasWH, dx, dy) {
  await page.mouse.move(box.x + (dx * canvasWH.w) / 1280, box.y + (dy * canvasWH.h) / 768);
  await page.mouse.down();
  await page.mouse.up();
}

async function titleToPlay(ctx, { beforePlay = null } = {}) {
  const { page } = ctx;
  await tapCanvasCenter(page);
  const leg = await poll(page, async () => {
    const s = await oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} rate=${s.rop6ScreenRate ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the title tap ran StateCheck' });
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const box = await page.locator('#game').boundingBox();
    const s = await oracle(page);
    const cwh = { w: s.canvas.w, h: s.canvas.h };
    await tapDesign(page, box, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const o = await oracle(page);
      return o.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: o } : { ok: false, detail: `fire=${o.rop6Fire}` };
    }, { timeoutMs: 30000, describe: 'the type-1 tap selected' });
    await tapDesign(page, box, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the hub mounted' });
  const box = await page.locator('#game').boundingBox();
  await tapDesign(page, box, { w: hub.canvas.w, h: hub.canvas.h }, 247, 340);
  await poll(page, async () => {
    const s = await oracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hit=${s.rop6MainmenuHit}` };
  }, { timeoutMs: 30000, describe: 'the episode screen' });
  const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
  assert.equal(arm.started, true, 'entry-new arms the episode');
  if (beforePlay) await beforePlay();
  await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
  return poll(page, async () => {
    const s = await oracle(page);
    return s.rop6State === 'play' && /^running:/.test(String(s.rop6Play)) ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} play=${s.rop6Play}` };
  }, { timeoutMs: 30000, describe: 'the hub entry reached a running scene' });
}

const HZ = [30, 60, 120, 144];

// [p6-TK] V-TK mustFix 1: A ROW PROVES WHAT THE DRIVER DELIVERED, NEVER WHAT IT ASKED FOR. On a loaded machine the
// lattice timers fire late and the driver drops the points it missed, so an asked rate can arrive far lower (verifier
// runs: 60 -> 54.4 Hz, 120 -> 71.3 Hz, 144 -> 83 Hz). Every row records the delivered refresh and is judged against it:
//  - delivered >= CLEARLY_FASTER_HZ: the row COUNTS. A game that ticked once per display frame would read >= 40/s
//    there, so the unchanged 30 +/- 1 ticks/s judgement can only pass on the fixed clock. When the delivered rate is
//    off the asked one by more than DELIVERY_TOLERANCE, the row is judged AS the delivered rate (its label names it)
//    and a named INCOMPLETE line says the asked rate was not delivered — never a pass that claims a refresh it did
//    not get, never a FAIL for the shortfall itself.
//  - delivered < CLEARLY_FASTER_HZ: the row is recorded, not judged. A display that does not run clearly faster than
//    the 30 Hz guest rate (the 30 Hz baseline row, or a starved driver) cannot tell the fixed clock from a
//    per-display-frame tick: a named SKIP line (the asked rate itself is not clearly faster) or INCOMPLETE line (the
//    driver delivered less than it was asked), never a FAIL.
// A case with no counted row has proven nothing; the harness has no per-case INCOMPLETE status, so it throws a
// message that starts with INCOMPLETE rather than return a PASS for a refresh nobody measured.
const CLEARLY_FASTER_HZ = 40;
const DELIVERY_TOLERANCE = 0.06;

/** Classify one measured row by the refresh the driver actually delivered (see above). */
function deliveredRow(caseId, hz, displayHz) {
  const delivered = Math.abs(displayHz - hz) <= hz * DELIVERY_TOLERANCE;
  const counted = displayHz >= CLEARLY_FASTER_HZ;
  const got = displayHz.toFixed(1);
  const label = delivered ? `${hz} Hz (delivered ${got})` : `${got} Hz delivered (asked ${hz})`;
  let line = null;
  if (!counted && delivered) {
    line = `SKIP ${caseId}@${hz}Hz: a ${hz} Hz display (delivered ${got} Hz) is not clearly faster than the 30 Hz guest rate (< ${CLEARLY_FASTER_HZ} Hz), so it cannot tell the fixed clock from a per-display-frame tick; recorded, not counted`;
  } else if (!counted) {
    line = `INCOMPLETE ${caseId}@${hz}Hz: the driver delivered ${got} Hz of the ${hz} Hz asked, not clearly faster than the 30 Hz guest rate (< ${CLEARLY_FASTER_HZ} Hz); recorded, not counted`;
  } else if (!delivered) {
    line = `INCOMPLETE ${caseId}@${hz}Hz: the driver delivered ${got} Hz of the ${hz} Hz asked; the row is judged as a ${got} Hz display and makes no ${hz} Hz claim`;
  }
  return { delivered, counted, label, line };
}

/** Publish a row's named SKIP / INCOMPLETE line (events stream + lane log) and keep it for the case details. */
function noteRow(ctx, caseId, v, lines) {
  if (!v.line) return;
  lines.push(v.line);
  ctx.record({ case: caseId, type: 'row-not-proven', line: v.line });
  console.log(`  ${v.line}`);
}

/** No counted row = nothing proven: INCOMPLETE by name, never a PASS (see above). */
function requireCounted(caseId, table, lines) {
  if (table.some((r) => r.counted)) return;
  throw new Error(`INCOMPLETE ${caseId}: no row ran clearly faster than the 30 Hz guest rate (delivered ${table.map((r) => `${r.displayHz}/${r.hz}`).join(', ')} Hz); nothing about the clock was measured. ${lines.join(' | ')}`);
}

export const cases = [
  {
    id: 'rop6-tk-title-rate',
    title: 'Game pack 6 fixed guest clock: the title ticks at 30 fps (33 ms, 30.3 ticks/s) at a simulated 30 / 60 / 120 / 144 Hz display — never above 2 per display frame, repainted per TICK not per display frame',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'tk', 'clock', 'title'],
    timeoutMs: 180000,
    run: async (ctx) => {
      const { page } = ctx;
      await prepare(ctx, { hz: 60 });
      await gotoTitle(ctx);
      const table = [];
      const notProven = [];
      for (const hz of HZ) {
        await page.evaluate((h) => window.__tkRaf.setHz(h), hz);
        await page.waitForTimeout(500);
        const m = await measure(page, 3000);
        const rate = m.dticks / (m.dt / 1000);
        const displayHz = m.frames / (m.dt / 1000);
        const deltas = perFrameDeltas(m.log);
        const span = m.log[m.log.length - 1][0] - m.log[0][0];
        const v = deliveredRow('rop6-tk-title-rate', hz, displayHz); // [p6-TK] V-TK mustFix 1
        const row = {
          hz, displayHz: Number(displayHz.toFixed(1)), delivered: v.delivered, counted: v.counted, label: v.label,
          ticksPerSecond: Number(rate.toFixed(2)), dticks: m.dticks,
          maxPerFrame: Math.max(...deltas), latticeSpanMs: Number(span.toFixed(1)), latticeTicks: m.log[m.log.length - 1][1] - m.log[0][1],
          paintsPerSecond: Number((m.paints / (m.dt / 1000)).toFixed(2)),
        };
        table.push(row);
        ctx.record({ case: 'rop6-tk-title-rate', ...row });
        noteRow(ctx, 'rop6-tk-title-rate', v, notProven);
        // the stepper's 2-tick cap holds at ANY delivered refresh: judged on every row
        assert.ok(row.maxPerFrame <= 2, `${v.label}: at most 2 ticks per display frame (saw ${row.maxPerFrame})`);
        if (!v.counted) continue; // the rate judgements below need a display clearly faster than 30 Hz (deliveredRow)
        assert.ok(Math.abs(rate - 30) <= 1, `${v.label}: ${rate.toFixed(2)} ticks per real second is 30 +/- 1`);
        // drift-free: the lattice (vsync) time between the first and last frame of the window holds
        // floor(span / 33 ms) ticks to within one (the boundary tick)
        assert.ok(Math.abs(row.latticeTicks - Math.floor(span / PERIOD_MS)) <= 1, `${v.label}: ${row.latticeTicks} ticks in ${span.toFixed(0)} ms of display time = floor(span/33) +/- 1`);
        // paint follows ticks: ~30 full-canvas repaints per second, never the display rate
        assert.ok(row.paintsPerSecond >= 26 && row.paintsPerSecond <= 36, `${v.label}: ${row.paintsPerSecond} repaints/s follows the 30 fps tick, not the ${row.displayHz} Hz display`);
      }
      requireCounted('rop6-tk-title-rate', table, notProven);
      const rates = table.filter((r) => r.counted).map((r) => r.ticksPerSecond);
      assert.ok(Math.max(...rates) - Math.min(...rates) <= 1.2, `the counted refresh rows agree: ${table.filter((r) => r.counted).map((r) => `${r.label} ${r.ticksPerSecond}`).join(' / ')}`);
      const clock = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.clock());
      assert.equal(clock.periodMs, PERIOD_MS, 'the host clock is the 33 ms guest period');
      assert.equal(clock.maxCatchUp, 2);
      return { table, clock, notProven };
    },
  },
  {
    id: 'rop6-tk-native-rate',
    title: 'Game pack 6 fixed guest clock: with NO simulated display (the browser\'s own requestAnimationFrame, whatever its refresh) the title still ticks at 30 fps',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'tk', 'clock', 'native'],
    timeoutMs: 120000,
    run: async (ctx) => {
      const { page } = ctx;
      await installAssets6Shim(page);
      const base = String(ctx.baseUrl).replace(/\/+$/, '');
      await page.goto(`${base}/?game=6&inspect=1`, { waitUntil: 'domcontentloaded' });
      await waitTitle(page);
      await page.waitForTimeout(500);
      const m = await page.evaluate(async (windowMs) => {
        const c = document.getElementById('game');
        const run = () => Number(c.dataset.rop6Tick.split('/')[0]);
        let frames = 0;
        let stop = false;
        const count = () => { frames += 1; if (!stop) requestAnimationFrame(count); };
        requestAnimationFrame(count);
        const t0 = performance.now();
        const r0 = run();
        await new Promise((resolve) => setTimeout(resolve, windowMs));
        const t1 = performance.now();
        const r1 = run();
        stop = true;
        return { dt: t1 - t0, dticks: r1 - r0, frames };
      }, 4000);
      const rate = m.dticks / (m.dt / 1000);
      const displayHz = m.frames / (m.dt / 1000);
      ctx.record({ case: 'rop6-tk-native-rate', displayHz: Number(displayHz.toFixed(1)), ticksPerSecond: Number(rate.toFixed(2)) });
      assert.ok(Math.abs(rate - 30) <= 1, `the browser's own ${displayHz.toFixed(0)} Hz display: ${rate.toFixed(2)} ticks per real second is 30 +/- 1`);
      return { displayHz, rate };
    },
  },
  {
    id: 'rop6-tk-play-rate',
    title: 'Game pack 6 fixed guest clock: the PLAY loop (frame counter + its ms clock) runs 30 frames/s and +33 ms per frame at a simulated 30 / 60 / 120 / 144 Hz display',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'tk', 'clock', 'play'],
    timeoutMs: 240000,
    run: async (ctx) => {
      const { page } = ctx;
      await prepare(ctx, { hz: 60 });
      await gotoTitle(ctx);
      const at = await titleToPlay(ctx);
      ctx.record({ case: 'rop6-tk-play-rate', entered: at.rop6Play, block: at.rop6Block });
      const table = [];
      const notProven = [];
      for (const hz of HZ) {
        await page.evaluate((h) => window.__tkRaf.setHz(h), hz);
        await page.waitForTimeout(400);
        const out = await page.evaluate(async (windowMs) => {
          const shell = document.getElementById('rop6-shell');
          const host = shell._rop6Host;
          const d = window.__tkRaf;
          const snap = () => ({ frame: host.play.frame, clockMs: host.clock().clockMs, run: d.runOf(), block: host.play.block });
          d.log = [];
          d.probe = () => host.play.frame;
          d.logging = true;
          const f0 = d.frames;
          const t0 = performance.now();
          const a = snap();
          await new Promise((resolve) => setTimeout(resolve, windowMs));
          const t1 = performance.now();
          const b = snap();
          d.logging = false;
          d.probe = d.runOf;
          return { dt: t1 - t0, a, b, frames: d.frames - f0, log: d.log };
        }, 3000);
        const dFrames = out.b.frame - out.a.frame;
        const rate = dFrames / (out.dt / 1000);
        const deltas = perFrameDeltas(out.log);
        const displayHz = out.frames / (out.dt / 1000);
        const v = deliveredRow('rop6-tk-play-rate', hz, displayHz); // [p6-TK] V-TK mustFix 1: this case had no delivered-rate check
        const row = {
          hz, displayHz: Number(displayHz.toFixed(1)), delivered: v.delivered, counted: v.counted, label: v.label,
          playFramesPerSecond: Number(rate.toFixed(2)),
          dFrames, dClockMs: out.b.clockMs - out.a.clockMs, maxPerFrame: Math.max(...deltas), block: out.b.block,
        };
        table.push(row);
        ctx.record({ case: 'rop6-tk-play-rate', ...row });
        noteRow(ctx, 'rop6-tk-play-rate', v, notProven);
        // these hold at ANY delivered refresh (one +33 ms clock read per tick, the 2-tick cap, nothing wins itself): every row
        assert.equal(row.dClockMs, PERIOD_MS * dFrames, `${v.label}: the loop's ms clock advanced exactly ${PERIOD_MS} ms per play frame (one read per tick)`);
        assert.ok(row.maxPerFrame <= 2, `${v.label}: at most 2 play frames per display frame`);
        assert.equal(out.a.block, out.b.block, 'the scene stayed parked on its first text wait (no auto-win)');
        if (!v.counted) continue; // the rate needs a display clearly faster than 30 Hz to mean anything (deliveredRow)
        assert.ok(Math.abs(rate - 30) <= 1, `${v.label}: ${rate.toFixed(2)} play frames per real second is 30 +/- 1`);
      }
      requireCounted('rop6-tk-play-rate', table, notProven);
      return { table, notProven };
    },
  },
  {
    id: 'rop6-tk-delay-frames',
    title: 'Game pack 6 fixed guest clock: a REAL frame-counted script mechanic (block 9026: op120 EventDelay = 8 guest frames) takes the same ~264 ms of real time at a simulated 30 / 60 / 120 / 144 Hz display',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'tk', 'clock', 'vm', 'delay'],
    timeoutMs: 300000,
    run: async (ctx) => {
      const { page } = ctx;
      await prepare(ctx, { hz: 60 });
      const table = [];
      for (const hz of HZ) {
        // a fresh page per refresh: ?block=9026 names the scene the hub entry starts (the caller-named entry),
        // so op120 is the very first thing the VM runs. Block 9026 = [op120 8 frames, op64 print, ...];
        // EventDelay::ProcDelayFrm counts `subs r1,#1` per guest frame (@0x15f860). The in-page probe logs, per
        // DISPLAY frame, the loop's frame counter and whether the delay wait is still up.
        await gotoTitle(ctx, { query: `&block=9026&tkhz=${hz}` });
        await titleToPlay(ctx, {
          beforePlay: () => page.evaluate(() => {
            const d = window.__tkRaf;
            d.probe = () => {
              const host = document.getElementById('rop6-shell')._rop6Host;
              return host.play ? [host.play.frame, host.play.waits().includes('delay') ? 1 : 0, host.play.block] : [-1, 0, -1];
            };
            d.log = [];
            d.logging = true;
          }),
        });
        await page.waitForTimeout(1200);
        const log = await page.evaluate(() => { const d = window.__tkRaf; d.logging = false; return d.log; });
        const rows = log.filter((e) => Array.isArray(e[1]) && e[1][2] === 9026);
        const iFirst = rows.findIndex((e) => e[1][1] === 1);
        assert.ok(iFirst >= 0, `${hz} Hz: the delay parked (a frame showing the delay wait inside block 9026; ${rows.length} frames logged)`);
        const first = rows[iFirst];
        const last = rows.slice(iFirst).find((e) => e[1][1] === 0);
        assert.ok(last, `${hz} Hz: the delay released`);
        const dTicks = last[1][0] - first[1][0];
        const dMs = last[0] - first[0];
        const row = { hz, dTicks, dMs: Number(dMs.toFixed(1)), expectedMs: dTicks * PERIOD_MS, displayFrameMs: Number((1000 / hz).toFixed(1)) };
        table.push(row);
        ctx.record({ case: 'rop6-tk-delay-frames', ...row });
        // the script's 8-frame delay is 8 guest polls ([p6-VD] F2: ProcDelayFrm @0x1b0774 is done at the poll
        // that takes the count to 0; the port took 9 before): the SAME tick count at every refresh
        assert.ok(dTicks >= 8 && dTicks <= 11, `${hz} Hz: ${dTicks} guest ticks from the delay parking to its release`);
        // ...and in real (display) time it is that many 33 ms periods, within two display frames — not dTicks display frames
        assert.ok(Math.abs(dMs - dTicks * PERIOD_MS) <= 2 * (1000 / hz) + 4, `${hz} Hz: ${dMs.toFixed(0)} ms for ${dTicks} ticks (want ${dTicks * PERIOD_MS} +/- ${(2000 / hz + 4).toFixed(0)})`);
      }
      const ticks = table.map((r) => r.dTicks);
      assert.ok(Math.max(...ticks) - Math.min(...ticks) <= 1, `the delay is the same number of guest ticks at every refresh: ${ticks.join(' / ')}`);
      const ms = table.map((r) => r.dMs);
      assert.ok(Math.max(...ms) - Math.min(...ms) <= 2 * PERIOD_MS, `...and the same real time: ${ms.join(' / ')} ms`);
      return { table };
    },
  },
  {
    id: 'rop6-tk-visibility-stall',
    title: 'Game pack 6 fixed guest clock: a hidden page runs NO ticks; background -> foreground is ONE tick (no burst); a 600 ms main-thread stall grants at most 2 and the rate resumes (60 Hz display)',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'tk', 'clock', 'visibility'],
    timeoutMs: 120000,
    run: async (ctx) => {
      const { page } = ctx;
      await prepare(ctx, { hz: 60 });
      await gotoTitle(ctx);
      await page.waitForTimeout(800);
      const clock = () => page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.clock());
      const base = await clock();
      assert.equal(base.suspends, 0);

      // (1) hidden while rAF keeps firing (an automated / throttled page): nothing ticks
      await page.evaluate(() => window.__tkRaf.setHidden(true));
      await page.waitForTimeout(150);
      const h0 = await clock();
      await page.waitForTimeout(1500);
      const h1 = await clock();
      assert.equal(h1.suspended, true, 'the host noticed the hidden page');
      assert.equal(h1.run, h0.run, 'ZERO ticks ran while hidden');
      assert.equal(h1.suspends, 1, 'one suspend, however many frames polled it');

      // (2) foreground: log every display frame for 1 s — the return is ONE tick, never the owed 45+
      await page.evaluate(() => { const d = window.__tkRaf; d.log = []; d.logging = true; d.setHidden(false); });
      await page.waitForTimeout(1000);
      const back = await page.evaluate(() => { const d = window.__tkRaf; d.logging = false; return d.log; });
      const deltas = perFrameDeltas(back);
      const firstRun = back[0][1];
      const afterHidden = await clock();
      const span = back[back.length - 1][0] - back[0][0];
      const gained = back[back.length - 1][1] - h1.run;
      ctx.record({ case: 'rop6-tk-visibility-stall', phase: 'foreground', firstFrameTicks: firstRun - h1.run, maxPerFrame: Math.max(...deltas), ticksGained: gained, displaySpanMs: Number(span.toFixed(1)), forgiven: afterHidden.forgiven });
      assert.ok(firstRun - h1.run <= 1, `the first visible frame granted ${firstRun - h1.run} tick(s) (one, never the ~45 owed)`);
      assert.ok(Math.max(...deltas) <= 2, `no display frame ran more than the 2-tick cap after the return (saw ${Math.max(...deltas)})`);
      // one tick for the return plus one per 33 ms of DISPLAY time (the lattice, so a loaded machine's late timers do not move it)
      assert.ok(Math.abs(gained - (1 + Math.floor(span / PERIOD_MS))) <= 2, `the foreground ran ${gained} ticks in ${span.toFixed(0)} ms of display time (1 + floor(span/33) +/- 2)`);
      assert.equal(afterHidden.suspended, false);
      assert.equal(afterHidden.forgiven, base.forgiven, 'a hidden pause is not a stall: nothing was forgiven');

      // (3) rAF that STOPS while hidden (the normal browser behaviour), 2.5 s
      await page.evaluate(() => { const d = window.__tkRaf; d.setHidden(true); d.pause(); });
      const p0 = await clock();
      await page.waitForTimeout(2500);
      await page.evaluate(() => { const d = window.__tkRaf; d.log = []; d.logging = true; d.setHidden(false); d.resume(); });
      await page.waitForTimeout(600);
      const back2 = await page.evaluate(() => { const d = window.__tkRaf; d.logging = false; return d.log; });
      assert.ok(back2[0][1] - p0.run <= 1, `rAF paused 2.5 s -> the first frame ran ${back2[0][1] - p0.run} tick(s)`);
      assert.ok(Math.max(...perFrameDeltas(back2)) <= 2, 'no burst after a paused-rAF return (the 2-tick cap at most)');

      // (4) a 600 ms main-thread stall (the page frozen, display frames dropped): at most 2, rest forgiven
      await page.waitForTimeout(300);
      const s0 = await clock();
      await page.evaluate(() => { const d = window.__tkRaf; d.log = []; d.logging = true; });
      await page.evaluate(() => { const t = performance.now(); while (performance.now() - t < 600) { /* block the page */ } });
      await page.waitForTimeout(1200);
      const stallLog = await page.evaluate(() => { const d = window.__tkRaf; d.logging = false; return d.log; });
      const s1 = await clock();
      const sd = perFrameDeltas(stallLog);
      const maxAfter = Math.max(...sd);
      ctx.record({ case: 'rop6-tk-visibility-stall', phase: 'stall', maxPerFrame: maxAfter, forgivenDelta: s1.forgiven - s0.forgiven });
      assert.ok(maxAfter <= 2, `no display frame ran more than 2 ticks after a 600 ms stall (saw ${maxAfter})`);
      assert.ok(s1.forgiven - s0.forgiven >= 1, 'the stall beyond the cap was forgiven by name');
      // the rate resumes at once: the last second of the log runs ~30 ticks
      const tail = stallLog.filter((e) => e[0] >= stallLog[stallLog.length - 1][0] - 1000);
      const tailTicks = tail[tail.length - 1][1] - tail[0][1];
      assert.ok(tailTicks >= 27 && tailTicks <= 32, `the rate resumed after the stall (${tailTicks} ticks in the last display second)`);
      return { foregroundTicks: gained, stallForgiven: s1.forgiven - s0.forgiven, tailTicks };
    },
  },
];
