import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright-core';

const root = resolve(import.meta.dirname, '../..');

export async function appBrowser(t, { holdBoot = false, extraProbe = '' } = {}) {
  const executablePath = [process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium', '/usr/bin/chromium-browser', chromium.executablePath()]
    .find(path => path && existsSync(path));
  assert.ok(executablePath, 'a headless Chromium browser is required');
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(() => {
    // currentTime 0x690b8 and Approved ROP1-B66's monotonic frame clock
    // advance together when tests pump synthetic 60ms frames.
    const rawPerfNow = globalThis.performance.now.bind(globalThis.performance);
    globalThis.s21Time = rawPerfNow();
    globalThis.performance.now = () => {
      globalThis.s21Time = Math.max(globalThis.s21Time, rawPerfNow());
      return globalThis.s21Time;
    };
    globalThis.s21Wall = Date.now();
    Date.now = () => globalThis.s21Wall;
    globalThis.s21Rafs = [];
    globalThis.requestAnimationFrame = fn => globalThis.s21Rafs.push(fn);
    globalThis.cancelAnimationFrame = () => {};
  });
  if (typeof extraProbe === 'function') {
    await page.addInitScript({ content: `globalThis.__ROP1_EXTRA_PROBE__ = (${extraProbe.toString()});` });
  }
  await page.addInitScript(({ probe }) => {
    // Test-only module bridge for identifiers the former app module imported
    // but the host exposes only inside lane closures. Never used by host code.
    const bridge = (path, names) => import(path).then(namespace => {
      for (const name of names) {
        if (namespace?.[name] !== undefined) globalThis[name] = namespace[name];
      }
    }).catch(() => {});
    bridge('/src/packs/rop1/application/vm.js', ['GameSession']);
    bridge('/src/packs/rop1/domain/native-notebook-color.js', ['trackNativeNotebookColor']);
    bridge('/src/packs/rop1/application/player-actions.js', ['isRoomIdle', 'openTransferSlot']);
    bridge('/src/resources/assets.js', ['groupChildren']);
    bridge('/src/packs/rop1/presentation/ui/native-title-menu.js', ['createNativeTitleMenu']);
    bridge('/src/packs/rop1/presentation/ui/native-secondary-menu.js', ['OPTION_FPS']);

    const normalizeProbe = source => source.replace(
      /\bimport\s*\(\s*(['"])\.\/([^'"]*)\1\s*\)/g,
      (_match, _quote, path) => `import("/src/${path}")`,
    );
    const report = error => {
      try { globalThis.console?.error?.('[rop1 extraProbe]', error); } catch { /* page closing */ }
    };

    globalThis.__ROP1_ON_HOST_CONTEXT__ = (c) => {
      const state = c?.state ?? {};
      const dom = c?.dom ?? {};
      const ports = c?.ports ?? {};
      const api = c?.api ?? {};
      const hasOwn = (bank, key) => Object.prototype.hasOwnProperty.call(bank, key);
      const fields = new Map();
      const domains = new Set();
      for (const [domainName, domain] of Object.entries(state)) {
        if (!domain || typeof domain !== 'object') continue;
        domains.add(domainName);
        for (const key of Object.keys(domain)) {
          if (!fields.has(key)) fields.set(key, { domainName, key });
        }
      }
      const hostKeys = new Set([...fields.keys(), ...domains]);
      for (const bank of [dom, ports, api]) {
        for (const key of Object.keys(bank)) hostKeys.add(key);
      }
      const readHost = name => {
        const field = fields.get(name);
        if (field) return state[field.domainName]?.[field.key];
        if (hasOwn(dom, name)) return dom[name];
        if (hasOwn(ports, name)) return ports[name];
        if (hasOwn(api, name)) return api[name];
        if (domains.has(name)) return state[name];
        if (name === 'GAME_PACK') return ports.gamePack ?? state.session?.gamePack ?? globalThis.GAME_PACK;
        if (name === 'gate') return c?.gate ?? globalThis.gate;
        return globalThis[name];
      };
      const writeHost = (name, value) => {
        const field = fields.get(name);
        if (field) {
          state[field.domainName][field.key] = value;
          return true;
        }
        if (hasOwn(dom, name)) {
          dom[name] = value;
          return true;
        }
        if (hasOwn(ports, name)) {
          ports[name] = value;
          return true;
        }
        if (hasOwn(api, name)) {
          api[name] = value;
          return true;
        }
        if (domains.has(name)) {
          state[name] = value;
          return true;
        }
        globalThis[name] = value;
        return true;
      };
      const scope = new Proxy(Object.create(null), {
        has(_target, name) {
          if (typeof name !== 'string') return false;
          return hostKeys.has(name) || name === 'GAME_PACK' || name === 'gate' || name in globalThis;
        },
        get(_target, name) {
          if (typeof name !== 'string') return undefined;
          return readHost(name);
        },
        set(_target, name, value) {
          if (typeof name !== 'string') return true;
          return writeHost(name, value);
        },
      });

      const delivery = () => ports.pack1FrameDelivery ?? api.pack1FrameDelivery ?? null;
      const splash = () => state.screen?.splash ?? state.title?.splash ?? null;
      const app = {
        snapshot: () => ({ screen: state.screen?.screen, appHidden: state.chrome?.appHidden,
          guestPaused: delivery()?.guestPaused, busy: delivery()?.busy,
          counter: splash()?.counter ?? null,
          loadWhat: splash()?.loadWhat ?? null,
          halt: !!state.session?.halt }),
        visibility(hidden) {
          Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
          document.dispatchEvent(new Event('visibilitychange'));
        },
        halt(value) { state.session.halt = value ? new Error('test readiness boundary') : null; },
        pump() {
          globalThis.s21Time = Math.max(globalThis.s21Time ?? 0, performance.now()) + 60;
          globalThis.s21Wall += 60;
          const callbacks = globalThis.s21Rafs.splice(0);
          for (const fn of callbacks) fn(globalThis.s21Time);
        },
      };
      globalThis.s21App = app;

      try {
        if (typeof globalThis.__ROP1_EXTRA_PROBE__ === 'function') {
          const result = globalThis.__ROP1_EXTRA_PROBE__(c);
          if (result && typeof result.then === 'function') result.catch(report);
        } else if (typeof probe === 'string' && probe.trim()) {
          new Function('__scope', 'with (__scope) {\n' + normalizeProbe(probe) + '\n}')(scope);
        }
      } catch (error) { report(error); }
    };
  }, { probe: typeof extraProbe === 'string' ? extraProbe : '' });
  let releaseBoot;
  const boot = new Promise(resolveBoot => { releaseBoot = resolveBoot; });
  await page.route('http://s21-app.test/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (holdBoot && path === '/assets/manifest.json') await boot;
    const file = path === '/' ? resolve(root, 'public/index.html')
      : resolve(root, path.startsWith('/src/') ? `.${path}` : `public${path}`);
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) return route.abort();
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'missing' });
    const body = readFileSync(file);
    const contentType = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css',
      '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
      '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' }[extname(file)] ?? 'application/octet-stream';
    return route.fulfill({ contentType, body });
  });
  await page.goto('http://s21-app.test/?game=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.s21App, undefined, { polling: 10 });
  return { page, errors, releaseBoot, async pump(count = 8) {
    for (let i = 0; i < count; i++) {
      await page.evaluate(() => window.s21App.pump());
      await page.waitForFunction(() => !window.s21App.snapshot().busy, undefined, { polling: 10 });
    }
  } };
}
