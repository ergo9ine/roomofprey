/** [p6-TXT] TXT1 production text cases (회색도시 2): what the player READS.
 *
 *  Run (isolated module, no shared registry edit):
 *    QA_HEADLESS_CASES=tests/headless/rop6-txt-cases.mjs node scripts/qa-headless.mjs --filter rop6-txt- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect) driven by REAL gestures
 *  (touchscreen on the phone profiles, mouse on the desktop one); the one
 *  harness-only leg is the 2013 save mint (an inspect context, exactly the
 *  PP lane's `mintSave2013`), after which every tap is a real touch.
 *  Evidence is NUMERIC: the page's per-surface text oracle (JSON in the
 *  canvas dataset: glyph count, design box, panel, drawn text, palette set)
 *  plus canvas getImageData ink counts and colours inside the device rects.
 *  No image is ever written or viewed. The narration paints for one frame
 *  (the loop releases the mono park host-side), so its pixels are read by a
 *  MutationObserver in that same frame (observation only, never driving).
 *  Helpers are copied from tests/headless/rop6-pp-cases.mjs (not exported).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop6SaveSlotView } from '../../src/packs/rop6/core/save.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

const MOBILE = {
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const DESKTOP = { viewport: { width: 1280, height: 800 } };

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(A6, rel);
    if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
    let body;
    try { body = fs.readFileSync(full); } catch { return route.continue(); }
    return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
  });
}

async function oracle(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    return { ds: c ? { ...c.dataset } : {}, cw: c ? c.width : 0, ch: c ? c.height : 0 };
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

async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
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
  if (assertTop) assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout(settleMs || 350);
  return m;
}

async function bootFresh(page, base, query) {
  await page.goto(`${base}/?game=6${query || ''}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const st = s.ds.rop6State;
    const settled = st === 'refused' || st === 'play' || (st === 'title' && painted) || st === 'screenrate' || st === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${st} paint=${s.ds.rop6Paint || '-'}` };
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
    if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

async function passScreenRate(page, input) {
  const byName = await screenRateCells(page);
  const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
  const td = byName.m_pnlTouch_DecisionBtn;
  await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
  await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
}

async function driveToHub(page, base, input) {
  await bootFresh(page, base, '');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') { await passScreenRate(page, input); s = await oracle(page); }
  return s;
}

/** The narration frame probe: when the page publishes `rop6TxtMono`, read
 *  that same frame's pixels inside the published glyph box (observation). */
