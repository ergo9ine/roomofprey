/** Series front door browser-live cases (src/entry.js + src/ui/game-select.js).
 *
 * The bare URL shows the 검은방 1..6 chooser; every entry is a real `?game=N`
 * link. The chooser loads only src/entry.js, src/ui/game-select.js and the
 * import-free src/game/series-list.js - no engine module, no game data, no
 * request to any game asset tree (assets, assets2.., snd) - until a choice is made. Games 1-4 are
 * chosen and their title is waited for; games 5/6 cannot stage their
 * gitignored data in this environment, so for them the case asserts the
 * navigation and that single document request for ?game=N (answered with an
 * inert stub), plus no uncaught error from the selector itself before the
 * choice. More cases pin the short-viewport layouts (568x320 landscape,
 * 360x640 portrait, last choice 6: heading on screen), every non-canonical
 * `?game=` value showing the chooser, and the Korean coming-soon page.
 *
 * Registered in tests/headless/cases.mjs; also loadable on its own via
 * QA_HEADLESS_CASES=tests/headless/series-select-cases.mjs.
 */
import assert from 'node:assert/strict';

import { poll, waitForBoot } from './helpers.mjs';

const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
};
const LANDSCAPE = { viewport: { width: 844, height: 390 } };

const bareUrl = (ctx) => `${String(ctx.baseUrl).replace(/\/+$/, '')}/`;

/** Watch selector-phase noise: uncaught errors and any request to a game
 *  data tree (assets*, snd) before a choice is made. */
function watchSelectorPhase(page) {
  const seen = { errors: [], dataRequests: [], srcRequests: [] };
  const onError = (e) => seen.errors.push(String(e));
  const onRequest = (req) => {
    const path = new URL(req.url()).pathname;
    if (/\/assets\d*\//.test(path)) seen.dataRequests.push(path);
    const src = /\/src\/.+$/.exec(path);
    if (src) seen.srcRequests.push(src[0]);
  };
  page.on('pageerror', onError);
  page.on('request', onRequest);
  return { seen, stop() { page.off('pageerror', onError); page.off('request', onRequest); } };
}

async function assertFrontDoor(page, label) {
  await page.waitForSelector('#series-select a.series-card');
  const info = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#series-select a.series-card')];
    const de = document.documentElement;
    return {
      hrefs: cards.map((a) => a.getAttribute('href')),
      games: cards.map((a) => a.getAttribute('data-game')),
      labels: cards.map((a) => a.getAttribute('aria-label')),
      names: cards.map((a) => a.querySelector('.series-name')?.textContent),
      captions: cards.map((a) => a.querySelector('.series-caption')?.textContent),
      tags: cards.map((a) => a.querySelector('.series-tag-landscape')?.textContent ?? null),
      heights: cards.map((a) => Math.round(a.getBoundingClientRect().height)),
      stageDisplay: getComputedStyle(document.querySelector('main.stage')).display,
      overflowX: de.scrollWidth > de.clientWidth,
      dataPack: de.getAttribute('data-pack'),
      canvasVisible: !!document.getElementById('game')?.offsetParent,
      viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? null,
      userSelect: getComputedStyle(document.body).userSelect,
    };
  });
  assert.deepEqual(info.hrefs, ['?game=1', '?game=2', '?game=3', '?game=4', '?game=5', '?game=6'], `${label}: six relative ?game=N links`);
  assert.deepEqual(info.names, ['검은방 1', '검은방 2', '검은방 3', '검은방 4', '검은방 5', '검은방 6'], `${label}: series numerals explicit`);
  assert.deepEqual(info.captions.slice(4), ['회색도시', '회색도시 2'], `${label}: 5/6 carry product names`);
  assert.deepEqual(info.tags.map((t) => t !== null), [false, false, false, true, true, true], `${label}: landscape packs marked`);
  assert.equal(info.tags[3], '가로 화면', `${label}: pack 4 labelled landscape`);
  for (const [i, text] of info.labels.entries()) assert.match(text, new RegExp(`^검은방 ${i + 1}`), `${label}: aria-label ${i + 1}`);
  assert.equal(info.stageDisplay, 'none', `${label}: game shell hidden`);
  assert.equal(info.canvasVisible, false, `${label}: no game canvas shown`);
  assert.equal(info.overflowX, false, `${label}: no horizontal scroll`);
  assert.equal(info.dataPack, null, `${label}: no data-pack before a choice`);
  for (const h of info.heights) assert.ok(h >= 44, `${label}: touch target >= 44px (got ${h})`);
  assert.ok(!/maximum-scale|user-scalable/.test(info.viewportMeta ?? ''), `${label}: pinch-zoom allowed on the chooser (viewport: ${info.viewportMeta})`);
  assert.notEqual(info.userSelect, 'none', `${label}: chooser text is selectable`);
  return info;
}

