// Consolidated unit suite (7 source files): tests/unit/rop1/rop1-browser-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { createRankData, loadRank, PACK1_NATIVE_MAX_RANK_SECONDS, recordHappyEndClear, storeRank } from '../../../src/storage/profile.js';
import { createNativeNetworkMenu } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { createS23Browser } from '../../helpers/rop1-s23-exit-browser.js';
import {
  createRop1FlatView,
  createRop1HostContext,
  disposeRop1HostContext,
  readRop1HostFile,
  readRop1HostSources,
} from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop1-s22-v01-resume-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s22-v01-resume-frame", async () => {
const ROOT = resolve(__TESTS_DIR, '..');

function runNativeLifecycleOracle() {
  const result = spawnSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/rop1-s22-v01-native.py'], {
    cwd: ROOT,
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, PYTHONPATH: '' },
    timeout: 45000,
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

async function withResumeBrowser(run, { mutateSource = null } = {}) {
  const executablePath = [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    chromium.executablePath(),
  ].find(path => path && existsSync(path));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Observation seam only: the pack-1 host calls
    // globalThis.__ROP1_ON_HOST_CONTEXT__ after installing the modular lane
    // stack (src/packs/rop1/adapters/session.js) and before boot, so this flat view
    // reads the live host state/API without touching any guest source.
    await page.addInitScript(({ flatViewSrc, mutate }) => {
      const createRop1FlatView = eval(`(${flatViewSrc})`);
      globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
        const api = c.api;
        const view = createRop1FlatView(c);
        if (mutate) {
          // Approved ROP1-B106 (S22-V01, round 9) counterfactual: mutate the
          // presented LCD texture exactly where the APK pause (0x65534 ->
          // deleteTextures 0x68cd4) and resume (0x65580 -> createTextures
          // 0x68d28 -> NULL texImage2D) do. The chrome.appHidden flag is the
          // single Hide/Show lifecycle site, so each real transition invokes
          // the presenter hook once, including a Show delivered behind a busy
          // frame. The api wrappers below run the same hook when a real
          // delivered Hide/Show changes the flag inside the call itself.
          let presenterHidden = c.state?.chrome?.appHidden === true;
          const noteAppVisibility = (hidden) => {
            if (hidden === presenterHidden) return;
            presenterHidden = hidden;
            if (hidden) globalThis.s22ApkBugPresenter?.pauseDelete?.();
            else globalThis.s22ApkBugPresenter?.resumeRecreateNullAndDraw?.();
          };
          const chromeState = c.state?.chrome;
          if (chromeState && typeof chromeState === 'object') {
            let stored = chromeState.appHidden;
            Object.defineProperty(chromeState, 'appHidden', {
              configurable: true,
              enumerable: true,
              get: () => stored,
              set: (value) => {
                stored = value;
                noteAppVisibility(value === true);
              },
            });
          }
          for (const [name, hidden] of [['onAppHidden', true], ['onAppVisible', false]]) {
            const original = api?.[name];
            if (typeof original !== 'function') continue;
            api[name] = function (...args) {
              const before = c.state?.chrome?.appHidden === true;
              const result = original.apply(this, args);
              const after = c.state?.chrome?.appHidden === true;
              if (before !== after) noteAppVisibility(after);
              return result;
            };
          }
        }
        globalThis.s22V01 = {
          state: () => ({
            screen: view.screen,
            splashPresented: Boolean(view.splash?.presented),
            splashLoadWhat: view.splash?.loadWhat ?? null,
            splashCounter: view.splash?.counter ?? null,
            frame: view.gameFrame,
            appHidden: view.appHidden,
            titleView: view.titleMenu?.state?.view ?? null,
            titleReady: Boolean(
              view.screen === 'title'
              && view.titleMenu?.state
              && (typeof view.titleMenu.isTitleInputOpen !== 'function' || view.titleMenu.isTitleInputOpen())
              && (typeof api.pack1InputLive !== 'function' || api.pack1InputLive())
            ),
            roomReady: Boolean(
              view.screen === 'game'
              && view.session
              && !view.session.pendingLoader
              && view.session.wait !== 'loader'
              && view.lastSnap
              && !view.lastSnap.pendingLoader
            ),
            timer: api.frameLoop?.nativeTimer ? {
              deadline: api.frameLoop.nativeTimer.deadline,
              period: api.frameLoop.nativeTimer.period,
              epoch: api.frameLoop.nativeTimer.epoch,
            } : null,
            miniReady: view.mg?.controller?.ready ?? false,
            miniPresented: Boolean(view.mg?.presentation),
            busy: Boolean(
              api.pack1FrameDelivery?.busy
              || api.frameLoop?.nativeTimer?.busy
              || api.paintOwner?.()?.busy?.()
              || view.titlePaintBusy
            ),
          }),
          setTimerDeadline: value => {
            if (api.frameLoop?.nativeTimer) api.frameLoop.nativeTimer.deadline = value;
          },
          showPrepare: () => (
            api.audioOwner && typeof api.audioOwner.nativeBgmPrepareProgress === 'function'
              ? api.audioOwner.nativeBgmPrepareProgress()
              : null
          ),
          mountMini: id => api.mountMinigame?.(id),
          pollFrameNow: () => {
            const origRaf = globalThis.requestAnimationFrame;
            globalThis.requestAnimationFrame = () => 0;
            try { api.frameLoop(0); } finally { globalThis.requestAnimationFrame = origRaf; }
          },
          now: () => (typeof api.gameTouchClock === 'function' ? api.gameTouchClock() : globalThis.Date.now()),
        };
      };
    }, { flatViewSrc: createRop1FlatView.toString(), mutate: Boolean(mutateSource) });
    await page.route('http://s22v01.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html'
        : path === '/styles.css' ? 'public/styles.css'
          : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) {
        return route.fulfill({ status: 404, body: '' });
      }
      try {
        let body = readFileSync(resolve(ROOT, local));
        if (mutateSource && local.endsWith('.js')) {
          body = Buffer.from(mutateSource(local, body.toString('utf8')), 'utf8');
        }
        const mime = {
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.json': 'application/json',
          '.png': 'image/png',
          '.ogg': 'audio/ogg',
          '.mp3': 'audio/mpeg',
        };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch {
        return route.fulfill({ status: 404, body: '' });
      }
    });
    await page.goto('http://s22v01.test/?game=1');
    await run(page, errors);
  } finally {
    await browser.close();
  }
}

// Native rule & original bug (S22-V01 / Approved ROP1-B106):
// - classes.dex pauseGuestForActivity lambda (0x3ce54) invokes NativeBridge.pause (0x3ce7e)
//   then NativeBridge.surfaceDestroyed (0x3ce84); resumeGuestOnGlThreadIfNeeded (0x3d254)
//   invokes surfaceCreated (0x3d290) then resume (0x3d29a) before NativeBridge.frame (0x3cfb2).
// - libmidas_bridge.so binds slot 0x44 -> nativePauseApp (0x1afe8c, dispatched at 0x1aae8c)
//   and slot 0x48 -> nativeResumeApp (0x1afeac, dispatched at 0x1aaf0c).
// - libroomofprey1.arm32 nativePauseApp (0x65510) calls deleteTextures (0x68cd4 -> ~Texture2D
//   0x69f3c -> destroyTexture 0x69f10); nativeResumeApp (0x65554) calls init2DScreen (0x68f00)
//   and createTextures (0x68d28 -> Texture2D::createTexture 0x69f64), which calls glTexImage2D
//   with NULL pixels (r4=0 at 0x6a008..0x6a028; host 0x1bc7d8 -> 0x1bf4ac returns NULL).
// - Show arms MyTimer_setTimer (0x56818) with delay 30ms; MIDASKernelManager::timerLoop (0x690ec)
//   checks currentTime + 10 > deadline strictly, so nativeLoop (0x6533c) at +0/+10/+20ms runs
//   updateScreen (0x68e2c -> Texture2D::update 0x69e14 -> glDrawArrays) before any glTexSubImage2D.
test('ROP1-B106 (S22-V01): native APK deletes LCD texture on pause and draws NULL-allocated texture before delayed resume timerCB', () => {
  const oracle = runNativeLifecycleOracle();

  assert.deepEqual(
    oracle.dex.pauseLambda.slice(0, 2).map(entry => entry.method),
    [
      'Lio/github/kimd0/modernroomofprey/NativeBridge;.pause',
      'Lio/github/kimd0/modernroomofprey/NativeBridge;.surfaceDestroyed',
    ],
  );
  assert.deepEqual(
    oracle.dex.resumeHelper.map(entry => entry.method),
    [
      'Lio/github/kimd0/modernroomofprey/NativeBridge;.surfaceCreated',
      'Lio/github/kimd0/modernroomofprey/NativeBridge;.resume',
    ],
  );
  assert.deepEqual(
    oracle.dex.onDrawFrameHead.slice(0, 2).map(entry => entry.method),
    [
      'Lio/github/kimd0/modernroomofprey/MainActivity$GameSurface;.resumeGuestOnGlThreadIfNeeded',
      'Lio/github/kimd0/modernroomofprey/NativeBridge;.frame',
    ],
  );

  assert.equal(oracle.host.slots['0x44'], 'Java_co_kr_eamobile_CletEntry_nativePauseApp');
  assert.equal(oracle.host.slots['0x48'], 'Java_co_kr_eamobile_CletEntry_nativeResumeApp');
  assert.equal(oracle.host.nullGuestPointerTranslated, 0);
  assert.deepEqual(oracle.host.postFrameExitConsumed, [1, 0]);

  assert.deepEqual(oracle.guest.pauseEvents, [{ op: 'glDeleteTextures', ids: [1] }]);
  assert.equal(oracle.guest.texClearedOnPause, true);
  assert.equal(oracle.guest.cpuFramebufferNonBlackWords, 240 * 400);

  const texAlloc = oracle.guest.resumeEvents.find(event => event.op === 'glTexImage2D');
  assert.deepEqual(texAlloc, {
    op: 'glTexImage2D',
    width: 256,
    height: 512,
    border: 0,
    format: 6407,
    type: 33635,
    pixels: 0,
  });
  assert.equal(
    oracle.guest.resumeEvents.some(event => event.op === 'glTexSubImage2D'),
    false,
    'nativeResumeApp/createTextures does not upload retained CPU LCD pixels',
  );

  assert.deepEqual(oracle.guest.loops, [
    { time: 1000, timerCallbacks: 0, uploads: 0, draws: 1 },
    { time: 1010, timerCallbacks: 0, uploads: 0, draws: 1 },
    { time: 1020, timerCallbacks: 0, uploads: 0, draws: 1 },
    { time: 1021, timerCallbacks: 1, uploads: 0, draws: 1 },
  ]);
});

