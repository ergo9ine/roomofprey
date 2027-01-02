import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

// Ordinary launch/navigation, with observation and DOM event delivery only.
// Deliver within the idle task to isolate these menu adapters from busy-frame
// replay; no owner, selection, bank, projector or game state is replaced.
// The host context publishes `globalThis.s08Menus` through the pack-1
// `__ROP1_ON_HOST_CONTEXT__` seam, so `extraProbe` runs in the same host scope
// the former module had while staying outside the host's own code.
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
        const body = readFileSync(resolve(import.meta.dirname, '../..', local));
        const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
          '.json': 'application/json', '.png': 'image/png', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
        return route.fulfill({ contentType: mime[extname(local)] ?? 'application/octet-stream', body });
      } catch { return route.fulfill({ status: 404, body: '' }); }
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
        const loop = () => ports.frameLoop ?? api.frameLoop ?? null;
        const paintOwner = () => ports.paintOwner ?? api.paintOwner ?? null;
        const isBusy = () => Boolean(
          delivery()?.busy
          || loop()?.nativeTimer?.busy
          || paintOwner()?.busy?.()
          || state.title?.titlePaintBusy
        );
        const inputLive = () => (typeof api.pack1InputLive === 'function' ? api.pack1InputLive() : true);
        const menus = {
          state: () => ({ screen: state.screen?.screen, frame: state.screen?.gameFrame ?? state.timers?.gameFrame,
            title: state.title?.titleMenu?.state,
            gateOpen: Boolean(state.title?.titleMenu?.isTitleInputOpen?.()),
            live: inputLive(),
            secondary: state.secondary?.secondary?.kind ?? null,
            point: state.secondary?.secondary?.renderPoint,
            busy: isBusy(), halt: state.session?.halt?.message ?? null }),
          down: (x, y, id) => {
            if (isBusy() || !inputLive()) return null;
            const target = globalThis.document.elementFromPoint(x, y);
            if (!target) return null;
            const event = new globalThis.PointerEvent('pointerdown', { clientX: x, clientY: y,
              pointerId: id, pointerType: 'touch', isPrimary: true, button: 0, detail: 1,
              bubbles: true, cancelable: true });
            target.dispatchEvent(event);
            return { point: api.eventLogicalPoint?.(event), action: target.getAttribute('data-action'),
              control: target.getAttribute('data-control'), state: menus.state() };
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
        globalThis.s08Menus = menus;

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
