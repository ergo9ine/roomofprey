/** Pack-4 local online integration, real Chromium app and native canvas input.
 * Story setup executes the original staged function chunk at the purchase site;
 * no popup, result, purchased bit, or success event is supplied by the test.
 * Coupon input uses the original twelve-cell multi-tap keypad. Evidence is
 * numerical canvas samples, native modal/event values and persisted bytes.
 */
import assert from 'node:assert/strict';
import { drainEntryToIdle, tapFrontControl } from './rop4-front.mjs';
import { poll } from './helpers.mjs';

const DESKTOP = { viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1 };
const SITES = [
  { scene: 48, chunk: 10, part: 2, success: 5, cancel: 6, target: 177, hex: '7603020016020506' },
  { scene: 89, chunk: 0, part: 2, success: 1, cancel: 2, target: 177, hex: '5a01000000004f000116020102' },
];

const snapshot = page => page.evaluate(() => {
  const shell = document.getElementById('rop4-shell');
  const front = shell?._rop4Front;
  const session = shell?._rop4Boot?.session ?? window.__p4StoryBoot?.session;
  const f = front?.fe?.frame;
  const modal = front?.episodeBuy;
  const canvas = document.getElementById('game');
  return {
    phase: canvas?.dataset.rop4Phase, frame: front?.frameName,
    scene: (shell?._rop4Boot ?? window.__p4StoryBoot)?.currentSceneId, map: session?.mapId, wait: session?.wait,
    error: session?.error ?? canvas?.dataset.rop4FrontError ?? canvas?.dataset.rop4TapError ?? null,
    part: session?.epBuy4?.part, modal: modal?.state, modalMsg: modal?.popup?.msg?.id ?? modal?.popup?.msg,
    modalActive: modal?.active ?? false, busy: session?.game.cam22Busy4,
    cash: session?.cashBytes4(), lastGoto: session?.effects.filter(x => x.via === 'RunEpBuyEvent').at(-1),
    soundStop: session?.effects.some(x => x.mapId === session.mapId && x.opcode === 39),
    mode: f?.inputMode, popup: f?.popupState, message: f?.pop?.msg?.id ?? f?.pop?.msg,
    code: f?.code, index: f?.index, flash: f?.keyFlash,
    requests: window.__p4OnlineRequests ?? [],
    external: window.__p4OnlineFrames?.filter(x => x === 'ExternalFrame') ?? [],
    returned: window.__p4StoryReturned ?? null,
  };
});

async function waitState(ctx, predicate, description, timeoutMs = 20000) {
  return poll(ctx.page, async () => {
    const state = await snapshot(ctx.page);
    assert.equal(state.error, null, `${description}: app error ${JSON.stringify(state.error)}`);
    return predicate(state) ? { ok: true, value: state } : { ok: false, detail: JSON.stringify(state) };
  }, { timeoutMs, intervalMs: 50, describe: description });
}

async function tapLogical(ctx, x, y) {
  const r = await ctx.page.locator('#game').boundingBox();
  assert.ok(r?.width && r?.height, 'canvas has a nonzero box');
  await ctx.page.mouse.click(r.x + x * r.width / 400, r.y + y * r.height / 240);
}

async function tapLabel(ctx, label) {
  const selector = `#rop4-shell button[data-rop4-control="${label}"]`;
  await tapFrontControl(ctx.page, label, async () => {
    const r = await ctx.page.locator(selector).boundingBox();
    assert.ok(r?.width && r?.height, `${label} has a native mirror`);
    await ctx.page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
  });
}

async function tapComponent(ctx, component, frameName) {
  const center = await ctx.page.evaluate(([id, name]) => {
    const fe = document.getElementById('rop4-shell')._rop4Front.fe;
    if (fe.frameName !== name) throw new Error(`expected ${name}, got ${fe.frameName}`);
    const r = fe.frame.ui.collisionRect(id, 0);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  }, [component, frameName]);
  await tapLogical(ctx, center.x, center.y);
}

