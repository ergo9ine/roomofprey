/** RoP6 (회색도시 2) [p6-AUA] the phone player HEARS the game — production audio on the PHONE profile.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-au-cases.mjs node scripts/qa-headless.mjs --filter rop6-au- --workers 1
 *
 *  Rig. The shared runner launches its browser without per-case flags, so every case launches ITS OWN headless
 *  Chromium (the runner's Chrome; QA_HEADLESS_CHROME_PATH honoured) with the phone autoplay rule
 *  `--autoplay-policy=document-user-activation-required`, opens a Pixel-7 phone context (390x844 @3, isMobile,
 *  hasTouch — the PP profile verbatim) on the runner's base URL and closes that browser in `finally`. Production
 *  mode only (`/?game=6`, NO ?inspect): the game owns REAL <audio> elements (#rop6-audio). Every gameplay input is a
 *  real `page.touchscreen.tap` / CDP touch on the canvas.
 *
 *  Evidence = numbers READ from the real media elements (`paused`, `currentTime`, `played` ranges, `ended`, `volume`,
 *  `src`, `webkitAudioDecodedByteCount`) and `navigator.userActivation`; nothing is read from a value the app writes
 *  about its own audio, and no case writes a dataset/global/storage value while the game plays.
 *  GESTURE-FREE READS: Playwright's page.evaluate runs with `userGesture: true`, i.e. every read GRANTS the page
 *  sticky user activation and silently defeats the autoplay rule (scratch probe: after one page.evaluate a fresh page's
 *  play() resolves; after a CDP Runtime.evaluate with userGesture:false it rejects NotAllowedError until a real touch).
 *  So every read in the production contexts goes through `reader()` = CDP Runtime.evaluate(userGesture:false), and the
 *  ONLY activation a page gets is the case's real finger (CDP Input.dispatchTouchEvent). Element identity across a tap
 *  is the CDP DOM backendNodeId (no page script runs). Three labelled
 *  exceptions, both SETUP or PLATFORM simulation, never audio state:
 *   - rop6-au-voice-duck mints its 2013 save in a SEPARATE harness context (?inspect=1, the PP mint — no real audio
 *     there) and starts the production context with that save as Playwright `storageState` (no page script writes);
 *   - rop6-au-lifecycle cannot hide a headless page (a real second tab / minimize / Page.setWebLifecycleState all keep
 *     visibilityState 'visible' — AUA1 §4.4), so it overrides document.visibilityState and dispatches
 *     visibilitychange / pagehide / pageshow [S]; the interruption is a native pause() from a second realm (an iframe),
 *     like an OS audio-focus loss [S]. The audio effect is still read from the real elements [M];
 *   - rop6-au-ios-gain-route simulates the iOS platform rule (HTMLMediaElement.volume read-only, an init script) because
 *     Playwright WebKit is not installed [S]; the routed graph is read from CDP WebAudio events and the routed
 *     attenuation from the real heap GainNodes (Runtime.queryObjects(GainNode.prototype), MF2) — never from the
 *     host's own element.volume accessor, which is the app's self-report.
 *  Record: .analysis/rop6/audit/AUA1-audio-apply.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { dismissFirstCashHelp } from './lib/rop6-cash-guide.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
export const AUTOPLAY_POLICY_ARG = '--autoplay-policy=document-user-activation-required';
// [p6-TK] the guest ticks at 30 fps: every settle covers 2x the old ms (PP's TK_SLOW).
const TK_SLOW = 2;
const SAVE_KEY = 'roomofprey6.save';

function playwrightChromePath() {
  try {
    const pw = typeof chromium?.executablePath === 'function' ? chromium.executablePath() : null;
    return typeof pw === 'string' && pw ? pw : null;
  } catch {
    return null;
  }
}

function chromePath() {
  const c = [
    process.env.QA_HEADLESS_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    playwrightChromePath(),
  ].filter(Boolean);
  const hit = c.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } });
  if (!hit) throw new Error(`no Chrome executable (checked ${c.join(' | ')})`);
  return hit;
}

/** Launch the case's own policy-flagged browser, run fn, always close it. */
async function withPolicyBrowser(fn) {
  const browser = await chromium.launch({ executablePath: chromePath(), headless: true, args: [AUTOPLAY_POLICY_ARG] });
  try { return await fn(browser); } finally { await browser.close().catch(() => {}); }
}

/** A phone context + page + error log + the gesture-free reader R. */
async function newPhone(browser, extra = {}) {
  const context = await browser.newContext({ ...MOBILE_CONTEXT_OPTIONS, ...extra });
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  const R = await reader(page);
  return { context, page, errs, R };
}

/** A READ-ONLY evaluator that grants NO user activation (CDP Runtime.evaluate, userGesture:false). */
async function reader(page) {
  const cdp = await page.context().newCDPSession(page);
  const R = async (fn, arg = null) => {
    const r = await cdp.send('Runtime.evaluate', { expression: `(${fn.toString()})(${JSON.stringify(arg)})`, returnByValue: true, awaitPromise: true, userGesture: false });
    if (r.exceptionDetails) throw new Error(`read threw: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`);
    return r.result.value;
  };
  R.cdp = cdp;
  R.page = page;
  return R;
}

/** The DOM node identity of a selector (CDP DOM backendNodeId; no page script runs). */
async function nodeId(R, selector) {
  const { root } = await R.cdp.send('DOM.getDocument', { depth: 0 });
  const { nodeId: id } = await R.cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!id) return null;
  const { node } = await R.cdp.send('DOM.describeNode', { nodeId: id });
  return node.backendNodeId;
}

async function oracle(R) {
  return R(() => {
    const canvas = document.getElementById('game');
    return { ds: canvas ? { ...canvas.dataset } : {} };
  });
}

async function poll(R, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await R.page.waitForTimeout(150);
  }
}

/** A design-space finger tap on the canvas (asserts the canvas is the top element there). */
async function tapDesign(R, dx, dy, settleMs = 350) {
  const m = await R(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT6] DP PH-15 (aua predates it): map by the CSS rect, not the backing store
    // (c.width is css x min(dpr,2): 2x off on the phone, taps land outside the viewport).
    const x = r.left + (lx * Math.floor(r.width)) / 1280;
    const y = r.top + (ly * Math.floor(r.height)) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await R.page.touchscreen.tap(m.x, m.y);
  await R.page.waitForTimeout(settleMs * TK_SLOW);
}

async function cdpDrag(R, x0, y0, x1, y1, steps = 10) {
  const pts = await R(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT6] DP PH-15 (aua predates it): CSS rect, not the backing store.
    return [{ x: r.left + (ax * Math.floor(r.width)) / 1280, y: r.top + (ay * Math.floor(r.height)) / 768 }, { x: r.left + (bx * Math.floor(r.width)) / 1280, y: r.top + (by * Math.floor(r.height)) / 768 }];
  }, [x0, y0, x1, y1]);
  await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
  for (let i = 1; i <= steps; i += 1) {
    await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: pts[0].x + ((pts[1].x - pts[0].x) * i) / steps, y: pts[0].y + ((pts[1].y - pts[0].y) * i) / steps, id: 1 }] });
  }
  await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await R.page.waitForTimeout(400 * TK_SLOW);
}

