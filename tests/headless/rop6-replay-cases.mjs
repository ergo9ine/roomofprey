/** RoP6 (회색도시 2) P6-TX replay cases: the TOUCH EXECUTOR plays action-DSL (v1) plans
 *  through the PRODUCTION touch path and proves the game follows them.
 *
 *  Isolated case module (run WITHOUT editing the shared registry):
 *    QA_HEADLESS_CASES=tests/headless/rop6-replay-cases.mjs node scripts/qa-headless.mjs --filter rop6-replay --workers 1
 *  by name: --filter rop6-replay-4000-wall   (a: PP's route to the wall, then a DSL plan to map 5)
 *           --filter rop6-replay-map7-rope   (b: the LX2 rope chain, map 7 -> map 8)
 *           --filter rop6-replay-solver      (the solver's own DSL v1.1 plan, map 4 -> 8, replayed strictly)
 *           --filter rop6-replay-full        ([FGR] the whole New Game: SV4 serial 0 maps 21 -> 23 from the title
 *                                            row 111, then serial 12 maps 23 -> 30 in-session, STRICT)
 *
 *  The executor lives in tests/headless/lib/rop6-touch.mjs (record TX1-touch-executor.md). Every
 *  case is production mode (?game=6, no ?inspect): real touchscreen taps + CDP touch drags on the
 *  phone profiles, mouse on the desktop profile. Observation = canvas dataset only. The harness-
 *  only legs are named: the save MINT (PP's, copied verbatim below), the save transplant / staged
 *  block / console `clear all` boots inside the executor; every tap after them is a real gesture.
 *
 *  The plans below are DATA (plain JSON steps). Each `expect` was read off the live page oracle on
 *  the first green run and is asserted on every later run; a divergence stops the plan and returns
 *  { ok:false, step, expected, got, oracle } (proven by the divergence case).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createToucher, installAssets6Shim, parseHits, TK_SLOW,
  MOBILE_CONTEXT_OPTIONS, LANDSCAPE_CONTEXT_OPTIONS, DESKTOP_CONTEXT_OPTIONS,
} from './lib/rop6-touch.mjs';
import { rop6SaveSlotView } from '../../src/packs/rop6/core/save.js';

export { MOBILE_CONTEXT_OPTIONS, LANDSCAPE_CONTEXT_OPTIONS, DESKTOP_CONTEXT_OPTIONS };

// ---------------------------------------------------------------------------------------------
// VERBATIM COPIES from tests/headless/rop6-pp-cases.mjs (PP's working route: mint + continue-walk
// to the 4000 wall). That file stays untouched; these are a snapshot of its helpers so the wall
// route keeps running even while PP edits its own module. [TXF] re-synced with the INT1 base
// (ff152060): PP's TK_SLOW (the guest ticks at 30 fps) in tapDesign, cdpDrag and the walk's wall
// clock; the knob is the executor's export (same value, 2). [p6-TXF4] the mint is re-synced with
// PP's RS version (the map-3 autosave, saved:3000) and the walk with PP's [p6-VD] bare-delay
// wait-out (the device Continue lands the first polls on 3002's delay; tapping it dead-breaks
// the walk at block 3000). The walk's QTE legs stay as they were (it reaches map 4 on every QTE
// outcome: 3014/3015 share one op73, 3018/3019 one op72(4)).
// ---------------------------------------------------------------------------------------------
async function oracle(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const d = canvas ? { ...canvas.dataset } : {};
    const r = canvas ? canvas.getBoundingClientRect() : null;
    const sh = document.getElementById('rop6-shell');
    return {
      ds: d,
      cw: canvas ? canvas.width : null,
      ch: canvas ? canvas.height : null,
      box: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
      shellDisplay: sh ? getComputedStyle(sh).display : null,
    };
  });
}

async function pixels(page) {
  return page.evaluate(() => {
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let lit = 0, changed = 0, sampled = 0;
    const prev = window.__ppprev;
    const cur = new Uint8Array(Math.ceil(data.length / 64));
    let j = 0;
    for (let i = 0; i < data.length; i += 16, j += 1) {
      sampled += 1;
      const v = (data[i] + data[i + 1] + data[i + 2]) | 0;
      if (v > 30) lit += 1;
      cur[j] = v > 255 ? 255 : v;
      if (prev && prev.length === cur.length && prev[j] !== cur[j]) changed += 1;
    }
    window.__ppprev = cur;
    return { lit, changed, sampled, first: !prev };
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

/** A design-space tap through the real gesture path; asserts canvas hit. */
async function tapDesign(page, dx, dy, input, settleMs, assertTop = true) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    // [p6-INT5] DP PH-15: map by the CSS size the host maps taps by (rop6ToDesign) — the backing is
    // css x min(dpr, 2), so c.width is 2x the CSS width on a 3x phone (the txf branch predates PH-15).
    // [FGR] DP PH-15: map through the CSS rect (was c.width/height: 2x off on the phone). QT precedent 0c83de65.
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

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    void c; // [p6-INT5] DP PH-15: map by the CSS rect (the backing is css x min(dpr, 2))
    // [FGR] DP PH-15: map through the CSS rect (was c.width/height: 2x off on the phone). QT precedent 0c83de65.
    return [
      { x: r.left + (ax * Math.floor(r.width)) / 1280, y: r.top + (ay * Math.floor(r.height)) / 768 },
      { x: r.left + (bx * Math.floor(r.width)) / 1280, y: r.top + (by * Math.floor(r.height)) / 768 },
    ];
  }, [x0, y0, x1, y1]);
  const cdp = await page.context().newCDPSession(page);
  const n = steps || 10;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0].x, y: pts[0].y, id: 1 }] });
  for (let i = 1; i <= n; i += 1) {
    const x = pts[0].x + ((pts[1].x - pts[0].x) * i) / n;
    const y = pts[0].y + ((pts[1].y - pts[0].y) * i) / n;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400 * TK_SLOW);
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

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push('pageerror:' + String(err && err.message ? err.message : err).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console:' + String(m.text()).slice(0, 160)); });
  return errs;
}

/** HARNESS-ONLY save mint (inspect leg, like QA1): earns the map-3 autosave
 *  (3002's op114 after 2013's ChangeMap(3)) through the engine's own save
 *  path, then the caller transplants the bytes into a fresh production boot.
 *  Never player proof. [p6-TXF4] re-synced with PP's RS mint: the pre-RS
 *  first-save mint (2013@1, Map+8 = 1) resumes at hub 2000 on the
 *  device-true Continue (RS1-resume.md; gate-20261002-110051-ekji0). */
async function mintSave2013(page, base) {
  await bootFresh(page, base, '&inspect=1&block=2013');
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* noop */ } });
  await bootFresh(page, base, '&inspect=1&block=2013');
  await tapDesign(page, 640, 384, 'touch', 800, false);
  let s = await poll(page, async () => {
    const v = await oracle(page);
    return (v.ds.rop6State === 'mainmenu' || v.ds.rop6State === 'screenrate') ? { ok: true, value: v } : { ok: false, detail: 'state=' + v.ds.rop6State };
  }, 30000, 'mint settles');
  if (s.ds.rop6State === 'screenrate') {
    const sr = await page.evaluate(() => document.getElementById('rop6-shell')._rop6ScreenRate.cells());
    for (const r of [sr.touch1, sr.touchDecision]) {
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 500, false);
    }
    await page.waitForTimeout(800);
  }
  const entered = await page.evaluate(() => {
    const sh = document.getElementById('rop6-shell');
    try {
      sh._rop6Hub.tap(247, 340);
      sh._rop6Episode.tapEpisodeEntry('new');
      sh._rop6Hub.playEntry();
      return { ok: true };
    } catch (err) { return { ok: false, text: String(err && err.message ? err.message : err).slice(0, 160) }; }
  });
  assert.equal(entered.ok, true, 'mint enters play through the shell');
  await page.waitForTimeout(800);
  // [p6-TXF4] re-synced with PP's [p6-RS] mint (tests/headless/rop6-pp-cases.mjs): mint the
  // MAP-3 autosave (3002's op114 after 2013's ChangeMap(3); rop6Save names the chased block 3000),
  // not 2013@1's: Continue now resumes the SAVED MAP's band like the device (StartGame(0) skips
  // the map arm @0x1c8ea0, LoadDData restores Map+8 @0x1f0398, ShowField fires the band —
  // RS1-resume.md), so a 2013@1 save (Map+8 = 1) resumes at hub 2000 on map 1 (another walk).
  // Band 3000 is exactly where this walk always continued (2013 -> ChangeMap(3) -> 3000 -> 3010).
  for (let taps = 0; taps < 300; taps += 1) {
    s = await oracle(page);
    if ((s.ds.rop6Save || '') === 'saved:3000') break;
    await tapDesign(page, 640, 384, 'touch', 120, false);
  }
  const store = await page.evaluate(() => ({ save: localStorage.getItem('roomofprey6.save') }));
  assert.ok(store.save && store.save.length > 100, 'mint earns a real autosave');
  assert.equal(rop6SaveSlotView(JSON.parse(store.save)).map, 'AwAAAP////8=', '[p6-TXF4/RS] the minted save is ON MAP 3 (D-tail Map leg [Map+8 = 3, Map+0xc = -1])'); // [P6-C09] D-record key
  return store.save;
}

/** Shared continue-walk: transplanted map-3 save, production taps. answerRow
 *  picks the 3010 branch. Returns the witnessed milestones. */
async function continueWalk(page, base, saveBytes, answerRow) {
  const seen = [];
  const out = { choice: '', slideCleared: '', tabCleared: '', releaseCleared: '', popupClosed: '', loop: '', blocks: [] };
  await page.evaluate((sv) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', sv); } catch (e) { /* noop */ } }, saveBytes);
  await bootFresh(page, base, '');
  await tapDesign(page, 640, 384, 'touch', 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName['m_pnlTouch_ScreenTypeBtn1'], td = byName['m_pnlTouch_DecisionBtn'];
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 'touch', 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 'touch', 700);
    s = await oracle(page);
  }
  await tapDesign(page, 1149, 195, 'touch', 800);
  s = await oracle(page);
  assert.equal(s.ds.rop6State, 'play', 'continue enters play');
  const t0 = Date.now();
  let taps = 0, deadTaps = 0;
  for (; taps < 400 && Date.now() - t0 < 5 * 60 * 1000 * TK_SLOW;) {
    const o = await oracle(page);
    assert.equal(o.ds.rop6State, 'play', 'walk stays in play');
    const waits = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const block = o.ds.rop6Block || '?';
    const text = o.ds.rop6Text || '';
    if (seen[seen.length - 1] !== block) {
      seen.push(block);
      out.blocks = seen.slice();
      const nb = seen.length;
      if (nb >= 6 && seen[nb - 1] === seen[nb - 3] && seen[nb - 3] === seen[nb - 5]
        && seen[nb - 2] === seen[nb - 4] && seen[nb - 4] === seen[nb - 6]
        && seen[nb - 1] !== seen[nb - 2]) { out.loop = `${seen[nb - 2]}:${seen[nb - 1]}`; break; }
    }
    const key = `${block}|${text.slice(0, 40)}|${waits.join('+')}`;
    const pop = o.ds.rop6Popup || '';
    if (pop && pop !== 'pending') {
      let ph = parseHits(o.ds.rop6PopupHits);
      if (!ph.length) { await tapDesign(page, 640, 384, 'touch', 300); taps += 1; ph = parseHits((await oracle(page)).ds.rop6PopupHits); }
      for (const hb of ph.slice(0, 4)) {
        await tapDesign(page, hb.x + (hb.w >> 1), hb.y + (hb.h >> 1), 'touch', 350); taps += 1;
        if (!((await oracle(page)).ds.rop6Popup || '')) { out.popupClosed = block; break; }
      }
      continue;
    }
    if (waits.indexOf('choice') >= 0) {
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((r) => r.name.indexOf('row') === 0);
      assert.ok(rows.length >= 2, `choice rows published (${o.ds.rop6ChoiceHits || ''})`);
      const r = rows.find((x) => x.name === `row${answerRow}`) || rows[0];
      await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), 'touch', 400);
      taps += 1;
      const a = await oracle(page);
      out.choice = `${block}:${a.ds.rop6Choice || ''}`;
      continue;
    }
    if (waits.indexOf('qte') >= 0) {
      const verdict = o.ds.rop6Verdict || '';
      const kind = (verdict.split(':')[1] || '').trim();
      if (kind === 'slide') {
        await cdpDrag(page, 440, 384, 840, 384, 10);
        taps += 1;
        const a = await oracle(page);
        if ((a.ds.rop6Waits || '').indexOf('qte') < 0) out.slideCleared = block;
        continue;
      }
      if (kind === 'release') {
        for (let dg = 0; dg < 3; dg += 1) {
          if (dg % 2 === 0) await cdpDrag(page, 610, 384, 670, 384, 40);
          else await cdpDrag(page, 670, 384, 610, 384, 40);
          taps += 1;
        }
        const a = await oracle(page);
        if ((a.ds.rop6Waits || '').indexOf('qte') < 0) out.releaseCleared = block;
        continue;
      }
      await tapDesign(page, 640, 384, 'touch', 350);
      taps += 1;
      const a = await oracle(page);
      if ((a.ds.rop6Waits || '').indexOf('qte') < 0 && kind === 'tab') out.tabCleared = block;
      continue;
    }
    if (waits.indexOf('talent') >= 0 || waits.indexOf('minigame') >= 0) { out.park = `${waits.join('+')}:${block}`; break; }
    // [p6-TXF4] re-synced with PP's [p6-VD] rule: a bare timed wait takes no input (F1: op121 SECONDS,
    // SetDelayT @0x1b061c x1000). Tapping the centre into it counts a dead tap and could answer a
    // just-opened select with row 0. Wait it out. (The device Continue lands the walk's first polls
    // exactly on 3002's delay: without this the copy dead-breaks at block 3000 — run-20261002-141631.)
    if (waits.length === 1 && waits[0] === 'delay') { await page.waitForTimeout(250 * TK_SLOW); continue; }
    await tapDesign(page, 640, 384, 'touch', 260);
    taps += 1;
    const a = await oracle(page);
    const pa = await pixels(page);
    const key2 = `${a.ds.rop6Block || '?'}|${(a.ds.rop6Text || '').slice(0, 40)}|${a.ds.rop6Waits || ''}`;
    // [P6-UI-11] (PP's rule): a drained scene (4000 on map 4, uid14's idle sprite keeps pa.changed > 0)
    // answers an empty-floor tap with `tap:field:rop6-field-tap-miss`, never a `tap:fire:` refire —
    // count either no-fire at an empty-waits frontier dead, so the 12-point sweep runs now (uid12 pickup).
    if (key2 === key && (pa.changed === 0 || (waits.length === 0 && (a.ds.rop6Fire === 'tap:fire:' + block || a.ds.rop6Fire === 'tap:field:rop6-field-tap-miss')))) deadTaps += 1; else deadTaps = 0;
    if (deadTaps >= 4) {
      if (block === '4000' && waits.length === 0 && a.ds.rop6Fire === 'tap:field:rop6-field-tap-miss') {
        out.dead = `${block}:${waits.join(',')}`;
        break;
      }
      // H-LX1-4: sweep ALL 12 points and record every hit (no first-hit
      // break — the break hid uid3 behind the first touch). Text drains
      // between taps so each tap meets the field.
      const blk0 = a.ds.rop6Block || '', wts0 = a.ds.rop6Waits || '';
      const sweepHits = [];
      for (const sx of [160, 480, 800, 1120]) {
        for (const sy of [150, 350, 550]) {
          await tapDesign(page, sx, sy, 'touch', 280);
          taps += 1;
          const sa = await oracle(page);
          if ((sa.ds.rop6Fire || '').indexOf('tap:field:') === 0) sweepHits.push(`${sx},${sy}=${sa.ds.rop6Fire}`);
          for (let dr = 0; dr < 12 && (sa.ds.rop6Waits || '').indexOf('text') >= 0; dr += 1) {
            await tapDesign(page, 640, 384, 'touch', 150);
            taps += 1;
            Object.assign(sa, await oracle(page));
          }
          if ((sa.ds.rop6Block || '') !== blk0 || (sa.ds.rop6Waits || '') !== wts0) deadTaps = 0;
        }
      }
      if (sweepHits.length) (out.sweeps = out.sweeps || []).push(`${blk0}:${sweepHits.join('|')}`);
      if (deadTaps === 0) continue;
      out.dead = `${blk0}:${wts0}`;
      break;
    }
  }
  out.taps = taps;
  return out;
}