async function observeNative(ctx) {
  await ctx.page.evaluate(() => {
    const front = document.getElementById('rop4-shell')._rop4Front;
    const host = front.fe.host;
    const request = host.request;
    window.__p4OnlineRequests = [];
    host.request = function (...args) {
      window.__p4OnlineRequests.push(args);
      return request.apply(this, args);
    };
    window.__p4OnlineFrames = [];
    const canvas = document.getElementById('game');
    new MutationObserver(() => window.__p4OnlineFrames.push(canvas.dataset.rop4FrontFrame))
      .observe(canvas, { attributes: true, attributeFilter: ['data-rop4-front-frame'] });
  });
}

async function canvasNumbers(ctx, name) {
  const numbers = await ctx.page.evaluate(() => {
    const c = document.getElementById('game');
    const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0; let hash = 2166136261;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 45) lit += 1;
      hash = Math.imul(hash ^ pixels[i], 16777619) >>> 0;
      hash = Math.imul(hash ^ pixels[i + 1], 16777619) >>> 0;
      hash = Math.imul(hash ^ pixels[i + 2], 16777619) >>> 0;
    }
    return { width: c.width, height: c.height, lit, hash };
  });
  assert.deepEqual([numbers.width, numbers.height], [400, 240], `${name}: native field`);
  assert.ok(numbers.lit > 1000, `${name}: native page is visibly painted`);
  ctx.record({ canvas: name, ...numbers });
  return numbers;
}

const storage = page => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));

async function title(ctx) {
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await ctx.page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  await waitState(ctx, s => s.frame === 'TitleFrame', 'native title', 60000);
  await tapLabel(ctx, '터치하여 시작');
  await waitState(ctx, s => s.frame === 'MenuFrame', 'native title menu');
}

async function newGame(ctx) {
  await title(ctx);
  for (const label of ['시작', '새 게임', '슬롯 1']) await tapLabel(ctx, label);
  await waitState(ctx, s => s.phase === 'game' && Number.isInteger(s.map), 'new slot game starts', 60000);
  await drainEntryToIdle(ctx.page);
  await observeNative(ctx);
}

async function stageOriginalPurchase(ctx, site) {
  const setup = await ctx.page.evaluate(site => {
    const shell = document.getElementById('rop4-shell');
    const boot = shell._rop4Boot;
    window.__p4StoryBoot = boot;
    // Native scripted entry is replaced only as test setup, with the original
    // purchase-site function; the modal/result/return paths remain live app code.
    boot.runToIdle({});
    boot.session.stopScript4('headless: original purchase-site setup');
    boot.enterScene(site.scene);
    boot.session.stopScript4('headless: original purchase-site setup');
    const map = boot.session.mapsById.get(site.scene);
    const chunk = map.functions.chunks.find(x => x.id === site.chunk);
    if (chunk.hex !== site.hex) throw new Error('staged original purchase bytes changed');
    boot.session.funcQueue.push({ id: site.chunk, pc: 0, instructions: boot.session.decodeFunction(map, site.chunk) });
    const drain = boot.runToIdle({ holdDialogue: true, holdSelect: true });
    boot.syncSceneFromVm();
    shell._rop4Host.syncSurfaces(drain);
    return { hex: chunk.hex, wait: boot.session.wait, pending: { ...boot.session.epBuy4 } };
  }, site);
  assert.equal(setup.wait, 'episodebuy');
  assert.equal(setup.pending.part, site.part);
  assert.deepEqual([setup.pending.event, setup.pending.cancelEvent], [site.success, site.cancel]);
  ctx.record({ setup: 'original staged scenario function in live browser VM', scene: site.scene, chunk: site.chunk, ...setup });
  await waitState(ctx, s => s.modalActive && s.modal === 1 && s.phase === 'episodebuy', 'original episode question');
  await canvasNumbers(ctx, 'story-episode-question');
}

