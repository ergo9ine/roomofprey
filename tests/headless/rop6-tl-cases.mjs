/** [p6-TL] RoP6 (회색도시 2) TL1 — the map-8 exit interrogation played by a
 *  phone player's REAL touches in production mode (?game=6, no ?inspect).
 *
 *  Run (lane-owned module):
 *    QA_HEADLESS_CASES=tests/headless/rop6-tl-cases.mjs node scripts/qa-headless.mjs --filter rop6-tl- --workers 1
 *
 *  Harness-only legs (labelled): (1) a fresh-store save written through the
 *  repo's own serializeRoP6Save so the hub's Continue twin can enter play
 *  (the PP mint precedent; the store is New-Game-equivalent), and (2) the
 *  caller-named scene ?block=8350&offset=8000 — the talent's entry block
 *  with the script offset its scene head sets (8482[1] op74
 *  SetScriptOffset(8000)); the six exit-scene QTEs in front of it are
 *  another track's gate (census: timing wins unproven by touch).
 *  EVERYTHING ELSE is a real touchscreen gesture: title, ScreenRate, hub
 *  Continue, every TRUE/LIE press on the Talent form's answer panels, every
 *  print-window line. No verdict is resolved by a hook: the finger reads
 *  the published question line and the published panel rects and taps.
 *  What the player taps is proven PAINTED by numeric canvas reads
 *  (getImageData): the TRUE/LIE cells before the first press, the talk-stop
 *  cue before the first swipe.
 *
 *  The answer key is a walkthrough derived from the script bytes (record
 *  TL1 §4: a static walk of the band-8 op145 triples, g30 penalties and the
 *  bit-3000/3001 exits), keyed by the question line a player reads.
 *  Timings are GUEST TICKS inside the loop; the cases wait on oracle state,
 *  never on fixed milliseconds, so they hold at one tick per frame or 30 Hz.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6GameSwitch, serializeRoP6Save } from '../../src/packs/rop6/core/save.js';
import { dismissReadyTutorial } from './lib/rop6-touch.mjs';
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
export const DESKTOP_CONTEXT_OPTIONS = { viewport: { width: 1280, height: 800 } };

// The walkthrough key (TL1 §4), by the question line the suspect speaks.
const KEY_PERFECT = [
  ['실제로도 그러나?', 'TRUE'], // 8360 T
  ['전에도 사람을 처리해 본 적이 있나?', 'TRUE'], // 8370 T
  ['원래 의심이 많은 성격인가?', 'TRUE'], // 8380 T
  ['나이프를 숨겨 온 이유는 뭐지?', 'LIE'], // 8390 L
  ['잔인하다고 생각하나?', 'LIE'], // 8400 L
  ['서울로 온 이유가 뭔지!', 'LIE'], // 8420 L
  ['궂은 일이나 하던 것도 이젠 끝이라고!', 'TRUE'], // 8430 T
  ['형제는 어떻게 되지?', 'LIE'], // 8440 L
  ['목숨이라도 바칠 각오가 있나?', 'LIE'], // 8450 L
];
const KEY_WRONG = [
  ['실제로도 그러나?', 'TRUE'],
  ['전에도 사람을 처리해 본 적이 있나?', 'TRUE'],
  ['원래 의심이 많은 성격인가?', 'TRUE'],
  ['나이프를 숨겨 온 이유는 뭐지?', 'TRUE'], // the slip: 8390 T -> 8391
  ['방금 이야기에 대해 제대로 설명해 봐.', 'TRUE'], // 8391 T -> 8394
  ['경남 조직의 어떤 일을 말하는 거지?', 'LIE'], // 8394 L -> 8398 -> CALL 8356 (bad end)
];

async function installAssets6Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets6/'),
    async (route) => {
      const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(A6, rel);
      if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
      let body;
      try { body = fs.readFileSync(full); } catch { return route.continue(); }
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
    },
  );
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    const sh = document.getElementById('rop6-shell');
    return { ds: d, shellDisplay: sh ? getComputedStyle(sh).display : null };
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

/** A design-space tap through the real gesture path; asserts the canvas is on top. */
async function tapDesign(page, dx, dy, input, settleMs) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * r.width) / 1280;
    const y = r.top + (ly * r.height) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout(settleMs || 300);
  return m;
}