/** Heading/grid geometry of the mounted chooser. */
async function chooserGeometry(page) {
  return page.evaluate(() => {
    const h1 = document.querySelector('#series-select h1').getBoundingClientRect();
    const cards = [...document.querySelectorAll('#series-select a.series-card')];
    const tops = cards.map((a) => Math.round(a.getBoundingClientRect().top));
    const firstRowEnd = tops.findIndex((t) => t !== tops[0]);
    const de = document.documentElement;
    return {
      h1Top: Math.round(h1.top),
      h1Bottom: Math.round(h1.bottom),
      vh: innerHeight,
      scrollY: Math.round(scrollY),
      scrollH: de.scrollHeight,
      cols: firstRowEnd === -1 ? cards.length : firstRowEnd,
      lastBottom: Math.round(cards[cards.length - 1].getBoundingClientRect().bottom),
      activeGame: document.activeElement?.getAttribute('data-game') ?? null,
      lastLabel: document.querySelector('a.series-card.is-last')?.getAttribute('aria-label') ?? null,
      overflowX: de.scrollWidth > de.clientWidth,
    };
  });
}

async function waitForGameTitle(page, id) {
  // The click/key started a real navigation: let the new document commit
  // before any evaluate (a poll straddling the swap loses its context).
  await page.waitForURL((url) => url.searchParams.get('game') === String(id), { waitUntil: 'domcontentloaded' });
  if (id === 1) {
    await waitForBoot(page);
    return;
  }
  await poll(page, async () => {
    const st = await page.evaluate(() => {
      const g = document.getElementById('game');
      return {
        status: document.getElementById('status')?.textContent ?? null,
        game: g?.dataset?.game ?? null,
        s2: g?.dataset?.rop2State ?? null,
        s3: g?.dataset?.rop3State ?? null,
        s4: g?.dataset?.rop4State ?? null,
        pack: document.documentElement.getAttribute('data-pack'),
      };
    });
    if (typeof st.status === 'string' && st.status.startsWith('오류')) throw new Error(`game ${id} boot failed: ${st.status}`);
    const state = { 2: st.s2, 3: st.s3, 4: st.s4 }[id];
    return st.game === String(id) && state === 'title' ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
  }, { timeoutMs: 45000, intervalMs: 100, describe: `game ${id} title` });
}

/** Games 5/6 cannot stage their gitignored data here (no APKs), so their
 *  host would 404 on assets. The entry's navigation is observed instead: the
 *  document request for ?game=N is answered with an inert stub page. */
async function stubUnportedGame(page, id) {
  const requested = [];
  await page.route((url) => url.searchParams.get('game') === String(id) && !/\.\w+$/.test(url.pathname), (route) => {
    requested.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title><p id="stub">game host</p>' });
  });
  return requested;
}

async function expectUnportedNavigation(page, id, requested) {
  await page.waitForSelector('#stub');
  assert.equal(requested.length, 1, `exactly one document request for game ${id}`);
  assert.equal(new URL(requested[0]).searchParams.get('game'), String(id), `navigated to ?game=${id}`);
  assert.ok(new URL(requested[0]).search === `?game=${id}`, 'relative ?game=N, no extra params');
}

