/** RoP6 (회색도시 2) [p6-ID] browser case: a map id >= 313 loads ITS OWN field
 *  record in production. Isolated module (owns nothing shared):
 *    QA_HEADLESS_CASES=tests/headless/rop6-id-cases.mjs node scripts/qa-headless.mjs --filter rop6-id- --workers 1
 *
 *  The bug: slm.png child `1_<i>.bin` is file INDEX i and carries map id
 *  0.bin ids[i] (THEATER LoadFieldData @0x2057b0 keys it by ids[i] @0x2057d6);
 *  ids[i] = i + 1 from index 312, so the old `1_<id>.bin` fetch read the NEXT
 *  map for every id >= 313 and the ShowField moment fell to the stale band.
 *
 *  The route (production: ?game=6, NO ?inspect=1; every tap a real canvas
 *  gesture at design coords, every wait on the canvas-dataset oracle — ticks
 *  and states, never fixed milliseconds, so it holds at the rAF rate and at the
 *  guest 30 Hz rate):
 *   0. HARNESS-ONLY (named): the continue episode. Production's episode screen
 *      selects the save's continue episode ([GS+6]) and has NO episode-tab tap
 *      (the tab verb is the ?inspect shell's selectEpisode only — reported as a
 *      production gap), so a player reaches part 6's rows only with a part-6
 *      save. The case mints that save node-side through the engine's own lanes
 *      (createRoP6PlayLoop.startEpisode({epiNum:5}) = StartGame's [GS+6] write
 *      SetCurEpisodeIdx @0x15079c, serialised by save.js writeRoP6Save) and
 *      transplants it (the PP mint precedent). Nothing else is minted: every
 *      episode stays LOCKED until the console.
 *   1. title -> ScreenRate -> hub -> the episode twin (247,340);
 *   2. the shipped coupon entry to the bridge console (AddBtn 107,350 -> form
 *      37 -> the token field -> submit 1052,224 -> console) and `clear all`
 *      (the bridge's own unlock, console.js; the device design, not a harness
 *      win) -> close form 37 (178,131);
 *   3. episode 5's first listed row (SET_16 row 233, serial 81, block 1091 —
 *      census s6.2: first map 331) by a real tap on its Start twin;
 *   4. the loop fires 1091 -> ChangeMap(331) -> the residency lane resolves id
 *      331 to 1_330.bin -> the ShowField moment swaps to map 331, band 331000.
 *  Asserts: the published resolution `331@1_330.bin:331` (the loaded record's
 *  uid u16@+0x0e == the map id), rop6Swap 331:331000, the resident tag, the
 *  cross path shows map-first:331000 and NO stale show-field leg, the frontier
 *  hub 322 went resident as +322:322000 (was x322), zero page errors.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openEpisodeList } from './lib/rop6-touch.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const DESKTOP = { viewport: { width: 1280, height: 800 } };

async function installAssets6Shim(page) {
  await page.route((url) => url.pathname.startsWith('/assets6/'), async (route) => {
    const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '').split('?')[0];
    if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
    const full = path.join(A6, rel);
    if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      return route.continue();
    }
    let contentType = 'application/octet-stream';
    if (full.endsWith('.json')) contentType = 'application/json; charset=utf-8';
    else if (full.endsWith('.mp3')) contentType = 'audio/mpeg';
    return route.fulfill({ status: 200, contentType, body });
  });
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    const sh = document.getElementById('rop6-shell');
    return { ds: d, cw: canvas ? canvas.width : null, ch: canvas ? canvas.height : null, shellDisplay: sh ? getComputedStyle(sh).display : null };
  });
}

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await page.waitForTimeout(150);
  }
}

/** A design-space (1280x768) canvas gesture: asserts the point is the canvas.
 *  The inverse of the app's own rop6ToDesign (CSS px * 1280 / the CSS size it
 *  maps — [p6-INT2] DP PH-15: the backing is css x min(dpr, 2), so canvas.width
 *  is no longer the CSS width on this 3x phone profile). */
