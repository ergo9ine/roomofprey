/** RoP6 (회색도시 2) [p6-RS] production cases: CONTINUE RESUMES THE SAVED MAP,
 *  an old save still loads (named legacy lane), and the DC transfer modal
 *  stays on screen frame after frame; plus one timing measurement (inspect
 *  context, rop6-rs-hold-wall-time): [P6-C04] the ShowField hold is reported
 *  overdue after 19.8 s (600 guest ticks) of real wall time under the TK
 *  stepper and fires nothing until the record lands. Record:
 *  .analysis/rop6/audit/RS1-resume.md.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-rs-cases.mjs node scripts/qa-headless.mjs --filter rop6-rs- --workers 1
 *
 *  Every player leg is production mode (?game=6, NO ?inspect=1) driven by a
 *  REAL touchscreen gesture (hasTouch profile) or real typing into the
 *  game's own DOM inputs. Observation (canvas dataset + sampled pixels) never
 *  drives. Two labelled HARNESS-ONLY staging legs (PP/MG precedents), neither
 *  of which is a player proof:
 *   - the map-20 SAVE MINT (inspect context): the StartGame goal lane
 *     (?episode=0&goal=24 = mission row 24's Start: SET_16 row 24 word+8 =
 *     1020 fired raw) entered through the shell's playEntry, then REAL taps
 *     through the dialogue until the band's own op114 autosave lands on map
 *     20 — the engine's own save writer; the bytes are transplanted into a
 *     fresh production boot (row 24's Start is not touch-reachable yet:
 *     track EP);
 *   - the PRE-RS SAVE (the MG lane's precedent): an envelope written in-page
 *     through the engine's own writeRoP6Save WITHOUT the new `map` leg, i.e.
 *     exactly what every save before this track looks like;
 *   - NETWORK TIMING (rop6-rs-continue-pending): the route holds map 20's
 *     record file (the shipped bytes) until the test releases it, so the
 *     Continue tap meets a record that is still landing.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop6FieldRecord } from '../../src/packs/rop6/host/boot.js';
import { rop6SaveSlotView } from '../../src/packs/rop6/core/save.js'; // [P6-C09] the v1 projection of the default episode's D file
import { createRoP6SlmResolver } from '../../src/packs/rop6/render/field.js';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');
// [p6-TK] the game ticks at the guest's fixed 30 fps (it ticked once per 60 Hz
// rAF before TK): a settle that covered N guest frames needs up to 2x the real
// time (the PP lane's one knob, same value). No assertion depends on it.
const TK_SLOW = 2;
/** [p6-ID] the shipped record of map id `m`, through the ONE resolver (0.bin
 *  child index i carries map id ids[i]; index != id from 312). */
function shippedRecord(m) {
  const res = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '0.bin'))));
  const f = res.fileOf(m);
  if (f.refusal) throw new Error(`map ${m}: ${f.refusal}`);
  return rop6FieldRecord(new Uint8Array(fs.readFileSync(path.join(A6, ...f.path.split('/')))), m);
}

/** [P6-C04] (was [p6-RS] V-RS mustFix 1) — the ShowField overdue-report
 *  threshold (boot.js ROP6_FIELD_HOLD_FRAMES, guest ticks) and the guest tick
 *  (stepper.js ROP6_FRAME_PERIOD_MS = 33 ms, cNixSystem::SetFps 1000/30
 *  @0x297a5c): the overdue report comes after 600 x 33 = 19800 ms of REAL wall
 *  time ([p6-INT5] VD reconciliation: 300 -> 600), and never fires a stale
 *  band. The literals are the device-derived values the unit suite pins
 *  against the modules; this lane measures what the running app does with
 *  them. */
const RS_HOLD_TICKS = 600;
const RS_TICK_MS = 33;

const MOBILE_CONTEXT_OPTIONS = {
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
    return { ds: d, cw: canvas ? canvas.width : null, ch: canvas ? canvas.height : null };
  });
}

async function poll(page, fn, timeoutMs, describe) {
  const t0 = Date.now();
  let last = '';
  for (;;) {
    const r = await fn();
    if (r.ok) return r.value;
    last = r.detail;
    if (Date.now() - t0 > timeoutMs * TK_SLOW) throw new Error('poll-timeout: ' + describe + ' :: ' + last); // [p6-TK] guest-frame waits take up to 2x
    await page.waitForTimeout(150);
  }
}

/** A design-space tap through the real gesture path; asserts canvas hit. */
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT3] DP PH-15: the backing is css x min(dpr, 2); rop6ToDesign divides by the CSS
    // size, so a design tap maps through the CSS rect (was c.width/c.height: 2x on the phone).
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
  await page.goto(base + '/?game=6' + (query || ''), { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play' || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: 'state=' + s.ds.rop6State + ' paint=' + (s.ds.rop6Paint || '-') };
  }, 120000, 'boot settles');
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

/** Title -> (ScreenRate) -> hub, production, by real touch. */
async function titleToHub(page) {
  await tapDesign(page, 640, 384, 'touch', 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
  }
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'mainmenu' && /^hub:/.test(String(v.ds.rop6Mainmenu || '')) ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' hub=' + (v.ds.rop6Mainmenu || '-') };
  }, 30000, 'hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  return s;
}

/** The player's dialogue hands: tap text / strike a popup's dismiss rect;
 *  NEVER taps while the field is idle (that would be a field tap). Stops
 *  when `until(o)` holds with no waits up. */
async function drainDialogue(page, until, budget, describe) {
  let o = await oracle(page);
  for (let i = 0; i < budget; i += 1) {
    o = await oracle(page);
    if (String(o.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
      o = await oracle(page);
    }
    const waits = String(o.ds.rop6Waits || '').split(',').filter(Boolean);
    const pop = o.ds.rop6Popup || '';
    if (!waits.length && (!pop || pop === 'pending') && until(o)) return o;
    if (pop && pop !== 'pending') {
      // A live popup is modal: its dismiss rect when published, else a centre
      // tap (the overlay eats it before the field — PP continueWalk's leg).
      const ph = parseHits(o.ds.rop6PopupHits || '');
      if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 'touch', 350);
      else await tapDesign(page, 640, 384, 'touch', 350);
    } else if (waits.includes('text') || waits.includes('itempop') || waits.includes('printpopup')) {
      await tapDesign(page, 640, 384, 'touch', 260);
    } else if (waits.includes('qte') || waits.includes('minigame') || waits.includes('choice')) {
      throw new Error(`${describe}: an unplanned ${waits.join('+')} park at block ${o.ds.rop6Block} (no verdict is ever harness-won)`);
    } else {
      await page.waitForTimeout(200 * TK_SLOW);
    }
  }
  throw new Error(`${describe}: budget spent (block=${o.ds.rop6Block} waits=${o.ds.rop6Waits} play=${o.ds.rop6Play} save=${o.ds.rop6Save})`);
}

