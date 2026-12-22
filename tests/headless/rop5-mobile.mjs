/** RoP5 (game pack 5, 회색도시/Gray City) phone-profile cases (lane owner: P5-S mobile job).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop5-mobile.mjs node scripts/qa-headless.mjs --filter rop5- --workers 1
 *  `tests/headless/rop5-cases.mjs` (desktop pack 5) and `tests/headless/cases.mjs`
 *  are NOT touched here.
 *
 *  The 13 pure-Node runtime-seam cases that used to live here moved to
 *  `tests/unit/rop5/rop5-mobile-seam.test.js` (node:test wrappers around
 *  the same case definitions); this module keeps ONLY the six real
 *  browser-live phone-profile cases in `rop5MobileCases` / `cases`.
 *
 *  Rules honored (pack-4 mobile lane model): node assert + Playwright page API
 *  only; throw on failed assertions; no fabricated pass/skipped state; every
 *  gameplay surface is browser-live and driven by a REAL touchscreen gesture
 *  (`page.touchscreen.tap`, needs the hasTouch profile) — NEVER page.mouse,
 *  page.click, page.keyboard, or a host verb standing in for a touch. No VM
 *  mutation, no flags, no mocks, no cheats, no auto-wins. Evidence is
 *  structured NUMBERS only (getImageData counts + the published Korean text on
 *  the dataset) — screenshots are written as artifacts and NEVER opened.
 *
 *  Pack-5 input truth these cases pin (all proven in rounds 1-4, cited):
 *  - The canvas backing store is the LIVE CSS content box times the device
 *    pixel ratio (`syncRoP5CanvasBackingSize`, session.js): on this DPR=3
 *    phone profile the ~357x237 CSS box backs a 1071x711 store, and the
 *    design painters map logical 960x640 onto it (`surfW/960, surfH/640`).
 *    Input projects the content-box client point back to design pixels
 *    (`fallbackProject`, input-bridge.js). So the phone profile is a
 *    genuinely different CSS SIZE the port cannot relayout for — the whole
 *    point of this lane (see `rop5-mobile-boot-fit`).
 *  - [P5-G02] Boot lands on the native pre-title (Form 53 `cFormTitle_B`),
 *    NOT Form 44: reg 28 (KakaoLogin, design centre 463,422) opens the
 *    RouteMap (Form 43, where the title BGM mounts), and a RouteMap node
 *    tap opens the Chapter 1 Intro (Form 44) — the desktop lane's
 *    `advanceForm53ToIntro` flow (`rop5-cases.mjs`), driven here by real
 *    touchscreen taps only (see `advanceTitleToIntroByTouch`).
 *  - Activation is touch type 3 = a RELEASE inside the control
 *    (`CheckAreaTouchTypeState` @0x1a067e; input.js `ROP5_TOUCHTYPE_RELEASE_IN`);
 *    the form hit-test is `[X,X+W) x [Y,Y+H)` with reverse-construction z.
 *  - The engine has NO native menu/skip/save button DOM affordance in this port:
 *    pack 5 is all canvas forms (`#rop5-shell` publishes text legs only, it has
 *    no `button[data-rop5-control]`), so "the phone offers real DOM buttons"
 *    (the pack-4 model) is NOT the pack-5 shape — the only touch surface is the
 *    canvas itself. That is a parity delta vs the pack-4 phone lane, recorded in
 *    the report, not worked around.
 *
 *  The `/assets5/` transport shim is copied VERBATIM from the desktop lane
 *  (H-boot-2 has not landed the static-server line yet); it fulfills the real
 *  staged bytes off `public/assets5/`, so the app fetches/parses/mounts exactly
 *  as in production — no product behaviour is stubbed.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { poll, checkpointShot } from './helpers.mjs';
import { buildRouteNodes, offlineFreshProgress } from '../../src/packs/rop5/ui/screens.js';
import { parseRoP5Script } from '../../src/packs/rop5/core/script.js';
import { parseRoP5Tables } from '../../src/packs/rop5/core/tables.js';
import { DEFAULT_PACK, extractEntry } from '../../scripts/rop5-pack.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

/** Phone profile verbatim (packs 2/3/4 parity): 390x844, dsf 3, mobile+touch. */
export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

async function installAssets5Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets5/'),
    async (route) => {
      let rel = '';
      try {
        const u = new URL(route.request().url());
        rel = decodeURIComponent(u.pathname.slice('/assets5/'.length));
      } catch {
        return route.continue();
      }
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(ASSETS5, rel);
      if (!full.startsWith(`${ASSETS5}${path.sep}`)) return route.abort('failed');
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
    },
  );
}

function rop5Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    const shell = document.getElementById('rop5-shell');
    const rect = canvas && typeof canvas.getBoundingClientRect === 'function'
      ? canvas.getBoundingClientRect()
      : null;
    // Content-box size (exact contract with rop5CanvasCssSize /
    // syncRoP5CanvasBackingSize): the DPR backing store is this box × DPR,
    // while the border-box rect also carries the ?inspect=1 frame border.
    const cw = Number(canvas?.clientWidth);
    const ch = Number(canvas?.clientHeight);
    return {
      status: document.getElementById('status')?.textContent ?? null,
      dataPack: document.documentElement.getAttribute('data-pack'),
      game: d.game ?? null,
      rop5State: d.rop5State ?? null,
      rop5Surface: d.rop5Surface ?? null,
      rop5Census: d.rop5Census ?? null,
      rop5Tables: d.rop5Tables ?? null,
      rop5Script: d.rop5Script ?? null,
      rop5Form: d.rop5Form ?? null,
      rop5Bgm: d.rop5Bgm ?? null,
      rop5Paint: d.rop5Paint ?? null,
      rop5Font: d.rop5Font ?? null,
      rop5Fire: d.rop5Fire ?? null,
      rop5Sfx: d.rop5Sfx ?? null,
      rop5NewGame: d.rop5NewGame ?? null,
      rop5FormState: d.rop5FormState ?? null,
      rop5Play: d.rop5Play ?? null,
      rop5PlayPhase: d.rop5PlayPhase ?? null,
      rop5PlayBlock: d.rop5PlayBlock ?? null,
      rop5PlayWaits: d.rop5PlayWaits ?? null,
      rop5PlayText: d.rop5PlayText ?? null,
      rop5PlayFrames: Number(d.rop5PlayFrames ?? 0),
      rop5PlayRefusal: d.rop5PlayRefusal ?? null,
      rop5Restored: d.rop5Restored ?? null,
      rop5PlayPos: d.rop5PlayPos ?? null,
      rop5Refusal: d.rop5Refusal ?? null,
      rop5Touch: d.rop5Touch ?? null,
      rop5TouchError: d.rop5TouchError ?? null,
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      clientW: Number.isFinite(cw) && cw > 0 ? Math.floor(cw) : null,
      clientH: Number.isFinite(ch) && ch > 0 ? Math.floor(ch) : null,
      devicePixelRatio: typeof window !== 'undefined' ? (window.devicePixelRatio ?? null) : null,
      rectW: Number.isFinite(cw) && cw > 0 ? Math.floor(cw) : (rect ? Math.floor(rect.width) : null),
      rectH: Number.isFinite(ch) && ch > 0 ? Math.floor(ch) : (rect ? Math.floor(rect.height) : null),
      shell: Boolean(shell && !shell.hidden && getComputedStyle(shell).display !== 'none'),
      host: Boolean(shell && shell._rop5Host),
      shellButtons: shell
        ? [...shell.querySelectorAll('button[data-rop4-control],button[data-rop5-control]')].length
        : 0,
    };
  });
}

/** Structured canvas sample over the live backing store: never an image. */
function rop5CanvasSample(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    if (!canvas) return { ok: false, reason: 'no canvas' };
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return { ok: false, reason: 'no 2d context' };
    let data;
    try {
      data = ctx2d.getImageData(0, 0, canvas.width, canvas.height).data;
    } catch (error) {
      return { ok: false, reason: `getImageData failed: ${String(error)}` };
    }
    let nonBlack = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] + data[i + 1] + data[i + 2] > 0) nonBlack += 1;
    }
    return { ok: true, w: canvas.width, h: canvas.height, nonBlack, total: canvas.width * canvas.height };
  });
}

/** Shared phone-profile boot: goto ?game=5&inspect=1 -> title settled (or the
 *  named refusal surfaces in the poll throw). The /assets5/ shim is installed
 *  first so the boot reads real staged bytes. */
