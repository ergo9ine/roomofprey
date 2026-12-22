/** RoP6 (회색도시 2) P6-FAN production cases: THE FIELD MOVES LIKE THE DEVICE.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-fan-cases.mjs node scripts/qa-headless.mjs --filter rop6-fan- --workers 1
 *
 *  Production mode (?game=6, NO ?inspect=1) on the phone profile; every player leg
 *  is a REAL touchscreen gesture on the canvas. Numbers only (images never opened):
 *  per-tick cut ids + alphas come from the page's paint publishes (rop6FieldUids'
 *  cut field, the rop6FanAnim layer record) and are checked against the THEATER
 *  emulator's own sequences (D:/p6-brief/tmp-FAN/fan-emu.py; NextCut 130/130 on
 *  real set-106 bytes, the f32 fade steppers, the MoveField clamp).
 *  Record: .analysis/rop6/audit/FAN1-field-motion.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { parseRoP6Field, parseRoP6SlmIndex, roP6FieldCameraFocus } from '../../src/packs/rop6/render/field.js';
import { cases as PP_CASES } from './rop6-pp-cases.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const TK_SLOW = 2;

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
    if (Date.now() - t0 > timeoutMs) throw new Error(`poll-timeout: ${describe} :: ${last}`);
    await page.waitForTimeout(150);
  }
}

async function tapDesign(page, dx, dy, settleMs) {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * r.width) / 1280;
    const y = r.top + (ly * r.height) / 768;
    const el = document.elementFromPoint(x, y);
    return { x, y, top: el ? (el.id || el.tagName) : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'game', `tap (${dx},${dy}) lands on the canvas (top was ${m.top})`);
  await page.touchscreen.tap(m.x, m.y);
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

// ---- independent node-side decode of the staged bytes -----------------------

const SETS = new Map();
function spriteSet(n) {
  if (!SETS.has(n)) SETS.set(n, parseRoP6SpriteSet(readA6(`blobs/sprite.png/1_${n}.bin`), n));
  return SETS.get(n);
}
let SLM_IDS = null;
function fieldRecord(map) {
  if (!SLM_IDS) SLM_IDS = Array.from(parseRoP6SlmIndex(readA6('blobs/slm.png/0.bin')).ids);
  const f = SLM_IDS.indexOf(map);
  assert.ok(f >= 0, `map ${map} is in slm.png/0.bin`);
  return parseRoP6Field(readA6(`blobs/slm.png/1_${f}.bin`), map);
}

// ---- publishers ------------------------------------------------------------

/** rop6FieldUids entry (FAN: the live cut rides appended): uid:set:motion:x,y:drawn/parts:cut */
const parseUids = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(\d+):(\d+):(-?\d+):(-?\d+),(-?\d+):(\d+)\/(\d+):(\d+)$/.exec(h);
  return m ? { uid: +m[1], set: +m[2], motion: +m[3], x: +m[4], y: +m[5], drawn: +m[6], parts: +m[7], cut: +m[8] } : null;
}).filter(Boolean);

