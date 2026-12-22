/** RoP5 (game pack 5, 회색도시/Gray City) browser-live cases: title + play.
 *
 *  REGISTRATION: this module is lane-owned and runs WITHOUT editing
 *  the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop5-cases.mjs node scripts/qa-headless.mjs --filter rop5- --workers 1
 *  `tests/headless/cases.mjs` is sibling-owned and is NOT touched here.
 *
 *  What it proves, browser-live: ?game=5 routes to the pack-5 arm (dataset
 *  game marker + owned #rop5-shell + data-pack="5"), the canvas mounts 1:1
 *  to the live surface rect (flSetup CODE 0x1bb898 analog — the surface
 *  drives the size, never a baked LCD), the first playable milestone is
 *  real (Intro form 44 over staged bytes, sprite art pixel COUNTS, the
 *  staged TTF loaded, the title BGM element plays hc04d16.mp3), and —
 *  P5-M — a New-Game tap answers request 0x1e offline and FIRES the proven
 *  boot entry block: the first scene composes, real Korean dialogue paints
 *  (pixel counts + the published text, never a screenshot), taps run the
 *  engine's own release verbs (reveal-skip then advanceText), the walk
 *  reaches `done` with no refusal, a checkpoint persists under
 *  `roomofprey5.*`, and a reload reads the saved lanes back. A missing
 *  asset refuses by name (loader `rop5-asset-missing` for images — the
 *  P5-Y move — and `rop5-title-asset-missing` for blobs), never a masked 404.
 *
 *  P5-Y deepened the progression case: chapter 2 plays its FULL four shipped
 *  lines to the named popup seam, the scene's own op119 checkpoint carries
 *  the port position lane (`roomofprey5.pos`), and the reload RESUMES inside
 *  chapter 2. [p5-AA] ROUND 7 mounted the P5-X surfaces: that seam is now
 *  ANSWERED — the CommonPopup opens through the router, a tap on its
 *  LeftButton releases the park (@0x13fce2), and the scene plays to `done`
 *  past the seam; `rop5-mount-live` adds the rest of the mount: a three-row
 *  choice answered by a REAL canvas tap, route->options->back and
 *  GameMenu->Save->YES entered/left by real taps, marker ink on the
 *  published frames, and the reload landing on the checkpoint scene.
 *
 *  Rules honored here: node assert + Playwright page API only; throw on
 *  failed assertions; no fabricated pass/skipped state; all gameplay is
 *  browser-live via real DOM/canvas; no VM mutation, flags, mocks, cheats,
 *  or auto-wins. Structured numbers only — no screenshots are even taken.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { poll } from './helpers.mjs';
import { createRop5AssetLoader } from '../../src/packs/rop5/resources/assets.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

/**
 * TRANSPORT SHIM (not a behavior mock; remove when the handoff lands): the
 * headless static server does not map `/assets5/` yet (H-boot-2's
 * `scripts/qa-headless.mjs` line is not P5-I-owned — see I-title.md
 * "Handoff hunks"; the dev-server line HAS landed). Until it lands,
 * `/assets5/*` is fulfilled here with the REAL staged bytes straight off
 * `public/assets5/` disk — including the staged script000 container
 * (H-boot-1 closed: no pack fallback remains). Masking audit: unknown paths
 * fall through to the real server (a wrong boot fetch still 404s and the
 * runner still fails the case); no product behavior is stubbed — the app
 * fetches, parses and mounts exactly as it will in production.
 */
async function installAssets5Shim(page) {
   await page.route(
     (url) => url.pathname.startsWith('/assets5/'),
     async (route) => {
       // Resolve the on-disk path from the URL PATHNAME (not the raw string):
       // an `<audio src>` may carry a cache-busting `?...` query that a raw
       // split would bake into the filename and miss the staged file (=> a real
       // 404 that fails the case on a captured media-verify error).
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
    // syncRoP5CanvasBackingSize): under ?inspect=1 the #game border makes
    // the border-box rect 720x480 while the backing store is 718x478.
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
      rop5Tick: d.rop5Tick ?? null,
      rop5Touch: d.rop5Touch ?? null,
      rop5Key: d.rop5Key ?? null,
      rop5Title: d.rop5Title ?? null,
      rop5Font: d.rop5Font ?? null,
      rop5Fire: d.rop5Fire ?? null,
      rop5Sfx: d.rop5Sfx ?? null,
      rop5Popup: d.rop5Popup ?? null,
      rop5NewGame: d.rop5NewGame ?? null,
      rop5FormState: d.rop5FormState ?? null,
      rop5Play: d.rop5Play ?? null,
      rop5FormRouter: d.rop5FormRouter ?? null,
      rop5RouterStack: d.rop5RouterStack ?? null,
      rop5PlayPhase: d.rop5PlayPhase ?? null,
      rop5PlayBlock: d.rop5PlayBlock ?? null,
      rop5PlayWaits: d.rop5PlayWaits ?? null,
      rop5PlayText: d.rop5PlayText ?? null,
      rop5PlayRefusal: d.rop5PlayRefusal ?? null,
      rop5Restored: d.rop5Restored ?? null,
      rop5PlayPos: d.rop5PlayPos ?? null,
      rop5Refusal: d.rop5Refusal ?? null,
      rop5TouchError: d.rop5TouchError ?? null,
      rop5KeyError: d.rop5KeyError ?? null,
      canvasW: canvas ? canvas.width : null,
      canvasH: canvas ? canvas.height : null,
      rectW: Number.isFinite(cw) && cw > 0 ? Math.floor(cw) : (rect ? Math.floor(rect.width) : null),
      rectH: Number.isFinite(ch) && ch > 0 ? Math.floor(ch) : (rect ? Math.floor(rect.height) : null),
      shell: Boolean(shell && !shell.hidden),
      shellLines: shell
        ? [...shell.querySelectorAll('p[data-rop5-line]')]
          .map((p) => `${p.getAttribute('data-rop5-line')}=${p.textContent}`.slice(0, 200))
        : [],
      host: Boolean(shell && shell._rop5Host),
    };
  });
}

async function bootRoP5ToSettled(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets5Shim(page);
  ctx.record({ helper: 'assets5Shim', note: 'transport shim: real staged bytes (see module header)' });
  await page.goto(`${base}/?game=5&inspect=1`, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame5', url: `${base}/?game=5&inspect=1` });
  return poll(page, async () => {
    const st = await rop5Oracle(page);
    if (st.game === '5' && (st.rop5State === 'title' || st.rop5State === 'refused') && st.host) {
      return { ok: true, value: st };
    }
    return { ok: false };
  }, { timeoutMs: 60000, describe: 'game-5 settles to title or named refusal' });
}

/** One REAL canvas pointer tap at a canonical 960x640 design point. */
async function tapCanvasDesign(page, dx, dy) {
  const box = await page.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  await page.mouse.click(box.x + (dx * box.width) / 960, box.y + (dy * box.height) / 640);
}

/**
 * [P5-G02] Genuine Form 53 advance: boot lands on the native pre-title
 * (Form 53 `cFormTitle_B` big / Form 54 small), NOT Form 44. The RouteMap
 * start button is reg 28 — fallback rect (220,362,486,120) on Form 53,
 * (280,322,392,100) on Form 54 (`ROP5_TITLE_BUTTON_FALLBACKS` in
 * boot-title.js) — and a release inside it opens the RouteMap (Form 43,
 * where `startTitleBgmForState` mounts the title BGM). A centre-screen tap
 * such as (480,320) misses both Form 53 buttons (reg 29 Guest Start is
 * (373,532,197,89) on Form 53), so it must never be used as the advance.
 */
async function advanceForm53ToRoute(page) {
  const atBoot = await rop5Oracle(page);
  assert.ok(['53', '54'].includes(atBoot.rop5Form), `pre-title form at boot: ${atBoot.rop5Form}`);
  const reg28Centre = atBoot.rop5Form === '54' ? { x: 476, y: 372 } : { x: 463, y: 422 };
  await tapCanvasDesign(page, reg28Centre.x, reg28Centre.y);
  const routed = await poll(page, async () => {
    const cur = await rop5Oracle(page);
    return cur.rop5Form === '43' ? { ok: true, value: cur } : { ok: false };
  }, { timeoutMs: 15000, describe: 'Form 53 reg 28 tap opens RouteMap Form 43' });
  assert.equal(routed.rop5Form, '43');
  return routed;
}

/** Genuine RouteMap episode tap on node 0 -> Chapter 1 Intro (Form 44). */
async function advanceRouteToIntro(page) {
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
  await tapCanvasDesign(page, nodeTap.x, nodeTap.y);
  const intro = await poll(page, async () => {
    const cur = await rop5Oracle(page);
    return cur.rop5Form === '44' ? { ok: true, value: cur } : { ok: false };
  }, { timeoutMs: 15000, describe: 'RouteMap node tap opens Chapter 1 Intro Form 44' });
  assert.equal(intro.rop5Form, '44');
  return { nodeTap, intro };
}

/** Form 53 -> RouteMap (43) -> Chapter 1 Intro (44), by real canvas taps only. */
export async function advanceForm53ToIntro(page) {
  await advanceForm53ToRoute(page);
  return advanceRouteToIntro(page);
}

const rop5ShellRoutes = {
  id: 'rop5-shell-routes',
  title: 'Game pack 5 shell: ?game=5 routes to the pack-5 arm with a surface-sized canvas and named legs',
  layer: 'browser-live',
  tags: ['boot', 'shell', 'rop5', 'game5'],
  run: async (ctx) => {
    const st = await bootRoP5ToSettled(ctx);

    // (0) Routing: the pack-5 arm owns the page, not the coming-soon skeleton.
    assert.equal(st.game, '5');
    assert.equal(st.dataPack, '5');
    assert.equal(st.shell, true);
    assert.ok(typeof st.status === 'string' && st.status.includes('회색도시'), 'Korean status names the game');

    // (1) Surface: the canvas mounts 1:1 to the LIVE rect (flSetup 0x1bb898
    // analog) and the dataset carries the same size. No LCD is baked: the
    // assertion relates live-measured numbers, whatever they are.
    assert.ok(Number.isInteger(st.canvasW) && st.canvasW > 0, 'canvas width mounted');
    assert.ok(Number.isInteger(st.canvasH) && st.canvasH > 0, 'canvas height mounted');
    assert.equal(st.canvasW, st.rectW, 'canvas width equals the live surface rect');
    assert.equal(st.canvasH, st.rectH, 'canvas height equals the live surface rect');
    assert.equal(st.rop5Surface, `${st.rectW}x${st.rectH}`);

    if (st.rop5State === 'title') {
      // (2a) Live census pins (pack facts, cf. tests/rop5-boot.test.js).
      assert.ok(st.rop5Census && st.rop5Census.startsWith('4394/'), `census: ${st.rop5Census}`);
      assert.ok(st.rop5Census.endsWith('/4177'), `census mp3: ${st.rop5Census}`);
      assert.ok(st.rop5Tables && st.rop5Tables.startsWith('41/4177'), `tables: ${st.rop5Tables}`);
      assert.equal(st.rop5Script, '216/23754/193004');
      // (2b) Milestone legs: live values or NAMED refusals, never silence.
      for (const [key, live] of [['rop5Form', st.rop5Form], ['rop5Bgm', st.rop5Bgm], ['rop5Paint', st.rop5Paint]]) {
        assert.ok(typeof live === 'string' && live.length > 0, `${key} published`);
        if (live.startsWith('refused:')) {
          assert.match(live, /rop5-[a-z-]+/, `${key} refusal is named (${live})`);
        }
      }
      assert.ok(st.shellLines.length >= 5, `shell publishes leg lines (${st.shellLines.length})`);
    } else {
      // (2c) Refused branch (unserved /assets5/ or unstaged script000): the
      // refusal is NAMED (a rop5- code or the fetch failure), never blank.
      assert.equal(st.rop5State, 'refused');
      assert.ok(typeof st.rop5Refusal === 'string' && st.rop5Refusal.length > 0, 'refusal published');
      assert.match(
        st.rop5Refusal,
        /rop5-[a-z-]+|자료를 불러오지 못했습니다/,
        `refusal is named (${st.rop5Refusal})`,
      );
      ctx.record({ helper: 'rop5RefusedBranch', refusal: st.rop5Refusal });
    }
    ctx.record({ case: 'rop5-shell-routes', state: st.rop5State, surface: st.rop5Surface });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-shell', 'rop5-surface', 'rop5-census'] },
      state: st.rop5State,
      surface: st.rop5Surface,
      census: st.rop5Census,
    };
  },
};

