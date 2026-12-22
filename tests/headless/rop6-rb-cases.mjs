/** RoP6 (회색도시 2) [p6-RB] A LONG PHONE SESSION MUST NOT DIE — browser proofs
 *  for the PH1 robustness fixes (record: .analysis/rop6/audit/RB1-robustness.md).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-rb-cases.mjs node scripts/qa-headless.mjs --filter rop6-rb- --workers 1
 *
 *  Cases (production mode: ?game=6, NO ?inspect, phone profile, REAL touches):
 *   (a) rop6-rb-long-session  — the PH-01 BLOCKER on PH1 S7's ground (a
 *       4000 save continued to the map-1 hub frontier) driven by REAL
 *       frontier taps alone to a 30-minute-equivalent fire count (930 fires in
 *       ONE scene run; PH1: ~31 fires/min, the old stop was 400 = ~13 min):
 *       the host keeps ticking, and real taps still fire afterwards.
 *   (b) rop6-rb-storage-denied / rop6-rb-storage-full — [p6-INT4] INT4b single
 *       rule: a localStorage that throws (window getter SecurityError;
 *       Storage.prototype.setItem QuotaExceededError, patched before any app
 *       script) shows the in-canvas notice AND the game still plays by touch
 *       on a memory session (PH-06 + PH2): saves land with saved:true,
 *       persistent:false and the session refusal (PH-06).
 *   (c) rop6-rb-frame-fault — exceptions injected into one frame's tick, scene
 *       paint and oracle body do not stop the next frames (PH-11); the fault is
 *       published (rop6FrameErr) and logged (console.error, counted here).
 *   (c2) rop6-rb-canvas-context-null — PH1 S14 replayed (every offscreen
 *       canvas refuses a 2d context from the hub on, continue into 2013): the
 *       parts are skipped + counted + warned, nothing throws, the game plays.
 *   (d) rop6-rb-lifecycle — hidden -> the block-start save lands (via
 *       'lifecycle') and the playing media pause; visible -> they resume (PH-14).
 *   (e) rop6-rb-offline-idle / rop6-rb-offline-online — verify:RB mustFix 1:
 *       a ONE-SHOT asset request fails while the link is down (the boot's
 *       frontier records / New Game's form prefetch); the connection notice
 *       goes up and comes down again — with no online event once nothing has
 *       asked for the key for cap + base (30.5 s), at once on the online event.
 *       RED on the pre-fix gate: RB_ROBUST_REF=7ad6ded6 serves the old
 *       src/game/rop6/robust.js (the notice stayed for the session).
 *       [p6-SFB] H-RB-3: offline-online now HOLDS the two form blobs down
 *       until the link comes back and proves the forms are asked again (on
 *       the next use through the backoff, and on the online event) and come
 *       back ready — RED on the pre-fix host (SFB_APP_REF=<ref> serves the
 *       pre-fix pack-6 host entry at that ref: the forms stay refused for the
 *       session).
 *   (f) [p6-SFB] rop6-rb-transfer-denied — H-RB-5 on RB's storage-denied
 *       profile [p6-INT4: now a memory session]: the DC transfer write legs
 *       + the export collector answer rop6-transfer-no-host:storage BY NAME
 *       (never a raw TypeError), and a real export lands the refusal in the
 *       transfer notes.
 *  Every wait is on oracle state (canvas dataset / live host), never a fixed
 *  sleep. Harness-only legs are labelled: the S7 save seed (a 4000 envelope
 *  written through the page's own save.js, exactly like PH1 S7 and the PP
 *  mint), the storage patches (the failure being tested), the
 *  fault injections (the failure being tested), the visibility override
 *  (headless never reports `hidden` on its own — PH1 §7.2), and the link
 *  drop + `online` dispatch (the failure being tested; headless Chrome's link
 *  never drops, so it never fires `online` itself).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

/** RED/GREEN A/B (off by default): RB_BASELINE=1 serves the three host
 *  modules this track changes at RB_BASELINE_REF (default fa02644d, the
 *  branch point) through page.route, so the SAME cases run against the
 *  pre-fix host and must fail there. The normal run never sets it. */
const RB_BASELINE = process.env.RB_BASELINE === '1' ? String(process.env.RB_BASELINE_REF || 'fa02644d') : null;
const BASELINE_SRC = RB_BASELINE
  ? Object.fromEntries([
    ['src/packs/rop6/index.js', 'src/packs/rop6/index.js'],
    // Historical commits keep boot under core/; the live route serves the
    // moved host/ path so the browser graph matches the current import map.
    ['src/packs/rop6/host/boot.js', 'src/packs/rop6/core/boot.js'],
    ['src/packs/rop6/core/audio.js', 'src/packs/rop6/core/audio.js'],
  ].map(([livePath, historicalPath]) => [
    livePath,
    execFileSync('git', ['-c', 'core.autocrlf=false', 'show', `${RB_BASELINE}:${historicalPath}`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 }),
  ]))
  : null;
/** RED/GREEN A/B for the verify:RB fix (off by default): RB_ROBUST_REF=<ref>
 *  serves src/game/rop6/robust.js at that ref (7ad6ded6 = before the fix of
 *  the stuck connection notice) through page.route, so the offline cases run
 *  against the old fetch gate and must fail there. */
const RB_ROBUST_REF = process.env.RB_ROBUST_REF ? String(process.env.RB_ROBUST_REF) : null;
const ROBUST_SRC = RB_ROBUST_REF
  ? execFileSync('git', ['-c', 'core.autocrlf=false', 'show', `${RB_ROBUST_REF}:src/packs/rop6/core/session-resilience.js`], { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 })
  : null;
async function installBaseline(page) {
  if (ROBUST_SRC) await page.route((url) => url.pathname === '/src/packs/rop6/core/session-resilience.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: ROBUST_SRC }));
  if (!BASELINE_SRC) return;
  for (const [p, body] of Object.entries(BASELINE_SRC)) {
    await page.route((url) => url.pathname === `/${p}`, (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body }));
  }
}

/** [p6-SFB] RED/GREEN A/B for the H-RB-3/H-RB-5 host fixes (off by default):
 *  SFB_APP_REF=<ref> serves the pack-6 host entry (src/packs/rop6/index.js)
 *  at that ref through page.route, so the SAME cases run against the pre-fix
 *  host and must fail there. The ref must carry the decomposed pack-6 host
 *  entry; the other SFB modules changed only additively (field.js +bytes,
 *  boot.js/mission.js strings/comments), so the base host entry stays
 *  coherent with them. */
const SFB_APP_REF = process.env.SFB_APP_REF ? String(process.env.SFB_APP_REF) : null;
const SFB_APP_SRC = SFB_APP_REF
  ? execFileSync('git', ['-c', 'core.autocrlf=false', 'show', `${SFB_APP_REF}:src/packs/rop6/index.js`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })
  : null;