/** HARNESS (inspect context): a fresh boot on the StartGame goal lane
 *  (?episode=0&goal=24 = mission row 24's Start) taken to the hub, ready for
 *  the shell's playEntry (which fires SET_16 row 24's 1020 raw). */
async function goal24Hub(page, base) {
  const q = '&inspect=1&episode=0&goal=24';
  await bootFresh(page, base, q);
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  await bootFresh(page, base, q);
  await page.evaluate(() => { const sh = document.getElementById('rop6-shell'); if (sh) sh.style.display = 'none'; });
  await tapDesign(page, 640, 384, 'touch', 800, false);
  const s = await poll(page, async () => {
    const v = await oracle(page);
    return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'mint settles');
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) {
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
    }
    await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
    }, 30000, 'mint hub');
  }
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
}

/** HARNESS-ONLY save mint (see header): the map-20 save, earned by real taps
 *  through the engine's own lanes; returns the envelope string. */
async function mintMap20(page, base) {
  await goal24Hub(page, base);
  let s;
  const entered = await page.evaluate(() => {
    try { document.getElementById('rop6-shell')._rop6Hub.playEntry(); return { ok: true }; } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, `mint enters play through the shell (${entered.text || ''})`);
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6EntryLane || '-') };
  }, 30000, 'mint play starts');
  assert.match(String(s.ds.rop6EntryLane || ''), /^epigoal:24->1020$/, 'the goal lane fired SET_16 row 24 (1020) raw');
  const end = await drainDialogue(page, (o) => o.ds.rop6Save === 'saved:20000' && String(o.ds.rop6Swap || '') === '20:20000' && /^done:/.test(String(o.ds.rop6Play || '')), 400, 'mint');
  const store = await page.evaluate(() => localStorage.getItem('roomofprey6.save'));
  assert.ok(store && store.length > 100, 'the mint earned a real autosave');
  const env = rop6SaveSlotView(JSON.parse(store)); // [P6-C09] the Map leg is a D-record key
  assert.equal(env.map, 'FAAAAP////8=', 'the envelope carries the D-tail Map leg [Map+8 = 20, Map+0xc = -1]');
  return { env: store, mintBlock: end.ds.rop6Block };
}

/** The HUD twin rects, node-read from the shipped form-1 records (the TL
 *  talkTwinPoint precedent): the finger's FIRST strike needs no publish. */
