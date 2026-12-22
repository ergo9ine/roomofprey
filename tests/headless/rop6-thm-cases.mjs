/** RoP6 (grey-city 2) [P6-THM] theater touch: theater mode playable by touch.
 *
 *  Isolated case module (THM owns):
 *    QA_HEADLESS_CASES=tests/headless/rop6-thm-cases.mjs node scripts/qa-headless.mjs --filter rop6-thm- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect): canvas touches on a Pixel-7
 *  portrait profile + the DOM keyboard mirror (#rop6-thm-field, the EP/SW
 *  precedent for typed input). ZERO shell verbs: every transition below is
 *  a canvas tap (or Enter/Escape in the DOM field). Per-form cells come
 *  from the published oracle (rop6TheaterHits/Rows, THM1 S2), never from
 *  node-side raw geometry (the SW walk's artifact).
 *
 *  Each case prints ONE line per form via ctx.record({ thm: <line> }):
 *    THM <formId> <name>: reach=<y/n> open=<y/n> ctrls=<hit>/<tried> back=<y/n/->
 *      ink=<n> | <note|REFUSED:name>
 *  Forms 52/53 are server-fed and offline-dead (THM1 S1d): the walk asserts
 *  the empty-list miss and records named REFUSED lines — never a silent
 *  pass, never a win. BG picked by touch in the ParamSelecter (56), Talk tab 3
 *  (close window, ci 6) by touch.
 *
 *  Record: .analysis/rop6/audit/THM1-theater-touch.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

// [p6-TK] guest ticks at fixed 30 fps: settles cover 2x the old ms.
const TK_SLOW = 2;

async function installAssets6Shim(page) {
  await page.route(
    (url) => url.pathname.startsWith('/assets6/'),
    async (route) => {
      const rel = decodeURIComponent(route.request().url().split('/assets6/')[1] ?? '');
      if (!rel || rel.includes('..') || rel.includes('\0')) return route.abort('failed');
      const full = path.join(A6, rel);
      if (!full.startsWith(`${A6}${path.sep}`)) return route.abort('failed');
      let body;
      try {
        body = fs.readFileSync(full);
      } catch {
        return route.continue();
      }
      return route.fulfill({ status: 200, contentType: 'application/octet-stream', body });
    },
  );
}

async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    return { ds: d };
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

/** Design-space tap through the real gesture path (CSS-rect map, [p6-DP] PH-15). */
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  if (assertTop) assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  if (input === 'touch') await page.touchscreen.tap(m.x, m.y);
  else { await page.mouse.move(m.x, m.y); await page.mouse.down(); await page.mouse.up(); }
  await page.waitForTimeout((settleMs || 350) * TK_SLOW);
  return m;
}

async function bootFresh(page, base, query) {
  await page.goto(`${base}/?game=6${query || ''}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles');
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

async function inkInDesignRect(page, dx, dy, dw, dh) {
  return page.evaluate(([lx, ly, lw, lh]) => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const sx = canvas.width / 1280;
    const sy = canvas.height / 768;
    const x0 = Math.max(0, Math.floor(lx * sx));
    const y0 = Math.max(0, Math.floor(ly * sy));
    const x1 = Math.min(canvas.width, Math.ceil((lx + lw) * sx));
    const y1 = Math.min(canvas.height, Math.ceil((ly + lh) * sy));
    if (x1 <= x0 || y1 <= y0) return -1;
    const data = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data;
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) if (data[i] + data[i + 1] + data[i + 2] > 30) lit += 1;
    return lit;
  }, [dx, dy, dw, dh]);
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const centre = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });

/** Node-side mount of a shipped gameui form blob (observation of data, like EP's screenRateCells). */
async function formCells(formId, modPath, mountFn) {
  const mod = await import(new URL(`../../src/packs/rop6/ui/${modPath}`, import.meta.url).href);
  const form = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${formId - 1}.bin`)));
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const mount = mod[mountFn](form, info, {});
  if (mount.refusal) throw new Error(`form${formId}-mount:${mount.refusal}`);
  const byName = {};
  if (mount.byName instanceof Map) {
    for (const [nm, el] of mount.byName) byName[nm] = el.rect;
  } else if (Array.isArray(mount.elements)) {
    for (const el of mount.elements) if (el.name && el.rect) byName[el.name] = el.rect;
  } else {
    throw new Error(`form${formId}-mount-shape`);
  }
  return byName;
}