// ---------------------------------------------------------------------------------------------
// The plans (action DSL v1). Coordinates never appear: every step is semantic (uid / item / row).
// ---------------------------------------------------------------------------------------------

/** map 4 -> map 5 from a FRESH map-4 hub (LX1-4000-wall: exchange, two pickups, USE item 1 -> 4035,
 *  USE item 2 -> 4036 -> 4037 release-QTE -> 4039, plain uid3 -> 4034 -> ChangeMap 5). */
export const PLAN_MAP4_TO_5 = Object.freeze([
  { a: 'tap', uid: 3, expect: { block: 4030 } },
  { a: 'tap', uid: 3, expect: { block: 4030 } },
  { a: 'tap', uid: 4, expect: { block: 4040, item: [1] } },
  { a: 'tap', uid: 12, expect: { block: 4120, item: [1, 2] } },
  { a: 'use', item: 1, uid: 3, expect: { block: 4030, item: [2] } },
  { a: 'use', item: 2, uid: 3, expect: { block: 4039, item: [2] } },
  { a: 'tap', uid: 3, expect: { map: 5, block: 5000 } },
]);

/** map 5 -> map 6 (PP round 12 step c): baseline + USE 2 at uid2, uid5 cutscene grants item 3,
 *  USE 3 at uid3 (517), USE 2 at uid2 (release QTE, 519), uid6 -> the 5010 chain (two choices,
 *  rush, release, timing WIN -> 5019, slide -> 5121) -> map 6. */
export const PLAN_MAP5_TO_6 = Object.freeze([
  { a: 'tap', uid: 2, expect: { block: 5020 } },
  { a: 'use', item: 2, uid: 2, expect: { block: 5020, item: [2] } },
  { a: 'tap', uid: 5, expect: { block: 5054, item: [2, 3] } },
  { a: 'use', item: 3, uid: 3, expect: { block: 5030, item: [2] } },
  { a: 'use', item: 2, uid: 2, expect: { fired: ['verdict:qte:5026'], item: [] } },
  { a: 'tap', uid: 6, expect: { block: 5060 } },
  { a: 'choice', row: 1 },
  { a: 'qte', kind: 'rush' },
  { a: 'choice', row: 1 },
  { a: 'qte', kind: 'release' },
  { a: 'qte', kind: 'timing', expect: { fired: ['verdict:qte:5019'] } },
  { a: 'qte', kind: 'slide', expect: { fired: ['verdict:qte:5121'], map: 6, block: 6000 } },
]);

/** map 6 -> map 7 (PP round 12 step c): pickups, USE 4 at uid5 (16), plain uid14 (item 5),
 *  USE 5 at uid2 (rush QTE, 12), plain uid2 exits. */
export const PLAN_MAP6_TO_7 = Object.freeze([
  { a: 'tap', uid: 2, expect: { block: 6020 } },
  { a: 'tap', uid: 5, expect: { block: 6050 } },
  { a: 'tap', uid: 7, expect: { block: 6070, item: [4] } },
  { a: 'use', item: 4, uid: 5, expect: { block: 6050, item: [] } },
  // [p6-INT6] fa MF4: 6054 retargets uid5 to area-less data 1 and uid14 to data 2 (op122 Show(1) +
  // area); the device's HitTest reads the LIVE object, so the plain 6050 tap is uid14's (pp walks it).
  { a: 'tap', uid: 14, expect: { block: 6050, item: [5] } },
  { a: 'use', item: 5, uid: 2, expect: { fired: ['verdict:qte:6026'] } },
  { a: 'tap', uid: 2, expect: { map: 7, block: 7000 } },
]);

/** map 7 -> map 8: THE ROPE CHAIN of record LX2-map7-wall.md §0 (tap + pan + merge only, no
 *  verdict minigame): blade 13 (uid10), pan, shell 12 (uid5), merge 13+12 = cutter 11 (7015),
 *  USE-11 at uid2/uid3 (wires) and uid7 (curtain; 7014 breaks the cutter), merge 6+7 = rope 9
 *  (7012), merge 6+9 = long rope 10 (7013), USE hammer 5 at the window uid6 (7065), USE-10 at the
 *  door uid15 (7154 TRUE: sw41, rope tied), plain uid6 (7060 sees sw41 -> 7064 ChangeMap 8). */
export const PLAN_MAP7_TO_8 = Object.freeze([
  { a: 'tap', uid: 10, expect: { block: 7100, item: [5, 13] } },
  { a: 'pan', dx: 256, dy: 0, expect: { cam: [256, 0] } },
  { a: 'tap', uid: 5, expect: { block: 7050, item: [5, 13, 12] } },
  { a: 'merge', x: 13, y: 12, expect: { block: 7015, item: [5, 11] } },
  { a: 'use', item: 11, uid: 2, expect: { block: 7020, item: [5, 11, 6] } },
  { a: 'use', item: 11, uid: 3, expect: { block: 7030, item: [5, 11, 6, 6] } },
  { a: 'use', item: 11, uid: 7, expect: { block: 7070, item: [5, 6, 6, 7] } },
  { a: 'merge', x: 6, y: 7, expect: { block: 7012, item: [5, 6, 9] } },
  { a: 'merge', x: 6, y: 9, expect: { block: 7013, item: [5, 10] } },
  { a: 'use', item: 5, uid: 6, expect: { block: 7060 } },
  { a: 'use', item: 10, uid: 15, expect: { block: 7150, item: [5] } },
  { a: 'tap', uid: 6, expect: { map: 8, block: 8000 } },
]);

/** The 2013 chapter (PP's continue route as a plan): choice row 1 (3010), slide (3012), tab (3111),
 *  release (3016) -> 3018 -> ChangeMap 4 (the 4000 hub). Starts from the minted map-3 save: the device
 *  Continue fires band 3000 in the start leg, and the lenient choice step drains 3000 -> 3010 first. */
export const PLAN_CHAPTER_2013_TO_MAP4 = Object.freeze([
  // [TXF] `fired` is matched against the step's OWN fires: the answer belongs to the choice step, the verdict to the slide
  { a: 'choice', row: 1, expect: { fired: ['select-answer:3012'] } },
  { a: 'qte', kind: 'slide', expect: { fired: ['verdict:qte:3014'] } },
  { a: 'qte', kind: 'tab' },
  { a: 'qte', kind: 'release', expect: { fired: ['verdict:qte:3018'], map: 4, block: 4000 } },
]);

/** Every shipped minigame kind, played by the finger to its WIN verdict (keys: MG1 record; the
 *  scp is the verdict the page publishes after the park released). */
export const MINIGAME_PLANS = Object.freeze({
  roll: { start: { block: 8021 }, steps: [{ a: 'minigame', kind: 'roll', input: '3195', expect: { verdict: 23 } }] },
  keypad: { start: { block: 9400 }, steps: [{ a: 'minigame', kind: 'keypad', input: '1189', expect: { verdict: 25 } }] },
  type2: { start: { block: 359026 }, steps: [{ a: 'minigame', kind: 'type2', input: '82871061101', expect: { verdict: 27 } }] },
  morse: { start: { block: 2351 }, steps: [{ a: 'minigame', kind: 'morse', input: '1358', expect: { verdict: 351 } }] },
  passDecode: { start: { block: 357037 }, steps: [{ a: 'minigame', kind: 'passDecode', input: '962', expect: { verdict: 35 } }] },
  dial: { start: { block: 222075 }, steps: [{ a: 'minigame', kind: 'dial', input: [6, 33, 35], expect: { verdict: 76 } }] },
  lockpick: { start: { block: 36025 }, steps: [{ a: 'minigame', kind: 'lockpick', input: { mode: 'win' }, expect: { verdict: 22 } }] },
  scratch: { start: { block: 178301 }, steps: [{ a: 'minigame', kind: 'scratch', input: {}, expect: { verdict: 302 } }] },
});
/** The lose / cancel legs (same blocks, wrong input or the cancel button). */
export const MINIGAME_LOSE_PLANS = Object.freeze({
  rollCancel: { start: { block: 8021 }, steps: [{ a: 'minigame', kind: 'roll', input: { cancel: true }, expect: { verdict: 24 } }] },
  keypadWrong: { start: { block: 9400 }, steps: [{ a: 'minigame', kind: 'keypad', input: '1188', expect: { verdict: 26 } }] },
  scratchCancel: { start: { block: 178301 }, steps: [{ a: 'minigame', kind: 'scratch', input: { cancel: true }, expect: { verdict: 303 } }] },
  dialWrong: { start: { block: 222075 }, steps: [{ a: 'minigame', kind: 'dial', input: [0, 0, 0], expect: { verdict: 77 } }] },
  passDecodeTries: { start: { block: 357037 }, steps: [{ a: 'minigame', kind: 'passDecode', input: ['000', '000', '000', '000', '000', '000'], expect: { verdict: 36 } }] },
});

/** The wall plan for PP's route: the walk's own sweeps may already have fired the exchange and
 *  the item-1 pickup, so the pickups are appended only for what the hands lack. */
export function planWall4000(hands) {
  assert.ok(hands.every((h, i) => h === [1, 2][i]), `the walk leaves hands [] / [1] / [1,2] (got [${hands.join(',')}])`);
  const steps = [
    { a: 'tap', uid: 3, expect: { block: 4030 } },
    { a: 'tap', uid: 3, expect: { block: 4030 } },
  ];
  const held = hands.slice();
  if (!held.includes(1)) { held.push(1); steps.push({ a: 'tap', uid: 4, expect: { block: 4040, item: held.slice() } }); }
  if (!held.includes(2)) { held.push(2); steps.push({ a: 'tap', uid: 12, expect: { block: 4120, item: held.slice() } }); }
  steps.push({ a: 'use', item: 1, uid: 3, expect: { block: 4030, item: [2] } });
  steps.push({ a: 'use', item: 2, uid: 3, expect: { block: 4039, item: [2] } });
  steps.push({ a: 'tap', uid: 3, expect: { map: 5, block: 5000 } });
  return { steps, end: { map: 5 } };
}