function storyCase(site, buy) {
  return {
    id: `rop4-online-story-${site.scene}-part${site.part}-${buy ? 'buy' : 'decline'}`,
    title: `Pack 4 scene ${site.scene} part ${site.part}: ${buy ? 'local purchase, latest check and native success event' : 'native decline event without grant'}`,
    layer: 'browser-live', tags: ['rop4', 'game4', 'online', 'story', 'episode', buy ? 'purchase' : 'cancel'],
    contextOptions: DESKTOP, timeoutMs: 120000,
    run: async ctx => {
      await newGame(ctx);
      const before = await storage(ctx.page);
      await stageOriginalPurchase(ctx, site);
      const cashBefore = (await snapshot(ctx.page)).cash;
      const first = await snapshot(ctx.page);
      assert.equal(first.modalMsg, 0x111 + site.part - 1, 'native question string');
      if (buy) {
        await tapLabel(ctx, '예');
        const confirm = await waitState(ctx, s => s.modal === 8, 'native charge confirmation');
        assert.equal(confirm.modalMsg, 0x10c);
        assert.deepEqual(confirm.cash, cashBefore, 'price confirmation grants nothing');
        await tapLabel(ctx, '예');
        const complete = await waitState(ctx, s => s.modal === 3, 'local reply enters native completion popup');
        assert.equal(complete.modalMsg, 0x116);
        assert.equal(complete.wait, 'episodebuy', 'success waits for player acknowledgement');
        assert.equal(complete.cash[2], cashBefore[2] | 1 << (site.part - 1));
        assert.deepEqual(complete.requests.filter(r => ['Network_setCashItem', 'Network_Connect', 'MTX_Result_CB', 'Network_RequestEPDownload', 'Patch_Result'].includes(r[0])), [
          ['Network_setCashItem', 41 + site.part], ['Network_Connect', 2], ['MTX_Result_CB', 0, 0],
          ['Network_RequestEPDownload', site.part], ['Network_Connect', 5], ['Patch_Result', 50, null],
        ]);
        await canvasNumbers(ctx, 'story-native-completion');
        await tapLabel(ctx, '확인');
      } else await tapLabel(ctx, '아니오');
      const after = await waitState(ctx, s => !s.modalActive && s.wait !== 'episodebuy' && s.lastGoto?.eventId === (buy ? site.success : site.cancel)
        && (buy || s.frame === 'MenuFrame'), 'native story return branch');
      assert.equal(after.busy, 0);
      assert.equal(after.lastGoto.success, buy);
      assert.equal(after.lastGoto.mapId, site.scene);
      assert.equal(after.lastGoto.part, site.part);
      assert.deepEqual(after.external, [], 'episode modal does not route through ExternalFrame');
      if (buy) {
        const stored = await storage(ctx.page);
        assert.ok(stored['roomofprey4.save.cash'], 'native purchase persisted Cash');
        assert.equal(JSON.parse(stored['roomofprey4.save.cash']).record[2], after.cash[2]);
        for (const ep of [1, 2]) assert.equal(stored[`roomofprey4.save.episode-version.${ep}`], before[`roomofprey4.save.episode-version.${ep}`], 'already-latest does not write a version');
        // The live app's native frame clock advances camera/clock waits and
        // executes the original op80 transition; the test only observes it.
        const continued = await poll(ctx.page, async () => {
          const s = await snapshot(ctx.page);
          assert.equal(s.error, null);
          if (s.map === site.target && s.phase === 'game') return { ok: true, value: s };
          // Scene89's original success script includes the new-route dialogue
          // ahead of op80. A real box tap answers that player-owned line.
          if (s.wait === 'dialogue') await tapLogical(ctx, 200, 120);
          return { ok: false, detail: JSON.stringify(s) };
        }, { timeoutMs: 45000, intervalMs: 150, describe: 'native success script reaches story destination' });
        assert.equal(continued.error, null);
        assert.equal(continued.map, site.target, 'native success script continues the story to its actual op80 destination');
        ctx.record({ branch: 'native success', ...after, continued });
      } else {
        assert.deepEqual(after.cash, cashBefore);
        assert.deepEqual(await storage(ctx.page), before, 'decline leaves all storage unchanged');
        assert.equal(after.requests.some(r => r[0] === 'Network_Connect'), false, 'decline sends no purchase/version request');
        assert.equal(after.soundStop, true, 'native cancel function executes op39 StopSound');
        ctx.record({ branch: 'native cancel', ...after });
      }
      return { scene: site.scene, part: site.part, branch: buy ? 'purchase' : 'decline', nativeEvent: after.lastGoto.eventId,
        frame: after.frame, cash: after.cash, requestKinds: after.requests.filter(r => r[0] === 'Network_Connect').map(r => r[1]) };
    },
  };
}