/** [P6-G05] Seed episode 0 cleared on the boot gameSwitch before hub entry,
 *  exactly as rop6-cases.mjs `desktop/rop6-tm-author-play` does: the hub's
 *  MainMenu gate reads T5 theatre_onoff, so the offline lobby/status carry
 *  (episode_cleared=1,0,...) sets mistCount > 0 and shows the anchored twin
 *  m_pnlTouch_MistTheaterBtn that enterTheater taps. */
async function seedOfflineClearedEpisode(page) {
  await page.evaluate(() => {
    const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
    if (gs) {
      const cleared64 = [1, ...new Array(63).fill(0)].join(',');
      gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
    }
  });
}

async function driveToHub(page, base, input) {
  await bootFresh(page, base, '');
  await seedOfflineClearedEpisode(page);
  await tapDesign(page, 640, 384, input, 700);
  const s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await formCells(31, 'screen-rate.js', 'mountRoP6ScreenRate');
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
    return poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'hub mounts after Decision');
  }
  return s;
}

function hubRestored(s) {
  return s.ds.rop6State === 'mainmenu' && (s.ds.rop6MainmenuScreen === '' || s.ds.rop6MainmenuScreen == null);
}

function makeLines(ctx) {
  const lines = [];
  const say = (line) => { lines.push(line); ctx.record({ thm: line }); };
  return { lines, say };
}

// ---------------------------------------------------------- THM helpers

const THEATER_TWIN = { x: 979, y: 445 }; // hub twin (SW HUB.theater); [p6-INT7] the VPF1 ANCHORED theater twin (704,396,551,99) centre

/** Parse `screen:<id>[+<popup>]:<intent>`. */
function thmScreen(ds) {
  const m = /^screen:([^:]+):(.*)$/.exec(String(ds.rop6Theater || ''));
  if (!m) return { id: '', popup: '', intent: '' };
  const [id, popup] = String(m[1]).split('+');
  return { id, popup: popup || '', intent: m[2] || '' };
}

async function thmHits(page) {
  const s = await oracle(page);
  return new Map(parseHits(s.ds.rop6TheaterHits).map((h) => [h.name, h]));
}

async function thmRows(page) {
  const s = await oracle(page);
  return parseHits(s.ds.rop6TheaterRows).map((r) => ({ key: r.name, x: r.x, y: r.y, w: r.w, h: r.h }));
}

/** Tap a published cell by exact name; fails when the cell is unpublished. */
async function tapCell(page, input, name, settleMs = 350) {
  const hits = await thmHits(page);
  const h = hits.get(name);
  assert.ok(h, `oracle publishes ${name}`);
  const c = centre(h);
  await tapDesign(page, c.x, c.y, input, settleMs);
  return oracle(page);
}

/** Type into the DOM keyboard mirror + Enter (the device dismiss leg). */
async function thmType(page, value, settleMs = 350) {
  const shown = await page.evaluate(() => document.getElementById('game').dataset.rop6TheaterInput || '');
  assert.ok(shown.startsWith('shown:'), `keyboard is shown (rop6TheaterInput=${shown || '-'})`);
  await page.fill('#rop6-thm-field', value);
  await page.keyboard.press('Enter');
  await page.waitForTimeout((settleMs || 350) * TK_SLOW);
  return oracle(page);
}

async function enterTheater(page, base, input) {
  let s = await oracle(page);
  if (!hubRestored(s)) s = await driveToHub(page, base, input);
  assert.ok(hubRestored(await oracle(page)), 'resync reaches the hub');
  // Patient loop (the SW entry pattern): the hub arms its twins lazily.
  for (let i = 0; i < 20; i += 1) {
    await tapDesign(page, THEATER_TWIN.x, THEATER_TWIN.y, input, 400);
    const v = await oracle(page);
    if ((v.ds.rop6MainmenuScreen || '').indexOf('theater:') === 0 && /^screen:43/.test(String(v.ds.rop6Theater || ''))) return v;
    await page.waitForTimeout(1500);
  }
  const t = await oracle(page);
  assert.ok(/^screen:43/.test(String(t.ds.rop6Theater || '')), `theater opens on form 43 (got ${t.ds.rop6Theater || '-'})`);
  return t;
}