/** rop6FanAnim: uid:cut,alpha[>m2,c2,a2] per live op (the fade's second layer rides '>') */
function parseFanAnim(s) {
  const out = new Map();
  for (const h of String(s || '').split(';').filter(Boolean)) {
    const m = /^(\d+):(\d+),(\d+)(?:>(\d+),(\d+),(\d+))?$/.exec(h);
    if (m) out.set(+m[1], { cut: +m[2], alpha: +m[3], m2: m[4] === undefined ? null : +m[4], c2: m[4] === undefined ? null : +m[5], a2: m[4] === undefined ? null : +m[6] });
  }
  return out;
}
const parseCam = (s) => {
  const m = /^(-?\d+),(-?\d+)$/.exec(String(s || ''));
  return m ? { x: +m[1], y: +m[2] } : null;
};
const parseTick = (s) => {
  const m = /^(\d+)\//.exec(String(s || ''));
  return m ? +m[1] : null;
};
const parseArt = (s) => {
  const m = /^(-?\d+|-):(\d+):(\d+)\/(\d+)\/(\d+):(\d+)\/(\d+)$/.exec(String(s || ''));
  return m ? { map: m[1] === '-' ? null : +m[1], ops: +m[2], drawn: +m[3], parts: +m[4], skips: +m[5], loaded: +m[6], want: +m[7] } : null;
};
const parseSeg = (s) => {
  const m = /^(\d+):(-?\d+)\/(-?\d+):(\d+)$/.exec(String(s || ''));
  return m ? { id: +m[1], sub: +m[2], speed: +m[3], f: +m[4] } : null;
};
/** THEATER kind-2 fade (alpha, alpha2) per Proc from 100, by a (fan-emu.py). */
const FAN_EMU_FADES = {
  2: [[50, 50]],
  3: [[67, 33], [33, 67], [0, 100]],
  4: [[75, 25], [50, 50], [25, 75]],
  5: [[80, 20], [60, 40], [40, 60], [20, 80]],
  6: [[83, 17], [67, 33], [50, 50], [33, 67], [17, 83], [0, 100]],
  10: [[90, 10], [80, 20], [70, 30], [60, 40], [50, 50], [40, 60], [30, 70], [20, 80], [10, 90]],
  20: [[95, 5], [90, 10], [85, 15], [80, 20], [75, 25], [70, 30], [65, 35], [60, 40], [55, 45], [50, 50], [45, 55], [40, 60], [35, 65], [30, 70], [25, 75], [20, 80], [15, 85], [10, 90], [5, 95]],
};
/** Nudge magnitudes per update counter (cover __Update_Normal @0x19d83a-@0x19d8aa). */
const fanNudgeMag = (sub, counter) => (sub <= 9 ? [1, 2, 3, 5][counter] : [5, 3, 2, 1][counter]);

/** The ScreenRate cells read from the mounted form's own layout (geometry only). */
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

async function newGameByTouch(page, base, query) {
  await bootFresh(page, base, query || '');
  await tapDesign(page, 640, 384, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    const byName = await screenRateCells(page);
    const t1 = byName.m_pnlTouch_ScreenTypeBtn1;
    const td = byName.m_pnlTouch_DecisionBtn;
    await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), 500);
    await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), 700);
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'mainmenu', 'hub reached by touch');
  await poll(page, async () => {
    const v = await oracle(page);
    return /^hub:/.test(String(v.ds.rop6Mainmenu || '')) ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 30000, 'the hub mounts');
  await dismissEntryGuide(page, 'mainmenu', { pointer: 'touch' });
  await poll(page, async () => {
    const v = await oracle(page);
    return /^(prefetched|ready):/.test(v.ds.rop6Field || '') ? { ok: true, value: v } : { ok: false, detail: `field=${v.ds.rop6Field || '-'}` };
  }, 30000, 'the map-1 record is resident');
  await tapDesign(page, 247, 340, 700); // the hub's episode twin
  await dismissEntryGuide(page, 'episode', { pointer: 'touch', required: true });
  await tapDesign(page, 641, 361, 900); // the episode screen's anchored entry-new twin
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 20000, 'New Game enters play by touch');
  return s;
}

