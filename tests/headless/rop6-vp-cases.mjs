/** RoP6 (grey-city 2) [P6-VP] visual parity: every screen LOOKS like the device, by NUMBERS.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-vp-cases.mjs node scripts/qa-headless.mjs --filter rop6-vp- --workers 1
 *
 *  Production mode only (?game=6, NO ?inspect; canvas gestures only — touch on
 *  the phone profile, mouse on desktop). Staged entries (a fresh engine save
 *  minted at block N, then title -> ScreenRate -> hub -> continue by REAL
 *  gestures) follow the MG/DP/TL precedent; they are entries, not play.
 *  Verdict surfaces (QTE/talent/minigame) are SAMPLED, never played: nothing
 *  wins by itself.
 *
 *  Device layout per form is derived node-side from the shipped gameui blobs
 *  (public/assets6/blobs/gameui.png/1_<id-1>.bin + 0.bin pool) through the
 *  port's byte-derived anchor model (rop6AdjustFormTree = fnUiAdjustAreaByAnchor
 *  theater @0x23e0b4 + Anchor2 @0x23e334). The port side is sampled in-page
 *  via getImageData (panel edges, ink bbox/centroid/count/mean per panel,
 *  average colours, glyph ink in text rects).
 *
 *  Each case prints ONE line per form via ctx.record({ vp: <line> }):
 *    VP <form> <name>: dev=<rects#offsets> port=<numbers> verdict=<pass|KNOWN-DEFECT:vp-...> | <note>
 *  A surface that cannot be measured is a named KNOWN-DEFECT line — never a
 *  silent pass. Cases fail only when the harness path itself breaks.
 *
 *  Verdict bars (S0 of the record): geometry +/-2 design px per edge (phone
 *  backing step 0.609375 px/design px: rounding + bilinear blur ~1.6 design
 *  px); colour per-channel <=48 for resampled art means, <=6 for flat text
 *  glyph means (TXT1 proved the text path palette-exact).
 *
 *  Record: .analysis/rop6/audit/VP1-visual-parity.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Form } from '../../src/ui/rop6/forms.js';
import { rop6AdjustFormTree } from '../../src/ui/rop6/summary.js';
import { rop6UiElementName } from '../../src/ui/rop6/binder.js';
import { createRoP6GameSwitch, serializeRoP6Save } from '../../src/game/rop6/save.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

export const DESKTOP_CONTEXT_OPTIONS = { viewport: { width: 1280, height: 800 } };

// [p6-TK] the guest ticks at fixed 30 fps: settles cover 2x the old ms.
const TK_SLOW = 2;
// Verdict bars (design px / per-channel), see the record S0.
const TOL_EDGE = 2;
const TOL_TEXT_COLOR = 6;
const TOL_ART_COLOR = 48;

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

async function cdpDrag(page, x0, y0, x1, y1, steps) {
  const pts = await page.evaluate(([ax, ay, bx, by]) => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    const W = Math.floor(r.width);
    const H = Math.floor(r.height);
    return [
      { x: r.left + (ax * W) / 1280, y: r.top + (ay * H) / 768 },
      { x: r.left + (bx * W) / 1280, y: r.top + (by * H) / 768 },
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
  await page.goto(`${base}/?game=6${query || ''}`, { waitUntil: 'domcontentloaded' });
  return poll(page, async () => {
    const s = await oracle(page);
    const painted = /^\d+\/\d+$/.test(String(s.ds.rop6Paint || ''));
    const settled = s.ds.rop6State === 'refused' || s.ds.rop6State === 'play'
      || (s.ds.rop6State === 'title' && painted) || s.ds.rop6State === 'screenrate' || s.ds.rop6State === 'mainmenu';
    return settled ? { ok: true, value: s } : { ok: false, detail: `state=${s.ds.rop6State} paint=${s.ds.rop6Paint || '-'}` };
  }, 180000, 'boot settles');
}

function collectErrors(page) {
  const errs = [];
  page.on('pageerror', (err) => errs.push(`pageerror:${String(err && err.message ? err.message : err).slice(0, 160)}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/i.test(m.text())) errs.push(`console:${String(m.text()).slice(0, 160)}`); });
  return errs;
}

const parseHits = (s) => String(s || '').split(';').filter(Boolean).map((h) => {
  const m = /^(.*):(-?\d+),(-?\d+),(\d+),(\d+)$/.exec(h);
  return m ? { name: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] } : null;
}).filter(Boolean);
const centre = (h) => ({ x: h.x + (h.w >> 1), y: h.y + (h.h >> 1) });

function makeLines(ctx) {
  const lines = [];
  const say = (line) => { lines.push(line); ctx.record({ vp: line }); };
  return { lines, say };
}

// ---------------------------------------------------------------- device layout
// Derived node-side from the shipped blobs through the byte-derived anchor
// model (forms.js + rop6AdjustFormTree). Cached per form id.

const vpFormCache = new Map();

function vpDeviceForm(formId) {
  if (vpFormCache.has(formId)) return vpFormCache.get(formId);
  const dir = path.join(A6, 'blobs', 'gameui.png');
  const bytes = new Uint8Array(fs.readFileSync(path.join(dir, `1_${formId - 1}.bin`)));
  const info = new Uint8Array(fs.readFileSync(path.join(dir, '0.bin')));
  const form = parseRoP6Form(bytes, { formIndex: formId - 1 });
  const adj = rop6AdjustFormTree(form, bytes);
  const rows = [];
  const walk = (c, ax, ay) => {
    const a = adj.get(c.offset);
    rows.push({
      offset: c.offset,
      kind: c.kindName,
      id16: c.id16,
      reg: c.registered ? 1 : 0,
      name: rop6UiElementName(bytes, info, c),
      auth: { x: c.x, y: c.y, w: c.w, h: c.h },
      absAuth: { x: ax + c.x, y: ay + c.y, w: c.w, h: c.h },
      anch: a ? { x: a.x, y: a.y, w: a.w, h: a.h, al: a.align } : null,
    });
    for (const k of c.children) walk(k, ax + c.x, ay + c.y);
  };
  for (const c of form.children) walk(c, 0, 0);
  const out = { formId, blob: `1_${formId - 1}.bin`, len: bytes.length, rows };
  vpFormCache.set(formId, out);
  return out;
}

/** Anchored rects for named controls: {name -> {x,y,w,h,offset,al}}. */
function vpAnchored(formId, names) {
  const dev = vpDeviceForm(formId);
  const out = {};
  for (const nm of names) {
    const row = dev.rows.find((r) => r.name === nm);
    if (!row || !row.anch) throw new Error(`vp-device: form ${formId} has no anchored ${nm}`);
    out[nm] = { ...row.anch, offset: row.offset, kind: row.kind };
  }
  return out;
}

/** Folded-authored rects (no anchor pass): where the port routes taps on
 *  forms whose mount never anchors (screenrate, hub, episode entries). */
function vpAuthored(formId, names) {
  const dev = vpDeviceForm(formId);
  const out = {};
  for (const nm of names) {
    const row = dev.rows.find((r) => r.name === nm);
    if (!row || !row.absAuth) throw new Error(`vp-device: form ${formId} has no authored ${nm}`);
    out[nm] = { ...row.absAuth, offset: row.offset, kind: row.kind };
  }
  return out;
}

/** First-run ScreenRate leg by production taps at the PORT's (authored) cells. */
async function tapScreenRateThrough(page, input) {
  const sr = vpAuthored(31, ['m_pnlTouch_ScreenTypeBtn1', 'm_pnlTouch_DecisionBtn']);
  const t1 = sr.m_pnlTouch_ScreenTypeBtn1;
  const td = sr.m_pnlTouch_DecisionBtn;
  await tapDesign(page, t1.x + (t1.w >> 1), t1.y + (t1.h >> 1), input, 500);
  await tapDesign(page, td.x + (td.w >> 1), td.y + (td.h >> 1), input, 700);
}

const vpRect = (r) => `${r.x},${r.y},${r.w},${r.h}`;
/** Compact dev= field: name@x,y,w,h#offset ... */
function vpDevField(formId, anchored) {
  return Object.entries(anchored).map(([nm, r]) => `${nm.replace(/^m_(pnl|sg)/, '$1')}@${vpRect(r)}#${r.offset}`).join(' ');
}

// ------------------------------------------------------------------ sampler
// One in-page pass over the live canvas: full ImageData read once, then per
// panel (design coords): 4-edge step, bg, ink bbox/centroid/count/mean, avg.

async function samplePanels(page, panels) {
  return page.evaluate((list) => {
    const canvas = document.getElementById('game');
    const W = canvas.width;
    const H = canvas.height;
    const sx = W / 1280;
    const sy = H / 768;
    const img = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const px = (x, y) => {
      const i = ((y * W) + x) * 4;
      return [img[i], img[i + 1], img[i + 2]];
    };
    const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    const out = {};
    for (const p of list) {
      const x0 = Math.max(0, Math.floor(p.x * sx));
      const y0 = Math.max(0, Math.floor(p.y * sy));
      const x1 = Math.min(W, Math.ceil((p.x + p.w) * sx));
      const y1 = Math.min(H, Math.ceil((p.y + p.h) * sy));
      if (x1 - x0 < 2 || y1 - y0 < 2) { out[p.key] = { tiny: true }; continue; }
      // Edge step: 8 stations per edge, |inside - outside| luminance, 1 px each side.
      const edges = [];
      for (let e = 0; e < 4; e += 1) {
        let acc = 0;
        for (let s = 0; s < 8; s += 1) {
          const t = (s + 0.5) / 8;
          let ix; let iy; let ox; let oy;
          if (e === 0) { ix = Math.min(W - 1, x0 + 1); iy = Math.min(H - 1, Math.round(y0 + t * (y1 - y0))); ox = Math.max(0, x0 - 1); oy = iy; }
          else if (e === 1) { ix = Math.max(0, x1 - 2); iy = Math.min(H - 1, Math.round(y0 + t * (y1 - y0))); ox = Math.min(W - 1, x1); oy = iy; }
          else if (e === 2) { ix = Math.min(W - 1, Math.round(x0 + t * (x1 - x0))); iy = Math.min(H - 1, y0 + 1); ox = ix; oy = Math.max(0, y0 - 1); }
          else { ix = Math.min(W - 1, Math.round(x0 + t * (x1 - x0))); iy = Math.max(0, y1 - 2); ox = ix; oy = Math.min(H - 1, y1); }
          acc += Math.abs(lum(px(ix, iy)) - lum(px(ox, oy)));
        }
        edges.push(Math.round(acc / 8));
      }
      // Bg = most common quantized colour on a stride sample; ink = |d| > 36.
      const stride = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 64));
      const buckets = new Map();
      let sr = 0; let sg = 0; let sb = 0; let sn = 0;
      for (let y = y0; y < y1; y += stride) {
        for (let x = x0; x < x1; x += stride) {
          const c = px(x, y);
          sr += c[0]; sg += c[1]; sb += c[2]; sn += 1;
          const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
          buckets.set(k, (buckets.get(k) || 0) + 1);
        }
      }
      let bgk = 0; let bgn = -1;
      for (const [k, n] of buckets) if (n > bgn) { bgn = n; bgk = k; }
      const bg = [((bgk >> 8) & 15) * 17, ((bgk >> 4) & 15) * 17, (bgk & 15) * 17];
      let n = 0; let ix0 = 1e9; let iy0 = 1e9; let ix1 = -1; let iy1 = -1;
      let mx = 0; let my = 0; let mr = 0; let mg = 0; let mb = 0;
      let cn = 0; let cr = 0; let cg = 0; let cb = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const c = px(x, y);
          if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 36) {
            n += 1;
            if (x < ix0) ix0 = x;
            if (y < iy0) iy0 = y;
            if (x > ix1) ix1 = x;
            if (y > iy1) iy1 = y;
            mx += x; my += y; mr += c[0]; mg += c[1]; mb += c[2];
            if (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 100) { cn += 1; cr += c[0]; cg += c[1]; cb += c[2]; }
          }
        }
      }
      const ink = n === 0 ? { n: 0 } : {
        n,
        bbox: [Math.round(ix0 / sx), Math.round(iy0 / sy), Math.round((ix1 + 1) / sx), Math.round((iy1 + 1) / sy)],
        c: [Math.round((mx / n) / sx), Math.round((my / n) / sy)],
        mean: [Math.round(mr / n), Math.round(mg / n), Math.round(mb / n)],
        core: cn === 0 ? null : { n: cn, mean: [Math.round(cr / cn), Math.round(cg / cn), Math.round(cb / cn)] },
      };
      out[p.key] = {
        edge: edges,
        bg,
        ink,
        avg: [Math.round(sr / sn), Math.round(sg / sn), Math.round(sb / sn)],
        backing: [x1 - x0, y1 - y0],
      };
    }
    return { W, H, panels: out };
  }, panels);
}

// [p6-VPF] VPF3: phase-gated sampler for looped sprites. Polls rop6VpfTick
// in-page until the surface-local phase lands in [lo, hi], grabs the panels
// + re-reads the tick, and accepts only when BOTH reads are inside the
// window (atomic vs the 30 Hz guest tick: no round-trip race). Periods are
// device loop lengths (blob census): menu Sel 18, backlog frame 89 / close
// 18, title touch 30 / logo 134. Title steps on the GLOBAL tick (drawList
// takes rop6TkRun = g); menu/backlog/choice step on surface-local (g - @).
// Returned panels share samplePanels' shape (judges reusable as-is).
async function samplePhasePanels(page, { surface, period, lo, hi, panels, timeoutMs }) {
  return page.evaluate(async ({ surface, period, lo, hi, list, budgetMs }) => {
    const canvas = document.getElementById('game');
    const tick = () => {
      const s = String(canvas.dataset.rop6VpfTick || '');
      const g = Number((/g:(\d+)/.exec(s) || [])[1]);
      const at = surface === 'title' ? 0 : Number(((new RegExp(`${surface}@(-?\\d+)`)).exec(s) || [])[1]);
      if (!Number.isFinite(g) || !Number.isFinite(at)) return null;
      const local = surface === 'title' ? g : g - at;
      return ((local % period) + period) % period;
    };
    const grab = () => {
      const W = canvas.width;
      const H = canvas.height;
      const sx = W / 1280;
      const sy = H / 768;
      const img = canvas.getContext('2d').getImageData(0, 0, W, H).data;
      const px = (x, y) => {
        const i = ((y * W) + x) * 4;
        return [img[i], img[i + 1], img[i + 2]];
      };
      const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      const out = {};
      for (const p of list) {
        const x0 = Math.max(0, Math.floor(p.x * sx));
        const y0 = Math.max(0, Math.floor(p.y * sy));
        const x1 = Math.min(W, Math.ceil((p.x + p.w) * sx));
        const y1 = Math.min(H, Math.ceil((p.y + p.h) * sy));
        if (x1 - x0 < 2 || y1 - y0 < 2) { out[p.key] = { tiny: true }; continue; }
        const edges = [];
        for (let e = 0; e < 4; e += 1) {
          let acc = 0;
          for (let s = 0; s < 8; s += 1) {
            const t = (s + 0.5) / 8;
            let ix; let iy; let ox; let oy;
            if (e === 0) { ix = Math.min(W - 1, x0 + 1); iy = Math.min(H - 1, Math.round(y0 + t * (y1 - y0))); ox = Math.max(0, x0 - 1); oy = iy; }
            else if (e === 1) { ix = Math.max(0, x1 - 2); iy = Math.min(H - 1, Math.round(y0 + t * (y1 - y0))); ox = Math.min(W - 1, x1); oy = iy; }
            else if (e === 2) { ix = Math.min(W - 1, Math.round(x0 + t * (x1 - x0))); iy = Math.min(H - 1, y0 + 1); ox = ix; oy = Math.max(0, y0 - 1); }
            else { ix = Math.min(W - 1, Math.round(x0 + t * (x1 - x0))); iy = Math.max(0, y1 - 2); ox = ix; oy = Math.min(H - 1, y1); }
            acc += Math.abs(lum(px(ix, iy)) - lum(px(ox, oy)));
          }
          edges.push(Math.round(acc / 8));
        }
        const stride = Math.max(1, Math.floor(Math.min(x1 - x0, y1 - y0) / 64));
        const buckets = new Map();
        let sr = 0; let sg = 0; let sb = 0; let sn = 0;
        for (let y = y0; y < y1; y += stride) {
          for (let x = x0; x < x1; x += stride) {
            const c = px(x, y);
            sr += c[0]; sg += c[1]; sb += c[2]; sn += 1;
            const k = ((c[0] >> 4) << 8) | ((c[1] >> 4) << 4) | (c[2] >> 4);
            buckets.set(k, (buckets.get(k) || 0) + 1);
          }
        }
        let bgk = 0; let bgn = -1;
        for (const [k, n] of buckets) if (n > bgn) { bgn = n; bgk = k; }
        const bg = [((bgk >> 8) & 15) * 17, ((bgk >> 4) & 15) * 17, (bgk & 15) * 17];
        let n = 0; let ix0 = 1e9; let iy0 = 1e9; let ix1 = -1; let iy1 = -1;
        let mx = 0; let my = 0; let mr = 0; let mg = 0; let mb = 0;
        let cn = 0; let cr = 0; let cg = 0; let cb = 0;
        for (let y = y0; y < y1; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            const c = px(x, y);
            if (Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]) > 36) {
              n += 1;
              if (x < ix0) ix0 = x;
              if (y < iy0) iy0 = y;
              if (x > ix1) ix1 = x;
              if (y > iy1) iy1 = y;
              mx += x; my += y; mr += c[0]; mg += c[1]; mb += c[2];
              if (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 100) { cn += 1; cr += c[0]; cg += c[1]; cb += c[2]; }
            }
          }
        }
        const ink = n === 0 ? { n: 0 } : {
          n,
          bbox: [Math.round(ix0 / sx), Math.round(iy0 / sy), Math.round((ix1 + 1) / sx), Math.round((iy1 + 1) / sy)],
          c: [Math.round((mx / n) / sx), Math.round((my / n) / sy)],
          mean: [Math.round(mr / n), Math.round(mg / n), Math.round(mb / n)],
          core: cn === 0 ? null : { n: cn, mean: [Math.round(cr / cn), Math.round(cg / cn), Math.round(cb / cn)] },
        };
        out[p.key] = {
          edge: edges,
          bg,
          ink,
          avg: [Math.round(sr / sn), Math.round(sg / sn), Math.round(sb / sn)],
          backing: [x1 - x0, y1 - y0],
        };
      }
      return { W, H, panels: out };
    };
    const t0 = Date.now();
    for (;;) {
      const ph = tick();
      if (ph !== null && lo <= ph && ph <= hi) {
        const g = grab();
        const ph2 = tick();
        if (ph2 !== null && lo <= ph2 && ph2 <= hi) return { phase: ph, phase2: ph2, ...g };
      }
      if (Date.now() - t0 > budgetMs) throw new Error(`phase-timeout: surface=${surface} period=${period} window=[${lo},${hi}]`);
      await new Promise((r) => requestAnimationFrame(() => r()));
    }
  }, { surface, period, lo, hi, list: panels, budgetMs: timeoutMs || 15000 });
}

