/** [p6-ING] RoP6 (회색도시 2) ING1 — the in-game inventory toggle + the
 *  game-over restart, by a phone player's REAL touches in production mode
 *  (?game=6, no ?inspect, canvas touches only).
 *
 *  Run (lane-owned module):
 *    QA_HEADLESS_CASES=tests/headless/rop6-ing-cases.mjs node scripts/qa-headless.mjs --filter rop6-ing- --workers 1
 *
 *  G4 (record ING1 F1): the HUD toggle twin (_pnlTItemTogOff/On) NEVER opens
 *  the inventory on device — ChangeItemToggleBut @0x1af2c5 flips [Item+0x29]
 *  (= button^1) and plays `ingame_press_item_tog_btn`, identically with and
 *  without items held (no gate on the path). The opener is the ItemBut twin,
 *  shown only while items are held (GetItemGotCnt @0x19e67c). The cases prove
 *  the flip both ways + the sound + the swap, and the ItemBut open with items.
 *  G6a (ING1 F2) + [P6-C05]: the restart popup (ShowPopup_Restart @0x1e1380) is the
 *  TALENT-CANCEL pause modal (its only caller is ActionCancelBut @0x1ad750): text
 *  SET_07 row 98 "임기응변 게임 복귀", one Restart in the port (the device also
 *  shows the X, P6-B017 U1), both taps device-silent (talent_cancel_btn; mode-2
 *  PressButton plays only talent_popup_cancel @0x1e0596-@0x1e05f0). The modal HOLDS
 *  the interrogation: gClEFont+0x3b holds the typed run, IsInGameEventPause (live
 *  form 3 @0x1e6072) holds the script and the Talent clocks, until the popup's
 *  10-cut close motion ends (_sgPopBack__OnSpriteEnd @0x1e0250 -> PopCloseCB
 *  @0x1ab094 + SetDead @0x1e029c) 10 guest ticks after the press.
 *  G6b (ING1 F2): a REAL death — the map-8 interrogation failed five times
 *  runs the op142 a4 game over (8354: op153 SET-DEAD, bad-end scene, op116
 *  save, op77 ExitEvent done). Death shows NO popup on device
 *  (ing-death-shows-no-popup); the retry is Continue, touch-proven here.
 *  G12 (K-HOLDS): the play→hub return without a reload — the 30006 ending
 *  beat (op79 tail, arm 4 → Push(3,1) = MainMenuState) pushes the hub the
 *  same tick (app.js SF2 leg); the window marker proves no navigation.
 *  [P6-C08] SetSwitchClear deleted the act's D file and cleared the last-save record, so the hub shows no Continue.
 *
 *  Harness-only legs (labelled): the minted save through the repo's own
 *  serializeRoP6Save (the PP/TL mint precedent; New-Game-equivalent flags)
 *  and the caller-named scene ?block= (the TL offset=8000 precedent for
 *  ?block=8350; 1010/4041 are band heads needing no offset). EVERYTHING ELSE
 *  is a real touchscreen gesture. Timings are guest ticks inside the loop;
 *  the cases wait on oracle state, never on fixed milliseconds.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6GameSwitch, serializeRoP6Save } from '../../src/packs/rop6/core/save.js';
import { dismissReadyTutorial, ingameEntryGuideReady } from './lib/rop6-touch.mjs';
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

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

const liveTl = (ds) => { try { return ds.rop6TalentLive ? JSON.parse(ds.rop6TalentLive) : null; } catch { return null; } };
const cancelRect = (ds) => { const m = /^(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(String(ds.rop6TalentCancel || '')); return m ? { x: +m[1], y: +m[2], w: +m[3], h: +m[4] } : null; };
const tickRun = (ds) => Number(String(ds.rop6Tick || '0').split('/')[0]) || 0; // rop6TkRun: guest ticks executed
const POP_STAMP = /^open:(\d+):st(-?\d+)\|closing:(\d+):1\|end:(\d+):close:resumed:st(-?\d+)$/;

/** A REAL touchscreen drag (CDP touch stream: start, moves, end) in design coords. */
async function touchDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return [
      { x: r.left + (ax * r.width) / 1280, y: r.top + (ay * r.height) / 768 },
      { x: r.left + (bx * r.width) / 1280, y: r.top + (by * r.height) / 768 },
    ];
  }, [x0, y0, x1, y1]);
  const cdp = await page.context().newCDPSession(page);
  const n = steps || 6;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
  for (let i = 1; i <= n; i += 1) {
    const x = pts[0].x + ((pts[1].x - pts[0].x) * i) / n;
    const y = pts[0].y + ((pts[1].y - pts[0].y) * i) / n;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach().catch(() => {});
  await page.waitForTimeout(150);
}

/** The restart modal is up AND the first paused tick has published (fp 1). */
async function waitModal(page) {
  return poll(page, async () => {
    const v = await oracle(page);
    const tl = liveTl(v.ds);
    return /^restart:/.test(v.ds.rop6Popup || '') && tl && tl.fp === 1 ? { ok: true, value: v } : { ok: false, detail: `popup=${v.ds.rop6Popup || '-'} fp=${tl ? tl.fp : '-'}` };
  }, 15000, 'the restart modal is up and paused');
}

/** Keep the modal up for >= `ticks` guest ticks; `frozen(ds)` must not change on any poll. */
async function holdModal(page, ticks, frozen, describe) {
  const s0 = await oracle(page);
  const t0 = tickRun(s0.ds);
  const want = frozen(s0.ds);
  return poll(page, async () => {
    const v = await oracle(page);
    assert.match(v.ds.rop6Popup || '', /^restart:(opening|shown):/, `${describe}: the modal stays up (${v.ds.rop6Popup || '-'})`);
    assert.equal(frozen(v.ds), want, `${describe}: held under the modal`);
    const t = tickRun(v.ds);
    return t - t0 >= ticks ? { ok: true, value: { t0, t1: t, want } } : { ok: false, detail: `${describe}: ${t - t0}/${ticks} ticks` };
  }, 60000 + ticks * 200, `${describe}: ${ticks} paused ticks`);
}