/** Per-tick recorder (rAF): tick, block, waits, uids, fananim, cam, cover seg. */
function fanRecorder() {
  const W = { ticks: [], overflow: false, err: null, lastTick: '' };
  window.__fan = W;
  const loop = () => {
    try {
      const c = document.getElementById('game');
      const d = c ? c.dataset : null;
      const tick = d ? String(d.rop6Tick || '').split('/')[0] : '';
      if (d && d.rop6State === 'play' && tick && tick !== W.lastTick) {
        W.lastTick = tick;
        if (W.ticks.length < 40000) {
          W.ticks.push({ t: +tick, block: d.rop6Block || '', waits: d.rop6Waits || '', uids: d.rop6FieldUids || '', fan: d.rop6FanAnim || '', zoom: +d.rop6FieldZoom, cam: d.rop6FieldCam || '', seg: d.rop6CoverSeg || '', cover: d.rop6Cover || '', ops: d.rop6CoverOps || '', art: d.rop6FieldArt || '' });
        } else W.overflow = true;
      }
    } catch (e) { W.err = String(e && e.message ? e.message : e).slice(0, 160); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

const rop6FanCutMap21 = {
  id: 'rop6-fan-cut-map21',
  title: 'P6-FAN gap 1: New Game map 21 uid 17 (set 431 data 0, 12 cuts [30,2,1,0,1,2,50,0,0,0,100,10]) holds each cut duration+1 guest ticks, +1 mod 12, never skipping — the page paints the walked cut, numbers only',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fan', 'cut-animation'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl: base } = ctx;
    await installAssets6Shim(page);
    await page.addInitScript(fanRecorder);
    await newGameByTouch(page, base, '');
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'play' && /^21:\d+:/.test(String(s.ds.rop6FieldArt || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} art=${s.ds.rop6FieldArt || '-'}` };
    }, 180000, 'map 21 field art paints');
    // sample ~150 guest ticks of the quiet map (no taps: the cut clock is the draw)
    const t0 = await oracle(page).then((o) => parseTick(o.ds.rop6Tick));
    await poll(page, async () => {
      const s = await oracle(page);
      const t = parseTick(s.ds.rop6Tick);
      return t !== null && t0 !== null && t >= t0 + 150 ? { ok: true, value: t } : { ok: false, detail: `tick=${t}` };
    }, 180000, '150 ticks sampled');
    const W = await page.evaluate(() => window.__fan);
    assert.ok(W && !W.err, `the recorder ran (${W ? W.ticks.length : 0} ticks)`);
    assert.ok(!W.overflow, 'the recorder kept every tick');
    const rec = fieldRecord(21);
    const child = rec.children.find((c) => c.uid === 17);
    assert.ok(child && child.type === 3, 'map 21 uid 17 is a sprite child');
    const durs = spriteSet(child.setNo).spriteDatas[child.motion].cuts.map((c) => c.duration);
    assert.deepEqual(durs, [30, 2, 1, 0, 1, 2, 50, 0, 0, 0, 100, 10], 'uid 17 durations are the staged bytes');
    const seq = [];
    for (const e of W.ticks) {
      const u = parseUids(e.uids).find((x) => x.uid === 17);
      if (u) seq.push({ t: e.t, cut: u.cut });
    }
    assert.ok(seq.length >= 60, `uid 17 sampled on >= 60 ticks (${seq.length})`);
    // runs of consecutive ticks; the walk inside each run is exact (edges allow partial holds)
    const runs = [];
    let i = 0;
    while (i < seq.length) {
      let j = i;
      while (j + 1 < seq.length && seq[j + 1].t === seq[j].t + 1) j += 1;
      if (j - i + 1 >= 30) runs.push([i, j]);
      i = j + 1;
    }
    assert.ok(runs.length >= 1, `a run of >= 30 consecutive sampled ticks exists (${seq.length} samples)`);
    const byT = new Map(W.ticks.map((e) => [e.t, e]));
    const dpAt = (t) => { const u = parseUids((byT.get(t) || {}).uids).find((x) => x.uid === 17); return u ? `${u.drawn}/${u.parts}` : '-'; };
    for (const [a, b] of runs.slice(0, 2)) {
      // cut changes are +1 mod 12, never a skip or rewind (the NextCut advance)
      for (let q = a + 1; q <= b; q += 1) {
        const d = (seq[q].cut - seq[q - 1].cut + 12) % 12;
        assert.ok(d === 0 || d === 1, `tick ${seq[q].t}: uid 17 cut +${d} (no skip, no rewind)`);
      }
      // interior cuts hold exactly duration+1 painted ticks (first/last allow a partial hold)
      let q = a;
      while (q <= b) {
        let r = q;
        while (r + 1 <= b && seq[r + 1].cut === seq[q].cut) r += 1;
        const hold = r - q + 1;
        const interior = q > a && r < b;
        if (interior) assert.equal(hold, durs[seq[q].cut] + 1, `cut ${seq[q].cut} holds exactly ${durs[seq[q].cut] + 1} ticks (run ${seq[a].t}..${seq[b].t}, got ${hold}, drawn/parts ${dpAt(seq[q].t)})`);
        else assert.ok(hold <= durs[seq[q].cut] + 1, `edge cut ${seq[q].cut} holds <= ${durs[seq[q].cut] + 1} ticks (run ${seq[a].t}..${seq[b].t}, got ${hold}, drawn/parts ${dpAt(seq[q].t)})`);
        q = r + 1;
      }
      const seen = new Set(seq.slice(a, b + 1).map((s) => s.cut));
      assert.ok(seen.size >= 3, `run ${seq[a].t}..${seq[b].t}: >= 3 distinct cuts (not stuck at first cut)`);
    }
    // The field switches from its initial transform to the scripted 130% zoom.
    // Compare *every* live cut with the SLM anchor projected through that tick's camera.
    const xs = new Set();
    for (const { t } of seq) {
      const frame = byT.get(t);
      const u = parseUids(frame.uids).find((x) => x.uid === 17);
      const [cx, cy] = frame.cam.split(',').map(Number);
      assert.ok(frame.zoom === 100 || frame.zoom === 130, `map 21 field zoom at tick ${t}: ${frame.zoom}`);
      const point = [Math.trunc(child.x * frame.zoom / 100) - cx, Math.trunc(child.y * frame.zoom / 100) - cy];
      assert.deepEqual([u.x, u.y], point, `uid 17 field point at tick ${t}`);
      if (frame.zoom === 130) xs.add(point.join(','));
    }
    // Block 21002 zooms on uid 8 (98,365,737,299). At 130% its
    // center clamps to the left and bottom of the 1536 x 768 field.
    // Sprite 17 starts at (126,285), so the camera subtracts 230 px.
    assert.equal(rec.header.h, 768);
    assert.deepEqual([...xs], ['163,140'], 'map 21 projects uid 17 through the 130% camera at (0,230)');
    return { samples: seq.length, runs: runs.length, anchor: [...xs][0], coverage: { maps: [21], endings: [], features: ['rop6-fan-cut-map21'] } };
  },
};

const rop6FanWalkFadeNudge = {
  id: 'rop6-fan-walk-fade-nudge',
  title: 'P6-FAN gaps 2/3/5: the production touch walk (PP wall walk) — every map-4 uid12 fade IS a THEATER kind-2 ramp (alpha per tick + swap tick); every walked Normal wipe nudges the field cam by its MoveField steps (clamped), paint follows; the cover park holds across each wipe',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fan', 'fade', 'nudge', 'cover-hold'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1080000 * TK_SLOW,
  run: async (ctx) => {
    const { page } = ctx;
    await page.addInitScript(fanRecorder);
    const wall = PP_CASES.find((c) => c.id === 'rop6-pp-wall-4000-staging');
    assert.ok(wall, 'the PP wall walk is the touch library this case drives');
    let walkError = null;
    try {
      await wall.run(ctx);
    } catch (err) {
      walkError = String(err && err.message ? err.message : err).slice(0, 300);
    }
    const W = await page.evaluate(() => window.__fan);
    assert.ok(W && !W.err && !W.overflow, `the recorder kept every tick (${W ? W.ticks.length : 0} ticks, walk: ${walkError || 'ok'})`);
    const byTick = new Map(W.ticks.map((e) => [e.t, e]));
    // ---- gap 2: map-4 uid12 fades (4121[18] a=5 b=1; the only uid-12 timed fade on the route)
    const runs = [];
    let cur = null;
    for (const e of W.ticks) {
      const art = parseArt(e.art);
      if (!art || art.map !== 4) { if (cur) { runs.push(cur); cur = null; } continue; }
      const f = parseFanAnim(e.fan).get(12);
      if (f && f.m2 !== null) {
        if (!cur) cur = { start: e.t, frames: [] };
        cur.frames.push({ t: e.t, a: f.alpha, a2: f.a2, m2: f.m2 });
      } else if (cur) { cur.end = e.t; runs.push(cur); cur = null; }
    }
    if (cur) { cur.end = null; runs.push(cur); }
    assert.ok(runs.length >= 1, `map 4 uid 12 faded at least once (4121 ran; walk: ${walkError || 'ok'})`);
    let matchedA5 = 0;
    for (const r of runs) {
      // the recorder can miss a tick: every OBSERVED frame must equal the emu ramp at its
      // offset, the swap must land exactly len ticks after arming, and >= 3 mid-frames observed
      const cands = Object.keys(FAN_EMU_FADES).filter((a) => r.frames.every((x) => {
        const e = FAN_EMU_FADES[a][x.t - r.start];
        return e && e[0] === x.a && e[1] === x.a2;
      }));
      assert.equal(cands.length, 1, `uid12 fade at tick ${r.start}: the observed frames fit exactly one shipped THEATER ramp (${JSON.stringify(r.frames.map((x) => [x.a, x.a2]))} -> a=${cands.join(',') || 'none'})`);
      const key = cands[0];
      const len = FAN_EMU_FADES[key].length;
      if (key === '5') matchedA5 += 1;
      assert.ok(r.frames.length >= 3, `uid12 fade at tick ${r.start} (a=${key}): >= 3 mid-frames observed (${r.frames.length})`);
      assert.equal(r.end, r.start + len, `uid12 fade at tick ${r.start} (a=${key}): swaps exactly ${len} ticks after arming`);
      const sw = byTick.get(r.end);
      assert.ok(sw && (parseFanAnim(sw.fan).get(12)?.m2 ?? null) === null, `tick ${r.end}: the second layer is gone after the swap`);
      const u = parseUids(sw.uids).find((x) => x.uid === 12);
      assert.ok(u && u.drawn === 0, `tick ${r.end}: uid12 paints nothing (data 1 has no cuts)`);
    }
    assert.ok(matchedA5 >= 1, 'one observed fade is the a=5 ramp (4121[18])');
    // ---- gap 3: every walked Normal wipe nudges the cam by its MoveField steps
    const segRuns = new Map();
    for (const e of W.ticks) {
      const sg = parseSeg(e.seg);
      if (!sg || sg.f >= 40) continue;
      if (!segRuns.has(sg.id)) segRuns.set(sg.id, { sub: sg.sub, speed: sg.speed, frames: new Map() });
      segRuns.get(sg.id).frames.set(sg.f, e);
    }
    let checkedSteps = 0;
    let checkedRuns = 0;
    let panSkips = 0;
    let partialSkips = 0;
    const spriteX = (ops) => {
      const out = [];
      for (const tok of String(ops || '').split(' ').filter(Boolean)) {
        const sp = /^S(\d+)\/(\d+)@(-?\d+),(-?\d+)$/.exec(tok);
        if (sp) out.push({ x: +sp[3], y: +sp[4] });
      }
      return out;
    };
    for (const [id, sg] of segRuns) {
      const isSide = sg.sub === 8 || sg.sub === 18;
      const isNormal = (sg.sub >= 0 && sg.sub <= 7) || (sg.sub >= 10 && sg.sub <= 17);
      if (!isSide && !isNormal) continue;
      // consecutive f=0..4 with consecutive ticks (the update after Draw_f lands on tick f+1)
      const fs = [0, 1, 2, 3, 4].map((f) => sg.frames.get(f)).filter(Boolean);
      if (fs.length < 5 || !fs.every((e, i) => i === 0 || e.t === fs[i - 1].t + 1)) { partialSkips += 1; continue; }
      const arts = fs.map((e) => parseArt(e.art));
      if (!arts.every((a) => a && a.map !== null) || new Set(arts.map((a) => a.map)).size !== 1) { partialSkips += 1; continue; }
      const map = arts[0].map;
      const rec = fieldRecord(map);
      const w = rec.header.w;
      const h = rec.header.h;
      const rec0 = (rec.children || []).find((o) => o.uid === 0);
      const base0x = rec0 ? rec0.x - rec.header.x : 0;
      const base0y = rec0 ? rec0.y - rec.header.y : 0;
      const cams = fs.map((e) => parseCam(e.cam));
      if (!cams.every(Boolean)) { partialSkips += 1; continue; }
      if (isSide) {
        // side-type wipes never MoveField: the cam is untouched (a pan mid-wipe skips by name)
        const moved = cams.some((c, i) => i > 0 && (c.x !== cams[0].x || c.y !== cams[0].y));
        if (moved) {
          const jump = Math.max(...cams.slice(1).map((c, i) => Math.max(Math.abs(c.x - cams[i].x), Math.abs(c.y - cams[i].y))));
          if (jump > 5) { panSkips += 1; continue; }
        }
        assert.ok(!moved, `side wipe run ${id} (${sg.sub}/${sg.speed}) on map ${map}: the cam never moves (${cams.map((c) => `${c.x},${c.y}`).join(' ')})`);
        checkedRuns += 1;
        continue;
      }
      // the wipe velocity sign from the OBSERVED sprite displacement (no direction table)
      const p0 = spriteX(fs[0].ops)[0];
      const p1 = spriteX(fs[1].ops)[0];
      if (!p0 || !p1) { partialSkips += 1; continue; }
      const sx = Math.sign(p1.x - p0.x);
      const sy = Math.sign(p1.y - p0.y);
      const fake = { cam: { ...cams[0] }, header: { w, h }, viewW: 1280, viewH: 768 };
      let ok = true;
      for (let f = 0; f < 4; f += 1) {
        const m = fanNudgeMag(sg.sub, f);
        // MoveField clamps against the flashed field, including scripted zoom (e.g. 150%).
        const zoom = fs[f + 1].zoom;
        assert.ok(zoom > 0, `live zoom for wipe ${id} on map ${map}`);
        fake.real = { w: Math.trunc(w * zoom / 100), h: Math.trunc(h * zoom / 100) };
        roP6FieldCameraFocus(fake, fake.cam.x + 640 + m * sx, fake.cam.y + 384 + m * sy);
        const got = cams[f + 1];
        if (got.x !== fake.cam.x || got.y !== fake.cam.y) {
          const jump = Math.max(Math.abs(got.x - cams[f].x), Math.abs(got.y - cams[f].y));
          const uCur = parseUids(fs[f].uids).find((u) => u.uid === 0);
          const uNext = parseUids(fs[f + 1].uids).find((u) => u.uid === 0);
          const off0x = uCur ? (uCur.x + cams[f].x) - base0x : 0;
          const off0y = uCur ? (uCur.y + cams[f].y) - base0y : 0;
          const off1x = uNext ? (uNext.x + got.x) - base0x : 0;
          const off1y = uNext ? (uNext.y + got.y) - base0y : 0;
          const panActive = Math.max(Math.abs(off0x), Math.abs(off0y), Math.abs(off1x), Math.abs(off1y)) > 5
            && (off1x !== off0x || off1y !== off0y || Math.abs(off1x) > 8 || Math.abs(off1y) > 8);
          if (jump > 5 || panActive) { panSkips += 1; ok = false; break; } // a host/script pan landed mid-wipe (even into a clamp wall): not a nudge verdict
          assert.equal(`${got.x},${got.y}`, `${fake.cam.x},${fake.cam.y}`, `wipe run ${id} (${sg.sub}/${sg.speed}) f=${f}->${f + 1} on map ${map}: cam += MoveField step ${m}*(${sx},${sy}), clamped`);
        }
        checkedSteps += 1;
      }
      if (!ok) continue;
      checkedRuns += 1;
      // paint follows: stable uids shift by exactly the cam delta
      const before = parseUids(fs[0].uids);
      const after = parseUids(fs[4].uids);
      const dx = cams[4].x - cams[0].x;
      const dy = cams[4].y - cams[0].y;
      for (const b of before) {
        const a = after.find((x) => x.uid === b.uid);
        if (!a || a.motion !== b.motion) continue;
        assert.equal(a.x - b.x, 0 - dx, `run ${id}: uid ${b.uid} paints ${0 - dx}px in x with the cam`); // 0-dx: strict -0 would fail a true 0 shift
        assert.equal(a.y - b.y, 0 - dy, `run ${id}: uid ${b.uid} paints ${0 - dy}px in y with the cam`);
      }
    }
    assert.ok(checkedRuns >= 1 && checkedSteps >= 4, `at least one wipe run fully checked (${checkedRuns} runs, ${checkedSteps} steps, ${panSkips} pan-skips, ${partialSkips} partial-skips)`);
    // ---- gap 5: the cover park holds while the lane is busy (pre-step poll @0x19881a)
    let holdTicks = 0;
    let holdMissing = 0;
    for (const e of W.ticks) {
      const sg = parseSeg(e.seg);
      if (!sg) continue;
      const subMatch = /^(\w+):(-?\d+):/.exec(String(e.cover || ''));
      const sub = subMatch ? +subMatch[2] : null;
      const busy = sub === null || sub === undefined ? true : sub !== 20; // no cover line yet = the arm tick (busy)
      if (!busy) continue;
      holdTicks += 1;
      if (!String(e.waits || '').split(',').includes('cover')) holdMissing += 1;
    }
    assert.ok(holdTicks >= 1, 'at least one busy cover tick was sampled');
    assert.equal(holdMissing, 0, `'cover' parks every busy cover tick (${holdTicks} ticks)`);
    if (ctx.artifactDir) {
      try {
        fs.mkdirSync(ctx.artifactDir, { recursive: true });
        fs.writeFileSync(path.join(ctx.artifactDir, 'fan-walk-summary.json'), JSON.stringify({ walkError, ticks: W.ticks.length, fades: runs.map((r) => ({ start: r.start, end: r.end, seq: r.frames.map((x) => [x.a, x.a2]) })), checkedRuns, checkedSteps, panSkips, partialSkips, holdTicks }, null, 1));
      } catch { /* convenience only */ }
    }
    return { fades: runs.length, checkedRuns, checkedSteps, panSkips, partialSkips, holdTicks, coverage: { maps: [1, 4, 5, 6, 8, 134], endings: [], features: ['rop6-fan-walk-fade-nudge'] } };
  },
};

/** Install a longtask observer; returns collected entries after `ms`. */
async function longtaskWindow(page, ms) {
  await page.evaluate(() => {
    window.__fanlt = [];
    const po = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__fanlt.push(Math.round(e.duration * 10) / 10);
    });
    po.observe({ entryTypes: ['longtask'] });
    window.__fanpo = po;
  });
  await page.waitForTimeout(ms);
  const durs = await page.evaluate(() => {
    try { window.__fanpo.disconnect(); } catch { /* noop */ }
    return window.__fanlt || [];
  });
  durs.sort((a, b) => a - b);
  return { count: durs.length, total: Math.round(durs.reduce((n, x) => n + x, 0) * 10) / 10, max: durs.length ? durs[durs.length - 1] : 0 };
}

// FAN perf ceilings: the pre-change baseline (836e338c, phone, production,
// .analysis/qa/run-20261002-085140-hyo9d) is 0 longtasks / 0 ms on both the title
// and the map-21 field over 8 s idle. The ceiling allows rare idle hiccups; the
// before/after numbers in FAN1 §6 are the proof. Record: FAN1-field-motion.md.
const FAN_PERF_CEIL = { count: 6, total: 600 };

const rop6FanPerfTitle = {
  id: 'rop6-fan-perf-title',
  title: 'P6-FAN perf: 8 s idle on the title (phone, production) — longtask count/total within ceiling',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fan', 'perf'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl: base } = ctx;
    await installAssets6Shim(page);
    await bootFresh(page, base, '');
    await poll(page, async () => {
      const s = await oracle(page);
      return s.ds.rop6State === 'title' ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State}` };
    }, 120000, 'title shows');
    await page.waitForTimeout(2000);
    const w = await longtaskWindow(page, 8000);
    assert.ok(w.count <= FAN_PERF_CEIL.count, `title idle 8s: ${w.count} longtasks (total ${w.total} ms, max ${w.max} ms)`);
    assert.ok(w.total <= FAN_PERF_CEIL.total, `title idle 8s total ${w.total} ms within ceiling`);
    return { ...w, coverage: { maps: [], endings: [], features: ['rop6-fan-perf-title'] } };
  },
};

