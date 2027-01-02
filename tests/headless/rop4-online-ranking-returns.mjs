/** Pack-4 integration g/h/i. Real browser frames, input and the native standalone
 * Synchro engine; no score/result injection. Profile setup uses the existing
 * Common/slot/KGame writers (same precedent as the collection and page tests).
 * Numeric draw operations and storage are asserted; images are never read.
 */
import assert from 'node:assert/strict';
import { poll } from './helpers.mjs';
import { emptyCommonLanes4, encodeCommon4, set2Bit4 } from '../../src/packs/rop4/domain/common-record.js';
import { saveRoP4Profile, saveRoP4Slot, saveRoP4KGame } from '../../src/packs/rop4/application/save.js';
import { RoP4GameSession } from '../../src/packs/rop4/application/vm.js';
import { ROP4_CONTACT_LINKS, ROP4_MINI_RECORD_KEY } from '../../src/packs/rop4/presentation/ui/page-hooks.js';

const DESKTOP = { viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1 };
function profile({ keyword = false, slide = 0, total = null } = {}) {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  const lanes = emptyCommonLanes4();
  if (keyword) set2Bit4(lanes.keyword, 45, 2);
  set2Bit4(lanes.endings, 0, 2);
  set2Bit4(lanes.charMirror, 0, 2);
  lanes.compPercent = total?.completion ?? 0;
  const common = encodeCommon4(lanes);
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, slide], endings: common.slice(1, 12), common });
  if (total) {
    // A valid saved profile/slot transport fixture, not a simulated game score.
    // Community only reads its 9-byte KGame satellite and checks DG existence.
    const map = { id: 0, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: { count: 0, entries: [] } };
    const session = new RoP4GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0 });
    session.enterMap(0);
    saveRoP4Slot(storage, session, { slot: 0 });
    saveRoP4KGame(storage, { playTimeMs: total.playTimeMs, allClear192E: total.allClear }, { slot: 0 });
  }
  return Object.fromEntries(mem);
}

