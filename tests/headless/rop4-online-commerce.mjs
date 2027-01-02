/** Pack 4 approved offline commerce, through real app pointer input and reloads.
 * Run: QA_HEADLESS_CASES=tests/headless/rop4-online-commerce.mjs node scripts/qa-headless.mjs --game 4 --out scratch/p4-online/commerce-headless
 * The costume case seeds only a returning player's Common profile, using the
 * native record writer; all purchases, grants, navigation and saves are live.
 */
import assert from 'node:assert/strict';
import { poll } from './helpers.mjs';
import { emptyCommonLanes4, encodeCommon4, set2Bit4 } from '../../src/packs/rop4/domain/common-record.js';
import { saveRoP4Profile, saveRoP4Cash } from '../../src/packs/rop4/application/save.js';

const view = { viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1 };
const live = (page) => page.evaluate(() => {
  const shell = document.getElementById('rop4-shell');
  const front = shell?._rop4Front;
  const frame = front?.fe?.frame;
  return {
    name: frame?.constructor.name ?? null, id: frame?.id ?? null,
    phase: document.getElementById('game')?.dataset.rop4Phase ?? null,
    error: document.getElementById('game')?.dataset.rop4FrontError ?? null,
    external: document.getElementById('game')?.dataset.rop4FrontExternal ?? null,
    state: frame?.state ?? null, popup: frame?.popupState ?? null,
    popupFlag: frame ? Number(frame.popupFlag ?? frame.popupOn ?? 0) : null,
    flags: frame?.slotFlags ?? null, row: frame?.menu?.cur ?? null,
    latest: frame?.latestResult ?? null, episodeResult: frame?.episodeResult ?? null,
    quickSave: document.getElementById('game')?.dataset.rop4QuickSave ?? null,
    slot: front?.fe?.host?.cVar.slot ?? null,
    buys: front?.fe?.host ? [0, 1, 2].map((type) => [0, 1].map((bit) => front.fe.host.game.getBuyItem(type, bit))) : null,
    boot: !!shell?._rop4Boot,
    wait: shell?._rop4Boot?.session.wait ?? null,
  };
});

async function until(ctx, test, what, timeoutMs = 20000) {
  return poll(ctx.page, async () => {
    const state = await live(ctx.page);
    assert.equal(state.error, null, `${what}: no frontend error`);
    assert.ok(state.external === null || (['2', '13'].includes(state.external) && state.boot), `${what}: only native room/QuickSave owners may be external: ${JSON.stringify(state)}`);
    return test(state) ? { ok: true, value: state } : { ok: false, detail: JSON.stringify(state) };
  }, { timeoutMs, intervalMs: 80, describe: what });
}

async function frame(ctx, name, what = name) {
  await until(ctx, (s) => s.name === name, what);
  await ctx.page.waitForTimeout(650); // native paper animation before input
}

async function tap(ctx, id, what) {
  const locator = ctx.page.locator(`#rop4-shell button[data-rop4-mirror="${id}"]`);
  await locator.waitFor({ state: 'visible', timeout: 20000 });
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${what}: native tap rectangle`);
  const x = box.x + box.width / 2; const y = box.y + box.height / 2;
  assert.equal(await ctx.page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest('button[data-rop4-mirror]')?.dataset.rop4Mirror ?? null, [x, y]), id, `${what}: hit test`);
  await ctx.page.mouse.click(x, y);
  ctx.record({ tap: what, nativeComponent: id });
  await ctx.page.waitForTimeout(250);
}

async function control(ctx, text, what = text) {
  const selector = `#rop4-shell button[data-rop4-control="${text}"]`;
  await ctx.page.waitForSelector(selector, { timeout: 60000 });
  for (let tries = 0; tries < 120; tries += 1) {
    const el = ctx.page.locator(selector);
    if (await el.count() === 0) return;
    const box = await el.boundingBox();
    if (box) await ctx.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await ctx.page.waitForTimeout(300);
    if (await el.count() === 0) { ctx.record({ tap: what }); return; }
  }
  throw new Error(`${what}: title control never advanced`);
}

async function pixels(ctx, what) {
  const p = await ctx.page.evaluate(() => {
    const c = document.getElementById('game');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 45) lit += 1;
    return { width: c.width, height: c.height, lit };
  });
  assert.deepEqual([p.width, p.height], [400, 240], `${what}: native surface`);
  assert.ok(p.lit > 8000, `${what}: numerically painted (${p.lit})`);
  ctx.record({ painted: what, ...p });
}