async function installSfbBaseline(page) {
  if (SFB_APP_SRC) await page.route((url) => url.pathname === '/src/packs/rop6/index.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: SFB_APP_SRC }));
}

/** HARNESS-ONLY (the failure being tested): the link drops while the named
 *  asset requests are in flight. Each listed key's NEXT request (or every
 *  asset request while `__rbLink.down`) rejects exactly as a lost link
 *  rejects a fetch — `TypeError: Failed to fetch` — without a request being
 *  made (a real offline also logs net::ERR_INTERNET_DISCONNECTED, which the
 *  harness counts as a page error; the page under test sees the same
 *  rejection). Every asset request is counted per key (`asked`), so a case
 *  can prove a one-shot key is never asked again. */
async function installLinkDrop(page, keys = []) {
  await page.addInitScript((initial) => {
    const link = { drop: new Set(initial), hold: new Set(), down: false, dropped: [], asked: {} }; // [p6-SFB] hold: keys that fail EVERY request until the case releases them (H-RB-3 recovery proof)
    window.__rbLink = link;
    const orig = window.fetch.bind(window);
    window.fetch = function rbFetch(input, init) {
      let key = null;
      try {
        const u = new URL(typeof input === 'string' ? input : ((input && input.url) || String(input)), location.href);
        const i = u.pathname.indexOf('/assets6/');
        if (i >= 0) key = decodeURIComponent(u.pathname.slice(i + '/assets6/'.length));
      } catch { key = null; } // not an asset URL: passes through untouched
      if (key !== null) {
        link.asked[key] = (link.asked[key] || 0) + 1;
        if (link.down || link.drop.has(key) || link.hold.has(key)) { // [p6-SFB] hold never deletes (released by the case)
          link.drop.delete(key);
          link.dropped.push({ key, at: Date.now() });
          return Promise.reject(new TypeError('Failed to fetch'));
        }
      }
      return orig(input, init);
    };
  }, keys);
}

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

// [p6-INT2] TK's calibration knob (TK1-clock.md §4.1; the same constant as rop6-pp-cases.mjs): the
// guest ticks at a fixed 30 fps, so a wall-clock budget that covers N guest frames needs 2x the ms.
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
    const sh = document.getElementById('rop6-shell');
    const host = sh && sh._rop6Host ? sh._rop6Host : null;
    // The play loop's own frame counter (rop6Play reads `running:<block>` at an
    // entry until the first frame republishes it, so it is not a clock).
    const play = host ? host.play : null;
    const cn = String(d.rop6CrossN || '').split(':').map(Number);
    return {
      ds: d,
      frame: play && Number.isInteger(play.frame) ? play.frame : null,
      playStatus: play ? play.status : null,
      crosses: Number.isFinite(cn[0]) ? cn[0] : null,
      chases: Number.isFinite(cn[1]) ? cn[1] : null,
      unattended: Number.isFinite(cn[2]) ? cn[2] : null,
      cw: canvas ? canvas.width : null,
      ch: canvas ? canvas.height : null,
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
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  }
}

/** A REAL touch at a design point (1280x768 space) on the canvas. */
async function tap(page, dx, dy) {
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
}

/** Wait until the play loop ran `n` more frames (the tap was consumed and the
 *  oracle republished) — the play frame counter is the clock. */
async function framesPass(page, since, n = 2, timeoutMs = 20000) {
  return poll(page, async () => {
    const o = await oracle(page);
    return o.frame !== null && since !== null && o.frame >= since + n ? { ok: true, value: o } : { ok: false, detail: `frame=${o.frame} since=${since} play=${o.ds.rop6Play}` };
  }, timeoutMs, `${n} play frames pass`);
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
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
    if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

/** Production boot -> title -> (first-run ScreenRate) -> hub, by real touch. */
async function toHub(page, base, query = '') {
  await page.goto(`${base}/?game=6${query}`, { waitUntil: 'domcontentloaded' });
  await titleToHub(page);
}

/** The loaded page's title -> (first-run ScreenRate) -> hub, by real touch. */
async function titleToHub(page) {
  const booted = await poll(page, async () => {
    const o = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(o.ds.rop6Paint || ''));
    const ok = o.ds.rop6State === 'refused' || (o.ds.rop6State === 'title' && painted);
    return ok ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} paint=${o.ds.rop6Paint || '-'}` };
  }, 180000, 'the title paints');
  assert.notEqual(booted.ds.rop6State, 'refused', `the pack boots (refusal: ${booted.ds.rop6Refusal || ''})`);
  let s = null;
  for (let i = 0; i < 6 && !s; i += 1) {
    await tap(page, 640, 384);
    try {
      s = await poll(page, async () => {
        const o = await oracle(page);
        return o.ds.rop6State === 'screenrate' || o.ds.rop6State === 'mainmenu' ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State}` };
      }, 8000, 'the title tap leaves the title');
    } catch { s = null; }
  }
  assert.ok(s, 'the title answered a real tap');
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    s = null;
    for (let i = 0; i < 8 && !s; i += 1) {
      await tap(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1));
      await tap(page, td.x + (td.w >> 1), td.y + (td.h >> 1));
      try {
        s = await poll(page, async () => {
          const o = await oracle(page);
          return o.ds.rop6State === 'mainmenu' ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State}` };
        }, 6000, 'Decision reaches the hub');
      } catch { s = null; }
    }
  }
  assert.ok(s && s.ds.rop6State === 'mainmenu', 'the hub by touch');
  await poll(page, async () => {
    const o = await oracle(page);
    return /^hub:/.test(String(o.ds.rop6Mainmenu || '')) ? { ok: true, value: o } : { ok: false, detail: `mainmenu=${o.ds.rop6Mainmenu || '-'}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
}

/** Hub -> episode twin -> entry-new: New Game by touch (PP B2's path). */
async function newGame(page) {
  await openEpisode(page);
  return enterNewGame(page);
}

/** Hub -> the episode screen by touch (New Game's first half). */
async function openEpisode(page) {
  let e = null;
  for (let i = 0; i < 6 && !e; i += 1) {
    await tap(page, 247, 340);
    try {
      e = await poll(page, async () => {
        const o = await oracle(page);
        return o.ds.rop6State === 'episode' ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State}` };
      }, 6000, 'the episode screen opens');
    } catch { e = null; }
  }
  assert.ok(e, 'episode screen by touch');
  await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
  return e;
}

/** The episode screen -> entry-new -> play by touch (New Game's second half). */
async function enterNewGame(page) {
  let p = null;
  for (let i = 0; i < 6 && !p; i += 1) {
    await tap(page, 641, 361);
    try {
      p = await poll(page, async () => {
        const o = await oracle(page);
        return o.ds.rop6State === 'play' && o.frame !== null ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} play=${o.ds.rop6Play}` };
      }, 8000, 'entry-new enters play');
    } catch { p = null; }
  }
  assert.ok(p, 'New Game by touch');
  return p;
}

/** One REAL player tap chosen from the live oracle (choice row / popup
 *  dismiss / the message area), then wait until two play frames passed. */
async function playerTap(page) {
  let o = await oracle(page);
  if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
    await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
    o = await oracle(page);
  }
  const waits = String(o.ds.rop6Waits || '');
  const hits = (s) => String(s || '').split(';').map((h) => /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h)).filter(Boolean)
    .map((m) => ({ name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] }));
  let pt = [640, 384];
  const pop = hits(o.ds.rop6PopupHits)[0];
  const row = hits(o.ds.rop6ChoiceHits).find((h) => h.name.indexOf('row') === 0);
  if (o.ds.rop6Popup && o.ds.rop6Popup !== 'pending' && pop) pt = [pop.x + (pop.w >> 1), pop.y + (pop.h >> 1)];
  else if (waits.includes('choice') && row) pt = [row.x + (row.w >> 1), row.y + (row.h >> 1)];
  await tap(page, pt[0], pt[1]);
  return framesPass(page, o.frame, 2);
}

const liveCross = (page) => page.evaluate(() => {
  const p = document.getElementById('rop6-shell')._rop6Host.play;
  const s = p.crossState();
  return { chases: s.chases, crosses: s.crosses, unattended: s.unattended, pathLen: s.path.length, dropped: s.pathDropped, block: p.block, status: p.status };
});

// ---------------------------------------------------------------------------
// (a) PH-01 — a long session keeps ticking past the old 400-fire stop
// ---------------------------------------------------------------------------