async function tapDesign(page, dx, dy, input) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280; // [p6-INT2] was c.width (the backing)
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  return m;
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

/** HARNESS-ONLY (see the header, step 0): the envelope of a store whose [GS+6]
 *  continue episode is 5, written by the engine's own lanes; plus the device's
 *  episode-5 mission order (SET_16 type-0 rows with epi s32@+0xc == 5, sorted
 *  by MainMissionCompare's key s16@+0x10 @0x18681c) for the Start-twin slot. */
async function mintPart6Save() {
  const bootMod = await import('../../src/packs/rop6/host/boot.js');
  const saveMod = await import('../../src/packs/rop6/core/save.js');
  const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const surface = { width: 1280, height: 768 };
  const boot = await bootMod.createRoP6Boot({ fetchJson, fetchBytes, surface });
  const loop = bootMod.createRoP6PlayLoop({ boot, tables: boot.tables, surface });
  loop.startEpisode({ epiNum: 5 });
  assert.equal(loop.gameSwitch().epiNum, 5, 'the StartGame lane stored [GS+6] = 5');
  const kv = new Map();
  saveMod.writeRoP6Save({ setItem: (k, v) => kv.set(k, v) }, loop.gameSwitch(), new Uint8Array(0));
  const s16 = boot.tables.sheets.SET_16;
  const dv = new DataView(s16.rows.buffer, s16.rows.byteOffset, s16.rows.byteLength);
  const rows = [];
  for (let r = 0; r < s16.count; r += 1) {
    const o = r * s16.stride;
    if (s16.rows[o + 4] === 0 && dv.getInt32(o + 12, true) === 5) rows.push({ goalIdx: r, serial: dv.getInt16(o + 16, true), block: dv.getInt32(o + 8, true) });
  }
  rows.sort((a, b) => a.serial - b.serial);
  return { save: kv.get('roomofprey6.save'), epi5: rows };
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
    if (mount.refusal) throw new Error(`screenrate-mount:${mount.refusal}`);
    const byName = {};
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
    return byName;
  });
}

/** The Start twin rect of mission slot `slot` in an `n`-row list at scroll 0
 *  (screens.js — GetDrawItemIndex @0x19cd58 + the blob twin offsets). */
async function startTwin(page, slot, n) {
  return page.evaluate(async ([s, count]) => {
    const scr = await import('/src/packs/rop6/ui/screens.js');
    const sc = scr.rop6MissionScroll(count, 0);
    return scr.rop6MissionTwinRect(scr.rop6MissionRowRect(s, sc), 'start');
  }, [slot, n]);
}