/** A REAL touchscreen drag (CDP touch stream: start, moves, end) in design coords. */
async function touchDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return [
      { x: r.left + (ax * r.width) / 1280, y: r.top + (ay * r.height) / 768 },
      { x: r.left + (bx * r.width) / 1280, y: r.top + (by * r.height) / 768 },
    ];
  }, [x0, y0, x1, y1]);
  const cdp = await page.context().newCDPSession(page);
  const n = steps || 6;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
  for (let i = 1; i <= n; i += 1) {
    const x = pts[0].x + ((pts[1].x - pts[0].x) * i) / n;
    const y = pts[0].y + ((pts[1].y - pts[0].y) * i) / n;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(150);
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

/** NUMERIC pixel read of one design-space cell on the live canvas (trap 7: a
 *  paint label is not pixels). Classes, per backing pixel (app.js
 *  rop6TlPaint): the stand-in panel fill (rgba(40,46,60,0.9) over the colour
 *  back's dim); in the cell's 2-px edge band the live border (#ffd479,
 *  yellow-dominant — at a phone's ~0.31 backing scale the 1-px stroke is
 *  anti-aliased, so the class is the hue, not the exact colour); inside it
 *  the whitish label (#f2f4f8). [H-TL-VPF2] a fourth class counts the
 *  device-art pad family: dark tinted pixels (either pad pair) or the legacy
 *  fill tone, so the art-coverage leg has a numerator in both worlds.
 *  `artDev` is the discriminating numerator (V-VPF2 MUST-FIX 6): the art
 *  class MINUS the legacy-fill box — device pad tones only. On legacy cells
 *  artDev ≈ 0 while art ≈ fill; on art cells artDev ≈ art (fill ≤ 87 px of
 *  edge noise). The art leg enforces artDev, so legacy-toned or missing pads
 *  fail it. */
async function cellPixels(page, r) {
  return page.evaluate(([x, y, w, h]) => {
    const c = document.getElementById('game');
    const sx = c.width / 1280;
    const sy = c.height / 768;
    const X = Math.max(0, Math.floor(x * sx));
    const Y = Math.max(0, Math.floor(y * sy));
    const W = Math.min(c.width - X, Math.ceil(w * sx));
    const H = Math.min(c.height - Y, Math.ceil(h * sy));
    if (W <= 0 || H <= 0) return { W, H, n: 0, fill: 0, border: 0, text: 0, art: 0, artDev: 0 };
    const d = c.getContext('2d').getImageData(X, Y, W, H).data;
    let n = 0; let fill = 0; let border = 0; let text = 0; let art = 0; let artDev = 0;
    for (let py = 0; py < H; py += 1) {
      for (let px = 0; px < W; px += 1) {
        const i = (py * W + px) * 4;
        const R = d[i]; const G = d[i + 1]; const B = d[i + 2];
        const edge = px < 2 || py < 2 || px >= W - 2 || py >= H - 2;
        n += 1;
        const isFill = Math.abs(R - 40) <= 28 && Math.abs(G - 46) <= 28 && Math.abs(B - 60) <= 28 && B - R >= 8;
        if (isFill) fill += 1;
        else if (edge && R >= 110 && R - B >= 45 && G - B >= 25) border += 1;
        else if (!edge && R >= 150 && G >= 150 && B >= 150 && Math.abs(R - B) <= 30) text += 1;
        const sum = R + G + B; // [H-TL-VPF2] pad-art family: dark tinted (both pairs) or legacy fill
        const isArt = sum >= 24 && sum <= 170 && (Math.abs(R - B) >= 8 || Math.abs(G - B) >= 8);
        if (isArt) art += 1;
        if (isArt && !isFill) artDev += 1; // V-VPF2 MUST-FIX 6: device-only numerator
      }
    }
    return { W, H, n, fill, border, text, art, artDev };
  }, [r.x, r.y, r.w, r.h]);
}

/** NUMERIC: orange-dominant pixels (the stop cue #ffa040 — stroke + "STOP —
 *  swipe" — of app.js rop6TlPaint 'stop-armed') over the whole canvas. The
 *  yellow #ffd479 (R-G 43) and the dimmed scene under the form fail the
 *  class; the case compares against a baseline read at the first open pair. */
async function cuePixels(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let orange = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i]; const G = d[i + 1]; const B = d[i + 2];
      if (R >= 120 && R - G >= 50 && G - B >= 20 && R - B >= 80) orange += 1;
    }
    return orange;
  });
}

/** NUMERIC: near-neutral non-bright backing pixels over the whole canvas — the
 *  stop-art tone family (eff steady ≈ (26,31,31) + black, eff intro
 *  (95,121,117), arrow (108,110,111), all staged set-151 means). Excludes the
 *  legacy orange cue, the yellow border, bright text and the chromatic pad art
 *  (spreads 39-43). Compared cue-vs-cueBase: statics cancel, the delta is the
 *  painted eff+arrow. [H-TL-VPF2] V-VPF2 MUST-FIX 4. */
async function stopArtPixels(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i]; const G = d[i + 1]; const B = d[i + 2];
      if (Math.max(R, G, B) - Math.min(R, G, B) <= 35 && R <= 200 && G <= 200 && B <= 200) n += 1;
    }
    return n;
  });
}

// First map-26 stop armed k=10..49 and sampled from k=24 after the arrow's 9-tick intro.
// Keyed reads at k14 and k16 gave post-pixel deltas 8516 and 9916 against the first pair.
// Hold the fixed 10000 bar for the steady phase.
const ROP6_TL_STOPART_DELTA_BAR = 10000;
const ROP6_TL_FIRST_BELT_STOP_MIN_K = 24;

/** The answer pair the finger taps is PAINTED where it is hit — in one of two
 *  worlds, branched by the page's drew keys (phase-exact): the device-art
 *  world (VPF2 pads drew: pad-art coverage + the baked label, read twice
 *  ~500 ms apart because the label BLINKS with the rest loop) or the legacy
 *  fallback world (the unchanged stand-in asserts). [H-TL-VPF2] */
function assertPairPainted(pix, pixAgain, artKeys) {
  assert.ok(pix, 'the first open pair was sampled');
  const keys = String(artKeys || '');
  const artDrew = (keys.indexOf('_sgYesBut0') >= 0 && keys.indexOf('_sgNoBut0') >= 0)
    || (keys.indexOf('_sgYesBut1') >= 0 && keys.indexOf('_sgNoBut1') >= 0);
  for (const k of ['TRUE', 'LIE']) {
    const p = pix[k];
    const q = pixAgain && pixAgain[k];
    if (!artDrew) { // legacy fallback world: unchanged stand-in asserts
      assert.ok(p && p.n > 0 && p.fill * 5 >= p.n * 2, `${k} cell: the panel fill covers it (${JSON.stringify(p)})`);
      assert.ok(p.border * 2 >= Math.min(p.W, p.H), `${k} cell: the live border is painted (${JSON.stringify(p)})`);
      assert.ok(p.text >= Math.max(8, p.n / 500), `${k} cell: its label is painted (${JSON.stringify(p)})`);
      continue;
    }
    // device-art world (VPF2 padcuts: art/n 0.18-0.22 on EVERY cut, all pairs; label 94-319 backing px when lit; either read proves player-visible pads+label).
    // V-VPF2 MUST-FIX 6: coverage enforces artDev (device-only; in-page min artDev/n 0.192 vs the 0.15 bar; legacy cells read artDev/n ≈ 0).
    const cov = (r) => r && r.n > 0 && (r.artDev || 0) * 20 >= r.n * 3;
    assert.ok(cov(p) || cov(q), `${k} cell: the pad art covers it (${JSON.stringify(p)} vs ${JSON.stringify(q)})`);
    assert.ok(p.text >= 30 || (q && q.text >= 30), `${k} cell: its baked label shows within 1 s (${JSON.stringify(p)} vs ${JSON.stringify(q)})`);
  }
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

/** HARNESS-ONLY: a fresh-store save (New-Game-equivalent flags) through the
 *  repo's own writer, positioned at the talent entry (the forced ?block=
 *  wins over it anyway). Its only role: the hub's Continue twin enters play. */
function talentSave(block = 8350) {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0; // [GS+6] episode 0 (maps 1..26 ride it) — the hub shows Continue iff it is >= 0 (mainmenu.js hasSave)
  const pos = new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
  return JSON.stringify(serializeRoP6Save(gs, pos, 0));
}

/** Production entry: save in storage -> boot (?block=B&offset=O) ->
 *  title / ScreenRate / hub Continue by the caller's input. */
async function enterTalent(page, base, input, block = 8350, offset = 8000) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, talentSave(block));
  const s = await hubContinue(page, base, input, `&block=${block}&offset=${offset}`);
  assert.equal(s.ds.rop6Resume, `${block}:fresh`, 'the caller-named scene is the entry');
  return s;
}