/** Dead-space tap (publishes the button rects, the modal stays), Restart by touch, wait for the close-motion end. */
async function restartModal(page, { holdAcrossClose = null } = {}) {
  await tapDesign(page, 30, 30, 'touch', 200);
  let s = await oracle(page);
  assert.ok((s.ds.rop6Popup || '') !== '', 'a dead-space tap leaves the modal up');
  const hits = parseHits(s.ds.rop6PopupHits || '');
  const restart = hits.find((h) => /restart/i.test(h.name));
  assert.ok(restart, `a Restart button is published (${s.ds.rop6PopupHits || '-'})`);
  assert.equal(hits.length, 1, `the port's modal has the single Restart button (${s.ds.rop6PopupHits}) — the device's X is P6-B017 U1`);
  const rx = restart.x + (restart.w >> 1);
  const ry = restart.y + (restart.h >> 1);
  let cdp = null;
  if (holdAcrossClose) {
    const css = await page.evaluate(([ax, ay, bx, by]) => {
      const r = document.getElementById('game').getBoundingClientRect();
      return [
        { x: r.left + (ax * r.width) / 1280, y: r.top + (ay * r.height) / 768 },
        { x: r.left + (bx * r.width) / 1280, y: r.top + (by * r.height) / 768 },
      ];
    }, [rx, ry, holdAcrossClose.x, holdAcrossClose.y]);
    cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[1].x, y: css[1].y, id: 1 }] });
  } else {
    await tapDesign(page, rx, ry, 'touch', 1);
  }
  s = await oracle(page);
  assert.match(s.ds.rop6TalentTap || '', /^restart:(closing|resumed):1$/, `Restart presses with confirm (${s.ds.rop6TalentTap})`);
  assert.match(s.ds.rop6TalentSound || '', /^[0-9]+:ui-unknown:talent_popup_cancel$/, `the mode-2 press plays only talent_popup_cancel (${s.ds.rop6TalentSound})`);
  const end = await poll(page, async () => {
    const v = await oracle(page);
    return (v.ds.rop6Popup || '') === '' ? { ok: true, value: v } : { ok: false, detail: `popup=${v.ds.rop6Popup}` };
  }, 15000, 'the close motion ends');
  assert.equal(end.ds.rop6TalentTap, 'restart:resumed:1');
  if (cdp) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach().catch(() => {});
    await page.waitForTimeout(150);
    const up = await oracle(page);
    assert.equal(up.ds.rop6TalentTap, 'restart:resumed:1', 'a touch begun under the closing CommonPop never answers Talent on release after SetDead (@0x23de90)');
    assert.equal(liveTl(up.ds).sel.ph, 'open', 'Q1 still awaits a fresh post-close gesture');
    assert.equal(String(up.ds.rop6Cross || '').indexOf('verdict:talent:8361'), -1, 'no premature 8361 verdict from the close-boundary release');
  }
  const m = POP_STAMP.exec(end.ds.rop6TalentPop || '');
  assert.ok(m, `the popup lifetime stamp (${end.ds.rop6TalentPop})`);
  assert.equal(+m[4] - +m[3], 10, 'the pause ends 10 ticks after the press (_sgPopBack set 12 data 2: 10 cuts; NextCut end @0x24dcc6)');
  return { open: +m[1], stOpen: +m[2], closing: +m[3], end: +m[4], stEnd: +m[5], ds: end.ds };
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push('pageerror:' + String(err && err.message ? err.message : err).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + String(m.text()).slice(0, 160)); });
  return errs;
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

/** HARNESS-ONLY: a fresh-store save (New-Game-equivalent flags) through the
 *  repo's own writer. Its only role: the hub's Continue twin enters play. */
function mintSave(block, extra = {}) {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const pos = new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
  return JSON.stringify(serializeRoP6Save(gs, pos, 0, extra));
}

/** Production entry: fresh storage -> boot -> title / ScreenRate / hub ->
 *  the episode screen's first goal by touch (the SW New-Game path). */
async function enterNewGame(page, base, input) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  const b = await bootFresh(page, base, '');
  assert.equal(b.shellDisplay, 'none', 'production mode (the debug shell stays hidden)');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'];
    const td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 247, 340, input, 700); // the hub episode twin (SW HUB.episode)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'episode' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'the episode screen mounts');
  await dismissEntryGuide(page, 'episode', { pointer: input });
  await tapDesign(page, 641, 361, input, 900); // anchored entry-new twin
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'New Game enters play');
  return s;
}

/** Production entry: minted save in storage -> boot (?block=B[&offset=O]) ->
 *  title / ScreenRate / hub Continue, all by the caller's input. */
async function enterPlay(page, base, input, block, offset = null) {
  await page.goto(base + '/?game=6', { waitUntil: 'domcontentloaded' });
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, mintSave(block));
  const query = `&block=${block}${offset === null ? '' : `&offset=${offset}`}`;
  const s = await hubContinue(page, base, input, query);
  assert.equal(s.ds.rop6Resume, `${block}:fresh`, 'the caller-named scene is the entry');
  return s;
}

/** Boot (with `query`) -> title / ScreenRate (first run only) / the hub's
 *  Continue twin, all by the caller's input; returns the oracle in play. */
async function hubContinue(page, base, input, query) {
  const b = await bootFresh(page, base, query);
  assert.equal(b.shellDisplay, 'none', 'production mode (the debug shell stays hidden)');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'];
    const td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: input });
  await tapDesign(page, 1149, 195, input, 900); // the hub Continue twin
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 60000, 'Continue enters play');
  return s;
}

/** The HUD hits for `inputs`, node-read from the shipped form-1 records (the
 *  TL talkTwinPoint precedent): the finger's FIRST strike needs no publish.
 *  [hud.js:291 gate] the toggle twins ship ONLY when armedSlot >= 0 &&
 *  armedItem >= 0 — unarmed inputs carry neither _pnlTItemTogOff nor
 *  _pnlTItemTogOn (rop6-core-fast-p2 pins the same absence). */
