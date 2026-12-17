/** ROP1 account transport integration, using the runner's real assets/native UI.
 * Only the private HTTP service is a fixture. Gameplay advances through the
 * original title controls, dialogue keys and quicksave; inspector
 * snapshots are read-only. The pre-existing remote ending bit is fixture data,
 * never advertised as an earned ending. Run with QA_HEADLESS_CASES pointing here.
 */
import assert from 'node:assert/strict';
import { checkpointShot, needSnapshot, poll, snapshotIdle, statusText, waitForBoot } from './helpers.mjs';
import { continueSavedGame, driveToIdle, focusGame, startNewGame, waitTitleGate } from './routes.mjs';
import { rop2GotoNormalTitle } from './rop2-host-play.mjs';

const USER_ID = 'qa-rop1-cloud-user';
const PROFILE_KEY = 'roomofprey.profile';
const QUICK_KEY = 'roomofprey.save.quick:0';
const PROFILE = JSON.stringify({
  format: 'roomofprey-profile-v1', version: 1,
  options: [5, 0, 0, 3, 0], endings: [2, 0, 0], didAgreeSmsCnt: 0,
});
const base = ctx => String(ctx.baseUrl).replace(/\/+$/, '');

/** In-memory HTTP service with the same revision/CAS contract as /api/saves.
 * All callers and writes are captured outside the page; no game global exists.
 */
async function installPrivateApi(ctx, { authenticated = true } = {}) {
  let revision = 4;
  const entries = { [PROFILE_KEY]: PROFILE };
  const requests = [];
  const protocolErrors = [];
  await ctx.page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const headers = request.headers();
    const item = { path: url.pathname, method, returnTo: url.searchParams.get('return_to') };
    requests.push(item);
    const respond = (body, status = 200) => route.fulfill({
      status, contentType: 'application/json',
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
      body: JSON.stringify(body),
    });
    if (url.pathname === '/api/session' && method === 'GET') {
      const returnTo = url.searchParams.get('return_to') || '/?select=1';
      return respond({
        user: authenticated ? { id: USER_ID, name: '계정 저장 QA', email: 'rop1-qa@example.invalid' } : null,
        loginUrl: `/signin-with-chatgpt?${new URLSearchParams({ return_to: returnTo })}`,
        logoutUrl: `/signout-with-chatgpt?${new URLSearchParams({ return_to: returnTo })}`,
      });
    }
    if (url.pathname === '/api/saves' && method === 'GET') {
      item.userId = headers['x-save-user-id'];
      if (item.userId !== USER_ID) protocolErrors.push('GET saves missing expected account header');
      return respond({ revision, entries: { ...entries } });
    }
    if (url.pathname === '/api/saves' && method === 'PUT') {
      const body = request.postDataJSON();
      item.userId = headers['x-save-user-id'];
      item.body = body;
      if (item.userId !== USER_ID) protocolErrors.push('PUT saves missing expected account header');
      if (body.baseRevision !== revision) {
        protocolErrors.push(`unexpected CAS revision ${body.baseRevision} != ${revision}`);
        return respond({ error: 'revision_conflict' }, 409);
      }
      if (!body.changes || Object.keys(body.changes).some(key => !key.startsWith('roomofprey.'))) {
        protocolErrors.push('non-ROP1 save batch');
        return respond({ error: 'invalid_changes' }, 400);
      }
      for (const [key, value] of Object.entries(body.changes)) {
        if (value === null) delete entries[key];
        else entries[key] = value;
      }
      revision += 1;
      return respond({ revision });
    }
    protocolErrors.push(`unexpected private API ${method} ${url.pathname}`);
    return respond({ error: 'unexpected_api' }, 400);
  });
  return { entries, requests, protocolErrors, signIn() { authenticated = true; } };
}

async function requireNoGameAccount(page, label) {
  assert.equal(await page.locator('.rop-account').count(), 0, `${label}: login UI stays on the game selector`);
}

/** Native title controls can require select, then a separate confirm tap. */
async function titleTapUntil(page, control, nextControl) {
  const selector = `div[data-native-title-menu] button[data-control="${control}"]`;
  const next = `div[data-native-title-menu] button[data-control="${nextControl}"]`;
  await page.locator(selector).click();
  await page.waitForTimeout(350);
  if (await page.locator(next).count() === 0) await page.locator(selector).click();
  await page.waitForSelector(next, { timeout: 15000 });
}