// Approved ROP1-B106 (S22-V01, round 9): keep the presented LCD frame live across
// ordinary browser hide/show on automatic startup EA splash (p/RMH), title, room, and minigame.
test('Approved ROP1-B106 (S22-V01): real hide/show preserves the presented LCD frame before the 30ms Show timer on splash, title, room, and minigame', async () => {
  await withResumeBrowser(async (page, errors) => {
    const verifyHideShowAtCurrentScreen = async label => {
      // Wait for an idle guest frame and atomically hold the next scheduled tick
      // so neither an in-flight frame finish nor a ResizeObserver/rAF mutates pixels mid-capture.
      await page.waitForFunction(() => {
        const st = globalThis.s22V01?.state();
        if (!st || st.busy) return false;
        globalThis.__s22SavedDeadline = st.timer?.deadline ?? null;
        globalThis.s22V01.setTimerDeadline(Math.trunc(globalThis.s22V01.now()) + 60000);
        return true;
      });
      await page.evaluate(() => new Promise(resolveFrame => {
        globalThis.requestAnimationFrame(() => resolveFrame());
      }));
      const savedBeforeDeadline = await page.evaluate(() => globalThis.__s22SavedDeadline ?? null);
      const beforeShot = await page.screenshot({ clip: { x: 0, y: 0, width: 360, height: 640 } });

      const transition = await page.evaluate(async prevDeadline => {
        if (prevDeadline !== null) globalThis.s22V01.setTimerDeadline(prevDeadline);
        const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
        const gl = visible.getContext('webgl');
        const readBoundTexture240x400 = () => {
          const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
          if (!tex) return { nonBlack: 0, hash: 0 };
          const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
          const fbo = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          const pixels = new Uint8Array(240 * 400 * 4);
          gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
          gl.deleteFramebuffer(fbo);
          let nonBlack = 0;
          let hash = 0x811c9dc5;
          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
            for (let c = 0; c < 4; c++) {
              hash ^= pixels[i + c];
              hash = Math.imul(hash, 0x01000193) >>> 0;
            }
          }
          return { nonBlack, hash: hash >>> 0 };
        };

        const beforeTex = readBoundTexture240x400();
        const calls = { deleteTexture: 0, texImage2D: 0, texSubImage2D: 0, drawArrays: 0 };
        const orig = {};
        for (const name of Object.keys(calls)) {
          orig[name] = gl[name].bind(gl);
          gl[name] = (...args) => {
            calls[name]++;
            return orig[name](...args);
          };
        }

        let hiddenFlag = true;
        Object.defineProperty(globalThis.document, 'hidden', { configurable: true, get: () => hiddenFlag });
        Object.defineProperty(globalThis.document, 'visibilityState', {
          configurable: true,
          get: () => (hiddenFlag ? 'hidden' : 'visible'),
        });
        globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
        globalThis.window.dispatchEvent(new globalThis.PageTransitionEvent('pagehide', { persisted: true }));
        const hiddenDelivered = globalThis.s22V01.state().appHidden;

        hiddenFlag = false;
        globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
        globalThis.window.dispatchEvent(new globalThis.PageTransitionEvent('pageshow', { persisted: true }));

        // Drive the first resumed onDrawFrame (DEX 0x3cfac..0x3cfb2 -> frameLoop):
        // pack1FrameDelivery.retry() delivers Show (awaiting any async BGM prepare batch step
        // via microtask hops instead of macrotask setTimeout so CPU load cannot slip past the
        // 30ms reservation before sampling resumeNow and polling inside that 30ms window).
        globalThis.s22V01.pollFrameNow();
        const settleStart = globalThis.Date.now();
        while (globalThis.s22V01.state().appHidden && globalThis.Date.now() - settleStart < 10000) {
          const pending = globalThis.s22V01.showPrepare();
          if (pending) {
            await Promise.resolve(pending).then(() => {}, () => {});
            for (let hop = 0; hop < 8 && globalThis.s22V01.state().appHidden; hop++) {
              await Promise.resolve();
            }
          } else {
            await new Promise(resolveTurn => {
              const ch = new globalThis.MessageChannel();
              ch.port1.onmessage = () => resolveTurn();
              ch.port2.postMessage(null);
            });
          }
        }
        const resumeNow = Math.trunc(globalThis.s22V01.now());
        globalThis.s22V01.pollFrameNow();
        const shownState = globalThis.s22V01.state();
        const armedDeadline = shownState.timer?.deadline ?? null;

        const afterTex = readBoundTexture240x400();
        const glError = gl.getError();
        for (const name of Object.keys(calls)) gl[name] = orig[name];
        delete globalThis.document.hidden;
        delete globalThis.document.visibilityState;

        // Hold the post-Show timer during screenshot IPC so we capture the exact pre-timerCB frame.
        globalThis.s22V01.setTimerDeadline(Math.trunc(globalThis.s22V01.now()) + 60000);
        return {
          beforeTex,
          afterTex,
          calls,
          hiddenDelivered,
          shownAppHidden: shownState.appHidden,
          resumeDelayMs: armedDeadline !== null ? armedDeadline - resumeNow : null,
          armedDeadline,
          glError,
        };
      }, savedBeforeDeadline);

      const afterShot = await page.screenshot({ clip: { x: 0, y: 0, width: 360, height: 640 } });
      await page.evaluate(armedDeadline => {
        if (armedDeadline !== null) globalThis.s22V01.setTimerDeadline(armedDeadline);
      }, transition.armedDeadline);

      assert.equal(transition.hiddenDelivered, true, `${label}: hide transitions appHidden`);
      assert.equal(transition.shownAppHidden, false, `${label}: show clears appHidden`);
      assert.ok(
        transition.resumeDelayMs >= 25 && transition.resumeDelayMs <= 100,
        `${label}: Show armed 30ms pre-timerCB window (got ${transition.resumeDelayMs}ms)`,
      );
      assert.ok(transition.beforeTex.nonBlack > 1000, `${label}: non-black frame before hide`);
      assert.deepEqual(
        transition.calls,
        { deleteTexture: 0, texImage2D: 0, texSubImage2D: 0, drawArrays: 0 },
        `${label}: no texture deletion, NULL allocation, or unuploaded draw during hide/show pre-timer window`,
      );
      assert.deepEqual(
        transition.afterTex,
        transition.beforeTex,
        `${label}: bound 240x400 LCD texture keeps identical checksum across hide/show`,
      );
      assert.equal(transition.glError, 0, `${label}: clean WebGL state`);
      assert.equal(Buffer.compare(beforeShot, afterShot), 0, `${label}: visible composited pixels preserved`);
    };

    // 1. Automatic EA Mobile startup splash (p/RMH).
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'splash' && st.splashPresented && st.splashLoadWhat === 0 && !st.busy;
    });
    await verifyHideShowAtCurrentScreen('splash');

    // 2. Title screen once input gate (> 9) opens.
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'title' && st.frame > 9 && st.titleReady && !st.busy;
    });
    await verifyHideShowAtCurrentScreen('title');

    // 3. Room gameplay.
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'title' && st.titleReady && !st.busy;
    });
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'title' && st.titleView === 'main' && !st.busy;
    });
    for (let i = 0; i < 12 && await page.evaluate(() => globalThis.s22V01.state().screen === 'title'); i++) {
      await page.waitForFunction(() => !globalThis.s22V01.state().busy);
      if (await page.evaluate(() => globalThis.s22V01.state().screen !== 'title')) break;
      await page.keyboard.press('5');
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.roomReady && st.frame >= 14 && !st.busy;
    });
    await verifyHideShowAtCurrentScreen('room');

    // 4. Mounted minigame surface sharing the single presenter.
    await page.evaluate(() => globalThis.s22V01.mountMini(0));
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.miniReady && st.miniPresented && !st.busy;
    });
    await verifyHideShowAtCurrentScreen('minigame');

    assert.deepEqual(errors, []);
  });
});

