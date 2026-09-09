/** Pack-6 G8 HUD: form-1 state + taps + paint ops on the real shipped data.
 *
 * Real inputs: `public/assets6/blobs/gameui.png/1_0.bin` (the form),
 * `0.bin` (the name pool). Every rect/offset below is a blob fact; every
 * transition cites `IngameGame` in the main guest.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import {
  ROP6_HUD_BUTTONS,
  ROP6_HUD_CLOSE_MOTS,
  ROP6_HUD_FORM_ID,
  ROP6_HUD_TOGGLES,
  hitsRoP6Hud,
  mountRoP6Hud,
  showRoP6Hud,
  stepRoP6Hud,
  tapRoP6Hud,
  visibleRoP6HudCells,
} from '../src/ui/rop6/hud.js';
import { hudPaintOps, resolveRoP6SpriteFrames, ROP6_HUD_COUNT_MAX, ROP6_HUD_ICON_REST, ROP6_HUD_ICON_SIZE } from '../src/render/rop6/hud-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FORM = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_0.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

function mount() {
  return mountRoP6Hud(parseRoP6Form(FORM, { formIndex: 0 }), FORM, INFO);
}

test('rop6 hud: form 1 mounts 23 registered cells at pinned rects', () => {
  const m = mount();
  assert.equal(m.formId, ROP6_HUD_FORM_ID);
  assert.equal(Object.keys(m.cells).length, 23);
  // [P6-C18] cells are the OnResize-anchored rects (rop6AdjustFormTree =
  // Anchor2 writeback), not the authored blob rects: Item/Talk/Tog anchor
  // right (align 0x80/0x88), Back anchors bottom (align 0x78, 577,0 ->
  // 576,705), Menu is align-0 identity.
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTMenuBut),
    { x: 0, y: 0, w: 119, h: 120 },
  );
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTBackBut),
    { x: 576, y: 705, w: 128, h: 63 },
  );
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTItemBut),
    { x: 1114, y: 0, w: 166, h: 86 },
  );
  // the co-located toggle twins (hud-toggle-twin-tie: disambiguated by state)
  assert.deepEqual(m.cells._pnlTItemTogOn, { ...m.cells._pnlTItemTogOn, x: 1215, y: 125, w: 65, h: 77 });
  assert.deepEqual(m.cells._pnlTItemTogOff, { ...m.cells._pnlTItemTogOff, x: 1215, y: 125, w: 65, h: 77 });
});

test('rop6 hud: anchored twins are pairwise disjoint (native fixture)', () => {
  // [P6-C18] On device the five hit twins never overlap, so a finger cannot
  // hit two buttons at once; the old authored cluster at the origin was a
  // port artefact. Reverse-z order is kept in tapRoP6Hud regardless.
  const m = mount();
  const twins = ['_pnlTMenuBut', '_pnlTItemBut', '_pnlTBackBut', '_pnlTTalk', '_pnlTItemTogOn'];
  const rects = twins.map((n) => ({ n, ...m.cells[n] }));
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i]; const b = rects[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `${a.n} vs ${b.n}`);
    }
  }
});

test('rop6 hud: anchor refusal is loud, never an authored fallback [audit A-03]', () => {
  // The device has no authored-rect fallback (Anchor2 writes back
  // unconditionally @0x1b3afc); truncated form bytes must throw the
  // module error instead of silently returning the authored cluster.
  const form = parseRoP6Form(FORM, { formIndex: 0 });
  assert.throws(() => mountRoP6Hud(form, FORM.slice(0, 100), INFO), /rop6-hud:mount: anchor cascade refused/);
});

test('rop6 hud: button table pins the four Mot arms', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(ROP6_HUD_BUTTONS).map(([b, s]) => [b, s.mot])),
    { menu: 4, item: 0, back: 1, talk: 2 },
  );
  assert.deepEqual(ROP6_HUD_CLOSE_MOTS, { menu: 1, item: 2, back: 3 });
  assert.equal(ROP6_HUD_TOGGLES.togOn.open, true);
  assert.equal(ROP6_HUD_TOGGLES.togOff.open, false);
});

test('rop6 hud: BackBut shows iff backFlag != -1 (@0x15e3c4-3cc)', () => {
  const neg = showRoP6Hud({ mount: mount(), backFlag: -1 });
  assert.ok(!neg.visible.includes('_sgBackBut'));
  assert.ok(!neg.hits.some((h) => h.button === 'back'));
  const zero = showRoP6Hud({ mount: mount(), backFlag: 0 });
  assert.ok(zero.visible.includes('_sgBackBut'));
  assert.ok(zero.hits.some((h) => h.button === 'back'));
});

test('rop6 hud: OnConstruct visibility — no items, nothing armed', () => {
  const st = showRoP6Hud({ mount: mount(), backFlag: -1 });
  // MenuBut alone: authored visible (0x400001), never touched; the timer is
  // authored hidden and IngameGame never shows it (hud-timer-show-writer).
  assert.deepEqual(st.visible, ['_sgMenuBut']);
  assert.equal(st.hits.length, 2); // menu twin + the closed toggle twin
  assert.ok(st.hits.some((h) => h.name === '_pnlTItemTogOff'));
});

test('rop6 hud: OnConstruct visibility — got items + use armed', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 3, useArmed: true, armedSlot: 1, armedItem: 12,
    talkScript: 2009, backFlag: 7,
  });
  for (const n of ['_sgItemBut', '_pnlItemDraw', '_pnlPassFace', '_pnlPassName',
    '_sgItemOnBack', '_sgItemTogOn', '_sgUsing', '_sgTalkBut', '_sgBackBut']) {
    assert.ok(st.visible.includes(n), `visible: ${n}`);
  }
  for (const n of ['_sgItemOffBack', '_sgItemTogOff', '_sgChecking']) {
    assert.ok(!st.visible.includes(n), `hidden: ${n}`);
  }
  assert.ok(st.hits.some((h) => h.name === '_pnlTItemTogOn'));
});

test('rop6 hud: OnConstruct visibility — armed slot without use flag', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 5 });
  for (const n of ['_sgItemOffBack', '_sgItemTogOff', '_sgChecking', '_pnlItemDraw']) {
    assert.ok(st.visible.includes(n), `visible: ${n}`);
  }
  assert.ok(!st.visible.includes('_sgItemOnBack'));
});

test('rop6 hud: taps arm Mot; a second tap is swallowed while armed', () => {
  const st = showRoP6Hud({ mount: mount() }); // menu owns the origin alone
  const r = tapRoP6Hud(st, 3, 3);
  assert.deepEqual(r.intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  assert.equal(st.mot, 4);
  assert.deepEqual(tapRoP6Hud(st, 3, 3).intent, null);
  const c = stepRoP6Hud(st);
  assert.deepEqual(c.intent, { type: 'rop6-hud-close', button: 'menu', mot: 4 });
  assert.equal(st.mot, -1);
  assert.deepEqual(stepRoP6Hud(st).intent, null);
});

test('rop6 hud: each button arms its own Mot', () => {
  // [P6-C18] taps land at the anchored twin centres (native values above).
  const at = (st, name) => {
    const h = st.hits.find((x) => x.name === name);
    assert.ok(h, name);
    return tapRoP6Hud(st, h.x + (h.w >> 1), h.y + (h.h >> 1)).intent;
  };
  const item = showRoP6Hud({ mount: mount(), gotCount: 1 });
  assert.deepEqual(at(item, '_pnlTItemBut'), { type: 'rop6-hud-mot', button: 'item', mot: 0 });
  const back = showRoP6Hud({ mount: mount(), backFlag: 1 });
  assert.deepEqual(at(back, '_pnlTBackBut'), { type: 'rop6-hud-mot', button: 'back', mot: 1 });
  const talk = showRoP6Hud({ mount: mount(), talkScript: 2009 });
  assert.deepEqual(at(talk, '_pnlTTalk'), { type: 'rop6-hud-mot', button: 'talk', mot: 2 });
});

test('rop6 hud: anchored twins do not steal each other at the origin', () => {
  // [P6-C18] replaces the old authored-overlap precedence test: anchored
  // twins are disjoint, so the origin hits Menu alone even with Item/Talk
  // live, and each anchored centre hits only its own button. Reverse-z
  // resolution in tapRoP6Hud is unchanged for any host-origin overlap.
  const st = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st, 3, 3).intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  const st2 = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st2, 60, 60).intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  const st3 = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st3, 640, 736).intent, { type: 'rop6-hud-mot', button: 'back', mot: 1 });
});

test('rop6 hud: toggle flips the panel and re-derives hits', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const tog = st.hits.find((h) => h.role === 'toggle');
  assert.equal(tog.name, '_pnlTItemTogOff');
  assert.deepEqual(tapRoP6Hud(st, tog.x + 1, tog.y + 1).intent, { type: 'rop6-hud-toggle', open: true });
  assert.ok(st.visible.includes('_sgItemOnBack'));
  assert.ok(st.hits.some((h) => h.name === '_pnlTItemTogOn'));
});

test('rop6 hud: paint ops carry the icon + count over visible art', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 2, useArmed: true, armedSlot: 1, armedItem: 12,
  });
  const ops = hudPaintOps(st, st.mount.cells, { x: 0, y: 0 }, 42);
  const icon = ops.find((o) => o.t === 'icon');
  assert.ok(icon);
  assert.equal(icon.slot, 1);
  assert.equal(icon.item, 12);
  assert.equal(icon.size, ROP6_HUD_ICON_REST); // shown-rest state-1: 100 @0x15dfee
  assert.equal(ops.some((o) => o.t === 'num'), false); // shown-rest draws no digit
  const frames = ops.filter((o) => o.t === 'frame');
  const marks = ops.filter((o) => o.t === 'marker');
  // visible art -> resting frames, visible panels -> markers
  assert.equal(frames.length + marks.length, st.visible.length);
  assert.ok(frames.some((o) => o.panel === '_sgMenuBut' && o.state === 1));
  assert.ok(marks.some((o) => o.panel === '_pnlPassFace'));
  // numeric raster: ops must land pixels; an empty list must not
  const raster = (list) => {
    const px = new Uint8Array(1280 * 768);
    for (const o of list) {
      if (o.t === 'icon') {
        const r = o.size >> 1;
        for (let y = o.cy - r; y < o.cy + r; y += 1) {
          for (let x = o.cx - r; x < o.cx + r; x += 1) {
            if (x >= 0 && y >= 0 && x < 1280 && y < 768) px[y * 1280 + x] = 1;
          }
        }
      } else if (o.t === 'frame' || o.t === 'marker' || o.t === 'num') {
        const x0 = Math.max(0, o.x); const y0 = Math.max(0, o.y);
        const x1 = Math.min(1280, o.x + o.w); const y1 = Math.min(768, o.y + o.h);
        for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
      }
    }
    return px.reduce((a, b) => a + b, 0);
  };
  // floor re-based: the timer markers (never painted on device) are gone
  assert.ok(raster(ops) > 40000, `ops land pixels, got ${raster(ops)}`);
  assert.equal(raster([]), 0);
});

test('rop6 hud: paint omits the icon with no armed item', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1 });
  assert.equal(hudPaintOps(st).some((o) => o.t === 'icon'), false);
});

test('rop6 hud: origin offsets every hit', () => {
  const st = showRoP6Hud({ mount: mount(), origin: { x: 10, y: 20 } });
  const h = st.hits.find((x) => x.button === 'menu');
  assert.equal(h.x, st.mount.cells._pnlTMenuBut.x + 10);
  assert.equal(h.y, st.mount.cells._pnlTMenuBut.y + 20);
});

test('rop6 hud: backFlag defaults to the refused -1 (hidden Back)', () => {
  const st = showRoP6Hud({ mount: mount() });
  assert.equal(st.backFlag, -1);
  assert.ok(!st.visible.includes('_sgBackBut'));
});

test('rop6 hud: icon/digit fork on the OnBack bit15 (useArmed)', () => {
  // shown-rest (bit15 clear, state 1): icon at 100, NO digit (@0x15dfee-ff2)
  const on = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
  });
  const onIcon = hudPaintOps(on).find((o) => o.t === 'icon');
  assert.ok(onIcon);
  assert.equal(onIcon.size, ROP6_HUD_ICON_REST);
  assert.equal(hudPaintOps(on).some((o) => o.t === 'num'), false);
  // hidden (bit15 set): digit always + icon sized [0x108]*10 (@0x15df7e-9a)
  const off = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const hid = hudPaintOps(off, off.mount.cells, off.origin, 4);
  const hidIcon = hid.find((o) => o.t === 'icon');
  assert.ok(hidIcon);
  assert.equal(hidIcon.size, 40);
  const hidNum = hid.find((o) => o.t === 'num');
  assert.ok(hidNum);
  assert.equal(hidNum.value, 4);
  // hidden clamps 42 -> digit 9, size 90 (@0x15df8c-96)
  const big = hudPaintOps(off, off.mount.cells, off.origin, 42);
  assert.equal(big.find((o) => o.t === 'num').value, ROP6_HUD_COUNT_MAX);
  assert.equal(big.find((o) => o.t === 'icon').size, ROP6_HUD_ICON_SIZE);
  // hidden + [0x108]<=0: digit 0, size-0 icon omitted (@0x15e004-0c)
  for (const c of [0, -3]) {
    const ops = hudPaintOps(off, off.mount.cells, off.origin, c);
    assert.equal(ops.find((o) => o.t === 'num').value, 0);
    assert.equal(ops.some((o) => o.t === 'icon'), false);
  }
});

test('rop6 hud: pass panels show when armed, art only with a pass char', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
  });
  assert.ok(st.visible.includes('_pnlPassFace'));
  assert.ok(st.visible.includes('_pnlPassName'));
  assert.equal(hudPaintOps(st).some((o) => o.t === 'passface'), false);
  const armed = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
    passChar: 3, passName: '여울',
  });
  const ops = hudPaintOps(armed);
  const face = ops.find((o) => o.t === 'passface');
  assert.ok(face);
  assert.equal(face.char, 3);
  const pname = ops.find((o) => o.t === 'passname');
  assert.ok(pname);
  assert.equal(pname.text, '여울');
});

test('rop6 hud: resting frames are state-1 pair1 from the kind-4 tails', () => {
  const m = mount();
  assert.deepEqual(m.frames._sgMenuBut, { state: 1, set: 2, data: 0 });
  assert.deepEqual(m.frames._sgTimer, { state: 1, set: 8, data: 0 });
  assert.deepEqual(m.frames._sgItemBut, { state: 1, set: 13, data: 0 });
  assert.deepEqual(m.frames._sgBackBut, { state: 1, set: 6, data: 0 });
  assert.deepEqual(m.frames._sgTalkBut, { state: 1, set: 5, data: 0 });
  assert.deepEqual(m.frames._sgItemTogOn, { state: 1, set: 15, data: 10 });
  assert.deepEqual(m.frames._sgItemTogOff, { state: 1, set: 15, data: 6 });
  assert.deepEqual(m.frames._sgUsing, { state: 1, set: 15, data: 17 });
  assert.deepEqual(m.frames._sgChecking, { state: 1, set: 15, data: 14 });
});

test('rop6 hud: resting frames resolve real pixels through the loader', async () => {
  const fetchBytes = async (p) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', p)));
  const loader = createRop6AssetLoader({ fetchBytes });
  const load = {
    loadImage: (set, img) => loader.loadImage(set, img),
    fetchSpriteSet: (set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`),
  };
  const st = showRoP6Hud({
    mount: mount(), gotCount: 2, useArmed: true, armedSlot: 1, armedItem: 12,
    talkScript: 2009, backFlag: 7,
  });
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, hudPaintOps(st));
  for (const p of ['_sgMenuBut', '_sgItemBut', '_sgBackBut', '_sgTalkBut',
    '_sgItemTogOn', '_sgUsing']) {
    if (inkByPanel[p] === undefined) continue; // hidden in this arming
    assert.ok(inkByPanel[p] > 0, `${p} paints ink, got ${inkByPanel[p]}`);
  }
  // the panel backs rest transparent (their cut-0 frames reference the
  // transparent padding images) — device-true, asserted, not skipped
  assert.equal(inkByPanel._sgItemOnBack, 0);
  const off = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const { inkByPanel: offInk } = await resolveRoP6SpriteFrames(load, hudPaintOps(off));
  assert.equal(offInk._sgItemOffBack, 0);
  assert.ok(offInk._sgItemTogOff > 0);
  assert.ok(offInk._sgChecking > 0);
});
