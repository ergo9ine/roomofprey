/** [p6-TLC] RoP6 (pack 6) TLC1 — Continue and saves around talent
 *  interrogations, by a phone player's REAL touches in production mode
 *  (?game=6, no ?inspect). Record `.analysis/rop6/audit/TLC1-talent-continue.md`.
 *
 *  Run (lane-owned module):
 *    QA_HEADLESS_CASES=tests/headless/rop6-tlc-cases.mjs node scripts/qa-headless.mjs --filter rop6-tlc- --workers 1
 *
 *  THE DEVICE (THEATER libmyst2.theater.5579f076.arm32): no in-interrogation
 *  script save touches the D file (the only in-session save op is op116 =
 *  Save case 2 @0x1f0cb0 = A-only); the suspend lane saves nothing; every
 *  Continue reloads the D file and fires the saved map's record band (RS1).
 *  In-session flags are recomputed by the replay, the restored stage byte
 *  dies at the next op142 (StartTalent resets ET+5=5 @0x1adc4a-4c), and the
 *  session gates (bit 0 = 0 forever: init zeros @0x1a4376, sole writer op195
 *  @0x19b49e, zero id-0 in the corpus) route INTO the sessions. So a device
 *  Continue replays the band and re-enters a FRESH interrogation — by script
 *  (98/189/218/221 call the head directly), by Talk (26/267), or by the
 *  field+QTE gauntlet (8). TLC-F1 (op116 carries the STORED Map leg) and
 *  TLC-F2 (lifecycle skips while a talent form lives) make the port do the
 *  same; the named stop (rop6-talent-no-form) survives only for Map-less
 *  saves, which no device D file can hold.
 *
 *  Harness-only legs (labelled): (1) a minted save through the repo's own
 *  serializeRoP6Save — New-Game-equivalent flags + the Map leg a shipped
 *  op114 wrote (the TL/PP mint precedent; the position is the last op114's
 *  block, which the device lane ignores anyway); (2) case B's caller-named
 *  scene ?block=8350&offset=8000 (TL's entry — the six exit-scene QTEs in
 *  front of it are another track's gate). EVERYTHING ELSE is a real
 *  touchscreen gesture: title, ScreenRate, hub Continue, every TRUE/LIE
 *  press, every print-window line, every field and HUD tap. No verdict is
 *  resolved by a hook.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6GameSwitch, serializeRoP6Save } from '../../src/packs/rop6/core/save.js';
import { dismissReadyTutorial } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

const KEY_WRONG_8 = [
  ['실제로도 그러나?', 'TRUE'],
  ['전에도 사람을 처리해 본 적이 있나?', 'TRUE'],
  ['원래 의심이 많은 성격인가?', 'TRUE'],
  ['나이프를 숨겨 온 이유는 뭐지?', 'TRUE'], // the slip: 8390 T -> 8391
  ['방금 이야기에 대해 제대로 설명해 봐.', 'TRUE'], // 8391 T -> 8394
  ['경남 조직의 어떤 일을 말하는 거지?', 'LIE'], // 8394 L -> 8398 -> CALL 8356 (bad end)
];
const KEY_26_Q1 = [['네가 여기 온 이유, 알고 있지?', 'LIE']]; // 26360 L (TL1 §4b)

async function installAssets6Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets6/'),
    async (route) => {
      const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(A6, rel);
      if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
      let body;
      try { body = fs.readFileSync(full); } catch { return route.continue(); }
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
    },
  );
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    const sh = document.getElementById('rop6-shell');
    return { ds: d, shellDisplay: sh ? getComputedStyle(sh).display : null };
  });
}

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error('poll-timeout: ' + describe + ' :: ' + last);
    await page.waitForTimeout(150);
  }
}

/** A design-space tap through the real gesture path; asserts the canvas is on top. */
async function tapDesign(page, dx, dy, input, settleMs) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * r.width) / 1280;
    const y = r.top + (ly * r.height) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout(settleMs || 300);
  return m;
}