/** Boot (with `query`) -> title / ScreenRate (first run only) / the hub's
 *  Continue twin, all by the caller's input; returns the oracle in play. */
async function hubContinue(page, base, input, query) {
  const b = await bootFresh(page, base, query);
  assert.equal(b.shellDisplay, 'none', 'production mode (the debug shell stays hidden)');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'];
    const td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 1149, 195, input, 900); // [p6-VPF] F1 the hub Continue twin ANCHORED
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'Continue enters play');
  return s;
}

/** OBSERVATION ONLY: the HUD Talk twin (_pnlTTalk) of form 1 with a live
 *  mission code, read through the repo's HUD module; the finger taps its
 *  Talk-only sliver (the Menu twin covers x < its right edge). */
async function talkTwinPoint() {
  const hud = await import('../../src/packs/rop6/ui/hud.js');
  const forms = await import('../../src/packs/rop6/ui/forms.js');
  const R = path.join(A6, 'blobs', 'gameui.png');
  const info = new Uint8Array(fs.readFileSync(path.join(R, '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(R, '1_0.bin')));
  const mount = hud.mountRoP6Hud(forms.parseRoP6Form(fb, { formIndex: 0 }), fb, info);
  const hits = hud.hitsRoP6Hud(hud.showRoP6Hud({ mount, gotCount: 0, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: 8, backFlag: -1, mot: -1 }));
  const talk = hits.find((h) => h.name === '_pnlTTalk');
  const menu = hits.find((h) => h.name === '_pnlTMenuBut');
  assert.ok(talk, 'the Talk twin ships in the HUD form');
  const x0 = menu ? Math.max(talk.x, menu.x + menu.w) : talk.x;
  return { x: Math.floor((x0 + talk.x + talk.w) / 2), y: talk.y + (talk.h >> 1), talk, menu };
}

/** PG6-31 Form-36 tutorial overlay pauses Talent clocks until dismissed by tap (the
 *  rop6-ing-cases shape): whenever the page publishes a tutorial (`rop6Tutorial`, e.g.
 *  `talent:15` over the state-6 talk), tap the design centre and wait until it clears. */
async function dismissTutorialIfShown(page, ds, input = 'touch', settleMs = 50) {
  return dismissReadyTutorial(
    ds,
    async () => (await oracle(page)).ds,
    () => tapDesign(page, 640, 384, input, settleMs),
    (fn, ms, msg) => poll(page, fn, ms, msg),
  );
}

/**
 * The finger over the live Talent form: when the answer pair is open it reads
 * the question line + the published panel rects and taps the key's panel;
 * print-window lines are advanced by a tap; everything else waits (the form
 * plays its own talk). `stop(obs)` ends the walk.
 */
async function playTalent(page, input, key, stop, maxMs, stops = []) {
  const obs = {
    presses: [], cards: [], labels: [], lines: [], texts: [], stages: [], taps: 0, textTaps: 0, unknown: [], blocks: [], swallowed: 0, maxTalk: 0, swipes: [],
    pix: null, cue: null, cueBase: null, // numeric canvas reads: the first open pair's cells (+ the orange baseline), the first armed stop window's cue
    pixAgain: null, artKeys: '', cueKeys: '', // [H-TL-VPF2] the second pair read ~500 ms later + the drew keys that branch the asserts
    cueArt: null, cueBaseArt: null, // [H-TL-VPF2] stop-art tone census at the armed window / first-pair baseline (MUST-FIX 4)
    cuePre: null, cuePreArt: null, cueTick: null, // [H-TL-VPF2] V-VPF2 FIX3R: pre-keys reads for the legacy leg (see the sandwich below), cueTick is the first belt stop tick read at keys time
  };
  let swipedLine = null;
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > maxMs) throw new Error(`talent walk timed out after ${maxMs} ms: ${JSON.stringify({ presses: obs.presses, cards: obs.cards, last: obs.lines.slice(-3), stages: obs.stages.slice(-3) })}`);
    const o = await oracle(page);
    const ds = o.ds;
    assert.equal(ds.rop6State, 'play', `the walk stays in play (${ds.rop6State}:${ds.rop6Play || ''})`);
    const tl = ds.rop6TalentLive ? JSON.parse(ds.rop6TalentLive) : null;
    if (tl) {
      if (tl.card && obs.cards[obs.cards.length - 1] !== tl.card.split(':')[0]) obs.cards.push(tl.card.split(':')[0]);
      if (tl.label && obs.labels[obs.labels.length - 1] !== tl.label) obs.labels.push(tl.label);
      if (obs.stages[obs.stages.length - 1] !== tl.stages) obs.stages.push(tl.stages);
      if (tl.talk) obs.maxTalk = Math.max(obs.maxTalk, tl.talk.len);
    }
    const line = ds.rop6TalentLine || '';
    if (line && obs.lines[obs.lines.length - 1] !== line) obs.lines.push(line);
    const block = ds.rop6Block || '';
    if (block && obs.blocks[obs.blocks.length - 1] !== block) obs.blocks.push(block);
    if (await dismissTutorialIfShown(page, ds, input)) continue; // PG6-31: the Form-36 overlay pauses the Talent clocks
    if (stop(obs, ds, tl)) return obs;
    // the talk-stop: a keyed statement with its stop window armed -> a real drag (> 99 px) on the form
    if (tl && tl.talk && tl.talk.stop === 'armed' && swipedLine !== line && stops.some((q) => line.indexOf(q) >= 0)) {
      const firstBeltStop = obs.cue === null && line.includes(STOPS_26[0]);
      if (firstBeltStop) {
        assert.ok(Number.isInteger(tl.talk.k), 'the first map-26 belt stop opened at a known tick');
        if (tl.talk.k < ROP6_TL_FIRST_BELT_STOP_MIN_K) {
          await page.waitForTimeout(20);
          continue;
        }
      }
      swipedLine = line;
      if (obs.cue === null) { // V-VPF2 FIX3R sandwich: pre-pixels -> keys -> post-pixels. Art leg reads POST (eff drew by keys-time and the window stays armed); legacy leg reads PRE (eff never drew by keys-time, so the per-frame XOR painted orange). Routing by sample order is load-bearing: the eff's first paint can land mid-sequence.
        obs.cuePre = await cuePixels(page); obs.cuePreArt = await stopArtPixels(page);
        const keyDs = (await oracle(page)).ds;
        obs.cueKeys = keyDs.rop6Vpf2TlKeys || '';
        if (firstBeltStop) {
          const atKeys = keyDs.rop6TalentLive ? JSON.parse(keyDs.rop6TalentLive) : null;
          const atTalk = atKeys && atKeys.talk ? atKeys.talk : null;
          obs.cueTick = atTalk ? atTalk.k : null;
          assert.equal(keyDs.rop6TalentLine || '', line, 'the measured first map-26 belt stop stayed on the same line');
          assert.equal(atTalk ? atTalk.stop : null, 'armed', 'the measured first map-26 belt stop stayed armed');
          assert.ok(Number.isInteger(atTalk && atTalk.k) && atTalk.k >= ROP6_TL_FIRST_BELT_STOP_MIN_K && atTalk.k <= 49, 'the measured first map-26 belt stop stayed in the steady window');
        }
        obs.cue = await cuePixels(page); obs.cueArt = await stopArtPixels(page);
      } // the swipe cue is on screen before the finger moves [H-TL-VPF2: which art drew]
      await touchDrag(page, 640, 240, 640, 430, 6);
      const a = await oracle(page);
      obs.swipes.push(`${line.slice(0, 16)}:${a.ds.rop6TalentTap || ''}`);
      continue;
    }
    const hits = parseHits(ds.rop6TalentHits);
    if (hits.length === 2 && tl && tl.sel && tl.sel.ph === 'open') {
      const row = key.find(([q]) => line.indexOf(q) >= 0);
      if (!row) {
        if (obs.unknown[obs.unknown.length - 1] !== line) obs.unknown.push(line);
        await page.waitForTimeout(250);
        continue;
      }
      if (!obs.pix) { // the cells the finger is about to tap, read off the canvas first
        obs.pix = {};
        for (const h of hits) obs.pix[h.name] = await cellPixels(page, h);
        obs.cueBase = await cuePixels(page); // the same form over the same scene, no cue up
        obs.cueBaseArt = await stopArtPixels(page); // [H-TL-VPF2] stop-art baseline for the MUST-FIX 4 delta
        obs.artKeys = (await oracle(page)).ds.rop6Vpf2TlKeys || ''; // [H-TL-VPF2] which device art drew
        await page.waitForTimeout(500); // [H-TL-VPF2] the baked label blinks; the second read catches it lit
        obs.pixAgain = {};
        for (const h of hits) obs.pixAgain[h.name] = await cellPixels(page, h);
      }
      const cell = hits.find((h) => h.name === row[1]);
      await tapDesign(page, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), input, 250);
      obs.taps += 1;
      const a = await oracle(page);
      const leg = a.ds.rop6TalentTap || '';
      obs.presses.push(`${row[1]}:${leg}`);
      assert.ok(leg.indexOf(':pressed') > 0, `the ${row[1]} panel press lands on SelectTrueLieBut (${leg})`);
      // wait until the pair closes (the outro) before looking for the next question
      await poll(page, async () => {
        let v = await oracle(page);
        if (await dismissTutorialIfShown(page, v.ds, input)) v = await oracle(page);
        return !v.ds.rop6TalentHits ? { ok: true, value: v } : { ok: false, detail: 'pair still open' };
      }, 60000, 'the pair closes after the press');
      continue;
    }
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.indexOf('text') >= 0) {
      const t = (ds.rop6Text || '').slice(0, 60);
      if (t && obs.texts[obs.texts.length - 1] !== t) obs.texts.push(t);
      await tapDesign(page, 640, 300, input, 200);
      obs.textTaps += 1;
      continue;
    }
    await page.waitForTimeout(200);
  }
}

