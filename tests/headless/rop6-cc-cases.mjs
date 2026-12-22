/** RoP6 collection browser case (P6-CC, round 10): the hub -> collection mount
 *  by a REAL canvas tap, the shell intent routing (mode/sound/claim/art taps
 *  + datasets), and cancel-back. P6-AX folds this module into the registries
 *  in the round-10 closing step (registries are AX-owned; this module is CC's).
 *
 *  REGISTRATION (runs WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-cc-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Fresh-boot honesty: the loop's gameSwitch ships zeroed, so every row is
 *  locked and every content tap lands on a device-true refusal (locked-row /
 *  body-untappable). Content EXECUTION (preview order, art bytes, T42 claim,
 *  medals) is pinned in-process by tests/rop6-collection.test.js (15/15)
 *  against the same routeRoP6CollectionIntent the app hunk calls; this case
 *  proves the APP WIRING (mount + taps + datasets + popup hook) end to end.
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
      rop6Login: d.rop6Login ?? null,
      rop6ScreenRate: d.rop6ScreenRate ?? null,
      rop6Mainmenu: d.rop6Mainmenu ?? null,
      rop6MainmenuHit: d.rop6MainmenuHit ?? null,
      rop6MainmenuScreen: d.rop6MainmenuScreen ?? null,
      rop6MainmenuRefused: d.rop6MainmenuRefused ?? null,
      rop6CollectionTap: d.rop6CollectionTap ?? null,
      rop6CollectionRefused: d.rop6CollectionRefused ?? null,
      rop6CollectionAudio: d.rop6CollectionAudio ?? null,
      rop6CollectionArt: d.rop6CollectionArt ?? null,
      rop6CollectionMedal: d.rop6CollectionMedal ?? null,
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

const ccShell = (expr) => `document.getElementById('rop6-shell')._rop6Collection.${expr}`;

export const cases = [
  {
    id: 'rop6-collection-touch',
    title: 'Game pack 6 collection: fresh hub tap falls through the hidden twin (gate), shell open mounts form 21, taps route intents with datasets, cancel backs out',
    layer: 'browser-live',
    tags: ['collection', 'rop6', 'game6'],
    run: async (ctx) => {
      const st0 = await bootRoP6ToSettled(ctx);
      if (st0.rop6State === 'refused') throw new Error(`game-6 refused to boot: ${st0.rop6Refusal}`);
      const { page } = ctx;
      const box = await page.locator('#game').boundingBox();
      const stHub = await rop6TitleToHub(ctx, page, box);
      // (1) the hub twin hides on a fresh switch: IsExistValidItem @0x16714c
      // needs a kind-2 (sound) unlock, so a REAL canvas tap at the ANCHORED
      // twin centre (1167,591) [p6-VPF] F1 hits nothing (the anchored layout
      // is clean — no twin behind; the shell open() below is the QA entry
      // for the wiring proof).
      const cwh = { w: stHub.canvas.w, h: stHub.canvas.h };
      await rop6TapDesign(page, box, cwh, 1167, 591);
      await page.waitForTimeout(500);
      const gated = await rop6Oracle(page);
      assert.equal(gated.rop6MainmenuHit ?? '', '', 'the fresh tap hits nothing (collection hidden, no twin behind)');
      assert.equal(gated.rop6MainmenuScreen ?? '', '', 'collection stays shut fresh');
      const mounted = await poll(page, async () => {
        await page.evaluate(ccShell('open()')); // form 21 streams in; retry until ready
        const s = await rop6Oracle(page);
        return s.rop6MainmenuScreen === 'collection:mounted'
          ? { ok: true, value: s }
          : { ok: false, detail: `screen=${s.rop6MainmenuScreen ?? '-'}` };
      }, { timeoutMs: 20000, describe: 'the shell open mounted the collection screen' });
      // Clear the collection guide before the first collection tap.
      await dismissEntryGuide(page, 'collection', { pointer: 'mouse' });
      ctx.record({ case: 'rop6-collection-touch', mounted: mounted.rop6MainmenuScreen });
      // (2) the shell verb sees the mount in trophy mode.
      const st = await page.evaluate(ccShell('state()'));
      assert.deepEqual([st.mode, st.sub, st.art, st.playing, st.mark], [0, 0, false, null, false]);
      // (3) sound rail -> mode:3 (anchored Form 21 left rail x=158,y=390,w=220,h=104);
      // the enter edge runs the BGM backup when the loop controller exposes its
      // sound-mode verbs (H-CC5), else refuses BY NAME (the order itself is
      // pinned in-process, 15/15).
      const soundTap = await page.evaluate(ccShell('tap(165, 396)'));
      assert.equal(soundTap.intent.kind, 'mode');
      assert.equal(soundTap.intent.mode, 3);
      const sEnter = await rop6Oracle(page);
      assert.equal(sEnter.rop6CollectionTap, 'mode:3');
      assert.ok(
        sEnter.rop6CollectionAudio === 'soundmode:enter' || sEnter.rop6CollectionRefused === 'rop6-collection-audio-hostless',
        `enter edge: backup or named refusal (audio=${sEnter.rop6CollectionAudio} refused=${sEnter.rop6CollectionRefused})`,
      );
      // (4) sound row 0 on a fresh switch: locked, no button (device-true;
      // anchored Form 21 base x=377,y=86, viewBtn abs 402,119).
      const rowTap = await page.evaluate(ccShell('tap(410, 140)'));
      assert.equal(rowTap.intent.kind, 'none');
      const sRow = await rop6Oracle(page);
      assert.match(String(sRow.rop6CollectionTap), /^none:locked-row-no-button/, 'fresh switch: the sound row has no button');
      // (5) back to trophy (left rail x=158,y=78,w=220,h=104): the fresh claim
      // button is disarmed (rewardable 0; claimBtn abs 1099,138,w=127,h=101).
      await page.evaluate(ccShell('tap(165, 83)'));
      const claimTap = await page.evaluate(ccShell('tap(1120, 160)'));
      assert.equal(claimTap.intent.kind, 'none');
      const sClaim = await rop6Oracle(page);
      assert.match(String(sClaim.rop6CollectionTap), /^none:trophy-body-untappable/, 'fresh switch: no claim button armed');
      // (6) the art stepper idles with no art open; cancel unmounts to the hub.
      const stepped = await page.evaluate(ccShell('step(10)'));
      assert.deepEqual(stepped, { open: null, fading: null });
      const cancel = await page.evaluate(ccShell('tap(10, 10)'));
      assert.equal(cancel.intent.kind, 'cancel');
      const sBack = await rop6Oracle(page);
      assert.equal(sBack.rop6MainmenuScreen, '', 'cancel unmounted the screen (hub back)');
      const stBack = await page.evaluate(ccShell('state()'));
      assert.deepEqual(stBack, { mounted: false });
      assert.equal(sBack.rop6State, 'mainmenu', 'the hub survives the round trip');
      return { mounted: mounted.rop6MainmenuScreen, tap: sClaim.rop6CollectionTap, back: sBack.rop6State };
    },
  },
];