const fmtFail = (r) => JSON.stringify({ step: r.step, a: r.a, what: r.what, expected: r.expected, got: r.got, extra: r.extra, oracle: r.oracle, trace: r.trace, path: r.path }).slice(0, 3000);
/** [TXF] V-TX mustFix 4: an item claim the executor cannot read by touch is REPORTED (r.unverified: replaced by a different
 *  claim before any quiet frontier, or unread at the plan end); T.run is fail-closed on it unless the caller passes
 *  {unverified:'report'}. A plan case accepts exactly the unreadable claims it NAMES (`step>supersededBy:[hands]`, default
 *  none), so a wrong claimed CHANGE never passes silently, nor does a wrong LAST claim (read at the plan end, V-TXF mustFix 1;
 *  the diverge case injects both). Not read: a claim that repeats the previous one mid-plan and that a different claim then
 *  replaces (TX1 s.3). */
function assertItemsRead(r, label, allowed = []) {
  const got = (r.unverified || []).map((u) => `${u.step}>${u.supersededBy !== undefined ? u.supersededBy : 'end'}:${JSON.stringify(u.expected)}`);
  assert.deepEqual(got, allowed, `${label}: every claimed item change and the last claim are read through the inventory, except the named unreadable ones (${JSON.stringify(r.unverified || [])})`);
}
/** [TXF r2] V-TXF weakened test 3, now an explicit KNOWN-DEFECT assertion tied to its owner. F6 = TQ's H-TQ1.
 *  [p6-INT5] RETIRED by QX (QX1 §10 handoff H-QX-TXF): boot.js `qteTouch` is now the real finger (press sets the
 *  pressed bit, lift clears `held`), so no stale held point can pre-fill a release QTE. The pre-QX mechanism
 *  (a press-resolved QTE left `held` set; the NEXT release QTE filled itself) is gone, and every `known` list
 *  below is [] — the "H-TQ1 landed" state this comment always anticipated. The executor's stale detector stays
 *  as a regression tripwire: ANY mark fails.
 *  [p6-INT6] merge: FGR concurs (its QT base also clears `held` on resolve, lists []); the HEAD text stands. */
const F6_KNOWN_DEFECT = 'F6 = H-TQ1 (retired by QX: boot.js qteTouch clears held on every lift)';
function assertF6KnownDefect(r, label, known) {
  const got = (r.f6 || []).map((m) => `${m.kind}#${m.step}${m.finger ? ':finger' : ''}`);
  assert.deepEqual(got, known, `${label}: the release QTEs a stale held point filled are exactly the known ${F6_KNOWN_DEFECT} steps (got ${JSON.stringify(r.f6 || [])}); the mechanism is retired, so any mark is a regression`);
}
/** The oracle log of one plan run, for the report: per step `i:kind[#uid][+item][:x+y][:qte|minigame kind] > block@map`
 *  read off the page after the step, with the fires the page itself chased during it (rop6Cross), and the whole path. */
/** [TXF] the QTE marks of one step log entry: an F6-assisted release QTE (pre-fill %, whether any executor finger touched it:
 *  never a gesture win), the judged timing down (the page's own rop6TqPress: inw at the down + verdict), the drain's QTEs. */
const qteMarks = (s) => {
  const out = [];
  if (s.f6) out.push(`F6 ${s.f6.selfWon ? 'self-won' : `prefill ${s.f6.prefill}%`}, ${s.f6.finger ? 'finger used' : 'no finger'}`);
  if (s.timing) out.push(`down@${s.timing.want === 'win' ? 'entry' : 'away'}+${s.timing.afterTicks}t inw${s.timing.inw ? 1 : 0} v${s.timing.verdict}`);
  if (s.drain && Array.isArray(s.drain.qte) && s.drain.qte.length) out.push(`drained ${s.drain.qte.join(',')}`);
  return out.length ? ` {${out.join('; ')}}` : '';
};
const trail = (r) => ({
  startAt: r.startAt,
  steps: r.steps.map((s) => `${s.i}:${s.a}${s.uid !== undefined ? `#${s.uid}` : ''}${s.item !== undefined ? `+${s.item}` : ''}${s.x !== undefined ? `:${s.x}+${s.y}` : ''}${(s.a === 'qte' || s.a === 'minigame') && s.kind ? `:${s.kind}` : ''}${qteMarks(s)} > ${s.after ? `${s.after.block}@${s.after.map}` : '?'}${s.path && s.path.length ? ` [${s.path.join('>')}]` : ''}`),
  path: r.path,
  f6: r.f6 || [],
});
const cov = (maps, feature) => ({ maps, endings: [], features: [feature] });

// ---------------------------------------------------------------------------------------------
// The cases
// ---------------------------------------------------------------------------------------------

const rop6ReplayWall = {
  id: 'rop6-replay-4000-wall-pp-route',
  title: 'P6-TX (a): PP route (map-3 save mint + continue walk) to the 4000 wall, then a hand-written DSL plan (tap/use/QTE) through the touch executor reaches map 5',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000 * TK_SLOW, // [TXF] the copied walk's wall clock doubled with PP's (guest at 30 fps)
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const t0 = Date.now();
    const save = await mintSave2013(page, baseUrl);
    const walk = await continueWalk(page, baseUrl, save, 1);
    // [P6-UI-11] drained 4000 no longer refires `tap:fire:4000`, so the alternating-block loop may
    // never form; the sweep exhausting at drained 4000 (`dead` at the band head, saw 4000 en route) is
    // the same clean arrival at the map-4 frontier planWall4000 below starts from (hands []/[1]/[1,2]).
    assert.ok(/(^|:)4000(:|$)/.test(walk.loop || '') || (walk.blocks.includes('4000') && String(walk.dead || '').indexOf('4000:') === 0), `walk reaches map 4 drained at 4000 (loop=${walk.loop || '-'} dead=${walk.dead || '-'}; ${walk.blocks.join('>')})`);
    const tWalk = Date.now() - t0;
    const T = createToucher(page, { base: baseUrl });
    const d0 = await T.drain();
    assert.equal(d0.quiet, true, `the walk leaves a quiet frontier (parked ${d0.parked})`);
    const hands = await T.readHands();
    const plan = planWall4000(hands);
    const r = await T.run(plan, { boot: false });
    assert.equal(r.ok, true, `wall plan replays: ${r.ok ? '' : fmtFail(r)}`);
    assertItemsRead(r, 'wall plan');
    // [p6-INT5] F6 retired by QX: the plan's release QTE (USE 2 -> 4037) is won by the still-finger hold, never stale-filled
    assertF6KnownDefect(r, 'wall plan', []);
    const ds = await T.ds();
    assert.match(String(ds.rop6Swap), /^5:5000$/, 'map 5 is shown');
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return {
      coverage: cov([4, 5], 'rop6-replay-4000-wall'), tWalkMs: tWalk, planMs: r.ms, taps: r.taps, drags: r.drags, hands0: hands, itemsRead: r.verified.length, f6: r.f6,
      plan: plan.steps.map((s) => `${s.a}${s.uid !== undefined ? ` uid${s.uid}` : ''}${s.item !== undefined ? ` item${s.item}` : ''}`),
      cross: String(ds.rop6Cross).split('>').slice(-10),
      trail: trail(r),
    };
  },
};

const rop6ReplayRope = {
  id: 'rop6-replay-map7-rope-to-map8',
  title: 'P6-TX (b): start at the map-4 hub (episode menu row 1), four DSL plans through the touch executor (map 4->5->6->7), then the LX2 rope chain (tap + pan + merge + USE) reaches map 8',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'rope'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const t0 = Date.now();
    await T.bootFromMenuRow(1); // HARNESS-ONLY boot: console `clear all`, then the episode menu's row-1 Start twin
    const tBoot = Date.now() - t0;
    // [p6-INT5] F6 retired by QX: every segment's release QTEs are won by the still-finger hold (no stale marks anywhere)
    const segs = [['map4->5', PLAN_MAP4_TO_5, { map: 5 }, []], ['map5->6', PLAN_MAP5_TO_6, { map: 6 }, []], ['map6->7', PLAN_MAP6_TO_7, { map: 7 }, []], ['map7->8', PLAN_MAP7_TO_8, { map: 8 }, []]];
    const timing = { bootMs: tBoot };
    for (const [name, steps, end, f6Known] of segs) {
      const r = await T.run({ steps, end }, { boot: false });
      assert.equal(r.ok, true, `${name} plan replays: ${r.ok ? '' : fmtFail(r)}`);
      assertItemsRead(r, name);
      assertF6KnownDefect(r, name, f6Known);
      timing[name] = { ms: r.ms, taps: r.taps, drags: r.drags, steps: steps.length, itemsRead: r.verified.length, f6: r.f6, trail: trail(r) };
    }
    const ds = await T.ds();
    assert.equal(ds.rop6Swap, '8:8000', 'map 8 is shown');
    assert.equal(ds.rop6Block, '8000', 'the ChangeMap(8) band fired');
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([4, 5, 6, 7, 8], 'rop6-replay-map7-rope'), timing, totalMs: Date.now() - t0, cross: String(ds.rop6Cross).split('>').slice(-6) };
  },
};

const rop6ReplayChapter = {
  id: 'rop6-replay-chapter-save-to-map5',
  title: 'P6-TX (c): bootFromSave(map-3 mint) + a DSL plan (choice + slide + tab + release QTEs) to the map-4 hub, then the map 4->5 plan',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'save'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const save = await mintSave2013(page, baseUrl); // HARNESS-ONLY mint (PP's), the plan below is the player
    const T = createToucher(page, { base: baseUrl });
    const r1 = await T.run({ start: { save }, steps: PLAN_CHAPTER_2013_TO_MAP4, end: { map: 4 } });
    assert.equal(r1.ok, true, `chapter plan replays: ${r1.ok ? '' : fmtFail(r1)}`);
    assertItemsRead(r1, 'chapter plan');
    // [p6-INT5] F6 retired by QX: the release 3016 (step 3) and map 4's release (4037, step 5) are won by the hold
    assertF6KnownDefect(r1, 'chapter plan', []);
    const r2 = await T.run({ steps: PLAN_MAP4_TO_5, end: { map: 5 } }, { boot: false });
    assert.equal(r2.ok, true, `map 4->5 plan replays: ${r2.ok ? '' : fmtFail(r2)}`);
    assertItemsRead(r2, 'map 4->5 plan');
    assertF6KnownDefect(r2, 'map 4->5 plan', []);
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([4, 5], 'rop6-replay-chapter'), chapterMs: r1.ms, chapterTaps: r1.taps, map4Ms: r2.ms, map4Taps: r2.taps, chapterTrail: trail(r1), map4Trail: trail(r2) };
  },
};

const rop6ReplayMinigames = {
  id: 'rop6-replay-minigames',
  title: 'P6-TX: every minigame kind (roll/keypad/type2/morse/passDecode/dial/lockpick/scratch) played by the executor\'s fingers to its WIN scp, plus five lose/cancel legs',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'minigame'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const out = {};
    for (const [group, plans] of [['win', MINIGAME_PLANS], ['lose', MINIGAME_LOSE_PLANS]]) {
      for (const [name, plan] of Object.entries(plans)) {
        const r = await T.run(plan);
        assert.equal(r.ok, true, `${group} ${name}: ${r.ok ? '' : fmtFail(r)}`);
        out[`${group}:${name}`] = { verdict: r.steps[0].verdictScp, ms: r.ms, taps: r.taps, drags: r.drags, path: r.path };
      }
    }
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([], 'rop6-replay-minigames'), out };
  },
};