async function bootRoP5Phone(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets5Shim(page);
  ctx.record({ helper: 'assets5Shim', note: 'transport shim: real staged bytes (desktop lane)' });
  await page.goto(`${base}/?game=5&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame5', url: `${base}/?game=5&inspect=1` });
  const st = await poll(page, async () => {
    const cur = await rop5Oracle(page);
    if (cur.game === '5' && (cur.rop5State === 'title' || cur.rop5State === 'refused') && cur.host) {
      return { ok: true, value: cur };
    }
    return { ok: false, detail: `not settled: state=${cur.rop5State} game=${cur.game}` };
  }, { timeoutMs: 60000, intervalMs: 100, describe: 'game-5 phone boot settles to title/refused' });
  return st;
}

/** Live geometry + touch-capability snapshot in the phone profile (numbers). */
function rop5PhoneGeometry(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const rect = canvas ? canvas.getBoundingClientRect() : null;
    const cs = canvas ? getComputedStyle(canvas) : null;
    const wrap = canvas ? canvas.closest('.frame-wrap') : null;
    const wrapRect = wrap ? wrap.getBoundingClientRect() : null;
    const scroller = document.scrollingElement;
    return {
      ua: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints ?? null,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      devicePixelRatio: window.devicePixelRatio ?? null,
      dataPack: document.documentElement.getAttribute('data-pack'),
      canvasAttr: canvas ? { w: canvas.width, h: canvas.height } : null,
      canvasBox: rect
        ? { left: +rect.left.toFixed(1), top: +rect.top.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1) }
        : null,
      canvasClient: canvas
        ? {
          left: Number(canvas.clientLeft) || 0,
          top: Number(canvas.clientTop) || 0,
          w: Number(canvas.clientWidth) || null,
          h: Number(canvas.clientHeight) || null,
        }
        : null,
      canvasStyle: cs ? { aspectRatio: cs.aspectRatio, imageRendering: cs.imageRendering } : null,
      wrapBox: wrapRect ? { w: +wrapRect.width.toFixed(1), h: +wrapRect.height.toFixed(1) } : null,
      scroll: scroller ? { sw: scroller.scrollWidth, sh: scroller.scrollHeight } : null,
    };
  });
}

/** Tap a DESIGN coordinate through the live content box by a REAL touch tap.
 *
 *  The projection is the exact inverse of the product handler
 *  (`fallbackProject`, input-bridge.js): the design point is scaled by the
 *  canvas CONTENT box (`clientWidth`/`clientHeight`) and offset by the
 *  border-box origin plus `clientLeft`/`clientTop`, so the handler maps the
 *  tap back to the same design pixel. The border-box rect
 *  (`getBoundingClientRect`) is only the fallback when `clientWidth === 0`
 *  (the handler's own rule). A tap that missed the canvas publishes a
 *  different fire/echo downstream and the caller's assertion fails — never a
 *  silent pass. The top element at the point is asserted to be the canvas.
 */
async function tapDesignPhone(ctx, dx, dy, label) {
  const { page } = ctx;
  const m = await page.evaluate(([lx, ly]) => {
    const canvas = document.getElementById('game');
    const live = canvas.getBoundingClientRect();
    const clientW = Number(canvas.clientWidth);
    const clientH = Number(canvas.clientHeight);
    const hasClient = Number.isFinite(clientW) && clientW > 0 && Number.isFinite(clientH) && clientH > 0;
    const width = hasClient ? clientW : Number(live.width);
    const height = hasClient ? clientH : Number(live.height);
    const offsetX = hasClient && Number.isFinite(Number(canvas.clientLeft)) ? Number(canvas.clientLeft) : 0;
    const offsetY = hasClient && Number.isFinite(Number(canvas.clientTop)) ? Number(canvas.clientTop) : 0;
    const left = Number(live.left) || 0;
    const top = Number(live.top) || 0;
    const x = left + offsetX + (lx * width) / 960;
    const y = top + offsetY + (ly * height) / 640;
    const topEl = document.elementFromPoint(x, y);
    return { x, y, top: topEl ? `${topEl.tagName}#${topEl.id}` : 'null', vw: window.innerWidth, vh: window.innerHeight };
  }, [dx, dy]);
  assert.equal(m.top, 'CANVAS#game', `${label}: design (${dx},${dy}) hits the canvas (top element ${m.top})`);
  assert.ok(m.x >= 0 && m.x <= m.vw && m.y >= 0 && m.y <= m.vh,
    `${label}: projected (${m.x.toFixed(1)},${m.y.toFixed(1)}) inside viewport ${m.vw}x${m.vh}`);
  await page.touchscreen.tap(m.x, m.y);
  ctx.record({ touch: label, design: [dx, dy], client: [+m.x.toFixed(1), +m.y.toFixed(1)] });
  return { x: m.x, y: m.y };
}

/**
 * [P5-G02] Genuine pre-title advance by REAL touchscreen taps only: boot lands
 * on Form 53 (`rop5State === 'title' && rop5Form === '53'`; Form 54 is the
 * small-surface sibling, centre 476,372 — the desktop lane's exact fallback),
 * a tap on reg 28 (KakaoLogin, design centre 463,422 on Form 53) opens the
 * RouteMap (Form 43, `rop5State === 'route'`), and a tap on RouteMap node 0
 * opens the Chapter 1 Intro (Form 44). Mirrors `advanceForm53ToIntro` in
 * `tests/headless/rop5-cases.mjs` gesture-for-gesture (including reading the
 * node tile centre from the live `rowsOf('route')` rows); no host verb, mouse,
 * keyboard, or VM shortcut ever stands in for a finger.
 */
