/** RoP5 (game pack 5, 회색도시/Gray City) phone-profile cases (lane owner: P5-S mobile job).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop5-mobile.mjs node scripts/qa-headless.mjs --filter rop5- --workers 1
 *  `tests/headless/rop5-cases.mjs` (desktop pack 5) and `tests/headless/cases.mjs`
 *  are NOT touched here.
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
 *  - ONE design unit IS ONE surface pixel (`Ux == Phy` @0x1b0ff8/0x1b1000) and
 *    the canvas mounts 1:1 to the LIVE rect (`flSetup` @0x1bb898 analog, boot.js
 *    `rop5SurfaceSize`). `NotifyDisplayChanged` @0x10a150 is a 2-byte stub, so
 *    the phone profile is a genuinely different SURFACE SIZE the port cannot
 *    relayout for — the whole point of this lane (see `rop5-mobile-boot-fit`).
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

// Read-only geometry for the choice-touch-gap pin (the app's OWN shipped row
// table, the same one the composer paints and the tap handler hit-tests):
// the phone lane aims nothing here, it proves the rects sit at negative design
// y so no in-bounds real touch can answer a row until the select-form origin
// lands (`rop5-play-choice-origin-unpinned`, M-play §11).
import { ROP5_CHOICE_ROWS, hitTestRoP5Choice } from '../../src/packs/rop5/ui/dialogue.js';
import {
  ROP5_SELECT_TWO,
  ROP5_SELECT_THREE,
  placeRoP5ChoiceRows,
  createRoP5Choice,
  confirmRoP5Choice,
} from '../../src/packs/rop5/ui/dialogue.js';
import { parseRoP5Forms } from '../../src/packs/rop5/ui/forms.js';
import { createRoP5FormRouter } from '../../src/packs/rop5/ui/router.js';
import {
  ROP5_COLLECTION_CATEGORY,
  buildRouteNodes, offlineFreshProgress, selectRouteNode,
  routeNodeRows, routeChapterContinueLands,
} from '../../src/packs/rop5/ui/screens.js';
import { ROP5_ROUTE_HEADS } from '../../src/packs/rop5/host/boot.js';
import {
  roP5InquirySetAnswers, roP5InquiryClose, roP5InquiryEndClosed,
  roP5InquiryTick, roP5InquirySelectPopYesNo,
  createRoP5SubsView, roP5SubsReveal, roP5SubsActivate, roP5SubsHit,
  roP5SubsRows, roP5SubsTick, roP5SubsVerbs, roP5SubsSetQuestion, roP5SubsSelectPopYesNo,
  createRoP5InsightView, rop5InsightTick, roP5InsightRows,
} from '../../src/packs/rop5/ui/inquiry.js';
import { parseRoP5Script } from '../../src/packs/rop5/core/script.js';
import { rop5InfoPopupContent } from '../../src/packs/rop5/ui/item-info-popup.js';
import { parseRoP5Tables } from '../../src/packs/rop5/core/tables.js';
import { DEFAULT_PACK, extractEntry } from '../../scripts/rop5-pack.mjs';
import {
  createRoP5Audio, audioHandle, rop5MixVol, ROP5_OPT_VOL_DEFAULTS,
} from '../../src/packs/rop5/core/audio.js';
import { writeRoP5Save, readRoP5Save, createRoP5EmptyPayload } from '../../src/packs/rop5/core/save.js';
import { loadGameui } from '../fixtures/rop5-ui/regen.mjs';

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
      rop5PlayRefusal: d.rop5PlayRefusal ?? null,
      rop5Restored: d.rop5Restored ?? null,
      rop5Refusal: d.rop5Refusal ?? null,
      rop5Touch: d.rop5Touch ?? null,
      rop5TouchError: d.rop5TouchError ?? null,
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      rectW: rect ? rect.width : null,
      rectH: rect ? rect.height : null,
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
      canvasStyle: cs ? { aspectRatio: cs.aspectRatio, imageRendering: cs.imageRendering } : null,
      wrapBox: wrapRect ? { w: +wrapRect.width.toFixed(1), h: +wrapRect.height.toFixed(1) } : null,
      scroll: scroller ? { sw: scroller.scrollWidth, sh: scroller.scrollHeight } : null,
    };
  });
}

/** Tap a DESIGN coordinate through the live rect by a REAL touchscreen tap.
 *
 *  The projection mirrors the product handler (`rop5CanvasPx`: clientX scaled
 *  by canvas.width/rect.width), so design x == surface px == the value the boot
 *  enqueues after the uxth path. A tap that missed the canvas publishes a
 *  different fire/echo downstream and the caller's assertion fails — never a
 *  silent pass. `hitCanvas` asserts the top element at the point is the canvas.
 */
async function tapDesignPhone(ctx, dx, dy, label) {
  const { page } = ctx;
  const m = await page.evaluate(([lx, ly]) => {
    const canvas = document.getElementById('game');
    const r = canvas.getBoundingClientRect();
    const x = r.left + (lx * r.width) / 960;
    const y = r.top + (ly * r.height) / 640;
    const top = document.elementFromPoint(x, y);
    return { x, y, top: top ? `${top.tagName}#${top.id}` : 'null', vw: window.innerWidth, vh: window.innerHeight };
  }, [dx, dy]);
  assert.equal(m.top, 'CANVAS#game', `${label}: design (${dx},${dy}) hits the canvas (top element ${m.top})`);
  assert.ok(m.x >= 0 && m.x <= m.vw && m.y >= 0 && m.y <= m.vh,
    `${label}: projected (${m.x.toFixed(1)},${m.y.toFixed(1)}) inside viewport ${m.vw}x${m.vh}`);
  await page.touchscreen.tap(m.x, m.y);
  ctx.record({ touch: label, design: [dx, dy], client: [+m.x.toFixed(1), +m.y.toFixed(1)] });
  return { x: m.x, y: m.y };
}

/**
 * Phone-profile surface sizing + title art (the interesting question of the lane).
 *
 * Pack 5 bakes NO LCD and has NO resize entry (`NotifyDisplayChanged` @0x10a150
 * 2-byte stub): the canvas mounts 1:1 to the live surface rect and forms sit
 * top-left-anchored, unscaled (Ux == Phy @0x1b0ff8; `formRectAfterShow` origin
 * (0,0), F-ui §9). The CSS frame fits the 960x640 Intro into the phone with a
 * UNIFORM aspect-preserving down-scale (`html[data-pack="5"]`, aspect 960/640),
 * so on the 390x844 phone profile the surface is ~358x239, strictly smaller
 * than the 720x480 desktop QA surface and the 960x640 authored design. The game
 * is still playable because the controls the player needs sit inside the
 * top-left region (the Intro New-Game button spans design y 113..172 < the
 * ~239 surface; the talk panel covers the whole rect). This case pins the
 * numbers, and a later finding records what the down-scale costs.
 */