async function installMonoProbe(page) {
  await page.addInitScript(() => {
    window.__txtMono = null;
    const arm = () => {
      const c = document.getElementById('game');
      if (!c) { requestAnimationFrame(arm); return; }
      new MutationObserver(() => {
        const v = c.dataset.rop6TxtMono;
        if (window.__txtMono || !v || v[0] !== '{') return;
        let j = null;
        try { j = JSON.parse(v); } catch { return; }
        if (!j || !j.box) return;
        const sx = c.width / 1280;
        const sy = c.height / 768;
        const x0 = Math.max(0, Math.floor(j.box.x * sx));
        const y0 = Math.max(0, Math.floor(j.box.y * sy));
        const w = Math.max(1, Math.min(c.width, Math.ceil((j.box.x + j.box.w) * sx)) - x0);
        const h = Math.max(1, Math.min(c.height, Math.ceil((j.box.y + j.box.h) * sy)) - y0);
        const d = c.getContext('2d').getImageData(x0, y0, w, h).data;
        let ink = 0;
        let minX = Infinity;
        let maxX = -1;
        for (let i = 0; i < d.length; i += 4) {
          if ((d[i] + d[i + 1] + d[i + 2]) / 3 > 110) {
            ink += 1;
            const px = ((i / 4) % w) + x0;
            minX = Math.min(minX, px);
            maxX = Math.max(maxX, px);
          }
        }
        window.__txtMono = { j, ink, minX, maxX, sx, sy, cw: c.width, ch: c.height };
      }).observe(c, { attributes: true, attributeFilter: ['data-rop6-txt-mono'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm);
    else arm();
  });
}

/** Ink inside a DESIGN rect of the current frame: count of pixels brighter
 *  than `thr`, their canvas-x extent, the 40 brightest pixels' mean RGB, and
 *  the count of near-white pixels (all channels > 215). */
async function inkIn(page, rect, thr = 70, gate = null) {
  return page.evaluate(([r, t, g8]) => {
    const c = document.getElementById('game');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const x0 = Math.max(0, Math.floor(r.x * sx));
    const y0 = Math.max(0, Math.floor(r.y * sy));
    const w = Math.max(1, Math.min(c.width, Math.ceil((r.x + r.w) * sx)) - x0);
    const h = Math.max(1, Math.min(c.height, Math.ceil((r.y + r.h) * sy)) - y0);
    const d = c.getContext('2d').getImageData(x0, y0, w, h).data;
    let ink = 0;
    let white = 0;
    let minX = Infinity;
    let maxX = -1;
    const bright = [];
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (lum <= t) continue;
      if (g8 && (Math.abs(d[i] - g8[0]) > g8[3] || Math.abs(d[i + 1] - g8[1]) > g8[3] || Math.abs(d[i + 2] - g8[2]) > g8[3])) continue;
      ink += 1;
      if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) white += 1;
      const px = ((i / 4) % w) + x0;
      minX = Math.min(minX, px);
      maxX = Math.max(maxX, px);
      bright.push([d[i], d[i + 1], d[i + 2], lum]);
    }
    bright.sort((a, b) => b[3] - a[3]);
    const top = bright.slice(0, 40);
    const mean = [0, 1, 2].map((k) => (top.length ? Math.round(top.reduce((a, p) => a + p[k], 0) / top.length) : 0));
    return { ink, white, minX, maxX, mean, sx, sy, x0, y0, w, h };
  }, [rect, thr, gate]);
}

const json = (v) => { try { return JSON.parse(v); } catch { return null; } };

/** New Game by the caller's input: narration probe + the first talk line. */
async function newGameFirstLine(ctx, input) {
  const { page, baseUrl } = ctx;
  await installAssets6Shim(page);
  await installMonoProbe(page);
  const errs = collectErrors(page);
  const h = await driveToHub(page, baseUrl, input);
  assert.equal(h.ds.rop6State, 'mainmenu', 'hub reached');
  await tapDesign(page, 247, 340, input, 700); // episode twin
  await tapDesign(page, 641, 361, input, 900); // anchored entry-new twin
  const s = await poll(page, async () => {
    const o = await oracle(page);
    const t = json(o.ds.rop6TxtTalk);
    return o.ds.rop6State === 'play' && t && t.g > 0 ? { ok: true, value: o } : { ok: false, detail: `state=${o.ds.rop6State} talk=${String(o.ds.rop6TxtTalk || '').slice(0, 40)}` };
  }, 60000, 'the first talk line paints');
  assert.equal(s.ds.rop6Block, '21000', 'New Game starts at block 21000');
  const talk = json(s.ds.rop6TxtTalk);
  return { page, errs, s, talk };
}

function assertFirstLine(talk, ink) {
  // The oracle: the drawn text is the shipped line WITHOUT the stray digit,
  // every glyph runs palette[7], slot 0, inside the form-2 _pnlText panel.
  assert.equal(talk.s, '막 자정이다. 밤은 아직도 길다.', `drawn text (${talk.s})`);
  assert.ok(!/^7/.test(talk.s), 'RC2-02: no stray colour digit');
  assert.deepEqual(talk.c, [7], 'one colour run: palette[7] (#bdbbac)');
  assert.equal(talk.slot, 0);
  assert.deepEqual(talk.panel, { x: 50, y: 601, w: 1120, h: 117 }, 'the anchored form-2 _pnlText panel');
  assert.ok(talk.box.x >= talk.panel.x && talk.box.x + talk.box.w <= talk.panel.x + talk.panel.w, 'glyphs inside the panel width');
  assert.ok(talk.box.y >= talk.panel.y && talk.box.y + talk.box.h <= talk.panel.y + talk.panel.h, 'glyphs inside the panel height');
  // Pixels: ink exists, starts at the first glyph (no 22-px digit cell in
  // front), and its brightest pixels are #bdbbac-tinted, never white.
  assert.ok(ink.ink > 30, `ink in the glyph box (${ink.ink})`);
  assert.ok(ink.minX <= Math.ceil((talk.box.x + 34) * ink.sx) && ink.minX >= Math.floor(talk.box.x * ink.sx) - 1, `ink starts inside the first glyph cell (${ink.minX})`);
  assert.equal(ink.white, 0, 'no white ink (a default-colour stray digit would be white)');
  assert.ok(ink.mean[0] > ink.mean[2], `palette-7 tint R > B in the brightest pixels (${ink.mean})`);
}

const rop6TxtNewGameDesktop = {
  id: 'rop6-txt-newgame-desktop',
  title: 'TXT1 desktop: New Game by mouse - the narration rasterizes centred; line 1 has no stray digit, runs palette 7, sits in the form-2 panel (pixels)',
  layer: 'browser-live',
  tags: ['desktop', 'mouse', 'rop6', 'game6', 'txt'],
  contextOptions: { ...DESKTOP },
  timeoutMs: 150000,
  run: async (ctx) => {
    const { page, errs, talk } = await newGameFirstLine(ctx, 'mouse');
    const ink = await inkIn(page, talk.box);
    assertFirstLine(talk, ink);
    const mono = await page.evaluate(() => window.__txtMono);
    assert.ok(mono, 'the opening narration painted (frame probe)');
    assert.equal(mono.j.s, '본 게임의 내용은 픽션입니다.\n동명의 실제 인물, 단체, 장소, 사건과 무관합니다.', `narration text (${mono.j.s})`);
    assert.deepEqual(mono.j.panel, { x: 0, y: 0, w: 1280, h: 768 }, 'the form-16 narration panel');
    assert.ok(mono.ink > 30, `narration ink (${mono.ink})`);
    const mid = ((mono.minX + mono.maxX) / 2) / mono.sx;
    assert.ok(Math.abs(mid - 640) <= 4, `narration centred on GetViewBoxHW 640 (${mid.toFixed(1)})`);
    assert.equal(mono.j.l, 2, 'both lines of the opening narration');
    assert.equal(mono.j.box.y, 384 - 45, 'y = GetViewBoxHH - (90 >> 1)');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-txt-newgame-desktop'] }, talk, ink, mono: { s: mono.j.s, ink: mono.ink, mid } };
  },
};

const rop6TxtNewGamePhone = {
  id: 'rop6-txt-newgame-phone',
  title: 'TXT1 phone: New Game by touch - line 1 drawn at slot 0 through the canvas scale with no stray digit and the palette-7 run (pixels)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'txt'],
  contextOptions: { ...MOBILE },
  timeoutMs: 150000,
  run: async (ctx) => {
    const { page, errs, talk } = await newGameFirstLine(ctx, 'touch');
    const ink = await inkIn(page, talk.box, 50);
    assertFirstLine(talk, ink);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [], endings: [], features: ['rop6-txt-newgame-phone'] }, talk, ink };
  },
};

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  const map = await page.evaluate(([a, b, c, d]) => {
    const cv = document.getElementById('game');
    const r = cv.getBoundingClientRect();
    const f = (lx, ly) => [r.left + (lx * Math.floor(r.width)) / 1280, r.top + (ly * Math.floor(r.height)) / 768]; // [p6-INT3] the CSS rect (DP PH-15), was cv.width/cv.height
    return [f(a, b), f(c, d)];
  }, [x0, y0, x1, y1]);
  const cdp = await page.context().newCDPSession(page);
  const pt = (p) => [{ x: p[0], y: p[1], id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(map[0]) });
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt([map[0][0] + (map[1][0] - map[0][0]) * t, map[0][1] + (map[1][1] - map[0][1]) * t]) });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(300);
}

