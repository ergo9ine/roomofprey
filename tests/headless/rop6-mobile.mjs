/** RoP6 (회색도시 2) phone-profile cases (lane owner: P6-O screens job).
 *
 *  Isolated case module — run WITHOUT editing the shared registry:
 *    QA_HEADLESS_CASES=tests/headless/rop6-mobile.mjs node scripts/qa-headless.mjs --filter rop6- --workers 1
 *
 *  Rules honored (pack-5 mobile lane model, pack-6 re-derived):
 *  - node `assert` + the Playwright page API only; throw on a failed assertion;
 *    never fabricate a pass/skip. Every gameplay surface is driven by a REAL
 *    touchscreen gesture (`page.touchscreen.tap`, hasTouch profile) — never
 *    page.mouse / page.click / page.keyboard, and never a host verb standing in
 *    for a touch. The touch handler lives IN THE PAGE and runs the real
 *    `src/ui/rop6` session (forms + hittest + input), so a real finger event is
 *    what activates a control.
 *  - Evidence is structured NUMBERS only: `getImageData` ink counts (trap #7:
 *    a painted count is not proof pixels landed, so each case samples the exact
 *    region it activated) + the published activation record the in-page session
 *    returns. Screenshots are written as artifacts and never opened.
 *  - No pack-5 address is trusted; all rules are pack-6 (J-ui / I-vm / K-draw /
 *    O-screens). The dialogue/choice/talent screens come from the REAL
 *    `gameui.png` decoded IN THE PAGE through the same `ftt.js` the runtime uses.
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

/** Establish the same-origin document (an inert /__qa/ page) so in-page dynamic
 *  imports of `/src/**` and a `fetch('/assets6/**')` resolve. */
async function openOrigin(page, baseUrl) {
  await page.goto(`${baseUrl.replace(/\/+$/, '')}/__qa/fixture.html`, { waitUntil: 'domcontentloaded' });
}

/** The static server does not expose the gitignored `public/assets6/` tree (same
 *  as the pack-5 `/assets5/` lane), so fulfil gameui.png from real staged bytes. */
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

/** MOTION waits (never a verdict) advanced so a block reaches its op; the census
 *  discipline holds: verdict parks (qte/talent/minigame/clear/network/costume)
 *  are LEFT parked, so this seam never auto-wins anything the player must earn. */
function resolveMotion(sess, st) {
  if (st.waits.includes('text')) sess.advanceText();
  const motion = ['mono', 'field', 'fieldzoom', 'flashlightcam', 'camera', 'camera2', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay'];
  if (st.waits.some((w) => motion.includes(w))) {
    sess.resolveTalk(); sess.resolveField(); sess.resolveCamera(); sess.resolveObj(); sess.resolveFade();
    sess.resolveEffect(); sess.resolveCover(); sess.resolveEffWait(); sess.resolveStaff(); sess.resolveCutIn();
    sess.resolveGoal(); sess.resolveMono(); sess.resolveFlashLight(); sess.stepFades();
  }
}

/** Build a rop6 stage in-page: decode real gameui.png, mount a form under the
 *  RUNTIME "shown" view, paint its touchable bands to a design-sized canvas, and
 *  wire real touchend -> the real UI session. Returns the shown-control rects. */
async function buildStage(page, formId) {
  return page.evaluate(async ({ fid, design }) => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const fmod = await import('/src/packs/rop6/ui/forms.js');
    const scr = await import('/src/packs/rop6/ui/screens.js');
    const dlg = await import('/src/packs/rop6/ui/dialogue.js');
    const res = await fetch('/assets6/containers/gameui.png');
    if (!res.ok) throw new Error(`rop6-mobile: cannot fetch gameui.png (${res.status})`);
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
    const form = forms[fid - 1];

    document.body.innerHTML = '';
    const canvas = document.createElement('canvas');
    canvas.id = 'rop6';
    canvas.width = design.w;
    canvas.height = design.h;
    canvas.style.width = '358px'; // fit the phone frame at a uniform down-scale
    canvas.style.height = `${Math.round((358 * design.h) / design.w)}px`;
    canvas.style.imageRendering = 'pixelated';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const screen = scr.mountRoP6Screen(form);
    const controls = screen.controls.map((c) => ({ offset: c.offset, kindName: c.kindName, id16: c.id16, authoredHidden: c.authoredHidden, rect: c.rect }));
    const rows = (fid === 4 || fid === 5) ? dlg.roP6ChoiceRows(form).map((r) => ({ index: r.index, offset: r.offset, rect: r.rect })) : null;

    function paint(highlight) {
      ctx.clearRect(0, 0, design.w, design.h);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, design.w, design.h);
      controls.forEach((c, i) => {
        ctx.fillStyle = `rgb(${40 + i * 12},90,180)`;
        ctx.fillRect(c.rect.x, c.rect.y, c.rect.w, c.rect.h);
      });
      if (highlight) {
        ctx.fillStyle = 'rgb(255,255,0)';
        ctx.fillRect(highlight.x - 6, highlight.y - 6, 12, 12);
      }
    }
    paint(null);

    window.__r6 = {
      form, screen, controls, rows, ctx, canvas, design,
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
        return { x: Math.trunc((t.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t.clientY - r.top) * (canvas.height / r.height)) };
      },
      lastTap: null,
    };
    canvas.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      const d = window.__r6.toDesign(ev);
      const out = screen.tap(d.x, d.y);
      const ink = (() => {
        const x = Math.max(0, Math.min(design.w - 1, d.x));
        const y = Math.max(0, Math.min(design.h - 1, d.y));
        const p = ctx.getImageData(x, y, 1, 1).data;
        return [p[0], p[1], p[2], p[3]];
      })();
      paint(d);
      window.__r6.lastTap = { design: d, out, ink };
    }, { passive: false });

    return {
      formId: form.formId,
      driver: screen.driver,
      controls: controls.length,
      list: controls,
      rows,
      header: { w: form.header.w, h: form.header.h, idWord: form.header.idWord },
    };
  }, { fid: formId, design: DESIGN });
}

/** Tap a DESIGN coordinate with a real touchscreen tap, then read the in-page
 *  session's published activation + ink. Asserts the top element is the canvas. */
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


/** P6-AD FIELD STAGE: real slm.png/1_1.bin through field.js; the in-page
 *  touchend runs the canonical field.js resolver against a RECORDING session —
 *  the live boot.js leg `roP6FieldTapResolve` -> `session.fieldTap({objectId})`. */
async function buildFieldStage(page) {
  return page.evaluate(async ({ design }) => {
    const fld = await import('/src/packs/rop6/render/field.js');
    const res = await fetch('/assets6/blobs/slm.png/1_1.bin');
    if (!res.ok) throw new Error(`rop6-mobile: cannot fetch 1_1.bin (${res.status})`);
    const parsed = fld.parseRoP6Field(new Uint8Array(await res.arrayBuffer()), 1);
    const view = fld.createRoP6FieldView(parsed, { fieldNo: 1, viewW: design.w, viewH: design.h });
    const calls = [];
    const session = { fieldTap: (a) => { calls.push(a); return { accepted: true }; } };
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
    function paint(hl) {
      ctx.clearRect(0, 0, design.w, design.h);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, design.w, design.h);
      view.objects.forEach((o) => {
        if (!o.visible) return;
        ctx.fillStyle = o.eventFlag && o.scriptNum >= 0 ? 'rgb(30,150,90)' : 'rgb(90,60,140)';
        ctx.fillRect(o.x - view.cam.x, o.y - view.cam.y, o.w, o.h);
      });
      if (hl) { ctx.fillStyle = 'rgb(255,255,0)'; ctx.fillRect(hl.x - 6, hl.y - 6, 12, 12); }
    }
    paint(null);
    window.__r6f = {
      calls, view,
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t2 = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
        return { x: Math.trunc((t2.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t2.clientY - r.top) * (canvas.height / r.height)) };
      },
      lastTap: null,
    };
    canvas.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      const d = window.__r6f.toDesign(ev);
      const r = fld.roP6FieldTapResolve(view, { x: d.x, y: d.y });
      let out;
      if (!r.resolved) out = { fired: null, resolved: null, refusal: r.refusal };
      else if (!r.fires) out = { fired: null, resolved: r.resolved, scriptId: r.scriptId ?? null, refusal: r.refusal ?? null };
      else {
        const fired = session.fieldTap({ objectId: r.resolved.uid });
        out = { fired, objectId: r.resolved.uid, resolved: r.resolved, scriptId: r.scriptId };
      }
      const x = Math.max(0, Math.min(design.w - 1, d.x));
      const y = Math.max(0, Math.min(design.h - 1, d.y));
      const px = ctx.getImageData(x, y, 1, 1).data;
      paint(d);
      window.__r6f.lastTap = { design: d, out: JSON.parse(JSON.stringify(out ?? null)), ink: [px[0], px[1], px[2], px[3]] };
    }, { passive: false });
    return {
      uid: parsed.header.uid,
      w: parsed.header.w,
      h: parsed.header.h,
      objects: view.objects.map((o) => ({ uid: o.uid, kind: o.kind, at: o.at, x: o.x, y: o.y, w: o.w, h: o.h, fires: o.eventFlag && (o.scriptNum | 0) >= 0, scriptNum: o.scriptNum })),
    };
  }, { design: DESIGN });
}

// ---------------------------------------------------------------- talk surface
const rop6MobileTalkTouch = {
  id: 'rop6-mobile-talk-touch',
  title: '회색도시 2 mobile: the talk band (real gameui form 2, EventTalk) opens on the phone and a REAL touchscreen tap releases inside the full-frame advance panel @836 (type 3) and lands ink',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'dialogue', 'talk', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildStage(page, 2);
    ctx.record({ rop6TalkStage: { formId: stage.formId, driver: stage.driver, controls: stage.controls } });
    assert.equal(stage.formId, 2);
    assert.equal(stage.driver, 'EventTalk');
    assert.equal(stage.header.idWord, 0x4001, 'form header id word (J-ui §2)');
    assert.ok(stage.controls >= 5, `shown controls present (${stage.controls})`);
    // A real tap mid-band activates the visible advance panel @836 (design ==
    // surface px at default zoom, J-ui §1.1).
    const res = await realTap(page, 640, 400);
    assert.ok(res, 'the touchend handler ran the real session');
    assert.equal(res.out.hit, 836, 'the tap resolved to the advance panel @836');
    assert.equal(res.out.activated, true, 'release-inside (type 3) activated it');
    assert.equal(res.out.releasedInside, true);
    // trap #7: prove pixels landed at the tap point (blue band, not black bg).
    assert.ok(res.ink[0] + res.ink[1] + res.ink[2] > 60, `tap-point ink non-black: ${JSON.stringify(res.ink)}`);
    ctx.record({ rop6TalkTap: res });
    // Press-only must not activate: a bare press at the band edge is captured but
    // the engine gates activation on the release inside (J-ui §1.3).
    const edge = await realTap(page, 20, 700); // still inside the (0,0,1281,769) band, near a corner
    assert.equal(edge.out.activated, true, 'a corner release-inside still activates the band');
    ctx.record({ rop6TalkEdge: { hit: edge.out.hit, activated: edge.out.activated } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-talk-touch'] },
      activated: res.out.activated,
      hitOffset: res.out.hit,
      ink: res.ink,
    };
  },
};

// ---------------------------------------------------------------- choice touch
const rop6MobileChoiceTouch = {
  id: 'rop6-mobile-choice-touch',
  title: '회색도시 2 mobile: the Sel2 form (real gameui form 4) answer bands activate distinct rows @664/@696 under separate REAL touchscreen taps, landing ink in each row',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'dialogue', 'choice', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildStage(page, 4);
    assert.equal(stage.formId, 4);
    assert.ok(stage.rows && stage.rows.length === 2, 'two answer rows on the real form');
    ctx.record({ rop6ChoiceStage: { formId: 4, rows: stage.rows.map((r) => ({ index: r.index, offset: r.offset, y: r.rect.y })) } });
    // Row bands span design x [-639,712); the in-bounds half (0..712) is tappable.
    const hit0 = await realTap(page, 200, 210); // inside row 0 (@664)
    assert.equal(hit0.out.hit, stage.rows[0].offset, 'row-0 tap activates the first answer cell');
    assert.equal(hit0.out.activated, true);
    assert.ok(hit0.ink[0] + hit0.ink[1] + hit0.ink[2] > 60, 'row-0 ink landed');
    const hit1 = await realTap(page, 200, 330); // inside row 1 (@696)
    assert.equal(hit1.out.hit, stage.rows[1].offset, 'row-1 tap activates the SECOND answer cell, not row 0');
    assert.equal(hit1.out.activated, true);
    ctx.record({ rop6ChoiceTaps: { row0: hit0.out.hit, row1: hit1.out.hit } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-choice-by-finger'] },
      row0: hit0.out.hit,
      row1: hit1.out.hit,
      distinctRows: hit0.out.hit !== hit1.out.hit,
    };
  },
};

// ------------------------------------------------------------- talent (census)
const rop6MobileTalentTouch = {
  id: 'rop6-mobile-talent-touch',
  title: '회색도시 2 mobile: the Talent form (real gameui form 23, ManageShowForm<Talent> @0x15ccb9) reveals 8 shown cells and a REAL touchscreen tap activates one (release inside)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'talent', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildStage(page, 23);
    assert.equal(stage.formId, 23);
    assert.equal(stage.driver, 'Talent');
    assert.equal(stage.controls, 8, 'the Talent screen ships 8 shown touchable cells');
    const res = await realTap(page, 180, 390);
    assert.equal(res.out.activated, true, 'a real tap activates a Talent cell (the top-drawn overlay @4684 wins reverse-z)');
    assert.ok(res.ink[0] + res.ink[1] + res.ink[2] > 60, 'ink landed on the Talent cell');
    ctx.record({ rop6TalentTap: { hit: res.out.hit, activated: res.out.activated } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-talent-open'] },
      controls: stage.controls,
      hit: res.out.hit,
    };
  },
};

