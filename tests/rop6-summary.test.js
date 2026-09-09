/**
 * RoP6 (회색도시 2) Summary screen (gap G3) — story recaps per episode.
 * Real SET_18 rows, real switch bits, real form-19 bytes; every behaviour
 * cites the guest binary (see src/ui/rop6/summary.js + the CB record).
 * Run: node --test tests/rop6-summary.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Tables, getRoP6Text } from '../src/game/rop6/tables.js';
import {
  mountRoP6SummaryScreen, rop6AnchorAdjustPanel, rop6SummaryBitGet,
  rop6SummaryHasValid, rop6SummaryWindow, rop6SummaryRestX0,
  rop6AdjustFormTree, rop6DeltaFrameInit, rop6DeltaFrameUpdate,
  rop6DeltaFrameDisplay, rop6ScrollEasingWindow, rop6ZoomScale100,
  ROP6_SUMMARY_RECTS, ROP6_SUMMARY_TEXT_COLORS,
} from '../src/ui/rop6/summary.js';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { planRoP6Summary, paintRoP6Summary, loadRoP6SummaryArt, planRoP6SummaryPaint, paintRoP6SummaryPlan, ROP6_SUMMARY_CHROME, ROP6_SUMMARY_TEXT_STYLE } from '../src/render/rop6/summary-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

const ffds = (s) => [...s].filter((ch) => ch === '\uFFFD').length; // decode-based: compare the real char, count must be exact
const setBit = (pool, idx) => { pool[idx >> 3] |= 1 << (7 - (idx & 7)); }; // MSB-first @0x1501aa

function makeCtx(w = 1280, h = 768) {
  const ink = new Uint8Array(w * h);
  return {
    ink, texts: [],
    setFill() {},
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) ink[yy * w + xx] = 1;
    },
    text(str, x, y, rw, rh) {
      this.texts.push(String(str));
      this.fillRect(x, y, Math.min(rw, 40), Math.min(rh, 12));
    },
    drawImage(art, x, y, rw, rh) { this.fillRect(x, y, rw, rh); void art; },
  };
}
const inkPx = (ctx) => ctx.ink.reduce((a, b) => a + b, 0);

test('rop6 summary: SET_18 decodes to 222 typed rows; page fmt is SET_07 row 20', () => {
  const s = T.sheets.SET_18;
  assert.equal(s.count, 222);
  assert.equal(s.stride, 16);
  const dv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const perEpi = [0, 0, 0, 0, 0, 0];
  let minImg = Infinity;
  let maxImg = -Infinity;
  let empty = 0;
  for (let r = 0; r < s.count; r += 1) {
    const epi = dv.getUint16(r * 16, true);
    assert.ok(epi <= 5, `row ${r} epi ${epi} passes the u16<=5 gate @0x157a54-5a`);
    perEpi[epi] += 1;
    const img = dv.getInt16(r * 16 + 2, true);
    if (img < minImg) minImg = img;
    if (img > maxImg) maxImg = img;
    for (const slot of [1, 2, 3]) {
      const t = getRoP6Text(T, dv.getUint32(r * 16 + slot * 4, true));
      if (!t.length) empty += 1;
      assert.equal(ffds(t), 0, `row ${r} slot ${slot} UTF-8 clean`);
    }
  }
  assert.deepEqual(perEpi, [21, 29, 27, 44, 49, 52]);
  assert.equal(empty, 0);
  assert.ok(minImg >= 0 && maxImg > minImg);
  // Page fmt: [[Xls]+0x18]+0x50 = SET_07 row 20 (stride 4); `ldr r1,[r3,#0x50]` @0x156b10.
  const s7 = T.sheets.SET_07;
  const d7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const off = d7.getUint32(20 * s7.stride, true);
  assert.equal(off, 205545);
  const fmt = getRoP6Text(T, off);
  assert.deepEqual([...fmt].map((c) => c.codePointAt(0)), [0x25, 0x64, 0xbd80, 0x20, 0x25, 0x2e, 0x32, 0x64, 0x2e]);
});

test('rop6 summary: anchor legs reproduce the native math on shipped bytes', () => {
  const P = { w: 1280, h: 768 };
  // Inputs here are the leg's already-stored rects (at zoom 100 the
  // Construct bypass stores authored values raw, negatives included).
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -639, y: -196, w: 368, h: 384 }, P, 0x44), { x: 1, y: 188, w: 368, h: 384 }); // prev twin @2392
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 285, y: -196, w: 355, h: 384 }, P, 0x44), { x: 925, y: 188, w: 355, h: 384 }); // next twin @2424
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -191, y: 21, w: 356, h: 35 }, P, 0x40).x, 449); // top text @1760
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 0, y: 166, w: 98, h: 63 }, P, 0x80).x, 1182); // bookmark right
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 259, y: 35, w: 760, h: 100 }, P, 0x08).y, 633); // body bottom
  assert.deepEqual(rop6AnchorAdjustPanel({ x: 317, y: 217, w: 640, h: 35 }, P, 0x08).y, 516); // quote bottom
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -500, y: 12, w: 1000, h: 21 }, P, 0x48), { x: 140, y: 735, w: 1000, h: 21 }); // scrollpage
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -4, y: 0, w: 135, h: 106 }, P, 0x00), { x: -4, y: 0, w: 135, h: 106 }); // cancel stays
  // Form 2's oversized anonymous panel @76 exercises a negative centre
  // numerator: (1280 + 1 - 1380) / 2 truncates to -49, not -50.
  assert.deepEqual(rop6AnchorAdjustPanel({ x: -49, y: -4, w: 1380, h: 254 }, P, 0x78),
    { x: -49, y: 518, w: 1380, h: 254 });
  // Round-10 legs on shipped rows from sibling CF forms (same engine fn).
  assert.deepEqual( // 0x90 x-snap: form-15 item name @404, r8=400
    rop6AnchorAdjustPanel({ x: 157, y: 365, w: 723, h: 45 }, P, 0x90, { r8: 400, r7: 0 }),
    { x: 400, y: 365, w: 723, h: 45 },
  );
  assert.deepEqual( // 0x77 true-centre no-op: form-3 popback parent @104
    rop6AnchorAdjustPanel({ x: 118, y: 122, w: 1045, h: 525 }, P, 0x77), { x: 118, y: 122, w: 1045, h: 525 },
  );
  assert.deepEqual( // 0x88 right-bottom: form-2 skip twin @868
    rop6AnchorAdjustPanel({ x: 0, y: 0, w: 100, h: 53 }, P, 0x88), { x: 1180, y: 715, w: 100, h: 53 },
  );
  assert.deepEqual( // 0x01 h-fill: form-29 scroll body @332 under its 662-tall parent, r7=9
    rop6AnchorAdjustPanel({ x: 0, y: 9, w: 34, h: 644 }, { w: 34, h: 662 }, 0x01, { r8: 0, r7: 9 }),
    { x: 0, y: 9, w: 34, h: 644 },
  );
  assert.deepEqual( // 0x80 with nonzero x: form-29 scrollbar @228 (the CB 2x term is refused)
    rop6AnchorAdjustPanel({ x: 14, y: 21, w: 34, h: 662 }, P, 0x80), { x: 1232, y: 21, w: 34, h: 662 },
  );
  assert.throws(() => rop6AnchorAdjustPanel({ x: 0, y: 0, w: 8, h: 8 }, P, 0x60), /rop6-anchor-leg-unreached/);
});

test('rop6 summary: mount opens the last tab on its last node (Appear @0x157858)', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 1); // epi 0 rows
  setBit(pool, 21); setBit(pool, 22); setBit(pool, 23); // epi 1 rows (21..49)
  assert.equal(rop6SummaryBitGet(pool, 0), 1);
  assert.equal(rop6SummaryBitGet(pool, 2), 0);
  assert.equal(rop6SummaryBitGet(pool, -1), -1); // idx<0 guard: `cmp #0` @0x152698 + `blt` @0x1526a0
  assert.ok(rop6SummaryHasValid(pool, 222));
  assert.ok(!rop6SummaryHasValid(new Uint8Array(63), 222));
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.equal(scr.tabCount(), 2); // clamp(maxEpi+1) @0x157982-8e
  assert.equal(scr.tab(), 1); // last tab @0x1578a2-8b0
  assert.deepEqual(scr.nodes(), [21, 22, 23]); // ascending unlocked @0x157a36-5a
  assert.equal(scr.sel(), 2); // last node @0x1578ca-8dc
  assert.equal(scr.page(), '2부 03.'); // sprintf(fmt, tab+1, sel+1): fmt @0x156b10, call @0x156b12-2c
  for (const f of [scr.title(), scr.quote(), scr.body()]) {
    assert.ok(f.length > 0);
    assert.equal(ffds(f), 0);
  }
  assert.ok(scr.imageSet() >= 0); // s16 row+2 for LoadImgSet @0x157374
});

test('rop6 summary: tab taps switch / hide / refuse exactly like the device', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.deepEqual(scr.tapTab(6).refusal, 'rop6-summary-tab-oob'); // `cmp #5; bhi` @0x1577ec
  assert.deepEqual(scr.tapTab(1).why, 'same-tab'); // head no-op @0x15771c-2e
  assert.deepEqual(scr.tapTab(4).why, 'tab-hidden'); // Show(0) @0x1579f8-10
  const r = scr.tapTab(0);
  assert.equal(r.kind, 'tab');
  assert.equal(scr.tab(), 0);
  assert.equal(scr.sel(), 0); // ChangeSelectedNode(0,1) after rebuild
  assert.equal(scr.page(), '1부 01.');
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  assert.equal(empty.tab(), 0); // one tab, zero nodes
  assert.equal(empty.sel(), -1); // ChangeSelectedNode(-1,1) clears @0x156a8a
  assert.equal(empty.page(), '');
});

test('rop6 summary: scroll hold steps nodes over 9-frame ticks, clamps at ends', () => {
  const pool = new Uint8Array(63);
  for (const r of [21, 22, 23, 24]) setBit(pool, r);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  assert.equal(scr.sel(), 3); // Appear opens the LAST node @0x1578ca-8dc
  assert.deepEqual(rop6SummaryWindow(0, 4), { first: 0, last: 1 }); // GetDrawItemIndex @0x19cdb5
  assert.deepEqual(rop6SummaryWindow(2, 4), { first: 1, last: 3 });
  assert.equal(rop6SummaryWindow(0, 0), null);
  assert.equal(rop6SummaryRestX0(0, 4), 0);
  assert.equal(rop6SummaryRestX0(2, 4), -542);
  assert.equal(scr.appear(), 0); // DeltaFrame starts at 0 (__Appear @0x15793e)
  assert.equal(scr.pressScroll(-1).why, 'appear'); // gated until [0x2a8]>99 @0x156912
  for (let i = 0; i < 10; i += 1) scr.tick(); // Init(0,100,10): +10/frame
  assert.equal(scr.appear(), 100);
  assert.equal(scr.pressScroll(-1).arm, 1); // prev arms [0x298]=1: CheckArea==1 @0x156920
  const t1 = scr.tick();
  assert.equal(t1.kind, 'glide-start'); // arm starts the 9-frame glide @0x19e5cd
  assert.equal(scr.sel(), 3); // the cursor commits at glide END, not at arm time
  for (let i = 0; i < 8; i += 1) scr.tick();
  const tEnd = scr.tick(); // 9th frame: commit + scroll-end sound intent @0x19d10c
  assert.equal(tEnd.kind, 'ticked');
  assert.equal(scr.sel(), 2);
  assert.equal(tEnd.sound, 'rop6-summary-scrollend-unresolved');
  scr.tick(); // hold re-arms (arm persists until release): next glide starts
  assert.equal(scr.sel(), 2); // ...but has not committed yet
  for (let i = 0; i < 9; i += 1) scr.tick();
  assert.equal(scr.sel(), 1);
  scr.releaseScroll(); // the 0-store heads @0x15690e/@0x15693a
  assert.equal(scr.scrollArm(), 0);
  scr.tick();
  assert.equal(scr.sel(), 1); // disarmed: no motion
  const btns = scr.scrollButtons();
  assert.deepEqual(btns.prev, { shown: true, state: 1 }); // VPF3: shown = slot 1 (ProcessTick @0x246e7a)
  assert.deepEqual(btns.next, { shown: true, state: 1 });
  scr.pressScroll(-1);
  for (let i = 0; i < 11; i += 1) scr.tick();
  assert.equal(scr.sel(), 0);
  scr.pressScroll(-1);
  scr.tick();
  assert.deepEqual(scr.scrollButtons().prev, { shown: false, state: 2 }); // end leg @0x156bb2
});

test('rop6 summary: point taps hit tabs, twins, cancel; start/continue stay dead', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  const t0 = scr.tap(1200, 180); // tab 0 twin (1182,166,98,63)
  assert.equal(t0.cell, 'tab0');
  assert.equal(t0.kind, 'tab');
  // Tab 2's twin (1182,309,98,63) is hidden (tabCount 2) so the tap falls
  // through to the scroll-next twin beneath it (bit15 gate @0x1bd546).
  const th = scr.tap(1200, 330);
  assert.equal(th.cell, 'next');
  const pv = scr.tap(100, 300); // prev twin (2,189,368,384)
  assert.equal(pv.cell, 'prev');
  const nx = scr.tap(1000, 300); // next twin (925,189,355,384)
  assert.equal(nx.cell, 'next');
  const cc = scr.tap(50, 50); // cancel twin (-3,0,135,106)
  assert.deepEqual([cc.kind, cc.to], ['close', 'mainmenu']); // Create(0) @0x191096
  const emb = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  assert.equal(emb.tap(50, 50).to, 'parent'); // Create(1) @0x178dbe
  const dead = scr.tap(600, 450); // start/continue rect (hidden)
  assert.equal(dead.kind, 'none'); // stubs @0x155e71-7d, no shower
  assert.equal(scr.tap(700, 700).kind, 'none');
});

test('rop6 summary: paint plans real content; pixels land; blank fails', async () => {
  const pool = new Uint8Array(63);
  for (const r of [21, 22, 23]) setBit(pool, r);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1 });
  const plan = planRoP6Summary(scr);
  assert.equal(plan.tabs.filter((t) => t.shown).length, 2);
  assert.ok(plan.tabs[1].active);
  assert.equal(plan.texts.length, 4);
  assert.ok(plan.texts.every((t) => t.str.length > 0 && t.color === ROP6_SUMMARY_TEXT_COLORS[t.role]));
  assert.ok(plan.film.length >= 1 && plan.film.length <= 3); // [sel-1, sel+1]
  assert.ok(plan.film.some((f) => f.scale === 100));
  const ctx = makeCtx();
  const res = paintRoP6Summary(ctx, plan, { get: () => null });
  assert.ok(res.texts === 4 && res.frames === plan.film.length && res.fills > 0);
  assert.ok(inkPx(ctx) > 20000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.some((t) => t.includes('부 0'))); // page string painted
  // Empty pool: no texts, no frames — a blank buffer FAILS the ink bar.
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  const ectx = makeCtx();
  const eres = paintRoP6Summary(ectx, planRoP6Summary(empty), { get: () => null });
  assert.equal(eres.texts, 0);
  assert.equal(eres.frames, 0);
  assert.ok(inkPx(ectx) < inkPx(ctx), 'empty screen paints strictly less ink');
  // Refusals never throw.
  assert.deepEqual(await loadRoP6SummaryArt(-1, async () => null), { refusal: 'rop6-summary-art-bad-set:-1' });
  assert.deepEqual(await loadRoP6SummaryArt(790, null), { refusal: 'rop6-summary-art-no-loader' });
  assert.ok((await loadRoP6SummaryArt(99999, async () => { throw new Error('nope'); })).refusal.includes('rop6-summary-art-missing'));
  // Real art through the real loader: the first epi-1 node set ships pixels.
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const art = await loadRoP6SummaryArt(scr.imageSet(), loader.loadImage);
  assert.ok(!art.refusal, `art refusal: ${art.refusal}`);
  assert.ok(art.opaquePx > 1000, `set ${art.set}/0 opaque ${art.opaquePx}`);
});

test('rop6 summary: zoom-100 scale; no CF panel align needs a refused leg', () => {
  for (const v of [0, 21, 98, 356, 1000, 1144, 1280]) {
    assert.equal(rop6ZoomScale100(v), v); // zoom 1.0 stores authored coordinates raw
  }
  for (const v of [-639, -500, -191, -4, -1]) {
    // [P6-B003 audit codex A-01] zoom 1.0 is INSIDE the Construct bypass
    // band (0.99999f..1.00001f, pool 0x3f7fff58/0x3f800054 in both guest
    // builds), so negatives store RAW too (-639 -> -639, not -638); the
    // old trunc(v+0.5) pins missed the bypass branch (@0x242abe raw stores).
    assert.equal(rop6ZoomScale100(v), v);
  }
  const seen = new Set();
  for (const fi of [1, 2, 5, 6, 14, 15, 18, 28, 30, 39, 40]) { // every CF form
    const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${fi}.bin`)));
    const form = parseRoP6Form(bytes, { formIndex: fi });
    const adj = rop6AdjustFormTree(form, bytes); // throws on a refused leg
    assert.ok(adj.size > 0);
    const walk = (cs) => {
      for (const c of cs) {
        if (c.kindName === 'Panel' || c.kind === 8) seen.add(bytes[c.offset + 0x15]);
        if (c.children) walk(c.children);
      }
    };
    walk(form.children);
  }
  for (const a of seen) { // none fires a keep-2 quarter leg
    const xk = (a >> 4) & 3; const yk = a & 3;
    const xm = (a >> 6) & 3; const ym = (a >> 2) & 3;
    assert.ok(!(xk === 2 && xm !== 0), `align 0x${a.toString(16)} fires x keep-2`);
    assert.ok(!(yk === 2 && ym !== 0), `align 0x${a.toString(16)} fires y keep-2`);
  }
});

test('rop6 summary: tree adjust reproduces the baked runtime rects from form-19 bytes', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_18.bin')));
  const form = parseRoP6Form(bytes, { formIndex: 18 });
  const adj = rop6AdjustFormTree(form, bytes);
  const at = (off) => {
    const r = adj.get(off);
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  };
  assert.deepEqual(at(276), { ...ROP6_SUMMARY_RECTS.cutin }); // film BG
  assert.deepEqual(at(2360), { ...ROP6_SUMMARY_RECTS.cutinTouch });
  assert.deepEqual(at(2392), { ...ROP6_SUMMARY_RECTS.scrollPrev });
  assert.deepEqual(at(2424), { ...ROP6_SUMMARY_RECTS.scrollNext });
  assert.deepEqual(at(2712), { ...ROP6_SUMMARY_RECTS.cancel });
  assert.deepEqual(at(1760), { ...ROP6_SUMMARY_RECTS.page });
  assert.deepEqual(at(1792), { ...ROP6_SUMMARY_RECTS.title });
  assert.deepEqual(at(1824), { ...ROP6_SUMMARY_RECTS.body });
  assert.deepEqual(at(1856), { ...ROP6_SUMMARY_RECTS.quote });
  assert.deepEqual(at(1888), { ...ROP6_SUMMARY_RECTS.scrollPage });
  [560, 760, 960, 1160, 1360, 1560].forEach((off, i) => {
    assert.deepEqual(at(off), { ...ROP6_SUMMARY_RECTS.tabs[i] }, `tab ${i} panel @${off}`);
  });
  [2456, 2488, 2520, 2552, 2584, 2616].forEach((off, i) => {
    assert.deepEqual(at(off), { ...ROP6_SUMMARY_RECTS.tabs[i] }, `tab ${i} twin @${off}`);
  });
});

test('rop6 summary: DeltaFrame ramps 0->100 in 10 ticks; easing window sums exact', () => {
  const df = rop6DeltaFrameInit(0, 100, 10); // __Appear @0x15793e
  assert.equal(df.rate, 10);
  const seen = [];
  for (let i = 0; i < 10; i += 1) { rop6DeltaFrameUpdate(df); seen.push(rop6DeltaFrameDisplay(df)); }
  assert.deepEqual(seen, [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  const out = rop6DeltaFrameInit(100, 0, 10); // __Disappear @0x156894
  for (let i = 0; i < 10; i += 1) rop6DeltaFrameUpdate(out);
  assert.equal(rop6DeltaFrameDisplay(out), 0);
  const win = rop6ScrollEasingWindow([1, 1, 1, 1, 1, 1, 1, 1, 1], 155, 155 / 9);
  assert.equal(win.length, 9);
  assert.equal(win.reduce((a, b) => a + b, 0), 155); // the @0x1563ec-@0x1563f2 correction
  assert.ok(win.every((v) => v >= 16 && v <= 18)); // near-uniform under a uniform scale
  assert.throws(() => rop6ScrollEasingWindow([1, 2], 9, 1), /nine weights/);
});

// [p6-VPF] F3: the mode paint plan — chrome blobs, film stills, four strings.
test('rop6 summary VPF: ops plan pins blobs, stills and theater text styles', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 1);
  setBit(pool, 21); setBit(pool, 22); setBit(pool, 23);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  assert.equal(scr.tabCount(), 2);
  assert.equal(scr.tab(), 1); // __Appear opens the last tab on its last node
  const { ops, refused } = planRoP6SummaryPaint(scr);
  assert.deepEqual(refused, []);
  const blobs = ops.filter((o) => o.t === 'blob');
  const byName = new Map(blobs.map((o) => [o.name, o]));
  // Chrome at the anchored origins (cascade-verified this round).
  assert.deepEqual([byName.get('filmBg').off, byName.get('filmBg').x, byName.get('filmBg').y], [228, 0, 112]);
  assert.deepEqual([byName.get('topBg').off, byName.get('topBg').x, byName.get('topBg').y], [428, 369, 0]);
  assert.deepEqual([byName.get('bottomBg').off, byName.get('bottomBg').x, byName.get('bottomBg').y], [512, 179, 597]);
  assert.deepEqual([byName.get('bookmarkBg').off, byName.get('bookmarkBg').x, byName.get('bookmarkBg').y], [344, 1174, 160]);
  assert.equal(byName.get('cancel').off, 2256);
  // Tabs: only tabCount painted; active Act, the rest NoAct.
  assert.equal(byName.get('tab1Act').off, ROP6_SUMMARY_CHROME.tabs[1].act);
  assert.equal(byName.get('tab0NoAct').off, ROP6_SUMMARY_CHROME.tabs[0].noAct);
  assert.ok(!byName.has('tab2NoAct') && !byName.has('tab5NoAct'));
  // Stills: the window's sets at the fit boxes (byte-proven frames).
  const stills = ops.filter((o) => o.t === 'still');
  assert.ok(stills.length >= 1 && stills.length <= 3);
  assert.ok(stills.every((o) => o.rectProof === 'byte' && o.set >= 790 && o.set <= 1801));
  const sel = stills.find((o) => o.w === 512 && o.h === 384);
  assert.ok(sel, 'the selected node fills the 512x384 fit box');
  // Scroll: sel is last -> prev shown state 1, next hidden.
  assert.deepEqual([byName.get('scrollPrev').state, byName.has('scrollNext')], [1, false]);
  // Texts: centered, theater slots + colors + align 0x12.
  const texts = new Map(ops.filter((o) => o.t === 'text').map((o) => [o.area, o]));
  assert.equal(texts.size, 4);
  assert.deepEqual([texts.get('title').x, texts.get('title').y, texts.get('title').slot, texts.get('title').mode, texts.get('title').color],
    [449 + 178, 58 + 22, 0, 0x12, 0xffc9e5e5]);
  assert.deepEqual([texts.get('page').slot, texts.get('page').mode, texts.get('page').color], [1, 0x12, 0xff779798]);
  assert.deepEqual([texts.get('quote').slot, texts.get('quote').mode, texts.get('quote').color], [1, 0x12, 0xffaac4cb]);
  assert.deepEqual([texts.get('body').slot, texts.get('body').mode, texts.get('body').color], [1, 0x12, 0xff779797]);
  assert.equal(texts.get('title').str, scr.title());
  // The style table matches the immediates (page 0x1a738c, title 0x1a7334,
  // quote 0x1a7284, body 0x1a72dc).
  assert.deepEqual({ ...ROP6_SUMMARY_TEXT_STYLE.title }, { slot: 0, align: 0x12 });
});

// [p6-VPF] F3: the painter — populated inks, gaps refuse, empty is blank.
test('rop6 summary VPF: painter inks every layer; gaps refuse, never throw', () => {
  const pool = new Uint8Array(63);
  setBit(pool, 0); setBit(pool, 21); setBit(pool, 22);
  const scr = mountRoP6SummaryScreen({ tables: T, pool, maxEpi: 1, mode: 'embedded' });
  const plan = planRoP6SummaryPaint(scr);
  const calls = [];
  const target = {
    text: (str, x, y, o) => { calls.push(['text', str, x, y, o.color, o.slot]); },
    still: (set, x, y, w, h) => { calls.push(['still', set, x, y, w, h]); },
    blitBlob: (off, x, y, o) => { calls.push(['blob', off, x, y, o.state]); },
  };
  const art = { still: (set) => (set >= 0 ? { w: 512, h: 384 } : null), blob: () => ({}) };
  const r = paintRoP6SummaryPlan(plan, target, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text === 4 && r.painted.still > 0 && r.painted.blob > 0);
  const titleCall = calls.find((c) => c[0] === 'text' && c[1] === scr.title());
  assert.deepEqual([titleCall[2], titleCall[3], titleCall[4], titleCall[5]], [627, 80, 0xffc9e5e5, 0]);
  // Missing art refuses by name; texts survive.
  const r2 = paintRoP6SummaryPlan(plan, target, { still: () => null, blob: () => null });
  assert.ok(r2.refused.some((x) => x.startsWith('rop6-summary-still-missing-')));
  assert.ok(r2.refused.includes('rop6-summary-blob-missing-228'));
  assert.equal(r2.painted.text, 4);
  // Empty pool: no stills, no texts (a blank buffer fails).
  const empty = mountRoP6SummaryScreen({ tables: T, pool: new Uint8Array(63), maxEpi: 0 });
  const r3 = paintRoP6SummaryPlan(planRoP6SummaryPaint(empty), target, art);
  assert.equal(r3.painted.text, 0);
  assert.equal(r3.painted.still, 0);
  assert.ok(r3.refused.includes('rop6-summary-empty-text-title'));
  // Garbage ops never throw.
  const r4 = paintRoP6SummaryPlan({ ops: [null, { t: 'bogus' }, { t: 'text' }] }, target, art);
  assert.equal(r4.painted.skipped, 3);
});
