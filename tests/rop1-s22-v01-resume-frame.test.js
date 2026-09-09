import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = resolve(import.meta.dirname, '..');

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
        if (local === 'src/app.js') {
          let text = `${body.toString('utf8')}\n
            globalThis.s22V01 = (() => {
              const isBusy = () => Boolean(
                (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
                || frameLoop?.nativeTimer?.busy
                || paintOwner.busy()
                || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
              );
              return {
                state: () => ({
                  screen,
                  splashPresented: Boolean(splash?.presented),
                  splashLoadWhat: splash?.loadWhat ?? null,
                  splashCounter: splash?.counter ?? null,
                  frame: gameFrame,
                  appHidden,
                  titleView: titleMenu?.state?.view ?? null,
                  titleReady: Boolean(
                    screen === 'title'
                    && titleMenu?.state
                    && (typeof titleMenu.isTitleInputOpen !== 'function' || titleMenu.isTitleInputOpen())
                    && (typeof pack1InputLive !== 'function' || pack1InputLive())
                  ),
                  roomReady: Boolean(
                    screen === 'game'
                    && typeof session !== 'undefined' && session
                    && !session.pendingLoader
                    && session.wait !== 'loader'
                    && typeof lastSnap !== 'undefined' && lastSnap
                    && !lastSnap.pendingLoader
                  ),
                  timer: frameLoop?.nativeTimer ? {
                    deadline: frameLoop.nativeTimer.deadline,
                    period: frameLoop.nativeTimer.period,
                    epoch: frameLoop.nativeTimer.epoch,
                  } : null,
                  miniReady: mg?.controller?.ready ?? false,
                  miniPresented: Boolean(mg?.presentation),
                  busy: isBusy(),
                }),
                setTimerDeadline: value => {
                  if (frameLoop?.nativeTimer) frameLoop.nativeTimer.deadline = value;
                },
                showPrepare: () => (
                  typeof audioOwner !== 'undefined' && typeof audioOwner?.nativeBgmPrepareProgress === 'function'
                    ? audioOwner.nativeBgmPrepareProgress()
                    : null
                ),
                mountMini: id => mountMinigame(id),
                pollFrameNow: () => {
                  const origRaf = globalThis.requestAnimationFrame;
                  globalThis.requestAnimationFrame = () => 0;
                  try { frameLoop(0); } finally { globalThis.requestAnimationFrame = origRaf; }
                },
                now: () => (typeof gameTouchClock === 'function' ? gameTouchClock() : globalThis.Date.now()),
              };
            })();`;
          if (mutateSource) text = mutateSource(local, text);
          body = Buffer.from(text, 'utf8');
        } else if (mutateSource && local.endsWith('.js')) {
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

  const mutation = {
    nearestLoads: 0,
    nearestMatches: 0,
    appLoads: 0,
    hideMatches: 0,
    hideInsideOnAppHidden: false,
    hideSiteCount: 0,
    showMatches: 0,
    showInsideOnAppVisible: false,
    showSiteCount: 0,
    declUntouched: false,
  };

  let counterfactual;
  await withResumeBrowser(async (page, errors) => {
    counterfactual = await probeTitleHideShow(page, errors, { checkPostTimerRecovery: true });
  }, {
    mutateSource(local, text) {
      if (local === 'src/render/rop1-nearest.js') {
        mutation.nearestLoads += 1;
        const presenterReturn = 'return (layout.presenter = { present });';
        mutation.nearestMatches = text.split(presenterReturn).length - 1;
        return text.replace(
          presenterReturn,
          `globalThis.s22ApkBugLog = [];
          globalThis.s22ApkBugPresenter = {
            pauseDelete() {
              globalThis.s22ApkBugLog.push('pauseDelete');
              if (texture) { gl.deleteTexture(texture); texture = null; }
            },
            resumeRecreateNullAndDraw() {
              globalThis.s22ApkBugLog.push('resumeRecreateNullAndDraw');
              texture = gl.createTexture();
              gl.bindTexture(gl.TEXTURE_2D, texture);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
              gl.clear(gl.COLOR_BUFFER_BIT);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            },
          };
          return (layout.presenter = { present });`,
        );
      }
      if (local === 'src/app.js') {
        mutation.appLoads += 1;
        const hideAnchor = /export function onAppHidden\b[\s\S]*?\r?\n  appHidden = true;/g;
        const showAnchor = /export function onAppVisible\b[\s\S]*?\r?\n  appHidden = false;/g;
        const hideMatches = [...text.matchAll(hideAnchor)];
        const showMatches = [...text.matchAll(showAnchor)];
        const onAppHiddenStart = text.indexOf('export function onAppHidden(');
        const onAppVisibleStart = text.indexOf('export function onAppVisible(');
        const isAppHiddenStart = text.indexOf('export function isAppHidden(');
        mutation.hideMatches = hideMatches.length;
        mutation.hideInsideOnAppHidden = hideMatches.length === 1
          && hideMatches[0].index === onAppHiddenStart
          && hideMatches[0].index + hideMatches[0][0].length < onAppVisibleStart;
        mutation.showMatches = showMatches.length;
        mutation.showInsideOnAppVisible = showMatches.length === 1
          && showMatches[0].index === onAppVisibleStart
          && showMatches[0].index + showMatches[0][0].length < isAppHiddenStart;
        const mutated = text
          .replace(hideAnchor, match => `${match} globalThis.s22ApkBugPresenter?.pauseDelete();`)
          .replace(showAnchor, match => `${match} globalThis.s22ApkBugPresenter?.resumeRecreateNullAndDraw();`);
        mutation.hideSiteCount = (mutated.match(/pauseDelete\(\)/g) ?? []).length;
        mutation.showSiteCount = (mutated.match(/resumeRecreateNullAndDraw\(\)/g) ?? []).length;
        mutation.declUntouched = /^\s*let appHidden = false;\s*$/m.test(mutated);
        return mutated;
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
  }, 'counterfactual source mutation applies once inside onAppHidden and onAppVisible without touching module declaration');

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
  const nearestSource = readFileSync(resolve(ROOT, 'src/render/rop1-nearest.js'), 'utf8');
  const appSource = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
  const displaySource = readFileSync(resolve(ROOT, 'src/render/rop1-display.js'), 'utf8');

  assert.match(
    nearestSource,
    /Approved ROP1-B106 \(S22-V01, round 9\)/,
    'src/render/rop1-nearest.js marks Approved ROP1-B106 (S22-V01, round 9)',
  );
  assert.match(
    appSource,
    /Approved ROP1-B106 \(S22-V01, round 9\)/,
    'src/app.js marks Approved ROP1-B106 (S22-V01, round 9) on the hide/show lifecycle',
  );
  assert.match(
    displaySource,
    /export function rop2DisplayGeometry\(width, height\)/,
    'pack-2 display geometry remains untouched',
  );
});