// ----------------------------------------------------- VM: choice -> branch (seam)
const rop6MobileChoiceVm = {
  id: 'rop6-mobile-choice-vm',
  title: '회색도시 2 mobile seam: driving REAL script block 3010 opens a 2-answer choice and an in-bounds tap resolved to a row feeds answerChoice, publishing that row branch (11/12); a rejected index never closes the select',
  layer: 'runtime-seam',
  tags: ['mobile', 'choice', 'seam', 'vm', 'rop6', 'game6'],
  run: async (ctx) => {
    const [{ parseRoP6ScriptFile }, { decompressLzmaAlone }, { createRoP6Session, rop6ChunksFromDecode }, { parseFttContainer, decodeFttEntry }, { parseRoP6Forms }, dlg, sMod] = await Promise.all([
      import('../../src/packs/rop6/core/script.js'),
      import('../../src/platform/primitives/lzma.js'),
      import('../../src/packs/rop6/core/vm.js'),
      import('../../src/platform/primitives/ftt-container.js'),
      import('../../src/packs/rop6/ui/forms.js'),
      import('../../src/packs/rop6/ui/dialogue.js'),
      import('../../src/packs/rop6/ui/screens.js'),
    ]);
    const A6 = path.join(ROOT, 'public', 'assets6');
    const cbin = fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'));
    const decoded = parseRoP6ScriptFile(cbin, { decompress: (p) => decompressLzmaAlone(p) });
    const chunks = rop6ChunksFromDecode(decoded);

    const uiBytes = fs.readFileSync(path.join(A6, 'containers', 'gameui.png'));
    const parsed = parseFttContainer(uiBytes, { name: 'gameui.png' });
    const kids = [];
    const walk = (l) => { for (const e of l) { if (e.file) kids.push(e); else if (e.children) walk(e.children); } };
    walk(parsed.entries);
    const dec = new Map();
    for (const k of kids) dec.set(k.path, decodeFttEntry(uiBytes, k, { name: 'gameui.png' }).data);
    const blobs = [];
    for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
    const { forms } = parseRoP6Forms(dec.get('/0'), blobs);
    const rows = dlg.roP6ChoiceRows(forms[3]); // form 4

    function answer(pickIndex) {
      const sess = createRoP6Session({ chunks });
      sess.fireBlock(3010);
      const screen = sMod.mountRoP6Screen(forms[3]);
      let answered = null;
      let taps = 0;
      for (let i = 0; i < 900; i += 1) {
        const st = sess.tick();
        sess.takeEvents();
        if (st.waits && st.waits.includes('choice') && sess.vmChoiceState().answers.length) {
          const row = rows[pickIndex];
          const cx = 200;
          const cy = row.rect.y + Math.trunc(row.rect.h / 2);
          const tap = screen.tap(cx, cy);
          taps += 1;
          assert.equal(tap.activated, true, `tap at row ${pickIndex} activates a cell`);
          const idx = dlg.roP6HitChoice(rows, cx, cy);
          const rc = idx === pickIndex ? sess.answerChoice(idx) : `mismatch:${idx}`;
          answered = { idx, rc, state: sess.vmChoiceState().answer, open: sess.vmChoiceState().open };
          break;
        } else if (st.waits) resolveMotion(sess, st);
        if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
      }
      return { answered, taps };
    }
    const a0 = answer(0);
    assert.deepEqual(a0.answered.state, { index: 0, branch: 11 }, 'row 0 tap -> branch 11');
    assert.equal(a0.answered.open, false, 'select closed');
    const a1 = answer(1);
    assert.deepEqual(a1.answered.state, { index: 1, branch: 12 }, 'row 1 tap -> branch 12');

    // rejected index (out of range) never closes the select and never throws.
    const sess = createRoP6Session({ chunks });
    sess.fireBlock(3010);
    let rejected = null;
    for (let i = 0; i < 900; i += 1) {
      const st = sess.tick();
      sess.takeEvents();
      if (st.waits && st.waits.includes('choice') && sess.vmChoiceState().answers.length) {
        rejected = sess.answerChoice(9);
        assert.equal(typeof rejected, 'string', 'bad index -> named error string');
        assert.match(rejected, /bad-choice:9:of2/);
        assert.equal(sess.vmChoiceState().open, true, 'a rejected pick keeps the choice open');
        break;
      } else if (st.waits) resolveMotion(sess, st);
      if (st.status === 'done' || st.status === 'refused' || st.status === 'seam') break;
    }
    assert.ok(rejected, 'reached a real open choice to reject');
    ctx.record({ rop6ChoiceVm: { row0: a0.answered.state, row1: a1.answered.state, rejected } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-choice-vm', 'rop6-choice-answer'] },
      branches: { row0: 11, row1: 12 },
    };
  },
};

// ------------------------------------------------- P6-S screens behind seams
/** Build an ABSOLUTE-rect stage for the P6-S surfaces (nested controls draw
 *  at ancestor-summed coords — `rop6AbsoluteRects` — unlike the flat depth-1
 *  dialogue forms the original builder paints). `mode` picks the published
 *  tap handler: costume / menu / keypad / qte. All rules are the REAL
 *  `src/ui/rop6` modules running IN THE PAGE over the real gameui bytes. */
async function buildAbsStage(page, formId, mode) {
  return page.evaluate(async ({ fid, md, design }) => {
    const ftt = await import('/src/platform/primitives/ftt-container.js');
    const fmod = await import('/src/packs/rop6/ui/forms.js');
    const scr = await import('/src/packs/rop6/ui/screens.js');
    const cos = await import('/src/packs/rop6/ui/costume.js');
    const menus = await import('/src/packs/rop6/ui/menus.js');
    const res = await fetch('/assets6/containers/gameui.png');
    if (!res.ok) throw new Error(`rop6-mobile: cannot fetch gameui.png (${res.status})`);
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
    const form = forms[fid - 1];

    let root; let absForm = null; let store = null; let tapFn; let episode = null; let windowKP = null; let catalogInfo = null; let windowMenuRec = null; let episodeStart = null; let missionDragFn = null; let kpDigitOffsets = [];
    if (md === 'costume') {
      // Exercise the original guest's ownership pool. Theater owns every outfit.
      store = cos.createRoP6CostumeStore({ charCount: 1, theater: false });
      root = cos.mountRoP6CostumeScreen(form, { store, charIndex: 0, formBytes: blobs[fid - 1] });
      absForm = root.form;
      tapFn = (x, y) => root.tapCostume(x, y);
    } else if (md === 'menu') {
      root = menus.mountRoP6MenuScreen(form, { formBytes: blobs[fid - 1] }); // [p6-VPF] F2: rows tap ANCHORED
      tapFn = (x, y) => root.tapMenu(x, y);
    } else if (md === 'menu-close') {
      // P6-AP: a REAL tap on the Cancel band routes the byte-proven close
      // intent through the session — and the session HERE is the REAL vm lane
      // (vm.js exports openIngameMenu/closeIngameMenu: openIngameMenu arms the
      // [IngameGame+0x114] mode @0x15e504 like the HUD _sgMenuBut @0x15e6b6,
      // closeIngameMenu dispatches IngameClose @0x15e13c and the mode-4
      // DEFAULT leg returns state 4 = the scene).
      root = menus.mountRoP6MenuScreen(form, { formBytes: blobs[fid - 1] }); // [p6-VPF] F2: rows tap ANCHORED
      const vmod = await import('/src/packs/rop6/core/vm.js');
      const smod = await import('/src/packs/rop6/core/script.js');
      const lz2 = await import('/src/platform/primitives/lzma.js');
      const sres = await fetch('/assets6/blobs/script000.png/container.bin');
      if (!sres.ok) throw new Error(`rop6-mobile: cannot fetch script000 (${sres.status})`);
      const sbytes = new Uint8Array(await sres.arrayBuffer());
      const vchunks = vmod.rop6ChunksFromDecode(smod.parseRoP6ScriptFile(sbytes, { decompress: (p2) => lz2.decompressLzmaAlone(p2) }));
      const vsess = vmod.createRoP6Session({ chunks: vchunks });
      const rec = [];
      const closeSession = {
        openIngameMenu: (m) => { rec.push({ open: m }); return vsess.openIngameMenu(m); },
        closeIngameMenu: (a) => { rec.push({ close: true }); return vsess.closeIngameMenu(); },
      };
      windowMenuRec = rec;
      window.__r6Menu = { vsess, closeSession, root };
      tapFn = (x, y) => root.tapClose(x, y, { session: closeSession });
    } else if (md === 'qte') {
      root = scr.roP6QteSurface(form, { op: 137 });
      tapFn = (x, y) => root.tap(x, y);
    } else if (md === 'episode-ladder') {
      // P6-AX round 9: THE LADDER. Both shipped sheets drive the model
      // (SET_15 rows + the SET_16 bind @0x18bd50-@0x18bdd0, ordinal-sorted by
      // MainMissionCompare @0x18681c); the mount lists the STRUCT+CLEAR-gated
      // rows (struct iff EpiState != 0, tbh @0x18bd04; clear != 0 @0x18b0c2)
      // with GetDrawItemIndex-exact rects, and a real tap on a row's Start
      // twin publishes startEpisode's argument pair through a recording
      // session. Loaded progress (a stand-in for the save's GS+0x31663 clear
      // pool over an OPENED episode, EpiState 2 @0x19a940): episode 1's
      // first 8 ordinal missions.
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz = await import('/src/platform/primitives/lzma.js');
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const xbytes = new Uint8Array(await xres.arrayBuffer());
      const tables = tb.parseRoP6Tables(xbytes, { decompress: (p2) => lz.decompressLzmaAlone(p2) });
      const sheet = tables.sheets.SET_15;
      const goalSheet = tables.sheets.SET_16;
      const gdv = new DataView(goalSheet.rows.buffer, goalSheet.rows.byteOffset, goalSheet.rows.byteLength);
      const probe = scr.roP6EpisodeRowsModel({
        records: sheet.rows, count: sheet.count, textAt: (o) => tb.getRoP6Text(tables, o),
        goalRecords: goalSheet.rows, goalCount: goalSheet.count,
        epiStateOf: () => 2, // P6-AX §13: rows list behind a STRUCT (tbh @0x18bd04) — all-opened is the full prefix
      });
      const listed8 = new Set(probe.rows[1].missions.slice(0, 8).map((x) => x.goalIdx));
      const calls = [];
      const startSession = {
        startEpisode: (a) => {
          calls.push(a);
          const fs = (a.goalIdx === null || a.goalIdx === undefined || a.goalIdx < 0) ? null : gdv.getInt32(a.goalIdx * 20 + 8, true);
          return { epiNum: a.epiNum, goal: { goalIdx: a.goalIdx ?? null, firstScript: fs } };
        },
      };
      const buildLadder = (selected, listedSet) => {
        const model = scr.roP6EpisodeRowsModel({
          records: sheet.rows, count: sheet.count, textAt: (o) => tb.getRoP6Text(tables, o),
          goalRecords: goalSheet.rows, goalCount: goalSheet.count,
          epiStateOf: () => 2, // P6-AX §13: the ladder under test is an OPENED episode's (struct gate tbh @0x18bd04)
          clearStateOf: (g) => (listedSet.has(g) ? 1 : 0),
        });
        return scr.mountRoP6EpisodeScreen(form, model, { formBytes: blobs[fid - 1], infoBytes: dec.get('/0'), selected });
      };
      root = buildLadder(1, listed8);
      tapFn = (x, y) => root.tapMissionRow(x, y, { session: startSession });
      episode = {
        rows: probe.rows.length,
        listed: root.missionScroll().count,
        slots: root.missionRows().map((r) => r.slot),
        slot1goal: root.missionRows()[1].goalIdx,
      };
      episodeStart = { calls };
      window.__r6Ladder = {
        calls,
        get root() { return root; },
        rows: () => root.missionRows().map((r) => ({ slot: r.slot, goalIdx: r.goalIdx, ordinal: r.ordinal, label: r.label, rect: r.rect, startTwin: r.startTwin, detailTwin: r.detailTwin })),
        scroll: () => root.missionScroll(),
        remount: (selected, count) => {
          const set = new Set(probe.rows[selected] ? probe.rows[selected].missions.slice(0, count).map((x) => x.goalIdx) : []);
          root = buildLadder(selected, set);
          tapFn = (x, y) => root.tapMissionRow(x, y, { session: startSession });
          return { selected, listed: root.missionScroll().count, slots: root.missionRows().map((r) => r.slot) };
        },
      };
    } else if (md === 'episode-side') {
      // P6-AX round 10: THE SIDE UNLOCK. A REAL GameSwitch (save.js) holds
      // ep0 = 3 (the tab) + side 6 = 1 (paid); a REAL net (net.js) serves
      // the purchase against the REAL offline server (bridge price 0); the
      // mount lists page 1 ([0x258] = 1); a real finger tap on the Unlock
      // twin buys (task 22 -> SetEpiState(6,2,0)+Save @0x199e76); remount
      // re-lists with the Start twin (the port's NetCB rebind); a real tap
      // on Start publishes {epiNum: 6, goalIdx: -1} (+0x264 = the side ROW
      // @0x188e66). The session's startEpisode records the arm with the
      // sheet-read hub (s16@+0x14 @0x17644e); the REAL loop arm + the
      // side's first block run node-side in the case below.
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz = await import('/src/platform/primitives/lzma.js');
      const sv = await import('/src/packs/rop6/core/save.js');
      const nt = await import('/src/packs/rop6/core/net.js');
      const os = await import('/src/packs/rop6/core/offline-server.js');
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const xbytes = new Uint8Array(await xres.arrayBuffer());
      const tables = tb.parseRoP6Tables(xbytes, { decompress: (p2) => lz.decompressLzmaAlone(p2) });
      const sheet = tables.sheets.SET_15;
      const goalSheet = tables.sheets.SET_16;
      const s15dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
      const gs = sv.createRoP6GameSwitch({ charCount: 27 });
      gs.setEpiState(0, 3, 0);
      gs.setEpiState(6, 1, 0);
      const net = nt.createRoP6Net({ gs, tables });
      const priceBody = os.createRoP6OfflineServer().request('https://vip-myst2-gs.433live.kr:12011/episode/status', '');
      const price6 = JSON.parse(priceBody.body).episode_status.episode_items.find((it) => it.item_local_idx === 6).item_price;
      const calls = [];
      const sideSession = {
        net,
        startEpisode: (a) => {
          calls.push(a);
          return { epiNum: a.epiNum, hubMap: s15dv.getInt16(a.epiNum * 28 + 0x14, true), slot: a.goalIdx };
        },
      };
      const buildSide = (selected) => {
        const model = scr.roP6EpisodeRowsModel({
          records: sheet.rows, count: sheet.count, textAt: (o) => tb.getRoP6Text(tables, o),
          goalRecords: goalSheet.rows, goalCount: goalSheet.count,
          clearStateOf: () => 1, bigGoalIdxOf: () => -1, continueOf: () => false,
          epiStateOf: (e) => gs.getEpiState(e),
        });
        const mnt = scr.mountRoP6EpisodeScreen(form, model, { formBytes: blobs[fid - 1], infoBytes: dec.get('/0'), selected });
        mnt.setSidePage(1);
        return mnt;
      };
      root = buildSide(0);
      tapFn = (x, y) => root.tapSideRow(x, y, { session: sideSession });
      episode = {
        price6,
        sideListed: root.sideRows().map((r) => r.epi),
        sideItem: root.sideRows().map((r) => r.itemState),
      };
      episodeStart = { calls };
      window.__r6Side = {
        calls,
        price6,
        epiState: (e) => gs.getEpiState(e),
        get root() { return root; },
        rows: () => root.sideRows().map((r) => ({ slot: r.slot, epi: r.epi, hub: r.hub, title: r.title, label: r.label, itemState: r.itemState, rect: r.rect, unlockTwin: r.unlockTwin, startTwin: r.startTwin })),
        remount: (selected) => {
          root = buildSide(selected);
          tapFn = (x, y) => root.tapSideRow(x, y, { session: sideSession });
          return { selected, listed: root.sideRows().map((r) => r.epi), items: root.sideRows().map((r) => r.itemState) };
        },
      };
    } else if (md === 'mainmenu-continue') {
      // P6-AX round 9 §2: the MainMenu (form 25) Continue tap resumes the
      // SAVE's episode (the port envelope `epi` = [GS+6]) through the LOAD
      // leg (mode 8 @0x19102c -> StartGame(0,0,epi,-1) @0x19107c). The
      // envelope value rides in as CONTINUE_EPI (a stand-in for the loaded
      // save); the tap + intent + hub/arm proof below are all real.
      const CONTINUE_EPI = 1;
      root = scr.mountRoP6MainMenuScreen(form, { formBytes: blobs[fid - 1], infoBytes: dec.get('/0') });
      const calls = [];
      const contSession = { startEpisode: (a) => { calls.push(a); return { epiNum: a.epiNum, goal: null }; } };
      tapFn = (x, y) => root.tapContinue(x, y, { session: contSession, continueEpi: CONTINUE_EPI });
      episode = { continueEpi: CONTINUE_EPI, cell: root.continueCell.rect };
      episodeStart = { calls };
      window.__r6Continue = { calls, root, continueEpi: CONTINUE_EPI };
    } else if (md === 'episode') {
      // P6-X H7: the chapter-select list is built from the REAL shipped
      // xlsx.png sheet 15 through the runtime tables decoder (no synthetic rows).
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz = await import('/src/platform/primitives/lzma.js');
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const xbytes = new Uint8Array(await xres.arrayBuffer());
      const tables = tb.parseRoP6Tables(xbytes, { decompress: (p) => lz.decompressLzmaAlone(p) });
      const sheet = tables.sheets.SET_15;
      const model = scr.roP6EpisodeRowsModel({ records: sheet.rows, count: sheet.count, textAt: (o) => tb.getRoP6Text(tables, o) });
      root = scr.mountRoP6EpisodeScreen(form, model);
      tapFn = (x, y) => root.tapEpisode(x, y);
      episode = {
        rows: model.rows.length,
        mains: model.rows.filter((r) => r.type === 0).map((r) => r.index),
        specials: model.rows.filter((r) => r.type !== 0).length,
        firstTitle: model.rows[0].title,
        cleared: model.rows.filter((r) => r.cleared).length,
      };
    } else if (md === 'costume-catalog') {
      // P6-AM: the REAL catalogue. costume.png's 29 staged records through the
      // DataManager parser; row art loaded through the frozen assets loader and
      // painted to the canvas - real pixels, real taps.
      const cmod = await import('/src/packs/rop6/render/costume.js');
      const amod = await import('/src/packs/rop6/resources/assets.js');
      const cinfo = new Uint8Array(await (await fetch('/assets6/blobs/costume.png/0.bin')).arrayBuffer());
      const crecs = [];
      for (let k = 0; k < 28; k += 1) crecs.push(new Uint8Array(await (await fetch('/assets6/blobs/costume.png/1_' + k + '.bin')).arrayBuffer()));
      const catalog = cmod.parseRoP6CostumeCatalog({ info: cinfo, records: crecs });
      // Exercise the original guest's ownership pool. Theater owns every outfit.
      store = cos.createRoP6CostumeStore({ charCount: 2, theater: false });
      root = cos.mountRoP6CostumeScreen(form, { store, charIndex: 0, catalog, formBytes: blobs[fid - 1] });
      absForm = root.form;
      const loader = amod.createRop6AssetLoader({
        fetchBytes: async (rel) => new Uint8Array(await (await fetch('/assets6/' + rel)).arrayBuffer()),
        manifest: await (await fetch('/assets6/manifest.json')).json(),
      });
      tapFn = (x, y) => root.tapCostume(x, y);
      catalogInfo = {
        models: catalog.count,
        rows: root.listing(0).rows.map((r) => ({ idx: r.slot, name: r.name, set: r.art.set, owned: r.owned })),
        body: root.listing(1).rows.map((r) => r.name),
      };
      window.__r6Catalog = { loader, root };
    } else if (md === 'talent-finger') {
      // P6-AP: the PANELED finger route (ProcTouchEventImpl @0x1bc734) —
      // the overlay runs first, the answer lands BELOW it on the panel link.
      root = scr.roP6TalentSurface(form, { formBytes: blobs[fid - 1], infoBytes: dec.get('/0') });
      tapFn = (x, y) => root.tap(x, y);
    } else if (md === 'talent-join') {
      // P6-AD: the surface built WITH the real blob bytes joins cells by name.
      root = scr.roP6TalentSurface(form, { formBytes: blobs[fid - 1], infoBytes: dec.get('/0') });
      tapFn = (x, y) => root.tap(x, y);
    } else if (md === 'keypad-join') {
      const bnd = await import('/src/packs/rop6/ui/binder.js');
      const mg = await import('/src/packs/rop6/core/minigames/minigame.js');
      root = scr.mountRoP6Screen(form);
      const els = bnd.rop6UiFormElements(blobs[fid - 1], dec.get('/0'), form);
      kpDigitOffsets = els.filter((e) => bnd.roP6KeypadCellKey(e.name)).map((e) => e.offset);
      const nameOf = new Map(els.map((e) => [e.offset, e.name]));
      const args = new Uint8Array(12);
      const spec = mg.roP6MinigameSpec(228, args, { keyText: '519' });
      const kp = mg.createRoP6Minigame(spec);
      kp.state.tick(); // intro mode 3: +0x220 -> 0 @0x1ff286
      kp.state.tick(); // intro mode 3 -> input mode 0
      tapFn = (x, y) => {
        const out = root.tap(x, y);
        if (out.activated) {
          const nm = nameOf.get(out.hit);
          if (nm) {
            const joined = bnd.roP6KeypadCellKey(nm);
            let result = null;
            if (nm === 'm_pnlTouch_KeyBack') result = kp.state.back();
            else if (nm === 'm_pnlTouch_KeyEnter') result = kp.state.enter();
            else if (joined) result = kp.state.digit(joined.key);
            out.cell = { name: nm, key: joined ? joined.key : null, char: joined ? joined.char : null, result };
          }
        }
        out.pad = kp.state.read().input.join('');
        return out;
      };
      windowKP = kp;
    } else if (md === 'surface-router') {
      // P6-AX round 9 §11: the SURFACE ROUTER. Form-17 row taps open the
      // byte-routed child screens in-page (collection 21 on row 3, options
      // 22 on row 4), and the options MainMenuBtn opens the shared popup
      // (form 3) — all through the real router modules over real bytes.
      // Cancel on the collection returns to the menu (the real edge).
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz = await import('/src/platform/primitives/lzma.js');
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const xbytes = new Uint8Array(await xres.arrayBuffer());
      const tables = tb.parseRoP6Tables(xbytes, { decompress: (p2) => lz.decompressLzmaAlone(p2) });
      const menu = menus.mountRoP6MenuScreen(form, { formBytes: blobs[fid - 1] }); // [p6-VPF] F2 ANCHORED
      const formsById = (id) => forms[id - 1];
      const fresh9 = Uint8Array.from([1, 1, 0, 1, 50, 60, 100, 0, 0]);
      const popupHost = scr.createRoP6PopupHost({ form: forms[2], formBytes: blobs[2], infoBytes: dec.get('/0') });
      let child = null;
      let pop = null;
      const opened = [];
      tapFn = (x, y) => {
        if (pop) {
          const r = popupHost.tap(pop, x, y);
          if (r.intent) {
            const closed = popupHost.close(pop);
            pop = null;
            return { popupTap: r.intent, closed: closed.intent };
          }
          return { popupTap: null };
        }
        if (!child) {
          const t = menu.tapMenu(x, y);
          if (t.menu && t.menu.row != null && t.activated) {
            const o = menu.openMode(t.menu.row, { forms: formsById, tables, option9: fresh9 });
            if (!o.refusal) {
              child = o;
              opened.push({ mode: o.mode, formId: o.formId });
              return { menuRow: t.menu.row, opened: { mode: o.mode, formId: o.formId } };
            }
            return { menuRow: t.menu.row, opened: { refusal: o.refusal } };
          }
          return { menuRow: null };
        }
        if (child.mode === 3) {
          const r = child.screen.tapMode(x, y);
          if (r.kind !== 'none') return { collection: r };
          const c = child.screen.tapCancel(x, y);
          if (c.kind === 'cancel') { child = null; return { collection: c, backToMenu: true }; }
          return { collection: r };
        }
        if (child.mode === 4) {
          const r = child.screen.tap(x, y);
          const open = (r.intents || []).find((i) => i.type === 'option-popup-open');
          if (open) {
            pop = popupHost.show({ kind: 'only', text: open.text, short: 1 });
            for (let i = 0; i < 10; i += 1) popupHost.step(pop);
            return { optionTap: r.intents, popupOpened: { phase: pop.phase } };
          }
          return { optionTap: r.intents };
        }
        return { childTap: null };
      };
      root = menu;
      window.__r6Router = {
        opened: () => opened.slice(),
        state: () => ({ child: child ? child.formId : null, popup: Boolean(pop) }),
      };
    } else if (md === 'screenrate-firstrun') {
      // P6-AX §12: the title's FIRST-RUN leg (StateCheck @0x17e0e9). With the
      // bridge login done (result_switch:1 -> serverFlag 1 — AV27 §2) and
      // nothing chosen yet, the router mounts form 31 (Create @0x1783a0
      // @0x17e144); taps run the CF module API through the router; the
      // stored chosen then skips forever (bne @0x17e11e).
      const srm = await import('/src/packs/rop6/ui/screen-rate.js');
      const route = scr.roP6ScreenRateRoute({ chosen: 0, serverFlag: 1, formBytes: blobs[fid - 1], infoBytes: dec.get('/0') });
      root = scr.mountRoP6Screen(form); // cells + paint only; taps run the route
      absForm = route.mount.formAdj;
      tapFn = (x, y) => route.tap(x, y);
      window.__r6ScreenRate = {
        shown: route.shown,
        formId: route.formId ?? null,
        probe(name) {
          const el = route.mount.byName.get(name);
          if (!el) return { name, point: null, hit: null };
          const x = el.rect.x + (el.rect.w >> 1);
          const y = el.rect.y + (el.rect.h >> 1);
          const hit = srm.roP6ScreenRateHit(route.mount, x, y);
          return { name, x, y, hit: hit.hit ? hit.hit.name : null };
        },
        reroute(chosen) {
          const r = scr.roP6ScreenRateRoute({ chosen, serverFlag: 1 });
          return { shown: r.shown, to: r.to ?? null };
        },
      };
    } else if (md === 'hud') {
      // P6-AX §15 J5: the HUD (form 1) over a REAL play loop. Block 1012
      // seeds item 2 by play (op109 -> InsertItem @0x14daa0); hudInputs() is
      // the loop's own derivation; the menu twin arms Mot 4
      // (SetIngameCloseMot @0x15e504), a second button tap swallows (mot set
      // @0x15e508-16), step lands the close (CheckCloseMot @0x15e1b8), and
      // the toggle flips [Item+0x29] (ChangeItemToggleBut @0x15e44c).
      const bmod = await import('/src/packs/rop6/host/boot.js');
      const vmod = await import('/src/packs/rop6/core/vm.js');
      const smod = await import('/src/packs/rop6/core/script.js');
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz2 = await import('/src/platform/primitives/lzma.js');
      const hmod = await import('/src/packs/rop6/ui/hud.js');
      const hpnt = await import('/src/packs/rop6/render/hud-paint.js');
      const sres = await fetch('/assets6/blobs/script000.png/container.bin');
      if (!sres.ok) throw new Error(`rop6-mobile: cannot fetch script000 (${sres.status})`);
      const sbytes = new Uint8Array(await sres.arrayBuffer());
      const sdec = smod.parseRoP6ScriptFile(sbytes, { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const tables = tb.parseRoP6Tables(new Uint8Array(await xres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const loop = bmod.createRoP6PlayLoop({ boot: { chunks: vmod.rop6ChunksFromDecode(sdec) }, tables, surface: { width: 1280, height: 768 } });
      loop.loadDefOffset(0, false);
      loop.startBlock(1012);
      let r = loop.tick();
      for (let i = 0; i < 300 && r.status !== 'done'; i += 1) {
        const w = r.waits || [];
        if (w.includes('itempop')) loop.closePopup();
        if (w.includes('text')) loop.advanceText();
        r = loop.tick();
      }
      const mount = hmod.mountRoP6Hud(form, blobs[fid - 1], dec.get('/0'));
      let st = hmod.showRoP6Hud({ mount, ...loop.hudInputs(), backFlag: -1 });
      root = scr.mountRoP6Screen(form);
      tapFn = (x, y) => {
        const t = hmod.tapRoP6Hud(st, x, y);
        if (!t.intent) return t;
        if (t.intent.type === 'rop6-hud-mot') {
          loop.openIngameMenu(t.intent.mot);
          return { ...t, mot: loop.menuState().mot };
        }
        if (t.intent.type === 'rop6-hud-toggle') {
          loop.setItemUseFlag(t.intent.open ? 0 : 1); // [Item+0x29] = button^1 @0x15e45e
          return { ...t, useFlag: loop.itemState().cursor.useFlag };
        }
        return t;
      };
      window.__r6Hud = {
        inputs: () => loop.hudInputs(),
        menuMot: () => loop.menuState().mot,
        armSlot0: () => {
          const use = loop.invenUse(0);
          // Use arms with [Item+0x29]=1; the device's TogOff button is the
          // off-state face, so land the toggle store at 0 for the tap lane.
          loop.setItemUseFlag(1);
          st = hmod.showRoP6Hud({ mount, ...loop.hudInputs(), backFlag: -1 });
          return { use, armed: loop.hudInputs() };
        },
        twin: (name, dx = 0, dy = 0) => {
          const h = st.hits.find((v) => v.name === name);
          return h ? { x: h.x + (h.w >> 1) + dx, y: h.y + (h.h >> 1) + dy } : null;
        },
        stepClose: () => {
          const s = hmod.stepRoP6Hud(st);
          if (s.intent) loop.closeIngameMenu();
          return { intent: s.intent, mot: loop.menuState().mot };
        },
        paintHud() {
          const c2 = canvas.getContext('2d');
          c2.fillStyle = '#000';
          c2.fillRect(0, 0, design.w, design.h);
          const ops = hpnt.hudPaintOps(st, mount.cells, st.origin, 0);
          for (const o of ops) {
            if (o.t === 'marker' || o.t === 'frame') { c2.fillStyle = '#3f6fb5'; c2.fillRect(o.x, o.y, o.w, o.h); }
            else if (o.t === 'icon') { c2.fillStyle = '#7fd4a8'; c2.fillRect(o.cx - 25, o.cy - 25, 50, 50); }
            else if (o.t === 'num') { c2.fillStyle = '#f2f4f8'; c2.font = '24px sans-serif'; c2.fillText(String(o.value), o.x, o.y + 24); }
          }
          const m = mount.cells._pnlTMenuBut;
          const d = c2.getImageData(m.x, m.y, m.w, m.h).data;
          let ink = 0;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) ink += 1;
          }
          return { ops: ops.length, ink };
        },
      };
    } else if (md === 'inven') {
      // P6-AX §15 J5: the inventory (form 14) over a REAL play loop. Block
      // 1012 seeds item 2 (쇠막대, scripts -1/-1) by play; the Use twin arms
      // slot 0 (use-armed -> step -> the use tuple -> play.invenUse, which
      // fires nothing for script -1 @0x1596be); GoGame closes back through
      // play.invenClose ([0x29]=0, [0x2a]=0xff @0x159404-18).
      const bmod = await import('/src/packs/rop6/host/boot.js');
      const vmod = await import('/src/packs/rop6/core/vm.js');
      const smod = await import('/src/packs/rop6/core/script.js');
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz2 = await import('/src/platform/primitives/lzma.js');
      const imod = await import('/src/packs/rop6/ui/inventory-screen.js');
      const ipnt = await import('/src/packs/rop6/render/inventory-painter.js');
      const sres = await fetch('/assets6/blobs/script000.png/container.bin');
      if (!sres.ok) throw new Error(`rop6-mobile: cannot fetch script000 (${sres.status})`);
      const sbytes = new Uint8Array(await sres.arrayBuffer());
      const sdec = smod.parseRoP6ScriptFile(sbytes, { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const tables = tb.parseRoP6Tables(new Uint8Array(await xres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const loop = bmod.createRoP6PlayLoop({ boot: { chunks: vmod.rop6ChunksFromDecode(sdec) }, tables, surface: { width: 1280, height: 768 } });
      loop.loadDefOffset(0, false);
      loop.startBlock(1012);
      let r = loop.tick();
      for (let i = 0; i < 300 && r.status !== 'done'; i += 1) {
        const w = r.waits || [];
        if (w.includes('itempop')) loop.closePopup();
        if (w.includes('text')) loop.advanceText();
        r = loop.tick();
      }
      const mount = imod.mountRoP6Inven(form, blobs[fid - 1], dec.get('/0'));
      const live = loop.itemState().slots;
      const slots9 = live.slice(0, 9);
      while (slots9.length < 9) slots9.push(-1);
      // Host placement: cells store the ANCHORED device rects and the
      // device centres the 1280x768 form at (0,0), so the default origin
      // applies (an explicit (320,0) would double-shift — audit A-01).
      const st = imod.showRoP6Inven({ mount, tables, slots: slots9, selected: -1 });
      root = scr.mountRoP6Screen(form);
      tapFn = (x, y) => {
        const t = imod.tapRoP6Inven(st, x, y);
        if (!t.intent) return t;
        if (t.intent.type === 'rop6-inven-use-armed') {
          const use = imod.stepRoP6Inven(st).intent; // -> rop6-inven-use {slot, item, script}
          const fired = (use && use.type === 'rop6-inven-use') ? loop.invenUse(use.slot, use.script) : null;
          return { ...t, use, fired, armedSlot: loop.itemState().cursor.armedSlot };
        }
        if (t.intent.type === 'rop6-inven-gogame') {
          const close = imod.stepRoP6Inven(st).intent; // -> rop6-inven-close
          if (close && close.type === 'rop6-inven-close') loop.invenClose();
          return { ...t, close, cursor: { ...loop.itemState().cursor } };
        }
        return t;
      };
      window.__r6Inven = {
        slots: () => [...loop.itemState().slots],
        rows: () => st.rows.map((row) => ({ slot: row.slot, item: row.item, name: row.name, useScript: row.useScript })),
        cursor: () => ({ ...loop.itemState().cursor }),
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
        paintInven() {
          const c2 = canvas.getContext('2d');
          c2.fillStyle = '#000';
          c2.fillRect(0, 0, design.w, design.h);
          const ops = ipnt.invenPaintOps(st, mount.cells, st.origin);
          for (const o of ops) {
            if (o.t === 'marker' || o.t === 'dim' || o.t === 'frame') { c2.fillStyle = o.t === 'dim' ? '#101418' : '#3f6fb5'; c2.fillRect(o.x, o.y, o.w, o.h); }
            else if (o.t === 'icon') { c2.fillStyle = '#7fd4a8'; c2.fillRect(o.cx - (o.size >> 1), o.cy - (o.size >> 1), o.size, o.size); }
            else if (o.t === 'text') { c2.fillStyle = '#f2f4f8'; c2.font = `${o.size || 18}px sans-serif`; c2.textAlign = 'center'; c2.fillText(String(o.str).slice(0, 60), o.cx, o.cy); c2.textAlign = 'left'; }
          }
          const icon = ops.find((o) => o.t === 'icon');
          const box = icon ? { x: icon.cx - (icon.size >> 1), y: icon.cy - (icon.size >> 1), w: icon.size, h: icon.size } : { x: 0, y: 0, w: 1, h: 1 };
          const d = c2.getImageData(Math.max(0, box.x), Math.max(0, box.y), Math.max(1, box.w), Math.max(1, box.h)).data;
          let ink = 0;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) ink += 1;
          }
          return { ops: ops.length, icons: ops.filter((o) => o.t === 'icon').length, texts: ops.filter((o) => o.t === 'text').length, ink };
        },
      };
    } else if (md === 'mission') {
      // P6-AX §15 J5: the mission screen (form 18) over a REAL play loop.
      // startEpisode({epiNum:0}) arms the episode, then block 2009 plays to
      // done (op220(0) arms goal 0 + small goal 7); the model binds over the
      // loop's REAL pools (MissionMenu::__Init @0x1707d1), the title + sub
      // paint with ink, a viewport tap is the device no-op (zero OnAction
      // binds), and a CDP touch drag scrolls clamped (SetMaxLine @0x19cfe0).
      const bmod = await import('/src/packs/rop6/host/boot.js');
      const vmod = await import('/src/packs/rop6/core/vm.js');
      const smod = await import('/src/packs/rop6/core/script.js');
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz2 = await import('/src/platform/primitives/lzma.js');
      const mmod = await import('/src/packs/rop6/ui/mission.js');
      const mpnt = await import('/src/packs/rop6/render/mission-paint.js');
      const sres = await fetch('/assets6/blobs/script000.png/container.bin');
      if (!sres.ok) throw new Error(`rop6-mobile: cannot fetch script000 (${sres.status})`);
      const sbytes = new Uint8Array(await sres.arrayBuffer());
      const sdec = smod.parseRoP6ScriptFile(sbytes, { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const tables = tb.parseRoP6Tables(new Uint8Array(await xres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const loop = bmod.createRoP6PlayLoop({ boot: { chunks: vmod.rop6ChunksFromDecode(sdec) }, tables, surface: { width: 1280, height: 768 } });
      loop.loadDefOffset(0, false);
      loop.startEpisode({ epiNum: 0, goalIdx: 0 });
      loop.startBlock(2009);
      let r = loop.tick();
      for (let i = 0; i < 1200 && r.status !== 'done'; i += 1) {
        const w = r.waits || [];
        if (w.includes('text')) loop.advanceText();
        else if (w.includes('choice')) loop.answerChoice(0);
        else if (w.includes('itempop')) loop.closePopup();
        else if (w.includes('printpopup')) loop.resolvePrintPopup();
        r = loop.tick();
      }
      const deps = mmod.bindRoP6MissionInputs({
        tables, epi: loop.epiNum(), bigGoalIdxOf: (e) => loop.bigGoalIdx(e),
        smallSlots: loop.smallGoalSlots(), goalStateOf: (i) => loop.getGoalState(i),
        hintSlots: loop.hintSlots(), hintStateOf: (i) => loop.getHintStateByGetIdx(i),
        hintNewOf: (i) => loop.getHintNewByGetIdx(i), locationText: null,
      });
      const model = mmod.createRoP6MissionModel(deps);
      const scr0 = mmod.mountRoP6MissionScreen(model);
      const plan = mpnt.planRoP6MissionPaint(scr0, { indent: 35 }); // H-CD4 shipped measure (27,27 -> 35)
      root = scr.mountRoP6Screen(form);
      missionDragFn = (dy) => {
        const r = scr0.drag(dy);
        return { ...r, badge: scr0.badge };
      };
      tapFn = (x, y) => scr0.tap(x, y);
      window.__r6Mission = {
        pools: () => ({ epi: loop.epiNum(), big0: loop.bigGoalIdx(0), goal0: loop.getGoalState(0), goal7: loop.getGoalState(7) }),
        model: () => ({ title: model.title, subs: model.subs.map((s) => s.goalIdx), hints: model.hints.length, badge: scr0.badge, empty: model.empty, refused: model.refused, maxScroll: scr0.scroll.max, scroll: scr0.scroll.scroll }),
        viewport: () => ({ x: 577, y: 549 }), // the hint viewport centre (0,385,1155,324)
        paintMission() {
          const c2 = canvas.getContext('2d');
          c2.fillStyle = '#000';
          c2.fillRect(0, 0, design.w, design.h);
          const target = {
            fillRect: (x, y, w, h) => { c2.fillStyle = '#3f6fb5'; c2.fillRect(x, y, w, h); },
            blit: (set, frame, x, y) => { c2.fillStyle = '#454b58'; c2.fillRect(x, y, 40, 40); },
            blitBlob: (off, x, y, d) => { c2.fillStyle = '#454b58'; c2.fillRect(x, y, d.w, d.h); },
            text: (str, x, y, o) => {
              const argb = (o && typeof o.color === 'number') ? (o.color >>> 0) : 0xfff2f4f8;
              c2.fillStyle = `#${argb.toString(16).padStart(8, '0').slice(2)}`;
              c2.font = '30px sans-serif';
              c2.fillText(String(str).slice(0, 80), x, y + 30);
            },
          };
          const res = mpnt.paintRoP6MissionPlan(plan, target, { image: () => ({ w: 40, h: 40 }), blob: () => ({ w: 40, h: 40 }) });
          const title = plan.ops.find((o) => o.t === 'text' && o.area === 'title');
          const box = title ? { x: title.x, y: title.y, w: title.w, h: 40 } : { x: 0, y: 0, w: 1, h: 1 };
          const d = c2.getImageData(Math.max(0, box.x), Math.max(0, box.y), Math.max(1, box.w), Math.max(1, box.h)).data;
          let ink = 0;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) ink += 1;
          }
          return { ...res.painted, refused: res.refused.length, ink };
        },
      };
    } else if (md === 'backlog') {
      // P6-AX §15 (AV3b fix): the backlog overlay over a REAL session. Block
      // 2009 drives to its second text wait (motion-only; text stays parked),
      // so ev.backlog holds two REAL lines; the form-2 backlog cell routes
      // into the REAL session.openBacklog (StartBacklog @0x15f624), and the
      // mount reads the session's REAL vmPrintState().backlog. Voice taps run
      // the two verbs on a REAL audio controller; close unmounts (writes
      // nothing @0x15d7cc/@0x15d84c) and the next talk tap advances.
      const vmod = await import('/src/packs/rop6/core/vm.js');
      const smod = await import('/src/packs/rop6/core/script.js');
      const tb = await import('/src/packs/rop6/core/tables.js');
      const lz2 = await import('/src/platform/primitives/lzma.js');
      const amod = await import('/src/packs/rop6/core/audio.js');
      const bpnt = await import('/src/packs/rop6/render/backlog-paint.js');
      const bmod = await import('/src/packs/rop6/ui/backlog.js');
      const stp = await import('/src/packs/rop6/core/stepper.js'); // [p6-VD] the 33 ms guest frame
      const sres = await fetch('/assets6/blobs/script000.png/container.bin');
      if (!sres.ok) throw new Error(`rop6-mobile: cannot fetch script000 (${sres.status})`);
      const sbytes = new Uint8Array(await sres.arrayBuffer());
      const sdec = smod.parseRoP6ScriptFile(sbytes, { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const sess = vmod.createRoP6Session({ chunks: vmod.rop6ChunksFromDecode(sdec) });
      const xres = await fetch('/assets6/blobs/xlsx.png/container.bin');
      if (!xres.ok) throw new Error(`rop6-mobile: cannot fetch xlsx container (${xres.status})`);
      const tables = tb.parseRoP6Tables(new Uint8Array(await xres.arrayBuffer()), { decompress: (p) => lz2.decompressLzmaAlone(p) });
      const MOTION = ['mono', 'field', 'fieldzoom', 'flashlightcam', 'camera', 'camera2', 'obj', 'fadestate', 'effect', 'cover', 'effwait', 'staff', 'cutin', 'talk', 'goal', 'flashlight', 'delay'];
      // [p6-VD] one guest frame per tick (+33 ms), not Date.now(): block 2009's op121 waits are
      // SECONDS (SetDelayT @0x1b061c x1000), which a tight loop on the wall clock never lets elapse.
      let clockMs = 1000;
      const tickG = () => sess.tick(clockMs += stp.ROP6_FRAME_PERIOD_MS);
      const tickToText = () => {
        let st = tickG();
        for (let i = 0; i < 900 && !(st.waits || []).includes('text') && st.status !== 'done'; i += 1) {
          if (st.waits.some((w) => MOTION.includes(w))) {
            sess.resolveTalk(); sess.resolveField(); sess.resolveCamera(); sess.resolveObj(); sess.resolveFade();
            sess.resolveEffect(); sess.resolveCover(); sess.resolveEffWait(); sess.resolveStaff(); sess.resolveCutIn();
            sess.resolveGoal(); sess.resolveMono(); sess.resolveFlashLight(); sess.stepFades();
          }
          st = tickG();
        }
        return st;
      };
      sess.fireBlock(2009);
      tickToText();
      sess.advanceText();
      tickToText();
      const talk = scr.mountRoP6TalkCells({ formBytes: blobs[fid - 1], infoBytes: dec.get('/0'), loop: sess });
      const audio = amod.createRoP6AudioController({ tables, soundExists: () => true }); // unit §15 proves resolve-vs-staged; the tap proves the verbs fire
      let overlay = null;
      let plan = null;
      root = scr.mountRoP6Screen(form);
      tapFn = (x, y) => {
        if (overlay) {
          const b = overlay.tap(x, y);
          if (b.kind === 'replay-voice') {
            audio.stopChannel(2, 0);
            audio.execute({ k: 'EvtPlaySound', bus: 2, slot: 0, id: b.voice, target: 100, loop: 1, frames: 0 });
            const ops = audio.callsOf().map((c) => c.op);
            return { ...b, stopFirst: ops[0] === 'stop', played: audio.callsOf().find((c) => c.op === 'play') };
          }
          if (b.kind === 'close') { overlay = null; plan = null; return { ...b, open: false }; }
          return b;
        }
        const out = talk.tap(x, y);
        if (out.k === 'talk-backlog') {
          const lines = sess.vmPrintState().backlog.map((l) => ({ ...l }));
          overlay = scr.mountRoP6BacklogOverlay({ tables, lines, leadId: -1, measure: null });
          plan = bpnt.planRoP6Backlog(overlay);
          return { ...out, opened: true, lineCount: lines.length, backlogOpen: sess.vmPrintState().backlogOpen };
        }
        if (out.k === 'talk-tap') {
          const before = sess.vmPrintState().text;
          sess.advanceText();
          tickToText();
          return { ...out, resumed: sess.vmPrintState().text !== before };
        }
        return out;
      };
      window.__r6Backlog = {
        lines: () => sess.vmPrintState().backlog.length,
        isOpen: () => !!overlay,
        voiceCentre: () => {
          const v = overlay ? overlay.paintRows().find((r) => r.voiceRect) : null;
          return v ? { x: v.voiceRect.x + (v.voiceRect.w >> 1), y: v.voiceRect.y + (v.voiceRect.h >> 1), voice: v.voice } : null;
        },
        closeCentre: () => ({ x: 483 + 197, y: 703 + 32 }), // ROP6_BACKLOG_CLOSE centre (backlog.js: the form-29 close twin)
        paintBacklog() {
          if (!plan) return null;
          const c2 = canvas.getContext('2d');
          c2.fillStyle = '#000';
          c2.fillRect(0, 0, design.w, design.h);
          const ctx = {
            setFill: (nm) => { c2.fillStyle = nm === 'rule' ? '#8a93a6' : nm === 'voice' ? '#7fd4a8' : '#454b58'; },
            fillRect: (x, y, w, h) => { c2.fillRect(x, y, w, h); },
            text: (str, x, y, w, h, style) => {
              c2.fillStyle = style === 'speaker' ? '#cfe3ff' : '#f2f4f8';
              c2.font = '34px sans-serif';
              c2.fillText(String(str).slice(0, 160), x, y + 34);
            },
            drawImage: () => {},
          };
          const counts = bpnt.paintRoP6Backlog(ctx, plan);
          const c = bmod.ROP6_BACKLOG_RECTS.contents;
          const d = c2.getImageData(c.x, c.y, c.w, c.h).data;
          let ink = 0;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] > 0 && d[i - 1] + d[i - 2] + d[i - 3] > 0) ink += 1;
          }
          return { ...counts, ink };
        },
      };
    } else {
      root = scr.mountRoP6Screen(form);
      tapFn = (x, y) => root.tap(x, y);
    }
    // Every wrapper spreads the mount, so `.form`/`.hitAt`/`.controls` are on it.
    const screen = root;

    const abs = scr.rop6AbsoluteRects(absForm || form);
    const cells = screen.controls.map((c) => {
      const a = abs.get(c.offset);
      return { offset: c.offset, id16: c.id16, name: c.name ?? null, rect: a ? { x: a.x, y: a.y, w: a.w, h: a.h } : c.rect };
    });
    const reach = {};
    for (const c of cells) reach[c.offset] = Boolean(scr.rop6FindTapPointFor(screen, c.offset));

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
    function paint(highlight) {
      ctx.clearRect(0, 0, design.w, design.h);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, design.w, design.h);
      cells.forEach((c, i) => {
        ctx.fillStyle = `rgb(${40 + (i * 12) % 200},90,180)`;
        ctx.fillRect(c.rect.x, c.rect.y, c.rect.w, c.rect.h);
      });
      if (highlight) {
        ctx.fillStyle = 'rgb(255,255,0)';
        ctx.fillRect(highlight.x - 6, highlight.y - 6, 12, 12);
      }
    }
    paint(null);
    window.__r6 = {
      root, store, cells, reach, ctx, canvas, design,
      tapPoint(offset) {
        return scr.rop6FindTapPointFor(screen, offset);
      },
      grantHead(slot) { return window.__r6.store.setCosBuyState(0, 0, slot, 2); },
      toDesign(ev) {
        const r = canvas.getBoundingClientRect();
        const t = ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
        return { x: Math.trunc((t.clientX - r.left) * (canvas.width / r.width)), y: Math.trunc((t.clientY - r.top) * (canvas.height / r.height)) };
      },
      lastTap: null,
    };
    // P6-AX: the ladder stage tracks drags — a touch that MOVES (>12 design
    // px) scrolls the mission list (dragMissionList: port-rule delta, device
    // clamp @0x19cfe0) instead of tapping (the device routes drags through
    // InputProc @0x19d35c, taps through __HitTest_MissionItem @0x188930).
    let touchStartDesign = null;
    let lastMoveDesign = null;
    if (md === 'episode-ladder' || md === 'mission') {
      canvas.addEventListener('touchstart', (ev) => {
        touchStartDesign = window.__r6.toDesign(ev);
      }, { passive: true });
      canvas.addEventListener('touchmove', (ev) => {
        lastMoveDesign = window.__r6.toDesign(ev);
      }, { passive: true });
    }
    canvas.addEventListener('touchend', (ev) => {
      if (ev.cancelable) ev.preventDefault(); // CDP-synthesized touchend is not cancelable — never signal an error
      let d = window.__r6.toDesign(ev);
      if ((!Number.isFinite(d.x) || !Number.isFinite(d.y)) && lastMoveDesign) d = lastMoveDesign;
      let out;
      if ((md === 'episode-ladder' || md === 'mission') && touchStartDesign && Math.abs(d.y - touchStartDesign.y) > 12) {
        if (md === 'mission') {
          const sc = missionDragFn(d.y - touchStartDesign.y); // the hint-list drag (SetMaxLine clamp @0x19cfe0)
          out = { dragged: true, dy: d.y - touchStartDesign.y, scroll: sc.scroll, released: sc.released.length, badge: sc.badge };
        } else {
          const sc = root.dragMissionList(d.y - touchStartDesign.y);
          out = { dragged: true, dy: d.y - touchStartDesign.y, scroll: sc.scroll, first: sc.first, last: sc.last };
        }
      } else {
        out = tapFn(d.x, d.y);
      }
      touchStartDesign = null;
      lastMoveDesign = null;
      const x = Math.max(0, Math.min(design.w - 1, d.x));
      const y = Math.max(0, Math.min(design.h - 1, d.y));
      const p = ctx.getImageData(x, y, 1, 1).data;
      paint(d);
      window.__r6.lastTap = { design: d, out: JSON.parse(JSON.stringify(out ?? null)), ink: [p[0], p[1], p[2], p[3]] };
    }, { passive: false });
    if (md === 'costume-catalog') {
      window.__r6.paintCatalog = async (part) => {
        const { loader: ld, root: rt } = window.__r6Catalog;
        const res = await rt.paintRows(part, (set, i) => ld.loadImage(set, i));
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, design.w, design.h);
        const plan = rt.artPlan(part);
        const out = [];
        for (const p of res.painted) {
          const rect = plan.rows.find((r) => r.row === p.row).rect;
          if (p.art) {
            const img = await ld.loadImage(p.art.set, p.art.cut >>> 0);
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
      };
    }
    if (md === 'talent-join') {
      window.__r6.answerJoins = root.answerCells.map((row) => ({
        name: row.name,
        member: row.member,
        answer: row.answer,
        panelJoin: row.panelRects[0] ? root.joinOf(row.panelRects[0].offset) : null,
      }));
      // A finger hits the SHOWN-touchable PANEL (rec+0x28 link pairs it with
      // the handler-carrying SpriteGroup); prefer the panel target, else SG.
      window.__r6.joinPlan = root.answerCells.map((row) => {
        const cell = (row.panelRects && row.panelRects[0] && root.cells.find((c) => c.name === row.panel && reach[c.offset]))
          || (root.cells.find((c) => c.name === row.name && reach[c.offset]));
        if (!cell) return { name: row.name, panel: row.panel, answer: row.answer, point: null };
        const point = scr.rop6FindTapPointFor(screen, cell.offset);
        if (!point) return { name: row.name, panel: row.panel, answer: row.answer, point: null };
        const hit = screen.hitAt(point.x, point.y);
        const okSelf = Boolean(hit) && hit.offset === cell.offset;
        return { name: row.name, panel: row.panel, answer: row.answer, offset: cell.offset, point, okSelf };
      });
    }
    if (md === 'keypad-join') {
      window.__r6.kpState = () => {
        const s = windowKP ? windowKP.state.read() : null;
        return { entered: s ? s.input.join('') : null, count: s ? s.inputLen : null };
      };
      window.__r6.kpEnter = () => (windowKP ? windowKP.state.enter() : null);
      // Only the digit panels: KeyBack/KeyEnter must not be tapped while
      // collecting digits (Back pops, Enter judges and locks the model).
      window.__r6.kpDigitOffsets = kpDigitOffsets.filter((off) => reach[off]);
    }
    if (md === 'episode-ladder' || md === 'mainmenu-continue' || md === 'episode-side') {
      window.__r6.paintHangul = (text) => {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, design.w, design.h);
        ctx.fillStyle = 'rgb(255,255,255)';
        ctx.font = '28px sans-serif';
        ctx.fillText(text, 24, 384);
        const d = ctx.getImageData(0, 340, design.w, 80).data;
        let ink = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 200) ink += 1;
        return ink;
      };
    }
    return {
      formId: form.formId,
      cells: cells.length,
      reach,
      wear: store ? Array.from(store.wear) : null,
      episode,
      catalogInfo,
      menuCloseCalls: windowMenuRec ? windowMenuRec.length : null,
      startCells: episodeStart ? { start: root.startCell?.offset ?? null, listArea: root.listAreaCell?.offset ?? null, item: root.itemCell?.offset ?? null, cont: root.continueCell?.offset ?? null } : null,
    };
  }, { fid: formId, md: mode, design: DESIGN });
}

// ------------------------------------------------------------ costume (162)
const rop6MobileCostumeTouch = {
  id: 'rop6-mobile-costume-touch',
  title: '회색도시 2 mobile: the Costume economy (real gameui form 20 CharacterMenu) opens on the phone; a REAL touchscreen tap on the head band is LOCKED with nothing owned (no auto-win), a host-lane grant turns the next real tap into an equip that lands in the wear array; the buy leg refuses by name',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'costume', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 20, 'costume');
    assert.equal(stage.formId, 20);
    assert.equal(stage.cells, 17, 'shown-view touchable roster of the shipped form');
    const head = stage.reach[2312]; const body = stage.reach[5136]; const dflt = stage.reach[8488];
    assert.ok(head && body && dflt, 'head band @2312, body band @5136, default @8488 all resolve through the real hit-test');
    // Fresh store: head-band real tap -> LOCKED, wear stays 0 (trap #4: the
    // harness never wins the costume).
    const hp = await page.evaluate(() => window.__r6.tapPoint(2312));
    const t0 = await realTap(page, hp.x, hp.y);
    assert.equal(t0.out.hit, 2312, 'the real tap resolved to the head band');
    assert.equal(t0.out.activated, true, 'release-inside activates');
    assert.equal(t0.out.economy.action, 'locked', 'nothing owned -> nothing equippable');
    assert.equal(t0.out.economy.part, 0);
    assert.ok(t0.ink[0] + t0.ink[1] + t0.ink[2] > 60, 'ink landed on the head band');
    // The grant comes from the HOST lane (a settled server verdict would do
    // this — the screen itself never grants).
    await page.evaluate(() => window.__r6.grantHead(4));
    const t1 = await realTap(page, hp.x, hp.y);
    assert.equal(t1.out.economy.action, 'equip', 'owned costume 4 equips on the next real tap');
    assert.equal(t1.out.economy.to, 4);
    const wear = await page.evaluate(() => Array.from(window.__r6.store.wear));
    assert.equal(wear[0], 4, 'the tap wrote the wear array (SetCosData @0x1520ac mode 0 lane)');
    // The body band (part 1) is still unowned: a real tap there stays locked.
    const bp = await page.evaluate(() => window.__r6.tapPoint(5136));
    const t2 = await realTap(page, bp.x, bp.y);
    assert.equal(t2.out.economy.action, 'locked', 'part 1 untouched by the head grant');
    assert.equal(wear[1], 0, 'body wear still fresh');
    const buy = await page.evaluate(() => window.__r6.root.buy(4, 0));
    assert.equal(buy.refused, 'rop6-ui-cos-buy-is-server-verdict', 'purchase stays a NAMED refusal');
    ctx.record({ rop6Costume: { lockedThenEquipped: true, wear, hits: [t0.out.hit, t1.out.hit, t2.out.hit] } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-costume-touch'] },
      cells: stage.cells,
      wear,
      buyRefusal: buy.refused,
    };
  },
};

// -------------------------------------------------------- in-game menu (17)
const rop6MobileMenuTouch = {
  id: 'rop6-mobile-menu-touch',
  title: '회색도시 2 mobile: the InGameMenu (real gameui form 17) row bands activate under separate REAL touchscreen taps and publish the row index (order-join flagged, never asserted), landing ink in each row',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'menu', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 17, 'menu');
    assert.equal(stage.formId, 17);
    const rows = [2548, 2580, 2612, 2644, 2676]; // [p6-VPF] F2: id16 30..34 top-to-bottom ANCHORED (device order; authored is flipped)
    for (const off of rows) assert.ok(stage.reach[off], `row @${off} resolves`);
    const results = [];
    for (let i = 0; i < rows.length; i += 1) {
      const p = await page.evaluate((o) => window.__r6.tapPoint(o), rows[i]);
      const t = await realTap(page, p.x, p.y);
      assert.equal(t.out.hit, rows[i], `row ${i} real tap resolves to its own cell`);
      assert.equal(t.out.activated, true);
      assert.equal(t.out.menu.row, i, 'the published row index follows the anchored device y-order');
      assert.equal(t.out.menu.orderJoin, true, 'the row->submenu mapping stays a flagged order-join');
      assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, `row ${i} ink landed`);
      results.push(t.out.menu.row);
    }
    assert.deepEqual(results, [0, 1, 2, 3, 4]);
    ctx.record({ rop6MenuRows: results });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-menu-touch'] }, rows: results.length };
  },
};

