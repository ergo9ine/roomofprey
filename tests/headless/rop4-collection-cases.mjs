/** RoP4 (game pack 4) collection / notebook frames end to end, browser-live (src/ui/rop4/frames/{charmenu,keyword,colend,mission,
 *  profilebase,collectdetail,timeline,minimap,costume*,gamehud}.js on the native frame host, src/ui/rop4/collect-device.js).
 *
 *  Load with QA_HEADLESS_CASES=tests/headless/rop4-collection-cases.mjs (registered in cases.mjs as `rop4CollectionCases`).
 *
 *  What a case does, the way a player does it: title -> 시작 -> 새 게임 -> 슬롯 1 (the shipped title frames) -> the opening is skipped with the
 *  event frame's Skip button -> the room idles under the GameFrame HUD -> side bar taps open the frames:
 *    - the system menu (Menu comp 12 -> state 4) opens and closes (Back);
 *    - the menu gates are LOCKED in the first room (op 33 kind 0 [1,1,1]): the character menu / timeline / minimap taps answer the native
 *      lock popup (GameFrame::SetMenuLockPop @0x95228, `data-rop4-menu-lock`), nothing opens;
 *    - the gates open through the game's own op 33 later in the story (scene 1 / 2 / 4 after the first chapter, kinds 1 / 2 / 3); that route is
 *      the long item chain of rop4-playthrough, so the case writes the gate triple the op writes (SETUP, recorded as `seed`: the
 *      menuFlags4 lane of the live session = gd+0x1878..0x187a) and goes on with REAL taps only;
 *    - the character hub (CharMenu) opens from the HUD, its side buttons open Keyword / ColEnd / Mission / the profile page, the hub's close
 *      returns to the game (ReturnFrame onto the GameHud); the timeline opens from the HUD and closes; the minimap needs a room with a map
 *      (CSV 9 episode != 0): the case moves the session to scene 21 (host setup, the same `enterScene` precedent as rop4-mobile) and idles it;
 *    - the in-game banks are the RUNNING game's: the Keyword frame's list count equals the keyword bank the VM wrote (op 114 of the opening).
 *  The title cases seed the Common record (a player who already finished endings) into localStorage before the page loads, then: 컬렉션 ->
 *  hub -> 키워드 / 엔딩 / 미션 / 의상 by taps; the costume page equips an unlocked set and its 변경완료 runs QuickSave mode 4 (state save), which
 *  writes the equip bank (`roomofprey4.save.costume`); an ending's 더보기 -> picture button replays the ending scene on a GameFrame over the
 *  collection and the script's end (op 27) returns to the detail page.
 *  Evidence: the native frame class the host runs (`data-rop4-front-frame` / the frame object), the canvas bitmap (400x240) exported as PNG
 *  plus a page screenshot at the case viewport, structured lit-pixel counts. Screenshots are written as artifacts.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { poll } from './helpers.mjs';
import { emptyCommonLanes4, set2Bit4, setBit4, encodeCommon4 } from '../../src/packs/rop4/domain/common-record.js';
import { saveRoP4Profile, saveRoP4Cash } from '../../src/packs/rop4/application/save.js';

const PHONE_LANDSCAPE = Object.freeze({
  viewport: { width: 844, height: 390 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
});
const DESKTOP = Object.freeze({ viewport: { width: 1000, height: 640 }, deviceScaleFactor: 1 });

/** The localStorage a returning player has: Common record (12 endings, 60 keywords, 40 profiles, 6 characters, 12 missions, 40 rooms
 *  visited) + a Cash record with one unlocked costume set (character 0, set 1). Built with the game's own record writers. */