const rop6TlMap8Perfect = {
  id: 'rop6-tl-map8-talent-perfect',
  title: 'TL1: the map-8 exit interrogation (StartTalent 8351, 김성식의 면접) is played to its SUCCESS card by nine real TRUE/LIE touches on the Talent form, then the story leaves the scene (8470)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1500000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch');
    // the exit chain's first scene: `map-first:8470` in production (the map-21 record is resident), `show-field:` without it
    const left = (ds) => /(^|>)[a-z-]+:8470(>|$)/.test(String(ds.rop6Cross || ''));
    const obs = await playTalent(page, 'touch', KEY_PERFECT, (o, ds) => left(ds), 1320000);
    assert.equal(obs.presses.length, 9, `nine answers (${obs.presses.join(' ')})`);
    assert.deepEqual(obs.unknown, [], 'every open question matched the walkthrough');
    assert.ok(obs.cards.includes('start'), `the title card showed (${obs.cards.join(',')})`);
    assert.ok(obs.cards.includes('success'), `the success card showed (${obs.cards.join(',')})`);
    assert.ok(obs.labels.includes('김성식의 면접을 통과하라.'), `the op142 label showed (${obs.labels.join(' | ')})`);
    assert.ok(obs.labels.includes('김성식의 면접을 잘 통과했다.'), `the 8463 success label showed (${obs.labels.join(' | ')})`);
    assert.ok(obs.lines.some((l) => l.indexOf('망설임이 없어 보이던데') >= 0), 'the Q1 statement was on the talk box');
    assert.ok(!obs.cards.includes('restart'), 'no retry on the walkthrough path');
    assertPairPainted(obs.pix, obs.pixAgain, obs.artKeys);
    const f = await oracle(page);
    assert.ok(String(f.ds.rop6Cross || '').indexOf('verdict:talent:8452') >= 0, `the ninth answer fired its leg (${f.ds.rop6Cross})`);
    assert.equal(f.ds.rop6TalentLive || '', '', 'the success card ended the form (SetDead)');
    assert.deepEqual(errs, [], 'no page errors on the interrogation');
    return {
      coverage: { maps: [8], endings: [], features: ['rop6-tl-map8-talent-perfect'] },
      presses: obs.presses.join(' '), cards: obs.cards.join(','), lines: obs.lines.length, textTaps: obs.textTaps, cross: String(f.ds.rop6Cross || '').split('>').slice(-6).join('>'), pix: JSON.stringify(obs.pix), artKeys: obs.artKeys || '',
    };
  },
};

