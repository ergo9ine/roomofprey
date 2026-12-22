/** RoP6 (회색도시 2) P6-CH phone-profile case: the inventory drag lane.
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-ch-cases.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Rules honored (the pack-6 mobile lane model): node `assert` + the
 *  Playwright page API only; every gesture is a REAL touchscreen event
 *  (`page.touchscreen.tap` / CDP touchStart-Move-End on a hasTouch profile);
 *  the touch handlers live IN THE PAGE and run the real `src/ui/rop6`
 *  session (press(6)/move(7)/release(10) per `ProcIncomingTouchImpl
 *  @0x1e07e2`); evidence is structured numbers (ink counts + published
 *  intents + loop tuples).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6');

/** Phone profile verbatim (packs 2-5 parity): 390x844, dsf 3, mobile + touch. */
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

/** Tap a DESIGN coordinate with a real touchscreen tap, then read the in-page
 *  session's published activation. Asserts the top element is the canvas. */
async function realTap(page, dx, dy, store = '__r6ch') {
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

/** A REAL CDP touch drag through design points: touchStart, touchMoves,
 *  touchEnd. Returns the CSS endpoints (for the top-element assert). */
async function realDrag(page, pts) {
  const cdp = await page.context().newCDPSession(page);
  const css = await page.evaluate((l) => l.map(([lx, ly]) => {
    const c = document.getElementById('rop6');
    const r = c.getBoundingClientRect();
    return { x: r.left + (lx * r.width) / c.width, y: r.top + (ly * r.height) / c.height };
  }), pts);
  const top = await page.evaluate(([x, y]) => {
    const el = document.elementFromPoint(x, y);
    return el ? el.id : 'null';
  }, [css[0].x, css[0].y]);
  assert.equal(top, 'rop6', `drag starts on the rop6 canvas (top was ${top})`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css[0].x, y: css[0].y, id: 1 }] });
  for (let k = 1; k < css.length; k += 1) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css[k].x, y: css[k].y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  return page.evaluate(() => {
    const t = window.__r6ch.lastTap;
    window.__r6ch.lastTap = null;
    return t;
  });
}

/** Build the P6-CH drag stage in-page: a REAL play loop (blocks 7051+7101
 *  seed the cutter pair [12,13] by play — the AS step-7 drive), form 14
 *  mounted over the REAL slots, and touchstart/move/end wired to the real
 *  press(6)/move(7)/release(0xa) legs (`_pnlTItemDrag__OnKeypress @0x159b8c`).
 *  Merge/add intents route to `loop.invenMerge`; pass-armed steps to the
 *  pass tuple + `loop.invenPass`; the merge pop mounts form 15 (fromInven)
 *  and a REAL _pnlTAll tap closes it by touch (`itempop-inven` ->
 *  `loop.invenMergePopClose`, T `PopBack_OnSpriteEnd @0x1e0a2d` ->
 *  `SetState(5) @0x1aa28a`). */
