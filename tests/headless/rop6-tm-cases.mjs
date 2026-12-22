/** RoP6 theater browser case (P6-TM, round 10 phase 2): hub -> theater twin
 *  (REAL canvas tap) -> author a one-scene theater (story + scene + link +
 *  one talk line) -> play it (REAL canvas taps) -> back to the hub.
 *
 *  REGISTRATION (runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-tm-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Fresh-boot honesty: localStorage theater state is cleared before boot,
 *  so the server starts empty (no stories/scenes) and every author step
 *  runs for real. Script authoring stages ci+params through the shell
 *  draft verb (the ScriptEditer tab->ci map @0x22ad64 is unread — G12);
 *  every tap, list, link, and play step runs through the real UI + the
 *  real 47-site composer.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { poll } from './helpers.mjs';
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
    const shell = document.getElementById('rop6-shell');
    return {
      rop6State: d.rop6State ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6Theater: d.rop6Theater ?? null,
      rop6TheaterPlay: d.rop6TheaterPlay ?? null,
      rop6TheaterPaint: d.rop6TheaterPaint ?? null,
      shell: !!shell,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function bootRoP6ToSettled(ctx) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await rop6Oracle(page);
    const settled = s.rop6State === 'refused' || s.rop6State === 'play' || s.rop6State === 'title';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 90000, describe: 'game-6 settles to title / play / named refusal' });
}

async function rop6TapDesign(page, box, canvasWH, dx, dy) {
  const cssX = box.x + (dx * canvasWH.w) / 1280;
  const cssY = box.y + (dy * canvasWH.h) / 768;
  await page.mouse.move(cssX, cssY);
  await page.mouse.down();
  await page.mouse.up();
}

async function rop6TitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await rop6Oracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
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
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
    ctx.record({ helper: 'titleToHub:screenrate' });
  }
  const hub = await poll(page, async () => {
    const s = await rop6Oracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub' });
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
  ctx.record({ helper: 'titleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  return hub;
}

const tmEval = (page, fn, ...args) => page.evaluate(fn, ...args);

async function tmRect(page, name) {
  return tmEval(page, (n) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.rect(n);
  }, name);
}

async function tmRow(page, tpl, list, row) {
  return tmEval(page, ([t, l, r]) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.row(t, l, r);
  }, [tpl, list, row]);
}

async function tmTap(page, dx, dy, text) {
  return tmEval(page, ([x, y, t]) => {
    const shell = document.getElementById('rop6-shell');
    return shell._rop6Theater.tap(x, y, t);
  }, [dx, dy, text]);
}

async function tmTapRow(page, touchName, tpl, list, row, text) {
  const r = await tmRow(page, tpl, list, row);
  const c = await tmRect(page, touchName);
  assert.ok(r && c, `row rects ${touchName}#${row}`);
  return tmTap(page, c.x + c.w / 2, r.y + r.h / 2, text);
}

async function tmTapName(page, name, text) {
  const r = await tmRect(page, name);
  assert.ok(r, `rect ${name}`);
  return tmTap(page, r.x + r.w / 2, r.y + r.h / 2, text);
}

async function tmWaitRect(page, name) { // ScriptEditer appear CS(0) @0x229452: linked twins live after one tick
  return poll(page, async () => {
    const r = await tmRect(page, name);
    return r ? { ok: true, value: r } : { ok: false, detail: `${name} not live` };
  }, { timeoutMs: 5000, describe: `${name} live` });
}

async function tmWaitScreen(page, want) { // OnSpriteEnd_CheckClose @0x228b5c: the close lands 3 ticks later
  return poll(page, async () => {
    const st = await tmEval(page, () => document.getElementById('rop6-shell')._rop6Theater.state());
    return st && st.screen === want ? { ok: true, value: st } : { ok: false, detail: JSON.stringify(st) };
  }, { timeoutMs: 5000, describe: `theater screen ${want}` });
}

async function tmOpenReady(page) {
  return poll(page, async () => {
    const r = await tmEval(page, () => {
      const shell = document.getElementById('rop6-shell');
      return shell._rop6Theater.open();
    });
    return r && !r.refusal ? { ok: true, value: r } : { ok: false, detail: r?.refusal ?? 'no-shell' };
  }, { timeoutMs: 60000, describe: 'theater blobs ready + entered' });
}

export const cases = [
  {
    id: 'rop6-tm-author-play',
    title: 'Game pack 6 theater: twin tap enters form 43, author story+scene+link+talk line, play it, back out',
    layer: 'browser-live',
    tags: ['theater', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await page.addInitScript(() => {
        try { localStorage.removeItem('rop6.theater.dat.v1'); } catch { /* private mode */ }
      });
      await bootRoP6ToSettled(ctx);
      // @T MainMenu::__Init @0x1e302a..0x1e3186 gates MistTheaterBtn on T5 theatre_onoff > 0;
      // carry episode 0 cleared on boot.gameSwitch.netServer before hub entry so T5 lobby/status unlocks the twin.
      await page.evaluate(() => {
        const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
        if (gs) {
          const cleared64 = [1, ...new Array(63).fill(0)].join(',');
          gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
        }
      });
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      const boxLive = await page.locator('#game').boundingBox();
      const canvasWH = { w: stHub.canvas.w, h: stHub.canvas.h };
      // Warm the 14 form blobs through the shell entry (async fetch),
      // exit, then enter for real with a REAL canvas tap on the ANCHORED
      // theater twin (704,396 551x99 [p6-VPF] F1).
      await tmOpenReady(page);
      let r = await tmTapName(page, 'm_pnlTopBar_Touch_CancelBtn');
      assert.equal(r.intent, 'theater-exit');
      await rop6TapDesign(page, boxLive, canvasWH, 979, 445);
      let s = await poll(page, async () => {
        const o = await rop6Oracle(page);
        return (o.rop6Theater ?? '').startsWith('screen:43')
          ? { ok: true, value: o }
          : { ok: false, detail: `theater=${o.rop6Theater} hit=${o.rop6MainmenuHit}` };
      }, { timeoutMs: 60000, describe: 'theater twin tap enters form 43' });
      assert.ok(s.rop6Theater.startsWith('screen:43'), `entered 43: ${s.rop6Theater}`);
      // Paint proves ink on the plan path.
      const ink = await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        return shell._rop6Theater.paint();
      });
      assert.ok(ink > 0, `theater paint ink ${ink}`);
      // Story create: row slot -> NameEdit -> confirm with text.
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_CreateBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-popup-open');
      r = await tmTapName(page, 'm_pnlTouch_CreateBtn', 'my play');
      assert.equal(r.intent, 'theater-name-confirm');
      // Scene tab -> scene create.
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_SceneBtn');
      assert.equal(r.intent, 'theater-tab');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_CreateBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-popup-open');
      r = await tmTapName(page, 'm_pnlTouch_CreateBtn', 'scene one');
      assert.equal(r.intent, 'theater-name-confirm');
      // Back to stories, open the story, link the scene.
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_StartBtn');
      assert.equal(r.intent, 'theater-tab');
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_EditBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-open-story');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_AddBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-link-open');
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_SelectBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-select');
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_ConfirmBtn');
      assert.equal(r.intent, 'theater-link-confirm');
      // Scene editor: BG first, then one talk line, then test-play with REAL taps.
      r = await tmTapRow(page, 'm_pnlSceneItem_Touch_EditBtn', 'm_pnlSceneItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-open-scene');
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_BGBtn');
      assert.equal(r.intent, 'theater-script-new');
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.draft(57, ['407', '0']);
      });
      await tmWaitRect(page, 'm_pnlTouch_ConfirmBtn');
      r = await tmTapName(page, 'm_pnlTouch_ConfirmBtn');
      assert.equal(r.intent, 'theater-script-confirm');
      await tmWaitScreen(page, 54);
      r = await tmTapName(page, 'm_pnlBottomBar_Touch_TalkBtn');
      assert.equal(r.intent, 'theater-script-new');
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.draft(3, ['1', '-1', 'hello theater']);
      });
      await tmWaitRect(page, 'm_pnlTouch_ConfirmBtn');
      r = await tmTapName(page, 'm_pnlTouch_ConfirmBtn');
      assert.equal(r.intent, 'theater-script-confirm');
      await tmWaitScreen(page, 54);
      r = await tmTapName(page, 'm_pnlTouch_TestPlayBtn');
      assert.equal(r.intent, 'theater-play-start');
      await rop6TapDesign(page, boxLive, canvasWH, 640, 384);
      s = await rop6Oracle(page);
      assert.ok((s.rop6TheaterPlay ?? '').includes('printAdvance'), `advance: ${s.rop6TheaterPlay}`);
      const playEnded = String(s.rop6TheaterPlay || '').includes('theater-play-end')
        || String(s.rop6Theater || '').includes('theater-play-end')
        || !String(s.rop6Theater || '').startsWith('screen:play');
      if (!playEnded) {
        await rop6TapDesign(page, boxLive, canvasWH, 640, 384);
        s = await rop6Oracle(page);
      }
      assert.ok(String(s.rop6Theater || '').includes('theater-play-end'), `end: ${s.rop6Theater}`);
      // Back to stories, play the whole story, exit theater.
      await tmEval(page, () => {
        const shell = document.getElementById('rop6-shell');
        shell._rop6Theater.back();
        shell._rop6Theater.back();
      });
      r = await tmTapRow(page, 'm_pnlStoryItem_Touch_PlayBtn', 'm_pnlStoryItemBase', 'm_pnlItemList', 0);
      assert.equal(r.intent, 'theater-play-start');
      await rop6TapDesign(page, boxLive, canvasWH, 640, 384);
      s = await rop6Oracle(page);
      if ((s.rop6Theater ?? '').startsWith('screen:play')) {
        await rop6TapDesign(page, boxLive, canvasWH, 640, 384);
      }
      r = await tmTapName(page, 'm_pnlTopBar_Touch_CancelBtn');
      assert.equal(r.intent, 'theater-exit');
      s = await rop6Oracle(page);
      assert.equal(s.rop6Theater, 'screen:0:exit');
      return { theater: s.rop6Theater, paint: s.rop6TheaterPaint };
    },
  },
];