// Approved ROP1-B106 (S22-V01, round 9): when WebGL context is actually lost on hide and
// restored on resume before the 30ms Show timer fires, rop1-nearest.js uploads lastFrame
// immediately after NULL texImage2D allocation and before drawArrays.
test('Approved ROP1-B106 (S22-V01): WebGL context restore on resume uploads lastFrame before first draw without waiting 30ms', async () => {
  await withResumeBrowser(async (page, errors) => {
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'title' && st.frame > 9 && !st.busy;
    });

    const before = await page.evaluate(() => {
      let hiddenFlag = true;
      globalThis.s22V01SetHidden = next => { hiddenFlag = next; };
      Object.defineProperty(globalThis.document, 'hidden', { configurable: true, get: () => hiddenFlag });
      Object.defineProperty(globalThis.document, 'visibilityState', {
        configurable: true,
        get: () => (hiddenFlag ? 'hidden' : 'visible'),
      });
      globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));

      // Read the frozen last-presented frame at pause time before losing the GL context.
      const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const gl = visible.getContext('webgl');
      const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const pixels = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      let nonBlack = 0;
      let hash = 0x811c9dc5;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
        for (let c = 0; c < 4; c++) {
          hash ^= pixels[i + c];
          hash = Math.imul(hash, 0x01000193) >>> 0;
        }
      }
      globalThis.s22V01LoseExt = gl.getExtension('WEBGL_lose_context');
      globalThis.s22V01LoseExt.loseContext();
      return { nonBlack, hash: hash >>> 0 };
    });
    assert.ok(before.nonBlack > 1000);
    await page.waitForFunction(() => globalThis.document.querySelector('[data-rop1-presentation="nearest"]').style.display === 'none');

    // Resume and restore context before the 30ms Show timer fires; trace GL order on restore.
    const restored = await page.evaluate(async () => {
      const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const gl = visible.getContext('webgl');
      const sequence = [];
      const origTexImage = gl.texImage2D.bind(gl);
      const origTexSubImage = gl.texSubImage2D.bind(gl);
      const origDraw = gl.drawArrays.bind(gl);
      gl.texImage2D = (...args) => { sequence.push('texImage2D'); return origTexImage(...args); };
      gl.texSubImage2D = (...args) => { sequence.push('texSubImage2D'); return origTexSubImage(...args); };
      gl.drawArrays = (...args) => { sequence.push('drawArrays'); return origDraw(...args); };

      const restoredDone = new Promise(resolveRestore => {
        visible.addEventListener('webglcontextrestored', () => resolveRestore(), { once: true });
      });
      globalThis.s22V01SetHidden(false);
      globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
      globalThis.s22V01.pollFrameNow();
      while (globalThis.s22V01.state().appHidden) {
        const pending = globalThis.s22V01.showPrepare();
        if (pending) {
          await Promise.resolve(pending).then(() => {}, () => {});
          for (let hop = 0; hop < 8 && globalThis.s22V01.state().appHidden; hop++) {
            await Promise.resolve();
          }
        } else break;
      }
      // Hold the 30ms Show timer deadline far ahead while restoring so only rop1-nearest's
      // immediate restoration upload can populate the recreated 256x512 texture.
      globalThis.s22V01.setTimerDeadline(Math.trunc(globalThis.s22V01.now()) + 60000);
      globalThis.s22V01LoseExt.restoreContext();
      await restoredDone;

      gl.texImage2D = origTexImage;
      gl.texSubImage2D = origTexSubImage;
      gl.drawArrays = origDraw;
      delete globalThis.document.hidden;
      delete globalThis.document.visibilityState;

      const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const pixels = new Uint8Array(240 * 400 * 4);
      gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      let nonBlack = 0;
      let hash = 0x811c9dc5;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
        for (let c = 0; c < 4; c++) {
          hash ^= pixels[i + c];
          hash = Math.imul(hash, 0x01000193) >>> 0;
        }
      }

      const drawn = new Uint8Array(visible.width * visible.height * 4);
      gl.readPixels(0, 0, visible.width, visible.height, gl.RGBA, gl.UNSIGNED_BYTE, drawn);
      let drawnNonBlack = 0;
      for (let i = 0; i < drawn.length; i += 4) {
        if (drawn[i] || drawn[i + 1] || drawn[i + 2]) drawnNonBlack++;
      }

      return {
        sequence,
        displayStyle: visible.style.display,
        nonBlack,
        hash: hash >>> 0,
        drawnNonBlack,
      };
    });

    assert.deepEqual(
      restored.sequence,
      ['texImage2D', 'texSubImage2D', 'drawArrays'],
      'recreated 256x512 texture uploads lastFrame before first drawArrays',
    );
    assert.equal(restored.displayStyle, '');
    assert.equal(restored.nonBlack, before.nonBlack);
    assert.equal(restored.hash, before.hash);
    assert.ok(restored.drawnNonBlack > 1000, 'restored WebGL drawing buffer immediately contains non-black frame');
    assert.deepEqual(errors, []);
  });
});