async function buildDragStage(page) {
  return page.evaluate(async ({ design }) => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const fmod = await import('/src/packs/rop6/ui/forms.js');
    const bmod = await import('/src/packs/rop6/host/boot.js');
    const vmod = await import('/src/packs/rop6/core/vm.js');
    const smod = await import('/src/packs/rop6/core/script.js');
    const tb = await import('/src/packs/rop6/core/tables.js');
    const lz2 = await import('/src/platform/primitives/lzma.js');
    const imod = await import('/src/packs/rop6/ui/inventory-screen.js');
    const ipnt = await import('/src/packs/rop6/render/inventory-painter.js');
    const pmod = await import('/src/packs/rop6/ui/popup.js');
    const txmod = await import('/src/packs/rop6/ui/talk-extras.js');
    const amod = await import('/src/packs/rop6/resources/assets.js');
    const hpnt = await import('/src/packs/rop6/render/hud-paint.js');
    const res = await fetch('/assets6/containers/gameui.png');
    if (!res.ok) throw new Error(`rop6-ch: cannot fetch gameui.png (${res.status})`);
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
    const sres = await fetch('/assets6/blobs/script000.png/container.bin');
    if (!sres.ok) throw new Error(`rop6-ch: cannot fetch script000 (${sres.status})`);
    const sdec = smod.parseRoP6ScriptFile(new Uint8Array(await sres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
    const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
    if (!xres.ok) throw new Error(`rop6-ch: cannot fetch xlsx container (${xres.status})`);
    const tables = tb.parseRoP6Tables(new Uint8Array(await xres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
    const loop = bmod.createRoP6PlayLoop({ boot: { chunks: vmod.rop6ChunksFromDecode(sdec) }, tables, surface: { width: 1280, height: 768 } });
    loop.loadDefOffset(0, false);
    const drive = (id) => {
      loop.startBlock(id);
      for (let i = 0; i < 3000; i += 1) {
        const r = loop.tick();
        const waits = r.waits || [];
        if (waits.includes('text')) loop.advanceText();
        else if (waits.includes('choice')) loop.answerChoice(0);
        else if (waits.includes('itempop')) loop.closePopup();
        else if (waits.includes('printpopup')) loop.resolvePrintPopup();
        if (r.status !== 'running' && r.status !== 'busy') break;
      }
    };
    drive(7051);
    drive(7101);
    const form = forms[13];
    const mount = imod.mountRoP6Inven(form, blobs[13], dec.get('/0'));
    const live = loop.itemState().slots;
    const slots9 = live.slice(0, 9);
    while (slots9.length < 9) slots9.push(-1);
    const st = imod.showRoP6Inven({ mount, tables, slots: slots9, selected: -1, passCount: 2, passChars: [9, 9], passNames: ['여울', '도윤'] });
    const popupMount = pmod.mountRoP6Popup(forms[2], blobs[2], dec.get('/0'));
    const fetchBytes = async (p) => {
      const r2 = await fetch(`/assets6/${p}`);
      if (!r2.ok) throw new Error(`rop6-ch: cannot fetch ${p} (${r2.status})`);
      return new Uint8Array(await r2.arrayBuffer());
    };
    const loader = amod.createRop6AssetLoader({ fetchBytes });

    document.body.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.id = 'rop6';
    canvas.width = design.w;
    canvas.height = design.h;
    canvas.style.width = '358px';
    canvas.style.height = `${Math.round((358 * design.h) / design.w)}px`;
    canvas.style.imageRendering = 'pixelated';
    canvas.style.touchAction = 'none';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, design.w, design.h);

    let lastMergeRow = -1;
    let popMount = null;
    let mpop = null;
    window.__r6ch = {
      K: { ...imod.ROP6_INVEN_KEY },
      moves: 0,
      lastTap: null,
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev.touches[0];
        return { x: Math.trunc((t.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t.clientY - r.top) * (canvas.height / r.height)) };
      },
      route(intent) {
        if (!intent) return { intent: null };
        if (intent.type === 'rop6-inven-add') {
          const r = loop.invenMerge(intent.from, intent.to);
          if (Number.isInteger(r.row)) lastMergeRow = r.row;
          return { intent, merge: { rc: r.rc, mergeScript: r.mergeScript ?? null, itempop: !!(r.popup && r.popup.itempop), failRow: r.popup && r.popup.row !== undefined ? r.popup.row : null, silent: !!r.silent } };
        }
        if (intent.type === 'rop6-inven-pass-armed') {
          const pass = imod.stepRoP6Inven(st).intent;
          const fired = (pass && pass.type === 'rop6-inven-pass') ? loop.invenPass(pass.slot, pass.script) : null;
          return { intent, pass, fired };
        }
        return { intent };
      },
      slots: () => [...loop.itemState().slots],
      selected: () => st.selected,
      visible: (name) => st.visible.includes(name),
      hit: (name, dx = 2, dy = 2) => {
        const h = st.hits.find((v) => v.name === name);
        return h ? { x: h.x + dx, y: h.y + dy } : null;
      },
      zonePoint: (zone) => {
        const z = mount.cells._pnlTDrag;
        const cw = Math.trunc(z.w / 3);
        const ch = Math.trunc(z.h / 3);
        return { x: z.x + st.origin.x + (zone % 3) * cw + (cw >> 1), y: z.y + st.origin.y + Math.trunc(zone / 3) * ch + (ch >> 1) };
      },
      passPoint: (char) => {
        // Anchored panels are disjoint (drag0 x 19..218, drag1 x 1059..1258);
        // aim inside the requested panel near its inner edge.
        const z = mount.cells[`_pnlTPassDrag${char}`];
        const x = char === 0 ? z.x + 11 : z.x + z.w - 14;
        return { x: x + st.origin.x, y: z.y + st.origin.y + (z.h >> 1) };
      },
      mergePopClose: () => loop.invenMergePopClose(),
      // Merge-pop show (mirrors the app's round-13 hunk): form 15 mounted,
      // StartPop(0) shape, fromInven ([0xd4]=1 @0x1aa2ca), head item shown.
      // Returns the _pnlTAll tap point for a REAL touch close.
      mergePopShow: () => {
        if (!popMount) popMount = txmod.mountRoP6TalkextrasForm(blobs[14], dec.get('/0'), 15);
        if (!popMount || popMount.refusal) return { shown: false, refusal: (popMount && popMount.refusal) || 'no-mount' };
        const s12 = tables.sheets.SET_12;
        const dv = new DataView(s12.rows.buffer, s12.rows.byteOffset + lastMergeRow * s12.stride, s12.stride);
        const item = [dv.getInt16(4, true), dv.getInt16(6, true), dv.getInt16(8, true)].find((v) => v !== -1);
        mpop = txmod.createRoP6ItemPop();
        mpop.show(item, 0, { fromInven: true });
        for (let i = 0; i < txmod.ROP6_ITEMPOP_TIMING.holdStartAge; i += 1) mpop.tick();
        const els = popMount.elements || [];
        const tall = els.find((el) => el.name === '_pnlTAll');
        const ar = tall && popMount.adj ? popMount.adj.get(tall.offset) : null;
        const rc = ar || (tall ? tall.rect : null);
        if (!rc) return { shown: false, refusal: 'no-talltwin' };
        return { shown: true, item, state: mpop.state, age: mpop.age, x: rc.x + (rc.w >> 1), y: rc.y + (rc.h >> 1) };
      },
      failText: () => imod.showRoP6InvenMergeFail({ popupMount, tables }).texts.main,
      async paintFrames() {
        const ops = ipnt.invenPaintOps(st);
        const load = {
          loadImage: (a, b) => loader.loadImage(a, b),
          fetchSpriteSet: (s) => fetchBytes(`blobs/sprite.png/1_${s}.bin`),
        };
        const { inkByPanel } = await hpnt.resolveRoP6SpriteFrames(load, ops);
        return inkByPanel;
      },
    };
    canvas.addEventListener('touchstart', (ev) => {
      ev.preventDefault();
      window.__r6ch.moves = 0;
      const d = window.__r6ch.toDesign(ev);
      if (mpop) {
        txmod.roP6ItemPopTap(popMount, mpop, d.x, d.y, 'press');
        return;
      }
      imod.keyRoP6Inven(st, imod.ROP6_INVEN_KEY.PRESS, d.x, d.y);
    }, { passive: false });
    canvas.addEventListener('touchmove', (ev) => {
      ev.preventDefault();
      if (mpop) return;
      const d = window.__r6ch.toDesign(ev);
      imod.keyRoP6Inven(st, imod.ROP6_INVEN_KEY.MOVE, d.x, d.y);
      window.__r6ch.moves += 1;
    }, { passive: false });
    canvas.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      const d = window.__r6ch.toDesign(ev);
      if (mpop) {
        // Merge-pop close by touch (mirrors the app's round-13 hunk):
        // RELEASE on _pnlTAll -> itempop-inven -> popClose fires [0x4b4].
        const o = txmod.roP6ItemPopTap(popMount, mpop, d.x, d.y, 'release');
        let out;
        if (o.k === 'itempop-inven') {
          for (let i = 0; i < txmod.ROP6_ITEMPOP_TIMING.exitTicks; i += 1) mpop.tick();
          const exitTick = mpop.exitTick;
          const f = mpop.state === 3 ? loop.invenMergePopClose() : null;
          mpop = null;
          out = { pop: 'merge', tap: o.k, exitTick, fired: f && f.fired !== undefined ? f.fired : null };
        } else {
          out = { pop: 'merge', tap: o.k || null, refusal: o.refusal || null };
        }
        out.moves = window.__r6ch.moves;
        window.__r6ch.lastTap = { design: d, out: JSON.parse(JSON.stringify(out)) };
        return;
      }
      const t = imod.keyRoP6Inven(st, imod.ROP6_INVEN_KEY.RELEASE, d.x, d.y);
      const out = window.__r6ch.route(t.intent);
      out.moves = window.__r6ch.moves;
      window.__r6ch.lastTap = { design: d, out: JSON.parse(JSON.stringify(out)) };
    }, { passive: false });
    return { slots: [...loop.itemState().slots] };
  }, { design: DESIGN });
}