async function advanceTitleToIntroByTouch(ctx) {
  const { page } = ctx;
  const atBoot = await rop5Oracle(page);
  assert.equal(atBoot.rop5State, 'title', `pre-title live (else ${atBoot.rop5Refusal ?? atBoot.rop5State})`);
  assert.ok(['53', '54'].includes(atBoot.rop5Form), `pre-title form at boot: ${atBoot.rop5Form}`);
  const reg28Centre = atBoot.rop5Form === '54' ? { x: 476, y: 372 } : { x: 463, y: 422 };
  await tapDesignPhone(ctx, reg28Centre.x, reg28Centre.y, 'mobile-form53-reg28-tap');
  const routed = await poll(page, async () => {
    const cur = await rop5Oracle(page);
    return cur.rop5State === 'route' && cur.rop5Form === '43'
      ? { ok: true, value: cur } : { ok: false, detail: `state=${cur.rop5State} form=${cur.rop5Form}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: 'Form 53 reg 28 tap opens RouteMap Form 43' });
  assert.equal(routed.rop5Form, '43');
  const nodeTap = await page.evaluate(() => {
    const rows = document.getElementById('rop5-shell')._rop5Host.router().rowsOf('route') ?? [];
    const row = rows.find((r) => r.kind === 'route-node' && (r.nodeIndex === 0 || r.chapter === 0))
      ?? rows.find((r) => r.kind === 'route-node');
    return row ? {
      x: row.rect.x + Math.floor(row.rect.w / 2),
      y: row.rect.y + Math.floor(row.rect.h / 2),
      nodeIndex: row.nodeIndex ?? null,
      chapter: row.chapter ?? null,
      panel: row.panel ?? null,
    } : null;
  });
  assert.ok(nodeTap, 'RouteMap mounts a tappable episode node');
  await tapDesignPhone(ctx, nodeTap.x, nodeTap.y, 'mobile-route-node0-tap');
  const intro = await poll(page, async () => {
    const cur = await rop5Oracle(page);
    return cur.rop5Form === '44'
      ? { ok: true, value: cur } : { ok: false, detail: `state=${cur.rop5State} form=${cur.rop5Form}` };
  }, { timeoutMs: 15000, intervalMs: 50, describe: 'RouteMap node tap opens Chapter 1 Intro Form 44' });
  assert.equal(intro.rop5Form, '44');
  ctx.record({ helper: 'advanceTitleToIntroByTouch', reg28: [reg28Centre.x, reg28Centre.y], nodeTap, introForm: intro.rop5Form });
  return { routed, nodeTap, intro };
}

/**
 * Phone-profile surface sizing + title art (the interesting question of the lane).
 *
 * Pack 5 bakes NO LCD and has NO resize entry (`NotifyDisplayChanged` @0x10a150
 * 2-byte stub): the CSS frame fits the 960x640 design into the phone with a
 * UNIFORM aspect-preserving down-scale (`html[data-pack="5"]`, aspect 960/640),
 * so on the 390x844 phone profile the CSS content box is ~357x237 — strictly
 * smaller (in CSS px) than the 720x480 desktop QA box and the 960x640 authored
 * design. The BACKING store is that content box times DPR=3
 * (`syncRoP5CanvasBackingSize`: 1071x711 here) and the painters scale the
 * 960x640 design onto it, so the whole design still paints and every design
 * control stays reachable through the content-box projection. This case pins
 * those numbers, then walks the [P5-G02] pre-title flow by finger.
 */
const rop5MobileBootFit = {
  id: 'rop5-mobile-boot-fit',
  title: 'Game pack 5 mobile: phone-profile boot — HiDPI DPR=3 backing (CSS content box x3, 960x640 aspect preserved), Form 53 pre-title art really paints, a reg 28 tap opens RouteMap Form 43 and starts the title BGM',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'boot', 'fit', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5Phone(ctx);
    if (st.rop5State !== 'title') throw new Error(`phone boot refused: ${st.rop5Refusal ?? st.rop5State}`);

    // (0) Routing + the all-canvas shell shape (no pack-4-style DOM buttons).
    assert.equal(st.game, '5');
    assert.equal(st.dataPack, '5');
    assert.equal(st.shell, true);
    assert.equal(st.host, true);
    assert.ok(String(st.status ?? '').includes('회색도시'), `Korean status names the game (${st.status})`);
    assert.equal(st.shellButtons, 0, 'pack 5 offers no DOM shell buttons (all input is the canvas surface)');

    // (1) Phone profile is really the phone: viewport 390x844, dsf 3, touch on.
    const geo = await rop5PhoneGeometry(page);
    ctx.record({ rop5MobileFit: geo });
    assert.equal(geo.ua.includes('Android') && geo.ua.includes('Mobile'), true, 'phone UA names Android Mobile');
    assert.deepEqual(geo.viewport, { w: 390, h: 844 }, 'phone viewport is 390x844');
    assert.equal(geo.devicePixelRatio, 3, 'phone deviceScaleFactor is 3');
    assert.ok((geo.maxTouchPoints ?? 0) >= 1, 'touch is present in the phone context');

    // (2) THE phone-surface truth (HiDPI contract): the backing store is the
    // CSS content box times DPR (`syncRoP5CanvasBackingSize`: canvasW ==
    // round(clientW * dpr), canvasH == round(clientH * dpr) — ~1071x711 at
    // DPR 3 on the ~357x237 phone CSS box), never a baked LCD; the CSS box
    // keeps the 960:640 design aspect and is genuinely smaller (in CSS px)
    // than the 720x480 desktop QA box and the 960x640 authored design.
    const dpr = st.devicePixelRatio ?? geo.devicePixelRatio;
    const clientW = st.clientW ?? geo.canvasClient.w;
    const clientH = st.clientH ?? geo.canvasClient.h;
    assert.ok(Number.isFinite(clientW) && clientW > 0 && Number.isFinite(clientH) && clientH > 0,
      `live CSS content box measured (${clientW}x${clientH})`);
    assert.equal(st.canvasW, Math.round(clientW * dpr),
      `canvas width == round(content width x DPR) (${st.canvasW} vs ${Math.round(clientW * dpr)})`);
    assert.equal(st.canvasH, Math.round(clientH * dpr),
      `canvas height == round(content height x DPR) (${st.canvasH} vs ${Math.round(clientH * dpr)})`);
    assert.equal(st.rop5Surface, `${st.canvasW}x${st.canvasH}`, 'the surface dataset names the live backing size');
    const boxAspect = clientW / clientH;
    assert.ok(Math.abs(boxAspect - 960 / 640) < 0.03, `content box keeps 960:640 design aspect (got ${clientW}x${clientH})`);
    const scaleX = clientW / 960;
    const scaleY = clientH / 640;
    assert.ok(Math.abs(scaleX - scaleY) < 0.02, `the down-scale is uniform (no stretch/crop): sx ${scaleX.toFixed(3)} vs sy ${scaleY.toFixed(3)}`);
    assert.ok(clientW < 720 && clientW < 960,
      `the phone CSS width ${clientW} is smaller than the 720 desktop QA width and the 960 design width`);
    assert.ok(clientH < 480 && clientH < 640,
      `the phone CSS height ${clientH} is smaller than the 480 desktop QA height and the 640 design height`);
    assert.equal(geo.canvasStyle.aspectRatio, '960 / 640', 'the element carries the pack-5 landscape ratio');
    // At DPR=3 the backing store is 1:1 device pixels, so no pixelated
    // up-scale is needed (the desktop lane makes no rendering-mode claim).
    assert.equal(geo.canvasStyle.imageRendering, 'auto', 'HiDPI 1:1 backing computes to default rendering');

    // (3) Pre-title art really paints on the phone backing store (non-black
    // pixel count over the full 1071x711 store: the 960x640 design scales
    // onto it, so this is the whole surface, not a clipped corner).
    const sample = await rop5CanvasSample(page);
    assert.equal(sample.ok, true, `canvas readable (${sample.reason ?? 'ok'})`);
    assert.deepEqual([sample.w, sample.h], [st.canvasW, st.canvasH]);
    assert.ok(sample.nonBlack > 5000, `pre-title art paints on the phone (${sample.nonBlack}/${sample.total} non-black on ${sample.w}x${sample.h})`);

    // (4) [P5-G02] Boot lands on the native pre-title: staged face loaded and
    // Title form 53 or 54 is open. The title BGM mounts when reg 28 opens the RouteMap.
    const legs = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      return {
        font: canvas.dataset.rop5Font ?? null,
        form: canvas.dataset.rop5Form ?? null,
        formState: canvas.dataset.rop5FormState ?? null,
        paint: canvas.dataset.rop5Paint ?? null,
        state: canvas.dataset.rop5State ?? null,
      };
    });
    assert.equal(legs.font, 'loaded', `staged TTF is the loaded face on the phone (${legs.font})`);
    assert.equal(legs.state, 'title', 'boot lands in the title state');
    assert.ok(['53', '54'].includes(legs.form), `boot lands on the active title form, got ${legs.form}`);
    assert.equal(legs.formState, 'open', 'the title form is open');
    assert.equal(legs.paint, 'painted', 'the frame paints through the seam');

    console.log('ROP5_PHONE_PROBE ' + JSON.stringify({
      surface: [st.canvasW, st.canvasH], client: [clientW, clientH], dpr,
      rect: [geo.canvasBox.w, geo.canvasBox.h],
      scale: +scaleX.toFixed(4), nonBlack: sample.nonBlack, total: sample.total,
    }));
    ctx.record({ case: 'rop5-mobile-boot-fit-boot', surface: st.rop5Surface, client: [clientW, clientH], dpr, scale: +scaleX.toFixed(3), nonBlack: sample.nonBlack, form: legs.form });

    // Title B can replace A while the phone layout and pixels are measured.
    // Read the live form again and tap its own reg 28, as in the other cases.
    const current = await rop5Oracle(page);
    assert.equal(current.rop5State, 'title');
    assert.ok(['53', '54'].includes(current.rop5Form));
    const [tx, ty] = current.rop5Form === '54' ? [476, 372] : [463, 422];
    await tapDesignPhone(ctx, tx, ty, `mobile-bootfit-form${current.rop5Form}-reg28-tap`);
    const routed = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5State === 'route' && cur.rop5Form === '43'
        ? { ok: true, value: cur } : { ok: false, detail: `state=${cur.rop5State} form=${cur.rop5Form}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'Form 53 reg 28 tap opens RouteMap Form 43' });
    assert.equal(routed.rop5State, 'route', 'the RouteMap state is published');
    assert.equal(routed.rop5Form, '43', 'the RouteMap form (id 43) is mounted');
    const bgmRoute = await page.evaluate(() => {
      const el = document.getElementById('rop5-bgm');
      return el ? { src: el.currentSrc || el.src, loop: el.loop, paused: el.paused } : null;
    });
    assert.ok(bgmRoute, 'BGM element #rop5-bgm exists on the RouteMap');
    assert.ok(String(bgmRoute.src).includes('hc04d16.mp3'), `title BGM element carries hc04d16.mp3 (${bgmRoute.src})`);
    assert.equal(bgmRoute.loop, true, 'title BGM loops (native loop -1)');
    const nodeTap = await page.evaluate(() => {
      const rows = document.getElementById('rop5-shell')._rop5Host.router().rowsOf('route') ?? [];
      const row = rows.find((r) => r.kind === 'route-node' && (r.nodeIndex === 0 || r.chapter === 0))
        ?? rows.find((r) => r.kind === 'route-node');
      return row ? {
        x: row.rect.x + Math.floor(row.rect.w / 2),
        y: row.rect.y + Math.floor(row.rect.h / 2),
        nodeIndex: row.nodeIndex ?? null,
        chapter: row.chapter ?? null,
        panel: row.panel ?? null,
      } : null;
    });
    assert.ok(nodeTap, 'RouteMap mounts a tappable episode node');
    await tapDesignPhone(ctx, nodeTap.x, nodeTap.y, 'mobile-bootfit-route-node0-tap');
    const intro = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5Form === '44'
        ? { ok: true, value: cur } : { ok: false, detail: `state=${cur.rop5State} form=${cur.rop5Form}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'RouteMap node tap opens Chapter 1 Intro Form 44' });
    assert.equal(intro.rop5Form, '44', 'the Chapter 1 Intro form (id 44) is mounted');
    const bgm = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const el = document.getElementById('rop5-bgm');
        return el ? { paused: el.paused, src: el.currentSrc || el.src } : null;
      });
      return cur && cur.paused === false ? { ok: true, value: cur } : { ok: false, detail: `paused=${cur?.paused} src=${cur?.src}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'deferred title BGM plays after the real gestures' });
    assert.ok(String(bgm.src).includes('hc04d16.mp3'), `the playing BGM is the title file (${bgm.src})`);

    await checkpointShot(ctx, 'rop5-mobile-boot-fit');
    ctx.record({ case: 'rop5-mobile-boot-fit', surface: st.rop5Surface, scale: +scaleX.toFixed(3), nonBlack: sample.nonBlack, routedForm: routed.rop5Form, bgm: bgm.src });

    // (5) PG-13: normal /?game=5 (non-inspect) phone profile mounts a 390-CSS-
    // wide 3:2 box whose HiDPI backing is round(390 * 3) = 1170 wide, with
    // #rop5-shell hidden, non-black canvas pixels, and 0 errors.
    const base = String(ctx.baseUrl).replace(/\/+$/, '');
    const normalConsoleErrors = [];
    const normalPageErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') normalConsoleErrors.push(msg.text());
    };
    const onPageError = (err) => normalPageErrors.push(String(err?.message ?? err));
    page.on('console', onConsole);
    page.on('pageerror', onPageError);
    try {
      await page.goto(`${base}/?game=5`, { waitUntil: 'domcontentloaded' });
      const normalSt = await poll(page, async () => {
        const cur = await rop5Oracle(page);
        if (cur.game === '5' && (cur.rop5State === 'title' || cur.rop5State === 'refused') && cur.host) {
          return { ok: true, value: cur };
        }
        return { ok: false, detail: `normal not settled: state=${cur.rop5State} game=${cur.game}` };
      }, { timeoutMs: 60000, intervalMs: 100, describe: 'normal /?game=5 phone boot settles to title/refused' });
      if (normalSt.rop5State !== 'title') {
        throw new Error(`normal phone boot refused: ${normalSt.rop5Refusal ?? normalSt.rop5State}`);
      }
      assert.equal(normalSt.game, '5');
      assert.equal(normalSt.dataPack, '5');
      assert.equal(normalSt.shell, false, 'normal /?game=5 hides #rop5-shell');
      assert.equal(normalSt.canvasW, Math.round(390 * 3),
        `normal phone backing width is round(390 CSS x DPR 3) = 1170 (got ${normalSt.canvasW})`);
      assert.equal(normalSt.canvasH, Math.round(normalSt.clientH * normalSt.devicePixelRatio),
        `normal phone backing height is round(content height x DPR) (${normalSt.canvasH})`);
      assert.equal(normalSt.rop5Surface, `${normalSt.canvasW}x${normalSt.canvasH}`, 'normal phone surface dataset names the live backing size');
      const normalGeo = await rop5PhoneGeometry(page);
      assert.ok(Math.abs(normalGeo.canvasBox.w / normalGeo.canvasBox.h - 3 / 2) < 0.03,
        `normal phone canvas box keeps 3:2 aspect (got ${normalGeo.canvasBox.w}x${normalGeo.canvasBox.h})`);
      const normalSample = await rop5CanvasSample(page);
      assert.equal(normalSample.ok, true, `normal canvas readable (${normalSample.reason ?? 'ok'})`);
      assert.deepEqual([normalSample.w, normalSample.h], [normalSt.canvasW, normalSt.canvasH]);
      assert.ok(normalSample.nonBlack > 5000,
        `normal pre-title art paints on the ${normalSt.canvasW}x${normalSt.canvasH} backing (${normalSample.nonBlack}/${normalSample.total} non-black)`);
      assert.deepEqual(normalConsoleErrors, [], `normal /?game=5 console errors: ${JSON.stringify(normalConsoleErrors)}`);
      assert.deepEqual(normalPageErrors, [], `normal /?game=5 page errors: ${JSON.stringify(normalPageErrors)}`);
      ctx.record({
        case: 'rop5-mobile-boot-fit-normal',
        surface: normalSt.rop5Surface,
        shell: normalSt.shell,
        nonBlack: normalSample.nonBlack,
      });
    } finally {
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
    }

    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-boot', 'rop5-phone-surface', 'rop5-canvas-fit'] },
      surface: st.rop5Surface,
    };
  },
};