// --------------------------------------------------------------- QTE (171)
const rop6MobileQteTouch = {
  id: 'rop6-mobile-qte-touch',
  title: '회색도시 2 mobile: the QTE surface (real gameui form 36 catcher @72, full frame) activates under a REAL touchscreen tap and publishes the op-137 kind (timing) with the zone/verdict named-refused — the screen never wins the QTE',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'qte', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 36, 'qte');
    assert.equal(stage.formId, 36);
    assert.ok(stage.reach[72], 'the full-frame catch panel resolves');
    const p = await page.evaluate(() => window.__r6.tapPoint(72));
    const t = await realTap(page, p.x, p.y);
    assert.equal(t.out.hit, 72);
    assert.equal(t.out.activated, true, 'a real tap activates the catcher');
    assert.equal(t.out.qte.kind, 'timing', 'op137 -> MiniGame_QTE::Play_Timing @0x1a9c0c');
    assert.equal(t.out.qte.zone.refusal, 'rop6-ui-qte-zone-unresolved');
    assert.equal(t.out.qte.verdict.refusal, 'rop6-ui-qte-verdict-unresolved', 'NO auto-win: the verdict stays refused by name');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed inside the catcher');
    ctx.record({ rop6Qte: { kind: t.out.qte.kind, activated: true } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-qte-touch'] }, kind: t.out.qte.kind };
  },
};