export function seededStorage() {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i], get length() { return mem.size; } };
  const l = emptyCommonLanes4();
  for (let i = 0; i < 12; i += 1) set2Bit4(l.endings, i, i % 3 === 0 ? 1 : 2);
  set2Bit4(l.endings, 6, 2); // ending 6 (scene 23) and 18 (scene 58) replay from the detail page
  set2Bit4(l.endings, 18, 2);
  for (let i = 0; i < 60; i += 1) set2Bit4(l.keyword, i, i % 4 === 0 ? 1 : 2);
  for (let i = 0; i < 40; i += 1) set2Bit4(l.profile, i, i % 5 === 0 ? 1 : 2);
  for (let c = 0; c < 6; c += 1) set2Bit4(l.charMirror, c, 2);
  for (let i = 0; i < 12; i += 1) setBit4(l.mission, i, 1);
  for (let i = 0; i < 40; i += 1) setBit4(l.miniMap, i, 1);
  l.compPercent = 37;
  const common = encodeCommon4(l);
  saveRoP4Profile(storage, { options: [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], endings: common.slice(1, 12), common });
  const have = new Array(35).fill(0);
  for (let b = 0; b < 5; b += 1) setBit4(have, 1 * 6 + b, 1); // character 0, set 1: parts 0..4
  saveRoP4Cash(storage, [0, 0, 1], { have });
  return Object.fromEntries([...Array(storage.length).keys()].map((i) => { const k = storage.key(i); return [k, storage.getItem(k)]; }));
}

// ---- helpers ------------------------------------------------------------------------------------------------------------------------

const frontOf = (page) => page.evaluate(() => {
  const d = document.getElementById('game')?.dataset ?? {};
  const f = document.getElementById('rop4-shell')?._rop4Front;
  return {
    phase: d.rop4Phase ?? null,
    frameData: d.rop4FrontFrame ?? null,
    frame: f?.fe?.frameName ?? null,
    error: d.rop4FrontError ?? null,
    lock: d.rop4MenuLock ?? null,
    sysMenu: d.rop4SystemMenu ?? null,
    external: d.rop4FrontExternal ?? null,
    quickSave: d.rop4QuickSave ?? null,
    costumeSaved: d.rop4CostumeSaved ?? null,
    replay: d.rop4EndingReplay ?? null,
    replayEnd: d.rop4EndingReplayEnd ?? null,
  };
});

async function tap(ctx, x, y, what) {
  const { page } = ctx;
  if (ctx.phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
  ctx.record({ tap: what, x: Math.round(x), y: Math.round(y) });
}

/** Tap a native collision zone through its accessibility mirror button (the transparent button sits over the native rectangle: the tap goes
 *  through the same pointer path as a canvas tap). */
async function tapComp(ctx, id, what, { wait = 1400 } = {}) {
  const { page } = ctx;
  const sel = `#rop4-shell >> button[data-rop4-mirror="${id}"]`;
  await page.waitForSelector(sel, { timeout: 25000 });
  const box = await page.locator(sel).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, `${what}: zone ${id} has a tappable box`);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button[data-rop4-mirror]')?.getAttribute('data-rop4-mirror') ?? 'none', [cx, cy]);
  assert.equal(hit, id, `${what}: the tap point hits zone ${id} (top element ${hit})`);
  await tap(ctx, cx, cy, what);
  await page.waitForTimeout(wait);
}

/** A tap at a logical 400x240 point of the canvas (HUD side bar / event frame: no mirror zone exists while the room owns the screen). */
async function tapLogical(ctx, lx, ly, what) {
  const box = await ctx.page.locator('#game').boundingBox();
  assert.ok(box && box.width > 0, `${what}: canvas box`);
  await tap(ctx, box.x + ((lx + 0.5) * box.width) / 400, box.y + ((ly + 0.5) * box.height) / 240, what);
}

async function waitFrame(ctx, name, what) {
  await poll(ctx.page, async () => {
    const s = await frontOf(ctx.page);
    if (s.error) throw new Error(`${what}: front end error ${s.error}`);
    return s.frame === name && s.frameData === name ? { ok: true, value: s } : { ok: false, detail: `frame=${s.frame}/${s.frameData} phase=${s.phase}` };
  }, { timeoutMs: 20000, intervalMs: 80, describe: `${what}: ${name} is the running native frame` });
  await ctx.page.waitForTimeout(700); // the paper-in animation of the frame
}