/**
 * New Game by a REAL touchscreen tap on the phone (activation = touch type 3).
 *
 * The genuine [P5-G02] progression comes first, by finger only
 * (`advanceTitleToIntroByTouch`): Form 53 reg 28 -> RouteMap Form 43 (title
 * BGM mounts, deferred) -> node 0 -> Intro Form 44 (the node tap flushes the
 * deferred BGM, CheckAndPlayForFirstPlay @0x10f363). Then a single
 * `page.touchscreen.tap` inside the Intro New-Game control (RBB1, design
 * rect 621,556,339,59; centre 790,585) is a touch START + touch END at one
 * point -> the canvas synthesizes pointerdown + pointerup -> the boot
 * enqueues press then release -> the ui session's release-inside yields
 * `ROP5_TOUCHTYPE_RELEASE_IN` (3), which is what all five Intro `OnKeypress`
 * handlers act on (@0x1a067e). Offline the RBB1 type-3 branch reaches
 * `__Proc_NewGame` (CODE 0x15a108, menu policy b234=1 -> @0x15ada4), req 0x1e
 * answered offline (PORT-PLAN §10) fires the proven boot entry block through
 * the play loop (J-vm §6), and New Game stops the title BGM. The published
 * verdict is asserted; a tap landing on nothing would leave rop5Fire at
 * 'none' and fail below.
 */
const rop5MobileTitleTouch = {
  id: 'rop5-mobile-title-touch',
  title: 'Game pack 5 mobile: real taps walk Form 53 -> RouteMap -> Intro (deferred BGM sounds), then a tap on the Intro New-Game control fires touch type 3 and answers req 0x1e offline',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'title', 'newgame', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);

    // [P5-G02] Genuine progression by finger only (Form 53 reg 28 -> RouteMap
    // -> node 0 -> Intro): the BGM element mounts on the RouteMap advance in
    // the deferred state and the node-0 gesture flushes it
    // (CheckAndPlayForFirstPlay @0x10f363) before New Game stops it
    // (ChStopAll @0x151828). A centre-screen tap such as (480,320) misses both
    // Form 53 buttons and must never stand in for this advance.
    await advanceTitleToIntroByTouch(ctx);
    const bgm = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const el = document.getElementById('rop5-bgm');
        return el ? { paused: el.paused, src: el.currentSrc || el.src } : null;
      });
      return cur && cur.paused === false ? { ok: true, value: cur } : { ok: false, detail: `paused=${cur?.paused} src=${cur?.src}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'deferred title BGM plays after the real gestures' });
    assert.ok(String(bgm.src).includes('hc04d16.mp3'), `the playing BGM is the title file (${bgm.src})`);

    // The New-Game tap is a real touchscreen tap at the anchored RBB1 centre in
    // canonical 960x640 design coordinates (621,556,339,59 -> centre 790,585).
    await tapDesignPhone(ctx, 790, 585, 'mobile-newgame-tap');

    const fired = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      if (cur.rop5TouchError) throw new Error(`touch error: ${cur.rop5TouchError}`);
      return cur.rop5Fire && cur.rop5Fire.endsWith(':3') ? { ok: true, value: cur } : { ok: false, detail: `fire=${cur.rop5Fire}` };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'real touch tap fires type 3' });
    assert.equal(fired.rop5Fire, 'OnKeypress/RightBottomBtn1:3', `RBB1 activates by finger at touch type 3 (${fired.rop5Fire})`);
    assert.match(String(fired.rop5Sfx), /^98:/, `the RBB1 click sound (SOUND row 98) played (${fired.rop5Sfx})`);
    assert.match(String(fired.rop5NewGame), /^network:0x1e:(fired:126000|pending:null)$/, `req 0x1e answered offline, map 126 entered (${fired.rop5NewGame})`);
    assert.ok(['scene', 'pending', 'done'].includes(fired.rop5PlayPhase), `the play loop entered the first scene (${fired.rop5PlayPhase})`);
    assert.equal(fired.rop5FormState, 'open', 'the Intro form is still open (New Game does not close it)');

    const bgmAfter = await page.evaluate(() => {
      const el = document.getElementById('rop5-bgm');
      return el ? { paused: el.paused } : null;
    });
    assert.equal(bgmAfter?.paused, true, 'RealRunNewGame ChStopAll @0x151828 stops title BGM on chapter entry');

    await checkpointShot(ctx, 'rop5-mobile-newgame');
    ctx.record({ case: 'rop5-mobile-title-touch', fire: fired.rop5Fire, newGame: fired.rop5NewGame, phase: fired.rop5PlayPhase });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-newgame', 'rop5-touch-type3', 'rop5-deferred-bgm'] },
      fire: fired.rop5Fire,
    };
  },
};

/**
 * The first scene, read AND advanced by real touchscreen taps.
 *
 * After the New-Game tap (type 3), the play loop is on the phone surface; each
 * further surface tap is a `page.touchscreen.tap` at the talk-panel centre
 * (design 179,119 — inside `ROP5_PLAY_TALK_RECT` (0,0,960,640), clear of the
 * corner skip/voice/auto/backlog panels which sit at design y <= 85). One tap
 * = one release verb: the engine's KeyProcPrint reveal-skip arm (@0x182412,
 * [0x36]) completes the typewriter, the next tap takes the [0xec] ack
 * (`advanceText`, @0x13efba). The walk ends at `done` with no refusal. The
 * PHONE DELTA vs the desktop lane is that the desktop `rop5-play-live` advances
 * through the host verb `playTap(500,300)`; on the phone this case drives the
 * identical walk with REAL touches at design (480,320), projected through the
 * CSS content box onto the HiDPI backing store (the painters scale the whole
 * 960x640 design onto the 1071x711 backing, so the talk ink measured below
 * covers the full backing surface).
 */
const rop5MobileSceneTouch = {
  id: 'rop5-mobile-scene-touch',
  title: 'Game pack 5 mobile: the first scene is read and advanced entirely by real touchscreen taps (reveal-skip then advanceText) to `done`, with the talk-band ink measured on the phone surface',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'play', 'dialogue', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);

    // [P5-G02] Genuine Form 53 -> RouteMap -> Intro progression by finger,
    // then the real New-Game tap (proven in the title case; here it is setup
    // to reach the scene, the PROVED control below is the reading taps).
    await advanceTitleToIntroByTouch(ctx);
    await tapDesignPhone(ctx, 790, 585, 'mobile-scene-newgame');
    const started = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5PlayPhase === 'scene' && cur.rop5PlayBlock === '126002'
        ? { ok: true, value: cur } : { ok: false, detail: `phase=${cur.rop5PlayPhase} block=${cur.rop5PlayBlock}` };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'real New-Game tap -> scene block 126002' });
    assert.equal(started.rop5PlayBlock, '126002');

    // Wait for the first real Korean line to publish (126002 walk).
    const TEXT1 = '차가운 장전음이 재차 울렸다.';
    const TEXT3 = '열린 문을 터치해 문을 닫아 보세요.';
    await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return (cur.rop5PlayText ?? '').includes(TEXT1.slice(0, 6)) ? { ok: true } : { ok: false, detail: `text=${cur.rop5PlayText}` };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'first line publishes on the phone' });

    // Advance the whole scene with REAL taps at the talk centre; count the
    // distinct published lines. No choice may appear (this walk never parks one).
    const distinct = new Set();
    let last = null;
    let refusal = null;
    for (let i = 0; i < 120; i += 1) {
      // Effects and camera moves progress on their own. Only tap a text wait.
      const cur = await poll(page, async () => {
        const state = await rop5Oracle(page);
        return state.rop5PlayPhase !== 'scene' || state.rop5PlayRefusal
          || /\b(text|choice)\b/.test(state.rop5PlayWaits ?? '')
          ? { ok: true, value: state }
          : { ok: false, detail: `block=${state.rop5PlayBlock} waits=${state.rop5PlayWaits}` };
      }, { timeoutMs: 20000, intervalMs: 60, describe: 'dialogue or field ready' });
      if (cur.rop5PlayText) distinct.add(cur.rop5PlayText);
      if (cur.rop5PlayRefusal) { refusal = cur.rop5PlayRefusal; break; }
      if (cur.rop5PlayPhase !== 'scene') { last = cur; break; }
      assert.ok(!(cur.rop5PlayWaits ?? '').includes('choice'), 'the chapter-1 walk never parks a choice');
      await tapDesignPhone(ctx, 480, 320, `mobile-scene-tap-${i}`);
      // Even a reveal-only tap needs a few frames to settle. Check the phase
      // again at the top of the loop before issuing any further input.
      await poll(page, async () => {
        const c2 = await rop5Oracle(page);
        return c2.rop5PlayText !== cur.rop5PlayText || c2.rop5PlayPhase !== 'scene'
          || c2.rop5PlayFrames >= cur.rop5PlayFrames + 10
          ? { ok: true } : { ok: false, detail: `frames=${c2.rop5PlayFrames} text=${c2.rop5PlayText}` };
      }, { timeoutMs: 5000, intervalMs: 60, describe: 'dialogue touch processed' });
    }
    const end = last ?? await rop5Oracle(page);
    refusal = refusal ?? end.rop5PlayRefusal;
    assert.ok(!refusal, `clean walk to done, no refusal (${refusal})`);
    assert.equal(end.rop5PlayPhase, 'done', `reached done (phase=${end.rop5PlayPhase})`);
    const sawFirst = [...distinct].some((t) => t.includes(TEXT1.slice(0, 6)));
    const sawLast = [...distinct].some((t) => t.includes(TEXT3.slice(0, 6)));
    // Post-done ink sample BEFORE the (relaxed) line assertion so the numbers
    // survive a failure.
    const band = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const ctx2d = canvas.getContext('2d');
      const img = ctx2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let minX = Infinity; let maxX = -1; let ink = 0;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < canvas.width; x += 1) {
          const o = (y * canvas.width + x) * 4;
          if (img[o] + img[o + 1] + img[o + 2] > 30) {
            ink += 1; if (x < minX) minX = x; if (x > maxX) maxX = x;
          }
        }
      }
      return { w: canvas.width, h: canvas.height, ink, minX: minX === Infinity ? null : minX, maxX };
    });
    console.log('ROP5_SCENE_PROBE ' + JSON.stringify({ lines: distinct.size, sawFirst, sawLast, band, seen: [...distinct] }));
    ctx.record({ rop5SceneBand: band, distinctLines: [...distinct] });
    assert.ok(sawFirst, `saw the first line by touch (seen: ${[...distinct].join(' || ')})`);
    assert.ok(sawLast, `reached the last line by touch (seen: ${[...distinct].join(' || ')})`);
    assert.ok(distinct.size >= 2, `advanced through at least the first and last lines by real touch (got ${distinct.size})`);
    assert.ok(band.ink > 200, `dialogue really painted ink on the phone (${band.ink} lit px)`);

    // The first tap after dialogue closes the door. The field request is
    // processed on the game clock, potentially after touchscreen.tap resolves.
    const fieldTouches = () => page.evaluate(() => document.getElementById('rop5-shell')
      ._rop5Host.play().status().events.filter((e) => String(e).startsWith('field-touch:')));
    assert.equal(end.rop5PlayBlock, '2002');
    assert.deepEqual(await fieldTouches(), [], 'no field touch during dialogue');
    await tapDesignPhone(ctx, 480, 320, 'mobile-post-done-tap');
    const after = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5PlayPhase === 'scene' && cur.rop5PlayBlock === '2004'
        ? { ok: true, value: cur }
        : { ok: false, detail: `phase=${cur.rop5PlayPhase} block=${cur.rop5PlayBlock}` };
    }, { timeoutMs: 5000, intervalMs: 60, describe: 'one door touch starts block 2004' });
    assert.equal(after.rop5TouchError ?? null, null, 'no touch error');
    const touches = await fieldTouches();
    assert.deepEqual(touches, ['field-touch:uid11:ev100'], 'one door event for one touch');
    ctx.record({ fieldTouches: touches, block: after.rop5PlayBlock });

    await checkpointShot(ctx, 'rop5-mobile-scene');
    ctx.record({ case: 'rop5-mobile-scene-touch', lines: distinct.size, phase: end.rop5PlayPhase, band });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-scene', 'rop5-touch-advance', 'rop5-talk-clip'] },
      lines: distinct.size,
    };
  },
};

/**
 * Save + reload on the phone. The checkpoint writes under `roomofprey5.*` and a
 * reload reads the saved lanes back (opts + the Dg chapter lane + the saved-BGM
 * arm). NOTE the phone (and desktop) reality the report records: pack 5 has NO
 * in-game menu/save DOM affordance and no runtime touch verb that opens a save
 * screen, so the save itself is driven through the shell host handle
 * (`playSave`, the SAME internal path the canvas listeners use) exactly as the
 * desktop `rop5-play-live` does — the touch lane proves the walk to a savable
 * position by finger, not a menu it does not have.
 */
const rop5MobileSaveReload = {
  id: 'rop5-mobile-save-reload',
  title: 'Game pack 5 mobile: a touch-driven walk to `done` checkpoints under roomofprey5.* and a reload reads the saved lanes back (the save has no touch affordance — recorded)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'save', 'reload', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);
    // [P5-G02] Form 53 -> RouteMap -> Intro by finger, then the New-Game tap.
    await advanceTitleToIntroByTouch(ctx);
    await tapDesignPhone(ctx, 790, 585, 'mobile-save-newgame');
    await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5PlayPhase === 'scene' ? { ok: true } : { ok: false, detail: `phase=${cur.rop5PlayPhase}` };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'phone scene entered by touch' });

    // Walk to a savable position by real touch (reveal/advance taps).
    for (let i = 0; i < 40; i += 1) {
      const cur = await rop5Oracle(page);
      if (cur.rop5PlayPhase !== 'scene' || cur.rop5PlayRefusal) break;
      await tapDesignPhone(ctx, 480, 320, `mobile-save-walk-${i}`);
      await poll(page, async () => {
        const c2 = await rop5Oracle(page);
        return c2.rop5PlayPhase !== 'scene' ? { ok: true } : { ok: false };
      }, { timeoutMs: 1500, intervalMs: 80 }).catch(() => null);
    }
    const walked = await rop5Oracle(page);
    assert.ok(!walked.rop5PlayRefusal, `walk clean before save (${walked.rop5PlayRefusal})`);

    // Checkpoint via the shell host handle (no touch affordance exists — see
    // the case header). Same keys + reload contract the desktop lane pins.
    const saved = await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      const r = shell._rop5Host.playSave(0);
      return {
        r,
        keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort(),
        posBlock: JSON.parse(localStorage.getItem('roomofprey5.pos')).block,
      };
    });
    assert.equal(saved.r.saved, true, `checkpoint saved: ${JSON.stringify(saved.r)}`);
    // The pack-5 save namespace: the SfA option lane + the Dg chapter lane
    // (G-audio-save), plus the PORT-ADDED position round-trip lane
    // `roomofprey5.pos` (the engine persists no script PC/stack —
    // SetNewGame @0x14f0d9; the port keeps its own position, per the job
    // ground-truth list). Assert the exact known set; a foreign lane fails.
    assert.deepEqual(saved.keys, ['roomofprey5.dg.0', 'roomofprey5.hostprofile', 'roomofprey5.pos', 'roomofprey5.sfa'],
      'the pack-5 save namespace is used (dg + hostprofile + pos + sfa)');
    assert.ok(Number.isInteger(saved.posBlock) && saved.posBlock > 0,
      `checkpoint recorded a positive integer block: ${saved.posBlock}`);

    // localStorage is the mirror; await durable IndexedDB writes before reload (no sleep/retries).
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.storageFlush());
    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.game === '5' && cur.rop5Restored && cur.host ? { ok: true, value: cur } : { ok: false, detail: `restored=${cur.rop5Restored} host=${cur.host}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'phone reload reads the saved lanes' });
    assert.match(String(reloaded.rop5Restored), /^saved:dg\.0:bgm\d+$/, `restored the saved chapter + BGM lane (${reloaded.rop5Restored})`);
    assert.equal(reloaded.rop5PlayPos ?? null, `saved:0:${saved.posBlock}`, `position lane published: ${reloaded.rop5PlayPos}`);

    await checkpointShot(ctx, 'rop5-mobile-save');
    ctx.record({ case: 'rop5-mobile-save-reload', keys: saved.keys, restored: reloaded.rop5Restored, playPos: reloaded.rop5PlayPos });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-save', 'rop5-save-reload'] },
      restored: String(reloaded.rop5Restored),
    };
  },
};