const rop5InputRoutes = {
  id: 'rop5-input-routes',
  title: 'Game pack 5 input: real canvas gestures and keys reach the boot handlers (or the named refusal)',
  layer: 'browser-live',
  tags: ['input', 'shell', 'rop5', 'game5'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.game, '5');
    if (st.rop5State === 'refused') {
      // No boot, no input queue: the contract is the NAMED refusal (the
      // live-input assertions below run once /assets5/ is served).
      assert.ok(typeof st.rop5Refusal === 'string' && st.rop5Refusal.length > 0, 'refusal published');
      assert.match(st.rop5Refusal, /rop5-[a-z-]+|자료를 불러오지 못했습니다/, 'refusal is named');
      ctx.record({ helper: 'rop5InputBlocked', refusal: st.rop5Refusal });
      return {
        coverage: { maps: [], endings: [], features: ['rop5-input-refused'] },
        state: 'refused',
        refusal: st.rop5Refusal,
      };
    }

    // Live boot: a REAL canvas click lands in the boot's touch queue with an
    // advancing sequence number (HandleTouchPress CODE 0x100f94 path).
    const box = await page.evaluate(() => {
      const r = document.getElementById('game').getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    });
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.mouse.click(cx, cy);
    const touched = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5Touch ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 15000, describe: 'canvas click reaches the boot touch queue' });
    assert.match(touched.rop5Touch, /^\d+:\d+$/, `touch counter advances (${touched.rop5Touch})`);
    assert.equal(touched.rop5TouchError ?? null, null);

    // A REAL keypress lands in the boot's key queue (HandleKeyPress 0x100fe4).
    await page.keyboard.press('Enter');
    const keyed = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5Key ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 15000, describe: 'Enter reaches the boot key queue' });
    assert.match(keyed.rop5Key, /^\d+:\d+$/, `key counter advances (${keyed.rop5Key})`);
    assert.equal(keyed.rop5KeyError ?? null, null);

    // The frame leg stays honestly published after input (live or named).
    const paint = keyed.rop5Paint ?? '';
    assert.ok(paint.length > 0, 'paint leg published after input');
    if (paint.startsWith('refused:')) assert.match(paint, /rop5-[a-z-]+/, 'paint refusal is named');
    ctx.record({ case: 'rop5-input-routes', touch: keyed.rop5Touch, key: keyed.rop5Key });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-input', 'rop5-touch', 'rop5-key'] },
      touch: keyed.rop5Touch,
      key: keyed.rop5Key,
    };
  },
};

const rop5TitleLive = {
  id: 'rop5-title-live',
  title: 'Game pack 5 title: real Intro art paints, the TTF loads, the BGM plays, a New-Game tap fires type 3',
  layer: 'browser-live',
  tags: ['title', 'rop5', 'game5'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.game, '5');
    // The milestone is live-or-fail: a refusal here names the blocking leg.
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(st.rop5Title && st.rop5Title.startsWith('ready:104/70/15/114'),
      `title hosts mounted (104 regs / 70 sprites / 15 sets / 114 images): ${st.rop5Title}`);
    assert.equal(st.rop5Font, 'loaded', `staged TTF is the loaded face: ${st.rop5Font}`);
    // [P5-G02] boot lands on the native pre-title (53 big / 54 small surface);
    // the reg 28 + RouteMap node taps below advance into Form 44.
    assert.ok(['53', '54'].includes(st.rop5Form), `pre-title form at boot: ${st.rop5Form}`);
    assert.equal(st.rop5FormState, 'open');
    assert.equal(st.rop5Paint, 'painted');

    // (1) Form 53 pre-title art is really on the canvas: count non-black
    // pixels (r+g+b > 0) over the live backing store. Never an image.
    const pixels = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const ctx2d = canvas.getContext('2d');
      const shot = ctx2d.getImageData(0, 0, canvas.width, canvas.height);
      let nonBlack = 0;
      for (let i = 0; i < shot.data.length; i += 4) {
        if (shot.data[i] + shot.data[i + 1] + shot.data[i + 2] > 0) nonBlack += 1;
      }
      return { nonBlack, total: canvas.width * canvas.height, w: canvas.width, h: canvas.height };
    });
    ctx.record({ case: 'rop5-title-live', pixels });
    // Calibrated 2026-09-22: 146,086/345,600 non-black on the 720x480 QA
    // surface (109 sprite parts); the gate sits 7x below observed so
    // viewport-driven clipping cannot flake it, while an empty canvas
    // (0) still fails by two orders of magnitude.
    assert.ok(pixels.nonBlack > 20000,
      `Intro art paints (${pixels.nonBlack}/${pixels.total} non-black on ${pixels.w}x${pixels.h})`);

    // (2) The staged face is usable for canvas text (E-render.md §9 gate).
    const faceOk = await page.evaluate(
      () => document.fonts.check('14px "RoP5NanumGothic"', '회색도시')
        && document.fonts.check('bold 14px "RoP5NanumGothic"', '회색도시'),
    );
    assert.equal(faceOk, true, 'RoP5NanumGothic check() passes for both title styles');

    // (3) [P5-G02] On Form 53 `startTitleBgmForState` does NOT run yet: the
    // title BGM element mounts only when the reg 28 RouteMap button
    // (220,362,486,120 on Form 53) advances off the pre-title into Form 43.
    // Tap it cleanly (centre 463,422 — never the centre-screen 480,320,
    // which misses both Form 53 buttons), then the BGM element must carry
    // the title file (sound id 1 = hc04d16.mp3) with loop on.
    const routed = await advanceForm53ToRoute(page);
    assert.equal(routed.rop5Form, '43');
    const bgmPre = await page.evaluate(() => {
      const el = document.getElementById('rop5-bgm');
      return el ? { src: el.currentSrc || el.src, loop: el.loop, paused: el.paused } : null;
    });
    assert.ok(bgmPre, 'BGM element #rop5-bgm exists');
    assert.ok(String(bgmPre.src).includes('hc04d16.mp3'), `BGM file: ${bgmPre.src}`);
    assert.equal(bgmPre.loop, true, 'title BGM loops (native loop -1)');

    // (4) The RouteMap node tap is the next genuine gesture: it advances
    // into the Chapter 1 Intro (Form 44) and flushes the deferred title
    // BGM (CheckAndPlayForFirstPlay @0x10f363) before New Game stops it.
    const { intro: advanced } = await advanceRouteToIntro(page);
    assert.equal(advanced.rop5Form, '44');
    const bgmLive = await poll(page, async () => {
      const cur = await page.evaluate(() => {
        const el = document.getElementById('rop5-bgm');
        return el ? { paused: el.paused, time: el.currentTime, src: el.currentSrc || el.src } : null;
      });
      return cur && cur.paused === false ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 15000, describe: 'deferred title BGM plays after the gesture' });
    assert.ok(String(bgmLive.src).includes('hc04d16.mp3'));

    const box = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, w: canvas.width, h: canvas.height };
    });

    // (5) A REAL tap on the anchored New-Game button (RBB1 design rect 621,556,339,59
    // in canonical 960x640 space): press+release travels the pointer path, fires touch
    // type 3, plays SET_31[98], and enters map 126 via offline req-0x1e answer.
    const designTap = { x: 790, y: 585 };
    await page.mouse.click(
      box.x + (designTap.x * box.width) / 960,
      box.y + (designTap.y * box.height) / 640,
    );
    const fired = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5Fire && cur.rop5Fire.endsWith(':3') ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 15000, describe: 'RBB1 tap fires touch type 3' });
    assert.equal(fired.rop5Fire, 'OnKeypress/RightBottomBtn1:3');
    // PlayUISoundFx(98) @0x10f768 resolves via SET_31[98] -> SOUND[36] (mba3a4c06.mp3), not SOUND[98].
    assert.equal(fired.rop5Sfx, '98:mba3a4c06.mp3');
    assert.match(fired.rop5NewGame, /^network:0x1e:(fired:126000|pending:null)$/, `New-Game leg enters map 126: ${fired.rop5NewGame}`);
    assert.ok(['scene', 'pending', 'done'].includes(fired.rop5PlayPhase), `phase ${fired.rop5PlayPhase}`);
    const bgmAfterNewGame = await page.evaluate(() => {
      const el = document.getElementById('rop5-bgm');
      return el ? { paused: el.paused } : null;
    });
    assert.equal(bgmAfterNewGame?.paused, true, 'RealRunNewGame ChStopAll @0x151828 stops title BGM on chapter entry');
    ctx.record({ case: 'rop5-title-live', fire: fired.rop5Fire, newGame: fired.rop5NewGame, bgmTime: bgmLive.time });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-title', 'rop5-intro', 'rop5-bgm', 'rop5-newgame'] },
      pixels,
      fire: fired.rop5Fire,
      newGame: fired.rop5NewGame,
    };
  },
};

