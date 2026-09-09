/** S06 — HUD band arms (`GameFrame_drawUIBack @0x50710`). */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  describeHudBandDraw, paintRoP3HudBand,
} from '../src/render/rop3/hud.js';
import {
  ROP3_TIMER_HUD, planRoP3TimerHud, paintRoP3TimerHud, rop3ClockDigits, rop3ClockStripRead,
} from '../src/render/rop3/timerhud.js';
import { paintRoP3TitlePlan } from '../src/render/rop3/title.js';
import { paintRoP3HfPage } from '../src/render/rop3/mainmenu.js';
import { readJson, ROOT } from './helpers/rop3-s06-assets.js';
import path from 'node:path';
import { layoutRoP3Text, drawRoP3Page } from '../src/render/rop3/text.js';
import { createBitmapFont } from '../src/render/font.js';
import { rop3Css565 } from '../src/render/rop3/prim565.js';
import { bankChildren, makeCanvas, spriteRecord } from './helpers/rop3-s06-assets.js';

const LCD = { W: 240, H: 400, CX: 120, CY: 200 };

function decodedIG() {
  return { pages: [{ originX: 0, originY: 0, zones: [] }] };
}

function bandPlan(extra = {}) {
  return describeHudBandDraw({
    decodedIG: decodedIG(), charName: '이안', curUserIsHero: false,
    barHeight: 30, frameWidth: 120, touch: true, lcd: LCD, ...extra,
  });
}

test('S06-11: the non-hero actor icon is i/MGR_QUICK child 2 and the name gets its outline pass', () => {
  const plan = bandPlan();
  const icon = plan.ops.find((o) => o.kind === 'gbm' && o.nameArm);
  assert.ok(icon, 'the (X,Y,3) name arm emits the actor icon');
  assert.equal(icon.record, 'i/MGR_QUICK', '_cQMImage child 2 @0x50764-80, not i/MGR_GUI');
  assert.deepEqual([icon.x, icon.y], [4, 11]);
  const text = plan.ops.find((o) => o.kind === 'outlineText');
  assert.equal(text.outline, '#292821',
    'HF_SetColor @0x63974: #2d2b27 packs 0x2944 and expands to RGB(41,40,33) — the raw byte never reaches the pen');
  assert.equal(text.fill, '#c6bead',
    'HF_SetColor: #c7bdad packs 0xc5f5 and expands to RGB(198,190,173)');

  const img = (width, height) => ({ width, height, px: new Uint8ClampedArray(width * height * 4).fill(255) });
  const quick = [img(20, 20), img(20, 20), img(12, 12)];
  const gui = Array.from({ length: 31 }, () => img(120, 30));
  const calls = [];
  const font = {
    font: { id: 'stub' },
    layout: (text, opts) => ({ pages: [{ lines: [{ width: 30, items: [], color: opts.defaultColor }] }] }),
    drawPage: (ctx, f, page, x, y) => {
      calls.push({ color: page.lines[0].color, x, y });
      ctx.fillStyle = page.lines[0].color;
      ctx.fillRect(x, y, 1, 1);
    },
  };
  const canvas = makeCanvas(240, 400);
  canvas.fillStyle = '#000000';
  canvas.fillRect(0, 0, 240, 400);
  const audit = paintRoP3HudBand(canvas, plan, {
    banks: { 'i/MGR_GUI': gui, 'i/MGR_QUICK': quick }, font,
  });
  assert.deepEqual(audit.missing, [], 'the QUICK bank resolves');
  assert.ok(audit.images.some((i) => i.record === 'i/MGR_QUICK' && i.child === 2), 'the actor icon paints from i/MGR_QUICK');
  assert.equal(calls.length, 10, '3x3 outline passes + one fill pass (HF_DrawItemTextOutlineH2 @0x6522c)');
  const outlineCalls = calls.filter((c) => c.color === '#292821');
  assert.equal(outlineCalls.length, 9, 'the outline covers the full 3x3 neighbourhood');
  assert.deepEqual(outlineCalls.map((c) => [c.x, c.y]), [
    [29, 10], [30, 10], [31, 10], [29, 11], [30, 11], [31, 11], [29, 12], [30, 12], [31, 12],
  ]);
  assert.deepEqual(calls.at(-1), { color: '#c6bead', x: 30, y: 11 }, 'the fill lands on top at (30, 11)');
  const fillPx = (11 * 240 + 30) * 4;
  assert.deepEqual([...canvas.px.slice(fillPx, fillPx + 3)], [198, 190, 173], 'the painted fill is the expanded 0xc5f5 word');
  const outlinePx = (10 * 240 + 29) * 4;
  assert.deepEqual([...canvas.px.slice(outlinePx, outlinePx + 3)], [41, 40, 33], 'the outline pixel is the expanded 0x2944 word');

  // Assert shipped font pixel color: outline pen is native RGB565 0x2944 (RGB 41, 40, 33)
  const realGlyphs = readJson('public/assets3/font-glyphs.json');
  const realFont = createBitmapFont(realGlyphs);
  const realBundle = { font: realFont, layout: layoutRoP3Text, drawPage: drawRoP3Page };
  const realCanvas = makeCanvas(240, 400);
  paintRoP3HudBand(realCanvas, plan, {
    banks: { 'i/MGR_GUI': gui, 'i/MGR_QUICK': quick }, font: realBundle,
  });
  const pxIdx = (10 * 240 + 30) * 4;
  assert.deepEqual(
    [realCanvas.px[pxIdx], realCanvas.px[pxIdx + 1], realCanvas.px[pxIdx + 2]],
    [41, 40, 33],
    'actor-name outline pixel at (30, 10) matches native RGB565 0x2944',
  );
});