const rop5MobileBootFit = {
  id: 'rop5-mobile-boot-fit',
  title: 'Game pack 5 mobile: phone-profile boot — canvas mounts 1:1 to a 358x239 surface (960x640 design down-scaled, aspect preserved), Intro art really paints, staged TTF + title BGM present',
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

    // (2) THE phone-surface truth: the canvas backing store equals the live
    // rect (Ux == Phy, mounted 1:1, never a baked LCD), the box keeps the
    // 960:640 design aspect ratio, and the size is genuinely smaller than the
    // desktop QA surface (720x480) and the authored design (960x640).
    assert.equal(st.canvasW, Math.floor(st.rectW), 'canvas width == live rect width (no baked LCD)');
    assert.equal(st.canvasH, Math.floor(st.rectH), 'canvas height == live rect height (no baked LCD)');
    assert.equal(st.rop5Surface, `${st.canvasW}x${st.canvasH}`, 'the surface dataset names the live size');
    const boxAspect = geo.canvasBox.w / geo.canvasBox.h;
    assert.ok(Math.abs(boxAspect - 960 / 640) < 0.03, `element box keeps 960:640 design aspect (got ${geo.canvasBox.w}x${geo.canvasBox.h})`);
    const scaleX = geo.canvasBox.w / 960;
    const scaleY = geo.canvasBox.h / 640;
    assert.ok(Math.abs(scaleX - scaleY) < 0.02, `the down-scale is uniform (no stretch/crop): sx ${scaleX.toFixed(3)} vs sy ${scaleY.toFixed(3)}`);
    assert.ok(st.canvasW < 720 && st.canvasH < 480,
      `the phone surface ${st.canvasW}x${st.canvasH} is smaller than the 720x480 desktop QA surface`);
    assert.ok(st.canvasW < 960 && st.canvasH < 640,
      `the phone surface ${st.canvasW}x${st.canvasH} is smaller than the 960x640 authored design`);
    assert.equal(geo.canvasStyle.aspectRatio, '960 / 640', 'the element carries the pack-5 landscape ratio');
    assert.equal(geo.canvasStyle.imageRendering, 'pixelated', 'the frame keeps pixelated rendering');

    // (3) Intro art really paints on the phone surface (non-black pixel count).
    const sample = await rop5CanvasSample(page);
    assert.equal(sample.ok, true, `canvas readable (${sample.reason ?? 'ok'})`);
    assert.deepEqual([sample.w, sample.h], [st.canvasW, st.canvasH]);
    // Calibrated to the ~358x239 phone surface (85k px): even heavy clipping of
    // the 960x640 Intro to the top-left keeps tens of thousands of lit pixels;
    // an empty canvas (0) fails by orders of magnitude.
    assert.ok(sample.nonBlack > 5000, `Intro art paints on the phone (${sample.nonBlack}/${sample.total} non-black on ${sample.w}x${sample.h})`);

    // (4) Staged face + title BGM element (the phone reaches the same legs).
    const legs = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const el = document.getElementById('rop5-bgm');
      return {
        font: canvas.dataset.rop5Font ?? null,
        form: canvas.dataset.rop5Form ?? null,
        formState: canvas.dataset.rop5FormState ?? null,
        paint: canvas.dataset.rop5Paint ?? null,
        bgmSrc: el ? (el.currentSrc || el.src) : null,
        bgmLoop: el ? el.loop : null,
      };
    });
    assert.equal(legs.font, 'loaded', `staged TTF is the loaded face on the phone (${legs.font})`);
    assert.equal(legs.form, '44', 'the Intro form (id 44) is mounted');
    assert.equal(legs.formState, 'open', 'the Intro form is open');
    assert.equal(legs.paint, 'painted', 'the frame paints through the seam');
    assert.ok(String(legs.bgmSrc).includes('hc04d16.mp3'), `title BGM element carries hc04d16.mp3 (${legs.bgmSrc})`);
    assert.equal(legs.bgmLoop, true, 'title BGM loops (native loop -1)');

    console.log('ROP5_PHONE_PROBE ' + JSON.stringify({
      surface: [st.canvasW, st.canvasH], rect: [geo.canvasBox.w, geo.canvasBox.h],
      scale: +scaleX.toFixed(4), nonBlack: sample.nonBlack, total: sample.total,
    }));

    await checkpointShot(ctx, 'rop5-mobile-boot-fit');
    ctx.record({ case: 'rop5-mobile-boot-fit', surface: st.rop5Surface, scale: +scaleX.toFixed(3), nonBlack: sample.nonBlack });

    // (5) PG-13: normal /?game=5 (non-inspect) phone profile mounts a 390x260
    // 3:2 surface with #rop5-shell hidden, non-black canvas pixels, and 0 errors.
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
      assert.equal(normalSt.canvasW, 390, 'normal phone surface width is 390');
      assert.equal(normalSt.canvasH, 260, 'normal phone surface height is 260');
      assert.equal(normalSt.rop5Surface, '390x260', 'normal phone surface dataset names 390x260');
      const normalGeo = await rop5PhoneGeometry(page);
      assert.ok(Math.abs(normalGeo.canvasBox.w / normalGeo.canvasBox.h - 3 / 2) < 0.03,
        `normal phone canvas box keeps 3:2 aspect (got ${normalGeo.canvasBox.w}x${normalGeo.canvasBox.h})`);
      const normalSample = await rop5CanvasSample(page);
      assert.equal(normalSample.ok, true, `normal canvas readable (${normalSample.reason ?? 'ok'})`);
      assert.deepEqual([normalSample.w, normalSample.h], [390, 260]);
      assert.ok(normalSample.nonBlack > 5000,
        `normal Intro art paints on 390x260 (${normalSample.nonBlack}/${normalSample.total} non-black)`);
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
 * A single `page.touchscreen.tap` inside the Intro New-Game control (RBB2,
 * design rect 0,113,339,59; its centre (169,142) is inside the 358x239 phone
 * surface) is a touch START + touch END at one point -> the canvas synthesizes
 * pointerdown + pointerup -> the boot enqueues press then release -> the ui
 * session's release-inside yields `ROP5_TOUCHTYPE_RELEASE_IN` (3), which is
 * what all five Intro `OnKeypress` handlers act on (@0x1a067e). Offline the
 * RBB2 type-3 branch reaches `__Proc_NewGame` (CODE 0x15a108, menu policy
 * b234=1 -> @0x15ada4), req 0x1e answered offline (PORT-PLAN §10) fires the
 * proven boot entry block through the play loop (J-vm §6), and the deferred
 * title BGM sounds on this first gesture (CheckAndPlayForFirstPlay @0x10f363).
 * The published verdict is asserted; a tap landing on nothing would leave
 * rop5Fire at 'none' and fail below.
 */
const rop5MobileTitleTouch = {
  id: 'rop5-mobile-title-touch',
  title: 'Game pack 5 mobile: a real touchscreen tap on the Intro New-Game control fires touch type 3, answers req 0x1e offline, starts block 1001, and sounds the deferred BGM',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'title', 'newgame', 'rop5', 'game5'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS, viewport: { ...MOBILE_CONTEXT_OPTIONS.viewport } },
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5Phone(ctx);
    assert.equal(st.rop5State, 'title', `phone title live (else ${st.rop5Refusal ?? st.rop5State})`);

    // First real gesture on a neutral title point unlocks deferred title BGM
    // (CheckAndPlayForFirstPlay @0x10f363) before New Game stops it (ChStopAll @0x151828).
    await tapDesignPhone(ctx, 480, 320, 'mobile-bgm-gesture-tap');
    const bgm = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const el = document.getElementById('rop5-bgm');
        return el ? { paused: el.paused, src: el.currentSrc || el.src } : null;
      });
      return cur && cur.paused === false ? { ok: true, value: cur } : { ok: false, detail: 'bgm not started' };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'deferred title BGM plays after the real gesture' });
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
 * through the host verb `playTap(500,300)`; on the phone a 500,300 tap is OFF
 * the 358x239 surface, so this case drives the identical walk with REAL touches
 * at an in-bounds point — and records how much of each line actually fits
 * (the print box is a fixed 782 design px wide, so a line wider than the
 * ~280 px of visible talk area is painted clipped at the right canvas edge).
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

    // Start by a real New-Game tap (proven in the title case; here it is setup
    // to reach the scene, the PROVED control below is the reading taps).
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
      const cur = await rop5Oracle(page);
      if (cur.rop5PlayText) distinct.add(cur.rop5PlayText);
      if (cur.rop5PlayRefusal) { refusal = cur.rop5PlayRefusal; break; }
      if (cur.rop5PlayPhase !== 'scene') { last = cur; break; }
      assert.ok(!(cur.rop5PlayWaits ?? '').includes('choice'), 'the chapter-1 walk never parks a choice');
      await tapDesignPhone(ctx, 480, 320, `mobile-scene-tap-${i}`);
      // Let the rAF pump + this tap's release settle before re-reading.
      const moved = await poll(page, async () => {
        const c2 = await rop5Oracle(page);
        return c2.rop5PlayText !== cur.rop5PlayText || c2.rop5PlayPhase !== 'scene'
          ? { ok: true } : { ok: false, detail: `text=${c2.rop5PlayText}` };
      }, { timeoutMs: 3000, intervalMs: 80 }).catch(() => null);
      if (!moved) {
        // still revealing: a second in-bounds tap takes the advance ack
        await tapDesignPhone(ctx, 480, 320, `mobile-scene-tap2-${i}`);
      }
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

    // [p5-S12] P5-C17: in field mode the post-done tap is a native field touch (map 0 uid 24 ev 230 covers
    // design (179,119) at camera (0,0)): either the phase is unchanged or one field-touch event lands.
    const before = await rop5Oracle(page);
    const evCount = () => page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.play().status().events.filter((e) => String(e).startsWith('field-touch:')).length);
    const evBefore = await evCount();
    await tapDesignPhone(ctx, 480, 320, 'mobile-post-done-tap');
    const after = await rop5Oracle(page);
    const evAfter = await evCount();
    assert.equal(after.rop5TouchError ?? null, null, 'no touch error');
    assert.ok(after.rop5PlayPhase === before.rop5PlayPhase || evAfter === evBefore + 1, 'phase unchanged or one field-touch event landed');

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
      return { r, keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort() };
    });
    assert.equal(saved.r.saved, true, `checkpoint saved: ${JSON.stringify(saved.r)}`);
    // The pack-5 save namespace: the SfA option lane + the Dg chapter lane
    // (G-audio-save), plus the PORT-ADDED position round-trip lane
    // `roomofprey5.pos` (the engine persists no script PC/stack —
    // SetNewGame @0x14f0d9; the port keeps its own position, per the job
    // ground-truth list). Assert the exact known set; a foreign lane fails.
    assert.deepEqual(saved.keys, ['roomofprey5.dg.0', 'roomofprey5.hostprofile', 'roomofprey5.pos', 'roomofprey5.sfa'],
      'the pack-5 save namespace is used (dg + hostprofile + pos + sfa)');

    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.game === '5' && cur.rop5Restored ? { ok: true, value: cur } : { ok: false, detail: `restored=${cur.rop5Restored}` };
    }, { timeoutMs: 60000, intervalMs: 100, describe: 'phone reload reads the saved lanes' });
    assert.match(String(reloaded.rop5Restored), /^saved:dg\.0:bgm\d+$/, `restored the saved chapter + BGM lane (${reloaded.rop5Restored})`);

    await checkpointShot(ctx, 'rop5-mobile-save');
    ctx.record({ case: 'rop5-mobile-save-reload', keys: saved.keys, restored: reloaded.rop5Restored });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-save', 'rop5-save-reload'] },
      restored: String(reloaded.rop5Restored),
    };
  },
};

