/** Pack-6 G8 inventory: form-14 state + taps + merge + paint on real data.
 *
 * Real inputs: `public/assets6/blobs/gameui.png/1_13.bin` (form),
 * `0.bin` (name pool), `public/assets6/blobs/xlsx.png/container.bin`
 * (SET_11 items + SET_12 recipes). Every transition cites `InvenGame` /
 * `Item` in the main guest.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRoP6Form } from '../src/ui/rop6/forms.js';
import { parseRoP6Tables } from '../src/game/rop6/tables.js';
import {
  dragRoP6Inven,
  hitsRoP6Inven,
  invenDetail,
  keyRoP6Inven,
  mountRoP6Inven,
  rop6InvenCheckPass,
  rop6InvenMergeRecipe,
  rop6InvenPassIdx,
  rop6InvenSlotCells,
  rop6InvenZoneIdx,
  ROP6_INVEN_DETAIL_ROWS,
  ROP6_INVEN_FORM_ID,
  ROP6_INVEN_FORM_POS,
  ROP6_INVEN_KEY,
  ROP6_INVEN_MERGE_SET,
  ROP6_INVEN_TINTS,
  ROP6_INVEN_TYPES,
  showRoP6Inven,
  showRoP6InvenMergeFail,
  stepRoP6Inven,
  tapRoP6Inven,
  visibleRoP6InvenCells,
} from '../src/ui/rop6/inven.js';
import { parseRoP6Form as parseRoP6FormPopup } from '../src/ui/rop6/forms.js';
import { mountRoP6Popup } from '../src/ui/rop6/popup.js';
import { invenPaintOps, rop6InvenFadeAlpha } from '../src/render/rop6/inven-paint.js';
import { resolveRoP6SpriteFrames } from '../src/render/rop6/hud-paint.js';
import { createRop6AssetLoader } from '../src/render/rop6/assets.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FORM = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_13.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));
const XLSX = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin')));
const TABLES = parseRoP6Tables(XLSX);

function mount() {
  return mountRoP6Inven(parseRoP6Form(FORM, { formIndex: 13 }), FORM, INFO);
}

function fffd(s) {
  return [...s].filter((c) => c === '�').length;
}

test('rop6 inven: form 14 mounts 133 registered cells at pinned rects', () => {
  const m = mount();
  assert.equal(m.formId, ROP6_INVEN_FORM_ID);
  assert.equal(Object.keys(m.cells).length, 133);
  const r = (n) => {
    const c = m.cells[n];
    return { x: c.x, y: c.y, w: c.w, h: c.h };
  };
  // [P6-C18] anchored rects (rop6AdjustFormTree = Anchor2 writeback):
  // raw x=-313 anchors to 327 (x+half(pw) leg; unity-zoom raw store), GoGame to 1162.
  assert.deepEqual(r('_pnlSlotBase'), { x: 327, y: 110, w: 213, h: 213 });
  assert.deepEqual(r('_pnlTUse0'), { x: 338, y: 122, w: 189, h: 188 });
  assert.deepEqual(r('_pnlTAdd0'), { x: 450, y: 130, w: 65, h: 69 });
  assert.deepEqual(r('_pnlTSelect0'), { x: 332, y: 115, w: 200, h: 200 });
  assert.deepEqual(r('_pnlTDrag'), { x: 331, y: 115, w: 602, h: 601 });
  assert.deepEqual(r('_pnlTItemDrag'), { x: 17, y: 115, w: 1245, h: 601 });
  assert.deepEqual(r('_pnlTPassBut0'), { x: 19, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_pnlTPassDrag0'), { x: 19, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_pnlTPassDrag1'), { x: 1059, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_sgGoGame'), { x: 1162, y: 0, w: 118, h: 118 });
});

test('rop6 inven: default origin is (0,0) over anchored cells [P6-C18]', () => {
  // Native centres the resized 1280x768 form at (0,0); the old (320,0)
  // default double-shifted the anchored rects (USE0 would sit at 648).
  assert.deepEqual(ROP6_INVEN_FORM_POS, { x: 0, y: 0 });
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(st.origin, { x: 0, y: 0 });
  const use = st.hits.find((h) => h.name === '_sgUseBut0');
  assert.deepEqual({ x: use.x, y: use.y, w: use.w, h: use.h }, { x: 327, y: 110, w: 215, h: 75 });
  // the device USE0 centre (434,147) fires; the old port centre (115,147) does not
  assert.deepEqual(tapRoP6Inven(st, 434, 147).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // [audit codex A-01] native BeenHit edge fixture (THEATER Construct
  // executed at zoom 1.0): the left edge (327,147) is inside USE0
  // (327,110,215,75); one px past the right edge (542,147) is outside.
  const edgeIn = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(tapRoP6Inven(edgeIn, 327, 147).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  const edgeOut = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(tapRoP6Inven(edgeOut, 542, 147).intent, null);
});

test('rop6 inven: anchor refusal is loud, never an authored fallback [audit A-03]', () => {
  const form = parseRoP6Form(FORM, { formIndex: 13 });
  assert.throws(() => mountRoP6Inven(form, FORM.slice(0, 100), INFO), /rop6-inven:mount: anchor cascade refused/);
});

test('rop6 inven: slot-cell map has SlotBase only on slots 0..3 (blob fact)', () => {
  for (let s = 0; s < 9; s += 1) {
    const c = rop6InvenSlotCells(s);
    assert.equal(c.slotBase === null, s >= 4, `slot ${s}`);
    if (s <= 3) assert.ok(mount().cells[c.slotBase], c.slotBase);
  }
  assert.throws(() => rop6InvenSlotCells(9), /outside 0\.\.8/);
});

test('rop6 inven: rows resolve real names/descs/scripts/icons, UTF-8 clean', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].name, '빈 커터');
  assert.equal(st.rows[0].desc, '날이 없는 공업용 커터 껍데기');
  assert.equal(st.rows[0].useScript, 16);
  assert.deepEqual(st.rows[0].icon, { set: 518, img: 0 });
  assert.equal(st.rows[1].name, '커터 날');
  assert.equal(st.rows[1].useScript, 17);
  assert.equal(st.rows[2].item, -1);
  for (const row of st.rows) {
    assert.equal(fffd(row.name), 0, row.name);
    assert.equal(fffd(row.desc), 0, row.desc);
  }
});

test('rop6 inven: name inks follow the even/odd/selected rule', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, 11, -1, -1, -1, -1, -1, -1], selected: 2 });
  assert.equal(st.rows[0].tint, ROP6_INVEN_TINTS.even);
  assert.equal(st.rows[1].tint, ROP6_INVEN_TINTS.odd);
  assert.equal(st.rows[2].tint, ROP6_INVEN_TINTS.evenSelected);
  const st2 = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 1 });
  assert.equal(st2.rows[1].tint, ROP6_INVEN_TINTS.oddSelected);
});

test('rop6 inven: type swaps Use/Ok art and the GoGame cell', () => {
  const slots = [12, -1, -1, -1, -1, -1, -1, -1, -1];
  // slot art shows on select (SetSelectedItem @0x159148), so select first
  const use = showRoP6Inven({
    mount: mount(), tables: TABLES, type: ROP6_INVEN_TYPES.USE, slots, selected: 0,
  });
  const ok = showRoP6Inven({
    mount: mount(), tables: TABLES, type: ROP6_INVEN_TYPES.OK, slots, selected: 0,
  });
  assert.ok(use.visible.includes('_sgUseBut0'));
  assert.ok(!use.visible.includes('_sgOkBut0'));
  assert.ok(use.visible.includes('_sgGoGame'));
  assert.ok(ok.visible.includes('_sgOkBut0'));
  assert.ok(!ok.visible.includes('_sgUseBut0'));
  assert.ok(!ok.visible.includes('_sgGoGame'));
  assert.ok(ok.visible.includes('_sgOption'));
  assert.throws(() => showRoP6Inven({ mount: mount(), type: 2 }), /type must be 0\/1/);
});

test('rop6 inven: merge recipe 0 is the cutter pair, either order', () => {
  const fwd = rop6InvenMergeRecipe(TABLES, 13, 12);
  assert.ok(fwd);
  assert.equal(fwd.row, 0);
  assert.deepEqual(fwd.results, [11, -1, -1]);
  assert.equal(fwd.script, 15);
  const rev = rop6InvenMergeRecipe(TABLES, 12, 13);
  assert.deepEqual(rev, fwd);
  assert.equal(rop6InvenMergeRecipe(TABLES, 12, 12), null);
  assert.equal(TABLES.sheets.SET_12.count, 78);
  assert.equal(ROP6_INVEN_MERGE_SET, 12);
});

test('rop6 inven: use routes via the shown 215x75 sprite; twins are dead', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(st.mount.cells._sgUseBut0),
    { x: 327, y: 110, w: 215, h: 75 },
  );
  // inside the shown UseBut0 sprite (anchored 327,110) -> use-armed (D6: sprite-only)
  assert.deepEqual(tapRoP6Inven(st, 330, 120).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // (460,150) sits inside the SHOWN use0 sprite too -> use fires again
  // (the twin adds nothing: TAdd0 has no handler anywhere in the guest)
  assert.deepEqual(tapRoP6Inven(st, 460, 150).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // (460,190): inside the TAdd0 twin (451,130,65,69) but below the sprite
  // (bottom 185) -> the tap bubbles to the drag surface -> null (not an add)
  assert.deepEqual(tapRoP6Inven(st, 460, 190).intent, null);
  // TUse0 ring outside the sprite (bit14-clear -> transparent @0x1b838e) -> null
  assert.deepEqual(tapRoP6Inven(st, 340, 250).intent, null);
  // slot-band taps outside the shown art run the drag legs, not sprites
  assert.deepEqual(tapRoP6Inven(st, 20, 200).intent, null);
});

test('rop6 inven: empty slots take no taps (hidden sprites fail BeenHit)', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  assert.deepEqual(tapRoP6Inven(st, 330, 120).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  assert.deepEqual(tapRoP6Inven(st, 730, 120).intent, null); // UseBut2 region (727,110), slot 2 empty
  assert.deepEqual(tapRoP6Inven(st, 852, 135).intent, null); // TAdd2 region (850,130), slot 2 empty
});

test('rop6 inven: item 0 carries scripts -1/-1 (row bytes ffffffff)', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [0, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].name, 'none');
  assert.equal(st.rows[0].useScript, -1);
  assert.equal(st.rows[0].passScript, -1);
});

test('rop6 inven: [round 11] USE on a script--1 item emits the close-branch tuple', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [1, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].useScript, -1, 'item 1 carries no USE script (SET_11 census)');
  dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10);
  assert.equal(st.selected, 0);
  const h = st.hits.find((x) => x.name === '_sgUseBut0');
  assert.deepEqual(tapRoP6Inven(st, h.x + 2, h.y + 2).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 1 });
  assert.deepEqual(stepRoP6Inven(st).intent, { type: 'rop6-inven-use', slot: 0, item: 1, script: -1 });
});

test('rop6 inven: select/use/add/pass/option/gogame taps yield intents', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1],
    passCount: 2, passChars: [9, 9], passNames: ['여울', '도윤'],
  });
  const at = (name) => {
    const h = st.hits.find((x) => x.name === name);
    return tapRoP6Inven(st, h.x + 2, h.y + 2).intent;
  };
  assert.deepEqual(dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10).intent, { type: 'rop6-inven-select', slot: 0 });
  assert.equal(st.selected, 0);
  assert.equal(st.detail.text, '날이 없는 공업용 커터 껍데기');
  assert.deepEqual(at('_sgAddBut1'), { type: 'rop6-inven-add', from: 0, to: 1 });
  assert.deepEqual(at('_sgUseBut0'), { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  const fire = stepRoP6Inven(st).intent;
  assert.deepEqual(fire, { type: 'rop6-inven-use', slot: 0, item: 12, script: 16 });
  assert.deepEqual(at('_sgPassBut1'), {
    type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12,
  });
  const pfire = stepRoP6Inven(st).intent;
  assert.equal(pfire.type, 'rop6-inven-pass');
  assert.equal(pfire.char, 1);
  assert.equal(pfire.item, 12);
  // (10,10): inside _sgOption (0,0,147,102; GoGame anchors to 1162,0)
  assert.deepEqual(tapRoP6Inven(st, 10, 10).intent, { type: 'rop6-inven-option', mode: 0 });
  // (1164,10): inside _sgGoGame (1162,0,118,118)
  assert.deepEqual(tapRoP6Inven(st, 1164, 10).intent, { type: 'rop6-inven-gogame' });
  assert.deepEqual(stepRoP6Inven(st).intent, { type: 'rop6-inven-close' });
});

test('rop6 inven: detail falls back to the static prompt with no selection', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], prompt: '고르시오' });
  assert.deepEqual(invenDetail(st), { text: '고르시오', from: -1, kind: 'static', fmtRow: -1, names: [] });
});

test('rop6 inven: zone math grids _pnlTDrag 3x3, clamps, -1 outside', () => {
  const z = mount().cells._pnlTDrag; // [P6-C18] anchored 331,115,602,601
  assert.equal(rop6InvenZoneIdx(z, 331, 115), 0);
  assert.equal(rop6InvenZoneIdx(z, 331 + 200, 115), 1);
  assert.equal(rop6InvenZoneIdx(z, 331 + 400, 115 + 200), 5);
  assert.equal(rop6InvenZoneIdx(z, 331 + 601, 115 + 600), 8);
  assert.equal(rop6InvenZoneIdx(z, 0, 0), -1);
  // trunc-cell rows (device idiv by trunc(602/3)=200, trunc(601/3)=200)
  assert.equal(rop6InvenZoneIdx(z, 332, 315), 3);
  assert.equal(rop6InvenZoneIdx(z, 332, 515), 6);
  // upper edges inclusive (bgt @0x158a32/38), clamped to 2
  assert.equal(rop6InvenZoneIdx(z, 331 + 602, 115), 2);
  assert.equal(rop6InvenZoneIdx(z, 331, 115 + 601), 6);
  assert.equal(rop6InvenZoneIdx(z, 331 + 602, 115 + 601), 8);
  assert.equal(rop6InvenZoneIdx(z, 331 + 603, 115), -1);
});

test('rop6 inven: drag-release resolves select / merge-add / pass / null', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], passCount: 2,
  });
  const z = st.mount.cells._pnlTDrag;
  const same = dragRoP6Inven(st, 0, z.x + 100, z.y + 10);
  assert.deepEqual(same.intent, { type: 'rop6-inven-select', slot: 0 });
  const other = dragRoP6Inven(st, 0, z.x + 300, z.y + 10);
  assert.deepEqual(other.intent, { type: 'rop6-inven-add', from: 0, to: 1 });
  const pass = dragRoP6Inven(st, 0, 1061, 320); // inside drag1 only (1059..1259, outside drag0 19..219)
  assert.deepEqual(pass.intent, { type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12 });
  assert.deepEqual(dragRoP6Inven(st, 0, -2000, -2000).intent, null);
});

test('rop6 inven: pass zones hit 0/1, -1 outside', () => {
  const m = mount();
  const zs = [m.cells._pnlTPassDrag0, m.cells._pnlTPassDrag1];
  assert.equal(rop6InvenPassIdx(zs, 25, 320), 0);
  assert.equal(rop6InvenPassIdx(zs, 1061, 320), 1); // [P6-C18] drag1 anchors to 1059,317
  assert.equal(rop6InvenPassIdx(zs, 500, 500), -1);
});

test('rop6 inven: dim shows iff fade state <= 1 (@0x15937c-8c)', () => {
  const open = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(open.ani.state, 2);
  assert.equal(invenPaintOps(open).some((o) => o.t === 'dim'), false);
  open.ani.state = 0;
  const dim = invenPaintOps(open).find((o) => o.t === 'dim');
  assert.ok(dim);
  assert.equal(dim.alpha, rop6InvenFadeAlpha(0));
  assert.equal(rop6InvenFadeAlpha(3), 32);
});

test('rop6 inven: paint ops dim + icons + centred names + detail', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  st.ani.state = 0;
  const ops = invenPaintOps(st);
  const dim = ops.find((o) => o.t === 'dim');
  assert.ok(dim);
  assert.equal(dim.alpha, rop6InvenFadeAlpha(0));
  const icons = ops.filter((o) => o.t === 'icon');
  assert.equal(icons.length, 2);
  assert.deepEqual([icons[0].set, icons[0].img], [518, 0]);
  assert.equal(icons[0].size, 100); // movs 0x64 @0x15895e
  const texts = ops.filter((o) => o.t === 'text');
  // [p6-TXT] RC2-04/RC2-08: names = font slot 1 = 28 px (theater InvenGame::
  // DrawItem @0x1a9688: SetNOLFontColor(1,..) @0x1a96c4; DrawString(.., 0x12)
  // @0x1a9718-20) in the _pnlItemName{n} panels - the old 18 was the align 0x12.
  assert.ok(texts.some((o) => o.str === '빈 커터' && o.align === 'center' && o.size === 28 && /^_pnlItemName\d$/.test(o.panel)));
  const detail = texts.find((o) => o.panel === '_pnlItemUseTxt');
  assert.ok(detail && detail.str === '날이 없는 공업용 커터 껍데기');
  assert.equal(detail.size, 28); // slot 1 (_pnlItemUseTxt__OnDraw theater @0x1a93c8-de)
  assert.equal(detail.color, 0xffc7d2d9); // movw/movt @0x15859c-5a0
  for (const o of texts) assert.equal(fffd(o.str), 0, o.str);
  // numeric raster: ops must land pixels; an empty list must not
  const px = new Uint8Array(1280 * 768);
  for (const o of ops) {
    if (o.t === 'icon') {
      for (let y = o.cy - 20; y < o.cy + 20; y += 1) {
        for (let x = o.cx - 20; x < o.cx + 20; x += 1) {
          if (x >= 0 && y >= 0 && x < 1280 && y < 768) px[y * 1280 + x] = 1;
        }
      }
    } else if (o.t === 'text') {
      const x0 = Math.max(0, o.cx - 40); const y0 = Math.max(0, o.cy - 9);
      const x1 = Math.min(1280, o.cx + 40); const y1 = Math.min(768, o.cy + 9);
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
    } else if (o.t === 'frame' || o.t === 'marker' || o.t === 'dim') {
      const x0 = Math.max(0, o.x); const y0 = Math.max(0, o.y);
      const x1 = Math.min(1280, o.x + o.w); const y1 = Math.min(768, o.y + o.h);
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
    }
  }
  const n = px.reduce((a, b) => a + b, 0);
  assert.ok(n > 100000, `ops land pixels, got ${n}`);
});

test('rop6 inven: empty slots and missing tables refuse closed, never throw', () => {
  const st = showRoP6Inven({ mount: mount(), slots: [999, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].item, -1);
  assert.ok(st.rows[0].refused);
  assert.deepEqual(tapRoP6Inven(st, -2000, -2000).intent, null);
  assert.deepEqual(hitsRoP6Inven(st).length > 0, true);
  assert.deepEqual(visibleRoP6InvenCells(st).includes('_sgInvenBack'), true);
});

test('rop6 inven: open shows icons+names only; buttons show on select', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  assert.ok(st.visible.includes('_pnlIcon0'));
  assert.ok(st.visible.includes('_pnlItemName0'));
  assert.ok(!st.visible.includes('_sgUseBut0'));
  assert.ok(!st.visible.includes('_sgAddBut1'));
  assert.ok(!st.visible.includes('_sgSelect0'));
  dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10);
  assert.ok(st.visible.includes('_sgUseBut0'));
  assert.ok(st.visible.includes('_sgSelect0'));
  assert.ok(st.visible.includes('_sgAddBut1'));
  assert.ok(!st.visible.includes('_sgAddBut0')); // the selected slot's own add stays hidden
});

test('rop6 inven: press/move/release keys select, add and pass (@0x159b8c)', () => {
  const show = () => showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], passCount: 2,
  });
  const z = mount().cells._pnlTDrag;
  const c0 = { x: z.x + 100, y: z.y + 10 };
  const c1 = { x: z.x + 300, y: z.y + 10 };
  // select: press + release on zone 0 (SetState(3) @0x159e94)
  let st = show();
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y).intent, null);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, c0.x, c0.y).intent,
    { type: 'rop6-inven-select', slot: 0 });
  assert.equal(st.ani.state, 3);
  // add: press 0, move to zone 1, release (AddItem tail @0x159c70)
  st = show();
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, c1.x, c1.y).intent, null);
  assert.equal(st.sel.a47d, 1);
  assert.equal(st.sel.a47c, 0);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, c1.x, c1.y).intent,
    { type: 'rop6-inven-add', from: 0, to: 1 });
  // pass: press 0, move to pass panel 1, release (PassItem tail @0x159e0a)
  st = show();
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, 1061, 320);
  assert.equal(st.sel.a481, 1);
  const pass = keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, 1061, 320).intent;
  assert.deepEqual(pass, { type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12 });
  assert.deepEqual(stepRoP6Inven(st).intent.type, 'rop6-inven-pass');
  // move with nothing armed ([0x47b]==-1 @0x159bd4) and press on empty -> null
  st = show();
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, c1.x, c1.y).intent, null);
  const z8 = { x: z.x + 1000, y: z.y + 10 };
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z8.x, z8.y).intent, null);
  assert.equal(st.sel.a47a, -1);
});

test('rop6 inven: drag visuals hide the source icon and whiten the target', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  const z = st.mount.cells._pnlTDrag;
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z.x + 100, z.y + 10);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, z.x + 300, z.y + 10);
  const ops = invenPaintOps(st);
  assert.ok(!ops.some((o) => o.t === 'icon' && o.slot === 0)); // [0x47c] @0x1588dc
  assert.ok(ops.some((o) => o.t === 'icon' && o.slot === 1));
  const name1 = ops.find((o) => o.t === 'text' && o.panel === '_pnlItemName1');
  assert.equal(name1.color, ROP6_INVEN_TINTS.addTarget); // [0x47d] @0x1588fa
  const detail = ops.find((o) => o.t === 'text' && o.panel === '_pnlItemUseTxt');
  assert.equal(detail.kind, 'merge');
  assert.deepEqual(detail.names, ['빈 커터', '커터 날']);
});

test('rop6 inven: detail statics resolve SET_07 rows 9/10 without override', () => {
  const use = showRoP6Inven({ mount: mount(), tables: TABLES, type: 1, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(use.detail.text, '도구를 선택하세요.');
  assert.equal(use.detail.fmtRow, ROP6_INVEN_DETAIL_ROWS.USE);
  const ok = showRoP6Inven({ mount: mount(), tables: TABLES, type: 0, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(ok.detail.text, '단서를 선택하세요.');
  assert.equal(ok.detail.fmtRow, ROP6_INVEN_DETAIL_ROWS.OK);
});

test('rop6 inven: pass-enable reads s16 SET_11+0x16 (@0x1590d4)', () => {
  // row 22 requires pass char 1; row 19 requires 17; row 35 requires 3
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [1, -1]), 0);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [9, 1]), 1);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [9, 9]), -1);
  assert.equal(rop6InvenCheckPass(TABLES, 19, 2, [1, 17]), 1);
  assert.equal(rop6InvenCheckPass(TABLES, 35, 2, [3, 1]), 0);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 0, [1, -1]), -1); // [0x480]<=0 -> InitPassTxt
  assert.equal(rop6InvenCheckPass(TABLES, 200, 2, [1, 9]), -1); // sxtb-negative: OOB, no match
});

test('rop6 inven: merge-fail mounts the OnlyText through the popup module', () => {
  const formBytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_2.bin')));
  const popupMount = mountRoP6Popup(parseRoP6FormPopup(formBytes, { formIndex: 2 }), formBytes, INFO);
  const pop = showRoP6InvenMergeFail({ popupMount, tables: TABLES });
  assert.equal(pop.texts.main, '조합할 수 없습니다.');
  assert.equal(pop.kind, 'only');
  assert.equal(pop.short, 0);
});

test('rop6 inven: resting frames are state-1 pair1 from the kind-4 tails', () => {
  const m = mount();
  assert.deepEqual(m.frames._sgInvenBack, { state: 1, set: 35, data: 0 });
  assert.deepEqual(m.frames._sgUseBut0, { state: 1, set: 38, data: 3 });
  assert.deepEqual(m.frames._sgOkBut0, { state: 1, set: 38, data: 7 });
  assert.deepEqual(m.frames._sgSelect0, { state: 1, set: 38, data: 0 });
  assert.deepEqual(m.frames._sgAddBut0, { state: 1, set: 39, data: 0 });
  assert.deepEqual(m.frames._sgNew0, { state: 1, set: 44, data: 0 });
  assert.deepEqual(m.frames._sgLight0, { state: 1, set: 43, data: 0 });
  assert.deepEqual(m.frames._sgPassBack0, { state: 1, set: 37, data: 0 });
  assert.deepEqual(m.frames._sgPassBut0, { state: 1, set: 40, data: 0 });
  assert.deepEqual(m.frames._sgTextBack0, { state: 1, set: 41, data: 0 });
  assert.deepEqual(m.frames._sgOption, { state: 1, set: 42, data: 0 });
  assert.deepEqual(m.frames._sgGoGame, { state: 1, set: 36, data: 0 });
});

test('rop6 inven: resting frames resolve real pixels through the loader', async () => {
  const fetchBytes = async (p) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', p)));
  const loader = createRop6AssetLoader({ fetchBytes });
  const load = {
    loadImage: (set, img) => loader.loadImage(set, img),
    fetchSpriteSet: (set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`),
  };
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, 11, -1, -1, -1, -1, -1, -1],
    selected: 0, news: [true], passCount: 2, passChars: [9, 9], passNames: ['여울', '도윤'],
  });
  const z = st.mount.cells._pnlTDrag;
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z.x + 100, z.y + 10);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, z.x + 300, z.y + 10); // arm the slot-1 light
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, invenPaintOps(st));
  for (const p of ['_sgInvenBack', '_sgUseBut0', '_sgSelect0', '_sgAddBut1', '_sgNew0',
    '_sgLight1', '_sgPassBack0', '_sgPassBut0', '_sgTextBack0', '_sgOption', '_sgGoGame']) {
    assert.ok(inkByPanel[p] > 0, `${p} paints ink, got ${inkByPanel[p]}`);
  }
  const ok = showRoP6Inven({
    mount: mount(), tables: TABLES, type: 0, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  const { inkByPanel: okInk } = await resolveRoP6SpriteFrames(load, invenPaintOps(ok));
  assert.ok(okInk._sgOkBut0 > 0);
});