/** Step play until the screen leaves 'play' (won only by the taps). The
 *  play-end tap carries no events (it clears the dataset), so mid-play
 *  event datasets are collected and returned for the proof. */
async function stepPlay(page, input, maxTaps = 12) {
  let taps = 0;
  let last = '';
  const heard = [];
  for (;;) {
    const s = await oracle(page);
    const cur = thmScreen(s.ds);
    last = `${cur.id}:${cur.intent}`;
    if (cur.id !== 'play') return { taps, end: last, heard };
    const pre = String(s.ds.rop6TheaterPlay || '');
    if (pre && !heard.includes(pre)) heard.push(pre);
    if (taps >= maxTaps) throw new Error(`play does not end in ${maxTaps} taps (at ${last})`);
    await tapDesign(page, 640, 384, input, 300);
    taps += 1;
    const ev = String((await oracle(page)).ds.rop6TheaterPlay || '');
    if (ev && !heard.includes(ev)) heard.push(ev);
  }
}

// ---------------------------------------------------------- case: tabs

const rop6ThmTabs = {
  id: 'rop6-thm-tabs',
  title: 'THM: theater opens by twin tap; tabs 44-47 answer by touch; per-form oracle + ink; exit by touch',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'thm'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    const input = 'touch';
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    await enterTheater(page, base, input);
    // Form 43: oracle publishes the shifted tab bar (SceneBtn y=658).
    let hits = await thmHits(page);
    const scene = hits.get('m_pnlBottomBar_Touch_SceneBtn');
    assert.ok(scene && scene.y === 658 && scene.h === 93, `43 oracle docks the tab bar (got ${scene ? `${scene.y},${scene.h}` : 'missing'})`);
    const ink43 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 43 story: reach=y open=y ctrls=1/1 back=- ink=${ink43} | oracle cells=${hits.size} rows=${(await thmRows(page)).length}`);
    // Tabs 44-47 + back, by canvas touch on published cells.
    const legs = [
      ['m_pnlBottomBar_Touch_SceneBtn', '44', 'scene'],
      ['m_pnlBottomBar_Touch_StorageBtn', '45', 'storage'],
      ['m_pnlBottomBar_Touch_BoardBtn', '46', 'board'],
      ['m_pnlBottomBar_Touch_OtherBtn', '47', 'other'],
      ['m_pnlBottomBar_Touch_StartBtn', '43', 'story'],
    ];
    for (const [cell, want, nm] of legs) {
      const s = await tapCell(page, input, cell);
      const cur = thmScreen(s.ds);
      assert.equal(cur.id, want, `tab ${cell} opens form ${want}`);
      assert.equal(cur.intent, 'theater-tab', `tab ${cell} intent`);
      const hc = await thmHits(page);
      const ink = await inkInDesignRect(page, 0, 0, 1280, 768);
      say(`THM ${want} ${nm}: reach=y open=y ctrls=1/1 back=- ink=${ink} | via ${cell} cells=${hc.size}`);
    }
    // Each Form 47 link opens a hub child. Close it by touch and verify the
    // actual return target before exercising the next link.
    await tapCell(page, input, 'm_pnlBottomBar_Touch_OtherBtn');
    const linkLegs = [
      ['m_pnlTouch_PointShopBtn', 'theater-pointshop', 'cashshop', 173, 162],
      ['m_pnlTouch_PostBoxBtn', 'theater-postbox', 'postbox', 173, 172],
      ['m_pnlTouch_OptionBtn', 'theater-option', 'options', 64, 53],
    ];
    let linkHit = 0;
    for (const [cell, want, kind, x, y] of linkLegs) {
      const s = await tapCell(page, input, cell);
      assert.equal(thmScreen(s.ds).intent, want, `${cell} intent`);
      await poll(page, async () => {
        const v = await oracle(page);
        const screen = v.ds.rop6MainmenuScreen;
        const expected = kind === 'options' ? 'options:clean' : `${kind}:mounted`;
        return screen === expected ? { ok: true, value: v } : { ok: false, detail: `screen=${screen}` };
      }, 15000, `${cell} opens ${kind}`);
      await tapDesign(page, x, y, input, 350);
      await poll(page, async () => {
        const v = await oracle(page);
        const screen = v.ds.rop6MainmenuScreen;
        return String(screen).startsWith('theater:') && thmScreen(v.ds).id === '47'
          ? { ok: true, value: v } : { ok: false, detail: `screen=${screen} theater=${v.ds.rop6Theater}` };
      }, 15000, `${kind} close returns to Form 47`);
      linkHit += 1;
    }
    say(`THM 47 links: reach=y open=y ctrls=${linkHit}/3 back=y ink=- | each child returned to Other`);
    assert.equal(linkHit, 3, 'all 47 link twins answer');

    await tapCell(page, input, 'm_pnlTouch_MainMenuBtn');
    const end = await poll(page, async () => {
      const v = await oracle(page);
      return hubRestored(v) ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} theater=${v.ds.rop6Theater || '-'}` };
    }, 30000, 'theater exits to the hub');
    assert.ok(hubRestored(end), 'MainMenu twin exits theater');
    say('THM 47 exit: reach=y open=y ctrls=1/1 back=y ink=- | MainMenu twin restores the hub');
    assert.deepEqual(errs, [], 'no page errors on the tab path');
    return { coverage: { maps: [], endings: [], features: ['rop6-thm-tabs'] }, lines };
  },
};