const rop6ReplaySteps = {
  id: 'rop6-replay-steps-menu-wait-diverge',
  title: 'P6-TX: wait/advance/menu step kinds, and a divergence STOPS the plan (wrong expect, unknown uid, item not held) without tapping past it; a wrong claimed item CHANGE is never ok (read at the next quiet frontier, or the run fails), nor is a wrong LAST claim that only repeats the previous one (read at the plan end); a wrong repeat mid-plan that a different claim replaces is not read',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'diverge'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000, // [TXF] one more boot + 15 strict steps for the repeated-claim injection
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const ok = await T.run({
      start: { episodeRow: 1 },
      steps: [
        { a: 'wait', until: 'block=4000&map=4', ms: 10000 },
        { a: 'advance', expect: { map: 4 } },
        { a: 'menu', row: 0 },
        { a: 'menu', row: 1 },
        { a: 'menu', row: 2 },
        { a: 'menu', row: 3 },
        { a: 'menu', row: 4 },
        { a: 'wait', until: 'waits=', ms: 8000 },
        { a: 'tap', uid: 3, expect: { block: 4030 } },
      ],
    });
    assert.equal(ok.ok, true, `step kinds replay: ${ok.ok ? '' : fmtFail(ok)}`);
    assert.deepEqual(ok.steps.filter((s) => s.a === 'menu').map((s) => String(s.opened).split(':')[2]), ['MissionMenu', 'SummaryMenu', 'CharacterMenu', 'CollectionMenu', 'OptionMenu'], 'menu rows 0-4 open their modes');
    // 1. a wrong expect: STOP at step 1, the third step (uid4 -> item 1) never runs
    const crossBefore = String((await T.ds()).rop6Cross).split('>').length;
    const bad = await T.run({ steps: [
      { a: 'tap', uid: 3, expect: { block: 4030 } },
      { a: 'tap', uid: 3, expect: { block: 9999 } },
      { a: 'tap', uid: 4, expect: { block: 4040 } },
    ] }, { boot: false });
    assert.equal(bad.ok, false, 'a wrong expect diverges');
    assert.equal(bad.step, 1, 'the divergence names the step');
    assert.deepEqual(bad.expected, { block: 9999 }, 'expected is the step expect');
    assert.equal(bad.got.block, '4030', 'got is the live oracle value');
    assert.ok(bad.oracle && bad.oracle.rop6Block === '4030', 'the failure carries the oracle snapshot');
    assert.equal(bad.steps.length, 1, 'only the first step completed');
    const crossAfter = String((await T.ds()).rop6Cross).split('>');
    assert.ok(crossAfter.length - crossBefore <= 2, `nothing fired past the mismatch (${crossAfter.slice(crossBefore).join('>')})`);
    assert.ok(!crossAfter.some((e) => /^field-tap:4:/.test(e)), 'uid4 was never tapped after the mismatch');
    // 2. a uid the field does not carry: a named divergence, no tap
    const tapsBefore = T.stats.taps;
    const noUid = await T.run({ steps: [{ a: 'tap', uid: 99 }] }, { boot: false });
    assert.equal(noUid.ok, false, 'an unknown uid diverges');
    assert.match(String(noUid.what), /live hit rect/, 'the unknown uid is named');
    assert.ok(T.stats.taps - tapsBefore <= 3, `the unknown uid tapped (almost) nothing (${T.stats.taps - tapsBefore} taps)`);
    // 3. USE an item nobody holds: refused before any arm
    const noItem = await T.run({ steps: [{ a: 'use', item: 7, uid: 3 }] }, { boot: false });
    assert.equal(noItem.ok, false, 'an item that is not held diverges');
    assert.match(String(noItem.what), /is held|ItemBut/, 'the missing item is named');
    // 4. the game is still playable after the divergences
    const back = await T.run({ steps: [{ a: 'tap', uid: 4, expect: { block: 4040, item: [1] } }] }, { boot: false });
    assert.equal(back.ok, true, `the plan resumes after a divergence: ${back.ok ? '' : fmtFail(back)}`);
    assertItemsRead(back, 'resumed plan');
    assert.equal(back.verified.length, 1, 'the resumed plan read its item claim [1] through the inventory');
    // 5. [TXF] V-TX mustFix 4, the injection: a WRONG item claim at a NON-quiet step (the solver plan's step 0, `waits=text`
    // after it). (a) a different claim replaces it before any quiet frontier: the run is fail-closed, it stops at the
    // replacing step and names the unread claim; (b) nothing replaces it: it is read at the next quiet frontier and diverges.
    const fx = loadSolverStoryFixture();
    const sv = fx.plan.steps;
    assert.deepEqual(sv.slice(0, 3).map((s) => s.expect.waits), ['text', 'text', ''], 'the solver plan opens with two non-quiet steps, then a quiet one');
    const wrong0 = { ...sv[0], expect: { ...sv[0].expect, item: [7] } };
    const noItemKey = (s) => { const { item: drop, ...e } = s.expect; void drop; return { ...s, expect: e }; };
    const injA = await T.run({ dsl: fx.plan.dsl, start: fx.plan.start, steps: [wrong0, sv[1], sv[2]] });
    assert.equal(injA.ok, false, `a wrong claim replaced before a quiet frontier is never ok: ${injA.ok ? JSON.stringify({ unverified: injA.unverified, verified: injA.verified }) : ''}`);
    assert.equal(injA.step, 1, 'it stops at the step whose different claim replaced the unread one');
    assert.match(String(injA.what), /different claim replaces/, 'named as an unreadable claim');
    assert.deepEqual(injA.expected, { item: [7], step: 0 }, 'the unread claim and its step are named');
    assert.equal(injA.steps.length, 1, 'nothing ran past the replacing step');
    const injB = await T.run({ dsl: fx.plan.dsl, start: fx.plan.start, steps: [wrong0, noItemKey(sv[1]), noItemKey(sv[2])] });
    assert.equal(injB.ok, false, 'a wrong claim nothing replaces is read at the next quiet frontier');
    assert.ok(injB.step === 2 || injB.step === 3, `read at the quiet step 2 (or the plan end, 3), got step ${injB.step}`);
    assert.deepEqual([injB.expected, injB.got, injB.extra && injB.extra.deferredFrom], [{ item: [7] }, { item: [] }, 0], 'the deferred read names the claim, the hands and the claiming step');
    // 6. [TXF] V-TXF mustFix 1 (its injection B): a wrong claim that only REPEATS the previous one is never a claimed change, so no
    // mid-plan read covers it. The solver plan's steps 13 (an itempop wait after it, non-quiet) and 14 (quiet) claim [] while the
    // itempop gave item 1; [] repeats steps 0-12 (and the episode row's empty start). The plan-end read of the LAST declared claim
    // reads it: never ok.
    assert.deepEqual(sv.slice(13, 15).map((s) => [s.expect.waits, s.expect.item]), [['itempop', [1]], ['', [1]]], 'solver steps 13-14: the itempop gives item 1, then a quiet frontier');
    assert.ok(sv.slice(0, 13).every((s) => JSON.stringify(s.expect.item) === '[]'), 'solver steps 0-12 all claim [] (the row starts empty)');
    const repeated = sv.slice(0, 15).map((s, i) => (i >= 13 ? { ...s, expect: { ...s.expect, item: [] } } : s));
    const injC = await T.run({ dsl: fx.plan.dsl, start: fx.plan.start, steps: repeated });
    assert.equal(injC.ok, false, `a wrong claim that repeats the previous one is never ok at the plan end: ${injC.ok ? JSON.stringify({ unverified: injC.unverified, verified: injC.verified }) : ''}`);
    assert.equal(injC.step, 15, 'it diverges at the plan end (step 15 = steps.length)');
    assert.equal(injC.steps.length, 15, 'all 15 steps ran (nothing mid-plan reads a repeated claim)');
    assert.deepEqual([injC.expected, injC.got], [{ item: [] }, { item: [1] }], 'the end read names the claim and the real hands');
    assert.deepEqual([injC.extra && injC.extra.endRead, injC.extra && injC.extra.deferredFrom, injC.extra && injC.extra.last], [true, 0, 14], 'the last declared claim, declared at steps 0 through 14');
    assert.deepEqual(errs, [], 'no page errors');
    return {
      coverage: cov([4], 'rop6-replay-steps'), trail: trail(ok), wrong: { step: bad.step, expected: bad.expected, got: bad.got, path: bad.path, stepsDone: bad.steps.length }, unknownUid: noUid.what, noItem: noItem.what, resumed: trail(back),
      injected: {
        replaced: { step: injA.step, what: injA.what, expected: injA.expected, got: injA.got },
        deferred: { step: injB.step, what: injB.what, expected: injB.expected, got: injB.got, from: injB.extra && injB.extra.deferredFrom },
        repeated: { step: injC.step, what: injC.what, expected: injC.expected, got: injC.got, from: injC.extra && injC.extra.deferredFrom, last: injC.extra && injC.extra.last, stepsDone: injC.steps.length }, // [TXF] V-TXF B
      },
    };
  },
};

function mapFourPlanCase(id, title, contextOptions, toucherOpts, tags) {
  return {
    id,
    title,
    layer: 'browser-live',
    tags: ['touch', 'rop6', 'game6', 'tx', 'replay', ...tags],
    contextOptions: { ...contextOptions },
    timeoutMs: 420000,
    run: async (ctx) => {
      const { page, baseUrl } = ctx;
      await installAssets6Shim(page);
      const errs = collectErrors(page);
      const T = createToucher(page, { base: baseUrl, ...toucherOpts });
      const r = await T.run({ start: { episodeRow: 1 }, steps: PLAN_MAP4_TO_5, end: { map: 5 } });
      assert.equal(r.ok, true, `${id}: ${r.ok ? '' : fmtFail(r)}`);
      assertItemsRead(r, id);
      assertF6KnownDefect(r, id, []); // [TXF r2] the session's first release QTE (4037): won by the hold, no stale hold ([p6-INT5] still-finger hold since H-QX-TXF)
      assert.deepEqual(errs, [], 'no page errors');
      assert.deepEqual(T.errors, [], 'no toucher page errors');
      return { coverage: cov([4, 5], id), planMs: r.ms, taps: r.taps, drags: r.drags, mode: T.mode, trail: trail(r) };
    },
  };
}

const rop6ReplayDesktop = mapFourPlanCase(
  'rop6-replay-desktop-map4-mouse',
  'P6-TX: the map 4->5 plan replays by MOUSE at 1280x800 (desktop profile), episode-menu-row start',
  DESKTOP_CONTEXT_OPTIONS, { desktop: true }, ['desktop', 'mouse'],
);
const rop6ReplayLandscape = mapFourPlanCase(
  'rop6-replay-landscape-map4-touch',
  'P6-TX: the map 4->5 plan replays by TOUCH at 844x390 (landscape phone), episode-menu-row start',
  LANDSCAPE_CONTEXT_OPTIONS, {}, ['mobile', 'landscape'],
);

/** Every QTE op site of the script corpus (op135-139/141; op140 nodes ride their TabRush): block,
 *  kind and the win/lose script numbers decoded by the game's own roP6QteSpec. */
async function qteSites() {
  const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const lz = await import('../../src/platform/primitives/lzma.js');
  const sc = await import('../../src/packs/rop6/core/script.js');
  const qte = await import('../../src/packs/rop6/core/minigames/qte.js');
  const bytes = new Uint8Array(fs.readFileSync(path.join(root, 'public', 'assets6', 'blobs', 'script000.png', 'container.bin')));
  const decoded = sc.parseRoP6ScriptFile(bytes, { decompress: (p) => lz.decompressLzmaAlone(p) });
  const rows = [];
  for (const c of decoded.chunks) {
    if (c.index === 0 || !c.stream) continue;
    const bank = c.hdrA - 8;
    const { blocks } = sc.parseRoP6Script(c.stream, { bank, count: c.hdrB, chunkIndex: c.index });
    for (const b of blocks) {
      for (const cmd of b.commands) {
        if (!qte.ROP6_QTE_OPS[cmd.op] || cmd.op === 140) continue;
        const spec = qte.roP6QteSpec(cmd.op, cmd.args, {});
        rows.push({ block: b.id, op: cmd.op, kind: qte.ROP6_QTE_OPS[cmd.op], win: spec ? spec.win : null, lose: spec ? spec.lose : null });
      }
    }
  }
  return rows;
}

/** The staged single-QTE run: boot the block, play the QTE with the kind's gesture (no drain after),
 *  classify by the FIRST verdict fire the page chased (fired = armed offset + win|lose scp). [TXF] A timing
 *  site also carries the page's OWN record of the touch-down (rop6TqPress: inw at the down + verdict): a LOSE
 *  whose down met the marker OUTSIDE the window is a LATENCY miss of the harness (the finger was aimed at the
 *  entry edge), never a gifted or hidden verdict. */
async function playQteOnce(T, site) {
  const kind = site.kind === 'tabRush' ? 'tabrush' : site.kind;
  const r = await T.run({ start: { block: site.block }, steps: [{ a: 'qte', kind, drain: false }] });
  const ds = await T.ds();
  const fires = String(ds.rop6Cross || '').split('>').filter((e) => /^verdict:qte:/.test(e)).map((e) => Number(e.split(':')[2]));
  const v = fires[0];
  const hit = (id) => id !== null && v !== undefined && v >= id && (v - id) % 1000 === 0;
  const band = v === undefined ? 'NO-VERDICT' : hit(site.win) ? 'WIN' : hit(site.lose) ? 'LOSE' : 'OTHER';
  const xp = r.ok ? null : r.extra && r.extra.press;
  const down = r.ok ? (r.steps[0] && r.steps[0].timing) || null : xp ? { inw: xp.inw, verdict: xp.verdict, tick: xp.tick, pos: xp.pos, afterTicks: r.extra.afterTicks } : null;
  const pressOf = (d) => (d ? { inw: d.inw, verdict: d.verdict, tick: d.tick, pos: d.pos, afterTicks: d.afterTicks, ...(d.entries !== undefined ? { entries: d.entries, twoTick: d.twoTick } : {}) } : null);
  // [TXF] the run's F6 marks: a QTE the stale held point pre-filled (a port artefact, never a gesture win)
  const f6 = Array.isArray(r.f6) && r.f6.length ? { f6: r.f6.map((m) => ({ prefill: m.prefill, finger: m.finger, ...(m.selfWon ? { selfWon: true } : {}) })) } : {};
  if (!r.ok && !(r.extra && r.extra.gap === 'timing-latency-miss')) return { ...site, outcome: 'DIVERGED', what: r.what, got: r.got, gap: r.extra && r.extra.gap, ...f6 };
  return { ...site, verdictFire: v, outcome: band, ...f6, ...(site.kind === 'timing' ? { press: pressOf(down), latency: !r.ok } : {}) };
}
/** One QTE site: one staging for the deterministic gestures; a timing site is re-staged once when its down met the marker
 *  outside the window (a latency miss), so at most 2 stagings. [TXF r2] V-TXF weakened test 1: TXF's first round allowed 3
 *  stagings and dropped the census-wide cap; both are back to the pre-TXF values (2 per site here, at most 4 re-staged sites). */