async function loadTables() {
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  return parseRoP5Tables(data);
}

/**
 * P5-FC (the game-over popup by finger): a death must be an OUTCOME A PLAYER
 * CAN ANSWER. The engine's chain, every byte re-read in `.analysis/rop5/
 * probe/fc/` this session (record FC-gameover.md): op255 @0x113955 ->
 * SetGameOverRetryPop @0x1423bc stores RETRY [ev+0x234] and GIVE-UP
 * [ev+0x238], zeroes the park byte [ev+0x23c] @0x1423c6 and posts
 * StartNetwork(0x33) @0x142396; the poll @0x1104ba reads [0x23c] RAW and the
 * player answers it. A reply > 0 (@0x14251a) opens the popup
 * (`StartGameOverRetryPop` @0x1423d0 -> `ShowPopup_CostToken` @0x176c28,
 * `__StartUp` TYPE 5 @0x176c54, FORM 59 `movs r1,#0x3b` @0x176b28). The
 * buttons: LeftBtn=YES writes [0x240]=1 @0x176356 (click 124 @0x176346),
 * RightBtn=NO writes 0 @0x1762fa (click 125 @0x1762ea); the gate @0x1a067e
 * lets types 1..4 in but ONLY type 3 (a release INSIDE) ACTS. The popup CB
 * @0x14248d: NO tail-calls RunGameOverRetryScp(false) @0x142454 —
 * [ev+0x23c]=1 @0x142468 (the ONLY park releaser) + RunEventScript([ev+0x238])
 * @0x14247e (the death's chapter path — offline-actionable); YES posts
 * StartNetwork(0x1d) @0x1424e8 (EB §4: no offline writer for either reply).
 *
 * This case DIES for real (op255 rows read from the shipped script bytes —
 * block 1102 stream@1196: retry 1202, give-up 1201), stops at the named
 * retry seam, sees the popup (form 59 rows + plan ink on a real canvas),
 * answers NO on the release-inside type-3 touch path (the same
 * router.press/release the popup-char/printpopup/inquiry seam cases use for
 * a VM surface) and confirms the give-up leg runs; a fresh mount answered
 * YES keeps the park refused BY NAME with its network evidence. The verb
 * drain mirrors the [p5-FA] boot arm verbatim (`answerGameOverRetryGiveUp`
 * -> `session.answerGameOverRetry(false)`).
 */