const state = page => page.evaluate(() => {
  const front = document.getElementById('rop4-shell')?._rop4Front;
  const f = front?.fe?.frame;
  const d = document.getElementById('game')?.dataset ?? {};
  return { name: f?.constructor.name, id: f?.id, state: f?.state, panel: f?.ui?.size > 1 ? f.UI_GetComponentAction(1) : null,
    popup: !!(f?.popupFlag ?? f?.popupOn), popupState: f?.popupState ?? f?.popupStateValue,
    connecting: f?.connecting ?? f?.connectFlag, pending: front?.fe?.host.network.pending?.kind ?? null, error: d.rop4FrontError ?? null,
    external: d.rop4FrontExternal ?? null, phase: d.rop4Phase, ranks: f?.ranks ?? null,
    mini: f?.session?.mg ? { phase: f.session.mg.m.s8(0x48), popup: f.session.mg.m.u8(0x350), lives: f.session.mg.m.u8(0xb8) } : null,
  };
});
async function waitState(ctx, predicate, what, timeoutMs = 25000) {
  return poll(ctx.page, async () => {
    const s = await state(ctx.page);
    assert.equal(s.error, null, `${what}: no browser frame error`);
    assert.equal(s.external, null, `${what}: no ExternalFrame request`);
    return predicate(s) ? { ok: true, value: s } : { ok: false, detail: JSON.stringify(s) };
  }, { timeoutMs, intervalMs: 80, describe: what });
}
async function waitFrame(ctx, name) {
  await waitState(ctx, s => s.name === name, name);
  await ctx.page.waitForTimeout(700);
}
async function tap(ctx, selector, what, wait = 350) {
  await ctx.page.waitForSelector(selector, { timeout: 25000 });
  const box = await ctx.page.locator(selector).boundingBox();
  assert.ok(box?.width > 0 && box?.height > 0, `${what}: native input zone exists`);
  await ctx.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  ctx.record({ tap: what });
  await ctx.page.waitForTimeout(wait);
}
const comp = (ctx, id, what, wait) => tap(ctx, `#rop4-shell button[data-rop4-mirror="${id}"]`, what, wait);
const label = (ctx, text, wait) => tap(ctx, `#rop4-shell button[data-rop4-control="${text}"]`, text, wait);
async function flow(ctx, text) {
  const selector = `#rop4-shell button[data-rop4-control="${text}"]`;
  await ctx.page.waitForSelector(selector, { timeout: 60000 });
  const until = Date.now() + 60000;
  while (await ctx.page.$(selector)) {
    assert.ok(Date.now() < until, `${text}: native animation eventually admits the tap`);
    await tap(ctx, selector, text);
  }
}
async function logical(ctx, x, y, what) {
  const box = await ctx.page.locator('#game').boundingBox();
  await ctx.page.mouse.click(box.x + ((x + 0.5) * box.width) / 400, box.y + ((y + 0.5) * box.height) / 240);
  ctx.record({ tap: what, logical: [x, y] });
  await ctx.page.waitForTimeout(250);
}
async function observeRuntime(ctx) {
  await ctx.page.evaluate(() => {
    const canvas = document.getElementById('game');
    const h = document.getElementById('rop4-shell')._rop4Front.fe.host;
    window.__rop4ExternalFlashes = [];
    window.__rop4FrameEvents = [];
    window.__rop4Requests = [];
    let lastFrame = null;
    const request = h.request.bind(h);
    h.request = (kind, ...args) => { window.__rop4Requests.push({ kind, args }); return request(kind, ...args); };
    const observe = () => {
      const name = canvas.dataset.rop4FrontFrame;
      if (name !== lastFrame) { window.__rop4FrameEvents.push(name); lastFrame = name; }
      if (canvas.dataset.rop4Phase === 'external' || name === 'ExternalFrame' || canvas.dataset.rop4FrontExternal)
        window.__rop4ExternalFlashes.push({ ...canvas.dataset });
    };
    new MutationObserver(observe).observe(canvas, { attributes: true });
    observe();
  });
}
async function enter(ctx, seed = null) {
  if (seed) await ctx.context.addInitScript(kv => {
    if (!localStorage.getItem('__rop4OnlineSeed')) {
      for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
      localStorage.setItem('__rop4OnlineSeed', '1');
    }
  }, seed);
  await ctx.context.addInitScript(() => {
    window.__rop4OpenedLinks = [];
    window.open = (...args) => { window.__rop4OpenedLinks.push(args); return null; };
  });
  await ctx.page.goto(`${String(ctx.baseUrl).replace(/\/+$/, '')}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  await waitState(ctx, s => s.name === 'TitleFrame', 'real Pack-4 title', 60000);
  await flow(ctx, '터치하여 시작');
  await waitFrame(ctx, 'MenuFrame');
  await observeRuntime(ctx);
  ctx.record({ setup: seed ? 'Common/profile and optional DG/KGame written by real save writers before app boot' : 'fresh browser storage' });
}
async function noExternal(ctx) {
  assert.deepEqual(await ctx.page.evaluate(() => window.__rop4ExternalFlashes), [], 'native page transitions never flash ExternalFrame');
  const observations = await ctx.page.evaluate(() => ({ frames: window.__rop4FrameEvents, requests: window.__rop4Requests }));
  assert.equal(observations.requests.some(r => r.kind === 'ExternalFrame'), false, 'native request log contains no ExternalFrame handoff');
  ctx.record({ nativeFrameEvents: observations.frames, frameRequests: observations.requests.filter(r => r.kind === 'ChangeFrame') });
}
async function board(ctx, index) {
  await comp(ctx, `5.${index}`, `select ${index ? 'mini' : 'total'} board`);
  await comp(ctx, `5.${index}`, `open ${index ? 'mini' : 'total'} confirmation`);
  if (index === 0) await label(ctx, '확인');
  await label(ctx, '예');
  await waitState(ctx, s => s.name === 'Community' && s.state === index + 1 && !s.popup && s.pending === null, 'deferred local board feed');
}
async function drawn(ctx) {
  return ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.ops.filter(o => o.op === 'text').map(o => ({
    id: o.id, value: (o.enc === 0 ? String.fromCharCode(...(o.hex.match(/.{4}/g) ?? []).map(h => parseInt(h.slice(2) + h.slice(0, 2), 16)))
      : String.fromCharCode(...(o.hex.match(/../g) ?? []).map(h => parseInt(h, 16)))).replace(/\0.*$/s, ''),
  })));
}
async function close(ctx, control, destination, slide, what) {
  if (slide) {
    // The mirror handles pointerup synchronously. Observe the same release as
    // it bubbles, before the next ticks can finish the slide under heavy load.
    const released = await ctx.page.evaluateHandle(() => {
      const sample = {};
      document.addEventListener('pointerup', () => {
        const frame = document.getElementById('rop4-shell')._rop4Front.fe.frame;
        sample.name = frame.constructor.name;
        sample.id = frame.id;
        sample.panel = frame.UI_GetComponentAction(1);
      }, { once: true });
      return sample;
    });
    try {
      await comp(ctx, control, what, 0);
      const s = await released.jsonValue();
      assert.equal(s.panel, 14, `${what}: native action14 holds the page until sprite end`);
      ctx.record({ animatedClose: s.name, frame: s.id, panelAction: s.panel });
    } finally {
      await released.dispose();
    }
  } else {
    await comp(ctx, control, what, 40);
  }
  await waitFrame(ctx, destination);
}
async function catalogue(ctx, id) {
  if (id === 22) await label(ctx, 'EP.2');
  else {
    await label(ctx, '상점'); await waitFrame(ctx, 'BuyCollection');
    if (id === 21) await comp(ctx, '5.0', 'native bonus tab');
    else if (id === 29) await comp(ctx, '27.0', 'native coupon tab');
  }
  await waitFrame(ctx, id === 29 ? 'Redeem' : 'BuyCollection');
  await waitState(ctx, s => s.id === id && s.panel !== 13, `native catalogue${id} ready`);
}
async function standalone(ctx) {
  await flow(ctx, '시작'); await waitFrame(ctx, 'GameStart');
  await comp(ctx, '3.2', 'native standalone row'); await waitFrame(ctx, 'MiniGamePage');
  await waitState(ctx, s => s.state === 0 && s.panel !== 13, 'standalone page ready');
}
function scenario(id, title, run, timeoutMs = 240000) {
  return { id, title, layer: 'browser-live', tags: ['rop4', 'game4', 'online', 'ranking', 'returns'], contextOptions: DESKTOP, timeoutMs, run };
}

export const cases = [
  scenario('rop4-online-empty-and-played-mini', 'Empty local boards; real standalone Synchro loss, submission and reload', async ctx => {
    await enter(ctx, profile({ keyword: true }));
    await label(ctx, '커뮤니티'); await waitFrame(ctx, 'Community');
    await board(ctx, 0);
    assert.deepEqual((await state(ctx.page)).ranks, { mini: [], total: [] }, 'no imaginary total players');
    await comp(ctx, '3.0', 'board back to community menu');
    await board(ctx, 1);
    assert.deepEqual((await state(ctx.page)).ranks, { mini: [], total: [] }, 'no default round1 mini player');
    await comp(ctx, '10.0', 'community close'); await waitFrame(ctx, 'MenuFrame');
    await flow(ctx, '시작'); await waitFrame(ctx, 'GameStart');
    assert.equal(await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.noKeyword), 0, 'keyword45 enables standalone minigame');
    await comp(ctx, '3.2', 'native standalone minigame row'); await waitFrame(ctx, 'MiniGamePage');
    await waitState(ctx, s => !!s.mini, 'real Synchro engine attached');
    await comp(ctx, '8.0', 'fresh minigame ranking submit'); await label(ctx, '예');
    await waitFrame(ctx, 'Community');
    assert.deepEqual((await state(ctx.page)).ranks.mini, [], 'fresh MiniGamePage cannot fabricate a score');
    await comp(ctx, '3.0', 'ranking returns to standalone caller'); await waitFrame(ctx, 'MiniGamePage');
    await comp(ctx, '7.0', 'play real standalone Synchro');
    await waitState(ctx, s => s.mini?.phase === 2, 'Synchro shows digits then accepts input', 15000);
    // Let the original idle gauge consume five lives; no engine state/result writes.
    await waitState(ctx, s => s.mini?.phase === 4 && s.mini?.popup === 1, 'native idle loss produces saved record and result popup', 25000);
    const result = await ctx.page.evaluate(() => {
      const f = document.getElementById('rop4-shell')._rop4Front.fe.frame;
      return { record: f.host.pages.readMiniGameRecord(), popup: { x: f.session.mg.popup.x, y: f.session.mg.popup.y } };
    });
    assert.equal(result.record.played, true);
    assert.equal(result.record.lastRound, 1);
    assert.equal(result.record.lastTimeMs, null, 'loss sentinel is not elapsed time');
    await logical(ctx, result.popup.x + 6, result.popup.y + 43, 'native loss result OK');
    await waitState(ctx, s => s.state === 0, 'result returns to standalone page');
    await comp(ctx, '8.0', 'submit actual played record'); await label(ctx, '예');
    await waitFrame(ctx, 'Community');
    assert.deepEqual((await state(ctx.page)).ranks.mini, [{ round: 1 }], 'only the actual played stage appears');
    const miniSatellite = await ctx.page.evaluate(key => localStorage.getItem(key), ROP4_MINI_RECORD_KEY);
    assert.ok(miniSatellite, 'native mini satellite persisted');
    ctx.record({ nativePlayedRecord: result.record, ranking: (await state(ctx.page)).ranks.mini });
    await noExternal(ctx);
    await ctx.page.reload({ waitUntil: 'domcontentloaded' });
    await waitState(ctx, s => s.name === 'TitleFrame', 'reload title', 60000);
    await flow(ctx, '터치하여 시작'); await waitFrame(ctx, 'MenuFrame');
    await observeRuntime(ctx);
    await label(ctx, '커뮤니티'); await waitFrame(ctx, 'Community'); await board(ctx, 1);
    assert.deepEqual((await state(ctx.page)).ranks.mini, [{ round: 1 }], 'actual mini record survives reload');
    assert.equal(await ctx.page.evaluate(key => localStorage.getItem(key), ROP4_MINI_RECORD_KEY), miniSatellite, 'reload/read does not rewrite the played satellite');
    await noExternal(ctx);
    return { coverage: { features: ['rop4-online-empty-boards', 'rop4-online-played-mini-reload'], maps: [], endings: [] } };
  }),
  ...[0, 1, 2].map(allClear => scenario(`rop4-online-total-time-gate-${allClear}`, `Native total completion percentage and allClear=${allClear} time gate`, async ctx => {
    const expected = { playTimeMs: 3723000, completion: 37, allClear };
    await enter(ctx, profile({ total: expected }));
    await label(ctx, '커뮤니티'); await waitFrame(ctx, 'Community'); await board(ctx, 0);
    const s = await state(ctx.page);
    assert.deepEqual(s.ranks.total, [expected], 'real native completion argument persists independently');
    assert.deepEqual(await ctx.page.evaluate(() => window.__rop4Requests.filter(r => r.kind === 'Network_setMyData').map(r => r.args)),
      [[expected.playTimeMs, expected.completion, expected.allClear]], 'native setter second argument is the real completion percentage');
    const texts = await drawn(ctx);
    assert.ok(texts.some(t => t.value === '37%'), 'the stored gd+192a value is drawn as percent');
    assert.equal(texts.some(t => t.value === '01:02:03'), allClear === 1, 'exactly final-clear count1 displays time');
    assert.equal(texts.some(t => t.id === 97), allClear !== 1, 'other counts draw native no-time string97');
    ctx.record({ seededKGame: expected, actualRows: s.ranks.total, draw: texts });
    await noExternal(ctx);
    return { coverage: { features: [`rop4-online-total-time-gate-${allClear}`], maps: [], endings: [] } };
  })),
  scenario('rop4-online-contact-links', 'Contact native open/back/animated close and shared legal links', async ctx => {
    await enter(ctx, profile({ slide: 1 }));
    await label(ctx, '게임문의'); await waitFrame(ctx, 'Contact');
    await waitState(ctx, s => s.panel === 10, 'Contact finishes native opening animation');
    await logical(ctx, 140, 194, 'native terms link');
    await logical(ctx, 268, 194, 'native privacy link');
    assert.deepEqual(await ctx.page.evaluate(() => window.__rop4OpenedLinks), [
      [ROP4_CONTACT_LINKS.terms, '_blank', 'noopener,noreferrer'], [ROP4_CONTACT_LINKS.privacy, '_blank', 'noopener,noreferrer'],
    ], 'both links use the shared app hook without external network');
    assert.equal(await ctx.page.evaluate(() => document.getElementById('game').dataset.rop4ContactLink), 'privacy');
    await comp(ctx, '14.0', 'contact close'); await waitFrame(ctx, 'MenuFrame');
    await label(ctx, '게임문의'); await waitFrame(ctx, 'Contact');
    await comp(ctx, '14.0', 'contact animated close'); await waitFrame(ctx, 'MenuFrame');
    await noExternal(ctx);
    return { coverage: { features: ['rop4-online-contact-links', 'rop4-online-contact-return'], maps: [], endings: [] } };
  }),
  ...[0, 1].map(slide => scenario(`rop4-online-page-returns-${slide}`, `Every online page native back and close, slide=${slide}`, async ctx => {
    await enter(ctx, profile({ keyword: true, slide }));
    for (const id of [20, 21, 22]) {
      await catalogue(ctx, id);
      await close(ctx, '22.0', 'MenuFrame', slide, `catalogue${id} page close`);
      await catalogue(ctx, id);
      await close(ctx, '22.0', 'MenuFrame', slide, `catalogue${id} page close again`);
    }
    await label(ctx, '커뮤니티'); await waitFrame(ctx, 'Community');
    await board(ctx, 1);
    await comp(ctx, '3.0', 'native board back keeps community caller');
    await waitState(ctx, s => s.name === 'Community' && s.state === 0, 'community board back resets menu');
    await close(ctx, '10.0', 'MenuFrame', slide, 'community page close');
    await label(ctx, '게임문의'); await waitFrame(ctx, 'Contact');
    await close(ctx, '14.0', 'MenuFrame', slide, 'contact page close');
    await label(ctx, '게임문의'); await waitFrame(ctx, 'Contact');
    await close(ctx, '14.0', 'MenuFrame', slide, 'contact page close again');
    await standalone(ctx);
    await close(ctx, '3.0', 'GameStart', slide, 'minigame back returns to GameStart');
    await comp(ctx, '9.0', 'GameStart returns to menu'); await waitFrame(ctx, 'MenuFrame');
    await standalone(ctx);
    await close(ctx, '9.0', 'MenuFrame', slide, 'minigame home resets title menu');
    await catalogue(ctx, 29);
    await comp(ctx, '8.0', 'coupon input mode');
    assert.equal(await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.inputMode), 1);
    await comp(ctx, '3.0', 'coupon native input back');
    assert.equal(await ctx.page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.inputMode), 0);
    await close(ctx, '9.0', 'MenuFrame', slide, 'coupon page close');
    await flow(ctx, '컬렉션'); await waitFrame(ctx, 'CharMenu');
    await comp(ctx, '8.0', 'collection costume page'); await waitFrame(ctx, 'CostumePageList');
    await comp(ctx, '7.0', 'locked costume set'); await waitFrame(ctx, 'CostumePageBuy');
    await comp(ctx, '13.0', 'costume purchase native back'); await waitFrame(ctx, 'CostumePageList');
    await comp(ctx, '7.0', 'locked costume set again'); await waitFrame(ctx, 'CostumePageBuy');
    // Costume19 has native back/home, with no action14 arm even when slide=1.
    await comp(ctx, '14.0', 'costume purchase native home'); await waitFrame(ctx, 'MenuFrame');
    await noExternal(ctx);
    ctx.record({ nativeReturnIds: [19, 20, 21, 22, 23, 24, 26, 29], slide });
    return { coverage: { features: [`rop4-online-page-returns-${slide}`], maps: [], endings: [] } };
  }, 240000)),
  scenario('rop4-online-native-save-callers', 'Catalogue and coupon return to native NewLoad11/12 callers', async ctx => {
    await enter(ctx, profile({ slide: 1 }));
    for (const caller of [11, 12]) for (const id of [20, 21, 22, 29]) {
      // SETUP: build the native frame stack through its normal ChangeFrame API.
      // The page's caller byte is the one native locked-slot shop entry writes;
      // subsequent back/close input and action14 completion are real app ticks.
      ctx.record({ setup: `native caller stack Menu -> ${caller} -> ${id}; c8=${caller}` });
      await ctx.page.evaluate(c => document.getElementById('rop4-shell')._rop4Front.fe.host.changeFrame(2, c), caller);
      await waitFrame(ctx, 'NewLoad');
      await ctx.page.evaluate(([c, target]) => {
        const h = document.getElementById('rop4-shell')._rop4Front.fe.host;
        h.cVar.c8 = c; h.cGVar.f7d = 0; h.changeFrame(2, target);
      }, [caller, id]);
      await waitFrame(ctx, id === 29 ? 'Redeem' : 'BuyCollection');
      await close(ctx, id === 29 ? '9.0' : '22.0', 'NewLoad', 1, `frame${id} returns to caller${caller}`);
      assert.equal((await state(ctx.page)).id, caller);
      await comp(ctx, '11.0', 'save caller returns to menu'); await waitFrame(ctx, 'MenuFrame');
    }
    await noExternal(ctx);
    return { coverage: { features: ['rop4-online-native-save-callers'], maps: [], endings: [] } };
  }),
];