async function hudHits(inputs) {
  const hud = await import('../../src/packs/rop6/ui/hud.js');
  const forms = await import('../../src/packs/rop6/ui/forms.js');
  const R = path.join(A6, 'blobs', 'gameui.png');
  const info = new Uint8Array(fs.readFileSync(path.join(R, '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(R, '1_0.bin')));
  const mount = hud.mountRoP6Hud(forms.parseRoP6Form(fb, { formIndex: 0 }), fb, info);
  return hud.hitsRoP6Hud(hud.showRoP6Hud({ mount, ...inputs }));
}

/** One HUD twin rect by name (asserts it ships under `inputs` — pass armed
 *  inputs, armedSlot:0 + armedItem:<held item>, to resolve the toggle twin). */
async function hudTwinRect(name, inputs) {
  const hits = await hudHits(inputs);
  const h = hits.find((t) => t.name === name);
  assert.ok(h, `${name} ships in the HUD form`);
  return h;
}

/** Dismiss the ingame guide only when `ds` proves a quiet HUD. */
async function dismissIngameGuideIfReady(page, ds, input) {
  if (!ingameEntryGuideReady(ds)) return 0;
  return dismissEntryGuide(page, 'ingame', { pointer: input });
}

/** Wait for a late HUD to clear the ingame guide before a HUD tap. */
async function awaitIngameGuideClear(page, input) {
  return poll(page, async () => {
    const ds = (await oracle(page)).ds;
    const dismissed = await dismissIngameGuideIfReady(page, ds, input);
    if (dismissed > 0) return { ok: true, value: dismissed };
    const hudOpen = parseHits(ds.rop6HudHits || '').length > 0;
    if (hudOpen && !String(ds.rop6EntryGuide || '')) return { ok: true, value: 0 };
    return { ok: false, detail: 'guide=' + (ds.rop6EntryGuide || '-') };
  }, 30000, 'the ingame guide clears before the HUD tap');
}

/** Drain a scene by player verbs only (text / choice row 0 / popups); stops
 *  at a stable frontier (empty waits 3x) or a terminal play state. Anything
 *  else (qte/minigame/talent/merge/...) fails BY NAME — never tapped blind.
 *  [p6-INT6] self-releasing parks are WAITED OUT, never tapped and never
 *  refused: loop-driven motion (boot.js releases every motion park each tick),
 *  the net pump (network releases locally via resolveNet), delay/goal/mono.
 *  The maxMs budget still trips on a real hang. */
async function drainScene(page, input, maxMs) {
  const t0 = Date.now();
  let empty = 0;
  let texts = 0;
  let choices = 0;
  let pops = 0;
  for (;;) {
    if (Date.now() - t0 > maxMs) throw new Error(`drain timed out: waits=${(await oracle(page)).ds.rop6Waits}`);
    const o = await oracle(page);
    const ds = o.ds;
    assert.equal(ds.rop6State, 'play', `the drain stays in play (${ds.rop6State}:${ds.rop6Play || ''})`);
    const play = String(ds.rop6Play || '');
    if (play.indexOf('refused:') === 0) throw new Error(`drain hit a named stop: ${play}`);
    if (await dismissIngameGuideIfReady(page, ds, input)) continue;
    if (play.indexOf('done:') === 0) return { end: 'done', texts, choices, pops, ds };
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.length === 0) {
      empty += 1;
      if (empty >= 3) return { end: 'frontier', texts, choices, pops, ds };
      await page.waitForTimeout(300);
      continue;
    }
    empty = 0;
    if (waits.indexOf('text') >= 0) {
      await tapDesign(page, 640, 300, input, 200);
      texts += 1;
      continue;
    }
    if (waits.indexOf('choice') >= 0) {
      const rows = parseHits(ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
      assert.ok(rows[0], `a choice publishes its rows (${ds.rop6ChoiceHits || '-'})`);
      await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), input, 300);
      choices += 1;
      continue;
    }
    if (waits.indexOf('itempop') >= 0 || waits.indexOf('printpopup') >= 0) {
      await tapDesign(page, 640, 300, input, 300);
      pops += 1;
      continue;
    }
    // [p6-INT6] bare self-releasing parks: the player waits, no verb exists (seen: [camera] at the
    // 4041 entry, [network] and [effwait] at 21000 on the New Game path — all transient, all released
    // without input by the loop tick or the net pump). 'talk' is DELIBERATELY absent: talent ops park
    // 'talk' motion and a talent form needs answers — waiting it out would stall to maxMs instead of
    // failing fast BY NAME.
    const SELF_RELEASING = ['delay', 'goal', 'mono', 'network', 'camera', 'camera2', 'field', 'fieldzoom',
      'flashlightcam', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'flashlight',
      'clear', 'costume'];
    if (waits.length === 1 && SELF_RELEASING.indexOf(waits[0]) >= 0) {
      await page.waitForTimeout(600);
      continue;
    }
    throw new Error(`drain refuses waits [${waits.join(',')}] (block=${ds.rop6Block || '-'})`);
  }
}

const rop6IngToggleNoItems = {
  id: 'rop6-ing-toggle-no-items',
  title: 'ING1 G4: with NO items held (unarmed) the HUD toggle twins are NOT shipped — node hits and the live published hits carry neither _pnlTItemTogOff nor _pnlTItemTogOn (hitsRoP6Hud gates the toggle on armedSlot/armedItem >= 0, hud.js:291), a tap on the armed rect does not route the toggle, and the ItemBut twin stays unpublished while the inventory stays closed',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'inven', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterNewGame(page, base, 'touch');
    const d = await drainScene(page, 'touch', 240000);
    assert.ok(d.end === 'frontier' || d.end === 'done', `New Game reaches a frontier (${d.end})`);
    // [hud.js:291 gate] unarmed HUD ships NO toggle twin (node side): with
    // armedSlot/armedItem = -1/-1 neither toggle is among the hits, while the
    // armed inputs (armedSlot:0, armedItem:1) ship _pnlTItemTogOff and give
    // its rect (the finger's strike point below — no blind tap).
    const unarmedNames = (await hudHits({ gotCount: 0, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: -1, backFlag: -1, mot: -1 })).map((h) => h.name);
    assert.ok(unarmedNames.indexOf('_pnlTItemTogOff') === -1, `unarmed: no _pnlTItemTogOff twin (${unarmedNames.join(',')})`);
    assert.ok(unarmedNames.indexOf('_pnlTItemTogOn') === -1, `unarmed: no _pnlTItemTogOn twin (${unarmedNames.join(',')})`);
    const tog = await hudTwinRect('_pnlTItemTogOff', { gotCount: 1, useArmed: false, armedSlot: 0, armedItem: 1, talkScript: -1, backFlag: -1, mot: -1 });
    const cx = tog.x + (tog.w >> 1);
    const cy = tog.y + (tog.h >> 1);
    // live: a tap on that rect does NOT route the toggle while unarmed (the
    // gated hit list has no toggle twin to answer it), opens no inventory,
    // and the published hits carry no toggle twin and no ItemBut twin.
    await tapDesign(page, cx, cy, 'touch', 400);
    const s = await oracle(page);
    assert.notEqual(s.ds.rop6HudTap, 'rop6-hud-toggle', `the unarmed toggle rect does not route (${s.ds.rop6HudTap})`);
    assert.ok((s.ds.rop6Inven || '') === '' || (s.ds.rop6Inven || '') === 'none', `the tap opens nothing (${s.ds.rop6Inven || '-'})`);
    const names = parseHits(s.ds.rop6HudHits || '').map((h) => h.name);
    assert.ok(names.indexOf('_pnlTMenuBut') >= 0, `the live HUD published its hits (menu twin present) (${s.ds.rop6HudHits || '-'})`);
    assert.ok(names.indexOf('_pnlTItemTogOff') === -1 && names.indexOf('_pnlTItemTogOn') === -1, `live unarmed HUD ships no toggle twin (${s.ds.rop6HudHits || '-'})`);
    assert.ok(names.indexOf('_pnlTItemBut') === -1, `no ItemBut twin without items (${s.ds.rop6HudHits || '-'})`);
    assert.deepEqual(errs, [], 'no page errors on the no-items toggle path');
    return {
      coverage: { maps: [1], endings: [], features: ['rop6-ing-toggle-no-items'] },
      drain: `${d.end}:t${d.texts}c${d.choices}p${d.pops}`, togRect: `${tog.x},${tog.y},${tog.w},${tog.h}`, sound: s.ds.rop6HudSound || '-',
    };
  },
};

const rop6IngInvenWithItems = {
  id: 'rop6-ing-inven-with-items',
  title: 'ING1 G4: with item 1 held (4041 InsertItem by play) the ItemBut twin opens the inventory by touch (shown:1, slot0i1) and the GoGame twin closes it; the toggle twin stays armed-gated while held-but-unarmed (absent in node + live hits, shipped by the armed inputs, hud.js:291)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'inven', 'hud'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 4041);
    const d = await drainScene(page, 'touch', 240000);
    assert.ok(d.end === 'frontier' || d.end === 'done', `4041 reaches a frontier (${d.end})`);
    assert.ok(d.pops >= 1, `the InsertItem popup showed and closed (${d.pops})`);
    // the ItemBut twin is published only now (gotCount 1)
    const item = await hudTwinRect('_pnlTItemBut', { gotCount: 1, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: -1, backFlag: -1, mot: -1 });
    await awaitIngameGuideClear(page, 'touch');
    await tapDesign(page, item.x + (item.w >> 1), item.y + (item.h >> 1), 'touch', 600);
    let s = await oracle(page);
    assert.equal(s.ds.rop6HudTap, 'mot0:state2', `the ItemBut tap arms mot 0 and lands state 2 (${s.ds.rop6HudTap})`);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return (v.ds.rop6Inven || '') !== '' && (v.ds.rop6Inven || '') !== 'none'
        ? { ok: true, value: v } : { ok: false, detail: 'inven=' + (v.ds.rop6Inven || '-') };
    }, 30000, 'the inventory opens (mot 0 -> SetIngameState(2) -> ShowForm<InvenGame>)');
    assert.equal(s.ds.rop6Inven, 'shown:1', `one filled slot (${s.ds.rop6Inven})`);
    const slots = parseHits(s.ds.rop6InvenHits || '').filter((h) => h.name.indexOf('slot') === 0);
    assert.ok(slots.some((h) => h.name === 'slot0i1'), `slot 0 carries item 1 (${s.ds.rop6InvenHits || '-'})`);
    // the GoGame twin closes it again by touch
    const go = parseHits(s.ds.rop6InvenHits || '').find((h) => /gogame/i.test(h.name));
    assert.ok(go, `a GoGame twin is published (${s.ds.rop6InvenHits || '-'})`);
    await tapDesign(page, go.x + (go.w >> 1), go.y + (go.h >> 1), 'touch', 600);
    s = await poll(page, async () => {
      const v = await oracle(page);
      const iv = v.ds.rop6Inven || '';
      return iv === '' || iv === 'none' || iv === 'closed'
        ? { ok: true, value: v } : { ok: false, detail: 'inven=' + (iv || '-') };
    }, 30000, 'the inventory closes');
    // [hud.js:291 gate] held-but-unarmed still ships NO toggle twin (node
    // side): armedSlot:-1 carries neither twin; the armed inputs
    // (armedSlot:0, armedItem:1) ship _pnlTItemTogOff and give its rect.
    const unarmedNames = (await hudHits({ gotCount: 1, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: -1, backFlag: -1, mot: -1 })).map((h) => h.name);
    assert.ok(unarmedNames.indexOf('_pnlTItemTogOff') === -1 && unarmedNames.indexOf('_pnlTItemTogOn') === -1, `held-but-unarmed: no toggle twin (${unarmedNames.join(',')})`);
    const tog = await hudTwinRect('_pnlTItemTogOff', { gotCount: 1, useArmed: false, armedSlot: 0, armedItem: 1, talkScript: -1, backFlag: -1, mot: -1 });
    assert.ok(tog.w > 0 && tog.h > 0, `the armed toggle rect resolves (${tog.x},${tog.y},${tog.w},${tog.h})`);
    // live: a tap on that rect does not route the toggle while unarmed, and
    // the published hits agree (menu twin present, no toggle twin).
    await tapDesign(page, tog.x + (tog.w >> 1), tog.y + (tog.h >> 1), 'touch', 400);
    s = await oracle(page);
    assert.notEqual(s.ds.rop6HudTap, 'rop6-hud-toggle', `the held-but-unarmed toggle rect does not route (${s.ds.rop6HudTap})`);
    const liveNames = parseHits(s.ds.rop6HudHits || '').map((h) => h.name);
    assert.ok(liveNames.indexOf('_pnlTMenuBut') >= 0, `the live HUD published its hits (menu twin present) (${s.ds.rop6HudHits || '-'})`);
    assert.ok(liveNames.indexOf('_pnlTItemTogOff') === -1 && liveNames.indexOf('_pnlTItemTogOn') === -1, `live unarmed HUD ships no toggle twin (${s.ds.rop6HudHits || '-'})`);
    assert.deepEqual(errs, [], 'no page errors on the with-items path');
    return {
      coverage: { maps: [4], endings: [], features: ['rop6-ing-inven-with-items'] },
      drain: `${d.end}:t${d.texts}c${d.choices}p${d.pops}`, inven: s.ds.rop6Inven || '-', togRect: `${tog.x},${tog.y},${tog.w},${tog.h}`,
    };
  },
};