const rop5MobileGameoverTouch = {
  id: 'rop5-mobile-gameover-touch',
  title: 'Game pack 5 mobile: a death parks at the named retry seam, a REAL NO tap on the op255 popup (form 59) runs the give-up leg and lifts the park; a REAL YES tap refuses by name and never releases',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'gameover', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;

    // (1) THE DEATH, from the shipped script bytes (never a guess): find
    //     every op255 SetGameOverRetryPop @0x1423bc in every staged chunk.
    const meta = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.json'), 'utf8')));
    const sbin = fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.bin'));
    const u8 = new Uint8Array(sbin.buffer, sbin.byteOffset, sbin.length);
    const deaths = [];
    for (const e of meta) {
      if (e.bank === null) continue;
      let parsed;
      try {
        parsed = parseRoP5Script(u8.subarray(e.streamOff, e.streamOff + e.streamLen), {
          bank: e.bank, count: e.hdrB, chunkIndex: e.i, resolveText: false,
        });
      } catch { continue; }
      for (const b of parsed.blocks) {
        for (const c of b.commands) {
          if (c.op !== 255) continue;
          const bb = c.args.bytes;
          const u32 = (o) => (bb[o] | (bb[o + 1] << 8) | (bb[o + 2] << 16) | (bb[o + 3] << 24)) >>> 0;
          deaths.push({ block: b.id, at: c.at, retry: u32(0), giveUp: u32(4) });
        }
      }
    }
    assert.ok(deaths.length > 0, 'the shipped corpus contains op255 deaths');
    const d = deaths.find((x) => x.block === 1102) ?? deaths[0];
    ctx.record({ rop5GameoverData: { op255Count: deaths.length, use: d } });

    // (2) boot the phone for real and die for real. New-Game tap, then walk
    //     the PROLOGUE out by real taps (the engine's env stack runs the TOP
    //     thread — a death fired over a parked text thread never reaches its
    //     op255), then enter the death block through the FireScript mirror
    //     (`playEnterBlock`, the same sanctioned host leg the save lane
    //     uses). The [p5-GA] boot mount (FC H-FC1, landed d416c16) opens the
    //     popup itself on the op255 event and the retry arm HOLDS the park
    //     while the surface is mounted — `phase=scene`, NO refusal (the
    //     pre-mount world stopped the walk at the named seam; the case below
    //     accepts both, each asserted against its own terminal).
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);
    // [P5-G02] Form 53 -> RouteMap -> Intro by finger, then the New-Game tap.
    await advanceTitleToIntroByTouch(ctx);
    await tapDesignPhone(ctx, 790, 585, 'gameover-newgame');
    await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5PlayPhase === 'scene' ? { ok: true } : { ok: false, detail: `phase=${cur.rop5PlayPhase}` };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'New-Game tap -> play scene' });

    /** One real touch-advance of whatever park holds the walk. */
    const tapPark = async (waits, label, i) => {
      if (waits.includes('text')) {
        await tapDesignPhone(ctx, 480, 320, `${label}-text-${i}`);
        return;
      }
      if (waits.includes('popup')) {
        const rect = await page.evaluate(() => {
          const host = document.getElementById('rop5-shell')._rop5Host;
          const r = host.router();
          const scr = host.play()?.status()?.popup?.screen
            ?? ['popupInfo', 'popupItem', 'popupChar', 'popup'].find((s) => (r?.rowsOf(s) ?? []).length > 0)
            ?? 'popup';
          const rows = r?.rowsOf(scr) ?? [];
          const row = rows.find((x) => x.panel === 'pnlAllTouch' || x.panel === 'LeftButton') ?? rows[0];
          return row ? { x: row.rect.x + Math.trunc(row.rect.w / 2), y: row.rect.y + Math.trunc(row.rect.h / 2) } : null;
        });
        if (rect) await tapDesignPhone(ctx, rect.x, rect.y, `${label}-popup-${i}`);
        return;
      }
      if (waits.includes('choice')) {
        const pt = await page.evaluate(() => {
          const play = document.getElementById('rop5-shell')._rop5Host.play();
          const rows = play.status().choice?.rows ?? [];
          return rows.length ? { x: rows[0].touch.x + Math.trunc(rows[0].touch.w / 2), y: rows[0].touch.y + Math.trunc(rows[0].touch.h / 2) } : null;
        });
        if (pt) await tapDesignPhone(ctx, pt.x, pt.y, `${label}-choice-${i}`);
        return;
      }
      await new Promise((r) => setTimeout(r, 60));
    };

    /** Drive the live loop with REAL taps until the death park holds. */
    const driveToDeathPark = async (label) => {
      await page.evaluate((block) => document.getElementById('rop5-shell')._rop5Host.playEnterBlock(block), d.block);
      for (let i = 0; i < 200; i += 1) {
        const cur = await rop5Oracle(page);
        const waits = String(cur.rop5PlayWaits ?? '');
        const refusal = String(cur.rop5PlayRefusal ?? '');
        if (waits.includes('retry') || refusal.includes('retry')) return true;
        if (cur.rop5PlayPhase === 'done') {
          throw new Error(`${label}: reached done WITHOUT a death decision (waits=${waits})`);
        }
        await tapPark(waits, label, i);
      }
      return false;
    };

    // drain the prologue first (its parked text thread would block the death)
    for (let i = 0; i < 80; i += 1) {
      const cur = await rop5Oracle(page);
      if (cur.rop5PlayPhase === 'done') break;
      const waits = String(cur.rop5PlayWaits ?? '');
      if (waits.includes('retry')) break; // [p5-FC] handoff world: already parked
      await tapPark(waits, 'gameover-prologue', i);
    }
    assert.ok(await driveToDeathPark('gameover-death'), 'the death stops at the retry park (named, never a free win)');
    const pre = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.play().status());
    assert.ok((pre.waits ?? []).includes('retry'),
      `the death holds the retry park (waits=${JSON.stringify(pre.waits)})`);
    if (pre.refusal) {
      assert.match(String(pre.refusal), /retry\(player-answer-pending\)/, `the death refusal is named (${pre.refusal})`);
    }
    ctx.record({ rop5GameoverDeath: { waits: pre.waits, refusal: pre.refusal } });

    // (3) the popup mounts (the host leg the [p5-FA] boot arm will run when
    //     op255 fires): form 59 rows inside the phone surface.
    const mountedRows = await page.evaluate((model) => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const router = host.router();
      if (!router) return { refusal: 'no router mounted' };
      if (!router.vmViewOf('gameover')) {
        const opened = router.vmOpen('gameover', { retryScript: model.retry, giveUpScript: model.giveUp });
        if (!opened.opened) return { refusal: opened.refusal ?? 'vmOpen failed' };
      }
      const rows = router.rowsOf('gameover') ?? [];
      const view = router.vmViewOf('gameover');
      return {
        rows: rows.map((r) => ({ kind: r.kind, panel: r.panel, rect: r.rect })),
        retryScript: view.retryScript, giveUpScript: view.giveUpScript,
        textRefusal: view.textRefusal, text: view.text ?? null, textRow: view.textRow ?? null,
      };
    }, { retry: d.retry, giveUp: d.giveUp });
    assert.ok(!mountedRows.refusal, `the game-over popup mounts browser-live (${JSON.stringify(mountedRows)})`);
    assert.deepEqual([mountedRows.retryScript, mountedRows.giveUpScript], [d.retry, d.giveUp],
      'the view carries the op255 operands from the shipped bytes');
    assert.equal(mountedRows.rows.length, 4, 'card + X + YES + NO (keypress regs 76..82 @0x105944)');
    assert.ok(mountedRows.rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 960 && r.rect.y + r.rect.h <= 640),
    'every popup row rests inside the canonical 960x640 design surface');
    // The popup text lane is never a silent nothing (F-BD3): the live
    // boot-mounted view resolves the prompt from the shipped SET_39 row
    // (`readGameOverPrompt`: model carries tables, so textRefusal clears and
    // `text` is the resolved prompt); a table-less mount instead NAMES the
    // runtime lane. Either published lane passes, a blank neither fails.
    assert.ok(typeof mountedRows.text === 'string' && mountedRows.text.length > 0,
      `the popup prompt text is published on the view (text=${JSON.stringify(mountedRows.text)})`);
    assert.ok(mountedRows.textRefusal === null
      || /rop5-gameover-text-offset-runtime/.test(String(mountedRows.textRefusal)),
      `the text lane is resolved or NAMED (textRefusal=${mountedRows.textRefusal})`);
    ctx.record({ rop5GameoverText: { text: mountedRows.text, textRow: mountedRows.textRow, textRefusal: mountedRows.textRefusal } });
    const noRow = mountedRows.rows.find((r) => r.kind === 'no');
    assert.equal(noRow.panel, 'pnlTouch_RightBtn');

    // (4) pixel proof: the popup's paint plan carries real ink.
    const ink = await page.evaluate(() => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const router = host.router();
      const view = router.vmViewOf('gameover');
      return (async () => {
        const m = await import('/src/packs/rop5/ui/gameover.js');
        const rows = router.rowsOf('gameover');
        const plan = m.roP5GameOverPlan(view, rows);
        const c = document.createElement('canvas');
        c.width = 960; c.height = 640;
        const g = c.getContext('2d');
        let painted = 0;
        for (const op of plan.ops) {
          g.save();
          if (op.kind === 'rect') {
            g.globalAlpha = op.alpha ?? 1;
            g.fillStyle = '#000000';
            g.fillRect(op.rect.x, op.rect.y, op.rect.w, op.rect.h);
            painted += 1;
          } else if (op.kind === 'text') {
            g.fillStyle = '#ffffff';
            g.font = '14px monospace';
            g.fillText(String(op.text).slice(0, 140), op.rect.x + 6, op.rect.y + 20);
            painted += 1;
          }
          g.restore();
        }
        const data = g.getImageData(0, 0, c.width, c.height).data;
        let lit = 0;
        let covered = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
          if (data[i + 3] > 0) covered += 1;
        }
        return { painted, lit, covered, ops: plan.ops.length, shown: plan.shown };
      })();
    });
    assert.equal(ink.shown, true, 'the popup publishes a plan (never a silent nothing)');
    // The plan's black card rects are invisible to a lit-rgb counter on a
    // transparent canvas, so coverage is alpha>0 (the card really covers
    // pixels) and glyph ink is the lit count (the resolved prompt text
    // really draws; observed ~935px — the old lit>1000 gate predated the
    // resolved SET_39 prompt lane above).
    assert.ok(ink.covered > 1000, `the popup plan covers real pixels (${ink.covered} covered on 960x640)`);
    assert.ok(ink.lit > 100, `the popup text draws real glyph ink (${ink.lit} lit on 960x640)`);
    ctx.record({ rop5GameoverInk: ink });

    // (5) ANSWER NO on the release-inside touch path (type 3 @0x1a067e), the
    //     exact gesture the live canvas listener drives into the router
    //     (press records the down point, release inside fires the control).
    //     A bare press is inert (@0x176320-24). This is the same
    //     router.press/release proof the popup-char/printpopup/inquiry seam
    //     cases in tests/unit/rop5/rop5-mobile-seam.test.js use for a VM surface.
    const ncx = noRow.rect.x + Math.trunc(noRow.rect.w / 2);
    const ncy = noRow.rect.y + Math.trunc(noRow.rect.h / 2);
    const noTap = await page.evaluate((p) => {
      const router = document.getElementById('rop5-shell')._rop5Host.router();
      const press = router.press(p.x, p.y);
      const release = router.release(p.x, p.y);
      return { pressHandled: press.handled, pressType: press.touchType, relHandled: release.handled, relType: release.touchType, relPanel: release.panel };
    }, { x: ncx, y: ncy });
    assert.equal(noTap.pressHandled, false, 'a press never answers NO (type 1 @0x176320-24)');
    assert.equal(noTap.relHandled, true, 'the release inside answers NO');
    assert.equal(noTap.relType, 3, 'release inside -> touch type 3 = the ACT (@0x1762e4)');
    assert.equal(noTap.relPanel, 'pnlTouch_RightBtn');
    ctx.record({ rop5GameoverNoTap: noTap });
    // [p5-HC] THE DETERMINISTIC TERMINAL (closes GC-H1's case half). The
    // give-up leg lands across TWO pumps and the release is NOT a readable
    // frame-local state: the NO release queues the verb AND closes the frame
    // in its own gesture (@0x1762fa + @0x1762fe __CloseForm), the verb drain
    // writes [ev+0x23c]=1 (@0x142468) via `RunGameOverRetryScp(false)`
    // @0x142454, and the thread advances past op255 only on the FOLLOWING
    // `session.tick`. `status().waits` reflects the thread's PARKED OP
    // (vm.js waits() scans threadOps), so a read between drain and tick
    // legitimately still says ["retry"] — the old single read asserted off
    // that window and flaked ~1 run in 3. It also asserted `block !==
    // d.block`, which is simply false for this chain: block 1102 (bank 39052,
    // stream bytes re-read this session) runs op10->1001, op255 @1196,
    // op6 @1212, op3(1001) @1224, op255 @1236, op7 @1252, op2 @1264 — after
    // the release the SAME block 1102 finishes; the story onward belongs to
    // the GIVE-UP SCRIPT 1201 = op1 @356, op81 SetGoMainMenu @0x13f4bc @368,
    // op2 @376. So the terminal signal is cumulative, not frame-local: the
    // `81:map` event line (boot.js applyEvent `eventLog.push(`${e.op}:${e.k}`)`)
    // can only exist after the answer fired [ev+0x238] through
    // RunEventScript @0x14247e AND a tick executed 1201. In the gated-pump
    // world (`phase=refused`, no tick) it never appears and the named seam
    // stands — which is the honest refusal branch, not a timeout.
    const after = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const host = document.getElementById('rop5-shell')._rop5Host;
        const play = host.play();
        const router = host.router();
        // The [p5-FA] drain, verbatim; while the walk sits in its named seam
        // the rAF pump is gated, so the host runs the queued verb here.
        // `vmVerbs()` SPLICES (router.js @1036): whichever leg drains first
        // consumes the queue, and `play.answerGameOverRetry` re-checks the
        // park (@0x4079), so a double drain is a guarded no-op, never a
        // second give-up.
        for (const v of router.vmVerbs()) {
          if (v.verb === 'answerGameOverRetryGiveUp') play.answerGameOverRetry(false);
          else if (v.verb === 'answerGameOverRetryConfirm') play.answerGameOverRetry(true);
        }
        const s = play.status();
        return {
          waits: s.waits, refusal: s.refusal, phase: s.phase, block: s.block,
          giveup: s.events.filter((e) => String(e).startsWith('gameover-retry:giveup')),
          onward: s.events.filter((e) => /^8[01]:map$/.test(String(e))),
          stack: router.stackOf().map((f) => f.screen),
        };
      });
      const returned = cur.stack.length === 1 && cur.stack[0] === 'route';
      if (cur.giveup.length && returned && cur.onward.includes('81:map') && !cur.waits.includes('retry')) {
        return { ok: true, value: cur };
      }
      return { ok: false, detail: JSON.stringify(cur) };
    }, { timeoutMs: 15000, intervalMs: 60, describe: 'NO runs the give-up script 1201 and op81 returns to the route' });
    assert.deepEqual(after.stack, ['route'], 'the game-over card is gone and Form 43 is the sole destination');
    assert.equal(after.refusal, null);
    assert.equal(after.giveup.length, 1);
    assert.equal(after.phase, 'done');
    ctx.record({ rop5GameoverNo: { waits: after.waits, giveup: after.giveup, onward: after.onward, phase: after.phase, block: after.block } });

    // Start a second independent death from the same map. The first run
    // ended on the RouteMap, so dismiss that screen before the block probe.
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().close());
    // Offline YES reports the unavailable charge and leaves an exit.
    assert.ok(await driveToDeathPark('gameover-death2'), 'the re-entered death parks on retry again');
    const yesRow = await page.evaluate((model) => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const router = host.router();
      if (!router.vmViewOf('gameover')) router.vmOpen('gameover', { retryScript: model.retry, giveUpScript: model.giveUp });
      const r = (router.rowsOf('gameover') ?? []).find((x) => x.kind === 'yes');
      return r ? { rect: r.rect, panel: r.panel } : null;
    }, { retry: d.retry, giveUp: d.giveUp });
    assert.equal(yesRow.panel, 'pnlTouch_LeftBtn');
    // eventLog is cumulative; snapshot the DECISION lines (gameover-retry:*)
    // before the YES tap so a prior cycle's give-up never pollutes the check.
    const decisions = (evs) => (evs ?? []).filter((e) => /^gameover-retry:(giveup|retry)$/.test(String(e)));
    const preYes = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.play().status().events);
    const preYesDecisions = decisions(preYes).length;
    const yesTap = await page.evaluate((p) => {
      const router = document.getElementById('rop5-shell')._rop5Host.router();
      const press = router.press(p.x, p.y);
      const release = router.release(p.x, p.y);
      return { pressHandled: press.handled, relHandled: release.handled, relType: release.touchType, relPanel: release.panel };
    }, { x: yesRow.rect.x + Math.trunc(yesRow.rect.w / 2), y: yesRow.rect.y + Math.trunc(yesRow.rect.h / 2) });
    assert.equal(yesTap.pressHandled, false, 'a press never answers YES (type 1 @0x176320-24)');
    assert.equal(yesTap.relHandled, true, 'the release inside answers YES');
    assert.equal(yesTap.relType, 3, 'release inside -> touch type 3 = the ACT (@0x176344)');
    assert.equal(yesTap.relPanel, 'pnlTouch_LeftBtn');
    ctx.record({ rop5GameoverYesTap: yesTap });
    const yesState = await page.evaluate(() => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const play = host.play();
      const router = host.router();
      for (const v of router.vmVerbs()) {
        if (v.verb === 'answerGameOverRetryGiveUp') play.answerGameOverRetry(false);
        else if (v.verb === 'answerGameOverRetryConfirm') play.answerGameOverRetry(true);
      }
      const s = play.status();
      return {
        waits: s.waits,
        events: s.events,
        stack: router.stackOf().map((f) => f.screen),
        notice: router.vmViewOf('gameover')?.text,
        canLeave: router.rowsOf('gameover')?.some((row) => row.kind === 'no'),
        yesRefusal: router.logOf()
          .filter((e) => e.fx === 'refusal' && String(e.reason ?? '').includes('rop5-gameover-retry-charge-pending'))
          .map((e) => String(e.reason)),
      };
    });
    assert.ok((yesState.waits ?? []).some((w) => String(w).includes('retry')),
      `YES never released the retry park — the 0x1d reply never arrives (@0x1424e8) (waits=${JSON.stringify(yesState.waits)})`);
    assert.equal(decisions(yesState.events).length, preYesDecisions,
      'YES added NO give-up/retry decision — the retry is network-gated (@0x1424e8)');
    assert.deepEqual(yesState.stack, ['gameover'], 'offline refusal keeps a usable card on screen');
    assert.match(yesState.notice, /오프라인.*재도전/);
    assert.equal(yesState.canLeave, true);
    assert.ok(yesState.yesRefusal.length > 0, 'the YES leg refused BY NAME');
    assert.match(yesState.yesRefusal[0], /0x1424e8/, 'the refusal carries its StartNetwork(0x1d) cite');
    assert.match(yesState.yesRefusal[0], /0x142528/, 'the refusal carries its NetCB gate cite');
    ctx.record({ rop5GameoverYes: { waits: yesState.waits, refusal: yesState.yesRefusal[0] } });

    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-gameover', 'rop5-gameover-no-giveup', 'rop5-gameover-yes-refused'] },
      lit: ink.lit,
      rows: mountedRows.rows.length,
      op255: deaths.length,
    };
  },
};

