/** S09-06 — the active companion's HUD name carries its original outline.
 *
 *  GameFrame_drawUIBack(0,7,3) @0x50710: after the getCurUserIsHero gate
 *  @0x4c55c, 0x50784 sets fill 0xc7bdad (literal @0x50ab0), 0x507a8 loads
 *  outline 0x2d2b27 (literal @0x50abc) and 0x507c8 calls ItemData_DrawOutlineText
 *  @0x6a200, which reaches HF_DrawTextOutlineH2 @0x6522c: every glyph stamps
 *  its nine-neighbour outline through HF_DrawOutlinePixel @0x637a0 BEFORE its
 *  fill (HF_DrawPixel @0x63f78). The pen is (X+0x1e, Y+4) = (30, 11).
 *
 *  The shipped 안승범 name therefore covers 365 pixels: 116 fill pixels
 *  (0xc7bdad -> RGB565 word 0xc5f5) and 249 outline pixels (0x2d2b27 ->
 *  0x2944). The painter must drive the real HUD plan/painter with the shipped
 *  pack-3 bitmap font.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describeHudBandDraw, paintRoP3HudBand, ROP3_HUD_GB } from '../src/render/rop3/hud.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';
import { decodeTouchLayout } from '../src/resources/rop3/touch-layout.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const HAVE_ASSETS = fs.existsSync(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'))
  && fs.existsSync(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));

function recordFills() {
  const pixels = new Map();
  const ctx = {
    fillStyle: '#000000', globalAlpha: 1,
    fillRect(x, y, w, h) {
      for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) pixels.set(`${x + dx},${y + dy}`, ctx.fillStyle);
      }
    },
    drawImage() {}, save() {}, restore() {}, translate() {}, scale() {},
  };
  return { ctx, pixels };
}

test('HUD companion name paints the native 0x2d2b27 outline before each glyph fill', { skip: !HAVE_ASSETS }, () => {
  const glyphs = readJson(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'));
  const font = createBitmapFont(glyphs);
  const shell = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));
  const rec = shell.records['td/T_D_IG'];
  const ig = decodeTouchLayout(
    Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)),
    { name: 'td/T_D_IG', expectPages: 15 },
  );
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  // A companion (non-hero) is the active cursor character: the 0x50754 gate
  // falls through to the (X,Y,3) name arm.
  const plan = describeHudBandDraw({ decodedIG: ig, charName: '안승범', barHeight: 30, frameWidth: 120, lcd });
  const text = plan.ops.find((o) => o.kind === 'outlineText');
  assert.ok(text, 'name arm emits the outlineText op @0x507c8');
  assert.deepEqual([text.x, text.y], [30, 11], '(X+0x1e, Y+4) pen @0x507b0/@0x50764');

  const { ctx, pixels } = recordFills();
  const banks = {
    [ROP3_HUD_GB.record]: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
    'i/MGR_QUICK': Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
  };
  const audit = paintRoP3HudBand(ctx, plan, { banks, font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  assert.equal(audit.suppressed, false);
  assert.deepEqual(audit.missing, []);

  // Only the name text uses fillRect in the name window (30.., 11..).
  const name = [...pixels.entries()].filter(([k]) => {
    const [x, y] = k.split(',').map(Number);
    return x >= 28 && y >= 9 && x < 200 && y < 40;
  });
  const byColor = new Map();
  for (const [, color] of name) byColor.set(color, (byColor.get(color) ?? 0) + 1);
  // 0xc7bdad -> 565 0xc5f5 -> CSS #c6bead; 0x2d2b27 -> 565 0x2944 -> #292821.
  assert.equal(name.length, 365, 'native unique ink/outline coverage for the shipped name');
  assert.equal(byColor.get('#292821'), 249, 'outline pixels (HF_DrawOutlinePixel @0x637a0)');
  assert.equal(byColor.get('#c6bead'), 116, 'fill pixels (HF_DrawPixel @0x63f78)');
});

test('S06-06: HF_DrawTextOutlineH2 @0x6522c per-glyph outline-then-fill allows subsequent outline to overwrite earlier fill', { skip: !HAVE_ASSETS }, () => {
  const glyphs = readJson(path.join(ROOT, 'public', 'assets3', 'font-glyphs.json'));
  const font = createBitmapFont(glyphs);
  const shell = readJson(path.join(ROOT, 'public', 'assets3', 'shell-records.json'));
  const rec = shell.records['td/T_D_IG'];
  const ig = decodeTouchLayout(
    Uint8Array.from(rec.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)),
    { name: 'td/T_D_IG', expectPages: 15 },
  );
  const lcd = { W: 240, H: 400, CX: 120, CY: 200 };
  const plan = describeHudBandDraw({ decodedIG: ig, charName: '하무열', barHeight: 30, frameWidth: 120, lcd });
  const { ctx, pixels } = recordFills();
  const banks = {
    [ROP3_HUD_GB.record]: Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
    'i/MGR_QUICK': Array.from({ length: 0x20 }, () => ({ width: 10, height: 10 })),
  };
  paintRoP3HudBand(ctx, plan, { banks, font: { font, layout: layoutRoP3Text, drawPage: drawRoP3Page } });
  // Native HF_DrawTextOutlineH2 @0x6522c draws each glyph's 3x3 outline before its fill,
  // so the second glyph outline overwrites pixel (40, 16) with the dark outline pen #292821 (0x2944).
  assert.equal(pixels.get('40,16'), '#292821', 'pixel (40,16) carries dark outline pen #292821, not fill #c6bead');
});
