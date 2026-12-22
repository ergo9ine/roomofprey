/** RoP6 (회색도시 2) P6-FA production cases: WHAT THE PLAYER SEES ON THE FIELD.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-fa-cases.mjs node scripts/qa-headless.mjs --filter rop6-fa- --workers 1
 *
 *  Production mode (?game=6, NO ?inspect=1) on the phone profile; every player leg
 *  is a REAL touchscreen gesture on the canvas. The maps-1/4/8 entries are the
 *  StartGame goal lane named by URL (?episode=0&goal=G: SET_16 rows 0/1/5 fire
 *  1010/1011/1015 -> ChangeMap 1/4/8 — the episode screen's mission Start for that
 *  goal, which a fresh save does not list); everything after the URL is touch.
 *  The New Game case uses no URL entry at all.
 *
 *  Evidence is NUMBERS only (images are never opened): the page's published field
 *  paint record (per sprite uid: set, motion, screen point, part draws) is checked
 *  against an INDEPENDENT node-side decode of the same staged bytes (field record,
 *  sprite set, live-cut frame [p6-FAN]; was: cut-0), and canvas pixels (getImageData) are compared with
 *  the decoded source images on opaque uniform blocks (so a count alone never
 *  passes: the right image must land at the right place).
 *  Record: .analysis/rop6/audit/FA1-field-art.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { parseRoP6Field, parseRoP6SlmIndex } from '../../src/packs/rop6/render/field.js'; // [p6-FAN] the f1-probe reads the frame's live paint record now (was: node-side record ops)
import { createRop6AssetLoader } from '../../src/packs/rop6/resources/assets.js';
import { parseRoP6ScriptFile, parseRoP6Script } from '../../src/packs/rop6/core/script.js';
import { decompressLzmaAlone } from '../../src/platform/primitives/lzma.js';
import { cases as PP_CASES } from './rop6-pp-cases.mjs';
import { dismissEntryGuide } from './lib/rop6-entry-guide.mjs';
import { ROP6_SAVELOAD_MEMBERS } from '../../src/packs/rop6/ui/save-load.js';
import { mountRoP6TalkextrasForm, roP6TalkextrasCell } from '../../src/packs/rop6/ui/talk-extras.js'; // [p6-KFA8] form-6 banner rect (node-safe: forms only)

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');
const readA6 = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
// [p6-TK] the guest ticks at a fixed 30 fps: a settle that covers N guest frames needs 2x the
// old (60 Hz) milliseconds, and the walk budgets scale the same way (rop6-pp-cases.mjs TK_SLOW).
const TK_SLOW = 2;
const COVER_TRACES = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop6-cover', 'theater-cover-traces.json'), 'utf8'));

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

/** A design-space tap through the real gesture path; asserts the canvas is hit. */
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

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

/** Production boot -> title -> ScreenRate -> hub -> episode -> New Game, all by touch. */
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
  // The StartGame goal lane needs the map-1 record resident at the entry moment
  // (play.fieldState().loaded; app.js prefetches slm.png/1_1.bin at boot): a page-
  // readiness wait on the oracle, not an input.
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

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);

const parseArt = (s) => {
  const m = /^(-?\d+|-):(\d+):(\d+)\/(\d+)\/(\d+):(\d+)\/(\d+)$/.exec(String(s || ''));
  return m ? { map: m[1] === '-' ? null : +m[1], ops: +m[2], drawn: +m[3], parts: +m[4], skips: +m[5], loaded: +m[6], want: +m[7] } : null;
};
const parseUids = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(\d+):(\d+):(-?\d+):(-?\d+),(-?\d+):(\d+)\/(\d+)(?::(\d+))?$/.exec(h); // [p6-FAN] the live cut rides appended (optional: pre-FAN trees omit it)
  return m ? { uid: +m[1], set: +m[2], motion: +m[3], x: +m[4], y: +m[5], drawn: +m[6], parts: +m[7], cut: m[8] === undefined ? 0 : +m[8] } : null;
}).filter(Boolean);

/** Wait until the shown field's art is fully streamed and painted. */
async function waitFieldArt(page, map, wantOps, timeoutMs = 60000) {
  return poll(page, async () => {
    const o = await oracle(page);
    const a = parseArt(o.ds.rop6FieldArt);
    const ok = a && a.map === map && a.ops === wantOps && a.want > 0 && a.loaded === a.want && a.drawn > 0;
    return ok ? { ok: true, value: { o, art: a } } : { ok: false, detail: `art=${o.ds.rop6FieldArt || '-'} swap=${o.ds.rop6Swap || '-'} block=${o.ds.rop6Block || '-'}` };
  }, timeoutMs, `map ${map} field art streams and paints`);
}

/** Tap through text / choice / popup waits until the scene is quiet (no waits, no popup). */
async function drainToQuiet(page, maxTaps = 120) {
  let f = await oracle(page);
  for (let i = 0; i < maxTaps; i += 1) {
    if (String(f.ds.rop6EntryGuide || '').indexOf('ingame:1:') === 0) {
      await dismissEntryGuide(page, 'ingame', { pointer: 'touch' });
      f = await oracle(page);
    }
    const w = (f.ds.rop6Waits || '').split(',').filter(Boolean);
    const pop = f.ds.rop6Popup || '';
    if (w.length === 0 && (!pop || pop === 'pending')) return f;
    if (pop && pop !== 'pending') {
      const ph = parseHits(f.ds.rop6PopupHits || '');
      if (ph[0]) await tapDesign(page, ph[0].x + (ph[0].w >> 1), ph[0].y + (ph[0].h >> 1), 350);
      else await tapDesign(page, 640, 384, 300);
    } else if (w.includes('choice')) {
      const rows = parseHits(f.ds.rop6ChoiceHits || '').filter((c) => c.name.indexOf('row') === 0);
      const pick = rows[0];
      assert.ok(pick, 'choice rows published');
      await tapDesign(page, pick.x + (pick.w >> 1), pick.y + (pick.h >> 1), 400);
    } else {
      await tapDesign(page, 640, 384, 220);
    }
    f = await oracle(page);
  }
  return f;
}