async function bootFresh(page, base, query) {
  await page.goto(base + '/?game=6' + (query || ''), { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: 'state=' + s.ds.rop6State + ' paint=' + (s.ds.rop6Paint || '-') };
  }, 180000, 'boot settles');
}

async function screenRateCells(page) {
  return page.evaluate(async () => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const srm = await import('/src/packs/rop6/ui/screen-rate.js');
    const res = await fetch('/assets6/containers/gameui.png');
    const bytes = new Uint8Array(await res.arrayBuffer());
    const parsed = ftt.parseFttContainer(bytes, { name: 'gameui.png' });
    const kids = [];
    const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
    walk(parsed.entries);
    const dec = new Map();
    for (const k of kids) dec.set(k.path, ftt.decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
    const mount = srm.mountRoP6ScreenRate(dec.get('/1/30'), dec.get('/0'), {});
    if (mount.refusal) throw new Error('screenrate-mount:' + mount.refusal);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push('pageerror:' + String(err && err.message ? err.message : err).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + String(m.text()).slice(0, 160)); });
  return errs;
}

/** HARNESS-ONLY: the envelope a shipped op114 wrote — New-Game-equivalent
 *  flags + position + the Map leg (the TL/PP mint precedent, plus RS's leg).
 *  The device lane reads only the Map leg (RS1); the position rides for the
 *  legacy lane and for shape. */
function tlcSave(mapId, block) {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const pos = new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
  return JSON.stringify(serializeRoP6Save(gs, pos, 0, { map: { id: mapId, sub: -1 } }));
}

/** Boot (with `query`) -> title / ScreenRate (first run only) / the hub's
 *  Continue twin, all by touch; returns the oracle in play. */
async function hubContinue(page, base, query) {
  const b = await bootFresh(page, base, query);
  assert.equal(b.shellDisplay, 'none', 'production mode (the debug shell stays hidden)');
  await tapDesign(page, 640, 384, 'touch', 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'];
    const td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  await tapDesign(page, 1149, 195, 'touch', 900); // the hub Continue twin
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'Continue enters play');
  return s;
}

/** Production entry at a caller-named scene with a Map leg in storage. */
async function enterTalentWithLeg(page, base, block, offset, mapId) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, tlcSave(mapId, block));
  const s = await hubContinue(page, base, `&block=${block}&offset=${offset}`);
  assert.equal(s.ds.rop6Resume, `${block}:fresh`, 'the caller-named scene is the entry');
  return s;
}

/** OBSERVATION ONLY: the HUD Talk twin's Talk-only sliver (the Menu twin
 *  covers x < its right edge), read through the repo's HUD module. */