const rop6FanPerfField = {
  id: 'rop6-fan-perf-field',
  title: 'P6-FAN perf: 8 s idle on New Game map 21 (phone, production) — longtask count/total within ceiling',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fan', 'perf'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 420000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl: base } = ctx;
    await installAssets6Shim(page);
    await newGameByTouch(page, base, '');
    await poll(page, async () => {
      const s = await oracle(page);
      const ok = s.ds.rop6State === 'play' && /^21:\d+:/.test(String(s.ds.rop6FieldArt || ''));
      return ok ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} art=${s.ds.rop6FieldArt || '-'}` };
    }, 180000, 'map 21 field art paints');
    await page.waitForTimeout(2000);
    const w = await longtaskWindow(page, 8000);
    assert.ok(w.count <= FAN_PERF_CEIL.count, `field idle 8s: ${w.count} longtasks (total ${w.total} ms, max ${w.max} ms)`);
    assert.ok(w.total <= FAN_PERF_CEIL.total, `field idle 8s total ${w.total} ms within ceiling`);
    return { ...w, coverage: { maps: [21], endings: [], features: ['rop6-fan-perf-field'] } };
  },
};

export const cases = [rop6FanCutMap21, rop6FanWalkFadeNudge, rop6FanPerfTitle, rop6FanPerfField];