// Controlled counterfactual (S22-V01 / Approved ROP1-B106):
// - Pause deletes the LCD texture: nativePauseApp (0x65510, bl 0x65534 -> deleteTextures 0x68cd4
//   -> ~Texture2D 0x69f3c -> destroyTexture 0x69f10).
// - Resume recreates 256x512 storage with NULL pixels: nativeResumeApp (0x65554, bl 0x65578/0x65580
//   -> createTextures 0x68d28 -> Texture2D::createTexture 0x69f64, r4=0 at 0x6a008..0x6a028).
// - MainFrame_ShowNotify (0x4e264 -> MyTimer_setTimer 0x56818) delays timerCB by 30ms and
//   MIDASKernelManager::timerLoop (0x690ec, 0x69220/0x69224) requires currentTime + 10 > deadline,
//   so nativeLoop (0x6533c -> updateScreen 0x68e2c -> Texture2D::update 0x69e14 -> glDrawArrays)
//   draws the NULL-allocated texture before any glTexSubImage2D upload, whereas the unmutated port
//   keeps the presented LCD frame across Hide/Show.
test('Approved ROP1-B106 (S22-V01): counterfactual APK NULL-recreation without immediate upload flashes empty texture before 30ms Show timer', async () => {
  const probeTitleHideShow = async (page, errors, { checkPostTimerRecovery = false } = {}) => {
    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      return st?.screen === 'title' && st.frame > 9 && st.titleReady && !st.busy;
    });

    await page.waitForFunction(() => {
      const st = globalThis.s22V01?.state();
      if (!st || st.busy) return false;
      globalThis.__s22SavedDeadline = st.timer?.deadline ?? null;
      globalThis.s22V01.setTimerDeadline(Math.trunc(globalThis.s22V01.now()) + 60000);
      return true;
    });
    await page.evaluate(() => new Promise(resolveFrame => {
      globalThis.requestAnimationFrame(() => resolveFrame());
    }));
    const savedBeforeDeadline = await page.evaluate(() => globalThis.__s22SavedDeadline ?? null);
    const beforeShot = await page.screenshot({ clip: { x: 0, y: 0, width: 360, height: 640 } });

    const transition = await page.evaluate(async prevDeadline => {
      if (prevDeadline !== null) globalThis.s22V01.setTimerDeadline(prevDeadline);
      const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
      const gl = visible.getContext('webgl');
      const readBoundTexture240x400 = () => {
        const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
        if (!tex || !gl.isTexture(tex)) return { bound: false, nonBlack: 0, hash: 0 };
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        const pixels = new Uint8Array(240 * 400 * 4);
        gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.deleteFramebuffer(fbo);
        let nonBlack = 0;
        let hash = 0x811c9dc5;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
          for (let c = 0; c < 4; c++) {
            hash ^= pixels[i + c];
            hash = Math.imul(hash, 0x01000193) >>> 0;
          }
        }
        return { bound: true, nonBlack, hash: hash >>> 0 };
      };
      const readDrawingBufferNonBlack = () => {
        const pixels = new Uint8Array(visible.width * visible.height * 4);
        gl.readPixels(0, 0, visible.width, visible.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        let nonBlack = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
        }
        return nonBlack;
      };

      const logBeforeHide = [...(globalThis.s22ApkBugLog ?? [])];
      const texBeforeHide = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const textureBoundBeforeHide = Boolean(texBeforeHide) && gl.isTexture(texBeforeHide);
      const beforeTex = readBoundTexture240x400();

      const glOps = [];
      let nullTexAlloc = null;
      const origDeleteTexture = gl.deleteTexture.bind(gl);
      const origTexImage2D = gl.texImage2D.bind(gl);
      const origTexSubImage2D = gl.texSubImage2D.bind(gl);
      const origDrawArrays = gl.drawArrays.bind(gl);
      gl.deleteTexture = (...args) => {
        glOps.push('deleteTexture');
        return origDeleteTexture(...args);
      };
      gl.texImage2D = (...args) => {
        if (args.length >= 9 && args[8] === null) {
          nullTexAlloc = { width: args[3], height: args[4], border: args[5] };
          glOps.push('texImage2D(null)');
        } else {
          glOps.push('texImage2D(upload)');
        }
        return origTexImage2D(...args);
      };
      gl.texSubImage2D = (...args) => {
        glOps.push('texSubImage2D');
        return origTexSubImage2D(...args);
      };
      gl.drawArrays = (...args) => {
        glOps.push('drawArrays');
        return origDrawArrays(...args);
      };

      let hiddenFlag = true;
      Object.defineProperty(globalThis.document, 'hidden', { configurable: true, get: () => hiddenFlag });
      Object.defineProperty(globalThis.document, 'visibilityState', {
        configurable: true,
        get: () => (hiddenFlag ? 'hidden' : 'visible'),
      });
      globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
      globalThis.window.dispatchEvent(new globalThis.PageTransitionEvent('pagehide', { persisted: true }));
      const hiddenDelivered = globalThis.s22V01.state().appHidden;
      const logAfterHide = [...(globalThis.s22ApkBugLog ?? [])];
      const hideGlOps = glOps.splice(0);
      const texAfterHide = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const textureBoundAfterHide = Boolean(texAfterHide) && gl.isTexture(texAfterHide);

      hiddenFlag = false;
      globalThis.document.dispatchEvent(new globalThis.Event('visibilitychange'));
      globalThis.window.dispatchEvent(new globalThis.PageTransitionEvent('pageshow', { persisted: true }));

      globalThis.s22V01.pollFrameNow();
      const settleStart = globalThis.Date.now();
      while (globalThis.s22V01.state().appHidden && globalThis.Date.now() - settleStart < 10000) {
        const pending = globalThis.s22V01.showPrepare();
        if (pending) {
          await Promise.resolve(pending).then(() => {}, () => {});
          for (let hop = 0; hop < 8 && globalThis.s22V01.state().appHidden; hop++) {
            await Promise.resolve();
          }
        } else {
          await new Promise(resolveTurn => {
            const ch = new globalThis.MessageChannel();
            ch.port1.onmessage = () => resolveTurn();
            ch.port2.postMessage(null);
          });
        }
      }
      const drawnAfterShowNonBlack = readDrawingBufferNonBlack();
      const resumeNow = Math.trunc(globalThis.s22V01.now());
      globalThis.s22V01.pollFrameNow();
      const shownState = globalThis.s22V01.state();
      const armedDeadline = shownState.timer?.deadline ?? null;

      const texAfterShow = gl.getParameter(gl.TEXTURE_BINDING_2D);
      const textureBoundAfterShow = Boolean(texAfterShow) && gl.isTexture(texAfterShow);
      const newTextureBoundAfterShow = textureBoundAfterShow && texAfterShow !== texBeforeHide;
      const sameTextureBoundAfterShow = textureBoundAfterShow && texAfterShow === texBeforeHide;
      const showGlOps = glOps.splice(0);
      const logAfterShow = [...(globalThis.s22ApkBugLog ?? [])];
      const afterTex = readBoundTexture240x400();
      const glError = gl.getError();

      gl.deleteTexture = origDeleteTexture;
      gl.texImage2D = origTexImage2D;
      gl.texSubImage2D = origTexSubImage2D;
      gl.drawArrays = origDrawArrays;
      delete globalThis.document.hidden;
      delete globalThis.document.visibilityState;

      globalThis.s22V01.setTimerDeadline(Math.trunc(globalThis.s22V01.now()) + 60000);
      return {
        frameAtShow: shownState.frame,
        logBeforeHide,
        logAfterHide,
        logAfterShow,
        textureBoundBeforeHide,
        textureBoundAfterHide,
        textureBoundAfterShow,
        newTextureBoundAfterShow,
        sameTextureBoundAfterShow,
        hideGlOps,
        showGlOps,
        nullTexAlloc,
        beforeTex,
        afterTex,
        drawnAfterShowNonBlack,
        hiddenDelivered,
        shownAppHidden: shownState.appHidden,
        resumeDelayMs: armedDeadline !== null ? armedDeadline - resumeNow : null,
        armedDeadline,
        glError,
      };
    }, savedBeforeDeadline);

    const afterShot = await page.screenshot({ clip: { x: 0, y: 0, width: 360, height: 640 } });
    await page.evaluate(armedDeadline => {
      if (armedDeadline !== null) globalThis.s22V01.setTimerDeadline(armedDeadline);
    }, transition.armedDeadline);

    let postTimerNonBlack = null;
    if (checkPostTimerRecovery) {
      await page.waitForFunction(prevFrame => {
        const st = globalThis.s22V01?.state();
        return st?.screen === 'title' && st.frame !== prevFrame && !st.busy;
      }, transition.frameAtShow);
      postTimerNonBlack = await page.evaluate(() => {
        const visible = globalThis.document.querySelector('[data-rop1-presentation="nearest"]');
        const gl = visible.getContext('webgl');
        const tex = gl.getParameter(gl.TEXTURE_BINDING_2D);
        if (!tex || !gl.isTexture(tex)) return 0;
        const prevFbo = gl.getParameter(gl.FRAMEBUFFER_BINDING);
        const fbo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        const pixels = new Uint8Array(240 * 400 * 4);
        gl.readPixels(0, 0, 240, 400, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.bindFramebuffer(gl.FRAMEBUFFER, prevFbo);
        gl.deleteFramebuffer(fbo);
        let nonBlack = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] || pixels[i + 1] || pixels[i + 2]) nonBlack++;
        }
        return nonBlack;
      });
    }

    assert.deepEqual(errors, []);
    return { ...transition, beforeShot, afterShot, postTimerNonBlack };
  };

  // Structural source checks over the modular hide/show lifecycle lane plus
  // the presenter-hook counterfactual installed at runtime by the page init
  // script. The one lifecycle write in each of onAppHidden/onAppVisible is the
  // single counterfactual site, and createRop1ChromeState keeps the untouched
  // `appHidden: false` default.
  const frameLoopSource = readRop1HostFile('src/packs/rop1/adapters/frame-loop.js');
  const hostStateSource = readRop1HostFile('src/packs/rop1/adapters/state.js');
  const hideAnchor = /export function onAppHidden\b[\s\S]*?\r?\n  chrome\.appHidden = true;/g;
  const showAnchor = /export function onAppVisible\b[\s\S]*?\r?\n  chromeBucket\(c\)\.appHidden = false;/g;
  const hideMatches = [...frameLoopSource.matchAll(hideAnchor)];
  const showMatches = [...frameLoopSource.matchAll(showAnchor)];
  const onAppHiddenStart = frameLoopSource.indexOf('export function onAppHidden(');
  const onAppVisibleStart = frameLoopSource.indexOf('export function onAppVisible(');
  const isAppHiddenStart = frameLoopSource.indexOf('export function isAppHidden(');
  const chromeDecl = /function createRop1ChromeState\(\) \{[\s\S]*?\r?\n  \};/.exec(hostStateSource);

  const mutation = {
    nearestLoads: 0,
    nearestMatches: 0,
    appLoads: 0,
    hideMatches: hideMatches.length,
    hideInsideOnAppHidden: hideMatches.length === 1
      && hideMatches[0].index === onAppHiddenStart
      && hideMatches[0].index + hideMatches[0][0].length < onAppVisibleStart,
    hideSiteCount: (frameLoopSource.match(/chrome\.appHidden = true;/g) ?? []).length,
    showMatches: showMatches.length,
    showInsideOnAppVisible: showMatches.length === 1
      && showMatches[0].index === onAppVisibleStart
      && showMatches[0].index + showMatches[0][0].length < isAppHiddenStart,
    showSiteCount: (frameLoopSource.match(/chromeBucket\(c\)\.appHidden = false;/g) ?? []).length,
    declUntouched: Boolean(chromeDecl) && /\bappHidden: false,/.test(chromeDecl[0]),
  };

  let counterfactual;
  await withResumeBrowser(async (page, errors) => {
    counterfactual = await probeTitleHideShow(page, errors, { checkPostTimerRecovery: true });
  }, {
    mutateSource(local, text) {
      if (local === 'src/platform/adapters/nearest-presenter.js') {
        mutation.nearestLoads += 1;
        const presenterReturn = 'return (layout.presenter = { present, dispose });';
        mutation.nearestMatches = text.split(presenterReturn).length - 1;
        return text.replace(
          presenterReturn,
          `globalThis.s22ApkBugLog = [];
          globalThis.s22ApkBugPresenter = {
            pauseDelete() {
              globalThis.s22ApkBugLog.push('pauseDelete');
              if (state.texture) { gl.deleteTexture(state.texture); state.texture = null; }
            },
            resumeRecreateNullAndDraw() {
              globalThis.s22ApkBugLog.push('resumeRecreateNullAndDraw');
              state.texture = gl.createTexture();
              gl.bindTexture(gl.TEXTURE_2D, state.texture);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
              gl.clear(gl.COLOR_BUFFER_BIT);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            },
          };
          return (layout.presenter = { present, dispose });`,
        );
      }
      if (local === 'src/packs/rop1/adapters/frame-loop.js') {
        // The modular Hide/Show lifecycle lane is served once per page; the
        // counterfactual presenter hook is installed by the host-context init
        // script, never by rewriting guest source.
        mutation.appLoads += 1;
        return text;
      }
      return text;
    },
  });

  assert.deepEqual(mutation, {
    nearestLoads: 1,
    nearestMatches: 1,
    appLoads: 1,
    hideMatches: 1,
    hideInsideOnAppHidden: true,
    hideSiteCount: 1,
    showMatches: 1,
    showInsideOnAppVisible: true,
    showSiteCount: 1,
    declUntouched: true,
  }, 'counterfactual runtime hook binds the one hide/show lifecycle site in the modular frame-loop lane without touching the chrome appHidden default');

  assert.deepEqual(counterfactual.logBeforeHide, [], 'resume recreation hook does not run at module initialisation');
  assert.deepEqual(counterfactual.logAfterHide, ['pauseDelete'], 'pause deletes LCD texture on Hide');
  assert.deepEqual(
    counterfactual.logAfterShow,
    ['pauseDelete', 'resumeRecreateNullAndDraw'],
    'resume recreates NULL-allocated texture and draws on Show',
  );
  assert.equal(counterfactual.hiddenDelivered, true);
  assert.equal(counterfactual.shownAppHidden, false);
  assert.ok(
    counterfactual.resumeDelayMs >= 20 && counterfactual.resumeDelayMs <= 100,
    `Show armed 30ms pre-timerCB window (got ${counterfactual.resumeDelayMs}ms)`,
  );
  assert.equal(counterfactual.textureBoundBeforeHide, true);
  assert.equal(counterfactual.textureBoundAfterHide, false);
  assert.equal(counterfactual.textureBoundAfterShow, true, 'valid WebGLTexture is bound after Show');
  assert.equal(counterfactual.newTextureBoundAfterShow, true, 'new WebGLTexture is bound after Show');
  assert.deepEqual(counterfactual.hideGlOps, ['deleteTexture']);
  assert.deepEqual(
    counterfactual.showGlOps,
    ['texImage2D(null)', 'drawArrays'],
    'native Show order allocates texImage2D(NULL) then draws with no texImage2D/texSubImage2D upload in between',
  );
  assert.deepEqual(counterfactual.nullTexAlloc, { width: 256, height: 512, border: 0 });
  assert.ok(counterfactual.beforeTex.nonBlack > 1000);
  assert.equal(
    counterfactual.afterTex.nonBlack,
    0,
    'recreated 256x512 bound texture is empty before the 30ms Show timer uploads',
  );
  assert.equal(
    counterfactual.drawnAfterShowNonBlack,
    0,
    'pre-timer drawArrays renders an empty frame into the WebGL drawing buffer',
  );
  assert.notEqual(
    Buffer.compare(counterfactual.beforeShot, counterfactual.afterShot),
    0,
    'counterfactual visibly flashes an empty frame before the 30ms Show timer',
  );
  assert.ok(
    counterfactual.postTimerNonBlack > 1000,
    'delayed 30ms Show timer subsequently uploads title pixels into the recreated texture',
  );
  assert.equal(counterfactual.glError, 0);

  let unmutated;
  await withResumeBrowser(async (page, errors) => {
    unmutated = await probeTitleHideShow(page, errors);
  });

  assert.equal(unmutated.hiddenDelivered, true);
  assert.equal(unmutated.shownAppHidden, false);
  assert.ok(
    unmutated.resumeDelayMs >= 20 && unmutated.resumeDelayMs <= 100,
    `unmutated Show armed 30ms pre-timerCB window (got ${unmutated.resumeDelayMs}ms)`,
  );
  assert.equal(unmutated.textureBoundBeforeHide, true);
  assert.equal(unmutated.textureBoundAfterHide, true);
  assert.equal(unmutated.textureBoundAfterShow, true);
  assert.equal(unmutated.sameTextureBoundAfterShow, true);
  assert.equal(unmutated.newTextureBoundAfterShow, false);
  assert.deepEqual(unmutated.hideGlOps, []);
  assert.deepEqual(unmutated.showGlOps, []);
  assert.ok(unmutated.beforeTex.nonBlack > 1000);
  assert.deepEqual(unmutated.afterTex, unmutated.beforeTex, 'real path preserves bound 240x400 LCD texture');
  assert.equal(
    Buffer.compare(unmutated.beforeShot, unmutated.afterShot),
    0,
    'real unmutated path keeps the presented frame before the 30ms Show timer',
  );
  assert.equal(unmutated.glError, 0);
});