async function talkTwinPoint() {
  const hud = await import('../../src/packs/rop6/ui/hud.js');
  const forms = await import('../../src/packs/rop6/ui/forms.js');
  const R = path.join(A6, 'blobs', 'gameui.png');
  const info = new Uint8Array(fs.readFileSync(path.join(R, '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(R, '1_0.bin')));
  const mount = hud.mountRoP6Hud(forms.parseRoP6Form(fb, { formIndex: 0 }), fb, info);
  const hits = hud.hitsRoP6Hud(hud.showRoP6Hud({ mount, gotCount: 0, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: 8, backFlag: -1, mot: -1 }));
  const talk = hits.find((h) => h.name === '_pnlTTalk');
  const menu = hits.find((h) => h.name === '_pnlTMenuBut');
  assert.ok(talk, 'the Talk twin ships in the HUD form');
  const x0 = menu ? Math.max(talk.x, menu.x + menu.w) : talk.x;
  return { x: Math.floor((x0 + talk.x + talk.w) / 2), y: talk.y + (talk.h >> 1) };
}

/** PG6-31 Form-36 tutorial overlay pauses Talent clocks until dismissed by tap (the
 *  rop6-ing-cases shape): whenever the page publishes a tutorial (`rop6Tutorial`, e.g.
 *  `talent:15` over the state-6 talk), tap the design centre and wait until it clears. */
async function dismissTutorialIfShown(page, ds, input = 'touch', settleMs = 50) {
  return dismissReadyTutorial(
    ds,
    async () => (await oracle(page)).ds,
    () => tapDesign(page, 640, 384, input, settleMs),
    (fn, ms, msg) => poll(page, fn, ms, msg),
  );
}

/** Drain print-window text by touch until `until(o)` with no text wait up
 *  (never taps while the field is idle — that would be a field tap). */
async function drainText(page, until, budget, describe) {
  let o = await oracle(page);
  for (let i = 0; i < budget; i += 1) {
    o = await oracle(page);
    assert.equal(o.ds.rop6State, 'play', `${describe}: the walk stays in play (${o.ds.rop6State}:${o.ds.rop6Play || ''})`);
    assert.ok(String(o.ds.rop6Play || '').indexOf('refused:') !== 0, `${describe}: no named stop (${o.ds.rop6Play}; block ${o.ds.rop6Block})`);
    const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.indexOf('qte') >= 0 || waits.indexOf('minigame') >= 0) throw new Error(`${describe}: an unplanned ${waits.join('+')} park at block ${o.ds.rop6Block} (no verdict is ever harness-won)`);
    if (waits.indexOf('text') < 0 && until(o)) return o;
    if (waits.indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
    else await page.waitForTimeout(200);
  }
  throw new Error(`${describe}: budget spent (block=${o.ds.rop6Block} waits=${o.ds.rop6Waits} play=${o.ds.rop6Play} save=${o.ds.rop6Save})`);
}

/** The first open answer pair, whatever the question: read the published line
 *  + panel rects, tap the named panel, wait for the pair to close. Returns
 *  the press record (the leg it fired proves the session plays). */
async function pressFirstOpen(page, name, timeoutMs) {
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > timeoutMs) throw new Error('no open pair within ' + timeoutMs + ' ms');
    const o = await oracle(page);
    assert.equal(o.ds.rop6State, 'play', `the walk stays in play (${o.ds.rop6State}:${o.ds.rop6Play || ''})`);
    if (await dismissTutorialIfShown(page, o.ds)) continue; // PG6-31: the Form-36 overlay pauses the Talent clocks
    const tl = o.ds.rop6TalentLive ? JSON.parse(o.ds.rop6TalentLive) : null;
    const hits = parseHits(o.ds.rop6TalentHits);
    if (hits.length === 2 && tl && tl.sel && tl.sel.ph === 'open') {
      const line = o.ds.rop6TalentLine || '';
      const cell = hits.find((h) => h.name === name);
      assert.ok(cell, `the ${name} panel is published (${o.ds.rop6TalentHits})`);
      await tapDesign(page, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), 'touch', 250);
      const a = await oracle(page);
      const leg = a.ds.rop6TalentTap || '';
      assert.ok(leg.indexOf(':pressed') > 0, `the ${name} panel press lands (${leg})`);
      await poll(page, async () => {
        let v = await oracle(page);
        if (await dismissTutorialIfShown(page, v.ds)) v = await oracle(page);
        return !v.ds.rop6TalentHits ? { ok: true, value: v } : { ok: false, detail: 'pair still open' };
      }, 60000, 'the pair closes after the press');
      // The leg fires after the pair outro and chases at the next tick: wait
      // for the verdict in the cross path (TL reads it the same way).
      const g = await poll(page, async () => {
        let v = await oracle(page);
        if (await dismissTutorialIfShown(page, v.ds)) v = await oracle(page);
        return String(v.ds.rop6Cross || '').indexOf('verdict:talent:') >= 0 ? { ok: true, value: v } : { ok: false, detail: `cross=${v.ds.rop6Cross || '-'} waits=${v.ds.rop6Waits || '-'}` };
      }, 60000, 'the press fires its verdict leg');
      return { line, leg, cross: String(g.ds.rop6Cross || '') };
    }
    const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
    else await page.waitForTimeout(200);
  }
}