async function runMap331(ctx, input) {
  const { page, baseUrl } = ctx;
  const base = String(baseUrl).replace(/\/+$/, '');
  await installAssets6Shim(page);
  const errs = collectErrors(page);
  const mint = await mintPart6Save();
  const slot = mint.epi5.findIndex((r) => r.goalIdx === 233);
  assert.deepEqual(mint.epi5.slice(0, 2).map((r) => [r.goalIdx, r.serial, r.block]), [[233, 81, 1091], [253, 82, 1092]], 'episode 5 lists row 233 (serial 81, block 1091) first');
  ctx.record({ case: `rop6-id-map331-${input === 'touch' ? 'phone' : 'desktop'}`, harnessOnly: 'part-6 continue save minted node-side ([GS+6]=5 via startEpisode; no other state)', epi5: mint.epi5.map((r) => r.goalIdx) });
  // --- production boot with the transplanted save
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch { /* private mode */ } }, mint.save);
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  const b0 = await poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const ok = s.ds.rop6State === 'refused' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 180000, 'production boot settles');
  assert.notEqual(b0.ds.rop6State, 'refused', `game-6 boots (${b0.ds.rop6Refusal})`);
  assert.equal(b0.shellDisplay, 'none', 'production: the debug shell is hidden');
  assert.match(String(b0.ds.rop6ResumeEpi), /^5:/, `the transplanted save carries continue episode 5 (${b0.ds.rop6ResumeEpi})`);
  // --- 1. title -> (ScreenRate) -> hub -> episode screen
  await tapDesign(page, 640, 384, input);
  const leg = await poll(page, async () => {
    const s = await oracle(page);
    if (s.ds.rop6State === 'screenrate') return { ok: true, value: 'screenrate' };
    if (s.ds.rop6State === 'mainmenu' && /^hub:/.test(String(s.ds.rop6Mainmenu || ''))) return { ok: true, value: 'hub' };
    return { ok: false, detail: `state=${s.ds.rop6State} hub=${s.ds.rop6Mainmenu || '-'}` };
  }, 60000, 'the title tap ran StateCheck');
  if (leg === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input);
    await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6Fire === 'tap:screenrate:screenrate-select' ? { ok: true, value: s } : { ok: false, detail: `fire=${s.ds.rop6Fire}` };
    }, 30000, 'ScreenRate type-1 selected');
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input);
  }
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'mainmenu' && /^hub:/.test(String(s.ds.rop6Mainmenu || '')) ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} hub=${s.ds.rop6Mainmenu || '-'}` };
  }, 60000, 'the hub mounted');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 247, 340, input);
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6State === 'episode' && s.ds.rop6EpisodeReady === 'forms:28,25' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} ready=${s.ds.rop6EpisodeReady || '-'}` };
  }, 60000, 'the episode screen entered with forms 28 + 25 parsed');
  await dismissEntryGuide(page, 'episode', { pointer: input });
  // --- 2. the coupon entry -> console -> clear all (real taps + the real DOM fields)
  // The AddBtn twin: one tap, then wait on the oracle; a re-tap happens only
  // while the form-28 strip / form 37 are still streaming in (the tap then
  // falls through harmlessly, fire record says so).
  let recommend = null;
  for (let attempt = 0; attempt < 12 && !recommend; attempt += 1) {
    await tapDesign(page, 107, 350, input);
    try {
      recommend = await poll(page, async () => {
        const s = await oracle(page);
        return s.ds.rop6Coupon === 'recommend:shown' ? { ok: true, value: s } : { ok: false, detail: `coupon=${s.ds.rop6Coupon || '-'} fire=${s.ds.rop6Fire || '-'}` };
      }, 5000, 'AddBtn opened form 37');
    } catch (err) {
      ctx.record({ case: `rop6-id-map331-${input === 'touch' ? 'phone' : 'desktop'}`, addBtnRetry: attempt, why: String(err.message).slice(0, 160) });
    }
  }
  assert.ok(recommend, 'AddBtn opened form 37 (the coupon Recommend form)');
  await tapDesign(page, 741, 224, input);
  await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('#rop6-eb-field').click();
  await page.keyboard.type('TOKEN9');
  await tapDesign(page, 1052, 224, input);
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Console === 'open' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console || '-'} tap=${s.ds.rop6CouponTap || '-'}` };
  }, 60000, 'the submit opened the bridge console');
  await page.locator('#rop6-eb-cmd').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('#rop6-eb-cmd').fill('clear all');
  await page.keyboard.press('Enter');
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Console === 'closed:RESTART' ? { ok: true, value: s } : { ok: false, detail: `console=${s.ds.rop6Console || '-'} out=${s.ds.rop6ConsoleOut || '-'}` };
  }, 60000, 'clear all ran the applier');
  await tapDesign(page, 178, 131, input);
  await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Coupon === 'closed:close-twin' ? { ok: true, value: s } : { ok: false, detail: `coupon=${s.ds.rop6Coupon || '-'}` };
  }, 60000, 'the close twin dismissed form 37');
  // --- 3. episode 5's row 233 Start twin
  await openEpisodeList(page, (x, y) => tapDesign(page, x, y, input));
  const twin = await startTwin(page, slot, mint.epi5.length);
  await tapDesign(page, twin.x + (twin.w >> 1), twin.y + (twin.h >> 1), input);
  const started = await poll(page, async () => {
    const s = await oracle(page);
    return /^tap:episode:row:/.test(String(s.ds.rop6Fire || '')) ? { ok: true, value: s } : { ok: false, detail: `fire=${s.ds.rop6Fire || '-'} state=${s.ds.rop6State}` };
  }, 60000, 'the Start twin tap reached the mission-row verb');
  assert.equal(started.ds.rop6Fire, 'tap:episode:row:started:233', `the Start twin started row 233 (${started.ds.rop6Fire}; listed ${started.ds.rop6EpisodeListed || '-'})`);
  // --- 4. 1091 -> ChangeMap(331) -> the resolved record -> the ShowField swap
  const shown = await poll(page, async () => {
    const s = await oracle(page);
    return s.ds.rop6Swap === '331:331000' ? { ok: true, value: s } : { ok: false, detail: `swap=${s.ds.rop6Swap || '-'} block=${s.ds.rop6Block || '-'} resident=${String(s.ds.rop6Resident || '-').slice(-60)} cross=${String(s.ds.rop6Cross || '-').slice(-80)}` };
  }, 120000, 'map 331 shows with its own band 331000');
  const files = String(shown.ds.rop6SlmFiles || '').split('|').filter(Boolean);
  const r331 = files.find((f) => f.startsWith('331@'));
  assert.equal(r331, '331@1_330.bin:331', `the loaded record for map 331 is 1_330.bin and its uid u16@+0x0e is 331 (resolutions: ${files.join(' ')})`);
  for (const f of files) {
    const m = /^(\d+)@1_(\d+)\.bin:(-?\d+)$/.exec(f);
    assert.ok(m, `resolution record shape ${f}`);
    assert.equal(Number(m[3]), Number(m[1]), `every fetched record carries its map id as uid (${f})`);
  }
  const resident = String(shown.ds.rop6Resident || '');
  assert.ok(resident.includes('+331:331000'), `map 331 went resident with band 331000 (${resident})`);
  assert.ok(!/x331(?!\d)/.test(resident), `map 331 never refused (${resident})`);
  assert.ok(resident.includes('+322:322000'), `the frontier hub 322 (SET_15 epi 5) went resident as itself (${resident})`);
  const cross = String(shown.ds.rop6Cross || '');
  assert.ok(/map-first-slot:1091/.test(cross) && /map-first:331000/.test(cross), `1091 then the map-331 band head (${cross})`);
  assert.ok(!/show-field:/.test(cross), `no stale record-less ShowField leg (${cross})`);
  assert.deepEqual(errs, [], 'zero page errors');
  ctx.record({ case: `rop6-id-map331-${input === 'touch' ? 'phone' : 'desktop'}`, swap: shown.ds.rop6Swap, file: r331, resident: resident.slice(0, 200), cross: cross.slice(0, 200), block: shown.ds.rop6Block });
  return { coverage: { maps: [331], endings: [], features: [`rop6-id-map331-${input === 'touch' ? 'phone' : 'desktop'}`] }, swap: shown.ds.rop6Swap, file: r331 };
}

export const cases = [
  {
    id: 'rop6-id-map331-desktop',
    title: 'P6-ID production (mouse): console clear all + episode 5 row 233 Start -> 1091 -> map 331 loads 1_330.bin (uid 331 == map id), band 331000, no stale leg',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'id', 'field', 'production'],
    contextOptions: { ...DESKTOP },
    timeoutMs: 420000,
    run: (ctx) => runMap331(ctx, 'mouse'),
  },
  {
    id: 'rop6-id-map331-phone',
    title: 'P6-ID production (touch, 390x844): console clear all + episode 5 row 233 Start -> 1091 -> map 331 loads 1_330.bin (uid 331 == map id), band 331000, no stale leg',
    layer: 'browser-live',
    tags: ['rop6', 'game6', 'id', 'field', 'production', 'mobile', 'touch'],
    contextOptions: { ...PHONE },
    timeoutMs: 420000,
    run: (ctx) => runMap331(ctx, 'touch'),
  },
];