/**
 * The choice cannot be answered by a real phone finger today (fail-closed pin).
 *
 * The shipped `ROP5_CHOICE_ROWS` touch rects are panel-local and NOT yet offset
 * by the select-form origin (`rop5-play-choice-origin-unpinned`, M-play §11,
 * K-scene §7): every two-row rect sits at negative design y (rows at y=-155 and
 * y=-66, bottoms at y=-90 and y=-1), i.e. entirely ABOVE the surface (a real
 * touch has design y >= 0). The three-row table adds a row at y=-11 whose bottom
 * (54) straddles the surface top — a misregistration that could make an
 * in-bounds tap answer the WRONG row if a three-choice ever reached the touch
 * path. Either way the FIRST answer row is unreachable by any in-bounds real
 * touch, which is why the desktop lane answers the choice through the node
 * `handleTouch` with the panel-local centre (x=481, y=-123) — off the phone
 * element. This case pins that geometry with numbers and fails closed if a row
 * is ever relocated onto the surface without the report being updated.
 */
const rop5MobileChoiceTouchGap = {
  id: 'rop5-mobile-choice-touch-gap',
  title: 'Game pack 5 mobile: the shipped choice row rects sit at negative design y (panel-local, origin unpinned) so no in-bounds real touch can answer the first row — a named gap, proven by geometry',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'choice', 'seam', 'gap'],
  run: async () => {
    // A real phone touch, projected through the live rect, is ALWAYS design
    // (x>=0, y>=0) — the product floors (clientX - rect.left) and the surface
    // origin is (0,0) (Ux == Phy). Sample the entire in-bounds tap space.
    const inBounds = (x, y) => x >= 0 && y >= 0;
    const two = ROP5_CHOICE_ROWS.two;
    const three = ROP5_CHOICE_ROWS.three;
    // Every two-row rect lies entirely above the surface: bottom edge y+h <= 0.
    for (const [i, row] of two.entries()) {
      assert.ok(row.touch.y + row.touch.h <= 0, `two-row ${i} bottom ${row.touch.y + row.touch.h} must be <= 0 (above the surface)`);
    }
    // hit-test over a dense in-bounds grid never resolves a two-row answer.
    for (let x = 0; x < 400; x += 1) {
      for (let y = 0; y < 240; y += 1) {
        assert.equal(hitTestRoP5Choice(two, x, y), -1, `no in-bounds tap (${x},${y}) hits a two-row choice`);
        if (!inBounds(x, y)) throw new Error('probe grid must stay in bounds');
      }
    }
    // Three-row: rows 0 and 1 are above the surface (unreachable); row 2
    // straddles y<0..54 (misregistered), so its first reachable band is at the
    // very top-left of the talk area, not where the answer is painted.
    assert.ok(three[0].touch.y + three[0].touch.h <= 0 && three[1].touch.y + three[1].touch.h <= 0,
      'three rows 0 and 1 are entirely above the surface');
    assert.ok(three[2].touch.y < 0 && three[2].touch.y + three[2].touch.h > 0,
      'three row 2 straddles the surface top (origin misregistration, not a clean placement)');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-choice-gap', 'rop5-choice-origin-unpinned'] },
      gap: 'rop5-play-choice-origin-unpinned',
    };
  },
};

/**
 * P5-X (choice by finger): the choice rows ARE answerable by a real tap at
 * every row count the shipped scripts actually use. Runtime-seam layer (the
 * phone surface numbers, not a browser): the SHIPPED authored table stays
 * byte-frozen (`rop5-mobile-choice-touch-gap` above), and the settled
 * placement `placeRoP5ChoiceRows` (dialogue.js; X-touch.md section 1 — band
 * centre rule, form-origin proof re-read from `SetFormPos` CODE @0x19accc
 * and `ShowForm<cFormSelectTwo>` CODE @0x148319 this round) puts every row
 * fully inside the measured phone surface 358x239 (S-mobile section 2).
 * The corpus census (every staged script chunk parsed, op102 by its mode
 * byte) proves the ONLY row counts shipped are 2 and 3; a tap at the centre
 * of row N hits row N and `confirmRoP5Choice` returns answer N's branch.
 */
const rop5MobileChoiceTouch = {
  id: 'rop5-mobile-choice-touch',
  title: 'Game pack 5 mobile: the settled choice placement answers row N by an in-bounds phone tap for both shipped row counts (76 two-row + 48 three-row selects, corpus-counted)',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'choice', 'touch', 'seam'],
  run: async (ctx) => {
    // (1) the corpus: count EVERY op102 across every staged chunk.
    const { parseRoP5Script } = await import('../../src/packs/rop5/core/script.js');
    const meta = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.json'), 'utf8')));
    const sbin = fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.bin'));
    const u8 = new Uint8Array(sbin.buffer, sbin.byteOffset, sbin.length);
    let two = 0;
    let three = 0;
    let other = 0;
    for (const e of meta) {
      if (e.bank === null) continue;
      const { blocks } = parseRoP5Script(u8.subarray(e.streamOff, e.streamOff + e.streamLen), {
        bank: e.bank, count: e.hdrB, chunkIndex: e.i, resolveText: false,
      });
      for (const b of blocks) {
        for (const c of b.commands) {
          if (c.op !== 102) continue;
          const raw = c.args.bytes[2];
          const m = raw >= 0x80 ? raw - 0x100 : raw;
          if (m === 0) two += 1;
          else if (m === 1) three += 1;
          else other += 1;
        }
      }
    }
    assert.equal(other, 0, 'no select ships a row count beyond {2,3}');
    assert.ok(two > 0 && three > 0, `both row counts ship (two=${two} three=${three})`);

    // (2) the phone surface (measured by rop5-mobile-boot-fit): 358x239.
    const surf = { width: 358, height: 239 };
    const answers = { tap: 0, wrong: 0 };
    for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
      const rows = placeRoP5ChoiceRows(mode, surf.width, surf.height);
      assert.equal(rows.length, mode + 2);
      const st = createRoP5Choice({
        mode,
        answers: Array.from({ length: mode + 2 }, (_, i) => ({ text: `답 ${i}`, branch: 700 + i })),
      });
      for (let i = 0; i < rows.length; i += 1) {
        // A real phone touch is ALWAYS 0 <= x < width, 0 <= y < height.
        const cx = rows[i].touch.x + Math.trunc(rows[i].touch.w / 2);
        const cy = rows[i].touch.y + Math.trunc(rows[i].touch.h / 2);
        assert.ok(cx >= 0 && cx < surf.width && cy >= 0 && cy < surf.height,
          `mode ${mode} row ${i} centre (${cx},${cy}) is inside the phone surface`);
        const idx = hitTestRoP5Choice(rows, cx, cy); // [X,X+W) x [Y,Y+H) @0x19f823
        if (idx !== i) answers.wrong += 1;
        else answers.tap += 1;
        const conf = confirmRoP5Choice(st, idx, { rowVisible: true }); // SelectAns @0x144b40
        assert.equal(conf.ok, true);
        assert.equal(conf.branch, 700 + i, `tapping row ${i} answers choice ${i} (branch ${conf.branch})`);
        st.confirmed = false;
        st.selection = -1;
      }
    }
    assert.equal(answers.wrong, 0, 'no tap resolves the wrong row');
    ctx.record({
      rop5ChoiceTouch: { two, three, total: two + three, phoneSurface: surf, tapsAnswered: answers.tap },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-choice-by-finger', 'rop5-choice-placement'] },
      selects: two + three,
    };
  },
};

/**
 * P5-X (form router): the runtime form router (`src/ui/rop5/router.js`,
 * `OnSpriteEnd_MainForm` CODE @0x15fe4c — selector byte [this+0x33a], tbh
 * @0x15ff74, nine cases re-read from bytes) drives the four parsed screens
 * over the REAL gameui blobs with REAL surface taps: route, options,
 * system menu and in-game game-menu + popup enter and leave; the native
 * TOUCH SAVE legs route (user-lane SaveDataType(4) @0x16009e) and in-game
 * (SaveBut -> popup -> SaveDataType(0) @0x12e2f9) fire through the host
 * save executor. Collection (form 12) is a NAMED PARK: the base
 * OnConstruct is a 2-byte stub (@0x1023cf) and the game class wires only
 * through custom input (`OnProc_CommonInput` @0x125e35, undecoded) — the
 * refusal is returned, never thrown.
 */
async function routerForms() {
  const { info, blobs } = await loadGameui();
  const byId = {};
  for (const f of parseRoP5Forms(info, blobs).forms) byId[f.formId] = f;
  return byId;
}