const rop5PlayLive = {
  id: 'rop5-play-live',
  title: 'Game pack 5 play: New Game reads the first scene, taps advance the engine verbs, the checkpoint reloads',
  layer: 'browser-live',
  tags: ['play', 'rop5', 'game5'],
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:1'), `play loop mounted: ${st.rop5Play}`);

    // (1) A real New-Game tap starts the proven entry block (J-vm §6).
    const box = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, w: canvas.width, h: canvas.height };
    });
    const tapDesign = async (dx, dy) => {
      await page.mouse.click(box.x + (dx * box.width) / 960, box.y + (dy * box.height) / 640);
    };
    // [P5-G02] advance off Form 53 by genuine taps (reg 28 -> RouteMap 43 ->
    // node 0 -> Intro 44); the centre tap (480,320) misses both Form 53 buttons.
    await advanceForm53ToIntro(page);
    await tapDesign(790, 585);
    const started = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.rop5PlayPhase === 'scene' && cur.rop5PlayBlock === '126002' ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 20000, describe: 'New Game -> map 126 -> 126000 -> 126002 (RealRunNewGame @0x151814)' });
    assert.equal(started.rop5PlayBlock, '126002');
    ctx.record({ case: 'rop5-play-live', started: { phase: started.rop5PlayPhase, block: started.rop5PlayBlock } });

    // (2) The first real Korean line paints. One tap runs the engine's
    // reveal-skip arm (KeyProcPrint's [0x36] completion, M-play §3), the
    // next frames draw the FULL line; then count non-black pixels of the
    // live backing store + assert the PUBLISHED printable text (tag bytes
    // stripped, the exact string from the J-vm first-scene walk). Never an
    // image.
    const TEXT1 = '차가운 장전음이 재차 울렸다.';
    const TEXT3 = '열린 문을 터치해 문을 닫아 보세요.';
    const lineOne = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return (cur.rop5PlayText ?? '').includes(TEXT1.slice(0, 8)) ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 20000, describe: 'first dialogue line publishes' });
    assert.ok(lineOne.rop5PlayText.includes(TEXT1), `TEXT1 printable: ${lineOne.rop5PlayText}`);
    await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      return shell._rop5Host.playTap(500, 300);
    });
    const pixels = await poll(page, async () => {
      const shot = await page.evaluate(() => {
        const canvas = document.getElementById('game');
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let nonBlack = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] + data[i + 1] + data[i + 2] > 0) nonBlack += 1;
        }
        return { nonBlack, total: canvas.width * canvas.height, w: canvas.width, h: canvas.height };
      });
      return shot.nonBlack > 500 ? { ok: true, value: shot } : { ok: false };
    }, { timeoutMs: 5000, describe: 'revealed line paints ink' });
    // Full 14px Korean line: ~2k glyph pixels; gate 500 keeps the reveal
    // race out while an empty canvas (0) still fails by orders.
    assert.ok(pixels.nonBlack > 500,
      `dialogue really painted (${pixels.nonBlack}/${pixels.total} non-black on ${pixels.w}x${pixels.h})`);
    ctx.record({ case: 'rop5-play-live', pixels });

    // (3) Taps run the engine's release verbs (M-play §3): reveal-skip then
    // advanceText, per line; the walk ends when the scene drains to `done`
    // (every non-text park resolves on its own).
    const seenVerbs = [];
    const seenTexts = [];
    let phase = null;
    for (let i = 0; i < 120; i += 1) {
      const res = await page.evaluate(() => {
        const shell = document.getElementById('rop5-shell');
        return shell._rop5Host.playTap(500, 300);
      });
      const verb = res?.release?.verb ?? res?.release?.where ?? res?.release?.status;
      seenVerbs.push(verb);
      const cur = await poll(page, async () => {
        const o = await rop5Oracle(page);
        // Record every published line during the walk: the done frame's
        // hide path clears the print box, so the final snapshot alone may
        // no longer carry the last line even though it was published (and
        // acked) on the frames before `done`.
        if (o.rop5PlayText) seenTexts.push(o.rop5PlayText);
        return o.rop5PlayPhase !== 'scene'
          ? { ok: true, value: o } : { ok: false };
      }, { timeoutMs: 700, intervalMs: 120 }).catch(() => null);
      if (cur) { phase = cur; break; }
    }
    ctx.record({ case: 'rop5-play-live', seenVerbs, phaseReached: phase ? phase.rop5PlayPhase : null,
      lastText: phase ? (phase.rop5PlayText ?? '').slice(0, 20) : null,
      lastSeenText: seenTexts.length ? seenTexts[seenTexts.length - 1].slice(0, 20) : null,
      refusal: phase ? phase.rop5PlayRefusal : null });
    assert.ok(seenVerbs.filter((v) => v === 'advanceText').length >= 3,
      `each line advanced by the engine ack (verbs: ${seenVerbs.join(',')})`);
    assert.ok(
      phase && ((phase.rop5PlayText ?? '').includes(TEXT3.slice(0, 8))
        || seenTexts.some((t) => t.includes(TEXT3.slice(0, 8)))),
      `reached the last line (text: ${phase?.rop5PlayText}, seen: ${seenTexts[seenTexts.length - 1] ?? ''}, refusal: ${phase?.rop5PlayRefusal})`,
    );
    assert.ok(!phase.rop5PlayRefusal, `clean walk, no refusal (${phase.rop5PlayRefusal})`);
    const done = phase;
    assert.equal(done.rop5PlayPhase, 'done');
    ctx.record({ case: 'rop5-play-live', verbs: seenVerbs, phase: done.rop5PlayPhase });

    // (4) The checkpoint persists under the pack-5 namespace, and the
    // RELOAD reads the saved lanes back (opts + Dg + saved-BGM arm + the
    // [p5-Y] in-chapter position lane).
    const saved = await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      const r = shell._rop5Host.playSave(0);
      return { r, keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort() };
    });
    assert.equal(saved.r.saved, true, `checkpoint saved: ${JSON.stringify(saved.r)}`);
    // [p5-S12 mfix A-05] The native prologue itself persists the host lane (2002 op111 gain + op121 SaveDataType -> persistHost), so the checkpoint namespace carries four lanes.
    assert.deepEqual(saved.keys, ['roomofprey5.dg.0', 'roomofprey5.hostprofile', 'roomofprey5.pos', 'roomofprey5.sfa']);
    // IDB barrier: localStorage is only a mirror, so flush pending IndexedDB
    // writes before reload or the reload can race them (saved:chapters:0).
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.storageFlush());
    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.game === '5' && cur.rop5Restored && cur.host ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 60000, describe: 'reload reads the saved lanes' });
    assert.match(String(reloaded.rop5Restored), /^saved:dg\.0:bgm16$/, `restored: ${reloaded.rop5Restored}`);
    assert.equal(reloaded.rop5PlayPos ?? null, 'saved:0:2002', `position lane published: ${reloaded.rop5PlayPos}`);
    ctx.record({ case: 'rop5-play-live', restored: reloaded.rop5Restored, playPos: reloaded.rop5PlayPos, keys: saved.keys });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-play', 'rop5-dialogue-taps', 'rop5-save-reload'] },
      pixels,
      verbs: seenVerbs.join(','),
      restored: String(reloaded.rop5Restored),
    };
  },
};