const TIMING_STAGINGS_MAX = 2;
const TIMING_RESTAGED_SITES_MAX = 4;
async function playQteSite(T, site) {
  const tries = [];
  for (let a = 1; a <= (site.kind === 'timing' ? TIMING_STAGINGS_MAX : 1); a += 1) {
    const o = await playQteOnce(T, site);
    tries.push(o);
    if (o.outcome === 'WIN' || !(site.kind === 'timing' && o.latency)) break;
  }
  const last = tries[tries.length - 1];
  return { ...last, attempts: tries.length, ...(tries.length > 1 ? { earlier: tries.slice(0, -1).map((t) => ({ outcome: t.outcome, verdictFire: t.verdictFire, press: t.press })) } : {}) };
}

/** [TXF] V-TX mustFix 2: the census is a MEASUREMENT, not a reliability gate. What it asserts is what the gestures control:
 *  - the 59 deterministic sites (tab 4, slide 18, release 16, rush 14, tabRush 7) are won by one staging each (port
 *    acceptance: slide = any lift, release = replayed moves; TX1 F9/F10);
 *  - every timing down is judged where it met the marker, by the page's own record (inw1 -> verdict 1 -> the WIN band,
 *    inw0 -> verdict 2 -> the LOSE band): nothing wins itself and nothing is hidden;
 *  - every timing site is won within 2 stagings and at most 4 sites need the second one ([TXF r2] the pre-TXF caps, restored:
 *    V-TXF weakened test 1); a re-staging happens only after a LATENCY miss (the down aimed at the entry edge met the marker
 *    outside: the harness's timing under load, named G12, owner this executor), and every one is reported with the press
 *    record. Every down, re-stagings included, must be judged as the device judges it (inw at the down -> win, else lose). */
const rop6TxQteCensus = {
  id: 'rop6-txqte-census',
  title: 'P6-TX QTE census (a measurement): every QTE site of the corpus staged and played by the executor gestures; the timing downs are judged where they met the marker (page record), a latency miss re-staged once (at most 4 sites) and reported (long: run by name, not part of the default replay filter)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'qte', 'census'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 3600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const sites = await qteSites();
    assert.equal(sites.length, 82, 'the corpus carries 82 QTE sites (tab 4, slide 18, release 16, rush 14, timing 23, tabRush 7)');
    const results = [];
    for (const site of sites) results.push(await playQteSite(T, site));
    const byKind = {};
    for (const r of results) { byKind[r.kind] = byKind[r.kind] || { WIN: 0, other: 0 }; if (r.outcome === 'WIN') byKind[r.kind].WIN += 1; else byKind[r.kind].other += 1; }
    const fmt = (r) => `${r.block}:${r.kind}:${r.outcome}${r.verdictFire !== undefined ? `(${r.verdictFire})` : ''}${r.what ? ` ${r.what}` : ''}`;
    const detMisses = results.filter((r) => r.kind !== 'timing' && r.outcome !== 'WIN').map(fmt);
    assert.deepEqual(detMisses, [], `every deterministic QTE site is won by one staging (misses: ${detMisses.join(', ')})`);
    // [TXF] a staged block boots a fresh page (no held point), so no site may be won by a stale hold without a finger (F6)
    const f6Wins = results.filter((r) => r.f6 && r.f6.some((m) => !m.finger)).map((r) => `${fmt(r)} ${JSON.stringify(r.f6)}`);
    assert.deepEqual(f6Wins, [], `no QTE site is won by a stale held point without a finger (F6: ${f6Wins.join(', ')})`);
    // the judge follows the down: every timing attempt (re-stagings included) agrees with the page's own record
    const downs = [];
    for (const r of results.filter((x) => x.kind === 'timing')) for (const t of [...(r.earlier || []), r]) downs.push({ block: r.block, ...t });
    const incoherent = downs.filter((d) => !d.press || (d.press.inw ? d.press.verdict !== 1 || d.outcome !== 'WIN' : d.press.verdict !== 2 || d.outcome !== 'LOSE')).map((d) => `${d.block}:${d.outcome}:${JSON.stringify(d.press)}`);
    assert.deepEqual(incoherent, [], `every timing down is judged where it met the marker (page record vs band: ${incoherent.join(', ')})`);
    const timingMisses = results.filter((r) => r.kind === 'timing' && r.outcome !== 'WIN').map(fmt);
    assert.deepEqual(timingMisses, [], `every timing site is won within ${TIMING_STAGINGS_MAX} stagings (${timingMisses.join(', ')})`);
    const latency = downs.filter((d) => d.press && !d.press.inw).map((d) => `${d.block}:pos${d.press.pos}`);
    const restaged = results.filter((r) => r.attempts > 1).map((r) => `${r.block}:${r.attempts}`);
    // [TXF r2] the census-wide cap, restored (V-TXF weakened test 1): latency misses are a named harness allowance (G12), not a gate opener
    assert.ok(restaged.length <= TIMING_RESTAGED_SITES_MAX, `at most ${TIMING_RESTAGED_SITES_MAX} timing sites need a second staging (G12 latency misses: ${restaged.join(', ')}; ${latency.join(', ')})`);
    assert.deepEqual(errs, [], 'no page errors');
    const f6Marked = results.filter((r) => r.f6).map((r) => `${r.block}:${r.kind}:${JSON.stringify(r.f6)}`);
    return { coverage: cov([], 'rop6-txqte-census'), sites: results.length, byKind, timingDowns: downs.length, latencyMisses: latency, restaged, f6Marked, results: results.map((r) => ({ block: r.block, kind: r.kind, outcome: r.outcome, fire: r.verdictFire, attempts: r.attempts, press: r.press, ...(r.f6 ? { f6: r.f6 } : {}) })) };
  },
};

/** The solver's own plan (scripts/rop6-solve.mjs --row 1 --story, DSL v1.1), frozen as data. */
function loadSolverStoryFixture() {
  return JSON.parse(fs.readFileSync(fileURLToPath(new URL('./lib/rop6-solver-story-row1.plan.json', import.meta.url)), 'utf8'));
}

const rop6ReplaySolver = {
  id: 'rop6-replay-solver-story-4to8',
  title: 'P6-TX: the solver\'s own DSL v1.1 plan (243 steps: maps 4 -> 5 -> 6 -> 7 -> 8, frozen output of rop6-solve --row 1 --story) replays STRICTLY by real canvas touches: no auto advance; block/map/waits/cam checked right after every step, item claims deferred (a claimed change at the next quiet frontier, the last claim at the plan end)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'solver'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const fx = loadSolverStoryFixture();
    assert.equal(fx.plan.dsl, '1.1', 'the fixture is a DSL 1.1 plan');
    assert.equal(fx.plan.steps.length, 243, 'the frozen plan has 243 steps');
    const kinds = {};
    for (const st of fx.plan.steps) kinds[st.a] = (kinds[st.a] || 0) + 1;
    const T = createToucher(page, { base: baseUrl });
    const r = await T.run(fx.plan, { unverified: 'report' }); // [TXF] the run is fail-closed on unreadable claims; this case names its one
    assert.equal(r.ok, true, `the solver plan replays: ${r.ok ? '' : fmtFail(r)}`);
    assert.equal(r.steps.length, 243, 'every step ran');
    // [TXF] the plan's 19 claimed hand changes (step 0's [] is the episode row's empty start, no change): 18 reach a quiet
    // frontier and are read through the inventory; step 214's
    // [5,11,9,6] (an itempop wait) is replaced by 218's [5,9,6] before any quiet frontier (7020 breaks the cutter), so no
    // finger can read it: named here, and any other unreadable claim fails the case
    assertItemsRead(r, 'solver plan', ['214>218:[5,11,9,6]']);
    // [p6-INT5] F6 retired by QX: the releases at steps 33, 67 and 125 are all won by the still-finger hold
    assertF6KnownDefect(r, 'solver plan', []);
    // [TXF3] H-SV3-2(f): the USE-type re-open press: 7012's/7013's scripts end in op251 (u16@8=0), so the USE
    // inventory is up when steps 212/222 start, and the USE press goes inside it (no ItemBut strike)
    assert.equal(r.steps[212].reused, true, 'step 212 (use 11 @ uid 4 [p6-INT6]: the solver now wires uid3/uid4, uid2 is spent after 201) presses inside 7012\'s USE re-open');
    assert.equal(r.steps[222].reused, true, 'step 222 (use 5 @ uid 6) presses inside 7013\'s USE re-open');
    // [TXF] V-TXF mustFix 1: the LAST declared claim is read once more at the plan end. [5] is claimed at 228 (read there) and
    // repeated through 242, after its read: the end read must have matched it (the diverge case pins the mismatch leg)
    const claimsJson = fx.plan.steps.map((s) => JSON.stringify(s.expect.item));
    let lastFrom = claimsJson.length - 1;
    while (lastFrom > 0 && claimsJson[lastFrom - 1] === claimsJson[claimsJson.length - 1]) lastFrom -= 1;
    assert.deepEqual([lastFrom, claimsJson[claimsJson.length - 1]], [228, '[5]'], 'the fixture: the last claim [5] runs from step 228 to the end');
    assert.deepEqual(r.verified.filter((v) => v.readAt === 'end'), [{ step: 228, last: 242, readAt: 'end', hands: [5] }], 'the plan-end read matched the last declared claim [5] (steps 228-242)');
    const ds = await T.ds();
    assert.equal(ds.rop6Swap, '8:8000', 'map 8 is shown');
    assert.equal(ds.rop6Block, '8000', 'the ChangeMap(8) band fired');
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return {
      coverage: cov([4, 5, 6, 7, 8], 'rop6-replay-solver-story'), planMs: r.ms, taps: r.taps, drags: r.drags, steps: r.steps.length, kinds,
      items: { read: r.verified.length, unreadable: r.unverified }, f6: r.f6, notes: T.state.notes.slice(0, 12), cross: String(ds.rop6Cross).split('>').slice(-6), trail: trail(r),
    };
  },
};

const rop6ReplayDesktopQte = {
  id: 'rop6-replay-desktop-qte-kinds',
  title: 'P6-TX: the QTE gestures by MOUSE at 1280x800: slide 3101, tab 3102, release 3103, rush 5131, timing 5133, tabRush 232036 (staged blocks)',
  layer: 'browser-live',
  tags: ['desktop', 'mouse', 'rop6', 'game6', 'tx', 'replay', 'qte'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 420000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl, desktop: true });
    const sites = await qteSites();
    const want = [3101, 3102, 3103, 5131, 5133, 232036];
    const out = [];
    for (const b of want) {
      const site = sites.find((x) => x.block === b);
      assert.ok(site, `QTE site ${b} exists`);
      const r = await playQteSite(T, site);
      assert.equal(r.outcome, 'WIN', `desktop mouse wins ${site.kind}@${b} (${r.outcome} ${r.verdictFire ?? ''} ${r.what ?? ''})`);
      assert.ok(!r.f6 || r.f6.every((m) => m.finger), `${site.kind}@${b} is won by the mouse, not by a stale held point (F6 ${JSON.stringify(r.f6)})`); // [TXF]
      out.push(`${site.kind}@${b}${r.press ? ` (down +${r.press.afterTicks}t after the entry edge, inw${r.press.inw ? 1 : 0} v${r.press.verdict}, ${r.attempts} staging${r.attempts > 1 ? 's' : ''})` : ''}${r.f6 ? ` {F6 ${JSON.stringify(r.f6)}}` : ''}`);
    }
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([], 'rop6-replay-desktop-qte'), won: out };
  },
};

/** The DSL v1.1 legs no other case plays ("implemented" is not "proven"):
 *  - `qte {outcome:'lose'}` on a tab site (3102: taps outside the circle cost nothing since QT, the frame timeout loses it), a timing site (5133: the lift after
 *    the window closed) and a slide site (3101: the straight drag strikes no node, the THEATER timer loses it) -> the spec's LOSE
 *    band fires (armed offset + lose scp). [p6-INT5] the slide lose was REFUSED BY NAME before QX (the replay model won every
 *    lift); H-QX-TXF item 4 gives it the real losing touch;
 *  - `use {item}` without a uid (arm only) + `disarm` at the map-4 hub: the next plain tap on uid3 KEEPS item 1 (an armed cursor would
 *    spend it there: the 4035 leg of PLAN_MAP4_TO_5), i.e. the cursor really dropped;
 *  - `minigame {outcome:'cancel'}` = the CancelBtn (roll 8021 -> scp 24). */
