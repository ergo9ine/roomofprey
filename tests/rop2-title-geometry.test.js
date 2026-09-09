/** Pack-2 title geometry: the native multi-part rule and the live-LCD re-anchor.
 *
 *  Report 1 (menu sway): the selected row sits ~22 px left of the unselected
 *  word. Re-derived from the binary, this is AUTHENTIC, not a port defect:
 *  every menu-row part is a WIDE 9-byte part at scale 100/100, angle 0, so
 *  SP_drawSprite @0x71fc4 routes it through DM_DrawEffect @0x3662c ->
 *  GM_DrawEffectClip @0x4bcc0 -> GM_DrawImageBlendingRotateClip @0x4b244 ->
 *  GM_CalcAnchorR @0x4adc8, whose angle-0 path (0x4adf4-0x4ae28) tests anchor
 *  bits 8/0x20/1/4 only. Anchor 0x12 has none of them, so x/y pass through
 *  UNCHANGED: each part draws TOP-LEFT at (origin + s8 offset), the centre
 *  anchor is ignored. The selected glyphs (offsets -26..+23) therefore
 *  assemble left of the unselected strip (offset ~0) from the SAME row
 *  origin — on the phone too. Narrow parts differ: DM_DrawImage @0x34520
 *  hardcodes flip 0x10 and the shared blitter centres via GM_CalcAnchor
 *  @0x4ad64 (x -= w>>1, y -= h>>1).
 *
 *  Report 2 (tall-canvas spread): DM_Initialize @0x37de8 writes the _lcdG
 *  words (W +0x4c, H +0x4e, CX=W>>1 +0x48, CY=H>>1 +0x4a) from the live
 *  surface once, and Title_Render @0x3863c / MenuFrame_Render @0x63e24 /
 *  MenuFrame_drawBack @0x639f8 re-read them every frame — pure re-anchor,
 *  no scaling, no letterbox. The port's describes implement the same rule
 *  through {lcdW, lcdH}; the host adapter threads the live canvas words
 *  (reference instance stays on the canonical path).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { parseSpriteRecord, drawSpriteCell } from '../src/render/rop2/sprite.js';
import {
  ROP2_MAIN_MENU_ROWS, ROP2_MAIN_MENU_MOTION,
  describeRoP2TitleDraw, describeRoP2MainMenuDraw, describeRoP2MenuFrameBackDraw,
} from '../src/render/rop2/title.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/sprites.json', import.meta.url), 'utf8'));

function payloadBytes(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16));
}
function payloadRec(name) {
  return parseSpriteRecord(payloadBytes(name), name);
}
function containerDims(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height };
  });
}
function containerStubs(name) {
  return containerDims(name).map((d) => ({ ...d, px: new Uint8ClampedArray(d.width * d.height * 4) }));
}

const MAIN = payloadRec('s/SPR_MAIN');
const MAIN_DIMS = containerDims('i/IMG_MAIN');
const SEL = ROP2_MAIN_MENU_MOTION.selectedStatic; // base 1
const UNSEL = ROP2_MAIN_MENU_MOTION.unselectedStatic; // base 3

test('geometry fixtures are the shipped bytes (s/SPR_MAIN 18627 B + sha256, i/IMG_MAIN 119 children)', () => {
  const bytes = payloadBytes('s/SPR_MAIN');
  assert.equal(bytes.length, 18627);
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '11b17c199d7061ae874bda46a5aeaaac72708e0ebd67754a4f7261d387700776');
  assert.equal(MAIN.actions.length, 40);
  assert.equal(MAIN_DIMS.length, 119);
  assert.deepEqual([MAIN_DIMS[37].width, MAIN_DIMS[37].height], [52, 14]);
});

test('menu statics ride the native CalcAnchorR path: every part is wide 100/100 angle-0 image-slot-0', () => {
  for (let row = 0; row < 6; row += 1) {
    for (const base of [SEL, UNSEL]) {
      const action = ROP2_MAIN_MENU_MOTION.actionFor(row, base);
      const cells = MAIN.actions[action].dirs[0].cells;
      assert.equal(cells.length, 1, `row ${row} base ${base}: single static cell`);
      for (const p of cells[0].parts) {
        if (p.skip) continue;
        assert.equal(p.wide, true, `row ${row} base ${base}: wide part`);
        assert.equal(p.image, 0, `row ${row} base ${base}: image slot 0`);
        assert.equal(p.param, 25, `row ${row} base ${base}: scaleX 25<<2 = 100`);
        assert.equal(p.p5, 25, `row ${row} base ${base}: scaleY 25<<2 = 100`);
        assert.equal(p.p6, 0, `row ${row} base ${base}: angle 0<<1 = 0`);
      }
    }
  }
});

test('menu statics draw centered at (origin + s8 offset - foot/2): native leaf clips shift by w>>1, h>>1 for 0x12', () => {
  for (let row = 0; row < 6; row += 1) {
    const { x: ox, y: oy } = ROP2_MAIN_MENU_ROWS[row].origin;
    for (const base of [SEL, UNSEL]) {
      const action = ROP2_MAIN_MENU_MOTION.actionFor(row, base);
      const frame = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }], { action, dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
      assert.ok(frame.parts.length > 0, `row ${row} base ${base}: draws`);
      const parsed = MAIN.actions[action].dirs[0].cells[0].parts.filter((p) => !p.skip);
      assert.equal(frame.parts.length, parsed.length);
      frame.parts.forEach((part, i) => {
        assert.equal(part.op, 'drawEffect', `row ${row} base ${base} part ${i}: wide op`);
        // Native leaf GM_DrawImageMirrorClip565 calls GM_CalcAnchor @0x4ad64 with anchor 0x12:
        // shifts x -= footW >> 1, y -= footH >> 1.
        assert.equal(part.left, ox + parsed[i].x - (part.width >> 1), `row ${row} base ${base} part ${i}: left`);
        assert.equal(part.top, oy + parsed[i].y - (part.height >> 1), `row ${row} base ${base} part ${i}: top`);
      });
    }
  }
});

// Native-authentic composite boxes (centered footprint unions, inclusive R/B):
const NATIVE_UNIONS = [
  { sel: [92, 134, 151, 151], unsel: [95, 136, 148, 151] }, // row 0
  { sel: [75, 156, 131, 171], unsel: [79, 158, 130, 171] }, // row 1
  { sel: [100, 177, 143, 192], unsel: [102, 178, 141, 191] }, // row 2
  { sel: [94, 195, 150, 211], unsel: [99, 198, 147, 212] }, // row 3
  { sel: [70, 215, 131, 232], unsel: [70, 219, 133, 233] }, // row 4
  { sel: [89, 238, 148, 255], unsel: [92, 239, 145, 254] }, // row 5
];

test('menu statics composite where the native puts them (selected left of unselected, per-row boxes)', () => {
  const unionOf = (frame) => {
    let L = Infinity; let T = Infinity; let R = -Infinity; let B = -Infinity;
    for (const p of frame.parts) {
      L = Math.min(L, p.left); T = Math.min(T, p.top);
      R = Math.max(R, p.left + p.width - 1); B = Math.max(B, p.top + p.height - 1);
    }
    return [L, T, R, B];
  };
  for (let row = 0; row < 6; row += 1) {
    const { x: ox, y: oy } = ROP2_MAIN_MENU_ROWS[row].origin;
    const sel = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }],
      { action: ROP2_MAIN_MENU_MOTION.actionFor(row, SEL), dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
    const unsel = drawSpriteCell(MAIN, [{ children: MAIN_DIMS }],
      { action: ROP2_MAIN_MENU_MOTION.actionFor(row, UNSEL), dir: 0, cell: 0, x: ox, y: oy, flags: 0x12 });
    assert.deepEqual(unionOf(sel), NATIVE_UNIONS[row].sel, `row ${row}: selected union`);
    assert.deepEqual(unionOf(unsel), NATIVE_UNIONS[row].unsel, `row ${row}: unselected union`);
  }
});

test('title/menu/drawBack anchors at the 240x400 reference instance', () => {
  const title = describeRoP2TitleDraw({ mot: 1, cell: 0 });
  assert.deepEqual(title.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 1, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
    { kind: 'text', text: 'touch the screen', color: '#ff0000', x: 120, y: 332, mode: 'center' },
    { kind: 'image', bank: 'PRESS', child: 0, x: 120, y: 348, anchor: 0x11, alpha: 0xff },
    { kind: 'text', text: 'v.1.0.1', color: '#333333', x: 120, y: 80, mode: 'center' },
    { kind: 'image', bank: 'GRADE', child: 0, x: 240, y: 0, anchor: 0x21, alpha: 0xff },
  ]);
  const menu = describeRoP2MainMenuDraw({
    backdropCell: 0, rowMots: [1, 7, 11, 15, 39, 19], rowCells: [0, 0, 0, 0, 0, 0],
  });
  assert.deepEqual(menu.draws.map((d) => (d.kind === 'sprite' ? [d.sprite, d.action, d.x, d.y] : d.kind)), [
    'clear', ['TITLE', 3, 120, 200],
    ['MAIN', 1, 121, 143], ['MAIN', 7, 105, 164], ['MAIN', 11, 121, 184],
    ['MAIN', 15, 122, 204], ['MAIN', 39, 102, 225], ['MAIN', 19, 118, 246],
  ]);
  const back = describeRoP2MenuFrameBackDraw({ backdropCell: 0 });
  assert.deepEqual(back.draws, [
    { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 3, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 },
  ]);
});

test('title/menu/drawBack re-anchor (never scale) at a tall lcd, like the native live _lcdG reads', () => {
  const LCD = { lcdW: 576, lcdH: 960 }; // CX 288, CY 480
  const title = describeRoP2TitleDraw({ mot: 1, cell: 0 }, LCD);
  assert.deepEqual(title.draws, [
    { kind: 'clear', x: 0, y: 0, w: 576, h: 960, color: '#000000' },
    { kind: 'sprite', sprite: 'TITLE', action: 1, dir: 0, cell: 0, x: 288, y: 480, flags: 0x12 },
    { kind: 'text', text: 'touch the screen', color: '#ff0000', x: 288, y: 892, mode: 'center' }, // H-68
    { kind: 'image', bank: 'PRESS', child: 0, x: 288, y: 908, anchor: 0x11, alpha: 0xff }, // H-52
    { kind: 'text', text: 'v.1.0.1', color: '#333333', x: 288, y: 80, mode: 'center' }, // literal y
    { kind: 'image', bank: 'GRADE', child: 0, x: 576, y: 0, anchor: 0x21, alpha: 0xff }, // (W,0)
  ]);
  const menu = describeRoP2MainMenuDraw({
    backdropCell: 0, rowMots: [1, 7, 11, 15, 39, 19], rowCells: [0, 0, 0, 0, 0, 0],
  }, LCD);
  assert.deepEqual(menu.draws.map((d) => (d.kind === 'sprite' ? [d.sprite, d.action, d.x, d.y] : d.kind)), [
    'clear', ['TITLE', 3, 288, 480],
    ['MAIN', 1, 289, 423], ['MAIN', 7, 273, 444], ['MAIN', 11, 289, 464],
    ['MAIN', 15, 290, 484], ['MAIN', 39, 270, 505], ['MAIN', 19, 286, 526],
  ]);
  const back = describeRoP2MenuFrameBackDraw({ backdropCell: 0 }, LCD);
  assert.deepEqual(back.draws[1], { kind: 'sprite', sprite: 'TITLE', action: 3, dir: 0, cell: 0, x: 288, y: 480, flags: 0x12 });
});

function titleHarness({ canvas = null } = {}) {
  const adapter = createRoP2TitleAdapter({
    canvas,
    publish: () => {},
    gameTickMs: 50,
    content: () => null,
    assets: () => null,
    session: {},
  });
  adapter.mount();
  return adapter;
}

test('host: a 240x400 canvas (or none) plans the reference instance (threading is neutral there)', () => {
  for (const canvas of [null, { width: 240, height: 400 }]) {
    const adapter = titleHarness({ canvas });
    assert.equal(adapter.status().phase, 'title');
    const title = adapter.plan();
    assert.deepEqual([title.draws[1].x, title.draws[1].y], [120, 200]);
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    if (adapter.status().phase !== 'menu') adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu');
    const menu = adapter.plan();
    assert.deepEqual(menu.draws.filter((d) => d.kind === 'sprite').map((d) => [d.sprite, d.action, d.x, d.y]), [
      ['TITLE', 3, 120, 200],
      ['MAIN', 1, 121, 143], ['MAIN', 7, 105, 164], ['MAIN', 11, 121, 184],
      ['MAIN', 15, 122, 204], ['MAIN', 39, 102, 225], ['MAIN', 19, 118, 246],
    ]);
  }
});

test('host: a tall canvas re-anchors the title/menu plans like the native live _lcdG reads', () => {
  const adapter = titleHarness({ canvas: { width: 576, height: 960 } });
  const title = adapter.plan(); // fresh adapter: intro mot, clear + sprite only (overlays are idle-only)
  assert.deepEqual([title.draws[0].w, title.draws[0].h], [576, 960]);
  assert.deepEqual([title.draws[1].x, title.draws[1].y], [288, 480]);
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const menu = adapter.plan();
  assert.deepEqual(menu.draws.filter((d) => d.kind === 'sprite').map((d) => [d.sprite, d.action, d.x, d.y]), [
    ['TITLE', 3, 288, 480],
    ['MAIN', 1, 289, 423], ['MAIN', 7, 273, 444], ['MAIN', 11, 289, 464],
    ['MAIN', 15, 290, 484], ['MAIN', 39, 270, 505], ['MAIN', 19, 286, 526],
  ]);
});

function paintRecorder(canvas) {
  const seen = [];
  const ctx = {
    canvas,
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
    fillRect(x, y, w, h) { seen.push([x, y, w, h]); },
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
  };
  return { ctx, seen };
}

test('host: the drawBack paint clears the live words (240x400 stays, tall lcd re-anchors)', () => {
  for (const [w, h] of [[240, 400], [576, 960]]) {
    const { ctx, seen } = paintRecorder({ width: w, height: h });
    const adapter = createRoP2TitleAdapter({
      ctx, canvas: ctx.canvas, publish: () => {}, gameTickMs: 50,
      content: () => null,
      assets: () => ({
        banks: {}, sprites: { TITLE: payloadRec('s/SPR_TITLE') }, spriteImages: { TITLE: containerStubs('i/IMG_TITLE') },
      }),
      session: {},
    });
    adapter.mount();
    assert.equal(adapter.paintMenuFrameBack(), true);
    assert.deepEqual(seen[0], [0, 0, w, h], `drawBack clear at ${w}x${h}`);
  }
});
