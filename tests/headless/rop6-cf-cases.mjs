/** RoP6 talk-time overlays browser case (P6-CF, round 10): the form-2
 *  skip/auto/backlog twins by the shell verbs the canvas path maps to, the
 *  backlog mount's named refusal while the loop-lines hunk is open, a real
 *  text-advance tap, and the credits staff press/release pair.
 *  Geometry/ledger/fade/state coverage stays in-process
 *  (tests/rop6-talkextras.test.js 9/9, tests/rop6-summary.test.js,
 *  tests/rop6-backlog.test.js); this case proves the APP WIRING end to end.
 *
 *  REGISTRATION (runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-cf-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Fresh-boot honesty: block 2009 is a shipped dialogue scene, so the talk
 *  twins route while REAL text waits; the skip arm + auto toggle intentionally
 *  run AFTER the text-advance leg (both fast-forward the loop once armed, so
 *  no text assertion follows them). P6-AX folds this module into the
 *  registries in the round-10 closing step (registries are AX-owned).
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

function cfOracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? canvas.dataset : {};
    return {
      rop6State: d.rop6State ?? null,
      rop6Block: d.rop6Block ?? null,
      rop6Text: d.rop6Text ?? null,
      rop6TextTap: d.rop6TextTap ?? null,
      rop6Fire: d.rop6Fire ?? null,
      rop6Talk: d.rop6Talk ?? null,
      rop6Backlog: d.rop6Backlog ?? null,
      rop6Banner: d.rop6Banner ?? null,
      rop6ItemPop: d.rop6ItemPop ?? null,
      rop6Mono: d.rop6Mono ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      canvas: { w: canvas?.width ?? null, h: canvas?.height ?? null },
    };
  });
}

async function bootCfToSettled(ctx, query) {
  const { page } = ctx;
  const base = String(ctx.baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const url = `${base}/?game=6&inspect=1${query}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await cfOracle(page);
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

async function cfTitleToHub(ctx, page, box) {
  const cx = Math.round(box.x + box.width / 2);
  const cy = Math.round(box.y + box.height / 2);
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  const leg = await poll(page, async () => {
    const s = await cfOracle(page);
    if (s.rop6State === 'screenrate' && /^shown:31:/.test(String(s.rop6ScreenRate ?? ''))) return { ok: true, value: { ...s, leg: 'screenrate' } };
    if (s.rop6State === 'mainmenu' && s.rop6Mainmenu) return { ok: true, value: { ...s, leg: 'hub' } };
    return { ok: false, detail: `state=${s.rop6State} fire=${s.rop6Fire}` };
  }, { timeoutMs: 20000, describe: 'the title tap ran StateCheck (first-run screenrate or hub skip)' });
  assert.equal(leg.rop6Fire, 'fire', 'the title tap fired the all-touch handler');
  if (leg.leg === 'screenrate') {
    const cells = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    const boxLive = await page.locator('#game').boundingBox();
    const sLive = await cfOracle(page);
    const cwh = { w: sLive.canvas.w, h: sLive.canvas.h };
    await rop6TapDesign(page, boxLive, cwh, cells.touch1.x + (cells.touch1.w >> 1), cells.touch1.y + (cells.touch1.h >> 1));
    await poll(page, async () => {
      const s = await cfOracle(page);
      return s.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.rop6Fire}` };
    }, { timeoutMs: 20000, describe: 'the type-1 tap selected' });
    await rop6TapDesign(page, boxLive, cwh, cells.touchDecision.x + (cells.touchDecision.w >> 1), cells.touchDecision.y + (cells.touchDecision.h >> 1));
  }
  const hub = await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'mainmenu' && s.rop6Mainmenu ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State} hub=${s.rop6Mainmenu ?? '-'}` };
  }, { timeoutMs: 20000, describe: 'the title tap entered the main-menu hub' });
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'mouse' });
  ctx.record({ helper: 'cfTitleToHub', leg: leg.leg, hub: hub.rop6Mainmenu });
  return hub;
}

async function cfHubEpisodeToPlay(ctx, page, box, st, block) {
  await rop6TapDesign(page, box, { w: st.canvas.w, h: st.canvas.h }, 247, 340);
  await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'episode' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe: 'the hub episode tap entered the episode screen' });
  await dismissEntryGuide(page, 'episode', { pointer: 'mouse' });
  const arm = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('new'));
  assert.equal(arm.started, true, 'entry-new arms the episode');
  await page.evaluate(() => document.getElementById('rop6-shell')._rop6Hub.playEntry());
  const fired = await poll(page, async () => {
    const s = await cfOracle(page);
    return s.rop6State === 'play' ? { ok: true, value: s } : { ok: false, detail: `state=${s.rop6State}` };
  }, { timeoutMs: 20000, describe: `?block=${block} entered play` });
  assert.equal(fired.rop6Block, block, `landed on block ${block}`);
  ctx.record({ helper: 'cfHubEpisodeToPlay', block: fired.rop6Block });
  return fired;
}

const hasHangul = (s) => typeof s === 'string' && [...s].some((ch) => {
  const c = ch.codePointAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
});

export const cases = [
  {
    id: 'rop6-talk-overlays',
    title: 'Game pack 6 [p6-CF]: the talk twins (skip/auto/backlog) route through the app, the backlog mount opens on real loop-logged lines (closed hunk), and a window tap advances real dialogue',
    layer: 'browser-live',
    tags: ['talk', 'backlog', 'overlays', 'rop6', 'game6'],
    run: async (ctx) => {
      const { page } = ctx;
      await bootCfToSettled(ctx, '&block=2009');
      const box = await page.locator('#game').boundingBox();
      const stHub = await cfTitleToHub(ctx, page, box);
      await cfHubEpisodeToPlay(ctx, page, box, stHub, '2009');
      const boxLive = await page.locator('#game').boundingBox();
      const cwh = async () => {
        const s = await cfOracle(page);
        return { w: s.canvas.w, h: s.canvas.h };
      };
      const surf = (expr) => page.evaluate(new Function(`const sh = document.getElementById('rop6-shell')._rop6Surfaces; return (${expr});`));

      // Real dialogue waits before any overlay verb runs.
      const t0 = await poll(page, async () => {
        const s = await cfOracle(page);
        return hasHangul(s.rop6Text) ? { ok: true, value: s.rop6Text } : { ok: false, detail: `text=${String(s.rop6Text).slice(0, 40)}` };
      }, { timeoutMs: 30000, describe: 'block 2009 shows real Korean dialogue' });
      ctx.record({ helper: 'cfText0', text: String(t0).slice(0, 60) });

      // A window tap (design 640,700 — inside _pnlTTalk, off every twin)
      // advances the text wait.
      let receipt = (await cfOracle(page)).rop6TextTap;
      for (let press = 0; press < 4; press += 1) {
        await rop6TapDesign(page, boxLive, await cwh(), 640, 700);
        const result = await poll(page, async () => {
          const s = await cfOracle(page);
          return s.rop6TextTap && s.rop6TextTap !== receipt
            ? { ok: true, value: s.rop6TextTap } : { ok: false, detail: 'no dialogue release' };
        }, { timeoutMs: 5000, describe: 'the window consumes the tap' });
        receipt = result;
        if (result.endsWith(':advance')) break;
        assert.match(result, /:reveal$/, 'a partial page is revealed before advancing');
      }
      assert.match(receipt, /:advance$/, 'the current line actually advanced');
      const t1 = await poll(page, async () => {
        const s = await cfOracle(page);
        return s.rop6Text && s.rop6Text !== t0 ? { ok: true, value: s.rop6Text } : { ok: false, detail: 'text unchanged' };
      }, { timeoutMs: 20000, describe: 'the window tap advanced the dialogue' });
      assert.match(String((await cfOracle(page)).rop6Fire ?? ''), /^tap:text/, 'the advance tap fired the text leg');
      ctx.record({ helper: 'cfText1', text: String(t1).slice(0, 60) });

      // The form-2 blob fetch lands after play entry; a skip-twin press
      // is side-effect-free, so it doubles as the readiness probe.
      await poll(page, async () => {
        const r = await surf('sh.talkTap(1230, 740, "press")');
        return r.k === 'talk-skip-press' ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r).slice(0, 80) };
      }, { timeoutMs: 30000, describe: 'the form-2 talk mount became ready' });
      // Skip twin release (design 1230,740) arms skip on the app mount.
      const skip = await surf('sh.talkTap(1230, 740, "release")');
      assert.equal(skip.k, 'talk-skip', `skip twin routes (${JSON.stringify(skip)})`);
      const sSkip = await poll(page, async () => {
        const s = await cfOracle(page);
        return /^1,/.test(String(s.rop6Talk ?? '')) ? { ok: true, value: s.rop6Talk } : { ok: false, detail: `talk=${s.rop6Talk}` };
      }, { timeoutMs: 20000, describe: 'the skip arm published rop6Talk=1,,' });
      ctx.record({ helper: 'cfSkip', talk: sSkip });

      // Auto twin: press arms 3, release-inside arms 5, the state-5 end
      // toggles with the device sound name.
      assert.deepEqual(await surf('sh.talkTap(150, 740, "press")'), { k: 'talk-auto-press', armState: 3 });
      assert.deepEqual(await surf('sh.talkTap(150, 740, "release")'), { k: 'talk-auto', armState: 5 });
      assert.deepEqual(await surf('sh.talkAutoToggle()'), { auto: 1, sound: 'event_press_auto_btn' });
      const sAuto = await poll(page, async () => {
        const s = await cfOracle(page);
        return s.rop6Talk === '1,1,30' ? { ok: true, value: s.rop6Talk } : { ok: false, detail: `talk=${s.rop6Talk}` };
      }, { timeoutMs: 20000, describe: 'the auto toggle published rop6Talk=1,1,30 (ROP6-B14 patched reset)' });
      ctx.record({ helper: 'cfAuto', talk: sAuto });

      // [p6-INT6] Backlog twin release routes; the form-29 mount OPENS on the
      // loop's REAL logged lines — the §15 hunk is closed (play.backlogLines
      // + vmPrintState().backlog exist since Sept 24/29, on the bridge too),
      // so the old refused:handoff-backlogLines leg can never trigger.
      const bl = await surf('sh.talkTap(400, 740, "release")');
      assert.deepEqual(bl, { k: 'talk-backlog', sound: 'event_press_backlog_btn' });
      const sBl = await poll(page, async () => {
        const s = await cfOracle(page);
        return /^open:\d+t\/\d+f\/\d+v\/\d+r$/.test(String(s.rop6Backlog ?? '')) ? { ok: true, value: s.rop6Backlog } : { ok: false, detail: `backlog=${s.rop6Backlog}` };
      }, { timeoutMs: 20000, describe: 'the backlog mount opened on real logged lines (closed hunk)' });
      const blState = await page.evaluate(() => {
        const sh = document.getElementById('rop6-shell');
        const lines = sh._rop6Host.play.backlogLines();
        return { open: sh._rop6Backlog.isOpen(), rows: sh._rop6Backlog.lineCount(), logged: Array.isArray(lines) ? lines.length : -1 };
      });
      assert.equal(blState.open, true, 'the modal mounted on loop lines');
      assert.ok(blState.rows > 0, `rows painted for the logged lines (${blState.rows})`);
      assert.ok(blState.logged > 0, `the loop logged lines (device AddLog @0x15d160, ${blState.logged})`);
      ctx.record({ helper: 'cfBacklog', backlog: sBl });

      // Credits staff pair (press 10 / release 5) + the overlay state shape.
      // Form-40 blobs are lazy too; the press is idempotent (staff word 10).
      await poll(page, async () => {
        const r = await surf('sh.skipUiTap(640, 400, "press")');
        return r.k === 'skipui-staff' ? { ok: true, value: r } : { ok: false, detail: JSON.stringify(r).slice(0, 80) };
      }, { timeoutMs: 30000, describe: 'the form-40 credits mount became ready' });
      assert.deepEqual(await surf('sh.skipUiTap(640, 400, "press")'), { k: 'skipui-staff', value: 10 });
      assert.deepEqual(await surf('sh.skipUiTap(640, 400, "release")'), { k: 'skipui-staff', value: 5 });
      const overlay = await surf('sh.state()');
      assert.deepEqual(Object.keys(overlay).sort(), ['banner', 'hintShown', 'itempop', 'mono', 'popup']);
      ctx.record({ helper: 'cfOverlays', overlay });
      return { block: '2009', talk: sAuto, backlog: sBl, overlay };
    },
  },
];