const rbLongSession = {
  id: 'rop6-rb-long-session',
  title: '[p6-RB] PH-01: a long honest session by REAL touch — a 4000 save continued by touch to the map-1 hub frontier (PH1 S7), then real frontier taps until ONE scene run holds 930 fires (30 min at PH1\'s ~31 fires/min; the old stop refused:rop6-play-cross-budget at 401) — the host keeps ticking and real taps still fire',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'budget'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  // [p6-INT2] TK x RB: every real tap waits until the loop's frame counter is 2 past its read
  // (framesPass) — 2 guest ticks = 66 ms at TK's fixed 30 fps, 2 rAF frames = 33 ms on the old
  // 60 Hz host — so the walk takes longer by TK's own rule (TK1-clock.md §4.1: TK_SLOW = 2x for
  // anything that covers N guest frames). Measured on INT2 (run-20261001-171606-ulpro): 1,780
  // real taps in 559.6 s (314 ms/tap; RB's 60 Hz tree: 122.5 s, 68.8 ms/tap), case 604.9 s of the
  // old 900 s budget (1.49x headroom). 900000 -> 900000 * TK_SLOW = 1800000 (2.98x). No assertion changed.
  timeoutMs: 900000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    // HARNESS-ONLY seed (PH1 S7 / the PP mint): a save envelope at block 4000
    // written through the page's own save.js, so the hub continue resumes there.
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      const save = await import('/src/packs/rop6/core/save.js');
      localStorage.clear();
      const gs = save.createRoP6GameSwitch({});
      gs.setCurEpisodeIdx(0);
      const vm = new TextEncoder().encode(JSON.stringify({ block: 4000, frame: 0, clear: [0, 0, 0] }));
      save.writeRoP6Save(localStorage, gs, vm, Date.now(), {});
    });
    await toHub(page, baseUrl);
    let entered = null;
    for (let i = 0; i < 6 && !entered; i += 1) {
      await tap(page, 1149, 195); // [p6-VPF] F1 the hub CONTINUE twin ANCHORED (1019,151,261,88)
      try {
        entered = await poll(page, async () => {
          const o = await oracle(page);
          return o.ds.rop6State === 'play' && o.frame !== null ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} hit=${o.ds.rop6MainmenuHit || '-'}` };
        }, 8000, 'the hub continue enters play');
      } catch { entered = null; }
    }
    assert.ok(entered, 'continue by touch');
    assert.equal(entered.ds.rop6Resume, '4000:saved', 'resumed the seeded 4000 save');
    // Real taps until the hub frontier fires on taps (PH1 S7: block 2070,
    // one fire per two taps). Every tap waits for two play frames.
    let taps = 0;
    let c0 = await liveCross(page);
    for (; taps < 400; taps += 1) {
      await playerTap(page);
      const c = await liveCross(page);
      if (c.block !== 4000 && c.chases >= 40) { c0 = c; break; }
    }
    assert.ok(c0.chases >= 40, `the walk reached the hub frontier by ${taps} real taps (chases=${c0.chases}, block=${c0.block})`);
    // THE LONG SESSION, BY REAL TOUCH ONLY: frontier taps until ONE scene run
    // holds a 30-minute-equivalent fire count (PH1 §9.1: the scripted walk
    // fires ~31 scripts/min -> 930 in 30 min; the old per-scene stop was 400,
    // ~13 min). Every fire comes from a real tap (no harness verb call); the
    // loop stops early if the host refuses (the pre-fix host does at 401).
    const RB_LONG_FIRES = 930;
    const realStart = await liveCross(page);
    let realTaps = 0;
    let cur = realStart;
    let maxUnattended = realStart.unattended;
    let refusedAt = null;
    const tStart = Date.now();
    for (; realTaps < 5000 && cur.chases < RB_LONG_FIRES; realTaps += 1) {
      const o = await playerTap(page);
      cur = await liveCross(page);
      maxUnattended = Math.max(maxUnattended, cur.unattended ?? 0);
      if (cur.status === 'refused' || /cross-budget/.test(String(o.ds.rop6Play))) { refusedAt = { taps: realTaps + 1, chases: cur.chases, play: o.ds.rop6Play }; break; }
    }
    const longMs = Date.now() - tStart;
    assert.equal(refusedAt, null, `the host refused a long honest session by real touch: ${JSON.stringify(refusedAt)} (was refused:rop6-play-cross-budget)`);
    assert.ok(cur.chases >= RB_LONG_FIRES, `real frontier taps drove ONE scene run to ${cur.chases} fires (target ${RB_LONG_FIRES}, ${realTaps} taps)`);
    assert.ok(maxUnattended <= 2, `the budget's count never exceeded the verb spacing during the session (max ${maxUnattended})`);
    const fLong = (await oracle(page)).frame;
    // The loop keeps ticking with no input: 60 more frames, none refused.
    const ticked = await poll(page, async () => {
      const o = await oracle(page);
      if (/cross-budget/.test(String(o.ds.rop6Play))) return { ok: true, value: o };
      return o.frame !== null && o.frame >= fLong + 60 ? { ok: true, value: o } : { ok: false, detail: `play=${o.ds.rop6Play}` };
    }, 60000, '60 frames after the long session');
    assert.doesNotMatch(String(ticked.ds.rop6Play), /cross-budget/, `still ticking after ${cur.chases} fires (was refused:rop6-play-cross-budget)`);
    // Real taps still work: the host answers and fires.
    const beforeTail = await liveCross(page);
    let tail = 0;
    for (; tail < 60; tail += 1) {
      await playerTap(page);
      const c = await liveCross(page);
      if (c.chases > beforeTail.chases) break;
    }
    const end = await liveCross(page);
    const endO = await oracle(page);
    assert.ok(end.chases > beforeTail.chases, `a real tap fired after the long session (${beforeTail.chases} -> ${end.chases})`);
    assert.ok(end.unattended <= 2, `the budget's count stays at the verb spacing (${end.unattended})`);
    assert.ok(end.pathLen <= 512 && end.dropped > 0, `the live path is capped (${end.pathLen} kept, ${end.dropped} dropped)`);
    assert.equal(end.pathLen + end.dropped, end.crosses, 'every fire is accounted for (kept + dropped = crosses)');
    assert.doesNotMatch(String(endO.ds.rop6Play), /cross-budget/);
    // The oracle key and the live state, read in ONE task (no frame between them).
    const pub = await page.evaluate(() => {
      const s = document.getElementById('rop6-shell')._rop6Host.play.crossState();
      return { ds: document.getElementById('game').dataset.rop6CrossN, live: `${s.crosses}:${s.chases}:${s.unattended}:${s.pathDropped}` };
    });
    assert.equal(pub.ds, pub.live, 'rop6CrossN publishes crosses:chases:unattended:dropped');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-rb-long-session', walkTaps: taps + 1, frontier: c0, realStart, realTaps, longMs, maxUnattended, afterLong: cur, end, crossN: endO.ds.rop6CrossN, play: endO.ds.rop6Play });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-long-session'] }, chases: end.chases, realTaps, unattended: end.unattended, play: endO.ds.rop6Play };
  },
};

// ---------------------------------------------------------------------------
// (b) PH-06 — storage denied / full
// ---------------------------------------------------------------------------

/** Lit pixels in the top notice strip vs the frame below it (canvas px). */
async function stripInk(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const ctx = c.getContext('2d');
    const h = Math.max(16, Math.round(c.height * 0.07));
    const d = ctx.getImageData(0, 0, c.width, h).data;
    let yellow = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 170 && d[i + 2] < 160) yellow += 1;
    return { yellow, stripH: h, w: c.width };
  });
}

async function playsByTouch(page) {
  const p = await newGame(page);
  let o = p;
  // [p6-INT5] VD x RB: op121 delays are device-true seconds now, so New Game's pre-text stretch (~5 s of
  // script delay) outlasts 40 two-frame taps (~4 s). Same proof (a Hangul line by touch), wall-budgeted:
  // taps advance tap waits and no-op through delays until Hangul shows or 30 s pass.
  const t0 = Date.now();
  for (let i = 0; i < 400 && Date.now() - t0 < 30000; i += 1) {
    o = await playerTap(page);
    if (/[가-힣]/.test(String(o.ds.rop6Text || ''))) break;
  }
  assert.match(String(o.ds.rop6Text || ''), /[가-힣]/, 'a Hangul dialogue line reached the screen by touch');
  return o;
}