const rop6TlMap8WrongRetry = {
  id: 'rop6-tl-map8-talent-wrong-retry',
  title: 'TL1: a wrong answer on the map-8 interrogation reaches the device bad end (8356, 엔딩 04 면접 탈락) and its op151 retry runs BY ITSELF (restart card, one stage spent) back to the first question, which answers again by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch');
    let q1Again = false;
    const obs = await playTalent(page, 'touch', KEY_WRONG, (o, ds, tl) => {
      if (o.cards.includes('restart') && tl && tl.sel && tl.sel.ph === 'open' && (ds.rop6TalentLine || '').indexOf('실제로도 그러나?') >= 0) { q1Again = true; return true; }
      return false;
    }, 780000);
    assert.equal(obs.presses.length, 6, `six answers before the bad end (${obs.presses.join(' ')})`);
    assert.ok(obs.texts.some((t) => t.indexOf('엔딩 04') >= 0), `the bad-end line was read on the print window (${obs.texts.slice(-6).join(' | ')})`);
    assert.ok(obs.cards.includes('restart'), `the restart card played (${obs.cards.join(',')})`);
    assert.ok(q1Again, 'the retry reopened the first question');
    assert.equal(obs.stages[obs.stages.length - 1], 4, `one stage spent (${obs.stages.join('>')})`);
    assertPairPainted(obs.pix, obs.pixAgain, obs.artKeys);
    const f = await oracle(page);
    assert.ok(String(f.ds.rop6Cross || '').indexOf('verdict:talent:8398') >= 0, `8394 LIE fired 8398 (-> CALL 8356) (${f.ds.rop6Cross})`);
    // the retry is live: the first question answers again by touch
    const h = parseHits(f.ds.rop6TalentHits);
    const t = h.find((c) => c.name === 'TRUE');
    await tapDesign(page, t.x + (t.w >> 1), t.y + (t.h >> 1), 'touch', 300);
    const g = await oracle(page);
    assert.ok((g.ds.rop6TalentTap || '').indexOf('true:pressed') === 0, `the retried question takes a press (${g.ds.rop6TalentTap})`);
    assert.deepEqual(errs, [], 'no page errors on the bad-end path');
    return {
      coverage: { maps: [8], endings: [], features: ['rop6-tl-map8-talent-wrong-retry'] },
      presses: obs.presses.join(' '), cards: obs.cards.join(','), stages: obs.stages.join('>'), texts: obs.texts.slice(-4).join(' | '), pix: JSON.stringify(obs.pix), artKeys: obs.artKeys || '',
    };
  },
};

const rop6TlDesktopFirstAnswer = {
  id: 'rop6-tl-talent-desktop-first-answer',
  title: 'TL1 desktop: the Talent form opens behind its title card (no talent-fresh-hold stop) and a mouse click on TRUE answers the first question (8360 -> 8361 plays its first line)',
  layer: 'browser-live',
  tags: ['desktop', 'rop6', 'game6', 'tl', 'talent'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'mouse');
    const obs = await playTalent(page, 'mouse', KEY_PERFECT.slice(0, 1), (o) => o.presses.length >= 1 && o.lines.some((l) => l.indexOf('당연히') >= 0), 480000);
    assert.equal(obs.presses[0].indexOf('TRUE:true:pressed'), 0, `the click pressed TRUE (${obs.presses[0]})`);
    assert.ok(obs.cards.includes('start'), 'the title card showed');
    assertPairPainted(obs.pix, obs.pixAgain, obs.artKeys);
    const f = await oracle(page);
    assert.ok(String(f.ds.rop6Cross || '').indexOf('verdict:talent:8361') >= 0, `the TRUE leg fired (${f.ds.rop6Cross})`);
    assert.notEqual(String(f.ds.rop6Play || '').indexOf('refused'), 0, `no named stop (${f.ds.rop6Play})`);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [8], endings: [], features: ['rop6-tl-talent-desktop-first-answer'] }, press: obs.presses[0], line: obs.lines[obs.lines.length - 1], pix: JSON.stringify(obs.pix), artKeys: obs.artKeys || '' };
  },
};

const rop6TlMap26TalkStart = {
  id: 'rop6-tl-map26-talk-talent',
  title: 'TL1: map 26 — the 26002 intro arms the HUD Talk button (op196) and a real tap on its twin starts the 26351 interrogation (menu-fire:2 -> 26008 -> StartTalent "상대의 의도에 휘말리지 마라"), whose title card opens the form',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch', 25004, 25000);
    // 25004's lines by touch -> ChangeMap(26) -> the ShowField fire 26000 -> 26002 (arms Talk, saves)
    const t0 = Date.now();
    let texts = 0;
    for (;;) {
      if (Date.now() - t0 > 360000) throw new Error('map 26 frontier never settled');
      const o = await oracle(page);
      const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
      if (waits.indexOf('text') >= 0) { await tapDesign(page, 640, 300, 'touch', 200); texts += 1; continue; }
      if (String(o.ds.rop6Cross || '').indexOf('map-first:26000') >= 0 && waits.length === 0 && String(o.ds.rop6Play || '').indexOf('done') === 0) break;
      await page.waitForTimeout(250);
    }
    await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
    const tp = await talkTwinPoint();
    await tapDesign(page, tp.x, tp.y, 'touch', 600);
    const a = await oracle(page);
    assert.ok(String(a.ds.rop6Fire || '').indexOf('tap:') === 0, `the frontier took the tap (${a.ds.rop6Fire})`);
    assert.ok(String(a.ds.rop6HudHits || '').indexOf('_pnlTTalk') >= 0, `the Talk twin was live (${a.ds.rop6HudHits})`);
    // 26008's lines (print window) by touch until StartTalent opens the form
    let after = 0;
    const s = await poll(page, async () => {
      const v = await oracle(page);
      const tl = v.ds.rop6TalentLive ? JSON.parse(v.ds.rop6TalentLive) : null;
      if (tl && tl.card && tl.card.indexOf('start') === 0) return { ok: true, value: { v, tl } };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) { await tapDesign(page, 640, 300, 'touch', 200); after += 1; }
      return { ok: false, detail: `cross=${v.ds.rop6Cross} waits=${v.ds.rop6Waits} talent=${v.ds.rop6TalentLive || '-'} taps=${after}` };
    }, 240000, 'the Talk tap starts the interrogation');
    assert.ok(String(s.v.ds.rop6Cross || '').indexOf('menu-fire:2:26008') >= 0, `IngameClose mode 2 fired the mission code (${s.v.ds.rop6Cross})`);
    assert.equal(s.tl.label, '상대의 의도에 휘말리지 마라', 'the 26351 op142 label is on the title card');
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [26], endings: [], features: ['rop6-tl-map26-talk-talent'] }, texts, after, talk: `${tp.x},${tp.y}`, cross: String(s.v.ds.rop6Cross || '').split('>').slice(-3).join('>') };
  },
};