const nativeSaveReload = {
  id: 'rop1-cloud-save-native-reload',
  title: 'ROP1 remote profile, native opening/quicksave and fresh cloud Continue without in-game login UI',
  layer: 'browser-live',
  tags: ['rop1', 'cloud-save', 'account', 'save', 'load'],
  timeoutMs: 360000,
  run: async ctx => {
    const { page } = ctx;
    const api = await installPrivateApi(ctx);
    await page.goto(`${base(ctx)}/?game=1&inspect=1`, { waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await waitTitleGate(page, 'cloud-profile');
    await requireNoGameAccount(page, 'native title');
    assert.ok(api.requests.some(item => item.path === '/api/session' && item.returnTo === '/?game=1&inspect=1'));

    // A genuine unlocked ending detail proves the cloud profile was applied
    // before the native title read it. This bit was supplied by the fixture.
    await titleTapUntil(page, 'title-any', 'main-0');
    await titleTapUntil(page, 'main-0', 'new-0');
    await titleTapUntil(page, 'new-2', 'ending-1');
    await titleTapUntil(page, 'ending-1', 'ending-detail-ok');
    await requireNoGameAccount(page, 'native ending detail');
    await page.locator('button[data-control="ending-detail-ok"]').click();
    await page.waitForSelector('button[data-control="ending-1"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('button[data-control="new-0"]');
    await page.keyboard.press('Escape');
    await page.waitForSelector('button[data-control="main-0"]');
    ctx.record({ caseStep: 'remote-profile-native-ending-detail', fixtureEnding: 1, earned: false });

    await startNewGame(ctx);
    const opened = await driveToIdle(ctx, { timeoutMs: 240000, label: 'cloud-native-opening' });
    assert.equal(opened.snap.mapId, 0);
    assert.ok(snapshotIdle(opened.snap));
    await requireNoGameAccount(page, 'room idle');
    await focusGame(ctx, 'cloud-native-quicksave');

    const beforeSave = await needSnapshot(page, 'cloud-native-save-before');
    const savedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/saves'
      && response.request().method() === 'PUT'
      && typeof response.request().postDataJSON()?.changes?.[QUICK_KEY] === 'string', { timeout: 15000 });
    // A real hold spans the native 50ms Process that consumes the request.
    await page.keyboard.press('0', { delay: 150 });
    await poll(page, async () => {
      const text = await statusText(page);
      return /저장완료/.test(text) ? { ok: true, value: text } : { ok: false, detail: text };
    }, { timeoutMs: 15000, intervalMs: 25, describe: 'native quicksave completes' });
    await poll(page, async () => ({ ok: typeof api.entries[QUICK_KEY] === 'string' && api.entries[QUICK_KEY].length > 0 }), {
      timeoutMs: 15000, intervalMs: 50, describe: 'native quicksave reaches private API',
    });
    const checkpoint = api.entries[QUICK_KEY];
    assert.ok(api.requests.some(item => item.method === 'PUT' && typeof item.body?.changes?.[QUICK_KEY] === 'string'));
    assert.equal((await savedResponse).status(), 200, 'private save service acknowledges the checkpoint');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !Object.keys(localStorage).some(key => key.startsWith('roomofprey.cloud-journal.')), null, { timeout: 15000 });
    await requireNoGameAccount(page, 'native quicksave complete');
    const guestValues = await page.evaluate(keys => keys.map(key => localStorage.getItem(key)), [PROFILE_KEY, QUICK_KEY]);
    assert.deepEqual(guestValues, [null, null], 'account profile/checkpoint never overwrite guest namespace');
    await checkpointShot(ctx, 'rop1-cloud-native-quicksave');

    // Isolated QA storage setup only: remove the transport's cache/journal
    // after confirmed sync, so reload must obtain the checkpoint from HTTP.
    const removed = await page.evaluate(() => {
      const keys = Object.keys(localStorage).filter(key => key.startsWith('roomofprey.cloud-cache.') || key.startsWith('roomofprey.cloud-journal.'));
      for (const key of keys) localStorage.removeItem(key);
      return keys.length;
    });
    assert.ok(removed > 0, 'isolated account cache existed before fresh remote hydration');
    const readsBeforeReload = api.requests.filter(item => item.path === '/api/saves' && item.method === 'GET').length;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await waitTitleGate(page, 'cloud-continue');
    await requireNoGameAccount(page, 'reloaded title');
    assert.ok(api.requests.filter(item => item.path === '/api/saves' && item.method === 'GET').length > readsBeforeReload);
    await continueSavedGame(ctx, { label: 'cloud-native-continue' });
    const resumed = await driveToIdle(ctx, { timeoutMs: 60000, label: 'cloud-native-resume' });
    assert.equal(resumed.snap.mapId, beforeSave.mapId);
    assert.deepEqual(resumed.snap.inventory, beforeSave.inventory);
    assert.deepEqual(resumed.snap.switches, beforeSave.switches);
    assert.deepEqual(resumed.snap.cursor, beforeSave.cursor);
    await requireNoGameAccount(page, 'native Continue resumed room');
    assert.equal(api.entries[QUICK_KEY], checkpoint, 'Continue does not rewrite the stored checkpoint');
    assert.deepEqual(api.protocolErrors, []);
    ctx.record({ caseStep: 'cloud-native-resume-complete', requests: api.requests.map(item => ({ method: item.method, path: item.path })), checkpointBytes: checkpoint.length });
    return { coverage: { maps: [...new Set(opened.mapsSeen)], endings: [], features: ['rop1-cloud-profile', 'rop1-cloud-quicksave', 'rop1-cloud-continue', 'no-in-game-account-ui'] } };
  },
};

const selectorLogin = {
  id: 'rop1-selector-account-login',
  title: 'Selector-only ChatGPT login returns to the chooser, then real game 1 selection boots without login UI',
  layer: 'browser-live',
  tags: ['rop1', 'account', 'selector', 'login'],
  timeoutMs: 90000,
  run: async ctx => {
    const { page } = ctx;
    const api = await installPrivateApi(ctx, { authenticated: false });
    let signIns = 0;
    await page.route('**/signin-with-chatgpt?**', async route => {
      const url = new URL(route.request().url());
      const returnTo = url.searchParams.get('return_to');
      assert.equal(returnTo, '/?select=1', 'platform login returns to the exact chooser URL');
      signIns += 1;
      api.signIn();
      await route.fulfill({
        status: 302, headers: { Location: `${base(ctx)}${returnTo}`, 'Cache-Control': 'private, no-store' }, body: '',
      });
    });
    await page.goto(`${base(ctx)}/?select=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('a.series-card[data-game="1"]');
    await page.waitForSelector('.rop-account > summary');
    await page.locator('.rop-account > summary').click();
    const login = page.locator('.rop-account-login');
    await login.waitFor({ state: 'visible' });
    assert.equal(await login.getAttribute('target'), '_top');
    assert.equal(new URL(await login.getAttribute('href'), base(ctx)).pathname, '/signin-with-chatgpt');
    assert.ok(api.requests.length > 0 && api.requests.every(item => item.path === '/api/session' && item.method === 'GET'), 'chooser initializes session only');
    await login.click();
    await page.waitForURL(`${base(ctx)}/?select=1`);
    await page.waitForSelector('a.series-card[data-game="1"]');
    await poll(page, async () => {
      const identity = await page.locator('.rop-account-identity').textContent();
      return identity?.includes('계정 저장 QA') ? { ok: true, value: identity } : { ok: false, detail: identity };
    }, { timeoutMs: 15000, intervalMs: 50, describe: 'authenticated identity after platform return' });
    assert.equal(signIns, 1, 'ordinary browser login navigation ran once');
    assert.ok(api.requests.every(item => item.path === '/api/session'), 'signed-in selector never loads saves');
    await page.locator('a.series-card[data-game="1"]').click();
    await page.waitForURL(`${base(ctx)}/?game=1`);
    await waitForBoot(page);
    await requireNoGameAccount(page, 'game selected after login');
    assert.ok(api.requests.some(item => item.path === '/api/session' && item.returnTo === '/?game=1'), 'game boot rechecks authenticated session');
    assert.ok(api.requests.some(item => item.path === '/api/saves' && item.method === 'GET' && item.userId === USER_ID), 'ROP1 loads account-scoped saves');
    assert.deepEqual(api.protocolErrors, []);
    ctx.record({ caseStep: 'selector-platform-login-return-game1', signIns, requestPaths: api.requests.map(item => item.path) });
    return { coverage: { maps: [], endings: [], features: ['selector-account-login', 'selector-login-return', 'no-in-game-account-ui'] } };
  },
};

const excludedPages = {
  id: 'rop1-cloud-excluded-pages',
  title: 'Chooser uses session-only login UI; game 2 and unregistered game 7 use no private APIs or login UI',
  layer: 'browser-live',
  tags: ['rop1', 'account', 'chooser', 'isolation'],
  timeoutMs: 120000,
  run: async ctx => {
    const { page } = ctx;
    const api = await installPrivateApi(ctx);
    let selectorRequests = 0;
    const requireExcluded = async label => {
      await page.waitForTimeout(250);
      assert.equal(await page.locator('.rop-account').count(), 0, `${label}: account UI absent`);
      assert.equal(api.requests.length, selectorRequests, `${label}: no additional private API requests`);
      ctx.record({ caseStep: 'cloud-excluded-page', page: label });
    };
    await page.goto(`${base(ctx)}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('a.series-card[data-game="1"]');
    await page.waitForSelector('.rop-account');
    await poll(page, async () => ({ ok: api.requests.length > 0 }), {
      timeoutMs: 15000, intervalMs: 50, describe: 'selector session read',
    });
    assert.equal(await page.locator('.rop-account').count(), 1);
    assert.ok(api.requests.every(item => item.path === '/api/session' && item.method === 'GET'), 'selector never loads or writes saves');
    selectorRequests = api.requests.length;
    ctx.record({ caseStep: 'selector-session-only', requests: selectorRequests });
    await rop2GotoNormalTitle(ctx);
    await requireExcluded('game-2-native-title');
    await page.goto(`${base(ctx)}/?game=7`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.series-soon-back');
    await requireExcluded('unregistered-game-7');
    return { coverage: { maps: [], endings: [], features: ['selector-session-only', 'account-rop1-only-storage'] } };
  },
};

export const cases = [nativeSaveReload, selectorLogin, excludedPages];