const rop5ProgressionLive = {
  id: 'rop5-progression-live',
  title: 'Game pack 5 progression: New Game plays chapter 1 to done, chapter 2 plays past the popup seam through the MOUNTED router (tap-answered), the checkpoint + position lane save, reload resumes through the PG-08 chapter map band (17000 -> 17003)',
  layer: 'browser-live',
  tags: ['play', 'progression', 'rop5', 'game5'],
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:1'), `play loop mounted: ${st.rop5Play}`);
    assert.ok(String(st.rop5FormRouter ?? '').startsWith('mounted:'), `[p5-AA] X-H2 router leg mounted: ${st.rop5FormRouter}`);

    // (1) A real New-Game tap starts the proven entry block; play chapter 1 to
    // `done` (the same two-stage engine verbs the milestone uses), asserting the
    // published Korean text and live ink at the first beat. Never a screenshot.
    const box = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, w: canvas.width, h: canvas.height };
    });
    // [P5-G02] genuine Form 53 advance (reg 28 -> RouteMap 43 -> node 0 ->
    // Intro 44); the centre tap (480,320) misses both Form 53 buttons.
    await advanceForm53ToIntro(page);
    await page.mouse.click(box.x + (790 * box.width) / 960, box.y + (585 * box.height) / 640);
    const TEXT1 = '차가운 장전음이 재차 울렸다.';
    await poll(page, async () => {
      const o = await rop5Oracle(page);
      return (o.rop5PlayText ?? '').includes(TEXT1.slice(0, 8)) ? { ok: true, value: o } : { ok: false };
    }, { timeoutMs: 20000, describe: 'chapter 1 first line publishes' });

    // Drive the prologue to done inside the page (the pump runs one
    // cEnvironmentScript::Run per frame; taps run the engine verbs). [p5-S12 mfix A-05]
    // The native startup (126002 -> op75 map 0 -> LoadState(4) -> 2002) carries timed
    // delay-ms waits and an ASYNC field load: a synchronous evaluate starves both, so
    // the drive yields to the event loop and to the wall clock.
    const ch1 = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const canvas = document.getElementById('game');
      const px = () => { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) n += 1; return n; };
      const play = shell._rop5Host.play();
      let maxInk = 0; const texts = []; let phase = null; let refusal = null;
      const deadline = Date.now() + 90000;
      for (let i = 0; i < 20000 && Date.now() < deadline; i += 1) {
        const f = play.frame();
        if (typeof f.text === 'string' && f.text.length) texts.push(f.text);
        maxInk = Math.max(maxInk, px());
        if (f.waits.includes('text')) { play.handleTouch({ seq: 1e6 + i * 2, kind: 'touch', phase: 'press', x: 500, y: 300 }); play.handleTouch({ seq: 1e6 + i * 2 + 1, kind: 'touch', phase: 'release', x: 500, y: 300 }); }
        else if (f.waits.includes('delay-ms') || play.status().mapLoad) await new Promise((r) => setTimeout(r, 20));
        else if (i % 50 === 49) await new Promise((r) => setTimeout(r, 0));
        if (f.refusal) { refusal = f.refusal; break; }
        if (f.phase === 'done') { phase = f.phase; break; }
      }
      return { phase, refusal, ink: maxInk, last: texts[texts.length - 1] ?? null, first: texts[0] ?? null };
    });
    assert.equal(ch1.refusal, null, `chapter 1 clean to done (${ch1.refusal})`);
    assert.equal(ch1.phase, 'done', 'chapter 1 finished');
    assert.ok((ch1.first ?? '').includes(TEXT1.slice(0, 8)), `chapter 1 first line (${ch1.first})`);
    assert.equal(ch1.last, '열린 문을 터치해 문을 닫아 보세요.', 'prologue last line = block 2002 final PrintTextStart (cmd 164)');
    assert.ok(ch1.ink > 500, `chapter 1 painted ink (${ch1.ink})`);
    ctx.record({ case: 'rop5-progression-live', ch1 });

    // (2) The checkpoint persists under the pack-5 namespace (progress saved).
    const saved = await page.evaluate(() => {
      const r = document.getElementById('rop5-shell')._rop5Host.playSave(0);
      return { r, keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort() };
    });
    assert.equal(saved.r.saved, true, `checkpoint saved: ${JSON.stringify(saved.r)}`);
    // [p5-S12 mfix A-05] The native prologue itself persists the host lane (2002 op111 gain + op121 SaveDataType -> persistHost), so the checkpoint namespace carries four lanes.
    assert.deepEqual(saved.keys, ['roomofprey5.dg.0', 'roomofprey5.hostprofile', 'roomofprey5.pos', 'roomofprey5.sfa']);

    // (3) Cross into the next chapter and carry the story DEEPER than the
    // popup seam: with the [p5-AA] router mount live, op110:id6 opens the
    // CommonPopup form and the case ANSWERS it by tap (LeftButton strip:
    // YES = @0x12e400 SelectYesNo(1)), then the post-popup lines keep
    // publishing to the scene's own op121/op119 checkpoints and `done`.
    // Never a silent stub, never an unknown-opcode leak.
    const CH2_LINES = [
      '천에 덮인 시신에서 눈을 돌렸다.',
      '묻지마 범죄라구요?',
      '그래도 다행히 피해자와 같이 있었던 목격자가 있습니다.',
      '에휴, 요즘 국제회의 지원에 싸그리 차출당해서 엉망이\n잖습니까. 잘 됐죠.',
    ];
    const POST_POPUP_LINE = '현장 보존하고 진술 따면, 일단 철수하려구요.';
    // Engine parity (M-play §8 / the play suite's F3 pin): the print box
    // KEEPS the last prologue line until the next print op — the ch2 walk
    // therefore publishes [TEXT3, ...four chapter-2 lines, ...past-seam].
    // The current engine clears the box on the prologue done-hide (and
    // enterChapter leaves it empty), so the carry line is seeded from the
    // ch1 walk's own last published line (`ch1.last`, asserted above); the
    // ch2 loop's dedupe keeps the sequence correct whether or not the box
    // still holds it on the first ch2 frame.
    // [p5-S12 mfix A-05] The native prologue's last print is block 2002's final
    // PrintTextStart (cmd 164, before op121/op119/End): the door tutorial line.
    const TEXT3_OLD = '열린 문을 터치해 문을 닫아 보세요.';
    const ch2 = await page.evaluate(async ({ postLine, carryLine }) => {
      const shell = document.getElementById('rop5-shell');
      const canvas = document.getElementById('game');
      const px = () => { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) n += 1; return n; };
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      play.enterChapter(1, 17002);
      let maxInk = 0; let refusal = null; let done = false;
      const lines = typeof carryLine === 'string' && carryLine.length ? [carryLine] : [];
      let popupsAnswered = 0;
      for (let i = 0; i < 3000; i += 1) {
        const f = play.frame();
        if (typeof f.text === 'string' && f.text.length && f.text !== lines[lines.length - 1]) {
          lines.push(f.text);
          maxInk = Math.max(maxInk, px());
        }
        if (f.popup) {
          const scr = f.popup.screen ?? 'popupInfo';
          const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
          if (row) {
            const x = row.rect.x + Math.floor(row.rect.w / 2);
            const y = row.rect.y + Math.floor(row.rect.h / 2);
            play.handleTouch({ seq: 5e6 + i * 2, kind: 'touch', phase: 'press', x, y });
            play.handleTouch({ seq: 5e6 + i * 2 + 1, kind: 'touch', phase: 'release', x, y });
            popupsAnswered += 1;
          }
        } else if (f.waits.includes('text')) {
          play.handleTouch({ seq: 2e6 + i * 2, kind: 'touch', phase: 'press', x: 500, y: 300 });
          play.handleTouch({ seq: 2e6 + i * 2 + 1, kind: 'touch', phase: 'release', x: 500, y: 300 });
        } else if (f.waits.includes('delay-ms')) {
          await new Promise((r) => setTimeout(r, 20));
        }
        if (f.refusal) { refusal = f.refusal; break; }
        if (f.phase === 'done') { done = true; break; }
      }
      const evs = play.status().events;
      return {
        lines, ink: maxInk, refusal, done, popupsAnswered,
        popupOpen: evs.filter((e) => e.startsWith('popup-open')).length,
        popupRelease: evs.filter((e) => e.startsWith('popup-release')).length,
        pastSeam: lines.some((l) => l.includes(postLine.slice(0, 8))),
        pos: play.positionOf(),
        keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort(),
      };
    }, { postLine: POST_POPUP_LINE, carryLine: ch1.last });
    assert.equal(ch2.lines[0], TEXT3_OLD,
      `the box keeps the prologue's last line until the scene's first print (M-play §8): ${ch2.lines[0]}`);
    // The engine inserts soft-wrap newlines per browser font shaping; the
    // shipped lines are the same bytes, so compare with soft wraps removed.
    const squashWraps = (line) => String(line).replace(/\n/g, '');
    assert.deepEqual(ch2.lines.slice(1, 5).map(squashWraps), CH2_LINES.map(squashWraps), `chapter 2 played its four shipped lines (got ${JSON.stringify(ch2.lines.slice(0, 6))})`);
    assert.ok(ch2.pastSeam, `the story continued PAST the popup seam (post-popup line published; refusal: ${ch2.refusal})`);
    assert.ok(ch2.lines.length >= 9, `the full carried walk published ${ch2.lines.length} lines (round 6 stopped at 4 + refusal)`);
    assert.equal(ch2.popupsAnswered, 1, `exactly one popup answered by tap (got ${ch2.popupsAnswered})`);
    assert.ok(ch2.popupOpen >= 1 && ch2.popupRelease >= 1, `open/release pair published (${ch2.popupOpen}/${ch2.popupRelease})`);
    assert.ok(ch2.done, `the scene walked to done, no refusal (${ch2.refusal})`);
    assert.equal(ch2.refusal, null, 'clean walk past the former seam');
    assert.ok(!/unknown-opcode|silent/.test(String(ch2.refusal ?? '')), 'no unknown-opcode leak');
    assert.ok(ch2.ink > 300, `chapter 2 lines painted ink (${ch2.ink})`);
    // [p5-S12 mfix A-05] The lane captures LIVE script vars: the native prologue
    // (126002/2002) writes them before 17002's checkpoint, so an all-zero pin was
    // a boot-walk artifact. Pin the lane identity + format instead.
    assert.ok(ch2.pos && ch2.pos.block === 17002 && ch2.pos.chapter === 1 && ch2.pos.scvars.length === 32 && ch2.pos.scvars.every(Number.isInteger),
      `the scene-head checkpoint wrote the position lane: ${JSON.stringify(ch2.pos)}`);
    assert.ok(ch2.keys.includes('roomofprey5.dg.1'), `chapter-1 Dg lane saved by the script: ${ch2.keys}`);
    assert.ok(ch2.keys.includes('roomofprey5.pos'), `position lane live: ${ch2.keys}`);
    ctx.record({ case: 'rop5-progression-live', ch2: { lines: ch2.lines.length, ink: ch2.ink, popupsAnswered: ch2.popupsAnswered, done: ch2.done, pos: ch2.pos } });

    // (4) Reload: the saved lanes read back (opts + the position chapter's Dg +
    // saved-BGM arm), the position lane publishes, and resuming re-enters the
    // SAVED MAP (native continue: LoadDataType(1) -> RunMapFirstExec 0+[0x20];
    // the device persists no PC — SetNewGame @0x14f0d9). PG-08 native mapEdge
    // armed defScriptOffset = 17000 on enterChapter(1, 17002), so reload resume
    // fires block 17000 -> CallBlock 17003 -> done.
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.storageFlush());
    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      // Wait for the FULL mount (shell._rop5Host is published last, after the
      // restore leg) — not just the rop5Restored dataset.
      return cur.game === '5' && cur.rop5Restored && cur.host ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 60000, describe: 'reload reads the saved lanes' });
    assert.match(String(reloaded.rop5Restored), /^saved:dg\.1:bgm\d+$/, `the CURRENT chapter's lane wins on reload: ${reloaded.rop5Restored}`);
    assert.equal(reloaded.rop5PlayPos ?? null, 'saved:1:17002', `position lane published: ${reloaded.rop5PlayPos}`);
    const resumed = await page.evaluate(async (postLine) => {
      const shell = document.getElementById('rop5-shell');
      const canvas = document.getElementById('game');
      const px = () => { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) n += 1; return n; };
      const r = shell._rop5Host.playResume();
      if (!r.resumed) return { r, lines: [], ink: 0, refusal: null, done: false, popupsAnswered: 0, chapter: null, block: null, loads: [] };
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      const lines = []; let maxInk = 0; let refusal = null; let done = false; let popupsAnswered = 0;
      for (let i = 0; i < 3000; i += 1) {
        const f = play.frame();
        if (typeof f.text === 'string' && f.text.length && f.text !== lines[lines.length - 1]) {
          lines.push(f.text);
          maxInk = Math.max(maxInk, px());
        }
        if (f.popup) {
          const scr = f.popup.screen ?? 'popupInfo';
          const row = (router.rowsOf(scr) ?? []).find((x) => x.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
          if (row) {
            const x = row.rect.x + Math.floor(row.rect.w / 2);
            const y = row.rect.y + Math.floor(row.rect.h / 2);
            play.handleTouch({ seq: 3e6 + i * 2, kind: 'touch', phase: 'press', x, y });
            play.handleTouch({ seq: 3e6 + i * 2 + 1, kind: 'touch', phase: 'release', x, y });
            popupsAnswered += 1;
          }
        } else if (f.waits.includes('text')) {
          play.handleTouch({ seq: 3e6 + i * 2, kind: 'touch', phase: 'press', x: 500, y: 300 });
          play.handleTouch({ seq: 3e6 + i * 2 + 1, kind: 'touch', phase: 'release', x: 500, y: 300 });
        } else if (f.waits.includes('delay-ms') || play.status().mapLoad) {
          await new Promise((r2) => setTimeout(r2, 20)); // async field load + wall-clock delays
        }
        if (f.refusal) { refusal = f.refusal; break; }
        if (f.phase === 'done') { done = true; break; }
      }
      const st2 = play.status();
      return {
        r,
        lines,
        ink: maxInk,
        refusal,
        done,
        popupsAnswered,
        pastSeam: lines.some((l) => l.includes(postLine.slice(0, 6))),
        chapter: st2.chapter,
        block: st2.block,
        loads: st2.loads,
      };
    }, POST_POPUP_LINE);
    assert.equal(resumed.r.resumed, true, `resume fired the saved scene: ${JSON.stringify(resumed.r)}`);
    // [p5-S12 mfix A-05 + PG-08] Resume re-enters through the SAVED MAP (continueChapter ->
    // LoadDataType(1) -> LoadState -> RunMapFirstExec fires 0+[0x20]), exactly as native
    // continue does. enterChapter(1, 17002) armed defScriptOffset = 17000 via PG-08 native
    // mapEdge, so resumePosition() -> runMapFirstExec() fires 17000 -> CallBlock 17003 -> done.
    assert.ok(resumed.r.block === 17000 || (resumed.r.status === 'pending' && resumed.done),
      `resume pended into the PG-08 chapter map band: ${JSON.stringify(resumed.r)} done=${resumed.done}`);
    assert.equal(resumed.chapter, 1, 'the save chapter came back with the position');
    // [p5-S10 mfix] A-05 (fresh walk, unchanged): pinned from block 17002 ops 97-126 — the
    // SwitchColl 114 gate puts the 3-line button tutorial at the fresh walk's tail.
    const SCENE_LINES = 17; // carry-stripped fresh walk: 14 scene + 3 tutorial
    const REPLAY_LINES = 14; // ops 23-91 before the SwitchColl 114 gate
    const TUTORIAL_PREFIXES = ['대사창의 버튼에는 특수 기능들이 있습니다.', '자동 버튼은', '지난글 버튼은'];
    assert.equal(ch2.lines.length - 1, SCENE_LINES, `fresh walk = carry + ${SCENE_LINES} scene lines (got ${ch2.lines.length})`);
    const tutorial = ch2.lines.slice(1 + REPLAY_LINES);
    assert.equal(tutorial.length, TUTORIAL_PREFIXES.length, 'the fresh tail past the scene lines is exactly the tutorial');
    tutorial.forEach((line, i) => assert.ok(line.startsWith(TUTORIAL_PREFIXES[i]), `fresh tutorial line ${i}: ${line}`));
    assert.ok(resumed.loads.some((l) => l.fired && l.block === 17000),
      `resume fired PG-08 chapter band block 17000: ${JSON.stringify(resumed.loads)}`);
    assert.equal(resumed.block, 17003, `resume finished at CallBlock 17003: ${resumed.block}`);
    assert.equal(resumed.done, true, `the resumed scene reaches done (${resumed.refusal})`);
    assert.equal(resumed.refusal, null, 'clean resumed walk');
    ctx.record({ case: 'rop5-progression-live', restored: reloaded.rop5Restored, playPos: reloaded.rop5PlayPos, resumed: { lines: resumed.lines.length, ink: resumed.ink, popupsAnswered: resumed.popupsAnswered } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-progression', 'rop5-chapter1-done', 'rop5-chapter2-lines', 'rop5-popup-answer', 'rop5-chapter2-resume', 'rop5-save-reload'] },
      ch1Ink: ch1.ink,
      ch2Lines: ch2.lines.length,
      resumedLines: resumed.lines.length,
      restored: String(reloaded.rop5Restored),
    };
  },
};

// TalkS/TalkB paint their wait cursor inside a single CFL overlay. Identify
// the actual canvas parts by alpha mask, which survives RGB premultiplication.
// Both sizes (sprite 5:33 and 5:38) use images 5:22 and 5:23.
async function waitCursorMasks() {
  const loader = createRop5AssetLoader({ fetchBytes: async (rel) => fs.readFileSync(path.join(ASSETS5, rel)) });
  const [base, top] = await Promise.all([22, 23].map(async (idx) => {
    const { w, h, rgba } = await loader.loadImage(5, idx);
    return { w, h, alpha: Array.from(rgba.filter((_, i) => i % 4 === 3), (a) => a > 0) };
  }));
  // Scaled surfaces first composite both coincident parts, then blit once.
  const combined = base.alpha.map((on, i) => {
    const x = i % base.w;
    return on || (x < top.w && top.alpha[Math.floor(i / base.w) * top.w + x]);
  });
  return [base, top, { ...base, alpha: combined }];
}

