/** RoP6 (grey-city 2) CI lane browser case: the hub's three shop buttons
 * become screens on the free economy.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ci-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *  (P6-AX folds it into tests/headless/rop6-cases.mjs after the round; the
 *  handoff hunk is in .analysis/rop6/audit/CI-mainmenu.md.)
 *
 *  What it proves, browser-live over the REAL staged bytes:
 *  - title -> hub (through the StateCheck/ScreenRate leg), then a REAL
 *    canvas tap on the hub shop twin (20,460,454,224) mounts ShopMenu
 *    (form 30, arm 3 @0x1910a2) with ink on the canvas;
 *  - a slot tap selects (sound shop_menu_item_slot), the re-tap opens the
 *    buy-confirm popup, and YES is the device-true silent no-op
 *    (shipped type -3 exits @0x174cc0 — the season-pass buy is dead);
 *  - the row-0 re-tap rides LinkBtn type 0 to CashShopMenu::Create @0x180968;
 *    a REAL canvas tap on slot 0's buy twin runs T27+T28 and mints 3000
 *    (txn 0, PRICE 0 by shipped bytes), the point balance follows the
 *    server cash, and the AccountRegister tail refuses by name @0x17e8f4;
 *  - back on the hub, a REAL canvas tap on the postbox twin mounts
 *    PostboxMenu (form 27, T38 gift_count 0), receive-all answers 0, and
 *    close returns to the hub.
 *
 *  Rules honoured: node assert + Playwright page API only; throw on a failed
 *  assertion; no fabricated pass/skip; ink is sampled canvas readback.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { poll } from './helpers.mjs';
import { dismissFirstCashHelp } from './lib/rop6-cash-guide.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    let rel = '';
    try {
      const u = new URL(route.request().url());
      rel = decodeURIComponent(u.pathname.slice('/assets6/'.length));
    } catch {
      return route.continue();
    }
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(ASSETS6, rel);
    if (!full.startsWith(`${ASSETS6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    else if (full.endsWith('.ttf')) contentType = 'font/ttf';
    return route.fulfill({ status: 200, contentType, body });
  });
}

function rop6Oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    let lit = 0;
    try {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    } catch { lit = -1; }
    return {
      rop6State: d.rop6State ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuBgm: d.rop6MainmenuBgm ?? null,
      rop6MainmenuPaint: d.rop6MainmenuPaint ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6MainmenuRefused: d.rop6MainmenuRefused ?? null,
      rop6ShopTap: d.rop6ShopTap ?? null,
      rop6ShopBought: d.rop6ShopBought ?? null,
      rop6ShopPaint: d.rop6ShopPaint ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null, lit },
    };
  });
}

async function bootRoP6ToSettled(ctx, { query = '' } = {}) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  ctx.record({ helper: 'gotoGame6', url });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const painted = s.canvas.lit > 0;
    const settled = s.rop6State === 'title' && painted;
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} lit=${s.canvas.lit}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to a painted title' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box, assertHubGuidePrefetch) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire} rate=${s.rop6ScreenRate ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await rop6Oracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await rop6Oracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    assertHubGuidePrefetch();
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 30000, describe: 'the hub mounted (CreateNextMenu -> MainMenu @0x191e6c)' });
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  return hub;
}

async function rop6ShopPainted(page, kind) {
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const ok = s.rop6MainmenuScreen === `${kind}:mounted` && String(s.rop6ShopPaint ?? '').startsWith(`${kind}:`);
    return ok ? { ok: true, value: s } : { ok: false, detail: `screen=${s.rop6MainmenuScreen ?? '-'} paint=${s.rop6ShopPaint ?? '-'}` };
  }, { timeoutMs: 20000, describe: `the ${kind} screen mounted + painted` });
}

export const cases = [
  {
    id: 'rop6-hub-shop-buy',
    title: 'Game pack 6 hub shops: ShopMenu mounts by canvas tap, CashShop free-mints 3000 by canvas tap, Postbox lists empty and closes',
    layer: 'browser-live',
    tags: ['shop', 'hub', 'rop6', 'game6'],
    run: async (ctx) => {
      const st0 = await bootRoP6ToSettled(ctx);
      if (st0.rop6State === 'refused') throw new Error('game-6 refused to boot');
      const { page } = ctx;
      const box0 = await page.locator('#game').boundingBox();
      // Watch for guide sprite warms issued during real hub entry.
      let firstCashHelpSpriteRequested = false;
      const hubGuideSpritesRequested = [];
      /**
       * Flag guide sprite requests issued during hub entry.
       * @param {{ url: () => string }} request
       * @returns {void}
       */
      const onGuideSpriteRequest = (request) => {
        const pathname = new URL(request.url()).pathname;
        if (pathname.endsWith('/assets6/blobs/sprite.png/1_562.bin')) {
          firstCashHelpSpriteRequested = true;
        }
        for (const name of ['1_504.bin', '1_508.bin']) {
          if (pathname.endsWith(`/assets6/blobs/sprite.png/${name}`)) {
            hubGuideSpritesRequested.push(name);
          }
        }
      };
      /**
       * Require both hub guide sprites to have been requested exactly once.
       * @returns {void}
       */
      const assertHubGuidePrefetch = () => {
        assert.deepEqual(
          [...hubGuideSpritesRequested].sort(),
          ['1_504.bin', '1_508.bin'],
          'both hub guide sprites were requested exactly once by this point',
        );
      };
      let hub;
      page.on('request', onGuideSpriteRequest);
      try {
        hub = await rop6TitleToHub(ctx, page, box0, assertHubGuidePrefetch);
      } finally {
        page.off('request', onGuideSpriteRequest);
      }
      ctx.record({
        helper: 'firstCashHelpPrefetch',
        firstCashHelpSpriteRequested,
        hubGuideSpritesRequested: [...hubGuideSpritesRequested],
      });
      assert.equal(firstCashHelpSpriteRequested, true, 'hub entry issued the first cash help sprite request before the shop tap');
      assertHubGuidePrefetch();
      assert.match(String(hub.rop6Mainmenu), /^hub:\d+:/, 'the hub mounted over live loop state');
      assert.equal(hub.rop6MainmenuBgm, 's472.mp3', 'the hub BGM plays (SET_07 row 130 @0x191f9c)');
      const box = await page.locator('#game').boundingBox();
      const cwh0 = { w: hub.canvas.w, h: hub.canvas.h };
      // (1) hub shop twin (20,460,454,224) by REAL canvas tap -> ShopMenu.
      await rop6TapDesign(page, box, cwh0, 247, 572);
      const sh = await rop6ShopPainted(page, 'shop');
      ctx.record({ case: 'rop6-hub-shop-buy', shop: sh.rop6ShopPaint, hit: sh.rop6MainmenuHit });
      assert.equal(sh.rop6MainmenuHit, 'shop', 'the canvas tap hit the shop twin (arm 3 @0x190f11)');
      assert.match(String(sh.rop6ShopPaint), /^shop:\d+:\d+$/, 'the shop painted its plan');
      assert.ok(sh.canvas.lit > 500, `ink on the shop screen (${sh.canvas.lit})`);
      // (2) slot 2 (867,94,198,198) by shell tap (same verb as canvas):
      // select, re-tap -> buy popup, YES -> shop-buy task 26 (type -3 THEATER parity).
      const sel = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(966, 193));
      assert.equal(sel.slot, 2);
      assert.equal(sel.intents[0].type, 'shop-select');
      const re = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(966, 193));
      assert.equal(re.intents[0].type, 'shop-popup');
      const popup = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().popup);
      assert.equal(popup, 'buy-confirm', 'the Buy leg shows the confirm popup (@0x174c2d)');
      const yes = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.answer(true));
      assert.deepEqual(yes.intents[0], { type: 'shop-buy', task: 26, slot: 2 }, 'type -3 -> task 26 THEATER parity (ROP6_SHOP_BUY_TASKS @T 0x1c5d4c)');
      assert.equal(yes.intents[0].reason, undefined, 'a shop-buy intent carries no refusal reason');
      // (3) row 0 re-tap rides LinkBtn type 0 -> CashShopMenu::Create @0x180968.
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(570, 193));
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(570, 193));
      const ca = await rop6ShopPainted(page, 'cashshop');
      ctx.record({ helper: 'shopToCashshop', paint: ca.rop6ShopPaint });
      assert.match(String(ca.rop6ShopPaint), /^cashshop:\d+:\d+$/, 'the cashshop painted its plan');
      assert.ok(ca.canvas.lit > 500, `ink on the cashshop screen (${ca.canvas.lit})`);
      await dismissFirstCashHelp(page, 'mouse', { required: true });
      // (4) slot-0 buy twin by REAL canvas tap -> T27+T28 free mint.
      const box2 = await page.locator('#game').boundingBox();
      const sLive = await rop6Oracle(page);
      await rop6TapDesign(page, box2, { w: sLive.canvas.w, h: sLive.canvas.h }, 230, 363);
      const bought = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return /^cashshop:0:3000:3000:0$/.test(String(s.rop6ShopBought ?? ''))
          ? { ok: true, value: s }
          : { ok: false, detail: `bought=${s.rop6ShopBought ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the slot-0 buy minted 3000 (T27 txn 0 -> T28 grant @0x225394)' });
      ctx.record({ helper: 'cashshopBuy', bought: bought.rop6ShopBought, refused: bought.rop6MainmenuRefused });
      assert.equal(bought.rop6MainmenuRefused, 'cashshop-account-register-server', 'the success tail refuses @0x17e8f4 (bridge: account/* -> 4101)');
      const cash = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().cash);
      assert.equal(cash, '3000', 'the point balance follows the server cash (server+0x40)');
      // (5) back to the hub, postbox twin (0,696,212,72) [p6-VPF] F1
      // ANCHORED by REAL canvas tap.
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.back());
      const box3 = await page.locator('#game').boundingBox();
      const sLive3 = await rop6Oracle(page);
      await rop6TapDesign(page, box3, { w: sLive3.canvas.w, h: sLive3.canvas.h }, 106, 732);
      const pb = await rop6ShopPainted(page, 'postbox');
      ctx.record({ helper: 'postbox', paint: pb.rop6ShopPaint });
      assert.match(String(pb.rop6ShopPaint), /^postbox:\d+:\d+$/, 'the postbox painted its plan');
      assert.ok(pb.canvas.lit > 500, `ink on the postbox screen (${pb.canvas.lit})`);
      // (6) [P6-UI-26] empty inbox hides m_pnlTouch_ReceiveAllBtn (PostboxMenu::OnConstruct @0x16bd42);
      // tapping (976, 171) emits no intent, cash keeps 3000; close -> hub.
      const all = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(976, 171));
      assert.deepEqual(all.intents, [], '[P6-UI-26] empty postbox hides receive-all twin');
      assert.equal(all.hit, null, '[P6-UI-26] empty postbox receive-all coordinates do not hit');
      const cashAfterPostbox = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.state().cash);
      assert.equal(cashAfterPostbox, '3000', 'cash echo keeps the minted 3000');
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Shop.tap(170, 170));
      const back = await poll(page, async () => {
        const s = await rop6Oracle(page);
        return s.rop6MainmenuScreen === '' || s.rop6MainmenuScreen == null
          ? { ok: true, value: s }
          : { ok: false, detail: `screen=${s.rop6MainmenuScreen}` };
      }, { timeoutMs: 20000, describe: 'postbox close returned to the hub (owner callback [0x250] @0x16c8ae)' });
      assert.ok(back.canvas.lit > 500, `ink back on the hub (${back.canvas.lit})`);
      return { shop: sh.rop6ShopPaint, bought: bought.rop6ShopBought, postbox: pb.rop6ShopPaint };
    },
  },
];