async function hudTwinRect(name, inputs) {
  const hud = await import('../../src/packs/rop6/ui/hud.js');
  const forms = await import('../../src/packs/rop6/ui/forms.js');
  const R = path.join(A6, 'blobs', 'gameui.png');
  const info = new Uint8Array(fs.readFileSync(path.join(R, '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(R, '1_0.bin')));
  const mount = hud.mountRoP6Hud(forms.parseRoP6Form(fb, { formIndex: 0 }), fb, info);
  const hits = hud.hitsRoP6Hud(hud.showRoP6Hud({ mount, ...inputs }));
  const h = hits.find((t) => t.name === name);
  assert.ok(h, `${name} ships in the HUD form`);
  return h;
}

export const cases = [
  {
    id: 'rop6-rs-continue-map20',
    title: 'P6-RS: a game saved ON MAP 20 (real play) continues ON MAP 20 by touch after a reload — ShowField(Map+8) + band 20000 (never map 1, never the port block) — and a field tap there fires in band 20000',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 300000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      const mint = await mintMap20(page, baseUrl);
      // ---- production: reload with the save, Continue by touch ----
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, mint.env);
      const b0 = await bootFresh(page, baseUrl, '');
      assert.equal(b0.ds.rop6ResumeMap, '20:-1', 'the boot read the Map leg (LoadDData @0x1f0398/@0x1f03b2 words)');
      assert.equal(b0.ds.rop6Resume, '20000:saved', 'the port position (kept for the legacy lane)');
      const hub = await titleToHub(page);
      assert.match(String(hub.ds.rop6Mainmenu || ''), /^hub:\d+:epi/, 'a save is present, so Continue shows');
      assert.equal(String(hub.ds.rop6Field || '').indexOf('ready:1:2000'), 0, `before Continue the host shows field 1 — the HT finding’s start state (${hub.ds.rop6Field || '-'})`);
      await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1 the hub Continue twin ANCHORED (m_pnlTouch_ContinueBtn (1019,151,261,88))
      const c = await poll(page, async () => {
        const v = await oracle(page);
        // rop6Swap is published by the NEXT tick body (the fire itself sets the
        // state and the lane): wait for it, then assert what it says.
        return v.ds.rop6State === 'play' && /^device:/.test(String(v.ds.rop6ResumeLane || '')) && v.ds.rop6Swap ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') + ' swap=' + (v.ds.rop6Swap || '-') + ' hit=' + (v.ds.rop6MainmenuHit || '-') };
      }, 30000, 'Continue runs the device lane');
      assert.equal(c.ds.rop6MainmenuHit, 'continue', 'the canvas tap hit the Continue twin');
      assert.equal(c.ds.rop6EntryVia, 'hub-continue', 'the MainMenu leg (StartGame(0,0,..) @0x1e2d4e)');
      assert.match(String(c.ds.rop6ResumeLane), /^device:20:20000->20000:map-first-band$/, 'ShowField(Map+8 = 20) armed band 20000 and RunMapFirstScript fired it');
      assert.equal(String(c.ds.rop6Swap || ''), '20:20000', 'THE SHOWN MAP IS 20 (the ShowField swap) — not field 1');
      const band = Number(String(c.ds.rop6Block || ''));
      assert.ok(band >= 20000 && band < 21000, `play runs in band 20000 (block ${c.ds.rop6Block})`);
      // The band drains by the player's dialogue taps; then the field idles.
      const idle = await drainDialogue(page, (o) => /^done:/.test(String(o.ds.rop6Play || '')), 200, 'continue drain');
      assert.equal(String(idle.ds.rop6Swap || ''), '20:20000', 'still on map 20 at the idle field');
      // A FIELD TAP THERE: uid3, map 20's west trigger (the one eventable
      // whose centre no other eventable rect covers) — its rect from the live
      // publish (field-space; screen = field - cam), its script number from
      // the SHIPPED record (u32@+0x2c via rop6FieldRecord). A frontier tap at
      // (640,30) — the PP refresh point, outside every map-20 eventable rect —
      // publishes the rects.
      const rec = shippedRecord(20);
      assert.equal(rec.band, 20000, 'the shipped map-20 record’s band (root u32@+0x20)');
      const scriptOf = new Map(rec.objects.map((o) => [`uid${o.uid}`, o.scriptNo]));
      assert.ok(scriptOf.has('uid3'), 'map 20 ships an eventable uid3');
      await tapDesign(page, 640, 30, 'touch', 500);
      const f = await poll(page, async () => {
        const v = await oracle(page);
        const h = parseHits(v.ds.rop6FieldHits || '').find((x) => x.name === 'uid3' && x.w > 0);
        return h ? { ok: true, value: { v, h } } : { ok: false, detail: 'hits=' + (v.ds.rop6FieldHits || '-') + ' fire=' + (v.ds.rop6Fire || '-') };
      }, 15000, 'uid3’s live rect is published');
      // [P6-UI-11] the refresh tap on empty sky is the clean miss `tap:field:rop6-field-tap-miss` —
      // still "fired nothing": assert no NUMERIC field block fired (`tap:field:<digits>`), not the prefix.
      assert.ok(!/^tap:field:\d+/.test(String(f.v.ds.rop6Fire || '')), `the refresh tap fired no field block (${f.v.ds.rop6Fire || '-'})`);
      const cam = /^(-?\d+),(-?\d+)$/.exec(String(f.v.ds.rop6FieldCam || '0,0'));
      const cx = cam ? +cam[1] : 0, cy = cam ? +cam[2] : 0;
      await tapDesign(page, f.h.x + (f.h.w >> 1) - cx, f.h.y + (f.h.h >> 1) - cy, 'touch', 500);
      const fired = await poll(page, async () => {
        const v = await oracle(page);
        return /^tap:field:/.test(String(v.ds.rop6Fire || '')) ? { ok: true, value: v } : { ok: false, detail: 'fire=' + (v.ds.rop6Fire || '-') };
      }, 15000, 'the field tap fires');
      assert.equal(fired.ds.rop6Fire, `tap:field:${rec.band + scriptOf.get(f.h.name)}`, `${f.h.name} fires its script in the RESTORED band (map 1’s 2000 is gone)`);
      assert.deepEqual(errs, [], 'no page errors on the continue path');
      ctx.record({ case: 'rop6-rs-continue-map20', mintBlock: mint.mintBlock, lane: c.ds.rop6ResumeLane, swap: c.ds.rop6Swap, fire: fired.ds.rop6Fire });
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-map20'] }, lane: c.ds.rop6ResumeLane, fire: fired.ds.rop6Fire };
    },
  },
  {
    id: 'rop6-rs-continue-pending',
    title: 'P6-RS (merge with ID): Continue tapped while the saved map’s record is still landing WAITS (lane pending:20, the hub stays) and fires ShowField(20) + band 20000 when it lands — through the ONE [p6-ID] record fetch (a single request for map 20)',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save', 'id'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 300000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      const mint = await mintMap20(page, baseUrl);
      // HARNESS (network timing only): from here on map 20's record file (the
      // one the [p6-ID] resolver names) is HELD until the test releases it, so
      // the boot's warm-up cannot land it before the Continue tap. The bytes
      // served are the shipped ones. Registered after the shim, so it wins.
      const f20 = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '0.bin')))).fileOf(20);
      assert.equal(f20.refusal, undefined, 'map 20 has a shipped record file');
      const bytes20 = fs.readFileSync(path.join(A6, ...f20.path.split('/')));
      let release = null;
      const held = new Promise((res) => { release = res; });
      let hits = 0;
      await page.route((url) => url.pathname === `/assets6/${f20.path}`, async (route) => {
        hits += 1;
        await held;
        return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: bytes20 });
      });
      try {
        // ---- production: reload with the save, Continue by touch ----
        await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
        await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, mint.env);
        const b0 = await bootFresh(page, baseUrl, '');
        assert.equal(b0.ds.rop6ResumeMap, '20:-1', 'the boot read the Map leg');
        const hub = await titleToHub(page);
        assert.ok(!/\+20:/.test(String(hub.ds.rop6Resident || '')), `map 20 is not resident yet (${hub.ds.rop6Resident || '-'})`);
        await tapDesign(page, 1149, 195, 'touch', 400); // [p6-VPF] F1 the hub Continue twin ANCHORED
        const p = await poll(page, async () => {
          const v = await oracle(page);
          return String(v.ds.rop6ResumeLane || '') === 'pending:20' ? { ok: true, value: v } : { ok: false, detail: 'lane=' + (v.ds.rop6ResumeLane || '-') + ' state=' + v.ds.rop6State + ' hit=' + (v.ds.rop6MainmenuHit || '-') };
        }, 15000, 'Continue waits for the record');
        assert.equal(p.ds.rop6MainmenuHit, 'continue', 'the canvas tap hit the Continue twin');
        assert.notEqual(p.ds.rop6State, 'play', 'nothing fires while the record is landing (the hub stays)');
        release();
        const c = await poll(page, async () => {
          const v = await oracle(page);
          // the fire lands in the record promise (state + lane now); rop6Swap is
          // published by the next tick body: wait for it, then assert it.
          return v.ds.rop6State === 'play' && /^device:/.test(String(v.ds.rop6ResumeLane || '')) && v.ds.rop6Swap ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') + ' swap=' + (v.ds.rop6Swap || '-') };
        }, 30000, 'the record lands and Continue fires');
        assert.match(String(c.ds.rop6ResumeLane), /^device:20:20000->20000:map-first-band$/, 'ShowField(20) armed band 20000 and RunMapFirstScript fired it (no stale band)');
        assert.equal(String(c.ds.rop6Swap || ''), '20:20000', 'the shown map is 20');
        assert.equal(c.ds.rop6EntryVia, 'hub-continue');
        assert.ok(String(c.ds.rop6SlmFiles || '').split('|').includes(`20@${f20.file}:20`), `the record came through the [p6-ID] lane (rop6SlmFiles=${c.ds.rop6SlmFiles || '-'})`);
        assert.equal(hits, 1, 'ONE request for map 20: the warm-up and the Continue share the [p6-ID] fetch');
        assert.deepEqual(errs, [], 'no page errors on the pending continue');
        ctx.record({ case: 'rop6-rs-continue-pending', lane: c.ds.rop6ResumeLane, hits });
        return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-pending'] }, lane: c.ds.rop6ResumeLane, hits };
      } finally {
        release();
      }
    },
  },
  {
    id: 'rop6-rs-continue-legacy',
    title: 'P6-RS: a PRE-RS save (no Map leg) still loads and continues by touch exactly as before — the saved port block on the shown field — and the lane is NAMED legacy:no-map-tail',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save', 'legacy'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 180000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      // HARNESS-ONLY: an envelope exactly like every save written before this
      // track (the engine's own writer, no `map` extra) at block 2013.
      const wrote = await page.evaluate(async () => {
        const save = await import('/src/packs/rop6/core/save.js');
        try { localStorage.clear(); } catch (e) { /* noop */ }
        const gs = save.createRoP6GameSwitch({});
        gs.setCurEpisodeIdx(0); // the hub Continue twin gates on a save epi >= 0
        const vmBlob = new TextEncoder().encode(JSON.stringify({ block: 2013, frame: 0, clear: [0, 0, 0] }));
        save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
        const env = save.rop6SaveSlotView(JSON.parse(localStorage.getItem('roomofprey6.save'))); // [P6-C09] D-record keys live in dFiles
        return { hasMap: Object.prototype.hasOwnProperty.call(env, 'map') };
      });
      assert.equal(wrote.hasMap, false, 'the staged envelope has no Map leg (a pre-RS save)');
      const b0 = await bootFresh(page, baseUrl, '');
      assert.equal(b0.ds.rop6ResumeMap, 'legacy:no-map-tail', 'the boot names the missing leg');
      assert.equal(b0.ds.rop6Resume, '2013:saved', 'the old position still reads');
      await titleToHub(page);
      await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1 ANCHORED continue twin
      const c = await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') };
      }, 30000, 'the legacy continue starts play');
      assert.equal(c.ds.rop6ResumeLane, 'legacy:no-map-tail', 'the legacy lane is NAMED');
      assert.equal(c.ds.rop6Block, '2013', 'the old save resumes its saved block, as before');
      assert.equal(c.ds.rop6EntryVia, 'hub-continue');
      assert.deepEqual(errs, [], 'no page errors on the legacy path');
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-legacy'] }, block: c.ds.rop6Block };
    },
  },
  {
    id: 'rop6-rs-dc-modal-frames',
    title: 'P6-RS (TK F3): the DC transfer modal opened by the console’s own command STAYS ON SCREEN — its OK button pixels are on the canvas in 8 consecutive animation frames — and a real tap on it closes it',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'transfer', 'paint'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 180000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
      await bootFresh(page, baseUrl, '');
      await titleToHub(page);
      // hub -> episode screen -> the coupon AddBtn -> form 37 -> token -> submit
      // -> the console opens (task-48 4106, gate 3) — all real touch + typing.
      await tapDesign(page, 247, 340, 'touch', 700);
      await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6State === 'episode' ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
      }, 20000, 'episode screen');
      await dismissEntryGuide(page, 'episode', { pointer: 'touch' });
      await poll(page, async () => {
        const v = await oracle(page);
        if (v.ds.rop6Coupon === 'recommend:shown') return { ok: true, value: v };
        await tapDesign(page, 107, 350, 'touch', 600); // the AddBtn (re-tapped until its forms streamed in)
        return { ok: false, detail: 'coupon=' + (v.ds.rop6Coupon || '-') + ' fire=' + (v.ds.rop6Fire || '-') };
      }, 30000, 'AddBtn opens form 37');
      await tapDesign(page, 741, 224, 'touch', 500);
      await page.locator('#rop6-eb-field').waitFor({ state: 'visible', timeout: 10000 });
      await page.locator('#rop6-eb-field').click();
      await page.keyboard.type('TOKEN9');
      await tapDesign(page, 1052, 224, 'touch', 700);
      await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6Console === 'open' ? { ok: true, value: v } : { ok: false, detail: 'console=' + (v.ds.rop6Console || '-') };
      }, 20000, 'the console opens');
      // The console's own command (device: "undo import" -> UNDO_IMPORT ->
      // requestUndo @047f68; no undo file -> the result dialog).
      await page.locator('#rop6-eb-cmd').fill('undo import');
      await page.keyboard.press('Enter');
      const dlg = await poll(page, async () => {
        const v = await oracle(page);
        return /^result:/.test(String(v.ds.rop6Transfer || '')) ? { ok: true, value: v } : { ok: false, detail: 'transfer=' + (v.ds.rop6Transfer || '-') + ' console=' + (v.ds.rop6Console || '-') };
      }, 20000, 'the transfer result dialog opens');
      assert.match(String(dlg.ds.rop6Transfer), /^result:이전 세이브로 되돌리기/, 'the device undo-none dialog (T_UNDO_TITLE 0x324c)');
      // Observation: the dialog's published hit (design px) — never a driver.
      const ok = await page.evaluate(() => (document.getElementById('rop6-shell')._rop6Transfer.state().hits || []).find((h) => h.id === 'result-ok') || null);
      assert.ok(ok && ok.w > 40 && ok.h > 20, `the OK hit is published (${JSON.stringify(ok)})`);
      // 8 consecutive animation frames: sample a strip inside the OK button
      // (left of its centred label) AFTER the frame's own paints ran (a rAF
      // callback queued now runs after the loop's callbacks of that frame).
      // The button is the port's buttonBg #4a4230 = (74,66,48).
      const frames = await page.evaluate(async (hit) => {
        const c = document.getElementById('game');
        const x2 = c.getContext('2d');
        const sx = c.width / 1280;
        const sy = c.height / 768;
        const px = Math.round((hit.x + 6) * sx);
        const py = Math.round((hit.y + hit.h / 2 - 6) * sy);
        const pw = Math.max(2, Math.round(14 * sx));
        const ph = Math.max(2, Math.round(12 * sy));
        const out = [];
        for (let i = 0; i < 8; i += 1) {
          await new Promise((res) => requestAnimationFrame(() => res()));
          const d = x2.getImageData(px, py, pw, ph).data;
          let match = 0;
          let n = 0;
          for (let k = 0; k < d.length; k += 4) {
            n += 1;
            if (Math.abs(d[k] - 74) <= 2 && Math.abs(d[k + 1] - 66) <= 2 && Math.abs(d[k + 2] - 48) <= 2) match += 1;
          }
          out.push({ match, n });
        }
        return out;
      }, ok);
      for (let i = 0; i < frames.length; i += 1) {
        assert.ok(frames[i].n > 0 && frames[i].match === frames[i].n, `frame ${i}: the OK button pixels are ON the canvas (${frames[i].match}/${frames[i].n} at #4a4230)`);
      }
      // A real tap on the visible button closes it (the modal's own route).
      await tapDesign(page, ok.x + (ok.w >> 1), ok.y + (ok.h >> 1), 'touch', 500);
      const closed = await poll(page, async () => {
        const v = await oracle(page);
        return String(v.ds.rop6Transfer || '') === 'idle' ? { ok: true, value: v } : { ok: false, detail: 'transfer=' + (v.ds.rop6Transfer || '-') };
      }, 15000, 'the dialog closes on its OK');
      assert.equal(closed.ds.rop6TransferTap, 'result-ok', 'the tap routed to the modal’s OK');
      assert.deepEqual(errs, [], 'no page errors on the transfer path');
      ctx.record({ case: 'rop6-rs-dc-modal-frames', frames });
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-dc-modal-frames'] }, frames: frames.length };
    },
  },
  {
    id: 'rop6-rs-hold-wall-time',
    title: 'P6-C04 (HL-04; was P6-RS V-RS mustFix 1): a ShowField moment whose record is still landing HOLDS — after 600 guest ticks = 19.8 s of REAL wall time it is REPORTED overdue (seam rop6-field-load-timeout:20:record) and fires NOTHING; when the record lands the SAME moment fires map 20\'s band 20000',
    layer: 'browser-live',
    tags: ['mobile', 'rop6', 'game6', 'rs', 'hold', 'clock'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 180000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      // HARNESS (inspect context, a timing measurement — never a player proof): map 20's record
      // file (the one the [p6-ID] resolver names) is HELD until the test releases it (the
      // rop6-rs-continue-pending pattern; the bytes served are the shipped ones). Registered
      // after the shim, so it wins.
      const f20 = createRoP6SlmResolver(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '0.bin')))).fileOf(20);
      assert.equal(f20.refusal, undefined, 'map 20 has a shipped record file');
      const bytes20 = fs.readFileSync(path.join(A6, ...f20.path.split('/')));
      let release = null;
      const held = new Promise((res) => { release = res; });
      await page.route((url) => url.pathname === `/assets6/${f20.path}`, async (route) => {
        await held;
        return route.fulfill({ status: 200, contentType: 'application/octet-stream', body: bytes20 });
      });
      try {
        const errs = collectErrors(page);
        await goal24Hub(page, baseUrl);
        const m = await page.evaluate(() => new Promise((resolve) => {
          const sh = document.getElementById('rop6-shell');
          const canvas = document.getElementById('game');
          const host = sh._rop6Host;
          const clock = () => (typeof host.clock === 'function' ? host.clock() : null);
          const out = { first: null, maxFrames: 0, report: null, errors: [] };
          const tEnd = performance.now() + 60000;
          const step = (ts) => {
            try {
              const h = host.play.holdField();
              const c = clock();
              if (h && !out.first) out.first = { ts, frames: h.frames, map: h.map, run: c ? c.run : null, forgiven: c ? c.forgiven : null };
              if (h) out.maxFrames = Math.max(out.maxFrames, h.frames);
              const rf = host.play.refusal;
              if (host.play.status === 'seam' && rf && rf.kind === 'load') {
                const cs = host.play.crossState();
                out.report = { ts, name: rf.name, frames: h ? h.frames : null, run: c ? c.run : null, forgiven: c ? c.forgiven : null, play: canvas.dataset.rop6Play || '', staleFires: cs.staleFires, arm: host.play.ingameArm(), path: cs.path.join('>') };
                resolve(out);
                return;
              }
            } catch (err) { out.errors.push(String(err && err.message ? err.message : err).slice(0, 120)); }
            if (performance.now() > tEnd) { resolve(out); return; }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
          try { sh._rop6Hub.playEntry(); } catch (err) { out.errors.push(`playEntry:${String(err && err.message ? err.message : err).slice(0, 120)}`); }
        }));
        ctx.record({ case: 'rop6-rs-hold-wall-time', m });
        assert.deepEqual(m.errors, [], 'the sampler and the entry ran clean');
        assert.ok(m.first && m.first.map === 20, `the owed ShowField moment for map 20 holds (${JSON.stringify(m.first)})`);
        assert.ok(m.report, `the hold was reported overdue within 60 s (maxFrames=${m.maxFrames})`);
        assert.equal(m.report.name, 'rop6-field-load-timeout:20:record');
        assert.ok(m.report.frames >= RS_HOLD_TICKS + 1 && m.report.frames <= RS_HOLD_TICKS + 2, `reported on held tick 601 (+1 when two ticks share a display frame): ${m.report.frames}`);
        assert.equal(m.report.play, 'seam:rop6-field-load-timeout:20:record', 'the existing refusal surface (rop6Play) carries it');
        assert.equal(m.report.staleFires, 0, 'nothing fired record-less');
        assert.equal(m.report.arm, 1, 'the one-shot arm is still owed');
        assert.ok(!/show-field:/.test(m.report.path), `no stale band (${m.report.path})`);
        // The WALL time: (RS_HOLD_TICKS + 1 - first.frames) ticks of 33 ms separate the first
        // observation and the report (same stepper reasoning as the stale measurement it replaces).
        const expectMs = (RS_HOLD_TICKS + 1 - m.first.frames) * RS_TICK_MS;
        const wall = m.report.ts - m.first.ts;
        const forgiven = m.first.forgiven === null || m.report.forgiven === null ? null : m.report.forgiven - m.first.forgiven;
        assert.ok(wall >= expectMs - 2 * RS_TICK_MS - 17, `the hold lasted ${Math.round(wall)} ms of wall time >= ${expectMs} ms less a late first frame`);
        if (forgiven === 0) assert.ok(wall <= expectMs + 120, `with no stall forgiven the report came ${Math.round(wall)} ms in, within frame jitter of ${expectMs} ms`);
        if (m.first.run !== null && m.report.run !== null) {
          assert.ok(Math.abs((m.report.run - m.first.run) - (RS_HOLD_TICKS + 1 - m.first.frames)) <= 2, `the TK clock ran ${m.report.run - m.first.run} guest ticks over the hold`);
        }
        // The record lands: the SAME owed moment fires map 20's band (record u32@+0x20).
        release();
        const fired = await poll(page, async () => {
          const v = await oracle(page);
          return /(^|>)map-first:20000(>|$)/.test(String(v.ds.rop6Cross || '')) ? { ok: true, value: v } : { ok: false, detail: 'cross=' + (v.ds.rop6Cross || '-') + ' play=' + (v.ds.rop6Play || '-') };
        }, 30000, 'the landed record fires the owed moment');
        assert.equal(String(fired.ds.rop6Swap || ''), '20:20000', 'map 20 shows with its own band');
        assert.ok(!/show-field:/.test(String(fired.ds.rop6Cross || '')), 'never a stale leg');
        assert.deepEqual(errs, [], 'no page errors');
        return { coverage: { maps: [20], endings: [], features: ['rop6-rs-hold-wall-time'] }, wallMs: Math.round(wall), expectMs, maxFrames: m.maxFrames, forgiven };
      } finally {
        release();
      }
    },
  },
  {
    id: 'rop6-rs-continue-inven',
    title: 'P6-KINV (F-G6R): a game saved WITH items (map 20 + inv [31-first, 1]) continues by touch after a reload — the SAME items come back when the inventory opens by touch (shown:2, slot0i31, slot1i1) — never the empty drop',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save', 'inven'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 300000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      // HARNESS-ONLY: an envelope through the engine's own writer WITH the
      // D-tail Map leg (map 20) AND the Item leg (Item::SaveInven shape: slot0
      // id 31 first, slot1 id 1) — i.e. what a save with items looks like.
      const staged = await page.evaluate(async () => {
        const save = await import('/src/packs/rop6/core/save.js');
        try { localStorage.clear(); } catch (e) { /* noop */ }
        const gs = save.createRoP6GameSwitch({});
        gs.setCurEpisodeIdx(0); // the hub Continue twin gates on a save epi >= 0
        const vmBlob = new TextEncoder().encode(JSON.stringify({ block: 20000, frame: 0, clear: [0, 0, 0] }));
        const inv = new Uint8Array(27);
        const dv = new DataView(inv.buffer);
        dv.setInt16(0, 31, true); inv[2] = 1;
        dv.setInt16(3, 1, true); inv[5] = 0;
        for (let s = 2; s < 9; s += 1) { dv.setInt16(s * 3, -1, true); inv[s * 3 + 2] = 0; }
        save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), { map: { id: 20, sub: -1 }, inv });
        const env = save.rop6SaveSlotView(JSON.parse(localStorage.getItem('roomofprey6.save'))); // [P6-C09] D-record keys live in dFiles
        return { hasMap: Object.prototype.hasOwnProperty.call(env, 'map'), hasInv: Object.prototype.hasOwnProperty.call(env, 'inv'), invLen: typeof env.inv === 'string' ? env.inv.length : -1 };
      });
      assert.equal(staged.hasMap, true, 'the staged envelope carries the Map leg');
      assert.equal(staged.hasInv, true, 'the staged envelope carries inv');
      assert.equal(staged.invLen, 36, '27 B -> 36 chars');
      // ---- production: reload with the save, Continue by touch ----
      const b0 = await bootFresh(page, baseUrl, '');
      assert.equal(b0.ds.rop6ResumeMap, '20:-1', 'the boot read the Map leg (LoadDData @0x1f0398/@0x1f03b2 words)');
      const hub = await titleToHub(page);
      assert.match(String(hub.ds.rop6Mainmenu || ''), /^hub:\d+:epi/, 'a save is present, so Continue shows');
      // The hub entry writes (ScreenRate decision = Save case 3 @0x17e0a9, A
      // only) must carry the D spans forward — the envelope still has them.
      const preCont = await page.evaluate(async () => {
        const { rop6SaveSlotView } = await import('/src/packs/rop6/core/save.js'); // [P6-C09] D-record keys live in dFiles
        const raw = (() => { try { return localStorage.getItem('roomofprey6.save'); } catch (e) { return null; } })();
        const env = raw ? rop6SaveSlotView(JSON.parse(raw)) : null;
        return { hasMap: !!(env && env.map), hasInv: !!(env && env.inv), invLen: env && typeof env.inv === 'string' ? env.inv.length : -1 };
      });
      assert.equal(preCont.hasMap, true, 'pre-Continue: the Map leg survived the hub entry writes');
      assert.equal(preCont.hasInv, true, 'pre-Continue: inv survived the hub entry writes (A-lane carry)');
      assert.equal(preCont.invLen, 36, 'pre-Continue: 27 B -> 36 chars');
      await tapDesign(page, 1149, 195, 'touch', 800); // [p6-VPF] F1 the hub Continue twin ANCHORED
      const c = await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6State === 'play' && /^device:/.test(String(v.ds.rop6ResumeLane || '')) && v.ds.rop6Swap ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') + ' swap=' + (v.ds.rop6Swap || '-') + ' hit=' + (v.ds.rop6MainmenuHit || '-') };
      }, 30000, 'Continue runs the device lane');
      assert.equal(c.ds.rop6MainmenuHit, 'continue', 'the canvas tap hit the Continue twin');
      assert.match(String(c.ds.rop6ResumeLane), /^device:20:20000->20000:map-first-band$/, 'ShowField(Map+8 = 20) armed band 20000 and RunMapFirstScript fired it');
      // The band drains by the player's dialogue taps; then the field idles.
      const idle = await drainDialogue(page, (o) => /^done:/.test(String(o.ds.rop6Play || '')), 200, 'continue drain');
      assert.equal(String(idle.ds.rop6Swap || ''), '20:20000', 'still on map 20 at the idle field');
      // The ItemBut twin opens the inventory by touch (gotCount 2 now).
      const item = await hudTwinRect('_pnlTItemBut', { gotCount: 2, useArmed: false, armedSlot: -1, armedItem: -1, talkScript: -1, backFlag: -1, mot: -1 });
      await tapDesign(page, item.x + (item.w >> 1), item.y + (item.h >> 1), 'touch', 600);
      let s = await oracle(page);
      assert.equal(s.ds.rop6HudTap, 'mot0:state2', `the ItemBut tap arms mot 0 and lands state 2 (${s.ds.rop6HudTap})`);
      s = await poll(page, async () => {
        const v = await oracle(page);
        return (v.ds.rop6Inven || '') !== '' && (v.ds.rop6Inven || '') !== 'none'
          ? { ok: true, value: v } : { ok: false, detail: 'inven=' + (v.ds.rop6Inven || '-') };
      }, 30000, 'the inventory opens (mot 0 -> SetIngameState(2) -> ShowForm<InvenGame>)');
      assert.equal(s.ds.rop6Inven, 'shown:2', `two carried slots (${s.ds.rop6Inven})`);
      const slots = parseHits(s.ds.rop6InvenHits || '').filter((h) => h.name.indexOf('slot') === 0);
      assert.ok(slots.some((h) => h.name === 'slot0i31'), `slot 0 carries item 31 (${s.ds.rop6InvenHits || '-'})`);
      assert.ok(slots.some((h) => h.name === 'slot1i1'), `slot 1 carries item 1 (${s.ds.rop6InvenHits || '-'})`);
      // The GoGame twin closes it again by touch.
      const go = parseHits(s.ds.rop6InvenHits || '').find((h) => /gogame/i.test(h.name));
      assert.ok(go, `a GoGame twin is published (${s.ds.rop6InvenHits || '-'})`);
      await tapDesign(page, go.x + (go.w >> 1), go.y + (go.h >> 1), 'touch', 600);
      s = await poll(page, async () => {
        const v = await oracle(page);
        const iv = v.ds.rop6Inven || '';
        return iv === '' || iv === 'none' || iv === 'closed'
          ? { ok: true, value: v } : { ok: false, detail: 'inven=' + (iv || '-') };
      }, 30000, 'the inventory closes');
      assert.deepEqual(errs, [], 'no page errors on the continue-with-items path');
      ctx.record({ case: 'rop6-rs-continue-inven', lane: c.ds.rop6ResumeLane, inven: 'shown:2:slot0i31:slot1i1' });
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-inven'] }, lane: c.ds.rop6ResumeLane, inven: 'shown:2:slot0i31:slot1i1' };
    },
  },
  {
    id: 'rop6-rs-continue-two-episodes',
    title: 'P6-C09: two episodes own two Continue files — the EpisodeMenu Continue on row 0 loads episode 0\'s file (map 20, its OWN flags), the hub Continue loads the K-lane episode\'s file (GetNewFileName(1,epi) = d_%03d @0x1ef81c; Load(1,row) @0x1d99fe / Load(1,-1) @0x1e2d4c)',
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save', 'episodes'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 420000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      // episode 0: the REAL map-20 checkpoint (real play, op114 autosave)
      await mintMap20(page, baseUrl);
      // episode 1: staged through the repo's own writer (a case-0 write): keeps d_000 (the prior read) and makes the
      // K lane (the hub Continue's episode) = 1. The marker flag 10007 is set ONLY in episode 1's file.
      const staged = await page.evaluate(async () => {
        const m = await import('/src/packs/rop6/core/save.js');
        const prior = JSON.parse(localStorage.getItem('roomofprey6.save'));
        const geo = prior.aGeometry || {};
        const gs = m.createRoP6GameSwitch({ charCount: geo.charCount, kSize: geo.kLen });
        gs.setCurEpisodeIdx(1);
        gs.setSwitchEvent(10007, 1);
        m.writeRoP6Save(localStorage, gs, new TextEncoder().encode(JSON.stringify({ block: 2000, frame: 0 })), Date.now(), { saveCase: 0, map: { id: 1, sub: -1 } });
        const raw = localStorage.getItem('roomofprey6.save');
        return { raw, files: Object.keys(JSON.parse(raw).dFiles).sort(), epiN: JSON.parse(raw).epi.n, continueEpis: m.readRoP6SaveContinueEpis(localStorage) };
      });
      assert.deepEqual(staged.files, ['d_000', 'd_001'], 'two episode files in one envelope');
      assert.equal(staged.epiN, 1, 'the K lane names episode 1');
      assert.deepEqual(staged.continueEpis, [0, 1]);
      const restore = (sv) => page.evaluate((s) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', s); } catch (e) { /* noop */ } }, sv);
      const markerOf = () => page.evaluate(() => document.getElementById('rop6-shell')._rop6Host.play.gameSwitch().getSwitchEvent(10007));
      // ---- EPISODE LEG: reload, hub, then the EpisodeMenu Continue on ROW 0 (not the K-lane episode)
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      await restore(staged.raw);
      await bootFresh(page, baseUrl, '&inspect=1');
      await titleToHub(page);
      await poll(page, async () => {
        const v = await oracle(page);
        return /^forms:/.test(String(v.ds.rop6EpisodeReady || '')) ? { ok: true, value: v } : { ok: false, detail: 'ready=' + (v.ds.rop6EpisodeReady || '-') };
      }, 30000, 'the episode forms land');
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.listed(0));
      let s = await oracle(page);
      assert.equal(s.ds.rop6ContinueEpis, '0,1', 'both episodes list a Continue file');
      const sel = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.selectEpisode(0));
      assert.equal(sel, 0, 'row 0 selected');
      const tap = await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.tapEpisodeEntry('continue'));
      assert.equal(tap.started, true, 'row 0 has a file: Continue starts (' + JSON.stringify(tap).slice(0, 120) + ')');
      assert.equal(tap.start.epiNum, 0, 'the row\'s episode rides (StartGame epi = [this+0x278] @0x1d99fe)');
      s = await poll(page, async () => {
        const v = await oracle(page);
        return /^restored:20/.test(String(v.ds.rop6ResumeLane || '')) ? { ok: true, value: v } : { ok: false, detail: 'lane=' + (v.ds.rop6ResumeLane || '-') + ' d=' + (v.ds.rop6ContinueD || '-') };
      }, 30000, 'the episode Continue restores map 20');
      assert.equal(s.ds.rop6EntryVia, 'episode-continue');
      assert.match(String(s.ds.rop6ContinueD), /^loaded:0:/, 'episode 0\'s D file was loaded (LoadDFile(11,0) -> GameSwitch::LoadDData)');
      assert.equal(await markerOf(), 0, 'episode 1\'s marker flag is NOT in episode 0\'s file');
      await page.evaluate(() => document.getElementById('rop6-shell')._rop6Episode.fireStart());
      s = await poll(page, async () => {
        const v = await oracle(page);
        const b = Number(String(v.ds.rop6Block || ''));
        return b >= 20000 && b < 21000 ? { ok: true, value: v } : { ok: false, detail: 'block=' + (v.ds.rop6Block || '-') };
      }, 30000, 'episode 0\'s own band fires');
      // ---- HUB LEG: reload the same staged store; the hub Continue loads the K-lane episode (1)
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      await restore(staged.raw);
      await bootFresh(page, baseUrl, '&inspect=1');
      await titleToHub(page);
      await tapDesign(page, 1149, 195, 'touch', 800); // the hub Continue twin (ANCHORED)
      s = await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6State === 'play' && /^device:1:/.test(String(v.ds.rop6ResumeLane || '')) ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') + ' hit=' + (v.ds.rop6MainmenuHit || '-') };
      }, 30000, 'the hub Continue runs the device lane on the K episode');
      assert.equal(s.ds.rop6EntryVia, 'hub-continue');
      assert.match(String(s.ds.rop6ContinueD), /^loaded:1:/, 'the K-lane episode\'s D file was loaded');
      assert.equal(await markerOf(), 1, 'the K episode\'s marker flag is in its own file');
      assert.deepEqual(errs, [], 'no page errors on the two-episode Continue paths');
      ctx.record({ case: 'rop6-rs-continue-two-episodes', episodeLane: 'restored:20', hubLane: s.ds.rop6ResumeLane });
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-two-episodes'] }, hubLane: s.ds.rop6ResumeLane };
    },
  },
  {
    id: 'rop6-rs-continue-same-process',
    title: "P6-C02 (SP-08): a Continue WITHOUT a reload restores the checkpoint — after the map-20 Continue the live flag/bank/items move past the save, and the hub Continue (Load(1,-1) @0x1e2d4e -> Load case 1 @0x1f0dd2) puts back the record's flag, bank (a current record without `vars` = explicit zeros) and items",
    layer: 'browser-live',
    tags: ['mobile', 'touch', 'rop6', 'game6', 'rs', 'continue', 'save'],
    contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
    timeoutMs: 360000 * TK_SLOW,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      const mint = await mintMap20(page, baseUrl);
      await page.goto(baseUrl + '/?game=6', { waitUntil: 'domcontentloaded' });
      await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, mint.env);
      await bootFresh(page, baseUrl, '&inspect=1'); // the _rop6Hub shell verbs (INSPECT-only, app.js:33538)
      await titleToHub(page);
      await tapDesign(page, 1149, 195, 'touch', 800); // the hub Continue twin (ANCHORED)
      await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6State === 'play' && /^device:20:/.test(String(v.ds.rop6ResumeLane || '')) ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State + ' lane=' + (v.ds.rop6ResumeLane || '-') };
      }, 30000, 'the first Continue runs the device lane on map 20');
      await drainDialogue(page, (o) => /^done:/.test(String(o.ds.rop6Play || '')), 200, 'first continue drain');
      // THE CHECKPOINT AS STORED NOW (the band's own op114 rewrote d_000 while draining)
      const cp = await page.evaluate(async () => {
        const m = await import('/src/packs/rop6/core/save.js');
        const rd = m.readRoP6Save(localStorage, { epi: 0 });
        const slots = [];
        if (rd.inv) { const dv = new DataView(rd.inv.buffer, rd.inv.byteOffset, rd.inv.byteLength); for (let s = 0; s < 9; s += 1) { const id = dv.getInt16(s * 3, true); if (id === -1) break; slots.push(id); } }
        return { hasD: rd.hasD, legacy: rd.dLegacy, e1004: rd.gs.getSwitchEvent(1004), g5: rd.vars ? rd.vars[5] : 0, slots, raw: localStorage.getItem('roomofprey6.save') };
      });
      assert.equal(cp.hasD, true, 'd_000 exists');
      assert.equal(cp.legacy, false, 'a record the current writer wrote');
      // HARNESS-ONLY: play on past the checkpoint without a save (state moves through the loop's own verbs)
      const moved = await page.evaluate((c) => {
        const p = document.getElementById('rop6-shell')._rop6Host.play;
        p.gameSwitch().setSwitchEvent(1004, c.e1004 ? 0 : 1);
        p.writeVar('global', 5, c.g5 + 7);
        const inv = new Uint8Array(27);
        const dv = new DataView(inv.buffer);
        for (let s = 0; s < 9; s += 1) { dv.setInt16(s * 3, s === 0 ? 31 : -1, true); inv[s * 3 + 2] = s === 0 ? 1 : 0; }
        p.restoreInventory(inv);
        return { e1004: p.gameSwitch().getSwitchEvent(1004), g5: p.readVar('global', 5), slots: [...p.itemState().slots], same: localStorage.getItem('roomofprey6.save') === c.raw };
      }, cp);
      assert.notEqual(moved.e1004, cp.e1004);
      assert.equal(moved.g5, cp.g5 + 7);
      assert.deepEqual(moved.slots, [31]);
      assert.equal(moved.same, true, 'no save landed after the checkpoint');
      // THE SAME-PROCESS CONTINUE: the hub Continue's own host verb, read back in the same task (no tick runs between)
      const after = await page.evaluate(() => {
        const shell = document.getElementById('rop6-shell');
        const canvas = document.getElementById('game');
        canvas.dataset.rop6ContinueD = '';
        shell._rop6Hub.continue(0);
        const p = shell._rop6Host.play;
        return { d: canvas.dataset.rop6ContinueD, via: canvas.dataset.rop6EntryVia, lane: canvas.dataset.rop6ResumeLane, e1004: p.gameSwitch().getSwitchEvent(1004), g5: p.readVar('global', 5), slots: [...p.itemState().slots] };
      });
      assert.match(String(after.d), /^loaded:0:/, 'Load case 1 read d_000 again');
      assert.equal(after.via, 'hub-continue');
      assert.match(String(after.lane), /^device:20:/, "the ShowField moment fires map 20's band");
      assert.equal(after.e1004, cp.e1004, "GameSwitch::LoadDData @0x1f035c: the checkpoint's flag");
      assert.equal(after.g5, cp.g5, "LoadScpVariable @0x1f036a: the checkpoint's bank (the live +7 is gone)");
      assert.deepEqual(after.slots, cp.slots, "Item::LoadInven @0x1f03b8: the checkpoint's items (item 31 is gone)");
      assert.deepEqual(errs, [], 'no page errors on the same-process Continue');
      ctx.record({ case: 'rop6-rs-continue-same-process', cp: { e1004: cp.e1004, g5: cp.g5, slots: cp.slots }, after: { e1004: after.e1004, g5: after.g5, slots: after.slots } });
      return { coverage: { maps: [], endings: [], features: ['rop6-rs-continue-same-process'] }, lane: after.lane };
    },
  },
];
