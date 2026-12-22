/** RoP6 (회색도시 2) P6-AM phone-profile cases: the costume buy at price 0.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-am-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Rules honored (pack-5 mobile lane model, pack-6 re-derived): node
 *  `assert` + the Playwright page API only; REAL touchscreen gestures
 *  (`page.touchscreen.tap`, hasTouch profile); structured NUMBERS evidence
 *  (getImageData ink + the published activation record).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

export const MOBILE_CONTEXT_OPTIONS = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};

const DESIGN = { w: 1280, h: 768 };

async function openOrigin(page, baseUrl) {
  await page.goto(`${baseUrl.replace(/\/+$/, '')}/__qa/fixture.html`, { waitUntil: 'domcontentloaded' });
}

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

async function realTap(page, dx, dy, store = '__r6') {
  const m = await page.evaluate(([lx, ly]) => {
    const c = document.getElementById('rop6');
    const r = c.getBoundingClientRect();
    const x = r.left + (lx * r.width) / c.width;
    const y = r.top + (ly * r.height) / c.height;
    const top = document.elementFromPoint(x, y);
    return { x, y, top: top ? top.id : 'null' };
  }, [dx, dy]);
  assert.equal(m.top, 'rop6', `real tap (${dx},${dy}) lands on the rop6 canvas (top was ${m.top})`);
  await page.touchscreen.tap(m.x, m.y);
  return page.evaluate((s2) => {
    const t = window[s2].lastTap;
    window[s2].lastTap = null;
    return t;
  }, store);
}

/** P6-AM buy stage: form 20 + the REAL catalogue + a REAL net handle (the
 *  offline server answers in-page) + the REAL form-3 popup mount. A tap
 *  routes to the open question popup first (the device's modal), else to
 *  the costume screen. */