// ---------------------------------------------------------- case: author + play

const rop6ThmAuthorPlay = {
  id: 'rop6-thm-author-play',
  title: 'THM: author a story + scene + link + talk line and play both, by touch + DOM keyboard (zero shell verbs)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'thm'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    const input = 'touch';
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    await enterTheater(page, base, input);
    // Author a story on the first free row (row-index agnostic: storage
    // may persist; an empty list publishes no rows, so stamp the slot pitch).
    const storyN = (await thmRows(page)).length;
    const storyTwin = (await thmHits(page)).get('m_pnlStoryItem_Touch_CreateBtn');
    assert.ok(storyTwin, 'oracle publishes the story Create twin');
    await tapDesign(page, storyTwin.x + (storyTwin.w >> 1), 89 + storyN * 154 + 77, input, 350);
    let s = await oracle(page);
    assert.ok(/^screen:43\+50/.test(String(s.ds.rop6Theater || '')), `story Create opens popup 50 (got ${s.ds.rop6Theater || '-'})`);
    say('THM 50 nameedit: reach=y open=y ctrls=1/1 back=- ink=- | story Create opens the popup by touch');
    // Name via the DOM keyboard (device: tap area -> keyboard -> dismiss).
    await tapCell(page, input, 'm_pnlTouch_InputArea');
    s = await thmType(page, 'thm story');
    assert.equal(thmScreen(s.ds).intent, 'theater-name-confirm', 'keyboard confirm creates the story');
    const storyCount = (await thmRows(page)).length;
    assert.ok(storyCount >= 1, 'story row publishes after create');
    const inkStory = await inkInDesignRect(page, 51, 89, 1135, 154);
    say(`THM 43 create: reach=y open=y ctrls=2/2 back=- ink=${inkStory} | DOM keyboard names the story; rows=${storyCount}`);
    // Author a scene the same way (tab 44 first).
    await tapCell(page, input, 'm_pnlBottomBar_Touch_SceneBtn');
    const sceneTwin = (await thmHits(page)).get('m_pnlSceneItem_Touch_CreateBtn');
    const sceneN = (await thmRows(page)).length;
    await tapDesign(page, sceneTwin.x + (sceneTwin.w >> 1), 89 + sceneN * 154 + 77, input, 350);
    s = await oracle(page);
    assert.ok(/^screen:44\+50/.test(String(s.ds.rop6Theater || '')), `scene Create opens popup 50 (got ${s.ds.rop6Theater || '-'})`);
    await tapCell(page, input, 'm_pnlTouch_InputArea');
    s = await thmType(page, 'thm scene');
    assert.equal(thmScreen(s.ds).intent, 'theater-name-confirm', 'keyboard confirm creates the scene');
    say('THM 44 create: reach=y open=y ctrls=2/2 back=- ink=- | DOM keyboard names the scene');
    // Link: story Edit -> 48 -> Add on the empty row -> 49 -> Select row 0 -> Confirm.
    await tapCell(page, input, 'm_pnlBottomBar_Touch_StartBtn');
    const sN = (await thmRows(page)).length;
    const sTwin = (await thmHits(page)).get('m_pnlStoryItem_Touch_EditBtn');
    await tapDesign(page, sTwin.x + (sTwin.w >> 1), 89 + (sN - 1) * 154 + 77, input, 350);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '48', `story Edit opens 48 (got ${s.ds.rop6Theater || '-'})`);
    const ink48 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 48 in-story: reach=y open=y ctrls=1/1 back=- ink=${ink48} | story Edit by touch`);
    const uTwin = (await thmHits(page)).get('m_pnlSceneItem_Touch_AddBtn');
    const linked = (await thmRows(page)).length;
    // Form 48 carries an 84px header as container item 0 (@0x21e378).
    await tapDesign(page, uTwin.x + (uTwin.w >> 1), 89 + 84 + linked * 154 + 77, input, 350);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '49', `Add opens 49 (got ${s.ds.rop6Theater || '-'})`);
    const ink49 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 49 link-pick: reach=y open=y ctrls=1/1 back=- ink=${ink49} | Add on the empty row by touch`);
    const selTwin = (await thmHits(page)).get('m_pnlSceneItem_Touch_SelectBtn');
    await tapDesign(page, selTwin.x + (selTwin.w >> 1), 89 + 77, input, 350);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-select', 'Select picks the scene by touch');
    await tapCell(page, input, 'm_pnlBottomBar_Touch_ConfirmBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '48', 'Confirm links back to 48');
    say('THM 49 link: reach=y open=y ctrls=2/2 back=y ink=- | Select + Confirm link the scene by touch');
    // Scene editor: 48 scene Edit -> 54 -> BG -> Confirm -> Talk tab 3 -> Confirm.
    const eTwin = (await thmHits(page)).get('m_pnlSceneItem_Touch_EditBtn');
    const linkedNow = (await thmRows(page)).length;
    await tapDesign(page, eTwin.x + (eTwin.w >> 1), 89 + 84 + (linkedNow - 1) * 154 + 77, input, 350);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '54', `scene Edit opens 54 (got ${s.ds.rop6Theater || '-'})`);
    const ink54 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 54 editor: reach=y open=y ctrls=1/1 back=- ink=${ink54} | scene Edit by touch`);
    await tapCell(page, input, 'm_pnlBottomBar_Touch_BGBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '55', `BG opens 55 (got ${s.ds.rop6Theater || '-'})`);
    await tapCell(page, input, 'm_pnlTypeB_Touch_Line0_Btn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-pick-open', 'BG Line0 opens 56 by touch');
    assert.equal(thmScreen(s.ds).id, '56', `BG Line0 opens 56 (got ${s.ds.rop6Theater || '-'})`);
    const ink56 = await inkInDesignRect(page, 0, 0, 1280, 768);
    await tapCell(page, input, 'm_pnlTouch_ThumbnailArea');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-pick-select', 'BG Line0 ThumbnailArea selects by touch');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 55, null, { timeout: 5000 });
    await tapCell(page, input, 'm_pnlTypeB_Touch_Line1_Btn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '56', `BG Line1 opens 56 (got ${s.ds.rop6Theater || '-'})`);
    await tapCell(page, input, 'm_pnlTouch_ThumbnailArea');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-pick-select', 'BG Line1 ThumbnailArea selects by touch');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 55, null, { timeout: 5000 });
    say(`THM 56 picker: reach=y open=y ctrls=2/2 back=y ink=${ink56} | BG line0 (list 40 -> 407) + line1 (list 42 -> 0) picked by touch`);
    await tapCell(page, input, 'm_pnlTouch_ConfirmBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-script-confirm', 'BG Confirm inserts by touch');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 54, null, { timeout: 5000 });
    await tapCell(page, input, 'm_pnlBottomBar_Touch_TalkBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '55', `Talk opens 55 (got ${s.ds.rop6Theater || '-'})`);
    const ink55 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 55 script: reach=y open=y ctrls=1/1 back=- ink=${ink55} | Talk category by touch`);
    const rTab = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Theater.rect('m_pnlTabBtnBase4_Touch#3'));
    await tapDesign(page, rTab.x + (rTab.w >> 1), rTab.y + (rTab.h >> 1), input, 400);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-tab55', 'tab55 answers by touch');
    await tapCell(page, input, 'm_pnlTouch_ConfirmBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-script-confirm', 'Confirm inserts the line by touch');
    await page.waitForFunction(() => document.getElementById('rop6-shell')._rop6Theater.state().screen === 54, null, { timeout: 5000 });
    say('THM 55 insert: reach=y open=y ctrls=3/3 back=y ink=- | BG picked in 56 by touch, Talk tab 3 (close window, ci 6) by touch');
    // Test-play the scene, then play the whole story — won by the taps.
    await tapCell(page, input, 'm_pnlTouch_TestPlayBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-play-start', 'TestPlay starts by touch');
    const scenePlay = await stepPlay(page, input);
    assert.ok(scenePlay.heard.length > 0, `scene play emits events (${scenePlay.heard.join(',') || 'none'})`);
    say(`THM 54 testplay: reach=y open=y ctrls=1/1 back=y ink=- | scene plays and ends in ${scenePlay.taps} taps (${scenePlay.end}; ev=${scenePlay.heard.join(',')})`);
    await tapCell(page, input, 'm_pnlTopBar_Touch_CancelBtn');
    await tapCell(page, input, 'm_pnlTopBar_Touch_CancelBtn');
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).id, '43', `Cancel twins walk 54->48->43 (got ${s.ds.rop6Theater || '-'})`);
    const pTwin = (await thmHits(page)).get('m_pnlStoryItem_Touch_PlayBtn');
    const pN = (await thmRows(page)).length;
    await tapDesign(page, pTwin.x + (pTwin.w >> 1), 89 + (pN - 1) * 154 + 77, input, 350);
    s = await oracle(page);
    assert.equal(thmScreen(s.ds).intent, 'theater-play-start', 'story Play starts by touch');
    const storyPlay = await stepPlay(page, input);
    assert.ok(storyPlay.heard.length > 0, `story play emits events (${storyPlay.heard.join(',') || 'none'})`);
    say(`THM 43 play: reach=y open=y ctrls=1/1 back=y ink=- | story plays and ends in ${storyPlay.taps} taps (${storyPlay.end}; ev=${storyPlay.heard.join(',')})`);
    // Exit by touch.
    await tapCell(page, input, 'm_pnlTopBar_Touch_CancelBtn');
    const end = await poll(page, async () => {
      const v = await oracle(page);
      return hubRestored(v) ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'theater exits to the hub');
    assert.ok(hubRestored(end), 'Cancel twin exits theater');
    say('THM 43 exit: reach=y open=y ctrls=1/1 back=y ink=- | Cancel twin restores the hub');
    assert.deepEqual(errs, [], 'no page errors on the author-play path');
    return { coverage: { maps: [], endings: [], features: ['rop6-thm-author-play'] }, lines };
  },
};