const rop6TlcMap26ContinueReenters = {
  id: 'rop6-tlc-map26-continue-reenters',
  title: 'TLC1: Continue of a map-26 save fires band 26000 (device lane, never the saved position), replays the 26002 intro, and the interrogation re-opens by a real Talk-tap (26008 -> 26350 -> 26351) whose first question answers by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tlc', 'talent', 'save', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
    await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, tlcSave(26, 26002));
    const s = await hubContinue(page, baseUrl, '');
    assert.equal(s.ds.rop6ResumeLane, 'device:26:26000->26000:map-first-band', `the device lane fired the saved map's band (${s.ds.rop6ResumeLane})`);
    assert.equal(s.ds.rop6Swap, '26:26000', `ShowField showed map 26 (${s.ds.rop6Swap})`);
    // the 26002 intro by touch (fresh flags take the else leg; its @25 op114 re-saves {1015:1}).
    // NOTE: 26000 calls 26002 via op3 (script-internal), so the port position stays the chain head 26000.
    const intro = await drainText(page, (o) => String(o.ds.rop6Save || '') === 'saved:26000' && String(o.ds.rop6Play || '').indexOf('done:') === 0 && !String(o.ds.rop6Waits || ''), 200, 'the 26002 intro');
    assert.ok(String(intro.ds.rop6Cross || '').split('>').indexOf('map-first-band:26000') === 0, `the band fired first (${intro.ds.rop6Cross})`);
    // the field is idle on map 26: a real Talk-tap starts the interrogation
    await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
    const tp = await talkTwinPoint();
    await tapDesign(page, tp.x, tp.y, 'touch', 600);
    const a = await oracle(page);
    assert.ok(String(a.ds.rop6Fire || '').indexOf('tap:') === 0, `the frontier took the tap (${a.ds.rop6Fire})`);
    assert.ok(String(a.ds.rop6HudHits || '').indexOf('_pnlTTalk') >= 0, `the Talk twin was live (${a.ds.rop6HudHits})`);
    const t = await poll(page, async () => {
      const v = await oracle(page);
      const tl = v.ds.rop6TalentLive ? JSON.parse(v.ds.rop6TalentLive) : null;
      if (tl && tl.card && tl.card.indexOf('start') === 0) return { ok: true, value: { v, tl } };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `cross=${v.ds.rop6Cross} waits=${v.ds.rop6Waits} talent=${v.ds.rop6TalentLive || '-'}` };
    }, 300000, 'the Talk tap starts the interrogation');
    assert.ok(String(t.v.ds.rop6Cross || '').indexOf('menu-fire:2:26008') >= 0, `IngameClose mode 2 fired the mission code (${t.v.ds.rop6Cross})`);
    const first = await pressFirstOpen(page, 'LIE', 300000);
    assert.ok(first.line.indexOf('네가 여기 온 이유, 알고 있지?') >= 0, `Q1 is on the talk box (${first.line})`);
    assert.ok(first.leg.indexOf('lie:pressed') === 0, `the LIE press lands (${first.leg})`);
    assert.ok(first.cross.indexOf('verdict:talent:') >= 0, `the press fired its leg (${first.cross.split('>').slice(-4).join('>')})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [26], endings: [], features: ['rop6-tlc-map26-continue-reenters'] },
      lane: s.ds.rop6ResumeLane, swap: s.ds.rop6Swap, fire: intro.ds.rop6Fire, q1: first.line, leg: first.leg,
    };
  },
};

const rop6TlcMap8InsideSaveContinuesBand = {
  id: 'rop6-tlc-map8-inside-save-continues-band',
  title: 'TLC1: the save the map-8 wrong path writes inside the interrogation (8356 op116, fired from 8398, previous D position 8350) carries the stored Map leg {8,-1} (TLC-F1); its Continue fires band 8000 (device lane — never 8398, never the named stop) and replays to a live map-8 field whose exit answers by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tlc', 'talent', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1500000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterTalentWithLeg(page, baseUrl, 8350, 8000, 8);
    // the wrong path by touch until the bad end's op116 autosave lands
    let presses = 0;
    const t0 = Date.now();
    for (;;) {
      if (Date.now() - t0 > 780000) throw new Error('the bad-end save never landed');
      const o = await oracle(page);
      assert.equal(o.ds.rop6State, 'play', 'the walk stays in play');
      if (await dismissTutorialIfShown(page, o.ds)) continue; // PG6-31: the Form-36 overlay pauses the Talent clocks (and the save it heads to)
      if (String(o.ds.rop6Save || '') === 'saved:8398') break;
      const tl = o.ds.rop6TalentLive ? JSON.parse(o.ds.rop6TalentLive) : null;
      const hits = parseHits(o.ds.rop6TalentHits);
      const line = o.ds.rop6TalentLine || '';
      if (hits.length === 2 && tl && tl.sel && tl.sel.ph === 'open') {
        const row = KEY_WRONG_8.find(([q]) => line.indexOf(q) >= 0);
        if (!row) { await page.waitForTimeout(250); continue; }
        const cell = hits.find((h) => h.name === row[1]);
        await tapDesign(page, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), 'touch', 250);
        presses += 1;
        await poll(page, async () => {
          let v = await oracle(page);
          if (await dismissTutorialIfShown(page, v.ds)) v = await oracle(page);
          return !v.ds.rop6TalentHits ? { ok: true, value: v } : { ok: false, detail: 'pair still open' };
        }, 60000, 'the pair closes after the press');
        continue;
      }
      if (String(o.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      else await page.waitForTimeout(200);
    }
    assert.equal(presses, 6, `six answers before the bad end (${presses})`);
    // OBSERVATION: the Map leg the op116 carried, read back through the repo's reader
    const leg = await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      const { map, vm } = m.readRoP6Save(localStorage);
      return { map, pos: vm && vm.length ? JSON.parse(new TextDecoder().decode(vm)) : null };
    });
    assert.deepEqual(leg.map, { id: 8, sub: -1 }, `the in-session op116 carried the STORED leg (F1: ${JSON.stringify(leg.map)})`);
    assert.deepEqual(leg.pos, { block: 8350, frame: 0 }, 'Save(2) leaves the last D position intact');
    // the production Continue: reload with no ?block / ?offset, hub Continue by touch
    const s = await hubContinue(page, baseUrl, '');
    assert.equal(s.ds.rop6ResumeLane, 'device:8:8000->8000:map-first-band', `the device lane fired the map band (${s.ds.rop6ResumeLane})`);
    assert.equal(s.ds.rop6Swap, '8:8000', `ShowField showed map 8 (${s.ds.rop6Swap})`);
    // the 8002 scene by touch (fresh flags take the else leg) to a live field.
    // NOTE: 8000 calls 8002 via op3 (script-internal), so the port position stays the chain head 8000.
    const scene = await drainText(page, (o) => String(o.ds.rop6Save || '') === 'saved:8000' && String(o.ds.rop6Play || '').indexOf('done:') === 0 && !String(o.ds.rop6Waits || ''), 300, 'the 8002 scene');
    assert.ok(String(scene.ds.rop6Cross || '').split('>').indexOf('map-first-band:8000') === 0, `the band fired first (${scene.ds.rop6Cross})`);
    // uid5 (map 8 slm) is published on the first field tap. A restored camera
    // can already be off the origin. Tap the center of the visible intersection.
    const cam = /^(\d+),(\d+)$/.exec(scene.ds.rop6FieldCam || '');
    assert.ok(cam, `map 8 camera before the exit tap (${scene.ds.rop6FieldCam})`);
    const [, cx, cy] = cam.map(Number);
    const midpoint = (start, size, limit) => {
      const lo = Math.max(0, start);
      const hi = Math.min(limit, start + size);
      assert.ok(lo < hi, `the exit is visible at ${cx},${cy}`);
      return Math.floor((lo + hi) / 2);
    };
    const x = midpoint(1125 - cx, 407, 1280);
    const y = midpoint(16 - cy, 720, 768);
    await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
    await tapDesign(page, x, y, 'touch', 500);
    const g = await oracle(page);
    assert.equal(String(g.ds.rop6Fire || ''), 'tap:field:8050', `the exit tap fired 8050 (${g.ds.rop6Fire})`);
    const exit = parseHits(g.ds.rop6FieldHits || '').find((h) => h.name === 'uid5');
    assert.ok(exit && exit.w > 0, `the exit rect is live on the map-8 field (${g.ds.rop6FieldHits || '-'})`);
    assert.ok(x + cx >= exit.x && x + cx < exit.x + exit.w && y + cy >= exit.y && y + cy < exit.y + exit.h,
      `the tap at ${x},${y} with camera ${cx},${cy} hits the published exit`);
    const h = await drainText(page, (o) => String(o.ds.rop6Play || '').indexOf('done:') === 0 && !String(o.ds.rop6Waits || ''), 120, 'the exit branch');
    assert.notEqual(String(h.ds.rop6Play || '').indexOf('refused:'), 0, `no named stop anywhere on the replay (${h.ds.rop6Play})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [8], endings: [], features: ['rop6-tlc-map8-inside-save-continues-band'] },
      presses, leg: JSON.stringify(leg.map), pos: JSON.stringify(leg.pos), lane: s.ds.rop6ResumeLane, swap: s.ds.rop6Swap, exitFire: g.ds.rop6Fire,
    };
  },
};