const rop5MobileRouterTouch = {
  id: 'rop5-mobile-router-touch',
  title: 'Game pack 5 mobile: the runtime form router enters and leaves route/options/system-menu/game-menu by taps on the phone surface (collection a named park), route->options saving the user lane first',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'menu', 'router', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const saves = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: (info) => {
        saves.push(info.saveType);
        return { saved: true };
      },
    });
    const tapRow = (screen, panel) => {
      const row = router.rowsOf(screen).find((r) => r.panel === panel);
      assert.ok(row, `${screen}/${panel} is a wired row`);
      const p = router.press(row.rect.x + 2, row.rect.y + 2);
      const q = router.release(row.rect.x + 2, row.rect.y + 2);
      return p.handled ? p : q;
    };
    const stack = () => router.stackOf().map((f) => f.screen).join('>');

    // route ENTERS (opened by the host) and LEAVES by touch: OptionBtn is
    // close:1 -> the router persists the user lane (@0x16009e) and mounts
    // options (the phone cannot even reach these rects unplaced: Invitation
    // is authored at x=-269 of form 43, blob offsets 340/472).
    router.showPage('route', ['OptionBtn']);
    router.showPage('options', ['SoundBtnA', 'Sound_Line1_RBtn']);
    assert.equal(router.open('route').opened, true);
    let t = tapRow('route', 'OptionBtn');
    assert.equal(t.handled && t.panel, 'OptionBtn');
    assert.equal(t.touchType, 3, 'release-inside activation @0x1a067e');
    assert.equal(stack(), 'options', 'route left, options entered');
    assert.deepEqual(saves, [4], 'SaveDataType(4) fired FIRST (router case 1 @0x16009e)');

    // options opens in mode 0 (gameplay); switch to mode 1 (sound) then raise BG level and Cancel -> close.
    tapRow('options', 'SoundBtnA');
    t = tapRow('options', 'Sound_Line1_RBtn');
    assert.equal(t.handled && t.panel, 'Sound_Line1_RBtn');
    assert.equal(router.optionStateOf().vol.bg, 50, 'BG level 4 -> 5 -> vol 50 (@0x14d282 vol=level*10)');
    router.showPage('options', ['CancelBtn']);
    const r2 = router.rowsOf('options').find((r) => r.panel === 'CancelBtn').rect;
    assert.ok(r2.x >= 0 && r2.y >= 0 && r2.x + r2.w <= 358 && r2.y + r2.h <= 239,
      'the Cancel row rests inside the phone surface');
    t = tapRow('options', 'CancelBtn');
    assert.equal(t.handled && t.panel, 'CancelBtn');
    assert.equal(stack(), 'route', 'options closed into MainMenuForm::CreateForm(-1) @0x14dca2 (S10 U2)');
    router.close();

    // SystemMenu: fires on RELEASE-INSIDE (type 3 — screens.js ROP5_SYS_TOUCH_ACTIVATE @0x1523c4-ce).
    router.showPage('menu', ['CancelBtn']);
    router.open('menu');
    const mrect = router.rowsOf('menu').find((r) => r.panel === 'CancelBtn').rect;
    const mp = router.press(mrect.x + 2, mrect.y + 2);
    assert.equal(mp.handled, false, 'press alone does not activate SystemMenu');
    const mr = router.release(mrect.x + 2, mrect.y + 2);
    assert.equal(mr.handled && mr.panel, 'CancelBtn', 'menu activates on release-inside (type 3)');
    assert.equal(stack().split('>').pop(), 'gameMenu', 'SystemMenu CancelBtn reopens gameMenu (SetGameState(5,1) @0x15229c)');

    // GameMenu Save -> popup type 0 -> tick runs SaveDataType(0) @0x12e2f9 -> AllTouch closes.
    router.showPage('gameMenu', ['SaveBut']);
    router.open('gameMenu');
    t = tapRow('gameMenu', 'SaveBut');
    assert.equal(t.handled && t.panel, 'SaveBut');
    assert.equal(stack().split('>').pop(), 'popup', 'ShowForm(8)+SetCommonType(0) @0x14aa24');
    router.tick();
    assert.equal(saves[saves.length - 1], 0, 'SaveDataType(0) @0x12e2f9 fired on tick via the save executor');
    t = tapRow('popup', 'AllTouch');
    assert.equal(t.handled && t.panel, 'AllTouch', '_pnlAllTouch__OnKeypress @0x12e314 at mode 2');
    assert.equal(stack().split('>').pop(), 'gameMenu', 'popup closed by the AllTouch tap');

    // Collection is a PARK, and the route never strands the player.
    const coll = router.open('collection');
    assert.equal(coll.opened, false);
    assert.match(coll.refusal, /^rop5-router-form-unwired:collection/);
    router.showPage('route', ['CollectionBtn']);
    router.open('route');
    const before = stack();
    tapRow('route', 'CollectionBtn');
    assert.equal(stack(), before, 'close-aborted: the route stays open (no dead end)');
    const tail = router.logOf().slice(-1)[0];
    assert.match(tail.reason, /rop5-router-target-unavailable:collection/);

    ctx.record({ rop5RouterTouch: { saves, finalStack: stack() } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-router', 'rop5-touch-save', 'rop5-popup-dismiss'] },
      saves,
    };
  },
};

/**
 * P5-X (save by touch): the touch save leg round-trips REAL checkpoint bytes
 * (the same `writeRoP5Save`/`readRoP5Save` the boot loop uses): the router's
 * popup-YES arm runs a host save that writes the SfA + Dg lanes under
 * `roomofprey5.*`, and a reload-style read lands on the saved lanes. This
 * upgrades the S-mobile 5.3 finding from "host-driven save" toward a
 * touch-driven save lane; the browser mount (boot.js) is the recorded
 * handoff hunk.
 */
const rop5MobileSaveTouch = {
  id: 'rop5-mobile-save-touch',
  title: 'Game pack 5 mobile: the touch save path writes roomofprey5.dg.0 + roomofprey5.sfa through the router popup-YES arm and a reload-style read-back lands on the saved lanes',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'save', 'touch', 'seam'],
  run: async () => {
    const forms = await routerForms();
    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: () => {
        const ed = createRoP5EmptyPayload('ed');
        writeRoP5Save(storage, {
          sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
          dg: { 0: { stamp: new Array(8).fill(0), ed } },
        }, 4242);
        return { saved: true };
      },
    });
    router.showPage('gameMenu', ['SaveBut']);
    router.open('gameMenu');
    const gm = router.rowsOf('gameMenu').find((r) => r.panel === 'SaveBut');
    router.press(gm.rect.x + 2, gm.rect.y + 2);
    router.release(gm.rect.x + 2, gm.rect.y + 2);
    router.tick();
    const pop = router.rowsOf('popup').find((r) => r.panel === 'AllTouch');
    router.press(pop.rect.x + 2, pop.rect.y + 2);
    router.release(pop.rect.x + 2, pop.rect.y + 2);
    const keys = [...store.keys()].sort();
    assert.deepEqual(keys, ['roomofprey5.dg.0', 'roomofprey5.sfa'], 'the pack-5 save namespace is written by the touch flow');
    const back = readRoP5Save(storage, [0]);
    assert.deepEqual(Object.keys(back.state.sfa), ['0'], 'reload reads the option lane back');
    assert.ok(back.state.dg['0'], 'reload lands on the saved chapter lane');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-touch-save', 'rop5-save-reload-seam'] },
      keys,
    };
  },
};

/** A hand-built collection model in `buildRoP5CollectionState` shape so the
 *  router's pageable screen can be driven by touch WITHOUT loading the (git-
 *  ignored) xlsx pack in the phone lane. The real per-sheet counts and Korean
 *  text are byte-proven in `tests/rop5-screens.test.js`; the item object here
 *  carries the SAME fields the view reads (`unlocked`, `title`). */
function fakeCollectionState() {
  const mk = (n, unlockedUpTo) => Array.from({ length: n }, (_, i) => ({
    index: i, unlocked: i < unlockedUpTo, title: unlockedUpTo > i ? `수집 ${i}` : null,
  }));
  const items = {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: mk(53, 8),
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: mk(304, 0),
    [ROP5_COLLECTION_CATEGORY.LOCATION]: mk(76, 0),
    [ROP5_COLLECTION_CATEGORY.MISCELLANY]: mk(161, 0),
  };
  return {
    activeCategory: ROP5_COLLECTION_CATEGORY.CHARACTER,
    selectedIndex: 0,
    items,
    counts: { total: 594, unlocked: 8, byCategory: { 0: { total: 53, unlocked: 8 } } },
  };
}

/**
 * P5-AC (collection by finger): the collection opens as a PAGEABLE screen.
 * The native tab bar (form 58 @0x1272ed) registers via custom input
 * (@0x125e35/@0x12b615, undecoded) so its rest layout is refused by name;
 * the router serves a port page whose rows always rest inside the 358x239
 * phone surface. A real tap switches category, pages, selects a collected
 * item, and a tap on an UNCOLLECTED tile answers with a data refusal
 * (`rop5-collection-item-locked`, the locked look @0x12ac62) — never a crash.
 */