async function start(ctx, seed = null) {
  if (seed) await ctx.context.addInitScript((kv) => {
    if (localStorage.getItem('__commerceSeeded')) return;
    for (const [key, val] of Object.entries(kv)) localStorage.setItem(key, val);
    localStorage.setItem('__commerceSeeded', '1');
  }, seed);
  await ctx.page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  await until(ctx, (s) => s.phase === 'splash', 'original title splash', 60000);
  await control(ctx, '터치하여 시작');
  await frame(ctx, 'MenuFrame');
}

async function reload(ctx) {
  await ctx.page.reload({ waitUntil: 'domcontentloaded' });
  await until(ctx, (s) => s.phase === 'splash', 'reload title splash', 60000);
  await control(ctx, '터치하여 시작');
  await frame(ctx, 'MenuFrame');
}

async function buyRow(ctx, row, what) {
  // SelectSlot requires the second release on the same row, as in the APK.
  if (!(await live(ctx.page)).popupFlag) await tap(ctx, `${9 + row}.0`, `${what}: select row`);
  if (!(await live(ctx.page)).popupFlag) await tap(ctx, `${9 + row}.0`, `${what}: confirm row`);
  await until(ctx, (s) => s.popupFlag === 1 && s.popup === 0, `${what}: native price popup`);
  await pixels(ctx, `${what}: price confirmation`);
  await tap(ctx, '-1.0', `${what}: native Yes`);
  await until(ctx, (s) => s.popup === 2, `${what}: deferred purchase completion`);
  await pixels(ctx, `${what}: completion`);
  const complete = await live(ctx.page);
  await tap(ctx, '-1.0', `${what}: native OK`);
  await until(ctx, (s) => s.popupFlag === 0, `${what}: completion acknowledged`);
  return complete;
}

function commonSeed() {
  const values = new Map();
  const storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };
  const lanes = emptyCommonLanes4();
  set2Bit4(lanes.endings, 0, 2);
  set2Bit4(lanes.charMirror, 0, 2);
  const common = encodeCommon4(lanes);
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], endings: common.slice(1, 12), common });
  return Object.fromEntries(values);
}

function episodeSeed() {
  const values = new Map();
  const storage = { getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: (k) => values.delete(k) };
  saveRoP4Cash(storage, [0, 0, 0]);
  return Object.fromEntries(values);
}

