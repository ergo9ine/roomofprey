// Method ④ browser side: installs globalThis.__ropCatchProbe on the page and
// rewrites /src/**/*.js responses with instrumented catch clauses via routing.
// The page object is duck-typed (Playwright Page); no Playwright import here.
import { createCatchProbeCollector, transformCatchClauses } from './catch-probe-transform.mjs';

function relPathFromUrl(rawUrl, root) {
  try {
    const { pathname } = new URL(rawUrl);
    const decoded = decodeURIComponent(pathname);
    const marker = '/src/';
    const idx = decoded.indexOf(marker);
    if (idx >= 0) return decoded.slice(idx + 1);
    if (root) {
      const rootPosix = String(root).split('\\').join('/');
      if (decoded.startsWith(rootPosix)) return decoded.slice(rootPosix.length).replace(/^\//, '');
    }
    return decoded.replace(/^\//, '');
  } catch {
    /* expected: unparsable request URL falls back to a placeholder label */
    return '<browser-src>';
  }
}

function withoutContentLength(headers) {
  const out = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    if (key.toLowerCase() !== 'content-length') out[key] = value;
  }
  return out;
}

export async function attachCatchProbeToPage(page, { root } = {}) {
  await page.addInitScript(() => {
    const events = [];
    globalThis.__ropCatchEvents = events;
    globalThis.__ropCatchCounts = Object.create(null);
    const describe = (err) => {
      const objectLike = err !== null && (typeof err === 'object' || typeof err === 'function');
      const name = objectLike && typeof err.name === 'string' && err.name ? err.name : 'Error';
      let message = '';
      if (objectLike && typeof err.message === 'string') message = err.message;
      else if (objectLike && err.message != null) message = String(err.message);
      else if (typeof err === 'string') message = err;
      const stack = objectLike && typeof err.stack === 'string' ? err.stack : '';
      return { name, message, stack };
    };
    globalThis.__ropCatchProbe = (err, file, line, isExpected, isEmpty) => {
      const info = describe(err);
      const key = `${String(file)}:${String(line)}:${info.name}:${info.message.slice(0, 160)}`;
      globalThis.__ropCatchCounts[key] = (globalThis.__ropCatchCounts[key] ?? 0) + 1;
      const existing = events.find((e) => e.key === key);
      if (existing) {
        existing.count += 1;
        return;
      }
      if (events.length >= 200) return;
      events.push({
        key,
        name: info.name,
        message: info.message,
        stack: info.stack,
        file: String(file),
        line: Number(line) || 0,
        isExpected: Boolean(isExpected),
        isEmpty: Boolean(isEmpty),
        count: 1,
      });
    };
    window.addEventListener('error', (event) => {
      const err = event.error ?? new Error(String(event.message ?? 'window error'));
      globalThis.__ropCatchProbe(err, String(event.filename || '<window-error>'), Number(event.lineno) || 0, false, false);
    });
    window.addEventListener('unhandledrejection', (event) => {
      globalThis.__ropCatchProbe(event.reason, '<unhandledrejection>', 0, false, false);
    });
  });

  await page.route('**/src/**/*.js', async (route) => {
    let response;
    let text;
    try {
      response = await route.fetch();
      text = await response.text();
    } catch {
      await route.continue();
      return;
    }
    const relPath = relPathFromUrl(route.request().url(), root);
    const transformed = transformCatchClauses(text, relPath);
    if (transformed.parseError !== null) {
      await route.fulfill({ response, body: text });
      return;
    }
    const headers = withoutContentLength(response.headers());
    headers['content-type'] = 'application/javascript; charset=utf-8';
    await route.fulfill({ status: response.status(), headers, body: transformed.code });
  });
}

export async function collectCatchProbeFromPage(page) {
  const collector = createCatchProbeCollector();
  let raw;
  try {
    raw = await page.evaluate(() => ({
      events: globalThis.__ropCatchEvents ?? [],
      counts: globalThis.__ropCatchCounts ?? {},
    }));
  } catch {
    /* expected: page without the probe installed yields an empty report */
    return collector.report();
  }
  for (const event of raw?.events ?? []) {
    const err = { name: event.name, message: event.message, stack: event.stack };
    const times = Math.min(Math.max(Number(event.count) || 1, 1), 10000);
    for (let i = 0; i < times; i += 1) {
      collector.record(err, event.file, event.line, event.isExpected, event.isEmpty);
    }
  }
  return collector.report();
}