const frontDoorPortrait = {
  id: 'series-select-portrait-click',
  title: 'Bare URL shows the 검은방 1-6 chooser (phone portrait); clicking each entry starts that game',
  layer: 'browser-live',
  // not `boot`: the quick tier (filter boot|remount|fixture) keeps every case at the 120 s fallback, and clicking all six entries boots
  // every pack (declared 360 s)
  tags: ['selector', 'front-door'],
  timeoutMs: 360000,
  contextOptions: PHONE,
  run: async (ctx) => {
    const { page } = ctx;
    const watch = watchSelectorPhase(page);
    await page.goto(bareUrl(ctx), { waitUntil: 'domcontentloaded' });
    await assertFrontDoor(page, 'portrait');
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-game'));
    assert.equal(focused, '1', 'first entry focused when nothing is remembered');
    assert.deepEqual(watch.seen.errors, [], 'no uncaught error in the selector');
    assert.deepEqual(watch.seen.dataRequests, [], 'no game data fetched before a choice');
    assert.deepEqual([...new Set(watch.seen.srcRequests)].sort(),
      ['/src/entry.js', '/src/game/series-list.js', '/src/ui/game-select.js'],
      'the chooser loads only the entry, its UI module and the import-free series list - no registry, engine or app host');
    // Keyboard hint: hidden on a touch phone until a key is pressed, then three
    // whole phrases (no phrase wraps; never a lone "시작" line at 390px).
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.series-hint')).display), 'none', 'no keyboard hint on a touch phone');
    await page.keyboard.press('Shift');
    const hint = await page.evaluate(() => {
      const el = document.querySelector('.series-hint');
      return { display: getComputedStyle(el).display, spans: [...el.querySelectorAll('span')].map((x) => ({ text: x.textContent, rects: x.getClientRects().length, height: Math.round(x.getBoundingClientRect().height) })), overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
    });
    assert.equal(hint.display, 'flex', 'a key press reveals the keyboard hint');
    assert.deepEqual(hint.spans.map((x) => x.text), ['숫자키 1~6으로 바로 시작', '방향키로 이동', 'Enter/Space로 시작']);
    for (const span of hint.spans) assert.equal(span.rects, 1, `hint phrase stays on one line: ${span.text}`);
    assert.equal(hint.overflowX, false, 'hint does not overflow at 390px');
    watch.stop();
    for (const id of [1, 2, 3, 4, 5, 6]) {
      await page.goto(bareUrl(ctx), { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(`#series-select a[data-game="${id}"]`);
      const requested = id >= 5 ? await stubUnportedGame(page, id) : null;
      await page.click(`#series-select a[data-game="${id}"]`);
      if (id <= 4) {
        await waitForGameTitle(page, id);
        const gameViewport = await page.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content'));
        assert.match(gameViewport ?? '', /maximum-scale=1, user-scalable=no/, `game ${id} keeps its no-zoom viewport`);
      } else await expectUnportedNavigation(page, id, requested);
      ctx.record({ case: 'series-select-portrait-click', game: id, url: page.url() });
    }
    return { coverage: { maps: [], endings: [], features: ['series-selector'] } };
  },
};

const frontDoorLandscapeKeys = {
  id: 'series-select-landscape-keys',
  title: 'Chooser (landscape): digit keys / arrows+Enter start games, Back returns, last choice is remembered',
  layer: 'browser-live',
  tags: ['selector', 'keyboard'],
  timeoutMs: 360000,
  contextOptions: LANDSCAPE,
  run: async (ctx) => {
    const { page } = ctx;
    await page.goto(bareUrl(ctx), { waitUntil: 'domcontentloaded' });
    await assertFrontDoor(page, 'landscape');
    // Arrow/Tab focus movement over the 3-column grid: Right, Down, Left.
    const focusedGame = () => page.evaluate(() => document.activeElement?.getAttribute('data-game'));
    assert.equal(await focusedGame(), '1');
    await page.keyboard.press('ArrowRight');
    assert.equal(await focusedGame(), '2');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focusedGame(), '5', 'ArrowDown moves one grid row (3 columns)');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await focusedGame(), '4');
    await page.keyboard.press('ArrowUp');
    assert.equal(await focusedGame(), '1');
    await page.keyboard.press('Tab');
    assert.equal(await focusedGame(), '2', 'Tab walks the real links');
    // Enter on the focused entry navigates by real link; Back returns to the
    // chooser with that choice remembered + focused. (A started game owns the
    // browser Back key as the native BACK key - history re-push in app.js -
    // so the Back round trip is proven on the inert stub of game 5.)
    await page.keyboard.press('ArrowDown');
    assert.equal(await focusedGame(), '5');
    const requested5 = await stubUnportedGame(page, 5);
    await page.keyboard.press('Enter');
    await expectUnportedNavigation(page, 5, requested5);
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#series-select a.series-card');
    assert.equal(await focusedGame(), '5', 'Back returns to the chooser with the last choice focused');
    const last = await page.evaluate(() => document.querySelector('a.series-card.is-last')?.getAttribute('data-game'));
    assert.equal(last, '5', 'last choice highlighted');
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowLeft');
    assert.equal(await focusedGame(), '2');
    // Space starts the focused entry too.
    await page.keyboard.press('ArrowRight');
    assert.equal(await focusedGame(), '3');
    await page.keyboard.press(' ');
    await waitForGameTitle(page, 3);
    // Digit keys start directly, including 4 and the unported 5/6 hosts.
    for (const id of [1, 4, 5, 6]) {
      await page.goto(bareUrl(ctx), { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#series-select a.series-card');
      const requested = id >= 5 ? await stubUnportedGame(page, id) : null;
      await page.keyboard.press(String(id));
      if (id <= 4) await waitForGameTitle(page, id);
      else await expectUnportedNavigation(page, id, requested);
      ctx.record({ case: 'series-select-landscape-keys', game: id, url: page.url() });
    }
    // ?inspect=1 without a game still boots pack 1 directly (diagnostics kit).
    await page.goto(`${bareUrl(ctx)}?inspect=1`, { waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    assert.equal(await page.evaluate(() => !!document.getElementById('series-select')), false, 'no chooser with ?inspect=1');
    return { coverage: { maps: [], endings: [], features: ['series-selector'] } };
  },
};

const rememberSix = (page) => page.addInitScript(() => {
  try { localStorage.setItem('roomofprey.series.last', '6'); } catch { /* storage blocked */ }
});

const frontDoorShortViewports = {
  id: 'series-select-short-viewports',
  title: 'Chooser on short phones (568x320 landscape, 360x640 portrait, last choice 6): heading on screen, no scrolling column',
  layer: 'browser-live',
  tags: ['selector', 'layout'],
  timeoutMs: 120000,
  contextOptions: { viewport: { width: 568, height: 320 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  run: async (ctx) => {
    const { page } = ctx;
    await rememberSix(page);
    for (const { width, height, cols, label } of [
      { width: 568, height: 320, cols: 3, label: '568x320 landscape (iPhone SE 1st gen)' },
      { width: 360, height: 640, cols: 1, label: '360x640 portrait' },
      { width: 375, height: 667, cols: 1, label: '375x667 portrait' },
      { width: 640, height: 360, cols: 3, label: '640x360 landscape' },
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(bareUrl(ctx), { waitUntil: 'domcontentloaded' });
      await assertFrontDoor(page, label);
      const geo = await chooserGeometry(page);
      assert.equal(geo.activeGame, '6', `${label}: remembered card 6 is focused`);
      assert.match(geo.lastLabel ?? '', /최근 플레이$/, `${label}: the remembered card's spoken name includes 최근 플레이`);
      assert.equal(geo.cols, cols, `${label}: ${cols} column(s)`);
      assert.equal(geo.scrollY, 0, `${label}: page opens unscrolled (heading never scrolled away)`);
      assert.ok(geo.h1Top >= 0 && geo.h1Bottom <= geo.vh, `${label}: heading on screen (top ${geo.h1Top}, bottom ${geo.h1Bottom}, viewport ${geo.vh})`);
      assert.ok(geo.scrollH <= geo.vh, `${label}: whole chooser fits without scrolling (page ${geo.scrollH}px in ${geo.vh}px)`);
      assert.ok(geo.lastBottom <= geo.vh, `${label}: the remembered card is fully on screen (bottom ${geo.lastBottom})`);
      assert.equal(geo.overflowX, false, `${label}: no horizontal scroll`);
      ctx.record({ case: 'series-select-short-viewports', viewport: label, geo });
    }
    return { coverage: { maps: [], endings: [], features: ['series-selector'] } };
  },
};

const frontDoorInvalidGame = {
  id: 'series-select-invalid-game',
  title: 'Every non-canonical ?game= value shows the chooser (no silent pack 1); canonical 7..99 shows the Korean coming-soon page',
  layer: 'browser-live',
  tags: ['selector', 'url'],
  timeoutMs: 180000,
  contextOptions: PHONE,
  run: async (ctx) => {
    const { page } = ctx;
    const watch = watchSelectorPhase(page);
    for (const raw of ['abc', '0', '-1', '3.5', '3abc', '%20', '1e0', '0x3', '05', '100', '99999999999999999999', '']) {
      await page.goto(`${bareUrl(ctx)}?game=${raw}`, { waitUntil: 'domcontentloaded' });
      await assertFrontDoor(page, `?game=${raw}`);
      const booted = await page.evaluate(() => ({
        inspect: document.documentElement.getAttribute('data-inspect'),
        pack: document.documentElement.getAttribute('data-pack'),
        coming: !!document.querySelector('.series-soon'),
      }));
      assert.deepEqual(booted, { inspect: null, pack: null, coming: false }, `?game=${raw}: chooser only, no game host`);
      ctx.record({ case: 'series-select-invalid-game', value: raw });
    }
    assert.deepEqual(watch.seen.errors, [], 'no uncaught error');
    assert.deepEqual(watch.seen.dataRequests, [], 'no game data fetched for a bad game value');
    // ?select=0 is still the chooser.
    await page.goto(`${bareUrl(ctx)}?select=0`, { waitUntil: 'domcontentloaded' });
    await assertFrontDoor(page, '?select=0');

    // Canonical but unregistered number: the host's coming-soon page (Korean only).
    for (const n of ['9', '42']) {
      await page.goto(`${bareUrl(ctx)}?game=${n}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#series-select.series-soon', { timeout: 30000 });
      const soon = await page.evaluate(() => {
        const root = document.getElementById('series-select');
        const box = (el) => el.getBoundingClientRect();
        const h1 = box(root.querySelector('h1'));
        const link = root.querySelector('a');
        return {
          texts: [...root.querySelectorAll('p, h1, a')].map((e) => e.textContent),
          h1: root.querySelector('h1').textContent,
          href: link.getAttribute('href'),
          linkHeight: Math.round(box(link).height),
          centreY: Math.round(((h1.top + h1.bottom) / 2) / innerHeight * 100),
          stage: getComputedStyle(document.querySelector('main.stage')).display,
          active: document.activeElement === link,
          status: document.getElementById('status')?.textContent ?? '',
          viewportMeta: document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '',
          overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
        };
      });
      assert.ok(soon.texts.includes(`검은방 ${n}`), `?game=${n}: pack title shown (${JSON.stringify(soon.texts)})`);
      assert.equal(soon.h1, '준비 중인 시리즈입니다');
      assert.ok(!soon.texts.some((t) => /[A-Za-z]/.test(t)), `?game=${n}: no English (${JSON.stringify(soon.texts)})`);
      assert.ok(!soon.texts.some((t) => t.includes('지금 플레이')), 'no stale sentence');
      assert.equal(soon.href, '?select=1');
      assert.ok(soon.linkHeight >= 44, `back link is a touch target (${soon.linkHeight}px)`);
      assert.ok(soon.centreY > 25 && soon.centreY < 75, `page content is centred, not a panel at the bottom (heading at ${soon.centreY}% of the viewport)`);
      assert.equal(soon.stage, 'none', 'game shell hidden');
      assert.equal(soon.active, true, 'the way back is focused');
      assert.equal(soon.status, `검은방 ${n}: 준비 중인 시리즈입니다.`);
      assert.ok(!/user-scalable/.test(soon.viewportMeta), 'zoom allowed on the coming-soon page');
      assert.equal(soon.overflowX, false);
      ctx.record({ case: 'series-select-invalid-game', comingSoon: n });
    }
    assert.deepEqual(watch.seen.dataRequests, [], 'the coming-soon page fetches no game data');
    // The way back leads to the chooser.
    await page.click('#series-select a');
    await page.waitForSelector('#series-select a.series-card');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#series-select a.series-card').length), 6);
    watch.stop();
    return { coverage: { maps: [], endings: [], features: ['series-selector'] } };
  },
};

export const seriesSelectCases = [frontDoorPortrait, frontDoorLandscapeKeys, frontDoorShortViewports, frontDoorInvalidGame];
export const cases = seriesSelectCases;