// ---------------------------------------------------------- case: lists + upload + refusals

const rop6ThmListsRefuse = {
  id: 'rop6-thm-lists-refuse',
  title: 'THM: board/storage lists answer by touch but stay empty; upload form submits by touch; 52/53 refuse by name',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'thm'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    const input = 'touch';
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    await enterTheater(page, base, input);
    // Board (46): tabs + search + pages answer; item tap misses (no rows).
    await tapCell(page, input, 'm_pnlBottomBar_Touch_BoardBtn');
    let hit = 0;
    const boardLegs = [
      'm_pnlTouch_TabAllView', 'm_pnlTouch_TabMyStory', 'm_pnlTouch_TabTopDown',
      'm_pnlTouch_TabEvent', 'm_pnlTouch_TabSearch',
    ];
    for (const cell of boardLegs) {
      const s = await tapCell(page, input, cell);
      const cur = thmScreen(s.ds);
      if (cur.intent === 'theater-board' || /^screen:46\+50/.test(String(s.ds.rop6Theater || ''))) hit += 1;
      if (cur.popup === '50') {
        // Search tab opens popup 50: type + SearchBtn confirm closes it.
        await tapCell(page, input, 'm_pnlTouch_InputArea');
        const s2 = await thmType(page, 'q');
        assert.equal(thmScreen(s2.ds).id, '46', 'search confirm closes the popup');
      }
    }
    for (const cell of ['m_pnlTouch_PageBtn_First', 'm_pnlTouch_PageBtn_Last']) {
      const s = await tapCell(page, input, cell);
      if (thmScreen(s.ds).intent === 'theater-page') hit += 1;
    }
    // Prev/Next centres sit under the BoardItem twin (@2520, later = on
    // top on device z); both answer through the exposed strip x 116..156.
    await tapDesign(page, 136, 227, input, 350);
    if (thmScreen((await oracle(page)).ds).intent === 'theater-page') hit += 1;
    await tapDesign(page, 136, 227, input, 350);
    if (thmScreen((await oracle(page)).ds).intent === 'theater-page') hit += 1;
    assert.equal(hit, 9, 'all board tabs + pages answer');
    const boardRows = await thmRows(page);
    assert.equal(boardRows.length, 0, 'board rows stay empty (bridge static)');
    const itemTwin = (await thmHits(page)).get('m_pnlTouch_BoardItem');
    await tapDesign(page, itemTwin.x + (itemTwin.w >> 1), itemTwin.y + (itemTwin.h >> 1), input, 350);
    const miss = await oracle(page);
    assert.equal(thmScreen(miss.ds).intent, 'theater-miss', 'board item tap misses on the empty list');
    const ink46 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 46 board: reach=y open=y ctrls=${hit}/9 back=- ink=${ink46} | 5 tabs + 4 pages answer (Prev/Next via the x116..156 strip under BoardItem@2520), rows=0, item tap misses`);
    say('THM 53 detail: reach=n open=n ctrls=0/0 back=- ink=- | no listed item can arm it (bridge statics) REFUSED:rop6-theater-board-detail');
    say('THM 52 declare: reach=n open=n ctrls=0/0 back=- ink=- | sole opener is 53 ContentsBtns @0x20d8f4 REFUSED:rop6-theater-declare');
    // Storage (45): toggles answer with distinct intents; rows stay empty.
    await tapCell(page, input, 'm_pnlBottomBar_Touch_StorageBtn');
    let stHit = 0;
    let s = await tapCell(page, input, 'm_pnlTouch_MyStoryBtn');
    if (thmScreen(s.ds).intent === 'theater-board') stHit += 1;
    s = await tapCell(page, input, 'm_pnlTouch_DownloadStoryBtn');
    const dlRefused = String(s.ds.rop6TheaterRefused || '');
    if (thmScreen(s.ds).intent === 'theater-import-request') stHit += 1;
    assert.equal(stHit, 2, 'both storage toggles answer');
    assert.equal((await thmRows(page)).length, 0, 'storage rows stay empty (bridge static)');
    const ink45 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 45 storage: reach=y open=y ctrls=${stHit}/2 back=- ink=${ink45} | mystory=board download=import-request:${dlRefused || '-'} rows=0 (item twins = TM handoff H3)`);
    // Upload (51): back to 43, author-or-reuse a story, Upload twin by touch.
    await tapCell(page, input, 'm_pnlBottomBar_Touch_StartBtn');
    let rows = await thmRows(page);
    if (rows.length === 0) {
      const twin = (await thmHits(page)).get('m_pnlStoryItem_Touch_CreateBtn');
      await tapDesign(page, twin.x + (twin.w >> 1), 89 + 77, input, 350);
      await tapCell(page, input, 'm_pnlTouch_InputArea');
      await thmType(page, 'up story');
      rows = await thmRows(page);
    }
    assert.ok(rows.length >= 1, 'a story row exists for upload');
    const upTwin = (await thmHits(page)).get('m_pnlStoryItem_Touch_UploadBtn');
    await tapDesign(page, upTwin.x + (upTwin.w >> 1), rows[rows.length - 1].y + (rows[rows.length - 1].h >> 1), input, 350);
    s = await oracle(page);
    assert.ok(/^screen:43\+51/.test(String(s.ds.rop6Theater || '')), `Upload opens popup 51 (got ${s.ds.rop6Theater || '-'})`);
    const ink51 = await inkInDesignRect(page, 0, 0, 1280, 768);
    say(`THM 51 upload: reach=y open=y ctrls=1/1 back=- ink=${ink51} | Upload twin by touch (F1 unblocked it)`);
    // Fields via the DOM keyboard, radios by touch, submit by touch.
    await tapCell(page, input, 'm_pnlTouch_InputArea_Name');
    await thmType(page, 'up story');
    await tapCell(page, input, 'm_pnlTouch_InputArea_Notice');
    await thmType(page, 'notice');
    await tapCell(page, input, 'm_pnlTouch_SpoilerRightBtn');
    await tapCell(page, input, 'm_pnlTouch_EntryBtn');
    s = await tapCell(page, input, 'm_pnlTouch_UploadBtn');
    assert.equal(thmScreen(s.ds).intent, 'theater-upload-ok', `Upload submits by touch (got ${s.ds.rop6Theater || '-'})`);
    say('THM 51 submit: reach=y open=y ctrls=4/4 back=y ink=- | fields + spoiler + entry + Upload all by touch/keyboard');
    // Exit by touch.
    await tapCell(page, input, 'm_pnlTopBar_Touch_CancelBtn');
    const end = await poll(page, async () => {
      const v = await oracle(page);
      return hubRestored(v) ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'theater exits to the hub');
    assert.ok(hubRestored(end), 'Cancel twin exits theater');
    assert.deepEqual(errs, [], 'no page errors on the lists path');
    return { coverage: { maps: [], endings: [], features: ['rop6-thm-lists-refuse'] }, lines };
  },
};