// ------------------------------------------------------------------ verdicts
// Compare port ink (design px) against the device rect. Returns verdict +
// reason codes; the caller formats the VP line.

function vpJudgeRect(dev, got, o = {}) {
  const reasons = [];
  if (!got || got.tiny) return { verdict: 'KNOWN-DEFECT:vp-tiny-panel', reasons: ['tiny'] };
  const T = o.tol ?? TOL_EDGE;
  const { ink } = got;
  if (o.expectInk && (!ink || ink.n === 0)) {
    reasons.push('blank');
  } else if (o.expectEmpty && ink && ink.n > (o.emptyMax ?? 40)) {
    reasons.push(`inked:${ink.n}`);
  }
  if (ink && ink.n > 0 && o.contain !== false) {
    const [bx0, by0, bx1, by1] = ink.bbox;
    if (bx0 < dev.x - T || by0 < dev.y - T || bx1 > dev.x + dev.w + T || by1 > dev.y + dev.h + T) {
      reasons.push(`spill:${bx0},${by0},${bx1},${by1}`);
    }
    if (o.cover && ink.n < o.cover) reasons.push(`thin:${ink.n}`);
  }
  if (o.color && ink && ink.n > 0) {
    const bar = o.colorBar ?? TOL_TEXT_COLOR;
    // Text colour judges on the lit core (lum>100), not the fringe-inclusive
    // mean: anti-aliased edges darken the full mean (TXT measured lit px).
    const m = ink.core ? ink.core.mean : ink.mean;
    const d = [0, 1, 2].map((i) => Math.abs(m[i] - o.color[i]));
    if (d.some((v) => v > bar)) reasons.push(`color:${m.join(',')}!=${o.color.join(',')}`);
  }
  if (o.avg && got.avg) {
    const bar = o.avgBar ?? TOL_ART_COLOR;
    const d = [0, 1, 2].map((i) => Math.abs(got.avg[i] - o.avg[i]));
    if (d.some((v) => v > bar)) reasons.push(`avg:${got.avg.join(',')}!=${o.avg.join(',')}`);
  }
  return reasons.length === 0 ? { verdict: 'pass', reasons } : { verdict: `KNOWN-DEFECT:vp-${o.slug || 'parity'}`, reasons };
}

const vpInkShort = (s) => {
  if (!s || s.tiny) return 'tiny';
  if (!s.ink || s.ink.n === 0) return `edge=${s.edge.join('/')} ink=0 avg=${s.avg.join(',')}`;
  const core = s.ink.core ? ` core=${s.ink.core.n}~${s.ink.core.mean.join(',')}` : '';
  return `edge=${s.edge.join('/')} ink=${s.ink.n}@${s.ink.bbox.join(',')}~${s.ink.mean.join(',')}${core} avg=${s.avg.join(',')}`;
};

/** Max-ink union over repeated samples (for blink-phase art like the title
 *  touch prompt): returns per-key the sample with the most ink. */
async function samplePanelsMax(page, panels, tries = 4, gapMs = 500) {
  let best = null;
  for (let i = 0; i < tries; i += 1) {
    const cur = await samplePanels(page, panels);
    if (!best) {
      best = cur;
    } else {
      for (const p of panels) {
        const b = best.panels[p.key];
        const c = cur.panels[p.key];
        if (c && !c.tiny && (!b || b.tiny || (c.ink.n || 0) > (b.ink.n || 0))) best.panels[p.key] = c;
      }
    }
    if (i + 1 < tries) await page.waitForTimeout(gapMs);
  }
  return best;
}

/** Stand-in bar check (mainmenu-paint.js: fill #2a2a33 + 8px #4a4a55 left
 *  bar): mean colour of the left 8 design px vs the rest of the rect. */
async function standinBar(page, x, y, w, h) {
  return page.evaluate(([lx, ly, lw, lh]) => {
    const canvas = document.getElementById('game');
    const sx = canvas.width / 1280;
    const sy = canvas.height / 768;
    const x0 = Math.max(0, Math.floor(lx * sx));
    const y0 = Math.max(0, Math.floor(ly * sy));
    const x1 = Math.min(canvas.width, Math.ceil((lx + lw) * sx));
    const y1 = Math.min(canvas.height, Math.ceil((ly + lh) * sy));
    const xb = Math.min(x1, x0 + Math.max(1, Math.round(8 * sx)));
    const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const mean = (ax, bx) => {
      let r = 0; let g = 0; let b = 0; let n = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = ax; xx < bx; xx += 1) {
          const i = ((yy * canvas.width) + xx) * 4;
          r += img[i]; g += img[i + 1]; b += img[i + 2]; n += 1;
        }
      }
      return n === 0 ? [0, 0, 0] : [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
    };
    return { bar: mean(x0, xb), fill: mean(xb, x1), backing: [x1 - x0, y1 - y0] };
  }, [x, y, w, h]);
}

const vpBarShort = (s) => `bar=${s.bar.join(',')} fill=${s.fill.join(',')}`;
const vpIsStandin = (s) => {
  const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  return d(s.bar, [74, 74, 85]) <= 36 && d(s.fill, [42, 42, 51]) <= 36;
};
/** Fill-only check (no bar in the window): mean ≈ colour and ≠ wash. */
const vpIsFill = (s, color) => {
  const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  return d(s.fill, color) <= 36 && d(s.fill, [16, 16, 24]) > 36;
};

// --------------------------------------------------------------- navigation

/** Hub twin centres (design px; ANCHORED device twins — [p6-VPF] F1: the
 *  hub routes taps at the OnResize cascade output, so the lane taps there.
 *  option/episode/shop/event are unmoved (al=0x0); the rest rode the cascade
 *  (postbox (0,696,212,72), pointbuy (746,696,223,72), invite (212,696,202,72),
 *  theater (704,396,551,99), continue (1019,151,261,88)). */
const HUB = Object.freeze({
  option: { x: 58, y: 100 },
  episode: { x: 247, y: 340 },
  shop: { x: 250, y: 570 },
  theater: { x: 979, y: 445 },
  invite: { x: 313, y: 732 },
  postbox: { x: 106, y: 732 },
  pointbuy: { x: 857, y: 732 },
  continue: { x: 1149, y: 195 },
  event: { x: 60, y: 146 },
});

async function driveToHub(page, base, input) {
  await bootFresh(page, base, '');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    await tapScreenRateThrough(page, input);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 30000, 'hub mounts after Decision');
  }
  return s;
}

async function resyncHub(page, base, input) {
  return driveToHub(page, base, input);
}

function hubRestored(s) {
  return s.ds.rop6State === 'mainmenu' && (s.ds.rop6MainmenuScreen === '' || s.ds.rop6MainmenuScreen == null);
}

/** Production staged entry (MG/DP precedent): fresh engine save at block N,
 *  then title -> ScreenRate -> hub -> continue by REAL gestures. Blocks that
 *  auto-fire a chain (1010 -> hub 2000 -> 2006) land past N: pass the chain. */
async function enterStagedBlock(page, base, block, input = 'touch', expectBlocks = null) {
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async (N) => {
    const save = await import('/src/game/rop6/save.js');
    try { localStorage.clear(); } catch (e) { /* noop */ }
    const gs = save.createRoP6GameSwitch({});
    gs.setCurEpisodeIdx(0);
    const vmBlob = new TextEncoder().encode(JSON.stringify({ block: N, frame: 0, clear: [0, 0, 0] }));
    save.writeRoP6Save(localStorage, gs, vmBlob, Date.now(), {});
  }, block);
  await bootFresh(page, base, '');
  const r = await oracle(page);
  assert.ok((r.ds.rop6Resume || '').indexOf(`${block}:saved`) === 0, `staged save resumes at ${block} (rop6Resume=${r.ds.rop6Resume})`);
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    await tapScreenRateThrough(page, input);
    s = await oracle(page);
  }
  assert.equal(s.ds.rop6State, 'mainmenu', `hub reached (block ${block})`);
  await tapDesign(page, 1149, 195, input, 800); // [p6-VPF] F1: anchored continue twin (1019,151,261,88)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 30000, `play starts (block ${block})`);
  const want = expectBlocks || [String(block)];
  assert.ok(want.includes(String(s.ds.rop6Block)), `play runs staged block ${block} (on ${s.ds.rop6Block}, want ${want.join('/')})`);
  return s;
}

/** Drain text/popup/itempop waits by touch; verdict parks throw (never auto-won). */
async function drainFrontier(page, input, budgetMs = 150000) {
  let quiet = 0;
  let o = null;
  const t0 = Date.now();
  while (Date.now() - t0 < budgetMs) {
    o = await oracle(page);
    const w = (o.ds.rop6Waits || '').split(',').filter(Boolean);
    const pop = o.ds.rop6Popup || '';
    if (w.length === 0 && (!pop || pop === 'pending')) {
      quiet += 1;
      if (quiet >= 8) return o;
      await page.waitForTimeout(100);
      continue;
    }
    quiet = 0;
    const soft = async (p) => { try { await p; } catch { /* next poll decides */ } };
    if (pop && pop !== 'pending') {
      const ph = parseHits(o.ds.rop6PopupHits);
      const c = ph[0] ? centre(ph[0]) : { x: 640, y: 384 };
      await soft(tapDesign(page, c.x, c.y, input, 300));
    } else if (w.includes('choice')) {
      return o; // the caller samples the choice; answering is the caller's verb
    } else if (w.some((x) => ['text', 'printpopup', 'itempop'].includes(x))) {
      await soft(tapDesign(page, 640, 384, input, 200));
    } else if (w.some((x) => ['qte', 'minigame', 'talent'].includes(x))) {
      return o; // the caller samples the verdict surface; never played here
    } else {
      await page.waitForTimeout(100);
    }
  }
  throw new Error(`the frontier never settled (block=${o && o.ds.rop6Block} waits=${o && o.ds.rop6Waits})`);
}

// ------------------------------------------------------------------- case 1
// Phone walk A: title -> screenrate -> hub -> hub subscreens -> episode.