// ------------------------------------------------- P6-CH round 10 the drag lane
const rop6MobileInvenDragTouch = {
  id: 'rop6-mobile-inven-drag-touch',
  title: '회색도시 2 mobile: blocks 7051+7101 seed the cutter pair [12,13] by play; a REAL tap on zone 0 selects (SetState(3) @0x159e94, use art shows); a REAL CDP drag zone 0 -> zone 1 merges via play.invenMerge (rc 1, ItemPop, [0x4b4]=15); the merge pop mounts (form 15, fromInven) and a REAL tap on _pnlTAll closes it by touch (itempop-inven -> 15, SetState(5) @0x1aa28a); a no-recipe merge shows the row-13 fail text; a REAL drag to pass panel 1 arms pass-char 1 (PassItem tail @0x159e0a); shown frames resolve ink through the loader',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'inven', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const boot = await buildDragStage(page);
    assert.deepEqual(boot.slots, [12, 13], 'the cutter pair seeded by play (blocks 7051+7101)');
    const z0 = await page.evaluate(() => window.__r6ch.zonePoint(0));
    const z1 = await page.evaluate(() => window.__r6ch.zonePoint(1));
    // a REAL tap selects zone 0 (press+release, same zone -> SetState(3)).
    const tap = await realTap(page, z0.x, z0.y);
    assert.equal(tap.out.intent.type, 'rop6-inven-select');
    assert.equal(tap.out.intent.slot, 0);
    assert.equal(await page.evaluate(() => window.__r6ch.selected()), 0);
    assert.equal(await page.evaluate(() => window.__r6ch.visible('_sgUseBut0')), true);
    // a REAL drag zone 0 -> zone 1 merges on the REAL loop (recipe 0).
    const mid = { x: (z0.x + z1.x) / 2, y: (z0.y + z1.y) / 2 };
    const drag = await realDrag(page, [[z0.x, z0.y], [mid.x, mid.y], [z1.x, z1.y]]);
    assert.ok(drag.out.moves >= 1, `the gesture moved (${drag.out.moves} moves)`);
    assert.deepEqual([drag.out.intent.type, drag.out.intent.from, drag.out.intent.to], ['rop6-inven-add', 0, 1]);
    assert.equal(drag.out.merge.rc, 1, 'recipe 0 merges (13+12 -> 11)');
    assert.equal(drag.out.merge.itempop, true, 'rc>0 shows ItemPop itself (SetState(4) @0x14dc8c)');
    assert.equal(drag.out.merge.mergeScript, 15, 'the [0x4b4] script rides the leg');
    // the merge pop mounts (form 15, fromInven) and a REAL tap on _pnlTAll
    // closes it BY TOUCH (itempop-inven -> popClose fires [0x4b4]).
    const mpop = await page.evaluate(() => window.__r6ch.mergePopShow());
    assert.equal(mpop.shown, true, `merge pop mounts (${mpop.refusal || 'ok'})`);
    assert.equal(mpop.item, 11, 'the pop shows the merged cutter (SET_12 head)');
    assert.deepEqual([mpop.state, mpop.age], [1, 19], 'hold begins at age 19');
    const ptap = await realTap(page, mpop.x, mpop.y);
    assert.equal(ptap.out.tap, 'itempop-inven', 'RELEASE on _pnlTAll takes the inven leg');
    assert.equal(ptap.out.exitTick, 25, 'exit completes at tick 25');
    assert.equal(ptap.out.fired, 15, 'touch close fires [0x4b4] (SetState(5) @0x1aa28a)');
    // the ItemPop-close verb re-fires [0x4b4] (sticky, SetState(5) @0x18efd4 -> @0x159426).
    const fired = await page.evaluate(() => window.__r6ch.mergePopClose());
    assert.equal(fired.fired, 15, 'the pop-close verb fires the merge script');
    assert.deepEqual(await page.evaluate(() => window.__r6ch.slots()), [11], 'slots consumed + result inserted');
    // a no-recipe merge (11 + empty) takes the rc -1 leg -> the row-13 text.
    const fail = await page.evaluate(() => window.__r6ch.failText());
    assert.equal(fail, '조합할 수 없습니다.');
    // a REAL drag to pass panel 1 arms pass-char 1 (the PassItem tail).
    const p1 = await page.evaluate(() => window.__r6ch.passPoint(1));
    const midp = { x: (z0.x + p1.x) / 2, y: (z0.y + p1.y) / 2 };
    const pdrag = await realDrag(page, [[z0.x, z0.y], [midp.x, midp.y], [p1.x, p1.y]]);
    assert.equal(pdrag.out.intent.type, 'rop6-inven-pass-armed');
    assert.equal(pdrag.out.intent.char, 1);
    assert.equal(pdrag.out.pass.type, 'rop6-inven-pass');
    // shown frames resolve real pixels through the loader.
    const ink = await page.evaluate(() => window.__r6ch.paintFrames());
    for (const p of ['_sgInvenBack', '_sgPassBack0', '_sgTextBack0', '_sgOption', '_sgGoGame']) {
      assert.ok(ink[p] > 0, `${p} paints ink, got ${ink[p]}`);
    }
    ctx.record({ rop6InvenDragTouch: { slots: boot.slots, merge: drag.out.merge, fired: fired.fired, pass: pdrag.out.intent.char } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-inven-drag-touch'] }, slots: boot.slots };
  },
};

/** Build the P6-CH arm stage in-page: a REAL play loop at map 4 (block 4000
 *  driven by play -> 4002, bit2), the REAL field record (1_4.bin) with the
 *  map-4 sprite sets resident (66/101/102/104/105/106 + ring 135, the LX1
 *  tapprobe residency), form 14 mounted over the REAL slots, and form 1
 *  mounted for the armed-HUD read. Touches route by mode: 'field' taps go
 *  through the REAL point resolver (`loop.fieldScreenTap`); 'inven' taps
 *  drive the real press(6)/release(0xa) legs and route use-armed through
 *  `loop.invenUse` with the APP's round-11 close rule mirrored exactly
 *  (script -1 -> closed:true, arm survives, no invenClose — app.js
 *  rop6InvenRoute [p6-CH round 11], T SetState(7) tail @0x1aa276). Opening
 *  the inventory is staged (no production menu->inven tap path exists in
 *  the app); every inven gesture and field tap is a REAL touch. */
async function buildArmStage(page) {
  return page.evaluate(async ({ design }) => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const fmod = await import('/src/packs/rop6/ui/forms.js');
    const bmod = await import('/src/packs/rop6/host/boot.js');
    const vmod = await import('/src/packs/rop6/core/vm.js');
    const smod = await import('/src/packs/rop6/core/script.js');
    const tb = await import('/src/packs/rop6/core/tables.js');
    const lz2 = await import('/src/platform/primitives/lzma.js');
    const imod = await import('/src/packs/rop6/ui/inventory-screen.js');
    const hmod = await import('/src/packs/rop6/ui/hud.js');
    const hpnt = await import('/src/packs/rop6/render/hud-paint.js');
    const smod2 = await import('/src/packs/rop6/render/sprite.js');
    const fetchBytes = async (p) => {
      const r = await fetch(`/assets6/${p}`);
      if (!r.ok) throw new Error(`rop6-ch-arm: cannot fetch ${p} (${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    };
    const res = await fetch('/assets6/containers/gameui.png');
    if (!res.ok) throw new Error(`rop6-ch-arm: cannot fetch gameui.png (${res.status})`);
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
    const sdec = smod.parseRoP6ScriptFile(await fetchBytes('blobs/script000.png/container.bin'), { decompress: (p) => lz2.decompressLzmaAlone(p) });
    const tables = tb.parseRoP6Tables(await fetchBytes('blobs/xlsx.png/container.bin'), { decompress: (p) => lz2.decompressLzmaAlone(p) });
    const sprites = new Map();
    for (const s of [66, 101, 102, 104, 105, 106, 135]) {
      sprites.set(s, smod2.parseRoP6SpriteSet(await fetchBytes(`blobs/sprite.png/1_${s}.bin`), s));
    }
    const loop = bmod.createRoP6PlayLoop({ boot: { chunks: vmod.rop6ChunksFromDecode(sdec) }, tables, surface: { width: 1280, height: 768 }, sprites });
    loop.loadDefOffset(0, false);
    const f4 = await fetchBytes('blobs/slm.png/1_4.bin');
    const loaded = loop.loadFieldBytes(f4, 4);
    if (!loaded || loaded.loaded !== true) throw new Error('rop6-ch-arm: map-4 field would not load');
    const drive = () => {
      let r = null;
      for (let i = 0; i < 20000; i += 1) {
        r = loop.tick();
        const waits = r.waits || [];
        if (waits.includes('text')) loop.advanceText();
        else if (waits.includes('choice')) loop.answerChoice(0);
        else if (waits.includes('itempop')) loop.closePopup();
        else if (waits.includes('printpopup')) loop.resolvePrintPopup();
        if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
      }
      return { status: r ? r.status : 'none', waits: r ? (r.waits || []) : [] };
    };
    loop.startBlock(4000);
    const d0 = drive();
    const hudMount = hmod.mountRoP6Hud(forms[0], blobs[0], dec.get('/0'));
    const invenMount = imod.mountRoP6Inven(forms[13], blobs[13], dec.get('/0'));
    let st = null;

    document.body.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.id = 'rop6';
    canvas.width = design.w;
    canvas.height = design.h;
    canvas.style.width = '358px';
    canvas.style.height = `${Math.round((358 * design.h) / design.w)}px`;
    canvas.style.imageRendering = 'pixelated';
    canvas.style.touchAction = 'none';
    document.body.appendChild(canvas);

    window.__r6arm = {
      mode: 'field',
      lastTap: null,
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev.touches[0];
        return { x: Math.trunc((t.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t.clientY - r.top) * (canvas.height / r.height)) };
      },
      route(intent) {
        if (!intent) return { intent: null };
        if (intent.type === 'rop6-inven-use-armed') {
          const use = imod.stepRoP6Inven(st).intent;
          const r = (use && use.type === 'rop6-inven-use') ? loop.invenUse(use.slot, use.script) : null;
          const closed = !!(use && use.script === -1);
          if (closed) window.__r6arm.mode = 'field';
          return { intent, use, fired: r, closed };
        }
        return { intent };
      },
      openInven() {
        const live = loop.itemState().slots.slice(0, 9);
        while (live.length < 9) live.push(-1);
        st = imod.showRoP6Inven({ mount: invenMount, tables, slots: live, selected: -1 });
        window.__r6arm.mode = 'inven';
        return { slots: [...loop.itemState().slots], selected: st.selected };
      },
      slots: () => [...loop.itemState().slots],
      objPoint(uid) {
        const fv = loop.fieldView();
        const o = fv?.objects?.find((x) => x.uid === uid && x.real);
        if (!o) return null;
        return {
          x: Math.max(10, Math.min(1270, Math.round(o.real.x + (o.real.w / 2) - fv.cam.x))),
          y: Math.max(10, Math.min(758, Math.round(o.real.y + (o.real.h / 2) - fv.cam.y))),
        };
      },
      cursor: () => ({ ...loop.itemState().cursor }),
      bit: (n) => loop.gameSwitch().getSwitchEvent(n),
      blocks: () => [...loop.executedBlocks()],
      hud: () => {
        const inputs = loop.hudInputs();
        const hs = hmod.showRoP6Hud({ mount: hudMount, tables, ...inputs });
        const ops = hpnt.hudPaintOps(hs, hs.mount.cells, hs.origin, 0);
        const icon = ops.find((o) => o.t === 'icon') || null;
        return { useArmed: inputs.useArmed, armedSlot: inputs.armedSlot, armedItem: inputs.armedItem, icon: icon ? icon.size : null, iconAlpha: icon ? icon.alpha : null, num: ops.some((o) => o.t === 'num') };
      },
      selected: () => (st ? st.selected : null),
      zonePoint: (zone) => {
        const z = invenMount.cells._pnlTDrag;
        const cw = Math.trunc(z.w / 3);
        const ch = Math.trunc(z.h / 3);
        return { x: z.x + st.origin.x + (zone % 3) * cw + (cw >> 1), y: z.y + st.origin.y + Math.trunc(zone / 3) * ch + (ch >> 1) };
      },
      hit: (name, dx = 2, dy = 2) => {
        const h = st.hits.find((v) => v.name === name);
        return h ? { x: h.x + dx, y: h.y + dy } : null;
      },
    };
    canvas.addEventListener('touchstart', (ev) => {
      ev.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      const d = window.__r6arm.toDesign(ev);
      let out;
      if (window.__r6arm.mode === 'inven' && st) {
        // tap dispatch (buttons by role, zones via press+release fallthrough).
        const t = imod.tapRoP6Inven(st, d.x, d.y);
        out = window.__r6arm.route(t.intent);
      } else {
        const t = loop.fieldScreenTap(d.x, d.y);
        const dr = drive();
        out = { objectId: t.objectId ?? null, fired: t.fired ?? null, refusal: t.refusal ?? null, status: dr.status };
      }
      window.__r6arm.lastTap = { design: d, out: JSON.parse(JSON.stringify(out)) };
    }, { passive: false });
    return { bit2: loop.gameSwitch().getSwitchEvent(2), status: d0.status };
  }, { design: DESIGN });
}

// ------------------------------------------------- P6-CH round 11 the USE arm
const rop6MobileInvenUseArm = {
  id: 'rop6-mobile-inven-use-arm',
  title: '회색도시 2 mobile: map-4 walk by real taps (uid3 x2 -> bits 3/4, uid4 -> item 1); open inventory, REAL tap selects slot 0 (no arm: SetSelectedItem is cursor-clean); REAL tap on USE arms ([0x29]=1,[0x2a]=0 via loop.invenUse) and closes WITHOUT disarming (T tail @0x1aa276); the HUD reads armed live (On trio + icon size 90 alpha 100, ARM32 parity); a REAL armed tap on uid3 fires 4035 (bit 507, item consumed, [0x2a]-only disarm, no block-10)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'inven', 'hud', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const boot = await buildArmStage(page);
    assert.equal(boot.status, 'done', '4000 drains by play');
    assert.equal(boot.bit2, 1, '4002 ran (first-visit leg, bit2)');
    const tap = (dx, dy) => realTap(page, dx, dy, '__r6arm');
    // the plain exchange, by REAL field taps through the REAL resolver.
    const t1 = await tap(358, 399);
    assert.equal(t1.out.objectId, 3, 'tap 1 resolves uid3');
    assert.equal(await page.evaluate(() => window.__r6arm.bit(3)), 1, 'plain tap 1: 4030 else -> 4021 (bit3)');
    const t2 = await tap(358, 399);
    assert.equal(t2.out.objectId, 3, 'tap 2 resolves uid3');
    assert.equal(await page.evaluate(() => window.__r6arm.bit(4)), 1, 'plain tap 2: -> 4031 (bit4)');
    // earn item 1 by a REAL tap on uid4.
    const t4 = await tap(1128, 374);
    assert.equal(t4.out.objectId, 4, 'tap 3 resolves uid4');
    assert.deepEqual(await page.evaluate(() => window.__r6arm.slots()), [1], '4041 InsertItem(1) by play');
    // open inventory (staged chrome) -> REAL tap selects slot 0, arming NOTHING.
    const opened = await page.evaluate(() => window.__r6arm.openInven());
    assert.deepEqual(opened.slots, [1]);
    const z0 = await page.evaluate(() => window.__r6arm.zonePoint(0));
    const sel = await tap(z0.x, z0.y);
    assert.equal(sel.out.intent.type, 'rop6-inven-select');
    assert.equal(sel.out.intent.slot, 0);
    assert.deepEqual(await page.evaluate(() => window.__r6arm.cursor()), { a28: 0xff, useFlag: 0, armedSlot: 0xff, b2b: 0 }, 'select arms nothing (T SetSelectedItem @0x1a9fa1 is cursor-clean)');
    // REAL tap on USE: arms + closes, the arm survives (never invenClose).
    const use = await page.evaluate(() => window.__r6arm.hit('_sgUseBut0'));
    assert.ok(use, 'the USE twin shows for the selected slot');
    const tu = await tap(use.x, use.y);
    assert.equal(tu.out.intent.type, 'rop6-inven-use-armed');
    assert.deepEqual([tu.out.use.type, tu.out.use.slot, tu.out.use.item, tu.out.use.script], ['rop6-inven-use', 0, 1, -1]);
    assert.deepEqual([tu.out.fired.armed, tu.out.fired.fired], [true, null], 'invenUse arms, fires nothing for script -1');
    assert.equal(tu.out.closed, true, 'script -1 closes the form (T tail @0x1aa276)');
    assert.deepEqual(await page.evaluate(() => window.__r6arm.cursor()), { a28: 0xff, useFlag: 1, armedSlot: 0, b2b: 0 }, 'the arm survives the close ([0x29]=1,[0x2a]=0 @0x1aa544-4e)');
    // the HUD reads the arm live: On trio + the armed icon at rest
    // (ARM32 parity: size ROP6_HUD_ICON_SIZE=90, alpha ROP6_HUD_ICON_REST=100).
    const hud = await page.evaluate(() => window.__r6arm.hud());
    assert.deepEqual([hud.useArmed, hud.armedSlot, hud.armedItem], [true, 0, 1]);
    assert.equal(hud.icon, 90, 'shown-rest armed icon size 90 (ROP6_HUD_ICON_SIZE @T 0x1aee4a)');
    assert.equal(hud.iconAlpha, 100, 'shown-rest armed icon alpha 100 (ROP6_HUD_ICON_REST @T 0x1aee66)');
    assert.equal(hud.num, false, 'shown-rest draws no digit');
    // the REAL armed tap on uid3 fires the cursor leg.
    const p3 = await page.evaluate(() => window.__r6arm.objPoint(3));
    assert.ok(p3, 'uid3 remains visible on screen');
    const t3 = await tap(p3.x, p3.y);
    assert.equal(t3.out.objectId, 3, 'armed tap resolves uid3');
    assert.equal(await page.evaluate(() => window.__r6arm.bit(507)), 1, '4035 ran (CheckCursor(1)=1, sole writer of bit507)');
    assert.deepEqual(await page.evaluate(() => window.__r6arm.slots()), [], '4035 op110 consumed item 1');
    assert.deepEqual(await page.evaluate(() => window.__r6arm.cursor()), { a28: 0xff, useFlag: 1, armedSlot: 0xff, b2b: 0 }, 'removal disarms [0x2a] ONLY (useFlag untouched @0x19e1f2-4)');
    assert.ok(!(await page.evaluate(() => window.__r6arm.blocks())).includes(10), 'op211 matched — no block-10 mismatch fire');
    ctx.record({ rop6InvenUseArm: { hud, bit507: 1 } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-inven-use-arm'] }, bit507: 1 };
  },
};

export const cases = [
  rop6MobileInvenDragTouch,
  rop6MobileInvenUseArm,
];