function timerPlan(ms) {
  return planRoP3TimerHud({ lcd: { W: 240, H: 400, CX: 120, CY: 200, dpy: 45 }, remainingMs: ms, visible: true });
}

test('S06-13: the plate/glyph 565 leaves write the native mode 3/mode 4 pixels', () => {
  const canvas = makeCanvas(240, 400);
  canvas.fillStyle = rop3Css565(0x808080);
  canvas.fillRect(0, 0, 240, 400);
  const plan = timerPlan(65432);
  const audit = paintRoP3TimerHud(canvas, plan, { banks: { [ROP3_TIMER_HUD.record]: bankChildren('i/MGR_TIMER') } });
  assert.equal(audit.images.length, 10, 'two plate passes + eight glyph cells');
  assert.deepEqual(audit.images.slice(0, 2).map((i) => i.blend), [3, 3],
    'plate descriptors store blend 3 @0x51498/0x5151c');
  assert.deepEqual(audit.images.slice(2).map((i) => i.blend), new Array(8).fill(4),
    'digit/colon GM_DrawEffectClip descriptors store blend 4 @0x5172c onward');
  assert.ok(audit.images.every((i) => i.via === 'exact'), 'the packed-565 leaf ran, not a Canvas composite name');
  const wordAt = (x, y) => {
    const d = (y * 240 + x) * 4;
    return ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  };
  // Plate pass 1: dest (CX-50, dpy) = (70,45); source (0,0) over 0x8410
  // through DM_SetBlendingTable565 mode 3. Pass 2 mirror at (120,45).
  assert.equal(wordAt(70, 45), 0x4208, 'plate pass 1 mode 3 (@0x51498)');
  assert.equal(wordAt(75, 50), 0x18c2, 'plate pass 2 mirrored mode 3 (@0x5151c)');
  // The seconds-tens cell starts at CX-0x22 = 86; the dot glyph pixels run
  // through mode 4 (@0x5172c onward) over the plate.
  assert.equal(wordAt(86, 45), 0x18c3, 'glyph cell 0 mode 4');
  assert.equal(wordAt(100, 50), 0x7347, 'glyph cell 9 mode 4');
});

