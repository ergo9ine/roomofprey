import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { chromePath } from '../../../tests/helpers/chrome-path.mjs';
import { createTrackedHttpServer, sendStaticFile } from '../../../scripts/lib/http-static.mjs';

const ASSET_DIR_PATTERN = /^\/assets[1-6]?\//;

function rawPathname(rawUrl) {
  let value = String(rawUrl ?? '');
  const absolute = value.match(/^[a-z][a-z0-9+.-]*:\/\/[^/]+(\/.*)?$/i);
  if (absolute) value = absolute[1] ?? '/';
  return value.split('?')[0].split('#')[0];
}

function decodePathname(rawUrl) {
  try {
    return decodeURIComponent(rawPathname(rawUrl));
  } catch {
    return null;
  }
}

function isTraversalPath(pathname) {
  return pathname.includes('..') || pathname.includes('\\') || pathname.includes('\0');
}

function localPathFor(pathname) {
  if (pathname === '/') return 'public/index.html';
  if (pathname === '/styles.css') return 'public/styles.css';
  if (pathname === '/manifest.webmanifest') return 'public/manifest.webmanifest';
  if (pathname.startsWith('/icons/') && pathname.endsWith('.png')) return `public${pathname}`;
  if (ASSET_DIR_PATTERN.test(pathname)) return `public${pathname}`;
  if (pathname.startsWith('/src/') && pathname.endsWith('.js')) return pathname.slice(1);
  return null;
}

export function resolveStaticRequestPath(root, rawUrl) {
  if (typeof root !== 'string' || root.trim() === '') {
    throw new TypeError('resolveStaticRequestPath: root must be a non-empty string');
  }
  if (typeof rawUrl !== 'string' || rawUrl === '') return null;
  const decoded = decodePathname(rawUrl);
  if (decoded == null) return null;
  const pathname = decoded.startsWith('/') ? decoded : `/${decoded}`;
  if (isTraversalPath(pathname)) return null;
  const local = localPathFor(pathname);
  if (!local) return null;
  const rootAbs = resolve(root);
  const fileAbs = resolve(rootAbs, local);
  const rootPrefix = rootAbs.endsWith(sep) ? rootAbs : `${rootAbs}${sep}`;
  if (fileAbs !== rootAbs && !fileAbs.startsWith(rootPrefix)) return null;
  return fileAbs;
}

export async function startParityStaticServer(root) {
  if (typeof root !== 'string' || root.trim() === '') {
    throw new TypeError('startParityStaticServer: root must be a non-empty string');
  }
  const server = createTrackedHttpServer(async (req, res) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method not allowed');
        return;
      }
      const decoded = decodePathname(req.url ?? '/');
      const pathname = decoded == null ? null : decoded.startsWith('/') ? decoded : `/${decoded}`;
      if (pathname == null) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
        return;
      }
      if (isTraversalPath(pathname)) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad request');
        return;
      }
      const filePath = resolveStaticRequestPath(root, req.url ?? '/');
      if (!filePath) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      await sendStaticFile(req, res, filePath);
    } catch (error) {
      if (!res.headersSent) {
        res.writeHead(error?.code === 'ENOENT' ? 404 : 400, {
          'Content-Type': 'text/plain; charset=utf-8',
        });
        res.end('Resource unavailable');
      }
    }
  });
  await new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolvePromise();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('startParityStaticServer: server did not bind to a TCP port');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const close = async () => {
    await server.closeGracefully(3000);
  };
  return { server, baseUrl, close };
}

export async function withParityBrowser(
  { root, headless = true, viewport = { width: 1280, height: 800 }, args = [] } = {},
  fn,
) {
  if (typeof fn !== 'function') {
    throw new TypeError('withParityBrowser: fn must be a function');
  }
  let started = null;
  let browser = null;
  let context = null;
  let result;
  let primaryError = null;
  let cleanupError = null;
  try {
    started = await startParityStaticServer(root);
    const executablePath = chromePath();
    if (!executablePath) {
      throw new Error(
        'withParityBrowser: Chrome/Chromium executable not found (chromePath() returned undefined); set CHROME_PATH or install Chrome/Chromium',
      );
    }
    browser = await chromium.launch({
      executablePath,
      headless,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        ...(args ?? []),
      ],
    });
    context = await browser.newContext({ viewport });
    result = await fn({ browser, context, baseUrl: started.baseUrl, chromePath: executablePath });
  } catch (error) {
    primaryError = error;
  } finally {
    const cleanups = [
      async () => {
        if (context) await context.close();
      },
      async () => {
        if (browser) await browser.close();
      },
      async () => {
        if (started) await started.close();
      },
    ];
    for (const cleanup of cleanups) {
      try {
        await cleanup();
      } catch (error) {
        cleanupError ??= error;
      }
    }
  }
  if (primaryError) throw primaryError;
  if (cleanupError) throw cleanupError;
  return result;
}