async function buildAmBuyStage(page) {
  return page.evaluate(async ({ design }) => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const fmod = await import('/src/packs/rop6/ui/forms.js');
    const cos = await import('/src/packs/rop6/ui/costume.js');
    const pop = await import('/src/packs/rop6/ui/popup.js');
    const netm = await import('/src/packs/rop6/core/net.js');
    const cmod = await import('/src/packs/rop6/render/costume.js');
    const amod = await import('/src/packs/rop6/resources/assets.js');
    const smod = await import('/src/packs/rop6/render/sprite.js');
    const res = await fetch('/assets6/containers/gameui.png');
    if (!res.ok) throw new Error(`rop6-am: cannot fetch gameui.png (${res.status})`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const parsed = ftt.parseFttContainer(bytes, { name: 'gameui.png' });
    const kids = [];
    const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
    walk(parsed.entries);
    const dec = new Map();
    for (const k of kids) dec.set(k.path, ftt.decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
    const blobs = [];
    for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
    const { forms } = fmod.parseRoP6Forms(dec.get('/0'), blobs);
    const form = forms[19];
    const cinfo = new Uint8Array(await (await fetch('/assets6/blobs/costume.png/0.bin')).arrayBuffer());
    const crecs = [];
    for (let k = 0; k < 28; k += 1) crecs.push(new Uint8Array(await (await fetch('/assets6/blobs/costume.png/1_' + k + '.bin')).arrayBuffer()));
    const catalog = cmod.parseRoP6CostumeCatalog({ info: cinfo, records: crecs });
    // Exercise the original guest's ownership pool. Theater owns every outfit.
    const store = cos.createRoP6CostumeStore({ charCount: 1, theater: false });
    const net = netm.createRoP6Net();
    const popupMount = pop.mountRoP6Popup(forms[2], blobs[2], dec.get('/0'));
    const root = cos.mountRoP6CostumeScreen(form, { store, charIndex: 0, catalog, net, popupMount });
    const loader = amod.createRop6AssetLoader({
      fetchBytes: async (rel) => new Uint8Array(await (await fetch('/assets6/' + rel)).arrayBuffer()),
      manifest: await (await fetch('/assets6/manifest.json')).json(),
    });
    const sprCache = new Map();
    const spriteSetOf = async (set) => {
      if (!sprCache.has(set)) {
        const b = new Uint8Array(await (await fetch('/assets6/blobs/sprite.png/1_' + set + '.bin')).arrayBuffer());
        sprCache.set(set, smod.parseRoP6SpriteSet(b, set));
      }
      return sprCache.get(set);
    };

    document.body.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.id = 'rop6';
    canvas.width = design.w;
    canvas.height = design.h;
    canvas.style.width = '358px';
    canvas.style.height = `${Math.round((358 * design.h) / design.w)}px`;
    canvas.style.imageRendering = 'pixelated';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, design.w, design.h);

    let openQ = null;
    const tapFn = (x, y) => {
      if (openQ) {
        const r = root.answerPopup(openQ.popup, x, y);
        if (r.intent) {
          const done = root.answerBuyQuestion(r.intent.confirm === true, { row: openQ.row });
          const out = { popupTap: r.intent, bought: done };
          openQ = null;
          return out;
        }
        return { popupTap: null };
      }
      return root.tapCostume(x, y);
    };
    window.__r6 = {
      root, store, net, popupMount, catalog, loader,
      openBuy(rowIdx, part) {
        // Host positioning: the form-3 button cluster is center-relative
        // (YES at design x -293), so the modal centres on 1280x768 (the
        // router owns the per-mode policy; this case pins the arithmetic).
        openQ = root.openBuyQuestion(rowIdx, part, { origin: { x: 640, y: 384 } });
        if (openQ && openQ.popup) {
          return {
            question: openQ.question,
            row: openQ.row,
            kind: openQ.popup.kind,
            short: openQ.popup.short,
            buttons: openQ.popup.buttons.slice(),
            yes: openQ.popup.hits.find((h) => h.button === 'yes') ?? null,
            no: openQ.popup.hits.find((h) => h.button === 'no') ?? null,
          };
        }
        return openQ;
      },
      hasOpenQ: () => Boolean(openQ),
      owned: (a, s) => store.getCosBuyState(0, a, s),
      seedBuyable: (a, s) => store.setCosBuyState(0, a, s, 1),
      exchanges: () => net.exchanges.map((e) => ({ task: e.task, result: e.result, url: e.url, cb: e.cb && e.cb.cb, point: e.json && e.json.result_point })),
      wear: () => Array.from(store.wear),
      paintCatalog: async (part) => {
        const pres = await root.paintRows(part, (set, i) => loader.loadImage(set, i));
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, design.w, design.h);
        const plan = root.artPlan(part);
        const out = [];
        for (const p of pres.painted) {
          const rect = plan.rows.find((r) => r.row === p.row).rect;
          if (p.art) {
            const img = await loader.loadImage(p.art.set, p.art.cut >>> 0);
            const id = new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h);
            ctx.putImageData(id, rect.x + ((rect.w - img.w) >> 1), rect.y + ((rect.h - img.h) >> 1));
          }
          const d = ctx.getImageData(rect.x, rect.y, rect.w, rect.h).data;
          let ink = 0; let hsh = 0;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) { ink += 1; hsh = (hsh + d[i - 3] * 3 + d[i - 2] * 5 + d[i - 1] * 7 + d[i] * 11) % 1000000007; }
          }
          out.push({ row: p.row, name: p.name, set: p.art ? p.art.set : null, locked: Boolean(p.locked), ink, hash: hsh, opaque: p.art ? p.art.opaquePx : 0 });
        }
        return out;
      },
      paintPreview: async () => {
        const baseSets = [...new Set(root.catalogModel.layers.map((l) => l.baseSet >>> 0))];
        for (const s of baseSets) await spriteSetOf(s);
        const full = root.previewPlan({ spriteSetOf: (s) => sprCache.get(s) ?? null });
        const origin = { x: 300, y: 800 };
        const painted = await root.paintPreview(full, (set, i) => loader.loadImage(set, i), origin);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, design.w, design.h);
        let ink = 0;
        for (const lp of painted) {
          if (!lp.parts) continue;
          for (const pt of lp.parts) {
            if (!pt.art) continue;
            const img = await loader.loadImage(pt.art.set, pt.image);
            const id = new ImageData(new Uint8ClampedArray(img.rgba), img.w, img.h);
            ctx.putImageData(id, pt.x, pt.y);
          }
        }
        const d = ctx.getImageData(0, 0, design.w, design.h).data;
        for (let i = 3; i < d.length; i += 4) {
          if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) ink += 1;
        }
        return { layers: painted.map((lp) => ({ layer: lp.layer, skipped: lp.skipped ?? null, parts: (lp.parts ?? []).map((p) => ({ image: p.image, opaque: p.art ? p.art.opaquePx : 0 })) })), ink };
      },
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
        return { x: Math.trunc((t.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t.clientY - r.top) * (canvas.height / r.height)) };
      },
      lastTap: null,
    };
    canvas.addEventListener('touchend', (ev) => {
      if (ev.cancelable) ev.preventDefault();
      const d = window.__r6.toDesign(ev);
      const out = tapFn(d.x, d.y);
      const x = Math.max(0, Math.min(design.w - 1, d.x));
      const y = Math.max(0, Math.min(design.h - 1, d.y));
      const p = ctx.getImageData(x, y, 1, 1).data;
      window.__r6.lastTap = { design: d, out: JSON.parse(JSON.stringify(out ?? null)), ink: [p[0], p[1], p[2], p[3]] };
    }, { passive: false });
    return {
      formId: form.formId,
      rows: root.listing(0).rows.map((r) => ({ idx: r.slot, name: r.name, set: r.art.set })),
    };
  }, { design: DESIGN });
}

