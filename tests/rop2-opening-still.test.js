import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  createEvtSprResolver,
  effectImageRecordName,
  paintEffectSlots,
  paintMapDeleteFill,
  paintWidePartOp,
  planEffectSlots,
} from '../src/render/rop2/effects.js';
import {
  LCD_W,
  LCD_H,
  changedBox,
  countAlpha,
  decodeStaged,
  fillUniform,
  makeSoftwareCanvas,
  pixelAt,
} from './rop2-pixel-oracle.mjs';

// Pack-2 opening still at the "???? / ???? ????" line (dialogue 88):
// the EVT_00 mot-0 flower composite. Native truth (audit
// .analysis/rop2/audit/opening-flower.md): the cell's 24 narrow parts + the
// TOP-ROW multiply quads paint; the two 180-degree bottom-row quads NEVER
// draw (fx rotate skip: wild flip read @0x4b320 -> leaf return @0x500b8).

function loadPack2() {
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(records.keys()),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  return { images, records, resolver };
}

function realMetaFor(images, records) {
  return (id) => {
    const record = records.get(effectImageRecordName(id));
    return (record?.imageIds || []).map((child) => {
      const img = images.get(child);
      return { width: img.width, height: img.height, src: img.src };
    });
  };
}

function makeResolveDecoded(realMeta) {
  const cache = new Map();
  return (plan, child) => {
    const key = `${plan.id}:${child}`;
    if (!cache.has(key)) cache.set(key, decodeStaged(realMeta(plan.id)[child].src));
    return cache.get(key);
  };
}

function tileInk(px, w, x0, y0) {
  let n = 0;
  for (let y = y0; y < y0 + 63; y += 1) {
    for (let x = x0; x < x0 + 63; x += 1) {
      const o = (y * w + x) * 4;
      if (px[o] + px[o + 1] + px[o + 2] > 60) n += 1;
    }
  }
  return n;
}

function flowerPlans(resolver, realMeta, frame) {
  return planEffectSlots(
    [{ id: 0, mot: 0, mode: 1, pos: 4, frame, loaded: true }, null],
    {
      definition: (id) => resolver.definition(id),
      childMeta: realMeta,
      lcdW: LCD_W,
      lcdH: LCD_H,
      maxFrame: (id, mot) => resolver.maxFrame(id, mot),
    },
  );
}

test('rop2 opening still: all four quads mirror whole over a uniform base (S04-03)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const plans = flowerPlans(resolver, realMeta, 0);
  const wideParts = plans[0].parts.filter((part) => part.op === 'drawEffect');
  assert.equal(wideParts.length, 4);
  plans[0].parts = wideParts;
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  // The audit names all four tile ops (source child, flip word, blend, alpha,
  // destination) and flags the two native skips.
  assert.deepEqual(audit.wide.map((entry) => [
    entry.child, entry.flip, entry.angle, entry.blend, entry.blendName, entry.alpha255,
    entry.mirrorX, entry.mirrorY, entry.box, entry.fallback,
  ]), [
    [0, 0x10, 0, 3, 'multiply', 255, false, false, [85, 212, 63, 63], null],
    [0, 8, 0, 3, 'multiply', 255, true, false, [148, 212, 63, 63], null],
    [0, 8, 180, 3, 'multiply', 255, false, true, [85, 275, 63, 63], null],
    [0, 0x10, 180, 3, 'multiply', 255, true, true, [148, 275, 63, 63], null],
  ]);
  // S04-03: angle 180 parts now draw (GM_DrawImageBlendingRotateClip @0x4b30c
  // folds the flip through table @0x862a4 and proceeds with transpose=0).
  assert.deepEqual(audit.skipped, ['1:empty']);
  assert.deepEqual(audit.fallback, []);
  // The mirrored pair carries equal ink over the uniform base (a mirror
  // permutes samples; multiply over a flat backdrop preserves the count).
  const tl = tileInk(lcd.px, LCD_W, 85, 212);
  const tr = tileInk(lcd.px, LCD_W, 148, 212);
  assert.equal(tl, tr);
  assert.ok(tl > 3900, `top-row tiles must be whole over grey (got ${tl})`);
  const bl = tileInk(lcd.px, LCD_W, 85, 275);
  const br = tileInk(lcd.px, LCD_W, 148, 275);
  assert.equal(bl, br);
  assert.ok(bl > 3900, `bottom-row tiles must be whole over grey (got ${bl})`);
  // S04-03: all four tiles draw (2x2 grid, 126x126 bounding box).
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 212, 126, 126]);
});