const rop6ReplayV11Legs = {
  id: 'rop6-replay-v11-legs',
  title: 'P6-TX: the DSL v1.1 legs: QTE lose by the gesture (tab 3102, timing 5133, slide 3101), use-without-uid + disarm (a plain tap keeps the item), minigame outcome cancel',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'v11'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const sites = await qteSites();
    const out = {};
    // 1. a QTE LOST by the gesture: the first verdict fire is the spec's lose scp (armed offset + lose), never the win
    // [p6-INT5] 3101 slide joins tab/timing here (H-QX-TXF item 4: the straight drag strikes no node, the timer loses it)
    for (const b of [3102, 5133, 3101]) {
      const site = sites.find((x) => x.block === b);
      assert.ok(site, `QTE site ${b} exists`);
      const r = await T.run({ start: { block: b }, steps: [{ a: 'qte', kind: site.kind, outcome: 'lose', drain: false }] });
      assert.equal(r.ok, true, `${site.kind}@${b} lose leg: ${r.ok ? '' : fmtFail(r)}`);
      const v = r.path.filter((e) => /^verdict:qte:/.test(e)).map((e) => Number(e.split(':')[2]))[0];
      const hit = (id) => id !== null && v !== undefined && v >= id && (v - id) % 1000 === 0;
      assert.ok(hit(site.lose) && !hit(site.win), `${site.kind}@${b} fires its LOSE band (lose ${site.lose}, win ${site.win}, got ${v}; path ${r.path.join('>')})`);
      // [TXF] the timing lose is a down while the marker is OUTSIDE the window (judged at the down, TQ): the page's own record says so
      const tm = r.steps[0] && r.steps[0].timing;
      if (site.kind === 'timing') assert.ok(tm && tm.inw === false && tm.verdict === 2, `timing@${b}: the down met the marker outside the window and lost (${JSON.stringify(tm)})`);
      out[`${site.kind}@${b}`] = { verdictFire: v, lose: site.lose, win: site.win, taps: r.taps, drags: r.drags, path: r.path, ...(tm ? { down: tm } : {}) };
    }
    // 2. use without a uid (arm only) + disarm: the next plain tap on uid3 keeps item 1 ([p6-INT5] renumbered: the slide lose joined leg 1)
    const ru = await T.run({
      start: { episodeRow: 1 },
      steps: [
        { a: 'tap', uid: 3, expect: { block: 4030 } },
        { a: 'tap', uid: 3, expect: { block: 4030 } },
        { a: 'tap', uid: 4, expect: { block: 4040, item: [1] } },
        { a: 'use', item: 1 },
        { a: 'disarm' },
        { a: 'tap', uid: 3, expect: { block: 4030 } },
      ],
      end: { map: 4 },
    });
    assert.equal(ru.ok, true, `use-without-uid + disarm: ${ru.ok ? '' : fmtFail(ru)}`);
    assertItemsRead(ru, 'use-without-uid + disarm');
    assert.equal(ru.steps[3].fired, null, `the USE press armed item 1 and fired nothing (${JSON.stringify(ru.steps[3]).slice(0, 300)})`);
    assert.equal(ru.steps[4].disarmed, true, 'disarm opened and closed the inventory');
    // read the hands EXPLICITLY: the plan's only claim [1] was read at step 2 and no later step re-declares it, so the executor reads
    // no more (a claimed change is read at the next quiet frontier; the last claim again at the plan end only if declared after its read)
    const handsAfter = await T.readHands();
    assert.deepEqual(handsAfter, [1], `item 1 was not spent by the plain tap: the cursor had dropped (hands ${JSON.stringify(handsAfter)})`);
    out.useDisarm = { ...trail(ru), handsAfter };
    // 3. minigame outcome cancel (the v1.1 form of input {cancel:true})
    const rc = await T.run({ start: { block: 8021 }, steps: [{ a: 'minigame', kind: 'roll', outcome: 'cancel', expect: { verdict: 24 } }] });
    assert.equal(rc.ok, true, `roll outcome cancel: ${rc.ok ? '' : fmtFail(rc)}`);
    out.rollCancel = { verdict: rc.steps[0].verdictScp, path: rc.path };
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([4], 'rop6-replay-v11-legs'), out };
  },
};

/** [TXF3] H-SV3-2(f): the op251 inventory re-open, OK type. Block 223302 =
 *  [1, 64, 64, 67, 109(164), 109(166), 159, 251(u16@8=1), 2]: two text taps, two SILENT item grants, a fade,
 *  then the re-open with hands [164, 166]. The OK type shows no GoGame (THEATER SetInvenType @0x1a95e6-e8 hides
 *  member +0x2a8), so tap/pan/menu/disarm refuse by name (inven-open-ok-type), closeInven throws, readHands leaves
 *  the re-open open, and a `use` press goes INSIDE it (the Ok twin): item 164's USE script (SET_11 use=11, staged
 *  defOffset 2000, the resumed map-1 field's band) fires block 2011 = [1, 64, 67, 114, 2]. A `use` with a
 *  uid whose press fires refuses by name (inven-reopened, second boot). The USE-type press is pinned by the
 *  solver case (steps 212/222 reuse 7012's/7013's re-open). (The first candidate, 161219, sits in the
 *  161000..161352 dead band: no range-table entry covers it, so staged boots hit the silent miss; 223302
 *  routes file 194 like its content chunk.) */
const rop6ReplayInvenReopen = {
  id: 'rop6-replay-inven-reopen-ok',
  title: 'P6-TXF3 H-SV3-2(f): an OK-type op251 re-open (staged block 223302, u16@8=1: no GoGame) is pressed inside (Ok fires the USE script); tap/pan/menu/disarm refuse by name; a use-with-uid whose press fires refuses as inven-reopened',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'replay', 'inven'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    // boot 1: the texts, the two silent grants, the fade, the OK re-open. The staged block starts async:
    // wait for its text wait first (a drain right after boot would see a transient quiet and return early)
    await T.bootFromBlock(223302);
    const w0 = await T.run({ steps: [{ a: 'wait', until: 'waits=text', ms: 30000 }] }, { boot: false });
    assert.equal(w0.ok, true, `223302 parks on its text: ${w0.ok ? '' : fmtFail(w0)}`);
    const d0 = await T.drain();
    assert.equal(d0.quiet, true, `223302 settles to a quiet frontier (parked ${d0.parked})`);
    let ds = await T.ds();
    assert.equal(ds.rop6Block, '223302', 'still on 223302 after the texts');
    assert.ok(String(ds.rop6Inven).startsWith('shown'), `the op251 re-open left the inventory up (${ds.rop6Inven})`);
    const hits0 = parseHits(ds.rop6InvenHits);
    assert.ok(!hits0.some((h) => h.name === '_sgGoGame'), `the OK type shows no GoGame (${hits0.map((h) => h.name).join(',')})`);
    // the hands, read without disturbing the re-open
    const hands = await T.readHands();
    assert.deepEqual(hands, [164, 166], 'the two silent op109 grants');
    ds = await T.ds();
    assert.ok(String(ds.rop6Inven).startsWith('shown'), 'readHands leaves the re-open open');
    // a direct close throws (there is no GoGame to tap)
    await assert.rejects(T.closeInven(), /publishes GoGame/, 'closeInven on an OK re-open throws');
    // every field/HUD step refuses by name, before any finger (the re-open stays up for each leg)
    for (const [kind, steps] of [['tap', [{ a: 'tap', uid: 3 }]], ['pan', [{ a: 'pan', dx: 10, dy: 0 }]], ['menu', [{ a: 'menu', row: 0 }]], ['disarm', [{ a: 'disarm' }]]]) {
      const r = await T.run({ steps }, { boot: false });
      assert.equal(r.ok, false, `${kind} refuses with an OK re-open up`);
      assert.equal(r.extra && r.extra.gap, 'inven-open-ok-type', `${kind} names inven-open-ok-type (${r.what}: ${JSON.stringify(r.got)})`);
      ds = await T.ds();
      assert.ok(String(ds.rop6Inven).startsWith('shown'), `the re-open is still up after the refused ${kind}`);
    }
    // the press inside it: Ok on 164 fires its USE script (SET_11 use=11; staged defOffset 2000 -> 2011)
    const rp = await T.run({ steps: [{ a: 'use', item: 164, drain: false }] }, { boot: false });
    assert.equal(rp.ok, true, `the Ok press inside the OK re-open: ${rp.ok ? '' : fmtFail(rp)}`);
    assert.equal(rp.steps[0].fired, 2011, 'the press fired block 2011');
    assert.equal(rp.steps[0].reused, true, 'the press reused the re-open (no ItemBut strike)');
    ds = await T.ds();
    assert.equal(String(ds.rop6InvenTap), 'use:0:2011', 'the page recorded the Ok press');
    const d1 = await T.drain();
    assert.equal(d1.quiet, true, `block 2011 settles (parked ${d1.parked})`);
    ds = await T.ds();
    assert.equal(ds.rop6Block, '2011', 'block 2011 ran to its end');
    // boot 2: a use-with-uid whose Ok press fires refuses by name (the solver's split shape)
    await T.bootFromBlock(223302);
    const w2 = await T.run({ steps: [{ a: 'wait', until: 'waits=text', ms: 30000 }] }, { boot: false });
    assert.equal(w2.ok, true, `boot 2 parks on its text: ${w2.ok ? '' : fmtFail(w2)}`);
    const d2 = await T.drain();
    assert.equal(d2.quiet, true, `boot 2 settles to the re-open (parked ${d2.parked})`);
    const ru = await T.run({ steps: [{ a: 'use', item: 164, uid: 3 }] }, { boot: false });
    assert.equal(ru.ok, false, 'use-with-uid refuses when its press inside the re-open fires');
    assert.equal(ru.extra && ru.extra.gap, 'inven-reopened', `it names inven-reopened (${ru.what}: ${JSON.stringify(ru.got)})`);
    assert.equal(String((ru.oracle || {}).rop6InvenTap), 'use:0:2011', 'the press still fired block 2011 before the refusal');
    const d3 = await T.drain();
    assert.equal(d3.quiet, true, `boot 2 settles after the refusal (parked ${d3.parked})`);
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return {
      coverage: cov([], 'rop6-replay-inven-reopen-ok'),
      hands, refused: ['tap', 'pan', 'menu', 'disarm'],
      press: { fired: rp.steps[0].fired, tap: 'use:0:2011', afterBlock: '2011' },
      splitRefusal: { gap: ru.extra.gap, tap: String((ru.oracle || {}).rop6InvenTap) },
    };
  },
};

/** [TXF3] V2-TXF MF1 proof (BY NAME, not in the replay lane: its id/title/tags avoid the
 *  `rop6-replay` filter string). Three fresh boots to map5->6 step 9 (the release QTE at block 5016 that lane
 *  9pxym case (b) and diagnostic 7nu5u boot 2 missed): each boot replays map4->5 and map5->6 exactly like the
 *  lane while a 15 ms poller records the raw `rop6Verdict:rop6QteLive` timeline from the rush step (7) through
 *  the release step (9). [p6-INT5] F6 RETIRED by QX: every boot must show NO stale marks (the releases are won
 *  by the still-finger hold); the timelines still show the first-frame window (`ph1:bar0:rnull:frm1:h0`) the
 *  rate settle closes before the finger goes down. */
const rop6Txf3F6Multiboot = {
  id: 'rop6-txf3-f6-multiboot',
  title: 'P6-TXF3 MF1 proof (by name): 3 fresh boots to map5->6 step 9, no release stale-marked (F6 retired by QX); raw live timelines show the first-frame settle window',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'tx', 'qte', 'f6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const T = createToucher(page, { base: baseUrl });
    const boots = [];
    for (let b = 0; b < 3; b += 1) {
      await T.bootFromMenuRow(1); // HARNESS-ONLY boot, like the rope case
      const r45 = await T.run({ steps: PLAN_MAP4_TO_5, end: { map: 5 } }, { boot: false });
      assert.equal(r45.ok, true, `boot ${b}: map4->5 replays: ${r45.ok ? '' : fmtFail(r45)}`);
      // the raw timeline poller runs from the end of the rush step (7) to the end of the release step (9)
      const tl = [];
      let stop = false;
      let recDone = null;
      const t0 = Date.now();
      const r56 = await T.run({ steps: PLAN_MAP5_TO_6, end: { map: 6 } }, {
        boot: false,
        onStep: (i) => {
          if (i === 7) {
            recDone = (async () => {
              while (!stop) {
                try {
                  const d = await T.ds();
                  if (tl.length < 4000) tl.push(`${Date.now() - t0}:${d.rop6Verdict || '-'}:${d.rop6QteLive || '-'}`);
                } catch { /* a sample never breaks the run */ }
                await T.sleep(15);
              }
            })();
          }
          if (i === 9) stop = true;
        },
      });
      if (recDone) await recDone;
      assert.equal(r56.ok, true, `boot ${b}: map5->6 replays: ${r56.ok ? '' : fmtFail(r56)}`);
      assertF6KnownDefect(r56, `boot ${b} map5->6`, []); // [p6-INT5] F6 retired: won by the hold, never stale-filled
      const live = tl.filter((s) => /:qte:[A-Za-z]+:0:/.test(s));
      const frm1 = live.find((s) => /:frm1:/.test(s) && /:rnull:/.test(s));
      boots.push({
        f6: r56.f6, samples: tl.length, liveSamples: live.length,
        sawFrm1Rnull: !!frm1, firstLive: live.slice(0, 12),
        step9: r56.steps[9] ? { f6: r56.steps[9].f6 || null } : null,
      });
    }
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return { coverage: cov([4, 5, 6], 'rop6-txf3-f6-multiboot'), boots };
  },
};