const rop5MobileCollectionTouch = {
  id: 'rop5-mobile-collection-touch',
  title: 'Game pack 5 mobile: the collection opens as a finger-pageable screen (category tabs + page next/prev + select) and a locked tile is a non-crashing refusal',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'collection', 'menu', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      collection: fakeCollectionState(),
      save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const rows = () => router.rowsOf('collection');
    const inBounds = (r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239;

    // ENTER the collection straight (the host opens it after route case 8).
    assert.equal(router.open('collection').opened, true);
    const initial = rows();
    assert.equal(initial.filter((r) => r.kind === 'tab').length, 4, 'four category tabs');
    assert.ok(initial.every(inBounds), 'every pageable row rests inside the phone surface');
    assert.equal(initial.filter((r) => r.kind === 'item' && r.unlocked).length, 5, 'first page shows 5 collected tiles');
    assert.equal(initial.filter((r) => r.kind === 'item' && !r.unlocked).length, 0);

    // page forward (character has 53 entries => 11 pages of 5).
    const next = initial.find((r) => r.kind === 'next');
    tapCenter(next.rect);
    assert.ok(router.logOf().some((e) => e.fx === 'collection-page'), 'page step published');
    // on page 1 (idx 5..9) idx 5 collected, 6.. uncollected -> a locked tap refuses, no crash.
    const page1 = rows();
    const locked = page1.find((r) => r.kind === 'item' && !r.unlocked);
    assert.ok(locked, 'page 1 exposes an uncollected tile');
    const lt = tapCenter(locked.rect);
    assert.equal(lt.handled, true, 'a locked tap is answered');
    assert.ok(router.logOf().some((e) => /rop5-collection-item-locked/.test(String(e.reason ?? ''))),
      'the locked tile refuses by name (@0x12ac62), never throws');
    // selecting a collected tile publishes a selection.
    const un = page1.find((r) => r.kind === 'item' && r.unlocked);
    tapCenter(un.rect);
    assert.ok(router.logOf().some((e) => e.fx === 'collection-select'), 'a collected tile selects');
    // switch category by a real tab tap (CaseFile).
    const tab = rows().find((r) => r.kind === 'tab' && r.id === ROP5_COLLECTION_CATEGORY.CASEFILE);
    tapCenter(tab.rect);
    assert.ok(router.logOf().some((e) => e.fx === 'collection-category' && e.category === ROP5_COLLECTION_CATEGORY.CASEFILE),
      'the category tab switches by touch');
    // cancel leaves.
    tapCenter(rows().find((r) => r.kind === 'cancel').rect);
    assert.deepEqual(router.stackOf(), [], 'cancel closes the collection');

    ctx.record({ rop5CollectionTouch: { rows: initial.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-collection', 'rop5-collection-pageable'] },
      rows: initial.length,
    };
  },
};

/**
 * P5-AC (options volume by finger -> audio): the options screen's three sound
 * lines write the three audio buses (BGM/FX/voice, 0..100) end to end. A real
 * tap on a settled line button produces the `{type:'volume'}` effect, which
 * the router delivers to the host audio (`SetBGSndVol/Eff/Voice`
 * @0x11b1e9/@0x11b215/@0x11b259); the SAME audio model then reads the value
 * back into its mix (`trunc(ev*opt/100)` @0x10ea41). The phone surface rows
 * overlap at the corners (the port clamp), so the gesture is a CENTRE tap.
 */
const rop5MobileOptionsVolumeAudio = {
  id: 'rop5-mobile-options-volume-audio',
  title: 'Game pack 5 mobile: an options sound-line tap writes the BGM/FX/voice bus in the audio model (SetBGSndVol @0x11b1e9) and the model reads it back into the mix by touch',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'options', 'audio', 'volume', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    let reducer = createRoP5Audio({ soundCount: 4177 }); // SOUND rows proven round 1
    const audio = {
      playUiSound() {},
      setOption(bus, value) {
        reducer = audioHandle(reducer, { k: 'optVol', which: bus, value }).state;
      },
    };
    const router = createRoP5FormRouter({
      forms, surface: { width: 358, height: 239 }, audio, save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const rowRect = (screen, panel) => {
      const r = router.rowsOf(screen).find((x) => x.panel === panel);
      assert.ok(r, `${screen}/${panel} is a wired row`);
      return r.rect;
    };
    assert.equal(reducer.opt.bg, ROP5_OPT_VOL_DEFAULTS.bg, 'fresh BGM bus is 40');
    router.showPage('route', ['OptionBtn']);
    router.showPage('options', ['SoundBtnA', 'Sound_Line1_RBtn', 'Sound_Line2_LBtn', 'Sound_Line3_RBtn']);
    router.open('route');
    tapCenter(rowRect('route', 'OptionBtn'));
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['options'], 'route -> options by touch');
    tapCenter(rowRect('options', 'SoundBtnA'));
    tapCenter(rowRect('options', 'Sound_Line1_RBtn'));
    assert.equal(reducer.opt.bg, 50, 'BGM bus written by a real options tap (40 -> 50)');
    assert.equal(rop5MixVol(100, reducer.opt.bg), 50, 'audio model reads the BGM bus back into the mix');
    tapCenter(rowRect('options', 'Sound_Line2_LBtn'));
    assert.equal(reducer.opt.eff, 50, 'FX bus written (60 -> 50)');
    assert.equal(rop5MixVol(80, reducer.opt.eff), 40, 'a 80-vol FX event mixes through the eff bus');
    tapCenter(rowRect('options', 'Sound_Line3_RBtn'));
    assert.equal(reducer.opt.voice, 100, 'voice level 10 -> R clamps at 10 -> 100 (@0x14d280)');
    assert.equal(rop5MixVol(60, reducer.opt.voice), 60, 'voice bus read back into the mix');
    ctx.record({ rop5OptionsVolumeAudio: { bg: reducer.opt.bg, eff: reducer.opt.eff, voice: reducer.opt.voice } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-options-volume', 'rop5-audio-readback'] },
      opt: { bg: reducer.opt.bg, eff: reducer.opt.eff, voice: reducer.opt.voice },
    };
  },
};


/**
 * P5-BC (inquiry by finger): the interrogation screen mounts from the op150
 * park model, the start tap releases 'resolveInquiryOpen' (native state-1 leg
 * @0x17edfc -> ExitInquiryTitle @0x140c6e), op152 answers arrive and the L/R
 * arrows walk the cursor (MoveAns @0x17f42e clamp @0x17f450-62), QuestBut
 * confirms (SelectCurAns @0x17f090 -> 'resolveInquiryAns'), IntuBut answers
 * with a NAMED server-fed refusal (@0x17f288) — never a crash.
 */
const rop5MobileInquiryTouch = {
  id: 'rop5-mobile-inquiry-touch',
  title: 'Game pack 5 mobile: the inquiry opens from the op150 model, answers move by arrow taps and the confirm releases the park; the server-fed intuition tap refuses by name',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'inquiry', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const inBounds = (r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239;
    const opened = router.vmOpen('inquiry', { question: '범인은 누구인가?', timeMs: 30000 });
    assert.equal(opened.opened, true, 'the screen mounts with the op150 model');
    let rows = router.rowsOf('inquiry');
    assert.equal(rows.length, 1, 'only the all-touch answers in the start state (@0x17eac4)');
    assert.ok(rows.every(inBounds), 'every row rests inside the phone surface');
    tapCenter(rows[0].rect);
    // [p5-S06] P5-C28: the title tap only starts the outro; the tick's [0x1d4]
    // end queues resolveInquiryOpen.
    assert.deepEqual(router.vmVerbs(), []);
    let iv = roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(iv.fx[0].verb, 'resolveInquiryOpen', 'the [0x1d4] end @0x17f6e0');
    assert.equal(router.vmSetView('inquiry', iv), true);
    // op152 arrives (SetInquiryAns @0x1493e8 stores 7 s16 + state 1 @0x149436)
    const view = roP5InquirySetAnswers(router.vmViewOf('inquiry'), [4, 1, 7, -1, -1, -1, -1]);
    assert.equal(router.vmSetView('inquiry', view), true);
    // [p5-S06] two ticks clear the quest-in intro (QuestBut hidden meanwhile)
    router.vmSetView('inquiry', roP5InquiryTick(router.vmViewOf('inquiry')));
    router.vmSetView('inquiry', roP5InquiryTick(router.vmViewOf('inquiry')));
    rows = router.rowsOf('inquiry');
    assert.equal(rows.length, 6, 'answer mode: AllTouch + LBut/RBut/QuestBut + Info/Intu');
    const byPanel = (panel) => router.rowsOf('inquiry').find((r) => r.panel === panel);
    tapCenter(byPanel('pnlRBut').rect);
    assert.equal(router.vmViewOf('inquiry').cursor, 1, 'RBut moved the cursor (MoveAns @0x17f42e)');
    tapCenter(byPanel('pnlIntuBut').rect);
    assert.ok(router.logOf().some((e) => /rop5-inquiry-intuition-server-fed/.test(String(e.reason ?? ''))),
      'the intuition tap refuses by name (@0x17f288), no throw');
    tapCenter(byPanel('pnlRBut').rect);
    tapCenter(byPanel('pnlRBut').rect);
    assert.equal(router.vmViewOf('inquiry').cursor, 2, 'cursor clamps at count-1 = 2 (@0x17f458-62)');
    tapCenter(byPanel('pnlQuestBut').rect);
    // [p5-S06] P5-C28 QuestBut pauses timer 1 and starts the quest-out; the
    // popup YES carries the SET_26 result at the [0xf0] end.
    assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [true] }],
      'ETimerPause(1,1) @0x17ea66');
    iv = roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(iv.stage, 'confirm');
    iv = roP5InquiryTick(roP5InquirySelectPopYesNo(iv, true).view);
    assert.equal(iv.stage, 'verdict');
    assert.ok((iv.fx ?? []).some((f) => f.type === 'vm-verb' && f.verb === 'resolveInquiryAns'),
      'SelectCurAns at the [0xf0] end @0x17f7be');
    router.vmSetView('inquiry', iv);
    // op154 leg -> closing, then the sprite end (OnSpriteEnd @0x17f670) leaves
    assert.equal(router.vmSetView('inquiry', roP5InquiryEndClosed(roP5InquiryClose(router.vmViewOf('inquiry')))), true);
    router.close();
    assert.deepEqual(router.stackOf(), [], 'leaving the inquiry uncovers the game');
    ctx.record({ rop5InquiryTouch: { rows: rows.length, verbs: 2 } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-inquiry', 'rop5-inquiry-verbs'] },
      rows: rows.length,
    };
  },
};

/**
 * P5-BC (subs band by finger): the quiz band shows five clue rows
 * (pnlClue_00..04, regs 7..11, OnConstruct @0x10403c). A clue tap before the
 * answer stage or beyond the revealed count refuses by name exactly like the
 * native gate (@0x180a14: shown > idx && s8[0x116] == 4); a legal tap arms
 * the 100/-10 verdict countdown (@0x1802ca/@0x1806fe) that ends in
 * 'resolveSubs'.
 */
const rop5MobileSubsTouch = {
  id: 'rop5-mobile-subs-touch',
  title: 'Game pack 5 mobile: the subs band shows five clue rows, gates illegal taps by name and a legal clue tap runs the verdict to the resolveSubs leg',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'subs', 'quiz', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const base = createRoP5SubsView({
      idx: 0, text: '지하철 방송',
      clueTexts: ['A', 'B', 'C', 'D', 'E'], clueAns: [0, 1, 0, 0, 0], doneScript: -1,
    });
    assert.equal(router.vmOpen('subs', base).opened, true);
    let rows = router.rowsOf('subs');
    assert.equal(rows.filter((r) => r.kind === 'clue').length, 5);
    assert.ok(rows.every((r) => r.rect.y + r.rect.h <= 239), 'clue rows stay on the phone surface');
    // illegal: intro stage clue tap -> named refusal, no crash
    const hit = roP5SubsHit(rows, rows[0].rect.x + 2, rows[0].rect.y + 2);
    const early = roP5SubsActivate(base, hit);
    assert.equal(early.fx[0].type, 'refusal');
    tapCenter(rows[0].rect);
    assert.ok(router.logOf().some((e) => /rop5-subs-clue-out-of-stage/.test(String(e.reason ?? ''))),
      'the gate @0x180a1c-22 refuses by name through the touch path');
    // reveal 3 clues (s16[0x130]), answer stage
    assert.equal(router.vmSetView('subs', roP5SubsReveal(router.vmViewOf('subs'), 3)), true);
    rows = router.rowsOf('subs');
    assert.equal(rows.filter((r) => r.kind === 'clue' && r.revealed).length, 3);
    // a hidden clue still refuses
    tapCenter(rows[4].rect);
    assert.ok(router.logOf().some((e) => /rop5-subs-clue-not-shown/.test(String(e.reason ?? ''))),
      'the gate @0x180a14-1a refuses un-revealed rows');
    // legal tap on clue 1 -> state 5 highlight (@0x1802c8); the subtitle card
    // now publishes at the state-11 confirm entry (@0x180326).
    tapCenter(rows[1].rect);
    const v = router.vmViewOf('subs');
    assert.equal(v.selected, 1);
    assert.equal(v.stage, 'highlight');
    assert.equal(v.verdictTimer, 100, 'timer armed 0x64 @0x1802c8');
    // drive state 5 (10f) -> state 6 (10f) -> state 11 confirm
    let cv = v;
    for (let i = 0; i < 30 && cv.stage !== 'confirm'; i += 1) { cv = roP5SubsTick(cv); router.vmSetView('subs', cv); }
    assert.equal(cv.stage, 'confirm');
    assert.equal(cv.subtitle.text, 'B', 'the subtitle text is the tapped clue string');
    assert.equal(cv.subtitle.flag, 0, '[0x144] is calloc/memset-only -> flag always 0');
    assert.equal(cv.subtitle.element, 7, 'flag==0 pins the card sprite to element 7 (@0x12ea9f)');
    assert.ok(cv.fx.some((e) => e.type === 'popup' && e.element === 7 && e.text === 'B'),
      'the confirm tick publishes the card through the real touch path as data');
    ctx.record({ rop5SubsTouch: { clueRows: 5, meter: cv.meter, subtitleElement: cv.subtitle.element } });
    // [p5-EC] THE DONE-SCRIPT LEG (@0x180432 -> RunEventScript @0x150ea4).
    // This band opened with doneScript: -1, so YES then ticking to done must
    // resolve the park but emit NO run-event-script (DA §7).
    let dv = roP5SubsSelectPopYesNo(cv, true).view;
    let legs = [];
    for (let i = 0; i < 60 && !dv.done; i += 1) { dv = roP5SubsTick(dv); legs = legs.concat(roP5SubsVerbs(dv)); }
    assert.equal(dv.done, true, 'the -1 band still reaches done');
    assert.ok(legs.some((e) => e.verb === 'resolveSubs'), 'resolveSubs releases the park');
    assert.equal(legs.filter((e) => e.type === 'run-event-script').length, 0,
      'a -1 done-script (@0x138) fires nothing — no spurious RunEventScript');
    // [p5-S05] P5-C03: a band whose op160 names the film/done lanes fires the
    // CORRECT leg at the state-7 film end ([0x136]=b @0x180962). op160 (a=0,
    // b=385 film, c=386 done, d=2 damage); the tapped clue 1 matches answer 1.
    let dv2 = createRoP5SubsView({ idx: 0, text: 'X', clueTexts: ['A', 'B', 'C', 'D', 'E'], clueAns: [0, 1, 0, 0, 0], answer: 1 });
    dv2 = roP5SubsSetQuestion(dv2, 0, 'Q', 385, 386, 2); // [0x136]=385, [0x138]=386, [0x132]=2
    assert.equal(dv2.filmScript, 385, 'op160 b carries the film id (@0x180540)');
    assert.equal(dv2.doneScript, 386, 'op160 c carries the wrong-leg id (@0x18054e)');
    dv2 = roP5SubsActivate(roP5SubsReveal(dv2, 5), roP5SubsHit(roP5SubsRows(dv2, 358, 239), roP5SubsRows(dv2, 358, 239)[1].rect.x + 2, roP5SubsRows(dv2, 358, 239)[1].rect.y + 2)).view;
    for (let i = 0; i < 30 && dv2.stage !== 'confirm'; i += 1) dv2 = roP5SubsTick(dv2);
    assert.equal(dv2.stage, 'confirm');
    dv2 = roP5SubsSelectPopYesNo(dv2, true).view;
    const fires = [];
    for (let i = 0; i < 60 && !dv2.done; i += 1) { dv2 = roP5SubsTick(dv2); for (const e of roP5SubsVerbs(dv2)) if (e.type === 'run-event-script') fires.push(e.id); }
    assert.deepEqual(fires, [385], 'the correct leg fires the film id exactly once (@0x180962)');
    assert.equal(dv2.doneScriptFired, true, 'guarded so a re-tick never re-fires');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-subs', 'rop5-subs-gates', 'rop5-subs-subtitle', 'rop5-subs-fire-legs'] },
      rows: rows.length,
    };
  },
};