async function bootFresh(R, base, query = '') {
  await R.page.goto(`${base}/?game=6${query}`, { waitUntil: 'domcontentloaded' });
  return settle(R);
}
async function settle(R) {
  return poll(R, async () => {
    const s = await oracle(R);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const ok = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 120000, 'boot settles');
}

/** The ScreenRate twins from the staged form (read-only module import in the page, PP's screenRateCells). */
async function screenRateCells(R) {
  return R(async () => {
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

/** title tap -> (first run: ScreenRate type 1 + Decision) -> hub, all by finger. */
async function toHub(R) {
  await tapDesign(R, 640, 384, 700);
  const s = await oracle(R);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(R);
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    await tapDesign(R, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(R, td.x + (td.w >> 1), td.y + (td.h >> 1), 700);
  }
  const hub = await poll(R, async () => { const v = await oracle(R); return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` }; }, 30000, 'hub mounts');
  await dismissEntryGuide(R.page, 'mainmenu', { pointer: 'touch' });
  return hub;
}

/** READ-ONLY snapshot of the game's real channel elements. */
async function audioSnap(R) {
  return R(() => Array.from(document.querySelectorAll('#rop6-audio audio')).map((e) => ({
    id: e.id,
    file: (e.getAttribute('src') || '').split('/').pop(),
    paused: e.paused,
    ended: e.ended,
    t: e.currentTime,
    vol: e.volume,
    muted: e.muted,
    rs: e.readyState,
    played: e.played.length ? e.played.end(e.played.length - 1) : 0,
    playedRanges: e.played.length,
    decoded: typeof e.webkitAudioDecodedByteCount === 'number' ? e.webkitAudioDecodedByteCount : null,
  })));
}
const elOf = (snap, id) => snap.find((e) => e.id === id) || null;
const near = (a, b, eps = 0.006) => Math.abs(a - b) <= eps;

/** Two reads `ms` apart: is the element really playing (not paused, currentTime moved)? */
async function advancing(R, id, ms = 1200) {
  const a = elOf(await audioSnap(R), id);
  await R.page.waitForTimeout(ms);
  const b = elOf(await audioSnap(R), id);
  return { a, b, ok: !!a && !!b && !b.paused && b.t > a.t + 0.2 };
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

const cov = (id, extra) => ({ coverage: { maps: [], endings: [], features: [id] }, ...extra });

// ---------------------------------------------------------------------------------------------------------------------

const rop6AuBlockedRetry = {
  id: 'rop6-au-blocked-retry',
  title: 'AUA: the title music play() is blocked by the phone autoplay rule before any gesture and the SAME element is retried by the first finger tap',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    await R.page.waitForTimeout(2500);
    const pre = await R(() => ({ been: navigator.userActivation.hasBeenActive }));
    const s0 = elOf(await audioSnap(R), 'rop6-snd-bgm');
    assert.equal(pre.been, false, 'no user activation yet (the autoplay rule applies)');
    assert.ok(s0, 'the title already owns its BGM channel element');
    assert.equal(s0.file, 's471.mp3', 'TitleMenu::__Init requested SOUND 471 (T @0x1cf1e2-0x1cf1f2)');
    assert.equal(s0.paused, true, 'the request was BLOCKED (NotAllowedError) - not playing');
    assert.equal(s0.t, 0);
    assert.equal(s0.playedRanges, 0, 'nothing has been played');
    const id0 = await nodeId(R, '#rop6-snd-bgm');
    await tapDesign(R, 640, 384, 700); // the player's first finger tap
    const adv = await advancing(R, 'rop6-snd-bgm');
    const post = await R(() => navigator.userActivation.hasBeenActive);
    const id1 = await nodeId(R, '#rop6-snd-bgm');
    assert.equal(post, true, 'the touch is the first activation');
    assert.equal(adv.b.file, 's471.mp3', 'the same title track');
    assert.ok(adv.ok, `the blocked track plays after the tap: ${JSON.stringify(adv)}`);
    assert.ok(id0 && id0 === id1, `the SAME element (backendNodeId ${id0} -> ${id1}) was retried, not re-created`);
    assert.ok(adv.b.playedRanges >= 1 && adv.b.played > 0.2, 'the played ranges grow');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-blocked-retry', { before: s0, after: adv.b, node: id0 });
  }),
};

const rop6AuTitleBgm = {
  id: 'rop6-au-title-bgm',
  title: 'AUA: after the first tap the title music sounds at the ROP6-B21 level mix(50,100) = 0.5 and keeps decoding. The hub then plays s472 at 0.5',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    await tapDesign(R, 640, 384, 700);
    const t = await advancing(R, 'rop6-snd-bgm', 1500);
    assert.ok(t.ok, `title music advancing ${JSON.stringify(t)}`);
    assert.equal(t.b.file, 's471.mp3');
    assert.ok(near(t.b.vol, 0.5), `ROP6-B21 initFirstVolLinear: mix(50,100) = 50 -> ${t.b.vol}`);
    assert.ok(t.b.decoded === null || t.b.decoded > t.a.decoded, 'decoded bytes grow');
    await toHub(R);
    const h = await advancing(R, 'rop6-snd-bgm', 1500);
    assert.equal(h.b.file, 's472.mp3', 'MainMenuState::__CreateNextMenu: ChPlaySound(0, 472) on the ONE BGM channel (T @0x1e3ce6)');
    assert.ok(h.ok, `hub music advancing ${JSON.stringify(h)}`);
    assert.ok(near(h.b.vol, 0.5), `hub music at mix(50,100): ${h.b.vol}`);
    const all = await audioSnap(R);
    assert.ok(!all.some((e) => e.id === 'rop6-bgm'), 'no separate hub element (H4)');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-title-bgm', { title: t.b, hub: h.b });
  }),
};

const rop6AuUiTap = {
  id: 'rop6-au-ui-tap',
  title: 'AUA: UI taps sound on FX slot 2 - the title tap plays s450 (T @0x1cf37a), a ScreenRate type button s446 (T @0x1c97d8), both at mix(EFF 60, 100) = 0.6',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    await tapDesign(R, 640, 384, 400);
    const a = elOf(await audioSnap(R), 'rop6-snd-1:2');
    assert.ok(a, 'the FX slot-2 channel exists (a REAL channel on the device)');
    assert.equal(a.file, 's450.mp3', 'title_menu_screen_tap = SET_03 row 126, id 450');
    assert.ok(a.played > 0 || !a.paused, `the tap sound played (${JSON.stringify(a)})`);
    assert.ok(near(a.vol, 0.6), `mix(60, 100) = 60 -> ${a.vol}`);
    const s = await oracle(R);
    assert.equal(s.ds.rop6State, 'screenrate', 'a fresh run stops at ScreenRate');
    const byName = await screenRateCells(R);
    const t0 = byName.m_pnlTouch_ScreenTypeBtn0 || byName.m_pnlTouch_ScreenTypeBtn1;
    await tapDesign(R, t0.x + (t0.w >> 1), t0.y + (t0.h >> 1), 300);
    let b = elOf(await audioSnap(R), 'rop6-snd-1:2');
    for (let i = 0; i < 10 && !(b && b.file === 's446.mp3' && (b.played > 0 || !b.paused)); i += 1) { await R.page.waitForTimeout(200); b = elOf(await audioSnap(R), 'rop6-snd-1:2'); }
    assert.equal(b.file, 's446.mp3', 'screenrate_menu_*_btn = id 446 (SET_03 rows 122/123)');
    assert.ok(b.played > 0 || !b.paused, `the button sound plays (${JSON.stringify(b)})`);
    assert.ok(near(b.vol, 0.6), `0.6 at EFF 60 (${b.vol})`);
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-ui-tap', { title: a, screenrate: b });
  }),
};

const rop6AuUiScreens = {
  id: 'rop6-au-ui-screens',
  title: 'AUA O-11: REAL taps on the hub screens sound their device UI ids on FX slot 2 at mix(EFF 60,100) = 0.6 — options row/tab/CS/cancel, shop slot/link/close, cashshop buy/close, empty postbox silence/close, collection subtab/mode/cancel, theater entry/cancel, episode screen',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    // [P6-G05] carry episode 0 cleared on boot.gameSwitch.netServer before hub
    // entry so T5 theatre_onoff > 0 unlocks the MistTheater twin (the
    // rop6-cases tm-author-play seed @T MainMenu::__Init).
    await R(() => {
      const gs = document.getElementById('rop6-shell')?._rop6Host?.boot?.gameSwitch;
      if (gs) {
        const cleared64 = [1, ...new Array(63).fill(0)].join(',');
        gs.netServer = `MODERNCITY_OFFLINE_STATE_V1\nepisode_cleared=${cleared64}\n`;
      }
    });
    await toHub(R);
    // A real finger tap, then the FX slot-2 element must play the expected shipped file (element state only).
    const tapSounds = async (dx, dy, file, why) => {
      await tapDesign(R, dx, dy, 400);
      let b = elOf(await audioSnap(R), 'rop6-snd-1:2');
      for (let i = 0; i < 10 && !(b && b.file === file && (b.played > 0 || !b.paused)); i += 1) { await R.page.waitForTimeout(200); b = elOf(await audioSnap(R), 'rop6-snd-1:2'); }
      assert.equal(b.file, file, why);
      assert.ok(b.played > 0 || !b.paused, `${why} (plays)`);
      assert.ok(near(b.vol, 0.6), `${why} (0.6 at EFF 60, got ${b.vol})`);
      return b;
    };
    const geo = await R(async () => {
      const o = await import('/src/packs/rop6/ui/options.js');
      const c = await import('/src/packs/rop6/ui/collection.js');
      return {
        gameRow0L: o.ROP6_OPTION_GAME_ROWS[0].touchL,
        tabNet: o.ROP6_OPTION_TABS[2].rect,
        cs: o.ROP6_OPTION_BUTTONS.cs,
        colTab1: c.ROP6_COLLECTION_TABTOUCH[1],
        colMode1: c.ROP6_COLLECTION_MODES[1].touch,
        colCancel: c.ROP6_COLLECTION_RECTS.cancel,
      };
    });
    const c = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
    // (1) hub Options twin -> s450; options opens.
    await tapSounds(58, 100, 's450.mp3', 'main_menu_option_btn (linked form 25)');
    let s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('options') === 0, 'options screen opens');
    // (2) game row0 L -> s446 (option_menu_ingame_vib_btn, linked form 22).
    await tapSounds(...c(geo.gameRow0L), 's446.mp3', 'option_menu_ingame_vib_btn (linked form 22)');
    // (3) network tab -> s445 direct; CS twin -> s450 linked (the webview action refuses by name).
    await tapSounds(...c(geo.tabNet), 's445.mp3', 'option_menu_tab_btn (direct @0x17b00c)');
    await tapSounds(...c(geo.cs), 's450.mp3', 'option_menu_network_cs_btn (linked form 22)');
    // (4) cancel -> s457; back on the hub.
    await tapSounds(64, 53, 's457.mp3', 'option_menu_close_btn (linked form 22)');
    s = await oracle(R);
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'back on the hub');
    // (5) hub shop twin -> s450; shop opens.
    await tapSounds(247, 572, 's450.mp3', 'main_menu_shop_btn (linked form 25)');
    s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('shop') === 0, 'shop opens');
    // (6) slot 2 then slot 0: the second tap always re-selects -> s446 direct (CI @O 0x175672).
    await tapDesign(R, 966, 193, 400);
    await tapSounds(570, 193, 's446.mp3', 'shop_menu_item_slot (direct)');
    // (7) link twin (same rect as the buy twin, wins the tie-break) -> s450; row 0 links to the cashshop.
    await tapSounds(1152, 579, 's450.mp3', 'shop_menu_link_btn (linked form 30)');
    s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('cashshop') === 0, 'row 0 links to the cashshop');
    await dismissFirstCashHelp(R.page, 'touch', { required: true });
    // (8) The child returns to the existing shop, which has its own close twin.
    await tapSounds(173, 162, 's457.mp3', 'cash_shop_close_btn (linked form 26)');
    assert.equal((await oracle(R)).ds.rop6MainmenuScreen, 'shop:mounted', 'cashshop returns to shop');
    await tapSounds(58, 55, 's457.mp3', 'shop_menu_close_btn (linked form 30)');
    assert.equal((await oracle(R)).ds.rop6MainmenuScreen || '', '', 'shop closes to the hub');
    // (9) hub pointbuy twin -> s450; cashshop opens.
    await tapSounds(857, 732, 's450.mp3', 'main_menu_cashshop_btn (linked form 25; [p6-INT7] pointbuy twin ANCHORED 746,696,223,72)');
    s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('cashshop') === 0, 'cashshop opens');
    assert.equal((await oracle(R)).ds.rop6CashHelp || '', '', 'the completed cash help stays hidden on reopen');
    // (10) slot0 buy twin -> s450 (cash_shop_slot_btn); close -> s457.
    await tapSounds(230, 363, 's450.mp3', 'cash_shop_slot_btn (linked form 26)');
    await tapSounds(173, 162, 's457.mp3', 'cash_shop_close_btn (linked form 26)');
    // (11) hub postbox twin -> s450; postbox opens (empty offline).
    await tapSounds(106, 732, 's450.mp3', 'main_menu_postbox_btn (linked form 25; [p6-INT7] postbox twin ANCHORED 0,696,212,72)');
    s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('postbox') === 0, 'postbox opens');
    // (12) P6-UI-26 hides the receive-all hit area in an empty postbox.
    // The opening sound uses the same file. Count new play events to detect
    // an accidental re-trigger even when the channel's URL stays unchanged.
    await R(() => {
      const fx = document.getElementById('rop6-snd-1:2');
      fx.dataset.replayed = 'no';
      fx.addEventListener('play', () => { fx.dataset.replayed = 'yes'; }, { once: true });
    });
    await tapDesign(R, 976, 171, 400);
    assert.equal((await oracle(R)).ds.rop6MainmenuHit, '', 'no receive-all hit in the empty postbox');
    assert.equal(await R(() => document.getElementById('rop6-snd-1:2').dataset.replayed), 'no', 'hidden receive-all is silent');
    await tapSounds(173, 172, 's457.mp3', 'postbox_close_btn (linked form 27)');
    // (13) collection via the QA opener (the hub twin hides until a sound unlocks; form 21 streams in, retry
    // until mounted — the rop6-collection-touch pattern); subtab/mode/cancel by real taps.
    s = null;
    for (let i = 0; i < 40; i += 1) {
      await R(() => document.getElementById('rop6-shell')._rop6Collection.open());
      s = await oracle(R);
      if ((s.ds.rop6MainmenuScreen || '') === 'collection:mounted') break;
      await R.page.waitForTimeout(500);
    }
    assert.equal(s.ds.rop6MainmenuScreen, 'collection:mounted', 'collection opens');
    await dismissEntryGuide(R.page, 'collection', { pointer: 'touch' });
    await tapSounds(...c(geo.colTab1), 's445.mp3', 'collection_menu_tab_btn (direct @T 0x1bb7b4)');
    await tapSounds(...c(geo.colMode1), 's445.mp3', 'collection_menu_mode_btn (direct @T 0x1bb930)');
    await tapSounds(...c(geo.colCancel), 's457.mp3', 'collection_menu_close_btn (linked form 21)');
    // (14) hub theater twin -> s450 (the twin shows always, DT3 S1); then warm the 14 blobs through the shell
    // entry (the proven tm-author-play pattern — the twin tap alone cannot enter until the blobs are resident).
    await tapSounds(979, 445, 's450.mp3', 'main_menu_theater_btn (linked form 25; [p6-INT7] theater twin ANCHORED 704,396,551,99)');
    s = null;
    for (let i = 0; i < 40; i += 1) {
      await R(() => document.getElementById('rop6-shell')._rop6Theater.open());
      s = await oracle(R);
      if ((s.ds.rop6Theater || '').indexOf('screen:43') === 0) break;
      await R.page.waitForTimeout(500);
    }
    assert.ok((s.ds.rop6Theater || '').indexOf('screen:43') === 0, 'theater opens');
    // (15) the entry screen top-bar cancel by real tap on the shell-reported rect -> s457.
    const tr = await R(() => document.getElementById('rop6-shell')._rop6Theater.rect('m_pnlTopBar_Touch_CancelBtn'));
    assert.ok(tr && Number.isFinite(tr.x), 'the entry screen carries the top-bar cancel twin');
    await tapSounds(...c(tr), 's457.mp3', 'theater_cancel_common (linked form 43)');
    // (16) hub episode twin -> s450; episode screen (the case ends here: the entry twins sit at negative
    // design coords in this build, unreachable by a real canvas tap — their wire is unit-pinned instead).
    await tapSounds(247, 340, 's450.mp3', 'main_menu_episode_btn (linked form 25)');
    s = await oracle(R);
    assert.equal(s.ds.rop6State, 'episode', 'episode screen opens');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-ui-screens', {});
  }),
};

const rop6AuOptionVolumeReload = {
  id: 'rop6-au-option-volume-reload',
  title: 'AUA: lowering BGM in the hub options takes effect at once (ROP6-B21 patched linear: stored 100, mix(30,100) = 0.3) and survives a reload (InitFirstVolValue from the saved byte, linear)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 300000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    await toHub(R);
    const h0 = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(h0.ok && near(h0.b.vol, 0.5), `hub music at 0.5 first (ROP6-B21 initFirstVolLinear: opt 50 stored 100 -> mix(50,100)=50) (${JSON.stringify(h0.b)})`);
    const geo = await R(async () => { const m = await import('/src/packs/rop6/ui/options.js'); return { tab: m.ROP6_OPTION_TABS[1].rect, bgmL: m.ROP6_OPTION_SOUND_ROWS[0].touchL }; });
    const c = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
    await tapDesign(R, 58, 100, 700); // hub Options twin
    let s = await oracle(R);
    assert.ok((s.ds.rop6MainmenuScreen || '').indexOf('options') === 0, 'options screen opens');
    await tapDesign(R, ...c(geo.tab), 500); // the SOUND tab
    await tapDesign(R, ...c(geo.bgmL), 400); // BGM 5 -> 4
    await tapDesign(R, ...c(geo.bgmL), 400); // BGM 4 -> 3 (byte 30)
    const v1 = elOf(await audioSnap(R), 'rop6-snd-bgm');
    assert.ok(near(v1.vol, 0.3), `SetBGSndVol out of game patched (ROP6-B21 setVolumesOutOfGameLinear): ChSetVol(0, 0, 100) stored -> mix(30,100) = 30 at once (${v1.vol})`);
    assert.equal(v1.paused, false, 'the hub music keeps playing');
    await tapDesign(R, 64, 53, 700); // Cancel: the dirty Opt bytes are saved (__Disappear @0x17a44c)
    s = await oracle(R);
    assert.equal(s.ds.rop6MainmenuScreen || '', '', 'back on the hub');
    await R.page.reload({ waitUntil: 'domcontentloaded' });
    await settle(R);
    const pre = elOf(await audioSnap(R), 'rop6-snd-bgm');
    assert.ok(pre && pre.file === 's471.mp3' && near(pre.vol, 0.3), `after the reload the title channel is programmed linearly from the SAVED byte before any gesture (ROP6-B21: opt 30, stored 100 -> 0.3) (${JSON.stringify(pre)})`);
    await tapDesign(R, 640, 384, 700);
    await poll(R, async () => { const v = await oracle(R); return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` }; }, 30000, 'hub after reload');
    const h1 = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(h1.ok, `hub music plays after the reload (${JSON.stringify(h1)})`);
    assert.equal(h1.b.file, 's472.mp3');
    assert.ok(near(h1.b.vol, 0.3), `the saved BGM byte 30 is honoured linearly: mix(30,100) via chSetVol(0,0,100) stored (${h1.b.vol})`);
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-option-volume-reload', { before: h0.b.vol, changed: v1.vol, reloaded: h1.b.vol });
  }),
};

const rop6AuLifecycle = {
  id: 'rop6-au-lifecycle',
  title: 'AUA: hidden/pagehide pause the playing channels and visible/pageshow resume them [S trigger]; an OS-style interruption is recovered by the next tap',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await bootFresh(R, baseUrl);
    await toHub(R);
    const a = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(a.ok, `hub music playing before the test (${JSON.stringify(a.b)})`);
    // [S] the lifecycle trigger (a headless page cannot really be hidden): visibilityState override + the event
    await R(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const hid = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.equal(hid.b.paused, true, 'hidden: the hub music is paused (cAndMediaMgr::NotifySuspend -> Pause())');
    assert.ok(Math.abs(hid.b.t - hid.a.t) < 0.05, 'and does not advance while hidden');
    await R(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    const shown = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(shown.ok, `visible: the hub music resumed and advances (${JSON.stringify(shown.b)})`);
    await R(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
    const ph = elOf(await audioSnap(R), 'rop6-snd-bgm');
    assert.equal(ph.paused, true, 'pagehide pauses');
    await R(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    const ps = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(ps.ok, 'pageshow resumes');
    // [S] interruption: a native pause from a second realm (bypasses the game's own pause), like an OS audio-focus loss
    const ids = await R(() => {
      const f = document.createElement('iframe');
      document.body.appendChild(f);
      const np = f.contentWindow.HTMLMediaElement.prototype.pause;
      const out = [];
      for (const e of document.querySelectorAll('#rop6-audio audio')) { if (!e.paused && e.id === 'rop6-snd-bgm') { np.call(e); out.push(e.id); } }
      f.remove();
      return out;
    });
    assert.deepEqual(ids, ['rop6-snd-bgm']);
    const stopped = await advancing(R, 'rop6-snd-bgm', 1000);
    assert.equal(stopped.b.paused, true, 'interrupted: silent until the player touches again');
    await tapDesign(R, 1000, 600, 400); // a finger tap on the hub art (no twin there: the hub twins sit left/top)
    const rec = await advancing(R, 'rop6-snd-bgm', 1200);
    assert.ok(rec.ok, `recovered by the next tap (${JSON.stringify(rec.b)})`);
    const after = await oracle(R);
    assert.equal(after.ds.rop6State, 'mainmenu', 'the recovery tap opened nothing');
    assert.equal(after.ds.rop6MainmenuScreen || '', '');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-lifecycle', { hidden: hid.b, shown: shown.b, recovered: rec.b });
  }),
};

const rop6AuIosGainRoute = {
  id: 'rop6-au-ios-gain-route',
  title: 'AUA [S]: with the iOS read-only element.volume simulated, every channel is routed MediaElementSource -> Gain -> destination in ONE host AudioContext that runs after the first tap (CDP WebAudio graph)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const context = await browser.newContext({ ...MOBILE_CONTEXT_OPTIONS });
    // [S] the iOS platform rule (WebKit is not installed here): HTMLMediaElement.volume is read-only and stays 1. This is the
    // only page write of the case and it simulates the PLATFORM, not any audio state of the game.
    await context.addInitScript(() => {
      const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', { configurable: true, enumerable: d.enumerable, get: d.get, set() {} });
    });
    const page = await context.newPage();
    const errs = [];
    page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
    page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
    const R = await reader(page);
    // the REAL Web Audio graph as Chromium reports it (CDP WebAudio events; no page script)
    const graph = { contexts: new Map(), nodes: new Map(), links: [] };
    R.cdp.on('WebAudio.contextCreated', (e) => graph.contexts.set(e.context.contextId, { ...e.context }));
    R.cdp.on('WebAudio.contextChanged', (e) => graph.contexts.set(e.context.contextId, { ...e.context }));
    R.cdp.on('WebAudio.audioNodeCreated', (e) => graph.nodes.set(e.node.nodeId, { ...e.node }));
    R.cdp.on('WebAudio.nodesConnected', (e) => graph.links.push({ ...e }));
    await R.cdp.send('WebAudio.enable');
    await bootFresh(R, baseUrl);
    const native = await R(() => { const t = new Audio(); t.volume = 0.5; return t.volume; });
    assert.equal(native, 1, '[S] the simulated platform keeps element.volume at 1');
    await tapDesign(R, 640, 384, 900);
    const adv = await advancing(R, 'rop6-snd-bgm', 1500);
    assert.ok(adv.ok, `the title music sounds through the graph (${JSON.stringify(adv.b)})`);
    const host = [...graph.contexts.values()].filter((c) => [...graph.nodes.values()].some((n) => n.contextId === c.contextId && /MediaElementAudioSource/i.test(n.nodeType)));
    assert.equal(host.length, 1, `exactly one context carries the channel elements (contexts seen: ${JSON.stringify([...graph.contexts.values()].map((c) => [c.contextType, c.contextState]))})`);
    const ctxId = host[0].contextId;
    assert.equal(host[0].contextState, 'running', 'the host context runs after the first tap');
    const nodesOf = (re) => [...graph.nodes.values()].filter((n) => n.contextId === ctxId && re.test(String(n.nodeType)));
    const sources = nodesOf(/MediaElementAudioSource/i);
    const gains = nodesOf(/^Gain/i);
    const dests = nodesOf(/AudioDestination/i);
    assert.equal(sources.length, 6, 'one MediaElementAudioSourceNode per channel element (BGM, FX 0..2, VOICE 0..1)');
    assert.equal(gains.length, 6, 'one GainNode per channel');
    const linked = (a, b) => graph.links.some((l) => l.contextId === ctxId && l.sourceId === a && l.destinationId === b);
    assert.ok(sources.every((s) => gains.some((g) => linked(s.nodeId, g.nodeId))), 'every source feeds a gain');
    assert.ok(gains.every((g) => dests.some((d) => linked(g.nodeId, d.nodeId))), 'every gain feeds the destination');
    const vols = await R(() => {
      const e = document.getElementById('rop6-snd-bgm');
      const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
      return { element: d.get.call(e) };
    });
    assert.equal(vols.element, 1, 'the element itself stays at 1 (the platform rule) — the attenuation can only come from the gain');
    // [p6-AUA] MF2: the routed attenuation is read from the REAL GainNodes — CDP Runtime.queryObjects over
    // GainNode.prototype, then gain.value per node — never from the host's own element.volume accessor
    // (audiohost.js defines it as get: () => s.vol, i.e. the app's self-report). Reads only (userGesture:false).
    const gp = await R.cdp.send('Runtime.evaluate', { expression: 'GainNode.prototype', returnByValue: false, userGesture: false });
    const gq = await R.cdp.send('Runtime.queryObjects', { prototypeObjectId: gp.result.objectId });
    const gprops = await R.cdp.send('Runtime.getProperties', { objectId: gq.objects.objectId, ownProperties: true });
    const gainIds = gprops.result.filter((p) => /^\d+$/.test(p.name) && p.value && p.value.objectId).map((p) => p.value.objectId);
    const gainVals = [];
    for (const id of gainIds) {
      const gv = await R.cdp.send('Runtime.callFunctionOn', { objectId: id, functionDeclaration: 'function() { return this.gain.value; }', returnByValue: true, userGesture: false });
      gainVals.push(gv.result.value);
    }
    assert.equal(gainVals.length, 6, `six real GainNodes on the heap (the six channel gains, got ${gainVals.length})`);
    const bgmGains = gainVals.filter((v) => near(v, 0.5));
    assert.equal(bgmGains.length, 1, `exactly one channel gain carries the ROP6-B21 mix(50,100) (gains: ${JSON.stringify(gainVals)})`);
    const stray = [...graph.contexts.values()].filter((c) => c.contextId !== ctxId);
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-ios-gain-route', { host: host[0].contextState, sources: sources.length, gains: gains.length, links: graph.links.filter((l) => l.contextId === ctxId).length, routed: bgmGains[0], element: vols.element, heapGains: gainVals, strayContexts: stray.map((c) => `${c.contextType}:${c.contextState}`) });
  }),
};

/** HARNESS-ONLY save mint (PP's mint in a separate ?inspect=1 context - recording proxies, no real audio). */
async function mintSave2013(browser, base) {
  const { context, R } = await newPhone(browser);
  try {
    await bootFresh(R, base, '&inspect=1&block=2013');
    await R(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
    await tapDesign(R, 640, 384, 800);
    let s = await poll(R, async () => { const v = await oracle(R); return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` }; }, 30000, 'mint settles');
    if (s.ds.rop6State === 'screenrate') {
      const sr = await R(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
      for (const r of [sr.touch1, sr.touchDecision]) await tapDesign(R, r.x + (r.w >> 1), r.y + (r.h >> 1), 500);
      await R.page.waitForTimeout(800);
    }
    s = await poll(R, async () => { const v = await oracle(R); return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` }; }, 30000, 'mint hub mounts');
    await dismissEntryGuide(R.page, 'mainmenu', { pointer: 'touch' });
    const opened = await R(() => {
      const sh = document.getElementById('rop6-shell');
      try { sh._rop6Hub.tap(247, 340); return { ok: true }; } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
    });
    assert.equal(opened.ok, true, 'mint opens the episode screen through the shell');
    await dismissEntryGuide(R.page, 'episode', { pointer: 'touch' });
    const entered = await R(() => {
      const sh = document.getElementById('rop6-shell');
      try { sh._rop6Episode.tapEpisodeEntry('new'); sh._rop6Hub.playEntry(); return { ok: true }; } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
    });
    assert.equal(entered.ok, true, 'mint enters play through the shell');
    await R.page.waitForTimeout(800);
    // [p6-INT6] RS mint (aua predates RS; mirrors PP/txf4): mint the MAP-3 autosave
    // (3002's op114 after 2013's ChangeMap(3)), not 2013@1's: Continue resumes the
    // SAVED MAP's band like the device, so a 2013@1 save lands the map-1 walk
    // (21000>21080>done) where the route music never plays.
    for (let taps = 0; taps < 300; taps += 1) {
      s = await oracle(R);
      if ((s.ds.rop6Save || '') === 'saved:3000') break;
      await tapDesign(R, 640, 384, 120);
    }
    const save = await R((k) => localStorage.getItem(k), SAVE_KEY);
    assert.ok(save && save.length > 100, 'mint earns a real autosave');
    const parsedSave = JSON.parse(save);
    assert.equal(parsedSave.dFiles?.d_000?.map ?? parsedSave.map, 'AwAAAP////8=', '[p6-INT6/RS] the minted save is ON MAP 3 (roomofprey6.save/2: map on dFiles.d_000; D-tail Map leg [Map+8 = 3, Map+0xc = -1])');
    return save;
  } finally { await context.close(); }
}

/** One step of the PP continue walk (taps/drags only; never wins anything for the player). */
async function walkStep(R, st) {
  const o = await oracle(R);
  const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
  const block = o.ds.rop6Block || '?';
  st.blocks = st.blocks || [];
  if (st.blocks[st.blocks.length - 1] !== block) st.blocks.push(block);
  const pop = o.ds.rop6Popup || '';
  if (pop && pop !== 'pending') {
    let ph = parseHits(o.ds.rop6PopupHits);
    if (!ph.length) { await tapDesign(R, 640, 384, 300); ph = parseHits((await oracle(R)).ds.rop6PopupHits); }
    for (const hb of ph.slice(0, 4)) { await tapDesign(R, hb.x + (hb.w >> 1), hb.y + (hb.h >> 1), 350); if (!((await oracle(R)).ds.rop6Popup || '')) break; }
    return 'popup';
  }
  if (waits.includes('choice')) {
    const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
    const r = rows.find((x) => x.name === 'row0') || rows[0];
    if (r) await tapDesign(R, r.x + (r.w >> 1), r.y + (r.h >> 1), 400);
    return 'choice';
  }
  if (waits.includes('qte')) {
    const kind = ((o.ds.rop6Verdict || '').split(':')[1] || '').trim();
    if (kind === 'slide') { await cdpDrag(R, 440, 384, 840, 384, 10); return 'qte-slide'; }
    if (kind === 'release') { for (let dg = 0; dg < 3; dg += 1) { if (dg % 2 === 0) await cdpDrag(R, 610, 384, 670, 384, 40); else await cdpDrag(R, 670, 384, 610, 384, 40); } return 'qte-release'; }
    await tapDesign(R, 640, 384, 350);
    return 'qte-tap';
  }
  if (waits.includes('talent') || waits.includes('minigame')) { st.park = `${waits.join('+')}:${block}`; return 'park'; }
  // [p6-AUA] no blind tap while nothing waits on the player: the script goes on by itself (the PP walk's settleMotion
  // rule), and a centre tap in a quiet gap can land on the field (fieldScreenTap, or the done-tap RunMapFirstScript
  // re-fire) and leave the route. Tap again only after ~6 s of nothing.
  if (waits.length === 0) {
    st.quiet = (st.quiet || 0) + 1;
    if (st.quiet < 20) { await R.page.waitForTimeout(300); return 'quiet'; }
  }
  st.quiet = 0;
  await tapDesign(R, 640, 384, 260);
  return 'tap';
}

/** Read-only route note for a failure message: the loop's cross path tail and the last tap leg. */
async function routeNote(R, st) {
  const o = await oracle(R);
  return `blocks ${JSON.stringify(st.blocks)}; play ${o.ds.rop6Play || ''}; cross ${(o.ds.rop6Cross || '').slice(-200)}; fire ${o.ds.rop6Fire || ''}`;
}

const rop6AuVoiceDuck = {
  id: 'rop6-au-voice-duck',
  title: 'AUA: on the continue route a voiced line plays its dialogue voice on VOICE slot 0, the music ducks to 0.7x while it plays and recovers when it ends',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const save = await mintSave2013(browser, baseUrl);
    const origin = new URL(baseUrl).origin;
    const { R, errs } = await newPhone(browser, { storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: SAVE_KEY, value: save }] }] } });
    await bootFresh(R, baseUrl);
    await toHub(R);
    await tapDesign(R, 1149, 195, 800); // hub Continue twin
    const o = await oracle(R);
    assert.equal(o.ds.rop6State, 'play', 'Continue enters play by touch');
    const st = {};
    let bgmUp = null;
    for (let i = 0; i < 260 && !bgmUp; i += 1) {
      await walkStep(R, st);
      const b = elOf(await audioSnap(R), 'rop6-snd-bgm');
      if (b && !b.paused && b.file === 's489.mp3' && b.t > 0.3) bgmUp = { i, b };
      if (st.park) break;
    }
    assert.ok(bgmUp, `the route music s489 plays (${bgmUp ? '' : await routeNote(R, st)})`);
    const quiet = async () => {
      for (let k = 0; k < 40; k += 1) {
        const s = await audioSnap(R);
        const v = elOf(s, 'rop6-snd-2:0');
        const fx1 = elOf(s, 'rop6-snd-1:1');
        const b = elOf(s, 'rop6-snd-bgm');
        if ((!v || v.paused) && (!fx1 || fx1.paused) && b && !b.paused) { await R.page.waitForTimeout(600); return elOf(await audioSnap(R), 'rop6-snd-bgm'); }
        await R.page.waitForTimeout(250);
      }
      return null;
    };
    const steady = await quiet();
    assert.ok(steady, 'a steady music level is reachable');
    let duck = null;
    for (let k = 0; k < 80 && !duck; k += 1) {
      await walkStep(R, st);
      const s = await audioSnap(R);
      const v = elOf(s, 'rop6-snd-2:0');
      const b = elOf(s, 'rop6-snd-bgm');
      if (v && !v.paused && !v.ended && v.t > 0 && b) duck = { v, b };
      if (st.park) break;
    }
    assert.ok(duck, `a dialogue voice played on VOICE slot 0 (${duck ? '' : await routeNote(R, st)})`);
    assert.ok(/\.mp3$/.test(duck.v.file) && !/^s\d+\.mp3$/.test(duck.v.file), `a voice file, not an SE (${duck.v.file})`);
    assert.ok(near(duck.v.vol, 1), `voice at mix(VOICE 100, 100) (${duck.v.vol})`);
    const vAdv = await advancing(R, 'rop6-snd-2:0', 400);
    assert.ok(vAdv.b.ended || vAdv.b.t > vAdv.a.t, 'the voice really plays (currentTime moves or it already ended)');
    assert.ok(duck.b.vol < steady.vol, `the music is ducked while the voice plays (${duck.b.vol} < ${steady.vol})`);
    assert.ok(near(duck.b.vol, steady.vol * 0.7, 0.02), `SetBgmVolDown: trunc(v*70/100) (${duck.b.vol} vs 0.7 x ${steady.vol})`);
    let released = null;
    for (let k = 0; k < 60 && !released; k += 1) {
      await R.page.waitForTimeout(250);
      const s = await audioSnap(R);
      const v = elOf(s, 'rop6-snd-2:0');
      const fx1 = elOf(s, 'rop6-snd-1:1');
      if (v && v.ended && (!fx1 || fx1.paused)) { await R.page.waitForTimeout(600); const s2 = await audioSnap(R); released = { v: elOf(s2, 'rop6-snd-2:0'), b: elOf(s2, 'rop6-snd-bgm') }; }
    }
    assert.ok(released, 'the voice reached its end');
    assert.ok(released.v.played > 0.3, `the whole voice was played (${released.v.played} s)`);
    assert.ok(near(released.b.vol, steady.vol), `the music recovered to its steady level when the voice ended (${released.b.vol} vs ${steady.vol})`);
    assert.equal(released.b.paused, false, 'the music never stopped');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-voice-duck', { blocks: st.blocks, steady: steady.vol, ducked: duck.b.vol, voice: duck.v.file, released: released.b.vol });
  }),
};