// the TL walkthrough keys (record TL1 §4), by the question line the suspect speaks
const KEY_Q1_TRUE = [['실제로도 그러나?', 'TRUE']];
const KEY_WRONG = [
  ['실제로도 그러나?', 'TRUE'],
  ['전에도 사람을 처리해 본 적이 있나?', 'TRUE'],
  ['원래 의심이 많은 성격인가?', 'TRUE'],
  ['나이프를 숨겨 온 이유는 뭐지?', 'TRUE'], // the slip: 8390 T -> 8391
  ['방금 이야기에 대해 제대로 설명해 봐.', 'TRUE'], // 8391 T -> 8394
  ['경남 조직의 어떤 일을 말하는 거지?', 'LIE'], // 8394 L -> 8398 -> CALL 8356 (bad end)
];

/** PG6-31 Form-36 tutorial overlay pauses Talent clocks until dismissed by tap. */
async function dismissTutorialIfShown(page, ds, input = 'touch', settleMs = 50) {
  return dismissReadyTutorial(
    ds,
    async () => (await oracle(page)).ds,
    () => tapDesign(page, 640, 384, input, settleMs),
    (fn, ms, msg) => poll(page, fn, ms, msg),
  );
}

/** The finger over the live Talent form (the TL playTalent shape): the open
 *  pair answers by the key, print-window lines advance, `stop(obs)` ends. */
async function playTalent(page, input, key, stop, maxMs) {
  const obs = { presses: [], cards: [], lines: [], texts: [], stages: [], blocks: [], unknown: [] };
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > maxMs) throw new Error(`talent walk timed out after ${maxMs} ms: ${JSON.stringify({ presses: obs.presses, last: obs.lines.slice(-3), stages: obs.stages.slice(-3) })}`);
    const o = await oracle(page);
    const ds = o.ds;
    assert.equal(ds.rop6State, 'play', `the walk stays in play (${ds.rop6State}:${ds.rop6Play || ''})`);
    const tl = ds.rop6TalentLive ? JSON.parse(ds.rop6TalentLive) : null;
    if (tl) {
      if (tl.card && obs.cards[obs.cards.length - 1] !== tl.card.split(':')[0]) obs.cards.push(tl.card.split(':')[0]);
      if (obs.stages[obs.stages.length - 1] !== tl.stages) obs.stages.push(tl.stages);
    }
    const line = ds.rop6TalentLine || '';
    if (line && obs.lines[obs.lines.length - 1] !== line) obs.lines.push(line);
    const block = ds.rop6Block || '';
    if (block && obs.blocks[obs.blocks.length - 1] !== block) obs.blocks.push(block);
    if (await dismissTutorialIfShown(page, ds, input)) continue;
    if (stop(obs, ds, tl)) return obs;
    const hits = parseHits(ds.rop6TalentHits);
    if (hits.length === 2 && tl && tl.sel && tl.sel.ph === 'open') {
      const row = key.find(([q]) => line.indexOf(q) >= 0);
      if (!row) {
        if (obs.unknown[obs.unknown.length - 1] !== line) obs.unknown.push(line);
        await page.waitForTimeout(250);
        continue;
      }
      const cell = hits.find((h) => h.name === row[1]);
      await tapDesign(page, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), input, 250);
      const a = await oracle(page);
      const leg = a.ds.rop6TalentTap || '';
      obs.presses.push(`${row[1]}:${leg}`);
      assert.ok(leg.indexOf(':pressed') > 0, `the ${row[1]} panel press lands (${leg})`);
      await poll(page, async () => {
        const v = await oracle(page);
        return !v.ds.rop6TalentHits ? { ok: true, value: v } : { ok: false, detail: 'pair still open' };
      }, 60000, 'the pair closes after the press');
      continue;
    }
    const waits = String(ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.indexOf('text') >= 0) {
      const t = (ds.rop6Text || '').slice(0, 60);
      if (t && obs.texts[obs.texts.length - 1] !== t) obs.texts.push(t);
      await tapDesign(page, 640, 300, input, 200);
      continue;
    }
    await page.waitForTimeout(200);
  }
}