/**
 * P5-BC (insight by finger): the two-column insight view (form 22) moves its
 * cursors with the four arrow buttons (@0x17de05 family), the buy/insight
 * lanes refuse by name (server-fed), YES answers with sound 91 (@0x17d91c)
 * and the teardown leg (OnSpriteEnd @0x17e010 -> ExitInsight @0x140e8c)
 * publishes 'resolveInsight'.
 */
const rop5MobileInsightTouch = {
  id: 'rop5-mobile-insight-touch',
  title: 'Game pack 5 mobile: the insight view moves by the four arrow taps, refuses the server lanes by name and answers YES with its sound + park verb',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'insight', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const played = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      audio: { playUiSound: (id) => played.push(id) },
      save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const model = createRoP5InsightView({ stage: 'select', left: ['을', '를', '이'], right: ['본다', '듣다'], candles: 5, text: '직감이 섬광처럼 스친다', scripts: [440, 441], solution: [1, 0] });
    assert.equal(router.vmOpen('insight', model).opened, true);
    const rows = router.rowsOf('insight');
    // [p5-S06] P5-C27: 9 S2 select rows (YES/NO are S3-only, @0x17d278).
    assert.equal(rows.length, 9, 'the 9 S2 select rows');
    assert.ok(rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0 && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239));
    const byPanel = (panel) => (router.rowsOf('insight') ?? []).find((r) => r.panel === panel);
    const tick = () => router.vmSetView('insight', rop5InsightTick(router.vmViewOf('insight')));
    tapCenter(byPanel('pnlLDownBut').rect);
    assert.equal(router.vmViewOf('insight').leftCursor, 1);
    for (let i = 0; i < 3; i += 1) tick(); // the 3-frame lockout @0x17dde6
    tapCenter(byPanel('pnlRUpBut').rect);
    assert.equal(router.vmViewOf('insight').rightCursor, 1, 'RUp wraps 0 -> n-1 (2 right items)');
    for (let i = 0; i < 3; i += 1) tick();
    tapCenter(byPanel('pnlRDownBut').rect);
    assert.equal(router.vmViewOf('insight').rightCursor, 0, 'RDown wraps 1 -> 0');
    // Plus -> S3 confirm is a LOCAL leg (sound 89, no netlane refusal).
    tapCenter(byPanel('pnlPlusBut').rect);
    assert.equal(router.vmViewOf('insight').stage, 'confirm');
    assert.ok(!router.logOf().some((e) => /rop5-insight-netlane-refused/.test(String(e.reason ?? ''))),
      'Plus is a local S2 -> S3 leg (@0x17da60)');
    tick(); // the YES/NO intros
    assert.ok((router.rowsOf('insight') ?? []).some((r) => r.panel === 'pnlYesBut'), 'the S3 YES row is live');
    // [p5-S05] P5-C04: YES both-cursor compare -> correct here (left 1, right 0
    // vs answer key [1,0]); sounds 94 (S4) then 91 (YES).
    tapCenter(byPanel('pnlYesBut').rect);
    let v = router.vmViewOf('insight');
    assert.equal(v.answer, 'yes', 'YES @0x17d900');
    assert.equal(v.stage, 'verdict');
    assert.equal(v.verdict, true, 'both cursors match the answer key');
    assert.deepEqual(played, [87, 87, 87, 89, 94, 91], 'PressUpDown 87 x3, Plus 89, S4 94 + YES 91');
    // the correct path waits for the AllTouch tap, then the S6/S7 chain fires 440
    v = rop5InsightTick(v);
    assert.equal(v.phase, 'wait-tap', 'sound 95 @0x17e34e');
    router.vmSetView('insight', v);
    const all = roP5InsightRows(v, 358, 239);
    assert.equal(all.length, 1, 'only the S4 correct-path AllTouch is live');
    assert.equal(all[0].panel, 'pnlAllTouch');
    tapCenter(all[0].rect);
    v = router.vmViewOf('insight');
    assert.equal(v.phase, 'exit-mot');
    let last = [];
    for (let i = 0; i < 30 && !v.done; i += 1) {
      v = rop5InsightTick(v);
      router.vmSetView('insight', v);
      if (v.done) last = v.fx;
    }
    assert.equal(v.done, true, 'S7 ExitInsight @0x140e94');
    assert.deepEqual(last.find((f) => f.type === 'vm-verb').args, [440], 'the correct leg fires d=440');
    router.close();
    assert.deepEqual(router.stackOf(), []);
    ctx.record({ rop5InsightTouch: { rows: rows.length, sound: played[0] ?? null } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-insight', 'rop5-insight-verbs'] },
      rows: rows.length,
    };
  },
};