// ---------------------------------------------------------------------------------------------------------------------
// AUA3 M1/M2: the minigame terminal sounds on the phone (real touches, element state only).

/** Production staged entry (MG's enterStagedBlock, R-based): a fresh engine save staged at block N through the
 *  engine's own save writer — written through the gesture-free reader, so staging grants the page NO
 *  activation — then title -> ScreenRate -> hub -> continue, all by real touch. Returns when play runs at N. */
async function auEnterStagedBlock(R, base, block) {
  await R.page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  await R(async (N) => {
    const save = await import('/src/packs/rop6/core/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0);
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, block);
  await bootFresh(R, base, '');
  const r = await oracle(R);
  assert.ok((r.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (rop6Resume=${r.ds.rop6Resume})`);
  await toHub(R);
  await tapDesign(R, 1149, 195, 800); // hub-continue: rop6EnterPlay -> startBlock(N)
  const s = await poll(R, async () => {
    const v = await oracle(R);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 30000, `play starts (block ${block})`);
  assert.equal(s.ds.rop6Block, String(block), `play runs staged block ${block}`);
  return s;
}

/** Drain text/choice waits by touch until the minigame parks (MG's drainToMinigame, R-based). */
async function auDrainToMinigame(R, block, budget = 40) {
  await poll(R, async () => {
    const o = await oracle(R);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    return waits.length ? { ok: true, value: o } : { ok: false, detail: 'waits empty (entry settling)' };
  }, 15000, `waits surface (block ${block})`);
  let emptyStreak = 0;
  for (let i = 0; i < budget; i += 1) {
    const o = await oracle(R);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    if (waits.includes('minigame')) return o;
    if (waits.includes('choice')) {
      emptyStreak = 0;
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((x) => x.name.indexOf('row') === 0);
      assert.ok(rows.length >= 1, `choice rows published at block ${block}`);
      await tapDesign(R, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), 400);
      continue;
    }
    if (waits.includes('text')) {
      emptyStreak = 0;
      await tapDesign(R, 640, 384, 300);
      continue;
    }
    if (waits.length === 0) {
      const live = o.ds.rop6MinigameLive || '';
      if (live.indexOf('"terminal":true') >= 0) return o;
      emptyStreak += 1;
      if (emptyStreak >= 8) throw new Error(`drain stalled at block ${block}: waits empty, no minigame (state=${o.ds.rop6State} block=${o.ds.rop6Block})`);
      await R.page.waitForTimeout(500);
      continue;
    }
    throw new Error(`drain hit unexpected waits [${waits.join(',')}] at block ${block}`);
  }
  throw new Error(`drain budget spent at block ${block} without a minigame park`);
}

const auReadLive = async (R) => {
  const o = await oracle(R);
  const raw = o.ds.rop6MinigameLive || '';
  return raw ? JSON.parse(raw) : null;
};

async function auWaitLive(R, pred, timeoutMs, describe) {
  return poll(R, async () => {
    const live = await auReadLive(R);
    if (live && pred(live)) return { ok: true, value: live };
    return { ok: false, detail: `live=${JSON.stringify(live).slice(0, 120)}` };
  }, timeoutMs, describe);
}

async function auWaitWaitsClear(R, timeoutMs, describe) {
  return poll(R, async () => {
    const o = await oracle(R);
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    return waits.includes('minigame') ? { ok: false, detail: `waits=${waits.join(',')}` } : { ok: true, value: o };
  }, timeoutMs, describe);
}

/** The FX slot-2 element must play the expected shipped file (element state only; retries cover the harvest lag). */
async function auExpectSlot2(R, file, why) {
  let b = elOf(await audioSnap(R), 'rop6-snd-1:2');
  for (let i = 0; i < 15 && !(b && b.file === file && (b.played > 0 || !b.paused)); i += 1) {
    await R.page.waitForTimeout(200);
    b = elOf(await audioSnap(R), 'rop6-snd-1:2');
  }
  assert.equal(b.file, file, why);
  assert.ok(b.played > 0 || !b.paused, `${why} (plays)`);
  assert.ok(near(b.vol, 0.6), `${why} (0.6 at EFF 60, got ${b.vol})`);
  return b;
}

/** Parse the dial centre hit `C:cx,cy,60,160` (MG's parseDialC, R-agnostic). */
const auParseDialC = (hits) => {
  const m = /(?:^|;)C:(-?\d+),(-?\d+),(\d+),(\d+)/.exec(String(hits || ''));
  return m ? { cx: +m[1], cy: +m[2], lo: +m[3], hi: +m[4] } : null;
};

/** A polyline drag through CDP touch events (MG's cdpDragPath, R-based). */
async function auDragPath(R, pts, settleMs = 400) {
  const css = await R((dpts) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT6] DP PH-15 (aua predates it): CSS rect, not the backing store.
    return dpts.map(([lx, ly]) => ({ x: r.left + (lx * Math.floor(r.width)) / 1280, y: r.top + (ly * Math.floor(r.height)) / 768 }));
  }, pts);
  await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
  for (let i = 1; i < css.length; i += 1) {
    await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[i].x, y: css[i].y, id: 1 }] });
  }
  await R.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await R.page.waitForTimeout(settleMs * TK_SLOW);
}

/** One clockwise arc that EXITS the ring (unarm, no commit) for closed-loop dialling. */
async function auDialArcExit(R, cx, cy, radius, fromDeg, toDeg, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i += 1) {
    const a = (fromDeg + ((toDeg - fromDeg) * i) / steps) * Math.PI / 180;
    pts.push([cx + radius * Math.cos(a), cy - radius * Math.sin(a)]);
  }
  const aEnd = toDeg * Math.PI / 180;
  pts.push([cx + 200 * Math.cos(aEnd), cy - 200 * Math.sin(aEnd)]); // outside 160: move-outside unarms
  await auDragPath(R, pts);
  return (await oracle(R)).ds.rop6MinigameTap || '';
}

/** Dial wheel `wi` to `target` closed-loop (arcs + exit-ring stages, then a tap-commit). */
async function auDialWheelTo(R, cx, cy, wi, target) {
  const RR = 130;
  for (let guard = 0; guard < 10; guard += 1) {
    const live = await auReadLive(R);
    if (live.terminal) return live;
    assert.equal(live.wheelIdx, wi, `still dialling wheel ${wi}`);
    if (live.r5 === target) {
      await tapDesign(R, cx + RR, cy, 350); // press+lift on the ring commits the wheel
      const o = await oracle(R);
      assert.ok((o.ds.rop6MinigameTap || '').indexOf('dialLock:commit') >= 0, `wheel ${wi} commits (${o.ds.rop6MinigameTap})`);
      return auReadLive(R);
    }
    const err = (target - live.r5 + 50) % 50; // clockwise detents (clockwise = r5++, T @0x1fb482)
    const deg = Math.max(Math.min(err * 7.2, 60) - 1.5, 10);
    const leg = await auDialArcExit(R, cx, cy, RR, 90, 90 - deg, 10);
    assert.ok(leg.indexOf('move-outside-ring') >= 0, `stage arc unarms without commit (${leg})`);
  }
  throw new Error(`wheel ${wi} never reached r5 ${target}`);
}

const rop6AuMinigameKeypad = {
  id: 'rop6-au-minigame-keypad',
  title: 'AUA M1/M2: a keypad win by real touches sounds s200 and a cancel leaves the s457 close sound (close-only, no s203 fail) on FX slot 2 at 0.6',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au', 'minigame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    const tapCell = async (hits, name) => {
      const h = hits.get(name);
      assert.ok(h, `hit ${name} published (${[...hits.keys()].join(',')})`);
      await tapDesign(R, h.x + (h.w >> 1), h.y + (h.h >> 1), 250);
      return (await oracle(R)).ds.rop6MinigameTap || '';
    };
    // WIN at 9400: type "1189" + ENTER, all by touch (T228 u32@8=1087 -> bank text "1189", win 25).
    await auEnterStagedBlock(R, baseUrl, 9400);
    await auDrainToMinigame(R, 9400, 10);
    await auWaitLive(R, (l) => l.game === 'keypad', 15000, 'keypad parks');
    const hits = new Map(parseHits((await oracle(R)).ds.rop6MinigameHits).map((h) => [h.name, h]));
    for (const ch of '1189') {
      const leg = await tapCell(hits, `Key${ch}`);
      assert.ok(leg.indexOf(':key:') >= 0, `digit ${ch} routes (${leg})`);
    }
    const eleg = await tapCell(hits, 'KeyEnter');
    assert.ok(eleg.indexOf(':enter') >= 0, `ENTER routes (${eleg})`);
    const term = await auWaitLive(R, (l) => l.terminal === true, 20000, 'keypad win terminal');
    assert.equal(term.verdictScp, 25, 'keypad win fires scp 25');
    await auWaitWaitsClear(R, 15000, 'keypad win releases the park');
    await auExpectSlot2(R, 's200.mp3', 'minigame_keypad_success = SET_03 row 151, id 200 (bl @T 0x1ff0de)');
    // CANCEL at 9400 (fresh boot): the cancel twin by touch — the linked close plays, the harvest stays quiet.
    await auEnterStagedBlock(R, baseUrl, 9400);
    await auDrainToMinigame(R, 9400, 10);
    await auWaitLive(R, (l) => l.game === 'keypad', 15000, 'keypad parks (cancel boot)');
    const hits2 = new Map(parseHits((await oracle(R)).ds.rop6MinigameHits).map((h) => [h.name, h]));
    const cleg = await tapCell(hits2, 'CancelBtn');
    assert.ok(cleg.indexOf(':cancel') >= 0, `cancel routes (${cleg})`);
    const term2 = await auWaitLive(R, (l) => l.terminal === true, 20000, 'keypad cancel terminal');
    assert.equal(term2.verdictScp, 26, 'keypad cancel fires scp 26');
    await auWaitWaitsClear(R, 15000, 'keypad cancel releases the park');
    await auExpectSlot2(R, 's457.mp3', 'minigame_keypad_close_btn (linked form 11) is the cancel-only sound: no s203 fail replaced it');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-minigame-keypad', { win: term.verdictScp, cancel: term2.verdictScp });
  }),
};

const rop6AuMinigameDial = {
  id: 'rop6-au-minigame-dial',
  title: 'AUA MF1: a dial wheel commit by real touches sounds s148 (dial_match) and the win harvest sounds s87 on FX slot 2 at 0.6',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'audio', 'au', 'minigame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async ({ baseUrl }) => withPolicyBrowser(async (browser) => {
    const { R, errs } = await newPhone(browser);
    await auEnterStagedBlock(R, baseUrl, 222075);
    await auDrainToMinigame(R, 222075, 10);
    await auWaitLive(R, (l) => l.game === 'dialLock' && l.mode === 0, 15000, 'dial intro runs to mode 0');
    const dc = auParseDialC((await oracle(R)).ds.rop6MinigameHits);
    assert.ok(dc, 'dial centre published');
    // COMMIT wheel 0 by real touches (staging arcs unarm; the ring tap commits) -> s148 dial_match.
    await auDialWheelTo(R, dc.cx, dc.cy, 0, 6);
    await auExpectSlot2(R, 's148.mp3', 'minigame_diallock_dial_match = SET_03 row 158, id 148 (tail b.w @T 0x1fb0fa)');
    await auDialWheelTo(R, dc.cx, dc.cy, 1, 33);
    await auDialWheelTo(R, dc.cx, dc.cy, 2, 35);
    const term = await auWaitLive(R, (l) => l.terminal === true, 20000, 'dial win terminal');
    assert.equal(term.verdictScp, 76, 'dial win fires scp 76');
    await auWaitWaitsClear(R, 15000, 'dial win releases the park');
    await auExpectSlot2(R, 's87.mp3', 'minigame_diallock_success = SET_03 row 159, id 87 (bl @T 0x1faf06)');
    assert.deepEqual(errs, [], 'no page errors');
    return cov('rop6-au-minigame-dial', { commit: 's148', win: term.verdictScp });
  }),
};

export const cases = [
  rop6AuBlockedRetry,
  rop6AuTitleBgm,
  rop6AuUiTap,
  rop6AuUiScreens,
  rop6AuOptionVolumeReload,
  rop6AuLifecycle,
  rop6AuIosGainRoute,
  rop6AuVoiceDuck,
  rop6AuMinigameKeypad,
  rop6AuMinigameDial,
];