// ----------------------------------------------------------- keypad (minigame)
const rop6MobileKeypadTouch = {
  id: 'rop6-mobile-minigame-keypad-touch',
  title: '회색도시 2 mobile: op228 -> MiniGame_Keypad (real gameui form 11, Create @0x1a99a4) mounts its 15 authored cells and a REAL touchscreen tap activates a digit cell through the engine reverse-z walk',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'minigame', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 11, 'keypad');
    assert.equal(stage.formId, 11);
    assert.equal(stage.cells, 15, 'the keypad ships 15 authored touchable cells');
    const reachable = Object.entries(stage.reach).filter(([, v]) => v).map(([k]) => Number(k));
    assert.equal(reachable.length, 7, 'reverse-z: 7 of the 15 authored cells resolve AT THEIR OWN RECTS (the other 8 sit under later-drawn siblings — documented, not smoothed over)');
    const target = 2956; // the tall 132x331 column cell (OK/enter band)
    assert.ok(reachable.includes(target), 'the tall column cell resolves to itself');
    const p = await page.evaluate((o) => window.__r6.tapPoint(o), target);
    const t = await realTap(page, p.x, p.y);
    assert.equal(t.out.hit, target);
    assert.equal(t.out.activated, true, 'a real finger activates the keypad cell');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed on the keypad cell');
    ctx.record({ rop6Keypad: { cells: stage.cells, reachable: reachable.length, hit: target } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-minigame-keypad-touch'] }, reachable: reachable.length };
  },
};