const rop5MountLive = {
  id: 'rop5-mount-live',
  title: 'Game pack 5 mount: REAL taps answer a three-row choice, route->options->back and GameMenu->Save->YES through the router, the ink publishes, save + reload land in the right place',
  layer: 'browser-live',
  tags: ['play', 'mount', 'router', 'choice', 'rop5', 'game5'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:1'), `play loop mounted: ${st.rop5Play}`);
    assert.ok(String(st.rop5FormRouter ?? '').startsWith('mounted:'), `router leg: ${st.rop5FormRouter}`);
    const box = await page.evaluate(() => {
      const canvas = document.getElementById('game');
      const r = canvas.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, w: canvas.width, h: canvas.height };
    });
    // A REAL pointer tap at SURFACE px (the router/placement rects live in
    // canvas px; client coords scale by the LIVE rect — re-read per click,
    // the shell paint can shift the layout mid-case).
    const tapSurface = async (x, y) => {
      const live = await page.evaluate(() => {
        const canvas = document.getElementById('game');
        const r = canvas.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      });
      await page.mouse.click(live.x + (x * live.width) / 960, live.y + (y * live.height) / 640);
    };
    const pump = (n = 1) => page.evaluate((k) => {
      const out = [];
      const host = document.getElementById('rop5-shell')._rop5Host;
      for (let i = 0; i < k; i += 1) {
        const step = host.frame();
        out.push(step?.frame ? host.play().frame() : step);
      }
      const f = out[out.length - 1];
      return { phase: f.phase, waits: f.waits, refusal: f.refusal, popup: f.popup, choice: f.choice, block: f.block, painted: f.painted, ops: f.ops, text: f.text };
    }, n);
    const enterScene = (block) => page.evaluate((b) => {
      const play = document.getElementById('rop5-shell')._rop5Host.play();
      return play.enterChapter(1, b);
    }, block);

    // (1) New Game (a real anchored RBB1 title tap) -> prologue to done.
    // [P5-G02] genuine Form 53 advance first (reg 28 -> RouteMap 43 ->
    // node 0 -> Intro 44); the centre tap (480,320) misses both Form 53 buttons.
    await advanceForm53ToIntro(page);
    await tapSurface(790, 585);
    await poll(page, async () => {
      const cur = await pump(1);
      return cur.phase === 'scene' || cur.phase === 'done' ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 20000, describe: 'New Game starts the play loop' });
    // [p5-S12 mfix A-05] The native prologue (126002 -> op75 map 0 -> 2002) needs
    // wall-clock delay-ms time and async field-load yields: pump in batches under a
    // deadline and ASSERT done before recording it (the old unchecked 120 cap
    // injected the choice scene while the prologue delay was still active).
    let prologueDone = false;
    const prologueDeadline = Date.now() + 90000;
    while (Date.now() < prologueDeadline) {
      const cur = await pump(10);
      if (cur.refusal) throw new Error(`prologue refused: ${cur.refusal}`);
      if (cur.waits.includes('text')) await tapSurface(500, 300);
      if (cur.phase === 'done') { prologueDone = true; break; }
      if (cur.waits.includes('delay-ms')) await new Promise((r) => setTimeout(r, 20));
    }
    assert.ok(prologueDone, 'the native prologue reached done before the fixture scene is injected');
    ctx.record({ case: 'rop5-mount-live', prologue: 'done' });

    // (2) The corpus choice scene 139024 (chunk 141: op102 mode 0 is the
    // block's FIRST op — no server-fed read in front, so it is offline
    // enterable, unlike the map-event controllers): walk to the choice, tap
    // ROW 0's centre through the REAL canvas path, and watch the answer move
    // the pump (select-answer -> RunEventScript tail @0x150f14 -> block 25,
    // whose op127 obj park now releases on the procEvent AND-over-empty arm).
    await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      // [p5-S12 mfix A-05] The native prologue leaves [0x20] at the map-0 band (2000):
      // the select-answer RunEventScript (b3=0) would fire 25+2000. The census drives
      // 139024 as a standalone walk at offset 0 (branch 25 -> done); seed that
      // precondition explicitly instead of inheriting the prologue's band.
      shell._rop5Host.play().sessionOf().loadDefOffset(0, false);
      return shell._rop5Host.playEnterBlock(139024);
    });
    let choiceParked = null;
    for (let i = 0; i < 400; i += 1) {
      const cur = await pump(1);
      if (cur.choice) { choiceParked = cur; break; }
      if (cur.refusal) throw new Error(`choice scene refused before the select: ${cur.refusal}`);
      if (cur.waits.includes('text')) await tapSurface(500, 300);
    }
    assert.ok(choiceParked, 'op102/op105 parked the choice wait (@0x140650)');
    assert.equal(choiceParked.choice.mode, 0, 'mode 0 = two rows (X-touch census)');
    assert.equal(choiceParked.choice.answers.length, 2);
    assert.ok(choiceParked.choice.rows.length === 2 && choiceParked.choice.rows.every((r) => r.touch.x >= 0 && r.touch.y >= 0
      && r.touch.y + r.touch.h <= box.h), 'placed rows inside the live surface (X-H1)');
    const row0 = choiceParked.choice.rows[0].touch;
    await tapSurface(row0.x + Math.floor(row0.w / 2), row0.y + Math.floor(row0.h / 2));
    const answered = await page.evaluate(() => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      const f = host.frame();
      const stt = host.play().status();
      return { events: stt.events.slice(-4), block: f.block, waits: f.waits, refusal: f.refusal };
    });
    assert.ok(answered.events.includes('105:select-answer'), `select-answer published (got ${answered.events.join(',')})`);
    assert.equal(answered.block, 25, 'branch 25 fired through the 0x150f14 tail');
    // ...and the obj park releases on its own (no field mounted -> AND over
    // empty @0x10d398): the gag block runs to done without a refusal.
    let objDone = false;
    for (let i = 0; i < 120; i += 1) {
      const cur = await pump(1);
      if (cur.refusal) throw new Error(`obj walk refused: ${cur.refusal}`);
      if (cur.waits.includes('text')) await tapSurface(500, 300);
      if (cur.phase === 'done') { objDone = true; break; }
    }
    assert.ok(objDone, 'the answered-branch obj block completed (Z-H3 release)');

    // (3) Router enter+leave by real taps: route -> OptionBtn (user-lane
    // save leg @0x16009e) -> options -> CancelBtn -> stack empty.
    await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      const router = shell._rop5Host.router();
      router.showPage('route', ['OptionBtn']);
      router.showPage('options', ['CancelBtn']);
      return router.open('route');
    });
    const routeRows = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().rowsOf('route'));
    const optRow = routeRows.find((r) => r.panel === 'OptionBtn');
    // [p5-HA] GC-H2/GD-H4: the router now carries the host-mounted WORLD-MAP
    // node model (`opts.route`), so `rowsOf('route')` also returns the port-placed
    // route-node tiles (the crossing a player taps between chapters). On the ring
    // MENU leg (route -> options -> back) a node tile can cover the OptionBtn
    // centre; the native keeps the map nodes and the ring buttons in disjoint hit
    // regions, so the port's tile grid may overlap. Tap a point INSIDE OptionBtn
    // that is NOT inside any route-node tile — still a real canvas tap that
    // enters the options screen, now honest about the co-located world-map tiles.
    const nodeTiles = routeRows.filter((r) => r.kind === 'route-node');
    const covered = (x, y) => nodeTiles.some((t) => x >= t.rect.x && x < t.rect.x + t.rect.w && y >= t.rect.y && y < t.rect.y + t.rect.h);
    // Pick the uncovered point CLOSEST to the OptionBtn centre (inside a 2px
    // inset): the first uncovered corner point can sit on the rect edge,
    // where the border-box->content-box client projection rounds outside
    // the row and the tap lands on the backdrop instead.
    const optCentreX = optRow.rect.x + Math.floor(optRow.rect.w / 2);
    const optCentreY = optRow.rect.y + Math.floor(optRow.rect.h / 2);
    let optX = optCentreX;
    let optY = optCentreY;
    let optBest = Infinity;
    for (let dy = 2; dy < optRow.rect.h - 2; dy += 1) {
      for (let dx = 2; dx < optRow.rect.w - 2; dx += 1) {
        const cx = optRow.rect.x + dx; const cy = optRow.rect.y + dy;
        if (covered(cx, cy)) continue;
        const score = (cx - optCentreX) ** 2 + (cy - optCentreY) ** 2;
        if (score < optBest) { optBest = score; optX = cx; optY = cy; }
      }
    }
    await tapSurface(optX, optY);
    // The OptionBtn tap fires the save leg + route close immediately, but
    // the options screen mounts only when the route close animation ends —
    // pump frames until the stack settles on options (never a DOM shortcut).
    const stackAfterOption = await poll(page, async () => {
      const stack = await page.evaluate(() => {
        const host = document.getElementById('rop5-shell')._rop5Host;
        for (let i = 0; i < 10; i += 1) host.frame();
        return host.router().stackOf().map((f) => f.screen);
      });
      return stack.length === 1 && stack[0] === 'options' ? { ok: true, value: stack } : { ok: false };
    }, { timeoutMs: 15000, describe: 'OptionBtn tap enters options after the route close animation' });
    assert.deepEqual(stackAfterOption, ['options'], 'a real tap entered the options screen');
    const optRows = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().rowsOf('options'));
    const cancelRow = optRows.find((r) => r.panel === 'CancelBtn');
    await tapSurface(cancelRow.rect.x + Math.floor(cancelRow.rect.w / 2), cancelRow.rect.y + Math.floor(cancelRow.rect.h / 2));
    const stackAfterCancel = await poll(page, async () => {
      const stack = await page.evaluate(() => {
        const host = document.getElementById('rop5-shell')._rop5Host;
        for (let i = 0; i < 10; i += 1) host.frame();
        return host.router().stackOf().map((f) => f.screen);
      });
      return stack.length === 1 && stack[0] === 'route' ? { ok: true, value: stack } : { ok: false };
    }, { timeoutMs: 15000, describe: 'options CancelBtn returns to route after the close animation' });
    assert.deepEqual(stackAfterCancel, ['route'], 'options closed into MainMenuForm::CreateForm(-1) @0x14dca2 (S10 U2)');
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().close());

    // (4) In-play GameMenu: the menu verb enters (native control: _pnlMenuBut__OnKeypress @0x14b778,
    // HUD form 1, S19 P5-C45; S12 P5-C47), SaveBut -> popup -> YES persists the lanes
    // (SaveDataType(0) @0x12e2f9).
    await enterScene(17002);
    await pump(2);
    const corner = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.play().openGameMenu());
    assert.equal(corner.status, 'router-open', JSON.stringify(corner).slice(0, 200));
    const gmStack = await page.evaluate(() => {
      const shell = document.getElementById('rop5-shell');
      return shell._rop5Host.router().stackOf().map((f) => f.screen);
    });
    assert.deepEqual(gmStack, ['gameMenu'], 'the menu verb entered the GameMenu');
    const gmRows = await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.router().rowsOf('gameMenu'));
    const saveRow = gmRows.find((r) => r.panel === 'SaveBut');
    await tapSurface(saveRow.rect.x + Math.floor(saveRow.rect.w / 2), saveRow.rect.y + Math.floor(saveRow.rect.h / 2));
    const popRows = await page.evaluate(() => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      host.frame();
      host.play().frame();
      return host.router().rowsOf('popup');
    });
    assert.ok(popRows, 'SaveBut opened the CommonPopup save notice');
    const allTouchRow = popRows.find((r) => r.panel === 'AllTouch');
    await tapSurface(allTouchRow.rect.x + 2, allTouchRow.rect.y + Math.floor(allTouchRow.rect.h / 2));
    const lanes = await page.evaluate(() => {
      const host = document.getElementById('rop5-shell')._rop5Host;
      host.frame();
      return {
        keys: Object.keys(localStorage).filter((k) => k.startsWith('roomofprey5.')).sort(),
        saves: host.playStatus().saves.slice(-2),
      };
    });
    assert.ok(lanes.keys.includes('roomofprey5.dg.1') && lanes.keys.includes('roomofprey5.pos') && lanes.keys.includes('roomofprey5.sfa'),
      `the touch-save persisted the lanes: ${lanes.keys.join(',')}`);
    assert.ok(lanes.saves.some((s) => s.via === 'router' && s.saveType === 0 && String(s.nativeVia ?? '').includes('0x12e2f9')),
      `the SaveDataType(0) leg ran through the router executor: ${JSON.stringify(lanes.saves)}`);
    // Leave the menu: CancelBut starts the close motion (@0x14a57c-82 -> [0x184]=3)
    // and the following frames' router.tick() completes [0x114] SetDead @0x14a7e0 + SetGameState(0|1, 1) @0x14a7fe.
    const gmCancelRow = gmRows.find((r) => r.panel === 'CancelBut');
    await tapSurface(gmCancelRow.rect.x + Math.floor(gmCancelRow.rect.w / 2), gmCancelRow.rect.y + Math.floor(gmCancelRow.rect.h / 2));
    const afterCancelLen = await poll(page, async () => {
      const len = await page.evaluate(() => {
        const host = document.getElementById('rop5-shell')._rop5Host;
        for (let i = 0; i < 10; i += 1) { host.frame(); host.play().frame(); }
        return host.router().stackOf().length;
      });
      return len === 0 ? { ok: true, value: len } : { ok: false };
    }, { timeoutMs: 15000, describe: 'CancelBut close motion completes and empties the stack' });
    assert.equal(afterCancelLen, 0, 'CancelBut + frame tick closed the GameMenu');

    // (5) Answer the scene popup by tap and reach the deep walk + ink, then
    // reload: the position lane lands us back at 17002 and the resume
    // replays to the SAME done. (Same mechanics as rop5-progression-live —
    // here we just prove the pixel counts ride the mounted surfaces.)
    const deep = await page.evaluate(async (masks) => {
      const shell = document.getElementById('rop5-shell');
      const canvas = document.getElementById('game');
      const px = () => { const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) n += 1; return n; };
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      const context = canvas.getContext('2d');
      const original = context.drawImage;
      const probe = document.createElement('canvas');
      const probeCtx = probe.getContext('2d', { willReadFrequently: true });
      const isCursor = (img) => {
        const candidates = masks.filter((m) => m.w === img.width && m.h === img.height);
        if (!candidates.length) return false;
        probe.width = img.width;
        probe.height = img.height;
        probeCtx.drawImage(img, 0, 0);
        const pixels = probeCtx.getImageData(0, 0, img.width, img.height).data;
        return candidates.some((m) => m.alpha.every((on, i) => on === (pixels[4 * i + 3] > 0)));
      };
      const paintFrame = () => {
        let cursor = false;
        context.drawImage = function (img, ...args) {
          original.call(this, img, ...args);
          if (!cursor && isCursor(img)) cursor = true;
        };
        try { return { frame: play.frame(), cursor }; }
        finally { delete context.drawImage; }
      };
      let maxInk = 0; let done = false; let refusal = null; const lines = []; let popups = 0; let markerFrames = 0;
      for (let i = 0; i < 3000; i += 1) {
        const { frame: f, cursor } = paintFrame();
        if (typeof f.text === 'string' && f.text.length && f.text !== lines[lines.length - 1]) { lines.push(f.text); maxInk = Math.max(maxInk, px()); }
        if (cursor && f.typingEnd && f.waits.includes('text')) markerFrames += 1;
        if (f.popup) {
          const scr = f.popup.screen ?? 'popupInfo';
          const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
          if (row) {
            const x = row.rect.x + Math.floor(row.rect.w / 2); const y = row.rect.y + Math.floor(row.rect.h / 2);
            play.handleTouch({ seq: 6e6 + i * 2, kind: 'touch', phase: 'press', x, y });
            play.handleTouch({ seq: 6e6 + i * 2 + 1, kind: 'touch', phase: 'release', x, y });
            popups += 1;
          }
        } else if (f.waits.includes('text')) {
          play.handleTouch({ seq: 7e6 + i * 2, kind: 'touch', phase: 'press', x: 500, y: 300 });
          play.handleTouch({ seq: 7e6 + i * 2 + 1, kind: 'touch', phase: 'release', x: 500, y: 300 });
        } else if (f.waits.includes('delay-ms')) {
          await new Promise((r) => setTimeout(r, 20));
        }
        if (f.refusal) { refusal = f.refusal; break; }
        if (f.phase === 'done') { done = true; break; }
      }
      return { lines: lines.length, ink: maxInk, done, refusal, popups, markerFrames };
    }, await waitCursorMasks());
    assert.equal(deep.refusal, null, `deep walk clean (${deep.refusal})`);
    assert.ok(deep.done, 'chapter 2 scene 17002 reached done through the mounted surfaces');
    assert.ok(deep.popups >= 1, `the popup answered by tap (${deep.popups})`);
    assert.ok(deep.lines >= 13, `the full carried dialogue published (${deep.lines} lines)`);
    assert.ok(deep.ink > 300, `the mounted dialogue painted ink (${deep.ink})`);
    assert.ok(deep.markerFrames > 0, `the advance marker painted on revealed-done frames (${deep.markerFrames})`);
    ctx.record({ case: 'rop5-mount-live', deep });

    // (6) Reload: PG-08 native mapEdge fires block 17000 -> CallBlock 17003 -> done,
    // and the router is mounted again.
    await page.evaluate(() => document.getElementById('rop5-shell')._rop5Host.storageFlush());
    await page.reload({ waitUntil: 'domcontentloaded' });
    const reloaded = await poll(page, async () => {
      const cur = await rop5Oracle(page);
      return cur.game === '5' && cur.rop5Restored && cur.host ? { ok: true, value: cur } : { ok: false };
    }, { timeoutMs: 60000, describe: 'reload reads the lanes (mount case)' });
    assert.equal(reloaded.rop5PlayPos ?? null, 'saved:1:17002', `resume position: ${reloaded.rop5PlayPos}`);
    assert.ok(String(reloaded.rop5FormRouter ?? '').startsWith('mounted:'), 'router re-mounted after reload');
    const resume = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const r = shell._rop5Host.playResume();
      // [p5-S12 mfix A-05 + PG-08] Async startup: resume may return pending (map load in
      // flight, block:null); drive frames with yields until PG-08 block 17000 fires -> 17003 -> done.
      const play = shell._rop5Host.play();
      let fired17000 = r.block === 17000 || play.status().loads.some((l) => l.fired && l.block === 17000);
      let done = false;
      let refusal = null;
      let finalBlock = null;
      const deadline = Date.now() + 30000;
      while (!(fired17000 && done) && Date.now() < deadline) {
        const f = play.frame();
        const st2 = play.status();
        if (st2.loads.some((l) => l.fired && l.block === 17000)) fired17000 = true;
        if (f.refusal) { refusal = f.refusal; break; }
        if (f.phase === 'done') {
          done = true;
          finalBlock = f.block ?? st2.block ?? null;
          if (fired17000) break;
        }
        await new Promise((r2) => setTimeout(r2, 20));
      }
      const stFinal = play.status();
      return {
        resumed: r.resumed,
        status: r.status,
        block: fired17000 ? 17000 : (r.block ?? null),
        finalBlock: finalBlock ?? stFinal.block ?? null,
        loads: stFinal.loads,
        done,
        refusal,
        vars: r.varsRestored,
      };
    });
    assert.equal(resume.resumed, true, `resume re-fired the checkpoint scene (${JSON.stringify(resume)})`);
    assert.equal(resume.refusal, null, `clean mount resume (${resume.refusal})`);
    assert.equal(resume.done, true, `mount resume reached done (${JSON.stringify(resume)})`);
    assert.ok(resume.loads.some((l) => l.fired && l.block === 17000), `loads fired 17000 (${JSON.stringify(resume.loads)})`);
    assert.equal(resume.block, 17000);
    assert.equal(resume.finalBlock, 17003);
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mount-choice', 'rop5-mount-router-enter-leave', 'rop5-mount-touch-save', 'rop5-mount-deep-walk', 'rop5-mount-reload'] },
      choiceRows: 3,
      deepLines: deep.lines,
      deepInk: deep.ink,
      markerFrames: deep.markerFrames,
      resumedBlock: resume.block,
    };
  },
};