const rop6VpWalkPhone = {
  id: 'rop6-vp-walk-phone',
  title: 'VP: phone production walk — title, screenrate, hub, options/shop/postbox/cashshop, episode, coupon, sampled numerically',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'vp'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    // TITLE (form 33): logo + notice + touch-hint art spots.
    const s0 = await bootFresh(page, base, '');
    assert.equal(s0.shellDisplay, 'none', 'production: the debug shell is hidden');
    assert.equal(s0.ds.rop6State, 'title', 'boot settles on the title');
    const t33 = vpAnchored(33, ['m_sgGameLogo', 'm_sgTouchNotice', 'm_pnlNoticeArea', 'm_sgBottomCredit']);
    const st = await samplePanelsMax(page, [
      { key: 'logo', ...t33.m_sgGameLogo },
      { key: 'touch', ...t33.m_sgTouchNotice },
      { key: 'notice', ...t33.m_pnlNoticeArea },
      { key: 'credit', ...t33.m_sgBottomCredit },
    ]);
    // [p6-VPF] VPF3: the unphased touch panel is meaningless (a blink
    // trough reads blank) -- touch is judged ONLY by the phase-gated
    // tB/tD pair below (bright ink+bbox, trough, ratio, modal-black).
    const jt = [
      vpJudgeRect(t33.m_sgGameLogo, st.panels.logo, { expectInk: true, slug: 'title-logo' }),
    ];
    // [p6-VPF] VPF3 device numbers (blob decode, image set 463): credit =
    // text (132,88,83) 3200 px over the flat red bar (208,56,37) -> panel
    // avg (182,67,53) exact; logo art box [17,36,945,341]@(205,147)
    // (inner-box containment, loose: the vignette pollutes modal-ink, so
    // the shine rides the phase-gated diff-pair below, not the base bbox).
    const r33 = [];
    const near33 = (a, b, bar) => Math.abs(a - b) <= bar;
    const cAvg = st.panels.credit && st.panels.credit.avg;
    if (!cAvg || !near33(cAvg[0], 182, 20) || !near33(cAvg[1], 67, 20) || !near33(cAvg[2], 53, 20)) {
      r33.push(`credit-avg:${cAvg ? cAvg.join(',') : 'missing'}!=182,67,53`);
    }
    const lInk = st.panels.logo && st.panels.logo.ink;
    if (!lInk || !lInk.bbox || lInk.bbox[0] > 300 || lInk.bbox[1] > 250 || lInk.bbox[2] < 900 || lInk.bbox[3] < 400) {
      r33.push(`logo-box:${lInk && lInk.bbox ? lInk.bbox.join(',') : 'none'}`);
    }
    // [p6-VPF] VPF3: touch blink 30 cuts / 30 ticks (394:9, all t0),
    // global clock; amounts 100..10..50 (trough cuts 15-16). Text 463/5
    // (2916 px, 63%-alpha) over vignette-black: bright cuts 0-4
    // (100-76%) at the text box (535,513,728,540: x0/y0/y1 device-exact,
    // x1 728 (device opaque ends 738 -- the SAD>36 instrument clips the
    // dim 10 px tail, documented); trough cuts 12-18 (<=30%) ink < 80.
    // Backing bright bar is 40: the window catches cuts 0-4 (amounts
    // 100-76%, reads 80-126) plus +-1 tick slop, and a live run once
    // caught exactly 80 against a >80 bar (zero-margin flake). Trough
    // reads 0 always (threshold cliff below ~40%), so 40 keeps full
    // discriminating power (absent/pinned-dim text reads 0) with 2x
    // margin under the min catch. Bilinear downscale of dim text loses
    // SAD>36 mass (instrument loss). Modal stays black both phases
    // (static bg proof). Ratio kills pinned ports.
    const touchPans = [{ key: 'touch', ...t33.m_sgTouchNotice }];
    const tB = await samplePhasePanels(page, { surface: 'title', period: 30, lo: 0, hi: 4, panels: touchPans });
    const tD = await samplePhasePanels(page, { surface: 'title', period: 30, lo: 12, hi: 18, panels: touchPans });
    const tBn = tB.panels.touch.ink ? tB.panels.touch.ink.n : 0;
    const tDn = tD.panels.touch.ink ? tD.panels.touch.ink.n : 0;
    const tBb = tB.panels.touch.ink && tB.panels.touch.ink.n ? tB.panels.touch.ink.bbox : null;
    const tBbg = tB.panels.touch.bg; const tDbg = tD.panels.touch.bg;
    if (!(tBn > 40)) r33.push(`blink-n:${tBn}!>40@${tB.phase}`);
    else if (!tBb || !near33(tBb[0], 535, 6) || !near33(tBb[1], 513, 6) || !near33(tBb[2], 728, 6) || !near33(tBb[3], 540, 6)) {
      r33.push(`blink-bbox:${tBb ? tBb.join(',') : 'noink'}!=535,513,728,540`);
    }
    if (!(tBbg[0] === 0 && tBbg[1] === 0 && tBbg[2] === 0)) r33.push(`blink-bgB:${tBbg.join(',')}!black`);
    if (!(tDn < 80)) r33.push(`blink-trough:${tDn}!flat@${tD.phase}`);
    else if (!(tDbg[0] === 0 && tDbg[1] === 0 && tDbg[2] === 0)) r33.push(`blink-bgD:${tDbg.join(',')}!black`);
    if (!(tBn / Math.max(tDn, 1) > 3)) r33.push(`blink-ratio:${tBn}/${tDn}!>3`);
    // [p6-VPF] VPF3: logo shine 38 cuts / 134 ticks (394:19), global clock.
    // Shine 463/18 (163,163,163, 42632 px design) over body (63,39,36):
    // base cut 0 (ticks 0-59) has no shine; cuts 1-5 (ticks 60-71,
    // 60-100%) add core px + avg lift. The ink bbox is static-body-
    // dominated (identical both phases live), so it only pins position
    // (+-16); the shine itself is proven by core-diff > 5000 + avg lift.
    // Diff-pair cancels the static vignette/body.
    const shinePans = [{ key: 'shine', x: 275, y: 207, w: 720, h: 243 }];
    const sB = await samplePhasePanels(page, { surface: 'title', period: 134, lo: 5, hi: 55, panels: shinePans });
    const sS = await samplePhasePanels(page, { surface: 'title', period: 134, lo: 60, hi: 71, panels: shinePans });
    const sBcore = sB.panels.shine.ink && sB.panels.shine.ink.core ? sB.panels.shine.ink.core.n : 0;
    const sScore = sS.panels.shine.ink && sS.panels.shine.ink.core ? sS.panels.shine.ink.core.n : 0;
    const sBavg = sB.panels.shine.avg; const sSavg = sS.panels.shine.avg;
    const sSb = sS.panels.shine.ink && sS.panels.shine.ink.n ? sS.panels.shine.ink.bbox : null;
    if (!(sScore - sBcore > 5000)) r33.push(`shine-core:${sScore}-${sBcore}!>5000@${sS.phase}`);
    if (!((sSavg[0] - sBavg[0]) > 8 && (sSavg[1] - sBavg[1]) > 8 && (sSavg[2] - sBavg[2]) > 8)) {
      r33.push(`shine-avg:${sSavg.join(',')}-${sBavg.join(',')}!lift`);
    }
    if (!sSb || !near33(sSb[0], 282, 16) || !near33(sSb[1], 215, 16) || !near33(sSb[2], 988, 16) || !near33(sSb[3], 441, 16)) {
      r33.push(`shine-bbox:${sSb ? sSb.join(',') : 'noink'}!=282,215,988,441`);
    }
    const v33extra = r33.length === 0 ? null : `KNOWN-DEFECT:vp-title-vpf3:${r33.join('+')}`;
    const vt = v33extra || (jt.every((j) => j.verdict === 'pass') ? 'pass' : jt.find((j) => j.verdict !== 'pass').verdict);
    say(`VP 33 title: dev=${vpDevField(33, t33)} port=${st.W}x${st.H} logo[${vpInkShort(st.panels.logo)}] touchB[${vpInkShort(tB.panels.touch)}@${tB.phase}] touchD[${vpInkShort(tD.panels.touch)}@${tD.phase}] shineB[${vpInkShort(sB.panels.shine)}@${sB.phase}] shineS[${vpInkShort(sS.panels.shine)}@${sS.phase}] credit[${vpInkShort(st.panels.credit)}] verdict=${vt} | ${[...jt.map((j) => j.reasons.join('+')), ...r33].filter(Boolean).join(';') || `paint=${s0.ds.rop6Paint}`}`);
    await tapDesign(page, 640, 384, input, 700);
    // SCREENRATE (form 31, first-run leg).
    let s1 = await oracle(page);
    if (s1.ds.rop6State === 'screenrate') {
      const t31 = vpAnchored(31, ['m_sgScreenTypeBtn0_NoAct', 'm_sgScreenTypeBtn1_NoAct', 'm_sgDecisionBtn', 'm_pnlTitleText']);
      const s31 = await samplePanels(page, [
        { key: 'btn0', ...t31.m_sgScreenTypeBtn0_NoAct },
        { key: 'btn1', ...t31.m_sgScreenTypeBtn1_NoAct },
        { key: 'dec', ...t31.m_sgDecisionBtn },
        { key: 'title', ...t31.m_pnlTitleText },
      ]);
      const j31 = [
        vpJudgeRect(t31.m_sgScreenTypeBtn0_NoAct, s31.panels.btn0, { expectInk: true, slug: 'screenrate-btn0' }),
        vpJudgeRect(t31.m_sgScreenTypeBtn1_NoAct, s31.panels.btn1, { expectInk: true, slug: 'screenrate-btn1' }),
        vpJudgeRect(t31.m_sgDecisionBtn, s31.panels.dec, { expectInk: true, slug: 'screenrate-dec' }),
      ];
      const v31 = j31.every((j) => j.verdict === 'pass') ? 'pass' : j31.find((j) => j.verdict !== 'pass').verdict;
      say(`VP 31 screenrate: dev=${vpDevField(31, t31)} port=btn0[${vpInkShort(s31.panels.btn0)}] btn1[${vpInkShort(s31.panels.btn1)}] dec[${vpInkShort(s31.panels.dec)}] title[${vpInkShort(s31.panels.title)}] verdict=${v31} | ${j31.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || 'first-run art present'}`);
      await tapScreenRateThrough(page, input);
      s1 = await oracle(page);
    } else {
      say('VP 31 screenrate: dev=- port=- verdict=KNOWN-DEFECT:vp-screenrate-not-firstrun | decision stored, no first-run paint to sample');
    }
    assert.equal(s1.ds.rop6State, 'mainmenu', 'Decision reaches the hub');
    // HUB (form 25): the device ANCHORS the bottom strip + right column
    // (OnResize = base cflUiForm::OnResize @0x243f9c in _ZTV8MainMenu @0x9e2dd8
    // slot +0x9c = 0x243f9d, read this round); the port routes/draws at
    // AUTHORED rects (mainmenu.js ROP6_MAINMENU_BUTTONS). Sample both.
    await poll(page, async () => {
      const o = await oracle(page);
      return /^hub:/.test(o.ds.rop6Mainmenu || '') ? { ok: true, value: o } : { ok: false, detail: `hub=${o.ds.rop6Mainmenu}` };
    }, 60000, 'the hub mounts');
    const t25 = vpAnchored(25, ['m_pnlTouch_PostBoxBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_EpisodeSelectBtn', 'm_sgBottomBG']);
    const sh = await samplePanels(page, [
      { key: 'postboxDev', ...t25.m_pnlTouch_PostBoxBtn },
      { key: 'episode', ...t25.m_pnlTouch_EpisodeSelectBtn },
      { key: 'bottomBG', ...t25.m_sgBottomBG },
    ]);
    // The port paints stand-ins at folded-AUTHORED sprite rects (byName):
    // postbox sprite (10,-45,208,69) shows only a top sliver (the window
    // x124+ dodges the option stand-in at (0,0,116,116)); the device puts
    // the button at anchored (10,699,208,69).
    const pbSliver = await standinBar(page, 124, 0, 84, 24);
    const pbDevBar = await standinBar(page, 10, 699, 208, 69);
    const pbStandinTop = vpIsFill(pbSliver, [42, 42, 51]);
    const pbStandinDev = vpIsStandin(pbDevBar);
    const hubPaint = (await oracle(page)).ds.rop6MainmenuPaint || '-';
    const hubReasons = [];
    if (!pbStandinDev && pbStandinTop) hubReasons.push('postbox-standin-at-authored-sliver-not-anchored');
    else if (!pbStandinDev && !pbStandinTop) hubReasons.push('postbox-standin-missing-both');
    // Remnant check: given the authored layout nothing paints at the device
    // button rect, so it must be wash (16,16,24). Non-wash proves
    // previous-frame remnants (the clear under-covers on scaled profiles).
    const washD = (c) => Math.abs(c[0] - 16) + Math.abs(c[1] - 16) + Math.abs(c[2] - 24);
    const remnant = pbStandinTop && washD(pbDevBar.fill) > 36;
    if (remnant) hubReasons.push('remnant-nonwash-at-device-button');
    const jh = [
      vpJudgeRect(t25.m_pnlTouch_EpisodeSelectBtn, sh.panels.episode, { expectInk: true, slug: 'hub-episode' }),
    ];
    const vh = remnant ? 'KNOWN-DEFECT:vp-hub-remnant' : (hubReasons.length > 0 ? 'KNOWN-DEFECT:vp-hub-authored-layout' : (jh[0].verdict === 'pass' ? 'pass' : jh[0].verdict));
    say(`VP 25 hub: dev=${vpDevField(25, t25)} port=paint[${hubPaint}] sliver[${vpBarShort(pbSliver)}] devbtn[${vpBarShort(pbDevBar)}] postboxDev[${vpInkShort(sh.panels.postboxDev)}] episode[${vpInkShort(sh.panels.episode)}] bottomBG[${vpInkShort(sh.panels.bottomBG)}] verdict=${vh} | ${[...hubReasons, ...jh.map((j) => j.reasons.join('+'))].filter(Boolean).join(';') || (await oracle(page)).ds.rop6Mainmenu}`);
    // Hub subscreens by production touch (SW pattern): options, shop, postbox, cashshop.
    const shopCloseR = vpAnchored(30, ['m_pnlTouch_CloseBtn']).m_pnlTouch_CloseBtn;
    const cashCloseR = vpAnchored(26, ['m_pnlTouch_CloseBtn']).m_pnlTouch_CloseBtn;
    const postCloseR = vpAnchored(27, ['m_pnlTouch_CloseBtn']).m_pnlTouch_CloseBtn;
    const closes = {
      shop: { x: shopCloseR.x + (shopCloseR.w >> 1), y: shopCloseR.y + (shopCloseR.h >> 1) },
      cashshop: { x: cashCloseR.x + (cashCloseR.w >> 1), y: cashCloseR.y + (cashCloseR.h >> 1) },
      postbox: { x: postCloseR.x + (postCloseR.w >> 1), y: postCloseR.y + (postCloseR.h >> 1) },
      options: { x: 64, y: 53 },
    };
    const openSub = async (key, isOpen, describe) => {
      let s = await oracle(page);
      if (!hubRestored(s)) s = await resyncHub(page, base, input);
      assert.ok(hubRestored(await oracle(page)), `resync reaches the hub before ${key}`);
      await tapDesign(page, HUB[key].x, HUB[key].y, input, 700);
      const s1 = await oracle(page);
      if (!isOpen(s1)) {
        say(`VP ?? ${describe}: dev=- port=- verdict=KNOWN-DEFECT:vp-${key}-unopenable | screen=${s1.ds.rop6MainmenuScreen || '-'} hit=${s1.ds.rop6MainmenuHit || '-'}`);
        return null;
      }
      return s1;
    };
    const closeSub = async (key) => {
      await tapDesign(page, closes[key].x, closes[key].y, input, 500);
      const sb = await oracle(page);
      if (!hubRestored(sb)) await resyncHub(page, base, input);
      return hubRestored(await oracle(page));
    };
    // OPTIONS (form 22).
    if (await openSub('option', (s) => (s.ds.rop6MainmenuScreen || '').indexOf('options') === 0, 'options(hub)')) {
      const t22 = vpAnchored(22, ['m_sgTabBtn0_Act', 'm_pnlGameOp_List0_Title', 'm_sgCancelBtn', 'm_pnlGameOp_List0_CenterText']);
      const s22 = await samplePanels(page, [
        { key: 'tab0', ...t22.m_sgTabBtn0_Act },
        { key: 'title0', ...t22.m_pnlGameOp_List0_Title },
        { key: 'cancel', ...t22.m_sgCancelBtn },
        { key: 'center0', ...t22.m_pnlGameOp_List0_CenterText },
      ]);
      const j22 = [
        vpJudgeRect(t22.m_sgTabBtn0_Act, s22.panels.tab0, { expectInk: true, slug: 'options-tab' }),
        vpJudgeRect(t22.m_pnlGameOp_List0_Title, s22.panels.title0, { expectInk: true, slug: 'options-title' }),
      ];
      const v22 = j22.every((j) => j.verdict === 'pass') ? 'pass' : j22.find((j) => j.verdict !== 'pass').verdict;
      const back = await closeSub('options');
      say(`VP 22 options: dev=${vpDevField(22, t22)} port=tab0[${vpInkShort(s22.panels.tab0)}] title0[${vpInkShort(s22.panels.title0)}] cancel[${vpInkShort(s22.panels.cancel)}] center0[${vpInkShort(s22.panels.center0)}] back=${back ? 'y' : 'n'} verdict=${v22} | ${j22.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || 'hub options sampled'}`);
    }
    // SHOP (form 30).
    if (await openSub('shop', (s) => (s.ds.rop6MainmenuScreen || '').indexOf('shop:') === 0, 'shop')) {
      const t30 = vpAnchored(30, ['m_sgSlot2_BG', 'm_sgBuyBtn', 'm_pnlTopGuideText', 'm_pnlTouch_CloseBtn']);
      const s30 = await samplePanels(page, [
        { key: 'slot2', ...t30.m_sgSlot2_BG },
        { key: 'buy', ...t30.m_sgBuyBtn },
        { key: 'guide', ...t30.m_pnlTopGuideText },
      ]);
      const j30 = [
        vpJudgeRect(t30.m_sgSlot2_BG, s30.panels.slot2, { expectInk: true, slug: 'shop-slot' }),
        vpJudgeRect(t30.m_sgBuyBtn, s30.panels.buy, { expectInk: true, slug: 'shop-buy' }),
      ];
      const v30 = j30.every((j) => j.verdict === 'pass') ? 'pass' : j30.find((j) => j.verdict !== 'pass').verdict;
      const back = await closeSub('shop');
      say(`VP 30 shop: dev=${vpDevField(30, t30)} port=slot2[${vpInkShort(s30.panels.slot2)}] buy[${vpInkShort(s30.panels.buy)}] guide[${vpInkShort(s30.panels.guide)}] back=${back ? 'y' : 'n'} verdict=${v30} | ${j30.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || 'hub shop sampled'}`);
    }
    // POSTBOX (form 27).
    if (await openSub('postbox', (s) => (s.ds.rop6MainmenuScreen || '').indexOf('postbox') === 0, 'postbox')) {
      const t27 = vpAnchored(27, ['m_pnlListArea', 'm_sgReceiveAllBtn', 'm_pnlEmptyTextArea', 'm_pnlTouch_CloseBtn']);
      const s27 = await samplePanels(page, [
        { key: 'list', ...t27.m_pnlListArea },
        { key: 'recvAll', ...t27.m_sgReceiveAllBtn },
        { key: 'empty', ...t27.m_pnlEmptyTextArea },
      ]);
      const j27 = vpJudgeRect(t27.m_sgReceiveAllBtn, s27.panels.recvAll, { expectInk: true, slug: 'postbox-recvall' });
      const v27 = j27.verdict;
      const back = await closeSub('postbox');
      say(`VP 27 postbox: dev=${vpDevField(27, t27)} port=list[${vpInkShort(s27.panels.list)}] recvAll[${vpInkShort(s27.panels.recvAll)}] empty[${vpInkShort(s27.panels.empty)}] back=${back ? 'y' : 'n'} verdict=${v27} | ${j27.reasons.join('+') || 'hub postbox sampled (T38 count 0)'}`);
    }
    // CASHSHOP (form 26).
    if (await openSub('pointbuy', (s) => (s.ds.rop6MainmenuScreen || '').indexOf('cashshop') === 0, 'cashshop')) {
      const t26 = vpAnchored(26, ['m_sgSlot2_BuyBtn', 'm_pnlSlot2_NameText', 'm_pnlTouch_CloseBtn']);
      const s26 = await samplePanels(page, [
        { key: 'buy2', ...t26.m_sgSlot2_BuyBtn },
        { key: 'name2', ...t26.m_pnlSlot2_NameText },
      ]);
      const j26 = vpJudgeRect(t26.m_sgSlot2_BuyBtn, s26.panels.buy2, { expectInk: true, slug: 'cashshop-buy' });
      const v26 = j26.verdict;
      const back = await closeSub('cashshop');
      say(`VP 26 cashshop: dev=${vpDevField(26, t26)} port=buy2[${vpInkShort(s26.panels.buy2)}] name2[${vpInkShort(s26.panels.name2)}] back=${back ? 'y' : 'n'} verdict=${v26} | ${j26.reasons.join('+') || 'hub cashshop sampled'}`);
    }
    // EPISODE (form 28, fresh: empty list, no arrows/tabs) + coupon (form 37).
    {
      let s = await oracle(page);
      if (!hubRestored(s)) s = await resyncHub(page, base, input);
      await tapDesign(page, HUB.episode.x, HUB.episode.y, input, 700);
      const se = await poll(page, async () => {
        const v = await oracle(page);
        const ok = v.ds.rop6State === 'episode' && v.ds.rop6EpisodeReady === 'forms:28,25';
        return ok ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} ready=${v.ds.rop6EpisodeReady}` };
      }, 30000, 'the episode screen is up');
      const t28 = vpAnchored(28, ['m_pnlMissionListArea', 'm_pnlTitleArea', 'm_pnlTouch_MissionList_Close']);
      const s28 = await samplePanels(page, [
        { key: 'list', ...t28.m_pnlMissionListArea },
        { key: 'title', ...t28.m_pnlTitleArea },
      ]);
      const j28 = vpJudgeRect(t28.m_pnlMissionListArea, s28.panels.list, { contain: true, slug: 'episode-list' });
      void se;
      say(`VP 28 episode: dev=${vpDevField(28, t28)} port=list[${vpInkShort(s28.panels.list)}] title[${vpInkShort(s28.panels.title)}] verdict=${j28.verdict} | ${j28.reasons.join('+') || `fresh list ${(await oracle(page)).ds.rop6EpisodeTabs || ''}`}`);
      // Coupon form 37 via the AddBtn (port-authored (107,350); EP1 F5).
      await poll(page, async () => {
        const v = await oracle(page);
        if (v.ds.rop6Coupon === 'recommend:shown') return { ok: true, value: v };
        await tapDesign(page, 107, 350, input, 500);
        return { ok: false, detail: `coupon=${v.ds.rop6Coupon}` };
      }, 30000, 'the coupon AddBtn opens form 37');
      const t37 = vpAnchored(37, ['m_sgFormSkin', 'm_pnlTitleTextArea', 'm_sgSendToServer_Act', 'm_pnlTouch_CloseBtn']);
      const s37 = await samplePanels(page, [
        { key: 'skin', ...t37.m_sgFormSkin },
        { key: 'title', ...t37.m_pnlTitleTextArea },
        { key: 'send', ...t37.m_sgSendToServer_Act },
      ]);
      const j37 = [
        vpJudgeRect(t37.m_sgFormSkin, s37.panels.skin, { expectInk: true, slug: 'coupon-skin' }),
        vpJudgeRect(t37.m_pnlTitleTextArea, s37.panels.title, { expectInk: true, slug: 'coupon-title' }),
      ];
      const j37v = j37.every((j) => j.verdict === 'pass') ? { verdict: 'pass', reasons: [] } : j37.find((j) => j.verdict !== 'pass');
      await tapDesign(page, 178, 131, input, 500);
      const closed = await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6Coupon === 'closed:close-twin' ? { ok: true, value: v } : { ok: false, detail: `coupon=${v.ds.rop6Coupon}` };
      }, 30000, 'form 37 closed');
      void closed;
      say(`VP 37 coupon: dev=${vpDevField(37, t37)} port=skin[${vpInkShort(s37.panels.skin)}] title[${vpInkShort(s37.panels.title)}] send[${vpInkShort(s37.panels.send)}] back=y verdict=${j37v.verdict} | ${j37v.reasons.join('+') || 'form 37 sampled'}`);
    }
    // EVENT POPUP (form 41) via the hub event twin.
    {
      let s = await oracle(page);
      if (!hubRestored(s)) s = await resyncHub(page, base, input);
      await tapDesign(page, HUB.event.x, HUB.event.y, input, 700);
      const se = await oracle(page);
      if ((se.ds.rop6MainmenuScreen || '').indexOf('event') !== 0) {
        say(`VP 41 eventpopup: dev=m_sgFormSkin@73,14,1118,730#124(form41) port=- verdict=KNOWN-DEFECT:vp-event-gated | twin hidden fresh (gate eventCount=0 offline, mainmenu.js:187; SW G2 owns the gate; screen=${se.ds.rop6MainmenuScreen || '-'} hit=${se.ds.rop6MainmenuHit || '-'})`);
      } else {
        const t41 = vpAnchored(41, ['m_sgFormSkin', 'm_pnlTitleArea', 'm_pnlTouch_CloseBtn']);
        const s41 = await samplePanels(page, [
          { key: 'skin', ...t41.m_sgFormSkin },
          { key: 'title', ...t41.m_pnlTitleArea },
        ]);
        const j41 = vpJudgeRect(t41.m_sgFormSkin, s41.panels.skin, { expectInk: true, slug: 'event-skin' });
        const cc = t41.m_pnlTouch_CloseBtn;
        await tapDesign(page, cc.x + (cc.w >> 1), cc.y + (cc.h >> 1), input, 500);
        const sb = await oracle(page);
        const back = hubRestored(sb);
        if (!back) await resyncHub(page, base, input);
        say(`VP 41 eventpopup: dev=${vpDevField(41, t41)} port=skin[${vpInkShort(s41.panels.skin)}] title[${vpInkShort(s41.panels.title)}] back=${back ? 'y' : 'n'} verdict=${j41.verdict} | ${j41.reasons.join('+') || 'hub event sampled'}`);
      }
    }
    // System/server-fed forms: named, never silent.
    say('VP 24 charpop: dev=cBaseFormCharPop(ID24) port=- verdict=KNOWN-DEFECT:vp-charpop-never | nothing constructs it (forms.js: no dynsym class, no CreateForm/ShowForm; vptr 0x92c340 has no code hit) — device-exact absent');
    say('VP 32 cpa: dev=cBaseFormCPAMenu(ID32) port=- verdict=KNOWN-DEFECT:vp-cpa-serverfed | ad/CPI lane (CPAMenu::Create @0x1583dd); REFUSED: server-fed');
    say('VP 34 accountload: dev=cBaseFormAccountLoad(ID34) port=- verdict=KNOWN-DEFECT:vp-accountload-serverfed | ServerData::LoadNetData + StartNetwork; REFUSED: server-fed');
    say('VP 35 voicedownload: dev=cBaseFormVoiceDownload(ID35) port=- verdict=KNOWN-DEFECT:vp-voicedownload-unreached | voice-download popup callbacks; unreachable offline (audio staged, gate 0)');
    say('VP 38 drapout: dev=cBaseFormDrapOut(ID38) port=- verdict=KNOWN-DEFECT:vp-drapout-serverfed | account-withdrawal confirm (StartNetwork); REFUSED: server-fed');
    say('VP 39 accountregister: dev=cBaseFormAccountRegister(ID39) port=- verdict=KNOWN-DEFECT:vp-accountregister-serverfed | Post-purchase register (StartNetwork); REFUSED: server-fed');
    assert.deepEqual(errs, [], 'no page errors on the walk path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-walk-phone'] }, lines };
  },
};