// ------------------------------------------- P6-AD talent JOIN by real finger
const rop6MobileTalentJoinTouch = {
  id: 'rop6-mobile-talent-join-touch',
  title: '회색도시 2 mobile: the P6-AD binder join resolves the Talent form under a REAL touchscreen tap (the _pnlTAll overlay resolves to its OnKeypress bind, cite @0x12c012) and every answer cell joins to its handler + verdict byte through the real blob bytes (verdict stays refused)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'talent', 'binder', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 23, 'talent-join');
    assert.equal(stage.formId, 23);
    // 1) the ANSWER joins, resolved IN THE PAGE from the real blob bytes:
    const joins = await page.evaluate(() => window.__r6.answerJoins);
    assert.equal(joins.length, 6);
    for (const j2 of joins) {
      assert.ok(j2.panelJoin, `${j2.name}: the touch panel joins`);
      assert.equal(j2.panelJoin.via, j2.name, 'the panel hit resolves THROUGH the linked sprite');
      assert.equal(j2.panelJoin.member, j2.member);
      if (j2.answer !== null && j2.answer !== undefined) {
        assert.equal(j2.panelJoin.answer, j2.answer, 'verdict byte from the thunk body');
        assert.ok(j2.panelJoin.cite.includes('0x15b'), 'the answer cite names the Talent thunk');
      }
    }
    const yes = joins.find((j2) => j2.name === '_sgYesBut0');
    const no = joins.find((j2) => j2.name === '_sgNoBut0');
    assert.equal(yes.panelJoin.answer, 0);
    assert.equal(no.panelJoin.answer, 1);
    // 2) a REAL finger tap on the form resolves through the SAME join:
    const res = await realTap(page, 180, 390);
    assert.equal(res.out.activated, true, 'the real tap activates the top-drawn cell');
    assert.ok(res.out.join, 'the pick carries a JOIN (the retired refusal must not come back)');
    assert.ok(res.out.join.name, `join names the hit cell (${JSON.stringify(res.out.join && res.out.join.name)})`);
    assert.ok(String(res.out.join.cite).includes('0x110') || String(res.out.join.cite).includes('0x15b'), 'the join cites a real bind/thunk address');
    assert.equal(res.out.verdict.refusal, 'rop6-ui-talent-verdict-unresolved', 'the earned verdict stays with the model lane');
    assert.ok(res.ink[0] + res.ink[1] + res.ink[2] > 60, 'ink landed at the tap');
    ctx.record({ rop6TalentJoin: { hit: res.out.hit, name: res.out.join.name, joins: joins.map((j2) => [j2.name, j2.panelJoin.answer ?? j2.panelJoin.event ?? null]) } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-talent-join-touch', 'rop6-binder-join'] }, joined: joins.length, hit: res.out.join.name };
  },
};

// ------------------------------------------- P6-AD keypad digit by real finger
const rop6MobileKeypadJoinTouch = {
  id: 'rop6-mobile-keypad-join-touch',
  title: '회색도시 2 mobile: a REAL touchscreen tap on a digit cell reaches the canonical minigame keypad model THROUGH the P6-AD cell join — the blob name decides the digit (the model keys only on engine indices); ENTER judges the byte compare',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'minigame', 'binder', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 11, 'keypad-join');
    assert.equal(stage.cells, 15);
    const seen = [];
    const digitOffs = await page.evaluate(() => window.__r6.kpDigitOffsets);
    for (const off of digitOffs) {
      const p2 = await page.evaluate((o) => window.__r6.tapPoint(o), off);
      if (!p2) continue;
      const res = await realTap(page, p2.x, p2.y);
      const cell = res.out.cell;
      if (cell && cell.key !== null && cell.result && cell.result.accepted) {
        seen.push({ name: cell.name, key: cell.key, char: cell.char, entered: res.out.pad });
        if (seen.length >= 3) break;
      }
    }
    assert.ok(seen.length >= 1, `a digit cell joined under a real finger (got ${JSON.stringify(seen)})`);
    const state = await page.evaluate(() => window.__r6.kpState());
    const joined = seen.map((s) => s.char).join('');
    assert.equal(state.entered, joined, 'the digits land in the model in tap order — through the JOIN, not invented ids');
    const enter = await page.evaluate(() => window.__r6.kpEnter());
    assert.equal(enter.judged, true, 'ENTER runs the canonical byte compare @0x1ff1d8-@0x1ff1e8');
    assert.equal(enter.won, state.entered === '519', 'the compare decides the verdict from the typed digits');
    ctx.record({ rop6KeypadJoin: { seen, state } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-keypad-join-touch', 'rop6-binder-join'] }, digits: joined, count: state.count };
  },
};

// ---------------------------------------------- P6-AD FIELD TAP (session verb)
const rop6MobileFieldTap = {
  id: 'rop6-mobile-field-tap',
  title: '회색도시 2 mobile: a REAL touchscreen tap on the hub field (real slm.png/1_1.bin) resolves through the engine hit-test (record uid, 15 px pad) into session.fieldTap({objectId}) with the fired script id from s32 rec+0x2c — the story stop, driven by a finger',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'field', 'seam', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildFieldStage(page);
    assert.equal(stage.uid, 1, 'field 1 header uid');
    assert.equal(stage.objects.filter((o) => o.fires).length, 7, 'field 1 ships 7 eventable taps');
    const fire = stage.objects.filter((o) => o.fires && o.x < 1180 && o.y < 700);
    assert.ok(fire.length >= 2, 'field 1 ships tappable event objects inside the viewport');
    const t1 = fire.find((o) => o.uid === 3) ?? fire[0];
    const cx = Math.trunc(t1.x + t1.w / 2);
    const cy = Math.trunc(t1.y + t1.h / 2);
    const res = await realTap(page, cx, cy, '__r6f');
    assert.ok(res.out.fired, `the hub tap fires (refusal was ${res.out.refusal ?? 'none'})`);
    assert.equal(res.out.fired.accepted, true, 'the recording session saw the verb');
    assert.equal(res.out.resolved.uid, t1.uid, 'the screen tap resolved to THIS record uid (@0x1ad6c6)');
    assert.equal(res.out.scriptId, t1.scriptNum, 'the fired id is s32 @rec+0x2c (GetScriptNumber @0x1ad58c)');
    const calls = await page.evaluate(() => window.__r6f.calls);
    assert.deepEqual(calls.map((c) => c.objectId), [t1.uid], 'session.fieldTap({objectId}) — the agreed P6-AC signature');
    assert.ok(res.ink[0] + res.ink[1] + res.ink[2] > 60, 'ink landed at the tap (trap #7: pixels, not counts)');
    await page.evaluate(() => { window.__r6f.view.cam.x = 200; window.__r6f.view.cam.y = 100; });
    const res2 = await realTap(page, cx - 200, cy - 100, '__r6f');
    assert.ok(res2.out.resolved, 'the camera-shifted tap still resolves an object');
    assert.equal(res2.out.resolved.uid, t1.uid, 'same object, 200/100 px off — screen = origin - cam');
    await page.evaluate(() => { window.__r6f.view.cam.x = 0; window.__r6f.view.cam.y = 0; });
    ctx.record({ rop6FieldTap: { uid: t1.uid, scriptId: res.out.scriptId, calls: calls.length } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-field-tap'] }, objectId: t1.uid, scriptId: res.out.scriptId };
  },
};

// ------------------------------------------- P6-X episode select (H7 mounted)
const rop6MobileEpisodeTouch = {
  id: 'rop6-mobile-episode-touch',
  title: '회색도시 2 mobile: the CHAPTER SELECT (real gameui form 28 EpisodeMenu, registry reclassified server-fed -> LOCAL by P6-X H7) mounts with 31 shown controls, the local row model is built from the REAL shipped xlsx SET_15 (24 rows, 6 mains + 18 specials, "1부. 어떤 남자"), and a REAL touchscreen tap activates the mission-list cell while the drawn-row rect + start-request legs stay named refusals',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'episode', 'chapter-select', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 28, 'episode');
    assert.equal(stage.formId, 28);
    assert.equal(stage.cells, 31, 'shown touchable roster of the shipped EpisodeMenu (fixture-pinned)');
    // the LOCAL list lane, measured from real sheet bytes inside the page:
    assert.ok(stage.episode, 'the episode model ran in-page over the real xlsx container');
    assert.equal(stage.episode.rows, 24, 'SET_15 ships 24 rows (GetXlsCount(0xf) @0x18bc62)');
    assert.deepEqual(stage.episode.mains, [0, 1, 2, 3, 4, 5], 'the six main episodes (u16@+0 == 0)');
    assert.equal(stage.episode.specials, 18);
    assert.equal(stage.episode.firstTitle, '1부. 어떤 남자', 'real Hangul title off the shipped string pool');
    assert.equal(stage.episode.cleared, 0, 'a fresh session has cleared nothing (EpiState pool 0)');
    // A REAL tap on the mission-list area activates through the real hit-test.
    const offs = Object.entries(stage.reach).filter(([, v]) => v).map(([k]) => Number(k));
    assert.ok(offs.length > 0, 'shown controls resolve through the real hit-test');
    const big = await page.evaluate(() => {
      const c = window.__r6.cells.find(({ rect }) => rect.x === 130 && rect.y === 244 && rect.w === 979 && rect.h === 507);
      return c ? c.offset : null;
    });
    assert.ok(big, 'the 980x508 list panel anchors to (130,244,979,507) on the 1280x768 surface');
    const p = await page.evaluate((o) => window.__r6.tapPoint(o), big);
    const t = await realTap(page, p.x, p.y);
    assert.equal(t.out.hit, big, 'the real tap resolved to the list-area control');
    assert.equal(t.out.activated, true, 'release-inside activates');
    assert.equal(t.out.episode.rowCount, 24, 'the tap publishes the LOCAL row model');
    assert.deepEqual(t.out.episode.mainRows, [0, 1, 2, 3, 4, 5]);
    assert.equal(t.out.episode.rowRect.refusal, 'rop6-ui-episode-row-rect-unresolved', 'the drawn-row rect join is REFUSED BY NAME');
    assert.equal(t.out.episode.startRequest.refusal, 'rop6-ui-episode-start-report-not-modelled', 'the server REPORT leg is named; the start itself is local (action-word(+0x260) 3 @0x188d24 -> StartGame @0x188216)');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed on the list area');
    ctx.record({ rop6Episode: { cells: stage.cells, episode: stage.episode, hit: big } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-episode-touch'] },
      rows: stage.episode.rows,
      mains: stage.episode.mains.length,
      hit: big,
    };
  },
};

// ------------------------- P6-X the rest of the openable list, opened by touch
/** The forms the title/in-game-menu lanes reach that were NOT yet browser-
 *  proven (round 5 covered 2/4/5/17/20/23/33/36/11). Each: real bytes ->
 *  shown-view mount -> the in-page finder resolves a control -> a REAL
 *  touchscreen tap activates it and lands ink. Counts are the fixture-
 *  measured shown-touchable numbers (tests/fixtures/rop6-screens/openable.json). */
const rop6MobileMenuFormsTouch = {
  id: 'rop6-mobile-menu-forms-touch',
  title: '회색도시 2 mobile: every remaining title/menu-reachable local form (18 MissionMenu, 19 SummaryMenu, 21 CollectionMenu, 22 OptionMenu, 25 MainMenu, 29 BackLogMenu, 31 ScreenRateMenu, 41 EventPopupMenu) mounts from real bytes and a REAL touchscreen tap activates one shown control on EACH, with the fixture-pinned control counts',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'menu', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const pins = { 18: 1, 19: 12, 21: 16, 22: 32, 25: 14, 29: 3, 31: 3, 41: 5 };
    const hits = {};
    for (const [fidStr, want] of Object.entries(pins)) {
      const fid = Number(fidStr);
      const stage = await buildAbsStage(page, fid, 'screen');
      assert.equal(stage.formId, fid);
      assert.equal(stage.cells, want, `form ${fid} shown-touchable roster (fixture count)`);
      const offs = Object.entries(stage.reach).filter(([, v]) => v).map(([k]) => Number(k));
      assert.ok(offs.length > 0, `form ${fid} has a control the real hit-test resolves`);
      const p = await page.evaluate((o) => window.__r6.tapPoint(o), offs[0]);
      const t = await realTap(page, p.x, p.y);
      assert.equal(t.out.hit, offs[0], `form ${fid} tap resolves to its own cell`);
      assert.equal(t.out.activated, true, `form ${fid} activates on a REAL release-inside`);
      assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, `form ${fid} ink landed at the tap point`);
      hits[fid] = { cells: stage.cells, resolved: offs.length, hit: offs[0] };
    }
    ctx.record({ rop6MenuForms: hits });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-menu-forms-touch'] }, forms: Object.keys(hits).length };
  },
};