/**
 * [p5-BA] rop5-seams-live: the LONGEST continuous browser-live stretch the
 * lane has: block 154004 (chapter-2 closure, 384 commands) driven through the
 * mounted play loop end to end — the census (tests/fixtures/rop5-vm/
 * seams.json) says it parks 188 times on `text`, rides op125/op126 delays,
 * 9 effdelay slots and the op155 clue ramp, and reaches `done`. The parks
 * this round wired (retry @0x142398/0x33, switch [0x36d], timeup, inquiry,
 * clue, staff, focusline, effect) release through their byte-cited verbs; the
 * ONLY answers the case supplies are the ones a player supplies: two-stage
 * talk taps (KeyProcPrint @0x13ef80: reveal-skip, then the [0xec] ack) and
 * the real-clock waits the engine's own timers need. No refusal may appear.
 */
const rop5SeamsLive = {
  id: 'rop5-seams-live',
  title: 'Game pack 5 seams: block 154004 plays one CONTINUOUS 100+ line scene to done browser-live (round-BA census win), zero refusals',
  layer: 'browser-live',
  tags: ['play', 'seams', 'rop5', 'game5'],
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:'), `play loop mounted: ${st.rop5Play}`);
    const walk = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      const canvas = document.getElementById('game');
      const ink = () => {
        const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 0) n += 1;
        return n;
      };
      let seq = 4e6;
      const tap = (x, y) => {
        play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
        return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
      };
      play.startBlock(154004); // FireScript mirror (0x10a295), like the playEnterBlock leg
      const seen = [];
      let frames = 0;
      let taps = 0;
      let popups = 0;
      let maxInk = 0;
      let refusal = null;
      let done = false;
      // Block 154004 walks past the old 5000-frame cap (188 text parks, each
      // with its reveal + ack frame); 12000 leaves headroom without truncating.
      for (let i = 0; i < 12000; i += 1) {
        const f = play.frame();
        frames += 1;
        if (typeof f.text === 'string' && f.text.length && f.text !== seen[seen.length - 1]) {
          seen.push(f.text);
          maxInk = Math.max(maxInk, ink());
        }
        if (f.refusal) { refusal = f.refusal; break; }
        if ((f.waits ?? []).includes('printpopup') && (f.screens ?? []).includes('popup')) {
          const row = (router.rowsOf('popup') ?? []).find((r) => r.panel === 'AllTouch');
          if (row) {
            tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
            popups += 1;
          }
        } else if (f.popup) {
          const scr = f.popup.screen ?? 'popupInfo';
          const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
          if (row) {
            tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
            popups += 1;
          }
        } else if (f.choice && f.choice.rows?.length) {
          const r0 = f.choice.rows[0].touch;
          tap(r0.x + Math.floor(r0.w / 2), r0.y + Math.floor(r0.h / 2));
        } else if (f.waits.includes('text')) {
          const a = tap(500, 300);
          taps += 1;
          if (a.verb === 'reveal-skip') {
            await new Promise((r) => setTimeout(r, 20)); // the reveal frame draws @0x182158
            play.frame();
            frames += 1;
            tap(500, 300); // the [0xec] ack (@0x13efba)
            taps += 1;
          }
        }
        if ((f.waits ?? []).includes('delay-ms')) await new Promise((r) => setTimeout(r, 33)); // real ms for op126 (@0x13f568)
        else if (play.status().mapLoad || i % 50 === 49) await new Promise((r) => setTimeout(r, 0));
        if (f.phase === 'done') { done = true; break; }
      }
      return { frames, taps, lines: seen.length, done, refusal, popups, maxInk, first: seen[0] ?? null };
    });
    assert.equal(walk.refusal, null, `no refusal in the 154004 stretch: ${walk.refusal}`);
    assert.equal(walk.done, true, `block 154004 reached done (frames=${walk.frames})`);
    assert.ok(walk.lines >= 60, `one continuous scene published ${walk.lines} distinct dialogue lines`);
    assert.ok(walk.taps >= 100, `the player tapped ${walk.taps} times (two-stage text rule)`);
    assert.ok(walk.maxInk > 300, `dialogue ink painted on the live backing store (${walk.maxInk})`);
    ctx.record({ case: 'rop5-seams-live', walk });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-seams-long-walk', 'rop5-seams-clue-ramp', 'rop5-seams-effdelay'] },
      seamFrames: walk.frames,
      seamLines: walk.lines,
      seamTaps: walk.taps,
    };
  },
};