/** HARNESS-ONLY (the PP lane's sanctioned mint, inspect context): plays the
 *  2013 scene and earns the real map-3 autosave that follows it, so the
 *  production Continue path exists. [p6-INT3] RS x TXT: RS's change to PP's
 *  mintSave2013, mirrored here — Continue now resumes the SAVED MAP's band like
 *  the device (RS1-resume.md), so a 2013@1 save (Map+8 = 1) would resume at hub
 *  2000 on map 1 (another walk); band 3000 is where this walk always went
 *  (2013 -> ChangeMap(3) -> 3000 -> 3010). */
async function mintSave2013(page, base) {
  await bootFresh(page, base, '&inspect=1&block=2013');
  await page.evaluate(() => { try { localStorage.clear(); } catch { /* noop */ } });
  await bootFresh(page, base, '&inspect=1&block=2013');
  await tapDesign(page, 640, 384, 'touch', 800, false);
  const s = await poll(page, async () => {
    const v = await oracle(page);
    return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 30000, 'mint settles');
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
    await page.waitForTimeout(800);
  }
  const entered = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try { sh._rop6Hub.tap(247, 340); sh._rop6Episode.tapEpisodeEntry('new'); sh._rop6Hub.playEntry(); return { ok: true }; } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, 'mint enters play through the shell');
  await page.waitForTimeout(800);
  for (let taps = 0; taps < 300; taps += 1) {
    const v = await oracle(page);
    if ((v.ds.rop6Save || '') === 'saved:3000') break; // [p6-INT3] RS: the map-3 autosave (was the first 'saved:')
    await tapDesign(page, 640, 384, 'touch', 120, false);
  }
  const store = await page.evaluate(() => ({ save: localStorage.getItem('roomofprey6.save') }));
  assert.ok(store.save && store.save.length > 100, 'mint earns a real autosave');
  assert.equal(rop6SaveSlotView(JSON.parse(store.save)).map, 'AwAAAP////8=', '[p6-RS] the minted save is ON MAP 3 (D-tail Map leg [Map+8 = 3, Map+0xc = -1])'); // [P6-C09] D-record key
  return store.save;
}