/** [FGR] The SV4 frozen New Game plans, verbatim fixtures (deep-equal to D:/p6-brief/tmp-SV4/story-0-29.json
 *  segments 0 and 1; never hand-edited). Serial 0: row 111, fresh store, 1300 steps, ends map 23 block 23000
 *  holding item 31. Serial 12: row 26 positional on that carried store, 703 steps, ends map 30 block 30000. */
function loadNewgameFixture(serial) {
  const name = serial === 0 ? 'rop6-newgame-serial0.plan.json' : 'rop6-newgame-serial12.plan.json';
  return JSON.parse(fs.readFileSync(fileURLToPath(new URL(`./lib/${name}`, import.meta.url)), 'utf8'));
}

/** [FGR] Per-map rows of one serial run: map transitions from the steps' own after-oracle, with the taps/drags
 *  the onStep snapshots counted and the row's end block/waits. */
function fullPerMap(r, snaps) {
  const rows = [];
  let cur = null;
  const at = (k) => (k < 0 ? snaps.base : snaps.steps[k]);
  for (const s of r.steps) {
    const m = s.after ? s.after.map : null;
    if (!cur || cur.map !== m) {
      if (cur) rows.push(cur);
      cur = { map: m, from: s.i, to: s.i, ms: 0, endBlock: null, endWaits: null };
    }
    cur.to = s.i;
    cur.ms += s.ms || 0;
    cur.endBlock = s.after ? s.after.block : null;
    cur.endWaits = s.after ? s.after.waits : null;
  }
  if (cur) rows.push(cur);
  for (const row of rows) {
    const a = at(row.from - 1) || { taps: 0, drags: 0 };
    const b = at(row.to) || { taps: 0, drags: 0 };
    row.taps = b.taps - a.taps;
    row.drags = b.drags - a.drags;
  }
  return rows;
}

/** [FGR] A condensed trail: non-advance steps in full (like trail()), consecutive advances as one range. */
function trailCompact(r) {
  const out = [];
  let run = null;
  const flush = () => { if (run) out.push(`${run.from}-${run.to}:advance x${run.n}${run.tail}`); run = null; };
  for (const s of r.steps) {
    const tail = ` > ${s.after ? `${s.after.block}@${s.after.map}` : '?'}${s.path && s.path.length ? ` [${s.path.join('>')}]` : ''}`;
    if (s.a === 'advance') {
      if (run) { run.to = s.i; run.tail = tail; run.n += 1; } else run = { from: s.i, to: s.i, n: 1, tail };
    } else {
      flush();
      out.push(`${s.i}:${s.a}${s.uid !== undefined ? `#${s.uid}` : ''}${s.item !== undefined ? `+${s.item}` : ''}${s.answer !== undefined ? `:a${s.answer}` : ''}${s.char !== undefined ? `:c${s.char}` : ''}${s.x !== undefined ? `:${s.x}+${s.y}` : ''}${(s.a === 'qte' || s.a === 'minigame') && s.kind ? `:${s.kind}` : ''}${qteMarks(s)}${tail}`);
    }
  }
  flush();
  return { startAt: r.startAt, steps: out, path: r.path, f6: r.f6 || [] };
}

/** [FGR] A 1 Hz guest-tick sampler (stopped by the returned function); measures the device-true tick rate
 *  the replay actually ran at (F-FGR4: a loaded box ticks slower; the polls resolve on state, never on time).
 *  Also records the save key when it changes (the chain's autosave timeline — ladder entry needs a chain save). */
function sampleTicks(T, rec) {
  let stop = false;
  (async () => {
    while (!stop) {
      try {
        const d = await T.ds();
        const tick = Number(String(d.rop6Tick || '').split('/')[0]);
        if (Number.isFinite(tick)) rec.push({ wall: Date.now(), tick, save: String(d.rop6Save || '') });
      } catch { /* the page is busy; next sample */ }
      await new Promise((r) => setTimeout(r, 1000));
    }
  })();
  return () => { stop = true; };
}

/** [FGR] The autosave timeline: the save key's changes with wall offsets (empty when the chain never saves). */
function saveTimeline(ticks) {
  const out = [];
  let prev = null;
  const t0 = ticks.length ? ticks[0].wall : 0;
  for (const s of ticks) {
    if (s.save && s.save !== prev) {
      prev = s.save;
      out.push({ atSec: Math.round((s.wall - t0) / 1000), save: s.save });
    }
  }
  return out;
}

/** [FGR] Guest tick rates from a sampler record: overall + worst 1 s gap (n/a when empty). */
function tickRates(ticks) {
  if (!ticks || ticks.length < 2) return 'n/a';
  const a = ticks[0];
  const b = ticks[ticks.length - 1];
  const overall = ((b.tick - a.tick) / Math.max(1, (b.wall - a.wall) / 1000)).toFixed(1);
  let worst = Infinity;
  for (let k = 1; k < ticks.length; k += 1) {
    const dt = (ticks[k].wall - ticks[k - 1].wall) / 1000;
    const rate = (ticks[k].tick - ticks[k - 1].tick) / dt;
    // a negative delta is the counter resetting on a page navigation (boot gotos), not a slow gap
    if (dt > 0.5 && rate >= 0) worst = Math.min(worst, rate);
  }
  return `${overall}/s overall${Number.isFinite(worst) ? `, worst-gap ${worst.toFixed(1)}/s` : ''} (${ticks.length} samples)`;
}

/** [FGR] Failure context for the full replay: the failing step + the last 8 completed steps + the per-map
 *  rows so far + the guest tick rate (the full oracle lives in the dom.txt artifact). */
function failCtxFull(r, snaps, ticks) {
  const f = { step: r.step, a: r.a, what: r.what, expected: r.expected, got: r.got };
  const last = r.steps.slice(-8).map((s) => `${s.i}:${s.a}>${s.after ? `${s.after.block}@${s.after.map}` : '?'}${s.ms > 5000 ? `/${(s.ms / 1000).toFixed(0)}s` : ''}`).join(' ');
  const rows = fullPerMap(r, snaps).map((row) => `${row.map}[${row.from}-${row.to}]`).join('>');
  return `step ${f.step} ${f.a}: ${f.what} (want ${JSON.stringify(f.expected)} got ${JSON.stringify(f.got)}) | trail: ...${last} | maps: ${rows} | tick: ${tickRates(ticks)}`;
}

/** [FGR] Named unreadable item claims + F6 stale-hold marks of the New Game replay (pinned from the first green
 *  run; each entry verified by hand against the trail before it is named here — record FGR1-full-replay.md).
 *  S0's four: run-5's replay went fully green and the audit reported exactly these (each window has no quiet
 *  landing while its claim is pending — checked against the plan expects). S12's seven: predicted by the same
 *  claim/verifier simulation that reproduces S0's four exactly (run-6 confirms; the assertion stays fail-closed). */
const FGR_NEWGAME_S0_UNREADABLE = ['448>452:[5,11,9,6]', '757>1028:[]', '1028>1029:[19]', '1029>1030:[19,20]'];
const FGR_NEWGAME_S12_UNREADABLE = ['153>357:[]', '357>358:[22]', '381>385:[25]', '393>394:[25,27,24]', '396>402:[27,24]', '404>409:[28]', '411>418:[]'];
/** [FGR] Named ladder unreadables (same fail-closed rule as New Game: the list must EXACTLY equal the run's
 *  observed unverified set — any new unreadable fails). Each span was verified quiet-free from the PLAN (the
 *  hands open only at a quiet frontier — the talk window eats taps mid-dialogue, so no touch can read them):
 *  s30's [74] spans 16 text/qte steps and 180>end:[] spans steps 180..486 with zero quiet frontiers before
 *  step 487's episode-1 ending block 68012 transitions rop6State out of 'play'; s62's 158>end:[162] is the
 *  last-claim rule (step 159 already read [162], and closing step 197's chapter-clear printpopup transitions
 *  rop6State out of 'play' to the main menu, where no field HUD ItemBut exists); s72's [194] a single itempop
 *  step; s70's six spans are itempop/text-only, and s70's 101>end:[] is the last-claim rule (verifyLastClaim
 *  needs a read at/after the last declaration; the plan ends mid-talk at step 131, so no touch can take it). */
const FGR_LADDER_UNREADABLE = {
  s30: ['164>180:[74]', '180>end:[]'],
  s62: ['158>end:[162]'],
  s70: ['29>30:[182,184]', '47>52:[184,185]', '54>59:[188]', '71>72:[188,186,189,190]', '73>78:[186]', '80>85:[]', '101>end:[]'],
  s72: ['1038>1039:[194]'],
};
const FGR_NEWGAME_S0_F6 = [];
const FGR_NEWGAME_S12_F6 = [];

const rop6ReplayFullNewgame = {
  id: 'rop6-replay-full-newgame',
  title: 'P6-FGR: the whole New Game by real canvas touches on the phone profile (SV4 serial 0: 1300 steps maps 21 -> 23 from the title row 111, then serial 12: 703 steps maps 23 -> 30 in-session from that real end state): STRICT replay, every block/map/waits/item checked',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fgr', 'replay', 'full'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 3600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const fx0 = loadNewgameFixture(0);
    const fx12 = loadNewgameFixture(12);
    assert.equal(fx0.plan.dsl, '1.1', 'serial 0 is a DSL 1.1 plan');
    assert.equal(fx12.plan.dsl, '1.1', 'serial 12 is a DSL 1.1 plan');
    assert.equal(fx0.plan.steps.length, 1300, 'serial 0 has 1300 steps');
    assert.equal(fx12.plan.steps.length, 703, 'serial 12 has 703 steps');
    assert.deepEqual([fx0.plan.start.episodeRow, fx0.plan.end.map, fx0.plan.end.block], [111, 23, 23000], 'serial 0: row 111 -> map 23 block 23000');
    assert.deepEqual([fx12.plan.end.map, fx12.plan.end.block], [30, 30000], 'serial 12 ends map 30 block 30000');
    const kinds0 = {};
    for (const st of fx0.plan.steps) kinds0[st.a] = (kinds0[st.a] || 0) + 1;
    const kinds12 = {};
    for (const st of fx12.plan.steps) kinds12[st.a] = (kinds12[st.a] || 0) + 1;
    const T = createToucher(page, { base: baseUrl });
    const ticks0 = [];
    const snap0 = { base: { taps: T.stats.taps, drags: T.stats.drags }, steps: [] };
    const stopTicks0 = sampleTicks(T, ticks0);
    const r0 = await T.run(fx0.plan, {
      unverified: 'report',
      onStep: (i) => { snap0.steps[i] = { taps: T.stats.taps, drags: T.stats.drags }; },
    });
    stopTicks0();
    assert.equal(r0.ok, true, `serial 0 replays: ${r0.ok ? '' : failCtxFull(r0, snap0, ticks0)}`);
    assert.equal(r0.steps.length, 1300, 'every serial-0 step ran');
    assertItemsRead(r0, 'serial 0', FGR_NEWGAME_S0_UNREADABLE);
    assertF6KnownDefect(r0, 'serial 0', FGR_NEWGAME_S0_F6);
    const ds0 = await T.ds();
    assert.equal(ds0.rop6Swap, '23:23000', 'map 23 is shown after serial 0');
    // serial 12 continues IN-SESSION from serial 0's real end state (no boot, no mint: its step 0 is
    // use 31 @ uid 3 on map 23, and serial 0 ends holding item 31)
    const ticks12 = [];
    const snap12 = { base: { taps: T.stats.taps, drags: T.stats.drags }, steps: [] };
    const stopTicks12 = sampleTicks(T, ticks12);
    // [FGR] H-FGR1: the fixture's serial-12 end.block (30000) is not device-true — the replay's own
    // step 702 lands 30006-quiet@30 and the game completes there (play=done, saved:30006; 30000 is map 30's
    // entry band, long past). The steps run verbatim; only the end CHECK drops the wrong block (map stays).
    // Revert to `T.run(fx12.plan, ...)` when SV4 re-issues end.block=30006. Record FGR1-full-replay.md s.13.
    const r12 = await T.run({ ...fx12.plan, end: { map: 30 } }, {
      boot: false, unverified: 'report',
      onStep: (i) => { snap12.steps[i] = { taps: T.stats.taps, drags: T.stats.drags }; },
    });
    stopTicks12();
    assert.equal(r12.ok, true, `serial 12 replays: ${r12.ok ? '' : failCtxFull(r12, snap12, ticks12)}`);
    assert.equal(r12.steps.length, 703, 'every serial-12 step ran');
    assertItemsRead(r12, 'serial 12', FGR_NEWGAME_S12_UNREADABLE);
    assertF6KnownDefect(r12, 'serial 12', FGR_NEWGAME_S12_F6);
    const ds = await T.ds();
    assert.equal(ds.rop6Swap, '30:30000', 'map 30 is shown');
    // [FGR] H-FGR1: the device-true New Game terminus (see above): 30006-quiet@30, play done, saved.
    assert.equal(ds.rop6Block, '30006', 'the terminus band parked (H-FGR1: plan end.block 30000 is map 30\'s entry band)');
    assert.equal(ds.rop6Waits || '', '', 'the terminus is quiet (H-FGR1)');
    assert.match(String(ds.rop6Play || ''), /^done:/, 'the play session completed (H-FGR1)');
    assert.equal(ds.rop6Save, 'saved:30006', 'the chain-end save is the terminus band (H-FGR1)');
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    return {
      coverage: cov([21, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30], 'rop6-replay-full-newgame'),
      serial0: { planMs: r0.ms, taps: r0.taps, drags: r0.drags, steps: r0.steps.length, kinds: kinds0, tick: tickRates(ticks0), saves: saveTimeline(ticks0), items: { read: r0.verified.length, unreadable: r0.unverified }, f6: r0.f6, notes: T.state.notes.slice(0, 24), perMap: fullPerMap(r0, snap0), trail: trailCompact(r0) },
      serial12: { planMs: r12.ms, taps: r12.taps, drags: r12.drags, steps: r12.steps.length, kinds: kinds12, tick: tickRates(ticks12), saves: saveTimeline(ticks12), items: { read: r12.verified.length, unreadable: r12.unverified }, f6: r12.f6, notes: T.state.notes.slice(0, 24), perMap: fullPerMap(r12, snap12), trail: trailCompact(r12) },
    };
  },
};