test('rop2 opening still: live frame-26 composite pins the native flower-layer tuple', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  // Live slot state at the dialogue-88 park (VM-driven): EVT_00 mot 0 loop
  // at frame 26; slot 1 (EVT_01 mot 0) is the empty cell.
  const plans = flowerPlans(resolver, realMeta, 26);
  assert.equal(plans[0].parts.length, 28);
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  paintMapDeleteFill(lcd.ctx, 0x000000, LCD_W, LCD_H);
  const audit = paintEffectSlots(lcd.ctx, plans, makeResolveDecoded(realMeta));
  assert.equal(audit.wide.length, 4);
  // S04-03: angle 180 parts now draw (but multiply over black is a no-op).
  assert.deepEqual(audit.skipped, ['1:empty']);
  // Native flower-layer tuple (probe case `probe-opening-flower` must report
  // the same after the fix; was tl/tr/bl/br = 3341/1046/469/33 before it —
  // the +58 in BL is the removed bottom-row darkening). Re-pin only when
  // staged art regenerates (same rule as the sprite-fidelity pins).
  const tiles = {
    tl: tileInk(lcd.px, LCD_W, 116, 243),
    tr: tileInk(lcd.px, LCD_W, 179, 243),
    bl: tileInk(lcd.px, LCD_W, 116, 306),
    br: tileInk(lcd.px, LCD_W, 179, 306),
  };
  assert.deepEqual(tiles, { tl: 3623, tr: 1006, bl: 440, br: 15 });
  let ink = 0;
  let minX = LCD_W;
  let minY = LCD_H;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < LCD_H; y += 1) {
    for (let x = 0; x < LCD_W; x += 1) {
      const o = (y * LCD_W + x) * 4;
      if (lcd.px[o] + lcd.px[o + 1] + lcd.px[o + 2] > 60) {
        ink += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  // S04-03: ink is 6308 with 180-degree multiply parts darkening border pixels
  assert.equal(ink, 6308);
  assert.deepEqual([minX, minY, maxX, maxY], [89, 231, 207, 320]);
});

test('rop2 opening still: non-fx 180-degree wides keep the historical fold (other chains unknowable)', () => {
  const { images, records, resolver } = loadPack2();
  const realMeta = realMetaFor(images, records);
  const plans = flowerPlans(resolver, realMeta, 0);
  const bl = plans[0].parts.find((part) => part.op === 'drawEffect' && part.angle === 180);
  assert.ok(bl, 'expected a 180-degree quad in the cell');
  const tile = decodeStaged(realMeta(0)[0].src);
  // Same part through the shared rasterizer under a NON-fx caller label
  // (room/menu/title chains read their own stack garbage at @0x4b320, so the
  // port keeps painting them folded — status quo, see the audit).
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  fillUniform(lcd.ctx, LCD_W, LCD_H, 'rgb(96,96,96)');
  const before = Uint8ClampedArray.from(lcd.px);
  const result = paintWidePartOp(lcd.ctx, bl, tile, undefined, 'room');
  assert.equal(result.skipped, undefined);
  assert.equal(result.audit.mirrorX, false);
  assert.equal(result.audit.mirrorY, true);
  assert.deepEqual(changedBox(before, lcd.px, LCD_W, LCD_H), [85, 275, 63, 63]);
  assert.ok(countAlpha(lcd.px, (a) => a === 255) > 0);
});