const NAMETAG_INKS = [[0x62, 0x7f, 0xa2], [0x94, 0xb8, 0xc0]]; // 0xff627fa2 / 0xff94b8c0
// [p6-KREPLAY] the choice answer ink gate: the row panels also carry the
// VPF choice art (a transient brownish band at open, e.g. row 1 x 240..433 at
// block 3010, gone < 2 s later), so the centering proof counts only
// answer-coloured pixels (0xffd5e1e3 +-40 per channel, the colour the case
// already pins below). Art of another colour cannot move the mid; answer text
// painted off-centre or in another colour still fails.
const ANSWER_INK_GATE = [0xd5, 0xe1, 0xe3, 40];
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

const rop6TxtWalkPhone = {
  id: 'rop6-txt-walk-phone',
  title: 'TXT1 phone walk (Continue from the 2013 mint, all touch): the name tag and every choice row (x 40..1240, centred 640) rasterize glyph ink inside their device rects',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'txt'],
  contextOptions: { ...MOBILE },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const save = await mintSave2013(page, baseUrl);
    const errs = collectErrors(page);
    await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch { /* noop */ } }, save);
    await bootFresh(page, baseUrl, '');
    await tapDesign(page, 640, 384, 'touch', 700);
    if ((await oracle(page)).ds.rop6State === 'screenrate') await passScreenRate(page, 'touch');
    await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1 hub Continue twin ANCHORED
    // [p6-INT3] RS: the device Continue may hold 'pending:<map>' while the saved map's record
    // lands (it fires when it lands) — wait on the oracle for play, never a fixed settle.
    const entered = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} lane=${v.ds.rop6ResumeLane || '-'}` };
    }, 30000, 'continue enters play');
    assert.equal(entered.ds.rop6State, 'play', 'continue enters play');
    const got = { nameTag: null, choice: null, popup: null };
    const t0 = Date.now();
    let taps = 0;
    let fadeWaits = 0;
    let end = 'budget';
    const trail = [];
    for (; taps < 420 && Date.now() - t0 < 6 * 60 * 1000 && !(got.nameTag && got.choice);) {
      const o = await oracle(page);
      assert.equal(o.ds.rop6State, 'play', 'the walk stays in play');
      const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
      if (trail[trail.length - 1] !== o.ds.rop6Block) trail.push(o.ds.rop6Block);
      const nt = json(o.ds.rop6TxtName);
      if (!got.nameTag && nt && nt.g > 0) {
        const ink = await inkIn(page, nt.panel, 50);
        got.nameTag = { block: o.ds.rop6Block, s: nt.s, box: nt.box, panel: nt.panel, ink };
      }
      const pop = o.ds.rop6Popup || '';
      if (pop && pop !== 'pending' && !String(pop).includes(':shown:') && fadeWaits < 40) {
        fadeWaits += 1; // let the CommonPop fade-in finish (+10/frame) before reading it
        await page.waitForTimeout(120);
        continue;
      }
      if (pop && pop !== 'pending') {
        fadeWaits = 0;
        const pt = json(o.ds.rop6TxtPopup);
        if (!got.popup && Array.isArray(pt) && pt.length && String(pop).includes(':shown:100')) {
          const inks = [];
          for (const t of pt) inks.push({ p: t.p, s: t.s, rect: t.rect, box: t.box, ink: await inkIn(page, t.rect, 70) });
          got.popup = { block: o.ds.rop6Block, state: pop, texts: inks };
        }
        let ph = parseHits(o.ds.rop6PopupHits);
        if (!ph.length) { await tapDesign(page, 640, 384, 'touch', 300); taps += 1; ph = parseHits((await oracle(page)).ds.rop6PopupHits); }
        for (const hb of ph.slice(0, 4)) {
          await tapDesign(page, hb.x + (hb.w >> 1), hb.y + (hb.h >> 1), 'touch', 350); taps += 1;
          if (!((await oracle(page)).ds.rop6Popup || '')) break;
        }
        continue;
      }
      if (waits.includes('choice')) {
        const rows = json(o.ds.rop6TxtChoice);
        if (!got.choice && Array.isArray(rows) && rows.length >= 2) {
          const out = [];
          for (const r of rows) out.push({ ...r, ink: await inkIn(page, r.panel, 70, ANSWER_INK_GATE) });
          got.choice = { block: o.ds.rop6Block, rows: out };
        }
        const hits = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
        const r = hits.find((x) => x.name === 'row1') || hits[0];
        assert.ok(r, `choice rows published (${o.ds.rop6ChoiceHits || ''})`);
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400); taps += 1;
        continue;
      }
      if (waits.includes('qte')) {
        const kind = ((o.ds.rop6Verdict || '').split(':')[1] || '').trim();
        if (kind === 'slide') await cdpDrag(page, 440, 384, 840, 384, 10);
        else if (kind === 'release') { for (let dg = 0; dg < 3; dg += 1) await (dg % 2 === 0 ? cdpDrag(page, 610, 384, 670, 384, 40) : cdpDrag(page, 670, 384, 610, 384, 40)); }
        else await tapDesign(page, 640, 384, 'touch', 350);
        taps += 1;
        continue;
      }
      if (waits.includes('talent') || waits.includes('minigame')) { end = `park:${waits.join('+')}@${o.ds.rop6Block}`; break; }
      await tapDesign(page, 640, 384, 'touch', 260); taps += 1;
    }
    // The name tag: ink inside the form-2 _pnlNameTag rect, bluish name ink.
    assert.ok(got.nameTag, `a speaker line painted its name tag within ${taps} taps`);
    assert.deepEqual(got.nameTag.panel, { x: 35, y: 528, w: 146, h: 45 });
    assert.ok(got.nameTag.ink.ink > 10, `name-tag ink (${got.nameTag.ink.ink})`);
    assert.ok(got.nameTag.box.x === 35 && got.nameTag.box.x + got.nameTag.box.w <= 35 + 146, 'left-aligned in the panel (align 0x11)');
    assert.ok(got.nameTag.ink.mean[2] > got.nameTag.ink.mean[0], `name ink is blue-grey (${got.nameTag.ink.mean})`);
    // The choice: each row's answer ink inside x 40..1240 of its row, centred on 640.
    assert.ok(got.choice, `a choice opened on the walk (end ${end}, taps ${taps}, blocks ${trail.slice(-24).join('>')})`);
    for (const r of got.choice.rows) {
      assert.ok(r.ink.ink > 30, `row ${r.i} ink (${r.ink.ink})`);
      assert.ok(r.ink.minX >= Math.floor(40 * r.ink.sx) && r.ink.maxX <= Math.ceil(1240 * r.ink.sx), `row ${r.i} ink inside x 40..1240 (${r.ink.minX}..${r.ink.maxX} @${r.ink.sx})`);
      const mid = ((r.ink.minX + r.ink.maxX) / 2) / r.ink.sx;
      assert.ok(Math.abs(mid - 640) <= 12, `row ${r.i} centred on 640 (${mid.toFixed(1)})`);
      assert.ok(r.box.x >= 40 && r.box.x + r.box.w <= 1240, 'planned glyph box inside the visible row');
      assert.ok(near(r.ink.mean, [0xd5, 0xe1, 0xe3], 40), `answer ink 0xffd5e1e3 (${r.ink.mean})`);
    }
    assert.deepEqual(errs, [], 'no page errors on the walk');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-txt-walk-phone'] },
      taps,
      end,
      trail: trail.slice(-40),
      nameTag: { block: got.nameTag.block, s: got.nameTag.s, ink: got.nameTag.ink.ink, mean: got.nameTag.ink.mean, matches: NAMETAG_INKS.map((c) => near(got.nameTag.ink.mean, c, 14)) },
      choice: { block: got.choice.block, rows: got.choice.rows.map((r) => ({ i: r.i, s: r.s, ink: r.ink.ink, minX: r.ink.minX, maxX: r.ink.maxX, sx: r.ink.sx, mean: r.ink.mean })) },
      popupSeen: got.popup ? got.popup.block : null,
    };
  },
};

/** The shipped op68 popups start at block 45005 (27 blocks carry op68; scan
 *  of the script corpus), far past the touch walk's 4000 wall. HARNESS-ONLY
 *  ENTRY (the PP lane's sanctioned inspect-context play entry, the same shell
 *  verbs as its 2013 mint): `?inspect=1&block=69011` + hub/episode/playEntry
 *  through the shell, the shell box hidden. From there every tap is a REAL
 *  touch and the popup paint lane is the production one (not inspect-gated). */
const rop6TxtPopupPhone = {
  id: 'rop6-txt-popup-phone',
  title: 'TXT1 phone: a shipped op68 popup (block 69011, advanced by touch) rasterizes its text at slot 1 inside the CommonPop panel (0xffaab8c8 ink)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'txt'],
  contextOptions: { ...MOBILE },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await bootFresh(page, baseUrl, '&inspect=1&block=69011');
    await page.evaluate(() => { try { localStorage.clear(); } catch { /* noop */ } });
    await bootFresh(page, baseUrl, '&inspect=1&block=69011');
    await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
    await tapDesign(page, 640, 384, 'touch', 800, false);
    const s1 = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'hub or screenrate');
    if (s1.ds.rop6State === 'screenrate') {
      const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
      for (const r of [sr.touch1, sr.touchDecision]) await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
      await page.waitForTimeout(800);
    }
    const entered = await page.evaluate(() => {
      const sh = document.getElementById('rop6-shell');
      try { sh._rop6Hub.tap(247, 340); sh._rop6Episode.tapEpisodeEntry('new'); sh._rop6Hub.playEntry(); return { ok: true }; } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
    });
    assert.equal(entered.ok, true, `harness entry (${entered.text || ''})`);
    const s0 = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'play at the entry block');
    assert.equal(s0.ds.rop6Block, '69011', 'play starts at block 69011');
    let got = null;
    let taps = 0;
    const trail = [];
    for (; taps < 260 && !got;) {
      const o = await oracle(page);
      if (trail[trail.length - 1] !== o.ds.rop6Block) trail.push(o.ds.rop6Block);
      const pop = o.ds.rop6Popup || '';
      const pt = json(o.ds.rop6TxtPopup);
      if (pop.includes(':shown:') && Array.isArray(pt) && pt.length) {
        const texts = [];
        for (const t of pt) texts.push({ ...t, ink: await inkIn(page, t.rect, 70) });
        got = { block: o.ds.rop6Block, state: pop, texts, ops: o.ds.rop6PopupOps };
        break;
      }
      if (pop) { await page.waitForTimeout(120); continue; }
      const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
      if (waits.includes('choice')) {
        const hits = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
        const r = hits[0];
        assert.ok(r, 'choice rows published');
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400); taps += 1;
        continue;
      }
      if (waits.includes('qte') || waits.includes('talent') || waits.includes('minigame')) break;
      await tapDesign(page, 640, 384, 'touch', 220); taps += 1;
    }
    assert.ok(got, `the op68 popup showed (taps ${taps}, blocks ${trail.join('>')})`);
    assert.match(String(got.ops), /^\d+:[1-9]\d*$/, `rop6PopupOps counts its text ops now (${got.ops})`);
    for (const t of got.texts) {
      assert.ok(t.g > 0 && t.ink.ink > 10, `popup ${t.p} ink (${t.ink.ink})`);
      assert.ok(t.box.x >= t.rect.x && t.box.x + t.box.w <= t.rect.x + t.rect.w, `${t.p} glyphs inside the panel width`);
      assert.ok(t.box.y >= t.rect.y && t.box.y + t.box.h <= t.rect.y + t.rect.h, `${t.p} glyphs inside the panel height`);
    }
    const body = got.texts.find((t) => t.p === '_pnlText');
    assert.ok(body, 'the body text op painted');
    assert.ok(near(body.ink.mean, [0xaa, 0xb8, 0xc8], 40), `body ink 0xffaab8c8 (${body.ink.mean})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [], endings: [], features: ['rop6-txt-popup-phone'] },
      taps, trail, popup: { block: got.block, state: got.state, ops: got.ops, texts: got.texts.map((t) => ({ p: t.p, s: t.s, rect: t.rect, box: t.box, ink: t.ink.ink, mean: t.ink.mean })) },
    };
  },
};

export const cases = [
  rop6TxtNewGameDesktop,
  rop6TxtNewGamePhone,
  rop6TxtWalkPhone,
  rop6TxtPopupPhone,
];