test('S06-14: the puzzle clock keeps signed minutes/seconds and clamps only centiseconds', () => {
  assert.deepEqual(rop3ClockDigits(-1500), { minTens: 0, minOnes: 0, secTens: 0, secOnes: -1, csTens: 0, csOnes: 0 });
  assert.deepEqual(rop3ClockDigits(-61000), { minTens: 0, minOnes: -1, secTens: 0, secOnes: -1, csTens: 0, csOnes: 0 });
  assert.deepEqual(timerPlan(-1500).glyphs.map((g) => g.cropX), [0, 0, 90, 0, -9, 90, 0, 0]);
  assert.deepEqual(timerPlan(-61000).glyphs.map((g) => g.cropX), [0, -9, 90, 0, -9, 90, 0, 0]);
  const game = {
    rTimerOn: false,
    timer2: { loaded: true, limitMs: 300000, elapsedMs: 301500, style: 1 },
  };
  assert.equal(rop3ClockStripRead(game).remainingMs, -1500, 'the reader no longer clamps the signed remainder');
  // ORIGINAL-BUG S06-14 render: cell -1 (cropX -9) must READ the preceding
  // packed source row, not be clipped away by Canvas drawImage. GM_DrawImageBlendingClip565
  // @0x60900-0x60934 rounds odd 4-bit width 99 up to 50 bytes (100 nibbles).
  // On a blank destination the seconds-ones glyph pixel (122,50) reads source pixel
  // strip row 4 col 93 (5*100-9+2 = 493) through mode 4, which is palette 9 = 0x9c0b.
  const canvas = makeCanvas(240, 400);
  const audit = paintRoP3TimerHud(canvas, timerPlan(-1500), {
    banks: { [ROP3_TIMER_HUD.record]: bankChildren('i/MGR_TIMER') },
  });
  const negCell = audit.images.filter((i) => i.kind !== undefined).find((i) => i.cropX === -9);
  assert.ok(negCell, 'the signed -9 cell is painted');
  assert.equal(negCell.srcX, -9, 'the signed offset reaches the software blit');
  assert.ok(negCell.pixels > 0, 'the cell lands pixels (Canvas drawImage would clip the whole crop)');
  const d = (50 * 240 + 122) * 4;
  const word = ((canvas.px[d] >> 3) << 11) | ((canvas.px[d + 1] >> 2) << 5) | (canvas.px[d + 2] >> 3);
  assert.equal(word, 0x9c0b, 'pixel (122,50) reads strip row 4 col 93 [palette 9 = 0x9c0b] with 100-stride');
  assert.equal(negCell.pixels, 14, 'the negative cell lands exactly 14 pixels (pad column dx=8 is transparent)');

  // Pad column dx=8 (col 99 of rows 0..12) is transparent key 0xf81f in VFS data.
  // When glyphs blit over a blank canvas without plates, column dx=8 leaves 0 pixels.
  const canvasGlyphsOnly = makeCanvas(240, 400);
  paintRoP3TimerHud(canvasGlyphsOnly, timerPlan(-1500), {
    banks: { [ROP3_TIMER_HUD.record]: [null, bankChildren('i/MGR_TIMER')[ROP3_TIMER_HUD.stripChild]] },
  });
  let col8Pixels = 0;
  for (let dy = 0; dy < 14; dy += 1) {
    const idx = ((45 + dy) * 240 + (120 + 8)) * 4;
    if (canvasGlyphsOnly.px[idx + 3] > 0) col8Pixels += 1;
  }
  assert.equal(col8Pixels, 0, 'column dx=8 (col 99 pad) is transparent across all 14 rows');
  let totalDrawn = 0;
  for (let dy = 0; dy < 14; dy += 1) {
    for (let dx = 0; dx < 9; dx += 1) {
      const idx = ((45 + dy) * 240 + (120 + dx)) * 4;
      if (canvasGlyphsOnly.px[idx + 3] > 0) totalDrawn += 1;
    }
  }
  assert.equal(totalDrawn, 14, 'whole negative cell draws exactly 14 pixels in columns dx=1..3');
});

test('S06-23: action0/cell0 stays the deliberately blank first chrome frame', () => {
  const rec = spriteRecord('s/SPR_CM_EFF');
  const images = bankChildren('i/MGR_CM_EFF');
  const canvas = makeCanvas(240, 400);
  paintRoP3TitlePlan(canvas, {
    kind: 'rop3-title',
    draws: [{ kind: 'sprite', sprite: 'CMEFF', action: 0, dir: 0, cell: 0, x: 120, y: 200, flags: 0x12 }],
  }, { sprites: { CMEFF: rec }, spriteImages: { CMEFF: images } });
  let lit = 0;
  for (let i = 3; i < canvas.px.length; i += 4) if (canvas.px[i] > 0) lit += 1;
  assert.equal(lit, 0, 'SP_drawSprite @0x8b050-@0x8b058 returns the empty requested cell without searching forward');
});

test('S06-27: Help escape colours are quantized through the native 565 pen', () => {
  const content = readJson(path.join(ROOT, 'public', 'assets3', 'content.json'));
  const text = content.textBanks['t/T_HELP_Android'].entries[1];
  assert.ok(text.includes('$') && text.includes('\\'), 'the shipped Help page 0 body uses both escapes');
  const seen = [];
  const font = {
    font: { id: 'stub' },
    layout: (raw, opts) => layoutRoP3Text(raw, opts),
    drawPage: (ctx, f, page) => {
      for (const line of page.lines ?? []) for (const it of line.items ?? []) seen.push(it.color);
    },
  };
  paintRoP3HfPage({}, { text, x: 0, y: 0, w: 220, from: 0, lines: 99, color: 0xffffff }, font);
  assert.ok(seen.includes('#a52c21'), '$0xa32d24 -> 565 0xa164 -> expanded #a52c21 (HF_SetColor @0x63974)');
  assert.ok(seen.includes('#393429'), 'backslash 0x3b352c -> 565 0x39a5 -> expanded #393429');
  assert.ok(!seen.includes('#a32d24') && !seen.includes('#3b352c'), 'the raw CTT bytes never reach the glyph pen');
});
