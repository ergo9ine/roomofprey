// QA-01 regression: the runtime `inspect` option must reach the Pack-1
// host context so the read-only inspector follows live session transitions
// (title -> first dialogue on map 105 -> next dialogue line), while ordinary
// `?game=1` play keeps diagnostics absent. DOM-only: no host-context hook,
// no route changes, drives the genuine title controls.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';

const ROOT = resolve(import.meta.dirname, '../../..');

function findBrowserExecutable() {
  return [
    process.env.ROP_CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    chromium.executablePath(),
  ].find((candidate) => candidate && existsSync(candidate));
}

let server;
let browser;
let baseUrl;

before(async () => {
  server = createServer((req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(resolve(ROOT, 'public/index.html')));
        return;
      }
      const file = resolve(ROOT, url.pathname.startsWith('/src/') ? `.${url.pathname}` : `public${url.pathname}`);
      if (!file.startsWith(ROOT) || !existsSync(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const contentType = {
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.html': 'text/html',
        '.webmanifest': 'application/manifest+json',
      }[extname(file)] ?? 'application/octet-stream';
      res.setHeader('Content-Type', contentType);
      res.end(readFileSync(file));
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const executablePath = findBrowserExecutable();
  assert.ok(executablePath, 'a headless Chromium browser is required');
  browser = await chromium.launch({ executablePath, headless: true });
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((done) => server.close(done));
});

/** Drive title -> main -> new game -> fresh, then wait for live dialogue. */
async function driveToFirstDialogue(page) {
  await page.waitForSelector('div[data-native-title-menu][data-title-gate="open"]', { timeout: 30000 });
  for (const id of ['title-any', 'main-0', 'new-0', 'fresh-0']) {
    const control = page.locator(`div[data-native-title-menu] button[data-control="${id}"]`);
    await control.waitFor({ state: 'visible', timeout: 20000 });
    await control.click();
  }
  await page.waitForFunction(() => {
    const live = document.getElementById('dialogue-live');
    return live?.dataset?.mapId === '105' && live?.dataset?.wait === 'dialogue';
  }, undefined, { timeout: 40000 });
  // The live region fills as the opening line is revealed, just after the
  // wait flips to dialogue; wait for that real text before capturing it.
  await page.waitForFunction(() => {
    const live = document.getElementById('dialogue-live');
    return live?.dataset?.mapId === '105' && live?.dataset?.wait === 'dialogue'
      && (live?.textContent ?? '').length > 0;
  }, undefined, { timeout: 20000 });
}

/** Public DOM snapshot of the live dialogue and the inspector surface. */
async function readDomState(page) {
  return page.evaluate(() => {
    const inspector = document.getElementById('inspector');
    const pre = inspector?.querySelector('pre') ?? null;
    const live = document.getElementById('dialogue-live');
    return {
      search: location.search,
      dataInspect: document.documentElement.getAttribute('data-inspect'),
      inspectorHidden: inspector?.hidden ?? null,
      inspectorPresent: !!inspector,
      heading: inspector?.querySelector('h3')?.textContent ?? null,
      preText: pre?.textContent ?? null,
      mapId: live?.dataset?.mapId ?? null,
      wait: live?.dataset?.wait ?? null,
      dialogueText: live?.textContent ?? '',
    };
  });
}

async function runCase(query, expectInspect) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  try {
    await page.goto(`${baseUrl}/${query}`);
    await driveToFirstDialogue(page);

    if (expectInspect) {
      await page.waitForFunction(() => {
        const inspector = document.getElementById('inspector');
        const heading = inspector?.querySelector('h3')?.textContent ?? '';
        return inspector?.hidden === false
          && !!inspector?.querySelector('pre')
          && heading.includes('세션 스냅샷 (맵 105,');
      }, undefined, { timeout: 20000 });
      const first = await readDomState(page);
      assert.equal(first.search, query);
      assert.equal(first.dataInspect, '1');
      assert.equal(first.inspectorHidden, false);
      assert.equal(first.mapId, '105');
      assert.equal(first.wait, 'dialogue');
      assert.ok(first.dialogueText.length > 0, 'first live dialogue is present');
      assert.match(first.heading ?? '', /^세션 스냅샷 \(맵 105,/);
      const firstSnap = JSON.parse(first.preText);
      assert.equal(firstSnap.mapId, 105);
      assert.equal(firstSnap.wait, 'dialogue');
      assert.ok(!first.preText.includes('세션 없음'), 'inspector left the title placeholder');

      await page.keyboard.press('Enter');
      await page.waitForFunction((firstPre) => {
        const inspector = document.getElementById('inspector');
        const pre = inspector?.querySelector('pre');
        const live = document.getElementById('dialogue-live');
        return !!pre && pre.textContent !== firstPre
          && live?.dataset?.mapId === '105' && live?.dataset?.wait === 'dialogue';
      }, first.preText, { timeout: 20000 });
      const second = await readDomState(page);
      assert.equal(second.inspectorHidden, false);
      assert.equal(second.mapId, '105');
      assert.equal(second.wait, 'dialogue');
      assert.notEqual(second.preText, first.preText, 'inspector followed the dialogue transition');
      const secondSnap = JSON.parse(second.preText);
      assert.equal(secondSnap.mapId, 105);
      assert.equal(secondSnap.wait, 'dialogue');
    } else {
      const first = await readDomState(page);
      assert.equal(first.search, query);
      assert.equal(first.dataInspect, '0');
      assert.equal(first.mapId, '105');
      assert.equal(first.wait, 'dialogue');
      assert.ok(first.dialogueText.length > 0, 'first live dialogue is present');
      assert.equal(first.preText, null, 'default play builds no inspector snapshot');
      assert.ok(first.inspectorHidden || !first.inspectorPresent, 'default play hides the inspector');

      await page.keyboard.press('Enter');
      await page.waitForFunction((firstText) => {
        const live = document.getElementById('dialogue-live');
        return live?.dataset?.mapId === '105' && live?.dataset?.wait === 'dialogue'
          && (live?.textContent ?? '') !== firstText;
      }, first.dialogueText, { timeout: 20000 });
      const second = await readDomState(page);
      assert.equal(second.mapId, '105');
      assert.equal(second.wait, 'dialogue');
      assert.equal(second.preText, null, 'default play still builds no inspector snapshot');
      assert.ok(second.inspectorHidden || !second.inspectorPresent, 'default play still hides the inspector');
    }
    assert.deepEqual(pageErrors, []);
  } finally {
    await context.close();
  }
}

test('QA-01 ?inspect=1 inspector updates through the first live dialogue', async () => {
  await runCase('?inspect=1', true);
});

test('QA-01 ?game=1&inspect=1 inspector updates through the first live dialogue', async () => {
  await runCase('?game=1&inspect=1', true);
});

test('QA-01 ?game=1 keeps the inspector absent through the first live dialogue', async () => {
  await runCase('?game=1', false);
});
