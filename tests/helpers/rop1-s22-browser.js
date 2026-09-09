import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

// Serve the real application in-process. Only the observation/mount seam is
// appended in memory; input listeners, presentation and controllers are intact.
export async function inputBrowser(run, { deviceScaleFactor, viewport } = {}) {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    chromium.executablePath()].find(path => path && existsSync(path));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({
      viewport: viewport ?? { width: 360, height: 640 },
      ...(deviceScaleFactor ? { deviceScaleFactor } : {}),
    });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://s22.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html' : path === '/styles.css' ? 'public/styles.css'
        : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) return route.fulfill({ status: 404, body: '' });
      try {
        let body = readFileSync(resolve(import.meta.dirname, '../..', local));
        if (local === 'src/app.js') body = Buffer.from(`${body.toString('utf8')}\n
          globalThis.s22 = {
            state: () => ({ screen, title: titleMenu?.state, frame: gameFrame,
              secondary: secondary?.kind ?? null,
              mini: mg?.session?.snapshot() ?? null, miniReady: mg?.controller?.ready ?? false,
              miniPresented: Boolean(mg?.presentation),
              busy: Boolean(
                (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
                || frameLoop?.nativeTimer?.busy
                || paintOwner.busy()
                || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
              ),
              halt: halt?.message ?? null }),
            mountMini: id => mountMinigame(id),
            openOptions: () => { nativeMenu.open(3); openSecondary('options'); },
            popup: value => { mg.session.openPopup(value); mg.controller.sync(); },
            miniFrame: () => mg?.view?.currentCanvas?.()?.getBoundingClientRect().toJSON(),
            room: () => session?.snapshot(),
            notebookOpen: () => nativeMenu.isOpen(),
            observeRoomPoints: () => {
              const route = routeCanvasPointer;
              globalThis.s22RoomPoints = [];
              routeCanvasPointer = (point, event) => {
                globalThis.s22RoomPoints.push(point);
                return route(point, event);
              };
            },
            observeMiniPoints: () => {
              const down = mg.view.pointerDown.bind(mg.view);
              globalThis.s22MiniPoints = [];
              mg.view.pointerDown = (point, event) => {
                globalThis.s22MiniPoints.push(point);
                return down(point, event);
              };
            },
          };`);
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://s22.test/?game=1');
    // TitleFrame_KeyPressed 0x5e1e8..0x5e204 returns while the Process
    // counter is <= 9; input is inert, not queued. Wait for the real gate
    // (app.js getProcessFrame: () => gameFrame) instead of a fixed delay.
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