async function shot(ctx, name) {
  const { page } = ctx;
  const info = await page.evaluate(() => {
    const c = document.getElementById('game');
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 45) lit += 1;
    return { w: c.width, h: c.height, lit, n: data.length / 16, png: c.toDataURL('image/png') };
  });
  assert.equal(`${info.w}x${info.h}`, '400x240', `${name}: the canvas bitmap is the 400x240 landscape frame`);
  assert.ok(info.lit > info.n * 0.08, `${name}: the frame is painted (${info.lit}/${info.n} lit samples)`);
  fs.writeFileSync(`${ctx.artifactDir}/${name}-400x240.png`, Buffer.from(info.png.split(',')[1], 'base64'));
  await page.screenshot({ path: `${ctx.artifactDir}/${name}-${ctx.phone ? 'phone-landscape' : 'desktop'}.png` });
  ctx.record({ shot: name, lit: info.lit });
  return info;
}

const liveWait = (page) => page.evaluate(() => document.getElementById('rop4-shell')?._rop4Boot?.session?.wait ?? null);

async function enterGame(ctx, { seed = null } = {}) {
  const { page } = ctx;
  if (seed) await ctx.context.addInitScript((kv) => { try { if (!localStorage.getItem('__seeded')) { for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); } } catch { /* no storage */ } }, seed);
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await page.goto(`${base}/?game=4&inspect=1`, { waitUntil: 'domcontentloaded' });
  await poll(page, async () => ((await frontOf(page)).phase === 'splash' ? { ok: true, value: 1 } : { ok: false, detail: 'splash not up' }), { timeoutMs: 60000, intervalMs: 100, describe: 'title splash' });
}

/** The shipped title frames swallow taps during their animations: tap the zone until the frame moved on (what a player does). */
async function flowTap(ctx, label, what) {
  const sel = `#rop4-shell >> button[data-rop4-control="${label}"]`;
  await ctx.page.waitForSelector(sel, { timeout: 60000 });
  const started = Date.now();
  for (;;) {
    const box = await ctx.page.locator(sel).boundingBox().catch(() => null);
    if (box) await tap(ctx, box.x + box.width / 2, box.y + box.height / 2, what);
    await ctx.page.waitForTimeout(350);
    if (!(await ctx.page.$(sel))) return;
    assert.ok(Date.now() - started < 60000, `${what}: the "${label}" tap never moved the frame on`);
  }
}

async function newGameToIdleRoom(ctx) {
  const { page } = ctx;
  for (const [label, what] of [['터치하여 시작', 'splash'], ['시작', 'menu start'], ['새 게임', 'new game'], ['슬롯 1', 'slot 1']]) await flowTap(ctx, label, what);
  await poll(page, async () => ((await frontOf(page)).phase === 'game' && (await liveWait(page)) !== undefined && await page.evaluate(() => !!document.getElementById('rop4-shell')._rop4Boot) ? { ok: true, value: 1 } : { ok: false, detail: 'game not up' }), { timeoutMs: 60000, intervalMs: 100, describe: 'the game boots' });
  // the opening: the event frame's Skip button (bottom right of the 400x240 frame; the same fast-forward as the held OK / '#')
  for (let i = 0; i < 120; i += 1) {
    if ((await liveWait(page)) === null) break;
    await tapLogical(ctx, 382, 226, 'opening skip');
    await page.waitForTimeout(220);
  }
  await poll(page, async () => {
    const w = await liveWait(page);
    return w === null ? { ok: true, value: 1 } : { ok: false, detail: `wait=${w}` };
  }, { timeoutMs: 30000, intervalMs: 150, describe: 'the room idles' });
  await poll(page, async () => (await page.evaluate(() => { const f = document.getElementById('rop4-shell')._rop4Front; return f.hud.live && f.hud.frame.state === 3; })) ? { ok: true, value: 1 } : { ok: false, detail: 'HUD not in state 3' }, { timeoutMs: 15000, intervalMs: 100, describe: 'the GameFrame HUD shows the side bar' });
}

/** HUD components (GameFrame UI scene 0): the centre of the native collision rectangle. */
const hudZone = (page, comp) => page.evaluate((i) => {
  const f = document.getElementById('rop4-shell')._rop4Front.hud.frame;
  const r = f.ui.collisionRect(i, 0);
  return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
}, comp);
const HUD = Object.freeze({ inventory: 8, character: 9, timeline: 10, minimap: 11, menu: 12, sysBack: 17 });