/** The whole canvas as RGBA (numbers only). */
async function canvasPixels(page) {
  const r = await page.evaluate(() => {
    const c = document.getElementById('game');
    const img = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const u8 = new Uint8Array(img.data.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { w: c.width, h: c.height, b64: btoa(bin) };
  });
  return { w: r.w, h: r.h, data: new Uint8Array(Buffer.from(r.b64, 'base64')) };
}

/** [p6-FAN] canvas + the dataset that painted it, grabbed in ONE evaluate (the cut
 *  clock can advance between two grabs — the pixel proof must read the live cuts
 *  of the frame it compares, never a neighboring tick's). */
async function canvasPixelsWithDs(page) {
  const r = await page.evaluate(() => {
    const c = document.getElementById('game');
    const img = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const u8 = new Uint8Array(img.data.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { w: c.width, h: c.height, b64: btoa(bin), ds: { ...c.dataset } };
  });
  return { canvas: { w: r.w, h: r.h, data: new Uint8Array(Buffer.from(r.b64, 'base64')) }, ds: r.ds };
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
/** The live cut's frame the painter must draw for (set, motion, cut): parts + cut offset + mirror bit. ([p6-FAN] was: cut 0 — the cut clock paints them all; an out-of-range cut falls back to cut 0, like the guard.) */
function expectedFrame(setNo, motion, cutIdx = 0) {
  const s = spriteSet(setNo);
  const d = motion >= 0 && motion < s.spriteDatas.length ? s.spriteDatas[motion] : null;
  const cut = d && d.cuts.length ? (Number.isInteger(cutIdx) && cutIdx >= 0 && cutIdx < d.cuts.length ? d.cuts[cutIdx] : d.cuts[0]) : null;
  const fr = cut ? s.frames[cut.frame] : null;
  return { imageSetNo: s.header.imageSetNo, cut, parts: fr ? fr.parts : [], mirror: d ? (d.data1 & 1) !== 0 : false };
}
const LOADER = createRop6AssetLoader({ fetchBytes: async (rel) => readA6(rel) });
const IMGS = new Map();
async function image(set, img) {
  const k = `${set}:${img}`;
  if (!IMGS.has(k)) IMGS.set(k, await LOADER.loadImage(set, img));
  return IMGS.get(k);
}
/** Design-space placement of every part of (set, motion, cut) drawn at (x, y). ([p6-FAN] cut 0 default: cover sprites carry no cut — no cut clock there.) */
async function placedParts(setNo, motion, x, y, cutIdx = 0, zoom = 100) {
  const scale = zoom / 100;
  assert.ok(Number.isFinite(scale) && scale >= 1, `field zoom ${zoom}`);
  const fr = expectedFrame(setNo, motion, cutIdx);
  const out = [];
  for (const p of fr.parts) {
    const im = await image(fr.imageSetNo, p.image);
    const w = im.w ?? im.width;
    const h = im.h ?? im.height;
    let px = x + fr.cut.dx + p.dx;
    const py = y + fr.cut.dy + p.dy;
    let flip = p.flip | 0;
    if (fr.mirror) { px = 2 * x - px - w; flip ^= 1; }
    // The op point already includes field zoom and the camera. Only the
    // local part offsets and image dimensions need this second transform.
    out.push({ im, w, h, scale, x: x + (px - x) * scale, y: y + (py - y) * scale, flipX: (flip & 1) !== 0, flipY: (flip & 2) !== 0, fx: (fr.cut.link | 0) !== 0 || (p.link | 0) !== 0 });
  }
  return out;
}

/** Compare canvas pixels with the decoded source on opaque, uniform 8x8 blocks of
 *  each placed part. `accept(dx, dy, cx, cy)` filters eligible points. */
function comparePlaced(canvas, placed, accept) {
  const S = canvas.w / 1280;
  let eligible = 0;
  let match = 0;
  const misses = [];
  for (const p of placed) {
    const rgba = p.im.rgba;
    for (let by = 0; by + 8 <= p.h; by += 12) {
      for (let bx = 0; bx + 8 <= p.w; bx += 12) {
        let lo = [255, 255, 255];
        let hi = [0, 0, 0];
        let opaque = true;
        for (let j = 0; j < 8 && opaque; j += 1) {
          for (let i = 0; i < 8; i += 1) {
            const q = ((by + j) * p.w + (bx + i)) * 4;
            if (rgba[q + 3] !== 255) { opaque = false; break; }
            for (let c = 0; c < 3; c += 1) { lo[c] = Math.min(lo[c], rgba[q + c]); hi[c] = Math.max(hi[c], rgba[q + c]); }
          }
        }
        if (!opaque || hi[0] - lo[0] > 10 || hi[1] - lo[1] > 10 || hi[2] - lo[2] > 10) continue;
        const sx = bx + 4;
        const sy = by + 4;
        const dx = p.x + (p.flipX ? p.w - sx : sx) * p.scale;
        const dy = p.y + (p.flipY ? p.h - sy : sy) * p.scale;
        const cx = Math.floor(dx * S);
        const cy = Math.floor(dy * S);
        if (cx < 1 || cy < 1 || cx >= canvas.w - 1 || cy >= canvas.h - 1) continue;
        if (!accept(dx, dy, cx, cy)) continue;
        eligible += 1;
        const q = (by + 4) * p.w + (bx + 4);
        const k = (cy * canvas.w + cx) * 4;
        const diff = Math.abs(canvas.data[k] - rgba[q * 4]) + Math.abs(canvas.data[k + 1] - rgba[q * 4 + 1]) + Math.abs(canvas.data[k + 2] - rgba[q * 4 + 2]);
        if (diff <= 45) match += 1;
        else if (misses.length < 4) misses.push({ dx, dy, cx, cy, diff });
      }
    }
  }
  return { eligible, match, misses };
}

/** Software composite of the field ops (paint order = table order; straight-alpha
 *  source-over from the black clear, exactly what drawImage does with the decoded
 *  RGBA) sampled on a 16-px design grid. A grid point is eligible when accept()
 *  passes and every part covering it is locally uniform (the 8x8 source block
 *  around the sampled pixel spreads <= 10 per RGBA channel, so canvas smoothing
 *  cannot move the value) and carries no cut / part link (no FX). Translucent
 *  overlays are composited, not excluded. Returns eligible / matching points. */
function compositeCheck(canvas, opsPlaced, accept, step = 16, transmission = 1) {
  const S = canvas.w / 1280;
  let eligible = 0;
  let match = 0;
  let covered = 0;
  let probeEligible = 0;
  let probeMatch = 0;
  let fillEligible = 0;
  let fillMatch = 0;
  let fieldEligible = 0; // points whose topmost painted layer is a FIELD op (not the wipe sprite or a fill)
  let fieldMatch = 0;
  const misses = [];
  for (let dy = step >> 1; dy < 768; dy += step) {
    for (let dx = step >> 1; dx < 1280; dx += step) {
      const cx = Math.floor(dx * S);
      const cy = Math.floor(dy * S);
      if (cx < 1 || cy < 1 || cx >= canvas.w - 1 || cy >= canvas.h - 1) continue;
      if (!accept(dx, dy, cx, cy)) continue;
      const col = [0, 0, 0];
      let ok = true;
      let hits = 0;
      let probeHit = false;
      let topFill = false;
      let top = null;
      for (const op of opsPlaced) {
        if (op.fill) {
          const r = op.fill === 'all' ? [0, 0, 1280, 768] : op.fill;
          const inX = dx >= r[0] && dx < r[0] + r[2];
          const inY = dy >= r[1] && dy < r[1] + r[3];
          if (op.fill !== 'all' && (Math.abs(dx - r[0]) < 4 || Math.abs(dx - (r[0] + r[2])) < 4 || Math.abs(dy - r[1]) < 4 || Math.abs(dy - (r[1] + r[3])) < 4) && (inX || inY)) { ok = false; break; }
          if (inX && inY) { col[0] = 0; col[1] = 0; col[2] = 0; hits += 1; topFill = true; top = 'fill'; }
          continue;
        }
        for (const p of op.parts) {
          if (dx < p.x || dy < p.y || dx >= p.x + p.w * p.scale || dy >= p.y + p.h * p.scale) continue;
          if (p.fx) { ok = false; break; }
          let sx = Math.floor((dx - p.x) / p.scale);
          let sy = Math.floor((dy - p.y) / p.scale);
          if (p.flipX) sx = p.w - 1 - sx;
          if (p.flipY) sy = p.h - 1 - sy;
          if (sx < 4 || sy < 4 || sx + 4 > p.w || sy + 4 > p.h) { ok = false; break; }
          const rgba = p.im.rgba;
          for (let c = 0; c < 4 && ok; c += 1) {
            let lo = 255;
            let hi = 0;
            for (let j = -4; j < 4; j += 1) {
              for (let i = -4; i < 4; i += 1) {
                const v = rgba[((sy + j) * p.w + (sx + i)) * 4 + c];
                if (v < lo) lo = v;
                if (v > hi) hi = v;
              }
            }
            if (hi - lo > 10) ok = false;
          }
          if (!ok) break;
          const q = (sy * p.w + sx) * 4;
          const a = rgba[q + 3] / 255;
          for (let c = 0; c < 3; c += 1) col[c] = a * rgba[q + c] + (1 - a) * col[c];
          hits += 1;
          if (rgba[q + 3] > 0) { topFill = false; top = op.probe ? 'probe' : (op.field ? 'field' : 'other'); }
          if (op.probe && rgba[q + 3] > 0) probeHit = true;
        }
        if (!ok) break;
      }
      if (!ok) continue;
      eligible += 1;
      if (hits > 0) covered += 1;
      const k = (cy * canvas.w + cx) * 4;
      // A painted narration window has a 68% black backdrop. Scale the
      // pixel tolerance with the signal, allowing one rounding unit per channel.
      const diff = Math.abs(canvas.data[k] - col[0] * transmission)
        + Math.abs(canvas.data[k + 1] - col[1] * transmission)
        + Math.abs(canvas.data[k + 2] - col[2] * transmission);
      if (diff <= Math.ceil(45 * transmission) + (transmission < 1 ? 3 : 0)) { match += 1; if (probeHit) probeMatch += 1; if (topFill) fillMatch += 1; if (top === 'field') fieldMatch += 1; }
      else if (misses.length < 4) misses.push({ dx, dy, cx, cy, diff: Math.round(diff), hits, top });
      if (probeHit) probeEligible += 1;
      if (topFill) fillEligible += 1;
      if (top === 'field') fieldEligible += 1;
    }
  }
  return { eligible, match, covered, misses, probeEligible, probeMatch, fillEligible, fillMatch, fieldEligible, fieldMatch };
}

/** Lit pixels (r+g+b > 30) in canvas rows [0, rows). */
function litIn(canvas, rows) {
  let lit = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < canvas.w; x += 1) {
      const k = (y * canvas.w + x) * 4;
      if (canvas.data[k] + canvas.data[k + 1] + canvas.data[k + 2] > 30) lit += 1;
    }
  }
  return { lit, n: rows * canvas.w, frac: lit / (rows * canvas.w) };
}

const portraitBoxOf = (ds) => {
  const m = /^(-?\d+),(-?\d+),(-?\d+),(-?\d+)$/.exec(ds.rop6PortraitBox || '');
  return m ? [+m[1], +m[2], +m[3], +m[4]] : null;
};
/** [p6-KFA8] the map-mission banner's back panel (_sgMissionBack, form 6) from
 *  the staged bytes through the same mount the app paints (design px; staged
 *  (-1,195,1284,211)). The banner (op220/221/223 goal legs) paints over the
 *  field while up — including quiet cls-0 entry frames, where no wait and no
 *  text marks it — so the field composite excludes its panel exactly when the
 *  frame's `banner` dataset (`rop6Banner` state:alpha) says it painted. */
let KFA8_BANNER_BACK = null;
function bannerBackRect() {
  if (!KFA8_BANNER_BACK) {
    const mount = mountRoP6TalkextrasForm(readA6('blobs/gameui.png/1_5.bin'), readA6('blobs/gameui.png/0.bin'), 6);
    assert.ok(!mount.refusal, 'form 6 mounts for the banner back-panel rect');
    KFA8_BANNER_BACK = roP6TalkextrasCell(mount, '_sgMissionBack').rect;
  }
  return KFA8_BANNER_BACK;
}
/** The portrait box only when a portrait is painted THIS frame (rop6PortraitBox is
 *  never cleared, so it goes stale once the speaker line ends): a print is up
 *  (rop6Text, written every frame) and it has a portrait plan (rop6Portrait). */
const livePortraitBox = (ds) => (ds.rop6Text && !(ds.rop6Portrait || '').startsWith('refused') ? portraitBoxOf(ds) : null);

/**
 * The shared field-art proof on the SHOWN map: (1) every visible sprite child of
 * the record is painted with its own set (paint record vs node decode), each op's
 * part draws equal the LIVE cut's frame of its (set, motion) in the bytes ([p6-FAN];
 * was: cut-0); (2) canvas ink above the text band; (3) the biggest op's pixels match
 * its decoded image on uniform opaque blocks not covered by a later op / the
 * portrait / the text band.
 */
async function proveFieldArt(page, map, { quietRetry = true } = {}) {
  const rec = fieldRecord(map);
  const visible = rec.children.filter((c) => c.type === 3 && c.visible);
  const { o, art } = await waitFieldArt(page, map, visible.length);
  const uids = parseUids(o.ds.rop6FieldUids);
  assert.equal(uids.length, art.ops, 'one published entry per painted op');
  const recUids = new Set(visible.map((c) => c.uid));
  for (const u of uids) assert.ok(recUids.has(u.uid), `uid ${u.uid} is a visible sprite child of map ${map}`);
  let drawnOps = 0;
  const perUid = [];
  for (const u of uids) {
    const child = visible.find((c) => c.uid === u.uid);
    assert.equal(u.set, child.setNo, `uid ${u.uid}: the record's set (rec+0x4c)`);
    const exp = expectedFrame(u.set, u.motion, u.cut); // [p6-FAN] the live cut's frame
    assert.equal(u.parts, exp.parts.length, `uid ${u.uid} set ${u.set} motion ${u.motion} cut ${u.cut}: planned parts = the bytes' live-cut frame (${exp.parts.length})`);
    assert.equal(u.drawn, exp.parts.length, `uid ${u.uid}: every part drawn once its images landed`);
    if (u.drawn > 0) drawnOps += 1;
    perUid.push(`${u.uid}:${u.set}:m${u.motion}${u.motion !== child.motion ? `(rec ${child.motion})` : ''}c${u.cut}:${u.drawn}/${exp.parts.length}`);
  }
  assert.ok(drawnOps > 0, 'at least one sprite op drew pixels');
  const shot = await canvasPixelsWithDs(page); // [p6-FAN] the pixel half reads the cuts of ITS frame
  const canvas = shot.canvas;
  const textTop = Math.floor(canvas.h * 0.5); // the dialogue band sits in the lower half (canvas px)
  const ink = litIn(canvas, textTop);
  // pixel identity: the canvas = the software composite of every op's decoded images
  const placedAll = [];
  for (const u of parseUids(shot.ds.rop6FieldUids)) placedAll.push({ u, parts: await placedParts(u.set, u.motion, u.x, u.y, u.cut, +shot.ds.rop6FieldZoom) });
  const pbox = livePortraitBox(shot.ds);
  const bbox = shot.ds.rop6Banner ? bannerBackRect() : null; // [p6-KFA8] the mission banner's panel, only while up
  const cmp = compositeCheck(canvas, placedAll, (dx, dy, cx, cy) => {
    if (cy >= textTop - 2) return false; // the talk layer (text, cells) paints over the field
    if ((dx < 135 || dx >= 1030) && dy < 210) return false; // [P6-C18] Form-1 anchored HUD corners: upper-left MenuBut (0..119) and upper-right ItemBut/ItemBack/Tog/Pass (1033..1280)
    if (bbox && dx >= bbox.x && dx < bbox.x + bbox.w && dy >= bbox.y && dy < bbox.y + bbox.h) return false;
    return !(pbox && cx >= pbox[0] && cx <= pbox[2] && cy >= pbox[1] && cy <= pbox[3]);
  }, 16, shot.ds.rop6PaintOverlay?.split(',').includes('mono') ? 0.32 : 1);
  if (cmp.covered < 20 && quietRetry) {
    // a speaker portrait can cover the upper band: take the same proof at the quiet frontier
    const q = await drainToQuiet(page);
    if (parseArt(q.ds.rop6FieldArt) && parseArt(q.ds.rop6FieldArt).map === map) return proveFieldArt(page, map, { quietRetry: false });
  }
  return { o, art, uids, perUid, ink, cmp, canvas: `${canvas.w}x${canvas.h}` };
}

function assertPixelProof(r, label) {
  assert.ok(r.ink.frac > 0.2, `${label}: field ink above the text band (lit ${r.ink.lit}/${r.ink.n} = ${(100 * r.ink.frac).toFixed(1)}%)`);
  assert.ok(r.cmp.covered >= 20, `${label}: enough grid points covered by uniform field art are visible (${r.cmp.covered} of ${r.cmp.eligible})`);
  assert.ok(r.cmp.match / r.cmp.eligible >= 0.8, `${label}: canvas = the composite of the decoded field ops on ${r.cmp.match}/${r.cmp.eligible} grid points (misses ${JSON.stringify(r.cmp.misses)})`);
}

// ---- the script corpus (THEATER numbering) for the op122 byte check ------------
let CORPUS = null;
function corpusBlock(id) {
  if (!CORPUS) {
    const file = parseRoP6ScriptFile(readA6('blobs/script000.png/container.bin'), { decompress: (p, n) => decompressLzmaAlone(p, n) });
    CORPUS = new Map();
    for (const c of file.chunks) {
      if (c.index === 0) continue;
      const { blocks } = parseRoP6Script(c.stream, { bank: c.hdrA - 8, count: c.hdrB, chunkIndex: c.index });
      for (const b of blocks) CORPUS.set(b.id, b);
    }
  }
  return CORPUS.get(id);
}
const s16a = (a, o) => { const v = a[o] | (a[o + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };

// =============================================================================

/**
 * F1 BEFORE/AFTER probe (observation only; asserts only that New Game enters play):
 * the same numbers on any tree — the paint record the base already published
 * (rop6FieldPaint), canvas ink above the text band, and the pixel identity of the
 * shown map's field ops composited from the frame's own paint record (live
 * motion/cut/position per uid; [p6-FAN] was: node-side record composite at cut 0,
 * which a live field no longer paints). Run it on fa02644d (scratch root) and on
 * this tree (the tolerant uid parse reads pre-FAN records as cut 0).
 */
const rop6FaF1Probe = {
  id: 'rop6-fa-f1-probe',
  title: 'P6-FA F1 probe (observation): production New Game by touch (phone) — field paint record, ink above the text band, and canvas-vs-decoded-background identity on the first shown map',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fa', 'probe'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await newGameByTouch(page, baseUrl, '');
    const sw = await poll(page, async () => {
      const v = await oracle(page);
      return /^\d+:\d+$/.test(v.ds.rop6Swap || '') ? { ok: true, value: v.ds.rop6Swap } : { ok: false, detail: `swap=${v.ds.rop6Swap || '-'}` };
    }, 30000, 'the New Game ShowField moment');
    const map = Number(sw.split(':')[0]);
    // bounded observation window: the art-complete record when the tree publishes one, else 12 s
    const t0 = Date.now();
    let o = await oracle(page);
    while (Date.now() - t0 < 12000) {
      const a = parseArt(o.ds.rop6FieldArt);
      if (a && a.map === map && a.want > 0 && a.loaded === a.want) break;
      await page.waitForTimeout(250);
      o = await oracle(page);
    }
    const shot = await canvasPixelsWithDs(page); // [p6-FAN] the frame's own paint record (live cuts)
    const canvas = shot.canvas;
    const textTop = Math.floor(canvas.h * 0.5);
    const ink = litIn(canvas, textTop);
    const liveUids = parseUids(shot.ds.rop6FieldUids);
    const placed = [];
    for (const op of liveUids) placed.push({ op, parts: await placedParts(op.set, op.motion, op.x, op.y, op.cut, +shot.ds.rop6FieldZoom) });
    const pbox = livePortraitBox(shot.ds);
    const cmp = compositeCheck(canvas, placed, (dx, dy, cx, cy) => {
      if (cy >= textTop - 2) return false;
      if (dx < 135 && dy < 210) return false;
      return !(pbox && cx >= pbox[0] && cx <= pbox[2] && cy >= pbox[1] && cy <= pbox[3]);
    }, 16, shot.ds.rop6PaintOverlay?.split(',').includes('mono') ? 0.32 : 1);
    return {
      coverage: { maps: [map], endings: [], features: ['rop6-fa-f1-probe'] },
      swap: sw, block: o.ds.rop6Block, waits: o.ds.rop6Waits || '', fieldPaint: o.ds.rop6FieldPaint ?? null, fieldArt: o.ds.rop6FieldArt ?? null,
      canvas: `${canvas.w}x${canvas.h}`, ink, ops: liveUids.length,
      pixels: { eligible: cmp.eligible, covered: cmp.covered, match: cmp.match, frac: cmp.eligible ? +(cmp.match / cmp.eligible).toFixed(3) : null }, errs,
    };
  },
};

const rop6FaNewGameFieldArt = {
  id: 'rop6-fa-newgame-field-art',
  title: 'P6-FA F1: production New Game by touch (phone) — the first shown field (map 21) streams its sets + images and PAINTS: per-uid part draws = the bytes, ink above the text band, canvas = decoded background on uniform blocks',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fa', 'field-art'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 240000 * TK_SLOW,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    await newGameByTouch(page, baseUrl, '');
    const sw = await poll(page, async () => {
      const v = await oracle(page);
      return /^\d+:\d+$/.test(v.ds.rop6Swap || '') ? { ok: true, value: v.ds.rop6Swap } : { ok: false, detail: `swap=${v.ds.rop6Swap || '-'}` };
    }, 30000, 'the New Game ShowField moment');
    const map = Number(sw.split(':')[0]);
    const r = await proveFieldArt(page, map);
    assertPixelProof(r, `New Game map ${map}`);
    assert.deepEqual(errs, [], 'no page errors');
    return { coverage: { maps: [map], endings: [], features: ['rop6-fa-newgame-field-art'] }, swap: sw, art: r.art, uids: r.perUid, ink: r.ink, pixels: r.cmp, canvas: r.canvas, fieldPaint: r.o.ds.rop6FieldPaint };
  },
};

/** The in-page recorder (installed before any navigation, runs in every document;
 *  the LAST document — the production walk — is the one read back). [p6-TK] It keeps
 *  ONE record per GUEST tick (`rop6Tick` = ticks executed; a display frame runs 0..2
 *  ticks, so a tick can be missed but never double-counted): each rAF reads the
 *  canvas datasets the app's last tick wrote (a consistent pair with the canvas
 *  pixels). It keeps, per map 1/4/8, up to 4 fully streamed field-art frames with no
 *  overlay, >= 40 ticks apart ([p6-FAN2 MF1]; was: the first such frame of the best class —
 *  its cut was timing luck under the live cut clock, and a linked cut vetoes the pixel
 *  composite; node proves the quietest kept frame with >= 20 covered grid points);
 *  every wipe frame indexed by its
 *  run (`rop6CoverSeg` = run id : subtype/speed : frame since the Init) so frames are
 *  matched to the THEATER trace by index, never by arrival; pixel snapshots of wipe
 *  frames whose field art is COMPLETE (every wanted image resident), per class
 *  (mirrored data-1 sprite or not, quiet or talking); the 3110 reveal of map 134; the
 *  published live tap rects on maps 4 and 6; every change of uid 13's paint entry on
 *  map 4; the app's cumulative art counters. Numbers only. */
function faRecorder() {
  const W = { maps: {}, cover: [], px: {}, reveal: [], revealPx: [], uid13: [], track: {}, hits: [], blocks: {}, blocksLast: {}, frames: 0, ticks: 0, lastTick: '', lastHits: '', stats: '', miss: '', err: null };
  // [p6-FAN2 MF1] per-map field-art snapshots: up to K qualifying frames, spread STRIDE ticks
  // apart (locals: this function is serialized into the page, so no outer references allowed).
  const MAP_SNAPS = 16;
  const MAP_STRIDE = 40;
  window.__fa = W;
  const snap = (c) => {
    const img = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const u8 = new Uint8Array(img.data.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { w: c.width, h: c.height, b64: btoa(bin) };
  };
  const loop = () => {
    try {
      const c = document.getElementById('game');
      const d = c ? c.dataset : null;
      const tick = d ? String(d.rop6Tick || '').split('/')[0] : '';
      if (d && d.rop6State === 'play') W.frames += 1;
      if (d && d.rop6State === 'play' && tick && tick !== W.lastTick) {
        W.lastTick = tick;
        W.ticks += 1;
        const t = +tick;
        const block = d.rop6Block || '';
        if (!(block in W.blocks)) W.blocks[block] = t;
        W.blocksLast[block] = t;
        W.stats = d.rop6FaStats || W.stats;
        W.miss = d.rop6FaMiss || W.miss;
        const art = /^(\d+):(\d+):(\d+)\/(\d+)\/(\d+):(\d+)\/(\d+)$/.exec(d.rop6FieldArt || '');
        const map = art ? +art[1] : null;
        const complete = !!art && +art[7] > 0 && +art[6] === +art[7];
        const livePb = d.rop6Text && !(d.rop6Portrait || '').startsWith('refused') ? (d.rop6PortraitBox || '') : '';
        // a TALK LAYER paints the lower half above the cover (device order): text, mono, a choice, a print/item
        // popup or a live portrait; the other parks (cover, delay, fieldzoom, fadestate) paint nothing there
        const talk = !!d.rop6Text || !!d.rop6Mono || !!livePb || /\b(text|choice|mono|printpopup|itempop)\b/.test(d.rop6Waits || '');
        const seg = /^(\d+):(-?\d+)\/(-?\d+):(\d+)$/.exec(d.rop6CoverSeg || '');
        if (seg && +seg[4] < 40 && W.cover.length < 8000) {
          W.cover.push({ t, seg: +seg[1], sub: +seg[2], speed: +seg[3], f: +seg[4], ops: d.rop6CoverOps || '', cover: d.rop6Cover || '', block, art: d.rop6FieldArt || '', uids: d.rop6FieldUids || '' });
        }
        const cm = /^normal:\d+:(\d+)\/(\d+):/.exec(d.rop6Cover || '');
        if (seg && cm && +cm[1] > 0 && complete) {
          // a wipe frame drawing its sprite over COMPLETE field art (V-FA mustFix 1). Classes: the
          // sprite (mirrored data-1 or not) x quiet (no talk layer) or talking; a quiet frame also by
          // its covered area ON SCREEN (a wipe's edge frames draw the sprite with an empty or
          // negative-extent fill, so they cannot judge the fill): `qf` >= 32768 px (keep 3), `qn` (2), `t` (2)
          const ops = d.rop6CoverOps || '';
          const mirrored = /\bS5[134]\/1@/.test(ops);
          let fillArea = 0;
          for (const tok of ops.split(' ')) {
            if (tok === 'F*') fillArea += 1280 * 768;
            const fm = /^F(-?\d+),(-?\d+),(-?\d+),(-?\d+)$/.exec(tok);
            if (fm && +fm[3] > 0 && +fm[4] > 0) {
              const w = Math.min(1280, +fm[1] + +fm[3]) - Math.max(0, +fm[1]);
              const h = Math.min(768, +fm[2] + +fm[4]) - Math.max(0, +fm[2]);
              if (w > 0 && h > 0) fillArea += w * h;
            }
          }
          const cls = `${mirrored ? 'm' : 'p'}${!talk ? (fillArea >= 32768 ? 'qf' : 'qn') : 't'}`;
          W.px[cls] = W.px[cls] || [];
          if (W.px[cls].length < (cls.endsWith('qf') ? 3 : 2)) W.px[cls].push({ zoom: +d.rop6FieldZoom, t, block, ops, cover: d.rop6Cover || '', seg: d.rop6CoverSeg, uids: d.rop6FieldUids || '', art: d.rop6FieldArt || '', pbox: livePb, waits: d.rop6Waits || '', talk: talk ? 1 : 0, fillArea, corner: d.rop6SaveLoadCorner || '', px: snap(c) });
        }
        if (block === '3110' && seg && +seg[2] === 13 && +seg[3] === 8) {
          // the 3110 reveal (CoverOut 3,8 = 13/8, map 134's first script): every frame's art, and a snapshot of
          // each (the judged one is the frame with the most points where the field is the top layer)
          W.reveal.push({ t, f: +seg[4], art: d.rop6FieldArt || '', uids: d.rop6FieldUids || '', ops: d.rop6CoverOps || '', waits: d.rop6Waits || '', talk: talk ? 1 : 0 });
          if (W.revealPx.length < 9 && !W.revealPx.some((x) => x.f === +seg[4])) W.revealPx.push({ zoom: +d.rop6FieldZoom, t, f: +seg[4], ops: d.rop6CoverOps || '', uids: d.rop6FieldUids || '', art: d.rop6FieldArt || '', pbox: livePb, waits: d.rop6Waits || '', talk: talk ? 1 : 0, corner: d.rop6SaveLoadCorner || '', px: snap(c) });
        }
        if ((map === 4 || map === 6) && d.rop6FieldHits && d.rop6FieldHits !== W.lastHits && W.hits.length < 600) {
          W.lastHits = d.rop6FieldHits;
          W.hits.push({ t, map, block, hits: d.rop6FieldHits });
        }
        if (map === 4) {
          const e = (d.rop6FieldUids || '').split(';').find((s) => s.indexOf('13:') === 0) || '';
          const last = W.uid13[W.uid13.length - 1];
          if (!last || last.e !== e) W.uid13.push({ t, e, block });
        }
        // MF4: the live paint entries of the pinned retarget targets — their motion changes mark 4121, 6054 and 6053,
        // which run as op3 sub-blocks of 4120 / 6050 and never show as rop6Block
        for (const [mp, uid] of [[4, 12], [6, 5], [6, 14]]) {
          if (map !== mp) continue;
          const e = (d.rop6FieldUids || '').split(';').find((s) => s.indexOf(`${uid}:`) === 0) || '';
          const tr = W.track[`${mp}:${uid}`] || (W.track[`${mp}:${uid}`] = []);
          if (!tr.length || tr[tr.length - 1].e !== e) tr.push({ t, e });
        }
        if (art) {
          const overlay = !!d.rop6PaintOverlay || !!d.rop6Banner || !!d.rop6Cover || !!d.rop6Ring || !!d.rop6Verdict || !!d.rop6MinigameLive
            || (!!d.rop6Popup && d.rop6Popup !== 'pending') || !!d.rop6Mono || !!d.rop6ItemPop || !!d.rop6Tutorial || !!d.rop6ChallengePop
            || (d.rop6Inven || '').indexOf('shown') === 0 || (d.rop6MenuScreen || '').indexOf('open') === 0
            || (d.rop6Backlog || '').indexOf('open') === 0 || (d.rop6Backlog || '').indexOf('scroll') === 0;
          if ((map === 1 || map === 4 || map === 8) && complete && +art[3] > 0 && !overlay) {
            const portrait = !!d.rop6Text && !(d.rop6Portrait || '').startsWith('refused');
            // A just-mounted field can publish zero waits for a tick before
            // the fade starts. Only completed scenes are quiet snapshots.
            const cls = /^done:/.test(d.rop6Play || '') && !d.rop6Waits && !d.rop6Text ? 0 : (portrait ? 2 : 1);
            // [p6-FAN2 MF1] up to MAP_SNAPS qualifying frames, MAP_STRIDE ticks apart, any class (cls
            // recorded per frame): under the live cut clock a single kept frame's cut is timing luck,
            // and a linked (FX) cut vetoes every grid point it covers (compositeCheck) — node proves
            // the quietest kept frame with >= 20 covered points. No class filter here: quiet moments
            // are rare on map 1 (the strength-probe run kept a single cls-0 frame), while qualifying
            // dialogue frames are abundant — the stride spreads their cuts across the clock cycle.
            const list = W.maps[map] || (W.maps[map] = []);
            const firstQuiet = cls === 0 && !list.some((s) => s.cls === 0);
            if (firstQuiet && list.length === MAP_SNAPS) list.pop();
            if (list.length < MAP_SNAPS && (firstQuiet || list.length === 0 || t - list[list.length - 1].t >= MAP_STRIDE)) {
              list.push({ zoom: +d.rop6FieldZoom, cls, t, art: d.rop6FieldArt, uids: d.rop6FieldUids || '', pbox: portrait ? (d.rop6PortraitBox || '') : '', waits: d.rop6Waits || '', block, cam: d.rop6FieldCam || '', banner: d.rop6Banner || '', px: snap(c) }); // [p6-KFA8] the mission banner (form 6) paints over the field; the composite excludes its back panel while up
            }
          }
        }
      }
    } catch (e) { W.err = String(e && e.message ? e.message : e).slice(0, 160); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/** Pixel composite of one recorded snapshot (no asserts). covered/eligible are canvas-independent
 *  (bytes + geometry + exclusions only), so selecting a snapshot by covered >= 20 never peeks at
 *  the verdict — the match/eligible ratio stays the judgment. ([p6-FAN2 MF1] extracted from
 *  proveSnapshot's pixel half, byte-identical logic.) */
async function snapshotComposite(s) {
  const canvas = { w: s.px.w, h: s.px.h, data: new Uint8Array(Buffer.from(s.px.b64, 'base64')) };
  const textTop = Math.floor(canvas.h * 0.5);
  const ink = litIn(canvas, textTop);
  const placedAll = [];
  for (const u of parseUids(s.uids)) placedAll.push({ u, parts: await placedParts(u.set, u.motion, u.x, u.y, u.cut, s.zoom) });
  const pbox = portraitBoxOf({ rop6PortraitBox: s.pbox });
  const bbox = s.banner ? bannerBackRect() : null; // [p6-KFA8] the mission banner's panel, only while up
  const cmp = compositeCheck(canvas, placedAll, (dx, dy, cx, cy) => {
    if (cy >= textTop - 2) return false;
    if ((dx < 135 || dx >= 1030) && dy < 210) return false; // [P6-C18] Form-1 anchored HUD corners: upper-left MenuBut (0..119) and upper-right ItemBut/ItemBack/Tog/Pass (1033..1280)
    if (bbox && dx >= bbox.x && dx < bbox.x + bbox.w && dy >= bbox.y && dy < bbox.y + bbox.h) return false;
    return !(pbox && cx >= pbox[0] && cx <= pbox[2] && cy >= pbox[1] && cy <= pbox[3]);
  });
  return { canvas, ink, cmp };
}

/** The field-art proof on a recorded snapshot (the same checks as proveFieldArt). */
async function proveSnapshot(map, s) {
  const rec = fieldRecord(map);
  const visible = rec.children.filter((c) => c.type === 3 && c.visible);
  const art = parseArt(s.art);
  const uids = parseUids(s.uids);
  assert.equal(art.map, map);
  assert.equal(art.ops, uids.length, `map ${map}: one published entry per painted op`);
  const recUids = new Set(visible.map((c) => c.uid));
  const perUid = [];
  for (const u of uids) {
    assert.ok(recUids.has(u.uid), `map ${map}: uid ${u.uid} is a visible sprite child`);
    const child = visible.find((c) => c.uid === u.uid);
    assert.equal(u.set, child.setNo, `map ${map} uid ${u.uid}: the record's set`);
    const exp = expectedFrame(u.set, u.motion, u.cut); // [p6-FAN] the live cut's frame
    assert.equal(u.parts, exp.parts.length, `map ${map} uid ${u.uid} set ${u.set} motion ${u.motion} cut ${u.cut}: parts = the bytes' live-cut frame`);
    assert.equal(u.drawn, exp.parts.length, `map ${map} uid ${u.uid}: every part drawn`);
    perUid.push(`${u.uid}:${u.set}:m${u.motion}${u.motion !== child.motion ? `(rec ${child.motion})` : ''}c${u.cut}:${u.drawn}/${exp.parts.length}`);
  }
  const { canvas, ink, cmp } = await snapshotComposite(s); // [p6-FAN2 MF1] the snapshot's own live cuts (atomic recorder sample)
  return { art, perUid, ink, cmp, block: s.block, waits: s.waits, cls: s.cls, canvas: `${canvas.w}x${canvas.h}` };
}

/** Every uid entry of a frame drew all the parts its (set, motion, live cut) frame has in the bytes. ([p6-FAN] was: cut-0.) */
function uidsComplete(uidsStr) {
  const uids = parseUids(uidsStr);
  return uids.length > 0 && uids.every((u) => u.drawn === expectedFrame(u.set, u.motion, u.cut).parts.length);
}

/** A wipe frame vs the composite of its field ops (the frame's own paint record) then its
 *  cover ops in their paint order (DrawSprite, then the covered-area fills). With a wait up
 *  the talk layer paints the lower half (device order: the cover is under it). */
async function coverComposite(s) {
  const layers = [];
  for (const u of parseUids(s.uids)) layers.push({ parts: await placedParts(u.set, u.motion, u.x, u.y, u.cut, s.zoom), field: true }); // [p6-FAN] the frame's own live cuts
  let sprite = '';
  for (const tok of s.ops.split(' ').filter(Boolean)) {
    const sp = /^S(\d+)\/(\d+)@(-?\d+),(-?\d+)$/.exec(tok);
    const fr = /^F(-?\d+),(-?\d+),(-?\d+),(-?\d+)$/.exec(tok);
    if (sp) { layers.push({ parts: await placedParts(+sp[1], +sp[2], +sp[3], +sp[4]), probe: true }); sprite = sprite || `${sp[1]}/${sp[2]}@${sp[3]},${sp[4]}`; }
    else if (fr) { if (+fr[3] > 0 && +fr[4] > 0) layers.push({ fill: [+fr[1], +fr[2], +fr[3], +fr[4]] }); }
    else if (tok === 'F*') layers.push({ fill: 'all' });
  }
  const canvas = { w: s.px.w, h: s.px.h, data: new Uint8Array(Buffer.from(s.px.b64, 'base64')) };
  const pb = portraitBoxOf({ rop6PortraitBox: s.pbox });
  const corner = cornerDrawn(s.corner);
  const talkUp = s.talk === undefined ? !!s.waits : !!s.talk; // the talk layer paints the lower half above the cover
  const cmp = compositeCheck(canvas, layers, (dx, dy, cx, cy) => {
    if (talkUp && cy >= Math.floor(canvas.h * 0.5) - 2) return false;
    if (dx < 135 && dy < 210) return false;
    if (corner && inSaveLoadCorner(dx, dy, cx, cy)) return false;
    return !(pb && cx >= pb[0] && cx <= pb[2] && cy >= pb[1] && cy <= pb[3]);
  }, 8);
  return { sprite, cmp };
}

/** The save/load corner (form-17 sprites, sets 81/80 at their ROP6_SAVELOAD_MEMBERS abs rects) paints in
 *  paintPlayScene AFTER the cover, so it sits above the wipe. Its `[p6-AY round 10]` mount paints in
 *  backing-store pixels (no 1280x768 -> surface scale: on the 390x234 phone surface it covers design
 *  x 0..670, y 0..394 instead of 0..219, 0..120 — handed off to AY), so its footprint is excluded in BOTH
 *  spaces: correct today and after the fix. `rop6SaveLoadCorner` = `drawn/parts` when shown. */
const SAVELOAD_CORNER_RECTS = ROP6_SAVELOAD_MEMBERS.filter((m) => m.key === 'saveSprite' || m.key === 'loadSprite').map((m) => m.abs);
const cornerDrawn = (ds) => !/^(hidden|refused)/.test(String(ds || '')) && !/^0\//.test(String(ds || ''));
function inSaveLoadCorner(dx, dy, cx, cy) {
  return SAVELOAD_CORNER_RECTS.some((r) => (dx >= r.x - 8 && dx < r.x + r.w + 8 && dy >= r.y - 8 && dy < r.y + r.h + 8)
    || (cx >= r.x - 3 && cx < r.x + r.w + 3 && cy >= r.y - 3 && cy < r.y + r.h + 3));
}

const parseStats = (s) => {
  const m = /^field:(\d+):partial:(\d+):blank:(\d+):cover:(\d+):coverPartial:(\d+):hold:(\d+),(\d+):late:(\d+),(\d+)$/.exec(String(s || ''));
  return m ? { field: +m[1], partial: +m[2], blank: +m[3], cover: +m[4], coverPartial: +m[5], holdField: +m[6], holdCover: +m[7], lateField: +m[8], lateCover: +m[9] } : null;
};

const rop6FaWalkMaps = {
  id: 'rop6-fa-walk-maps-1-4-8',
  title: 'P6-FA F1/F2/F4 + V-FA fixes: the production touch walk (the PP wall walk: 2013 save -> continue -> map 4 exchange -> ... -> map 8) — field art PAINTED on maps 1, 4 and 8 (per-uid part draws = the bytes, canvas = decoded image); every walked wipe = the THEATER trace of its (subtype, speed), frame by frame; wipe sprite pixels (incl. a mirrored data-1 frame) over complete field art; map 134 drawn through the whole 3110 reveal; no partial field or wipe frame in the walk; the tap rects follow the live object (4121, 6054); the 4021 op122 shows uid 13 at s16@12',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'fa', 'field-art', 'cover', 'retarget'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1080000 * TK_SLOW,
  run: async (ctx) => {
    const { page } = ctx;
    await page.addInitScript(faRecorder);
    const wall = PP_CASES.find((c) => c.id === 'rop6-pp-wall-4000-staging');
    assert.ok(wall, 'the PP wall walk is the touch library this case drives');
    let walk = null;
    let walkError = null;
    try {
      walk = await wall.run(ctx); // PP-labelled: a harness-only 2013 save mint, then every leg by touch in production
    } catch (err) {
      walkError = String(err && err.message ? err.message : err).slice(0, 300);
    }
    const W = await page.evaluate(() => window.__fa);
    // the recorder's numbers (no pixels) beside the case's other artifacts, pass or fail
    if (W && ctx.artifactDir) {
      try {
        const meta = (x) => { const { px, ...rest } = x; return { ...rest, px: px ? `${px.w}x${px.h}` : null }; };
        const summary = {
          walkError, ticks: W.ticks, frames: W.frames, stats: W.stats, miss: W.miss, err: W.err,
          px: Object.fromEntries(Object.entries(W.px || {}).map(([k, v]) => [k, v.map(meta)])),
          reveal: W.reveal, revealPx: (W.revealPx || []).map(meta),
          maps: Object.fromEntries(Object.entries(W.maps || {}).map(([k, v]) => [k, (Array.isArray(v) ? v : [v]).map(meta)])), // [p6-FAN2 MF1] up to 4 snapshots per map
          blocks: Object.fromEntries(['3014', '3110', '4021', '4121', '6054', '8023'].map((b) => [b, [W.blocks[b] ?? null, W.blocksLast[b] ?? null]])),
          hits: (W.hits || []).slice(-40), uid13: W.uid13, track: W.track, coverFrames: (W.cover || []).length,
        };
        fs.mkdirSync(ctx.artifactDir, { recursive: true });
        fs.writeFileSync(path.join(ctx.artifactDir, 'fa-walk-summary.json'), JSON.stringify(summary, null, 1));
      } catch { /* a summary is a convenience; the assertions below are the proof */ }
    }
    assert.ok(W && W.ticks > 0, `the recorder ran in the production walk (${walkError || 'walk ok'})`);
    assert.equal(W.err, null, 'the recorder never threw');
    // ---- F1: maps 4 / 8 painted (map 1 de-duped [p6-INT6]: the pp-wall drives a
    // 2013-mint continue (map 2 entry), and SF2's device-true vars-carry routes
    // 2013->3000 (map 3) — map 1 is never shown on this route on ANY tree with
    // SF2 (V-FA's map-1 numbers came from the vars-less bridge-mint route, which
    // diverged through map 1; device-false). Map 1's field art is proven by
    // rop6-fa-newgame-field-art (same lane, passing) — the walk re-proving it
    // would need a newgame wall (FA owner follow-up, not this lane).)
    const maps = {};
    for (const m of [4, 8]) {
      // [p6-FAN2 MF1] the recorder keeps up to 4 strided frames per map; prove the quietest one
      // the composite can judge (covered >= 20, then lowest class, then earliest). A linked (FX)
      // cut vetoes every grid point it covers, so a single kept frame's cut is timing luck (map 1
      // uid 9, set 466 data 0, 80 cuts: part links on cuts 1-20 and 31-59, none on 0, 21-30 and 60-79,
      // so the longest linked run is 29 cuts, shorter than the 60-cut span of 4 strided keeps);
      // covered comes from bytes + geometry (canvas-independent) and the match ratio stays the
      // verdict; eligibility additionally requires visible canvas ink (below).
      // [PG6-16] map 4 entry: 3018's op158 (SetFadeState FadeOut, fade0) holds the canvas solid
      // black (lit 0) until 4002's op159 (FadeIn), so the first recorded cls-0 frame can be the
      // pure-black fade-out transition — geometry-covered yet showing no field. Map-8 entry also
      // paints mission banner 1:100 (~6.3% ink) over the still-dark fade/cover before CoverOut
      // lifts, so representative eligibility checks the same ink.frac > 0.2 threshold as
      // assertPixelProof (not merely lit > 0 above the text band), so the representative is
      // the first post-fade-in cls-0 frame (lowest class, earliest, covered >= 20), never that
      // black (or banner-only) entry frame; fail closed if a map has cls-0 frames but ALL are
      // at or below the 0.2 ink-fraction threshold.
      const snaps = Array.isArray(W.maps[m]) ? W.maps[m] : (W.maps[m] ? [W.maps[m]] : []);
      assert.ok(snaps.length, `map ${m}: a fully streamed field-art frame was recorded on the walk (walk: ${walkError || 'ok'})`);
      let sel = -1;
      const scored = [];
      const fracOf = [];
      for (let i = 0; i < snaps.length; i += 1) {
        const { cmp, ink } = await snapshotComposite(snaps[i]);
        fracOf[i] = ink.frac;
        scored.push(`#${i + 1}cls${snaps[i].cls}@t${snaps[i].t}:covered${cmp.covered}/eligible${cmp.eligible}:lit${ink.lit}:${(100 * ink.frac).toFixed(1)}%`);
        if (cmp.covered >= 20 && ink.frac > 0.2 && (sel < 0 || snaps[i].cls < snaps[sel].cls)) sel = i;
      }
      const cls0Idx = snaps.map((s, i) => (s.cls === 0 ? i : -1)).filter((i) => i >= 0);
      assert.ok(cls0Idx.length === 0 || cls0Idx.some((i) => fracOf[i] > 0.2), `map ${m}: a cls-0 recorded frame has visible ink (the PG6-16 fade-in lifted; candidates ${scored.join(', ')})`);
      assert.ok(sel >= 0, `map ${m}: a recorded frame with >= 20 covered grid points and visible ink exists (candidates ${scored.join(', ')})`);
      const r = await proveSnapshot(m, snaps[sel]);
      assertPixelProof(r, `map ${m} (frame ${sel + 1}/${snaps.length}, class ${snaps[sel].cls} at block ${snaps[sel].block}, waits '${snaps[sel].waits}', live portrait box '${snaps[sel].pbox}', banner '${snaps[sel].banner || ''}')`);
      maps[m] = { block: r.block, quiet: r.cls === 0, art: r.art, uids: r.perUid, ink: +r.ink.frac.toFixed(3), pixels: `${r.cmp.match}/${r.cmp.eligible} (covered ${r.cmp.covered})` };
    }
    // ---- F4 + V-FA mustFix 2: every walked wipe = the THEATER trace of its pair, by frame index
    const segs = new Map();
    for (const e of W.cover) {
      if (!segs.has(e.seg)) segs.set(e.seg, { sub: e.sub, speed: e.speed, frames: [], blocks: new Set() });
      const sg = segs.get(e.seg);
      sg.frames.push(e);
      sg.blocks.add(e.block);
    }
    let checkedFrames = 0;
    for (const [id, sg] of segs) {
      const tr = COVER_TRACES.combos[`${sg.sub}:${sg.speed}`];
      assert.ok(tr, `walked wipe run ${id} (${sg.sub},${sg.speed}) at blocks ${[...sg.blocks].join(',')} has a THEATER trace (a missing pair is a failure, never skipped)`);
      for (const e of sg.frames) {
        if (e.f >= tr.frames.length) continue;
        assert.equal(e.ops, tr.frames[e.f].split('|')[0], `wipe run ${id} (${sg.sub},${sg.speed}) frame ${e.f} at block ${e.block}: the page painted the THEATER frame`);
        checkedFrames += 1;
      }
    }
    assert.ok(segs.size >= 1 && checkedFrames >= 1, `at least one wipe walked and matched (${segs.size} runs)`);
    // ---- V-FA mustFix 1: wipe sprite pixels over COMPLETE field art (a quiet frame with a covered area first), and a mirrored data-1 frame.
    // The judged frame is the FIRST recorded candidate (quiet with a covered area, then quiet, then under a talk layer) whose
    // geometry leaves >= 5 grid points where its sprite is the top layer outside the layers painted above the cover
    // (eligibility is computed from the bytes and the exclusions; it never reads the canvas).
    const proofs = {};
    let fillsJudged = 0;
    for (const m of ['p', 'm']) {
      const label = m === 'm' ? 'MIRRORED (data-1 sprite 51/1, 53/1 or 54/1)' : 'plain';
      const cands = [...(W.px[`${m}qf`] || []), ...(W.px[`${m}qn`] || []), ...(W.px[`${m}t`] || [])].filter((x) => uidsComplete(x.uids));
      assert.ok(cands.length, `a ${label} wipe frame over complete field art was recorded (classes ${JSON.stringify(Object.fromEntries(Object.entries(W.px).map(([k, v]) => [k, v.length])))})`);
      let s = null;
      let res = null;
      for (const c of cands) {
        const r = await coverComposite(c);
        if (r.cmp.probeEligible >= 5) { s = c; res = r; break; }
      }
      assert.ok(s, `${m}: a recorded ${label} wipe frame leaves >= 5 grid points where its sprite is the top layer (${cands.map((x) => `${x.block}:${x.seg}:${x.ops.split(' ')[0]}:talk${x.talk}`).join(', ')})`);
      const { sprite, cmp } = res;
      assert.ok(cmp.probeMatch / cmp.probeEligible >= 0.8, `${m}: canvas = field + wipe sprite ${sprite}: sprite points ${cmp.probeMatch}/${cmp.probeEligible} (block ${s.block}, run ${s.seg}, waits '${s.waits}', talk ${s.talk}; all ${cmp.match}/${cmp.eligible}; misses ${JSON.stringify(cmp.misses)})`);
      // the covered-area fills: black where a fill is the top layer — judged on a quiet frame whose fill covers part of
      // the screen (with a talk layer up the device paints it above the cover; a wipe's edge frame has no covered area)
      if (!s.talk && s.fillArea >= 32768) {
        assert.ok(cmp.fillEligible >= 5 && cmp.fillMatch / cmp.fillEligible >= 0.8, `${m}: the covered area is black (${cmp.fillMatch}/${cmp.fillEligible}; ${s.fillArea} px on screen at block ${s.block}, run ${s.seg}; misses ${JSON.stringify(cmp.misses)})`);
        fillsJudged += 1;
      }
      proofs[m] = `${sprite} @${s.block} run ${s.seg}: sprite ${cmp.probeMatch}/${cmp.probeEligible}, fill ${cmp.fillMatch}/${cmp.fillEligible} (${s.fillArea} px), field ${cmp.fieldMatch}/${cmp.fieldEligible}, all ${cmp.match}/${cmp.eligible}, ${s.talk ? 'talk layer' : 'no talk layer'} (waits '${s.waits}')`;
    }
    assert.ok(fillsJudged >= 1, `the covered-area fill was judged on at least one quiet wipe frame (classes ${JSON.stringify(Object.fromEntries(Object.entries(W.px).map(([k, v]) => [k, v.map((x) => `${x.block}:${x.seg}:${x.fillArea}`)])))})`);
    // ---- V-FA mustFix 3: map 134 is drawn through its whole 3110 reveal; no partial frame anywhere
    assert.ok(W.reveal.length >= 3, `the 3110 reveal (CoverOut 13/8 on map 134) was recorded (${W.reveal.length} ticks)`);
    for (const e of W.reveal) {
      const a = parseArt(e.art);
      assert.ok(a && a.map === 134 && a.loaded === a.want && a.drawn === a.parts && a.parts > 0, `3110 reveal frame ${e.f}: map 134's art is resident and drawn (${e.art})`);
      assert.ok(uidsComplete(e.uids), `3110 reveal frame ${e.f}: every uid drew all its parts (${e.uids})`);
    }
    // the judged reveal frame: the complete snapshot with the most grid points where map 134 is the top layer (geometry only)
    let rv = null;
    let rvc = null;
    for (const x of W.revealPx.filter((y) => uidsComplete(y.uids))) {
      const r = await coverComposite(x);
      if (!rvc || r.cmp.fieldEligible > rvc.cmp.fieldEligible) { rv = x; rvc = r; }
    }
    assert.ok(rv, `a 3110 reveal frame was snapshotted (${W.revealPx.length})`);
    assert.ok(rvc.cmp.fieldEligible >= 20, `3110 reveal frame ${rv.f}: enough points where map 134's background is the top layer (${rvc.cmp.fieldEligible})`);
    assert.ok(rvc.cmp.fieldMatch / rvc.cmp.fieldEligible >= 0.8, `3110 reveal frame ${rv.f}: canvas = the decoded map-134 background where the wipe has opened (${rvc.cmp.fieldMatch}/${rvc.cmp.fieldEligible}; misses ${JSON.stringify(rvc.cmp.misses)})`);
    const st = parseStats(W.stats);
    assert.ok(st && st.field > 0 && st.cover > 0, `the app's art counters were published (${W.stats})`);
    assert.equal(st.partial, 0, `no field tick in the whole walk painted a partial field (every ShowField moment held until its art was resident; ${W.stats}; last miss ${W.miss})`);
    assert.equal(st.coverPartial, 0, `no wipe frame drew fewer sprite parts than planned (${W.stats}; last miss ${W.miss})`);
    assert.deepEqual([st.lateField, st.lateCover], [0, 0], 'no art hold ran out of budget');
    // ---- V-FA mustFix 4: the published tap rects follow the LIVE object. 4121 / 6054 / 6053 run as op3 sub-blocks of 4120 /
    // 6050 (rop6Block shows the head), so each retarget is marked by the tick its target's LIVE paint entry changes motion
    // (rop6FieldUids = sceneView's live ops): map 4 uid12 0 -> 1 (4121[18]), map 6 uid14 1 -> 2 (6054[14]) then 2 -> 1
    // (6053[7]). A publish seen on the marker tick may predate the op inside that tick, so "after" is strictly later.
    const hitsOn = (map, pred) => W.hits.filter((h) => h.map === map && pred(h));
    const live = (h, uid) => parseHits(h.hits).some((x) => x.name === `uid${uid}` && x.w > 0);
    const motionOf = (e) => { const p = String(e || '').split(':'); return p.length > 2 ? +p[2] : null; };
    const firstMotion = (key, motion, after = -1) => { const x = (W.track[key] || []).find((y) => y.t > after && motionOf(y.e) === motion); return x ? x.t : null; };
    const t4121 = firstMotion('4:12', 1);
    assert.ok(t4121 !== null, `4121 ran: map 4 uid12 is painted at data 1 (${JSON.stringify((W.track['4:12'] || []).slice(0, 4))})`);
    assert.ok(hitsOn(4, (h) => h.t <= t4121).some((h) => live(h, 12)), 'map 4 before 4121: uid12 is published with a live area (record motion)');
    const after4 = hitsOn(4, (h) => h.t > t4121);
    assert.ok(after4.length > 0, 'map 4 rects were republished after 4121');
    assert.ok(after4.every((h) => !live(h, 12)), `map 4 after 4121: uid12 has no live area (data 1 has no cut) — ${after4[after4.length - 1].hits.slice(0, 200)}`);
    // map 6 (set 114: data 0 and data 2 cut 0 name an area, data 1 none; the only band-6 retargets of uids 5/14 are
    // 6054[13] uid5 -> 1, 6054[14] uid14 -> 2 and 6053[7] uid14 -> 1 — the item-5 pickup the uid14 tap runs next)
    const t6054 = firstMotion('6:14', 2);
    assert.ok(t6054 !== null, `6054 ran: map 6 uid14 is painted at data 2 (${JSON.stringify((W.track['6:14'] || []).slice(0, 4))})`);
    const t6053 = firstMotion('6:14', 1, t6054);
    let mf4map6 = '';
    {
      const before6 = hitsOn(6, (h) => h.t <= t6054);
      assert.ok(before6.some((h) => live(h, 5) && !live(h, 14)), 'map 6 before 6054: uid5 is live (data 0), uid14 is not (record data 1 has no area)');
      const after6 = hitsOn(6, (h) => h.t > t6054);
      const between = after6.filter((h) => t6053 === null || h.t <= t6053);
      assert.ok(between.some((h) => live(h, 14) && !live(h, 5)), `map 6 after 6054: a publish shows uid14 live (Show(1) + data 2) and uid5 not (data 1) — a state the record and 6053 both exclude (${between.length} publishes; last ${between.length ? between[between.length - 1].hits.slice(0, 200) : '-'})`);
      assert.ok(after6.every((h) => !live(h, 5)), 'map 6 after 6054: uid5 is never live again (no later retarget names it)');
      const after6053 = t6053 === null ? [] : hitsOn(6, (h) => h.t > t6053);
      assert.ok(after6053.every((h) => !live(h, 14)), 'map 6 after 6053 (op122 uid14 b 1: data 1, no area): uid14 is not live');
      mf4map6 = `marks 6054@${t6054} 6053@${t6053}; before 6054: ${before6.length} publishes (uid5 live); between: ${between.length} (uid14 live, uid5 not); after 6053: ${after6053.length} (uid14 not live)`;
    }
    // ---- F2: 4021 command 14 = op122 uid 13 with b = s16@12; uid 13 on map 4 paints that data index
    const c14 = corpusBlock(4021).commands[14];
    assert.equal(c14.op, 122, '4021 command 14 is op122 (THEATER numbering)');
    assert.equal(s16a(c14.args, 0), 13, 'its uid is 13');
    const want = s16a(c14.args, 4);
    const u13 = W.uid13.map((x) => ({ ...x, u: parseUids(x.e)[0] || null })).filter((x) => x.u);
    assert.ok(u13.length >= 1, 'uid 13 was painted on map 4');
    const hit = u13.find((x) => x.u.motion === want && x.u.drawn > 0);
    assert.ok(hit, `uid 13 is painted at the retargeted data index ${want} (seen ${JSON.stringify(u13.map((x) => `${x.u.motion}@${x.block}`))})`);
    const expF = expectedFrame(hit.u.set, want, hit.u.cut); // [p6-FAN] the live cut's frame
    assert.equal(hit.u.drawn, expF.parts.length, `uid 13 draws the ${expF.parts.length} parts of set ${hit.u.set} data ${want} cut ${hit.u.cut}`);
    assert.ok(want < spriteSet(hit.u.set).spriteDatas.length, `data ${want} exists in set ${hit.u.set}; the old motion 2 did not (${spriteSet(hit.u.set).spriteDatas.length} datas)`);
    return {
      coverage: { maps: [1, 4, 8, 134], endings: [], features: ['rop6-fa-walk-maps-1-4-8'] },
      walk: walk ? { wall: walk.wall, qte: walk.qte } : null, walkError, ticks: W.ticks, frames: W.frames, maps,
      cover: { runs: [...segs.entries()].map(([id, s]) => `${id}:${s.sub}/${s.speed}@${[...s.blocks].join('+')}:${s.frames.length}`).slice(0, 80), checkedFrames, pixels: proofs },
      reveal3110: { frames: W.reveal.map((e) => `${e.f}:${e.art}`), pixels: `frame ${rv.f}: field ${rvc.cmp.fieldMatch}/${rvc.cmp.fieldEligible}, sprite ${rvc.cmp.probeMatch}/${rvc.cmp.probeEligible}, all ${rvc.cmp.match}/${rvc.cmp.eligible}` },
      stats: W.stats, mf4: { map4: `${after4.length} publishes after 4121, uid12 never live`, map6: mf4map6 },
      uid13: u13.map((x) => `${x.u.motion}:${x.u.drawn}/${x.u.parts}@${x.block}`).slice(0, 20), want,
    };
  },
};

export const cases = [
  rop6FaF1Probe,
  rop6FaNewGameFieldArt,
  rop6FaWalkMaps,
];