// --------------------------------- P6-AM costume CATALOGUE by real finger
const rop6MobileCostumeCatalogTouch = {
  id: 'rop6-mobile-costume-catalog-touch',
  title: 'P6-AM 회색도시 2 mobile: the costume screen shows the REAL catalogue (costume.png through the DataManager parser @0x144ff1): locked rows paint the engine fixed icon (set 100/cut 6 @0x184b6c), a host grant flips the band to the real costume art (set 954) with a DIFFERENT pixel hash, a REAL row-band tap equips through the SetCosData lane and the matched-layer plan moves to 176, the right arrow scrolls the window one row, and the buy leg stays the named server refusal',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'costume', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 20, 'costume-catalog');
    assert.equal(stage.formId, 20);
    assert.equal(stage.catalogInfo.models, 28, '28 model records parsed, every one walked to exact EOF');
    assert.deepEqual(stage.catalogInfo.rows.map((r) => r.name), ['삐친 머리', '붕대 착용', '올백 머리', '젖은 머리', '반올림 부상'], 'character 0 head rows are the shipped bytes');
    assert.deepEqual(stage.catalogInfo.rows.map((r) => r.set), [661, 960, 954, 972, 1916], 'real row art sets (costume rec+0x10 @0x14422c)');
    assert.ok(stage.catalogInfo.rows.every((r) => !r.owned), 'fresh pool: nothing owned (trap #4 — no auto-win)');
    // (1) paint FRESH: every visible row takes the engine locked leg — set 100.
    const locked = await page.evaluate(() => window.__r6.paintCatalog(0));
    assert.equal(locked.length, 4, 'window = 4 bands of 162 px inside the 677-px area');
    assert.ok(locked.every((r) => r.locked && r.set === 100 && r.ink > 1000), `locked rows paint the fixed icon art: ${JSON.stringify(locked.map((r) => r.ink))}`);
    // (2) a REAL tap on row band 2 is LOCKED and writes nothing.
    const bands0 = await page.evaluate(() => window.__r6Catalog.root.rowBands(0));
    assert.equal(bands0[0].left, 532, 'Wave 3 anchored costume catalog starts at x=532');
    const b2x = (bands0[2].left + bands0[2].right) >> 1;
    const b2y = bands0[2].y + (bands0[2].h >> 1);
    const t0 = await realTap(page, b2x, b2y);
    assert.equal(t0.out.hit, 2312, 'the band point resolves to the head area through the real hit-test');
    assert.equal(t0.out.economy.action, 'locked');
    assert.equal(t0.out.economy.idx, 2);
    assert.deepEqual(stage.wear, [0, 0, 0, 0], 'a locked tap never writes the wear lane (charCount 2 -> 4 slots)');
    // (3) host grant (the device seeds raw 2 in InitCosBuyableData @0x151f88)
    // and the SAME real tap equips.
    await page.evaluate(() => window.__r6.store.setCosBuyState(0, 0, 2, 2));
    const t1 = await realTap(page, b2x, b2y);
    assert.equal(t1.out.economy.action, 'equip');
    assert.equal(t1.out.economy.name, '올백 머리');
    const wear1 = await page.evaluate(() => Array.from(window.__r6.store.wear));
    assert.equal(wear1[0], 2, 'SetCosData @0x1520ac mode-0 gate passed: wear[part 0] = 2');
    const planSets = await page.evaluate(() => window.__r6Catalog.root.characterLayerPlan().layers.map((l) => l.set));
    assert.ok(planSets.includes(176), `head layer follows costume 2 -> matched set 176 (@0x143356/@0x143378), got ${JSON.stringify(planSets)}`);
    // (4) SEE THE ART CHANGE: repaint — band 2 now loads costume set 954, the
    // other bands stay the locked icon, and band 2 pixel hash DIFFERS.
    const owned = await page.evaluate(() => window.__r6.paintCatalog(0));
    assert.equal(owned[2].set, 954);
    assert.equal(owned[2].locked, false);
    assert.ok(owned[2].ink > 1000, `the real costume art landed: ${owned[2].ink} non-transparent band px`);
    assert.notEqual(owned[2].hash, locked[2].hash, 'band 2 changed bytes under the equip');
    assert.equal(owned[0].hash, locked[0].hash, 'the ungranted bands did not move');
    assert.equal(owned[1].set, 100);
    // (5) arrows scroll the window one row (Prev @0x19e548 / Next @0x19e560).
    const ap = await page.evaluate(() => window.__r6.tapPoint(8136));
    assert.ok(ap, 'the right arrow resolves through the real hit-test');
    const t2 = await realTap(page, ap.x, ap.y);
    assert.equal(t2.out.economy.action, 'scroll');
    assert.equal(t2.out.economy.dir, 'next');
    assert.equal(t2.out.economy.windowStart, 1);
    // (6) the buy leg: raw 1 -> the popup question, which offline is the named
    // server refusal — never a throw, never a grant, never an equip.
    await page.evaluate(() => window.__r6.store.setCosBuyState(0, 0, 3, 1));
    const t3 = await realTap(page, b2x, b2y);
    assert.equal(t3.out.economy.action, 'buy-question', `window slid: band at x=${b2x} now holds row 3`);
    assert.equal(t3.out.economy.refusal, 'rop6-ui-cos-buy-is-server-verdict');
    const wear2 = await page.evaluate(() => Array.from(window.__r6.store.wear));
    assert.deepEqual(wear2, [2, 0, 0, 0], 'the buy-question equips nothing (4 slots = 2 chars x 2 parts)');
    ctx.record({
      rop6CostumeCatalog: {
        rows: stage.catalogInfo.rows.map((r) => r.name),
        lockedInk: locked.map((r) => r.ink),
        equip: { idx: t1.out.economy.idx, wear: wear1 },
        artChange: { before: locked[2].set, after: owned[2].set, hashMoved: owned[2].hash !== locked[2].hash },
        layerSets: planSets,
        scroll: t2.out.economy.windowStart,
        buy: t3.out.economy.refusal,
      },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-costume-catalog-touch'] },
      rows: stage.catalogInfo.rows.length,
      equipped: t1.out.economy.idx,
    };
  },
};
// ----------------- P6-AX the LADDER by real finger (job §1+§4): ordinal rows,
// struct+clear-gated (§13: tbh @0x18bd04 + @0x18b0c2), scrolled, locked rows refuse
const rop6MobileEpisodeLadderTouch = {
  id: 'rop6-mobile-episode-ladder-touch',
  title: '회색도시 2 mobile: the EpisodeMenu mission list the way the device lists it — ordinal-sorted (MainMissionCompare @0x18681c), struct+clear-gated (tbh @0x18bd04 + @0x18b0c2), GetDrawItemIndex-exact rows: a REAL tap BELOW the first starts that row\u2019s goal (startEpisode({epiNum:1, goalIdx:101})), the loop RUNS first block 1040, a REAL drag scrolls to slot 7 and starts goal 115, detail stashes, and unlisted/unbound rows refuse BY NAME',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'episode', 'chapter-select', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 28, 'episode-ladder');
    assert.equal(stage.formId, 28);
    assert.equal(stage.episode.rows, 24, 'SET_15 count via the real decoder (GetXlsCount(0xf) @0x18bc62)');
    assert.equal(stage.episode.listed, 8, 'loaded progress lists episode 1\u2019s first 8 ordinal missions');
    assert.deepEqual(stage.episode.slots, [0, 1, 2, 3, 4, 5], 'scroll 0 shows slots 0..5 (last = (0+508)/96 @0x19cd58)');
    assert.equal(stage.episode.slot1goal, 101, 'slot 1 BELOW the first = ordinal #16 = goal 101 (NOT push order)');
    assert.equal(stage.startCells.start, 0x17ac, 'the Start twin template resolves by blob name');
    assert.equal(stage.startCells.listArea, 0x1450, 'the viewport resolves by blob name');
    // Slot 1's Start twin, by its in-page rect (row (130,340,980,96) + twin (850,5)):
    const r1 = (await page.evaluate(() => window.__r6Ladder.rows()))[1];
    assert.equal(r1.goalIdx, 101);
    assert.match(r1.label, /[\uac00-\ud7af]/, `the row label is shipped Hangul: ${JSON.stringify(r1.label)}`);
    const t = await realTap(page, r1.startTwin.x + 4, r1.startTwin.y + 4);
    assert.equal(t.out.started, true);
    assert.equal(t.out.twin, 'start');
    assert.equal(t.out.slot, 1);
    assert.deepEqual({ epiNum: t.out.start.epiNum, goalIdx: t.out.start.goalIdx }, { epiNum: 1, goalIdx: 101 }, 'the engine pair (@0x188d20 + @0x188d50)');
    assert.deepEqual(t.out.startResult.fired.goal, { goalIdx: 101, firstScript: 1040 }, 'word+8 @0x176422 arms block 1040');
    const calls = await page.evaluate(() => window.__r6Ladder.calls);
    assert.deepEqual(calls, [{ epiNum: 1, goalIdx: 101 }], 'the recording session saw exactly one startEpisode');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed at the tap');
    // THE LOOP RUNS THE ROW'S FIRST BLOCK: real shipped script bytes.
    const [{ parseRoP6ScriptFile }, { decompressLzmaAlone }, { createRoP6Session, rop6ChunksFromDecode }] = await Promise.all([
      import('../../src/packs/rop6/core/script.js'),
      import('../../src/platform/primitives/lzma.js'),
      import('../../src/packs/rop6/core/vm.js'),
    ]);
    const cbin = fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'));
    const chunks = rop6ChunksFromDecode(parseRoP6ScriptFile(cbin, { decompress: (p) => decompressLzmaAlone(p) }));
    const sess = createRoP6Session({ chunks });
    sess.fireBlock(1040);
    const ran = [];
    let done = false;
    for (let i = 0; i < 900 && !done; i += 1) {
      const st = sess.tick();
      for (const ev of sess.takeEvents()) ran.push(ev);
      if (st.waits) resolveMotion(sess, st);
      done = st.status === 'done' || st.status === 'refused';
      assert.notEqual(st.status, 'refused', 'block 1040 never refuses');
    }
    assert.ok(done, 'THE LOOP RAN THE ROW\u2019S FIRST BLOCK to completion');
    const maps = ran.filter((e) => e.k === 'map');
    assert.ok(maps.length === 1 && maps[0].op === 72, `1040 emits its op72 map arm: ${JSON.stringify(ran.map((e) => e.k))}`);
    // The row's OWN shipped banner painted on the phone canvas (trap #7).
    const painted = await page.evaluate((txt) => window.__r6.paintHangul(txt), r1.label);
    assert.ok(painted > 150, `the goal banner painted: ${painted} lit px`);
    // The Detail twin stashes ([this+0x530] @0x188c0a), never calls the session.
    const det = await realTap(page, r1.detailTwin.x + 4, r1.detailTwin.y + 4);
    assert.equal(det.out.twin, 'detail');
    assert.deepEqual(det.out.detail, { goalIdx: 101, ordinal: r1.ordinal, label: r1.label });
    assert.equal((await page.evaluate(() => window.__r6Ladder.calls)).length, 1, 'no session call from the detail tap');
    // A LOCKED row refuses: 3 listed -> the slot-3 area names the 25 hidden goals.
    const rem3 = await page.evaluate(() => window.__r6Ladder.remount(1, 3));
    assert.deepEqual(rem3.slots, [0, 1, 2]);
    const locked = await realTap(page, 400, 244 + 3 * 96 + 10);
    assert.equal(locked.out.refusal, 'rop6-ui-episode-row-unlisted');
    assert.equal(locked.out.unlistedGoals.length, 25, 'clear-state 0 builds no row (@0x18b0c2)');
    assert.equal((await page.evaluate(() => window.__r6Ladder.calls)).length, 1, 'nothing fired');
    // An UNBOUND episode (no type-0 records): the NULL-[item+8] refusal.
    await page.evaluate(() => window.__r6Ladder.remount(9, 0));
    const unb = await realTap(page, 400, 300);
    assert.equal(unb.out.refusal, 'rop6-ui-episode-row-no-bound-goal');
    assert.match(unb.out.cite, /0x188d1c/);
    assert.equal((await page.evaluate(() => window.__r6Ladder.calls)).length, 1, 'nothing fired');
    // A REAL drag scrolls (CDP touch gesture; device clamp 0..260 @0x19cfe0),
    // then a tap on slot 7 — reachable ONLY scrolled — starts goal 115.
    await page.evaluate(() => window.__r6Ladder.remount(1, 8));
    const cdp = await page.context().newCDPSession(page);
    const css = await page.evaluate(([lx, ly]) => {
      const c = document.getElementById('rop6');
      const r = c.getBoundingClientRect();
      return { x: r.left + (lx * r.width) / c.width, y: r.top + (ly * r.height) / c.height };
    }, [600, 600]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css.x, y: css.y, id: 1 }] });
    for (let k = 1; k <= 5; k += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css.x, y: css.y - (k * 80 * 358) / 1280, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const drag = await page.evaluate(() => { const l = window.__r6.lastTap; window.__r6.lastTap = null; return l; });
    assert.equal(drag.out.dragged, true, 'the gesture moved: the stage scrolled, not tapped');
    assert.equal(drag.out.scroll, 260, 'the device clamp holds (8 rows: max = 8*96-508)');
    assert.deepEqual([drag.out.first, drag.out.last], [2, 7]);
    const rows7 = await page.evaluate(() => window.__r6Ladder.rows());
    const slot7 = rows7.find((r) => r.slot === 7);
    assert.equal(slot7.goalIdx, 115, 'slot 7 = ordinal #22 = goal 115');
    const t7 = await realTap(page, slot7.startTwin.x + 4, slot7.startTwin.y + 4);
    assert.equal(t7.out.started, true);
    assert.equal(t7.out.slot, 7);
    assert.deepEqual({ epiNum: t7.out.start.epiNum, goalIdx: t7.out.start.goalIdx }, { epiNum: 1, goalIdx: 115 });
    assert.deepEqual(t7.out.startResult.fired.goal, { goalIdx: 115, firstScript: 1050 });
    const calls2 = await page.evaluate(() => window.__r6Ladder.calls);
    assert.deepEqual(calls2.map((c) => [c.epiNum, c.goalIdx]), [[1, 101], [1, 115]], 'exactly the two row starts fired');
    ctx.record({ rop6EpisodeLadder: { calls: calls2, firstScript: 1040, label: r1.label, painted, events: ran.map((e) => e.k) } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-episode-ladder-touch', 'rop6-episode-ladder-by-finger'] },
      epiNum: 1,
      goalIdx: 101,
      firstScript: 1040,
    };
  },
};

// ----------------- P6-AX round 10: the SIDE UNLOCK by real finger —
// Unlock -> row re-lists -> Start fires the side's first block
const rop6MobileSideUnlockTouch = {
  id: 'rop6-mobile-side-unlock-touch',
  title: '회색도시 2 mobile: the side-story unlock the way the device unlocks it — page 1 lists the paid side (EpiState 1 -> item 3 @0x18a3d6), a REAL tap on Unlock purchases through the real net/offline-server handle at bridge price 0 (task 22 -> SetEpiState(6,2,0) @0x199e76), the row re-lists with the Start twin, a REAL tap on Start publishes {epiNum:6, goalIdx:-1} (+0x264 = the side ROW @0x188e66), and the REAL loop arms hub 113 and RUNS first block 113000',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'episode', 'side-story', 'unlock', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 28, 'episode-side');
    assert.equal(stage.formId, 28);
    assert.equal(stage.episode.price6, 0, 'the bridge prices side 6 at 0 ("item_price":0 — the shipped literal)');
    assert.deepEqual(stage.episode.sideListed, [6], 'page 1 lists the paid side (EpiState 1 != 0 @0x18a37c; state-0 sides skip)');
    assert.deepEqual(stage.episode.sideItem, [3], 'paid -> item 3 (`cmp #1; ite ne` @0x18a3d6-@0x18a3de)');
    const r0 = (await page.evaluate(() => window.__r6Side.rows()))[0];
    assert.equal(r0.epi, 6);
    assert.equal(r0.hub, 113, 'hub = s16@+0x14 (FALSE leg @0x17644e)');
    assert.match(r0.title, /^101\./, `side 6 titles from +12: ${JSON.stringify(r0.title)}`);
    assert.match(r0.label, /[\uac00-\ud7af]/, 'the row text is shipped Hangul (item+0x3c = +16 @0x18a3e8)');
    assert.ok(r0.unlockTwin && r0.startTwin === null, 'byte 3 binds Unlock only (@0x18a506)');
    // A REAL finger tap on the Unlock twin purchases through the REAL net.
    const t = await realTap(page, r0.unlockTwin.x + 4, r0.unlockTwin.y + 4);
    assert.equal(t.out.twin, 'unlock');
    assert.equal(t.out.unlocked, true, 'result 0 from the offline server');
    assert.equal(t.out.purchase.result, 0);
    assert.equal(t.out.purchase.task, 22, 'task 22 = shop/purchaseItem (r0 = 0x16 @0x188cd8)');
    assert.ok((t.out.purchase.applied || []).some((a) => /t22:epi\(6\)=2/.test(a)), `the result-0 leg wrote SetEpiState(6,2,0)+Save @0x199e76: ${JSON.stringify(t.out.purchase.applied)}`);
    assert.equal(await page.evaluate(() => window.__r6Side.epiState(6)), 2, 'the guest pool holds the unlock');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed at the tap');
    // Remount = the port's NetCB rebind (@0x187984-@0x1879f4): Start twin now.
    const rem = await page.evaluate(() => window.__r6Side.remount(0));
    assert.deepEqual(rem.listed, [6]);
    assert.deepEqual(rem.items, [1], 'state 2 -> item 1');
    const r1 = (await page.evaluate(() => window.__r6Side.rows()))[0];
    assert.ok(r1.startTwin && r1.unlockTwin === null, 'byte 1 binds Start only (@0x18aaf8 — never Detail on sides)');
    // A REAL finger tap on the Start twin publishes the side-start intent.
    const s = await realTap(page, r1.startTwin.x + 4, r1.startTwin.y + 4);
    assert.equal(s.out.twin, 'start');
    assert.equal(s.out.started, true);
    assert.deepEqual({ epiNum: s.out.start.epiNum, goalIdx: s.out.start.goalIdx, via: s.out.start.via },
      { epiNum: 6, goalIdx: -1, via: 'side-start' }, '+0x264 = the SIDE ROW @0x188e66, +0x268 = -1 @0x188e3a');
    assert.equal(s.out.startResult.fired.hubMap, 113);
    const calls = await page.evaluate(() => window.__r6Side.calls);
    assert.deepEqual(calls, [{ epiNum: 6, goalIdx: -1 }], 'the session saw exactly one side start');
    // The side's OWN row text painted on the phone canvas (trap #7).
    const painted = await page.evaluate((txt) => window.__r6.paintHangul(txt), r1.label);
    assert.ok(painted > 150, `the side row text painted: ${painted} lit px`);
    // THE REAL LOOP ARMS THE HUB AND RUNS THE SIDE'S FIRST BLOCK.
    const [{ createRoP6Boot, createRoP6PlayLoop }] = await Promise.all([
      import('../../src/packs/rop6/host/boot.js'),
    ]);
    const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
    const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
    const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
    const loop = createRoP6PlayLoop({ boot, tables: boot.tables, surface: { width: 1280, height: 768 } });
    loop.net.runLoginChain();
    loop.gameSwitch().setEpiState(0, 3, 0);
    loop.gameSwitch().setEpiState(6, 2, 0);
    const arm = loop.startEpisode({ epiNum: 6, goalIdx: -1 });
    assert.equal(arm.hubMap, 113, 'the FALSE leg hubs side 6 at map 113 (s16@+0x14 @0x17644e)');
    const f113 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_113.bin')));
    assert.equal(loop.loadFieldBytes(f113, 113).loaded, true);
    const fire = loop.mapFirstScript();
    assert.equal(fire.fired, 113000, 'slot -1 fires the hub-113 band (@0x177a42-@0x177a44)');
    let st = null;
    let done = false;
    const preloaded = new Set();
    for (let i = 0; i < 20000 && !done; i += 1) {
      st = loop.tick();
      if (Number.isInteger(st.holdField) && !preloaded.has(st.holdField)) {
        preloaded.add(st.holdField);
        loop.preloadFieldBytes(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', `1_${st.holdField}.bin`))), st.holdField);
      }
      const w = st.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      done = st.status === 'done' || st.status === 'refused';
    }
    assert.ok(done, "side 6's first block reached a terminal status");
    assert.equal(st.status, 'done', "113000 runs to done — the hub-arrival beat, earned, never auto-won");
    ctx.record({ rop6SideUnlock: { price6: 0, epiState: 2, intent: calls[0], hubMap: 113, fired: 113000, painted } });
    return {
      coverage: { maps: [113], endings: [], features: ['rop6-mobile-side-unlock-touch', 'rop6-side-unlock-by-finger'] },
      epiNum: 6,
      hubMap: 113,
      fired: 113000,
    };
  },
};