async function keypadKey(ctx, key) {
  await waitState(ctx, s => s.mode === 1 && s.flash === -1, 'native keypad draw lock released');
  const before = await snapshot(ctx.page);
  const index = key === 0 ? 11 : key === 11 ? 10 : key;
  const col = (index - 1) % 3; const row = Math.floor((index - 1) / 3);
  await tapLogical(ctx, [156, 207, 254][col], [111, 141, 171, 202][row]);
  await waitState(ctx, s => s.code !== before.code || s.index !== before.index || s.mode !== before.mode, 'native keypad consumes one key');
  await waitState(ctx, s => s.flash === -1 || s.mode === 2, 'native keypad pressed art completes');
}

const couponCase = {
  id: 'rop4-online-coupon-native-invalid',
  title: 'Pack 4 every entered coupon follows deferred native invalid-code -37 with no reward or storage writes',
  layer: 'browser-live', tags: ['rop4', 'game4', 'online', 'coupon', 'redeem'],
  contextOptions: DESKTOP, timeoutMs: 120000,
  run: async ctx => {
    await title(ctx);
    await observeNative(ctx);
    await tapLabel(ctx, '상점');
    await waitState(ctx, s => s.frame === 'BuyCollection', 'shop opens');
    await ctx.page.waitForTimeout(700);
    await tapComponent(ctx, 27, 'BuyCollection');
    await waitState(ctx, s => s.frame === 'Redeem' && s.mode === 0, 'coupon catalogue opens');
    const before = await storage(ctx.page);
    const catalogue = await canvasNumbers(ctx, 'coupon-catalogue');
    for (const code of ['AAAAAAAAAAAA', '123456789012']) {
      await tapComponent(ctx, 8, 'Redeem');
      await waitState(ctx, s => s.mode === 1, 'original twelve-cell keypad opens');
      for (const char of code) {
        const digit = char === 'A' ? 2 : Number(char);
        const cycles = char === 'A' || digit <= 1 ? 1 : digit === 7 || digit === 9 ? 5 : 4;
        for (let j = 0; j < cycles; j += 1) await keypadKey(ctx, digit);
        await keypadKey(ctx, 12);
        ctx.record({ entered: char, keypad: await snapshot(ctx.page) });
      }
      const confirm = await waitState(ctx, s => s.mode === 2 && s.popup === 0, 'native coupon network charge confirmation');
      assert.equal(confirm.code, code);
      assert.equal(confirm.message, 385);
      await tapLabel(ctx, '예');
      const invalid = await waitState(ctx, s => s.mode === 2 && s.popup === 3, 'deferred -37 native invalid-code popup');
      assert.equal(invalid.message, 386);
      assert.deepEqual(invalid.requests.filter(r => ['Network_setRedeemCode', 'Network_Connect', 'Network_Common_onReceiveData'].includes(r[0])).slice(-3), [
        ['Network_setRedeemCode', code], ['Network_Connect', 6], ['Network_Common_onReceiveData', 6, -37],
      ]);
      assert.equal(invalid.requests.some(r => ['Network_SuccessRedeem', 'FS_SaveDataType', 'FS_SaveCashData'].includes(r[0])), false);
      assert.deepEqual(await storage(ctx.page), before, 'any coupon input leaves all localStorage byte-for-byte unchanged');
      const result = await canvasNumbers(ctx, 'coupon-invalid');
      assert.notEqual(result.hash, catalogue.hash, 'invalid message changes the painted native page');
      await tapLabel(ctx, '확인');
      await waitState(ctx, s => s.mode === 0 && s.popup === -1, 'invalid-code acknowledgement restores catalogue');
      assert.deepEqual(await storage(ctx.page), before);
      ctx.record({ coupon: code, result: -37, message: 386, storageUnchanged: true });
    }
    await tapComponent(ctx, 9, 'Redeem');
    const closed = await waitState(ctx, s => s.frame === 'MenuFrame', 'coupon animated close returns to title caller');
    assert.deepEqual(closed.external, []);
    return { codes: ['AAAAAAAAAAAA', '123456789012'], reply: -37, nativePopup: 3, nativeText: 386, storageUnchanged: true, frame: closed.frame };
  },
};

export const cases = [...SITES.flatMap(site => [storyCase(site, true), storyCase(site, false)]), couponCase];