async function hudTap(ctx, comp, what) {
  const z = await hudZone(ctx.page, comp);
  await tapLogical(ctx, z.x, z.y, what);
}

async function backInGame(ctx, what) {
  await poll(ctx.page, async () => {
    const s = await frontOf(ctx.page);
    const live = await ctx.page.evaluate(() => { const f = document.getElementById('rop4-shell')._rop4Front; return f.hud.live && f.hud.frame.state === 3; });
    return live && s.phase === 'game' ? { ok: true, value: s } : { ok: false, detail: `frame=${s.frame} phase=${s.phase}` };
  }, { timeoutMs: 20000, intervalMs: 100, describe: `${what}: ReturnFrame lands on the GameFrame HUD` });
}

// ---- cases ---------------------------------------------------------------------------------------------------------------------------

function inGameCase({ phone }) {
  return {
    id: phone ? 'rop4-collection-ingame-phone' : 'rop4-collection-ingame',
    title: `Game pack 4 collection frames inside a running game${phone ? ' (phone landscape)' : ''}: system menu, locked gates, character hub, keyword / ending / mission / profile, timeline, minimap`,
    layer: 'browser-live',
    tags: ['collection', 'hud', 'frames', 'rop4', 'game4', ...(phone ? ['mobile', 'touch'] : [])],
    contextOptions: phone ? { ...PHONE_LANDSCAPE } : { ...DESKTOP },
    timeoutMs: 360000,
    run: async (ctx) => {
      ctx.phone = phone;
      const { page } = ctx;
      await enterGame(ctx);
      await newGameToIdleRoom(ctx);
      await shot(ctx, 'room-hud');

      // (1) the system menu: Menu (comp 12) -> GameFrame state 4, Back (comp 17) -> state 3
      await hudTap(ctx, HUD.menu, 'system menu');
      await poll(page, async () => ((await frontOf(page)).sysMenu === 'open' ? { ok: true, value: 1 } : { ok: false, detail: 'system menu not open' }), { timeoutMs: 8000, intervalMs: 80, describe: 'system menu opens' });
      await page.waitForTimeout(800);
      await shot(ctx, 'system-menu');
      const z17 = await hudZone(page, HUD.sysBack);
      await tapLogical(ctx, z17.x, z17.y, 'system menu back');
      await poll(page, async () => ((await frontOf(page)).sysMenu === null ? { ok: true, value: 1 } : { ok: false, detail: 'still open' }), { timeoutMs: 8000, intervalMs: 80, describe: 'system menu closes' });
      await backInGame(ctx, 'system menu back');

      // (2) the gates are locked in the first room: the native lock popup answers, no frame opens
      for (const [comp, what] of [[HUD.character, 'character menu'], [HUD.timeline, 'timeline'], [HUD.minimap, 'minimap']]) {
        await hudTap(ctx, comp, `${what} (locked)`);
        await poll(page, async () => ((await frontOf(page)).lock !== null ? { ok: true, value: 1 } : { ok: false, detail: 'no lock popup' }), { timeoutMs: 4000, intervalMs: 40, describe: `${what}: SetMenuLockPop` });
        const s = await frontOf(page);
        assert.equal(s.lock, 'menu:@0x95228', `${what}: the 사용 불가능 메뉴 popup`);
        assert.equal(s.phase, 'game', `${what}: nothing was pushed over the room`);
        if (comp === HUD.character) { await page.waitForTimeout(120); await shot(ctx, 'lock-popup'); }
        await poll(page, async () => ((await frontOf(page)).lock === null ? { ok: true, value: 1 } : { ok: false, detail: 'popup stays' }), { timeoutMs: 6000, intervalMs: 100, describe: `${what}: the popup frees itself (30 frames)` });
      }

      // (3) SETUP: the story's op 33 (kind 3 = [0,0,0]) opens the three gates; written once, everything after is real taps
      ctx.record({ seed: 'menuFlags4 := [0,0,0] (the op 33 kind 3 result; the route to it is the first-chapter item chain)' });
      await page.evaluate(() => document.getElementById('rop4-shell')._rop4Boot.session.game.menuFlags4.splice(0, 3, 0, 0, 0));
      const kwLive = await page.evaluate(() => {
        const bank = document.getElementById('rop4-shell')._rop4Boot.session.game.keywordBytes4;
        let n = 0;
        for (let i = 0; i < 200; i += 1) if ((((bank[i >> 2] ?? 0) >>> (2 * (3 - (i & 3)))) & 3) !== 0) n += 1;
        return n;
      });
      assert.ok(kwLive > 0, `the opening wrote keywords into the running game (${kwLive})`);

      // (4) character hub (CharMenu in a game: the in-game character bank)
      await hudTap(ctx, HUD.character, 'character menu');
      await waitFrame(ctx, 'CharMenu', 'hub');
      assert.equal((await frontOf(page)).phase, 'charhub');
      await shot(ctx, 'hub');
      // the side buttons: 키워드 5 / 엔딩 6 / 미션 7 / 프로필 4 (the hub's own tab)
      await tapComp(ctx, '5.0', 'hub -> keyword');
      await waitFrame(ctx, 'Keyword', 'keyword');
      const kwFrame = await page.evaluate(() => { const f = document.getElementById('rop4-shell')._rop4Front.fe.frame; return { total: f.total ?? null, open: f.open ?? null, tab: f.tab ?? null }; });
      ctx.record({ keywordFrame: kwFrame, liveKeywords: kwLive });
      assert.equal(Number(kwFrame.open), kwLive, 'the in-game Keyword list count ([0xaa]) is the running game\'s keyword bank');
      await shot(ctx, 'keyword');
      await tapComp(ctx, '6.0', 'keyword -> ending');
      await waitFrame(ctx, 'ColEnd', 'ending');
      await shot(ctx, 'ending');
      await tapComp(ctx, '7.0', 'ending -> mission');
      await waitFrame(ctx, 'Mission', 'mission');
      await shot(ctx, 'mission');
      await tapComp(ctx, '4.0', 'mission -> profile tab');
      await waitFrame(ctx, 'CharMenu', 'hub again');
      // 프로필 자세히보기 (comp 12) with NO profile of the hero in the running game yet: CharMenu::onReleasedComponent @0x508e8 ->
      // GetCountEnableProfile == 0 -> the locked popup (CM_PopupState(0) @0x50a28), no ClosePage
      await tapComp(ctx, '12.0', 'hub -> profile (none yet)', { wait: 900 });
      const locked = await page.evaluate(() => { const f = document.getElementById('rop4-shell')._rop4Front.fe.frame; return { name: f.constructor.name, popupOn: f.popupOn }; });
      assert.deepEqual(locked, { name: 'CharMenu', popupOn: 1 }, 'no profile in the running game: the locked popup, the hub stays');
      await shot(ctx, 'hub-locked-popup');
      await tapComp(ctx, '-1.0', 'locked popup OK', { wait: 1200 });
      assert.equal(await page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.frame.popupOn), 0, 'the popup closed');
      // SETUP: the hero's first two profiles are enabled in the running game's profile bank (op 117 of the story writes them; the route is
      // long): gd+0x2ce 2-bit ids hero * 10 + 0..1 := 2
      ctx.record({ seed: 'profileBytes4: hero profiles 0..1 := 2 (op 117 result)' });
      await page.evaluate(() => {
        const g = document.getElementById('rop4-shell')._rop4Boot.session.game;
        const hero = g.heroChar & 0xff;
        for (let k = 0; k < 2; k += 1) {
          const id = hero * 10 + k;
          const sh = 2 * (3 - (id & 3));
          g.profileBytes4[id >> 2] = ((g.profileBytes4[id >> 2] ?? 0) & ~(3 << sh) | (2 << sh)) & 0xff;
        }
      });
      await tapComp(ctx, '12.0', 'hub -> profile', { wait: 1200 });
      await waitFrame(ctx, 'ProfileBase', 'profile');
      await shot(ctx, 'profile');
      await tapComp(ctx, '22.0', 'profile 돌아가기 (ReturnFrame onto the hub)', { wait: 1800 });
      await waitFrame(ctx, 'CharMenu', 'hub after profile');
      await tapComp(ctx, '23.0', 'hub close', { wait: 1800 });
      await backInGame(ctx, 'hub close');
      await shot(ctx, 'back-in-game');

      // (5) timeline from the HUD
      await hudTap(ctx, HUD.timeline, 'timeline');
      await waitFrame(ctx, 'Timeline', 'timeline');
      assert.equal((await frontOf(page)).phase, 'timeline');
      await shot(ctx, 'timeline');
      await tapComp(ctx, '42.0', 'timeline close', { wait: 2200 });
      await backInGame(ctx, 'timeline close');

      // (6) minimap: a room with a map (SETUP: the session enters scene 21 = 수경재배지1; the room idles through the real skip button)
      ctx.record({ setup: 'boot.enterScene(21) (host setup, the rop4-mobile precedent): the first room 163 has no minimap (CSV 9 episode 0)' });
      await page.evaluate(() => { const b = document.getElementById('rop4-shell')._rop4Boot; b.enterScene(21); b.runToIdle({ holdDialogue: true, holdSelect: true, holdTimed: true }); b.syncSceneFromVm(); });
      for (let i = 0; i < 80; i += 1) {
        if ((await liveWait(page)) === null) break;
        await tapLogical(ctx, 382, 226, 'scene 21 skip');
        await page.waitForTimeout(220);
      }
      await page.waitForTimeout(1500);
      await hudTap(ctx, HUD.minimap, 'minimap');
      await waitFrame(ctx, 'MiniMap', 'minimap');
      assert.equal((await frontOf(page)).phase, 'minimap');
      const room = await page.evaluate(() => document.getElementById('rop4-shell')._rop4Front.fe.host.cGVar.f4);
      assert.equal(room, 2, '[cGVar+4] = the header entry of scene 21 (room 2, 수경재배지1)');
      await shot(ctx, 'minimap');
      return { coverage: { maps: [163, 21], endings: [], features: ['rop4-collection-ingame', 'rop4-hud-frames'] } };
    },
  };
}