// ---------------------------------------------------------- case: production list scroll

const rop6ThmScroll = {
  id: 'rop6-thm-scroll',
  title: 'THM: the production guest clock advances a seeded ten-scene list; a later row opens by touch (P6-C36 A-01)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'thm'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    const input = 'touch';
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    // Seed ten scenes into the theater dat store (the device's saved build).
    // The production server is constructed from this state at theater entry.
    const { createRoP6TheaterState, serializeRoP6TheaterDat } = await import('../../src/packs/rop6/core/theater-state.js');
    const { createRoP6TheaterServer } = await import('../../src/packs/rop6/core/theater-server.js');
    const seedState = createRoP6TheaterState();
    const seedServer = createRoP6TheaterServer(seedState);
    for (let i = 0; i < 10; i += 1) seedServer.request('/theater/createscene', { st: `thm scroll ${i}` });
    const raw = serializeRoP6TheaterDat(seedState);
    await page.addInitScript((data) => localStorage.setItem('rop6.theater.dat.v1', data), raw);
    await enterTheater(page, base, input);
    // SceneMenu (44) with the seeded ten rows.
    let s = await tapCell(page, input, 'm_pnlBottomBar_Touch_SceneBtn');
    assert.equal(thmScreen(s.ds).id, '44', `scene tab opens form 44 (got ${s.ds.rop6Theater || '-'})`);
    const rowsBefore = await thmRows(page);
    assert.equal(rowsBefore.length, 10, `ten seeded scenes publish ten rows (got ${rowsBefore.length})`);
    // Press Down: native OnAction steps first+3 -> target 462. The PRODUCTION
    // guest clock must advance the container; the test never calls tm.tick().
    s = await tapCell(page, input, 'm_pnlTouch_ScrollBtn_Down', 1200);
    assert.equal(thmScreen(s.ds).intent, 'theater-scroll-down', 'Down fires the scroll intent');
    const rowsAfter = await thmRows(page);
    const geom = (rs) => rs.map((r) => `${r.key}:${r.x},${r.y},${r.w},${r.h}`).join(';');
    assert.notEqual(geom(rowsAfter), geom(rowsBefore), 'the guest clock scrolled the list window (rows moved)');
    const row0 = rowsAfter.find((r) => r.key === 'row0');
    assert.ok(row0 && row0.y < 0, `row 0 moved up out of the window (got y=${row0 && row0.y})`);
    // Sixteen guest ticks expose scene 3 at the template origin. Its Edit twin
    // is the published anchored cell; the row tap must open the scene editor,
    // not be consumed as a scroll stop.
    s = await tapCell(page, input, 'm_pnlSceneItem_Touch_EditBtn');
    const cur = thmScreen(s.ds);
    assert.notEqual(cur.intent, 'theater-list-scroll', 'the row tap is not a scroll stop (A-01)');
    assert.equal(cur.id, '54', `a later row opens the scene editor (got ${s.ds.rop6Theater || '-'})`);
    say(`THM 44 scroll: reach=y open=y ctrls=1/1 back=- ink=- | seeded rows=${rowsBefore.length} moved; row tap -> ${cur.id}:${cur.intent}`);
    assert.deepEqual(errs, [], 'no page errors on the scroll path');
    return { coverage: { maps: [], endings: [], features: ['rop6-thm-scroll'] }, lines };
  },
};

export const cases = [
  rop6ThmTabs,
  rop6ThmAuthorPlay,
  rop6ThmListsRefuse,
  rop6ThmScroll,
];
