import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

// Ordinary launch/navigation, with observation and DOM event delivery only.
// Deliver within the idle task to isolate these menu adapters from busy-frame
// replay; no owner, selection, bank, projector or game state is replaced.
export async function followupBrowser(run, { width = 393, height = 873, dpr = 1, extraProbe = '' } = {}) {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    chromium.executablePath()].find(path => path && existsSync(path));
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dpr });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('http://s08.test/**', route => {
      const path = new URL(route.request().url()).pathname;
      const local = path === '/' ? 'public/index.html' : path === '/styles.css' ? 'public/styles.css'
        : /^\/(assets|icons)\//.test(path) ? `public${path}` : path.slice(1);
      if (local.includes('..') || !/^(src|public)\//.test(local)) return route.fulfill({ status: 404, body: '' });
      try {
        let body = readFileSync(resolve(import.meta.dirname, '../..', local));
        if (local === 'src/app.js') body = Buffer.from(body.toString('utf8') + `
          globalThis.s08Menus = (() => {
            const isBusy = () => Boolean(
              (typeof pack1FrameDelivery !== 'undefined' && pack1FrameDelivery?.busy)
              || frameLoop?.nativeTimer?.busy
              || paintOwner.busy()
              || (typeof titlePaintBusy !== 'undefined' && titlePaintBusy)
            );
            return {
              state: () => ({ screen, frame: gameFrame, title: titleMenu?.state,
                gateOpen: Boolean(titleMenu?.isTitleInputOpen?.()),
                live: typeof pack1InputLive === 'function' ? pack1InputLive() : true,
                secondary: secondary?.kind ?? null, point: secondary?.renderPoint,
                busy: isBusy(), halt: halt?.message ?? null }),
              down: (x, y, id) => {
                if (isBusy() || (typeof pack1InputLive === 'function' && !pack1InputLive())) return null;
                const target = globalThis.document.elementFromPoint(x, y);
                if (!target) return null;
                const event = new globalThis.PointerEvent('pointerdown', { clientX: x, clientY: y,
                  pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, detail: 1,
                  bubbles: true, cancelable: true });
                target.dispatchEvent(event);
                return { point: eventLogicalPoint(event), action: target.getAttribute('data-action'),
                  control: target.getAttribute('data-control'), state: globalThis.s08Menus.state() };
              },
              release: (x, y, id) => {
                const target = globalThis.document.elementFromPoint(x, y);
                if (!target) return;
                const init = { clientX: x, clientY: y, pointerId: id, pointerType: 'touch',
                  isPrimary: true, button: 0, detail: 1, bubbles: true, cancelable: true };
                target.dispatchEvent(new globalThis.PointerEvent('pointerup', init));
                target.dispatchEvent(new globalThis.PointerEvent('click', init));
              },
            };
          })();\n${extraProbe}`);
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
    });
    await page.goto('http://s08.test/?game=1');
    // TitleFrame_KeyPressed 0x5e1e8..0x5e204 ignores early input while the
    // Process counter is <= 9, and nativeKeyHandleEvent 0x653d4 /
    // nativeTouchHandleEvent 0x65380 serialize behind the frame/BGM barriers.
    await page.waitForFunction(() => {
      const st = globalThis.s08Menus?.state();
      const stage = globalThis.document.querySelector('[data-native-title-menu="stage"]');
      return st?.screen === 'title' && st.gateOpen && st.live && !st.busy
        && stage?.getAttribute('data-title-gate') === 'open';
    });
    await run(page, errors);
  } finally { await browser.close(); }
}

export async function downWhenIdle(page, x, y, id = 71) {
  await page.waitForFunction(({ x, y, id }) => {
    const result = globalThis.s08Menus.down(x, y, id);
    if (!result) return false;
    globalThis.s08Pressed = result;
    return true;
  }, { x, y, id });
  return page.evaluate(() => globalThis.s08Pressed);
}