const rbStorageDenied = {
  id: 'rop6-rb-storage-denied',
  title: '[p6-RB] PH-06 [p6-INT4] INT4b(a): localStorage denied (the window getter throws SecurityError before any app script — Chrome "block all cookies") — no black screen: the pack boots on a memory session, the in-canvas notice says storage-denied LOUDLY, every save lands session-only (saved:true, persistent:false, refusal storage-denied), and New Game plays by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'storage'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
      });
    });
    await toHub(page, baseUrl);
    const hub = await oracle(page);
    assert.equal(hub.ds.rop6Notice, 'storage-denied', `the notice is up (${hub.ds.rop6Notice})`);
    assert.match(String(hub.ds.rop6Storage), /^memory:storage-denied:w\d+\/f0$/, `a memory session, loud (${hub.ds.rop6Storage})`);
    assert.equal(hub.ds.rop6Ph2Store, 'memory:denied:SecurityError', 'PH2 installed the in-memory store underneath');
    const ink = await stripInk(page);
    if (hub.ds.rop6Ph2Notice === 'shown') {
      const domNotice = await page.evaluate(() => document.getElementById('rop6-ph2-notice')?.textContent || '');
      assert.match(domNotice, /이번 접속 동안만 저장됩니다/, `PG6-23: DOM notice carries unified session-only copy (${domNotice})`);
      assert.equal(ink.yellow, 0, `PG6-23: canvas notice strip stays suppressed while #rop6-ph2-notice is shown (${ink.yellow}px)`);
    } else {
      assert.ok(ink.yellow > 5, `the notice strip is painted in the canvas when DOM notice is off (${ink.yellow} notice-ink px in the ${ink.stripH}px strip)`);
    }
    const o = await playsByTouch(page);
    const f0 = o.frame;
    const later = await framesPass(page, f0, 30);
    assert.notEqual(later.ds.rop6State, 'refused');
    const save = await page.evaluate(() => {
      const p = document.getElementById('rop6-shell')._rop6Host.play;
      const s = window.localStorage;
      return {
        autosave: p.autosave({ auto: true }),
        explicit: p.doSave({ via: 'rb-case' }),
        life: p.lifecycleSave(),
        memory: !!(s && s.rop6Ph2Memory),
        keys: s ? Array.from({ length: s.length }, (_, i) => s.key(i)) : [],
      };
    });
    for (const [name, r] of [['autosave', save.autosave], ['explicit', save.explicit]]) {
      assert.equal(r.saved, true, `${name}: the save LANDED (in memory — the player keeps playing)`);
      assert.equal(r.persistent, false, `${name}: ...but only for this session`);
      assert.equal(r.refusal, 'storage-denied', `${name}: the session refusal is named`);
    }
    if (save.life.saved) {
      assert.equal(save.life.persistent, false, 'lifecycle: a landed save is session-only');
      assert.equal(save.life.refusal, 'storage-denied', 'lifecycle: the session refusal is named');
    } else {
      assert.match(String(save.life.skip || ''), /^rop6-life-/, `lifecycle: a skipped save names its skip (${save.life.skip || save.life.refusal})`);
    }
    assert.equal(save.memory, true, 'window.localStorage is the in-memory store');
    assert.ok(save.keys.includes('roomofprey6.save'), `the game saved into it (${save.keys.join(',')})`);
    assert.equal((await oracle(page)).ds.rop6Notice, 'storage-denied', 'the notice stays in play');
    assert.deepEqual(errs, [], 'no page errors with storage denied');
    ctx.record({
      case: 'rop6-rb-storage-denied', notice: hub.ds.rop6Notice, storage: hub.ds.rop6Storage, ink,
      autosave: { saved: save.autosave.saved, persistent: save.autosave.persistent, refusal: save.autosave.refusal },
      keys: save.keys, text: String(o.ds.rop6Text).slice(0, 40), frame: later.frame,
    });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-storage-denied'] }, notice: hub.ds.rop6Notice };
  },
};