// The 26-belt walkthrough (TL1 §4b): LIE on the seven questions, STOP (a swipe) on the two op147 statements.
const KEY_26 = [
  ['네가 여기 온 이유, 알고 있지?', 'LIE'], // 26360
  ['지방에서 올라왔다는 건 볼일이 있어서겠지?', 'LIE'], // 26370
  ['그쪽 감방은 따뜻하던가?', 'LIE'], // 26380
  ['그날, 뭐했어?', 'LIE'], // 26400
  ['함께 있었는지 설명할 수 있겠나?', 'LIE'], // 26420
  ['근처 사는 사람끼리 너무 그러지 말자고', 'LIE'], // 26430
  ['원하는 게 있다면 도와줄게', 'LIE'], // 26450
];
const STOPS_26 = ['이 사람을 알고 있냐고.', '경찰이 이미 아는 사실을 늘어놓고']; // op147 26390 -> 26397, 26440 -> 26341

/** IN-PAGE watch for the two map-26 belt stops over data-rop6-tick mutations. It records distinct armed ticks per block and the ticks missing either stop key. */
async function installBeltStopCueRecorder(page) {
  await page.evaluate(() => {
    const c = document.getElementById('game');
    const rec = { seen: { '26382': {}, '26432': {} }, gaps: { '26382': {}, '26432': {} }, observer: null };
    window.__beltStopCue = rec;
    rec.observer = new MutationObserver(() => {
      const block = c.dataset.rop6Block || '';
      if (block !== '26382' && block !== '26432') return;
      const live = c.dataset.rop6TalentLive ? JSON.parse(c.dataset.rop6TalentLive) : null;
      const talk = live && live.talk ? live.talk : null;
      if (!talk || talk.stop !== 'armed' || !Number.isInteger(talk.k)) return;
      const k = String(talk.k);
      rec.seen[block][k] = 1;
      const keys = String(c.dataset.rop6Vpf2TlKeys || '').split(',');
      if (!keys.includes('_sgTalkStopEff') || !keys.includes('_sgTalkStopEffArrow')) rec.gaps[block][k] = 1;
    });
    rec.observer.observe(c, { attributes: true, attributeFilter: ['data-rop6-tick'] });
  });
}

/** Collects the belt-stop cue watch counts and disconnects its observer. */
async function collectBeltStopCue(page) {
  return page.evaluate(() => {
    const rec = window.__beltStopCue;
    rec.observer.disconnect();
    const out = {};
    for (const block of ['26382', '26432']) {
      out[block] = { seen: Object.keys(rec.seen[block]).length, gaps: Object.keys(rec.gaps[block]).length };
    }
    return out;
  });
}