// ------------------------------------------------------------------- case 2
// Phone in-game: New Game talk/tag/banner/HUD/menu/modes/backlog + staged choice.

const rop6VpIngamePhone = {
  id: 'rop6-vp-ingame-phone',
  title: 'VP: phone in-game — talk window + name tag, banner, HUD, in-game menu + modes, backlog, staged choice, sampled numerically',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'vp'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input);
    await tapDesign(page, HUB.episode.x, HUB.episode.y, input, 700);
    await tapDesign(page, 74, 20, input, 900);
    let s = await oracle(page);
    assert.equal(s.ds.rop6State, 'play', 'entry-new enters play by touch');
    // TALK (form 2): first text wait = line 1, palette colour 7 (#bdbbac).
    let talk = null;
    for (let i = 0; i < 30; i += 1) {
      const w = await oracle(page);
      if ((w.ds.rop6Waits || '').indexOf('text') >= 0) { talk = w; break; }
      await tapDesign(page, 640, 384, input, 250);
    }
    if (!talk) {
      say('VP 2 talk: dev=- port=- verdict=KNOWN-DEFECT:vp-talk-no-wait | no text wait in 30 taps');
    } else {
      const t2 = vpAnchored(2, ['_pnlText', '_pnlNameTag', '_sgTalkBack', '_sgNameTag']);
      const s2 = await samplePanels(page, [
        { key: 'text', ...t2._pnlText },
        { key: 'tag', ...t2._pnlNameTag },
        { key: 'back', ...t2._sgTalkBack },
      ]);
      const line1 = (talk.ds.rop6Text || '').indexOf('7') === 0;
      // Text colour is TXT-owned (palette-exact on desktop, TXT1 S4); the
      // panel texture pollutes rect means here, so VP judges geometry only.
      const j2 = [
        vpJudgeRect(t2._pnlText, s2.panels.text, { expectInk: true, slug: 'talk-text' }),
        vpJudgeRect(t2._sgTalkBack, s2.panels.back, { expectInk: true, slug: 'talk-back' }),
      ];
      const v2 = j2.every((j) => j.verdict === 'pass') ? 'pass' : j2.find((j) => j.verdict !== 'pass').verdict;
      say(`VP 2 talk: dev=${vpDevField(2, t2)} port=text[${vpInkShort(s2.panels.text)}] tag[${vpInkShort(s2.panels.tag)}] back[${vpInkShort(s2.panels.back)}] verdict=${v2} | ${j2.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || `text=${String(talk.ds.rop6Text || '').length}ch line1=${line1 ? 'y' : 'n'}`}`);
      // Backlog (form 29) via the talk cell, then close.
      let t1 = await oracle(page);
      for (let i = 0; i < 14 && (!t1.ds.rop6TalkHits || t1.ds.rop6TalkHits === 'none'); i += 1) {
        await tapDesign(page, 640, 384, input, 300);
        t1 = await oracle(page);
      }
      // [p6-J2] the poll-loop taps can park the game in the window-hidden
      // op121 pause (block 21002 hides the window between lines, then waits;
      // the twins dataset is stale-published from the last talk tap), so a
      // twin tap then routes to delay/advance, never backlog. Mirror the PP
      // cells case: wait for the text wait and re-read the twins first.
      let bl = parseHits(t1.ds.rop6TalkHits || '').find((c) => /backlog/i.test(c.name));
      try {
        await poll(page, async () => {
          const w = await oracle(page);
          return (w.ds.rop6Waits || '').indexOf('text') >= 0 ? { ok: true, value: w } : { ok: false, detail: `waits=${w.ds.rop6Waits || ''}` };
        }, 20000, 'the talk window is up (text wait) before the backlog twin tap');
        t1 = await oracle(page);
        bl = parseHits(t1.ds.rop6TalkHits || '').find((c) => /backlog/i.test(c.name)) || bl;
      } catch { /* sample anyway: the open assert below decides */ }
      if (bl) {
        await tapDesign(page, bl.x + (bl.w >> 1), bl.y + (bl.h >> 1), input, 450);
        const c1 = await oracle(page);
        if ((c1.ds.rop6Backlog || '').indexOf('open:') === 0) {
          const t29 = vpAnchored(29, ['m_pnlContentsArea', 'm_sgCloseBtn', 'm_sgLeftFrame']);
          const s29 = await samplePanels(page, [
            { key: 'contents', ...t29.m_pnlContentsArea },
            { key: 'close', ...t29.m_sgCloseBtn },
            // closeBadge: 395/7 art (91,14)+(10,10,59,37) -> (653,729,50,28).
            { key: 'closeBadge', x: 653, y: 729, w: 50, h: 28 },
          ]);
          const j29 = [
            vpJudgeRect(t29.m_pnlContentsArea, s29.panels.contents, { expectInk: true, slug: 'backlog-contents' }),
            vpJudgeRect(t29.m_sgCloseBtn, s29.panels.close, { expectInk: true, slug: 'backlog-close' }),
          ];
          // [p6-VPF] VPF3: close = true-alpha composite (54.0,52.2,43.2)
          // (face 395/6 + badge 395/7 over the opaque dark parent -- the
          // 31% transparent area shows STATIC black, proven by 60 rock-
          // steady live samples, not the moving field). Bar +-6 (holds
          // under the VPF4 identity-fx revert: identity composite
          // (53.2,51.3,41.8), live (52,50,41)).
          // [p6-VPF] VPF4: badge = IDENTITY-FX composite (83.0,80.0,65.0)
          // +-6, AVG-ONLY. The link-fx revert (THEATER @0x24cba8 bpl:
          // bit4-set amount inert) turns the 18-cut close loop
          // (face+badge+glow-face, amounts 1-10) into a 100% re-paint of
          // the 68.7%-opaque face OVER the badge: the badge buries below
          // SAD>36 (ink 0 live; the VPF3 bbox/n geometry is unmeasurable,
          // dropped -- not loosened: the +-6 mean pins the reverted
          // behavior and fails the VPF3-rule render (91,89,79) on all
          // three channels). The burial vs the device (whose +0x5c mode
          // 0x400 glow is unidentified but surely badge-preserving) stays
          // OPEN, noted on the line.
          const r29 = [];
          const clAvg = s29.panels.close && s29.panels.close.avg;
          if (!clAvg || Math.abs(clAvg[0] - 54) > 6 || Math.abs(clAvg[1] - 52) > 6 || Math.abs(clAvg[2] - 43) > 6) {
            r29.push(`close-avg:${clAvg ? clAvg.join(',') : 'missing'}!=54,52,43`);
          }
          const cb = s29.panels.closeBadge;
          if (!cb || cb.tiny || !cb.avg || Math.abs(cb.avg[0] - 83) > 6 || Math.abs(cb.avg[1] - 80) > 6 || Math.abs(cb.avg[2] - 65) > 6) {
            r29.push(`closeBadge-avg:${cb && cb.avg ? cb.avg.join(',') : 'missing'}!=83,80,65`);
          }
          // [p6-VPF] VPF3: frame loops 40 cuts / 89 ticks (326:0, duration+1
          // semantics -- the 60-sample sweep peaks 86 ticks apart). The
          // device BLENDS image alpha (overlay 395/1 is 28%-alpha black,
          // NOT opaque): cut-0 composite (162.2,44.0,29.7) +-5 (local
          // 0-10); apex cut 20 (overlay x60%, details x40%) composite
          // (184.2,49.4,33.1) +-6 (local 47-52 = cuts 19-21). Both
          // endpoints pinned -- a pinned port fails both. The fade is
          // linear (~1.1/cut), so single-cut slips are below the bars
          // (documented, not hidden).
          const frPans = [
            { key: 'frame', ...t29.m_sgLeftFrame },
            { key: 'close', ...t29.m_sgCloseBtn },
          ];
          const fr0 = await samplePhasePanels(page, { surface: 'backlog', period: 89, lo: 0, hi: 10, panels: frPans });
          const frM = await samplePhasePanels(page, { surface: 'backlog', period: 89, lo: 47, hi: 52, panels: frPans });
          const fr0Avg = fr0.panels.frame.avg; const frMAvg = frM.panels.frame.avg;
          if (!fr0Avg || Math.abs(fr0Avg[0] - 162) > 5 || Math.abs(fr0Avg[1] - 44) > 5 || Math.abs(fr0Avg[2] - 30) > 5) {
            r29.push(`frame-cut0:${fr0Avg ? fr0Avg.join(',') : 'missing'}!=162,44,30@${fr0.phase}`);
          }
          if (!frMAvg || Math.abs(frMAvg[0] - 184) > 6 || Math.abs(frMAvg[1] - 49) > 6 || Math.abs(frMAvg[2] - 33) > 6) {
            r29.push(`frame-apex:${frMAvg ? frMAvg.join(',') : 'missing'}!=184,49,33@${frM.phase}`);
          }
          // close steady-proof (free: close re-sampled at both phases).
          const cl0 = fr0.panels.close.avg; const clM = frM.panels.close.avg;
          if (!cl0 || !clM || Math.abs(cl0[0] - clM[0]) > 2 || Math.abs(cl0[1] - clM[1]) > 2 || Math.abs(cl0[2] - clM[2]) > 2) {
            r29.push(`close-steady:${cl0 ? cl0.join(',') : 'missing'}!=${clM ? clM.join(',') : 'missing'}`);
          }
          const j29v = r29.length > 0
            ? { verdict: 'KNOWN-DEFECT:vp-backlog-vpf3', reasons: r29 }
            : (j29.every((j) => j.verdict === 'pass') ? { verdict: 'pass', reasons: [] } : j29.find((j) => j.verdict !== 'pass'));
          await tapDesign(page, 482 + (393 >> 1), 703 + (65 >> 1), input, 450);
          const c2 = await oracle(page);
          const closed = (c2.ds.rop6Backlog || '') === 'closed';
          say(`VP 29 backlog: dev=${vpDevField(29, t29)} port=contents[${vpInkShort(s29.panels.contents)}] close[${vpInkShort(s29.panels.close)}] closeBadge[${vpInkShort(s29.panels.closeBadge)}] frame0[${vpInkShort(fr0.panels.frame)}@${fr0.phase}] frameM[${vpInkShort(frM.panels.frame)}@${frM.phase}] back=${closed ? 'y' : 'n'} verdict=${j29v.verdict} | ${j29v.reasons.join('+') || 'backlog sampled'};close-glow-identityfx(+0x5c-open,badge-buried)`);
        } else {
          say(`VP 29 backlog: dev=- port=- verdict=KNOWN-DEFECT:vp-backlog-unopenable | backlog=${c1.ds.rop6Backlog || '-'}`);
        }
      } else {
        say('VP 29 backlog: dev=- port=- verdict=KNOWN-DEFECT:vp-backlog-no-twin | no backlog twin on this path');
      }
    }
    // Opportunistic: banner (form 6) while walking text.
    let banner = null;
    for (let i = 0; i < 60 && !banner; i += 1) {
      const w = await oracle(page);
      if (w.ds.rop6Banner) { banner = w; break; }
      const waits = w.ds.rop6Waits || '';
      if (waits.indexOf('text') >= 0) await tapDesign(page, 640, 384, input, 150);
      else if (waits === '') break;
      else await tapDesign(page, 640, 384, input, 250);
    }
    if (banner) {
      const t6 = vpAnchored(6, ['_sgMissionBack', '_pnlMissionName', '_pnlMapName']);
      const s6 = await samplePanels(page, [
        { key: 'back', ...t6._sgMissionBack },
        { key: 'mission', ...t6._pnlMissionName },
        { key: 'map', ...t6._pnlMapName },
      ]);
      const j6 = vpJudgeRect(t6._sgMissionBack, s6.panels.back, { expectInk: true, slug: 'banner-back' });
      say(`VP 6 banner: dev=${vpDevField(6, t6)} port=back[${vpInkShort(s6.panels.back)}] mission[${vpInkShort(s6.panels.mission)}] map[${vpInkShort(s6.panels.map)}] verdict=${j6.verdict} | ${j6.reasons.join('+') || String(banner.ds.rop6Banner).slice(0, 40)}`);
    } else {
      say('VP 6 banner: dev=- port=- verdict=KNOWN-DEFECT:vp-banner-unseen | no rop6Banner in 60 taps');
    }
    // FRONTIER: HUD (form 1) twins.
    let sF = await oracle(page);
    for (let i = 0; i < 40 && (sF.ds.rop6Waits || '') !== ''; i += 1) {
      await tapDesign(page, 640, 384, input, 200);
      sF = await oracle(page);
    }
    {
      const t1 = vpAnchored(1, ['_pnlTMenuBut', '_pnlTTalk', '_pnlTimer', '_pnlTItemBut']);
      const s1h = await samplePanels(page, [
        { key: 'menu', ...t1._pnlTMenuBut },
        { key: 'talk', ...t1._pnlTTalk },
        { key: 'timer', ...t1._pnlTimer },
      ]);
      const hud = parseHits(sF.ds.rop6HudHits || '');
      const j1 = vpJudgeRect(t1._pnlTMenuBut, s1h.panels.menu, { expectInk: true, slug: 'hud-menu' });
      say(`VP 1 hud: dev=${vpDevField(1, t1)} port=menu[${vpInkShort(s1h.panels.menu)}] talk[${vpInkShort(s1h.panels.talk)}] timer[${vpInkShort(s1h.panels.timer)}] verdict=${j1.verdict} | ${j1.reasons.join('+') || `twins=${hud.map((h) => `${h.name}@${h.x},${h.y},${h.w},${h.h}`).join(' ') || 'none'}`}`);
    }
    // IN-GAME MENU (form 17): device row art vs port rows + modes 18-22.
    let menuOpen = false;
    for (let i = 0; i < 6 && !menuOpen; i += 1) {
      const w = await oracle(page);
      const hd = parseHits(w.ds.rop6HudHits || '');
      const mn = hd.find((x) => /menu/i.test(x.name)) || hd[0];
      if (mn && mn.w > 0) await tapDesign(page, mn.x + (mn.w >> 1), mn.y + (mn.h >> 1), input, 350);
      else await tapDesign(page, 60, 60, input, 350);
      const w2 = await oracle(page);
      if ((w2.ds.rop6MenuScreen || '').indexOf('open:') === 0) menuOpen = true;
    }
    if (!menuOpen) {
      say('VP 17 ingame-menu: dev=- port=- verdict=KNOWN-DEFECT:vp-menu-unopenable | HUD menu twin never opened');
    } else {
      // [p6-VPF] F2: rows at the ANCHORED device rects with real art — wait
      // for the art lane, then judge geometry + containment + faces + badge.
      await poll(page, async () => {
        const v = await oracle(page);
        return v.ds.rop6MenuArt === 'ready' ? { ok: true, value: v } : { ok: false, detail: `menuArt=${v.ds.rop6MenuArt || '-'}` };
      }, 60000, 'menu row art ready');
      // [p6-VPF] VPF3: healed-gate past ready (rows fade in over ~1.2 s
      // with a LONG plateau at the transient (face0 87): two equal reads
      // alone exit early ON the plateau. Gate on healed (R>=100, inside
      // the verdict bar, so the gate cannot weaken the verdict) AND
      // equal-twice 500 ms apart. Timeout -> steady-timeout reason (a
      // stuck fade is a port bug), never a throw.
      await page.waitForTimeout(500);
      let steadyFace = null;
      let steadyOk = false;
      try {
        await poll(page, async () => {
          const v = await oracle(page);
          if (v.ds.rop6MenuArt !== 'ready') return { ok: false, detail: `menuArt=${v.ds.rop6MenuArt || '-'}` };
          const probe = await samplePanels(page, [{ key: 'face0', x: 5, y: 116, w: 116, h: 112 }]);
          const a = probe.panels.face0 && probe.panels.face0.avg;
          if (!a) return { ok: false, detail: 'face0-unread' };
          const healed = a[0] >= 100;
          const same = steadyFace && Math.abs(a[0] - steadyFace[0]) <= 1 && Math.abs(a[1] - steadyFace[1]) <= 1 && Math.abs(a[2] - steadyFace[2]) <= 1;
          if (healed && same) return { ok: true, value: a };
          steadyFace = a;
          await page.waitForTimeout(500);
          return { ok: false, detail: `settling:${a.join(',')}` };
        }, 20000, 'menu rows steady');
        steadyOk = true;
      } catch (e) {
        steadyFace = steadyFace || [0, 0, 0];
      }
      const steadyTimeout = !steadyOk;
      const t17 = vpAnchored(17, ['m_pnlTouch_MissionBtn', 'm_pnlTouch_SummeryBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_CollectionBtn', 'm_pnlTouch_OptionBtn', 'm_sgCancelBtn']);
      const devRows = [t17.m_pnlTouch_MissionBtn, t17.m_pnlTouch_SummeryBtn, t17.m_pnlTouch_CharacterBtn, t17.m_pnlTouch_CollectionBtn, t17.m_pnlTouch_OptionBtn];
      const sM = await oracle(page);
      const portRows = [0, 1, 2, 3, 4].map((n) => parseHits(sM.ds.rop6MenuHits || '').find((c) => c.name === `row${n}`));
      // [p6-VPF] VPF3 device boxes (blob decode): row-0 Act badge 85/3
      // bbox (3,3,47,30)@41,77 -> row+(44,80,45,28); row-4 NoAct badge
      // 89/2 bbox (6,6,42,26)@38,71 -> row+(44,77,37,21).
      const badgeBox0 = [devRows[0].x + 44, devRows[0].y + 80, 45, 28];
      const badgeBox4 = [devRows[4].x + 44, devRows[4].y + 77, 37, 21];
      const pans = [];
      devRows.forEach((d, i) => {
        pans.push({ key: `devRow${i}`, ...d });
        pans.push({ key: `face${i}`, x: d.x + 8, y: d.y + 8, w: d.w - 16, h: d.h - 16 });
      });
      pans.push({ key: 'badge0', x: badgeBox0[0], y: badgeBox0[1], w: badgeBox0[2], h: badgeBox0[3] });
      pans.push({ key: 'badge4', x: badgeBox4[0], y: badgeBox4[1], w: badgeBox4[2], h: badgeBox4[3] });
      pans.push({ key: 'cancel', ...t17.m_sgCancelBtn });
      // [p6-VPF] VPF3: BG judged where it paints (tile 1 full-width black +
      // tiles 3/4 right black; tile 2 (Y 189-381) + tiles 3/4 left (X < 134)
      // stably show field -- port KNOWN-DEFECT vp-menu-bg-partial, mechanism
      // unknown (5/5 parts drawn, dims/origin/alpha correct, no clip, stable
      // not transient; verdict item 4 -- 70:0 f0 at dx 0 -- IS done). selBand
      // (cancel-polluted) replaced by selBelow (below-row Sel peek, clean).
      pans.push({ key: 'bgT1', x: 160, y: 50, w: 20, h: 100 });
      // [p6-J2] tile-3 gradient probes (tile origin x=-1, so design x =
      // image col+1; set-82 img0 250x192 BLACK, alpha 255 below col 100,
      // fading to 0 at col 225 — column means measured from the blob).
      // Rows cover x<130, so only the fading half is observable: mid (cols
      // ~141-161, alpha ~120) must read darker than the transparent right
      // (cols 229-249, alpha 0), which must equal the live dimmed field
      // just past the tile edge (cols 253-273, same field row).
      pans.push({ key: 'bgTileM', x: 140, y: 450, w: 20, h: 100 });
      pans.push({ key: 'bgTileR', x: 228, y: 450, w: 20, h: 100 });
      pans.push({ key: 'bgTileRef', x: 252, y: 450, w: 20, h: 100 });
      pans.push({ key: 'bgRef', x: 300, y: 300, w: 100, h: 100 });
      pans.push({ key: 'tile2L', x: 10, y: 250, w: 20, h: 100 });
      pans.push({ key: 'selBelow', x: 0, y: 236, w: 134, h: 5 });
      pans.push({ key: 'selBelow1', x: 0, y: 368, w: 134, h: 5 });
      const s17 = await samplePanels(page, pans);
      const r17 = [];
      if (steadyTimeout) r17.push('steady-timeout');
      const near = (a, b, bar) => Math.abs(a - b) <= bar;
      devRows.forEach((d, i) => {
        const p = portRows[i];
        if (!p || Math.abs(p.x - d.x) > TOL_EDGE || Math.abs(p.y - d.y) > TOL_EDGE || Math.abs(p.w - d.w) > TOL_EDGE || Math.abs(p.h - d.h) > TOL_EDGE) {
          r17.push(`row${i}-geom:${p ? `${p.x},${p.y},${p.w},${p.h}` : 'missing'}!=${d.x},${d.y},${d.w},${d.h}`);
        }
        const j = vpJudgeRect(d, s17.panels[`devRow${i}`], { expectInk: true, cover: 300, slug: `menu-row${i}` });
        if (j.verdict !== 'pass') r17.push(...j.reasons.map((x) => `row${i}-${x}`));
        // [p6-VPF] VPF3: per-row face means = per-pixel TRUE-ALPHA device
        // composites (face img + badge img at the blob offsets, blended by
        // image alpha): row 0 Act (104.4,107.1,108.1); rows 1-4 NoAct
        // (55.5,55.5,55.5)/(55.5,55.5,55.5)/(54.7,54.7,54.7)/
        // (54.1,54.1,54.1). Bars +-6 (uniform panels: no edge bleed).
        const wantFace = [[104, 107, 108], [55, 55, 55], [55, 55, 55], [55, 55, 55], [54, 54, 54]][i];
        const jf = vpJudgeRect(d, s17.panels[`face${i}`], { avg: wantFace, avgBar: 6, slug: `menu-face${i}` });
        if (jf.verdict !== 'pass') r17.push(...jf.reasons.map((x) => `face${i}-${x}`));
      });
      // [p6-VPF] VPF3: badge0 = true-alpha composite (132.1,160.2,170.5),
      // bar +-10 (the 45x28 panel's backing floor/ceil grabs ~1.6 px of
      // face-100 at the rims: instrument bleed, live reads ~7 low);
      // bbox = badge box (41,188,86,216) tol 1 (a 2 px shift flips; 1 px
      // moves the numbers -- threshold, honestly, like the verifier:
      // literal 1 px is absorbed by backing rounding on phone);
      // core = badge-bright (136,173,186); n = 1006*0.371 = 373 backing px.
      const b0 = s17.panels.badge0;
      if (!b0 || b0.tiny || !b0.avg || !near(b0.avg[0], 132, 10) || !near(b0.avg[1], 160, 10) || !near(b0.avg[2], 171, 10)) {
        r17.push(`badge0-avg:${b0 && b0.avg ? b0.avg.join(',') : 'missing'}!=132,160,171`);
      } else {
        const bb = b0.ink && b0.ink.n ? b0.ink.bbox : null;
        if (!bb || !near(bb[0], 41, 1) || !near(bb[1], 188, 1) || !near(bb[2], 86, 1) || !near(bb[3], 216, 1)) {
          r17.push(`badge0-bbox:${bb ? bb.join(',') : 'noink'}!=41,188,86,216`);
        }
        if (!b0.ink || b0.ink.n < 250 || b0.ink.n > 550) {
          r17.push(`badge0-n:${(b0.ink && b0.ink.n) || 0}!=250..550`);
        }
        const bc = b0.ink && b0.ink.core ? b0.ink.core.mean : null;
        if (!bc || !near(bc[0], 136, 15) || !near(bc[1], 173, 15) || !near(bc[2], 186, 15)) {
          r17.push(`badge0-core:${bc ? bc.join(',') : 'nocore'}!=136,173,186`);
        }
      }
      // [p6-VPF] VPF3: badge4 = true-alpha composite (48.3,48.2,48.0)
      // over the CORRECTED panel row+(44,77,37,21) (VPF1's row+(48,83)
      // missed the art: 89/2 sits at row+(44..80,77..97)). AVG ONLY (no
      // bbox/n): the dim badge (36 vs face 53) blurs below SAD>36 at
      // 0.609 downscale (ink=0 live) -- instrument limit, not port bug.
      // The mean still discriminates (48 vs bare-face 54), so the bar
      // is +-4 (missing badge reads 54 and fails).
      const b4 = s17.panels.badge4;
      if (!b4 || b4.tiny || !b4.avg || !near(b4.avg[0], 48, 4) || !near(b4.avg[1], 48, 4) || !near(b4.avg[2], 48, 4)) {
        r17.push(`badge4-avg:${b4 && b4.avg ? b4.avg.join(',') : 'missing'}!=48,48,48`);
      }
      // [p6-VPF] VPF3: cancel = true-alpha composite over the FULL panel
      // (189.3,50.6,33.9): face 83/0 sits at group-4, so the panel's
      // right 4 px show the 76%-black BG tile (~11) -- the strip is
      // device truth, confirmed live (186 vs 189: no strip would read
      // 195). Bar +-8.
      const jc = vpJudgeRect(t17.m_sgCancelBtn, s17.panels.cancel, { expectInk: true, cover: 300, avg: [189, 51, 34], avgBar: 8, slug: 'menu-cancel' });
      if (jc.verdict !== 'pass') r17.push(...jc.reasons.map((x) => `cancel-${x}`));
      // BG where it paints: tile 1 reads dark (opaque-black region over a
      // dark field row: (4-10) class).
      {
        const bt = s17.panels.bgT1;
        if (!bt || bt.tiny || !bt.avg || bt.avg[0] > 20 || bt.avg[1] > 20 || bt.avg[2] > 22) {
          r17.push(`bgT1:${bt && bt.avg ? bt.avg.join(',') : 'missing'}!dark`);
        }
      }
      // [p6-J2] tile-3 gradient shape (the old absolute-dark bar failed the
      // device-true render over a bright field: the tile is a black alpha
      // gradient, so over a bright field the composite is honestly bright).
      // Transparent-right must equal the live dimmed field (same row); the
      // fading mid must read darker while the field is bright enough to
      // show the gradient (vacuous-note when the field itself is dark — the
      // same vacuity the old bar had there). A uniform-alpha tile fails the
      // right-vs-field equality; a missing tile fails the mid-vs-right drop.
      {
        const gM = s17.panels.bgTileM; const gR = s17.panels.bgTileR; const gF = s17.panels.bgTileRef;
        if (!gR || gR.tiny || !gR.avg || !gF || gF.tiny || !gF.avg
          || Math.abs(gR.avg[0] - gF.avg[0]) > 12 || Math.abs(gR.avg[1] - gF.avg[1]) > 12 || Math.abs(gR.avg[2] - gF.avg[2]) > 12) {
          r17.push(`bgTileR:${gR && gR.avg ? gR.avg.join(',') : 'missing'}!=field:${gF && gF.avg ? gF.avg.join(',') : 'missing'}`);
        }
        const bright = gR && !gR.tiny && gR.avg && (gR.avg[0] + gR.avg[1] + gR.avg[2]) / 3 > 14;
        if (bright && (!gM || gM.tiny || !gM.avg || (gM.avg[0] + gM.avg[1] + gM.avg[2]) / 3 > (gR.avg[0] + gR.avg[1] + gR.avg[2]) / 3 - 6)) {
          r17.push(`bgTileM:${gM && gM.avg ? gM.avg.join(',') : 'missing'}!darker-than-right:${gR.avg.join(',')}`);
        }
      }
      // [p6-VPF] VPF3: NO sel modulation in the port (40-sample sweep:
      // face0/badge0 constant +-1 across all 18 sel phases; the below-row
      // strips sit in the BG-partial field region and carry field motion,
      // not sel -- both confounded, both dropped). Set-72 18-cut loop
      // (amounts 100->10->90, img 84/0 (23,40,45) @17.6% alpha) EXISTS on
      // device; whether it shows on a touch-selected Act row is UNRESOLVED
      // (no device frames). Steady-proof: re-sample face0 now; it must
      // equal the s17 read +-1 (static art, both phases identical).
      const s17b = await samplePanels(page, [{ key: 'face0', x: 5, y: 116, w: 116, h: 112 }]);
      const fa = s17.panels.face0.avg; const fb = s17b.panels.face0.avg;
      if (!fa || !fb || Math.abs(fa[0] - fb[0]) > 1 || Math.abs(fa[1] - fb[1]) > 1 || Math.abs(fa[2] - fb[2]) > 1) {
        r17.push(`steady:${fa ? fa.join(',') : 'missing'}!=${fb ? fb.join(',') : 'missing'}`);
      }
      if (sM.ds.rop6MenuArt !== 'ready') r17.push(`art:${sM.ds.rop6MenuArt || '-'}`);
      const v17 = r17.length === 0 ? 'pass' : 'KNOWN-DEFECT:vp-menu-rows-standin';
      say(`VP 17 ingame-menu: dev=${vpDevField(17, t17)} portRows=${portRows.map((r) => (r ? `${r.x},${r.y}` : '?')).join(' ')} devRow0[${vpInkShort(s17.panels.devRow0)}] devRow4[${vpInkShort(s17.panels.devRow4)}] badge0[${vpInkShort(s17.panels.badge0)}] badge4[${vpInkShort(s17.panels.badge4)}] bgT1[${vpInkShort(s17.panels.bgT1)}] bgTileM[${vpInkShort(s17.panels.bgTileM)}] bgTileR[${vpInkShort(s17.panels.bgTileR)}] bgTileRef[${vpInkShort(s17.panels.bgTileRef)}] cancel[${vpInkShort(s17.panels.cancel)}] art=${sM.ds.rop6MenuArt || '-'} verdict=${v17} | ${r17.join('+') || 'rows=anchored-art'};bg-partial(tile2+left=field,stable,port-bug-unknown)noted;sel-static-unresolved(set-72-loop-exists)`);
      // Modes 0-4 (forms 18-22) via the port rows; sample each, then back.
      const modeDev = {
        MissionMenu: { form: 18, names: ['m_pnlMissionTitleArea', 'm_sgMissionInfoAreaBG'] },
        SummaryMenu: { form: 19, names: ['m_pnlTopAreaText1', 'm_sgFilmAreaBG'] },
        CharacterMenu: { form: 20, names: ['m_pnlInfoFile_TitleArea', 'm_sgContentAreaBG'] },
        CollectionMenu: { form: 21, names: ['m_pnlTrophyFile_TitleArea', 'm_sgContentsAreaBG'] },
        OptionMenu: { form: 22, names: ['m_sgTabBtn0_Act', 'm_pnlGameOp_List0_Title'] },
      };
      for (let row = 0; row < 5; row += 1) {
        const sR0 = await oracle(page);
        const r = parseHits(sR0.ds.rop6MenuHits || '').find((c) => c.name === `row${row}`);
        if (!r) {
          say(`VP ${18 + row} mode${row}: dev=- port=- verdict=KNOWN-DEFECT:vp-menu-row${row}-missing | row unpublished`);
          continue;
        }
        await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input, 500);
        let sR = await oracle(page);
        for (let rt = 0; rt < 12 && /form-missing/.test(String(sR.ds.rop6MenuRow || '')); rt += 1) {
          await page.waitForTimeout(500);
          await tapDesign(page, r.x + (r.w >> 1), r.y + (r.h >> 1), input, 400);
          sR = await oracle(page);
        }
        const driver = String(sR.ds.rop6MenuMode || '').split(':')[0];
        const spec = modeDev[driver];
        if (!/:mode:/.test(String(sR.ds.rop6MenuRow || '')) || !spec) {
          say(`VP ${18 + row} mode${row}: dev=- port=- verdict=KNOWN-DEFECT:vp-menu-mode${row}-unmounted | row=${sR.ds.rop6MenuRow || '-'} driver=${driver || '-'}`);
        } else {
          // [p6-VPF] F3: the mode paints its REAL form (bg art + driver
          // content) — the H8 driver-band detector is retired (real titles
          // ink the old drv window legitimately). Settle the art lane, then
          // judge title + content inked + contained.
          let line;
          try {
            const td = vpAnchored(spec.form, spec.names);
            try {
              await poll(page, async () => {
                const v = await oracle(page);
                const a = v.ds.rop6MenuArt || '';
                return a !== '' && a !== 'loading' ? { ok: true, value: v } : { ok: false, detail: `menuArt=${a || '-'}` };
              }, 30000, `${driver} art settled`);
            } catch { /* sample anyway: texts judge even when art lags */ }
            const panels = spec.names.map((nm, i) => ({ key: `p${i}`, ...td[nm] }));
            const sm = await samplePanels(page, panels);
            const jm = [0, 1].map((i) => vpJudgeRect(td[spec.names[i]], sm.panels[`p${i}`], { expectInk: true, slug: `menu-mode${row}-p${i}` }));
            const bad = jm.find((j) => j.verdict !== 'pass');
            const artSt = (await oracle(page)).ds.rop6MenuArt || '-';
            line = `VP ${spec.form} ${driver}(menu): dev=${vpDevField(spec.form, td)} port=p0[${vpInkShort(sm.panels.p0)}] p1[${vpInkShort(sm.panels.p1)}] art=${artSt} verdict=${bad ? bad.verdict : 'pass'} | ${jm.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || `row=${sR.ds.rop6MenuRow || '-'}`}`;
          } catch (e) {
            line = `VP ${spec.form} ${driver}(menu): dev=- port=- verdict=KNOWN-DEFECT:vp-menu-mode${row}-noname | ${String(e.message).slice(0, 80)}`;
          }
          say(line);
        }
        await tapDesign(page, 60, 2, input, 500);
      }
      let sC = await oracle(page);
      for (let ct = 0; ct < 3 && (sC.ds.rop6MenuScreen || '') !== 'closed'; ct += 1) {
        await tapDesign(page, 60, 2, input, 500);
        sC = await oracle(page);
      }
    }
    // INVEN (form 14): only if the item twin shows at the device ItemBut rect.
    {
      const sI = await oracle(page);
      const tItem = vpAnchored(1, ['_pnlTItemBut'])._pnlTItemBut;
      const overlaps = (h) => h.x < tItem.x + tItem.w + 2 && h.x + h.w > tItem.x - 2 && h.y < tItem.y + tItem.h + 2 && h.y + h.h > tItem.y - 2;
      const itemTwin = parseHits(sI.ds.rop6HudHits || '').find((x) => /item/i.test(x.name) && x.w > 0 && overlaps(x));
      const twinNames = parseHits(sI.ds.rop6HudHits || '').map((x) => `${x.name}@${x.x},${x.y}`).join(' ') || 'none';
      if (itemTwin && itemTwin.w > 0) {
        await tapDesign(page, itemTwin.x + (itemTwin.w >> 1), itemTwin.y + (itemTwin.h >> 1), input, 500);
        const sI2 = await oracle(page);
        const opened = (sI2.ds.rop6Inven || '') !== '' && (sI2.ds.rop6Inven || '') !== 'none';
        if (opened) {
          const t14 = vpAnchored(14, ['_sgInvenBack', '_pnlItemName0', '_pnlItemUseTxt']);
          const s14 = await samplePanels(page, [
            { key: 'back', ...t14._sgInvenBack },
            { key: 'name0', ...t14._pnlItemName0 },
            { key: 'usetxt', ...t14._pnlItemUseTxt },
          ]);
          const j14 = vpJudgeRect(t14._sgInvenBack, s14.panels.back, { expectInk: true, slug: 'inven-back' });
          say(`VP 14 inven: dev=${vpDevField(14, t14)} port=back[${vpInkShort(s14.panels.back)}] name0[${vpInkShort(s14.panels.name0)}] usetxt[${vpInkShort(s14.panels.usetxt)}] verdict=${j14.verdict} | ${j14.reasons.join('+') || String(sI2.ds.rop6Inven).slice(0, 40)}`);
        } else {
          say(`VP 14 inven: dev=- port=- verdict=KNOWN-DEFECT:vp-inven-unopenable | twin@${itemTwin.x},${itemTwin.y} inven=${sI2.ds.rop6Inven || '-'}`);
        }
      } else {
        say(`VP 14 inven: dev=- port=- verdict=KNOWN-DEFECT:vp-inven-no-twin | no item twin at the device rect (twins=${twinNames}; device: ItemBut shows only with items)`);
      }
    }
    // CHOICE (forms 4/5): staged 3010, sample rows, answer row 0 (a player verb).
    await enterStagedBlock(page, base, 3010, input);
    {
      const o = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('choice') && v.ds.rop6ChoiceHits) return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits}` };
      }, 90000, 'the 3010 choice parks');
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((rr) => rr.name.indexOf('row') === 0);
      // [p6-J2] row art loads async on first paint (sprite set + images);
      // sampling before it lands reads field+text, not art. Poll the
      // product's own load state (mirror of the menuArt lane).
      try {
        await poll(page, async () => {
          const v = await oracle(page);
          return v.ds.rop6ChoiceArt === 'ready' ? { ok: true, value: v } : { ok: false, detail: `choiceArt=${v.ds.rop6ChoiceArt || '-'}` };
        }, 60000, 'choice row art ready');
      } catch { /* sample anyway: the artTop/text bars decide */ }
      const t4 = vpAnchored(4, ['_pnlAns0', '_pnlAns1', '_sgAns0']);
      // [p6-J2] phase-gated grab: set-9 data 0 is the 180-cut slide loop
      // (period 360 ticks; cuts 160+ link img0 translucent via fillFx
      // amount->alpha, THEATER @0x24cbea). The artTop bar pins the OPAQUE
      // art (img0 link-free frames <= 160, i.e. local phase [2,319]), the
      // same device state the bar was derived for; sampling a late cut
      // reads the device-true fade, not the steady art. Text panels ride
      // the same grab (tick-proof, consistent pixels).
      const s4 = await samplePhasePanels(page, {
        surface: 'choice', period: 360, lo: 2, hi: 319, timeoutMs: 60000, panels: [
          { key: 'ans0', ...t4._pnlAns0 },
          { key: 'ans1', ...t4._pnlAns1 },
          // [p6-VPF] F8: rows ride the anchored x=1 band with real _sgAns
          // art (off-view right, like the device); bandR samples the row-0
          // art interior (reported art presence, not judged).
          { key: 'bandR', x: 709, y: 176, w: 6, h: 83 },
          // [p6-VPF] VPF3: slot-1 row art above the answer text (set-9 data 0
          // cut 0: img0 opaque (73,53,20) + img25 sparse 22% (34,24,5)).
          { key: 'artTop', x: 100, y: 183, w: 200, h: 12 },
        ],
      });
      const j4 = [
        vpJudgeRect(t4._pnlAns0, s4.panels.ans0, { expectInk: true, slug: 'choice-ans0' }),
        vpJudgeRect(t4._pnlAns1, s4.panels.ans1, { expectInk: true, slug: 'choice-ans1' }),
      ];
      // The answer text runs past the visible band (text to x~1241); the
      // anchored row band ends at rows[0].x+w = 1351 (off-view, vacuous).
      const bandEnd = rows[0] ? rows[0].x + rows[0].w : 712;
      const inkPast = [s4.panels.ans0, s4.panels.ans1].some((s) => s && s.ink && s.ink.n > 0 && s.ink.bbox[2] > bandEnd + TOL_EDGE);
      const bandReasons = inkPast ? [`text-past-band:${bandEnd}`] : [];
      const at4 = s4.panels.artTop;
      const at4n = at4 && at4.ink ? at4.ink.n : 0;
      if (!(at4n > 250 && at4n < 850)) bandReasons.push(`artTop-n:${at4n}!=~528`);
      // [p6-J2] centered on the node-derived opaque composite (set-9 data-0
      // frame-0 parts over any backing: (81.7,54.6,17.5), opaque in the
      // strip; live reads (81,56,18) = exact). R discriminates missing art
      // (field+text reads 64); G does not carry (60 passes either way).
      if (!at4 || !at4.avg || Math.abs(at4.avg[0] - 82) > 12 || Math.abs(at4.avg[1] - 56) > 20 || Math.abs(at4.avg[2] - 17) > 20) {
        bandReasons.push(`artTop-avg:${at4 && at4.avg ? at4.avg.join(',') : 'missing'}!=82,56,17`);
      }
      const v4t = j4.every((j) => j.verdict === 'pass') ? null : j4.find((j) => j.verdict !== 'pass');
      const v4 = bandReasons.length > 0 ? 'KNOWN-DEFECT:vp-choice-band' : (v4t ? v4t.verdict : 'pass');
      say(`VP 4/5 choice: dev=${vpDevField(4, t4)} portRows=${rows.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(' ')} ans0[${vpInkShort(s4.panels.ans0)}] ans1[${vpInkShort(s4.panels.ans1)}] bandR[${vpInkShort(s4.panels.bandR)}] artTop[${vpInkShort(s4.panels.artTop)}] verdict=${v4} | ${[...bandReasons, ...j4.map((j) => j.reasons.join('+'))].filter(Boolean).join(';') || '3010 rows sampled (0xffd5e1e3)'}`);
      if (rows[0]) {
        await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), input, 400);
        await tapDesign(page, rows[0].x + (rows[0].w >> 1), rows[0].y + (rows[0].h >> 1), input, 400); // [P6-C03] highlight then confirm (ChangeAnsMot T @0x1b57b0)
      }
    }
    // SKIP UI (form 40): last leg (skip runs the story on). Soft-fail only.
    try {
      let hasSkip = null;
      for (let i = 0; i < 30 && !hasSkip; i += 1) {
        const w = await oracle(page);
        if ((w.ds.rop6Waits || '').includes('text') && w.ds.rop6TalkHits && w.ds.rop6TalkHits !== 'none') {
          hasSkip = parseHits(w.ds.rop6TalkHits).find((c) => /skip/i.test(c.name)) || null;
          if (hasSkip) break;
        }
        if ((w.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next */ }
        } else {
          await page.waitForTimeout(300);
        }
      }
      if (!hasSkip) {
        say('VP 40 skip: dev=- port=- verdict=KNOWN-DEFECT:vp-skip-no-twin | no skip twin in 30 reads');
      } else {
        await tapDesign(page, hasSkip.x + (hasSkip.w >> 1), hasSkip.y + (hasSkip.h >> 1), input, 400);
        const t40 = vpAnchored(40, ['_sgSkipBut', '_pnlTSkip']);
        const s40 = await samplePanels(page, [{ key: 'skip', ...t40._sgSkipBut }]);
        const j40 = vpJudgeRect(t40._sgSkipBut, s40.panels.skip, { expectInk: true, slug: 'skip-but' });
        say(`VP 40 skip: dev=${vpDevField(40, t40)} port=skip[${vpInkShort(s40.panels.skip)}] verdict=${j40.verdict} | ${j40.reasons.join('+') || 'skip sampled (story runs on)'}`);
        try { await tapDesign(page, t40._pnlTSkip.x + 50, t40._pnlTSkip.y + 26, input, 300); } catch { /* case ends anyway */ }
      }
    } catch (e) {
      say(`VP 40 skip: dev=- port=- verdict=KNOWN-DEFECT:vp-skip-unreached | ${String(e.message).slice(0, 100)}`);
    }
    // [p6-VPF] F8: SEL3 (form 5): staged 45034 (3 answers, node-proven:
    // fresh fireBlock parks on choice with 3), same bar as Sel2 + row count.
    try {
      await enterStagedBlock(page, base, 45034, input);
      const o5 = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('choice') && v.ds.rop6ChoiceHits) return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits}` };
      }, 90000, 'the 45034 choice parks');
      const rows5 = parseHits(o5.ds.rop6ChoiceHits).filter((rr) => rr.name.indexOf('row') === 0);
      // [p6-J2] same row-art-ready poll as Sel2 (shared images; cheap).
      try {
        await poll(page, async () => {
          const v = await oracle(page);
          return v.ds.rop6ChoiceArt === 'ready' ? { ok: true, value: v } : { ok: false, detail: `choiceArt=${v.ds.rop6ChoiceArt || '-'}` };
        }, 60000, 'sel3 row art ready');
      } catch { /* sample anyway: the bars decide */ }
      const t5 = vpAnchored(5, ['_pnlAns0', '_pnlAns1', '_pnlAns2', '_sgAns0']);
      // [p6-J2] same opaque-art phase gate as Sel2 (set-9 data-0 loop,
      // period 360, local phase [2,319]): without it a late-cut sample
      // reads the device-true img0 fade and the steady-art bar misfires.
      const s5 = await samplePhasePanels(page, {
        surface: 'choice', period: 360, lo: 2, hi: 319, timeoutMs: 60000, panels: [
          { key: 'ans0', ...t5._pnlAns0 },
          { key: 'ans1', ...t5._pnlAns1 },
          { key: 'ans2', ...t5._pnlAns2 },
          // [p6-VPF] VPF3: slot-1 row art above the answer text (same set-9
          // data-0 composite as Sel2: (64,47,17), img25 specks).
          { key: 'artTop', x: t5._sgAns0.x + 100, y: t5._sgAns0.y + 24, w: 200, h: 12 },
        ],
      });
      const j5 = [
        vpJudgeRect(t5._pnlAns0, s5.panels.ans0, { expectInk: true, slug: 'sel3-ans0' }),
        vpJudgeRect(t5._pnlAns1, s5.panels.ans1, { expectInk: true, slug: 'sel3-ans1' }),
        vpJudgeRect(t5._pnlAns2, s5.panels.ans2, { expectInk: true, slug: 'sel3-ans2' }),
      ];
      const bandEnd5 = rows5[0] ? rows5[0].x + rows5[0].w : 712;
      const inkPast5 = [s5.panels.ans0, s5.panels.ans1, s5.panels.ans2].some((s) => s && s.ink && s.ink.n > 0 && s.ink.bbox[2] > bandEnd5 + TOL_EDGE);
      const bandReasons5 = inkPast5 ? [`text-past-band:${bandEnd5}`] : [];
      const at5 = s5.panels.artTop;
      const at5n = at5 && at5.ink ? at5.ink.n : 0;
      if (!(at5n > 250 && at5n < 850)) bandReasons5.push(`artTop-n:${at5n}!=~528`);
      // [p6-J2] same opaque center as Sel2 (live (83,57,15) sits inside).
      if (!at5 || !at5.avg || Math.abs(at5.avg[0] - 82) > 12 || Math.abs(at5.avg[1] - 56) > 20 || Math.abs(at5.avg[2] - 17) > 20) {
        bandReasons5.push(`artTop-avg:${at5 && at5.avg ? at5.avg.join(',') : 'missing'}!=82,56,17`);
      }
      const rowsOk5 = rows5.length === 3 ? [] : [`rows:${rows5.length}`];
      const v5t = j5.every((j) => j.verdict === 'pass') ? null : j5.find((j) => j.verdict !== 'pass');
      const v5 = bandReasons5.length > 0 ? 'KNOWN-DEFECT:vp-sel3-band' : (v5t ? v5t.verdict : (rowsOk5.length > 0 ? 'KNOWN-DEFECT:vp-sel3-rows' : 'pass'));
      say(`VP 5 sel3: dev=${vpDevField(5, t5)} portRows=${rows5.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(' ')} ans0[${vpInkShort(s5.panels.ans0)}] ans1[${vpInkShort(s5.panels.ans1)}] ans2[${vpInkShort(s5.panels.ans2)}] artTop[${vpInkShort(s5.panels.artTop)}] verdict=${v5} | ${[...bandReasons5, ...rowsOk5, ...j5.map((j) => j.reasons.join('+'))].filter(Boolean).join(';') || '45034 rows sampled'}`);
      if (rows5[0]) {
        await tapDesign(page, rows5[0].x + (rows5[0].w >> 1), rows5[0].y + (rows5[0].h >> 1), input, 400);
        await tapDesign(page, rows5[0].x + (rows5[0].w >> 1), rows5[0].y + (rows5[0].h >> 1), input, 400); // [P6-C03] highlight then confirm
      }
    } catch (e) {
      say(`VP 5 sel3: dev=- port=- verdict=KNOWN-DEFECT:vp-sel3-unreached | 45034 failed: ${String(e.message).slice(0, 100)}`);
    }
    say('VP 7 eventcommon: dev=cBaseFormCommonEvent(ID7) port=- verdict=KNOWN-DEFECT:vp-eventcommon-host | invisible host (every ManageShowForm wrapper ensures it @0x15cb65); not a player-visible screen');
    assert.deepEqual(errs, [], 'no page errors on the in-game path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-ingame-phone'] }, lines };
  },
};