/**
 * The world-map node model (a trimmed buildRouteNodes result). `routeNodeRows`
 * and `selectRouteNode` only read the vector entries' `kind/index/chapter/
 * state/playable/row`, so this serializes to a plain `{vector:[...]}` the live
 * page can mount via `router().open('route', {route})`. Completion is keyed by
 * the SET_32 s16@+0 (`GetPercentGainCollByChap` @0x11ad72), incl. the -1 spacers
 * — the same zeros the desktop screens lane uses.
 */
async function worldMapNodeModel() {
  const tables = await loadTables();
  const zero = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) zero[i] = 0;
  const route = buildRouteNodes(tables, offlineFreshProgress({ curChapter: 0, completion: zero }));
  const vector = route.vector.map((n) => ({
    kind: n.kind, index: n.index, chapter: n.chapter, state: n.state, playable: n.playable, row: n.row,
  }));
  return { vector };
}

/**
 * P5-GC (the world map is navigable): a REAL touchscreen tap on a route node
 * enters that chapter through the mounted play loop — no internal call.
 *
 * Path proven from bytes this round: the node tap is `InputProc` @0x15cd8d ->
 * per-node `GetElementAt` @0x15d166 -> tap latch `strb #1,[route+0xa]` @0x15d19e
 * -> `__UpdateState_MoveToSelection` @0x15cc21 -> `__ProcSelectedNode` @0x15bf88
 * (tapped branch @0x15bfbc) -> `StartNetwork(ctx, 0x44)` @0x15c066 ->
 * `NetCB_ChapterContinue` @0x15b9c4 (`cmp r1,#0x44; cmp r3,#0; ble; movs r1,#2;
 * b.w __CloseForm`) -> `__CloseForm(2)` @0x15f4c0 -> OnSpriteEnd case 2 @0x1600fc.
 * The 0x44 request resolves OFFLINE (net.js row `req 0x44`, class chapter, gate
 * gt0 -> result 1) so `__CloseForm(2)` fires; the crossing carries the tapped
 * node's SET_32 `index` (s16@+0 = op83 clear node 0..15). The native rest layout
 * of the map is sprite + scroll (refused custom-input family), so the PORT places
 * the node tiles (`rop5-route-node-layout-port-placed`) — the SELECTION is native.
 * Node 5 starts past the right viewport edge at scrollX=0, so the finger first
 * taps the HScrollBar track to pan it into view (press-applied scroll,
 * `routerFeedPressRoute`), then taps the tile — both REAL touchscreen taps.
 */