const rop6TlMap26BeltStop = {
  id: 'rop6-tl-map26-belt-stop',
  title: 'TL1: the map-26 interrogation (26351, the belt BB called unwinnable) is won by touch — seven LIE presses and two real SWIPES that stop the suspect mid-statement (op147 26390 -> 26397, 26440 -> 26341) — to its success card "상대 의도에 휘말리지 않았다."',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent', 'talk-stop'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1500000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch', 26351, 26000);
    await installBeltStopCueRecorder(page);
    const obs = await playTalent(page, 'touch', KEY_26, (o, ds) => o.labels.includes('상대 의도에 휘말리지 않았다.') && !ds.rop6TalentLive, 1320000, STOPS_26);
    const cueWatch = await collectBeltStopCue(page);
    assert.equal(obs.swipes.length, 2, `two swipes (${obs.swipes.join(' | ')})`);
    assert.ok(obs.swipes.every((s) => s.indexOf('swipe:stopped') >= 0), `both swipes stopped the talk (${obs.swipes.join(' | ')})`);
    assert.equal(obs.presses.length, 7, `seven answers (${obs.presses.join(' ')})`);
    assert.deepEqual(obs.unknown, [], 'every open question matched the walkthrough');
    assert.ok(!obs.cards.includes('restart'), `no retry (${obs.cards.join(',')})`);
    assertPairPainted(obs.pix, obs.pixAgain, obs.artKeys);
    if (String(obs.cueKeys || '').split(',').includes('_sgTalkStopEff')) { // [H-TL-VPF2] device-art stop cue: the keys say the effect drew, the pixels must agree (V-VPF2 MUST-FIX 2 exact match + MUST-FIX 4 pixel delta)
      assert.ok(String(obs.cueKeys).split(',').includes('_sgTalkStopEffArrow'), `the stop arrow drew with the effect (${obs.cueKeys})`);
      for (const block of ['26382', '26432']) {
        assert.ok(cueWatch[block].seen >= 1, `the block ${block} stop was observed armed (${cueWatch[block].seen} seen and ${cueWatch[block].gaps} gaps)`);
        assert.equal(cueWatch[block].gaps, 0, `the block ${block} stop armed keys had no gaps (${cueWatch[block].seen} seen and ${cueWatch[block].gaps} gaps)`);
      }
      assert.ok(Number.isInteger(obs.cueArt) && Number.isInteger(obs.cueBaseArt) && obs.cueArt - obs.cueBaseArt >= ROP6_TL_STOPART_DELTA_BAR, `the stop art painted on canvas (stop-tone px ${obs.cueArt} armed vs ${obs.cueBaseArt} baseline, bar ${ROP6_TL_STOPART_DELTA_BAR})`);
    } else {
      assert.ok(Number.isInteger(obs.cuePre) && Number.isInteger(obs.cueBase) && obs.cuePre - obs.cueBase >= 20, `the stop cue was painted before the swipe (orange pixels ${obs.cuePre} armed vs ${obs.cueBase} at the first open pair)`);
    }
    const f = await oracle(page);
    assert.ok(String(f.ds.rop6Cross || '').indexOf('verdict:talent:26397') >= 0 && String(f.ds.rop6Cross || '').indexOf('verdict:talent:26341') >= 0, `both stop scripts fired (${f.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors on the belt');
    return {
      coverage: { maps: [26], endings: [], features: ['rop6-tl-map26-belt-stop'] },
      swipes: obs.swipes.join(' | '), presses: obs.presses.join(' '), labels: obs.labels.join(' | '), cue: `${obs.cuePre}/${obs.cue} vs ${obs.cueBase}`, cueArt: `${obs.cuePreArt}/${obs.cueArt} vs ${obs.cueBaseArt}`, pix: JSON.stringify(obs.pix), artKeys: obs.artKeys || '', cueKeys: obs.cueKeys || '', cueTick: obs.cueTick, cueWatch: JSON.stringify(cueWatch),
    };
  },
};

// [p6-TL] fix round (verifier mustFix 1): the save the wrong path WRITES is
// positioned inside the interrogation (the 8356 bad end's op116 autosave
// records the fired leg 8398). A Continue there has no Talent form (the save
// carries none); 8398[1] is op146 SetTalk, whose device handler calls
// Talent::SetState(NULL,6) @0x1ad706. Before the fix the loop released every
// no-form park and the scene ended `done` with no retry (a silent dead end);
// now it stops BY NAME. The real resume is handoff H-TL7 (AO/save owner).
// [p6-INT3] TL x RS: RS (RS1-resume.md) is that resume for every save written
// since RS: a Continue never resumes the saved BLOCK — LoadDData restores
// Map+8 (@0x1f0398) and the state-5 ShowField fires that map's BAND
// (RunMapFirstScript @0x1c90d6).
// [p6-INT5] TLC F1: the op116 write is A-only on device (Save case 2 @0x1f0cb0, no D write), so it
// carries the STORED Map leg forward — never the live Map+8. This harness enters 8350 caller-named
// with no ChangeMap on a fresh store (talentSave has no Map leg), so without a seed the op116 would
// write map = null; the device-true flow always has an earlier op114 (no player reaches map 8's
// interrogation without one), so the case seeds the last op114's envelope (map {1,-1}, the SET_15
// episode 0 hub) before the wrong-path play — the same seed as the headless twin. Stored-vs-live
// discrimination is TLC's own suite. So (a) the production Continue of the save this play writes is
// the DEVICE one: map 1's band 2000 shows map 21 and its band 21000 plays to
// done — the interrogation is not resumed, so no talent op runs without its
// form; (b) TL's named stop keeps its pin where a Continue still resumes the
// saved block: the same envelope without its Map leg (what this play wrote
// before RS) takes the NAMED legacy lane. Headless twin: rop6-resume
// 'int3: TL x RS'.
const rop6TlContinueBadEnd = {
  id: 'rop6-tl-continue-bad-end-named-stop',
  title: 'TL x RS: op116 at 8398 saves A only. Continue keeps the last D position and map. A legacy 8398 save without a map stops by name.',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch');
    // [p6-INT5] the last op114's Map leg (device-true seed; TLC F1 carries the STORED leg forward through the
    // op116). The envelope carries it as a base64 STRING of the 8 D-tail bytes (serializeRoP6Save) — a plain
    // object here is invisible to readRoP6SaveMapTail (typeof string required), so the tail is encoded with
    // the repo's own rop6EncodeMapTail + btoa (bytesToB64-identical, standard padded base64).
    await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      const tail = m.rop6EncodeMapTail({ id: 1, sub: -1 });
      let bin = '';
      for (const b of tail) bin += String.fromCharCode(b);
      // [P6-C09] the Map leg is a D-record key: edit the v1 view and write it back as a v1 envelope ON PURPOSE
      // (it migrates at read time under the same episode file name).
      const env = m.rop6SaveSlotView(JSON.parse(localStorage.getItem('roomofprey6.save')));
      env.map = btoa(bin);
      localStorage.setItem('roomofprey6.save', JSON.stringify(env));
    });
    // op116 at 8398 is Save(2). It writes A but must leave the prior D position intact.
    const obs = await playTalent(page, 'touch', KEY_WRONG, (o, ds) => String(ds.rop6Save || '') === 'saved:8398', 780000);
    assert.equal(obs.presses.length, 6, `six answers before the bad end (${obs.presses.join(' ')})`);
    // OBSERVATION: the position and the D-tail Map leg the game wrote, read back through the repo's reader
    const wrote = await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      const { vm, map } = m.readRoP6Save(localStorage);
      return { map, pos: vm && vm.length ? JSON.parse(new TextDecoder().decode(vm)) : null };
    });
    const pos = wrote.pos;
    assert.deepEqual(pos, { block: 8350, frame: 0 }, 'op116 preserves the previous D position');
    assert.deepEqual(wrote.map, { id: 1, sub: -1 }, `the op116 write carries the STORED Map leg {1,-1} forward (TLC F1; the seeded op114 envelope) (${JSON.stringify(wrote.map)})`);
    // (a) the production Continue: reload with no ?block / ?offset, hub Continue by touch = RS's DEVICE continue
    const s = await hubContinue(page, baseUrl, 'touch', '');
    assert.equal(s.ds.rop6Resume, '8350:saved', 'the boot reads the preserved D position');
    assert.equal(s.ds.rop6ResumeMap, '1:-1', 'the boot reads the Map leg');
    assert.equal(s.ds.rop6ResumeLane, 'device:1:2000->2000:map-first-band', 'the DEVICE continue shows the saved map 1 and fires ITS band — never the saved block 8398');
    const dev = await drainResumed(page);
    assert.match(String(dev.end.ds.rop6Play || ''), /^done:\d+$/, `the band scene drains to done by the player's taps — no interrogation resumed, so no talent op ran without its form (${dev.end.ds.rop6Play}; texts ${dev.texts.join(' | ')})`);
    assert.equal(dev.end.ds.rop6Block, '21000', `map 1's band showed map 21 and its band 21000 ran (${dev.end.ds.rop6Cross})`);
    assert.ok(String(dev.end.ds.rop6Cross || '').indexOf('map-first-band:2000>map-first:21000') >= 0, `the device moments, in order (${dev.end.ds.rop6Cross})`);
    assert.equal(dev.end.ds.rop6TalentLive || '', '', 'no Talent form was invented');
    assert.equal(dev.texts.some((t) => t.indexOf('엔딩 04') >= 0), false, `the bad end did not replay (${dev.texts.join(' | ')})`);
    assert.equal(String(dev.end.ds.rop6Cross || '').indexOf('verdict:talent:8360'), -1, `no retry fired (${dev.end.ds.rop6Cross})`);
    // (b) HARNESS-ONLY: stage a separate legacy D record at 8398 to cover the no-form branch.
    const staged = await page.evaluate(async (raw) => {
      const m = await import('/src/packs/rop6/core/save.js');
      // [P6-C09] a v1-shaped (pre-RS) envelope written back ON PURPOSE: it migrates at read time
      const env = m.rop6SaveSlotView(JSON.parse(raw));
      delete env.map;
      localStorage.setItem('roomofprey6.save', JSON.stringify(env));
      const { vm, map } = m.readRoP6Save(localStorage);
      return { map, pos: vm && vm.length ? JSON.parse(new TextDecoder().decode(vm)) : null };
    }, talentSave(8398));
    assert.equal(staged.map, null, 'the staged envelope has no Map leg (a pre-RS save)');
    assert.equal(staged.pos && staged.pos.block, 8398, 'the staged legacy position');
    const l = await hubContinue(page, baseUrl, 'touch', '');
    assert.equal(l.ds.rop6Resume, '8398:saved', 'Continue resumes the saved position');
    assert.equal(l.ds.rop6ResumeLane, 'legacy:no-map-tail', 'the legacy lane is NAMED');
    const leg = await drainResumed(page);
    const end = leg.end;
    const texts = leg.texts;
    assert.equal(end.ds.rop6Play, 'refused:rop6-talent-no-form', `the resume stops BY NAME (${end.ds.rop6Play}; texts ${texts.join(' | ')})`);
    assert.equal(end.ds.rop6TalentLive || '', '', 'no Talent form was invented');
    assert.equal(texts.some((t) => t.indexOf('엔딩 04') >= 0), false, `the bad end did not replay (${texts.join(' | ')})`);
    assert.equal(String(end.ds.rop6Cross || '').indexOf('verdict:talent:8360'), -1, `no retry fired (${end.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [8, 21], endings: [], features: ['rop6-tl-continue-bad-end-named-stop'] },
      presses: obs.presses.join(' '), pos: JSON.stringify(pos), map: JSON.stringify(wrote.map), resume: s.ds.rop6Resume,
      device: `${s.ds.rop6ResumeLane} -> ${dev.end.ds.rop6Play}@${dev.end.ds.rop6Block}`, legacy: `${l.ds.rop6ResumeLane} -> ${end.ds.rop6Play}`,
    };
  },
};

/** [p6-INT3] The resumed scene, read on by a player's taps until it ends or stops (TL's poll, verbatim). */
async function drainResumed(page) {
  const texts = [];
  const end = await poll(page, async () => {
    const v = await oracle(page);
    const p = String(v.ds.rop6Play || '');
    if (p.indexOf('refused:') === 0 || p.indexOf('done:') === 0) return { ok: true, value: v };
    if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) { // a player reads on
      const t = (v.ds.rop6Text || '').slice(0, 60);
      if (t && texts[texts.length - 1] !== t) texts.push(t);
      await tapDesign(page, 640, 300, 'touch', 200);
    }
    return { ok: false, detail: `play=${p} block=${v.ds.rop6Block} waits=${v.ds.rop6Waits} talent=${v.ds.rop6TalentLive || '-'}` };
  }, 240000, 'the resumed scene stops or ends');
  return { end, texts };
}

// [p6-TL] fix round: the no-form stop must not block the story past a WON
// talk-stop belt. The 26440 stop fired 26341 as a call, so once the chain
// drains (success card, 26003, the choice -> 26004, op116, op77 ExitEvent)
// the port returns into 26440's tail with the form gone (H-TL5/H-TL8). That
// unwind is released BY NAME (rop6TalentGhost), never a stop: the scene
// plays on by touch to its end.
const rop6TlMap26BeltExit = {
  id: 'rop6-tl-map26-belt-exit',
  title: 'TL1 fix round: after the map-26 belt is won by touch the story plays on (26003, the choice -> 26004, its scene end) — the port\'s unwind into the dead session\'s 26440 tail is released BY NAME (rop6TalentGhost), never a rop6-talent-no-form stop',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tl', 'talent', 'talk-stop'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1800000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalent(page, baseUrl, 'touch', 26351, 26000);
    const obs = await playTalent(page, 'touch', KEY_26, (o, ds) => o.labels.includes('상대 의도에 휘말리지 않았다.') && !ds.rop6TalentLive, 1320000, STOPS_26);
    assert.equal(obs.swipes.length, 2, `two swipes (${obs.swipes.join(' | ')})`);
    // the story after the success card, by touch: print-window lines, the choice (row 0 — the walk's row), to the scene end
    const t0 = Date.now();
    let texts = 0;
    let choices = 0;
    let end = null;
    for (;;) {
      if (Date.now() - t0 > 420000) throw new Error('the post-belt scene never ended');
      const o = await oracle(page);
      const p = String(o.ds.rop6Play || '');
      assert.notEqual(p.indexOf('refused:'), 0, `no named stop after the won belt (${p}; cross ${String(o.ds.rop6Cross || '').split('>').slice(-4).join('>')})`);
      if (await dismissTutorialIfShown(page, o.ds)) continue;
      if (p.indexOf('done:') === 0 && String(o.ds.rop6Cross || '').indexOf('select-answer:26004') >= 0) { end = o; break; }
      const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
      if (waits.indexOf('text') >= 0) { await tapDesign(page, 640, 300, 'touch', 200); texts += 1; continue; }
      if (waits.indexOf('choice') >= 0) {
        const rows = String(o.ds.rop6ChoiceHits || '').split(';').map((s) => /^row(\d+):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(s)).filter(Boolean)
          .map((m) => ({ i: +m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] })).sort((a, b) => a.i - b.i);
        if (rows.length) { await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 'touch', 400); choices += 1; continue; }
      }
      await page.waitForTimeout(200);
    }
    assert.ok(choices >= 1, 'the choice was answered by touch');
    assert.match(String(end.ds.rop6TalentGhost || ''), /^\d+:op\d+@\d+$/, `the unwind ghost is published by name (${end.ds.rop6TalentGhost})`);
    assert.deepEqual(errs, [], 'no page errors after the belt');
    return {
      coverage: { maps: [26], endings: [], features: ['rop6-tl-map26-belt-exit'] },
      texts, choices, ghost: end.ds.rop6TalentGhost, play: end.ds.rop6Play, cross: String(end.ds.rop6Cross || '').split('>').slice(-4).join('>'),
    };
  },
};

export const cases = [rop6TlMap8Perfect, rop6TlMap8WrongRetry, rop6TlDesktopFirstAnswer, rop6TlMap26TalkStart, rop6TlMap26BeltStop, rop6TlContinueBadEnd, rop6TlMap26BeltExit];