// ------------------------------------------------------------------- case 3
// Phone minigames: staged entries per kind; frames SAMPLED, never played.

const VP_MINIGAMES = [
  { form: 12, name: 'rollnumber', block: 8021, names: ['m_pnlBGSkin', 'm_pnlRollNumberArea_0'] },
  { form: 11, name: 'keypad', block: 9400, names: ['m_pnlBGSkinArea', 'm_pnlNumberDrawArea'] },
  { form: 42, name: 'passdecode', block: 357037, names: ['m_pnlTouch_KeyEnter', 'm_pnlCurInputArea'], inputBlankDefect: true },
  { form: 13, name: 'diallock', block: 222075, names: ['m_pnlBGSkinArea', 'm_pnlDialArea'] },
  { form: 8, name: 'lockpick', block: 36025, names: ['m_pnlBackGround', 'm_pnlCylinder_S0'] },
  { form: 10, name: 'scratch', block: 178301, names: ['m_pnlSkinBGArea', 'm_pnlScratchArea'] },
];

const rop6VpMinigamePhone = {
  id: 'rop6-vp-minigame-phone',
  title: 'VP: phone minigame frames — roll/keypad/passdecode/dial/lockpick/scratch staged and sampled, never played',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'vp'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    for (const mg of VP_MINIGAMES) {
      await enterStagedBlock(page, base, mg.block, input);
      // Drain text-only waits to the minigame park; never touch the minigame.
      const parked = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('minigame')) return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits} block=${v.ds.rop6Block}` };
      }, 90000, `the ${mg.name} minigame parks`).catch(() => null);
      if (!parked) {
        const v = await oracle(page);
        say(`VP ${mg.form} minigame-${mg.name}: dev=- port=- verdict=KNOWN-DEFECT:vp-minigame-${mg.name}-unparked | waits=${v.ds.rop6Waits || '-'} block=${v.ds.rop6Block}`);
        continue;
      }
      const td = vpAnchored(mg.form, mg.names);
      const panels = [...mg.names.map((nm, i) => ({ key: `p${i}`, ...td[nm] })), { key: 'title', x: 400, y: 20, w: 480, h: 80 }];
      const sm = await samplePanels(page, panels);
      const jm = vpJudgeRect(td[mg.names[0]], sm.panels.p0, { expectInk: true, slug: `minigame-${mg.name}` });
      const jt = vpJudgeRect({ x: 400, y: 20, w: 480, h: 80 }, sm.panels.title, { expectInk: true, slug: `minigame-${mg.name}-title` });
      const jAll = [jm, jt];
      // PassDecode paints `input:` as top text instead of the device input
      // display: a blank input area with inked keys is the misplaced readout.
      if (mg.inputBlankDefect && sm.panels.p1 && (!sm.panels.p1.ink || sm.panels.p1.ink.n === 0) && jm.verdict === 'pass') {
        jAll.push({ verdict: `KNOWN-DEFECT:vp-minigame-${mg.name}-input`, reasons: ['input-readout-not-at-device-rect'] });
      }
      const jv = jAll.every((j) => j.verdict === 'pass') ? { verdict: 'pass', reasons: [] } : jAll.find((j) => j.verdict !== 'pass');
      say(`VP ${mg.form} minigame-${mg.name}: dev=${vpDevField(mg.form, td)} port=p0[${vpInkShort(sm.panels.p0)}] p1[${vpInkShort(sm.panels.p1)}] title[${vpInkShort(sm.panels.title)}] verdict=${jv.verdict} | ${jv.reasons.join('+') || `${mg.block} parked, live=${String(parked.ds.rop6MinigameLive || '').slice(0, 40)}`}`);
    }
    say('VP 9 minigame-jigsaw: dev=- port=- verdict=KNOWN-DEFECT:vp-minigame-jigsaw-noscript | op226 ships 0 commands (corpus census) — device-exact, nothing to sample');
    assert.deepEqual(errs, [], 'no page errors on the minigame path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-minigame-phone'] }, lines };
  },
};

// ------------------------------------------------------------------- case 4
// Phone QTE/talent/popup: staged verdict surfaces, sampled, never played.

/** TL's canned talent save (node-side): {block, frame:0}, no clear array —
 *  the `:fresh` resume path the talent session needs (a plain mint parks at
 *  start:in with talk:null and never advances). */
function vpTalentSave(block = 8350) {
  const gs = createRoP6GameSwitch({});
  gs.epiNum = 0;
  const pos = new TextEncoder().encode(JSON.stringify({ block, frame: 0 }));
  return JSON.stringify(serializeRoP6Save(gs, pos, 0));
}

async function enterTalent8350(page, base, input) {
  await page.goto(`${base}/?game=6`, { waitUntil: 'domcontentloaded' });
  const sv = vpTalentSave(8350);
  await page.evaluate((s) => { try { localStorage.clear(); localStorage.setItem('roomofprey6.save', s); } catch (e) { /* noop */ } }, sv);
  await bootFresh(page, base, '&block=8350&offset=8000');
  await tapDesign(page, 640, 384, input, 700);
  let s = await oracle(page);
  if (s.ds.rop6State === 'screenrate') {
    await tapScreenRateThrough(page, input);
    s = await poll(page, async () => {
      const v = await oracle(page);
      return v.ds.rop6State === 'mainmenu' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
    }, 60000, 'hub mounts (talent 8350)');
  }
  assert.equal(s.ds.rop6State, 'mainmenu', 'hub reached (talent 8350)');
  await tapDesign(page, 1149, 195, input, 900); // [p6-VPF] F1: anchored continue twin (1019,151,261,88)
  s = await poll(page, async () => {
    const v = await oracle(page);
    return v.ds.rop6State === 'play' ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State}` };
  }, 60000, 'Continue enters play (talent 8350)');
  assert.equal(s.ds.rop6Resume, '8350:fresh', 'the caller-named scene is the entry');
  return s;
}