test('Approved ROP1-B106 (S22-V01, round 9): approval markers document both port sites while keeping pack-2 display intact', () => {
  const nearestSource = readFileSync(resolve(ROOT, 'src/platform/adapters/nearest-presenter.js'), 'utf8');
  const appSource = readRop1HostSources();
  const displaySource = readFileSync(resolve(ROOT, 'src/platform/classic/rop1-display.js'), 'utf8');

  assert.match(
    nearestSource,
    /Approved ROP1-B106 \(S22-V01, round 9\)/,
    'src/platform/adapters/nearest-presenter.js marks Approved ROP1-B106 (S22-V01, round 9)',
  );
  assert.match(
    appSource,
    /Approved ROP1-B106 \(S22-V01, round 9\)/,
    'src/packs/rop1/adapters/frame-loop.js marks Approved ROP1-B106 (S22-V01, round 9) on the hide/show lifecycle',
  );
  assert.match(
    displaySource,
    /export function rop2DisplayGeometry\(width, height\)/,
    'pack-2 display geometry remains untouched',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-exit-panel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-exit-panel", async () => {
// S23-V01: title row 4 (native index 4, 게임종료) navigates cleanly back to the
// pack selector instead of closing the browser tab or trapping on a static
// exit overlay.

let browser;
before(async () => { browser = await createS23Browser(); });
after(async () => { await browser?.close(); });

test('S23-V01: title exit navigates from ?game=1 back to #series-select', async () => {
  const { page, errors } = await browser.title();
  try {
    assert.equal(new URL(page.url()).searchParams.get('game'), '1');
    const beforeExit = await page.evaluate(() => globalThis.s23.state());
    assert.equal(beforeExit.screen, 'title');
    assert.equal(beforeExit.view, 'main');
    assert.equal(beforeExit.mainSelected, 4);

    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () => document.documentElement.dataset.seriesSelect === '1'
        && Boolean(document.getElementById('series-select')),
      null,
      { timeout: 10000 },
    );

    const navigated = new URL(page.url());
    assert.equal(navigated.pathname, '/');
    assert.equal(navigated.search, '');
    const domState = await page.evaluate(() => {
      const selector = document.getElementById('series-select');
      return {
        dataPack: document.documentElement.getAttribute('data-pack'),
        seriesSelect: document.documentElement.dataset.seriesSelect,
        hasSelector: Boolean(selector),
        selectorPopulated: Boolean(selector && selector.children.length > 0),
        hasNativeExitLayer: Boolean(document.getElementById('native-exit-layer')),
      };
    });
    assert.equal(domState.dataPack, null);
    assert.equal(domState.seriesSelect, '1');
    assert.equal(domState.hasSelector, true);
    assert.equal(domState.selectorPopulated, true);
    assert.equal(domState.hasNativeExitLayer, false);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-ranking-borders.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-ranking-borders", async () => {
// MainFrame_isPointInZone 0x4db48..0x4db68 includes right/bottom edges in the APK;
// MainFrame_checkPointSelectTwo 0x4ddf0/0x4de14 gives shared x120 to Yes in the APK.
// NetMenu_checkTouchPoint 0x58320 checks cancel before those options.
// Approved ROP1-B136 (S08-01): strict upper bounds across Pack-1 menu/title/ranking
// zones give shared x120 to No, end Yes/No at x119/x174 and y250, end cancel at
// (237, 397), and make title ranking row3 end at y239 (y240 is rejected).
test('S23-04: real ranking/title pointer edges reach the controller at every scale', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
    await page.route('http://s23.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-pack="1"><head><link rel="stylesheet" href="/public/styles.css"></head><body style="margin:0"><div id="host" style="position:absolute;left:30px;top:30px;width:240px;height:400px"></div></body></html>' });
      if (!/^\/src\/.*\.js$|^\/public\/styles\.css$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(resolve(__TESTS_DIR, '..', `.${path}`)) });
    });
    await page.goto('http://s23.test/');
    await page.evaluate(async () => {
      window.network = await import('/src/packs/rop1/presentation/ui/native-network-menu.js');
      window.title = await import('/src/packs/rop1/presentation/ui/native-title-menu.js');
      window.mount = id => {
        window.mounted?.unmount();
        const host = document.getElementById('host'); host.replaceChildren();
        const layer = document.createElement('div'); layer.id = id;
        Object.assign(layer.style, { position: 'absolute', inset: '0' }); host.append(layer); return layer;
      };
    });
    for (const width of [240, 348, 360]) {
      await page.locator('#host').evaluate((el, width) => { el.style.width = `${width}px`; el.style.height = `${width * 400 / 240}px`; }, width);
      const click = async (x, y) => {
        const b = await page.locator('#host').boundingBox();
        // Mouse click client coordinates are integer screen pixels. Pick
        // the first such pixel that projects into the requested PointXY.
        await page.mouse.click(Math.ceil(b.x + x * b.width / 240 - 1e-7), Math.ceil(b.y + y * b.height / 400 - 1e-7));
      };
      for (const netState of [1, 3]) {
        for (const [x, y, sel, intent] of [
          [119, 226, 0, null], [90, 250, 0, null],
          [120, 226, 1, null], [174, 226, 1, null], [174, 250, 1, null], [237, 397, 0, 'return-main'],
          [90, 251, 0, null], [175, 226, 0, null], [175, 251, 0, null], [238, 398, 0, null],
          [176, 226, 0, null], [90, 252, 0, null], [239, 398, 0, null],
        ]) {
          await page.evaluate(netState => {
            const c = window.ctrl = window.network.createNativeNetworkMenu({ packId: 1, deferTouch: true });
            c.pressKey('ok'); if (netState === 3) c.pressKey('ok');
            window.mounted = window.network.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), c);
          }, netState);
          await click(x, y);
          const result = await page.evaluate(() => {
            const c = window.ctrl;
            c.commitPaint(c.paintIdentity());
            return { sel: c.state.sel, intent: c.consumePaintIntent()?.type ?? null, netState: c.state.netState };
          });
          const nextState = netState === 1 && x >= 65 && x < 120 && y >= 226 && y < 251 ? 3 : netState;
          assert.deepEqual(result, { sel: netState === 3 ? 0 : sel, intent, netState: nextState }, `width${width} page${netState} (${x},${y})`);
        }
      }
      for (const [y, expected] of [[239, 'open-ranking'], [240, null]]) {
        await page.evaluate(() => {
          const c = window.ctrl = window.title.createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
          c.skipTitleGate(); c.pressKey('ok'); for (let i = 0; i < 3; i++) c.pressKey('down');
          window.intents = [];
          window.mounted = window.title.mountNativeTitleMenu(document, window.mount('title-layer'), c, {
            nativePointerCoordinates: true, onIntent: intent => window.intents.push(intent.type),
          });
        });
        await click(120, y);
        const intents = await page.evaluate(() => {
          const c = window.ctrl; c.commitPaint(c.paintIdentity());
          const intent = c.consumePaintIntent?.(); if (intent) window.intents.push(intent.type);
          return window.intents;
        });
        assert.deepEqual(intents, expected ? [expected] : [], `title ranking bottom ${y} at width${width}`);
      }
      // Accessibility activation keeps the focused option's semantic center.
      await page.evaluate(() => {
        const c = window.ctrl = window.network.createNativeNetworkMenu({ packId: 1, deferTouch: true }); c.pressKey('ok');
        window.mounted = window.network.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), c);
      });
      await page.locator('[data-control="network-opt-1"]').evaluate(el => el.click());
      assert.equal(await page.evaluate(() => { const c = window.ctrl; c.commitPaint(c.paintIdentity()); return c.state.sel; }), 1);
    }
  } finally { await browser.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-ranking-presentation.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-ranking-presentation", async () => {
// Pack-1 host lanes, real bitmap font, original extracted art and RGB565 display.
// NetMenu_Render 0x587e8 draws pages 5/0/1/2 into the display buffer;
// timerCB 0x56898 calls MainFrame_Render, then 0x568c4 flushes the full LCD
// through CUSTOM_grpFlushLcd 0x2b808 -> MC_grpFlushLcd 0x64574.
test('S23-09: all ranking pages reach the visible canvas and browser screenshot', async t => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 240, height: 400 }, deviceScaleFactor: 1 });
    await page.route('http://s23.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><canvas id="game" width="240" height="400"></canvas></body>' });
      if (path !== '/tests/helpers/legacy-canvas2d-renderer.js' && path !== '/tests/helpers/legacy-native-mask.js' && (!/^\/(src\/.*\.js|assets\/.*\.(json|png))$/.test(path) || path.includes('..'))) return route.abort();
      const file = resolve(__TESTS_DIR, '..', `.${path.startsWith('/assets/') ? '/public' : ''}${path}`);
      return route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : path.endsWith('.json') ? 'application/json' : 'image/png', body: readFileSync(file) });
    });
    await page.goto('http://s23.test/');
    await page.evaluate(async () => {
      const [{ Renderer }, { createBitmapFont }, network,
        { createRop1HostContextBase }, { installRop1ChoiceTerminalLane }, { loadMenuImagesBounded }] = await Promise.all([
        import('/tests/helpers/legacy-canvas2d-renderer.js'), import('/src/platform/classic/font.js'), import('/src/packs/rop1/presentation/ui/native-network-menu.js'),
        import('/src/packs/rop1/adapters/state.js'), import('/src/packs/rop1/adapters/choice-terminal.js'),
        import('/src/packs/rop1/adapters/menus-secondary.js'),
      ]);
      const [manifest, spriteData, fontData] = await Promise.all(['manifest', 'sprites', 'font'].map(async name => (await fetch(`/assets/${name}.json`)).json()));
      const renderer = new Renderer(document.getElementById('game'), { nativeRgb565Presentation: true });
      renderer.setFont(createBitmapFont(fontData));
      renderer.ctx.fillStyle = '#294052'; renderer.ctx.fillRect(0, 0, 240, 400); renderer.present();
      const controller = network.createNativeNetworkMenu({ packId: 1, deferTouch: true, readLocalRank: () => 100 });
      const c = createRop1HostContextBase({ gate: { isCurrent: token => token === 7 }, renderer });
      installRop1ChoiceTerminalLane(c);
      c.api.childItems = name => manifest.records.find(record => record.name === name).imageIds.map(id => {
        const image = manifest.images.find(image => image.id === id); return { url: image.src, format: 'png' };
      });
      c.api.loadMenuImagesBounded = loadMenuImagesBounded;
      c.api.notify = message => { throw Error(message); };
      c.api.syncChrome = () => {};
      c.state.screen.screen = 'title';
      c.state.session.request = 7;
      c.state.assets.sprites = new Map(spriteData.sprites.map(entry => [entry.name, entry]));
      c.state.terminal.rankingOverlay = { controller, token: 7, mount: { refresh() {} }, layer: {} };
      window.host = c;
      window.state = c.state;
      window.pixels = () => {
        const visible = renderer.canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
        const raster = renderer.ctx.getImageData(0, 0, 240, 400).data;
        let mismatches = 0;
        for (let i = 0; i < visible.length; i += 4) {
          const r = Math.round((raster[i] >> 3) * 255 / 31), g = Math.round((raster[i + 1] >> 2) * 255 / 63), b = Math.round((raster[i + 2] >> 3) * 255 / 31);
          if (visible[i] !== r || visible[i + 1] !== g || visible[i + 2] !== b || visible[i + 3] !== 255) mismatches++;
        }
        return mismatches;
      };
    });
    let previous = await page.locator('canvas').screenshot();
    const pages = [];
    for (const expected of [5, 0, 1, 3]) {
      const result = await page.evaluate(async expected => {
        const c = window.state.terminal.rankingOverlay.controller;
        if (expected === 1 || expected === 3) c.pressKey('ok');
        const status = await window.host.api.paintRankingOverlay(7);
        return { status, mismatches: window.pixels(), page: window.state.terminal.lastTerminalReceipts.at(-1)?.pending.netState };
      }, expected);
      const screenshot = await page.locator('canvas').screenshot();
      pages.push({ expected, ...result, screenshot: createHash('sha256').update(screenshot).digest('hex') });
      assert.equal(result.status, 'painted');
      assert.equal(result.page, expected);
      assert.equal(result.mismatches, 0, `page ${expected}: visible pixels match the composed RGB565 frame`);
      assert.notDeepEqual(screenshot, previous, `page ${expected}: actual browser screenshot changes`);
      previous = screenshot;
    }
    t.diagnostic(JSON.stringify(pages));
  } finally { await browser.close(); }
});