async function logicalTap(ctx, x, y, what) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${what}: game surface`);
  await ctx.page.mouse.click(box.x + (x + 0.5) * box.width / 400, box.y + (y + 0.5) * box.height / 240);
  ctx.record({ tap: what, logical: [x, y] });
}

async function hudTap(ctx, component, what, row = 0) {
  const p = await ctx.page.evaluate(([comp, cell]) => {
    const r = document.getElementById('rop4-shell')._rop4Front.hud.frame.ui.collisionRect(comp, cell);
    return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
  }, [component, row]);
  await logicalTap(ctx, p.x, p.y, what);
  await ctx.page.waitForTimeout(350);
}

const caseBase = { layer: 'browser-live', tags: ['rop4', 'game4', 'online', 'commerce'], contextOptions: view, timeoutMs: 180000 };

export const cases = [
  {
    ...caseBase, id: 'rop4-online-slot2-reload',
    title: 'Fresh title shop slot 2 purchase survives reload and is usable by NewLoad and SelSaveSlot',
    run: async (ctx) => {
      await start(ctx);
      assert.equal((await live(ctx.page)).buys[0][0], 0, 'fresh profile has locked slot 2');
      await control(ctx, '상점');
      await frame(ctx, 'BuyCollection');
      assert.equal((await live(ctx.page)).id, 20);
      await buyRow(ctx, 0, 'save slot 2');
      assert.equal((await live(ctx.page)).buys[0][0], 1);
      await tap(ctx, '22.0', 'shop native close');
      await frame(ctx, 'MenuFrame');
      await reload(ctx);
      assert.equal((await live(ctx.page)).buys[0][0], 1, 'title-side Cash restore');
      await control(ctx, '시작');
      await control(ctx, '새 게임');
      await frame(ctx, 'NewLoad');
      assert.equal((await live(ctx.page)).buys[0][0], 1, 'NewLoad sees persisted slot entitlement');
      await control(ctx, '슬롯 2');
      await until(ctx, (s) => s.boot && s.phase === 'game', 'NewLoad slot 2 boots game rather than shop', 60000);
      for (let i = 0; i < 140; i += 1) {
        if ((await live(ctx.page)).wait === null) break;
        await logicalTap(ctx, 382, 226, 'opening native Skip');
        await ctx.page.waitForTimeout(200);
      }
      await until(ctx, (s) => s.boot && s.wait === null, 'opening completes', 30000);
      await poll(ctx.page, async () => ({ ok: await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.hud.frame.state === 3), detail: 'HUD not ready' }), { timeoutMs: 20000, describe: 'native game HUD' });
      await hudTap(ctx, 12, 'HUD system menu');
      await ctx.page.waitForTimeout(650);
      await hudTap(ctx, 13, 'system menu Save selection', 0);
      await hudTap(ctx, 13, 'system menu Save second release', 0);
      await frame(ctx, 'SelSaveSlotFrame');
      assert.equal(await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.isSaveAbleSlot(1)), 1, 'SelSaveSlot uses real persisted Cash getter');
      await tap(ctx, '5.0', 'save into slot 2');
      await until(ctx, (s) => s.id !== 28 && s.id !== 20, 'usable slot 2 follows native save branch');
      await poll(ctx.page, async () => ({ ok: await ctx.page.evaluate(() => localStorage.getItem('roomofprey4.save.slot1') !== null), detail: 'slot 2 native save envelope missing' }), { timeoutMs: 20000, describe: 'slot 2 persisted' });
      // QuickQuit(3,2) @0xc5a6c pops to its previous frame, independent of
      // nominal idx2 (BaseFrame::ReturnFrame @0x4a15c/0x4a1a4). Mode1 was
      // called by picker28; its native close11 @0xc8628 then returns HUD2.
      await until(ctx, (s) => s.id === 28 && s.phase === 'saveslot' && s.quickSave === null, 'QuickSave mode1 restores its native slot picker');
      assert.equal(await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.slots[1].present), 1, 'returned picker reloads saved slot 2');
      await tap(ctx, '11.0', 'save picker native close');
      await until(ctx, (s) => s.id === 2 && s.phase === 'game', 'save picker closes to native room');
      await pixels(ctx, 'slot 2 save return');
      return { coverage: { features: ['rop4-online-slot2-reload', 'rop4-online-newload-slot2', 'rop4-online-selsaveslot-slot2'] } };
    },
  },
  {
    ...caseBase, id: 'rop4-online-costume-reload',
    title: 'Collection costume set purchase succeeds and survives reload',
    run: async (ctx) => {
      ctx.record({ setup: 'Common profile has ending 0 and character 0; no Cash or costume grant is seeded' });
      await start(ctx, commonSeed());
      await control(ctx, '컬렉션');
      await frame(ctx, 'CharMenu');
      await tap(ctx, '8.0', 'collection costume');
      await frame(ctx, 'CostumePageList');
      await tap(ctx, '7.0', 'unowned costume set 1');
      await frame(ctx, 'CostumePageBuy');
      const selection = await ctx.page.evaluate(() => { const f = document.getElementById('rop4-shell')._rop4Front.fe.frame; return { chr: f.chr, set: f.set, before: [1, 2, 3, 4].map((p) => f.host.game.getHaveCostume(f.chr, f.set, p)) }; });
      assert.deepEqual(selection.before, [0, 0, 0, 0]);
      await tap(ctx, '12.0', 'costume Buy');
      await tap(ctx, '-1.0', 'costume native Yes');
      await until(ctx, (s) => s.state === 2, 'costume native purchase state 2');
      assert.deepEqual(await ctx.page.evaluate(([chr, set]) => { const h = document.getElementById('rop4-shell')._rop4Front.fe.host; return [1, 2, 3, 4].map((p) => h.game.getHaveCostume(chr, set, p)); }, [selection.chr, selection.set]), [1, 1, 1, 1]);
      await pixels(ctx, 'costume success');
      await tap(ctx, '-1.0', 'costume native OK');
      await frame(ctx, 'CostumePageList');
      await reload(ctx);
      await control(ctx, '컬렉션');
      await frame(ctx, 'CharMenu');
      await tap(ctx, '8.0', 'reload collection costume');
      await frame(ctx, 'CostumePageList');
      assert.deepEqual(await ctx.page.evaluate(([chr, set]) => { const h = document.getElementById('rop4-shell')._rop4Front.fe.host; return [1, 2, 3, 4].map((p) => h.game.getHaveCostume(chr, set, p)); }, [selection.chr, selection.set]), [1, 1, 1, 1], 'all costume bits restored after full reload');
      await tap(ctx, '7.0', 'owned costume set 1 equips');
      assert.equal((await live(ctx.page)).name, 'CostumePageList', 'owned set does not reopen billing');
      await pixels(ctx, 'restored owned costume');
      return { coverage: { features: ['rop4-online-costume-reload'] } };
    },
  },
  {
    ...caseBase, id: 'rop4-online-bonus-reload',
    title: 'Bonus catalogue purchase grants only its native item and survives reload',
    run: async (ctx) => {
      await start(ctx);
      await control(ctx, '상점');
      await frame(ctx, 'BuyCollection');
      await tap(ctx, '5.0', 'bonus catalogue tab');
      await frame(ctx, 'BuyCollection');
      assert.equal((await live(ctx.page)).id, 21);
      await buyRow(ctx, 0, 'bonus item 0');
      assert.deepEqual((await live(ctx.page)).buys[1], [1, 0], 'only selected native bonus bit');
      await reload(ctx);
      assert.deepEqual((await live(ctx.page)).buys[1], [1, 0], 'bonus bits survive reload');
      await control(ctx, '상점');
      await frame(ctx, 'BuyCollection');
      await tap(ctx, '5.0', 'restored bonus catalogue');
      await frame(ctx, 'BuyCollection');
      assert.deepEqual((await live(ctx.page)).flags, [2, 0, 1], 'native owned/available/bundle marks');
      await pixels(ctx, 'bonus restored');
      return { coverage: { features: ['rop4-online-bonus-reload'] } };
    },
  },
  {
    ...caseBase, id: 'rop4-online-episodes-latest',
    title: 'EP.2 and EP.3 title buttons buy catalogue selections and answer already latest without version writes',
    run: async (ctx) => {
      ctx.record({ setup: 'Existing native Cash record [0,0,0] exposes both episode purchases; fresh installation defaults EP.2 owned' });
      await start(ctx, episodeSeed());
      const versions = () => ctx.page.evaluate(() => [1, 2].map((ep) => localStorage.getItem(`roomofprey4.save.episode-version.${ep}`)));
      const before = await versions();
      for (const [label, row, episode] of [['EP.2', 0, 1], ['EP.3', 1, 2]]) {
        await control(ctx, label);
        await frame(ctx, 'BuyCollection');
        const s = await live(ctx.page);
        assert.equal(s.id, 22);
        assert.equal(s.row, row, `${label}: native title preselection`);
        const complete = await buyRow(ctx, row, label);
        if (row === 0) {
          assert.equal(complete.latest.status, 50);
          assert.equal(complete.latest.episode, episode);
          assert.equal(complete.episodeResult.status, 0, 'bundled-content native catalogue success adapter');
        } else {
          assert.equal(complete.latest, null, 'native item43 completes without patch request');
        }
        assert.equal(complete.buys[2][row], 1, `${label}: Cash bit granted`);
        await tap(ctx, '22.0', `${label}: close catalogue`);
        await frame(ctx, 'MenuFrame');
      }
      assert.deepEqual(await versions(), before, 'latest never writes native 36-byte version record');
      await reload(ctx);
      assert.deepEqual((await live(ctx.page)).buys[2], [1, 1], 'episode ownership survives reload');
      return { coverage: { features: ['rop4-online-episodes-latest'] } };
    },
  },
  {
    ...caseBase, id: 'rop4-online-episode-bundle-latest',
    title: 'EP.3 selects an unowned episode bundle, buys both bits and checks both episodes as latest',
    run: async (ctx) => {
      ctx.record({ setup: 'Existing valid native Cash [0,0,0], so EP.3 selects the native both-episodes row' });
      await start(ctx, episodeSeed());
      await control(ctx, 'EP.3');
      await frame(ctx, 'BuyCollection');
      assert.equal((await live(ctx.page)).row, 2, 'EP.3 without EP.2 selects bundle');
      const done = await buyRow(ctx, 2, 'both-episodes bundle');
      assert.deepEqual(done.buys[2], [1, 1]);
      assert.deepEqual(done.latest, { status: 50, message: null, episode: 2, alreadyLatest: true }, 'second latest reply completes sequential checks');
      assert.equal(done.episodeResult.episode, 2);
      assert.equal(done.episodeResult.status, 0);
      assert.deepEqual(await ctx.page.evaluate(() => [1, 2].map((ep) => localStorage.getItem(`roomofprey4.save.episode-version.${ep}`))), [null, null]);
      await reload(ctx);
      assert.deepEqual((await live(ctx.page)).buys[2], [1, 1]);
      return { coverage: { features: ['rop4-online-episode-bundle-latest'] } };
    },
  },
];