async function walkTalent(page, key, stop, maxMs, { stops = [], hook = null } = {}) {
  const obs = { presses: [], labels: [], lines: [], swipes: [], blocks: [], unknown: [] };
  let swipedLine = null;
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > maxMs) throw new Error(`talent walk timed out after ${maxMs} ms: ${JSON.stringify({ presses: obs.presses, swipes: obs.swipes, last: obs.lines.slice(-3) })}`);
    const ds = (await oracle(page)).ds;
    assert.equal(ds.rop6State, 'play', `the walk stays in play (${ds.rop6State}:${ds.rop6Play || ''})`);
    const tl = liveTl(ds);
    if (tl && tl.label && obs.labels[obs.labels.length - 1] !== tl.label) obs.labels.push(tl.label);
    const line = ds.rop6TalentLine || '';
    if (line && obs.lines[obs.lines.length - 1] !== line) obs.lines.push(line);
    if (ds.rop6Block && obs.blocks[obs.blocks.length - 1] !== ds.rop6Block) obs.blocks.push(ds.rop6Block);
    if (await dismissTutorialIfShown(page, ds, 'touch')) continue;
    if (stop(obs, ds, tl)) return obs;
    if (hook && await hook(obs, ds, tl)) continue;
    if (tl && tl.talk && tl.talk.stop === 'armed' && swipedLine !== line && stops.some((q) => line.indexOf(q) >= 0)) {
      swipedLine = line;
      await touchDrag(page, 640, 240, 640, 430, 6);
      obs.swipes.push(`${line.slice(0, 16)}:${(await oracle(page)).ds.rop6TalentTap || ''}`);
      continue;
    }
    const hits = parseHits(ds.rop6TalentHits);
    if (hits.length === 2 && tl && tl.sel && tl.sel.ph === 'open') {
      const row = key.find(([q]) => line.indexOf(q) >= 0);
      if (!row) { if (obs.unknown[obs.unknown.length - 1] !== line) obs.unknown.push(line); await page.waitForTimeout(250); continue; }
      const cell = hits.find((h) => h.name === row[1]);
      await tapDesign(page, cell.x + (cell.w >> 1), cell.y + (cell.h >> 1), 'touch', 250);
      const leg = (await oracle(page)).ds.rop6TalentTap || '';
      obs.presses.push(`${row[1]}:${leg}`);
      assert.ok(leg.indexOf(':pressed') > 0, `the ${row[1]} panel press lands (${leg})`);
      await poll(page, async () => { const v = await oracle(page); return !v.ds.rop6TalentHits ? { ok: true, value: v } : { ok: false, detail: 'pair still open' }; }, 60000, 'the pair closes after the press');
      continue;
    }
    if (String(ds.rop6Waits || '').split(',').indexOf('text') >= 0) { await tapDesign(page, 640, 300, 'touch', 200); continue; }
    await page.waitForTimeout(200);
  }
}
// the 26-belt walkthrough (tests/headless/rop6-tl-cases.mjs KEY_26 / STOPS_26, TL1 §4b)
const KEY_26 = [
  ['네가 여기 온 이유, 알고 있지?', 'LIE'], ['지방에서 올라왔다는 건 볼일이 있어서겠지?', 'LIE'], ['그쪽 감방은 따뜻하던가?', 'LIE'],
  ['그날, 뭐했어?', 'LIE'], ['함께 있었는지 설명할 수 있겠나?', 'LIE'], ['근처 사는 사람끼리 너무 그러지 말자고', 'LIE'], ['원하는 게 있다면 도와줄게', 'LIE'],
];
const STOPS_26 = ['이 사람을 알고 있냐고.', '경찰이 이미 아는 사실을 늘어놓고']; // op147 26390 -> 26397, 26440 -> 26341
// the 26365 attack key (P6-B015 §1.6 item 6): Q361 TRUE, Q364 LIE
const KEY_26365 = [['네가 여기 온 이유, 알고 있지?', 'TRUE'], ['여기, 무엇 때문에 온 것 같아?', 'LIE']];

const rop6IngTalentCancel = {
  id: 'rop6-ing-talent-cancel',
  title: 'P6-C05 TAL-05: the cancel twin opens the restart modal by touch and the modal HOLDS the interrogation — a typing line keeps its typed run (gClEFont+0x3b), Q1 keeps digit 9 for 300+ guest ticks with no 8363 timeout (IsInGameEventPause holds DrawTimer and the script), a drag under the modal reaches no Talent element; Restart closes it in exactly 10 ticks (the _sgPopBack close motion) and Q1 then answers TRUE by touch -> 8361',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'talent', 'popup'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 8350, 8000);
    // (1) a talent line types: Cancel; the typed run holds (EFont::DrawTypingString reads gClEFont+0x3b @0x1e52c4)
    const c1 = await poll(page, async () => {
      let v = await oracle(page);
      if (await dismissTutorialIfShown(page, v.ds, 'touch')) v = await oracle(page);
      const tl = liveTl(v.ds);
      const c = cancelRect(v.ds);
      if (String(v.ds.rop6Tutorial || '') === '' && c && tl && tl.talk && tl.talk.ph === 'type' && !v.ds.rop6TalentHits) return { ok: true, value: c };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `cancel=${v.ds.rop6TalentCancel || '-'} talk=${tl && tl.talk ? tl.talk.ph : '-'} waits=${v.ds.rop6Waits || '-'} tut=${v.ds.rop6Tutorial || '-'} block=${v.ds.rop6Block || '-'}` };
    }, 180000, 'a talent line types with the cancel twin up');
    await tapDesign(page, c1.x + (c1.w >> 1), c1.y + (c1.h >> 1), 'touch', 1);
    let s = await waitModal(page);
    assert.equal(s.ds.rop6TalentTap, 'cancel:paused', `the cancel tap pauses (${s.ds.rop6TalentTap})`);
    assert.match(s.ds.rop6TalentSound || '', /^[0-9]+:ui-unknown:talent_cancel_btn$/, `the cancel tap is device-silent (${s.ds.rop6TalentSound})`);
    assert.ok((s.ds.rop6PopupOps || '').split(':')[0] !== '0', `the modal paints ops (${s.ds.rop6PopupOps})`);
    assert.equal(s.ds.rop6PopupLayer, 'over-talent', 'the restart CommonPop paints over the Talent form');
    const typed = await holdModal(page, 60, (d) => { const t = liveTl(d).talk; return JSON.stringify({ ph: t.ph, shown: t.shown }); }, 'the typing line');
    assert.match(JSON.parse(typed.want).ph, /^(type|tail)$/, `held mid-line (${typed.want})`);
    const r1 = await restartModal(page);
    assert.ok(r1.closing - r1.open >= 60 && r1.stOpen === r1.stEnd, JSON.stringify(r1));
    // (2) Q1 at digit 9: Cancel, a drag under the modal, 300+ ticks, Restart
    const c2 = await poll(page, async () => {
      let v = await oracle(page);
      if (await dismissTutorialIfShown(page, v.ds, 'touch')) v = await oracle(page);
      const tl = liveTl(v.ds);
      const c = cancelRect(v.ds);
      if (String(v.ds.rop6Tutorial || '') === '' && c && tl && tl.sel && tl.sel.ph === 'open' && parseHits(v.ds.rop6TalentHits).length === 2) return { ok: true, value: c };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `sel=${tl && tl.sel ? tl.sel.ph : '-'} waits=${v.ds.rop6Waits || '-'} tut=${v.ds.rop6Tutorial || '-'}` };
    }, 180000, 'Q1 opens');
    await tapDesign(page, c2.x + (c2.w >> 1), c2.y + (c2.h >> 1), 'touch', 1);
    s = await waitModal(page);
    const q = liveTl(s.ds).sel;
    assert.equal(q.ph, 'open');
    assert.equal(q.digit, 9, `the Cancel lands on digit 9 (Q1 opens at [9, 0]; 30 DrawTimer passes per digit) (${JSON.stringify(q)})`);
    await touchDrag(page, 1100, 120, 1100, 330, 6);
    s = await oracle(page);
    assert.equal(s.ds.rop6TalentTap, 'cancel:paused', 'a > 99 px drag under the modal reaches no Talent element (CommonPop owns the focus)');
    assert.match(s.ds.rop6Popup || '', /^restart:/, 'the drag leaves the modal up');
    await holdModal(page, 300, (d) => {
      assert.equal(String(d.rop6Cross || '').indexOf('verdict:talent:8363'), -1, 'Q1 never times out under the modal');
      const t = liveTl(d);
      return JSON.stringify({ st: t.st, sel: [t.sel.ph, t.sel.digit, t.sel.ring], block: d.rop6Block });
    }, 'Q1 at digit 9');
    const yesHit = parseHits(s.ds.rop6TalentHits).find((h) => h.name === 'TRUE');
    assert.ok(yesHit, `TRUE hit rect published (${s.ds.rop6TalentHits || '-'})`);
    const r2 = await restartModal(page, { holdAcrossClose: { x: yesHit.x + (yesHit.w >> 1), y: yesHit.y + (yesHit.h >> 1) } });
    assert.ok(r2.closing - r2.open >= 300 && r2.stOpen === r2.stEnd, JSON.stringify(r2));
    // (3) the resumed interrogation answers Q1 by touch: TRUE -> 8361, never the timeout leg 8363
    const obs = await playTalent(page, 'touch', KEY_Q1_TRUE, (o, ds) => String(ds.rop6Cross || '').indexOf('verdict:talent:8361') >= 0, 300000);
    assert.equal(obs.presses.length, 1, `Q1 answered once (${obs.presses.join(' ')})`);
    assert.ok(obs.presses[0].indexOf('TRUE:true:pressed') === 0, `the press landed (${obs.presses[0]})`);
    assert.equal(String((await oracle(page)).ds.rop6Cross || '').indexOf('verdict:talent:8363'), -1, 'Q1 never timed out');
    assert.deepEqual(errs, [], 'no page errors on the pause path');
    return {
      coverage: { maps: [8], endings: [], features: ['rop6-ing-talent-cancel'] },
      typing: typed.want, q1: `${q.digit}:${q.ring}`, stamps: `${r1.open}>${r1.closing}>${r1.end} ${r2.open}>${r2.closing}>${r2.end}`, press: obs.presses[0],
    };
  },
};