function loadLadderFixture() {
  return JSON.parse(fs.readFileSync(fileURLToPath(new URL('./lib/rop6-ladder-samples.plan.json', import.meta.url)), 'utf8'));
}

/** [FGR] Harness-stages a ladder sample's solver start store through the engine's own save writer
 *  (same legitimacy as bootFromBlock: the bytes after the write are the engine's; every touch after
 *  is real). Solver gs keys overlay the fresh GameSwitch 1:1 (names match by construction); length-
 *  mismatched or unknown fields are SKIPPED and reported (the run then verifies loudly). The minted
 *  save says "at the store map's entry" (map*1000 band + map tail): coherent, and never continued —
 *  the sample enters through the episode screen. A null store mints FRESH (storeless SV4 segments:
 *  a fresh switch in the production sizes + empty hands + the entry patch; position = freshMap, the
 *  plan's first-step map). Returns { skipped }. */
async function mintLadderStore(page, store, row, epi, freshMap = null) {
  return page.evaluate(async ({ solverStore, goalRow, goalEpi, entryMap }) => {
    const save = await import('/src/packs/rop6/core/save.js');
    const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const decode = (v) => {
      if (v && typeof v === 'object' && typeof v.b64 === 'string' && typeof v.$ta === 'string') {
        const bytes = b64(v.b64);
        if (v.$ta === 'Int32Array') return bytes.length % 4 === 0 ? new Int32Array(bytes.buffer.slice(0)) : bytes;
        return bytes;
      }
      if (Array.isArray(v)) return v.map(decode);
      if (v && typeof v === 'object') {
        const o = {};
        for (const k of Object.keys(v)) o[k] = decode(v[k]);
        return o;
      }
      return v;
    };
    try { localStorage.clear(); } catch { /* private mode */ }
    // [p6-FGR] fresh mint (storeless segments): the production sizes (boot.js:450 SET_13/SET_14 counts;
    // uniform 59/597 across every solver store — a wrong size breaks the install loudly, never subtly).
    const sizes = solverStore
      ? { charCount: solverStore.gs.charCount ?? 0, profileCount: solverStore.gs.profileCount ?? 0 }
      : { charCount: 59, profileCount: 597 };
    const gs = save.createRoP6GameSwitch(sizes);
    const skipped = [];
    if (solverStore) {
      for (const [k, v] of Object.entries(solverStore.gs)) {
        if (k === 'charCount' || k === 'profileCount') continue; // sized the factory above
        if (!(k in gs)) { skipped.push(`${k}:no-engine-prop`); continue; }
        const dec = decode(v);
        const fresh = gs[k];
        if ((fresh instanceof Uint8Array || fresh instanceof Int32Array) && dec && dec.constructor === fresh.constructor && dec.length !== fresh.length) {
          skipped.push(`${k}:len ${dec.length}!=${fresh.length}`);
          continue;
        }
        gs[k] = dec;
      }
    }
    // the ladder climb's unlock for this row: the solver starts mid-ladder with the row unlisted
    // (goal/clear 0/0), but the live episode screen lists iff the states are non-zero. Set 2/2 — run-9's
    // listed-never-cleared shape (first-play state, not the cleared replay state 3) — plus the epi
    // struct when the strip lacks the tab. Everything else stays solver-verbatim. Goal pools are
    // MSB-first pairs (run-9 byte[43]=0x08 reads getter 2 for goal 174); no goal setter is exposed.
    const bi = goalRow >> 2;
    const sh = (3 - (goalRow & 3)) * 2;
    gs.goalStates[bi] = (gs.goalStates[bi] & ~(3 << sh)) | (2 << sh);
    gs.setClearGoalState(goalRow, 2);
    // [p6-FGR] the tab binds goals by STRUCT position, not episode (screens.js:1096: missionObjs(structPos[i])):
    // structing only the entry tab misbinds it to episode 0's vector (all clear-0 -> the tab lists [] -> the
    // entry row is unlisted). Fill the whole epi prefix 0..goalEpi (zero-states only; the shipped sheet lists
    // mains first, so structPos[goalEpi] === goalEpi and the tab shows the entry episode's own goals).
    for (let e = 0; e <= goalEpi; e += 1) {
      if (gs.getEpiState(e) === 0) gs.setEpiState(e, 2);
    }
    if (gs.getGoalState(goalRow) !== 2 || gs.getClearGoalState(goalRow) !== 2) throw new Error(`mint patch did not take for row ${goalRow}`);
    const invSrc = solverStore ? solverStore.inv : null;
    const inv = invSrc === null
      ? new Uint8Array(27).map((_, i) => (i % 3 === 2 ? 0 : 255)) // empty slots: id 0xffff, flag 0 (live shape)
      : Uint8Array.from(invSrc);
    const atMap = solverStore ? solverStore.map : entryMap;
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: atMap * 1000, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), { inv, map: { id: atMap, sub: -1 } });
    return { skipped };
  }, { solverStore: store, goalRow: row, goalEpi: epi, entryMap: freshMap });
}

/** [FGR] Sampled ladder segments by real canvas touches: per sample, stage the start (the fixture's
 *  fgr.route: transplant the chain-end store for s50, mint the solver's start store through the engine's
 *  own writer for carried-store samples, fresh-mint for storeless ones) -> boot -> title -> hub ->
 *  episode -> arrows to the epi tab -> row Start twin -> the segment plan VERBATIM (strict, boot:false).
 *  Each sample re-stages fresh, so samples are independent; blocked samples (fgr.blocked names the
 *  hand-off) skip LOUDLY. Runs every playable sample and reports all (a failure's evidence rides with
 *  its sample); asserts all-playable-green at the end. */
const rop6ReplayLadder = {
  id: 'rop6-replay-ladder-sampled',
  title: 'P6-FGR: sampled ladder segments by real touches (staged start, episode arrows, row Start, verbatim SV4 segments)',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fgr', 'replay', 'ladder'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 7200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const fx = loadLadderFixture();
    assert.ok(fx.chainEnd.snapshot['roomofprey6.save'] && fx.chainEnd.snapshot['roomofprey6.save'].length > 100, 'the chain-end snapshot carries roomofprey6.save');
    const T = createToucher(page, { base: baseUrl });
    const out = {};
    const failed = {};
    const maps = new Set();
    for (const smp of fx.samples) {
      assert.equal(smp.plan.dsl, '1.1', `s${smp.serial} is a DSL 1.1 plan`);
      assert.equal(smp.plan.start.episodeRow, smp.row, `s${smp.serial} starts at its row`);
      assert.equal(smp.plan.start.setup.find((x) => x.startEpisode).startEpisode.epiNum, smp.epi, `s${smp.serial} lives on its epi tab`);
      // [p6-FGR] blocked samples skip loudly (the hand-off owns them); the case proves the playable set.
      if (smp.fgr && smp.fgr.blocked) {
        out[`s${smp.serial}`] = { row: smp.row, epi: smp.epi, blocked: smp.fgr.blocked, startHands: smp.plan.start.hands ?? null, reason: 'carried-hands start: no touch route establishes it (menu entry starts empty-handed; H-FGR2 owns the device ruling)' };
        continue;
      }
      const route = (smp.fgr && smp.fgr.route) || (smp.store ? 'mint' : 'transplant');
      assert.ok(route === 'mint' || route === 'fresh-mint' || route === 'transplant', `s${smp.serial} names a known entry route`);
      if (route === 'mint') assert.ok(smp.store, `s${smp.serial} mint route carries a store`);
      if (route === 'fresh-mint') assert.ok(!smp.store, `s${smp.serial} fresh-mint route is storeless`);
      const ticks = [];
      const snap = { base: { taps: T.stats.taps, drags: T.stats.drags }, steps: [] };
      const entryT0 = Date.now();
      try {
        await T.neutralPage();
        // the mint stages the solver's start store through the engine's own writer (a sequential climb
        // would bank the same hands/flags live over many more minutes; the sample's own green run
        // verifies the mint loudly). Fresh mints stage a fresh switch + the entry patch.
        let minted = null;
        if (route === 'mint') minted = await mintLadderStore(page, smp.store, smp.row, smp.epi);
        if (route === 'fresh-mint') minted = await mintLadderStore(page, null, smp.row, smp.epi, smp.plan.steps[0].expect.map);
        if (minted) assert.deepEqual(minted.skipped, [], `s${smp.serial} mint overlays every solver field`);
        if (route === 'transplant') await T.restoreStorage(fx.chainEnd.snapshot);
        await T.bootPage('');
        await T.titleToHub();
        await T.hubToEpisode();
        await T.switchEpisodeTab(smp.epi);
        const dEntry = await T.startMissionRow(smp.row);
        const entryMs = Date.now() - entryT0;
        const stopTicks = sampleTicks(T, ticks);
        const r = await T.run(smp.plan, {
          boot: false, unverified: 'report',
          onStep: (i) => { snap.steps[i] = { taps: T.stats.taps, drags: T.stats.drags }; },
        });
        stopTicks();
        assert.equal(r.ok, true, `s${smp.serial} replays: ${r.ok ? '' : failCtxFull(r, snap, ticks)}`);
        assert.equal(r.steps.length, smp.plan.steps.length, `every s${smp.serial} step ran`);
        assertItemsRead(r, `s${smp.serial}`, FGR_LADDER_UNREADABLE[`s${smp.serial}`] || []); // named unreadables (fail-closed: the list must exactly equal observed)
        assertF6KnownDefect(r, `s${smp.serial}`, []);
        const perMap = fullPerMap(r, snap);
        for (const row of perMap) maps.add(row.map);
        const kinds = {};
        for (const st of smp.plan.steps) kinds[st.a] = (kinds[st.a] || 0) + 1;
        const staged = route === 'transplant' ? 'live chain-end transplant' : (route === 'fresh-mint' ? `fresh mint (entry map ${smp.plan.steps[0].expect.map})` : `minted map ${smp.store.map} (skipped: ${minted.skipped.join(',') || 'none'})`);
        out[`s${smp.serial}`] = { row: smp.row, epi: smp.epi, store: staged, entryBlock: dEntry.rop6Block, entryMs, planMs: r.ms, taps: r.taps, drags: r.drags, steps: r.steps.length, kinds, tick: tickRates(ticks), saves: saveTimeline(ticks), items: { read: r.verified.length, unreadable: r.unverified }, f6: r.f6, notes: T.state.notes.slice(0, 12), perMap, trail: trailCompact(r) };
      } catch (err) {
        failed[`s${smp.serial}`] = String((err && err.message) || err).slice(0, 2000);
        out[`s${smp.serial}`] = { row: smp.row, epi: smp.epi, failed: String((err && err.message) || err).slice(0, 2000) };
      }
    }
    assert.deepEqual(errs, [], 'no page errors');
    assert.deepEqual(T.errors, [], 'no toucher page errors');
    // [p6-FGR] the per-sample table rides the assert message: a throw loses the return value, the message survives.
    const table = Object.keys(out).map((k) => `${k}:${out[k].blocked ? `blocked-${out[k].blocked}` : (out[k].failed ? 'FAILED' : `green-${out[k].steps}steps-${out[k].entryBlock}`)}`).join(' ');
    assert.equal(Object.keys(out).filter((k) => out[k].blocked).length, 0, `zero blocked ladder samples [${table}]`);
    assert.deepEqual(failed, {}, `every playable ladder sample replays (0 blocked) [${table}]`);
    return { coverage: cov([...maps].sort((a, b) => a - b), 'rop6-replay-ladder-sampled'), samples: out };
  },
};

export const cases = [
  rop6ReplayWall,
  rop6ReplayRope,
  rop6ReplayChapter,
  rop6ReplayMinigames,
  rop6ReplaySteps,
  rop6ReplayDesktop,
  rop6ReplayLandscape,
  rop6ReplaySolver,
  rop6ReplayDesktopQte,
  rop6ReplayV11Legs,
  rop6ReplayInvenReopen,
  rop6TxQteCensus,
  rop6Txf3F6Multiboot,
  rop6ReplayFullNewgame,
  rop6ReplayLadder,
];