const rbStorageFull = {
  id: 'rop6-rb-storage-full',
  title: '[p6-RB] PH-06 [p6-INT4] INT4b(b): the store fills MID-SESSION (Storage.prototype.setItem starts throwing QuotaExceededError, armed by the case at the hub) — the continued 2013 scene’s own entry op114 autosave meets it in play and the session fails over to memory: the failing save LANDS session-only (saved:true, persistent:false, refusal storage-full), the storage-full notice goes up and stays, the game plays on by touch (no more silent no-save)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'storage'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    // HARNESS-ONLY (the failure being tested): writes pass through until the
    // case arms the quota failure mid-session (at the hub, before the continued
    // scene's entry op114) — a boot-time failure would be the storage-denied
    // profile, not a mid-session full store.
    await page.addInitScript(() => {
      window.__rbWriteFails = 0;
      window.__rbArmFull = false;
      const realSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function setItem(k, v) {
        if (window.__rbArmFull) {
          window.__rbWriteFails += 1;
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        }
        return realSetItem.call(this, k, v);
      };
    });
    await toHub(page, baseUrl);
    // Before the failure: saves persist and no notice is up.
    const before = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.autosave({ auto: true }));
    assert.equal(before.saved, true, 'pre-failure saves land');
    assert.equal(before.persistent, true, 'pre-failure saves persist');
    assert.equal((await oracle(page)).ds.rop6Notice, '', 'no notice before the failure');
    // HARNESS-ONLY seed (the PP mint pattern, like rop6-rb-canvas-context-null's
    // 2013 seed): a 2013 save through the page's own save.js. Block 2013 opens
    // with op114 (its 2nd command, unconditional), so continuing it drives the
    // loop's own op114 autosave DETERMINISTICALLY — no taps between the arm and
    // the trigger. (The old New-Game route armed past 21000's tap-phase-
    // dependent if/else (21002 vs 21003) and usually landed in the op114-free
    // 21080 dispatch trap, where ~1800 taps spin on a done block forever.)
    await page.evaluate(async () => {
      const save = await import('/src/packs/rop6/core/save.js');
      const gs = save.createRoP6GameSwitch({});
      gs.setCurEpisodeIdx(0);
      const vm = new TextEncoder().encode(JSON.stringify({ block: 2013, frame: 0, clear: [0, 0, 0] }));
      save.writeRoP6Save(localStorage, gs, vm, Date.now(), {});
    });
    // Reboot so the hub mounts WITH the seeded save (its CONTINUE twin is a
    // mount-time read): the quota patch is an init script, so it survives the
    // reload; the arm flag is set after it.
    await toHub(page, baseUrl);
    await page.evaluate(() => { window.__rbArmFull = true; });
    // The hub continue enters the seeded scene by touch; its entry op114 meets
    // the quota failure in play -> failover (no taps needed after this: the
    // 114 fires in the block's first frames).
    let entered = null;
    for (let i = 0; i < 6 && !entered; i += 1) {
      await tap(page, 1149, 195); // [p6-VPF] F1 the hub CONTINUE twin ANCHORED
      try {
        entered = await poll(page, async () => {
          const o = await oracle(page);
          return o.ds.rop6State === 'play' && o.frame !== null ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} hit=${o.ds.rop6MainmenuHit || '-'}` };
        }, 8000, 'the hub continue enters play');
      } catch { entered = null; }
    }
    assert.ok(entered, 'continue by touch');
    assert.equal(entered.ds.rop6Resume, '2013:saved', 'resumed the seeded 2013 save');
    // The continued scene's own entry op114 autosave meets the quota failure in
    // play -> the session fails over to memory: the save lands session-only +
    // the notice. No taps: the 114 is the block's 2nd command.
    const full = await poll(page, async () => {
      const v = await oracle(page);
      const last = await page.evaluate(() => {
        const s = document.getElementById('rop6-shell')._rop6Host.play.lastSave;
        return s ? { saved: s.saved, persistent: s.persistent ?? null, refusal: s.refusal || null, block: s.block ?? null, auto: s.auto ?? null } : null;
      });
      if (v.ds.rop6Notice === 'storage-full' && last && last.saved === true && last.persistent === false && last.refusal === 'storage-full') return { ok: true, value: { ...v, last } };
      return { ok: false, detail: `notice=${v.ds.rop6Notice || '-'} storage=${v.ds.rop6Storage || '-'} lastSave=${JSON.stringify(last)}` };
    }, 60000, "the continued scene's entry op114 autosave fails over to memory and the notice is up");
    assert.equal(full.last.block, 2013, 'the failover save is block 2013’s loop op114 autosave');
    assert.notEqual(full.last.auto, false, '...an automatic (op114) save, not a manual one');
    assert.match(String(full.ds.rop6Storage), /^memory:storage-full:w\d+\/f\d+:write:QuotaExceededError$/, `failed over, loud (${full.ds.rop6Storage})`);
    const fails = await page.evaluate(() => window.__rbWriteFails);
    assert.ok(fails >= 1, `the patched store refused ${fails} write(s)`);
    const ink = await stripInk(page);
    assert.ok(ink.yellow > 5, `the notice strip is painted (${ink.yellow})`);
    // The player keeps playing on the memory session BY TOUCH: real taps
    // advance the continued scene's dialogue (block 2013 is dialogue-rich;
    // wall-budgeted like playsByTouch for the device-true op121 delays).
    let o = full;
    const t0 = Date.now();
    for (let i = 0; i < 400 && Date.now() - t0 < 30000; i += 1) {
      o = await playerTap(page);
      if (/[가-힣]/.test(String(o.ds.rop6Text || ''))) break;
    }
    assert.match(String(o.ds.rop6Text || ''), /[가-힣]/, 'a Hangul dialogue line reached the screen by touch after the failover');
    // Later saves land session-only, the save reads back, the notice stays.
    const after = await page.evaluate(() => {
      const p = document.getElementById('rop6-shell')._rop6Host.play;
      return { save: p.doSave({ via: 'rb-case' }), back: p.readPosition() };
    });
    assert.equal(after.save.saved, true, 'post-failover saves land');
    assert.equal(after.save.persistent, false, 'post-failover saves are session-only');
    assert.equal(after.save.refusal, 'storage-full');
    assert.equal(after.back.restored, true, 'the memory save reads back');
    const later = await framesPass(page, full.frame, 30);
    assert.notEqual(later.ds.rop6State, 'refused', 'the game plays on');
    assert.equal(later.ds.rop6Notice, 'storage-full', 'the notice stays up');
    assert.deepEqual(errs, [], 'no page errors with a full store');
    ctx.record({
      case: 'rop6-rb-storage-full', notice: full.ds.rop6Notice, storage: full.ds.rop6Storage, fails, ink,
      lastSave: full.last, text: String(o.ds.rop6Text).slice(0, 40),
    });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-storage-full'] }, notice: full.ds.rop6Notice };
  },
};

// ---------------------------------------------------------------------------
// (c) PH-11 — a thrown error inside one frame does not stop the next frames
// ---------------------------------------------------------------------------

const rbFrameFault = {
  id: 'rop6-rb-frame-fault',
  title: '[p6-RB] PH-11/P6-C14: an uncaught exception in tick, sceneView, or crossState (each on its own fresh boot) logs once via console.error, publishes rop6FrameErr, latches fatal and stopped, leaves zero uncaught pageerror, and keeps the host rAF loop advancing',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'frame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 360000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    // The injected faults are logged through console.error by the host (the
    // harness fails a lane on any console error — the guard keeps that
    // sensitivity). Each fresh boot resets window.__rbLogged and routes ONLY
    // its own marked message to console.warn; every other console.error fails.
    await page.addInitScript(() => {
      window.__rbLogged = [];
      const orig = console.error.bind(console);
      console.error = (...a) => {
        const s = a.map((x) => String(x && x.message ? x.message : x)).join(' ');
        if (s.includes('rb-injected')) { window.__rbLogged.push(s); console.warn(...a); return; }
        orig(...a);
      };
    });
    const legs = [];
    // P6-C14: rop6GuestFault latches fatal/stopped one-way for the page owner,
    // so tick (1:tick), sceneView (1:paint), and crossState (1:frame:play) each
    // run on a fresh boot.
    for (const [leg, prefix] of [['tick', '1:tick'], ['sceneView', '1:paint'], ['crossState', '1:frame:play']]) {
      await toHub(page, baseUrl);
      await playsByTouch(page);
      await page.evaluate((name) => {
        const p = document.getElementById('rop6-shell')._rop6Host.play;
        const orig = p[name];
        let armed = true;
        p[name] = function rbInjected(...a) {
          if (armed) { armed = false; throw new Error(`rb-injected-${name}-fault`); }
          return orig.apply(this, a);
        };
      }, leg);
      const expectedErr = `${prefix}:rb-injected-${leg}-fault`;
      const latched = await poll(page, async () => {
        const o = await oracle(page);
        const st = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Transfer.state());
        return o.ds.rop6FrameErr === expectedErr && st.fatal === true && st.stopped === true
          ? { ok: true, value: { o, st } }
          : { ok: false, detail: `err=${o.ds.rop6FrameErr || '-'} fatal=${st.fatal} stopped=${st.stopped}` };
      }, 60000, `the ${leg} fault publishes and latches P6-C14`);
      const rafFrames = await page.evaluate(() => new Promise((resolve) => {
        let n = 0;
        const step = () => {
          n += 1;
          if (n >= 20) resolve(n);
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }));
      assert.equal(rafFrames, 20, `${leg}: rAF loop kept advancing 20 frames after fault (no dead loop)`);
      const after = await oracle(page);
      const afterSt = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Transfer.state());
      const logged = await page.evaluate(() => window.__rbLogged.length);
      assert.equal(after.ds.rop6FrameErr, expectedErr, `${leg}: fault published on rop6FrameErr`);
      assert.equal(logged, 1, `${leg}: fault logged once via console.error, never swallowed or spammed`);
      assert.equal(afterSt.fatal, true, `${leg}: fatal latched true`);
      assert.equal(afterSt.stopped, true, `${leg}: stopped latched true`);
      assert.equal(afterSt.stopReason, 'frame-fault', `${leg}: stopReason latched frame-fault`);
      assert.equal(after.frame, latched.o.frame, `${leg}: guest play.frame remains halted once stopped`);
      legs.push({ leg, err: after.ds.rop6FrameErr, logged, fatal: afterSt.fatal, stopped: afterSt.stopped, frame: after.frame, rafFrames });
    }
    assert.deepEqual(errs, [], 'no uncaught page errors (the faults never escaped a frame)');
    ctx.record({ case: 'rop6-rb-frame-fault', legs });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-frame-fault'] }, legs };
  },
};

// ---------------------------------------------------------------------------
// (c2) PH-11 — PH1 S14 replayed: offscreen canvases refuse a 2d context
// ---------------------------------------------------------------------------

const rbCanvasNull = {
  id: 'rop6-rb-canvas-context-null',
  title: '[p6-RB] PH-11: PH1 S14 replayed — from the hub on every offscreen canvas refuses a 2d context (iOS past its canvas-memory cap, a lost context) and the hub continue enters the 2013 scene: the parts without a context are skipped, counted (rop6DrawableFail) and warned, nothing throws, the rAF chain keeps running and real taps still move the game (pre-fix: the putImageData TypeError froze it on frame 2)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'frame', 'canvas'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    const warned = [];
    page.on('console', (m) => { if (m.type() === 'warning' && /offscreen canvas refused a 2d context/.test(m.text())) warned.push(m.text()); });
    // The failure being tested (PH1 S14's INIT verbatim, installed before any
    // app script; armed at the hub): every canvas but the game canvas answers
    // getContext with null.
    await page.addInitScript(() => {
      const gc = HTMLCanvasElement.prototype.getContext;
      window.__rbCanvasFail = false;
      window.__rbCtxRefused = 0;
      HTMLCanvasElement.prototype.getContext = function getContext(...a) {
        if (window.__rbCanvasFail && this.id !== 'game') { window.__rbCtxRefused += 1; return null; }
        return gc.apply(this, a);
      };
    });
    // HARNESS-ONLY seed (PH1 S14 verbatim): a 2013 save through the page's own save.js.
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      const save = await import('/src/packs/rop6/core/save.js');
      localStorage.clear();
      const gs = save.createRoP6GameSwitch({});
      gs.setCurEpisodeIdx(0);
      const vm = new TextEncoder().encode(JSON.stringify({ block: 2013, frame: 0, clear: [0, 0, 0] }));
      save.writeRoP6Save(localStorage, gs, vm, Date.now(), {});
    });
    await toHub(page, baseUrl);
    await page.evaluate(() => { window.__rbCanvasFail = true; });
    let entered = null;
    for (let i = 0; i < 6 && !entered; i += 1) {
      await tap(page, 1149, 195); // [p6-VPF] F1 the hub CONTINUE twin ANCHORED
      try {
        entered = await poll(page, async () => {
          const o = await oracle(page);
          return o.ds.rop6State === 'play' && o.frame !== null ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} hit=${o.ds.rop6MainmenuHit || '-'}` };
        }, 8000, 'the hub continue enters play');
      } catch { entered = null; }
    }
    assert.ok(entered, 'continue by touch');
    assert.equal(entered.ds.rop6Resume, '2013:saved', 'resumed the seeded 2013 save (PH1 S14)');
    // PH1 S14: frame 2 was the last one. Here a part meets the null context
    // AND the loop runs 30 more frames.
    const failed = await poll(page, async () => {
      const v = await oracle(page);
      return Number(v.ds.rop6DrawableFail || 0) > 0 && v.frame !== null && v.frame >= entered.frame + 30
        ? { ok: true, value: v }
        : { ok: false, detail: `drawableFail=${v.ds.rop6DrawableFail || '-'} frame=${v.frame} since=${entered.frame} play=${v.ds.rop6Play} err=${v.ds.rop6FrameErr || '-'}` };
    }, 60000, 'a part met a canvas with no 2d context and 30 more frames ran');
    // Real taps still drive the game.
    const t0 = await oracle(page);
    let moved = null;
    for (let i = 0; i < 30 && !moved; i += 1) {
      const o = await playerTap(page);
      if (o.ds.rop6Text !== t0.ds.rop6Text || o.ds.rop6Waits !== t0.ds.rop6Waits || o.ds.rop6Block !== t0.ds.rop6Block) moved = o;
    }
    assert.ok(moved, 'a real tap still moves the game with parts missing');
    const refused = await page.evaluate(() => window.__rbCtxRefused);
    assert.ok(refused > 0, `offscreen getContext refused ${refused} time(s)`);
    assert.notEqual(moved.ds.rop6State, 'refused');
    assert.equal(moved.ds.rop6FrameErr || '', '', 'no frame fault: the drawable guard skipped the part before anything threw');
    assert.doesNotMatch(String(moved.ds.rop6Transfer || ''), /fatal/, 'no fatal overlay (S14 saw rop6Transfer=fatal)');
    assert.ok(warned.length >= 1, 'the skipped parts were warned about (console.warn), never silent');
    assert.deepEqual(errs, [], 'no page errors (PH1 S14: the unguarded putImageData TypeError froze the game on frame 2)');
    ctx.record({ case: 'rop6-rb-canvas-context-null', drawableFail: moved.ds.rop6DrawableFail, refused, warned: warned.length, frames: [entered.frame, failed.frame, moved.frame], block: moved.ds.rop6Block, text: String(moved.ds.rop6Text || '').slice(0, 40) });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-canvas-context-null'] }, drawableFail: moved.ds.rop6DrawableFail };
  },
};