function isIgnoredRequestUrl(url) {
  let pathname;
  try {
    pathname = new URL(String(url)).pathname.toLowerCase();
  } catch {
    pathname = String(url).toLowerCase();
  }
  return (
    pathname.includes('favicon') ||
    pathname.includes('service-worker') ||
    pathname.includes('serviceworker') ||
    pathname.endsWith('/sw.js')
  );
}

function attachPageCollectors(page, { pageErrors, consoleErrors, failedRequests }) {
  page.on('pageerror', (error) => {
    pageErrors.push({ message: error?.message ?? String(error), stack: error?.stack ?? null });
  });
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    let location = null;
    try {
      location = message.location() ?? null;
    } catch {
      location = null;
    }
    consoleErrors.push({ text: message.text(), location });
  });
  page.on('response', (response) => {
    const status = response.status();
    if (status < 400) return;
    const url = response.url();
    if (isIgnoredRequestUrl(url)) return;
    let method = 'GET';
    try {
      method = response.request()?.method() ?? 'GET';
    } catch {
      method = 'GET';
    }
    failedRequests.push({ url, status, method });
  });
  page.on('requestfailed', (req) => {
    const url = req.url();
    if (isIgnoredRequestUrl(url)) return;
    const errorText = req.failure()?.errorText ?? '';
    if (errorText.includes('ERR_ABORTED') || errorText.includes('NS_BINDING_ABORTED')) return;
    failedRequests.push({ url, status: null, method: req.method(), errorText });
  });
}

async function waitForGameCanvas(page, readyTimeoutMs) {
  const timeout = Number(readyTimeoutMs);
  const deadline = Date.now() + (Number.isFinite(timeout) && timeout > 0 ? timeout : 0);
  while (Date.now() < deadline) {
    try {
      const ready = await page.evaluate(() => {
        const element = document.querySelector('#game');
        return !!element && Number(element.width) > 0 && Number(element.height) > 0;
      });
      if (ready) return { ready: true, readyReason: null };
    } catch {
      /* expected: execution context may be navigating; keep polling until deadline */
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, Math.min(100, remaining)));
  }
  return {
    ready: false,
    readyReason: `Timed out after ${readyTimeoutMs}ms waiting for #game canvas with non-zero width/height`,
  };
}

export async function openPackPage(
  context,
  baseUrl,
  pack,
  { inspect = false, beforeNavigate = null, readyTimeoutMs = 30000, settleMs = 400 } = {},
) {
  if (!context || typeof context.newPage !== 'function') {
    throw new TypeError('openPackPage: context must be a Playwright BrowserContext');
  }
  if (typeof baseUrl !== 'string' || baseUrl === '') {
    throw new TypeError('openPackPage: baseUrl must be a non-empty string');
  }
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  attachPageCollectors(page, { pageErrors, consoleErrors, failedRequests });
  const url = `${baseUrl}/?game=${encodeURIComponent(pack)}&nosw=1${inspect ? '&inspect=1' : ''}`;
  if (beforeNavigate) await beforeNavigate(page);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: readyTimeoutMs });
  } catch (error) {
    return {
      page,
      url,
      ready: false,
      readyReason: error?.message ?? String(error),
      pageErrors,
      consoleErrors,
      failedRequests,
    };
  }
  const waited = await waitForGameCanvas(page, readyTimeoutMs);
  if (waited.ready && settleMs > 0) {
    try {
      await page.waitForTimeout(settleMs);
    } catch {
      /* expected: page may close during settle; readiness was already observed */
    }
  }
  return {
    page,
    url,
    ready: waited.ready,
    readyReason: waited.readyReason,
    pageErrors,
    consoleErrors,
    failedRequests,
  };
}