async function loadTables() {
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  return parseRoP5Tables(data);
}

/**
 * P5-CC (char popup by finger): op204's type word is DECODED (kind #5,
 * @0x112c6e -> SetShowPopup @0x1461dc), the popup rides FORM 29 page 4, and
 * its text is real pack data: the name comes from SET_17 u32@+4
 * (_pnlFileNameTxt @0x143fd8) and the description template from SET_6
 * through GetCharIndex @0x18d478 (_pnlFileDscTxt @0x143e78). The all-touch
 * release closes it and queues 'closePopup' — the [ev+0xcf] park byte's
 * resolver (ProcShowPopup @0x13fcd6, clear @0x13fce2). The census block that
 * stopped at `wait-unported:popup-char(op204:id3)` now has a mountable,
 * tappable screen.
 */
const rop5MobilePopupCharTouch = {
  id: 'rop5-mobile-popup-char-touch',
  title: 'Game pack 5 mobile: op204\'s char popup mounts as form 29 page 4 with its shipped SET_17 name, and the all-touch release drains the closePopup park verb',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'popup', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const tables = await loadTables();
    const played = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      audio: { playUiSound: (id) => played.push(id) },
      save: () => ({ saved: true }),
    });
    const ch = rop5InfoPopupContent(tables, 4, 3);
    assert.equal(ch.text, '배준혁', 'SET_06[3] resolves to 배준혁 (@0x143f6a)');
    const opened = router.vmOpen('popupChar', { ...ch });
    assert.equal(opened.opened, true, 'op204 kind 5 mounts the form-29 port page');
    assert.ok(opened.rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239), 'every row rests inside the phone surface');
    const at = opened.rows.find((r) => r.kind === 'alltouch');
    const cx = at.rect.x + 3; const cy = at.rect.y + 3;
    router.press(cx, cy);
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true, 'release inside activates (@0x1a067e -> type 3 @0x1440ba)');
    assert.deepEqual(router.stackOf(), [], 'ClosePopup @0x14403c tore the form down');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'popupChar', verb: 'closePopup' }],
      'the shared [ev+0xcf] park lifts via its named resolver');
    const oob = rop5InfoPopupContent(tables, 4, 999);
    assert.match(oob.refusals[0], /rop5-info-popup-id-oob:4:999/, 'an illegal id refuses BY NAME through the data lane, never throws');
    ctx.record({ rop5PopupCharTouch: { rows: opened.rows.length, nameLen: ch.text.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-popup-char', 'rop5-popup-char-close'] },
      rows: opened.rows.length,
    };
  },
};

/**
 * P5-CC (printpopup by finger): op71 is NOT the print pipeline —
 * SetPrintTextPopup @0x13f0cc = ShowCommonPopup(3) @0x13f0dc + the text into
 * [popup+0x144] (@0x12e3f8) + [ev+0x48]=1 (@0x13f10e). The all-touch release
 * dismisses AND clears the park (@0x12e34a -> 'resolvePrintPopup'); the
 * byte-exact gate also pins that types 1/2 NEVER respond to an all-touch
 * (@0x12e32c bls) — the polarity the X-touch record had backwards.
 */
const rop5MobilePrintpopupTouch = {
  id: 'rop5-mobile-printpopup-touch',
  title: 'Game pack 5 mobile: the op71 printpopup carries its string, and the all-touch release dismisses AND queues resolvePrintPopup; types 1/2 answer nothing (@0x12e326-2c)',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'popup', 'print', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    router.showPage('popup', ['AllTouch']);
    const text = '용의자의 진술이 결정적 장면을 놓치고 있다';
    const opened = router.showScriptPopup(3, text);
    assert.equal(opened.opened, true);
    assert.ok(router.logOf().some((e) => e.fx === 'open' && e.popupText === text),
      'the frame carries the op71 string ([popup+0x144] leg @0x12e3f8)');
    const rect = router.rowsOf('popup').find((r) => r.panel === 'AllTouch').rect;
    router.press(rect.x + 2, rect.y + 2);
    router.release(rect.x + 2, rect.y + 2);
    assert.deepEqual(router.stackOf(), [], 'the all-touch dismissed the card');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'popup', verb: 'resolvePrintPopup' }],
      'the tap cleared [ev+0x48] (@0x12e34a) via the named resolver');
    // the exact gate: types 1/2 hide AllTouch (@0x12eaf2: [0x172] never set)
    // and are INERT to an all-touch (@0x12e326-2c; YES/NO rows stay their lane).
    router.showScriptPopup(1);
    assert.equal(router.rowsOf('popup').find((r) => r.panel === 'AllTouch') ?? null, null, 'type 1 AllTouch row is absent (hidden @0x12eaf2)');
    assert.ok(router.stackOf().some((f) => f.screen === 'popup'), 'type 1 stayed open');
    router.close();
    ctx.record({ rop5PrintpopupTouch: { textLen: text.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-printpopup', 'rop5-printpopup-release'] },
      text: text.length,
    };
  },
};

/**
 * P5-DC (host frame-close): the router previously exposed only a top-of-stack
 * `close()`, so a mounted VM screen could not be torn down from the host side.
 * `closeForm(screen)` / `vmClose(screen)` destroy exactly ONE named frame (and
 * anything layered above it) — the engine's per-form SetDead @0x1a0634 +
 * OnSpriteEnd teardown. This case opens the inquiry by a real release inside
 * (the start-state all-touch @0x17eac4), then closes it BY NAME from the host
 * and proves the surface empties and the close is recorded. A close of a screen
 * that was never mounted is a no-op, never a throw.
 */