const rop6VpQtePhone = {
  id: 'rop6-vp-qte-phone',
  title: 'VP: phone popup/QTE/talent/itempop/narr — staged verdict surfaces sampled, never played; game-over/credits named',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'vp'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 1200000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    // POPUP (form 3): staged 69011 (TXT precedent; plain mint attempted).
    try {
      await enterStagedBlock(page, base, 69011, input);
      const pop = await poll(page, async () => {
        const v = await oracle(page);
        if (v.ds.rop6Popup && v.ds.rop6Popup !== 'pending') return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `popup=${v.ds.rop6Popup || '-'} waits=${v.ds.rop6Waits}` };
      }, 90000, 'the 69011 popup shows');
      const t3 = vpAnchored(3, ['_pnlText', '_pnlTitleText', '_sgPopBack', '_sgButOk']);
      const s3 = await samplePanels(page, [
        { key: 'body', ...t3._pnlText },
        { key: 'title', ...t3._pnlTitleText },
        { key: 'back', ...t3._sgPopBack },
      ]);
      // Body colour is content-dependent (no text oracle; TXT's 0xffaab8c8
      // was the inspect-entry variant) — geometry judges, colour reports.
      const j3 = [
        vpJudgeRect(t3._pnlText, s3.panels.body, { expectInk: true, slug: 'popup-body' }),
        vpJudgeRect(t3._sgPopBack, s3.panels.back, { expectInk: true, slug: 'popup-back' }),
        // [p6-VPF] F11: the op68 mint popup passes title NULL
        // (ShowPopup_OnlyText(text, NULL, ..) @0x15f344) — no glyphs is
        // device-exact. (Revisit when PopBack art lands: art texture under
        // the title window would trip this blank lock.)
        vpJudgeRect(t3._pnlTitleText, s3.panels.title, { expectEmpty: true, slug: 'popup-title-null' }),
      ];
      const v3 = j3.every((j) => j.verdict === 'pass') ? 'pass' : j3.find((j) => j.verdict !== 'pass').verdict;
      say(`VP 3 popup: dev=${vpDevField(3, t3)} port=${String(pop.ds.rop6Popup || '-')} body[${vpInkShort(s3.panels.body)}] title[${vpInkShort(s3.panels.title)}] back[${vpInkShort(s3.panels.back)}] verdict=${v3} | ${j3.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || '69011 plain-mint popup sampled'}`);
    } catch (e) {
      say(`VP 3 popup: dev=- port=- verdict=KNOWN-DEFECT:vp-popup-unreached | 69011 plain mint failed: ${String(e.message).slice(0, 100)}`);
    }
    // TIMING QTE (form 36): staged 5017 (TQ-proven).
    try {
      await enterStagedBlock(page, base, 5017, input);
      const tq = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('qte')) return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits} block=${v.ds.rop6Block}` };
      }, 90000, 'the 5017 timing QTE parks');
      const s36 = await samplePanels(page, [
        { key: 'centre', x: 440, y: 234, w: 400, h: 300 },
        { key: 'full', x: 0, y: 0, w: 1280, h: 768 },
      ]);
      const j36 = vpJudgeRect({ x: 440, y: 234, w: 400, h: 300 }, s36.panels.centre, { expectInk: true, slug: 'qte-timing' });
      say(`VP 36 qte-timing: dev=widget@viewbox-centre(0x19fa84-AC) port=centre[${vpInkShort(s36.panels.centre)}] full[${vpInkShort(s36.panels.full)}] verdict=${j36.verdict} | ${j36.reasons.join('+') || String(tq.ds.rop6QteLive || '').slice(0, 60)}`);
    } catch (e) {
      say(`VP 36 qte-timing: dev=- port=- verdict=KNOWN-DEFECT:vp-qte-timing-unreached | 5017: ${String(e.message).slice(0, 100)}`);
    }
    // TAB QTE (form 36): staged 1010, then text-taps along the front-story
    // chain (1010 arms bit 1013 -> hub 2000 fires -> 2006 parks Play_Tab).
    try {
      await enterStagedBlock(page, base, 1010, input, ['1010', '2000', '2006']);
      const tab = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('qte') || (v.ds.rop6QteLive || '') !== '') return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `state=${v.ds.rop6State} waits=${v.ds.rop6Waits} block=${v.ds.rop6Block}` };
      }, 180000, 'the 2006 tab QTE parks');
      const sTab = await samplePanels(page, [
        { key: 'centre', x: 440, y: 234, w: 400, h: 300 },
        { key: 'full', x: 0, y: 0, w: 1280, h: 768 },
      ]);
      const jTab = vpJudgeRect({ x: 440, y: 234, w: 400, h: 300 }, sTab.panels.centre, { expectInk: true, slug: 'qte-tab' });
      say(`VP 36 qte-tab: dev=widget@viewbox-centre(0x19fa84-AC) port=centre[${vpInkShort(sTab.panels.centre)}] full[${vpInkShort(sTab.panels.full)}] verdict=${jTab.verdict} | ${jTab.reasons.join('+') || `block=${tab.ds.rop6Block} live=${String(tab.ds.rop6QteLive || '').slice(0, 60)}`}`);
    } catch (e) {
      say(`VP 36 qte-tab: dev=- port=- verdict=KNOWN-DEFECT:vp-qte-tab-unreached | staged-1010 walk: ${String(e.message).slice(0, 100)}`);
    }
    // TALENT (form 23): TL pattern (8350 + offset 8000). Sample the start
    // card, then ADVANCE by taps/swipe toward select-open and sample the
    // pair + countdown there. Never answer: no tap on the TRUE/LIE pads.
    try {
      await enterTalent8350(page, base, input);
      const tl = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('talent') || (v.ds.rop6TalentLive || '') !== '') return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits} block=${v.ds.rop6Block}` };
      }, 120000, 'the 8350 talent parks');
      const t23 = vpAnchored(23, ['_pnlTYesBut0', '_pnlTNoBut0', '_pnlText', '_pnlLimitTime', '_pnlTitleText']);
      const sStart = await samplePanels(page, [
        { key: 'card', x: 440, y: 280, w: 400, h: 200 },
        { key: 'title', ...t23._pnlTitleText },
      ]);
      const jStart = vpJudgeRect({ x: 440, y: 280, w: 400, h: 200 }, sStart.panels.card, { expectInk: true, slug: 'talent-card' });
      say(`VP 23a talent-start: dev=${vpDevField(23, t23)} port=card[${vpInkShort(sStart.panels.card)}] title[${vpInkShort(sStart.panels.title)}] verdict=${jStart.verdict} | ${jStart.reasons.join('+') || String(tl.ds.rop6TalentLive || '').slice(0, 80)}`);
      // Advance (the playTalent pattern, minus the answer): text waits get
      // taps, an armed talk-stop gets one swipe, otherwise WAIT for guest
      // ticks (blind taps are swallowed by the card-phase form). Never tap
      // the TRUE/LIE pads.
      const liveJson = async () => {
        try { return JSON.parse((await oracle(page)).ds.rop6TalentLive || 'null'); } catch { return null; }
      };
      let selOpen = null;
      let swiped = 0;
      let textTaps = 0;
      let deadLegs = 0;
      const cards = [];
      const t0 = Date.now();
      for (let leg = 0; leg < 400 && !selOpen && Date.now() - t0 < 300000; leg += 1) {
        const o = await oracle(page);
        const lv = (() => { try { return JSON.parse(o.ds.rop6TalentLive || 'null'); } catch { return null; } })();
        const w = o.ds.rop6Waits || '';
        if (lv && lv.card && cards[cards.length - 1] !== lv.card) cards.push(lv.card);
        // The form is truly gone only when the live view is empty AND no
        // talent/text wait is up for 5 straight legs (transient empties pass).
        if (!o.ds.rop6TalentLive && !w.includes('talent') && !w.includes('text')) {
          deadLegs += 1;
          if (deadLegs >= 5) break;
        } else {
          deadLegs = 0;
        }
        if (lv && lv.sel && lv.sel.ph === 'open') { selOpen = lv; break; }
        if (lv && lv.talk && lv.talk.stop === 'armed' && swiped === 0) {
          swiped += 1;
          await cdpDrag(page, 640, 240, 640, 430, 6);
        } else if (w.includes('text')) {
          textTaps += 1;
          await tapDesign(page, 640, 300, input, 200);
        } else {
          await page.waitForTimeout(500);
        }
      }
      if (!selOpen) {
        const lv = await liveJson();
        say(`VP 23b talent-select: dev=- port=- verdict=KNOWN-DEFECT:vp-talent-select-unreached | 300s advance (swipes=${swiped} textTaps=${textTaps} cards=${cards.join('/')}), last=${JSON.stringify(lv || null).slice(0, 100)}`);
      } else {
        const sSel = await samplePanels(page, [
          { key: 'yes', ...t23._pnlTYesBut0 },
          { key: 'no', ...t23._pnlTNoBut0 },
          { key: 'clock', ...t23._pnlLimitTime },
          { key: 'text', ...t23._pnlText },
        ]);
        const jSel = [
          vpJudgeRect(t23._pnlTYesBut0, sSel.panels.yes, { expectInk: true, slug: 'talent-yes' }),
          vpJudgeRect(t23._pnlTNoBut0, sSel.panels.no, { expectInk: true, slug: 'talent-no' }),
          vpJudgeRect(t23._pnlLimitTime, sSel.panels.clock, { expectInk: true, slug: 'talent-clock' }),
        ];
        const vSel = jSel.every((j) => j.verdict === 'pass') ? 'pass' : jSel.find((j) => j.verdict !== 'pass').verdict;
        say(`VP 23b talent-select: dev=${vpDevField(23, t23)} port=yes[${vpInkShort(sSel.panels.yes)}] no[${vpInkShort(sSel.panels.no)}] clock[${vpInkShort(sSel.panels.clock)}] text[${vpInkShort(sSel.panels.text)}] verdict=${vSel} | ${jSel.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || `pair=${selOpen.sel.pair} digit=${selOpen.sel.digit}`}`);
      }
    } catch (e) {
      say(`VP 23 talent: dev=- port=- verdict=KNOWN-DEFECT:vp-talent-unreached | 8350: ${String(e.message).slice(0, 100)}`);
    }
    // NAME TAG (form 2): staged 2013 ("정은창", 0xff627fa2; TXT precedent).
    try {
      await enterStagedBlock(page, base, 2013, input);
      const tag = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('text')) return { ok: true, value: v };
        return { ok: false, detail: `waits=${v.ds.rop6Waits} block=${v.ds.rop6Block}` };
      }, 60000, 'the 2013 text parks');
      const t2 = vpAnchored(2, ['_pnlNameTag', '_pnlText']);
      const sTag = await samplePanels(page, [
        { key: 'tag', ...t2._pnlNameTag },
        { key: 'text', ...t2._pnlText },
      ]);
      const jTag = vpJudgeRect(t2._pnlNameTag, sTag.panels.tag, { expectInk: true, slug: 'talk-tag' });
      say(`VP 2b nametag: dev=${vpDevField(2, t2)} port=tag[${vpInkShort(sTag.panels.tag)}] text[${vpInkShort(sTag.panels.text)}] verdict=${jTag.verdict} | ${jTag.reasons.join('+') || `text=${String(tag.ds.rop6Text || '').slice(0, 30)}`}`);
    } catch (e) {
      say(`VP 2b nametag: dev=- port=- verdict=KNOWN-DEFECT:vp-nametag-unreached | 2013: ${String(e.message).slice(0, 100)}`);
    }
    say('VP 15 itempop: dev=_pnlItemName@(400,365,723,45)#404(form15) port=- verdict=KNOWN-DEFECT:vp-itempop-unreached | no staged itempop block known (SW also unseen; op107/108 sites unmapped to a block)');
    say('VP 16 narr: dev=_pnlText@fullscreen(form16) port=- verdict=KNOWN-DEFECT:vp-narr-oneframe | mono releases the same tick (txt-mono-duration): a 1-frame surface, unsamplable by polled getImageData');
    say('VP 3b gameover: dev=_sgRestart@(514,363,262,81)#624(form3) port=- verdict=KNOWN-DEFECT:vp-gameover-unreached | no production death path (SW G6); the restart popup cannot be sampled unreached');
    say('VP CR credits: dev=SET_04-staff-roll(op189, no gameui form) port=- verdict=KNOWN-DEFECT:vp-credits-unreached | endings-only; out of staged-entry range (a mid-script mint cannot arm the staff session)');
    assert.deepEqual(errs, [], 'no page errors on the qte path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-qte-phone'] }, lines };
  },
};