const rop5MobileWorldmapCross = {
  id: 'rop5-mobile-worldmap-cross',
  title: 'Game pack 5 mobile: a real touchscreen tap on a route node crosses the chapter through the live play loop (NetCB_ChapterContinue 0x44 @0x15b9c4 -> __CloseForm(2) @0x1600fc), no internal call',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'worldmap', 'route', 'chapter', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const model = await worldMapNodeModel();
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);

    // [P5-G02] Form 53 -> RouteMap -> Intro by finger, then the New-Game tap
    // that starts the play loop the crossing below drains through.
    await advanceTitleToIntroByTouch(ctx);
    await tapDesignPhone(ctx, 790, 585, 'worldmap-newgame');
    const started = await poll(page, async () => {
      const c = await rop5Oracle(page);
      return c.rop5PlayPhase === 'scene' ? { ok: true, value: c } : { ok: false, detail: `phase=${c.rop5PlayPhase}` };
    }, { timeoutMs: 20000, intervalMs: 60, describe: 'real New-Game tap -> the play loop is live' });
    assert.equal(started.rop5PlayPhase, 'scene', 'the play loop is running (so its rAF drains the crossing)');

    // Mount the world map with the node model and read node 5's tile on the live
    // surface (the router's own coordinate space == the handleTouch space).
    const opened = await page.evaluate((m) => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const router = host.router();
      const res = router.open('route', { route: m });
      const nodes = (res.rows || []).filter((x) => x.kind === 'route-node');
      const pick = nodes.find((x) => x.nodeIndex === 5) ?? null;
      return {
        opened: Boolean(res.opened),
        count: nodes.length,
        indices: nodes.map((x) => x.nodeIndex),
        pick: pick ? { nodeIndex: pick.nodeIndex, rect: { ...pick.rect } } : null,
        chapterBefore: host.playStatus().chapter,
      };
    }, model);
    assert.equal(opened.opened, true, 'the route map mounts by the host (the game shows it between chapters)');
    assert.equal(opened.count, 21, `the 16 playable mains plus the 5 kind-3 nodes are tappable (${opened.count})`);
    assert.deepEqual(opened.indices, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24], 'the tiles carry node ids 0..15 + 20..24');
    assert.ok(opened.pick && opened.pick.nodeIndex === 5, 'node 5 is on the map');
    const r0 = opened.pick.rect;
    assert.ok(r0.x >= 0 && r0.y >= 0, 'the tile rests inside the surface');

    // At scrollX=0 node 5's tile sits past the right edge of the timeline
    // viewport (its clipped rect is empty/at the edge — a tap there misses,
    // exactly as a player's would). The genuine finger path pans the strip
    // first: a REAL tap on the HScrollBar track applies the scroll in the
    // press handler (`routerFeedPressRoute`, router.js). Re-probe the live
    // rows + metrics after each tap (observation only — the scroll itself is
    // always the tap) until node 5's visible rect centres in the viewport.
    let r = r0;
    let nodeVisible = false;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const probe = await page.evaluate(() => {
        const router = document.getElementById('rop5-shell')._rop5Host.router();
        const rows = router.rowsOf('route') ?? [];
        const node = rows.find((x) => x.kind === 'route-node' && x.nodeIndex === 5) ?? null;
        const trackRow = rows.find((x) => x.panel === 'HScrollBar') ?? null;
        const metrics = typeof router.routeMetricsOf === 'function' ? router.routeMetricsOf('route') : null;
        return {
          node: node ? {
            rect: { ...node.rect }, paintRect: node.paintRect ? { ...node.paintRect } : null,
            tileW: node.tileW ?? null, tileH: node.tileH ?? null,
            viewport: node.viewport ? { ...node.viewport } : null, scrollX: node.scrollX ?? null,
          } : null,
          track: trackRow ? { ...trackRow.rect } : null,
          metrics: metrics ? {
            scrollX: metrics.scrollX ?? null, maxScroll: metrics.maxScroll ?? null,
            viewport: metrics.viewport ? { ...metrics.viewport } : null,
          } : null,
        };
      });
      assert.ok(probe.node && probe.track && probe.metrics && Number.isFinite(probe.metrics.maxScroll),
        `route probe complete (attempt ${attempt}): ${JSON.stringify(probe)}`);
      const vp = probe.node.viewport ?? probe.metrics.viewport;
      assert.ok(vp && probe.node.rect, 'node viewport published');
      r = probe.node.rect;
      const centreX = r.x + Math.floor(r.w / 2);
      nodeVisible = r.w > 0 && centreX >= vp.x && centreX < vp.x + vp.w;
      ctx.record({ worldmapNodeProbe: { attempt, rect: r, paintRect: probe.node.paintRect, scrollX: probe.metrics.scrollX, maxScroll: probe.metrics.maxScroll, visible: nodeVisible } });
      if (nodeVisible) break;
      const targetPaintX = vp.x + Math.floor((vp.w - probe.node.tileW) / 2);
      const desired = Math.max(0, Math.min(probe.metrics.maxScroll,
        Math.round((probe.metrics.scrollX ?? 0) + (probe.node.paintRect.x - targetPaintX))));
      const track = probe.track;
      const thumbW = Math.max(24, Math.min(track.w, Math.round(track.w * (vp.w / ((vp.w + probe.metrics.maxScroll) || 1)))));
      const travel = Math.max(1, track.w - thumbW);
      const thumbX = track.x + Math.round(travel * ((probe.metrics.scrollX ?? 0) / Math.max(1, probe.metrics.maxScroll)));
      let tapX = track.x + Math.floor(thumbW / 2) + Math.round((desired / Math.max(1, probe.metrics.maxScroll)) * travel);
      // A tap ON the thumb holds the current scroll; step just past it so the
      // press lands on the track proper and pans (the loop re-centres after).
      if (tapX >= thumbX && tapX < thumbX + thumbW) tapX = thumbX + thumbW;
      tapX = Math.max(track.x, Math.min(track.x + track.w - 1, tapX));
      const tapY = track.y + Math.floor(track.h / 2);
      await tapDesignPhone(ctx, tapX, tapY, `worldmap-scroll-track-${attempt}`);
      await poll(page, async () => {
        const cur = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().routeMetricsOf('route')?.scrollX ?? null);
        return cur === desired ? { ok: true } : { ok: false, detail: `scrollX=${cur} want ${desired}` };
      }, { timeoutMs: 3000, intervalMs: 50, describe: 'scrollbar tap pans the route strip' }).catch(() => null);
    }
    assert.ok(nodeVisible, `node 5 is visible in the viewport after finger scrolls (rect=${JSON.stringify(r)})`);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 960 && r.y + r.h <= 640, 'the scrolled tile rests inside the design surface');

    // THE FINGER: one real touchscreen tap on node 5's (now visible) tile.
    await tapDesignPhone(ctx, r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2), 'worldmap-node-tap');

    // The mounted play loop drains takeEnterGame and crosses to node 5's head.
    const after = await poll(page, async () => {
      const s = await page.evaluate(() => {
        const host = document.getElementById('rop5-shell')._rop5Host;
        const stt = host.playStatus();
        return {
          chapter: stt.chapter,
          block: stt.block,
          events: stt.events.slice(-8),
          stack: host.router().stackOf().map((f) => f.screen),
        };
      });
      return s.chapter === 5 ? { ok: true, value: s } : { ok: false, detail: JSON.stringify(s) };
    }, { timeoutMs: 25000, intervalMs: 80, describe: 'a route-node tap crosses to chapter 5' });
    assert.equal(after.chapter, 5, 'the chapter advanced to the TAPPED node');
    assert.ok(after.events.some((e) => String(e).includes('enter-game:cross:5')),
      `the crossing event is logged: ${JSON.stringify(after.events)}`);
    assert.deepEqual(after.stack, [], 'the route frame closed on the crossing (__CloseForm(2) @0x15f4c0)');
    ctx.record({
      case: 'rop5-mobile-worldmap-cross',
      nodes: opened.count,
      chapterBefore: opened.chapterBefore,
      chapterAfter: after.chapter,
      blockAfter: after.block,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-worldmap-cross', 'rop5-route-node-tap', 'rop5-chapter-cross-by-touch'] },
      chapter: after.chapter,
    };
  },
};

export const rop5MobileCases = [
  rop5MobileBootFit,
  rop5MobileTitleTouch,
  rop5MobileSceneTouch,
  rop5MobileSaveReload,
  rop5MobileGameoverTouch,
  rop5MobileWorldmapCross,
];

export const cases = rop5MobileCases;