// ---------------------------------------------------------------------------
// (d) PH-14 — hidden -> visible saves and resumes audio
// ---------------------------------------------------------------------------

const rbLifecycle = {
  id: 'rop6-rb-lifecycle',
  title: '[p6-RB] PH-14: going hidden writes the current block’s START state (via lifecycle — a state an op114 opening that block writes) and pauses the playing pack-6 audio; coming back resumes exactly those elements',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'lifecycle', 'audio'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    const errs = collectErrors(page);
    // Land on the app origin first: the seed below imports the page's own
    // save.js, which only resolves on an app URL (not the fresh-context page).
    await toHub(page, baseUrl);
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* fresh origin */ } }).catch(() => {});
    // HARNESS-ONLY seed (the PP mint pattern): a 21000 save with FRESH
    // switches through the page's own save.js. Entry-new reaches 21000 only
    // through a timed entry lottery (otherwise it bypasses to the silent 21080
    // dispatch trap, where the old ready poll spun ~890 crosses); continuing
    // 21000 runs its prefix on fresh bits, where op203's AND7 reads bit 0 as 0
    // (bit 0 has no writer anywhere: no op195, no host call) so op10
    // (global[0]===1) is deterministically FALSE -> the else leg 21002, whose
    // straight-line run (no ifs) plays a 34 s clip. No taps before the branch.
    await page.evaluate(async () => {
      const save = await import('/src/packs/rop6/core/save.js');
      const gs = save.createRoP6GameSwitch({});
      gs.setCurEpisodeIdx(0);
      const vm = new TextEncoder().encode(JSON.stringify({ block: 21000, frame: 0, clear: [0, 0, 0] }));
      save.writeRoP6Save(localStorage, gs, vm, Date.now(), {});
    });
    await toHub(page, baseUrl); // mounts WITH the seeded save (CONTINUE twin)
    let entered = null;
    for (let i = 0; i < 6 && !entered; i += 1) {
      await tap(page, 1149, 195); // [p6-VPF] F1 the hub CONTINUE twin ANCHORED
      try {
        entered = await poll(page, async () => {
          const o = await oracle(page);
          return o.ds.rop6State === 'play' && o.frame !== null ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} hit=${o.ds.rop6MainmenuHit || '-'}` };
        }, 8000, 'the hub continue enters play');
      } catch { entered = null; }
    }
    assert.ok(entered, 'continue by touch');
    assert.equal(entered.ds.rop6Resume, '21000:saved', 'resumed the seeded 21000 save');
    // Play by touch until a block is running with no save since its start and
    // SUSTAINED pack-6 audio is playing (dur > 2 s with > 0.5 s remaining: a
    // short SFX could end between the hide and the resume poll). No crosses
    // requirement (a continue fires none and op3 calls are not crosses): the
    // hide asserts below carry the proof (saved:21000 must LAND, else the
    // snapshot precondition was wrong — loud, not vacuous).
    const ready = await poll(page, async () => {
      const st = await page.evaluate(() => {
        const p = document.getElementById('rop6-shell')._rop6Host.play;
        const els = [...document.querySelectorAll('#rop6-audio audio')];
        return {
          block: p.block,
          savedBlock: p.lastSave ? p.lastSave.block : null,
          playing: els.filter((e) => !e.paused && Number.isFinite(e.duration) && e.duration > 2 && (e.duration - e.currentTime) > 0.5).map((e) => e.id),
        };
      });
      if (st.block !== null && st.savedBlock !== st.block && st.playing.length > 0) return { ok: true, value: st };
      await playerTap(page);
      return { ok: false, detail: JSON.stringify(st) };
    }, 180000, 'a running block with no save since its start and sustained audio playing');
    const hide = await page.evaluate(async () => {
      const { rop6SaveSlotView } = await import('/src/packs/rop6/core/save.js'); // [P6-C09] the position lives in the episode's D record
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide')); // the same stay in the background: deduped
      const raw = localStorage.getItem('roomofprey6.save');
      const env = raw ? rop6SaveSlotView(JSON.parse(raw)) : null;
      const pos = env && env.vm ? JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(env.vm), (c) => c.charCodeAt(0)))) : null;
      const els = [...document.querySelectorAll('#rop6-audio audio')];
      return { life: document.getElementById('game').dataset.rop6Life, pos, paused: els.filter((e) => e.paused).map((e) => e.id), playing: els.filter((e) => !e.paused).map((e) => e.id) };
    });
    // [p6-RB] K-RB: the `paused`/`resumed` counts name what the RB lifecycle leg
    // itself paused/resumed — NOT the device behavior. On the merged tree the AU
    // audio host (installed before the RB attach) owns background
    // pause/resume and runs first, so the RB leg truthfully reports 0 while
    // every playing element IS paused and resumes on show. The case asserts the
    // PH-14 device behavior (the save, the per-element pause, the resume poll),
    // never the leg attribution (units pin the legs: tests/rop6-robust.test.js).
    assert.match(String(hide.life), new RegExp(`^hidden:visibilitychange:saved:${ready.block}:paused\\d+$`), `the hide saved block ${ready.block} (${hide.life})`);
    assert.equal(hide.pos && hide.pos.block, ready.block, 'the stored position is the current block');
    assert.equal(hide.pos && hide.pos.via, 'lifecycle', 'written by the lifecycle leg (block-start snapshot)');
    for (const id of ready.playing) assert.ok(hide.paused.includes(id), `${id} paused on hide`);
    assert.deepEqual(hide.playing, [], 'nothing plays while hidden');
    const show = await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      return document.getElementById('game').dataset.rop6Life;
    });
    assert.match(String(show), /^visible:visibilitychange:resumed\d+$/, `the show came back via visibilitychange (${show})`);
    const resumed = await poll(page, async () => {
      const playing = await page.evaluate(() => [...document.querySelectorAll('#rop6-audio audio')].filter((e) => !e.paused).map((e) => e.id));
      return ready.playing.every((id) => playing.includes(id)) ? { ok: true, value: playing } : { ok: false, detail: JSON.stringify(playing) };
    }, 20000, 'the paused elements play again');
    const f0 = (await oracle(page)).frame;
    const later = await framesPass(page, f0, 10);
    assert.notEqual(later.ds.rop6State, 'refused');
    assert.deepEqual(errs, [], 'no page errors across hide/show');
    ctx.record({ case: 'rop6-rb-lifecycle', ready, hide, show, resumed });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-lifecycle'] }, life: hide.life, block: ready.block };
  },
};

// ---------------------------------------------------------------------------
// (e) PH-10 / verify:RB mustFix 1 — the connection notice never sticks
// ---------------------------------------------------------------------------

const gameDs = (page) => page.evaluate(() => {
  const d = document.getElementById('game').dataset;
  return { notice: d.rop6Notice, net: d.rop6Net, forms: d.rop6Forms, now: Date.now() };
});

/** The boot's mission-location frontier records: asked ONCE at boot, and
 *  again only when the first title tap builds the play loop (rop6EnsurePlay ->
 *  the residency preload rop6PreloadFrontier), which this case does only after
 *  the clear (a lost one = that map's location draws '' like the device). */
const RB_IDLE_KEYS = ['blobs/slm.png/1_4.bin', 'blobs/slm.png/1_9.bin'];

const rbOfflineIdle = {
  id: 'rop6-rb-offline-idle',
  title: '[p6-RB] PH-10 (verify:RB mustFix 1): the link drops while the boot\'s two ONE-SHOT frontier-record requests are in flight — the connection notice goes up, and with NO online event and nothing asking for them again it clears 30.5 s (cap + base) after their failure (before the fix it stayed painted for the session); rop6Net keeps naming them (open2/idle2); the title still answers a real tap to the hub, where the play loop\'s residency preload asks for them again and they recover (open0)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'net'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 / RB_ROBUST_REF only (RED/GREEN A/B)
    const errs = collectErrors(page);
    await installLinkDrop(page, RB_IDLE_KEYS);
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    const up = await poll(page, async () => {
      const r = await gameDs(page);
      const dropped = await page.evaluate(() => window.__rbLink.dropped.slice());
      return r.notice === 'offline' && dropped.length === RB_IDLE_KEYS.length
        ? { ok: true, value: { ...r, dropped } } : { ok: false, detail: `notice=${r.notice || '-'} net=${r.net || '-'} dropped=${dropped.length}` };
    }, 120000, 'the connection notice goes up after the two dropped requests');
    assert.deepEqual(up.dropped.map((d) => d.key).sort(), [...RB_IDLE_KEYS].sort(), 'exactly the two frontier records were dropped');
    const failAt = Math.max(...up.dropped.map((d) => d.at));
    const ink = await stripInk(page);
    const clear = await poll(page, async () => {
      const r = await gameDs(page);
      return r.notice === '' ? { ok: true, value: r } : { ok: false, detail: `notice=${r.notice || '-'} net=${r.net || '-'} sinceFail=${r.now - failAt}ms` };
    }, 120000, 'the notice clears with NO online event once nothing asks for the failed keys');
    const waitedMs = clear.now - failAt;
    assert.ok(waitedMs > 30500, `it cleared only after the idle window (${waitedMs} ms after the failure; cap + base = 30500)`);
    assert.match(String(clear.net), /\/fail2\/blk0\/open2\/idle2$/, `the oracle still names both failed keys, idle (${clear.net})`);
    const asked = await page.evaluate((ks) => ks.map((k) => window.__rbLink.asked[k] || 0), RB_IDLE_KEYS);
    assert.deepEqual(asked, [1, 1], 'each key was asked exactly once (one-shot): nothing could have cleared it by a re-request');
    await titleToHub(page);
    // The first title tap built the play loop, whose residency preload asks
    // for both maps again on the working link: `ok` clears them (recovered).
    const hub = await poll(page, async () => {
      const r = await gameDs(page);
      return /\/fail2\/blk0\/open0$/.test(String(r.net)) ? { ok: true, value: r } : { ok: false, detail: `notice=${r.notice || '-'} net=${r.net || '-'}` };
    }, 60000, 'the keys asked again on a working link recover (open0, no new failure)');
    const asked2 = await page.evaluate((ks) => ks.map((k) => window.__rbLink.asked[k] || 0), RB_IDLE_KEYS);
    assert.ok(asked2.every((n) => n >= 2), `both keys were asked again after the clear (${asked2})`);
    assert.equal(hub.notice, '', 'no notice at the hub');
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-rb-offline-idle', up: { notice: up.notice, net: up.net }, ink, waitedMs, clear: clear.net, asked, hub: hub.net, asked2 });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-offline-idle'] }, waitedMs, net: clear.net };
  },
};

/** Play's entry prefetch of the inventory panel (form 14) and the in-game
 *  menu (form 17) — rop6FetchForm: a failure caches 'refused', and [p6-SFB]
 *  H-RB-3 asks it again (on the next use through the gate's backoff, and on
 *  the online event) instead of leaving it refused for the session. */
const RB_ONLINE_KEYS = ['blobs/gameui.png/1_13.bin', 'blobs/gameui.png/1_16.bin'];

const rbOfflineOnline = {
  id: 'rop6-rb-offline-online',
  title: '[p6-RB] PH-10 (verify:RB mustFix 1) + [p6-SFB] H-RB-3: the link drops and STAYS down for New Game\'s two form blobs — the connection notice goes up and the forms cache their failure; the next use re-asks them through the backoff (still failing while held); the link comes back (the online event), the notice clears within frames, and the forms come back ready; the dialogue then plays on by real touch with no notice',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'net'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 / RB_ROBUST_REF only (RED/GREEN A/B)
    await installSfbBaseline(page); // [p6-SFB] SFB_APP_REF only (RED/GREEN A/B for the H-RB-3 recovery)
    const errs = collectErrors(page);
    await installLinkDrop(page, []);
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* fresh origin */ } }).catch(() => {});
    await toHub(page, baseUrl);
    await openEpisode(page);
    const before = await gameDs(page);
    assert.equal(before.notice, '', 'no notice before the link drops');
    // [p6-SFB] H-RB-3: HELD down (every request fails until released), not
    // one-shot: the pre-fix host asked once and stayed refused; the fixed
    // host re-asks on the next use and recovers on the working link.
    await page.evaluate((ks) => { for (const k of ks) window.__rbLink.hold.add(k); }, RB_ONLINE_KEYS);
    await enterNewGame(page);
    const up = await poll(page, async () => {
      const r = await gameDs(page);
      const asked = await page.evaluate((ks) => ks.map((k) => window.__rbLink.asked[k] || 0), RB_ONLINE_KEYS);
      return r.notice === 'offline' && asked.every((n) => n >= 1)
        ? { ok: true, value: { ...r, asked } } : { ok: false, detail: `notice=${r.notice || '-'} net=${r.net || '-'} asked=${asked.join(',')}` };
    }, 60000, 'the connection notice goes up in play after the dropped form requests');
    assert.match(String(up.forms || ''), /(^|,)13:x/, 'form 13 (inventory panel) cached its fetch failure');
    assert.match(String(up.forms || ''), /(^|,)16:x/, 'form 16 (in-game menu) cached its fetch failure');
    // The next use asks again through the gate's backoff (paced retries, no
    // storm); while held they keep failing and stay refused.
    const retried = await poll(page, async () => {
      const asked = await page.evaluate((ks) => ks.map((k) => window.__rbLink.asked[k] || 0), RB_ONLINE_KEYS);
      return asked.every((n) => n >= 2) ? { ok: true, value: asked } : { ok: false, detail: `asked=${asked.join(',')}` };
    }, 15000, 'the next use re-asks the failed forms through the backoff');
    const held = await gameDs(page);
    assert.match(String(held.forms || ''), /(^|,)13:x/, 'form 13 still refused while the link holds it down');
    assert.match(String(held.forms || ''), /(^|,)16:x/, 'form 16 still refused while the link holds it down');
    // The link is back: a phone's browser fires `online` (headless Chrome's
    // link never dropped, so it never fires one — harness-only dispatch).
    const f0 = (await oracle(page)).frame;
    await page.evaluate((ks) => { for (const k of ks) window.__rbLink.hold.delete(k); window.dispatchEvent(new Event('online')); }, RB_ONLINE_KEYS);
    const back = await poll(page, async () => {
      const o = await oracle(page);
      return o.ds.rop6Notice === '' ? { ok: true, value: o } : { ok: false, detail: `notice=${o.ds.rop6Notice || '-'} net=${o.ds.rop6Net || '-'} frame=${o.frame} since=${f0}` };
    }, 30000, 'the notice clears after the online event');
    assert.match(String(back.ds.rop6Net), /\/open0$/, `every failed key forgotten (${back.ds.rop6Net})`);
    // [p6-SFB] H-RB-3: the forms come back — refetched on the working link.
    const recovered = await poll(page, async () => {
      const r = await gameDs(page);
      const f = String(r.forms || '');
      return /(^|,)13:r/.test(f) && /(^|,)16:r/.test(f) ? { ok: true, value: r } : { ok: false, detail: `forms=${f || '-'}` };
    }, 30000, 'forms 13 and 16 refetch ready after the link comes back');
    // The dialogue plays on by real touch, with no notice.
    // [p6-INT5] VD x RB: wall-budgeted like playsByTouch (device-true pre-text delay outlasts 40 taps).
    let o = back;
    const t0 = Date.now();
    for (let i = 0; i < 400 && Date.now() - t0 < 30000; i += 1) {
      o = await playerTap(page);
      if (/[가-힣]/.test(String(o.ds.rop6Text || ''))) break;
    }
    assert.match(String(o.ds.rop6Text || ''), /[가-힣]/, 'a Hangul dialogue line reached the screen by touch after the link came back');
    const later = await framesPass(page, o.frame, 10);
    assert.equal(later.ds.rop6Notice, '', 'the notice stays down while playing');
    const asked = await page.evaluate((ks) => ks.map((k) => window.__rbLink.asked[k] || 0), RB_ONLINE_KEYS);
    assert.ok(asked.every((n) => n >= 2), `each form key was asked again after its failure (${asked})`);
    assert.deepEqual(errs, [], 'no page errors');
    ctx.record({ case: 'rop6-rb-offline-online', up: { notice: up.notice, net: up.net }, retried, recovered: recovered.forms, back: { frame: back.frame, since: f0, net: back.ds.rop6Net }, text: String(o.ds.rop6Text || '').slice(0, 40), forms: later.ds.rop6Forms, asked });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-offline-online'] }, net: back.ds.rop6Net, forms: later.ds.rop6Forms };
  },
};

// ---------------------------------------------------------------------------
// (f) [p6-SFB] H-RB-5 — the DC transfer legs on RB's storage-denied profile
// ---------------------------------------------------------------------------

const rbTransferDenied = {
  id: 'rop6-rb-transfer-denied',
  title: '[p6-SFB] H-RB-5 [p6-INT4] INT4b(c): localStorage denied (RB\'s SecurityError profile — now a memory session that boots and plays) — the DC transfer write legs + the export collector answer rop6-transfer-no-host:storage BY NAME (never a raw TypeError), a real export lands the refusal in the transfer notes, and the guarded siblings stay quiet',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'storage'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await installBaseline(page); // RB_BASELINE=1 only (RED/GREEN A/B)
    await installSfbBaseline(page); // [p6-SFB] SFB_APP_REF only (RED/GREEN A/B for the H-RB-5 guards)
    const errs = collectErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() { throw new DOMException('The operation is insecure.', 'SecurityError'); },
      });
    });
    await toHub(page, baseUrl);
    const hub = await oracle(page);
    assert.equal(hub.ds.rop6Notice, 'storage-denied', `the notice is up (${hub.ds.rop6Notice})`);
    assert.match(String(hub.ds.rop6Storage), /^memory:storage-denied:w\d+\/f0$/, `a memory session, loud (${hub.ds.rop6Storage})`);
    const out = await page.evaluate(async () => {
      const t = document.getElementById('rop6-shell')._rop6Transfer;
      const st = t.stores();
      const res = {};
      try { st.files.write('sfb/probe.bin', new Uint8Array([1, 2, 3])); res.files = 'wrote'; }
      catch (e) { res.files = `${e.name}:${e.message}`; }
      try { st.undo.write(new Uint8Array([4])); res.undo = 'wrote'; }
      catch (e) { res.undo = `${e.name}:${e.message}`; }
      try { st.game.write('a', new Uint8Array([5])); res.game = 'wrote'; }
      catch (e) { res.game = `${e.name}:${e.message}`; }
      try { t.collectLive(); res.collect = 'collected'; }
      catch (e) { res.collect = e && e.refusal ? e.refusal : `${e.name}:${e.message}`; }
      res.hasUndo = st.undo.has();
      res.list = st.files.list();
      await t.transfer.requestExport('save');
      res.notes = t.transfer.notes;
      res.dialog = t.state().dialog ? t.state().dialog.kind : null;
      return res;
    });
    assert.equal(out.files, 'Error:rop6-transfer-no-host:storage', `the files write names its missing host (${out.files})`);
    assert.equal(out.undo, 'Error:rop6-transfer-no-host:storage', `the undo write names its missing host (${out.undo})`);
    assert.equal(out.game, 'Error:rop6-transfer-no-host:storage', `the game write names its missing host (${out.game})`);
    assert.equal(out.collect, 'rop6-transfer-no-host:storage', `the export collector refuses BY NAME (${out.collect})`);
    assert.ok(out.notes.includes('rop6-transfer-no-host:storage'), `a real export landed the refusal in the notes (${JSON.stringify(out.notes)})`);
    assert.equal(out.dialog, 'result', 'the export ended on the fail dialog, never a throw');
    assert.equal(out.hasUndo, false, 'the guarded undo read stays quiet');
    assert.deepEqual(out.list, [], 'the guarded files list stays quiet');
    assert.equal((await oracle(page)).ds.rop6Notice, 'storage-denied', 'the notice still shows');
    assert.deepEqual(errs, [], 'no page errors with storage denied');
    ctx.record({ case: 'rop6-rb-transfer-denied', notice: hub.ds.rop6Notice, storage: hub.ds.rop6Storage, out });
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-transfer-denied'] }, out };
  },
};

// Fail after the title has requested its BGM but before the session publishes
// its normal disposer. The failed boot must own its cleanup and stop repainting.
const rbAudioBootFailure = {
  id: 'rop6-rb-audio-boot-failure',
  title: '[p6-RB] refusing a late listener registration releases title audio and stops the loading indicator',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'rb', 'audio'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await page.addInitScript(() => {
      const add = HTMLCanvasElement.prototype.addEventListener;
      HTMLCanvasElement.prototype.addEventListener = function register(type, fn, options) {
        if (this.id === 'game' && type === 'pointerdown' && this.dataset.rop6State === 'title' && !options?.capture) {
          window.__rbAudioBeforeFailure = document.querySelectorAll('#rop6-audio audio').length;
          throw new Error('rb-injected-pointer-registration');
        }
        return add.call(this, type, fn, options);
      };
    });
    await page.goto(`${baseUrl}/?game=6`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.getElementById('game')?.dataset.rop6State === 'refused', null, { timeout: 60000 });
    const out = await page.evaluate(async () => {
      const canvas = document.getElementById('game');
      const before = canvas.toDataURL();
      for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      return { created: window.__rbAudioBeforeFailure, remaining: document.querySelectorAll('#rop6-audio, #rop6-audio audio').length,
        state: canvas.dataset.rop6State, stable: canvas.toDataURL() === before };
    });
    ctx.record({ case: 'rop6-rb-audio-boot-failure', ...out });
    assert.ok(out.created > 0, 'title audio existed before the injected failure');
    assert.equal(out.remaining, 0, 'failed boot releases all audio nodes');
    assert.equal(out.state, 'refused');
    assert.ok(out.stable, 'loading frame cannot overwrite the refusal');
    assert.deepEqual(errs, []);
    return { coverage: { maps: [], endings: [], features: ['rop6-rb-audio-boot-failure'] }, out };
  },
};

export const cases = [rbAudioBootFailure, rbLongSession, rbStorageDenied, rbStorageFull, rbFrameFault, rbCanvasNull, rbLifecycle, rbOfflineIdle, rbOfflineOnline, rbTransferDenied]; // [p6-SFB] + H-RB-5