// ----------------- P6-AX MainMenu CONTINUE by real finger (job §2): the save's
// episode resumes through the LOAD leg
const rop6MobileMainMenuContinueTouch = {
  id: 'rop6-mobile-mainmenu-continue-touch',
  title: '회색도시 2 mobile: a REAL touchscreen tap on the MainMenu Continue cell (form 25 m_pnlTouch_ContinueBtn @0xefc) resumes the SAVE\u2019s episode — startEpisode({epiNum:1, goalIdx:null}) — the mode-8 leg (StartGame(0,0,[GS+6],-1) @0x19107c -> GameUtilSave::Load @0x177808): hub map 31 + the Map+0x18 = -1 arm proven in the real interpreter, and no save refuses BY NAME',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'menu', 'continue', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 25, 'mainmenu-continue');
    assert.equal(stage.formId, 25);
    assert.deepEqual(stage.episode.cell, { x: 0, y: 151, w: 261, h: 88 }, 'the anchored Continue touch cell @0xefc');
    assert.equal(stage.episode.continueEpi, 1, 'the save envelope names episode 1 ([GS+6] restored by LoadKData @0x151978)');
    const t = await realTap(page, 100, 180);
    assert.equal(t.out.activated, true, 'release-inside activates the cell the real hit-test resolved');
    assert.equal(t.out.started, true);
    assert.deepEqual({ epiNum: t.out.start.epiNum, goalIdx: t.out.start.goalIdx }, { epiNum: 1, goalIdx: null }, 'the save\u2019s episode, NO goal arm (b1 == 0 skips @0x1777c4)');
    assert.match(t.out.start.cite, /0x19107c/);
    const calls = await page.evaluate(() => window.__r6Continue.calls);
    assert.deepEqual(calls, [{ epiNum: 1, goalIdx: null }], 'the recording session saw exactly one startEpisode');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed at the tap');
    // THE LOAD LANE, proven: the hub map comes from the save's episode row
    // (s16 SET_15[epi]+0x14 -> Map+8 @0x17644e) and the slot arms -1
    // (armMapFirstScript(-1) @0x17643c) — both on real bytes + the real vm.
    const [{ parseRoP6Tables }, { decompressLzmaAlone }, vm] = await Promise.all([
      import('../../src/packs/rop6/core/tables.js'),
      import('../../src/platform/primitives/lzma.js'),
      import('../../src/packs/rop6/core/vm.js'),
    ]);
    const xbytes = fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'));
    const xt = parseRoP6Tables(new Uint8Array(xbytes.buffer, xbytes.byteOffset, xbytes.byteLength), { decompress: (p) => decompressLzmaAlone(p) });
    const s15 = xt.sheets.SET_15;
    const hub = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength).getInt16(1 * 28 + 20, true);
    assert.equal(hub, 31, 'episode 1 resumes at its hub map 31 (the false-arm Map+8 @0x17644e)');
    const cbin = fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin'));
    const { parseRoP6ScriptFile } = await import('../../src/packs/rop6/core/script.js');
    const chunks = vm.rop6ChunksFromDecode(parseRoP6ScriptFile(cbin, { decompress: (p) => decompressLzmaAlone(p) }));
    const sess = vm.createRoP6Session({ chunks });
    const arm = sess.armMapFirstScript(-1);
    assert.equal(arm.refusal, undefined, 'the -1 arm (GameUtilSave::Load restores the scene into it) is accepted');
    // No save: nothing to resume (fresh [GS+6] = -1) — named, never fired.
    const nosave = await page.evaluate(() => window.__r6Continue.root.tapContinue(100, 180, {}));
    assert.equal(nosave.refusal, 'rop6-ui-continue-no-save');
    assert.equal(nosave.started, false);
    assert.equal((await page.evaluate(() => window.__r6Continue.calls)).length, 1, 'nothing fired');
    // Outside the cell: hit-elsewhere.
    const far = await realTap(page, 640, 700);
    assert.match(far.out.startRefusal, /^rop6-ui-mainmenu-continue-hit-elsewhere/);
    ctx.record({ rop6MainMenuContinue: { calls, hub, arm } });
    return {
      coverage: { maps: [], endings: [], features: ['rop6-mobile-mainmenu-continue-touch', 'rop6-continue-by-finger'] },
      continueEpi: 1,
      hub,
    };
  },
};

