import { readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from './chrome-path.mjs';

// Serve the real application in-process. Only the observation/mount seam is
// installed in memory through the pack-1 host boot hook
// (globalThis.__ROP1_ON_HOST_CONTEXT__, called by
// src/packs/rop1/adapters/session.js before the boot lane starts); input listeners,
// presentation and controllers are intact.
export async function inputBrowser(run, { deviceScaleFactor, viewport } = {}) {
  const executablePath = chromePath();
  const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true });
  try {
    const page = await browser.newPage({
      viewport: viewport ?? { width: 360, height: 640 },
      ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
    });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
        const mini = () => c.state?.minigame?.mg ?? null;
        const nativeMenu = () => c.api?.nativeMenu?.() ?? null;
        const paintOwner = () => c.api?.paintOwner?.() ?? null;
        // c.api.paintOwner() is the token owner only (begin/isOwner/busy/
        // finish/reset); the Rop1Renderer on c.renderer (mirrored on
        // c.ports.renderer, exposed via c.api.renderer()) owns fb/present().
        const renderer = () => c.renderer ?? c.ports?.renderer ?? c.api?.renderer?.() ?? null;
        globalThis.s22 = {
          state: () => ({
            screen: c.state?.screen?.screen ?? 'loading',
            title: c.state?.title?.titleMenu?.state ?? null,
            frame: c.state?.screen?.gameFrame ?? 0,
            secondary: c.state?.secondary?.secondary?.kind ?? null,
            mini: mini()?.session?.snapshot() ?? null,
            miniReady: mini()?.controller?.ready ?? false,
            miniPresented: Boolean(mini()?.presentation),
            busy: Boolean(
              c.api?.pack1FrameDelivery?.busy
              || c.api?.frameLoop?.nativeTimer?.busy
              || paintOwner()?.busy?.()
              || c.state?.title?.titlePaintBusy
            ),
            halt: c.state?.session?.halt?.message ?? null,
          }),
          mountMini: id => c.api?.mountMinigame?.(id),
          present: () => renderer()?.present?.() ?? false,
          fbImageData: () => {
            const fb = renderer()?.fb ?? null;
            if (!fb || typeof fb.toDisplayRgba !== 'function') return null;
            const rgba = new Uint8ClampedArray(fb.width * fb.height * 4);
            fb.toDisplayRgba(rgba);
            return new ImageData(rgba, fb.width, fb.height);
          },
          openOptions: () => { nativeMenu()?.open?.(3); c.api?.openSecondary?.('options'); },
          popup: value => { mini()?.session?.openPopup?.(value); mini()?.controller?.sync?.(); },
          miniFrame: () => mini()?.view?.currentCanvas?.()?.getBoundingClientRect().toJSON(),
          room: () => c.state?.session?.session?.snapshot?.() ?? null,
          notebookOpen: () => nativeMenu()?.isOpen?.() === true,
          observeRoomPoints: () => {
            globalThis.s22RoomPoints = [];
            if (globalThis.s22RoomPointsInstalled === true) return;
            globalThis.s22RoomPointsInstalled = true;
            const route = c.api?.routeCanvasPointer;
            if (typeof route === 'function') {
              c.api.routeCanvasPointer = (point, event) => {
                globalThis.s22RoomPoints?.push(point);
                return route(point, event);
              };
            }
            // Margin taps bypass c.api.routeCanvasPointer: input-router's
            // handleMarginPointerDown calls routeCanvasPointerFor directly, so
            // claim the pack-agnostic margin seam and forward to the same router.
            c.api?.setMarginTapHandler?.((point, event) => {
              globalThis.s22RoomPoints?.push(point);
              route?.(point, event);
            });
          },
          observeMiniPoints: () => {
            const mg = mini();
            if (!mg?.view) return;
            const down = mg.view.pointerDown.bind(mg.view);
            globalThis.s22MiniPoints = [];
            mg.view.pointerDown = (point, event) => {
              globalThis.s22MiniPoints?.push(point);
              return down(point, event);
            };
          },
        };
      };
    });
    await page.route('http://s22.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html' : path === '/styles.css' ? 'public/styles.css'
        : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) return route.fulfill({ status: 404, body: '' });
      try {
        const body = readFileSync(resolve(import.meta.dirname, '../..', local));
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://s22.test/?game=1');
    // TitleFrame_KeyPressed 0x5e1e8..0x5e204 returns while the Process
    // counter is <= 9; input is inert, not queued. Wait for the real gate
    // (host getProcessFrame: () => c.state.screen.gameFrame) instead of a
    // fixed delay.
    await page.waitForFunction(() => {
      const state = globalThis.s22?.state();
      return state?.screen === 'title' && state.title && state.frame > 9 && !state.busy;
    });
    await run(page, errors);
  } finally { await browser.close(); }
}

export async function back(page) {
  await page.evaluate(() => globalThis.history.back());
  // A round-trip through popstate; the sentinel is re-pushed by its handler.
  await page.waitForTimeout(120);
}

export async function repeatKey(page, key, code, extra = {}) {
  await page.evaluate(({ key, code, extra }) => {
    globalThis.document.activeElement?.blur();
    globalThis.document.dispatchEvent(new globalThis.KeyboardEvent('keydown', {
      key, code, repeat: true, bubbles: true, cancelable: true, ...extra,
    }));
  }, { key, code, extra });
}

export async function startGame(page, { waitIdle = true } = {}) {
  await page.keyboard.press('ArrowUp'); // title Options row 1 -> New Game row 0
  for (let i = 0; i < 6 && await page.evaluate(() => globalThis.s22.state().screen === 'title'); i++) {
    await page.keyboard.press('5');
    await page.waitForTimeout(150);
  }
  await page.waitForFunction(() => globalThis.s22.state().screen === 'game');
  await page.waitForTimeout(700);
  if (waitIdle) await page.waitForFunction(() => !globalThis.s22.state().busy);
}