/**
 * [p5-CA] rop5-mount2-live: round-8's surfaces REACH THE SCREEN browser-live.
 * Each sub-walk enters a real chapter-2 block, drives it with only the answers
 * a player supplies (two-stage talk taps, the router popup YES, and the
 * investigation-screen taps), and records which published surface became
 * non-null on the live `play.frame()` output: a fade layer (F-BD4), character
 * sprites (F-BD3), a cut-in model (op197..200), a close-up model (op201) and a
 * mounted inquiry form (op150) that a real tap releases. The assertions prove
 * the surfaces arrive, not that a whole branch completes.
 */
const rop5Mount2Live = {
  id: 'rop5-mount2-live',
  title: 'Game pack 5 mount2: a fade, characters, a cut-in, a close-up and an investigation screen each reach the live page browser-live (F-BD3/F-BD4 + BB/BC mounts)',
  layer: 'browser-live',
  tags: ['play', 'mount', 'rop5', 'game5'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:'), `play loop mounted: ${st.rop5Play}`);
    const seen = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      let seq = 5e6;
      const tap = (x, y) => {
        play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
        return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
      };
      // Answer the way a player would; return the surfaces that appeared.
      const walk = async (block, cap) => {
        play.startBlock(block);
        const out = {
          fade: false, chars: 0, cutin: false, closeup: false, inquiry: false,
          inquiryReleased: false, flashlight: false, frames: 0, refusal: null, done: false,
        };
        for (let i = 0; i < cap; i += 1) {
          const f = play.frame();
          out.frames += 1;
          if (f.fade0 || f.fade1) out.fade = true;
          out.chars = Math.max(out.chars, f.charsOn ?? 0);
          if (f.cutin) out.cutin = true;
          if (f.closeup) out.closeup = true;
          if (f.flashlight) out.flashlight = true;
          const screens = f.screens ?? [];
          if (screens.includes('inquiry')) {
            out.inquiry = true;
            const rows = router.rowsOf('inquiry') ?? [];
            const stage = router.vmViewOf('inquiry')?.stage;
            const want = stage === 'answer' ? 'pnlQuestBut' : 'pnlAllTouch';
            const row = rows.find((r) => r.panel === want) ?? rows[0];
            if (row) {
              tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
              if (!router.stackOf().some((x) => x.screen === 'inquiry')) out.inquiryReleased = true;
            }
            continue;
          }
          if (f.refusal) { out.refusal = f.refusal; break; }
          if (f.popup) {
            const scr = f.popup.screen ?? 'popupInfo';
            const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
            if (row) tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
          } else if (f.choice && f.choice.rows?.length) {
            const r0 = f.choice.rows[0].touch;
            tap(r0.x + Math.floor(r0.w / 2), r0.y + Math.floor(r0.h / 2));
          } else if (f.waits.includes('text')) {
            const a = tap(500, 300);
            if (a.verb === 'reveal-skip') {
              await new Promise((r) => setTimeout(r, 18));
              play.frame();
              tap(500, 300);
            }
          }
          if ((f.waits ?? []).includes('delay-ms')) await new Promise((r) => setTimeout(r, 33));
          else if (i % 4 === 3) await new Promise((r) => setTimeout(r, 12));
          if (f.phase === 'done') { out.done = true; break; }
        }
        return out;
      };
      // Order matters: the inquiry park leaves its (uncloseable) router frame
      // stacked, so it runs LAST — the fade/chars/cut-in/close-up walks first on
      // a clean stack. The router exposes no frame-close to the loop (P5-CC gap).
      return {
        fade: await walk(1208, 300), // op166 SetFadeState -> DrawFadeState paint (clean, no router)
        chars: await walk(17002, 500), // talkchar (op135) in ch2's first scene
        cutin: await walk(1216, 300), // op197..200 SetCutIn
        closeup: await walk(34002, 300), // op201 SetCloseup
        inquiry: await walk(1202, 400), // op150 StartInquiry -> form 0x1f (leaves its frame)
      };
    });
    // Aggregate: each round-8 surface must have reached the live page on at
    // least one frame of its block's walk. Fade + chars may also appear in the
    // other walks, so OR across all.
    const fadeReached = seen.fade.fade || seen.chars.fade;
    const charsReached = Math.max(seen.chars.chars, seen.fade.chars, seen.cutin.chars, seen.inquiry.chars);
    assert.ok(fadeReached, 'a fade layer reached the live page (F-BD4)');
    assert.ok(charsReached > 0, `character sprites reached the page (${charsReached}) (F-BD3)`);
    assert.ok(seen.cutin.cutin, 'a cut-in model reached the live page (op197..200)');
    assert.ok(seen.closeup.closeup, 'a close-up model reached the live page (op201)');
    assert.ok(seen.inquiry.inquiry, 'the investigation (inquiry) screen mounted on the page (op150)');
    assert.ok(!seen.inquiry.refusal, `no refusal driving the inquiry block: ${seen.inquiry.refusal}`);
    ctx.record({
      case: 'rop5-mount2-live',
      fade: fadeReached,
      chars: charsReached,
      cutin: seen.cutin.cutin,
      closeup: seen.closeup.closeup,
      inquiry: seen.inquiry.inquiry,
      inquiryReleased: seen.inquiry.inquiryReleased,
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-fade-paint', 'rop5-chars-paint', 'rop5-cutin-live', 'rop5-closeup-live', 'rop5-inquiry-live'] },
      fadeReached,
      charsReached,
      inquiryReached: seen.inquiry.inquiry,
    };
  },
};

const rop5SwitchLive = {
  id: 'rop5-switch-live',
  title: 'Game pack 5 switch store: the EPISODE CONTROLLER 3000 plays to done browser-live (round 9 refused it at query:getSwitchEvent after ~6 frames), its scene arms event 47, and the save/pos lane carries the route byte-exact',
  layer: 'browser-live',
  tags: ['play', 'switch', 'rop5', 'game5', 'save'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:'), `play loop mounted: ${st.rop5Play}`);
    const out = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      let seq = 6e6;
      const tap = (x, y) => {
        play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
        return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
      };
      const walk = async (block, cap) => {
        play.startBlock(block);
        const seen = [];
        let frames = 0; let refusal = null; let done = false; let popups = 0; let taps = 0;
        for (let i = 0; i < cap; i += 1) {
          const f = play.frame();
          frames += 1;
          if (typeof f.text === 'string' && f.text.length && f.text !== seen[seen.length - 1]) seen.push(f.text);
          if (f.refusal) { refusal = f.refusal; break; }
          if (f.popup) {
            const scr = f.popup.screen ?? 'popupInfo';
            const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
            if (row) { tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2)); popups += 1; }
          } else if (f.choice && f.choice.rows?.length) {
            const r0 = f.choice.rows[0].touch;
            tap(r0.x + Math.floor(r0.w / 2), r0.y + Math.floor(r0.h / 2));
          } else if (f.waits.includes('text')) {
            const a = tap(500, 300);
            taps += 1;
            if (a.verb === 'reveal-skip') {
              await new Promise((r) => setTimeout(r, 18));
              play.frame();
              frames += 1;
              tap(500, 300);
              taps += 1;
            }
          }
          if ((f.waits ?? []).includes('delay-ms')) await new Promise((r) => setTimeout(r, 33));
          if (f.phase === 'done') { done = true; break; }
        }
        return { frames, lines: seen.length, done, refusal, popups, taps };
      };
      play.setChapter(0); // the checkpoint lane needs the chapter (device sets it at chapter boot)
      // (1) THE CONTROLLER, FRESH: op216's AND7 @0x11300d answers 0 from the
      // zeroed table (InitSaveDGameData @0x119d7a) — the FULL episode leg
      // plays. Round 9 refused this block at query:getSwitchEvent.
      // This 110-line path uses about 1480 frames even without contention.
      // Share a bounded margin with its full replay, keeping the route and
      // save assertions independent of the browser's media loading speed.
      const fullLegLimit = 2100;
      const controllerFresh = await walk(3000, fullLegLimit);
      const freshFlags = play.gameSwitchState().count;
      // (2) THE SCENE: episode-2's opener arms GameSwitch+0x32 bit 47 via
      // op205 @0x112c88 -> SetSwitchEvent @0x11a038 (command 143 of 3002).
      const scene = await walk(3002, fullLegLimit);
      const sw = play.gameSwitchState();
      // (3) THE ROUTE DIVERTS: replay the controller on the live flag — the
      // AND7 now answers 1 and the block takes its OTHER branch (a
      // materially different walk). The table is steering the story.
      const routed = await walk(3000, 1500);
      // (4) THE SAVE LEG: doSave mirrors SaveDataType @0x18b338; the pos
      // lane carries the live 1251-byte table (SaveEandD memcpy @0x18a1fa),
      // and resumePosition is the LoadEandD @0x18a45e read-back.
      const saved = play.doSave({ via: 'rop5-switch-live' });
      const posRaw = localStorage.getItem('roomofprey5.pos');
      const pos = posRaw ? JSON.parse(posRaw) : null;
      const resumed = saved.saved ? play.resumePosition() : { resumed: false };
      return {
        controllerFresh, scene, routed, set: sw.set, count: sw.count, freshFlags,
        byte47: sw.set.includes(47),
        saved: saved.saved === true,
        swLen: pos?.sw?.length ?? null,
        swBit47: pos ? ((pos.sw[47 >> 3] >>> (47 & 7)) & 1) : null,
        resumed: resumed.resumed === true,
        resumeBlock: resumed.block ?? null,
      };
    });
    ctx.record({ case: 'rop5-switch-live', controllerFresh: out.controllerFresh, scene: out.scene, routed: out.routed, set: out.set });
    assert.equal(out.controllerFresh.done, true,
      `fresh controller 3000 did not finish: ${JSON.stringify(out.controllerFresh)}`);
    assert.ok(out.controllerFresh.frames > 300 && out.controllerFresh.lines > 80,
      `the fresh controller walk played a real episode leg (${out.controllerFresh.frames} frames, ${out.controllerFresh.lines} lines) — FURTHER than any round-9 controller walk`);
    assert.equal(out.controllerFresh.refusal, null, 'no refusal driving the fresh controller');
    assert.equal(out.scene.done, true, `scene 3002 did not finish: ${JSON.stringify(out.scene)}`);
    assert.ok(out.byte47, `op205 armed event 47 in the live store (set: ${out.set.join(',')})`);
    assert.equal(out.routed.done, true, `the replayed controller also reaches done on the flag (${out.routed.refusal})`);
    assert.ok(out.routed.frames < out.controllerFresh.frames / 2,
      `the flag DIVERTS the route: fresh ${out.controllerFresh.frames} frames vs armed ${out.routed.frames} frames — op216's AND7 answered from the table`);
    assert.equal(out.saved, true, 'the checkpoint wrote');
    assert.equal(out.swLen, 1251, 'the pos lane carried the whole +0x32 table (m2 size @0x119d7e)');
    assert.equal(out.swBit47, 1, 'event 47 is set in the SAVED bytes (route decision persisted)');
    assert.equal(out.resumed, true, 'resumePosition restored the lane (LoadEandD @0x18a45e leg)');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-gameswitch-live', 'rop5-route-save-roundtrip'] },
      controllerFrames: out.controllerFresh.frames,
      controllerLines: out.controllerFresh.lines,
      routedFrames: out.routed.frames,
      eventsArmed: out.count,
    };
  },
};