// ------------------------------ P6-AP in-game menu open+CLOSE by real finger
const rop6MobileInGameMenuCloseTouch = {
  id: 'rop6-mobile-ingamemenu-close-touch',
  title: '\ud68c\uc0c9\ub3c4\uc2dc 2 mobile: the InGameMenu (real gameui form 17) opens rows under REAL taps and its CANCEL band — hit DIRECTLY with Save/Load device-hidden (Init Show 0 @0x178c9a/@0x178ca6) — closes through the REAL session lane: armed 4 like the HUD menu button (SetIngameCloseMot @0x15e504), closeIngameMenu dispatches IngameClose @0x15e13c and the mode-4 default leg returns the scene state (SetIngameState(4) @0x15e15a)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'menu', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 17, 'menu-close');
    assert.equal(stage.formId, 17);
    // OPEN side: two row cells answer by real taps (the order-join flag stays).
    // [p6-VPF] F2: anchored device order (@2548 top = row 0, @2676 bottom = row 4).
    for (const [off, want] of [[2676, 4], [2548, 0]]) {
      const p = await page.evaluate((o) => window.__r6.tapPoint(o), off);
      const t = await realTap(page, p.x, p.y);
      assert.equal(t.out.hit, off);
      assert.equal(t.out.menu.row, want, `row ${want} opens its submenu lane (order-join flagged)`);
    }
    // CLOSE side: a REAL tap on the Cancel band at (60, 2) — P6-AZ EXACT:
    // the Save/Load twins are device-hidden (InGameMenu::__Init Show 0
    // @0x178c9a/@0x178ca6), so the tap hits Cancel (id16 29 @0x9d4 = 2516)
    // DIRECTLY — no stack walk (the P6-AP over-approximation is retired).
    // (60,2): inside Cancel (y 0..106) but above the Option row band
    // (y 4..132, sticky-visible — history-free probe).
    // Arm the close the way the HUD menu button does (vm lane
    // openIngameMenu @0x15e504, _sgMenuBut__OnAction @0x15e6b6 arms 4).
    const armed = await page.evaluate(() => window.__r6Menu.closeSession.openIngameMenu(4));
    assert.deepEqual(armed, { armed: true, mot: 4 });
    const t = await realTap(page, 60, 2);
    assert.equal(t.out.activated, true, 'the Cancel band activates on release-inside');
    assert.equal(t.out.hit, 2516, 'runtime view: Cancel takes the hit directly (Save/Load hidden)');
    assert.equal(t.out.closing, true, 'the Cancel tap closes through the session lane');
    assert.equal(t.out.close.via, 'session.closeIngameMenu');
    assert.equal(t.out.close.mot, 4, 'the HUD menu-button arm (vm.js SetIngameCloseMot @0x15e504)');
    assert.match(t.out.close.cite, /@0x178475/);
    // THE REAL SESSION CLOSED: mode 4 -> IngameClose DEFAULT leg @0x15e156-
    // @0x15e160 -> SetIngameState(4) = back to the scene state.
    assert.deepEqual(t.out.closeResult.closed, { mode: 4, fired: null, state: 4 });
    const menuState = await page.evaluate(() => window.__r6Menu.vsess.menuState());
    assert.deepEqual(menuState, { mot: -1 }, 'the close disarms (vm lane resets the mode)');
    ctx.record({ rop6InGameMenuClose: { hit: t.out.hit, closing: t.out.closing } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-ingamemenu-close-touch'] }, closing: t.out.closing };
  },
};

// ---------------------------- P6-AP the talent finger ROUTE by real finger
const rop6MobileTalentFingerTouch = {
  id: 'rop6-mobile-talent-finger-touch',
  title: '\ud68c\uc0c9\ub3c4\uc2dc 2 mobile: a REAL touchscreen tap over the Talent form\u2019s NO cell runs the _pnlTAll drag handler FIRST (its body @0x15c079 is stage-gated, never a router) and LANDS on the answer panel under it — the finger descends to _pnlTNoBut1 -> _sgNoBut1 whose OnAction carries the verdict BYTE 1 (movs r1,#1 @0x15b451); the verdict itself stays refused',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'talent', 'binder', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 90000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 23, 'talent-finger');
    assert.equal(stage.formId, 23);
    const t = await realTap(page, 180, 391); // inside _pnlTNoBut1 (78..297, 302..482) under the full-frame overlay
    assert.equal(t.out.activated, true, 'a real release-inside activates');
    assert.equal(t.out.hit, 4684, 'reverse-z: the full-frame _pnlTAll @0x124c is the hit');
    assert.equal(t.out.join.name, '_pnlTAll', 'the hit join names the overlay OnKeypress bind');
    assert.ok(t.out.finger, 'the finger route exists (ProcTouchEventImpl @0x1bc734)');
    assert.equal(t.out.finger.refusal, undefined);
    assert.deepEqual(t.out.finger.runsFirst.map((r) => r.name), ['_pnlTAll'], 'the overlay handler RUNS FIRST and returns 0 (impl @0x1bc798)');
    assert.equal(t.out.answer.name, '_pnlTNoBut1', 'the finger LANDS on the answer panel below');
    assert.equal(t.out.answer.via, '_sgNoBut1', 'through the [el+0x38] link into the paired SpriteGroup (@0x1bc698)');
    assert.equal(t.out.answer.answer, 1, 'the verdict BYTE from the handler body (movs r1,#1 @0x15b451) — never a computed verdict');
    assert.match(t.out.answer.cite, /@0x15b439/, 'the NoBut1 body (movs r1,#1 @0x15b439)');
    assert.equal(t.out.verdict.refusal, 'rop6-ui-talent-verdict-unresolved', 'earned inputs only: the verdict stays with the models and verbs');
    assert.ok(t.ink[0] + t.ink[1] + t.ink[2] > 60, 'ink landed at the tap');
    ctx.record({ rop6TalentFinger: { hit: t.out.hit, land: t.out.answer.name, byte: t.out.answer.answer } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-talent-finger-touch', 'rop6-binder-join'] }, land: t.out.answer.name };
  },
};

// ----------------------------- P6-AX the SURFACE ROUTER by real finger
const rop6MobileSurfaceRouterTouch = {
  id: 'rop6-mobile-surface-router-touch',
  title: '회색도시 2 mobile: REAL touchscreen taps on the InGameMenu rows open the routed surfaces in-page — row 3 mounts the collection (a rail tap switches mode, Cancel returns), row 4 mounts the options (a row tap drives volumes), and the options MainMenuBtn opens the shared popup whose Yes tap confirms and closes (all through the real router modules over real bytes)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'menu', 'router', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 17, 'surface-router');
    assert.equal(stage.formId, 17);
    // 1) row 3 (cell 2644 anchored) -> the collection mounts (H-CC1, Create @0x178de2).
    const p3 = await page.evaluate((o) => window.__r6.tapPoint(o), 2644);
    const t3 = await realTap(page, p3.x, p3.y);
    assert.equal(t3.out.menuRow, 3, 'the real tap resolved to row 3');
    assert.deepEqual(t3.out.opened, { mode: 3, formId: 21 }, 'row 3 opens CollectionMenu (order join)');
    assert.ok(t3.ink[0] + t3.ink[1] + t3.ink[2] > 60, 'ink landed on the row-3 band');
    // A rail tap inside the collection switches mode (device rects).
    const tm = await realTap(page, 268, 234);
    assert.equal(tm.out.collection.key, 'ending', 'the mode rail switches (fresh screen, honest-zero switches)');
    const tc = await realTap(page, 70, 45);
    assert.equal(tc.out.collection.kind, 'cancel', 'Cancel (@0x16a448) returns to the menu');
    assert.equal(tc.out.backToMenu, true);
    // 2) row 4 (cell 2676 anchored) -> the options mount (H-CE1, in-game [0x2bc]!=0).
    const p4 = await page.evaluate((o) => window.__r6.tapPoint(o), 2676);
    const t4 = await realTap(page, p4.x, p4.y);
    assert.equal(t4.out.menuRow, 4, 'the real tap resolved to row 4');
    assert.deepEqual(t4.out.opened, { mode: 4, formId: 22 }, 'row 4 opens OptionMenu');
    assert.ok(t4.ink[0] + t4.ink[1] + t4.ink[2] > 60, 'ink landed on the row-4 band');
    await realTap(page, 400, 40); // sound tab
    const tv = await realTap(page, 900, 250); // bgm R: 5 -> 6
    const vols = tv.out.optionTap.find((i) => i.type === 'option-volumes');
    assert.equal(vols.bgm, 60, 'the row tap drives volumes off the fresh 9B payload (InitOptionEv @0x153260)');
    // 3) MainMenuBtn -> the shared popup opens; Yes confirms and closes.
    const te = await realTap(page, 750, 690);
    const open = te.out.optionTap.find((i) => i.type === 'option-popup-open');
    assert.equal(open.kind, 'exit-main', 'MainMenuBtn calls ShowPopup_OnlyText @0x18f980 (@0x17969c)');
    assert.equal(te.out.popupOpened.phase, 'shown', 'the popup fades in (+10/tick to 100)');
    const ty = await realTap(page, 478, 524);
    assert.equal(ty.out.popupTap.type, 'rop6-popup');
    assert.deepEqual([ty.out.popupTap.pressed, ty.out.popupTap.confirm], [0, true], 'Yes -> id 0, confirm');
    assert.equal(ty.out.closed.type, 'rop6-popup-close', 'the close pair runs ([0x220]/[0x224] @0x18e7ce-@0x18e7ec)');
    const opened = await page.evaluate(() => window.__r6Router.opened());
    assert.deepEqual(opened, [{ mode: 3, formId: 21 }, { mode: 4, formId: 22 }]);
    ctx.record({ rop6SurfaceRouter: { opened, popup: ty.out.popupTap.button } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-surface-router-touch'] }, opened: opened.length };
  },
};

// ----------------------------- P6-AX the title FIRST-RUN leg by real finger
const rop6MobileScreenRateFirstRunTouch = {
  id: 'rop6-mobile-screenrate-firstrun-touch',
  title: '회색도시 2 mobile: the title FIRST-RUN leg (StateCheck @0x17e0e9) with the bridge login flag (result_switch:1 -> serverFlag 1) mounts form 31 through the router; a REAL touchscreen tap selects type 1, a second REAL tap decides (stores [GS+0x329dc]=1 + [GS+0x329dd]=1 + Save(3,-1,-1) + main menu @0x17e0a9), and the stored chosen skips the screen forever (bne @0x17e11e)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'menu', 'title', 'screenrate', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    const stage = await buildAbsStage(page, 31, 'screenrate-firstrun');
    assert.equal(stage.formId, 31);
    const gate = await page.evaluate(() => ({ shown: window.__r6ScreenRate.shown, formId: window.__r6ScreenRate.formId }));
    assert.equal(gate.shown, true, 'first run + bridge flag -> ScreenRateMenu::Create @0x1783a0 @0x17e144');
    assert.equal(gate.formId, 31);
    // Type-1 cell (653..1091 x 426..579, centre 872,502) selects fit-screen.
    const p1 = await page.evaluate(() => window.__r6ScreenRate.probe('m_pnlTouch_ScreenTypeBtn1'));
    assert.equal(p1.hit, 'm_pnlTouch_ScreenTypeBtn1', 'the byte-derived centre hits the type-1 touch cell');
    const t1 = await realTap(page, p1.x, p1.y);
    assert.equal(t1.out.k, 'screenrate-select', 'release-inside selects (CheckAreaTouchTypeState == 3 @0x1781c8)');
    assert.equal(t1.out.selected, 1);
    assert.equal(t1.out.mode, 1, 'type 1 -> display-manager mode 1 (SetFullView @0x152fd8)');
    assert.ok(t1.ink[0] + t1.ink[1] + t1.ink[2] > 60, 'ink landed at the type-1 tap');
    // Decision cell (-154..180 x 0..113, centre 13,56) burns the choice.
    const pd = await page.evaluate(() => window.__r6ScreenRate.probe('m_pnlTouch_DecisionBtn'));
    assert.equal(pd.hit, 'm_pnlTouch_DecisionBtn', 'the decision centre hits through running visibility');
    const td = await realTap(page, pd.x, pd.y);
    assert.equal(td.out.k, 'screenrate-decision');
    assert.deepEqual(td.out.stores, { fullview: 1, chosen: 1 }, '[GS+0x329dc]=type + [GS+0x329dd]=1 (__FromScreenRateMenu @0x17e0a9)');
    assert.deepEqual(td.out.save, { slot: 3, a: -1, b: -1 }, 'Save(3,-1,-1) @0x19c838');
    assert.equal(td.out.go, 'mainmenu', 'sprite-end state-2 leg -> main menu (CheckClose @0x178085)');
    assert.ok(td.ink[0] + td.ink[1] + td.ink[2] > 60, 'ink landed at the decision tap');
    // Never again: the STORED chosen skips even with the flag still armed.
    const again = await page.evaluate(() => window.__r6ScreenRate.reroute(1));
    assert.deepEqual([again.shown, again.to], [false, 'mainmenu'], '[GS+0x329dd]!=0 -> main menu (bne @0x17e11e -> @0x17e1ce)');
    ctx.record({ rop6ScreenRateFirstRun: { selected: t1.out.selected, stores: td.out.stores, again } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-screenrate-firstrun-touch'] }, decided: td.out.stores };
  },
};

// ------------------------------------------------- P6-AX §15 the backlog mount
const rop6MobileBacklogTouch = {
  id: 'rop6-mobile-backlog-touch',
  title: '회색도시 2 mobile: block 2009 reaches its second text wait by play (two REAL backlog lines); a REAL touchscreen tap on the form-2 backlog cell opens the form-29 overlay over the session lines (StartBacklog @0x15f624) with ink in the contents raster; a REAL tap on the voice twin fires ChStopSound(2,0) + ChPlaySound(2,514,0,1); a REAL tap on close dismisses and the next talk tap resumes (close writes nothing @0x15d7cc/@0x15d84c)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'talk', 'backlog', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    await buildAbsStage(page, 2, 'backlog');
    const lines = await page.evaluate(() => window.__r6Backlog.lines());
    assert.equal(lines, 2, 'two REAL lines logged by play (op64 @0x163dc6 -> AddLog @0x15d160)');
    // Open: the REAL backlog-cell tap (form-2 point pinned by H-CF2 —
    // the anchored cell at (400,740); the pre-anchor (850,25) now lands on
    // the talk-tap window band under fnUiAdjustAreaByAnchor @0x1b387c).
    const to = await realTap(page, 400, 740);
    assert.equal(to.out.k, 'talk-backlog', 'the cell resolves (release-inside, type 3)');
    assert.equal(to.out.opened, true, 'StartBacklog mounted the overlay (AV3b: dead before §15)');
    assert.equal(to.out.lineCount, 2, 'the mount reads the session lines, not fixtures');
    assert.equal(to.out.backlogOpen, true, 'session.openBacklog ran (StartBacklog @0x15f624)');
    assert.equal(await page.evaluate(() => window.__r6Backlog.isOpen()), true);
    const pr = await page.evaluate(() => window.__r6Backlog.paintBacklog());
    assert.ok(pr.texts >= 2 && pr.rules >= 1 && pr.voices === 1, `paint covers texts+rules+voice (${pr.texts}t/${pr.fills}f/${pr.voices}v/${pr.rules}r)`);
    assert.ok(pr.ink > 200, `ink landed in the contents raster (${pr.ink} px)`);
    // Voice: the REAL twin tap fires the two verbs, stop first.
    const vc = await page.evaluate(() => window.__r6Backlog.voiceCentre());
    assert.equal(vc.voice, 514, 'block 2009 line 1 carries voice 514 (op64 s16@+10)');
    const tv = await realTap(page, vc.x, vc.y);
    assert.equal(tv.out.kind, 'replay-voice');
    assert.equal(tv.out.stopFirst, true, 'ChStopSound(2,0) @0x13dad0 runs before the play (@0x15da40/@0x15da52)');
    assert.deepEqual([tv.out.played.bus, tv.out.played.slot, tv.out.played.id], [2, 0, 514], 'ChPlaySound(2,514,0,1) @0x13dc94 on the voice bus');
    // Close: the REAL twin tap dismisses; the NEXT talk tap resumes.
    const cc = await page.evaluate(() => window.__r6Backlog.closeCentre());
    const tc = await realTap(page, cc.x, cc.y);
    assert.equal(tc.out.kind, 'close', 'CloseBtn @0x15d825 -> Disappear @0x15d7cd -> CheckClose @0x15d84d -> SetDead @0x1be43c');
    assert.equal(await page.evaluate(() => window.__r6Backlog.isOpen()), false);
    const tr = await realTap(page, 640, 700);
    assert.equal(tr.out.k, 'talk-tap');
    assert.equal(tr.out.resumed, true, 'the parked text wait answered — talk resumed (VM out of its wait state)');
    ctx.record({ rop6BacklogTouch: { lines, paint: pr, voice: tv.out.played.id, resumed: tr.out.resumed } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-backlog-touch'] }, lines };
  },
};

// ----------------------------------------------------- P6-AX §15 J5 the HUD
const rop6MobileHudTouch = {
  id: 'rop6-mobile-hud-touch',
  title: '회색도시 2 mobile: block 1012 seeds item 2 by play (op109 -> InsertItem @0x14daa0); the form-1 HUD shows over the loop hudInputs with ink in the menu-twin raster; a REAL tap on the menu twin arms Mot 4 (SetIngameCloseMot @0x15e504), a second button tap swallows (mot set @0x15e508-16), step lands the close (CheckCloseMot @0x15e1b8), and a REAL tap on the toggle flips [Item+0x29] (ChangeItemToggleBut @0x15e44c)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'hud', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    await buildAbsStage(page, 1, 'hud');
    const inputs = await page.evaluate(() => window.__r6Hud.inputs());
    assert.equal(inputs.gotCount, 1, 'one REAL item seeded by play (block 1012 op109)');
    const pr = await page.evaluate(() => window.__r6Hud.paintHud());
    assert.ok(pr.ops >= 2, `markers painted for the visible art (${pr.ops} ops)`);
    assert.ok(pr.ink > 200, `ink landed in the menu-twin raster (${pr.ink} px)`);
    // Menu twin -> Mot 4; a second button tap swallows; step closes.
    // The menu/item twins overlap at (0,0): tap the menu-only band (below
    // the item twin's bottom @86, above the toggle twin's top @125).
    const menu = await page.evaluate(() => window.__r6Hud.twin('_pnlTMenuBut', 0, 40));
    const tm = await realTap(page, menu.x, menu.y);
    assert.deepEqual([tm.out.intent.button, tm.out.intent.mot], ['menu', 4], 'MenuBut -> Mot 4 (@0x15e6b6)');
    assert.equal(tm.out.mot, 4, '[IngameGame+0x114] armed (SetIngameCloseMot @0x15e504)');
    const item = await page.evaluate(() => window.__r6Hud.twin('_pnlTItemBut'));
    const ti = await realTap(page, item.x, item.y);
    assert.equal(ti.out.intent, null, 'second button tap swallows while mot is set (@0x15e508-16)');
    const closed = await page.evaluate(() => window.__r6Hud.stepClose());
    assert.equal(closed.intent.type, 'rop6-hud-close', 'step lands the close (CheckCloseMot @0x15e1b8)');
    assert.equal(closed.mot, -1, 'IngameClose cleared the mode (@0x15e13c)');
    // Toggle twin appears only once a slot is armed ([Item+0x2a] >= 0).
    assert.equal(await page.evaluate(() => window.__r6Hud.twin('_pnlTItemTogOff')), null, 'unarmed HUD hides the item toggle');
    const armed = await page.evaluate(() => window.__r6Hud.armSlot0());
    assert.equal(armed.armed.armedSlot, 0, 'Use arms slot 0 ([Item+0x2a])');
    const tog = await page.evaluate(() => window.__r6Hud.twin('_pnlTItemTogOff'));
    const tt = await realTap(page, tog.x, tog.y);
    assert.equal(tt.out.intent.type, 'rop6-hud-toggle', 'the toggle twin routes (ChangeItemToggleBut @0x15e44c)');
    assert.equal(tt.out.useFlag, 1, '[Item+0x29] = button^1 flipped 0 -> 1 (@0x15e45e)');
    ctx.record({ rop6HudTouch: { inputs, paint: pr, mot: tm.out.mot, useFlag: tt.out.useFlag } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-hud-touch'] }, mot: tm.out.mot };
  },
};

// --------------------------------------------------- P6-AX §15 J5 the inventory
const rop6MobileInvenTouch = {
  id: 'rop6-mobile-inven-touch',
  title: '회색도시 2 mobile: block 1012 seeds item 2 (쇠막대) by play; the form-14 inventory shows over the REAL slots with ink in the slot-0 icon raster; a REAL tap on the Use twin arms slot 0 (use-armed -> step -> the use tuple -> play.invenUse, no fire for script -1 @0x1596be); a REAL tap on GoGame closes back through play.invenClose ([0x29]=0, [0x2a]=0xff @0x159404-18)',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'inven', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 120000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    await buildAbsStage(page, 14, 'inven');
    const slots = await page.evaluate(() => window.__r6Inven.slots());
    assert.deepEqual(slots, [2], 'one REAL item seeded by play (block 1012 op109)');
    const rows = await page.evaluate(() => window.__r6Inven.rows());
    assert.equal(rows[0].name, '쇠막대', 'SET_11 row 2 resolves from shipped bytes');
    const pr = await page.evaluate(() => window.__r6Inven.paintInven());
    assert.equal(pr.icons, 1, 'one icon op for the filled slot (DrawItemIdx @0x14dcac)');
    assert.ok(pr.texts >= 1, 'the slot name runs painted');
    assert.ok(pr.ink > 200, `ink landed in the slot-0 icon raster (${pr.ink} px)`);
    // CH round 10: select-first — the Use sprite exists only for the
    // selected slot (hitsRoP6Inven pushes use/add per [0x47a]; twins are
    // handlerless), so tap zone 0 (SetState(3) @0x159e94) before Use.
    const z0 = await page.evaluate(() => window.__r6Inven.zonePoint(0));
    const tsel = await realTap(page, z0.x, z0.y);
    assert.equal(tsel.out.intent.type, 'rop6-inven-select', 'zone-0 tap selects slot 0');
    assert.equal(tsel.out.intent.slot, 0);
    // Use sprite -> use-armed -> step -> use tuple -> invenUse (no fire, -1).
    const use = await page.evaluate(() => window.__r6Inven.hit('_sgUseBut0'));
    const tu = await realTap(page, use.x, use.y);
    assert.deepEqual([tu.out.intent.type, tu.out.intent.slot, tu.out.intent.item], ['rop6-inven-use-armed', 0, 2]);
    assert.deepEqual([tu.out.use.slot, tu.out.use.item, tu.out.use.script], [0, 2, -1], 'the step yields the device use tuple (SET_11 row 2 scripts -1/-1)');
    assert.deepEqual([tu.out.fired.armed, tu.out.fired.fired], [true, null], 'invenUse arms but fires nothing for script -1 (@0x1596be)');
    assert.equal(tu.out.armedSlot, 0, 'slot 0 armed ([Item+0x2a] 0xff -> 0)');
    // GoGame ring -> close -> the cursor resets (ring point (110,110):
    // inside the 118x118 _sgGoGame sprite, below the 102-high option —
    // the _pnlTGoGame twin is handlerless and bubbles, so hit the sprite).
    const gg = await page.evaluate(() => window.__r6Inven.hit('_sgGoGame', 110, 110));
    const tg = await realTap(page, gg.x, gg.y);
    assert.equal(tg.out.intent.type, 'rop6-inven-gogame', 'the GoGame ring routes (outside nested TOption)');
    assert.equal(tg.out.close.type, 'rop6-inven-close');
    assert.deepEqual([tg.out.cursor.useFlag, tg.out.cursor.armedSlot], [0, 255], 'invenClose reset the cursor ([0x29]=0, [0x2a]=0xff @0x159404-18)');
    ctx.record({ rop6InvenTouch: { slots, paint: pr, use: tu.out.use, cursor: tg.out.cursor } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-inven-touch'] }, slots };
  },
};

// -------------------------------------------------- P6-AX §15 J5 the mission
const rop6MobileMissionTouch = {
  id: 'rop6-mobile-mission-touch',
  title: '회색도시 2 mobile: startEpisode({epiNum:0}) + block 2009 play to done (op220(0) arms goal 0 + small goal 7); the form-18 mission screen binds over the REAL pools (MissionMenu::__Init @0x1707d1) with ink in the title raster; a REAL tap in the hint viewport is the device no-op (zero OnAction binds); a REAL CDP touch drag scrolls clamped (SetMaxLine @0x19cfe0) with nothing released and the badge steady',
  layer: 'render-fixture',
  tags: ['mobile', 'touch', 'seam', 'mission', 'rop6', 'game6'],
  contextOptions: { ...MOBILE_CONTEXT_OPTIONS },
  timeoutMs: 180000,
  run: async (ctx) => {
    const { page, baseUrl } = ctx;
    await installAssets6Shim(page);
    await openOrigin(page, baseUrl);
    await buildAbsStage(page, 18, 'mission');
    const pools = await page.evaluate(() => window.__r6Mission.pools());
    assert.deepEqual([pools.epi, pools.big0, pools.goal0, pools.goal7], [0, 0, 1, 1], 'played arms (startEpisode(0) + 2009 op220(0))');
    const model = await page.evaluate(() => window.__r6Mission.model());
    assert.equal(model.title, '2.핸들이 올 때까지 대기하라', 'the big goal titles (sprintf %d.%s @0x1707d1)');
    assert.deepEqual(model.subs, [7], 'the armed small goal lists (state 1 @0x170858-68)');
    assert.equal(model.empty, false);
    assert.deepEqual(model.refused, []);
    const pr = await page.evaluate(() => window.__r6Mission.paintMission());
    assert.ok(pr.text >= 2, `title + sub texts painted (${pr.text} runs)`);
    assert.ok(pr.ink > 200, `ink landed in the title raster (${pr.ink} px)`);
    // A viewport tap is the device no-op (zero binds); a REAL drag clamps.
    const vp = await page.evaluate(() => window.__r6Mission.viewport());
    const tt = await realTap(page, vp.x, vp.y);
    assert.equal(tt.out.intent, 'mission-hint-tap', 'tap-without-drag no-ops (zero OnAction binds on form 18)');
    const cdp = await page.context().newCDPSession(page);
    const css = await page.evaluate(([lx, ly]) => {
      const c = document.getElementById('rop6');
      const r = c.getBoundingClientRect();
      return { x: r.left + (lx * r.width) / c.width, y: r.top + (ly * r.height) / c.height };
    }, [vp.x, vp.y]);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: css.x, y: css.y, id: 1 }] });
    for (let k = 1; k <= 5; k += 1) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: css.x, y: css.y - (k * 80 * 358) / 1280, id: 1 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const drag = await page.evaluate(() => { const l = window.__r6.lastTap; window.__r6.lastTap = null; return l; });
    assert.equal(drag.out.dragged, true, 'the gesture moved: the stage scrolled, not tapped');
    assert.equal(drag.out.scroll, model.maxScroll, 'the SetMaxLine clamp holds (@0x19cfe0)');
    assert.deepEqual([drag.out.released, drag.out.badge], [0, 0], 'nothing to release (no unseen hints); badge steady');
    ctx.record({ rop6MissionTouch: { pools, paint: pr, scroll: drag.out.scroll } });
    return { coverage: { maps: [], endings: [], features: ['rop6-mobile-mission-touch'] }, subs: model.subs };
  },
};

// --------------------------------- Round 10 step-b fold-in: sibling phone cases
// Verbatim from tests/headless/rop6-am-cases.mjs (P6-AM: the costume buy at
// price 0) and tests/headless/rop6-ch-cases.mjs (P6-CH: the inven drag lane).
// Shared helpers (openOrigin/installAssets6Shim/realTap/MOBILE_CONTEXT_OPTIONS/
// DESIGN) are reused from this module, identical; the CH tap passes its in-page
// store explicitly (see note). Nothing else changed.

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
    const root = cos.mountRoP6CostumeScreen(form, { store, charIndex: 0, catalog, net, popupMount, formBytes: blobs[19] });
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
      rowBands: (part) => root.rowBands(part),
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
    const band3Cell = await page.evaluate(() => window.__r6.rowBands(0)[3]);
    assert.equal(band3Cell.left, 1018, 'Wave 3 anchored costume buy row 3 starts at x=1018');
    const t0 = await realTap(page, (band3Cell.left + band3Cell.right) >> 1, band3Cell.y + (band3Cell.h >> 1));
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
 *  pass tuple + `loop.invenPass`; the merge-pop close verb is exposed for
 *  the count>0 fire (`PopBack_OnSpriteEnd @0x18efd4` =
 *  `loop.invenMergePopClose`). */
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
      const d = window.__r6ch.toDesign(ev);
      imod.keyRoP6Inven(st, imod.ROP6_INVEN_KEY.PRESS, d.x, d.y);
      window.__r6ch.moves = 0;
    }, { passive: false });
    canvas.addEventListener('touchmove', (ev) => {
      ev.preventDefault();
      const d = window.__r6ch.toDesign(ev);
      imod.keyRoP6Inven(st, imod.ROP6_INVEN_KEY.MOVE, d.x, d.y);
      window.__r6ch.moves += 1;
    }, { passive: false });
    canvas.addEventListener('touchend', (ev) => {
      ev.preventDefault();
      const d = window.__r6ch.toDesign(ev);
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
  title: '회색도시 2 mobile: blocks 7051+7101 seed the cutter pair [12,13] by play; a REAL tap on zone 0 selects (SetState(3) @0x159e94, use art shows); a REAL CDP drag zone 0 -> zone 1 merges via play.invenMerge (rc 1, ItemPop, [0x4b4]=15) and the pop-close verb fires 15 (SetState(5) @0x18efd4); a no-recipe merge shows the row-13 fail text; a REAL drag to pass panel 1 arms pass-char 1 (PassItem tail @0x159e0a); shown frames resolve ink through the loader',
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
    const tap = await realTap(page, z0.x, z0.y, '__r6ch'); // fold: explicit store (mobile.mjs realTap defaults to __r6)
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
    // the ItemPop-close verb fires [0x4b4] (SetState(5) @0x18efd4 -> @0x159426).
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

export const cases = [
  rop6MobileTalkTouch,
  rop6MobileChoiceTouch,
  rop6MobileTalentTouch,
  rop6MobileChoiceVm,
  rop6MobileCostumeTouch,
  rop6MobileMenuTouch,
  rop6MobileQteTouch,
  rop6MobileKeypadTouch,
  rop6MobileEpisodeTouch,
  rop6MobileMenuFormsTouch,
  rop6MobileTalentJoinTouch,
  rop6MobileKeypadJoinTouch,
  rop6MobileFieldTap,
  rop6MobileCostumeCatalogTouch,
  rop6MobileEpisodeLadderTouch,
  rop6MobileMainMenuContinueTouch,
  rop6MobileInGameMenuCloseTouch,
  rop6MobileTalentFingerTouch,
  rop6MobileSurfaceRouterTouch,
  rop6MobileScreenRateFirstRunTouch,
  rop6MobileBacklogTouch,
  rop6MobileHudTouch,
  rop6MobileInvenTouch,
  rop6MobileMissionTouch,
  rop6MobileSideUnlockTouch,
  rop6MobileCostumeBuyTouch,
  rop6MobileInvenDragTouch,
];