test('S23-09: stale or failed ranking preparation never presents or accepts a frame', async () => {
  // Real parsed s/RCNO is the notebook sprite the network plan composes; the
  // modular lane paints it through the real prepareAndPaintNetwork pipeline.
  const spriteBank = JSON.parse(readFileSync(resolve(__TESTS_DIR, '..', 'public/assets/sprites.json'), 'utf8'));
  const rcnoEntry = spriteBank.sprites.find(entry => entry.name === 's/RCNO');
  for (const status of ['stale', 'failed', 'painted']) {
    const controller = createNativeNetworkMenu({ packId: 1, deferTouch: true });
    let presents = 0;
    const notices = [];
    const host = createRop1HostContext({
      GAME_PACK: { id: 1 },
      renderer: {
        font: { drawGlyph() {} },
        ctx: { save() {}, restore() {}, fillRect() {}, globalAlpha: 1, fillStyle: '#000' },
        clear() {}, drawSpriteParts() {}, drawAnchored() {}, drawRunText() {},
        loadImage: async () => ({ width: 1, height: 1 }),
        present() { presents++; },
      },
      api: {
        childItems: () => Array.from({ length: 128 }, (_, index) => ({ url: `img:${index}`, format: 'png' })),
        loadMenuImagesBounded: async (items, loadOne) => Promise.all(items.map(loadOne)),
        notify: message => notices.push(message),
        syncChrome() {},
      },
    });
    try {
      host.gate = { isCurrent: () => true };
      host.screen = status === 'stale' ? 'game' : 'title';
      host.state.session.request = 7;
      host.state.assets.sprites = status === 'failed' ? new Map() : new Map([['s/RCNO', rcnoEntry]]);
      host.state.terminal.rankingOverlay = { controller, token: 7, mount: { refresh() {} }, layer: {} };
      assert.equal(await host.paintRankingOverlay(7), status);
      assert.equal(presents, status === 'painted' ? 1 : 0);
      assert.equal(host.state.terminal.lastTerminalReceipts.length, status === 'painted' ? 1 : 0);
      // Only the genuinely failed preparation reports the missing art; a
      // stale owner and an accepted paint stay silent.
      assert.equal(notices.length, status === 'failed' ? 1 : 0);
    } finally {
      disposeRop1HostContext(host);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s23-storage-property.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s23-storage-property", async () => {
const pack1 = { nativeRankSlots: true, maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS };
function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}

// NetMenu_OnMsgOpen 0x5872c..0x58748 selects the first-read page once;
// NetMenu_Render 0x59328 reads process RAM on subsequent summary opens.
test('S23-05: retained Pack1 ranks need neither a Storage object nor storage resolution', () => {
  const storage = memoryStorage(), nativeRankOwner = {};
  storeRank(storage, createRankData([100, 100, -1, -1], true));
  let resolutions = 0;
  const resolveStorage = () => { resolutions++; return storage; };
  const options = { retainNativeRank: true, nativeRankOwner };
  assert.equal(loadRank(resolveStorage, { ...options, reload: true }).records[0], 100);
  assert.equal(resolutions, 1);
  const inaccessible = () => { throw new DOMException('storage denied', 'SecurityError'); };
  assert.equal(loadRank(inaccessible, options).records[0], 100);
  assert.equal(loadRank(null, options).isRankFileExist, true);
  assert.equal(resolutions, 1);
  assert.throws(() => loadRank(null), /storage/, 'shared default still validates its Storage argument');
});

// Network_ReadMyRank 0x57374..0x57390 resets best slots on read failure;
// Network_AfterHappyEnd 0x57414 publishes latest before sorting/writing.
// Network_WriteMyRank 0x57298..0x572ac keeps the rf byte only for exactly -1;
// the failed-open MX_sdSaveData arm 0x2c37c..0x2c398 returns -1106 and the APK
// still sets existence. Approved ROP1-B57 treats every failure as failure.
test('ROP1-B57: a throwing storage resolver publishes RAM but keeps the previous rf flag', () => {
  for (const existed of [false, true]) {
    const storage = memoryStorage(), nativeRankOwner = {};
    if (existed) storeRank(storage, createRankData([100, 100, -1, -1], true));
    const options = { retainNativeRank: true, nativeRankOwner };
    loadRank(storage, { ...options, reload: true });
    let resolutions = 0;
    const inaccessible = () => { resolutions++; throw new DOMException('storage denied', 'SecurityError'); };
    assert.throws(() => recordHappyEndClear(inaccessible, 200000, { ...pack1, nativeRankOwner }), /storage denied/);
    const ram = loadRank(null, options);
    assert.deepEqual(ram.records, [200, 200, -1, -1]);
    assert.equal(ram.isRankFileExist, existed, 'only a successful storeRank changes existence');
    assert.equal(resolutions, 1);
  }
});

// Execute the modular Pack-1 host in Chromium's actual Window realm so the
// localStorage property throws before any Storage method can be called.
test('S23-05: real Window storage denial retains the ranking caption and later happy clears', async t => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    for (const scenario of ['existing', 'missing', 'denied-first-read']) {
      await t.test(scenario, async () => {
        const page = await browser.newPage();
        try {
          await page.route('http://s23-storage.test/**', route => {
            const path = new URL(route.request().url()).pathname;
            if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
            if (!/^\/(src\/.*\.js|assets\/.*\.json)$/.test(path) || path.includes('..')) return route.abort();
            const file = resolve(__TESTS_DIR, '..', `.${path.startsWith('/assets/') ? '/public' : ''}${path}`);
            return route.fulfill({ contentType: path.endsWith('.js') ? 'text/javascript' : 'application/json', body: readFileSync(file) });
          });
          await page.goto('http://s23-storage.test/');
          const result = await page.evaluate(async ({ scenario }) => {
            const [storage, render, text, menuText,
              { createRop1HostContextBase }, { installRop1ChoiceTerminalLane }] = await Promise.all([
              import('/src/storage/profile.js'),
              import('/src/packs/rop1/presentation/render/native-network-menu.js'), import('/src/resources/native-network-text.js'), import('/src/resources/native-menu-text.js'),
              import('/src/packs/rop1/adapters/state.js'), import('/src/packs/rop1/adapters/choice-terminal.js'),
            ]);
            const spriteData = await (await fetch('/assets/sprites.json')).json();
            const planSprites = { rcno: spriteData.sprites.find(entry => entry.name === 's/RCNO') };
            const backing = window.localStorage;
            backing.clear();
            if (scenario === 'existing') storage.storeRank(backing, storage.createRankData([100, 100, -1, -1], true));
            const snap = { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 };
            const notices = [];
            const frameWrap = document.createElement('div');
            document.body.append(frameWrap);
            const c = createRop1HostContextBase({
              gate: { isCurrent: () => true },
              renderer: { loadImage: async () => ({ width: 1, height: 1 }) },
              dom: { frameWrap },
            });
            installRop1ChoiceTerminalLane(c);
            c.api.notify = message => notices.push(message);
            c.api.syncChrome = () => {};
            c.api.childItems = name => [{ url: `/assets/${name}.png`, format: 'png' }];
            c.api.loadMenuImagesBounded = async (items, loadOne) => Promise.all(items.map(loadOne));
            c.state.screen.screen = 'title';
            c.state.title.titleMenu = {};
            c.state.session.request = 7;
            c.state.terminal.nativeRankReadPending = true;
            c.state.session.session = { snapshot: () => snap, gamePack: { id: 1 } };
            c.state.session.lastSnap = snap;
            c.state.assets.sprites = new Map([['s/REC1', { parsed: { sequences: [null, { frameCount: 20 }] } }]]);
            c.state.timers.playtimeMs = 200000;
            c.state.timers.retainedNativePlaytimePaused = false;
            const host = c.api;
            function open() {
              c.state.screen.screen = 'title'; c.state.terminal.rankingOverlay = null;
              if (!host.openRankingOverlay()) throw Error('ranking did not open');
              const controller = c.state.terminal.rankingOverlay.controller;
              if (controller.state.netState === 5) controller.commitPaint(controller.paintIdentity());
              const plan = render.networkMenuPlan(controller.state, planSprites, {
                networkText: text.getNetworkText, rtcm: menuText.getRtcm, gamePackId: 1,
              });
              return { clearTime: controller.state.clearTime, caption: plan.ops.find(op => op.textId === 'net:best-record').text };
            }
            let getterCalls = 0;
            function denyProperty() {
              Object.defineProperty(window, 'localStorage', { configurable: true, get() {
                getterCalls++; throw new DOMException('storage denied', 'SecurityError');
              } });
            }
            if (scenario === 'denied-first-read') {
              denyProperty();
              return { first: open(), later: open(), getterCalls, pending: c.state.terminal.nativeRankReadPending };
            }
            const first = open();
            Storage.prototype.setItem = () => { throw new DOMException('quota exhausted', 'QuotaExceededError'); };
            c.state.screen.screen = 'game';
            const firstOwner = host.ensureGameOverOwner();
            const firstPreflight = await firstOwner.preflight;
            const afterWriteFailure = open();
            denyProperty();
            const afterGetterFailure = open(), reopenGetterCalls = getterCalls;
            c.state.screen.screen = 'game';
            c.state.terminal.terminalGo = null;
            c.state.timers.playtimeMs = 300000;
            const secondOwner = host.ensureGameOverOwner();
            const secondPreflight = await secondOwner.preflight;
            const afterHappyClear = open();
            return { first, afterWriteFailure, afterGetterFailure, reopenGetterCalls, afterHappyClear, getterCalls,
              firstPreflight, secondPreflight, notices };
          }, { scenario });
          if (scenario === 'denied-first-read') {
            assert.deepEqual(result.first, { clearTime: null, caption: '최고기록:NOT CLEAR' });
            assert.deepEqual(result.later, result.first);
            assert.equal(result.getterCalls, 1, 'only the first local-read frame resolves Storage');
            assert.equal(result.pending, false);
          } else {
            const existed = scenario === 'existing';
            assert.equal(result.first.clearTime, existed ? 100 : null);
            // Approved ROP1-B57: a failed write never invents the rf file, so a
            // missing file keeps NOT CLEAR and an existing file keeps its best.
            assert.deepEqual(result.afterWriteFailure, existed
              ? { clearTime: 100, caption: '최고기록:00:01:40' }
              : { clearTime: null, caption: '최고기록:NOT CLEAR' });
            assert.deepEqual(result.afterGetterFailure, result.afterWriteFailure);
            assert.equal(result.reopenGetterCalls, 0, 'a later open never evaluates Window.localStorage');
            assert.deepEqual(result.afterHappyClear, existed
              ? { clearTime: 300, caption: '최고기록:00:05:00' }
              : { clearTime: null, caption: '최고기록:NOT CLEAR' },
            'a later denied happy clear never invents a missing rf file');
            assert.equal(result.getterCalls, 1, 'the happy-clear IO resolves Storage, subsequent opens do not');
            assert.equal(result.firstPreflight, 'ready'); assert.equal(result.secondPreflight, 'ready');
          }
        } finally { await page.close(); }
      });
    }
  } finally { await browser.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s24-02-canvas-focus-ring.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s24-02-canvas-focus-ring", async () => {
// S24-02: Pack 1 must never paint the browser focus ring around canvas#game —
// in the Canvas2D fallback and during a WebGL context loss too; packs 2-6 keep
// their current styles.
//
// Native rule (scratch/apk/assets/guest/libroomofprey1.arm32):
// - MainFrame_Initialize 0x4e444 only initializes display/sound/options
//   (bl 0x27af8 MX_desInit, bl 0x5c860 SM_soundMgrInit, bl 0x5c3c0
//   SM_loadMenuClip, bl 0x5b3f0 OptionMenu_ReadFile, bl 0x5e660
//   nFPS_SetMemCheck, tail-jump b 0x56f04 Network_SMS_Initialize). The
//   guest has no focus state or focus decoration.
// - classes.dex host: the picture is one GLSurfaceView
//   (setFocusable/setFocusableInTouchMode + dispatchKeyEvent; no
//   requestFocus, no focus-highlight call), so nothing frames the
//   240x400 picture.
//
// Port rule:
// In pack 1 (html[data-pack="1"]) a focused canvas#game draws no outline in
// any focus modality (tab, game, pointer, or no flag), in normal play and
// inspect mode. Semantic focus and keyboard input still reach the canvas.
// Packs 2-6 keep the UA :focus-visible ring.

const root = fileURLToPath(new URL('..', __TESTS_URL));
const executablePath = [process.env.ROP_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
  .find(path => path && existsSync(path));

test('S24-02: pack-1 focused canvas draws no focus outline in any modality; pack 2 unchanged', async (t) => {
  assert.ok(executablePath, 'a Chromium executable is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(async () => { await browser.close(); });

  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  await page.route('http://s24-02.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') {
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html>
<html lang="ko" data-pack="1">
<head>
  <link rel="stylesheet" href="/public/styles.css">
</head>
<body>
  <main class="stage">
    <div class="frame-wrap">
      <canvas id="game" width="240" height="400" tabindex="0"></canvas>
    </div>
  </main>
</body>
</html>`,
      });
    }
    const local = path.startsWith('/') ? path.slice(1) : path;
    try {
      const full = resolve(root, local);
      const mime = local.endsWith('.css') ? 'text/css' : 'text/javascript';
      return route.fulfill({ contentType: mime, body: readFileSync(full, 'utf8') });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });

  await page.goto('http://s24-02.test/');

  // Keyboard Tab onto the canvas: it is the only focusable element, so a
  // real Tab lands on it and it matches :focus-visible.
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return {
      activeId: globalThis.document.activeElement?.id,
      tabindex: el?.getAttribute('tabindex'),
      matchesFocusVisible: el?.matches(':focus-visible'),
      outlineStyle: cs?.outlineStyle,
      outlineWidth: cs?.outlineWidth,
    };
  });
  assert.equal(focused.activeId, 'game', 'Tab moves semantic focus onto canvas#game');
  assert.equal(focused.tabindex, '0', 'canvas keeps tabindex=0 (focusability retained)');
  assert.equal(focused.matchesFocusVisible, true, 'focused canvas matches :focus-visible on Tab');
  assert.equal(focused.outlineStyle, 'none', 'pack-1 focused canvas draws no focus outline');

  // Keyboard input still reaches the focused canvas (mapped keys work).
  await page.evaluate(() => {
    globalThis.__keys = [];
    globalThis.document.getElementById('game').addEventListener('keydown', (e) => {
      globalThis.__keys.push(e.key);
    });
  });
  await page.keyboard.press('ArrowDown');
  const keys = await page.evaluate(() => globalThis.__keys);
  assert.deepEqual(keys, ['ArrowDown'], 'keydown reaches the focused canvas in pack 1');

  // No ring in any focus modality (focus persists while the attribute changes).
  for (const modality of ['tab', 'game', 'pointer', null]) {
    await page.evaluate((mod) => {
      if (mod) {
        globalThis.document.documentElement.dataset.focusModality = mod;
      } else {
        delete globalThis.document.documentElement.dataset.focusModality;
      }
    }, modality);
    const st = await page.evaluate(() => {
      const el = globalThis.document.getElementById('game');
      const cs = globalThis.getComputedStyle(el);
      return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
    });
    assert.equal(st.matches, true, `canvas still matches :focus-visible in modality ${String(modality)}`);
    assert.equal(st.outlineStyle, 'none', `pack-1 canvas outlineStyle must be none in modality ${String(modality)}`);
  }

  // Inspect mode: same no-ring rule (the pack-1 overlay suppression is not
  // gated on inspect either).
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-inspect', '1');
  });
  const inspect = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
  });
  assert.equal(inspect.matches, true, 'canvas still matches :focus-visible in inspect mode');
  assert.equal(inspect.outlineStyle, 'none', 'pack-1 canvas outlineStyle must be none in inspect mode');

  // Pack 2 keeps the UA ring byte-for-byte (fix is pack-1 scoped only).
  await page.evaluate(() => {
    globalThis.document.documentElement.setAttribute('data-pack', '2');
    globalThis.document.documentElement.removeAttribute('data-inspect');
    globalThis.document.documentElement.dataset.focusModality = 'tab';
  });
  const pack2 = await page.evaluate(() => {
    const el = globalThis.document.getElementById('game');
    const cs = globalThis.getComputedStyle(el);
    return { matches: el?.matches(':focus-visible'), outlineStyle: cs?.outlineStyle };
  });
  assert.equal(pack2.matches, true, 'pack-2 canvas matches :focus-visible on Tab');
  assert.notEqual(pack2.outlineStyle, 'none', 'pack 2 keeps its current canvas focus style');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-system-pointer-boundaries.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-system-pointer-boundaries", async () => {
// MainFrame_isPointInZone 0x4db3c..0x4db68 includes both rectangle edges.
// Menu_ProcessTouchMenuList 0x51ca0..0x51ce4 scans rows from index 0;
// MainFrame_checkScrollBar 0x4de90..0x4de98 checks the upper half first;
// MainFrame_checkPointSelectTwo 0x4ddf0..0x4ddfc checks Yes before No.
// Approved ROP1-B136 (S08-01) makes Pack-1 menu/title/ranking zones strict, so
// ranking and title fresh confirmations' shared x=120 boundary belongs to option 1 (No).
test('S08-12: real scaled DOM clicks retain native priority at shared boundaries', async () => {
  const executablePath = [process.env.ROP_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', chromium.executablePath()].find(p => p && existsSync(p));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 900 } });
    page.setDefaultTimeout(10000);
    await page.route('http://s08.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html data-pack="1"><head><link rel="stylesheet" href="/public/styles.css"></head><body style="margin:0"><div id="host" style="position:absolute;left:30px;top:30px;width:360px;height:600px"></div></body></html>' });
      if (!/^\/src\/.*\.js$|^\/public\/styles\.css$/.test(path) || path.includes('..')) return route.abort();
      return route.fulfill({ contentType: path.endsWith('.css') ? 'text/css' : 'text/javascript', body: readFileSync(resolve(__TESTS_DIR, '..', `.${path}`), 'utf8') });
    });
    await page.goto('http://s08.test/');
    await page.evaluate(async () => {
      window.mods = { menu: await import('/src/packs/rop1/presentation/ui/native-menu.js'), secondary: await import('/src/packs/rop1/presentation/ui/native-secondary-menu.js'),
        network: await import('/src/packs/rop1/presentation/ui/native-network-menu.js'), title: await import('/src/packs/rop1/presentation/ui/native-title-menu.js') };
      window.mount = (id) => { document.getElementById('host').replaceChildren(); const el = document.createElement('div');
        el.id = id; Object.assign(el.style, { position: 'absolute', inset: '0' }); document.getElementById('host').append(el); return el; };
    });
    const click = async (x, y) => { const b = await page.locator('#host').boundingBox(); await page.mouse.click(b.x + x * b.width / 240, b.y + y * b.height / 400); };
    const results = { tabs: [], help: [], network: null, title: null };
    // page.evaluate runs in the browser: qualify state shared by its callbacks.
    for (const y of [113, 135, 157, 179]) {
      await page.evaluate(() => {
        const m = window.mods.menu; window.ctrl = m.createNativeMenu(); window.ctrl.open(4);
        m.mountNativeMenuLayer(document, window.mount('native-menu-layer'), window.ctrl.snapshot(), {}, null, {
          onTab: t => window.ctrl.touchTab(t), onPoint: p => { const t = m.overviewTabAt(p.x, p.y); if (t >= 0) window.ctrl.touchTab(t); return true; },
        });
      });
      await click(10, y); results.tabs.push(await page.evaluate(() => window.ctrl.snapshot().tab));
    }
    for (const phase of ['nogame', 'ingame']) {
      await page.evaluate(phase => {
        const m = window.mods.secondary; window.helpState = m.createHelpMenu({ topic: 1, page: 2, phase, renderCached: true });
        m.mountHelpMenu(document, window.mount('secondary-menu-layer'), window.helpState, {
          onTouch: (x, y) => { window.helpState = m.helpRenderCached(m.helpTouch(window.helpState, x, y).state); },
        });
      }, phase);
      await click(180, phase === 'nogame' ? 213 : 179); results.help.push(await page.evaluate(() => window.helpState.page));
    }
    await page.evaluate(() => {
      const m = window.mods.network; window.ctrl = m.createNativeNetworkMenu(); window.ctrl.pressKey('ok');
      window.intents = []; m.mountNativeNetworkMenu(document, window.mount('native-ranking-layer'), window.ctrl, { onIntent: i => window.intents.push(i.type) });
    });
    await click(120, 230); results.network = await page.evaluate(() => ({ netState: window.ctrl.state.netState, sel: window.ctrl.state.sel, intents: window.intents }));
    await page.evaluate(() => {
      const m = window.mods.title; window.ctrl = m.createNativeTitleMenu({ hasCheckpoint: true,
        checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 }, createdAt: 0, now: () => 10000 });
      window.ctrl.skipTitleGate(); for (const key of ['ok', 'ok', 'up', 'ok', 'left']) window.ctrl.pressKey(key);
      m.mountNativeTitleMenu(document, window.mount('title-layer'), window.ctrl, { nativePointerCoordinates: true });
    });
    await click(120, 260); results.title = await page.evaluate(() => { window.ctrl.commitPaint(window.ctrl.paintIdentity()); return { view: window.ctrl.state.view, sel: window.ctrl.state.confirm?.sel }; });
    assert.deepEqual(results, { tabs: [0, 1, 2, 3], help: [1, 1], network: { netState: 1, sel: 1, intents: [] }, title: { view: 'confirm', sel: 1 } });
    // A programmatic/accessibility click has no physical point and keeps
    // the focused control's semantic action (Yes, even at clientX=0).
    await page.locator('[data-control="fresh-0"]').evaluate(el => el.click());
    assert.equal(await page.evaluate(() => window.ctrl.state.confirm.sel), 0);
    await page.evaluate(() => {
      const m = window.mods.title; window.ctrl = m.createNativeTitleMenu({ hasCheckpoint: true,
        checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 }, createdAt: 0, now: () => 10000 });
      window.ctrl.skipTitleGate(); for (const key of ['ok', 'ok', 'up', 'ok']) window.ctrl.pressKey(key);
      m.mountNativeTitleMenu(document, window.mount('title-layer'), window.ctrl); // other callers keep center activation
    });
    await click(120, 260);
    assert.equal(await page.evaluate(() => { window.ctrl.commitPaint(window.ctrl.paintIdentity()); return window.ctrl.state.view; }), 'new');
  } finally { await browser.close(); }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