function titleCase({ phone }) {
  return {
    id: phone ? 'rop4-collection-title-phone' : 'rop4-collection-title',
    title: `Game pack 4 collection from the title menu${phone ? ' (phone landscape)' : ''}: hub, keyword / ending / mission / costume, costume equip + state save, ending replay`,
    layer: 'browser-live',
    tags: ['collection', 'frames', 'costume', 'rop4', 'game4', ...(phone ? ['mobile', 'touch'] : [])],
    contextOptions: phone ? { ...PHONE_LANDSCAPE } : { ...DESKTOP },
    timeoutMs: 360000,
    run: async (ctx) => {
      ctx.phone = phone;
      const { page } = ctx;
      await enterGame(ctx, { seed: seededStorage() });
      await flowTap(ctx, '터치하여 시작', 'splash');
      await flowTap(ctx, '컬렉션', 'menu -> collection');
      await waitFrame(ctx, 'CharMenu', 'hub');
      await shot(ctx, 't-hub');

      // keyword / ending list / mission: the seeded Common record (60 keywords, 12 endings, 12 missions)
      await tapComp(ctx, '5.0', 'hub -> keyword');
      await waitFrame(ctx, 'Keyword', 'keyword');
      await shot(ctx, 't-keyword');
      await tapComp(ctx, '17.0', 'keyword cell', { wait: 900 });
      await tapComp(ctx, '16.0', 'keyword detail', { wait: 1800 }).catch(() => {});
      await tapComp(ctx, '6.0', 'keyword -> ending').catch(async () => { await tapComp(ctx, '6.0', 'detail -> ending'); });
      await waitFrame(ctx, 'ColEnd', 'ending');
      await shot(ctx, 't-ending');
      await tapComp(ctx, '7.0', 'ending -> mission');
      await waitFrame(ctx, 'Mission', 'mission');
      await shot(ctx, 't-mission');
      await tapComp(ctx, '4.0', 'mission -> hub');
      await waitFrame(ctx, 'CharMenu', 'hub');

      // costume: the unlocked set equips; the first locked set opens the local-service purchase page; 변경완료 -> QuickSave mode 4
      await tapComp(ctx, '8.0', 'hub -> costume');
      await waitFrame(ctx, 'CostumePageList', 'costume list');
      await shot(ctx, 't-costume');
      await tapComp(ctx, '7.0', 'costume set 1 (unlocked)', { wait: 1500 });
      await shot(ctx, 't-costume-equipped');
      await tapComp(ctx, '8.0', 'costume set 2 (locked)', { wait: 1500 });
      await waitFrame(ctx, 'CostumePageBuy', 'purchase page (frame 19, native frame with local replies)');
      await shot(ctx, 't-costume-buy');
      const buy = await frontOf(page);
      assert.equal(buy.frame, 'CostumePageBuy', 'frame 19 mounts through its own factory');
      assert.equal(buy.error, null, 'the purchase page mounts without a host error');
      await tapComp(ctx, '13.0', 'purchase page: 돌아가기 (comp 13 @0x5a994)', { wait: 1500 });
      await waitFrame(ctx, 'CostumePageList', 'costume list again');
      await tapComp(ctx, '32.0', 'costume 변경완료', { wait: 600 });
      await poll(page, async () => ((await frontOf(page)).costumeSaved === '1' ? { ok: true, value: 1 } : { ok: false, detail: JSON.stringify(await frontOf(page)) }), { timeoutMs: 8000, intervalMs: 60, describe: 'QuickSave mode 4 wrote the equip bank' });
      assert.ok(await page.evaluate(() => localStorage.getItem('roomofprey4.save.costume') !== null), 'FS_SaveCostumeData: the equip record exists');
      await waitFrame(ctx, 'CostumePageList', 'QuickQuit returns to the costume page');
      await tapComp(ctx, '34.0', 'costume close', { wait: 1800 });

      // ending replay: 엔딩 -> ending 6 (scene 23) -> 더보기 -> picture button: a GameFrame over the collection replays the scene; its
      // end (op 27 / TickEvent @0x8948c) is the ReturnFrame onto the detail page
      await waitFrame(ctx, 'MenuFrame', 'menu').catch(() => {});
      await flowTap(ctx, '컬렉션', 'menu -> collection');
      await waitFrame(ctx, 'CharMenu', 'hub');
      await tapComp(ctx, '6.0', 'hub -> ending');
      await waitFrame(ctx, 'ColEnd', 'ending');
      // the list holds the unlocked endings in id order (0..11, 18): ending 6 is the 7th cell of page 1 (comp 17 + 6)
      await tapComp(ctx, '23.0', 'ending 6 cell', { wait: 1200 });
      await tapComp(ctx, '16.0', 'ending 6 detail', { wait: 1800 });
      await waitFrame(ctx, 'CollectDetail', 'ending detail');
      await shot(ctx, 't-ending-detail');
      await tapComp(ctx, '13.0', 'ending picture button (replay)', { wait: 2500 });
      await poll(page, async () => {
        const s = await frontOf(page);
        return s.replay === '23' && s.phase === 'game' ? { ok: true, value: s } : { ok: false, detail: JSON.stringify(s) };
      }, { timeoutMs: 20000, intervalMs: 100, describe: 'the GameFrame replays scene 23' });
      await page.waitForTimeout(800);
      await shot(ctx, 't-ending-replay');
      for (let i = 0; i < 160; i += 1) {
        const s = await frontOf(page);
        if (s.frame === 'CollectDetail' && s.phase === 'collectdetail') break;
        assert.ok(i < 159, `the replay never returned to the detail page (${JSON.stringify(s)})`);
        const w = await liveWait(page);
        if (w === 'blocked') throw new Error('the replay VM halted');
        await tapLogical(ctx, 382, 226, 'replay skip');
        await page.waitForTimeout(350);
      }
      const end = await frontOf(page);
      assert.equal(end.replayEnd, 'script-end @0x8948c', 'the replay ended with its script');
      await waitFrame(ctx, 'CollectDetail', 'back on the detail page');
      await shot(ctx, 't-ending-replay-return');
      return { coverage: { maps: [23], endings: [], features: ['rop4-collection-title', 'rop4-costume-frames', 'rop4-ending-replay'] } };
    },
  };
}

export const rop4CollectionCases = [
  inGameCase({ phone: false }),
  titleCase({ phone: false }),
  inGameCase({ phone: true }),
  titleCase({ phone: true }),
];

export const cases = rop4CollectionCases;