const rop6TlcMap98ContinueReentersDirect = {
  id: 'rop6-tlc-map98-continue-reenters-direct',
  title: 'TLC1: Continue of a map-98 save fires band 98000 and the band script calls the 98351 interrogation DIRECTLY (98002@154) — the title card opens and the first question answers by touch, with no field tap between Continue and the form',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tlc', 'talent', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1500000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
    await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, tlcSave(98, 98002));
    const s = await hubContinue(page, baseUrl, '');
    assert.equal(s.ds.rop6ResumeLane, 'device:98:98000->98000:map-first-band', `the device lane fired the saved map's band (${s.ds.rop6ResumeLane})`);
    assert.equal(s.ds.rop6Swap, '98:98000', `ShowField showed map 98 (${s.ds.rop6Swap})`);
    // the 98002 scene by touch until StartTalent opens the form (no field tap in between)
    const t = await poll(page, async () => {
      const v = await oracle(page);
      assert.ok(String(v.ds.rop6Play || '').indexOf('refused:') !== 0, `no named stop (${v.ds.rop6Play}; block ${v.ds.rop6Block})`);
      const tl = v.ds.rop6TalentLive ? JSON.parse(v.ds.rop6TalentLive) : null;
      if (tl && tl.card && tl.card.indexOf('start') === 0) return { ok: true, value: { v, tl } };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `cross=${v.ds.rop6Cross} waits=${v.ds.rop6Waits} block=${v.ds.rop6Block} talent=${v.ds.rop6TalentLive || '-'}` };
    }, 900000, 'the band script calls the interrogation directly');
    // The driver tapped TEXT only (a field-idle moment would stall the poll, not
    // advance it), so reaching the title card proves the band script called the
    // session directly — no field tap between Continue and the form.
    assert.ok(String(t.v.ds.rop6Cross || '').split('>').indexOf('map-first-band:98000') === 0, `the band fired first (${t.v.ds.rop6Cross})`);
    assert.equal(t.v.ds.rop6Save, 'saved:98000', 'the replayed 98002@1 op114 re-saved (chain head 98000) on map 98');
    const leg98 = await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      return m.readRoP6Save(localStorage).map;
    });
    assert.deepEqual(leg98, { id: 98, sub: -1 }, `the re-save carried the restored leg (${JSON.stringify(leg98)})`);
    const first = await pressFirstOpen(page, 'TRUE', 300000);
    assert.ok(first.cross.indexOf('verdict:talent:') >= 0, `the press fired its leg (${first.cross.split('>').slice(-4).join('>')})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [98], endings: [], features: ['rop6-tlc-map98-continue-reenters-direct'] },
      lane: s.ds.rop6ResumeLane, swap: s.ds.rop6Swap, fire: t.v.ds.rop6Fire, label: t.tl.label, q1: first.line, leg: first.leg,
    };
  },
};

const rop6TlcLifecycleTalentSkip = {
  id: 'rop6-tlc-lifecycle-talent-skip',
  title: 'TLC1: hiding the page mid-interrogation writes NOTHING (TLC-F2: the device suspend lane saves nothing — named skip rop6-life-talent-live); showing it resumes the live session, whose open question still answers by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tlc', 'talent', 'lifecycle'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
    await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, tlcSave(8, 8351));
    await hubContinue(page, baseUrl, '&block=8351&offset=8000');
    // to the first open pair (the form is live, no game save has landed)
    const q1 = await poll(page, async () => {
      let v = await oracle(page);
      if (await dismissTutorialIfShown(page, v.ds)) v = await oracle(page);
      const tl = v.ds.rop6TalentLive ? JSON.parse(v.ds.rop6TalentLive) : null;
      if (tl && tl.sel && tl.sel.ph === 'open') return { ok: true, value: { v, tl } };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `waits=${v.ds.rop6Waits} talent=${v.ds.rop6TalentLive || '-'} tut=${v.ds.rop6Tutorial || '-'}` };
    }, 300000, 'the first question opens');
    // rop6TalentLive publishes ONLY while the form lives (app.js rop6TlPublish
    // clears it otherwise), so the open pair IS the liveness proof.
    assert.ok(q1.v.ds.rop6TalentHits, `the pair is published for the finger (${q1.v.ds.rop6TalentHits})`);
    const before = await page.evaluate(() => localStorage.getItem('roomofprey6.save'));
    // hide (RB's visibility override: headless never reports hidden on its own)
    const hide = await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
      return { life: document.getElementById('game').dataset.rop6Life, store: localStorage.getItem('roomofprey6.save') };
    });
    assert.match(String(hide.life || ''), /^hidden:visibilitychange:rop6-life-talent-live:paused\d+$/, `the hide SKIPPED by name (F2: ${hide.life})`);
    assert.equal(hide.store, before, 'nothing was written while the form lived');
    // show: the live session resumes and the open question answers by touch
    const show = await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      return document.getElementById('game').dataset.rop6Life;
    });
    assert.match(String(show || ''), /^visible:visibilitychange:resumed\d+$/, `the show resumed (${show})`);
    const first = await pressFirstOpen(page, 'TRUE', 300000);
    assert.ok(first.leg.indexOf('true:pressed') === 0, `the open question still takes a press after the hide (${first.leg})`);
    assert.ok(first.cross.indexOf('verdict:talent:') >= 0, `the press fired its leg (${first.cross.split('>').slice(-4).join('>')})`);
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: { maps: [8], endings: [], features: ['rop6-tlc-lifecycle-talent-skip'] },
      life: hide.life, show, q1: first.line, leg: first.leg,
    };
  },
};

export const cases = [rop6TlcMap26ContinueReenters, rop6TlcMap8InsideSaveContinuesBand, rop6TlcMap98ContinueReentersDirect, rop6TlcLifecycleTalentSkip];