// ------------------------------------------------------------------- case 5
// Phone theater: form 43 (+ popup 50) by production touch, sampled.

const rop6VpTheaterPhone = {
  id: 'rop6-vp-theater-phone',
  title: 'VP: phone theater mode — form 43 story list + name popup sampled numerically',
  layer: 'browser-live',
  tags: ['mobile', 'touch', 'rop6', 'game6', 'vp'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 600000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'touch';
    await driveToHub(page, base, input);
    let entered = null;
    for (let i = 0; i < 20; i += 1) {
      await tapDesign(page, HUB.theater.x, HUB.theater.y, input, 400);
      const s = await oracle(page);
      if ((s.ds.rop6MainmenuScreen || '').indexOf('theater:') === 0 && (s.ds.rop6Theater || '').indexOf('screen:43') === 0) { entered = s; break; }
      await page.waitForTimeout(1500);
    }
    if (!entered) {
      const s = await oracle(page);
      say(`VP 43 theater: dev=- port=- verdict=KNOWN-DEFECT:vp-theater-unopenable | refused=${s.ds.rop6TheaterRefused || s.ds.rop6MainmenuRefused || '-'}`);
      for (const id of [44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56]) say(`VP ${id} theater-${id}: dev=- port=- verdict=KNOWN-DEFECT:vp-theater-${id}-unentered | behind unentered 43`);
      assert.deepEqual(errs, [], 'no page errors on the theater path');
      return { coverage: { maps: [], endings: [], features: ['rop6-vp-theater-phone'] }, lines };
    }
    const t43 = vpAnchored(43, ['m_sgBGSkin', 'm_pnlItemList', 'm_sgStoryItem_Skin']);
    const s43 = await samplePanels(page, [
      { key: 'bg', ...t43.m_sgBGSkin },
      { key: 'list', ...t43.m_pnlItemList },
      { key: 'skin', ...t43.m_sgStoryItem_Skin },
    ]);
    const j43 = [
      vpJudgeRect(t43.m_sgBGSkin, s43.panels.bg, { expectInk: true, slug: 'theater-bg' }),
      vpJudgeRect(t43.m_pnlItemList, s43.panels.list, { expectInk: true, slug: 'theater-list' }),
    ];
    const v43 = j43.every((j) => j.verdict === 'pass') ? 'pass' : j43.find((j) => j.verdict !== 'pass').verdict;
    say(`VP 43 theater-story: dev=${vpDevField(43, t43)} port=bg[${vpInkShort(s43.panels.bg)}] list[${vpInkShort(s43.panels.list)}] skin[${vpInkShort(s43.panels.skin)}] verdict=${v43} | ${j43.map((j) => j.reasons.join('+')).filter(Boolean).join(';') || String(entered.ds.rop6Theater || '')}`);
    // Forms 44-56: authoring path (SW G3); name each as unentered.
    for (const id of [44, 45, 46, 47, 48, 49, 51, 52, 53, 54, 55, 56]) say(`VP ${id} theater-${id}: dev=- port=- verdict=KNOWN-DEFECT:vp-theater-${id}-unentered | authoring path not walkable by canvas taps (SW G3)`);
    // Form 50 NameEdit via the row-0 Create slot on the empty story list.
    // Device opens it unconditionally on Create-tap (no guards, mode byte
    // story-create): TheaterUI_StoryMenu::OnAction_StoryItem_CreateBtn
    // @T 0x23811d -> NameEditPopup::Create @T 0x22302c.
    try {
      const pre50 = await oracle(page);
      if (String(pre50.ds.rop6TheaterRows || '') !== '') throw new Error('story rows present; empty-list Create unreached');
      const hits0 = parseHits(pre50.ds.rop6TheaterHits || '');
      const create = hits0.find((h) => h.name === 'm_pnlStoryItem_Touch_CreateBtn');
      if (!create) throw new Error('no story Create twin in oracle');
      await tapDesign(page, create.x + (create.w >> 1), create.y + (create.h >> 1), input, 500);
      await poll(page, async () => {
        const v = await oracle(page);
        const th = String(v.ds.rop6Theater || '');
        return th.indexOf('screen:43+50') === 0 ? { ok: true, value: v } : { ok: false, detail: th };
      }, 30000, 'form 50 NameEdit popup opens');
      const t50 = vpAnchored(50, ['m_sgSkin', 'm_sgInputAreaBG', 'm_sgCreateBtn_Act', 'm_sgCloseBtn', 'm_pnlTitleArea', 'm_pnlInputTextArea', 'm_pnlNoticeTextArea']);
      const s50 = await samplePanels(page, [
        { key: 'skin', ...t50.m_sgSkin },
        { key: 'input', ...t50.m_sgInputAreaBG },
        { key: 'create', ...t50.m_sgCreateBtn_Act },
        { key: 'closeart', ...t50.m_sgCloseBtn },
        { key: 'title', ...t50.m_pnlTitleArea },
        { key: 'notice', ...t50.m_pnlNoticeTextArea },
      ]);
      const j50 = [
        vpJudgeRect(t50.m_sgSkin, s50.panels.skin, { expectInk: true, slug: 'theater50-skin' }),
        vpJudgeRect(t50.m_sgInputAreaBG, s50.panels.input, { expectInk: true, slug: 'theater50-input' }),
        vpJudgeRect(t50.m_sgCreateBtn_Act, s50.panels.create, { expectInk: true, slug: 'theater50-create' }),
        vpJudgeRect(t50.m_sgCloseBtn, s50.panels.closeart, { expectInk: true, slug: 'theater50-closeart' }),
        vpJudgeRect(t50.m_pnlTitleArea, s50.panels.title, { expectInk: true, slug: 'theater50-title' }),
        vpJudgeRect(t50.m_pnlNoticeTextArea, s50.panels.notice, { expectInk: true, slug: 'theater50-notice' }),
      ];
      const bad50 = j50.find((j) => j.verdict !== 'pass');
      const hits1 = parseHits((await oracle(page)).ds.rop6TheaterHits || '');
      const close = hits1.find((h) => h.name === 'm_pnlTouch_CloseBtn');
      if (!close) throw new Error('no popup Close twin in oracle');
      await tapDesign(page, close.x + (close.w >> 1), close.y + (close.h >> 1), input, 500);
      await poll(page, async () => {
        const v = await oracle(page);
        const th = String(v.ds.rop6Theater || '');
        return th.indexOf('screen:43:') === 0 ? { ok: true, value: v } : { ok: false, detail: th };
      }, 30000, 'form 50 popup closes back to 43');
      const v50 = bad50 ? bad50.verdict : 'pass';
      say(`VP 50 theater-nameedit: dev=${vpDevField(50, t50)} port=skin[${vpInkShort(s50.panels.skin)}] input[${vpInkShort(s50.panels.input)}] create[${vpInkShort(s50.panels.create)}] back=y verdict=${v50} | ${bad50 ? bad50.reasons.join('+') : 'popup chrome at anchored rects, closed via close twin'}`);
    } catch (e) {
      say(`VP 50 theater-nameedit: dev=- port=- verdict=KNOWN-DEFECT:vp-theater-50-popup | ${String(e.message).slice(0, 100)}`);
    }
    assert.deepEqual(errs, [], 'no page errors on the theater path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-theater-phone'] }, lines };
  },
};