/** Resolve on the first animation frame at Talent state 10.
 *  The resolved value is the tutorial string from that frame or an empty string. */
async function waitTalentState10(page) {
  return page.evaluate(() => new Promise((resolve, reject) => {
    let raf = 0;
    const timer = setTimeout(() => {
      cancelAnimationFrame(raf);
      reject(new Error('timed out waiting for Talent state 10 within 120000ms'));
    }, 120000);
    const check = () => {
      const el = document.getElementById('game');
      const ds = el ? el.dataset : null;
      const rop6Tutorial = ds && typeof ds.rop6Tutorial === 'string' ? ds.rop6Tutorial : '';
      let st = null;
      try { st = ds && ds.rop6TalentLive ? JSON.parse(ds.rop6TalentLive).st : null; } catch { st = null; }
      if (st === 10) {
        clearTimeout(timer);
        resolve(rop6Tutorial);
        return;
      }
      raf = requestAnimationFrame(check);
    };
    raf = requestAnimationFrame(check);
  }));
}

const rop6IngTalentCancel26365 = {
  id: 'rop6-ing-talent-cancel-26365',
  title: 'P6-C05 TALENT-01: the map-26 26365 attack (op148, Talent state 10) holds under the Cancel modal by touch — state 10 at the open, through 50+ paused ticks and the 10-tick close (the s10 counter sits behind IsInGameEventPause @0x1ace3c/@0x1ace44) — then ends and the scene reaches 26370',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'talent', 'popup'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 26351, 26000);
    await playTalent(page, 'touch', KEY_26365, (o) => o.presses.length >= 2, 300000);
    await dismissTutorialIfShown(page, (await oracle(page)).ds, 'touch');
    const c = cancelRect((await oracle(page)).ds);
    assert.ok(c, 'the cancel twin is published');
    const pt = await page.evaluate(([lx, ly]) => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left + (lx * r.width) / 1280, y: r.top + (ly * r.height) / 768 }; }, [c.x + (c.w >> 1), c.y + (c.h >> 1)]);
    // One browser trip avoids a second full state read that can outlive the 12 tick attack.
    const rop6Tutorial = await waitTalentState10(page);
    if (rop6Tutorial) await dismissTutorialIfShown(page, { rop6Tutorial }, 'touch', 30);
    await page.touchscreen.tap(pt.x, pt.y);
    const s = await waitModal(page);
    assert.equal(s.ds.rop6TalentTap, 'cancel:paused');
    assert.match(s.ds.rop6TalentPop || '', /^open:\d+:st10$/, `the Cancel landed inside the attack (${s.ds.rop6TalentPop})`);
    await holdModal(page, 50, (d) => JSON.stringify({ st: liveTl(d).st, block: d.rop6Block }), 'the attack');
    const r = await restartModal(page);
    assert.deepEqual([r.stOpen, r.stEnd], [10, 10], 'the attack is still running when the popup dies');
    assert.ok(r.closing - r.open >= 50, JSON.stringify(r));
    const after = await poll(page, async () => {
      let v = await oracle(page);
      if (await dismissTutorialIfShown(page, v.ds, 'touch')) v = await oracle(page);
      if ((v.ds.rop6TalentLine || '').indexOf('네 정보를 잠깐 확인해 봤어.') >= 0) return { ok: true, value: v };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      const tl = liveTl(v.ds);
      return { ok: false, detail: `block=${v.ds.rop6Block} st=${tl ? tl.st : '-'} line=${v.ds.rop6TalentLine || '-'} tut=${v.ds.rop6Tutorial || '-'}` };
    }, 120000, 'the attack ends and the scene reaches 26370');
    assert.ok(String(after.ds.rop6Cross || '').indexOf('verdict:talent:26365') >= 0, `Q364 LIE fired 26365 (${after.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors on the attack path');
    return { coverage: { maps: [26], endings: [], features: ['rop6-ing-talent-cancel-26365'] }, stamp: `${r.open}>${r.closing}>${r.end}` };
  },
};

const rop6IngTalentCancel26440 = {
  id: 'rop6-ing-talent-cancel-26440',
  title: 'P6-C05 TALENT-01: on the map-26 belt the Cancel modal on 26440\'s first line (op146) held 378+ guest ticks freezes the line; Restart, and the mandatory 26440 talk-stop still swipes (26341) to the success card and switch 1026',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'talent', 'popup', 'talk-stop'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1500000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 26351, 26000);
    let held = null;
    const hook = async (obs, ds, tl) => {
      if (String(ds.rop6Tutorial || '') !== '') return false;
      if (held || !tl || !tl.talk || tl.talk.stop !== null) return false;
      if ((ds.rop6TalentLine || '').indexOf('상황을 한 번 정리할까.') < 0) return false;
      if (tl.talk.ph !== 'type' && tl.talk.ph !== 'tail') return false;
      const c = cancelRect(ds);
      assert.ok(c, 'the cancel twin is published on 26440');
      await tapDesign(page, c.x + (c.w >> 1), c.y + (c.h >> 1), 'touch', 1);
      const s = await waitModal(page);
      assert.equal(s.ds.rop6TalentTap, 'cancel:paused');
      await touchDrag(page, 1100, 120, 1100, 330, 6);
      assert.equal((await oracle(page)).ds.rop6TalentTap, 'cancel:paused', 'the drag reaches no Talent element under the modal');
      const h = await holdModal(page, 378, (d) => { const t = liveTl(d); return JSON.stringify({ st: t.st, ph: t.talk && t.talk.ph, shown: t.talk && t.talk.shown, stop: t.talk && t.talk.stop, block: d.rop6Block }); }, '26440 first line');
      const r = await restartModal(page);
      assert.deepEqual([r.stOpen, r.stEnd], [6, 6], 'SetTalk state held');
      assert.ok(r.closing - r.open >= 378, JSON.stringify(r));
      held = { ...r, frozen: h.want };
      return true;
    };
    const obs = await walkTalent(page, KEY_26, (o, ds) => o.labels.includes('상대 의도에 휘말리지 않았다.') && !ds.rop6TalentLive, 1320000, { stops: STOPS_26, hook });
    assert.ok(held, 'the modal ran on 26440\'s first line');
    assert.equal(obs.swipes.length, 2, `two swipes (${obs.swipes.join(' | ')})`);
    assert.ok(obs.swipes.every((x) => x.indexOf('swipe:stopped') >= 0), `both swipes stopped the talk (${obs.swipes.join(' | ')})`);
    assert.equal(obs.presses.length, 7, `seven answers (${obs.presses.join(' ')})`);
    assert.deepEqual(obs.unknown, [], 'every open question matched the walkthrough');
    const f = await oracle(page);
    assert.ok(String(f.ds.rop6Cross || '').indexOf('verdict:talent:26397') >= 0 && String(f.ds.rop6Cross || '').indexOf('verdict:talent:26341') >= 0, `both stop scripts fired (${f.ds.rop6Cross})`);
    // op152's success card disappears one tick before the VM can run
    // op195(1026, 1). Wait for the following 26003 dialogue and check
    // both the live switch and op114's persisted copy without further input.
    await poll(page, async () => {
      const { ds } = await oracle(page);
      const ok = !ds.rop6TalentLive && String(ds.rop6Waits).split(',').includes('text');
      return { ok, detail: [ds.rop6Block, ds.rop6Waits, ds.rop6Text].join('/') };
    }, 15000, 'normal dialogue resumes after the success card');
    const switches = await page.evaluate(async () => {
      const { readRoP6Save } = await import('/src/packs/rop6/core/save.js');
      const play = document.getElementById('rop6-shell')._rop6Host.play;
      return [play.gameSwitch().getSwitchEvent(1026), readRoP6Save(localStorage).gs.getSwitchEvent(1026)];
    });
    assert.deepEqual(switches, [1, 1], 'the success sets and saves switch 1026');
    assert.deepEqual(errs, [], 'no page errors on the belt');
    return { coverage: { maps: [26], endings: [], features: ['rop6-ing-talent-cancel-26440'] }, held: JSON.stringify(held && { open: held.open, closing: held.closing, end: held.end, frozen: held.frozen }), swipes: obs.swipes.join(' | ') };
  },
};

/** Drain a resumed scene by text taps until it stops or ends (the TL shape). */
async function drainResumed(page) {
  const texts = [];
  const end = await poll(page, async () => {
    let v = await oracle(page);
    if (await dismissTutorialIfShown(page, v.ds, 'touch')) v = await oracle(page);
    const p = String(v.ds.rop6Play || '');
    if (p.indexOf('refused:') === 0 || p.indexOf('done:') === 0) return { ok: true, value: v };
    if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) {
      const t = (v.ds.rop6Text || '').slice(0, 60);
      if (t && texts[texts.length - 1] !== t) texts.push(t);
      await tapDesign(page, 640, 300, 'touch', 200);
    }
    return { ok: false, detail: `play=${p} block=${v.ds.rop6Block} waits=${v.ds.rop6Waits} tut=${v.ds.rop6Tutorial || '-'}` };
  }, 240000, 'the resumed scene stops or ends');
  return { end, texts };
}

const rop6IngDeathContinue = {
  id: 'rop6-ing-death-continue',
  title: 'ING1 G6b: a REAL death by touch — six failed stages (five auto-retries) run the op142 a4 game over (8354: op153 SET-DEAD, bad-end scene, op116 save, op77 ExitEvent done, NO popup on device) — then reload + hub Continue takes the device lane (saved map 1 band 2000 -> 21000 done, no form, no retry, no replay)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'talent', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1800000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 8350, 8000);
    // [p6-INT6] + [P6-C01] + [P6-C09]: op116 is A-only (Save case 2 @0x1f0cb0 = SaveAData(3,6)
    // only — never writes d/vm/map/vars/inv, leaving the episode's stored d_000 checkpoint intact).
    // A ?block entry writes no D (no op114 on the path), and a death with no prior D is unreachable
    // on device (real play always crosses op114s before any death can). Stage the reachable
    // precondition: a valid prior d_000 checkpoint with the entry-armed hub map 1 (what an
    // earlier map-1 op114 would have written). The proof below (op116 preserves the stored D
    // checkpoint without overwriting vm/map; Continue fires the saved map's band) runs through the
    // real engine.
    await page.evaluate((sv) => localStorage.setItem('roomofprey6.save', sv), mintSave(8350, { map: { id: 1, sub: -1 } }));
    const seeded = await page.evaluate(async () => (await import('/src/packs/rop6/core/save.js')).readRoP6SaveMapTail(localStorage));
    assert.deepEqual(seeded, { id: 1, sub: -1 }, 'the staged prior-D leg reads back before the death play');
    // six wrong cycles by touch: the first five spend a stage each (8356 +
    // auto-retry), the sixth finds no stage left and runs 8354 (the TL unit
    // shape: five verdict:talent:8360 retries, then verdict:talent:8354)
    const obs = await playTalent(page, 'touch', KEY_WRONG, (o, ds) => String(ds.rop6Cross || '').indexOf('verdict:talent:8354') >= 0, 1500000);
    assert.equal(obs.presses.length, 36, `thirty-six answers over six cycles (${obs.presses.join(' ')})`);
    assert.deepEqual(obs.unknown, [], 'every open question matched the wrong key');
    const cross = String((await oracle(page)).ds.rop6Cross || '');
    assert.equal((cross.match(/verdict:talent:8360/g) || []).length, 5, `five auto-retries fired 8360 (${cross.slice(-160)})`);
    assert.ok(cross.indexOf('verdict:talent:8354') >= 0, 'the sixth fail ran the a4 game over 8354');
    assert.ok(obs.stages[obs.stages.length - 1] === 0, `all five stages spent (${obs.stages.join('>')})`);
    // the game-over scene drains by text taps to done (op116 saves on the way; op77 exits)
    const end = await poll(page, async () => {
      let v = await oracle(page);
      if (await dismissTutorialIfShown(page, v.ds, 'touch')) v = await oracle(page);
      const p = String(v.ds.rop6Play || '');
      if (p.indexOf('done:') === 0) return { ok: true, value: v };
      if (p.indexOf('refused:') === 0) return { ok: false, detail: 'REFUSED ' + p };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `play=${p} block=${v.ds.rop6Block} waits=${v.ds.rop6Waits} tut=${v.ds.rop6Tutorial || '-'}` };
    }, 240000, 'the game-over scene drains to done');
    assert.equal(end.ds.rop6TalentLive || '', '', 'the form is dead after op153 (SetDead)');
    assert.equal(end.ds.rop6Popup || '', '', 'death shows no popup (device-exact: no caller but talent-cancel)');
    assert.match(String(end.ds.rop6Save || ''), /^saved:8354$/, `the game over saved at the fired leg (${end.ds.rop6Save})`);
    // OBSERVATION: the position + Map leg the game wrote, read back through the repo's reader
    const wrote = await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      const { vm, map } = m.readRoP6Save(localStorage);
      return { map, pos: vm && vm.length ? JSON.parse(new TextDecoder().decode(vm)) : null };
    });
    assert.equal(wrote.pos && wrote.pos.block, 8350, `A-only op116 keeps the prior op114 D position untouched [P6-C01] (${JSON.stringify(wrote.pos)})`);
    assert.deepEqual(wrote.map, { id: 1, sub: -1 }, `the A-only op116 write carries the stored d_000 D-tail leg forward (TLC-F1 + P6-C01/C09; staged prior-D map 1 — a production walk to map 8 would carry 8) (${JSON.stringify(wrote.map)})`);
    // the retry is Continue: reload with no ?block, hub Continue by touch = the DEVICE continue
    const s = await hubContinue(page, base, 'touch', '');
    assert.equal(s.ds.rop6Resume, '8350:saved', 'the boot reads the preserved prior D position');
    assert.equal(s.ds.rop6ResumeMap, '1:-1', 'the boot reads the Map leg');
    assert.equal(s.ds.rop6ResumeLane, 'device:1:2000->2000:map-first-band', 'the DEVICE continue fires the saved map band — never the saved block');
    const dev = await drainResumed(page);
    assert.match(String(dev.end.ds.rop6Play || ''), /^done:\d+$/, `the band scene drains to done (${dev.end.ds.rop6Play})`);
    assert.equal(dev.end.ds.rop6Block, '21000', `map 1's band showed map 21 and its band ran (${dev.end.ds.rop6Cross})`);
    assert.ok(String(dev.end.ds.rop6Cross || '').indexOf('map-first-band:2000>map-first:21000') >= 0, `the device moments, in order (${dev.end.ds.rop6Cross})`);
    assert.equal(dev.end.ds.rop6TalentLive || '', '', 'no Talent form was invented');
    assert.equal(dev.texts.some((t) => t.indexOf('엔딩 04') >= 0), false, 'the bad end did not replay');
    assert.equal(String(dev.end.ds.rop6Cross || '').indexOf('verdict:talent:8360'), -1, `no retry fired (${dev.end.ds.rop6Cross})`);
    assert.deepEqual(errs, [], 'no page errors on the death path');
    return {
      coverage: { maps: [8, 1], endings: ['엔딩 04'], features: ['rop6-ing-death-continue'] },
      presses: obs.presses.length, stages: obs.stages.join('>'), resume: s.ds.rop6ResumeLane,
    };
  },
};