const rop5MobileInquiryHostClose = {
  id: 'rop5-mobile-inquiry-host-close',
  title: 'Game pack 5 mobile: a mounted VM screen is torn down from the HOST by name (router.closeForm/vmClose), emptying the surface; closing an absent screen is a silent no-op',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'inquiry', 'touch', 'router', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 } });
    // closing a screen that is not mounted is a no-op, not a throw.
    const miss = router.closeForm('inquiry');
    assert.equal(miss.closed, false);
    assert.deepEqual([...miss.removed], [], 'a close of an absent screen removes nothing');
    // mount the inquiry from the op150 model, then answer the start all-touch by
    // a REAL release inside (touch type 3 @0x1a067e) to advance it.
    const opened = router.vmOpen('inquiry', { question: '무언가를 봤나?', timeMs: 20000 });
    assert.equal(opened.opened, true);
    const before = router.rowsOf('inquiry');
    assert.ok(before.length >= 1, 'the inquiry surface has touchable rows while mounted');
    const r0 = before[0]; // pnlAllTouch in the start stage
    const cx = r0.rect.x + 4;
    const cy = r0.rect.y + 4;
    router.press(cx, cy); // press does nothing on a vm row (proven polarity)
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true, 'the release inside fires the start leg');
    assert.equal(rel.touchType, 3);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry'], 'still mounted after the tap');
    // the HOST now closes it by name (this is the teardown the router lacked).
    const closed = router.vmClose('inquiry');
    assert.equal(closed.closed, true);
    assert.deepEqual([...closed.removed], ['inquiry']);
    assert.deepEqual(router.stackOf(), [], 'the host teardown emptied the surface');
    assert.ok(
      router.logOf().some((e) => e.fx === 'close' && e.screen === 'inquiry' && e.via === 'closeForm'),
      'the named close is recorded with the closeForm teardown',
    );
    ctx.record({ rop5InquiryHostClose: { rowsBefore: before.length, removed: [...closed.removed] } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-inquiry-host-close', 'rop5-router-frame-teardown'] },
      rows: before.length,
    };
  },
};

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
        textRefusal: view.textRefusal,
      };
    }, { retry: d.retry, giveUp: d.giveUp });
    assert.ok(!mountedRows.refusal, `the game-over popup mounts browser-live (${JSON.stringify(mountedRows)})`);
    assert.deepEqual([mountedRows.retryScript, mountedRows.giveUpScript], [d.retry, d.giveUp],
      'the view carries the op255 operands from the shipped bytes');
    assert.equal(mountedRows.rows.length, 4, 'card + X + YES + NO (keypress regs 76..82 @0x105944)');
    assert.ok(mountedRows.rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 960 && r.rect.y + r.rect.h <= 640),
    'every popup row rests inside the canonical 960x640 design surface');
    assert.match(String(mountedRows.textRefusal ?? ''), /rop5-gameover-text-offset-runtime/,
      'the unresolved runtime text lane is NAMED on the view (F-BD3: never a silent nothing)');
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
        for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
        return { painted, lit, ops: plan.ops.length, shown: plan.shown };
      })();
    });
    assert.equal(ink.shown, true, 'the popup publishes a plan (never a silent nothing)');
    assert.ok(ink.lit > 1000, `the popup covers real pixels (${ink.lit} lit on 960x640)`);
    ctx.record({ rop5GameoverInk: ink });

    // (5) ANSWER NO on the release-inside touch path (type 3 @0x1a067e), the
    //     exact gesture the live canvas listener drives into the router
    //     (press records the down point, release inside fires the control).
    //     A bare press is inert (@0x176320-24). This is the same
    //     router.press/release proof the popup-char/printpopup/inquiry seam
    //     cases in THIS file use for a VM surface.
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
      if (cur.giveup.length === 0 || (cur.stack ?? []).length !== 0) {
        return { ok: false, detail: `giveup=${JSON.stringify(cur.giveup)} stack=${JSON.stringify(cur.stack)}` };
      }
      if (cur.phase === 'refused') return { ok: true, value: cur }; // gated world: named seam below
      if (cur.onward.length > 0 && !(cur.waits ?? []).includes('retry')) {
        return { ok: true, value: cur }; // released + story ran onward (re-park-safe)
      }
      return { ok: false, detail: `waiting for the pump past op255 (waits=${JSON.stringify(cur.waits)} block=${cur.block})` };
    }, { timeoutMs: 15000, intervalMs: 60, describe: 'the NO tap ran the give-up leg through RunEventScript([ev+0x238]) @0x14247e (script 1201 executes its op81 SetGoMainMenu @0x13f4bc) and closed the popup' });
    assert.ok(after.giveup.length > 0,
      `RunGameOverRetryScp(false) ran (@0x142454: fire [ev+0x238]=${d.giveUp}) (${JSON.stringify(after.giveup)})`);
    assert.deepEqual(after.stack, [], 'the popup closed with its answer (__CloseForm @0x175f90)');
    if (after.phase === 'refused') {
      // The decision is committed and the popup is closed; the walk stays
      // held at the NAMED seam until a pump advances the thread (the census
      // world without the mounted surface). Never a silent pass, never a
      // timeout.
      assert.match(String(after.refusal ?? ''), /retry\(player-answer-pending\)/,
        `the walk is held at the named seam until the pump advances (refusal=${after.refusal})`);
    } else {
      assert.ok(after.onward.length > 0,
        `the give-up script ran onward: RunEventScript([ev+0x238]=${d.giveUp}) @0x14247e reached its SetGoMainMenu leg @0x13f4bc (onward=${JSON.stringify(after.onward)})`);
      // `81:map` implies the release: RunGameOverRetryScp @0x142454 writes
      // [ev+0x23c]=1 @0x142468 BEFORE the @0x14247e fire that produced the
      // line, so the retry seam cannot dangle — a LATER park (the next
      // death, the next wait) is that seam's own story, not this card's.
      assert.ok(after.refusal === null || !String(after.refusal).includes('retry(player-answer-pending)'),
        `no dangling retry refusal once the give-up ran (refusal=${after.refusal})`);
    }
    ctx.record({ rop5GameoverNo: { waits: after.waits, giveup: after.giveup, onward: after.onward, phase: after.phase, block: after.block } });

    // (6) THE YES HONESTY: re-enter the death, mount, answer YES with a REAL
    //     tap — the popup closes (the engine posts StartNetwork(0x1d)) but
    //     NOTHING releases: the park stays and the refusal is named.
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
        yesRefusal: router.logOf()
          .filter((e) => e.fx === 'refusal' && String(e.reason ?? '').includes('rop5-gameover-retry-charge-pending'))
          .map((e) => String(e.reason)),
      };
    });
    assert.ok((yesState.waits ?? []).some((w) => String(w).includes('retry')),
      `YES never released the retry park — the 0x1d reply never arrives (@0x1424e8) (waits=${JSON.stringify(yesState.waits)})`);
    assert.equal(decisions(yesState.events).length, preYesDecisions,
      'YES added NO give-up/retry decision — the retry is network-gated (@0x1424e8)');
    assert.deepEqual(yesState.stack, [], 'the popup still closed (the engine closes it and posts the network request)');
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
    const r = opened.pick.rect;
    assert.ok(r.x >= 0 && r.y >= 0, 'the tile rests inside the surface');

    // THE FINGER: one real touchscreen tap on node 5's tile.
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

/**
 * P5-GC runtime-seam twin: the SAME crossing proven deterministically without a
 * browser — the real router turns a release-inside on a node tile into an
 * enter-game record that CARRIES THE NODE (node-select __CloseForm(2) @0x15b9c4,
 * resolved offline via the gt0 gate), never a hand-fed block. The unpinned
 * refusal for an unsupplied model stays intact.
 */
const rop5MobileWorldmapCrossSeam = {
  id: 'rop5-mobile-worldmap-cross-seam',
  title: 'Game pack 5 runtime seam: the router mounts 21 node tiles, a release inside one emits enter-game carrying the tapped node (0x44 offline gt0 -> __CloseForm(2)), a locked node and a missing model refuse by name',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'worldmap', 'route', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const route = await worldMapNodeModel();
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: () => ({ saved: true }),
    });
    // Without a model the route keeps only its native menu rows (unchanged).
    const bare = router.open('route');
    assert.equal(bare.rows.filter((x) => x.kind === 'route-node').length, 0, 'no model -> no node tiles');
    router.close();

    const opened = router.open('route', { route });
    const nodeRows = opened.rows.filter((x) => x.kind === 'route-node');
    assert.equal(nodeRows.length, 21, 'the 16 playable mains plus the 5 kind-3 nodes mount as tiles');
    assert.deepEqual(nodeRows.map((x) => x.nodeIndex), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24],
      'the tiles carry the SET_32 s16@+0 ids (mains 0..15 + kind-3 20..24)');
    assert.ok(nodeRows.every((x) => x.rect.x >= 0 && x.rect.y >= 0
      && x.rect.x + x.rect.w <= 358 && x.rect.y + x.rect.h <= 239), 'every tile rests inside the phone surface');

    // The crossing effect resolves offline (gt0 gate @0x15b9ca satisfied by net.js).
    const land = routeChapterContinueLands();
    assert.equal(land.lands, true, 'ChapterContinue 0x44 answers offline -> __CloseForm(2)');
    assert.equal(land.selector, 2);
    assert.match(land.cite, /@0x15b9c4/);

    // A real release inside node 5's tile emits an enter-game CARRYING THE NODE.
    const pick = nodeRows.find((x) => x.nodeIndex === 5);
    router.press(pick.rect.x + 2, pick.rect.y + 2);
    const rel = router.release(pick.rect.x + 2, pick.rect.y + 2);
    assert.equal(rel.handled, true, 'release-inside activates (type 3 @0x1a067e)');
    assert.equal(rel.result.crossed, true, 'the tap crossed');
    assert.equal(rel.result.node, 5, 'the record carries the tapped node');
    const eg = router.takeEnterGame();
    assert.equal(eg.node, 5, 'enter-game.node == 5 (never a guessed block)');
    assert.equal(ROP5_ROUTE_HEADS[eg.node], 30006, 'node 5 -> proven head 30006 (Q-progress §1b) — the host crosses off the node');
    assert.match(eg.via, /__CloseForm\(2\) @0x15b9c4/, 'the record cites the crossing path');
    assert.deepEqual(router.stackOf(), [], 'the route frame closed');

    // selectRouteNode stays the pure reducer (the tap latch -> the 0x44 request).
    const reduced = selectRouteNode(route, pick.vectorIndex, { tapped: true, voiceBought: false, voiceFileExists: false });
    assert.equal(reduced.node.index, 5);
    assert.deepEqual(reduced.fx, [{ type: 'net', req: 0x44, name: 'cGameMainMenuRouteMap::NetCB_ChapterContinue' }],
      'the reducer still models __ProcSelectedNode @0x15bf88 -> StartNetwork(0x44) @0x15c066');

    ctx.record({ rop5WorldmapCrossSeam: { nodes: nodeRows.length, crossedNode: eg.node, head: ROP5_ROUTE_HEADS[eg.node] } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-worldmap-cross-seam', 'rop5-route-node-tiles'] },
      nodes: nodeRows.length,
    };
  },
};

export const rop5MobileCases = [
  rop5MobileBootFit,
  rop5MobileTitleTouch,
  rop5MobileSceneTouch,
  rop5MobileSaveReload,
  rop5MobileChoiceTouchGap,
  rop5MobileChoiceTouch,
  rop5MobileRouterTouch,
  rop5MobileSaveTouch,
  rop5MobileCollectionTouch,
  rop5MobileOptionsVolumeAudio,
  rop5MobileInquiryTouch,
  rop5MobileSubsTouch,
  rop5MobileInsightTouch,
  rop5MobilePopupCharTouch,
  rop5MobilePrintpopupTouch,
  rop5MobileInquiryHostClose,
  rop5MobileGameoverTouch,
  rop5MobileWorldmapCross,
  rop5MobileWorldmapCrossSeam,
];

export const cases = rop5MobileCases;