// ------------------------------------------------------------------- case 6
// Desktop walk: title/hub/episode/talk/choice/HUD by mouse, 1:1 backing.

const rop6VpWalkDesktop = {
  id: 'rop6-vp-walk-desktop',
  title: 'VP: desktop production walk — title, hub, episode, talk, staged choice, HUD, sampled numerically',
  layer: 'browser-live',
  tags: ['rop6', 'game6', 'vp', 'desktop'],
  contextOptions: { ...DESKTOP_CONTEXT_OPTIONS },
  timeoutMs: 900000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    const base = String(baseUrl).replace(/\/+$/, '');
    await installAssets6Shim(page);
    const errs = collectErrors(page);
    const { lines, say } = makeLines(ctx);
    const input = 'mouse';
    const s0 = await bootFresh(page, base, '');
    assert.equal(s0.ds.rop6State, 'title', 'boot settles on the title');
    const t33 = vpAnchored(33, ['m_sgGameLogo', 'm_sgTouchNotice', 'm_sgBottomCredit']);
    const st = await samplePanels(page, [
      { key: 'logo', ...t33.m_sgGameLogo },
      { key: 'touch', ...t33.m_sgTouchNotice },
      { key: 'credit', ...t33.m_sgBottomCredit },
    ]);
    // [p6-VPF] VPF3: unphased desktop touch is meaningless (trough reads
    // blank) -- the phases loop below owns touch (bright/trough/ratio).
    const jt = [
      vpJudgeRect(t33.m_sgGameLogo, st.panels.logo, { expectInk: true, slug: 'd-title-logo' }),
    ];
    // [p6-VPF] VPF3: desktop is 1:1 backing, so the static credit box is
    // EXACT (device img6 box [8,8,284,24]@(494,733)): a 1px painter shift
    // flips this line. The n-band guards the modal first (device 3200).
    const r33d = [];
    const dc = st.panels.credit;
    const dcn = dc && dc.ink ? dc.ink.n : 0;
    if (!(dcn > 2000 && dcn < 4500)) r33d.push(`credit-n:${dcn}!=~3200`);
    else {
      const b = dc.ink.bbox;
      if (b[0] !== 502 || b[1] !== 741 || b[2] !== 778 || b[3] !== 757) r33d.push(`credit-box:${b.join(',')}!=502,741,778,757`);
    }
    const dlInk = st.panels.logo && st.panels.logo.ink;
    if (!dlInk || !dlInk.bbox || dlInk.bbox[0] > 300 || dlInk.bbox[1] > 250 || dlInk.bbox[2] < 900 || dlInk.bbox[3] < 400) {
      r33d.push(`logo-box:${dlInk && dlInk.bbox ? dlInk.bbox.join(',') : 'none'}`);
    }
    // [p6-VPF] VPF4: desktop phase SCAN (VPF3's fixed 4-phase sampler
    // aliased: the SAD>36-effective touch window is ~7 ticks wide and the
    // shine apex ~10, so 4 phases spanning 15 ticks can miss both -- the
    // desktop title DOES blink (touch max 457, period 30) and shine
    // (sub-rect core spread 26428); VPF3's "missing live parts" verdict
    // was an instrument artifact, and the suspected DP-memo defect in the
    // record is retracted. Scan 47 samples / 3-tick spacing / 138-tick
    // span (covers the 30-touch x4+ and the 134-shine fully; spacing 3
    // provably hits the 3-wide touch peak: any 3 consecutive ticks contain
    // every mod-3 residue). Touch bright = scan max (> 200, measured 457;
    // bbox (535,513,728,540) +-4, measured (537,514,732,540)); trough =
    // scan min (< 150 + bg black, measured 0); ratio > 3. Shine in the
    // phone's touch-free sub-rect (275,207,720,243): the full logo group
    // rect overlaps the touch text (y503-520 flips its bbox y1 455/520
    // with touch phase), so group-rect ink is touch-confounded, but core
    // (lum>100: touch text is dim) and avg are immune: core-diff max-min
    // > 12000 (measured 26428), avg lift > 8 (measured (20,23,23)),
    // bbox (282,215,988,441) +-16 (measured (275,214,995,450), static both
    // phases). (Also fixes a VPF3 bug: samplePanels returns bg/avg, never
    // .modal -- the old trough-modal/avg reads were undefined/0.)
    let dB = null; let dT = null; let dSMax = null; let dSMin = null;
    try {
      const vpfGd = async () => {
        const v = await oracle(page);
        const m = String(v.ds.rop6VpfTick || '').match(/g:(\d+)/);
        return m ? Number(m[1]) : 0;
      };
      const g0 = await vpfGd();
      const t33r = vpAnchored(33, ['m_sgTouchNotice']);
      const touchRect = t33r.m_sgTouchNotice;
      for (let k = 0; k < 47; k += 1) {
        if (k > 0) {
          await poll(page, async () => {
            const n = await vpfGd();
            return n >= g0 + k * 3 ? { ok: true, value: n } : { ok: false, detail: `g=${n}` };
          }, 25000, `desktop title tick ${g0 + k * 3}`);
        }
        const s = await samplePanels(page, [
          { key: 'touch', ...touchRect },
          { key: 'shine', x: 275, y: 207, w: 720, h: 243 },
        ]);
        const tp = s.panels.touch; const sp = s.panels.shine;
        if (!tp || !sp) continue;
        const tn = tp.ink ? tp.ink.n : 0;
        if (!dB || tn > dB.n) dB = { n: tn, ink: tp.ink, g: g0 + k * 3 };
        if (!dT || tn < dT.n) dT = { n: tn, bg: tp.bg, g: g0 + k * 3 };
        const sc = sp.ink && sp.ink.core ? sp.ink.core.n : 0;
        if (!dSMax || sc > dSMax.c) dSMax = { c: sc, ink: sp.ink, avg: sp.avg, g: g0 + k * 3 };
        if (!dSMin || sc < dSMin.c) dSMin = { c: sc, avg: sp.avg, g: g0 + k * 3 };
      }
      if (!dB || !(dB.n > 200)) r33d.push(`d-touch-bright-n:${dB ? dB.n : 'none'}!>200@${dB ? dB.g : '-'}`);
      else {
        const b = dB.ink.bbox;
        if (Math.abs(b[0] - 535) > 4 || Math.abs(b[1] - 513) > 4 || Math.abs(b[2] - 728) > 4 || Math.abs(b[3] - 540) > 4) r33d.push(`d-touch-bright-box:${b.join(',')}!=535,513,728,540`);
      }
      if (!dT || !(dT.n < 150)) r33d.push(`d-touch-trough-n:${dT ? dT.n : 'none'}!~0@${dT ? dT.g : '-'}`);
      else if (!dT.bg || dT.bg[0] !== 0 || dT.bg[1] !== 0 || dT.bg[2] !== 0) r33d.push(`d-touch-trough-bg:${dT.bg ? dT.bg.join(',') : 'none'}!=0,0,0`);
      if (!dB || !dT || !(dB.n > Math.max(dT.n, 1) * 3)) r33d.push(`d-touch-ratio:${dB ? dB.n : '?'}/${dT ? dT.n : '?'}<3x`);
      const scDiff = dSMax && dSMin ? dSMax.c - dSMin.c : -1;
      if (!(scDiff > 12000)) r33d.push(`d-shine-core:${dSMax ? dSMax.c : '?'}/${dSMin ? dSMin.c : '?'}!>12000`);
      else {
        const b = dSMax.ink.bbox;
        if (Math.abs(b[0] - 282) > 16 || Math.abs(b[1] - 215) > 16 || Math.abs(b[2] - 988) > 16 || Math.abs(b[3] - 441) > 16) r33d.push(`d-shine-box:${b.join(',')}!=282,215,988,441`);
      }
      const sAvgD = dSMax && dSMin && dSMax.avg && dSMin.avg ? [0, 1, 2].map((c) => Math.abs(dSMax.avg[c] - dSMin.avg[c])) : [0, 0, 0];
      if (!(sAvgD[0] > 8 || sAvgD[1] > 8 || sAvgD[2] > 8)) r33d.push(`d-shine-avg:${sAvgD.join(',')}<8`);
    } catch (e) {
      r33d.push(`dscan-unread:${String(e.message).slice(0, 40)}`);
    }
    const v33dextra = r33d.length === 0 ? null : `defect:${r33d.join('+')}`;
    const vt = v33dextra || (jt.every((j) => j.verdict === 'pass') ? 'pass' : jt.find((j) => j.verdict !== 'pass').verdict);
    say(`VP 33d title: dev=${vpDevField(33, t33)} port=${st.W}x${st.H} logo[${vpInkShort(st.panels.logo)}] touch[${vpInkShort(st.panels.touch)}] credit[${vpInkShort(st.panels.credit)}] dscan[tB=${dB ? dB.n : '?'}/tT=${dT ? dT.n : '?'}/sC=${dSMax ? dSMax.c : '?'}-${dSMin ? dSMin.c : '?'}] verdict=${vt} | ${[...jt.map((j) => j.reasons.join('+')), ...r33d].filter(Boolean).join(';') || 'desktop title sampled'}`);
    await driveToHub(page, base, input);
    await poll(page, async () => {
      const o = await oracle(page);
      return /^hub:/.test(o.ds.rop6Mainmenu || '') ? { ok: true, value: o } : { ok: false, detail: `hub=${o.ds.rop6Mainmenu}` };
    }, 60000, 'the hub mounts');
    const t25 = vpAnchored(25, ['m_pnlTouch_PostBoxBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_EpisodeSelectBtn', 'm_sgBottomBG']);
    const sh = await samplePanels(page, [
      { key: 'postboxDev', ...t25.m_pnlTouch_PostBoxBtn },
      { key: 'episode', ...t25.m_pnlTouch_EpisodeSelectBtn },
      { key: 'bottomBG', ...t25.m_sgBottomBG },
    ]);
    const pbSliver = await standinBar(page, 124, 0, 84, 24);
    const pbDevBar = await standinBar(page, 10, 699, 208, 69);
    const pbStandinTop = vpIsFill(pbSliver, [42, 42, 51]);
    const pbStandinDev = vpIsStandin(pbDevBar);
    const hubPaint = (await oracle(page)).ds.rop6MainmenuPaint || '-';
    const hubReasons = [];
    if (!pbStandinDev && pbStandinTop) hubReasons.push('postbox-standin-at-authored-sliver-not-anchored');
    else if (!pbStandinDev && !pbStandinTop) hubReasons.push('postbox-standin-missing-both');
    const washD = (c) => Math.abs(c[0] - 16) + Math.abs(c[1] - 16) + Math.abs(c[2] - 24);
    const remnant = pbStandinTop && washD(pbDevBar.fill) > 36;
    if (remnant) hubReasons.push('remnant-nonwash-at-device-button');
    const jh = [
      vpJudgeRect(t25.m_pnlTouch_EpisodeSelectBtn, sh.panels.episode, { expectInk: true, slug: 'd-hub-episode' }),
    ];
    const vh = remnant ? 'KNOWN-DEFECT:vp-d-hub-remnant' : (hubReasons.length > 0 ? 'KNOWN-DEFECT:vp-d-hub-authored-layout' : (jh[0].verdict === 'pass' ? 'pass' : jh[0].verdict));
    say(`VP 25d hub: dev=${vpDevField(25, t25)} port=paint[${hubPaint}] sliver[${vpBarShort(pbSliver)}] devbtn[${vpBarShort(pbDevBar)}] postboxDev[${vpInkShort(sh.panels.postboxDev)}] episode[${vpInkShort(sh.panels.episode)}] bottomBG[${vpInkShort(sh.panels.bottomBG)}] verdict=${vh} | ${[...hubReasons, ...jh.map((j) => j.reasons.join('+'))].filter(Boolean).join(';') || 'desktop hub sampled'}`);
    // Episode fresh + New Game talk + staged choice + HUD.
    await tapDesign(page, HUB.episode.x, HUB.episode.y, input, 700);
    await poll(page, async () => {
      const v = await oracle(page);
      const ok = v.ds.rop6State === 'episode' && v.ds.rop6EpisodeReady === 'forms:28,25';
      return ok ? { ok: true, value: v } : { ok: false, detail: `state=${v.ds.rop6State} ready=${v.ds.rop6EpisodeReady}` };
    }, 30000, 'the episode screen is up');
    const t28 = vpAnchored(28, ['m_pnlMissionListArea', 'm_pnlTitleArea']);
    const s28 = await samplePanels(page, [
      { key: 'list', ...t28.m_pnlMissionListArea },
      { key: 'title', ...t28.m_pnlTitleArea },
    ]);
    const j28 = vpJudgeRect(t28.m_pnlMissionListArea, s28.panels.list, { contain: true, slug: 'd-episode-list' });
    say(`VP 28d episode: dev=${vpDevField(28, t28)} port=list[${vpInkShort(s28.panels.list)}] title[${vpInkShort(s28.panels.title)}] verdict=${j28.verdict} | ${j28.reasons.join('+') || 'desktop episode sampled'}`);
    await tapDesign(page, 74, 20, input, 900);
    s0.ds = (await oracle(page)).ds;
    assert.equal(s0.ds.rop6State, 'play', 'entry-new enters play by mouse');
    let talk = null;
    for (let i = 0; i < 30; i += 1) {
      const w = await oracle(page);
      if ((w.ds.rop6Waits || '').includes('text')) { talk = w; break; }
      await tapDesign(page, 640, 384, input, 250);
    }
    if (!talk) {
      say('VP 2d talk: dev=- port=- verdict=KNOWN-DEFECT:vp-d-talk-no-wait | no text wait in 30 clicks');
    } else {
      const t2 = vpAnchored(2, ['_pnlText', '_sgTalkBack']);
      const s2 = await samplePanels(page, [
        { key: 'text', ...t2._pnlText },
        { key: 'back', ...t2._sgTalkBack },
      ]);
      const line1 = (talk.ds.rop6Text || '').indexOf('7') === 0;
      const j2 = vpJudgeRect(t2._pnlText, s2.panels.text, { expectInk: true, slug: 'd-talk-text' });
      say(`VP 2d talk: dev=${vpDevField(2, t2)} port=text[${vpInkShort(s2.panels.text)}] back[${vpInkShort(s2.panels.back)}] verdict=${j2.verdict} | ${j2.reasons.join('+') || `line1=${line1 ? 'y' : 'n'}`}`);
    }
    await enterStagedBlock(page, base, 3010, input);
    {
      const o = await poll(page, async () => {
        const v = await oracle(page);
        if ((v.ds.rop6Waits || '').includes('choice') && v.ds.rop6ChoiceHits) return { ok: true, value: v };
        if ((v.ds.rop6Waits || '').includes('text')) {
          try { await tapDesign(page, 640, 384, input, 200); } catch { /* next poll */ }
        }
        return { ok: false, detail: `waits=${v.ds.rop6Waits}` };
      }, 90000, 'the 3010 choice parks');
      const rows = parseHits(o.ds.rop6ChoiceHits).filter((rr) => rr.name.indexOf('row') === 0);
      const t4 = vpAnchored(4, ['_pnlAns0', '_pnlAns1']);
      const s4 = await samplePanels(page, [
        { key: 'ans0', ...t4._pnlAns0 },
        { key: 'ans1', ...t4._pnlAns1 },
      ]);
      const j4 = [
        vpJudgeRect(t4._pnlAns0, s4.panels.ans0, { expectInk: true, slug: 'd-choice-ans0' }),
        vpJudgeRect(t4._pnlAns1, s4.panels.ans1, { expectInk: true, slug: 'd-choice-ans1' }),
      ];
      const bandEnd = rows[0] ? rows[0].x + rows[0].w : 712;
      const inkPast = [s4.panels.ans0, s4.panels.ans1].some((s) => s && s.ink && s.ink.n > 0 && s.ink.bbox[2] > bandEnd + TOL_EDGE);
      const bandReasons = inkPast ? [`text-past-band:${bandEnd}`] : [];
      const v4t = j4.every((j) => j.verdict === 'pass') ? null : j4.find((j) => j.verdict !== 'pass');
      const v4 = bandReasons.length > 0 ? 'KNOWN-DEFECT:vp-d-choice-band' : (v4t ? v4t.verdict : 'pass');
      say(`VP 4/5d choice: dev=${vpDevField(4, t4)} portRows=${rows.map((r) => `${r.x},${r.y},${r.w},${r.h}`).join(' ')} ans0[${vpInkShort(s4.panels.ans0)}] ans1[${vpInkShort(s4.panels.ans1)}] verdict=${v4} | ${[...bandReasons, ...j4.map((j) => j.reasons.join('+'))].filter(Boolean).join(';') || 'desktop 3010 sampled'}`);
    }
    assert.deepEqual(errs, [], 'no page errors on the desktop path');
    return { coverage: { maps: [], endings: [], features: ['rop6-vp-walk-desktop'] }, lines };
  },
};

export const cases = [
  rop6VpWalkPhone,
  rop6VpIngamePhone,
  rop6VpMinigamePhone,
  rop6VpQtePhone,
  rop6VpTheaterPhone,
  rop6VpWalkDesktop,
];