// [p6-HOLDS] G12 return leg: from play, the device's menu path back to the hub
// WITHOUT a page reload. Device bytes (SF2 S4.2, THEATER): every shipped ending
// beat ends ...->op79->op2 (30006: 117 cmds ending ...,121,79,2 — decoded from the
// shipped container.bin with the repo's own script.js+lzma this round); op79 is
// SetSwitchClear + ExitEvent(4) -> arm 4 -> LoadIngameState state 8 ->
// cGameState::Push(3,1) -> the MainMenuState hub (CreateStateInstance idx 3).
// The port pushes the same tick with no touch (app.js SF2 leg:
// done+exitArm 2/4 -> rop6EnterMainMenu + rop6ExitPush=hub:{arm}). This case enters
// the 30006 epilogue caller-named, drains it by touch, and proves the hub mounts
// with NO navigation (a window marker survives the done->hub edge) carrying
// rop6ExitPush=hub:4. [P6-C08] SetSwitchClear deleted the act's D file and cleared
// the last-save record, so the hub shows no Continue (a touch on its twin starts
// nothing) and its episode twin opens EpisodeMenu with no Continue on row 0.
// Harness-only legs (labelled): the minted save + ?block=30006 entry (the TL/ING
// precedent); EVERYTHING ELSE is a real touchscreen gesture on oracle state.
const rop6IngReturnHub = {
  id: 'rop6-ing-return-hub',
  title: 'K-HOLDS G12: the 30006 ending beat drains by touch to done (op79 ExitEvent(4), arm 4) and play pushes the hub the same tick with no page reload (rop6ExitPush=hub:4, window marker survives) — SetSwitchClear deleted the act\'s D file and cleared the last-save record, so the hub shows no Continue (a touch on its twin starts nothing) and its episode twin opens EpisodeMenu with no Continue on row 0',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'ing', 'hub', 'exit'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await enterPlay(page, base, 'touch', 30006);
    await page.evaluate(() => { window.__kholdsStay = 1; });
    // the epilogue drains by player verbs (text taps; mono/staff/effects/delays
    // are host-driven and release with no verb — 30006 carries no verdict ops)
    const end = await poll(page, async () => {
      const v = await oracle(page);
      const p = String(v.ds.rop6Play || '');
      if (p.indexOf('done:') === 0) return { ok: true, value: v };
      if (p.indexOf('refused:') === 0) return { ok: false, detail: 'REFUSED ' + p };
      if (String(v.ds.rop6Waits || '').split(',').indexOf('text') >= 0) await tapDesign(page, 640, 300, 'touch', 200);
      return { ok: false, detail: `play=${p} block=${v.ds.rop6Block} waits=${v.ds.rop6Waits}` };
    }, 600000, 'the 30006 epilogue drains to done');
    // the return leg: the hub mounts with NO reload and NO touch
    const hub = await poll(page, async () => {
      const v = await oracle(page);
      const stay = await page.evaluate(() => window.__kholdsStay);
      if (v.ds.rop6State === 'mainmenu' && String(v.ds.rop6ExitPush || '') === 'hub:4') return { ok: true, value: { v, stay } };
      return { ok: false, detail: `state=${v.ds.rop6State} exitPush=${v.ds.rop6ExitPush || '-'} play=${v.ds.rop6Play || '-'}` };
    }, 30000, 'play pushes the hub without a reload');
    await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
    assert.equal(hub.stay, 1, 'no page navigation happened between play done and the hub (same DOM world)');
    assert.match(String(hub.v.ds.rop6Mainmenu || ''), /^hub:\d+:nosave$/, `the hub mounted with no last-save record (${hub.v.ds.rop6Mainmenu || '-'})`);
    assert.equal(hub.v.ds.rop6MainmenuCont || '', '', '[P6-C08] no Continue line: SetLastSaveEpiNumAndClear(0,-1,0,0) @0x198cd2 -> MainMenu::__Init beq.w @0x1e33ca hides [0x130]');
    const disk = await page.evaluate(async () => {
      const m = await import('/src/packs/rop6/core/save.js');
      const raw = JSON.parse(localStorage.getItem('roomofprey6.save'));
      const rd = m.readRoP6Save(localStorage);
      return { names: Object.keys(raw.dFiles || {}), slot4: rd.gs.lastDSave, rec: rd.gs.getLastSaveEpiNumAndClear(), epis: m.readRoP6SaveContinueEpis(localStorage) };
    });
    assert.deepEqual(disk.names, [], 'DeleteDFile(ldrsh [GS+0xa], false) @0x198cae removed d_000');
    assert.deepEqual(disk.epis, [], 'no episode owns a Continue file');
    assert.deepEqual([disk.slot4.epi, disk.slot4.flag], [0, 1], 'A slot 4 = SaveLastDSaveInfo inside the clear\'s Save(0)');
    assert.equal(disk.rec.present, 0, 'a reboot reads present 0 (IsExistContinueFile(0) false)');
    await tapDesign(page, 1149, 195, 'touch', 900); // the hidden Continue twin (twins tap only while shown, mainmenu.js idWordOf)
    const still = await oracle(page);
    assert.notEqual(still.ds.rop6State, 'play', 'the hidden Continue twin starts nothing');
    assert.equal(still.ds.rop6State, 'mainmenu', 'no other twin under that point offline (the event twin is gated on eventCount 0)');
    await tapDesign(page, 247, 340, 'touch', 900); // the hub episode twin (SW HUB.episode, as enterNewGame)
    const back = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'episode' && typeof v.ds.rop6ContinueEpis === 'string' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} epis=${v.ds.rop6ContinueEpis ?? '-'}` };
    }, 60000, 'the hub episode twin opens the episode screen');
    await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
    assert.equal(String(back.ds.rop6ContinueEpis).split(',').includes('0'), false, 'row 0 offers no Continue');
    assert.deepEqual(errs, [], 'no page errors on the return leg');
    return {
      coverage: { maps: [30], endings: [], features: ['rop6-ing-return-hub'] },
      drained: `${end.ds.rop6Block}:${end.ds.rop6Play}`, push: hub.v.ds.rop6ExitPush, hub: hub.v.ds.rop6Mainmenu,
      episode: String(back.ds.rop6ContinueEpis),
    };
  },
};

export const cases = [rop6IngToggleNoItems, rop6IngInvenWithItems, rop6IngTalentCancel, rop6IngTalentCancel26365, rop6IngTalentCancel26440, rop6IngDeathContinue, rop6IngReturnHub];