const rop6MobileCostumeBuyTouch = {
  id: 'rop6-mobile-costume-buy-touch',
  title: 'P6-AM 회색도시 2 mobile: the costume BUY at price 0 — a raw-1 row tap opens the buy question (ShowPopup_Point @0x18f8d8 @0x182d22), a REAL YES tap sends task 23 (shop/purchaseItem @0x1838d2/@0x1838dc) through the real net handle, the offline server answers result_point 0, the T23 grant lands owned (@0x199e58) and the band repaints to the real costume art; the preview cell paints the equipped layers with real ink',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'costume', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAmBuyStage(page);
    assert.equal(stage.formId, 20);
    assert.deepEqual(stage.rows.map((r) => r.name), ['삐친 머리', '붕대 착용', '올백 머리', '젖은 머리', '반올림 부상']);
    // (1) FRESH paint: every band takes the locked leg (set 100).
    const before = await page.evaluate(() => window.__r6.paintCatalog(0));
    assert.ok(before.every((r) => r.set === 100), 'fresh bands all take the locked leg (uiState 3 -> (100,6) @0x184b64/@0x184b6c)');
    // (2) the buyable mark is seeded (its live writers are bridge-dead keys;
    // the 1 -> 2 below goes through task 23, never the seed).
    await page.evaluate(() => window.__r6.seedBuyable(0, 3));
    assert.equal(await page.evaluate(() => window.__r6.owned(0, 3)), 1);
    // (3) a REAL tap on row band 3 opens the question and grants nothing.
    // Form 20 anchoring (adjustCostumeForm): headArea x=532, rowSize=162, so
    // row 3 spans 532+3*162=1018..1180 (center 1099,232).
    const t0 = await realTap(page, 1099, 232);
    assert.equal(t0.out.hit, 2312, 'the band point resolves to the head area through the real hit-test');
    assert.equal(t0.out.economy.action, 'buy-question');
    assert.equal(t0.out.economy.refusal, 'rop6-ui-cos-buy-is-server-verdict');
    assert.deepEqual(await page.evaluate(() => window.__r6.wear()), [0, 0], 'the question equips nothing');
    // (4) open the REAL form-3 question popup through the popup module.
    const q = await page.evaluate(() => window.__r6.openBuy(3, 0));
    assert.equal(q.question, 'buy');
    assert.equal(q.row.name, '젖은 머리');
    assert.equal(q.row.price, 0, 'T18-empty price (the slot+0x3c NULL leg @0x184a5c)');
    assert.equal(q.kind, 'point', 'ShowPopup_Point @0x18f8d8');
    assert.equal(q.short, 1, 'YES/NO short');
    assert.ok(q.yes && q.no, 'YES and NO sprites resolve through the real form-3 hit list');
    // (5) a REAL YES tap buys: task 23 runs in-page and the grant lands.
    const yesX = q.yes.x + (q.yes.w >> 1);
    const yesY = q.yes.y + (q.yes.h >> 1);
    const t1 = await realTap(page, yesX, yesY);
    assert.equal(t1.out.popupTap.confirm, true, 'YES confirms (PressButton @0x18ead8)');
    assert.equal(t1.out.bought.sent, true, 'YES sends task 23 (@0x1838d2/@0x1838dc)');
    assert.equal(t1.out.bought.granted, true);
    assert.equal(await page.evaluate(() => window.__r6.owned(0, 3)), 2, 'the T23 grant @0x199e58 lands in the 2-bit pool');
    const ex = await page.evaluate(() => window.__r6.exchanges());
    assert.equal(ex.length, 1, 'exactly one exchange ran');
    assert.equal(ex[0].task, 23);
    assert.equal(ex[0].result, 0);
    assert.ok(ex[0].url.includes('shop/purchaseItem'), `task 23 path, got ${ex[0].url}`);
    assert.equal(ex[0].cb, 'CharacterMenu::NetCB_BuyCostume', 'the buy CB (GOT slot 0x93d660)');
    assert.equal(ex[0].point, 0, 'the bridge answers result_point 0 (price 0)');
    // (6) SEE THE ART CHANGE: band 3 repaints from the (100,6) icon to the
    // real costume art (set 972) with a DIFFERENT pixel hash.
    const owned = await page.evaluate(() => window.__r6.paintCatalog(0));
    const band3 = owned.find((r) => r.row === 3);
    assert.equal(band3.set, 972, 'the granted row paints its real costume art');
    assert.equal(band3.locked, false);
    assert.ok(band3.ink > 1000, `the real art landed: ${band3.ink} band px`);
    assert.notEqual(band3.hash, before.find((r) => r.row === 3).hash, 'band 3 changed bytes under the buy');
    // (7) the preview cell paints the equipped layers with real ink.
    const preview = await page.evaluate(() => window.__r6.paintPreview());
    assert.equal(preview.layers.length, 2);
    assert.ok(preview.layers.every((l) => !l.skipped), `both rest layers resolve: ${JSON.stringify(preview.layers)}`);
    const inkSum = preview.layers.reduce((a, l) => a + l.parts.reduce((b, p) => b + p.opaque, 0), 0);
    assert.equal(inkSum, 169891 + 16198, 'getImage(172,1) + getImage(173,43) opaque px through the real loader');
    assert.ok(preview.ink > 100000, `the composited preview canvas carries ink: ${preview.ink} px`);
    ctx.record({
      rop6CostumeBuy: {
        question: q.row.name,
        price: q.row.price,
        task: ex[0].task,
        result: ex[0].result,
        point: ex[0].point,
        owned: await page.evaluate(() => window.__r6.owned(0, 3)),
        artChange: { set: band3.set, hashMoved: band3.hash !== before.find((r) => r.row === 3).hash },
        previewInk: preview.ink,
      },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-costume-buy-touch'] },
      bought: q.row.name,
      previewInk: preview.ink,
    };
  },
};

export const cases = [
  rop6MobileCostumeBuyTouch,
];