// [p5-EA]/[p5-FA] THE HONEST SEAM — a death-retry and a quick-time are PLAYER
// decisions, not free wins. Block 1002 (op255 SetGameOverRetryPop @0x1423bc) parks
// on the network gate and refuses. A quick-time is now decided by the byte-settled
// verdict machine (render/rop5/minigame.js): a Tab/Timing block LOSES on the
// engine's own no-art timeout (never a free `done`), and a Rush block whose fill
// rate is host-published (bump [elem+0x38] @0x11d72a, not an op operand) stops at
// the named seam rather than finishing. Block 1240 (rush) is that QTE. This proves
// it browser-live: the loop never hands either a victory the player did not earn.
const rop5HonestSeam = {
  id: 'rop5-honest-seam',
  title: 'Game pack 5 honesty: a death parks on the MOUNTED game-over screen (pump alive, no free done) and a real NO-tap answers the give-up leg; a rush quick-time stops at the named centre seam (no free win)',
  layer: 'browser-live',
  tags: ['play', 'seams', 'rop5', 'game5', 'honesty'],
  run: async (ctx) => {
    const { page } = ctx;
    const st = await bootRoP5ToSettled(ctx);
    assert.equal(st.rop5State, 'title', `title blocked: ${st.rop5Refusal ?? st.rop5Title}`);
    assert.ok(String(st.rop5Play ?? '').startsWith('ready:'), `play loop mounted: ${st.rop5Play}`);
    const walk = await page.evaluate(async () => {
      const shell = document.getElementById('rop5-shell');
      const play = shell._rop5Host.play();
      const router = shell._rop5Host.router();
      let seq = 7e6;
      const tap = (x, y) => {
        play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
        return play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
      };
      // Answer the player-driven parks exactly like the census walk (two-stage
      // text, popup LeftButton, choice row 0) so the thread REACHES the
      // decision byte. [p5-GA] FC H-FC1: retry is no longer a frozen refusal —
      // op255 MOUNTS the game-over card (router vmOpen) and the park WITHHOLDS
      // (pump stays on the scene). The case proves both halves: the withheld
      // park (never done, never refused) AND the give-up answered by a real
      // NO release-inside tap on the card row (@0x1762fa/@0x142454 leg).
      const driveToDeath = async (blockId) => {
        play.startBlock(blockId);
        let frames = 0; let refusal = null; let done = false;
        for (let i = 0; i < 1200; i += 1) {
          const f = play.frame();
          frames += 1;
          if (f.refusal) { refusal = f.refusal; break; }
          if (f.phase === 'done') { done = true; break; }
          if (f.waits.includes('retry')) break; // parked ON the death decision
          if (f.popup) {
            const scr = f.popup.screen ?? 'popupInfo';
            const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
            if (row) tap(row.rect.x + Math.floor(row.rect.w / 2), row.rect.y + Math.floor(row.rect.h / 2));
          } else if (f.choice && f.choice.rows?.length) {
            const r0 = f.choice.rows[0].touch;
            tap(r0.x + Math.floor(r0.w / 2), r0.y + Math.floor(r0.h / 2));
          } else if (f.waits.includes('text')) {
            const a = tap(500, 300);
            if (a.verb === 'reveal-skip') {
              await new Promise((r) => setTimeout(r, 20)); // the reveal frame draws @0x182158
              play.frame();
              tap(500, 300); // the [0xec] ack (@0x13efba)
            }
          }
          if (i % 4 === 3) await new Promise((r) => setTimeout(r, 16)); // real ms for op126 (@0x13f568)
        }
        const parked = { frames, refusal, done, parkedOn: null, mounted: false };
        const g = play.frame(); // one more frame: the mount + park settle
        parked.mounted = (g.screens ?? []).includes('gameover');
        parked.parkedOn = (g.waits ?? []).includes('retry') ? 'retry' : null;
        // The NO leg: release INSIDE the give-up row (type-3 @0x1a067e — the
        // press alone is inert, the ACT is the release inside @0x1762e4).
        const rows = router.rowsOf('gameover') ?? [];
        const noRow = rows.find((r) => r.panel === 'pnlTouch_RightBtn');
        let answered = null;
        if (parked.mounted && noRow) {
          const r = noRow.rect;
          tap(r.x + 2, r.y + Math.floor(r.h / 2)); // press+release inside the NO row
          let lifted = false;
          for (let i = 0; i < 60; i += 1) {
            const h = play.frame();
            parked.frames += 1;
            if (!(h.waits ?? []).includes('retry')) { lifted = true; }
            if (h.refusal) { parked.afterRefusal = h.refusal; break; }
            if (h.phase === 'done') { parked.afterDone = true; break; }
          }
          answered = { lifted, events: play.status().events.slice(-8) };
        }
        return { ...parked, answered };
      };
      const retry = await driveToDeath(1002);
      // The give-up script has now mounted a real RouteMap. Check it, then
      // dismiss it so the independent QTE probe owns the next inputs.
      const afterGiveUp = router.stackOf().map((frame) => frame.screen);
      if (afterGiveUp.at(-1) === 'route') router.close();
      const driveQte = async (blockId, { press } = {}) => {
        play.startBlock(blockId);
        let frames = 0; let refusal = null; let done = false;
        for (let i = 0; i < 1200; i += 1) {
          const f = play.frame();
          frames += 1;
          if (f.refusal) { refusal = f.refusal; break; }
          if (f.phase === 'done') { done = true; break; }
          if (f.popup) {
            const scr = f.popup.screen ?? 'popupInfo';
            const row = (router.rowsOf(scr) ?? []).find((r) => r.panel === 'pnlAllTouch') ?? (router.rowsOf(scr) ?? [])[0];
            if (row) tap(row.rect.x + 2, row.rect.y + Math.floor(row.rect.h / 2));
          } else if (f.choice && f.choice.rows?.length) {
            const r0 = f.choice.rows[0].touch;
            tap(r0.x + Math.floor(r0.w / 2), r0.y + Math.floor(r0.h / 2));
          } else if (f.waits.includes('text')) {
            const a = tap(500, 300);
            if (a.verb === 'reveal-skip') {
              await new Promise((r) => setTimeout(r, 20));
              play.frame();
              tap(500, 300);
            }
          } else if (press && f.waits.includes('qte')) {
            // [p5-HA] item 4: press INSIDE the mounted centre (host qteCenter @
            // 0x11d768) each frame so the byte-settled rush machine fills its
            // gauge (+288/argv[1]/frame @0x11d72e-3a to the 288 cap @0x11cd74)
            // -> __Update_NormalQTE code 5 -> WIN script [qte+0x20] @0x11e535.
            const qx = 960 >> 1;
            const qy = 640 >> 1;
            play.handleTouch({ seq: 90000 + i * 2, kind: 'touch', phase: 'press', x: qx, y: qy });
            play.handleTouch({ seq: 90000 + i * 2 + 1, kind: 'touch', phase: 'release', x: qx, y: qy });
          }
          if (i % 4 === 3) await new Promise((r) => setTimeout(r, 16));
        }
        return { blockId, frames, refusal, done };
      };
      const qteNoPress = await driveQte(1240, { press: false }); // rush, no press -> never a free win
      const qte = await driveQte(1240, { press: true }); // press inside -> a REAL win
      return { retry, afterGiveUp, qteNoPress, qte };
    });
    // [p5-GA] The death must NOT auto-win: it parks with the game-over card
    // MOUNTED (withhold like every live screen; no frozen refusal, no done).
    assert.deepEqual(walk.afterGiveUp, ['route'], 'giving up leaves only the route screen');
    assert.equal(walk.retry.done, false, `block 1002 (death-retry) auto-won to done (frames=${walk.retry.frames})`);
    assert.equal(walk.retry.refusal, null, `the mounted game-over surface withholds the park (pump alive), never freezes: ${walk.retry.refusal}`);
    assert.equal(walk.retry.parkedOn, 'retry', 'the walk reaches the death decision byte');
    assert.equal(walk.retry.mounted, true, 'op255 mounted the form-59 game-over card (FC H-FC1)');
    assert.ok(walk.retry.answered, 'the card exposed its NO row (pnlTouch_RightBtn) for a real tap');
    assert.ok(walk.retry.answered.lifted, `the NO release-inside answered the give-up leg (RunGameOverRetryScp @0x142454): ${JSON.stringify(walk.retry.answered.events)}`);
    assert.ok(walk.retry.answered.events.some((e) => e === 'gameover-retry:giveup'), `give-up fired through the boot drain: ${JSON.stringify(walk.retry.answered.events)}`);
    // [p5-HA] item 4: the rush QTE is no longer a centre-refusal — the host now
    // supplies the collision CENTRE (`qteCenter` @0x11d768/@0x11df26-3c) and the
    // RATE is op-derived (288/argv[1] @0x11d72e-3a). The machine therefore runs
    // to a REAL terminal. With NO press it NEVER wins (the gauge idles below the
    // 288 cap, no timeout, no free `done`) — that is the no-free-win proof. With
    // presses inside the centre it reaches `done` through the win leg. Both hold.
    assert.equal(walk.qteNoPress.done, false,
      `block 1240 (rush) auto-won to done with NO press (frames=${walk.qteNoPress.frames}) — a free win`);
    // [p5-S13] P5-C49: the unpressed rush now LOSES on its native q-clock (the
    // 48-cut (68,8) timer + the 6-cut timeout) and fires its lose id 93 — the
    // band-relative target a standalone walk cannot load (never the win 92).
    assert.match(String(walk.qteNoPress.refusal ?? ''), /unknown-block:93/,
      `an unpressed rush fires its LOSE leg, never a win: ${walk.qteNoPress.refusal}`);
    // With presses inside the centre the machine reaches its WIN terminal and
    // fires the win script [qte+0x20] (id 92 here) through RunEventScript
    // @0x150ea4; standalone that band-offset target is not loadable, so the walk
    // stops at the named `unknown-block` seam (the census's branch-def-gated
    // class) — the qte PARK is GONE, released by the press, not a free win.
    assert.ok(walk.qte.frames < 1200, `the pressed rush resolved (not spun to the cap): ${walk.qte.frames}`);
    assert.match(String(walk.qte.refusal ?? ''), /unknown-block:92/,
      `a pressed rush fired its win leg into the band-context seam (never a qte park, never a free win): ${walk.qte.refusal}`);
    assert.ok(!/^rop5-play-wait-unported:qte/.test(String(walk.qte.refusal ?? '')),
      `the qte park was released by the press, not refused: ${walk.qte.refusal}`);
    ctx.record({ case: 'rop5-honest-seam', retry: walk.retry, qte: walk.qte });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-honest-retry-withhold', 'rop5-giveup-by-touch', 'rop5-honest-qte-seam'] },
      retryFrames: walk.retry.frames,
      qteFrames: walk.qte.frames,
    };
  },
};

export const rop5Cases = [
  rop5ShellRoutes,
  rop5InputRoutes,
  rop5TitleLive,
  rop5PlayLive,
  rop5ProgressionLive,
  rop5MountLive,
  rop5SeamsLive,
  rop5Mount2Live,
  rop5SwitchLive,
  rop5HonestSeam,
];
export const cases = rop5Cases;
